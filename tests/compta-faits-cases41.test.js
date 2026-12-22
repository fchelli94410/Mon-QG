// Action 41c (21/12/2026, feuille de route refaire-zero, section D) : statut de chaque case de l'action 41 imprimée sur la
// déclaration déposée (compta/faits/cases41.js, jeu « cases41 »). « Fini quand » : chaque case imprimée a un statut (juste, écart
// ou à prouver avec la raison) ; 2e passage = 0 écriture.
// Données INVENTÉES (dépôt public) : exercice 2031, montants entiers en centimes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statutsCases41, jeuCases41 } from '../compta/faits/cases41.js';
import { faitsAvis, lectureAvis } from '../compta/faits/avis.js';
import { jugerCases41, lignesBanqueAn } from '../api/_compta_faits_cases41.js';
import { rangerAvis } from '../api/_compta_faits_avis.js';
import { jugerCases41 as robot } from '../compta/preuves/avis.mjs';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2031;
const REGLES = { pas: { motif: 'IMPOT PAS', annee: 'REVENUS {an}' }, avance: { motif: 'AVANCE CREDIMPOT' } };
const CONNUES = ['2TR', '2CK', '4BA', '6DE', '8HW', '8HX', '8UU', 'avance'];
const decl = (/** @type {Record<string, any>} */ cases, /** @type {any[]} */ illisibles = [], /** @type {Record<string, number>} */ fois = {}) => ({ lecture: { cases, fois: { ...Object.fromEntries(Object.keys(cases).map((k) => [k, 1])), ...fois }, illisibles, admin: {} } });
const avis = (/** @type {Record<string, any>} */ v) => ({ lecture: { ...v, fois: Object.fromEntries(Object.keys(v).map((k) => [k, 1])), illisibles: [] } });
const avant = (/** @type {Record<string, number>} */ parAn) => ({ lecture: { csg_deductible_suivante: parAn, fois: Object.fromEntries(Object.keys(parAn).map((a) => [`csg_deductible_suivante ${a}`, 1])), illisibles: [] } });
const BANQUE = [
  { id: 'c|r|1', date: `${AN}-02-15`, montant: -30000, libelle: 'D.G.F.I.P. IMPOT PAS 123 | MOTIF: PRELEVEMENT A LA SOURCE REVENUS 203 | 1' },
  { id: 'c|r|2', date: `${AN}-05-15`, montant: -30000, libelle: 'D.G.F.I.P. IMPOT PAS 123 MOTIF: PRELEVEMENT A LA SOURCE REVENUS 2031' },
  { id: 'c|r|3', date: `${AN}-08-15`, montant: -10000, libelle: 'DGFIP IMPOT PAS MOTIF: PRELEVEMENT A LA SOURCE REVENUS 2030' },
  { id: 'c|r|4', date: `${AN}-09-15`, montant: -50000, libelle: 'DGFIP IMPOT 123 MOTIF: SOLDE IMPOT REVENUS 2030' },
  { id: 'c|r|5', date: `${AN + 1}-01-15`, montant: 20000, libelle: 'DGFIP MOTIF: AVANCE | CREDIMPOT' },
  { id: 'c|r|7', date: `${AN}-01-15`, montant: 19000, libelle: 'DGFIP MOTIF: AVANCE CREDIMPOT' },
  { id: 'c|r|8', date: `${AN}-11-15`, montant: -5000, libelle: 'D.G.F.I.P. IMPOT | PAS 123 MOTIF: PRELEVEMENT A LA SOURCE REVENUS | 2031' },
  { id: 'c|r|6', date: `${AN - 1}-11-15`, montant: -30000, libelle: 'DGFIP IMPOT PAS MOTIF: REVENUS 2031' }
];
const base = () => ({
  decl: decl({ '2TR': 3000, '4BA': 100000, '6DE': 40000, '8HW': 50000, '8HX': 15000, '8UU': 'X', avance: 20000 }),
  ifu: { cases: [{ case: '2TR', statut: 'juste' }] },
  avis: avis({ acomptes_ir: -50000, acomptes_csg_crds: -12000, acomptes_psol: -3000, avance: 20000 }),
  avisAvant: avant({ [AN]: 40000 }),
  banque: BANQUE, regles: REGLES, connues: CONNUES
});
const statut = (/** @type {any} */ r, /** @type {string} */ k) => r.cases.find((/** @type {any} */ x) => x.case === k);

test('41c : preuves égales = juste ; cases sans preuve codée = à prouver avec la raison ; jamais complet avec un à prouver', () => {
  const r = statutsCases41(AN, base());
  assert.deepEqual(r.cases.map((x) => [x.case, x.statut]), [['2TR', 'juste'], ['4BA', 'à prouver'], ['6DE', 'juste'], ['8HW', 'juste'], ['8HX', 'juste'], ['8UU', 'à prouver'], ['avance', 'juste']]);
  // prélèvements de l'exercice seulement : année coupée par le relevé recollée, autre année et solde exclus, date hors exercice exclue
  assert.deepEqual(statut(r, '8HW').preuves.banque, ['c|r|1', 'c|r|2', 'c|r|8']);
  // avance : crédit de janvier de l'année suivante seulement (celui de janvier de l'exercice appartient à l'an passé)
  assert.deepEqual(statut(r, 'avance').preuves.banque, ['c|r|5']);
  assert.match(statut(r, '4BA').raison, /2044/);
  const { jeu } = jeuCases41(AN, base(), new Date('2026-01-01T00:00:00Z'));
  assert.equal(jeu[1].complet, false);
  assert.deepEqual(jeu[1].compteurs, { cases: 7, justes: 5, ecarts: 0, a_prouver: 2 });
});

test('41c : banque ≠ 8HW + 8HX = écart ; acompte de l\'avis ≠ case = écart ; avance différente = écart', () => {
  const e = base(); e.banque = BANQUE.filter((x) => x.id !== 'c|r|2');
  const r = statutsCases41(AN, e);
  assert.equal(statut(r, '8HW').statut, 'écart'); assert.equal(statut(r, '8HX').statut, 'écart');
  const e2 = base(); e2.avis = avis({ acomptes_ir: -44000, acomptes_csg_crds: -13000, acomptes_psol: -3000, avance: 20000 });
  const r2 = statutsCases41(AN, e2);
  assert.equal(statut(r2, '8HW').statut, 'écart'); assert.equal(statut(r2, '8HX').statut, 'écart');
  const e3 = base(); e3.avis = avis({ acomptes_ir: -50000, acomptes_csg_crds: -12000, acomptes_psol: -3000, avance: 21000 });
  assert.equal(statut(statutsCases41(AN, e3), 'avance').statut, 'écart');
  const e4 = base(); e4.banque = BANQUE.filter((x) => x.id !== 'c|r|5');
  assert.equal(statut(statutsCases41(AN, e4), 'avance').statut, 'écart');
});

test('41c : source absente ou douteuse = à prouver (jamais juste contre rien)', () => {
  const sans = (/** @type {Partial<ReturnType<typeof base>>} */ x) => statutsCases41(AN, { ...base(), ...x });
  assert.equal(statut(sans({ banque: null }), '8HW').statut, 'à prouver');
  assert.equal(statut(sans({ banque: null }), 'avance').statut, 'à prouver');
  assert.equal(statut(sans({ avis: null }), '8HX').statut, 'à prouver');
  assert.equal(statut(sans({ avis: null }), 'avance').statut, 'à prouver');
  assert.equal(statut(sans({ ifu: null }), '2TR').statut, 'à prouver');
  assert.equal(statut(sans({ ifu: { cases: [] } }), '2TR').statut, 'à prouver');
  assert.equal(statut(sans({ banque: BANQUE.filter((x) => x.montant > 0) }), '8HW').statut, 'à prouver');
  // 6DE : avis de l'an passé absent, autre année imprimée, imprimée deux fois ou illisible
  assert.equal(statut(sans({ avisAvant: null }), '6DE').statut, 'à prouver');
  assert.equal(statut(sans({ avisAvant: avant({ [AN - 1]: 40000 }) }), '6DE').statut, 'à prouver');
  const deux = avant({ [AN]: 40000 }); deux.lecture.fois[`csg_deductible_suivante ${AN}`] = 2;
  assert.equal(statut(sans({ avisAvant: deux }), '6DE').statut, 'à prouver');
  const ill = avant({ [AN]: 40000 }); /** @type {any[]} */ (ill.lecture.illisibles).push({ cle: 'csg_deductible_suivante', raison: 'x' });
  assert.equal(statut(sans({ avisAvant: ill }), '6DE').statut, 'à prouver');
  assert.equal(statut(sans({ avisAvant: avant({ [AN]: 41000 }) }), '6DE').statut, 'écart');
  // acompte lu deux fois sur l'avis
  const a2 = avis({ acomptes_ir: -50000, acomptes_csg_crds: -12000, acomptes_psol: -3000, avance: 20000 }); a2.lecture.fois.acomptes_ir = 2;
  assert.equal(statut(sans({ avis: a2 }), '8HW').statut, 'à prouver');
  // case de la déclaration illisible ou imprimée deux fois ; 8HX illisible rend 8HW à prouver
  const d = base().decl; d.lecture.fois['6DE'] = 2;
  assert.equal(statut(sans({ decl: d }), '6DE').statut, 'à prouver');
  const d2 = decl({ '8HW': 45000, '8HX': 15000 }, [{ cle: '8HX', raison: 'x' }]);
  assert.equal(statut(sans({ decl: d2 }), '8HW').statut, 'à prouver');
  // déclaration absente : rien à juger, jeu jamais complet
  const { jeu } = jeuCases41(AN, { ...base(), decl: null }, new Date('2026-01-01T00:00:00Z'));
  assert.equal(jeu[1].complet, false); assert.equal(jeu[1].compteurs.a_prouver, 1);
});

test('41c : statut IFU repris du jeu « ifu » (écart compris) ; avance 0 sans crédit = juste', () => {
  const e = base(); e.ifu = { cases: [{ case: '2TR', statut: 'écart', raison: 'somme différente' }] };
  const r = statutsCases41(AN, e);
  assert.equal(statut(r, '2TR').statut, 'écart'); assert.match(statut(r, '2TR').raison, /^IFU : /);
  const e2 = base(); e2.decl.lecture.cases.avance = 0; e2.avis = avis({ acomptes_ir: -50000, acomptes_csg_crds: -12000, acomptes_psol: -3000, avance: 0 }); e2.banque = BANQUE.filter((x) => x.id !== 'c|r|5');
  assert.equal(statut(statutsCases41(AN, e2), 'avance').statut, 'juste');
  // relecture 41c (GRAVE) : sans crédit lu et case à 0, une avance imprimée sur l'avis reste un écart
  const e4 = base(); e4.decl.lecture.cases.avance = 0; e4.banque = BANQUE.filter((x) => x.id !== 'c|r|5');
  assert.equal(statut(statutsCases41(AN, e4), 'avance').statut, 'écart');
  // 8HX = CSG-CRDS + PSOL de l'avis (PSOL seul ≠ 8HX : écart si on l'oubliait) ; une colonne absente = à prouver
  const e6 = base(); e6.avis = avis({ acomptes_ir: -50000, acomptes_psol: -15000, avance: 20000 });
  assert.equal(statut(statutsCases41(AN, e6), '8HX').statut, 'à prouver');
  const e7 = base(); e7.avis = avis({ acomptes_ir: -50000, acomptes_csg_crds: 0, acomptes_psol: -15000, avance: 20000 });
  assert.equal(statut(statutsCases41(AN, e7), '8HX').statut, 'juste');
  // 8HX imprimée deux fois : 8HW non prouvée non plus
  const e5 = base(); e5.decl.lecture.fois['8HX'] = 2;
  assert.equal(statut(statutsCases41(AN, e5), '8HW').statut, 'à prouver');
  // case imprimée hors de l'action 41 : ignorée ici (action 40)
  const e3 = base(); e3.decl.lecture.cases['1GB'] = 100; e3.decl.lecture.fois['1GB'] = 1;
  assert.equal(statut(statutsCases41(AN, e3), '1GB'), undefined);
});

test('41c : avis de l\'an passé, ligne « pour l\'imposition des revenus perçus en » lue avec son année, seulement sous son titre', () => {
  const texte = [
    'Pour information :',
    'Montant de CSG déductible sur revenus du patrimoine 49 pris en compte',
    `pour l'imposition des revenus perçus en ${AN}.......                                                 400`,
    '',
    `pour l'imposition des revenus perçus en ${AN + 1}.......                                             999`
  ].join('\n');
  const f = faitsAvis({ texte, octetsSha: 'b'.repeat(64), nom: 'x', id: 'i' });
  const r = lectureAvis(f.faits);
  assert.deepEqual(r.csg_deductible_suivante, { [AN]: 40000 });
  assert.equal(r.fois[`csg_deductible_suivante ${AN}`], 1);
});

test('41c : serveur (jeux rangés + banque) puis 2e passage = 0 écriture ; robot : compte rendu sans montant, code 0', async () => {
  const faits = creerFaits(stockageMemoire());
  const b = base();
  /** @param {string} robot @param {number} an @param {any} contenu @param {string} iso */
  const ranger = async (robot, an, contenu, iso) => { const j = cleJeu(robot, an, contenu); await faits.ajouter([[j, contenu], [cleFin(robot, an, new Date(iso)), { jeu: j }]]); };
  await ranger('declaration', AN, b.decl, '2026-05-01T00:00:00Z');
  await ranger('ifu', AN, b.ifu, '2026-05-01T00:00:01Z');
  await ranger('avis', AN, b.avis, '2026-05-01T00:00:02Z');
  await ranger('avis', AN - 1, b.avisAvant, '2026-05-01T00:00:03Z');
  const perso = { papiersFiscaux: { cases41: REGLES, declaration: { actions: { 41: CONNUES } } } };
  const d = { faits, perso, banque: async () => BANQUE };
  const r1 = await jugerCases41(AN, { ...d, maintenant: new Date('2026-05-02T00:00:00Z') });
  assert.equal(r1.ok, true); assert.equal(r1.justes, 5); assert.equal(r1.aProuver, 2); assert.equal(r1.deja, false); assert.equal(r1.ecrites, 2);
  const r2 = await jugerCases41(AN, { ...d, maintenant: new Date('2026-05-03T00:00:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0);
  assert.equal((await jugerCases41(AN, { ...d, perso: { papiersFiscaux: {} } })).ok, false);
  // banque : exercice et année suivante demandés en une fois
  /** @type {string[]} */ const q = [];
  await lignesBanqueAn(AN, async (/** @type {string} */ x) => { q.push(x); return []; });
  assert.match(q[0], new RegExp(`date_op=gte\\.${AN}-01-01&date_op=lte\\.${AN + 1}-12-31`));
  // l'op avisfaits&sorte=cases41 mène au même calcul (aucune liste OneDrive)
  const r3 = await rangerAvis('jeton', AN, {}, { sorte: 'cases41', faits, banque: d.banque, maintenant: new Date('2026-05-04T00:00:00Z') });
  assert.equal(r3.ok, true);
  const r4 = await rangerAvis('jeton', AN, {}, { sorte: 'cases41', faits, banque: d.banque, maintenant: new Date('2026-05-05T00:00:00Z') });
  assert.equal(r4.deja, true); assert.equal(r4.ecrites, 0);
  /** @type {string[]} */ const log = [];
  assert.equal(await robot(AN, async (q) => { assert.match(q, /sorte=cases41/); return r1; }, (m) => log.push(m)), 0);
  assert.match(log[0], /7 case\(s\), 5 justes, 0 écarts, 2 à prouver/);
  assert.equal(await robot(AN, async () => ({ ok: false, erreur: 'refus' }), (m) => log.push(m)), 1);
});

test('41c3 : 8UU cochée = juste si chaque compte suivi détenu à l\'étranger est imprimé au 3916 ; oubli = écart', () => {
  const decl = (/** @type {Record<string, any>} */ cases) => ({ lecture: { cases, fois: Object.fromEntries(Object.keys(cases).map((k) => [k, 1])), illisibles: [], admin: {}, comptes: [] } });
  const avec = (/** @type {any[]} */ comptes, /** @type {any} */ etranger) => { const d = decl({ '8UU': 'X' }); d.lecture.comptes = comptes; return statut(statutsCases41(AN, { ...base(), decl: d, etranger }), '8UU'); };
  const neo = { etablies: [String(AN)], comptes: [{ id: 'neo-courant', motif: '\\bneobanque\\b', annees: [String(AN)], pays: { [String(AN)]: 'XX' } }] };
  const neo2 = { ...neo, comptes: [...neo.comptes, { id: 'pf', motif: 'plateforme', annees: [String(AN)], pays: { [String(AN)]: 'YY' } }] };
  assert.equal(avec([{ nature: 'Compte courant', organisme: 'NEOBANQUE SE' }, { nature: 'Compte d\'actifs numériques', organisme: 'plateforme' }], neo2).statut, 'juste');
  assert.equal(avec([{ nature: 'Compte courant', organisme: 'NEOBANQUE SE' }, { nature: 'Compte d\'actifs numériques', organisme: 'plateforme' }], neo).statut, 'à prouver', 'compte imprimé hors liste : liste incomplète');
  const oubli = avec([{ nature: 'Compte d\'actifs numériques', organisme: 'plateforme' }], neo);
  assert.equal(oubli.statut, 'écart'); assert.match(oubli.raison, /neo-courant/);
  assert.equal(avec([], neo).statut, 'écart', 'cochée sans compte imprimé');
  assert.equal(avec([{ nature: 'x', organisme: 'plateforme' }], { ...neo2, comptes: [{ ...neo.comptes[0], pays: {}, annees: [String(AN - 1)] }, neo2.comptes[1]] }).statut, 'juste', 'compte non détenu pendant l\'exercice');
  assert.equal(avec([{ nature: 'x', organisme: 'plateforme' }], undefined).statut, 'à prouver', 'liste absente');
  assert.equal(avec([{ nature: 'x', organisme: 'neobanque' }], { ...neo, etablies: [String(AN - 1)] }).statut, 'à prouver', 'liste non établie complète pour l\'exercice');
  assert.equal(avec([{ nature: 'x', organisme: 'plateforme' }], { ...neo, etablies: [] }).statut, 'écart', 'oubli prouvé même liste incomplète');
  // coche illisible ; 8UU non imprimée alors qu'un compte est détenu = écart (oubli)
  const d2 = decl({ '8UU': 'Y' }); assert.equal(statut(statutsCases41(AN, { ...base(), decl: d2, etranger: neo }), '8UU').statut, 'à prouver');
  const sans = statut(statutsCases41(AN, { ...base(), decl: decl({ '4BA': 100 }), etranger: neo }), '8UU');
  assert.equal(sans.statut, 'écart'); assert.match(sans.raison, /non cochée/);
  assert.equal(statut(statutsCases41(AN, { ...base(), decl: decl({ '4BA': 100 }), etranger: { ...neo, comptes: [] } }), '8UU'), undefined);
  assert.equal(statut(statutsCases41(AN, { ...base(), decl: decl({ '4BA': 100 }), etranger: { ...neo, etablies: [] } }), '8UU').statut, 'écart', '8UU oubliée, compte détenu prouvé');
});

test('8UU : un compte tenu en France (IBAN FR lu pour l\'exercice) n\'est pas « à l\'étranger » ; pays non lu = à prouver, jamais écart', () => {
  const decl = (/** @type {Record<string, any>} */ cases, /** @type {any[]} */ comptes) => ({ lecture: { cases, fois: Object.fromEntries(Object.keys(cases).map((k) => [k, 1])), illisibles: [], admin: {}, comptes } });
  const pf = { id: 'pf', motif: 'plateforme', annees: [String(AN)], pays: { [String(AN)]: 'YY' } };
  const neoFr = { id: 'neo-courant', motif: '\\bneobanque\\b', annees: [String(AN)], pays: { [String(AN)]: 'FR' } };
  const juge = (/** @type {any} */ cases, /** @type {any[]} */ comptes, /** @type {any} */ etranger) => statut(statutsCases41(AN, { ...base(), decl: decl(cases, comptes), etranger }), '8UU');
  // compte détenu mais tenu en France, absent du 3916 : plus d'écart ; liste établie = juste
  assert.equal(juge({ '8UU': 'X' }, [{ nature: 'x', organisme: 'plateforme' }], { etablies: [String(AN)], comptes: [neoFr, pf] }).statut, 'juste');
  // seul compte détenu, tenu en France : 8UU non cochée n'est pas un oubli
  assert.equal(juge({ '4BA': 100 }, [], { etablies: [String(AN)], comptes: [neoFr] }), undefined);
  // même compte tenu à l'étranger l'année d'avant : sans effet sur l'exercice
  assert.equal(juge({ '4BA': 100 }, [], { etablies: [String(AN)], comptes: [{ ...neoFr, pays: { [String(AN - 1)]: 'XX', [String(AN)]: 'FR' } }] }), undefined);
  // pays de l'IBAN non lu pour l'exercice : à prouver, pas écart (cochée ou non)
  const inconnu = { ...neoFr, pays: {} };
  const a = juge({ '8UU': 'X' }, [{ nature: 'x', organisme: 'plateforme' }], { etablies: [String(AN)], comptes: [inconnu, pf] });
  assert.equal(a.statut, 'à prouver'); assert.match(a.raison, /pays/);
  const b = juge({ '4BA': 100 }, [], { etablies: [String(AN)], comptes: [inconnu] });
  assert.equal(b.statut, 'à prouver'); assert.match(b.raison, /pays/);
  // compte tenu en France mais imprimé au 3916 : pas une erreur de l'appli, liste reste juste
  assert.equal(juge({ '8UU': 'X' }, [{ nature: 'x', organisme: 'plateforme' }, { nature: 'x', organisme: 'neobanque' }], { etablies: [String(AN)], comptes: [neoFr, pf] }).statut, 'juste');
});
