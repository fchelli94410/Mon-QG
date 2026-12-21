// Lot A-3b-2 (21/12/2026, feuille de route LMNP action 15) : le juge des lignes « pièce » (étape 5) ne laisse plus rien « à trancher ».
// Chaque ligne a l'un de deux états, et aucun autre :
//   reliee   : par une règle de lien ÉCRITE (id dans config/pieces-juge.json › regles) ;
//   aProuver : avec une raison de la LISTE FERMÉE (config/pieces-juge.json › raisons : ce qui manque, où on a cherché).
// Test bloquant « 0 ligne classée hors règle ». Interdits (règle 2) : lien par montant seul, pièce au nom non daté reliée par
// supposition, choix entre plusieurs pièces, quote-part non prouvée. Plus les MOYEN reportés du lot A-3b-1 (lecture.mjs, ocr-page.js).
// Données inventées (dépôt public, règle 11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jugerPieces, controlerJuge, relierPieces, VERSION_RELIER } from '../compta/preuves/relier.js';
import { VERSIONS_SANS_OCR_EGALES, versionTexte } from '../compta/preuves/lecture.mjs';
import { etatOsd } from '../compta/preuves/ocr-page.js';

const JUGE = JSON.parse(readFileSync(new URL('../config/pieces-juge.json', import.meta.url), 'utf8'));
const MOTIFS = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8')).piecesBiens.paiements;

// toutes les branches du juge, sur des lignes inventées
const lignes = 'abcdefghijklmnop'.split('').map((id) => ({ id }));
const r = {
  reliees: [
    { ligne: 'a', dossier: 'Arles', piece: 'p1', plusieurs: false, par: 'nom', hors: null },
    { ligne: 'b', dossier: 'Arles', piece: 'p2', plusieurs: false, par: 'facture', hors: 0 },
    { ligne: 'c', dossier: 'Arles', piece: 'p3', plusieurs: false, par: 'somme', hors: null },
    { ligne: 'd', dossier: 'Arles', piece: null, plusieurs: true, par: null, hors: null },
    { ligne: 'e', dossier: 'Saint-Maurice', piece: 'p4', plusieurs: false, par: 'nom', hors: null },
    { ligne: 'k', dossier: 'Arles', piece: 'p5', plusieurs: false, par: 'somme', hors: 0 },
    { ligne: 'l', dossier: 'Arles', piece: 'p6', plusieurs: false, par: 'facture', hors: 0, horsNom: true },
  ],
  ambigues: [{ ligne: 'f', dossiers: ['Arles', 'Courbevoie'] }],
  candidats: [{ ligne: 'g', dossiers: ['Arles'] }],
  sansPiece: [{ ligne: 'h' }, { ligne: 'i' }, { ligne: 'j' }, { ligne: 'm' }, { ligne: 'n' }, { ligne: 'o' }],
};
const mails = new Map([['h', { complet: true, avecMontant: 0 }], ['i', { complet: true, avecMontant: 1 }], ['j', { complet: false, avecMontant: 0 }], ['n', { complet: true, avecMontant: 0 }]]);
const de = (v, id) => v.verdicts.find((x) => x.ligne === id);

test('liste fermée : chaque règle et chaque raison a son id, son texte ; chaque raison dit ce qui manque et où on a cherché', () => {
  assert.ok(Array.isArray(JUGE.regles) && JUGE.regles.length >= 4);
  assert.ok(Array.isArray(JUGE.raisons) && JUGE.raisons.length >= 10);
  for (const x of JUGE.regles) for (const k of ['id', 'texte', 'faits']) assert.ok(typeof x[k] === 'string' && x[k].length > 10 || (k === 'id' && x.id), `${x.id} ${k}`);
  for (const x of JUGE.raisons) for (const k of ['id', 'texte', 'manque', 'cherche']) assert.ok(typeof x[k] === 'string' && x[k].length >= 3, `${x.id} ${k}`);
  const ids = [...JUGE.regles, ...JUGE.raisons].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, 'ids uniques');
  // aucune règle par montant seul (règle 2)
  for (const x of JUGE.regles) assert.match(x.faits, /mot entier du libellé/, `${x.id} : un 2e fait lu en plus du montant`);
});

test('deux états seulement : reliee (règle écrite) ou aProuver (raison de la liste fermée) ; « aTrancher » disparu', () => {
  const v = jugerPieces(lignes, r, { mails, quotePartAProuver: ['Saint-Maurice'], dossiersComplets: true, presents: new Set(['m']), pagesBlanches: 0, juge: JUGE });
  assert.ok(v.verdicts.every((x) => x.verdict === 'reliee' || x.verdict === 'aProuver'), JSON.stringify(v.verdicts));
  assert.deepEqual(Object.keys(v.compte).sort(), ['aProuver', 'reliee']);
  assert.deepEqual(v.horsRegle, []);
  assert.deepEqual([de(v, 'a').verdict, de(v, 'a').regle], ['reliee', 'piece-nom-mot']);
  assert.deepEqual([de(v, 'b').verdict, de(v, 'b').regle], ['reliee', 'facture-datee-mot']);
  assert.deepEqual([de(v, 'k').verdict, de(v, 'k').regle], ['reliee', 'somme-factures-mot']);
  assert.deepEqual([de(v, 'l').verdict, de(v, 'l').regle], ['reliee', 'facture-datee-nom-non-date']);
  assert.deepEqual([de(v, 'c').verdict, de(v, 'c').raison], ['aProuver', 'part-hors-bien-non-lue']);
  assert.deepEqual([de(v, 'd').verdict, de(v, 'd').raison], ['aProuver', 'plusieurs-pieces']);
  assert.deepEqual([de(v, 'e').verdict, de(v, 'e').raison], ['aProuver', 'quote-part']);
  assert.deepEqual([de(v, 'f').verdict, de(v, 'f').raison], ['aProuver', 'plusieurs-biens']);
  assert.deepEqual([de(v, 'g').verdict, de(v, 'g').raison], ['aProuver', 'montant-seul']);
  assert.deepEqual([de(v, 'h').verdict, de(v, 'h').raison, de(v, 'h').prudence], ['aProuver', 'aucune-piece', 'non-deductible']);
  assert.deepEqual([de(v, 'i').verdict, de(v, 'i').raison], ['aProuver', 'montant-dans-un-mail']);
  assert.deepEqual([de(v, 'j').verdict, de(v, 'j').raison], ['aProuver', 'mails-non-finis']);
  assert.deepEqual([de(v, 'm').verdict, de(v, 'm').raison], ['aProuver', 'nom-non-date']);
  assert.deepEqual([de(v, 'o').verdict, de(v, 'o').raison], ['aProuver', 'mails-non-fouilles']);
  assert.deepEqual([de(v, 'p').verdict, de(v, 'p').raison], ['aProuver', 'non-rapprochee']);
  assert.deepEqual(v.compte, { reliee: 4, aProuver: 12 });
  assert.ok(!JSON.stringify(v).includes('aTrancher'));
});

test('pièces non toutes lues, ou page jugée blanche par l\'OCR (MOYEN 3 du lot A-3b-1) : l\'absence n\'est jamais prouvée', () => {
  const nonLues = jugerPieces(lignes, r, { mails, dossiersComplets: false, juge: JUGE });
  assert.equal(de(nonLues, 'h').raison, 'pieces-non-toutes-lues');
  // une page blanche n'est pas une page lue : « aucune pièce » impossible, même dossiers complets et mails fouillés
  const blanches = jugerPieces(lignes, r, { mails, dossiersComplets: true, pagesBlanches: 2, juge: JUGE });
  assert.equal(de(blanches, 'h').raison, 'pages-blanches');
  assert.equal(de(blanches, 'n').raison, 'pages-blanches');
  assert.ok(!blanches.verdicts.some((x) => x.raison === 'aucune-piece'));
});

test('chaque id produit par le juge est dans la liste fermée, et chaque id de la liste est produit (listes en accord)', () => {
  const vus = new Set();
  for (const o of [
    { mails, quotePartAProuver: ['Saint-Maurice'], dossiersComplets: true, presents: new Set(['m']) },
    { mails, dossiersComplets: false },
    { mails, dossiersComplets: true, pagesBlanches: 1 },
  ]) for (const x of jugerPieces(lignes, r, { ...o, juge: JUGE }).verdicts) vus.add(x.regle || x.raison);
  assert.deepEqual([...vus].sort(), [...JUGE.regles, ...JUGE.raisons].map((x) => x.id).sort());
});

test('test bloquant « 0 ligne classée hors règle » : un verdict sans règle écrite ou sans raison de la liste fermée est signalé', () => {
  assert.deepEqual(controlerJuge([{ ligne: 'a', verdict: 'reliee', regle: 'piece-nom-mot' }, { ligne: 'b', verdict: 'aProuver', raison: 'montant-seul' }], JUGE), []);
  const h = controlerJuge([
    { ligne: 'a', verdict: 'aTrancher', raison: 'montant-seul' },
    { ligne: 'b', verdict: 'reliee' },
    { ligne: 'c', verdict: 'reliee', regle: 'ressemblance' },
    { ligne: 'd', verdict: 'aProuver', raison: 'autre chose' },
    { ligne: 'e', verdict: 'aProuver' },
    { ligne: 'f', verdict: 'sansPiece' },
  ], JUGE);
  assert.deepEqual(h.map((x) => x.ligne), ['a', 'b', 'c', 'd', 'e', 'f']);
  // sans liste fermée lue : tout est hors règle (jamais « tout va bien » par défaut)
  assert.equal(controlerJuge([{ ligne: 'a', verdict: 'reliee', regle: 'piece-nom-mot' }], null).length, 1);
});

const p = (dossier, nom, texte) => ({ dossier, nom, id: `${dossier}/${nom}`, texte });
const l = (id, date, montant, libelle = 'PRLV SEPA FOURNISSEUR X') => ({ id, date, montant, libelle });
const facture = (date, ref, total, nom = 'Fournisseur') => `${nom}\nDate ${date}\nRéférence de paiement ${ref}\nTotal à payer ${total} €\n`;

test(`règle « facture-datee-nom-non-date » (${VERSION_RELIER}) : pièce au nom non daté reliée seulement par une facture datée dans son texte + mot entier du libellé`, () => {
  assert.equal(VERSION_RELIER, 'relier-5');
  const horsNom = [p('Arles', 'Factures fournisseur.pdf', facture('10.03.2025', 'ABC123456', '45,95'))]; // inventé
  const r1 = relierPieces([l('a', '2025-03-20', -4595)], [], MOTIFS, horsNom); // inventé
  assert.equal(r1.reliees.length, 1);
  assert.deepEqual([r1.reliees[0].par, r1.reliees[0].horsNom, r1.reliees[0].piece], ['facture', true, 'Arles/Factures fournisseur.pdf']);
  // montant seul dans la pièce au nom non daté (sans facture datée) : jamais relié
  const r2 = relierPieces([l('a', '2025-03-20', -4595)], [], MOTIFS, [p('Arles', 'Divers.pdf', 'Fournisseur total 45,95')]); // inventé
  assert.equal(r2.reliees.length, 0);
  // facture datée hors fenêtre (date de la ligne plus de 30 jours après) : jamais relié
  const r3 = relierPieces([l('a', '2025-05-20', -4595)], [], MOTIFS, horsNom); // inventé
  assert.equal(r3.reliees.length, 0);
  // sans mot du libellé dans la pièce : candidat (montant seul), jamais relié
  const r4 = relierPieces([l('a', '2025-03-20', -4595, 'CB AUTREMARCHAND')], [], MOTIFS, horsNom); // inventé
  assert.deepEqual([r4.reliees.length, r4.candidats.length], [0, 1]);
  // deux pièces possibles (une datée par son nom, une au nom non daté) : plusieurs, jamais un choix
  const r5 = relierPieces([l('a', '2025-03-20', -4595)], [p('Arles', '2025-03 - Fournisseur.pdf', 'Fournisseur 45,95')], MOTIFS, horsNom); // inventé
  assert.deepEqual([r5.reliees[0].plusieurs, r5.reliees[0].piece], [true, null]);
  // pièces datées seules : résultat inchangé quand la liste au nom non daté est vide
  assert.deepEqual(relierPieces([l('a', '2025-03-20', -4595)], [p('Arles', '2025-03 - Fournisseur.pdf', 'Fournisseur 45,95')], MOTIFS).reliees[0].horsNom, undefined); // inventé
});

test('MOYEN 1 du lot A-3b-1 : la version « texte » couvre les lecteurs .xls, .doc, .msg (texteXls compris)', () => {
  const src = readFileSync(new URL('../compta/preuves/lecture.mjs', import.meta.url), 'utf8');
  const corps = src.slice(src.indexOf('export function versionTexte'), src.indexOf('/** version des requêtes'));
  for (const f of ['lireXls', 'lireDoc', 'lireMsg', 'texteXls', 'parFichier', 'OUTILS_BUREAU']) assert.ok(corps.includes(`${f}`), f);
  const outils = /const OUTILS_BUREAU = .*/.exec(src)?.[0] || '';
  for (const o of ['xls2csv', 'catdoc', 'msgconvert']) assert.ok(outils.includes(`'${o}'`), o);
  assert.match(versionTexte({ outils: false }), /^[0-9a-f]{16}$/);
});

test('MOYEN 2 du lot A-3b-1 : la liste des versions de lecture sans OCR réemployées est figée (aucun ajout)', () => {
  assert.deepEqual([...VERSIONS_SANS_OCR_EGALES], ['0fcd95d7821ac93b']);
  assert.ok(Object.isFrozen(VERSIONS_SANS_OCR_EGALES));
});

test('FAIBLE du lot A-3b-1 : détection d\'orientation (psm 0) en échec = « indisponible », tracée, page lue sans rotation', () => {
  assert.deepEqual(etatOsd({ status: 0, stdout: 'Rotate: 90\nOrientation confidence: 9.1\n' }), { deg: 90, disponible: true });
  assert.deepEqual(etatOsd({ status: 1, stdout: '', stderr: 'Too few characters' }), { deg: 0, disponible: false });
  assert.deepEqual(etatOsd({ status: null, error: new Error('ENOENT'), stdout: '' }), { deg: 0, disponible: false });
  assert.deepEqual(etatOsd({ status: 0, stdout: 'rien' }), { deg: 0, disponible: false });
  const src = readFileSync(new URL('../compta/preuves/pieces-classement.mjs', import.meta.url), 'utf8');
  assert.match(src, /orientation indisponible/);
});

test('robot « Classement » : lignes hors règle = erreur bloquante affichée (::error::), aucun « à trancher » dans le journal', () => {
  const pc = readFileSync(new URL('../compta/preuves/pieces-classement.mjs', import.meta.url), 'utf8');
  const cl = readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8');
  assert.match(pc, /::error::juge des pièces/);
  assert.match(cl, /horsRegle/);
  assert.ok(!/aTrancher|à trancher/.test(pc));
  assert.ok(!/aTrancher/.test(readFileSync(new URL('../compta/preuves/relier.js', import.meta.url), 'utf8')));
});
