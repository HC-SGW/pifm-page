/* Prior-Informed Flow Matching: the figure kit (window.PIFM).
   Hand-written, no framework, nothing from the network; works from file://.
   The API is documented in assets/KIT.md. In short:
     PIFM.register(id, {init(fig), draw(fig)})   one figure; draw runs on load and when the stage width changes
     PIFM.svg / PIFM.el / PIFM.clear / PIFM.newSvg / PIFM.scale / PIFM.fmt / PIFM.rng / PIFM.textWidth
     PIFM.color.<meaning>, PIFM.mix(v, meaning), PIFM.hatch(svg)
     PIFM.matrix, PIFM.graph, PIFM.axis, PIFM.legend         shared drawing components
     PIFM.segmented, PIFM.stepSlider, PIFM.button             controls (keyboard-operable)
     PIFM.tex(el, tex, display)                               KaTeX into an element
   No literal colour anywhere here: every colour is a CSS token from assets/style.css. */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var STYLE_KEYS = { fill: 1, stroke: 1, opacity: 1, 'fill-opacity': 1, 'stroke-opacity': 1 };

  /* ---------- elements ---------- */
  // SVG element. fill / stroke / opacity go to the style (so var(--token) and color-mix work everywhere).
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.setAttribute('class', v);
      else if (STYLE_KEYS[k]) e.style.setProperty(k, String(v));
      else e.setAttribute(k, typeof v === 'number' ? r2(v) : v);
    }
    if (parent) parent.appendChild(e);
    return e;
  }
  // HTML element. text is set as textContent (never HTML).
  function el(tag, attrs, text, parent) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, v);
    }
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); return node; }
  // A fresh <svg> in host (host is emptied first). label: the text a screen reader hears for the drawing.
  function newSvg(host, width, height, label) {
    clear(host);
    var w = Math.max(1, Math.round(width)), h = Math.max(1, Math.ceil(height));
    return svg('svg', { 'class': 'pf-svg', width: w, height: h, viewBox: '0 0 ' + w + ' ' + h,
      role: label ? 'img' : null, 'aria-label': label || null, 'aria-hidden': label ? null : 'true', focusable: 'false' }, host);
  }
  // A text element. opts: {x, y, anchor:'start'|'middle'|'end', cls, small, bold, baseline}
  function text(parent, str, x, y, opts) {
    opts = opts || {};
    var cls = (opts.small ? 'pf-text-sm' : 'pf-text') + (opts.bold ? ' pf-bold' : '') + (opts.cls ? ' ' + opts.cls : '');
    return svg('text', { x: x, y: y, 'text-anchor': opts.anchor || 'start', 'dominant-baseline': opts.baseline || null, 'class': cls, text: str }, parent);
  }

  /* ---------- numbers ---------- */
  function r2(x) { return Math.round(x * 100) / 100; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  // Linear scale [d0,d1] -> [r0,r1]. s(x), s.invert(y), s.ticks(n), s.domain, s.range.
  function scale(domain, range) {
    var d0 = domain[0], d1 = domain[1], r0 = range[0], r1 = range[1];
    function s(x) { return r0 + (x - d0) / ((d1 - d0) || 1) * (r1 - r0); }
    s.invert = function (y) { return d0 + (y - r0) / ((r1 - r0) || 1) * (d1 - d0); };
    s.domain = [d0, d1]; s.range = [r0, r1];
    s.ticks = function (n) { return niceTicks(Math.min(d0, d1), Math.max(d0, d1), n || 5); };
    return s;
  }
  function niceTicks(lo, hi, n) {
    var span = hi - lo; if (!(span > 0)) return [lo];
    var raw = span / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    var step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = [];
    for (var v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.round(v / step) * step);
    return out.map(function (v) { return +v.toPrecision(12); });
  }
  // fmt(x, d): fixed d decimals, true minus sign. fmt.pct(x, d): 0.731 -> "73.1%". fmt.auc(x): 0.731 -> ".731".
  function fmt(x, d) { if (x == null || isNaN(x)) return '–'; var s = Number(x).toFixed(d == null ? 2 : d); return s.charAt(0) === '-' ? '−' + s.slice(1) : s; }
  fmt.pct = function (x, d) { return fmt(x * 100, d == null ? 1 : d) + '%'; };
  fmt.auc = function (x) { return fmt(x, 3).replace(/^0\./, '.').replace(/^−0\./, '−.'); };
  fmt.int = function (x) { return Math.round(x).toLocaleString('en-US'); };

  // Seeded random numbers: mulberry32. r() in [0,1); r.normal() standard normal (Box–Muller); r.int(n) in 0..n-1.
  function rng(seed) {
    var a = (seed >>> 0) || 1, spare = null;
    function r() {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    r.normal = function () {
      if (spare != null) { var s = spare; spare = null; return s; }
      var u = 0, v = 0; while (u === 0) u = r(); v = r();
      var m = Math.sqrt(-2 * Math.log(u)); spare = m * Math.sin(2 * Math.PI * v);
      return m * Math.cos(2 * Math.PI * v);
    };
    r.int = function (n) { return Math.floor(r() * n); };
    return r;
  }

  // Width in px of a string in the page's sans family. size in px (default: the figure label size).
  var measureCtx = null, FAMILY = null;
  function textWidth(str, size, bold) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    if (!FAMILY) FAMILY = getComputedStyle(document.body).fontFamily || 'sans-serif';
    measureCtx.font = (bold ? '600 ' : '400 ') + (size || figTextSize()) + 'px ' + FAMILY;
    return measureCtx.measureText(String(str)).width;
  }
  function cssPx(name, fallback) {
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return isNaN(v) ? fallback : v;
  }
  function figTextSize() { return cssPx('--fig-text', 13.5); }
  function figTextSmall() { return cssPx('--fig-text-sm', 11.5); }

  /* ---------- colour by meaning ---------- */
  var color = {
    ink: 'var(--c-ink)', masked: 'var(--c-masked)', maskedNon: 'var(--c-masked-non)',
    prior: 'var(--c-prior)', flow: 'var(--c-flow)', ref: 'var(--c-ref)',
    empty: 'var(--c-empty)', grid: 'var(--c-grid)', axis: 'var(--c-axis)', hatch: 'var(--c-hatch)',
    fg: 'var(--fg)', muted: 'var(--muted)', bg: 'var(--bg)', rule: 'var(--rule)'
  };
  // A fill for value v in [0,1]: --c-empty at 0, the named data colour at 1 (oklab mix, follows the theme).
  function mix(v, meaning) {
    var c = color[meaning || 'prior'] || color.prior;
    var p = Math.round(clamp(+v || 0, 0, 1) * 1000) / 10;
    if (p <= 0) return color.empty;
    if (p >= 100) return c;
    return 'color-mix(in oklab, ' + c + ' ' + p + '%, var(--c-empty))';
  }
  // A 45° hatch pattern in the svg's <defs>; returns 'url(#id)'. opts: {gap (px, default 5), angle (default 45), cls, ground}.
  // Lines are --c-hatch (class pf-hatch-line) on a --c-empty ground (class pf-hatch-bg); ground:false leaves it transparent.
  var UID = 0;
  function uid(prefix) { return (prefix || 'pf') + '-' + (++UID); }
  function hatch(svgEl, opts) {
    opts = opts || {};
    var gap = opts.gap || 5, id = uid('hatch');
    var defs = svgEl.querySelector('defs') || svg('defs', null, svgEl);
    if (defs.parentNode !== svgEl || svgEl.firstChild !== defs) svgEl.insertBefore(defs, svgEl.firstChild);
    var p = svg('pattern', { id: id, width: gap, height: gap, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(' + (opts.angle || 45) + ')' }, defs);
    if (opts.ground !== false) svg('rect', { x: 0, y: 0, width: gap, height: gap, 'class': 'pf-hatch-bg' }, p);
    svg('line', { x1: 0, y1: 0, x2: 0, y2: gap, 'class': 'pf-hatch-line' + (opts.cls ? ' ' + opts.cls : '') }, p);
    return 'url(#' + id + ')';
  }

  /* ---------- shared component 1: adjacency matrix ----------
     PIFM.matrix(parent, {n, size, x, y, gap, cell(i,j) -> {fill, outline, title, className} | null, onCell(i,j,ev), onLeave(ev)})
     Draws the symmetric n×n grid; cell(i,j) is called once per unordered pair with i < j and drawn at (i,j) and (j,i).
     The diagonal stays blank. Returns {group, cell: size of one cell, n, rect(i,j) -> {x,y,w,h}, highlight(i,j | null),
     update(cellFn), nodes(i) -> the two <rect>s of the pair}. Pointer: hover / tap / pen on a cell calls onCell(i, j) with i<j. */
  function matrix(parent, o) {
    var n = o.n, size = o.size, gap = o.gap == null ? (size / n > 8 ? 1 : 0) : o.gap;
    var cs = size / n, g = svg('g', { 'class': 'pf-matrix', transform: 'translate(' + r2(o.x || 0) + ',' + r2(o.y || 0) + ')' }, parent);
    var cellsG = svg('g', null, g), outlineG = svg('g', null, g), hiG = svg('g', null, g);
    var rects = {}, hi = null;
    svg('rect', { x: -0.5, y: -0.5, width: size + 1, height: size + 1, 'class': 'pf-matrix-frame' }, g);
    function key(i, j) { return i < j ? i + ',' + j : j + ',' + i; }
    function box(r, c) { return { x: c * cs + gap / 2, y: r * cs + gap / 2, w: Math.max(0.5, cs - gap), h: Math.max(0.5, cs - gap) }; }
    function paint(fn) {
      clear(cellsG); clear(outlineG); rects = {};
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        var spec = fn(i, j); if (!spec) continue;
        var pair = [];
        [[i, j], [j, i]].forEach(function (rc) {
          var b = box(rc[0], rc[1]);
          var r = svg('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: spec.fill || color.empty,
            'class': 'pf-cell' + (spec.className ? ' ' + spec.className : ''), 'data-i': i, 'data-j': j }, cellsG);
          if (spec.title) svg('title', { text: spec.title }, r);
          if (spec.outline) svg('rect', { x: b.x + 0.75, y: b.y + 0.75, width: Math.max(0, b.w - 1.5), height: Math.max(0, b.h - 1.5), 'class': 'pf-cell-outline' }, outlineG);
          pair.push(r);
        });
        rects[key(i, j)] = pair;
      }
    }
    paint(o.cell);
    function highlight(i, j) {
      clear(hiG); hi = null;
      if (i == null || j == null || i === j) return;
      hi = [Math.min(i, j), Math.max(i, j)];
      [[i, j], [j, i]].forEach(function (rc) { var b = box(rc[0], rc[1]); svg('rect', { x: b.x - 1, y: b.y - 1, width: b.w + 2, height: b.h + 2, 'class': 'pf-cell-hi' }, hiG); });
    }
    function fromEvent(ev) {
      var t = ev.target;
      if (!t || !t.getAttribute || t.getAttribute('data-i') == null) return null;
      return [+t.getAttribute('data-i'), +t.getAttribute('data-j')];
    }
    if (o.onCell) {
      var on = function (ev) { var ij = fromEvent(ev); if (ij) o.onCell(ij[0], ij[1], ev); };
      cellsG.addEventListener('pointermove', on);
      cellsG.addEventListener('pointerdown', on);
      cellsG.style.cursor = 'crosshair';
      cellsG.addEventListener('pointerleave', function (ev) { if (o.onLeave) o.onLeave(ev); });
    }
    return {
      group: g, cell: cs, n: n, size: size,
      rect: function (i, j) { return box(i, j); },
      highlight: highlight, highlighted: function () { return hi; },
      update: function (fn) { o.cell = fn; paint(fn); if (hi) highlight(hi[0], hi[1]); },
      nodes: function (i, j) { return rects[key(i, j)] || []; }
    };
  }

  /* ---------- shared component 2: node-link drawing ----------
     PIFM.graph(parent, {pos:[[x,y] in [0,1]], width, height (default width), x, y, pad, r (node radius),
                         edges:[{i, j, cls, weight, title}], labels: bool | fn(i) -> string, nodeClass: fn(i) -> string})
     Edge classes: 'observed', 'masked-edge', 'masked-non', 'prior', 'flow', 'ref' (style.css .pf-edge.*).
     weight in [0,1] (optional) scales stroke opacity and width: a score-weighted edge.
     Draws edges first, then nodes. Returns {group, xy(i) -> [px,py], edges: [<line>], nodes: [<circle>]}. */
  function graph(parent, o) {
    var W = o.width, H = o.height || o.width, pad = o.pad == null ? 12 : o.pad, r = o.r || Math.max(3, Math.min(7, W / 60));
    var g = svg('g', { 'class': 'pf-graph', transform: 'translate(' + r2(o.x || 0) + ',' + r2(o.y || 0) + ')' }, parent);
    function xy(i) { var p = o.pos[i]; return [pad + p[0] * (W - 2 * pad), pad + p[1] * (H - 2 * pad)]; }
    var eg = svg('g', null, g), ng = svg('g', null, g), lines = [], nodes = [];
    (o.edges || []).forEach(function (e) {
      var a = xy(e.i), b = xy(e.j), w = e.weight;
      var ln = svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], 'class': 'pf-edge ' + (e.cls || 'observed'),
        'stroke-opacity': w == null ? null : r2(0.15 + 0.85 * clamp(w, 0, 1)),
        'stroke-width': w == null ? null : r2(0.8 + 2.2 * clamp(w, 0, 1)) }, eg);
      if (e.title) svg('title', { text: e.title }, ln);
      lines.push(ln);
    });
    for (var i = 0; i < o.pos.length; i++) {
      var p = xy(i);
      nodes.push(svg('circle', { cx: p[0], cy: p[1], r: r, 'class': 'pf-node' + (o.nodeClass ? ' ' + (o.nodeClass(i) || '') : '') }, ng));
      if (o.labels) text(ng, typeof o.labels === 'function' ? o.labels(i) : String(i), p[0], p[1], { anchor: 'middle', baseline: 'central', cls: 'pf-node-label' });
    }
    return { group: g, xy: xy, edges: lines, nodes: nodes };
  }

  /* ---------- shared component 3: axes ----------
     PIFM.axis(parent, {scale, orient:'bottom'|'left'|'top'|'right', at (px position of the axis line),
                        ticks: [values] | count, format: fn, grid: length in px (gridlines across the plot), title, titleGap})
     Bottom/top: the axis runs along x at y = at; left/right: along y at x = at. Returns {group, ticks:[values]}. */
  function axis(parent, o) {
    var s = o.scale, orient = o.orient || 'bottom', horiz = orient === 'bottom' || orient === 'top';
    var ticks = Array.isArray(o.ticks) ? o.ticks : s.ticks(o.ticks || 5);
    var f = o.format || function (v) { return String(v); };
    var gridG = o.grid ? svg('g', { 'class': 'pf-grid' }, parent) : null;
    var g = svg('g', { 'class': 'pf-axis' }, parent);
    var r0 = Math.min(s.range[0], s.range[1]), r1 = Math.max(s.range[0], s.range[1]), at = o.at || 0, sm = figTextSmall();
    var dir = (orient === 'bottom' || orient === 'right') ? 1 : -1;
    if (horiz) svg('line', { x1: r0, x2: r1, y1: at + 0.5, y2: at + 0.5 }, g);
    else svg('line', { y1: r0, y2: r1, x1: at + 0.5, x2: at + 0.5 }, g);
    ticks.forEach(function (v) {
      var p = s(v);
      if (horiz) {
        svg('line', { x1: p, x2: p, y1: at, y2: at + dir * 4 }, g);
        if (gridG) svg('line', { x1: p, x2: p, y1: at, y2: at - dir * o.grid }, gridG);
        text(g, f(v), p, at + dir * 6 + (dir > 0 ? sm * 0.9 : 0), { anchor: 'middle', small: true });
      } else {
        svg('line', { y1: p, y2: p, x1: at, x2: at + dir * 4 }, g);
        if (gridG) svg('line', { y1: p, y2: p, x1: at, x2: at - dir * o.grid }, gridG);
        text(g, f(v), at + dir * 7, p + sm * 0.35, { anchor: dir > 0 ? 'start' : 'end', small: true });
      }
    });
    if (o.title) {
      var gap = o.titleGap || (horiz ? 34 : 42), mid = (r0 + r1) / 2;
      if (horiz) text(g, o.title, mid, at + dir * gap + (dir > 0 ? 0 : sm), { anchor: 'middle', small: true, cls: 'pf-axis-title' });
      else svg('text', { x: 0, y: 0, 'text-anchor': 'middle', 'class': 'pf-axis-title', text: o.title,
        transform: 'translate(' + r2(at + dir * gap) + ',' + r2(mid) + ') rotate(-90)' }, g);
    }
    return { group: g, ticks: ticks };
  }

  /* ---------- shared component 4: legend ----------
     PIFM.legend(fig | container, [{label, kind, color, cls}]) writes <ul class="fig-legend"> rows (replacing old ones).
     kind: 'swatch' (filled square), 'line', 'dash' (dashed line), 'dot-line' (dotted), 'dot' (circle), 'hatch', 'outline' (empty square).
     color: a PIFM.color value (default ink). Returns the <ul>. */
  function legend(target, items) {
    var host = target && target.legendEl ? target.legendEl : target;
    if (!host) return null;
    var ul = host.tagName === 'UL' ? clear(host) : el('ul', { 'class': 'fig-legend' }, null, clear(host));
    items.forEach(function (it) {
      var li = el('li', null, null, ul), c = it.color || color.ink;
      var s = svg('svg', { width: 22, height: 12, viewBox: '0 0 22 12', 'aria-hidden': 'true', focusable: 'false' }, li);
      var k = it.kind || 'swatch';
      if (k === 'swatch') svg('rect', { x: 5, y: 0, width: 12, height: 12, rx: 1, fill: c }, s);
      else if (k === 'outline') svg('rect', { x: 5.75, y: 0.75, width: 10.5, height: 10.5, fill: 'none', stroke: c, 'stroke-width': 1.5 }, s);
      else if (k === 'dot') svg('circle', { cx: 11, cy: 6, r: 4.5, fill: c }, s);
      else if (k === 'hatch') {   // the same look as a hatched cell: --c-hatch lines on a --c-empty ground
        svg('rect', { x: 5.5, y: 0.5, width: 11, height: 11, 'class': 'pf-hatch-bg' }, s);
        svg('path', { d: 'M5.5 7.5l6-6M5.5 11.5l11-11M10.5 11.5l6-6', 'class': 'pf-hatch-line' }, s);
        svg('rect', { x: 5.5, y: 0.5, width: 11, height: 11, fill: 'none', stroke: color.ref }, s);
      }
      else svg('line', { x1: 1, x2: 21, y1: 6, y2: 6, stroke: c, 'stroke-width': 2, 'stroke-linecap': 'round',
        'stroke-dasharray': k === 'dash' ? '5 3.5' : k === 'dot-line' ? '1 3.5' : null, 'class': it.cls || null }, s);
      el('span', null, it.label, li);
    });
    return ul;
  }

  /* ---------- controls ---------- */
  var CID = 0;
  function cid(p) { return 'pf-' + p + '-' + (++CID); }
  function controlTarget(c) { return c && c.controls ? c.controls : c; }

  // A radio group of joined buttons. Arrow keys move and choose; Home/End jump. Returns {el, value(), set(v, silent)}.
  function segmented(container, o) {
    var wrap = el('div', { 'class': 'ctl' }, null, controlTarget(container));
    var labId = cid('seg-label');
    if (o.label) el('span', { 'class': 'ctl-label', id: labId }, o.label, wrap);
    var group = el('div', { 'class': 'seg', role: 'radiogroup', 'aria-labelledby': o.label ? labId : null, 'aria-label': o.label ? null : (o.ariaLabel || null) }, null, wrap);
    var value = o.value != null ? o.value : o.options[0].value, buttons = [];
    o.options.forEach(function (opt) {
      var b = el('button', { type: 'button', role: 'radio', id: cid('seg') }, opt.label, group);
      b.__v = opt.value;
      b.addEventListener('click', function () { set(opt.value); b.focus(); });
      buttons.push(b);
    });
    group.addEventListener('keydown', function (ev) {
      var i = buttons.indexOf(document.activeElement); if (i < 0) return;
      var n = buttons.length, k = ev.key, j = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') j = (i + 1) % n;
      else if (k === 'ArrowLeft' || k === 'ArrowUp') j = (i - 1 + n) % n;
      else if (k === 'Home') j = 0; else if (k === 'End') j = n - 1;
      if (j == null) return;
      ev.preventDefault(); set(buttons[j].__v); buttons[j].focus();
    });
    function sync() { buttons.forEach(function (b) { var on = b.__v === value; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }); }
    function set(v, silent) { var changed = v !== value; value = v; sync(); if (changed && !silent && o.onChange) o.onChange(v); }
    sync();
    return { el: wrap, value: function () { return value; }, set: set };
  }

  // A range input over equally spaced stops (values[i]), tick labels under it, the current value at the right of the label.
  // format(v) gives the text for ticks, the readout and aria-valuetext. Returns {el, value(), set(v, silent)}.
  function stepSlider(container, o) {
    var vals = o.values, f = o.format || function (v) { return String(v); };
    var wrap = el('div', { 'class': 'ctl step' }, null, controlTarget(container));
    var id = cid('step'), row = el('div', { 'class': 'step-row' }, null, wrap);
    el('label', { 'class': 'ctl-label', 'for': id }, o.label || '', row);
    var out = el('output', { 'class': 'step-value', 'for': id, 'aria-hidden': 'true' }, null, row);
    var idx = Math.max(0, vals.indexOf(o.value != null ? o.value : vals[0]));
    var input = el('input', { type: 'range', id: id, min: 0, max: vals.length - 1, step: 1, value: idx }, null, wrap);
    var ticks = el('div', { 'class': 'step-ticks', 'aria-hidden': 'true' }, null, wrap), spans = [];
    vals.forEach(function (v, i) {
      var s = el('span', null, (o.tickFormat || f)(v), ticks);
      s.style.left = (vals.length > 1 ? (100 * i / (vals.length - 1)) : 0) + '%';
      spans.push(s);
    });
    function sync() {
      input.value = idx; out.textContent = f(vals[idx]);
      input.setAttribute('aria-valuetext', f(vals[idx]));
      spans.forEach(function (s, i) { s.classList.toggle('on', i === idx); });
    }
    input.addEventListener('input', function () { var i = +input.value; if (i !== idx) { idx = i; sync(); if (o.onChange) o.onChange(vals[idx]); } });
    function set(v, silent) { var i = vals.indexOf(v); if (i < 0 || i === idx) { sync(); return; } idx = i; sync(); if (!silent && o.onChange) o.onChange(vals[idx]); }
    sync();
    return { el: wrap, input: input, value: function () { return vals[idx]; }, set: set };
  }

  // A plain button. Returns the <button>.
  function button(container, o) {
    var b = el('button', { type: 'button', 'class': 'btn', id: cid('btn') }, o.label, controlTarget(container));
    if (o.onClick) b.addEventListener('click', o.onClick);
    return b;
  }

  /* ---------- maths ---------- */
  function renderMaths(root) {
    if (typeof window.renderMathInElement !== 'function') return;
    try {
      window.renderMathInElement(root || document.body, {
        delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
        ignoredClasses: ['nomath', 'fig-stage'], throwOnError: false
      });
    } catch (e) { console.error('PIFM maths:', e); }
  }
  // KaTeX into one element (for figure controls, legends or readouts).
  function tex(elm, src, display) {
    if (!window.katex) { elm.textContent = src; return elm; }
    try { window.katex.render(src, elm, { displayMode: !!display, throwOnError: false }); } catch (e) { elm.textContent = src; }
    return elm;
  }

  /* ---------- the BibTeX copy button ---------- */
  function setupCopy() {
    [].forEach.call(document.querySelectorAll('[data-copy]'), function (b) {
      var target = document.getElementById(b.getAttribute('data-copy'));
      var status = b.parentNode.querySelector('.cite-status');
      if (!target) return;
      function say(msg) { if (status) status.textContent = msg; }
      function selectText() {
        var r = document.createRange(); r.selectNodeContents(target);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      }
      function fallback() {
        selectText();
        var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        say(ok ? 'Copied.' : 'Selected: press Ctrl+C or ⌘C to copy.');
      }
      b.addEventListener('click', function () {
        var txt = target.textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(function () { say('Copied.'); }, fallback);
        } else fallback();
      });
    });
  }

  /* ---------- the figure registry ---------- */
  var specs = {}, figs = {}, started = false;
  function register(id, spec) {
    specs[id] = spec;
    if (started) startFigure(id);
  }
  function showError(fig, err) {
    console.error('PIFM figure ' + fig.id + ':', err);
    clear(fig.stage);
    el('p', { 'class': 'fig-error' }, 'This figure could not be drawn.', fig.stage);
  }
  // While fig.redrawing is true the stage is being emptied and redrawn: a figure's blur handler can
  // check it and keep its selection. If keyboard focus was inside the stage, it returns to the
  // focusable element in the same position afterwards.
  function drawFigure(fig) {
    var spec = specs[fig.id];
    fig.width = Math.floor(fig.stage.clientWidth);
    fig.narrow = fig.width < 520;
    var act = document.activeElement, refocus = -1;
    if (act && act !== document.body && fig.stage.contains(act)) refocus = [].indexOf.call(fig.stage.querySelectorAll('[tabindex]'), act);
    fig.redrawing = true;
    try {
      clear(fig.stage);
      try { spec.draw(fig); fig.drawn = (fig.drawn || 0) + 1; fig.root.setAttribute('data-drawn', String(fig.drawn)); }
      catch (e) { showError(fig, e); fig.root.setAttribute('data-drawn', 'error'); }
      if (refocus >= 0) { var f = fig.stage.querySelectorAll('[tabindex]')[refocus]; if (f) f.focus({ preventScroll: true }); }
    } finally { fig.redrawing = false; }
  }
  function startFigure(id) {
    var root = document.getElementById(id), spec = specs[id];
    if (!root) { console.error('PIFM: no element #' + id + ' for a registered figure'); return; }
    if (figs[id]) return;
    function part(cls, tag) { var x = root.querySelector(':scope > .' + cls); if (!x) { x = el(tag || 'div', { 'class': cls }); root.insertBefore(x, root.querySelector('figcaption')); } return x; }
    var fig = {
      id: id, root: root, controls: part('fig-controls'), stage: part('fig-stage'), legendEl: part('fig-legend', 'ul'),
      caption: root.querySelector('figcaption'), width: 0, narrow: false, state: {},
      data: window.PIFM_DATA || {}
    };
    fig.redraw = function () { drawFigure(fig); };
    figs[id] = fig;
    try { if (spec.init) spec.init(fig); }
    catch (e) { showError(fig, e); root.setAttribute('data-drawn', 'error'); return; }
    drawFigure(fig);
    var last = fig.width, timer = null;
    if ('ResizeObserver' in window) {
      new ResizeObserver(function () {
        var w = Math.floor(fig.stage.clientWidth);
        if (w === last || w <= 0) return;
        clearTimeout(timer);
        timer = setTimeout(function () { last = Math.floor(fig.stage.clientWidth); if (last !== fig.width) drawFigure(fig); }, 80);
      }).observe(fig.stage);
    } else {
      window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(function () { if (Math.floor(fig.stage.clientWidth) !== fig.width) drawFigure(fig); }, 120); });
    }
  }
  function start() {
    if (started) return;
    started = true;
    renderMaths(document.body);   // before the figures draw, so no SVG text is ever touched by auto-render
    setupCopy();
    Object.keys(specs).forEach(startFigure);
    // A figure whose script did not load, or threw before it registered, still says so on the page.
    [].forEach.call(document.querySelectorAll('figure.fig[id]'), function (root) {
      if (specs[root.id]) return;
      var stage = root.querySelector(':scope > .fig-stage');
      showError({ id: root.id, stage: stage || root }, 'no figure script registered');
      [].forEach.call(root.querySelectorAll(':scope > .fig-controls, :scope > .fig-legend'), clear);
      root.setAttribute('data-drawn', 'error');
    });
    window.PIFM.ready = true;
    document.documentElement.setAttribute('data-figs-ready', '1');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else setTimeout(start, 0);

  window.PIFM = {
    register: register, figures: figs, ready: false,
    svg: svg, el: el, clear: clear, newSvg: newSvg, text: text,
    scale: scale, ticks: niceTicks, clamp: clamp, fmt: fmt, rng: rng, textWidth: textWidth,
    textSize: figTextSize, textSizeSmall: figTextSmall, uid: uid,
    color: color, mix: mix, hatch: hatch,
    matrix: matrix, graph: graph, axis: axis, legend: legend,
    segmented: segmented, stepSlider: stepSlider, button: button,
    renderMaths: renderMaths, tex: tex
  };
})();
