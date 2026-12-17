(() => {
  const mast = document.querySelector('.mast');
  if (!mast) return;
  const root = document.documentElement;
  const position = () => Math.max(0, Math.min(window.scrollY, root.scrollHeight - window.innerHeight));
  let height;
  let edge;
  let tucked;
  let pending = false;
  const setTucked = next => {
    if (next === tucked) return;
    tucked = next;
    mast.classList.toggle('is-tucked', next);
  };
  const measure = () => {
    const next = mast.offsetHeight;
    if (next === height) return;
    height = next;
    root.style.setProperty('--mast-height', `${height}px`);
  };
  const reset = () => {
    measure();
    edge = position();
    setTucked(edge > height);
  };
  reset();
  root.classList.add('mast-scroll');
  window.addEventListener('scroll', () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const y = position();
      if (y <= height) {
        setTucked(false);
        edge = y;
      } else if (tucked ? edge - y >= 14 : y - Math.max(edge, height) >= 56) {
        setTucked(!tucked);
        edge = y;
      } else {
        edge = tucked ? Math.max(edge, y) : Math.min(edge, y);
      }
    });
  }, { passive: true });
  // The mobile browser toolbar resizes the viewport during a swipe, not the mast.
  new ResizeObserver(measure).observe(mast);
  window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
})();
