// Lot A22d (action 22) : la raison d'une case à prouver est calculée depuis la nature de ses écritures (apport, à-nouveau, achat,
// amortissement, facture non parvenue, sortie, virement…), un test par nature. Fiche : docs/lancements/LOT-A22d.json.
// Données INVENTÉES (dépôt public) : aucun montant réel, année inventée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { liasse2033B } from '../compta/preuves/liasse.js';
import { liasseEntiere, fusionnerLiasse } from '../compta/preuves/liasse-entiere.js';
import { raisonsDesCases } from '../compta/preuves/liasse-raisons.js';
import { naturesDuFec, raisonsExercice, raisonsEmprunts, horsBilan, chargesGroupees, completerRaisons } from '../compta/preuves/liasse-natures.js';
const CFG = createRequire(import.meta.url)('../config/liasse_is.json');

let num = 0;
const L = (/** @type {string} */ journal, /** @type {string} */ date, /** @type {any} */ ecriture, /** @type {[string, number][]} */ comptes) => comptes.map(([compte, net]) => ({ cle: `k${num++}`, compte, journal, date, ecriture, debit: Math.max(net, 0), credit: Math.max(-net, 0), libelle: 'X', libelle_compte: compte }));
const E = (/** @type {any} */ n, /** @type {[string, number][]} */ ...cs) => L('OD', '2031-06-30', n, cs);
const AN = (/** @type {[string, number][]} */ ...cs) => L('AN', '2031-01-01', '1', cs);
const lancer = (/** @type {any[]} */ fec) => {
  const l = liasse2033B({ an: 2031, fec, ecarts: { comptes: [], ecarts: [] }, verdicts: [], lignes: [], pieces: [], acceptes: [], juge: null, journauxOuverture: ['AN'], regles: CFG.resultat, sources: {} });
  const ent = liasseEntiere({ an: 2031, fec, journauxOuverture: ['AN'], regles: CFG, b: l, pages: null, prec39c: null, accuseOk: true });
  return { avant: structuredClone([...l.cases, ...ent.cases]), cases: fusionnerLiasse(l, ent, { ok: false }).cases };
};
const cas = (/** @type {any[]} */ cs, /** @type {string} */ fm, /** @type {string} */ k) => cs.find((x) => x.formulaire === fm && x.case === k);
const txt = (/** @type {any} */ x) => x.causes.map((/** @type {any} */ c) => c.cause).join(' | ');
const nature = (/** @type {any[]} */ fec, /** @type {string} */ c) => [...(naturesDuFec(fec, 2031, ['AN']).natures.get(c) || new Map()).values()];

const OUV = AN(['211000', 100000], ['213000', 400000], ['281300', -60000], ['408100', -7000], ['108000', -433000]); // inventé
const APPORT = E('10', ['211400', 30000], ['213400', 90000], ['218140', 15000], ['108000', -135000]); // inventé
const ACHAT = E('11', ['218110', 12000], ['108000', -12000]), DOT = E('12', ['681100', 9000], ['281300', -8000], ['281811', -1000]); // inventé
const FNP = [...E('13', ['408100', 7000], ['622600', -7000]), ...E('14', ['622600', 8000], ['408100', -8000])]; // inventé
const FEC = [...OUV, ...APPORT, ...ACHAT, ...DOT, ...FNP, ...E('15', ['108000', 70000], ['706000', -70000]), ...E('16', ['606000', 5500], ['108000', -5500])]; // inventé
const { avant, cases } = lancer(FEC);

test('A22d-1 : apport : terrain et autre immobilisation contre l’exploitant : jamais une facture d’achat', () => {
  for (const [k, c] of [['422', '211400'], ['432', '213400'], ['452', '218140']]) assert.match(txt(cas(cases, '2033-C', k)), new RegExp(`^bien entré au bilan par le compte de l’exploitant \\(comptes ${c} ; terrain et autres immobilisations dans une même écriture\\), sans paiement dans ce FEC : apport, ou achat payé hors de l’activité ; à prouver : valeur et date d’entrée`));
  assert.doesNotMatch(txt(cas(cases, '2033-C', '422')), /facture|achats de l’exercice/); assert.doesNotMatch(txt(cas(cases, '2033-C', '432')), /facture/);
  assert.deepEqual(nature(E('1', ['211400', 5], ['213400', 5], ['455000', -10]), '211400'), ['apport']);
});

test('A22d-2 : apport sans terrain, ou terrain seul dans son écriture : « achats », jamais un apport deviné', () => {
  assert.deepEqual(nature(E('1', ['213400', 5], ['218140', 5], ['108000', -10]), '213400'), ['achat']);
  assert.deepEqual(nature(E('1', ['211400', 5], ['108000', -5]), '211400'), ['achat']);
  assert.deepEqual(nature(E('1', ['211400', 5], ['213400', 5], ['164000', -10]), '211400'), ['achat'], 'payé par un prêt : pas un apport');
  for (const c of ['164000', '512000', '404000']) { const N = naturesDuFec(E('1', ['211400', 20], ['213400', 80], [c, -90], ['108000', -10]), 2031, []); assert.deepEqual([...N.natures.get('213400')?.values() || []], ['achat'], c); assert.deepEqual(N.exploitant, { 'achats immobilisés': 1 }); } // relecture G1 : financé en partie
});

test('A22d-3 : achat : facture (ou acte) et paiement ; case mixte : deux phrases, chacune avec ses comptes', () => {
  assert.match(txt(cas(cases, '2033-C', '452')), /\(comptes 218140 ;.* \| achats de l’exercice \(comptes 218110\) : facture \(ou acte\) et paiement à prouver un par un$/);
  for (const c of ['404000', '512000', '455000', '467000', '101000']) assert.deepEqual(nature(E('1', ['218110', 5], [c, -5]), '218110'), ['achat'], c);
});

test('A22d-4 : à-nouveaux : actes et factures d’origine ; amortissement : cumul à refaire ; partage du terrain seulement sur 211 et 213', () => {
  assert.match(txt(cas(cases, '2033-C', '420')), /valeur d’entrée des immobilisations d’avant l’exercice \(comptes 211000\) : reprise du bilan de l’an dernier ; actes d’achat.*partage entre terrain et construction/);
  assert.match(txt(cas(cases, '2033-C', '520')), /amortissements cumulés d’avant l’exercice \(comptes 281300\).*à refaire depuis la valeur d’entrée.*pas de paiement propre/);
  const m = lancer([...FEC, ...AN(['218400', 4000], ['108000', -4000])]).cases; // inventé
  assert.match(txt(cas(m, '2033-C', '470')), /valeur d’entrée.*\(comptes 218400\)/); assert.doesNotMatch(txt(cas(m, '2033-C', '470')), /partage entre terrain/);
  assert.match(txt(cas(cases, '2033-A', '028')), /^valeur d’entrée.* \| bien entré au bilan.*\(comptes 211400, 213400, 218140 ;.* \| achats de l’exercice \(comptes 218110\)/);
});

test('A22d-5 : dotation : valeur, mise en service, durée ; jamais un paiement demandé ; reprise d’un 28 = correction', () => {
  assert.match(txt(cas(cases, '2033-C', '522')), /^dotations de l’exercice \(comptes 281300\) : dépendent de la valeur d’entrée, de la mise en service et de la durée/);
  assert.doesNotMatch(txt(cas(cases, '2033-A', '030')), /pièce et paiement|facture/); assert.match(txt(cas(cases, '2033-A', '030')), /^amortissements cumulés.* \| dotations de l’exercice \(comptes 281300, 281811\)/);
  assert.deepEqual(nature(E('1', ['281300', 5], ['108000', -5]), '281300'), ['correction']);
  assert.match(raisonsExercice(['281300'], naturesDuFec(E('', ['281300', -5]), 2031, []))[0].cause, /pas de paiement propre$/, 'écriture sans numéro : toujours aucun paiement demandé');
});

test('A22d-6 : totaux de la colonne début : leurs rangées, puis la raison d’ouverture gardée', () => {
  assert.match(txt(cas(cases, '2033-C', '490')), /calculée à partir d’autres cases.*à prouver : [^)]*420, 430/); assert.match(txt(cas(cases, '2033-C', '570')), /calculée.*520/);
});

test('A22d-7 : factures non parvenues : reprise en entier seulement au centime', () => {
  assert.equal(txt(cas(cases, '2033-A', '166')), 'factures non parvenues passées par le cabinet dans l’exercice (comptes 408100) : facture et paiement à prouver | provision d’ouverture reprise en entier dans l’exercice (comptes 408100) : plus rien de l’ouverture dans le solde');
  const p = lancer([...FEC, ...E('17', ['622600', 1], ['408100', -1]), ...E('18', ['408100', -1], ['622600', 1]), ...E('19', ['408100', 1], ['622600', -1])]).cases; // inventé : débits ≠ ouverture
  assert.match(txt(cas(p, '2033-A', '166')), /ouverture au 1er janvier \(comptes 408100\)/); assert.doesNotMatch(txt(cas(p, '2033-A', '166')), /reprise en entier/);
});

test('A22d-8 : compte de l’exploitant : écritures comptées par nature ; banque dite absente seulement si aucun compte 51 ou 53', () => {
  assert.match(txt(cas(cases, '2033-A', '120')), /^compte de l’exploitant \(comptes 108000\).*ouverture reprise.*par nature : achats immobilisés \(1\), biens entrés au bilan \(1\), charges \(1\), recettes \(1\) ; aucun compte de banque dans ce FEC/);
  const b = lancer([...FEC, ...E('20', ['512000', 100], ['706000', -100])]).cases; assert.doesNotMatch(txt(cas(b, '2033-A', '120')), /aucun compte de banque/); // inventé
  const N = naturesDuFec([...E('1', ['164000', 5], ['661100', 1], ['108000', -6]), ...E('2', ['120000', 5], ['108000', -5]), ...E('3', ['401000', 5], ['108000', -5])], 2031, []); // inventé
  assert.deepEqual(N.exploitant, { 'échéances de prêt': 1, 'affectation du résultat': 1, 'dettes ou créances réglées': 1 });
  const M = naturesDuFec([...E('4', ['108000', 5], ['165000', -5]), ...E('5', ['108000', 5], ['164000', -5])], 2031, []); // inventé, relecture M3
  assert.deepEqual(M.exploitant, { 'dépôts de garantie': 1, 'autres mouvements d’emprunts': 1 });
});

test('A22d-18 : immobilisations financières (26, 27) : ni « acte d’achat » ni « achat »', () => {
  assert.deepEqual(nature(E('1', ['275000', 5], ['108000', -5]), '275000'), ['autre']);
});

test('A22d-9 : sortie, virement : chacune sa phrase, jamais « achat »', () => {
  assert.deepEqual(nature(E('1', ['218110', -5], ['675000', 5]), '218110'), ['sortie']); assert.deepEqual(nature(E('1', ['218110', -5], ['281811', 3], ['108000', 2]), '218110'), ['sortie']);
  assert.deepEqual(nature(E('1', ['218110', -5], ['218400', 5]), '218400'), ['virement']); assert.deepEqual(nature(E('1', ['218110', -5], ['218400', 5]), '218110'), ['virement']);
  const v = lancer([...FEC, ...E('21', ['213000', -10000], ['675000', 10000])]).cases; assert.match(txt(cas(v, '2033-C', '434')), /^sorties ou reprises de l’exercice \(comptes 213000\) : pièce de chaque sortie/); // inventé
});

test('A22d-10 : écriture sans numéro, déséquilibrée ou d’une autre année : phrase générale, aucune nature devinée', () => {
  for (const f of [E('', ['218110', 5], ['108000', -5]), E(null, ['218110', 5], ['108000', -5]), E('1', ['218110', 5], ['108000', -4])]) assert.deepEqual(nature(f, '218110'), ['autre']);
  assert.match(raisonsExercice(['218110'], naturesDuFec(E('', ['218110', 5]), 2031, []))[0].cause, /^écritures de l’exercice au FEC du cabinet \(comptes 218110\) : pièce et paiement à prouver$/);
  assert.deepEqual(nature(L('OD', '2030-12-31', '1', [['218110', 5], ['108000', -5]]), '218110'), []); assert.deepEqual(nature(OUV, '213000'), []);
  assert.deepEqual(nature([...E('1', ['218110', 5], ['108000', -5]), ...L('HA', '2031-06-30', '1', [['211000', 5], ['108000', -5]])], '218110'), ['achat'], 'même numéro, autre journal : deux écritures');
});

test('A22d-11 : emprunts : synthèse prêt par prêt ; prêt hors du bilan : même phrase ; sans tableau contrôlé : rien', () => {
  const hors = horsBilan({ pret: 'c', statut: 'hors-bilan', cause: 'prêt hors du bilan de l’exercice, donc hors de cette case : r ; ses intérêts ne sont pas déductibles ici' }, true); // inventé
  assert.match(hors.cause, /^prêt hors du bilan de l’exercice \(r\) : aucun montant dans cette case ; des intérêts de ce prêt sont pourtant passés en charges financières \(case 294\) : part louée à prouver$/); assert.doesNotMatch(horsBilan({ cause: 'z ; ses intérêts' }, false).cause, /294/);
  const cs = [{ cause: 'autre compte' }, { pret: 'a', comptes: ['1'], ecart: 0, statut: 'prouvee', cause: 'égal' }, { pret: 'b', comptes: ['2'], ecart: 1250, statut: 'a-corriger', cause: 'pause' }, { pret: 'c', comptes: [], statut: 'a-prouver', cause: 'sans compte' }, { pret: 'd', comptes: ['4'], statut: 'illisible', cause: 'illisible' }]; // inventé
  const r = /** @type {any[]} */ (raisonsEmprunts(cs, [hors])); assert.deepEqual(r.map((x) => x.pret), [undefined, undefined, 'b', 'd', 'c', 'a']);
  assert.match(r[0].cause, /à corriger ou à prouver : b \(écart 12,50 €\), d ; égaux au tableau : a ; hors du bilan : c$/); assert.equal(r[4].cause, hors.cause);
  assert.equal(raisonsEmprunts([cs[4]], []), null); assert.equal(raisonsEmprunts([], []), null);
});

test('A22d-12 : « prouvé à ce jour » en tête, hors du compte des raisons ; « question ouverte » ; rien si nul ou absent', () => {
  const x = (/** @type {any} */ plus) => txt(raisonsDesCases([{ formulaire: '2033-B', case: '242', cabinet: 90, juge: 90, fec_centimes: 9000, statut: 'a-prouver', causes: [{ cause: 'QUESTION POUR UNTEL : a' }, { cause: 'b' }], nb_causes: 2, ...plus }])[0]); // inventé
  assert.equal(x({ prouve_centimes: 1000 }), 'prouvé à ce jour : 10,00 € sur 90,00 € ; le reste est listé ci-dessous (2 raisons, toutes écrites) | question ouverte : a | b');
  assert.match(x({ prouve_centimes: 1000, nb_causes: 40 }), /\(40 raisons, les 2 premières écrites\)/); assert.match(x({ prouve_centimes: 0 }), /^question ouverte/); assert.match(x({}), /^question ouverte/);
  assert.equal(raisonsDesCases([{ formulaire: '2033-B', case: '242', cabinet: 90, juge: 90, fec_centimes: 9000, prouve_centimes: 5, statut: 'a-prouver', causes: [{ cause: 'b' }], nb_causes: 1 }])[0].nb_causes, 1); // inventé
});

const CHARGES = [...E('30', ['615200', 5000], ['108000', -5000]), ...E('31', ['614000', 700], ['108000', -700])]; // inventé
const F2 = [...FEC, ...E('32', ['218110', 700], ['108000', -700]), ...E('33', ['218400', 2000], ['108000', -2000]), ...E('34', ['218400', 3000], ['108000', -3000]), ...CHARGES]; // inventé
const A = (/** @type {string} */ compte, /** @type {number} */ montant, /** @type {any} */ plus) => ({ source: 'fec', compte, montant, bien: 'b1', date: '2031-06-30', statut: 'a-prouver', raisons: [], cle: /** @type {any} */ (F2.find((l) => l.compte === compte && l.debit === montant)).cle, ...plus });
const FIN = () => ({ // inventé
  acquisitions: { completude: { exigee: '2032-03-01' }, acquisitions: [A('211400', 30000, { terrain: true, raisons: ['terrain-acte-absent'] }), A('213400', 90000, {}), A('218110', 700, { piece: 'p', raisons: ['double-passage-charge', 'releves-incomplets', 'remboursement-possible'], double_passage: CHARGES[2].cle, verdict_paiement: { statut: 'prouve-banque' }, plan: { raisons: ['duree-source-non-lue'] } }),
    A('218400', 2000, { raisons: ['montant-non-verifie'] }), A('218400', 3000, { piece: 'q', plan: { duree_usuelle: { statut: 'charge' } } }), { ...A('218110', 700, {}), source: 'banque', cle: 'autre' }] },
  dotations: { cabinet: 9000, sommes: { prouve: 0, total: 9100, egal_cabinet: 6000, a_prouver: 3100 }, lignes: [{ raisons: ['duree-non-sourcee'] }] },
  dettes_cloture: { comptes: [{ compte: '408', fec: 8000, calcul: 0, ecart: -8000, causes: [{ cause: 'aucune pièce' }] }, { compte: '401', fec: 0, calcul: 0, ecart: 0, causes: [] }] },
  impots: { prouve_centimes: 4000, prouvees: [{ preuve: 'ocr', piece: 'p1', bien: 'b1', montant: 1000 }, { preuve: 'texte', piece: 'p2', bien: 'b2' }], a_prouver: [{ raison: 'part-non-prouvee', bien: 'b3', avis: 900 }], cabinet: { total_centimes: 5000, ecritures_sans_avis_prouve: [{ libelle: 'TF', montant: 300 }], avis_sans_ecriture: [{ piece: 'p2', montant: 200 }] } },
});
const LIM = { cases: [{ case: '318', depose: 1500, selon_texte: 400, ecart: -1100, causes: ['frais-activite'] }, { case: '39C-C', depose: 5, selon_texte: 5, ecart: 0, causes: null }] }; // inventé
const base2 = () => lancer(F2).cases.map((/** @type {any} */ x) => (['254', '244', '318', '242'].includes(x.case) && x.formulaire === '2033-B' ? { ...x, statut: 'a-prouver', causes: x.causes.length ? x.causes : [{ cause: 'r' }] } : x));
const plus = (/** @type {any} */ e = {}) => completerRaisons(base2(), { fin: FIN(), limite: LIM, fec: F2, an: 2031, journauxOuverture: ['AN'], regles: CFG, ...e });

test('A22d-13 : achats : lignes du FEC seulement, sans le bien entré au bilan ; double passage seul ou groupé, dit des deux côtés', () => {
  const r = plus(), c472 = txt(cas(r, '2033-C', '472')), c452 = txt(cas(r, '2033-C', '452'));
  assert.match(c472, /2 achats : 1 facture reliée, 0 paiement prouvé.*1 montant non vérifié sur sa facture \(20,00 €\) ; 2 achats peut-être passés aussi en charge \(20,00 ; 30,00 €\) ; 1 qui peut être passé en charge \(élément non significatif, faculté, PCG art. 212-6\) \(30,00 €\) ; aucun prouvé en entier/);
  assert.match(c452, /^bien entré.* \| achats de l’exercice.* \| 1 achat : 1 facture reliée, 1 paiement prouvé.*aucun prouvé en entier : relevés de banque ou comptes rendus de gérance pas prouvés complets jusqu’au 01\/03\/2032, remboursement ou annulation encore possible, durée sans source lue/);
  assert.match(txt(cas(r, '2033-A', '028')), /3 achats :/); assert.match(txt(cas(r, '2033-C', '422')), /terrain : aucun acte lu ne donne sa valeur/);
  assert.match(txt(cas(r, '2033-B', '242')), / \| achats immobilisés peut-être passés aussi en charge ici : 7,00 € \(compte 614000\) ; 20,00 \+ 30,00 €, réunis en une écriture de 50,00 € \(compte 615200\) : à prouver, à ne compter qu’une fois$/);
  const t = completerRaisons([{ formulaire: '2033-B', case: '242', statut: 'a-prouver', causes: [{ cause: 'prouvé à ce jour : x' }, { cause: 'r' }], nb_causes: 9 }], { fin: FIN(), limite: null, fec: F2, an: 2031, journauxOuverture: ['AN'], regles: CFG })[0]; // relecture M2 : la tête reste en tête, son nombre reste vrai
  assert.deepEqual([t.causes.length, t.causes[0].cause, t.causes[1].cause, t.nb_causes], [3, 'prouvé à ce jour : x', 'r', 9]);
  const as = [{ bien: 'x', date: '2031-06-01', montant: 20 }, { bien: 'x', date: '2031-06-01', montant: 30 }], ch = (/** @type {any} */ p) => [{ date: '2031-06-30', debit: 50, credit: 0, ...p }]; // inventé
  assert.equal(chargesGroupees(as, ch({})).length, 1); assert.equal(chargesGroupees(as, ch({ debit: 51 })).length, 0); assert.equal(chargesGroupees(as, ch({ date: '2031-09-30' })).length, 0);
  assert.equal(chargesGroupees([as[0], { ...as[1], bien: 'y' }], ch({})).length, 0); assert.equal(chargesGroupees([{ ...as[0], bien: null }, { ...as[1], bien: null }], ch({})).length, 0);
});

test('A22d-14 : dotations, dettes, impôts, limite 39 C : lus dans leur calcul, écart seulement', () => {
  const r = plus();
  assert.match(txt(cas(r, '2033-B', '254')), /dotations recalculées : 0,00 € prouvés sur 91,00 € \(cabinet : 90,00 €\) ; 60,00 € égaux au cabinet.*31,00 € à prouver \(durées sans source lue\) ; sortie d’un bien/); assert.doesNotMatch(txt(cas(r, '2033-B', '254')), /non expliquée/);
  assert.match(txt(cas(r, '2033-A', '166')), /compte 408 : 80,00 € au cabinet, 0,00 € au calcul de l’appli \(aucune pièce\) ; calcul provisoire/); assert.doesNotMatch(txt(cas(r, '2033-A', '166')), /compte 401/);
  assert.match(txt(cas(r, '2033-B', '318')), /selon le texte \(CGI art. 39 C\) : 400 € et non 1.500 € déposés, écart .1.100 € : à trancher \(le dépôt retranche/); assert.doesNotMatch(txt(cas(r, '39C', '39C-C')), /selon le texte/);
  const t = txt(completerRaisons([{ formulaire: '2033-B', case: '244', statut: 'a-prouver', causes: [{ cause: 'r' }], nb_causes: 1 }], { fin: FIN(), limite: null, fec: F2, an: 2031, journauxOuverture: ['AN'], regles: CFG })[0]); // inventé
  assert.match(t, /^avis d’impôt prouvés \(avis et paiement\) : 2, dont 1 lu par OCR seulement \(10,00 €\), soit 40,00 € contre 50,00 € au cabinet \(écart .10,00 €\) ; à prouver : avis payé, part du bien en location meublée non prouvée \(b3, 9,00 €\) ; écritures du cabinet sans avis payé du même montant : TF \(3,00 €\) ; avis payé d’un montant absent du cabinet : b2 \(2,00 €\) \| r$/);
});

test('A22d-17 : impôts : chaque raison de la liste fermée dite en mots simples ; avis relié jamais dit « sans avis »', () => {
  const raisons = Object.keys(createRequire(import.meta.url)('../config/fin-lmnp.json').impots_taxes.raisons);
  const dit = (/** @type {any} */ x) => { const f = FIN(); f.impots.a_prouver = [x]; return completerRaisons([{ formulaire: '2033-B', case: '244', statut: 'a-prouver', causes: [{ cause: 'r' }] }], { fin: f, limite: null, fec: F2, an: 2031, journauxOuverture: ['AN'], regles: CFG })[0].causes[0].cause; };
  for (const raison of raisons) assert.ok(raison === 'degrevement' || !dit({ raison }).includes(raison), raison);
  assert.doesNotMatch(dit({ raison: 'occupant-a-etablir', piece: 'p9', avis: 100 }), /sans avis rattaché/); assert.match(dit({ raison: 'occupant-a-etablir', debite: 100 }), /impôt débité sans avis rattaché, taxe d'habitation/);
  assert.match(dit({ raison: 'inconnue' }), /raison non reconnue/);
});

test('A22d-15 : calcul absent, en erreur ou de forme inattendue : aucun ajout, aucune exception', () => {
  const b = base2();
  for (const fin of [null, undefined, {}, { acquisitions: { erreur: 'x' }, dotations: { erreur: 'x' }, impots: { erreur: 'x' }, dettes_cloture: { erreur: 'x' } }, { acquisitions: { acquisitions: 'x' }, dotations: { sommes: { total: null } }, dettes_cloture: {}, impots: { prouvees: 3 } }, { acquisitions: { acquisitions: [null] }, dettes_cloture: { comptes: [null] }, impots: { prouve_centimes: 1, prouvees: [null], a_prouver: [null] } }])
    for (const limite of [null, { erreur: 'x' }, { cases: [{}] }, { cases: [null] }]) assert.deepEqual(completerRaisons(b, { fin, limite, fec: F2, an: 2031, journauxOuverture: ['AN'], regles: CFG }), b);
  assert.deepEqual(naturesDuFec(/** @type {any} */ (null), 2031, []).parCle.size, 0);
});

test('A22d-16 : montants, statuts, ordre et nombre identiques ; aucune année, aucun nom écrit ; chaque case à montant a une raison', () => {
  const chiffres = (/** @type {any[]} */ xs) => xs.map((x) => { const { causes: _c, nb_causes: _n, statut_detail: _d, statut: _s, ...r } = x; return { ...r, st: x.statut_detail || x.statut }; });
  assert.deepEqual(chiffres(cases), chiffres(avant)); assert.deepEqual(chiffres(plus()), chiffres(base2()));
  for (const x of plus()) if (x.statut !== 'prouvee') assert.ok(x.causes.length && x.causes.every((/** @type {any} */ c) => c.cause && !/undefined|NaN|null/.test(c.cause)), x.case);
  assert.doesNotMatch(readFileSync(new URL('../compta/preuves/liasse-natures.js', import.meta.url), 'utf8'), /\b202\d\b/);
  assert.match(readFileSync(new URL('../api/_compta_base.js', import.meta.url), 'utf8'), /l\.fin_lmnp = await[^\n]*\n\s*completerLiasse\(l, \{ fec: fec\.lignes, an,.*await depot\.etatEcrire\(/, 'branché après le calcul des actions 57, 58, 25');
});
