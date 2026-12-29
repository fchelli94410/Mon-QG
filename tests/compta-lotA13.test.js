// Lot A-13 (action 13 de la feuille de route, 22/12/2026) : factures de gérants reliées aux lignes des comptes rendus,
// avec un COMPTEUR avant/après (journal du robot Classement) et les RAISONS des pièces non reliées en LISTE FERMÉE
// (config/raisons-liens.json). Tests écrits AVANT le code. Données inventées (montants entiers en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { joindre } from '../compta/preuves/joindre.js';
import { relierGerants } from '../compta/preuves/gerants.js';
import { RAISONS, codeRaison, avecCodes, compterLiens, ligneCompteur } from '../compta/preuves/raisons.js';

const cfg = JSON.parse(readFileSync(new URL('../config/raisons-liens.json', import.meta.url), 'utf8'));
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const L = (id, date, montant, libelle) => ({ id, compte: 'banque1', date, montant, libelle, regle: 'r', type: 'piece' });
const P = (cle, date, montant, vendeur, extra = {}) => ({ cle, domaine: 'lmnp', type: 'facture', vendeur, date, montant, montant_verifie: true, bien: 'b1', ...extra });
const GL = (fait, montant, extra = {}) => ({ fait, bien: 'b1', periode: '2025-04', date: null, classe: 'depense', sens: 'debit', libelle: 'FACTURE ZORGLUB PLAQUE', montant, controlee: true, ...extra });

// un texte réel de joindre() par endroit où il pose une raison (forme recopiée de compta/preuves/joindre.js), avec son code
const EXEMPLES = [
  ['montant ou date manquant', 'montant-date-manquant'],
  ['montant non vérifié sur le texte', 'montant-non-verifie'],
  ['avoir au montant positif : signe incohérent', 'signe-incoherent'],
  ['dépense au montant négatif : signe incohérent', 'signe-incoherent'],
  ['contrat REF-ESSAI : période de plus de 366 jours', 'contrat-periode-trop-longue'],
  ['ambigu : contrat REF-ESSAI : une ligne visée par plusieurs contrats', 'ambigu-contrat-ligne-partagee'],
  ['contrat REF-ESSAI : aucune ligne portant la référence au montant d’une mensualité dans la période 2025-01-01 → 2025-12-31', 'contrat-aucune-ligne'],
  ['ambigu : contrat REF-ESSAI : 3 ligne(s) pour 2 mois : deux lignes dans un même mois, trop de lignes ou somme au-delà du montant de la pièce', 'ambigu-contrat-lignes'],
  ['référence de paiement : vendeur absent de config/classement.json › paiementsGroupes', 'ref-paiement-vendeur-non-configure'],
  ['ambigu : 2 lignes possibles pour la référence de paiement', 'ambigu-ref-paiement'],
  ['référence de paiement : aucune ligne du vendeur à la somme des pièces', 'ref-paiement-aucune-ligne'],
  ['prélèvement imprimé le 2025-03-05 : ligne visée aussi par une autre pièce', 'ambigu-prelevement-ligne-partagee'],
  ['prélèvement imprimé le 2025-03-05 : aucune ligne du vendeur à 12,00 € entre −2 et +4 jours', 'prelevement-aucune-ligne'],
  ['vendeur sans mot utilisable (3 lettres ou plus)', 'vendeur-sans-mot'],
  ['ambigu : une pièce du même vendeur au même montant, à la date de prélèvement imprimée, n’a pas sa ligne', 'ambigu-prelevement-voisin'],
  ['paiement attendu après la fin des lignes lues de l’année sur les comptes de ce vendeur (aucune ligne dans sa fenêtre −10/+60 jours)', 'paiement-apres-fin-lignes'],
  ['ambigu : 2 pièce(s) du vendeur au montant ; une ligne du vendeur au montant reste sans pièce hors de la période du groupe', 'ambigu-ligne-hors-periode'],
  ['ambigu : ligne candidate pour plusieurs vendeurs ou montants', 'ambigu-ligne-plusieurs-groupes'],
  ['aucune ligne au montant dans la fenêtre de dates', 'aucune-ligne-au-montant'],
  ['document sans demande de paiement (devis, attestation ou tableau de prêt)', 'document-sans-demande-de-paiement'], // lot A-15
  ['fenêtre de paiement au-delà de la dernière ligne lue de l’année', 'fenetre-au-dela-des-lignes'], // lot A-15
  ['commission retenue par la plateforme sur ses versements : aucun paiement séparé en banque', 'commission-retenue-sur-versements'], // lot A-15
  ['vendeur absent du libellé des lignes au montant', 'vendeur-absent-libelle'],
  ['lignes du vendeur au montant déjà prises par d’autres pièces', 'lignes-deja-prises'],
  ['ambigu : 2 pièce(s) du vendeur au montant pour 3 ligne(s) candidate(s) sur la période ; 2 ligne(s) dans la fenêtre −10/+35 jours de la pièce', 'ambigu-mensuel'],
  ['ambigu : 2 pièce(s) du vendeur au montant pour 1 ligne(s) candidate(s) sur la période', 'ambigu-nombre-lignes'],
  ['paiement trouvé trop tard : plus de 10 jours après la pièce, délai de ce vendeur (ou d’une pièce du même vendeur au même montant)', 'paiement-trop-tardif'], // lot liens-2026-2
  ['ambigu : une paire pièce ↔ ligne (dans l’ordre des dates) sort de la fenêtre −10/+60 jours (+90 pour un avis d’impôt) de sa pièce', 'ambigu-paire-hors-fenetre']
];

test('A-13 : config/raisons-liens.json : liste fermée, codes courts en kebab-case, libellés écrits, aucun code fourre-tout', () => {
  assert.ok(cfg._source && cfg._source.length > 40);
  assert.deepEqual(RAISONS, cfg.raisons);
  for (const [k, v] of Object.entries(cfg.raisons)) {
    assert.match(k, /^[a-z]+(?:-[a-z]+)*$/, k);
    assert.ok(typeof v === 'string' && v.length >= 10, k);
  }
  assert.ok(!Object.keys(cfg.raisons).some((k) => /^(autre|divers|inconnu)/.test(k)));
});

test('A-13 : chaque texte de raison de joindre() a son code ; chaque code de la liste est produit (fermée dans les deux sens)', () => {
  for (const [t, c] of EXEMPLES) assert.equal(codeRaison(t), c, t);
  assert.deepEqual([...new Set(EXEMPLES.map((x) => x[1]))].sort(), Object.keys(cfg.raisons).sort());
});

test('A-13 : joindre.js pose ses raisons en 19 endroits et gerants.js n’en pose aucune (nouvel endroit = nouveau code à ajouter ici)', () => {
  assert.equal((src('compta/preuves/joindre.js').match(/sans\(p, /g) || []).length, 19);
  const r = [...src('compta/preuves/gerants.js').matchAll(/raison: ([^,}]+)/g)].map((m) => m[1].trim());
  assert.ok(r.length > 0 && r.every((x) => x === 'null'), r.join(' / '));
});

test('A-13 : texte de raison inconnu = erreur levée ; code absent de la config = erreur levée ; lien relié = raison_code null', () => {
  assert.throws(() => codeRaison('raison jamais écrite'), /raison sans code/);
  assert.throws(() => codeRaison('montant non vérifié sur le texte', { 'montant-date-manquant': 'x' }), /hors de config\/raisons-liens\.json/);
  assert.throws(() => avecCodes([{ piece: 'p', ligne: null, regle: null, raison: 'raison jamais écrite' }]), /raison sans code/);
  assert.throws(() => avecCodes([{ piece: 'p', ligne: null, regle: null, raison: null }]), /sans raison/);
  const [r] = avecCodes([{ piece: 'p', ligne: 'l1', regle: 'unique', raison: null }]);
  assert.equal(r.raison_code, null);
  const [g] = avecCodes([{ piece: 'p', ligne: null, gerant: { source: 'g1', faits: ['f1'] }, regle: 'gerant-1:ligne', raison: null }]);
  assert.equal(g.raison_code, null);
});

test('A-13 : raisons produites par joindre() sur des cas inventés : toutes codées par la liste, texte gardé', () => {
  const ps = [
    P('sansdate', null, 1200, 'Vendeur Essai'), // inventé
    P('nonverif', '2025-03-01', 1200, 'Vendeur Essai', { montant_verifie: false }), // inventé
    P('avoir', '2025-03-01', 1200, 'Vendeur Essai', { type: 'avoir' }), // inventé
    P('depneg', '2025-03-01', -1200, 'Vendeur Essai'), // inventé
    P('rien', '2025-03-01', 3300, 'Vendeur Essai'), // inventé
    P('absent', '2025-05-01', 4400, 'Vendeur Essai'), // inventé
    P('court', '2025-05-01', 5500, 'AB'), // inventé
    P('d1', '2025-06-01', 6600, 'Vendeur Double'), // inventé
    P('d2', '2025-06-03', 6600, 'Vendeur Double'), // inventé
    P('ref1', '2025-07-01', 1000, 'Boutique Essai', { ref_paiement: 'REF-X' }), // inventé
    P('ref2', '2025-07-02', 2000, 'Boutique Essai', { ref_paiement: 'REF-X' }), // inventé
    P('pre', '2025-08-01', 7700, 'Vendeur Prelev', { preleve_le: '2025-08-05' }) // inventé
  ];
  const ls = [L('l1', '2025-05-10', -4400, 'CB AUTRE MAGASIN'), L('l2', '2025-06-05', -6600, 'PRLV VENDEUR DOUBLE'), L('l9', '2025-12-31', -100, 'X')]; // inventé
  const r = avecCodes(joindre(ps, ls));
  const code = Object.fromEntries(r.map((x) => [x.piece, x.raison_code]));
  assert.deepEqual(code, {
    sansdate: 'montant-date-manquant', nonverif: 'montant-non-verifie', avoir: 'signe-incoherent', depneg: 'signe-incoherent',
    rien: 'aucune-ligne-au-montant', absent: 'vendeur-absent-libelle', court: 'vendeur-sans-mot', d1: 'ambigu-nombre-lignes', d2: 'ambigu-nombre-lignes',
    ref1: 'ref-paiement-vendeur-non-configure', ref2: 'ref-paiement-vendeur-non-configure', pre: 'prelevement-aucune-ligne'
  });
  for (const x of r) { assert.ok(x.raison_code in cfg.raisons, x.piece); assert.equal(typeof x.raison, 'string'); }
});

// jeu inventé : p1 payée en banque (joindre), p2 et p3 sans ligne de banque ; le gérant paie p2 (une ligne de son compte rendu)
const piecesJeu = [
  P('p1', '2025-03-04', 4200, 'Fournisseur Essai'), // inventé
  P('p2', '2025-04-08', 41200, 'Zorglub Peinture'), // inventé
  P('p3', '2025-04-20', 9900, 'Vendeur Seul') // inventé
];
const lignesJeu = [L('b1', '2025-03-10', -4200, 'PRLV FOURNISSEUR ESSAI'), L('b9', '2025-12-31', -100, 'X')]; // inventé (b9 : lignes lues jusqu'à la fin de l'année)

test('A-13 : compteur : un gérant relie une pièce que joindre ne reliait pas ; avant 1, après 2 ; raisons comptées par code', () => {
  const avant = avecCodes(joindre(piecesJeu, lignesJeu));
  const apres = avecCodes(relierGerants({ pieces: piecesJeu, liens: avant, gerants: [{ source: 'g1', complet: true, lignes: [GL('f1', 41200)] }] })); // inventé
  assert.equal(apres.find((x) => x.piece === 'p2').raison_code, null);
  assert.deepEqual(compterLiens(avant, apres), { reliees_avant_gerants: 1, reliees_apres_gerants: 2, raisons: { 'aucune-ligne-au-montant': 1 } });
});

test('A-13 : ligne du journal : « gérants : X reliée(s) avant, Y après ; raisons : code ×n | … » (plus fréquent d’abord), sans montant', () => {
  assert.equal(ligneCompteur({ reliees_avant_gerants: 1, reliees_apres_gerants: 3, raisons: { 'vendeur-absent-libelle': 1, 'aucune-ligne-au-montant': 4, 'ambigu-mensuel': 1 } }),
    'gérants : 1 reliée(s) avant, 3 après ; raisons : aucune-ligne-au-montant ×4 | ambigu-mensuel ×1 | vendeur-absent-libelle ×1');
  assert.equal(ligneCompteur({ reliees_avant_gerants: 0, reliees_apres_gerants: 0, raisons: {} }), 'gérants : 0 reliée(s) avant, 0 après ; raisons : aucune');
  assert.equal(ligneCompteur(undefined), 'gérants : compteur absent de la réponse de la base');
});

test('A-13 : robot Classement : la ligne du compteur est écrite au journal après la ligne « base : … »', () => {
  const s = src('compta/preuves/classement.mjs');
  assert.match(s, /import \{ ligneCompteur \} from '\.\/raisons\.js';/);
  const i = s.indexOf('`base : ${bb.lignes} lignes rangées'), j = s.indexOf('if (bb.ok) console.log(ligneCompteur(bb.compteur));');
  assert.ok(i > 0 && j > i, 'ligne du compteur après la ligne base');
});

test('A-13 : branché au recalcul des liens : base-liens porte le compteur et les raison_code ; la réponse du robot aussi', async () => {
  const { rangerBanque } = await import('../api/_compta_base.js');
  const { depotMemoire } = await import('../api/_pieces.js');
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js');
  const { createRequire } = await import('node:module');
  const s = createRequire(import.meta.url)('../config/intermediaires.json').sources.find((x) => x.faits && x.faits.bien);
  const d = depotMemoire([]); d.faits = creerFaits(stockageMemoire());
  const jeuV = { regle: 'r', version_code: 'gerant-v3', lignes: [GL('fait:x', 41200, { bien: s.faits.bien })], a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, totaux: {} }; // inventé
  const jeu = cleJeu(s.id, 2025, jeuV);
  await d.faits.ajouter([[jeu, jeuV], [cleFin(s.id, 2025, new Date('2025-12-31T10:00:00Z')), { jeu, version_code: 'gerant-v3', lignes: 1 }]]);
  const r = await rangerBanque({ an: 2025, lignes: [{ id: 'b1', compte: 'c', date: '2025-03-03', montant: -100, libelle: 'X', regle: 'r', type: 'lmnp', pcg: '616100' }] }, // inventé
    { depot: d, porte: async () => {}, maintenant: () => '2025-12-20T10:00:00.000Z' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.compteur, { reliees_avant_gerants: 0, reliees_apres_gerants: 0, raisons: {} });
  const li = d.etat.get('base-liens:2025');
  assert.deepEqual(li.compteur, r.compteur);
  assert.ok(src('api/_compta_base.js').split('\n').length <= 700, 'api/_compta_base.js : 700 lignes au plus');
});
