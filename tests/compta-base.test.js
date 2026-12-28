// Lot 13 (plan de reconstruction, étape 5) : base des pièces. Tout ce qui est lu une fois est rangé dans qg_etat et n'est plus
// jamais relu : pièces notées par Claude (noter_pieces), texte des pièces lues (texte-piece:<sha>), lignes de banque classées
// (op basebanque du robot « Classement »), liens pièce ↔ ligne (joindre), recherche par filtre (chercher_base).
// Données de test INVENTÉES (dépôt public) ; aucun réseau : dépôts en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece, sansInterne, montantsDuTexte } from '../api/_verite.js';
import { OUTILS, garderEmpreintes } from '../api/_outils_notes.js';
import { noterPieces, chercherBase, rangerBanque, garderTextes, TYPES_PIECE, CLE_TEXTE, MAX_TEXTE, montantEnCentimes, MAX_LIGNES_BANQUE, PAIEMENTS_GROUPES, MAX_FICHIERS_LOT } from '../api/_compta_base.js';
import { joindre, motsDuVendeur } from '../compta/preuves/joindre.js';
import handler from '../api/compta.js';
import { rangerPiecesRobot, CLE_ROBOT } from '../api/_compta_pieces_robot.js';

const SHA = '1'.repeat(64), SHA2 = '2'.repeat(64), SHA3 = '3'.repeat(64);
const liste = {
  fichiers: [
    { id: 'P1', nom: '2025-03-04 - Facture - Fournisseur Test.pdf', dossier: 'X/BienA/2025', modifie: '2025-03-05T10:00:00Z', bien: 'biena' },
    { id: 'P2', nom: '2025-04-30 - Factures - Boutique Test.pdf', dossier: 'X/BienA/2025', modifie: '2025-05-01T10:00:00Z', bien: 'biena' },
    { id: 'P3', nom: 'photo ticket.jpg', dossier: 'X/BienB/2025', modifie: '2025-06-01T10:00:00Z', bien: 'bienb' },
    { id: 'P4', nom: 'classe main.pdf', dossier: 'X/BienA/2025', modifie: '2025-01-01T10:00:00Z', bien: 'biena' },
    { id: 'P5', nom: 'bail locataire.pdf', dossier: 'X/BienA/Locataires', modifie: '2025-01-01T10:00:00Z', bien: 'biena' }
  ],
  docs: { biena: [{ id: 'fact', nom: 'Facture', freq: 'mensuel' }] },
  biens: [{ id: 'biena', nom: 'Bien A' }, { id: 'bienb', nom: 'Bien B' }]
};
const lues = {
  [clePiece(SHA)]: { noms: ['2025-03-04 - Facture - Fournisseur Test.pdf'], fichiers: { P1: '2025-03-05T10:00:00Z' }, texte: true, montants: [4210, 700] },
  [clePiece(SHA2)]: { noms: ['2025-04-30 - Factures - Boutique Test.pdf'], fichiers: { P2: '2025-05-01T10:00:00Z' }, texte: true, montants: [1999, 3001, 1000] },
  [clePiece(SHA3)]: { noms: ['photo ticket.jpg'], fichiers: { P3: '2025-06-01T10:00:00Z' }, texte: false, montants: [] }
};
const depot = () => {
  const d = depotMemoire([{ id: 'P4', nom: 'classe main.pdf', source: 'utilisateur', type_doc: 'fact', confiance: 1 }]);
  d.etat.set('pieces-liste:lmnp:2025', liste);
  for (const [k, v] of Object.entries(lues)) d.etat.set(k, v);
  return d;
};
const o = (d) => ({ depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' });
const fac = { type: 'facture', vendeur: 'Fournisseur Test', numero: 'F-1', date: '2025-03-04', montant: '42,10', devise: 'EUR', bien: 'biena', theme: 'entretien', page: 1, preuve: 'Facture F-1 total TTC 42,10' };
const base = { domaine: 'lmnp', an: 2025, id: 'P1', empreinte: SHA, pieces: [fac] };

test('montant en texte : virgule, espaces, négatif pour un avoir ; nombre ou texte illisible refusé', () => {
  assert.equal(montantEnCentimes('12,34'), 1234);
  assert.equal(montantEnCentimes('1 234,50'), 123450);
  assert.equal(montantEnCentimes('-7,00'), -700);
  assert.equal(montantEnCentimes('8'), 800);
  assert.equal(montantEnCentimes('12.345,67'), null);
  assert.equal(montantEnCentimes(12.34), null);
  assert.equal(montantEnCentimes('douze'), null);
});

test('noter_pieces : refus sans empreinte, empreinte inconnue ou d’un autre fichier', async () => {
  const d = depot();
  assert.match((await noterPieces({ ...base, empreinte: '' }, o(d))).erreur, /empreinte/);
  assert.match((await noterPieces({ ...base, empreinte: 'f'.repeat(64) }, o(d))).erreur, /inconnue/);
  assert.match((await noterPieces({ ...base, empreinte: SHA2 }, o(d))).erreur, /pas de/);
  assert.match((await noterPieces({ ...base, id: 'ZZ' }, o(d))).erreur, /hors de la liste/);
  assert.match((await noterPieces({ ...base, id: 'P5' }, o(d))).erreur, /locataire/);
  assert.equal(d.etat.has('base-pieces:lmnp:2025:P1'), false);
});

test('noter_pieces : refus si le montant est absent du texte de la pièce ; type hors liste ; date ou bien illisible', async () => {
  const d = depot();
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, montant: '42,11' }] }, o(d))).erreur, /absent du texte/);
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, type: 'note' }] }, o(d))).erreur, /type/);
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, date: '04/03/2025' }] }, o(d))).erreur, /date/);
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, bien: 'inconnu' }] }, o(d))).erreur, /bien inconnu/);
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, montant: 42.1 }] }, o(d))).erreur, /montant/);
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, preuve: '' }] }, o(d))).erreur, /preuve/);
  assert.match((await noterPieces({ ...base, pieces: Array.from({ length: 61 }, () => fac) }, o(d))).erreur, /60/);
  assert.equal(d.etat.has('base-pieces:lmnp:2025:P1'), false);
  assert.ok(TYPES_PIECE.includes('appel-fonds') && TYPES_PIECE.includes('tableau-pret') && TYPES_PIECE.length === 11);
});

test('noter_pieces : fiche classée à la main = aucune ligne écrite, raison rendue', async () => {
  const d = depot();
  d.etat.set(clePiece('4'.repeat(64)), { noms: ['classe main.pdf'], fichiers: { P4: '2025-01-01T10:00:00Z' }, texte: true, montants: [4210] });
  const r = await noterPieces({ ...base, id: 'P4', empreinte: '4'.repeat(64) }, o(d));
  assert.match(r.erreur, /à la main/);
  assert.equal(d.etat.has('base-pieces:lmnp:2025:P4'), false);
});

test('noter_pieces : plusieurs factures dans un même fichier, relues, index tenu (ids et nombre de pièces), rien perdu', async () => {
  const d = depot();
  const p2 = [
    { type: 'facture', vendeur: 'Boutique Test', date: '2025-04-02', montant: '19,99', ref_paiement: 'REF-A', preuve: 'Facture 1 Total à payer 19,99' },
    { type: 'facture', vendeur: 'Boutique Test', date: '2025-04-03', montant: '30,01', ref_paiement: 'REF-A', preuve: 'Facture 2 Total à payer 30,01' },
    { type: 'avoir', vendeur: 'Boutique Test', date: '2025-04-20', montant: '-10,00', preuve: 'Avoir remboursement 10,00' }
  ];
  const r1 = await noterPieces(base, o(d));
  assert.equal(r1.ok, true, JSON.stringify(r1));
  const r2 = await noterPieces({ ...base, id: 'P2', empreinte: SHA2, pieces: p2 }, o(d));
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(r2.pieces, 3);
  const g = d.etat.get('base-pieces:lmnp:2025:P2');
  assert.equal(g.fichier, 'P2'); assert.equal(g.empreinte, SHA2); assert.equal(g.nom, liste.fichiers[1].nom); assert.equal(g.dossier, 'X/BienA/2025');
  assert.deepEqual(g.pieces.map((p) => p.montant), [1999, 3001, -1000]);
  assert.equal(g.pieces[0].bien, null, 'rien par défaut : bien non noté = null');
  assert.equal(g.pieces[0].bien_du_dossier, 'biena', 'bien du dossier gardé à part');
  assert.equal(g.pieces[0].devise, null, 'rien par défaut : devise non lue = null');
  const idx = d.etat.get('base-pieces-index:lmnp:2025');
  assert.deepEqual(idx.ids, ['P1', 'P2']);
  assert.deepEqual(idx.nb, { P1: 1, P2: 3 });
  // relu une 2e fois : remplacé, pas doublé
  await noterPieces({ ...base, pieces: [fac, { ...fac, numero: 'F-2', montant: '7,00', preuve: 'Facture F-2 total 7,00' }] }, o(d));
  const idx2 = d.etat.get('base-pieces-index:lmnp:2025');
  assert.deepEqual(idx2.ids, ['P1', 'P2']); assert.deepEqual(idx2.nb, { P1: 2, P2: 3 });
  const c = await chercherBase({ table: 'pieces', an: 2025, domaine: 'lmnp' }, { depot: d });
  assert.equal(c.nombre, 5, 'paire : nombre de l’index = lignes rendues');
  // fichier lu sans pièce comptable : 0 pièce, index tenu
  const r0 = await noterPieces({ ...base, id: 'P3', empreinte: SHA3, pieces: [] }, o(d));
  assert.equal(r0.ok, true); assert.equal(d.etat.get('base-pieces-index:lmnp:2025').nb.P3, 0);
});

test('noter_pieces : scan sans texte : montant gardé mais non vérifié, même avec le texte OCR gardé (lot 14 : OCR seul = non vérifié)', async () => {
  const d = depot();
  const t = { type: 'ticket', vendeur: 'Magasin Essai', date: '2025-05-30', montant: '5,50', preuve: 'Ticket total 5,50 EUR' };
  const r = await noterPieces({ ...base, id: 'P3', empreinte: SHA3, pieces: [t] }, o(d));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(d.etat.get('base-pieces:lmnp:2025:P3').pieces[0].montant_verifie, false);
  d.etat.set(CLE_TEXTE + SHA3, { texte: 'MAGASIN ESSAI 30/05/2025\nTOTAL 5,50 EUR', origine: 'ocr', complet: true });
  await noterPieces({ ...base, id: 'P3', empreinte: SHA3, pieces: [t] }, o(d));
  assert.equal(d.etat.get('base-pieces:lmnp:2025:P3').pieces[0].montant_verifie, false);
});

test('noter_pieces : porte d’écriture fermée = rien écrit', async () => {
  const d = depot();
  await assert.rejects(noterPieces(base, { ...o(d), porte: async () => { throw new Error('sauvegarde trop vieille'); } }));
  assert.equal(d.etat.has('base-pieces:lmnp:2025:P1'), false);
});

test('noter_pieces : relecture après écriture ratée = erreur dite', async () => {
  const d = depot(), ecrire = d.etatEcrire.bind(d);
  d.etatEcrire = async (c, v) => (c.startsWith('base-pieces:') ? undefined : ecrire(c, v));
  assert.match((await noterPieces(base, o(d))).erreur, /non relue/);
});

// ---------- joindre ----------
const L = (id, date, montant, libelle) => ({ id, compte: 'banque1', date, montant, libelle, regle: 'r', type: 'piece' });
const P = (cle, date, montant, vendeur, extra = {}) => ({ cle, type: 'facture', vendeur, date, montant, montant_verifie: true, ...extra });

test('mots du vendeur : accents et mots vides retirés, 3 lettres au moins', () => {
  assert.deepEqual(motsDuVendeur('Électricité Dupont SARL'), ['electricite', 'dupont']);
  assert.deepEqual(motsDuVendeur('SA de la Rue'), ['rue']);
});

test('joindre a : même montant, débit, fenêtre de dates, mot du vendeur = lien unique', () => {
  const r = joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], [L('l1', '2025-03-10', -4210, 'PRLV FOURNISSEUR TEST REF 12'), L('l2', '2025-03-10', -4210, 'VIR AUTRE')]);
  assert.deepEqual(r, [{ piece: 'p1', ligne: 'l1', regle: 'unique', raison: null }]);
});

test('joindre : jamais par le montant seul ; raisons dites', () => {
  const ls = [L('l1', '2025-03-10', -4210, 'VIR UN AMI'), L('z9', '2025-12-31', -1, 'X')];
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls)[0].ligne, null);
  assert.match(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls)[0].raison, /vendeur absent/);
  assert.match(joindre([P('p1', '2025-03-04', 999, 'Fournisseur Test')], ls)[0].raison, /aucune ligne au montant/);
  assert.match(joindre([P('p1', null, 4210, 'Fournisseur Test')], ls)[0].raison, /manquant/);
  assert.match(joindre([P('p1', '2025-03-04', null, 'Fournisseur Test')], ls)[0].raison, /manquant/);
  // crédit au même montant pour une dépense : refusé (sens)
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], [L('l1', '2025-03-10', 4210, 'FOURNISSEUR TEST')])[0].ligne, null);
  // avoir (montant négatif) : relié à un crédit
  assert.equal(joindre([P('a1', '2025-03-04', -1000, 'Fournisseur Test', { type: 'avoir' })], [L('l1', '2025-03-08', 1000, 'REMB FOURNISSEUR TEST')])[0].ligne, 'l1');
});

test('joindre : fenêtre de dates −10 / +60 jours', () => {
  const ls = (d) => [L('l1', d, -4210, 'FOURNISSEUR TEST')];
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls('2025-02-22'))[0].ligne, 'l1');
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls('2025-02-21'))[0].ligne, null);
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls('2025-05-03'))[0].ligne, 'l1');
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls('2025-05-04'))[0].ligne, null);
});

test('joindre b : abonnement mensuel, première ligne libre après la date, chaque ligne une seule fois', () => {
  const ls = [L('mar', '2025-03-05', -1500, 'PRLV OPERATEUR BOX'), L('avr', '2025-04-05', -1500, 'PRLV OPERATEUR BOX'), L('mai', '2025-05-05', -1500, 'PRLV OPERATEUR BOX')];
  const ps = [P('f-avr', '2025-04-01', 1500, 'Operateur Box'), P('f-mar', '2025-03-01', 1500, 'Operateur Box'), P('f-mai', '2025-05-01', 1500, 'Operateur Box')];
  const r = Object.fromEntries(joindre(ps, ls).map((x) => [x.piece, x]));
  assert.equal(r['f-mar'].ligne, 'mar'); assert.equal(r['f-avr'].ligne, 'avr'); assert.equal(r['f-mai'].ligne, 'mai');
  assert.equal(r['f-avr'].regle, 'abonnement');
  // 4 factures pour 3 lignes : ambigu, AUCUN lien (relecture du 20/12, GRAVE)
  const r4 = joindre([...ps, P('f-x', '2025-05-02', 1500, 'Operateur Box')], ls);
  assert.ok(r4.every((x) => x.ligne === null && /ambigu/.test(x.raison)), JSON.stringify(r4));
});

test('joindre b : une seule pièce face à 2 débits du vendeur au montant = ambigu, sans lien', () => {
  const ls = [L('l1', '2025-03-05', -1500, 'PRLV OPERATEUR BOX'), L('l2', '2025-03-20', -1500, 'PRLV OPERATEUR BOX')];
  const r = joindre([P('f1', '2025-03-01', 1500, 'Operateur Box')], ls)[0];
  assert.equal(r.ligne, null); assert.equal(r.regle, null); assert.match(r.raison, /ambigu : 1 pièce\(s\) .* 2 ligne\(s\)/);
});

test('joindre b : autant de pièces que de lignes, mais une paire (dans l’ordre des dates) hors fenêtre = ambigu', () => {
  const ls = [L('l1', '2025-01-05', -1500, 'PRLV OPERATEUR BOX'), L('l2', '2025-01-06', -1500, 'PRLV OPERATEUR BOX')];
  const r = joindre([P('f1', '2025-01-01', 1500, 'Operateur Box'), P('f2', '2025-04-01', 1500, 'Operateur Box')], ls);
  assert.ok(r.every((x) => x.ligne === null && /fenêtre/.test(x.raison)), JSON.stringify(r));
});

test('joindre : ligne candidate de deux vendeurs différents = ambigu pour les deux', () => {
  const r = joindre([P('a', '2025-03-01', 1500, 'Operateur Box'), P('b', '2025-03-01', 1500, 'Box Telecom Plus')], [L('l1', '2025-03-05', -1500, 'PRLV OPERATEUR BOX')]);
  assert.ok(r.every((x) => x.ligne === null && /ambigu/.test(x.raison)), JSON.stringify(r));
});

test('joindre : pièce au montant non vérifié (scan sans texte) : aucun lien, raison dite', () => {
  const r = joindre([P('s', '2025-03-04', 4210, 'Fournisseur Test', { montant_verifie: false })], [L('l1', '2025-03-10', -4210, 'PRLV FOURNISSEUR TEST')])[0];
  assert.deepEqual(r, { piece: 's', ligne: null, regle: null, raison: 'montant non vérifié sur le texte' });
});

test('joindre : signe tenu par le type ; un avoir se relie à un crédit, jamais à un débit', () => {
  const av = (m) => P('a', '2025-03-04', m, 'Fournisseur Test', { type: 'avoir' });
  assert.equal(joindre([av(-1000)], [L('l1', '2025-03-08', 1000, 'REMB FOURNISSEUR TEST')])[0].ligne, 'l1');
  assert.match(joindre([av(1000)], [L('l1', '2025-03-08', -1000, 'FOURNISSEUR TEST')])[0].raison, /signe/);
  assert.match(joindre([P('f', '2025-03-04', -1000, 'Fournisseur Test')], [L('l1', '2025-03-08', 1000, 'FOURNISSEUR TEST')])[0].raison, /signe/);
});

test('joindre c : pièces d’une même ref_paiement : somme reliée à une seule ligne du vendeur configuré (config/classement.json)', () => {
  const ps = [P('a1', '2025-04-02', 1999, 'Amazon EU', { ref_paiement: 'REF-A' }), P('a2', '2025-04-03', 3001, 'Amazon EU', { ref_paiement: 'REF-A' })];
  const ls = [L('l1', '2025-04-05', -5000, 'CB AMZN MKTP FR'), L('l2', '2025-04-05', -5000, 'CB AUTRE')];
  const r = joindre(ps, ls, { groupes: PAIEMENTS_GROUPES });
  assert.deepEqual(r.map((x) => [x.piece, x.ligne, x.regle]), [['a1', 'l1', 'ref_paiement'], ['a2', 'l1', 'ref_paiement']]);
  // sans ligne du vendeur : pas de lien
  assert.equal(joindre(ps, [ls[1]], { groupes: PAIEMENTS_GROUPES }).every((x) => x.ligne === null), true);
  // sans config : règle c non appliquée (rien par défaut) ; le mot n'est plus dans le code
  assert.ok(joindre(ps, ls).every((x) => x.ligne === null && /config/.test(x.raison)));
  assert.ok(!/amazon|amzn/i.test(readFileSync(new URL('../compta/preuves/joindre.js', import.meta.url), 'utf8').replace(/^\/\/.*$/gm, '')), 'aucun vendeur écrit dans le code');
  // vendeur de la pièce absent du libellé et des mots configurés : pas de lien
  const autre = [P('b1', '2025-04-02', 1999, 'Boutique Test', { ref_paiement: 'REF-B' }), P('b2', '2025-04-03', 3001, 'Boutique Test', { ref_paiement: 'REF-B' })];
  assert.ok(joindre(autre, ls, { groupes: PAIEMENTS_GROUPES }).every((x) => x.ligne === null));
  // deux lignes possibles : ambigu
  assert.ok(joindre(ps, [ls[0], L('l3', '2025-04-06', -5000, 'CB AMAZON')], { groupes: PAIEMENTS_GROUPES }).every((x) => x.ligne === null && /ambigu/.test(x.raison)));
});

test('config/classement.json › paiementsGroupes : lue par le code, vendeur et mots du libellé, source écrite', () => {
  const cfg = JSON.parse(readFileSync(new URL('../config/classement.json', import.meta.url), 'utf8'));
  assert.deepEqual(PAIEMENTS_GROUPES, cfg.paiementsGroupes);
  const a = cfg.paiementsGroupes.find((x) => x.vendeur === 'amazon');
  assert.ok(a && a.libelle.includes('amzn') && a.source.length > 20);
});

// ---------- basebanque (robot) ----------
const lignesRobot = [
  { id: 'c1|e1|1#0', compte: 'banque1', date: '2025-03-10', montant: -4210, libelle: 'PRLV FOURNISSEUR TEST', regle: 'r1', type: 'piece', pcg: null, bien: null },
  { id: 'c1|e1|2#0', compte: 'banque1', date: '2025-04-05', montant: -5000, libelle: 'CB AMZN MKTP', regle: 'r2', type: 'piece', pcg: null, bien: null },
  { id: 'c1|e1|3#0', compte: 'banque1', date: '2025-06-01', montant: 12000, libelle: 'VIR PLATEFORME', regle: 'r3', type: 'lmnp', pcg: '706000', bien: 'biena' }
];

test('basebanque : lignes rangées, liens calculés et rangés ; réponse en comptes seulement', async () => {
  const d = depot();
  await noterPieces(base, o(d));
  await noterPieces({ ...base, id: 'P2', empreinte: SHA2, pieces: [
    { type: 'facture', vendeur: 'Amazon EU', date: '2025-04-02', montant: '19,99', ref_paiement: 'REF-A', preuve: 'Facture 1 Total à payer 19,99' },
    { type: 'facture', vendeur: 'Amazon EU', date: '2025-04-03', montant: '30,01', ref_paiement: 'REF-A', preuve: 'Facture 2 Total à payer 30,01' }] }, o(d));
  const r = await rangerBanque({ an: 2025, lignes: lignesRobot }, { ...o(d), maintenant: () => 'x' });
  assert.deepEqual({ ...r, verdicts: undefined, ecarts: undefined, erreur_ecarts: undefined, erreur_jeu: undefined, erreur_acquisitions: undefined }, { ok: true, an: 2025, lignes: 3, pieces: 3, reliees: 3, sans_lien: 0, compteur: { reliees_avant_gerants: 3, reliees_apres_gerants: 3, raisons: {} },
    compteur_lignes: { debits: { total: 2, reliees: 2, hors_location: 0, ailleurs: 0, annulees: 0, a_prouver: 0, sans_statut: 0 }, credits: { total: 1, reliees: 0, hors_location: 0, ailleurs: 0, annulees: 0, a_prouver: 1, sans_statut: 0 } }, // lot lignes-lmnp-2026-1
    verdicts: undefined, ecarts: undefined, erreur_ecarts: undefined, erreur_jeu: undefined, erreur_acquisitions: undefined }); // lot base 4b : jeu « classement » (base des faits absente ici : erreur_jeu rendue)
  // lot 22 : sans FEC rangé en faits, aucun écart et la raison est dite (sans montant)
  // lot A-5a-3 (correction G2) : sans FEC, la liasse n'est jamais rangée : acquisitions non rangées, dit au robot (bloquant)
  assert.match(String(r.erreur_acquisitions), /^acquisitions non rangées : FEC/);
  assert.deepEqual([r.ecarts, r.erreur_ecarts], [null, 'FEC de l\'année pas encore rangé en faits (robot « Comptes intermédiaires »)']);
  assert.deepEqual(r.verdicts, { reliee: 2, perso: 0, annule: 0, 'a-prouver': 1 }); // lot A26c : la ligne « lmnp » sans pièce a son verdict
  assert.equal(d.etat.get('base-banque:2025').lignes.length, 3);
  const liens = d.etat.get('base-liens:2025').liens;
  assert.equal(liens.find((x) => x.piece === 'P1#1').ligne, 'c1|e1|1#0');
  assert.equal(liens.find((x) => x.piece === 'P2#2').regle, 'ref_paiement');
  assert.match((await rangerBanque({ an: 2025, lignes: [{ ...lignesRobot[0], montant: 42.1 }] }, o(d))).erreur, /ligne 1/);
  assert.match((await rangerBanque({ an: 'x', lignes: [] }, o(d))).erreur, /année/);
});

test('op basebanque : réservée au robot « Classement » (même garde que mailpj)', () => {
  const route = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8');
  assert.match(route, /'mailpj', 'basebanque', 'piecesrobot', 'liassejuge'\]\.includes\(String\(op\)\)/);
  assert.match(route, /op === 'basebanque'[\s\S]{0,300}compta-classement\\\.yml@refs\\\/heads\\\/main/);
  const robot = readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8');
  assert.match(robot, /appli\('op=basebanque'/);
});

// ---------- chercher_base ----------
test('chercher_base : filtres (q, bien, mois, type, thème), somme, lien de chaque pièce, temps', async () => {
  const d = depot();
  await noterPieces({ ...base, pieces: [fac, { ...fac, numero: 'F-2', date: '2025-04-04', montant: '7,00', theme: 'eau', preuve: 'Facture F-2 total 7,00' }] }, o(d));
  await noterPieces({ ...base, id: 'P3', empreinte: SHA3, pieces: [{ type: 'ticket', vendeur: 'Magasin Essai', date: '2025-03-30', montant: '5,50', bien: 'bienb', remarque: 'ampoules', preuve: 'Ticket total 5,50 EUR' }] }, o(d));
  await rangerBanque({ an: 2025, lignes: lignesRobot }, o(d));
  const tout = await chercherBase({ table: 'pieces', an: 2025 }, { depot: d });
  assert.equal(tout.nombre, 3); assert.equal(typeof tout.ms, 'number');
  // ticket scanné sans texte (montant non vérifié) : somme à part, la ligne le dit
  assert.equal(tout.somme, '49,10'); assert.equal(tout.somme_non_verifiee, '5,50'); assert.equal(tout.nombre_non_verifie, 1);
  assert.equal(tout.lignes.find((x) => x.type === 'ticket').verification, 'montant non vérifié sur le texte');
  assert.equal(tout.lignes.find((x) => x.type === 'facture').verification, undefined);
  const mars = await chercherBase({ table: 'pieces', an: 2025, domaine: 'lmnp', mois: '2025-03' }, { depot: d });
  assert.equal(mars.nombre, 2); assert.equal(mars.somme, '42,10'); assert.equal(mars.somme_non_verifiee, '5,50');
  assert.equal((await chercherBase({ table: 'pieces', an: 2025, bien: 'bienb' }, { depot: d })).nombre, 1);
  assert.equal((await chercherBase({ table: 'pieces', an: 2025, q: 'ampoules' }, { depot: d })).nombre, 1);
  assert.equal((await chercherBase({ table: 'pieces', an: 2025, q: 'fournisseur' }, { depot: d })).nombre, 2);
  assert.equal((await chercherBase({ table: 'pieces', an: 2025, type: 'ticket' }, { depot: d })).nombre, 1);
  assert.equal((await chercherBase({ table: 'pieces', an: 2025, theme: 'eau' }, { depot: d })).nombre, 1);
  const f1 = (await chercherBase({ table: 'pieces', an: 2025, q: 'fournisseur', mois: '2025-03' }, { depot: d })).lignes[0];
  assert.equal(f1.reliee, true); assert.equal(f1.ligne_banque, 'c1|e1|1#0');
  const sans = (await chercherBase({ table: 'pieces', an: 2025, type: 'ticket' }, { depot: d })).lignes[0];
  assert.equal(sans.reliee, false); assert.ok(sans.raison);
  const b = await chercherBase({ table: 'banque', an: 2025, q: 'plateforme', bien: 'biena' }, { depot: d });
  assert.equal(b.nombre, 1); assert.equal(b.somme, '120,00');
  assert.equal((await chercherBase({ table: 'banque', an: 2025, mois: '2025-04' }, { depot: d })).somme, '-50,00');
  const li = await chercherBase({ table: 'liens', an: 2025 }, { depot: d });
  assert.equal(li.nombre, 3); assert.equal(li.somme_non_verifiee, '5,50');
  assert.equal(li.lignes.find((x) => x.type === 'ticket').raison, 'montant non vérifié sur le texte');
  assert.equal((await chercherBase({ table: 'pieces', an: 2025, max: 1 }, { depot: d })).lignes.length, 1);
  assert.match((await chercherBase({ table: 'autre', an: 2025 }, { depot: d })).erreur, /table/);
});

test('chercher_base : une lecture groupée par table (pas une lecture par fichier)', async () => {
  const d = depot();
  for (const [id, sha] of [['P1', SHA], ['P2', SHA2]]) await noterPieces({ ...base, id, empreinte: sha, pieces: [] }, o(d));
  let unes = 0, groupes = 0, listes = 0;
  const lire = d.etatLire.bind(d), prefixe = d.etatPrefixe.bind(d);
  d.etatLire = async (c) => { unes++; return lire(c); };
  d.etatPrefixe = async (p) => { listes++; return prefixe(p); };
  d.etatPlusieurs = async (cles) => { groupes++; return new Map(cles.map((c) => [c, d.etat.get(c) ?? null])); };
  await chercherBase({ table: 'pieces', an: 2025, domaine: 'lmnp' }, { depot: d });
  assert.equal(groupes, 1, 'index groupés'); assert.equal(listes, 1, 'pièces par la liste des clés (une requête)'); assert.equal(unes, 1, 'liens');
});

// ---------- texte gardé ----------
test('texte lu gardé une seule fois (texte-piece:<sha>), tronqué au plafond et dit ; jamais montré à Claude', async () => {
  const d = depotMemoire();
  let ecritures = 0;
  const ecrire = d.etatEcrire.bind(d);
  d.etatEcrire = async (c, v) => { if (c.startsWith(CLE_TEXTE)) ecritures++; return ecrire(c, v); };
  const r = { nom: 'a.pdf', empreinte: SHA, _texte: true, _montants: [100], _texteEntier: 'Total 1,00' };
  assert.equal((await garderTextes(r, d)).gardes, 1);
  assert.equal((await garderTextes(r, d)).gardes, 0);
  assert.equal(ecritures, 1);
  assert.equal(d.etat.get(CLE_TEXTE + SHA).texte, 'Total 1,00');
  assert.equal(d.etat.get(CLE_TEXTE + SHA).tronque, false);
  const long = { nom: 'b.pdf', empreinte: SHA2, _texte: true, _montants: [], _texteEntier: 'x'.repeat(MAX_TEXTE + 5) };
  await garderTextes(long, d);
  assert.equal(d.etat.get(CLE_TEXTE + SHA2).texte.length, MAX_TEXTE);
  assert.equal(d.etat.get(CLE_TEXTE + SHA2).tronque, true); assert.equal(d.etat.get(CLE_TEXTE + SHA2).longueur, MAX_TEXTE + 5);
  // lecture en échec : rien gardé
  assert.equal((await garderTextes({ nom: 'c.pdf', erreur: 'illisible', empreinte: SHA3 }, d)).gardes, 0);
  // pièces jointes d'un mail (lus) : chacune gardée
  assert.equal((await garderTextes({ lus: [{ nom: 'd.pdf', empreinte: '5'.repeat(64), _texte: true, _texteEntier: 'abc' }] }, d)).gardes, 1);
  assert.equal(sansInterne(r)._texteEntier, undefined);
  // chaîne de lire_piece_jointe : garderEmpreintes garde aussi le texte, sans le montrer
  const d2 = depotMemoire();
  const net = await garderEmpreintes({ nom: 'e.pdf', empreinte: '6'.repeat(64), _texte: true, _montants: [100], _texteEntier: 'Total 1,00' }, d2);
  assert.equal(net._texteEntier, undefined);
  assert.equal(d2.etat.get(CLE_TEXTE + '6'.repeat(64)).texte, 'Total 1,00');
  assert.ok(d2.etat.get(clePiece('6'.repeat(64))));
});

test('lecture PDF : le texte entier est rendu en champ interne (_texteEntier)', () => {
  assert.match(readFileSync(new URL('../api/_pj.js', import.meta.url), 'utf8'), /_texteEntier: String\(t\)/);
});

test('outils MCP : noter_pieces (écriture non destructrice), chercher_base (lecture seule)', () => {
  const n = OUTILS.find((x) => x.name === 'noter_pieces'), c = OUTILS.find((x) => x.name === 'chercher_base');
  assert.ok(n && c);
  assert.equal(n.annotations.destructiveHint, false); assert.equal(n.annotations.readOnlyHint, false);
  // lot 14 : un fichier (id, empreinte, pieces) ou un lot (fichiers) : rien d'exigé par le schéma, contrôlé par le code
  assert.equal(n.inputSchema.required, undefined);
  assert.equal(n.inputSchema.properties.fichiers.maxItems, MAX_FICHIERS_LOT);
  assert.deepEqual(n.inputSchema.properties.pieces.items.properties.type.enum, TYPES_PIECE);
  assert.equal(n.inputSchema.properties.pieces.maxItems, 60);
  assert.equal(c.annotations.readOnlyHint, true);
  assert.deepEqual(c.inputSchema.properties.table.enum, ['pieces', 'banque', 'liens', 'plateformes', 'ecarts', 'fin', 'liasse', 'nuits', 'soldes', 'classement']);
});

// ---------- relecture du 20/12 (lot 13 bis) ----------
test('noter_pieces : date de la pièce écrite dans son texte quand il est connu (JJ/MM/AAAA, JJ.MM.AAAA, AAAA-MM-JJ)', async () => {
  const d = depot();
  d.etat.set(CLE_TEXTE + SHA, { texte: 'Facture F-1 du 04/03/2025\nTotal TTC 42,10', origine: 'texte', complet: true });
  assert.equal((await noterPieces(base, o(d))).ok, true);
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, date: '2025-03-05' }] }, o(d))).erreur, /date 2025-03-05 absente du texte/);
  d.etat.set(CLE_TEXTE + SHA, { texte: 'Facture F-1 du 04.03.2025 Total TTC 42,10', origine: 'texte', complet: true });
  assert.equal((await noterPieces(base, o(d))).ok, true);
  d.etat.set(CLE_TEXTE + SHA, { texte: 'Facture F-1 2025-03-04 Total TTC 42,10', origine: 'texte', complet: true });
  assert.equal((await noterPieces(base, o(d))).ok, true);
});

test('noter_pieces : avoir négatif, dépense positive, sinon refus', async () => {
  const d = depot();
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, type: 'avoir', montant: '42,10' }] }, o(d))).erreur, /signe/);
  assert.match((await noterPieces({ ...base, pieces: [{ ...fac, montant: '-42,10' }] }, o(d))).erreur, /signe/);
  assert.equal((await noterPieces({ ...base, pieces: [{ ...fac, type: 'avoir', montant: '-42,10' }] }, o(d))).ok, true);
});

test('noter_pieces : devise et bien jamais par défaut ; devise lue gardée', async () => {
  const d = depot();
  const sansRien = { ...fac }; delete sansRien.devise; delete sansRien.bien;
  await noterPieces({ ...base, pieces: [sansRien, { ...fac, devise: 'usd', bien: 'bienb' }] }, o(d));
  const [a, b] = d.etat.get('base-pieces:lmnp:2025:P1').pieces;
  assert.deepEqual([a.devise, a.bien, a.bien_du_dossier], [null, null, 'biena']);
  assert.deepEqual([b.devise, b.bien, b.bien_du_dossier], ['USD', 'bienb', 'biena']);
});

test('texte gardé : un mot de passe imprimé (relevé de gérant) n’est jamais écrit en clair', async () => {
  const d = depotMemoire();
  const t = 'Relevé de gérance\nIdentifiant : Proprio12\nMot de passe : Zq8kLp3x\nVotre mot de passe Wr5tYu9i\nTotal 1,00';
  await garderTextes({ nom: 'g.pdf', empreinte: SHA, _texte: true, _texteEntier: t }, d);
  const g = d.etat.get(CLE_TEXTE + SHA).texte;
  assert.ok(!g.includes('Zq8kLp3x') && !g.includes('Wr5tYu9i'), g);
  assert.match(g, /Total 1,00/);
  // texte d'OCR aussi
  await garderTextes({ nom: 'h.jpg', empreinte: SHA2, texte: 'MOT DE PASSE: Ab3xYz9q' }, d);
  assert.ok(!d.etat.get(CLE_TEXTE + SHA2).texte.includes('Ab3xYz9q'));
  // champs d'une pièce notée (preuve, remarque) : masqués aussi
  const d2 = depot();
  await noterPieces({ ...base, pieces: [{ ...fac, remarque: 'accès extranet mot de passe : Hj7kLm2p', preuve: 'Facture F-1 total TTC 42,10' }] }, o(d2));
  assert.ok(!JSON.stringify(d2.etat.get('base-pieces:lmnp:2025:P1')).includes('Hj7kLm2p'));
});

test('noter_pieces : index relu après écriture ; id absent après 3 essais = erreur claire', async () => {
  const d = depot(), ecrire = d.etatEcrire.bind(d);
  let essais = 0;
  d.etatEcrire = async (c, v) => { if (c.startsWith('base-pieces-index:')) { essais++; return undefined; } return ecrire(c, v); };
  const r = await noterPieces(base, o(d));
  assert.match(r.erreur, /index non tenu après 3 essais/);
  assert.equal(essais, 3);
});

test('chercher_base : pièce écrite hors index retrouvée par la liste des clés (dite hors_index)', async () => {
  const d = depot();
  await noterPieces(base, o(d));
  d.etat.set('base-pieces:lmnp:2025:PX', { fichier: 'PX', nom: 'x.pdf', dossier: 'X', pieces: [{ rang: 1, type: 'facture', vendeur: 'Vendeur Hors', date: '2025-02-01', montant: 300, montant_verifie: true }] });
  const c = await chercherBase({ table: 'pieces', an: 2025, domaine: 'lmnp' }, { depot: d });
  assert.equal(c.nombre, 2); assert.equal(c.hors_index, 1);
  assert.equal(c.lignes.find((x) => x.fichier === 'PX').hors_index, true);
  assert.equal(c.somme, '45,10');
});

test('noter_pieces : liens recalculés à chaque noter_pieces quand la banque est rangée', async () => {
  const d = depot();
  await rangerBanque({ an: 2025, lignes: lignesRobot }, o(d));
  assert.equal(d.etat.get('base-liens:2025').liens.length, 0);
  const r = await noterPieces(base, o(d));
  assert.equal(r.ok, true, JSON.stringify(r));
  const l = d.etat.get('base-liens:2025').liens;
  assert.deepEqual(l.map((x) => [x.piece, x.ligne]), [['P1#1', 'c1|e1|1#0']]);
});

test('basebanque : porte d’écriture fermée = rien écrit ; plafond de lignes du corps Vercel', async () => {
  const d = depot();
  await assert.rejects(rangerBanque({ an: 2025, lignes: lignesRobot }, { depot: d, porte: async () => { throw new Error('sauvegarde trop vieille'); } }));
  assert.equal(d.etat.has('base-banque:2025'), false);
  assert.equal(MAX_LIGNES_BANQUE, 10000);
  const trop = Array.from({ length: MAX_LIGNES_BANQUE + 1 }, (_, i) => ({ ...lignesRobot[0], id: `x${i}` }));
  assert.match((await rangerBanque({ an: 2025, lignes: trop }, o(d))).erreur, /10000 au plus/);
  assert.equal(d.etat.has('base-banque:2025'), false);
});

test('op basebanque (handler réel) : sans jeton du robot = 401, rien rangé', async () => {
  const reponse = () => { const r = { statusCode: 0, corps: '', headers: {}, setHeader(k, v) { r.headers[k] = v; }, end(x) { r.corps = String(x || ''); } }; return r; };
  for (const authorization of [undefined, 'Bearer a.b.c', 'Bearer pasunjeton']) {
    const res = reponse();
    await handler({ method: 'POST', url: '/api/compta?op=basebanque', headers: authorization ? { authorization } : {}, body: { an: 2025, lignes: lignesRobot } }, res);
    assert.ok([401, 403].includes(res.statusCode), String(res.statusCode));
    assert.equal(JSON.parse(res.corps).ok, false);
  }
});

test('joindre : une pièce sans montant_verifie = true ne crée aucun lien', () => {
  const r = joindre([{ cle: 'p1', type: 'facture', vendeur: 'Dupont', date: '2025-03-01', montant: 1234 }], [L('l1', '2025-03-05', -1234, 'PRLV DUPONT')]);
  assert.equal(r[0].ligne, null);
  assert.match(r[0].raison, /non vérifié/);
});

// ---------- lot 14 : pièces lues par le robot « Classement » rangées en base, noter_pieces par lot ----------
const SHA4 = '4'.repeat(64), SHA5 = '5'.repeat(64), SHA6 = '6'.repeat(64);
const lueRobot = (id, nom, modifie, sha, texte, ocr = false) => ({ id, nom, modifie, sha256: sha, texte, ocr });
const robot = (d, fichiers) => rangerPiecesRobot({ fichiers }, o(d));

test('op piecesrobot : piece_lue au format de fusionPiece (montants de montantsDuTexte), texte masqué gardé une fois ; réponse en comptes seulement', async () => {
  const d = depot();
  d.etat.set(CLE_TEXTE + SHA5, { texte: 'déjà gardé', origine: 'texte', complet: true });
  const r = await robot(d, [
    lueRobot('P1', liste.fichiers[0].nom, '2025-03-05T10:00:00Z', SHA4, 'Facture F-1 du 04/03/2025\nTotal TTC 42,10\nMot de passe : Zq8kLp3x'),
    lueRobot('P3', 'photo ticket.jpg', '2025-06-01T10:00:00Z', SHA5, 'MAGASIN ESSAI 30/05/2025 TOTAL 5,50', true),
    lueRobot('P9', 'x.pdf', 'pas une date', 'zz', 'x')
  ]);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([r.recus, r.rangees, r.refusees, r.textes_gardes, r.textes_deja], [3, 2, 1, 1, 1]);
  assert.ok(Number.isInteger(r.ms));
  assert.ok(!/42|5,50|Facture|ticket|P1/.test(JSON.stringify(r)), 'journal : des comptes seulement');
  const p = d.etat.get(clePiece(SHA4));
  assert.deepEqual(p.noms, [liste.fichiers[0].nom]);
  assert.deepEqual(p.fichiers, { P1: '2025-03-05T10:00:00Z' });
  assert.equal(p.texte, true);
  assert.deepEqual(p.montants, montantsDuTexte('Facture F-1 du 04/03/2025\nTotal TTC 42,10\nMot de passe : Zq8kLp3x'));
  assert.ok(p.montants.includes(4210));
  assert.deepEqual(p.robot, { P1: '2025-03-05T10:00:00Z' });
  assert.equal(d.etat.get(clePiece(SHA5)).texte, false, 'OCR : texte false');
  assert.equal(d.etat.get(CLE_TEXTE + SHA5).texte, 'déjà gardé', 'texte déjà gardé : jamais remplacé');
  assert.ok(!d.etat.get(CLE_TEXTE + SHA4).texte.includes('Zq8kLp3x'), 'texte masqué');
  assert.equal(d.etat.get(CLE_ROBOT + 'P1').sha, SHA4);
  // une 2e lecture d'une pièce déjà lue par lire_piece_jointe : noms et fichiers gardés, jamais rétrogradée par un OCR
  await robot(d, [lueRobot('P2', liste.fichiers[1].nom, '2025-05-01T10:00:00Z', SHA2, 'scan', true)]);
  const p2 = d.etat.get(clePiece(SHA2));
  assert.equal(p2.texte, true); assert.deepEqual(p2.montants, [1999, 3001, 1000]);
  assert.deepEqual(Object.keys(p2.fichiers), ['P2']);
});

test('noter_pieces par lot : 3 fichiers dont un refusé ; le refus n’arrête pas le lot ; index écrit une fois, liens une fois ; durée rendue', async () => {
  const d = depot(), ecrire = d.etatEcrire.bind(d);
  await rangerBanque({ an: 2025, lignes: lignesRobot }, o(d));
  const n = { index: 0, liens: 0 };
  d.etatEcrire = async (c, v) => { if (c.startsWith('base-pieces-index:')) n.index++; if (c.startsWith('base-liens:')) n.liens++; return ecrire(c, v); };
  const t = { type: 'ticket', vendeur: 'Magasin Essai', date: '2025-05-30', montant: '5,50', preuve: 'Ticket total 5,50 EUR' };
  const r = await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: [
    { id: 'P1', empreinte: SHA, pieces: [fac] },
    { id: 'P2', empreinte: SHA2, pieces: [{ ...fac, vendeur: 'Boutique Test', montant: '19,98' }] },
    { id: 'P3', empreinte: SHA3, pieces: [t] }
  ] }, o(d));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.resultats.map((x) => [x.id, x.ok]), [['P1', true], ['P2', false], ['P3', true]]);
  assert.match(r.resultats[1].raison, /absent du texte/);
  assert.deepEqual([r.acceptes, r.refuses], [2, 1]);
  assert.ok(Number.isInteger(r.ms));
  assert.equal(n.index, 1, 'index écrit une seule fois par lot');
  assert.equal(n.liens, 1, 'liens recalculés une seule fois');
  assert.ok(d.etat.has('base-pieces:lmnp:2025:P1') && d.etat.has('base-pieces:lmnp:2025:P3') && !d.etat.has('base-pieces:lmnp:2025:P2'));
  assert.deepEqual(d.etat.get('base-pieces-index:lmnp:2025').ids, ['P1', 'P3']);
  assert.match((await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: Array.from({ length: MAX_FICHIERS_LOT + 1 }, () => ({ id: 'P1', empreinte: SHA, pieces: [] })) }, o(d))).erreur, /80/);
});

test('noter_pieces par lot : fichier lu par le robot sans empreinte = accepté (date de modification de la liste suivie)', async () => {
  const d = depot();
  await robot(d, [lueRobot('P1', liste.fichiers[0].nom, '2025-03-05T10:00:00Z', SHA4, 'Facture F-1 du 04/03/2025\nTotal TTC 42,10')]);
  const r = await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: [{ id: 'P1', pieces: [fac] }] }, o(d));
  assert.equal(r.resultats[0].ok, true, JSON.stringify(r));
  const g = d.etat.get('base-pieces:lmnp:2025:P1');
  assert.equal(g.empreinte, SHA4);
  assert.equal(g.pieces[0].montant_verifie, true);
  // montant et date toujours contrôlés sur le texte
  const r2 = await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: [{ id: 'P1', pieces: [{ ...fac, date: '2025-03-06' }] }] }, o(d));
  assert.match(r2.resultats[0].raison, /absente du texte/);
  // date actuelle absente de la liste : relue dans OneDrive par le serveur, jamais celle de l'appelant
  d.etat.set('pieces-liste:lmnp:2025', { ...liste, fichiers: liste.fichiers.map((f) => (f.id === 'P1' ? { ...f, modifie: null } : f)) });
  const r3 = await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: [{ id: 'P1', pieces: [fac] }] }, { ...o(d), relireModifie: async () => '2025-03-05T10:00:00Z' });
  assert.equal(r3.resultats[0].ok, true, JSON.stringify(r3));
  const r4 = await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: [{ id: 'P1', modifie: '2025-03-05T10:00:00Z', pieces: [fac] }] }, { ...o(d), relireModifie: async () => '2025-09-01T10:00:00Z' });
  assert.match(r4.resultats[0].raison, /modifié depuis la lecture du robot/);
});

test('noter_pieces par lot : fichier modifié depuis la lecture du robot = refusé ; sans lecture du robot = empreinte exigée', async () => {
  const d = depot();
  await robot(d, [lueRobot('P2', liste.fichiers[1].nom, '2025-04-01T10:00:00Z', SHA6, 'Total à payer 19,99 du 02/04/2025')]);
  const p = { type: 'facture', vendeur: 'Boutique Test', date: '2025-04-02', montant: '19,99', preuve: 'Facture 1 Total à payer 19,99' };
  const r = await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: [
    { id: 'P2', modifie: '2025-04-01T10:00:00Z', pieces: [p] }, // date envoyée par l'appelant : jamais prise
    { id: 'P1', pieces: [fac] }
  ] }, o(d));
  assert.match(r.resultats[0].raison, /modifié depuis la lecture du robot/);
  assert.match(r.resultats[1].raison, /empreinte/);
  assert.equal(d.etat.has('base-pieces:lmnp:2025:P2'), false);
});

test('noter_pieces par lot : OCR seul = montant_verifie false', async () => {
  const d = depot();
  await robot(d, [lueRobot('P3', 'photo ticket.jpg', '2025-06-01T10:00:00Z', SHA5, 'MAGASIN ESSAI 30/05/2025 TOTAL 5,50', true)]);
  const t = { type: 'ticket', vendeur: 'Magasin Essai', date: '2025-05-30', montant: '5,50', preuve: 'Ticket total 5,50 EUR' };
  const r = await noterPieces({ domaine: 'lmnp', an: 2025, fichiers: [{ id: 'P3', pieces: [t] }] }, o(d));
  assert.equal(r.resultats[0].ok, true, JSON.stringify(r));
  assert.equal(r.resultats[0].montants_verifies, 0);
  assert.equal(d.etat.get('base-pieces:lmnp:2025:P3').pieces[0].montant_verifie, false);
});

test('op piecesrobot (handler réel) : sans jeton ou avec un jeton faux = 401 ou 403, rien rangé', async () => {
  const reponse = () => { const r = { statusCode: 0, corps: '', headers: {}, setHeader(k, v) { r.headers[k] = v; }, end(x) { r.corps = String(x || ''); } }; return r; };
  for (const authorization of [undefined, 'Bearer a.b.c', 'Bearer pasunjeton']) {
    const res = reponse();
    await handler({ method: 'POST', url: '/api/compta?op=piecesrobot', headers: authorization ? { authorization } : {}, body: { fichiers: [lueRobot('P1', 'a.pdf', '2025-03-05T10:00:00Z', SHA4, 'x')] } }, res);
    assert.ok([401, 403].includes(res.statusCode), String(res.statusCode));
    assert.equal(JSON.parse(res.corps).ok, false);
  }
  assert.match(readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), /op === 'piecesrobot'[^\n]*\n[^\n]*compta-classement\\\.yml@refs\\\/heads\\\/main/);
});
