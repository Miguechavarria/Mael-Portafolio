// Punto de entrada: arma cada parte de la página y corre todas las tareas atadas al scroll en un solo bucle.
// No se usa prefers-reduced-motion: Windows lo activa al apagar "Efectos de animación" y dejaba el sitio sin nada;
// todo el movimiento lo maneja el scroll del usuario o es contenido que corre solo (videos, fotos, marquesina).
import Lenis from 'lenis';
import './ink';
import { p2, progressOf } from '../lib/motion';
import { initHero } from './hero';
import { initTheatre } from './theatre';
import { initPlayer } from './player';
import { paint, barInk } from './colors';

const root = document.documentElement;
const fine = matchMedia('(pointer: fine)').matches;
const desktop = fine && innerWidth >= 900; // efectos caros (desenfoques, WebGL) solo en escritorio
const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.09 });

const hero = document.querySelector<HTMLElement>('[data-hero]');
const theatre = document.querySelector<HTMLElement>('[data-theatre]');
const caseHead = document.querySelector<HTMLElement>('.case-head');
const tasks: (() => void)[] = [];
const heroTask = initHero(hero);
if (heroTask) tasks.push(heroTask);

// La barra superior toma el color de lo que tiene debajo. Va antes que el teatro: él la pisa mientras manda un capítulo.
const under = (el: HTMLElement | null) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; };
tasks.push(() => {
  if (under(hero)) root.style.setProperty('--bar-ink', '#f3ecdf');
  else if (caseHead && under(caseHead)) root.style.setProperty('--bar-ink', barInk(caseHead));
  else root.style.removeProperty('--bar-ink');
});

const stage = initTheatre(theatre, desktop);
if (stage) tasks.push(stage.task);

// Archivo: carrusel 3D (three.js, carga diferida) solo en escritorio con WebGL; si no, queda la lista horizontal.
// La clase va desde el inicio porque define el alto de la sección (y con él dónde termina el teatro encima).
const archive = document.querySelector<HTMLElement>('[data-archive]');
const host = archive?.querySelector<HTMLElement>('[data-carousel]');
const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (archive && host && webgl && desktop) {
  let progress = 0;
  archive.classList.add('has-3d');
  tasks.push(() => { progress = progressOf(archive); });
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    import('./carousel').then((m) => m.initCarousel(host, archive, () => progress)).catch(() => archive.classList.remove('has-3d'));
  }, { rootMargin: '100% 0px' }).observe(archive);
}

// Cabecera de caso con el color del proyecto.
if (caseHead) paint(caseHead);

// Timecode de la barra: la posición del scroll leída como metraje (8 px = 1 fotograma, 24 fps).
const pageTc = document.querySelector('[data-page-tc]');
if (pageTc) tasks.push(() => {
  const f = Math.floor(scrollY / 8), s = Math.floor(f / 24);
  pageTc.textContent = `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}:${p2(f % 24)}`;
});

const tick = () => { for (const t of tasks) t(); };
lenis.on('scroll', tick);

// Si el scroll se detiene a mitad de una transición del teatro, la cámara la termina sola (o vuelve si apenas empezó).
// Con el dedo apoyado no se mueve nada: espera a que lo suelte.
let idle = 0, touching = false;
const settle = () => {
  const to = touching ? null : stage?.settle(lenis.direction);
  if (to != null) lenis.scrollTo(to, { duration: 0.9 });
};
lenis.on('scroll', () => { clearTimeout(idle); idle = window.setTimeout(settle, 180); });
addEventListener('touchstart', () => (touching = true), { passive: true });
addEventListener('touchend', () => { touching = false; clearTimeout(idle); idle = window.setTimeout(settle, 180); }, { passive: true });
addEventListener('resize', tick, { passive: true });
tick();

// Cursor contextual ("Ver", "Play") solo con puntero fino.
if (fine) import('./cursor').then((m) => m.initCursor());

initPlayer(() => lenis.stop(), () => lenis.start());

// Copiar correo.
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) =>
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy!); b.textContent = 'Copiado ✓'; }
    catch { b.textContent = b.dataset.copy!; }
    setTimeout(() => (b.textContent = 'Copiar correo'), 2400);
  }),
);
