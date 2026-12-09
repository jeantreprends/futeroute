(() => {
  const champs = document.getElementById('champs');
  const resultat = document.getElementById('resultat');
  const select = new WeakMap();
  let active, generation = 0, delai, calcul = 0;
  let recents = [];
  try { recents = JSON.parse(localStorage.getItem('futeroute-apercu-arrets') || '[]'); } catch {}
  function fermer() {
    generation++;
    clearTimeout(delai);
    if (active) active.nextElementSibling.hidden = true;
    active = null;
  }
  function invalider() {
    calcul++;
    resultat.replaceChildren();
  }
  function montrer(input, groupes) {
    const liste = input.nextElementSibling;
    if (liste.contains(document.activeElement)) return;
    liste.replaceChildren();
    for (const [titre, choix] of groupes) {
      if (!choix.length) continue;
      const groupe = document.createElement('div');
      groupe.setAttribute('role','group');
      groupe.setAttribute('aria-label',titre);
      const entete = document.createElement('strong');
      entete.textContent = titre;
      groupe.append(entete);
      for (const lieu of choix.slice(0,5)) {
        const option = document.createElement('button');
        option.type = 'button';
        option.textContent = lieu.label;
        option.addEventListener('mousedown', e => e.preventDefault());
        option.addEventListener('click', () => {
          input.value = lieu.label;
          select.set(input, lieu);
          recents = [lieu,...recents.filter(r => r.label !== lieu.label)].slice(0,3);
          try { localStorage.setItem('futeroute-apercu-arrets',JSON.stringify(recents)); } catch {}
          input.focus({preventScroll:true});
          fermer();
          invalider();
        });
        groupe.append(option);
      }
      liste.append(groupe);
    }
    liste.hidden = !liste.childElementCount;
  }
  async function adresses(q) {
    const url = new URL('https://data.geopf.fr/geocodage/search');
    url.search = new URLSearchParams({index:'address',q,limit:'4',autocomplete:'1'});
    const rep = await fetch(url);
    if (!rep.ok) return [];
    const {features} = await rep.json();
    return features.map(({properties,geometry}) => ({label:properties.label,lng:geometry.coordinates[0],lat:geometry.coordinates[1]}));
  }
  function rechercher(input) {
    fermer();
    active = input;
    const id = generation, q = input.value.trim();
    const historique = recents.filter(l => !q || l.label.toLocaleLowerCase('fr').includes(q.toLocaleLowerCase('fr')));
    let arrets = [], rues = [];
    function rendre() {
      if (id !== generation) return;
      const groupes = LieuxTransports.explicite(q) ? [['Gares et arrêts',arrets],['Adresses',rues]]
        : [['Adresses',rues],['Gares et arrêts',arrets]];
      montrer(input,[['Lieux récents',historique],...groupes]);
    }
    rendre();
    if (q.length < 3 || select.get(input)?.label === q) return;
    delai = setTimeout(() => {
      LieuxTransports.chercher(q).then(a => { arrets = a; rendre(); }).catch(() => {});
      adresses(q).then(a => { rues = a; rendre(); }).catch(() => {});
    },180);
  }
  function champ(id, titre, aide) {
    const bloc = document.createElement('div');
    bloc.className = 'champ';
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = titre;
    const input = document.createElement('input');
    input.type = 'text'; input.id = id; input.autocomplete = 'off'; input.placeholder = aide;
    const liste = document.createElement('div');
    liste.className = 'liste'; liste.hidden = true;
    input.addEventListener('focus',() => rechercher(input));
    input.addEventListener('click',() => { if (!active) rechercher(input); });
    input.addEventListener('input',() => { select.delete(input); invalider(); rechercher(input); });
    bloc.addEventListener('focusout', e => { if (active===input && !bloc.contains(e.relatedTarget)) fermer(); });
    bloc.append(label,input,liste);
    return bloc;
  }
  champs.append(champ('depart','Départ','Ex. Gare de Nantes'), champ('arrivee','Arrivée','Ex. Tram Pirmil Nantes'));
  const ajouter = document.getElementById('etape');
  ajouter.onclick = () => {
    const bloc = champ('via','Étape','Adresse, gare ou arrêt');
    champs.insertBefore(bloc,champs.lastElementChild);
    ajouter.hidden = true; bloc.querySelector('input').focus(); invalider();
  };
  document.addEventListener('pointerdown', e => {
    if (active && !active.parentElement.contains(e.target)) fermer();
  },true);
  function defilement(e) { if (active && !e.target.closest?.('.liste')) fermer(); }
  for (const type of ['wheel','touchmove']) document.addEventListener(type,defilement,{capture:true,passive:true});
  document.addEventListener('keydown', e => { if (e.key==='Escape') fermer(); });
  document.getElementById('formulaire').onsubmit = async e => {
    e.preventDefault(); fermer();
    const id = ++calcul, lieux = [];
    for (const input of champs.querySelectorAll('input')) {
      if (input.id==='via' && !input.value.trim()) continue;
      const lieu = select.get(input);
      if (!lieu) { input.focus(); resultat.textContent = 'Sélectionnez un lieu dans les suggestions du champ « '+input.labels[0].textContent+' ».'; return; }
      lieux.push(lieu);
    }
    resultat.textContent = 'Calcul du trajet en voiture…';
    const coord = lieux.map(p => p.lng+','+p.lat).join(';');
    try {
      const rep = await fetch('https://routing.openstreetmap.de/routed-car/route/v1/driving/'+coord+'?overview=false');
      if (!rep.ok) throw Error();
      const route = (await rep.json()).routes[0];
      if (!route) throw Error();
      if (id !== calcul) return;
      const resume = document.createElement('strong');
      resume.textContent = (route.distance/1000).toLocaleString('fr-FR',{maximumFractionDigits:1})+
        ' km · '+Math.max(1,Math.round(route.duration/60))+' min en voiture, hors trafic';
      resultat.replaceChildren(resume);
    } catch { if (id===calcul) resultat.textContent = 'Le calcul routier est momentanément indisponible. Réessayez dans un instant.'; }
  };
})();
