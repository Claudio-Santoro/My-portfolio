// Gallery videos play while on screen and pause off it (a scrolled-away gallery item counts as off).
// Reduced motion: no autoplay, the controls are there.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver(entries => entries.forEach(e =>
    e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()
  ), { threshold: 0.6 });
  document.querySelectorAll('.gallery video').forEach(v => io.observe(v));
}
