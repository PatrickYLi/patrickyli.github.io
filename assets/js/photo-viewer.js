(() => {
  const dialog = document.querySelector('.photo-viewer');
  const links = Array.from(document.querySelectorAll('.photo-open'));
  if (!dialog || typeof dialog.showModal !== 'function' || !links.length) return;

  const image = dialog.querySelector('.viewer-image');
  const caption = dialog.querySelector('.viewer-caption');
  const counter = dialog.querySelector('.viewer-counter');
  const previous = dialog.querySelector('.viewer-previous');
  const next = dialog.querySelector('.viewer-next');
  let position = 0;
  let opener;

  function show(index) {
    position = (index + links.length) % links.length;
    const link = links[position];
    const thumbnail = link.querySelector('img');
    image.alt = thumbnail.alt;
    image.src = link.href;
    caption.textContent = thumbnail.alt;
    counter.textContent = (position + 1) + ' / ' + links.length;
  }

  links.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      show(index);
      dialog.showModal();
      document.documentElement.classList.add('viewer-is-open');
    });
  });
  previous.hidden = next.hidden = links.length < 2;
  previous.addEventListener('click', () => show(position - 1));
  next.addEventListener('click', () => show(position + 1));
  dialog.querySelector('.viewer-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    show(position + (event.key === 'ArrowRight' ? 1 : -1));
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('viewer-is-open');
    if (opener) opener.focus({ preventScroll: true });
  });
})();
