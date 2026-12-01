// Tinta: al activar el oscuro, un círculo negro crece desde el botón hasta cubrir la página;
// al desactivarlo, la capa oscura se encoge de vuelta hacia el botón.
const root = document.documentElement;
const btn = document.querySelector<HTMLButtonElement>('[data-ink]');

function sync() {
  const dark = root.classList.contains('dark');
  btn?.setAttribute('aria-pressed', String(dark));
  btn?.setAttribute('aria-label', dark ? 'Volver al modo claro' : 'Activar modo oscuro');
}

btn?.addEventListener('click', () => {
  const toDark = !root.classList.contains('dark');
  const apply = () => {
    root.classList.toggle('dark', toDark);
    try { localStorage.setItem('theme', toDark ? 'dark' : 'light'); } catch {}
    sync();
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !document.startViewTransition) return apply();

  const r = btn.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.toggle('ink-out', !toDark);
  const t = document.startViewTransition(apply);
  t.ready.then(() => {
    const path = [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`];
    root.animate(
      { clipPath: toDark ? path : [...path].reverse() },
      {
        duration: toDark ? 900 : 750,
        // sale rápido como tinta derramada y frena; al recoger acelera hacia el botón
        easing: toDark ? 'cubic-bezier(0.65, 0, 0.2, 1)' : 'cubic-bezier(0.7, 0, 0.84, 0)',
        pseudoElement: toDark ? '::view-transition-new(root)' : '::view-transition-old(root)',
      },
    );
  });
  t.finished.finally(() => root.classList.remove('ink-out'));
});
sync();
