// "Vorrei sapere": the photos start boxed in the windows of an apartment block, where no horizon shows.
// Scrolling, the walls come down, the windows open and every photo lines up on one shared horizon,
// travelling sideways with a line of Celentano's lyric in each gap; the last photo opens to the whole screen.
// The block itself is a 3D scene (vorrei-sapere-palazzo.js); without WebGL a flat facade of panes stands in.
const stage = document.getElementById('stage');
const sticky = stage.querySelector('.vs-sticky');
const facade = stage.querySelector('.vs-facade');
const ground = stage.querySelector('.vs-ground');
const horizon = stage.querySelector('.vs-horizon');
const wins = [...stage.querySelectorAll('.vs-win')];
const lines = [...stage.querySelectorAll('.vs-line')];
const buttons = [...document.querySelectorAll('.sp-roll button.shot')];
const ratio = wins.map(w => { const i = w.querySelector('img'); return +i.getAttribute('width') / +i.getAttribute('height'); });
const hz = wins.map(w => +w.dataset.h); // where the horizon sits in each photo, 0 = top
const canvas = stage.querySelector('.vs-canvas');
const isPhone = matchMedia('(max-width: 760px)').matches;
let building = null;
try {
  const v = new URL(import.meta.url).search; // same version as this file
  const { createBuilding } = await import(new URL('vorrei-sapere-palazzo.js' + v, import.meta.url));
  building = createBuilding(canvas, { mobile: isPhone, photos: wins.length });
} catch { canvas.remove(); }
// the timeline: still block, cracks, the fall, photos freed onto the horizon, the horizon, the last photo
const CRACK = [0.05, 0.11], FALL = [0.11, 0.3], OPEN = [0.17, 0.34], TRAVEL = [0.34, 0.88], LAST = [0.88, 0.99];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const span = (p, a, b) => clamp((p - a) / (b - a));
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outExpo = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

// deterministic "random": the same block every visit
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

let L = null, target = 0, p = 0, raf = 0, running = false;

function layout() {
  const vw = sticky.clientWidth, vh = sticky.clientHeight, mobile = vw < 761;
  const top = 72, bottom = vh * (mobile ? 0.8 : 0.78), pad = mobile ? 14 : Math.max(24, vw * 0.04);
  const C = mobile ? 4 : 8, R = mobile ? 7 : 5;
  const cw = (vw - pad * 2) / C, ch = (bottom - top) / R;
  const ww = cw * (mobile ? 0.5 : 0.42), wh = ch * 0.64; // narrow windows: never wide enough for a horizon

  // which cells hold the photos: spread over the block, the same every visit
  seed = 7;
  const cells = [...Array(C * R).keys()].map(i => ({ i, k: rnd() })).sort((a, b) => a.k - b.k).slice(0, wins.length).map(c => c.i).sort((a, b) => a - b);

  facade.replaceChildren();
  seed = 11;
  const others = [];
  const rects = building ? building.frame(vw, vh) : null;
  facade.hidden = !!building;
  for (let i = 0; i < (building ? 0 : C * R); i++) {
    const col = i % C, row = Math.floor(i / C);
    const x = pad + col * cw + (cw - ww) / 2, y = top + row * ch + (ch - wh) / 2;
    if (cells.includes(i)) continue;
    const el = document.createElement('div');
    el.className = 'vs-pane' + (rnd() < 0.34 ? ' is-lit' : '');
    el.style.cssText = `left:${x}px;top:${y}px;width:${ww}px;height:${wh}px`;
    facade.append(el);
    others.push({ el, row, delay: (R - 1 - row) / R * 0.45 + rnd() * 0.12, spin: (rnd() - 0.5) * 24, drift: (rnd() - 0.5) * 60 });
  }

  // the strip every photo lands in, horizons on one line
  const H = mobile ? Math.min(vh * 0.36, (vw * 0.82) / Math.max(...ratio)) : Math.min(vh * 0.6, vw * 0.4); // a phone sees one whole photo at a time
  const gap = mobile ? vw * 0.64 : Math.max(vw * 0.26, 300);
  const hy = vh * 0.52;
  let x = 0;
  const strip = wins.map((w, i) => {
    const W = H * ratio[i], s = { x, y: hy - hz[i] * H, W };
    x += W + gap;
    return s;
  });
  const centers = strip.map(s => s.x + s.W / 2);

  wins.forEach((w, i) => {
    const cell = cells[i], col = cell % C, row = Math.floor(cell / C);
    w.style.width = strip[i].W + 'px'; w.style.height = H + 'px';
    w._box = rects ? { cx: rects[i].cx, cy: rects[i].cy, ww: rects[i].w, wh: rects[i].h } : { cx: pad + col * cw + cw / 2, cy: top + row * ch + ch / 2, ww, wh };
  });
  lines.forEach((l, i) => { l._x = strip[i].x + strip[i].W + gap / 2; });
  horizon.style.top = hy + 'px';
  facade.style.setProperty('--floor', ch + 'px');
  facade.style.setProperty('--top', top + 'px');
  L = { vw, vh, H, hy, strip, centers, others, mobile };
}

function render() {
  const { vw, vh, H, hy, strip, centers, others } = L;
  const b = inOut(span(p, ...OPEN));            // the windows let the photos go
  const c = span(p, ...TRAVEL);                 // travel along the horizon
  const d = inOut(span(p, ...LAST));            // the last photo takes the whole screen
  if (building) {
    const fade = 1 - span(p, 0.29, 0.37);
    canvas.style.opacity = String(fade);
    if (fade > 0) building.render(span(p, ...CRACK), span(p, ...FALL) * building.duration, performance.now());
  }
  const travel = lerp(centers[0], centers[centers.length - 1], c) - vw / 2; // linear: every photo gets the same time

  facade.style.setProperty('--wall', String(1 - span(b, 0.25, 0.9)));
  others.forEach(o => {
    const t = clamp((b - o.delay) / 0.45);
    const fall = t * t; // gravity
    o.el.style.transform = `translate(${o.drift * fall}px, ${fall * vh * 1.1}px) rotate(${o.spin * fall}deg)`;
    o.el.style.opacity = String(1 - span(t, 0.6, 1));
  });
  ground.style.opacity = String(1 - span(p, 0.1, 0.16));
  horizon.style.transform = `scaleX(${outExpo(span(b, 0.5, 1))})`;
  horizon.style.opacity = String(1 - d);

  const last = wins.length - 1;
  wins.forEach((w, i) => {
    const s = strip[i], W = s.W;
    // A: centred on its window cell, clipped to the narrow pane
    const ax = w._box.cx - W / 2, ay = w._box.cy - H / 2;
    // C: on the shared horizon
    const cx = s.x - travel, cy = s.y;
    let x = lerp(ax, cx, b), y = lerp(ay, cy, b), sc = 1, op = 1;
    const ix = lerp((W - w._box.ww) / 2, 0, b), iy = lerp((H - w._box.wh) / 2, 0, b);
    if (i === last && d > 0) { // cover the viewport, horizon kept on the line as long as it can
      const k = Math.max(vw / W, vh / H);
      const tx = (vw - W * k) / 2, ty = clamp(hy - hz[i] * H * k, vh - H * k, 0);
      x = lerp(x, tx, d); y = lerp(y, ty, d); sc = lerp(1, k, d);
    } else if (d > 0) op = 1 - d;
    w.style.transform = `translate(${x}px, ${y}px) scale(${sc})`;
    w.style.clipPath = `inset(${iy}px ${ix}px ${iy}px ${ix}px)`;
    // with the 3D block the photos are not in it: they rise out of the dust where their windows were
    w.style.opacity = String(op * (building ? span(b, 0, 0.35) : 1));
  });

  lines.forEach((l) => {
    const x = l._x - travel;
    const near = 1 - clamp(Math.abs(x - vw / 2) / (vw * 0.55));
    l.style.transform = `translate(${x}px, ${hy}px) translate(-50%, calc(-100% - 14px))`;
    l.style.opacity = String(near * span(b, 0.7, 1) * (1 - d));
  });
}

function frame() {
  raf = 0;
  p += (target - p) * 0.14; // a little inertia, the block has weight
  render();
  // keep drawing while the block is on screen (televisions flicker, the block shivers), else only while moving
  if (running && (Math.abs(target - p) > 0.0004 || (building && p < 0.37))) raf = requestAnimationFrame(frame);
}
function readScroll() {
  const r = stage.getBoundingClientRect();
  target = clamp(-r.top / (r.height - innerHeight));
  if (running && !raf) raf = requestAnimationFrame(frame);
}

wins.forEach((w, i) => w.addEventListener('click', () => buttons[i]?.dispatchEvent(new Event('scene-open'))));
addEventListener('scroll', readScroll, { passive: true });
addEventListener('resize', () => { layout(); render(); });
new IntersectionObserver(([e]) => { running = e.isIntersecting; if (running) readScroll(); }).observe(stage);
layout(); readScroll(); p = target; render();
stage.classList.add('is-live');
