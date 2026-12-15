// D63 (09/12/2026, demande de Franck validée) : chaque tâche de l'onglet Agenda de /compta dit qui la fait
// (« l'appli s'en charge », « à faire avec toi », « à toi », « pas encore automatique »). Règles dans config/calendrier.json › quiFait,
// lues par api/_compta_etat.js › calendrierDe ; « l'appli s'en charge » cite un fichier de code qui existe ; « à toi » = signer, payer,
// déposer (signature) ou taper un code seulement ; sans règle = « à vérifier », jamais deviné.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const RACINE = new URL('..', import.meta.url).pathname;
const CAL = JSON.parse(readFileSync(new URL('../config/calendrier.json', import.meta.url), 'utf8'));
const QF = CAL.quiFait;
require('../public/compta-ui.js');
require('../public/compta-agenda.js');
const ui = globalThis.ComptaUI;
const agenda = globalThis.ComptaVues.agenda;
const texte = (h) => h.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

// Toutes les règles (tâches, papiers par collecte, échéances par id et par obligation), avec leur « préparation ».
const regles = () => {
  const L = [];
  const ajoute = (ou, r) => { if (!r) return; L.push([ou, r]); if (r.prepare) L.push([ou + ' › prepare', r.prepare]); };
  for (const [k, r] of Object.entries(QF.taches)) if (k !== 'papiers') ajoute('taches.' + k, r);
  for (const [k, r] of Object.entries(QF.taches.papiers.parCollecte)) ajoute('papiers.' + k, r);
  for (const [k, r] of Object.entries(QF.parId)) ajoute('parId.' + k, r);
  for (const [k, r] of Object.entries(QF.parObligation)) ajoute('parObligation.' + k, r);
  return L;
};

test('D63 : chaque règle a un « qui le fait » connu et un libellé dans les réglages', () => {
  for (const [ou, r] of regles()) {
    assert.ok(['appli', 'avecToi', 'toi', 'pasAuto'].includes(r.faitPar), `${ou} : faitPar « ${r.faitPar} »`);
    assert.ok(QF.libelles[r.faitPar], `${ou} : libellé absent`);
  }
  assert.ok(QF.libelles.aVerifier);
});

test('D63 : « l’appli s’en charge » et « à faire avec toi » citent un fichier de code qui existe (preuve)', () => {
  for (const [ou, r] of regles()) {
    if (r.faitPar !== 'appli' && r.faitPar !== 'avecToi') continue;
    assert.ok(r.preuve, `${ou} : preuve absente`);
    for (const f of String(r.preuve).split(/\s*,\s*/)) assert.ok(existsSync(RACINE + f), `${ou} : ${f} introuvable`);
  }
});

test('D63 : « à toi » seulement pour signer, payer, déposer, déclarer ou taper un code ; « à faire avec toi » et « pas encore automatique » disent pourquoi', () => {
  for (const [ou, r] of regles()) {
    if (r.faitPar === 'toi') assert.match(String(r.geste || ''), /sign|pay|dépos|déclar|code/i, ou);
    if (r.faitPar === 'avecToi' && !ou.includes('prepare')) assert.ok(r.raison, `${ou} : raison absente`);
    if (r.faitPar === 'pasAuto' && !ou.includes('prepare')) assert.ok(r.raison, `${ou} : raison absente`);
  }
});

test('D63 : chaque échéance du calendrier fiscal et chaque tâche de l’agenda a sa règle ; chaque collecte des catalogues aussi', () => {
  const idDe = (id) => Object.keys(QF.parId).find((k) => id.length === k.length + 5 && id.startsWith(k + '-'));
  for (const e of CAL.echeances) assert.ok(idDe(e.id) || QF.parObligation[e.obligation], `${e.id} : aucune règle`);
  for (const k of ['releves', 'papiers', 'justifier', 'entrees', 'pieces', 'nonlus', 'verifier', 'classer']) assert.ok(QF.taches[k], k);
  const pc = QF.taches.papiers.parCollecte;
  for (const f of ['lmnp.json', 'gestion.json']) {
    const vus = new Set(); JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'), (k, v) => { if (k === 'collecte' && typeof v === 'string') vus.add(v); return v; });
    for (const c of vus) assert.ok(pc[c] || (c.startsWith('robot:') && pc.robot) || (c.startsWith('pc:') && pc.pc), `${f} : collecte « ${c} » sans règle`);
  }
});

test('D63 : calendrierDe recopie la règle (par id « <clé>-AAAA » d’abord, puis par obligation) et les règles des tâches ; les autres lecteurs n’ont rien de plus', async () => {
  const { calendrierDe } = await import('../api/_compta_etat.js');
  const quiFait = { libelles: { toi: 'à toi' }, taches: { releves: { faitPar: 'avecToi' } }, parId: { revenus: { faitPar: 'toi', geste: 'signer' } }, parObligation: { cfe: { faitPar: 'toi', geste: 'payer' } } };
  const config = { CALENDRIER: { echeances: [], quiFait }, PERSO: {}, SOCIETES_TENUES: [], PRENOM: 'P' };
  const calendrier = { echeances: () => ({ echeances: [
    { id: 'revenus-2099', date: '2099-05-20', quoi: 'Revenus', qui: ['P'], etat: 'à venir' },
    { id: 'revenus-gerant-x-2099', date: '2099-05-20', quoi: 'Gérant', qui: ['P'], etat: 'à venir' },
    { id: 'cfe-2099', obligation: 'cfe', date: '2099-12-15', quoi: 'CFE', qui: ['P'], etat: 'à venir' }] }) };
  const r = await calendrierDe('perso', { config, calendrier, auj: '2098-01-01' });
  assert.deepEqual(r.calendrier.map((x) => x.quiFait || null), [{ faitPar: 'toi', geste: 'signer' }, null, { faitPar: 'toi', geste: 'payer' }]);
  assert.deepEqual(r.quiFait, { libelles: quiFait.libelles, taches: quiFait.taches });
  // sans bloc quiFait (autre personne) : rien d'ajouté
  const r2 = await calendrierDe('perso', { config: { ...config, CALENDRIER: { echeances: [] } }, calendrier, auj: '2098-01-01' });
  assert.equal(r2.quiFait, undefined); assert.ok(r2.calendrier.every((x) => !('quiFait' in x)));
  // le calendrier commun (Ma journée, /perso, agenda Mon QG) ne porte pas ce champ
  const { echeances } = await import('../api/_calendrier.js');
  assert.ok(echeances(CAL, '2026-12-09').echeances.every((x) => !('quiFait' in x)));
});

const D = {
  annee: 2026,
  manquants: [{ document: 'Facture robot', libelle: 'janv.', collecte: 'robot:zz', limite: '2099-01-10' }, { document: 'Papier perso', collecte: 'toi' }, { document: 'Sans collecte' }],
  banque: { comptesManquants: [{ compte: 'Banque A', mois: ['2026-02'] }], parStatut: { 'à justifier': 2 } },
};

test('D63 écran : sans règles reçues, aucun « qui le fait » (rien inventé)', () => {
  const t = texte(agenda({ id: 'lmnp' }, D, ui));
  assert.doesNotMatch(t, /toi \+ l’appli|pas encore automatique|à vérifier|Preuve/);
});

test('D63 écran : chaque tâche dit qui la fait, avec sa raison et sa preuve ; sans règle = « à vérifier »', () => {
  const photo = { quiFait: { libelles: QF.libelles, taches: QF.taches }, calendrier: [
    { date: '2099-05-04', quoi: 'Liasse', etat: 'à venir', confirmee: false, quiFait: QF.parId['liasse-lmnp'] },
    { date: '2099-06-01', quoi: 'Point perso', etat: 'à venir', confirmee: true }] };
  const h = agenda({ id: 'lmnp' }, { ...D, _photo: photo }, ui), t = texte(h);
  assert.match(t, /Ajouter 1 relevé du compte Banque A .*toi \+ l’appli : te connecter à la banque/);
  // C3 : le responsable reste sur chaque ligne (pastille), le détail (raison, preuve) est replié
  const lignes = h.split('class="ag2-it').slice(1);
  assert.ok(lignes.length >= 5);
  for (const l of lignes) assert.match(l, /<span class="ag2-qui[^"]*" data-qui>/, l.slice(0, 120));
  // D107 (K6) : UNE étiquette par tâche (« toi », « l'appli » ou « toi + l'appli »), jamais deux étiquettes séparées sur la même carte
  for (const l of lignes) assert.equal((l.match(/class="ag2-qui /g) || []).length, 1, l.slice(0, 120));
  assert.match(h, /data-tache="calendrier" data-date="2099-05-04"[\s\S]*?<span class="ag2-qui q-avecToi" data-qui>toi \+ l’appli<\/span>(?:<div class="ag2-acts">|<\/div>)/, 'liasse : toi (dépôt) + l’appli (préparation) = une seule étiquette');
  assert.doesNotMatch(h, /q-pasAuto|préparation : /);
  assert.match(h, /data-onglet="4">Voir ce qui est prêt/, 'D106 (G2) : ce que l’appli prépare mène au Bilan');
  assert.match(h, /<span class="ag2-qui q-aVerifier" data-qui>qui le fait : à vérifier<\/span>/);
  assert.match(t, /Preuve : pc\/factures\.mjs/);
  assert.match(t, /Facture robot · janv\. .*toi \+ l’appli \(pas trouvé par le robot des sites/);
  assert.match(t, /1 papier : pas encore automatique \(papier à retrouver toi-même/);
  assert.match(t, /1 papier : qui le fait : à vérifier/);
  assert.match(t, /Justifier 2 dépenses .*toi \+ l’appli .*Preuve : api\/_rapprochement\.js/);
  assert.match(t, /Liasse .*toi : déposer et signer la liasse sur impots\.gouv · préparation \(cases de la liasse et feuille de contrôle\) : l’appli Preuve : api\/_lmnp_liasse\.js, api\/_feuille\.js/);
  assert.match(t, /Point perso .*qui le fait : à vérifier/);
  // D106 (G2) : boutons sur chaque élément qui en a besoin (4 à déposer + la liasse que l'appli prépare), pas seulement le 1er ; « Point perso » : aucun
  assert.equal((h.match(/<div class="ag2-acts">/g) || []).length, 5, 'mêmes boutons pour un même type (D106), aides repliées (D103)');
  assert.equal((h.match(/<div class="ag2-how">/g) || []).length, 0, 'aucune aide dépliée (D103)');
});
