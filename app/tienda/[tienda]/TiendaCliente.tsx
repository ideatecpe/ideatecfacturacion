"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  Gift,
  ImageIcon,
  ImageOff,
  Loader2,
  MapPin,
  Minus,
  PackageSearch,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Tag,
  UtensilsCrossed,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { conVarianteImagen } from "@/app/utils/cloudflareImagen";
import { PedidoCreado, ProductoPublico, TiendaPublica, mesaDeQr, tiendaApi } from "@/lib/pedidosOnline";
import { colorBarraTienda, variablesTemaTienda } from "@/lib/colores";
import BarraCategorias, { IconoDeSeccion } from "./BarraCategorias";
import CheckoutPedido, { LineaCarrito } from "./CheckoutPedido";
import SeguimientoPedido from "./SeguimientoPedido";
import AnimacionPedido from "./AnimacionPedido";
import { formatoSoles, guardarLocal, leerLocal, normalizar } from "./formato";

type Carrito = Record<number, number>;

const claveCarrito = (sucursalId: number) => `tienda_carrito_${sucursalId}`;
const clavePedido = (sucursalId: number) => `tienda_pedido_${sucursalId}`;
/** WhatsApp con el pedido en curso ya escrito, por si el cliente no llegó a enviarlo. */
const claveWhatsapp = (sucursalId: number) => `tienda_whatsapp_${sucursalId}`;
const claveUltimoPedido = (sucursalId: number) => `tienda_ultimo_pedido_${sucursalId}`;
const claveCatalogo = (clave: string, entorno: string | null) =>
  `tienda_catalogo_${entorno === "beta" ? "beta" : "prod"}_${clave.toLowerCase()}`;
// Una copia más vieja que esto no se muestra: los precios o productos pueden haber cambiado mucho.
const VIGENCIA_COPIA_MS = 7 * 24 * 60 * 60 * 1000;

interface CatalogoGuardado {
  tienda: TiendaPublica;
  productos: ProductoPublico[];
  guardadoEn: number;
}

const SECCION_COMBOS = "Combos";
const SECCION_OTROS = "Otros";
// Atajos que van antes de las categorías para encontrar rápido lo de siempre.
const SECCION_PEDIR_DE_NUEVO = "Pedir de nuevo";
const SECCION_MAS_VENDIDOS = "Lo más vendido";
const MAX_MAS_VENDIDOS = 12;
// Con menos, la sección se ve vacía y no ayuda a elegir.
const MIN_MAS_VENDIDOS = 3;

const ICONOS_SECCION: Record<string, IconoDeSeccion> = {
  [SECCION_PEDIR_DE_NUEVO]: { Icono: RotateCcw, clase: "text-emerald-500" },
  [SECCION_MAS_VENDIDOS]: { Icono: Flame, clase: "text-orange-500" },
  [SECCION_COMBOS]: { Icono: Gift, clase: "text-[var(--t-sec,#FBBF24)]" },
};

const idSeccion = (nombre: string) => `seccion-${normalizar(nombre).replace(/[^a-z0-9]+/g, "-")}`;

function toLogoUrl(base64?: string | null): string {
  if (!base64) return "";
  if (base64.startsWith("data:")) return base64;
  return `data:image/png;base64,${base64}`;
}

interface Props {
  clave: string;
  entorno: string | null;
  mesaInicial: string | null;
}

export default function TiendaCliente({ clave, entorno, mesaInicial }: Props) {
  const [tienda, setTienda] = useState<TiendaPublica | null>(null);
  const [productos, setProductos] = useState<ProductoPublico[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [busqueda, setBusqueda] = useState("");
  const [seccionActiva, setSeccionActiva] = useState<string | null>(null);
  const [carrito, setCarrito] = useState<Carrito>({});
  const [carritoRestaurado, setCarritoRestaurado] = useState(false);
  // Lo que pidió la última vez en este celular (productoId → cantidad).
  const [ultimoPedido, setUltimoPedido] = useState<Carrito>({});
  const [mostrarCheckout, setMostrarCheckout] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // En celular, al bajar, el buscador queda como una sola franja plana arriba
  // (como las apps de tiendas) para dejarle el máximo espacio a los productos.
  const [buscadorFijo, setBuscadorFijo] = useState(false);
  const [marcaBuscador, setMarcaBuscador] = useState<HTMLDivElement | null>(null);

  // Colores de marca del negocio como variables CSS (--t-pri, --t-sec…): toda la
  // tienda, el checkout y el seguimiento los toman de ahí.
  const tema = useMemo(
    () =>
      variablesTemaTienda(
        tienda?.colorPrimario,
        tienda?.colorSecundario,
        tienda?.colorFondo,
        tienda?.colorTarjeta,
      ),
    [tienda?.colorPrimario, tienda?.colorSecundario, tienda?.colorFondo, tienda?.colorTarjeta],
  );

  // Van en <html> para alcanzar también los paneles fijos.
  useEffect(() => {
    const html = document.documentElement;
    for (const [variable, valor] of Object.entries(tema)) html.style.setProperty(variable, valor);
    return () => {
      for (const variable of Object.keys(tema)) html.style.removeProperty(variable);
    };
  }, [tema]);

  useEffect(() => {
    if (!marcaBuscador) return;
    // En cuanto la tarjeta del buscador toca el borde de arriba, aparece la franja.
    const revisar = () => setBuscadorFijo(marcaBuscador.getBoundingClientRect().top < 1);
    const inicial = requestAnimationFrame(revisar);
    window.addEventListener("scroll", revisar, { passive: true });
    window.addEventListener("resize", revisar);
    return () => {
      cancelAnimationFrame(inicial);
      window.removeEventListener("scroll", revisar);
      window.removeEventListener("resize", revisar);
    };
  }, [marcaBuscador]);

  const [tokenPedido, setTokenPedido] = useState<string | null>(null);
  const [enlacePedido, setEnlacePedido] = useState<string | null>(null);
  const [verSeguimiento, setVerSeguimiento] = useState(false);

  // Barra del celular (hora, batería) del mismo color que lo que se ve arriba: el
  // encabezado en el catálogo, el principal en "cerrado" y en el seguimiento. Safari del
  // iPhone ya no usa theme-color y pinta esa zona con el fondo de la página, así que se
  // cambian los dos. El servidor ya la mandó bien (page.tsx); esto la sigue cuando
  // cambia la pantalla. Mientras carga se deja la del servidor.
  const barra = tienda ? colorBarraTienda(tienda.colorPrimario, tienda.abierta && !(tokenPedido && verSeguimiento)) : null;
  useEffect(() => {
    if (!barra) return;
    const html = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const anteriorHtml = html.style.backgroundColor;
    const anteriorBody = document.body.style.backgroundColor;
    const anteriorMeta = meta?.content;
    html.style.backgroundColor = barra;
    document.body.style.backgroundColor = barra;
    if (meta) meta.content = barra;
    return () => {
      html.style.backgroundColor = anteriorHtml;
      document.body.style.backgroundColor = anteriorBody;
      if (meta && anteriorMeta) meta.content = anteriorMeta;
    };
  }, [barra]);

  const sucursalId = tienda?.sucursalId ?? null;

  // ── Carga inicial ──
  // Se pinta al instante lo guardado de la última visita (tienda y catálogo) y en
  // segundo plano se trae lo actual, que siempre pisa a la copia. El stock de la
  // copia dura lo que tarda esa respuesta, y el pedido igual se valida contra el
  // stock real al enviarse.
  useEffect(() => {
    let cancelado = false;

    const restaurarCliente = (sucursal: number) => {
      setCarrito(leerLocal<Carrito>(claveCarrito(sucursal), {}));
      setUltimoPedido(leerLocal<Carrito>(claveUltimoPedido(sucursal), {}));
      const token = leerLocal<string | null>(clavePedido(sucursal), null);
      setTokenPedido(token);
      setEnlacePedido(token ? leerLocal<string | null>(claveWhatsapp(sucursal), null) : null);
      setVerSeguimiento(!!token);
      setCarritoRestaurado(true);
    };

    (async () => {
      await Promise.resolve();
      if (cancelado) return;

      const guardado = leerLocal<CatalogoGuardado | null>(claveCatalogo(clave, entorno), null);
      const copia = guardado && Date.now() - guardado.guardadoEn < VIGENCIA_COPIA_MS ? guardado : null;
      if (copia) {
        restaurarCliente(copia.tienda.sucursalId);
        setTienda(copia.tienda);
        setProductos(copia.productos);
        document.title = copia.tienda.nombreTienda;
        setCargando(false);
      }

      try {
        // Con la sucursal ya conocida, tienda y catálogo se piden a la vez.
        const [datosTienda, catalogoAdelantado] = await Promise.all([
          tiendaApi.obtenerTienda(clave, entorno),
          copia
            ? tiendaApi.obtenerProductos(copia.tienda.sucursalId, copia.tienda.entorno).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (cancelado) return;

        const mismaSucursal = copia?.tienda.sucursalId === datosTienda.sucursalId;
        if (!mismaSucursal) restaurarCliente(datosTienda.sucursalId);
        setTienda(datosTienda);
        document.title = datosTienda.nombreTienda;

        // Fuera de horario no se pide el catálogo: nadie va a comprar y es una
        // consulta completa contra la BD remota que no hace falta pagar.
        if (datosTienda.abierta) {
          const catalogo =
            mismaSucursal && catalogoAdelantado
              ? catalogoAdelantado
              : await tiendaApi.obtenerProductos(datosTienda.sucursalId, datosTienda.entorno);
          if (!cancelado) setProductos(catalogo);
        }
      } catch (e) {
        // Sin conexión: si había copia se sigue mostrando esa en vez de un error.
        if (!cancelado && !copia) setError(e instanceof Error ? e.message : "No se pudo cargar la tienda.");
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [clave, entorno]);

  // Copia para la próxima visita: se actualiza con cada respuesta del servidor.
  useEffect(() => {
    if (!tienda) return;
    guardarLocal(claveCatalogo(clave, entorno), {
      tienda,
      productos,
      guardadoEn: Date.now(),
    } satisfies CatalogoGuardado);
  }, [tienda, productos, clave, entorno]);

  useEffect(() => {
    if (!sucursalId || !carritoRestaurado) return;
    guardarLocal(claveCarrito(sucursalId), Object.keys(carrito).length ? carrito : null);
  }, [carrito, carritoRestaurado, sucursalId]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 2500);
    return () => clearTimeout(t);
  }, [aviso]);

  const recargarProductos = useCallback(async () => {
    if (!tienda) return;
    try {
      setProductos(await tiendaApi.obtenerProductos(tienda.sucursalId, tienda.entorno));
    } catch {
      /* se mantiene el catálogo anterior */
    }
  }, [tienda]);

  // El stock cambia con cada venta de la caja: se refresca cada minuto y al volver
  // a la pestaña, para que lo agotado deje de ofrecerse sin recargar la página.
  useEffect(() => {
    if (!tienda?.abierta) return;
    const refrescar = () => {
      if (document.visibilityState === "visible") void recargarProductos();
    };
    const intervalo = setInterval(refrescar, 60000);
    document.addEventListener("visibilitychange", refrescar);
    window.addEventListener("focus", refrescar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", refrescar);
      window.removeEventListener("focus", refrescar);
    };
  }, [tienda?.abierta, recargarProductos]);

  const recargarTodo = useCallback(async () => {
    setCargando(true);
    try {
      const datosTienda = await tiendaApi.obtenerTienda(clave, entorno);
      setTienda(datosTienda);
      if (datosTienda.abierta) {
        const catalogo = await tiendaApi.obtenerProductos(datosTienda.sucursalId, datosTienda.entorno);
        setProductos(catalogo);
      }
    } catch {
      /* mantener estado anterior */
    } finally {
      setCargando(false);
    }
  }, [clave, entorno]);

  // ── Derivados ──────────────────────────────────────────────────────────
  const porId = useMemo(() => new Map(productos.map((p) => [p.productoId, p])), [productos]);

  const filtrados = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
    if (palabras.length === 0) return productos;
    return productos.filter((p) => {
      const texto = normalizar(`${p.nombre} ${p.categoria ?? ""} ${p.incluye.join(" ")}`);
      return palabras.every((w) => texto.includes(w));
    });
  }, [productos, busqueda]);

  // Combos primero y luego una sección por categoría, en el orden del catálogo.
  const secciones = useMemo(() => {
    const mapa = new Map<string, ProductoPublico[]>();
    for (const p of filtrados) {
      const nombre = p.esCombo ? SECCION_COMBOS : (p.categoria ?? SECCION_OTROS);
      const lista = mapa.get(nombre);
      if (lista) lista.push(p);
      else mapa.set(nombre, [p]);
    }
    return Array.from(mapa, ([nombre, items]) => ({ nombre, items })).sort((a, b) =>
      a.nombre === SECCION_COMBOS ? -1 : b.nombre === SECCION_COMBOS ? 1 : 0,
    );
  }, [filtrados]);

  // Secciones destacadas antes de los combos y las categorías. Solo sin búsqueda:
  // quien busca ya sabe lo que quiere y le estorbarían.
  const destacadas = useMemo(() => {
    if (normalizar(busqueda).trim()) return [];
    const lista: { nombre: string; items: ProductoPublico[] }[] = [];

    const repetir = Object.keys(ultimoPedido)
      .map((id) => porId.get(Number(id)))
      .filter((p): p is ProductoPublico => !!p && p.disponible);
    if (repetir.length > 0) lista.push({ nombre: SECCION_PEDIR_DE_NUEVO, items: repetir });

    const vendidos = productos
      .filter((p) => p.disponible && p.rankingVentas != null)
      .sort((a, b) => (a.rankingVentas ?? 0) - (b.rankingVentas ?? 0))
      .slice(0, MAX_MAS_VENDIDOS);
    if (vendidos.length >= MIN_MAS_VENDIDOS) lista.push({ nombre: SECCION_MAS_VENDIDOS, items: vendidos });

    return lista;
  }, [busqueda, ultimoPedido, porId, productos]);

  const resumenSecciones = useMemo(
    () => [...destacadas, ...secciones].map((s) => ({ nombre: s.nombre, cantidad: s.items.length })),
    [destacadas, secciones],
  );

  // Logo de empresa: prioridad al logo PDF del DTO, fallback a localStorage
  const logoEmpresaUrl = useMemo(() => {
    if (tienda?.logoBase64) return toLogoUrl(tienda.logoBase64);
    if (typeof window !== "undefined" && tienda?.ruc) {
      const cached =
        localStorage.getItem(`logo_pdf_cache_${tienda.ruc}`) ||
        localStorage.getItem(`logo_cache_${tienda.ruc}`);
      if (cached) return toLogoUrl(cached);
    }
    return null;
  }, [tienda?.logoBase64, tienda?.ruc]);

  const cantidadCombos = useMemo(() => productos.filter((p) => p.esCombo).length, [productos]);

  const inputBusquedaRef = useRef<HTMLInputElement>(null);

  // Atajo "/" en escritorio para enfocar rápido el buscador.
  useEffect(() => {
    const alTecla = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const editando = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !editando && !mostrarCheckout) {
        e.preventDefault();
        inputBusquedaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", alTecla);
    return () => window.removeEventListener("keydown", alTecla);
  }, [mostrarCheckout]);

  const irASeccion = (nombre: string) => {
    setSeccionActiva(nombre);
    const seccion = document.getElementById(idSeccion(nombre));
    if (!seccion) return;
    // Las categorías fuera de pantalla todavía no tienen su alto real (se dibujan al
    // llegar a ellas), así que el destino se mueve mientras se renderizan: se salta
    // y se corrige hasta que la posición queda quieta.
    let intentos = 0;
    const ajustar = () => {
      seccion.scrollIntoView({ behavior: "instant", block: "start" });
      const posicion = seccion.getBoundingClientRect().top;
      if (++intentos >= 10) return;
      setTimeout(() => {
        if (Math.abs(seccion.getBoundingClientRect().top - posicion) > 2) ajustar();
      }, 80);
    };
    ajustar();
  };

  const lineas: LineaCarrito[] = useMemo(
    () =>
      Object.entries(carrito)
        .map(([id, cantidad]) => ({ producto: porId.get(Number(id)), cantidad }))
        .filter((l): l is LineaCarrito => !!l.producto && l.producto.disponible && l.cantidad > 0),
    [carrito, porId],
  );

  const totalUnidades = lineas.reduce((s, l) => s + l.cantidad, 0);
  const total = lineas.reduce((s, l) => s + Math.round(l.producto.precio * l.cantidad * 100) / 100, 0);

  const cambiarCantidad = useCallback((producto: ProductoPublico, delta: number) => {
    setCarrito((prev) => {
      const actual = prev[producto.productoId] ?? 0;
      const maximo = producto.stockDisponible ?? 999;
      let nueva = actual + delta;
      if (nueva > maximo) {
        setAviso(`Solo quedan ${maximo} de "${producto.nombre}"`);
        nueva = maximo;
      }
      const siguiente = { ...prev };
      if (nueva <= 0) delete siguiente[producto.productoId];
      else siguiente[producto.productoId] = nueva;
      return siguiente;
    });
  }, []);

  /** Completa el carrito con lo del pedido anterior (respeta el stock de cada producto). */
  const repetirPedido = (items: ProductoPublico[]) => {
    for (const p of items) {
      const faltan = (ultimoPedido[p.productoId] ?? 0) - (carrito[p.productoId] ?? 0);
      if (faltan > 0) cambiarCantidad(p, faltan);
    }
    setAviso("Agregamos lo que pediste la última vez");
  };

  const alCrearPedido = (creado: PedidoCreado, enlace: string | null) => {
    if (!sucursalId) return;
    const pedido: Carrito = Object.fromEntries(lineas.map((l) => [l.producto.productoId, l.cantidad]));
    guardarLocal(claveUltimoPedido(sucursalId), pedido);
    setUltimoPedido(pedido);
    setCarrito({});
    guardarLocal(clavePedido(sucursalId), creado.token);
    setTokenPedido(creado.token);
    guardarLocal(claveWhatsapp(sucursalId), enlace);
    setEnlacePedido(enlace);
    setMostrarCheckout(false);
    setVerSeguimiento(true);
    window.scrollTo({ top: 0 });
  };

  const alTerminarPedido = () => {
    if (sucursalId) {
      guardarLocal(clavePedido(sucursalId), null);
      guardarLocal(claveWhatsapp(sucursalId), null);
    }
    setEnlacePedido(null);
    setTokenPedido(null);
    setVerSeguimiento(false);
    void recargarProductos();
  };

  // ── Pantallas de estado ────────────────────────────────────────────────
  if (cargando) {
    return (
      <PantallaCentrada>
        <Loader2 className="w-8 h-8 animate-spin text-[var(--t-pri,#0B1F49)]" />
        <p className="text-sm font-medium text-slate-500">Cargando tienda…</p>
      </PantallaCentrada>
    );
  }

  if (error || !tienda) {
    return (
      <PantallaCentrada>
        <div className="h-16 w-16 rounded-2xl bg-slate-100 flex items-center justify-center">
          <Store className="w-8 h-8 text-slate-400" />
        </div>
        <h1 className="text-lg font-bold text-slate-800">Tienda no disponible</h1>
        <p className="text-sm text-slate-500 max-w-xs text-center">
          {error ?? "Esta tienda no está recibiendo pedidos en este momento."}
        </p>
      </PantallaCentrada>
    );
  }

  if (tokenPedido && verSeguimiento) {
    return (
      <SeguimientoPedido
        token={tokenPedido}
        tienda={tienda}
        enlaceWhatsapp={enlacePedido}
        onSeguirComprando={() => setVerSeguimiento(false)}
        onPedidoTerminado={alTerminarPedido}
      />
    );
  }

  // Fuera de horario: aviso de cerrado en vez del catálogo. Si el cliente ya tiene
  // un pedido en curso (de cuando la tienda sí estaba abierta) igual puede seguirlo.
  if (!tienda.abierta) {
    return (
      <PantallaCerrada
        tienda={tienda}
        logoEmpresaUrl={logoEmpresaUrl}
        tienePedidoEnCurso={!!tokenPedido}
        onVerPedido={() => setVerSeguimiento(true)}
        onReintentar={recargarTodo}
      />
    );
  }

  const nombreEmpresa = tienda.nombreTienda.trim();
  const direccionCompleta = tienda.direccion?.toUpperCase() || "";

  // Mesa del QR (…?mesa=3). Solo vale si la tienda lleva a la mesa y, con mesas
  // numeradas, si esa mesa existe; si no, el cliente elige cómo recibir el pedido.
  // El número del enlace es el del QR: si los stickers se pegaron cruzados, el negocio
  // indicó en qué mesa quedó cada QR y el pedido sale a nombre de esa mesa.
  const numeroMesa = mesaInicial ? parseInt(mesaInicial, 10) : NaN;
  const cantidadMesas = tienda.cantidadMesas ?? 0;
  const mesaQr = !mesaInicial || !tienda.permiteMesa
    ? null
    : !cantidadMesas
      ? mesaInicial.trim()
      : numeroMesa >= 1 && numeroMesa <= cantidadMesas
        ? String(mesaDeQr(tienda.mesasQr, numeroMesa))
        : null;

  // Safari de iPhone desplaza la página al enfocar un campo que está en una barra
  // fija, aunque ya esté a la vista. En la franja se enfoca sin desplazar y, por
  // si Safari igual mueve la página al abrir el teclado, se la devuelve a su lugar.
  const enfocarSinDesplazar = (e: React.TouchEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    if (document.activeElement === input) return;
    e.preventDefault();
    const y = window.scrollY;
    const volver = () => {
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    };
    window.addEventListener("scroll", volver, { passive: true });
    setTimeout(() => window.removeEventListener("scroll", volver), 900);
    input.focus({ preventScroll: true });
  };

  // Mismo campo en la tarjeta del buscador y en la franja fija del celular. En
  // celular la letra va a 16 px: con menos, el iPhone hace zoom al tocarlo y
  // desplaza la página.
  const campoBusqueda = (enFranja: boolean) => (
    <div className="relative flex-1 group/search">
      <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-200 ${busqueda ? "text-[var(--t-pri,#0B1F49)]" : "text-slate-400 group-focus-within/search:text-[var(--t-pri,#0B1F49)]"}`} />
      <input
        ref={enFranja ? undefined : inputBusquedaRef}
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        onTouchEnd={enFranja ? enfocarSinDesplazar : undefined}
        placeholder="¿Qué se te antoja hoy?"
        className={`w-full ${enFranja ? "h-9 rounded-lg pl-9 pr-8" : "h-10 sm:h-11 rounded-xl pl-10 pr-24"} bg-white border border-slate-200/90 text-base sm:text-xs font-medium text-slate-800 outline-none placeholder:text-slate-400 placeholder:font-normal focus:bg-white focus:border-[var(--t-pri,#0B1F49)] focus:ring-4 focus:ring-[var(--t-pri,#0B1F49)]/10 transition-all duration-200`}
      />
      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
        {busqueda ? (
          <>
            {!enFranja && (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--t-pri,#0B1F49)]/10 text-[var(--t-pri,#0B1F49)] text-[10px] font-bold tabular-nums">
                {filtrados.length} {filtrados.length === 1 ? "resultado" : "resultados"}
              </span>
            )}
            <button
              type="button"
              onClick={() => setBusqueda("")}
              aria-label="Limpiar búsqueda"
              className="p-1 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-200/70 active:scale-90 transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </>
        ) : (
          !enFranja && (
            <kbd className="hidden md:inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-400 bg-white border border-slate-200/80 rounded-md shadow-2xs pointer-events-none">
              /
            </kbd>
          )
        )}
      </div>
    </div>
  );

  // ── Catálogo ───────────────────────────────────────────────────────────
  return (
    <div
      className="min-h-screen pb-32 transition-colors selection:bg-[var(--t-sec,#FBBF24)] selection:text-[var(--t-sobre-sec,#0F172A)]"
      style={{
        backgroundColor: "var(--t-fondo, #f8fafc)",
        color: "var(--t-sobre-fondo, #0F172A)",
      }}
    >
      {/* ══════════════ TOP NAVBAR ══════════════ */}
      <nav
        style={{ backgroundColor: "color-mix(in srgb, var(--t-pri, #0B1F49) 68%, #020617)" }}
        className="border-b border-white/10 sm:sticky sm:top-0 z-40"
      >
        <div className="mx-auto max-w-6xl px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {logoEmpresaUrl ? (
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 350, damping: 25 }}
                className="h-10 w-10 shrink-0 rounded-xl bg-white p-1 flex items-center justify-center overflow-hidden shadow-md"
              >
                <img src={logoEmpresaUrl} alt={nombreEmpresa} className="w-full h-full object-contain rounded-lg" />
              </motion.div>
            ) : (
              <div className="h-10 w-10 shrink-0 rounded-xl bg-[var(--t-pri,#0B1F49)] text-white flex items-center justify-center font-black text-base border border-white/15 shadow-md">
                {nombreEmpresa.charAt(0) || "T"}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white uppercase leading-tight truncate">
                {nombreEmpresa}
              </h1>
              {direccionCompleta && (
                <p className="text-[11px] font-medium tracking-wide text-slate-300 truncate flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-[var(--t-sec,#FBBF24)] shrink-0" />
                  <span className="truncate">{direccionCompleta} · MINI MARKET</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {mesaQr && (
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--t-sec,#FBBF24)] text-[var(--t-sobre-sec,#0F172A)] text-xs font-extrabold shadow-sm">
                <UtensilsCrossed className="w-3.5 h-3.5" /> Mesa {mesaQr}
              </span>
            )}

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => (totalUnidades > 0 ? setMostrarCheckout(true) : undefined)}
              className={`group relative flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-full border text-xs font-bold transition-all duration-200 ${
                totalUnidades > 0
                  ? "bg-black/35 hover:bg-black/50 border-[var(--t-sec,#FBBF24)]/60 text-white shadow-lg shadow-black/30 cursor-pointer"
                  : "bg-black/25 hover:bg-black/40 border-white/15 text-white"
              }`}
            >
              <ShoppingBag className={`w-3.5 h-3.5 transition-transform duration-200 group-hover:-rotate-6 ${totalUnidades > 0 ? "text-[var(--t-sec,#FBBF24)]" : "text-white/80"}`} />
              <span>Mi pedido</span>
              {totalUnidades > 0 && (
                <span className="hidden sm:inline text-white/40 font-normal">·</span>
              )}
              {totalUnidades > 0 && (
                <span className="hidden sm:inline font-extrabold text-[var(--t-sec,#FBBF24)] tabular-nums">
                  {formatoSoles(total)}
                </span>
              )}
              <motion.span
                key={totalUnidades}
                initial={{ scale: 0.7 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 20 }}
                className="min-w-5.5 h-5.5 px-1.5 rounded-full bg-[var(--t-sec,#FBBF24)] text-[var(--t-sobre-sec,#0F172A)] font-black text-[11px] flex items-center justify-center tabular-nums shadow-xs"
              >
                {totalUnidades}
              </motion.span>
            </motion.button>
          </div>
        </div>
      </nav>

      {/* Barra vertical de scroll personalizada con los colores del tema de la tienda */}
      <style>{`
        html {
          scrollbar-width: thin;
          scrollbar-color: var(--t-pri, #0B1F49) var(--t-fondo, #f8fafc);
        }
        ::-webkit-scrollbar {
          width: 9px;
          height: 9px;
        }
        ::-webkit-scrollbar-track {
          background: var(--t-fondo, #f8fafc);
        }
        ::-webkit-scrollbar-thumb {
          background: color-mix(in srgb, var(--t-pri, #0B1F49) 65%, transparent);
          border-radius: 9999px;
          border: 2px solid var(--t-fondo, #f8fafc);
        }
        ::-webkit-scrollbar-thumb:hover {
          background: var(--t-sec, #FBBF24);
        }
      `}</style>

      {/* ══════════════ HERO BANNER COMPACTO Y PROFUNDO ══════════════ */}
      <header
        style={{
          // El mismo tono que la barra del celular (colorEncabezadoTienda en lib/colores).
          backgroundColor: "var(--t-encabezado, color-mix(in srgb, var(--t-pri, #0B1F49) 68%, #020617))",
        }}
        className="relative text-[var(--t-sobre-pri,#FFFFFF)] pt-4 pb-9 sm:pt-5 sm:pb-10 px-4 overflow-hidden"
      >
        <div className="relative mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
          {/* Columna Izquierda */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="lg:col-span-6 space-y-3"
          >
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-[1.1]">
              Haz tu pedido <br className="hidden sm:inline" />
              <span className="relative inline-block text-[var(--t-sec,#FBBF24)]">
                desde donde estés
                <svg
                  aria-hidden="true"
                  viewBox="0 0 220 12"
                  fill="none"
                  className="pointer-events-none absolute -bottom-1 left-0 w-full h-2 text-[var(--t-sec,#FBBF24)]/55"
                >
                  <path
                    d="M3 9C55 2.5 155 2.5 217 9"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h2>

            <p className="text-xs sm:text-sm text-slate-200 max-w-lg leading-relaxed font-normal">
              {/* El mensaje de bienvenida de la tienda; sin mensaje, uno según cómo atiende. */}
              {tienda.mensaje?.trim()
                ? tienda.mensaje.trim()
                : mesaQr
                  ? `Pide desde tu celular y te lo llevamos a la mesa ${mesaQr}. Rápido, fácil y sin colas.`
                  : tienda.permiteMesa && (tienda.cantidadMesas ?? 0) === 0
                    ? tienda.permiteDelivery
                      ? "Recógelo en tienda, pídelo a tu mesa o te lo llevamos a tu casa. Rápido, fácil y sin colas."
                      : "Recógelo listo en tienda o pídelo directo a tu mesa si estás en el local. Rápido, fácil y sin colas."
                    : tienda.permiteDelivery
                      ? "Recógelo listo en tienda o te lo llevamos a tu casa. Rápido, fácil y sin colas."
                      : "Recógelo listo en tienda. Rápido, fácil y sin colas."}
            </p>

            {/* Botones de Acción */}
            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => irASeccion(SECCION_COMBOS)}
                className="group relative overflow-hidden inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--t-sec,#FBBF24)] text-[var(--t-sobre-sec,#0F172A)] font-extrabold text-xs shadow-lg shadow-[var(--t-sec,#FBBF24)]/30 transition-all cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5 transition-transform duration-300 group-hover:scale-110" />
                <span>Ver combos</span>
                {cantidadCombos > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px] font-black tabular-nums leading-none">
                    {cantidadCombos}
                  </span>
                )}
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.02, y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  const cat = secciones.find((s) => s.nombre !== SECCION_COMBOS)?.nombre;
                  if (cat) irASeccion(cat);
                }}
                className="hidden sm:inline-flex group items-center gap-2 px-4 py-2.5 rounded-xl bg-black/30 hover:bg-black/45 text-white border border-white/15 font-bold text-xs transition-all cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[var(--t-sec,#FBBF24)] transition-transform duration-300 group-hover:rotate-45" />
                <span>Explorar categorías</span>
              </motion.button>
            </div>

            {/* Franja compacta de métricas con contraste nítido */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <div className="inline-flex items-center gap-2 rounded-xl bg-black/30 border border-white/12 px-3 py-1.5">
                <ShoppingBag className="w-3.5 h-3.5 text-[var(--t-sec,#FBBF24)] shrink-0" />
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs sm:text-sm font-black text-white tabular-nums">{productos.length}+</span>
                  <span className="text-[11px] text-slate-300">productos</span>
                </div>
              </div>

              <div className="inline-flex items-center gap-2 rounded-xl bg-black/30 border border-white/12 px-3 py-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs sm:text-sm font-black text-white tabular-nums">S/ 0</span>
                  <span className="text-[11px] text-slate-300">comisión</span>
                </div>
              </div>

              <div className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-black/30 border border-white/12 px-3 py-1.5">
                <Zap className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-[11px] font-bold text-white">Atención sin colas</span>
              </div>
            </div>

            {tokenPedido && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => setVerSeguimiento(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--t-sec,#FBBF24)]/25 to-black/30 border border-[var(--t-sec,#FBBF24)]/45 px-3.5 py-2 text-xs font-bold text-white shadow-md transition-all"
              >
                <Receipt className="w-3.5 h-3.5 text-[var(--t-sec,#FBBF24)]" />
                <span>Tienes un pedido en curso · Ver estado</span>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--t-sec,#FBBF24)]" />
              </motion.button>
            )}
          </motion.div>

          {/* Columna Derecha – Animación del celular a la canasta (solo en escritorio) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: "easeOut" }}
            className="hidden lg:block lg:col-span-6 relative w-full max-w-[450px] ml-auto"
          >
            <div className="relative aspect-[480/276] w-full">
              <AnimacionPedido titulo="Haz tu pedido desde donde estés" />
            </div>
          </motion.div>
        </div>
      </header>

      {/* ══════════════ BARRA DE BÚSQUEDA Y CATEGORÍAS ══════════════ */}
      {/* En escritorio queda fija bajo el encabezado. En celular se desplaza con la
          página y, al salir de la pantalla, aparece la franja azul de abajo. */}
      <div
        id="catalogo-completo"
        ref={setMarcaBuscador}
        className="relative sm:sticky sm:top-[58px] z-30 -mt-7 mx-auto max-w-6xl px-4"
      >
        <div
          className="relative backdrop-blur-xl rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 border space-y-2.5"
          style={{
            backgroundColor: "var(--t-tarjeta, rgba(255, 255, 255, 0.96))",
            borderColor: "var(--t-tarjeta-borde, rgba(226, 232, 240, 0.9))",
          }}
        >
          {campoBusqueda(false)}
          {secciones.length > 0 && (
            <BarraCategorias
              secciones={resumenSecciones}
              activa={seccionActiva}
              iconos={ICONOS_SECCION}
              onElegir={irASeccion}
            />
          )}
        </div>
      </div>

      {/* Celular: franja azul fija con el buscador. Va fuera del flujo de la página,
          así que aparecer o desaparecer no mueve el contenido: antes la tarjeta
          cambiaba de alto al fijarse y, al abrirse el teclado, la página subía y
          bajaba sola. */}
      {buscadorFijo && (
        <div style={{ backgroundColor: "color-mix(in srgb, var(--t-pri, #0B1F49) 68%, #020617)" }} className="sm:hidden fixed inset-x-0 top-0 z-40 px-3 py-2 border-b border-white/10">
          <div className="relative flex items-center gap-2">
            {secciones.length > 0 && (
              <BarraCategorias
                secciones={resumenSecciones}
                activa={seccionActiva}
                iconos={ICONOS_SECCION}
                compacto
                onElegir={irASeccion}
              />
            )}
            {campoBusqueda(true)}
          </div>
        </div>
      )}

      {/* ══════════════ CATÁLOGO ══════════════ */}
      <main className="mx-auto max-w-6xl px-4 pt-6 space-y-8">
        {destacadas.map((d) => {
          const esRepetir = d.nombre === SECCION_PEDIR_DE_NUEVO;
          const { Icono, clase } = ICONOS_SECCION[d.nombre];
          return (
            <section key={d.nombre} id={idSeccion(d.nombre)} data-seccion={d.nombre} className="scroll-mt-20 sm:scroll-mt-44">
              <div className="mb-3.5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="h-7 w-7 rounded-lg bg-white shadow-xs border border-slate-200/80 flex items-center justify-center shrink-0">
                      <Icono className={`w-4 h-4 ${clase}`} />
                    </span>
                    <h2 className="text-base sm:text-xl font-black tracking-tight" style={{ color: "var(--t-sobre-fondo, #0f172a)" }}>
                      {d.nombre}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {esRepetir ? "Lo que pediste la última vez" : "Los favoritos que más piden nuestros clientes"}
                  </p>
                </div>
                {esRepetir && (
                  <button
                    type="button"
                    onClick={() => repetirPedido(d.items)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[var(--t-pri,#0B1F49)] hover:bg-[var(--t-pri-hover,#122852)] px-4 py-2 text-xs font-bold text-[var(--t-sobre-pri,#FFFFFF)] shadow-sm active:scale-95 transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Agregar todo
                  </button>
                )}
              </div>

              {/* Celular: una fila que se desliza con el dedo. Escritorio: cuadrícula. */}
              <div className="py-1 flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-6 lg:overflow-visible">
                {d.items.map((p) => (
                  <div key={p.productoId} className="grid w-38 sm:w-44 lg:w-auto shrink-0 snap-start">
                    <TarjetaProducto producto={p} cantidad={carrito[p.productoId] ?? 0} onCambiar={cambiarCantidad} />
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {secciones.length === 0 ? (
          <div className="py-16 flex flex-col items-center gap-3 text-center">
            <div className="h-14 w-14 rounded-2xl bg-slate-200/60 flex items-center justify-center text-slate-400">
              <PackageSearch className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-700">
                {productos.length === 0 ? "Esta tienda aún no tiene productos" : "No encontramos coincidencias"}
              </p>
              <p className="text-xs text-slate-500">
                {productos.length === 0 ? "Vuelve a intentarlo en unos minutos." : "Prueba buscando con otra palabra o explora las categorías."}
              </p>
            </div>
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                className="mt-1 px-4 py-2 rounded-xl bg-[var(--t-pri,#0B1F49)] text-white text-xs font-bold hover:opacity-90 transition-opacity"
              >
                Ver todo el catálogo
              </button>
            )}
          </div>
        ) : (
          secciones.map((s) => (
            // content-visibility: con ~1000 productos, el navegador solo dibuja las
            // categorías que están en pantalla; el resto, al llegar a ellas.
            <section
              key={s.nombre}
              id={idSeccion(s.nombre)}
              data-seccion={s.nombre}
              className="scroll-mt-20 sm:scroll-mt-44 [content-visibility:auto] [contain-intrinsic-size:auto_900px]"
            >
              <div className="mb-3.5 flex items-end justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    {s.nombre === SECCION_COMBOS && (
                      <span className="h-7 w-7 rounded-lg bg-[var(--t-sec,#FBBF24)]/20 border border-[var(--t-sec,#FBBF24)]/40 flex items-center justify-center shrink-0">
                        <Gift className="w-4 h-4 text-[var(--t-sec,#FBBF24)]" />
                      </span>
                    )}
                    <h2 className="text-base sm:text-xl font-black tracking-tight" style={{ color: "var(--t-sobre-fondo, #0f172a)" }}>
                      {s.nombre}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200/75 text-slate-600 text-[11px] font-bold tabular-nums">
                      {s.items.length}
                    </span>
                  </div>
                  {s.nombre === SECCION_COMBOS && (
                    <p className="text-xs text-slate-500 mt-1">Paquetes armados listos para ahorrar</p>
                  )}
                </div>
                {s.nombre !== SECCION_COMBOS && (
                  <button
                    type="button"
                    onClick={() => irASeccion(s.nombre)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--t-pri,#0B1F49)] hover:underline"
                  >
                    <span>Ver sección</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {s.nombre === SECCION_COMBOS ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {s.items.map((p) => (
                    <TarjetaCombo key={p.productoId} producto={p} cantidad={carrito[p.productoId] ?? 0} onCambiar={cambiarCantidad} />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {s.items.map((p) => (
                    <TarjetaProducto key={p.productoId} producto={p} cantidad={carrito[p.productoId] ?? 0} onCambiar={cambiarCantidad} />
                  ))}
                </div>
              )}
            </section>
          ))
        )}
      </main>

      {/* Aviso flotante */}
      <AnimatePresence>
        {aviso && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="fixed left-1/2 -translate-x-1/2 bottom-24 z-40 max-w-[calc(100%-2rem)] rounded-xl bg-slate-900/95 backdrop-blur-md border border-white/10 text-white text-xs font-semibold px-4 py-2.5 shadow-xl flex items-center gap-2"
          >
            <Check className="w-3.5 h-3.5 text-[var(--t-sec,#FBBF24)] shrink-0" />
            <span>{aviso}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Barra flotante inferior compacta */}
      <AnimatePresence>
        {totalUnidades > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="fixed inset-x-0 bottom-0 z-30 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-slate-50 via-slate-50/90 to-transparent pointer-events-none"
          >
            <button
              type="button"
              onClick={() => setMostrarCheckout(true)}
              className="pointer-events-auto group mx-auto max-w-4xl w-full flex items-center gap-2.5 rounded-xl bg-[var(--t-pri,#0B1F49)] hover:bg-[var(--t-pri-hover,#122852)] text-[var(--t-sobre-pri,#FFFFFF)] px-3.5 py-[11.5px] shadow-xl shadow-[var(--t-pri,#0B1F49)]/25 active:scale-[0.99] transition-all text-sm cursor-pointer"
            >
              <span className="relative flex items-center">
                <ShoppingBag className="w-4 h-4 text-[var(--t-sec,#FBBF24)]" />
                <motion.span
                  key={totalUnidades}
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-[var(--t-sec,#FBBF24)] text-[9px] font-black text-[var(--t-sobre-sec,#0F172A)] flex items-center justify-center tabular-nums"
                >
                  {totalUnidades}
                </motion.span>
              </span>
              <span className="flex-1 text-left font-bold text-sm">Ver mi pedido</span>
              <span className="font-extrabold tabular-nums text-sm">{formatoSoles(total)}</span>
              <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Checkout */}
      {mostrarCheckout && (
        <CheckoutPedido
          tienda={tienda}
          mesaQr={mesaQr}
          lineas={lineas}
          total={total}
          onCambiarCantidad={cambiarCantidad}
          onCerrar={() => setMostrarCheckout(false)}
          onCreado={alCrearPedido}
          onCatalogoDesactualizado={recargarProductos}
        />
      )}
    </div>
  );
}

// ══════════════ COMPONENTES AUXILIARES ══════════════

function PantallaCentrada({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 px-6">{children}</div>
  );
}

function formatoHora12(hora?: string | null): string {
  if (!hora) return "";
  const partes = hora.split(":");
  const h = parseInt(partes[0], 10);
  const m = partes[1] ?? "00";
  if (isNaN(h)) return hora;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${ampm}`;
}

const DIAS_CONFIG = [
  { num: 1, letra: "L", nombre: "Lunes" },
  { num: 2, letra: "M", nombre: "Martes" },
  { num: 3, letra: "X", nombre: "Miércoles" },
  { num: 4, letra: "J", nombre: "Jueves" },
  { num: 5, letra: "V", nombre: "Viernes" },
  { num: 6, letra: "S", nombre: "Sábado" },
  { num: 0, letra: "D", nombre: "Domingo" },
];

function PantallaCerrada({
  tienda,
  logoEmpresaUrl,
  tienePedidoEnCurso,
  onVerPedido,
  onReintentar,
}: {
  tienda: TiendaPublica;
  logoEmpresaUrl: string | null;
  tienePedidoEnCurso: boolean;
  onVerPedido: () => void;
  onReintentar?: () => Promise<void>;
}) {
  const [actualizando, setActualizando] = useState(false);

  // Horario de cada día. Tiendas configuradas antes tienen el mismo horario para
  // todos los días marcados: se arma igual, día por día.
  const horario = useMemo(() => {
    if (tienda.horario?.length) return tienda.horario;
    const dias = (tienda.diasAtencion ?? "0,1,2,3,4,5,6")
      .split(",")
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !isNaN(n));
    return dias.map((dia) => ({ dia, abre: tienda.horaApertura || "08:00", cierra: tienda.horaCierre || "20:00" }));
  }, [tienda.horario, tienda.diasAtencion, tienda.horaApertura, tienda.horaCierre]);

  const hoy = new Date().getDay();

  const handleActualizar = async () => {
    if (actualizando || !onReintentar) return;
    setActualizando(true);
    try {
      await onReintentar();
    } finally {
      setTimeout(() => setActualizando(false), 500);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[var(--t-pri,#0B1F49)] via-[var(--t-pri-oscuro,#040b17)] to-[var(--t-pri-oscuro,#040b17)] text-white flex flex-col justify-between selection:bg-[var(--t-sec,#FBBF24)] selection:text-[var(--t-sobre-sec,#0F172A)]">
      {/* ── Top Bar de la Tienda ── */}
      <header className="border-b border-white/10 bg-[var(--t-pri,#0B1F49)]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="mx-auto max-w-4xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {logoEmpresaUrl ? (
              <div className="h-9 w-9 shrink-0 rounded-xl bg-white p-1 flex items-center justify-center overflow-hidden border border-white/20 shadow-sm">
                <img src={logoEmpresaUrl} alt={tienda.nombreTienda} className="w-full h-full object-contain" />
              </div>
            ) : (
              <div className="h-9 w-9 shrink-0 rounded-xl bg-[var(--t-pri-claro,#132c5e)] text-white flex items-center justify-center font-black text-sm border border-white/15">
                {tienda.nombreTienda.charAt(0) || "T"}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm font-black tracking-tight uppercase leading-tight truncate text-white">
                {tienda.nombreTienda}
              </h1>
              {tienda.direccion && (
                <p className="text-[10px] text-white/70 truncate">
                  {tienda.direccion.toUpperCase()}
                </p>
              )}
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300 text-xs font-medium shrink-0">
            <Clock className="w-3.5 h-3.5 text-[var(--t-sec,#FBBF24)]" />
            <span>Cerrado por ahora</span>
          </div>
        </div>
      </header>

      {/* ── Tarjeta Central Principal ── */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="relative w-full max-w-md mx-auto">
          {/* Luces de ambiente sutiles */}
          <div className="pointer-events-none absolute -top-16 -left-16 w-72 h-72 bg-[var(--t-sec,#FBBF24)]/10 rounded-full blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -right-16 w-72 h-72 bg-blue-500/10 rounded-full blur-3xl" />

          <div className="relative flex flex-col gap-6">
            {/* Cabecera del aviso con Logo y Estado */}
            <div className="flex flex-col items-center text-center gap-3">
              {logoEmpresaUrl ? (
                <div className="h-20 w-20 rounded-2xl bg-white p-2 flex items-center justify-center shadow-xl border border-white/30">
                  <img src={logoEmpresaUrl} alt={tienda.nombreTienda} className="w-full h-full object-contain" />
                </div>
              ) : (
                <div className="h-16 w-16 rounded-2xl bg-[var(--t-pri-claro,#132c5e)] border border-white/20 text-[var(--t-sec,#FBBF24)]/40 flex items-center justify-center shadow-lg shadow-blue-900/40">
                  <Clock className="w-8 h-8" />
                </div>
              )}

              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[var(--t-sec,#FBBF24)] text-xs font-bold uppercase tracking-wider">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Fuera de horario de atención</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight pt-1">
                  Por ahora estamos cerrados
                </h2>
                <p className="text-xs sm:text-sm text-slate-300/90 max-w-md mx-auto leading-relaxed">
                  {tienda.mensajeCerrado && !tienda.mensajeCerrado.includes("temporalmente")
                    ? tienda.mensajeCerrado
                    : "En este momento no estamos recibiendo pedidos en línea. Consulta nuestros horarios y servicios a continuación para visitarnos o pedir al abrir."}
                </p>
              </div>
            </div>

            {/* Bloque Destacado: Horario de Atención */}
            <div className="rounded-2xl bg-[var(--t-pri-oscuro,#040b17)]/90 border border-white/10 p-4 sm:p-5 flex flex-col gap-3.5 shadow-inner">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/70 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--t-sec,#FBBF24)]" />
                  Horario de atención
                </span>
              </div>

              {/* Horario día por día: cada día puede abrir y cerrar a una hora distinta. */}
              <ul className="space-y-1">
                {DIAS_CONFIG.map((dia) => {
                  const turno = horario.find((t) => t.dia === dia.num);
                  const esHoy = dia.num === hoy;
                  return (
                    <li
                      key={dia.num}
                      className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-sm ${
                        esHoy ? "bg-[var(--t-sec,#FBBF24)]/15 border border-[var(--t-sec,#FBBF24)]/30" : ""
                      }`}
                    >
                      <span className={`font-semibold ${esHoy ? "text-[var(--t-sec,#FBBF24)]/40" : turno ? "text-white" : "text-slate-500"}`}>
                        {dia.nombre}
                        {esHoy && <span className="ml-1.5 text-[10px] font-bold uppercase text-[var(--t-sec,#FBBF24)]">hoy</span>}
                      </span>
                      <span className={`tabular-nums ${turno ? "text-slate-200" : "text-slate-500"}`}>
                        {turno ? `${formatoHora12(turno.abre)} – ${formatoHora12(turno.cierra)}` : "Cerrado"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Aviso de pedido previo si existe */}
            {tienePedidoEnCurso && (
              <button
                type="button"
                onClick={onVerPedido}
                className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-[var(--t-sec,#FBBF24)]/20 to-[var(--t-sec,#FBBF24)]/10 border border-[var(--t-sec,#FBBF24)]/40 text-white text-xs font-bold hover:bg-[var(--t-sec,#FBBF24)]/25 transition-all shadow-lg shadow-[var(--t-sec,#FBBF24)]/10"
              >
                <span className="flex items-center gap-2 text-[var(--t-sec,#FBBF24)]/40">
                  <Receipt className="w-4 h-4" />
                  Tienes un pedido en curso · Ver seguimiento
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--t-sec,#FBBF24)]/40" />
              </button>
            )}

            {/* Botón de comprobación */}
            <div className="pt-1">
              <button
                type="button"
                onClick={handleActualizar}
                disabled={actualizando}
                className="w-full py-3.5 px-4 rounded-xl bg-[var(--t-sec,#FBBF24)] hover:brightness-110 text-[var(--t-sobre-sec,#0F172A)] font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shadow-lg shadow-[var(--t-sec,#FBBF24)]/20"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${actualizando ? "animate-spin" : ""}`} />
                <span>{actualizando ? "Comprobando apertura…" : "Comprobar si ya abrió"}</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-white/10 py-4 px-4 text-center text-xs text-slate-400">
        <p className="font-semibold text-slate-300">{tienda.nombreTienda}</p>
        {tienda.direccion && <p className="text-[11px] text-slate-500 mt-0.5">{tienda.direccion}</p>}
      </footer>
    </div>
  );
}

function ImagenProducto({ producto: p, className }: { producto: ProductoPublico; className: string }) {
  // Primero la variante liviana; si Cloudflare aún no la generó, la original.
  const [intento, setIntento] = useState<"thumbnail" | "original" | "fallo">("thumbnail");
  // Hasta que carga, la imagen va invisible: si no, el navegador pinta su texto
  // alternativo encima de la tarjeta mientras descarga.
  const [cargada, setCargada] = useState(false);
  const sinImagen = !p.urlImagen || intento === "fallo";

  return (
    <div className={`${className} relative flex items-center justify-center ${cargada ? "" : "bg-white"}`}>
      {sinImagen ? (
        <div className="flex flex-col items-center justify-center text-slate-300 gap-1 p-2 text-center">
          <ImageOff className="w-7 h-7" />
          <span className="text-[10px] text-slate-400 font-medium line-clamp-1">{p.nombre}</span>
        </div>
      ) : (
        <>
          {!cargada && <ImageIcon className="w-6 h-6 text-slate-300 animate-pulse" />}
          <img
            src={intento === "thumbnail" ? conVarianteImagen(p.urlImagen as string, "thumbnail") : (p.urlImagen as string)}
            alt={p.nombre}
            loading="lazy"
            decoding="async"
            onLoad={() => setCargada(true)}
            onError={() => {
              setCargada(false);
              setIntento((i) => (i === "thumbnail" ? "original" : "fallo"));
            }}
            className={`absolute inset-0 w-full h-full object-contain transition-all duration-500 ease-out group-hover:scale-105 ${cargada ? "opacity-100" : "opacity-0"}`}
          />
        </>
      )}
    </div>
  );
}

function TarjetaProducto({
  producto: p,
  cantidad,
  onCambiar,
}: {
  producto: ProductoPublico;
  cantidad: number;
  onCambiar: (p: ProductoPublico, delta: number) => void;
}) {
  const handleClickCard = () => {
    if (!p.disponible) return;
    onCambiar(p, 1);
  };

  return (
    <div
      onClick={handleClickCard}
      style={{
        backgroundColor: "var(--t-tarjeta, #ffffff)",
        borderColor: cantidad > 0 ? "var(--t-sec, #FBBF24)" : "var(--t-tarjeta-borde, rgba(226, 232, 240, 0.9))",
      }}
      className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-all duration-300 group select-none ${
        p.disponible ? "cursor-pointer hover:-translate-y-0.5 active:scale-[0.98]" : "opacity-60 cursor-not-allowed"
      } ${
        cantidad > 0 ? "ring-2 ring-[var(--t-sec,#FBBF24)]/55 shadow-lg shadow-[var(--t-sec,#FBBF24)]/10" : "hover:shadow-lg hover:shadow-slate-900/5"
      }`}
    >
      {/* Área superior: Imagen con fondo blanco o tarjeta */}
      <div
        style={{ backgroundColor: "var(--t-tarjeta, #ffffff)" }}
        className="relative aspect-square w-full flex items-center justify-center p-3 overflow-hidden"
      >
        <ImagenProducto producto={p} className="w-full h-full" />
        {p.porcentajeDescuento && p.disponible && (
          <span className="absolute top-2.5 left-2.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm z-10 flex items-center gap-0.5">
            <Tag className="w-2.5 h-2.5" />-{p.porcentajeDescuento}%
          </span>
        )}
        {!p.disponible && (
          <span className="absolute inset-x-2.5 bottom-2.5 rounded-lg bg-slate-900/85 backdrop-blur-xs py-1 text-center text-[10px] font-bold text-white z-10">
            Agotado
          </span>
        )}
      </div>

      {/* Footer inferior: Fondo suave donde sale el nombre, unidad y precio */}
      <div
        style={{
          backgroundColor: "var(--t-tarjeta-footer, #f8fafc)",
          borderColor: "var(--t-tarjeta-borde, #f1f5f9)",
        }}
        className="p-2.5 sm:p-3 border-t flex-1 flex flex-col justify-between"
      >
        <div>
          <p
            style={{ color: "var(--t-sobre-tarjeta, #1e293b)" }}
            className="text-[11px] sm:text-xs font-bold leading-snug line-clamp-2 min-h-7 group-hover:text-[var(--t-pri,#0B1F49)] transition-colors"
          >
            {p.nombre}
          </p>
          <p className="text-[10px] opacity-55 mt-0.5 font-medium truncate">
            {p.unidadMedida === "NIU" ? "Unidad" : (p.unidadMedida ?? "Unidad")}
          </p>
        </div>

        <div
          style={{ borderColor: "var(--t-tarjeta-borde, rgba(226,232,240,0.6))" }}
          className="mt-2.5 pt-2 border-t flex items-center justify-between gap-1.5"
        >
          <div className="min-w-0">
            {p.porcentajeDescuento && (
              <p className="text-[9px] opacity-50 line-through tabular-nums leading-none mb-0.5">{formatoSoles(p.precioRegular)}</p>
            )}
            <p
              style={{ color: "var(--t-sobre-tarjeta, #0f172a)" }}
              className="text-xs sm:text-sm font-black tabular-nums tracking-tight"
            >
              {formatoSoles(p.precio)}
            </p>
          </div>

          {p.disponible && (
            cantidad === 0 ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCambiar(p, 1);
                }}
                aria-label={`Agregar ${p.nombre}`}
                className="w-7.5 h-7.5 rounded-full bg-[var(--t-pri,#0B1F49)] hover:bg-[var(--t-pri-hover,#122852)] text-[var(--t-sobre-pri,#FFFFFF)] flex items-center justify-center hover:scale-105 active:scale-90 transition-all shrink-0 shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center rounded-full bg-[var(--t-sec,#FBBF24)] text-[var(--t-sobre-sec,#0F172A)] shrink-0 shadow-sm font-bold"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCambiar(p, -1);
                  }}
                  aria-label="Quitar uno"
                  className="h-7.5 w-6.5 flex items-center justify-center hover:opacity-75 active:scale-90 rounded-l-full transition-all cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="min-w-4 text-center text-[11px] font-black tabular-nums">{cantidad}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCambiar(p, 1);
                  }}
                  aria-label="Agregar uno"
                  className="h-7.5 w-6.5 flex items-center justify-center hover:opacity-75 active:scale-90 rounded-r-full transition-all cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function TarjetaCombo({
  producto: p,
  cantidad,
  onCambiar,
}: {
  producto: ProductoPublico;
  cantidad: number;
  onCambiar: (p: ProductoPublico, delta: number) => void;
}) {
  const handleClickCard = () => {
    if (!p.disponible) return;
    onCambiar(p, 1);
  };

  return (
    <div
      onClick={handleClickCard}
      style={{
        backgroundColor: "var(--t-tarjeta, #ffffff)",
        borderColor: cantidad > 0 ? "var(--t-sec, #FBBF24)" : "var(--t-tarjeta-borde, rgba(251, 191, 36, 0.45))",
      }}
      className={`group rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row items-center gap-3.5 sm:gap-4 transition-all duration-300 select-none ${
        p.disponible ? "cursor-pointer hover:-translate-y-0.5 active:scale-[0.99]" : "opacity-60 cursor-not-allowed"
      } ${
        cantidad > 0 ? "ring-2 ring-[var(--t-sec,#FBBF24)]/55 shadow-lg shadow-[var(--t-sec,#FBBF24)]/10" : "hover:shadow-lg hover:shadow-slate-900/5"
      }`}
    >
      <div
        style={{
          backgroundColor: "var(--t-tarjeta-footer, #f8fafc)",
          borderColor: "var(--t-tarjeta-borde, #e2e8f0)",
        }}
        className="relative w-full sm:w-28 aspect-[16/9] sm:aspect-square shrink-0 rounded-xl border border-dashed flex items-center justify-center p-2 overflow-hidden"
      >
        <ImagenProducto producto={p} className="w-full h-full" />
      </div>

      <div className="flex-1 min-w-0 space-y-1.5 text-left w-full">
        <div className="inline-flex items-center gap-1 rounded-full bg-[var(--t-sec,#FBBF24)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--t-sobre-sec,#0F172A)] uppercase tracking-wide shadow-2xs">
          <Gift className="w-2.5 h-2.5" /> Combo Ahorro
        </div>
        <h3
          style={{ color: "var(--t-sobre-tarjeta, #0f172a)" }}
          className="text-sm sm:text-base font-extrabold leading-snug line-clamp-2"
        >
          {p.nombre}
        </h3>
        {p.incluye.length > 0 && (
          <ul className="space-y-0.5 text-[11px] text-slate-500 font-medium">
            {p.incluye.map((item, idx) => (
              <li key={idx} className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--t-sec,#FBBF24)] shrink-0" />
                <span className="truncate">{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto shrink-0 gap-2.5 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-100">
        <div>
          {p.porcentajeDescuento && (
            <p className="text-[10px] text-slate-400 line-through tabular-nums">{formatoSoles(p.precioRegular)}</p>
          )}
          <p className="text-lg sm:text-xl font-black text-[var(--t-pri,#0B1F49)] tabular-nums tracking-tight">{formatoSoles(p.precio)}</p>
        </div>

        {cantidad === 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCambiar(p, 1);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--t-pri,#0B1F49)] hover:bg-[var(--t-pri-hover,#122852)] text-[var(--t-sobre-pri,#FFFFFF)] text-xs font-bold transition-all hover:scale-105 active:scale-95 shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agregar</span>
          </button>
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center rounded-full bg-[var(--t-sec,#FBBF24)] text-[var(--t-sobre-sec,#0F172A)] font-bold shadow-sm"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCambiar(p, -1);
              }}
              aria-label="Quitar uno"
              className="h-8 w-7.5 flex items-center justify-center hover:opacity-75 active:scale-90 rounded-l-full transition-all cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="min-w-5 text-center text-xs font-black tabular-nums">{cantidad}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCambiar(p, 1);
              }}
              aria-label="Agregar uno"
              className="h-8 w-7.5 flex items-center justify-center hover:opacity-75 active:scale-90 rounded-r-full transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
