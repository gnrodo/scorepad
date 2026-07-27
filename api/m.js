// =============================================================================
// Página del link compartido: /m/PAD-XXXXXX?v=N
//
// Existe por una razón concreta: WhatsApp no ejecuta JavaScript cuando arma el
// preview de un link, así que el marcador tiene que venir en el HTML servido.
// Esta función lo lee del partido guardado y lo escribe en los meta tags.
//
// Se le devuelve el mismo HTML a todo el mundo, en vez de redirigir a las
// personas por User-Agent: cualquier crawler que no esté en una lista —y las
// listas siempre quedan viejas— igual se lleva los tags. La persona no nota la
// diferencia porque el redirect va en el <head>, antes de que se pinte nada.
// Se evita a propósito un 3xx: no está documentado si el crawler de WhatsApp
// sigue redirects, y cada salto se come parte de los ~10 segundos que le da al
// preview antes de rendirse.
//
// El parámetro ?v= son los puntos jugados. No hace nada acá: está para que la
// URL cambie a medida que avanza el partido, porque WhatsApp cachea el preview
// por URL —varios días, sin forma de purgarlo— y si no el card queda congelado
// en el marcador del primer scrapeo.
// =============================================================================

import { normalizeCode, getMatch } from "./_kv.js";

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* "7-6  0-6  11-4", con el tie-break en curso entre paréntesis si lo hay. */
function scoreLine(m) {
  const parts = (m.s || []).map(c => c[0] + "-" + c[1]);
  if (m.tb && parts.length) {
    parts[parts.length - 1] += " (TB " + m.tb[0] + "-" + m.tb[1] + ")";
  }
  return parts.join("  ");
}

function cardText(m) {
  if (!m || !Array.isArray(m.s) || !m.s.length) {
    return {
      title: "ScorePad — anotador de pádel",
      desc: "Anotá tu partido punto a punto: winners, errores y estadísticas en vivo.",
    };
  }
  return {
    title: m.a + "  " + scoreLine(m) + "  " + m.b,
    desc: m.f
      ? "Partido terminado — ganó " + (m.w === 0 ? m.a : m.b) + "."
      : "En juego — seguilo punto a punto en vivo.",
  };
}

function page({ title, desc, image, url, app }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${esc(desc)}">

<meta property="og:type" content="website">
<meta property="og:site_name" content="ScorePad">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(title)}">
<meta property="og:locale" content="es_AR">

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">

<meta name="theme-color" content="#132f21">
<meta name="robots" content="noindex">
<link rel="canonical" href="${esc(url)}">
<script>location.replace(${JSON.stringify(app)});</script>
<style>
  html{background:#132f21;color:#f3f4ea;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  body{display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center;line-height:1.6}
  a{color:#e9c918}
</style>
</head>
<body>
  <p>${esc(title)}<br><a href="${esc(app)}">Abrir en ScorePad &rarr;</a></p>
</body>
</html>`;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const code = normalizeCode(url.searchParams.get("code"));
    const origin = url.origin;
    const app = code ? origin + "/?s=" + encodeURIComponent(code) : origin + "/";

    let meta = null;
    try {
      const payload = code ? await getMatch(code) : null;
      // Los partidos compartidos antes de esta versión no traen `m`: el preview
      // cae al texto genérico en vez de romperse.
      meta = payload && payload.m ? payload.m : null;
    } catch (e) {
      meta = null;   // storage caído: preview genérico, nunca un card roto
    }

    const { title, desc } = cardText(meta);
    const v = String(url.searchParams.get("v") || (meta && meta.p) || "");
    const q = v ? "?v=" + encodeURIComponent(v) : "";

    return new Response(
      page({
        title, desc,
        image: origin + "/m/" + encodeURIComponent(code) + "/og.png" + q,
        url: origin + "/m/" + encodeURIComponent(code) + q,
        app,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          // corto: si el mismo link se re-scrapea, que traiga el marcador de ahora
          "Cache-Control": "public, max-age=0, s-maxage=60",
        },
      }
    );
  },
};
