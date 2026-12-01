// Cursor contextual (adaptado de la idea de "Smooth Cursor" de Magic UI, sin React):
// un punto que sigue al puntero con inercia y se agranda con una etiqueta sobre [data-cursor].
export function initCursor() {
  const el = document.querySelector<HTMLElement>('.cursor');
  const label = el?.querySelector<HTMLElement>('[data-cursor-label]');
  if (!el || !label) return;
  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y, raf = 0;
  document.documentElement.classList.add('has-cursor');

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    el.classList.add('on');
    const t = (e.target as Element).closest<HTMLElement>('[data-cursor]');
    const text = t?.dataset.cursor || '';
    if (label.textContent !== text) label.textContent = text;
    el.classList.toggle('big', !!text);
    if (!raf) raf = requestAnimationFrame(move);
  }, { passive: true });
  document.addEventListener('pointerleave', () => el.classList.remove('on'));
  addEventListener('pointerdown', () => el.classList.add('press'));
  addEventListener('pointerup', () => el.classList.remove('press'));

  function move() {
    cx += (x - cx) * 0.22; cy += (y - cy) * 0.22;
    el!.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.3 ? requestAnimationFrame(move) : 0;
  }
}
