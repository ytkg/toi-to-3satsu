(() => {
  const mast = document.querySelector('.mast');
  if (!mast) return;
  const root = document.documentElement;
  const position = () => Math.max(0, Math.min(window.scrollY, root.scrollHeight - window.innerHeight));
  let height = mast.offsetHeight;
  let last = position();
  const reset = () => {
    height = mast.offsetHeight;
    root.style.setProperty('--mast-height', `${height}px`);
    last = position();
    mast.classList.toggle('is-tucked', last > height);
  };
  reset();
  root.classList.add('mast-scroll');
  window.addEventListener('scroll', () => {
    const y = position();
    if (y <= height) {
      mast.classList.remove('is-tucked');
    } else {
      // Let a few pixels of touch motion settle before reversing the header.
      if (Math.abs(y - last) < 10) return;
      mast.classList.toggle('is-tucked', y > last);
    }
    last = y;
  }, { passive: true });
  window.addEventListener('resize', reset);
  window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
})();
