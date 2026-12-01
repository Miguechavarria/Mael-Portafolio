// Metaballs en semitono, como las piezas de ECOXFERA: una rejilla de puntos cuyo tamaño sigue el campo Σ r²/d².
// Donde el campo pasa de 1 los puntos se tocan y las formas se funden; al alejarse queda un puente fino y luego se separan.
// Color: cada forma tiene un tono y donde se funden los tonos se mezclan (degradado); el borde se aclara hacia blanco.
export type Ball = { x: number; y: number; r: number };

const rgb = (hex: string) => { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const Q = 16; // pasos por canal: agrupa puntos de color parecido en un solo trazo (rápido)

export function halftone(canvas: HTMLCanvasElement, colors: string[]) {
  const ctx = canvas.getContext('2d')!;
  let w = 0, h = 0, s = 10;
  const size = () => {
    const d = Math.min(devicePixelRatio, 1.5);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    s = Math.max(7, Math.round(Math.min(w, h) / 85));
  };
  size();
  new ResizeObserver(size).observe(canvas);

  // core: color sólido donde el campo es alto (la transición termina en el fondo del capítulo que entra)
  const draw = (balls: Ball[], core?: string, cols = colors) => {
    ctx.clearRect(0, 0, w, h);
    const tones = balls.map((_, i) => rgb(cols[i % cols.length]));
    const paths = new Map<string, Path2D>(), corePath = new Path2D();
    const vs = new Float32Array(balls.length);
    for (let y = s / 2; y < h + s; y += s) {
      for (let x = s / 2; x < w + s; x += s) {
        let f = 0;
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i], dx = x - b.x, dy = y - b.y;
          f += vs[i] = (b.r * b.r) / (dx * dx + dy * dy + 1);
        }
        if (f < 0.3) continue;
        let rr: number;
        if (core && f >= 0.8) {
          rr = s * 0.75 * Math.min(1, (f - 0.8) / 0.45);
          corePath.moveTo(x + rr, y); corePath.arc(x, y, rr, 0, Math.PI * 2);
          continue;
        }
        rr = core ? s * 0.5 * ((f - 0.3) / 0.5) : s * 0.75 * Math.min(1, (f - 0.3) / 0.7);
        // tono = mezcla ponderada por cuánto aporta cada forma; borde (campo bajo) aclarado hacia blanco
        let r = 0, g = 0, bl = 0;
        for (let i = 0; i < balls.length; i++) { const k = vs[i] / f; r += tones[i][0] * k; g += tones[i][1] * k; bl += tones[i][2] * k; }
        const lift = 0.45 * (1 - Math.min(1, (f - 0.3) / 0.9));
        r += (255 - r) * lift; g += (255 - g) * lift; bl += (255 - bl) * lift;
        const q = (c: number) => Math.round((c / 255) * Q);
        const key = `${q(r)},${q(g)},${q(bl)}`;
        let p = paths.get(key);
        if (!p) paths.set(key, (p = new Path2D()));
        p.moveTo(x + rr, y); p.arc(x, y, rr, 0, Math.PI * 2);
      }
    }
    for (const [key, p] of paths) {
      const [r, g, b] = key.split(',').map((n) => Math.round((+n / Q) * 255));
      ctx.fillStyle = `rgb(${r} ${g} ${b})`;
      ctx.fill(p);
    }
    if (core) { ctx.fillStyle = core; ctx.fill(corePath); }
  };
  return { draw, get w() { return w; }, get h() { return h; } };
}
