// =============================================================================
// ScorePad Sync — endpoint único para compartir/seguir partidos sin login.
// GET  /api/sync?code=PAD-XXXXXX   -> { code, payload }        (traer / poll)
// POST /api/sync   body {payload}  -> { code }                 (crear código)
// POST /api/sync   body {code,payload} -> { ok:true }          (actualizar, en vivo)
// Storage: Upstash Redis vía REST (key-value, SIN expiración). Sin dependencias npm.
// El código es el link permanente de UN partido: se crea una vez y no vence, así
// un resumen compartido hoy sigue mostrando ESE partido dentro de meses.
// Datos guardados: SOLO el payload PADEL1 (nombres + log de puntos). Nada sensible.
// =============================================================================

import { randomInt } from "node:crypto";
import { normalizeCode, redis, getMatch } from "./_kv.js";

// La app ahora vive en el mismo origen que esta función, así que el caso normal
// ni pasa por CORS. github.io sigue permitido mientras el Pages viejo redirija.
const ALLOWED_ORIGINS = ["https://scorepad-ar.vercel.app", "https://gnrodo.github.io"];
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";      // sin I, O, 0, 1 (ambiguos)
const MAX_BYTES = 200000;                                 // tope de payload

function setCors(req, res) {
  const origin = req.headers.origin;
  const ok = origin && (ALLOWED_ORIGINS.includes(origin) ||
                        /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin));
  res.setHeader("Access-Control-Allow-Origin", ok ? origin : ALLOWED_ORIGINS[0]);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

/* El código ES la credencial del partido: quien lo tiene puede leerlo y también
   sobrescribirlo (POST {code, payload}). Por eso se sortea con el generador
   criptográfico y no con Math.random(), cuyo estado interno se puede reconstruir
   observando unas cuantas salidas — y de ahí predecir los códigos siguientes. */
function genCode() {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return "PAD-" + s;
}

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();

  try {
    if (req.method === "GET") {
      const code = normalizeCode(req.query.code);
      if (!code) return res.status(400).json({ error: "falta el código" });
      const payload = await getMatch(code);
      if (payload == null) return res.status(404).json({ error: "no existe o expiró" });
      return res.status(200).json({ code, payload });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const payload = body.payload;
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({ error: "payload inválido" });
      }
      const str = JSON.stringify(payload);
      if (str.length > MAX_BYTES) return res.status(413).json({ error: "partido demasiado grande" });

      // actualizar uno existente (empuje en vivo): XX = solo si ya existe.
      // Sin EX: además de no vencer, un SET pelado le saca el TTL viejo a los
      // códigos creados cuando expiraban a los 30 días.
      if (body.code) {
        const code = normalizeCode(body.code);
        const r = await redis(["SET", "match:" + code, str, "XX"]);
        if (r == null) return res.status(404).json({ error: "código inexistente o expirado" });
        return res.status(200).json({ ok: true, code });
      }

      // crear código nuevo (NX = solo si no existe; reintenta por colisión)
      for (let i = 0; i < 6; i++) {
        const code = genCode();
        const r = await redis(["SET", "match:" + code, str, "NX"]);
        if (r != null) return res.status(201).json({ code });
      }
      return res.status(500).json({ error: "no pude generar un código libre" });
    }

    return res.status(405).json({ error: "método no permitido" });
  } catch (e) {
    return res.status(500).json({ error: "error del servidor", detail: String((e && e.message) || e) });
  }
}
