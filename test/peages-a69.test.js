const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const traces = require('./fixtures/a69-ors.json');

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

async function calculateur(rapide, zero, { villes = ['Toulouse', 'Castres'], carburant = 'e10' } = {}) {
  const coords = [[1.433805, 43.604082], [2.245482, 43.609392]];
  const ancien = new Map([
    ['toll6:43.6041,1.4338>43.6094,2.2455', '{"cost":1.7}'],
    ['toll7:43.6041,1.4338>43.6094,2.2455', '{"cost":1.7}'],
  ]);
  let recupPrix = 0, recentrages = 0;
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
    getTolls: async () => { recupPrix++; return {cost: 1.7}; },
    pointVillePourPeage: async () => { recentrages++; return {change: false}; },
    hideError() {}, showError: m => { throw Error(m); }, setLoading() {},
    getPoints: () => villes, prixCarburantUtilise: () => 1.915,
    legAdviceRunId: 0, viderCacheTroncons() {}, geocode: async v => coords[villes.indexOf(v)],
    applySelectedRoute() {}, setStationTab() {}, rechercherStationMoinsChere: async () => {},
    prepareTrainCompare() {}, appendTollVerdict() {},
    STATION_RAYON_KM: 6,
  });
  const result = await vm.runInContext([lib, func('getRoute', true), func('calculer', true),
    'calculer().then(() => routeOptionsData)'].join('\n'), ctx);
  return {result, recupPrix, recentrages};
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
