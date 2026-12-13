"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calculator,
  Calendar,
  CalendarDays,
  ChevronRight,
  Hash,
  Receipt,
  TrendingUp,
} from "lucide-react";
import { Modal } from "@/app/components/ui/Modal";
import { tipoLabel } from "@/app/factufly/comprobantes/gestionComprobantes/helpers";
import { useResumenVentas, type ResumenVentasMoneda } from "./useResumenVentas";

const aISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const desdeISO = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const diasEntre = (desde: string, hasta: string) =>
  Math.round((desdeISO(hasta).getTime() - desdeISO(desde).getTime()) / 86_400_000);

// En el reporte los montos van con 2 decimales y separador de miles, para leer las columnas alineadas.
const monto = (n: number, moneda = "PEN") =>
  `${moneda === "USD" ? "$" : "S/"} ${n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const diaCorto = (iso: string) => {
  const texto = desdeISO(iso).toLocaleDateString("es-PE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

type Atajo = { id: string; label: string; rango: () => [string, string] };

const ATAJOS: Atajo[] = [
  { id: "hoy", label: "Hoy", rango: () => [aISO(new Date()), aISO(new Date())] },
  {
    id: "ayer",
    label: "Ayer",
    rango: () => {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return [aISO(d), aISO(d)];
    },
  },
  {
    id: "7d",
    label: "Últimos 7 días",
    rango: () => {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      return [aISO(d), aISO(new Date())];
    },
  },
  {
    id: "mes",
    label: "Este mes",
    rango: () => {
      const hoy = new Date();
      return [aISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), aISO(hoy)];
    },
  },
  {
    id: "mesAnterior",
    label: "Mes anterior",
    rango: () => {
      const hoy = new Date();
      return [
        aISO(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)),
        aISO(new Date(hoy.getFullYear(), hoy.getMonth(), 0)),
      ];
    },
  },
];

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sucursalId: number | null;
  usuarioId: number | null;
  medioPago: string | null;
  /** "Cajero: ana · Medio: Yape", para que se vea qué filtros aplica. */
  descripcionFiltros: string | null;
  /** Al tocar un día de la tabla: se ven sus ventas en la pantalla. */
  onVerDia: (fecha: string) => void;
}

export default function ModalResumenVentas({
  isOpen,
  onClose,
  sucursalId,
  usuarioId,
  medioPago,
  descripcionFiltros,
  onVerDia,
}: Props) {
  const [desde, setDesde] = useState(() => ATAJOS[2].rango()[0]);
  const [hasta, setHasta] = useState(() => ATAJOS[2].rango()[1]);
  const { resumen, loading, error, fetchResumen } = useResumenVentas();

  const errorRango =
    !desde || !hasta
      ? "Elige las dos fechas."
      : diasEntre(desde, hasta) < 0
        ? "La fecha final no puede ser anterior a la inicial."
        : diasEntre(desde, hasta) > 365
          ? "El rango puede ser de hasta un año."
          : null;

  useEffect(() => {
    if (!isOpen || !sucursalId || errorRango) return;
    fetchResumen({ sucursalId, fechaDesde: desde, fechaHasta: hasta, usuarioId, medioPago });
  }, [isOpen, sucursalId, desde, hasta, usuarioId, medioPago, errorRango, fetchResumen]);

  const atajoActivo = ATAJOS.find((a) => {
    const [d, h] = a.rango();
    return d === desde && h === hasta;
  })?.id;

  const variasMonedas = (resumen?.monedas.length ?? 0) > 1;
  const diasOrdenados = useMemo(
    () => [...(resumen?.dias ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [resumen],
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Resumen de ventas" className="max-w-3xl">
      <div className="space-y-4">
        {/* Rango */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {ATAJOS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  const [d, h] = a.rango();
                  setDesde(d);
                  setHasta(h);
                }}
                className={`h-7 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  atajoActivo === a.id
                    ? "bg-brand-blue text-white border-brand-blue"
                    : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 h-8 px-2.5 bg-gray-50 border border-gray-200 rounded-lg focus-within:border-brand-blue/50 cursor-pointer">
              <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="text-[10px] font-bold text-gray-400 uppercase">Desde</span>
              <input
                type="date"
                value={desde}
                max={hasta || undefined}
                onChange={(e) => e.target.value && setDesde(e.target.value)}
                className="text-xs font-semibold text-gray-700 bg-transparent outline-none cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-1.5 h-8 px-2.5 bg-gray-50 border border-gray-200 rounded-lg focus-within:border-brand-blue/50 cursor-pointer">
              <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="text-[10px] font-bold text-gray-400 uppercase">Hasta</span>
              <input
                type="date"
                value={hasta}
                min={desde || undefined}
                onChange={(e) => e.target.value && setHasta(e.target.value)}
                className="text-xs font-semibold text-gray-700 bg-transparent outline-none cursor-pointer"
              />
            </label>
            {descripcionFiltros && (
              <span className="text-[11px] text-gray-500">Filtros de la pantalla: {descripcionFiltros}</span>
            )}
          </div>
          <p className="text-[11px] text-gray-400">
            Cuentan notas de venta, boletas y facturas. No cuentan las anuladas ni las notas de crédito o débito.
          </p>
        </div>

        {errorRango ? (
          <p className="text-xs text-rose-600">{errorRango}</p>
        ) : error ? (
          <p className="text-xs text-rose-600">{error}</p>
        ) : loading && !resumen ? (
          <p className="py-10 text-center text-xs text-gray-400">Calculando…</p>
        ) : !resumen || resumen.monedas.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-400">
            <Receipt className="w-5 h-5 text-gray-300 mx-auto mb-1.5" />
            Sin ventas en este rango
          </div>
        ) : (
          <div className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`}>
            {resumen.monedas.map((m) => (
              <BloqueMoneda
                key={m.moneda}
                m={m}
                diasRango={resumen.diasRango}
                mostrarMoneda={variasMonedas}
              />
            ))}

            {/* Por día */}
            <div className="rounded-xl border border-gray-200 overflow-hidden">
              <div className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 border-b border-gray-100">
                <CalendarDays className="w-3.5 h-3.5 text-gray-400" />
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">
                  Por día
                </p>
                <p className="text-[10px] text-gray-400 ml-auto">Toca un día para ver sus ventas</p>
              </div>
              <table className="w-full text-xs">
                <thead className="text-gray-500 uppercase text-[10px] border-b border-gray-100">
                  <tr>
                    <th className="text-left font-bold px-3 py-1.5">Día</th>
                    <th className="text-right font-bold px-3 py-1.5">Ventas</th>
                    <th className="text-right font-bold px-3 py-1.5">Total</th>
                    <th className="text-right font-bold px-3 py-1.5">Ticket promedio</th>
                    <th className="w-6" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {diasOrdenados.map((d) => (
                    <tr
                      key={`${d.fecha}-${d.moneda}`}
                      onClick={() => onVerDia(d.fecha)}
                      className="cursor-pointer hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-3 py-1.5 text-gray-700 whitespace-nowrap">
                        {diaCorto(d.fecha)}
                        {variasMonedas && <span className="text-gray-400"> · {d.moneda}</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-600">{d.cantidad}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-gray-800 font-semibold">
                        {monto(d.total, d.moneda)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-brand-blue font-semibold">
                        {monto(d.ticketPromedio, d.moneda)}
                      </td>
                      <td className="pr-2 text-gray-300">
                        <ChevronRight className="w-3.5 h-3.5" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function BloqueMoneda({
  m,
  diasRango,
  mostrarMoneda,
}: {
  m: ResumenVentasMoneda;
  diasRango: number;
  mostrarMoneda: boolean;
}) {
  const varios = m.diasConVentas > 1;
  return (
    <div className="space-y-2">
      {mostrarMoneda && (
        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
          {m.moneda === "USD" ? "Dólares" : "Soles"}
        </p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Tarjeta
          icono={<Calculator className="w-3.5 h-3.5" />}
          titulo="Ticket promedio"
          valor={monto(m.ticketPromedio, m.moneda)}
          detalle="por comprobante"
          destacado
        />
        <Tarjeta
          icono={<Hash className="w-3.5 h-3.5" />}
          titulo="Ventas"
          valor={String(m.cantidad)}
          detalle={varios ? `${m.comprobantesPorDia} por día` : "comprobantes"}
        />
        <Tarjeta
          icono={<TrendingUp className="w-3.5 h-3.5" />}
          titulo="Total vendido"
          valor={monto(m.total, m.moneda)}
          detalle={varios ? `${monto(m.ventaDiariaPromedio, m.moneda)} por día` : undefined}
        />
        <Tarjeta
          icono={<CalendarDays className="w-3.5 h-3.5" />}
          titulo="Días con ventas"
          valor={`${m.diasConVentas} de ${diasRango}`}
          detalle={varios ? "los promedios por día usan estos días" : undefined}
        />
      </div>

      {m.porTipo.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {m.porTipo.map((t) => (
            <span
              key={t.tipoComprobante}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-gray-200 bg-gray-50 text-[11px] text-gray-600"
            >
              <span className="font-semibold text-gray-800">{tipoLabel(t.tipoComprobante)}</span>
              <span className="tabular-nums">
                {t.cantidad} · {monto(t.total, m.moneda)} · prom. {monto(t.ticketPromedio, m.moneda)}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Tarjeta({
  icono,
  titulo,
  valor,
  detalle,
  destacado = false,
}: {
  icono: React.ReactNode;
  titulo: string;
  valor: string;
  detalle?: string;
  destacado?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        destacado ? "border-brand-blue/20 bg-brand-blue/5" : "border-gray-200 bg-white"
      }`}
    >
      <div className={`flex items-center gap-1.5 ${destacado ? "text-brand-blue" : "text-gray-400"}`}>
        {icono}
        <p className="text-[10px] font-bold uppercase tracking-wide">{titulo}</p>
      </div>
      <p
        className={`mt-1 text-base font-bold tabular-nums ${destacado ? "text-brand-blue" : "text-gray-800"}`}
      >
        {valor}
      </p>
      {detalle && <p className="text-[10px] text-gray-400 leading-snug">{detalle}</p>}
    </div>
  );
}
