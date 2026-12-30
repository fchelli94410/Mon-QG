// Lot frais-motif-1 (24/12/2026, fiche docs/lancements/LOT-frais-motif-1.json) : virement de la société au gérant sans motif imprimé ;
// le motif est lu sur la ligne d'en face, unique, du compte qui reçoit (réglage motif_en_face de la règle). Noms et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLONNES, jugerBanqueEntite, jeuBanqueEntite, reglesDe, controlerMotifsEnFace, MOTIF_EN_FACE, FORME_MOTIF, FORMES_MOTIF, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { RAISONS_FRAIS } from '../compta/faits/frais-entite.js';

const CFG = reglesDe('FCI');
const J = '2025-07-21', NU = '21.07 Virement Vir Inst vers dupont Sg | ¨';
const S = (id, montant, libelle = NU, date = J) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const F = (id, montant, suite, { date = J, compte = 'sg-courant', de = 'S.A.R.L. FCI', tete = 'VIR INST RE 570000000001' } = {}) => ({ id, compte, date, montant, libelle: `${tete} | DE: ${de}${suite ? ` | ${suite}` : ''}` });
const juge = (lignes, autres, frais = [], cfg = CFG) => { const j = jugerBanqueEntite({ an: 2025, lignes, autres, cfg, frais }); return { j, par: Object.fromEntries(j.lignes.map((l) => [l.id, l])) }; };
const change = (l) => l.regle === 'fci-notes-frais' && l.famille === 7 && l.type === 'piece';
const garde = (l) => l.regle === 'fci-gerant-perso' && l.famille === 11 && l.type === 'perso';
const un = (suite, o) => juge([S('a', -1000)], [F('f', 1000, suite, o)]).par.a; // inventé

test('motif en face : frais ou km avec le mois = note de frais, à prouver, compte en face et raison notés, libellé inchangé', () => {
  const l = un('DATE: 21/07/2025 09:05 | MOTIF: frais km juin 25 | REF: FKM0625');
  assert.ok(change(l)); assert.equal(l.statut, 'a-prouver'); assert.equal(l.en_face, 'sg-courant');
  assert.equal(l.raison, `${RAISONS_FRAIS.aucun}${MOTIF_EN_FACE} (sg-courant)${FORME_MOTIF}${FORMES_MOTIF['releve-km']}`); // lot FCI-32-frais-1 : forme lue sur le motif
  assert.equal(l.libelle, NU);
});

test('motif en face : formes réelles lues par le nom du champ, jamais par le rang ; MOTIF d\'abord, REF à défaut', () => {
  for (const m of ['MOTIF: frais juin juillet 2025', 'DATE: 21/07/2025 | REF: Frais Km Aout 2025', 'REF: frais km 0925', 'MOTIF: frais supp septembre 2025', 'MOTIF: frais KM octobre 25 | REF: frais KM octobre 25',
    'MOTIF: Frais Déplacement / restauration mars 2025', 'MOTIF: km et frais de déc25', 'MOTIF: frais juin et juillet 2025', 'MOTIF: frais km juin 25 / juillet 25', 'MOTIF:  | REF: frais août 2025', 'MOTIF: frais mai 25 | suite >>>'.replace(' | suite', ' | REF: x | suite')]) assert.ok(change(un(m)), m);
  assert.ok(change(un('MOTIF: frais km mai 25', { tete: 'VIR INST RE 57 | N° ADEME : FR000000_00XXXX' })), 'numéro avant DE');
  assert.ok(garde(un('MOTIF: loyer juin 25 | REF: frais juin 25')), 'le MOTIF rempli décide seul');
});

test('motif en face : sans motif, autre nature, code seul ou motif coupé = rien ne change, même raison qu\'avant', () => {
  const avant = un('DATE: 21/07/2025 11:27');
  assert.ok(garde(avant)); assert.match(avant.raison, /^nature non prouvée : virement au gérant/); assert.equal(avant.en_face, 'sg-courant');
  for (const m of ['MOTIF: loyer juin 25', 'MOTIF: pret juin 25', 'MOTIF: remboursement frais juin 25', 'MOTIF: frais de notaire juin 25', 'MOTIF: frais dossier 0625', 'MOTIF: frais apporteur mars 25', 'REF: FKM0625', 'MOTIF: frais 1500', 'MOTIF: frais 2025', 'MOTIF: frais',
    'MOTIF: fraisier juin 25', 'MOTIF: frais km juin 25 | et remboursement pret | REF: x', 'MOTIF: frais km juin 25 | juillet 25', 'MOTIF : loyer | REF: frais juin 25', 'MOTIF: | loyer | REF: frais juin 25', 'MOTIF: frais mai 25 loyer', 'MOTIF: frais sept 25 caution loyer', 'MOTIF: frais juin 25 et remboursement pret', 'MOTIF: frais mars 25 notaire acte', 'MOTIF: frais 1200', 'MOTIF: frais 1000 euros', 'MOTIF: frais juin 251', 'MOTIF: frais juin 25 1200', 'MOTIF: frais marsouin 25', 'MOTIF: frais km juin | suite >>>', 'REF: frais km juin 25 | Page 1 / 3 | DUPONT']) assert.deepEqual(un(m), avant, m);
});

test('motif en face : émetteur exact, même jour, compte du réglage', () => {
  const m = 'MOTIF: frais km juin 25';
  for (const o of [{ de: 'M. DUPONT JEAN' }, { de: 'S.A.R.L. FCI CONSEIL' }, { de: 'S.A.R.L. FCI | CONSEIL' }, { date: '2025-07-18' }, { date: '2025-07-22' }, { compte: 'ca-courant' }]) assert.ok(garde(un(m, o)), JSON.stringify(o));
  assert.ok(change(un(m, { de: 'SARL  FCI' })), 'points et espaces sans effet');
  assert.ok(garde(juge([S('a', -1000)], [{ id: 'f', compte: 'sg-courant', date: J, montant: 1000, libelle: 'VIR INST RE 57 | MOTIF: frais km juin 25' }]).par.a), 'émetteur non imprimé'); // inventé
  // même montant viré par le gérant à lui-même trois jours avant : la ligne du jour, de la société, gagne seule
  assert.ok(change(juge([S('a', -1000)], [F('x', 1000, m, { de: 'M. DUPONT JEAN', date: '2025-07-18' }), F('f', 1000, m)]).par.a)); // inventé
});

test('motif en face : lien unique des deux côtés, compté avec ou sans motif', () => {
  const m = 'MOTIF: frais km juin 25';
  let p = juge([S('a', -1000), S('b', -1000)], [F('f', 1000, m), F('g', 1000, m)]).par; // inventé
  assert.ok(garde(p.a) && garde(p.b), 'deux débits');
  p = juge([S('a', -1000)], [F('f', 1000, m), F('g', 1000, '', { de: 'M. DUPONT JEAN' })]).par; // inventé
  assert.ok(garde(p.a), 'deux lignes en face');
  p = juge([S('a', -1000), S('b', -1000, '21.07 Prlv Fournisseur Beta')], [F('f', 1000, m)]).par; // inventé
  assert.ok(garde(p.a), 'autre débit de même montant, autre règle');
  p = juge([S('a', -1000), S('b', -900)], [F('f', 1000, 'MOTIF: frais juin 25'), F('g', 900, m)], [{ cle: 'doc:n', forme: 'note', mois: ['2025-06'], total: 1000, aProuver: false }, { cle: 'doc:k', forme: 'releve-km', mois: ['2025-06'], total: 900, aProuver: false }]).par; // inventé
  assert.equal(p.a.preuve, 'doc:n'); assert.equal(p.b.preuve, 'doc:k'); // chacun son motif, forme et mois lus en face
  assert.equal(p.a.raison, `${RAISONS_FRAIS.note}${MOTIF_EN_FACE} (sg-courant)${FORME_MOTIF}${FORMES_MOTIF.note}`); // lot FCI-32-frais-1
  assert.equal(p.a.statut, 'a-prouver');
});

test('motif en face : virements rejetés et annulés le même jour ne comptent pas ; groupe ambigu = rien ne change', () => {
  const m = 'MOTIF: frais km juin 25', V = '21.07 Virement Vir Inst vers Alpha', A = '21.07 Annul. Vir Inst vers Alpha';
  let p = juge([S('v', -1000, V), S('w', -1000, V), S('y', 1000, A), S('z', 1000, A), S('a', -1000)], [F('f', 1000, m)]).par; // inventé
  assert.deepEqual([p.v, p.w, p.y, p.z].map((l) => l.statut), ['annulee', 'annulee', 'annulee', 'annulee']); assert.ok(change(p.a));
  p = juge([S('v', -1000, V), S('w', -1000, V), S('y', 1000, A), S('a', -1000)], [F('f', 1000, m)]).par; // inventé
  assert.ok(garde(p.a), 'un des deux rejetés : ambigu, compte dans l\'unicité');
  // un seul virement au gérant, deux annulations du même jour : groupe ambigu, jamais reclassé
  p = juge([S('a', -1000, '21.07 Virement Vir Inst vers dupont Sg'), S('y', 1000, '21.07 Annul. Vir Inst vers dupont Sg'), S('z', 1000, '21.07 Annul. Vir Inst vers dupont Sg')], [F('f', 1000, m)]).par; // inventé
  assert.equal(p.a.regle, 'fci-gerant-perso'); assert.equal(p.a.statut, 'a-prouver');
  // la ligne au gérant elle-même rejetée puis annulée : jamais reclassée
  p = juge([S('a', -1000, '21.07 Virement Vir Inst vers dupont Sg'), S('y', 1000, '21.07 Annul. Vir Inst vers dupont Sg')], [F('f', 1000, m)]).par; // inventé
  assert.equal(p.a.statut, 'annulee'); assert.equal(p.a.regle, 'fci-gerant-perso');
});

test('motif en face : la ligne utilisée ne sert plus à un autre virement ; crédit, motif déjà côté société et loyer inchangés', () => {
  const m = 'MOTIF: frais km juin 25';
  let p = juge([S('a', -1000), S('b', -1000, '23.07 Virement Vir Inst vers dupont Sg', '2025-07-23')], [F('f', 1000, m)]).par; // inventé
  assert.ok(change(p.a)); assert.ok(garde(p.b)); assert.equal(p.b.en_face, null);
  p = juge([S('c', 1000, '21.07 Virement Dupont Sg')], [F('f', -1000, m)]).par; // inventé
  assert.notEqual(p.c.regle, 'fci-notes-frais');
  const deja = [S('d', -1000, '21.07 Virement Web Utilisateur frais km juin 25 | frais km juin 25'), S('l', -800, '21.07 Virement Lyr Msel Fci')]; // inventé
  assert.deepEqual(juge(deja, [F('f', 1000, m), F('g', 800, m)]).par.d, juge(deja, []).par.d); // inventé
  assert.equal(juge(deja, [F('g', 800, m)]).par.l.regle, 'fci-loyer-bureau'); // inventé
});

test('motif en face : même document pour deux virements = partage ; document trouvé = plus « sans virement »', () => {
  const doc = [{ cle: 'doc:k', forme: 'releve-km', mois: ['2025-06'], total: 1000, aProuver: false }], m = 'MOTIF: frais km juin 25'; // inventé
  const autre = S('d', -1000, '30.06 Virement Web Utilisateur frais km juin 25', '2025-06-30'); // inventé
  const r = juge([autre, S('a', -1000)], [F('f', 1000, m)], doc); // inventé
  assert.equal(r.par.d.raison, RAISONS_FRAIS.partage); assert.equal(r.par.a.raison, `${RAISONS_FRAIS.partage}${MOTIF_EN_FACE} (sg-courant)${FORME_MOTIF}${FORMES_MOTIF['releve-km']}`); // lot FCI-32-frais-1
  assert.equal(juge([S('a', -1000)], [], doc).j.sansLigne.length, 1); // inventé
  assert.equal(juge([S('a', -1000)], [F('f', 1000, m)], doc).j.sansLigne.length, 0); // inventé
});

test('motif en face : relevé en face absent, société sans réglage, autres lignes : identiques', () => {
  assert.ok(garde(juge([S('a', -1000)], []).par.a)); // inventé
  const sans = { ...CFG, regles: CFG.regles.map((r) => { const { motif_en_face: _x, ...x } = r; return x; }) };
  const lignes = [S('a', -1000), S('b', -500, '21.07 Prlv URSSAF D\'ile De France'), S('c', -300, '21.07 Vir Inst vers Boost Invest')], autres = [F('f', 1000, 'MOTIF: frais km juin 25'), F('g', 300, 'MOTIF: frais km juin 25')]; // inventé
  const avant = juge(lignes, autres, [], sans).par, apres = juge(lignes, autres).par;
  assert.ok(garde(avant.a)); assert.deepEqual([apres.b, apres.c], [avant.b, avant.c]);
  assert.ok(!reglesDe('CHELSY').regles.some((r) => r.motif_en_face));
});

test('motif en face : réglage contrôlé, erreur nommée ; vrai réglage juste ; version montée', () => {
  assert.deepEqual(controlerMotifsEnFace(CFG), []); assert.deepEqual(controlerMotifsEnFace(reglesDe('CHELSY')), []);
  const bon = CFG.regles.find((r) => r.motif_en_face).motif_en_face;
  const avec = (x) => ({ ...CFG, regles: CFG.regles.map((r) => (r.motif_en_face ? { ...r, motif_en_face: { ...bon, ...x } } : r)) });
  for (const [x, re] of [[{ comptes: [] }, /comptes/], [{ emetteur: '' }, /émetteur/], [{ motif: '(' }, /motif/], [{ motif: '' }, /motif/], [{ regle: 'inconnue' }, /règle visée/], [{ regle: 'fci-gerant-perso' }, /règle visée/]]) {
    assert.match(controlerMotifsEnFace(avec(x)).join(), re); assert.throws(() => juge([S('a', -1000)], [], [], avec(x)), re); // inventé
  }
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19');
  const { jeu } = jeuBanqueEntite('FCI', 2025, { lignes: [S('a', -1000)], autres: [F('f', 1000, 'MOTIF: frais km juin 25')], releves: 'jeu:r' }, new Date('2026-12-24T12:00:00Z')); // inventé
  assert.match(jeu[1].regle, /motif lu sur la ligne d'en face/); assert.equal(jeu[1].compteurs['a-prouver'], 1);
});

test('motif en face : au journal, contrepartie des notes de frais au lieu du compte courant du gérant ; banque, résultat et équilibre inchangés', () => {
  const cfg = journalDe('FCI');
  const journal = (/** @type {any[]} */ autres) => {
    const lignes = juge([S('a', -1000)], autres).j.lignes.map((/** @type {any} */ l) => COLONNES.map((c) => l[c] ?? null)); // inventé
    return journalEntite({ an: 2025, cfg, classement: { colonnes: COLONNES, compteurs: { lignes: 1 }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null }).journal;
  };
  const avant = journal([]), apres = journal([F('f', 1000, 'MOTIF: frais km juin 25')]); // inventé
  const e = (/** @type {any} */ j) => j.ecritures.find((/** @type {any} */ x) => x.source === 'a').lignes;
  const banque = cfg.comptes['fci-ca-courant'], perso = cfg.contreparties['fci-gerant-perso'], note = cfg.contreparties['fci-notes-frais'];
  assert.notEqual(perso, note);
  assert.deepEqual(e(avant).map((/** @type {any} */ l) => [l.compte, l.debit, l.credit]), [[banque, 0, 1000], [perso, 1000, 0]]); // inventé
  assert.deepEqual(e(apres).map((/** @type {any} */ l) => [l.compte, l.debit, l.credit]), [[banque, 0, 1000], [note, 1000, 0]]); // inventé
  assert.equal(e(apres)[1].statut, 'a-prouver');
  assert.deepEqual(apres.balance[banque], avant.balance[banque]);
  assert.ok(![perso, note].some((c) => /^[67]/.test(c)), 'comptes de bilan : aucun effet sur le résultat');
});
