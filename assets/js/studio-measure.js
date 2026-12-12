/* Adapted from Hallmark Studio's spec.js. Copyright (c) 2026 Hallmark contributors.
   MIT license: ../css/studio/LICENSE.txt */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const type = document.createElement('canvas').getContext('2d');

  /* The measuring tool: point at a letter or a block on the sheet to see its redlines */
  for (const trim of document.querySelectorAll('[data-trim]')) {
    const svg = trim.querySelector('.redlines');
    const readout = trim.querySelector('[data-readout]');
    const hint = trim.querySelector('.measure-hint');
    const signature = trim.querySelector('.signature-word');
    const compact = matchMedia('(hover: none), (max-width: 32rem)');
    let key = null;
    let pending = null;

    const px = (v) => Math.round(v) + 0.5;
    const make = (name, attrs, parent = svg) => {
      const n = document.createElementNS(NS, name);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      parent.appendChild(n);
      return n;
    };
    const tag = (x, y, text) => {
      const g = make('g', { class: 'rl-tag' });
      const t = make('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
      t.textContent = text;
      const b = t.getBBox();
      g.insertBefore(make('rect', { x: b.x - 5, y: b.y - 2, width: b.width + 10, height: b.height + 4, rx: 1 }, g), t);
    };
    const hdim = (x1, x2, y, text = Math.round(x2 - x1)) => {
      if (Math.abs(x2 - x1) < 3) return;
      const Y = px(y);
      make('line', { x1, y1: Y, x2, y2: Y });
      make('line', { x1: px(x1), y1: Y - 4, x2: px(x1), y2: Y + 5 });
      make('line', { x1: px(x2), y1: Y - 4, x2: px(x2), y2: Y + 5 });
      if (text != null) tag((x1 + x2) / 2, Y, text);
    };
    const vdim = (y1, y2, x, text = Math.round(y2 - y1)) => {
      if (Math.abs(y2 - y1) < 3) return;
      const X = px(x);
      make('line', { x1: X, y1, x2: X, y2 });
      make('line', { x1: X - 4, y1: px(y1), x2: X + 5, y2: px(y1) });
      make('line', { x1: X - 4, y1: px(y2), x2: X + 5, y2: px(y2) });
      if (text != null) tag(X, (y1 + y2) / 2, text);
    };
    const bounds = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
    const local = (r, o) => bounds(r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top);
    const outline = (r, className) => make('rect', {
      class: className, x: px(r.left), y: px(r.top),
      width: Math.max(0, Math.round(r.width) - 1), height: Math.max(0, Math.round(r.height) - 1)
    });
    function clear() {
      key = null;
      pending = null;
      trim.classList.remove('is-measuring');
    }

    const measureClearSpace = (frame, origin) => {
      const outer = local(frame.getBoundingClientRect(), origin);
      const text = [...frame.querySelectorAll('[data-measure]')].map(el => local(el.getBoundingClientRect(), origin));
      const inner = bounds(
        Math.min(...text.map(r => r.left)), Math.min(...text.map(r => r.top)),
        Math.max(...text.map(r => r.right)), Math.max(...text.map(r => r.bottom))
      );
      outline(inner, 'rl-near');
      const midX = (inner.left + inner.right) / 2;
      const midY = (inner.top + inner.bottom) / 2;
      const side = Math.round(inner.left - outer.left);
      const label = side >= 42 ? side : null;
      hdim(outer.left + 4, inner.left - 4, midY, label);
      hdim(inner.right + 4, outer.right - 4, midY, label);
      vdim(outer.top + 4, inner.top - 4, midX, Math.round(inner.top - outer.top));
      vdim(inner.bottom + 4, outer.bottom - 4, midX, Math.round(outer.bottom - inner.bottom));
      readout.textContent = label == null ? `Side margins, ${side} px` : 'Quote margins in pixels';
    };

    const measureGap = (gap, origin) => {
      const first = local(gap.previousElementSibling.getBoundingClientRect(), origin);
      const next = local(gap.nextElementSibling.getBoundingClientRect(), origin);
      outline(first, 'rl-near');
      outline(next, 'rl-near');
      if (next.top >= first.bottom) {
        vdim(first.bottom + 4, next.top - 4, (first.left + first.right) / 2, null);
        readout.textContent = `Line gap, ${Math.round(next.top - first.bottom)} px`;
      } else {
        hdim(first.right + 4, next.left - 4, (first.top + first.bottom) / 2, null);
        readout.textContent = `Phrase gap, ${Math.round(next.left - first.right)} px`;
      }
    };

    const measureBlock = (el, o) => {
      const W = o.width; const H = o.height;
      const R = local(el.getBoundingClientRect(), o);
      outline(R, 'rl-box');
      if (el.hasAttribute('data-width-only')) {
        readout.textContent = `${el.dataset.measure}, ${Math.round(R.width)} px wide`;
        return;
      }
      const others = [...trim.querySelectorAll('[data-measure]')]
        .filter((c) => c !== el && !c.contains(el) && !el.contains(c) && c.getClientRects().length)
        .map((c) => local(c.getBoundingClientRect(), o));
      const ov = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1);
      const midY = (c) => c ? (Math.max(R.top, c.top) + Math.min(R.bottom, c.bottom)) / 2 : R.top + R.height / 2;
      const midX = (c) => c ? (Math.max(R.left, c.left) + Math.min(R.right, c.right)) / 2 : R.left + R.width / 2;
      const pick = (list, f) => list.reduce((best, c) => (best == null || f(c, best) ? c : best), null);
      const L = pick(others.filter((c) => c.right <= R.left + 1 && ov(R.top, R.bottom, c.top, c.bottom) > 0), (c, b) => c.right > b.right);
      const Rt = pick(others.filter((c) => c.left >= R.right - 1 && ov(R.top, R.bottom, c.top, c.bottom) > 0), (c, b) => c.left < b.left);
      const U = pick(others.filter((c) => c.bottom <= R.top + 1 && ov(R.left, R.right, c.left, c.right) > 0), (c, b) => c.bottom > b.bottom);
      const D = pick(others.filter((c) => c.top >= R.bottom - 1 && ov(R.left, R.right, c.left, c.right) > 0), (c, b) => c.top < b.top);
      for (const c of [L, Rt, U, D]) if (c) outline(c, 'rl-near');
      const lx = L ? L.right : 0; hdim(lx, R.left, midY(L), Math.round(R.left - lx));
      const rx = Rt ? Rt.left : W; hdim(R.right, rx, midY(Rt), Math.round(rx - R.right));
      const uy = U ? U.bottom : 0; vdim(uy, R.top, midX(U), Math.round(R.top - uy));
      const dy = D ? D.top : H; vdim(R.bottom, dy, midX(D), Math.round(dy - R.bottom));
      readout.textContent = `${el.dataset.measure}, ${Math.round(R.width)} × ${Math.round(R.height)} px`;
    };

    // Live DOM ranges follow font loading and line wraps without splitting the selectable text.
    const glyphs = [];
    const runs = [];
    for (const element of trim.querySelectorAll('[data-letters]')) {
      const text = element.firstChild;
      if (!text || text.nodeType !== Node.TEXT_NODE) continue;
      const readings = element.dataset.pinyin?.split(/\s+/) ?? [];
      let offset = 0;
      for (const [index, letter] of Array.from(text.data).entries()) {
        const range = document.createRange();
        range.setStart(text, offset);
        offset += letter.length;
        range.setEnd(text, offset);
        glyphs.push({ element, letter, range, pinyin: readings[index] });
      }
      // A zero-height inline block rests on the actual baseline, even with fallback CJK fonts.
      const probe = document.createElement('span');
      probe.className = 'type-baseline';
      probe.setAttribute('aria-hidden', 'true');
      element.append(probe);
      runs.push({element, probe, last: glyphs[glyphs.length - 1].range});
    }

    // A range gives the typeset origin, including kerning and negative tracking.
    // The outline can start inside that range and finish beyond its right edge.
    function layoutSignature(baseline, em) {
      const origin = trim.getBoundingClientRect();
      const y = baseline - origin.top;
      trim.style.setProperty('--baseline', y + 'px');
      for (const glyph of glyphs) {
        const advance = local(glyph.range.getBoundingClientRect(), origin);
        const ink = type?.measureText(glyph.letter);
        glyph.ink = ink?.actualBoundingBoxRight > 0
          ? bounds(advance.left - ink.actualBoundingBoxLeft, y - ink.actualBoundingBoxAscent,
                   advance.left + ink.actualBoundingBoxRight, y + ink.actualBoundingBoxDescent)
          : bounds(advance.left, y - .8 * em, advance.right, y);
      }
      // Share the gap between neighbouring outlines, including overhanging serifs.
      glyphs.forEach((glyph, index) => {
        const next = glyphs[index + 1];
        glyph.hitEnd = next ? (glyph.ink.right + next.ink.left) / 2
          : Math.max(glyph.ink.right, signature.getBoundingClientRect().right - origin.left);
      });
    }

    function layout() {
      // A hidden tab or a temporarily collapsed preview has no usable font metrics.
      if (!trim.clientWidth) return;
      clear();
      if (hint) hint.textContent = compact.matches ? 'Tap a character' : 'Point at a character to measure';
      if (signature) {
        const available = signature.getBoundingClientRect().width;
        const width = runs[0].element.getBoundingClientRect().width;
        if (!available || !width) return;
        if (Math.abs(width - available) > .25) {
          const size = parseFloat(getComputedStyle(signature).fontSize) * available / width;
          trim.style.setProperty('--signature-size', size + 'px');
        }
      }
      for (const run of runs) {
        const baseline = run.probe.getBoundingClientRect().top;
        run.baselineOffset = baseline - run.last.getBoundingClientRect().top;
        const style = getComputedStyle(run.element);
        run.em = parseFloat(style.fontSize);
        if (type) type.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        if (signature) layoutSignature(baseline, run.em);
        else run.ink = type?.measureText(run.element.firstChild.data);
      }
    }
    const glyphNames = { ' ': 'Space', ',': 'Comma', '.': 'Period' };
    // The caption carries the width. Leave the space below the glyph clear.
    const letterLayer = document.createElementNS(NS, 'g');
    const guide = signature ? null : make('path', {class: 'rl-guide'}, letterLayer);
    const marker = make('g', {class: 'rl-letter'}, letterLayer);
    make('rect', {class: 'rl-glyph'}, marker);
    const pinyin = make('text', {class: 'rl-pinyin', y: -10, 'text-anchor': 'middle', lang: 'zh-Latn-pinyin'}, marker);
    let lastVerse, lastBaseline;

    function drawGuides(verse, origin, advance, baseline) {
      const block = local(trim.querySelector('.proof-caption').getBoundingClientRect(), origin);
      const range = document.createRange();
      range.selectNodeContents(verse);
      const middle = origin.top + (advance.top + advance.bottom) / 2;
      let start = advance.left, end = advance.right;
      for (const rect of range.getClientRects()) {
        if (!rect.width || rect.top > middle || rect.bottom <= middle) continue;
        start = Math.min(start, rect.left - origin.left);
        end = Math.max(end, rect.right - origin.left);
      }
      // Two short baseline extensions never pass through the verse or the moving box.
      const left = start - 12 > block.left ? `M${block.left} ${px(baseline)}H${start - 12}` : '';
      const right = end + 12 < block.right ? `M${end + 12} ${px(baseline)}H${block.right}` : '';
      guide.setAttribute('d', left + right);
    }

    const measureGlyph = (glyph) => {
      if (key === glyph) return;
      const origin = trim.getBoundingClientRect();
      const advance = local(glyph.range.getBoundingClientRect(), origin);
      const run = runs.find(item => item.element === glyph.element);
      const baseline = advance.top + run.baselineOffset;
      const top = advance.top + (advance.height - run.em) / 2;
      // A common height per verse leaves room for descenders such as g and y.
      const cell = glyph.ink || (run.ink?.actualBoundingBoxAscent > 0
        ? bounds(advance.left, baseline - run.ink.actualBoundingBoxAscent,
                 advance.right, baseline + run.ink.actualBoundingBoxDescent)
        : bounds(advance.left, top, advance.right, top + run.em));
      const verse = glyph.element.closest('[data-measure]');
      const sameLine = key && letterLayer.isConnected && verse === lastVerse && Math.abs(baseline - lastBaseline) < run.em / 2;
      key = glyph;
      trim.classList.add('is-measuring');
      if (!letterLayer.isConnected) svg.replaceChildren(letterLayer);
      if (guide && !sameLine) drawGuides(verse, origin, advance, baseline);
      lastVerse = verse;
      lastBaseline = baseline;
      const width = Math.round(cell.width);
      const pad = signature ? 2 : 1;
      marker.classList.toggle('is-moving', sameLine);
      marker.style.transform = `translate(${Math.floor(cell.left) - pad + .5}px, ${Math.floor(cell.top) - 2.5}px)`;
      marker.style.setProperty('--glyph-width', Math.ceil(cell.right) - Math.floor(cell.left) + 2 * pad - 1 + 'px');
      marker.style.setProperty('--glyph-height', Math.ceil(cell.bottom) - Math.floor(cell.top) + 5 + 'px');
      pinyin.textContent = glyph.pinyin || '';
      readout.textContent = `${glyphNames[glyph.letter] ?? glyph.letter}, ${width} px wide`;
    };
    const regionSelector = '[data-measure], [data-gap], [data-clear-space]';
    const measureRegion = (el) => {
      if (key === el) return;
      key = el;
      trim.classList.add('is-measuring');
      svg.replaceChildren();
      const origin = trim.getBoundingClientRect();
      if (el.hasAttribute('data-gap')) measureGap(el, origin);
      else if (el.hasAttribute('data-clear-space')) measureClearSpace(el, origin);
      else measureBlock(el, origin);
    };

    const run = () => {
      const e = pending; pending = null;
      if (!e) return;
      if (signature) {
        const line = signature.getBoundingClientRect();
        const x = e.clientX - trim.getBoundingClientRect().left;
        const hit = x >= 0 && e.clientY >= line.top && e.clientY <= line.bottom &&
          glyphs.find(glyph => x < glyph.hitEnd);
        if (hit) measureGlyph(hit);
        else clear();
        return;
      }
      const t = e.target instanceof Element ? e.target.closest('[data-letters], ' + regionSelector) : null;
      if (!t || !trim.contains(t)) { if (key) clear(); return; }
      if (t.hasAttribute('data-letters')) {
        const glyph = glyphs.find(g => {
          if (g.element !== t) return false;
          const r = g.range.getBoundingClientRect();
          return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        });
        if (glyph) { measureGlyph(glyph); return; }
        clear();
        return;
      }
      measureRegion(t.closest(regionSelector));
    };
    const queue = (e) => { const first = !pending; pending = e; if (first) requestAnimationFrame(run); };
    trim.addEventListener('pointermove', queue);
    trim.addEventListener('pointerdown', queue);
    trim.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { pending = null; clear(); } });
    trim.addEventListener('focusin', (e) => {
      const t = e.target.closest(regionSelector);
      if (!t) return;
      const first = t.matches('[data-measure]') && glyphs.find(g => t.contains(g.element));
      if (first) measureGlyph(first);
      else measureRegion(t);
    });
    trim.addEventListener('focusout', clear);
    trim.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { pending = null; clear(); return; }
      if (!e.target.matches('[data-measure]') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const letters = glyphs.filter(g => e.target.contains(g.element));
      if (!letters.length) return;
      e.preventDefault();
      pending = null;
      const step = e.key === 'ArrowRight' ? 1 : -1;
      const index = letters.indexOf(key);
      const start = step === 1 ? 0 : letters.length - 1;
      measureGlyph(letters[index < 0 ? start : Math.max(0, Math.min(letters.length - 1, index + step))]);
    });
    document.addEventListener('pointerdown', (e) => { if (key && !trim.contains(e.target)) clear(); });
    layout();
    if ('ResizeObserver' in window) {
      let frame;
      new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(layout);
      }).observe(trim);
    }
    else addEventListener('resize', layout, {passive: true});
    compact.addEventListener('change', layout);
    if (document.fonts) document.fonts.ready.then(layout);
  }
})();
