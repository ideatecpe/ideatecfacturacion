import {
  calcularLineaConPaquetes,
  calcularPreciosCantidad,
  describirPreciosCantidad,
  type LineaConPaquetes,
  type PrecioCantidad,
} from "@/lib/preciosPorCantidad";

// Afectaciones onerosas: en gratuitos (11, 21, 31…) no hay nada que rebajar.
const AFECTACIONES_CON_PAQUETES = new Set(["10", "20", "30"]);

export interface PaquetesLinea {
  /** Importes de la línea: precio normal menos el descuento por paquetes. */
  campos: LineaConPaquetes;
  /** Precio normal por unidad sin IGV (6 decimales), para `_precioBase`. */
  precioBase: number;
  /** Precio normal por unidad tal como se cobra, para `_precioVentaConIGV`. */
  precioVentaConIGV: number;
  /** "5 por S/ 2.00 + 2 sueltos" */
  texto: string;
  /** Ahorro de la línea tal como lo ve el cliente (con IGV si es gravado). */
  ahorro: number;
}

export interface LineaConMarcaPaquetes {
  descuentoUnitario?: number;
  /** El descuento de la línea lo pusieron los paquetes (no la persona). */
  _descuentoPorPaquetes?: boolean;
  /** "5 por S/ 2.00 + 2 sueltos", para mostrar en el carrito. */
  _textoPaquetes?: string | null;
  _ahorroPaquetes?: number | null;
}

/**
 * La línea sin el descuento que pusieron los paquetes, para recalcularla desde el
 * precio normal (al cambiar cantidad, precio, IGV…). Un descuento escrito a mano se deja.
 */
export function sinDescuentoPaquetes<T extends LineaConMarcaPaquetes>(d: T): T;
export function sinDescuentoPaquetes<T extends LineaConMarcaPaquetes>(d: T | undefined): T | undefined;
export function sinDescuentoPaquetes<T extends LineaConMarcaPaquetes>(d: T | undefined): T | undefined {
  if (!d?._descuentoPorPaquetes) return d;
  return { ...d, descuentoUnitario: 0, _descuentoPorPaquetes: false, _textoPaquetes: null, _ahorroPaquetes: null };
}

/**
 * Si los precios por cantidad le cobran al cliente menos que `totalActual` (lo que
 * saldría con el precio unitario, la promoción o el mayorista), devuelve cómo queda la
 * línea cobrada con paquetes. Si no conviene o no aplica, null.
 */
export function aplicarPreciosCantidadLinea(params: {
  /** Precio normal por unidad en la moneda del comprobante (misma base que los paquetes). */
  precioLista: number;
  cantidad: number;
  paquetes: PrecioCantidad[] | null | undefined;
  incluirIGV: boolean;
  tipoAfectacionIGV: string;
  porcentajeIGV: number;
  totalActual: number;
  simbolo: string;
}): PaquetesLinea | null {
  const { precioLista, cantidad, paquetes, incluirIGV, tipoAfectacionIGV, porcentajeIGV, totalActual, simbolo } = params;
  if (!paquetes?.length || !AFECTACIONES_CON_PAQUETES.has(tipoAfectacionIGV)) return null;

  const r = calcularPreciosCantidad(precioLista, cantidad, paquetes);
  if (!r) return null;

  const gravado = tipoAfectacionIGV === "10";
  const factor = 1 + porcentajeIGV / 100;
  // Igual que el precio unitario: si el producto no incluye IGV, se le suma al cobrar.
  const sumarIGV = gravado && !incluirIGV;
  const precioVentaConIGV = sumarIGV ? parseFloat((precioLista * factor).toFixed(2)) : precioLista;
  const totalConIGV = sumarIGV ? parseFloat((r.total * factor).toFixed(2)) : r.total;

  if (totalConIGV >= totalActual - 0.001) return null;

  const campos = calcularLineaConPaquetes(
    precioVentaConIGV,
    cantidad,
    totalConIGV,
    gravado ? porcentajeIGV : 0,
    tipoAfectacionIGV,
  );

  return {
    campos,
    precioBase: gravado && incluirIGV
      ? parseFloat((precioLista / factor).toFixed(6))
      : precioLista,
    precioVentaConIGV,
    texto: describirPreciosCantidad(r, simbolo),
    ahorro: parseFloat((precioVentaConIGV * cantidad - totalConIGV).toFixed(2)),
  };
}
