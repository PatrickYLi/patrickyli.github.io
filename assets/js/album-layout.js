(() => {
  const modes = document.querySelector('.album-modes');
  const sequence = document.querySelector('.photo-sequence');
  if (!modes || !sequence) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const prints = Array.from(sequence.querySelectorAll('.album-print img'), image => ({
    image, frame: image.closest('.album-print'), sizes: image.sizes
  }));
  const buttons = modes.querySelectorAll('button');
  const sheetSizes = '(max-width: 600px) 31vw, (max-width: 1024px) 24vw, (max-width: 1264px) 19vw, 210px';
  let pinned;
  let transition;

  const safeY = y => Math.max(modes.offsetHeight + 32, Math.min(y, window.innerHeight - 32));

  function visiblePrint() {
    const top = modes.getBoundingClientRect().bottom;
    // Focusing a sticky control can scroll the document before its click fires.
    // Keep an explicitly viewed frame in place until the reader browses elsewhere.
    if (pinned) return pinned;
    if (sequence.getBoundingClientRect().top >= top) return null;
    const middle = (top + window.innerHeight) / 2;
    let nearest;
    let distance = Infinity;
    for (const print of prints) {
      // Read the fixed-size frame, never force painting its lazy image.
      const rect = print.frame.getBoundingClientRect();
      if (rect.top > window.innerHeight) break;
      if (rect.bottom <= top) continue;
      const y = (rect.top + rect.bottom) / 2;
      const offset = Math.abs(y - middle);
      if (offset < distance) {
        distance = offset;
        nearest = {print, y: safeY(y)};
      }
    }
    return nearest;
  }

  function changeMode(selected) {
    if (selected.getAttribute('aria-pressed') === 'true') return;
    const opacity = transition?.playState === 'running' ? getComputedStyle(sequence).opacity : .45;
    transition?.cancel();
    const current = visiblePrint();
    const contact = selected.dataset.mode === 'contact';
    for (const button of buttons) button.setAttribute('aria-pressed', String(button === selected));
    // Keep one ordered set of links. Native lazy loading and content-visibility
    // decode and paint nearby rows as the reader reaches them.
    sequence.classList.toggle('contact-sheet', contact);
    for (const {image, sizes} of prints) image.sizes = contact ? sheetSizes : sizes;
    if (current) {
      const rect = current.print.frame.getBoundingClientRect();
      const destination = window.scrollY + (rect.top + rect.bottom) / 2 - current.y;
      const restore = () => window.scrollTo({top: destination, behavior: 'instant'});
      restore();
      pinned = current;
      // Some browsers clamp the old scroll offset when the long sequence shrinks.
      if (contact) requestAnimationFrame(() => {
        if (pinned === current && sequence.classList.contains('contact-sheet')) restore();
      });
    }
    if (!motion.matches && sequence.animate) {
      transition = sequence.animate([
        {opacity, transform: 'translateY(6px)'},
        {opacity: 1, transform: 'translateY(0)'}
      ], {duration: 280, easing: getComputedStyle(sequence).getPropertyValue('--ease-out').trim()});
    }
  }

  for (const button of buttons) button.addEventListener('click', () => changeMode(button));
  sequence.addEventListener('viewer-close', event => {
    const print = prints.find(print => event.target.contains(print.frame));
    if (!print) return;
    const rect = print.frame.getBoundingClientRect();
    const center = (rect.top + rect.bottom) / 2;
    pinned = {print, y: safeY(center)};
  });
  const unpin = () => { pinned = null; };
  window.addEventListener('wheel', unpin, {passive: true});
  window.addEventListener('touchmove', unpin, {passive: true});
  window.addEventListener('resize', unpin);
  window.addEventListener('pointerdown', event => {
    if (!modes.contains(event.target)) unpin();
  });
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key) ||
        (event.key === ' ' && !modes.contains(event.target))) unpin();
  });
  motion.addEventListener('change', () => { if (motion.matches) transition?.cancel(); });
  modes.hidden = false;
})();
