const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function source(name, isAsync = true) {
  const start = html.indexOf((isAsync ? 'async ' : '') + 'function ' + name + '(');
  assert.notEqual(start, -1, name);
  return html.slice(start, html.indexOf('\n}', start) + 2);
}
const elem = () => ({
  style: {}, dataset: {}, children: [], classList: { add() {}, remove() {} },
  appendChild(child) { this.children.push(child); },
});
const pompe = (kmSurTrajet, distRoute = 0) => ({ kmSurTrajet, distRoute });

async function calcul({ distKm, niveau, capacite = 30, conso = 10, stations }) {
  const note = elem();
  const fenetres = [];
  let arrets = [];
  const ctx = vm.createContext({
    document: { getElementById: () => note, createElement: elem },
    getReservoirInfo: () => ({ capacite, niveau }),
    applyStationTabVisibility() {},
    versionPleinSurTrajet: 0, lastStationsMinTrajet: [],
    renderArrets(_, plan) { arrets = plan; },
    lastStationSurTrajet: { polyline: '', type: 'gplc', distKm, conso },
    async fetchStationSurTrajet(_, __, fenetre, admissible) {
      fenetres.push(fenetre);
      return stations.find(s => (!fenetre || (s.kmSurTrajet >= fenetre[0] && s.kmSurTrajet <= fenetre[1]))
        && (!admissible || admissible(s))) || null;
    },
  });
  const code = [
    source('kmJusquaStation', false), source('planArretsSurTrajet'), source('rechercherStationSurTrajet'),
    'rechercherStationSurTrajet()',
  ].join('\n');
  await vm.runInContext(code, ctx);
  return { text: note.children.map(n => n.textContent).filter(Boolean).join(' '), arrets, fenetres };
}

test('Saint-Véran–Gap : une station après l’autonomie ne déclenche pas la recherche globale', async () => {
  const r = await calcul({ distKm: 90, niveau: 20, stations: [pompe(87)] });
  assert.match(r.text, /Arrêt nécessaire/);
  assert.doesNotMatch(r.text, /Pas d'arrêt indispensable/);
  assert.equal(r.arrets.length, 0);
  assert.ok(r.fenetres.every(Boolean));
});

test('Paris–Strasbourg : une station au km 24 est exclue avec 15 km d’autonomie', async () => {
  const r = await calcul({ distKm: 490, niveau: 5, stations: [pompe(24)] });
  assert.equal(r.fenetres[0][1], 15);
  assert.match(r.text, /Arrêt nécessaire/);
  assert.equal(r.arrets.length, 0);
});

test('un arrêt urgent accessible est conservé même si une autre pompe est hors autonomie', async () => {
  const r = await calcul({ distKm: 180, niveau: 5, stations: [pompe(14, 2), pompe(8, 1)] });
  assert.equal(r.arrets.length, 1);
  assert.equal(r.arrets[0].station.kmSurTrajet, 8);
  assert.ok(r.arrets[0].pctArrivee > 0);
  assert.doesNotMatch(r.text, /Plan incomplet/);
});

test('le premier arrêt reste visible si la suite du trajet ne peut pas être couverte', async () => {
  const r = await calcul({ distKm: 500, niveau: 50, stations: [pompe(105)] });
  assert.equal(r.arrets.length, 1);
  assert.match(r.text, /Plan incomplet/);
});

test('un trajet assez court reste faisable sans arrêt, même sans station trouvée', async () => {
  const r = await calcul({ distKm: 50, niveau: 50, stations: [] });
  assert.match(r.text, /Pas d'arrêt indispensable/);
  assert.doesNotMatch(r.text, /Arrêt nécessaire/);
});

test('le moteur de recherche conserve le vrai kilomètre au-delà de la fenêtre', async () => {
  const points = Array.from({ length: 31 }, (_, i) => [48 + i * 0.01, 2]);
  const ctx = vm.createContext({
    RAYON_TRAJET_KM: 6, CARB_FIELD: { gplc: 'gplc_prix' }, lastStationsMinTrajet: [],
    decodePolyline: () => points, releveTropVieux: () => false,
    fetchAllODSRecords: async () => [
      { fields: { gplc_prix: 1 }, geometry: { coordinates: [2, 48.16] } },
      { fields: { gplc_prix: 2 }, geometry: { coordinates: [2, 48.08] } },
    ],
  });
  const r = await vm.runInContext(source('fetchStationSurTrajet')
    + '\nfetchStationSurTrajet("mock", "gplc", [0, 15], s => s.kmSurTrajet + s.distRoute < 15)', ctx);
  assert.equal(r.prix, 2);
  assert.ok(r.kmSurTrajet < 15);
});

test('une réponse lente ne remplace pas le résultat du tracé sélectionné', async () => {
  const note = elem();
  let resolveAncienne;
  const ancienne = new Promise(resolve => { resolveAncienne = resolve; });
  const ctx = vm.createContext({
    document: { getElementById: () => note, createElement: elem },
    getReservoirInfo: () => ({ capacite: 30, niveau: 20 }),
    applyStationTabVisibility() {}, renderArrets() {},
    versionPleinSurTrajet: 0, lastStationsMinTrajet: [],
    lastStationSurTrajet: { polyline: 'rapide', type: 'gplc', distKm: 90, conso: 10 },
    fetchStationSurTrajet: async trace => trace === 'rapide' ? ancienne : null,
  });
  const code = [
    source('kmJusquaStation', false), source('planArretsSurTrajet'), source('rechercherStationSurTrajet'),
    html.slice(html.indexOf('const rechercherStationSurTrajetBasePrixEgaux'), html.indexOf('// --- fin TEST UX ---')),
  ].join('\n');
  vm.runInContext(code, ctx);
  const premier = ctx.rechercherStationSurTrajet();
  ctx.lastStationSurTrajet = { polyline: 'sans', type: 'gplc', distKm: 40, conso: 10 };
  await ctx.rechercherStationSurTrajet();
  assert.match(note.children.map(n => n.textContent).join(' '), /Pas d'arrêt indispensable/);
  const avant = note.children.length;
  resolveAncienne(null);
  await premier;
  assert.equal(note.children.length, avant);
  assert.doesNotMatch(note.children.map(n => n.textContent).join(' '), /Arrêt nécessaire/);
});
