import { useEffect, useState } from "react";
import axios from "axios";
import { useAuth } from "@/context/AuthContext";
import { ApisSunat } from "@/app/utils/ApisSunat";
import {
  estaVencido,
  guardarVencimiento,
  leerVencimiento,
  parseCertExpiry,
} from "@/lib/certificadoDigital";

interface EstadoCertificado {
  ruc: string;
  vence: Date | null;
  vencido: boolean;
}

/**
 * Vigencia del certificado digital de la empresa. Responde al instante con la fecha
 * guardada en el dispositivo y la confirma con el backend. Si no se puede saber
 * (sin certificado cargado, o falla la consulta), no se considera vencido.
 */
export function useCertificadoDigital() {
  const { user, accessToken } = useAuth();
  const ruc = user?.ruc;
  const [estado, setEstado] = useState<EstadoCertificado | null>(null);

  useEffect(() => {
    if (!ruc || !accessToken) return;
    let activo = true;
    let vence = leerVencimiento(ruc);

    const evaluar = () => {
      if (activo) setEstado({ ruc, vence, vencido: estaVencido(vence) });
    };

    const verificar = async () => {
      if (vence) evaluar();
      try {
        const res = await axios.get(ApisSunat.getCompany(ruc), {
          params: { t: Date.now() },
          headers: { Authorization: `Bearer ${accessToken}` },
          timeout: 10000,
        });
        const empresa = Array.isArray(res.data) ? res.data[0] : res.data;
        if (!activo) return;
        vence = empresa?.certificadoPem ? parseCertExpiry(empresa.certificadoPem).notAfter : null;
        guardarVencimiento(ruc, vence);
      } catch {
        // Sin red o con el backend caído queda la última fecha conocida.
      }
      evaluar();
    };

    void verificar();
    // La caja puede quedar abierta días: se detecta también si vence mientras tanto.
    const intervalo = setInterval(() => {
      if (estaVencido(vence)) evaluar();
    }, 60_000);

    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, [ruc, accessToken]);

  const actual = estado && estado.ruc === ruc ? estado : null;
  return {
    verificando: !actual,
    vencido: actual?.vencido ?? false,
    vence: actual?.vence ?? null,
  };
}
