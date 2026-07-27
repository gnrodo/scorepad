// =============================================================================
// Servidor de desarrollo: `pnpm dev`
//
// Levanta la app y las funciones de /api en UN solo puerto, igual que Vercel en
// producción, y aplica a mano los mismos rewrites que declara vercel.json. El
// storage es un Upstash falso en memoria, así se puede desarrollar y probar el
// preview del link sin credenciales de ningún tipo, y sin ensuciar los partidos
// reales de la base.
//
// Corre los handlers REALES de api/*.js —no los reimplementa— para que lo que
// se prueba acá sea lo mismo que se despliega.
//
//   pnpm dev              -> http://127.0.0.1:8815
//   PORT=9000 pnpm dev
//
// Para probar contra la base de verdad: `vercel dev`, que necesita las
// variables de Upstash del proyecto.
// =============================================================================
import http from "node:http";
import { readFile } from "node:fs/promises";

const PORT = Number(process.env.PORT || 8815);
const KV_PORT = PORT + 1;
const STORE = new Map();

// --- Upstash REST falso. Entiende GET y SET con NX/XX, que es todo lo que usa
//     api/_kv.js. En memoria: se vacía al reiniciar.
http.createServer((req, res) => {
  let body = "";
  req.on("data", c => (body += c));
  req.on("end", () => {
    let result = null;
    try {
      const [op, key, val, mode] = JSON.parse(body || "[]");
      if (op === "GET") {
        result = STORE.has(key) ? STORE.get(key) : null;
      } else if (op === "SET") {
        const existe = STORE.has(key);
        if ((mode === "NX" && existe) || (mode === "XX" && !existe)) result = null;
        else { STORE.set(key, val); result = "OK"; }
      }
    } catch (e) { /* comando ilegible: result queda en null */ }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ result }));
  });
}).listen(KV_PORT, "127.0.0.1");

process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:" + KV_PORT;
process.env.UPSTASH_REDIS_REST_TOKEN = "dev";

const m = (await import("./api/m.js")).default;
const og = (await import("./api/og.js")).default;
const sync = (await import("./api/sync.js")).default;

const MIME = {
  html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css",
  png: "image/png", svg: "image/svg+xml", json: "application/json", ttf: "font/ttf",
};

async function responder(webRes, res) {
  res.statusCode = webRes.status;
  webRes.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(Buffer.from(await webRes.arrayBuffer()));
}

/* api/sync.js usa la firma (req, res) de Node: se le arma el shim mínimo que
   le da Vercel (req.query, req.body ya leído, res.status/.json). */
async function adaptarSync(req, res, url) {
  req.query = Object.fromEntries(url.searchParams);
  let raw = "";
  req.on("data", c => (raw += c));
  await new Promise(r => req.on("end", r));
  req.body = raw;
  res.status = c => { res.statusCode = c; return res; };
  res.json = o => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(o));
    return res;
  };
  return sync(req, res);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  let mm;

  // los mismos rewrites de vercel.json, en el mismo orden
  if ((mm = url.pathname.match(/^\/m\/([^/]+)\/og\.png$/))) {
    url.searchParams.set("code", mm[1]);
    return responder(await og.fetch(new Request(url, { headers: req.headers })), res);
  }
  if ((mm = url.pathname.match(/^\/m\/([^/]+)$/))) {
    url.searchParams.set("code", mm[1]);
    return responder(await m.fetch(new Request(url, { headers: req.headers })), res);
  }
  if (url.pathname === "/api/sync") {
    return adaptarSync(req, res, url);
  }

  // estáticos desde la raíz del repo, igual que Vercel
  const file = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\//, "");
  try {
    const buf = await readFile(new URL("./" + file, import.meta.url));
    res.setHeader("Content-Type", MIME[file.split(".").pop()] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-store");
    res.end(buf);
  } catch (e) {
    res.statusCode = 404;
    res.end("404");
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`ScorePad en http://127.0.0.1:${PORT}  (Upstash falso en :${KV_PORT})`);
});
