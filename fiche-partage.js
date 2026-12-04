// La fiche suit l’option calculée. Les champs du formulaire peuvent déjà avoir été modifiés.
const preparerFichePartage = (() => {
  const bouton = document.getElementById('partagerFiche');
  const etat = document.getElementById('etatPartage');
  const choix = document.createElement('div');
  choix.className = 'partage-choix';
  choix.id = 'choixPartage';
  choix.hidden = true;
  choix.setAttribute('role', 'group');
  choix.setAttribute('aria-label', 'Partager la fiche de résultats');
  choix.innerHTML = '<button type="button" id="copierFiche">Copier l’image</button>' +
    '<button type="button" id="telechargerFiche">Télécharger l’image</button>';
  etat.before(choix);
  const ordinateur = window.matchMedia('(hover: hover) and (pointer: fine)');
  const largeur = 432, marge = 24, utile = largeur - 2 * marge;
  const marine = '#02236e', gris = '#435a79', bleu = '#1968bc';
  const titre = '800 44px FicheBarlow, Arial, sans-serif';
  let ressources, optionActive, fichier;

  function chargerRessources() {
    if (!ressources) {
      const logo = new Image();
      const charge = new Promise((resolve, reject) => {
        logo.onload = () => resolve(logo);
        logo.onerror = reject;
      });
      logo.src = './futeroute-logo-bandeau.svg';
      ressources = Promise.all([charge, document.fonts.load(titre)]).catch(erreur => {
        ressources = null;
        throw erreur;
      });
    }
    return ressources;
  }

  function adresseSurFiche(adresse) {
    // La BAN fournit « numéro voie code postal ville », Photon sépare les lieux par des virgules.
    const lieux = adresse.trim()
      .replace(/\b\d{5}\b/g, ',')
      .replace(/^\d+(?:\s*[-–/]\s*\d+)?(?:\s*(?:bis|ter|quater|[a-z]))?(?=[\s,]|$)[\s,]*/i, '')
      .split(',').map(partie => partie.trim()).filter(Boolean);
    const [voie = '', ville] = lieux;
    const nom = voie.charAt(0).toLocaleUpperCase('fr') + voie.slice(1);
    return ville && voie.localeCompare(ville, 'fr', { sensitivity: 'base' }) !== 0
      ? nom + ', ' + ville : nom;
  }

  function creerImage(o, logo) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = titre;
    const mesure = texte => ctx.measureText(texte).width;
    const depart = adresseSurFiche(o.depart), arrivee = adresseSurFiche(o.arrivee);
    const titreCourt = mesure(depart) + 60 + mesure(arrivee) <= utile;
    // Une ligne par lieu au minimum pour les adresses qui ne tiennent pas côte à côte.
    function lignes(lieu) {
      const resultat = [];
      let ligne = '';
      for (const mot of lieu.split(/\s+/)) {
        const suite = ligne ? ligne + ' ' + mot : mot;
        if (ligne && mesure(suite) > utile) {
          resultat.push(ligne);
          ligne = mot;
        } else {
          ligne = suite;
        }
      }
      if (ligne) resultat.push(ligne);
      return resultat;
    }
    const debut = titreCourt ? [depart] : lignes(depart);
    const fin = titreCourt ? [] : lignes(arrivee);
    const supplement = (debut.length + fin.length - 1) * 45;
    const hauteur = 390 + supplement;
    canvas.width = largeur * 2.5;
    canvas.height = Math.ceil(hauteur * 2.5);
    ctx.scale(2.5, 2.5);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, largeur, hauteur);
    ctx.drawImage(logo, 245, 18, 164, 164 * logo.naturalHeight / logo.naturalWidth);

    function texte(valeur, x, y, police, couleur, max = utile) {
      ctx.font = police;
      ctx.fillStyle = couleur;
      ctx.fillText(valeur, x, y, max);
    }
    function fleche(x, y) {
      ctx.strokeStyle = '#fcb00d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + 29, y);
      ctx.moveTo(x + 22, y - 6); ctx.lineTo(x + 29, y); ctx.lineTo(x + 22, y + 6);
      ctx.stroke();
    }

    let y = 100;
    for (const ligne of debut) {
      texte(ligne, marge, y, titre, marine);
      y += 45;
    }
    if (titreCourt) {
      const x = marge + mesure(depart) + 12;
      fleche(x, 84);
      texte(arrivee, x + 44, 100, titre, marine);
    } else {
      for (const [i, ligne] of fin.entries()) {
        if (i === 0) fleche(marge, y - 15);
        const retrait = i === 0 ? 42 : 0;
        texte(ligne, marge + retrait, y, titre, marine, utile - retrait);
        y += 45;
      }
    }

    ctx.translate(0, supplement);
    const peagesConnus = Number.isFinite(o.coutPeage) && !o.peageIncomplet;
    const type = !peagesConnus ? 'Aller simple' : o.coutPeage > 0 ? 'Aller simple avec péages' : 'Aller simple sans péages';
    texte(type, marge, 126, '17px Arial', gris);
    ctx.fillStyle = '#eef5fc';
    ctx.fillRect(0, 148, largeur, 133);
    texte('Coût du trajet', marge, 173, '600 15px Arial', gris);
    const total = o.coutA + o.coutPeage;
    texte(peagesConnus ? fmtEur(total) : 'Total indisponible', 22, 238,
      peagesConnus ? '800 66px FicheBarlow' : '800 47px FicheBarlow', bleu);
    const energie = o.unit === 'kWh' ? 'd’électricité' : 'de carburant';
    const detailPeages = peagesConnus ? ' + ' + fmtEur(o.coutPeage) + ' de péages' : ' · péages non chiffrés';
    texte(fmtEur(o.coutA) + ' ' + energie + detailPeages, marge, 263, '16px Arial', marine);
    const minutes = Math.round(o.dureeSec / 60);
    const duree = minutes >= 60 ? Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min' : minutes + ' min';
    const stats = [
      [24, 112, fmtKm(o.distA), 'Distance'],
      [145, 161, duree, 'Durée'],
      [317, 91, fmtL(o.litresA, o.unit), 'Consommés'],
    ];
    for (const [x, place, valeur, libelle] of stats) {
      texte(valeur, x, 316, 'bold 23px Arial', marine, place);
      texte(libelle, x, 338, '14px Arial', gris, place);
    }
    ctx.fillStyle = '#cfdae7';
    ctx.fillRect(marge, 354, utile, 1);
    const prixAR = peagesConnus ? fmtEur(total * 2) : 'total indisponible';
    texte('Aller-retour · ' + prixAR + ' · ' + fmtL(o.litresA * 2, o.unit), marge, 377, '13px Arial', gris, 310);
    ctx.textAlign = 'right';
    texte('futeroute.fr', largeur - marge, 377, '800 13px FicheBarlow', gris);
    return new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('PNG indisponible'));
    }, 'image/png'));
  }

  async function preparer(option) {
    fermerChoix();
    optionActive = option;
    fichier = null;
    bouton.disabled = true;
    etat.textContent = '';
    try {
      const [logo] = await chargerRessources();
      const blob = await creerImage(option, logo);
      if (option !== optionActive) return;
      fichier = new File([blob], 'FuteRoute-trajet.png', { type: 'image/png' });
    } catch {
      if (option === optionActive) etat.textContent = 'Image indisponible. Appuyez pour réessayer.';
    } finally {
      if (option === optionActive) bouton.disabled = false;
    }
  }

  function telecharger(image) {
    const url = URL.createObjectURL(image);
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = image.name;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    etat.textContent = 'Téléchargement de la fiche lancé.';
  }

  function fermerChoix() {
    choix.hidden = true;
    if (ordinateur.matches) {
      bouton.setAttribute('aria-controls', choix.id);
      bouton.setAttribute('aria-expanded', 'false');
    } else {
      bouton.removeAttribute('aria-controls');
      bouton.removeAttribute('aria-expanded');
    }
  }

  function terminerChoix() {
    fermerChoix();
    bouton.focus({ preventScroll: true });
  }

  fermerChoix();
  ordinateur.addEventListener('change', fermerChoix);
  choix.querySelector('#copierFiche').addEventListener('click', async () => {
    const image = fichier;
    if (!image) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
      if (fichier !== image) return;
      terminerChoix();
      etat.textContent = 'Image copiée dans le presse-papiers.';
    } catch {
      if (fichier === image) etat.textContent = 'Copie impossible dans ce navigateur. Vous pouvez télécharger l’image.';
    }
  });
  choix.querySelector('#telechargerFiche').addEventListener('click', () => {
    if (fichier) telecharger(fichier);
    terminerChoix();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !choix.hidden) terminerChoix();
  });
  document.addEventListener('click', e => {
    if (!choix.hidden && !choix.contains(e.target) && !bouton.contains(e.target)) fermerChoix();
  });

  // Sur iPhone, le partage doit démarrer directement au clic, avec le PNG déjà disponible.
  bouton.addEventListener('click', async () => {
    if (!fichier) { if (optionActive) await preparer(optionActive); return; }
    const image = fichier;
    const donnees = { files: [image] };
    etat.textContent = '';
    if (ordinateur.matches) {
      choix.hidden = !choix.hidden;
      bouton.setAttribute('aria-expanded', String(!choix.hidden));
      if (!choix.hidden) choix.querySelector('button').focus({ preventScroll: true });
      return;
    }
    try {
      if (navigator.share && navigator.canShare?.(donnees)) {
        await navigator.share(donnees);
        return;
      }
    } catch (erreur) {
      if (erreur.name === 'AbortError' || erreur.name === 'InvalidStateError') return;
    }
    telecharger(image);
  });
  return preparer;
})();
