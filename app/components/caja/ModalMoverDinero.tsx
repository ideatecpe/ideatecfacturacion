"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Receipt } from "lucide-react";
import { Modal } from "@/app/components/ui/Modal";
import { Button } from "@/app/components/ui/Button";
import { InputBase } from "@/app/components/ui/InputBase";
import { cn } from "@/app/utils/cn";
import { useConfiguracion } from "@/hooks/useConfiguracion";
import { useApiGastos } from "@/app/factufly/gastos/gestionGastos/useGastos";
import type { CategoriaGasto } from "@/app/factufly/gastos/gestionGastos/tipos";
import { IconoGasto } from "@/app/factufly/gastos/gestionGastos/iconosGasto";
import { soles } from "./ModalCuadrarCaja";

export type TipoMovimientoCaja = "INGRESO" | "RETIRO";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Efectivo que hay ahora en el cajón: un retiro no puede pasarlo. */
  saldoEfectivo: number;
  /** gastoCategoriaId: solo en retiros, si además es un gasto (módulo Gastos activo). */
  onConfirmar: (
    tipo: TipoMovimientoCaja,
    monto: number,
    motivo: string,
    gastoCategoriaId?: number | null,
  ) => Promise<void>;
}

const TEXTOS: Record<TipoMovimientoCaja, {
  ayuda: string;
  monto: string;
  motivo: string;
  faltaMotivo: string;
  boton: string;
  guardando: string;
}> = {
  INGRESO: {
    ayuda: "Registra efectivo que entra al cajón sin ser una venta (ej. alguien te paga una deuda). Se suma al efectivo esperado de tu turno.",
    monto: "Monto a ingresar (S/)",
    motivo: "¿De dónde viene este efectivo?",
    faltaMotivo: "Indica el motivo del ingreso",
    boton: "Ingresar efectivo",
    guardando: "Ingresando…",
  },
  RETIRO: {
    ayuda: "Registra efectivo que sale del cajón (ej. pago a un proveedor). Se descuenta del efectivo esperado de tu turno.",
    monto: "Monto a retirar (S/)",
    motivo: "¿Para qué se retira este efectivo?",
    faltaMotivo: "Indica el motivo del retiro",
    boton: "Retirar efectivo",
    guardando: "Retirando…",
  },
};

export function ModalMoverDinero({ isOpen, onClose, saldoEfectivo, onConfirmar }: Props) {
  const { config } = useConfiguracion();
  const usaGastos = !!config?.usaGastos;
  const api = useApiGastos();

  const [tipo, setTipo] = useState<TipoMovimientoCaja>("RETIRO");
  const [monto, setMonto] = useState("");
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [intentoConfirmar, setIntentoConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [esGasto, setEsGasto] = useState(false);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [categorias, setCategorias] = useState<CategoriaGasto[] | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    // Retirar sigue siendo lo habitual: quien venía usando "Retirar efectivo" no
    // registra por costumbre un ingreso donde quería un retiro.
    setTipo("RETIRO");
    setMonto("");
    setMotivo("");
    setIntentoConfirmar(false);
    setError(null);
    setEsGasto(false);
    setCategoriaId(null);
  }, [isOpen]);

  const esIngreso = tipo === "INGRESO";
  // "Es un gasto" solo aplica a retiros.
  const marcaGasto = !esIngreso && usaGastos && esGasto;

  // Las categorías se piden solo la primera vez que se marca "Es un gasto".
  useEffect(() => {
    if (!isOpen || !marcaGasto || categorias || !api.listo) return;
    const hoy = new Date();
    api.getInicio(hoy.getFullYear(), hoy.getMonth() + 1)
      .then((d) => setCategorias(d.categorias.filter((c) => c.activa)))
      .catch(() => setCategorias([]));
    // api se recrea en cada render; basta con reaccionar a la casilla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, marcaGasto, categorias, api.listo]);

  const textos = TEXTOS[tipo];
  const montoNumero = parseFloat(monto);
  const montoValido = monto.trim() !== "" && Number.isFinite(montoNumero) && montoNumero > 0;
  const motivoVacio = motivo.trim() === "";
  const faltaCategoria = marcaGasto && !categoriaId;
  // El servidor vuelve a validarlo; aquí se avisa antes de enviar.
  const disponible = Math.max(saldoEfectivo, 0);
  const excedeSaldo = !esIngreso && montoValido && montoNumero - disponible > 0.005;
  const saldoNuevo = montoValido ? saldoEfectivo + (esIngreso ? montoNumero : -montoNumero) : null;

  const cambiarTipo = (nuevo: TipoMovimientoCaja) => {
    if (guardando) return;
    setTipo(nuevo);
    setIntentoConfirmar(false);
    setError(null);
  };

  const confirmar = async () => {
    setIntentoConfirmar(true);
    if (!montoValido || excedeSaldo || motivoVacio || faltaCategoria || guardando) return;
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar(tipo, montoNumero, motivo.trim(), marcaGasto ? categoriaId : null);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : `No se pudo registrar el ${esIngreso ? "ingreso" : "retiro"}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Mover dinero" className="max-w-md" elevated>
      <div className="space-y-5">
        {/* Ingresar / Retirar */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={esIngreso}
            onClick={() => cambiarTipo("INGRESO")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-colors cursor-pointer",
              esIngreso ? "bg-white text-emerald-700 shadow-sm" : "text-gray-500 hover:text-gray-700",
            )}
          >
            <ArrowDownToLine className="w-4 h-4" />
            Ingresar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!esIngreso}
            onClick={() => cambiarTipo("RETIRO")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-colors cursor-pointer",
              !esIngreso ? "bg-white text-amber-700 shadow-sm" : "text-gray-500 hover:text-gray-700",
            )}
          >
            <ArrowUpFromLine className="w-4 h-4" />
            Retirar
          </button>
        </div>

        <div
          className={cn(
            "flex items-start gap-3 rounded-xl border px-4 py-3",
            esIngreso ? "bg-emerald-50 border-emerald-100" : "bg-amber-50 border-amber-100",
          )}
        >
          {esIngreso
            ? <ArrowDownToLine className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            : <ArrowUpFromLine className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />}
          <p className="text-xs text-gray-600 leading-relaxed">{textos.ayuda}</p>
        </div>

        <InputBase
          label={textos.monto}
          type="number"
          inputMode="decimal"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          placeholder="0.00"
          autoFocus
          showError={excedeSaldo}
          errorMessage={`No puedes retirar más de lo que hay en caja (${soles(disponible)})`}
        />

        {/* Cuánto hay y cuánto quedará: el cajero ve el efecto antes de confirmar. */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-2.5 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500">En caja ahora</span>
            <span className="font-semibold text-gray-800 tabular-nums">{soles(saldoEfectivo)}</span>
          </div>
          {saldoNuevo !== null && !excedeSaldo && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500">Quedará en caja</span>
              <span className={cn("font-bold tabular-nums", esIngreso ? "text-emerald-600" : "text-amber-700")}>
                {soles(saldoNuevo)}
              </span>
            </div>
          )}
        </div>

        <InputBase
          label="Motivo"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") confirmar(); }}
          placeholder={textos.motivo}
          maxLength={255}
          showError={intentoConfirmar && motivoVacio}
          errorMessage={textos.faltaMotivo}
        />

        {!esIngreso && usaGastos && (
          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold text-gray-700">
              <input
                type="checkbox"
                checked={esGasto}
                onChange={(e) => setEsGasto(e.target.checked)}
                className="h-4 w-4 accent-brand-blue"
              />
              <Receipt className="w-4 h-4 text-gray-400" />
              Es un gasto del negocio
            </label>
            {esGasto && (
              <div className="space-y-1.5">
                <p className="text-xs text-gray-500">Elige la categoría: se anotará también en Gastos.</p>
                {categorias === null ? (
                  <p className="text-xs text-gray-400">Cargando categorías…</p>
                ) : categorias.length === 0 ? (
                  <p className="text-xs text-gray-400">No hay categorías activas en Gastos.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {categorias.map((c) => {
                      const sel = c.categoriaId === categoriaId;
                      return (
                        <button
                          key={c.categoriaId}
                          type="button"
                          onClick={() => setCategoriaId(c.categoriaId)}
                          className={cn(
                            "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs font-semibold transition-colors",
                            sel ? "border-transparent text-white" : "border-gray-200 text-gray-700 hover:bg-gray-50",
                          )}
                          style={sel ? { backgroundColor: c.color } : undefined}
                        >
                          <IconoGasto nombre={c.icono} className="w-3.5 h-3.5 shrink-0" style={sel ? undefined : { color: c.color }} />
                          <span className="truncate">{c.nombre}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {intentoConfirmar && faltaCategoria && (
                  <p className="text-xs text-rose-600">Elige la categoría del gasto</p>
                )}
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex gap-2 justify-end pt-1">
          <Button variant="outline" onClick={onClose} disabled={guardando}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={!montoValido || excedeSaldo || motivoVacio || guardando}>
            {guardando ? textos.guardando : textos.boton}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
