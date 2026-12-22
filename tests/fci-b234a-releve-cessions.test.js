// Lot FCI-B2-3-4a (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-4.md v2.1, relu « pro ») : relevé annuel des
// cessions de valeurs mobilières lu en faits. Données inventées (valeur, ISIN, compte, montants), montants en centimes entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveCessions, faitsReleveCessions, lectureCessions } from '../compta/faits/releve-cessions.js';
import { LECTEURS, entreeDe } from '../api/_compta_faits_documents.js';

const RELEVE = [
  '   OF                     Relevé annuel des cessions de valeurs mobilières',
  '        Relevé du 01.01.2030 au 31.12.2030',
  'Le détail des cessions dont nous avons connaissance sur le compte 99999999999, avec en première partie vos cessions',
  'Le montant de vos moins-values s\'élève à : 0,00 Euros.',
  '              Taux d\'abattement                 Montant globalisé des plus-values en Euros',
  '                    0 %                                         1100,50', // inventé
  '                   50%                                             0,00',
  '                   65 %                                            0,00',
  ' Rappel : Les abattements pour durée de détention applicables uniquement aux plus-values sont à déterminer.',
  '\f   Détail des cessions brutes, des gains bruts ou des pertes brutes réalisés',
  '   Désignation des valeurs     Informations     Taux d\'abattement    Montant brut des     Gain brut ou perte',
  '                               sur les cessions                                         abattement en Euros',
  '   VALEURINVENTEEXYZ',
  '   XX0000000001                                  0 %          10 000,00             100,25', // inventé
  '   01.03.2030',
  '   VALEURINVENTEEXYZ',
  '   XX0000000001                                  0%           2 500,00            1 000,25', // inventé
  '',
  '   15.04.2030',
  ' Depuis le 1er janvier 2018, les plus-values sont imposées au taux forfaitaire de 12,8 % (ainsi qu\'aux prélèvements',
  ' 50 % : Actions acquises avant le 1er janvier 2018 cédées entre 2 et 8 ans de détention.',
].join('\n');

test('B34a-1 : lecture complète (désignation de 15 lettres, montant ≥ 1 000 avec et sans espace, saut de page, ligne vide)', () => {
  const l = lireReleveCessions(RELEVE);
  assert.deepEqual(l.aProuver, []);
  assert.equal(l.du, '2030-01-01'); assert.equal(l.au, '2030-12-31'); assert.equal(l.moinsValues, 0);
  assert.deepEqual(l.totaux.map((x) => [x.taux, x.montant]), [['0', 110050], ['50', 0], ['65', 0]]); // inventé
  assert.deepEqual(l.cessions.map((c) => [c.designation, c.isin, c.taux, c.brut, c.gain, c.date]),
    [['VALEURINVENTEEXYZ', 'XX0000000001', '0', 1000000, 10025, '01.03.2030'], ['VALEURINVENTEEXYZ', 'XX0000000001', '0', 250000, 100025, '15.04.2030']]); // inventé
});

test('B34a-2 : faits (clés uniques, aucun n° de compte) et lecture tirée des faits', () => {
  const f = faitsReleveCessions({ texte: RELEVE, octetsSha: 'a'.repeat(64), nom: '2030 - n.pdf', id: 'i', origine: 'ocr' });
  assert.deepEqual(f.aProuver, []);
  assert.equal(new Set(f.faits.map((x) => x[0])).size, f.faits.length);
  assert.ok(!JSON.stringify(f.faits).includes('99999999999') && !JSON.stringify(f.doc).includes('99999999999'));
  assert.equal(f.doc[1].origine, 'ocr');
  const lu = lectureCessions(f.faits);
  assert.equal(lu.du, '2030-01-01'); assert.equal(lu.au, '2030-12-31'); assert.equal(lu.moinsValues, 0);
  assert.equal(lu.totaux.length, 3);
  assert.deepEqual(lu.cessions.map((c) => [c.date, c.isin, c.brut, c.gain]), [['2030-03-01', 'XX0000000001', 1000000, 10025], ['2030-04-15', 'XX0000000001', 250000, 100025]]); // inventé
});

test('B34a-3 : contrôles qui rendent le document à prouver', () => {
  const ko = (/** @type {string} */ t, /** @type {RegExp} */ re) => assert.ok(lireReleveCessions(t).aProuver.some((r) => re.test(r)), re.source);
  ko(RELEVE.replace('1100,50', '1100,51'), /total imprimé d'un taux/); // inventé
  ko(RELEVE.replace('s\'élève à : 0,00 Euros', 's\'élève à : 12,00 Euros'), /moins-values imprimées non nulles/); // inventé
  ko(RELEVE.replace(' 1 000,25', ' -1 000,25'), /perte imprimée/); // inventé
  ko(RELEVE.replace('15.04.2030', '15.04.2031'), /hors de la période/);
  ko(RELEVE.replace('Relevé du 01.01.2030 au 31.12.2030', 'Relevé du 01.02.2030 au 31.12.2030'), /année entière/);
  ko(RELEVE.replace('Relevé du 01.01.2030', 'Relevé du 01.01.2030 au 31.12.2030 Relevé du 01.01.2030'), /répétée/);
  ko(RELEVE.replace('   15.04.2030', '   (suite page suivante)'), /groupe de cession incomplet/);
  ko(RELEVE.replace('XX0000000001                                  0%', 'XX0000000001   cession partielle   0%'), /code ISIN hors format/);
  ko(RELEVE.replace('                   65 %', '                   65 % ou'), /ligne non lue dans la zone des totaux/);
  ko(RELEVE.replace('Relevé annuel des cessions de valeurs mobilières', 'RELEVÉ ANNUEL DES CESSIONS'), /format non lu/);
  ko(RELEVE + '\nRelevé annuel des cessions de valeurs mobilières', /format non lu/);
  ko(RELEVE.replace(/   XX0000000001 [^\n]*\n   01\.03\.2030\n/, '').replace(/   VALEURINVENTEEXYZ\n/, ''), /total imprimé d'un taux/);
});

test('B34a-4 : « 50 % » hors de la zone des totaux ignoré ; taux de cession sans total → à prouver', () => {
  assert.deepEqual(lireReleveCessions(RELEVE).totaux.length, 3);
  const sans = RELEVE.replace('                   65 %                                            0,00\n', '').replace(/0 %          10 000,00/, '65 %          10 000,00'); // inventé
  assert.ok(lireReleveCessions(sans).aProuver.includes('taux d\'une cession sans total imprimé'));
});

test('B34a-5 : lecteur enregistré, entrée « cessions » de l\'entité, nom = année imprimée, couverture annuelle', () => {
  const L = LECTEURS['releve-cessions-ca'];
  assert.ok(L && L.type === 'releve-cessions');
  const e = entreeDe('FCI', 'cessions');
  assert.ok(e && e.lecteur === 'releve-cessions-ca' && e.couverture === 'annuelle' && Array.isArray(e.familles) && !e.familles.length);
  assert.ok(new RegExp(e.motif).test('2030 - Releve annuel cessions valeurs mobilieres CA - FCI.pdf'));
  const lu = { du: '2030-01-01', au: '2030-12-31', cessions: [] };
  assert.deepEqual(L.nom('2030 - x.pdf', lu), []); assert.equal(L.nom('2029 - x.pdf', lu).length, 1);
  assert.ok(L.couvre(lu, 2030)); assert.ok(!L.couvre(lu, 2031)); assert.equal(L.annee(lu, 2030), '2030');
});

test('B34a-6 (relecture 1) : désignation perdue par l\'OCR, date impossible, ISIN coupé, taux hors liste → à prouver ; n° de compte jamais rangé', () => {
  const ko = (/** @type {string} */ t, /** @type {RegExp} */ re) => assert.ok(lireReleveCessions(t).aProuver.some((r) => re.test(r)), re.source);
  const compte = RELEVE.replace('abattement en Euros\n   VALEURINVENTEEXYZ', 'abattement en Euros\n   COMPTE N 99999999999');
  ko(compte, /groupe de cession incomplet/);
  assert.ok(!JSON.stringify(faitsReleveCessions({ texte: compte, octetsSha: 'b'.repeat(64), nom: 'n', id: 'i' }).faits).includes('99999999999'));
  ko(RELEVE.replace('abattement en Euros\n   VALEURINVENTEEXYZ', 'abattement en Euros\n   |'), /groupe de cession incomplet/);
  ko(RELEVE.replace('abattement en Euros\n   VALEURINVENTEEXYZ\n', 'abattement en Euros\n'), /groupe de cession incomplet/);
  ko(RELEVE.replace('01.03.2030', '31.02.2030'), /groupe de cession incomplet/);
  const coupe = RELEVE.replace('   15.04.2030', '   15.04.2030\n   VALEURINVENTEEXYZ\n   XX00 00000002                0 %          1 000,00             0,00\n   20.04.2030'); // inventé
  ko(coupe, /code ISIN hors format/);
  ko(RELEVE.replace('                   50%                                             0,00', '                    5 %                                            0,00'), /taux d'abattement hors liste/);
  ko(RELEVE.replace('XX0000000001                                  0 %', 'XX0000000001                                  5 %'), /taux d'abattement hors liste/);
});
