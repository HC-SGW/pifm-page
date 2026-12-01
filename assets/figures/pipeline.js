/* fig-pipeline: "PIFM starts the flow at the prior".
   The paper's Figure 1 redrawn with the real cells of the running graph: five adjacency matrices.
   Reading order the layout must make obvious:
     inputs     Observed A^O and Prior f_prior(A^O), drawn smaller, merge into
     backbone   Start A_0 --(K steps of the flow)--> After the flow Â, one straight arrow, the largest matrices;
     reference  Truth A, off the backbone, beside Â only, in a dashed frame, joined by a "compare" mark
                (a dashed line with end ticks, no arrowheads), so it never reads as a step of the flow.
   The layout follows the measured stage width (fig.width):
     row     (the row fits with backbone matrices of at least ROW_MIN px; about 850 px and up, so the 940 px
             wide stage): one left-to-right line, inputs stacked → Start → Â, then a gap and the framed Truth.
     column  (the 680 px column, down to a backbone of COL_MIN px): Start straight above Â; the stacked inputs
             feed Start from the left; the framed Truth beside Â on the bottom row.
     phone   (narrower): Start above Â in the left column, framed Truth beside Â; the two inputs side by side
             on top, centred over the full width so neither sits on the backbone axis, gathered by one bar
             whose arrow drops into Start.
   Five stages, chosen with a radio group or played in order with Play:
     1 Mask      Observed, masked pairs hatched
     2 Prior     + Prior (its blue scores fade in)
     3 Combine   + Start and the "fill the masked pairs" bracket, in two held beats:
                 beat 1, the observed entries: the Observed panel and the upper arm lead, the Prior panel and the
                   lower arm are dimmed; a dark line draws along the upper arm into Start, then the observed cells
                   appear in Start with every masked pair still hatched;
                 beat 2, the prior's scores: the emphasis moves to the Prior panel and the lower arm, a line draws
                   along it, and the hatched pairs of Start fill with blue; then the emphasis is released
     4 Flow      + After the flow and the flow arrow (each masked cell moves in a straight line from its prior
                 score to its K = 1 score, blue turning green: with K = 1 that straight line is the true path)
     5 Evaluate  + the framed Truth and the compare mark; the line under the figure gives the masked-pair AUC
   The resting state is stage 5, the full figure. Panels not yet reached stay in place, dimmed to a dashed
   placeholder, so nothing moves when the stage changes. Only a step forward by one (or Play) animates;
   any other change, and every change under prefers-reduced-motion, switches at once. Nothing plays by itself.
   Linked reading: pointing at or tapping a pair outlines the same cell in all five matrices, and the line
   under the drawing then gives that pair's values, only those the stage has reached. At rest one
   informative masked pair is outlined (a true edge the prior scored low and the flow scored higher).
   Keyboard: the drawing is focusable; arrow keys step through the masked pairs.
   Every number comes from window.PIFM_DATA.graph; no literal colour here (tokens via PIFM.color / PIFM.mix). */
(function () {
  'use strict';
  var P = window.PIFM;
  var FLOW_K = '1';   // the step count shown in the "After the flow" matrix (a key of graph.scores)
  var STAGES = ['Mask', 'Prior', 'Combine', 'Flow', 'Evaluate'];
  var REST = 5;       // the resting stage: the full figure
  // the stage at which each panel appears: Observed, Prior, Start, After the flow, Truth
  var PANEL_STAGE = [1, 2, 3, 4, 5];
  // transition lengths (ms) when a stage is entered by a step forward; holds between stages under Play.
  // T_PRIOR, T_FADE and T_TRUTH must match the CSS transition durations in pipeline.css.
  var T_PRIOR = 1000,     // stage 2: the prior's scores fade in
      T_FADE = 800,       // stage 4: After the flow arrives (a copy of the start)
      T_MORPH = 1400,     // stage 4: blue to green, the method, the longest transition
      T_TRUTH = 900;      // stage 5: the Truth and the compare mark fade in
  // stage 3, Combine: two beats on one timeline (ms from the start of the step)
  var C = {
    sweep: 800,           // a line draws along the bracket arm from the source panel into Start
    cellsAt: 450, cells: 800,   // beat 1: Start's cells (observed in ink, masked hatched) fade in
    hold: 1600,           // each beat is held once it has arrived
    fillAt: 450, fill: 1000,    // beat 2: the hatched pairs fill with the prior's blue
    release: 600          // the emphasis is let go (matches the CSS opacity transition)
  };
  C.beat2 = C.cellsAt + C.cells + C.hold;            // 2850
  C.end = C.beat2 + C.fillAt + C.fill + C.hold;      // 5900: the emphasis is released
  C.dur = C.end + C.release;                         // 6500
  var HOLD = 1800, HOLD_FIRST = 1800, HOLD_REDUCED = 2800;

  /* ---------- self-test: the data this figure needs ---------- */
  function checkData(d) {
    var g = d && d.graph, errs = [];
    if (!g) return ['PIFM_DATA.graph is missing'];
    var n = g.n, m = n * (n - 1) / 2;
    if (!(n > 1)) errs.push('graph.n is not a node count');
    ['pairs', 'truth', 'observed'].forEach(function (k) {
      if (!Array.isArray(g[k]) || g[k].length !== m) errs.push('graph.' + k + ' must have ' + m + ' entries');
    });
    ['0', FLOW_K].forEach(function (k) {
      if (!g.scores || !Array.isArray(g.scores[k]) || g.scores[k].length !== m) errs.push('graph.scores["' + k + '"] must have ' + m + ' entries');
    });
    if (!g.dataset) errs.push('graph.dataset is missing');
    return errs;
  }

  /* ---------- AUC on the masked pairs ----------
     Rank-based (Mann-Whitney): the share of (true edge, non-edge) pairs among the masked pairs in which the
     true edge has the higher score, ties counting one half. Labels are graph.truth; returns a fraction. */
  function maskedAuc(g, s) {
    var pos = [], neg = [];
    g.pairs.forEach(function (p, k) { if (!g.observed[k]) (g.truth[k] ? pos : neg).push(s[k]); });
    if (!pos.length || !neg.length) return NaN;
    var w = 0;
    pos.forEach(function (a) { neg.forEach(function (b) { w += a > b ? 1 : a === b ? 0.5 : 0; }); });
    return w / (pos.length * neg.length);
  }

  /* ---------- pair lookup and the preselected pair ---------- */
  function prepare(fig) {
    var g = fig.data.graph, idx = {}, masked = [], best = -1, bestGain = -Infinity;
    var s0 = g.scores['0'], s1 = g.scores[FLOW_K];
    g.pairs.forEach(function (p, k) {
      idx[p[0] + ',' + p[1]] = k;
      if (g.observed[k]) return;
      masked.push(k);
      // informative: a true edge the prior scored low that the flow scored higher
      // (away from the diagonal, so its two rings do not overlap)
      if (g.truth[k] && s0[k] < 0.5 && p[1] - p[0] >= 3 && s1[k] - s0[k] > bestGain) { bestGain = s1[k] - s0[k]; best = k; }
    });
    if (best < 0) best = masked[0];
    fig.state.idx = idx;
    fig.state.masked = masked;
    // Print the exported AUC (computed from the unrounded scores, the value the prose and fig-steps quote).
    // maskedAuc on the 4-decimal scores in the data file differs in the last digit (ties), so it is only the fallback.
    var ex = g.auc || {};
    fig.state.auc = {
      prior: ex['0'] != null ? ex['0'] / 100 : maskedAuc(g, s0),
      flow: ex[FLOW_K] != null ? ex[FLOW_K] / 100 : maskedAuc(g, s1)
    };
    if (fig.state.sel == null) fig.state.sel = best;
  }

  /* ---------- operator marks ---------- */
  // A polyline with an arrowhead at its last point. main = the refinement arrow (heavier, --fg).
  function arrow(parent, pts, main) {
    var d = 'M' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join('L');
    P.svg('path', { d: d, 'class': 'pipeline-arrow' + (main ? ' main' : '') }, parent);
    var a = pts[pts.length - 2], b = pts[pts.length - 1];
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = main ? 10 : 7, W = main ? 5 : 3.6;
    var bx = b[0] - L * Math.cos(ang), by = b[1] - L * Math.sin(ang);
    var nx = -Math.sin(ang) * W, ny = Math.cos(ang) * W;
    P.svg('path', { d: 'M' + b[0] + ' ' + b[1] + 'L' + (bx + nx) + ' ' + (by + ny) + 'L' + (bx - nx) + ' ' + (by - ny) + 'Z',
      'class': 'pipeline-head' + (main ? ' main' : '') }, parent);
  }
  // A plain grey path (the bracket that gathers the two inputs).
  function line(parent, d, extra) { return P.svg('path', { d: d, 'class': 'pipeline-arrow' + (extra ? ' ' + extra : '') }, parent); }
  // The Combine beats (stage 3) draw on a group of their own, hidden at rest so the resting figure is unchanged:
  // the bracket split into its two arms (each can be dimmed), and for each arm a dark "sweep" route from the
  // input panel along the arm and the shared arrow into Start, with its own head. which = 'obs' | 'prior'.
  function beatRoute(B, which, pts) {
    var g = P.svg('g', { 'class': 'pipeline-sweep ' + which }, B.g);
    var a = pts[pts.length - 2], b = pts[pts.length - 1], L = 7, W = 3.6;
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    var bx = b[0] - L * Math.cos(ang), by = b[1] - L * Math.sin(ang);
    var nx = -Math.sin(ang) * W, ny = Math.cos(ang) * W;
    // the line stops at the base of the head, so it never pokes past the tip
    var body = pts.slice(0, -1).concat([[bx, by]]);
    var path = P.svg('path', { d: 'M' + body.map(function (p) { return p[0] + ' ' + p[1]; }).join('L'), 'class': 'pipeline-sweep-line' }, g);
    var head = P.svg('path', { d: 'M' + b[0] + ' ' + b[1] + 'L' + (bx + nx) + ' ' + (by + ny) + 'L' + (bx - nx) + ' ' + (by - ny) + 'Z',
      'class': 'pipeline-sweep-head' }, g);
    B.sweeps[which] = { g: g, path: path, head: head };
  }
  function beatGroup(parent) { return { g: P.svg('g', { 'class': 'pipeline-beats' }, parent), sweeps: {} }; }
  // The "compare" mark: a dashed grey line with a short tick across each end, no arrowheads.
  function compare(parent, x1, y1, x2, y2) {
    P.svg('line', { x1: x1, y1: y1, x2: x2, y2: y2, 'class': 'pipeline-compare' }, parent);
    var len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len * 6, ny = (x2 - x1) / len * 6;
    [[x1, y1], [x2, y2]].forEach(function (p) {
      P.svg('line', { x1: p[0] - nx, y1: p[1] - ny, x2: p[0] + nx, y2: p[1] + ny, 'class': 'pipeline-compare-tick' }, parent);
    });
  }
  // Operator text: lines from the first baseline y downwards (or upwards with up: the last baseline at y).
  function label(parent, lines, x, y, anchor, up) {
    var lh = 15;
    lines.forEach(function (s, k) {
      var yy = up ? y - (lines.length - 1 - k) * lh : y + k * lh;
      P.text(parent, s, x, yy, { anchor: anchor || 'middle', cls: 'pipeline-op' });
    });
  }
  // The dashed frame that sets the truth apart as the reference (around its heading and matrix).
  function frame(parent, p, headH) {
    var f = p.frame || FRAME;
    P.svg('rect', { x: p.x - f, y: p.y - headH - 4, width: p.s + 2 * f, height: p.s + headH + 4 + f,
      rx: 6, 'class': 'pipeline-frame' }, parent);
  }

  // Score fill: a square-root ramp, so the soft mid-range scores of the flow still show next to the
  // prior's near-0/1 scores. Same order and meaning as P.mix: --c-empty at 0, the full colour at 1.
  function ramp(v, meaning) { return P.mix(Math.sqrt(Math.max(0, v)), meaning); }
  // The fill of a masked cell part-way along the flow (u in [0,1]): score v on the same square-root ramp,
  // in a hue u of the way from the prior's blue to the flow's green. Tokens only, so the theme still applies.
  function rampBetween(v, u) {
    var p = Math.round(P.clamp(Math.sqrt(Math.max(0, v)), 0, 1) * 1000) / 10, h = Math.round(P.clamp(u, 0, 1) * 1000) / 10;
    if (p <= 0) return P.color.empty;
    var hue = 'color-mix(in oklab, ' + P.color.flow + ' ' + h + '%, ' + P.color.prior + ')';
    return 'color-mix(in oklab, ' + hue + ' ' + p + '%, ' + P.color.empty + ')';
  }

  /* ---------- sizes shared by both layouts ---------- */
  var OP_SIZE = 12.5;   // px; matches .pipeline-op in pipeline.css
  var PAD = 2;          // px kept clear at the stage edges
  var FRAME = 8;        // px between the truth matrix and its reference frame
  var HEAD2 = 46;       // two-line heading (word over symbol)
  var HEAD1 = 26;       // one-line heading
  var HEADI = 22;       // one-line heading of an input (smaller type)
  var RI = 0.55;        // input matrix side as a share of the backbone side (column layout)
  var SI_ROW = 120;     // input matrix side (px) in the single row; it shrinks only if the backbone would drop below ROW_MIN
  var ROW_MIN = 150;    // smallest backbone side (px) at which the single row is drawn
  var COL_MIN = 140;    // smallest backbone side (px) at which the column keeps the inputs at the left
  var TXT = {
    fill2: ['fill the', 'masked pairs'],
    fill1: ['fill the masked pairs'],
    flow2: ['K steps', 'of the flow'],
    flow1: ['K steps of the flow'],
    flowK: '(here K = ' + FLOW_K + ')',
    compare: 'compare'
  };
  function tw(lines) { return Math.max.apply(null, lines.map(function (s) { return P.textWidth(s, OP_SIZE); })); }
  function gaps() {
    return {
      fill: Math.ceil(18 + tw(TXT.fill2) + 18),          // bracket junction + label + margins
      flow: Math.ceil(tw(TXT.flow2.concat([TXT.flowK])) + 28),
      cmp: Math.ceil(tw([TXT.compare]) + 22) + FRAME
    };
  }
  // Two inputs stacked in one column, centred on the height cy. Returns their tops.
  function stackInputs(si, cy) {
    var vgap = 14, hs = 2 * HEADI + 2 * si + vgap, top = cy - hs / 2;
    return { obs: top + HEADI, prior: top + 2 * HEADI + si + vgap, top: top };
  }
  // The bracket and arrow from a stacked input column (right edge xr) into a matrix at x, height cy.
  function feedFromLeft(ops, xr, yObsMid, yPriorMid, x, cy) {
    var xj = xr + 18;
    line(ops, 'M' + (xr + 6) + ' ' + yObsMid + 'H' + xj + 'V' + yPriorMid + 'H' + (xr + 6), 'pipeline-bracket');
    arrow(ops, [[xj, cy], [x - 7, cy]]);
    label(ops, TXT.fill2, (xj + x) / 2, cy - 9, 'middle', true);
    var B = beatGroup(ops);
    line(B.g, 'M' + (xr + 6) + ' ' + yObsMid + 'H' + xj + 'V' + cy, 'pipeline-arm obs');
    line(B.g, 'M' + (xr + 6) + ' ' + yPriorMid + 'H' + xj + 'V' + cy, 'pipeline-arm prior');
    beatRoute(B, 'obs', [[xr + 6, yObsMid], [xj, yObsMid], [xj, cy], [x - 7, cy]]);
    beatRoute(B, 'prior', [[xr + 6, yPriorMid], [xj, yPriorMid], [xj, cy], [x - 7, cy]]);
    return B;
  }
  // The bar under two inputs side by side (centres cxA, cxB) and the arrow down at x into a heading whose
  // top is yEnd; the bar reaches x when x lies outside the pair.
  function feedFromAbove(ops, cxA, cxB, yb, x, yEnd) {
    line(ops, 'M' + cxA + ' ' + yb + 'v6M' + cxB + ' ' + yb + 'v6M' + Math.min(cxA, x) + ' ' + (yb + 6) + 'H' + Math.max(cxB, x), 'pipeline-bracket');
    arrow(ops, [[x, yb + 6], [x, yEnd]]);
    label(ops, TXT.fill1, x + 10, yb + 22, 'start');
    var B = beatGroup(ops);
    line(B.g, 'M' + cxA + ' ' + yb + 'v6H' + x, 'pipeline-arm obs');
    line(B.g, 'M' + cxB + ' ' + yb + 'v6H' + x, 'pipeline-arm prior');
    beatRoute(B, 'obs', [[cxA, yb], [cxA, yb + 6], [x, yb + 6], [x, yEnd]]);
    beatRoute(B, 'prior', [[cxB, yb], [cxB, yb + 6], [x, yb + 6], [x, yEnd]]);
    return B;
  }

  /* ---------- layouts ----------
     ops(G) draws the operator marks into three groups, one per stage: G.fill (stage 3, the bracket),
     G.flow (stage 4, the flow arrow and its labels), G.cmp (stage 5, the compare mark). */
  // row: inputs stacked → Start → Â, then the gap and the framed Truth. null when it does not fit.
  function rowLayout(W) {
    var G = gaps(), avail = W - 2 * PAD - FRAME;
    var free = avail - G.fill - G.flow - G.cmp;
    var si = Math.max(Math.round(RI * ROW_MIN), Math.min(SI_ROW, free - 3 * ROW_MIN));
    var s = Math.min(220, Math.floor((free - si) / 3));
    if (s >= ROW_MIN) {
      var x0 = PAD + Math.floor((avail - (si + G.fill + 3 * s + G.flow + G.cmp)) / 2);
      var st = stackInputs(si, 0), cy0 = (st.obs + st.prior + si) / 2;
      var dy = Math.max(HEAD2 + 6 - (cy0 - s / 2), -st.top + 0), cy = cy0 + dy;
      var by = cy - s / 2, xs = x0 + si + G.fill, xa = xs + s + G.flow, xt = xa + s + G.cmp;
      var panels = [
        { x: x0, y: st.obs + dy, s: si, head: 'input' }, { x: x0, y: st.prior + dy, s: si, head: 'input' },
        { x: xs, y: by, s: s, head: 'two' }, { x: xa, y: by, s: s, head: 'two' }, { x: xt, y: by, s: s, head: 'two', ref: true }];
      return { panels: panels, H: Math.ceil(Math.max(panels[1].y + si, by + s + FRAME) + PAD),
        ops: function (O) {
          O.beats = feedFromLeft(O.fill, x0 + si, panels[0].y + si / 2, panels[1].y + si / 2, xs, cy);
          arrow(O.flow, [[xs + s + 7, cy], [xa - 7, cy]], true);
          label(O.flow, TXT.flow2, (xs + s + xa) / 2, cy - 10, 'middle', true);
          label(O.flow, [TXT.flowK], (xs + s + xa) / 2, cy + 22);
          compare(O.cmp, xa + s + 7, cy, xt - FRAME - 7, cy);
          label(O.cmp, [TXT.compare], (xa + s + xt - FRAME) / 2, cy - 10, 'middle', true);
        } };
    }
    return null;
  }

  // column: inputs | Start over Â | Truth beside Â; the backbone runs straight down the middle column.
  function columnLayout(W) {
    var G = gaps(), avail = W - 2 * PAD - FRAME;
    var s = Math.min(220, Math.floor((avail - G.fill - G.cmp) / (2 + RI)));
    if (s >= COL_MIN) {
      var si = Math.round(RI * s), x0 = PAD + Math.floor((avail - (si + G.fill + 2 * s + G.cmp)) / 2);
      var xb = x0 + si + G.fill, xt = xb + s + G.cmp, gv = 54;
      var st = stackInputs(si, 0), cy0 = (st.obs + st.prior + si) / 2;
      var dy = Math.max(HEAD2 + 2 - (cy0 - s / 2), -st.top), cy = cy0 + dy;
      var y1 = cy - s / 2, y2 = Math.max(y1 + s, st.prior + dy + si) + gv + HEAD2;
      var panels = [
        { x: x0, y: st.obs + dy, s: si, head: 'input' }, { x: x0, y: st.prior + dy, s: si, head: 'input' },
        { x: xb, y: y1, s: s, head: 'two' }, { x: xb, y: y2, s: s, head: 'two' }, { x: xt, y: y2, s: s, head: 'two', ref: true }];
      return { panels: panels, H: Math.ceil(y2 + s + FRAME + PAD),
        ops: function (O) {
          var xm = xb + s / 2, cy2 = y2 + s / 2;
          O.beats = feedFromLeft(O.fill, x0 + si, panels[0].y + si / 2, panels[1].y + si / 2, xb, cy);
          arrow(O.flow, [[xm, y1 + s + 7], [xm, y2 - HEAD2 - 2]], true);
          label(O.flow, TXT.flow1.concat([TXT.flowK]), xm + 14, y1 + s + 23, 'start');
          compare(O.cmp, xb + s + 7, cy2, xt - FRAME - 7, cy2);
          label(O.cmp, [TXT.compare], (xb + s + xt - FRAME) / 2, cy2 - 10, 'middle', true);
        } };
    }
    // phone: the inputs side by side on top, centred over the full width (off the backbone axis);
    // Start over Â in the left column, Truth beside Â in the right column
    var fr = 6, gc = Math.ceil(tw([TXT.compare]) + 14) + fr;
    var sp = Math.floor((W - 2 * PAD - fr - gc) / 2), xl = PAD, xr = PAD + sp + gc;
    var sip = Math.min(Math.round(0.72 * sp), 110), yi = HEADI, yb = yi + sip + 6;
    var ys = yb + 40 + HEAD1, ya = ys + sp + 54 + HEAD1;
    var p = [
      { x: Math.round(W / 2 - 14 - sip), y: yi, s: sip, head: 'input' }, { x: Math.round(W / 2 + 14), y: yi, s: sip, head: 'input' },
      { x: xl, y: ys, s: sp, head: 'one' }, { x: xl, y: ya, s: sp, head: 'one' }, { x: xr, y: ya, s: sp, head: 'one', ref: true, frame: fr }];
    return { panels: p, H: Math.ceil(ya + sp + fr + PAD),
      ops: function (O) {
        var xm = xl + sp / 2, cy2 = ya + sp / 2;
        O.beats = feedFromAbove(O.fill, p[0].x + sip / 2, p[1].x + sip / 2, yb, xm, ys - HEAD1 - 3);
        arrow(O.flow, [[xm, ys + sp + 7], [xm, ya - HEAD1 - 3]], true);
        label(O.flow, TXT.flow1.concat([TXT.flowK]), xm + 12, ys + sp + 23, 'start');
        compare(O.cmp, xl + sp + 6, cy2, xr - fr - 6, cy2);
        label(O.cmp, [TXT.compare], (xl + sp + xr - fr) / 2, cy2 - 10, 'middle', true);
      } };
  }

  /* ---------- the line under the figure ---------- */
  // Parts are [text, bold]; bold parts are values (<strong>) or, on a phone, the stage name.
  // beat: the Combine beat on show ('obs' | 'prior'); any other value gives the step's own sentence.
  function stageParts(fig, s, beat) {
    var g = fig.data.graph, st = fig.state, nm = g.n_masked_pairs != null ? g.n_masked_pairs : st.masked.length;
    var nAll = g.pairs.length, pct = function (x) { return P.fmt(100 * x, 1); };
    var lines = {
      1: [['Of the ' + nAll + ' pairs, ' + (nAll - nm) + ' are observed; the other ' + nm + ' are masked, and their entries are hidden.']],
      2: [['The link predictor scores every masked pair, one pair at a time.']],
      3: beat === 'obs' ? [['First, the observed entries are copied into the start.']]
        : beat === 'prior' ? [['Then the prior’s scores fill the masked pairs.']]
        : [['The observed entries and the prior’s scores together form the start of the flow.']],
      4: [['The flow refines all the masked pairs together in K steps, here K = ' + FLOW_K + '.']],
      5: [['AUC on the ' + nm + ' masked pairs of this graph: prior '], [pct(st.auc.prior), true],
          [', after ' + (FLOW_K === '1' ? 'one step' : FLOW_K + ' steps') + ' of the flow '], [pct(st.auc.flow), true], ['.']]
    };
    var parts = lines[s].slice();
    if (fig.narrow) parts.unshift([s + ' · ' + STAGES[s - 1] + ' ', 'name']);
    return parts;
  }
  // The pair readout, with only the values the stage has reached.
  function pairParts(fig, kk, s) {
    var g = fig.data.graph, p = g.pairs[kk], out = [['Pair ' + p[0] + '–' + p[1] + ': ']];
    if (g.observed[kk]) return out.concat([['observed ' + (g.truth[kk] ? 'edge' : 'non-edge'), true], [', the same in every matrix.']]);
    if (s < 2) return out.concat([['masked', true], [', its entry is hidden.']]);
    out.push(['prior '], [P.fmt(g.scores['0'][kk], 2), true]);
    if (s >= 4) out.push([', after ' + (FLOW_K === '1' ? 'one step ' : FLOW_K + ' steps ')], [P.fmt(g.scores[FLOW_K][kk], 2), true]);
    if (s >= 5) out.push([', truth: '], [g.truth[kk] ? 'edge' : 'non-edge', true]);
    out.push(['.']);
    return out;
  }
  function writeParts(el, parts) {
    P.clear(el);
    parts.forEach(function (pt) {
      if (pt[1] === 'name') P.el('span', { 'class': 'pipeline-stage-name' }, pt[0], el);
      else if (pt[1]) P.el('strong', null, pt[0], el);
      else el.appendChild(document.createTextNode(pt[0]));
    });
  }

  /* ---------- motion ---------- */
  function reducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function ease(u) { return 0.5 - 0.5 * Math.cos(Math.PI * P.clamp(u, 0, 1)); }   // gentle in and out, no overshoot
  function stopMorph(st) { if (st.raf) cancelAnimationFrame(st.raf); st.raf = null; }
  function stopPlay(fig) {
    var st = fig.state;
    if (st.playTimer) clearTimeout(st.playTimer);
    st.playTimer = null; st.playing = false;
  }

  // Show the figure at stage s. animate: play the entry transition of s (a step forward by one, or Play).
  // Returns the length of the transition in ms (0 when it switched at once).
  function enter(fig, s, animate) {
    var st = fig.state, v = st.view;
    stopMorph(st);
    var prev = st.stage;
    st.stage = s;
    st.pinned = false;
    if (st.seg) st.seg.set(s, true);
    if (!v) return 0;
    animate = animate && !reducedMotion() && prev === s - 1;
    v.paintEnd();
    if (!animate) {
      v.wrap.classList.add('pipeline-instant');
      v.applyStage(s);
      void v.wrap.offsetWidth;   // commit the new opacities before transitions come back
      v.wrap.classList.remove('pipeline-instant');
      v.refresh();
      return 0;
    }
    v.applyStage(s);
    v.refresh();
    var run = v.entry[s];
    if (!run) return s === 2 ? T_PRIOR : T_TRUTH;
    run.start();
    var t0 = null;
    function frame(now) {
      if (t0 == null) t0 = now;
      var t = now - t0;
      run.step(t);
      st.raf = t < run.dur ? requestAnimationFrame(frame) : null;
      if (!st.raf) v.paintEnd();
    }
    st.raf = requestAnimationFrame(frame);
    return run.dur;
  }

  // Play: stage 1 at once, then each later stage by a step forward, held in between. Under reduced motion every
  // change is instant, and the two Combine beats are shown as two held states of their own (then the end state).
  function play(fig) {
    var st = fig.state, reduced = reducedMotion();
    var seq = reduced ? [[2], [3, 'obs'], [3, 'prior'], [3, null], [4], [5]] : [[2], [3], [4], [5]];
    stopPlay(fig);
    st.playing = true;
    enter(fig, 1, false);
    function run(item) {
      if (item.length === 1) return enter(fig, item[0], true);
      if (st.stage !== item[0]) enter(fig, item[0], true);
      if (st.view) st.view.setBeat(item[1]);
      return 0;
    }
    function next(i, wait) {
      st.playTimer = setTimeout(function () {
        var dur = run(seq[i]);
        if (i < seq.length - 1) next(i + 1, dur + (reduced ? HOLD_REDUCED : HOLD));
        else st.playTimer = setTimeout(function () { stopPlay(fig); }, dur);
      }, wait);
    }
    next(0, reduced ? HOLD_REDUCED : HOLD_FIRST);
  }

  /* ---------- the figure ---------- */
  P.register('fig-pipeline', {
    init: function (fig) {
      var st = fig.state;
      st.stage = REST;
      if (checkData(fig.data).length) return;   // draw() reports the problem
      prepare(fig);
      st.seg = P.segmented(fig, {
        label: 'Pipeline',
        options: STAGES.map(function (name, i) { return { value: i + 1, label: name }; }),
        value: REST,
        onChange: function (s) { stopPlay(fig); enter(fig, s, true); }
      });
      st.seg.el.classList.add('pipeline-seg');
      // choosing the step already on show while Play runs (no change, so no onChange) also stops Play there
      st.seg.el.addEventListener('click', function (ev) {
        if (st.playing && ev.target.closest('[role="radio"]')) { stopPlay(fig); enter(fig, st.stage, false); }
      });
      st.playBtn = P.button(fig, { label: 'Play', onClick: function () { play(fig); } });
      st.playBtn.setAttribute('aria-label', 'Play the five steps of the pipeline in order, from the start');
    },

    draw: function (fig) {
      var errs = checkData(fig.data);
      if (errs.length) {
        console.error('fig-pipeline: data check failed:', errs.join('; '));
        P.el('p', { 'class': 'fig-placeholder' }, 'This figure needs data that is missing: ' + errs.join('; ') + '.', fig.stage);
        return;
      }
      if (!fig.state.idx) prepare(fig);
      var g = fig.data.graph, st = fig.state, n = g.n;
      var s0 = g.scores['0'], s1 = g.scores[FLOW_K];
      var narrow = fig.narrow, W = fig.width;
      stopMorph(st);
      P.legend(fig, [
        { kind: 'swatch', color: P.color.ink, label: 'observed edge' },
        { kind: 'hatch', label: narrow ? 'masked pair' : 'masked pair, unknown' },
        { kind: 'swatch', color: P.color.prior, label: narrow ? 'prior score' : 'prior score (fainter = lower)' },
        { kind: 'swatch', color: P.color.flow, label: narrow ? 'flow score' : 'flow score (fainter = lower)' },
        { kind: 'swatch', color: P.color.masked, label: narrow ? 'masked, truly an edge' : 'masked pair, truly an edge' },
        { kind: 'swatch', color: P.color.maskedNon, label: narrow ? 'masked, truly a non-edge' : 'masked pair, truly a non-edge' }
      ]);
      // the selector: stage names on wider screens, numbers 1 to 5 on a phone (the name goes in the line below)
      if (st.seg) {
        [].forEach.call(st.seg.el.querySelectorAll('[role="radio"]'), function (b, i) {
          b.textContent = narrow ? String(i + 1) : STAGES[i];
          if (narrow) b.setAttribute('aria-label', 'Step ' + (i + 1) + ', ' + STAGES[i]); else b.removeAttribute('aria-label');
        });
        fig.controls.classList.toggle('pipeline-narrow', narrow);
      }
      function k(i, j) { return st.idx[Math.min(i, j) + ',' + Math.max(i, j)]; }

      var L = rowLayout(W) || columnLayout(W);
      var summary = 'The observed graph and the prior fill the start; one straight arrow, ' + FLOW_K + ' step of the flow, refines the start into the reconstruction; the truth sits beside the reconstruction as the reference to compare with.';
      var wrap = P.el('div', { 'class': 'pipeline-wrap', tabindex: '0', role: 'group',
        'aria-label': 'Five adjacency matrices, shown in five steps of the pipeline: mask, prior, combine, flow and evaluate. Use the arrow keys to step through the masked pairs.' }, null, fig.stage);
      wrap.style.height = L.H + 'px';
      var svg = P.newSvg(wrap, W, L.H, 'Five adjacency matrices of the running graph. ' + summary);
      var hatch = P.hatch(svg, { gap: 4 });
      var ops = P.svg('g', { 'class': 'pipeline-ops', 'aria-hidden': 'true' }, svg);
      var O = {
        fill: P.svg('g', { 'class': 'pipeline-staged' }, ops),
        flow: P.svg('g', { 'class': 'pipeline-staged' }, ops),
        cmp: P.svg('g', { 'class': 'pipeline-staged' }, ops)
      };
      var staged = [{ el: O.fill, at: 3 }, { el: O.flow, at: 4 }, { el: O.cmp, at: 5 }];

      // cell painters, one per panel (each at the end of its own stage)
      function base(kk) { return { fill: g.truth[kk] ? P.color.ink : P.color.empty }; }
      function cls(kk) { return g.observed[kk] ? 'pipeline-obs' : 'pipeline-msk'; }
      var paint = [
        function (i, j) { var kk = k(i, j); return g.observed[kk] ? base(kk) : { fill: hatch }; },
        function (i, j) { var kk = k(i, j); return g.observed[kk] ? null : { fill: ramp(s0[kk], 'prior') }; },
        function (i, j) { var kk = k(i, j); var c = g.observed[kk] ? base(kk) : { fill: ramp(s0[kk], 'prior') }; c.className = cls(kk); return c; },
        function (i, j) { var kk = k(i, j); var c = g.observed[kk] ? base(kk) : { fill: ramp(s1[kk], 'flow') }; c.className = cls(kk); return c; },
        function (i, j) { var kk = k(i, j); return g.observed[kk] ? base(kk) : { fill: g.truth[kk] ? P.color.masked : P.color.maskedNon }; }
      ];

      // headings: HTML over the SVG so the symbols can be typeset with KaTeX
      var heads = [
        { word: 'Observed', tex: 'A^O', est: 'AO' },
        { word: 'Prior', tex: 'f_{\\text{prior}}(A^O)', est: 'fprior(AO)' },
        { word: 'Start', tex: 'A_0', est: 'A0' },
        { word: 'After the flow', tex: '\\hat{A}', est: 'A' },
        { word: 'Truth', tex: 'A', est: 'A', note: 'reference' }
      ];
      var mats = [], rings = [];
      L.panels.forEach(function (p, q) {
        var hd = heads[q], mode = p.head, hh = mode === 'two' ? HEAD2 : mode === 'one' ? HEAD1 : HEADI;
        var size = mode === 'input' ? 12.5 : P.textSize();
        var wWord = P.textWidth(hd.word, size, true), wSym = P.textWidth(hd.est, size * 1.1) + (hd.note ? P.textWidth(' · ' + hd.note, 12) : 0);
        var need = Math.ceil(mode === 'two' ? Math.max(wWord, wSym) : wWord + 6 + wSym) + 4;
        var hw = Math.max(p.s, need), hx = P.clamp(p.x + p.s / 2 - hw / 2, 0, W - hw);
        var h = P.el('div', { 'class': 'pipeline-head-label pipeline-staged pipeline-p' + q + ' ' + (mode === 'two' ? 'two' : 'one') + (mode === 'input' ? ' input' : '') + (p.ref ? ' ref' : '') }, null, wrap);
        h.style.left = hx + 'px'; h.style.top = (p.y - hh) + 'px'; h.style.width = hw + 'px'; h.style.height = hh + 'px';
        P.el('span', { 'class': 'pipeline-word' }, hd.word, h);
        var sym = P.el('span', { 'class': 'pipeline-sym' }, null, h);
        P.tex(P.el('span', null, null, sym), hd.tex);
        if (hd.note) P.el('span', { 'class': 'pipeline-note' }, ' · ' + hd.note, sym);
        if (p.ref) frame(O.cmp, p, hh);
        staged.push({ el: h, at: PANEL_STAGE[q] });
        // the panel: a dashed placeholder (seen only before the stage is reached), the cells, the ring
        var pg = P.svg('g', { 'class': 'pipeline-panel pipeline-p' + q }, svg);
        P.svg('rect', { x: p.x + 0.5, y: p.y + 0.5, width: p.s - 1, height: p.s - 1, rx: 2, 'class': 'pipeline-ph' }, pg);
        var cg = P.svg('g', { 'class': 'pipeline-cells' }, pg);
        // Start keeps a hatched copy of the masked cells underneath, seen while the prior's scores pour in (stage 3)
        if (q === 2) P.matrix(cg, { n: n, size: p.s, x: p.x, y: p.y,
          cell: function (i, j) { return g.observed[k(i, j)] ? null : { fill: hatch }; } });
        mats.push(P.matrix(cg, {
          n: n, size: p.s, x: p.x, y: p.y, cell: paint[q],
          onCell: function (i, j, ev) {
            var kk = k(i, j);
            if (ev && ev.type === 'pointerdown') { st.sel = kk; st.pinned = ev.pointerType !== 'mouse'; }
            st.hover = kk;
            show();
          },
          onLeave: function (ev) { st.hover = null; if (!ev || ev.pointerType === 'mouse') st.pinned = false; show(); }
        }));
        rings.push(P.svg('g', { 'class': 'pipeline-ring', 'aria-hidden': 'true' }, pg));
        staged.push({ el: pg, at: PANEL_STAGE[q] });
      });
      L.ops(O);

      // masked cells of Start and of After the flow, for the transitions
      function maskedRects(m) {
        return st.masked.map(function (kk) { var p = g.pairs[kk]; return { kk: kk, rects: m.nodes(p[0], p[1]) }; });
      }
      var startM = maskedRects(mats[2]), afterM = maskedRects(mats[3]);
      function setStart(fn) { startM.forEach(function (c) { var v = fn(c.kk); c.rects.forEach(function (r) { r.style.fillOpacity = v; }); }); }
      function setAfter(fn) { afterM.forEach(function (c) { var v = fn(c.kk); c.rects.forEach(function (r) { r.style.fill = v; }); }); }

      // linked highlight: a --bg halo under a --fg ring, on both copies of the pair, in all five matrices
      function ring(i, j) {
        L.panels.forEach(function (p, q) {
          var hiG = rings[q];
          P.clear(hiG);
          [[i, j], [j, i]].forEach(function (rc) {
            var b = mats[q].rect(rc[0], rc[1]), o = 2;
            var a = { x: p.x + b.x - o, y: p.y + b.y - o, width: b.w + 2 * o, height: b.h + 2 * o };
            P.svg('rect', Object.assign({ 'class': 'pipeline-hi-halo' }, a), hiG);
            P.svg('rect', Object.assign({ 'class': 'pipeline-hi-ring' }, a), hiG);
          });
        });
      }

      // the line under the figure: the stage, or the pair while one is pointed at, tapped or focused
      var out = P.el('p', { 'class': 'fig-readout pipeline-readout', 'aria-live': 'polite' }, null, fig.stage);
      // reserve the height of the tallest line it can show, so nothing below it jumps
      (function reserve() {
        var longest = st.masked.reduce(function (a, kk) {
          return pairParts(fig, kk, 5).map(function (x) { return x[0]; }).join('').length > pairParts(fig, a, 5).map(function (x) { return x[0]; }).join('').length ? kk : a;
        }, st.masked[0]);
        var tall = 0;
        [1, 2, 3, 4, 5].forEach(function (s) {
          (s === 3 ? [null, 'obs', 'prior'] : [null]).forEach(function (b) {
            writeParts(out, stageParts(fig, s, b)); tall = Math.max(tall, out.offsetHeight);
          });
          writeParts(out, pairParts(fig, longest, s)); tall = Math.max(tall, out.offsetHeight);
        });
        out.style.minHeight = tall + 'px';
      })();
      function show() {
        var s = st.stage, kk = st.hover != null ? st.hover : st.sel;
        if (kk != null) { var p = g.pairs[kk]; ring(p[0], p[1]); }
        var pairOn = st.hover != null || st.focus || st.pinned;
        writeParts(out, pairOn && kk != null ? pairParts(fig, kk, s) : stageParts(fig, s, st.beat));
        var stageTxt = stageParts(fig, s, st.beat).map(function (x) { return x[0]; }).join('').replace(/^\d · \S+ /, '');
        var pairTxt = kk != null ? pairParts(fig, kk, s).map(function (x) { return x[0]; }).join('') : '';
        svg.setAttribute('aria-label', 'Five adjacency matrices of the running graph, with ' + n + ' nodes: observed, prior, start, after the flow at K = ' + FLOW_K +
          ', and truth, shown in five steps of the pipeline: mask, prior, combine, flow and evaluate. ' + summary + ' ' + g.n_masked_pairs + ' pairs are masked and ' + g.n_masked_edges +
          ' of them are true edges. Now showing step ' + s + ' of 5, ' + STAGES[s - 1] + (s < 5 ? '; the later panels are dimmed' : '') + ': ' + stageTxt + ' Outlined: ' + pairTxt);
      }

      // the view the stage machinery drives (replaced on every draw)
      // the Combine beats: Start's cells, the two sweep routes (see beatRoute), and the beat on show
      var startCells = svg.querySelectorAll('.pipeline-panel.pipeline-p2 > .pipeline-cells')[0];
      function cellsOpacity(v) {   // under script control while beat 1 runs; '' gives it back to the CSS
        startCells.style.transition = v === '' ? '' : 'none';
        startCells.style.opacity = v;
      }
      function sweep(which, u) {   // u in [0,1]: how far the line has drawn from the input into Start; '' = drawn (CSS)
        var sw = O.beats && O.beats.sweeps[which];
        if (!sw) return;
        if (u === '') { sw.path.style.strokeDasharray = ''; sw.path.style.strokeDashoffset = ''; sw.head.style.opacity = ''; return; }
        var len = sw.len || (sw.len = sw.path.getTotalLength());
        sw.path.style.strokeDasharray = len + ' ' + len;
        sw.path.style.strokeDashoffset = len * (1 - u);
        sw.head.style.opacity = P.clamp((u - 0.9) / 0.1, 0, 1);   // the head arrives with the line
      }
      // beat: 'obs' | 'prior' | 'end' (the emphasis being released) | null. CSS does the emphasis from data-beat.
      function beatOn(b) {
        st.beat = b;
        if (b) wrap.setAttribute('data-beat', b); else wrap.removeAttribute('data-beat');
        show();
      }

      // the view the stage machinery drives (replaced on every draw)
      st.view = {
        wrap: wrap,
        applyStage: function (s) {
          staged.forEach(function (x) { x.el.classList.toggle('pipeline-off', x.at > s); });
          wrap.setAttribute('data-stage', String(s));
        },
        // every cell at the end of its own stage, and no Combine beat (at once, so nothing is left half-done)
        paintEnd: function () {
          setStart(function () { return ''; }); setAfter(function (kk) { return ramp(s1[kk], 'flow'); });
          cellsOpacity(''); sweep('obs', ''); sweep('prior', '');
          if (st.beat) {
            wrap.classList.add('pipeline-instant');
            beatOn(null);
            void wrap.offsetWidth;
            wrap.classList.remove('pipeline-instant');
          }
          st.beatAnim = false;
        },
        // a Combine beat as a still state (Play under reduced motion): beat 1 keeps Start's masked pairs hatched
        setBeat: function (b) {
          st.beatAnim = false;
          setStart(function () { return b === 'obs' ? 0 : ''; });
          beatOn(b);
        },
        refresh: show,
        entry: {
          // Combine, in two held beats: the observed entries come in from the Observed panel along the upper arm
          // (Start shows them with the masked pairs still hatched), then the prior's scores come in from the Prior
          // panel along the lower arm and fill the hatched pairs with blue; then the emphasis is released
          3: { dur: C.dur,
            start: function () {
              st.beatAnim = true;
              cellsOpacity(0); setStart(function () { return 0; });
              sweep('obs', 0); beatOn('obs');
            },
            step: function (t) {
              sweep('obs', ease(t / C.sweep));
              cellsOpacity(ease((t - C.cellsAt) / C.cells));
              if (t >= C.beat2) {
                if (st.beat === 'obs') { sweep('prior', 0); beatOn('prior'); }
                sweep('prior', ease((t - C.beat2) / C.sweep));
                var e = ease((t - C.beat2 - C.fillAt) / C.fill);
                setStart(function () { return e; });
              }
              if (t >= C.end && st.beat !== 'end') beatOn('end');
            } },
          // the start is copied into the new panel, then every masked score moves in a straight line to its
          // K = 1 score: the true path for one Euler step; the hue turns from blue to green with it
          4: { dur: T_FADE + T_MORPH,
            start: function () { setAfter(function (kk) { return ramp(s0[kk], 'prior'); }); },
            step: function (t) {
              var e = ease((t - T_FADE) / T_MORPH);
              setAfter(function (kk) { return rampBetween(s0[kk] + e * (s1[kk] - s0[kk]), e); });
            } }
        }
      };
      st.view.applyStage(st.stage);
      // a redraw (the width changed) ends a running beat at once; a still beat (reduced-motion Play) is kept
      if (st.beat && !st.beatAnim && st.stage === 3) st.view.setBeat(st.beat);
      else { st.beat = null; st.beatAnim = false; }
      show();

      // keyboard: step through the masked pairs
      wrap.addEventListener('keydown', function (ev) {
        var list = st.masked, i = list.indexOf(st.sel), j = null;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') j = i < 0 ? 0 : (i + 1) % list.length;
        else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') j = i < 0 ? 0 : (i - 1 + list.length) % list.length;
        else if (ev.key === 'Home') j = 0; else if (ev.key === 'End') j = list.length - 1;
        if (j == null) return;
        ev.preventDefault();
        st.sel = list[j]; show();
      });
      wrap.addEventListener('focus', function () { st.focus = true; show(); });
      wrap.addEventListener('blur', function () { if (fig.redrawing) return; st.focus = false; show(); });
      if (document.activeElement === wrap) st.focus = true;
    }
  });
})();
