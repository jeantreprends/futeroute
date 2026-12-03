const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const lib = read('villes-peages.js') + '\n' + read('noms-peages.js') + '\n';
const html = read('index.html');
const { codeGareVinci, nomTarifVinci } = vm.runInNewContext(lib + '({codeGareVinci, nomTarifVinci})');
const gare = (operatorId, tollId, code) => ({operatorId, tollId, code});
const fleury = gare(9, 101, '09101'), limas = gare(9, 122, '09122');
const tarifsBordeaux = [
  {price: 26, entranceToll: gare(5, 601, '05601'), exitToll: gare(5, 320, '05320')},
  {price: 34.9, entranceToll: gare(5, 522, '05522'), exitToll: gare(4, 541, '04541')},
];

test('Paris–Lyon : les codes de la ligne tarifaire donnent les deux noms', () => {
  assert.equal(nomTarifVinci({entranceToll: fleury, exitToll: limas}, 0),
    'Fleury-en-Bière → Limas');
  assert.equal(nomTarifVinci({entranceToll: limas, exitToll: fleury}, 0),
    'Limas → Fleury-en-Bière');
});

test('péage à gare unique, doublon, nom manquant et gare inconnue', () => {
  assert.equal(nomTarifVinci({exitToll: gare(9, 183, '09183')}, 0), 'THENNELIERES');
  assert.equal(nomTarifVinci({exitToll: fleury}, 0), 'Fleury-en-Bière');
  assert.equal(nomTarifVinci({entranceToll: fleury, exitToll: fleury}, 0), 'Fleury-en-Bière');
  assert.equal(nomTarifVinci({entranceToll: fleury, exitToll: gare(99, 122, '99122')}, 0),
    'Depuis Fleury-en-Bière');
  assert.equal(nomTarifVinci({entranceToll: gare(99, 101, '99101')}, 1), 'Tronçon 2');
});

test('un même numéro de gare ne traverse pas les réseaux', () => {
  assert.equal(codeGareVinci({operatorId: 5, tollId: '010'}), '05010');
  assert.equal(codeGareVinci(gare(5, 601, '09601')), null);
  assert.equal(codeGareVinci(gare(5, 601, '05602')), null);
});

function func(name, async) {
  const i = html.indexOf((async ? 'async ' : '') + 'function ' + name + '(');
  assert.notEqual(i, -1, name);
  return html.slice(i, html.indexOf('\n}', i) + 2);
}

test('rejoue les deux tarifs Paris–Bordeaux sans toucher aux montants, ni à leur ordre', async () => {
  const ctx = vm.createContext({
    TOLL_PROXY_URL: 'https://proxy.invalid/',
    decodePolyline() {}, encodePolyline() {},
    fetch: async (_url, request) => {
      const body = JSON.parse(request.body);
      const data = body.action === 'vinci-legs'
        ? ['05601', '05320', '05522', '04541'].map(ID_PEAGE => ({Placemark: {Tags: {ID_PEAGE}}}))
        : tarifsBordeaux;
      return {ok: true, json: async () => data};
    },
  });
  const result = await vm.runInContext(lib + func('getTollsVinci', true)
    + '\ngetTollsVinci({polyline: "route", dureeSec: 18000})', ctx);
  assert.equal(result.cost, 60.9);
  assert.deepEqual(Array.from(result.details, x => [x.label, x.price]), [
    ['Paris → Monnaie', 26],
    ['Villeperdue → Virsac', 34.9],
  ]);
});

test('ne relit pas une ancienne entrée de cache sans noms', () => {
  const key = vm.runInNewContext(func('tollCacheKey', false) + '\ntollCacheKey([1, 2], [3, 4])');
  assert.equal(key, 'toll9:2.0000,1.0000>4.0000,3.0000');
});

test('une gare isolée est tarifée uniquement pour les passages Prado payants confirmés', async () => {
  const scenarios = [
    {code: '42002', statut: 'payant', prix: 3.3, label: 'Marseille · Prado Carénage'},
    {code: '42004', statut: 'payant', prix: 2.9, label: 'Marseille · Prado Sud'},
    {code: '42004', statut: 'gratuit'},
    {code: '42004', statut: null},
    {code: '42004', statut: 'payant', horsPrado: true},
    {code: '05601', statut: 'payant'},
    {code: '42004', statut: 'payant', prix: 2.9, codeReponse: '42002'},
  ];
  for (const {code, statut, prix, label, codeReponse = code, horsPrado} of scenarios) {
    let demandesTarif = 0;
    const ctx = vm.createContext({
      TOLL_PROXY_URL: 'https://proxy.invalid/',
      decodePolyline: () => [[43.283, 5.37], horsPrado ? [45, 5.45] : [43.284, 5.38]], encodePolyline() {},
      statuts: statut == null ? null : [[0, 1, statut === 'payant' ? 1 : 0]],
      fetch: async (_url, request) => {
        const body = JSON.parse(request.body);
        if (body.action === 'vinci-legs') return {ok: true, json: async () =>
          [code, code].map(ID_PEAGE => ({Placemark: {Tags: {ID_PEAGE}}}))};
        demandesTarif++;
        assert.equal(body.tollPassages.length, 1);
        assert.equal(body.tollPassages[0].toll.tollId, code.slice(2));
        return {ok: true, json: async () => [{price: prix, entranceToll: {code: codeReponse}}]};
      },
    });
    const result = await vm.runInContext([lib, func('statutsPeageComplets'), func('peagesLimitesAuxTunnelsPrado'),
      func('getTollsVinci', true), 'getTollsVinci({polyline: "route", dureeSec: 600, statutsPeages: statuts})'].join('\n'), ctx);
    assert.equal(demandesTarif, prix ? 1 : 0);
    if (!label) assert.equal(result, null);
    else {
      assert.equal(result.cost, prix);
      assert.equal(result.details[0].label, label);
    }
  }
});
