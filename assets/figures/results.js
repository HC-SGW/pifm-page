/* Results section: the table #tab-results and the figure #fig-results, the same contrast two ways.
   - #tab-results (built once at load, not a registered figure): AUC on the masked pairs, named by a
     <caption> title line at the top; one row per prior, and per dataset the prior's value, a small muted
     arrow, and PIFM (MSE) started from that prior ("53.47 -> 62.48"); the higher value of each pair is
     bold on a faint tint of its meaning colour (green = PIFM, blue = prior). Below a thin rule, the three
     baselines without a prior, one value per dataset spanning the pair and its arrow.
   - #fig-results, link prediction: one dumbbell panel per dataset. Each row is one prior: a hollow blue
     dot at the prior's AUC, a filled green dot at PIFM's AUC (MSE), a grey connector, the gain at the
     right end of the row. Two grey reference lines per panel: DiGress + RePaint (dashed) and the flow
     from Gaussian noise (dotted), named in the legend. All panels share one scale in px per AUC point: on
     a wide stage each panel is as wide as its domain, on a phone the stacked panels share one domain.
   Every number comes from window.PIFM_DATA.lp. Gains and winners are computed from those numbers. */
(function () {
  'use strict';
  var P = window.PIFM;

  var N_DIGRESS = 'DiGress + RePaint', N_NOISE = 'Flow from Gaussian noise';
  var SM = 12;   // small label size in px for this figure (results.css sets --fig-text-sm to match)

  /* ---------- self-test: the data this figure needs ---------- */
  function selfTest(d) {
    var errs = [];
    function arr3(a) { return Array.isArray(a) && a.length === 3 && a.every(function (v) { return typeof v === 'number' && isFinite(v); }); }
    var lp = d && d.lp;
    if (!lp || !Array.isArray(lp.datasets) || lp.datasets.length !== 3) errs.push('lp.datasets must list 3 datasets');
    if (!lp || !Array.isArray(lp.priors) || lp.priors.length !== 5) errs.push('lp.priors must have 5 rows');
    else lp.priors.forEach(function (p) { if (!p.name || !arr3(p.prior_auc) || !arr3(p.pifm_mse_auc)) errs.push('lp prior row "' + p.name + '" lacks prior_auc / pifm_mse_auc'); });
    [N_DIGRESS, N_NOISE].forEach(function (n) { if (!lp || !find(lp.baselines, n) || !arr3(find(lp.baselines, n).auc)) errs.push('lp.baselines lacks "' + n + '"'); });
    return errs;
  }
  function find(list, name) { return (list || []).filter(function (r) { return r.name === name; })[0]; }

  /* ---------- small helpers ---------- */
  function f2(v) { return P.fmt(v, 2); }
  // Differences of the printed 2-decimal means, in whole hundredths, so ties never round by float noise.
  function diff(a, b) { return (Math.round(b * 100) - Math.round(a * 100)) / 100; }
  function gain(v) { return (v >= 0 ? '+' : '') + P.fmt(v, 2); }
  var N_NOISE_LONG = 'flow from Gaussian noise', N_NOISE_SHORT = 'Gaussian flow';
  function niceDomain(vals) {
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    return [Math.floor((lo - 0.5) / 5) * 5, Math.ceil((hi + 0.5) / 5) * 5];
  }
  // Tick step from the pixel scale: the smallest of 10, 25, 50 whose labels keep a gap.
  function tickList(x) {
    var dom = x.domain, pxPer = Math.abs(x.range[1] - x.range[0]) / ((dom[1] - dom[0]) || 1);
    var need = P.textWidth('100', SM) + 10, step = [10, 25, 50].filter(function (st) { return st * pxPer >= need; })[0] || 50, out = [];
    for (var v = Math.ceil(dom[0] / step - 1e-9) * step; v <= dom[1] + 1e-9; v += step) out.push(v);
    return out;
  }
  function hollow(parent, cx, cy, r) {
    return P.svg('circle', { cx: cx, cy: cy, r: r, 'class': 'results-hollow' }, parent);
  }
  function filled(parent, cx, cy, r, cls) {
    return P.svg('circle', { cx: cx, cy: cy, r: r, 'class': cls + ' pf-dot' }, parent);
  }

  // Legend: hollow blue, filled green, grey. The kit legend has no hollow dot, so the first swatch is restyled.
  // The two reference lines are named here, by their dash style, not in the drawing.
  function legend(fig) {
    var items = [
      { kind: 'dot', color: P.color.prior, label: 'prior' },
      { kind: 'dot', color: P.color.flow, label: 'PIFM started from that prior' },
      { kind: 'dash', color: P.color.ref, label: 'DiGress + RePaint' },
      { kind: 'dot-line', color: P.color.ref, label: 'flow from Gaussian noise' }
    ];
    var ul = P.legend(fig, items);
    var c = ul && ul.querySelector('li circle');
    if (c) { c.style.fill = ''; c.setAttribute('class', 'results-hollow'); c.setAttribute('r', '4'); }
  }

  P.register('fig-results', {
    init: function (fig) {
      fig.state.sel = null;            // index of the selected row (panel-major)
    },

    draw: function (fig) {
      var errs = selfTest(fig.data);
      if (errs.length) {
        errs.forEach(function (e) { console.error('fig-results data check: ' + e); });
        P.el('p', { 'class': 'fig-readout' }, 'The data for this figure is missing or incomplete: ' + errs[0] + '.', fig.stage);
        return;
      }
      legend(fig);
      drawLP(fig);
    }
  });

  /* ---------- shared interaction: row bands, pointer, keyboard, readout ---------- */
  function wire(fig, svg, items, out, defaultText, describe, order) {
    // items[k] = { band: <rect> }; order(k, key) -> next index for arrow keys
    svg.setAttribute('tabindex', '0');
    svg.setAttribute('focusable', 'true');
    function show(k) {
      fig.state.sel = k;
      items.forEach(function (it, i) { it.band.classList.toggle('on', i === k); });
      P.clear(out);
      if (k == null) { out.textContent = defaultText; return; }
      describe(k, out);
    }
    items.forEach(function (it, k) {
      it.band.addEventListener('pointerenter', function () { show(k); });
      it.band.addEventListener('pointermove', function () { if (fig.state.sel !== k) show(k); });
    });
    svg.addEventListener('pointerleave', function () { if (document.activeElement !== svg) show(null); });
    svg.addEventListener('focus', function () { if (fig.state.sel == null) show(0); });
    svg.addEventListener('blur', function () { if (!fig.redrawing) show(null); });
    svg.addEventListener('keydown', function (ev) {
      var k = fig.state.sel == null ? 0 : fig.state.sel, j = order(k, ev.key);
      if (ev.key === 'Escape') { show(null); return; }
      if (j == null) return;
      ev.preventDefault(); show(j);
    });
    show(fig.state.sel != null && fig.state.sel < items.length ? fig.state.sel : null);
  }
  function strongLine(out, parts) {   // parts: strings (plain) and {b: string} (bold value)
    parts.forEach(function (p) {
      if (typeof p === 'string') out.appendChild(document.createTextNode(p));
      else P.el('strong', null, p.b, out);
    });
  }

  /* ---------- the dumbbell plot: link prediction ---------- */
  function drawLP(fig) {
    var lp = fig.data.lp, ds = lp.datasets, pr = lp.priors, nP = ds.length, nR = pr.length;
    var dig = find(lp.baselines, N_DIGRESS).auc, noi = find(lp.baselines, N_NOISE).auc;
    var W = fig.width, narrow = fig.narrow, T = P.textSize();

    var gains = [];
    pr.forEach(function (p) { p.pifm_mse_auc.forEach(function (v, d) { gains.push(diff(p.prior_auc[d], v)); }); });
    var gMin = Math.min.apply(null, gains), gMax = Math.max.apply(null, gains);
    var nUp = gains.filter(function (x) { return x > 0; }).length;

    var labelW = Math.ceil(Math.max.apply(null, pr.map(function (p) { return P.textWidth(p.name, T); }))) + 14;
    var gainW = Math.ceil(Math.max.apply(null, gains.map(function (x) { return P.textWidth(gain(x), T); }))) + 12;
    var rowH = narrow ? 18 : 30, r = narrow ? 4.5 : 5, pad = 8;
    var gapX = 28, gapY = 10;
    var titleY = 14, refY0 = narrow ? titleY : 38, refDY = 16;   // label rows for the reference lines
    // Domains: one per panel on a wide stage (panel width follows the domain), one shared on a phone.
    var allVals = dig.concat(noi);
    pr.forEach(function (p) { allVals = allVals.concat(p.prior_auc, p.pifm_mse_auc); });
    var doms = ds.map(function (name, d) {
      if (narrow) return niceDomain(allVals);
      var vals = [dig[d], noi[d]];
      pr.forEach(function (p) { vals.push(p.prior_auc[d], p.pifm_mse_auc[d]); });
      return niceDomain(vals);
    });
    var spans = doms.map(function (dm) { return dm[1] - dm[0]; }), spanSum = spans.reduce(function (a, b) { return a + b; }, 0);
    var fixedW = pad + gainW + 6;                                  // per panel: left pad, gain column
    var axisAvail = W - labelW - (nP - 1) * gapX - nP * fixedW;    // wide stage: px for all three axes
    var panelWs = ds.map(function (name, d) { return narrow ? W : fixedW + axisAvail * spans[d] / spanSum; });

    // Panel geometry and the placement of the two reference labels, worked out before drawing so that
    // rows line up across panels on desktop. DiGress + RePaint goes on the top label row, right of its
    // line if it fits; the flow from Gaussian noise goes left of its line, on the same row unless it would
    // touch the DiGress label or cross a line (or the panel title / gain header on the phone), else on the
    // row below. Every label stays inside its panel.
    var oxAt = 0;
    var panels = ds.map(function (name, d) {
      var panelW = panelWs[d], ox = narrow ? 0 : labelW + oxAt;
      if (!narrow) oxAt += panelW + gapX;
      var ax0 = ox + (narrow ? labelW : 0) + pad, ax1 = ox + panelW - gainW - 6;
      var x = P.scale(doms[d], [ax0, ax1]);
      // label rows sit above the rows, so on a wide stage a label may use the prior-name column or half the gap
      var lo = narrow ? ox + P.textWidth(name, T, true) + 10 : d === 0 ? 0 : ox - gapX / 2 + 2;
      var hi = ox + panelW - (narrow ? P.textWidth('gain', SM) + 10 : 0);
      // A label goes on its preferred side of its line, else on the other side; if neither side fits,
      // it is moved along until it fits inside the panel (ok = false then).
      function place(v, str, pref) {
        var px = x(v), tw = P.textWidth(str, SM);
        function at(a) { var l = a === 'start' ? px + 4 : px - 4 - tw; return { a: a, l: l, fits: l >= lo && l + tw <= hi }; }
        var c = at(pref), o = at(pref === 'start' ? 'end' : 'start'), pick = c.fits ? c : o.fits ? o : null, ok = !!pick;
        if (!pick) pick = { a: 'start', l: P.clamp(c.l, lo, Math.max(lo, hi - tw)) };
        return { v: v, str: str, px: px, anchor: 'start', l: pick.l, r: pick.l + tw, side: pick.a, ok: ok };
      }
      var A = place(dig[d], N_DIGRESS, 'start'), B = place(noi[d], N_NOISE_LONG, 'end');
      if (!B.ok) B = place(noi[d], N_NOISE_SHORT, 'end');
      A.row = 0;
      B.row = (B.r + 6 > A.l && B.l < A.r + 6) || (B.l < A.px + 3 && B.r > A.px - 3) || (A.l < B.px + 3 && A.r > B.px - 3) ? 1 : 0;
      return { name: name, d: d, ox: ox, panelW: panelW, x: x, refs: [A, B] };
    });
    var nRef = 1 + Math.max.apply(null, panels.map(function (pn) { return pn.refs[1].row; }));
    function geom(pn) {   // per-panel vertical layout (phone: each panel its own; desktop: shared)
      var rows0 = titleY + 12;   // the reference lines carry no labels: the legend names them
      return { rows0: rows0, axisY: rows0 + nR * rowH + 4, h: rows0 + nR * rowH + 4 + 22 };
    }
    var H = 0;
    panels.forEach(function (pn) { pn.oy = narrow ? H : 0; pn.g = geom(pn); H = narrow ? H + pn.g.h + gapY : pn.g.h; });
    H = narrow ? H - gapY + 20 : H + 20;

    var label = 'Dumbbell charts of AUC on the masked pairs for link prediction on ' + ds.join(', ') + ': for each of ' + nR +
      ' priors, PIFM is higher than the prior in ' + nUp + ' of ' + gains.length + ' cases, with gains from ' +
      gain(gMin) + ' to ' + gain(gMax) + ' points. A gray dashed line marks DiGress + RePaint, and a gray dotted line marks the flow from Gaussian noise.';
    var svg = P.newSvg(fig.stage, W, H, label);
    var gBands = P.svg('g', null, svg), items = [];

    panels.forEach(function (pn) {
      var d = pn.d, name = pn.name, ox = pn.ox, oy = pn.oy, x = pn.x, rows0 = pn.g.rows0, axisY = pn.g.axisY, panelW = pn.panelW;
      var gp = P.svg('g', null, svg);

      // panel title and the "gain" column header
      P.text(gp, name, narrow ? ox : x.range[0] - pad, oy + titleY, { bold: true });
      P.text(gp, 'gain', ox + panelW, oy + titleY, { anchor: 'end', small: true });

      P.axis(gp, { scale: x, orient: 'bottom', at: oy + axisY, ticks: tickList(x), format: function (v) { return String(v); } });

      // reference lines, each running up to its own label
      pn.refs.forEach(function (ref, q) {   // dashed: DiGress + RePaint; dotted: flow from Gaussian noise
        P.svg('line', { x1: ref.px, x2: ref.px, y1: oy + rows0 - 2, y2: oy + axisY, 'class': q === 0 ? 'results-ref' : 'results-ref results-ref-dot' }, gp);
      });

      pr.forEach(function (p, k) {
        var cy = oy + rows0 + k * rowH + rowH / 2, a = p.prior_auc[d], b = p.pifm_mse_auc[d];
        var band = P.svg('rect', { x: narrow ? ox : ox - (d === 0 ? labelW : gapX / 2), y: cy - rowH / 2,
          width: narrow ? panelW : panelW + (d === 0 ? labelW : gapX / 2) + (d === nP - 1 ? 0 : gapX / 2), height: rowH, 'class': 'results-band' }, gBands);
        items.push({ band: band, d: d, k: k });
        if (narrow || d === 0) P.text(gp, p.name, narrow ? ox : 0, cy + T * 0.35);
        P.svg('line', { x1: x(Math.min(a, b)), x2: x(Math.max(a, b)), y1: cy, y2: cy, 'class': 'results-link' }, gp);
        hollow(gp, x(a), cy, r);
        filled(gp, x(b), cy, r + 1.5, 'pf-flow');
        P.text(gp, gain(diff(a, b)), ox + panelW, cy + T * 0.35, { anchor: 'end', cls: 'results-num' });
      });
    });
    P.text(svg, 'AUC on the masked pairs (%)', narrow ? (labelW + W) / 2 : (labelW + W) / 2, H - 4, { anchor: 'middle', small: true });

    var out = P.el('p', { 'class': 'fig-readout', 'aria-live': 'polite' }, null, fig.stage);
    // items are ordered panel-major (d, then k); arrows: up/down rows (crossing panels), left/right panels
    wire(fig, svg, items, out,
      'PIFM beats its prior in ' + nUp + ' of ' + gains.length + ' cases, by ' + gain(gMin) + ' to ' + gain(gMax) + ' AUC points.',
      function (i, o) {
        var it = items[i], p = pr[it.k], a = p.prior_auc[it.d], b = p.pifm_mse_auc[it.d];
        // the phone drops the gain (drawn in the row) and shortens the DiGress name, to keep two lines
        strongLine(o, [ds[it.d] + ', ' + p.name + ': prior ', { b: f2(a) }, ' → PIFM ', { b: f2(b) }, narrow ? '. ' : ' (' + gain(diff(a, b)) + '). ',
          narrow ? 'DiGress ' : 'DiGress + RePaint ', { b: f2(dig[it.d]) }, ', ' + (narrow ? N_NOISE_SHORT : N_NOISE_LONG) + ' ', { b: f2(noi[it.d]) }, '.']);
      },
      function (i, key) {
        var it = items[i], n = items.length;
        if (key === 'ArrowDown') return (i + 1) % n;
        if (key === 'ArrowUp') return (i - 1 + n) % n;
        if (key === 'ArrowRight') return ((it.d + 1) % nP) * nR + it.k;
        if (key === 'ArrowLeft') return ((it.d - 1 + nP) % nP) * nR + it.k;
        if (key === 'Home') return 0;
        if (key === 'End') return n - 1;
        return null;
      });
  }

  /* ---------- the table: #tab-results ---------- */
  // Built once from PIFM_DATA.lp into the existing .tbl-scroll box. Same row order, names and number
  // format (two decimals, P.fmt) as the plot. The winner of each prior/PIFM pair is computed in whole
  // hundredths: bold plus a faint tint of its meaning colour (results.css); a tie highlights neither.
  // Each dataset group has three columns: prior, arrow, PIFM. The arrow is a small SVG in the muted text
  // colour (results.css), hidden from screen readers; the arrow cell carries a visually hidden "to", so a
  // pair reads "53.47 to 62.48". The title line is the table's <caption> (its accessible name); the
  // figcaption under the table describes it.
  var N_BASE_GROUP = 'Baselines without a prior', TITLE = 'AUC on the masked pairs (%), higher is better';
  function arrow(cell) {
    var s = P.svg('svg', { 'class': 'results-arrow', viewBox: '0 0 14 8', width: 14, height: 8, 'aria-hidden': 'true', focusable: 'false' }, cell);
    P.svg('path', { d: 'M1 4H12.4M9.4 1L12.4 4L9.4 7' }, s);
    return s;
  }
  function buildTable() {
    var host = document.getElementById('tab-results');
    var box = host && host.querySelector('.tbl-scroll');
    if (!box) return;
    var lp = (window.PIFM_DATA || {}).lp, errs = selfTest(window.PIFM_DATA || {});
    var bases = lp && Array.isArray(lp.baselines) ? lp.baselines : [];
    if (!errs.length && !bases.every(function (b) { return b.name && Array.isArray(b.auc) && b.auc.length === lp.datasets.length; })) errs.push('lp.baselines rows lack auc');
    P.clear(box);
    if (errs.length) {
      errs.forEach(function (e) { console.error('tab-results data check: ' + e); });
      P.el('p', { 'class': 'fig-error' }, 'The data for this table is missing or incomplete: ' + errs[0] + '.', box);
      return;
    }
    var ds = lp.datasets, el = P.el;
    var cap = host.querySelector('figcaption');
    if (cap && !cap.id) cap.id = 'tab-results-caption';

    var t = el('table', { 'class': 'results-tbl' }, null, box);
    if (cap) t.setAttribute('aria-describedby', cap.id);
    // the title line: a real caption, at the top; the span stays in view when the box scrolls sideways
    el('span', null, TITLE, el('caption', { 'class': 'results-tbl-title' }, null, t));
    el('col', null, null, el('colgroup', null, null, t));
    ds.forEach(function () { el('colgroup', { span: '3' }, null, t); });

    var thead = el('thead', null, null, t), h1 = el('tr', null, null, thead), h2 = el('tr', null, null, thead);
    el('th', { scope: 'col', rowspan: '2', 'class': 'results-tbl-corner' }, 'Prior', h1);
    ds.forEach(function (name, d) {
      el('th', { scope: 'colgroup', colspan: '3', 'class': 'results-tbl-ds' + (d ? ' results-tbl-gap' : '') }, name, h1);
      var a = el('th', { scope: 'col', 'class': 'results-tbl-sub results-a' + (d ? ' results-tbl-gap' : '') }, null, h2);
      el('span', { 'class': 'results-key results-key-prior', 'aria-hidden': 'true' }, null, a);
      a.appendChild(document.createTextNode('prior'));
      arrow(el('td', { 'class': 'results-arr', 'aria-hidden': 'true' }, null, h2));
      var b = el('th', { scope: 'col', 'class': 'results-tbl-sub results-b' }, null, h2);
      el('span', { 'class': 'results-key results-key-flow', 'aria-hidden': 'true' }, null, b);
      b.appendChild(document.createTextNode('PIFM'));
    });

    var nWin = 0, nPairs = 0;
    var tb = el('tbody', null, null, t);
    lp.priors.forEach(function (p) {
      var tr = el('tr', null, null, tb);
      el('th', { scope: 'row' }, p.name, tr);
      ds.forEach(function (name, d) {
        var a = Math.round(p.prior_auc[d] * 100), b = Math.round(p.pifm_mse_auc[d] * 100);
        nPairs++; if (b > a) nWin++;
        el('td', { 'class': 'results-a' + (d ? ' results-tbl-gap' : '') + (a > b ? ' results-win results-win-prior' : '') }, f2(p.prior_auc[d]), tr);
        var ar = el('td', { 'class': 'results-arr' }, null, tr);
        arrow(ar);
        el('span', { 'class': 'results-sr' }, ' to ', ar);
        el('td', { 'class': 'results-b' + (b > a ? ' results-win results-win-flow' : '') }, f2(p.pifm_mse_auc[d]), tr);
      });
    });

    var tb2 = el('tbody', { 'class': 'results-tbl-base' }, null, t);
    var gh = el('th', { scope: 'rowgroup', colspan: String(1 + 3 * ds.length), 'class': 'results-tbl-group' }, null, el('tr', null, null, tb2));
    el('span', null, N_BASE_GROUP, gh);   // the span stays in view when the box is scrolled sideways
    bases.forEach(function (bl) {
      var tr = el('tr', null, null, tb2);
      el('span', { 'class': 'results-tbl-name' }, bl.name, el('th', { scope: 'row' }, null, tr));
      ds.forEach(function (name, d) {   // one value per dataset: it spans the pair and its arrow, centred
        el('td', { colspan: '3', 'class': 'results-tbl-span' + (d ? ' results-tbl-gap' : '') }, f2(bl.auc[d]), tr);
      });
    });
    host.setAttribute('data-pifm-wins', nWin + '/' + nPairs);

    // When the table is wider than its box, the box scrolls sideways: give it a tab stop and a name then.
    function fit() {
      var over = box.scrollWidth > box.clientWidth + 1;
      box.classList.toggle('results-tbl-over', over);
      if (over) {
        box.setAttribute('tabindex', '0');
        box.setAttribute('role', 'region');
        box.setAttribute('aria-label', 'AUC table, scrolls sideways');
      } else {
        ['tabindex', 'role', 'aria-label'].forEach(function (k) { box.removeAttribute(k); });
      }
    }
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(box);
    else window.addEventListener('resize', fit);
  }
  function startTable() {
    try { buildTable(); } catch (e) {
      console.error(e);
      var box = document.querySelector('#tab-results .tbl-scroll');
      if (box) { P.clear(box); P.el('p', { 'class': 'fig-error' }, 'This table could not be built.', box); }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startTable);
  else startTable();
})();
