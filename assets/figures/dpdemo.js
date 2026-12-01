/* fig-dpdemo: "Distortion and perception, on an image and on a graph".
   Two rows (Image, Graph) by four columns (Truth, Observed, Lowest distortion: the posterior mean,
   Perfect perception: a posterior sample). Everything is computed here by enumerating the candidates
   that agree with the observation:
     Image  a real photograph (the raccoon of scipy.misc.face, public domain; data/dpdemo-image.js, written
            by tools/make_dpdemo_image.py). A 128 x 128 grey crop is split into a low-frequency part L and
            the rest H. The observation is L (the photo at 1/8 of the resolution, drawn as 8 x 8 px blocks).
            The 49 candidates are L + H shifted by (dx, dy), dx, dy in -3..3, clipped to 0..255: all sharp,
            all with the same coarse picture; the unshifted one is the truth. Distortion is mean squared
            error per pixel on the 0..255 scale.
     Graph  the square (PIFM_DATA.toy): the cycle is observed, the two diagonals are hidden and always
            agree, both present (0.6) or both absent (0.4). Distortion is counted over the 2 diagonals.
   Distortion = expected squared error against the truth, the truth drawn from the same candidates:
     posterior mean    sum_k p_k (1 - p_k)           (graph 0.48; image about 549)
     posterior sample  E || X - X' ||^2, X, X' iid   (graph 0.96; image twice the mean's)
   The photo's pixels are literal greys on a <canvas> (the one exception to "colours only through tokens");
   the square is ink and grey on tokens. This figure is about the theory, not yet about the prior (blue)
   or the flow (green). "New sample" redraws both samples; the two mean columns never change. */
(function () {
  'use strict';
  var P = window.PIFM;
  var ID = 'fig-dpdemo';

  /* ---------- the image model: built from window.PIFM_DPDEMO (data/dpdemo-image.js) ---------- */
  // Candidates are integers on the 0..255 grey scale:
  //   candidate(dx, dy)[i][j] = clip(L[i][j] + H[r + i - dy][r + j - dx], 0, 255), dx, dy in -r..r.
  function bytes(b64) {
    var bin = atob(b64), a = new Uint8Array(bin.length);
    for (var k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
    return a;
  }
  function checkImage(d) {
    if (!d || typeof d.n !== 'number' || typeof d.r !== 'number' || typeof d.f !== 'number' || typeof d.L !== 'string' || typeof d.H !== 'string') return ['window.PIFM_DPDEMO is missing (data/dpdemo-image.js)'];
    return [];
  }
  function imageModel(d) {
    var n = d.n, r = d.r, m = n + 2 * r, np = n * n;
    var lb = bytes(d.L), hb = bytes(d.H);
    if (lb.length !== np || hb.length !== m * m) throw new Error('PIFM_DPDEMO: L or H has the wrong size');
    var L = new Int16Array(np), H = new Int16Array(m * m), k;
    for (k = 0; k < np; k++) L[k] = lb[k] - d.lOffset;
    for (k = 0; k < m * m; k++) H[k] = d.hScale * (hb[k] - 128);
    function candidate(dx, dy) {
      var out = new Uint8Array(np);
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        var v = L[i * n + j] + H[(r + i - dy) * m + (r + j - dx)];
        out[i * n + j] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
      return out;
    }
    var shifts = [];
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) shifts.push([dx, dy]);
    // Enumerate the candidates, all equally likely, keeping per-pixel sums S1 and sums of squares S2.
    var S1 = new Float64Array(np), S2 = new Float64Array(np);
    shifts.forEach(function (sh) {
      var c = candidate(sh[0], sh[1]);
      for (var p = 0; p < np; p++) { S1[p] += c[p]; S2[p] += c[p] * c[p]; }
    });
    // Distortion, as mean squared error per pixel against the truth, the truth drawn from the candidates:
    //   posterior mean    (1/K) sum_t MSE(mean, t)       = sum_p (K S2 - S1^2) / (K^2 n^2)
    //   posterior sample  (1/K^2) sum_s sum_t MSE(s, t)  = 2 sum_p (K S2 - S1^2) / (K^2 n^2)
    // Every term is an integer, so Q is exact (it stays far below 2^53).
    var K = shifts.length, Q = 0, mean = new Uint8Array(np);
    for (var p2 = 0; p2 < np; p2++) { Q += K * S2[p2] - S1[p2] * S1[p2]; mean[p2] = Math.round(S1[p2] / K); }
    // the observation: L sampled every f pixels (at the block centre), drawn as flat f x f blocks
    var f = d.f, obs = new Uint8Array(np);
    for (var i2 = 0; i2 < n; i2++) for (var j2 = 0; j2 < n; j2++) {
      var bi = Math.min(n - 1, Math.floor(i2 / f) * f + (f >> 1)), bj = Math.min(n - 1, Math.floor(j2 / f) * f + (f >> 1));
      var v2 = L[bi * n + bj];
      obs[i2 * n + j2] = v2 < 0 ? 0 : v2 > 255 ? 255 : v2;
    }
    return {
      n: n, f: f, count: K, shifts: shifts, candidate: candidate,
      truth: candidate(0, 0), obs: obs, mean: mean,
      dMean: Q / (K * K * np), dSample: 2 * Q / (K * K * np)
    };
  }

  /* ---------- exact enumeration: posterior mean and the two expected squared errors ----------
     cands: [{x: [values on the hidden entries], p: probability}], the posterior over what is hidden.
     The truth is itself a draw from cands, so the expectations run over the truth as well. */
  function sq(a, b) { var s = 0; for (var k = 0; k < a.length; k++) s += (a[k] - b[k]) * (a[k] - b[k]); return s; }
  function enumerate(cands) {
    var n = cands[0].x.length, mean = [], k;
    for (k = 0; k < n; k++) mean.push(0);
    cands.forEach(function (c) { for (var k = 0; k < n; k++) mean[k] += c.p * c.x[k]; });
    var dMean = 0, dSample = 0;
    cands.forEach(function (t) {
      dMean += t.p * sq(mean, t.x);                                        // the mean against the truth
      cands.forEach(function (s) { dSample += t.p * s.p * sq(s.x, t.x); }); // an independent draw against the truth
    });
    return { mean: mean, dMean: dMean, dSample: dSample };
  }
  function graphModel(toy) {
    var cands = toy.modes.map(function (m) { return { x: m.a.slice(), p: m.p }; });
    var r = enumerate(cands);
    return { cands: cands, mean: r.mean, dMean: r.dMean, dSample: r.dSample };
  }

  function checkData(d) {
    var t = d && d.toy, errs = [];
    if (!t || !Array.isArray(t.modes) || !t.modes.length) return ['PIFM_DATA.toy.modes is missing'];
    var tot = 0;
    t.modes.forEach(function (m, k) {
      if (!m || !Array.isArray(m.a) || m.a.length !== 2 || typeof m.p !== 'number') errs.push('toy.modes[' + k + '] must be {a:[0|1,0|1], p:number}');
      else tot += m.p;
    });
    if (!errs.length && Math.abs(tot - 1) > 1e-9) errs.push('toy.modes probabilities must sum to 1');
    return errs;
  }

  /* ---------- drawing ---------- */
  // One photo: a canvas painted at n x n with literal grey pixels, sized by CSS to the column (w x w).
  // blocky: the observation, scaled without smoothing so its blocks stay crisp.
  function drawPhoto(host, w, n, grey, blocky) {
    var cv = P.el('canvas', { width: n, height: n, 'aria-hidden': 'true', 'class': 'dpdemo-photo' + (blocky ? ' dpdemo-blocky' : '') }, null, host);
    cv.style.width = w + 'px';
    cv.style.height = w + 'px';
    var ctx = cv.getContext('2d');
    if (!ctx) return cv;
    var img = ctx.createImageData(n, n), px = img.data;
    for (var k = 0, q = 0; k < grey.length; k++, q += 4) { px[q] = px[q + 1] = px[q + 2] = grey[k]; px[q + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  // The square: cycle in ink, the two diagonals drawn by kind: 'truth' (ink), 'hidden' (hatched band),
  // a number in (0,1) (ink at that opacity, labelled), or 0 (absent).
  function drawSquare(host, w, side, diag, narrow) {
    var h = side;
    var svg = P.svg('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h, 'aria-hidden': 'true', focusable: 'false', 'class': 'pf-svg dpdemo-sq' }, host);
    var x0 = (w - side) / 2, r = narrow ? 4.5 : 6, pad = r + 2;
    var edges = [{ i: 0, j: 1 }, { i: 1, j: 2 }, { i: 2, j: 3 }, { i: 3, j: 0 }].map(function (e) { e.cls = 'observed dpdemo-e'; return e; });
    var dg = [{ i: 0, j: 2 }, { i: 1, j: 3 }];
    // vertical lines: they cross both diagonals at 45 degrees, so both bands look like a hatched cell
    var hatch = diag === 'hidden' ? P.hatch(svg, { gap: 4, angle: 90 }) : null;
    if (diag === 'hidden') dg.forEach(function (e) { e.cls = 'dpdemo-hdiag' + (narrow ? ' dpdemo-hdiag-n' : ''); edges.unshift(e); });
    else if (diag === 'truth' || diag === 1) dg.forEach(function (e) { e.cls = 'observed dpdemo-e'; edges.push(e); });
    else if (diag > 0) dg.forEach(function (e) { e.cls = 'observed dpdemo-e dpdemo-part'; edges.push(e); });
    var gr = P.graph(svg, { pos: [[0, 0], [1, 0], [1, 1], [0, 1]], width: side, height: side, x: x0, pad: pad, r: r, edges: edges });
    gr.group.classList.add('dpdemo-graph');
    gr.edges.forEach(function (ln) {
      if (hatch && ln.getAttribute('class').indexOf('dpdemo-hdiag') >= 0) ln.style.stroke = hatch;
      if (ln.getAttribute('class').indexOf('dpdemo-part') >= 0) ln.style.strokeOpacity = diag;
    });
    if (typeof diag === 'number' && diag > 0 && diag < 1) {
      // the value on each diagonal, on its upper part, with a ground-coloured halo; on a phone the
      // squares are small, so each label sits 15 px (across) from the upper end of its own diagonal:
      // clear of the corner node and far from the other label
      [[0, 2], [1, 3]].forEach(function (q) {
        var a = gr.xy(q[0]), b = gr.xy(q[1]);
        var u = narrow ? Math.min(0.3, 15 / (Math.abs(b[0] - a[0]) || 1)) : 0.3;
        var px = x0 + a[0] + u * (b[0] - a[0]), py = a[1] + u * (b[1] - a[1]);
        P.svg('text', { x: px, y: py + 4.5, 'text-anchor': 'middle', 'class': 'pf-text dpdemo-val' + (narrow ? ' dpdemo-val-n' : ''), text: P.fmt(diag, 1) }, svg);
      });
    }
    return svg;
  }

  function cell(parent, cls) { return P.el('div', { 'class': 'dpdemo-cell ' + (cls || '') }, null, parent); }

  // A readout: two key/value pairs. win: which of the two this estimate wins ('d' or 'p').
  // Distortion is an expectation over draws (of the truth and of the sample), so the key says "on average":
  // a sample that happens to equal the truth still carries the average error. On a phone the columns are
  // about 80 px wide, so the key and the values take their short forms and each stays on one line.
  function readout(parent, dist, distNote, perc, win, narrow) {
    var box = P.el('div', { 'class': 'dpdemo-rd' }, null, parent);
    P.el('div', { 'class': 'dpdemo-k' }, narrow ? 'Avg. distortion' : 'Distortion, on average', box);
    var d = P.el('div', { 'class': 'dpdemo-v' + (win === 'd' ? ' dpdemo-win' : '') }, null, box);
    P.el('strong', null, dist, d);
    d.appendChild(document.createTextNode(', ' + distNote));
    P.el('div', { 'class': 'dpdemo-k' }, 'Perception', box);
    P.el('div', { 'class': 'dpdemo-v' + (win === 'p' ? ' dpdemo-win' : '') }, perc, box);
    return box;
  }

  function plural(k, word) { return k + ' ' + word + (k === 1 ? '' : 's'); }
  function describeSample(s) {
    var dx = s.shift[0], dy = s.shift[1], parts = [];
    if (dx) parts.push(plural(Math.abs(dx), 'pixel') + (dx > 0 ? ' to the right' : ' to the left'));
    if (dy) parts.push(plural(Math.abs(dy), 'pixel') + (dy > 0 ? ' down' : ' up'));
    var img = parts.length ? 'a sharp photo whose fine detail is the truth\'s moved ' + parts.join(' and ') : 'the truth itself, by chance';
    var g = s.graph[0] ? 'both diagonals present, the same as the truth' : 'both diagonals absent, unlike the truth';
    return { img: img, graph: g };
  }

  // The note after a distortion value; narrow (a phone) words it shorter, so each value stays on one line.
  function lowestNote(narrow) { return narrow ? 'lowest' : 'the lowest'; }
  function twiceNote(dm, ds, narrow) {
    return Math.abs(ds - 2 * dm) <= 1e-9 * Math.max(1, Math.abs(ds)) ? (narrow ? 'double' : 'twice as high') : 'higher';
  }

  P.register(ID, {
    init: function (fig) {
      var s = fig.state;
      s.errs = checkData(fig.data).concat(checkImage(window.PIFM_DPDEMO));
      if (s.errs.length) { console.error(ID + ': data check failed: ' + s.errs.join('; ')); return; }
      var d = window.PIFM_DPDEMO;
      s.img = imageModel(d);
      s.graph = graphModel(fig.data.toy);
      // at rest: a photo sample that is not the truth (its detail shifted by d.rest);
      // the valid graph that differs from the truth (both absent)
      var restGraph = s.graph.cands.filter(function (c) { return c.x[0] === 0 && c.x[1] === 0; })[0];
      var rest = Array.isArray(d.rest) && (d.rest[0] || d.rest[1]) ? d.rest : [d.r, -d.r];
      s.sample = { shift: rest.slice(), pixels: s.img.candidate(rest[0], rest[1]), graph: restGraph ? restGraph.x : [0, 0] };
      s.rng = P.rng((Date.now() % 2147483647) || 1);
      s.fresh = false;
      var btn = P.button(fig, {
        label: 'New sample',
        onClick: function () {
          var r = s.rng, u = r(), acc = 0, pick = s.graph.cands[s.graph.cands.length - 1];
          for (var k = 0; k < s.graph.cands.length; k++) { acc += s.graph.cands[k].p; if (u < acc) { pick = s.graph.cands[k]; break; } }
          var sh = s.img.shifts[r.int(s.img.shifts.length)];
          s.sample = { shift: sh.slice(), pixels: s.img.candidate(sh[0], sh[1]), graph: pick.x };
          s.fresh = true;
          fig.redraw();
          var t = describeSample(s.sample);
          s.live.textContent = 'New posterior samples. Image: ' + t.img + '. Graph: ' + t.graph + '. The posterior means do not change.';
        }
      });
      btn.setAttribute('aria-label', 'New sample: draw new posterior samples for the image and the graph');
      s.live = P.el('span', { 'class': 'dpdemo-sr', 'aria-live': 'polite', role: 'status' }, '', fig.controls);
      // legend: what the hatch means (the hidden diagonals of the square)
      var ul = P.clear(fig.legendEl);
      var li = P.el('li', null, null, ul);
      var sv = P.svg('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', focusable: 'false' }, li);
      P.svg('rect', { x: 0.5, y: 0.5, width: 13, height: 13, fill: P.hatch(sv, { gap: 4 }), 'class': 'dpdemo-key-cell' }, sv);
      P.el('span', null, 'hidden', li);
    },

    draw: function (fig) {
      var s = fig.state;
      if (s.errs && s.errs.length) {
        P.el('p', { 'class': 'fig-placeholder' }, 'Figure data missing: ' + s.errs.join('; '), fig.stage);
        return;
      }
      var W = fig.width, narrow = fig.narrow;
      var L = narrow ? 0 : 52, G = narrow ? (W < 380 ? 8 : 10) : 14;
      var colW = Math.floor((W - L - (narrow ? 3 : 4) * G) / 4);
      var side = Math.min(colW, narrow ? colW : 124);
      var fmt = function (x) { return P.fmt(x, 2); };
      // the image distortions as whole numbers; on a phone without the thousands comma, so each value stays on one line
      var fmtI = function (x) { return narrow ? String(Math.round(x)) : P.fmt.int(x); };
      var im = s.img, gm = s.graph, sm = s.sample, fresh = s.fresh;
      s.fresh = false;
      var meanP = gm.mean[0];
      var t = describeSample(sm);

      var aria = 'Distortion and perception, shown on an image (top row) and on a graph (bottom row). ' +
        'Truth: a grey photograph of a raccoon\'s face, sharp, with fine fur and whiskers; ' +
        'and the square, four nodes in a cycle with both diagonals. ' +
        'Observed: the same face at one-eighth of the resolution, in coarse blocks; and the cycle with both diagonals hidden. ' +
        'Lowest distortion, the posterior mean: the average of the ' + im.count + ' sharp images that match that coarse picture, ' +
        'blurred because their fine detail differs and cancels, so it looks like no real photo, distortion ' + P.fmt.int(im.dMean) + ', the lowest possible; ' +
        'and both diagonals at ' + P.fmt(meanP, 1) + ', which is not a graph, distortion ' + fmt(gm.dMean) + ', the lowest possible. ' +
        'Perfect perception, a posterior sample: one of those ' + im.count + ' images drawn at random, ' + t.img + ', distortion ' + P.fmt.int(im.dSample) + '; ' +
        'and a valid graph, both diagonals present or both absent, here ' + t.graph + ', distortion ' + fmt(gm.dSample) + '. ' +
        'Distortion is the squared error against the truth, on average: per pixel on a 0 to 255 grey scale for the image, and over the two diagonals for the graph.';

      var grid = P.el('div', { 'class': 'dpdemo-grid' + (narrow ? ' dpdemo-narrow' : ''), role: 'img', 'aria-label': aria }, null, fig.stage);
      grid.style.gridTemplateColumns = (narrow ? '' : L + 'px ') + 'repeat(4, ' + colW + 'px)';
      grid.style.columnGap = G + 'px';

      // column headings
      if (!narrow) cell(grid, 'dpdemo-corner');
      [['Truth', ''], ['Observed', ''], ['Lowest distortion', narrow ? 'posterior mean' : 'the posterior mean'], ['Perfect perception', narrow ? 'posterior sample' : 'a posterior sample']].forEach(function (h) {
        var c = cell(grid, 'dpdemo-head');
        P.el('div', { 'class': 'dpdemo-h1' }, h[0], c);
        if (h[1]) P.el('div', { 'class': 'dpdemo-h2' }, h[1], c);
      });

      function rowLabel() { return cell(grid, narrow ? 'dpdemo-rowlab dpdemo-rowlab-n' : 'dpdemo-rowlab'); }
      function blank() { cell(grid, 'dpdemo-blank'); }

      /* --- image row --- */
      rowLabel().textContent = 'Image';
      drawPhoto(cell(grid, 'dpdemo-pic'), colW, im.n, im.truth);
      drawPhoto(cell(grid, 'dpdemo-pic'), colW, im.n, im.obs, true);
      drawPhoto(cell(grid, 'dpdemo-pic'), colW, im.n, im.mean);
      drawPhoto(cell(grid, 'dpdemo-pic dpdemo-sample' + (fresh ? ' dpdemo-fresh' : '')), colW, im.n, sm.pixels);
      if (!narrow) blank();
      blank(); blank();
      readout(cell(grid), fmtI(im.dMean), lowestNote(narrow), narrow ? 'looks unreal' : 'blurry: looks like no real photo', 'd', narrow);
      readout(cell(grid), fmtI(im.dSample), twiceNote(im.dMean, im.dSample, narrow), narrow ? 'looks real' : 'looks like a real photo', 'p', narrow);

      /* --- graph row --- */
      var gl = rowLabel(); gl.textContent = 'Graph'; gl.classList.add('dpdemo-second');
      ['truth', 'hidden', meanP, sm.graph[0] ? 1 : 0].forEach(function (d, k) {
        drawSquare(cell(grid, 'dpdemo-pic' + (k === 3 ? ' dpdemo-sample' + (fresh ? ' dpdemo-fresh' : '') : '') + (narrow ? '' : ' dpdemo-second')), colW, side, d, narrow);
      });
      if (!narrow) blank();
      blank(); blank();
      readout(cell(grid), fmt(gm.dMean), lowestNote(narrow), 'not a graph', 'd', narrow);
      readout(cell(grid), fmt(gm.dSample), twiceNote(gm.dMean, gm.dSample, narrow), 'a valid graph', 'p', narrow);
    }
  });
})();
