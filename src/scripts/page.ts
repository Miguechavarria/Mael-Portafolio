import './ink';
import { initSequence } from './sequence';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
if (reduce) root.classList.add('reduce');

// Secuencias + timecode de la barra, en un solo rAF ligado al scroll.
const updaters = [...document.querySelectorAll<HTMLElement>('[data-seq]')].map(initSequence);
const pageTc = document.querySelector('[data-page-tc]');
let ticking = false;
const p2 = (n: number) => String(n).padStart(2, '0');
function tick() {
  ticking = false;
  for (const u of updaters) u();
  if (pageTc) {
    const f = Math.floor(scrollY / 8);
    const s = Math.floor(f / 24);
    pageTc.textContent = `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}:${p2(f % 24)}`;
  }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(tick); } }, { passive: true });
addEventListener('resize', tick, { passive: true });
tick();

// Tira 3D: solo escritorio con puntero fino, sin reducir movimiento y con WebGL. Si no, queda el póster CSS.
const host = document.querySelector<HTMLElement>('[data-strip]');
const hero = document.querySelector<HTMLElement>('[data-hero]');
const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (host && hero && !reduce && gl && matchMedia('(pointer: fine) and (min-width: 900px)').matches) {
  const start = () => import('./strip3d').then((m) => m.initStrip(host, hero)).catch(() => host.classList.add('failed'));
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 }); else setTimeout(start, 300);
}

// Video con sonido en <dialog>: el src se asigna solo al abrir.
const dialog = document.querySelector<HTMLDialogElement>('[data-player]');
const video = dialog?.querySelector('video');
document.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLElement>('[data-play]');
  if (!btn || !dialog || !video) return;
  video.poster = btn.dataset.poster ?? '';
  video.src = btn.dataset.play!;
  dialog.querySelector('[data-player-title]')!.textContent = btn.dataset.title ?? '';
  dialog.showModal();
  video.play().catch(() => {});
});
dialog?.addEventListener('close', () => { video!.pause(); video!.removeAttribute('src'); video!.load(); });
dialog?.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());

// Copiar correo.
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) =>
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy!); b.textContent = 'Copiado ✓'; }
    catch { b.textContent = b.dataset.copy!; }
    setTimeout(() => (b.textContent = 'Copiar correo'), 2400);
  }),
);

// Formulario: POST a la función serverless; si no está configurada, remite al correo.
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
