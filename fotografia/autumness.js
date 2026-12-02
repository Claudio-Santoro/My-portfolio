// "Autumness": the avenue in Łazienki park from photo 8. Very tall trees close over a central path that leads to a
// round clearing with benches and lamps; a person stands on the path looking up at the trees, the colours, the
// falling leaves. The photos hang from the low branches of many different trees. Scrolling, autumn passes: the light
// goes from gold to red to a cold grey, the crowns thin out, the photos come loose one at a time and fall the way
// leaves fall. Everything that falls is a function of the scroll, so it plays backwards too. Units are metres.
const stage = document.getElementById('stage');
const fail = () => stage.classList.add('is-dead');

let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

let THREE, merge;
try {
  THREE = await import('three');
  ({ mergeGeometries: merge } = await import('three/addons/utils/BufferGeometryUtils.js'));
} catch { fail(); }
let renderer;
if (THREE) {
  try { renderer = new THREE.WebGLRenderer({ canvas: stage.querySelector('canvas'), antialias: true }); } catch { fail(); }
}
if (renderer) init();

function init() {
  const V3 = THREE.Vector3;
  const canvas = renderer.domElement;
  const buttons = [...document.querySelectorAll('.sp-roll button.shot')];
  const mobile = matchMedia('(max-width: 760px)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  if (!mobile) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(mobile ? 64 : 52, stage.clientWidth / innerHeight, 0.1, 400);
  const EYE = new V3(0, 1.65, 11), LOOK = new V3(0, 5.2, -14);   // standing on the path, looking up the avenue
  camera.position.copy(EYE); camera.lookAt(LOOK);
  const SCENE = 30;                                                 // seconds of "scene time" across the whole scroll
  const CLEAR = new V3(0, 0, -34), CLEAR_R = 7.5, PATH_W = 3.4;    // the round clearing at the end of the path

  // ---------- the season: gold, red, cold grey ----------
  const C = (h) => new THREE.Color(h);
  const SEASON = [
    { sky: C('#f3e6c6'), top: C('#b9c3cf'), sun: C('#ffd59a'), sunI: 2.3, haze: C('#d9c29b'), ground: C('#e0a25a'), back: 0.5 },
    { sky: C('#f0c79c'), top: C('#a8acb8'), sun: C('#ffb47a'), sunI: 1.9, haze: C('#c99a74'), ground: C('#c9783e'), back: 0.42 },
    { sky: C('#c3c7cd'), top: C('#8c949f'), sun: C('#dfe5ee'), sunI: 0.8, haze: C('#a4a9b0'), ground: C('#5e4a38'), back: 0.1 },
  ];
  const S = { sky: C('#fff'), top: C('#fff'), sun: C('#fff'), haze: C('#fff'), ground: C('#fff'), sunI: 1, back: 0 };
  function season(p) {
    const a = p < 0.5 ? SEASON[0] : SEASON[1], b = p < 0.5 ? SEASON[1] : SEASON[2], t = smooth(0, 1, p < 0.5 ? p * 2 : (p - 0.5) * 2);
    for (const k of ['sky', 'top', 'sun', 'haze', 'ground']) S[k].lerpColors(a[k], b[k], t);
    S.sunI = a.sunI + (b.sunI - a.sunI) * t; S.back = a.back + (b.back - a.back) * t;
  }
  season(0);

  // ---------- light: a low sun behind the trees on the left, soft sky light ----------
  const hemi = new THREE.HemisphereLight(0xc9d0dc, 0x5a3a20, 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd59a, 2.3); sun.position.set(-34, 26, -50); sun.target.position.set(0, 0, -12);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xfff0dc, 0.7); fill.position.set(6, 8, 30); scene.add(fill);
  if (!mobile) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 140;
    sun.shadow.bias = -0.0006; sun.shadow.radius = 3;
  }
  scene.fog = new THREE.FogExp2(0xd9c29b, 0.013);

  // ---------- canvas helpers ----------
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

  // sky: pale and bright through the canopy, the sun's glow low on the left
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(600, 220), new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { uTop: { value: S.top }, uHor: { value: S.sky }, uSun: { value: S.sun }, uGlow: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 uTop, uHor, uSun; uniform float uGlow; varying vec2 vUv;
      void main(){ vec3 c = mix(uHor, uTop, smoothstep(.35, .9, vUv.y));
        float d = distance(vUv * vec2(2.7, 1.), vec2(.36 * 2.7, .3));
        c += uSun * (exp(-d * 7.) * 1.1 + exp(-d * 2.) * .3) * uGlow;
        gl_FragColor = vec4(c, 1.); }`,
  }));
  sky.position.set(0, 70, -170); scene.add(sky);

  // bark: deep vertical furrows, dark, as on old chestnuts and limes
  const bark = (() => {
    const [c, g] = cv(256, 512);
    g.fillStyle = '#3a332d'; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 3000; i++) { const x = rnd() * 256, y = rnd() * 512, l = 10 + rnd() * 60; g.fillStyle = `rgba(${rnd() < 0.5 ? '16,13,11' : '110,100,88'},${0.08 + rnd() * 0.18})`; g.fillRect(x, y, 1 + rnd() * 3, l); }
    for (let i = 0; i < 46; i++) { let x = rnd() * 256; g.strokeStyle = 'rgba(10,8,7,.75)'; g.lineWidth = 1.5 + rnd() * 3; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < 512; y += 14) { x += (rnd() - 0.5) * 6; g.lineTo(x, y); } g.stroke(); }
    const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2.5, roughness: 0.95 });

  // leaf litter, thick and orange
  const litter = (() => {
    const [c, g] = cv(512, 512);
    g.fillStyle = '#6a4220'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) { const l = 190 + rnd() * 65; g.fillStyle = `rgba(${l},${l * (0.6 + rnd() * 0.25)},${l * 0.22},${0.5 + rnd() * 0.5})`; g.save(); g.translate(rnd() * 512, rnd() * 512); g.rotate(rnd() * 6.3); g.beginPath(); g.ellipse(0, 0, 3 + rnd() * 7, 2 + rnd() * 4, 0, 0, 7); g.fill(); g.restore(); }
    const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); return t;
  })();
  const gravel = (() => {
    const [c, g] = cv(256, 256);
    g.fillStyle = '#a99779'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) { const l = 120 + rnd() * 100; g.fillStyle = `rgba(${l},${l * 0.93},${l * 0.8},.55)`; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2); }
    for (let i = 0; i < 70; i++) { const l = 170 + rnd() * 70; g.fillStyle = `rgba(${l},${l * 0.55},${l * 0.2},.8)`; g.save(); g.translate(rnd() * 256, rnd() * 256); g.rotate(rnd() * 6.3); g.beginPath(); g.ellipse(0, 0, 3 + rnd() * 5, 2 + rnd() * 3, 0, 0, 7); g.fill(); g.restore(); }
    const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();

  // three leaves drawn with their veins: horse chestnut, maple, oak. White, so each leaf takes its own colour
  const atlas = (() => {
    const [c, g] = cv(384, 128);
    const veins = (x0, y0, x1, y1) => { g.strokeStyle = 'rgba(70,60,40,.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    const shade = (ox) => { const gr = g.createRadialGradient(ox + 64, 70, 4, ox + 64, 64, 70); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#cfc8b8'); return gr; };
    g.fillStyle = shade(0);
    for (let i = -3; i <= 3; i++) { const a = -Math.PI / 2 + i * 0.42, L = 52 - Math.abs(i) * 7; g.save(); g.translate(64, 104); g.rotate(a + Math.PI / 2); g.beginPath(); g.ellipse(0, -L / 2 - 4, L * 0.22, L / 2, 0, 0, 7); g.fill(); g.restore(); }
    for (let i = -3; i <= 3; i++) { const a = -Math.PI / 2 + i * 0.42, L = 52 - Math.abs(i) * 7; veins(64, 104, 64 + Math.cos(a) * (L + 2), 104 + Math.sin(a) * (L + 2)); }
    veins(64, 104, 64, 126);
    g.fillStyle = shade(128); g.beginPath();
    for (let k = 0; k <= 200; k++) { const th = (k / 200) * Math.PI * 2, r = 30 + 26 * Math.pow(Math.abs(Math.cos(2.5 * (th + Math.PI / 2))), 0.7) + (k % 8 < 4 ? 2.5 : 0); const x = 192 + Math.cos(th) * r, y = 62 - Math.sin(th) * r * 0.95; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.fill();
    for (let i = -2; i <= 2; i++) { const a = Math.PI / 2 + i * 1.256; veins(192, 70, 192 + Math.cos(a) * 52, 70 - Math.sin(a) * 52); }
    veins(192, 70, 192, 124);
    g.fillStyle = shade(256); g.beginPath();
    for (let k = 0; k <= 60; k++) { const t = k / 60, w = Math.sin(Math.PI * t) * 26 * (0.72 + 0.28 * Math.cos(t * Math.PI * 9)); const y = 118 - t * 108; k ? g.lineTo(320 + w, y) : g.moveTo(320 + w, y); }
    for (let k = 60; k >= 0; k--) { const t = k / 60, w = Math.sin(Math.PI * t) * 26 * (0.72 + 0.28 * Math.cos(t * Math.PI * 9 + 0.6)); g.lineTo(320 - w, 118 - t * 108); }
    g.fill(); veins(320, 124, 320, 12);
    for (let k = 1; k < 5; k++) { const y = 118 - k * 22; veins(320, y, 338, y - 14); veins(320, y, 302, y - 14); }
    return tex(c);
  })();
  // a clump of foliage on one card: a crown needs thousands of leaves, so they come in bunches
  const clumpTex = (() => {
    const [c, g] = cv(256, 256);
    for (let i = 0; i < 160; i++) {
      const rr = Math.sqrt(rnd()) * 112, a0 = rnd() * 6.3, x = 128 + Math.cos(a0) * rr, y = 128 + Math.sin(a0) * rr * 0.85, r = 7 + rnd() * 8, l = 185 + rnd() * 70;
      g.save(); g.translate(x, y); g.rotate(rnd() * 6.3);
      g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.8, -r * 0.5, r * 0.7, r * 0.6, 0, r); g.bezierCurveTo(-r * 0.7, r * 0.6, -r * 0.8, -r * 0.5, 0, -r); g.fill();
      g.strokeStyle = 'rgba(90,80,60,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); g.restore();
    }
    return tex(c);
  })();

  // ---------- the ground, the path, the clearing ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ map: litter, color: S.ground }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const pathMat = new THREE.MeshLambertMaterial({ map: gravel, color: 0xc9b89a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  {
    const g = new THREE.PlaneGeometry(PATH_W, 60, 1, 30); g.rotateX(-Math.PI / 2); g.translate(0, 0.01, 12 - 30);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * 20);
    const path = new THREE.Mesh(g, pathMat); path.receiveShadow = true; scene.add(path);
    const cg = new THREE.CircleGeometry(CLEAR_R, 64); cg.rotateX(-Math.PI / 2); cg.translate(CLEAR.x, 0.012, CLEAR.z);
    const cuv = cg.attributes.uv; for (let k = 0; k < cuv.count; k++) cuv.setXY(k, cuv.getX(k) * 6, cuv.getY(k) * 6);
    const disc = new THREE.Mesh(cg, pathMat); disc.receiveShadow = true; scene.add(disc);
    const g2 = new THREE.PlaneGeometry(2.6, 40, 1, 20); g2.rotateX(-Math.PI / 2); g2.translate(CLEAR.x, 0.01, CLEAR.z - CLEAR_R - 19); // the path goes on beyond
    scene.add(new THREE.Mesh(g2, pathMat));
  }
  // the round flower bed in the middle of the clearing, orange as in the photo
  const bedTop = (() => { const [c, g] = cv(256, 256); g.fillStyle = '#3d2a12'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const h = rnd(); g.fillStyle = h < 0.6 ? `rgba(232,${110 + rnd() * 50},40,.9)` : h < 0.85 ? `rgba(206,62,32,.9)` : 'rgba(60,70,30,.8)'; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1.5 + rnd() * 3, 0, 7); g.fill(); } return tex(c); })();
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.75, 0.35, 48), [new THREE.MeshLambertMaterial({ color: 0x5a5148 }), new THREE.MeshLambertMaterial({ map: bedTop }), new THREE.MeshLambertMaterial({ color: 0x5a5148 })]);
  bed.position.set(CLEAR.x, 0.175, CLEAR.z); bed.receiveShadow = true; scene.add(bed);

  // benches: around the clearing facing its centre, and along the path facing it
  const wood = new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: 0x1b1d1c, roughness: 0.5, metalness: 0.6 });
  function bench(x, z, toward) {
    const g = new THREE.Group(), box = (w, h, d, m, bx, by, bz, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(bx, by, bz); o.rotation.x = rx; o.castShadow = !mobile; g.add(o); };
    for (const bx of [-0.82, 0.82]) { box(0.06, 0.44, 0.06, iron, bx, 0.22, 0.2); box(0.06, 0.44, 0.06, iron, bx, 0.22, -0.2); box(0.06, 0.06, 0.5, iron, bx, 0.44, 0); box(0.06, 0.55, 0.06, iron, bx, 0.72, -0.24, -0.2); }
    for (let k = 0; k < 4; k++) box(1.8, 0.04, 0.1, wood, 0, 0.47, -0.18 + k * 0.125);
    for (let k = 0; k < 3; k++) box(1.8, 0.1, 0.04, wood, 0, 0.63 + k * 0.14, -0.26 - k * 0.028, -0.2);
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(toward.x - x, toward.z - z); // the seat looks at `toward`
    scene.add(g);
  }
  // lamps: a green iron post with a lantern; they come on when the light turns cold
  const lampGlass = new THREE.MeshStandardMaterial({ color: 0x2a2418, emissive: 0xffb066, emissiveIntensity: 0.1 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x1d2a23, roughness: 0.6, metalness: 0.5 });
  const glowTex = (() => { const [c, g] = cv(64, 64); const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,205,140,1)'); gr.addColorStop(1, 'rgba(255,205,140,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c); })();
  const lamps = [];
  function lamp(x, z, withLight) {
    const L = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 3.6, 10), metal); pole.position.y = 1.8; pole.castShadow = !mobile;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 10), metal); foot.position.y = 0.2;
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.45, 6), lampGlass); glass.position.y = 3.83;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.24, 6), metal); cap.position.y = 4.17;
    L.add(pole, foot, glass, cap); L.position.set(x, 0, z); scene.add(L);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    glow.position.set(x, 3.83, z); glow.scale.setScalar(2.2); scene.add(glow);
    let light = null;
    if (withLight) { light = new THREE.PointLight(0xffb066, 0, 14, 1.5); light.position.copy(glow.position); scene.add(light); }
    lamps.push({ glow, light });
  }
  {
    const benchAngles = [140, 175, 210, 245, 295, 330, 5, 40];
    benchAngles.forEach(a => { const r = THREE.MathUtils.degToRad(a); bench(CLEAR.x + Math.cos(r) * (CLEAR_R - 0.6), CLEAR.z + Math.sin(r) * (CLEAR_R - 0.6), CLEAR); });
    [[-1, -14], [1, -19], [-1, -22], [1, -8]].forEach(([s, z]) => bench(s * (PATH_W / 2 + 0.7), z, new V3(0, 0, z)));
    [60, 120, 190, 260, 350].forEach((a, i) => { const r = THREE.MathUtils.degToRad(a); lamp(CLEAR.x + Math.cos(r) * (CLEAR_R + 0.5), CLEAR.z + Math.sin(r) * (CLEAR_R + 0.5), i === 0 && !mobile); });
    lamp(PATH_W / 2 + (mobile ? 0.5 : 0.9), 2, true);         // the near one, on the right of the path, in plain sight
    lamp(-(PATH_W / 2 + 0.6), -12, !mobile);
  }

  // ---------- the trees: very tall, straight trunks, the crown high up, low limbs over the path ----------
  const tubes = [], spots = [], hangs = [];          // spots: where leaves grow; hangs: low branch tips a photo can hang from
  const bend = new V3();
  function limb(tree, p, dir, len, rad, depth, low) {
    const n = depth === 0 ? 5 : 4, pts = [p.clone()], d = dir.clone();
    for (let k = 1; k <= n; k++) { const w = depth === 0 ? 0.14 : 0.26; d.add(bend.set((rnd() - 0.5) * w, (rnd() - 0.5) * 0.12 - 0.03 * depth, (rnd() - 0.5) * w)).normalize(); pts.push(pts[k - 1].clone().addScaledVector(d, len / n)); }
    const curve = new THREE.CatmullRomCurve3(pts), segs = depth === 0 ? 6 : 4, radial = mobile ? 4 : 6;
    const g = new THREE.TubeGeometry(curve, segs, rad, radial, false);
    const pos = g.attributes.position, uv = g.attributes.uv, c = new V3();
    for (let i = 0; i <= segs; i++) { curve.getPointAt(i / segs, c); const s = 1 - 0.55 * (i / segs); for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * s, c.y + (pos.getY(k) - c.y) * s, c.z + (pos.getZ(k) - c.z) * s); uv.setX(k, uv.getX(k) * len * 0.5); } }
    g.computeVertexNormals(); tubes.push(g);
    if (depth >= 1) for (let k = 0; k < (depth === 2 ? 7 : 4); k++) spots.push({ p: curve.getPointAt(0.25 + rnd() * 0.75).clone(), tree });
    if (depth === 2) { if (low) hangs.push({ p: pts[n].clone(), tree }); return; }
    const kids = depth === 0 ? 3 : 2 + (rnd() < 0.5 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const nd = d.clone().applyAxisAngle(new V3(0, 1, 0), (k - (kids - 1) / 2) * (0.55 + rnd() * 0.3)); nd.y += 0.22; nd.normalize(); // twigs keep rising, as on a real crown
      limb(tree, curve.getPointAt(0.45 + rnd() * 0.5), nd, len * (0.58 + rnd() * 0.1), rad * 0.58, depth + 1, low);
    }
  }
  let treeCount = 0;
  function tallTree(x, z, H, R, lowLimbs, towardPath) {
    const tree = treeCount++, n = 8, pts = [];
    let wx = 0, wz = 0;
    for (let k = 0; k <= n; k++) { wx += (rnd() - 0.5) * 0.25; wz += (rnd() - 0.5) * 0.25; pts.push(new V3(x + wx * (k / n), (k / n) * H, z + wz * (k / n))); }
    const curve = new THREE.CatmullRomCurve3(pts), segs = mobile ? 14 : 22, radial = mobile ? 8 : 12;
    const g = new THREE.TubeGeometry(curve, segs, R, radial, false);
    const pos = g.attributes.position, uv = g.attributes.uv, c = new V3();
    for (let i = 0; i <= segs; i++) { curve.getPointAt(i / segs, c); const t = i / segs, s = (1 - 0.78 * t) * (1 + 0.18 * Math.exp(-t * 40)); for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * s, c.y + (pos.getY(k) - c.y) * s, c.z + (pos.getZ(k) - c.z) * s); uv.setX(k, uv.getX(k) * H * 0.35); } }
    g.computeVertexNormals(); tubes.push(g);
    // the crown: main limbs from a third of the height up, reaching up and out
    const NPRI = mobile ? 5 : 7;
    for (let k = 0; k < NPRI; k++) {
      const h = 0.38 + (k / NPRI) * 0.52 + rnd() * 0.05, at = curve.getPointAt(h), a = (k / NPRI) * 6.283 + rnd() * 0.8, el = 0.75 + rnd() * 0.45;   // oblique, 43-69 degrees
      limb(tree, at, new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), (5 - h * 3) * (0.8 + rnd() * 0.35), R * (0.32 - h * 0.12), 0, false);
    }
    // the top of the tree: more limbs up there, and foliage all the way to the crown's tip
    for (let k = 0; k < (mobile ? 3 : 4); k++) {
      const h = 0.74 + rnd() * 0.24, at = curve.getPointAt(h), a = rnd() * 6.283, el = 0.6 + rnd() * 0.6;
      limb(tree, at, new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), 3.2 + rnd() * 2.4, R * 0.14, 0, false);
    }
    for (let k = 0; k < (mobile ? 14 : 22); k++) {
      const h = 0.5 + Math.pow(rnd(), 0.6) * 0.5, at = curve.getPointAt(Math.min(1, h)), a = rnd() * 6.283, r = 0.6 + rnd() * (2.6 - h * 1.4);
      spots.push({ p: at.add(new V3(Math.cos(a) * r, (rnd() - 0.3) * 1.2, Math.sin(a) * r)), tree });
    }
    // low limbs sweeping out over the path, where the photos hang
    for (let k = 0; k < lowLimbs; k++) {
      const h = (4 + rnd() * 3) / H, at = curve.getPointAt(h), a = towardPath + (rnd() - 0.5) * 1.0 + (k ? (rnd() - 0.5) * 2.4 : 0), el = 0.65 + rnd() * 0.3;
      limb(tree, at, new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), 2.6 + rnd() * 1.4, R * 0.2, 0, true);
    }
    return tree;
  }
  // the avenue: rows on both sides, a hero trunk close on the left, a ring round the clearing
  const plant = (x, z, H, R, low, toward) => tallTree(x, z, H, R, low, toward);
  plant(-3.6, 4.2, 30, 0.62, 2, 0.15);                                        // the big trunk near the camera, as in the photo
  const rowStep = mobile ? 5.2 : 3.9;
  let side = 1;
  for (let z = 7; z > -26; z -= rowStep * (0.8 + rnd() * 0.4)) {
    side = -side;
    const x = side * (PATH_W / 2 + 1.4 + rnd() * 3.2);
    if (Math.hypot(x + 3.4, z - 4.2) < 3) continue;
    plant(x, z, 22 + rnd() * 9, 0.42 + rnd() * 0.25, 2, side > 0 ? Math.PI : 0);
    if (!mobile || rnd() < 0.5) plant(-side * (PATH_W / 2 + 2 + rnd() * 4), z - rowStep * 0.5, 21 + rnd() * 9, 0.38 + rnd() * 0.25, 1, -side > 0 ? Math.PI : 0);
    if (!mobile) plant(side * (9 + rnd() * 8), z + rnd() * 2, 20 + rnd() * 8, 0.35 + rnd() * 0.2, 1, side > 0 ? Math.PI : 0);
  }
  for (let k = 0; k < (mobile ? 7 : 13); k++) {                                // round the clearing, leaving the path open
    const a = THREE.MathUtils.degToRad(115 + (k / (mobile ? 7 : 13)) * 310 + (rnd() - 0.5) * 10), r = CLEAR_R + 3 + rnd() * 4;
    plant(CLEAR.x + Math.cos(a) * r, CLEAR.z + Math.sin(a) * r, 22 + rnd() * 8, 0.4 + rnd() * 0.25, 1, a + Math.PI);
  }
  const trunks = new THREE.Mesh(merge(tubes), barkMat);
  trunks.castShadow = !mobile; trunks.receiveShadow = !mobile; scene.add(trunks);

  // the park far beyond, painted: thin trunks and golden crowns in the haze
  const farPark = (() => {
    const [cb, g] = cv(mobile ? 1024 : 2048, mobile ? 512 : 1024), W = cb.width, Hh = cb.height;
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, top = Hh * (0.1 + rnd() * 0.25), w = (3 + rnd() * 6) * W / 2048;
      g.strokeStyle = 'rgba(52,42,34,.85)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, Hh); g.lineTo(x + (rnd() - 0.5) * 10, top); g.stroke();
      for (let k = 0; k < 90; k++) { const rr = rnd() * 70 * W / 2048; g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.45})`; g.beginPath(); g.arc(x + (rnd() - 0.5) * 140 * W / 2048, top + (rnd() - 0.2) * 160 * W / 2048, 2 + rr * 0.15, 0, 7); g.fill(); }
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(260, 65), new THREE.MeshLambertMaterial({ map: tex(cb), transparent: true, alphaTest: 0.05, depthWrite: false, color: 0xd9a43c }));
    m.position.set(0, 32, -95); scene.add(m); return m;
  })();

  // ---------- falling: a pendulum glide down, rolling into each swing, some leaves tumbling end over end ----------
  // A pure function of the scene time, so it scrolls back.
  const gust = (s) => 0.55 * Math.sin(s * 0.41) + 0.3 * Math.sin(s * 1.13 + 1.3) + 0.15 * Math.sin(s * 2.7 + 0.4);
  const qa = new THREE.Quaternion(), eu = new THREE.Euler();
  function fall(f, sNow, p, q) {
    const tau = clamp(sNow - f.s0, 0, f.land);
    const ph = f.om * tau + f.phi;
    const bob = (0.3 / f.om) * (Math.sin(2 * ph) - Math.sin(2 * f.phi));            // faster at the bottom of each swing
    const d = clamp((tau + bob) / (f.land + (0.3 / f.om) * (Math.sin(2 * (f.om * f.land + f.phi)) - Math.sin(2 * f.phi))));
    const fade = 1 - d * d * d;
    p.set(
      f.a.x + (f.b.x - f.a.x) * smooth(0, 1, d) + f.amp * Math.sin(ph) * fade + 0.8 * (gust(f.s0 + tau) - gust(f.s0)) * fade,
      f.a.y + (f.b.y - f.a.y) * d,
      f.a.z + (f.b.z - f.a.z) * smooth(0, 1, d) + f.amp * 0.4 * Math.cos(ph * 0.7) * fade);
    eu.set(f.rx + (f.tumble ? f.tumble * tau : 0.5 * Math.sin(ph + 1.2)) * fade, f.ry + f.yaw * tau * fade, f.rz + 0.85 * Math.cos(ph) * fade);
    qa.setFromEuler(eu);
    q.slerpQuaternions(qa, f.qLand, smooth(0.82, 1, d));
    return d;
  }
  const faller = (a, b, s0, vt, opts = {}) => {
    const f = { a, b, s0, om: opts.om ?? 1.6 + rnd() * 1.4, phi: rnd() * 6.28, amp: opts.amp ?? 0.6 + rnd() * 0.9, rx: opts.rx ?? 0, ry: opts.ry ?? 0, rz: opts.rz ?? 0, yaw: (rnd() - 0.5) * 0.6, tumble: opts.tumble ?? 0, qLand: opts.qLand };
    f.land = Math.max(0.5, (a.y - b.y) / vt);
    return f;
  };
  const flatQ = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (rnd() - 0.5) * 0.25, 0, rnd() * 6.28));

  // ---------- leaves: crowns of foliage clumps, single leaves falling ----------
  const backlight = { value: 0.5 };
  const green = C('#a9b04a'), gold = C('#e2a62a'), red = C('#c4421c'), brown = C('#7a5232'), tmp = C('#fff');
  const leafColour = (ripe, out) => (ripe < 0.33 ? out.lerpColors(green, gold, ripe / 0.33) : ripe < 0.66 ? out.lerpColors(gold, red, (ripe - 0.33) / 0.33) : out.lerpColors(red, brown, (ripe - 0.66) / 0.34));

  const clumpMat = new THREE.MeshLambertMaterial({ map: clumpTex, alphaTest: 0.5, side: THREE.DoubleSide });
  clumpMat.onBeforeCompile = (sh) => { sh.uniforms.uBack = backlight; sh.fragmentShader = 'uniform float uBack;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uBack * 0.8;'); };
  const NCL = Math.min(spots.length * 3, mobile ? 3600 : 11000);
  const clumps = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), clumpMat, NCL); clumps.frustumCulled = false; scene.add(clumps);
  const clumpData = [];
  for (let i = 0; i < NCL; i++) {
    const sp = spots[Math.floor(rnd() * spots.length)];
    clumpData.push({ at: sp.p.clone().add(new V3((rnd() - 0.5) * 0.9, (rnd() - 0.3) * 0.8, (rnd() - 0.5) * 0.9)), size: 1.25 + rnd() * 1.0, drop: Math.pow(rnd(), 0.7) * 0.78 + 0.1, ripe: rnd() * 0.45, e: new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3), ph: rnd() * 6.3 });
  }

  const leafGeo = new THREE.PlaneGeometry(1, 1, 2, 4);
  { const p = leafGeo.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); p.setZ(k, 0.16 * x * x - 0.06 * y * y); } leafGeo.translate(0, 0.5, 0); leafGeo.computeVertexNormals(); }
  const NL = mobile ? 500 : 1800, NA = mobile ? 60 : 180;
  const leafMat = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide });
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uBack = backlight;
    sh.vertexShader = 'attribute float aShape;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vMapUv * vec2(1.0 / 3.0, 1.0) + vec2(aShape / 3.0, 0.0);');
    sh.fragmentShader = 'uniform float uBack;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uBack;');
  };
  const shapes = new Float32Array(NL + NA); for (let i = 0; i < NL + NA; i++) shapes[i] = rnd() < 0.55 ? 0 : rnd() < 0.6 ? 1 : 2;
  leafGeo.setAttribute('aShape', new THREE.InstancedBufferAttribute(shapes, 1));
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, NL + NA); leaves.frustumCulled = false; scene.add(leaves);
  const LS = 0.22;
  const leafData = [];
  for (let i = 0; i < NL; i++) {
    const at = spots[Math.floor(rnd() * spots.length)].p.clone();
    const lx = at.x + (rnd() - 0.5) * 6, lz = at.z + (rnd() - 0.5) * 6;
    leafData.push({ f: faller(at, new V3(lx, 0.03 + rnd() * 0.02, lz), (Math.pow(rnd(), 0.8) * 0.8 + 0.02) * SCENE, 1.1 + rnd() * 0.7, { rx: (rnd() - 0.5) * 1.2, ry: rnd() * 6.28, rz: rnd() * 6.28, tumble: rnd() < 0.3 ? 3 + rnd() * 4 : 0, qLand: flatQ() }), s: LS * (0.8 + rnd() * 0.5), ripe: rnd() * 0.5 });
  }
  // a few always in the air around the person, more of them as autumn deepens
  const air = [...Array(NA)].map(() => ({ x: 0, y: 0, z: 0, s: LS * (0.8 + rnd() * 0.4), ph: rnd() * 6.28, sp: 0.7 + rnd() * 0.6, spin: rnd() * 6.28, ripe: rnd() }));
  const resetAir = (a, top) => { a.z = 6 - rnd() * 34; a.x = (rnd() - 0.5) * (8 + (11 - a.z) * 0.9); a.y = top ? 14 + rnd() * 8 : rnd() * 20; };
  air.forEach(a => resetAir(a, false));

  // ---------- a person on the path, standing still, looking up at the trees ----------
  const person = new THREE.Group();
  const head = new THREE.Group();
  {
    const coat = new THREE.MeshLambertMaterial({ color: 0x2b2f38 }), trousers = new THREE.MeshLambertMaterial({ color: 0x1c1d22 }), skin = new THREE.MeshLambertMaterial({ color: 0xc89c7c }), scarf = new THREE.MeshLambertMaterial({ color: 0xa8461f }), hat = new THREE.MeshLambertMaterial({ color: 0x5b4a3a });
    const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = !mobile; person.add(m); return m; };
    add(new THREE.CapsuleGeometry(0.075, 0.62, 4, 8), trousers, -0.1, 0.42, 0); add(new THREE.CapsuleGeometry(0.075, 0.62, 4, 8), trousers, 0.1, 0.42, 0);
    add(new THREE.BoxGeometry(0.12, 0.07, 0.27), trousers, -0.1, 0.035, 0.04); add(new THREE.BoxGeometry(0.12, 0.07, 0.27), trousers, 0.1, 0.035, 0.04);
    add(new THREE.CylinderGeometry(0.21, 0.3, 0.95, 14), coat, 0, 1.08, 0);                 // a long coat
    add(new THREE.CapsuleGeometry(0.16, 0.26, 4, 10), coat, 0, 1.46, 0, 0, Math.PI / 2);    // shoulders
    add(new THREE.CapsuleGeometry(0.065, 0.58, 4, 8), coat, -0.25, 1.18, 0.03, 0, 0.12);     // arms down, hands in the pockets
    add(new THREE.CapsuleGeometry(0.065, 0.58, 4, 8), coat, 0.25, 1.18, 0.03, 0, -0.12);
    add(new THREE.TorusGeometry(0.1, 0.05, 8, 16), scarf, 0, 1.56, 0, Math.PI / 2);
    head.position.set(0, 1.6, 0); person.add(head);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), skin); h.position.y = 0.1; h.castShadow = !mobile; head.add(h);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hat); cap.position.y = 0.12; head.add(cap);
  }
  person.position.set(0.25, 0, -9); person.rotation.y = Math.PI + 0.12;   // back to us, facing the clearing
  scene.add(person);

  // ---------- the photos: on the low branches of many different trees ----------
  const loader = new THREE.TextureLoader();
  const N = buttons.length, last = N - 1;
  const PH = mobile ? 1.0 : 1.15;
  camera.updateMatrixWorld();
  const proj = (p) => p.clone().project(camera);
  const inView = (h) => { const a = proj(h.p), dist = h.p.distanceTo(EYE); return a.z < 1 && Math.abs(a.x) < 0.8 && a.y > -0.1 && a.y < 0.72 && dist > 10 && dist < 32 && h.p.y > 3 && h.p.y < 11.5; }; // not too close: no photo fills the screen
  let pool = hangs.filter(inView);
  if (pool.length < N) pool = hangs.filter(h => h.p.y < 12 && proj(h.p).z < 1 && h.p.distanceTo(EYE) > 9);
  // spread on screen and over different trees: farthest point first, a tree used once before any is used twice
  const chosen = [], used = new Map();
  while (chosen.length < N && chosen.length < pool.length) {
    let best = null, bestD = -Infinity;
    for (const h of pool) {
      if (chosen.includes(h)) continue;
      const a = proj(h.p);
      let d = chosen.length ? Math.min(...chosen.map(c => { const b = proj(c.p); return Math.hypot((a.x - b.x) * camera.aspect, a.y - b.y); })) : 1 - Math.abs(a.x);
      d -= (used.get(h.tree) || 0) * 10;
      if (d > bestD) { bestD = d; best = h; }
    }
    chosen.push(best); used.set(best.tree, (used.get(best.tree) || 0) + 1);
  }
  const order = chosen.map(c => [rnd(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]); // the falls happen all over the avenue
  const photos = buttons.map((b, i) => {
    const img = b.querySelector('img'), ratio = +img.getAttribute('width') / +img.getAttribute('height');
    const geo = new THREE.PlaneGeometry(ratio, 1, 14, 10); geo.translate(0, -0.5, 0);   // hangs from the middle of its top edge
    const flex = { value: 0 };
    const t = loader.load(img.currentSrc || img.src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mat = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { sh.uniforms.uBend = flex; sh.vertexShader = 'uniform float uBend;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += uBend * transformed.x * transformed.x - 0.03 * transformed.y * transformed.y;'); };
    const mesh = new THREE.Mesh(geo, mat); mesh.userData.i = i; mesh.castShadow = !mobile;
    mesh.scale.setScalar(i === last ? PH * 1.2 : PH);
    const hang = order[i % order.length];
    const tip = hang.p.clone();
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.3, 5), barkMat); stalk.position.copy(tip).y -= 0.14; scene.add(stalk);
    const at = tip.clone(); at.y -= 0.26;
    // turned to face the viewer: local +z towards the camera, upright
    const base = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(EYE.x - at.x, EYE.z - at.z), 0));
    // it lands under its tree, a little towards the path; the cyclist last, on the path in front of us
    const land = new V3(at.x * 0.6 + (rnd() - 0.5) * 1.2, 0.04 + i * 0.002, Math.min(at.z + 1.5 + rnd() * 2, 7.5));
    if (i === last) land.set(0.2, 0.06, 5.6);
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, (rnd() - 0.5) * 0.8));
    const qLandRel = base.clone().invert().multiply(flat);           // fall() works relative to the hanging pose
    const f = faller(at, land, (0.03 + (i / N) * 0.72) * SCENE, 1.6, { om: 1.4 + rnd() * 0.8, amp: 0.7 + rnd() * 0.8, rz: (rnd() - 0.5) * 0.2, qLand: qLandRel });
    scene.add(mesh);
    return { mesh, flex, f, at, base, stalk, phase: rnd() * 6.28 };
  });

  // light through the canopy: long soft shafts from the sun's side
  const shaftTex = (() => { const [c, g] = cv(64, 256); const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256); const g2 = g.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.3, 'rgba(0,0,0,0)'); g2.addColorStop(0.7, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = g2; g.fillRect(0, 0, 64, 256); return tex(c); })();
  const shafts = [...Array(mobile ? 3 : 6)].map((_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 + rnd() * 3, 34), new THREE.MeshBasicMaterial({ map: shaftTex, color: S.sun, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.position.set(-8 + i * 3.4 + rnd() * 2, 10, -6 - i * 4); m.rotation.z = -0.55; m.userData.ph = rnd() * 6; scene.add(m); return m;
  });

  // ---------- scroll, pointer ----------
  let progress = 0, shown = 0;
  const readScroll = () => { const r = stage.getBoundingClientRect(); progress = clamp(-r.top / (r.height - innerHeight)); };
  addEventListener('scroll', readScroll, { passive: true });
  function layout() {
    renderer.setSize(stage.clientWidth, innerHeight, false);
    camera.aspect = stage.clientWidth / innerHeight; camera.updateProjectionMatrix();
  }
  addEventListener('resize', layout);
  const ray = new THREE.Raycaster(), pick2 = new THREE.Vector2();
  const pick = (ev) => {
    const r = canvas.getBoundingClientRect();
    pick2.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pick2, camera);
    return ray.intersectObjects(photos.map(p => p.mesh))[0];
  };
  canvas.addEventListener('pointermove', (ev) => { canvas.style.cursor = pick(ev) ? 'pointer' : ''; });
  canvas.addEventListener('click', (ev) => { const h = pick(ev); if (h) buttons[h.object.userData.i].dispatchEvent(new Event('scene-open')); });

  // ---------- frame ----------
  const m4 = new THREE.Matrix4(), pv = new V3(), qv = new THREE.Quaternion(), sv = new V3(), e2 = new THREE.Euler(), qs = new THREE.Quaternion();
  let running = false, raf = 0, prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    const time = now / 1000;
    shown += (progress - shown) * 0.12; // a little inertia, so a fast scroll still reads as falling
    const p = shown, sNow = p * SCENE, wind = gust(time * 0.6) * 0.5 + gust(sNow) * 0.5;

    season(p);
    scene.fog.color.copy(S.haze); hemi.color.copy(S.top); ground.material.color.copy(S.ground);
    sun.color.copy(S.sun); sun.intensity = S.sunI; backlight.value = S.back;
    sky.material.uniforms.uGlow.value = 0.3 + S.back * 1.3;
    farPark.material.color.copy(leafColour(clamp(0.38 + p * 1.1), tmp)); farPark.material.opacity = 1 - smooth(0.7, 1, p) * 0.5;
    shafts.forEach(s => { s.material.color.copy(S.sun); s.material.opacity = (0.05 + 0.04 * Math.sin(time * 0.4 + s.userData.ph)) * S.back * 2.2; });
    const on = smooth(0.55, 0.8, p);                                          // the lamps come on as the light goes cold
    lampGlass.emissiveIntensity = 0.1 + on * 2.8;
    lamps.forEach(l => { l.glow.material.opacity = on * 0.8; if (l.light) l.light.intensity = on * 6; });
    head.rotation.set(0.55 + 0.06 * Math.sin(time * 0.35), 0.25 * Math.sin(time * 0.21), 0); // looking up, slowly taking it all in

    // crowns: swaying, turning colour, thinning
    clumpData.forEach((c, k) => {
      const sz = c.size * (1 - smooth(c.drop - 0.09, c.drop + 0.09, p));
      e2.copy(c.e); e2.z += 0.06 * Math.sin(time * 1.1 + c.ph) + 0.05 * wind;
      m4.compose(c.at, qv.setFromEuler(e2), sv.setScalar(Math.max(0.0001, sz)));
      clumps.setMatrixAt(k, m4); clumps.setColorAt(k, leafColour(clamp(c.ripe + p * 1.15), tmp));
    });
    clumps.instanceMatrix.needsUpdate = true; if (clumps.instanceColor) clumps.instanceColor.needsUpdate = true;

    // photos: swaying on their stalks, then falling
    photos.forEach((ph) => {
      const m = ph.mesh, f = ph.f;
      if (sNow <= f.s0) {
        m.position.copy(ph.at);
        e2.set(0.1 * Math.sin(time * 1.1 + ph.phase) + 0.05 * wind, 0.14 * Math.sin(time * 0.7 + ph.phase), 0.08 * Math.sin(time * 0.9 + ph.phase * 2) + 0.1 * wind);
        m.quaternion.copy(ph.base).multiply(qs.setFromEuler(e2));
        ph.flex.value = 0; ph.stalk.visible = true;
      } else {
        const d = fall(f, sNow, m.position, qs);
        m.quaternion.copy(ph.base).multiply(qs);
        ph.flex.value = 0.12 * Math.sin(f.om * (sNow - f.s0) * 2) * (1 - d);   // the paper flexes as it glides
        ph.stalk.visible = false;
      }
    });

    // single leaves
    leafData.forEach((l, k) => {
      if (sNow <= l.f.s0) { m4.makeScale(0, 0, 0); leaves.setMatrixAt(k, m4); return; }  // still part of a clump
      fall(l.f, sNow, pv, qv);
      m4.compose(pv, qv, sv.setScalar(l.s)); leaves.setMatrixAt(k, m4);
      leaves.setColorAt(k, leafColour(clamp(l.ripe + p * 1.2), tmp));
    });
    const keep = Math.round(NA * (0.35 + 0.65 * smooth(0.05, 0.6, p)) * (1 - smooth(0.85, 1, p) * 0.6));
    air.forEach((a, k) => {
      a.y -= a.sp * dt; a.ph += dt * 1.7; a.spin += dt * 1.3;
      if (a.y < 0) resetAir(a, true);
      e2.set(Math.sin(a.ph) * 1.1, a.spin, Math.cos(a.ph) * 0.9); qv.setFromEuler(e2);
      m4.compose(pv.set(a.x + Math.sin(a.ph) * 0.6 + wind * 0.8, a.y, a.z), qv, sv.setScalar(k < keep ? a.s : 0));
      leaves.setMatrixAt(NL + k, m4); leaves.setColorAt(NL + k, leafColour(clamp(a.ripe * 0.5 + p), tmp));
    });
    leaves.instanceMatrix.needsUpdate = true; if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;

    renderer.render(scene, camera);
    raf = running ? requestAnimationFrame(frame) : 0;
  }
  new IntersectionObserver(([en]) => {
    running = en.isIntersecting;
    if (running && !raf) { prev = performance.now(); raf = requestAnimationFrame(frame); }
  }).observe(stage);
  layout(); readScroll(); shown = progress;
  stage.classList.add('is-live');
}
