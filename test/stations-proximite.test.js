const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const lire = nom => fs.readFileSync(path.join(__dirname, '..', nom), 'utf8');
const html = lire('index.html');
const extrait = (debut, fin) => html.slice(html.indexOf(debut), html.indexOf(fin, html.indexOf(debut)));
const charger = fetch => vm.runInNewContext([
  extrait('function distKm(', '\n}'), '}',
  extrait('const STATION_RAYON_KM =', 'async function fetchBorneRecharge('),
  lire('stations-proximite.js'),
  '({ ...StationsProximite, fetchStationMoinsChere, fetchStationsCarburant })'
].join('\n'), {fetch, CARB_FIELD: { gazole: 'gazole_prix' }});
const { extraire, trier } = charger();
const station = (id, prix, lat, autres = {}) => ({
  fields: {id, e10_prix: prix, nom: id, ...autres},
  geometry: {coordinates: [2, lat]}
});
const reponse = (records, nhits = records.length) => ({ok:true, json: async () => ({records, nhits})});

test('Le rayon porte sur la distance réelle, avant arrondi, y compris au-delà du 1er km', () => {
  const lot = [station('A', 1.8, 48.00899), station('B', 1.6, 48.009), station('C', 1.5, 48.08)];
  const proches = extraire(lot, 'e10_prix', 48, 2, 1);
  assert.equal(proches.length, 1);
  assert.equal(proches[0].nom, 'A');
  assert.equal(extraire(lot, 'e10_prix', 48, 2, 8).length, 2);
});

test('Les deux tris conservent les ex æquo et privilégient la proximité à prix égal', () => {
  const lot = [station('A', '1.900', 48.001), station('B', '1.800', 48.04),
    station('C', 1.8, 48.03), station('D', 1.905, 48.001)];
  const stations = extraire(lot, 'e10_prix', 48, 2, 8);
  const noms = liste => Array.from(liste, s => s.nom);
  assert.deepEqual(noms(trier(stations, 'prix')), ['C', 'B', 'A', 'D']);
  assert.deepEqual(noms(trier(stations, 'distance')), ['A', 'D', 'C', 'B']);
  assert.deepEqual(noms(stations), ['A', 'B', 'C', 'D']);
});

test('Le tri décroissant inverse la colonne choisie sans inverser le départage ni modifier le meilleur prix', () => {
  const lot = [station('A', 1.99, 48.012), station('B', 1.8, 48.04),
    station('C', 1.8, 48.03), station('D', 1.905, 48.012)];
  const parPrix = trier(extraire(lot, 'e10_prix', 48, 2, 8), 'prix');
  const noms = liste => Array.from(liste, s => s.nom);
  assert.deepEqual(noms(trier(parPrix, 'prix', true)), ['A', 'D', 'C', 'B']);
  assert.deepEqual(noms(trier(parPrix, 'distance', true)), ['B', 'C', 'D', 'A']);
  assert.deepEqual(noms(parPrix), ['C', 'B', 'D', 'A']);
});

test('Le meilleur prix exclut ruptures, doublons, relevés anciens et prix non valides pour ce carburant', () => {
  const lot = [station('A', 1, 48, {e10_rupture_type: 'temporaire'}),
    station('B', 1.2, 48, {e10_maj: '2021-01-01'}), station('C', -1, 48),
    station('D', null, 48, {gazole_prix: 1.5}), station('E', 'ND', 48),
    station('F', 1.9, 48, {gazole_rupture_type: 'definitive'}), station('F', 1.9, 48)];
  assert.deepEqual(Array.from(extraire(lot, 'e10_prix', 48, 2, 8), s => s.nom), ['F']);
  assert.deepEqual(Array.from(extraire(lot, 'gazole_prix', 48, 2, 8), s => s.nom), ['D']);
});

test('Les coordonnées de secours sont normalisées, une station sans position est limitée au mode national', () => {
  const lot = [{fields:{e10_prix: 1.5, geom: [48.01, 2]}},
    {fields:{e10_prix: 1.6, latitude: '4801000', longitude: '200000'}},
    station('sans', 1, null), {fields:{e10_prix: 1.4}}];
  assert.deepEqual(Array.from(extraire(lot, 'e10_prix', 48, 2, 8), s => s.lat), [48.01, 48.01]);
  assert.equal(extraire(lot, 'e10_prix', null, null, null).length, 4);
});

test('Le classement inclut la dernière page du flux et conserve les recherches min/max du calculateur', async () => {
  const pages = [Array.from({length: 1000}, (_, i) => station(String(i), 1.9, 48)), [station('Fin', 1.6, 48)]];
  const api = charger(async url => reponse(pages[url.endsWith('start=1000') ? 1 : 0], 1001));
  assert.equal((await api.fetchStationsCarburant(48, 2, 'sp95', 8, true)).length, 1001);
  assert.equal((await api.fetchStationMoinsChere(48, 2, 'sp95', 8, 'min')).prix, 1.6);
  assert.equal((await api.fetchStationMoinsChere(48, 2, 'sp95', 8, 'max')).prix, 1.9);
});

test('Une liste partielle ou en erreur ne désigne jamais un faux meilleur prix', async () => {
  for (const retour of [{ok:false}, reponse([station('A', 1.9, 48)], 20)]) {
    const api = charger(async () => retour);
    await assert.rejects(api.fetchStationsCarburant(48, 2, 'sp95', 8, true));
  }
});
