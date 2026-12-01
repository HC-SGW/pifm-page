/* fig-tradeoff: "Effect of the step count". The measured counterpart of fig-dp, in the same orientation
   (that of Blau and Michaeli's figure).
   Horizontal: distortion, 100 − AUC on the masked pairs, computed here from the exported AUC (left is less distortion).
   Vertical: perception, NSPDK MMD² between the reconstructed and the real test graphs (down is better perception).
   The page quotes AUC, so every point label and the readout give the AUC itself, never 100 − AUC.
   The prior (K = 0) is a hollow blue marker; the flow at K = 1, 10, 50, 100 is a solid green line with dots.
   The first step, prior -> K = 1, is a dashed green arc with an arrowhead: it bows off the straight line,
   so it stays visible where the prior happens to sit on the K = 1 -> K = 10 segment (PROTEINS). There the
   prior marker also sits on a ring of page ground that cuts the solid line, so it never reads as a stop on it.
   The legend keys the two green marks apart: the first step (dashed) and the flow at K >= 1 (solid, dots).
   AUC is in percent (data.tradeoff, as exported).
   Thin grey bars: plus and minus one standard deviation over five seeds.
   Every number comes from window.PIFM_DATA.tradeoff (five-seed means, LPFormer prior, MSE loss). */
(function () {
  'use strict';
  var P = window.PIFM;
  var KS = [0, 1, 10, 50, 100];

  /* ---------- self-test: the data this figure needs ---------- */
  function selfTest(data) {
    var t = data && data.tradeoff, bad = [];
    if (!t || !Array.isArray(t.datasets) || !t.datasets.length) return ['data.tradeoff.datasets is missing'];
    if (!t.metric) bad.push('data.tradeoff.metric is missing');
    t.datasets.forEach(function (d) {
      if (!d || !d.name || !Array.isArray(d.points)) { bad.push('a dataset has no name or points'); return; }
      KS.forEach(function (k) {
        var p = d.points.filter(function (q) { return q.K === k; })[0];
        if (!p) { bad.push(d.name + ': no point for K = ' + k); return; }
        ['auc', 'auc_sd', 'mmd', 'mmd_sd'].forEach(function (f) {
          if (typeof p[f] !== 'number' || !isFinite(p[f])) bad.push(d.name + ' K = ' + k + ': ' + f + ' is not a number');
        });
        if (p.auc < 0 || p.auc > 100) bad.push(d.name + ' K = ' + k + ': auc is not a percentage');
      });
    });
    return bad;
  }

  /* ---------- small helpers ---------- */
  function point(ds, k) { return ds.points.filter(function (q) { return q.K === k; })[0]; }
  function name(k) { return k === 0 ? 'prior (K = 0)' : 'K = ' + k; }
  function v4(x) { return P.fmt(x, 4); }   // MMD²
  function a2(x) { return P.fmt(x, 2); }   // AUC in percent
  function dist(p) { return 100 - p.auc; }   // distortion: 100 − AUC, in percentage points
  // Domain of [lo, hi] with padding on both sides.
  function padded(lo, hi, f) { var s = (hi - lo) || Math.abs(hi) || 1; return [lo - s * f, hi + s * f]; }
  // Tick formatter with just enough decimals for the tick step.
  function tickFmt(ticks) {
    var step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 0.01;
    var d = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
    return function (v) { return P.fmt(v, d); };
  }
  function boxHit(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }

  P.register('fig-tradeoff', {
    init: function (fig) {
      var bad = selfTest(fig.data);
      fig.state.bad = bad;
      if (bad.length) { console.error('fig-tradeoff self-test failed:', bad); return; }
      var t = fig.data.tradeoff;
      fig.state.ds = t.datasets[0].name === 'ENZYMES' ? 'ENZYMES' : t.datasets[0].name;
      fig.state.hi = null;
      P.segmented(fig, {
        label: 'Dataset',
        options: t.datasets.map(function (d) { return { value: d.name, label: d.name }; }),
        value: fig.state.ds,
        onChange: function (v) { fig.state.ds = v; fig.state.hi = null; fig.redraw(); }
      });
      var ul = P.legend(fig, [
        { kind: 'dot', color: P.color.prior, label: 'the prior (K = 0)' },
        { kind: 'line', color: P.color.flow, label: 'the first step' },
        { kind: 'line', color: P.color.flow, label: 'the flow at K = 1, 10, 50, 100' },
        { kind: 'line', color: P.color.ref, label: '± 1 sd over five seeds' }
      ]);
      // Make the legend marks match the drawing: hollow prior ring, the dashed first step, the solid
      // green line with a dot (no ground ring, so the key line reads as solid), thin grey bar.
      var items = ul ? ul.querySelectorAll('li svg') : [];
      function restyle(svg, cls) { var l = svg.querySelector('line'); l.setAttribute('class', cls); l.style.stroke = ''; l.style.strokeWidth = ''; return l; }
      if (items[0]) { var c = items[0].querySelector('circle'); c.setAttribute('class', 'tradeoff-prior-mark'); c.style.fill = ''; c.setAttribute('r', 4); }
      if (items[1]) restyle(items[1], 'tradeoff-first');
      if (items[2]) P.svg('circle', { cx: 11, cy: 6, r: 3.5, 'class': 'pf-flow' }, items[2]);
      if (items[3]) { var l = restyle(items[3], 'tradeoff-err'); l.setAttribute('x1', 4); l.setAttribute('x2', 18); }
    },

    draw: function (fig) {
      var st = fig.state;
      if (st.bad && st.bad.length) {
        P.el('p', { 'class': 'fig-error' }, 'This figure is missing its data: ' + st.bad[0] + '.', fig.stage);
        return;
      }
      var t = fig.data.tradeoff;
      var ds = t.datasets.filter(function (d) { return d.name === st.ds; })[0] || t.datasets[0];
      var pts = KS.map(function (k) { return point(ds, k); });
      var narrow = fig.narrow;

      /* ----- geometry: a roughly square plot, at most 560 px wide ----- */
      var W = Math.min(fig.width, 560);
      var m = { l: narrow ? 40 : 48, r: narrow ? 10 : 18, t: 40, b: 64 };
      var pw = W - m.l - m.r, ph = Math.round(pw * (narrow ? 0.8 : 0.84));
      var H = m.t + ph + m.b;

      var xs = [], ys = [];
      pts.forEach(function (p) { xs.push(dist(p) - p.auc_sd, dist(p) + p.auc_sd); ys.push(p.mmd - p.mmd_sd, p.mmd + p.mmd_sd); });
      var xd = padded(Math.min.apply(null, xs), Math.max.apply(null, xs), 0.12);
      // More room at the bottom than at the top: the lowest points (K >= 10 on the sparse sets) carry the widest
      // label, and on a phone it fits only under them. MMD² is never below zero.
      var ylo = Math.min.apply(null, ys), yhi = Math.max.apply(null, ys), ys_ = (yhi - ylo) || 1;
      var yd = [ylo - ys_ * (narrow ? 0.26 : 0.18), yhi + ys_ * 0.12];
      if (yd[0] < 0) yd[0] = 0;
      var x = P.scale(xd, [m.l, m.l + pw]);      // small 100 − AUC at the left: left is less distortion
      var y = P.scale(yd, [m.t + ph, m.t]);      // small MMD² at the bottom: down is better perception

      var k1 = pts[1], k100 = pts[4], k0 = pts[0];
      var label = ds.name + ', ' + t.prior + ' prior. Horizontal: distortion, 100 minus AUC on the masked pairs, ' +
        'where left is less distortion. Vertical: perception, ' + t.metric + ' to the real test graphs, ' +
        'where down is better perception. The prior, K = 0: AUC ' + a2(k0.auc) + ', MMD² ' + v4(k0.mmd) +
        '. One step, K = 1: AUC ' + a2(k1.auc) + ', MMD² ' + v4(k1.mmd) +
        '. K = 100: AUC ' + a2(k100.auc) + ', MMD² ' + v4(k100.mmd) + '.';
      var svg = P.newSvg(fig.stage, W, H, label);
      svg.classList.add('tradeoff-svg');

      /* ----- axes ----- */
      var xt = x.ticks(narrow ? 4 : 5), yt = y.ticks(narrow ? 4 : 5);
      P.axis(svg, { scale: x, orient: 'bottom', at: m.t + ph, ticks: xt, format: tickFmt(xt), grid: ph });
      P.axis(svg, { scale: y, orient: 'left', at: m.l, ticks: yt, format: tickFmt(yt), grid: pw });

      // Axis titles as on fig-dp: the name, the direction in words, and (second line) what is measured.
      function title(tx, ty, anchor, nm, dir, what) {
        var tt = P.svg('text', { x: tx, y: ty, 'text-anchor': anchor, 'class': 'tradeoff-title' }, svg);
        P.svg('tspan', { text: nm }, tt);
        P.svg('tspan', { dx: 5, 'class': 'tradeoff-metric', text: dir }, tt);
        P.svg('text', { x: tx, y: ty + 15, 'text-anchor': anchor, 'class': 'tradeoff-what', text: what }, svg);
      }
      title(m.l - (narrow ? 40 : 46), 12, 'start', 'Perception', '(down is better perception)', t.metric + ' to the real test graphs');
      title(m.l + pw, m.t + ph + 38, 'end', 'Distortion', '(left is less distortion)', '100 − AUC on the masked pairs');

      /* ----- marks ----- */
      var px = pts.map(function (p) { return [x(dist(p)), y(p.mmd)]; });
      var errG = P.svg('g', { 'class': 'tradeoff-errs' }, svg), segs = [];   // segs: every drawn line, so labels avoid them
      pts.forEach(function (p, i) {
        var h = [x(dist(p) - p.auc_sd), px[i][1], x(dist(p) + p.auc_sd), px[i][1]], v = [px[i][0], y(p.mmd - p.mmd_sd), px[i][0], y(p.mmd + p.mmd_sd)];
        P.svg('line', { x1: h[0], y1: h[1], x2: h[2], y2: h[3], 'class': 'tradeoff-err' }, errG);
        P.svg('line', { x1: v[0], y1: v[1], x2: v[2], y2: v[3], 'class': 'tradeoff-err' }, errG);
        h[4] = v[4] = 1; segs.push(h, v);   // [x1, y1, x2, y2, cost]: a label on a thin bar costs less than on the path
        if (i > 1) segs.push([px[i - 1][0], px[i - 1][1], px[i][0], px[i][1], 4]);   // i = 1 is drawn as the arc below
      });
      P.svg('path', { d: 'M' + px.slice(1).map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' L'), 'class': 'pf-line pf-flow' }, svg);
      // The first step: a dashed green arc from the prior to K = 1, bowed to one side, with an arrowhead at K = 1.
      (function () {
        var a = px[0], b = px[1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
        var nx = -dy / L, ny = dx / L, c2 = px[2];
        // bow away from the next point of the path (if it is on one side), else to the left of the step
        var side = c2 ? ((c2[0] - a[0]) * nx + (c2[1] - a[1]) * ny > 1 ? -1 : 1) : 1;
        var bow = Math.min(28, 0.14 * L), c = [(a[0] + b[0]) / 2 + side * nx * bow, (a[1] + b[1]) / 2 + side * ny * bow];
        var tx = b[0] - c[0], ty = b[1] - c[1], tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        var e = [b[0] - tx * 8, b[1] - ty * 8];   // stop short of the K = 1 dot
        P.svg('path', { d: 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + ' Q' + c[0].toFixed(1) + ' ' + c[1].toFixed(1) + ' ' + e[0].toFixed(1) + ' ' + e[1].toFixed(1), 'class': 'tradeoff-first' }, svg);
        var hl = 7, hw = 3.5;
        P.svg('path', { d: 'M' + (e[0] + tx * 2).toFixed(1) + ' ' + (e[1] + ty * 2).toFixed(1) + ' L' + (e[0] - tx * hl + ty * hw).toFixed(1) + ' ' + (e[1] - ty * hl - tx * hw).toFixed(1) +
          ' L' + (e[0] - tx * hl - ty * hw).toFixed(1) + ' ' + (e[1] - ty * hl + tx * hw).toFixed(1) + ' Z', 'class': 'tradeoff-head' }, svg);
        for (var u = 0; u < 1; u += 0.2) {   // the arc as short segments, so labels avoid it
          var q = function (v) { return [(1 - v) * (1 - v) * a[0] + 2 * (1 - v) * v * c[0] + v * v * b[0], (1 - v) * (1 - v) * a[1] + 2 * (1 - v) * v * c[1] + v * v * b[1]]; };
          var p0 = q(u), p1 = q(u + 0.2); segs.push([p0[0], p0[1], p1[0], p1[1], 4]);
        }
      })();
      var hiG = P.svg('g', null, svg);
      // a ring of page ground under the prior marker: where the solid K >= 1 line passes the prior, it is cut
      P.svg('circle', { cx: px[0][0], cy: px[0][1], r: 11, 'class': 'tradeoff-prior-halo' }, svg);
      svg.appendChild(errG);   // the sd bars go back on top of the ring, so it cuts only the flow line
      var dots = pts.map(function (p, i) {
        return p.K === 0
          ? P.svg('circle', { cx: px[i][0], cy: px[i][1], r: 5.5, 'class': 'tradeoff-prior-mark' }, svg)
          : P.svg('circle', { cx: px[i][0], cy: px[i][1], r: 5, 'class': 'pf-flow pf-dot' }, svg);
      });

      /* ----- direct labels: points closer than a few px share one label ----- */
      var groups = [];
      pts.forEach(function (p, i) {
        var g = groups[groups.length - 1];
        if (g && p.K > 1 && g.ks[0] > 1 && Math.hypot(px[i][0] - g.cx, px[i][1] - g.cy) < 16) {
          g.ks.push(p.K); g.idx.push(i);
          g.cx = g.idx.reduce(function (s, j) { return s + px[j][0]; }, 0) / g.idx.length;
          g.cy = g.idx.reduce(function (s, j) { return s + px[j][1]; }, 0) / g.idx.length;
        } else groups.push({ ks: [p.K], idx: [i], cx: px[i][0], cy: px[i][1] });
      });
      var fs = P.textSize(), fsm = P.textSizeSmall(), lhs = Math.round(fsm * 1.3), opts = [];
      // keep-out box of each point, from its drawn size plus 3 px: the prior's ground ring (r = 11), a flow dot (r = 5 + its ring)
      var marks = px.map(function (q, i) { var h = (pts[i].K === 0 ? 11 : 5) + 3; return { x: q[0] - h, y: q[1] - h, w: 2 * h, h: 2 * h }; });
      var bounds = { x: m.l + 2, y: m.t + 2, w: pw - 4, h: ph - 4 };
      groups.forEach(function (g) {
        // Two lines: the name, then the AUC of each point in the group (the page quotes AUC, not 100 − AUC).
        var str = g.ks[0] === 0 ? 'prior' : 'K = ' + g.ks.join(', ');
        var aucs = 'AUC ' + g.idx.map(function (j) { return a2(pts[j].auc); }).join(', ');
        var tw = Math.max(P.textWidth(str, fs), P.textWidth(aucs, fsm)), th = fs + lhs;
        var x0 = Math.min.apply(null, g.idx.map(function (j) { return px[j][0]; })), x1 = Math.max.apply(null, g.idx.map(function (j) { return px[j][0]; }));
        var y0 = Math.min.apply(null, g.idx.map(function (j) { return px[j][1]; })), y1 = Math.max.apply(null, g.idx.map(function (j) { return px[j][1]; }));
        // the prior's ring is 6 px wider than a flow dot: its candidates start 6 px further out, matching its keep-out box
        var ex = g.ks[0] === 0 ? 6 : 0;
        x0 -= ex; x1 += ex; y0 -= ex; y1 += ex;
        var cands = [
          { x: x1 + 10, y: g.cy - th / 2 },                 // right
          { x: x1 + 10, y: g.cy - th / 2 + 8 },             // right, a little lower (clear of a bar just above)
          { x: x1 + 10, y: g.cy - th / 2 - 8 },             // right, a little higher
          { x: x0 - 10 - tw, y: g.cy - th / 2 },            // left
          { x: g.cx - tw / 2, y: y0 - 10 - th },            // above
          { x: g.cx - tw / 2, y: y1 + 10 },                 // below
          { x: x1 + 4 - tw, y: y1 + 10 },                   // below, right edge at the right-most point
          { x: x0 - 4, y: y1 + 10 },                        // below, left edge at the left-most point
          { x: x1 + 4 - tw, y: y0 - 10 - th },              // above, right edge at the right-most point
          { x: x1 + 8, y: y0 - 6 - th },                    // above right
          { x: x0 - 8 - tw, y: y0 - 6 - th },               // above left
          { x: x1 + 8, y: y1 + 6 },                         // below right
          { x: x0 - 8 - tw, y: y1 + 6 },                    // below left
          { x: g.cx - tw / 2, y: y0 - 18 - th },            // further above
          { x: g.cx - tw / 2, y: y1 + 18 },                 // further below
          { x: x1 + 16, y: y1 + 12 },                       // further below right
          { x: x0 - 16 - tw, y: y1 + 12 },                  // further below left
          { x: x1 + 22, y: g.cy - th / 2 },                 // further right
          { x: x0 - 22 - tw, y: g.cy - th / 2 },            // further left
          { x: x1 + 14, y: y0 - 14 - th },                  // further above right
          { x: x0 - 14 - tw, y: y0 - 14 - th },             // further above left
          { x: bounds.x + 6, y: y0 - 12 - th },             // above, near the left of the plot
          { x: bounds.x + 6, y: y0 - 26 - th },             // further above, near the left
          { x: g.cx - tw / 2, y: y0 - 30 - th }             // far above
        ];
        // Score each candidate on its own (plot bounds, points, lines); the labels are then chosen together below.
        var list = cands.map(function (c, ci) {
          var b = { x: c.x, y: c.y, w: tw, h: th }, score = ci * 0.1;
          if (b.x < bounds.x || b.y < bounds.y || b.x + b.w > bounds.x + bounds.w || b.y + b.h > bounds.y + bounds.h) score += 100;
          marks.forEach(function (o) { if (boxHit(b, o)) score += 20; });
          segs.forEach(function (sg) {   // sample each drawn line every 3 px; a label lying on a line, or within CLR px of it, costs a little
            var n = Math.max(2, Math.ceil(Math.hypot(sg[2] - sg[0], sg[3] - sg[1]) / 3)), w = sg[4] || 1, CLR = 8;
            for (var k = 0; k <= n; k++) {
              var u = k / n, sx = sg[0] + u * (sg[2] - sg[0]), sy = sg[1] + u * (sg[3] - sg[1]);
              if (sx > b.x - CLR && sx < b.x + b.w + CLR && sy > b.y - CLR && sy < b.y + b.h + CLR) score += w;
            }
          });
          return { b: b, score: score };
        });
        opts.push({ str: str, aucs: aucs, list: list });
      });
      // Choose all labels together (at most a few groups of about 20 candidates each, so an exhaustive search is cheap):
      // two labels that overlap cost a lot, and two that nearly touch (closer than 16 px) cost a little, so they never
      // stack into one block that reads as a single label.
      function near(a, b, g) { return a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g; }
      var bestSet = null, bestTotal = Infinity, pick = [];
      (function search(gi, total) {
        if (total >= bestTotal) return;
        if (gi === opts.length) { bestTotal = total; bestSet = pick.slice(); return; }
        opts[gi].list.forEach(function (o) {
          var add = o.score;
          for (var j = 0; j < gi; j++) {
            var q = opts[j].list[pick[j]].b;
            if (boxHit(o.b, q)) add += 50; else if (near(o.b, q, 16)) add += 12;
          }
          pick[gi] = opts[gi].list.indexOf(o);
          search(gi + 1, total + add);
        });
      })(0, 0);
      opts.forEach(function (o, gi) {
        var b = o.list[bestSet[gi]].b;
        P.svg('text', { x: b.x, y: b.y + fs * 0.8, 'class': 'pf-text tradeoff-label', text: o.str }, svg);
        P.svg('text', { x: b.x, y: b.y + fs * 0.8 + lhs, 'class': 'pf-text-sm tradeoff-label', text: o.aucs }, svg);
      });

      /* ----- readout, pointer and keyboard ----- */
      var out = P.el('p', { 'class': 'fig-readout tradeoff-readout', 'aria-live': 'polite' }, null, fig.stage);
      function strong(parent, s) { P.el('strong', null, s, parent); }
      function readout(i) {
        P.clear(out);
        if (i == null) {
          out.appendChild(document.createTextNode('K = 1: AUC ')); strong(out, a2(k1.auc));
          out.appendChild(document.createTextNode(', MMD² ')); strong(out, v4(k1.mmd));
          out.appendChild(document.createTextNode('. K = 100: AUC ')); strong(out, a2(k100.auc));
          out.appendChild(document.createTextNode(', MMD² ')); strong(out, v4(k100.mmd));
          out.appendChild(document.createTextNode('.'));
          return;
        }
        var p = pts[i];
        out.appendChild(document.createTextNode((p.K === 0 ? 'The prior (K = 0)' : 'K = ' + p.K) + ': AUC '));
        strong(out, a2(p.auc));
        out.appendChild(document.createTextNode(' ± ' + a2(p.auc_sd) + ' (distortion ' + a2(dist(p)) + '), MMD² '));
        strong(out, v4(p.mmd));
        out.appendChild(document.createTextNode(' ± ' + v4(p.mmd_sd) + '.'));
      }
      function highlight(i) {
        P.clear(hiG);
        st.hi = i;
        dots.forEach(function (d, j) { d.setAttribute('r', j === i ? 7 : (pts[j].K === 0 ? 5.5 : 5)); });
        if (i != null) P.svg('circle', { cx: px[i][0], cy: px[i][1], r: 11, 'class': 'tradeoff-ring' }, hiG);
        readout(i);
      }
      // Pointer: the nearest point within 28 px of the pointer, anywhere over the plot.
      var hit = P.svg('rect', { x: m.l, y: m.t, width: pw, height: ph, 'class': 'tradeoff-hit' }, svg);
      function nearest(ev) {
        var r = svg.getBoundingClientRect(), sx = W / (r.width || W);
        var mx = (ev.clientX - r.left) * sx, my = (ev.clientY - r.top) * sx, best = null, bd = 28;
        px.forEach(function (q, j) { var d = Math.hypot(q[0] - mx, q[1] - my); if (d < bd) { bd = d; best = j; } });
        return best;
      }
      hit.addEventListener('pointermove', function (ev) { var j = nearest(ev); if (j !== st.hi) highlight(j); });
      hit.addEventListener('pointerdown', function (ev) { highlight(nearest(ev)); });
      hit.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') highlight(null); });   // a tap keeps its point
      // Keyboard: one focus stop per point, in K order.
      pts.forEach(function (p, i) {
        var f = P.svg('circle', { cx: px[i][0], cy: px[i][1], r: 9, tabindex: 0, 'class': 'tradeoff-focus',
          'aria-label': name(p.K) + ': AUC ' + a2(p.auc) + ', distortion ' + a2(dist(p)) + ', MMD² ' + v4(p.mmd) }, svg);
        f.addEventListener('focus', function () { highlight(i); });
        f.addEventListener('blur', function () { if (!fig.redrawing) highlight(null); });
      });
      if (st.hi != null && st.hi < pts.length) highlight(st.hi); else readout(null);
    }
  });
})();
