import {
  WebGLRenderer, Scene, PerspectiveCamera, CylinderGeometry, MeshBasicMaterial, Mesh,
  CanvasTexture, SRGBColorSpace, DoubleSide, Fog, RepeatWrapping, Color,
} from 'three';

// Tira de película 3D del hero: un anillo de celuloide con fotogramas reales (atlas 4x3 de 384x256).
// El scroll del hero acerca la cámara hasta "entrar" en un fotograma.
const FRAMES = 12, CW = 340, FH = 226, BORDER = 52;

async function filmTexture(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = FRAMES * CW;
  c.height = FH + BORDER * 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#120e0a';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#3a2a18';
  for (let x = 6; x < c.width; x += 28) { // perforaciones
    g.fillRect(x, 14, 14, 22);
    g.fillRect(x, c.height - 36, 14, 22);
  }
  for (let i = 0; i < FRAMES; i++) {
    g.drawImage(img, (i % 4) * 384, Math.floor(i / 4) * 256, 384, 256, i * CW + 10, BORDER, CW - 20, FH);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export async function initStrip(host: HTMLElement, hero: HTMLElement) {
  const tex = await filmTexture(host.dataset.atlas!);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new Scene();
  scene.fog = new Fog(new Color('#0b0a09'), 5, 11);
  const camera = new PerspectiveCamera(32, 1, 0.1, 40);

  // Cilindro abierto = anillo de película; los vértices ondulan para que no parezca un tubo.
  const R = 3.2, H = (R * 2 * Math.PI * (FH + BORDER * 2)) / (FRAMES * CW);
  const geo = new CylinderGeometry(R, R, H, 240, 1, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    pos.setY(i, pos.getY(i) + Math.sin(a * 2) * 0.35);
  }
  const ring = new Mesh(geo, new MeshBasicMaterial({ map: tex, side: DoubleSide, transparent: true }));
  ring.rotation.set(0.18, 0, -0.12);
  const fade = hero.querySelectorAll<HTMLElement>('.hero-copy, .hero-hint');
  scene.add(ring);
  host.append(renderer.domElement);

  let w = 0, h = 0, p = 0, px = 0, py = 0, visible = true, raf = 0;
  const resize = () => {
    w = host.clientWidth; h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  addEventListener('pointermove', (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; }, { passive: true });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  let spin = 0, cx = 0, cy = 0;
  function frame(t: number) {
    raf = 0;
    const r = hero.getBoundingClientRect();
    p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    const e = p * p * (3 - 2 * p); // smoothstep
    spin += 0.0012 * (1 - e);
    ring.rotation.y = spin + t * 0.00004 * (1 - e);
    cx += (px * 0.6 - cx) * 0.05; cy += (py * 0.3 - cy) * 0.05;
    // En reposo el anillo queda a la derecha del título; al hacer scroll la cámara se centra y entra.
    const off = (w > h * 1.2 ? -2.4 : 0) * (1 - e);
    camera.position.set(off + cx * (1 - e), 0.4 - cy * (1 - e) - e * 0.3, 10.5 - e * 7.6);
    camera.lookAt(off, -e * 0.25, R * e);
    fade.forEach((el) => (el.style.opacity = String(Math.max(0, 1 - p * 2.2))));
    host.style.opacity = String(1 - Math.max(0, (p - 0.8) / 0.2));
    renderer.render(scene, camera);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf) raf = requestAnimationFrame(frame); }
  loop();
  host.classList.add('ready');
}
