const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const traces = require('./fixtures/a69-ors.json');
const marseille = require('./fixtures/marseille-ors.json');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const lib = read('polyline.js') + '\n' + read('peages-a69.js') + '\n';
const html = read('index.html');
const { routeRefsPeages, calculerPeagesA69 } = vm.runInNewContext(lib + '({routeRefsPeages, calculerPeagesA69})');

const routeOf = ({ geometry, segments, extras }) => ({
  polyline: geometry, refsPeages: routeRefsPeages(segments), statutsPeages: extras?.tollways?.values,
});

test('péages de Toulouse–Castres sur le tracé ORS : Toulouse Est + quatre portiques', () => {
  const tarif = calculerPeagesA69(routeOf(traces.toulouse));
  assert.equal(tarif.cost, 10.2);
  assert.deepEqual(Array.from(tarif.details, d => d.price), [1.7, 8.5]);
});

test('Verfeil–Castres : sait chiffrer l’A69 même si ORS ne nomme pas la voie', () => {
  assert.deepEqual(Array.from(routeRefsPeages(traces.verfeil.segments)), []);
  assert.equal(calculerPeagesA69(routeOf(traces.verfeil)).cost, 8.5);
  assert.equal(calculerPeagesA69(routeOf(traces.verfeil), true).cost, 6.8);
});

test('section Puylaurens–Saint-Palais : seulement les deux portiques franchis', () => {
  assert.equal(calculerPeagesA69(routeOf(traces.partiel)).cost, 3.7);
  assert.equal(calculerPeagesA69(routeOf(traces.partiel), true).cost, 3);
});

test('sens inverse, accès gratuit et détour sans péages', () => {
  assert.equal(calculerPeagesA69(routeOf(traces.retour)).cost, 10.2);
  assert.equal(calculerPeagesA69(routeOf(traces.approcheGratuite)).cost, 0);
  assert.equal(calculerPeagesA69(routeOf(traces.sansPeages)), null);
});

test('un autre péage ou des données ORS manquantes ne donnent pas un sous-total', () => {
  const orig = routeOf(traces.toulouse);
  const [first, ...rest] = orig.statutsPeages;
  const r = calculerPeagesA69({ ...orig, statutsPeages: [[first[0], first[1], 1], ...rest] });
  assert.equal(r.incomplete, true);
  assert.equal(r.cost, null);
  assert.equal(calculerPeagesA69({ ...orig, statutsPeages: null }).incomplete, true);
});

function func(name, async) {
  const i = html.indexOf((async ? 'async ' : '') + 'function ' + name + '(');
  assert.notEqual(i, -1, name);
  return html.slice(i, html.indexOf('\n}', i) + 2);
}

async function calculateur(rapide, zero, {
  villes = ['Toulouse', 'Castres'], carburant = 'e10',
  coords = [[1.433805, 43.604082], [2.245482, 43.609392]], tarif = {cost: 1.7},
  pointsVilles = {},
} = {}) {
  const ancien = new Map([
    ['toll6:43.6041,1.4338>43.6094,2.2455', '{"cost":1.7}'],
    ['toll7:43.6041,1.4338>43.6094,2.2455', '{"cost":1.7}'],
  ]);
  let recupPrix = 0, recentrages = 0;
  let traceChiffree;
  const champs = { apiKey: {value: 'test'}, conso: {value: '6.6'}, carburant: {value: carburant} };
  const ctx = vm.createContext({
    document: {
      getElementById: id => champs[id] ||= {style: {}, dataset: {}, scrollIntoView() {}, replaceChildren() {}},
      querySelector: () => ({classList: {add() {}}}),
    },
    fetch: async (url, opts) => {
      assert.match(url, /heigit/);
      const body = JSON.parse(opts.body);
      assert.deepEqual(body.extra_info, ['tollways']);
      return {ok: true, json: async () => ({routes: [body.options ? zero : rapide]})};
    },
    localStorage: {getItem: k => { recupPrix++; return ancien.get(k) ?? null; }},
    getTolls: async route => { recupPrix++; traceChiffree = route.polyline; return tarif; },
    pointVillePourPeage: async (lieu, coord) => { recentrages++; return pointsVilles[lieu] || {lieu, coord, change: false}; },
    normaliserTexteVille: s => s.toLowerCase(),
    hideError() {}, showError: m => { throw Error(m); }, setLoading() {},
    cleRecents: () => 'visiteur', memoriserLieux() {},
    getPoints: () => villes, prixCarburantUtilise: () => 1.915,
    legAdviceRunId: 0, viderCacheTroncons() {}, geocode: async v => coords[villes.indexOf(v)],
    applySelectedRoute() {}, setStationTab() {}, rechercherStationMoinsChere: async () => {},
    prepareTrainCompare() {}, appendTollVerdict() {},
    STATION_RAYON_KM: 6,
  });
  const result = await vm.runInContext([lib, read('lieux-transports.js'), func('getRoute', true), func('statutsPeageComplets'), func('statutPeageRoute'),
    func('alternativeGratuiteDistincte'), func('calculer', true),
    'calculer().then(() => routeOptionsData)'].join('\n'), ctx);
  return {result, recupPrix, recentrages, traceChiffree};
}

test('le calculateur ignore un tarif déjà mémorisé et propose le vrai trajet gratuit', async () => {
  const {result, recupPrix, recentrages} = await calculateur(traces.toulouse, traces.sansPeages);
  assert.equal(result.rapide.coutPeage, 10.2);
  assert.equal(result.zero.coutPeage, 0);
  assert.equal((result.rapide.coutA + result.rapide.coutPeage - result.zero.coutA).toFixed(2), '9.51');
  assert.equal(recupPrix, 0);
  assert.equal(recentrages, 0);
});

test('le calculateur ne transforme pas le prix inconnu en économie ni en lien vers une estimation partielle', async () => {
  const {result, recupPrix} = await calculateur({...traces.toulouse, extras: {}}, traces.sansPeages);
  assert.equal(result.rapide.coutPeage, null);
  assert.equal(result.rapide.peageIncomplet, true);
  assert.equal(result.rapide.vinciUrl, undefined);
  assert.equal(result.zero, undefined);
  assert.equal(recupPrix, 0);
});


// Tracés ORS du 03/12/2026 (© contributeurs OpenStreetMap), rejoués sans réseau.
for (const [nom, tarif] of [['carenage', 3.3], ['sud', 2.9]]) {
  test(`une alternative gratuite très proche reste proposée : Prado ${nom}`, async () => {
    const {route, coords} = marseille[nom];
    const zero = marseille[nom + '-zero'].route;
    assert.ok(Math.abs(route.summary.distance - zero.summary.distance) < 1000);
    assert.ok(Math.abs(route.summary.duration - zero.summary.duration) < 90);
    const {result, recupPrix, traceChiffree} = await calculateur(route, zero, {coords, tarif: {cost: tarif}});
    assert.equal(recupPrix, 1);
    assert.equal(traceChiffree, route.geometry);
    assert.equal(result.rapide.coutPeage, tarif);
    assert.equal(result.zero.coutPeage, 0);
  });
}

test('la même route payante renvoyée par les deux demandes ne devient pas gratuite', async () => {
  const {route, coords} = marseille.carenage;
  const {result, recupPrix} = await calculateur(route, route, {coords, tarif: {cost: 3.3}});
  assert.equal(recupPrix, 1);
  assert.equal(result.rapide.coutPeage, 3.3);
  assert.equal(result.zero, undefined);
  assert.equal(result.rapide.alternativeSansPeage, null);
});

test('un tarif manquant ou contradictoire ne fait pas passer le rapide à 0 €', async () => {
  const {route, coords} = marseille.carenage;
  for (const tarif of [null, {cost: 0}]) {
    const {result} = await calculateur(route, marseille['carenage-zero'].route, {coords, tarif});
    assert.equal(result.rapide.coutPeage, null);
    assert.equal(result.rapide.peageIncomplet, true);
    assert.equal(result.zero.coutPeage, 0);
  }
});

test('ne facture pas un trajet local gratuit, sans dupliquer sa fiche', async () => {
  const {route, coords} = marseille.gratuitLocal;
  const {result, recupPrix} = await calculateur(route, route, {coords});
  assert.equal(result.rapide.coutPeage, 0);
  assert.equal(result.zero, undefined);
  assert.equal(recupPrix, 0);
});

test('les adresses dans Marseille ne sont pas écrasées par le centre-ville', async () => {
  const {route, coords} = marseille.carenage;
  const villes = ['Rue du départ', 'Rue de l’arrivée'];
  const pointsVilles = Object.fromEntries(villes.map(lieu => [lieu,
    {lieu: 'Marseille', coord: [5.37, 43.30], change: true}]));
  const {traceChiffree} = await calculateur(route, marseille['carenage-zero'].route,
    {villes, coords, pointsVilles, tarif: {cost: 3.3}});
  assert.equal(traceChiffree, route.geometry);
});

test('des données de péages incomplètes ne prouvent pas la gratuité', async () => {
  const {route, coords} = marseille.carenage;
  const zero = {...marseille['carenage-zero'].route, extras: {}};
  const {result, recupPrix} = await calculateur({...route, extras: {}}, zero, {coords, tarif: null});
  assert.equal(recupPrix, 1);
  assert.equal(result.rapide.coutPeage, null);
  assert.equal(result.zero, undefined);
  assert.equal(result.rapide.alternativeSansPeage, null);
});

test('le conseil par tronçon compare aussi un petit détour sans péage', async () => {
  const {route, coords} = marseille.carenage;
  const gratuit = marseille['carenage-zero'].route;
  const element = () => ({style: {}, innerHTML: '', children: [], appendChild(x) { this.children.push(x); }});
  const bloc = element();
  let demandes = 0;
  const ctx = vm.createContext({
    document: {
      getElementById: id => id === 'legAdvice' ? bloc : {value: 'e10'},
      createElement: element, createTextNode: textContent => ({textContent}),
    },
    coords: [...coords, [5.42, 43.30]],
    routeOptionsData: {zero: {}},
    getRouteLeg: async ([c]) => c === coords[0]
      ? {...routeOf(route), distanceKm: 6.1505, dureeSec: 636.7}
      : {...routeOf(gratuit), distanceKm: 5.9126, dureeSec: 658.9},
    getRoute: async () => ({...routeOf(gratuit), distanceKm: 5.9126, dureeSec: 658.9}),
    getTollsVinci: async () => { demandes++; return {cost: 3.3}; },
    prixCarburantUtilise: () => 1.912, legAdviceRunId: 0, SEUIL_RENTABLE_EUR_PAR_H: 18,
    detourMaxSec: () => 3600, fmtEur: n => n.toFixed(2), formatDuree: () => 'moins d’une minute',
    buildRentabiliteInfo: () => ({}),
  });
  await vm.runInContext([lib, func('statutsPeageComplets'), func('statutPeageRoute'), func('alternativeGratuiteDistincte'),
    func('analyserTronconsSansPeage', true),
    "analyserTronconsSansPeage(coords, ['Départ', 'Étape', 'Arrivée'], 'test', 6.6)"].join('\n'), ctx);
  assert.equal(demandes, 1);
  assert.match(JSON.stringify(bloc.children), /3\.33/);
});
