"use client";
import React, { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Users,
  Package,
  BarChart3,
  Zap,
  Settings,
  UserCircle,
  Building2,
  Grip,
  Truck,
  DollarSign,
  Wallet,
  Banknote,
  FileSpreadsheet,
  Boxes,
  BookOpenCheck,
  Wrench,
  Receipt,
  ShoppingCart,
} from "lucide-react";
import { Sidebar } from "../components/layout/Sidebar";
import { Topbar } from "../components/layout/Topbar";
import { ToastProvider, useToast } from "../components/ui/Toast";
import { OfflineSalesProvider, useOfflineSales } from "../components/offline/OfflineSalesProvider";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { AvisoPedidosOnline } from "../components/pedidos/AvisoPedidosOnline";
import { AvisoIgv2027 } from "../components/novedades/AvisoIgv2027";
import { MenuItem, View } from "../types";
import { cn } from "../utils/cn";
import { useAuth } from "@/context/AuthContext";
import { signOut } from "next-auth/react";
import axios from "axios";
import { useConfiguracion } from "@/hooks/useConfiguracion";
import { useAvisoPorEmitir } from "./gastos/gestionGastos/avisoPorEmitir";
import {
  avisarConexionViva,
  esRespuestaSinRed,
  marcarPeticionIniciada,
  marcarPeticionTerminada,
} from "@/lib/offline/senalRed";

function SessionExpiredListener() {
  const { showToast } = useToast();
  React.useEffect(() => {
    const handler = () => {
      showToast("Tu sesión ha expirado por seguridad. Redirigiendo al inicio...", "error");
    };
    window.addEventListener("app:sesion-expirada", handler);
    return () => window.removeEventListener("app:sesion-expirada", handler);
  }, [showToast]);
  return null;
}

// Única sección preparada para funcionar sin conexión: mientras no haya
// internet, la navegación a cualquier otra pantalla se bloquea (en vez de
// dejar que el usuario entre y se encuentre con una pantalla rota) — en la
// PWA instalada no hay barra de direcciones ni botón "atrás" para salir de ahí.
const RUTA_SEGURA_OFFLINE = "operaciones/boleta-facturaelectronica";

function OfflineGuard({ children }: { children: React.ReactNode }) {
  const { isOnline } = useOfflineSales();
  const router = useRouter();
  const pathname = usePathname();
  const { showToast } = useToast();

  React.useEffect(() => {
    if (!isOnline) {
      const rutaRelativa = pathname.replace(/^\/factufly\/?/, "").replace(/\/$/, "");
      if (rutaRelativa !== RUTA_SEGURA_OFFLINE) {
        showToast(
          "Sin conexión: solo Nueva Venta está disponible sin internet.",
          "error",
        );
        router.replace(`/factufly/${RUTA_SEGURA_OFFLINE}`);
      }
    }
  }, [isOnline, pathname, router, showToast]);

  return <>{children}</>;
}

function SidebarConGuardaOffline({
  isOpen,
  activeView,
  activeSubView,
  menuItems,
  router,
  setIsSidebarOpen,
}: {
  isOpen: boolean;
  activeView: View;
  activeSubView: string;
  menuItems: MenuItem[];
  router: ReturnType<typeof useRouter>;
  setIsSidebarOpen: (v: boolean) => void;
}) {
  const { isOnline } = useOfflineSales();
  const { showToast } = useToast();

  return (
    <Sidebar
      isOpen={isOpen}
      activeView={activeView}
      activeSubView={activeSubView}
      isOnline={isOnline}
      onViewChange={(path) => {
        if (!isOnline && path !== RUTA_SEGURA_OFFLINE) {
          showToast(
            "Sin conexión: solo Nueva Venta está disponible sin internet.",
            "error",
          );
          return;
        }
        router.push(`/factufly/${path}`);
        if (window.innerWidth < 1280) setIsSidebarOpen(false);
      }}
      menuItems={menuItems}
    />
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const { config } = useConfiguracion();
  // Ingresos programados por emitir: número en el menú y aviso en la campanita (solo admins).
  const porEmitir = useAvisoPorEmitir(
    !!config?.usaGastos && (user?.rol === "admin" || user?.rol === "superadmin"),
  );
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [entered, setEntered] = useState(false);
  // Cuando la animación de entrada termina, quitamos el transform del wrapper.
  // Un transform (incluso translateX(0)) convierte al div en el bloque
  // contenedor de los hijos position:fixed (el Sidebar), lo que rompe su
  // posicionamiento respecto a la ventana en móvil.
  const [settled, setSettled] = useState(false);

  const activeView = (pathname.split("/")[2] as View) || "dashboard";
  const activeSubView = pathname.split("/")[3] || "";
  // Misma ruta sirve la emisión normal y la Caja Autopago; solo esta última va a pantalla completa.
  const esCajaAutopago =
    pathname.startsWith(`/factufly/${RUTA_SEGURA_OFFLINE}`) && !!config?.isStock && !!config?.isCajaAutopago;

  // ── Auto-open/close sidebar según ancho de ventana (umbral: 1280px) ──────
  // Animación de entrada
  React.useEffect(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntered(true));
    });
  }, []);

  React.useEffect(() => {
    if (!entered) return;
    const t = setTimeout(() => setSettled(true), 1100);
    return () => clearTimeout(t);
  }, [entered]);

  React.useEffect(() => {
    const BREAKPOINT = 1280;
    // Estado inicial correcto en el cliente
    setIsSidebarOpen(window.innerWidth >= BREAKPOINT);

    let eraGrande = window.innerWidth >= BREAKPOINT;
    const handleResize = () => {
      const esGrande = window.innerWidth >= BREAKPOINT;
      if (esGrande !== eraGrande) {      // solo actúa al cruzar el umbral
        setIsSidebarOpen(esGrande);
        eraGrande = esGrande;
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Empresas sin SUNAT: si llegan por enlace o URL a una pantalla de comprobantes
  // electrónicos (SUNAT, SIRE, NC/ND, guías), se las regresa al dashboard.
  React.useEffect(() => {
    if (config?.usaSunat !== false) return;
    const rutasSoloSunat = [
      "/factufly/sunat",
      "/factufly/sire",
      "/factufly/guiasremision",
      "/factufly/carga-comprobantes",
      "/factufly/operaciones/nota-credito",
      "/factufly/operaciones/nota-debito",
      "/factufly/operaciones/guia-remision",
      "/factufly/operaciones/boleta",
      "/factufly/operaciones/factura",
    ];
    if (rutasSoloSunat.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
      router.replace("/factufly/dashboard");
    }
  }, [config?.usaSunat, pathname, router]);

  React.useEffect(() => {
    if (pathname === "/factufly" || pathname === "/factufly/") {
      router.push("/factufly/dashboard");
    }

    const responseInterceptor = axios.interceptors.response.use(
      (response) => {
        // Respondió el backend: hay internet, sin necesidad de ping.
        avisarConexionViva();
        return response;
      },
      (error) => {
        const cancelado = error.code === "ERR_CANCELED" || axios.isCancel?.(error);
        // El 504 que inventa el service worker sin red no es una respuesta del servidor.
        const sinRed = !error.response || esRespuestaSinRed(error.response);
        // Si el servidor contestó (aunque sea un 4xx/5xx), la red funciona.
        if (!sinRed) avisarConexionViva();

        // 🚨 Detectar token de autenticación expirado o inválido (401)
        if (error.response?.status === 401) {
          const globalObj = typeof window !== "undefined" ? (window as any) : null;
          if (globalObj && !globalObj.__expirandoSesion) {
            globalObj.__expirandoSesion = true;
            window.dispatchEvent(new CustomEvent("app:sesion-expirada"));
            setTimeout(() => {
              signOut({ callbackUrl: "/?expirado=1" });
            }, 1000);
          }
        }

        if (
          !cancelado &&
          (sinRed || error.code === "ERR_NETWORK" || error.code === "ECONNABORTED" || (typeof navigator !== "undefined" && !navigator.onLine))
        ) {
          // No se asume "sin conexión" con un solo fallo (puede ser un 401, CORS,
          // timeout del backend o una API de terceros caída): se verifica antes.
          window.dispatchEvent(new Event("app:posible-sin-conexion"));
        }
        return Promise.reject(error);
      },
    );

    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const urlInicial = typeof args[0] === "string" ? args[0] : (args[0] as any)?.url;
      // El ping del detector no cuenta como tráfico propio: si se contara a sí
      // mismo, se daría por vivo solo, y nunca detectaría un corte real.
      const esPing = String(urlInicial).includes("_ping=");
      if (!esPing) marcarPeticionIniciada();
      try {
        const response = await originalFetch(...args);
        if (esRespuestaSinRed(response)) {
          // La respondió el service worker porque no hay red, no el servidor.
          if (!esPing) window.dispatchEvent(new Event("app:posible-sin-conexion"));
          return response;
        }
        // Llegó una respuesta del servidor: prueba directa de que hay conexión.
        if (!esPing) avisarConexionViva();

        // 🚨 Detectar 401 en fetch (APIs del backend)
        if (response.status === 401) {
          const urlStr = typeof args[0] === "string" ? args[0] : (args[0] as any)?.url || "";
          if (!urlStr.includes("/api/auth/")) {
            const globalObj = typeof window !== "undefined" ? (window as any) : null;
            if (globalObj && !globalObj.__expirandoSesion) {
              globalObj.__expirandoSesion = true;
              window.dispatchEvent(new CustomEvent("app:sesion-expirada"));
              setTimeout(() => {
                signOut({ callbackUrl: "/?expirado=1" });
              }, 1000);
            }
          }
        }

        // Solo registra fallos (sin body ni objetos pesados) para no saturar
        // la consola ni retener memoria durante sesiones largas.
        if (!response.ok) {
          const url = typeof args[0] === "string" ? args[0] : (args[0] as any).url;
          const method = (args[1]?.method || "GET").toUpperCase();
          console.warn(`[FETCH ${response.status}] ${method} ${url}`);
        }
        return response;
      } catch (error: any) {
        const url = typeof args[0] === "string" ? args[0] : (args[0] as any).url;
        console.warn(`[FETCH FAIL] ${url}`);
        if (error?.name !== "AbortError" && !String(url).includes("_ping=")) {
          window.dispatchEvent(new Event("app:posible-sin-conexion"));
        }
        throw error;
      } finally {
        if (!esPing) marcarPeticionTerminada();
      }
    };

    return () => {
      axios.interceptors.response.eject(responseInterceptor);
      window.fetch = originalFetch;
    };
  }, [pathname]);

  const menuItems = React.useMemo<MenuItem[]>(() => {
    const todosLosMenuItems: MenuItem[] = [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      {
        id: "operaciones",
        label: "Emisión",
        icon: Grip,
        children: [
          { id: "boleta-facturaelectronica", label: "Nueva Venta" },
          { id: "nota-credito", label: "Nota de Crédito" },
          { id: "nota-debito", label: "Nota de Débito" },
          { id: "guia-remision", label: "Guía de Remisión" },
        ],
      },
      { id: "comprobantes", label: "Comprobantes", icon: FileText },
      {
        id: "carga-comprobantes",
        label: "Carga Comprobantes",
        icon: FileSpreadsheet,
      },
      { id: "guiasremision", label: "Guias de Remisión", icon: Truck },
      { id: "deudasporcobrar", label: "Deudas por Cobrar", icon: Wallet },
      { id: "cuentasporcobrar", label: "Cuentas por Cobrar", icon: DollarSign },
      { id: "clientes", label: "Clientes", icon: Users },
      {
        id: "caja",
        label: "Caja",
        icon: Banknote,
        children: [
          { id: "corte", label: "Corte" },
          { id: "historial", label: "Historial" },
          { id: "ventas-dia", label: "Ventas del día" },
        ],
      },
      { id: "trabajadores", label: "Trabajadores", icon: UserCircle },
      {
        id: "productos",
        label: "Productos",
        icon: Package,
        // Con isStock activo se muestran las subopciones; sin él, "Productos"
        // es un ítem directo que navega al listado (sin submenú de un solo item).
        ...(config?.isStock
          ? {
              children: [
                { id: "lista", label: "Listado" },
                { id: "despiece", label: "Despiece" },
                { id: "kardex", label: "Kardex" },
                { id: "stockValorizado", label: "Stock Valorizado" },
                { id: "rentabilidad", label: "Rentabilidad" },
                { id: "vencidos", label: "Productos Vencidos" },
              ],
            }
          : {}),
      },
      {
        id: "compras",
        label: "Compras",
        icon: Boxes,
        children: [
          { id: "proveedores", label: "Proveedores" },
          { id: "ingresos-stock", label: "Ingresos de Stock" },
        ],
      },
      {
        id: "gastos",
        label: "Gastos e ingresos",
        icon: Receipt,
        children: [
          { id: "todos", label: "Movimientos" },
          { id: "programados", label: "Programados" },
          { id: "resumen", label: "Resumen del mes" },
          { id: "categorias", label: "Categorías" },
          { id: "presupuestos", label: "Presupuestos" },
        ],
      },
      { id: "reportes", label: "Reportes", icon: BarChart3 },
      { id: "sunat", label: "SUNAT", icon: Zap },
      { id: "sire", label: "SIRE", icon: BookOpenCheck },
      { id: "empresa", label: "Empresa", icon: Settings },
      { id: "sucursales", label: "Sucursales", icon: Building2 },
      { id: "usuarios", label: "Usuarios", icon: UserCircle },
      {
        id: "herramientas",
        label: "Herramientas",
        icon: Wrench,
        children: [
          { id: "agente-impresion", label: "Agente de impresión" },
          { id: "tickets", label: "Tickets" },
          // La tienda online entrega sus pedidos en la Caja Autopago.
          ...(config?.isStock && config?.isCajaAutopago
            ? [{ id: "tienda-online", label: "Tienda online" }]
            : []),
        ],
      },
    ];

    const esFacturador = user?.rol === "facturador";
    // Módulos administrativos: los facturadores no gestionan usuarios, sucursales,
    // datos de la empresa ni configuración SUNAT.
    const soloAdministrativo = new Set(["usuarios", "sucursales", "empresa", "sunat"]);

    // Empresas sin SUNAT: solo notas de venta, sin módulos de comprobantes electrónicos.
    const conSunat = config?.usaSunat !== false;
    const soloConSunat = new Set(["sunat", "sire", "guiasremision", "carga-comprobantes"]);

    return todosLosMenuItems
      .filter((item) => {
        if (!conSunat && soloConSunat.has(item.id)) return false;
        if (item.id === "trabajadores")      return config?.trabajadores ?? false;
        if (item.id === "guiasremision")     return config?.guiaRemision ?? false;
        if (item.id === "carga-comprobantes") return config?.cargaComprobantes ?? false;
        if (item.id === "deudasporcobrar")   return config?.deudasCobrar ?? false;
        if (item.id === "cuentasporcobrar")  return config?.isCredito ?? false;
        if (item.id === "compras")           return config?.isStock ?? false;
        if (item.id === "sire")              return config?.usaSire ?? false;
        if (item.id === "caja")              return config?.administraCaja ?? false;
        if (item.id === "gastos")            return config?.usaGastos ?? false;
        if (soloAdministrativo.has(item.id)) return !esFacturador;
        return true;
      })
      .map((item) => {
        // Sin SUNAT, "Emisión" tendría una sola opción: se muestra directo como "Nueva Venta"
        // (que emite notas de venta), sin submenú.
        if (item.id === "operaciones" && !conSunat) {
          return { ...item, label: "Nueva Venta", icon: ShoppingCart, children: undefined, ruta: RUTA_SEGURA_OFFLINE };
        }
        // El historial de caja es información de control: los facturadores
        // cuadran su turno desde Nueva Venta, pero no revisan los cierres.
        if (item.id === "caja" && esFacturador) {
          return { ...item, children: item.children?.filter((c) => c.id !== "historial") };
        }
        // Los facturadores registran gastos e ingresos (caja chica) pero no ven el
        // resumen ni gestionan categorías o presupuestos.
        if (item.id === "gastos" && esFacturador) {
          return { ...item, children: item.children?.filter((c) => c.id === "todos") };
        }
        if (item.id === "gastos" && porEmitir > 0) {
          return {
            ...item,
            children: item.children?.map((c) => (c.id === "todos" ? { ...c, badge: porEmitir } : c)),
          };
        }
        return item;
      });
  }, [config, user?.rol, porEmitir]);

  const activeSubViewLabel = React.useMemo(() => {
    const parent = menuItems.find((m) => m.id === activeView);
    return parent?.children?.find((c) => c.id === activeSubView)?.label;
  }, [menuItems, activeView, activeSubView]);

  return (
    <ToastProvider>
      <SessionExpiredListener />
      <OfflineSalesProvider>
        <OfflineGuard>
          <div className="h-screen flex overflow-hidden" style={{ background: "#F5F8FD" }}>
            {/* Backdrop oscuro al abrir sidebar en pantallas < 1280px */}
            {isSidebarOpen && (
              <div
                className="fixed inset-0 z-40 bg-black/40 xl:hidden"
                onClick={() => setIsSidebarOpen(false)}
              />
            )}
            {/* Sidebar — entra desde la izquierda */}
            <div
              style={{
                transform: settled
                  ? "none"
                  : entered
                    ? "translateX(0)"
                    : "translateX(-110%)",
                opacity: entered ? 1 : 0,
                transition: entered ? "transform 1s cubic-bezier(0.22, 1, 0.36, 1), opacity 1s ease" : "none",
                zIndex: 50,
                position: "relative",
              }}
            >
              <SidebarConGuardaOffline
                isOpen={isSidebarOpen}
                activeView={activeView}
                activeSubView={activeSubView}
                menuItems={menuItems}
                router={router}
                setIsSidebarOpen={setIsSidebarOpen}
              />
            </div>
            {/* Contenido — entra desde la derecha */}
            <div
              className="flex-1 flex flex-col min-w-0 h-full overflow-hidden"
              style={{
                transform: settled
                  ? "none"
                  : entered
                    ? "translateX(0)"
                    : "translateX(110%)",
                opacity: entered ? 1 : 0,
                transition: entered ? "transform 1s cubic-bezier(0.22, 1, 0.36, 1), opacity 1s ease" : "none",
              }}
            >
              <Topbar
                isSidebarOpen={isSidebarOpen}
                toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                activeView={activeView}
                activeSubViewLabel={activeSubViewLabel}
                sinSunat={config?.usaSunat === false}
              />
              {/* La Caja Autopago ocupa la pantalla completa: sus columnas ya traen
                  su propio margen interior y el del layout solo le robaba espacio. */}
              <main
                className={cn(
                  "flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar",
                  !esCajaAutopago && "p-4",
                )}
              >
                <div className={cn("mx-auto", esCajaAutopago && "h-full")}>
                  <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
                </div>
              </main>
            </div>
          </div>
          {/* Los pedidos online avisan desde cualquier módulo, no solo en la caja. */}
          <AvisoPedidosOnline />
          <AvisoIgv2027 />
        </OfflineGuard>
      </OfflineSalesProvider>
    </ToastProvider>
  );
}
