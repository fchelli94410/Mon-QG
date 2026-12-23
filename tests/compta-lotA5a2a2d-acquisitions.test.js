// Lot A-5a-2a2d (2e relecture « non » du lot A-5a-2a2c, découpé ; acquisitions-12) : l'exception « loyers et recettes du même bien
// classés en produits » de mouvementsInverses ne laisse plus passer un remboursement ; une ligne d'un autre bien qui nomme le bien de
// l'achat n'est jamais écartée ; les totaux du gérant (« report », « solde ») ne sont pas des mouvements ; nom du vendeur tronqué
// (5 premières lettres) = lié ; fait de gérant positif hors débit/crédit au nom du vendeur = lié. Données inventées : aucun montant, nom ni
// compte réel (dépôt public) ; chaque montant porte la marque « inventé ». Tests vus en échec avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, VERSION_ACQUISITIONS } from '../compta/preuves/acquisitions.js';
import { b2, c2, cG, par, lignes, unG, forcer } from './aide-acquisitions.js';

/** f1 payé par banque, avec une ligne de banque en plus @param {any} x */
const banque = (x) => { const e = { ...b2, lignes: [...lignes, { id: 'LR', type: 'lmnp', date: '2025-04-20', ...x }] }; return { e, r: acquisitionsLmnp(e) }; };
/** f1 payé par banque, avec un fait de gérant en plus @param {any} x */
const gerant = (x) => { const g = { fait: 'k9', controlee: true, bien: 'by', date: '2025-04-01', ...x }; const e = { ...b2, lignesGerant: [g] }; return { e, r: acquisitionsLmnp(e) }; };
const bloque = (/** @type {any} */ r, /** @type {string} */ raison, /** @type {string} */ msg) => {
  const a = par(r, 'f1'); assert.equal(a.statut, 'a-prouver', msg); assert.ok(a.raisons.includes(raison), `${msg} : ${a.raisons}`);
};
const prouvee = (/** @type {any} */ r, /** @type {string} */ msg) => assert.equal(par(r, 'f1').statut, 'prouvee', `${msg} : ${par(r, 'f1').raisons}`);
const CFG = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8')).acquisitions;
const SRC = readFileSync(new URL('../compta/preuves/acquisitions.js', import.meta.url), 'utf8');

test('A-5a-2a2d (GRAVE) : remboursements classés en produits du même bien = à prouver', () => {
  const cas = [
    { montant: 123456, pcg: '706000', libelle: 'REMBOURSEMENT ACHAT ANNULE', bien: 'by' }, // inventé : montant exact de l'achat
    { montant: 500, pcg: '708000', libelle: 'RBT COMMANDE', bien: 'by' }, // inventé
    { montant: 500, pcg: '706000', libelle: '', bien: 'by' }, // inventé : sans libellé
    { montant: 500, pcg: '706000', bien: 'by' }, // inventé : libellé absent
    { montant: 123456, pcg: '706000', libelle: 'LOYER VILLEQRS', bien: 'by' }, // inventé : loyer au montant exact de l'achat
    { montant: 500, pcg: '706000', libelle: 'VIR AIRBNB REMBOURSEMENT', bien: 'by' }, // inventé : plateforme + mot d'annulation
    { montant: 500, pcg: '706000', libelle: 'VIR KRONKO', bien: 'by' }, // inventé : ni plateforme ni mot de location
  ];
  for (const x of cas) {
    const { e, r } = banque(x);
    bloque(r, 'remboursement-possible', JSON.stringify(x));
    assert.ok(c2(forcer(r, 'f1', {}), { lignes: e.lignes }).some((y) => y.startsWith('f1')), `contrôle ${x.libelle}`);
  }
  const g = gerant({ montant: 500, classe: 'recette', sens: 'credit', libelle: 'REMBOURSEMENT ACHAT' }); // inventé
  bloque(g.r, 'remboursement-gerant-possible', 'gérant recette « REMBOURSEMENT ACHAT »');
  bloque(gerant({ montant: 123456, classe: 'recette', sens: 'credit', libelle: 'LOYER AVRIL' }).r, 'remboursement-gerant-possible', 'loyer gérant au montant de l\'achat'); // inventé
  bloque(gerant({ montant: 500, classe: 'recette', sens: 'credit', libelle: '' }).r, 'remboursement-gerant-possible', 'recette sans libellé'); // inventé
});

test('A-5a-2a2d (GRAVE) : un vrai loyer (plateforme ou mot de location) du même bien, d\'un autre montant, ne bloque pas', () => {
  prouvee(banque({ montant: 80000, pcg: '706000', libelle: 'VIR AIRBNB PAYOUT', bien: 'by' }).r, 'plateforme'); // inventé
  prouvee(banque({ montant: 80000, pcg: '706000', libelle: 'LOYER VILLEQRS', bien: 'by' }).r, 'mot de location'); // inventé
  prouvee(gerant({ montant: 80000, classe: 'recette', sens: 'credit', libelle: 'LOYER AVRIL' }).r, 'loyer gérant'); // inventé
});

test('A-5a-2a2d (MOYEN) : « REMBOURSEMENT VILLEQRS » classé sur un autre bien bloque ; « VIR ZORGL » d\'un autre bien bloque', () => {
  const { e, r } = banque({ montant: 500, pcg: '467000', libelle: 'REMBOURSEMENT VILLEQRS', bien: 'bx' }); // inventé
  bloque(r, 'remboursement-possible', 'nomme le bien de l\'achat');
  assert.ok(c2(forcer(r, 'f1', {}), { lignes: e.lignes }).some((y) => y.startsWith('f1')), 'contrôle');
  bloque(gerant({ montant: 500, classe: 'depense', sens: 'credit', bien: 'bx', libelle: 'AVOIR VILLEQRS' }).r, 'remboursement-gerant-possible', 'gérant autre bien'); // inventé
  bloque(banque({ montant: 500, pcg: '467000', libelle: 'VIR ZORGL', bien: 'bx' }).r, 'remboursement-possible', 'vendeur tronqué'); // inventé
  bloque(banque({ montant: 500, pcg: '467000', libelle: 'VIRZORGLX', bien: 'bx' }).r, 'remboursement-possible', 'vendeur tronqué collé'); // inventé
  prouvee(banque({ montant: 500, pcg: '467000', libelle: 'VIR ZORG', bien: 'bx' }).r, '4 lettres seulement : pas lié'); // inventé
});

test('A-5a-2a2d (MOYEN) : un total du gérant (« solde », « report ») au crédit ne bloque pas', () => {
  for (const classe of CFG.mouvements_inverses.classes_totaux_gerant) {
    prouvee(gerant({ montant: 500, classe, sens: 'credit', libelle: 'SOIT A VOTRE CREDIT' }).r, classe); // inventé
    prouvee(gerant({ montant: 500, classe, sens: 'credit', libelle: 'SOLDE', bien: null }).r, `${classe} sans bien`); // inventé
  }
  assert.deepEqual([...CFG.mouvements_inverses.classes_totaux_gerant].sort(), ['report', 'solde']);
  // une ligne non totale au crédit, même texte, bloque toujours
  bloque(gerant({ montant: 500, classe: 'depense', sens: 'credit', libelle: 'SOLDE' }).r, 'remboursement-gerant-possible', 'dépense crédit'); // inventé
});

test('A-5a-2a2d (FAIBLE) : fait de gérant positif hors débit/crédit (absent, detail, memoire) au nom du vendeur = lié', () => {
  for (const sens of [undefined, 'detail', 'memoire']) {
    const { e, r } = gerant({ montant: 500, classe: 'depense', sens, libelle: 'ZORGLUB REGUL' }); // inventé
    bloque(r, 'remboursement-gerant-possible', String(sens));
    assert.ok(c2(forcer(r, 'f1', {}), { lignesGerant: e.lignesGerant }).some((y) => y.startsWith('f1')), `contrôle ${sens}`);
    prouvee(gerant({ montant: 500, classe: 'depense', sens, libelle: 'APPEL CHARGES' }).r, `${sens} sans vendeur`); // inventé
  }
  // payé par gérant : le fait de paiement lui-même (débit au nom du vendeur) ne bloque pas
  const g = { ...unG, lignesGerant: [{ ...unG.lignesGerant[0], libelle: 'ZORGLUB RENO' }] };
  assert.equal(par(acquisitionsLmnp(g), 'f1').statut, 'prouvee');
  assert.deepEqual(cG(acquisitionsLmnp(g), { lignesGerant: g.lignesGerant }), []);
});

test('A-5a-2a2d : config écrite (706 seulement, motifs de loyer lus des intermédiaires, mots d\'annulation) et lue, deux sens', () => {
  const MI = CFG.mouvements_inverses;
  // lot A-5a-2a2e : version suivante (acquisitions-13) et liste complétée (tests/compta-lotA5a2a2e-acquisitions.test.js)
  assert.equal(VERSION_ACQUISITIONS, 'acquisitions-20'); // lot A-5a-6 : version suivante (bien lu dans l'écriture, St/Ste)
  assert.deepEqual(MI.produits_comptes, ['706']);
  for (const m of ['annul', 'avoir', 'extourne', 'rbt', 'regul', 'rejet', 'retour', 'rembours']) assert.ok(MI.mots_annulation.includes(m), m);
  assert.ok(Array.isArray(MI.motifs_loyer.mots) && MI.motifs_loyer.mots.length);
  assert.equal(MI.motifs_loyer.plateformes.fichier, 'config/intermediaires.json');
  for (const k of ['produits_source', 'motifs_loyer_source', 'mots_annulation_source', 'classes_totaux_gerant_source']) assert.ok(typeof MI[k] === 'string' && MI[k].length > 40, k);
  // aucun nom de plateforme écrit dans le code ni dans la config des acquisitions : lus dans config/intermediaires.json
  assert.ok(!/airbnb|booking|abritel/i.test(SRC), 'plateforme en dur dans le code');
  assert.ok(!/airbnb|booking|abritel/i.test(JSON.stringify(MI)), 'plateforme recopiée dans la config');
  // liste fermée config ↔ code, deux sens
  const lues = new Set([...SRC.matchAll(/\bMI\.([a-z_]+)/g)].map((m) => m[1]));
  const ecrites = Object.keys(MI).filter((k) => !k.endsWith('_source'));
  assert.deepEqual([...lues].sort(), ecrites.sort());
  assert.equal((SRC.match(/function mouvementsInverses\(/g) || []).length, 1);
  assert.ok(!/creditLieAuVendeur/.test(SRC));
});

test('A-5a-2a2d : tout montant de ce fichier porte la marque « inventé »', () => {
  const t = readFileSync(new URL(import.meta.url), 'utf8').split('\n');
  const nombres = (/** @type {string} */ l) => /\b\d{3,}\b/.test(l.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/\/\/.*$/, ''));
  assert.deepEqual(t.map((l, i) => [i + 1, l]).filter(([, l]) => nombres(String(l)) && !/\/\/ inventé(\s*$| :)/.test(String(l))), []);
});
