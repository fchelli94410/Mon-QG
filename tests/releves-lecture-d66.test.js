// Lot D66 (C4, 09/12/2026) : relevés BRED, N26, LCL et Trade Republic rangés mais « non lus » (etat_lmnp 2026 du 09/12 16 h 28).
// Tests écrits AVANT le correctif, sur des extraits RÉELS anonymisés (tests/donnees/releves-perso-2026, texte du PDF lu par
// lire_piece_jointe le 09/12). Sur ces extraits, l'ancien code redonne EXACTEMENT les chiffres du robot (« 13 vues, 4 lues »,
// « 6 vues, 2 lues », « 8 vues, 1 lues ») : la cause est la même.
// Cause 1 (BRED, N26) : une date à points (« 27.08.2026 », « 30.09.2026 ») ou le numéro de compte BRED (« 123.45.6789 ») était pris
// pour un montant (« 7.08 », « 6.02 ») : en-têtes de page, « Date de valeur », « Émis le », « Autorisation de découvert au … »
// comptés comme des opérations « vues ». Correctif : un montant n'est jamais un morceau d'un nombre à points.
// Cause 2 (LCL) : nom de la banque « COMPTEDEDEPOTS_<compte>_AAAAMMJJ.pdf » ; la période « du 06.01.2026 au 05.02.2026 » est écrite
// dans le relevé, loin du mot « relevé » ; la date du nom est sa date de fin (arrêté). Lue seulement si le texte porte une plage
// qui finit EXACTEMENT à la date du nom (95 jours au plus) ; sinon rien (jamais deviné).
// Cause 3 (Trade Republic) : période écrite « DATE 01 janv. 2026 - 25 oct. 2026 » (mot DATE en capitales, pas « relevé ») ; et nom
// « (2026-01 au 2026-10) » (mois à mois) non reconnu. N26 : « 01.08.2026 jusqu'au 31.08.2026 » lu aussi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('releves-perso-2026/');
const RL = await import('../robots/releves_lecture.mjs');

const lit = (n) => donnee(`releves-perso-2026/${n}`, 'utf8').split('\n').filter((l) => !l.startsWith('#')).join('\n');
const ops = (dates) => dates.map((date) => ({ date, libelle: 'x', montant: 1, sens: 'debit' }));
const juge = (fichier, compte, nom, dates) => RL.jugerReleve({ rel: { compte, nom }, texte: lit(fichier), lues: ops(dates), aujourdhui: '2026-12-09' });

testD('D66 C4 : BRED n11 (4 opérations sur le relevé) : lu, plus « 13 vues, 4 lues »', () => {
  const t = lit('bred-2026-10-n11.txt');
  assert.equal(RL.lignesOperations(t).length, 4, 'seules les 4 lignes d’opération (02.09, 04.09, 07.09, 09.09) sont vues');
  const j = juge('bred-2026-10-n11.txt', 'BRED', '2026-10-01 - Releve BRED compte X n11.pdf', ['2026-09-02', '2026-09-04', '2026-09-07', '2026-09-09']);
  assert.ok(j.lu, JSON.stringify(j));
});

testD('D66 C4 : BRED n01 (2 opérations : 09.12 et 31.12) : lu, plus « 6 vues, 2 lues »', () => {
  const t = lit('bred-2026-01-n01.txt');
  assert.ok(RL.lignesOperations(t).length <= 3, RL.lignesOperations(t).join(' | '));
  const j = juge('bred-2026-01-n01.txt', 'BRED', '2026-01-02 - Releve BRED compte X n01.pdf', ['2025-12-09', '2025-12-31']);
  assert.ok(j.lu, JSON.stringify(j));
});

testD('D66 C4 : N26 août (1 opération) : lu, plus « 8 vues, 1 lues » ; période « 01.08.2026 jusqu’au 31.08.2026 » lue dans le texte', () => {
  const t = lit('n26-2026-08.txt');
  assert.deepEqual(RL.lignesOperations(t).map((l) => l.trim()), ['27.08.2026 -9,90€']);
  assert.deepEqual(RL.lirePeriode('2026-08-31 - Releve N26 compte X.pdf', t, { cumule: true }), { periode: { du: '2026-08-01', au: '2026-08-31' }, source: 'texte' });
  const j = juge('n26-2026-08.txt', 'N26', '2026-08-31 - Releve N26 compte X.pdf', ['2026-08-27']);
  assert.deepEqual(j, { lu: { compte: 'N26', nom: '2026-08-31 - Releve N26 compte X.pdf', du: '2026-08-01', au: '2026-08-31', operations: 1, premiere: '2026-08-27', derniere: '2026-08-27' } });
});

test('D66 C4 : une vraie opération reste vue (montant à virgule, montant anglais), une date seule non', () => {
  assert.equal(RL.lignesOperations('09.12 Prélèvement SEPA 0000001 69,61 09.12.25').length, 1);
  assert.equal(RL.lignesOperations('2026-05-03 Coffee shop -4.50').length, 1, 'montant à point décimal (anglais) gardé');
  assert.equal(RL.lignesOperations('03/05/2026 Card payment 1,234.56').length, 1);
  assert.equal(RL.lignesOperations('Date de valeur 27.08.2026').length, 0);
  assert.equal(RL.lignesOperations('Autorisation de découvert au 30.09.2026').length, 0);
  assert.equal(RL.lignesOperations('123.45.6789 11 2/71er octobre 2026').length, 0, 'numéro de compte à points');
  assert.equal(RL.lignesOperations('01.08.2026 jusqu\'au 31.08.2026').length, 0);
  assert.equal(RL.lignesOperations('09.12 Frais 12.50').length, 1, 'date courte + montant anglais à part : vue');
});

testD('D66 C4 : LCL « COMPTEDEDEPOTS_…_AAAAMMJJ » : période du texte qui finit à la date du nom (06/01 au 05/02/2026)', () => {
  const nom = 'COMPTEDEDEPOTS_00000000000_20260205.pdf';
  assert.deepEqual(RL.lirePeriode(nom, lit('lcl-20260205.txt')), { periode: { du: '2026-01-06', au: '2026-02-05' }, source: 'texte' }, 'jamais la plage des frais (19/12 au 20/01)');
  const j = juge('lcl-20260205.txt', 'LCL', nom, ['2025-12-31', '2026-01-06', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-10', '2026-01-13', '2026-01-26', '2026-01-26', '2026-01-27']); // 10 opérations lues par le robot
  assert.ok(j.lu && j.lu.du === '2026-01-06' && j.lu.au === '2026-02-05', JSON.stringify(j));
  // aucune plage du texte ne finit à la date du nom : rien de deviné (ni la date du nom seule, ni la plage des frais loin du haut)
  const sans = ['ECRITURES DE LA PERIODE', ...Array(45).fill('ligne'), 'Total des frais au titre de la période du 19/12/2025 au 20/01/2026'].join('\n');
  assert.deepEqual(RL.lirePeriode(nom, sans), {});
  assert.match(String(RL.jugerReleve({ rel: { compte: 'LCL', nom }, texte: sans + '\n06.01 06.01.26 500,00', lues: ops(['2026-01-06']), aujourdhui: '2026-12-09' }).nonLu?.raison), /période introuvable/);
  // plage qui finit à la date du nom mais de plus de 95 jours : refusée
  assert.deepEqual(RL.lirePeriode(nom, 'du 01.01.2025 au 05.02.2026'), {});
});

testD('D66 C4 : Trade Republic : « DATE 01 janv. 2026 - 25 oct. 2026 » lu ; nom « (2026-01 au 2026-10) » compris (mois entiers, date d’export respectée)', () => {
  const nom = '2026-10-26 - Releve Trade Republic compte (2026-01 au 2026-10).pdf';
  assert.deepEqual(RL.lirePeriode(nom, lit('trade-republic-2026-10-entete.txt'), { cumule: true }), { periode: { du: '2026-01-01', au: '2026-10-25' }, source: 'texte' });
  const j = juge('trade-republic-2026-10-entete.txt', 'Trade Republic', nom, ['2026-01-08', '2026-10-16']);
  assert.ok(j.lu && j.lu.du === '2026-01-01' && j.lu.au === '2026-10-25', JSON.stringify(j));
  // nom seul : « 2026-01 au 2026-10 » = 01/01 au 31/10, refusé ici car exporté le 26/10 (G1 : rien après la date d'export)
  assert.deepEqual(RL.lirePeriode(nom, '', { cumule: true }), {});
  assert.deepEqual(RL.lirePeriode('2027-01-05 - Releve Trade Republic compte (2026-01 au 2026-12).pdf', '', { cumule: true }), { periode: { du: '2026-01-01', au: '2026-12-31' }, source: 'nom' });
  assert.equal(RL.periodeDuReleve('2026-12-05 - Releve Trade Republic compte (2026-01 au 2026-12-05).pdf', '', { cumule: true })?.au, '2026-12-05', 'forme avec jour inchangée');
  // « DATE » seul sans plage, ou en minuscules dans une ligne d'opération : rien
  assert.deepEqual(RL.lirePeriode('2026-05 X.pdf', 'Date 31/12/2025'), {});
});
