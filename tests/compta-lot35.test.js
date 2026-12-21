// Lot 35 (action 13 de la feuille de route : pièces des gérants reliées aux lignes des comptes rendus). Tests écrits avant le code.
// Données fictives (dépôt public) : montants, noms, lots et périodes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relierGerants, partDuLot, moisDuLibelle, periodeImprimee } from '../compta/preuves/gerants.js';

const P = (cle, montant, extra = {}) => ({ cle, domaine: 'lmnp', type: 'appel-fonds', vendeur: 'Zorglub Gestion (syndic)', date: '2025-05-20', montant, montant_verifie: true, bien: 'b1', fichier: cle, ...extra });
const L = (fait, montant, extra = {}) => ({ fait, bien: 'b1', periode: '2025-09', date: '2025-09-12', classe: 'depense', sens: 'debit', libelle: '12/09/2025 QUUX AB - Appel de fonds - 01/09/2025 au 30/11/2025', montant, controlee: true, ...extra });
const lien = (piece) => ({ piece, ligne: null, regle: null, raison: 'aucune ligne au montant' });
const G = (lignes) => [{ source: 'g1', complet: true, lignes }];
const ALIAS = [{ vendeur: 'zorglub gestion', libelle: ['quux ab'], source: 'appel de fonds : quux.example imprimé sous « Syndic » (test fictif)' }];

test('lot 35 : mois de la ligne du gérant en toutes lettres avec l’année entière, ou au 1er du mois ; un trimestre n’est pas un mois', () => {
  assert.equal(moisDuLibelle('Appel de Fonds Juin 2025'), '2025-06');
  assert.equal(moisDuLibelle('Appel de Fonds 01/07/2025'), '2025-07');
  assert.equal(moisDuLibelle('Appel de fonds Fev 25'), '2025-02', 'forme du lot 27 gardée');
  assert.equal(moisDuLibelle('Appel de fonds du 2ème Trim 25'), null);
  assert.equal(moisDuLibelle('Appel de Fonds 15/07/2025'), null, 'pas le 1er du mois : illisible');
  assert.equal(moisDuLibelle('Appel de Fonds 01/13/2025'), null, 'mois impossible');
  assert.equal(moisDuLibelle('Appel de Fonds Juin 2025 Juillet 2025'), null, 'deux mois : illisible');
  assert.equal(moisDuLibelle('12/09/2025 QUUX AB - Appel de fonds - 01/09/2025 au 30/11/2025'), null, 'période, pas un mois (relecture)');
  assert.equal(moisDuLibelle('Appel de fonds du 01/01/2025 au 31/12/2025'), null);
  assert.equal(moisDuLibelle('Appel de fonds Juin 2025 au Aout 2025'), null);
  assert.equal(moisDuLibelle('Appel de Fonds 01/07/2025 01/08/2025'), null, 'deux dates : illisible');
  for (const x of ['Appel de fonds Juin 2025 Juill 2025', 'Appel de Fonds 01/07/2025 - 30/09', 'Appel de fonds juin 2025 et 01/07']) assert.equal(moisDuLibelle(x), null, x);
});

const TABLEAU = (lots, mois = 'novembre') => `Appel de fonds\n     du 01 ${mois} 2025\n\nDétails de vos charges provisionnelles :\n\n${lots.map(([n, v]) => `    ${n}      Provision pour charges courantes\n        99,00 €    7 / 10000    1,00 €\n    Lot     (Charges générales)\n\n    ${n}      Provision pour fonds travaux\n        9,00 €    7 / 10000    0,10 €\n\n    Total du lot        ${v} €\n`).join('\n')}`;

test('lot 35 : part du lot lue dans le tableau « Total du lot » et mois « du 01 <mois> aaaa »', () => {
  const t = TABLEAU([['54', '1,10'], ['7', '12,34'], ['8', '5,00']]);
  assert.deepEqual(partDuLot(t, '7'), { montant: 1234, mois: '2025-11' });
  assert.deepEqual(partDuLot(t, '54'), { montant: 110, mois: '2025-11' });
  assert.equal(partDuLot(t, '9'), null, 'lot absent');
  assert.equal(partDuLot(TABLEAU([['7', '12,34'], ['7', '1,00']]), '7'), null, 'deux totaux pour le lot : refus');
  assert.equal(partDuLot(TABLEAU([['7', '12,34']], 'brumaire'), '7'), null, 'mois illisible : refus');
  assert.equal(partDuLot(`${TABLEAU([['7', '12,34']])}\nAppel de fonds du 01 décembre 2025`, '7'), null, 'deux mois : refus');
  // un bloc qui mêle deux lots avant son total : illisible, jamais attribué
  const mele = 'Appel de fonds du 01 mars 2025\n\n  7   Provision pour charges\n  1,00 €\n\n  8   Provision pour charges\n  2,00 €\n\n  Total du lot   3,00 €\n';
  assert.equal(partDuLot(mele, '8'), null);
  assert.equal(partDuLot(mele, '7'), null);
  // relecture : une ligne d'un autre lot avec un autre mot, ou « Lot 8 … », rend le bloc illisible
  assert.equal(partDuLot('Appel de fonds du 01 mars 2025\n\n  7   Provision pour charges\n\n  8   Travaux ascenseur\n\n  Total du lot   3,00 €\n', '7'), null);
  assert.equal(partDuLot('Appel de fonds du 01 mars 2025\n\n  7   Provision pour charges\n\n  Lot 8   Provision\n\n  Total du lot   3,00 €\n', '7'), null);
  for (const x of ['Lot nº 8 Cave', 'Nº 8 Cave', 'Lot : 8 Cave', 'Cave (8)', 'Cave n°8', 'Box 8', 'Lot. 8', 'Lot-8', 'Lot 8 : Cave', '8 - Cave', '8. Cave', 'N° 8 Cave', 'Lot n°8 Cave', 'Lot 8 (Cave)', '8 (Cave)']) {
    assert.equal(partDuLot(`Appel de fonds du 01 mars 2025\n\n  7   Provision pour charges\n\n  ${x}\n\n  Total du lot   3,00 €\n`, '7'), null, x);
  }
  assert.equal(partDuLot(`${TABLEAU([['7', '12,34']], 'mars')}\nappel de fonds du 01 avril 2025`, '7'), null, 'mois en minuscules : vu');
  assert.equal(partDuLot(`${TABLEAU([['7', '12,34']], 'mars')}\nAppel de fonds du 15 avril 2025`, '7'), null, 'autre jour : illisible');
  // en-tête avant le tableau titré : ignoré ; sans titre, un numéro d'en-tête rend le 1er bloc illisible
  const entete = '12 Rue Exemple\nAppel de fonds du 01 mars 2025\nDétails de vos charges provisionnelles :\n  7   Provision\n   8 108,00 €  7 / 10000  1,00 €\n  Total du lot   1,00 €\n'; // inventé
  assert.deepEqual(partDuLot(entete, '7'), { montant: 100, mois: '2025-03' });
  assert.equal(partDuLot(entete.replace('Détails de vos charges provisionnelles :\n', ''), '7'), null);
});

test('lot 35 : période imprimée : une seule période distincte, sinon rien', () => {
  assert.equal(periodeImprimee('Appel du 01/09/2025 au 30/11/2025 … rappel du 01/09/2025 au 30/11/2025'), '2025-09-01/2025-11-30');
  assert.equal(periodeImprimee('du 01/09/2025 au 30/11/2025 et du 01/12/2025 au 28/02/2026'), null);
  assert.equal(periodeImprimee('aucune période'), null);
  for (const sep of [' AU ', " jusqu'au ", ' - ', ' au\n', '  au  ']) assert.equal(periodeImprimee(`du 01/09/2025 au 30/11/2025 ; du 01/12/2025${sep}28/02/2026`), null, sep);
  assert.equal(periodeImprimee('du 01/09/25 au 30/11/25'), null, 'année sur 2 chiffres : illisible');
  for (const x of ['01/09/2025 au 30/11/2025 et 01/12/2025 a 28/02/2026', 'Periode : 01.09.2025 au 30.11.2025 ; exercice du 01/01/2025 au 31/12/2025', 'du 1/09/2025 au 30/11/2025 et du 01-12-2025 au 28-02-2026']) assert.equal(periodeImprimee(x), null, x);
  assert.equal(periodeImprimee('12/09/2025 - 01/09/2025 au 30/11/2025'), null, 'début après fin : illisible');
  assert.equal(periodeImprimee('du 1/09/2025 au 30/11/2025'), '2025-09-01/2025-11-30');
});

test('lot 35 : même période sur la pièce et sur la ligne du gérant : départage deux appels de même montant', () => {
  const ps = [P('a', 4321, { date: '2025-05-20' }), P('b', 4321, { date: '2025-08-13' })];
  const periodes = new Map([['a', '2025-06-01/2025-08-31'], ['b', '2025-09-01/2025-11-30']]);
  const sans = relierGerants({ pieces: ps, liens: ps.map((p) => lien(p.cle)), gerants: G([L('f1', 4321)]), alias: ALIAS });
  assert.ok(sans.every((x) => x.gerant === undefined), 'sans période : deux pièces au même montant, aucune');
  const r = relierGerants({ pieces: ps, liens: ps.map((p) => lien(p.cle)), gerants: G([L('f1', 4321)]), alias: ALIAS, periodes });
  assert.equal(r[0].gerant, undefined);
  assert.deepEqual(r[1].gerant, { source: 'g1', faits: ['f1'] }); assert.equal(r[1].regle, 'gerant-1:periode');
});

test('lot 35 : règle « période » refusée : montant différent, période différente, deux pièces à la même période, ligne d’un autre vendeur', () => {
  const ps = [P('a', 4321), P('b', 4321, { date: '2025-08-13' })];
  const memes = new Map([['a', '2025-09-01/2025-11-30'], ['b', '2025-09-01/2025-11-30']]);
  const d = relierGerants({ pieces: ps, liens: ps.map((p) => lien(p.cle)), gerants: G([L('f1', 4321)]), alias: ALIAS, periodes: memes });
  assert.ok(d.every((x) => x.gerant === undefined), 'deux pièces à la même période : aucune');
  const autre = new Map([['a', '2025-06-01/2025-08-31'], ['b', '2025-12-01/2026-02-28']]);
  const e = relierGerants({ pieces: ps, liens: ps.map((p) => lien(p.cle)), gerants: G([L('f1', 4321)]), alias: ALIAS, periodes: autre });
  assert.ok(e.every((x) => x.gerant === undefined), 'aucune période égale');
  const m = relierGerants({ pieces: [ps[0], P('b', 4000, { date: '2025-08-13' })], liens: [lien('a'), lien('b')], gerants: G([L('f1', 4321), L('f2', 4320)]), alias: ALIAS, periodes: new Map([['b', '2025-09-01/2025-11-30']]) });
  assert.equal(m[1].gerant, undefined, 'montant différent : jamais');
  const v = relierGerants({ pieces: ps, liens: ps.map((p) => lien(p.cle)), gerants: G([L('f1', 4321, { libelle: 'AUTRE SARL - 01/09/2025 au 30/11/2025' })]), alias: ALIAS, periodes: new Map([['b', '2025-09-01/2025-11-30']]) });
  assert.ok(v.every((x) => x.gerant === undefined), 'vendeur absent du libellé : jamais');
  // relecture : une autre pièce candidate au même montant SANS période lue n'est pas écartée : aucune
  const r = relierGerants({ pieces: ps, liens: ps.map((p) => lien(p.cle)), gerants: G([L('f1', 4321)]), alias: ALIAS, periodes: new Map([['b', '2025-09-01/2025-11-30']]) });
  assert.ok(r.every((x) => x.gerant === undefined), 'rivale sans période');
  // relecture 3 : une période contraire ne rend jamais unique une autre ligne de même montant
  const q3 = relierGerants({ pieces: [ps[0]], liens: [lien('a')], gerants: G([L('fq3', 4321, { libelle: '05/07/2025 QUUX AB - Appel de fonds - 01/07/2025 au 30/09/2025' }), L('fq4', 4321, { libelle: '05/10/2025 QUUX AB - Appel de fonds 4e trimestre' })]), alias: ALIAS, periodes: new Map([['a', '2025-01-01/2025-12-31']]) });
  assert.equal(q3[0].gerant, undefined);
  // relecture 2 : règle « ligne » refusée quand les deux périodes sont lues et diffèrent
  const seule = relierGerants({ pieces: [ps[0]], liens: [lien('a')], gerants: G([L('f1', 4321)]), alias: ALIAS, periodes: new Map([['a', '2025-06-01/2025-08-31']]) });
  assert.equal(seule[0].gerant, undefined);
  const sansPer = relierGerants({ pieces: [ps[0]], liens: [lien('a')], gerants: G([L('f1', 4321)]), alias: ALIAS });
  assert.equal(sansPer[0].regle, 'gerant-1:ligne', 'sans période lue : règle du lot 27 inchangée');
});

test('lot 35 : mois « Appel de Fonds 01/07/2025 » + part « Total du lot » : la règle « lot » du lot 27 relie l’appel commun', () => {
  const p = P('m7', 26000, { date: '2025-06-17' });
  const parts = new Map([['m7', { montant: 7341, mois: '2025-07', source: 'g1' }]]);
  const r = relierGerants({ pieces: [p], liens: [lien('m7')], gerants: G([L('f7', 7341, { libelle: 'Appel de Fonds 01/07/2025', periode: '2025-07', date: null })]), parts });
  assert.equal(r[0].regle, 'gerant-1:lot');
  assert.deepEqual(r[0].gerant, { source: 'g1', faits: ['f7'], part: 7341, reste: 26000 - 7341 });
  const t = relierGerants({ pieces: [p], liens: [lien('m7')], gerants: G([L('f7', 7341, { libelle: 'Appel de fonds du 3ème Trim 25', periode: '2025-07', date: null })]), parts });
  assert.equal(t[0].gerant, undefined, 'trimestre : mois illisible, jamais relié');
});
