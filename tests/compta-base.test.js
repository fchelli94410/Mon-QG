// Lot 13 (plan de reconstruction, étape 5) : base des pièces. Tout ce qui est lu une fois est rangé dans qg_etat et n'est plus
// jamais relu : pièces notées par Claude (noter_pieces), texte des pièces lues (texte-piece:<sha>), lignes de banque classées
// (op basebanque du robot « Classement »), liens pièce ↔ ligne (joindre), recherche par filtre (chercher_base).
// Données de test INVENTÉES (dépôt public) ; aucun réseau : dépôts en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece, sansInterne } from '../api/_verite.js';
import { OUTILS, garderEmpreintes } from '../api/_outils_notes.js';
import { noterPieces, chercherBase, rangerBanque, garderTextes, TYPES_PIECE, CLE_TEXTE, MAX_TEXTE, montantEnCentimes } from '../api/_compta_base.js';
import { joindre, motsDuVendeur } from '../compta/preuves/joindre.js';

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
  assert.equal(g.pieces[0].bien, 'biena', 'bien du dossier par défaut');
  assert.equal(g.pieces[0].devise, 'EUR');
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

test('noter_pieces : scan sans texte : montant gardé mais non vérifié ; vérifié par le texte OCR gardé', async () => {
  const d = depot();
  const t = { type: 'ticket', vendeur: 'Magasin Essai', date: '2025-05-30', montant: '5,50', preuve: 'Ticket total 5,50 EUR' };
  const r = await noterPieces({ ...base, id: 'P3', empreinte: SHA3, pieces: [t] }, o(d));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(d.etat.get('base-pieces:lmnp:2025:P3').pieces[0].montant_verifie, false);
  d.etat.set(CLE_TEXTE + SHA3, { texte: 'MAGASIN ESSAI\nTOTAL 5,50 EUR', origine: 'ocr', complet: true });
  await noterPieces({ ...base, id: 'P3', empreinte: SHA3, pieces: [t] }, o(d));
  assert.equal(d.etat.get('base-pieces:lmnp:2025:P3').pieces[0].montant_verifie, true);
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
const P = (cle, date, montant, vendeur, extra = {}) => ({ cle, type: 'facture', vendeur, date, montant, ...extra });

test('mots du vendeur : accents et mots vides retirés, 3 lettres au moins', () => {
  assert.deepEqual(motsDuVendeur('Électricité Dupont SARL'), ['electricite', 'dupont']);
  assert.deepEqual(motsDuVendeur('SA de la Rue'), ['rue']);
});

test('joindre a : même montant, débit, fenêtre de dates, mot du vendeur = lien unique', () => {
  const r = joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], [L('l1', '2025-03-10', -4210, 'PRLV FOURNISSEUR TEST REF 12'), L('l2', '2025-03-10', -4210, 'VIR AUTRE')]);
  assert.deepEqual(r, [{ piece: 'p1', ligne: 'l1', regle: 'unique', raison: null }]);
});

test('joindre : jamais par le montant seul ; raisons dites', () => {
  const ls = [L('l1', '2025-03-10', -4210, 'VIR UN AMI')];
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls)[0].ligne, null);
  assert.match(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], ls)[0].raison, /vendeur absent/);
  assert.match(joindre([P('p1', '2025-03-04', 999, 'Fournisseur Test')], ls)[0].raison, /aucune ligne au montant/);
  assert.match(joindre([P('p1', null, 4210, 'Fournisseur Test')], ls)[0].raison, /manquant/);
  assert.match(joindre([P('p1', '2025-03-04', null, 'Fournisseur Test')], ls)[0].raison, /manquant/);
  // crédit au même montant pour une dépense : refusé (sens)
  assert.equal(joindre([P('p1', '2025-03-04', 4210, 'Fournisseur Test')], [L('l1', '2025-03-10', 4210, 'FOURNISSEUR TEST')])[0].ligne, null);
  // avoir (montant négatif) : relié à un crédit
  assert.equal(joindre([P('a1', '2025-03-04', -1000, 'Fournisseur Test')], [L('l1', '2025-03-08', 1000, 'REMB FOURNISSEUR TEST')])[0].ligne, 'l1');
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
  // 4e facture sans ligne libre
  const r4 = joindre([...ps, P('f-x', '2025-05-02', 1500, 'Operateur Box')], ls).find((x) => x.piece === 'f-x');
  assert.equal(r4.ligne, null); assert.match(r4.raison, /déjà/);
});

test('joindre c : pièces d’une même ref_paiement : somme reliée à une seule ligne Amazon', () => {
  const ps = [P('a1', '2025-04-02', 1999, 'Boutique Test', { ref_paiement: 'REF-A' }), P('a2', '2025-04-03', 3001, 'Boutique Test', { ref_paiement: 'REF-A' })];
  const ls = [L('l1', '2025-04-05', -5000, 'CB AMZN MKTP FR'), L('l2', '2025-04-05', -5000, 'CB AUTRE')];
  const r = joindre(ps, ls);
  assert.deepEqual(r.map((x) => [x.piece, x.ligne, x.regle]), [['a1', 'l1', 'ref_paiement'], ['a2', 'l1', 'ref_paiement']]);
  // sans ligne Amazon : pas de lien
  assert.equal(joindre(ps, [ls[1]]).every((x) => x.ligne === null), true);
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
    { type: 'facture', vendeur: 'Boutique Test', date: '2025-04-02', montant: '19,99', ref_paiement: 'REF-A', preuve: 'Facture 1 Total à payer 19,99' },
    { type: 'facture', vendeur: 'Boutique Test', date: '2025-04-03', montant: '30,01', ref_paiement: 'REF-A', preuve: 'Facture 2 Total à payer 30,01' }] }, o(d));
  const r = await rangerBanque({ an: 2025, lignes: lignesRobot }, { depot: d, maintenant: () => 'x' });
  assert.deepEqual(r, { ok: true, an: 2025, lignes: 3, pieces: 3, reliees: 3, sans_lien: 0 });
  assert.equal(d.etat.get('base-banque:2025').lignes.length, 3);
  const liens = d.etat.get('base-liens:2025').liens;
  assert.equal(liens.find((x) => x.piece === 'P1#1').ligne, 'c1|e1|1#0');
  assert.equal(liens.find((x) => x.piece === 'P2#2').regle, 'ref_paiement');
  assert.match((await rangerBanque({ an: 2025, lignes: [{ ...lignesRobot[0], montant: 42.1 }] }, { depot: d })).erreur, /ligne 1/);
  assert.match((await rangerBanque({ an: 'x', lignes: [] }, { depot: d })).erreur, /année/);
});

test('op basebanque : réservée au robot « Classement » (même garde que mailpj)', () => {
  const route = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8');
  assert.match(route, /'mailpj', 'basebanque'\]\.includes\(String\(op\)\)/);
  assert.match(route, /op === 'basebanque'[\s\S]{0,300}compta-classement\\\.yml@refs\\\/heads\\\/main/);
  const robot = readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8');
  assert.match(robot, /appli\('op=basebanque'/);
});

// ---------- chercher_base ----------
test('chercher_base : filtres (q, bien, mois, type, thème), somme, lien de chaque pièce, temps', async () => {
  const d = depot();
  await noterPieces({ ...base, pieces: [fac, { ...fac, numero: 'F-2', date: '2025-04-04', montant: '7,00', theme: 'eau', preuve: 'Facture F-2 total 7,00' }] }, o(d));
  await noterPieces({ ...base, id: 'P3', empreinte: SHA3, pieces: [{ type: 'ticket', vendeur: 'Magasin Essai', date: '2025-03-30', montant: '5,50', bien: 'bienb', remarque: 'ampoules', preuve: 'Ticket total 5,50 EUR' }] }, o(d));
  await rangerBanque({ an: 2025, lignes: lignesRobot }, { depot: d });
  const tout = await chercherBase({ table: 'pieces', an: 2025 }, { depot: d });
  assert.equal(tout.nombre, 3); assert.equal(tout.somme, '54,60'); assert.equal(typeof tout.ms, 'number');
  const mars = await chercherBase({ table: 'pieces', an: 2025, domaine: 'lmnp', mois: '2025-03' }, { depot: d });
  assert.equal(mars.nombre, 2); assert.equal(mars.somme, '47,60');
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
  assert.equal(li.nombre, 3);
  assert.equal((await chercherBase({ table: 'pieces', an: 2025, max: 1 }, { depot: d })).lignes.length, 1);
  assert.match((await chercherBase({ table: 'autre', an: 2025 }, { depot: d })).erreur, /table/);
});

test('chercher_base : une lecture groupée par table (pas une lecture par fichier)', async () => {
  const d = depot();
  for (const [id, sha] of [['P1', SHA], ['P2', SHA2]]) await noterPieces({ ...base, id, empreinte: sha, pieces: [] }, o(d));
  let unes = 0, groupes = 0;
  const lire = d.etatLire.bind(d);
  d.etatLire = async (c) => { unes++; return lire(c); };
  d.etatPlusieurs = async (cles) => { groupes++; return new Map(cles.map((c) => [c, d.etat.get(c) ?? null])); };
  await chercherBase({ table: 'pieces', an: 2025, domaine: 'lmnp' }, { depot: d });
  assert.equal(groupes, 2, 'index groupés, puis pièces groupées'); assert.equal(unes, 1, 'liens');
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
  assert.deepEqual(n.inputSchema.required, ['id', 'empreinte', 'pieces']);
  assert.deepEqual(n.inputSchema.properties.pieces.items.properties.type.enum, TYPES_PIECE);
  assert.equal(n.inputSchema.properties.pieces.maxItems, 60);
  assert.equal(c.annotations.readOnlyHint, true);
  assert.deepEqual(c.inputSchema.properties.table.enum, ['pieces', 'banque', 'liens']);
});
