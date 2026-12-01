/* fig-toyflow: "The flow learns how edges move together".
   The exact flow for the square, simulated in the browser. Plane: x = score of the masked pair e02,
   y = score of the masked pair e13. Samples start at the prior's guess (toy.mean) plus Gaussian noise
   and move under the closed-form velocity toward the two valid outcomes (toy.modes).

   Velocity, for state x at time t, mean m, modes a with weights w, noise s:
     r_a ∝ w_a · exp(−|x − ((1−t) m + t a)|² / (2 (1−t)² s²))   (log space, normalised)
     v(x, t) = (Σ_a r_a a − x) / (1 − t)
   K Euler steps of size 1/K from t = 0; the last step starts at t = 1 − 1/K, so 1 − t is never 0.

   Every number drawn comes from window.PIFM_DATA.toy. The three simulation constants below are the
   figure's own settings, not results: sample count, start noise and the seed.
   SEED = 21: with 300 samples it gives exactly 0.60 / 0.40 / 0 at K = 100
   (K = 1: 1.00 / 0 / 0, K = 2: .93 / .07 / 0, K = 5: .67 / .33 / 0, K = 20: .61 / .39 / 0). */
(function () {
  'use strict';
  var P = window.PIFM;

  var N_SAMPLES = 300, NOISE_SD = 0.1, SEED = 21;
  var KS = [1, 2, 5, 20, 100], K_REST = 100, PLAY_MS = 2500;
  var LO = -0.1, HI = 1.1;   // plane domain: 0..1 plus a margin so the corner marks never touch the edge

  /* ---------- self-test of the data this figure needs ---------- */
  function checkData(d) {
    var t = d && d.toy, bad = [];
    if (!t) return ['PIFM_DATA.toy is missing'];
    if (!Array.isArray(t.mean) || t.mean.length !== 2 || t.mean.some(function (v) { return typeof v !== 'number'; })) bad.push('toy.mean must be two numbers');
    if (!Array.isArray(t.modes) || t.modes.length < 2) bad.push('toy.modes must list the valid outcomes');
    else t.modes.forEach(function (md, i) {
      if (!md || !Array.isArray(md.a) || md.a.length !== 2 || typeof md.p !== 'number' || !(md.p > 0)) bad.push('toy.modes[' + i + '] needs a:[x,y] and p > 0');
    });
    return bad;
  }

  /* ---------- the exact flow ---------- */
  function velocityTarget(toy, x, t) {   // Σ_a r_a a, the posterior mean of the end point given x at time t
    var m = toy.mean, s2 = 2 * (1 - t) * (1 - t) * NOISE_SD * NOISE_SD, logs = [], mx = -Infinity;
    toy.modes.forEach(function (md) {
      var cx = (1 - t) * m[0] + t * md.a[0], cy = (1 - t) * m[1] + t * md.a[1];
      var d = (x[0] - cx) * (x[0] - cx) + (x[1] - cy) * (x[1] - cy);
      var l = Math.log(md.p) - d / s2;
      logs.push(l); if (l > mx) mx = l;
    });
    var z = 0, mu = [0, 0];
    logs.forEach(function (l, i) { var e = Math.exp(l - mx); z += e; mu[0] += e * toy.modes[i].a[0]; mu[1] += e * toy.modes[i].a[1]; });
    return [mu[0] / z, mu[1] / z];
  }
  // Returns traj[i] = [[x,y] at step 0, …, at step K] for each sample i (same start cloud for every K).
  function simulate(toy, K) {
    var r = P.rng(SEED), h = 1 / K, out = [];
    for (var i = 0; i < N_SAMPLES; i++) {
      var x = [toy.mean[0] + NOISE_SD * r.normal(), toy.mean[1] + NOISE_SD * r.normal()], path = [x];
      for (var k = 0; k < K; k++) {
        var t = k * h, mu = velocityTarget(toy, x, t);
        x = [x[0] + h * (mu[0] - x[0]) / (1 - t), x[1] + h * (mu[1] - x[1]) / (1 - t)];
        path.push(x);
      }
      out.push(path);
    }
    return out;
  }
  // Shares of the end points per valid outcome (rounding each coordinate at 0.5), plus the invalid share.
  function shares(toy, traj) {
    var counts = toy.modes.map(function () { return 0; }), invalid = 0;
    traj.forEach(function (path) {
      var e = path[path.length - 1], q = [e[0] >= 0.5 ? 1 : 0, e[1] >= 0.5 ? 1 : 0], hit = -1;
      toy.modes.forEach(function (md, j) { if (md.a[0] === q[0] && md.a[1] === q[1]) hit = j; });
      if (hit < 0) invalid++; else counts[hit]++;
    });
    return { modes: counts.map(function (c) { return c / traj.length; }), invalid: invalid / traj.length };
  }
  function selfTest(toy, cache) {
    var bad = [], k1 = cache(1), k100 = cache(100), m = toy.mean;
    k1.forEach(function (p) { var e = p[1]; if (Math.abs(e[0] - m[0]) > 1e-9 || Math.abs(e[1] - m[1]) > 1e-9) bad.push(1); });
    if (bad.length) return ['K = 1: ' + bad.length + ' samples are not at the posterior mean'];
    var sh = shares(toy, k100);
    if (Math.abs(sh.modes[0] - toy.modes[0].p) > 0.04) return ['K = 100: share at the first outcome is ' + sh.modes[0]];
    if (sh.invalid > 0) return ['K = 100: ' + sh.invalid + ' of the samples are invalid'];
    return [];
  }

  /* ---------- small helpers ---------- */
  var SUB = { '0': '₀', '1': '₁', '2': '₂', '3': '₃' };
  function outcome(a) { return '[' + a.join(',') + ']'; }
  function f2(v) { return P.fmt(v, 2); }
  function reducedMotion() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function stopAnim(fig) { if (fig.state.raf) cancelAnimationFrame(fig.state.raf); fig.state.raf = null; }

  P.register('fig-toyflow', {
    init: function (fig) {
      var s = fig.state;
      s.K = K_REST;
      s.err = checkData(fig.data);
      if (!s.err.length) {
        var toy = fig.data.toy, memo = {};
        s.traj = function (K) { return memo[K] || (memo[K] = simulate(toy, K)); };
        s.err = selfTest(toy, s.traj);
      }
      if (s.err.length) { console.error('fig-toyflow self-test failed:', s.err.join('; ')); return; }

      P.segmented(fig, {
        label: 'Step count K',
        options: KS.map(function (k) { return { value: k, label: String(k) }; }),
        value: s.K,
        onChange: function (k) { stopAnim(fig); s.K = k; fig.redraw(); }
      });
      var play = P.button(fig, {
        label: 'Play',
        onClick: function () {
          stopAnim(fig);
          if (reducedMotion() || !s.render) { s.render && s.render(1); return; }
          var t0 = null;
          function frame(now) {
            if (t0 == null) t0 = now;
            var u = Math.min(1, (now - t0) / PLAY_MS);
            s.render(u);
            s.raf = u < 1 ? requestAnimationFrame(frame) : null;
          }
          s.render(0);
          s.raf = requestAnimationFrame(frame);
        }
      });
      play.setAttribute('aria-label', 'Play the Euler steps from the start');

    },

    draw: function (fig) {
      var s = fig.state;
      stopAnim(fig);
      if (s.err && s.err.length) {
        P.el('p', { 'class': 'fig-error' }, 'This figure could not be drawn: ' + s.err.join('; ') + '.', fig.stage);
        return;
      }
      var toy = fig.data.toy, K = s.K, traj = s.traj(K), sh = shares(toy, traj), m = toy.mean;
      var W = fig.width, narrow = fig.narrow, fs = P.textSize();
      P.legend(fig, [
        { kind: 'dot', color: P.color.prior, label: narrow ? 'start: prior + noise' : 'start: the prior + noise' },
        { kind: 'line', color: P.color.flow, label: narrow ? 'flow' : 'flow: paths and end points' },
        { kind: 'hatch', label: narrow ? 'invalid' : 'invalid outcome' }
      ]);

      // Layout: the plane on the left and the bars on the right; stacked on a phone, and also whenever
      // the plane beside the bars would be smaller than 240 px (its corner labels would collide).
      var mg = { l: 42, r: 8, t: 8, b: 40 };
      var stack = narrow || W - mg.l - mg.r - 260 < 240;
      var S = stack ? Math.min(W - mg.l - mg.r, 256) : Math.min(360, W - mg.l - mg.r - 260);
      var planeW = mg.l + S + mg.r, planeH = mg.t + S + mg.b;
      var px0 = stack ? Math.max(0, Math.floor((W - planeW) / 2)) : 0;
      var barsX = stack ? 0 : planeW + 28, barsW = stack ? Math.min(W, 420) : W - barsX;
      var rowH = narrow ? 27 : 34, barsH = 3 * rowH + 26;
      var barsY = stack ? planeH + 14 : Math.max(0, mg.t + (S - barsH) / 2);
      var H = stack ? barsY + barsH : planeH;

      var label = 'Plane of the scores of the masked pairs e02 (across) and e13 (up). ' + N_SAMPLES +
        ' samples start near the prior (' + m.join(', ') + ') and take K = ' + K + ' Euler steps of the flow. ' +
        (K === 1 ? 'Every sample lands on the posterior mean (' + m.join(', ') + '), which reads as ' + outcome(toy.modes[0].a) + '.'
          : toy.modes.map(function (md, j) { return f2(sh.modes[j]) + ' end at ' + outcome(md.a) + ' (target ' + md.p + ')'; }).join(', ') +
            ', and ' + (sh.invalid ? f2(sh.invalid) : 'none') + ' at an invalid outcome.');
      var svg = P.newSvg(fig.stage, W, H, label);
      svg.classList.add('toyflow-svg');
      var hatch = P.hatch(svg, { gap: 4 });

      /* --- the plane --- */
      var g = P.svg('g', { transform: 'translate(' + px0 + ',0)' }, svg);
      var x = P.scale([LO, HI], [mg.l, mg.l + S]), y = P.scale([LO, HI], [mg.t + S, mg.t]);
      P.axis(g, { scale: x, orient: 'bottom', at: mg.t + S, ticks: [0, 0.5, 1], format: function (v) { return String(v); }, grid: S, title: 'score of e' + SUB[0] + SUB[2] + ' →', titleGap: 33 });
      P.axis(g, { scale: y, orient: 'left', at: mg.l, ticks: [0, 0.5, 1], format: function (v) { return String(v); }, grid: S, title: 'score of e' + SUB[1] + SUB[3] + ' →', titleGap: 30 });

      // Corners: valid outcomes as ink rings (labelled with their probability), invalid ones hatched and grey.
      var cornerR = narrow ? 8 : 9, pad = 13;
      // A corner label pair shares one edge of the plane: use the short "invalid" when the long one would touch its neighbour.
      var longInv = P.textWidth('[0,1] invalid', fs), validW = P.textWidth('[1,1]  target 0.6', fs, true);
      var shortInv = narrow || longInv + validW + 2 * (pad + 2) + 10 > S / (HI - LO);   // px between the corners
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c) {
        var cx = x(c[0]), cy = y(c[1]), mode = null;
        toy.modes.forEach(function (md) { if (md.a[0] === c[0] && md.a[1] === c[1]) mode = md; });
        // Label level with its corner, on the inner side: the flow paths reach a corner along the diagonal, so this side stays clear.
        var right = c[0] === 0, tx = cx + (right ? pad + 2 : -pad - 2), ty = cy + fs * 0.35;
        if (mode) {
          P.svg('circle', { cx: cx, cy: cy, r: cornerR, 'class': 'toyflow-valid' }, g);
          var t = P.text(g, outcome(c) + '  ', tx, ty, { anchor: right ? 'start' : 'end', bold: true });
          P.svg('tspan', { 'class': 'toyflow-p', text: 'target ' + mode.p }, t);
        } else {
          var hs = cornerR * 1.6;
          P.svg('rect', { x: cx - hs / 2, y: cy - hs / 2, width: hs, height: hs, fill: hatch, 'class': 'toyflow-invalid' }, g);
          P.text(g, shortInv ? 'invalid' : outcome(c) + ' invalid', tx, ty, { anchor: right ? 'start' : 'end', cls: 'toyflow-muted' });
        }
      });

      // Start cloud (prior blue, faint), flow paths (green, thin), end points (green dots).
      var pts = traj.map(function (path) { return path.map(function (p) { return [x(p[0]), y(p[1])]; }); });
      var startG = P.svg('g', { 'class': 'toyflow-start' }, g);
      pts.forEach(function (p) { P.svg('circle', { cx: p[0][0], cy: p[0][1], r: narrow ? 1.8 : 2.2 }, startG); });
      var pathG = P.svg('g', { 'class': 'toyflow-paths' }, g), endG = P.svg('g', { 'class': 'toyflow-ends' }, g);
      var lines = pts.map(function () { return P.svg('polyline', null, pathG); });
      var dots = pts.map(function () { return P.svg('circle', { r: narrow ? 2.6 : 3 }, endG); });
      var avgG = P.svg('g', { 'class': 'toyflow-avg' }, g);

      function render(u) {
        var pos = u * K, k = Math.min(K - 1, Math.floor(pos)), f = pos - k;
        for (var i = 0; i < pts.length; i++) {
          var p = pts[i], a = p[k], b = p[k + 1];
          var cx = a[0] + (b[0] - a[0]) * f, cy = a[1] + (b[1] - a[1]) * f, str = '';
          for (var j = 0; j <= k; j++) str += p[j][0].toFixed(1) + ',' + p[j][1].toFixed(1) + ' ';
          lines[i].setAttribute('points', str + cx.toFixed(1) + ',' + cy.toFixed(1));
          dots[i].setAttribute('cx', cx.toFixed(1)); dots[i].setAttribute('cy', cy.toFixed(1));
        }
        avgG.style.display = u >= 1 ? '' : 'none';
        // the bars and the readout give the end state: faint until the samples arrive
        [bg, out].forEach(function (e) { if (e) e.style.opacity = u >= 1 ? '' : '0.25'; });
      }
      s.render = render;

      // K = 1: every sample sits on the posterior mean; mark and name it.
      if (K === 1) {
        var ax = x(m[0]), ay = y(m[1]);
        P.svg('circle', { cx: ax, cy: ay, r: 5.5, 'class': 'pf-flow pf-dot' }, avgG);
        var avgTxt = 'the posterior mean (' + m.join(', ') + ')', aw = P.textWidth(avgTxt, fs, true);
        var lx = P.clamp(ax - aw / 2, mg.l + 4, mg.l + S - aw - 2);   // centred above the point, kept inside the plane
        P.text(avgG, avgTxt, lx, ay - 14, { bold: true, cls: 'toyflow-halo' });
      }
      render(1);

      /* --- the bars: where the samples end --- */
      var bg = P.svg('g', { transform: 'translate(' + barsX + ',' + barsY + ')' }, svg);
      var labW = 58, valW = 40, trackX = labW, trackW = Math.max(60, barsW - labW - valW - 6), bh = 12;
      var bx = P.scale([0, 1], [trackX, trackX + trackW]);
      P.text(bg, 'where the samples end', 0, 12, { cls: 'toyflow-muted toyflow-sm' });
      var rows = toy.modes.map(function (md, j) { return { name: outcome(md.a), v: sh.modes[j], target: md.p, valid: true }; });
      rows.push({ name: 'invalid', v: sh.invalid, target: null, valid: false });
      rows.forEach(function (r, i) {
        var cy = 26 + i * rowH + rowH / 2, top = cy - bh / 2;
        P.text(bg, r.name, 0, cy + fs * 0.35, { bold: r.valid, cls: r.valid ? null : 'toyflow-muted' });
        P.svg('rect', { x: trackX, y: top, width: trackW, height: bh, rx: 2, fill: r.valid ? P.color.empty : hatch, 'class': 'toyflow-track' }, bg);
        if (r.v > 0) P.svg('rect', { x: trackX, y: top, width: Math.max(2, bx(r.v) - trackX), height: bh, rx: 2, 'class': 'pf-flow toyflow-bar' }, bg);
        if (r.target != null) {
          var tx = bx(r.target);
          P.svg('line', { x1: tx, x2: tx, y1: top - 5, y2: top + bh + 5, 'class': 'toyflow-target' }, bg);
          if (i === 0) P.text(bg, 'target', tx, top - 8, { anchor: 'middle', cls: 'toyflow-muted toyflow-sm' });
        }
        P.text(bg, f2(r.v), trackX + trackW + 6, cy + fs * 0.35, { cls: 'toyflow-num' });
      });

      // Readout in words.
      var out = P.el('p', { 'class': 'fig-readout', 'aria-live': 'polite' }, null, fig.stage);
      function strong(t) { P.el('strong', null, t, out); }
      function plain(t) { out.appendChild(document.createTextNode(t)); }
      plain('K = ' + K + ': ');
      if (K === 1) {
        plain('every sample lands on ');
        strong('the posterior mean (' + m.join(', ') + ')');
        plain(narrow ? '.' : '. Rounded, every sample reads ' + outcome(toy.modes[0].a) + '.');   // the phone keeps two lines
      } else {
        toy.modes.forEach(function (md, j) { strong(f2(sh.modes[j])); plain(' at ' + outcome(md.a) + ', '); });
        strong(sh.invalid ? f2(sh.invalid) : 'none');
        plain(' invalid.');
      }
    }
  });
})();
