import { clamp, ease, progressOf } from '../lib/motion';

// Origen del zoom = el punto más "dentro" de una letra: se dibuja la palabra en un canvas con la misma
// fuente y se toma el centro del tramo relleno más ancho de una fila (el trazo más grueso).
// El <text> vive dentro de <mask> (no se pinta): su caja sale de getBBox + la matriz de pantalla del SVG.
function holeOrigin(svg: SVGSVGElement, word: SVGTextElement) {
  const ctm = svg.getScreenCTM(), bb = word.getBBox(), m = svg.getBoundingClientRect();
  if (!ctm || !bb.width) return '';
  const s = ctm.a, left = ctm.e + bb.x * s, top = ctm.f + bb.y * s;
  const W = Math.round(bb.width * s), H = Math.round(bb.height * s);
  const base = ctm.f + word.y.baseVal[0].value * s - top; // línea base en coords del canvas
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const cs = getComputedStyle(word);
  const size = parseFloat(cs.fontSize) * s;
  g.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
  g.fontStretch = 'extra-condensed'; // ctx.font no acepta porcentajes de ancho
  // textLength estira los glifos al ancho de la caja: se replica escalando en x
  const text = word.textContent!;
  g.setTransform(W / g.measureText(text).width, 0, 0, 1, 0, 0);
  g.fillText(text, 0, base);
  const row = Math.round(base - size * 0.33), data = g.getImageData(0, row, W, 1).data;
  let best = [0, 0], start = -1;
  for (let x = 0; x <= W; x++) {
    const on = x < W && data[x * 4 + 3] > 128;
    if (on && start < 0) start = x;
    if (!on && start >= 0) { if (x - start > best[1] - best[0]) best = [start, x]; start = -1; }
  }
  return `${left - m.left + (best[0] + best[1]) / 2}px ${top - m.top + row}px`;
}

// Hero: el scroll escala el SVG (MAEL con agujeros) hasta que una letra llena la pantalla.
// Devuelve la tarea por fotograma de scroll, o null si la página no tiene hero.
export function initHero(hero: HTMLElement | null) {
  const mask = hero?.querySelector<SVGSVGElement>('[data-hero-mask]');
  if (!hero || !mask) return null;
  const copy = hero.querySelector<HTMLElement>('[data-hero-copy]');
  const measure = () => {
    // pantalla vertical: MA/EL apilado en un viewBox vertical para que la palabra sea grande
    const tall = innerHeight > innerWidth;
    hero.classList.toggle('tall', tall);
    mask.setAttribute('viewBox', tall ? '0 0 900 1600' : '0 0 1600 900');
    const word = mask.querySelector<SVGTextElement>(tall ? '.w-tall' : '.w-wide')!;
    const t = mask.style.transform;
    mask.style.transform = '';
    mask.style.transformOrigin = holeOrigin(mask, word);
    mask.style.transform = t;
  };
  document.fonts.ready.then(measure);
  addEventListener('resize', measure);
  return () => {
    const p = progressOf(hero);
    const z = ease(clamp((p - 0.08) / 0.8));
    mask.style.transform = `scale(${1 + z * z * 90})`;
    mask.style.opacity = String(1 - clamp((p - 0.85) / 0.1));
    if (copy) copy.style.opacity = String(1 - clamp(p / 0.18));
  };
}
