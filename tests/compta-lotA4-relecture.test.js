// Lot A-4, corrections de la relecture indépendante (21/12/2026) : G1 (ligne d'échéance non reconnue jamais sautée), M5 (un seul
// lecteur pour les cases 156 et 294), M1 (sens attendu de l'écart), M3 (version de la liasse), M4 (date de départ du nouveau prêt),
// F4 (différés du début inconnus). Données fictives (aucun montant réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireEcheances, lireCapitalRestant, controlePrets, entreeInvalide } from '../compta/preuves/prets-bilan.js';
import { interetsTableau, controleInterets } from '../compta/preuves/prets-interets.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';

const ca = (/** @type {string} */ d, /** @type {string} */ m, /** @type {string} */ k, /** @type {string} */ i, /** @type {string} */ r, type = 'ECHEANCE') => `${type.padEnd(33)}${d}       1,0000        ${m}    ${k}       ${i}                                          ${r}`;
const lcl = (/** @type {string} */ d, /** @type {string[]} */ c, debut = 'ECH') => `${debut} ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;
const num = (/** @type {string} */ n, /** @type {string} */ d, /** @type {string[]} */ c) => `${n}  ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;

// lot A-4b (MOYEN 2) : 1re échéance retenue contrôlée : une échéance de l'an d'avant ouvre chaque tableau
const TCA = [
  ca('05/12/2029', '110,00', '100,00', '10,00', '1 100,00'), // inventé
  ca('05/11/2030', '110,00', '100,00', '10,00', '1 000,00'), // inventé
  ca('05/12/2030', '110,00', '100,00', '10,00', '900,00'), // inventé
  ca('05/01/2031', '110,00', '100,00', '10,00', '800,00'), // inventé
].join('\n');
const TLCL = [
  lcl('13/12/2029', ['90,00', '10,00', '0,00', '0,00', '100,00', '590,00', '0,00', '590,00']), // inventé
  lcl('13/11/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '500,00', '0,00', '500,00']), // inventé
  lcl('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '410,00', '0,00', '410,00']), // inventé
  lcl('13/01/2031', ['90,00', '10,00', '0,00', '0,00', '100,00', '320,00', '0,00', '320,00']), // inventé
].join('\n');
const TNUM = [
  'MONTANT TOTAL DEBLOQUE : EUR 400,00', // inventé
  'DATE DE DEPART DU PRET : 07.11.2030',
  num('001', '07/12/2030', ['0,00', '0,00', '5,00', '0,00', '5,00', '400,00']), // inventé
  num('002', '07/01/2031', ['0,00', '0,00', '5,00', '0,00', '5,00', '400,00']), // inventé
].join('\n');
const insere = (/** @type {string} */ t, /** @type {string} */ l) => { const x = t.split('\n'); x.splice(x.length - 1, 0, l); return x.join('\n'); };
/** les deux cases lisent par le même lecteur : chacune rend le tableau illisible */
const deuxIllisibles = (/** @type {string} */ t, /** @type {string} */ lecteur, /** @type {RegExp} */ raison) => {
  const e = /** @type {any} */ (lireEcheances(t, lecteur)), c = /** @type {any} */ (lireCapitalRestant(t, lecteur, 2030));
  assert.equal(e.ok, false, 'case 294'); assert.match(e.raison, raison);
  assert.equal(c.ok, false, 'case 156'); assert.match(c.raison, raison);
};

test('G1 : ligne datée avec au moins 2 montants non reconnue = tableau illisible (CA : REP, REGUL ; pas PAUSE)', () => {
  assert.equal(lireEcheances(TCA, 'ca').ok, true);
  deuxIllisibles(insere(TCA, 'REP 05/12/2030      10,00      10,00'), 'ca', /non reconnue/); // inventé
  deuxIllisibles(insere(TCA, ca('05/12/2030', '10,00', '10,00', '0,00', '900,00', 'REGUL')), 'ca', /non reconnue/); // inventé
  deuxIllisibles(insere(TCA, ca('05/12/2030', '110,00', '100,00', '10,00', '900,00', 'ECHEANCE  DIFFEREE')), 'ca', /non reconnue/); // inventé
  // ligne d'une autre année : jamais sautée non plus
  deuxIllisibles(insere(TCA, 'REGUL                            05/06/2010        10,00     10,00'), 'ca', /non reconnue/); // inventé
  // PAUSE : ligne d'information, même avec des montants
  assert.equal(lireEcheances(insere(TCA, 'PAUSE                            05/12/2030     TEMPORAIRE      10,00     900,00'), 'ca').ok, true); // inventé
  // ligne datée sans 2 montants (en-tête, taux seul) : information
  assert.equal(lireEcheances(['Date de valeur de la réalisation  05/10/2030', '                                 05/10/2030       1,0000', TCA].join('\n'), 'ca').ok, true);
});

test('G1 : LCL (ECHEANCE, REP dans un tableau « ECH ») et LCL numérotée (ligne sans numéro) = illisible', () => {
  deuxIllisibles(insere(TLCL, lcl('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '410,00', '0,00', '410,00'], 'ECHEANCE')), 'lcl', /non reconnue/); // inventé
  deuxIllisibles(insere(TLCL, 'REP 13/12/2030      10,00      10,00'), 'lcl', /non reconnue/); // inventé
  const sansNumero = insere(TNUM, `07/12/2030   ${['0,00', '0,00', '5,00', '0,00', '5,00', '400,00'].join('    ')}`); // inventé
  assert.match(/** @type {any} */ (lireEcheances(sansNumero, 'lcl-num')).raison, /non reconnue/);
  assert.equal(lireCapitalRestant(sansNumero, 'lcl-num', 2030).ok, false);
});

test('mises en page vues sur les tableaux rangés : CA « REALISATION » et « ECHEANCE DE », LCL « DBL » et échéances numérotées', () => {
  // réalisation (déblocage) : restant = précédent + montant réalisé ; une seule colonne = restant inchangé
  const real = [ca('05/10/2030', '', '', '', '1 000,00', 'REALISATION').replace(/1,0000\s+/, '1,0000    1 000,00    '), ca('05/11/2030', '110,00', '100,00', '10,00', '900,00'), // inventé
    ca('05/12/2030', '', '', '', '900,00', 'REALISATION'), ca('05/12/2030', '10,00', '10,00', '', '900,00', 'ECHEANCE DE'), ca('05/01/2031', '110,00', '100,00', '10,00', '800,00')].join('\n'); // inventé
  const r = /** @type {any} */ (lireEcheances(real, 'ca'));
  assert.equal(r.ok, true, r.raison); assert.deepEqual(r.lignes.map((/** @type {any} */ x) => x.interets), [1000, 1000, 1000]); // inventé
  assert.equal(r.lignes[0].crd, 90000); // inventé
  const realFausse = real.replace('1,0000    1 000,00', '1,0000    1 100,00'); // inventé
  assert.match(/** @type {any} */ (lireEcheances(realFausse, 'ca')).raison, /réalisation/);
  // LCL : déblocages (colonnes d'échéance nulles, restant qui monte), puis « ECH », puis échéances à venir numérotées
  const z = ['0,00', '0,00', '0,00', '0,00', '0,00'];
  const t = [lcl('13/10/2030', [...z, '600,00', '0,00', '600,00'], 'DBL'), lcl('13/11/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '510,00', '0,00', '510,00']), // inventé
    lcl('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '420,00', '0,00', '420,00']), lcl('13/01/2031', ['90,00', '10,00', '0,00', '0,00', '100,00', '330,00', '0,00', '330,00'], '014')].join('\n'); // inventé
  const l = /** @type {any} */ (lireEcheances(t, 'lcl'));
  assert.equal(l.ok, true, l.raison); assert.equal(l.lignes.length, 3);
  assert.deepEqual(lireCapitalRestant(t, 'lcl', 2030), { ok: true, crd: 42000, differes: 0, date: '2030-12-13' }); // inventé
  const dblInterets = lcl('13/10/2030', ['0,00', '1,00', '0,00', '0,00', '1,00', '600,00', '0,00', '600,00'], 'DBL'); // inventé
  assert.match(/** @type {any} */ (lireEcheances(t.replace(lcl('13/10/2030', [...z, '600,00', '0,00', '600,00'], 'DBL'), dblInterets), 'lcl')).raison, /déblocage/); // inventé
  // numérotée cassée (restant non enchaîné) : illisible comme une « ECH »
  assert.equal(lireEcheances(t.replace('330,00    ', '331,00    '), 'lcl').ok, false); // inventé
  // déblocage daté après la dernière échéance de l'exercice : restant du 31/12 non lu sur une échéance
  const tard = [lcl('13/11/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '510,00', '0,00', '510,00']), lcl('20/12/2030', [...z, '610,00', '0,00', '610,00'], 'DBL'), // inventé
    lcl('13/01/2031', ['90,00', '10,00', '0,00', '0,00', '100,00', '520,00', '0,00', '520,00'])].join('\n'); // inventé
  assert.match(/** @type {any} */ (lireCapitalRestant(tard, 'lcl', 2030)).raison, /déblocage/);
});

test('M5 : case 156 lue par le même lecteur que la case 294 : échéance ≠ somme des colonnes = illisible pour les deux', () => {
  const faux = TCA.replace(ca('05/12/2030', '110,00', '100,00', '10,00', '900,00'), ca('05/12/2030', '111,00', '100,00', '10,00', '900,00')); // inventé
  deuxIllisibles(faux, 'ca', /montant ≠ capital \+ intérêts/);
  const fauxLcl = TLCL.replace(/100,00(\s+410,00)/, '101,00$1'); // inventé
  deuxIllisibles(fauxLcl, 'lcl', /échéance ≠/);
  assert.deepEqual(lireCapitalRestant(TCA, 'ca', 2030), { ok: true, crd: 90000, differes: 0, date: '2030-12-05' }); // inventé
});

test('F4 : tableau qui commence dans l’exercice avec des différés en 1re ligne, sans période « du » = illisible', () => {
  const t = [lcl('13/11/2030', ['0,00', '0,00', '0,00', '0,00', '0,00', '500,00', '8,00', '508,00']), lcl('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '410,00', '8,00', '418,00']), // inventé
    lcl('13/01/2031', ['90,00', '10,00', '0,00', '0,00', '100,00', '320,00', '0,00', '320,00'])].join('\n'); // inventé
  assert.match(/** @type {any} */ (interetsTableau(t, 'lcl', 2030)).raison, /différés.*début|début.*différés/);
  // lot A-4b (MOYEN 2) : période déclarée, mais 1re échéance du tableau sans restant contrôlé : illisible (plus acceptée sans contrôle)
  assert.match(/** @type {any} */ (interetsTableau(t, 'lcl', 2030, { du: '2030-11-13' })).raison, /1re échéance/);
  assert.equal(interetsTableau(TLCL, 'lcl', 2030).ok, true, 'aucun différé en 1re ligne : lisible');
});

const PRETS = [{ id: 'p', comptes: ['164100'], refFec: 'PRET_P' }];
const FEC = (/** @type {number} */ d) => [{ cle: 'f', journal: 'OD', ecriture: '1', date: '2030-12-31', compte: '661100', libelle: 'Intérêts PRET_P', debit: d, credit: 0 }]; // inventé
const T = (/** @type {any} */ x) => [{ pret: 'p', lecteur: 'ca', item: 'i', ...x }];
const LUS = { p: { fichier: 'i', texte: TCA } };

test('M1 : cause d’écart d’intérêts admise seulement dans le sens écrit ; sens contraire, nul ou absent = à prouver', () => {
  // intérêts du tableau 2030 : 20,00
  const st = (/** @type {number} */ d, /** @type {any} */ x) => controleInterets({ an: 2030, prets: PRETS, tableaux: T(x), lus: LUS, quotesParts: {}, fec: FEC(d) }).prets[0]; // inventé
  const cause = { cause_interets: 'pause ignorée par le cabinet', source: 'tableau fictif' };
  assert.equal(st(1900, { ...cause, sens_interets: 'tableau>fec' }).statut, 'a-corriger'); // inventé
  assert.equal(st(2100, { ...cause, sens_interets: 'tableau<fec' }).statut, 'a-corriger'); // inventé
  const contraire = st(2100, { ...cause, sens_interets: 'tableau>fec' }); // inventé
  assert.equal(contraire.statut, 'a-prouver'); assert.match(contraire.cause, /sens/);
  assert.equal(st(1900, cause).statut, 'a-prouver', 'cause sans sens écrit'); // inventé
  const nul = st(2000, { ...cause, sens_interets: 'tableau>fec' }); // inventé
  assert.equal(nul.statut, 'a-prouver', 'écart nul alors qu’une cause est écrite : la cause ne colle plus'); assert.match(nul.cause, /nul/);
  assert.equal(st(2000, {}).statut, 'prouvee'); // inventé
});

test('M1 : même règle pour la case 156 (cause_ecart + sens_ecart)', () => {
  const st = (/** @type {number} */ s, /** @type {any} */ x) => controlePrets({ an: 2030, prets: PRETS, tableaux: T(x), lus: LUS, soldes: { 164100: s }, quotesParts: {} })[0]; // inventé
  const cause = { cause_ecart: 'pause ignorée par le cabinet', source: 'tableau fictif' };
  assert.equal(st(80000, { ...cause, sens_ecart: 'tableau>fec' }).statut, 'a-corriger'); // inventé
  assert.equal(st(95000, { ...cause, sens_ecart: 'tableau>fec' }).statut, 'a-prouver'); // inventé
  assert.equal(st(80000, cause).statut, 'a-prouver'); // inventé
  assert.equal(st(90000, { ...cause, sens_ecart: 'tableau>fec' }).statut, 'a-prouver'); // inventé
  assert.equal(st(90000, {}).statut, 'prouvee'); // inventé
});

test('M4 : nouveau prêt : date de départ imprimée lue, période « du » = lendemain du départ, sinon illisible', () => {
  const lus = { n: { fichier: 'n', texte: TNUM } };
  const t = (/** @type {any} */ periode) => ({ pret: 'n', lecteur: 'lcl-num', item: 'n', periode });
  assert.equal(entreeInvalide(t({ du: '2030-11-08' }), lus, {}), null);
  assert.match(/** @type {any} */ (entreeInvalide(t({ du: '2030-11-01' }), lus, {})).cause, /départ/);
  assert.match(/** @type {any} */ (entreeInvalide(t({}), lus, {})).cause, /départ/);
  const sansDate = { n: { fichier: 'n', texte: TNUM.replace(/DATE DE DEPART.*\n/, '') } };
  const r = /** @type {any} */ (entreeInvalide(t({ du: '2030-11-08' }), sansDate, {}));
  assert.equal(r.statut, 'illisible'); assert.match(r.cause, /départ/);
  // tableaux successifs : périodes contiguës, sinon des échéances tombent entre deux tableaux
  const TT = [{ pret: 'a', pretDe: 'p', lecteur: 'ca', item: 'i', periode: { au: '2030-11-07' } }, { pret: 'n', pretDe: 'p', lecteur: 'lcl-num', item: 'n', periode: { du: '2030-11-08' } }];
  const lus2 = { a: { fichier: 'i', texte: TCA }, n: { fichier: 'n', texte: TNUM } };
  const ok = controleInterets({ an: 2030, prets: PRETS, tableaux: TT, lus: lus2, quotesParts: {}, fec: FEC(2000) }).prets[0]; // inventé
  assert.notEqual(ok.statut, 'illisible', ok.cause);
  const trou = controleInterets({ an: 2030, prets: PRETS, tableaux: [{ ...TT[0], periode: { au: '2030-11-01' } }, TT[1]], lus: lus2, quotesParts: {}, fec: FEC(2000) }).prets[0]; // inventé
  assert.equal(trou.statut, 'illisible'); assert.match(trou.cause, /contiguës|trou/);
});

test('M3 : version de la liasse changée (base-liasse refaite au prochain passage)', () => {
  assert.equal(VERSION_LIASSE, 'liasse-10'); // lot AOUV (liasse-7 : lot A-19b ; liasse-6 : action 27 ; liasse-5 : lot A-4c ; liasse-4 : lot A-4b)
});

// ligne CA placée par colonnes : chaque montant finit à la position donnée (alignement à droite de pdftotext -layout)
const place = (/** @type {string} */ type, /** @type {string} */ d, /** @type {Array<[string, number]>} */ m) => m.reduce((l, [v, fin]) => l.padEnd(fin - v.length - 2) + '  ' + v, `${type.padEnd(33)}${d}       1,0000`);
test('CA : colonnes situées sur la page quand l’enchaînement ne tranche pas ; dernière échéance sans restant imprimé', () => {
  const t = [
    // 1re ligne, intérêts seuls (colonne des intérêts)
    place('ECHEANCE', '05/01/2030', [['10,00', 70], ['10,00', 90], ['1 000,00', 163]]), // inventé
    place('ECHEANCE', '05/02/2030', [['110,00', 70], ['100,00', 80], ['10,00', 90], ['900,00', 163]]), // inventé
    place('ECHEANCE DIFFEREE', '05/03/2030', [['9,00', 125], ['909,00', 163]]), // inventé
    place('ECHEANCE DIFFEREE', '05/04/2030', [['9,00', 125], ['918,00', 163]]), // inventé
    // montant = intérêts exigibles (différés remboursés), intérêts du mois différés à nouveau (colonne des différés)
    place('ECHEANCE', '05/05/2030', [['18,00', 70], ['18,00', 90], ['9,00', 125], ['909,00', 163]]), // inventé
    place('ECHEANCE', '05/06/2030', [['110,00', 70], ['91,00', 80], ['19,00', 90], ['809,00', 163]]), // inventé
    place('ECHEANCE', '05/07/2030', [['809,00', 70], ['800,00', 80], ['9,00', 90], ['9,00', 163]]), // inventé
    place('ECHEANCE', '05/08/2030', [['10,00', 70], ['9,00', 80], ['1,00', 90]]), // inventé : soldé, restant non imprimé
  ].join('\n');
  const r = /** @type {any} */ (lireEcheances(t, 'ca'));
  assert.equal(r.ok, true, r.raison);
  assert.deepEqual(r.lignes.map((/** @type {any} */ x) => [x.capital, x.interets, x.differes, x.crd]), [
    [0, 1000, 0, 100000], [10000, 1000, 0, 90000], [0, 0, 900, 90900], [0, 0, 1800, 91800], [0, 1800, 900, 90900], [9100, 1900, 0, 80900], [80000, 900, 0, 900], [900, 100, 0, 0]]); // inventé
  // charge de l'exercice = Σ colonne intérêts (différés remboursés compris) + différés dus au 31/12 − dus au début :
  // 10 + 10 + 9 + 9 + 9 (différé à nouveau) + 10 + 9 + 1 = 67,00
  // lot A-4b (MOYEN 2) : la 1re échéance retenue doit être contrôlée : une échéance de l'an d'avant (même restant) ouvre le tableau
  const avant = place('ECHEANCE', '05/12/2029', [['110,00', 70], ['100,00', 80], ['10,00', 90], ['1 000,00', 163]]); // inventé
  assert.match(/** @type {any} */ (interetsTableau(t, 'ca', 2030)).raison, /1re échéance/);
  assert.equal(/** @type {any} */ (interetsTableau(`${avant}\n${t}`, 'ca', 2030)).interets, 6700); // inventé
  // montant d'une colonne qui n'est ni le capital ni les intérêts des échéances complètes : illisible
  const ailleurs = t.replace(place('ECHEANCE', '05/05/2030', [['18,00', 70], ['18,00', 90], ['9,00', 125], ['909,00', 163]]), place('ECHEANCE', '05/05/2030', [['18,00', 70], ['18,00', 100], ['9,00', 125], ['909,00', 163]])); // inventé
  assert.match(/** @type {any} */ (lireEcheances(ailleurs, 'ca')).raison, /colonne du montant non située/);
  const premiere = t.replace(place('ECHEANCE', '05/01/2030', [['10,00', 70], ['10,00', 90], ['1 000,00', 163]]), place('ECHEANCE', '05/01/2030', [['10,00', 70], ['10,00', 100], ['1 000,00', 163]])); // inventé
  assert.match(/** @type {any} */ (lireEcheances(premiere, 'ca')).raison, /ambiguë/);
});
