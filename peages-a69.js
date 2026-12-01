// Portiques A69 : Maxime Lopes, « Autoroutes et péages en flux libre »
// (Licence Ouverte 2.0), édition du 07/11/2026, recoupée avec les PK Atosca/ART.
// https://www.data.gouv.fr/datasets/autoroutes-et-peages-en-flux-libre
// Tarifs classe 1 sans abonnement, grille Atosca au 05/11/2026 :
// https://www.atosca.fr/wp-content/uploads/2026/11/grilles_tarifaires_A69.pdf#page=2
const PORTIQUES_ATOSCA = [
  { lat: 43.60181944, lon: 1.75906667, pente: -0.53, plein: 200, electrique: 160 },
  { lat: 43.56927754, lon: 1.93946584, pente: -0.15, plein: 280, electrique: 220 },
  { lat: 43.55276920, lon: 2.03547711, pente: 0, plein: 190, electrique: 160 },
  { lat: 43.59378380, lon: 2.19125264, pente: -0.15, plein: 180, electrique: 140 },
];
// Toulouse Est : coordonnées IGN / ministère (gares de péage 2025,
// Lambert-93 converti en WGS84), tarif classe 1 normal ASF.
// https://www.data.gouv.fr/datasets/gares-de-peage-du-reseau-routier-national-concede
// https://public-content.vinci-autoroutes.com/PDF/Tarifs-peage-asf/Tarifs_ASF.txt
const TOULOUSE_EST = [
  { lat: 43.64715409, lon: 1.50769258, pente: 0.3 },
  { lat: 43.64752831, lon: 1.50756932, pente: 0.3 },
];

// Axes nord/sud : même jeu de données (GeoJSON 11/11/2026), simplifiés à 25 m.
const AXES_ATOSCA = [
  [
    [43.596366, 2.213244], [43.595704, 2.207971], [43.593973, 2.202515], [43.593248, 2.198768], [43.593276, 2.194868],
    [43.59485, 2.183669], [43.594864, 2.175569], [43.594286, 2.164467], [43.592771, 2.149748], [43.592071, 2.147259],
    [43.589794, 2.14419], [43.586876, 2.143133], [43.584355, 2.143868], [43.576742, 2.149081], [43.574313, 2.149101],
    [43.571963, 2.147806], [43.570749, 2.146143], [43.569652, 2.143273], [43.567247, 2.130326], [43.562509, 2.121337],
    [43.562169, 2.118488], [43.562985, 2.113469], [43.562996, 2.110542], [43.559234, 2.099861], [43.558188, 2.093429],
    [43.558409, 2.060181], [43.556614, 2.05065], [43.553986, 2.043591], [43.553097, 2.039731], [43.552569, 2.02805],
    [43.55049, 2.018127], [43.550404, 2.014023], [43.551542, 2.009517], [43.55745, 1.997823], [43.564954, 1.989242],
    [43.567166, 1.985632], [43.568749, 1.981265], [43.569876, 1.975676], [43.569791, 1.970405], [43.567499, 1.958597],
    [43.567418, 1.952648], [43.571559, 1.926697], [43.574449, 1.918504], [43.579621, 1.908038], [43.581805, 1.900431],
    [43.582404, 1.896295], [43.582478, 1.889831], [43.578429, 1.861483], [43.578265, 1.854554], [43.578906, 1.849721],
    [43.582691, 1.8358], [43.583375, 1.830801], [43.583624, 1.820179], [43.584149, 1.815904], [43.585353, 1.811687],
    [43.587766, 1.806167], [43.588704, 1.802007], [43.58898, 1.790308], [43.59021, 1.783106], [43.592063, 1.777875],
    [43.603155, 1.756616], [43.608045, 1.744927], [43.611866, 1.73731], [43.614932, 1.728641], [43.617829, 1.722241],
    [43.621897, 1.71139], [43.624058, 1.707349], [43.629149, 1.699799], [43.63773, 1.683021], [43.639307, 1.678662],
    [43.640473, 1.673652], [43.641689, 1.6618], [43.643354, 1.652439], [43.645567, 1.646573], [43.648542, 1.642307],
  ],
  [
    [43.641573, 1.662012], [43.640148, 1.674848], [43.637632, 1.682947], [43.629071, 1.699716], [43.622105, 1.710723],
    [43.617903, 1.721726], [43.614823, 1.728668], [43.611326, 1.738271], [43.608212, 1.744321], [43.603229, 1.75623],
    [43.591997, 1.77779], [43.590131, 1.783065], [43.588882, 1.790298], [43.5885, 1.80241], [43.587524, 1.806502],
    [43.585683, 1.810518], [43.584063, 1.815877], [43.583519, 1.820276], [43.583406, 1.828557], [43.582944, 1.833456],
    [43.581856, 1.839083], [43.578828, 1.849696], [43.578222, 1.854558], [43.578391, 1.861501], [43.582389, 1.889847],
    [43.582315, 1.896278], [43.581719, 1.900398], [43.579543, 1.907975], [43.574372, 1.918439], [43.57144, 1.926661],
    [43.567329, 1.95263], [43.56741, 1.958613], [43.569808, 1.971424], [43.56983, 1.975297], [43.569398, 1.977949],
    [43.568038, 1.983271], [43.56656, 1.986585], [43.564862, 1.989187], [43.557339, 1.997818], [43.551597, 2.00915],
    [43.550296, 2.014204], [43.550482, 2.01864], [43.552485, 2.028113], [43.553136, 2.04052], [43.55415, 2.044382],
    [43.556504, 2.050652], [43.558334, 2.060205], [43.558104, 2.093421], [43.559146, 2.09988], [43.562894, 2.110497],
    [43.562901, 2.113432], [43.562125, 2.117612], [43.562288, 2.120808], [43.562984, 2.122971], [43.566025, 2.127814],
    [43.567174, 2.130374], [43.569586, 2.143324], [43.570683, 2.146209], [43.571897, 2.1479], [43.574286, 2.149209],
    [43.576761, 2.149231], [43.584533, 2.143884], [43.586698, 2.143273], [43.589818, 2.144362], [43.592032, 2.147403],
    [43.592736, 2.150102], [43.594688, 2.172197], [43.594746, 2.18388], [43.593219, 2.19453], [43.593124, 2.198135],
    [43.593649, 2.201691], [43.595822, 2.209093],
  ],
];

// Raccordement A68/A680 relevé sur le tracé ORS (© OpenStreetMap contributors).
// Limites : du début de la zone A68 facturée par Toulouse Est au diffuseur 3.
const RACCORDEMENTS_TOULOUSE = [
  [
    [43.63787, 1.47821], [43.63765, 1.48135], [43.63841, 1.48442], [43.64249, 1.49269], [43.64744, 1.50869],
    [43.65363, 1.52323], [43.65455, 1.52822], [43.65502, 1.53822], [43.65708, 1.54475], [43.65944, 1.54794],
    [43.66985, 1.5579], [43.67422, 1.56007], [43.68123, 1.56133], [43.68478, 1.56313], [43.68911, 1.57],
    [43.68979, 1.57318], [43.68564, 1.58607], [43.67381, 1.60263], [43.67056, 1.61529], [43.66858, 1.61986],
    [43.64817, 1.64247], [43.64506, 1.64726], [43.64274, 1.65478], [43.64105, 1.66862],
  ],
  [
    [43.64762, 1.6434], [43.66825, 1.62062], [43.67065, 1.61539], [43.67402, 1.6024], [43.6856, 1.58641],
    [43.6899, 1.57319], [43.68958, 1.57086], [43.68698, 1.56633], [43.68586, 1.56181], [43.67579, 1.5604],
    [43.67109, 1.55853], [43.666, 1.55452], [43.65748, 1.5452], [43.65524, 1.53903], [43.65388, 1.52369],
    [43.6494, 1.51368], [43.64727, 1.50677],
  ],
];

function routeRefsPeages(segments) {
  return (segments || []).flatMap(segment => (segment.steps || []).flatMap(step => {
    const ref = (step.name || '').match(/(?:^|,\s*)A\s*(68|69)(?=\s*(?:,|$))/);
    const [de, a] = step.way_points || [];
    return ref && Number.isInteger(de) && Number.isInteger(a) && a > de
      ? [{ ref: Number(ref[1]), de, a }] : [];
  }));
}

// Franchissement d'une coupe du portique, dans les deux sens. La mesure
// est un segment nord–sud (les voies sont orientées est–ouest à ces PK),
// pas un rayon autour du point.
function franchissementsPeage(points, portes, toleranceM) {
  const passages = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [lat1, lon1] = points[i];
    const [lat2, lon2] = points[i + 1];
    if (lon1 === lon2) continue;
    for (const { lat, lon, pente } of portes) {
      if (!((lon1 < lon && lon2 >= lon) || (lon2 < lon && lon1 >= lon))) continue;
      if (Math.abs((lat2 - lat1) / (lon2 - lon1) - pente) > 0.4) continue;
      const t = (lon - lon1) / (lon2 - lon1);
      if (Math.abs(lat1 + t * (lat2 - lat1) - lat) * 111200 > toleranceM) continue;
      passages.push(i);
      break;
    }
  }
  return passages;
}

function longeAxe([lat, lon], axe, rayonM) {
  return axe.some(([y, x], i) => {
    if (i === 0) return false;
    const [py, px] = axe[i - 1];
    const vy = (y - py) * 111200, vx = (x - px) * 80500;
    const dy = (lat - py) * 111200, dx = (lon - px) * 80500;
    const t = Math.max(0, Math.min(1, (dy * vy + dx * vx) / (vy * vy + vx * vx)));
    return Math.hypot(dy - t * vy, dx - t * vx) <= rayonM;
  });
}

function surAxeAtosca(p) {
  const [lat, lon] = p;
  return lon >= 1.640 && lon <= 2.216 && lat >= 43.544 && lat <= 43.654
    && AXES_ATOSCA.some(axe => longeAxe(p, axe, 95));
}

function calculerPeagesA69(route, electrique = false) {
  if (!route || typeof route.polyline !== 'string') return null;
  const refs = route.refsPeages || [];
  const points = decodePolyline(route.polyline, 5);
  const a69Traverse = PORTIQUES_ATOSCA.map(porte =>
    franchissementsPeage(points, [porte], 25)
      .filter(i => surAxeAtosca(points[i]) || surAxeAtosca(points[i + 1])));
  if (!refs.some(s => s.ref === 69) && !a69Traverse.some(p => p.length)) return null;

  const incomplet = { cost: null, source: 'atosca', incomplete: true };
  const statuts = route.statutsPeages;
  if (!Array.isArray(statuts) || !statuts.length || points.length < 2) return incomplet;

  const passagesA68 = franchissementsPeage(points, TOULOUSE_EST, 26)
    .filter((i, n, list) => n === 0 || i > list[n - 1] + 1);
  // ORS fusionne parfois A68, A680 et A69 en une instruction sans nom.
  // La zone de raccordement vérifiée s'arrête aux premiers échangeurs A69.
  // Aucun autre péage n'y est couvert : on exige le passage de Toulouse Est
  // si ORS signale un péage avant le début de l'axe Atosca.
  const couvert = points.map(p => surAxeAtosca(p) || (passagesA68.length > 0
    && p[1] >= 1.475 && p[1] <= 1.663 && RACCORDEMENTS_TOULOUSE.some(axe => longeAxe(p, axe, 95))));

  let edge = 0;
  for (const statut of statuts) {
    if (!Array.isArray(statut)) return incomplet;
    const [de, a, estPayant] = statut;
    if (de !== edge || !Number.isInteger(a) || a < de || a >= points.length
      || (estPayant !== 0 && estPayant !== 1)) return incomplet;
    edge = a;
    if (estPayant && !couvert.slice(de, a + 1).every(Boolean)) return incomplet;
  }
  if (edge !== points.length - 1) return incomplet;

  const a69 = PORTIQUES_ATOSCA.reduce((somme, porte, i) =>
    somme + a69Traverse[i].length * (electrique ? porte.electrique : porte.plein), 0);
  const a68 = passagesA68.length * 170;
  const details = [];
  if (a68) details.push({ label: 'A68 · Toulouse Est', price: a68 / 100 });
  if (a69) details.push({ label: 'A69 · Atosca', price: a69 / 100 });
  return { cost: (a68 + a69) / 100, source: 'atosca', details };
}
