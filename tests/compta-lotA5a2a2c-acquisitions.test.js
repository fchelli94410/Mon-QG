// Lot A-5a-2a2c (découpé du lot A-5a-2a2b après sa 2e relecture « non »), action 23 (acquisitions de l'exercice, case 028/182).
// Un principe unique pour avoirs, remboursements en banque et crédits FEC : tout crédit lié au vendeur de la facture (UN mot distinctif,
// ou son nom sans espaces) ou un crédit 20/21 du même bien bloque l'achat. Données inventées : aucun montant, nom ni compte réel
// (dépôt public) ; chaque montant porte la marque « inventé ». Tests vus en échec avant le code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acquisitionsLmnp, vendeurAcquisition, lesBiens } from '../compta/preuves/acquisitions.js';
import { b2, c2, fec, par, lignes, pieces, biens, forcer } from './aide-acquisitions.js';

/** acquisition f1 avec une ligne de banque en plus @param {any} x */
const banque = (x) => { const e = { ...b2, lignes: [...lignes, { id: 'LR', type: 'lmnp', bien: 'by', ...x }] }; return { e, a: par(acquisitionsLmnp(e), 'f1') }; };
/** acquisition f1 avec une ligne FEC au crédit en plus @param {any} x */
const credit = (x) => { const e = { ...b2, fec: [...fec, { cle: 'fcp', journal: 'OD', ecriture: 'ecp', debit: 0, ...x }] }; return { e, a: par(acquisitionsLmnp(e), 'f1') }; };

test('A-5a-2a2c (GRAVE) : référence : facture ZORGLUB RENO SASU payée, sans crédit lié = prouvée', () => {
  assert.equal(par(acquisitionsLmnp(b2), 'f1').statut, 'prouvee');
});

test('A-5a-2a2c (GRAVE) : crédit banque avec UN mot distinctif du vendeur, nom collé, ou remboursement total hors fenêtre = remboursement-possible', () => {
  const cas = [
    { date: '2025-04-20', montant: 500, pcg: '467000', libelle: 'VIR ZORGLUB AVOIR' }, // inventé
    { date: '2025-04-20', montant: 500, pcg: '467000', libelle: 'VIR RENO REMBOURSEMENT' }, // inventé
    { date: '2025-04-20', montant: 500, pcg: '467000', libelle: 'VIR ZORGLUBRENO' }, // inventé
    { date: '2025-11-20', montant: 123456, pcg: '467000', libelle: 'VIR ZORGLUB' }, // inventé
    { date: '2025-11-20', montant: 123456, pcg: '467000', libelle: 'VIREMENT RECU' }, // inventé : total, hors fenêtre, sans nom
    { date: '2026-02-10', montant: 500, pcg: '467000', libelle: 'VIR ZORGLUB' }, // inventé : 60 jours après le 31/12
  ];
  for (const x of cas) {
    const { e, a } = banque(x);
    assert.equal(a.statut, 'a-prouver', x.libelle); assert.ok(a.raisons.includes('remboursement-possible'), `${x.libelle} ${a.raisons}`);
    assert.ok(c2(forcer(acquisitionsLmnp(e), 'f1', {}), { lignes: e.lignes }).some((y) => y.startsWith('f1')), `contrôle ${x.libelle}`);
  }
  assert.ok(banque({ date: '2025-04-20', montant: '1,00', pcg: '467000', libelle: 'VIR RENO' }).a.raisons.includes('remboursement-montant-illisible')); // inventé
  // crédit 20/21 du même bien en banque, sans nom
  assert.ok(banque({ date: '2025-09-20', montant: 500, pcg: '218400', libelle: 'VIR RECU' }).a.raisons.includes('remboursement-possible')); // inventé
  // hors portée : autre vendeur d'un autre bien, ou date au-delà de 60 jours après le 31/12, ou autre exercice ; autre bien hors racine 218
  for (const x of [{ date: '2025-04-20', montant: 500, pcg: '467000', libelle: 'VIR KRONKO', bien: 'bx' }, { date: '2026-03-10', montant: 500, pcg: '467000', libelle: 'VIR ZORGLUB' }, // inventé
    { date: '2024-11-20', montant: 500, pcg: '467000', libelle: 'VIR ZORGLUB' }, { date: '2025-09-20', montant: 500, pcg: '213400', libelle: 'VIR RECU', bien: 'bx' }]) { // inventé
    assert.equal(banque(x).a.statut, 'prouvee', `${x.libelle} ${x.date}`);
  }
});

test('A-5a-2a2c (GRAVE) : crédit FEC partiel « AVOIR ZORGLUB » sur un autre compte 218, ou crédit 20/21 du même bien = contre-passation-possible', () => {
  for (const x of [{ date: '2025-09-01', compte: '218400', libelle: 'AVOIR ZORGLUB', credit: 1000 }, // inventé
    { date: '2025-09-01', compte: '218400', libelle: 'AVOIR RENO', credit: 1000 }, // inventé
    { date: '2025-09-01', compte: '218400', libelle: 'AVOIR ZORGLUBRENO', credit: 1000 }, // inventé
    { date: '2025-09-01', compte: '218400', libelle: 'REGUL VILLEQRS', credit: 1000 }]) { // inventé : même bien
    const { e, a } = credit(x);
    assert.equal(a.statut, 'a-prouver', x.libelle); assert.ok(a.raisons.includes('contre-passation-possible'), `${x.libelle} ${a.raisons}`);
    assert.ok(c2(forcer(acquisitionsLmnp(e), 'f1', {}), { fec: e.fec }).some((y) => y.startsWith('f1')), `contrôle ${x.libelle}`);
  }
  assert.ok(!credit({ date: '2025-09-01', compte: '213400', libelle: 'AVOIR KRONKO BOURGXYZ', credit: 1000 }).a.raisons.includes('contre-passation-possible')); // inventé
  // acquisitions-11 : même racine 218 que l'achat = bloque, même d'un autre bien
  assert.ok(credit({ date: '2025-09-01', compte: '218400', libelle: 'AVOIR KRONKO BOURGXYZ', credit: 1000 }).a.raisons.includes('contre-passation-possible')); // inventé
});

test('A-5a-2a2c (GRAVE) : avoir au nom collé ou d\'un seul mot distinctif = avoir-vendeur (même principe)', () => {
  const av = { cle: 'pa', domaine: 'lmnp', type: 'avoir', date: '2025-03-20', montant: -500, montant_verifie: true, bien: 'by' }; // inventé
  for (const v of ['ZORGLUBRENO', 'RENO', 'ZORGLUB']) {
    const a = par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: v }] }), 'f1');
    assert.ok(a.raisons.includes('avoir-vendeur'), `${v} ${a.raisons}`);
  }
  assert.ok(par(acquisitionsLmnp({ ...b2, pieces: [...pieces, { ...av, vendeur: 'ZORGLUBRENO', date: '2025-10-20' }] }), 'f1').raisons.includes('avoir-hors-fenetre'));
});

test('A-5a-2a2c : une seule fonction pour avoirs, remboursements et crédits FEC (acquisitions-11 : mouvementsInverses)', () => {
  const src = readFileSync(new URL('../compta/preuves/acquisitions.js', import.meta.url), 'utf8');
  assert.equal((src.match(/function mouvementsInverses\(/g) || []).length, 1, 'définie une fois');
  assert.equal((src.match(/mouvementsInverses\(l, /g) || []).length, 2, 'appelée une fois, pour tout achat');
});

test('A-5a-2a2c (FAIBLE) : lien { ligne, lignes } divergent = paiement-lien-illisible, jamais une des deux prise', () => {
  const e = { ...b2, liens: [{ piece: 'p1', ligne: 'Lzz', lignes: ['L1'] }] };
  const a = par(acquisitionsLmnp(e), 'f1');
  assert.equal(a.statut, 'a-prouver'); assert.ok(a.raisons.includes('paiement-lien-illisible'), a.raisons.join());
  assert.ok(c2(forcer(acquisitionsLmnp(e), 'f1', {}), { liens: e.liens }).some((y) => y.startsWith('f1')));
  for (const l of [{ piece: 'p1', ligne: 'L1', lignes: ['L1'] }, { piece: 'p1', lignes: ['L1'] }, { piece: 'p1', ligne: 'L1' }]) {
    assert.equal(par(acquisitionsLmnp({ ...b2, liens: [l] }), 'f1').statut, 'prouvee', JSON.stringify(l));
  }
  assert.ok(par(acquisitionsLmnp({ ...b2, liens: [{ piece: 'p1', ligne: 'L1', lignes: 'L1' }] }), 'f1').raisons.includes('paiement-lien-illisible'), 'lignes non tableau');
});

test('A-5a-2a2c (FAIBLE) : « œ » et « æ » lus « oe » et « ae » (vendeur, libellé, bien), joindre.js inchangé', () => {
  const B = lesBiens(biens);
  assert.equal(vendeurAcquisition('SŒURETTE', 'SOEURETTE VILLEQRS', B), 'soeurette');
  assert.equal(vendeurAcquisition('SOEURETTE', 'SŒURETTE VILLEQRS', B), 'soeurette');
  assert.equal(vendeurAcquisition('CÆSARIX', 'CAESARIX VILLEQRS', B), 'caesarix');
  assert.equal(lesBiens([{ id: 'bz', nom: 'Cœurville' }]).duLibelle('ACHAT COEURVILLE'), 'bz');
  // avoir « SŒURETTE » pour une facture « SOEURETTE » : même vendeur
  const e = { ...b2, pieces: [{ ...pieces[0], vendeur: 'SOEURETTE' }, { cle: 'pa', domaine: 'lmnp', type: 'avoir', vendeur: 'SŒURETTE', date: '2025-03-20', montant: -500, montant_verifie: true, bien: 'by' }], // inventé
    fec: fec.map((l) => (l.cle === 'f1' ? { ...l, libelle: 'SOEURETTE VILLEQRS' } : l)) };
  assert.ok(par(acquisitionsLmnp(e), 'f1').raisons.includes('avoir-vendeur'));
  const joindre = readFileSync(new URL('../compta/preuves/joindre.js', import.meta.url), 'utf8');
  assert.ok(!/œ|æ/.test(joindre), 'joindre.js non modifié');
});

test('A-5a-2a2c (FAIBLE) : tout montant de ce fichier porte la marque « inventé »', () => {
  const t = readFileSync(new URL(import.meta.url), 'utf8').split('\n');
  const nombres = (/** @type {string} */ l) => /\b\d{3,}\b/.test(l.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/\/\/.*$/, ''));
  assert.deepEqual(t.map((l, i) => [i + 1, l]).filter(([, l]) => nombres(String(l)) && !/\/\/ inventé(\s*$| :)/.test(String(l))), []);
});
