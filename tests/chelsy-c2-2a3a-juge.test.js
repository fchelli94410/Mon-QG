// Lot C2-2a3a : juge de la 2065 cadre C (23 cases), lecture prudente : seule la valeur de « Déficit » est lue ; tout autre nombre est un
// orphelin. Page inventée qui reprend la mise en page réelle (libellés coupés, en colonnes, mots cassés par l'extraction).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juge2065, lireCadre2065, jugeLiasseA1, FRAGMENTS_2065_C, VERSION_JUGE_IS } from '../compta/preuves/liasse-is-pages.js';
import { LIASSE_CASES, verifierListe } from '../compta/faits/liasse-cases.js';

/** @param {{ normal?: string, deficit?: string, apresDeficit?: string, zfu?: string, siic?: string, gaucheOption?: string, libre?: string, sansFin?: boolean, doubleAutres?: boolean, colle?: string }} o */
function page({ normal = '', deficit = '', apresDeficit = '', zfu = '', siic = '', gaucheOption = '', libre = '', sansFin = false, doubleAutres = false, colle = '' } = {}) {
  const L = ['                                                     N° 2065-SD', '  Entête de la déclaration',
    '             C        RÉCAPITULATION DES ÉLÉMENTS D\'IMPOS ITION (cf. notice de la déclaration n°2065-SD)',
    `   1. Ré sultat fiscal Bénéfice imposable au taux normal          ${normal.padEnd(18)}Bénéfice imposable à 15%                    ${colle || 'Déficit'}${deficit ? `          ${deficit}` : ''}${apresDeficit ? `     ${apresDeficit}` : ''}`,
    '                           Résultat net de cession, de concession ou de sous-concession des brevets et droits de propriété industrielle assimilés imposable au taux de 10%',
    '   2. Plus-value s',
    '    P V à long terme imposables à 15%                                     P V à long terme imposables à 19%                                P V exonérées (art. 238 quindecies)',
    '    Autres P V imposables à 19%                                           P V à long terme imposables à 0%',
    '   3. Abatte me nts sur le bé né fice e t e xoné rations                                          Zone franche urbaine               Zone de revitalisation',
    '         Entreprise nouvelle art. 44 sexies            Jeunes entreprises innovantes,             Territoire entrepreneur' + (zfu ? `   ${zfu}   ` : '            ') + 'rurale, art. 44 quindecies           Zone de restructuration de',
    '                                                       art. 44 sexies-0 A                         art 44 octies A',
    '         France ruralités revitalisation                                                                                                                                  la défense art 44 terdecies',
    '         FRR art. 44 quindecies A                      Zone franche d’activité                    Zone de développement              Bassins d’ emploi à',
    '                                                       nouvelle génération                        prioritaire art. 44 septdecies     redynamiser, art. 44 duodecies       Autres dispositifs',
    '         Bassins urbains à dynamiser (BUD)             art.44 quaterdecies',
    '         art.44 sexdecies',
    '                                                                     Bénéfice ou déficit exonéré                                              P lus-values exonérées',
    `   Sociétés d'investissements immobiliers cotées                     (indiquer + ou - selon le cas)${siic ? `   ${siic}` : ''}                                           relevant du taux de 15%`,
    `   ${gaucheOption ? `${gaucheOption}   ` : ''}4. O ption pour le cré dit d'impôt outre -me r dans le secteur productif, art. 244 quater W du CGI`];
  if (libre) L.push(libre);
  if (doubleAutres) L.push('    Autres dispositifs');
  if (!sansFin) L.push('             F       CONTRIBUTION EXCEPTIONNELLE S UR LES BENEFICES DES GRANDES ENTREPRIS ES (CES )', '             I       CONTRIBUTION EXCEPTIONNELLE S UR LES GRANDES ENTREPRIS ES');
  return L.join('\n');
}
const et = (/** @type {any} */ j, /** @type {string} */ k) => j.cases[`2065|${k}`];
const CODES = Object.keys(FRAGMENTS_2065_C);
const AUTRES = CODES.filter((k) => k !== 'C1-deficit');

test('C2-2a3a-1 : cadre vide = 23 vides ancrées ; 23 cases = liste commune ; version', () => {
  assert.match(VERSION_JUGE_IS, /^juge-is-a3[a-e]$/);
  assert.deepEqual(CODES.sort(), LIASSE_CASES.cases.filter((c) => c.formulaire === '2065').map((c) => c.case).sort());
  const r = lireCadre2065(page());
  assert.deepEqual(r.illisibles, []);
  assert.equal(r.raison, null);
  const j = juge2065(page());
  for (const k of CODES) assert.deepEqual(et(j, k), { valeur: 0, etat: 'vide-ancre', raison: null }, k);
});

test('C2-2a3a-2 : « Déficit » lu en fin de ligne ; négatif, deux champs, libellé après = illisible ; collé = illisible', () => {
  const j = juge2065(page({ deficit: '226' })); // inventé
  assert.deepEqual(et(j, 'C1-deficit'), { valeur: 226, etat: 'imprime', raison: null }); // inventé
  for (const k of AUTRES) assert.equal(et(j, k).etat, 'vide-ancre', k);
  for (const o of [{ deficit: '(226)' }, { deficit: '-226' }, { deficit: '226', apresDeficit: '12' }, { deficit: '226', apresDeficit: 'Autre libellé' }, { colle: 'Déficit 226' }]) { // inventé
    assert.equal(et(juge2065(page(o)), 'C1-deficit').etat, 'illisible', JSON.stringify(o));
  }
});

test('C2-2a3a-3 : « 0 » après « taux normal » = orphelin : 22 illisibles, Déficit imprimé gardé, Déficit vide illisible', () => {
  const j = juge2065(page({ normal: '0', deficit: '226' })); // inventé
  assert.equal(et(j, 'C1-deficit').valeur, 226); // inventé
  for (const k of AUTRES) assert.equal(et(j, k).etat, 'illisible', k);
  assert.equal(et(j, 'C1-normal').valeur, null);
  assert.equal(et(juge2065(page({ normal: '0' })), 'C1-deficit').etat, 'illisible');
});

test('C2-2a3a-4 : orphelins : nombre derrière une boîte, « + », « 12,50 € », « X » à gauche de l\'option, nombre sur une ligne sans libellé', () => {
  for (const o of [{ zfu: '500' }, { siic: '+' }, { siic: '12,50 €' }, { gaucheOption: 'X' }, { libre: '                 750' }]) { // inventé
    const j = juge2065(page(o));
    for (const k of CODES) assert.equal(et(j, k).etat, 'illisible', `${JSON.stringify(o)} ${k}`);
    assert.equal(et(j, 'C3-zfu').valeur, null);
  }
  // libellé avec lettres : jamais orphelin
  assert.equal(et(juge2065(page({ libre: '   Mention libre du cabinet' })), 'C3-autres').etat, 'vide-ancre');
});

test('C2-2a3a-5 : fragment double = case illisible ; page ou zone introuvable = 23 illisibles', () => {
  const j = juge2065(page({ doubleAutres: true }));
  assert.equal(et(j, 'C3-autres').etat, 'illisible');
  assert.equal(et(j, 'C3-zrr').etat, 'vide-ancre');
  for (const p of [page({ sansFin: true }), page().replace('RÉCAPITULATION', 'RECAP'), page().replace(/C {8}RÉCAP/, 'C        RÉCAPITULATION DES ÉLÉMENTS\n C        RÉCAP')]) {
    assert.equal(lireCadre2065(p).illisibles.length, 23);
  }
  const bis = jugeLiasseA1(page().replace('N° 2065-SD', 'N° 2065 Bis-SD'));
  for (const k of CODES) assert.equal(bis.cases[`2065|${k}`].etat, 'illisible', k);
  const deux = jugeLiasseA1(`${page()}\f${page()}`);
  for (const k of CODES) assert.equal(deux.cases[`2065|${k}`].etat, 'illisible', k);
});

test('C2-2a3a-6 : mots cassés, apostrophe ’ et texte NFD reconnus ; zone arrêtée à la 1re « CONTRIBUTION EXCEPTIONNELLE »', () => {
  const nfd = page().normalize('NFD');
  assert.deepEqual(lireCadre2065(nfd).illisibles, []);
  const r = lireCadre2065(page({ libre: '' }) + '\n   999'); // inventé : après la fin de zone, ignoré
  assert.deepEqual(r.illisibles, []);
  const avant = page().replace('  Entête de la déclaration', '  CONTRIBUTION EXCEPTIONNELLE (rappel en tête)');
  assert.deepEqual(lireCadre2065(avant).illisibles, []);
});

test('C2-2a3a-7 : config v4 : C4 coche, autres 2065 sans type ; 360 cases dans jugeLiasseA1', () => {
  assert.equal(LIASSE_CASES.version, 'liasse-cases-2026-v4');
  const t = Object.fromEntries(LIASSE_CASES.cases.filter((c) => c.formulaire === '2065').map((c) => [c.case, c.type || 'montant']));
  assert.equal(t['C4-outremer'], 'coche');
  assert.equal(Object.values(t).filter((x) => x === 'montant').length, 22);
  assert.throws(() => verifierListe({ version: 'x', minimum: 1, cases: [{ formulaire: '2065', cadre: 'c', case: 'C4', libelle: 'l', type: 'oui' }] }), /type inconnu/);
  const r = jugeLiasseA1('autre page');
  assert.equal(Object.keys(r.cases).length, 360);
  assert.equal(LIASSE_CASES.cases.length, 360);
});
