// "Tears in rain": a fogged window over Warsaw at night. Hundreds of raindrops refract the city and hide nothing;
// six of them are tears, and inside each one is a photo. Hold a tear (pointer or finger) and it stops; let it go
// and it runs down the glass like any other drop and is gone. Wiping the glass clears it for a while.
const stage = document.getElementById('stage');
const fail = () => stage.classList.add('is-dead');

let THREE;
try { THREE = await import('three'); } catch { fail(); }
let renderer;
if (THREE) {
  try { renderer = new THREE.WebGLRenderer({ canvas: stage.querySelector('canvas'), antialias: false }); } catch { fail(); }
}
if (renderer) init();

function init() {
  const canvas = renderer.domElement;
  const endEl = stage.querySelector('.rain-end');
  const buttons = [...document.querySelectorAll('.sp-roll button.shot')];
  const mobile = matchMedia('(max-width: 760px)').matches;
  const DPR = Math.min(devicePixelRatio, mobile ? 1.5 : 2);
  renderer.setPixelRatio(DPR);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // ---------- the water layer: a normal map painted on a 2D canvas ----------
  const SCALE = mobile ? 0.55 : 0.5;        // water canvas resolution relative to CSS px
  const water = document.createElement('canvas'), wctx = water.getContext('2d');
  const still = document.createElement('canvas'), sctx = still.getContext('2d'); // small droplets that stay put
  const wipe = document.createElement('canvas'), cctx = wipe.getContext('2d');   // where a hand cleared the fog

  // one sprite of a drop seen from the front: rg = surface normal, b = thickness, a = coverage
  const SPR = 64, sprite = document.createElement('canvas');
  sprite.width = sprite.height = SPR;
  { const g = sprite.getContext('2d'), im = g.createImageData(SPR, SPR);
    for (let y = 0; y < SPR; y++) for (let x = 0; x < SPR; x++) {
      const u = (x + 0.5) / SPR * 2 - 1, v = (y + 0.5) / SPR * 2 - 1, r2 = u * u + v * v, k = (y * SPR + x) * 4;
      if (r2 >= 1) continue;
      const nz = Math.sqrt(1 - r2), r = Math.sqrt(r2);
      im.data[k] = (u * 0.5 + 0.5) * 255; im.data[k + 1] = (v * 0.5 + 0.5) * 255; im.data[k + 2] = nz * 255;
      im.data[k + 3] = Math.min(1, (1 - r) / 0.12) * 255;
    }
    g.putImageData(im, 0, 0); }
  const drawDrop = (ctx, x, y, r, sy = 1) => ctx.drawImage(sprite, x - r, y - r * sy, r * 2, r * 2 * sy);

  // ---------- scene ----------
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
  const loader = new THREE.TextureLoader();
  const bgImg = stage.dataset.bg;
  const bg = loader.load(bgImg, t => { uni.uBgSize.value.set(t.image.width, t.image.height); });
  bg.colorSpace = THREE.SRGBColorSpace; bg.generateMipmaps = true; bg.minFilter = THREE.LinearMipmapLinearFilter;
  const waterTex = new THREE.CanvasTexture(water), wipeTex = new THREE.CanvasTexture(wipe);
  for (const t of [waterTex, wipeTex]) { t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; }

  const uni = { uBg: { value: bg }, uWater: { value: waterTex }, uWipe: { value: wipeTex }, uRes: { value: new THREE.Vector2(1, 1) }, uBgSize: { value: new THREE.Vector2(1920, 1272) }, uTime: { value: 0 }, uDark: { value: 0 } };
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D uBg, uWater, uWipe; uniform vec2 uRes, uBgSize; uniform float uTime, uDark; varying vec2 vUv;
      vec2 cover(vec2 uv) { float rs = uRes.x / uRes.y, ri = uBgSize.x / uBgSize.y;
        vec2 s = rs > ri ? vec2(1., ri / rs) : vec2(rs / ri, 1.); return (uv - .5) * s + .5; }
      vec3 fogged(vec2 uv) { // the city through fogged glass: wide blur from the mip chain, darker and colder
        vec3 c = vec3(0.);
        for (int i = 0; i < 8; i++) { float a = float(i) * .785; c += texture2D(uBg, cover(uv + vec2(cos(a), sin(a)) * .018), 4.5).rgb; }
        return c / 8. * .5 + vec3(.012, .02, .035); }
      void main() {
        vec4 w = texture2D(uWater, vUv);
        float wiped = texture2D(uWipe, vUv).a;
        vec3 base = mix(fogged(vUv), texture2D(uBg, cover(vUv), 1.).rgb * .85, wiped);
        vec3 col = base;
        if (w.a > .02) {
          vec2 n = (w.rg - .5) * 2.;
          vec3 inside = texture2D(uBg, cover(vUv - n * .14), 0.).rgb;      // a lens: the city, sharp and upside down
          inside = pow(inside, vec3(.9)) * 1.12;
          float spec = pow(max(0., dot(normalize(vec3(n.x, -n.y, w.b + .15)), normalize(vec3(-.35, .55, 1.)))), 36.);
          float rim = smoothstep(.5, .02, w.b);                                 // the thin edge bends light away: dark
          inside = mix(inside, base * .3, rim * .85) + spec * .7;
          col = mix(base, inside, smoothstep(.04, .45, w.a));
        }
        float shade = texture2D(uWater, vUv + vec2(.0012, .0035)).a;             // each drop shades the glass just below it
        col *= 1. - .22 * shade * (1. - w.a);
        col *= 1. - uDark * .6;
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  scene.add(glass);

  // ---------- the six tears ----------
  const tearMat = (tex) => new THREE.ShaderMaterial({
    transparent: true, depthTest: false,
    uniforms: { uPhoto: { value: tex }, uAspect: { value: 1.5 }, uLight: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D uPhoto; uniform float uAspect, uLight; varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2. - 1.; float r = length(p);
        if (r > 1.) discard;
        float nz = sqrt(1. - r * r);
        vec2 q = p * mix(.5, .36, nz);                       // a drop magnifies its centre and squeezes the edge
        vec2 uv = vec2(.5 + q.x / max(uAspect, 1.) , .5 + q.y * min(uAspect, 1.) );
        vec3 photo = texture2D(uPhoto, uv).rgb;
        float spec = pow(max(0., dot(normalize(vec3(p.x, p.y, nz)), normalize(vec3(-.4, .6, 1.)))), 40.);
        float rim = smoothstep(.8, 1., r) * (.55 + .45 * smoothstep(-.2, .9, -p.y)); // water is darker on its lower edge
        vec3 col = photo * (.9 + .15 * nz + uLight * .12);
        col = mix(col, col * .45, rim) + spec * .55;
        float edge = 1. - smoothstep(.96, 1., r);
        gl_FragColor = vec4(col, edge);
      }`,
  });
  const tears = buttons.map((b, i) => {
    const img = b.querySelector('img');
    const tex = loader.load(img.currentSrc || img.src); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = tearMat(tex);
    mat.uniforms.uAspect.value = +img.getAttribute('width') / +img.getAttribute('height');
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.visible = false; scene.add(mesh);
    return { i, mesh, mat, state: 'wait', x: 0, y: 0, r: 0, held: false, grow: 0, at: 0.05 + i * 0.12 };
  });

  // ---------- rain ----------
  let W = 1, H = 1, big = [], intensity = 0.4, progress = 0;
  function resize() {
    W = stage.clientWidth; H = innerHeight;
    renderer.setSize(W, H, false);
    camera.right = W; camera.bottom = -H; camera.updateProjectionMatrix();
    glass.scale.set(W, H, 1); glass.position.set(W / 2, -H / 2, 0);
    uni.uRes.value.set(W, H);
    for (const c of [water, still, wipe]) { c.width = Math.round(W * SCALE); c.height = Math.round(H * SCALE); }
    sctx.clearRect(0, 0, still.width, still.height);
    for (let k = 0; k < (W * H) / 520 * DENSITY; k++) sprinkle();
    waterTex.dispose(); wipeTex.dispose(); // new canvas size: let three re-upload
  }
  // condensation: many tiny droplets, a few larger ones
  const DENSITY = mobile ? 0.4 : 1; // a phone screen gets far fewer drops, or it turns into noise
  const sprinkle = () => drawDrop(sctx, Math.random() * still.width, Math.random() * still.height, (0.35 + Math.random() ** 4 * 2.4) * SCALE * 2);

  function spawnBig() {
    const r = (1.6 + Math.random() ** 2.5 * 6.5) * SCALE * 2;
    big.push({ x: Math.random() * water.width, y: Math.random() * water.height * 0.95, r, vy: 0, stuck: 0.4 + Math.random() * 4, trail: 0, seed: Math.random() * 9, grow: 0 });
  }

  // one physics for every drop that runs, tears included (canvas px, seconds)
  const MIN_RUN = 2.6 * SCALE * 2; // smaller than this, surface tension holds it
  function slide(d, dt) {
    if (d.stuck > 0) { d.stuck -= dt; return 0; }
    const pull = Math.max(0, d.r - MIN_RUN) * 26 * (d.heavy || 1);
    d.vy = Math.min((d.vy + pull * dt) * 0.99, 320 * SCALE * (d.heavy || 1));
    if (Math.random() < 0.012) d.vy *= 0.3;                      // it catches on the glass, then lets go
    const dy = d.vy * dt;
    d.y += dy;
    d.x += Math.sin(d.y * 0.045 + d.seed) * dy * 0.12;           // never quite straight
    return dy;
  }
  // what a running drop leaves behind: a clear streak through the fog, the droplets eaten, a few new ones
  function trace(d, dy) {
    if (dy <= 0.05) return;
    sctx.globalCompositeOperation = 'destination-out';
    drawDrop(sctx, d.x, d.y, d.r * 0.95);
    sctx.globalCompositeOperation = 'source-over';
    cctx.strokeStyle = 'rgba(255,255,255,0.5)'; cctx.lineCap = 'round'; cctx.lineWidth = d.r * 1.25;
    cctx.beginPath(); cctx.moveTo(d.x, d.y - dy - d.r * 0.3); cctx.lineTo(d.x, d.y - d.r * 0.3); cctx.stroke();
    d.trail += dy;
    if (d.trail > d.r * 1.1) {
      d.trail = 0;
      if (Math.random() < 0.8) drawDrop(sctx, d.x + (Math.random() - 0.5) * d.r * 0.3, d.y - d.r * 1.15, d.r * (0.16 + Math.random() * 0.2));
    }
  }
  // a running drop stretches a little along its fall
  function drawRunner(ctx, x, y, r, vy) {
    const st = Math.min(0.28, vy / (r * 30));
    drawDrop(ctx, x, y, r / Math.sqrt(1 + st * 0.5), 1 + st);
  }

  function stepRain(dt) {
    const sw = water.width, sh = water.height;
    if (Math.random() < intensity * 0.7 * DENSITY) spawnBig();
    for (let k = 0; k < 10 * intensity * DENSITY; k++) sprinkle();
    for (const d of big) { d.grow = Math.min(1, d.grow + dt * 6); trace(d, slide(d, dt)); }
    // drops that touch become one, and a heavier drop runs
    big.sort((a, b) => a.y - b.y);
    for (let a = 0; a < big.length; a++) for (let b = a + 1; b < Math.min(big.length, a + 14); b++) {
      const A = big[a], B = big[b];
      if (A.dead || B.dead) continue;
      if (Math.hypot(A.x - B.x, A.y - B.y) < (A.r + B.r) * 0.8) {
        const keep = A.r > B.r ? A : B, lose = keep === A ? B : A;
        keep.r = Math.min(Math.cbrt(keep.r ** 3 + lose.r ** 3), 11 * SCALE * 2); keep.stuck = 0; keep.vy = Math.max(keep.vy, lose.vy); lose.dead = true;
      }
    }
    big = big.filter(d => !d.dead && d.y - d.r * 2 < sh);
    const cap = mobile ? 55 : 200;
    if (big.length > cap) big.splice(0, big.length - cap);

    wctx.clearRect(0, 0, sw, sh);
    wctx.drawImage(still, 0, 0);
    for (const d of big) drawRunner(wctx, d.x, d.y, d.r * d.grow, d.vy);
    // fog slowly comes back over streaks and wiped glass
    cctx.globalCompositeOperation = 'destination-out'; cctx.fillStyle = 'rgba(0,0,0,0.01)'; cctx.fillRect(0, 0, sw, sh);
    cctx.globalCompositeOperation = 'source-over';
  }

  // ---------- pointer: wipe the glass, hold a tear ----------
  let last = null, hover = null;
  const tearAt = (x, y) => tears.find(t => t.state === 'run' && Math.hypot(t.x - x, t.y - y) < t.r);
  function move(e) {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const t = tearAt(x, y);
    if (hover && hover !== t) hover.held = false;
    hover = t || null; if (t) t.held = true;
    canvas.style.cursor = t ? 'pointer' : 'crosshair';
    if (!t && last) { // a hand across the glass: clear the fog and the droplets
      for (const c of [cctx, sctx]) {
        c.globalCompositeOperation = c === cctx ? 'source-over' : 'destination-out';
        c.strokeStyle = 'rgba(255,255,255,1)'; c.lineCap = 'round'; c.lineWidth = (mobile ? 34 : 48) * SCALE;
        c.beginPath(); c.moveTo(last[0] * SCALE, last[1] * SCALE); c.lineTo(x * SCALE, y * SCALE); c.stroke();
        c.globalCompositeOperation = 'source-over';
      }
    }
    last = [x, y];
  }
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', move);
  canvas.addEventListener('pointerleave', () => { last = null; if (hover) hover.held = false; hover = null; });
  canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') { last = null; if (hover) hover.held = false; hover = null; } });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect(), t = tearAt(e.clientX - r.left, e.clientY - r.top);
    if (t) buttons[t.i].dispatchEvent(new Event('scene-open'));
  });

  // ---------- tears: drops like the others, with a photo inside ----------
  const tearR = () => (mobile ? Math.min(W * 0.1, 38) : Math.min(W * 0.034, 50));
  function stepTears(dt) {
    tears.forEach((t, k) => {
      if (progress < t.at - 0.02 && t.state !== 'wait') { t.state = 'wait'; t.mesh.visible = false; } // scrolled back: it can fall again
      if (t.state === 'wait' && progress >= t.at && progress < t.at + 0.3) {
        const col = (k * 0.37 + 0.13) % 1, r = tearR();
        Object.assign(t, { state: 'run', x: W * (0.14 + col * 0.72), y: Math.max(84 + r, H * (0.16 + (k % 3) * 0.09)), r, grow: 0,
          d: { x: 0, y: 0, r: r * SCALE * 0.62, vy: 0, stuck: 0.7, trail: 0, seed: k * 3.1, heavy: 1.25 } });
        t.d.x = t.x * SCALE; t.d.y = t.y * SCALE;
        t.mesh.visible = true;
      }
      if (t.state !== 'run') return;
      t.grow = Math.min(1, t.grow + dt * 3);
      const d = t.d;
      if (t.held) { d.vy = 0; d.stuck = Math.max(d.stuck, 0.25); }
      trace(d, slide(d, dt));
      // it swallows the raindrops it meets, and runs faster for it
      for (const b of big) if (!b.dead && Math.hypot(b.x - d.x, b.y - d.y) < d.r + b.r) { b.dead = true; d.stuck = 0; d.vy += 20 * SCALE; }
      t.x = d.x / SCALE; t.y = d.y / SCALE;
      if (t.y - t.r * 2 > H) { t.state = 'gone'; t.mesh.visible = false; } // off the bottom of the glass, like any other drop
      const s = t.r * 2 * (0.3 + 0.7 * t.grow), stretch = 1 + Math.min(0.2, d.vy / (d.r * 30));
      t.mesh.scale.set(s / Math.sqrt(stretch), s * stretch, 1); t.mesh.position.set(t.x, -t.y, 1);
      t.mat.uniforms.uLight.value = t.held ? 1 : 0;
    });
  }

  // ---------- loop ----------
  const readScroll = () => { const r = stage.getBoundingClientRect(); progress = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight))); };
  addEventListener('scroll', readScroll, { passive: true });
  addEventListener('resize', resize);
  let prev = performance.now(), running = false, raf = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    intensity = 0.35 + progress * 0.9;
    stepRain(dt); stepTears(dt);
    waterTex.needsUpdate = true; wipeTex.needsUpdate = true;
    uni.uDark.value = Math.max(0, (progress - 0.86) / 0.14) * 0.6;
    endEl.classList.toggle('is-on', progress > 0.86);
    renderer.render(scene, camera);
    raf = running ? requestAnimationFrame(frame) : 0;
  }
  new IntersectionObserver(([e]) => {
    running = e.isIntersecting;
    if (running && !raf) { prev = performance.now(); raf = requestAnimationFrame(frame); }
  }).observe(stage);
  resize(); readScroll();
  stage.classList.add('is-live');
}
