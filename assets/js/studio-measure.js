/* Adapted from Hallmark Studio's spec.js. Copyright (c) 2026 Hallmark contributors.
   MIT license: ../css/studio/LICENSE.txt */
(() => {
  const NS = 'http://www.w3.org/2000/svg';

  /* The measuring tool: point at a letter or a block on the sheet to see its redlines */
  const trim = document.querySelector('[data-trim]');
  if (trim) {
    const svg = trim.querySelector('.redlines');
    const readout = trim.querySelector('[data-readout]');
    const hint = matchMedia('(hover: none)').matches ? 'Tap text or a gap to measure' : 'Point at text or a gap to measure';
    readout.textContent = hint;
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
      tag((x1 + x2) / 2, Y, text);
    };
    const vdim = (y1, y2, x, text = Math.round(y2 - y1)) => {
      if (Math.abs(y2 - y1) < 3) return;
      const X = px(x);
      make('line', { x1: X, y1, x2: X, y2 });
      make('line', { x1: X - 4, y1: px(y1), x2: X + 5, y2: px(y1) });
      make('line', { x1: X - 4, y1: px(y2), x2: X + 5, y2: px(y2) });
      tag(X, (y1 + y2) / 2, text);
    };
    const bounds = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
    const local = (r, o) => bounds(r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top);
    const outline = (r, className) => make('rect', {
      class: className, x: px(r.left), y: px(r.top),
      width: Math.max(0, Math.round(r.width) - 1), height: Math.max(0, Math.round(r.height) - 1)
    });
    const clear = () => { svg.replaceChildren(); key = null; readout.textContent = hint; };

    const showWidth = (r, label) => {
      hdim(r.left, r.right, r.bottom + 10);
      readout.textContent = `${label}, ${Math.round(r.width)} px wide`;
    };

    const measureClearSpace = (frame, origin) => {
      const outer = local(frame.getBoundingClientRect(), origin);
      const text = [...frame.querySelectorAll('[data-measure]')].map(el => local(el.getBoundingClientRect(), origin));
      const inner = bounds(
        Math.min(...text.map(r => r.left)), Math.min(...text.map(r => r.top)),
        Math.max(...text.map(r => r.right)), Math.max(...text.map(r => r.bottom))
      );
      outline(outer, 'rl-frame');
      outline(inner, 'rl-near');
      const midX = (inner.left + inner.right) / 2;
      const midY = (inner.top + inner.bottom) / 2;
      hdim(outer.left, inner.left, midY);
      hdim(inner.right, outer.right, midY);
      vdim(outer.top, inner.top, midX);
      vdim(inner.bottom, outer.bottom, midX);
      readout.textContent = 'Quote margins in pixels';
    };

    const measureGap = (gap, origin) => {
      const first = local(gap.previousElementSibling.getBoundingClientRect(), origin);
      const next = local(gap.nextElementSibling.getBoundingClientRect(), origin);
      outline(first, 'rl-near');
      outline(next, 'rl-near');
      if (next.top >= first.bottom) {
        vdim(first.bottom, next.top, (first.left + first.right) / 2);
        readout.textContent = `Line gap, ${Math.round(next.top - first.bottom)} px`;
      } else {
        hdim(first.right, next.left, first.bottom + 10);
        readout.textContent = `Phrase gap, ${Math.round(next.left - first.right)} px`;
      }
    };

    const measureBlock = (el, o) => {
      const W = o.width; const H = o.height;
      const R = local(el.getBoundingClientRect(), o);
      outline(R, 'rl-box');
      if (el.hasAttribute('data-width-only')) {
        showWidth(R, el.dataset.measure);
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
    }
    const glyphNames = { ' ': 'Space', ',': 'Comma', '.': 'Period' };
    // One moving group keeps the box, ticks, width label and pinyin on the same letter.
    const letterLayer = document.createElementNS(NS, 'g');
    const guides = [0, 1].map(() => make('line', {class: 'rl-guide'}, letterLayer));
    const marker = make('g', {class: 'rl-letter'}, letterLayer);
    const box = make('rect', {class: 'rl-glyph'}, marker);
    const widthRule = make('g', {}, marker);
    make('rect', {class: 'rl-rule', y: 10.5, height: 1}, widthRule);
    make('line', {x1: 0, x2: 0, y1: 7, y2: 16}, widthRule);
    make('line', {class: 'rl-end', x1: 0, x2: 0, y1: 7, y2: 16}, widthRule);
    const label = make('g', {class: 'rl-tag rl-mid'}, widthRule);
    const labelPaper = make('rect', {rx: 1}, label);
    const labelText = make('text', {y: 11, 'text-anchor': 'middle', 'dominant-baseline': 'central'}, label);
    const pinyin = make('text', {class: 'rl-pinyin rl-mid', y: -6, 'text-anchor': 'middle', lang: 'zh-Latn-pinyin'}, marker);
    let lastVerse, lastTop;

    const measureGlyph = (glyph) => {
      if (key === glyph) return;
      key = glyph;
      const origin = trim.getBoundingClientRect();
      const advance = local(glyph.range.getBoundingClientRect(), origin);
      const em = parseFloat(getComputedStyle(glyph.element).fontSize);
      const top = advance.top + (advance.height - em) / 2;
      const cell = bounds(advance.left, top, advance.right, top + em);
      const verse = glyph.element.closest('[data-measure]');
      const sameLine = letterLayer.isConnected && verse === lastVerse && Math.abs(top - lastTop) < em / 2;
      if (!letterLayer.isConnected) svg.replaceChildren(letterLayer);
      if (!sameLine) {
        const block = local(verse.closest('blockquote').getBoundingClientRect(), origin);
        guides.forEach((line, i) => {
          const y = px(i ? cell.bottom : cell.top);
          line.setAttribute('x1', block.left);
          line.setAttribute('x2', block.right);
          line.setAttribute('y1', y);
          line.setAttribute('y2', y);
        });
      }
      lastVerse = verse;
      lastTop = top;
      const width = Math.round(cell.width);
      marker.classList.toggle('is-moving', sameLine);
      marker.style.transform = `translate(${px(cell.left)}px, ${px(top)}px)`;
      const height = Math.max(1, Math.round(em) - 1);
      marker.style.setProperty('--glyph-width', Math.max(1, width - 1) + 'px');
      box.setAttribute('height', height);
      widthRule.setAttribute('transform', `translate(0 ${height})`);
      pinyin.textContent = glyph.pinyin || '';
      widthRule.setAttribute('visibility', width >= 3 ? 'visible' : 'hidden');
      if (labelText.textContent !== String(width)) {
        labelText.textContent = width;
        const box = labelText.getBBox();
        labelPaper.setAttribute('x', box.x - 5);
        labelPaper.setAttribute('y', box.y - 2);
        labelPaper.setAttribute('width', box.width + 10);
        labelPaper.setAttribute('height', box.height + 4);
      }
      readout.textContent = `${glyphNames[glyph.letter] ?? glyph.letter}, ${width} px wide`;
    };
    const regionSelector = '[data-measure], [data-gap], [data-clear-space]';
    const measureRegion = (el) => {
      if (key === el) return;
      key = el;
      svg.replaceChildren();
      const origin = trim.getBoundingClientRect();
      if (el.hasAttribute('data-gap')) measureGap(el, origin);
      else if (el.hasAttribute('data-clear-space')) measureClearSpace(el, origin);
      else measureBlock(el, origin);
    };

    const run = () => {
      const e = pending; pending = null;
      if (!e) return;
      const t = e.target instanceof Element ? e.target.closest('[data-letters], ' + regionSelector) : null;
      if (!t || !trim.contains(t)) { if (key) clear(); return; }
      if (t.hasAttribute('data-letters')) {
        const glyph = glyphs.find(g => {
          if (g.element !== t) return false;
          const r = g.range.getBoundingClientRect();
          return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        });
        if (glyph) { measureGlyph(glyph); return; }
        if (t.hasAttribute('data-measure')) {
          if (key) clear();
          return;
        }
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
      const first = glyphs.find(g => g.element === t);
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
    addEventListener('resize', clear, { passive: true });
    if (document.fonts) document.fonts.ready.then(clear);
  }
})();
