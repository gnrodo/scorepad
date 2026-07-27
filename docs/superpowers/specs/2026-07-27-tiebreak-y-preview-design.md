# ScorePad — Saque en tie-break + preview del link compartido

**Fecha:** 2026-07-27
**Rama:** `worktree-tb-y-preview` (base `10677e2`, que es producción)
**Estado:** diseño aprobado por Rodo, pendiente de implementación

Dos cambios independientes que se entregan en ese orden, con un gate de
verificación entre medio.

---

## Bloque A — El saque no rota en el tie-break

### Problema

Durante el tie-break el tablero muestra siempre al mismo sacador. La rotación
oficial (el primero saca 1 punto, después cada uno saca 2 siguiendo el mismo
orden) no se refleja en ningún lado de la pantalla de juego.

### Causa raíz

`awardPoint()` (`index.html:1004`) ramifica en `M.inTB` y sale sin tocar el
anillo de saque:

```js
if (M.inTB) {
  M.pts[w] += 1;
  if (M.pts[w] >= M.tbTarget && M.pts[w] - M.pts[l] >= 2) winTiebreak(w);
  return;                    // <- nunca avanza el sacador
}
```

`advanceServer()` solo se llama al cerrar un game (`winGame`) o al cerrar el
tie-break (`winTiebreak`). Por eso `M.ringIdx` queda clavado durante todo el TB
en el slot del sacador que entró, y `currentServer()` devuelve siempre a esa
persona.

La rotación correcta **ya está implementada** en el archivo, dentro de
`annotateLog()` (`index.html:1312`), que es lo que alimenta el panel
"Saque · Resto · Keypoints":

```js
function serverNow() {
  if (inTB) {
    const turn = Math.floor((tbK + 1) / 2);
    return ring[(ringIdx + turn) % 4];
  }
  return ring[ringIdx];
}
```

O sea: el panel de estadísticas atribuye bien cada punto del tie-break, y el
tablero en vivo no. Hay dos verdades distintas en la misma pantalla.

### Decisión de diseño: derivar, no mutar

Se descartó la solución obvia (llamar a `advanceServer()` cada 2 puntos dentro
de `awardPoint`) porque obliga a tocar tres cosas más:

- `winTiebreak()` tendría que "rebobinar" `ringIdx` al valor de entrada del TB
  para que el primer game del set siguiente le toque al que corresponde;
- el Deshacer tendría que restaurar el `ringIdx` de cada punto;
- la fórmula quedaría duplicada y libre de divergir respecto de `annotateLog()`.

En cambio, **`M.ringIdx` no se toca durante el tie-break**: queda apuntando al
slot del sacador del *primer* punto del TB, y el slot efectivo se deriva de los
puntos jugados, con la misma fórmula que ya usa `annotateLog`:

```js
/* Turno de saque dentro del tie-break: el primero saca 1 punto y después
   cada uno saca 2, siguiendo la rotación. */
function tbTurn() {
  return Math.floor((M.pts[0] + M.pts[1] + 1) / 2);
}

function currentServer() {
  const idx = M.inTB ? (M.ringIdx + tbTurn()) % 4 : M.ringIdx;
  const s = M.serveRing[idx];
  return s == null ? null : s;
}
```

Con anillo `[A,B,C,D]` y `ringIdx = 0` al entrar al TB, la secuencia por punto
queda: **A · B B · C C · D D · A A · B B …**

### Por qué esto es seguro

| Camino | Efecto |
|---|---|
| **Deshacer** | Sin cambios. El turno se deriva de `M.pts`, que el snapshot ya guarda y restaura. |
| **Cierre del TB** | Sin cambios. `winTiebreak()` ya hace `advanceServer()` sobre el `ringIdx` base, así que el primer game del set siguiente lo saca el siguiente en la rotación — que es el que restaba cuando arrancó el TB. Regla oficial. |
| **Panel Keypoints** | Pasa a coincidir exacto con el tablero: misma fórmula, una sola verdad. |
| **Partidos guardados / espectador** | Sin cambios. El estado se reconstruye re-jugando el log, y el turno sale de los puntos resultantes. |
| **Súper tie-break decisivo** | Igual: `maybeStartDeciderTB()` corre después de `advanceServer()`, así que el `ringIdx` base ya es el correcto. |
| **`EDIT` dentro del TB** | El turno se recalcula desde los puntos nuevos. Es el comportamiento deseado: si corregís el marcador del TB, el sacador se acomoda solo. |

### Lo que sí hay que ajustar

Varios lugares asumen que `M.ringIdx` es el slot que se está jugando. Bajo el
fix eso deja de ser cierto dentro del tie-break. El slot efectivo se centraliza
en un helper, `serveSlot()`, y lo usan todos:

1. **Cambio de saque a mano** — bloque `SERVE` de `applyPoint()`. Hacía
   `ringSetServer(M.serveRing, M.ringIdx, s)`; con el slot crudo, elegir sacador
   en pleno tie-break escribe en la posición equivocada y descoloca los turnos
   siguientes.
2. **Prompt "¿quién saca?"** — `renderServePrompt()` y su guard, por lo mismo.
3. **`annotateLog()`** — resultó que sí hay que tocarlo, en dos puntos que
   aparecieron al mapear el archivo:
   - su rama `SERVE` también usaba el `ringIdx` crudo, así que el mismo bug del
     punto 1 se reproducía en el replay: al retomar el partido o al mirarlo de
     espectador, las estadísticas de saque salían corridas;
   - llevaba un contador propio, `tbK`, que la rama `EDIT` **no** actualizaba.
     Con el fix el tablero deriva de `pts` y el panel derivaba de `tbK`: después
     de cualquier ajuste ✎ dentro de un tie-break, los dos atribuían el saque a
     jugadores distintos. Se eliminó `tbK` y se deriva de `pts[0]+pts[1]`, así
     queda **una sola fórmula en todo el archivo**.

### Efecto colateral en el modal ✎

Con el turno derivado de los puntos, corregir el marcador de un tie-break mueve
el sacador. El modal calculaba `serveChanged` contra el sacador de *antes* de la
edición y aplicaba el `SERVE` primero, así que tocar los games le cambiaba a la
persona el saque sin pedirlo — y contra lo que el propio modal le mostraba.

Ahora el orden es: aplicar el marcador, y recién entonces comparar el sacador
elegido contra el que queda. Lo que el modal muestra es lo que queda.

### Verificación

Casos a probar en el navegador, con el partido real y con logs sintéticos:

1. TB normal (6-6): la secuencia de sacadores es A · BB · CC · DD · AA · BB.
2. Súper tie-break decisivo (1-1 con `superTB`): misma secuencia.
3. Deshacer un punto dentro del TB: el sacador vuelve al del punto anterior.
4. Deshacer el punto que cerró el TB: vuelve a modo TB con el sacador correcto.
5. `EDIT` del marcador dentro del TB.
6. Cambio de saque a mano dentro del TB.
7. Partido guardado retomado a mitad de TB.
8. Espectador siguiendo un TB en vivo.
9. El sacador del tablero coincide con el del panel Keypoints en todos los casos.

---

## Bloque B — Preview del link con el resultado

### Problema

Al compartir un partido por WhatsApp, el card de preview muestra el texto
genérico del sitio ("Anotá tu partido de pádel…") en vez del resultado.

### Restricción de origen

El link es `gnrodo.github.io/scorepad/?s=PAD-XXXXXX` y GitHub Pages es
estático: sirve siempre el mismo `index.html` con los mismos meta tags. El
crawler de WhatsApp no ejecuta JavaScript, así que **no existe forma** de tener
un preview por partido desde Pages. El preview dinámico requiere que la URL
compartida la sirva algo que corra código.

### Decisión: migrar la app entera a Vercel

Rodo pidió además poder compartir la app con más gente, así que en vez de un
backend suelto se unifica todo en un solo proyecto.

**Proyecto Vercel:** se renombra el proyecto existente `scorepad-sync` →
`scorepad` y se lo linkea al repo `gnrodo/scorepad` (deploy automático desde
`main`). Renombrar en vez de crear uno nuevo es deliberado: las variables de
entorno de Upstash quedan intactas —no hay que leerlas ni volver a cargarlas— y
todos los códigos `PAD-XXXXXX` ya repartidos siguen resolviendo contra la misma
base.

**Dominio:** `scorepad-ar.vercel.app`. La primera opción, el `scorepad` pelado,
resultó estar tomada por otro usuario de Vercel: los subdominios `.vercel.app`
son globales, no por cuenta. Si más adelante Rodo registra `scorepad.ar` en
NIC.ar, se agrega al mismo proyecto sin rehacer nada.

`scorepad-sync.vercel.app` **sobrevivió al rename** y sigue apuntando al mismo
proyecto, así que los links viejos y la app que hoy vive en Pages no se rompen
en ningún momento. La ventana de riesgo que preocupaba resultó no existir.

### Estructura del repo

```
gnrodo/scorepad/
├── index.html  store.js  qrcodegen.js   la app, servida como estático
├── api/
│   ├── _kv.js       acceso compartido a Upstash (el _ lo excluye de las rutas)
│   ├── sync.js      movido desde ~/github/scorepad-sync (queda versionado)
│   ├── m.js         NUEVO — página de preview: OG tags + redirect
│   └── og.js        NUEVO — placa PNG 1200×630
├── fonts/           Anton + Space Mono (licencia OFL, redistribuibles)
├── dev-server.mjs   `pnpm dev`: app + funciones en un puerto, Upstash falso
├── vercel.json      rewrites de /m/:code y /m/:code/og.png
└── package.json     + @vercel/og
```

`api/sync.js` se mueve **sin cambios funcionales**: solo suma el origen nuevo a
`ALLOWED_ORIGINS` (el CORS con `gnrodo.github.io` se mantiene mientras Pages
siga vivo) y pasa a usar `_kv.js` en vez de su copia de la conexión a Upstash.

**Desarrollo local:** el `mock-server.cjs` suelto ya no tiene sentido —
existía porque el frontend vivía en Pages y el backend aparte. Lo reemplaza
`dev-server.mjs`, que levanta app y funciones en un mismo puerto, aplica los
mismos rewrites que `vercel.json` y usa un Upstash falso en memoria. Corre los
handlers reales de `api/*.js`, así que lo que se prueba es lo que se despliega,
y no hacen falta credenciales de ningún tipo.

### Flujo del link compartido

1. El botón Compartir copia `https://scorepad-ar.vercel.app/m/PAD-XXXXXX?v=87`.
2. El crawler de WhatsApp pide esa URL. `api/m.js` lee el partido de Upstash y
   devuelve un HTML mínimo con los meta tags de Open Graph.
3. Una persona que abre el link recibe **el mismo HTML**, que la manda a
   `/?s=PAD-XXXXXX` con un `location.replace` en el `<head>`.
4. `og:image` apunta a `/m/PAD-XXXXXX/og.png?v=87`, que dibuja la placa.

Se le sirve lo mismo a todo el mundo en vez de redirigir a las personas por
User-Agent: cualquier crawler que no esté en la lista —y las listas siempre
quedan viejas— igual se lleva los tags, y la persona no nota la diferencia
porque el redirect corre antes de que se pinte nada. Tampoco se usa un 3xx: no
está documentado si el crawler de WhatsApp sigue redirects, y cada salto se come
parte de los ~10 segundos que le da al preview antes de rendirse.

El parámetro `v` es la cantidad de puntos jugados. No cumple ninguna función en
la app: existe solo para que la URL cambie a medida que avanza el partido, de
modo que WhatsApp —que cachea el preview por URL— vuelva a scrapear y el card
salga fresco cada vez que se comparte.

### El marcador no se recalcula en el backend

`api/og.js` y `api/m.js` **no replican el motor de puntuación**. El frontend ya
tiene el marcador calculado, así que lo empuja junto con el log: se agrega un
campo `m` al objeto que devuelve `currentPayload()`.

```js
m: {
  a: "RODO / NACHO",              // teamLabel(0)
  b: "SEBA / MARTIN",             // teamLabel(1)
  s: [[6,4,0], [4,6,0], [11,9,2]],// columnas: [gamesA, gamesB, flag]
                                  // flag: 0 normal · 1 tie-break · 2 súper TB
  tb: [5,3],                      // puntos del TB en curso, o null
  f: true,                        // partido terminado
  w: 0,                           // pareja ganadora (0|1) o null
  t: 1753574400000,               // timestamp del último punto
  p: 87                           // puntos jugados (alimenta el ?v=)
}
```

Las columnas son los sets de `M.setHistory` más el set en curso si el partido no
terminó. **Sets siempre en columnas, nunca la suma de games** — regla dura del
proyecto, y la placa la respeta.

El motivo de esta separación es concreto: si el backend recalculara el marcador,
la próxima regla que se toque (un peso nuevo, un formato nuevo) haría que la
placa y el partido real digan cosas distintas, y nadie se enteraría hasta que un
amigo abriera el link. Con el marcador viajando en el payload hay una sola
fuente de verdad.

**Compatibilidad hacia atrás:** los partidos guardados antes de este cambio no
tienen `m`. En ese caso `api/m.js` cae al título genérico y `api/og.js` dibuja
una placa neutra con el logo. Nada se rompe; el preview simplemente no tiene el
resultado hasta que el dueño vuelva a compartir el partido.

### La placa

1200×630, estética Planilla: papel `#f3f4ea`, tinta verde bosque `#132f21`,
amarillo pelota `#e9c918` para el ganador. Anton para nombres y números, Space
Mono para etiquetas, cargadas desde `fonts/` del propio repo (y no de Google en
runtime: un fetch de más adentro de esos 10 segundos es riesgo a cambio de nada).

```
┌────────────────────────────────────────────────┐
│ SCOREPAD                     PARTIDO TERMINADO │
│                                                │
│                      SET 1  SET 2  SÚPER TB    │
│  RODO / NACHO  ─ ─ ─  [7]    [0]     [11]  GANÓ│
│  SEBA / MARTIN ─ ─ ─  [6]    [6]     [4]       │
│                                                │
│  27 jul                    scorepad-ar.vercel.app │
└────────────────────────────────────────────────┘
```

Detalles que salieron de mirar los renders reales:

- **Encabezados de columna.** Sin ellos no se distingue un 6-6 de un tie-break.
- **El tie-break en curso es una columna propia**, no una nota al pie: es lo más
  vivo del partido en ese momento. El set que se está jugando va con borde
  punteado; los cerrados, sólido, y el ganado en negativo.
- **Guía de planilla** entre el nombre y el marcador, a la altura de la base del
  renglón. Satori solo entiende `solid` y `dashed`: un `dotted` **revienta el
  render entero** con un error de CSS.
- **El ganador se marca con un sello "GANÓ"**, el mismo badge amarillo torcido
  que usa el tablero para "Tie-break". La primera versión usaba un ✦, pero ese
  glifo no está en Anton y satori salía a buscarlo a Google en pleno render —
  fetch que fallaba con 400 en cada placa.
- **El `Cache-Control` se arma rehaciendo la `Response`.** Pasarle `headers` al
  `ImageResponse` **suma** al header propio del paquete en vez de pisarlo, y la
  placa terminaba saliendo con `immutable, max-age=31536000` adelante: un año de
  caché sobre una imagen cuyo contenido cambia con el partido.

Pesa ~50 KB, bien por debajo de los 600 KB que admite WhatsApp.

Título y descripción del card:

- **Terminado:** `RODO / NACHO 6-4 4-6 11-9 SEBA / MARTIN` ·
  "Partido terminado — ganó RODO / NACHO"
- **En juego:** `RODO / NACHO 6-4 3-2 SEBA / MARTIN` ·
  "En juego — seguilo punto a punto"

### GitHub Pages

Una vez verificado el sitio nuevo, la fuente de Pages pasa de `main` a una rama
`gh-pages` que contiene solo un `index.html` de redirección, preservando el
query string:

```js
location.replace("https://scorepad-ar.vercel.app/" + location.search + location.hash);
```

Así todos los links `gnrodo.github.io/scorepad/?s=PAD-XXXXXX` ya repartidos
aterrizan en el sitio nuevo, funcionando, y queda una sola URL canónica.

### La ventana del rename: no existió

Se anticipaba que al renombrar el proyecto `scorepad-sync.vercel.app` dejaría de
resolver, y la app que vive en Pages lo usa como backend. En la práctica Vercel
**mantuvo el dominio anterior asignado al proyecto renombrado**, así que los
links viejos y el Pages actual siguen funcionando sin interrupción. No hubo que
mitigar nada.

---

## Orden de entrega

Cada paso se verifica antes de pasar al siguiente. **Nada se commitea, pushea ni
deploya sin OK explícito de Rodo** (regla dura del proyecto).

1. ✅ Bloque A — fix del tie-break. Verificado en el navegador contra partidos
   reales: rotación `A·BB·CC·DD·AA` en tie-break normal y en súper tie-break,
   deshacer dentro y al cierre del TB, ajuste ✎ del marcador, cambio de saque a
   mano, round-trip de guardar/retomar, modo espectador, y el caso degenerado de
   no contestar nunca el prompt de saque. En todos, el sacador del tablero
   coincide con el que atribuye el panel Keypoints.
2. ✅ Bloque B — código del preview. Verificado con `dev-server.mjs`: partido
   jugado → compartir → link `/m/PAD-XXXXXX?v=84` → card con el marcador →
   placa PNG → redirect al espectador con el partido cargado.
3. ⏳ Migración a Vercel — rename del proyecto y link al repo. **Pendiente de OK.**
4. ⏳ Card real en WhatsApp — solo se puede comprobar contra el dominio de
   producción (ver abajo).
5. ⏳ Redirección de Pages, al final.

### Al probar el preview: no sirve un deployment de preview

Con Deployment Protection activada —que es el default— las URLs de preview de
Vercel piden autenticación, así que el crawler de WhatsApp recibe la pantalla de
login en vez del HTML. El card hay que probarlo contra el dominio de producción,
o desactivando la protección un rato.

Conviene además probar desde dos teléfonos distintos: el preview lo genera el
dispositivo que envía, y un resultado raro en uno solo no significa que esté roto.
