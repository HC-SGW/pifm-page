/* fig-pipeline: "PIFM starts the flow at the prior".
   The paper's Figure 1 redrawn with the real cells of one graph from window.PIFM_DATA.cases. The data
   holds one case today, the page's running graph (ENZYMES), so the "Graph" control is hidden; it shows
   again when the data lists more than one case.
   Seven panels:
     inputs     Observed A^O and Prior f_prior(A^O), drawn smaller, gathered by a bracket into
     backbone   Start A_0 --[flow model v_theta]--> After the flow Â --[threshold]--> Binarized,
                with a time bar t = 0 .. 1 under After the flow;
     drawings   two node-link drawings of the graph: Reconstructed (the binarized PIFM output) and the
                Truth (reference, in a dashed frame, joined by a "compare" mark, never an arrow).
   The layout follows the measured stage width (fig.width):
     row     (wide stages, 840 px and up): the backbone in one left-to-right line with the stacked inputs at
             its left, the two drawings side by side underneath.
     column  (the 680 px column): Start above After the flow, Binarized beside After the flow, the inputs
             feed Start from the left; the two drawings side by side underneath.
     phone   (narrower): the inputs side by side on top, Start above After the flow in the left column,
             Binarized beside it; the two drawings stacked, joined by a vertical compare mark.
   Six steps, chosen with a radio group or played in order with Play:
     1 Mask      Observed, masked pairs hatched
     2 Prior     + Prior (its blue scores fade in)
     3 Combine   + Start, in two held beats: beat 1, the observed entries arrive along the upper arm and the
                 masked cells of Start stay as hatched, outlined holes; beat 2, every prior cell travels from
                 its place in Prior to the same place in Start (one staggered sweep) and its hole closes as
                 it lands
     4 Flow      + After the flow, the flow model and the time bar: t runs from 0 to 1 and each masked cell
                 moves on the straight line A_0 + t (Â − A_0) (the true path for one step of the flow), blue
                 turning green; the masked pairs the flow changes most are outlined
     5 Binarize  + Binarized: each masked score settles to full (an edge, score at least tau.flow) or empty,
                 as given by pred.flow
     6 Compare   + the two drawings; the line under the figure gives the found counts and the masked-pair AUC
   The resting state is step 6. Panels not yet reached stay in place as dashed placeholders, so nothing moves
   when the step changes. Only a step forward by one (or Play) animates; any other change, and every change
   under prefers-reduced-motion, switches at once. Nothing plays by itself.
   The masked pairs carry one mark through steps 1 to 5: hatched while unknown, a light outline once filled.
   Linked reading: pointing at or tapping a pair (a cell, or an edge in a drawing) outlines it in every matrix
   and both drawings, and the line under the figure gives that pair's values, only those the step has
   reached. At rest one informative masked pair is outlined. Keyboard: arrow keys step through the masked pairs.
   Every number comes from window.PIFM_DATA.cases; no literal colour here (tokens via PIFM.color / PIFM.mix). */
(function () {
  'use strict';
  var P = window.PIFM;
  var STAGES = ['Mask', 'Prior', 'Combine', 'Flow', 'Binarize', 'Compare'];
  var NST = STAGES.length;
  var REST = NST;     // the resting step: the full figure
  // panels: 0 Observed, 1 Prior, 2 Start, 3 After the flow, 4 Binarized, 5 Reconstructed, 6 Truth
  var PANEL_STAGE = [1, 2, 3, 4, 5, 6, 6];
  var NMAT = 5;       // panels 0..4 are matrices, 5 and 6 are drawings
  var CASE_LABEL = { enzymes: 'ENZYMES, sparse', imdb: 'IMDB-B, dense', 'imdb-complete': 'IMDB-B, complete' };
  var CASE_SHORT = { enzymes: 'ENZYMES', imdb: 'IMDB-B', 'imdb-complete': 'Complete' };
  // transition lengths (ms) when a step is entered by a step forward; holds between steps under Play.
  // T_PRIOR and T_SHOW must match the CSS transition durations in pipeline.css.
  var T_PRIOR = 1000,     // step 2: the prior's scores fade in
      T_FADE = 800,       // steps 4 and 5: the new matrix arrives (a copy of the one before it)
      T_MORPH = 2000,     // step 4: t runs from 0 to 1
      CUT_SPREAD = 500,   // step 5: a cell far from the threshold settles first, one at the threshold this much later
      CUT_DUR = 800,      // step 5: the time one cell takes to settle
      T_SHOW = 900;       // step 6: the drawings fade in
  var T_CUT = T_FADE + CUT_SPREAD + CUT_DUR;
  // step 3, Combine: two beats on one timeline (ms from the start of the step)
  var C = {
    sweep: 800,                 // beat 1: a line draws along the upper arm from Observed into Start
    cellsAt: 450, cells: 800,   // beat 1: Start's cells (observed in ink, masked as hatched holes) fade in
    hold: 1600,                 // each beat is held once it has arrived
    flyAt: 200,                 // beat 2: the first prior cell leaves the Prior panel
    spread: 2000,               // beat 2: the last cell leaves this much after the first (a diagonal sweep,
                                // evenly spaced in time), so about fly / spread of the cells are in the air at once
    fly: 900,                   // beat 2: the time one cell takes to travel into its hole
    release: 600                // the emphasis is let go (matches the CSS opacity transition)
  };
  C.beat2 = C.cellsAt + C.cells + C.hold;                      // 2850
  C.end = C.beat2 + C.flyAt + C.spread + C.fly + C.hold;       // 7550: the emphasis is released
  C.dur = C.end + C.release;                                   // 8150
  var HOLD = 1800, HOLD_FIRST = 1800, HOLD_REDUCED = 2800;
  // the masked pairs outlined at step 4: the largest changes, at most this share of the masked pairs,
  // and only changes of at least CHG_MIN (so a graph the flow barely changes gets no outlines)
  var CHG_SHARE = 0.1, CHG_MIN = 0.2;

  /* ---------- self-test: the data this figure needs ---------- */
  function flowKey(c) { var s = c.steps; return String(s[s.length - 1]); }
  function checkData(d) {
    var cs = d && d.cases, errs = [];
    if (!Array.isArray(cs) || !cs.length) return ['PIFM_DATA.cases is missing'];
    cs.forEach(function (c, q) {
      var pre = 'cases[' + q + '].', n = c && c.n, m = n * (n - 1) / 2;
      if (!(n > 1)) { errs.push(pre + 'n is not a node count'); return; }
      if (!Array.isArray(c.pos) || c.pos.length !== n) errs.push(pre + 'pos must have one position per node');
      ['pairs', 'truth', 'observed'].forEach(function (k) {
        if (!Array.isArray(c[k]) || c[k].length !== m) errs.push(pre + k + ' must have ' + m + ' entries');
      });
      if (!Array.isArray(c.steps) || !c.steps.length) errs.push(pre + 'steps is missing');
      else ['0', flowKey(c)].forEach(function (k) {
        if (!c.scores || !Array.isArray(c.scores[k]) || c.scores[k].length !== m) errs.push(pre + 'scores["' + k + '"] must have ' + m + ' entries');
      });
      if (!c.pred || !Array.isArray(c.pred.flow) || c.pred.flow.length !== m) errs.push(pre + 'pred.flow must have ' + m + ' entries');
      if (!c.tau || typeof c.tau.flow !== 'number') errs.push(pre + 'tau.flow is missing');
      if (!c.counts || !c.counts.flow || !c.counts.prior) errs.push(pre + 'counts is missing');
      if (!c.dataset) errs.push(pre + 'dataset is missing');
    });
    return errs;
  }

  /* ---------- per graph: pair lookup, the preselected pair, the pairs the flow changes most ---------- */
  function prepCase(c) {
    var K = flowKey(c), s0 = c.scores['0'], s1 = c.scores[K], idx = {}, masked = [], best = -1, bestGain = -Infinity;
    c.pairs.forEach(function (p, k) {
      idx[p[0] + ',' + p[1]] = k;
      if (c.observed[k]) return;
      masked.push(k);
      // informative: a true edge the prior scored low that the flow scored higher
      // (away from the diagonal, so its two rings do not overlap)
      if (c.truth[k] && s0[k] < 0.5 && p[1] - p[0] >= 3 && s1[k] - s0[k] > bestGain) { bestGain = s1[k] - s0[k]; best = k; }
    });
    // no such pair (every masked pair is an edge the prior already scores high): the first one away from the diagonal
    if (best < 0) best = masked.filter(function (kk) { return c.pairs[kk][1] - c.pairs[kk][0] >= 3; })[0];
    if (best == null) best = masked[0];
    var d = function (kk) { return Math.abs(s1[kk] - s0[kk]); };
    var chg = masked.slice().sort(function (a, b) { return d(b) - d(a); })
      .slice(0, Math.ceil(CHG_SHARE * masked.length)).filter(function (kk) { return d(kk) >= CHG_MIN; });
    var nme = c.n_masked_edges != null ? c.n_masked_edges : masked.filter(function (kk) { return c.truth[kk]; }).length;
    return { K: K, s0: s0, s1: s1, idx: idx, masked: masked, best: best, chg: chg, nme: nme,
      nm: c.n_masked_pairs != null ? c.n_masked_pairs : masked.length,
      steps: K === '1' ? 'one step' : K + ' steps' };
  }
  // the outcome of a masked pair after the cut: found | false | missed | null (a non-edge left out)
  function outcome(c, kk) {
    var e = c.pred.flow[kk], t = c.truth[kk];
    return e && t ? 'found' : e ? 'false' : t ? 'missed' : null;
  }

  /* ---------- operator marks ---------- */
  // A polyline with an arrowhead at its last point. main = the refinement arrow (heavier, --fg).
  function arrow(parent, pts, main) {
    var d = 'M' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join('L');
    P.svg('path', { d: d, 'class': 'pipeline-arrow' + (main ? ' main' : '') }, parent);
    var a = pts[pts.length - 2], b = pts[pts.length - 1];
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = main ? 9 : 7, W = main ? 4.5 : 3.6;
    var bx = b[0] - L * Math.cos(ang), by = b[1] - L * Math.sin(ang);
    var nx = -Math.sin(ang) * W, ny = Math.cos(ang) * W;
    P.svg('path', { d: 'M' + b[0] + ' ' + b[1] + 'L' + (bx + nx) + ' ' + (by + ny) + 'L' + (bx - nx) + ' ' + (by - ny) + 'Z',
      'class': 'pipeline-head' + (main ? ' main' : '') }, parent);
  }
  // A plain grey path (the bracket that gathers the two inputs).
  function line(parent, d, extra) { return P.svg('path', { d: d, 'class': 'pipeline-arrow' + (extra ? ' ' + extra : '') }, parent); }
  // The Combine beats (step 3) draw on a group of their own, hidden at rest so the resting figure is unchanged:
  // the bracket split into its two arms (each can be dimmed), and for each arm a dark "sweep" route from the
  // input panel along the arm and the shared arrow into Start, with its own head. which = 'obs' | 'prior'.
  function beatRoute(B, which, pts) {
    var g = P.svg('g', { 'class': 'pipeline-sweep ' + which }, B.g);
    var a = pts[pts.length - 2], b = pts[pts.length - 1], L = 7, W = 3.6;
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    var bx = b[0] - L * Math.cos(ang), by = b[1] - L * Math.sin(ang);
    var nx = -Math.sin(ang) * W, ny = Math.cos(ang) * W;
    var body = pts.slice(0, -1).concat([[bx, by]]);   // the line stops at the base of the head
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
  // The dashed frame that sets the truth apart as the reference (around its heading and drawing).
  function frame(parent, p, headH) {
    var f = p.frame || FRAME;
    P.svg('rect', { x: p.x - f, y: p.y - headH - 4, width: p.w + 2 * f, height: p.h + headH + 4 + f,
      rx: 6, 'class': 'pipeline-frame' }, parent);
  }
  // The flow model: a box on the backbone (its v_theta is HTML over the SVG, set in draw).
  function modelBox(parent, cx, cy, w) {
    w = w || BOX.w;
    P.svg('rect', { x: cx - w / 2, y: cy - BOX.h / 2, width: w, height: BOX.h, rx: 5, 'class': 'pipeline-model' }, parent);
    return { x: cx - w / 2, y: cy - BOX.h / 2, w: w, h: BOX.h };
  }
  // The time bar under After the flow: "t = 0.37", then a track from 0 to 1 with a green progress line and dot.
  function timeBar(parent, x, y, w) {
    var g = P.svg('g', { 'class': 'pipeline-tbar' }, parent);
    var lw = Math.ceil(P.textWidth('t = 0.00', OP_SIZE)) + 10, x0 = x + lw, x1 = x + w - 3;
    var txt = P.svg('text', { x: x, y: y + 4.5, 'class': 'pipeline-op pipeline-tbar-t' }, g);
    P.svg('tspan', { 'class': 'pipeline-tbar-var', text: 't' }, txt);
    var val = P.svg('tspan', { text: ' = 0.00' }, txt);
    P.svg('line', { x1: x0, y1: y, x2: x1, y2: y, 'class': 'pipeline-tbar-track' }, g);
    [[x0, '0'], [x1, '1']].forEach(function (e) {
      P.svg('line', { x1: e[0], y1: y - 4, x2: e[0], y2: y + 4, 'class': 'pipeline-tbar-track' }, g);
      P.text(g, e[1], e[0], y + 17, { anchor: 'middle', small: true });
    });
    var prog = P.svg('line', { x1: x0, y1: y, x2: x0, y2: y, 'class': 'pipeline-tbar-prog' }, g);
    var dot = P.svg('circle', { cx: x0, cy: y, r: 4, 'class': 'pipeline-tbar-dot' }, g);
    return function set(t) {
      var xx = Math.round((x0 + P.clamp(t, 0, 1) * (x1 - x0)) * 100) / 100;
      prog.setAttribute('x2', xx); dot.setAttribute('cx', xx);
      val.textContent = ' = ' + P.fmt(t, 2);
    };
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

  /* ---------- sizes shared by the layouts ---------- */
  var OP_SIZE = 12.5;   // px; matches .pipeline-op in pipeline.css
  var PAD = 2;          // px kept clear at the stage edges
  var FRAME = 8;        // px between the truth drawing and its reference frame
  var HEAD2 = 46;       // two-line heading (word over symbol)
  var HEAD1 = 26;       // one-line heading
  var HEADI = 22;       // one-line heading of an input (smaller type)
  var TB = 38;          // the time bar under After the flow (gap, bar, tick labels)
  var ROW_GAP = 30;     // between the matrices and the drawings
  var BOX = { w: 46, h: 32 };   // the flow model box
  var BOX_ROW = 40;             // its width in the single row
  var RI = 0.55;        // input matrix side as a share of the backbone side (column layout)
  var RI_ROW = 0.6;     // the same in the single row
  var ROW_MIN = 135;    // smallest backbone side (px) at which the single row is drawn
  var COL_MIN = 140;    // smallest backbone side (px) at which the column keeps the inputs at the left
  var MARK_MIN = 7;     // px: smallest Prior cell that keeps the masked-pair outline
  var ASPECT = 0.66, ASPECT_PHONE = 0.72;   // height / width of a drawing box
  function texts(c, I) {
    return {
      fill2: ['fill the', 'masked pairs'],
      fill1: ['fill the masked pairs'],
      model: 'flow model',
      steps: 'K = ' + I.K,
      cut: ['threshold', 'τ = ' + P.fmt(c.tau.flow, 2)],
      compare: 'compare'
    };
  }
  function tw(lines) { return Math.max.apply(null, lines.map(function (s) { return P.textWidth(s, OP_SIZE); })); }
  // tight: the single row, where the labels sit above and below their links (the backbone gets the width)
  function gaps(T, tight) {
    return tight ? {
      fill: Math.ceil(14 + tw(T.fill2) + 12),
      flow: Math.ceil(Math.max(tw([T.model]) + 10, BOX_ROW + 48)),
      cut: Math.ceil(tw(T.cut) + 20),
      cmp: Math.ceil(tw([T.compare]) + 22) + FRAME
    } : {
      fill: Math.ceil(18 + tw(T.fill2) + 18),          // bracket junction + label + margins
      flow: Math.ceil(Math.max(tw([T.model, T.steps]), BOX.w) + 44),
      cut: Math.ceil(tw(T.cut) + 30),
      cmp: Math.ceil(tw([T.compare]) + 22) + FRAME
    };
  }
  // Two inputs stacked in one column, centred on the height cy. Returns their tops.
  function stackInputs(si, cy) {
    var vgap = 14, hs = 2 * HEADI + 2 * si + vgap, top = cy - hs / 2;
    return { obs: top + HEADI, prior: top + 2 * HEADI + si + vgap, top: top, h: hs };
  }
  // The bracket and arrow from a stacked input column (right edge xr) into a matrix at x, height cy.
  function feedFromLeft(ops, T, xr, yObsMid, yPriorMid, x, cy, tight) {
    var xj = xr + (tight ? 14 : 18);
    line(ops, 'M' + (xr + 6) + ' ' + yObsMid + 'H' + xj + 'V' + yPriorMid + 'H' + (xr + 6), 'pipeline-bracket');
    arrow(ops, [[xj, cy], [x - 7, cy]]);
    label(ops, T.fill2, (xj + x) / 2, cy - 9, 'middle', true);
    var B = beatGroup(ops);
    line(B.g, 'M' + (xr + 6) + ' ' + yObsMid + 'H' + xj + 'V' + cy, 'pipeline-arm obs');
    line(B.g, 'M' + (xr + 6) + ' ' + yPriorMid + 'H' + xj + 'V' + cy, 'pipeline-arm prior');
    beatRoute(B, 'obs', [[xr + 6, yObsMid], [xj, yObsMid], [xj, cy], [x - 7, cy]]);
    beatRoute(B, 'prior', [[xr + 6, yPriorMid], [xj, yPriorMid], [xj, cy], [x - 7, cy]]);
    return B;
  }
  // The bar under two inputs side by side (centres cxA, cxB) and the arrow down at x into a heading whose
  // top is yEnd; the bar reaches x when x lies outside the pair.
  function feedFromAbove(ops, T, cxA, cxB, yb, x, yEnd) {
    line(ops, 'M' + cxA + ' ' + yb + 'v6M' + cxB + ' ' + yb + 'v6M' + Math.min(cxA, x) + ' ' + (yb + 6) + 'H' + Math.max(cxB, x), 'pipeline-bracket');
    arrow(ops, [[x, yb + 6], [x, yEnd]]);
    label(ops, T.fill1, x + 10, yb + 22, 'start');
    var B = beatGroup(ops);
    line(B.g, 'M' + cxA + ' ' + yb + 'v6H' + x, 'pipeline-arm obs');
    line(B.g, 'M' + cxB + ' ' + yb + 'v6H' + x, 'pipeline-arm prior');
    beatRoute(B, 'obs', [[cxA, yb], [cxA, yb + 6], [x, yb + 6], [x, yEnd]]);
    beatRoute(B, 'prior', [[cxB, yb], [cxB, yb + 6], [x, yb + 6], [x, yEnd]]);
    return B;
  }
  // The flow link drawn vertically (column and phone): Start's bottom y1 to After's heading top y2,
  // the model box on it at x, its two labels at its right.
  function flowDown(O, T, x, y1, y2) {
    var cy = Math.round((y1 + y2) / 2), b = modelBox(O.flow, x, cy);
    arrow(O.flow, [[x, y1 + 7], [x, b.y - 2]], true);
    arrow(O.flow, [[x, b.y + b.h + 2], [x, y2 - 2]], true);
    label(O.flow, [T.model, T.steps], x + BOX.w / 2 + 10, cy - 3, 'start');
    return b;
  }

  /* ---------- layouts ----------
     Each returns {panels, H, tbar: {x, y, w}, ops(O)}; ops draws the operator marks into four groups,
     one per step: O.fill (3, the bracket), O.flow (4, the flow link), O.cut (5, the threshold), O.cmp (6). */
  // row: inputs stacked → Start → model → After the flow → threshold → Binarized; the drawings underneath.
  function rowLayout(W, T) {
    var G = gaps(T, true), avail = W - 2 * PAD;
    var free = avail - G.fill - G.flow - G.cut;
    var s = Math.min(210, Math.floor(free / (3 + RI_ROW)));
    if (s < ROW_MIN) return null;
    var si = Math.round(RI_ROW * s);
    var x0 = PAD + Math.floor((avail - (si + G.fill + 3 * s + G.flow + G.cut)) / 2);
    var xs = x0 + si + G.fill, xa = xs + s + G.flow, xb = xa + s + G.cut;
    var hs = stackInputs(si, 0).h, cy = Math.ceil(Math.max(HEAD2 + s / 2, hs / 2)), by = cy - s / 2;
    var st = stackInputs(si, cy), row1 = Math.max(by + s + TB, cy + hs / 2);
    var dw = Math.floor((avail - G.cmp - FRAME) / 2), dh = Math.round(dw * ASPECT), yd = Math.ceil(row1 + ROW_GAP + HEAD1);
    var xr = PAD, xt = PAD + dw + G.cmp;
    var panels = [
      { x: x0, y: st.obs, s: si, head: 'input' }, { x: x0, y: st.prior, s: si, head: 'input' },
      { x: xs, y: by, s: s, head: 'two' }, { x: xa, y: by, s: s, head: 'two' }, { x: xb, y: by, s: s, head: 'two' },
      { x: xr, y: yd, w: dw, h: dh, head: 'one' }, { x: xt, y: yd, w: dw, h: dh, head: 'one', ref: true }];
    return { panels: panels, H: Math.ceil(yd + dh + FRAME + PAD), tbar: { x: xa, y: by + s + 16, w: s },
      ops: function (O) {
        O.beats = feedFromLeft(O.fill, T, x0 + si, st.obs + si / 2, st.prior + si / 2, xs, cy, true);
        var b = modelBox(O.flow, (xs + s + xa) / 2, cy, BOX_ROW);
        arrow(O.flow, [[xs + s + 4, cy], [b.x - 2, cy]], true);
        arrow(O.flow, [[b.x + b.w + 2, cy], [xa - 4, cy]], true);
        label(O.flow, [T.model], b.x + b.w / 2, b.y - 9, 'middle', true);
        label(O.flow, [T.steps], b.x + b.w / 2, b.y + b.h + 19);
        O.box = b;
        arrow(O.cut, [[xa + s + 5, cy], [xb - 5, cy]]);
        label(O.cut, T.cut, (xa + s + xb) / 2, cy - 10, 'middle', true);
        var cy2 = yd + dh / 2;
        compare(O.cmp, xr + dw + 7, cy2, xt - FRAME - 7, cy2);
        label(O.cmp, [T.compare], (xr + dw + xt - FRAME) / 2, cy2 - 10, 'middle', true);
      } };
  }

  // column: inputs | Start over After the flow | Binarized beside After the flow; the drawings underneath.
  function columnLayout(W, T) {
    var G = gaps(T), avail = W - 2 * PAD;
    var s = Math.min(220, Math.floor((avail - G.fill - G.cut) / (2 + RI)));
    if (s >= COL_MIN) {
      var si = Math.round(RI * s), x0 = PAD + Math.floor((avail - (si + G.fill + 2 * s + G.cut)) / 2);
      var xb = x0 + si + G.fill, xt = xb + s + G.cut, gv = BOX.h + 56;
      var hs = stackInputs(si, 0).h, cy = Math.ceil(Math.max(HEAD2 + 2 + s / 2, hs / 2)), y1 = cy - s / 2;
      var st = stackInputs(si, cy);
      var y2 = Math.max(y1 + s, cy + hs / 2) + gv + HEAD2;
      var row2 = y2 + s + TB;
      var dw = Math.floor((avail - G.cmp - FRAME) / 2), dh = Math.round(dw * ASPECT), yd = Math.ceil(row2 + ROW_GAP + HEAD1);
      var xr = PAD, xq = PAD + dw + G.cmp;
      var panels = [
        { x: x0, y: st.obs, s: si, head: 'input' }, { x: x0, y: st.prior, s: si, head: 'input' },
        { x: xb, y: y1, s: s, head: 'two' }, { x: xb, y: y2, s: s, head: 'two' }, { x: xt, y: y2, s: s, head: 'two' },
        { x: xr, y: yd, w: dw, h: dh, head: 'one' }, { x: xq, y: yd, w: dw, h: dh, head: 'one', ref: true }];
      return { panels: panels, H: Math.ceil(yd + dh + FRAME + PAD), tbar: { x: xb, y: y2 + s + 16, w: s },
        ops: function (O) {
          var cy2 = y2 + s / 2;
          O.beats = feedFromLeft(O.fill, T, x0 + si, st.obs + si / 2, st.prior + si / 2, xb, cy);
          O.box = flowDown(O, T, xb + s / 2, y1 + s, y2 - HEAD2);
          arrow(O.cut, [[xb + s + 7, cy2], [xt - 7, cy2]]);
          label(O.cut, T.cut, (xb + s + xt) / 2, cy2 - 10, 'middle', true);
          var cy3 = yd + dh / 2;
          compare(O.cmp, xr + dw + 7, cy3, xq - FRAME - 7, cy3);
          label(O.cmp, [T.compare], (xr + dw + xq - FRAME) / 2, cy3 - 10, 'middle', true);
        } };
    }
    // phone: the inputs side by side on top, centred over the full width (off the backbone axis);
    // Start over After the flow in the left column, Binarized beside After the flow in the right column;
    // the two drawings stacked at full width, joined by a vertical compare mark
    var fr = 6, gc = Math.ceil(tw(T.cut) + 16);
    var sp = Math.floor((W - 2 * PAD - gc) / 2), xl = PAD, xr2 = PAD + sp + gc;
    var sip = Math.min(Math.round(0.72 * sp), 110), yi = HEADI, yb = yi + sip + 6;
    var ys = yb + 40 + HEAD1, ya = ys + sp + BOX.h + 48 + HEAD1;
    var dwp = W - 2 * PAD - 2 * fr, dhp = Math.round(dwp * ASPECT_PHONE);
    var yR = Math.ceil(ya + sp + TB + ROW_GAP + HEAD1), gcv = 44, yT = yR + dhp + gcv + HEAD1 + 4 + fr;
    var p = [
      { x: Math.round(W / 2 - 14 - sip), y: yi, s: sip, head: 'input' }, { x: Math.round(W / 2 + 14), y: yi, s: sip, head: 'input' },
      { x: xl, y: ys, s: sp, head: 'one' }, { x: xl, y: ya, s: sp, head: 'one' }, { x: xr2, y: ya, s: sp, head: 'one' },
      { x: PAD + fr, y: yR, w: dwp, h: dhp, head: 'one' }, { x: PAD + fr, y: yT, w: dwp, h: dhp, head: 'one', ref: true, frame: fr }];
    return { panels: p, H: Math.ceil(yT + dhp + fr + PAD), Hpre: Math.ceil(ya + sp + TB + PAD), tbar: { x: xl, y: ya + sp + 16, w: sp },
      flyFirst: 'y',
      ops: function (O) {
        var xm = xl + sp / 2, cy2 = ya + sp / 2;
        O.beats = feedFromAbove(O.fill, T, p[0].x + sip / 2, p[1].x + sip / 2, yb, xm, ys - HEAD1 - 3);
        O.box = flowDown(O, T, xm, ys + sp, ya - HEAD1 - 3);
        arrow(O.cut, [[xl + sp + 6, cy2], [xr2 - 6, cy2]]);
        label(O.cut, T.cut, (xl + sp + xr2) / 2, cy2 - 10, 'middle', true);
        var x = W / 2, y1 = yR + dhp + 8, y2 = yT - HEAD1 - 4 - fr - 8;
        compare(O.cmp, x, y1, x, y2);
        label(O.cmp, [T.compare], x + 12, (y1 + y2) / 2 + 4, 'start');
      } };
  }

  /* ---------- the line under the figure ---------- */
  // Parts are [text, bold]; bold parts are values (<strong>) or, on a phone, the step name ('name').
  // beat: the Combine beat on show ('obs' | 'prior'); any other value gives the step's own sentence.
  function pctAuc(x) { var r = Math.round(x * 10) / 10; return (r % 1 === 0 ? String(r) : r.toFixed(1)) + '%'; }
  function stageParts(c, I, s, beat, narrow) {
    var nAll = c.pairs.length, nm = I.nm, cf = c.counts.flow, cp = c.counts.prior, lines;
    if (s === 1) lines = [['Of the ' + nAll + ' pairs, ' + (nAll - nm) + ' are observed. The other ' + nm + ' are masked and their entries are hidden.']];
    else if (s === 2) lines = [['The prior, a link predictor, scores every masked pair, one pair at a time.']];
    else if (s === 3) lines = beat === 'obs' ? [['First, the observed entries are copied into the start. The masked pairs are left as holes.']]
      : beat === 'prior' ? [['Then the prior’s scores fill the holes, each one from its own place in the prior.']]
      : [['The observed entries and the prior’s scores together form the start of the flow.']];
    else if (s === 4) {
      lines = [['The flow model refines all the masked pairs together, here in ' + I.steps + ' from t = 0 to t = 1.']];
      if (I.chg.length) lines.push([' Outlined: the '], [String(I.chg.length), true], [' masked pairs it changes most.']);
    } else if (s === 5) lines = [['A masked pair with a score of at least '], [P.fmt(c.tau.flow, 2), true],
      [' becomes an edge, the others become non-edges. The threshold is chosen on validation graphs.']];
    else {
      var N = String(I.nme), F = String(cf.found), Pr = String(cp.found);
      if (cf.found === I.nme && cp.found === I.nme) lines = [['PIFM and the prior alone both find all '], [N, true], [' masked edges.']];
      else if (cf.found === I.nme) lines = [['PIFM finds all '], [N, true], [' masked edges and the prior alone finds '], [Pr, true], ['.']];
      else lines = [['Of the ' + N + ' masked edges, PIFM finds '], [F, true], [' and the prior alone finds '], [Pr, true], ['.']];
      var a = c.auc || {}, a0 = a['0'], a1 = a[I.K];
      if (a0 != null && a1 != null) lines.push([' AUC on the masked pairs: '], [pctAuc(a0), true], [' for the prior, '],
        [pctAuc(a1), true], [' after ' + I.steps + ' of the flow.']);
    }
    if (narrow) lines.unshift([s + ' · ' + STAGES[s - 1] + ' ', 'name']);
    return lines;
  }
  // The pair readout, with only the values the step has reached.
  function pairParts(c, I, kk, s) {
    var p = c.pairs[kk], out = [['Pair ' + p[0] + '–' + p[1] + ': ']];
    if (c.observed[kk]) return out.concat([['observed ' + (c.truth[kk] ? 'edge' : 'non-edge'), true], [', the same in every panel.']]);
    if (s < 2) return out.concat([['masked', true], [', its entry is hidden.']]);
    out.push(['masked, prior '], [P.fmt(I.s0[kk], 2), true]);
    if (s >= 4) out.push([', after ' + I.steps + ' '], [P.fmt(I.s1[kk], 2), true]);
    if (s >= 5) out.push([', becomes '], [c.pred.flow[kk] ? 'an edge' : 'a non-edge', true]);
    if (s >= 6) {
      var o = outcome(c, kk);
      out.push([', truly ' + (c.truth[kk] ? 'an edge' : 'a non-edge')]);
      if (o) out.push([': '], [o === 'false' ? 'a false edge' : o, true]);
    }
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
  function plain(parts) { return parts.filter(function (x) { return x[1] !== 'name'; }).map(function (x) { return x[0]; }).join(''); }

  /* ---------- the legend, per step ---------- */
  function legendItems(c, I, s, narrow) {
    if (s >= 6) {
      var cf = c.counts.flow, pl = function (x, one, many) { return x + ' ' + (x === 1 ? one : many); };
      var it6 = [{ kind: 'line', color: P.color.ink, cls: 'pipeline-key-obs', label: 'observed edge' }];
      if (cf.found) it6.push({ kind: 'line', color: P.color.flow, cls: 'pipeline-key-found', label: pl(cf.found, 'masked edge', 'masked edges') + ' found' });
      if (cf['false']) it6.push({ kind: 'dash', color: P.color.flow, cls: 'pipeline-key-false', label: pl(cf['false'], 'false edge', 'false edges') });
      if (cf.missed) it6.push({ kind: 'dash', color: P.color.masked, cls: 'pipeline-key-missed', label: pl(cf.missed, 'masked edge', 'masked edges') + ' missed' });
      if (I.nme) it6.push({ kind: 'dash', color: P.color.masked, label: 'masked edge' });
      return it6;
    }
    var it = [{ kind: 'swatch', color: P.color.ink, label: 'observed edge' },
      { kind: 'hatch', label: narrow ? 'masked pair' : 'masked pair, unknown' }];
    if (s >= 3) it.push({ kind: 'outline', color: P.color.hatch, label: narrow ? 'masked, filled' : 'masked pair, filled' });
    if (s >= 2) it.push({ kind: 'swatch', color: P.color.prior, label: narrow ? 'prior score' : 'prior score (fainter = lower)' });
    if (s >= 4) it.push({ kind: 'swatch', color: P.color.flow, label: narrow ? 'flow score' : 'flow score (fainter = lower)' });
    if (s === 4 && I.chg.length) it.push({ kind: 'outline', color: P.color.flow, label: narrow ? 'changed most' : 'changed most by the flow' });
    if (s >= 5) it.push({ kind: 'swatch', color: P.color.flow, cls: 'pipeline-key-cut', label: narrow ? 'edge after the cut' : 'masked pair, an edge after the cut' });
    return it;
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

  // Show the figure at step s. animate: play the entry transition of s (a step forward by one, or Play).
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
    if (!run) return s === 2 ? T_PRIOR : s === 6 ? T_SHOW : 0;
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

  // Play: step 1 at once, then each later step by a step forward, held in between. Under reduced motion every
  // change is instant, and the two Combine beats are shown as two held states of their own (then the end state).
  function play(fig) {
    var st = fig.state, reduced = reducedMotion();
    var seq = reduced ? [[2], [3, 'obs'], [3, 'prior'], [3, null], [4], [5], [6]] : [[2], [3], [4], [5], [6]];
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
      st.ci = 0;
      if (checkData(fig.data).length) return;   // draw() reports the problem
      var cases = fig.data.cases;
      st.info = cases.map(prepCase);
      st.sel = st.info[0].best;
      st.gseg = P.segmented(fig, {
        label: 'Graph',
        options: cases.map(function (c, i) { return { value: i, label: CASE_LABEL[c.key] || c.dataset }; }),
        value: 0,
        onChange: function (i) {
          stopPlay(fig); stopMorph(st);
          st.ci = i; st.sel = st.info[i].best; st.hover = null; st.pinned = false; st.beat = null; st.beatAnim = false;
          fig.redraw();
        }
      });
      st.gseg.el.classList.add('pipeline-graph-ctl');
      if (cases.length < 2) st.gseg.el.style.display = 'none';   // one graph: no selector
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
      st.playBtn.setAttribute('aria-label', 'Play the six steps of the pipeline in order, from the start');
    },

    draw: function (fig) {
      var errs = checkData(fig.data);
      if (errs.length) {
        console.error('fig-pipeline: data check failed:', errs.join('; '));
        P.el('p', { 'class': 'fig-placeholder' }, 'This figure needs data that is missing: ' + errs.join('; ') + '.', fig.stage);
        return;
      }
      var st = fig.state;
      if (!st.info) { st.info = fig.data.cases.map(prepCase); st.sel = st.info[st.ci || 0].best; }
      var c = fig.data.cases[st.ci], I = st.info[st.ci], n = c.n, s0 = I.s0, s1 = I.s1;
      var narrow = fig.narrow, W = fig.width, T = texts(c, I);
      stopMorph(st);
      // the selectors: full names on wider screens; on a phone short graph names and the numbers 1 to 6
      // (the step name then goes in the line below)
      if (st.seg) {
        [].forEach.call(st.seg.el.querySelectorAll('[role="radio"]'), function (b, i) {
          b.textContent = narrow ? String(i + 1) : STAGES[i];
          if (narrow) b.setAttribute('aria-label', 'Step ' + (i + 1) + ', ' + STAGES[i]); else b.removeAttribute('aria-label');
        });
        [].forEach.call(st.gseg.el.querySelectorAll('[role="radio"]'), function (b, i) {
          var cc = fig.data.cases[i], full = CASE_LABEL[cc.key] || cc.dataset;
          b.textContent = narrow ? (CASE_SHORT[cc.key] || cc.dataset) : full;
          if (narrow) b.setAttribute('aria-label', full); else b.removeAttribute('aria-label');
        });
        fig.controls.classList.toggle('pipeline-narrow', narrow);
      }
      function k(i, j) { return I.idx[Math.min(i, j) + ',' + Math.max(i, j)]; }

      var L = rowLayout(W, T) || columnLayout(W, T);
      var summary = 'The observed graph and the prior fill the start. The flow model refines the start in ' + I.steps +
        ', t runs from 0 to 1. A threshold of ' + P.fmt(c.tau.flow, 2) + ' cuts the refined scores to a binary matrix, drawn as the reconstructed graph next to the true graph.';
      var wrap = P.el('div', { 'class': 'pipeline-wrap', tabindex: '0', role: 'group',
        'aria-label': 'Five adjacency matrices and two drawings of the graph, shown in six steps of the pipeline: mask, prior, combine, flow, binarize and compare. Use the arrow keys to step through the masked pairs.' }, null, fig.stage);
      wrap.style.height = L.H + 'px';
      var svg = P.newSvg(wrap, W, L.H, 'The pipeline on one graph. ' + summary);
      var hatch = P.hatch(svg, { gap: 4 });
      var ops = P.svg('g', { 'class': 'pipeline-ops', 'aria-hidden': 'true' }, svg);
      var O = {
        fill: P.svg('g', { 'class': 'pipeline-staged' }, ops),
        flow: P.svg('g', { 'class': 'pipeline-staged' }, ops),
        cut: P.svg('g', { 'class': 'pipeline-staged' }, ops),
        cmp: P.svg('g', { 'class': 'pipeline-staged pipeline-late' }, ops)
      };
      // phone: the drawings are not reserved before step 6; the figure grows when they arrive
      if (L.Hpre) wrap.classList.add('pipeline-grow');
      var staged = [{ el: O.fill, at: 3 }, { el: O.flow, at: 4 }, { el: O.cut, at: 5 }, { el: O.cmp, at: 6 }];

      // cell painters, one per matrix (each at the end of its own step)
      function base(kk) { return { fill: c.truth[kk] ? P.color.ink : P.color.empty }; }
      function cls(kk) { return c.observed[kk] ? 'pipeline-obs' : 'pipeline-msk'; }
      var paint = [
        function (i, j) { var kk = k(i, j); return c.observed[kk] ? base(kk) : { fill: hatch }; },
        function (i, j) { var kk = k(i, j); return c.observed[kk] ? null : { fill: ramp(s0[kk], 'prior') }; },
        function (i, j) { var kk = k(i, j); var q = c.observed[kk] ? base(kk) : { fill: ramp(s0[kk], 'prior') }; q.className = cls(kk); return q; },
        function (i, j) { var kk = k(i, j); var q = c.observed[kk] ? base(kk) : { fill: ramp(s1[kk], 'flow') }; q.className = cls(kk); return q; },
        function (i, j) { var kk = k(i, j); var q = c.observed[kk] ? base(kk) : { fill: c.pred.flow[kk] ? P.color.flow : P.color.empty }; q.className = cls(kk); return q; }
      ];

      // headings: HTML over the SVG so the symbols can be typeset with KaTeX
      var heads = [
        { word: 'Observed', tex: 'A^O', est: 'AO' },
        { word: 'Prior', tex: 'f_{\\text{prior}}(A^O)', est: 'fprior(AO)' },
        { word: 'Start', tex: 'A_0', est: 'A0' },
        { word: 'After the flow', tex: '\\hat{A}', est: 'A' },
        { word: 'Binarized', tex: '\\mathbf{1}[\\hat{A} \\ge \\tau]', est: '1[A ≥ τ]' },
        { word: 'Reconstructed', note: 'by PIFM' },
        { word: 'Truth', tex: 'A', est: 'A', note: '· reference' }
      ];
      var mats = [], rings = [], marks = [], draws = [];
      L.panels.forEach(function (p, q) {
        var hd = heads[q], mode = p.head, hh = mode === 'two' ? HEAD2 : mode === 'one' ? HEAD1 : HEADI;
        var pw = p.w || p.s, ph = p.h || p.s;
        var size = mode === 'input' ? 12.5 : P.textSize();
        var wWord = P.textWidth(hd.word, size, true);
        var wSym = (hd.tex ? P.textWidth(hd.est, size * 1.1) : 0) + (hd.note ? P.textWidth(' ' + hd.note, 12) : 0);
        var need = Math.ceil(mode === 'two' ? Math.max(wWord, wSym) : wWord + 6 + wSym) + 4;
        var hw = Math.max(pw, need), hx = P.clamp(p.x + pw / 2 - hw / 2, 0, W - hw);
        var late = q >= NMAT ? ' pipeline-late' : '';
        var h = P.el('div', { 'class': 'pipeline-head-label pipeline-staged pipeline-p' + q + ' ' + (mode === 'two' ? 'two' : 'one') + (mode === 'input' ? ' input' : '') + (p.ref ? ' ref' : '') + late }, null, wrap);
        h.style.left = hx + 'px'; h.style.top = (p.y - hh) + 'px'; h.style.width = hw + 'px'; h.style.height = hh + 'px';
        P.el('span', { 'class': 'pipeline-word' }, hd.word, h);
        if (hd.tex || hd.note) {
          var sym = P.el('span', { 'class': 'pipeline-sym' }, null, h);
          if (hd.tex) P.tex(P.el('span', null, null, sym), hd.tex);
          if (hd.note) P.el('span', { 'class': 'pipeline-note' }, (hd.tex ? ' ' : '') + hd.note, sym);
        }
        if (p.ref) frame(O.cmp, { x: p.x, y: p.y, w: pw, h: ph, frame: p.frame }, hh);
        staged.push({ el: h, at: PANEL_STAGE[q] });
        // the panel: a dashed placeholder (seen only before the step is reached), the content, the ring
        var pg = P.svg('g', { 'class': 'pipeline-panel pipeline-p' + q + late }, svg);
        P.svg('rect', { x: p.x + 0.5, y: p.y + 0.5, width: pw - 1, height: ph - 1, rx: 2, 'class': 'pipeline-ph' }, pg);
        var cg = P.svg('g', { 'class': 'pipeline-cells' }, pg);
        if (q < NMAT) {
          var gap = p.s / n >= 5 ? 1 : 0;
          // Start keeps a hatched copy of the masked cells underneath: the holes of step 3
          if (q === 2) P.matrix(cg, { n: n, size: p.s, x: p.x, y: p.y, gap: gap,
            cell: function (i, j) { return c.observed[k(i, j)] ? null : { fill: hatch }; } });
          var m = P.matrix(cg, {
            n: n, size: p.s, x: p.x, y: p.y, gap: gap, cell: paint[q],
            onCell: function (i, j, ev) { point(k(i, j), ev); },
            onLeave: leave
          });
          mats.push(m);
          // the masked-pair mark once a pair is filled (not on Observed, where the hatch is the mark)
          // (and not on a small Prior panel, where it would muddy the scores)
          if (q > 1 || (q === 1 && p.s / n >= MARK_MIN)) marks[q] = outlineCells(cg, p, m, I.masked, 'pipeline-mmark');
          rings.push(P.svg('g', { 'class': 'pipeline-ring', 'aria-hidden': 'true' }, pg));
        } else draws.push(drawGraph(cg, p, q === 5));
        staged.push({ el: pg, at: PANEL_STAGE[q] });
      });
      // the masked pairs the flow changes most: outlined in After the flow at step 4
      var chgG = P.svg('g', { 'class': 'pipeline-chg', 'aria-hidden': 'true' }, svg.querySelector('.pipeline-panel.pipeline-p3'));
      outlineCells(chgG, L.panels[3], mats[3], I.chg, 'pipeline-chg-halo', -1);
      outlineCells(chgG, L.panels[3], mats[3], I.chg, 'pipeline-chg-mark', -1);
      L.ops(O);
      // the flow model's symbol, over its box
      var bx = O.box, mt = P.el('div', { 'class': 'pipeline-model-tex pipeline-staged' }, null, wrap);
      mt.style.left = bx.x + 'px'; mt.style.top = bx.y + 'px'; mt.style.width = bx.w + 'px'; mt.style.height = bx.h + 'px';
      P.tex(mt, 'v_\\theta');
      staged.push({ el: mt, at: 4 });
      var setT = timeBar(O.flow, L.tbar.x, L.tbar.y, L.tbar.w);
      var flyG = P.svg('g', { 'class': 'pipeline-fliers', 'aria-hidden': 'true' }, svg);   // on top of everything

      // a light outline inside the given cells (both copies of each pair)
      // inset: px inside the cell edge (negative: outside it)
      function outlineCells(parent, p, m, list, klass, inset) {
        var g = P.svg('g', { 'class': klass + 's' }, parent), o = inset == null ? 0.4 : inset;
        list.forEach(function (kk) {
          var pr = c.pairs[kk];
          [[pr[0], pr[1]], [pr[1], pr[0]]].forEach(function (rc) {
            var b = m.rect(rc[0], rc[1]);
            P.svg('rect', { x: p.x + b.x + o, y: p.y + b.y + o, width: Math.max(0, b.w - 2 * o), height: Math.max(0, b.h - 2 * o), 'class': klass }, g);
          });
        });
        return g;
      }

      /* ----- the two drawings ----- */
      // The graph fitted into the panel box, aspect kept; nodes and lines as in fig-task.
      function drawGraph(parent, p, recon) {
        var pad = 14, xs = c.pos.map(function (v) { return v[0]; }), ys = c.pos.map(function (v) { return v[1]; });
        var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
        var dx = (x1 - x0) || 1, dy = (y1 - y0) || 1, iw = p.w - 2 * pad, ih = p.h - 2 * pad;
        var sc = Math.min(iw / dx, ih / dy), ox = (iw - dx * sc) / 2, oy = (ih - dy * sc) / 2;
        var pos = c.pos.map(function (v) { return [(ox + (v[0] - x0) * sc) / iw, (oy + (v[1] - y0) * sc) / ih]; });
        var dmin = Infinity;
        for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) dmin = Math.min(dmin, Math.hypot(c.pos[a][0] - c.pos[b][0], c.pos[a][1] - c.pos[b][1]));
        var r = P.clamp(Math.floor(dmin * sc * 0.36), 3.5, 11), labels = r >= 8;
        // drawing order: false edges underneath, then observed, missed, found on top
        var layers = { 'false': [], obs: [], missed: [], found: [], truth: [] };
        c.pairs.forEach(function (pr, kk) {
          var e = { i: pr[0], j: pr[1], kk: kk };
          if (c.observed[kk]) { if (c.truth[kk]) { e.cls = 'observed'; layers.obs.push(e); } return; }
          if (recon) {
            var o = outcome(c, kk);
            if (o === 'found') { e.cls = 'flow pipeline-e-found'; layers.found.push(e); }
            else if (o === 'false') { e.cls = 'flow pipeline-e-false'; layers['false'].push(e); }
            else if (o === 'missed') { e.cls = 'masked-edge pipeline-e-missed'; layers.missed.push(e); }
          } else if (c.truth[kk]) { e.cls = 'masked-edge'; layers.truth.push(e); }
        });
        var edges = layers['false'].concat(layers.obs, layers.missed, layers.found, layers.truth);
        var gr = P.graph(parent, { pos: pos, width: p.w, height: p.h, x: p.x, y: p.y, pad: pad, r: r, edges: edges, labels: labels });
        if (labels) gr.group.classList.add('pipeline-labelled', r < 10 ? 'small' : 'large');
        // highlight layer under the edges, then wide invisible hit lines between the edges and the nodes
        var hiG = P.svg('g', { 'class': 'pipeline-ghi', 'aria-hidden': 'true' });
        gr.group.insertBefore(hiG, gr.group.firstChild);
        var hitG = P.svg('g', { 'class': 'pipeline-hit' });
        gr.group.insertBefore(hitG, gr.group.lastChild);
        edges.forEach(function (e) {
          var p1 = gr.xy(e.i), p2 = gr.xy(e.j);
          var ln = P.svg('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], 'class': 'pipeline-hitline' }, hitG);
          ln.addEventListener('pointermove', function (ev) { point(e.kk, ev); });
          ln.addEventListener('pointerdown', function (ev) { point(e.kk, ev); });
          ln.addEventListener('pointerleave', leave);
        });
        return { gr: gr, hiG: hiG };
      }

      // pointing at a pair (a cell or an edge), and leaving it
      function point(kk, ev) {
        if (ev && ev.type === 'pointerdown') { st.sel = kk; st.pinned = ev.pointerType !== 'mouse'; }
        st.hover = kk;
        show();
      }
      function leave(ev) { st.hover = null; if (!ev || ev.pointerType === 'mouse') st.pinned = false; show(); }

      // masked cells of Start, After the flow and Binarized, for the transitions
      function maskedRects(m) {
        return I.masked.map(function (kk) { var p = c.pairs[kk]; return { kk: kk, rects: m.nodes(p[0], p[1]) }; });
      }
      var startM = maskedRects(mats[2]), afterM = maskedRects(mats[3]), binM = maskedRects(mats[4]);
      function setStart(fn) { startM.forEach(function (x) { var v = fn(x.kk); x.rects.forEach(function (r) { r.style.fillOpacity = v; }); }); }
      function setFill(list, fn) { list.forEach(function (x) { var v = fn(x.kk); x.rects.forEach(function (r) { r.style.fill = v; }); }); }
      function chgOpacity(v) { chgG.style.transition = v === '' ? '' : 'none'; chgG.style.opacity = v; }

      // linked highlight: a --bg halo under a --fg ring, on both copies of the pair, in all five matrices;
      // in the drawings, a soft band along the pair and its two nodes ringed
      function ring(i, j) {
        L.panels.forEach(function (p, q) {
          if (q >= NMAT) return;
          var hiG = rings[q];
          P.clear(hiG);
          [[i, j], [j, i]].forEach(function (rc) {
            var b = mats[q].rect(rc[0], rc[1]), o = 2;
            var a = { x: p.x + b.x - o, y: p.y + b.y - o, width: b.w + 2 * o, height: b.h + 2 * o };
            P.svg('rect', Object.assign({ 'class': 'pipeline-hi-halo' }, a), hiG);
            P.svg('rect', Object.assign({ 'class': 'pipeline-hi-ring' }, a), hiG);
          });
        });
        draws.forEach(function (d) {
          P.clear(d.hiG);
          d.gr.nodes.forEach(function (nd, q) { nd.classList.toggle('pipeline-node-hi', q === i || q === j); });
          var p1 = d.gr.xy(i), p2 = d.gr.xy(j);
          P.svg('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], 'class': 'pipeline-ghi-line' }, d.hiG);
        });
      }

      // the line under the figure: the step, or the pair while one is pointed at, tapped or focused
      var out = P.el('p', { 'class': 'fig-readout pipeline-readout', 'aria-live': 'polite' }, null, fig.stage);
      // reserve the height of the tallest line it can show (any graph, any step), so nothing below it jumps;
      // the same for the legend, which changes with the step
      (function reserve() {
        var tall = 0, longest = I.masked.reduce(function (a, kk) {
          return plain(pairParts(c, I, kk, 6)).length > plain(pairParts(c, I, a, 6)).length ? kk : a;
        }, I.masked[0]);
        fig.data.cases.forEach(function (cc, q) {
          for (var s = 1; s <= NST; s++) (s === 3 ? [null, 'obs', 'prior'] : [null]).forEach(function (b) {
            writeParts(out, stageParts(cc, st.info[q], s, b, narrow)); tall = Math.max(tall, out.offsetHeight);
          });
        });
        for (var s = 1; s <= NST; s++) { writeParts(out, pairParts(c, I, longest, s)); tall = Math.max(tall, out.offsetHeight); }
        out.style.minHeight = tall + 'px';
        var lg = fig.legendEl, lt = 0;
        lg.style.minHeight = '';
        for (s = 1; s <= NST; s++) { P.legend(fig, legendItems(c, I, s, narrow)); lt = Math.max(lt, lg.offsetHeight); }
        lg.style.minHeight = lt + 'px';
      })();
      function show() {
        var s = st.stage, kk = st.hover != null ? st.hover : st.sel;
        if (kk != null) { var p = c.pairs[kk]; ring(p[0], p[1]); }
        var pairOn = st.hover != null || st.focus || st.pinned;
        writeParts(out, pairOn && kk != null ? pairParts(c, I, kk, s) : stageParts(c, I, s, st.beat, narrow));
        var stageTxt = plain(stageParts(c, I, s, st.beat, false));
        var pairTxt = kk != null ? plain(pairParts(c, I, kk, s)) : '';
        svg.setAttribute('aria-label', 'The pipeline on one ' + c.dataset + ' graph with ' + n + ' nodes: five adjacency matrices (observed, prior, start, after the flow, binarized) and two drawings (reconstructed and truth), shown in six steps: mask, prior, combine, flow, binarize and compare. ' +
          summary + ' ' + I.nm + ' pairs are masked and ' + I.nme + ' of them are true edges. Now showing step ' + s + ' of ' + NST + ', ' + STAGES[s - 1] +
          (s < NST ? ', the later panels are dimmed' : '') + '. ' + stageTxt + ' Outlined: ' + pairTxt);
      }
      var legendAt = null;
      function setLegend(s) { if (legendAt === s) return; legendAt = s; P.legend(fig, legendItems(c, I, s, narrow)); }

      // the Combine beats: Start's cells, the two sweep routes (see beatRoute), and the beat on show
      var startCells = svg.querySelector('.pipeline-panel.pipeline-p2 > .pipeline-cells');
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
      // Beat 2: one copy of every masked prior cell travels from its place in Prior to the same place in Start
      // (a straight line, eased; the cell grows from the Prior cell size to the Start cell size). The copies
      // leave in a diagonal sweep, top left first; each hole closes as its cell lands.
      var fliers = null;
      function makeFliers() {
        P.clear(flyG);
        var pp = L.panels[1], ps = L.panels[2], m1 = mats[1], m2 = mats[2], list = [];
        I.masked.forEach(function (kk) {
          var pr = c.pairs[kk], tgt = m2.nodes(pr[0], pr[1]);
          [[pr[0], pr[1]], [pr[1], pr[0]]].forEach(function (rc, q) {
            var a = m1.rect(rc[0], rc[1]), b = m2.rect(rc[0], rc[1]);
            var r = P.svg('rect', { x: 0, y: 0, width: b.w, height: b.h, fill: ramp(s0[kk], 'prior'), 'class': 'pipeline-flier' }, flyG);
            r.style.visibility = 'hidden';
            list.push({ r: r, tgt: tgt[q], ax: pp.x + a.x, ay: pp.y + a.y, bx: ps.x + b.x, by: ps.y + b.y, k0: a.w / b.w,
              strip: L.flyFirst === 'y' ? rc[0] : rc[1], state: 0 });
          });
        });
        // the cells leave one strip of the matrix at a time, the strip across the direction of travel (a column
        // when they move right first, a row when they move down first); a strip leaves together, so it keeps the
        // Prior's pattern in the air, and the strips leave evenly spaced in time
        list.forEach(function (f) { f.d = C.flyAt + C.spread * f.strip / Math.max(1, n - 1); });
        return list;
      }
      function flyTo(t) {   // t: ms since the start of beat 2
        fliers.forEach(function (f) {
          var u = (t - f.d) / C.fly;
          if (u <= 0) { if (f.state !== 0) { f.r.style.visibility = 'hidden'; f.tgt.style.fillOpacity = 0; f.state = 0; } return; }
          if (u >= 1) { if (f.state !== 2) { f.r.style.visibility = 'hidden'; f.tgt.style.fillOpacity = 1; f.state = 2; } return; }
          // one axis leads: the cell first moves away from Observed (right in the row and column layouts,
          // where Observed is above Prior; down on a phone, where it is beside Prior), then turns into Start
          var yf = L.flyFirst === 'y', lw = yf ? 0.75 : 0.85, fw = yf ? 0.25 : 0.1;   // the phone drops further before it turns
          var lead = ease(Math.min(1, u / lw)), follow = ease(Math.max(0, (u - fw) / (1 - fw))), e = ease(u);
          var ex = L.flyFirst === 'y' ? follow : lead, ey = L.flyFirst === 'y' ? lead : follow, k1 = f.k0 + (1 - f.k0) * e;
          f.r.setAttribute('transform', 'translate(' + (f.ax + (f.bx - f.ax) * ex).toFixed(2) + ' ' + (f.ay + (f.by - f.ay) * ey).toFixed(2) + ') scale(' + k1.toFixed(4) + ')');
          if (f.state !== 1) { f.r.style.visibility = ''; f.state = 1; }
        });
      }
      function endFliers() { fliers = null; P.clear(flyG); }

      // the view the step machinery drives (replaced on every draw)
      st.view = {
        wrap: wrap,
        applyStage: function (s) {
          staged.forEach(function (x) { x.el.classList.toggle('pipeline-off', x.at > s); });
          if (L.Hpre) {
            var hh = s >= NST ? L.H : L.Hpre;
            wrap.style.height = hh + 'px';
            svg.setAttribute('height', hh); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + hh);
          }
          wrap.setAttribute('data-stage', String(s));
          setLegend(s);
        },
        // every cell at the end of its own step, and no Combine beat (at once, so nothing is left half-done)
        paintEnd: function () {
          setStart(function () { return ''; });
          setFill(afterM, function (kk) { return ramp(s1[kk], 'flow'); });
          setFill(binM, function (kk) { return c.pred.flow[kk] ? P.color.flow : P.color.empty; });
          setT(st.stage >= 4 ? 1 : 0); chgOpacity('');
          endFliers();
          cellsOpacity(''); sweep('obs', ''); sweep('prior', '');
          if (st.beat) {
            wrap.classList.add('pipeline-instant');
            beatOn(null);
            void wrap.offsetWidth;
            wrap.classList.remove('pipeline-instant');
          }
          st.beatAnim = false;
        },
        // a Combine beat as a still state (Play under reduced motion): beat 1 keeps Start's masked pairs as holes
        setBeat: function (b) {
          st.beatAnim = false;
          setStart(function () { return b === 'obs' ? 0 : ''; });
          beatOn(b);
        },
        refresh: show,
        entry: {
          // Combine, in two held beats: the observed entries come in from the Observed panel along the upper arm
          // (Start shows them with the masked pairs as hatched holes), then the prior's cells travel from the
          // Prior panel into the holes; then the emphasis is released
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
                if (st.beat === 'obs') { fliers = makeFliers(); beatOn('prior'); }
                if (fliers) flyTo(t - C.beat2);
              }
              if (t >= C.end && st.beat !== 'end') { endFliers(); beatOn('end'); }
            } },
          // the start is copied into the new panel, then t runs from 0 to 1 and every masked score moves on the
          // straight line A_0 + t (Â − A_0): the true path for one step of the flow; the hue turns from blue
          // to green with t, and the outlines of the largest changes come in over the second half
          4: { dur: T_FADE + T_MORPH,
            start: function () { setFill(afterM, function (kk) { return ramp(s0[kk], 'prior'); }); setT(0); chgOpacity(0); },
            step: function (t) {
              var e = ease((t - T_FADE) / T_MORPH);
              setFill(afterM, function (kk) { return rampBetween(s0[kk] + e * (s1[kk] - s0[kk]), e); });
              setT(e); chgOpacity(P.clamp((e - 0.5) / 0.5, 0, 1));
            } },
          // the soft scores are copied into the new panel, then each masked cell settles to full (an edge) or
          // empty; cells far from the threshold settle first, those close to it last
          5: { dur: T_CUT,
            start: function () { setFill(binM, function (kk) { return ramp(s1[kk], 'flow'); }); },
            step: function (t) {
              var tau = c.tau.flow;
              setFill(binM, function (kk) {
                var d = CUT_SPREAD * (1 - Math.min(1, Math.abs(s1[kk] - tau) / 0.5));
                var u = ease((t - T_FADE - d) / CUT_DUR), v = s1[kk] + u * ((c.pred.flow[kk] ? 1 : 0) - s1[kk]);
                return ramp(v, 'flow');
              });
            } }
        }
      };
      st.view.applyStage(st.stage);
      // a redraw (the width changed) ends a running beat at once; a still beat (reduced-motion Play) is kept
      setT(st.stage >= 4 ? 1 : 0);
      if (st.beat && !st.beatAnim && st.stage === 3) st.view.setBeat(st.beat);
      else { st.beat = null; st.beatAnim = false; wrap.removeAttribute('data-beat'); }
      show();

      // keyboard: step through the masked pairs
      wrap.addEventListener('keydown', function (ev) {
        var list = I.masked, i = list.indexOf(st.sel), j = null;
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
