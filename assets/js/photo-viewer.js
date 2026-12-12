(() => {
  const dialog = document.querySelector('.photo-viewer');
  if (!dialog || !dialog.showModal) return;

  const title = dialog.querySelector('#viewer-title');
  const image = dialog.querySelector('.viewer-image');
  const caption = dialog.querySelector('.viewer-caption');
  const counter = dialog.querySelector('.viewer-counter');
  const controls = dialog.querySelector('.viewer-controls');
  const figure = dialog.querySelector('figure');
  let links = [];
  let position = 0;
  let opener;
  let touch;

  function show(index) {
    position = (index + links.length) % links.length;
    const link = links[position];
    const description = link.querySelector('img').alt;
    image.alt = description;
    // Links in a template resolve against its inert document, so read the relative path.
    image.src = link.getAttribute('href');
    caption.textContent = description;
    counter.textContent = links.length > 1 ? (position + 1) + ' / ' + links.length : '';
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target.closest('a[data-photo-id], a[data-graphic]');
    if (!target || dialog.open) return;
    const album = target.closest('[data-album-title]');
    // The manifest, unlike the shuffled collage, always contains every frame in album order.
    const source = album?.querySelector('.collage-photos')?.content || album;
    links = source ? Array.from(source.querySelectorAll('a[data-photo-id]')) : [target];
    const index = links.findIndex(link => link.dataset.photoId === target.dataset.photoId);
    if (index < 0) return;

    event.preventDefault();
    opener = target;
    title.textContent = album?.dataset.albumTitle || 'Graphical abstract';
    controls.hidden = links.length < 2;
    show(index);
    opener.dispatchEvent(new Event('viewer-open', {bubbles: true}));
    document.documentElement.classList.add('viewer-is-open');
    dialog.showModal();
  });

  dialog.querySelector('.viewer-previous').addEventListener('click', () => show(position - 1));
  dialog.querySelector('.viewer-next').addEventListener('click', () => show(position + 1));
  dialog.querySelector('.viewer-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => {
    if (links.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    show(position + (event.key === 'ArrowRight' ? 1 : -1));
  });
  figure.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  figure.addEventListener('touchcancel', () => { touch = null; });
  figure.addEventListener('touchend', event => {
    if (!touch || links.length < 2) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - touch.clientX;
    const dy = end.clientY - touch.clientY;
    touch = null;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.5) show(position + (dx < 0 ? 1 : -1));
  }, {passive: true});
  dialog.addEventListener('click', event => {
    if (event.target.matches('.photo-viewer, .viewer-inner, .viewer-top, .viewer-controls, figure')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('viewer-is-open');
    opener.focus({preventScroll: true});
    opener.dispatchEvent(new Event('viewer-close', {bubbles: true}));
    image.removeAttribute('src');
    links = [];
    touch = null;
  });
})();
