/* fig-task: "Part of a graph is hidden".
   The running graph (data.graph) shown two ways: a node-link drawing and its adjacency matrix.
   One segmented control with three states:
     truth    "Full graph"       every true edge in ink, in both views
     mask     "Mask"             (at rest) observed edges ink; masked pairs red: strong red = truly an edge,
                                 pale red = truly a non-edge; masked true edges dashed red in the drawing
     observe  "What we observe"  only observed edges; masked pairs hatched ("unknown"), as in fig-pipeline
   Pointing at (or tapping) a matrix cell highlights the pair in the drawing; pointing at an edge in the
   drawing highlights its two matrix cells. Every number comes from window.PIFM_DATA.graph. */
(function () {
  'use strict';
  var P = window.PIFM;

  /* ---------- self-test of the data this figure needs ---------- */
  function checkData(d) {
    var g = d && d.graph, errs = [];
    if (!g) return ['PIFM_DATA.graph is missing'];
    var n = g.n, np = n * (n - 1) / 2;
    if (!(n > 1)) errs.push('graph.n is not a node count');
    if (!Array.isArray(g.pos) || g.pos.length !== n) errs.push('graph.pos must have one position per node');
    ['pairs', 'truth', 'observed'].forEach(function (k) {
      if (!Array.isArray(g[k]) || g[k].length !== np) errs.push('graph.' + k + ' must have ' + np + ' entries');
    });
    if (errs.length) return errs;
    var e = 0, mp = 0, me = 0;
    for (var k = 0; k < np; k++) {
      var p = g.pairs[k];
      if (!(p[0] < p[1] && p[1] < n)) { errs.push('graph.pairs[' + k + '] is not a pair i<j<n'); break; }
      e += g.truth[k]; if (!g.observed[k]) { mp++; me += g.truth[k]; }
    }
    if (g.n_edges != null && e !== g.n_edges) errs.push('graph.n_edges (' + g.n_edges + ') does not match truth (' + e + ')');
    if (g.n_masked_pairs != null && mp !== g.n_masked_pairs) errs.push('graph.n_masked_pairs does not match observed');
    if (g.n_masked_edges != null && me !== g.n_masked_edges) errs.push('graph.n_masked_edges does not match truth and observed');
    return errs;
  }

  /* ---------- counts, computed from the arrays ---------- */
  function counts(g) {
    var c = { n: g.n, pairs: g.pairs.length, edges: 0, masked: 0, maskedEdges: 0 };
    for (var k = 0; k < g.pairs.length; k++) {
      c.edges += g.truth[k];
      if (!g.observed[k]) { c.masked++; c.maskedEdges += g.truth[k]; }
    }
    c.obsEdges = c.edges - c.maskedEdges;
    return c;
  }

  var STATES = [
    { value: 'truth', label: 'Full graph' },
    { value: 'mask', label: 'Mask' },
    { value: 'observe', label: 'What we observe' }
  ];

  /* ---------- legend: a matrix-cell glyph, optionally with a line sample for the drawing ---------- */
  function legend(fig, items) {
    var ul = P.clear(fig.legendEl);
    items.forEach(function (it) {
      var li = P.el('li', null, null, ul);
      var w = it.line ? 40 : 14;
      var s = P.svg('svg', { width: w, height: 14, viewBox: '0 0 ' + w + ' 14', 'aria-hidden': 'true', focusable: 'false' }, li);
      P.svg('rect', { x: 0.5, y: 0.5, width: 13, height: 13, fill: it.hatch ? P.hatch(s, { gap: 4 }) : it.fill, 'class': 'task-key-cell' }, s);
      if (it.line) P.svg('line', { x1: 20, x2: 39, y1: 7, y2: 7, 'class': 'pf-edge ' + it.line }, s);
      P.el('span', null, it.label, li);
    });
  }

  P.register('fig-task', {
    init: function (fig) {
      fig.state.view = 'mask';
      fig.state.hi = null;   // the highlighted pair [i, j], kept across redraws
      fig.state.errors = checkData(fig.data);
      if (fig.state.errors.length) return;
      var g = fig.data.graph, idx = {};
      g.pairs.forEach(function (p, k) { idx[p[0] + ',' + p[1]] = k; });
      fig.state.idx = idx;
      fig.state.c = counts(g);
      P.segmented(fig, {
        ariaLabel: 'Show', options: STATES, value: fig.state.view,
        onChange: function (v) { fig.state.view = v; fig.redraw(); }
      });
    },

    draw: function (fig) {
      var s = fig.state;
      if (s.errors && s.errors.length) {
        console.error('fig-task data check failed:', s.errors.join('; '));
        P.el('p', { 'class': 'fig-placeholder' }, 'The data for this figure is missing or malformed.', fig.stage);
        return;
      }
      var g = fig.data.graph, c = s.c, view = s.view, n = g.n;
      function pairAt(i, j) { var k = s.idx[Math.min(i, j) + ',' + Math.max(i, j)]; return { obs: g.observed[k] === 1, edge: g.truth[k] === 1 }; }

      /* ----- layout ----- */
      var W = fig.width, narrow = fig.narrow, gap = narrow ? 14 : 40, pad = 14;
      var xs = g.pos.map(function (p) { return p[0]; }), ys = g.pos.map(function (p) { return p[1]; });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var dx = (x1 - x0) || 1, dy = (y1 - y0) || 1;
      var M = narrow ? Math.min(W, 250) : P.clamp(Math.round(W * 0.38), 240, 330);   // matrix side
      var GW = narrow ? W : W - M - gap;                                                 // drawing width
      var GH = Math.round((GW - 2 * pad) * dy / dx + 2 * pad);                           // aspect kept
      var H = narrow ? GH + gap + M : Math.max(M, GH);
      var gx = 0, gy = narrow ? 0 : Math.round((H - GH) / 2);
      var mx = narrow ? Math.round((W - M) / 2) : W - M, my = narrow ? GH + gap : Math.round((H - M) / 2);
      // node radius from the closest pair of nodes in px; labels only when they fit
      var sc = (GW - 2 * pad) / dx, dmin = Infinity;
      for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) {
        dmin = Math.min(dmin, Math.hypot(g.pos[a][0] - g.pos[b][0], g.pos[a][1] - g.pos[b][1]));
      }
      var r = P.clamp(Math.floor(dmin * sc * 0.36), 4, 11), labels = r >= 8;
      var pos = g.pos.map(function (p) { return [(p[0] - x0) / dx, (p[1] - y0) / dy]; });

      var label = {
        truth: 'Node-link drawing and adjacency matrix of the running graph, with ' + c.n + ' nodes and ' + c.edges + ' edges, all shown.',
        mask: 'The running graph with ' + c.masked + ' of its ' + c.pairs + ' pairs masked. Red marks the masked pairs, strong red for the ' +
          c.maskedEdges + ' true edges (dashed in the drawing) and pale red for the ' + (c.masked - c.maskedEdges) + ' non-edges.',
        observe: 'What we observe of the running graph. The ' + c.obsEdges + ' observed edges are drawn, and the ' + c.masked + ' masked pairs are hatched as unknown.'
      }[view];
      var svg = P.newSvg(fig.stage, W, H, label);
      svg.classList.add('task-svg');
      var hidden = view === 'observe' ? P.hatch(svg, { gap: 4 }) : null;

      /* ----- matrix ----- */
      function cell(i, j) {
        var q = pairAt(i, j);
        if (view === 'truth' || q.obs) return { fill: q.edge ? P.color.ink : P.color.empty };
        if (view === 'mask') return { fill: q.edge ? P.color.masked : P.color.maskedNon };
        return { fill: hidden };          // observe: the truth behind a masked pair is not shown
      }
      var m = P.matrix(svg, {
        n: n, size: M, x: mx, y: my, cell: cell,
        onCell: function (i, j) { setHi(i, j); },
        onLeave: function (ev) { if (!ev || ev.pointerType === 'mouse') setHi(null); }
      });
      // a --bg ring under the kit's highlight ring, so the ring also shows on an ink cell
      var haloG = P.svg('g', { 'class': 'task-cell-halo', 'aria-hidden': 'true' });
      m.group.insertBefore(haloG, m.group.lastChild.previousSibling);   // kit order: cells, outlines, ring, frame

      /* ----- node-link drawing ----- */
      var edges = [];
      g.pairs.forEach(function (p, k) {
        if (!g.truth[k]) return;   // non-edges are not drawn as lines; the matrix shows them
        if (g.observed[k] || view === 'truth') edges.push({ i: p[0], j: p[1], cls: 'observed' });
        else if (view === 'mask') edges.push({ i: p[0], j: p[1], cls: 'masked-edge' });
      });
      var gr = P.graph(svg, { pos: pos, width: GW, height: GH, x: gx, y: gy, pad: pad, r: r, edges: edges, labels: labels });
      if (labels) gr.group.classList.add('task-labelled');
      // highlight layer under the edges, then wide invisible hit lines on top of the edges
      var hiG = P.svg('g', { 'class': 'task-hi', 'aria-hidden': 'true' }, gr.group);
      gr.group.insertBefore(hiG, gr.group.firstChild);
      var hitG = P.svg('g', { 'class': 'task-hit' }, gr.group);
      gr.group.insertBefore(hitG, gr.group.childNodes[2]);
      edges.forEach(function (e) {
        var p1 = gr.xy(e.i), p2 = gr.xy(e.j);
        var ln = P.svg('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], 'class': 'task-hitline' }, hitG);
        ln.addEventListener('pointermove', function () { setHi(e.i, e.j); });
        ln.addEventListener('pointerdown', function () { setHi(e.i, e.j); });
        ln.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') setHi(null); });
      });
      // a tap on empty space clears a touch highlight
      svg.addEventListener('pointerdown', function (ev) {
        var t = ev.target;
        if (t === svg || (t.classList && t.classList.contains('pf-matrix-frame'))) setHi(null);
      });

      /* ----- readout ----- */
      var out = P.el('p', { 'class': 'fig-readout task-readout', 'aria-live': 'polite' }, null, fig.stage);
      function rest() { return ''; }   // at rest the readout is empty: the paragraph above gives the counts
      function about(i, j) {
        var q = pairAt(i, j), head = 'Pair ' + i + '–' + j + ': ';
        if (view === 'truth') return head + (q.edge ? 'an edge.' : 'not an edge.');
        if (q.obs) return head + 'observed pair, ' + (q.edge ? 'an edge.' : 'not an edge.');
        if (view === 'mask') return head + 'masked pair, truly ' + (q.edge ? 'an edge.' : 'a non-edge.');
        return head + 'masked pair, unknown.';
      }

      /* ----- linked highlight ----- */
      function setHi(i, j) {
        P.clear(hiG); P.clear(haloG);
        gr.nodes.forEach(function (nd) { nd.classList.remove('task-node-hi'); });
        if (i == null) { s.hi = null; m.highlight(null); out.textContent = rest(); return; }
        var lo = Math.min(i, j), hi = Math.max(i, j);
        s.hi = [lo, hi];
        [[lo, hi], [hi, lo]].forEach(function (rc) {
          var bx = m.rect(rc[0], rc[1]);
          P.svg('rect', { x: bx.x - 1, y: bx.y - 1, width: bx.w + 2, height: bx.h + 2 }, haloG);
        });
        m.highlight(lo, hi);
        var p1 = gr.xy(lo), p2 = gr.xy(hi);
        P.svg('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], 'class': 'task-hi-line' }, hiG);
        gr.nodes[lo].classList.add('task-node-hi'); gr.nodes[hi].classList.add('task-node-hi');
        out.textContent = about(lo, hi);
      }
      if (s.hi) setHi(s.hi[0], s.hi[1]); else out.textContent = rest();

      /* ----- legend for the current state ----- */
      var ink = { fill: P.color.ink, line: 'observed' };
      if (view === 'truth') legend(fig, [{ fill: ink.fill, line: ink.line, label: 'edge' }]);
      else if (view === 'mask') legend(fig, [
        { fill: ink.fill, line: ink.line, label: 'observed edge' },
        { fill: P.color.masked, line: 'masked-edge', label: narrow ? 'masked, an edge' : 'masked pair, truly an edge' },
        { fill: P.color.maskedNon, label: narrow ? 'masked, a non-edge' : 'masked pair, truly a non-edge' }
      ]);
      else legend(fig, [
        { fill: ink.fill, line: ink.line, label: 'observed edge' },
        { hatch: true, label: 'masked pair, unknown' }
      ]);
    }
  });
})();
