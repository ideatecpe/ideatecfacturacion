import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { suscribirVentaRegistrada } from "@/lib/eventosCaja";

export interface MedioPagoResumen {
  medioPago: string;
  montoEsperado: number;
  montoContado?: number | null;
  diferencia?: number | null;
}

export interface CajaApertura {
  cajaAperturaId: number;
  empresaRuc?: string | null;
  sucursalId: number;
  nombreSucursal?: string | null;
  montoInicial: number;
  fechaApertura: string;
  usuarioApertura: number;
  nombreUsuarioApertura?: string | null;
  fechaCierre?: string | null;
  usuarioCierre?: number | null;
  nombreUsuarioCierre?: string | null;
  efectivoEsperado?: number | null;
  efectivoContado?: number | null;
  diferencia?: number | null;
  estado: string;
  observaciones?: string | null;
}

export interface CajaTurno {
  cajaTurnoId: number;
  cajaAperturaId: number;
  usuarioId: number;
  nombreUsuario?: string | null;
  fechaInicio: string;
  fechaFin?: string | null;
  saldoInicial: number;
  efectivoEsperado?: number | null;
  efectivoContado?: number | null;
  diferencia?: number | null;
  totalVentas?: number | null;
  cantidadComprobantes?: number | null;
  estado: string;
  esCierreCaja: boolean;
  observaciones?: string | null;
  medios: MedioPagoResumen[];
}

export interface CajaEstado {
  cajaAbierta: boolean;
  caja?: CajaApertura | null;
  /** Turno abierto del usuario actual. */
  turnoActual?: CajaTurno | null;
  /** Turno abierto de otro usuario que olvidó cuadrar: bloquea al actual. */
  turnoDeOtroUsuario?: CajaTurno | null;
  saldoEfectivo: number;
  /**
   * El usuario ya cerró un turno en esta caja. Lo resuelve el servidor, así que
   * sobrevive a navegar fuera de Nueva Venta y volver.
   */
  usuarioYaCuadro: boolean;
  /** Efectivo con el que cerró la última caja de la sucursal, si hubo alguna. */
  sugerenciaMontoInicial?: number | null;
  /** La caja abierta quedó de un día anterior: nadie la cerró al terminar. */
  cajaDeDiaAnterior: boolean;
}

export interface CajaRetiro {
  cajaRetiroId: number;
  cajaTurnoId: number;
  /** "RETIRO" (sale efectivo) o "INGRESO" (entra efectivo: desde Mover dinero o desde Gastos e ingresos). */
  tipo?: "RETIRO" | "INGRESO";
  monto: number;
  motivo: string;
  fechaRetiro: string;
  nombreUsuario?: string | null;
}

export interface CuadreTurno {
  cajaTurnoId: number;
  cajaAperturaId: number;
  nombreUsuario?: string | null;
  fechaInicio: string;
  saldoInicial: number;
  ventasEfectivo: number;
  totalRetiros: number;
  /** Efectivo que entró al cajón sin ser venta (Mover dinero → Ingresar, o Gastos e ingresos). */
  totalIngresos?: number;
  efectivoEsperado: number;
  totalVentas: number;
  cantidadComprobantes: number;
  medios: MedioPagoResumen[];
  retiros: CajaRetiro[];
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

/**
 * fetch que deja en la consola cuánto tardó cada API de la caja, para medir
 * desde el navegador la misma demora que se ve en Postman.
 */
async function fetchCaja(accion: string, url: string, init?: RequestInit): Promise<Response> {
  const metodo = (init?.method ?? "GET").toUpperCase();
  const ruta = url.replace(BASE_URL ?? "", "");
  const inicio = performance.now();
  try {
    const res = await fetch(url, init);
    const seg = ((performance.now() - inicio) / 1000).toFixed(2);
    console.log(`[Caja] ${accion} · ${metodo} ${ruta} → ${seg} s (${res.status})`);
    return res;
  } catch (e) {
    const seg = ((performance.now() - inicio) / 1000).toFixed(2);
    console.log(`[Caja] ${accion} · ${metodo} ${ruta} → falló a los ${seg} s`);
    throw e;
  }
}

/** Lee el `mensaje` que devuelven los controllers para poder mostrarlo tal cual. */
async function mensajeDeError(res: Response, porDefecto: string): Promise<string> {
  try {
    const data = await res.json();
    return data?.mensaje || data?.message || porDefecto;
  } catch {
    return porDefecto;
  }
}

interface Opciones {
  /**
   * Crea el turno del usuario automáticamente cuando entra a una caja ya
   * abierta que nadie está usando. Solo lo activa Nueva Venta: el módulo
   * Caja consulta el estado sin abrir turnos.
   */
  autoIniciarTurno?: boolean;
  /** Permite no consultar nada cuando la configuración tiene el módulo apagado. */
  activo?: boolean;
}

// Último estado conocido por sucursal: al volver a montar (p.ej. navegando
// fuera de Nueva Venta y volviendo) se pinta de inmediato con este valor
// mientras se revalida en segundo plano, en vez de mostrar la barra vacía o
// asumir "caja abierta" a ciegas.
const cacheEstado = new Map<number, CajaEstado>();

export function useCaja({ autoIniciarTurno = false, activo = true }: Opciones = {}) {
  const { user, accessToken } = useAuth();
  const sucursalId = user?.sucursalID ? Number(user.sucursalID) : null;

  const [estado, setEstado] = useState<CajaEstado | null>(
    () => (sucursalId ? cacheEstado.get(sucursalId) ?? null : null),
  );
  const [loading, setLoading] = useState(estado === null);
  const [error, setError] = useState<string | null>(null);

  // Evita que dos renders seguidos disparen dos POST de inicio de turno.
  const iniciandoTurno = useRef(false);

  const headers = useCallback(
    (): HeadersInit => ({
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    }),
    [accessToken],
  );

  const guardarEstado = useCallback(
    (data: CajaEstado) => {
      setEstado(data);
      if (sucursalId) cacheEstado.set(sucursalId, data);
    },
    [sucursalId],
  );

  const refrescar = useCallback(async (): Promise<CajaEstado | null> => {
    if (!sucursalId || !accessToken || !activo) {
      setLoading(false);
      return null;
    }
    try {
      const res = await fetchCaja("Estado de caja", `${BASE_URL}/api/Caja/estado/${sucursalId}`, { headers: headers() });
      if (!res.ok) throw new Error(await mensajeDeError(res, "No se pudo consultar la caja"));

      const data: CajaEstado = await res.json();
      guardarEstado(data);
      setError(null);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo consultar la caja");
      return null;
    } finally {
      setLoading(false);
    }
  }, [sucursalId, accessToken, activo, headers, guardarEstado]);

  useEffect(() => {
    refrescar();
  }, [refrescar]);

  // Cada venta emitida cambia el efectivo del cajón: el saldo de la barra se
  // vuelve a pedir en vez de quedarse con el valor de cuando se montó.
  useEffect(() => suscribirVentaRegistrada(() => { refrescar(); }), [refrescar]);

  const abrirCaja = useCallback(
    async (montoInicial: number, observaciones?: string) => {
      const res = await fetchCaja("Abrir caja", `${BASE_URL}/api/Caja/abrir`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ sucursalId, montoInicial, observaciones }),
      });
      if (!res.ok) throw new Error(await mensajeDeError(res, "No se pudo abrir la caja"));

      const data: CajaEstado = await res.json();
      guardarEstado(data);
      return data;
    },
    [sucursalId, headers, guardarEstado],
  );

  const iniciarTurno = useCallback(async () => {
    const res = await fetchCaja("Iniciar turno", `${BASE_URL}/api/Caja/turno/iniciar`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ sucursalId }),
    });
    if (!res.ok) throw new Error(await mensajeDeError(res, "No se pudo iniciar el turno"));

    const data: CajaEstado = await res.json();
    guardarEstado(data);
    return data;
  }, [sucursalId, headers, guardarEstado]);

  const obtenerCuadre = useCallback(
    async (cajaTurnoId: number): Promise<CuadreTurno> => {
      const res = await fetchCaja("Resumen para cuadrar/cerrar", `${BASE_URL}/api/Caja/turno/${cajaTurnoId}/cuadre`, { headers: headers() });
      if (!res.ok) throw new Error(await mensajeDeError(res, "No se pudo calcular el cuadre"));

      return res.json();
    },
    [headers],
  );

  const cuadrar = useCallback(
    async (cajaTurnoId: number, efectivoContado: number, cerrarCaja: boolean, observaciones?: string) => {
      const res = await fetchCaja(cerrarCaja ? "Cerrar caja" : "Cuadrar caja", `${BASE_URL}/api/Caja/cuadrar`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ cajaTurnoId, efectivoContado, cerrarCaja, observaciones }),
      });
      if (!res.ok) throw new Error(await mensajeDeError(res, "No se pudo cuadrar la caja"));

      const turno: CajaTurno = await res.json();
      await refrescar();
      return turno;
    },
    [headers, refrescar],
  );

  /**
   * Movimiento de efectivo del turno que no es venta: RETIRO (sale del cajón) o
   * INGRESO (entra al cajón). Ambos los toma el cuadre; no dependen del módulo Gastos.
   */
  const registrarMovimiento = useCallback(
    async (
      cajaTurnoId: number,
      tipo: "RETIRO" | "INGRESO",
      monto: number,
      motivo: string,
      gastoCategoriaId?: number | null,
    ) => {
      const esIngreso = tipo === "INGRESO";
      const res = await fetchCaja(esIngreso ? "Ingresar efectivo" : "Retirar efectivo", `${BASE_URL}/api/Caja/retiro`, {
        method: "POST",
        headers: headers(),
        // Con gastoCategoriaId el retiro también queda registrado como gasto (módulo Gastos).
        body: JSON.stringify({
          cajaTurnoId,
          tipo,
          monto,
          motivo,
          gastoCategoriaId: esIngreso ? null : gastoCategoriaId ?? null,
        }),
      });
      if (!res.ok) {
        throw new Error(await mensajeDeError(res, esIngreso ? "No se pudo registrar el ingreso" : "No se pudo registrar el retiro"));
      }

      const data: CajaEstado = await res.json();
      guardarEstado(data);
      return data;
    },
    [headers, guardarEstado],
  );

  // Segundo usuario del día: la caja sigue abierta y nadie tiene turno, así que
  // el suyo arranca solo y puede vender sin tocar nada.
  useEffect(() => {
    if (!autoIniciarTurno || !estado?.cajaAbierta) return;
    if (estado.turnoActual || estado.turnoDeOtroUsuario) return;
    // Ya cuadró en esta caja: el siguiente turno se inicia explícitamente.
    if (estado.usuarioYaCuadro) return;
    if (iniciandoTurno.current) return;

    iniciandoTurno.current = true;
    iniciarTurno()
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudo iniciar el turno"))
      .finally(() => { iniciandoTurno.current = false; });
  }, [autoIniciarTurno, estado, iniciarTurno]);

  return { estado, loading, error, refrescar, abrirCaja, iniciarTurno, obtenerCuadre, cuadrar, registrarMovimiento };
}
