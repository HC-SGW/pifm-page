/* fig-steps: "The flow on the running graph".
   The running graph (data.graph) across the step count K. A stepped slider over the flow's step counts
   (1, 2, 5, ... 100; at rest K = 1) with a row of dots above it: masked-pair AUC at each K.
   Main view: two score strips on one shared "score" axis, the prior (K = 0) on top as a fixed reference
   and the flow after the selected K below. Each strip is a mirrored histogram of the masked pairs in
   20 score bins: masked pairs that are truly edges (strong red) rise above the strip's centre line,
   masked pairs that are truly non-edges (pale red, red edge) hang below it. Each lane is a share of
   its own group (25 true edges, 94 non-edges), on one share scale for both lanes and every K.
   Beside the strips (above them on a phone): the adjacency matrix after K steps, observed edges ink,
   observed non-edges --c-empty (as in fig-task and fig-pipeline), masked pairs filled by their flow
   score (green, square-root ramp as in fig-pipeline), masked pairs that are truly edges outlined in red.
   Pointing at a matrix cell rings the pair and the bar that holds it in each strip, and names it in the
   readout; the pair stays selected when K changes. Pointing at a bar gives its count.
   AUC is in percent (data.graph.auc). Every number drawn comes from window.PIFM_DATA.graph. */
(function () {
  'use strict';
  var P = window.PIFM;
  var NB = 20;                               // score bins per strip

  /* ---------- self-test: the data this figure needs ---------- */
  function selfTest(d) {
    var e = [], g = d && d.graph;
    if (!g) return ['data.graph is missing'];
    ['n', 'pairs', 'truth', 'observed', 'steps', 'scores', 'auc'].forEach(function (f) { if (g[f] == null) e.push('graph.' + f + ' is missing'); });
    if (e.length) return e;
    var np = g.pairs.length;
    if (np !== g.n * (g.n - 1) / 2) e.push('graph.pairs has ' + np + ' entries, expected n(n-1)/2');
    if (g.truth.length !== np) e.push('graph.truth length');
    if (g.observed.length !== np) e.push('graph.observed length');
    if (!Array.isArray(g.steps) || g.steps[0] !== 0 || g.steps.indexOf(1) < 0) e.push('graph.steps must start at 0 and contain 1');
    (g.steps || []).forEach(function (k) {
      var s = g.scores[String(k)];
      if (!s || s.length !== np) e.push('graph.scores["' + k + '"] missing or wrong length');
      if (typeof g.auc[String(k)] !== 'number') e.push('graph.auc["' + k + '"] missing');
    });
    if (!g.observed.some(function (o) { return o === 0; })) e.push('graph has no masked pairs');
    return e;
  }

  function stepName(k, cap) {              // "Prior" / "After 1 step" / "After 5 steps"
    var s = k === 0 ? 'prior' : 'after ' + k + ' step' + (k === 1 ? '' : 's');
    return cap ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }
  function auc(x) { return P.fmt(x, 1); }                       // AUC in percent, as exported
  function binOf(v) { return Math.min(NB - 1, Math.max(0, Math.floor(v * NB))); }
  function ramp(v, meaning) { return P.mix(Math.sqrt(Math.max(0, v)), meaning); }   // as fig-pipeline
  function counts(g, masked, scores, truthV) {
    var c = []; for (var b = 0; b < NB; b++) c.push(0);
    masked.forEach(function (pk) { if (g.truth[pk] === truthV) c[binOf(scores[pk])]++; });
    return c;
  }

  P.register('fig-steps', {
    init: function (fig) {
      var errs = selfTest(fig.data);
      if (errs.length) { fig.state.errors = errs; console.error('fig-steps self-test failed:', errs); return; }
      var g = fig.data.graph, s = fig.state;
      s.Ks = g.steps.filter(function (k) { return k !== 0; });   // the prior is the fixed upper strip
      s.K = 1;
      s.focus = null;                        // the selected pair index (kept when K changes)
      s.masked = [];                         // pair indices of the masked pairs
      s.idx = {};
      g.pairs.forEach(function (p, k) { s.idx[p[0] + ',' + p[1]] = k; if (!g.observed[k]) s.masked.push(k); });
      s.nEdge = s.masked.filter(function (k) { return g.truth[k] === 1; }).length;
      // one count scale for every strip and every K, so the layout never moves with the slider
      s.nNon = s.masked.length - s.nEdge;
      s.maxE = 1; s.maxN = 1;
      g.steps.forEach(function (k) {
        s.maxE = Math.max.apply(null, [s.maxE].concat(counts(g, s.masked, g.scores[String(k)], 1)));
        s.maxN = Math.max.apply(null, [s.maxN].concat(counts(g, s.masked, g.scores[String(k)], 0)));
      });

      s.slider = P.stepSlider(fig, {
        label: 'Step count K', values: s.Ks.slice(), value: s.K,
        format: function (k) { return 'K = ' + k + ', AUC ' + auc(g.auc[String(k)]); },
        tickFormat: function (k) { return String(k); },
        onChange: function (k) { s.K = k; fig.redraw(); }
      });
      // A row of dots, AUC against K, aligned with the slider stops (drawn in draw(): it needs the width).
      s.aucRow = P.el('div', { 'class': 'steps-aucrow' }, null, null);
      s.slider.el.insertBefore(s.aucRow, s.slider.input);
    },

    draw: function (fig) {
      var s = fig.state;
      if (s.errors) {
        P.el('p', { 'class': 'fig-error' }, 'This figure is missing data: ' + s.errors.join('; ') + '.', fig.stage);
        return;
      }
      var g = fig.data.graph, K = s.K, W = fig.width, nar = fig.narrow;
      var kKey = String(K);
      var sc0 = g.scores['0'], scK = g.scores[kKey];
      var FS = 12;                           // label size used by this figure (steps.css sets .steps-t to 12 px)

      /* ---------- geometry ---------- */
      var titleH = 22, gapMS = nar ? 14 : 36;
      var lm = Math.ceil(P.textWidth('non-edges', FS)) + 14;   // left margin for the lane labels
      // Each lane shows a share of its own group (true edges, or non-edges), so the 25 edges read as
      // clearly as the 94 non-edges. One share scale for both lanes, both strips and every K.
      var laneFull = nar ? 44 : 60;
      var maxShare = Math.max(s.maxE / s.nEdge, s.maxN / s.nNon);
      function unitOf(truthV) { return laneFull / (maxShare * (truthV ? s.nEdge : s.nNon)); }   // px per masked pair
      var upH = laneFull + 2, downH = laneFull + 2;
      var stripH = titleH + 4 + upH + 3 + downH + 4;
      var axisH = 40, stripGap = 10;
      var blockH = 2 * stripH + stripGap + axisH;
      var S, mx, my, sx, sy, sw;              // matrix side and corner; strip block corner and width
      if (nar) {
        S = Math.round(Math.min(168, W * 0.47));
        mx = 0; my = 0; sx = 0; sy = S + gapMS; sw = W;
      } else {
        S = Math.round(Math.min(360, blockH - titleH, W * 0.38));
        mx = 0; my = titleH; sx = S + gapMS; sy = 0; sw = W - sx;
      }
      var plotX = sx + lm, plotW = sw - lm - 12, bw = plotW / NB;
      var H = Math.ceil(nar ? sy + blockH : Math.max(blockH, my + S + 2));

      var label = 'Scores of the ' + s.masked.length + ' masked pairs of the running graph (' + s.nEdge + ' truly edges), as shares of the true edges and of the non-edges in '
        + NB + ' score bins: the prior, AUC ' + auc(g.auc['0']) + ', and ' + stepName(K) + ', AUC ' + auc(g.auc[kKey]) + '. '
        + 'Beside them, the adjacency matrix ' + stepName(K) + ', masked pairs colored by their score.';
      var svg = P.newSvg(fig.stage, W, H, label);
      svg.classList.add('steps-svg');

      function swatchTitle(x, y, k) {        // small coloured square + "Prior, AUC 68.6"
        P.svg('rect', { x: x, y: y - 9.5, width: 10, height: 10, rx: 1, 'class': k === 0 ? 'pf-prior' : 'pf-flow', 'stroke-width': 0 }, svg);
        return P.text(svg, stepName(k, true), x + 16, y, { bold: true, cls: 'steps-title' });
      }

      /* ---------- matrix ---------- */
      if (!nar) swatchTitle(mx, my - 8, K);
      var cellFn = function (i, j) {
        var k = s.idx[i + ',' + j];
        if (g.observed[k]) return { fill: g.truth[k] ? P.color.ink : P.color.empty };
        return { fill: ramp(scK[k], 'flow'), outline: g.truth[k] === 1, className: 'steps-masked' };
      };
      var m = P.matrix(svg, {
        n: g.n, size: S, x: mx, y: my, cell: cellFn,
        onCell: function (i, j) { focus(s.idx[i + ',' + j]); },
        onLeave: function (ev) { if (!ev || ev.pointerType === 'mouse') focus(null); }   // a tap keeps its pair
      });
      m.group.classList.add('steps-mx');

      if (nar) {                              // phone: the matrix key sits in the space beside the matrix
        var lx = S + 14, ly = my + 12, row = 24;
        swatchTitle(lx, ly + 1, K); ly += 30;
        var key = [
          { kind: 'ink', text: ['observed edge'] },
          { kind: 'outline', text: ['masked pair,', 'truly an edge'] },
          { kind: 'ramp', text: ['masked pair, filled', 'by its flow score'] }
        ];
        key.forEach(function (it) {
          if (it.kind === 'ink') P.svg('rect', { x: lx, y: ly - 9, width: 11, height: 11, fill: P.color.ink }, svg);
          else if (it.kind === 'outline') { P.svg('rect', { x: lx, y: ly - 9, width: 11, height: 11, fill: ramp(0.35, 'flow') }, svg); P.svg('rect', { x: lx + 0.75, y: ly - 8.25, width: 9.5, height: 9.5, 'class': 'pf-cell-outline' }, svg); }
          else [0.05, 0.3, 1].forEach(function (v, q) { P.svg('rect', { x: lx + q * 4, y: ly - 9, width: 4, height: 11, fill: ramp(v, 'flow') }, svg); });
          it.text.forEach(function (tline, q) { P.text(svg, tline, lx + 18, ly + q * 15, { cls: 'steps-t' }); });
          ly += row + (it.text.length - 1) * 15;
        });
      }

      /* ---------- score strips ---------- */
      var xs = P.scale([0, 1], [plotX, plotX + plotW]);
      var ticks = nar ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
      var strips = [];                         // per strip: {k, scores, cy, e: counts, n: counts}

      function strip(y0, scores, k) {
        swatchTitle(sx, y0 + 15, k).textContent = stepName(k, true) + ', AUC ' + auc(g.auc[String(k)]);
        var cy = y0 + titleH + 4 + upH + 1.5;
        var gridG = P.svg('g', { 'class': 'pf-grid' }, svg);   // gridlines over the lanes only, never through the titles
        ticks.forEach(function (v) { P.svg('line', { x1: xs(v), x2: xs(v), y1: cy - 1.5 - upH, y2: cy + 1.5 + downH }, gridG); });
        P.svg('line', { x1: plotX, x2: plotX + plotW, y1: cy, y2: cy, 'class': 'steps-base' }, svg);
        var st = { k: k, scores: scores, cy: cy, e: counts(g, s.masked, scores, 1), n: counts(g, s.masked, scores, 0) };
        [[1, 'edges', -1, upH], [0, 'non-edges', 1, downH]].forEach(function (lane) {
          var truthV = lane[0], dir = lane[2], laneH = lane[3], c = truthV ? st.e : st.n;
          P.text(svg, lane[1], plotX - 10, cy + dir * (1.5 + Math.min(laneH, 40) / 2) + FS * 0.35, { anchor: 'end', cls: 'steps-t steps-lane' });
          var grp = P.svg('g', { 'class': truthV ? 'steps-bar-edge' : 'steps-bar-non' }, svg);
          var hitG = P.svg('g', { 'class': 'steps-hit' }, svg);
          c.forEach(function (n, b) {
            var x0 = plotX + b * bw;
            if (n > 0) {
              var h = n * unitOf(truthV);
              P.svg('rect', { x: x0 + 1, y: dir < 0 ? cy - 1.5 - h : cy + 1.5, width: Math.max(1, bw - 2), height: h }, grp);
            }
            P.svg('rect', { x: x0, y: dir < 0 ? cy - 1.5 - laneH : cy + 1.5, width: bw, height: laneH,
              'data-strip': strips.length, 'data-lane': truthV, 'data-bin': b }, hitG);
          });
        });
        strips.push(st);
      }
      var yA = sy, yB = sy + stripH + stripGap;
      strip(yA, sc0, 0);
      strip(yB, scK, K);
      var axisY = yB + stripH + 2;
      P.axis(svg, {
        scale: xs, orient: 'bottom', at: axisY, ticks: ticks,
        format: function (v) { return v === 0 || v === 1 ? String(v) : P.fmt(v, v === 0.5 ? 1 : 2); },
        title: 'score of the masked pair', titleGap: 32
      });

      /* ---------- focus: a pair (from the matrix) or a bar ---------- */
      var ringG = P.svg('g', { 'class': 'steps-ring' }, svg);
      var out = P.el('p', { 'class': 'fig-readout', 'aria-live': 'polite' }, null, fig.stage);
      function ringBar(si, truthV, b) {
        var st = strips[si], n = truthV ? st.e[b] : st.n[b], h = Math.max(n * unitOf(truthV), 3);
        var x0 = plotX + b * bw, y = truthV ? st.cy - 1.5 - h : st.cy + 1.5;
        P.svg('rect', { x: x0 - 0.5, y: y - 1.5, width: bw + 1, height: h + 3, rx: 1.5, 'class': 'steps-hi' }, ringG);
      }
      function lo(b) { return P.fmt(b / NB, 2); }
      function hi(b) { return P.fmt((b + 1) / NB, 2); }
      function focusBar(si, truthV, b) {
        P.clear(ringG); m.highlight(null);
        ringBar(si, truthV, b);
        var st = strips[si], n = truthV ? st.e[b] : st.n[b];
        P.clear(out);
        out.appendChild(document.createTextNode(stepName(st.k, true) + ': '));
        P.el('strong', null, String(n), out);
        out.appendChild(document.createTextNode(' masked ' + (n === 1 ? 'pair' : 'pairs') + ' that ' + (n === 1 ? 'is' : 'are') + ' truly '
          + (truthV ? (n === 1 ? 'an edge' : 'edges') : (n === 1 ? 'a non-edge' : 'non-edges')) + ' (of ' + (truthV ? s.nEdge : s.nNon) + '), with scores from ' + lo(b) + ' to ' + hi(b) + '.'));
      }
      function focus(k) {
        s.focus = k;
        P.clear(ringG);
        if (k == null) { m.highlight(null); out.textContent = ''; return; }
        var p = g.pairs[k];
        m.highlight(p[0], p[1]);
        if (g.observed[k]) { out.textContent = 'Pair ' + p[0] + '–' + p[1] + ': observed, ' + (g.truth[k] ? 'an edge.' : 'not an edge.'); return; }
        strips.forEach(function (st, si) { ringBar(si, g.truth[k], binOf(st.scores[k])); });
        P.clear(out);
        out.appendChild(document.createTextNode('Masked pair ' + p[0] + '–' + p[1] + ', truly ' + (g.truth[k] ? 'an edge' : 'a non-edge') + ': prior '));
        P.el('strong', null, P.fmt(sc0[k], 2), out);
        out.appendChild(document.createTextNode(', ' + stepName(K) + ' '));
        P.el('strong', null, P.fmt(scK[k], 2), out);
        out.appendChild(document.createTextNode('.'));
      }
      function onBar(ev) {
        var t = ev.target, b = t && t.getAttribute && t.getAttribute('data-bin');
        if (b == null) return;
        s.focus = null;
        focusBar(+t.getAttribute('data-strip'), +t.getAttribute('data-lane'), +b);
      }
      svg.addEventListener('pointermove', onBar);
      svg.addEventListener('pointerdown', function (ev) {
        onBar(ev);
        if (ev.target === svg) focus(null);   // a tap on empty space clears
      });
      svg.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') focus(null); });
      focus(s.focus);

      /* ---------- legend (HTML on desktop; the phone draws its matrix key beside the matrix) ---------- */
      if (nar) P.legend(fig, []);
      else P.legend(fig, [
        { kind: 'swatch', color: P.color.ink, label: 'observed edge' },
        { kind: 'outline', color: P.color.masked, label: 'masked pair, truly an edge' },
        { kind: 'swatch', color: ramp(0.6, 'flow'), label: 'masked pair, filled by its flow score' }
      ]);

      drawAucRow(fig);
    }
  });

  /* The row of dots above the slider: masked-pair AUC at each stop, the chosen one ringed.
     It sits inside the slider's own box, so its x positions follow the tick labels (8 px inset each side). */
  function drawAucRow(fig) {
    var s = fig.state, g = fig.data.graph, host = s.aucRow;
    if (!host) return;
    P.clear(host);
    var w = Math.round(host.getBoundingClientRect().width || s.slider.el.getBoundingClientRect().width);
    if (!w) return;
    var h = fig.narrow ? 34 : 40, inset = 8, n = s.Ks.length;
    var vals = s.Ks.map(function (k) { return g.auc[String(k)]; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var y = P.scale([lo, hi], [h - 7, 9]);
    var x = function (i) { return inset + (n > 1 ? i * (w - 2 * inset) / (n - 1) : 0); };
    var svg = P.newSvg(host, w, h, 'Masked-pair AUC of the running graph at each step count: '
      + s.Ks.map(function (k, i) { return 'K = ' + k + ' ' + auc(vals[i]); }).join(', ') + '.');
    svg.classList.add('steps-svg');
    P.svg('path', { d: 'M' + vals.map(function (v, i) { return x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' L'), 'class': 'steps-aucline' }, svg);
    var iHi = vals.indexOf(hi), iOn = s.Ks.indexOf(s.K);
    s.Ks.forEach(function (k, i) {
      var on = i === iOn;
      P.svg('circle', { cx: x(i), cy: y(vals[i]), r: on ? 5.5 : 3.8, 'class': 'pf-flow pf-dot' }, svg);
      if (on) P.svg('circle', { cx: x(i), cy: y(vals[i]), r: 8, 'class': 'steps-hi' }, svg);
    });
    // One word of key, placed on the side away from the highest dot.
    var right = iHi < n / 2;
    P.text(svg, 'AUC', right ? w - 2 : 2, 11, { anchor: right ? 'end' : 'start', cls: 'steps-t steps-lane' });
  }
})();
