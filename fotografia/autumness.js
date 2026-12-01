// "Autumness": the photos are the leaves of one crown. Scrolling, autumn passes: they come loose one at a time,
// fall the way leaves fall (gliding side to side, turning over) and settle in a heap; the light goes from gold
// to red to bare grey, and real leaves keep falling in between. The last leaf to fall is the cyclist riding away.
const stage = document.getElementById('stage');
const fail = () => stage.classList.add('is-dead');

let THREE;
try { THREE = await import('three'); } catch { fail(); }
let renderer;
if (THREE) {
  try { renderer = new THREE.WebGLRenderer({ canvas: stage.querySelector('canvas'), antialias: true }); } catch { fail(); }
}
if (renderer) init();

function init() {
  const canvas = renderer.domElement;
  const buttons = [...document.querySelectorAll('.sp-roll button.shot')];
  const mobile = matchMedia('(max-width: 760px)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 10);
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.6); // low autumn sun from the left
  sun.position.set(-4, 3, 6);
  scene.add(sun);
  scene.fog = new THREE.Fog(0x000000, 9, 22);

  // the season: gold, then red, then bare grey
  const SEASON = [new THREE.Color('#3a2a10'), new THREE.Color('#3b1610'), new THREE.Color('#1b1d23')];
  const seasonAt = (t, out) => (t < 0.5 ? out.lerpColors(SEASON[0], SEASON[1], t * 2) : out.lerpColors(SEASON[1], SEASON[2], (t - 0.5) * 2));
  const bg = new THREE.Color();

  // ---------- the photos, printed on slightly curled paper ----------
  let VW = 1, VH = 1;                       // visible size of the z = 0 plane in world units
  const loader = new THREE.TextureLoader();
  const N = buttons.length;
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const leaves = buttons.map((b, i) => {
    const img = b.querySelector('img'), ratio = +img.getAttribute('width') / +img.getAttribute('height');
    const geo = new THREE.PlaneGeometry(ratio, 1, 12, 8);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), y = pos.getY(k); pos.setZ(k, -0.09 * x * x + 0.04 * y * y); } // a print curls a little
    geo.computeVertexNormals();
    const tex = loader.load(img.currentSrc || img.src); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
    mesh.userData.i = i;
    scene.add(mesh);
    return { mesh, ratio, i, phase: rnd() * 6.28, sway: 0.6 + rnd() * 0.8, turns: 1 + rnd() * 1.6, spin: (rnd() - 0.5) * 0.9, rest: (rnd() - 0.5) * 0.7, crown: null, pile: null };
  });
  const last = N - 1;

  function layout() {
    const w = stage.clientWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    VH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); VW = VH * camera.aspect;
    const size = (mobile ? 0.36 : 0.15) * VW / 1.5;  // leaf height in world units
    seed = 21;
    leaves.forEach((l, i) => {
      l.mesh.scale.setScalar(i === last ? size * 1.25 : size);
      // crown: an uneven dome across the top of the screen
      const a = (i / N) * Math.PI + (rnd() - 0.5) * 0.35;
      const rx = VW * (mobile ? 0.28 : 0.4), ry = VH * 0.17;
      l.crown = new THREE.Vector3(Math.cos(a) * rx * (0.55 + rnd() * 0.45), VH * 0.1 + Math.sin(a) * ry * (0.3 + rnd() * 0.7), -0.6 + rnd() * 1.2); // below the nav
      // heap: a low mound, later leaves on top and nearer the middle
      const k = i / N, spread = VW * (mobile ? 0.34 : 0.3) * (1 - k * 0.55);
      l.pile = new THREE.Vector3((rnd() - 0.5) * 2 * spread, -VH * 0.5 + size * 0.55 + k * size * 0.9, 0.2 + k * 0.6);
      if (i === last) l.pile.set(0, -VH * 0.5 + size * 1.25 * 0.62 + size * 0.75, 1.1);
    });
  }

  // ---------- real leaves, falling all the time ----------
  const leafTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.beginPath();
    g.moveTo(32, 4); g.bezierCurveTo(52, 14, 58, 36, 32, 56); g.bezierCurveTo(6, 36, 12, 14, 32, 4); g.fill(); // an ovate leaf
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(32, 8); g.lineTo(32, 62); g.stroke(); // midrib and stem
    const t = new THREE.CanvasTexture(c); return t;
  })();
  const COUNT = mobile ? 70 : 180;
  const small = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: leafTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }), COUNT);
  scene.add(small);
  const palette = [['#d9a23a', '#e8b84a', '#c98a2b'], ['#c4471f', '#a8321b', '#d3642a'], ['#6b5a43', '#5a4a38', '#7a6a55']];
  const bits = [...Array(COUNT)].map(() => ({ x: 0, y: 0, z: 0, s: 0, vy: 0, ph: Math.random() * 6.28, spin: Math.random() * 6.28, hue: Math.random() * 3 | 0 }));
  const resetBit = (b, top) => {
    b.x = (Math.random() - 0.5) * VW * 1.2; b.y = top ? VH * 0.6 + Math.random() * VH * 0.3 : (Math.random() - 0.5) * VH * 1.2;
    b.z = -3 + Math.random() * 4.5; b.s = (mobile ? 0.12 : 0.1) + Math.random() * 0.1; b.vy = 0.35 + Math.random() * 0.45; b.hue = Math.random() * 3 | 0;
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();

  // ---------- scroll, pointer ----------
  let progress = 0, shown = 0;
  const readScroll = () => { const r = stage.getBoundingClientRect(); progress = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight))); };
  addEventListener('scroll', readScroll, { passive: true });
  addEventListener('resize', () => { layout(); bits.forEach(b => resetBit(b, false)); });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pick = (ev) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(leaves.map(l => l.mesh))[0];
  };
  canvas.addEventListener('pointermove', (ev) => { canvas.style.cursor = pick(ev) ? 'pointer' : ''; });
  canvas.addEventListener('click', (ev) => { const h = pick(ev); if (h) buttons[h.object.userData.i].dispatchEvent(new Event('scene-open')); });

  // ---------- frame ----------
  const ease = (t) => 1 - Math.pow(1 - t, 2);
  let running = false, raf = 0, prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    const time = now / 1000;
    shown += (progress - shown) * 0.12; // a little inertia, so a fast scroll still reads as falling
    const p = shown;

    seasonAt(p, bg); scene.background = bg; scene.fog.color.copy(bg);
    sun.intensity = 1.6 - p * 0.9; sun.color.setHSL(0.1, 0.8, 0.75 - p * 0.15);

    leaves.forEach((l, i) => {
      const start = 0.03 + (i / N) * 0.74, f = Math.min(1, Math.max(0, (p - start) / 0.14)); // its turn to fall, then the fall; falls overlap
      const m = l.mesh;
      if (f <= 0) { // still on the tree, moved by the wind
        const w = Math.sin(time * 1.3 + l.phase) * 0.06;
        m.position.copy(l.crown); m.position.x += w * 0.6;
        m.rotation.set(0.15 * Math.sin(time * 0.9 + l.phase), 0.2 * Math.sin(time * 0.7 + l.phase * 2), l.rest * 0.4 + w);
      } else { // a leaf glides from side to side and turns over as it drops
        const t = f, swing = Math.sin(t * Math.PI * l.turns * 2 + l.phase) * (1 - t) * l.sway;
        m.position.set(
          THREE.MathUtils.lerp(l.crown.x, l.pile.x, ease(t)) + swing * 0.9,
          THREE.MathUtils.lerp(l.crown.y, l.pile.y, t) + Math.abs(swing) * 0.15,
          THREE.MathUtils.lerp(l.crown.z, l.pile.z, t));
        m.rotation.set(Math.sin(t * Math.PI * l.turns * 2 + l.phase) * 0.9 * (1 - t), l.spin * (1 - t) * 3, THREE.MathUtils.lerp(l.rest * 0.4, l.rest, t) + swing * 0.5);
      }
    });

    // real leaves: thick in early autumn, few when the trees are bare
    const keep = Math.round(COUNT * (1 - Math.max(0, p - 0.7) / 0.3 * 0.85));
    const pal = Math.min(2, Math.floor(p * 3));
    bits.forEach((b, k) => {
      b.y -= b.vy * dt; b.ph += dt * 1.6; b.spin += dt * 1.1;
      const x = b.x + Math.sin(b.ph) * 0.5;
      if (b.y < -VH * 0.65) resetBit(b, true);
      const vis = k < keep ? b.s : 0;
      e.set(Math.sin(b.ph) * 1.2, b.spin, Math.cos(b.ph * 0.7) * 0.8); q.setFromEuler(e);
      m4.compose(v.set(x, b.y, b.z), q, sc.set(vis, vis * 1.1, vis));
      small.setMatrixAt(k, m4);
      small.setColorAt(k, col.set(palette[(pal + (b.hue === 2 && pal < 2 ? 1 : 0)) % 3][b.hue]));
    });
    small.instanceMatrix.needsUpdate = true; if (small.instanceColor) small.instanceColor.needsUpdate = true;

    renderer.render(scene, camera);
    raf = running ? requestAnimationFrame(frame) : 0;
  }
  new IntersectionObserver(([en]) => {
    running = en.isIntersecting;
    if (running && !raf) { prev = performance.now(); raf = requestAnimationFrame(frame); }
  }).observe(stage);
  layout(); bits.forEach(b => resetBit(b, false)); readScroll(); shown = progress;
  stage.classList.add('is-live');
}
