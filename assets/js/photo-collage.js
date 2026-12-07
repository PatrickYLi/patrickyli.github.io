(async () => {
  const gallery = document.querySelector('.photo-collage');
  if (!gallery) return;

  const stage = gallery.querySelector('.collage-stage');
  stage.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const frame = event.target.closest('.collage-frame');
    if (!frame) return;
    const bounds = frame.getBoundingClientRect();
    frame.style.setProperty('--guide-x', (event.clientX - bounds.left) + 'px');
    frame.style.setProperty('--guide-y', (event.clientY - bounds.top) + 'px');
  });

  const template = gallery.querySelector('.collage-photos');
  if (!template) return;
  const photos = Array.from(template.content.querySelectorAll('.collage-frame'), frame => {
    const image = frame.querySelector('img');
    return { frame, ratio: Number(image.getAttribute('width')) / Number(image.getAttribute('height')) };
  });

  function shuffled(items) {
    const result = items.slice();
    for (let end = result.length - 1; end > 0; end--) {
      const pick = Math.floor(Math.random() * (end + 1));
      [result[end], result[pick]] = [result[pick], result[end]];
    }
    return result;
  }

  function createRound(album, previousGroup) {
    let remaining = shuffled(album);
    const sizes = [1, 2, 3, 4].filter(size => size === 1 || size < album.length);
    const groups = [];
    while (remaining.length) {
      const block = shuffled(sizes);
      if (!groups.length && block[0] === 1 && block.length > 1) block.push(block.shift());
      for (const size of block) {
        if (!remaining.length) break;
        if (!groups.length && previousGroup.length) {
          // Start the new round with fresh frames whenever the album is large enough.
          const fresh = remaining.filter(photo => !previousGroup.includes(photo));
          const first = fresh.slice(0, size);
          remaining = first.concat(remaining.filter(photo => !first.includes(photo)));
        }
        groups.push(remaining.slice(0, size));
        remaining = remaining.slice(size);
      }
    }
    return groups;
  }

  const patterns = {
    1: [[1]],
    2: [[2]],
    3: [[1, 2], [2, 1], [3]],
    4: [[2, 2], [1, 3], [3, 1], [4]]
  };

  function chooseLayout(prints, canvasRatio) {
    let best;
    // Each row gets a height that fits its photos at their native proportions.
    // Transposing the same calculation gives columns of photos stacked vertically.
    for (let start = 0; start < prints.length; start++) {
      const order = prints.slice(start).concat(prints.slice(0, start));
      for (const columns of [false, true]) {
        for (const pattern of patterns[prints.length]) {
          let offset = 0;
          const lines = pattern.map(count => {
            const frames = order.slice(offset, offset + count);
            offset += count;
            const weights = frames.map(print => columns ? 1 / print.photo.ratio : print.photo.ratio);
            const sum = weights.reduce((a, b) => a + b, 0);
            return { frames, shares: weights.map(weight => weight / sum), depth: 1 / sum };
          });
          const depth = lines.reduce((total, line) => total + line.depth, 0);
          const ratio = columns ? depth : 1 / depth;
          const smallest = Math.min(...lines.map(line => line.depth / depth * Math.min(...line.shares)));
          const score = Math.abs(Math.log(ratio / canvasRatio))
            + 4 * Math.max(0, .55 / prints.length - smallest) + Math.random() * .04;
          if (!best || score < best.score) best = { lines, columns, depth, ratio, score };
        }
      }
    }
    return best;
  }

  function arrange(group) {
    const canvasRatio = Number(getComputedStyle(stage).getPropertyValue('--canvas-ratio'));
    const { lines, columns, depth, ratio } = chooseLayout(group.prints, canvasRatio);
    const cropLimit = group.prints.length === 1 ? 1 : 1.18;
    const fitted = Math.max(ratio / cropLimit, Math.min(canvasRatio, ratio * cropLimit));
    const width = Math.min(1, fitted / canvasRatio);
    const mount = document.createElement('span');
    mount.className = columns ? 'collage-mount columns' : 'collage-mount';
    mount.style.width = (width * 100) + '%';
    mount.style.height = (Math.min(1, canvasRatio / fitted) * 100) + '%';

    let index = 0;
    for (const line of lines) {
      const strip = document.createElement('span');
      strip.className = 'collage-line';
      strip.style.flexGrow = line.depth / depth;
      line.frames.forEach((print, i) => {
        const fraction = width * (columns ? line.depth / depth : line.shares[i]);
        print.image.sizes = '(max-width: 760px) ' + Math.ceil(100 * fraction) + 'vw, ' +
          '(max-width: 1440px) ' + Math.ceil(62 * fraction) + 'vw, ' + Math.ceil(800 * fraction) + 'px';
        print.frame.style.flexGrow = line.shares[i];
        print.frame.style.setProperty('--delay', (index++ * 140) + 'ms');
        strip.append(print.frame);
      });
      mount.append(strip);
    }
    group.scene.style.setProperty('--last-delay', ((index - 1) * 140) + 'ms');
    group.scene.replaceChildren(mount);
  }

  async function imageReady(image) {
    try {
      await image.decode();
      return true;
    } catch {
      // A responsive source change can interrupt decode while the new image is loading.
      if (image.complete) return image.naturalWidth > 0;
      return new Promise(resolve => {
        function finished() {
          image.removeEventListener('load', finished);
          image.removeEventListener('error', finished);
          resolve(image.naturalWidth > 0);
        }
        image.addEventListener('load', finished);
        image.addEventListener('error', finished);
      });
    }
  }

  function prepare(items) {
    const scene = document.createElement('span');
    scene.className = 'collage-scene';
    scene.setAttribute('aria-hidden', 'true');
    const prints = items.map(photo => {
      const frame = document.importNode(photo.frame, true);
      const image = frame.querySelector('img');
      image.loading = 'eager';
      return { photo, frame, image };
    });
    const group = { scene, prints };
    arrange(group);
    stage.append(scene);
    group.ready = Promise.all(prints.map(print => imageReady(print.image))).then(loaded => {
      group.prints = prints.filter((print, i) => loaded[i]);
      if (!group.prints.length) scene.remove();
      else if (group.prints.length !== prints.length) arrange(group);
    });
    return group;
  }

  const controls = gallery.querySelector('.collage-controls');
  const play = controls.querySelector('[data-play]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const dwell = 6000;
  let current = { scene: stage.querySelector('.collage-cover'), prints: [] };
  let queue = createRound(photos, []);
  let pending;
  let paused = motion.matches;
  let hovering = false;
  let onScreen = !('IntersectionObserver' in window);
  let timer;
  let revision = 0;

  function upcoming() {
    if (!queue.length) queue = createRound(photos, current.prints.map(print => print.photo));
    if (!pending) pending = prepare(queue[0]);
    return pending;
  }

  function showNext(group, animate) {
    queue.shift();
    pending = null;
    if (!group.prints.length) return;
    stage.querySelector('.is-previous')?.remove();
    if (animate && !motion.matches) {
      current.scene.classList.remove('is-current', 'is-entering');
      current.scene.classList.add('is-previous');
      current.scene.setAttribute('aria-hidden', 'true');
      group.scene.classList.add('is-entering');
    } else {
      current.scene.remove();
    }
    group.scene.classList.add('is-current');
    group.scene.removeAttribute('aria-hidden');
    current = group;
  }

  function schedule() {
    clearTimeout(timer);
    revision++;
    if (onScreen && !paused && !hovering && !document.hidden && document.activeElement !== stage) {
      upcoming();
      timer = setTimeout(advance, dwell);
    }
  }

  async function advance() {
    clearTimeout(timer);
    const request = ++revision;
    const group = upcoming();
    await group.ready;
    if (request !== revision) return;
    showNext(group, true);
    schedule();
  }

  function setPaused(value) {
    paused = value;
    play.textContent = paused ? 'Play' : 'Pause';
    play.setAttribute('aria-label', paused ? 'Play photo slideshow' : 'Pause photo slideshow');
    schedule();
  }

  const first = upcoming();
  await first.ready;
  showNext(first, false);
  hovering = matchMedia('(any-hover: hover)').matches && stage.matches(':hover');
  play.addEventListener('click', () => setPaused(!paused));
  controls.querySelector('[data-next]').addEventListener('click', advance);
  stage.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    hovering = true;
    schedule();
  });
  stage.addEventListener('pointerleave', () => {
    hovering = false;
    schedule();
  });
  stage.addEventListener('focus', schedule);
  stage.addEventListener('blur', () => queueMicrotask(schedule));
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', () => { if (motion.matches) setPaused(true); });
  matchMedia('(max-width: 760px)').addEventListener('change', () => {
    if (current.prints.length) arrange(current);
    if (pending?.prints.length) arrange(pending);
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      schedule();
    }).observe(stage);
  }
  controls.hidden = false;
  setPaused(paused);
})();
