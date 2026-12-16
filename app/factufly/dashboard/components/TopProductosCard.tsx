"use client";
import React, { useState } from "react";
import { Package } from "lucide-react";
import { Card } from "@/app/components/ui/Card";
import { Skeleton } from "@/app/components/ui/Skeleton";
import type { DashboardAnalitica, TopProducto } from "../gestionDashboard/Dashboard";
import { AZUL, formatMoneda, mesLargo } from "./utilsDashboard";
import { SelectorSegmentado } from "./SelectorSegmentado";

type Periodo = "dia" | "mes";
type Orden = "monto" | "cantidad";

interface Props {
  analitica: DashboardAnalitica | null;
  loading: boolean;
  fecha: string;
  esHoy: boolean;
}

const UNIDADES: Record<string, string> = {
  NIU: "und",
  ZZ: "und",
  KGM: "kg",
  GRM: "g",
  LTR: "L",
  MTR: "m",
  BX: "caja",
  PK: "paq",
  DZN: "doc",
};

const formatCantidad = (p: TopProducto) => {
  const n = p.cantidad.toLocaleString("es-PE", { maximumFractionDigits: 2 });
  const u = p.unidadMedida ? UNIDADES[p.unidadMedida] ?? p.unidadMedida.toLowerCase() : "";
  return u ? `${n} ${u}` : n;
};

export function TopProductosCard({ analitica, loading, fecha, esHoy }: Props) {
  const [periodo, setPeriodo] = useState<Periodo>("dia");
  const [orden, setOrden] = useState<Orden>("monto");

  const lista: TopProducto[] = !analitica
    ? []
    : periodo === "dia"
      ? orden === "monto"
        ? analitica.topProductosDiaMonto
        : analitica.topProductosDiaCantidad
      : orden === "monto"
        ? analitica.topProductosMesMonto
        : analitica.topProductosMesCantidad;

  const valor = (p: TopProducto) => (orden === "monto" ? p.monto : p.cantidad);
  const max = Math.max(0, ...lista.map(valor));
  const totalLista = lista.reduce((a, p) => a + p.monto, 0);

  const nombrePeriodo = periodo === "dia" ? (esHoy ? "hoy" : "ese día") : `en ${mesLargo(Number(fecha.slice(5, 7)))}`;

  return (
    <Card
      title="Productos más vendidos"
      subtitle={`Top ${lista.length || 8} ${nombrePeriodo}`}
      action={
        <SelectorSegmentado
          value={periodo}
          onChange={setPeriodo}
          opciones={[
            { value: "dia", label: esHoy ? "Hoy" : "Ese día" },
            { value: "mes", label: "Mes" },
          ]}
        />
      }
    >
      <div className="px-2 pb-1 flex items-center justify-between gap-2">
        <span className="text-[10px] text-slate-400 truncate">Incluye notas de venta</span>
        <SelectorSegmentado
          value={orden}
          onChange={setOrden}
          opciones={[
            { value: "monto", label: "Por monto" },
            { value: "cantidad", label: "Por cantidad" },
          ]}
        />
      </div>

      {loading && !analitica ? (
        <div className="space-y-3 p-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-1">
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-2 w-full" />
            </div>
          ))}
        </div>
      ) : lista.length === 0 ? (
        <div className="h-48 flex flex-col items-center justify-center text-slate-400">
          <Package className="w-6 h-6 mb-2 text-slate-300" />
          <p className="text-sm">Sin productos vendidos {nombrePeriodo}</p>
        </div>
      ) : (
        <ol className="space-y-2 px-2 pt-1">
          {lista.map((p, i) => {
            const ancho = max > 0 ? Math.max(2, (valor(p) / max) * 100) : 0;
            return (
              <li key={`${p.productoId ?? p.nomProducto}-${i}`} className="min-w-0">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="flex items-baseline gap-1.5 min-w-0">
                    <span className="text-[10px] font-bold text-slate-400 w-3 shrink-0">{i + 1}</span>
                    <span className="font-medium text-slate-700 truncate" title={p.nomProducto}>
                      {p.nomProducto}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-brand-blue">
                    {orden === "monto" ? formatMoneda(p.monto) : formatCantidad(p)}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1 pl-4">
                  <div className="flex-1 h-1.5 rounded-full bg-[#eef2f8] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${ancho}%`, background: i === 0 ? AZUL.oscuro : AZUL.medio }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0 w-24 text-right truncate">
                    {orden === "monto" ? formatCantidad(p) : formatMoneda(p.monto)}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {lista.length > 0 && orden === "monto" && (
        <p className="px-2 pt-2 text-[10px] text-slate-400">Estos {lista.length} suman {formatMoneda(totalLista)}.</p>
      )}
    </Card>
  );
}
