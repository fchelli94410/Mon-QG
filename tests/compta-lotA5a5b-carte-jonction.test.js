// Lot A-5a-5b (22/12/2026, action 23 : acquisitions LMNP) : fin du lot A-5a-5 (2 relectures « non »).
//  (G1) une carte à débit différé de N+1 n'apparaît au journal de banque que par sa ligne nette « Prlv Dépenses Carte X… » (débit, donc
//       jamais lue comme mouvement inverse) : un remboursement du vendeur compris dans ce net serait invisible. Extension N+1 d'un compte
//       REFUSÉE (date plafonnée au 31/12, raison écrite) dès qu'un relevé N+1 de ce compte porte un bloc carte (`cartes` du jeu « releves »)
//       ou une ligne de prélèvement ou de versement de carte (motif lu en config, le même que celui du lecteur des relevés en N).
//       Ventiler la carte de N+1 : lot suivant.
//  (F2) jonction N → N+1 : nouveau solde du dernier relevé de N = ancien solde du premier relevé de N+1 (même relevé dans les deux jeux :
//       mêmes soldes et mêmes dates), sinon aucune extension ; (F3) compte ouvert ou fermé pendant N+1 : aucune extension.
// Données inventées : aucun montant, nom ni compte réel (dépôt public) ; chaque montant porte la marque « inventé ». Tests vus en échec
// avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relevesJusquau } from '../compta/preuves/completude.js';
import { acquisitionsLmnp, controlerAcquisitions } from '../compta/preuves/acquisitions.js';
import { fec, lignes, pieces, liens, biens, par } from './aide-acquisitions.js';

const CFG = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8')).acquisitions;
const S = CFG.completude.releves.suivant;
const AN = 2025;
const FIN = 'fin d\'année non couverte';
const suivis = [{ id: 'cx', banque: 'BX', debut: '2025-01-01', fin: null, entites: ['LMNP'] }, { id: 'cy', banque: 'BY', debut: '2025-01-01', fin: null, entites: ['LMNP'] }];
const relN = (/** @type {string} */ c, /** @type {number} */ i, /** @type {string} */ au, nouveau = 0) => ({ doc: `doc:n-${c}-${i}:releves-2`, du: null, au, ancien: 0, nouveau }); // inventé
const jeuN = () => ({ complet: true, comptes: [
  { compte: 'cx', chaine: true, debut_couvert: true, fin_couverte: true, releves: [relN('cx', 0, '2025-06-30', 4), relN('cx', 1, '2025-12-31')] }, // inventé
  { compte: 'cy', chaine: true, debut_couvert: true, fin_couverte: true, releves: [relN('cy', 0, '2025-12-31')] }] });
const rel = (/** @type {string} */ sha, /** @type {string} */ du, /** @type {string} */ au, /** @type {number} */ operations, o = {}) => ({ doc: `doc:${sha}:releves-2`, du, au, ancien: 0, nouveau: 0, equilibre: true, operations, ...o }); // inventé
const c1 = (/** @type {string} */ compte, /** @type {any[]} */ releves, o = {}) => ({ compte, chaine: true, debut_couvert: true, fin_couverte: false, releves, cartes: [], ...o });
// jeu N+1 chaîné au 05/03 (cx) et au 10/03 (cy), aucun crédit : sans carte, f1 sort « prouvee » (lot A-5a-5)
const suivantOk = () => ({
  jeu: { complet: false, docs_sans_fait: 0, comptes: [c1('cx', [rel('ax', '2026-01-01', '2026-01-31', 1), rel('bx', '2026-02-01', '2026-03-05', 1)]), c1('cy', [rel('ay', '2026-01-01', '2026-03-10', 1)])],
    a_prouver: [{ compte: 'cx', doc: null, raison: FIN }, { compte: 'cy', doc: null, raison: FIN }] },
  journal: {
    ax: [{ rang: 1, date_op: '2026-01-03', montant: -700, libelle: 'VIR B' }], // inventé
    bx: [{ rang: 1, date_op: '2026-02-10', montant: -900, libelle: 'VIR C' }], // inventé
    ay: [{ rang: 1, date_op: '2026-01-15', montant: -40, libelle: 'CB D' }], // inventé
  },
});
/** bloc carte du jeu « releves » (compta/faits/releves.js › cartes) @param {string} doc */
const bloc = (doc) => ({ doc, bloc: 1, preleve_le: '2026-02-28', preleve: -300, achats: 2, somme_achats: -300, somme_egale: true, ligne_rang: 2 }); // inventé
/** cas reproduit par la relecture : bloc carte sur bx et sa ligne nette « Prlv Dépenses Carte X… » au journal */
const avecCarte = () => {
  const s = suivantOk();
  s.jeu.comptes[0].releves[1].operations = 2;
  s.journal.bx.push({ rang: 2, date_op: '2026-02-28', montant: -300, libelle: 'PRLV DEPENSES CARTE X1234 FEVRIER' }); // inventé
  /** @type {any} */ (s.jeu.comptes[0]).cartes = [bloc('doc:bx:releves-2')];
  return s;
};

test('A-5a-5b : motif des lignes de carte lu en config, le même que celui du lecteur des relevés en N', () => {
  assert.equal(typeof S.motif_ligne_carte, 'string');
  assert.equal(typeof S.motif_ligne_carte_drapeaux, 'string');
  const re = new RegExp(S.motif_ligne_carte, S.motif_ligne_carte_drapeaux);
  for (const f of ['../compta/faits/releves.js', '../compta/preuves/releves.js']) {
    assert.ok(readFileSync(new URL(f, import.meta.url), 'utf8').includes(`/${S.motif_ligne_carte}/${S.motif_ligne_carte_drapeaux}`), `${f} : même motif`);
  }
  assert.ok(re.test('PRLV DEPENSES CARTE X1234 FEVRIER') && re.test('Prlv Dépenses Carte X9') && re.test('VIREMENT CARTE X12'));
  assert.ok(!re.test('VIR C') && !re.test('CB D'));
  assert.equal(typeof S.regle, 'string');
  assert.ok(/carte/i.test(S.regle) && /jonction|ancien solde/i.test(S.regle), 'règle de config : carte et jonction écrites');
  assert.match(readFileSync(new URL('../compta/preuves/completude.js', import.meta.url), 'utf8'), /motif_ligne_carte/);
});

test('A-5a-5b : jeu N+1 sans carte, jonction juste = extension (contrôle du montage)', () => {
  const x = relevesJusquau(jeuN(), AN, suivis, suivantOk());
  assert.equal(x.date, '2026-03-05', x.raison_suivant);
  assert.equal(x.raison_suivant, null);
  assert.equal(relevesJusquau(jeuN(), AN, suivis, null).raison_suivant, 'aucun jeu « releves » de l\'exercice suivant lu');
});

test('A-5a-5b (G1) : cas reproduit — bloc carte + ligne « Prlv Dépenses Carte » en N+1 = date au 31/12, raison écrite', () => {
  const x = relevesJusquau(jeuN(), AN, suivis, avecCarte());
  assert.equal(x.date, '2025-12-31');
  assert.deepEqual(x.par_compte, { cx: '2025-12-31', cy: '2025-12-31' });
  assert.deepEqual(x.lignes_suivantes, []);
  assert.match(String(x.raison_suivant), /cx/);
  assert.match(String(x.raison_suivant), /carte/);
});

test('A-5a-5b (G1) : bloc carte seul, ligne de carte seule (prélèvement ou versement), cartes illisibles = extension refusée', () => {
  const casse = (/** @type {(s: any) => void} */ f) => { const s = suivantOk(); f(s); return s; };
  const cas = {
    'bloc carte seul': casse((s) => { s.jeu.comptes[1].cartes = [bloc('doc:ay:releves-2')]; }),
    'ligne de prélèvement seule': casse((s) => { s.journal.ay[0].libelle = 'Prlv Dépenses Carte X9876'; }),
    'ligne de versement de carte seule': casse((s) => { s.journal.ax[0] = { rang: 1, date_op: '2026-01-03', montant: 25, libelle: 'VIREMENT CARTE X55' }; }), // inventé
    'ligne de carte datée du 31/12 dans un relevé N+1': casse((s) => { s.jeu.comptes[0].releves[0].du = '2025-12-20'; s.journal.ax[0] = { rang: 1, date_op: '2025-12-31', montant: -5, libelle: 'PRLV DEPENSES CARTE X1' }; }), // inventé
    'cartes absent': casse((s) => { delete s.jeu.comptes[0].cartes; }),
    'cartes non tableau': casse((s) => { s.jeu.comptes[1].cartes = {}; }),
    'libellé non texte': casse((s) => { s.journal.ay[0].libelle = null; }),
  };
  for (const [nom, s] of Object.entries(cas)) {
    const x = relevesJusquau(jeuN(), AN, suivis, /** @type {any} */ (s));
    assert.equal(x.date, '2025-12-31', nom);
    assert.deepEqual(x.lignes_suivantes, [], nom);
    assert.ok(typeof x.raison_suivant === 'string' && x.raison_suivant.length > 0, nom);
  }
});

test('A-5a-5b (F2) : jonction des soldes N → N+1 contrôlée par compte', () => {
  const s = suivantOk();
  // ancien du premier relevé N+1 ≠ nouveau du dernier relevé N
  const j1 = jeuN(); j1.comptes[1].releves[0].nouveau = 12; // inventé
  let x = relevesJusquau(j1, AN, suivis, s);
  assert.equal(x.date, '2025-12-31');
  assert.match(String(x.raison_suivant), /cy/);
  assert.match(String(x.raison_suivant), /solde/);
  // soldes illisibles d'un côté ou de l'autre
  const j2 = jeuN(); /** @type {any} */ (j2.comptes[0].releves[1]).nouveau = null;
  assert.equal(relevesJusquau(j2, AN, suivis, s).date, '2025-12-31', 'nouveau N illisible');
  const s3 = suivantOk(); /** @type {any} */ (s3.jeu.comptes[1].releves[0]).ancien = '0';
  assert.equal(relevesJusquau(jeuN(), AN, suivis, s3).date, '2025-12-31', 'ancien N+1 illisible');
  // le dernier relevé N n'est pas le plus ancien « au » : le dernier est celui de plus grand « au » (ordre du tableau sans effet)
  const j4 = jeuN(); j4.comptes[0].releves.reverse();
  assert.equal(relevesJusquau(j4, AN, suivis, s).date, '2026-03-05');
  const j5 = jeuN(); j5.comptes[0].releves[1].nouveau = 4; // inventé : seul le relevé du 30/06 finit à 4
  assert.equal(relevesJusquau(j5, AN, suivis, s).date, '2025-12-31', 'jonction lue sur le DERNIER relevé de N');
  // le premier relevé N+1 est celui de plus petit « au »
  const s6 = suivantOk(); s6.jeu.comptes[0].releves.reverse(); /** @type {any} */ (s6.jeu.comptes[0].releves[0]).ancien = 9; // inventé : relevé de février
  assert.equal(relevesJusquau(jeuN(), AN, suivis, s6).date, '2026-03-05', 'ancien lu sur le PREMIER relevé de N+1');
});

test('A-5a-5b (F2) : même relevé à cheval dans les deux jeux = jonction par ce relevé (mêmes soldes, mêmes dates), sinon refus', () => {
  const s = suivantOk();
  const cheval = rel('ax', '2025-12-06', '2026-01-31', 1, { ancien: 3, nouveau: 0 }); // inventé
  s.jeu.comptes[0].releves[0] = cheval;
  const j = jeuN(); j.comptes[0].releves[1] = { doc: cheval.doc, du: '2025-12-06', au: '2026-01-31', ancien: 3, nouveau: 0 }; // inventé
  assert.equal(relevesJusquau(j, AN, suivis, s).date, '2026-03-05');
  const k = jeuN(); k.comptes[0].releves[1] = { doc: cheval.doc, du: '2025-12-06', au: '2026-01-31', ancien: 3, nouveau: 1 }; // inventé : soldes différents
  assert.equal(relevesJusquau(k, AN, suivis, s).date, '2025-12-31');
  const m = jeuN(); m.comptes[0].releves[1] = { doc: cheval.doc, du: '2025-12-07', au: '2026-01-31', ancien: 3, nouveau: 0 }; // inventé : dates différentes
  assert.equal(relevesJusquau(m, AN, suivis, s).date, '2025-12-31');
});

test('A-5a-5b (F3) : compte ouvert ou fermé pendant N+1 = aucune extension', () => {
  // ouvert le 01/01/N+1 : aucun relevé de N, donc aucune jonction
  const s2 = [...suivis, { id: 'cw', banque: 'BW', debut: '2026-01-01', fin: null, entites: ['LMNP'] }];
  const s = suivantOk();
  s.jeu.comptes.push(c1('cw', [rel('aw', '2026-01-01', '2026-03-31', 1)]));
  s.jeu.a_prouver.push({ compte: 'cw', doc: null, raison: FIN });
  /** @type {any} */ (s.journal).aw = [{ rang: 1, date_op: '2026-01-02', montant: -1, libelle: 'CB E' }]; // inventé
  const x = relevesJusquau(jeuN(), AN, s2, s);
  assert.equal(x.date, '2025-12-31');
  assert.match(String(x.raison_suivant), /cw/);
  // fermé pendant N+1 : le jeu N+1 pose « compte ouvert ou fermé en cours d'année » (compta/faits/releves.js), raison non permise
  const s3 = suivantOk();
  s3.jeu.a_prouver.push({ compte: 'cy', doc: null, raison: 'compte ouvert ou fermé en cours d\'année : solde au 31/12 pas encore codé' });
  assert.equal(relevesJusquau(jeuN(), AN, [suivis[0], { ...suivis[1], fin: '2026-02-28' }], s3).date, '2025-12-31');
});

// ---------- acquisitions : le cas reproduit ne sort plus « prouvee » ----------
const sansGerant = { biens: ['bx'], declarations: { bx: { sans_gerant: { source: 'pièce inventée', lu_le: '2026-12-22' } } } };
const preuves = (/** @type {any} */ suivant) => ({ releves: jeuN(), suivis, relevesSuivant: suivant, gerants: {}, sources: [], ...sansGerant, ouverture: {} });
const e0 = { an: AN, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, lignes, pieces, liens, lignesGerant: [] };

test('A-5a-5b (G1) : cas reproduit — jeu N+1 chaîné au 05/03 avec carte différée = relevés au 31/12, f1 non prouvée', () => {
  const ok = acquisitionsLmnp({ ...e0, preuves: preuves(suivantOk()) });
  assert.equal(ok.completude.releves, '2026-03-05');
  assert.equal(par(ok, 'f1').statut, 'prouvee', par(ok, 'f1').raisons.join());
  const r = acquisitionsLmnp({ ...e0, preuves: preuves(avecCarte()) });
  assert.equal(r.completude.releves, '2025-12-31');
  assert.notEqual(par(r, 'f1').statut, 'prouvee');
  assert.ok(par(r, 'f1').raisons.includes('releves-incomplets'), par(r, 'f1').raisons.join());
  assert.deepEqual(controlerAcquisitions(r, { ...e0, preuves: preuves(avecCarte()) }), []);
});
