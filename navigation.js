(() => {
  const repli = document.querySelector('details.menu-site');
  if (!repli) return;

  // Le HTML conserve un menu natif quand JavaScript est désactivé.
  const resume = repli.querySelector('summary');
  const panneau = repli.querySelector('nav');
  const menu = document.createElement('div');
  menu.className = repli.className;
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.setAttribute('aria-label', resume.getAttribute('aria-label'));
  bouton.append(...resume.childNodes);
  panneau.id = 'navigation-principale';
  bouton.setAttribute('aria-controls', panneau.id);
  function afficher(ouvert) {
    panneau.hidden = !ouvert;
    bouton.setAttribute('aria-expanded', String(ouvert));
  }
  afficher(false);
  menu.append(bouton, panneau);
  repli.replaceWith(menu);

  const liens = [...panneau.querySelectorAll('a')];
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
  bouton.addEventListener('click', () => {
    actualiser();
    afficher(panneau.hidden);
  });
  function fermerSiExterieur(e) {
    if (!panneau.hidden && !menu.contains(e.target)) afficher(false);
  }
  document.addEventListener('pointerdown', fermerSiExterieur, true);
  document.addEventListener('click', fermerSiExterieur, true);
  document.addEventListener('focusin', fermerSiExterieur);
  panneau.addEventListener('click', e => {
    if (e.target.closest('a')) afficher(false);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panneau.hidden) {
      afficher(false);
      bouton.focus();
    }
  });
  window.addEventListener('hashchange', () => { afficher(false); actualiser(); });
  window.addEventListener('pageshow', () => { afficher(false); actualiser(); });
  actualiser();
})();
