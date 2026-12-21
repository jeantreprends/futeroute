// Stations dans un rayon autour d'une adresse ou de la position de l'utilisateur.
const StationsProximite = (() => {
  'use strict';

  function coordonnees(record, f) {
    const geo = record.geometry?.coordinates;
    const brut = geo ? [geo[1], geo[0]] : f.geom || [f.latitude, f.longitude];
    if (!Array.isArray(brut) || brut.length !== 2 || brut.some(x => x == null || String(x).trim() === '')) return null;
    let [lat, lon] = brut.map(Number);
    // Certaines versions du flux donnent latitude/longitude en cent-millièmes de degré.
    if (!geo && !f.geom && Math.abs(lat) > 90) {
      lat /= 100000;
      lon /= 100000;
    }
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  }

  function extraire(records, champ, lat, lon, rayon) {
    const prefixe = champ.replace(/_prix$/, '');
    const stations = [];
    const ids = new Set();
    for (const record of records) {
      const f = record.fields || {};
      const prix = Number(f[champ]);
      const maj = f[prefixe + '_maj'] || null;
      if (!Number.isFinite(prix) || prix <= 0 || f[prefixe + '_rupture_type'] || releveTropVieux(maj)) continue;
      const coords = coordonnees(record, f);
      const distance = rayon !== null && coords ? distKm(lat, lon, ...coords) : null;
      if (rayon !== null && (!Number.isFinite(distance) || distance > rayon)) continue;
      const id = f.id ?? record.recordid;
      if (id != null && ids.has(id)) continue;
      if (id != null) ids.add(id);
      stations.push({
        prix, maj, distance, lat: coords?.[0] ?? null, lon: coords?.[1] ?? null,
        nom: (f.nom || '').trim(), adresse: (f.adresse || '').trim(), ville: (f.ville || '').trim()
      });
    }
    return stations;
  }

  function trier(stations, tri, decroissant = false) {
    // En cas d'égalité, toujours privilégier la plus proche ou la moins chère.
    const sens = decroissant ? -1 : 1;
    return stations.slice().sort((a, b) => tri === 'distance'
      ? sens * (a.distance - b.distance) || a.prix - b.prix
      : sens * (a.prix - b.prix) || a.distance - b.distance);
  }

  const prix = s => s.prix.toFixed(3).replace('.', ',') + ' €';
  const distance = s => s.distance < 1 ? Math.round(s.distance * 1000) + ' m'
    : s.distance.toFixed(1).replace('.', ',') + ' km';
  const nom = s => s.nom || s.adresse || s.ville || 'Station';
  const position = s => [s.lat, s.lon];

  function element(tag, parent, classe, texte) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texte != null) el.textContent = texte;
    parent.appendChild(el);
    return el;
  }

  function bouton(parent, classe, texte, action) {
    const b = element('button', parent, classe, texte);
    b.type = 'button';
    b.onclick = action;
    return b;
  }

  // Les points restent cliquables même lorsqu'il n'y a pas de place pour toutes les étiquettes.
  function carte(parent, parPrix, recherche, choisir) {
    if (!window.L) return null;
    const wrap = element('div', parent, 'cheapest-map-wrap itmap-tall');
    const conteneur = element('div', wrap, 'cheapest-map');
    const map = L.map(conteneur, {
      attributionControl: false, zoomControl: false, zoomSnap: 0.25, preferCanvas: true,
      scrollWheelZoom: false
    });
    L.control.zoom({position: 'bottomright', zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer'}).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    const origine = position(recherche);
    const limites = L.latLngBounds([origine, ...parPrix.map(position)]);
    let selection = null, trajet = null, ferme = false;
    const minimum = parPrix[0].prix;
    for (const s of parPrix) {
      L.circleMarker(position(s), {
        color: '#fff', weight: 1.5, radius: 5, fillOpacity: 1,
        fillColor: s.prix === minimum ? '#107345' : '#0a285e'
      }).addTo(map).on('click', () => choisir(s));
    }
    L.circleMarker(origine, {
      radius: 7, color: '#fff', weight: 3, fillColor: '#187bea', fillOpacity: 1, interactive: false
    }).addTo(map);

    const etiquettes = L.layerGroup().addTo(map);
    function afficherPrix() {
      etiquettes.clearLayers();
      const taille = map.getSize();
      const zones = [];
      // Priorité à la station choisie puis au meilleur tarif, quel que soit le tri de la liste.
      for (const s of selection ? [selection, ...parPrix] : parPrix) {
        const {x, y} = map.latLngToContainerPoint(position(s));
        if (x < 0 || y < 0 || x > taille.x || y > taille.y) continue;
        if (zones.some(p => Math.abs(x - p.x) < 80 && Math.abs(y - p.y) < 37)) continue;
        zones.push({ x, y });
        const meilleur = s.prix === minimum;
        const texte = (meilleur ? '★ ' : '') + prix(s);
        const icon = L.divIcon({
          className: 'sp-pin' + (meilleur ? ' sp-vert' : '') + (s === selection ? ' sp-actif' : ''),
          html: (meilleur ? '<span>★</span>' : '') + prix(s), iconSize: [meilleur ? 76 : 64, 28], iconAnchor: [meilleur ? 38 : 32, 35]
        });
        L.marker(position(s), {icon, title: nom(s) + ' · ' + texte, riseOnHover: true})
          .addTo(etiquettes).on('click', () => choisir(s));
      }
    }

    function recadrer() {
      if (ferme || !wrap.clientWidth) return;
      map.invalidateSize();
      const cadre = selection ? L.latLngBounds([origine, position(selection)]) : limites;
      if (trajet) cadre.extend(trajet.getBounds());
      map.fitBounds(cadre, {paddingTopLeft: [45, 80], paddingBottomRight: [84, 22], maxZoom: 16, animate: false});
    }
    map.on('moveend', afficherPrix);
    ajouterControlesCarte(wrap, map, recadrer, () => map.getBounds().contains(selection ? position(selection) : origine), 'Recentrer');
    wrap.querySelector('.itmap-expand-btn').addEventListener('click', () => {
      if (wrap.classList.contains('itmap-fullscreen')) map.scrollWheelZoom.enable();
      else map.scrollWheelZoom.disable();
    });
    const dimensions = new ResizeObserver(recadrer);
    dimensions.observe(wrap);
    recadrer();
    return {
      async cibler(s) {
        selection = s;
        if (trajet) trajet.remove();
        trajet = null;
        if (wrap.classList.contains('itmap-fullscreen')) wrap.querySelector('.itmap-expand-btn').click();
        recadrer();
        if (!s) return;
        try {
          const points = [[recherche.lon, recherche.lat], [s.lon, s.lat]];
          const route = await getRoute(points, document.getElementById('apiKey').value.trim(), false, false);
          if (ferme || selection !== s || !route?.polyline) return;
          const ligne = decodePolyline(route.polyline, 5);
          if (ligne.length < 2) return;
          trajet = L.polyline(ligne, { color: '#166abd', weight: 4, interactive: false }).addTo(map);
          trajet.bringToBack();
          recadrer();
        } catch { /* La carte et les liens de navigation restent disponibles. */ }
      },
      fermer() {
        ferme = true;
        dimensions.disconnect();
        if (wrap.classList.contains('itmap-fullscreen')) wrap.querySelector('.itmap-expand-btn').click();
        map.remove();
      }
    };
  }

  function afficher(root, stations, recherche, relancer) {
    root.classList.add('sp-resultats');
    const tete = element('div', root, 'sp-tete');
    const nombre = stations?.length;
    const titre = element('strong', tete, '', stations ? nombre + (nombre > 1 ? ' stations' : ' station') : 'Stations');
    titre.setAttribute('role', 'status');
    const label = element('label', tete, 'sp-rayon', 'Rayon');
    const select = element('select', label);
    for (let i = STATION_RAYON_MIN; i <= STATION_RAYON_MAX; i++) {
      select.add(new Option(i + ' km', i, false, i === recherche.rayon));
    }
    select.onchange = () => {
      recherche.rayon = Number(select.value);
      relancer();
    };
    let plan = null;
    const fermer = () => {
      plan?.fermer();
      root.classList.remove('sp-resultats');
    };
    if (!nombre) {
      element('p', root, 'sp-vide', stations
        ? 'Aucun prix disponible dans ce rayon. Essayez de l’élargir.'
        : 'Les prix sont momentanément indisponibles.');
      if (!stations) bouton(root, 'link-btn', 'Réessayer', relancer);
      return fermer;
    }

    const parPrix = trier(stations, 'prix');
    const meilleure = parPrix[0];
    plan = carte(root, parPrix, recherche, choisir);
    const fiche = element('div', root, 'sp-fiche');
    fiche.hidden = true;
    const acces = bouton(root, 'sp-acces', '★ Meilleur prix à ' + distance(meilleure) + ' · ' + prix(meilleure) + '/L',
      () => choisir(meilleure));
    const table = element('table', root, 'sp-table');
    table.setAttribute('aria-label', 'Stations du rayon choisi, distances à vol d’oiseau');
    const entete = element('tr', table.createTHead());
    element('th', entete, '', 'Station').scope = 'col';
    const tris = {};
    for (const [cle, texte] of [['distance', 'Distance'], ['prix', 'Prix/L']]) {
      const th = element('th', entete);
      th.scope = 'col';
      const btn = bouton(th, '', texte, () => {
        recherche.decroissant = recherche.tri === cle && !recherche.decroissant;
        recherche.tri = cle;
        classer();
      });
      const fleche = element('span', btn);
      fleche.setAttribute('aria-hidden', 'true');
      tris[cle] = { th, btn, texte, fleche };
    }
    const corps = table.createTBody();
    let ordre, selection = null;
    const suite = bouton(root, 'sp-suite', '', () => ajouterLignes());
    const info = element('div', root, 'sp-info', 'Distances à vol d’oiseau · Prix par litre');
    const liens = element('div', info, 'sp-liens');
    if (parPrix[nombre - 1].prix > meilleure.prix) {
      bouton(liens, 'link-btn', 'Voir la plus chère', () => choisir(parPrix[nombre - 1]));
    }
    bouton(liens, 'link-btn', 'France entière', () => {
      recherche.rayonAvantIllimite = recherche.rayon;
      recherche.rayon = STATION_RAYON_ILLIMITE;
      recherche.mode = 'min';
      relancer();
    });

    function choisir(s) {
      selection = s;
      plan?.cibler(s);
      fiche.replaceChildren();
      fiche.hidden = !s;
      if (s) {
        const fermerFiche = bouton(fiche, 'sp-fermer', '×', () => choisir(null));
        fermerFiche.setAttribute('aria-label', 'Fermer la fiche station');
        element('strong', fiche, '', [s.nom, s.adresse, s.ville].filter(Boolean).join(' · ') || 'Station');
        const date = new Date(String(s.maj || '').replace(' ', 'T'));
        const releve = isNaN(date) ? '' : ' · Relevé le ' + date.toLocaleDateString('fr-FR');
        element('div', fiche, 'sp-releve', prix(s) + '/L · ' + distance(s) + releve);
        const url = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='
          + recherche.lat + ',' + recherche.lon + '&destination=' + s.lat + ',' + s.lon;
        fiche.appendChild(buildNavStationRow(s, url));
        fiche.scrollIntoView({block: 'nearest'});
      }
      for (const row of corps.rows) {
        const active = ordre[row.sectionRowIndex] === s;
        row.classList.toggle('sp-selection', active);
        row.querySelector('button').setAttribute('aria-expanded', String(active));
      }
    }

    function ajouterLignes(quantite = 10) {
      const debut = corps.rows.length;
      for (const s of ordre.slice(debut, debut + quantite)) {
        const row = corps.insertRow();
        const meilleur = s.prix === meilleure.prix;
        row.classList.toggle('sp-meilleur', meilleur);
        row.classList.toggle('sp-selection', s === selection);
        row.onclick = () => choisir(selection === s ? null : s);
        const lieu = bouton(row.insertCell(), 'sp-lieu', nom(s));
        lieu.setAttribute('aria-expanded', String(s === selection));
        if (s.ville && s.ville !== nom(s)) element('span', lieu, 'sp-ville', s.ville);
        if (meilleur) element('span', lieu, 'sp-badge', '★ Meilleur prix');
        row.insertCell().textContent = distance(s);
        row.insertCell().textContent = prix(s);
      }
      const reste = nombre - corps.rows.length;
      suite.hidden = reste === 0;
      suite.textContent = reste === 1 ? 'Afficher la dernière station' : 'Afficher ' + Math.min(10, reste) + ' stations de plus';
      acces.hidden = ordre.indexOf(meilleure) < corps.rows.length;
    }

    function classer() {
      const { tri, decroissant } = recherche;
      for (const [cle, { th, btn, texte, fleche }] of Object.entries(tris)) {
        const actif = tri === cle;
        fleche.textContent = actif ? (decroissant ? ' ↓' : ' ↑') : ' ⇅';
        if (actif) th.setAttribute('aria-sort', decroissant ? 'descending' : 'ascending');
        else th.removeAttribute('aria-sort');
        const prochain = actif && !decroissant ? 'décroissant' : 'croissant';
        btn.setAttribute('aria-label', texte + ', trier par ordre ' + prochain);
      }
      ordre = tri === 'prix' && !decroissant ? parPrix : trier(stations, tri, decroissant);
      const visibles = corps.rows.length || 10;
      corps.replaceChildren();
      ajouterLignes(visibles);
    }
    classer();
    return fermer;
  }
  return { extraire, trier, afficher };
})();
