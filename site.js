// Home page behaviour — vanilla, no dependencies.
document.documentElement.classList.add('js');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ── Theme (negative / print) ── */
document.querySelector('.theme-btn')?.addEventListener('click', () => {
  const dark = document.documentElement.classList.toggle('dark');
  localStorage.theme = dark ? 'dark' : 'light';
});

/* ── Nav: solid after the hero, mobile menu ── */
const nav = document.querySelector('.nav');
const hero = document.querySelector('.hero');
new IntersectionObserver(([e]) => nav.classList.toggle('is-solid', !e.isIntersecting), { rootMargin: '-80px 0px 0px' }).observe(hero);
const menuBtn = document.querySelector('.menu-btn');
const setMenu = (open) => { nav.classList.toggle('is-open', open); menuBtn.setAttribute('aria-expanded', open); };
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
nav.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

/* ── Hero: shutter + iris + HUD ── */
const frames = [...hero.querySelectorAll('.frame')];
const hud = {
  place: hero.querySelector('.hud-place'),
  coords: hero.querySelector('.hud-coords'),
  exif: hero.querySelector('.hud-exif'),
  count: hero.querySelector('.shutter-count'),
};
const shutterBtn = hero.querySelector('.shutter');
const shutterLabel = shutterBtn.getAttribute('aria-label');
let current = 0, busy = false, timer;

const load = (img) => { if (img.dataset.srcset) { img.srcset = img.dataset.srcset; delete img.dataset.srcset; } };
const pad = (n) => String(n).padStart(2, '0');
function showHud(i) {
  const d = frames[i].dataset;
  hud.place.textContent = d.place;
  hud.coords.textContent = d.coords;
  hud.exif.textContent = d.exif;
  hud.count.textContent = `${pad(i + 1)} / ${pad(frames.length)}`;
  shutterBtn.setAttribute('aria-label', `${shutterLabel} (${hud.count.textContent})`); // the name must contain the visible count
}

function shoot(x = 50, y = 50) {
  if (busy) return;
  busy = true;
  const next = (current + 1) % frames.length;
  load(frames[next]);
  load(frames[(next + 1) % frames.length]); // preload one ahead
  hero.style.setProperty('--ix', x + '%');
  hero.style.setProperty('--iy', y + '%');
  hero.classList.remove('is-opening');
  hero.classList.add('is-shooting');
  setTimeout(() => {
    frames[current].classList.remove('is-on');
    frames[next].classList.add('is-on');
    current = next;
    showHud(current);
    hero.classList.add('is-opening');
    hero.classList.remove('is-shooting');
    setTimeout(() => { busy = false; }, 700);
  }, reduced ? 0 : 340);
}

function autoplay() {
  clearInterval(timer);
  if (!reduced) timer = setInterval(() => { if (!document.hidden) shoot(); }, 7000);
}
shutterBtn.addEventListener('click', () => { shoot(); autoplay(); });
showHud(0);
load(frames[1]);
autoplay();

/* Reticle + parallax + variable-width name, desktop only */
if (finePointer && !reduced) {
  const reticle = hero.querySelector('.reticle');
  const name = hero.querySelector('.hero-name');
  let tx = 0, ty = 0, rx = 0, ry = 0, raf = 0, lockTimer;
  const tick = () => {
    rx += (tx - rx) * 0.22; ry += (ty - ry) * 0.22;
    reticle.style.setProperty('--rx', rx + 'px');
    reticle.style.setProperty('--ry', ry + 'px');
    raf = Math.abs(tx - rx) + Math.abs(ty - ry) > 0.5 ? requestAnimationFrame(tick) : 0;
  };
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    tx = e.clientX - r.left; ty = e.clientY - r.top;
    hero.classList.add('has-pointer');
    hero.classList.remove('is-locked');
    clearTimeout(lockTimer);
    lockTimer = setTimeout(() => hero.classList.add('is-locked'), 380);
    if (!raf) raf = requestAnimationFrame(tick);
    const nx = tx / r.width - 0.5, ny = ty / r.height - 0.5;
    frames[current].style.setProperty('--px', (-nx * 22) + 'px');
    frames[current].style.setProperty('--py', (-ny * 16) + 'px');
    name.style.setProperty('--wdth', Math.round(62 + (tx / r.width) * 48)); // 62 → 110
  });
  hero.addEventListener('pointerleave', () => hero.classList.remove('has-pointer', 'is-locked'));
  // Click anywhere on the photo = take the shot from that point
  hero.addEventListener('click', (e) => {
    if (e.target.closest('a, button')) return;
    const r = hero.getBoundingClientRect();
    shoot(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
    autoplay();
  });
}

/* ── Buttons: fill grows from where the pointer enters ── */
document.querySelectorAll('.btn').forEach(b => b.addEventListener('pointerenter', (e) => {
  const r = b.getBoundingClientRect();
  b.style.setProperty('--mx', (e.clientX - r.left) + 'px');
  b.style.setProperty('--my', (e.clientY - r.top) + 'px');
}));

/* ── Project visuals: 3D tilt toward the pointer ── */
if (finePointer && !reduced) document.querySelectorAll('.project-visual').forEach(v => {
  const stage = v.querySelector('.stage');
  v.addEventListener('pointermove', (e) => {
    const r = v.getBoundingClientRect();
    stage.style.setProperty('--ty', ((e.clientX - r.left) / r.width - 0.5) * 10 + 'deg');
    stage.style.setProperty('--tx', -((e.clientY - r.top) / r.height - 0.5) * 8 + 'deg');
  });
  v.addEventListener('pointerleave', () => { stage.style.setProperty('--tx', '0deg'); stage.style.setProperty('--ty', '0deg'); });
});

/* ── Reveal (film advance) ── */
// Observe the parent: Chrome counts the child's clip-path, so a fully clipped
// element would never report as intersecting.
const io = new IntersectionObserver((entries) => entries.forEach(e => {
  if (e.isIntersecting) { e.target.querySelector('.reveal').classList.add('in-view'); io.unobserve(e.target); }
}), { threshold: 0.2 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el.parentElement));

/* ── Project visuals: screens fan out while on screen ── */
// Fully visible, or — when the card is taller than the viewport (landscape phone) — filling it.
// 0.98, not 1: subpixel rounding, plus slack for the 1% threshold steps (works while card ≤ 2× viewport).
const pio = new IntersectionObserver((entries) => entries.forEach(e => {
  const fits = Math.min(e.boundingClientRect.height, e.rootBounds.height);
  e.target.classList.toggle('in-view', e.isIntersecting && e.intersectionRect.height >= fits * 0.98);
}), { threshold: Array.from({ length: 101 }, (_, i) => i / 100) });
document.querySelectorAll('.project-visual').forEach(v => pio.observe(v));

/* ── Film strip + lightbox ── */
const strip = document.querySelector('.strip');
document.querySelectorAll('[data-strip]').forEach(b => b.addEventListener('click', () => {
  strip.scrollBy({ left: Number(b.dataset.strip) * strip.clientWidth * 0.8 });
}));
const box = document.querySelector('.lightbox');
const boxImg = box.querySelector('img');
const shots = [...strip.querySelectorAll('.shot')];
let open = 0;
function show(i) {
  open = (i + shots.length) % shots.length;
  const s = shots[open], img = s.querySelector('img');
  boxImg.src = s.dataset.full;
  boxImg.alt = img.alt;
  box.querySelector('.lb-place').textContent = s.dataset.place;
  box.querySelector('.lb-exif').textContent = s.dataset.exif;
}
shots.forEach((s, i) => s.addEventListener('click', () => { show(i); box.showModal(); }));
box.querySelector('.lightbox-close').addEventListener('click', () => box.close());
box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
box.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') show(open + 1);
  if (e.key === 'ArrowLeft') show(open - 1);
});

/* ── Contact form: send with fetch and announce the result ── */
// Without JS the form still posts straight to Formspree. The submit event only fires once native validation passes.
const form = document.querySelector('.form');
const formStatus = form.querySelector('.form-status');
const formText = document.documentElement.lang === 'it'
  ? { sending: 'Invio in corso…', ok: 'Messaggio inviato, grazie! Ti rispondo il prima possibile.', err: 'Invio non riuscito. Riprova tra poco o scrivimi a info@claudiosantoro.dev.' }
  : { sending: 'Sending…', ok: 'Message sent, thank you! I’ll get back to you soon.', err: 'Sending failed. Try again shortly or email me at info@claudiosantoro.dev.' };
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  formStatus.className = 'form-status';
  formStatus.textContent = formText.sending;
  try {
    const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    form.reset();
    formStatus.classList.add('is-ok');
    formStatus.textContent = formText.ok;
  } catch {
    formStatus.classList.add('is-err');
    formStatus.textContent = formText.err;
  } finally {
    btn.disabled = false;
  }
});
