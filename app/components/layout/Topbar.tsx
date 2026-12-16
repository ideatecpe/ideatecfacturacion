"use client";

import { useConfiguracion } from "@/hooks/useConfiguracion";
import { useState, useRef, useEffect } from "react";
import {
  Menu,
  ChevronRight,
  Bell,
  Settings,
  LogOut,
  User,
  Check,
  AlertCircle,
  Info,
  Globe,
  MapPin,
  FlaskConical,
  Zap,
  AlertTriangle,
  WifiOff,
  RefreshCw,
  Trash2,
  FileCheck,
} from "lucide-react";
import { View } from "@/app/types";
import { signOut } from "next-auth/react";
import { useAuth } from "@/context/AuthContext";
import { DateChip } from "./DateChip";
import { useNotifications, YapeAlert } from "@/hooks/useNotifications";
import { useCantidadPorEmitir } from "@/app/factufly/gastos/gestionGastos/avisoPorEmitir";
import { useOfflineSales } from "@/app/components/offline/OfflineSalesProvider";
import { useToast } from "@/app/components/ui/Toast";
import { useRouter } from "next/navigation";

// ─── Yape Toast ───────────────────────────────────────────────────────────────
function YapeToast({
  alert,
  onDismiss,
}: {
  alert: YapeAlert | null;
  onDismiss: () => void;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!alert) return;
    // Pequeño delay para que la transición CSS se dispare
    const showTimer = setTimeout(() => setVisible(true), 30);
    const hideTimer = setTimeout(() => setVisible(false), 3300);
    // Espera a que la animación salida termine antes de limpiar
    const dismissTimer = setTimeout(() => onDismiss(), 3800);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      clearTimeout(dismissTimer);
    };
  }, [alert]);

  if (!alert) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: "3.5rem",
        left: "50%",
        transform: visible
          ? "translateX(-50%) translateY(0)"
          : "translateX(-50%) translateY(-100%)",
        transition: "transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)",
        zIndex: 39,
      }}
      className="w-85 max-w-[calc(100vw-2rem)]"
    >
      <div
        className="rounded-b-2xl overflow-hidden"
        style={{
          background: "linear-gradient(135deg, #5B0FAA 0%, #8B2BE2 100%)",
          boxShadow:
            "0 8px 32px rgba(109,31,202,0.45), 0 2px 8px rgba(0,0,0,0.18)",
        }}
      >
        {/* Franja superior sutil */}
        <div
          className="h-0.5 w-full"
          style={{ background: "rgba(255,255,255,0.18)" }}
        />

        <div className="px-4 py-3 flex items-center gap-3.5">
          {/* Ícono */}
          <div
            className="shrink-0 w-11 h-11 rounded-2xl flex items-center justify-center"
            style={{
              background: "rgba(255,255,255,0.15)",
              backdropFilter: "blur(4px)",
            }}
          >
            <svg width="26" height="26" viewBox="0 0 40 40" fill="none">
              <circle cx="20" cy="20" r="20" fill="rgba(255,255,255,0.2)" />
              <text
                x="20"
                y="27"
                textAnchor="middle"
                fill="white"
                fontSize="20"
                fontWeight="900"
                fontFamily="sans-serif"
              >
                Y
              </text>
            </svg>
          </div>

          {/* Texto */}
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold text-white/60 uppercase tracking-widest leading-none mb-1">
              Pago Yape recibido
            </p>
            <p className="text-base font-black text-white truncate leading-tight">
              {alert.remitente}
            </p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-sm font-bold text-white/90">
                S/ {alert.monto}
              </span>
              {alert.codigoSeguridad && (
                <span
                  className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                  style={{
                    background: "rgba(255,255,255,0.2)",
                    color: "rgba(255,255,255,0.95)",
                  }}
                >
                  Cód. {alert.codigoSeguridad}
                </span>
              )}
            </div>
          </div>

          {/* Decoración derecha */}
          <div className="shrink-0 flex flex-col items-end gap-1 opacity-30">
            <div className="w-1.5 h-1.5 rounded-full bg-white" />
            <div className="w-1 h-1 rounded-full bg-white" />
            <div className="w-0.5 h-0.5 rounded-full bg-white" />
          </div>
        </div>
      </div>
    </div>
  );
}

interface TopbarProps {
  isSidebarOpen: boolean;
  toggleSidebar: () => void;
  activeView: View;
  activeSubViewLabel?: string;
}

export const Topbar = ({
  isSidebarOpen,
  toggleSidebar,
  activeView,
  activeSubViewLabel,
}: TopbarProps) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [recargando, setRecargando] = useState(false);
  const [ventasOpen, setVentasOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const ventasRef = useRef<HTMLDivElement>(null);

  const {
    isOnline,
    ventasPendientes,
    cantidadPendientes,
    cantidadError,
    syncing,
    sesionExpirada,
    sincronizarAhora,
    reintentarVenta,
    eliminarVenta,
  } = useOfflineSales();

  const [lastSeenAt, setLastSeenAt] = useState<string>(
    new Date().toISOString(),
  );
  const [unseenCount, setUnseenCount] = useState(0);

  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const irA = (path: string) => {
    if (!isOnline) {
      showToast(
        "Sin conexión: solo Nueva Venta está disponible sin internet.",
        "error",
      );
      return;
    }
    setUserOpen(false);
    router.push(path);
  };

  const isSuperAdmin = user?.rol === "superadmin";
  const {
    lastRejected: lastRejectedSunat,
    recentDocs: recentDocsSunat,
    totalPending: totalPendingSunat,
    connected,
    certInfo: certInfoSunat,
    generatedAt,
    yapeAlert,
    dismissYape,
  } = useNotifications({
    sucursalId: isSuperAdmin
      ? null
      : user?.sucursalID
        ? Number(user.sucursalID)
        : null,
    empresaRuc: isSuperAdmin ? user?.ruc : null,
  });

  // Empresas sin SUNAT (solo notas de venta): la campana no muestra avisos de SUNAT
  // (comprobantes pendientes/rechazados ni certificado); el resto de avisos sigue igual.
  const { config } = useConfiguracion();
  const sinSunat = config?.usaSunat === false;
  const lastRejected = sinSunat ? null : lastRejectedSunat;
  const recentDocs = sinSunat ? [] : recentDocsSunat;
  const totalPending = sinSunat ? 0 : totalPendingSunat;
  const certInfo = sinSunat ? null : certInfoSunat;

  const isBeta = user?.environment === "beta";
  // Ingresos programados esperando su comprobante: siguen en la campanita hasta emitirlos o
  // descartarlos (no se "leen" al abrirla, como los avisos de SUNAT).
  const porEmitir = useCantidadPorEmitir();
  const totalCampana = unseenCount + porEmitir;

  const logoSrc = user?.logoBase64
    ? `data:image/png;base64,${user.logoBase64}`
    : "/user.png";



  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node))
        setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target as Node))
        setUserOpen(false);
      if (ventasRef.current && !ventasRef.current.contains(e.target as Node))
        setVentasOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const unreadCount =
    totalPending +
    (lastRejected ? 1 : 0) +
    (certInfo?.isExpiringSoon || certInfo?.isExpired ? 1 : 0);

  // Reemplaza el useEffect por este:
  const prevGeneratedAt = useRef<string>("");
  const isFirstLoad = useRef<boolean>(true);

  useEffect(() => {
    if (!generatedAt) return;

    if (isFirstLoad.current) {
      // Al cargar por primera vez, muestra el unreadCount inicial
      setUnseenCount(unreadCount);
      isFirstLoad.current = false;
    } else if (generatedAt !== prevGeneratedAt.current && !notifOpen) {
      // Cada actualización posterior suma 1
      setUnseenCount((prev) => prev + 1);
    }

    prevGeneratedAt.current = generatedAt;
  }, [generatedAt, unreadCount, notifOpen]);

  // Al abrir el panel, marca como leído:
  const handleOpenNotif = () => {
    const isOpening = !notifOpen;
    setNotifOpen(isOpening);
    setUserOpen(false);
    if (isOpening) {
      setLastSeenAt(new Date().toISOString());
      setUnseenCount(0);
    }
  };

  return (
    <>
      <header
        className={`flex flex-col shrink-0 sticky top-0 z-40 border-b transition-colors ${
          isBeta
            ? "bg-amber-50 border-amber-300"
            : "bg-[#ffffff] border-[#D9E4F5]"
        }`}
        style={
          !isBeta ? { boxShadow: "0 1px 3px rgba(15,46,100,0.06)" } : undefined
        }
      >
        <div className="h-14 flex items-center justify-between px-2 sm:px-4 gap-1.5 sm:gap-2">
          {/* ── Izquierda ── */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            {/* Botón hamburguesa */}
            <button
              onClick={toggleSidebar}
              className={`p-2 rounded-lg transition-colors shrink-0 ${
                isBeta
                  ? "text-amber-700 hover:bg-amber-100"
                  : "text-brand-blue hover:bg-[#EEF3FB]"
              }`}
            >
              {isSidebarOpen ? (
                <Menu className="w-5 h-5" />
              ) : (
                <ChevronRight className="w-5 h-5" />
              )}
            </button>

            {/* Breadcrumb */}
            <div className="hidden md:flex items-center gap-1.5">
              <span className="text-[12px] font-semibold text-brand-blue tracking-wide">
                Sistema
              </span>
              <ChevronRight className="w-3 h-3 text-brand-blue/25" />
              <span className="font-semibold text-brand-blue capitalize text-[12px] ">
                {activeView === "operaciones" ? (sinSunat ? "Nueva Venta" : "Emisión") : activeView}
              </span>
              {activeSubViewLabel && (
                <>
                  <ChevronRight className="w-3 h-3 text-brand-blue/25" />
                  <span className="font-semibold text-brand-blue text-[12px]">
                    {activeSubViewLabel}
                  </span>
                </>
              )}
            </div>

            <DateChip />

            {/* Recargar: en la app instalada no hay barra de direcciones ni F5,
                así que este botón es la única forma de refrescar si se cuelga. */}
            <button
              onClick={() => {
                setRecargando(true);
                window.location.reload();
              }}
              disabled={recargando}
              title="Recargar la página"
              aria-label="Recargar la página"
              className={`p-2 rounded-lg transition-colors shrink-0 disabled:cursor-wait ${
                isBeta
                  ? "text-amber-700 hover:bg-amber-100"
                  : "text-brand-blue hover:bg-[#EEF3FB]"
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${recargando ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* ── Derecha ── */}
          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            {/* Context badge */}
            <div className="hidden lg:flex items-center gap-2 px-3 py-2">
              <span
                className={`text-xs font-black uppercase tracking-wide ${
                  isBeta ? "text-amber-800" : "text-brand-blue"
                }`}
              >
                {user?.nombreEmpresa}
              </span>

              {!isSuperAdmin && user?.nombreSucursal && (
                <>
                  <div className="w-px h-4 bg-[#D9E4F5] mx-1" />
                  <div className="flex items-center gap-1.5 leading-none">
                    <MapPin
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isBeta ? "text-amber-600" : "text-brand-blue/80"
                      }`}
                    />
                    <span className="text-xs font-medium text-slate-500">
                      Sucursal:
                    </span>
                    <span className="text-xs font-bold text-slate-700 truncate">
                      {user.nombreSucursal}
                    </span>
                  </div>
                </>
              )}

              {isSuperAdmin && (
                <>
                  <div className="w-px h-4 bg-[#D9E4F5] mx-1" />
                  <div className="flex items-center gap-1.5 leading-none">
                    <Globe className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="text-xs font-medium text-slate-400">
                      Acceso:
                    </span>
                    <span className="text-xs font-bold text-emerald-500">
                      Global
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Ventas pendientes de sincronizar (offline) */}
            {(cantidadPendientes > 0 || cantidadError > 0) && (
              <div className="relative" ref={ventasRef}>
                <button
                  onClick={() => {
                    setVentasOpen((v) => !v);
                    setNotifOpen(false);
                    setUserOpen(false);
                  }}
                  className="p-2.5 rounded-xl relative group transition-all hover:bg-white text-slate-400 hover:text-brand-blue"
                  title="Ventas pendientes de sincronizar"
                >
                  <WifiOff className="w-5 h-5 transition-colors group-hover:text-brand-blue" />
                  <span className="absolute -top-1.5 -right-1.5 min-w-4.5 h-4.5 bg-amber-500 rounded-full border-2 border-white flex items-center justify-center px-1">
                    <span className="text-[10px] font-bold text-white leading-none">
                      {cantidadPendientes + cantidadError}
                    </span>
                  </span>
                </button>

                {ventasOpen && (
                  <div className="fixed sm:absolute inset-x-2 sm:inset-x-auto sm:right-0 top-15 sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-fade-in">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                      <span className="text-sm font-bold text-gray-900">
                        Ventas pendientes
                      </span>
                      <button
                        onClick={() => sincronizarAhora()}
                        disabled={!isOnline || syncing}
                        className="flex items-center gap-1 text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full disabled:opacity-40"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`}
                        />
                        Sincronizar
                      </button>
                    </div>

                    <ul className="divide-y divide-gray-50 max-h-72 overflow-y-auto">
                      {ventasPendientes.map((v) => (
                        <li
                          key={v.id}
                          className={`flex items-start gap-3 px-4 py-3 ${
                            v.estado === "error" ? "bg-red-50/40" : ""
                          }`}
                        >
                          <div className="mt-0.5 p-1.5 bg-white rounded-lg border border-gray-100 shadow-sm shrink-0">
                            {v.estado === "error" ? (
                              <AlertCircle className="w-4 h-4 text-red-500" />
                            ) : v.estado === "sincronizando" ? (
                              <RefreshCw className="w-4 h-4 text-blue-500 animate-spin" />
                            ) : (
                              <WifiOff className="w-4 h-4 text-amber-500" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800 truncate">
                              {v.resumenTicket.clienteNombre}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {v.resumenTicket.moneda === "USD" ? "$" : "S/"}{" "}
                              {v.resumenTicket.total.toFixed(2)} —{" "}
                              {new Date(v.createdAt).toLocaleTimeString(
                                "es-PE",
                              )}
                            </p>
                            {v.estado === "error" && (
                              <>
                                <p className="text-[10px] text-red-500 font-medium mt-1 truncate">
                                  {v.ultimoError}
                                </p>
                                <button
                                  onClick={() => reintentarVenta(v.id)}
                                  className="text-[10px] font-bold text-blue-600 mt-1"
                                >
                                  Reintentar
                                </button>
                              </>
                            )}
                          </div>
                          <button
                            onClick={() => eliminarVenta(v.id)}
                            className="p-1 text-gray-300 hover:text-red-500 rounded-lg hover:bg-gray-50 transition-colors shrink-0"
                            title="Descartar esta venta pendiente"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                      {ventasPendientes.length === 0 && (
                        <li className="px-4 py-6 text-center text-sm text-gray-400">
                          Sin ventas pendientes
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Campana de notificaciones */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={handleOpenNotif}
                className={`p-2.5 rounded-xl relative group transition-all ${
                  isBeta
                    ? "hover:bg-amber-100 text-amber-500"
                    : "hover:bg-white text-slate-400 hover:text-brand-blue"
                }`}
              >
                <Bell
                  className={`w-5 h-5 transition-colors ${
                    isBeta
                      ? "group-hover:text-amber-700"
                      : "group-hover:text-brand-blue"
                  }`}
                />
                {totalCampana > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-4.5 h-4.5 bg-red-500 rounded-full border-2 border-white flex items-center justify-center px-1">
                    <span className="text-[10px] font-bold text-white leading-none">
                      {totalCampana}
                    </span>
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed sm:absolute inset-x-2 sm:inset-x-auto sm:right-0 top-15 sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-fade-in">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <span className="text-sm font-bold text-gray-900">
                      Notificaciones
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-400" : "bg-gray-300"}`}
                      />
                      {unseenCount > 0 && (
                        <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                          {unseenCount} nuevas
                        </span>
                      )}
                    </div>
                  </div>

                  <ul className="divide-y divide-gray-50 max-h-72 overflow-y-auto">
                    {/* Ingresos programados por emitir (Gastos e ingresos) */}
                    {porEmitir > 0 && (
                      <li>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            irA("/factufly/gastos/todos");
                          }}
                          className="w-full flex items-start gap-3 px-4 py-3 text-left bg-sky-50/60 hover:bg-sky-50"
                        >
                          <div className="mt-0.5 p-1.5 bg-white rounded-lg border border-gray-100 shadow-sm shrink-0">
                            <FileCheck className="w-4 h-4 text-brand-blue" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800">
                              {porEmitir === 1
                                ? "1 ingreso programado por emitir"
                                : `${porEmitir} ingresos programados por emitir`}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              Ya llegó su fecha. Emite el comprobante en Movimientos.
                            </p>
                            <p className="text-[10px] font-semibold text-brand-blue mt-1">
                              Ir a Movimientos →
                            </p>
                          </div>
                        </button>
                      </li>
                    )}
                    {/* Últimos documentos, sin importar el día */}
                    {recentDocs.map((doc) => {
                      const isPendiente = doc.estadoSunat === "PENDIENTE";
                      const isAceptado = doc.estadoSunat === "ACEPTADO";
                      const isRechazado = doc.estadoSunat === "RECHAZADO";
                      return (
                        <li
                          key={`${doc.tipo}-${doc.id}`}
                          className={`flex items-start gap-3 px-4 py-3 hover:bg-gray-50 cursor-pointer ${
                            isPendiente
                              ? "bg-amber-50/40"
                              : isRechazado
                                ? "bg-red-50/30"
                                : ""
                          }`}
                        >
                          <div className="mt-0.5 p-1.5 bg-white rounded-lg border border-gray-100 shadow-sm shrink-0">
                            {isAceptado && (
                              <Check className="w-4 h-4 text-emerald-500" />
                            )}
                            {isPendiente && (
                              <AlertCircle className="w-4 h-4 text-amber-500" />
                            )}
                            {isRechazado && (
                              <AlertCircle className="w-4 h-4 text-red-500" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800">
                              {isAceptado
                                ? "Aceptado"
                                : isPendiente
                                  ? "Pendiente"
                                  : "Rechazado"}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5 truncate">
                              {doc.numeroCompleto} — {doc.destinatario}
                            </p>
                            {isAceptado && doc.importeTotal && (
                              <p className="text-[10px] text-emerald-600 font-semibold mt-1">
                                {doc.tipoMoneda}{" "}
                                {parseFloat(doc.importeTotal).toFixed(2)}
                              </p>
                            )}
                            {isRechazado && doc.mensajeRespuestaSunat && (
                              <p className="text-[10px] text-red-500 font-medium mt-1 truncate">
                                {doc.mensajeRespuestaSunat}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}

                    {/* Certificado por vencer */}
                    {certInfo &&
                      (certInfo.isExpiringSoon || certInfo.isExpired) && (
                        <li
                          className={`flex items-start gap-3 px-4 py-3 ${certInfo.isExpired ? "bg-red-50/60" : "bg-amber-50/40"}`}
                        >
                          <div className="mt-0.5 p-1.5 bg-white rounded-lg border border-gray-100 shadow-sm shrink-0">
                            <AlertTriangle
                              className={`w-4 h-4 ${certInfo.isExpired ? "text-red-500" : "text-amber-500"}`}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800">
                              {certInfo.isExpired
                                ? "Certificado vencido"
                                : "Certificado por vencer"}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {certInfo.isExpired
                                ? `Venció hace ${Math.abs(certInfo.daysLeft)} días`
                                : `Vence en ${certInfo.daysLeft} días`}
                            </p>
                            <p className="text-[10px] text-gray-400 mt-1">
                              {new Date(certInfo.expiryDate).toLocaleDateString(
                                "es-PE",
                              )}
                            </p>
                          </div>
                        </li>
                      )}

                    {/* Sin notificaciones */}
                    {recentDocs.length === 0 &&
                      porEmitir === 0 &&
                      !certInfo?.isExpiringSoon &&
                      !certInfo?.isExpired && (
                        <li className="px-4 py-6 text-center text-sm text-gray-400">
                          Sin actividad reciente
                        </li>
                      )}
                  </ul>
                </div>
              )}
            </div>

            <div className="hidden lg:block h-5 w-px bg-[#D9E4F5]" />

            {/* Menú de usuario */}
            <div className="relative" ref={userRef}>
              <button
                onClick={() => {
                  setUserOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className={`flex items-center gap-1.5 sm:gap-2.5 rounded-xl p-1 sm:px-2.5 sm:py-1.5 transition-all group cursor-pointer shrink-0 ${
                  isBeta ? "hover:bg-amber-100" : "hover:bg-[#EEF3FB]"
                }`}
              >
                {/* Avatar circular */}
                <div
                  className={`w-9 h-9 rounded-full overflow-hidden border-2 shrink-0 transition-colors ${
                    isBeta
                      ? "border-amber-300 group-hover:border-amber-400"
                      : "border-[#D9E4F5] group-hover:border-brand-blue/30"
                  }`}
                >
                  <img
                    src={logoSrc}
                    alt="Avatar"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>

                {/* Nombre + email */}
                <div className="hidden md:flex flex-col leading-none text-left">
                  <p className="text-[12px] font-bold text-brand-blue leading-none tracking-wide capitalize">
                    {user?.username}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500  mt-0.5 uppercase tracking-widest">
                    {isSuperAdmin
                      ? "Super Admin"
                      : user?.rol === "admin"
                        ? "Administrador"
                        : user?.rol}
                  </p>
                </div>

                {/* Chevron */}
                <ChevronRight
                  className={`w-3.5 h-3.5 text-slate-600 transition-transform duration-200 shrink-0 ${
                    userOpen ? "rotate-90" : ""
                  }`}
                />
              </button>

              {userOpen && (
                <div className="fixed sm:absolute inset-x-2 sm:inset-x-auto sm:right-0 top-15 sm:top-auto sm:mt-2 sm:w-56 bg-white rounded-2xl shadow-xl overflow-hidden z-50 animate-fade-in">
                  <div className="px-4 py-3 border-b border-brand-blue/20 bg-brand-blue">
                    <p className="text-sm font-bold text-gray-100">
                      {user?.username}
                    </p>
                    <p className="text-xs text-gray-200 mt-0.5">
                      {user?.email}
                    </p>
                    {!isSuperAdmin && user?.nombreSucursal && (
                      <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-semibold text-blue-600 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md">
                        <MapPin className="w-2.5 h-2.5" />
                        {user.nombreSucursal}
                      </span>
                    )}
                    {isSuperAdmin && (
                      <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-md">
                        <Globe className="w-2.5 h-2.5" />
                        Acceso Global
                      </span>
                    )}
                    {isBeta && (
                      <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                        <FlaskConical className="w-2.5 h-2.5" />
                        Entorno Beta
                      </span>
                    )}
                  </div>

                  <ul className="">
                    <li>
                      <button
                        type="button"
                        onClick={() => irA("/factufly/empresa")}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors group"
                      >
                        <div className="p-1.5 bg-gray-100 rounded-lg group-hover:bg-blue-50 transition-colors">
                          <Settings className="w-3.5 h-3.5 text-gray-500 group-hover:text-blue-600 transition-colors" />
                        </div>
                        <span className="text-[12px]">Empresa</span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => irA("/factufly/sunat")}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors group"
                      >
                        <div className="p-1.5 bg-gray-100 rounded-lg group-hover:bg-blue-50 transition-colors">
                          <Zap className="w-3.5 h-3.5 text-gray-500 group-hover:text-blue-600 transition-colors" />
                        </div>
                        <span className="text-[12px]">SUNAT</span>
                      </button>
                    </li>
                  </ul>

                  <div className="border-t border-gray-100 ">
                    <button
                      onClick={() => signOut({ callbackUrl: "/" })}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors group"
                    >
                      <div className="p-1.5 bg-red-50 rounded-lg group-hover:bg-red-100 transition-colors">
                        <LogOut className="w-3.5 h-3.5 text-red-500" />
                      </div>
                      <span className="text-[12px]">Cerrar sesión</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Banner beta — pegado al topbar */}
        {isBeta && (
          <div className="bg-amber-400 border-t border-amber-300 px-6 py-1.5 flex items-center gap-3">
            <FlaskConical className="w-3.5 h-3.5 text-amber-900 shrink-0" />
            <span className="bg-amber-800 text-amber-100 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-widest shrink-0">
              Beta
            </span>
            <p className="text-amber-900 text-xs font-medium">
              Estás en el entorno de pruebas —{" "}
              <strong className="font-bold">
                No emitas comprobantes reales a SUNAT.
              </strong>{" "}
              Los documentos generados aquí no tienen validez tributaria.
            </p>
          </div>
        )}

        {!isOnline && (
          <div className="bg-red-500 px-6 py-1.5 flex items-center gap-3">
            <WifiOff className="w-3.5 h-3.5 text-white shrink-0" />
            <p className="text-white text-xs font-medium">
              Sin conexión — las ventas se guardan localmente y se enviarán a
              SUNAT automáticamente al reconectar.
            </p>
          </div>
        )}

        {isOnline && syncing && (
          <div className="bg-blue-500 px-6 py-1.5 flex items-center gap-3">
            <RefreshCw className="w-3.5 h-3.5 text-white shrink-0 animate-spin" />
            <p className="text-white text-xs font-medium">
              Sincronizando {cantidadPendientes} venta(s) pendiente(s)...
            </p>
          </div>
        )}

        {isOnline && sesionExpirada && (
          <div className="bg-amber-500 px-6 py-1.5 flex items-center gap-3">
            <AlertTriangle className="w-3.5 h-3.5 text-white shrink-0" />
            <p className="text-white text-xs font-medium">
              Tu sesión expiró mientras estabas sin conexión. Vuelve a iniciar
              sesión para sincronizar las ventas pendientes.
            </p>
          </div>
        )}
      </header>

      <YapeToast alert={yapeAlert} onDismiss={dismissYape} />

      <style jsx>{`
        @keyframes fade-in {
          from {
            opacity: 0;
            transform: translateY(-6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fade-in {
          animation: fade-in 0.15s ease-out both;
        }
      `}</style>
    </>
  );
};
