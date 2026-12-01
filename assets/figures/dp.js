/* fig-dp: "Distortion-perception trade-off". A schematic in the design of the first figure of
   Blau and Michaeli (2018), drawn by this script in the page's colours. No measured numbers and no ticks.
   Horizontal: Distortion (left is less distortion). Vertical: Perception, a perception index (down is better).
   As in the reference: both axes are plain lines with arrowheads; one convex curve falls from the top left to
   the bottom right; "Possible" above it and "Impossible" below it; two outside direction arrows,
   "Less distortion" pointing left under the horizontal axis and "Better perception" pointing down beside
   the vertical axis.
   The page's own marks replace the reference's "Alg. 1 to 3":
     the posterior mean E[A | A^O]: an ink dot at the upper-left end of the curve, the lowest distortion any
       estimator reaches. The curve starts there; above it, everything left of that distortion is impossible;
     perfect perception: an ink dot where the curve meets the horizontal axis (perception index zero), at a
       higher distortion;
     the prior: the hollow blue marker of fig-tradeoff, near the posterior mean but inside the possible region,
       and the tail of the green PIFM arrow, which runs down and to the right along the curve, on the possible
       side, and stops short of the perfect-perception end (the paper does not claim the flow reaches it exactly).
   Colours: the curve is ink; "Impossible" is the --c-empty tint one step stronger (a quarter of --c-axis mixed in);
   "Possible" is half that empty tint on the page ground, so the plot area has a visible edge and the two
   regions differ by about 1.3:1 in both themes. The direction arrows are grey
   (reference marks). No literal colour here: every colour is a class in dp.css. */
(function () {
  'use strict';
  var P = window.PIFM;

  // The curve as a cubic Bézier in unit plot coordinates (u right, v up, both in [0, 1]).
  // A: posterior mean (upper left); B: perfect perception, on the horizontal axis (v = 0).
  // Vertical tangent at A, so nothing left of A's distortion is reachable; a shallow angle into the axis at B,
  // so the reader sees where the curve ends. Convex throughout.
  var CURVE = { A: [0.13, 0.84], C1: [0.13, 0.26], C2: [0.3, 0.035], B: [0.74, 0] };

  function bez(t, a, b, c, d) {
    var s = 1 - t;
    return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
  }
  function dbez(t, a, b, c, d) {
    var s = 1 - t;
    return 3 * s * s * (b - a) + 6 * s * t * (c - b) + 3 * t * t * (d - c);
  }

  P.register('fig-dp', {
    draw: function (fig) {
      var narrow = fig.narrow;
      var W = Math.min(fig.width, 560);
      var fs = P.textSize(), fsm = P.textSizeSmall(), lh = Math.round(fs * 1.25), lhs = Math.round(fsm * 1.3);
      // Margins: left holds the rotated "Better perception" and its arrow; top the "Perception" title;
      // bottom the "Less distortion" arrow and its words, and the "Distortion" title.
      var m = { l: 46, r: 14, t: 30, b: 44 };   // b: the arrow and its words, then about 4 px below their descenders
      var pw = W - m.l - m.r, ph = Math.round(pw * (narrow ? 0.82 : 0.6));
      var H = m.t + ph + m.b;
      var X0 = m.l, Y0 = m.t + ph, XR = m.l + pw, YT = m.t;
      function X(u) { return X0 + u * pw; }
      function Y(v) { return Y0 - v * ph; }

      var svg = P.newSvg(fig.stage, W, H,
        'Schematic distortion-perception trade-off, drawn after Blau and Michaeli (2018), with no measured values. ' +
        'Horizontal axis: distortion, where left is less distortion. Vertical axis: perception, where down is better ' +
        'perception. A convex curve falls from the upper left to the lower right. The region below and to the left of ' +
        'the curve is shaded and labeled Impossible; the region above it is labeled Possible. An ink dot at the upper-left ' +
        'end of the curve is the posterior mean, the lowest distortion any estimator reaches. An ink dot where the curve ' +
        'meets the horizontal axis is perfect perception, at a higher distortion. A hollow blue marker just to the right ' +
        'of the posterior mean, in the possible region, is the prior. A green arrow labeled PIFM runs from the prior down ' +
        'and to the right, along the possible side of the curve, toward the perfect-perception end.');
      svg.classList.add('dp-svg');

      var A = [X(CURVE.A[0]), Y(CURVE.A[1])], C1 = [X(CURVE.C1[0]), Y(CURVE.C1[1])],
        C2 = [X(CURVE.C2[0]), Y(CURVE.C2[1])], B = [X(CURVE.B[0]), Y(CURVE.B[1])];
      function at(t) { return [bez(t, A[0], C1[0], C2[0], B[0]), bez(t, A[1], C1[1], C2[1], B[1])]; }
      function normal(t) {   // unit normal pointing to the possible side (up and to the right)
        var dx = dbez(t, A[0], C1[0], C2[0], B[0]), dy = dbez(t, A[1], C1[1], C2[1], B[1]), l = Math.hypot(dx, dy) || 1;
        return [dy / l, -dx / l];
      }
      var curveD = 'M' + A[0] + ' ' + A[1] + ' C' + C1[0] + ' ' + C1[1] + ' ' + C2[0] + ' ' + C2[1] + ' ' + B[0] + ' ' + B[1];
      var curveBack = 'C' + C2[0] + ' ' + C2[1] + ' ' + C1[0] + ' ' + C1[1] + ' ' + A[0] + ' ' + A[1];

      /* ----- the two regions: Possible (faint), Impossible (the plain empty-cell tint) ----- */
      P.svg('rect', { x: X0, y: YT + 6, width: pw, height: ph - 6, 'class': 'dp-possible' }, svg);
      P.svg('path', { d: 'M' + X0 + ' ' + Y0 + ' L' + B[0] + ' ' + B[1] + ' ' + curveBack +
        ' L' + A[0] + ' ' + (YT + 6) + ' L' + X0 + ' ' + (YT + 6) + ' Z', 'class': 'dp-impossible' }, svg);

      /* ----- axes: two lines with arrowheads, no ticks ----- */
      var ah = 8, aw = 4;
      P.svg('path', { d: 'M' + X0 + ' ' + (YT - 4) + ' L' + X0 + ' ' + Y0 + ' L' + (XR + 4) + ' ' + Y0, 'class': 'dp-axis' }, svg);
      P.svg('path', { d: 'M' + X0 + ' ' + (YT - 4 - ah) + ' L' + (X0 - aw) + ' ' + (YT - 4) + ' L' + (X0 + aw) + ' ' + (YT - 4) + ' Z', 'class': 'dp-axis-head' }, svg);
      P.svg('path', { d: 'M' + (XR + 4 + ah) + ' ' + Y0 + ' L' + (XR + 4) + ' ' + (Y0 - aw) + ' L' + (XR + 4) + ' ' + (Y0 + aw) + ' Z', 'class': 'dp-axis-head' }, svg);
      // Axis names, where the reference puts them: above the vertical arrow, under the end of the horizontal one.
      P.text(svg, 'Perception', X0 - 6, YT - 4 - ah - 6, { cls: 'dp-axis-name' });
      P.text(svg, 'Distortion', XR + 4 + ah, Y0 + fs + 6, { anchor: 'end', cls: 'dp-axis-name' });

      /* ----- the two outside direction arrows (grey block arrows, as in the reference) ----- */
      function blockArrow(cx, cy, len, dir) {   // dir: 'left' or 'down'; a shaft and a head, centred on (cx, cy)
        var sw = 3, hw = 6.5, hl = 9, h = len / 2, d;
        if (dir === 'left') {
          d = 'M' + (cx + h) + ' ' + (cy - sw) + ' L' + (cx - h + hl) + ' ' + (cy - sw) + ' L' + (cx - h + hl) + ' ' + (cy - hw) +
            ' L' + (cx - h) + ' ' + cy + ' L' + (cx - h + hl) + ' ' + (cy + hw) + ' L' + (cx - h + hl) + ' ' + (cy + sw) +
            ' L' + (cx + h) + ' ' + (cy + sw) + ' Z';
        } else {
          d = 'M' + (cx - sw) + ' ' + (cy - h) + ' L' + (cx - sw) + ' ' + (cy + h - hl) + ' L' + (cx - hw) + ' ' + (cy + h - hl) +
            ' L' + cx + ' ' + (cy + h) + ' L' + (cx + hw) + ' ' + (cy + h - hl) + ' L' + (cx + sw) + ' ' + (cy + h - hl) +
            ' L' + (cx + sw) + ' ' + (cy - h) + ' Z';
        }
        P.svg('path', { d: d, 'class': 'dp-dir-arrow' }, svg);
      }
      // "Less distortion": an arrow pointing left under the horizontal axis, its words under the arrow.
      var lessCx = X0 + pw * (narrow ? 0.36 : 0.42);
      blockArrow(lessCx, Y0 + 15, 44, 'left');
      P.text(svg, 'Less distortion', lessCx, Y0 + 15 + 10 + fs, { anchor: 'middle', cls: 'dp-dir' });
      // "Better perception": the words reading upwards beside the vertical axis, the arrow pointing down between them and the axis.
      var midY = YT + ph * 0.5, tx = X0 - 26;
      P.svg('text', { x: tx, y: midY, 'text-anchor': 'middle', transform: 'rotate(-90 ' + tx + ' ' + midY + ')',
        'class': 'pf-text dp-dir', text: 'Better perception' }, svg);
      blockArrow(X0 - 13, midY, 44, 'down');

      /* ----- the curve (ink) ----- */
      P.svg('path', { d: curveD, 'class': 'dp-curve' }, svg);

      /* ----- the prior and the PIFM arrow: an offset copy of the curve, on its possible side ----- */
      var t0 = 0.04, t1 = narrow ? 0.9 : 0.92, off0 = narrow ? 18 : 22, off1 = 14;
      function offsetAt(t) {
        var p = at(t), n = normal(t), f = (t - t0) / (t1 - t0), o = off0 + (off1 - off0) * f;
        return [p[0] + n[0] * o, p[1] + n[1] * o];
      }
      var PR = offsetAt(t0);
      var pts = [], N = 200;
      for (var i = 0; i <= N; i++) pts.push(offsetAt(t0 + (t1 - t0) * i / N));
      // The line leaves the marker's edge and stops under the arrowhead.
      var startI = 0; while (startI < N && Math.hypot(pts[startI][0] - PR[0], pts[startI][1] - PR[1]) < 7.5) startI++;
      var E = pts[N], Q = pts[N - 8], tx2 = E[0] - Q[0], ty2 = E[1] - Q[1], tl = Math.hypot(tx2, ty2) || 1; tx2 /= tl; ty2 /= tl;
      var hl = 9, hw = 4.5, line = pts.slice(startI, N - 5);
      line.push([E[0] - tx2 * 6, E[1] - ty2 * 6]);
      P.svg('path', { d: 'M' + line.map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' L'), 'class': 'dp-arrow' }, svg);
      P.svg('path', { d: 'M' + E[0] + ' ' + E[1] + ' L' + (E[0] - tx2 * hl + ty2 * hw) + ' ' + (E[1] - ty2 * hl - tx2 * hw) +
        ' L' + (E[0] - tx2 * hl - ty2 * hw) + ' ' + (E[1] - ty2 * hl + tx2 * hw) + ' Z', 'class': 'dp-arrow-head' }, svg);
      // "PIFM" just outside the elbow of the arrow, on the possible side.
      var tm = narrow ? 0.42 : 0.4, pm = offsetAt(tm), nm = normal(tm);
      P.text(svg, 'PIFM', pm[0] + nm[0] * 12, pm[1] + nm[1] * 12 + fs * 0.35, { bold: true, cls: 'dp-halo' });

      /* ----- the two ends (ink) and the prior (hollow blue) ----- */
      P.svg('circle', { cx: A[0], cy: A[1], r: 5.5, 'class': 'pf-ink pf-dot' }, svg);
      P.svg('circle', { cx: B[0], cy: B[1], r: 5.5, 'class': 'pf-ink pf-dot' }, svg);
      P.svg('circle', { cx: PR[0], cy: PR[1], r: 5.5, 'class': 'dp-prior-mark' }, svg);

      function block(lines, bx, by, anchor) {   // lines[0] in --fg, the rest small and muted; by = first baseline
        lines.forEach(function (s, k) {
          P.svg('text', { x: bx, y: by + (k === 0 ? 0 : lh + (k - 1) * lhs), 'text-anchor': anchor,
            'class': (k === 0 ? 'pf-text' : 'pf-text-sm') + ' dp-halo', text: s }, svg);
        });
      }
      // Posterior mean: above its dot (the prior sits to its right, a little lower).
      // The name only: the paragraph above typesets the formula with KaTeX, so it is not repeated here as plain text.
      block(['posterior mean'], A[0] - 6, A[1] - 12, 'start');
      // The prior: its name to the right of the marker.
      block(['prior'], PR[0] + 11, PR[1] + fs * 0.35, 'start');
      // Perfect perception: above and to the right of its dot, clear of the arrowhead, which arrives from the upper left.
      var ppLines = narrow ? ['perfect', 'perception'] : ['perfect perception'];
      var ppW = Math.max.apply(null, ppLines.map(function (s) { return P.textWidth(s, fs); }));
      var ppx = Math.min(B[0] + 6, XR - ppW);
      var ppTop = B[1] - 12 - (ppLines.length - 1) * lh;
      ppLines.forEach(function (s, k) { block([s], ppx, ppTop + k * lh, 'start'); });

      /* ----- region names, as in the reference ----- */
      P.text(svg, 'Possible', X0 + pw * (narrow ? 0.62 : 0.6), YT + ph * (narrow ? 0.4 : 0.42), { anchor: 'middle', cls: 'dp-region-name' });
      P.text(svg, 'Impossible', X0 + 10, Y0 - 12, { cls: 'dp-region-name' });
    }
  });
})();
