import { Coordenadas } from "@/lib/mapas";
import { TiendaPublica, TipoComprobantePedido, TipoEntregaPedido } from "@/lib/pedidosOnline";
import { formatoSoles } from "./formato";

/**
 * Número (con código de país) al que el cliente envía su pedido: el configurado en la
 * tienda o, si no hay, el teléfono de la sucursal cuando es un celular. null = sin WhatsApp.
 */
export function numeroWhatsapp(tienda: TiendaPublica): string | null {
  const configurado = (tienda.whatsappPedidos ?? "").replace(/\D/g, "");
  if (configurado) return configurado.length === 9 ? `51${configurado}` : configurado;
  const telefono = (tienda.telefono ?? "").replace(/\D/g, "");
  if (/^9\d{8}$/.test(telefono)) return `51${telefono}`;
  return /^519\d{8}$/.test(telefono) ? telefono : null;
}

export interface DatosMensajePedido {
  tienda: string;
  numero: number;
  total: number;
  lineas: { nombre: string; cantidad: number; importe: number }[];
  costoEnvio: number;
  tipoEntrega: TipoEntregaPedido;
  mesa: string | null;
  direccion: string;
  referencia: string;
  punto: Coordenadas | null;
  nombre: string;
  telefono: string;
  tipoComprobante: TipoComprobantePedido;
  documento: string;
  razonSocial: string;
  observaciones: string;
}

/** El mensaje que el cliente le manda a la tienda, ya con todo lo que necesita para confirmar. */
export function mensajePedido(d: DatosMensajePedido): string {
  const entrega =
    d.tipoEntrega === "DELIVERY"
      ? "Delivery"
      : d.tipoEntrega === "MESA"
        ? d.mesa
          ? `Mesa ${d.mesa}`
          : "Llevar a mi mesa"
        : "Recojo en tienda";
  const comprobante =
    d.tipoComprobante === "NINGUNO"
      ? null
      : [
          d.tipoComprobante === "FACTURA" ? "Factura" : "Boleta",
          d.documento && `${d.tipoComprobante === "FACTURA" ? "RUC" : "DNI"} ${d.documento}`,
          d.tipoComprobante === "FACTURA" && d.razonSocial,
        ]
          .filter(Boolean)
          .join(" · ");
  const esDelivery = d.tipoEntrega === "DELIVERY";

  return [
    `Hola ${d.tienda.trim()}, acabo de hacer el pedido *#${d.numero}* en su tienda online:`,
    "",
    ...d.lineas.map((l) => `• ${l.cantidad} x ${l.nombre} - ${formatoSoles(l.importe)}`),
    esDelivery && `• Envío - ${d.costoEnvio > 0 ? formatoSoles(d.costoEnvio) : "gratis"}`,
    "",
    `*Total: ${formatoSoles(d.total)}*`,
    "",
    `*Entrega:* ${entrega}`,
    esDelivery && `*Dirección:* ${d.direccion}`,
    esDelivery && !!d.referencia && `*Referencia:* ${d.referencia}`,
    esDelivery && d.punto && `*Ubicación:* https://www.google.com/maps?q=${d.punto.lat},${d.punto.lng}`,
    `*Nombre:* ${d.nombre}`,
    !!d.telefono && `*Celular:* ${d.telefono}`,
    comprobante && `*Comprobante:* ${comprobante}`,
    !!d.observaciones && `*Indicaciones:* ${d.observaciones}`,
    "",
    "¿Me confirman mi pedido, por favor?",
  ]
    .filter((l): l is string => typeof l === "string")
    .join("\n");
}

export const enlaceWhatsapp = (numero: string, mensaje: string) =>
  `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;

const esCelular = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/**
 * Prepara la salida a WhatsApp. Se llama en el mismo toque del botón: si se abriera la
 * pestaña recién al responder el servidor, el navegador la bloquearía como emergente. En el
 * celular no hace falta pestaña: el propio enlace abre la aplicación.
 */
export function prepararWhatsapp() {
  const celular = esCelular();
  const pestana = celular ? null : window.open("", "_blank");
  if (pestana) {
    pestana.opener = null;
    pestana.document.title = "WhatsApp";
    pestana.document.body.textContent = "Enviando tu pedido…";
  }
  return {
    abrir(enlace: string) {
      if (celular) window.location.href = enlace;
      else if (pestana && !pestana.closed) pestana.location.href = enlace;
      // Sin pestaña (bloqueada o cerrada) queda el botón de la pantalla de seguimiento.
    },
    cancelar() {
      pestana?.close();
    },
  };
}
