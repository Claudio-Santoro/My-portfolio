// "A chain is only as strong as its weakest link": the four photos hang as links of one forged steel chain.
// Scrolling walks the camera down it; at the last photo the rusted link takes the weight, necks where the rust
// has eaten it, and fractures: sparks, flakes of rust, the chain recoils, the open link swings, the photo falls.
// Verlet physics in 2D (x, y) drives the meshes; the pointer can push the chain like wind.
const stage = document.getElementById('stage');
const fail = () => stage.classList.add('is-dead'); // the page still has the text and every photo below

// ---------- small helpers: deterministic noise ----------
let seed = 5;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const wrapD = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); }; // distance on a loop of length 1
const gauss = (d, w) => Math.exp(-(d * d) / (2 * w * w));

let THREE;
try { THREE = await import('three'); } catch { fail(); }
if (THREE) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: stage.querySelector('canvas'), antialias: true, powerPreference: 'high-performance' }); }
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
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const ink = new THREE.Color('#0b0d17');
  scene.background = ink;
  scene.fog = new THREE.Fog(ink, 7, 16);

  // ---------- a winter night in Vienna for the steel to reflect: dark sky, street lamps, shop windows ----------
  {
    const env = new THREE.Scene();
    const c = document.createElement('canvas'); c.width = 8; c.height = 256;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#04060c'); gr.addColorStop(0.42, '#101828'); gr.addColorStop(0.52, '#2a2c3a'); gr.addColorStop(0.62, '#141218'); gr.addColorStop(1, '#08080a');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.BackSide }));
    env.add(sky);
    const glow = (color, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    glow('#ffb36b', 9, 1.2, 1.2, -14, 9, 10); glow('#ffb36b', 7, 1, 1, 16, 7, 6); glow('#ffc68a', 6, 0.8, 0.8, 6, 11, -14);  // street lamps
    glow('#d8e6ff', 2.4, 9, 3, -18, -1, -6); glow('#cfe0ff', 2, 7, 2.5, 18, 0, -10); glow('#fff1dc', 2.2, 10, 2, 0, -2, 20); // shop windows
    glow('#ff9a5c', 0.9, 60, 1.5, 0, -3, -30);                                                                               // the city's glow on the horizon
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env, 0.02).texture;
    scene.environmentIntensity = 1;
  }

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0x9fb4d8, 0x0b0d17, 0.45));
  const key = new THREE.DirectionalLight(0xcfd9ff, 1.8); // cold winter light from above
  key.position.set(-3, 6, 5);
  scene.add(key);
  const shop = new THREE.PointLight(0xffb27a, 0, 7, 1.6); // the luxury window's glow, lit at the last link
  scene.add(shop);
  const flash = new THREE.PointLight(0xffd7a0, 0, 4, 2);  // the spark when the link breaks
  scene.add(flash);

  // ---------- textures painted along each link: u runs around the link, v around the bar ----------
  const TW = mobile ? 512 : 1024, TH = mobile ? 32 : 64;
  function steelTextures(contacts, drips = []) {
    const mk = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return [c, c.getContext('2d')]; };
    const [mc, m] = mk(), [rc, r] = mk(), [bc, b] = mk();
    m.fillStyle = '#9da1a8'; m.fillRect(0, 0, TW, TH);
    r.fillStyle = 'rgb(95,95,95)'; r.fillRect(0, 0, TW, TH);         // roughness ~ .37
    b.fillStyle = '#808080'; b.fillRect(0, 0, TW, TH);
    for (let i = 0; i < TW * 0.5; i++) { // grime and forging marks
      const x = rand() * TW, y = rand() * TH, s = 2 + rand() * TH * 0.5;
      m.fillStyle = `rgba(${rand() < 0.5 ? '40,38,35' : '170,175,182'},${0.05 + rand() * 0.1})`; m.fillRect(x, y, s * 2, s);
      r.fillStyle = `rgba(150,150,150,${0.1 + rand() * 0.15})`; r.fillRect(x, y, s * 2, s);
      b.fillStyle = `rgba(${rand() < 0.5 ? 0 : 255},${rand() < 0.5 ? 0 : 255},${rand() < 0.5 ? 0 : 255},.12)`; b.beginPath(); b.arc(x, y, s * 0.5, 0, 7); b.fill();
    }
    for (let i = 0; i < TW * 0.25; i++) { // fine scratches along the link
      const x = rand() * TW, y = rand() * TH, l = 6 + rand() * 60;
      m.fillStyle = 'rgba(235,238,242,.14)'; m.fillRect(x, y, l, 1);
      r.fillStyle = 'rgba(40,40,40,.25)'; r.fillRect(x, y, l, 1);
      b.fillStyle = 'rgba(0,0,0,.25)'; b.fillRect(x, y, l, 1);
    }
    for (const u of contacts) { // worn bright where the links rub
      const x = u * TW, w = TW * 0.05;
      for (const [ctx, col] of [[m, 'rgba(215,220,226,.55)'], [r, 'rgba(25,25,25,.8)']]) {
        const gr = ctx.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr; ctx.fillRect(x - w, 0, w * 2, TH);
      }
    }
    for (const u of drips) for (let k = 0; k < 7; k++) { // rust bleeding from the weak link onto the frame under it
      const x = (u + (rand() - 0.5) * 0.03) * TW, w = 1 + rand() * 4, y0 = rand() * TH * 0.5;
      const gr = m.createLinearGradient(x, 0, x + w * 2, 0); gr.addColorStop(0, 'rgba(92,40,16,.55)'); gr.addColorStop(1, 'rgba(92,40,16,0)');
      m.fillStyle = gr; m.fillRect(x, y0, w * 2, TH * (0.3 + rand() * 0.5));
      r.fillStyle = 'rgba(200,200,200,.5)'; r.fillRect(x, y0, w, TH * 0.4);
    }
    const t = (c, srgb) => { const tx = new THREE.CanvasTexture(c); if (srgb) tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx; };
    return new THREE.MeshStandardMaterial({ map: t(mc, true), roughnessMap: t(rc), bumpMap: t(bc), bumpScale: 0.35, color: 0xffffff, metalness: 1, roughness: 1 });
  }
  function rustMaterial(neckU) {
    const mk = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return [c, c.getContext('2d')]; };
    const [mc, m] = mk(), [bc, b] = mk();
    m.fillStyle = '#4a2413'; m.fillRect(0, 0, TW, TH);
    b.fillStyle = '#707070'; b.fillRect(0, 0, TW, TH);
    const cols = ['#8f3b15', '#a8481a', '#c2742e', '#c9963f', '#2a140a', '#5c2a12'];
    for (let i = 0; i < TW * 1.4; i++) { // layered oxide, flakes and pits
      const x = rand() * TW, y = rand() * TH, s = 1 + rand() * rand() * TH * 0.6, c = cols[Math.floor(rand() * cols.length)];
      m.globalAlpha = 0.25 + rand() * 0.5; m.fillStyle = c; m.beginPath(); m.ellipse(x, y, s * (1 + rand()), s, rand() * 3, 0, 7); m.fill();
      b.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.4)'; b.beginPath(); b.arc(x, y, s * 0.7, 0, 7); b.fill();
    }
    m.globalAlpha = 1;
    const x = neckU * TW, w = TW * 0.06; // eaten deepest where it will give
    const gr = m.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, 'rgba(30,14,6,0)'); gr.addColorStop(0.5, 'rgba(30,14,6,.75)'); gr.addColorStop(1, 'rgba(30,14,6,0)');
    m.fillStyle = gr; m.fillRect(x - w, 0, w * 2, TH);
    const t = (c, srgb) => { const tx = new THREE.CanvasTexture(c); if (srgb) tx.colorSpace = THREE.SRGBColorSpace; return tx; };
    return new THREE.MeshStandardMaterial({ map: t(mc, true), bumpMap: t(bc), bumpScale: 1.6, roughness: 0.95, metalness: 0.15 });
  }

  // ---------- forged links: a round bar bent into a loop, a weld, a few dents ----------
  function ringPath(w, h, r) {
    const pts = [], n = 18, hw = w / 2 - r, hh = h / 2 - r;
    const corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0)); } };
    corner(hw, hh, 0); corner(-hw, hh, Math.PI / 2); corner(-hw, -hh, Math.PI); corner(hw, -hh, Math.PI * 1.5);
    return pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 1e-4);
  }
  const RADIAL = mobile ? 10 : 16;
  function forged(curve, radius, { seg, weldU = -1, dents = 2, shape = null, closed = true }) {
    const g = new THREE.TubeGeometry(curve, seg, radius, RADIAL, closed);
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    const base = new Float32Array(pos.count * 3), center = new Float32Array(pos.count * 3), us = new Float32Array(pos.count);
    const dl = [...Array(dents)].map(() => [rand(), rand(), 0.01 + rand() * 0.015]);
    for (let k = 0; k < pos.count; k++) {
      const u = uv.getX(k), v = uv.getY(k), a = v * Math.PI * 2;
      let s = 1 + 0.035 * (vnoise(u * 50, Math.cos(a) * 1.5 + 4) - 0.5) + 0.025 * (vnoise(u * 9 + 3, Math.sin(a) * 1.5) - 0.5);
      if (weldU >= 0) s += 0.17 * gauss(wrapD(u, weldU), 0.01);
      for (const [du, dv, w] of dl) s -= 0.08 * gauss(Math.hypot(wrapD(u, du), wrapD(v, dv) * 0.12), w);
      if (shape) s *= shape(u, v);
      const cx = pos.getX(k) - nor.getX(k) * radius, cy = pos.getY(k) - nor.getY(k) * radius, cz = pos.getZ(k) - nor.getZ(k) * radius;
      center.set([cx, cy, cz], k * 3); us[k] = u;
      pos.setXYZ(k, cx + nor.getX(k) * radius * s, cy + nor.getY(k) * radius * s, cz + nor.getZ(k) * radius * s);
      base.set([pos.getX(k), pos.getY(k), pos.getZ(k)], k * 3);
    }
    g.computeVertexNormals();
    g.userData = { base, center, us };
    return g;
  }
  // where along a loop the top and bottom of the link sit (that is where neighbours rub)
  const contactsOf = (curve) => { let top = 0, bot = 0, ty = -1e9, by = 1e9; for (let i = 0; i < 400; i++) { const p = curve.getPointAt(i / 400); const s = p.y - Math.abs(p.x) * 0.2; if (s > ty) { ty = s; top = i / 400; } const s2 = p.y + Math.abs(p.x) * 0.2; if (s2 < by) { by = s2; bot = i / 400; } } return [top, bot]; };

  // ---------- the chain ----------
  const RF = 0.05, RC = 0.045, BAR = 0.06;     // bar radius of photo frames, connectors, ceiling bar
  const HC = 0.66, WC = 0.32;                  // connector link outer size
  const GAP = HC - 2 * RC - 2 * RF;            // the bars of two frames, resting inside one connector
  const MAXW = mobile ? 2.1 : 2.5, MAXH = 1.6;
  const photos = buttons.map(b => b.querySelector('img'));
  const frames = [], loader = new THREE.TextureLoader();
  const W = photos.length - 1; // the weakest link is the one that holds the last photo

  const cCurve = new THREE.CatmullRomCurve3(ringPath(WC, HC, WC / 2), true, 'catmullrom', 0.1);
  const [cTop, cBot] = contactsOf(cCurve);
  const NECK = 0.47;
  const TURN = 1.0;                            // how far each connector turns from the photo frames                           // on the left leg, low: where the rust has eaten through
  photos.forEach((img, i) => {
    const r = img.naturalWidth / img.naturalHeight || +img.getAttribute('width') / +img.getAttribute('height');
    let w = MAXH * r, h = MAXH;
    if (w > MAXW) { w = MAXW; h = MAXW / r; }
    const m = 0.13, fw = w + m * 2, fh = h + m * 2;
    const curve = new THREE.CatmullRomCurve3(ringPath(fw, fh, 0.16), true, 'catmullrom', 0.1);
    const [top, bot] = contactsOf(curve);
    const g = new THREE.Group();
    const ring = new THREE.Mesh(forged(curve, RF, { seg: mobile ? 180 : 300, weldU: (top + bot) / 2 + 0.25, dents: 3 }), steelTextures([top, bot], i === W ? [top] : []));
    const tex = loader.load(img.currentSrc || img.src);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }));
    plane.userData.index = i;
    g.add(ring, plane);
    scene.add(g);
    frames.push({ g, plane, h: fh }); // node to node: the path is the bar's centre line, top bar to bottom bar
  });

  const steel = steelTextures([cTop, cBot]);
  const rust = rustMaterial(NECK);
  // corrosion: the bar thins to a neck, pitted all over
  const corroded = (u, v) => (1 - 0.58 * gauss(wrapD(u, NECK), 0.045)) * (1 + 0.16 * (vnoise(u * 70, Math.cos(v * 6.283) * 2 + 9) - 0.5));
  const connectors = frames.map((_, i) => {
    const weakLink = i === W;
    const geo = forged(cCurve, RC, { seg: mobile ? 90 : 160, weldU: weakLink ? -1 : 0.9, dents: 2, shape: weakLink ? corroded : null });
    const outer = new THREE.Group(), inner = new THREE.Mesh(geo, weakLink ? rust : steel);
    inner.rotation.y = TURN; // threaded through the frames; turned less than 90 degrees so, seen from three quarters, they read as rings
    outer.add(inner); scene.add(outer);
    return { outer, inner };
  });

  // the weak link, broken: an open C that stays on the frame above, and the bit the rust ate, which flies off
  const BREAK = 0.05;
  function arc(u0, u1, stretch) {
    const pts = []; const n = 40;
    for (let k = 0; k <= n; k++) { const u = ((u0 + (u1 - u0) * k / n) % 1 + 1) % 1; const p = cCurve.getPointAt(u); p.y *= stretch; pts.push(p); }
    const c = new THREE.CatmullRomCurve3(pts, false);
    return forged(c, RC, { seg: mobile ? 60 : 110, dents: 1, closed: false, shape: (t) => (1 - 0.6 * Math.max(gauss(t, 0.06), gauss(1 - t, 0.06))) * (1 + 0.16 * (vnoise(t * 70, 3) - 0.5)) });
  }
  function jaggedCap(curve, t, r) { // a torn end: an irregular fan, not a clean cut
    const p = curve.getPointAt(t), T = curve.getTangentAt(t), N = new THREE.Vector3(0, 0, 1).cross(T).normalize(), B = T.clone().cross(N).normalize();
    const n = 12, v = [p.x + T.x * r * (rand() - 0.5), p.y + T.y * r * (rand() - 0.5), p.z + T.z * r * (rand() - 0.5)];
    for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 2, rr = r * (0.75 + rand() * 0.4), j = (rand() - 0.5) * r * 1.4; v.push(p.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * rr + T.x * j, p.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * rr + T.y * j, p.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * rr + T.z * j); }
    const idx = []; for (let k = 1; k <= n; k++) idx.push(0, k, k + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const brokenC = new THREE.Group(), shard = new THREE.Group();
  {
    const STR = 1.32; // the link was stretched when it went
    const cGeo = arc(NECK + BREAK, NECK + 1 - BREAK, STR), sGeo = arc(NECK - BREAK, NECK + BREAK, STR);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x6e5a4c, roughness: 0.6, metalness: 0.7, side: THREE.DoubleSide }); // bright, raw metal inside
    const c = new THREE.Mesh(cGeo, rust), s = new THREE.Mesh(sGeo, rust);
    const crv = (geo) => { const pts = []; const cen = geo.userData.center; for (let k = 0; k < cen.length; k += 3 * (RADIAL + 1)) pts.push(new THREE.Vector3(cen[k], cen[k + 1], cen[k + 2])); return new THREE.CatmullRomCurve3(pts); };
    const cc = crv(cGeo), sc = crv(sGeo);
    c.add(new THREE.Mesh(jaggedCap(cc, 0, RC * 0.45), capMat), new THREE.Mesh(jaggedCap(cc, 1, RC * 0.45), capMat));
    s.add(new THREE.Mesh(jaggedCap(sc, 0, RC * 0.45), capMat), new THREE.Mesh(jaggedCap(sc, 1, RC * 0.45), capMat));
    c.rotation.y = s.rotation.y = TURN;
    // the C hangs from the frame above by its top end: put its pivot on that frame's lower bar
    c.position.y = -(GAP / 2) * STR;
    brokenC.add(c); shard.add(s);
  }
  brokenC.visible = shard.visible = false;
  scene.add(shard);

  // ceiling bar the chain hangs from
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(BAR, BAR, 3, 24), steelTextures([0.5]));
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
  let broken = false, fallen = false, snapAt = 0;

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
  const softDot = (inner, outer) => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); };
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.05, map: softDot('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false, opacity: 0.75 }));
  scene.add(snow);

  // ---------- the break: rust flakes, a puff of orange dust, sparks ----------
  const NF = mobile ? 50 : 150, ND = mobile ? 16 : 45, NS = mobile ? 14 : 36;
  const flakeMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ color: 0x8a3d16, roughness: 1, metalness: 0.1 }), NF);
  flakeMesh.visible = false; flakeMesh.frustumCulled = false; scene.add(flakeMesh);
  const flakesSim = [...Array(NF)].map(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0 }));
  const puffGeo = new THREE.BufferGeometry(), puffPos = new Float32Array(ND * 3); puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
  const puff = new THREE.Points(puffGeo, new THREE.PointsMaterial({ size: 0.35, map: softDot('rgba(190,110,60,.55)', 'rgba(190,110,60,0)'), transparent: true, depthWrite: false, opacity: 0 }));
  puff.visible = false; puff.frustumCulled = false; scene.add(puff);
  const puffSim = [...Array(ND)].map(() => new THREE.Vector3());
  const sparkGeo = new THREE.BufferGeometry(), sparkPos = new Float32Array(NS * 3); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.06, map: softDot('rgba(255,235,190,1)', 'rgba(255,150,60,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.visible = false; sparks.frustumCulled = false; scene.add(sparks);
  const sparkSim = [...Array(NS)].map(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3() }));
  const shardV = new THREE.Vector3(), shardW = new THREE.Vector3(), tumble = new THREE.Vector3(), tumbleV = new THREE.Vector3();
  const brk = new THREE.Vector3();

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

  // ---------- the weak link under load: it stretches and necks where the rust is ----------
  const wg = connectors[W].inner.geometry, wpos = wg.attributes.position, { base: wb, center: wc, us: wu } = wg.userData;
  let deformedAt = -1;
  function deform(T) {
    if (Math.abs(T - deformedAt) < 0.004) return;
    deformedAt = T;
    for (let k = 0; k < wpos.count; k++) {
      const neck = gauss(wrapD(wu[k], NECK), 0.05), pull = 1 - 0.62 * T * neck;
      const cx = wc[k * 3], cy = wc[k * 3 + 1], cz = wc[k * 3 + 2];
      let x = cx + (wb[k * 3] - cx) * pull, yy = cy + (wb[k * 3 + 1] - cy) * pull, z = cz + (wb[k * 3 + 2] - cz) * pull;
      yy *= 1 + 0.32 * T;                          // the whole link stretches
      x -= 0.05 * T * neck;                        // and bends out at the neck
      wpos.setXYZ(k, x, yy, z);
    }
    wpos.needsUpdate = true; wg.computeVertexNormals();
  }

  // ---------- frame loop ----------
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10); // smootherstep: dwell on each link
  let last = performance.now(), running = false, raf = 0, shake = 0, noteIdx = -1;
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3();

  function snap(now) {
    broken = true; snapAt = now;
    stage.classList.add('is-broken');
    // where it breaks, in the world
    brk.copy(cCurve.getPointAt(NECK)).multiply(new THREE.Vector3(1, 1.32, 1));
    connectors[W].inner.localToWorld(brk);
    connectors[W].outer.visible = false;
    // the open C stays on the frame above; its pivot is that frame's lower bar
    frames[W - 1].g.add(brokenC); brokenC.position.set(0, -frames[W - 1].h / 2, 0); brokenC.rotation.set(0, 0, 0); brokenC.visible = true;
    // the bit the rust ate flies off
    connectors[W].inner.getWorldPosition(shard.position); shard.quaternion.copy(connectors[W].outer.quaternion); shard.visible = true;
    shardV.set(-1.2 - Math.random(), 0.8 + Math.random(), 0.9 + Math.random()); shardW.set(9, 6, 4);
    // released tension: the chain above jumps up, the photo goes with a twist
    const recoil = 0.06;
    for (let k = 0; k < W; k++) { tops[k].py = tops[k].y - recoil * (k + 1) / W; bots[k].py = bots[k].y - recoil * (k + 1) / W; }
    tops[W].px -= 0.02; bots[W].px += 0.03;
    tops[W].m = bots[W].m = 1;
    tumbleV.set(1.1 + Math.random() * 0.6, 0.8 + Math.random() * 0.8, 0);
    // flakes, dust, sparks from the break
    flakeMesh.visible = puff.visible = sparks.visible = true;
    flakesSim.forEach(f => { f.p.copy(brk); f.v.set((Math.random() - 0.5) * 2.4, Math.random() * 1.8 - 0.2, (Math.random() - 0.3) * 2.2); f.w.set(Math.random() * 12, Math.random() * 12, Math.random() * 12); f.s = 0.008 + Math.random() * Math.random() * 0.03; });
    puffSim.forEach(v => v.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.2) * 0.6, (Math.random() - 0.5) * 0.8));
    sparkSim.forEach(s => { s.p.copy(brk); s.v.set((Math.random() - 0.5) * 6, Math.random() * 4 - 1, (Math.random() - 0.5) * 6); });
    flash.position.copy(brk);
    shake = 0.12;
  }

  function effects(now, dt) {
    const age = (now - snapAt) / 1000;
    flash.intensity = age < 0.25 ? 14 * Math.exp(-age * 18) : 0;
    // sparks: fast, bright, gone in a moment
    sparks.material.opacity = Math.max(0, 1 - age / 0.45);
    sparkSim.forEach((s, k) => { s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); sparkPos.set([s.p.x, s.p.y, s.p.z], k * 3); });
    sparkGeo.attributes.position.needsUpdate = true;
    // dust puff: billows, drifts, fades
    puff.material.opacity = Math.max(0, Math.min(1, age * 8) * (1 - age / 2.2)) * 0.8;
    puff.material.size = 0.25 + age * 0.5;
    puffSim.forEach((v, k) => puffPos.set([brk.x + v.x * (1 - Math.exp(-age * 2.5)), brk.y + v.y * (1 - Math.exp(-age * 2)) - age * 0.08, brk.z + v.z * (1 - Math.exp(-age * 2.5))], k * 3));
    puffGeo.attributes.position.needsUpdate = true;
    // rust flakes: tumbling, falling past
    flakesSim.forEach((f, k) => {
      f.v.y -= 5.5 * dt; f.v.multiplyScalar(0.985); f.p.addScaledVector(f.v, dt);
      f.r.x += f.w.x * dt; f.r.y += f.w.y * dt; f.r.z += f.w.z * dt;
      m4.compose(f.p, q4.setFromEuler(f.r), s4.set(f.s, f.s * 0.25, f.s * 0.8)); flakeMesh.setMatrixAt(k, m4);
    });
    flakeMesh.instanceMatrix.needsUpdate = true;
    // the shard
    shardV.y -= 5.5 * dt; shard.position.addScaledVector(shardV, dt);
    shard.rotation.x += shardW.x * dt; shard.rotation.y += shardW.y * dt; shard.rotation.z += shardW.z * dt;
    // the open link swings on the bar above, settling
    brokenC.rotation.x = 0.9 * Math.exp(-age * 0.7) * Math.sin(age * 4.2);
    brokenC.rotation.z = 0.25 * Math.exp(-age * 0.9) * Math.sin(age * 3.1 + 1);
    if (age > 3) flakeMesh.visible = puff.visible = sparks.visible = false;
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.033, (now - last) / 1000); last = now;

    // camera walks down the links over the first 70% of the stage
    const walk = Math.min(1, progress / 0.7) * W, i = Math.min(W - 1, Math.floor(walk));
    const targetY = W ? THREE.MathUtils.lerp(rest[i], rest[i + 1], ease(walk - i)) : rest[0];
    camY += (targetY - camY) * 0.12;

    // tension: past 70% the last photo grows heavier and the rusted link necks until it gives
    const tension = THREE.MathUtils.clamp((progress - 0.7) / 0.16, 0, 1);
    if (!broken) {
      tops[W].m = bots[W].m = 1 + tension * 5;
      weak.len = GAP + tension * 0.32 * HC * 0.5;
      deform(tension);
      if (tension > 0.8) { const j = (Math.random() - 0.5) * 0.005 * tension; tops[W].x += j; }
      if (tension >= 1) snap(now);
    } else effects(now, dt);
    shop.intensity = 2.5 * Math.min(1, Math.max(0, (progress - 0.55) / 0.2));
    shop.position.set(1.2, rest[W] + 0.3, 1.6);

    step(dt);
    if (broken && !fallen && bots[W].y < camY - 14) { fallen = true; frames[W].g.visible = false; }

    frames.forEach((f, k) => {
      const t = tops[k], b = bots[k];
      f.g.position.set((t.x + b.x) / 2, (t.y + b.y) / 2, 0);
      f.g.rotation.set(0, 0, Math.atan2(b.x - t.x, t.y - b.y)); // local -Y points from top to bottom node
      const c = connectors[k], a = k ? bots[k - 1] : anchor;
      c.outer.position.set((a.x + t.x) / 2, (a.y + t.y) / 2, 0);
      c.outer.rotation.z = Math.atan2(t.x - a.x, a.y - t.y);
    });
    if (broken) { // the fallen photo turns over in depth as well as it drops
      const age = (now - snapAt) / 1000;
      tumble.copy(tumbleV).multiplyScalar(age * age * 0.5 + age * 0.2);
      frames[W].g.rotation.x = tumble.x; frames[W].g.rotation.y = tumble.y;
      frames[W].g.position.z = -age * age * 0.6;
    }
    bar.position.set(0, BAR * 0.2, 0);

    // snow drifts down around the camera
    for (let k = 0; k < flakes; k++) {
      sp[k * 3 + 1] -= sv[k] * dt; sp[k * 3] += Math.sin(now / 1400 + k) * 0.0008;
      if (sp[k * 3 + 1] < camY - 5) sp[k * 3 + 1] += 10;
      if (sp[k * 3 + 1] > camY + 5) sp[k * 3 + 1] -= 10;
    }
    snowGeo.attributes.position.needsUpdate = true;

    shake *= 0.9;
    // three-quarter view: the links threaded at right angles read as rings, not rods
    camera.position.set(dist * 0.36 + (Math.random() - 0.5) * shake, camY - lift + 0.15 + (Math.random() - 0.5) * shake, dist * 0.94);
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
