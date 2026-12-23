// Lot A-5a-2a2c, correction de la 1re relecture « non » : RÈGLE DE PRUDENCE GÉNÉRALE (une fonction, mouvementsInverses) au lieu
// d'une liste de cas. Un achat n'est « prouvee » que si AUCUN mouvement inverse (crédit de banque, fait de gérant au crédit ou négatif,
// crédit FEC 20/21 ou de charge, avoir) n'est possiblement lié ; écarté seulement s'il porte un AUTRE bien lu, sans mot distinctif du
// vendeur (même collé) et hors de la racine 20/21 de l'achat. Données inventées : aucun montant, nom ni compte réel (dépôt public) ;
// chaque montant porte la marque « inventé ». Tests vus en échec avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp } from '../compta/preuves/acquisitions.js';
import { b2, c2, cG, fec, par, lignes, unG, forcer } from './aide-acquisitions.js';

/** f1 payé par banque, avec une ligne de banque en plus @param {any} x */
const banque = (x) => { const e = { ...b2, lignes: [...lignes, { id: 'LR', type: 'lmnp', date: '2025-04-20', ...x }] }; return { e, r: acquisitionsLmnp(e) }; };
/** f1 avec des lignes FEC en plus @param {any[]} xs */
const auFec = (...xs) => { const e = { ...b2, fec: [...fec, ...xs.map((x, k) => ({ cle: `fx${k}`, journal: 'OD', ecriture: `ex${k}`, date: '2025-09-01', debit: 0, credit: 0, ...x }))] }; return { e, r: acquisitionsLmnp(e) }; };
const bloque = (/** @type {any} */ r, /** @type {string} */ raison, /** @type {string} */ msg) => {
  const a = par(r, 'f1'); assert.equal(a.statut, 'a-prouver', msg); assert.ok(a.raisons.includes(raison), `${msg} : ${a.raisons}`);
};

test('A-5a-2a2c prudence : référence, achat payé par banque puis par gérant sans mouvement inverse = prouvée', () => {
  assert.equal(par(acquisitionsLmnp(b2), 'f1').statut, 'prouvee');
  assert.equal(par(acquisitionsLmnp(unG), 'f1').statut, 'prouvee');
});

test('A-5a-2a2c prudence : le gérant rembourse (fait contrôlé « ZORGLUB RENO » négatif, même bien) un achat payé par gérant', () => {
  const k2 = { fait: 'k2', montant: -123456, controlee: true, classe: 'depense', sens: 'debit', bien: 'by', date: '2025-04-01', libelle: 'ZORGLUB RENO' }; // inventé
  const e = { ...unG, lignesGerant: [...unG.lignesGerant, k2] };
  bloque(acquisitionsLmnp(e), 'remboursement-gerant-possible', 'gérant négatif');
  assert.ok(cG(forcer(acquisitionsLmnp(e), 'f1', {}), { lignesGerant: e.lignesGerant }).some((y) => y.startsWith('f1')), 'contrôle');
});

test('A-5a-2a2c prudence : fait de gérant au crédit du même montant sur un achat payé par banque', () => {
  const k3 = { fait: 'k3', montant: 123456, controlee: true, classe: 'depense', sens: 'credit', bien: 'by', date: '2025-04-01', libelle: 'REGUL' }; // inventé
  const e = { ...b2, lignesGerant: [k3] };
  bloque(acquisitionsLmnp(e), 'remboursement-gerant-possible', 'gérant crédit');
  assert.ok(c2(forcer(acquisitionsLmnp(e), 'f1', {}), { lignesGerant: e.lignesGerant }).some((y) => y.startsWith('f1')), 'contrôle');
  // sans bien lu : bloque aussi ; autre bien, sans mot du vendeur : écarté
  bloque(acquisitionsLmnp({ ...b2, lignesGerant: [{ ...k3, bien: null }] }), 'remboursement-gerant-possible', 'gérant sans bien');
  assert.equal(par(acquisitionsLmnp({ ...b2, lignesGerant: [{ ...k3, bien: 'bx', montant: 4321 }] }), 'f1').statut, 'prouvee', 'gérant autre bien'); // inventé
  // lot A23b (durcissement) : au montant exact de l'achat, il bloque même rangé sur un autre bien
  bloque(acquisitionsLmnp({ ...b2, lignesGerant: [{ ...k3, bien: 'bx' }] }), 'remboursement-lie', 'gérant autre bien, montant exact');
});

test('A-5a-2a2c prudence : « ZORGLUBSAS » et « ZORGLUB123 » partiels du même bien hors 20/21, ou d\'un autre bien (nom collé)', () => {
  for (const libelle of ['VIR ZORGLUBSAS', 'VIR ZORGLUB123']) {
    for (const bien of ['by', 'bx']) {
      const { e, r } = banque({ montant: 500, pcg: '467000', libelle, bien }); // inventé
      bloque(r, 'remboursement-possible', `${libelle} ${bien}`);
      assert.ok(c2(forcer(r, 'f1', {}), { lignes: e.lignes }).some((y) => y.startsWith('f1')), `contrôle ${libelle}`);
    }
  }
});

test('A-5a-2a2c prudence : crédit classé 2184 (même racine 218), sans bien ou d\'un autre bien, sur l\'achat 218420', () => {
  bloque(banque({ montant: 500, pcg: '2184', libelle: 'VIR RECU', bien: null }).r, 'remboursement-possible', '2184 sans bien'); // inventé
  bloque(banque({ montant: 500, pcg: '2184', libelle: 'VIR RECU', bien: 'bx' }).r, 'remboursement-possible', '2184 autre bien'); // inventé
  bloque(banque({ montant: 500, pcg: '467000', libelle: 'VIR RECU' }).r, 'remboursement-possible', 'crédit sans bien'); // inventé
  bloque(banque({ montant: '5,00', pcg: '467000', libelle: 'VIR RECU' }).r, 'remboursement-montant-illisible', 'montant illisible sans bien');
});

test('A-5a-2a2c prudence : charge « ZORGLUBRENO » du même montant = double passage (recherche collée)', () => {
  const { r } = auFec({ compte: '615000', libelle: 'ZORGLUBRENO', debit: 123456, date: '2025-03-07' }); // inventé
  bloque(r, 'double-passage-charge', 'charge collée');
});

test('A-5a-2a2c prudence : crédit FEC 20/21 partiel d\'un autre sous-compte sans bien ni vendeur, ou crédit de charge sans bien', () => {
  bloque(auFec({ compte: '218100', libelle: 'REGUL DIVERSE', credit: 1000 }).r, 'contre-passation-possible', '218100'); // inventé
  bloque(auFec({ compte: '213400', libelle: 'REGUL DIVERSE', credit: 1000 }).r, 'contre-passation-possible', '213400 sans bien'); // inventé
  bloque(auFec({ compte: '615000', libelle: 'REGUL DIVERSE', credit: 1000 }).r, 'contre-passation-possible', 'charge sans bien'); // inventé
});

test('A-5a-2a2c prudence : un loyer du même bien (706) ne bloque pas, sauf au nom du vendeur', () => {
  assert.equal(par(banque({ montant: 80000, pcg: '706000', libelle: 'LOYER VILLEQRS', bien: 'by' }).r, 'f1').statut, 'prouvee', 'loyer banque'); // inventé
  const loyer = { fait: 'k4', montant: 80000, controlee: true, classe: 'recette', sens: 'credit', bien: 'by', date: '2025-04-01', libelle: 'LOYER AVRIL' }; // inventé
  assert.equal(par(acquisitionsLmnp({ ...b2, lignesGerant: [loyer] }), 'f1').statut, 'prouvee', 'loyer gérant');
  bloque(banque({ montant: 80000, pcg: '706000', libelle: 'VIR ZORGLUB', bien: 'by' }).r, 'remboursement-possible', 'produit au nom du vendeur'); // inventé
  bloque(banque({ montant: 80000, pcg: '706000', libelle: 'LOYER', bien: null }).r, 'remboursement-possible', 'produit sans bien'); // inventé
  bloque(acquisitionsLmnp({ ...b2, lignesGerant: [{ ...loyer, montant: -80000 }] }), 'remboursement-gerant-possible', 'recette négative'); // inventé
});

test('A-5a-2a2c prudence : un crédit d\'un autre bien sans mot du vendeur, hors racine, ne bloque pas', () => {
  assert.equal(par(banque({ montant: 500, pcg: '467000', libelle: 'VIR KRONKO', bien: 'bx' }).r, 'f1').statut, 'prouvee', 'banque'); // inventé
  assert.equal(par(auFec({ compte: '615000', libelle: 'AVOIR KRONKO BOURGXYZ', credit: 1000 }).r, 'f1').statut, 'prouvee', 'charge'); // inventé
  assert.equal(par(auFec({ compte: '213400', libelle: 'REGUL BOURGXYZ', credit: 1000 }).r, 'f1').statut, 'prouvee', 'FEC 213'); // inventé
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'KRONKO', date: '2025-03-20', montant: -500, montant_verifie: true }; // inventé
  assert.equal(par(acquisitionsLmnp({ ...b2, pieces: [...b2.pieces, { ...av, bien: 'bx' }] }), 'f1').statut, 'prouvee', 'avoir autre bien');
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...b2.pieces, av] }), 'f1').raisons.some((x) => x.startsWith('avoir-')), 'avoir sans bien');
  // hors de la portée : avant la facture moins la fenêtre, ou après le 31/12 + la fenêtre
  for (const date of ['2024-12-20', '2026-03-10']) assert.equal(par(banque({ montant: 500, pcg: '467000', libelle: 'VIR ZORGLUB', date }).r, 'f1').statut, 'prouvee', date); // inventé
});

test('A-5a-2a2c prudence : une seule fonction, mouvementsInverses ; anciens cas retirés ; produits écrits en config avec leur raison', () => {
  const src = readFileSync(new URL('../compta/preuves/acquisitions.js', import.meta.url), 'utf8');
  assert.equal((src.match(/function mouvementsInverses\(/g) || []).length, 1);
  assert.ok(!/creditLieAuVendeur|raisonsAvoirs|remboursements\(/.test(src), 'anciens cas retirés');
  const cfg = JSON.parse(readFileSync(new URL('../config/fin-lmnp.json', import.meta.url), 'utf8')).acquisitions.mouvements_inverses;
  assert.ok(Array.isArray(cfg.produits_comptes) && cfg.produits_comptes.length && typeof cfg.produits_source === 'string' && cfg.produits_source.length > 40);
});

test('A-5a-2a2c prudence : tout montant de ce fichier porte la marque « inventé »', () => {
  const t = readFileSync(new URL(import.meta.url), 'utf8').split('\n');
  const nombres = (/** @type {string} */ l) => /\b\d{3,}\b/.test(l.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/\/\/.*$/, ''));
  assert.deepEqual(t.map((l, i) => [i + 1, l]).filter(([, l]) => nombres(String(l)) && !/\/\/ inventé(\s*$| :)/.test(String(l))), []);
});
