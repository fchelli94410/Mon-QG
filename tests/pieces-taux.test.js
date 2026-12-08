// COL2 (06/12/2026) : chaque nuit, taux de fichiers lisibles qui ont une fiche d'identité (qg_pieces), pour les 4 outils
// (LMNP, FCI, Chelsy, perso). Montré dans etat_lmnp et etat_gestion ; sous 100 % = alerte qui liste les fichiers sans fiche ;
// un fichier illisible (scan vide, quarantaine) est compté à part, avec sa raison. Sans réseau : base et OneDrive simulés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../api/_pieces_taux.js';
import { depotMemoire } from '../api/_pieces.js';

const F = (id, nom = `${id}.pdf`) => ({ id, nom, dossier: 'FCI/2026', modifie: '2026-11-02T00:00:00Z', bien: 'fci:banque' });
const ok = (id) => [id, { id, type_doc: 'releve', confiance: 0.9, erreur: null }];

test('COL2 : taux = fichiers lisibles avec fiche / fichiers lisibles hors illisibles ; illisible compté à part avec sa raison', () => {
  const fichiers = [F('A'), F('B'), F('C'), F('D'), F('E'), F('X', 'tableau.xlsx'), F('A')];
  const fiches = new Map([ok('A'), ok('B'), ['C', { id: 'C', erreur: 'illisible : texte vide' }], ['D', { id: 'D', erreur: 'ia indisponible' }]]);
  const r = T.tauxFiches(fichiers, fiches);
  assert.equal(r.lisibles, 5, 'le tableur n’est pas un fichier lisible ; le doublon de A compte une fois');
  assert.equal(r.avec_fiche, 2);
  assert.equal(r.illisibles, 1);
  assert.deepEqual(r.illisibles_liste, [{ nom: 'C.pdf', dossier: 'FCI/2026', raison: 'illisible : texte vide' }]);
  assert.equal(r.sans_fiche, 2);
  assert.deepEqual(r.sans_fiche_liste.map((x) => [x.nom, x.raison]), [['D.pdf', 'ia indisponible'], ['E.pdf', 'jamais lu']]);
  assert.equal(r.taux, 50, '2 sur 4 (le fichier illisible est à part)');
});

test('COL2 : jamais de faux 100 % (arrondi vers le bas) ; aucun fichier = mesure impossible, pas 100 %', () => {
  const fichiers = Array.from({ length: 2000 }, (_, i) => F('f' + i));
  const fiches = new Map(fichiers.slice(1).map((f) => ok(f.id)));
  const r = T.tauxFiches(fichiers, fiches);
  assert.equal(r.taux, 99.9);
  assert.ok(T.alerteTaux(r));
  const vide = T.tauxFiches([], new Map());
  assert.equal(vide.taux, null);
  assert.match(T.alerteTaux(vide), /aucun fichier lisible/);
  const plein = T.tauxFiches([F('A')], new Map([ok('A')]));
  assert.equal(plein.taux, 100);
  assert.equal(T.alerteTaux(plein), null);
});

test('COL2 : scan illisible compté à part (100 % possible) ; une quarantaine compte comme sans fiche (jamais retirée du compte)', () => {
  const r = T.tauxFiches([F('A'), F('S')], new Map([ok('A'), ['S', { id: 'S', erreur: 'illisible : texte vide' }]]));
  assert.equal(r.taux, 100);
  assert.equal(r.illisibles, 1);
  assert.equal(T.alerteTaux(r), null);
  const q = T.tauxFiches([F('A'), F('Q')], new Map([ok('A'), ['Q', { id: 'Q', erreur: 'quarantaine : trop gros (20 Mo)' }]]));
  assert.equal(q.taux, 50);
  assert.equal(q.illisibles, 0);
  assert.deepEqual(q.sans_fiche_liste, [{ nom: 'Q.pdf', dossier: 'FCI/2026', raison: 'quarantaine : trop gros (20 Mo)' }]);
  assert.ok(T.alerteTaux(q));
});

test('COL2 : jusqu’au 30/06, l’année précédente est mesurée avec l’année en cours', async () => {
  assert.deepEqual(T.anneesMesurees(undefined, '2027-06-30'), [2026, 2027]);
  assert.deepEqual(T.anneesMesurees('', '2027-07-01'), [2027]);
  assert.deepEqual(T.anneesMesurees(2025, '2027-03-01'), [2025]);
  const vus = [];
  const depot = depotMemoire([{ id: 'A', erreur: null }]);
  const r = await T.mesurerDomaine('jeton', { domaine: 'perso', depot, source: async (at, a) => { vus.push(a); return a === 2026 ? [F('A')] : [F('B')]; }, maintenant: () => '2027-03-01T02:00:00.000Z' });
  assert.deepEqual(vus, [2026, 2027]);
  assert.deepEqual(r.annees, [2026, 2027]);
  assert.equal(r.lisibles, 2);
  assert.equal(r.taux, 50);
});

test('COL2 : mesure de nuit d’un outil gardée dans qg_etat (pieces-taux:<outil>), liste des fichiers sans fiche bornée', async () => {
  const depot = depotMemoire([{ id: 'A', type_doc: 'releve', confiance: 0.9, erreur: null }]);
  const fichiers = [F('A'), ...Array.from({ length: 80 }, (_, i) => F('n' + i))];
  const r = await T.mesurerDomaine('jeton', { domaine: 'fci', an: 2026, depot, source: async () => fichiers, maintenant: () => '2026-12-06T03:00:00.000Z' });
  assert.equal(r.ok, false);
  assert.equal(r.sans_fiche, 80);
  assert.equal(r.sans_fiche_liste.length, T.MAX_LISTE, 'liste bornée, le nombre exact reste dit');
  const garde = depot.etat.get('pieces-taux:fci');
  assert.equal(garde.taux, r.taux);
  assert.equal(garde.mesure_le, '2026-12-06T03:00:00.000Z');
  assert.equal(garde.an, 2026);
  await assert.rejects(() => T.mesurerDomaine('jeton', { domaine: 'participations', depot, source: async () => [] }), /outil inconnu/);
});

test('COL2 : mesure impossible (base des fiches en panne) = erreur levée, jamais un taux inventé', async () => {
  const depot = depotMemoire([], { panne: 'base 503' });
  await assert.rejects(() => T.mesurerDomaine('jeton', { domaine: 'lmnp', an: 2026, depot, source: async () => [F('A')] }), /base 503/);
});

test('COL2 : lu pour etat_lmnp et etat_gestion ; sous 100 % = alerte avec la liste ; pas mesuré ou trop vieux = alerte', async () => {
  const etat = new Map([['pieces-taux:perso', { taux: 97.5, lisibles: 41, avec_fiche: 39, sans_fiche: 1, illisibles: 1, sans_fiche_liste: [{ nom: 'X.pdf', dossier: 'P', raison: 'jamais lu' }], illisibles_liste: [{ nom: 'S.jpg', dossier: 'P', raison: 'illisible : texte vide' }], mesure_le: '2026-12-06T03:00:00.000Z', an: 2026 }]]);
  // forme réelle d'etatLire (api/_souvenirs.js) : {} si absent, objet + _maj sinon
  const lire = async (k) => (etat.has(k) ? { ...etat.get(k), _maj: '2026-12-06T03:00:01Z' } : {});
  const maintenant = () => Date.parse('2026-12-06T09:00:00Z');
  const p = await T.lireTaux('perso', { lire, maintenant });
  assert.equal(p.taux, 97.5);
  assert.match(p.alerte, /1 fichier lisible sans fiche/);
  assert.deepEqual(p.sans_fiche_liste, [{ nom: 'X.pdf', dossier: 'P', raison: 'jamais lu' }]);
  assert.deepEqual(p.illisibles_liste, [{ nom: 'S.jpg', dossier: 'P', raison: 'illisible : texte vide' }]);
  assert.ok(!('_maj' in p));
  const absent = await T.lireTaux('lmnp', { lire, maintenant });
  assert.equal(absent.taux, null);
  assert.match(absent.alerte, /pas encore mesuré/);
  const vieux = await T.lireTaux('perso', { lire, maintenant: () => Date.parse('2026-12-08T09:00:00Z') });
  assert.match(vieux.alerte, /plus de 36 h/);
  const panne = await T.lireTaux('perso', { lire: async () => { throw new Error('base 500'); } });
  assert.equal(panne.taux, null);
  assert.match(panne.alerte, /illisible.*base 500/);
  assert.equal(await T.lireTaux('participations', { lire }), null, 'participations : pas de fiches suivies');
});

test('COL2 : etat_lmnp et etat_gestion montrent le taux ; le robot de nuit le mesure pour les 4 outils', () => {
  const outils = readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  const lmnp = outils.slice(outils.indexOf("name: 'etat_lmnp'"), outils.indexOf("name: 'etat_gestion'"));
  const gestion = outils.slice(outils.indexOf("name: 'etat_gestion'"), outils.indexOf("name: 'decider_gestion'"));
  assert.match(lmnp, /lireTaux\('lmnp'\)/);
  assert.match(lmnp, /fiches_pieces: fp/);
  assert.match(gestion, /lireTaux\(a\.societe\)/);
  assert.match(gestion, /fiches_pieces: fp/);
  assert.ok(readFileSync(new URL('../api/_home_ops.js', import.meta.url), 'utf8').includes("'pieces-taux'"));
  const yml = readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8');
  assert.match(yml, /op=pieces-taux&domaine=\$D/);
  assert.match(yml, /for D in lmnp fci chelsy perso/);
});

test('08/12 : illisible qui attend le robot GitHub = sans fiche (pas de faux 100 %)', () => {
  const r = T.tauxFiches([F('A'), F('L')], new Map([ok('A'), ['L', { id: 'L', erreur: 'illisible : texte vide (lecture lente : autre lecteur, robot GitHub)' }]]));
  assert.equal(r.illisibles, 0);
  assert.equal(r.sans_fiche, 1);
});
