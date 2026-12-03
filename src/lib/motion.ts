// Utilidades de animación compartidas por los scripts del sitio.
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (t: number) => t * t * (3 - 2 * t); // smoothstep
export const p2 = (n: number) => String(n).padStart(2, '0');

// Timecode de video 00:MM:SS:FF a 24 fps.
export const timecode = (frame: number) => {
  const s = Math.floor(frame / 24);
  return `00:${p2(Math.floor(s / 60))}:${p2(s % 60)}:${p2(frame % 24)}`;
};

// Progreso 0..1 de una sección alta con escenario sticky.
export const progressOf = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
};
