/* The theme switch: Auto / Light / Dark.

   Contract: the theme is ONLY the data-theme attribute on <html>:
     "light" or "dark" forces that theme; no attribute means Auto (follow prefers-color-scheme).
   assets/style.css implements all three states with tokens, so nothing else changes.

   Loaded by a plain <script src> as the first thing in <body> (not in <head>: tools/make_preview.py
   keeps only the stylesheets of the head, but inlines every <script src> of the body). At that point
   the stylesheets have loaded and nothing of the body has painted, so a saved choice is applied
   before first paint. The control itself is built once the DOM is ready, into #theme-switch.

   The choice is remembered in localStorage under "pifm-theme" ("light" or "dark"; removed for Auto).
   Storage can throw (sandboxed preview, blocked site data), so every access is wrapped; the switch
   then still works for the visit. If no choice is saved, an attribute already on <html> is kept. */
(function () {
  'use strict';
  var KEY = 'pifm-theme';
  var root = document.documentElement;
  var OPTIONS = [
    { value: 'auto', label: 'Auto', title: 'Follow the system setting' },
    { value: 'light', label: 'Light', title: 'Light theme' },
    { value: 'dark', label: 'Dark', title: 'Dark theme' }
  ];

  function load() {
    try { var v = window.localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; }
    catch (e) { return null; }
  }
  function save(v) {
    try { if (v === 'auto') window.localStorage.removeItem(KEY); else window.localStorage.setItem(KEY, v); }
    catch (e) { /* storage blocked: the choice lasts for this visit only */ }
  }
  function current() {
    var t = root.getAttribute('data-theme');
    return t === 'light' || t === 'dark' ? t : 'auto';
  }
  function apply(v) {
    if (v === 'light' || v === 'dark') root.setAttribute('data-theme', v);
    else root.removeAttribute('data-theme');
  }

  var saved = load();
  if (saved) apply(saved);

  // A radio group of joined buttons (the kit's .seg look), with a roving tabindex:
  // the arrow keys move the choice and choose, Home and End jump to the ends.
  function build() {
    var host = document.getElementById('theme-switch');
    if (!host || host.firstChild) return;
    var group = document.createElement('div');
    group.className = 'seg';
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', 'Color theme');
    var buttons = OPTIONS.map(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.title = o.title;
      b.textContent = o.label;
      b.__v = o.value;
      b.addEventListener('click', function () { choose(o.value); b.focus(); });
      group.appendChild(b);
      return b;
    });
    group.addEventListener('keydown', function (ev) {
      var i = buttons.indexOf(document.activeElement); if (i < 0) return;
      var n = buttons.length, k = ev.key, j = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') j = (i + 1) % n;
      else if (k === 'ArrowLeft' || k === 'ArrowUp') j = (i - 1 + n) % n;
      else if (k === 'Home') j = 0; else if (k === 'End') j = n - 1;
      if (j == null) return;
      ev.preventDefault(); choose(buttons[j].__v); buttons[j].focus();
    });
    function sync() {
      var v = current();
      buttons.forEach(function (b) {
        var on = b.__v === v;
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
    }
    function choose(v) { apply(v); save(v); sync(); }
    host.appendChild(group);
    sync();
    // keep the buttons right if something else sets the attribute (another tab does not reach here)
    if ('MutationObserver' in window) new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
