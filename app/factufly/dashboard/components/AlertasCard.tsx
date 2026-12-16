"use client";
import React from "react";
import { useRouter } from "next/navigation";
import {
  XCircle,
  Clock,
  ShieldAlert,
  PackageX,
  PackageMinus,
  CalendarX,
  CalendarClock,
  Wallet,
  CheckCircle2,
  ChevronRight,
  Bell,
} from "lucide-react";
import { cn } from "@/app/utils/cn";
import { Card } from "@/app/components/ui/Card";
import { Skeleton } from "@/app/components/ui/Skeleton";
import type { DashboardAlertas } from "../gestionDashboard/Dashboard";
import type { CertInfo } from "@/hooks/useNotificationsDashboard";
import { formatMoneda } from "./utilsDashboard";

type Nivel = "critico" | "aviso";

interface Alerta {
  id: string;
  nivel: Nivel;
  icono: React.ElementType;
  titulo: string;
  detalle: string;
  ruta?: string;
  onClick?: () => void;
}

interface Props {
  alertas: DashboardAlertas | null;
  loading: boolean;
  isStock: boolean;
  certInfo: CertInfo | null;
  onVerSunat: () => void;
  /** false = la empresa trabaja sin SUNAT: no se muestran avisos de comprobantes electrónicos. */
  conSunat?: boolean;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function AlertasCard({ alertas, loading, isStock, certInfo, onVerSunat, conSunat = true }: Props) {
  const router = useRouter();

  if (loading) {
    return (
      <Card title="Pendientes" subtitle="Lo que necesita tu atención">
        <div className="space-y-2 p-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex gap-2.5 p-2">
              <Skeleton className="w-7 h-7 rounded-lg shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-2.5 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (!alertas) {
    return (
      <Card title="Pendientes" subtitle="Lo que necesita tu atención">
        <p className="text-xs text-slate-400 text-center py-8">No se pudieron cargar las alertas.</p>
      </Card>
    );
  }

  const lista: Alerta[] = [];

  if (conSunat && alertas.rechazados > 0) {
    lista.push({
      id: "rechazados",
      nivel: "critico",
      icono: XCircle,
      titulo: plural(alertas.rechazados, "comprobante rechazado", "comprobantes rechazados"),
      detalle: "SUNAT los rechazó en los últimos 7 días. Revisa el error y corrígelos.",
      onClick: onVerSunat,
    });
  }

  if (conSunat && certInfo && (certInfo.isExpired || certInfo.isExpiringSoon)) {
    lista.push({
      id: "certificado",
      nivel: certInfo.isExpired ? "critico" : "aviso",
      icono: ShieldAlert,
      titulo: certInfo.isExpired
        ? "Tu certificado digital venció"
        : `Tu certificado vence en ${plural(certInfo.daysLeft, "día", "días")}`,
      detalle: certInfo.isExpired
        ? "No podrás emitir comprobantes electrónicos hasta renovarlo."
        : "Renuévalo a tiempo para no dejar de emitir.",
      onClick: onVerSunat,
    });
  }

  if (conSunat && alertas.pendientesEnvio > 0) {
    lista.push({
      id: "pendientes",
      nivel: "aviso",
      icono: Clock,
      titulo: plural(alertas.pendientesEnvio, "comprobante sin respuesta de SUNAT", "comprobantes sin respuesta de SUNAT"),
      detalle: "Emitidos en los últimos 30 días y aún pendientes de envío.",
      ruta: "/factufly/comprobantes",
    });
  }

  if (isStock && alertas.stockAgotado > 0) {
    lista.push({
      id: "agotados",
      nivel: "critico",
      icono: PackageX,
      titulo: plural(alertas.stockAgotado, "producto agotado", "productos agotados"),
      detalle: "Sin stock: no se pueden vender hasta reponerlos.",
      ruta: "/factufly/productos/lista?filtro=sin-stock",
    });
  }

  if (isStock && alertas.stockBajo > 0) {
    lista.push({
      id: "stock-bajo",
      nivel: "aviso",
      icono: PackageMinus,
      titulo: plural(alertas.stockBajo, "producto con stock bajo", "productos con stock bajo"),
      detalle: "Por debajo de su stock mínimo.",
      ruta: "/factufly/productos/lista?filtro=stock-bajo",
    });
  }

  if (isStock && alertas.vencidos > 0) {
    lista.push({
      id: "vencidos",
      nivel: "critico",
      icono: CalendarX,
      titulo: plural(alertas.vencidos, "producto vencido", "productos vencidos"),
      detalle: "Tienen lotes vencidos que siguen en stock.",
      ruta: "/factufly/productos/vencidos",
    });
  }

  if (isStock && alertas.porVencer > 0) {
    lista.push({
      id: "por-vencer",
      nivel: "aviso",
      icono: CalendarClock,
      titulo: plural(alertas.porVencer, "producto por vencer", "productos por vencer"),
      detalle: "Véndelos primero o ponlos en promoción.",
      ruta: "/factufly/productos/lista?filtro=por-vencer",
    });
  }

  if (alertas.cuentasVencidas > 0) {
    lista.push({
      id: "cuentas",
      nivel: "aviso",
      icono: Wallet,
      titulo: `${formatMoneda(alertas.cuentasVencidasMonto)} por cobrar vencido`,
      detalle: `${plural(alertas.cuentasVencidas, "venta al crédito", "ventas al crédito")} con cuotas vencidas.`,
      ruta: "/factufly/cuentasporcobrar",
    });
  }

  // Lo crítico primero
  lista.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === "critico" ? -1 : 1));

  return (
    <Card
      title="Pendientes"
      subtitle={lista.length > 0 ? `${plural(lista.length, "cosa necesita", "cosas necesitan")} tu atención` : "Lo que necesita tu atención"}
      className="h-full flex flex-col [&>div:last-child]:flex-1 [&>div:last-child]:flex [&>div:last-child]:flex-col"
    >
      {lista.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-8 px-4">
          <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center mb-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-sm font-semibold text-slate-700">Todo en orden</p>
          <p className="text-xs text-slate-400 mt-0.5">{conSunat ? "No hay comprobantes, stock ni cobros pendientes." : "No hay stock ni cobros pendientes."}</p>
        </div>
      ) : (
        <ul className="space-y-1 mb-2 max-h-[300px] overflow-y-auto custom-scrollbar">
          {lista.map((a) => {
            const Icono = a.icono;
            const accion = a.onClick ?? (a.ruta ? () => router.push(a.ruta!) : undefined);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={accion}
                  className="w-full flex items-start gap-2.5 p-2 rounded-lg text-left hover:bg-[#F5F8FD] transition-colors group"
                >
                  <span
                    className={cn(
                      "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
                      a.nivel === "critico" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600",
                    )}
                  >
                    <Icono className="w-4 h-4" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold text-slate-800 leading-snug">{a.titulo}</span>
                    <span className="block text-[11px] text-slate-500 leading-snug mt-0.5">{a.detalle}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 shrink-0 mt-1.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {conSunat && (
      <button
        type="button"
        onClick={onVerSunat}
        className="mt-auto w-full flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-brand-blue rounded-lg border border-[#E2EAF6] hover:bg-[#F5F8FD] transition-colors"
      >
        <Bell className="w-3.5 h-3.5" /> Ver estado SUNAT de comprobantes
      </button>
      )}
    </Card>
  );
}
