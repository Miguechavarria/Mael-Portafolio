# Mael — portafolio

Este es el sitio estático (Astro) del portafolio. Tiene una tira de película 3D en el hero (three.js, se carga solo en escritorio) y secuencias que avanzan con el scroll (sprites WebP en canvas).

## Comandos
- `npm run dev`: abre el servidor local.
- `npm run media`: genera los medios de los proyectos nuevos. Con `-- --force` los regenera todos; con `-- <slug>` regenera uno solo.
- `npm run build` y `npm run preview`: compilan el sitio y sirven `dist/` en local.
- `npm test`: corre los tests de la función del formulario.

## Agregar un proyecto
1. Pon sus imágenes y videos en `../behance/<carpeta>/`. Los videos tienen que llamarse `NN-video.mp4`; si existe `NN-poster.jpg`, se ignora.
2. Crea el archivo `src/content/projects/<slug>.md`, con el mismo frontmatter que los demás: `title`, `order`, `featured`, `year`, `client`, `role`, `tools`, `summary` y `media.dir`. Debajo van las secciones Reto, Proceso y Resultado.
3. Corre `npm run media -- <slug>`. Si el proyecto es `featured: true`, después corre `npm run media -- --force` para regenerar la tira del hero.

## Seguridad
- No hay secretos en el cliente. El formulario envía un POST a `functions/api/contact.js` (Cloudflare Pages Function), que valida en el servidor y lee `RESEND_API_KEY`, `CONTACT_TO` y `CONTACT_FROM` de las variables de entorno (ver `.env.example`).
- `public/_headers` trae la CSP estricta (sin inline) y los headers de seguridad. GitHub Pages no los aplica, así que conviene publicar en Cloudflare Pages o Netlify.
- Antes de publicar, crea en Cloudflare una regla de rate limiting para `/api/contact` (por ejemplo, 5 por minuto por IP; el plan gratis incluye una regla). La función no guarda estado, así que no puede limitar sola. Hoy la protegen el honeypot, el chequeo de `Origin`, el límite de 10 KB y la validación.
