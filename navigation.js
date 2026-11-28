(() => {
  const menu = document.querySelector('.menu-site');
  if (!menu) return;
  const bouton = menu.querySelector('summary');
  const liens = [...menu.querySelectorAll('a')];
  const chemin = location.pathname.replace(/index\.html$/, '');
  function section() {
    if (chemin === '/') return location.hash === '#station' ? '/#station' : '/#cout';
    if (chemin === '/trajets/') return location.hash === '#carte' ? '/trajets/#carte' : '/trajets/';
    if (chemin === '/trajets/comparatif-sans-peages.html') return chemin;
    return chemin.startsWith('/trajets/') ? '/trajets/' : chemin;
  }
  const sections = liens.map(a => a.getAttribute('href'));
  for (const a of liens) {
    const url = new URL(a.href);
    if (url.pathname === chemin) a.href = url.hash || (chemin === '/trajets/' ? '#liste' : url.pathname);
  }
  function actualiser() {
    liens.forEach((a, i) => {
      if (sections[i] === section()) a.setAttribute('aria-current', chemin === '/trajets/' || !chemin.startsWith('/trajets/') || sections[i] === chemin ? 'page' : 'location');
      else a.removeAttribute('aria-current');
    });
  }
  menu.addEventListener('toggle', actualiser);
  window.addEventListener('hashchange', actualiser);
  document.addEventListener('click', e => {
    if (menu.open && (!menu.contains(e.target) || e.target.closest('a'))) menu.open = false;
  });
  document.addEventListener('focusin', e => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.open) { menu.open = false; bouton.focus(); }
  });
  window.addEventListener('pageshow', () => { menu.open = false; actualiser(); });
  actualiser();
})();
