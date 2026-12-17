// Norma UI pages: Buy buttons and the example tabs.
(function () {
  'use strict';
  var url = (window.NORMA && window.NORMA.checkoutUrl) || '';

  // Buy buttons. With a checkout link every [data-buy] goes there. Without one
  // they scroll to the price block, and the price button says checkout opens soon.
  document.querySelectorAll('[data-buy]').forEach(function (a) {
    if (url) { a.href = url; return; }
    if (a.hasAttribute('data-buy-main')) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn soon';
      b.disabled = true;
      b.textContent = 'Checkout opens soon';
      a.replaceWith(b);
    }
  });

  // Example tabs (WAI-ARIA tabs pattern: arrow keys, Home and End move and select).
  var list = document.querySelector('[role=tablist]');
  if (!list) return;
  var tabs = Array.prototype.slice.call(list.querySelectorAll('[role=tab]'));
  function select(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(t, false); });
    t.addEventListener('keydown', function (e) {
      var n = null;
      if (e.key === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
      else if (e.key === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') n = tabs[0];
      else if (e.key === 'End') n = tabs[tabs.length - 1];
      if (n) { e.preventDefault(); select(n, true); }
    });
  });
})();
