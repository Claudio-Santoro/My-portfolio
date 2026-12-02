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
  scene.fog = new THREE.FogExp2(0xc9a06a, 0.035);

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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 50), new THREE.MeshLambertMaterial({ map: litter, color: S.ground }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, GROUND, -16); ground.receiveShadow = true; scene.add(ground);

  // ---------- the park behind: two rows of trees in the haze, their crowns thinning with the season ----------
  function parkLayer(nTrees, h) {
    const [cb, gb] = cv(1024, 512), [cc, gc] = cv(1024, 512);
    for (let i = 0; i < nTrees; i++) {
      const x = (i + 0.3 + rnd() * 0.4) / nTrees * 1024, top = 140 + rnd() * 120;
      const branch = (x0, y0, a, L, w, d) => { const x1 = x0 + Math.cos(a) * L, y1 = y0 - Math.sin(a) * L; gb.strokeStyle = '#2a241f'; gb.lineWidth = w; gb.beginPath(); gb.moveTo(x0, y0); gb.lineTo(x1, y1); gb.stroke(); if (d < 4) { branch(x1, y1, a + 0.35 + rnd() * 0.3, L * 0.7, w * 0.62, d + 1); branch(x1, y1, a - 0.35 - rnd() * 0.3, L * 0.7, w * 0.62, d + 1); } else { gc.fillStyle = 'rgba(255,255,255,.55)'; for (let k = 0; k < 4; k++) { gc.beginPath(); gc.arc(x1 + (rnd() - 0.5) * 30, y1 + (rnd() - 0.5) * 30, 10 + rnd() * 18, 0, 7); gc.fill(); } } };
      gb.strokeStyle = '#2a241f'; gb.lineWidth = 10 + rnd() * 8; gb.beginPath(); gb.moveTo(x, 512); gb.lineTo(x, top + 60); gb.stroke();
      branch(x, top + 60, Math.PI / 2 + (rnd() - 0.5) * 0.3, 70 + rnd() * 30, 8, 0);
    }
    const bare = new THREE.Mesh(new THREE.PlaneGeometry(h * 2, h), new THREE.MeshLambertMaterial({ map: tex(cb), transparent: true, alphaTest: 0.05, depthWrite: false }));
    const crowns = new THREE.Mesh(new THREE.PlaneGeometry(h * 2, h), new THREE.MeshLambertMaterial({ map: tex(cc), transparent: true, depthWrite: false, color: S.crown }));
    return { bare, crowns };
  }
  const far = parkLayer(mobile ? 9 : 14, 22), mid = parkLayer(mobile ? 5 : 8, 13);
  far.bare.position.set(0, GROUND + 11 - 0.5, -24); far.crowns.position.copy(far.bare.position).z += 0.01;
  mid.bare.position.set(4, GROUND + 6.5 - 0.3, -13); mid.crowns.position.copy(mid.bare.position).z += 0.01;
  scene.add(far.bare, far.crowns, mid.bare, mid.crowns);

  // light through the branches: long soft shafts from the sun's side
  const shaftTex = (() => { const [c, g] = cv(64, 256); const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256); const g2 = g.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.25, 'rgba(0,0,0,0)'); g2.addColorStop(0.75, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = g2; g.fillRect(0, 0, 64, 256); return tex(c); })();
  const shafts = [...Array(mobile ? 2 : 5)].map((_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + rnd() * 1.4, 16), new THREE.MeshBasicMaterial({ map: shaftTex, color: S.sun, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.position.set(-4 + i * 2.4 + rnd(), 2, -3 + rnd() * 2); m.rotation.z = -0.62; m.userData.ph = rnd() * 6; scene.add(m); return m;
  });

  // ---------- the tree: a trunk, branches dividing four times, merged into one mesh ----------
  const SC = mobile ? 0.62 : 1;
  const RADIAL = mobile ? 6 : 9, MAXL = mobile ? 3 : 4;
  const parts = [], tips = [], spots = [];
  function grow(p, dir, len, rad, lvl) {
    const pts = [p.clone()], d = dir.clone(), n = 4;
    for (let k = 1; k <= n; k++) { d.add(new V3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.25 - (lvl >= 2 ? 0.06 : 0), (rnd() - 0.5) * 0.3)).normalize(); pts.push(pts[k - 1].clone().addScaledVector(d, len / n)); }
    const curve = new THREE.CatmullRomCurve3(pts), segs = lvl === 0 ? 18 : 8;
    const g = new THREE.TubeGeometry(curve, segs, rad, RADIAL, false);
    const pos = g.attributes.position, uv = g.attributes.uv, c = new V3();
    for (let i = 0; i <= segs; i++) { curve.getPointAt(i / segs, c); const s = 1 - 0.42 * (i / segs); for (let j = 0; j <= RADIAL; j++) { const k = i * (RADIAL + 1) + j; pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * s, c.y + (pos.getY(k) - c.y) * s, c.z + (pos.getZ(k) - c.z) * s); uv.setX(k, uv.getX(k) * len * 1.2); } }
    g.computeVertexNormals(); parts.push(g);
    const end = pts[n];
    if (lvl >= MAXL - 2 && lvl > 0) for (let k = 0; k < (lvl === MAXL ? 10 : 5); k++) spots.push(curve.getPointAt(0.3 + rnd() * 0.7).clone());
    if (lvl === MAXL) { tips.push(end.clone()); return; }
    const kids = lvl === 0 ? 4 : lvl === MAXL - 1 ? 2 : 3;
    for (let k = 0; k < kids; k++) {
      let nd;
      if (lvl === 0) { const a = THREE.MathUtils.degToRad([10, 38, 78, 128][k] + (rnd() - 0.5) * 12); nd = new V3(Math.cos(a), Math.sin(a) * 0.9 + 0.2, (rnd() - 0.5) * 0.6).normalize(); }
      else { nd = d.clone().applyAxisAngle(new V3(0, 0, 1), (k - (kids - 1) / 2) * (0.6 + rnd() * 0.3)).applyAxisAngle(new V3(0, 1, 0), (rnd() - 0.5) * 1.2); nd.y += 0.15; nd.normalize(); }
      const at = lvl === 0 ? curve.getPointAt(0.82 + rnd() * 0.18) : curve.getPointAt(0.45 + rnd() * 0.5);
      grow(at, nd, len * (lvl === 0 ? 0.8 : 0.64), rad * (lvl === 0 ? 0.55 : 0.6), lvl + 1);
    }
  }
  const trunkX = -VW * (mobile ? 0.12 : 0.24);
  grow(new V3(trunkX, GROUND - 0.3, -1.4), new V3(0.08, 1, 0), 3.4 * SC + 0.4, 0.34 * SC + 0.06, 0);
  // roots flare into the ground
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + rnd(); const g = new THREE.ConeGeometry(0.22 * SC, 0.7, 6); g.rotateZ(Math.PI / 2 - 0.4); g.rotateY(a); g.translate(trunkX + Math.cos(a) * 0.25, GROUND + 0.05, -1.4 + Math.sin(a) * 0.25); parts.push(g); }
  const treeGeo = merge(parts.map(g => (g.index ? g.toNonIndexed() : g)));
  const tree = new THREE.Mesh(treeGeo, new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2.2, roughness: 0.95, color: 0xffffff }));
  tree.castShadow = true; tree.receiveShadow = true; scene.add(tree);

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
    far.crowns.material.color.copy(S.crown); mid.crowns.material.color.copy(S.crown);
    far.crowns.material.opacity = mid.crowns.material.opacity = 1 - smooth(0.55, 0.95, p);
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
