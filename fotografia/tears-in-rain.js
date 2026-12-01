// "Tears in rain": a fogged window over Warsaw at night. Hundreds of raindrops refract the city and hide nothing;
// six of them are tears, and inside each one is a photo. Hold a tear (pointer or finger) and it stops; let it go
// and it runs down the glass, melts into an ordinary drop and the photo is gone. Wiping the glass clears it for a while.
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
          vec3 inside = texture2D(uBg, cover(vUv - n * .09), .5).rgb * 1.08; // a lens: the city, sharp and upside down
          float spec = pow(max(0., dot(normalize(vec3(n.x, -n.y, w.b + .2)), normalize(vec3(-.35, .55, 1.)))), 28.);
          float rim = smoothstep(.55, .05, w.b);
          inside = mix(inside, inside * .35, rim) + spec * .55;
          col = mix(base, inside, smoothstep(.05, .5, w.a));
        }
        col *= 1. - uDark * .6;
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  scene.add(glass);

  // ---------- the six tears ----------
  const tearMat = (tex) => new THREE.ShaderMaterial({
    transparent: true, depthTest: false,
    uniforms: { uPhoto: { value: tex }, uAspect: { value: 1.5 }, uFade: { value: 0 }, uLight: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D uPhoto; uniform float uAspect, uFade, uLight; varying vec2 vUv;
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
        gl_FragColor = vec4(col, edge * (1. - uFade));
      }`,
  });
  const tears = buttons.map((b, i) => {
    const img = b.querySelector('img');
    const tex = loader.load(img.currentSrc || img.src); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = tearMat(tex);
    mat.uniforms.uAspect.value = +img.getAttribute('width') / +img.getAttribute('height');
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.visible = false; scene.add(mesh);
    return { i, mesh, mat, state: 'wait', x: 0, y: 0, r: 0, vy: 0, held: false, grow: 0, fade: 0, at: 0.05 + i * 0.12 };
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
    for (let k = 0; k < (W * H) / (mobile ? 700 : 520); k++) sprinkle();
    waterTex.dispose(); wipeTex.dispose(); // new canvas size: let three re-upload
  }
  const sprinkle = () => drawDrop(sctx, Math.random() * still.width, Math.random() * still.height, (0.6 + Math.random() ** 3 * 2.6) * SCALE * 2);

  function spawnBig() {
    const r = (2.5 + Math.random() ** 2 * 7) * SCALE * 2;
    big.push({ x: Math.random() * water.width, y: Math.random() * water.height * 0.9, r, vy: 0, stuck: 30 + Math.random() * 200, trail: 0 });
  }

  function stepRain(dt) {
    const sw = water.width, sh = water.height;
    if (Math.random() < intensity * 0.9) spawnBig();
    for (let k = 0; k < 6 * intensity; k++) sprinkle();
    sctx.globalCompositeOperation = 'destination-out';
    for (const d of big) {
      if (d.stuck > 0) { d.stuck -= dt * 60; continue; }
      // heavier drops slide; they stop and start, like real ones
      d.vy = Math.min(d.vy + (d.r / 6) * 0.06 * dt * 60, d.r * 0.5);
      if (Math.random() < 0.02) d.vy *= 0.2;
      d.y += d.vy * dt * 60; d.x += (Math.random() - 0.5) * 0.4;
      drawDrop(sctx, d.x, d.y, d.r * 0.9);                      // it eats the droplets on its way
      d.trail += d.vy;
      if (d.trail > d.r * 1.4 && d.r > 3) { d.trail = 0; trailDrops.push([d.x + (Math.random() - 0.5) * 2, d.y - d.r, d.r * (0.2 + Math.random() * 0.2)]); }
    }
    sctx.globalCompositeOperation = 'source-over';
    for (const t of trailDrops) drawDrop(sctx, ...t);
    trailDrops.length = 0;
    // merge drops that touch
    big.sort((a, b) => a.y - b.y);
    for (let a = 0; a < big.length; a++) for (let b = a + 1; b < Math.min(big.length, a + 12); b++) {
      const A = big[a], B = big[b];
      if (A.dead || B.dead) continue;
      if (Math.hypot(A.x - B.x, A.y - B.y) < (A.r + B.r) * 0.75) {
        const keep = A.r > B.r ? A : B, lose = keep === A ? B : A;
        keep.r = Math.cbrt(keep.r ** 3 + lose.r ** 3); keep.stuck = 0; lose.dead = true;
      }
    }
    big.forEach(d => { if (d.r > 9 * SCALE * 2) d.stuck = 0; }); // a drop too heavy to hold runs
    big = big.filter(d => !d.dead && d.y - d.r < sh && d.r < 15 * SCALE * 2);
    if (big.length > (mobile ? 90 : 160)) big.splice(0, big.length - (mobile ? 90 : 160));

    wctx.clearRect(0, 0, sw, sh);
    wctx.drawImage(still, 0, 0);
    for (const d of big) drawDrop(wctx, d.x, d.y, d.r, 1 + Math.min(0.3, d.vy / d.r));
    // fog slowly comes back where it was wiped
    cctx.globalCompositeOperation = 'destination-out'; cctx.fillStyle = 'rgba(0,0,0,0.012)'; cctx.fillRect(0, 0, sw, sh);
    cctx.globalCompositeOperation = 'source-over';
  }
  const trailDrops = [];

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

  // ---------- tears ----------
  const tearR = () => (mobile ? Math.min(W * 0.14, 54) : Math.min(W * 0.05, 76));
  function stepTears(dt) {
    tears.forEach((t, k) => {
      if (progress < t.at - 0.02 && t.state !== 'wait') { t.state = 'wait'; t.mesh.visible = false; } // scrolled back: it can fall again
      if (t.state === 'wait' && progress >= t.at && progress < t.at + 0.3) {
        const col = (k * 0.37 + 0.13) % 1;
        const r = tearR();
        Object.assign(t, { state: 'run', x: W * (0.14 + col * 0.72), y: Math.max(84 + r, H * (0.2 + (k % 3) * (mobile ? 0.17 : 0.1))), r, vy: 0, grow: 0, fade: 0, pause: 0.4 });
        t.mesh.visible = true;
      }
      if (t.state === 'run') {
        t.grow = Math.min(1, t.grow + dt * 1.6);
        if (!t.held) {
          if (t.pause > 0) t.pause -= dt;
          else { t.vy = Math.min(t.vy + dt * 110, mobile ? 190 : 240); if (Math.random() < 0.012) t.vy *= 0.25; t.y += t.vy * dt; } // stop and go, like a real drop
        } else t.vy = 0;
        // past the lower part of the window, or long after its turn, a tear becomes rain
        if (t.y > H * 0.86 || progress > t.at + 0.24) { t.state = 'melt'; }
      }
      if (t.state === 'melt') {
        t.fade = Math.min(1, t.fade + dt * 0.9); t.y += 30 * dt;
        if (t.fade >= 1) { t.state = 'gone'; t.mesh.visible = false; big.push({ x: t.x * SCALE, y: t.y * SCALE, r: t.r * 0.32 * SCALE * 2, vy: 2, stuck: 0, trail: 0 }); }
      }
      if (t.mesh.visible) {
        const s = t.r * 2 * (0.6 + 0.4 * t.grow) * (1 - t.fade * 0.4), stretch = 1 + Math.min(0.12, t.vy / 400);
        t.mesh.scale.set(s, s * stretch, 1); t.mesh.position.set(t.x, -t.y, 1);
        t.mat.uniforms.uFade.value = t.fade; t.mat.uniforms.uLight.value = t.held ? 1 : 0;
      }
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
