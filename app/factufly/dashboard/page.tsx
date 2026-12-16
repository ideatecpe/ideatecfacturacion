"use client";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { AlertTriangle, RotateCcw, Plus, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/app/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useConfiguracion } from "@/hooks/useConfiguracion";
import { useNotificationsDashboard } from "@/hooks/useNotificationsDashboard";
import { useDashboardEmpresa } from "./gestionDashboard/UseDashboardEmpresa";
import { useDashboardSucursal } from "./gestionDashboard/UseDashboardSucursal";
import { useDashboardAnalitica } from "./gestionDashboard/UseDashboardAnalitica";
import { useSucursalRuc } from "../operaciones/boleta/gestionBoletas/useSucursalRuc";
import { DropdownSucursal } from "@/app/components/ui/DropdownSucursal";
import { NotificacionesSunatModal } from "@/app/components/modalnotificacionesSunat/NotificacionesSunatModal";
import { ModalDashboardReport } from "@/app/components/modalDashboardReport/ModalDashboardReport";
import { useDashboardReport } from "@/app/components/modalDashboardReport/useDashboardReport";
import { TarjetaNovedad } from "@/app/components/novedades/TarjetaNovedad";
import { KpisDia } from "./components/KpisDia";
import { AlertasCard } from "./components/AlertasCard";
import { HorasPicoCard } from "./components/HorasPicoCard";
import { ResumenVentasCard } from "./components/ResumenVentasCard";
import { MediosPagoCard } from "./components/MediosPagoCard";
import { TopProductosCard } from "./components/TopProductosCard";
import { MapaCalorCard } from "./components/MapaCalorCard";
import { hoyISO } from "./components/utilsDashboard";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const isSuperAdmin = user?.rol === "superadmin";

  const hookEmpresa = useDashboardEmpresa();
  const hookSucursal = useDashboardSucursal();
  const { analitica, loading: loadingAnalitica, fetchAnalitica } = useDashboardAnalitica();
  const { config } = useConfiguracion();
  const { sucursales } = useSucursalRuc(isSuperAdmin);
  const dashReport = useDashboardReport();
  const [sucursalSeleccionada, setSucursalSeleccionada] = useState<number | null>(null);
  const [showTodasAlertas, setShowTodasAlertas] = useState(false);
  const [fecha, setFecha] = useState<string>(hoyISO());
  const [incluirNV, setIncluirNV] = useState(true);

  const { dashboard, loading, error } = useMemo(() => {
    if (isSuperAdmin && sucursalSeleccionada) return hookSucursal;
    if (isSuperAdmin) return hookEmpresa;
    return hookSucursal;
  }, [isSuperAdmin, sucursalSeleccionada, hookEmpresa, hookSucursal]);

  const userRuc = user?.ruc;
  const userSucursalID = user?.sucursalID;

  // Ámbito de los datos: una sucursal o (superadmin sin sucursal elegida) toda la empresa.
  const sucursalAmbito = isSuperAdmin ? sucursalSeleccionada : userSucursalID ? Number(userSucursalID) : null;
  const rucAmbito = isSuperAdmin && !sucursalSeleccionada ? userRuc : null;

  // Certificado digital: lo informa el servicio de notificaciones (el mismo del modal SUNAT).
  const { certInfo, refetch: refetchCert } = useNotificationsDashboard({
    sucursalId: sucursalAmbito,
    empresaRuc: rucAmbito,
  });
  const conSunat = config?.usaSunat !== false;
  useEffect(() => {
    if (conSunat) refetchCert();
  }, [refetchCert, conSunat]);

  const fetchDashboardSucursal = hookSucursal.fetchDashboard;
  const fetchDashboardEmpresa = hookEmpresa.fetchDashboard;

  const fetchData = useCallback(
    (fechaParam: string, sucursalParam: number | null) => {
      if (!userRuc) return;
      // limite 0: el dashboard ya no muestra "comprobantes recientes".
      if (isSuperAdmin) {
        if (sucursalParam) {
          fetchDashboardSucursal({ sucursalId: sucursalParam, fecha: fechaParam, limite: 0 });
          fetchAnalitica({ sucursalId: sucursalParam, fecha: fechaParam });
        } else {
          fetchDashboardEmpresa({ ruc: userRuc, fecha: fechaParam, limite: 0 });
          fetchAnalitica({ ruc: userRuc, fecha: fechaParam });
        }
      } else {
        fetchDashboardSucursal({ sucursalId: Number(userSucursalID), fecha: fechaParam, limite: 0 });
        fetchAnalitica({ sucursalId: Number(userSucursalID), fecha: fechaParam });
      }
    },
    [userRuc, userSucursalID, isSuperAdmin, fetchDashboardSucursal, fetchDashboardEmpresa, fetchAnalitica],
  );

  useEffect(() => {
    fetchData(fecha, sucursalSeleccionada);
  }, [fetchData, fecha, sucursalSeleccionada]);

  const handleSucursalChange = (id: number | null) => {
    if (id === null) hookSucursal.reset();
    else hookEmpresa.reset();
    setSucursalSeleccionada(id);
  };

  const esHoy = fecha === hoyISO();
  const isPageLoading = loading || isAuthLoading || (!dashboard && !error);
  const mostrarToggleNV = !!config?.useNotaVenta || (dashboard?.notasVentaEmitidas ?? 0) > 0;

  return (
    <>
      {showTodasAlertas && (
        <NotificacionesSunatModal
          onClose={() => setShowTodasAlertas(false)}
          sucursalId={sucursalAmbito}
          empresaRuc={rucAmbito ?? undefined}
        />
      )}

      {/* Novedades del sistema (p. ej. un módulo nuevo para activar) */}
      <TarjetaNovedad />

      {/* ─── Header ─────────────────────────────────────────────────── */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 min-w-45 sm:flex-none items-center gap-3">
          {isSuperAdmin && (
            <DropdownSucursal sucursales={sucursales} seleccionada={sucursalSeleccionada} onSelect={handleSucursalChange} />
          )}
          <div className="flex flex-1 items-center gap-2 bg-white border border-[#E2EAF6] rounded-lg px-3 py-2.5 hover:border-brand-blue/30 transition-colors">
            <span className="text-xs text-slate-500 font-medium">Fecha</span>
            <input
              type="date"
              value={fecha}
              max={hoyISO()}
              onChange={(e) => e.target.value && setFecha(e.target.value)}
              className="text-xs text-brand-blue font-medium border-none outline-none bg-transparent cursor-pointer h-4 leading-none [&::-webkit-datetime-edit]:p-0 [&::-webkit-datetime-edit-fields-wrapper]:p-0 [&::-webkit-date-and-time-value]:m-0"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={dashReport.abrir} className="flex-1 min-w-0 sm:flex-none whitespace-nowrap">
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Descargar </span>Dashboard
          </Button>
          <Button
            onClick={() => router.push("/factufly/operaciones/boleta-facturaelectronica")}
            className="flex-1 min-w-0 sm:flex-none whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nuevo </span>Comprobante
          </Button>
        </div>
      </div>

      <ModalDashboardReport
        isOpen={dashReport.abierto}
        onClose={dashReport.cerrar}
        loadingFormato={dashReport.loadingFormato}
        isSuperAdmin={isSuperAdmin}
        sucursales={sucursales}
        usuarios={[]}
        ruc={user?.ruc ?? ""}
        onDescargar={dashReport.descargar}
      />

      {/* ─── Alerta de error ─────────────────────────────────────────── */}
      {error && (
        <div className="mb-3 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600 shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <p className="text-sm font-bold text-red-900">Error al cargar datos</p>
              <p className="text-xs text-red-600 mt-0.5">{error}</p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => fetchData(fecha, sucursalSeleccionada)}
            className="bg-white border-red-200 text-red-700 hover:bg-red-50 text-xs px-3 py-1.5"
          >
            <RotateCcw size={14} className="mr-2" /> Reintentar
          </Button>
        </div>
      )}

      <div className="space-y-3">
        {/* ─── 1. Indicadores del día ───────────────────────────────── */}
        <KpisDia
          dashboard={dashboard}
          loading={isPageLoading}
          fecha={fecha}
          esHoy={esHoy}
          ventasPorHora={analitica?.ventasPorHora ?? null}
          incluirNV={incluirNV}
          onToggleNV={() => setIncluirNV((v) => !v)}
          mostrarToggleNV={mostrarToggleNV}
          isStock={!!config?.isStock}
        />

        {/* ─── 2. Horas pico + pendientes ───────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2 min-w-0 h-full">
            <HorasPicoCard
              ventasPorHora={analitica?.ventasPorHora ?? null}
              loading={loadingAnalitica}
              fecha={fecha}
              esHoy={esHoy}
              incluirNV={incluirNV}
            />
          </div>
          {/* En celular los pendientes van antes que el gráfico. */}
          <div className="order-first lg:order-none min-w-0 h-full">
          <AlertasCard
            alertas={dashboard?.alertas ?? null}
            loading={isPageLoading}
            isStock={!!config?.isStock}
            certInfo={certInfo}
            onVerSunat={() => setShowTodasAlertas(true)}
            conSunat={config?.usaSunat !== false}
          />
          </div>
        </div>

        {/* ─── 3. Resumen de ventas (días / meses) + medios de pago ──── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2 min-w-0">
            <ResumenVentasCard
              rendimiento={dashboard?.rendimientoVentas ?? null}
              resumenMensual={analitica?.resumenMensual ?? null}
              loadingDia={isPageLoading}
              loadingMeses={loadingAnalitica}
              fecha={fecha}
              incluirNV={incluirNV}
            />
          </div>
          <MediosPagoCard medios={analitica?.mediosPagoDia ?? null} loading={loadingAnalitica} esHoy={esHoy} />
        </div>

        {/* ─── 4. Productos más vendidos + mejores días y horas ─────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <TopProductosCard analitica={analitica} loading={loadingAnalitica} fecha={fecha} esHoy={esHoy} />
          <div className="lg:col-span-2 min-w-0">
            <MapaCalorCard ventasPorHora={analitica?.ventasPorHora ?? null} loading={loadingAnalitica} incluirNV={incluirNV} />
          </div>
        </div>
      </div>
    </>
  );
}
