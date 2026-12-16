"use client";
import React, { useMemo, useState } from "react";
import { Grid3x3 } from "lucide-react";
import { Card } from "@/app/components/ui/Card";
import { Skeleton } from "@/app/components/ui/Skeleton";
import type { VentaHora } from "../gestionDashboard/Dashboard";
import { ESCALA_CALOR, formatMoneda, rangoHora } from "./utilsDashboard";

interface Props {
  ventasPorHora: VentaHora[] | null;
  loading: boolean;
  incluirNV: boolean;
}

// Lunes primero. getDay(): 0 = domingo.
const DIAS = [
  { idx: 1, corto: "Lun", largo: "lunes" },
  { idx: 2, corto: "Mar", largo: "martes" },
  { idx: 3, corto: "Mié", largo: "miércoles" },
  { idx: 4, corto: "Jue", largo: "jueves" },
  { idx: 5, corto: "Vie", largo: "viernes" },
  { idx: 6, corto: "Sáb", largo: "sábado" },
  { idx: 0, corto: "Dom", largo: "domingo" },
];
const plural = (largo: string) => (largo.endsWith("s") ? largo : `${largo}s`);

const SEMANAS = 8;

interface Celda {
  total: number;
  cantidad: number;
}

export function MapaCalorCard({ ventasPorHora, loading, incluirNV }: Props) {
  const [hover, setHover] = useState<{ dia: number; hora: number } | null>(null);

  const datos = useMemo(() => {
    const nv = incluirNV ? 1 : 0;
    const celdas = new Map<string, Celda>();
    const porDia = new Map<number, number>();
    let min = 24;
    let max = -1;

    for (const r of ventasPorHora ?? []) {
      const total = r.totalVentas + nv * r.totalNotasVenta;
      const cantidad = r.cantidadVentas + nv * r.cantidadNotasVenta;
      if (total <= 0) continue;
      const dia = new Date(`${r.fecha.slice(0, 10)}T00:00:00`).getDay();
      const k = `${dia}-${r.hora}`;
      const c = celdas.get(k) ?? { total: 0, cantidad: 0 };
      c.total += total;
      c.cantidad += cantidad;
      celdas.set(k, c);
      porDia.set(dia, (porDia.get(dia) ?? 0) + total);
      min = Math.min(min, r.hora);
      max = Math.max(max, r.hora);
    }

    if (max < 0) return null;
    const horas = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    const valores = Array.from(celdas.values()).map((c) => c.total);
    const maxValor = Math.max(...valores);

    let mejor: { dia: number; hora: number; total: number } | null = null;
    celdas.forEach((c, k) => {
      const [dia, hora] = k.split("-").map(Number);
      if (!mejor || c.total > mejor.total) mejor = { dia, hora, total: c.total };
    });
    let mejorDia: { dia: number; total: number } | null = null;
    porDia.forEach((total, dia) => {
      if (!mejorDia || total > mejorDia.total) mejorDia = { dia, total };
    });

    return { celdas, horas, maxValor, mejor: mejor as { dia: number; hora: number; total: number } | null, mejorDia: mejorDia as { dia: number; total: number } | null };
  }, [ventasPorHora, incluirNV]);

  // 6 niveles: 0 = sin ventas; 1-5 proporcional al máximo.
  const nivel = (total: number) => {
    if (!datos || total <= 0) return 0;
    return Math.min(5, Math.max(1, Math.ceil((total / datos.maxValor) * 5)));
  };

  const nombreDia = (idx: number) => DIAS.find((d) => d.idx === idx)?.largo ?? "";

  const celdaHover = hover && datos ? datos.celdas.get(`${hover.dia}-${hover.hora}`) : null;

  return (
    <Card title="Mejores días y horas" subtitle={`Ventas de las últimas ${SEMANAS} semanas`}>
      {loading && !ventasPorHora ? (
        <div className="p-2 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      ) : !datos ? (
        <div className="h-48 flex flex-col items-center justify-center text-slate-400">
          <Grid3x3 className="w-6 h-6 mb-2 text-slate-300" />
          <p className="text-sm">Aún no hay ventas suficientes</p>
        </div>
      ) : (
        <div className="px-2 pt-1">
          {datos.mejor && (
            <p className="text-[15px] font-bold text-brand-blue leading-snug">
              Tu mejor momento: {plural(nombreDia(datos.mejor.dia))} de {rangoHora(datos.mejor.hora)}
            </p>
          )}
          {datos.mejorDia && (
            <p className="text-xs text-slate-500 mt-0.5">
              Mejor día de la semana: <span className="font-semibold text-slate-600">{nombreDia(datos.mejorDia.dia)}</span>,{" "}
              {formatMoneda(datos.mejorDia.total / SEMANAS)} por semana en promedio
            </p>
          )}

          {/* Detalle de la celda bajo el cursor (en celular, la que se toca) */}
          <p className="text-[11px] text-slate-500 mt-2 h-4 truncate">
            {hover ? (
              <>
                <span className="font-semibold text-slate-700 capitalize">{nombreDia(hover.dia)}</span> {rangoHora(hover.hora)}:{" "}
                {celdaHover
                  ? `${formatMoneda(celdaHover.total)} en ${SEMANAS} semanas · ${celdaHover.cantidad} venta${celdaHover.cantidad === 1 ? "" : "s"}`
                  : "sin ventas"}
              </>
            ) : (
              <span className="text-slate-400">Pasa el cursor (o toca) una celda para ver el detalle.</span>
            )}
          </p>

          <div className="overflow-x-auto mt-1 pb-1 custom-scrollbar">
            {/* Ocupa todo el ancho de la tarjeta; en pantallas angostas se desplaza de lado. */}
            <table
              className="w-full border-separate table-fixed"
              style={{ borderSpacing: 3, minWidth: datos.horas.length * 20 + 40 }}
              onMouseLeave={() => setHover(null)}
            >
              <thead>
                <tr>
                  <th className="sticky left-0 bg-white z-10 w-9" />
                  {datos.horas.map((h) => (
                    <th key={h} className="text-[9px] font-normal text-slate-400 text-center">
                      {h % 2 === 0 ? h : ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DIAS.map((d) => (
                  <tr key={d.idx}>
                    <th className="sticky left-0 bg-white z-10 text-[10px] font-medium text-slate-500 text-left pr-1.5 whitespace-nowrap">
                      {d.corto}
                    </th>
                    {datos.horas.map((h) => {
                      const c = datos.celdas.get(`${d.idx}-${h}`);
                      const n = nivel(c?.total ?? 0);
                      const activa = hover?.dia === d.idx && hover?.hora === h;
                      return (
                        <td
                          key={h}
                          onMouseEnter={() => setHover({ dia: d.idx, hora: h })}
                          onClick={() => setHover({ dia: d.idx, hora: h })}
                          title={`${d.largo} ${rangoHora(h)}: ${c ? formatMoneda(c.total) : "sin ventas"}`}
                          className="h-[22px] rounded-[4px] cursor-default"
                          style={{
                            background: ESCALA_CALOR[n],
                            outline: activa ? "2px solid #0f2e64" : undefined,
                            outlineOffset: activa ? 1 : undefined,
                          }}
                        />
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center gap-1.5 mt-2 text-[10px] text-slate-400">
            <span>Menos</span>
            {ESCALA_CALOR.map((c, i) => (
              <span key={i} className="w-3.5 h-3.5 rounded-[3px] border border-white" style={{ background: c }} />
            ))}
            <span>Más</span>
          </div>
        </div>
      )}
    </Card>
  );
}
