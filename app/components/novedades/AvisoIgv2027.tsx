"use client";

// Robotcito que avisa, al entrar al sistema, que el IGV reducido (restaurantes y hoteles MYPE)
// pasó de 10.5% a 15% en 2027. Solo lo ven las empresas configuradas con 15%. Como las demás
// novedades, vive en el front: lo que vio cada usuario se guarda en su navegador.
import { useEffect, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useConfiguracion } from "@/hooks/useConfiguracion";

const SEGUNDOS_VISIBLE = 8;
/** Deja que termine la animación de entrada del sistema. */
const ESPERA_MS = 1500;
/** Quien no cierra sesión (dura 30 días) lo vuelve a ver pasadas estas horas. */
const HORAS_SIN_CERRAR_SESION = 4;
/** Último día en que sale (inclusive, YYYY-MM-DD). */
const HASTA = "2027-01-05";

const CLAVE_INICIO_SESION = "factufly:inicio-sesion";

/** La llama el login: el aviso sale una vez por cada inicio de sesión. */
export function marcarInicioSesion() {
  try { localStorage.setItem(CLAVE_INICIO_SESION, String(Date.now())); } catch { /* sin almacenamiento no hay aviso */ }
}

/** Momento (ms) guardado en el navegador; 0 si no hay. */
function leerMomento(clave: string): number {
  try { return Number(localStorage.getItem(clave)) || 0; } catch { return 0; }
}

function tocaMostrar(ultimaVez: number): boolean {
  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (hoy > HASTA) return false;
  return leerMomento(CLAVE_INICIO_SESION) > ultimaVez || d.getTime() - ultimaVez >= HORAS_SIN_CERRAR_SESION * 3_600_000;
}

export function AvisoIgv2027() {
  const { user } = useAuth();
  const { config } = useConfiguracion();
  const [estado, setEstado] = useState<"oculto" | "visible" | "saliendo">("oculto");

  const aplica = Number(config?.igv) === 15 && config?.usaSunat !== false;
  const clave = user?.ruc && user.id ? `factufly:aviso-igv-2027:${user.ruc}:${user.id}` : null;

  useEffect(() => {
    if (!aplica || !clave) return;
    const espera = setTimeout(() => {
      if (!tocaMostrar(leerMomento(clave))) return;
      try {
        localStorage.setItem(clave, String(Date.now()));
      } catch {
        return; // sin almacenamiento saldría en cada recarga
      }
      setEstado("visible");
    }, ESPERA_MS);
    return () => clearTimeout(espera);
  }, [aplica, clave]);

  useEffect(() => {
    if (estado !== "saliendo") return;
    const fin = setTimeout(() => setEstado("oculto"), 300);
    return () => clearTimeout(fin);
  }, [estado]);

  if (estado === "oculto" || !aplica) return null;

  return (
    <div
      role="status"
      className={`robot-aviso fixed top-22 right-4 z-90 w-92 max-w-[calc(100vw-2rem)] ${estado === "saliendo" ? "robot-sale" : ""}`}
    >
      <style>{ESTILOS}</style>
      <div className="robot-tarjeta relative overflow-hidden rounded-2xl text-white">
        <div className="robot-halo absolute -left-10 -bottom-12 h-44 w-44 rounded-full" />
        <div className="relative py-4 pl-31 pr-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sky-300">SUNAT · Año 2027</p>
          <p className="mt-1 text-[15px] font-bold leading-snug">Nuevo IGV reducido</p>
          <p className="mt-1.5 flex items-center gap-2 tabular-nums">
            <span className="text-sm font-medium text-white/50 line-through">10.5%</span>
            <ArrowRight size={14} className="text-white/50" />
            <span className="text-2xl font-extrabold leading-none text-amber-300">15%</span>
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-200">
            Para restaurantes y hoteles MYPE. Tu sistema ya está actualizado: no tienes que hacer nada.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEstado("saliendo")}
          aria-label="Cerrar aviso"
          className="absolute top-2 right-2 h-7 w-7 flex items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
        >
          <X size={14} />
        </button>
        {/* La barra es el reloj: al vaciarse se va el aviso, y se detiene con el mouse encima. */}
        <div className="absolute inset-x-0 bottom-0 h-0.75 bg-white/10">
          <div className="robot-reloj h-full origin-left bg-amber-300" onAnimationEnd={() => setEstado("saliendo")} />
        </div>
      </div>
      <Robot />
    </div>
  );
}

/** Asoma por encima de la tarjeta: cabeza con visor, cuerpo flotante y el comprobante en la mano. */
function Robot() {
  return (
    <svg viewBox="0 0 132 168" className="pointer-events-none absolute left-1 bottom-2 w-29" aria-hidden="true">
      <defs>
        <linearGradient id="rb-blanco" x1="0.2" y1="0" x2="0.75" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.55" stopColor="#EEF3FB" />
          <stop offset="1" stopColor="#B9C8E2" />
        </linearGradient>
        <linearGradient id="rb-lado" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7FB2FF" />
          <stop offset="1" stopColor="#2F5FC4" />
        </linearGradient>
        <linearGradient id="rb-visor" x1="0.1" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#1C3468" />
          <stop offset="0.5" stopColor="#0A1733" />
          <stop offset="1" stopColor="#050C1E" />
        </linearGradient>
        <linearGradient id="rb-ojo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C9F6FF" />
          <stop offset="1" stopColor="#3CC8FF" />
        </linearGradient>
        <radialGradient id="rb-brillo">
          <stop offset="0" stopColor="#56D4FF" stopOpacity="0.55" />
          <stop offset="1" stopColor="#56D4FF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="rb-impulso" cx="0.5" cy="0.15" r="0.85">
          <stop offset="0" stopColor="#BFF1FF" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#4BC4FF" stopOpacity="0.5" />
          <stop offset="1" stopColor="#4BC4FF" stopOpacity="0" />
        </radialGradient>
        <clipPath id="rb-visor-corte"><rect x="31" y="33" width="66" height="42" rx="19" /></clipPath>
        <clipPath id="rb-cuerpo-corte"><path d="M41 92Q64 84 87 92Q93 116 80 132Q64 144 48 132Q35 116 41 92Z" /></clipPath>
      </defs>

      <ellipse className="robot-sombra" cx="64" cy="162" rx="24" ry="3.5" fill="#020817" opacity="0.5" />

      <g className="robot-cuerpo">
        <ellipse className="robot-impulso" cx="64" cy="146" rx="13" ry="14" fill="url(#rb-impulso)" />

        {/* Cuerpo */}
        <path d="M41 92Q64 84 87 92Q93 116 80 132Q64 144 48 132Q35 116 41 92Z" fill="url(#rb-blanco)" />
        <g clipPath="url(#rb-cuerpo-corte)">
          <path d="M30 80H98V96Q64 104 30 96Z" fill="#6F86B3" opacity="0.35" />
          <path d="M36 122Q64 136 92 122V146H36Z" fill="url(#rb-lado)" />
          <path d="M36 121.5Q64 135.5 92 121.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1" />
          <path d="M84 92Q89 112 78 130" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2" />
        </g>
        <circle cx="64" cy="110" r="8.5" fill="#0A1733" />
        <circle cx="64" cy="110" r="8.5" fill="none" stroke="#9DB4DC" strokeWidth="1.2" />
        <circle className="robot-luz" cx="64" cy="110" r="4.6" fill="#FCD34D" />
        <circle cx="62.5" cy="108.4" r="1.3" fill="#FFFFFF" opacity="0.9" />

        {/* Mano con el comprobante */}
        <g className="robot-ticket">
          <path d="M92 76h27v44l-3.4-2.6-3.4 2.6-3.4-2.6-3.3 2.6-3.4-2.6-3.4 2.6-3.4-2.6-3.3 2.6Z" fill="#FFFFFF" />
          <path d="M92 76h27v7H92Z" fill="#2F5FC4" />
          <path d="M96 88h13M96 92.5h19" stroke="#B9C8E2" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="95.5" y="96.5" width="20" height="10.5" rx="2.5" fill="#FCD34D" />
          <text x="105.5" y="104.5" textAnchor="middle" fontSize="7.8" fontWeight="800" fill="#0B1F49">15%</text>
          <ellipse cx="93" cy="116" rx="6.5" ry="7" fill="url(#rb-blanco)" transform="rotate(-18 93 116)" />
          <path d="M95.5 111.5q3.5 1.5 3.2 5" fill="none" stroke="#9DB4DC" strokeWidth="1.1" strokeLinecap="round" />
        </g>

        {/* Mano que saluda */}
        <g className="robot-saluda">
          <path d="M14.5 92Q11 82 17 78Q24 75 27.5 83Q31 93 26 98Q18 101 14.5 92Z" fill="url(#rb-blanco)" />
          <path d="M18.5 79.5l1.7 6.5M22.8 79l1.3 6.3" stroke="#9DB4DC" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M16.5 95.5Q21 99.5 26.5 96.5" fill="none" stroke="#2F5FC4" strokeWidth="2.2" strokeLinecap="round" />
        </g>

        {/* Cabeza */}
        <g className="robot-cabeza">
          <path d="M64 22V14" stroke="#9DB4DC" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="64" cy="11" r="7" fill="url(#rb-brillo)" className="robot-luz" />
          <circle cx="64" cy="11" r="3.4" fill="#8BE4FF" />
          <rect x="15" y="43" width="11" height="23" rx="5.5" fill="url(#rb-lado)" />
          <rect x="102" y="43" width="11" height="23" rx="5.5" fill="url(#rb-lado)" />
          <path d="M18.5 48v8M105.5 48v8" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="21" y="20" width="86" height="66" rx="31" fill="url(#rb-blanco)" />
          <path d="M34 31Q46 22.5 64 22.5" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="29" y="31" width="70" height="46" rx="21" fill="#A9BBDA" />
          <rect x="31" y="33" width="66" height="42" rx="19" fill="url(#rb-visor)" />
          <g clipPath="url(#rb-visor-corte)">
            <circle cx="49" cy="53" r="15" fill="url(#rb-brillo)" />
            <circle cx="79" cy="53" r="15" fill="url(#rb-brillo)" />
            <path d="M70 28 88 28 62 80 44 80Z" fill="#FFFFFF" opacity="0.05" />
            <path d="M38 47Q40 38 51 36.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g className="robot-ojos">
            <rect x="44.5" y="45.5" width="9" height="14" rx="4.5" fill="url(#rb-ojo)" />
            <rect x="74.5" y="45.5" width="9" height="14" rx="4.5" fill="url(#rb-ojo)" />
            <circle cx="50.8" cy="49" r="1.5" fill="#FFFFFF" />
            <circle cx="80.8" cy="49" r="1.5" fill="#FFFFFF" />
          </g>
          <path d="M58.5 62.5Q64 67 69.5 62.5" fill="none" stroke="#7FE0FF" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

const ESTILOS = `
.robot-aviso{animation:robot-entra .55s cubic-bezier(.22,1,.36,1) both}
.robot-aviso.robot-sale{animation:robot-sale .3s ease-in both}
.robot-tarjeta{background:linear-gradient(125deg,#16336F 0%,#0B1F49 48%,#07142F 100%);box-shadow:0 0 0 1px rgba(125,170,255,.22),0 18px 40px -10px rgba(7,20,47,.55),0 6px 14px rgba(7,20,47,.25)}
.robot-halo{background:radial-gradient(circle,rgba(86,160,255,.45),rgba(86,160,255,0) 68%)}
.robot-reloj{animation:robot-reloj ${SEGUNDOS_VISIBLE}s linear .5s both}
.robot-aviso:hover .robot-reloj,.robot-aviso:focus-within .robot-reloj{animation-play-state:paused}
.robot-cuerpo{animation:robot-flota 3s ease-in-out infinite}
.robot-sombra{animation:robot-sombra 3s ease-in-out infinite;transform-origin:64px 162px}
.robot-impulso{animation:robot-impulso .7s ease-in-out infinite alternate;transform-origin:64px 134px}
.robot-cabeza{animation:robot-cabeza 3.6s ease-in-out infinite;transform-origin:64px 86px}
.robot-saluda{animation:robot-saluda .45s ease-in-out .6s 8 alternate;transform-origin:24px 104px}
.robot-ticket{animation:robot-ticket 3s ease-in-out infinite;transform-origin:94px 112px}
.robot-ojos{animation:robot-ojos 3.4s ease-in-out infinite;transform-origin:64px 52.5px}
.robot-luz{animation:robot-luz 1.1s ease-in-out infinite alternate}
@keyframes robot-entra{from{opacity:0;transform:translateX(48px)}to{opacity:1;transform:none}}
@keyframes robot-sale{from{opacity:1;transform:none}to{opacity:0;transform:translateX(48px)}}
@keyframes robot-reloj{from{transform:scaleX(1)}to{transform:scaleX(0)}}
@keyframes robot-flota{0%,100%{transform:none}50%{transform:translateY(-4px)}}
@keyframes robot-sombra{0%,100%{transform:none}50%{transform:scaleX(.8)}}
@keyframes robot-impulso{from{transform:scaleY(.8)}to{transform:scaleY(1.05)}}
@keyframes robot-cabeza{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2.5deg)}}
@keyframes robot-saluda{from{transform:rotate(-12deg)}to{transform:rotate(16deg)}}
@keyframes robot-ticket{0%,100%{transform:rotate(5deg)}50%{transform:rotate(9deg)}}
@keyframes robot-ojos{0%,92%,100%{transform:none}96%{transform:scaleY(.08)}}
@keyframes robot-luz{from{opacity:.55}to{opacity:1}}
@media (prefers-reduced-motion:reduce){
.robot-aviso,.robot-cuerpo,.robot-sombra,.robot-impulso,.robot-cabeza,.robot-saluda,.robot-ticket,.robot-ojos,.robot-luz{animation:none}
}`;
