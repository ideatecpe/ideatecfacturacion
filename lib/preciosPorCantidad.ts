// ─── Precios por cantidad (paquetes) ─────────────────────────────────────────
// "5 huevos por S/ 2.00", "8 por S/ 3.00". Se configuran por producto y sucursal
// (sucursalProducto.preciosCantidad) y la venta arma la combinación de paquetes
// más barata para el cliente; lo que no completa un paquete va al precio normal.
//
// Los precios de los paquetes van en la misma base que el precio unitario del
// producto (con o sin IGV según `incluirIGV`), igual que el precio mayorista.

export interface PrecioCantidad {
  cantidad: number;
  precio: number;
}

export interface PaqueteUsado {
  cantidad: number;
  precio: number;
  veces: number;
}

export interface ResultadoPreciosCantidad {
  /** Lo que se cobra por toda la cantidad, redondeado a 2 decimales. */
  total: number;
  /** Lo mismo a precio normal (precio unitario × cantidad). */
  totalSinPaquetes: number;
  ahorro: number;
  paquetes: PaqueteUsado[];
  /** Unidades que van al precio normal (incluye la parte decimal en productos a granel). */
  sueltos: number;
}

/** Igual que PreciosPorCantidad.MaximoPaquetes en el backend. */
export const MAXIMO_PRECIOS_CANTIDAD = 10;

// Cantidades mayores no se arman paquete por paquete (sería lento en cada tecla):
// se cubren con el paquete más barato por unidad y el resto se calcula exacto.
const LIMITE_EXACTO = 5000;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Deja solo paquetes cobrables (cantidad entera ≥ 2, precio > 0), sin repetidos y ordenados. */
export function normalizarPreciosCantidad(
  lista: PrecioCantidad[] | null | undefined,
): PrecioCantidad[] {
  if (!Array.isArray(lista)) return [];
  const porCantidad = new Map<number, number>();
  for (const p of lista) {
    const cantidad = Number(p?.cantidad);
    const precio = Number(p?.precio);
    if (!Number.isInteger(cantidad) || cantidad < 2) continue;
    if (!Number.isFinite(precio) || precio <= 0) continue;
    if (!porCantidad.has(cantidad)) porCantidad.set(cantidad, precio);
  }
  return [...porCantidad.entries()]
    .map(([cantidad, precio]) => ({ cantidad, precio }))
    .sort((a, b) => a.cantidad - b.cantidad);
}

/** Paquetes con el precio pasado a otra moneda (divide entre el tipo de cambio). */
export function preciosCantidadEnMoneda(
  lista: PrecioCantidad[] | null | undefined,
  tipoCambio: number | null,
): PrecioCantidad[] {
  const paquetes = normalizarPreciosCantidad(lista);
  if (!tipoCambio || tipoCambio === 1) return paquetes;
  return paquetes.map((p) => ({
    cantidad: p.cantidad,
    precio: parseFloat((p.precio / tipoCambio).toFixed(6)),
  }));
}

/**
 * Combinación más barata de paquetes + sueltos para `cantidad` unidades.
 * Devuelve null si no hay paquetes que alcancen o si no sale más barato que a precio normal.
 */
export function calcularPreciosCantidad(
  precioUnitario: number,
  cantidad: number,
  lista: PrecioCantidad[] | null | undefined,
): ResultadoPreciosCantidad | null {
  const paquetes = normalizarPreciosCantidad(lista);
  if (paquetes.length === 0 || !(precioUnitario > 0) || !(cantidad > 0)) return null;

  const entera = Math.floor(cantidad + 1e-9);
  const fraccion = Math.max(0, cantidad - entera);
  if (entera < paquetes[0].cantidad) return null;

  const usados = new Map<number, number>();
  let costo = 0;
  let restante = entera;

  // Cantidades enormes: primero se llena con el paquete más conveniente por unidad.
  if (restante > LIMITE_EXACTO) {
    const mejor = paquetes.reduce((a, b) =>
      b.precio / b.cantidad < a.precio / a.cantidad ? b : a,
    );
    if (mejor.precio / mejor.cantidad < precioUnitario) {
      const veces = Math.floor((restante - LIMITE_EXACTO) / mejor.cantidad) + 1;
      usados.set(mejor.cantidad, veces);
      costo += veces * mejor.precio;
      restante -= veces * mejor.cantidad;
    }
  }

  // Programación dinámica sobre las unidades: costo mínimo de i unidades usando
  // sueltos o cualquier paquete. Se trabaja en millonésimas para no arrastrar
  // errores de coma flotante al comparar.
  const ESCALA = 1_000_000;
  const unidad = Math.round(precioUnitario * ESCALA);
  const precios = paquetes.map((p) => Math.round(p.precio * ESCALA));
  const minimo = new Float64Array(restante + 1);
  const eleccion = new Int16Array(restante + 1); // -1 = suelto, k = paquete k
  for (let i = 1; i <= restante; i++) {
    let mejor = minimo[i - 1] + unidad;
    let cual = -1;
    for (let k = 0; k < paquetes.length; k++) {
      const c = paquetes[k].cantidad;
      if (c > i) break;
      const v = minimo[i - c] + precios[k];
      if (v < mejor) {
        mejor = v;
        cual = k;
      }
    }
    minimo[i] = mejor;
    eleccion[i] = cual;
  }

  let sueltos = 0;
  for (let i = restante; i > 0; ) {
    const k = eleccion[i];
    if (k === -1) {
      sueltos++;
      i--;
    } else {
      const c = paquetes[k].cantidad;
      usados.set(c, (usados.get(c) ?? 0) + 1);
      i -= c;
    }
  }
  costo += minimo[restante] / ESCALA + fraccion * precioUnitario;

  const total = r2(costo);
  const totalSinPaquetes = r2(precioUnitario * cantidad);
  if (usados.size === 0 || total >= totalSinPaquetes) return null;

  return {
    total,
    totalSinPaquetes,
    ahorro: r2(totalSinPaquetes - total),
    paquetes: paquetes
      .filter((p) => usados.has(p.cantidad))
      .map((p) => ({ cantidad: p.cantidad, precio: p.precio, veces: usados.get(p.cantidad)! }))
      .sort((a, b) => b.cantidad - a.cantidad),
    sueltos: r2(sueltos + fraccion),
  };
}

/** "2 × (5 por S/ 2.00) + 2 sueltos", para mostrar en la línea de venta. */
export function describirPreciosCantidad(
  r: ResultadoPreciosCantidad,
  simbolo = "S/",
): string {
  const partes = r.paquetes.map(
    (p) =>
      `${p.veces > 1 ? `${p.veces} × ` : ""}${p.cantidad} por ${simbolo} ${p.precio.toFixed(2)}`,
  );
  if (r.sueltos > 0) partes.push(`${r.sueltos} suelto${r.sueltos === 1 ? "" : "s"}`);
  return partes.join(" + ");
}

// ─── Avisos al configurar ─────────────────────────────────────────────────────

export interface AvisoPrecioCantidad {
  /** Fila del formulario a la que se refiere. */
  indice: number;
  /** "error" no se puede guardar; "aviso" se puede guardar igual. */
  tipo: "error" | "aviso";
  mensaje: string;
}

const soles = (n: number) => `S/ ${n.toFixed(2)}`;
const porUnidad = (p: PrecioCantidad) => p.precio / p.cantidad;

/**
 * Revisa los paquetes tal como están en el formulario (pueden tener filas a medio llenar).
 * Los errores impiden guardar; los avisos solo advierten de paquetes que no convienen.
 */
export function revisarPreciosCantidad(
  precioUnitario: number | null | undefined,
  filas: { cantidad: number | null; precio: number | null }[],
): AvisoPrecioCantidad[] {
  const avisos: AvisoPrecioCantidad[] = [];
  const validos: (PrecioCantidad & { indice: number })[] = [];
  const vistas = new Map<number, number>();

  filas.forEach((f, indice) => {
    const cantidad = f.cantidad;
    const precio = f.precio;
    if (cantidad == null && precio == null) {
      avisos.push({ indice, tipo: "error", mensaje: "Completa la cantidad y el precio, o quita la fila." });
      return;
    }
    if (cantidad == null || !Number.isInteger(cantidad) || cantidad < 2) {
      avisos.push({ indice, tipo: "error", mensaje: "La cantidad debe ser un número entero de 2 o más." });
      return;
    }
    if (precio == null || !(precio > 0)) {
      avisos.push({ indice, tipo: "error", mensaje: "Pon el precio del paquete." });
      return;
    }
    if (vistas.has(cantidad)) {
      avisos.push({ indice, tipo: "error", mensaje: `Ya hay un precio para ${cantidad} unidades.` });
      return;
    }
    vistas.set(cantidad, indice);
    validos.push({ cantidad, precio, indice });
  });

  const unitario = precioUnitario && precioUnitario > 0 ? precioUnitario : null;

  // Paquetes que nunca se van a usar (reglas 1 y 2): no sirven de comparación para
  // los demás, el aviso va solo en ellos.
  const nuncaSeUsa = (p: PrecioCantidad): boolean => {
    if (!unitario) return false;
    if (p.precio >= r2(unitario * p.cantidad)) return true;
    const otros = validos.filter((o) => o.cantidad !== p.cantidad);
    const combinado = otros.length ? calcularPreciosCantidad(unitario, p.cantidad, otros) : null;
    return !!combinado && combinado.total <= p.precio;
  };

  for (const p of validos) {
    // 1. Más caro (o igual) que comprar sueltos.
    if (unitario && p.precio >= r2(unitario * p.cantidad)) {
      avisos.push({
        indice: p.indice,
        tipo: "aviso",
        mensaje: `Cuesta igual o más que comprar ${p.cantidad} sueltos (${soles(r2(unitario * p.cantidad))}). Nunca se va a usar.`,
      });
      continue;
    }

    // 2. Otros paquetes (más sueltos) ya dan esa cantidad más barata.
    const otros = validos.filter((o) => o !== p);
    if (unitario && otros.length > 0) {
      const combinado = calcularPreciosCantidad(unitario, p.cantidad, otros);
      if (combinado && combinado.total <= p.precio) {
        avisos.push({
          indice: p.indice,
          tipo: "aviso",
          mensaje: `Con ${describirPreciosCantidad(combinado)} el cliente ya paga ${soles(combinado.total)} por ${p.cantidad}. Este paquete nunca se va a usar.`,
        });
        continue;
      }
    }

    // 3. Cuesta igual o menos que un paquete más chico: 5 por S/ 2.00 y 8 por S/ 2.00.
    //    (Que justo antes de completar un paquete convenga llevar uno más es normal en
    //    cualquier oferta; lo que no tiene sentido es pagar lo mismo por más paquete.)
    const chicoIgualOMasCaro = validos
      .filter((o) => o.cantidad < p.cantidad && o.precio >= p.precio - 1e-9 && !nuncaSeUsa(o))
      .sort((a, b) => b.precio - a.precio)[0];
    if (chicoIgualOMasCaro) {
      const mismo = Math.abs(chicoIgualOMasCaro.precio - p.precio) < 1e-9;
      avisos.push({
        indice: p.indice,
        tipo: "aviso",
        mensaje: `Cuesta ${mismo ? "lo mismo que" : "menos que"} el paquete de ${chicoIgualOMasCaro.cantidad} (${soles(chicoIgualOMasCaro.precio)}): el cliente se lleva ${p.cantidad} pagando ${mismo ? "igual" : "menos"}. Ponle más de ${soles(chicoIgualOMasCaro.precio)}.`,
      });
      continue;
    }

    // 4. Más caro por unidad que un paquete más chico.
    const masBaratoChico = validos
      .filter((o) => o.cantidad < p.cantidad && porUnidad(o) < porUnidad(p) - 1e-9)
      .sort((a, b) => porUnidad(a) - porUnidad(b))[0];
    if (masBaratoChico) {
      avisos.push({
        indice: p.indice,
        tipo: "aviso",
        mensaje: `Sale a ${soles(porUnidad(p))} c/u, más caro que el paquete de ${masBaratoChico.cantidad} (${soles(porUnidad(masBaratoChico))} c/u).`,
      });
    }
  }

  return avisos;
}

// ─── Línea de comprobante ─────────────────────────────────────────────────────

export interface LineaConPaquetes {
  precioUnitario: number;
  precioVenta: number;
  baseIgv: number;
  montoIGV: number;
  totalVentaItem: number;
  valorVenta: number;
  descuentoUnitario: number;
  descuentoTotal: number;
}

/**
 * Importes de una línea cobrada con paquetes. Queda como el precio normal menos un
 * descuento de la línea (catálogo 53, código "00", afecta la base), así el
 * comprobante muestra el precio de siempre y el ahorro, y el total cuadra exacto
 * con lo que suman los paquetes.
 *
 * @param precioListaConIGV precio normal por unidad tal como se cobra (con IGV si es gravado)
 * @param totalConIGV       lo que se cobra por toda la línea (con IGV si es gravado)
 */
export function calcularLineaConPaquetes(
  precioListaConIGV: number,
  cantidad: number,
  totalConIGV: number,
  porcentajeIGV: number,
  tipoAfectacionIGV: string,
): LineaConPaquetes {
  const total = r2(totalConIGV);
  const precioVenta = r2(total / cantidad);
  const descuentoUnitario = Math.max(0, r2(precioListaConIGV - precioVenta));

  if (tipoAfectacionIGV === "10") {
    const factor = 1 + porcentajeIGV / 100;
    const montoIGV = r2(total - total / factor);
    const baseIgv = r2(total - montoIGV);
    const brutoBase = r2((precioListaConIGV * cantidad) / factor);
    return {
      precioUnitario: parseFloat((precioListaConIGV / factor).toFixed(6)),
      precioVenta,
      baseIgv,
      montoIGV,
      totalVentaItem: total,
      valorVenta: baseIgv,
      descuentoUnitario,
      descuentoTotal: Math.max(0, r2(brutoBase - baseIgv)),
    };
  }

  return {
    precioUnitario: parseFloat(precioListaConIGV.toFixed(6)),
    precioVenta,
    baseIgv: total,
    montoIGV: 0,
    totalVentaItem: total,
    valorVenta: total,
    descuentoUnitario,
    descuentoTotal: Math.max(0, r2(precioListaConIGV * cantidad - total)),
  };
}
