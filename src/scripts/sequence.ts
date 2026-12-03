import type { Sequence } from '../lib/media';
import { timecode } from '../lib/motion';

// Imágenes en un canvas que pasan solas: el progreso 0..1 (lo da quien llama, aquí el tiempo) elige la imagen
// y la mezcla con la siguiente; va en bucle (la última se funde con la primera).
const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => img.decode().catch(() => {}).then(() => ok(img));
    img.onerror = fail;
    img.src = src;
  });

const STEPS = 40; // pasos de mezcla por imagen (evita redibujar si no cambió nada)

export function initSequence(section: HTMLElement, progress: () => number) {
  const seq: Sequence = JSON.parse(section.dataset.seq!);
  const canvas = section.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const tcEl = section.querySelector<HTMLElement>('[data-tc]');
  const total = seq.frames.length;
  const imgs: (HTMLImageElement | undefined)[] = [];
  let last = -1;

  canvas.width = Math.min(seq.w, 1600);
  canvas.height = Math.round((canvas.width * seq.h) / seq.w);

  const contain = (img: HTMLImageElement, alpha: number) => {
    const s = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  };

  function draw(p: number, force = false) {
    const f = (p % 1) * total;
    const key = Math.round(f * STEPS);
    if (key === last && !force) return;
    const i = Math.floor(f), t = Math.min(1, Math.max(0, (f - i - 0.55) / 0.45)); // pausa y luego fundido
    const a = imgs[i], b = imgs[(i + 1) % total];
    if (!a) return;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0b0a09';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    contain(a, 1);
    if (b && t > 0.001) contain(b, t);
    ctx.globalAlpha = 1;
    last = key;
    if (tcEl) tcEl.textContent = timecode(Math.round(f * 24));
  }

  // Carga progresiva: las dos primeras se pintan apenas llegan, el resto en orden.
  async function fetchAll() {
    for (const [i, s] of seq.frames.entries()) { imgs[i] = await load(s); if (i < 2) draw(progress(), true); }
    draw(progress(), true);
  }

  let started = false;
  new IntersectionObserver((entries, io) => {
    if (entries.some((e) => e.isIntersecting) && !started) {
      started = true;
      io.disconnect();
      fetchAll().catch(() => {}); // si una imagen falla, se queda con las que cargaron
    }
  }, { rootMargin: '150% 0px' }).observe(section);

  return () => { if (started) draw(progress()); };
}
