/* fig-independent: "A link predictor scores one pair at a time".
   Left: the square (cycle 0-1-2-3 observed, diagonals e02 and e13 masked).
   Right: the four outcomes for the two diagonals, each with two bars on one common 0-1 scale:
   the true probability (ink) and the probability when each diagonal is sampled on its own at the
   prior's 0.6 (blue). The invalid outcomes (the diagonals disagree) are grouped, their blue bars
   hatched, and their total is stated. Static figure, no controls.
   Every number comes from window.PIFM_DATA.toy. */
(function () {
  'use strict';
  var P = window.PIFM;
  var ID = 'fig-independent';

  // ---- self-test: the data this figure needs ----
  function checkData(d) {
    var t = d && d.toy, errs = [];
    if (!t) return ['PIFM_DATA.toy is missing'];
    if (typeof t.prior_p !== 'number' || !(t.prior_p > 0 && t.prior_p < 1)) errs.push('toy.prior_p must be a number in (0,1)');
    if (!Array.isArray(t.modes) || !t.modes.length) errs.push('toy.modes must be a non-empty array');
    else t.modes.forEach(function (m, k) {
      if (!m || !Array.isArray(m.a) || m.a.length !== 2 || typeof m.p !== 'number') errs.push('toy.modes[' + k + '] must be {a:[0|1,0|1], p:number}');
    });
    return errs;
  }

  // The four outcomes for [e02, e13], in display order: valid first, then invalid.
  var OUTCOMES = [
    { a: [1, 1], label: '[1,1] both diagonals', valid: true },
    { a: [0, 0], label: '[0,0] neither diagonal', valid: true },
    { a: [1, 0], label: ['[1,0] e', '02', ' only'], valid: false },
    { a: [0, 1], label: ['[0,1] e', '13', ' only'], valid: false }
  ];

  // Text with an optional subscript: str, or [base, sub, rest].
  function label(parent, str, x, y, cls, anchor) {
    var t = P.svg('text', { x: x, y: y, 'class': cls, 'text-anchor': anchor || 'start' }, parent);
    if (typeof str === 'string') { t.textContent = str; return t; }
    t.appendChild(document.createTextNode(str[0]));
    P.svg('tspan', { dy: '0.32em', 'class': 'independent-sub', text: str[1] }, t);
    if (str[2]) P.svg('tspan', { dy: '-0.32em', text: str[2] }, t);
    return t;
  }

  function probs(toy) {
    var p = toy.prior_p;
    return OUTCOMES.map(function (o) {
      var truth = 0;
      toy.modes.forEach(function (m) { if (m.a[0] === o.a[0] && m.a[1] === o.a[1]) truth += m.p; });
      var indep = (o.a[0] ? p : 1 - p) * (o.a[1] ? p : 1 - p);
      return { o: o, truth: truth, indep: indep };
    });
  }

  // A tiny square glyph: four corner nodes, the cycle in ink, the present diagonals in red.
  function glyph(svg, x, y, s, a) {
    var g = P.svg('g', { 'class': 'independent-glyph', transform: 'translate(' + x + ',' + y + ')' }, svg);
    var c = [[0, 0], [s, 0], [s, s], [0, s]];
    for (var k = 0; k < 4; k++) {
      var u = c[k], v = c[(k + 1) % 4];
      P.svg('line', { x1: u[0], y1: u[1], x2: v[0], y2: v[1], 'class': 'pf-edge observed' }, g);
    }
    if (a[0]) P.svg('line', { x1: 0, y1: 0, x2: s, y2: s, 'class': 'pf-edge masked-edge independent-gdiag' }, g);
    if (a[1]) P.svg('line', { x1: s, y1: 0, x2: 0, y2: s, 'class': 'pf-edge masked-edge independent-gdiag' }, g);
    c.forEach(function (q) { P.svg('circle', { cx: q[0], cy: q[1], r: 2.6, 'class': 'pf-ink' }, g); });
  }

  P.register(ID, {
    init: function (fig) {
      var errs = checkData(fig.data);
      fig.state.errs = errs;
      if (errs.length) { console.error(ID + ': data check failed: ' + errs.join('; ')); return; }
      P.legend(fig, [
        { kind: 'line', color: P.color.ink, label: 'observed edge' },
        { kind: 'dash', color: P.color.masked, label: 'masked pair' },
        { kind: 'swatch', color: P.color.ink, label: 'true probability' },
        { kind: 'swatch', color: P.color.prior, label: 'the prior, each diagonal sampled on its own' }
      ]);
    },

    draw: function (fig) {
      if (fig.state.errs && fig.state.errs.length) {
        P.el('p', { 'class': 'fig-placeholder' }, 'Figure data missing: ' + fig.state.errs.join('; '), fig.stage);
        return;
      }
      var toy = fig.data.toy, rows = probs(toy), pct = function (x) { return P.fmt.pct(x, 0); };
      var invalidTotal = rows.reduce(function (s, r) { return s + (r.o.valid ? 0 : r.indep); }, 0);
      var invalidTrue = rows.reduce(function (s, r) { return s + (r.o.valid ? 0 : r.truth); }, 0);

      var W = fig.width, narrow = fig.narrow;

      // ---- right panel geometry (the outcomes) ----
      var HEAD = 22, ROW = 52, GROUP_GAP = 16, G = narrow ? 34 : 38, BAR = 12;
      var outH = 2 * HEAD + 4 * ROW + GROUP_GAP - 6;

      // ---- left panel: the square ----
      var S = narrow ? Math.min(176, W * 0.52) : Math.min(210, Math.round(W * 0.31));
      var gapX = 40, gapY = 22;
      var ox = narrow ? 0 : S + gapX, oy = narrow ? S + gapY : 0;
      var RW = W - ox;
      var H = narrow ? oy + outH : Math.max(S, outH);

      var aria = 'Left: the square, four nodes in an observed cycle 0–1–2–3 with the two diagonals e02 and e13 masked. ' +
        'Right: the probability of each outcome for the two diagonals. ' +
        rows.map(function (r) { return (typeof r.o.label === 'string' ? r.o.label : r.o.label.join('')) + ': true ' + pct(r.truth) + ', each diagonal sampled on its own ' + pct(r.indep); }).join('; ') +
        '. Sampled on its own, invalid outcomes (diagonals disagree) occur ' + pct(invalidTotal) + ' of the time; in truth ' + pct(invalidTrue) + '.';
      var svg = P.newSvg(fig.stage, W, H, aria);
      // hatching for the invalid blue bars: ground-coloured stripes laid over the solid blue bar
      var stripes = P.hatch(svg, { gap: 4, ground: false, cls: 'independent-stripe' });

      // The square
      var sx = narrow ? Math.round((W - S) / 2) : 0, sy = narrow ? 0 : Math.round((H - S) / 2);
      var gr = P.graph(svg, {
        pos: [[0, 0], [1, 0], [1, 1], [0, 1]], width: S, height: S, x: sx, y: sy, pad: 16, r: 13,
        edges: [
          { i: 0, j: 1, cls: 'observed' }, { i: 1, j: 2, cls: 'observed' }, { i: 2, j: 3, cls: 'observed' }, { i: 3, j: 0, cls: 'observed' },
          { i: 0, j: 2, cls: 'masked-edge' }, { i: 1, j: 3, cls: 'masked-edge' }
        ],
        labels: true
      });
      gr.group.setAttribute('class', 'pf-graph independent-square');
      // Diagonal labels on the upper quarter of each diagonal, with a ground-coloured halo.
      function onDiag(i, j, t) { var a = gr.xy(i), b = gr.xy(j); return [sx + a[0] + t * (b[0] - a[0]), sy + a[1] + t * (b[1] - a[1])]; }
      var p02 = onDiag(0, 2, 0.3), p13 = onDiag(1, 3, 0.3);
      label(svg, ['e', '02'], p02[0], p02[1] + 5, 'pf-text independent-halo', 'middle');
      label(svg, ['e', '13'], p13[0], p13[1] + 5, 'pf-text independent-halo', 'middle');

      // ---- the outcomes ----
      var valW = P.textWidth('100%', 12) + 8;
      var bx = ox + G + 16;
      var bracketRoom = P.textWidth(pct(invalidTotal) + ' invalid', 13.5, true) + 22;
      var xs = P.scale([0, 1], [bx, ox + RW - valW]);
      // keep the bracket inside the stage: it sits after the longest invalid bar and its value
      var maxInvalid = Math.max.apply(null, rows.filter(function (r) { return !r.o.valid; }).map(function (r) { return Math.max(r.indep, r.truth); }));
      if (xs(maxInvalid) + valW + bracketRoom > ox + RW) xs = P.scale([0, 1], [bx, bx + (ox + RW - bracketRoom - valW - bx) / maxInvalid]);

      var y = oy, barYs = {};
      [true, false].forEach(function (valid, gi) {
        var head = valid ? 'valid: the diagonals agree' : 'invalid: the diagonals disagree';
        P.text(svg, head, ox, y + 14, { cls: 'independent-head' });
        y += HEAD;
        var top = y;
        rows.filter(function (r) { return r.o.valid === valid; }).forEach(function (r, k) {
          var ry = y;
          glyph(svg, ox + 2, ry + (47 - G) / 2 + 1, G - 4, r.o.a);
          label(svg, r.o.label, bx, ry + 11, 'pf-text independent-rowlab');
          [['truth', 'pf-ink', ry + 18], ['indep', 'pf-prior', ry + 35]].forEach(function (b) {
            var v = r[b[0]], w = xs(v) - bx;
            if (w > 0.5) {
              P.svg('rect', { x: bx, y: b[2], width: w, height: BAR, rx: 2, 'class': b[1] + ' independent-bar' }, svg);
              if (!valid && b[0] === 'indep') P.svg('rect', { x: bx, y: b[2], width: w, height: BAR, rx: 2, fill: stripes, 'class': 'independent-stripes' }, svg);
            }
            P.text(svg, pct(v), bx + Math.max(w, 0) + 5, b[2] + BAR - 2 + (v === 0 ? 2 : 0), { cls: 'independent-val' + (v === 0 ? ' pf-text-muted' : '') });
            if (!valid && b[0] === 'indep') barYs[k] = { y: b[2] + BAR / 2, x: bx + w + 5 + P.textWidth(pct(v), 12) };
          });
          y += ROW;
        });
        // the zero line of the common scale, one per group
        P.svg('line', { x1: bx - 0.5, x2: bx - 0.5, y1: top + 18, y2: y - ROW + 47, 'class': 'independent-zero' }, svg);
        if (gi === 0) y += GROUP_GAP;
      });

      // Bracket joining the two hatched blue bars, with the invalid total.
      if (barYs[0] && barYs[1]) {
        var bxk = Math.max(barYs[0].x, barYs[1].x) + 10, y0 = barYs[0].y, y1 = barYs[1].y;
        P.svg('path', { d: 'M' + (bxk - 5) + ' ' + y0 + 'H' + bxk + 'V' + y1 + 'H' + (bxk - 5), 'class': 'independent-bracket' }, svg);
        var ty = (y0 + y1) / 2 + 5;
        var tt = P.svg('text', { x: bxk + 7, y: ty, 'class': 'pf-text' }, svg);
        P.svg('tspan', { 'class': 'pf-bold', text: pct(invalidTotal) }, tt);
        P.svg('tspan', { text: ' invalid' }, tt);
      }
    }
  });
})();
