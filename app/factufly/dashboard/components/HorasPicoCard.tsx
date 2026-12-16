"use client";
import React, { useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { Card } from "@/app/components/ui/Card";
import { Skeleton } from "@/app/components/ui/Skeleton";
import type { VentaHora } from "../gestionDashboard/Dashboard";
import {
  AZUL,
  formatMoneda,
  formatMonedaCorta,
  formatPorcentaje,
  rangoHora,
  etiquetaHora,
  sumarDias,
  etiquetaDiaLarga,
} from "./utilsDashboard";
import { SelectorSegmentado } from "./SelectorSegmentado";

type Periodo = "hoy" | "7" | "30";

interface Props {
  ventasPorHora: VentaHora[] | null;
  loading: boolean;
  fecha: string;
  esHoy: boolean;
  incluirNV: boolean;
}

interface PuntoHora {
  hora: number;
  total: number;
  cantidad: number;
}

const TooltipHora = ({
  active,
  payload,
  dias,
}: {
  active?: boolean;
  payload?: { payload: PuntoHora }[];
  dias: number;
}) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="bg-white rounded-lg shadow-lg border border-slate-100 px-3 py-2 text-xs">
      <p className="font-semibold text-slate-700">{rangoHora(p.hora)}</p>
      <p className="text-slate-600 mt-0.5">
        {formatMoneda(p.total)}
        {dias > 1 && <span className="text-slate-400"> · {formatMoneda(p.total / dias)} por día</span>}
      </p>
      <p className="text-slate-400">
        {p.cantidad} venta{p.cantidad === 1 ? "" : "s"}
      </p>
    </div>
  );
};

export function HorasPicoCard({ ventasPorHora, loading, fecha, esHoy, incluirNV }: Props) {
  const [periodo, setPeriodo] = useState<Periodo>("hoy");
  const dias = periodo === "hoy" ? 1 : Number(periodo);

  const { puntos, pico, total, cantidad } = useMemo(() => {
    const filas = ventasPorHora ?? [];
    const desde = sumarDias(fecha, -(dias - 1));
    const nv = incluirNV ? 1 : 0;

    // El eje de horas es el mismo en los tres periodos (el rango con ventas de las
    // últimas 8 semanas), así las barras no "saltan" al cambiar de periodo.
    const horasConVenta = filas
      .filter((r) => r.totalVentas + nv * r.totalNotasVenta > 0)
      .map((r) => r.hora);
    const min = horasConVenta.length ? Math.min(...horasConVenta) : 8;
    const max = horasConVenta.length ? Math.max(...horasConVenta) : 20;

    const porHora = new Map<number, PuntoHora>();
    for (let h = min; h <= max; h++) porHora.set(h, { hora: h, total: 0, cantidad: 0 });

    for (const r of filas) {
      const f = r.fecha.slice(0, 10);
      if (f < desde || f > fecha) continue;
      const p = porHora.get(r.hora);
      if (!p) continue;
      p.total += r.totalVentas + nv * r.totalNotasVenta;
      p.cantidad += r.cantidadVentas + nv * r.cantidadNotasVenta;
    }

    const puntos = Array.from(porHora.values());
    const total = puntos.reduce((a, p) => a + p.total, 0);
    const cantidad = puntos.reduce((a, p) => a + p.cantidad, 0);
    const pico = total > 0 ? puntos.reduce((mejor, p) => (p.total > mejor.total ? p : mejor), puntos[0]) : null;
    return { puntos, pico, total, cantidad };
  }, [ventasPorHora, fecha, dias, incluirNV]);

  const titular = (() => {
    if (!pico) return null;
    if (periodo === "hoy") {
      return esHoy
        ? `Hoy vendes más de ${rangoHora(pico.hora)}`
        : `El ${etiquetaDiaLarga(fecha)} vendiste más de ${rangoHora(pico.hora)}`;
    }
    return `En los últimos ${dias} días, tu hora más fuerte es ${rangoHora(pico.hora)}`;
  })();

  return (
    <Card
      className="h-full"
      title="Horas pico"
      subtitle="En qué horas vendes más"
      action={
        <SelectorSegmentado
          value={periodo}
          onChange={setPeriodo}
          opciones={[
            { value: "hoy", label: esHoy ? "Hoy" : "Ese día" },
            { value: "7", label: "7 días" },
            { value: "30", label: "30 días" },
          ]}
        />
      }
    >
      {loading && !ventasPorHora ? (
        <div className="space-y-3 p-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      ) : !pico ? (
        <div className="h-56 flex flex-col items-center justify-center text-center text-slate-400">
          <Clock className="w-6 h-6 mb-2 text-slate-300" />
          <p className="text-sm">Sin ventas en este periodo</p>
          <p className="text-xs mt-0.5">Cuando registres ventas verás aquí tus horas más fuertes.</p>
        </div>
      ) : (
        <>
          <div className="px-2 pt-1">
            <p className="text-[15px] font-bold text-brand-blue leading-snug">{titular}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {dias === 1 ? formatMoneda(pico.total) : `${formatMoneda(pico.total / dias)} por día en promedio`}
              {" · "}
              {formatPorcentaje((pico.total / total) * 100)} de las ventas
              {" · "}
              {pico.cantidad} venta{pico.cantidad === 1 ? "" : "s"}
              {dias > 1 && ` en ${dias} días`}
            </p>
          </div>
          <div className="h-48 w-full mt-2" role="img" aria-label={`Ventas por hora. ${titular}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={puntos} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="18%">
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={AZUL.rejilla} />
                <XAxis
                  dataKey="hora"
                  tickFormatter={etiquetaHora}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  tick={{ fontSize: 11, fill: AZUL.eje }}
                />
                <YAxis
                  tickFormatter={formatMonedaCorta}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  tick={{ fontSize: 11, fill: AZUL.eje }}
                />
                <Tooltip cursor={{ fill: "#f1f5fb" }} content={<TooltipHora dias={dias} />} />
                <Bar dataKey="total" isAnimationActive={false} radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {puntos.map((p) => (
                    <Cell key={p.hora} fill={p.hora === pico.hora ? AZUL.oscuro : AZUL.medio} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="px-2 text-[10px] text-slate-400">
            Total del periodo: {formatMoneda(total)} en {cantidad} venta{cantidad === 1 ? "" : "s"}. La barra oscura es la hora pico.
          </p>
        </>
      )}
    </Card>
  );
}
