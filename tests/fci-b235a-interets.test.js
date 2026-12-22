// Lot FCI-B2-3-5a (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-5a.md v2.1, relu « pro ») : phrases d'intérêts des
// rapports spéciaux des conventions lues (après la phrase de solde datée d'un associé rémunéré), faits = imprimé seulement, verdicts
// recalculés par la lecture. Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireRapportConventions, faitsRapportConventions, lectureConventions, RAISONS_INTERETS } from '../compta/faits/rapport-conventions.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const TETE = ['ALPHA BETA', 'Société civile immobilière', 'au capital de 1 000 euros', 'Conventions de l\'exercice.'];
const SOLDE = (nom, taux = 'rémunéré au taux de 2,50%', date = ' au 31 décembre 2030') => `La société ${nom} est titulaire d’un compte courant d’associé ${taux}, présentant un solde créditeur de 1 000,00 euros${date}.`; // inventé
const INT = (m = '25,00', ap = '’') => `Le montant des intérêts générés s${ap}élève à ${m} euros.`; // inventé
const doc = (...l) => [...TETE, ...l].join('\n');
const lire = (t) => { const f = faitsRapportConventions({ texte: t, octetsSha: 'a'.repeat(64), nom: 'n.pdf', id: 'i' }); return { f, l: lectureConventions(f.faits), r: lireRapportConventions(t) }; };

test('B35a-1 : phrase lue (créditeur, débiteur), coupée sur 2 lignes, apostrophes, rattachée à son solde ; faits acceptés par la base', async () => {
  const t = doc(SOLDE('ZETA'), INT(), SOLDE('ENTITE').replace('créditeur', 'débiteur'), 'Le montant des intérêts', `générés s'élève à 1 250,50 euros.`); // inventé
  const { f, l, r } = lire(t);
  assert.deepEqual(r.aProuver, []); assert.equal(l.soldes.length, 2);
  assert.deepEqual(l.interets.map((x) => [x.titulaire, x.montant, x.sens]), [['ZETA', 2500, 'crediteur'], ['ENTITE', 125050, 'debiteur']]); // inventé
  assert.deepEqual(l.interetsAProuver, []);
  for (const x of l.interets) assert.equal(l.soldes.find((s) => s.cle === x.cleSolde).titulaire, x.titulaire);
  assert.equal(new Set(f.faits.map((x) => x[0])).size, f.faits.length);
  const base = creerFaits(stockageMemoire());
  await base.ajouter([f.doc, ...f.faits]);
});

test('B35a-2 : phrases non lues → à prouver, avec ou sans titulaire, une entrée par titulaire', () => {
  const cas = [
    [doc(SOLDE('ZETA'), 'Les intérêts s’élèvent à 25,00 euros.'), null], // autre formulation après un solde : pas « Le montant des intérêts » // inventé
    [doc(SOLDE('ZETA', 'non rémunéré'), INT()), 'ZETA'], // après un associé non rémunéré
    [doc(SOLDE('ZETA', 'rémunéré au taux de 2,50%', ''), INT()), 'ZETA'], // après un solde sans date
    [doc(SOLDE('ZETA'), INT(), INT('30,00')), 'ZETA'], // deux phrases : aucun montant gardé // inventé
    [doc(SOLDE('ZETA'), 'Rien de plus.', INT()), null], // séparée du solde par une autre phrase
    [doc(SOLDE('ZETA'), '3', INT()), null], // numéro de page intercalé
    [doc(SOLDE('ZETA'), 'Le montant des intérêts générés s’élève à 1', '000,00 euros.'), 'ZETA'], // saut de ligne dans le montant // inventé
    [doc(SOLDE('ZETA'), 'LE MONTANT DES INTERETS GENERES S’ELEVE A 25,00 EUROS.'), null], // capitales // inventé
    [doc('L’intérêt social commande ces conventions.', SOLDE('ZETA'), INT()), null], // « intérêt » ordinaire : prudent
    [doc('La SARLU ZETA a un compte courant présentant un solde débiteur de 9,00 euros au 31 décembre 2030.', INT()), null], // solde hors format // inventé
  ];
  for (const [t, tit] of cas) {
    const { l } = lire(t);
    const e = l.interetsAProuver.filter((x) => x.titulaire === tit);
    assert.ok(e.length >= 1, `${t.slice(-90)} → ${JSON.stringify(l.interetsAProuver)}`);
    if (tit) { assert.equal(e.length, 1); assert.equal(e[0].raison, RAISONS_INTERETS.nonLue); assert.ok(!l.interets.some((x) => x.titulaire === tit)); }
  }
});

test('B35a-3 : associé rémunéré sans phrase d\'intérêts (daté ou non) → « sans montant lu » ; non rémunéré sans phrase → rien', () => {
  for (const t of [doc(SOLDE('ZETA')), doc(SOLDE('ZETA', 'rémunéré au taux de 2,50%', ''))]) {
    assert.deepEqual(lire(t).l.interetsAProuver.map((x) => [x.titulaire, x.raison]), [['ZETA', RAISONS_INTERETS.sansMontant]]);
  }
  assert.deepEqual(lire(doc(SOLDE('ZETA', 'non rémunéré'))).l.interetsAProuver, []);
});

test('B35a-4 : non-régression des 455 : soldes, dénomination et contrôles du document inchangés quand seuls les intérêts sont illisibles', () => {
  const sans = doc(SOLDE('ZETA'), SOLDE('ENTITE'));
  const avec = doc(SOLDE('ZETA'), 'Les intérêts s’élèvent à 25,00 euros.', SOLDE('ENTITE'), INT('1,00'), INT('2,00')); // inventé
  const a = lire(sans), b = lire(avec);
  assert.deepEqual(b.r.aProuver, a.r.aProuver); assert.deepEqual(b.r.soldes.map((s) => [s.titulaire, s.montant]), a.r.soldes.map((s) => [s.titulaire, s.montant]));
  assert.equal(b.l.denomination, a.l.denomination); assert.deepEqual(b.l.soldes.map((s) => s.montant), a.l.soldes.map((s) => s.montant));
  assert.equal(b.l.interets.length, 0);
});

test('B35a-5 : pied de page Docusign entre le solde et les intérêts : lu', () => {
  const t = doc(SOLDE('ZETA'), 'Docusign Envelope ID: 1234-ABCD', INT());
  assert.deepEqual(lire(t).l.interets.map((x) => x.montant), [2500]);
});

test('B35a-6 : le lecteur enregistré rend les deux nombres (sans nom ni montant) dans le document du jeu', async () => {
  const { LECTEURS } = await import('../api/_compta_faits_documents.js');
  const { l } = lire(doc(SOLDE('ZETA'), INT(), SOLDE('ENTITE')));
  assert.deepEqual(LECTEURS['rapport-conventions'].plus(l), { denomination: 'ALPHA BETA', interets: 1, interets_a_prouver: 1 });
});
