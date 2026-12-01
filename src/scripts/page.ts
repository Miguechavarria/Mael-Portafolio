import Lenis from 'lenis';
import './ink';
import { initSequence } from './sequence';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const root = document.documentElement;
if (reduce) root.classList.add('reduce');

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const p2 = (n: number) => String(n).padStart(2, '0');
// progreso 0..1 de una sección alta con escenario sticky
const progressOf = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
};

// Scroll suave con inercia (Lenis). Sin él con "reducir movimiento".
const lenis = reduce ? null : new Lenis({ autoRaf: true, anchors: true, lerp: 0.09 });

const tasks: (() => void)[] = [];

// ── Hero: el scroll escala el SVG (MAEL con agujeros) hasta que una letra llena la pantalla.
const hero = document.querySelector<HTMLElement>('[data-hero]');
const mask = document.querySelector<SVGSVGElement>('[data-hero-mask]');
const heroCopy = document.querySelector<HTMLElement>('[data-hero-copy]');
const heroVideo = hero?.querySelector('video');
if (reduce) heroVideo?.pause();
if (hero && mask && !reduce) {
  let word = mask.querySelector('text')!;
  let origin = '';
  const setOrigin = () => {
    // Origen del zoom = el punto más "dentro" de una letra: se dibuja MAEL en un canvas con la misma
    // fuente y se toma el centro del tramo relleno más ancho de la fila media (el trazo más grueso).
    // El <text> vive dentro de <mask> (no se pinta): su caja sale de getBBox + la matriz de pantalla del SVG.
    const ctm = mask.getScreenCTM(), bb = word.getBBox(), m = mask.getBoundingClientRect();
    if (!ctm || !bb.width) return;
    const s = ctm.a, bl = ctm.e + bb.x * s, bt = ctm.f + bb.y * s;
    const W = Math.round(bb.width * s), Hh = Math.round(bb.height * s);
    const base = ctm.f + word.y.baseVal[0].value * s - bt; // línea base en coords del canvas
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    const cs = getComputedStyle(word);
    g.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * s}px ${cs.fontFamily}`;
    g.fontStretch = 'extra-condensed'; // ctx.font no acepta porcentajes de ancho
    // textLength estira los glifos al ancho de la caja: se replica escalando en x
    const real = g.measureText(word.textContent!).width;
    g.setTransform(W / real, 0, 0, 1, 0, 0);
    g.fillText(word.textContent!, 0, base);
    const row = Math.round(base - parseFloat(cs.fontSize) * s * 0.33), data = g.getImageData(0, row, W, 1).data;
    let best = [0, 0], start = -1;
    for (let x = 0; x <= W; x++) {
      const on = x < W && data[x * 4 + 3] > 128;
      if (on && start < 0) start = x;
      if (!on && start >= 0) { if (x - start > best[1] - best[0]) best = [start, x]; start = -1; }
    }
    origin = `${bl - m.left + (best[0] + best[1]) / 2}px ${bt - m.top + row}px`;
    mask.style.transformOrigin = origin;
  };
  const measure = () => {
    // pantalla vertical: MA/EL apilado en un viewBox vertical para que la palabra sea grande
    const tall = innerHeight > innerWidth;
    hero.classList.toggle('tall', tall);
    mask.setAttribute('viewBox', tall ? '0 0 900 1600' : '0 0 1600 900');
    word = mask.querySelector<SVGTextElement>(tall ? '.w-tall' : '.w-wide')!;
    const t = mask.style.transform; mask.style.transform = ''; setOrigin(); mask.style.transform = t;
  };
  document.fonts.ready.then(measure);
  addEventListener('resize', measure);
  tasks.push(() => {
    const p = progressOf(hero);
    const z = ease(clamp((p - 0.08) / 0.8));
    mask.style.transform = `scale(${1 + z * z * 90})`;
    mask.style.opacity = String(1 - clamp((p - 0.85) / 0.1));
    if (heroCopy) heroCopy.style.opacity = String(1 - clamp(p / 0.18));
  });
}

// ── Teatro: un escenario fijo; el capítulo i ocupa [i, i+1) del progreso total.
const theatre = document.querySelector<HTMLElement>('[data-theatre]');
if (theatre) {
  const chapters = [...theatre.querySelectorAll<HTMLElement>('[data-chapter]')];
  const n = chapters.length;
  theatre.style.setProperty('--n', String(n));
  let active = -1;
  const players = chapters.map((ch, i) => {
    ch.style.setProperty('--c', ch.dataset.color!);
    ch.style.setProperty('--k', ch.dataset.inkColor!);
    return initSequence(ch, () => (reduce ? 0.5 : clamp(progressOf(theatre) * n - i)));
  });
  const title = chapters.map((c) => c.querySelector<HTMLElement>('[data-title]')!);
  const media = chapters.map((c) => c.querySelector<HTMLElement>('.chapter-media')!);
  if (!reduce) tasks.push(() => {
    const P = progressOf(theatre) * n;
    const cur = Math.min(n - 1, Math.floor(P));
    chapters.forEach((ch, i) => {
      const t = P - i;
      // entrada como tinta: círculo desde el centro durante el último 22 % del capítulo anterior
      const r = i === 0 ? 1 : ease(clamp((t + 0.22) / 0.22));
      ch.style.clipPath = r >= 1 ? 'none' : `circle(${r * 75}vmax at 50% 55%)`;
      ch.style.visibility = r > 0 ? 'visible' : 'hidden';
      if (r > 0 && t < 1.05) {
        const lt = clamp(t);
        title[i].style.transform = `translate3d(${(0.5 - lt) * 40}vw, 0, 0)`;
        media[i].style.transform = `translate3d(0, ${(0.5 - lt) * 6}vh, 0) scale(${1.06 - lt * 0.08})`;
        players[i]();
      }
    });
    if (P >= 0 && P < n) root.style.setProperty('--bar-ink', chapters[cur].dataset.inkColor!);
    if (cur !== active) {
      active = cur;
      chapters.forEach((ch, i) => { ch.inert = i !== cur; });
    }
  });
  else players.forEach((u) => u());
}

// ── Archivo: carrusel 3D solo en escritorio con WebGL; si no, queda la lista horizontal.
const archive = document.querySelector<HTMLElement>('[data-archive]');
const host = archive?.querySelector<HTMLElement>('[data-carousel]');
const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (archive && host && !reduce && gl && fine && innerWidth >= 900) {
  let progress = 0;
  tasks.push(() => { progress = progressOf(archive); });
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    import('./carousel').then((m) => m.initCarousel(host, archive, () => progress)).catch(() => archive.classList.remove('has-3d'));
    archive.classList.add('has-3d');
  }, { rootMargin: '100% 0px' }).observe(archive);
}

// ── Cabecera de caso con el color del proyecto (CSSOM: la CSP no permite style en línea).
document.querySelectorAll<HTMLElement>('[data-color]:not([data-chapter])').forEach((el) => {
  el.style.setProperty('--c', el.dataset.color!);
  el.style.setProperty('--k', el.dataset.inkColor!);
});

// ── La barra toma el color de lo que tiene debajo.
const caseHead = document.querySelector<HTMLElement>('.case-head');
tasks.push(() => {
  const under = (el?: HTMLElement | null) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; };
  if (under(hero)) root.style.setProperty('--bar-ink', '#f3ecdf');
  else if (under(caseHead)) root.style.setProperty('--bar-ink', caseHead!.dataset.inkColor!);
  else if (!under(theatre)) root.style.removeProperty('--bar-ink');
});

// ── Timecode de la barra + bucle único.
const pageTc = document.querySelector('[data-page-tc]');
function tick() {
  for (const t of tasks) t();
  if (pageTc) {
    const f = Math.floor(scrollY / 8), s = Math.floor(f / 24);
    pageTc.textContent = `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}:${p2(f % 24)}`;
  }
}
if (lenis) lenis.on('scroll', tick); else addEventListener('scroll', () => requestAnimationFrame(tick), { passive: true });
addEventListener('resize', tick, { passive: true });
tick();

// ── Cursor contextual ("Ver", "Play") solo con puntero fino.
if (fine && !reduce) import('./cursor').then((m) => m.initCursor());

// ── Video con sonido en <dialog>: el src se asigna solo al abrir.
const dialog = document.querySelector<HTMLDialogElement>('[data-player]');
const video = dialog?.querySelector('video');
document.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLElement>('[data-play]');
  if (!btn || !dialog || !video) return;
  video.poster = btn.dataset.poster ?? '';
  video.src = btn.dataset.play!;
  dialog.querySelector('[data-player-title]')!.textContent = btn.dataset.title ?? '';
  lenis?.stop();
  dialog.showModal();
  video.play().catch(() => {});
});
dialog?.addEventListener('close', () => { video!.pause(); video!.removeAttribute('src'); video!.load(); lenis?.start(); });
dialog?.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());

// ── Copiar correo.
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) =>
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy!); b.textContent = 'Copiado ✓'; }
    catch { b.textContent = b.dataset.copy!; }
    setTimeout(() => (b.textContent = 'Copiar correo'), 2400);
  }),
);

// ── Formulario: POST a la función serverless; si no está configurada, remite al correo.
const form = document.querySelector<HTMLFormElement>('[data-contact]');
form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = form.querySelector<HTMLElement>('[data-status]')!;
  const btn = form.querySelector('button')!;
  btn.disabled = true;
  status.textContent = 'Enviando…';
  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { form.reset(); status.textContent = 'Gracias. Te respondo pronto.'; }
    else if (res.status === 422 && data.errors) status.textContent = Object.values(data.errors).join(' ');
    else throw new Error();
  } catch {
    status.textContent = `No se pudo enviar. Escríbeme a ${form.dataset.mail}.`;
  } finally { btn.disabled = false; }
});
