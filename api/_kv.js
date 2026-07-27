// =============================================================================
// Acceso compartido al storage de partidos (Upstash Redis vía REST).
// El guion bajo del nombre hace que Vercel NO lo publique como ruta: es un
// módulo interno que usan api/sync.js, api/m.js y api/og.js.
// =============================================================================

export function normalizeCode(c) {
  return String(c || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

export async function redis(cmd) {
  // acepta el naming de la integración Upstash del Marketplace o el de Vercel KV
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error("Upstash no configurado");
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error("upstash HTTP " + r.status);
  const j = await r.json();
  return j.result;
}

/* Devuelve el payload {c, l, m} de un partido, o null si el código no existe. */
export async function getMatch(code) {
  const val = await redis(["GET", "match:" + code]);
  if (val == null) return null;
  try {
    return JSON.parse(val);
  } catch (e) {
    return null;
  }
}
