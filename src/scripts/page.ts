import Lenis from 'lenis';
import './ink';
import { initSequence } from './sequence';
import { halftone } from './metaballs';

// No se usa prefers-reduced-motion: Windows lo activa al apagar 'Efectos de animación' y dejaba
// el sitio sin nada. Todo el movimiento va atado al scroll del usuario, no corre solo.
const fine = matchMedia('(pointer: fine)').matches;
const root = document.documentElement;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const p2 = (n: number) => String(n).padStart(2, '0');
// progreso 0..1 de una sección alta con escenario sticky
const progressOf = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
};

// Scroll suave con inercia (Lenis). Sin él con "reducir movimiento".
const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.09 });

const tasks: (() => void)[] = [];

// Origen del zoom = el punto más "dentro" de una letra: se dibuja la palabra en un canvas con la misma
// fuente y se toma el centro del tramo relleno más ancho de una fila (el trazo más grueso).
// El <text> vive dentro de <mask> (no se pinta): su caja sale de getBBox + la matriz de pantalla del SVG.
function holeOrigin(svg: SVGSVGElement, word: SVGTextElement) {
  const ctm = svg.getScreenCTM(), bb = word.getBBox(), m = svg.getBoundingClientRect();
  if (!ctm || !bb.width) return '';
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
  return `${bl - m.left + (best[0] + best[1]) / 2}px ${bt - m.top + row}px`;
}

// ── Hero: el scroll escala el SVG (MAEL con agujeros) hasta que una letra llena la pantalla.
const hero = document.querySelector<HTMLElement>('[data-hero]');
const mask = document.querySelector<SVGSVGElement>('[data-hero-mask]');
const heroCopy = document.querySelector<HTMLElement>('[data-hero-copy]');
if (hero && mask) {
  let word = mask.querySelector('text')!;
  const measure = () => {
    // pantalla vertical: MA/EL apilado en un viewBox vertical para que la palabra sea grande
    const tall = innerHeight > innerWidth;
    hero.classList.toggle('tall', tall);
    mask.setAttribute('viewBox', tall ? '0 0 900 1600' : '0 0 1600 900');
    word = mask.querySelector<SVGTextElement>(tall ? '.w-tall' : '.w-wide')!;
    const t = mask.style.transform; mask.style.transform = ''; mask.style.transformOrigin = holeOrigin(mask, word); mask.style.transform = t;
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

// Colores de proyecto: --c fondo y --k tinta en claro; en oscuro el fondo sale del más oscuro (--lo) y el texto del más claro (--hi).
const lum = (hex: string) => { const v = parseInt(hex.slice(1), 16); return 0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255); };
const paint = (el: HTMLElement) => {
  const c = el.dataset.color!, k = el.dataset.inkColor!;
  const [hi, lo] = lum(c) > lum(k) ? [c, k] : [k, c];
  el.style.setProperty('--c', c); el.style.setProperty('--k', k);
  el.style.setProperty('--hi', hi); el.style.setProperty('--lo', lo);
  el.dataset.hi = hi;
};
const barInk = (el: HTMLElement) => (root.classList.contains('dark') ? el.dataset.hi! : el.dataset.inkColor!);

// ── Teatro: un escenario fijo; el capítulo i ocupa [i, i+1) del progreso total. Dentro de un capítulo nada depende
// del scroll (videos en bucle, imágenes que pasan solas, título en marquesina); el scroll solo mueve la "cámara"
// en la transición al siguiente, y cada cambio usa un movimiento distinto.
const theatre = document.querySelector<HTMLElement>('[data-theatre]');
if (theatre) {
  const chapters = [...theatre.querySelectorAll<HTMLElement>('[data-chapter]')];
  const n = chapters.length;
  theatre.style.setProperty('--n', String(n));
  chapters.forEach(paint);
  const big = fine && innerWidth >= 900; // desenfoques solo en escritorio (en móvil cuestan demasiado)
  const W = 0.55; // fracción final de cada capítulo dedicada a la transición
  const KINDS = ['liquid', 'dolly', 'pan', 'orbit'] as const;

  // Contenido que corre solo: video en bucle, imágenes que se funden cada HOLD ms y, si el proyecto lo pide, su fondo animado.
  const HOLD = 2600, t0 = performance.now();
  const accents = (ch: HTMLElement): string[] => JSON.parse(ch.dataset.accents!);
  const shows = chapters.map((ch) => {
    const video = ch.querySelector('video');
    const tcEl = ch.querySelector<HTMLElement>('[data-tc]');
    let content: () => void;
    if (video) content = () => { if (tcEl) { const f = Math.floor(video.currentTime * 24); tcEl.textContent = `00:00:${p2(Math.floor(f / 24))}:${p2(f % 24)}`; } };
    else {
      const seq = JSON.parse(ch.dataset.seq!);
      const dur = seq.type === 'sprite' ? (seq.frames / 24) * 1000 : seq.frames.length * HOLD;
      content = initSequence(ch, () => ((performance.now() - t0) / dur) % 1);
    }
    // metaballs que orbitan despacio: se juntan, se funden, queda el puente y se vuelven a separar
    const motif = ch.querySelector<HTMLCanvasElement>('[data-motif]');
    const mb = motif && halftone(motif, accents(ch));
    const drift = () => {
      if (!mb) return;
      const t = (performance.now() - t0) / 1000, m = Math.min(mb.w, mb.h);
      mb.draw([0.17, 0.12, 0.1, 0.15, 0.08].map((r, i) => ({
        x: mb.w * (0.5 + 0.4 * Math.sin(t * (0.16 + i * 0.04) + i * 2.1)),
        y: mb.h * (0.5 + 0.36 * Math.cos(t * (0.13 + i * 0.035) + i * 1.3)),
        r: m * r,
      })));
    };
    return { video, draw: () => { content(); drift(); } };
  });

  // Líquido: metaballs con los colores del proyecto que entra brotan en varios puntos, se funden y cubren la pantalla;
  // el centro de las formas ya es el fondo del capítulo nuevo, así que al desvanecerse queda él.
  const liquidEl = theatre.querySelector<HTMLCanvasElement>('[data-liquid]')!;
  const liquid = halftone(liquidEl, ['#fff']);
  const SEEDS = [[0.14, 0.22, 1], [0.82, 0.16, 0.8], [0.52, 0.56, 1.25], [0.2, 0.86, 0.9], [0.86, 0.8, 1], [0.56, 0.08, 0.7], [0.04, 0.52, 0.8]];

  const reset = (ch: HTMLElement) => {
    const s = ch.style;
    s.transform = s.transformOrigin = s.opacity = s.filter = s.zIndex = s.clipPath = '';
  };
  // centro de la pantalla del capítulo (sin transformar) y escala para que esa pantalla cubra el viewport
  const screenBox = (ch: HTMLElement) => {
    const r = ch.querySelector('.screen')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: Math.max(innerWidth / r.width, innerHeight / r.height) * 1.08 };
  };
  let dolly: ReturnType<typeof screenBox> | null = null, dollyFor = -1;

  const scene = (kind: (typeof KINDS)[number], q: number, out: HTMLElement, inn: HTMLElement) => {
    switch (kind) {
      case 'liquid': {
        const g = ease(clamp(q / 0.82)), m = Math.min(liquid.w, liquid.h);
        liquidEl.style.visibility = 'visible';
        liquidEl.style.opacity = String(1 - clamp((q - 0.84) / 0.16));
        liquid.draw(SEEDS.map(([x, y, k]) => ({
          x: liquid.w * (x + (0.5 - x) * g * 0.3), y: liquid.h * (y + (0.5 - y) * g * 0.3), r: m * k * (0.012 + g * g * 0.95),
        })), getComputedStyle(inn).backgroundColor, accents(inn));
        out.style.zIndex = '5';
        if (q > 0.84) out.style.visibility = 'hidden';
        inn.style.transform = `scale(${1.08 - ease(clamp((q - 0.8) / 0.2)) * 0.08})`;
        break;
      }
      case 'dolly': { // la cámara empuja hacia la pantalla del proyecto hasta atravesarla
        if (dollyFor !== +out.dataset.chapter!) { out.style.transform = ''; dolly = screenBox(out); dollyFor = +out.dataset.chapter!; }
        const a = clamp(q / 0.7), e = a * a * a, b = ease(clamp((q - 0.55) / 0.45));
        out.style.transformOrigin = `${dolly!.x}px ${dolly!.y}px`;
        out.style.transform = `scale(${1 + e * (dolly!.k - 1)})`;
        inn.style.opacity = String(b);
        inn.style.transform = `scale(${1.3 - b * 0.3})`;
        if (big) inn.style.filter = b < 1 ? `blur(${(1 - b) * 14}px)` : '';
        break;
      }
      case 'pan': { // barrido rápido de cámara hacia la izquierda, con desenfoque de movimiento
        const e = q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2;
        out.style.transform = `translate3d(${-e * 100}vw, 0, 0) rotate(${-e * 4}deg)`;
        inn.style.transform = `translate3d(${(1 - e) * 100}vw, 0, 0) rotate(${(1 - e) * 4}deg)`;
        if (big) out.style.filter = inn.style.filter = `blur(${Math.sin(Math.PI * q) * 10}px)`;
        break;
      }
      case 'orbit': { // la cámara se aleja y gira: el capítulo queda como una tarjeta que se va al fondo
        const e = ease(q);
        out.style.zIndex = '6';
        out.style.transform = `perspective(1400px) translate3d(0, 0, ${-e * 900}px) rotateY(${-e * 55}deg)`;
        out.style.opacity = String(1 - clamp((q - 0.6) / 0.4));
        out.style.clipPath = `inset(0 round ${e * 3}rem)`;
        inn.style.transform = `scale(${1.12 - e * 0.12})`;
        break;
      }
    }
  };

  let active = -1, onScreen = false;
  tasks.push(() => {
    const P = clamp(progressOf(theatre) * n, 0, n - 1e-6);
    const cur = Math.floor(P);
    const q = cur < n - 1 ? clamp((P - cur - (1 - W)) / W) : 0;
    const kind = KINDS[cur % KINDS.length];
    liquidEl.style.visibility = 'hidden';
    chapters.forEach((ch, i) => {
      reset(ch);
      ch.style.visibility = i === cur || (q > 0 && i === cur + 1) ? 'visible' : 'hidden';
    });
    if (q > 0) scene(kind, q, chapters[cur], chapters[cur + 1]);
    else dollyFor = -1;
    const now = q > 0.5 ? cur + 1 : cur;
    if (P > 0) root.style.setProperty('--bar-ink', barInk(chapters[now]));
    if (now !== active) {
      active = now;
      chapters.forEach((ch, i) => { ch.inert = i !== now; });
    }
  });

  // Bucle de contenido: solo corre con el teatro en pantalla; los videos visibles suenan (mudos), el resto en pausa.
  let raf = 0;
  const loop = () => {
    raf = 0;
    chapters.forEach((ch, i) => {
      const vis = onScreen && ch.style.visibility === 'visible';
      const v = shows[i].video;
      if (v) { if (vis && v.paused) v.play().catch(() => {}); else if (!vis && !v.paused) v.pause(); }
      if (vis) shows[i].draw();
    });
    if (onScreen && !document.hidden) raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    if (onScreen) shows.forEach((s) => s.video && (s.video.preload = 'auto'));
    if (!raf) raf = requestAnimationFrame(loop);
  }, { rootMargin: '50% 0px' }).observe(theatre);
  document.addEventListener('visibilitychange', () => { if (!raf) raf = requestAnimationFrame(loop); });
}

// ── Archivo: carrusel 3D solo en escritorio con WebGL; si no, queda la lista horizontal.
const archive = document.querySelector<HTMLElement>('[data-archive]');
const host = archive?.querySelector<HTMLElement>('[data-carousel]');
const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (archive && host && gl && fine && innerWidth >= 900) {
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
document.querySelectorAll<HTMLElement>('[data-color]:not([data-chapter])').forEach(paint);

// ── La barra toma el color de lo que tiene debajo.
const caseHead = document.querySelector<HTMLElement>('.case-head');
tasks.push(() => {
  const under = (el?: HTMLElement | null) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; };
  if (under(hero)) root.style.setProperty('--bar-ink', '#f3ecdf');
  else if (under(caseHead)) root.style.setProperty('--bar-ink', barInk(caseHead!));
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
lenis.on('scroll', tick);
addEventListener('resize', tick, { passive: true });
tick();

// ── Cursor contextual ("Ver", "Play") solo con puntero fino.
if (fine) import('./cursor').then((m) => m.initCursor());

// ── Video con sonido en <dialog>: el src se asigna solo al abrir.
const dialog = document.querySelector<HTMLDialogElement>('[data-player]');
const video = dialog?.querySelector('video');
document.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLElement>('[data-play]');
  if (!btn || !dialog || !video) return;
  video.poster = btn.dataset.poster ?? '';
  video.src = btn.dataset.play!;
  dialog.querySelector('[data-player-title]')!.textContent = btn.dataset.title ?? '';
  lenis.stop();
  dialog.showModal();
  video.play().catch(() => {});
});
dialog?.addEventListener('close', () => { video!.pause(); video!.removeAttribute('src'); video!.load(); lenis.start(); });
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
