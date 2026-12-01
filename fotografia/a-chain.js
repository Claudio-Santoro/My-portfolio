// "A chain is only as strong as its weakest link": the four photos hang as links of one chain.
// Scrolling walks the camera down it; at the last photo the rusted link stretches and snaps.
// Verlet physics in 2D (x, y) drives the meshes; the pointer can push the chain like wind.
const stage = document.getElementById('stage');
const fail = () => stage.classList.add('is-dead'); // the page still has the text and every photo below

let THREE, RoomEnvironment;
try {
  THREE = await import('three');
  ({ RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js'));
} catch { fail(); }

if (THREE) {
  const canvas = stage.querySelector('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { fail(); }
  if (renderer) init(renderer);
}

function init(renderer) {
  const canvas = renderer.domElement;
  const roll = [...document.querySelectorAll('.sp-roll .sp-frame')];
  const buttons = roll.map(f => f.querySelector('button.shot'));
  const notes = roll.map(f => f.querySelector('.sp-note')?.textContent ?? '');
  const noteEl = stage.querySelector('.chain-note');
  const endEl = stage.querySelector('.chain-end');
  const mobile = matchMedia('(max-width: 760px)').matches;

  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const ink = new THREE.Color('#0b0d17');
  scene.background = ink;
  scene.fog = new THREE.Fog(ink, 7, 16);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0x9fb4d8, 0x0b0d17, 0.6));
  const key = new THREE.DirectionalLight(0xcfd9ff, 2.2); // cold winter light from above
  key.position.set(-3, 6, 5);
  scene.add(key);
  const shop = new THREE.PointLight(0xffb27a, 0, 7, 1.6); // the luxury window's glow, lit at the last link
  scene.add(shop);

  // ---------- geometry ----------
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bdc9, metalness: 1, roughness: 0.3 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7c3d1d, metalness: 0.35, roughness: 0.85 });

  // closed rounded rectangle (stadium when r = w/2) in the XY plane
  function ringPath(w, h, r, open = 0) {
    const pts = [], n = 18, hw = w / 2 - r, hh = h / 2 - r;
    const corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0)); } };
    corner(hw, hh, 0); corner(-hw, hh, Math.PI / 2); corner(-hw, -hh, Math.PI); corner(hw, -hh, Math.PI * 1.5);
    return pts;
  }
  const tube = (pts, radius, closed = true, seg = 220) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.1), seg, radius, mobile ? 10 : 14, closed);

  const GAP = 0.34;                 // rest length of each small connector link
  const MAXW = mobile ? 2.1 : 2.5, MAXH = 1.6;
  const photos = buttons.map(b => b.querySelector('img'));
  const frames = [], loader = new THREE.TextureLoader();

  photos.forEach((img, i) => {
    const r = img.naturalWidth / img.naturalHeight || +img.getAttribute('width') / +img.getAttribute('height');
    let w = MAXH * r, h = MAXH;
    if (w > MAXW) { w = MAXW; h = MAXW / r; }
    const m = 0.13, fw = w + m * 2, fh = h + m * 2;
    const g = new THREE.Group();
    const ring = new THREE.Mesh(tube(ringPath(fw, fh, 0.16), 0.055), steel);
    const tex = loader.load(img.currentSrc || img.src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }));
    plane.userData.index = i;
    g.add(ring, plane);
    scene.add(g);
    frames.push({ g, plane, h: fh });
  });

  const W = frames.length - 1; // the weakest link is the one that holds the last photo
  const connectorGeo = tube(ringPath(0.34, GAP + 0.62, 0.17), 0.05, true, 120);
  const weakGeo = tube(ringPath(0.3, GAP + 0.62, 0.15), 0.026, true, 120);
  // the snapped weak link: two open halves, one stays hanging, one falls with the photo
  const half = (up) => {
    const all = ringPath(0.3, GAP + 0.62, 0.15);
    const pts = all.filter(p => (up ? p.y > 0.06 : p.y < -0.06));
    return tube(pts, 0.026, false, 60);
  };
  const connectors = frames.map((_, i) => {
    const outer = new THREE.Group(), inner = new THREE.Mesh(i === W ? weakGeo : connectorGeo, i === W ? rust : steel);
    inner.rotation.y = 1.05; // alternate links turn away from the photo frames; less than 90 degrees so they read as rings, not rods
    outer.add(inner); scene.add(outer);
    return { outer, inner };
  });
  const brokenTop = new THREE.Mesh(half(true), rust), brokenBottom = new THREE.Mesh(half(false), rust);
  brokenTop.rotation.y = brokenBottom.rotation.y = 1.05;
  const topGroup = new THREE.Group(), bottomGroup = new THREE.Group();
  topGroup.add(brokenTop); bottomGroup.add(brokenBottom);

  // ceiling bar the chain hangs from
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 16), steel);
  bar.rotation.z = Math.PI / 2;
  scene.add(bar);

  // ---------- verlet chain: anchor, then (top, bottom) per photo frame ----------
  const P = [], C = [];
  const node = (x, y, pinned = false) => { const p = { x, y, px: x, py: y, pinned, m: 1 }; P.push(p); return p; };
  const anchor = node(0, 0, true);
  let y = -GAP; const rest = [];
  const tops = [], bots = [];
  frames.forEach((f, i) => {
    const t = node(0, y), b = node(0, y - f.h);
    tops.push(t); bots.push(b);
    rest.push(y - f.h / 2);
    C.push({ a: i ? bots[i - 1] : anchor, b: t, len: GAP, link: i });
    C.push({ a: t, b, len: f.h });
    y -= f.h + GAP;
  });
  const weak = C.find(c => c.link === W);
  let broken = false, fallen = false;

  function step(dt) {
    const g = -9.8 * 0.55;
    for (const p of P) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * 0.982, vy = (p.y - p.py) * 0.982;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy + g * p.m * dt * dt;
    }
    for (let k = 0; k < 10; k++) for (const c of C) {
      if (c === weak && broken) continue;
      const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - c.len) / d;
      const wa = c.a.pinned ? 0 : 0.5, wb = c.a.pinned ? 1 : 0.5;
      c.a.x += dx * diff * wa; c.a.y += dy * diff * wa;
      c.b.x -= dx * diff * wb; c.b.y -= dy * diff * wb;
    }
  }

  // ---------- snow ----------
  const flakes = mobile ? 500 : 1200, sp = new Float32Array(flakes * 3), sv = new Float32Array(flakes);
  for (let i = 0; i < flakes; i++) { sp[i * 3] = (Math.random() - 0.5) * 12; sp[i * 3 + 1] = (Math.random() - 0.5) * 10; sp[i * 3 + 2] = (Math.random() - 0.5) * 8; sv[i] = 0.15 + Math.random() * 0.35; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dc = dot.getContext('2d'), grd = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); dc.fillStyle = grd; dc.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.05, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, opacity: 0.75 }));
  scene.add(snow);

  // ---------- scroll, pointer, size ----------
  let progress = 0, camY = rest[0], dist = 6.5, lift = 0;
  const readScroll = () => {
    const r = stage.getBoundingClientRect(), total = r.height - innerHeight;
    progress = Math.min(1, Math.max(0, -r.top / total));
  };
  addEventListener('scroll', readScroll, { passive: true });

  function resize() {
    const w = stage.clientWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the widest frame in view on narrow screens
    dist = Math.max(6.2, (MAXW + 0.9) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    camera.far = dist + 20;
    scene.fog.near = dist + 0.5; scene.fog.far = dist + 9;
    // on a phone the note sits under the photo: frame the link in the upper part of the screen
    lift = mobile ? 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.12 : 0;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
  const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let pointer = null;
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(zPlane, hit)) {
      if (pointer) { // brush the chain like wind, only the nodes near the pointer
        const vx = hit.x - pointer.x;
        for (const p of P) if (!p.pinned && Math.abs(p.y - hit.y) < 1.1) p.x += vx * 0.06;
      }
      pointer = hit.clone();
    }
    canvas.style.cursor = ray.intersectObjects(frames.map(f => f.plane)).length ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; });
  canvas.addEventListener('click', () => {
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(frames.map(f => f.plane))[0];
    if (h) buttons[h.object.userData.index].dispatchEvent(new Event('scene-open'));
  });

  // ---------- frame loop ----------
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10); // smootherstep: dwell on each link
  let last = performance.now(), running = false, raf = 0, shake = 0, noteIdx = -1;

  function snap() {
    broken = true;
    stage.classList.add('is-broken');
    connectors[W].outer.visible = false;
    frames[W - 1].g.add(topGroup); frames[W].g.add(bottomGroup);
    topGroup.position.set(0, -frames[W - 1].h / 2 - 0.15, 0);
    bottomGroup.position.set(0, frames[W].h / 2 + 0.15, 0);
    tops[W].px -= 0.02; bots[W].px += 0.03; // a small twist as it lets go
    shake = 0.12;
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.033, (now - last) / 1000); last = now;

    // camera walks down the links over the first 70% of the stage
    const walk = Math.min(1, progress / 0.7) * W, i = Math.min(W - 1, Math.floor(walk));
    const targetY = W ? THREE.MathUtils.lerp(rest[i], rest[i + 1], ease(walk - i)) : rest[0];
    camY += (targetY - camY) * 0.12;

    // tension: past 70% the last photo grows heavier and the rusted link stretches until it gives
    const tension = THREE.MathUtils.clamp((progress - 0.7) / 0.16, 0, 1);
    if (!broken) {
      tops[W].m = bots[W].m = 1 + tension * 5;
      weak.len = GAP + tension * 0.32;
      connectors[W].inner.scale.set(1, 1 + tension * 0.55, 1 - tension * 0.35);
      if (tension > 0.85) { const j = (Math.random() - 0.5) * 0.004 * tension; tops[W].x += j; }
      if (tension >= 1) snap();
    }
    shop.intensity = 2.5 * Math.min(1, Math.max(0, (progress - 0.55) / 0.2));
    shop.position.set(1.2, rest[W] + 0.3, 1.6);

    step(dt);
    if (broken && !fallen && bots[W].y < camY - 14) { fallen = true; frames[W].g.visible = false; }

    frames.forEach((f, k) => {
      const t = tops[k], b = bots[k];
      f.g.position.set((t.x + b.x) / 2, (t.y + b.y) / 2, 0);
      f.g.rotation.z = Math.atan2(b.x - t.x, t.y - b.y); // local -Y points from top to bottom node
      const c = connectors[k], a = k ? bots[k - 1] : anchor;
      c.outer.position.set((a.x + t.x) / 2, (a.y + t.y) / 2, 0);
      c.outer.rotation.z = Math.atan2(t.x - a.x, a.y - t.y);
    });
    bar.position.set(0, 0.06, 0);

    // snow drifts down around the camera
    for (let k = 0; k < flakes; k++) {
      sp[k * 3 + 1] -= sv[k] * dt; sp[k * 3] += Math.sin(now / 1400 + k) * 0.0008;
      if (sp[k * 3 + 1] < camY - 5) sp[k * 3 + 1] += 10;
      if (sp[k * 3 + 1] > camY + 5) sp[k * 3 + 1] -= 10;
    }
    snowGeo.attributes.position.needsUpdate = true;

    shake *= 0.9;
    camera.position.set(1.5 + (Math.random() - 0.5) * shake, camY - lift + 0.15 + (Math.random() - 0.5) * shake, dist);
    camera.lookAt(0, camY - lift, 0);

    // the note of the link in view, then the closing line once the chain has given
    const near = Math.round(walk);
    if (near !== noteIdx && !broken) { noteIdx = near; noteEl.classList.remove('is-on'); setTimeout(() => { noteEl.textContent = notes[near]; noteEl.classList.add('is-on'); }, 250); }
    endEl.classList.toggle('is-on', broken && progress > 0.9);
    if (broken && progress > 0.9) noteEl.classList.remove('is-on');

    renderer.render(scene, camera);
    if (running) raf = requestAnimationFrame(frame);
  }

  const start = () => { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop())).observe(stage);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : readScroll()));

  resize(); readScroll();
  // settle the chain before the first frame so it does not drop in
  for (let k = 0; k < 120; k++) step(1 / 60);
  stage.classList.add('is-live');
}
