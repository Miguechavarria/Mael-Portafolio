export type Img = { src: string; w: number; h: number };
export type Sequence = { frames: string[]; w: number; h: number }; // imágenes que se funden en el capítulo
// Proyectos con video traen `loop` (clip mudo del capítulo); los demás, `sequence`.
export type Media = { gallery: Img[]; videos: (Img & { poster: string; dur: number })[]; cover: Img; loop?: Img & { poster: string }; sequence?: Sequence };

// Prefijo de la base del sitio (p. ej. /Mael-Portafolio) para rutas absolutas de /public.
export const u = (p: string) => import.meta.env.BASE_URL.replace(/\/$/, '') + p;
const withBase = (v: unknown): any =>
  typeof v === 'string' ? (v.startsWith('/') ? u(v) : v) : Array.isArray(v) ? v.map(withBase) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withBase(x)])) : v;

const all = import.meta.glob<Media>('../data/media/*.json', { eager: true, import: 'default' });

export function mediaFor(slug: string): Media {
  const m = all[`../data/media/${slug}.json`];
  if (!m) throw new Error(`Faltan los medios de "${slug}": corre npm run media`);
  return withBase(m);
}
