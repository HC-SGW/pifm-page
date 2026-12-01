/* The contents menu (nav.toc in index.html; tools/fill_essay.py writes its links from the headings).

   Two layouts, chosen by CSS alone (assets/style.css, "contents menu and theme switch"):
   - wide: a sticky list at the left of the reading column; the <details> is kept open and its
     <summary> is hidden;
   - narrow: a closed <details> list at the top of the article.
   CSS tells this script which layout is showing through the custom property --toc-wide on .toc
   ("1" when wide), so the breakpoint is written in one place only. The script opens the list when
   the layout becomes wide and closes it when it becomes narrow, and otherwise leaves it as the
   reader set it (mobile browsers fire resize events while scrolling).

   It also marks the section being read with aria-current="location":
   - normally, the last section whose top has passed 30% of the window height;
   - once the page is scrolled to the bottom (where the last sections can never reach that line),
     the first section whose heading lies in the top half of the window, if there is one;
   - after a click on a menu link, that link's section, until the reader scrolls away from the
     place the link jumped to.
   Plain #id links; no smooth scrolling. */
(function () {
  'use strict';
  function init() {
    var nav = document.querySelector('nav.toc');
    if (!nav) return;
    var det = nav.querySelector('details');
    var links = [].slice.call(nav.querySelectorAll('a[href^="#"]'));
    var items = links.map(function (a) {
      return { a: a, sec: document.getElementById(a.getAttribute('href').slice(1)) };
    }).filter(function (it) { return it.sec; });

    function isWide() { return getComputedStyle(nav).getPropertyValue('--toc-wide').trim() === '1'; }
    var wide = null;
    function layout() {
      var w = isWide();
      if (w === wide) return;
      wide = w;
      if (det) det.open = w;
    }

    var currentA = null, queued = false;
    var pinned = null, pinY = null;   // a clicked link, and the scroll position its jump landed on
    function heading(it) { return it.sec.querySelector('h2, h3') || it.sec; }
    function mark() {
      queued = false;
      var cur = null, y = window.pageYOffset;
      if (pinned) {
        if (pinY == null || Math.abs(y - pinY) < 2) cur = pinned;
        else pinned = pinY = null;   // the reader has scrolled: back to the position rules
      }
      if (!cur) {
        var h = window.innerHeight, line = h * 0.3, doc = document.documentElement;
        for (var i = 0; i < items.length; i++) {
          if (items[i].sec.getBoundingClientRect().top <= line) cur = items[i];
        }
        if (items.length && h + y >= doc.scrollHeight - 2) {
          for (var j = 0; j < items.length; j++) {
            var t = heading(items[j]).getBoundingClientRect().top;
            if (t >= -8 && t <= h * 0.5) { cur = items[j]; break; }
          }
        }
      }
      var a = cur ? cur.a : null;
      if (a === currentA) return;
      if (currentA) currentA.removeAttribute('aria-current');
      if (a) a.setAttribute('aria-current', 'location');
      currentA = a;
    }
    function queue() { if (!queued) { queued = true; window.requestAnimationFrame(mark); } }

    // A click on a menu link marks its section, whatever the position rules say, until the reader
    // scrolls: the jump itself fires a scroll event, so the landing position is read a frame later.
    items.forEach(function (it) {
      it.a.addEventListener('click', function () {
        pinned = it; pinY = null;
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () { if (pinned === it) { pinY = window.pageYOffset; queue(); } });
        });
        queue();
      });
    });

    layout();
    mark();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', function () { layout(); queue(); });
    // figures change height as they draw; re-mark once everything has settled
    window.addEventListener('load', queue);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
