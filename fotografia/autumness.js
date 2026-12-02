// "Autumness": a horse chestnut in a Warsaw park, and the photos are its leaves. Scrolling, autumn passes:
// the light goes from gold to red to a cold grey, the real leaves turn and drop, and the photos come loose one at a
// time and fall the way leaves fall (a pendulum glide, a roll, sometimes a tumble), settling in a heap under the tree.
// Everything that falls is a function of the scroll, so it plays backwards too. The last leaf is the cyclist.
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
  renderer.toneMappingExposure = 1.05;
  if (!mobile) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);
  camera.position.set(0, 0.8, 11);
  const LOOK = new V3(0, -0.25, 0);                            // looking a little down: the heap stays in frame
  const VH = 2 * 11 * Math.tan(THREE.MathUtils.degToRad(22));   // visible height at z = 0
  let VW = VH * (stage.clientWidth / innerHeight);
  const GROUND = -3.25;
  const SCENE = 30;                                               // seconds of "scene time" across the whole scroll

  // ---------- the season, sampled by progress: gold, red, cold grey ----------
  const C = (h) => new THREE.Color(h);
  const SEASON = [
    { sky: C('#e9b46a'), top: C('#7d8fb0'), sun: C('#ffcf8a'), sunI: 2.6, haze: C('#c9a06a'), ground: C('#8a6a3c'), crown: C('#c9932f'), back: 0.55 },
    { sky: C('#e08a4e'), top: C('#6c6f8c'), sun: C('#ffad6b'), sunI: 2.1, haze: C('#b8754c'), ground: C('#7a4528'), crown: C('#b4472a'), back: 0.45 },
    { sky: C('#9aa0a8'), top: C('#4b5566'), sun: C('#d9e0ea'), sunI: 0.9, haze: C('#8d939b'), ground: C('#4f4538'), crown: C('#5a4c3c'), back: 0.12 },
  ];
  const S = { sky: C('#fff'), top: C('#fff'), sun: C('#fff'), haze: C('#fff'), ground: C('#fff'), crown: C('#fff'), sunI: 1, back: 0 };
  function season(p) {
    const a = p < 0.5 ? SEASON[0] : SEASON[1], b = p < 0.5 ? SEASON[1] : SEASON[2], t = smooth(0, 1, p < 0.5 ? p * 2 : (p - 0.5) * 2);
    for (const k of ['sky', 'top', 'sun', 'haze', 'ground', 'crown']) S[k].lerpColors(a[k], b[k], t);
    S.sunI = a.sunI + (b.sunI - a.sunI) * t; S.back = a.back + (b.back - a.back) * t;
  }
  season(0);

  // ---------- light: a low sun from behind the tree, a soft fill from the viewer's side ----------
  const hemi = new THREE.HemisphereLight(0xcfd6e6, 0x4a3420, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffcf8a, 2.6); sun.position.set(-7, 6.5, -5); sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xfff2e0, 0.9); fill.position.set(3, 2, 10); scene.add(fill);
  if (!mobile) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 10; sc.bottom = -10; sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.0008; sun.shadow.radius = 4;
  }
  scene.fog = new THREE.FogExp2(0xc9a06a, 0.022);

  // ---------- sky: a gradient with the sun's glow, far behind everything ----------
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(160, 80), new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { uTop: { value: S.top }, uHor: { value: S.sky }, uSun: { value: S.sun }, uSunPos: { value: new THREE.Vector2(0.22, 0.62) }, uGlow: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 uTop, uHor, uSun; uniform vec2 uSunPos; uniform float uGlow; varying vec2 vUv;
      void main(){ vec3 c = mix(uHor, uTop, smoothstep(.42, .85, vUv.y));
        float d = distance(vUv * vec2(2., 1.), uSunPos * vec2(2., 1.));
        c += uSun * (exp(-d * 9.) * 1.4 + exp(-d * 2.5) * .35) * uGlow;
        gl_FragColor = vec4(c, 1.); }`,
  }));
  sky.position.set(0, 6, -34); scene.add(sky);

  // ---------- canvas helpers ----------
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

  // bark: vertical furrows and plates
  const bark = (() => {
    const [c, g] = cv(256, 512);
    g.fillStyle = '#4a423a'; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 2600; i++) { const x = rnd() * 256, y = rnd() * 512, l = 8 + rnd() * 50; g.fillStyle = `rgba(${rnd() < 0.5 ? '20,17,14' : '120,110,96'},${0.08 + rnd() * 0.18})`; g.fillRect(x, y, 1 + rnd() * 3, l); }
    for (let i = 0; i < 40; i++) { let x = rnd() * 256; g.strokeStyle = 'rgba(12,10,8,.7)'; g.lineWidth = 1.5 + rnd() * 2.5; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < 512; y += 16) { x += (rnd() - 0.5) * 6; g.lineTo(x, y); } g.stroke(); }
    const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();

  // three leaves drawn with their veins: horse chestnut (palmate), maple, oak. White, so each leaf takes its own colour
  const atlas = (() => {
    const S2 = 128, [c, g] = cv(S2 * 3, S2);
    const veins = (x0, y0, x1, y1) => { g.strokeStyle = 'rgba(70,60,40,.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    const shade = (ox) => { const gr = g.createRadialGradient(ox + 64, 70, 4, ox + 64, 64, 70); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#cfc8b8'); return gr; };
    // horse chestnut: seven leaflets from one point
    g.fillStyle = shade(0);
    for (let i = -3; i <= 3; i++) {
      const a = -Math.PI / 2 + i * 0.42, L = 52 - Math.abs(i) * 7;
      g.save(); g.translate(64, 104); g.rotate(a + Math.PI / 2); g.beginPath(); g.ellipse(0, -L / 2 - 4, L * 0.22, L / 2, 0, 0, 7); g.fill(); g.restore();
    }
    for (let i = -3; i <= 3; i++) { const a = -Math.PI / 2 + i * 0.42, L = 52 - Math.abs(i) * 7; veins(64, 104, 64 + Math.cos(a) * (L + 2), 104 + Math.sin(a) * (L + 2)); }
    veins(64, 104, 64, 126);
    // maple: five lobes with teeth
    g.fillStyle = shade(128); g.beginPath();
    for (let k = 0; k <= 200; k++) { const th = (k / 200) * Math.PI * 2, r = 30 + 26 * Math.pow(Math.abs(Math.cos(2.5 * (th + Math.PI / 2))), 0.7) + (k % 8 < 4 ? 2.5 : 0); const x = 192 + Math.cos(th) * r, y = 62 - Math.sin(th) * r * 0.95; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.fill();
    for (let i = -2; i <= 2; i++) { const a = Math.PI / 2 + i * 1.256; veins(192, 70, 192 + Math.cos(a) * 52, 70 - Math.sin(a) * 52); }
    veins(192, 70, 192, 124);
    // oak: an oblong leaf with round lobes
    g.fillStyle = shade(256); g.beginPath();
    for (let k = 0; k <= 60; k++) { const t = k / 60, w = Math.sin(Math.PI * t) * 26 * (0.72 + 0.28 * Math.cos(t * Math.PI * 9)); const y = 118 - t * 108; k ? g.lineTo(320 + w, y) : g.moveTo(320 + w, y); }
    for (let k = 60; k >= 0; k--) { const t = k / 60, w = Math.sin(Math.PI * t) * 26 * (0.72 + 0.28 * Math.cos(t * Math.PI * 9 + 0.6)); g.lineTo(320 - w, 118 - t * 108); }
    g.fill(); veins(320, 124, 320, 12);
    for (let k = 1; k < 5; k++) { const y = 118 - k * 22; veins(320, y, 338, y - 14); veins(320, y, 302, y - 14); }
    return tex(c);
  })();

  // ground: leaf litter over dark soil
  const litter = (() => {
    const [c, g] = cv(512, 512);
    g.fillStyle = '#3a2c1f'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { const l = 190 + rnd() * 65; g.fillStyle = `rgba(${l},${l * (0.85 + rnd() * 0.1)},${l * 0.7},${0.35 + rnd() * 0.5})`; g.save(); g.translate(rnd() * 512, rnd() * 512); g.rotate(rnd() * 6.3); g.beginPath(); g.ellipse(0, 0, 3 + rnd() * 7, 2 + rnd() * 4, 0, 0, 7); g.fill(); g.restore(); }
    const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 10); return t;
  })();
  // the ground rolls gently away into the park; near the tree it is flat
  const hgt = (x, z) => { const a = clamp((-z - 5) / 22) * 1.3; return a * (0.55 * Math.sin(x * 0.16 + 1.3) * Math.cos(z * 0.11) + 0.35 * Math.sin(x * 0.07 - z * 0.05 + 2) + 0.25); };
  const groundGeo = new THREE.PlaneGeometry(90, 60, mobile ? 50 : 90, mobile ? 34 : 60); groundGeo.rotateX(-Math.PI / 2); groundGeo.translate(0, 0, -20);
  { const gp = groundGeo.attributes.position; for (let k = 0; k < gp.count; k++) gp.setY(k, GROUND + hgt(gp.getX(k), gp.getZ(k))); groundGeo.computeVertexNormals(); }
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: litter, color: S.ground }));
  ground.receiveShadow = true; scene.add(ground);

  const gravel = (() => { const [c, g] = cv(256, 256); g.fillStyle = '#6f685d'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 5000; i++) { const l = 70 + rnd() * 100; g.fillStyle = `rgba(${l},${l * 0.95},${l * 0.86},.6)`; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2); } for (let i = 0; i < 110; i++) { const l = 150 + rnd() * 80; g.fillStyle = `rgba(${l},${l * 0.6},${l * 0.25},.75)`; g.save(); g.translate(rnd() * 256, rnd() * 256); g.rotate(rnd() * 6.3); g.beginPath(); g.ellipse(0, 0, 3 + rnd() * 5, 2 + rnd() * 3, 0, 0, 7); g.fill(); g.restore(); } const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })(); // with leaves blown onto it
  // the avenue: a path from the bottom of the frame straight into the park, as in the photo of Łazienki
  const pathCurve = new THREE.CatmullRomCurve3([new V3(0.9, 0, 9), new V3(0.7, 0, 2), new V3(0.2, 0, -6), new V3(-0.6, 0, -15), new V3(-0.9, 0, -30)]);
  const pathW = (t) => 2.4 - 1.3 * t;
  const pathX = (z) => { let best = 0, bd = 1e9; for (let i = 0; i <= 60; i++) { const q = pathCurve.getPointAt(i / 60); const d = Math.abs(q.z - z); if (d < bd) { bd = d; best = q.x; } } return best; };
  {
    const n = 80, v = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = pathCurve.getPointAt(t), tg = pathCurve.getTangentAt(t), l = Math.hypot(tg.x, tg.z) || 1, nx = -tg.z / l, nz = tg.x / l, w = pathW(t);
      for (const sgn of [-1, 1]) { const x = p.x + nx * w * 0.5 * sgn, z = p.z + nz * w * 0.5 * sgn; v.push(x, GROUND + hgt(x, z) + 0.025, z); uv.push(sgn < 0 ? 0 : 1, t * 22); }
      if (i < n) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const path = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: gravel, color: 0x9c9384, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }));
    path.receiveShadow = true; scene.add(path);
  }
  // a point beside the path: t along it, side -1 left / 1 right, gap from the edge; and the way that faces the path
  const besidePath = (t, side, gap) => {
    const p = pathCurve.getPointAt(t), tg = pathCurve.getTangentAt(t), l = Math.hypot(tg.x, tg.z) || 1, nx = -tg.z / l, nz = tg.x / l, off = pathW(t) / 2 + gap;
    const x = p.x + nx * off * side, z = p.z + nz * off * side;
    return { x, z, y: GROUND + hgt(x, z), along: Math.atan2(tg.x, tg.z), face: new V3(-nx * side, 0, -nz * side) };
  };

  // benches along the avenue, parallel to it and facing it
  const wood = new THREE.MeshStandardMaterial({ color: 0x5e3f26, roughness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: 0x1d1f1e, roughness: 0.5, metalness: 0.6 });
  function bench(t, side) {
    const g = new THREE.Group(), box = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = !mobile; g.add(o); };
    for (const x of [-0.72, 0.72]) { box(0.05, 0.42, 0.05, iron, x, 0.21, 0.18); box(0.05, 0.42, 0.05, iron, x, 0.21, -0.18); box(0.05, 0.05, 0.46, iron, x, 0.42, 0); box(0.05, 0.5, 0.05, iron, x, 0.68, -0.22, -0.2); }
    for (let k = 0; k < 4; k++) box(1.6, 0.035, 0.09, wood, 0, 0.45, -0.17 + k * 0.115);
    for (let k = 0; k < 3; k++) box(1.6, 0.09, 0.035, wood, 0, 0.6 + k * 0.13, -0.24 - k * 0.026, -0.2);
    const b = besidePath(t, side, 0.45);
    g.position.set(b.x, b.y, b.z);
    g.rotation.y = Math.atan2(b.face.x, b.face.z);   // the seat (local +z) looks at the path, so the bench runs along it
    scene.add(g);
  }
  [[0.36, 1], [0.44, -1], [0.56, 1], [0.68, -1], ...(mobile ? [] : [[0.47, 1], [0.78, 1]])].forEach(([t, sd]) => bench(t, sd));

  // park lamps along the avenue; they come on when the light turns cold
  const lampGlass = new THREE.MeshStandardMaterial({ color: 0x2a2418, emissive: 0xffb066, emissiveIntensity: 0.1 });
  const glowTex = (() => { const [c, g] = cv(64, 64); const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,200,130,1)'); gr.addColorStop(1, 'rgba(255,200,130,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c); })();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1e2823, roughness: 0.6, metalness: 0.5 });
  const lamps = [];
  function lamp(t, side, gap, withLight) {
    const b = besidePath(t, side, gap), L = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 2.9, 10), metal); pole.position.y = 1.45; pole.castShadow = !mobile;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.3, 10), metal); foot.position.y = 0.15;
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.34, 6), lampGlass); glass.position.y = 3.07;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.18, 6), metal); cap.position.y = 3.33;
    L.add(pole, foot, glass, cap); L.position.set(b.x, b.y, b.z); scene.add(L);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
    glow.position.set(b.x, b.y + 3.07, b.z); glow.scale.setScalar(1.4); scene.add(glow);
    let light = null;
    if (withLight) { light = new THREE.PointLight(0xffb066, 0, 8, 1.5); light.position.copy(glow.position); scene.add(light); }
    lamps.push({ glow, light });
  }
  lamp(mobile ? 0.27 : 0.3, 1, mobile ? 0.25 : 1.2, true);   // in the foreground on the right, in plain sight
  lamp(0.5, -1, 0.3, !mobile);
  lamp(0.7, 1, 0.3, false);

  // the far park, painted: trees with fine twigs, crowns of small leaves that thin with the season
  function paintedTrees(nTrees, w, h, k) {
    const W2 = mobile ? 1024 : 2048, H2 = W2 / 2, [cb, gb] = cv(W2, H2), [cc, gc] = cv(W2, H2), u = W2 / 2048;
    gb.lineCap = 'round';
    const branch = (x0, y0, a, L, wd, d) => {
      const bend = (rnd() - 0.5) * 0.5, x1 = x0 + Math.cos(a) * L, y1 = y0 - Math.sin(a) * L;
      gb.strokeStyle = `rgba(40,34,30,${0.75 + rnd() * 0.2})`; gb.lineWidth = Math.max(0.6, wd);
      gb.beginPath(); gb.moveTo(x0, y0); gb.quadraticCurveTo((x0 + x1) / 2 + Math.cos(a + 1.57) * L * bend * 0.3, (y0 + y1) / 2 - Math.sin(a + 1.57) * L * bend * 0.3, x1, y1); gb.stroke();
      if (d >= 4) for (let k2 = 0; k2 < 26; k2++) { gc.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.5})`; gc.beginPath(); gc.arc(x1 + (rnd() - 0.5) * 34 * u, y1 + (rnd() - 0.5) * 30 * u, (1.2 + rnd() * 2.6) * u, 0, 7); gc.fill(); }
      if (d < 6) { const kids = d < 2 ? 3 : 2; for (let j = 0; j < kids; j++) branch(x1, y1, a + (j - (kids - 1) / 2) * (0.45 + rnd() * 0.35), L * (0.7 + rnd() * 0.12), wd * 0.66, d + 1); }
    };
    for (let i = 0; i < nTrees; i++) {
      const x = (i + 0.2 + rnd() * 0.6) / nTrees * W2, t = H2 * (0.42 + rnd() * 0.18), wd = (9 + rnd() * 7) * u * k;
      gb.strokeStyle = 'rgba(38,32,28,.9)'; gb.lineWidth = wd; gb.beginPath(); gb.moveTo(x, H2); gb.quadraticCurveTo(x + (rnd() - 0.5) * 20 * u, (H2 + t) / 2, x + (rnd() - 0.5) * 16 * u, t); gb.stroke();
      branch(x, t, Math.PI / 2 + (rnd() - 0.5) * 0.25, (55 + rnd() * 30) * u * k, wd * 0.7, 0);
    }
    const [cb2, gb2] = cv(W2, H2); gb2.filter = 'blur(1px)'; gb2.drawImage(cc, 0, 0); // a little softness: they are far away
    const bare = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex(cb), transparent: true, alphaTest: 0.04, depthWrite: false }));
    const crowns = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex(cb2), transparent: true, depthWrite: false, color: S.crown }));
    return { bare, crowns };
  }
  const far = paintedTrees(mobile ? 8 : 16, 84, 26, 1), far2 = paintedTrees(mobile ? 10 : 20, 110, 30, 0.8);
  far.bare.position.set(0, GROUND + 13 - 1.6, -24); far.crowns.position.copy(far.bare.position).z += 0.02;
  far2.bare.position.set(6, GROUND + 15 - 1.2, -31); far2.crowns.position.copy(far2.bare.position).z += 0.02;
  scene.add(far2.bare, far2.crowns, far.bare, far.crowns);

  // veils of mist between the rows, drifting
  const mistTex = (() => { const [c, g] = cv(512, 128); for (let i = 0; i < 70; i++) { const x = rnd() * 512, y = 40 + rnd() * 50, r = 20 + rnd() * 50, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 128); } const t = tex(c); t.wrapS = THREE.RepeatWrapping; return t; })();
  const mists = [-7, -13, -20].map((z, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 5 + i * 1.5), new THREE.MeshBasicMaterial({ map: mistTex, color: S.haze, transparent: true, depthWrite: false, opacity: 0.5 })); m.position.set(0, GROUND + 1.2 + i * 0.8, z); scene.add(m); return m; });
  // clouds
  const clouds = (() => { const [c, g] = cv(1024, 256); for (let i = 0; i < 90; i++) { const x = rnd() * 1024, y = 60 + rnd() * 120, r = 30 + rnd() * 70, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 256); } return new THREE.Mesh(new THREE.PlaneGeometry(150, 30), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, fog: false, opacity: 0.7 })); })();
  clouds.position.set(0, 16, -33); scene.add(clouds);

  // light through the branches: long soft shafts from the sun's side
  const shaftTex = (() => { const [c, g] = cv(64, 256); const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256); const g2 = g.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.25, 'rgba(0,0,0,0)'); g2.addColorStop(0.75, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = g2; g.fillRect(0, 0, 64, 256); return tex(c); })();
  const shafts = [...Array(mobile ? 2 : 5)].map((_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + rnd() * 1.4, 16), new THREE.MeshBasicMaterial({ map: shaftTex, color: S.sun, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.position.set(-4 + i * 2.4 + rnd(), 2, -3 + rnd() * 2); m.rotation.z = -0.62; m.userData.ph = rnd() * 6; scene.add(m); return m;
  });

  // ---------- trees: a trunk, branches dividing again and again, merged into one mesh ----------
  const SC = mobile ? 0.62 : 1;
  function grow(T, p, dir, len, rad, lvl) {
    const pts = [p.clone()], d = dir.clone(), n = 4;
    for (let k = 1; k <= n; k++) { d.add(new V3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.25 - (lvl >= 2 ? 0.06 : 0), (rnd() - 0.5) * 0.3)).normalize(); pts.push(pts[k - 1].clone().addScaledVector(d, len / n)); }
    const curve = new THREE.CatmullRomCurve3(pts), segs = lvl === 0 ? T.seg0 : T.seg;
    const g = new THREE.TubeGeometry(curve, segs, rad, T.radial, false);
    const pos = g.attributes.position, uv = g.attributes.uv, c = new V3();
    for (let i = 0; i <= segs; i++) { curve.getPointAt(i / segs, c); const s = 1 - 0.42 * (i / segs); for (let j = 0; j <= T.radial; j++) { const k = i * (T.radial + 1) + j; pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * s, c.y + (pos.getY(k) - c.y) * s, c.z + (pos.getZ(k) - c.z) * s); uv.setX(k, uv.getX(k) * len * 1.2); } }
    g.computeVertexNormals(); T.parts.push(g);
    if (lvl >= T.maxL - 2 && lvl > 0) for (let k = 0; k < (lvl === T.maxL ? 10 : 5); k++) T.spots.push(curve.getPointAt(0.3 + rnd() * 0.7).clone());
    if (lvl === T.maxL) { T.tips.push(pts[n].clone()); return; }
    const kids = lvl === 0 ? T.angles.length : lvl === T.maxL - 1 ? 2 : 3;
    for (let k = 0; k < kids; k++) {
      let nd;
      if (lvl === 0) { const a = THREE.MathUtils.degToRad(T.angles[k] + (rnd() - 0.5) * 12); nd = new V3(Math.cos(a), Math.sin(a) * 0.9 + 0.2, (rnd() - 0.5) * 0.6).normalize(); }
      else { nd = d.clone().applyAxisAngle(new V3(0, 0, 1), (k - (kids - 1) / 2) * (0.6 + rnd() * 0.3)).applyAxisAngle(new V3(0, 1, 0), (rnd() - 0.5) * 1.2); nd.y += 0.15; nd.normalize(); }
      const at = lvl === 0 ? curve.getPointAt((T.from0 ?? 0.82) + rnd() * (1 - (T.from0 ?? 0.82))) : curve.getPointAt(0.45 + rnd() * 0.5);
      grow(T, at, nd, len * (lvl === 0 ? (T.k0 ?? 0.8) : 0.64), rad * (lvl === 0 ? 0.55 : 0.6), lvl + 1);
    }
  }
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2.2, roughness: 0.95, color: 0xffffff });
  const trunkX = -VW * (mobile ? 0.12 : 0.24);
  const main = { parts: [], tips: [], spots: [], maxL: mobile ? 3 : 4, radial: mobile ? 6 : 9, seg0: 18, seg: 8, angles: [10, 38, 78, 128] };
  grow(main, new V3(trunkX, GROUND - 0.3, -1.4), new V3(0.08, 1, 0), 3.4 * SC + 0.4, 0.34 * SC + 0.06, 0);
  // roots flare into the ground
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + rnd(); const g = new THREE.ConeGeometry(0.22 * SC, 0.7, 6); g.rotateZ(Math.PI / 2 - 0.4); g.rotateY(a); g.translate(trunkX + Math.cos(a) * 0.25, GROUND + 0.05, -1.4 + Math.sin(a) * 0.25); main.parts.push(g); }
  const { tips, spots } = main;
  const tree = new THREE.Mesh(merge(main.parts.map(g => (g.index ? g.toNonIndexed() : g))), barkMat);
  tree.castShadow = true; tree.receiveShadow = true; scene.add(tree);

  // the park around it: tall straight trunks along both sides of the avenue, crowns high up, as in the photo
  const park = { parts: [], tips: [], spots: [], maxL: 3, radial: 5, seg0: 10, seg: 5, angles: [48, 72, 96, 120, 140], k0: 0.42, from0: 0.62 };
  const parkSpots = [];
  const NB = mobile ? 12 : 26;
  for (let i = 0; i < NB; i++) {
    const t = 0.32 + (i / NB) * 0.6 + rnd() * 0.03, side = i % 2 ? 1 : -1, gap = 0.8 + rnd() * 2.4 + (i % 4 > 1 ? 2.5 : 0);
    const b = besidePath(t, side, gap);
    if (Math.abs(b.x - trunkX) < 1.6 && b.z > -6) continue;              // keep clear of the main tree
    const sc = 0.9 + rnd() * 0.45, before = park.spots.length;
    grow(park, new V3(b.x, b.y - 0.3, b.z), new V3((rnd() - 0.5) * 0.08, 1, (rnd() - 0.5) * 0.08), (6.2 + rnd() * 2.2) * sc, (0.26 + rnd() * 0.1) * sc, 0);
    parkSpots.push(...park.spots.slice(before));
  }
  const parkTrees = new THREE.Mesh(merge(park.parts.map(g => (g.index ? g.toNonIndexed() : g))), barkMat);
  parkTrees.receiveShadow = true; scene.add(parkTrees);

  // ---------- falling: a pendulum glide down, rolling into each swing, some leaves tumbling end over end ----------
  // f(tau) for one faller: returns position into p, quaternion into q. Pure function of the scene time, so it scrolls back.
  const gust = (s) => 0.55 * Math.sin(s * 0.41) + 0.3 * Math.sin(s * 1.13 + 1.3) + 0.15 * Math.sin(s * 2.7 + 0.4);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler();
  function fall(f, sNow, p, q) {
    const tau = clamp(sNow - f.s0, 0, f.land);
    const ph = f.om * tau + f.phi;
    const bob = (0.3 / f.om) * (Math.sin(2 * ph) - Math.sin(2 * f.phi));           // faster at the bottom of each swing
    const d = clamp((tau + bob) / (f.land + (0.3 / f.om) * (Math.sin(2 * (f.om * f.land + f.phi)) - Math.sin(2 * f.phi))));
    const fade = 1 - d * d * d;
    p.set(
      f.a.x + (f.b.x - f.a.x) * smooth(0, 1, d) + f.amp * Math.sin(ph) * fade + 0.35 * (gust(f.s0 + tau) - gust(f.s0)) * fade,
      f.a.y + (f.b.y - f.a.y) * d,
      f.a.z + (f.b.z - f.a.z) * smooth(0, 1, d) + f.amp * 0.35 * Math.cos(ph * 0.7) * fade);
    eu.set(f.rx + (f.tumble ? f.tumble * tau : 0.5 * Math.sin(ph + 1.2)) * fade, f.ry + f.yaw * tau * fade, f.rz + 0.85 * Math.cos(ph) * fade);
    qa.setFromEuler(eu);
    q.slerpQuaternions(qa, f.qLand, smooth(0.82, 1, d));
    return d;
  }
  const faller = (a, b, s0, vt, opts = {}) => {
    const f = { a, b, s0, om: opts.om ?? 1.6 + rnd() * 1.4, phi: rnd() * 6.28, amp: opts.amp ?? 0.35 + rnd() * 0.5, rx: opts.rx ?? 0, ry: opts.ry ?? 0, rz: opts.rz ?? 0, yaw: (rnd() - 0.5) * 0.6, tumble: opts.tumble ?? 0, qLand: opts.qLand };
    f.land = Math.max(0.5, (a.y - b.y) / vt);
    return f;
  };

  // ---------- the real leaves: on the twigs, then falling, then on the ground ----------
  const leafGeo = new THREE.PlaneGeometry(1, 1, 2, 4);
  { const p = leafGeo.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); p.setZ(k, 0.16 * x * x - 0.06 * y * y); } leafGeo.translate(0, 0.5, 0); leafGeo.computeVertexNormals(); }
  const NL = mobile ? 220 : 700, NA = mobile ? 14 : 36;
  const leafMat = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide });
  const backlight = { value: 0.5 };
  leafMat.onBeforeCompile = (sh) => { // three shapes in one atlas; light shining through a leaf seen against the sun
    sh.uniforms.uBack = backlight;
    sh.vertexShader = 'attribute float aShape;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vMapUv * vec2(1.0 / 3.0, 1.0) + vec2(aShape / 3.0, 0.0);');
    sh.fragmentShader = 'uniform float uBack;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uBack;');
  };
  const leavesMesh = new THREE.InstancedMesh(leafGeo, leafMat, NL + NA);
  leavesMesh.frustumCulled = false; // no cast shadow: the depth pass would ignore the leaf outline and throw squares
  const shapes = new Float32Array(NL + NA); for (let i = 0; i < NL + NA; i++) shapes[i] = rnd() < 0.62 ? 0 : rnd() < 0.6 ? 1 : 2; // mostly chestnut
  leafGeo.setAttribute('aShape', new THREE.InstancedBufferAttribute(shapes, 1));
  scene.add(leavesMesh);
  const LS = mobile ? 0.24 : 0.38;
  const green = C('#a9b04a'), gold = C('#e0a52c'), red = C('#c2401c'), brown = C('#7a5232'), tmp = C('#fff');
  const leafColour = (ripe, out) => (ripe < 0.33 ? out.lerpColors(green, gold, ripe / 0.33) : ripe < 0.66 ? out.lerpColors(gold, red, (ripe - 0.33) / 0.33) : out.lerpColors(red, brown, (ripe - 0.66) / 0.34));
  const leafData = [];
  for (let i = 0; i < NL; i++) {
    const at = spots[Math.floor(rnd() * spots.length)].clone().add(new V3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.3));
    const landAt = new V3(trunkX + 0.5 + (rnd() - 0.4) * VW * 0.9, GROUND + 0.012 + rnd() * 0.01, -3 + rnd() * 6.5);
    const qLand = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (rnd() - 0.5) * 0.3, 0, rnd() * 6.28));
    const drop = Math.pow(rnd(), 0.8) * 0.86 + 0.02;                     // most go before the end
    leafData.push({ f: faller(at, landAt, drop * SCENE, 0.75 + rnd() * 0.5, { rx: (rnd() - 0.5) * 1.2, ry: rnd() * 6.28, rz: rnd() * 6.28, tumble: rnd() < 0.3 ? 3 + rnd() * 4 : 0, qLand }), s: LS * (0.7 + rnd() * 0.6), ripe: rnd() * 0.5, home: at, rest: new THREE.Euler((rnd() - 0.5) * 1.4, rnd() * 6.28, rnd() * 6.28) });
  }
  const air = [...Array(NA)].map(() => ({ x: 0, y: 0, z: 0, s: LS * (0.7 + rnd() * 0.5), ph: rnd() * 6.28, sp: 0.5 + rnd() * 0.5, spin: rnd() * 6.28, ripe: rnd() }));
  const resetAir = (a, top) => { a.x = (rnd() - 0.5) * VW * 1.1; a.y = top ? VH * 0.55 + rnd() * 2 : (rnd() - 0.5) * VH; a.z = -4 + rnd() * 6; };
  air.forEach(a => resetAir(a, false));

  // the park trees' crowns: the same leaves, larger (they are further), turning and dropping with the season
  const NP = mobile ? 300 : 900;
  const parkLeafGeo = leafGeo.clone();
  const pShapes = new Float32Array(NP); for (let i = 0; i < NP; i++) pShapes[i] = rnd() < 0.5 ? 0 : rnd() < 0.5 ? 1 : 2;
  parkLeafGeo.setAttribute('aShape', new THREE.InstancedBufferAttribute(pShapes, 1));
  const parkLeaves = new THREE.InstancedMesh(parkLeafGeo, leafMat, NP); parkLeaves.frustumCulled = false; scene.add(parkLeaves);
  const parkData = [];
  for (let i = 0; i < NP && parkSpots.length; i++) {
    const at = parkSpots[Math.floor(rnd() * parkSpots.length)].clone().add(new V3((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.5));
    const lx = at.x + (rnd() - 0.5) * 3, lz = at.z + (rnd() - 0.5) * 3;
    const landAt = new V3(lx, GROUND + hgt(lx, lz) + 0.02, lz);
    const qLand = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (rnd() - 0.5) * 0.3, 0, rnd() * 6.28));
    parkData.push({ f: faller(at, landAt, (Math.pow(rnd(), 0.8) * 0.86 + 0.02) * SCENE, 0.7 + rnd() * 0.5, { rx: (rnd() - 0.5) * 1.2, ry: rnd() * 6.28, rz: rnd() * 6.28, tumble: rnd() < 0.3 ? 3 + rnd() * 3 : 0, qLand }), s: LS * (1.1 + rnd() * 0.7), ripe: rnd() * 0.6, home: at, rest: new THREE.Euler((rnd() - 0.5) * 1.4, rnd() * 6.28, rnd() * 6.28) });
  }

  // ---------- full crowns: clusters of leaves on one card each, so the canopy can be dense ----------
  const clusterTex = (() => {
    const [c, g] = cv(256, 256);
    for (let i = 0; i < 90; i++) {
      const x = 128 + (rnd() - 0.5) * 200 * Math.sqrt(rnd()), y = 128 + (rnd() - 0.5) * 200 * Math.sqrt(rnd()), r = 9 + rnd() * 9, a = rnd() * 6.3, l = 200 + rnd() * 55;
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.8, -r * 0.5, r * 0.7, r * 0.6, 0, r); g.bezierCurveTo(-r * 0.7, r * 0.6, -r * 0.8, -r * 0.5, 0, -r); g.fill();
      g.strokeStyle = 'rgba(90,80,60,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); g.restore();
    }
    return tex(c);
  })();
  const clusterMat = new THREE.MeshLambertMaterial({ map: clusterTex, alphaTest: 0.5, side: THREE.DoubleSide });
  clusterMat.onBeforeCompile = (sh) => { sh.uniforms.uBack = backlight; sh.fragmentShader = 'uniform float uBack;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uBack * 0.8;'); };
  const NCP = mobile ? 460 : 1700, NCM = mobile ? 70 : 220;
  const clusters = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), clusterMat, NCP + NCM);
  clusters.frustumCulled = false; scene.add(clusters);
  const clusterData = [];
  const addCluster = (at, size) => clusterData.push({ at, size, drop: Math.pow(rnd(), 0.7) * 0.78 + 0.1, ripe: rnd() * 0.5, e: new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3), ph: rnd() * 6.3 });
  for (let i = 0; i < NCP && parkSpots.length; i++) addCluster(parkSpots[Math.floor(rnd() * parkSpots.length)].clone().add(new V3((rnd() - 0.5) * 0.9, (rnd() - 0.3) * 0.7, (rnd() - 0.5) * 0.9)), (1.0 + rnd() * 0.8) * (mobile ? 0.9 : 1));
  for (let i = 0; i < NCM; i++) addCluster(spots[Math.floor(rnd() * spots.length)].clone().add(new V3((rnd() - 0.5) * 0.5, (rnd() - 0.3) * 0.4, -0.35 - rnd() * 0.5)), (0.7 + rnd() * 0.5) * SC); // behind the photos

  // ---------- the photos: hung from the tips of the branches by a stalk ----------
  const loader = new THREE.TextureLoader();
  const N = buttons.length, last = N - 1;
  const PH = mobile ? 0.62 : 1.0;
  // pick a tip for each photo: spread over the crown, inside the frame
  const inView = tips.filter(t => Math.abs(t.x) < VW * 0.46 - 0.4 && t.y < VH * 0.5 - 0.9 && t.y > -0.4);
  // spread them over the whole crown: each next photo takes the tip farthest from those already taken
  const pool = (inView.length >= N ? inView : tips).slice();
  const chosen = [pool.reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a))];
  while (chosen.length < N) {
    let best = null, bestD = -1;
    for (const t of pool) { if (chosen.includes(t)) continue; const d = Math.min(...chosen.map(c => Math.hypot(c.x - t.x, (c.y - t.y) * 1.4))); if (d > bestD) { bestD = d; best = t; } }
    chosen.push(best || pool[chosen.length % pool.length]);
  }
  // shuffle which photo hangs where, keeping the order of their fall
  const hangOrder = chosen.map((t, i) => [rnd(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const shadowTex = (() => { const [c, g] = cv(64, 64); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, false); })();
  const photos = buttons.map((b, i) => {
    const img = b.querySelector('img'), ratio = +img.getAttribute('width') / +img.getAttribute('height');
    const geo = new THREE.PlaneGeometry(ratio, 1, 14, 10); geo.translate(0, -0.5, 0); // hangs from the middle of its top edge
    const bend = { value: 0 };
    const t = loader.load(img.currentSrc || img.src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mat = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { sh.uniforms.uBend = bend; sh.vertexShader = 'uniform float uBend;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += uBend * transformed.x * transformed.x - 0.03 * transformed.y * transformed.y;'); };
    const mesh = new THREE.Mesh(geo, mat); mesh.userData.i = i; mesh.castShadow = !mobile;
    const size = i === last ? PH * 1.25 : PH; mesh.scale.setScalar(size);
    const tip = hangOrder[i].clone();
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.22, 5), tree.material); stalk.position.copy(tip).y -= 0.08; scene.add(stalk);
    const hangAt = tip.clone(); hangAt.y -= 0.18; hangAt.z += 0.25; // in front of the twig, facing the viewer
    // the heap under the tree: later photos higher and nearer, the cyclist on top
    const k = i / N, spread = VW * (mobile ? 0.3 : 0.26) * (1 - k * 0.5);
    const landAt = new V3(trunkX * 0.2 + 0.6 + (rnd() - 0.5) * 2 * spread, GROUND + 0.25 + k * 0.5 * PH, -0.5 + k * 0.9 + rnd() * 0.3);
    if (i === last) landAt.set(trunkX * 0.2 + 0.6, GROUND + 0.35 + 0.55 * PH, 0.7);
    const qLand = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95 + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.7));
    if (i === last) qLand.setFromEuler(new THREE.Euler(-0.8, 0, 0.05));
    const start = (0.03 + (i / N) * 0.72) * SCENE;
    const f = faller(hangAt, landAt, start, 1.35, { om: 1.5 + rnd() * 0.8, amp: 0.5 + rnd() * 0.5, rz: (rnd() - 0.5) * 0.2, qLand });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.6 * size * ratio, 1.1 * size), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
    blob.rotation.x = -Math.PI / 2; blob.position.set(landAt.x, GROUND + 0.02 + k * 0.01, landAt.z + 0.3); if (mobile) scene.add(blob);
    scene.add(mesh);
    return { mesh, bend, f, hangAt, stalk, blob, phase: rnd() * 6.28 };
  });

  // ---------- scroll, pointer ----------
  let progress = 0, shown = 0;
  const readScroll = () => { const r = stage.getBoundingClientRect(); progress = clamp(-r.top / (r.height - innerHeight)); };
  addEventListener('scroll', readScroll, { passive: true });
  function layout() {
    const w = stage.clientWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); camera.lookAt(LOOK);
    VW = VH * camera.aspect;
    sky.scale.x = Math.max(1, camera.aspect / 1.6);
  }
  addEventListener('resize', layout);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pick = (ev) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(photos.map(p => p.mesh))[0];
  };
  canvas.addEventListener('pointermove', (ev) => { canvas.style.cursor = pick(ev) ? 'pointer' : ''; });
  canvas.addEventListener('click', (ev) => { const h = pick(ev); if (h) buttons[h.object.userData.i].dispatchEvent(new Event('scene-open')); });

  // ---------- frame ----------
  const m4 = new THREE.Matrix4(), pv = new V3(), qv = new THREE.Quaternion(), sv = new V3(), e2 = new THREE.Euler();
  let running = false, raf = 0, prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    const time = now / 1000;
    shown += (progress - shown) * 0.12; // a little inertia, so a fast scroll still reads as falling
    const p = shown, sNow = p * SCENE, wind = gust(time * 0.6) * 0.5 + gust(sNow) * 0.5;

    season(p);
    scene.fog.color.copy(S.haze); hemi.color.copy(S.top); ground.material.color.copy(S.ground);
    sun.color.copy(S.sun); sun.intensity = S.sunI; backlight.value = S.back;
    sky.material.uniforms.uGlow.value = 0.4 + S.back * 1.2;
    for (const L of [far, far2]) { L.crowns.material.color.copy(S.crown); L.crowns.material.opacity = 1 - smooth(0.55, 0.95, p); }
    const on = smooth(0.55, 0.8, p);                                       // the lamps come on as the light goes cold
    lampGlass.emissiveIntensity = 0.1 + on * 2.6;
    lamps.forEach(l => { l.glow.material.opacity = on * 0.75; if (l.light) l.light.intensity = on * 5; });
    clusterData.forEach((c, k) => {
      const sz = c.size * (1 - smooth(c.drop - 0.09, c.drop + 0.09, p));    // the crown thins as its leaves let go
      e2.copy(c.e); e2.z += 0.08 * Math.sin(time * 1.3 + c.ph) + 0.06 * wind;
      m4.compose(pv.copy(c.at), qv.setFromEuler(e2), sv.setScalar(Math.max(0.0001, sz)));
      clusters.setMatrixAt(k, m4); clusters.setColorAt(k, leafColour(clamp(c.ripe + p * 1.15), tmp));
    });
    clusters.instanceMatrix.needsUpdate = true; if (clusters.instanceColor) clusters.instanceColor.needsUpdate = true;
    mists.forEach((m, i) => { m.material.color.copy(S.haze); m.material.opacity = 0.32 + p * 0.4; m.material.map.offset.x = (time * 0.004 * (i + 1)) % 1; });
    clouds.material.color.copy(S.sky).lerp(tmp.set(0xffffff), 0.45);
    shafts.forEach(s => { s.material.color.copy(S.sun); s.material.opacity = (0.05 + 0.05 * Math.sin(time * 0.4 + s.userData.ph)) * S.back * 2.2; });

    // photos: swaying on their stalks, then falling
    photos.forEach((ph, i) => {
      const m = ph.mesh, f = ph.f;
      if (sNow <= f.s0) {
        m.position.copy(ph.hangAt);
        m.rotation.set(0.12 * Math.sin(time * 1.1 + ph.phase) + 0.05 * wind, 0.15 * Math.sin(time * 0.7 + ph.phase), 0.1 * Math.sin(time * 0.9 + ph.phase * 2) + 0.12 * wind);
        ph.bend.value = 0; ph.stalk.visible = true; ph.blob.material.opacity = 0;
      } else {
        const d = fall(f, sNow, m.position, m.quaternion);
        ph.bend.value = 0.12 * Math.sin(f.om * (sNow - f.s0) * 2) * (1 - d);   // the paper flexes as it glides
        ph.stalk.visible = false;
        ph.blob.material.opacity = smooth(0.7, 1, d) * 0.8;
      }
    });

    // real leaves
    leafData.forEach((l, k) => {
      const ripe = clamp(l.ripe + p * 1.25);
      if (sNow <= l.f.s0) {
        e2.copy(l.rest); e2.z += 0.25 * Math.sin(time * 2 + k) + 0.2 * wind; qv.setFromEuler(e2); pv.copy(l.home);
      } else fall(l.f, sNow, pv, qv);
      m4.compose(pv, qv, sv.setScalar(l.s)); leavesMesh.setMatrixAt(k, m4);
      leavesMesh.setColorAt(k, leafColour(ripe, tmp));
    });
    parkData.forEach((l, k) => {
      if (sNow <= l.f.s0) { e2.copy(l.rest); e2.z += 0.2 * Math.sin(time * 1.7 + k) + 0.2 * wind; qv.setFromEuler(e2); pv.copy(l.home); }
      else fall(l.f, sNow, pv, qv);
      m4.compose(pv, qv, sv.setScalar(l.s)); parkLeaves.setMatrixAt(k, m4);
      parkLeaves.setColorAt(k, leafColour(clamp(l.ripe + p * 1.2), tmp));
    });
    parkLeaves.instanceMatrix.needsUpdate = true; if (parkLeaves.instanceColor) parkLeaves.instanceColor.needsUpdate = true;
    // a few leaves always in the air, fewer once the tree is bare
    const keep = Math.round(NA * (1 - smooth(0.75, 1, p) * 0.8));
    air.forEach((a, k) => {
      a.y -= a.sp * dt; a.ph += dt * 1.7; a.spin += dt * 1.3;
      if (a.y < GROUND) resetAir(a, true);
      e2.set(Math.sin(a.ph) * 1.1, a.spin, Math.cos(a.ph) * 0.9); qv.setFromEuler(e2);
      m4.compose(pv.set(a.x + Math.sin(a.ph) * 0.45 + wind * 0.4, a.y, a.z), qv, sv.setScalar(k < keep ? a.s : 0));
      leavesMesh.setMatrixAt(NL + k, m4); leavesMesh.setColorAt(NL + k, leafColour(clamp(a.ripe * 0.5 + p), tmp));
    });
    leavesMesh.instanceMatrix.needsUpdate = true; if (leavesMesh.instanceColor) leavesMesh.instanceColor.needsUpdate = true;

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
