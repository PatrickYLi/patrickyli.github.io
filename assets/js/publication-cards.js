(() => {
  function initCarousel(shelf) {
    const rail = shelf.querySelector('.paper-track');
    if (!rail) return;
    const edges = rail.parentElement;
    const covers = [...rail.querySelectorAll('.paper-cover')];
    const nav = shelf.querySelector('.paper-nav');
    const position = nav.querySelector('.carousel-position');
    const total = String(covers.length).padStart(2, '0');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let scrollTimer = 0;
    let stride = 0;
    let origin = 0;
    let trackWidth = 0;
    let visibleIndex = 0;
    let bufferSize = 0;
    let silentOffset = null;
    let arrowTarget = null;
    let queuedSteps = 0;
    let touchingRail = false;
    const readers = rail.querySelector('.paper-reader') ? setupPaperReaders() : null;

    function cardIndex(slot) {
      return ((slot % covers.length) + covers.length) % covers.length;
    }

    function updatePosition() {
      if (!stride || rail.clientWidth !== trackWidth) return;
      const slot = Math.round((rail.scrollLeft - origin) / stride);
      visibleIndex = cardIndex(slot);
      const number = String(visibleIndex + 1).padStart(2, '0');
      const label = number + ' / ' + total;
      if (position.textContent !== label) position.textContent = label;
    }

    function visualCopy(slot) {
      const original = covers[cardIndex(slot)];
      const item = document.createElement('li');
      item.className = original.parentElement.className;
      item.setAttribute('aria-hidden', 'true');
      let copy;
      if (original.matches('a')) {
        // A visible loop copy is still a working link. Each video has one tab stop.
        copy = original.cloneNode(true);
        copy.tabIndex = -1;
      } else {
        // All copies of a paper open its single original reader.
        copy = document.createElement('span');
        copy.className = original.className;
        copy.setAttribute('aria-controls', original.getAttribute('aria-controls'));
        for (const child of original.children) copy.append(child.cloneNode(true));
      }
      item.append(copy);
      return item;
    }

    function jumpTo(left) {
      rail.scrollTo({left, behavior: 'instant'});
      silentOffset = rail.scrollLeft;
      updatePosition();
    }

    function shiftByLaps(distance) {
      const left = rail.scrollLeft;
      const slot = (left - origin) / stride;
      // Mandatory snapping would round a mid-gesture offset by as much as half a card.
      if (Math.abs((slot - Math.round(slot)) * stride) > 0.5) rail.dataset.freeScroll = '';
      jumpTo(left + distance);
    }

    function measureLoop() {
      if (covers.length < 2 || !rail.clientWidth) return;
      const first = covers[0].getBoundingClientRect().left;
      const pitch = covers[1].getBoundingClientRect().left - first;
      if (pitch <= 0) return;
      // Leave room for several screens of native touch or trackpad momentum on either side.
      const needed = 3 * Math.ceil(rail.clientWidth / pitch) + 1;
      if (pitch === stride && trackWidth === rail.clientWidth && bufferSize >= needed) return;
      // Resizing changes both card width and snap offsets. Preserve the last
      // logical item instead of interpreting the old offset at the new pitch.
      trackWidth = rail.clientWidth;
      const before = document.createDocumentFragment();
      const after = document.createDocumentFragment();
      while (bufferSize < needed) {
        before.prepend(visualCopy(-bufferSize - 1));
        after.append(visualCopy(bufferSize));
        bufferSize++;
      }
      rail.prepend(before);
      rail.append(after);
      stride = pitch;
      origin = rail.scrollLeft + covers[0].getBoundingClientRect().left - rail.getBoundingClientRect().left;
      arrowTarget = null;
      queuedSteps = 0;
      jumpTo(origin + visibleIndex * stride);
      edges.toggleAttribute('data-loop', true);
      nav.hidden = false;
    }

    function recenter() {
      if (!stride || readers?.isOpen()) return;
      const period = stride * covers.length;
      const laps = Math.floor((rail.scrollLeft - origin + stride / 2) / period);
      if (laps) shiftByLaps(-laps * period);
    }

    function recenterAtSnap() {
      if (!stride) return;
      const slot = Math.round((rail.scrollLeft - origin) / stride);
      if (Math.abs(rail.scrollLeft - origin - slot * stride) < 1) recenter();
    }

    function settleScroll() {
      scrollTimer = 0;
      if (readers?.isOpen() || touchingRail) return;
      arrowTarget = null;
      recenter();
      if (queuedSteps) {
        stepArrow();
        return;
      }
      if (rail.hasAttribute('data-free-scroll')) {
        const left = origin + Math.round((rail.scrollLeft - origin) / stride) * stride;
        if (Math.abs(left - rail.scrollLeft) > 1) {
          if (!reducedMotion.matches) {
            rail.scrollTo({left, behavior: 'smooth'});
            return;
          }
          jumpTo(left);
        }
        rail.removeAttribute('data-free-scroll');
      }
      readers?.resumeHover();
    }

    function deferSettling() {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(settleScroll, 150);
    }

    function pauseForScroll() {
      readers?.close({immediate: true});
      deferSettling();
    }

    function stepArrow() {
      if (!stride || !queuedSteps || arrowTarget !== null) return;
      pauseForScroll();
      recenter();
      const direction = Math.sign(queuedSteps);
      queuedSteps -= direction;
      const slot = Math.round((rail.scrollLeft - origin) / stride) + direction;
      const left = origin + slot * stride;
      if (reducedMotion.matches) {
        jumpTo(left);
      } else {
        arrowTarget = left;
        rail.scrollTo({left, behavior: 'smooth'});
      }
    }

    // Let touch scrolling stay native. A drag ending over a link must not activate it.
    let touchOrigin = null;
    let dragged = false;
    rail.addEventListener('pointerdown', event => {
      if (event.target.closest('.paper-reader')) return;
      queuedSteps = 0;
      arrowTarget = null;
      dragged = false;
      touchOrigin = event.pointerType === 'touch' ? {x: event.clientX, y: event.clientY} : null;
    }, {passive: true});
    rail.addEventListener('pointermove', event => {
      if (!touchOrigin || dragged) return;
      const dx = Math.abs(event.clientX - touchOrigin.x);
      const dy = Math.abs(event.clientY - touchOrigin.y);
      if (Math.max(dx, dy) <= 8) return;
      dragged = true;
      if (dx > dy) recenterAtSnap();
    }, {passive: true});
    rail.addEventListener('pointercancel', () => {
      if (touchOrigin) dragged = true;
      touchOrigin = null;
    }, {passive: true});
    rail.addEventListener('pointerup', () => { touchOrigin = null; }, {passive: true});
    rail.addEventListener('click', event => {
      if (dragged && event.detail && event.target.closest('.paper-cover')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, {capture: true});

    rail.addEventListener('touchstart', event => {
      if (!event.target.closest('.paper-reader')) touchingRail = true;
    }, {passive: true});
    function releaseTouch(event) {
      if (!touchingRail || event.touches.length) return;
      touchingRail = false;
      if (!readers?.isOpen()) deferSettling();
    }
    rail.addEventListener('touchend', releaseTouch, {passive: true});
    rail.addEventListener('touchcancel', releaseTouch, {passive: true});
    rail.addEventListener('scroll', () => {
      if (rail.clientWidth !== trackWidth) return;
      updatePosition();
      const left = rail.scrollLeft;
      const silent = silentOffset !== null && Math.abs(left - silentOffset) < 1;
      silentOffset = null;
      if (silent) return;
      pauseForScroll();
      if (arrowTarget !== null) {
        if (Math.abs(left - arrowTarget) < 1) {
          arrowTarget = null;
          if (queuedSteps) stepArrow();
        }
      } else if (left < stride || left > rail.scrollWidth - rail.clientWidth - stride) {
        recenter();
      }
    }, {passive: true});
    // Rebase between swipes, even when the next gesture arrives before the dwell timer.
    rail.addEventListener('scrollend', () => {
      if (!touchingRail && arrowTarget === null) recenterAtSnap();
    }, {passive: true});
    rail.addEventListener('wheel', event => {
      if (event.target.closest('.paper-reader')) return;
      if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        queuedSteps = 0;
        arrowTarget = null;
        pauseForScroll();
        recenterAtSnap();
      }
    }, {passive: true});

    nav.addEventListener('click', event => {
      const button = event.target.closest('[data-step]');
      if (!button) return;
      queuedSteps += Number(button.dataset.step);
      stepArrow();
    });

    shelf.dataset.enhanced = '';
    measureLoop();
    new ResizeObserver(() => { measureLoop(); readers?.positionReader(); }).observe(rail);

    function setupPaperReaders() {
      const originals = new Map(covers.map(cover => [cover.getAttribute('aria-controls'), cover]));
      const hover = matchMedia('(min-width: 761px) and (any-hover: hover)');
      let active = null;
      let pending = null;
      let dismissed = null;
      let point = null;
      let dwellTimer = 0;

      function cancelDwell() {
        clearTimeout(dwellTimer);
        pending = null;
      }

      function finishClose() {
        const {cover, original, reader, exit} = active;
        active = null;
        if (reader.hidePopover) reader.hidePopover();
        else reader.hidden = true;
        reader.removeAttribute('data-motion');
        reader.removeAttribute('data-folded');
        cover.setAttribute('aria-expanded', 'false');
        original.setAttribute('aria-expanded', 'false');
        if (exit?.restoreFocus) {
          if (original !== cover) {
            shiftByLaps(original.getBoundingClientRect().left - cover.getBoundingClientRect().left);
          }
          original.focus({preventScroll: true});
        }
      }

      function close({restoreFocus = false, suppressHover = false, allowReturn = false, immediate = false} = {}) {
        cancelDwell();
        if (!active) return;
        if (suppressHover) {
          dismissed = coverUnderMouse() === active.cover || active.cover.matches(':hover') ? active.cover : null;
        }
        if (immediate) { finishClose(); return; }
        if (active.exit && allowReturn) return;
        const reader = active.reader;
        const exit = active.exit = {restoreFocus, allowReturn};
        reader.setAttribute('data-folded', '');
        if (reducedMotion.matches || !reader.getAnimations) { finishClose(); return; }
        // A reversed transition cancels its old completion, even on a second quick exit.
        Promise.allSettled(reader.getAnimations().map(animation => animation.finished)).then(() => {
          if (active?.exit === exit) finishClose();
        });
      }

      function positionReader() {
        if (!active) return;
        const {cover, reader} = active;
        const anchor = cover.getBoundingClientRect();
        const viewport = document.documentElement;
        reader.style.setProperty('--reader-viewport', viewport.clientWidth + 'px');
        const edge = parseFloat(getComputedStyle(reader).getPropertyValue('--reader-margin'));
        // The inner grid always has its reading dimensions, including during a reversal.
        const content = reader.querySelector('.paper-content');
        const width = content.offsetWidth + 2 * reader.clientLeft;
        const height = content.offsetHeight + 2 * reader.clientTop;
        const bottom = viewport.clientHeight - edge;
        if (anchor.bottom <= 0 || anchor.top >= viewport.clientHeight) {
          close({immediate: true});
          return;
        }
        const railBox = rail.getBoundingClientRect();
        const leftEdge = Math.max(anchor.left, railBox.left);
        const rightEdge = Math.min(anchor.right, railBox.right);
        const alignEnd = (leftEdge + rightEdge) / 2 > railBox.left + railBox.width / 2;
        const x = alignEnd ? rightEdge - width : leftEdge;
        // Overlap the actual edges slightly so the pointer can cross without an invisible bridge.
        const below = bottom - anchor.bottom;
        const above = anchor.top - edge;
        const y = below + 4 >= height || below >= above ? anchor.bottom - 4 : anchor.top + 4 - height;
        const left = Math.max(edge, Math.min(x, viewport.clientWidth - edge - width));
        const top = Math.max(edge, Math.min(y, bottom - height));
        const coverTop = Math.max(0, anchor.top);
        const setPx = (name, value) => reader.style.setProperty(name, value + 'px');
        setPx('--reader-left', left);
        setPx('--reader-top', top);
        setPx('--cover-x', leftEdge - left);
        setPx('--cover-y', coverTop - top);
        setPx('--cover-width', Math.max(1, rightEdge - leftEdge));
        setPx('--cover-height', Math.min(anchor.bottom, viewport.clientHeight) - coverTop);
        const plate = reader.querySelector('.paper-plate');
        if (plate) {
          const thumb = cover.querySelector('.paper-thumb').getBoundingClientRect();
          setPx('--plate-x', thumb.left - leftEdge - reader.clientLeft - plate.offsetLeft);
          setPx('--plate-y', thumb.top - coverTop - reader.clientTop - plate.offsetTop);
          reader.style.setProperty('--plate-scale', thumb.width / plate.offsetWidth);
        }
      }

      function open(cover, mode) {
        if (active?.cover === cover) {
          active.exit = null;
          active.reader.removeAttribute('data-folded');
          return;
        }
        close({immediate: true});
        dismissed = null;
        const id = cover.getAttribute('aria-controls');
        const reader = document.getElementById(id);
        const original = originals.get(id);
        active = {cover, original, reader, mode};
        if (reader.showPopover) reader.showPopover();
        else reader.hidden = false;
        cover.setAttribute('aria-expanded', 'true');
        original.setAttribute('aria-expanded', 'true');
        reader.querySelector('.paper-abstract').scrollTop = 0;
        silentOffset = rail.scrollLeft;
        positionReader();
        if (!active) return;
        if (!reducedMotion.matches) {
          reader.setAttribute('data-folded', '');
          // Establish the thumbnail geometry before enabling the trip to the reading position.
          reader.getBoundingClientRect();
        }
        reader.setAttribute('data-motion', '');
        reader.removeAttribute('data-folded');
        if (mode === 'keyboard') reader.focus({preventScroll: true});
      }

      function coverUnderMouse() {
        if (!point || !hover.matches) return null;
        const cover = document.elementFromPoint(point.x, point.y)?.closest('.paper-cover');
        return rail.contains(cover) ? cover : null;
      }

      function scheduleDwell(cover) {
        if (cover === pending) return;
        cancelDwell();
        if (!cover || scrollTimer || touchingRail || cover === active?.cover || cover === dismissed) return;
        pending = cover;
        dwellTimer = setTimeout(() => {
          pending = null;
          if (coverUnderMouse() === cover) open(cover, 'hover');
        }, 190);
      }

      function trackMouse(event) {
        if (event.pointerType !== 'mouse' || !hover.matches) return;
        point = {x: event.clientX, y: event.clientY};
        const cover = event.target.closest('.paper-cover');
        if (cover === active?.cover && active.exit?.allowReturn) open(cover, 'hover');
        scheduleDwell(cover);
      }

      function insidePair(target) {
        return target instanceof Node && (active.cover.contains(target) || active.reader.contains(target));
      }

      function leavePair(event) {
        if (document.querySelector('.photo-viewer[open]')) return;
        if (event.pointerType !== 'mouse' || !hover.matches || !active || insidePair(event.relatedTarget)) return;
        if (active.mode === 'keyboard' && active.reader.contains(document.activeElement)) return;
        close({allowReturn: true});
      }

      for (const cover of covers) {
        const reader = document.getElementById(cover.getAttribute('aria-controls'));
        cover.setAttribute('aria-expanded', 'false');
        // Native popovers paint above the scrolling rail. Older browsers use its unclipped sibling.
        if (!reader.showPopover) {
          reader.hidden = true;
          reader.classList.add('paper-fallback');
          shelf.append(reader);
        }
        reader.addEventListener('pointerenter', event => {
          if (event.pointerType === 'mouse' && active?.reader === reader && active.exit?.allowReturn) {
            open(active.cover, 'hover');
          }
        });
        reader.addEventListener('pointerleave', event => {
          if (active?.reader === reader) leavePair(event);
        });
        reader.querySelector('.paper-close').addEventListener('click', event => {
          event.preventDefault();
          close({restoreFocus: true, suppressHover: true});
        });
      }

      // Visual copies use the same reader as the single keyboard-accessible button for each paper.
      rail.addEventListener('click', event => {
        const cover = event.target.closest('.paper-cover');
        if (!cover) return;
        event.preventDefault();
        if (active?.cover === cover && !active.exit) close({suppressHover: true});
        else open(cover, event.detail === 0 ? 'keyboard' : 'pointer');
      });
      rail.addEventListener('pointerout', event => {
        const cover = event.target.closest('.paper-cover');
        if (!cover || cover.contains(event.relatedTarget)) return;
        if (dismissed === cover) dismissed = null;
        if (pending === cover) cancelDwell();
        if (active?.cover === cover) leavePair(event);
      });
      rail.addEventListener('pointerover', trackMouse);
      rail.addEventListener('pointermove', trackMouse);
      rail.addEventListener('pointerleave', () => { point = null; cancelDwell(); });
      document.addEventListener('pointerdown', event => {
        if (event.target.closest('.photo-viewer')) return;
        if (event.pointerType !== 'mouse') point = null;
        if (active && !insidePair(event.target)) close();
      });
      document.addEventListener('focusin', event => {
        if (event.target.closest('.photo-viewer')) return;
        if (active && !insidePair(event.target)) close();
      });
      document.addEventListener('keydown', event => {
        if (event.target.closest('.photo-viewer')) return;
        if (event.key === 'Escape' && active) {
          event.preventDefault();
          close({restoreFocus: insidePair(document.activeElement), suppressHover: true});
        }
      });

      window.addEventListener('resize', positionReader);
      window.addEventListener('scroll', positionReader, {passive: true});
      return {
        close,
        positionReader,
        isOpen: () => active !== null,
        resumeHover: () => scheduleDwell(coverUnderMouse())
      };
    }
  }

  document.querySelectorAll('[data-card-carousel]').forEach(initCarousel);
})();
