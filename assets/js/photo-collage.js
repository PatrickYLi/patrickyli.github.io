(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const dwell = 6000;
  const maxCrop = 1.18;

  function shuffled(items) {
    const result = items.slice();
    for (let end = result.length - 1; end > 0; end--) {
      const pick = Math.floor(Math.random() * (end + 1));
      [result[end], result[pick]] = [result[pick], result[end]];
    }
    return result;
  }

  function createRound(album, previousGroup, cover) {
    let remaining = shuffled(album);
    if (cover) remaining = [cover, ...remaining.filter(photo => photo !== cover)];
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
            + Math.max(0, Math.log(canvasRatio / (ratio * maxCrop)))
            + 4 * Math.max(0, .55 / prints.length - smallest) + Math.random() * .04;
          if (!best || score < best.score) best = { lines, columns, depth, ratio, score };
        }
      }
    }
    return best;
  }

  function arrange(group, stage) {
    const canvas = stage.getBoundingClientRect();
    if (!canvas.width || !canvas.height || !group.prints.length) return;
    // Reopening a paused album should also preserve the positions of its prints.
    const last = group.layout;
    if (last && last.width === canvas.width && last.height === canvas.height && last.count === group.prints.length) return;
    group.layout = { width: canvas.width, height: canvas.height, count: group.prints.length };
    const canvasRatio = canvas.width / canvas.height;
    const { lines, columns, depth, ratio } = chooseLayout(group.prints, canvasRatio);
    const cropLimit = group.prints.length === 1 ? 1 : maxCrop;
    const fitted = Math.max(ratio / cropLimit, Math.min(canvasRatio, ratio * cropLimit));
    const width = Math.min(1, fitted / canvasRatio);
    // Short groups of portraits can reach both edges with space between the prints.
    const spaced = group.prints.length > 1 && width < 1;
    const mount = document.createElement('span');
    mount.className = columns ? 'collage-mount columns' : 'collage-mount';
    mount.classList.toggle('spaced', spaced);
    mount.style.width = spaced ? '100%' : (width * 100) + '%';
    mount.style.height = (Math.min(1, canvasRatio / fitted) * 100) + '%';

    let index = 0;
    for (const line of lines) {
      const strip = document.createElement('span');
      strip.className = 'collage-line';
      strip.style.flexGrow = line.depth / depth;
      if (spaced && columns) strip.style.flex = '0 1 ' + (width * line.depth / depth * 100) + '%';
      line.frames.forEach((print, i) => {
        const fraction = width * (columns ? line.depth / depth : line.shares[i]);
        print.image.sizes = Math.ceil(canvas.width * fraction) + 'px';
        print.frame.style.flex = spaced && !columns
          ? '0 1 ' + (fraction * 100) + '%'
          : line.shares[i] + ' 1 0px';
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

  function createPlayer(panel) {
    const stage = panel.querySelector('.collage-stage');
    const template = panel.querySelector('.collage-photos');
    const photos = Array.from(template.content.querySelectorAll('.collage-frame'), frame => {
      const image = frame.querySelector('img');
      return { frame, ratio: Number(image.getAttribute('width')) / Number(image.getAttribute('height')) };
    });
    const controls = panel.querySelector('.collage-controls');
    const play = controls?.querySelector('[data-play]');
    const still = stage.querySelector('.collage-cover');
    const coverId = still?.querySelector('.collage-frame').dataset.photoId;

    let current = { scene: still, prints: [] };
    let queue = createRound(photos, [], photos.find(photo => photo.frame.dataset.photoId === coverId));
    let pending;
    let paused = motion.matches;
    let hovering = false;
    let onScreen = !('IntersectionObserver' in window);
    let timer;
    let revision = 0;

    function prepare(items) {
      const scene = document.createElement('span');
      scene.className = 'collage-scene';
      scene.setAttribute('aria-hidden', 'true');
      const prints = items.map(photo => {
        const frame = photo.frame.cloneNode(true);
        const image = frame.querySelector('img');
        image.loading = 'eager';
        return { photo, frame, image };
      });
      const group = { scene, prints };
      arrange(group, stage);
      stage.append(scene);
      group.ready = Promise.all(prints.map(print => imageReady(print.image))).then(loaded => {
        group.prints = prints.filter((print, i) => loaded[i]);
        if (!group.prints.length) scene.remove();
        else if (group.prints.length !== prints.length && panel.open) arrange(group, stage);
      });
      return group;
    }

    function upcoming() {
      if (!queue.length) queue = createRound(photos, current.prints.map(print => print.photo));
      if (!pending) pending = prepare(queue[0]);
      return pending;
    }

    function canPlay() {
      return play && panel.open && onScreen && !paused && !hovering &&
        !document.hidden && document.activeElement !== stage;
    }

    function schedule() {
      clearTimeout(timer);
      if (canPlay()) {
        upcoming();
        timer = setTimeout(() => advance(true), dwell);
      }
    }

    async function advance(automatic = false) {
      if (!panel.open || document.hidden || (automatic && !canPlay())) return;
      clearTimeout(timer);
      const request = ++revision;
      const group = upcoming();
      await group.ready;
      if (request !== revision || !panel.open || document.hidden || (automatic && !canPlay())) return;

      queue.shift();
      pending = null;
      if (group.prints.length) {
        stage.querySelector('.is-previous')?.remove();
        if (current.prints.length && !motion.matches) {
          current.scene.classList.remove('is-current', 'is-entering');
          current.scene.classList.add('is-previous');
          current.scene.setAttribute('aria-hidden', 'true');
          group.scene.classList.add('is-entering');
        } else {
          current.scene?.remove();
        }
        group.scene.classList.add('is-current');
        group.scene.removeAttribute('aria-hidden');
        current = group;
      }
      schedule();
    }

    function resize() {
      if (!panel.open) return;
      if (current.prints.length) arrange(current, stage);
      if (pending) arrange(pending, stage);
    }

    function sync() {
      clearTimeout(timer);
      revision++;
      if (!panel.open || document.hidden) return;
      hovering = matchMedia('(any-hover: hover)').matches && stage.matches(':hover');
      resize();
      if (current.prints.length) schedule();
      else advance();
    }

    function setPaused(value) {
      paused = value;
      play.textContent = paused ? 'Play' : 'Pause';
      play.setAttribute('aria-label', paused ? 'Play photo slideshow' : 'Pause photo slideshow');
      schedule();
    }

    stage.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const frame = event.target.closest('.collage-frame');
      if (!frame) return;
      const bounds = frame.getBoundingClientRect();
      frame.style.setProperty('--guide-x', (event.clientX - bounds.left) + 'px');
      frame.style.setProperty('--guide-y', (event.clientY - bounds.top) + 'px');
    });
    if (play) {
      play.addEventListener('click', () => setPaused(!paused));
      controls.querySelector('[data-next]').addEventListener('click', () => advance());
      stage.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch') return;
        hovering = true;
        schedule();
      });
      stage.addEventListener('pointerleave', () => { hovering = false; schedule(); });
      stage.addEventListener('focus', schedule);
      stage.addEventListener('blur', () => queueMicrotask(schedule));
      motion.addEventListener('change', () => { if (motion.matches) setPaused(true); });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
          onScreen = entry.isIntersecting;
          schedule();
        }).observe(stage);
      }
      controls.hidden = false;
      setPaused(paused);
    }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', sync);
    return sync;
  }

  const panels = document.querySelectorAll('.home-album');
  for (const panel of panels) {
    let player;
    function toggle() {
      if (panel.open) {
        // The name attribute also groups these disclosures when JavaScript is off.
        for (const other of panels) {
          if (other !== panel && other.open) other.open = false;
        }
        if (!player && panel.querySelector('.collage-photos')) player = createPlayer(panel);
      }
      player?.();
    }
    panel.addEventListener('toggle', toggle);
    if (panel.open) toggle();
  }
})();
