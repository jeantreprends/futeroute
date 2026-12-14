// Les fragments sont regroupés par début de nom, indépendamment des accents.
const LieuxTransports = (() => {
  const cache = new Map();
  const pointsResolus = new Map();
  const modes = new Map([
    ['station de metro', 'Métro'], ['metro', 'Métro'], ['gare sncf', 'Gare'],
    ['gare', 'Gare'], ['train', 'Gare'], ['rer', 'RER'],
    ['arret de bus', 'Bus'], ['arret bus', 'Bus'], ['bus', 'Bus'],
    ['station de tramway', 'Tram'], ['station de tram', 'Tram'], ['arret de tram', 'Tram'],
    ['tramway', 'Tram'], ['tram', 'Tram'], ['arret', '*'], ['station', '*'],
  ]);
  const types = new Set(['Gare', 'Métro', 'RER', 'Tram', 'Bus', 'Bateau', 'Téléphérique', 'Funiculaire', 'Arrêt']);
  function normaliser(texte) {
    return texte.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function cle(nom) {
    const texte = normaliser(nom);
    return texte.replace(/^(?:gare(?: sncf)?|station de metro|metro|arret de bus|station de tramway) (?:de |du |des |d )?/, '')
      .replace(/^(?:le |la |les |l )/, '') || texte;
  }
  function analyser(requete) {
    const texte = normaliser(requete);
    for (const [prefixe, mode] of modes) {
      if (texte === prefixe) return { mode, terme: '' };
      if (texte.startsWith(prefixe + ' ')) {
        const terme = texte.slice(prefixe.length + 1).replace(/^(?:de |du |des |d )/, '');
        return { mode, terme: cle(terme) };
      }
    }
    return { mode: '', terme: cle(texte) };
  }
  async function charger(cleNom) {
    const debut = (cleNom + '  ').slice(0, 2);
    const id = (debut.charCodeAt(0) * 31 + debut.charCodeAt(1)) % 64;
    if (!cache.has(id)) {
      if (cache.size >= 8) cache.delete(cache.keys().next().value);
      const lecture = (async () => {
        const r = await fetch('./arrets/' + String(id).padStart(2, '0') + ([14, 37, 39].includes(id) ? '.json' : '.json.gz'));
        if (!r.ok) throw new Error('Catalogue des arrêts indisponible.');
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes[0] !== 31 || bytes[1] !== 139) return JSON.parse(new TextDecoder().decode(bytes));
        const flux = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(flux).json();
      })();
      cache.set(id, lecture);
      lecture.catch(() => { if (cache.get(id) === lecture) cache.delete(id); });
    }
    return cache.get(id);
  }
  function lieu([nom, mode, city, lng, lat, precision]) {
    const label = [nom, mode, city, precision].filter(Boolean).join(' · ');
    return { label, city, lng, lat };
  }
  function estLibelle(texte) {
    return types.has(texte.split(' · ')[1]);
  }
  async function resoudre(label) {
    if (pointsResolus.has(label)) return pointsResolus.get(label);
    const nom = label.split(' · ')[0];
    const lignes = await charger(cle(nom));
    const ligne = lignes.find(r => r[0] === nom && lieu(r).label === label);
    if (!ligne) throw new Error('Arrêt introuvable. Sélectionnez à nouveau le lieu dans la liste.');
    const point = lieu(ligne);
    if (pointsResolus.size >= 100) pointsResolus.delete(pointsResolus.keys().next().value);
    pointsResolus.set(label, point);
    return point;
  }
  function pourNavigation(label) {
    const point = pointsResolus.get(label);
    return point ? point.lat + ',' + point.lng : label;
  }
  async function chercher(requete) {
    const { mode, terme } = analyser(requete);
    if (terme.length < 2) return [];
    const [premier, ...suite] = terme.split(' ');
    const lignes = await charger(terme);
    const candidats = [];
    for (const ligne of lignes) {
      const [nom, type, ville] = ligne;
      if (mode && mode !== '*' && mode !== type && !(type === 'RER' && mode === 'Gare')) continue;
      const nomCle = cle(nom);
      if (!nomCle.startsWith(premier)) continue;
      const commune = normaliser(ville);
      const mots = (nomCle + ' ' + commune).split(' ');
      if (!suite.every(s => mots.some(m => m.startsWith(s)))) continue;
      let rang = 4;
      // « Paris » doit proposer les gares parisiennes avant les arrêts « Paris » d’autres villes.
      const villeGare = commune.replace(/ [0-9]+(?:er|e) arrondissement$/, '');
      if (!mode && type === 'Gare' && villeGare === terme) rang = -1;
      else if (nomCle === terme || nomCle + ' ' + commune === terme) rang = 0;
      else if (nomCle.startsWith(terme + ' ') || nomCle === premier) rang = 1;
      else if (nomCle.startsWith(terme)) rang = 2;
      candidats.push({ ligne, rang });
    }
    candidats.sort((a, b) => a.rang - b.rang ||
      Number(a.ligne[1] === 'Arrêt') - Number(b.ligne[1] === 'Arrêt') ||
      a.ligne[0].length - b.ligne[0].length ||
      a.ligne[2].localeCompare(b.ligne[2], 'fr'));
    return candidats.slice(0, 10).map(c => lieu(c.ligne));
  }
  return { chercher, resoudre, estLibelle, pourNavigation, explicite: valeur => Boolean(analyser(valeur).mode) };
})();
