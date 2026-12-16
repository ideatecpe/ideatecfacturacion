export interface RendimientoVentas {
  fecha: string
  totalVentas: number
  totalNotasVenta: number
  totalComision: number
  cantidadVentas: number
  cantidadNotasVenta: number
}

export interface ComprobanteReciente {
  comprobanteID: number
  numeroCompleto: string
  tipoComprobante: string
  clienteRznSocial: string
  fechaEmision: string
  importeTotal: number
  estadoSunat: string
}

export interface DashboardData {
  ventasDelDia: number
  ventasNetas: number
  ganancias: number
  totalComisionTarjetaDelDia: number
  facturasEmitidas: number
  boletasEmitidas: number
  notasCreditoEmitidas: number
  notasDebitoEmitidas: number
  notasVentaEmitidas: number
  numeroVentas: number
  /** Facturas y boletas válidas (sin rechazadas ni anuladas), para el detalle del conteo. */
  numeroFacturas: number
  numeroBoletas: number
  totalNotasVentaDelDia: number
  totalNotasCreditoDelDia: number
  totalNotasCreditoOtrasFechas: number
  totalNotasDebitoDelDia: number
  totalNotasDebitoOtrasFechas: number
  rendimientoVentas: RendimientoVentas[]
  comprobantesRecientes: ComprobanteReciente[]
  alertas: DashboardAlertas
}

export interface DashboardAlertas {
  rechazados: number
  pendientesEnvio: number
  stockBajo: number
  stockAgotado: number
  porVencer: number
  vencidos: number
  cuentasVencidas: number
  cuentasVencidasMonto: number
}

// ── Analítica (endpoint aparte, carga después de los indicadores) ──────────────

export interface VentaHora {
  fecha: string
  hora: number
  totalVentas: number
  totalNotasVenta: number
  cantidadVentas: number
  cantidadNotasVenta: number
}

export interface VentaMes {
  anio: number
  mes: number
  totalVentas: number
  totalNotasVenta: number
  totalComision: number
  totalNotasCredito: number
  cantidadVentas: number
  cantidadNotasVenta: number
}

export interface TopProducto {
  productoId: number | null
  nomProducto: string
  unidadMedida: string | null
  cantidad: number
  monto: number
}

export interface MedioPagoDia {
  medioPago: string
  monto: number
  operaciones: number
}

export interface DashboardAnalitica {
  ventasPorHora: VentaHora[]
  resumenMensual: VentaMes[]
  topProductosDiaMonto: TopProducto[]
  topProductosDiaCantidad: TopProducto[]
  topProductosMesMonto: TopProducto[]
  topProductosMesCantidad: TopProducto[]
  mediosPagoDia: MedioPagoDia[]
}