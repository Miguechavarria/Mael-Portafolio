import { clamp, ease, progressOf, timecode } from '../lib/motion';
import { initSequence } from './sequence';
import { halftone, type Ball } from './metaballs';
import { paint, barInk } from './colors';

// Teatro: un escenario fijo; el capítulo i ocupa [i, i+1) del progreso total P. Dentro de un capítulo nada depende
// del scroll (videos en bucle, imágenes que pasan solas, título en marquesina, fondo animado); el scroll solo mueve
// la "cámara" en la transición al siguiente, y cada cambio usa un movimiento distinto (KINDS, en orden).
// Antes del primer capítulo hay una entrada [-INTRO, 0) que se monta sobre el final del hero, y el último capítulo
// sale hacia el fondo dejando ver el Archivo, que el CSS deja quieto detrás (márgenes negativos).
const KINDS = ['liquid', 'dolly', 'pan', 'orbit'] as const;
const TRANSITION = 0.55; // fracción final de cada capítulo dedicada a la transición
const INTRO = 0.6; // capítulos de scroll que dura la entrada desde el hero
const HOLD = 2600; // ms que se ve cada imagen en los capítulos sin video
// Semillas del líquido: [x, y] relativos a la pantalla y tamaño relativo de cada gota.
const SEEDS = [[0.14, 0.22, 1], [0.82, 0.16, 0.8], [0.52, 0.56, 1.25], [0.2, 0.86, 0.9], [0.86, 0.8, 1], [0.56, 0.08, 0.7], [0.04, 0.52, 0.8]];
// Fondo de metaballs: radios relativos de las formas que orbitan.
const MOTIF = [0.17, 0.12, 0.1, 0.15, 0.08];

const root = document.documentElement;

// Devuelve la tarea por fotograma de scroll y el cálculo para completar transiciones, o null si no hay teatro.
export function initTheatre(theatre: HTMLElement | null, desktop: boolean) {
  if (!theatre) return null;
  const chapters = [...theatre.querySelectorAll<HTMLElement>('[data-chapter]')];
  const n = chapters.length;
  theatre.style.setProperty('--n', String(n));
  chapters.forEach(paint);
  const accents = chapters.map((ch): string[] => JSON.parse(ch.dataset.accents!));
  const t0 = performance.now();

  // Lo que corre solo en cada capítulo: video en bucle o imágenes que se funden, más su fondo animado si lo tiene.
  const shows = chapters.map((ch, i) => {
    const video = ch.querySelector('video');
    const tcEl = ch.querySelector<HTMLElement>('[data-tc]');
    let content: () => void;
    if (video) content = () => { if (tcEl) tcEl.textContent = timecode(Math.floor(video.currentTime * 24)); };
    else {
      const dur = JSON.parse(ch.dataset.seq!).frames.length * HOLD;
      content = initSequence(ch, () => ((performance.now() - t0) / dur) % 1);
    }
    // metaballs que orbitan despacio: se juntan, se funden, queda el puente y se vuelven a separar
    const canvas = ch.querySelector<HTMLCanvasElement>('[data-motif]');
    const motif = canvas && halftone(canvas, accents[i]);
    const drift = () => {
      if (!motif) return;
      const t = (performance.now() - t0) / 1000, m = Math.min(motif.w, motif.h);
      motif.draw(MOTIF.map((r, k) => ({
        x: motif.w * (0.5 + 0.4 * Math.sin(t * (0.16 + k * 0.04) + k * 2.1)),
        y: motif.h * (0.5 + 0.36 * Math.cos(t * (0.13 + k * 0.035) + k * 1.3)),
        r: m * r,
      })));
    };
    return { video, draw: () => { content(); drift(); } };
  });

  const liquidEl = theatre.querySelector<HTMLCanvasElement>('[data-liquid]')!;
  const liquid = halftone(liquidEl, ['#fff']);
  let liquidCore = ''; // fondo del capítulo que entra; se lee una vez por transición
  let dolly: { x: number; y: number; k: number } | null = null;
  // Centro de la pantalla del capítulo y escala para que cubra el cuadro (se mide sin transformar: reset previo).
  const screenBox = (ch: HTMLElement) => {
    const r = ch.querySelector('.screen')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: Math.max(innerWidth / r.width, innerHeight / r.height) * 1.08 };
  };

  const style = (el: HTMLElement) => el.style;
  const SCENES: Record<(typeof KINDS)[number], (q: number, out: HTMLElement, inn: HTMLElement) => void> = {
    // Gotas con los colores del proyecto que entra brotan, se funden y cubren la pantalla; su centro ya es el fondo
    // del capítulo nuevo, así que al desvanecerse queda él.
    liquid(q, out, inn) {
      const g = ease(clamp(q / 0.82)), m = Math.min(liquid.w, liquid.h);
      liquidCore ||= getComputedStyle(inn).backgroundColor;
      style(liquidEl).visibility = 'visible';
      style(liquidEl).opacity = String(1 - clamp((q - 0.84) / 0.16));
      const balls: Ball[] = SEEDS.map(([x, y, k]) => ({
        x: liquid.w * (x + (0.5 - x) * g * 0.3), y: liquid.h * (y + (0.5 - y) * g * 0.3), r: m * k * (0.012 + g * g * 0.95),
      }));
      liquid.draw(balls, liquidCore, accents[+inn.dataset.chapter!]);
      style(out).zIndex = '5';
      if (q > 0.84) style(out).visibility = 'hidden';
      style(inn).transform = `scale(${1.08 - ease(clamp((q - 0.8) / 0.2)) * 0.08})`;
    },
    // La cámara empuja hacia la pantalla del proyecto hasta atravesarla.
    dolly(q, out, inn) {
      dolly ||= screenBox(out);
      const a = clamp(q / 0.7), b = ease(clamp((q - 0.55) / 0.45));
      style(out).transformOrigin = `${dolly.x}px ${dolly.y}px`;
      style(out).transform = `scale(${1 + a * a * a * (dolly.k - 1)})`;
      style(inn).opacity = String(b);
      style(inn).transform = `scale(${1.3 - b * 0.3})`;
      if (desktop && b < 1) style(inn).filter = `blur(${(1 - b) * 14}px)`;
    },
    // Barrido rápido de cámara hacia la izquierda, con desenfoque de movimiento.
    pan(q, out, inn) {
      const e = q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2;
      style(out).transform = `translate3d(${-e * 100}vw, 0, 0) rotate(${-e * 4}deg)`;
      style(inn).transform = `translate3d(${(1 - e) * 100}vw, 0, 0) rotate(${(1 - e) * 4}deg)`;
      if (desktop) style(out).filter = style(inn).filter = `blur(${Math.sin(Math.PI * q) * 10}px)`;
    },
    // La cámara se aleja y gira: el capítulo queda como una tarjeta que se va al fondo y deja ver el siguiente.
    orbit(q, out, inn) {
      recede(q, out);
      style(inn).transform = `scale(${1.12 - ease(q) * 0.12})`;
    },
  };

  function recede(q: number, out: HTMLElement) {
    const e = ease(q);
    style(out).zIndex = '6';
    style(out).transform = `perspective(1400px) translate3d(0, 0, ${-e * 900}px) rotateY(${-e * 55}deg)`;
    style(out).opacity = String(1 - clamp((q - 0.6) / 0.4));
    style(out).clipPath = `inset(0 round ${e * 3}rem)`;
  }

  // Entrada: el primer capítulo aparece sobre el final del hero con su pantalla llenando el cuadro y la cámara se aleja.
  function pullback(q: number, ch: HTMLElement) {
    dolly ||= screenBox(ch);
    const e = 1 - (1 - q) ** 3;
    style(ch).opacity = String(clamp(q / 0.3));
    style(ch).transformOrigin = `${dolly.x}px ${dolly.y}px`;
    style(ch).transform = `scale(${dolly.k + (1 - dolly.k) * e})`;
  }

  const reset = (s: CSSStyleDeclaration) => { s.transform = s.transformOrigin = s.opacity = s.filter = s.zIndex = s.clipPath = ''; };

  // P: -INTRO..0 entrada; i..i+1 capítulo i (su último TRANSITION es la transición, o la salida en el último).
  const units = n + INTRO;
  theatre.style.setProperty('--intro', String(INTRO));
  const position = () => clamp(progressOf(theatre) * units - INTRO, -INTRO, n - 1e-6);
  // Tramo de transición [inicio, fin] que contiene P, o null si P está en un capítulo en reposo.
  const segment = (P: number) => {
    if (P < 0) return [-INTRO, 0];
    const cur = Math.floor(P);
    return P - cur > 1 - TRANSITION ? [cur + 1 - TRANSITION, cur + 1] : null;
  };

  let active = -2, sceneOf = NaN, onScreen = false;
  const task = () => {
    const P = position();
    const cur = Math.floor(P); // -1 durante la entrada
    const seg = segment(P);
    const q = seg ? clamp((P - seg[0]) / (seg[1] - seg[0])) : 0;
    // las medidas cacheadas valen para una sola transición (un scroll rápido puede saltar de una a otra sin q = 0)
    if (q === 0 || cur !== sceneOf) { dolly = null; liquidCore = ''; sceneOf = cur; }
    liquidEl.style.visibility = 'hidden';
    chapters.forEach((ch) => { reset(ch.style); ch.style.visibility = 'hidden'; });
    const show = (i: number) => (chapters[i].style.visibility = 'visible');

    let now: number; // capítulo que manda (barra y foco); -1 = ninguno (aún el hero, o ya el Archivo)
    if (cur < 0) {
      show(0);
      pullback(q, chapters[0]);
      now = q > 0.3 ? 0 : -1;
    } else if (cur < n - 1) {
      show(cur);
      if (q > 0) { show(cur + 1); SCENES[KINDS[cur % KINDS.length]](q, chapters[cur], chapters[cur + 1]); }
      now = q > 0.5 ? cur + 1 : cur;
    } else {
      if (q < 0.98) show(cur);
      if (q > 0) recede(q, chapters[cur]);
      now = q > 0.5 ? -1 : cur;
    }
    if (now >= 0) root.style.setProperty('--bar-ink', barInk(chapters[now]));
    if (now !== active) {
      active = now;
      chapters.forEach((ch, i) => { ch.inert = i !== now; });
    }
  };

  // Adónde completar la transición en curso cuando el scroll se detiene: hacia donde iba (dir) salvo que apenas
  // haya empezado. Devuelve el scrollY destino, o null si no hay nada a medias.
  const settle = (dir: number) => {
    const P = position(), seg = segment(P);
    if (!seg) return null;
    const f = (P - seg[0]) / (seg[1] - seg[0]);
    if (f < 0.01 || f > 0.99) return null;
    const to = dir >= 0 ? (f > 0.15 ? seg[1] : seg[0]) : (f < 0.85 ? seg[0] : seg[1]);
    const r = theatre.getBoundingClientRect();
    return scrollY + r.top + ((to + INTRO) / units) * (r.height - innerHeight);
  };

  // Bucle de contenido: solo corre con el teatro en pantalla; los videos visibles corren (mudos), el resto en pausa.
  let raf = 0;
  const loop = () => {
    raf = 0;
    chapters.forEach((ch, i) => {
      const visible = onScreen && ch.style.visibility === 'visible';
      const v = shows[i].video;
      if (v && visible && v.paused) v.play().catch(() => {});
      else if (v && !visible && !v.paused) v.pause();
      if (visible) shows[i].draw();
    });
    if (onScreen && !document.hidden) raf = requestAnimationFrame(loop);
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    if (onScreen) shows.forEach((s) => s.video && (s.video.preload = 'auto'));
    wake();
  }, { rootMargin: '50% 0px' }).observe(theatre);
  document.addEventListener('visibilitychange', wake);
  return { task, settle };
}
