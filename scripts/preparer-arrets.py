"""Construit les fragments du catalogue de Futéroute (Python 3 et Shapely 2).
Arguments : export national CSV, catalogue PAN JSON, contours GeoJSON gzip,
export CSV IDFM, GTFS Naolib ZIP, liste SNCF CSV, répertoire de sortie. Sources : arrets/README.md.
"""
import csv
import gzip
import io
import json
import math
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path
from zipfile import ZipFile

from shapely import Point, STRtree
from shapely.geometry import shape

national, pan, contours, idfm, naolib, sncf, sortie = sys.argv[1:]
def normaliser(s):
    s = s.lower().replace('œ', 'oe').replace('æ', 'ae')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
    return re.sub('[^a-z0-9]+', ' ', s).strip()

def cle(nom):
    texte = normaliser(nom)
    texte = re.sub(r'^(?:gare(?: sncf)?|station de metro|metro|arret de bus|station de tramway) (?:de |du |des |d )?', '', texte)
    return re.sub(r'^(?:le |la |les |l )', '', texte) or normaliser(nom)

def fragment(texte):
    lettres = (texte + '  ')[:2]
    return (ord(lettres[0]) * 31 + ord(lettres[1])) % 64

with gzip.open(contours) as f:
    communes = json.load(f)['features']
noms = Counter(c['properties']['nom'] for c in communes)
geometries = [shape(c['geometry']) for c in communes]
index = STRtree(geometries)

def nom_commune(i):
    c = communes[i]['properties']
    return c['nom'] if noms[c['nom']] == 1 else f"{c['nom']} ({c['departement']})"

@lru_cache(maxsize=150000)
def ville(lon, lat):
    candidates = index.query(Point(lon, lat), predicate='intersects')
    return nom_commune(candidates[0]) if len(candidates) else ''

groupes = defaultdict(list)
def ajouter(nom, mode, longitude, latitude, commune=''):
    nom = ' '.join(nom.split())
    if not nom: return
    try: lon, lat = round(float(longitude), 5), round(float(latitude), 5)
    except (ValueError,TypeError): return
    if not (-180 <= lon <= 180 and -90 <= lat <= 90): return
    commune = commune or ville(lon, lat)
    if not commune: return
    proches = groupes[(normaliser(nom), commune)]
    for ligne in proches:
        dx = (lon - ligne[3]) * math.cos(math.radians(lat))
        if dx*dx + (lat-ligne[4])**2 > (0.45/111)**2: continue
        if mode == 'Arrêt' or ligne[1] == mode: return
        if ligne[1] == 'Arrêt':
            ligne[1:5] = [mode, commune, lon, lat]
            return
    proches.append([nom, mode, commune, lon, lat])

modes_idf = {'Bus':'Bus','Metro':'Métro','Tramway':'Tram','RapidTransit':'RER',
             'LocalTrain':'Gare','regionalRail':'Gare','RailShuttle':'Gare',
             'Funicular':'Funiculaire','CableWay':'Téléphérique'}
with open(idfm, encoding='utf-8-sig') as f:
    for r in csv.DictReader(f, delimiter=';'):
        ajouter(r['stop_name'], modes_idf.get(r['mode'],'Arrêt'),r['stop_lon'],r['stop_lat'],r['nom_commune'])

with ZipFile(naolib) as z:
    def lignes(fichier):
        with z.open(fichier) as flux:
            yield from csv.DictReader(io.TextIOWrapper(flux,encoding='utf-8-sig'))
    modes_naolib = {'0':'Tram','3':'Bus','4':'Bateau'}
    lignes_modes = {r['route_id']:modes_naolib.get(r['route_type'],'Arrêt') for r in lignes('routes.txt')}
    voyages = {r['trip_id']:lignes_modes[r['route_id']] for r in lignes('trips.txt')}
    dessertes = defaultdict(set)
    for r in lignes('stop_times.txt'):
        dessertes[r['stop_id']].add(voyages[r['trip_id']])
    for r in lignes('stops.txt'):
        for mode in sorted(dessertes[r['stop_id']]):
            ajouter(r['stop_name'],mode,r['stop_lon'],r['stop_lat'])

# Un réseau multimodal ne permet pas de déduire le mode d'un arrêt individuel.
modes_pan = {'bus':'Bus','rail':'Gare','subway':'Métro','tramway':'Tram','ferry':'Bateau'}
types = {}
with open(pan) as f:
    for d in json.load(f):
        for r in d.get('resources',[]):
            modes = r.get('modes') or []
            if len(modes)==1 and r.get('datagouv_id'):
                types[r['datagouv_id']] = modes_pan.get(modes[0],'Arrêt')
with open(national,encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        if r['location_type'] not in ('','0','1') or r['dataset_id'] in ('16','668'): continue
        ajouter(r['stop_name'],types.get(r['resource_datagouv_id'],'Arrêt'),r['stop_lon'],r['stop_lat'])

# Confirmer la gare voyageurs sur un point également présent dans les horaires.
with open(sncf, encoding='utf-8-sig') as f:
    for r in csv.DictReader(f, delimiter=';'):
        if r['voyageurs'] != 'O': continue
        try: lon, lat = float(r['x_wgs84']), float(r['y_wgs84'])
        except (ValueError,TypeError): continue
        commune = ville(lon,lat)
        nom = r['libelle']
        for alias in (nom, 'Gare de ' + nom):
            proches = groupes.get((normaliser(alias), commune), [])
            match = next((p for p in proches if p[1] in ('Arrêt','Gare') and
                          math.hypot((p[3]-lon)*math.cos(math.radians(lat)), p[4]-lat) < 0.008), None)
            if match:
                ajouter(nom, 'Gare', lon, lat, commune)
                break

fragments = [[] for _ in range(64)]
for lignes in groupes.values():
    occur = Counter(row[1] for row in lignes)
    for row in lignes:
        if occur[row[1]] > 1:
            row.append(f'{row[4]:.4f}, {row[3]:.4f}')
        fragments[fragment(cle(row[0]))].append(row)
out=Path(sortie)
out.mkdir(exist_ok=True)
for i, rows in enumerate(fragments):
    if i in (14, 37, 39):
        villes = {'Paris', 'Nantes', 'Vannes', 'Rennes', 'Lyon'}
        selection = [r for r in rows if r[1] == 'Gare' or r[2] in villes]
        data = json.dumps(sorted(selection), ensure_ascii=False, separators=(',', ':'))
        (out / f'{i:02}.json').write_text(data + '\n', encoding='utf8')
    else:
        data = json.dumps(sorted(rows), ensure_ascii=False, separators=(',', ':')).encode()
        (out / f'{i:02}.json.gz').write_bytes(gzip.compress(data, compresslevel=8, mtime=0))
