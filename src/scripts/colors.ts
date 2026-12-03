// Colores de proyecto (CSSOM: la CSP no permite style en línea). En claro: --c fondo y --k tinta.
// En oscuro el fondo sale del más oscuro de los dos (--lo) y el texto del más claro (--hi).
const root = document.documentElement;
const luminance = (hex: string) => {
  const v = parseInt(hex.slice(1), 16);
  return 0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
};

export function paint(el: HTMLElement) {
  const c = el.dataset.color!, k = el.dataset.inkColor!;
  const [hi, lo] = luminance(c) > luminance(k) ? [c, k] : [k, c];
  el.style.setProperty('--c', c);
  el.style.setProperty('--k', k);
  el.style.setProperty('--hi', hi);
  el.style.setProperty('--lo', lo);
  el.dataset.hi = hi;
}

// Color de la barra superior cuando pasa sobre un elemento pintado.
export const barInk = (el: HTMLElement) => (root.classList.contains('dark') ? el.dataset.hi! : el.dataset.inkColor!);
