"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/app/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useCertificadoDigital } from "@/hooks/useCertificadoDigital";

/**
 * Regla de negocio: con el certificado digital vencido no se puede entrar a emitir
 * documentos que van firmados a SUNAT (boletas, facturas, notas, guías y carga masiva);
 * en lugar de la pantalla se muestra el aviso.
 *
 * `permiteNotaVenta`: la pantalla también emite notas de venta (Caja Autopago). Como no
 * van a SUNAT ni llevan firma, se puede continuar solo para eso; la propia caja rechaza
 * las boletas y facturas al cobrar.
 */
export function RequiereCertificadoVigente({
  children,
  permiteNotaVenta = false,
}: {
  children: ReactNode;
  permiteNotaVenta?: boolean;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { verificando, vencido, vence } = useCertificadoDigital();
  const [soloNotaVenta, setSoloNotaVenta] = useState(false);

  if (verificando) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-2 border-brand-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!vencido || (permiteNotaVenta && soloNotaVenta)) return <>{children}</>;

  // Los facturadores no tienen acceso al módulo SUNAT.
  const puedeRenovar = user?.rol !== "facturador";
  const fecha = vence?.toLocaleDateString("es-PE", { day: "2-digit", month: "long", year: "numeric" });

  return (
    <div className="flex items-center justify-center px-4 py-12">
      <div role="alert" className="w-full max-w-md bg-white rounded-2xl border border-rose-100 shadow-sm p-6 text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6 text-rose-600" />
        </div>
        <h3 className="mt-4 text-base font-bold text-gray-900">Certificado digital vencido</h3>
        <p className="mt-2 text-sm text-gray-600">
          No puedes emitir documentos electrónicos porque tu certificado digital venció
          {fecha ? <> el <strong>{fecha}</strong></> : null}.
        </p>
        <p className="mt-1 text-sm text-gray-500">
          {puedeRenovar
            ? "Actualízalo en el módulo SUNAT para volver a emitir."
            : "Pide al administrador que lo actualice para volver a emitir."}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          {puedeRenovar && (
            <Button onClick={() => router.push("/factufly/sunat")}>Actualizar certificado</Button>
          )}
          {permiteNotaVenta && (
            <Button variant="outline" onClick={() => setSoloNotaVenta(true)}>
              Continuar solo con Nota de Venta
            </Button>
          )}
          <Button variant="outline" onClick={() => router.push("/factufly/comprobantes")}>
            Ver mis comprobantes
          </Button>
        </div>
      </div>
    </div>
  );
}
