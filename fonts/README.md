# Fuentes de la placa del preview

Las usa `api/og.js` para dibujar la imagen que aparece al compartir un partido.
Van versionadas en el repo (en vez de bajarse en runtime) porque el crawler de
WhatsApp abandona el preview a los ~10 segundos: un fetch de más a un tercero en
ese camino es riesgo puro a cambio de nada.

| Archivo | Familia | Origen | Licencia |
|---|---|---|---|
| `Anton-Regular.ttf` | Anton | [Google Fonts](https://fonts.google.com/specimen/Anton) | SIL Open Font License 1.1 |
| `SpaceMono-Bold.ttf` | Space Mono 700 | [Google Fonts](https://fonts.google.com/specimen/Space+Mono) | SIL Open Font License 1.1 |

Ambas son las mismas que usa la app, así que la placa y la pantalla de juego se
ven de la misma familia.

La OFL permite redistribuirlas dentro del proyecto. Texto completo de la
licencia: <https://openfontlicense.org/>

`@vercel/og` solo lee `ttf`, `otf` y `woff` — **woff2 no está soportado**, así
que si alguna vez hay que reemplazarlas, bajar el `.ttf` (la URL que devuelve
`fonts.googleapis.com/css2` cuando se pide sin User-Agent de navegador moderno).
