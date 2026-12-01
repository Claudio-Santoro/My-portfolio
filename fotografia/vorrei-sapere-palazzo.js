// The apartment block of "Vorrei sapere": a 1970s prefab block at dusk, built panel by panel, and its collapse.
// The collapse is simulated once when the page loads and recorded frame by frame, so scrolling only plays the
// recording: forward the block falls, back it stands up again, exactly the same every time.
import * as THREE from 'three';

const rand = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647))(91);
const pick = (a) => a[Math.floor(rand() * a.length)];

// ---------- materials drawn in code: concrete, windows ----------
function concreteCanvas(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#9b978f'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 1100; i++) { // mottled cement
    const r = size * (0.008 + rand() * 0.07), l = rand() < 0.55 ? 0 : 255;
    g.fillStyle = `rgba(${l},${l},${l - (l ? 12 : 0)},${0.012 + rand() * 0.035})`;
    g.beginPath(); g.arc(rand() * size, rand() * size, r, 0, 7); g.fill();
  }
  for (let i = 0; i < size * size / 35; i++) { // aggregate
    g.fillStyle = rand() < 0.5 ? 'rgba(45,42,38,.28)' : 'rgba(235,232,224,.22)';
    g.fillRect(rand() * size, rand() * size, 1 + rand() * 1.6, 1 + rand() * 1.6);
  }
  for (let i = 0; i < 70; i++) { // rain streaks from the top
    const x = rand() * size, w = 2 + rand() * 16, y = rand() * size, h = size * (0.12 + rand() * 0.5);
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, 'rgba(38,34,30,.16)'); gr.addColorStop(1, 'rgba(38,34,30,0)');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 26; i++) { // damp stains
    const x = rand() * size, y = rand() * size, r = size * (0.03 + rand() * 0.08);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(60,62,48,.16)'); gr.addColorStop(1, 'rgba(60,62,48,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.strokeStyle = 'rgba(25,24,22,.35)'; g.lineWidth = 1; // hairline cracks
  for (let i = 0; i < 18; i++) {
    let x = rand() * size, y = rand() * size; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (rand() - 0.5) * 22; y += rand() * 16; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

// one atlas of window cells: interior light, curtains, roller shutter, frame, sky reflection
function windowAtlas(n, cw, ch) {
  const cols = 8, rows = Math.ceil(n / cols);
  const map = document.createElement('canvas'), em = document.createElement('canvas');
  map.width = em.width = cols * cw; map.height = em.height = rows * ch;
  const g = map.getContext('2d'), e = em.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, em.width, em.height);
  const cells = [];
  for (let i = 0; i < n; i++) {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    const kind = rand() < 0.42 ? 'warm' : rand() < 0.3 ? 'tv' : 'dark';
    const shutter = rand() < 0.35 ? 0 : 0.15 + rand() * (rand() < 0.2 ? 0.85 : 0.5);
    const curtain = kind !== 'dark' && rand() < 0.55;
    const frame = pick(['#e7e4dc', '#e7e4dc', '#5b3f2a', '#9aa0a5']);
    const slat = pick(['#cfc8b8', '#b9ab92', '#8a6c50', '#d7d4cc']);
    // room
    const room = (ctx, lit) => {
      let gr;
      if (kind === 'warm') { gr = ctx.createRadialGradient(x + cw * (0.3 + rand() * 0.4), y + ch * 0.2, 2, x + cw / 2, y + ch / 2, ch * 0.9); gr.addColorStop(0, '#ffd9a1'); gr.addColorStop(0.45, '#c7843f'); gr.addColorStop(1, '#3a210f'); }
      else if (kind === 'tv') { gr = ctx.createLinearGradient(x, y, x + cw, y + ch); gr.addColorStop(0, '#9fb8ec'); gr.addColorStop(1, '#1a2742'); }
      else { gr = ctx.createLinearGradient(x, y, x, y + ch); gr.addColorStop(0, '#0d1017'); gr.addColorStop(1, '#06070a'); }
      ctx.fillStyle = lit || kind !== 'dark' ? gr : '#000'; ctx.fillRect(x, y, cw, ch);
      if (kind !== 'dark') { // furniture against the light
        ctx.fillStyle = 'rgba(0,0,0,.55)';
        ctx.fillRect(x + cw * 0.1, y + ch * 0.72, cw * (0.35 + rand() * 0.3), ch * 0.28);
        if (rand() < 0.5) ctx.fillRect(x + cw * 0.7, y + ch * 0.35, cw * 0.06, ch * 0.65);
      }
    };
    room(g, false);
    if (kind !== 'dark') room(e, true);
    if (curtain) for (const ctx of [g, e]) {
      for (let k = 0; k < cw; k += 5) { ctx.fillStyle = `rgba(255,248,236,${k % 10 ? 0.16 : 0.3})`; ctx.fillRect(x + k, y, 4, ch); }
    }
    if (kind === 'dark' || rand() < 0.5) { // the sky reflected in the glass
      const gr = g.createLinearGradient(x, y, x + cw * 0.6, y + ch);
      gr.addColorStop(0, 'rgba(150,170,210,.38)'); gr.addColorStop(0.55, 'rgba(90,100,130,.12)'); gr.addColorStop(1, 'rgba(230,140,90,.18)');
      g.fillStyle = gr; g.fillRect(x, y, cw, ch);
    }
    if (shutter) {
      const h = ch * shutter;
      for (const [ctx, lit] of [[g, false], [e, true]]) {
        ctx.fillStyle = lit ? '#000' : slat; ctx.fillRect(x, y, cw, h);
        if (!lit) { for (let k = 0; k < h; k += 5) { ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x, y + k, cw, 1); } ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, y + h - 3, cw, 3); }
      }
    }
    // frame: outer border, mullion, transom (dark in the light map)
    const f = Math.max(4, cw * 0.06);
    for (const [ctx, col] of [[g, frame], [e, '#000']]) {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, cw, f); ctx.fillRect(x, y + ch - f, cw, f); ctx.fillRect(x, y, f, ch); ctx.fillRect(x + cw - f, y, f, ch);
      ctx.fillRect(x + cw / 2 - f / 2, y + ch * 0.28, f * 0.8, ch); ctx.fillRect(x, y + ch * 0.28, cw, f * 0.8);
    }
    cells.push({ u: x / map.width, v: 1 - (y + ch) / map.height, du: cw / map.width, dv: ch / map.height, kind });
  }
  return { map, em, cells };
}

function barsCanvas() { // balcony railing: vertical bars and a top rail
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#2d2f33';
  g.fillRect(0, 0, 256, 6); g.fillRect(0, 58, 256, 6);
  for (let x = 4; x < 256; x += 12) g.fillRect(x, 0, 3, 64);
  return c;
}

export function createBuilding(canvas, { mobile, photos }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  { // dusk sky
    const c = document.createElement('canvas'); c.width = 4; c.height = 512;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#0b1222'); gr.addColorStop(0.45, '#22355a'); gr.addColorStop(0.75, '#7b6a7a'); gr.addColorStop(0.9, '#d48a5c'); gr.addColorStop(1, '#e9a36b');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
  }
  scene.add(new THREE.HemisphereLight(0x8fa4cc, 0x3a2e24, 1.1));
  const moon = new THREE.DirectionalLight(0xbac8ff, 1.0); moon.position.set(-6, 9, 7); scene.add(moon);
  const glow = new THREE.DirectionalLight(0xff9a5c, 0.55); glow.position.set(7, 1.5, 5); scene.add(glow);
  const lamp = new THREE.PointLight(0xffb36b, 7, 9, 1.6); scene.add(lamp);

  const camera = new THREE.PerspectiveCamera(mobile ? 44 : 38, 1, 0.1, 120);

  const TEX = mobile ? 512 : 1024;
  const concreteTex = new THREE.CanvasTexture(concreteCanvas(TEX));
  concreteTex.colorSpace = THREE.SRGBColorSpace; concreteTex.wrapS = concreteTex.wrapT = THREE.RepeatWrapping;
  concreteTex.repeat.set(1 / 4, 1 / 4); concreteTex.anisotropy = 4;
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTex, bumpMap: concreteTex, bumpScale: 0.6, roughness: 0.95, vertexColors: true });
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1d1c1e, roughness: 1 });
  const groundTex = (() => { const c = concreteCanvas(256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 6); return t; })();
  const asphalt = new THREE.MeshStandardMaterial({ map: groundTex, color: 0x3a3836, roughness: 1 });
  const pave = new THREE.MeshStandardMaterial({ map: groundTex, color: 0x8b8680, roughness: 1 });
  const railMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(barsCanvas()), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.7 });
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xbfc1c4, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
  const cloth = ['#f2efe8', '#2f5fa0', '#c2412f', '#e7c34a', '#f2efe8', '#6d8f5a'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
  const tvMats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: 0x8fb0ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));

  // ---------- dust: soft sprites, positions computed from the recorded impacts ----------
  const dustTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    for (let i = 0; i < 14; i++) { const x = 20 + rand() * 24, y = 20 + rand() * 24, r = 10 + rand() * 20, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    return new THREE.CanvasTexture(c); })();
  const DUST = mobile ? 200 : 600;
  const dustGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(DUST * 3), dSize = new Float32Array(DUST), dAlpha = new Float32Array(DUST);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('size', new THREE.BufferAttribute(dSize, 1));
  dustGeo.setAttribute('alpha', new THREE.BufferAttribute(dAlpha, 1));
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTex: { value: dustTex }, uScale: { value: 1 } },
    vertexShader: 'attribute float size; attribute float alpha; varying float vA; uniform float uScale; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uTex; varying float vA; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vec3(.46,.44,.43), t.a * vA * 1.4); }',
  }));
  dust.frustumCulled = false;
  scene.add(dust);
  const DEB = mobile ? 120 : 420;
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8d8981, roughness: 1 }), DEB);
  debris.frustumCulled = false; scene.add(debris);

  let built = null; // the current block: meshes, pieces, recording

  // ---------- build the block for a number of bays ----------
  function build(bays, floors) {
    if (built) { built.group.removeFromParent(); built.group.traverse(o => o.geometry?.dispose()); }
    const BW = 1.2, FH = 1.0, T = 0.24, Wb = bays * BW, Hb = floors * FH;
    const group = new THREE.Group(); scene.add(group);
    const pieces = [];
    const add = (obj, floor, kind) => { group.add(obj); obj.updateMatrix(); const b = new THREE.Box3().setFromObject(obj); const h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5); pieces.push({ obj, floor, kind, p0: obj.position.clone(), q0: obj.quaternion.clone(), h, mass: Math.max(0.02, h.x * h.y * h.z * 8) }); };

    // body behind the facade, ground and pavement
    const body = new THREE.Mesh(new THREE.BoxGeometry(Wb - 0.04, Hb, 3.6), bodyMat); body.position.set(0, Hb / 2, -T - 1.8); group.add(body);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), asphalt); ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 8); group.add(ground);
    const walk = new THREE.Mesh(new THREE.BoxGeometry(Wb + 40, 0.06, 1.6), pave); walk.position.set(0, 0.03, 0.8); group.add(walk);

    // which bays carry balconies, which windows hold the photos
    const balcCols = new Set(mobile ? [bays - 1] : [1, bays - 3].filter(c => c >= 0 && c < bays));
    const winList = [];
    for (let f = 0; f < floors; f++) for (let c = 0; c < bays; c++) if (!balcCols.has(c) || f === 0) winList.push([c, f]);
    const shuffled = winList.map(w => [rand(), w]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const photoWins = shuffled.slice(0, photos).sort((a, b) => (b[1] - a[1]) || (a[0] - b[0])); // top to bottom, left to right
    const isPhoto = (c, f) => photoWins.findIndex(w => w[0] === c && w[1] === f);
    const atlas = windowAtlas(bays * floors, 96, 120);
    const winTex = new THREE.CanvasTexture(atlas.map); winTex.colorSpace = THREE.SRGBColorSpace;
    const emTex = new THREE.CanvasTexture(atlas.em); emTex.colorSpace = THREE.SRGBColorSpace;
    const winMat = new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: emTex, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.3, metalness: 0.1 });

    const ww = BW * 0.46, wh = FH * 0.52, wy = FH * 0.3; // window opening inside a panel
    const jag = (x, y1, y2, steps = 4) => { const pts = []; for (let k = 0; k <= steps; k++) { const y = y1 + (y2 - y1) * k / steps; pts.push([k === 0 || k === steps ? x : x + (rand() - 0.5) * 0.06, y]); } return pts; };
    const hjag = (y, x1, x2, steps = 3) => { const pts = []; for (let k = 0; k <= steps; k++) { const x = x1 + (x2 - x1) * k / steps; pts.push([x, k === 0 || k === steps ? y : y + (rand() - 0.5) * 0.06]); } return pts; };
    const shape = (pts) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) s.lineTo(pts[k][0], pts[k][1]); s.closePath(); return s; };
    const photoRects = [];
    let cell = 0;

    for (let f = 0; f < floors; f++) for (let c = 0; c < bays; c++) {
      const x0 = -Wb / 2 + c * BW + 0.006, y0 = f * FH + 0.006, W = BW - 0.012, H = FH - 0.012;
      const a = (W - ww) / 2, b = a + ww, cy = wy, dy = wy + wh;
      const tint = 0.86 + rand() * 0.2, off = [rand() * 2.6, rand() * 2.8];
      const J1 = jag(a, 0, cy), J2 = jag(a, dy, H), J3 = jag(b, 0, cy), J4 = jag(b, dy, H);
      const parts = [];
      const split = !mobile;
      const ys = cy + (dy - cy) * (0.3 + rand() * 0.4);
      const HL = hjag(ys, 0, a), HR = hjag(ys, b, W);
      // the pieces a panel breaks into share their jagged edges, so the cracks close up perfectly before the fall
      const rev = (p) => p.slice().reverse();
      if (split) {
        parts.push([[0, 0], ...J1, [a, ys], ...rev(HL).slice(1)]);                    // left pier, lower
        parts.push([...HL, ...J2, [0, H]]);                                           // left pier, upper
        parts.push([[b, 0], [W, 0], ...rev(HR), ...rev(J3).slice(0, -1)]);            // right pier, lower
        parts.push([...HR, [W, H], ...rev(J4)]);                                      // right pier, upper
      } else {
        parts.push([[0, 0], ...J1, ...J2, [0, H]]);
        parts.push([[b, 0], [W, 0], [W, H], ...rev(J4), ...rev(J3).slice(0, -1)]);
      }
      parts.push([[a, 0], ...J3, ...rev(J1).slice(0, -1)]);                           // under the window
      parts.push([[a, dy], ...J4, ...rev(J2).slice(0, -1)]);                          // over the window
      for (const pts of parts) {
        if (pts.length < 3) continue;
        const geo = new THREE.ExtrudeGeometry(shape(pts), { depth: T, bevelEnabled: false });
        geo.translate(0, 0, -T);
        const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) + off[0], uv.getY(k) + off[1]);
        const col = new Float32Array(geo.attributes.position.count * 3).fill(tint); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geo.computeBoundingBox(); const ctr = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-ctr.x, -ctr.y, -ctr.z);
        const m = new THREE.Mesh(geo, concrete); m.position.set(x0 + ctr.x, y0 + ctr.y, ctr.z);
        add(m, f, 'panel');
      }
      // floor band and sill: the relief that reads as a building
      if (!mobile || f % 2 === 0) { const band = new THREE.Mesh(new THREE.BoxGeometry(BW, 0.055, 0.08), concrete); band.position.set(x0 + W / 2, f * FH + 0.03, 0.04); add(band, f, 'band'); }
      const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.1, 0.035, 0.12), concrete); sill.position.set(x0 + (a + b) / 2, y0 + cy - 0.018, 0.04); add(sill, f, 'sill');

      const pi = isPhoto(c, f);
      if (pi >= 0) photoRects[pi] = { x0: x0 + a, x1: x0 + b, y0: y0 + cy, y1: y0 + dy }; // where a photo will rise from, once the block is down
      { // the window itself, set back in the opening
        const ce = atlas.cells[cell++];
        const g = new THREE.PlaneGeometry(ww, wh); const uv = g.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, ce.u + uv.getX(k) * ce.du, ce.v + uv.getY(k) * ce.dv);
        const win = new THREE.Mesh(g, winMat); win.position.set(x0 + (a + b) / 2, y0 + (cy + dy) / 2, -0.12); add(win, f, 'window');
        if (ce.kind === 'tv') { const tv = new THREE.Mesh(new THREE.PlaneGeometry(ww * 0.9, wh * 0.9), tvMats[cell % 3]); tv.position.set(0, 0, 0.002); win.add(tv); }
        if (!balcCols.has(c) && rand() < 0.16 && f > 0) { // an air conditioner under the window
          const ac = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.17), acMat); ac.position.set(x0 + (rand() < 0.5 ? a * 0.5 : b + (W - b) * 0.5), y0 + 0.2, 0.09); add(ac, f, 'ac');
        }
      }
      if (balcCols.has(c) && f > 0) { // balcony: slab, railing, laundry, sometimes a dish
        const bal = new THREE.Group(); bal.position.set(x0 + W / 2, y0 + 0.02, 0.32);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(BW * 0.92, 0.07, 0.62), concrete); bal.add(slab);
        const front = new THREE.Mesh(new THREE.PlaneGeometry(BW * 0.92, 0.36), railMat); front.position.set(0, 0.21, 0.3); front.userData.rail = true; bal.add(front);
        for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.36), railMat); side.rotation.y = Math.PI / 2; side.position.set(s * BW * 0.46, 0.21, 0); side.userData.rail = true; bal.add(side); }
        const n = 2 + Math.floor(rand() * 4);
        for (let k = 0; k < n; k++) { const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.1 + rand() * 0.1, 0.12 + rand() * 0.14), pick(cloth)); cl.position.set(-0.4 + k * 0.2 + rand() * 0.05, 0.5, 0.12); cl.rotation.y = (rand() - 0.5) * 0.4; bal.add(cl); }
        if (rand() < 0.5) { const dish = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), dishMat); dish.position.set(BW * 0.36, 0.5, 0.25); dish.rotation.set(-0.3, -0.6, 0); bal.add(dish); }
        add(bal, f, 'balcony');
      }
    }
    // roof parapet, one block per bay
    for (let c = 0; c < bays; c++) { const p = new THREE.Mesh(new THREE.BoxGeometry(BW - 0.01, 0.22, 0.3), concrete); p.position.set(-Wb / 2 + c * BW + BW / 2, Hb + 0.11, -0.1); add(p, floors, 'parapet'); }
    lamp.position.set(Wb * 0.22, 0.9, 3);

    // ---------- record the collapse ----------
    const DT = 1 / 60, DUR = 4.6, NF = Math.ceil(DUR / DT) + 1, NP = pieces.length;
    const rec = { pos: new Float32Array(NP * NF * 3), rot: new Float32Array(NP * NF * 4), NF, DUR };
    const G = 3.4;                                    // one floor is a unit: about 3 m
    const CELL = 0.25, HX0 = -Wb / 2 - 6, HZ0 = -3, HW = Math.ceil((Wb + 12) / CELL), HD = Math.ceil(12 / CELL);
    const hm = new Float32Array(HW * HD);
    const hAt = (x, z) => { const i = Math.floor((x - HX0) / CELL), j = Math.floor((z - HZ0) / CELL); return i < 0 || j < 0 || i >= HW || j >= HD ? 0 : hm[j * HW + i]; };
    const hAdd = (x, z, rx, rz, dh) => { for (let j = Math.floor((z - rz - HZ0) / CELL); j <= Math.floor((z + rz - HZ0) / CELL); j++) for (let i = Math.floor((x - rx - HX0) / CELL); i <= Math.floor((x + rx - HX0) / CELL); i++) if (i >= 0 && j >= 0 && i < HW && j < HD) hm[j * HW + i] = Math.min(1.1, hm[j * HW + i] + dh); }; // a rubble mound, never a tower
    const events = [];
    const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), dq = new THREE.Quaternion(), tq = new THREE.Quaternion(), up = new THREE.Vector3();
    // a pancake collapse: the ground floor gives, the stack above comes straight down with it,
    // and each floor crumbles when it reaches the rubble: its panels peel off and tip forward onto the heap
    const T0 = 0.15, A = (2 * floors) / (2.5 * 2.5);        // all floors down in about 2.5 s
    const drop = (t) => (t <= T0 ? 0 : 0.5 * A * (t - T0) ** 2);
    const meet = (f) => T0 + Math.sqrt((2 * f) / A);          // when floor f reaches the ground
    const state = pieces.map(pc => {
      pc.rel = meet(Math.min(pc.floor, floors)) + rand() * 0.09 + (pc.kind === 'panel' ? 0 : 0.03);
      return { p: pc.p0.clone(), q: pc.q0.clone(), v: new THREE.Vector3(), w: new THREE.Vector3(), on: false, settled: false, rest: 0, base: 0 };
    });
    for (let fr = 0; fr < NF; fr++) {
      const t = fr * DT;
      state.forEach((s, k) => {
        const pc = pieces[k];
        if (t < pc.rel) { // still part of the stack, riding it down
          s.p.copy(pc.p0); s.p.y -= Math.min(drop(t), pc.floor * 1.0);
        } else if (!s.settled) {
          if (!s.on) { // it breaks away: falling with the stack, pushed a little out, its top tipping forward
            s.on = true;
            s.v.set((rand() - 0.5) * 0.9, -A * (t - T0) * 0.6, 0.35 + rand() * 1.1 + (pc.kind === 'balcony' ? 0.3 : 0));
            s.w.set(0.5 + rand() * 1.3, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.7);
          }
          s.v.y -= G * DT; s.v.multiplyScalar(0.996);
          s.p.addScaledVector(s.v, DT);
          const wl = s.w.length(); if (wl > 1e-4) { dq.setFromAxisAngle(up.copy(s.w).divideScalar(wl), wl * DT); s.q.premultiply(dq); }
          ax.set(1, 0, 0).applyQuaternion(s.q); ay.set(0, 1, 0).applyQuaternion(s.q); az.set(0, 0, 1).applyQuaternion(s.q);
          const ey = Math.abs(ax.y) * pc.h.x + Math.abs(ay.y) * pc.h.y + Math.abs(az.y) * pc.h.z;
          const gr = hAt(s.p.x, s.p.z);
          if (s.p.y - ey < gr) {
            s.p.y = gr + ey;
            if (s.v.y < -0.6) { events.push({ t, x: s.p.x, y: gr, z: s.p.z, s: -s.v.y * Math.min(1, pc.mass * 6) }); s.v.y *= -0.15; s.v.x *= 0.5; s.v.z *= 0.5; s.w.multiplyScalar(0.4); }
            else { s.v.y = 0; s.v.x *= 0.75; s.v.z *= 0.75; s.w.multiplyScalar(0.7); s.rest++; }
            if (s.rest > 5 && s.v.length() < 0.2) {
              s.settled = true; s.base = gr;
              const r = Math.max(pc.h.x, pc.h.y, CELL);        // the heap grows by the piece's real volume, spread over where it lies
              hAdd(s.p.x, s.p.z, r, r, Math.min(0.12, (pc.h.x * pc.h.y * pc.h.z * 8) / (4 * r * r)));
            }
          }
        } else { // ease down until it lies on its broad face (a panel's is its front, a slab's its top)
          az.set(0, 0, 1).applyQuaternion(s.q);
          if (pc.kind !== 'panel' && pc.kind !== 'window' && pc.kind !== 'balcony') az.set(0, 1, 0).applyQuaternion(s.q); // a balcony lands face down
          tq.setFromUnitVectors(az, up.set(0, Math.sign(az.y) || 1, 0)).multiply(s.q);
          s.q.slerp(tq, 0.1);
          s.p.y += (s.base + (pc.kind === 'panel' || pc.kind === 'window' || pc.kind === 'balcony' ? pc.h.z : pc.h.y) - s.p.y) * 0.15;
        }
        rec.pos.set([s.p.x, s.p.y, s.p.z], (k * NF + fr) * 3);
        rec.rot.set([s.q.x, s.q.y, s.q.z, s.q.w], (k * NF + fr) * 4);
      });
      // where the floors crush into each other at the base, dust bursts out the whole width of the block
      if (fr % 3 === 0 && t > T0 && t < meet(floors) + 0.3) events.push({ t, x: (rand() - 0.5) * Wb * 1.05, y: hAt(0, 0.3), z: 0.1 + rand() * 0.5, s: 2.6 });
    }
    // dust and debris from the strongest impacts
    events.sort((a, b) => b.s - a.s);
    const strong = events.slice(0, Math.min(events.length, Math.ceil(DUST / 4)));
    const dust = [], deb = [];
    for (let i = 0; i < DUST; i++) {
      const e = strong[i % strong.length], ang = rand() * 6.283, out = 0.5 + rand() * 1.8;
      dust.push({ t0: e.t + rand() * 0.2, x: e.x, y: e.y + 0.05, z: e.z, dx: Math.cos(ang) * out, dz: Math.abs(Math.sin(ang)) * out * 0.9, rise: 0.4 + rand() * 2.2, s: (mobile ? 120 : 160) * (0.6 + rand() * 0.9) * Math.min(1.3, 0.6 + e.s * 0.2) });
    }
    for (let i = 0; i < DEB; i++) {
      const e = strong[i % strong.length], ang = rand() * 6.283, sp = 0.6 + rand() * 1.8;
      const vy = 0.8 + rand() * 1.6, land = (2 * vy) / G;
      deb.push({ t0: e.t, x: e.x, y: e.y + 0.05, z: e.z, vx: Math.cos(ang) * sp, vz: Math.abs(Math.sin(ang)) * sp, vy, land, s: 0.03 + rand() * 0.07, rx: rand() * 6, ry: rand() * 6 });
    }
    built = { group, body, Wb, Hb, pieces, rec, photoRects, events, dust, deb, drop };
    return built;
  }

  // ---------- frame the block: low camera looking up, top of the roof just under the nav ----------
  let VW = 1, VH = 1, eye = new THREE.Vector3(), look = new THREE.Vector3();
  function frame(vw, vh) {
    VW = vw; VH = vh;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    const floors = mobile ? 8 : 6;
    // bays wide enough to fill the screen at the distance that frames the height
    const fov = THREE.MathUtils.degToRad(camera.fov / 2);
    const dist = floors * 1.0 * 0.62 / Math.tan(fov) + 0.4;
    const bays = Math.min(mobile ? 6 : 10, Math.max(3, Math.ceil((2 * dist * Math.tan(fov) * camera.aspect) / 1.2) + 1)); // capped: every piece is a draw call
    if (!built || built.bays !== bays) { build(bays, floors); built.bays = bays; }
    eye.set(-0.35, 0.75, dist); look.set(0, built.Hb * 0.53, 0);
    camera.position.copy(eye); camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    dust.material.uniforms.uScale.value = vh * renderer.getPixelRatio() * 0.012;
    // where the photo windows land on screen
    const v = new THREE.Vector3();
    const toScreen = (x, y) => { v.set(x, y, 0).project(camera); return [(v.x + 1) / 2 * vw, (1 - v.y) / 2 * vh]; };
    return built.photoRects.map(r => {
      const [ax, ay] = toScreen(r.x0, r.y1), [bx, by] = toScreen(r.x1, r.y0);
      return { cx: (ax + bx) / 2, cy: (ay + by) / 2, w: bx - ax, h: by - ay };
    });
  }

  // ---------- one frame: crack (0..1) before the fall, t seconds into the recording ----------
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), m4 = new THREE.Matrix4(), e3 = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  function render(crack, t, now) {
    const B = built, { rec } = B, NF = rec.NF;
    const f = Math.min(NF - 1.001, Math.max(0, t / rec.DUR * (NF - 1))), i0 = Math.floor(f), u = f - i0;
    const tremor = crack * crack * 0.018;
    B.pieces.forEach((pc, k) => {
      const o = pc.obj, a = (k * NF + i0) * 3, b = a + 3, qa0 = (k * NF + i0) * 4, qb0 = qa0 + 4;
      o.position.set(rec.pos[a] + (rec.pos[b] - rec.pos[a]) * u, rec.pos[a + 1] + (rec.pos[b + 1] - rec.pos[a + 1]) * u, rec.pos[a + 2] + (rec.pos[b + 2] - rec.pos[a + 2]) * u);
      qa.fromArray(rec.rot, qa0); qb.fromArray(rec.rot, qb0); o.quaternion.slerpQuaternions(qa, qb, u);
      if (t <= 0.001) { // cracks open along the broken edges, lower floors first, and the block shivers
        const local = Math.max(0, Math.min(1, crack * 1.6 - pc.floor * 0.08));
        o.scale.setScalar(pc.kind === 'panel' ? 1 - local * 0.08 : 1);
        o.position.x += Math.sin(now * 0.045 + k) * tremor; o.position.y += Math.cos(now * 0.05 + k * 1.3) * tremor * 0.6;
      } else if (pc.kind === 'window') o.scale.setScalar(t < pc.rel ? 1 : Math.max(0.001, 1 - (t - pc.rel) / 0.22)); // the glass shatters when its floor gives
      else o.scale.setScalar(1);
      if (pc.kind === 'balcony') o.children.forEach(ch => { if (ch.userData.rail) ch.visible = t < pc.rel + 0.5; }); // the railings tear off as it falls
    });
    // the body comes down with the stack
    B.body.scale.y = Math.max(0.02, 1 - B.drop(t) / B.Hb); B.body.position.y = B.Hb * B.body.scale.y / 2;

    // dust
    for (let i = 0; i < B.dust.length; i++) {
      const d = B.dust[i], age = t - d.t0;
      if (age <= 0) { dAlpha[i] = 0; continue; }
      const spread = 1 - Math.exp(-age * 1.4);           // billows out fast, then drifts and slowly settles
      dPos[i * 3] = d.x + d.dx * spread; dPos[i * 3 + 1] = d.y + d.rise * (1 - Math.exp(-age * 0.8)) - Math.max(0, age - 2.2) * 0.12; dPos[i * 3 + 2] = d.z + d.dz * spread;
      dSize[i] = d.s * (0.6 + Math.min(2.6, age * 1.1));
      dAlpha[i] = THREE.MathUtils.smoothstep(age, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(age, 1.0, 3.4)) * 0.16;
    }
    dustGeo.attributes.position.needsUpdate = dustGeo.attributes.size.needsUpdate = dustGeo.attributes.alpha.needsUpdate = true;
    // debris: thrown up and out from the impacts, then still
    for (let i = 0; i < B.deb.length; i++) {
      const d = B.deb[i], age = Math.min(t - d.t0, d.land);
      if (age <= 0) { m4.makeScale(0, 0, 0); debris.setMatrixAt(i, m4); continue; }
      pv.set(d.x + d.vx * age, d.y + d.vy * age - 0.5 * 3.4 * age * age, d.z + d.vz * age); pv.y = Math.max(0.02, pv.y);
      e3.set(d.rx + age * 6, d.ry + age * 4, 0); qa.setFromEuler(e3);
      m4.compose(pv, qa, sc.setScalar(d.s)); debris.setMatrixAt(i, m4);
    }
    debris.instanceMatrix.needsUpdate = true;

    // the camera shakes with the big impacts
    let shake = tremor * 0.5;
    for (const e of B.events) { const age = t - e.t; if (age > 0 && age < 0.6) shake += e.s * 0.004 * Math.exp(-age * 7); }
    shake = Math.min(shake, 0.09);
    camera.position.set(eye.x + Math.sin(now * 0.07) * shake, eye.y + Math.cos(now * 0.083) * shake, eye.z);
    camera.lookAt(look);
    tvMats.forEach((m, k) => { m.opacity = 0.12 + 0.16 * (0.5 + 0.5 * Math.sin(now * 0.004 * (k + 2) + k)) * (0.6 + 0.4 * Math.sin(now * 0.017 + k * 2)); });
    renderer.render(scene, camera);
  }

  return { frame, render, get duration() { return built ? built.rec.DUR : 4.6; } };
}
