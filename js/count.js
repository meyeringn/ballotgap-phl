// count.html: language toggle and table bars. No data loading; every number on
// the page is static and comes from reports/<YYYY-MM>/ (scripts/access-count.mjs).
(() => {
  'use strict';
  const btn = document.getElementById('langBtn');
  let lang = /(?:^#|&)lang=es(?:&|$)/.test(location.hash) ? 'es' : 'en';

  function translate() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-en][data-es]').forEach(el => { el.textContent = el.dataset[lang]; });
    btn.textContent = lang === 'en' ? 'Español' : 'English';
    btn.setAttribute('aria-label', lang === 'en' ? 'Español: switch to Spanish' : 'English: cambiar a inglés');
    btn.setAttribute('lang', lang === 'en' ? 'es' : 'en');
  }

  btn.addEventListener('click', () => {
    lang = lang === 'en' ? 'es' : 'en';
    translate();
    history.replaceState(null, '', lang === 'es' ? '#lang=es' : location.pathname);
  });

  // Bar widths are set here, not in style="" attributes, so the CSP can forbid inline styles.
  // The largest district share fills the bar; the number beside it carries the meaning.
  const bars = [...document.querySelectorAll('.bar[data-pct]')];
  const max = Math.max(...bars.map(b => Number(b.dataset.pct)), 1);
  bars.forEach(b => { b.style.width = (4 * Number(b.dataset.pct) / max) + 'rem'; });

  if (lang !== 'en') translate();
})();
