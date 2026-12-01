import {
  WebGLRenderer, Scene, PerspectiveCamera, CylinderGeometry, MeshBasicMaterial, Mesh, Group,
  TextureLoader, SRGBColorSpace, BackSide, RepeatWrapping, Raycaster, Vector2, Fog, Color,
} from 'three';

type Card = { id: string; title: string; role: string; year: number; cover: { src: string; w: number; h: number } };

// Galería curva: las portadas viven en la cara interna de un cilindro y la cámara está en el centro.
// El scroll de la sección gira el anillo; hover = cursor "Ver", clic = abre el caso.
export function initCarousel(host: HTMLElement, section: HTMLElement, progress: () => number) {
  const cards: Card[] = JSON.parse(host.dataset.carousel!);
  const label = section.querySelector<HTMLElement>('[data-carousel-label]');
  // 14 posiciones en el anillo aunque haya menos tarjetas: así se ven ~3 a la vez
  const N = cards.length, R = 6, slot = (Math.PI * 2) / Math.max(14, N), arc = slot * 0.86, CARD = 4 / 3;
  const H = (R * arc) / CARD;

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new Scene();
  const bg = new Color(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#000');
  scene.fog = new Fog(bg, 6.5, 13);
  const camera = new PerspectiveCamera(52, 1, 0.1, 30);
  const ring = new Group();
  scene.add(ring);
  host.append(renderer.domElement);

  const loader = new TextureLoader();
  const meshes = cards.map((c, i) => {
    const center = Math.PI + i * slot;
    const geo = new CylinderGeometry(R, R, H, 24, 1, true, center - arc / 2, arc);
    const mat = new MeshBasicMaterial({ side: BackSide, color: 0x222222 });
    loader.load(c.cover.src, (t) => {
      t.colorSpace = SRGBColorSpace;
      t.wrapS = RepeatWrapping;
      const a = c.cover.w / c.cover.h;
      // recorte tipo "cover" + espejo horizontal (se ve desde dentro del cilindro)
      const sx = a > CARD ? CARD / a : 1, sy = a > CARD ? 1 : a / CARD;
      t.repeat.set(-sx, sy);
      t.offset.set((1 + sx) / 2, (1 - sy) / 2);
      mat.map = t;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    });
    const m = new Mesh(geo, mat);
    m.userData = { i, center };
    ring.add(m);
    return m;
  });

  let w = 0, h = 0;
  const resize = () => {
    w = host.clientWidth; h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  const ray = new Raycaster(), ptr = new Vector2(2, 2);
  let hover = -1, front = -1, rot = 0, visible = false, raf = 0, tx = 0, ty = 0;
  host.addEventListener('pointermove', (e) => {
    const b = host.getBoundingClientRect();
    ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    tx = ptr.x; ty = ptr.y;
  });
  host.addEventListener('pointerleave', () => { ptr.set(2, 2); tx = ty = 0; });
  host.addEventListener('click', () => { if (hover >= 0) location.href = `/proyectos/${cards[hover].id}/`; });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(section);

  function frame() {
    raf = 0;
    const target = -progress() * slot * (N - 1);
    rot += (target - rot) * 0.08;
    ring.rotation.y = rot;
    camera.rotation.set(ty * 0.06, -tx * 0.1, 0);
    // tarjeta de frente = la de centro angular más cercano a -z
    let best = 1e9;
    meshes.forEach((m) => {
      const d = Math.abs(Math.atan2(Math.sin(m.userData.center + rot - Math.PI), Math.cos(m.userData.center + rot - Math.PI)));
      if (d < best) { best = d; front = m.userData.i; }
    });
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(meshes)[0];
    const now = hit ? (hit.object.userData.i as number) : -1;
    if (now !== hover) {
      hover = now;
      host.dataset.cursor = hover >= 0 ? 'Ver' : '';
      host.style.cursor = hover >= 0 ? 'pointer' : '';
    }
    meshes.forEach((m, i) => {
      const s = i === hover ? 1.04 : 1;
      m.scale.y += (s - m.scale.y) * 0.15;
    });
    if (label && cards[front]) label.textContent = `${String(front + 1).padStart(2, '0')} — ${cards[front].title} · ${cards[front].role}`;
    renderer.render(scene, camera);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf) raf = requestAnimationFrame(frame); }
  // el modo de tinta cambia --bg: la niebla lo sigue
  new MutationObserver(() => {
    const c = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (c) (scene.fog as Fog).color.set(c);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  loop();
}
