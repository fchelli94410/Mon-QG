// Lot 27 (pièces payées par un gérant, suite du lot 26 ; demande du coordinateur du 21/12/2026). Tests écrits avant le code.
// Données fictives (dépôt public) : montants, noms et lots inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relierGerants, partDuLot, moisDuLibelle } from '../compta/preuves/gerants.js';

const P = (cle, montant, extra = {}) => ({ cle, domaine: 'lmnp', type: 'appel-fonds', vendeur: 'Zorglub Gestion (syndic)', date: '2025-04-08', montant, montant_verifie: true, bien: 'b1', fichier: cle, ...extra });
const L = (fait, montant, extra = {}) => ({ fait, bien: 'b1', periode: '2025-04', date: null, classe: 'depense', sens: 'debit', libelle: 'QUUX AB - Appel de fonds', montant, controlee: true, ...extra });
const lien = (piece) => ({ piece, ligne: null, regle: null, raison: 'aucune ligne au montant' });
const G = (lignes) => [{ source: 'g1', complet: true, lignes }];
const ALIAS = [{ vendeur: 'zorglub gestion', libelle: ['quux ab'], source: 'appel de fonds : quux.example imprimé sous « Syndic » (test fictif)' }];

test('lot 27 : alias sourcé du vendeur (nom commercial imprimé) : la ligne du gérant est reliée', () => {
  const sans = relierGerants({ pieces: [P('p1', 12345)], liens: [lien('p1')], gerants: G([L('f1', 12345)]) });
  assert.equal(sans[0].gerant, undefined, 'sans alias, aucun mot du vendeur dans le libellé');
  const r = relierGerants({ pieces: [P('p1', 12345)], liens: [lien('p1')], gerants: G([L('f1', 12345)]), alias: ALIAS });
  assert.deepEqual(r[0].gerant, { source: 'g1', faits: ['f1'] }); assert.equal(r[0].regle, 'gerant-1:ligne');
});

test('lot 27 : alias sans source écrite : ignoré', () => {
  const r = relierGerants({ pieces: [P('p1', 12345)], liens: [lien('p1')], gerants: G([L('f1', 12345)]), alias: [{ vendeur: 'zorglub gestion', libelle: ['quux ab'] }] });
  assert.equal(r[0].gerant, undefined);
});

test('lot 27 : unicité au montant : une ligne candidate d’autres pièces à d’autres montants reste reliée ; deux pièces au même montant : aucune', () => {
  const autre = P('p2', 54321, { date: '2025-04-20' });
  const r = relierGerants({ pieces: [P('p1', 12345), autre], liens: [lien('p1'), lien('p2')], gerants: G([L('f1', 12345)]), alias: ALIAS });
  assert.equal(r[0].regle, 'gerant-1:ligne');
  const d = relierGerants({ pieces: [P('p1', 12345), P('p2', 12345, { date: '2025-04-20' })], liens: [lien('p1'), lien('p2')], gerants: G([L('f1', 12345)]), alias: ALIAS });
  assert.equal(d[0].gerant, undefined); assert.equal(d[1].gerant, undefined);
});

test('lot 27 : pièces d’un même fichier payées ensemble en une ligne (somme exacte, une seule ligne possible)', () => {
  const ps = [P('x#1', 30000, { fichier: 'x' }), P('x#2', 11111, { fichier: 'x' })];
  const r = relierGerants({ pieces: ps, liens: [lien('x#1'), lien('x#2')], gerants: G([L('f1', 41111)]), alias: ALIAS });
  for (const x of r) { assert.deepEqual(x.gerant, { source: 'g1', faits: ['f1'] }); assert.equal(x.regle, 'gerant-1:fichier'); }
  // un 2e fichier à la même somme : la ligne est ambiguë, aucune
  const ps2 = [...ps, P('y#1', 30000, { fichier: 'y', date: '2025-04-20' }), P('y#2', 11111, { fichier: 'y', date: '2025-04-20' })];
  const a = relierGerants({ pieces: ps2, liens: ps2.map((p) => lien(p.cle)), gerants: G([L('f1', 41111)]), alias: ALIAS });
  assert.ok(a.every((x) => x.gerant === undefined));
  // deux vendeurs différents dans le fichier : jamais
  const mix = [P('z#1', 30000, { fichier: 'z' }), P('z#2', 11111, { fichier: 'z', vendeur: 'Autre Maison' })];
  const m = relierGerants({ pieces: mix, liens: mix.map((p) => lien(p.cle)), gerants: G([L('f1', 41111)]), alias: ALIAS });
  assert.ok(m.every((x) => x.gerant === undefined));
});

test('lot 27 : part du lot imprimée sur l’appel et mois de l’appel lus dans le texte', () => {
  const t = 'APPEL DE FONDS DU 01/03/2025 DU 01/03/2025 ... Total de charges - Appartement (Lot 7) : 166,33 €\nTotal de charges - Appartement (Lot 9) : 12,34 €\nTotal de charges - Parking (Lot 90) : 1,00 €';
  assert.deepEqual(partDuLot(t, '9'), { montant: 1234, mois: '2025-03' });
  assert.equal(partDuLot(t, '8'), null, 'lot absent');
  assert.equal(partDuLot('Total de charges - Appartement (Lot 9) : 12,34 €', '9'), null, 'mois de l’appel absent');
  assert.equal(partDuLot(`${t} Total de charges - Cave (Lot 9) : 2,00 €`, '9'), null, 'deux montants pour le lot : refus');
  assert.equal(partDuLot('APPEL DE FONDS DU 01/03/2025 APPEL DE FONDS DU 01/04/2025 Total de charges - Appartement (Lot 9) : 12,34 €', '9'), null, 'deux mois : refus');
  assert.equal(moisDuLibelle('Appel de fonds Fev 25'), '2025-02');
  assert.equal(moisDuLibelle('Appel de fonds Juil 25'), '2025-07');
  assert.equal(moisDuLibelle('Appel de fonds Juin 25'), '2025-06');
  assert.equal(moisDuLibelle('Appel de fonds Ju 25'), null, 'mois illisible');
  assert.equal(moisDuLibelle('Nos honoraires'), null);
});

test('lot 27 : appel commun à plusieurs lots : la part du lot du gérant, au mois écrit sur la ligne, est reliée', () => {
  const p = P('p1', 99887, { vendeur: 'Copro Exemple', date: '2025-02-15' });
  const parts = new Map([['p1', { montant: 4321, mois: '2025-03' }]]);
  const l = (f, mois, m = 4321) => L(f, m, { libelle: `Appel de fonds ${mois} 25`, periode: '2025-03' });
  const ok = relierGerants({ pieces: [p], liens: [lien('p1')], gerants: G([l('f1', 'Mars'), l('f2', 'Fev')]), parts });
  assert.deepEqual(ok[0].gerant, { source: 'g1', faits: ['f1'], part: 4321, reste: 99887 - 4321 }); assert.equal(ok[0].regle, 'gerant-1:lot');
  // mois différent : jamais, même au bon montant
  assert.equal(relierGerants({ pieces: [p], liens: [lien('p1')], gerants: G([l('f2', 'Fev')]), parts })[0].gerant, undefined);
  // montant ≠ part : jamais
  assert.equal(relierGerants({ pieces: [p], liens: [lien('p1')], gerants: G([l('f1', 'Mars', 4399)]), parts })[0].gerant, undefined);
  // sans part lue : jamais (pas de pourcentage calculé)
  assert.equal(relierGerants({ pieces: [p], liens: [lien('p1')], gerants: G([l('f1', 'Mars')]) })[0].gerant, undefined);
  // deux pièces du même mois : aucune
  const p2 = P('p2', 99887, { vendeur: 'Copro Exemple', date: '2025-02-16' });
  const deux = relierGerants({ pieces: [p, p2], liens: [lien('p1'), lien('p2')], gerants: G([l('f1', 'Mars')]), parts: new Map([...parts, ['p2', { montant: 4321, mois: '2025-03' }]]) });
  assert.ok(deux.every((x) => x.gerant === undefined));
});

test('lot 27 : une ligne déjà prise par une pièce ne sert pas une 2e fois (règle du lot)', () => {
  const a = P('a', 4321, { date: '2025-02-15' });
  const p = P('p1', 99887, { vendeur: 'Copro Exemple', date: '2025-02-15' });
  const r = relierGerants({ pieces: [a, p], liens: [lien('a'), lien('p1')], gerants: G([L('f1', 4321, { libelle: 'QUUX AB - Appel de fonds Mars 25', periode: '2025-03' })]), alias: ALIAS, parts: new Map([['p1', { montant: 4321, mois: '2025-03' }]]) });
  assert.equal(r[0].regle, 'gerant-1:ligne'); assert.equal(r[1].gerant, undefined);
});

test('lot 27 : branché au recalcul des liens : part du lot lue dans le texte gardé de l’appel (config lotCopro)', async () => {
  const { rangerBanque } = await import('../api/_compta_base.js');
  const { depotMemoire } = await import('../api/_pieces.js');
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await import('../api/_faits.js');
  const { createRequire } = await import('node:module');
  const src = createRequire(import.meta.url)('../config/intermediaires.json').sources.find((s) => s.lotCopro);
  assert.ok(src && src.faits && src.faits.bien === src.lotCopro.bien, 'lot de copropriété déclaré sur une source de gérant du même bien');
  const lot = src.lotCopro.lot, emp = 'a'.repeat(64);
  const d = depotMemoire([]); d.faits = creerFaits(stockageMemoire());
  const ligne = L('fait:y', 4321, { bien: src.faits.bien, libelle: 'Appel de fonds Fev 25', periode: '2025-02' });
  const jeuV = { regle: 'r', version_code: 'gerant-v3', lignes: [ligne], a_prouver: [], hors_section: 0, sans_sens: 0, hors_colonne: 0, totaux: {} };
  const jeu = cleJeu(src.id, 2025, jeuV);
  await d.faits.ajouter([[jeu, jeuV], [cleFin(src.id, 2025, new Date('2025-12-31T10:00:00Z')), { jeu, version_code: 'gerant-v3', lignes: 1 }]]);
  d.etat.set('base-pieces:lmnp:2025:F9', { fichier: 'F9', empreinte: emp, pieces: [{ rang: 1, type: 'appel-fonds', vendeur: 'Copro Exemple', date: '2025-01-18', montant: 9999, montant_verifie: true, bien: src.faits.bien }] });
  d.etat.set(`texte-piece:${emp}`, { texte: `APPEL DE FONDS DU 01/02/2025 Total de charges - Appartement (Lot ${lot}) : 43,21 €`, complet: true });
  const r = await rangerBanque({ an: 2025, lignes: [{ id: 'b1', compte: 'c', date: '2025-03-03', montant: -100, libelle: 'X', regle: 'r', type: 'lmnp', pcg: '616100' }] },
    { depot: d, porte: async () => {}, maintenant: () => '2025-12-20T10:00:00.000Z' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const x = d.etat.get('base-liens:2025').liens.find((l) => l.piece === 'F9#1');
  assert.deepEqual(x.gerant, { source: src.id, faits: ['fait:y'], part: 4321, reste: 9999 - 4321 }); assert.equal(x.regle, 'gerant-1:lot');
});

test('lot 27 (relecture 1) : ligne ambiguë pour deux pièces au même montant : jamais donnée à un appel commun ; texte coupé : aucune part ; mois en toutes lettres', () => {
  const a = P('a', 4321, { date: '2025-02-15' }), b = P('b', 4321, { date: '2025-02-16' });
  const p = P('p1', 99887, { vendeur: 'Copro Exemple', date: '2025-02-15' });
  const r = relierGerants({ pieces: [a, b, p], liens: [lien('a'), lien('b'), lien('p1')], gerants: G([L('f1', 4321, { libelle: 'QUUX AB - Appel de fonds Mars 25', periode: '2025-03' })]), alias: ALIAS, parts: new Map([['p1', { montant: 4321, mois: '2025-03' }]]) });
  assert.ok(r.every((x) => x.gerant === undefined));
  assert.equal(moisDuLibelle('Appel de fonds septembre 2025'), '2025-09');
  // ligne d'un autre gérant que celui qui déclare le lot : jamais
  const autre = relierGerants({ pieces: [p], liens: [lien('p1')], gerants: G([L('f1', 4321, { libelle: 'Appel de fonds Mars 25', periode: '2025-03' })]), parts: new Map([['p1', { montant: 4321, mois: '2025-03', source: 'g2' }]]) });
  assert.equal(autre[0].gerant, undefined);
});

test('lot 27 (relecture 1) : règle du fichier seulement si toutes ses pièces sont sans paiement', () => {
  const ps = [P('x#1', 30000, { fichier: 'x' }), P('x#2', 11111, { fichier: 'x' }), P('x#3', 500, { fichier: 'x' })];
  const r = relierGerants({ pieces: ps, liens: [lien('x#1'), lien('x#2'), { piece: 'x#3', ligne: 'B1', regle: 'unique', raison: null }], gerants: G([L('f1', 41111)]), alias: ALIAS });
  assert.ok(r.every((x) => x.gerant === undefined));
});

test('lot 27 (relecture 1) : fin d’année : part d’un appel commun jamais « payée en entier »', async () => {
  const { finAnnee } = await import('../compta/preuves/fin-annee.js');
  const immos = { au: '2025-12-31', total: { dotation: 0 }, sousTotaux: {}, terrains: [], lignes: [
    { numero: 'A1', compte: '218999', bien: 'b1', nature: 'mobilier', debut: '2025-02-15', designation: 'Copro Exemple', valeur: 998.87, duree: 5, amortDebut: 0, dotation: 0, amortFin: 0 }] };
  const p = P('p1', 99887, { vendeur: 'Copro Exemple', date: '2025-02-15', type: 'facture' });
  const r = finAnnee({ an: 2025, immos, fec: [], pieces: [p], liens: [{ piece: 'p1', ligne: null, gerant: { source: 'g1', faits: ['f1'], part: 4321, reste: 95566 } }], biens: [] });
  assert.notEqual(r.acquisitions[0].statut, 'prouvee');
});

test('lot 27 (relecture 2) : gardes de la règle du lot : autre bien, hors fenêtre, ligne déjà prise, part plus grande que la pièce', () => {
  const p = P('p1', 99887, { vendeur: 'Copro Exemple', date: '2025-02-15' });
  const parts = new Map([['p1', { montant: 4321, mois: '2025-03' }]]);
  const l = (extra = {}) => L('f1', 4321, { libelle: 'Appel de fonds Mars 25', periode: '2025-03', ...extra });
  const un = (ls, ps = [p], pa = parts) => relierGerants({ pieces: ps, liens: ps.map((x) => lien(x.cle)), gerants: G(ls), parts: pa, alias: ALIAS });
  assert.equal(un([l()])[0].regle, 'gerant-1:lot');
  assert.equal(un([l({ bien: 'b2' })])[0].gerant, undefined, 'autre bien');
  assert.equal(un([l({ periode: '2025-12' })])[0].gerant, undefined, 'hors fenêtre');
  const prise = P('a', 4321, { date: '2025-02-15' });
  const r = un([l({ libelle: 'QUUX AB - Appel de fonds Mars 25' })], [prise, p]);
  assert.equal(r[0].regle, 'gerant-1:ligne'); assert.equal(r[1].gerant, undefined, 'ligne déjà prise');
  assert.equal(un([l()], [p], new Map([['p1', { montant: 4321, mois: '2025-03' }]]))[0].gerant.reste, 99887 - 4321);
  assert.equal(un([L('f1', 100000, { libelle: 'Appel de fonds Mars 25', periode: '2025-03' })], [p], new Map([['p1', { montant: 100000, mois: '2025-03' }]]))[0].gerant, undefined, 'part > montant');
  assert.equal(un([l()], [{ ...p, type: 'facture' }])[0].gerant, undefined, 'part seulement pour un appel de fonds');
});

test('lot 27 (relecture 2) : gardes de la règle du fichier : autre bien, ligne déjà prise, autre pièce au même montant', () => {
  const ps = [P('x#1', 30000, { fichier: 'x' }), P('x#2', 11111, { fichier: 'x' })];
  const un = (lignes, extra = []) => relierGerants({ pieces: [...ps, ...extra], liens: [...ps, ...extra].map((p) => lien(p.cle)), gerants: G(lignes), alias: ALIAS });
  assert.equal(un([L('f1', 41111)])[0].regle, 'gerant-1:fichier');
  const mix = [P('x#1', 30000, { fichier: 'x' }), P('x#2', 11111, { fichier: 'x', bien: 'b2' })];
  assert.ok(relierGerants({ pieces: mix, liens: mix.map((p) => lien(p.cle)), gerants: G([L('f1', 41111)]), alias: ALIAS }).every((x) => x.gerant === undefined), 'autre bien');
  // une pièce seule au montant de la ligne : la ligne lui revient, jamais au fichier
  const r = un([L('f1', 41111)], [P('s', 41111, { date: '2025-04-20' })]);
  assert.equal(r[2].regle, 'gerant-1:ligne'); assert.equal(r[0].gerant, undefined);
  // deux pièces seules au montant (ambiguës) : la ligne n'est pas donnée au fichier
  const d = un([L('f1', 41111)], [P('s', 41111, { date: '2025-04-20' }), P('t', 41111, { date: '2025-04-21' })]);
  assert.ok(d.every((x) => x.gerant === undefined));
});

test('lot 27 (relecture 2) : part lue seulement sur un texte complet, d’un appel de fonds, avec lot déclaré et sourcé', async () => {
  const { partsDesLots } = await import('../api/_compta_base.js');
  const { depotMemoire } = await import('../api/_pieces.js');
  const emp = 'b'.repeat(64), d = depotMemoire([]);
  const src = [{ id: 'g1', lotCopro: { bien: 'b1', lot: '9', source: 'mandat de gestion du lot 9 (test fictif, source écrite)' } }];
  const p = { cle: 'p1', type: 'appel-fonds', bien: 'b1', empreinte_fichier: emp };
  const texte = 'APPEL DE FONDS DU 01/03/2025 Total de charges - Appartement (Lot 9) : 12,34 €';
  d.etat.set(`texte-piece:${emp}`, { texte, complet: true });
  assert.deepEqual((await partsDesLots(d, [p], src)).get('p1'), { montant: 1234, mois: '2025-03', source: 'g1' });
  assert.equal((await partsDesLots(d, [{ ...p, type: 'facture' }], src)).size, 0, 'pas un appel de fonds');
  assert.equal((await partsDesLots(d, [p], [{ id: 'g1', lotCopro: { bien: 'b1', lot: '9', source: 'court' } }])).size, 0, 'lot sans source écrite');
  assert.equal((await partsDesLots(d, [{ ...p, bien: 'b2' }], src)).size, 0, 'autre bien');
  d.etat.set(`texte-piece:${emp}`, { texte, complet: false });
  assert.equal((await partsDesLots(d, [p], src)).size, 0, 'texte coupé');
});

test('lot 27 (relecture 3) : une ligne ne sert qu’une fois entre règles ; plusieurs lignes possibles : aucune ; alias seulement si tout son vendeur est là', () => {
  const ps = [P('x#1', 30000, { fichier: 'x' }), P('x#2', 11111, { fichier: 'x' })];
  const lot = P('p1', 99887, { vendeur: 'Copro Exemple', date: '2025-04-08' });
  const parts = new Map([['p1', { montant: 41111, mois: '2025-04' }]]);
  const ligneAvril = (f = 'f1') => L(f, 41111, { libelle: 'QUUX AB - Appel de fonds Avr 25' });
  // ligne prise par la règle du fichier : jamais aussi par la règle du lot
  const a = relierGerants({ pieces: [...ps, lot], liens: [...ps, lot].map((p) => lien(p.cle)), gerants: G([ligneAvril()]), alias: ALIAS, parts });
  assert.equal(a[0].regle, 'gerant-1:fichier'); assert.equal(a[2].gerant, undefined);
  // (une ligne prise par « ligne » ou « acomptes » n'est jamais candidate seule d'un fichier : prisAuMontant et pris === 1 ; la garde
  // « déjà prise » de la règle du fichier est une défense en plus)
  // une pièce du fichier hors de la fenêtre de la ligne : jamais
  const loin = [P('x#1', 30000, { fichier: 'x' }), P('x#2', 11111, { fichier: 'x', date: '2024-10-01' })];
  assert.ok(relierGerants({ pieces: loin, liens: loin.map((p) => lien(p.cle)), gerants: G([ligneAvril()]), alias: ALIAS }).every((x) => x.gerant === undefined));
  // deux lignes à la somme du fichier : aucune
  assert.ok(relierGerants({ pieces: ps, liens: ps.map((p) => lien(p.cle)), gerants: G([ligneAvril('f1'), ligneAvril('f2')]), alias: ALIAS }).every((x) => x.gerant === undefined));
  // deux lignes au mois et à la part du lot : aucune
  const deux = relierGerants({ pieces: [lot], liens: [lien('p1')], gerants: G([L('f1', 41111, { libelle: 'Appel de fonds Avr 25' }), L('f2', 41111, { libelle: 'Appel de fonds Avr 25' })]), parts });
  assert.equal(deux[0].gerant, undefined);
  // alias « zorglub gestion » : un vendeur qui n'a que « gestion » n'est pas relié
  assert.equal(relierGerants({ pieces: [P('p9', 12345, { vendeur: 'Gestion Dupont' })], liens: [lien('p9')], gerants: G([L('f1', 12345)]), alias: ALIAS })[0].gerant, undefined);
  // deux vendeurs (tous deux candidats par l'alias) dans le même fichier : jamais
  const mix = [P('z#1', 30000, { fichier: 'z' }), P('z#2', 11111, { fichier: 'z', vendeur: 'Zorglub Gestion SARL' })];
  assert.ok(relierGerants({ pieces: mix, liens: mix.map((p) => lien(p.cle)), gerants: G([ligneAvril()]), alias: ALIAS }).every((x) => x.gerant === undefined));
});
