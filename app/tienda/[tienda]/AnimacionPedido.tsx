"use client";

import { memo, useEffect, useRef, type ReactNode } from "react";

/**
 * Animación del encabezado: un dedo agrega productos en el celular, cada uno vuela hasta la
 * canasta del mostrador y al final se confirma el pedido. Es SVG (sin librerías ni
 * imágenes) y usa los colores de la tienda (--t-pri, --t-sec).
 *
 * Todo comparte un solo ciclo de CICLO segundos: los tiempos de abajo son segundos dentro
 * de ese ciclo. No lleva fondo: se apoya sobre el color de encabezado de cada tienda, sea cual
 * sea, por eso el puesto tiene su propia pared clara. Lo mueve un único requestAnimationFrame y no @keyframes: con más de cien
 * animaciones CSS dentro de un SVG, Chrome crea una capa por cada una y baja a 30 fps.
 */
const CICLO = 10;
/** Del toque en "+" a que el producto despega, y lo que tarda en llegar a la canasta. */
const DESPEGUE = 0.12;
const VUELO = 1.3;
const CONFIRMA = 7.7;
const REINICIO = 9.3;

const PRI = "var(--t-pri,#0B1F49)";
const SEC = "var(--t-sec,#FBBF24)";
const SEC_OSCURO = `color-mix(in srgb, ${SEC} 72%, #3b1d00)`;
const SEC_CLARO = `color-mix(in srgb, ${SEC} 72%, #ffffff)`;
const TINTA = "#0F1F47";

// ── Geometría (viewBox 480 × 276) ──
const ANCHO = 480;
const ALTO = 276;
const GIRO_CEL = 2;
const EJE_CEL = { x: 92, y: 150 };
const BOLSA = { x: 356, y: 207 };
const TARJETAS_Y = [56, 106, 156];
const ALTURA_MAX = 46;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Punto del celular (que está inclinado) en coordenadas de la escena. */
function enEscena(x: number, y: number) {
  const a = (GIRO_CEL * Math.PI) / 180;
  const dx = x - EJE_CEL.x;
  const dy = y - EJE_CEL.y;
  return {
    x: r2(EJE_CEL.x + dx * Math.cos(a) - dy * Math.sin(a)),
    y: r2(EJE_CEL.y + dx * Math.sin(a) + dy * Math.cos(a)),
  };
}

const PRODUCTOS = [
  { nombre: "Agua 650 ml", precio: "2.50", total: "2.50", toque: 0.6, destinoX: -17, giro: -13, Dibujo: BotellaAgua },
  { nombre: "Jugo cítrico", precio: "1.20", total: "3.70", toque: 3, destinoX: 16, giro: 12, Dibujo: BotellaJugo },
  { nombre: "Café molido", precio: "29.90", total: "33.60", toque: 5.4, destinoX: 0, giro: -3, Dibujo: BolsaCafe },
].map((p, i) => {
  const inicio = enEscena(65, TARJETAS_Y[i] + 22);
  const fin = { x: BOLSA.x + p.destinoX, y: BOLSA.y - 44 };
  // Parábola real: con la misma gravedad, el tiempo de subida y bajada va con la raíz de la altura.
  const sube = inicio.y - ALTURA_MAX;
  const baja = fin.y - ALTURA_MAX;
  const fraccion = Math.sqrt(sube) / (Math.sqrt(sube) + Math.sqrt(baja));
  const sale = p.toque + DESPEGUE;
  const puntos = Array.from({ length: 13 }, (_, k) => {
    const t = (k + 1) / 14;
    const y =
      t < fraccion
        ? ALTURA_MAX + sube * (1 - t / fraccion) ** 2
        : ALTURA_MAX + baja * ((t - fraccion) / (1 - fraccion)) ** 2;
    return { x: r2(inicio.x + (fin.x - inicio.x) * t), y: r2(y), cuando: r2(sale + VUELO * t) };
  });
  return { ...p, inicio, fin, sale, cima: sale + VUELO * fraccion, llega: sale + VUELO, puntos };
});

const LLEGADAS = PRODUCTOS.map((p) => p.llega);

// ── Pistas de animación ──
/** [segundo, declaraciones, curva hacia el siguiente cuadro] */
type Cuadro = [number, string, Curva?];
type Curva = readonly [number, number, number, number];

const SUBE: Curva = [0.333, 0.667, 0.667, 1]; // ease-out cuadrática exacta
const BAJA: Curva = [0.333, 0, 0.667, 0.333]; // ease-in cuadrática exacta
const SUAVE: Curva = [0.45, 0, 0.2, 1];
const REBOTE: Curva = [0.34, 1.56, 0.64, 1];
const ENTRA: Curva = [0.42, 0, 1, 1];
const SALE: Curva = [0, 0, 0.58, 1];
const VAIVEN: Curva = [0.42, 0, 0.58, 1];

/** Igual que cubic-bezier() de CSS. */
function curvar([x1, y1, x2, y2]: Curva, x: number) {
  const eje = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  let min = 0;
  let max = 1;
  let t = x;
  for (let i = 0; i < 14; i++) {
    if (eje(x1, x2, t) < x) min = t;
    else max = t;
    t = (min + max) / 2;
  }
  return eje(y1, y2, t);
}

interface Pista {
  clase: string;
  ciclo: number;
  /** Por propiedad: el texto sin números y los números de cada cuadro. */
  propiedades: { nombre: string; textos: string[]; valores: number[][] }[];
  tiempos: number[];
  curvas: (Curva | undefined)[];
}

const NUMERO = /-?\d*\.?\d+/g;
const pistas: Pista[] = [];
const iniciales: string[] = [];
const quietos: string[] = [];

/**
 * Crea la clase .ta-<nombre>; `quieto` es cómo se ve con "reducir movimiento". Todos los
 * cuadros de una pista llevan las mismas funciones: solo cambian los números.
 */
function animar(nombre: string, cuadros: Cuadro[], quieto: string, ciclo = CICLO) {
  const declaraciones = cuadros.map(([, css]) => css.split(";").map((d) => d.split(":")));
  pistas.push({
    clase: `ta-${nombre}`,
    ciclo,
    tiempos: cuadros.map(([t]) => t),
    curvas: cuadros.map(([, , curva]) => curva),
    propiedades: declaraciones[0].map(([prop, valor], k) => ({
      nombre: prop,
      textos: valor.split(NUMERO),
      valores: declaraciones.map((d) => (d[k][1].match(NUMERO) ?? []).map(Number)),
    })),
  });
  iniciales.push(`.ta-${nombre}{${cuadros[0][1]}}`);
  quietos.push(`.ta-${nombre}{${quieto}}`);
}

/** Pone en marcha todas las pistas sobre la escena; devuelve cómo avanzar y detenerse. */
function crearMotor(raiz: HTMLElement) {
  const piezas = pistas.flatMap((pista) =>
    Array.from(raiz.querySelectorAll<HTMLElement | SVGElement>(`.${pista.clase}`), (el) => ({
      el,
      pista,
      desfase: Number(el.dataset.desfase ?? 0),
      puesto: pista.propiedades.map(() => ""),
    })),
  );

  const pintar = (segundos: number) => {
    for (const { el, pista, desfase, puesto } of piezas) {
      const { tiempos, curvas, propiedades, ciclo } = pista;
      const t = (((segundos + desfase) % ciclo) + ciclo) % ciclo;
      let i = 0;
      while (i < tiempos.length - 2 && t >= tiempos[i + 1]) i++;
      const lineal = Math.min(1, Math.max(0, (t - tiempos[i]) / (tiempos[i + 1] - tiempos[i])));
      const curva = curvas[i];
      const avance = curva ? curvar(curva, lineal) : lineal;
      propiedades.forEach(({ nombre, textos, valores }, k) => {
        const a = valores[i];
        const b = valores[i + 1];
        let css = textos[0];
        for (let n = 0; n < a.length; n++) {
          css += Math.round((a[n] + (b[n] - a[n]) * avance) * 1000) / 1000 + textos[n + 1];
        }
        // Lo que está quieto no se toca: así solo se redibuja lo que se mueve.
        if (css === puesto[k]) return;
        puesto[k] = css;
        el.style.setProperty(nombre, css);
        if (nombre === "opacity") el.style.visibility = Number(css) <= 0 ? "hidden" : "visible";
      });
    }
  };

  let cuadro = 0;
  let anterior = 0;
  let reloj = 0;
  const paso = (ahora: number) => {
    // Si la pestaña estuvo dormida, sigue donde quedó en vez de saltar.
    if (anterior) reloj += Math.min(ahora - anterior, 100) / 1000;
    anterior = ahora;
    pintar(reloj);
    cuadro = requestAnimationFrame(paso);
  };

  return {
    seguir() {
      if (!cuadro) cuadro = requestAnimationFrame(paso);
    },
    parar() {
      cancelAnimationFrame(cuadro);
      cuadro = 0;
      anterior = 0;
    },
  };
}

/** Visible solo entre `desde` y `hasta`, con un fundido muy corto. */
function mostrar(nombre: string, desde: number, hasta: number, quieto: boolean) {
  const cuadros: Cuadro[] = [];
  if (desde > 0) cuadros.push([0, "opacity:0"], [desde, "opacity:0"], [desde + 0.08, "opacity:1"]);
  else cuadros.push([0, "opacity:1"]);
  cuadros.push([hasta, "opacity:1"], [hasta + 0.08, "opacity:0"]);
  // Lo que se ve desde el inicio del ciclo reaparece recién en el reinicio.
  if (desde > 0) cuadros.push([CICLO, "opacity:0"]);
  else cuadros.push([REINICIO, "opacity:0"], [REINICIO + 0.08, "opacity:1"], [CICLO, "opacity:1"]);
  animar(nombre, cuadros, `opacity:${quieto ? 1 : 0}`);
}

PRODUCTOS.forEach((p, i) => {
  const { toque, sale, cima, llega, inicio, fin, giro } = p;
  // El vuelo se reparte en capas (x, y, giro/escala): cada una lleva su propia curva.
  animar(
    `vx${i}`,
    [
      [0, `transform:translateX(${inicio.x}px)`],
      [sale, `transform:translateX(${inicio.x}px)`],
      [llega, `transform:translateX(${fin.x}px)`],
      [REINICIO + 0.5, `transform:translateX(${fin.x}px)`],
      [REINICIO + 0.51, `transform:translateX(${inicio.x}px)`],
      [CICLO, `transform:translateX(${inicio.x}px)`],
    ],
    `transform:translateX(${fin.x}px)`,
  );
  animar(
    `vy${i}`,
    [
      [0, `transform:translateY(${inicio.y}px);opacity:0`],
      [toque - 0.02, `transform:translateY(${inicio.y}px);opacity:0`],
      [toque, `transform:translateY(${inicio.y}px);opacity:1`],
      [sale, `transform:translateY(${inicio.y}px);opacity:1`, SUBE],
      [cima, `transform:translateY(${ALTURA_MAX}px);opacity:1`, BAJA],
      [llega, `transform:translateY(${fin.y}px);opacity:1`, SALE],
      [llega + 0.2, `transform:translateY(${fin.y - 17}px);opacity:1`, VAIVEN],
      [llega + 0.42, `transform:translateY(${fin.y - 10}px);opacity:1`],
      // Saltan junto con la canasta al confirmar.
      [CONFIRMA + 0.15, `transform:translateY(${fin.y - 10}px);opacity:1`, SALE],
      [CONFIRMA + 0.28, `transform:translateY(${fin.y - 5}px);opacity:1`, SUBE],
      [CONFIRMA + 0.54, `transform:translateY(${fin.y - 28}px);opacity:1`, BAJA],
      [CONFIRMA + 0.8, `transform:translateY(${fin.y - 6}px);opacity:1`, SALE],
      [CONFIRMA + 1.02, `transform:translateY(${fin.y - 10}px);opacity:1`],
      [REINICIO, `transform:translateY(${fin.y - 10}px);opacity:1`, SUAVE],
      // Se hunde del todo detrás del frente de la canasta y ahí desaparece.
      [REINICIO + 0.45, `transform:translateY(${fin.y + 18}px);opacity:1`],
      [REINICIO + 0.46, `transform:translateY(${fin.y + 18}px);opacity:0`],
      [CICLO, `transform:translateY(${inicio.y}px);opacity:0`],
    ],
    `transform:translateY(${fin.y - 10}px)`,
  );
  animar(
    `vg${i}`,
    [
      [0, "transform:rotate(0deg) scale(1)"],
      [toque, "transform:rotate(0deg) scale(1)", SALE],
      [sale, "transform:rotate(-10deg) scale(1.12)", VAIVEN],
      [cima, "transform:rotate(10deg) scale(1.3)", VAIVEN],
      [llega, `transform:rotate(${giro * 1.8}deg) scale(.95)`, SALE],
      [llega + 0.42, `transform:rotate(${giro}deg) scale(1)`],
      [REINICIO + 0.46, `transform:rotate(${giro}deg) scale(.9)`],
      [CICLO, "transform:rotate(0deg) scale(1)"],
    ],
    `transform:rotate(${giro}deg)`,
  );

  // En el celular: la tarjeta responde, el producto se repone y el "+" pasa a visto.
  animar(
    `tarjeta${i}`,
    [
      [0, "transform:scale(1)"],
      [toque - 0.08, "transform:scale(1)", SALE],
      [toque + 0.05, "transform:scale(.965)", REBOTE],
      [toque + 0.45, "transform:scale(1)"],
      [CICLO, "transform:scale(1)"],
    ],
    "transform:none",
  );
  animar(
    `repone${i}`,
    [
      [0, "transform:scale(1)"],
      [toque, "transform:scale(1)"],
      [toque + 0.01, "transform:scale(0)"],
      [toque + 0.55, "transform:scale(0)", REBOTE],
      [toque + 1, "transform:scale(1)"],
      [CICLO, "transform:scale(1)"],
    ],
    "transform:none",
  );
  animar(
    `mas${i}`,
    [
      [0, "transform:rotate(0deg) scale(1);opacity:1"],
      [toque, "transform:rotate(0deg) scale(1);opacity:1", ENTRA],
      [toque + 0.18, "transform:rotate(90deg) scale(.2);opacity:0"],
      [toque + 1.7, "transform:rotate(-90deg) scale(.2);opacity:0", SALE],
      [toque + 1.95, "transform:rotate(0deg) scale(1);opacity:1"],
      [CICLO, "transform:rotate(0deg) scale(1);opacity:1"],
    ],
    "opacity:1",
  );
  animar(
    `visto${i}`,
    [
      [0, "transform:scale(0);opacity:0"],
      [toque + 0.08, "transform:scale(0);opacity:0", REBOTE],
      [toque + 0.4, "transform:scale(1);opacity:1"],
      [toque + 1.6, "transform:scale(1);opacity:1", ENTRA],
      [toque + 1.8, "transform:scale(0);opacity:0"],
      [CICLO, "transform:scale(0);opacity:0"],
    ],
    "opacity:0",
  );
  animar(
    `onda${i}`,
    [
      [0, "transform:scale(.6);opacity:0"],
      [toque, "transform:scale(.6);opacity:0"],
      [toque + 0.02, "transform:scale(.6);opacity:.75", SALE],
      [toque + 0.6, "transform:scale(2.3);opacity:0"],
      [CICLO, "transform:scale(.6);opacity:0"],
    ],
    "opacity:0",
  );

  // Al caer: el importe sube desde la canasta.
  animar(
    `importe${i}`,
    [
      [0, "transform:translateY(12px) scale(.6);opacity:0"],
      [llega, "transform:translateY(12px) scale(.6);opacity:0", REBOTE],
      [llega + 0.32, "transform:translateY(0px) scale(1);opacity:1"],
      [llega + 0.85, "transform:translateY(-4px) scale(1);opacity:1", ENTRA],
      [llega + 1.2, "transform:translateY(-15px) scale(.95);opacity:0"],
      [CICLO, "transform:translateY(12px) scale(.6);opacity:0"],
    ],
    "opacity:0",
  );

  const hasta = LLEGADAS[i + 1] ?? REINICIO + 0.4;
  mostrar(`numero${i}`, llega, hasta, i === 2);
  mostrar(`total${i}`, llega, LLEGADAS[i + 1] ?? CONFIRMA, i === 2);
});

mostrar("vacio", 0, LLEGADAS[0], false);

// La canasta se aplasta con cada producto y salta al confirmar.
animar(
  "canasta",
  [
    [0, "transform:translateY(0px) scale(1,1)"],
    ...LLEGADAS.flatMap((t): Cuadro[] => [
      [t - 0.04, "transform:translateY(0px) scale(1,1)", SALE],
      [t + 0.1, "transform:translateY(0px) scale(1.09,.88)", VAIVEN],
      [t + 0.27, "transform:translateY(0px) scale(.95,1.06)", VAIVEN],
      [t + 0.42, "transform:translateY(0px) scale(1.02,.98)", VAIVEN],
      [t + 0.56, "transform:translateY(0px) scale(1,1)"],
    ]),
    [CONFIRMA + 0.15, "transform:translateY(0px) scale(1,1)", SALE],
    [CONFIRMA + 0.28, "transform:translateY(0px) scale(1.08,.9)", SUBE],
    [CONFIRMA + 0.52, "transform:translateY(-13px) scale(.97,1.05)", BAJA],
    [CONFIRMA + 0.76, "transform:translateY(0px) scale(1.07,.92)", SALE],
    [CONFIRMA + 0.98, "transform:translateY(0px) scale(1,1)"],
    [CICLO, "transform:translateY(0px) scale(1,1)"],
  ],
  "transform:none",
);
animar(
  "sombra",
  [
    [0, "transform:scale(1);opacity:.35"],
    [CONFIRMA + 0.28, "transform:scale(1.06);opacity:.4", SUBE],
    [CONFIRMA + 0.52, "transform:scale(.8);opacity:.2", BAJA],
    [CONFIRMA + 0.76, "transform:scale(1.06);opacity:.4"],
    [CICLO, "transform:scale(1);opacity:.35"],
  ],
  "opacity:.35",
);
animar(
  "globo",
  [
    [0, "transform:scale(0)"],
    [LLEGADAS[0], "transform:scale(0)", REBOTE],
    [LLEGADAS[0] + 0.35, "transform:scale(1)"],
    ...LLEGADAS.slice(1).flatMap((t): Cuadro[] => [
      [t, "transform:scale(1)", SALE],
      [t + 0.13, "transform:scale(1.38)", REBOTE],
      [t + 0.5, "transform:scale(1)"],
    ]),
    [REINICIO, "transform:scale(1)", ENTRA],
    [REINICIO + 0.3, "transform:scale(0)"],
    [CICLO, "transform:scale(0)"],
  ],
  "transform:none",
);
animar(
  "chispa",
  [
    [0, "transform:translateY(-6px) scaleY(0);opacity:0"],
    ...[...LLEGADAS, CONFIRMA + 0.3].flatMap((t): Cuadro[] => [
      [t, "transform:translateY(-6px) scaleY(0);opacity:0"],
      [t + 0.03, "transform:translateY(-8px) scaleY(.4);opacity:1", SALE],
      [t + 0.25, "transform:translateY(-19px) scaleY(1);opacity:1", SALE],
      [t + 0.5, "transform:translateY(-27px) scaleY(0);opacity:0"],
    ]),
    [CICLO, "transform:translateY(-6px) scaleY(0);opacity:0"],
  ],
  "opacity:0",
);

// Botón de pedir y contador del encabezado del celular.
animar(
  "pedir",
  [
    [0, "transform:scale(1)"],
    [CONFIRMA - 0.08, "transform:scale(1)", SALE],
    [CONFIRMA + 0.06, "transform:scale(.93)", REBOTE],
    [CONFIRMA + 0.45, "transform:scale(1)"],
    [CICLO, "transform:scale(1)"],
  ],
  "transform:none",
);
mostrar("listo", CONFIRMA + 0.05, REINICIO + 0.4, false);
animar(
  "firma",
  [
    [0, "stroke-dashoffset:1"],
    [CONFIRMA + 0.12, "stroke-dashoffset:1", SALE],
    [CONFIRMA + 0.5, "stroke-dashoffset:0"],
    [REINICIO + 0.5, "stroke-dashoffset:0"],
    [REINICIO + 0.52, "stroke-dashoffset:1"],
    [CICLO, "stroke-dashoffset:1"],
  ],
  "stroke-dashoffset:0",
);

// El dedo: viaja de botón en botón y se hunde un poco en cada toque.
const PUNTOS_DEDO = [
  ...PRODUCTOS.map((p, i) => ({ t: p.toque, x: 125, y: TARJETAS_Y[i] + 28 })),
  { t: CONFIRMA, x: 108, y: 228 },
];
const DEDO_FUERA = { x: 142, y: 252 };
// El dedo es una capa HTML aparte: se mueve en % de la escena, que no depende de su tamaño.
// Horizontal y vertical llevan curvas distintas: así se desplaza en arco, como una mano.
(["x", "y"] as const).forEach((eje) => {
  const total = eje === "x" ? ANCHO : ALTO;
  const css = (p: { x: number; y: number }, visible: number) =>
    `transform:translate${eje.toUpperCase()}(${((enEscena(p.x, p.y)[eje] / total) * 100).toFixed(3)}%);opacity:${visible}`;
  const viaje: Curva = eje === "x" ? SUAVE : [0.7, 0, 0.3, 1];
  animar(
    `dedo${eje}`,
    [
      [0, css(DEDO_FUERA, 0), viaje],
      ...PUNTOS_DEDO.flatMap((p): Cuadro[] => [
        [p.t - 0.1, css(p, 1)],
        [p.t + 0.3, css(p, 1), VAIVEN],
        [p.t + 0.8, css({ x: p.x + 3, y: p.y + 5 }, 1), viaje],
      ]),
      [CONFIRMA + 1.5, css(DEDO_FUERA, 0)],
      [CICLO, css(DEDO_FUERA, 0)],
    ],
    "opacity:0",
  );
});
animar(
  "pulsa",
  [
    [0, "transform:scale(1)"],
    ...PUNTOS_DEDO.flatMap(({ t }): Cuadro[] => [
      [t - 0.12, "transform:scale(1)", ENTRA],
      [t, "transform:scale(.84)", REBOTE],
      [t + 0.32, "transform:scale(1)"],
    ]),
    [CICLO, "transform:scale(1)"],
  ],
  "transform:none",
);

const COLORES_CONFETI = [SEC, "#F97316", "#38BDF8", "#34D399", "#FFFFFF", "#F472B6"];
const CONFETI = Array.from({ length: 18 }, (_, i) => ({
  x: Math.round(-78 + (156 / 17) * i),
  y: -30 - ((i * 37) % 46),
  color: COLORES_CONFETI[i % COLORES_CONFETI.length],
  redondo: i % 3 === 0,
}));

CONFETI.forEach(({ x, y }, i) =>
  animar(
    `confeti${i}`,
    [
      [0, "transform:translate(0px,0px) rotate(0deg) scale(0);opacity:0"],
      [CONFIRMA + 0.3, "transform:translate(0px,0px) rotate(0deg) scale(0);opacity:0"],
      [CONFIRMA + 0.32, "transform:translate(0px,0px) rotate(0deg) scale(1);opacity:1", SUBE],
      [CONFIRMA + 0.85, `transform:translate(${x}px,${y}px) rotate(200deg) scale(1);opacity:1`, BAJA],
      [CONFIRMA + 1.75, `transform:translate(${r2(x * 1.35)}px,${y + 62}px) rotate(520deg) scale(.8);opacity:0`],
      [CICLO, "transform:translate(0px,0px) rotate(0deg) scale(0);opacity:0"],
    ],
    "opacity:0",
  ),
);

PRODUCTOS.forEach((p, i) =>
  p.puntos.forEach(({ cuando }, k) =>
    animar(
      `punto${i}-${k}`,
      [
        [0, "transform:scale(.3);opacity:0"],
        [cuando, "transform:scale(.3);opacity:0"],
        [cuando + 0.12, "transform:scale(1.25);opacity:.95"],
        [cuando + 0.4, "transform:scale(1);opacity:.7"],
        [cuando + 1.3, "transform:scale(.5);opacity:0"],
        [CICLO, "transform:scale(.3);opacity:0"],
      ],
      "opacity:0",
    ),
  ),
);

/** Movimiento de ambiente: va y vuelve entre dos estados, aparte del ciclo principal. */
function mecer(nombre: string, segundos: number, desde: string, hasta: string, quieto: string) {
  animar(nombre, [[0, desde, VAIVEN], [segundos, hasta, VAIVEN], [segundos * 2, desde]], quieto, segundos * 2);
}
mecer("toldo", 1.9, "transform:scaleY(1)", "transform:scaleY(1.09)", "transform:none");
mecer("letrero", 2.2, "transform:rotate(-5deg)", "transform:rotate(5deg)", "transform:none");
mecer("foquito", 0.9, "opacity:.35", "opacity:1", "opacity:1");
mecer("planta", 2.8, "transform:rotate(-3deg)", "transform:rotate(4deg)", "transform:none");
mecer("celular", 2.5, "transform:translateY(1.6px)", "transform:translateY(-1.6px)", "transform:none");
mecer("piso", 2.5, "transform:scaleX(1.04);opacity:.38", "transform:scaleX(.92);opacity:.26", "opacity:.32");

// Al confirmar: la caja imprime el ticket y el celular despliega un aviso desde la cámara.
animar(
  "ticket",
  [
    [0, "transform:translateY(0px)"],
    [CONFIRMA + 0.35, "transform:translateY(0px)", SALE],
    [CONFIRMA + 0.6, "transform:translateY(-9px)"],
    [CONFIRMA + 0.7, "transform:translateY(-9px)", SALE],
    [CONFIRMA + 0.95, "transform:translateY(-17px)"],
    [CONFIRMA + 1.05, "transform:translateY(-17px)", SALE],
    [CONFIRMA + 1.3, "transform:translateY(-25px)"],
    [REINICIO + 0.2, "transform:translateY(-25px)", SUAVE],
    [CICLO, "transform:translateY(0px)"],
  ],
  "transform:translateY(-17px)",
);
animar(
  "aviso",
  [
    [0, "transform:scale(.27,.3);opacity:0"],
    [CONFIRMA + 0.4, "transform:scale(.27,.3);opacity:0"],
    [CONFIRMA + 0.44, "transform:scale(.27,.3);opacity:1", REBOTE],
    [CONFIRMA + 0.9, "transform:scale(1,1);opacity:1"],
    [REINICIO + 0.05, "transform:scale(1,1);opacity:1", SUAVE],
    [REINICIO + 0.4, "transform:scale(.27,.3);opacity:1"],
    [REINICIO + 0.45, "transform:scale(.27,.3);opacity:0"],
    [CICLO, "transform:scale(.27,.3);opacity:0"],
  ],
  "opacity:0",
);
animar(
  "brillo",
  [[0, "transform:translateX(-90px)"], [2.75, "transform:translateX(-90px)", VAIVEN], [4.25, "transform:translateX(190px)"], [5, "transform:translateX(190px)"]],
  "transform:translateX(-90px)",
  5,
);

const CSS = `${iniciales.join("")}@media (prefers-reduced-motion:reduce){${quietos.join("")}}`;

/** Una lámina de la escena con su propia capa: lo que se mueve en una no repinta las demás. */
function Lamina({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      className={`${className} absolute inset-0 w-full h-full overflow-visible will-change-transform`}
    >
      {children}
    </svg>
  );
}

function AnimacionPedido({ titulo }: { titulo: string }) {
  const ref = useRef<HTMLDivElement>(null);

  // Fuera de pantalla (o en celular, donde no se muestra) no gasta nada.
  useEffect(() => {
    const escena = ref.current;
    if (!escena || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const motor = crearMotor(escena);
    const io = new IntersectionObserver((entradas) => {
      if (entradas[entradas.length - 1].isIntersecting) motor.seguir();
      else motor.parar();
    });
    io.observe(escena);
    return () => {
      io.disconnect();
      motor.parar();
    };
  }, []);

  return (
    <div ref={ref} role="img" aria-label={titulo} className="absolute inset-0 select-none pointer-events-none">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      <Lamina>
        <Definiciones />
        <PuestoFijo />
      </Lamina>
      <Lamina>
        <PuestoVivo />
      </Lamina>
      <Lamina className="ta-celular">
        <Celular />
      </Lamina>

      <Lamina>
      {/* Estela de puntos de cada vuelo */}
      {PRODUCTOS.map((p, i) => (
        <g key={i} fill={SEC_CLARO}>
          {p.puntos.map((d, k) => (
            <g key={d.cuando} transform={`translate(${d.x} ${d.y})`}>
              <circle r="1.4" className={`ta-punto${i}-${k}`} />
            </g>
          ))}
        </g>
      ))}

      {/* Canasta: fondo → productos → frente, para que caigan "dentro" */}
      <g transform={`translate(${BOLSA.x} ${BOLSA.y})`}>
        <ellipse className="ta-sombra" cy="0.5" rx="39" ry="4" fill="#020617" />
        <g className="ta-canasta">
          <path d="M-32 -63 L32 -63 L35 -52 L-35 -52 Z" fill={SEC_OSCURO} />
          <path d="M-28 -60 L28 -60 L30 -52 L-30 -52 Z" fill="#000" opacity=".28" />
        </g>
      </g>

      {/* Cada producto con dos copias tenues que lo siguen: dan sensación de velocidad */}
      {PRODUCTOS.flatMap(({ Dibujo }, i) =>
        [
          { atraso: -0.09, opacidad: 0.14 },
          { atraso: -0.045, opacidad: 0.28 },
          { atraso: 0, opacidad: 1 },
        ].map(({ atraso, opacidad }) => (
          <g key={`${i}${atraso}`} opacity={opacidad}>
            <g className={`ta-vx${i}`} data-desfase={atraso}>
              <g className={`ta-vy${i}`} data-desfase={atraso}>
                <g className={`ta-vg${i}`} data-desfase={atraso}>
                  <Dibujo />
                </g>
              </g>
            </g>
          </g>
        )),
      )}

      <g transform={`translate(${BOLSA.x} ${BOLSA.y})`}>
        <g className="ta-canasta">
          <path d="M-35 -53 H35 L31 -4 Q30.6 0 26.5 0 H-26.5 Q-30.6 0 -31 -4 Z" fill="url(#ta-bolsa)" />
          <path d="M23 -53 H35 L31 -4 Q30.6 0 26.5 0 H19 Z" fill="#000" opacity=".09" />
          <path d="M-35 -53 H35 L34.5 -47 H-34.5 Z" fill="#000" opacity=".13" />
          <path d="M-30 -44 L-27.5 -8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".35" />
          <circle cx="-14" cy="-35" r="2.6" fill={TINTA} />
          <circle cx="14" cy="-35" r="2.6" fill={TINTA} />
          <path d="M-14 -35 C-14 -11 14 -11 14 -35" fill="none" stroke={TINTA} strokeWidth="3.4" strokeLinecap="round" />
        </g>

        {/* Chispas al caer cada producto */}
        <g transform="translate(0 -56)">
          {[-78, -52, -26, 26, 52, 78].map((a) => (
            <g key={a} transform={`rotate(${a}) translate(0 -22)`}>
              <rect className="ta-chispa" x="-1.2" y="-4" width="2.4" height="8" rx="1.2" fill={SEC_CLARO} />
            </g>
          ))}
        </g>

        {CONFETI.map((c, i) => (
          <g key={i} transform="translate(0 -58)">
            <rect
              className={`ta-confeti${i}`}
              x="-2"
              y={c.redondo ? -2 : -3}
              width="4"
              height={c.redondo ? 4 : 6}
              rx={c.redondo ? 2 : 0.8}
              fill={c.color}
            />
          </g>
        ))}

        {/* Contador */}
        <g transform="translate(34 -56)">
          <g className="ta-globo">
            <circle r="12.5" fill={PRI} />
            <circle r="10.5" fill="#F97316" />
            <path d="M-6.5 -5 A8.2 8.2 0 0 1 3 -7.6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity=".5" />
            {PRODUCTOS.map((_, i) => (
              <text key={i} className={`ta-numero${i}`} y="4.6" textAnchor="middle" fontSize="13" fontWeight="900" fill={TINTA}>
                {i + 1}
              </text>
            ))}
          </g>
        </g>

        {/* Importe que se suma */}
        {PRODUCTOS.map((p, i) => (
          <g key={i} transform="translate(66 -86)">
            <g className={`ta-importe${i}`}>
              <rect x="-27" y="-9" width="54" height="18" rx="9" fill="#10B981" />
              <text y="3.4" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#fff">
                + S/ {p.precio}
              </text>
            </g>
          </g>
        ))}
      </g>

      </Lamina>

      {/* El dedo va encima de todo */}
      <div className="ta-dedox absolute inset-0 will-change-transform">
        <div className="ta-dedoy absolute inset-0 will-change-transform">
          <Lamina>
            <g className="ta-pulsa">
              <g transform={`rotate(${GIRO_CEL - 14}) scale(1.15) translate(-8 -2)`}>
                <path d={MANO} fill="#020617" opacity=".22" transform="translate(1.4 1.8)" />
                <path d={MANO} fill="#fff" stroke={TINTA} strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M10 9V12.5M14 9.5V12.5M18 10.5V13" stroke={TINTA} strokeWidth="1.2" strokeLinecap="round" />
              </g>
            </g>
          </Lamina>
        </div>
      </div>
    </div>
  );
}

export default memo(AnimacionPedido);

/** Mano que señala, con la punta del índice en (8, 2). */
const MANO =
  "M6 14V4a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v.5a2 2 0 0 1 4 .5v.5a2 2 0 0 1 4 .5v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82Z";

function Definiciones() {
  return (
    <defs>
      <linearGradient id="ta-pared" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={`color-mix(in srgb, ${PRI} 38%, #E6ECF8)`} />
        <stop offset=".45" stopColor={`color-mix(in srgb, ${PRI} 14%, #EEF2FA)`} />
        <stop offset="1" stopColor={`color-mix(in srgb, ${PRI} 20%, #E6ECF8)`} />
      </linearGradient>
      <linearGradient id="ta-mostrador" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={`color-mix(in srgb, ${PRI} 74%, #ffffff)`} />
        <stop offset="1" stopColor={`color-mix(in srgb, ${PRI} 86%, #ffffff)`} />
      </linearGradient>
      <linearGradient id="ta-metal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#F1F5FB" />
        <stop offset=".5" stopColor="#8E9DBB" />
        <stop offset="1" stopColor="#DCE4F2" />
      </linearGradient>
      <radialGradient id="ta-foco">
        <stop offset="0" stopColor={SEC_CLARO} stopOpacity=".34" />
        <stop offset="1" stopColor={SEC} stopOpacity="0" />
      </radialGradient>
      <linearGradient id="ta-bolsa" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={`color-mix(in srgb, ${SEC} 88%, #fff)`} />
        <stop offset="1" stopColor={`color-mix(in srgb, ${SEC} 92%, #7c2d00)`} />
      </linearGradient>
      <linearGradient id="ta-pantalla" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#F3F6FC" />
      </linearGradient>
      <linearGradient id="ta-reflejo" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity="0" />
        <stop offset=".5" stopColor="#fff" stopOpacity=".55" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="ta-agua" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#7CC4F8" />
        <stop offset=".45" stopColor="#B9E2FF" />
        <stop offset="1" stopColor="#4FA3EA" />
      </linearGradient>
      <linearGradient id="ta-jugo" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#E3D50E" />
        <stop offset=".45" stopColor="#F9EF5A" />
        <stop offset="1" stopColor="#CDBB00" />
      </linearGradient>
      <linearGradient id="ta-cafe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#3A2418" />
        <stop offset=".45" stopColor="#5C3B28" />
        <stop offset="1" stopColor="#2B190F" />
      </linearGradient>
      <clipPath id="ta-recorte">
        <rect x="43" y="21" width="98" height="240" rx="13" />
      </clipPath>
    </defs>
  );
}

/** Cosas de los estantes, cada una dibujada sobre su base en (0, 0). */
function Botella({ x, y, color, tapa }: { x: number; y: number; color: string; tapa: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-5 0V-15Q-5 -19 -2 -20.5V-24H2V-20.5Q5 -19 5 -15V0Z" fill={color} />
      <rect x="-2.6" y="-27" width="5.2" height="3.6" rx="1" fill={tapa} />
      <rect x="-5" y="-13" width="10" height="7" fill="#fff" opacity=".85" />
      <path d="M-3.2 -4V-2M-3.2 -16.5V-15" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" opacity=".8" />
    </g>
  );
}

function Caja({ x, y, w, h, color }: { x: number; y: number; w: number; h: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} rx="1.4" fill={color} />
      <rect x={w / 2 - 2.6} y={-h} width="2.6" height={h} rx="1" fill="#020617" opacity=".14" />
      <circle cx="-1" cy={-h * 0.58} r={w * 0.22} fill="#fff" opacity=".9" />
      <path d={`M${-w * 0.28} -3H${w * 0.16}`} stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity=".8" />
    </g>
  );
}

function Lata({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-4.6" y="-14" width="9.2" height="14" rx="1.8" fill={color} />
      <rect x="-4" y="-14.8" width="8" height="1.8" rx=".9" fill="#CBD5E1" />
      <path d="M-4.6 -9L4.6 -6V-3L-4.6 -6Z" fill="#fff" opacity=".85" />
    </g>
  );
}

const COLORES_FOQUITO = ["#FDE047", "#FB923C", "#4ADE80", "#38BDF8", "#F472B6"];

/** Lo que nunca se mueve: pared, estantes, postes y mostrador. */
function PuestoFijo() {
  return (
    <>
      <ellipse cx="356" cy="271" rx="112" ry="4" fill="#020617" opacity=".32" />

      {/* Pared del puesto: contraste propio sobre cualquier color de encabezado */}
      <rect x="268" y="26" width="176" height="186" fill="url(#ta-pared)" />
      <path d="M268 92H444M268 134H444M268 176H444" stroke="#fff" strokeWidth="1" opacity=".35" />
      <ellipse cx={BOLSA.x} cy="152" rx="86" ry="58" fill="url(#ta-foco)" opacity=".7" />

      {/* Estantes con mercadería */}
      <Botella x={284} y={118} color="#22C55E" tapa="#15803D" />
      <Botella x={297} y={118} color="#F43F5E" tapa="#9F1239" />
      <Lata x={310} y={118} color="#0EA5E9" />
      <Lata x={321} y={118} color="#F97316" />
      <Caja x={388} y={118} w={13} h={19} color="#8B5CF6" />
      <Caja x={403} y={118} w={13} h={23} color="#F59E0B" />
      <Botella x={418} y={118} color="#38BDF8" tapa="#1D4ED8" />
      <Botella x={431} y={118} color="#A16207" tapa="#451A03" />
      <Caja x={284} y={160} w={15} h={20} color="#EF4444" />
      <Caja x={301} y={160} w={14} h={16} color="#14B8A6" />
      <Lata x={407} y={160} color="#22C55E" />
      <Lata x={418} y={160} color="#EF4444" />
      <Caja x={432} y={160} w={14} h={21} color="#3B82F6" />
      {[118, 160].map((y) => (
        <g key={y}>
          <rect x="272" y={y + 3.6} width="168" height="4" fill="#020617" opacity=".1" />
          <rect x="270" y={y} width="172" height="4" rx="1.4" fill="#B9824C" />
          <rect x="270" y={y} width="172" height="1.3" rx=".6" fill="#E3B27E" />
          <path d={`M286 ${y + 4}v5l5 -5M426 ${y + 4}v5l-5 -5`} fill="#8A5A2E" />
        </g>
      ))}

      {/* Postes */}
      {[264, 442].map((x) => (
        <g key={x}>
          <rect x={x} y="26" width="6.5" height="182" fill={SEC_OSCURO} />
          <rect x={x + 1} y="26" width="1.8" height="182" fill="#fff" opacity=".28" />
        </g>
      ))}

      {/* Mostrador */}
      <rect x="258" y="212" width="196" height="54" fill="url(#ta-mostrador)" />
      <rect x="258" y="214" width="196" height="6" fill="#020617" opacity=".22" />
      <g fill="#fff" fillOpacity=".08" stroke="#fff" strokeOpacity=".26" strokeWidth="1.2">
        <rect x="266" y="225" width="46" height="33" rx="4" />
        <rect x="319" y="225" width="74" height="33" rx="4" />
        <rect x="400" y="225" width="46" height="33" rx="4" />
      </g>
      <rect x="324" y="232" width="64" height="19" rx="5" fill="#fff" />
      <path d="M330 238.5h7l-.8 7.5h-5.4ZM331.6 238.5a1.9 1.9 0 0 1 3.8 0" fill="none" stroke="#F97316" strokeWidth="1.3" strokeLinejoin="round" />
      <text x="341" y="240.6" fontSize="6.6" fontWeight="900" fill={TINTA}>
        PEDIDOS
      </text>
      <text x="341" y="247.8" fontSize="6.6" fontWeight="900" fill="#F97316">
        ONLINE
      </text>
      <rect x="254" y="264" width="204" height="6" rx="2" fill={`color-mix(in srgb, ${PRI} 60%, #020617)`} />
      <rect x="248" y="206" width="216" height="9" rx="4.5" fill={SEC} />
      <rect x="253" y="207.5" width="206" height="2" rx="1" fill="#fff" opacity=".42" />

    </>
  );
}

/** Lo que se mueve en el puesto: luces, letrero, toldo, caja y planta. */
function PuestoVivo() {
  const x0 = 262;
  const franja = 23.5;
  return (
    <>
      <g transform="translate(90 272)">
        <ellipse className="ta-piso" rx="50" ry="3.4" fill="#020617" />
      </g>

      {/* Guirnalda de luces */}
      <path d="M270 58Q299 78 327 60Q356 80 385 60Q413 78 442 58" fill="none" stroke="#475569" strokeWidth=".9" />
      {[
        [284, 65.6],
        [299, 68.4],
        [313, 66.2],
        [341, 67],
        [356, 70],
        [371, 67],
        [399, 66.2],
        [413, 68.4],
      ].map(([x, y], i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <rect x="-1.1" y="-1" width="2.2" height="2" rx=".5" fill="#334155" />
          <path d="M0 .8C2.6 2 2.4 5.8 0 6.4C-2.4 5.8 -2.6 2 0 .8Z" fill="#64748B" opacity=".45" />
          <path
            className="ta-foquito"
            data-desfase={r2(i * 0.42)}
            d="M0 .8C2.6 2 2.4 5.8 0 6.4C-2.4 5.8 -2.6 2 0 .8Z"
            fill={COLORES_FOQUITO[i % COLORES_FOQUITO.length]}
          />
        </g>
      ))}

      {/* Letrero colgante */}
      <g transform="translate(421 54)">
        <g className="ta-letrero">
          <path d="M-12 0L-14 20M12 0L14 20" stroke="#64748B" strokeWidth="1" />
          <rect x="-20" y="19" width="40" height="15" rx="4" fill="#fff" />
          <rect x="-18.5" y="20.5" width="37" height="12" rx="3" fill="none" stroke="#F97316" strokeWidth=".9" />
          <text y="29.4" textAnchor="middle" fontSize="7.4" fontWeight="900" fill={TINTA} letterSpacing=".3">
            ABIERTO
          </text>
        </g>
      </g>

      {/* Toldo */}
      <rect x="268" y="50" width="176" height="13" fill="#020617" opacity=".12" />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`translate(${x0 + i * franja} 27)`}>
          <g className="ta-toldo" data-desfase={r2(i * 0.28)}>
            <path
              d={`M0 0H${franja}V25a${franja / 2} ${franja / 2} 0 0 1-${franja} 0Z`}
              fill={i % 2 ? "#FFFFFF" : "#F97316"}
            />
            <path
              d={`M0 21H${franja}V25a${franja / 2} ${franja / 2} 0 0 1-${franja} 0Z`}
              fill={i % 2 ? "#CBD8F2" : "#C2410C"}
              opacity=".45"
            />
            <path d="M3 5V22" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity={i % 2 ? 0 : 0.28} />
          </g>
        </g>
      ))}
      <rect x={x0} y="27" width={franja * 8} height="5" fill="#020617" opacity=".16" />
      <rect x={x0 - 5} y="20" width={franja * 8 + 10} height="8" rx="4" fill={SEC} />
      <rect x={x0} y="21.6" width={franja * 8} height="1.8" rx=".9" fill="#fff" opacity=".4" />

      <CajaRegistradora />

      {/* Planta */}
      <g transform="translate(428 206)">
        <g transform="translate(0 -13)">
          <g className="ta-planta">
            <path d="M0 2C-3 -8 -11 -10 -13 -15C-5 -16 0 -9 0 2Z" fill="#16A34A" />
            <path d="M0 2C3 -9 9 -12 13 -13C11 -5 6 0 0 2Z" fill="#22C55E" />
            <path d="M0 2C-5 -8 -2 -17 1 -23C6 -15 5 -7 0 2Z" fill="#15803D" />
            <path d="M0 1C0 -7 .4 -12 1 -18M0 1C-3 -6 -7 -11 -10 -13.6M0 1C3 -5 7 -9 10.6 -11.4" stroke="#BBF7D0" strokeWidth=".6" fill="none" opacity=".7" />
          </g>
        </g>
        <path d="M-7.5 -12H7.5L5.6 -1Q5.4 0 4.4 0H-4.4Q-5.4 0 -5.6 -1Z" fill="#EA580C" />
        <rect x="-8.6" y="-14" width="17.2" height="4" rx="1.4" fill="#F97316" />
      </g>
    </>
  );
}

/** Caja del mostrador: muestra el total en vivo y saca el ticket al confirmar. */
function CajaRegistradora() {
  return (
    <g transform="translate(292 206)">
      <g className="ta-ticket">
        <path d="M-8 -4V-25L-6 -26.6L-4 -25L-2 -26.6L0 -25L2 -26.6L4 -25L6 -26.6L8 -25V-4Z" fill="#fff" stroke="#CBD5E1" strokeWidth=".5" />
        <path d="M-5 -21H5M-5 -18H2M-5 -15H4M-5 -12H1" stroke="#94A3B8" strokeWidth="1" strokeLinecap="round" />
      </g>
      <path d="M-15 0L-13.4 -29Q-13.2 -31 -11 -31H11Q13.2 -31 13.4 -29L15 0Z" fill="#1E293B" />
      <path d="M-10 -31H10" stroke="#020617" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="-11" y="-27.5" width="22" height="10.5" rx="2" fill="#BFF3DC" />
      <g fontSize="6" fontWeight="800" fill="#065F46" textAnchor="middle">
        <text y="-20.2" className="ta-vacio">
          0.00
        </text>
        {PRODUCTOS.map((p, i) => (
          <text key={i} y="-20.2" className={`ta-total${i}`}>
            {p.total}
          </text>
        ))}
        <g className="ta-listo">
          <path d="M-3.4 -22.2L-1 -19.8L3.8 -24.8" fill="none" stroke="#059669" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
      {[-13, -8.6, -4.2].map((y) =>
        [-7, 0, 7].map((x) => (
          <rect key={`${x}${y}`} x={x - 2.4} y={y - 1.4} width="4.8" height="2.9" rx=".9" fill={x === 7 && y === -4.2 ? "#10B981" : "#64748B"} />
        )),
      )}
    </g>
  );
}

function Celular() {
  return (
    <g transform={`rotate(${GIRO_CEL} ${EJE_CEL.x} ${EJE_CEL.y})`}>
      {/* Botones laterales y marco metálico */}
      <rect x="35.6" y="70" width="3" height="18" rx="1.5" fill="#8E9DBB" />
      <rect x="35.6" y="93" width="3" height="18" rx="1.5" fill="#8E9DBB" />
      <rect x="145.4" y="82" width="3" height="26" rx="1.5" fill="#8E9DBB" />
      <rect x="37" y="15" width="110" height="252" rx="19" fill="url(#ta-metal)" />
      <rect x="38.6" y="16.6" width="106.8" height="248.8" rx="17.4" fill="#0A1530" />
      <rect x="43" y="21" width="98" height="240" rx="13" fill="url(#ta-pantalla)" />

      <g clipPath="url(#ta-recorte)">
        {/* Barra de estado */}
        <text x="52" y="30.4" fontSize="5.6" fontWeight="800" fill={TINTA}>
          9:41
        </text>
        <path d="M113 30V28.6M115 30V27.6M117 30V26.6M119 30V25.6" stroke={TINTA} strokeWidth="1.2" strokeLinecap="round" />
        <rect x="122.5" y="25.6" width="9" height="4.8" rx="1.4" fill="none" stroke={TINTA} strokeWidth=".7" />
        <rect x="123.5" y="26.6" width="5.6" height="2.8" rx=".7" fill="#10B981" />
        <path d="M132.6 27.2V28.8" stroke={TINTA} strokeWidth=".9" strokeLinecap="round" />
        <rect x="80" y="25" width="24" height="6" rx="3" fill="#0A1530" />
        <circle cx="100" cy="28" r="1.3" fill="#2C4A8E" />

        {/* Encabezado de la app, con su propio contador */}
        <rect x="50" y="36.5" width="13" height="13" rx="4" fill={SEC} />
        <path d="M52.8 41.6L53.8 39.2H59.2L60.2 41.6M53.8 42.4V46.6H59.2V42.4M52.8 41.6H60.2" fill="none" stroke={TINTA} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
        <text x="66" y="42.4" fontSize="6.4" fontWeight="900" fill={TINTA}>
          Tu tienda
        </text>
        <circle cx="67.4" cy="46.6" r="1.2" fill="#10B981" />
        <text x="70" y="48.5" fontSize="4.8" fontWeight="600" fill="#64748B">
          Abierto ahora
        </text>
        <circle cx="127" cy="43" r="7" fill={TINTA} />
        <path
          d="M123.8 41.3h6.4l-.6 4.6h-5.2ZM125.4 41.3a1.6 1.6 0 0 1 3.2 0"
          fill="none"
          stroke="#fff"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <g transform="translate(133 37.8)">
          <g className="ta-globo">
            <circle r="4.2" fill="#F97316" stroke="#fff" strokeWidth=".9" />
            {PRODUCTOS.map((_, i) => (
              <text key={i} className={`ta-numero${i}`} y="2" textAnchor="middle" fontSize="5.6" fontWeight="900" fill="#fff">
                {i + 1}
              </text>
            ))}
          </g>
        </g>

        {PRODUCTOS.map(({ nombre, precio, Dibujo }, i) => (
          <g key={precio} transform={`translate(92 ${TARJETAS_Y[i] + 22})`}>
            <g className={`ta-tarjeta${i}`}>
              <rect x="-43" y="-21" width="86" height="45" rx="9" fill="#0F1F47" opacity=".07" />
              <rect x="-43" y="-22" width="86" height="44" rx="9" fill="#fff" stroke="#E1E8F5" strokeWidth=".8" />
              <rect x="-39" y="-18" width="24" height="36" rx="6" fill="#EDF2FC" />
              <g transform="translate(-27 0)">
                <g className={`ta-repone${i}`}>
                  <Dibujo />
                </g>
              </g>
              <text x="-11" y="-10.6" fontSize="5.8" fontWeight="700" fill="#475569">
                {nombre}
              </text>
              {[0, 1, 2, 3, 4].map((n) => (
                <path
                  key={n}
                  transform={`translate(${-9 + n * 4.8} -4.6) scale(.42)`}
                  d="M0 -5L1.5 -1.6L5 -1.3L2.3 1.1L3.1 4.6L0 2.7L-3.1 4.6L-2.3 1.1L-5 -1.3L-1.5 -1.6Z"
                  fill={n < [5, 4, 5][i] ? "#F59E0B" : "#CBD5E1"}
                />
              ))}
              <text x="-11.5" y="11" fontSize="7.8" fontWeight="800" fill={TINTA}>
                S/ {precio}
              </text>
              <g transform="translate(33 4)">
                <circle r="7.6" fill="none" stroke={SEC} strokeWidth="1.6" className={`ta-onda${i}`} />
                <circle r="7.6" fill={TINTA} />
                <path
                  className={`ta-mas${i}`}
                  d="M-3.4 0H3.4M0 -3.4V3.4"
                  stroke="#fff"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <g className={`ta-visto${i}`}>
                  <circle r="7.8" fill="#10B981" />
                  <path d="M-3.3 .2L-.9 2.6L3.5 -2.3" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              </g>
            </g>
          </g>
        ))}

        {/* Botón de pedir, con el total en vivo */}
        <g transform="translate(92 221)">
          <g className="ta-pedir">
            <rect x="-43" y="-12" width="86" height="24" rx="8" fill={TINTA} />
            <text x="-36" y="3" fontSize="8" fontWeight="700" fill="#fff">
              Pedir
            </text>
            <g fontSize="8.4" fontWeight="800" fill={SEC} textAnchor="end">
              <text x="28" y="3" className="ta-vacio">
                S/ 0.00
              </text>
              {PRODUCTOS.map((p, i) => (
                <text key={i} x="28" y="3" className={`ta-total${i}`}>
                  S/ {p.total}
                </text>
              ))}
            </g>
            <path d="M33 -3.4L36.4 0L33 3.4" fill="none" stroke={SEC} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <g className="ta-listo">
              <rect x="-43" y="-12" width="86" height="24" rx="8" fill="#10B981" />
              <path
                className="ta-firma"
                d="M-35 0L-31.8 3.3L-26 -3.4"
                pathLength={1}
                strokeDasharray="1"
                fill="none"
                stroke="#fff"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <text x="-19" y="3" fontSize="8.2" fontWeight="800" fill="#fff">
                ¡Pedido listo!
              </text>
            </g>
          </g>
        </g>
        {/* Menú inferior */}
        <path d="M43 238.5H141" stroke="#E1E8F5" strokeWidth=".8" />
        <g fill="none" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M53.5 247.2L57.5 243.6L61.5 247.2M54.7 246.4V251H60.3V246.4" stroke={TINTA} fill={SEC} />
          <path d="M83.6 250.6L81.6 248.6M82.6 246.4a3 3 0 1 1-6 0a3 3 0 0 1 6 0" stroke="#94A3B8" />
          <path d="M101 251C96.4 247.6 97.4 243.6 99.6 243.8C100.6 243.9 101 245 101 245C101 245 101.4 243.9 102.4 243.8C104.6 243.6 105.6 247.6 101 251Z" stroke="#94A3B8" />
          <path d="M128.6 245.4a2 2 0 1 1-4 0a2 2 0 0 1 4 0M122.6 251.2C123 247.8 130.2 247.8 130.6 251.2" stroke="#94A3B8" />
        </g>
        <rect x="78" y="256" width="28" height="1.8" rx=".9" fill={TINTA} opacity=".75" />

        {/* Aviso que se despliega desde la cámara */}
        <g transform="translate(92 28)">
          <g className="ta-aviso">
            <rect x="-45" y="-3.5" width="90" height="25" rx="10" fill="#0A1530" />
            <circle cx="-34" cy="9" r="6.4" fill="#10B981" />
            <path d="M-36.8 9.2L-34.8 11.2L-31.2 7" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <text x="-24" y="7.6" fontSize="6.2" fontWeight="800" fill="#fff">
              Pedido recibido
            </text>
            <text x="-24" y="14.6" fontSize="5.2" fontWeight="600" fill="#A9B7D3">
              ¡Gracias por tu compra!
            </text>
          </g>
        </g>

        {/* Reflejo que cruza la pantalla */}
        <g transform="rotate(18 92 150)">
          <rect className="ta-brillo" x="20" y="-20" width="34" height="340" fill="url(#ta-reflejo)" opacity=".7" />
        </g>
      </g>
    </g>
  );
}

// ── Productos: dibujados alrededor de (0, 0), unos 34 de alto ──

function BotellaAgua() {
  return (
    <g>
      <rect x="-3.4" y="-17" width="6.8" height="4.4" rx="1.2" fill="#1D4ED8" />
      <path d="M-3 -12.8H3V-10.6C3 -8.4 7 -7.6 7 -3.6V13.6Q7 17 3.6 17H-3.6Q-7 17 -7 13.6V-3.6C-7 -7.6 -3 -8.4 -3 -10.6Z" fill="url(#ta-agua)" />
      <rect x="-7" y="-2.4" width="14" height="11.4" fill="#2563EB" />
      <path d="M-5.6 7L-1.6 1.2L.8 4.4L2.4 2.6L5.6 7Z" fill="#fff" />
      <path d="M-5.4 12.2H5.4" stroke="#fff" strokeWidth=".9" opacity=".6" strokeLinecap="round" />
      <path d="M-4.6 -5.2V-3.8M-4.6 10.4V13.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".85" />
    </g>
  );
}

function BotellaJugo() {
  return (
    <g>
      <rect x="-3.2" y="-17" width="6.4" height="4.6" rx="1.2" fill="#15803D" />
      <path
        d="M-2.8 -12.6H2.8V-10.4C2.8 -7.6 7 -7 7 -2.6C7 .4 5.8 1.4 5.8 3.6C5.8 5.8 7 6.8 7 9.4V13.6Q7 17 3.6 17H-3.6Q-7 17 -7 13.6V9.4C-7 6.8 -5.8 5.8 -5.8 3.6C-5.8 1.4 -7 .4 -7 -2.6C-7 -7 -2.8 -7.6 -2.8 -10.4Z"
        fill="url(#ta-jugo)"
      />
      <circle cy="3.4" r="5.2" fill="#15803D" />
      <path d="M-2.4 5.4C-2.6 1.6 .2 .2 2.8 .6C3 3.8 1 6 -2.4 5.4ZM-2.4 5.4L.8 2.6" fill="#BEF264" stroke="#15803D" strokeWidth=".5" />
      <path d="M-4.6 -4V-2M-4.7 11V13.4" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".85" />
    </g>
  );
}

function BolsaCafe() {
  return (
    <g>
      <path d="M-8 -12.6H8L9 14.4Q9 17 6.4 17H-6.4Q-9 17 -9 14.4Z" fill="url(#ta-cafe)" />
      <path d="M-8 -17H8V-12H-8Z" fill="#1F120A" />
      <path d="M-8 -14.4H8" stroke="#8A6248" strokeWidth=".8" strokeDasharray="1.4 1" />
      <rect x="-6.4" y="-6.6" width="12.8" height="15.4" rx="2" fill="#F7E9D3" />
      <ellipse cy="-.6" rx="2.9" ry="4" fill="#7A4A2B" transform="rotate(28 0 -.6)" />
      <path d="M1.7 -3.8C-1 -2 1 .6 -1.7 2.6" stroke="#F7E9D3" strokeWidth=".9" fill="none" strokeLinecap="round" />
      <path d="M-3.6 6.2H3.6" stroke="#B08968" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M-6.4 -9.6L-7 12" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity=".22" />
    </g>
  );
}
