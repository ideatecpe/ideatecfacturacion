import { useCallback, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";

// Resumen de ventas que arma el backend (GET /api/Comprobantes/resumen-ventas/sucursal/{id}).
// Cuentan notas de venta, boletas y facturas; no cuentan anulados ni notas de crédito/débito.
// Se suma en la base: no tiene el límite de filas del listado.

export interface ResumenVentasTipo {
  tipoComprobante: string;
  cantidad: number;
  total: number;
  ticketPromedio: number;
}

export interface ResumenVentasMoneda {
  moneda: string;
  cantidad: number;
  total: number;
  /** Total ÷ comprobantes. */
  ticketPromedio: number;
  diasConVentas: number;
  /** Comprobantes ÷ días con ventas. */
  comprobantesPorDia: number;
  /** Total ÷ días con ventas. */
  ventaDiariaPromedio: number;
  porTipo: ResumenVentasTipo[];
}

export interface ResumenVentasDia {
  /** yyyy-MM-dd */
  fecha: string;
  moneda: string;
  cantidad: number;
  total: number;
  ticketPromedio: number;
}

export interface ResumenVentas {
  fechaDesde: string;
  fechaHasta: string;
  diasRango: number;
  monedas: ResumenVentasMoneda[];
  dias: ResumenVentasDia[];
}

export interface ParamsResumenVentas {
  sucursalId: number;
  /** yyyy-MM-dd */
  fechaDesde: string;
  /** yyyy-MM-dd; sin él es un solo día. */
  fechaHasta?: string | null;
  usuarioId?: number | null;
  medioPago?: string | null;
}

export function useResumenVentas() {
  const { accessToken } = useAuth();
  const [resumen, setResumen] = useState<ResumenVentas | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Si el usuario cambia rápido de día, solo vale la última respuesta.
  const ultimaPeticion = useRef(0);

  const fetchResumen = useCallback(
    async ({ sucursalId, fechaDesde, fechaHasta, usuarioId, medioPago }: ParamsResumenVentas) => {
      const id = ++ultimaPeticion.current;
      setLoading(true);
      setError(null);
      try {
        const url = new URL(
          `${process.env.NEXT_PUBLIC_API_URL}/api/Comprobantes/resumen-ventas/sucursal/${sucursalId}`,
        );
        url.searchParams.append("fechaDesde", fechaDesde);
        if (fechaHasta) url.searchParams.append("fechaHasta", fechaHasta);
        if (usuarioId != null) url.searchParams.append("usuarioId", String(usuarioId));
        if (medioPago) url.searchParams.append("medioPago", medioPago);

        const res = await fetch(url.toString(), {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) {
          // Un backend sin esta ruta responde 404 desde otra ruta de comprobantes
          // ("No se encontró el comprobante…"): se muestra algo entendible.
          if (res.status === 404) {
            throw new Error(
              "El resumen de ventas todavía no está disponible en el servidor. Hay que actualizar la API.",
            );
          }
          const cuerpo = await res.json().catch(() => null);
          throw new Error(cuerpo?.mensaje ?? `Error ${res.status}`);
        }
        const data: ResumenVentas = await res.json();
        if (id === ultimaPeticion.current) setResumen(data);
        return data;
      } catch (err) {
        if (id === ultimaPeticion.current) {
          setError(err instanceof Error ? err.message : "No se pudo obtener el resumen de ventas");
          setResumen(null);
        }
        return null;
      } finally {
        if (id === ultimaPeticion.current) setLoading(false);
      }
    },
    [accessToken],
  );

  return { resumen, loading, error, fetchResumen };
}
