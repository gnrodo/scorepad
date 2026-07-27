# gh-pages — solo redirección

ScorePad vive en **https://scorepad-ar.vercel.app**. Esta rama existe con un
único propósito: que los links repartidos antes de la mudanza —los de la forma
`gnrodo.github.io/scorepad/?s=PAD-XXXXXX`— sigan abriendo el partido correcto.

`index.html` y `404.html` son la misma página: reenvían al dominio nuevo
**preservando el query string y el hash**, así el `?s=CÓDIGO` llega intacto y el
partido se abre igual que siempre. El `404.html` cubre cualquier ruta profunda
que alguien tenga guardada.

No borrar esta rama ni desactivar Pages: los links viejos siguen circulando por
WhatsApp y la gente vuelve a abrirlos.

El código de la app está en `main`.
