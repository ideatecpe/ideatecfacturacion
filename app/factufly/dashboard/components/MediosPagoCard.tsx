"use client";
import React from "react";
import { Banknote, CreditCard, Smartphone, ArrowLeftRight, Wallet } from "lucide-react";
import { Card } from "@/app/components/ui/Card";
import { Skeleton } from "@/app/components/ui/Skeleton";
import type { MedioPagoDia } from "../gestionDashboard/Dashboard";
import { AZUL, formatMoneda, formatPorcentaje } from "./utilsDashboard";

interface Props {
  medios: MedioPagoDia[] | null;
  loading: boolean;
  esHoy: boolean;
}

const iconoMedio = (medio: string) => {
  const m = medio.toLowerCase();
  if (m.includes("efectivo")) return Banknote;
  if (m.includes("tarjeta") || m.includes("pos")) return CreditCard;
  if (m.includes("yape") || m.includes("plin") || m.includes("billetera")) return Smartphone;
  if (m.includes("transfer") || m.includes("deposito") || m.includes("depósito")) return ArrowLeftRight;
  return Wallet;
};

export function MediosPagoCard({ medios, loading, esHoy }: Props) {
  const lista = medios ?? [];
  const total = lista.reduce((a, m) => a + m.monto, 0);
  const operaciones = lista.reduce((a, m) => a + m.operaciones, 0);

  return (
    <Card title="Medios de pago" subtitle={esHoy ? "Cómo te pagaron hoy" : "Cómo te pagaron ese día"} className="h-full">
      {loading && !medios ? (
        <div className="space-y-3 p-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-2 w-full" />
            </div>
          ))}
        </div>
      ) : lista.length === 0 || total <= 0 ? (
        <div className="h-40 flex flex-col items-center justify-center text-slate-400 text-center px-4">
          <Wallet className="w-6 h-6 mb-2 text-slate-300" />
          <p className="text-sm">Sin cobros registrados</p>
        </div>
      ) : (
        <div className="px-2 pt-1">
          <p className="text-[15px] font-bold text-brand-blue">{formatMoneda(total)}</p>
          <p className="text-[10px] text-slate-400 mb-2">
            cobrado en {operaciones} {operaciones === 1 ? "operación" : "operaciones"}
          </p>
          <ul className="space-y-2.5">
            {lista.map((m, i) => {
              const Icono = iconoMedio(m.medioPago);
              const pct = (m.monto / total) * 100;
              return (
                <li key={m.medioPago}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Icono className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-700 truncate">{m.medioPago}</span>
                    </span>
                    <span className="shrink-0">
                      <span className="font-semibold text-brand-blue">{formatMoneda(m.monto)}</span>
                      <span className="text-slate-400 ml-1">{formatPorcentaje(pct)}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-[#eef2f8] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(2, pct)}%`, background: i === 0 ? AZUL.oscuro : AZUL.medio }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-[10px] text-slate-400 mt-3">
            Según el medio de pago registrado en cada factura, boleta y nota de venta del día.
          </p>
        </div>
      )}
    </Card>
  );
}
