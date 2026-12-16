// Utilidades compartidas por las tarjetas del dashboard.

/** Paleta de un solo tono (azul de la marca), de claro a oscuro. */
export const AZUL = {
  oscuro: "#0f2e64", // dato destacado (hora pico, día elegido)
  medio: "#6b86bd", // barras normales (contraste ≥ 3:1 sobre blanco)
  suave: "#dbe4f3",
  rejilla: "#eef2f8",
  eje: "#94a3b8",
} as const;

/** Escala secuencial para el mapa de calor: 0 = sin ventas, 5 = máximo. */
export const ESCALA_CALOR = ["#f4f6fa", "#dbe4f3", "#a9bce0", "#6b86bd", "#34528f", "#0f2e64"] as const;

export const formatMoneda = (valor: number) =>
  `S/ ${valor.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Para ejes y etiquetas cortas: S/ 950, S/ 1.2 mil, S/ 15 mil. */
export const formatMonedaCorta = (valor: number) => {
  if (Math.abs(valor) >= 1000) {
    const miles = valor / 1000;
    return `S/ ${miles.toLocaleString("es-PE", { maximumFractionDigits: miles >= 10 ? 0 : 1 })} mil`;
  }
  return `S/ ${Math.round(valor).toLocaleString("es-PE")}`;
};

export const formatPorcentaje = (valor: number) =>
  `${valor.toLocaleString("es-PE", { maximumFractionDigits: valor < 10 ? 1 : 0 })}%`;

/** "2026-12-15" (fecha local, sin pasar por UTC). */
export const fechaISO = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const hoyISO = () => fechaISO(new Date());

/** Suma días a una fecha "YYYY-MM-DD". */
export const sumarDias = (fecha: string, dias: number) => {
  const d = new Date(`${fecha}T00:00:00`);
  d.setDate(d.getDate() + dias);
  return fechaISO(d);
};

/** "lun. 08" */
export const etiquetaDia = (fecha: string) =>
  new Date(`${fecha}T00:00:00`).toLocaleDateString("es-PE", { weekday: "short", day: "2-digit" });

/** "lunes 8 de diciembre" */
export const etiquetaDiaLarga = (fecha: string) =>
  new Date(`${fecha}T00:00:00`).toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" });

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export const mesCorto = (mes: number) => MESES_CORTOS[mes - 1] ?? "";
export const mesLargo = (mes: number) => MESES_LARGOS[mes - 1] ?? "";

/** "12:00 – 13:00" */
export const rangoHora = (hora: number) =>
  `${String(hora).padStart(2, "0")}:00 – ${String((hora + 1) % 24).padStart(2, "0")}:00`;

/** "12 h" para el eje */
export const etiquetaHora = (hora: number) => `${hora} h`;

/** Variación porcentual; null si no hay base para comparar. */
export const variacion = (actual: number, anterior: number): number | null => {
  if (anterior <= 0) return null;
  return ((actual - anterior) / anterior) * 100;
};
