// D174 (15/12/2026) : PDF de tickets groupés (« <enseigne> - N tickets … - <total> € ») : le pointage relie seul chaque paiement
// carte à SON ticket, lu dans le texte du PDF (OCR gardé par la mémoire). Tests écrits AVANT le code (D65). Montants et noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointer } from '../robots/pointage.mjs';
import { montantsDesTickets, finDesTickets } from '../robots/pointage_regles.mjs';

const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });
const P = 'LMNP26/Courbevoie/2026-05-10 au 12 - Bricorama - 3 tickets peinture - 41,50 € - Courbevoie.pdf';
// texte lu (OCR) : chaque ticket écrit son total au moins 2 fois (ligne « B », « MONTANT DU CB »), parfois avec des espaces
const OCR = 'bricorama ART# 1 ROULEAU MONTANT DU CB SANS CONTACT 6,15 EUR B 6 , 15 EUR 0,00 EUR '
  + 'bricorama ART# 2 PEINTURE 19,90 EUR 3,05 EUR TOTAL 22,95 EUR CARTE 22,95 EUR '
  + 'bricorama ART# 3 SCOTCH A RENDRE ESPECES 12, 40 EUR 12,40 EUR';

test('D174 : montantsDesTickets garde les montants écrits au moins 2 fois (totaux), pas un prix d’article seul', () => {
  const r = montantsDesTickets([{ id: 'a', chemin: P }], new Map([['a', OCR]]));
  assert.deepEqual(r[P], [615, 1240, 2295]);
  assert.ok(!r[P].includes(1990), 'prix d’un article écrit une seule fois : pas un total');
});
test('D174 : montantsDesTickets ignore un papier qui n’est pas un lot de tickets, un avoir, ou sans texte lu', () => {
  const r = montantsDesTickets([
    { id: 'a', chemin: 'X/2026-05-10 - Bricorama - Facture - 6,15 €.pdf' },
    { id: 'b', chemin: 'X/2026-05-10 - Bricorama - avoir 3 tickets - 6,15 €.pdf' },
    { id: 'c', chemin: P }
  ], new Map([['a', OCR], ['b', OCR]]));
  assert.deepEqual(r, {});
});
test('D174 : finDesTickets lit la fin de la période du nom (« au 12 », « au 06-02 »)', () => {
  assert.equal(finDesTickets(P), '2026-05-12');
  assert.equal(finDesTickets('X/2026-05-28 au 06-02 - Lot A 5 tickets - 10,00 €.pdf'), '2026-06-02');
  assert.equal(finDesTickets('X/2026-05-28 - Bricorama - 2 tickets - 10,00 €.pdf'), '2026-05-28');
});
test('D174 : chaque paiement carte de l’enseigne est justifié par son ticket lu dans le PDF groupé', () => {
  const ops = [d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE / Mastercard'), d('N26', '2026-05-14', 12.40, 'BRICORAMA COURBE / Mastercard')];
  const r = pointer(ops, [P], {}, { ticketsLus: { [P]: [615, 1240, 2295] } });
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié']);
  assert.equal(r[0].justif, P);
  assert.match(r[0].raison, /ticket de 6,15 € lu dans le PDF/);
});
test('D174 : montant absent des tickets lus = pas justifié par le PDF', () => {
  const r = pointer([d('N26', '2026-05-11', 19.90, 'BRICORAMA COURBE / Mastercard')], [P], {}, { ticketsLus: { [P]: [615, 1240, 2295] } })[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D174 : paiement hors de la période des tickets (plus de 6 jours après la fin, ou avant le début) = pas justifié', () => {
  const t = { ticketsLus: { [P]: [615] } };
  assert.notEqual(pointer([d('N26', '2026-05-19', 6.15, 'BRICORAMA COURBE')], [P], {}, t)[0].statut, 'justifié');
  assert.notEqual(pointer([d('N26', '2026-05-08', 6.15, 'BRICORAMA COURBE')], [P], {}, t)[0].statut, 'justifié');
  assert.equal(pointer([d('N26', '2026-05-18', 6.15, 'BRICORAMA COURBE')], [P], {}, t)[0].statut, 'justifié');
});
test('D174 : un ticket ne sert qu’à un paiement : 2e paiement du même montant = question', () => {
  const ops = [d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE'), d('N26', '2026-05-12', 6.15, 'BRICORAMA COURBE')];
  const r = pointer(ops, [P], {}, { ticketsLus: { [P]: [615] } });
  assert.equal(r.filter((x) => x.statut === 'justifié').length, 1);
});
test('D174 : autre ville ou autre enseigne que le PDF = pas justifié', () => {
  const t = { ticketsLus: { [P]: [615] } };
  assert.notEqual(pointer([d('N26', '2026-05-11', 6.15, 'BRICORAMA ARLES')], [P], {}, t)[0].statut, 'justifié');
  assert.notEqual(pointer([d('N26', '2026-05-11', 6.15, 'LEROY MERLIN COURBE')], [P], {}, t)[0].statut, 'justifié');
});
test('D174 : deux PDF possibles pour un même paiement = on ne choisit pas', () => {
  const P2 = 'LMNP26/Courbevoie/2026-05-11 - Bricorama - 2 tickets - 9,00 € - Courbevoie.pdf';
  const r = pointer([d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE')], [P, P2], {}, { ticketsLus: { [P]: [615], [P2]: [615] } })[0];
  assert.notEqual(r.statut, 'justifié');
});
test('D174 : la somme des paiements rattachés ne dépasse jamais le total du PDF', () => {
  const Q = 'LMNP26/Courbevoie/2026-05-10 - Bricorama - 2 tickets - 10,00 € - Courbevoie.pdf';
  const ops = [d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE'), d('N26', '2026-05-12', 5.00, 'BRICORAMA COURBE')];
  const r = pointer(ops, [Q], {}, { ticketsLus: { [Q]: [500, 615] } });
  assert.equal(r.filter((x) => x.statut === 'justifié').length, 1);
});
test('D174 : une décision de la personne passe avant le ticket', () => {
  const r = pointer([d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE')], [P], { 'N26|2026-05-11|6,15': 'perso' }, { ticketsLus: { [P]: [615] } })[0];
  assert.equal(r.statut, 'décidé');
});

test('relecture D174 (M2) : prix d’article écrit 2 fois sans mot de paiement (« 1 x 6,15 6,15 ») = pas un total', () => {
  const r = montantsDesTickets([{ id: 'a', chemin: P }], new Map([['a', 'bricorama ART# 9 VIS 1 x 6,15 6,15 ARTICLES 2 ... ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ TOTAL 8,00 EUR CB 8,00']]));
  assert.deepEqual(r[P], [800]);
});
test('relecture D174 (m6) : « 1 234,56 » n’est pas lu 234,56', () => {
  const r = montantsDesTickets([{ id: 'a', chemin: P }], new Map([['a', 'TOTAL 1 234,56 EUR CB 1 234,56']]));
  assert.equal(r[P], undefined);
});
test('relecture D174 (m5) : « 2026-12-28 au 03 » finit le 3 janvier suivant', () => {
  assert.equal(finDesTickets('X/2026-12-28 au 03 - Bricorama - 2 tickets - 10,00 €.pdf'), '2027-01-03');
});
test('2e relecture D174 (M2) : somme exacte du PDF entier qui ne contient pas un ticket lu = refusée ; le ticket lu justifie son paiement', () => {
  const Q = 'LMNP26/Courbevoie/2026-05-10 - Bricorama - 2 tickets - 10,00 € - Courbevoie.pdf';
  const ops = [d('N26', '2026-05-10', 6.15, 'BRICORAMA COURBE'), d('N26', '2026-05-11', 4.00, 'BRICORAMA COURBE'), d('N26', '2026-05-12', 6.00, 'BRICORAMA COURBE')];
  const r = pointer(ops, [Q], {}, { ticketsLus: { [Q]: [615] } });
  assert.deepEqual(r.map((x) => x.statut === 'justifié'), [true, false, false]);
});
test('relecture D174 (G1) : PDF déjà rapproché d’un paiement de son montant total = jamais repris par ticket', () => {
  const Q = 'LMNP26/Courbevoie/2026-05-10 - Bricorama - 2 tickets - 10,00 € - Courbevoie.pdf';
  const ops = [d('N26', '2026-05-10', 10.00, 'BRICORAMA COURBE'), d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE')];
  const r = pointer(ops, [Q], {}, { ticketsLus: { [Q]: [615] } });
  assert.equal(r.filter((x) => x.statut === 'justifié').length, 1);
});
test('relecture D174 (G1) : PDF pris dans une somme de papiers = jamais repris par ticket', () => {
  const Q = 'LMNP26/Courbevoie/2026-05-10 - Bricorama - 2 tickets - 10,00 € - Courbevoie.pdf';
  const R = 'LMNP26/Courbevoie/2026-05-10 - Bricorama - ticket - 3,85 € - Courbevoie.pdf';
  const ops = [d('N26', '2026-05-10', 13.85, 'BRICORAMA COURBE'), d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE')];
  const r = pointer(ops, [Q, R], {}, { ticketsLus: { [Q]: [615] } });
  assert.deepEqual(r.map((x) => x.statut === 'justifié'), [true, false]);
});

test('2e relecture D174 : PDF dont tous les tickets ont leur paiement : justifié en bloc même si un ticket n’a pas été lu', () => {
  const Q = 'LMNP26/Courbevoie/2026-05-10 - Bricorama - 3 tickets - 20,00 € - Courbevoie.pdf';
  const ops = [d('N26', '2026-05-11', 5.00, 'BRICORAMA COURBE'), d('N26', '2026-05-11', 7.00, 'BRICORAMA COURBE'), d('N26', '2026-05-12', 8.00, 'BRICORAMA COURBE')];
  const r = pointer(ops, [Q], {}, { ticketsLus: { [Q]: [500, 700] } });
  assert.deepEqual(r.map((x) => x.statut), ['justifié', 'justifié', 'justifié']);
});
test('2e relecture D174 : ticket lu dans deux PDF possibles = question qui le dit', () => {
  const P2 = 'LMNP26/Courbevoie/2026-05-11 - Bricorama - 2 tickets - 9,00 € - Courbevoie.pdf';
  const r = pointer([d('N26', '2026-05-11', 6.15, 'BRICORAMA COURBE')], [P, P2], {}, { ticketsLus: { [P]: [615], [P2]: [615] } })[0];
  assert.equal(r.statut, 'à justifier');
  assert.match(r.question, /lu dans 2 PDF/);
});
test('2e relecture D174 : « A RENDRE » seul n’est pas un mot de paiement (monnaie rendue) ; « ESPACE » non plus', () => {
  const r = montantsDesTickets([{ id: 'a', chemin: P }], new Map([['a', 'A RENDRE 3,00 EUR ARTICLE 3,00 ESPACE 4,00 X 4,00']]));
  assert.equal(r[P], undefined);
});
