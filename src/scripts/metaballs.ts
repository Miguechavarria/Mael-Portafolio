// Metaballs en semitono, como las piezas de ECOXFERA: una rejilla de puntos cuyo tamaño sigue el campo Σ r²/d².
// Donde el campo pasa de 1 los puntos se tocan y las formas se funden; al alejarse queda un puente fino y luego se separan.
export type Ball = { x: number; y: number; r: number };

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

  // core: color sólido donde el campo es muy alto (la transición termina en el fondo del capítulo que entra)
  const draw = (balls: Ball[], core?: string, cols = colors) => {
    ctx.clearRect(0, 0, w, h);
    const paths = cols.map(() => new Path2D()), corePath = new Path2D();
    for (let y = s / 2; y < h + s; y += s) {
      for (let x = s / 2; x < w + s; x += s) {
        let f = 0, best = 0, bi = 0;
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i], dx = x - b.x, dy = y - b.y, v = (b.r * b.r) / (dx * dx + dy * dy + 1);
          f += v;
          if (v > best) { best = v; bi = i; }
        }
        if (f < 0.3) continue;
        let rr: number, p: Path2D;
        if (!core) { rr = s * 0.75 * Math.min(1, (f - 0.3) / 0.7); p = paths[bi % cols.length]; }
        // con core: halo de color en semitono por fuera y la forma (del color core) con el borde también en semitono
        else if (f < 0.8) { rr = s * 0.5 * ((f - 0.3) / 0.5); p = paths[bi % cols.length]; }
        else { rr = s * 0.75 * Math.min(1, (f - 0.8) / 0.45); p = corePath; }
        p.moveTo(x + rr, y);
        p.arc(x, y, rr, 0, Math.PI * 2);
      }
    }
    paths.forEach((p, i) => { ctx.fillStyle = cols[i]; ctx.fill(p); });
    if (core) { ctx.fillStyle = core; ctx.fill(corePath); }
  };
  return { draw, get w() { return w; }, get h() { return h; } };
}
