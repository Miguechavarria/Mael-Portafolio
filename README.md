# Mael — portafolio

Sitio estático (Astro) del portafolio de Miguel Echavarría. Publicado en GitHub Pages: https://miguechavarria.github.io/Mael-Portafolio/

## Cómo está armado
- `src/content/projects/*.md`: un archivo por proyecto (los datos y el texto del caso). Los destacados (`featured: true`) son los capítulos del inicio.
- `src/data/media/*.json`: manifiesto de medios de cada proyecto, generado por `npm run media`. No se edita a mano.
- `src/scripts/`: un módulo por parte de la página.
  - `page.ts` es la entrada: arma todo y corre las tareas del scroll en un solo bucle (Lenis).
  - `hero.ts`: zoom por la letra de MAEL.
  - `theatre.ts`: capítulos y transiciones de cámara (`liquid`, `dolly`, `pan`, `orbit`, en ese orden).
  - `sequence.ts`: imágenes que se funden solas.
  - `metaballs.ts`: formas en semitono.
  - `carousel.ts`: archivo 3D con three.js, solo en escritorio.
  - `player.ts`, `cursor.ts` e `ink.ts`: video con sonido, cursor y modo oscuro.
- `src/lib/`: utilidades compartidas (`motion.ts`) y lectura de medios (`media.ts`).

## Comandos
- `npm run dev`: abre el servidor local.
- `npm run check`: revisa los tipos (TypeScript y Astro).
- `npm test`: corre los tests de la función del formulario.
- `npm run build` y `npm run preview`: compilan el sitio y sirven `dist/` en local.
- `npm run media`: genera los medios de los proyectos nuevos desde `../behance/<carpeta>/`. Con `-- --force` los regenera todos; con `-- <slug>` regenera uno solo.
  - Imágenes: galería WebP.
  - Videos: MP4 + póster y un loop mudo para el capítulo.
  - Sin videos: la secuencia de imágenes del capítulo.
- `npm run hero-reel`: rehace el video que se ve dentro de las letras del hero.

## Agregar un proyecto
1. Pon sus imágenes y videos en `../behance/<carpeta>/`. Los videos tienen que llamarse `NN-video.mp4`.
2. Crea `src/content/projects/<slug>.md`. Copia el frontmatter de otro proyecto y ajusta los campos:
   - Obligatorios: `title`, `order`, `featured`, `year`, `client`, `role`, `tools`, `summary`, `color`, `ink` y `media.dir`.
   - Opcionales:
     - `accents`: colores de las formas y de la transición líquida.
     - `logo`: archivo en `public/logos/`, blanco sobre transparente.
     - `quote`: frase; lo que va entre `*asteriscos*` sale en énfasis.
     - `motif: metaballs`: fondo animado del capítulo.
   - Debajo del frontmatter van las secciones Reto, Proceso y Resultado.
3. Corre `npm run media -- <slug>`.

Los archivos hechos a mano (como los logos) van en `public/logos/`, nunca en `public/media/<slug>/`, porque `npm run media` borra y regenera esa carpeta.

## Publicar
1. `npm run check && npm test && npm run build`.
2. Copia `dist/` (sin `_headers`) en un clon de la rama `main` del repo `Miguechavarria/Mael-Portafolio`. Ese clon debe tener `.nojekyll`.
3. Haz commit y push de `main`. Sube el código fuente a la rama `fuente`.

## Seguridad
- No hay secretos en el cliente.
- La CSP va en un `<meta>`, porque GitHub Pages no permite headers. No hay estilos ni scripts en línea; los valores dinámicos se ponen por CSSOM.
- `public/_headers` tiene la versión con headers reales para Cloudflare Pages o Netlify.
- El formulario de contacto está apagado en GitHub Pages, porque no ejecuta funciones; hoy el contacto es por correo.
  - Para reactivarlo hay que pasar a Cloudflare Pages. La función ya está lista en `functions/api/contact.js`, con tests.
  - Valida en el servidor y lee `RESEND_API_KEY`, `CONTACT_TO` y `CONTACT_FROM` de las variables de entorno (ver `.env.example`).
  - En ese caso, crea una regla de rate limiting para `/api/contact` (por ejemplo, 5 por minuto por IP).
