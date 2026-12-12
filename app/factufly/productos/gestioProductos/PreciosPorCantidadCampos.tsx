"use client";

import React, { useMemo } from "react";
import { AlertTriangle, CircleAlert, Layers, Plus, Trash2 } from "lucide-react";
import {
  MAXIMO_PRECIOS_CANTIDAD,
  revisarPreciosCantidad,
  type PrecioCantidad,
} from "@/lib/preciosPorCantidad";
import type { FilaPrecioCantidad } from "./Producto";

/** Filas que vienen del producto guardado, listas para el formulario. */
export function preciosCantidadAFilas(
  lista: PrecioCantidad[] | null | undefined,
): FilaPrecioCantidad[] {
  return (lista ?? []).map((p) => ({ cantidad: p.cantidad, precio: p.precio }));
}

/** Lo que se manda al backend: solo filas completas. */
export function filasAPreciosCantidad(
  filas: FilaPrecioCantidad[] | null | undefined,
): PrecioCantidad[] {
  return (filas ?? [])
    .filter((f) => f.cantidad != null && f.precio != null)
    .map((f) => ({ cantidad: f.cantidad!, precio: f.precio! }));
}

const filaVacia = (f: FilaPrecioCantidad) => f.cantidad == null && f.precio == null;

/** true si alguna fila tiene un error que impide guardar (las filas vacías se ignoran). */
export function preciosCantidadConErrores(
  precioUnitario: number | null | undefined,
  filas: FilaPrecioCantidad[] | null | undefined,
): boolean {
  const conDatos = (filas ?? []).filter((f) => !filaVacia(f));
  return revisarPreciosCantidad(precioUnitario, conDatos).some((a) => a.tipo === "error");
}

interface Props {
  filas: FilaPrecioCantidad[];
  onChange: (filas: FilaPrecioCantidad[]) => void;
  /** Precio normal del producto, para comparar y avisar. */
  precioUnitario: number | null | undefined;
  /** "unidades" o "paquetes" (si el producto es a su vez un paquete de otro). */
  unidad?: string;
}

const leerNumero = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export default function PreciosPorCantidadCampos({
  filas,
  onChange,
  precioUnitario,
  unidad = "unidades",
}: Props) {
  const avisos = useMemo(
    () => revisarPreciosCantidad(precioUnitario, filas),
    [precioUnitario, filas],
  );

  const cambiar = (indice: number, campo: keyof FilaPrecioCantidad, valor: string) => {
    onChange(filas.map((f, i) => (i === indice ? { ...f, [campo]: leerNumero(valor) } : f)));
  };

  const agregar = () => {
    if (filas.length >= MAXIMO_PRECIOS_CANTIDAD) return;
    onChange([...filas, { cantidad: null, precio: null }]);
  };

  const quitar = (indice: number) => onChange(filas.filter((_, i) => i !== indice));

  const unitario = precioUnitario && precioUnitario > 0 ? precioUnitario : null;

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <Layers className="w-4 h-4 text-brand-blue mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-gray-500 uppercase">
            Precios por cantidad{" "}
            <span className="text-gray-400 font-normal normal-case">(opcional)</span>
          </p>
          <p className="text-[11px] text-gray-400 leading-snug">
            Ej.: 5 por S/ 2.00. Si lleva más, se cobra la combinación de paquetes más barata
            y lo que sobra va al precio normal.
          </p>
        </div>
      </div>

      {filas.length > 0 && (
        <div className="space-y-2">
          {filas.map((f, i) => {
            const delaFila = avisos.filter((a) => a.indice === i);
            const error = delaFila.find((a) => a.tipo === "error");
            const aviso = delaFila.find((a) => a.tipo === "aviso");
            const cadaUno =
              f.cantidad && f.cantidad > 0 && f.precio && f.precio > 0
                ? f.precio / f.cantidad
                : null;
            const ahorro =
              cadaUno != null && unitario && f.cantidad
                ? unitario * f.cantidad - f.precio!
                : null;
            // Una fila recién agregada (vacía) no muestra error: al guardar se descarta.
            const mostrarError = error && !filaVacia(f);

            return (
              <div key={i} className="space-y-1">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={2}
                    step={1}
                    value={f.cantidad ?? ""}
                    onChange={(e) => cambiar(i, "cantidad", e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    placeholder="5"
                    aria-label="Cantidad del paquete"
                    className={`w-16 px-2 py-1.5 bg-gray-50 border rounded-xl text-sm text-center outline-none focus:border-brand-blue/50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                      mostrarError ? "border-rose-300" : "border-gray-200"
                    }`}
                  />
                  <span className="text-xs text-gray-500 shrink-0">{unidad} por S/</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={f.precio ?? ""}
                    onChange={(e) => cambiar(i, "precio", e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    placeholder="0.00"
                    aria-label="Precio del paquete"
                    className={`w-24 px-2 py-1.5 bg-gray-50 border rounded-xl text-sm outline-none focus:border-brand-blue/50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                      mostrarError ? "border-rose-300" : "border-gray-200"
                    }`}
                  />
                  <span className="flex-1 min-w-0 text-[11px] text-gray-400 truncate">
                    {cadaUno != null && (
                      <>
                        = S/ {cadaUno.toFixed(2)} c/u
                        {ahorro != null && ahorro > 0.004 && (
                          <span className="text-emerald-600"> · ahorra S/ {ahorro.toFixed(2)}</span>
                        )}
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => quitar(i)}
                    className="shrink-0 w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                    title="Quitar este precio"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {mostrarError ? (
                  <p className="flex items-start gap-1 text-[11px] text-rose-600 leading-snug">
                    <CircleAlert className="w-3.5 h-3.5 shrink-0 mt-px" />
                    {error.mensaje}
                  </p>
                ) : aviso ? (
                  <p className="flex items-start gap-1 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 leading-snug">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                    {aviso.mensaje}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {filas.length < MAXIMO_PRECIOS_CANTIDAD && (
        <button
          type="button"
          onClick={agregar}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-blue bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Agregar precio por cantidad
        </button>
      )}
    </div>
  );
}
