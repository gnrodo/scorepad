// =============================================================================
// Placa 1200x630 del partido — es la imagen que WhatsApp muestra en el card.
//
// El marcador NO se recalcula acá: viene ya resuelto en el campo `m` del
// payload que empuja la app (ver shareMeta() en index.html). Si este archivo
// replicara el motor de puntuación, la próxima regla que toquemos haría que la
// placa y el partido real digan cosas distintas.
//
// Restricciones de satori (el motor de @vercel/og), que explican por qué el
// código se ve así:
//   · solo flexbox — nada de grid, nada de position absolute complicado
//   · todo contenedor con más de un hijo necesita display:flex explícito
//   · se pasan objetos {type, props} en vez de JSX: sin React, sin transpilar
//   · fuentes ttf/otf/woff — woff2 no anda
// =============================================================================

import { ImageResponse } from "@vercel/og";
import { readFile } from "node:fs/promises";
import { normalizeCode, getMatch } from "./_kv.js";

const INK = "#132f21";      // tinta verde bosque
const PAPER = "#f3f4ea";    // papel
const BALL = "#e9c918";     // amarillo pelota
const GRASS = "#3c7d4e";    // verde césped

const el = (style, children) => ({ type: "div", props: { style, children } });
const txt = (style, s) => ({ type: "div", props: { style, children: String(s) } });

let fontCache = null;
export async function fonts() {
  if (fontCache) return fontCache;
  try {
    const [anton, mono] = await Promise.all([
      readFile(new URL("../fonts/Anton-Regular.ttf", import.meta.url)),
      readFile(new URL("../fonts/SpaceMono-Bold.ttf", import.meta.url)),
    ]);
    fontCache = [
      { name: "Anton", data: anton, weight: 400, style: "normal" },
      { name: "Space Mono", data: mono, weight: 700, style: "normal" },
    ];
  } catch (e) {
    // Sin fuentes propias la placa igual sale, con la que trae @vercel/og.
    // Peor tipografía es infinitamente mejor que un card roto.
    fontCache = [];
  }
  return fontCache;
}

function fecha(ts) {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      day: "numeric", month: "short", timeZone: "America/Argentina/Buenos_Aires",
    }).format(new Date(ts)).replace(".", "");
  } catch (e) {
    return "";
  }
}

const COL = 112;    // ancho de la caja de un set
const GAP = 14;     // aire entre cajas

/* Caja de un set. `won` la pinta en negativo; `cur` marca el set en juego. */
function celda(valor, won, cur) {
  return el({
    display: "flex", alignItems: "center", justifyContent: "center",
    width: COL, height: 112, marginLeft: GAP,
    border: (cur ? "4px dashed " : "5px solid ") + INK,
    backgroundColor: won ? INK : "transparent",
    color: won ? PAPER : INK,
    fontFamily: "Anton", fontSize: 64, lineHeight: 1,
  }, String(valor));
}

/* Encabezado de columna, alineado exactamente sobre su caja. */
function rotulo(texto) {
  return el({
    display: "flex", alignItems: "flex-end", justifyContent: "center",
    width: COL, marginLeft: GAP, height: 30,
    fontFamily: "Space Mono", fontSize: 17, color: GRASS, letterSpacing: "0.08em",
  }, texto);
}

/* Sello del ganador. Es el mismo badge amarillo torcido que usa el tablero
   para "Tie-break", así la placa habla el idioma visual de la app. Va con
   texto y no con un símbolo a propósito: un glifo como ✦ no está en Anton, y
   satori sale a buscarlo a Google en pleno render — un fetch que puede fallar
   (o tardar) dentro de los ~10 segundos que WhatsApp le da al preview. */
function sello() {
  return el({
    display: "flex", alignItems: "center", justifyContent: "center",
    height: 48, paddingLeft: 16, paddingRight: 16,
    backgroundColor: BALL, color: INK,
    fontFamily: "Anton", fontSize: 30, letterSpacing: "0.06em",
    transform: "rotate(-2deg)",
  }, "GANÓ");
}

function fila(nombre, valores, ganadora, size) {
  return el({ display: "flex", alignItems: "center", width: "100%" }, [
    txt({
      display: "flex", flexShrink: 0, fontFamily: "Anton", fontSize: size,
      color: INK, letterSpacing: "0.01em",
    }, nombre),
    // guía de planilla: llena el aire entre el nombre y el marcador y ata la
    // fila de lado a lado. Satori solo entiende `solid` y `dashed` — nada de
    // `dotted`, que revienta el render entero con un error de CSS.
    el({
      display: "flex", flex: 1, height: 0, marginLeft: 22, marginRight: 8,
      marginTop: 24,   // a la altura de la base del renglón, no cortando el nombre
      borderBottom: "4px dashed rgba(19,47,33,0.3)",
    }, ""),
    el({ display: "flex", alignItems: "center" }, valores.map(v =>
      celda(v.n, v.won, v.cur)
    )),
    el({
      display: "flex", alignItems: "center", justifyContent: "flex-start",
      width: 138, paddingLeft: 22,
    }, ganadora ? sello() : ""),
  ]);
}

/* Fila de encabezados, alineada sobre las cajas de la misma grilla. */
function filaRotulos(labels) {
  return el({ display: "flex", alignItems: "flex-end", width: "100%" }, [
    el({ display: "flex", flex: 1 }, ""),
    el({ display: "flex", alignItems: "flex-end" }, labels.map(rotulo)),
    el({ display: "flex", width: 138 }, ""),
  ]);
}

/* exportada para poder renderizarla en un script de prueba sin levantar Vercel */
export function placa(m, host) {
  const tieneDatos = m && Array.isArray(m.s) && m.s.length;

  const estado = !tieneDatos ? "ANOTADOR DE PÁDEL"
    : m.f ? "PARTIDO TERMINADO" : "EN JUEGO";

  const header = el({
    display: "flex", alignItems: "center", justifyContent: "space-between",
    height: 104, paddingLeft: 48, paddingRight: 48, backgroundColor: INK,
  }, [
    txt({ fontFamily: "Anton", fontSize: 46, color: PAPER, letterSpacing: "0.04em" }, "SCOREPAD"),
    txt({
      fontFamily: "Space Mono", fontSize: 22, color: BALL,
      letterSpacing: "0.14em",
    }, estado),
  ]);

  if (!tieneDatos) {
    return el({
      display: "flex", flexDirection: "column", width: "100%", height: "100%",
      backgroundColor: PAPER,
    }, [
      header,
      el({
        display: "flex", flex: 1, alignItems: "center", justifyContent: "center",
        paddingLeft: 64, paddingRight: 64,
      }, [
        txt({
          fontFamily: "Anton", fontSize: 62, color: INK, textAlign: "center",
          lineHeight: 1.15,
        }, "Anotá tu partido punto a punto"),
      ]),
    ]);
  }

  // Una columna por set, más el tie-break en curso si lo hay: los puntos del TB
  // son lo más vivo del partido en ese momento y merecen su propia columna, no
  // una nota al pie. Es además cómo lo muestra el tablero de la app.
  const cols = m.s.map((c, i) => ({
    a: c[0], b: c[1],
    label: c[2] === 2 ? "SÚPER TB" : "SET " + (i + 1),
  }));
  if (m.tb) cols.push({ a: m.tb[0], b: m.tb[1], label: "TIE-BREAK" });

  // abiertas = el set que se está jugando y el tie-break en curso
  const abierta = i => !m.f && i >= m.s.length - 1;
  const val = (mia, suya, i) => ({ n: mia, won: !abierta(i) && mia > suya, cur: abierta(i) });
  const filaA = cols.map((c, i) => val(c.a, c.b, i));
  const filaB = cols.map((c, i) => val(c.b, c.a, i));

  const largo = Math.max(String(m.a || "").length, String(m.b || "").length);
  const ancho = largo + cols.length * 4;   // los nombres compiten con las columnas
  const size = ancho > 30 ? 34 : ancho > 24 ? 42 : 50;

  return el({
    display: "flex", flexDirection: "column", width: "100%", height: "100%",
    backgroundColor: PAPER,
  }, [
    header,
    el({
      display: "flex", flexDirection: "column", flex: 1, justifyContent: "center",
      paddingLeft: 48, paddingRight: 48,
    }, [
      filaRotulos(cols.map(c => c.label)),
      el({ display: "flex", height: 10 }, ""),
      fila(m.a, filaA, m.f && m.w === 0, size),
      el({ display: "flex", height: 22 }, ""),
      fila(m.b, filaB, m.f && m.w === 1, size),
    ]),
    el({
      display: "flex", alignItems: "center", justifyContent: "space-between",
      height: 78, paddingLeft: 48, paddingRight: 48,
      borderTop: "5px solid " + INK,
    }, [
      txt({ fontFamily: "Space Mono", fontSize: 22, color: GRASS, letterSpacing: "0.08em" },
        fecha(m.t)),
      txt({ fontFamily: "Space Mono", fontSize: 22, color: INK, letterSpacing: "0.08em" }, host),
    ]),
  ]);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const code = normalizeCode(url.searchParams.get("code"));

    let m = null;
    try {
      const payload = code ? await getMatch(code) : null;
      m = payload && payload.m ? payload.m : null;
    } catch (e) {
      m = null;   // storage caído: placa genérica, nunca un card roto
    }

    const img = new ImageResponse(placa(m, url.host), {
      width: 1200,
      height: 630,
      fonts: await fonts(),
    });

    // Se rearma la respuesta en vez de pasarle `headers` al ImageResponse: esa
    // opción SUMA al Cache-Control propio del paquete en lugar de pisarlo, y
    // queda un header con `immutable, max-age=31536000` adelante. Acá el
    // contenido cambia con el partido, así que un año de caché inmutable es
    // justo lo que no queremos.
    return new Response(img.body, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=86400",
      },
    });
  },
};
