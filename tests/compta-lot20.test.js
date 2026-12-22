// Lot 20 (étape 6, 21/12/2026, demande du coordinateur) : tests écrits AVANT le code. Données fictives.
// Chaque ligne de banque « pièce attendue » (type piece) de l'année reçoit UN verdict, avec sa raison, rangé en base
// (base-verdicts:<an>, recalculé avec les liens) et rendu par chercher_base table banque :
//  - « reliee »    : au moins une pièce du domaine LMNP reliée à la ligne (base-liens), aucune d'un autre domaine ;
//  - « perso »     : seulement des pièces d'un autre domaine (perso, société) reliées à la ligne : dépense hors LMNP prouvée ;
//  - « annule »    : achat et remboursement du même marchand sur le même compte, au même montant, à 10 jours au plus, chacun
//                    l'unique contrepartie de l'autre, ni l'un ni l'autre reliés à une pièce, aucun des deux un virement ;
//  - « a-prouver » : sinon, avec la raison (pièce au montant non reliée et pourquoi, ou aucune pièce rangée au montant).
// « payé par un gérant » attend le lot 3 du plan (comptes rendus des gérants en faits) : aucun verdict de ce type n'est produit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jugerLignes, VERSION_VERDICTS, VERDICTS } from '../compta/preuves/verdicts.js';
import { rangerBanque, chercherBase } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';

const L = (id, date, montant, libelle, extra = {}) => ({ id, compte: 'banque1', date, montant, libelle, regle: 'r', type: 'piece', ...extra });
const P = (cle, domaine, date, montant, vendeur) => ({ cle, domaine, type: 'facture', vendeur, date, montant, montant_verifie: true });
const lien = (piece, ligne, regle = 'unique', raison = null) => ({ piece, ligne, regle: ligne ? regle : null, raison: ligne ? null : raison });
const un = (r, id) => r.verdicts.find((v) => v.ligne === id);

test('version et liste fermée des verdicts', () => {
  assert.equal(VERSION_VERDICTS, 'verdicts-4');
  assert.deepEqual(VERDICTS, ['reliee', 'perso', 'annule', 'a-prouver']);
});

test('seules les lignes « pièce attendue » et « lmnp » (lot A26c) sont jugées, une fois chacune', () => {
  const ls = [L('a', '2025-03-10', -1000, 'X'), L('b', '2025-03-10', -1000, 'Y', { type: 'lmnp' }), L('c', '2025-03-11', -500, 'Z', { type: 'perso' })];
  const r = jugerLignes(ls, [], []);
  assert.deepEqual(r.verdicts.map((v) => v.ligne), ['a', 'b']);
  assert.deepEqual(r.compte, { reliee: 0, perso: 0, annule: 0, 'a-prouver': 2 });
});

test('reliée : pièce LMNP liée ; perso : pièce d’un autre domaine seule ; mélange : à prouver', () => {
  const ls = [L('a', '2025-03-10', -1000, 'PRLV VENDEUR'), L('b', '2025-03-12', -2000, 'CARTE STATION'), L('c', '2025-03-14', -3000, 'CARTE MAGASIN')];
  const ps = [P('p1', 'lmnp', '2025-03-05', 1000, 'Vendeur'), P('p2', 'societe1', '2025-03-12', 2000, 'Station'),
    P('p3', 'lmnp', '2025-03-13', 1500, 'Magasin'), P('p4', 'perso', '2025-03-13', 1500, 'Magasin')];
  const r = jugerLignes(ls, [lien('p1', 'a'), lien('p2', 'b'), lien('p3', 'c', 'ref_paiement'), lien('p4', 'c', 'ref_paiement')], ps);
  assert.equal(un(r, 'a').verdict, 'reliee'); assert.deepEqual(un(r, 'a').pieces, ['p1']); assert.match(un(r, 'a').raison, /Vendeur.*2025-03-05/);
  assert.equal(un(r, 'b').verdict, 'perso'); assert.match(un(r, 'b').raison, /societe1/);
  assert.equal(un(r, 'c').verdict, 'a-prouver'); assert.match(un(r, 'c').raison, /domaines/);
});

test('annulé : achat puis remboursement du même marchand, même compte, même montant, ≤ 10 jours', () => {
  const ls = [L('d', '2025-06-08', -3166, 'CARTE X1 08/06 MARCHAND PAIEMENTS'), L('r', '2025-06-12', 3166, 'CARTE X1 REMBT 11/06 MARCHAND PAIEMENTS', { type: 'perso' })];
  const r = jugerLignes(ls, [], []);
  assert.equal(un(r, 'd').verdict, 'annule'); assert.match(un(r, 'd').raison, /rembours/i); assert.match(un(r, 'd').raison, /2025-06-12/);
  // remboursement à 11 jours, autre compte, autre marchand, remboursement AVANT l'achat : à prouver
  assert.equal(un(jugerLignes([ls[0], { ...ls[1], date: '2025-06-19' }], [], []), 'd').verdict, 'a-prouver');
  assert.equal(un(jugerLignes([ls[0], { ...ls[1], compte: 'banque2' }], [], []), 'd').verdict, 'a-prouver');
  assert.equal(un(jugerLignes([ls[0], { ...ls[1], libelle: 'CARTE X1 REMBT AUTRE BOUTIQUE' }], [], []), 'd').verdict, 'a-prouver');
  assert.equal(un(jugerLignes([ls[0], { ...ls[1], date: '2025-06-01' }], [], []), 'd').verdict, 'a-prouver');
  // relecture 1 (GRAVE) : un mot commun ne fait pas le même marchand ; compte non lu : jamais
  const ab = [L('x', '2025-06-08', -3166, 'CARTE X1 08/06 ALPHA PAIEMENTS'), L('y', '2025-06-12', 3166, 'CARTE X1 REMBT 11/06 BETA PAIEMENTS')];
  assert.equal(un(jugerLignes(ab, [], []), 'x').verdict, 'a-prouver');
  assert.equal(un(jugerLignes([L('x', '2025-06-08', -2000, 'CARTE BOULANGERIE LYON'), L('y', '2025-06-09', 2000, 'AVOIR CARTE PHARMACIE LYON')], [], []), 'x').verdict, 'a-prouver');
  assert.equal(un(jugerLignes(ls.map((l) => ({ ...l, compte: undefined })), [], []), 'd').verdict, 'a-prouver');
  // deux remboursements possibles : à prouver (jamais deviné)
  assert.equal(un(jugerLignes([...ls, L('r2', '2025-06-13', 3166, 'CARTE X1 REMBT MARCHAND PAIEMENTS')], [], []), 'd').verdict, 'a-prouver');
  // virements entre personnes : jamais « annulé »
  assert.equal(un(jugerLignes([L('v', '2025-06-08', -500, 'VIR INST VERS DUPONT'), L('w', '2025-06-09', 500, 'VIR RECU DUPONT')], [], []), 'v').verdict, 'a-prouver');
  // ligne déjà reliée à une pièce : le lien gagne
  assert.equal(un(jugerLignes(ls, [lien('p', 'd')], [P('p', 'lmnp', '2025-06-08', 3166, 'Marchand')]), 'd').verdict, 'reliee');
});

test('ligne « pièce attendue » illisible : verdict à prouver, jamais oubliée', () => {
  const r = jugerLignes([L('z', '2025-03-10', -20.5, 'X'), L('w', 'pas une date', -100, 'Y')], [], []);
  assert.deepEqual(r.verdicts.map((v) => [v.ligne, v.verdict, v.raison]), [['z', 'a-prouver', 'montant ou date de la ligne illisible'], ['w', 'a-prouver', 'montant ou date de la ligne illisible']]);
});

test('à prouver : raison de la pièce au montant non reliée, sinon « aucune pièce rangée au montant »', () => {
  const ls = [L('a', '2025-03-10', -4210, 'CARTE MAGASIN'), L('b', '2025-03-10', -999, 'CARTE AUTRE')];
  const ps = [P('p', 'lmnp', '2025-03-08', 4210, 'Magasin du coin')];
  const r = jugerLignes(ls, [lien('p', null, null, 'ambigu : 2 lignes')], ps);
  assert.equal(un(r, 'a').verdict, 'a-prouver'); assert.match(un(r, 'a').raison, /Magasin du coin.*2025-03-08.*ambigu : 2 lignes/);
  assert.deepEqual(un(r, 'a').pieces, ['p']);
  assert.match(un(r, 'b').raison, /^aucune pièce rangée au montant/);
  // pièce au montant hors fenêtre : ne compte pas
  assert.match(un(jugerLignes([ls[0]], [lien('p', null, null, 'x')], [{ ...ps[0], date: '2024-11-01' }]), 'a').raison, /^aucune pièce/);
});

test('un crédit « pièce attendue » (remboursement) cherche un avoir au montant', () => {
  const r = jugerLignes([L('c', '2025-05-10', 2500, 'REMBOURSEMENT VENDEUR')], [lien('av', 'c')], [{ ...P('av', 'lmnp', '2025-05-02', -2500, 'Vendeur'), type: 'avoir' }]);
  assert.equal(un(r, 'c').verdict, 'reliee');
});

test('rangé en base avec les liens, rendu par chercher_base table banque (verdict, raison, compte des verdicts)', async () => {
  const d = depotMemoire();
  d.etat.set('base-pieces-index:lmnp:2025', { ids: ['F1'], nb: { F1: 1 } });
  d.etat.set('base-pieces:lmnp:2025:F1', { fichier: 'F1', nom: 'f.pdf', pieces: [{ rang: 1, type: 'facture', vendeur: 'Vendeur Test', date: '2025-03-05', montant: 1000, montant_verifie: true }] });
  const lignes = [L('a', '2025-03-10', -1000, 'PRLV VENDEUR TEST'), L('b', '2025-03-11', -777, 'CARTE INCONNUE'), L('c', '2025-03-12', -50, 'FRAIS', { type: 'lmnp' })];
  const r = await rangerBanque({ an: 2025, lignes }, { depot: d, porte: async () => {}, maintenant: () => 'le' });
  assert.equal(r.ok, true);
  // lot A26c : la ligne « lmnp » c est jugée aussi (aucune pièce : à prouver)
  assert.deepEqual(r.verdicts, { reliee: 1, perso: 0, annule: 0, 'a-prouver': 2 });
  const v = d.etat.get('base-verdicts:2025');
  assert.equal(v.version, 'verdicts-4'); assert.equal(v.maj, 'le'); assert.equal(v.verdicts.length, 3);
  const c = await chercherBase({ table: 'banque', an: 2025, type: 'piece' }, { depot: d });
  assert.equal(c.nombre, 2);
  assert.equal(c.lignes.find((x) => x.id === 'a').verdict, 'reliee');
  assert.match(c.lignes.find((x) => x.id === 'b').raison, /aucune pièce/);
  assert.deepEqual(c.compte_verdicts, { reliee: 1, perso: 0, annule: 0, 'a-prouver': 1 });
  const seul = await chercherBase({ table: 'banque', an: 2025, verdict: 'a-prouver' }, { depot: d });
  assert.deepEqual(seul.lignes.map((x) => x.id), ['b', 'c']); // lot A26c : la ligne « lmnp » c a son verdict
  assert.match((await chercherBase({ table: 'banque', an: 2025, verdict: 'faux' }, { depot: d })).erreur, /verdict/);
  // verdicts calculés avant les derniers liens : non rendus, la réponse le dit
  d.etat.set('base-liens:2025', { ...d.etat.get('base-liens:2025'), maj: 'plus-tard' });
  const vieux = await chercherBase({ table: 'banque', an: 2025, type: 'piece' }, { depot: d });
  assert.equal(vieux.lignes.find((x) => x.id === 'a').verdict, undefined); assert.match(vieux.note_verdicts, /à vérifier/);
  d.etat.set('base-liens:2025', { ...d.etat.get('base-liens:2025'), maj: 'le' });
  // relecture 2 (GRAVE) : noter_pieces recalcule liens et verdicts sans toucher la banque : verdicts toujours rendus
  const { recalculerLiens } = await import('../api/_compta_base.js');
  await recalculerLiens(d, 2025, 'apres-noter');
  const apres = await chercherBase({ table: 'banque', an: 2025, type: 'piece' }, { depot: d });
  assert.equal(apres.lignes.find((x) => x.id === 'a').verdict, 'reliee'); assert.equal(apres.note_verdicts, undefined);
  // lot A26c : une ligne « lmnp » a aussi son verdict
  assert.equal((await chercherBase({ table: 'banque', an: 2025, type: 'lmnp' }, { depot: d })).lignes[0].verdict, 'a-prouver');
});

test('outil chercher_base : filtre verdict = liste fermée du juge', async () => {
  const { readFileSync } = await import('node:fs');
  const t = readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  assert.ok(t.includes(`verdict: { type: 'string', enum: ${JSON.stringify(VERDICTS).replace(/"/g, "'").replace(/,/g, ', ')} }`));
});
