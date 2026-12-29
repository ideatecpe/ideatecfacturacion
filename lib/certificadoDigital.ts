// ─── Parse cert expiry from PEM base64 ───────────────────────────────────────
export function parseCertExpiry(pemBase64: string): { notBefore: Date | null; notAfter: Date | null } {
  try {
    const clean  = pemBase64.replace(/\s/g, "");
    const binary = atob(clean);
    const bytes  = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const pemText = new TextDecoder("utf-8").decode(bytes);

    const certMatch = pemText.match(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/);
    if (!certMatch) return { notBefore: null, notAfter: null };

    const derB64 = certMatch[1].replace(/\s/g, "");
    const derBin = atob(derB64);
    const der    = new Uint8Array(derBin.length);
    for (let i = 0; i < derBin.length; i++) der[i] = derBin.charCodeAt(i);

    const parseDerDate = (bytes: Uint8Array, offset: number): Date | null => {
      const tag = bytes[offset];
      const len = bytes[offset + 1];
      const str = String.fromCharCode(...bytes.slice(offset + 2, offset + 2 + len));
      if (tag === 0x17) {
        const yy   = parseInt(str.slice(0, 2));
        const year = yy >= 50 ? 1900 + yy : 2000 + yy;
        return new Date(`${year}-${str.slice(2,4)}-${str.slice(4,6)}T${str.slice(6,8)}:${str.slice(8,10)}:${str.slice(10,12)}Z`);
      } else if (tag === 0x18) {
        return new Date(`${str.slice(0,4)}-${str.slice(4,6)}-${str.slice(6,8)}T${str.slice(8,10)}:${str.slice(10,12)}:${str.slice(12,14)}Z`);
      }
      return null;
    };

    let i = 0;
    const dates: Date[] = [];
    while (i < der.length - 2 && dates.length < 2) {
      const tag = der[i];
      if (tag === 0x17 || tag === 0x18) {
        const d = parseDerDate(der, i);
        if (d) dates.push(d);
        i += 2 + der[i + 1];
      } else if (tag === 0x30 || tag === 0xa0 || tag === 0xa3) {
        const lenByte = der[i + 1];
        if (lenByte & 0x80) { const n = lenByte & 0x7f; i += 2 + n; }
        else                 { i += 2; }
      } else {
        const lenByte = der[i + 1];
        if (lenByte & 0x80) {
          const n = lenByte & 0x7f;
          let len = 0;
          for (let b = 0; b < n; b++) len = (len << 8) | der[i + 2 + b];
          i += 2 + n + len;
        } else {
          i += 2 + lenByte;
        }
      }
    }
    return { notBefore: dates[0] ?? null, notAfter: dates[1] ?? null };
  } catch {
    return { notBefore: null, notAfter: null };
  }
}

// ─── Regla de negocio: con el certificado vencido no se emite a SUNAT ────────
// La fecha de vencimiento se guarda en el dispositivo para que la regla también
// se cumpla sin conexión y sin esperar a la red cada vez que se abre la emisión.
const clave = (ruc: string) => `certificado_vence_${ruc}`;

export const MENSAJE_CERTIFICADO_VENCIDO =
  "No puedes realizar esta acción: tu certificado digital se encuentra vencido.";

/** Fecha guardada del vencimiento; null si no hay certificado o aún no se consultó. */
export function leerVencimiento(ruc: string | null | undefined): Date | null {
  if (!ruc || typeof window === "undefined") return null;
  try {
    const valor = localStorage.getItem(clave(ruc));
    const fecha = valor ? new Date(valor) : null;
    return fecha && !Number.isNaN(fecha.getTime()) ? fecha : null;
  } catch {
    return null;
  }
}

export function guardarVencimiento(ruc: string, vence: Date | null) {
  try {
    if (vence && !Number.isNaN(vence.getTime())) localStorage.setItem(clave(ruc), vence.toISOString());
    else localStorage.removeItem(clave(ruc));
  } catch {
    // Sin localStorage disponible: la regla se evalúa solo con lo que responda la red.
  }
}

export function estaVencido(vence: Date | null): boolean {
  return !!vence && vence.getTime() <= Date.now();
}
