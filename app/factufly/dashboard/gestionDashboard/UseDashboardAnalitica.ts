import { useState, useCallback, useRef } from 'react'
import { useAuth } from '@/context/AuthContext'
import { DashboardAnalitica } from './Dashboard'

interface Params {
  /** Si viene, la analítica es de esa sucursal; si no, de toda la empresa (ruc). */
  sucursalId?: number | null
  ruc?: string | null
  fecha: string
}

/**
 * Horas pico, resumen mensual, productos más vendidos y medios de pago.
 * Va aparte de los indicadores del día para que estos aparezcan primero.
 * Si llegan respuestas desordenadas (cambio rápido de fecha), solo vale la última.
 */
export const useDashboardAnalitica = () => {
  const { accessToken } = useAuth()
  const [analitica, setAnalitica] = useState<DashboardAnalitica | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ultimaPeticion = useRef(0)

  const fetchAnalitica = useCallback(async ({ sucursalId, ruc, fecha }: Params) => {
    if (!sucursalId && !ruc) return
    const id = ++ultimaPeticion.current
    setLoading(true)
    setError(null)
    try {
      const base = sucursalId
        ? `${process.env.NEXT_PUBLIC_API_URL}/api/Dashboard/sucursal/${sucursalId}/analitica`
        : `${process.env.NEXT_PUBLIC_API_URL}/api/Dashboard/empresa/${ruc}/analitica`
      const url = new URL(base)
      url.searchParams.append('fecha', fecha)
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error(`Error ${res.status}`)
      const data: DashboardAnalitica = await res.json()
      if (id === ultimaPeticion.current) setAnalitica(data)
    } catch (err) {
      if (id === ultimaPeticion.current) {
        setError(err instanceof Error ? err.message : 'Error al obtener la analítica')
        setAnalitica(null)
      }
    } finally {
      if (id === ultimaPeticion.current) setLoading(false)
    }
  }, [accessToken])

  return { analitica, loading, error, fetchAnalitica }
}
