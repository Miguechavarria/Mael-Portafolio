import type { Sequence } from '../lib/media';

// Secuencia que avanza con el scroll: la sección es alta y su escenario es sticky;
// el progreso dentro de la sección elige el fotograma (sprites) o mezcla dos imágenes.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => img.decode().catch(() => {}).then(() => ok(img));
    img.onerror = fail;
    img.src = src;
  });

const tc = (frame: number) => {
  const s = Math.floor(frame / 24);
  const p = (n: number) => String(n).padStart(2, '0');
  return `00:${p(Math.floor(s / 60))}:${p(s % 60)}:${p(frame % 24)}`;
};

export function initSequence(section: HTMLElement, external?: () => number) {
  const seq: Sequence = JSON.parse(section.dataset.seq!);
  const canvas = section.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const tcEl = section.querySelector<HTMLElement>('[data-tc]');
  const bar = section.querySelector<HTMLElement>('[data-progress]');
  const total = seq.type === 'sprite' ? seq.frames : seq.frames.length;
  const imgs: (HTMLImageElement | undefined)[] = [];
  let lo: HTMLImageElement | undefined;
  let last = -1;

  if (seq.type === 'sprite') { canvas.width = seq.fw; canvas.height = seq.fh; }
  else { canvas.width = Math.min(seq.w, 1600); canvas.height = Math.round((canvas.width * seq.h) / seq.w); }

  const contain = (img: HTMLImageElement, alpha: number) => {
    const s = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  };

  function draw(p: number, force = false) {
    const f = p * (total - 1);
    const key = seq.type === 'sprite' ? Math.round(f) : Math.round(f * 40); // imágenes: 40 pasos de mezcla
    if (key === last && !force) return;
    if (seq.type === 'sprite') {
      const i = Math.round(f);
      const per = seq.cols * seq.rows;
      const sheet = imgs[Math.floor(i / per)];
      if (sheet) {
        const k = i % per;
        ctx.drawImage(sheet, (k % seq.cols) * seq.fw, Math.floor(k / seq.cols) * seq.fh, seq.fw, seq.fh, 0, 0, seq.fw, seq.fh);
      } else if (lo) {
        const l = seq.lo;
        ctx.drawImage(lo, (i % l.cols) * l.fw, Math.floor(i / l.cols) * l.fh, l.fw, l.fh, 0, 0, seq.fw, seq.fh);
      } else return;
    } else {
      const i = Math.floor(f), t = Math.min(1, Math.max(0, (f - i - 0.55) / 0.45)); // pausa y luego fundido
      const a = imgs[i], b = imgs[i + 1];
      if (!a) return;
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0b0a09';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      contain(a, 1);
      if (b && t > 0.001) contain(b, t);
      ctx.globalAlpha = 1;
    }
    last = key;
    if (tcEl) tcEl.textContent = tc(Math.round(p * (total - 1) * (seq.type === 'sprite' ? 1 : 24)));
    if (bar) bar.style.transform = `scaleX(${p})`;
  }

  const progress = external ?? (() => {
    const r = section.getBoundingClientRect();
    const run = r.height - innerHeight;
    return run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0.5;
  });

  // Carga progresiva: primero la hoja de baja (o la 1.ª imagen), luego el resto en orden.
  async function fetchAll() {
    if (seq.type === 'sprite') {
      lo = await load(seq.lo.src);
      draw(progress(), true);
      for (const [i, s] of seq.sheets.entries()) { imgs[i] = await load(s); draw(progress(), true); }
    } else {
      for (const [i, s] of seq.frames.entries()) { imgs[i] = await load(s); if (i < 2) draw(progress(), true); }
      draw(progress(), true);
    }
  }

  let started = false;
  new IntersectionObserver((entries, io) => {
    if (entries.some((e) => e.isIntersecting) && !started) {
      started = true;
      io.disconnect();
      fetchAll().catch(() => section.classList.add('seq-failed'));
    }
  }, { rootMargin: '150% 0px' }).observe(section);

  return () => { if (started) draw(reduce.matches ? 0.5 : progress()); };
}
