"use client";
import React, { useMemo, useState } from "react";
import { BarChart3, TrendingUp, TrendingDown, Minus, Target } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { cn } from "@/app/utils/cn";
import { Card } from "@/app/components/ui/Card";
import { Skeleton } from "@/app/components/ui/Skeleton";
import type { RendimientoVentas, VentaMes } from "../gestionDashboard/Dashboard";
import {
  AZUL,
  formatMoneda,
  formatMonedaCorta,
  formatPorcentaje,
  sumarDias,
  etiquetaDia,
  etiquetaDiaLarga,
  mesCorto,
  mesLargo,
  variacion,
  hoyISO,
} from "./utilsDashboard";
import { SelectorSegmentado } from "./SelectorSegmentado";

type Vista = "7" | "30" | "12m";

interface Props {
  rendimiento: RendimientoVentas[] | null;
  resumenMensual: VentaMes[] | null;
  loadingDia: boolean;
  loadingMeses: boolean;
  fecha: string;
  incluirNV: boolean;
}

interface Punto {
  clave: string;
  etiqueta: string;
  detalle: string;
  total: number;
  cantidad: number;
  destacado: boolean;
  /** Solo el mes en curso: lo que falta para llegar al cierre estimado. */
  resto?: number;
}

const TooltipVentas = ({ active, payload }: { active?: boolean; payload?: { payload: Punto }[] }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="bg-white rounded-lg shadow-lg border border-slate-100 px-3 py-2 text-xs">
      <p className="font-semibold text-slate-700 capitalize">{p.detalle}</p>
      <p className="text-slate-600 mt-0.5">{formatMoneda(p.total)}</p>
      {!!p.resto && p.resto > 0 && (
        <p className="text-slate-500">Cierre estimado: {formatMoneda(p.total + p.resto)}</p>
      )}
      <p className="text-slate-400">
        {p.cantidad} venta{p.cantidad === 1 ? "" : "s"}
        {p.cantidad > 0 && ` · ticket ${formatMoneda(p.total / p.cantidad)}`}
      </p>
    </div>
  );
};

const Variacion = ({ pct }: { pct: number | null }) => {
  if (pct === null) return <span className="text-slate-300">—</span>;
  const sube = pct > 0.5;
  const baja = pct < -0.5;
  const Icono = sube ? TrendingUp : baja ? TrendingDown : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-semibold",
        sube ? "text-emerald-700" : baja ? "text-rose-700" : "text-slate-500",
      )}
    >
      <Icono size={11} />
      {sube ? "+" : ""}
      {formatPorcentaje(pct)}
    </span>
  );
};

export function ResumenVentasCard({ rendimiento, resumenMensual, loadingDia, loadingMeses, fecha, incluirNV }: Props) {
  const [vista, setVista] = useState<Vista>("7");
  const nv = incluirNV ? 1 : 0;

  // ── Días ──────────────────────────────────────────────────────────────
  const puntosDias = useMemo<Punto[]>(() => {
    if (vista === "12m") return [];
    const n = Number(vista);
    const porFecha = new Map((rendimiento ?? []).map((r) => [r.fecha.slice(0, 10), r]));
    const out: Punto[] = [];
    for (let i = n - 1; i >= 0; i--) {
      const f = sumarDias(fecha, -i);
      const r = porFecha.get(f);
      out.push({
        clave: f,
        etiqueta: n === 7 ? etiquetaDia(f) : String(Number(f.slice(8, 10))),
        detalle: etiquetaDiaLarga(f),
        // Igual que "Ventas del día": facturas + boletas (+ N. venta) + comisión POS.
        total: r ? r.totalVentas + nv * r.totalNotasVenta + r.totalComision : 0,
        cantidad: r ? (r.cantidadVentas ?? 0) + nv * (r.cantidadNotasVenta ?? 0) : 0,
        destacado: f === fecha,
      });
    }
    return out;
  }, [vista, rendimiento, fecha, nv]);

  // ── Meses ─────────────────────────────────────────────────────────────
  const meses = useMemo(() => {
    const anio = Number(fecha.slice(0, 4));
    const mes = Number(fecha.slice(5, 7));
    const dia = Number(fecha.slice(8, 10));
    const diasDelMes = new Date(anio, mes, 0).getDate();
    // El último mes solo trae datos hasta la fecha elegida: si no es fin de mes, va a medias.
    const parcial = dia < diasDelMes;
    const esMesActual = fecha.slice(0, 7) === hoyISO().slice(0, 7);
    const notaParcial = parcial ? (esMesActual ? "en curso" : `hasta el ${dia}`) : "";

    const porClave = new Map((resumenMensual ?? []).map((m) => [`${m.anio}-${m.mes}`, m]));
    const out: (Punto & { anio: number; mes: number; enCurso: boolean; nota: string })[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(anio, mes - 1 - i, 1);
      const a = d.getFullYear();
      const m = d.getMonth() + 1;
      const r = porClave.get(`${a}-${m}`);
      const nota = i === 0 ? notaParcial : "";
      out.push({
        clave: `${a}-${m}`,
        anio: a,
        mes: m,
        etiqueta: mesCorto(m),
        detalle: `${mesLargo(m)} ${a}${nota ? ` (${nota})` : ""}`,
        total: r ? r.totalVentas + nv * r.totalNotasVenta + r.totalComision : 0,
        cantidad: r ? r.cantidadVentas + nv * r.cantidadNotasVenta : 0,
        destacado: i === 0,
        enCurso: i === 0 && parcial,
        nota,
      });
    }
    // Proyección lineal del mes en curso ("a este ritmo"): lo vendido ÷ días transcurridos × días del mes.
    const ultimo = out[out.length - 1];
    if (parcial && esMesActual && ultimo.total > 0) {
      ultimo.resto = (ultimo.total / dia) * diasDelMes - ultimo.total;
    }
    // Sin los meses vacíos de antes de la primera venta (se dejan al menos 3 meses).
    const primero = out.findIndex((m) => m.total > 0);
    return primero > 0 ? out.slice(Math.min(primero, out.length - 3)) : out;
  }, [resumenMensual, fecha, nv]);

  const puntos = vista === "12m" ? meses : puntosDias;
  const total = puntos.reduce((a, p) => a + p.total, 0);
  const cantidad = puntos.reduce((a, p) => a + p.cantidad, 0);
  const mejor = total > 0 ? puntos.reduce((m, p) => (p.total > m.total ? p : m), puntos[0]) : null;

  const cargando = vista === "12m" ? loadingMeses && !resumenMensual : loadingDia && !rendimiento;

  const resumen = (() => {
    if (!mejor) return null;
    if (vista === "12m") {
      return `${formatMoneda(total)} en ${meses.length} meses · mejor mes: ${mesLargo((mejor as (typeof meses)[number]).mes)} (${formatMonedaCorta(mejor.total)})`;
    }
    return `${formatMoneda(total)} en ${vista} días · ${formatMoneda(total / Number(vista))} por día · mejor día: ${etiquetaDia(mejor.clave)} (${formatMonedaCorta(mejor.total)})`;
  })();

  // ── Proyección del mes en curso (fase 3) ────────────────────────────────
  const mesActual = meses[meses.length - 1];
  const mesAnterior = meses.length > 1 ? meses[meses.length - 2] : null;
  const proyeccion = mesActual?.resto && mesActual.resto > 0 ? mesActual.total + mesActual.resto : null;
  const pctProyeccion = proyeccion !== null && mesAnterior ? variacion(proyeccion, mesAnterior.total) : null;

  return (
    <Card
      title="Resumen de ventas"
      subtitle={vista === "12m" ? "Agrupado por mes (hasta 12 meses)" : `Últimos ${vista} días`}
      action={
        <SelectorSegmentado
          value={vista}
          onChange={setVista}
          opciones={[
            { value: "7", label: "7 días" },
            { value: "30", label: "30 días" },
            { value: "12m", label: "12 meses" },
          ]}
        />
      }
    >
      {cargando ? (
        <div className="space-y-3 p-2">
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-52 w-full rounded-xl" />
        </div>
      ) : !mejor ? (
        <div className="h-56 flex flex-col items-center justify-center text-slate-400">
          <BarChart3 className="w-6 h-6 mb-2 text-slate-300" />
          <p className="text-sm">Sin ventas en este periodo</p>
        </div>
      ) : (
        <>
          <p className="px-2 pt-1 text-xs text-slate-500">
            {resumen} · {cantidad} venta{cantidad === 1 ? "" : "s"}
          </p>
          {proyeccion !== null && mesActual && (
            <div className="mx-2 mt-2 flex items-start gap-2 rounded-lg bg-[#F5F8FD] border border-[#E2EAF6] px-3 py-2">
              <Target className="w-4 h-4 text-brand-blue shrink-0 mt-0.5" />
              <p className="text-xs text-slate-600 leading-snug">
                <span className="capitalize font-semibold text-slate-700">{mesLargo(mesActual.mes)}</span> va en{" "}
                <span className="font-semibold">{formatMoneda(mesActual.total)}</span> al día {Number(fecha.slice(8, 10))}. A este
                ritmo cerrarías en <span className="font-bold text-brand-blue">{formatMoneda(proyeccion)}</span>
                {mesAnterior && mesAnterior.total > 0 && (
                  <>
                    {" "}
                    (vs {formatMoneda(mesAnterior.total)} en {mesLargo(mesAnterior.mes)}
                    {pctProyeccion !== null && (
                      <>
                        , <Variacion pct={pctProyeccion} />
                      </>
                    )}
                    )
                  </>
                )}
                .
              </p>
            </div>
          )}
          <div className="h-52 w-full mt-2" role="img" aria-label={`Ventas ${vista === "12m" ? "por mes" : "por día"}. ${resumen}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={puntos} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap={vista === "30" ? "12%" : "22%"}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={AZUL.rejilla} />
                <XAxis
                  dataKey="etiqueta"
                  axisLine={false}
                  tickLine={false}
                  interval={vista === "30" ? 2 : 0}
                  tick={{ fontSize: 11, fill: AZUL.eje }}
                />
                <YAxis tickFormatter={formatMonedaCorta} axisLine={false} tickLine={false} width={64} tick={{ fontSize: 11, fill: AZUL.eje }} />
                <Tooltip cursor={{ fill: "#f1f5fb" }} content={<TooltipVentas />} />
                <Bar dataKey="total" stackId="v" isAnimationActive={false} radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {puntos.map((p) => (
                    <Cell key={p.clave} fill={p.destacado ? AZUL.oscuro : AZUL.medio} />
                  ))}
                </Bar>
                {vista === "12m" && proyeccion !== null && (
                  <Bar
                    dataKey="resto"
                    stackId="v"
                    isAnimationActive={false}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                    fill={AZUL.suave}
                    stroke={AZUL.medio}
                    strokeDasharray="3 2"
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {vista === "12m" && proyeccion !== null && (
            <div className="flex items-center gap-3 px-2 mt-1 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: AZUL.oscuro }} /> Vendido
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm border border-dashed" style={{ background: AZUL.suave, borderColor: AZUL.medio }} />
                Estimado hasta fin de mes
              </span>
            </div>
          )}

          {vista === "12m" && (
            <div className="mt-2 overflow-x-auto max-h-64 overflow-y-auto custom-scrollbar">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#F5F8FD]">
                  <tr className="text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-1.5 font-semibold">Mes</th>
                    <th className="px-3 py-1.5 font-semibold text-right">Ventas</th>
                    <th className="px-3 py-1.5 font-semibold text-right">N.º</th>
                    <th className="px-3 py-1.5 font-semibold text-right hidden sm:table-cell">Ticket prom.</th>
                    <th className="px-3 py-1.5 font-semibold text-right">vs mes ant.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3FB]">
                  {[...meses].reverse().map((m, idx, arr) => {
                    const anterior = arr[idx + 1];
                    // El mes en curso va a medias: compararlo con un mes completo engaña.
                    const pct = !m.enCurso && anterior ? variacion(m.total, anterior.total) : null;
                    return (
                      <tr key={m.clave} className={cn(m.enCurso && "bg-blue-50/40")}>
                        <td className="px-3 py-1.5 font-medium text-slate-700 capitalize whitespace-nowrap">
                          {mesLargo(m.mes)} {m.anio !== Number(fecha.slice(0, 4)) ? m.anio : ""}
                          {m.nota && <span className="ml-1 text-[10px] font-normal text-slate-400 normal-case">{m.nota}</span>}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-brand-blue whitespace-nowrap">
                          {formatMoneda(m.total)}
                          {!!m.resto && m.resto > 0 && (
                            <span className="block text-[10px] font-normal text-slate-400">
                              estimado {formatMoneda(m.total + m.resto)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-600">{m.cantidad}</td>
                        <td className="px-3 py-1.5 text-right text-slate-600 hidden sm:table-cell whitespace-nowrap">
                          {m.cantidad > 0 ? formatMoneda(m.total / m.cantidad) : "—"}
                        </td>
                        <td className="px-3 py-1.5 text-right whitespace-nowrap">
                          <Variacion pct={pct} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
