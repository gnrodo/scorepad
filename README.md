# 🎾 ScorePad

Anotador de pádel **punto por punto**, para usar desde el costado de la cancha:
quién definió cada punto (winner, error forzado o no forzado), asistencias,
marcador por sets, estadísticas en vivo y resumen exportable.

**Usala acá → https://scorepad-ar.vercel.app**

## Características

- **Archivo de partidos**: cada partido se guarda solo, punto por punto, en el
  dispositivo (localStorage — sin cuentas ni servidor). Podés tener varios
  partidos a la vez, continuarlos, verlos y borrarlos.
- **Marcador por sets**: columnas Set 1 / Set 2 / Set 3 + punto en curso, con
  tie-break y súper tie-break decisivo opcional. En el tie-break el saque sigue
  la rotación oficial: el primero saca 1 punto y después cada uno saca 2.
- **Compartir en vivo, sin login**: cada partido tiene su propio link. Quien lo
  abre lo sigue punto a punto en modo espectador, y al compartirlo por WhatsApp
  el preview muestra el marcador en vez de un texto genérico.
- **Punto de oro** opcional y configuración del saque en cancha.
- **Editar a mano** (✎): nombres, saque y marcador, sin sumarle winners ni
  errores a nadie.
- **Código PADEL1**: el resumen incluye un código para retomar el partido en
  cualquier dispositivo, pegándolo en "Retomar".
- **Estadísticas por jugador**: winners, asistencias, errores y un score de
  contribución (2·W + 1·A − 1·EF − 2·UE − 1·FW), con gráfico de evolución.
- **N° / %**: al lado del filtro por set, un botón pasa la tabla de conteos a
  porcentaje sobre los puntos jugados en ese set (o en todo el partido), así se
  ve qué parte de los puntos terminó cada jugador con un winner, una asistencia
  o un error. El número crudo queda al lado, en chico.
- **Saque · Resto · Keypoints**: derivado del marcador, sin anotar nada extra.
  Keypoint = punto jugado con alguien ya en 40 (o a un punto de cerrar el
  tie-break), sin importar quién esté arriba.
- **Quién definió los puntos calientes**: dos tablas por jugador —keypoints y
  punto de oro— con cuántos cerró, cuántos ganó (winner) y cuántos entregó
  (error forzado o no), o sea su tasa de acierto y de error bajo presión.
- Diseño "planilla de torneo" en paleta pádel: verde bosque, verde césped y
  amarillo pelota. Mobile-first, botones grandes para usar con el pulgar.

## Estructura

| Archivo | Qué es |
|---|---|
| `index.html` | La app completa (HTML/CSS/JS vanilla, sin build) |
| `store.js` | Archivo local de partidos (localStorage) |
| `qrcodegen.js` | Generador de QR para el link del partido |
| `api/sync.js` | Compartir/seguir partidos sin login (Upstash) |
| `api/m.js` | Página del link compartido: meta tags con el marcador |
| `api/og.js` | Placa 1200×630 del partido para el preview |
| `api/_kv.js` | Acceso compartido al storage |
| `fonts/` | Anton + Space Mono para la placa (OFL) |
| `dev-server.mjs` | App + funciones en un puerto, con storage falso |

La app en sí no tiene dependencias ni build: es HTML, CSS y JS a mano. La única
dependencia (`@vercel/og`) la usan las funciones para dibujar la placa del
preview.

## Desarrollo

```bash
pnpm install
pnpm dev          # http://127.0.0.1:8815
```

`dev-server.mjs` levanta la app y las funciones en un mismo puerto, aplica los
mismos rewrites que `vercel.json` y usa un Upstash falso en memoria, así se
puede trabajar sin credenciales de ningún tipo. Corre los handlers reales de
`api/*.js`, no una imitación.

Para probar contra la base de verdad: `vercel dev`.

## Despliegue

Corre en Vercel, con deploy automático desde `main`. La rama `gh-pages` sirve
sólo para redirigir los links repartidos antes de la mudanza
(`gnrodo.github.io/scorepad/?s=…`), preservando el código del partido.
