// Lot reprise-n1-1 : ligne d'à-nouveau reprise des comptes N-1 approuvés. Tout est inventé (noms, comptes, montants).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { aNouveauxDuFec } from '../compta/faits/journal.js';
import { jugerRepriseN1, chercherAuDetail, sectionsDuDetail } from '../compta/preuves/reprise-n1.js';

const REGLES = createRequire(import.meta.url)('../config/liasse_is.json');
const RES = { benefice: '120000', perte: '129000' }, SHA = 'a'.repeat(64);
const f = (/** @type {string} */ compte, /** @type {number} */ solde, /** @type {string | null} */ aux = null) => ({ compte_fec: compte, champs: { debit: solde > 0 ? solde * 100 : 0, credit: solde < 0 ? -solde * 100 : 0, aux_num: aux, aux_lib: aux } }); // inventé
const page = (/** @type {string} */ nom, /** @type {string[]} */ lignes, date = '31/12/2024') => [`${nom}`, 'SOCIETE INVENTEE', `Etat exprimé en euros ${date}`, '12 mois 31/12/2023', ...lignes, `TOTAL DU BILAN ${/Actif/.test(nom) ? 'ACTIF' : 'PASSIF'} 9 999 9 999 100,00 100,00`].join('\n'); // inventé

/** dossier juste : 1 capital, 2 participations, 1 immobilisation et son amortissement, 2 comptes courants de sens contraires, TVA, banque et courus */
function dossier() {
  const fec = [f('101300', -6000), f('106100', -600), f('261001', 70), f('261002', 70), f('218100', 1360), f('281810', -412), // inventé
    f('455001', 5218), f('455002', -344), f('445510', -652), f('445712', -583), f('401', -530, 'FUN'), f('408100', -391), f('512001', 3140), f('518000', 186), f('706000', -532)]; // inventé
  const libelles = { 101300: 'CAPITAL VERSE', 106100: 'RESERVE LEGALE', 261001: 'ALPHA', 261002: 'BETA', 218100: 'INSTAL. GENER. DIV.', 281810: 'AMORT INSTAL. GENER. DIV.', // inventé
    455001: 'C/C ALPHA', 455002: 'C/C GAMMA', 445510: 'TVA A DECAISSER', 445712: 'TVA COLLECTEE 20%', 401: 'Collectif fournisseur', 408100: 'FACT.NON PAR', 512001: 'BANQUE', 518000: 'Intérêts courus' }; // inventé
  const actif = ['Autres participations 140 140', 'ALPHA 70 700,02 0,02', 'BET A 70 700,02 0,02', 'INST AL. GENER. DIV. 1 360 1 3600,33 0,31', 'AMORT INST AL. GENER. DIV. (412) (209) -97,13(203)-0,11 -0,06', // inventé
    'C/C ALPHA 5 218 4 907 6,343111,27', 'BANQUE 3 140 4 260 -26,29(1 120)7,41 9,03', 'Intérêts courus 186 1860,05']; // inventé
  const passif = ['CAPIT AL VERSE 6 000 6 00051,70 48,30', 'RESERVE LEGALE 600 6005,17 4,83', 'C/C GAMMA 344 3440,09', 'COLLECT IF FOURNISSEURS CREDIT EURS 530 417 27,101130,47 0,11', 'FACT .NON PAR 391 254 53,941370,29 0,33', // inventé
    'T VA A DECAISSER 652 498 30,921540,71 0,64', 'T VA COLLECT EE 20% 583 521 11,90620,84 2,91']; // inventé
  const cases = { '040': 140, '028': 1360, '030': 412, '072': 5218, '084': 3326, 120: 6000, 126: 600, 136: 532, 166: 921, 172: 1235, 173: 344 }; // inventé
  return { fec, libelles, actif, passif, cases, reprise: /** @type {Record<string, string>} */ ({}), pv: /** @type {any} */ ({ statut: 'prouve', raison: 'PV lu' }), plus: /** @type {any} */ ({}), total: /** @type {number | null} */ (null) };
}
/** total du passif imprimé : somme des cases du passif du dossier juste (174 : ajoutée par un essai, sans compte) */
const totalDe = (/** @type {any} */ d) => d.total ?? Object.entries(d.cases).reduce((t, [k, v]) => t + (Number(k) >= 120 && k !== '174' ? Number(v) : 0), 0); // inventé
const lignesDe = (/** @type {any} */ d) => aNouveauxDuFec(d.fec).map((o) => ({ ...o, compte: d.reprise[o.compte] || o.compte }));
const juge = (/** @type {any} */ d) => jugerRepriseN1({ an: 2025, lignes: lignesDe(d), fec: d.fec, libelles: d.libelles, reprise: d.reprise, banques: ['512001'], affectation: d.pv, regles: REGLES, resultat: RES, // inventé
  liasse: { a_prouver: [], docs: [`doc:${SHA}:juge`], cases: Object.fromEntries(Object.entries({ ...d.cases, 180: totalDe(d) }).map(([k, v]) => [`2033-A|${k}`, { type: 'montant', etat: 'imprime', centimes: /** @type {number} */ (v) * 100 }])) }, // inventé
  plaquette: { sha: SHA, texte: `${page("Détail de l'Actif", d.actif)}\nPage : 14\n${page('Détail du Passif', d.passif)}\nfin`, complet: true, tronque: false }, contredits: {}, ...d.plus });
const de = (/** @type {any} */ r, /** @type {string} */ compte, /** @type {string | null} */ aux = null) => r.lignes.find((/** @type {any} */ x) => x.compte === compte && (aux === null || x.aux === aux));
const remplacer = (/** @type {string[]} */ l, /** @type {RegExp} */ re, /** @type {string[]} */ ...n) => { const i = l.findIndex((x) => re.test(x)); assert.ok(i >= 0); l.splice(i, 1, ...n); };

test('dossier juste : tout est repris, la banque n’est pas jugée, rien n’est dit prouvé', () => {
  const r = juge(dossier());
  assert.deepEqual(r.lignes.filter((/** @type {any} */ x) => x.statut !== 'repris-n-1').map((/** @type {any} */ x) => [x.compte, x.statut, x.raison]), [['512001', 'non-jugee', null]]); // inventé
  assert.deepEqual([r.compteurs, r.manques, r.ecarts, r.raison], [{ reprises: 14, a_prouver: 0, non_jugees: 1 }, [], [], null]);
  assert.equal(JSON.stringify(r).includes('"prouve"'), false);
});
test('comptes seuls dans leur case (capital, réserve, résultat) ; le résultat n’a pas de ligne de détail à son nom', () => {
  const r = juge(dossier());
  for (const c of ['101300', '106100', '120000']) assert.equal(de(r, c).statut, 'repris-n-1'); // inventé
});
test('participations, comptes courants de sens contraires, amortissement entre parenthèses, TVA et dettes : sans leur ligne imprimée, à prouver', () => {
  for (const [re, c, cote] of /** @type {[RegExp, string, 'actif' | 'passif'][]} */ ([[/^BET A/, '261002', 'actif'], [/^T VA A DEC/, '445510', 'passif'], [/^FACT/, '408100', 'passif']])) { // inventé
    const d = dossier(); remplacer(d[cote], re); assert.match(de(juge(d), c).raison, /ligne .*absente/); }
  const d = dossier(); remplacer(d.actif, /^AMORT/, 'AMORT INST AL. GENER. DIV. 412 209 1,00'); assert.equal(de(juge(d), '281810').statut, 'a-prouver'); // inventé
  const s = dossier(); s.passif.push('C/C ALPHA 5 218 1,00'); remplacer(s.actif, /^C\/C ALPHA/, 'C/C ALPHA 9 218 1,00'); assert.equal(de(juge(s), '455001').statut, 'a-prouver'); // autre section, inventé
});
test('report à nouveau débiteur : négatif au passif, entre parenthèses', () => {
  const d = dossier(); d.fec.push(f('119000', 471)); Object.assign(d.libelles, { 119000: 'REPORT A NOUVEAU (DEBIT)' }); d.cases[134] = -471; // inventé
  assert.equal(de(juge(d), '119000').statut, 'repris-n-1'); // inventé
  d.passif.push('REPORT A NOUVEAU (DEBIT ) (471) (905) 1,00'); assert.equal(de(juge(d), '119000').statut, 'repris-n-1'); // inventé
  d.passif.pop(); d.passif.push('REPORT A NOUVEAU (DEBIT ) 471 905 1,00'); assert.match(de(juge(d), '119000').raison, /autre montant/); // inventé
});
test('deux tiers sous le même compte général : bloquants, les autres comptes de la case restent repris', () => {
  const d = dossier(); d.fec[10] = f('401', -500, 'FUN'); d.fec.push(f('401', -30, 'FDEUX')); const r = juge(d); // inventé
  for (const a of ['FUN', 'FDEUX']) { assert.equal(de(r, '401', a).statut, 'a-prouver'); assert.match(de(r, '401', a).raison, /détail par tiers non imprimé/); } // inventé
  assert.equal(de(r, '408100').statut, 'repris-n-1'); // inventé
});
test('tiers unique : libellé collectif au pluriel, avec son sens ; un autre mot est refusé', () => {
  assert.equal(de(juge(dossier()), '401').statut, 'repris-n-1'); // inventé
  const d = dossier(); remplacer(d.passif, /^COLLECT/, 'COLLECT IF FOURNISSEURS ETRANGERS 530 1,00'); assert.equal(de(juge(d), '401').statut, 'a-prouver'); // inventé
});
test('banques : non jugées ; sans leur ligne imprimée, les intérêts courus restent jugés sur la leur', () => {
  const d = dossier(); d.fec[13] = f('518000', 187); d.cases['084'] = 3327; const r = juge(d); // inventé
  assert.equal(de(r, '512001').statut, 'non-jugee'); assert.equal(de(r, '518000').statut, 'a-prouver'); // inventé
});
test('compte renommé : comparé sous son compte d’origine, statut sous son nouveau numéro', () => {
  const d = dossier(); d.reprise = { 401: '401000', 518000: '518800' }; const r = juge(d); // inventé
  assert.deepEqual(['401000', '518800'].map((c) => de(r, c).statut), ['repris-n-1', 'repris-n-1']); // inventé
});
test('deux comptes renommés vers le même, un seul égal : à prouver', () => {
  const d = dossier(); d.reprise = { 261001: '261000', 261002: '261000' }; assert.equal(juge(d).lignes.filter((/** @type {any} */ x) => x.compte === '261000' && x.statut === 'repris-n-1').length, 2); // inventé
  remplacer(d.actif, /^BET A/, 'BET A 60 1,00'); assert.deepEqual(juge(d).lignes.filter((/** @type {any} */ x) => x.compte === '261000').map((/** @type {any} */ x) => x.statut), ['a-prouver', 'a-prouver']); // inventé
  const e = dossier(); e.reprise = { 261001: '261000', 261002: '261000' }; remplacer(e.actif, /^ALPHA/, 'ALPHA 60 1,00'); // le premier des deux, inventé
  assert.deepEqual(juge(e).lignes.filter((/** @type {any} */ x) => x.compte === '261000').map((/** @type {any} */ x) => x.statut), ['a-prouver', 'a-prouver']); // inventé
});
test('un tiers du FEC N-1 absent des à-nouveaux : l’autre tiers du même compte est à prouver, « différent du FEC »', () => {
  const d = dossier(); d.reprise = { 261001: '261000', 261002: '261000' }; const t = lignesDe(d); t.splice(t.findIndex((x) => x.compte === '261000'), 1); d.plus = { lignes: t }; // inventé
  const l = juge(d).lignes.filter((/** @type {any} */ x) => x.compte === '261000'); assert.equal(l.length, 1); assert.match(l[0].raison, /différent du FEC/); // inventé
});
test('case juste par compensation de deux lignes fausses : les deux à prouver', () => {
  const d = dossier(); d.fec[8] = f('445510', -653); d.fec[9] = f('445712', -582); const r = juge(d); // inventé
  assert.deepEqual(['445510', '445712'].map((c) => de(r, c).statut), ['a-prouver', 'a-prouver']); // inventé
});
test('montant imprimé seulement dans la colonne de l’année d’avant : jamais pris', () => {
  for (const l of ['T VA A DECAISSER 652 -100,00(652)0,77', 'T VA A DECAISSER 652 100,00652-0,77']) { const d = dossier(); remplacer(d.passif, /^T VA A DEC/, l); assert.equal(de(juge(d), '445510').statut, 'a-prouver', l); } // inventé
});
test('nombres collés : doute levé par la case, ou seul doute de la case, sinon à prouver', () => {
  const d = dossier(); remplacer(d.passif, /^T VA COLLECT/, 'T VA COLLECT EE 20% 583 5830,14'); assert.equal(de(juge(d), '445712').statut, 'repris-n-1'); // 583583 dépasse la case // inventé
  const c = chercherAuDetail({ lib: 'BETA', montant: 337, collectif: false }, ['BETA 337 326 3,37']); assert.deepEqual([c.trouvees.length, c.doute], [1, 337326]); // inventé
  const deux = dossier(); deux.fec.push(f('444000', 337), f('445660', 264)); Object.assign(deux.libelles, { 444000: 'ETAT', 445660: 'TVA DEDUCTIBLE' }); deux.fec[6] = f('455001', 900000); deux.cases['072'] = 900601; // inventé
  remplacer(deux.actif, /^C\/C ALPHA/, 'C/C ALPHA 900 000 1,00'); deux.actif.push('ETAT 337 326 3,37', 'TVA DEDUCTIBLE 264 241 9,54'); // inventé
  assert.deepEqual(['444000', '445660', '455001'].map((x) => de(juge(deux), x).statut), ['a-prouver', 'a-prouver', 'repris-n-1']); // inventé
  remplacer(deux.actif, /^TVA DED/, 'TVA DEDUCTIBLE 264 53 2,00'); assert.equal(de(juge(deux), '444000').statut, 'repris-n-1'); // seul doute, tout le reste trouvé, inventé
  remplacer(deux.actif, /^TVA DED/); assert.equal(de(juge(deux), '444000').statut, 'a-prouver'); // inventé
});
test('nombres collés dans une case où des montants se compensent : le total de la case ne lève pas le doute', () => {
  const d = dossier(); d.fec.push(f('218200', 50), f('218400', 60)); Object.assign(d.libelles, { 218200: 'VEHICULE', 218400: 'MOBILIER', 218300: 'AVOIR' }); d.actif.push('VEHICULE 50 505 1,00', 'MOBILIER 60 606 1,00'); d.cases['028'] = 1470; // inventé
  assert.deepEqual(['218200', '218400'].map((c) => de(juge(d), c).statut), ['repris-n-1', 'repris-n-1']); // inventé
  d.fec.push(f('218300', -5)); d.actif.push('AVOIR (5) 1,00'); d.cases['028'] = 1465; // inventé
  assert.deepEqual(['218200', '218400', '218300'].map((c) => de(juge(d), c).statut), ['a-prouver', 'a-prouver', 'repris-n-1']); // inventé
});
test('même libellé et même montant, une seule ligne : aucun des deux ; deux lignes : les deux', () => {
  const d = dossier(); Object.assign(d.libelles, { 261002: 'ALPHA' }); remplacer(d.actif, /^BET A/); assert.deepEqual(['261001', '261002'].map((c) => de(juge(d), c).statut), ['a-prouver', 'a-prouver']); // inventé
  d.actif.push('ALPHA 70 700,02 0,02'); assert.deepEqual(['261001', '261002'].map((c) => de(juge(d), c).statut), ['repris-n-1', 'repris-n-1']); // inventé
});
test('même libellé, montants différents, même section : chacun trouvé par son montant', () => {
  const d = dossier(); Object.assign(d.libelles, { 455001: 'ALPHA' }); remplacer(d.actif, /^C\/C ALPHA/, 'ALPHA 5 218 4 907 6,34'); assert.deepEqual(['261001', '455001'].map((c) => de(juge(d), c).statut), ['repris-n-1', 'repris-n-1']); // inventé
});
test('libellé court qui commence comme un autre : la ligne de l’autre compte ne compte pas', () => {
  const d = dossier(); Object.assign(d.libelles, { 445510: 'TVA' }); remplacer(d.passif, /^T VA A DEC/, 'T VA S/ FACTURES 652 1,00'); assert.match(de(juge(d), '445510').raison, /absente/); // inventé
});
test('à-nouveau du journal différent du FEC N-1, ou sans compte au FEC : à prouver', () => {
  const d = dossier(), l = lignesDe(d); l[0] = { ...l[0], credit: l[0].credit + 1 }; l.push({ compte: '164100', aux: null, debit: 0, credit: 100 }); d.plus = { lignes: l }; const r = juge(d); // inventé
  assert.match(de(r, '101300').raison, /différent du FEC/); assert.match(de(r, '164100').raison, /différent du FEC/); // inventé
});
test('compte du FEC N-1 absent des à-nouveaux : dit dans les manques', () => {
  const d = dossier(); d.plus = { lignes: lignesDe(d).filter((x) => x.compte !== '218100') }; assert.deepEqual(juge(d).manques, ['218100']); // inventé
});
test('case imprimée sans à-nouveau, ou différente : dite dans les écarts, comptes de la case à prouver', () => {
  const d = dossier(); d.cases[174] = 90; assert.deepEqual(juge(d).ecarts, ['174']); // inventé
  d.total = totalDe(d); d.cases[166] = 922; const r = juge(d); assert.deepEqual(r.ecarts, ['166', '174']); assert.match(de(r, '408100').raison, /case 166 différente/); assert.equal(de(r, '101300').statut, 'repris-n-1'); // inventé
});
test('case absente, non lue ou compte sans case : à prouver', () => {
  const d = dossier(); d.total = totalDe(d); delete (/** @type {any} */ (d.cases))[126]; assert.match(de(juge(d), '106100').raison, /case 126/); // inventé
  const n = dossier(); n.plus = { liasse: { a_prouver: [], docs: [`doc:${SHA}:juge`], cases: Object.fromEntries(Object.entries({ ...n.cases, 180: totalDe(n) }).map(([k, v]) => [`2033-A|${k}`, { type: 'montant', etat: k === '126' ? 'illisible' : 'imprime', centimes: k === '126' ? null : Number(v) * 100 }])) } }; assert.match(de(juge(n), '106100').raison, /case 126/); // inventé
  const s = dossier(); s.fec.push(f('199000', -1)); Object.assign(s.libelles, { 199000: 'INCONNU' }); assert.match(de(juge(s), '199000').raison, /sans case/); // inventé
});
test('compte seul dans sa case, dont la ligne imprimée convient aussi à un autre compte : aucun des deux', () => {
  const d = dossier(); d.fec[1] = f('106100', -6000); d.cases[126] = 6000; Object.assign(d.libelles, { 106100: 'CAPITAL VERSE' }); remplacer(d.passif, /^RESERVE/); // inventé
  assert.deepEqual(['101300', '106100'].map((c) => de(juge(d), c).statut), ['a-prouver', 'a-prouver']); // inventé
});
test('compte seul dans sa case, mais sa ligne imprimée porte un autre montant : à prouver', () => {
  const d = dossier(); remplacer(d.passif, /^CAPIT AL/, 'CAPIT AL VERSE 6 001 6 00151,70'); assert.match(de(juge(d), '101300').raison, /autre montant/); // inventé
  remplacer(d.passif, /^CAPIT AL/); assert.equal(de(juge(d), '101300').statut, 'repris-n-1'); // inventé
});
test('chiffre ou virgule collés au montant, ligne qui convient à deux libellés : refusés', () => {
  const k = { lib: 'BETA', montant: 15, collectif: false };
  for (const l of ['BETA 150 1,00', 'BETA 15,40 1,00', 'BETA15 1,00', 'BETA 1 5', 'BETA -15 1']) assert.equal(chercherAuDetail(k, [l]).trouvees.length, 0, l); // inventé
  for (const l of ['BETA 15', 'BET A  15 12 1,00', 'bêta 15 1,00']) assert.equal(chercherAuDetail(k, [l]).trouvees.length, 1, l);
  const d = dossier(); Object.assign(d.libelles, { 261001: 'LOT', 261002: 'LOT 2' }); d.fec[2] = f('261001', 2150); d.fec[3] = f('261002', 150); d.cases['040'] = 2300; // inventé
  remplacer(d.actif, /^ALPHA/, 'LOT 2 150 1,00'); remplacer(d.actif, /^BET A/); assert.deepEqual(['261001', '261002'].map((c) => de(juge(d), c).statut), ['a-prouver', 'a-prouver']); // inventé
});
test('moins d’un demi-euro : pas de reprise sur un zéro', () => {
  const d = dossier(); d.fec[8].champs.credit += 0; d.fec.push({ compte_fec: '445660', champs: { debit: 0, credit: 40, aux_num: null, aux_lib: null } }); Object.assign(d.libelles, { 445660: 'TVA DED' }); d.passif.push('TVA DED 0 0'); // inventé
  assert.match(de(juge(d), '445660').raison, /moins d’un demi-euro/); // inventé
});
test('PV absent ou refusé : rien de repris, raison du PV', () => {
  for (const pv of [null, { statut: 'a-prouver', raison: 'PV non lu' }, { statut: 'a-prouver', raison: 'PV d’un autre exercice que N-1' }, 5]) { const d = dossier(); d.pv = pv; const r = juge(d); assert.equal(r.compteurs.reprises, 0); assert.match(r.raison, /PV/); assert.equal(de(r, '101300').statut, 'a-prouver'); assert.equal(de(r, '512001').statut, 'non-jugee'); } // inventé
});
test('plaquette absente, double, d’un autre exercice, coupée, autre document que la liasse : rien de repris', () => {
  const texte = (/** @type {any} */ d, date = '31/12/2024') => `${page("Détail de l'Actif", d.actif, date)}\n${page('Détail du Passif', d.passif, date)}`, d = dossier(); // inventé
  const bon = { sha: SHA, texte: texte(d), complet: true, tronque: false }; d.plus = { plaquette: bon }; assert.equal(juge(d).compteurs.reprises, 14);
  for (const [quoi, plus] of /** @type {[string, any][]} */ ([['absente', { liasse: null }], ['double', { liasse: { a_prouver: ['deux plaquettes rangées'], docs: [], cases: {} } }], ['texte absent', { plaquette: null }], ['coupé', { plaquette: { ...bon, tronque: true } }],
    ['incomplet', { plaquette: { ...bon, complet: false } }], ['autre exercice', { plaquette: { ...bon, texte: texte(d, '31/12/2023') } }], ['autre document', { plaquette: { ...bon, sha: 'b'.repeat(64) } }], // inventé
    ['deux documents', { liasse: { a_prouver: [], docs: [`doc:${SHA}:juge`, 'doc:autre:juge'], cases: { '2033-A|120': { type: 'montant', etat: 'imprime', centimes: 600000 }, '2033-A|180': { type: 'montant', etat: 'imprime', centimes: 100 * totalDe(d) } } } }], ['sans détail', { plaquette: { ...bon, texte: 'rien' } }], ['deux détails', { plaquette: { ...bon, texte: `${texte(d)}\n${texte(d)}` } }], ['sans fin', { plaquette: { ...bon, texte: texte(d).replace(/TOTAL DU BILAN PASSIF.*/, '') } }]])) { // inventé
    d.plus = { plaquette: bon, ...plus }; const r = juge(d); assert.equal(r.compteurs.reprises, 0, quoi); assert.ok(r.raison && r.raison.length > 10, quoi); }
});
test('détail sur deux pages : lu jusqu’au total, même exercice exigé sur chaque page', () => {
  const t = (/** @type {string} */ date) => `Détail de l'Actif\nEtat exprimé en euros 31/12/2024\nALPHA 50\nPage : 14\nDétail de l'Actif\nEtat exprimé en euros ${date}\nBETA 60\nTOTAL DU BILAN ACTIF 110\nDétail du Passif\nEtat exprimé en euros 31/12/2024\nTOTAL DU BILAN PASSIF 110`; // inventé
  assert.ok(sectionsDuDetail(t('31/12/2024'), 2025).actif?.includes('BETA 60')); assert.match(String(sectionsDuDetail(t('31/12/2023'), 2025).raison), /exercice/); assert.match(String(sectionsDuDetail(t('sans date'), 2025).raison), /exercice/); // inventé
});
test('compte 47 et classes 6 à 9 exclus ; 467 jugé comme les autres', () => { // inventé
  const d = dossier(); d.fec.push(f('471000', 30), f('467300', 20)); Object.assign(d.libelles, { 471000: 'ATTENTE', 467300: 'DELTA' }); d.actif.push('ATTENTE 30 1,00', 'DELTA 20 1,00'); d.cases['072'] = 5268; const r = juge(d); // inventé
  assert.match(de(r, '471000').raison, /compte 47/); assert.equal(de(r, '467300').statut, 'repris-n-1'); // inventé
  d.plus = { lignes: [...lignesDe(d), { compte: '606000', aux: null, debit: 100, credit: 0 }] }; assert.match(de(juge(d), '606000').raison, /classe/); // inventé
});
test('une pièce lue contredit le solde : à prouver, avec sa raison', () => {
  const d = dossier(); d.plus = { contredits: { 455002: 'solde lu différent sur la convention' } }; const x = de(juge(d), '455002'); assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, /convention/); // inventé
});
test('plaquette d’une autre société : même capital et même réserve, total du bilan différent, rien de repris', () => {
  const d = dossier(); d.total = 9000; const r = juge(d); assert.equal(r.compteurs.reprises, 0); assert.match(r.raison, /total du bilan/); assert.equal(de(r, '512001').statut, 'non-jugee'); // inventé
  const s = dossier(); s.plus = { liasse: { a_prouver: [], docs: [`doc:${SHA}:juge`], cases: { '2033-A|120': { type: 'montant', etat: 'imprime', centimes: 600000 } } } }; assert.match(juge(s).raison, /total du bilan/); // inventé
});
test('nombre collé : un montant négatif imprimé que rien n’explique interdit de lever le doute par le total de la case', () => {
  const d = dossier(); remplacer(d.passif, /^T VA COLLECT/, 'T VA COLLECT EE 20% 583 583 5200,10'); remplacer(d.passif, /^T VA A DEC/, 'T VA A DECAISSER 652 498 30,921540,71 0,64'); assert.equal(de(juge(d), '445712').statut, 'repris-n-1'); // inventé
  d.passif.push('AUTRE DETTE (583 000) (520) 1,00'); assert.equal(de(juge(d), '445712').statut, 'a-prouver'); // inventé
});
test('libellé imprimé deux fois, un seul compte : la seconde ligne, au montant différent, bloque', () => {
  const d = dossier(); d.actif.push('ALPHA 999 999 1,00'); assert.match(de(juge(d), '261001').raison, /autre montant/); // inventé
});
test('même libellé, autre compte soldé dans l’année : sa ligne ne gêne pas ; imprimée de travers, elle bloque', () => {
  const d = dossier(); d.actif.push('AL PHA 700 -100,00(700)3,19'); assert.equal(de(juge(d), '261001').statut, 'repris-n-1'); // inventé
  for (const l of ['AL PHA 700 -100,00(701)3,19', 'AL PHA 700 -10,00(700)3,19', 'AL PHA 700 100,007003,19']) { const f2 = dossier(); f2.actif.push(l); assert.equal(de(juge(f2), '261001').statut, 'a-prouver', l); } // inventé
  const c = dossier(); remplacer(c.passif, /^CAPIT AL/, 'CAPIT AL VERSE 6 000 -100,00(6 000)3,19'); assert.equal(de(juge(c), '101300').statut, 'a-prouver'); // inventé
});
test('compte de la société renommé en compte d’attente : jamais repris', () => {
  const d = dossier(); d.reprise = { 445510: '471000' }; assert.match(de(juge(d), '471000').raison, /compte 47/); const e = dossier(); e.libelles = { ...e.libelles, 471000: 'ATTENTE' }; e.fec.push(f('471000', 30)); e.actif.push('ATTENTE 30 1,00'); e.cases['072'] = 5248; e.reprise = { 471000: '467000' }; assert.match(de(juge(e), '467000').raison, /compte 47/); // inventé
});
test('colonne de l’année vide : montant suivi de son opposé, jamais pris', () => {
  for (const l of ['T VA A DECAISSER 652 (652)', 'T VA A DECAISSER 652 (652)0,77']) { const d = dossier(); remplacer(d.passif, /^T VA A DEC/, l); assert.equal(de(juge(d), '445510').statut, 'a-prouver', l); } // inventé
});
test('espaces insécables, doubles ou tabulations : lus comme une espace, le doute reste vu', () => {
  for (const l of ['BETA 583\u00a0583', 'BETA 583\u202f583', 'BETA 583  583', 'BETA\t583\t583']) assert.equal(chercherAuDetail({ lib: 'BETA', montant: 583, collectif: false }, [l]).doute, 583583, l); // inventé
});
test('compte seul dans sa case : libellé collé au nombre, montant précédé d’un tiret ou absent, à prouver', () => {
  for (const l of ['CAPIT AL VERSE6 001', 'CAPIT AL VERSE - 6 001', 'CAPIT AL VERSE']) { const d = dossier(); remplacer(d.passif, /^CAPIT AL/, l); assert.match(de(juge(d), '101300').raison, /autre montant/, l); } // inventé
});
test('montant illisible ou libellé absent : à prouver, jamais une exception', () => {
  const d = dossier(); delete (/** @type {any} */ (d.libelles))[455002]; assert.match(de(juge(d), '455002').raison, /libellé/); // inventé
  const l = lignesDe(dossier()); d.plus = { lignes: [...l, { compte: '455009', aux: null, debit: NaN, credit: 0 }] }; assert.equal(de(juge(d), '455009').statut, 'a-prouver'); // inventé
  for (const plus of [{ fec: null }, { fec: [{}] }, { lignes: null }, { lignes: [null] }, { libelles: null }, { liasse: 7 }, { liasse: { a_prouver: 3 } }, { plaquette: 'x' }, { regles: null }, { reprise: null }, { contredits: null }, { contredits: ['455002'] }, { contredits: 'lecture ratée' }, { contredits: new Map([['455002', 'x']]) }, { contredits: { 455002: '' } }, { reprise: [] }, { banques: null }]) { // inventé
    const n = dossier(); n.plus = plus; assert.doesNotThrow(() => juge(n)); const r = juge(n); assert.equal(r.compteurs.reprises, 0, JSON.stringify(plus)); if (!('lignes' in plus)) assert.ok(r.raison && r.raison.length > 10, JSON.stringify(plus)); }
  assert.doesNotThrow(() => jugerRepriseN1(/** @type {any} */ (null)));
});
test('ouverture d’un autre exercice que 2025 : rien de repris', () => { // inventé
  for (const an of [2024, 2026, null]) { const d = dossier(); d.plus = { an }; const r = juge(d); assert.equal(r.compteurs.reprises, 0); assert.match(r.raison, /2025/); } // inventé
});
