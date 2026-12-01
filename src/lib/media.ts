export type Img = { src: string; w: number; h: number };
export type Sequence =
  | { type: 'sprite'; frames: number; fw: number; fh: number; cols: number; rows: number; sheets: string[]; lo: { src: string; fw: number; fh: number; cols: number } }
  | { type: 'images'; frames: string[]; w: number; h: number };
export type Media = { gallery: Img[]; videos: (Img & { poster: string; dur: number })[]; sequence: Sequence; cover: Img };

const all = import.meta.glob<Media>('../data/media/*.json', { eager: true, import: 'default' });

export function mediaFor(slug: string): Media {
  const m = all[`../data/media/${slug}.json`];
  if (!m) throw new Error(`Faltan los medios de "${slug}": corre npm run media`);
  return m;
}
