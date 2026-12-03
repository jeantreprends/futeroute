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
  function actualiser() {
    // Les liens de l’aperçu sont relatifs à la branche affichée par RawGitHack.
    const courante = new URL(location.href);
    const fragment = courante.hash || (courante.pathname.endsWith('/index.html') ? '#cout' : '');
    for (const lien of liens) {
      const cible = new URL(lien.href);
      const actif = cible.origin === courante.origin && cible.pathname === courante.pathname && cible.hash === fragment;
      if (actif) lien.setAttribute('aria-current', 'page');
      else lien.removeAttribute('aria-current');
    }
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
