"use client";
import React from "react";
import {
  BarChart3,
  Receipt,
  ShoppingBag,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckSquare,
  Square,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/app/utils/cn";
import { Skeleton } from "@/app/components/ui/Skeleton";
import type { DashboardData, VentaHora } from "../gestionDashboard/Dashboard";
import {
  formatMoneda,
  formatPorcentaje,
  sumarDias,
  etiquetaDia,
  variacion,
} from "./utilsDashboard";

interface Props {
  dashboard: DashboardData | null;
  loading: boolean;
  fecha: string;
  esHoy: boolean;
  /** Ventas por hora (analítica): permite comparar "a esta misma hora" cuando la fecha es hoy. */
  ventasPorHora: VentaHora[] | null;
  incluirNV: boolean;
  onToggleNV: () => void;
  mostrarToggleNV: boolean;
  isStock: boolean;
}

interface Comparacion {
  pct: number | null;
  texto: string;
}

/** Chip de variación: icono + texto (nunca solo color). */
const ChipVariacion = ({ comp }: { comp: Comparacion | null }) => {
  if (!comp) return null;
  if (comp.pct === null) {
    return <p className="text-[10px] text-slate-400 mt-0.5 leading-tight truncate">{comp.texto}</p>;
  }
  const sube = comp.pct > 0.5;
  const baja = comp.pct < -0.5;
  const Icono = sube ? TrendingUp : baja ? TrendingDown : Minus;
  return (
    <p className="flex items-center gap-1 mt-0.5 text-[10px] leading-tight min-w-0">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-semibold shrink-0",
          sube ? "text-emerald-700" : baja ? "text-rose-700" : "text-slate-500",
        )}
      >
        <Icono size={11} className="shrink-0" />
        {sube ? "+" : ""}
        {formatPorcentaje(comp.pct)}
      </span>
      <span className="text-slate-400 truncate">{comp.texto}</span>
    </p>
  );
};

const Tile = ({
  icono: Icono,
  color,
  label,
  valor,
  children,
}: {
  icono: React.ElementType;
  color: string;
  label: string;
  valor: string;
  children?: React.ReactNode;
}) => (
  <div className="bg-white rounded-xl border border-[#E2EAF6] shadow-sm px-3 py-2.5 flex items-start gap-2.5 min-w-0">
    <Icono className={cn("w-4 h-4 shrink-0 mt-0.5", color)} />
    <div className="min-w-0 flex-1">
      <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider truncate">{label}</p>
      <p className="text-[17px] font-bold text-brand-blue leading-tight mt-0.5 truncate">{valor}</p>
      {children}
    </div>
  </div>
);

export function KpisDia({
  dashboard,
  loading,
  fecha,
  esHoy,
  ventasPorHora,
  incluirNV,
  onToggleNV,
  mostrarToggleNV,
  isStock,
}: Props) {
  if (loading || !dashboard) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-xl border border-[#E2EAF6] p-3 flex gap-2.5">
            <Skeleton className="w-4 h-4 rounded" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-2.5 w-20" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-2.5 w-28" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const nv = incluirNV ? 1 : 0;

  // ── Hoy ─────────────────────────────────────────────────────────────
  const ventasHoy =
    dashboard.ventasDelDia + nv * dashboard.totalNotasVentaDelDia + dashboard.totalComisionTarjetaDelDia;
  // numeroVentas llega desde el backend nuevo; con uno anterior se aproxima con los conteos.
  const numeroVentas = dashboard.numeroVentas ?? dashboard.facturasEmitidas + dashboard.boletasEmitidas;
  const cantidadHoy = numeroVentas + nv * dashboard.notasVentaEmitidas;
  const ticketHoy = cantidadHoy > 0 ? ventasHoy / cantidadHoy : 0;

  // ── Mismo día de la semana pasada ───────────────────────────────────
  // Si la fecha es hoy y ya cargó la venta por hora, se compara contra la semana pasada
  // hasta esta misma hora (comparar un día a medias contra uno completo engaña).
  const fechaAnterior = sumarDias(fecha, -7);
  let ventasAntes: number;
  let cantidadAntes: number;
  let sufijo = `vs ${etiquetaDia(fechaAnterior)}`;

  if (esHoy && ventasPorHora) {
    const horaActual = new Date().getHours();
    const filas = ventasPorHora.filter((r) => r.fecha.slice(0, 10) === fechaAnterior && r.hora <= horaActual);
    ventasAntes = filas.reduce((a, r) => a + r.totalVentas + nv * r.totalNotasVenta, 0);
    cantidadAntes = filas.reduce((a, r) => a + r.cantidadVentas + nv * r.cantidadNotasVenta, 0);
    sufijo = `vs ${etiquetaDia(fechaAnterior)} a esta hora`;
  } else {
    const fila = dashboard.rendimientoVentas.find((r) => r.fecha.startsWith(fechaAnterior));
    ventasAntes = fila ? fila.totalVentas + nv * fila.totalNotasVenta + fila.totalComision : 0;
    cantidadAntes = fila ? (fila.cantidadVentas ?? 0) + nv * (fila.cantidadNotasVenta ?? 0) : 0;
  }
  const ticketAntes = cantidadAntes > 0 ? ventasAntes / cantidadAntes : 0;

  // La venta por hora no trae la comisión POS: al comparar por hora se deja fuera de ambos lados.
  const porHora = esHoy && !!ventasPorHora;
  const ventasHoyComparable = porHora ? ventasHoy - dashboard.totalComisionTarjetaDelDia : ventasHoy;
  const ticketHoyComparable = cantidadHoy > 0 ? ventasHoyComparable / cantidadHoy : 0;

  const comparar = (actual: number, antes: number): Comparacion => {
    const pct = variacion(actual, antes);
    if (pct === null) {
      return { pct: null, texto: actual > 0 ? `sin ventas el ${etiquetaDia(fechaAnterior)}` : "sin ventas para comparar" };
    }
    return { pct, texto: sufijo };
  };

  // ── Ganancia ────────────────────────────────────────────────────────
  // La ganancia (ingreso − costo PEPS) incluye notas de venta, así que el margen se
  // calcula sobre facturas + boletas + notas de venta, sin la comisión POS.
  const ingresoDia = dashboard.ventasDelDia + dashboard.totalNotasVentaDelDia;
  const margen = ingresoDia > 0 ? (dashboard.ganancias / ingresoDia) * 100 : null;

  // Mismo criterio que el número grande: sin rechazadas ni anuladas.
  const nBoletas = dashboard.numeroBoletas ?? dashboard.boletasEmitidas;
  const nFacturas = dashboard.numeroFacturas ?? dashboard.facturasEmitidas;
  const desglose = [
    nBoletas > 0 && `${nBoletas} boleta${nBoletas === 1 ? "" : "s"}`,
    nFacturas > 0 && `${nFacturas} factura${nFacturas === 1 ? "" : "s"}`,
    incluirNV && dashboard.notasVentaEmitidas > 0 && `${dashboard.notasVentaEmitidas} N. venta`,
  ].filter(Boolean);

  // ── Notas de crédito/débito: una sola línea y solo si hay algo ──────
  const ncHoy = dashboard.totalNotasCreditoDelDia;
  const ndHoy = dashboard.totalNotasDebitoDelDia;
  const ncAntes = dashboard.totalNotasCreditoOtrasFechas;
  const ndAntes = dashboard.totalNotasDebitoOtrasFechas;
  const hayNotas = ncHoy + ndHoy + ncAntes + ndAntes > 0;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile icono={BarChart3} color="text-[#0f2e64]" label="Ventas del día" valor={formatMoneda(ventasHoy)}>
          <ChipVariacion comp={comparar(ventasHoyComparable, ventasAntes)} />
          {dashboard.totalComisionTarjetaDelDia > 0 && (
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">
              Incl. {formatMoneda(dashboard.totalComisionTarjetaDelDia)} de comisión POS
            </p>
          )}
          {mostrarToggleNV && (
            <button
              type="button"
              onClick={onToggleNV}
              title={incluirNV ? "Excluir notas de venta" : "Incluir notas de venta"}
              className="flex items-center gap-1 mt-1 -ml-0.5"
            >
              {incluirNV ? (
                <CheckSquare size={12} className="text-amber-500 shrink-0" />
              ) : (
                <Square size={12} className="text-slate-300 shrink-0" />
              )}
              <span className="text-[10px] text-slate-400 leading-tight">Incluye N. venta</span>
            </button>
          )}
        </Tile>

        <Tile icono={Receipt} color="text-[#0f2e64]" label="N.º de ventas" valor={String(cantidadHoy)}>
          <ChipVariacion comp={comparar(cantidadHoy, cantidadAntes)} />
          {desglose.length > 0 && (
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">{desglose.join(" · ")}</p>
          )}
        </Tile>

        <Tile icono={ShoppingBag} color="text-[#0f2e64]" label="Ticket promedio" valor={formatMoneda(ticketHoy)}>
          {cantidadHoy > 0 ? (
            <ChipVariacion comp={comparar(ticketHoyComparable, ticketAntes)} />
          ) : (
            <p className="text-[10px] text-slate-400 mt-0.5">Lo que gasta cada cliente</p>
          )}
        </Tile>

        {isStock ? (
          <Tile icono={TrendingUp} color="text-[#0f2e64]" label="Ganancia" valor={formatMoneda(dashboard.ganancias)}>
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">
              {margen !== null ? `Margen ${formatPorcentaje(margen)} · ingreso − costo` : "Ingreso − costo del día"}
            </p>
          </Tile>
        ) : (
          <Tile icono={TrendingUp} color="text-[#0f2e64]" label="Ventas netas" valor={formatMoneda(dashboard.ventasNetas)}>
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">Ventas + ND − NC del día</p>
          </Tile>
        )}
      </div>

      {hayNotas && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 bg-white rounded-lg border border-[#E2EAF6] text-[11px] text-slate-500">
          <span className="font-semibold text-slate-600">Notas del día:</span>
          {ncHoy > 0 && (
            <span className="inline-flex items-center gap-1">
              <TrendingDown size={11} className="text-rose-500" /> Crédito {formatMoneda(ncHoy)}
            </span>
          )}
          {ndHoy > 0 && (
            <span className="inline-flex items-center gap-1">
              <TrendingUp size={11} className="text-emerald-600" /> Débito {formatMoneda(ndHoy)}
            </span>
          )}
          {(ncAntes > 0 || ndAntes > 0) && (
            <span className="inline-flex items-center gap-1 text-amber-700">
              <AlertTriangle size={11} />
              Afectan días anteriores:
              {ncAntes > 0 && ` crédito ${formatMoneda(ncAntes)}`}
              {ncAntes > 0 && ndAntes > 0 && " ·"}
              {ndAntes > 0 && ` débito ${formatMoneda(ndAntes)}`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
