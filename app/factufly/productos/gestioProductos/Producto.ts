import type { PrecioCantidad } from "@/lib/preciosPorCantidad";
export type { PrecioCantidad };

/** Fila del formulario de precios por cantidad: puede estar a medio llenar. */
export interface FilaPrecioCantidad {
  cantidad: number | null;
  precio: number | null;
}

// ─── Categoría ───────────────────────────────────────────────
export interface Categoria {
  categoriaId: number;
  empresaRuc: string;
  categoriaNombre: string;
  descripcion?: string;
}

// ─── SucursalProducto (precio y stock por sucursal) ──────────
export interface SucursalProducto {
  sucursalProductoId: number;
  nomSucursal: string | null;
  precioUnitario: number;
  /** Disponible para vender. En partes con "despiezar al vender" incluye lo que sale del entero. */
  stock?: number | null;
  /** Parte de `stock` que todavía no está cortada: sale del entero al venderla. Solo lectura. */
  stockDespiece?: number | null;
  ultimoPrecioCompra?: number | null;
  fechaUltimaCompra?: string | null;
  precioMayorista?: number | null;
  cantidadMinimaMayorista?: number | null;
  /** Precios por cantidad (paquetes): "5 por S/ 2.00". Ordenados por cantidad; null = no tiene. */
  preciosCantidad?: PrecioCantidad[] | null;
  enPromocion?: boolean | null;
  porcentajeDescuento?: number | null;
  usuarioId?: number | null;
  ubicacionTienda?: string | null;
  /** Calculado por el backend: fecha de vencimiento más próxima entre los lotes con saldo. Solo lectura. */
  proximoVencimiento?: string | null;
  /** Alertas configurables por producto. `null`/`undefined` = alerta activa (comportamiento por defecto). */
  alertaVencimientoActiva?: boolean | null;
  alertaStockBajoActiva?: boolean | null;
  stockMinimoAlerta?: number | null;
}

// ─── Producto Base (sin datos de sucursal) ───────────────────
export interface ProductoBase {
  productoId: number;
  codigo: string;
  tipoProducto: string | null;
  codigoSunat: string | null;
  nomProducto: string;
  unidadMedida: string;
  tipoAfectacionIGV: string;
  incluirIGV: boolean;
  estado: boolean;
  fechaCreacion: string;
  categoria: Categoria | null;
  urlImagenProducto?: string | null;
  codigoBarras?: string | null;
  esPaquete?: boolean | null;
  productoBaseId?: number | null;
  factorConversion?: number | null;
  /** Combo: agrupa otros productos a un precio propio. Su stock lo calcula el backend con el de sus componentes. */
  esCombo?: boolean | null;
  comboItems?: ComboItem[] | null;
}

export interface ComboItem {
  productoId: number;
  nomProducto: string | null;
  cantidad: number;
}

// ─── Producto con datos de sucursal ──────────────────────────
export interface ProductoSucursal extends ProductoBase {
  sucursalProducto: SucursalProducto;
}

// ─── Para crear nuevo producto (POST) ────────────────────────
export interface NuevoProducto {
  codigo: string;
  tipoProducto: string;
  codigoSunat?: string;
  nomProducto: string;
  unidadMedida: string;
  tipoAfectacionIGV: string;
  incluirIGV: boolean;
  categoriaId: number;
  sucursalId: number;
  precioUnitario: number;
  stock?: number | null;
  /** Costo de compra del stock inicial: si se informa junto con `stock`, el backend
   * registra un lote PEPS (SALDO_INICIAL) para que kardex/valorizado/rentabilidad lo reconozcan. */
  costoUnitario?: number | null;
  fechaVencimiento?: string | null;
  urlImagenProducto?: string | null;
  codigoBarras?: string | null;
  esPaquete?: boolean | null;
  productoBaseId?: number | null;
  factorConversion?: number | null;
  precioMayorista?: number | null;
  cantidadMinimaMayorista?: number | null;
  /** Filas del formulario; se mandan ya limpias con `filasAPreciosCantidad`. */
  preciosCantidad?: FilaPrecioCantidad[] | null;
  enPromocion?: boolean | null;
  porcentajeDescuento?: number | null;
  usuarioId?: number | null;
  ubicacionTienda?: string | null;
  alertaVencimientoActiva?: boolean | null;
  alertaStockBajoActiva?: boolean | null;
  stockMinimoAlerta?: number | null;
}

// ─── Para editar producto (PUT) ───────────────────────────────
export interface EditProducto {
  productoId: number;
  codigo: string;
  tipoProducto: string;
  codigoSunat?: string;
  nomProducto: string;
  unidadMedida: string;
  tipoAfectacionIGV: string;
  incluirIGV: boolean;
  categoriaId: number;
  sucursalProductoId: number;
  precioUnitario: number;
  stock?: number | null;
  // Costo de compra a usar SOLO si `stock` sube respecto al valor actual (nuevo lote PEPS).
  costoUnitario?: number | null;
  urlImagenProducto?: string | null;
  codigoBarras?: string | null;
  esPaquete?: boolean | null;
  productoBaseId?: number | null;
  factorConversion?: number | null;
  precioMayorista?: number | null;
  cantidadMinimaMayorista?: number | null;
  /** Filas del formulario; se mandan ya limpias con `filasAPreciosCantidad`. */
  preciosCantidad?: FilaPrecioCantidad[] | null;
  enPromocion?: boolean | null;
  porcentajeDescuento?: number | null;
  usuarioId?: number | null;
  ubicacionTienda?: string | null;
  alertaVencimientoActiva?: boolean | null;
  alertaStockBajoActiva?: boolean | null;
  stockMinimoAlerta?: number | null;
}