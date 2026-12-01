// Home and photography page behaviour — vanilla, no dependencies.
document.documentElement.classList.add('js');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const pad = (n) => String(n).padStart(2, '0');

/* ── Theme (negative / print) ── */
document.querySelector('.theme-btn')?.addEventListener('click', () => {
  const dark = document.documentElement.classList.toggle('dark');
  localStorage.theme = dark ? 'dark' : 'light';
});

/* ── Nav: solid after the hero, mobile menu ── */
const nav = document.querySelector('.nav');
const hero = document.querySelector('.hero');
const more = document.querySelector('.shot-more'); // last frame of the home roll: the way to the photography page
if (hero) new IntersectionObserver(([e]) => nav.classList.toggle('is-solid', !e.isIntersecting), { rootMargin: '-80px 0px 0px' }).observe(hero);
const menuBtn = document.querySelector('.menu-btn');
const setMenu = (open) => { nav.classList.toggle('is-open', open); menuBtn.setAttribute('aria-expanded', open); };
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
nav.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

if (hero) {
  /* ── Hero: shutter + iris + HUD ── */
  const frames = [...hero.querySelectorAll('.frame')];
  const hud = {
    place: hero.querySelector('.hud-place'),
    coords: hero.querySelector('.hud-coords'),
    exif: hero.querySelector('.hud-exif'),
  };
  const shutterBtn = hero.querySelector('.shutter');
  let current = 0, busy = false, timer, manual = 0;

  const load = (img) => { if (img.dataset.srcset) { img.srcset = img.dataset.srcset; delete img.dataset.srcset; } };
  function showHud(i) {
    const d = frames[i].dataset;
    hud.place.textContent = d.place;
    hud.coords.textContent = d.coords;
    hud.exif.textContent = d.exif;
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
      busy = false; // the next shot may close the iris while this one is still opening
    }, reduced ? 0 : 140);
  }

  // Shots taken by hand (not autoplay): the third one opens the photography page
  function handShot(x, y) {
    if (busy) return;
    shoot(x, y);
    if (++manual >= 3 && more) { setTimeout(() => { location.href = more.href; }, reduced ? 0 : 140); return; }
    autoplay();
    if (manual === 2 && more) shutterBtn.setAttribute('aria-label', more.textContent.trim());
  }

  function autoplay() {
    clearInterval(timer);
    if (!reduced) timer = setInterval(() => { if (!document.hidden) shoot(); }, 7000);
  }
  shutterBtn.addEventListener('click', () => handShot());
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
      handShot(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
    });
  }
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

/* ── Journey: the line follows the scroll, each dot fills when the line reaches it ── */
const timeline = document.querySelector('.timeline');
if (timeline) {
  const steps = [...timeline.querySelectorAll('.step')];
  let raf = 0;
  const draw = () => {
    raf = 0;
    const r = timeline.getBoundingClientRect(), top = r.top + 8, len = r.height - 16; // line inset .5rem
    const p = reduced ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.6 - top) / len));
    timeline.style.setProperty('--progress', p);
    const end = top + p * len; // where the coloured line stops, in viewport px
    steps.forEach(s => s.classList.toggle('is-reached', s.getBoundingClientRect().top + 12 <= end + 1)); // dot centre: .4rem + 6px
  };
  addEventListener('scroll', () => { raf ||= requestAnimationFrame(draw); }, { passive: true });
  addEventListener('resize', draw);
  draw();
}

/* ── Film strip (home): two winds, then the next one opens the photography page ── */
if (more) {
  const strip = more.closest('.strip');
  const nextBtn = document.querySelector('[data-strip="1"]');
  const nextLabel = nextBtn.getAttribute('aria-label');
  let winds = 0;
  const atEnd = () => strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 8;
  document.querySelectorAll('[data-strip]').forEach(b => b.addEventListener('click', () => {
    const dir = Number(b.dataset.strip);
    if (dir > 0 && (winds >= 2 || atEnd())) { location.href = more.href; return; }
    winds = Math.max(0, winds + dir);
    strip.scrollBy({ left: dir * strip.clientWidth * 0.8 });
    nextBtn.setAttribute('aria-label', winds >= 2 ? more.textContent.trim() : nextLabel);
  }));
}

/* ── Lightbox: opens from the frame, swipes, keeps the count ── */
const box = document.querySelector('.lightbox');
const allShots = [...document.querySelectorAll('button.shot')];
if (box && allShots.length) {
  let shots = allShots; // the roll being viewed: the lightbox pages within one strip or project
  const img = box.querySelector('img');
  const chrome = box.querySelectorAll('figcaption, .lb-nav, .lightbox-close');
  const ease = 'cubic-bezier(.2, .8, .2, 1)'; // close to a critically damped spring: no overshoot
  const dim = 'rgba(7, 8, 15, 0)';
  let open = 0, closing = false, drag = null, fromScene = false; // fromScene: opened by a 3D scene, the page stays where it is

  // Size the frame from the thumbnail's ratio, so swapping in the full-size file never resizes it.
  function size() {
    const t = shots[open].querySelector('img'), r = t.naturalWidth / t.naturalHeight || 1.5;
    const w = Math.min(innerWidth * 0.94, innerHeight * 0.82 * r);
    img.style.width = w + 'px'; img.style.height = w / r + 'px';
  }
  function fill(i) {
    open = (i + shots.length) % shots.length;
    const s = shots[open], thumb = s.querySelector('img');
    img.src = thumb.currentSrc || thumb.src; // shows at once: the thumbnail is already decoded
    img.alt = thumb.alt;
    size();
    const full = new Image();
    full.src = s.dataset.full;
    full.decode().then(() => { if (shots[open] === s) img.src = full.src; }).catch(() => {});
    box.querySelector('.lb-count').textContent = `${pad(open + 1)} / ${pad(shots.length)}`;
    box.querySelector('.lb-place').textContent = s.dataset.place;
    box.querySelector('.lb-exif').textContent = s.dataset.exif;
    [open + 1, open - 1].forEach(j => { new Image().src = shots[(j + shots.length) % shots.length].dataset.full; });
    if (!fromScene) s.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' }); // the frame waits where you'll land on close
  }
  // FLIP: the transform that puts the big image exactly over the frame on the page
  function overFrame() {
    const a = shots[open].querySelector('img').getBoundingClientRect(), b = img.getBoundingClientRect();
    return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`;
  }
  function onScreen() {
    const r = shots[open].getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  }
  function openAt(i) {
    fill(i);
    box.showModal();
    if (reduced || fromScene || !onScreen()) { // no frame on screen to grow out of
      box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced ? 150 : 260 });
      return;
    }
    box.animate([{ backgroundColor: dim }, {}], { duration: 380, easing: ease });
    img.animate([{ transform: overFrame() }, { transform: 'none' }], { duration: 440, easing: ease });
    img.animate([{ filter: 'brightness(2.2) contrast(.4) blur(6px)' }, { filter: 'none' }], { duration: 1100, easing: ease }); // develops once, on opening
    chrome.forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 160, easing: ease, fill: 'backwards' }));
  }
  async function close() {
    if (closing) return;
    closing = true;
    if (reduced) await box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }).finished;
    else {
      const out = [
        box.animate([{}, { backgroundColor: dim }], { duration: 320, easing: ease, fill: 'forwards' }),
        ...[...chrome].map(el => el.animate([{}, { opacity: 0 }], { duration: 150, fill: 'forwards' })),
        onScreen() && !fromScene // back into its frame, the way it came; a fade when the frame is off screen
          ? img.animate([{ transform: 'none' }, { transform: overFrame() }], { duration: 360, easing: ease, fill: 'forwards' })
          : img.animate([{}, { opacity: 0 }], { duration: 200, fill: 'forwards' }),
      ];
      await Promise.all(out.map(a => a.finished));
    }
    box.close();
    fromScene = false;
    box.getAnimations({ subtree: true }).forEach(a => a.cancel());
    closing = false;
  }
  function go(dir) {
    img.getAnimations().forEach(a => a.cancel());
    fill(open + dir);
    if (reduced) img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    else img.animate([{ transform: `translateX(${dir * 60}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: ease });
  }

  allShots.forEach(s => {
    const show = (scene) => {
      shots = [...(s.closest('[data-roll]') || s.parentElement).querySelectorAll('button.shot')];
      fromScene = scene;
      openAt(shots.indexOf(s));
    };
    s.addEventListener('click', () => show(false));
    s.addEventListener('scene-open', () => show(true)); // dispatched by a project's 3D scene
  });
  box.querySelector('.lightbox-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', () => go(-1));
  box.querySelector('.lb-next').addEventListener('click', () => go(1));
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Esc animates too
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  });
  addEventListener('resize', () => { if (box.open) size(); });

  // Swipe: the photo follows the finger 1:1; release velocity is projected forward
  // (Apple's decay, rate .998) to decide between the next photo and springing back.
  img.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, dx: 0, live: false, hist: [[e.timeStamp, e.clientX]] };
    img.setPointerCapture(e.pointerId);
  });
  img.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.live && Math.abs(dx) < 10) return; // 10px of hysteresis before it commits to a swipe
    drag.live = true;
    drag.dx = dx;
    drag.hist.push([e.timeStamp, e.clientX]);
    if (drag.hist.length > 5) drag.hist.shift();
    if (!reduced) img.style.transform = `translateX(${dx}px)`;
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.live) return;
    const [t0, x0] = d.hist[0], [t1, x1] = d.hist[d.hist.length - 1];
    const v = t1 > t0 ? (x1 - x0) / (t1 - t0) * 1000 : 0; // px/s
    const projected = d.dx + (v / 1000) * 0.998 / (1 - 0.998);
    const w = img.getBoundingClientRect().width;
    img.style.transform = '';
    if (Math.abs(projected) > w * 0.35) {
      const dir = projected < 0 ? 1 : -1;
      if (reduced) return go(dir);
      img.animate([{ transform: `translateX(${d.dx}px)` }, { transform: `translateX(${-dir * w}px)`, opacity: 0 }],
        { duration: 180, easing: 'ease-in', fill: 'forwards' }).finished.then(() => go(dir));
    } else if (!reduced) {
      img.animate([{ transform: `translateX(${d.dx}px)` }, { transform: 'none' }], { duration: 320, easing: ease });
    }
  };
  img.addEventListener('pointerup', release);
  img.addEventListener('pointercancel', release);
}

/* ── Contact form: send with fetch and announce the result ── */
// Without JS the form still posts straight to Formspree. The submit event only fires once native validation passes.
const form = document.querySelector('.form');
if (form) {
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
}
