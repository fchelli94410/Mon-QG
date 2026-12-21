// Action 16 du plan (21/12/2026, ordre de l'utilisateur) : RÈGLE DE REPLI PRUDENT, sans jugement. Tests écrits AVANT le code.
// Une ligne de banque de l'exercice qui n'est pas tranchée par une règle ET une pièce (statut « à prouver », « pièce attendue »,
// ou ligne du journal sans classement) : dépense (débit) = NON déduite ; recette (crédit) = COMPTÉE. Chaque ligne en repli est
// listée avec sa raison ; compteurs (lignes, dépenses, recettes, centimes) dans le jeu « classement » et dans le journal du robot.
// Données INVENTÉES (dépôt public) : comptes, libellés, montants et règles fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jeuClassement, messageJeu, COLONNES, REGLE_REPLI } from '../compta/faits/classement.js';

const CFG = { version: 'essai', regles: [
  { id: 'r-eau', sens: 'debit', libelle: '^PRLV EAU', categorie: { type: 'lmnp', compte: '606100', bien: 'biena' }, source: 'essai' },
  { id: 'r-achat', sens: 'debit', libelle: '^CB MAGASIN', categorie: { type: 'piece' }, source: 'essai' }
] };
const J = [
  { compte: 'BQ1', releve: 'e1', rang: 1, date: '2025-02-10', montant: -2500, libelle: 'PRLV EAU FICTIVE' }, // inventé
  { compte: 'BQ1', releve: 'e1', rang: 2, date: '2025-02-11', montant: -4200, libelle: 'CB MAGASIN FICTIF' }, // inventé
  { compte: 'BQ1', releve: 'e1', rang: 3, date: '2025-02-12', montant: -700, libelle: 'LIBELLE INCONNU' }, // inventé
  { compte: 'BQ1', releve: 'e1', rang: 4, date: '2025-02-13', montant: 9100, libelle: 'VIR RECU INCONNU' }, // inventé
  { compte: 'BQ1', releve: 'e1', rang: 5, date: '2025-02-14', montant: -300, libelle: 'PRLV OUBLIE' } // inventé ; jamais envoyé
];
const envoi = (/** @type {any} */ l, /** @type {any} */ k) => ({ id: `${l.compte}|${l.releve}|${l.rang}#0`, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, ...k });
const ROBOT = [
  envoi(J[0], { regle: 'r-eau', type: 'lmnp', pcg: '606100', bien: 'biena' }),
  envoi(J[1], { regle: 'r-achat', type: 'piece', pcg: null, bien: null }),
  envoi(J[2], { regle: null, type: null, pcg: null, bien: null }),
  envoi(J[3], { regle: null, type: null, pcg: null, bien: null })
];
const calcul = () => jeuClassement(2025, { lignes: ROBOT, journal: J, cfg: CFG, sources: [] }, new Date('2025-12-20T10:00:00.000Z'));

test('repli : dépense sans pièce ni règle = non déduite ; recette sans pièce = comptée ; ligne classée par une règle = aucun repli', () => {
  const j = calcul().jeu[1];
  assert.ok(COLONNES.includes('repli'));
  const r = Object.fromEntries(j.lignes.map((/** @type {any} */ l) => [l.id, l.repli]));
  assert.equal(r['BQ1|e1|1#0'], null);
  assert.equal(r['BQ1|e1|2#0'], 'depense-non-deduite'); // pièce attendue, pas encore tranchée
  assert.equal(r['BQ1|e1|3#0'], 'depense-non-deduite'); // aucune règle
  assert.equal(r['BQ1|e1|4#0'], 'recette-comptee'); // aucune règle, crédit
  assert.equal(j.regle_repli, REGLE_REPLI);
  assert.match(REGLE_REPLI, /non déduite/); assert.match(REGLE_REPLI, /comptée/);
});

test('repli : chaque ligne listée avec sa raison, ligne du journal sans classement comprise ; compteurs et centimes', () => {
  const { jeu, fin } = calcul();
  const j = jeu[1];
  assert.deepEqual(j.repli.map((/** @type {any} */ x) => [x.ligne, x.repli]), [
    ['BQ1|e1|2#0', 'depense-non-deduite'], ['BQ1|e1|3#0', 'depense-non-deduite'], ['BQ1|e1|4#0', 'recette-comptee'], ['BQ1|e1|5', 'depense-non-deduite']]);
  for (const x of j.repli) assert.ok(typeof x.raison === 'string' && x.raison.length > 5, x.ligne);
  assert.match(j.repli[0].raison, /pièce attendue/);
  assert.match(j.repli[3].raison, /sans classement/);
  assert.equal(j.compteurs.repli_lignes, 4);
  assert.equal(j.compteurs.repli_depenses_non_deduites, 3);
  assert.equal(j.compteurs.repli_recettes_comptees, 1);
  assert.equal(j.compteurs.repli_depenses_centimes, -5200);
  assert.equal(j.compteurs.repli_recettes_centimes, 9100);
  assert.equal(fin[1].repli_lignes, 4);
});

test('repli : compteur affiché dans le journal du robot « Classement »', () => {
  const c = { ecrites: 1, lignes: 4, a_prouver: 2, sans_classement: 1, pieces_attendues: 1, repli_lignes: 4, repli_depenses_non_deduites: 3, repli_recettes_comptees: 1, repli_a_verifier: 0, complet: false };
  const m = messageJeu({ ok: true, classement: c }, (s) => s);
  assert.match(/** @type {any} */ (m).texte, /4 ligne\(s\) en repli prudent \(3 dépense\(s\) non déduite\(s\), 1 recette\(s\) comptée\(s\), 0 envoi\(s\) à vérifier/);
});

test('repli : sens et montant lus sur le journal de banque, jamais sur l\'envoi du robot (relecture A-0, G2)', () => {
  const journal = [{ compte: 'BQ1', releve: 'e9', rang: 1, date: '2025-05-02', montant: 4200, libelle: 'VIR RECU FICTIF' }, // inventé
    { compte: 'BQ1', releve: 'e9', rang: 2, date: '2025-05-03', montant: -6000, libelle: 'CB CARTE FICTIVE' }]; // inventé
  const lignes = [
    { id: 'BQ1|e9|1#0', compte: 'BQ1', date: '2025-05-02', montant: -4200, libelle: 'VIR RECU FICTIF', regle: null, type: null, pcg: null, bien: null }, // inventé : signe faux
    { id: 'BQ1|e9|2#1', compte: 'BQ1', date: '2025-05-03', montant: -1000, libelle: 'CB CARTE FICTIVE', regle: null, type: null, pcg: null, bien: null }, // inventé : parts ≠ ligne
    { id: 'BQ1|e9|2#2', compte: 'BQ1', date: '2025-05-03', montant: -2000, libelle: 'CB CARTE FICTIVE', regle: null, type: null, pcg: null, bien: null }, // inventé
    { id: 'BQ1|e9|9#0', compte: 'BQ1', date: '2025-05-04', montant: 99900, libelle: 'ABSENTE', regle: null, type: null, pcg: null, bien: null }, // inventé
    { id: 'BQ1|e9|9#0', compte: 'BQ1', date: '2025-05-04', montant: 99900, libelle: 'ABSENTE', regle: null, type: null, pcg: null, bien: null } // inventé
  ];
  const j = jeuClassement(2025, { lignes, journal, cfg: CFG, sources: [] }, new Date('2025-12-20T10:00:00.000Z')).jeu[1];
  assert.deepEqual(j.repli.map((/** @type {any} */ x) => [x.ligne, x.montant, x.repli]), [
    ['BQ1|e9|1', 4200, 'recette-comptee'], ['BQ1|e9|2', -6000, 'depense-non-deduite']]);
  assert.equal(j.compteurs.repli_recettes_centimes, 4200);
  assert.equal(j.compteurs.repli_depenses_centimes, -6000);
  assert.equal(j.compteurs.repli_a_verifier, 2);
  assert.deepEqual(j.repli_a_verifier.map((/** @type {any} */ x) => x.ligne), ['BQ1|e9|9#0', 'BQ1|e9|9#0']);
});

test('repli : « #0 » et « #1 » envoyés pour la même ligne du journal = une seule entrée, montant du journal, jamais classée en même temps (relecture A-0 G-A)', () => {
  const journal = [{ compte: 'BQ1', releve: 'e8', rang: 1, date: '2025-06-02', montant: -2500, libelle: 'PRLV EAU FICTIVE' }]; // inventé
  const l0 = { id: 'BQ1|e8|1#0', compte: 'BQ1', date: '2025-06-02', montant: -2500, libelle: 'PRLV EAU FICTIVE', regle: 'r-eau', type: 'lmnp', pcg: '606100', bien: 'biena' }; // inventé
  const j = jeuClassement(2025, { lignes: [l0, { ...l0, id: 'BQ1|e8|1#1' }], journal, cfg: CFG, sources: [] }, new Date('2025-12-20T10:00:00.000Z')).jeu[1];
  assert.ok(j.lignes.every((/** @type {any} */ l) => l.statut !== 'classee'));
  assert.deepEqual(j.repli.map((/** @type {any} */ x) => [x.ligne, x.montant]), [['BQ1|e8|1', -2500]]);
  assert.equal(j.compteurs.repli_depenses_centimes, -2500);
  assert.equal(j.compteurs.repli_depenses_non_deduites, 1);
});

test('repli : id sans numéro de part ou part en double dans le groupe = toute la ligne une fois en repli, aucune part classée (relecture A-0 G-1, M-1)', () => {
  const journal = [{ compte: 'BQ1', releve: 'e7', rang: 1, date: '2025-07-02', montant: 3000, libelle: 'VIR RECU FICTIF' }, // inventé
    { compte: 'BQ1', releve: 'e7', rang: 2, date: '2025-07-03', montant: 3000, libelle: 'VIR RECU FICTIF' }]; // inventé
  const k = { compte: 'BQ1', libelle: 'VIR RECU FICTIF', regle: null, type: null, pcg: null, bien: null };
  const lignes = [{ ...k, id: 'BQ1|e7|1', date: '2025-07-02', montant: 1000 }, { ...k, id: 'BQ1|e7|1#1', date: '2025-07-02', montant: 2000 }, // inventé
    { ...k, id: 'BQ1|e7|2#1', date: '2025-07-03', montant: 1000 }, { ...k, id: 'BQ1|e7|2#1', date: '2025-07-03', montant: 1000 }, { ...k, id: 'BQ1|e7|2#2', date: '2025-07-03', montant: 1000 }]; // inventé
  const cfg = { version: 'essai', regles: [{ id: 'r-vir', sens: 'credit', libelle: '^VIR RECU', categorie: { type: 'perso', raison: 'essai' }, source: 'essai' }] };
  const envoi = lignes.map((l) => ({ ...l, regle: 'r-vir', type: 'perso' }));
  const j = jeuClassement(2025, { lignes: envoi, journal, cfg, sources: [] }, new Date('2025-12-20T10:00:00.000Z')).jeu[1];
  assert.ok(j.lignes.every((/** @type {any} */ l) => l.statut !== 'classee'));
  assert.deepEqual(j.repli.map((/** @type {any} */ x) => [x.ligne, x.montant]), [['BQ1|e7|1', 3000], ['BQ1|e7|2', 3000]]);
  assert.equal(j.compteurs.repli_recettes_centimes, 6000);
});
