// Lot FCI-B2-3-3a-2 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-3.md v2, relu « pro ») : rapport spécial des
// conventions d'une société liée lu en faits (phrases entières seulement). Données inventées, montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireRapportConventions, faitsRapportConventions, lectureConventions } from '../compta/faits/rapport-conventions.js';

const RAPPORT = [
  'Docusign Envelope ID: 0000',
  '                      ALPHA BETA',
  '              Société civile immobilière',
  '               au capital de 1 000 euros',
  '            RAPPORT SPÉCIAL DE LA GÉRANCE',
  'Nous vous rendons compte des conventions suivantes :',
  '- Avec la société ZETA, associée La société ZETA est titulaire d’un compte courant d’associé non rémunéré, présentant un solde',
  'créditeur de 1 234,56 euros au 31 décembre 2030.', // inventé
  '- Avec la SARLU ENTITE, associée La SARLU ENTITE est titulaire d’un compte courant d’associé rémunéré au taux de 1,50%, présentant un solde', // inventé
  'débiteur 2 000,00 euros au 31 décembre 2030.', // inventé
].join('\n');

test('B28-1 : dénomination (ligne avant la forme juridique), phrases complètes coupées sur deux lignes, sens, montant, année', () => {
  const l = lireRapportConventions(RAPPORT);
  assert.deepEqual(l.aProuver, []); assert.equal(l.denomination.texte, 'ALPHA BETA'); assert.equal(l.annee, '2030');
  assert.deepEqual(l.soldes.map((s) => [s.titulaire, s.sens, s.montant]), [['ZETA', 'crediteur', 123456], ['ENTITE', 'debiteur', 200000]]); // inventé
  const f = faitsRapportConventions({ texte: RAPPORT, octetsSha: 'a'.repeat(64), nom: 'n.pdf', id: 'i' });
  assert.equal(new Set(f.faits.map((x) => x[0])).size, f.faits.length);
  const lu = lectureConventions(f.faits);
  assert.equal(lu.denomination, 'ALPHA BETA'); assert.equal(lu.annee, '2030'); assert.equal(lu.soldes.length, 2);
});

test('B28-2 : sans forme juridique, sans phrase, deux années → à prouver ; phrase sans date (lot B2-3-3a-6) = lue sans solde', () => {
  assert.ok(lireRapportConventions('ALPHA\nRAPPORT').aProuver.length >= 2);
  const deux = RAPPORT.replace('au 31 décembre 2030.', 'au 31 décembre 2029.');
  assert.ok(lireRapportConventions(deux).aProuver.includes('soldes datés de plusieurs années'));
  const sansDate = RAPPORT.replace('créditeur de 1 234,56 euros au 31 décembre 2030.', 'créditeur de 1 234,56 euros.'); // inventé
  const sd = lireRapportConventions(sansDate); assert.equal(sd.soldes.length, 1); assert.equal(sd.sansDate, 1); assert.deepEqual(sd.aProuver, []);
});

test('B28-8 (relecture 1, GRAVE) : une phrase de l\'entité hors format ne prend jamais le solde de la phrase suivante → document à prouver', () => {
  const tiers = '- La SARLU ZETA est titulaire d’un compte courant d’associé, présentant un solde débiteur de 999,00 euros au 31 décembre 2030.'; // inventé
  const tete = 'ALPHA\nSociété civile\nau capital de 1 000 euros\nConventions de l\'exercice.\n';
  for (const ent of ['La SARLU ENTITE est titulaire d’un compte courant d’associé présentant un solde créditeur de 1 000,00 € au 31 décembre 2030 ;', // inventé
    'La SARLU ENTITE est titulaire d’un compte courant d’associé présentant un solde créditeur de 1000,00 euros au 31 décembre 2030 ;', // inventé
    'La SARLU ENTITE est titulaire d’un compte courant d’associé non rémunéré ;']) {
    const l = lireRapportConventions(`${tete}${ent} ${tiers}`);
    assert.ok(l.soldes.every((s) => s.titulaire !== 'ENTITE'), ent);
    assert.ok(l.aProuver.some((r) => /non lue en entier/.test(r)), ent);
  }
});

test('B28-10 (relecture 2, GRAVE) : phrase de l\'entité sans solde suivie d\'un tiers écrit autrement, ou entité citée dans la phrase d\'un tiers → jamais le solde du tiers', () => {
  const tete = 'ALPHA\nSociété civile\nau capital de 1 000 euros\nConventions de l\'exercice.\n';
  const sansSolde = 'La société ENTITE est titulaire d’un compte courant d’associé non rémunéré ; ';
  const fin = ', présentant un solde créditeur de 5 000,00 euros au 31 décembre 2030.'; // inventé
  for (const tiers of ['la société ZETA est également titulaire d’un compte courant d’associé', 'la société ZETA est aussi titulaire d’un compte courant d’associé',
    'les sociétés ZETA et ETA sont titulaires de comptes courants d’associés', 'la société ZETA détient un compte courant d’associé']) {
    const l = lireRapportConventions(`${tete}${sansSolde}${tiers}${fin}`);
    assert.deepEqual(l.soldes, [], tiers); assert.ok(l.aProuver.some((r) => /non lue en entier/.test(r)), tiers);
  }
  const l = lireRapportConventions(`${tete}La société ZETA filiale de la société ENTITE est titulaire d’un compte courant d’associé${fin}`);
  assert.ok(l.soldes.every((s) => s.titulaire !== 'ENTITE'));
  const avec = lireRapportConventions(`${tete}- Avec la société ZETA, associée La société ENTITE est titulaire d’un compte courant d’associé${fin}`);
  assert.deepEqual(avec.soldes, []); assert.ok(avec.aProuver.some((r) => /non lue en entier/.test(r)));
});

test('B28-11 (relecture 1, MOYEN) : dénomination lue dans l\'en-tête seulement (dénomination, forme juridique, capital)', () => {
  assert.equal(lireRapportConventions(`RAPPORT\nALPHA détient des parts dans une\nsociété civile\n${RAPPORT}`).denomination, null);
  assert.equal(lireRapportConventions(RAPPORT.replace('au capital de 1 000 euros', 'siège')).denomination, null);
});

test('B28-12 (relecture 1 du lot découpé) : montant coupé par un saut de page, deux soldes pour un titulaire, autre tournure de solde → à prouver', () => {
  const tete = 'ALPHA\nSociété civile\nau capital de 1 000 euros\nConventions de l\'exercice.\n';
  const ph = (m) => `La société ENTITE est titulaire d’un compte courant d’associé, présentant un solde créditeur de ${m} euros au 31 décembre 2030.`;
  const coupe = lireRapportConventions(`${tete}${ph('\n 2\n\f345,00')}`); // inventé
  assert.deepEqual(coupe.soldes, []); assert.ok(coupe.aProuver.some((r) => /non lue en entier/.test(r)));
  const ailleurs = lireRapportConventions(`${tete}${ph('\n2\n\f500,00')} Le capital a été augmenté de 2 500,00 euros.`); // inventé
  assert.deepEqual(ailleurs.soldes, []); assert.ok(ailleurs.aProuver.some((r) => /non lue en entier/.test(r)));
  assert.deepEqual(lireRapportConventions(`${tete}${ph('1  234,56')}`).soldes.map((x) => x.montant), [123456]); // inventé
  assert.deepEqual(lireRapportConventions(`${tete}${ph('1 234,56').replace(' un solde ', ' un\nsolde ')}`).soldes.map((x) => x.montant), [123456]); // inventé
  assert.ok(lireRapportConventions(`${tete}${ph('345,00')} ${ph('346,00').replace('ENTITE', 'Entite')}`).aProuver.includes('plusieurs phrases de solde pour un même titulaire')); // inventé
  assert.deepEqual(lireRapportConventions(`${tete}${ph('345,00')}`).aProuver, []); // inventé
  assert.ok(lireRapportConventions(`${tete}${ph('345,00')} ${ph('346,00')}`).aProuver.includes('plusieurs phrases de solde pour un même titulaire')); // inventé
  for (const autre of ['Ce compte-courant a été porté à 800,00 euros.', 'Le solde de ce compte s’élève désormais à 800,00 euros.']) // inventé
    assert.ok(lireRapportConventions(`${tete}${ph('345,00')} ${autre}`).aProuver.some((r) => /non lue en entier/.test(r)), autre); // inventé
});

test('B29-1 (lot B2-3-3a-6) : associé personne physique lu (titulaire « Monsieur … »), « Avec » de l\'autre nature ou d\'un autre nom → à prouver', () => {
  const tete = 'ALPHA\nSociété civile\nau capital de 1 000 euros\nConventions de l\'exercice.\n';
  const fin = 'est titulaire d’un compte courant d’associé non rémunéré, présentant un solde créditeur de 100,00 euros au 31 décembre 2030.'; // inventé
  const l = lireRapportConventions(`${tete}- Avec Monsieur Jean ZETA, associé\nMonsieur Jean ZETA ${fin} - Avec la SARLU ENTITE, associée\nLa SARLU ENTITE ${fin}`);
  assert.deepEqual(l.aProuver, []); assert.deepEqual(l.soldes.map((x) => x.titulaire), ['Monsieur Jean ZETA', 'ENTITE']);
  for (const avec of ['- Avec la société Jean ZETA, associée\nMonsieur Jean ZETA', '- Avec Monsieur ENTITE, associé\nLa SARLU ENTITE', '- Avec Madame Anne ZETA, associée\nMonsieur Jean ZETA'])
    assert.ok(lireRapportConventions(`${tete}${avec} ${fin}`).aProuver.some((r) => /non lue en entier/.test(r)), avec);
});

test('B29-2 (lot B2-3-3a-6) : phrase complète sans date d\'un autre associé = lue sans solde, sans bloquer les autres ; même titulaire daté et non daté = à prouver', () => {
  const tete = 'ALPHA\nSociété civile\nau capital de 1 000 euros\nConventions de l\'exercice.\n';
  const ph = (n, date) => `La société ${n} est titulaire d’un compte courant d’associé, présentant un solde créditeur de 100,00 euros${date ? ' au 31 décembre 2030' : ''}.`; // inventé
  const l = lireRapportConventions(`${tete}${ph('ZETA', false)} ${ph('ENTITE', true)}`);
  assert.deepEqual(l.aProuver, []); assert.equal(l.sansDate, 1); assert.deepEqual(l.soldes.map((x) => x.titulaire), ['ENTITE']);
  assert.ok(lireRapportConventions(`${tete}${ph('ENTITE', false)} ${ph('ENTITE', true)}`).aProuver.includes('plusieurs phrases de solde pour un même titulaire'));
  assert.ok(lireRapportConventions(`${tete}${ph('ENTITE', false)}`).aProuver.some((r) => /aucune phrase/.test(r)));
});

test('B29-3 (relecture 1 du lot B2-3-3a-6, GRAVE) : un nom d\'associé n\'absorbe jamais un autre associé (saut de ligne, « pour », « et », forme juridique)', () => {
  const tete = 'ALPHA\nSociété civile\nau capital de 1 000 euros\nConventions de l\'exercice.\n';
  const fin = (m) => `est titulaire d’un compte courant d’associé, présentant un solde créditeur de ${m} euros au 31 décembre 2030.`;
  for (const debut of ['Monsieur Jean ZETA\nLa SARLU ENTITE', 'Madame Anne ZETA pour la SARLU ENTITE', 'La société ZETA\nLa SARLU ENTITE', 'Monsieur Jean ZETA et la SARLU ENTITE', 'Monsieur Jean ZETA SARLU ENTITE']) {
    const l = lireRapportConventions(`${tete}${debut} ${fin('500,00')} La SARLU ENTITE ${fin('100,00')}`); // inventé
    assert.ok(l.aProuver.some((r) => /non lue en entier/.test(r)), debut); assert.ok(l.soldes.every((x) => !/ENTITE/.test(x.titulaire) || x.titulaire === 'ENTITE'), debut);
  }
  assert.deepEqual(lireRapportConventions(`${tete}La société SC ZETA ${fin('500,00')}`).soldes.map((x) => x.titulaire), ['SC ZETA']); // inventé
});
