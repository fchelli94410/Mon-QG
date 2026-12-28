// Lot e48-carte (fiche docs/lancements/LOT-e48-carte.json), puis e48-carte-2 (erreurs et « calcul à refaire ») et e48-carte-3 (liste d'abord, écritures au clic) : carte « Liasse · cases prouvées » de l'Accueil Compta d'une société.
// Données inventées : aucun montant, nom ni compte réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { etatCasesProuvees, casesSansCompte, raisonsSimples, sorteErreur, ERREURS_CASES, sansEmpreinte } from '../api/_compta_cases_prouvees.js';
import { LIASSE_CASES, idCase } from '../compta/faits/liasse-cases.js';

const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-accueil.js');
const ui = /** @type {any} */ (globalThis).ComptaUI, V = /** @type {any} */ (globalThis).ComptaVues;

const AN = 2029;
const IDS = LIASSE_CASES.cases.map((c) => idCase(c.formulaire, c.case));
const sans = casesSansCompte();
const libres = IDS.filter((id) => !sans.has(id));
const [CJ, CC, CZ, CA, CP, CE] = libres; // juste, calcul, zéro, à prouver, partagée, écart
const DOC = 'doc:' + 'a'.repeat(64) + ':releve-x-v1', DOC2 = 'doc:' + 'b'.repeat(64) + ':facture-y-v1', ABS = 'doc:' + 'c'.repeat(64) + ':z-v1';
const L = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, /** @type {any} */ x = {}) => ({ compte, debit, credit, statut: 'prouve', ...x });
const banque = (/** @type {string} */ compte, /** @type {any} */ contre, date = `${AN}-03-14`) => ({ origine: 'banque', source: 'l1', date, lib: 'FRAIS X', lignes: [L('512000', 0, 1000), { ...L(compte, 1000, 0), ...contre }] });
const ECR = [
  banque('627000', { statut: 'reliee', preuve: `fait:x ${DOC}` }),
  { origine: 'od', source: 'courus-x', date: `${AN}-12-31`, lib: 'COURUS', lignes: [L('168800', 0, 50, { preuve: DOC2 }), L('661100', 50, 0)] },
  banque('606000', { statut: 'reliee', preuve: ABS }, `${AN}-05-02`),
  banque('580000', { statut: 'reliee', preuve: DOC }, `${AN}-06-01`),
  { origine: 'od', source: 'od-y', date: `${AN}-07-01`, lib: 'OD DEUX COMPTES', lignes: [L('627000', 300, 0), L('606000', 0, 300)] }
];
const casesJeu = () => ({ [CJ]: { statut: 'juste', comptes: ['627000'] }, [CC]: { statut: 'juste', comptes: ['661100'] }, [CZ]: { statut: 'juste', comptes: [] },
  [CA]: { statut: 'juste', comptes: ['606000'] }, [CP]: { statut: 'juste', comptes: ['627000', '606000'] }, [CE]: { statut: 'ecart', raison: 'écart avec la plaquette X', comptes: ['627000'] } });
/** @param {{ an?: number, aJour?: boolean, raisons?: string[], journal?: any, sources?: any, lireErr?: boolean, jeuLiasse?: string, cases?: any }} o */
function deps(o = {}) {
  const an = o.an ?? AN;
  const journal = o.journal ?? { ecritures: ECR, preuves_lignes: true };
  const liasse = { cle: o.jeuLiasse ?? 'jeu:liasse-appli-soc:L', valeur: { cases: { ...casesJeu(), ...o.cases }, sources: o.sources ?? { journal: 'jeu:journal-soc:J' } } };
  /** @type {string[]} */ const lus = [];
  return { lus, d: {
    estSociete: (/** @type {string} */ s) => s === 'soc',
    faits: { jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => { lus.push(`${r}:${a}`); if (a !== an) return null; return r.startsWith('liasse-appli') ? liasse : r.startsWith('journal') ? { cle: 'jeu:journal-soc:J', valeur: journal } : null; } },
    liasseEntite: async () => ({ lignes: IDS.map((id) => ({ case: id, appli: id === CZ ? 0 : id === CA ? 12 : null })), enPlus: { jeu: 'jeu:liasse-appli-soc:L', a_jour: o.aJour ?? true, ...(o.aJour === false ? { raisons_perime: o.raisons ?? ['journal de l\'exercice rangé à nouveau depuis le calcul'] } : {}) } }),
    lireCles: async (/** @type {string[]} */ c) => { if (o.lireErr) throw new Error('base 503'); return new Map(c.filter((k) => k !== ABS).map((k) => [k, { nom: k === DOC ? 'Releve mars.pdf' : '' }])); },
    journalDe: () => ({ virement_interne: '580000' })
  } };
}

test('lot reprise-n1-2 : case reprise des comptes N-1 : comptée à part, « sans banque par nature », jamais « juste » ni « zéro », même au seul relevé de banque', async () => {
  const R = 'repris-n-1', J = { preuves_lignes: true, ecritures: [banque('627000', { statut: 'reliee', preuve: `fait:x ${DOC}` }), ECR[1]] };
  const juste = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: J }).d));
  assert.equal(juste.reprises, 0); assert.equal(juste.cases.find((/** @type {any} */ x) => x.case === CJ).etat, 'juste', 'même journal, case non reprise');
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: J, cases: Object.fromEntries([[CJ, ['627000']], [CC, ['661100']], [CZ, []]].map(([id, comptes]) => [id, { statut: R, raison: 'compte repris', comptes }])) }).d));
  assert.equal(r.reprises, 3); assert.equal(r.compte.juste, juste.compte.juste - 1);
  for (const id of [CJ, CC]) { const c = r.cases.find((/** @type {any} */ x) => x.case === id); assert.equal(c.etat, 'calcul', c.raison); assert.match(c.raison, /repris des comptes approuvés de l'an dernier/); }
  assert.notEqual(r.cases.find((/** @type {any} */ x) => x.case === CZ).etat, 'zero');
});

test('E48K-1 : compteurs = classerCases sur les jeux lus ; somme = cases de la liste ; détail lu', async () => {
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps().d));
  assert.equal(r.an_liasse, AN);
  assert.equal(r.total, IDS.length);
  assert.equal(r.compte.juste + r.compte.calcul + r.compte.zero + r.compte.a_prouver, IDS.length);
  const c = (/** @type {string} */ id) => r.cases.find((/** @type {any} */ x) => x.case === id);
  assert.equal(c(CC).etat, 'calcul');
  assert.equal(c(CZ).etat, 'zero');
  assert.equal(c(CA).etat, 'a-prouver'); assert.match(c(CA).raison, /absent de la base/);
  assert.equal(c(CJ).etat, 'a-prouver', 'une écriture sur deux comptes sans banque : à prouver');
  assert.equal(c(CE).etat, 'a-prouver'); assert.match(c(CE).raison, /statut « ecart » au calcul de la liasse : écart avec la plaquette X/);
  assert.equal(r.compte.juste, 0);
  // lot e48-carte-3 : liste sans écriture ; nombre d'écritures et valeur de l'appli par case
  assert.equal(r.ecritures, undefined); assert.ok(r.cases.every((/** @type {any} */ x) => !('ecritures' in x) && Number.isInteger(x.n_ecritures)));
  assert.equal(c(CA).appli, 12); assert.equal(c(CZ).n_ecritures, 0);
  // écritures d'une case au clic : montant par ligne, sans compensation (l'OD sur deux comptes de la case partagée garde débit et crédit)
  const cp = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, caseDemandee: CP, jeuDemande: r.jeu }));
  assert.equal(cp.case, CP); assert.equal(cp.etat, c(CP).etat); assert.equal(cp.raison, c(CP).raison); assert.equal(cp.ecritures.length, c(CP).n_ecritures);
  const od = cp.ecritures.find((/** @type {any} */ x) => x.lib === 'OD DEUX COMPTES');
  assert.deepEqual(od.lignes, [{ compte: '627000', debit: 300, credit: 0 }, { compte: '606000', debit: 0, credit: 300 }]);
  // pièce = nom lu de la fiche ; nom vide = null (jamais composé) ; ligne de banque lue
  const cj = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, caseDemandee: CJ, jeuDemande: r.jeu }));
  assert.deepEqual(cj.ecritures[0].pieces, [{ doc: DOC, nom: 'Releve mars.pdf', fiche: true }]);
  assert.equal(cj.ecritures[0].banque.date, `${AN}-03-14`);
  const cc = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, caseDemandee: CC, jeuDemande: r.jeu }));
  assert.equal(cc.ecritures[0].banque, null, 'calcul : aucune ligne de banque');
  assert.deepEqual(cc.ecritures[0].pieces, [{ doc: DOC2, nom: null, fiche: true }]);
});

test('E48K-11 : lot e48-carte-3 : case à prouver au calcul avec ses écritures ; raisons sans empreinte ; vue d\'une case = même calcul ; jeu lu une fois', async () => {
  const x = deps(); let lus = 0; const j0 = /** @type {any} */ (x.d.faits).jeuActif;
  /** @type {any} */ (x.d.faits).jeuActif = async (/** @type {string} */ rb, /** @type {number} */ a) => { lus++; return j0(rb, a); };
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, x.d));
  // case au statut « ecart » : reste à prouver, raison du calcul, et ses écritures se montrent
  const ce = r.cases.find((/** @type {any} */ y) => y.case === CE);
  assert.equal(ce.etat, 'a-prouver'); assert.ok(ce.n_ecritures > 0);
  const ve = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, caseDemandee: CE, jeuDemande: r.jeu }));
  assert.equal(ve.etat, 'a-prouver'); assert.equal(ve.ecritures.length, ce.n_ecritures);
  // compteurs inchangés par rapport au calcul (classerCases) : aucune case à prouver au calcul ne devient juste, calcul ni zéro
  assert.equal(r.compte.juste + r.compte.calcul + r.compte.zero + r.compte.a_prouver, IDS.length);
  // aucune empreinte ni clé dans les raisons rendues (document absent ABS cité dans la raison de CA)
  const tout = JSON.stringify(r.cases.map((/** @type {any} */ y) => y.raison)) + JSON.stringify(ve.ecritures.map((/** @type {any} */ y) => y.raison));
  assert.doesNotMatch(tout, /[0-9a-f]{16,}|doc:|fait:|jeu:|fin:/i);
  assert.match(r.cases.find((/** @type {any} */ y) => y.case === CA).raison, /document du lecteur z-v1/);
  assert.equal(sansEmpreinte(`document absent : ${DOC} fait:x:${'d'.repeat(64)}:p1r1:v1 fait:y`, new Map([[DOC, 'Releve.pdf']])), 'document absent : « Releve.pdf » fait lu');
  assert.equal(sansEmpreinte('jeu:liasse-appli-soc:L ; sha256:abcdef'), 'fait lu ; empreinte');
  // journal et liasse lus une seule fois par requête (jeuActif mémorisé) : 2 robots, pas 3 ou plus
  assert.equal(lus, 2, `jeuActif appelé ${lus} fois`);
  // jeu changé depuis la liste = 409 ; case inconnue = 400 ; périmé = à refaire
  assert.equal(/** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, caseDemandee: CE, jeuDemande: 'jeu:liasse-appli-soc:AUTRE' })).statut_http, 409);
  assert.equal(/** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, caseDemandee: 'X:999', jeuDemande: r.jeu })).statut_http, 400);
  assert.equal(/** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps({ aJour: false }).d, caseDemandee: CE, jeuDemande: r.jeu })).a_refaire, true);
  // carte : valeur sur la ligne (euros tels que lus, jamais /100 ; non-montant tel quel ; null = non calculé)
  const ui2 = ui, cases = [{ case: 'A', formulaire: 'F', code: '1', libelle: 'L1', etat: 'a-prouver', raison: 'r', appli: 1234, type_valeur: 'montant', n_ecritures: 2 },
    { case: 'B', formulaire: 'F', code: '2', libelle: 'L2', etat: 'a-prouver', raison: 'r', appli: null, type_valeur: 'montant', n_ecritures: 0 },
    { case: 'C', formulaire: 'F', code: '3', libelle: 'L3', etat: 'a-prouver', raison: 'r', appli: 3, type_valeur: 'nombre', n_ecritures: 0 },
    { case: 'D', formulaire: 'F', code: '4', libelle: 'L4', etat: 'zero', raison: 'z', appli: 0, type_valeur: 'montant', n_ecritures: 0 }];
  const base = { entite: 'soc', an: AN, an_liasse: AN, jeu: 'J', a_jour: true, total: 4, compte: { juste: 0, calcul: 0, zero: 1, a_prouver: 3 }, cases };
  const ouv = new Set([`soc|${AN}|A`, `soc|${AN}|a-prouver`]);
  const h = V.carteCases(base, ui2, ouv);
  assert.ok(h.includes(ui2.esc(ui2.eur(1234))), 'montant en euros tel que lu'); assert.ok(!h.includes(ui2.esc(ui2.eur(12.34))));
  assert.match(h, /montant non calculé/); assert.match(h, /3 · r/);
  assert.match(h, /data-cp-case="A" open/); assert.match(h, /Lecture des écritures…/);
  assert.doesNotMatch(h, /data-cp-case="B"/, 'case sans écriture : ne se déplie pas'); assert.doesNotMatch(h, /L4/, 'case à 0 : aucune ligne ajoutée');
  assert.match(V.carteCases({ ...base, _detail: { A: { erreur: 'Calcul à refaire : recharge la page.' } } }, ui2, ouv), /cp-err">Calcul à refaire : recharge la page\./);
  const hd = V.carteCases({ ...base, _detail: { A: { ecritures: [{ date: `${AN}-03-14`, lib: 'FRAIS X', etat: 'a-prouver', raison: 'sans pièce', lignes: [{ compte: '627000', debit: 1000, credit: 0 }], banque: null, pieces: [] }] } } }, ui2, ouv);
  assert.match(hd, /14\/03<\/b> · FRAIS X/); assert.match(hd, /À prouver : sans pièce/);
  // écran : lecture au premier dépliage seulement, erreur gardée au redessin, relue après fermeture
  const js = readFileSync(new URL('../public/compta.js', import.meta.url), 'utf8');
  assert.match(js, /if \(!t\.open\) \{ if \(dt\[cc\] && dt\[cc\]\.erreur\) delete dt\[cc\]; return; \}/);
  assert.match(js, /if \(!dt\[cc\]\) lireCase\(/);
  assert.match(js, /&case=\$\{encodeURIComponent\(cc\)\}&jeu=\$\{encodeURIComponent\(c\.jeu\)\}/);
});

test('E48K-2 : case juste seulement avec banque + pièce présente ; virement interne à prouver', async () => {
  const J = [ECR[0], ECR[1], ECR[2], ECR[3]];
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: { ecritures: J, preuves_lignes: true } }).d));
  const c = (/** @type {string} */ id) => r.cases.find((/** @type {any} */ x) => x.case === id);
  assert.equal(c(CJ).etat, 'juste');
  assert.equal(r.compte.juste, 1);
  const vi = deps({ journal: { ecritures: [ECR[3]], preuves_lignes: true } });
  /** @type {any} */ (vi.d.faits).jeuActif = async (/** @type {string} */ rb, /** @type {number} */ a) => (rb.startsWith('liasse-appli') ? { cle: 'jeu:liasse-appli-soc:L', valeur: { cases: { [CJ]: { statut: 'juste', comptes: ['580000'] } }, sources: { journal: 'jeu:journal-soc:J' } } } : rb.startsWith('journal') && a === AN ? { cle: 'jeu:journal-soc:J', valeur: { ecritures: [ECR[3]], preuves_lignes: true } } : null);
  const v = /** @type {any} */ (await etatCasesProuvees('soc', AN, vi.d));
  assert.match(v.cases.find((/** @type {any} */ x) => x.case === CJ).raison, /virement interne/);
});

test('E48K-3 : calcul périmé = « calcul à refaire » (lot e48-carte-2) : raisons en mots simples, aucun compteur ni case ; ancien journal sans preuves = à prouver', async () => {
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ aJour: false, journal: { ecritures: [ECR[0], ECR[1]], preuves_lignes: true } }).d));
  assert.equal(r.a_jour, false); assert.equal(r.a_refaire, true); assert.equal(r.statut_http, undefined, '200 : pas une erreur');
  assert.equal(r.compte, undefined); assert.equal(r.total, undefined); assert.equal(r.cases, undefined); assert.equal(r.ecritures, undefined);
  assert.deepEqual(r.raisons_perime, ['le journal de banque a été rangé à nouveau depuis le calcul']);
  assert.match(r.note, /prochain passage réussi du robot/);
  // autre version du code : jamais le code de version ; périmé avec journal différent ou absent = toujours « à refaire » (ni 409 ni 500)
  const v2 = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ aJour: false, raisons: ['calcul d\'une autre version (liasse-entite-20)'], sources: { journal: 'jeu:journal-soc:AUTRE' } }).d));
  assert.equal(v2.a_refaire, true); assert.deepEqual(v2.raisons_perime, ['le code de l\'appli a changé depuis le calcul']);
  assert.doesNotMatch(JSON.stringify(v2.raisons_perime), /liasse-entite/);
  const v3 = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ aJour: false, journal: { preuves_lignes: true } }).d));
  assert.equal(v3.a_refaire, true); assert.equal(v3.erreur, undefined);
  const v = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: { ecritures: [ECR[0]] } }).d));
  assert.equal(v.compte.juste, 0);
  assert.match(v.cases.find((/** @type {any} */ x) => x.case === CJ).raison, /robot « Journal de banque »/);
});

test('E48K-4 : année sans liasse = année d\'avant dite ; aucune = absente ; pas une société = pas de carte', async () => {
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN + 1, deps().d));
  assert.equal(r.an, AN + 1); assert.equal(r.an_liasse, AN);
  const a = /** @type {any} */ (await etatCasesProuvees('soc', AN + 3, deps().d));
  assert.equal(a.absente, true); assert.equal(a.compte, undefined);
  assert.equal(/** @type {any} */ (await etatCasesProuvees('lmnp', AN, deps().d)).sans_carte, true);
  assert.equal(/** @type {any} */ (await etatCasesProuvees('perso', AN, deps().d)).sans_carte, true);
});

test('E48K-5 : pannes : phrase française + statut HTTP, détail à part, jamais de repli ni de vert (lot e48-carte-2)', async () => {
  const e1 = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ lireErr: true }).d));
  assert.equal(e1.statut_http, 503); assert.equal(e1.erreur, ERREURS_CASES.lente[1]); assert.match(e1.detail, /base 503/); assert.equal(e1.compte, undefined);
  const x = deps(); /** @type {any} */ (x.d.faits).jeuActif = async () => { throw new Error('base muette'); };
  const e2 = /** @type {any} */ (await etatCasesProuvees('soc', AN + 1, x.d));
  assert.equal(e2.statut_http, 500); assert.match(e2.detail, /base muette/); assert.equal(e2.an_liasse, undefined, 'lecture en échec : pas de repli sur l\'année d\'avant');
  const j = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ sources: { journal: 'jeu:journal-soc:AUTRE' } }).d));
  assert.equal(j.statut_http, 409); assert.match(j.erreur, /Recharge la page/); assert.match(j.detail, /journal changé/);
  const l = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ jeuLiasse: 'jeu:liasse-appli-soc:AUTRE' }).d));
  assert.equal(l.statut_http, 409); assert.match(l.detail, /changé pendant la lecture/);
  const b = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, faits: null }));
  assert.equal(b.statut_http, 503); assert.match(b.erreur, /pas branchée/);
  // aucune phrase montrée en anglais ni avec un mot technique
  for (const [, p] of Object.values(ERREURS_CASES)) assert.doesNotMatch(p, /timeout|error|fetch|statement|base \d|\bjeu\b/i);
});

test('E48K-10 : base lente ou muette : coupure à la limite = 503 ; erreurs de la base triées ; raisons de péremption traduites (lot e48-carte-2)', async () => {
  const x = deps(); /** @type {any} */ (x.d.faits).jeuActif = () => new Promise(() => {}); // base muette
  const t0 = Date.now(), r = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...x.d, delaiMs: 30 }));
  assert.ok(Date.now() - t0 < 2000); assert.equal(r.statut_http, 503); assert.equal(r.code_erreur, 'lente'); assert.equal(r.compte, undefined);
  for (const m of ['base 500 {"message":"canceling statement due to statement timeout"}', 'base 503 Service Unavailable', 'base 429 too many', 'fetch failed', 'The operation was aborted due to timeout', 'connect ETIMEDOUT'])
    assert.equal(sorteErreur(new Error(m)), 'lente', m);
  assert.equal(sorteErreur(new Error('base pas branchée (SUPABASE_URL)')), 'absente');
  assert.equal(sorteErreur(new Error('base 400 bad request')), 'autre');
  assert.equal(sorteErreur(new Error('Cannot read properties of undefined')), 'autre');
  assert.deepEqual(raisonsSimples(['journal x', 'plaquette x', 'comptes des SCI x', 'pièces juridiques x', 'calcul d\'une autre version (v9)', 'raison inconnue', 'autre inconnue']),
    ['le journal de banque a été rangé à nouveau depuis le calcul', 'la plaquette du cabinet a été rangée à nouveau depuis le calcul', 'les comptes des SCI ont été rangés à nouveau depuis le calcul',
      'des pièces juridiques ont été rangées à nouveau depuis le calcul', 'le code de l\'appli a changé depuis le calcul', 'le calcul n\'est plus à jour']);
  assert.deepEqual(raisonsSimples([]), ['le calcul n\'est plus à jour']);
  // la route envoie le statut de la réponse et l'enlève du corps ; l'écran remplace une réponse non JSON par une phrase française
  const etat = readFileSync(new URL('../api/_compta_etat.js', import.meta.url), 'utf8');
  assert.match(etat, /statut_http: code, \.\.\.o[\s\S]{0,600}send\(res, code \|\| 200, o\)/);
  const js = readFileSync(new URL('../public/compta.js', import.meta.url), 'utf8');
  assert.match(js, /pas pu être lues \(erreur \$\{r\.status\}\)\. Recharge la page/);
  assert.doesNotMatch(js.slice(js.indexOf('async function lireCases'), js.indexOf('async function lireCases') + 900), /j\.message|`Erreur \$\{r\.status\}`/);
});

test('E48K-6 : à 0 = montant de l\'appli égal à 0 seulement (null n\'est pas 0) ; part sans compte jamais juste', async () => {
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps().d));
  const c = (/** @type {string} */ id) => r.cases.find((/** @type {any} */ x) => x.case === id);
  assert.equal(c(CZ).etat, 'zero');
  const autre = IDS.find((id) => ![CJ, CC, CZ, CA, CP, CE].includes(id));
  assert.equal(c(autre).etat, 'a-prouver'); assert.match(c(autre).raison, /absente du jeu/);
  // une case de corrections fiscales (ou un total qui en dépend), même « juste » au calcul avec écritures prouvées, reste à prouver
  const S = [...sans].find((id) => IDS.includes(id));
  assert.ok(S, 'au moins une case sans compte dans la liste');
  const d = deps({ journal: { ecritures: [ECR[0]], preuves_lignes: true } });
  /** @type {any} */ (d.d.faits).jeuActif = async (/** @type {string} */ rb, /** @type {number} */ a) => (a !== AN ? null : rb.startsWith('liasse-appli') ? { cle: 'jeu:liasse-appli-soc:L', valeur: { cases: { [S]: { statut: 'juste', comptes: ['627000'] } }, sources: { journal: 'jeu:journal-soc:J' } } } : { cle: 'jeu:journal-soc:J', valeur: { ecritures: [ECR[0]], preuves_lignes: true } });
  const v = /** @type {any} */ (await etatCasesProuvees('soc', AN, d.d));
  assert.match(v.cases.find((/** @type {any} */ x) => x.case === S).raison, /aucun compte/);
  assert.equal(v.compte.juste, 0);
});

test('E48K-7 : carte : titre de l\'année lue, X sur Y, barre, légende, case ouverte sur ses écritures, à prouver repliées', async () => {
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN + 1, deps({ an: AN, journal: { ecritures: [ECR[0], ECR[1], ECR[2]], preuves_lignes: true } }).d));
  const cj = r.cases.find((/** @type {any} */ x) => x.case === CJ);
  const K = `soc|${AN}|${CJ}`;
  const h = V.carteCases(r, ui, new Set([K]));
  assert.match(h, new RegExp(`Liasse ${AN} · cases prouvées`));
  assert.match(h, new RegExp(`<b>${r.compte.juste}</b> justes sur ${IDS.length}`));
  assert.match(h, /une pièce ET une ligne de banque/);
  assert.match(h, /class="cp-bar"/);
  assert.match(h, new RegExp(`${r.compte.a_prouver} à prouver`));
  assert.equal(cj.etat, 'juste');
  assert.ok(h.includes(`data-cp="${ui.esc(K)}" data-cp-case="${ui.esc(CJ)}" open`), 'case ouverte gardée sous sa société et son année');
  assert.doesNotMatch(V.carteCases({ ...r, entite: 'autre' }, ui, new Set([K])), / open>/, 'jamais ouverte chez une autre société');
  assert.match(h, /Lecture des écritures…/, 'écritures lues au clic');
  const dj = /** @type {any} */ (await etatCasesProuvees('soc', AN + 1, { ...deps({ an: AN, journal: { ecritures: [ECR[0], ECR[1], ECR[2]], preuves_lignes: true } }).d, caseDemandee: CJ, jeuDemande: r.jeu }));
  const hc = V.carteCases({ ...r, _detail: { [CJ]: { ecritures: dj.ecritures } } }, ui, new Set([K]));
  assert.match(hc, /Banque : ligne du 14\/03/);
  assert.match(hc, new RegExp(`Pièce : <a class="cp-p" href="/api/compta-etat\\?s=soc&amp;an=${AN}&amp;vue=piece-doc&amp;doc=${encodeURIComponent(DOC)}" target="_blank" rel="noopener">Releve mars\\.pdf</a>`), 'lot e48-carte-4 : pièce lue = lien vers le fichier, année de la liasse lue');
  assert.match(h, /sans banque par nature<\/span>/, 'lot e48-carte-5 : légende du groupe à part');
  const dc = /** @type {any} */ (await etatCasesProuvees('soc', AN + 1, { ...deps({ an: AN, journal: { ecritures: [ECR[0], ECR[1], ECR[2]], preuves_lignes: true } }).d, caseDemandee: CC, jeuDemande: r.jeu }));
  const KC = `soc|${AN}|${CC}`, hcc = V.carteCases({ ...r, _detail: { [CC]: { ecritures: dc.ecritures } } }, ui, new Set([KC]));
  assert.match(hcc, /Sans banque par nature/);
  assert.match(hcc, />ouvrir le document<\/a>/, 'fiche sans nom lu : lien « ouvrir le document »');
  assert.match(h, new RegExp(`class="pap-plus cp-plus"[^>]*><summary>Voir les ${r.compte.a_prouver} cases à prouver`));
  // pannes et absences : dites, jamais de compteur
  assert.match(V.carteCases({ erreur: 'La base répond trop lentement.', detail: 'base 503 timeout', an: AN }, ui), /cp-err">La base répond trop lentement\.</);
  assert.doesNotMatch(V.carteCases({ erreur: 'La base répond trop lentement.', detail: 'base 503 timeout', an: AN }, ui), /timeout|illisibles/);
  assert.doesNotMatch(V.carteCases({ erreur: 'x', an: AN }, ui), /justes sur/);
  assert.match(V.carteCases({ absente: true, an: AN, note: 'pas de liasse rangée' }, ui), /pas de liasse rangée/);
  assert.equal(V.carteCases({ sans_carte: true }, ui), '');
  const ar = V.carteCases({ entite: 'soc', an: AN, an_liasse: AN, a_jour: false, a_refaire: true, raisons_perime: ['le code de l\'appli a changé depuis le calcul'] }, ui);
  assert.match(ar, /Calcul à refaire/); assert.match(ar, /Raison : le code de l(&#39;|'|&#x27;)appli a changé/); assert.match(ar, new RegExp(`Liasse ${AN}`));
  assert.doesNotMatch(ar, /justes sur|cp-bar|cp-leg|à prouver/);
  // même une ancienne réponse périmée avec compteurs n'affiche aucun ancien chiffre
  assert.doesNotMatch(V.carteCases({ ...r, a_jour: false, raisons_perime: ['x'] }, ui), /justes sur|cp-bar/);
  // échappement : un libellé lu n'injecte rien
  const x = V.carteCases({ ...r, _detail: { [CJ]: { ecritures: [{ ...dj.ecritures[0], lib: '<img src=x>', raison: '<b>r</b>' }] } } }, ui, new Set([K]));
  // pendant la lecture : aucune année devinée dans le titre
  assert.match(V.carteCases({ _enCours: true, an: AN + 1 }, ui), /Liasse · cases prouvées/);
  assert.doesNotMatch(V.carteCases({ _enCours: true, an: AN + 1 }, ui), new RegExp(String(AN + 1)));
  assert.doesNotMatch(x, /<img src=x>/);
});

test('E48K-8 : la carte est en haut de l\'Accueil d\'une société, lue à part ; route en lecture seule ; api/compta.js non touché', () => {
  const d = { _photo: { _enCours: true }, _cases: { an: AN, an_liasse: AN, total: 1, compte: { juste: 1, calcul: 0, zero: 0, a_prouver: 0 }, cases: [], ecritures: {} } };
  const h = V.accueil({ id: 'soc', nom: 'Soc' }, d, ui);
  assert.ok(h.indexOf('cases prouvées') >= 0 && h.indexOf('cases prouvées') < h.indexOf('En un coup'));
  const js = readFileSync(new URL('../public/compta.js', import.meta.url), 'utf8');
  assert.match(js, /vue=cases-prouvees/);
  assert.match(js, /casesP\[`\$\{ent\}\|\$\{an\}`\]/, 'réponse rangée par société et année');
  const etat = readFileSync(new URL('../api/_compta_etat.js', import.meta.url), 'utf8');
  assert.match(etat, /vue'\) === 'cases-prouvees'/);
  const mod = readFileSync(new URL('../api/_compta_cases_prouvees.js', import.meta.url), 'utf8');
  assert.doesNotMatch(mod, /ajouter\(|inserer\(/, 'aucune écriture en base');
});

test('E48K-9 : sans écriture : montant de l\'appli null ou non nul = à prouver (jamais « à 0 ») ; jeu ou journal illisibles = erreur', async () => {
  const d = deps();
  const liasse = { cle: 'jeu:liasse-appli-soc:L', valeur: { cases: { [CJ]: { statut: 'juste', comptes: ['999000'] }, [CA]: { statut: 'juste', comptes: ['999001'] } }, sources: { journal: 'jeu:journal-soc:J' } } };
  /** @type {any} */ (d.d.faits).jeuActif = async (/** @type {string} */ rb, /** @type {number} */ a) => (a !== AN ? null : rb.startsWith('liasse-appli') ? liasse : { cle: 'jeu:journal-soc:J', valeur: { ecritures: ECR, preuves_lignes: true } });
  d.d.liasseEntite = async () => ({ lignes: IDS.map((id) => ({ case: id, appli: id === CA ? 12 : null })), enPlus: { jeu: 'jeu:liasse-appli-soc:L', a_jour: true } });
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, d.d));
  for (const id of [CJ, CA]) { const c = r.cases.find((/** @type {any} */ x) => x.case === id); assert.equal(c.etat, 'a-prouver', id); assert.match(c.raison, /aucune écriture du journal/); }
  assert.equal(r.compte.zero, 0);
  const i1 = deps(); /** @type {any} */ (i1.d.faits).jeuActif = async (/** @type {string} */ rb) => (rb.startsWith('liasse-appli') ? { cle: 'jeu:liasse-appli-soc:L', valeur: { sources: {} } } : null);
  const i = /** @type {any} */ (await etatCasesProuvees('soc', AN, i1.d)); assert.equal(i.statut_http, 500); assert.match(i.detail, /jeu sans cases/); assert.match(i.erreur, /passage réussi du robot/);
  const jx = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: { preuves_lignes: true } }).d)); assert.equal(jx.statut_http, 500); assert.match(jx.detail, /journal illisible/);
});

// ---- lot e48-carte-4 : ouvrir la pièce (fiche docs/lancements/LOT-e48-carte-4.json) ----
import { lienPieceDoc, PHRASES_PIECE, pageErreur } from '../api/_compta_piece_doc.js';
const ID = 'ABC123!456';
/** @param {any} o */
function dp(o = {}) {
  /** @type {string[]} */ const urls = [];
  const fiche = o.fiche === undefined ? { nom: 'Releve mars.pdf', sources: [ID] } : o.fiche;
  return { urls, d: {
    estSociete: (/** @type {string} */ s) => s === 'soc',
    faits: o.faits === undefined ? { jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => { if (o.baseErr) throw new Error('base 503'); return r === 'journal-soc' && a === AN ? { cle: 'jeu:journal-soc:J', valeur: { ecritures: ECR } } : null; } } : o.faits,
    lireCles: async (/** @type {string[]} */ c) => new Map(fiche ? c.map((k) => [k, fiche]) : []),
    jeton: o.jeton || (async () => 'jeton-x'), delaiMs: o.delai, delaiBaseMs: o.delai,
    fetch: /** @type {any} */ (async (/** @type {string} */ u) => { urls.push(u); if (o.lent) throw new Error('The operation was aborted due to timeout'); const st = o.status ?? 200;
      return { status: st, ok: st < 300, json: async () => (o.json !== undefined ? o.json : { webUrl: 'https://onedrive.example/x', name: 'Releve mars.pdf', parentReference: { path: '/drive/root:/21.Soc/Banque%20et%20releves' } }) }; })
  } };
}
const Q = (/** @type {any} */ x = {}) => ({ s: 'soc', an: AN, doc: DOC, ...x });

test('E48K-12 : pièce citée par le journal de la société et de l\'année, fiche et lien lus = redirection vers OneDrive ; identifiant jamais composé', async () => {
  const { d, urls } = dp();
  assert.deepEqual(await lienPieceDoc(Q(), d), { url: 'https://onedrive.example/x' });
  assert.equal(urls.length, 1); assert.ok(urls[0].startsWith(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(ID)}?`));
  assert.match(urls[0], /\$select=webUrl,name,parentReference/);
  const dd = dp(); assert.ok('url' in await lienPieceDoc(Q({ doc: DOC2 }), dd.d), 'document cité par une OD (preuve d\'une ligne) : lien aussi');
});

test('E48K-13 : refus sans appel à Microsoft : société, clé, année, document non cité, fiche ou identifiant absents', async () => {
  /** @param {any} q @param {any} o @param {string} code */
  const refuse = async (q, o, code) => { const { d, urls } = dp(o); const r = /** @type {any} */ (await lienPieceDoc(Q(q), d)); assert.equal(r.code, code, JSON.stringify(q)); assert.equal(r.statut, PHRASES_PIECE[code][0]); assert.equal(urls.length, 0); assert.ok(!('url' in r)); };
  await refuse({ s: 'lmnp' }, {}, 'societe');
  await refuse({ s: 'perso' }, {}, 'societe');
  await refuse({ doc: 'doc:xyz' }, {}, 'cle');
  await refuse({ doc: DOC + '/../x' }, {}, 'cle');
  await refuse({ an: NaN }, {}, 'cle');
  await refuse({ an: AN + 1 }, {}, 'non_cite');
  await refuse({ doc: 'doc:' + 'd'.repeat(64) + ':autre-v1' }, {}, 'non_cite');
  await refuse({}, { fiche: null }, 'sans_fiche');
  await refuse({}, { fiche: { nom: 'x.pdf' } }, 'sans_id');
  await refuse({}, { fiche: { nom: 'x.pdf', sources: ['/21.Soc/x.pdf'] } }, 'sans_id');
  await refuse({}, { fiche: { nom: 'x.pdf', sources: ['a/b'] } }, 'sans_id');
  await refuse({}, { fiche: { nom: 'x.pdf', sources: [''] } }, 'sans_id');
  await refuse({}, { faits: null }, 'base');
  await refuse({}, { baseErr: true }, 'base');
  await refuse({}, { faits: { jeuActif: () => new Promise(() => {}) }, delai: 20 }, 'base');
  await refuse({}, { fiche: { nom: 'Bail locataire.pdf', sources: [ID] } }, 'protege');
});

test('E48K-14 : réponses de Microsoft : 404 = plus dans OneDrive ; 401/403/jeton = à reconnecter ; 429, 5xx, délai = réessayer ; lien ou dossier illisibles = aucun lien', async () => {
  /** @param {any} o @param {string} code */
  const r = async (o, code) => { const x = /** @type {any} */ (await lienPieceDoc(Q(), dp(o).d)); assert.equal(x.code, code, JSON.stringify(o)); assert.ok(!('url' in x)); return x; };
  await r({ status: 404 }, 'supprime');
  await r({ status: 401 }, 'reconnecter');
  await r({ status: 403 }, 'reconnecter');
  await r({ status: 429 }, 'onedrive');
  await r({ status: 503 }, 'onedrive');
  await r({ lent: true }, 'onedrive');
  await r({ jeton: async () => null }, 'onedrive');
  await r({ jeton: () => new Promise(() => {}), delai: 20 }, 'onedrive');
  await r({ jeton: async () => { throw Object.assign(new Error('x'), { reconnect: true }); } }, 'reconnecter');
  await r({ jeton: async () => { throw new Error('réseau'); } }, 'onedrive');
  await r({ json: { name: 'Releve mars.pdf', parentReference: { path: '/drive/root:/a' } } }, 'sans_id');
  await r({ json: { webUrl: 'http://x', name: 'Releve mars.pdf', parentReference: { path: '/drive/root:/a' } } }, 'sans_id');
  await r({ json: { webUrl: 'javascript:alert(1)', name: 'Releve mars.pdf', parentReference: { path: '/drive/root:/a' } } }, 'sans_id');
  await r({ json: null }, 'sans_id');
  // papier de locataire : dossier réel lu par Microsoft (chemin encodé, espaces compris), nom banal
  await r({ json: { webUrl: 'https://onedrive.example/x', name: 'scan 12.pdf', parentReference: { path: '/drive/root:/11.LMNP/Locataires/Dossier%20locataire' } } }, 'protege');
  await r({ json: { webUrl: 'https://onedrive.example/x', name: 'scan 12.pdf', parentReference: {} } }, 'sans_id');
  await r({ json: { webUrl: 'https://onedrive.example/x', name: 'scan 12.pdf', parentReference: { path: '/drive/root:/%E0%A4%A' } } }, 'sans_id');
  for (const k of Object.keys(PHRASES_PIECE)) assert.doesNotMatch(PHRASES_PIECE[k][1], /Graph|jeton|token|[0-9a-f]{16}/i);
  assert.equal(pageErreur('<b>x</b>').includes('<b>x</b>'), false);
});

test('E48K-15 : carte : aucun lien pour une pièce sans fiche ; route branchée en lecture seule ; montée des versions', async () => {
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps().d));
  const ca = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, caseDemandee: CA, jeuDemande: r.jeu }));
  const h = V.carteCases({ ...r, _detail: { [CA]: { ecritures: ca.ecritures } } }, ui, new Set([`soc|${AN}|${CA}`]));
  assert.match(h, /nom non lu \(z-v1\)/); assert.doesNotMatch(h, new RegExp(encodeURIComponent(ABS)));
  const et = readFileSync(new URL('../api/_compta_etat.js', import.meta.url), 'utf8');
  assert.match(et, /vue'\) === 'piece-doc'/); assert.match(et, /req\.method !== 'GET'/); assert.match(et, /Location', r\.url/);
  assert.match(et, /isLoggedIn\(req\)\) return page\(403/, 'session robot en lecture seule : jamais de lien');
  assert.ok(et.indexOf("'piece-doc'") < et.indexOf('entité inconnue'), 'erreurs de la pièce en page HTML, avant les contrôles JSON');
  const html = readFileSync(new URL('../public/compta.html', import.meta.url), 'utf8');
  assert.match(html, /compta-accueil\.js\?v=44/); assert.match(html, /compta\.css\?v=41/);
  assert.match(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), /qg-v318/);
});

test('E48K-16 : vue d\'une case : à-nouveau jugé sur les comptes de la case ; libellés de la source lue ; PV en pièce avec son lien (lot e48-carte-5)', async () => {
  const PV = 'doc:' + 'e'.repeat(64) + ':pv-ag-v1';
  const ouv = { origine: 'ouverture', source: `ouverture-${AN}`, date: `${AN}-01-01`, lib: 'À-nouveaux', lignes: [L('101300', 0, 30), { ...L('401000', 0, 7), statut: 'a-prouver', raison: 'solde fournisseur à prouver' }, L('120000', 0, 5), L('110000', 0, 5)] };
  const aff = { origine: 'od', source: 'affectation-n1', date: `${AN}-06-30`, lib: 'Affectation', lignes: [{ ...L('120000', 5, 0), preuve: `${PV} fait:pv-x` }, { ...L('110000', 0, 5), preuve: `${PV} fait:pv-x` }] };
  const [C1, C2, C3] = [CJ, CC, CZ];
  const dd = deps({ journal: { ecritures: [ouv, aff], preuves_lignes: true } });
  dd.d.faits.jeuActif = async (/** @type {string} */ r, /** @type {number} */ a) => (a !== AN ? null : r.startsWith('liasse-appli') ? { cle: 'jeu:liasse-appli-soc:L', valeur: { cases: { [C1]: { statut: 'juste', comptes: ['101300'] }, [C2]: { statut: 'juste', comptes: ['401000'] }, [C3]: { statut: 'juste', comptes: ['120000'] } }, sources: { journal: 'jeu:journal-soc:J' } } } : { cle: 'jeu:journal-soc:J', valeur: { ecritures: [ouv, aff], preuves_lignes: true } });
  dd.d.lireCles = async (/** @type {string[]} */ c) => new Map(c.map((k) => [k, { nom: 'PV AG.pdf' }]));
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, dd.d));
  const c = (/** @type {string} */ id) => r.cases.find((/** @type {any} */ x) => x.case === id);
  assert.equal(c(C1).etat, 'calcul'); assert.match(c(C1).raison, /^sans banque par nature \(à-nouveau repris de la clôture de l'an dernier\)$/, 'sans « le reste » quand il n\'y a que l\'à-nouveau');
  assert.equal(c(C2).etat, 'a-prouver'); assert.equal(c(C3).etat, 'calcul');
  assert.equal(r.compte.juste + r.compte.calcul + r.compte.zero + r.compte.a_prouver, IDS.length);
  const v1 = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...dd.d, caseDemandee: C1, jeuDemande: r.jeu }));
  const v2 = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...dd.d, caseDemandee: C2, jeuDemande: r.jeu }));
  const v3 = /** @type {any} */ (await etatCasesProuvees('soc', AN, { ...dd.d, caseDemandee: C3, jeuDemande: r.jeu }));
  assert.equal(v1.ecritures[0].etat, 'reprise'); assert.equal(v2.ecritures[0].etat, 'a-prouver', 'même écriture : état jugé sur les comptes de la case');
  assert.match(v2.ecritures[0].raison, /solde fournisseur à prouver/);
  const pv = v3.ecritures.find((/** @type {any} */ e) => e.etat === 'pv'); assert.ok(pv); assert.deepEqual(pv.pieces, [{ doc: PV, nom: 'PV AG.pdf', fiche: true }]);
  const K1 = `soc|${AN}|${C1}`, K3 = `soc|${AN}|${C3}`;
  const h = V.carteCases({ ...r, _detail: { [C1]: { ecritures: v1.ecritures }, [C3]: { ecritures: v3.ecritures } } }, ui, new Set([K1, K3]));
  assert.match(h, /Repris de la clôture de l’an dernier \(FEC de l’exercice précédent\)/); assert.doesNotMatch(h, /bilan déposé/);
  assert.match(h, /Prouvé par le procès-verbal · Pièce : <a class="cp-p"[^>]*>PV AG\.pdf<\/a>/);
  assert.match(h, /tagv">sans banque par nature</);
});

// ---------- lot FCI-34-ecart-2 (fiche docs/lancements/LOT-FCI-34-ecart-2.json) : comparaison calculé / imprimé / écart ----------
test('ecart-2 T15 (carte) : champs de comparaison recopiés de la ligne tels quels, null gardé null, raison_ecart sans empreinte ; champ absent laissé absent', async () => {
  const lignes = IDS.map((id) => (id === CA ? { case: id, appli: 12, calcule: 1200, imprime_centimes: 1000, ecart: 200, raison_ecart: null, partiel: true, aucune_ligne: false, calcule_repris: false }
    : id === CE ? { case: id, appli: null, calcule: null, imprime_centimes: 5000, ecart: null, raison_ecart: `montant non calculé : ${DOC} fait:x:${'d'.repeat(64)}`, partiel: false, aucune_ligne: false, calcule_repris: false }
      : { case: id, appli: null })); // inventé
  const d = { ...deps().d, liasseEntite: async () => ({ lignes, enPlus: { jeu: 'jeu:liasse-appli-soc:L', a_jour: true } }) };
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, d));
  const c = (/** @type {string} */ id) => r.cases.find((/** @type {any} */ x) => x.case === id);
  assert.deepEqual([c(CA).calcule, c(CA).imprime_centimes, c(CA).ecart, c(CA).partiel], [1200, 1000, 200, true]);
  assert.deepEqual([c(CE).calcule, c(CE).ecart], [null, null]);
  assert.doesNotMatch(c(CE).raison_ecart, /[0-9a-f]{16,}|doc:|fait:/i); assert.match(c(CE).raison_ecart, /^montant non calculé : « Releve mars\.pdf » fait lu$/);
  assert.ok(!('calcule' in c(CJ)) && !('ecart' in c(CJ)), 'jeu sans comparaison : champs absents');
});

test('ecart-2 T16 / T24 (écran) : une phrase par situation dans la sous-ligne existante ; jamais « écart 0 € » pour null ni « calculé 0 € » sans ligne', () => {
  const eu = (/** @type {number} */ c) => ui.esc(ui.eur(c / 100));
  const x = (/** @type {string} */ k, /** @type {any} */ o) => ({ case: k, formulaire: 'F', code: k, libelle: `L${k}`, etat: 'a-prouver', raison: 'raison de la case', appli: null, type_valeur: 'montant', n_ecritures: 0,
    calcule: null, imprime_centimes: null, ecart: null, raison_ecart: null, partiel: false, aucune_ligne: false, calcule_repris: false, ...o }); // inventé
  const cas = [
    x('1', { appli: 15, calcule: 1500, imprime_centimes: 1200, ecart: 300 }),
    x('2', { appli: 15, calcule: 1500, imprime_centimes: 1800, ecart: -300, partiel: true }),
    x('3', { appli: 15, calcule: 1500, partiel: true, raison_ecart: 'case absente de la plaquette' }),
    x('4', { aucune_ligne: true, imprime_centimes: 2500, raison_ecart: 'aucune ligne de l\'appli dans cette case' }),
    x('5', { aucune_ligne: true, raison_ecart: 'pas de comparaison : ni montant de l\'appli ni montant imprimé ; aucune ligne de l\'appli dans cette case' }),
    x('6', { imprime_centimes: 2500, raison_ecart: 'montant non calculé : à-nouveaux absents du journal' }),
    x('7', { raison_ecart: 'pas de comparaison : ni montant de l\'appli ni montant imprimé ; journal absent : rien de calculé' }),
    { case: '8', formulaire: 'F', code: '8', libelle: 'L8', etat: 'a-prouver', raison: 'raison de la case', appli: 15, type_valeur: 'montant', n_ecritures: 0 },
    x('8b', { appli: 15, calcule: 1500, imprime_centimes: 1200, ecart: 3.5 }),
    { case: '9', formulaire: 'F', code: '9', libelle: 'L9', etat: 'a-prouver', raison: 'raison de la case', appli: 3, type_valeur: 'nombre', n_ecritures: 0, calcule: null, ecart: null },
    x('10', { appli: 15, calcule: 1500, raison_ecart: 'plaquette non comparée par la case : raison de la case', raison: 'statut « a-prouver » au calcul de la liasse : raison de la case' }),
    x('11', { appli: 7000, calcule: 700000, imprime_centimes: 600000, ecart: 100000, calcule_repris: true }),
    x('12', { appli: 0, calcule: 0, imprime_centimes: 0, ecart: 0, etat: 'juste', n_ecritures: 1 }),
    x('13', { appli: 15, calcule: 1500, imprime_centimes: 1200, ecart: null })]; // réponse abîmée : écart null malgré deux montants
  const h = V.carteCases({ entite: 'soc', an: AN, an_liasse: AN, jeu: 'J', a_jour: true, total: cas.length, compte: { juste: 1, calcul: 0, zero: 0, a_prouver: cas.length - 1 }, cases: cas }, ui, new Set([`soc|${AN}|a-prouver`]));
  const sous = (/** @type {string} */ k) => { const m = h.match(new RegExp(`L${k} ?</span><span class="s">([^<]*)</span>`)); assert.ok(m, `sous-ligne ${k}`); return /** @type {string} */ (m[1]); };
  assert.equal(sous('1'), `calculé ${eu(1500)} · imprimé ${eu(1200)} · écart +${eu(300)} · raison de la case`);
  assert.equal(sous('2'), `calculé ${eu(1500)} (lignes connues) · imprimé ${eu(1800)} · écart −${eu(300)} · raison de la case`);
  assert.equal(sous('3'), `calculé ${eu(1500)} (lignes connues) · écart non calculé : case absente de la plaquette · raison de la case`);
  assert.equal(sous('4'), `aucune ligne de l'appli · imprimé ${eu(2500)} · écart non calculé (case à prouver) · raison de la case`);
  assert.equal(sous('5'), `aucune ligne de l'appli · écart non calculé (case à prouver) · raison de la case`);
  assert.equal(sous('6'), `montant non calculé · imprimé ${eu(2500)} · écart non calculé · raison de la case`);
  assert.equal(sous('7'), 'pas de comparaison · raison de la case');
  assert.equal(sous('8'), `${ui.esc(ui.eur(15))} · écart non lu · raison de la case`);
  assert.equal(sous('8b'), `${ui.esc(ui.eur(15))} · écart non lu · raison de la case`); // montant non entier : phrase 8
  assert.equal(sous('9'), '3 · raison de la case');
  // T24 : la raison de la case n'est pas redite dans la phrase 3
  assert.equal(sous('10'), `calculé ${eu(1500)} · écart non calculé : plaquette non comparée par la case · statut « a-prouver » au calcul de la liasse : raison de la case`.replace(/«/g, ui.esc('«')).replace(/»/g, ui.esc('»')));
  assert.equal(sous('11'), `repris ${eu(700000)} · imprimé ${eu(600000)} · écart +${eu(100000)} · raison de la case`);
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '8b', '9', '10', '11']) {
    const t = sous(k);
    assert.ok(!(t.includes('montant non calculé') && /(^|· )calculé \d/.test(t)), k);
    assert.ok(!/écart [+−]?0,00/.test(t) || k === '12', `jamais écart 0 € pour null (${k})`);
    if (/aucune ligne/.test(t)) assert.ok(!/calculé \d|0,00/.test(t), k);
  }
  assert.match(sous('12'), /écart 0,00 €/); // vrai écart nul : montré
  assert.equal(sous('13'), `calculé ${eu(1500)} · imprimé ${eu(1200)} · écart non lu · raison de la case`);
  assert.equal((h.match(/class="cp-r"|cf-li cp-r/g) || []).length, cas.length, 'aucun nouvel élément');
});

test('E48K-17 : lot liasse-chelsy-ameliorations-1 : case non due (tableau 2033-E non à fournir) : état « non-due », raison « non à fournir : … » affichée, jamais comptée juste', async () => {
  const NAF = 'non à fournir : borne du chiffre d\'affaires sous le seuil'; // inventé
  const cases = { [CJ]: { statut: 'juste', comptes: ['627000'], non_a_fournir: true, raison: NAF }, [CE]: { statut: 'ecart', raison: 'écart avec la plaquette X ; case non due', comptes: ['627000'], non_a_fournir: true } };
  const J = { preuves_lignes: true, ecritures: [banque('627000', { statut: 'reliee', preuve: `fait:x ${DOC}` }), ECR[1]] };
  const avant = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: J }).d));
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: J, cases }).d));
  const c = (/** @type {string} */ id) => r.cases.find((/** @type {any} */ x) => x.case === id);
  for (const id of [CJ, CE]) { assert.equal(c(id).etat, 'non-due', id); assert.match(c(id).raison, /^non à fournir : /, id); assert.equal(c(id).non_a_fournir, true, id); }
  assert.match(c(CE).raison, /écart/);
  assert.equal(r.compte.non_due, 2); assert.equal(r.compte.juste, avant.compte.juste - 1);
  assert.equal(r.compte.juste + r.compte.calcul + r.compte.zero + r.compte.a_prouver + r.compte.non_due, IDS.length);
  assert.equal(avant.compte.non_due, 0);
  const h = V.carteCases(r, ui, new Set());
  assert.match(h, /non à fournir : borne du chiffre d&#39;affaires sous le seuil/);
  assert.match(h, /<i class="cp-nondue"><\/i>2 non à fournir/);
  assert.doesNotMatch(V.carteCases(avant, ui, new Set()), /cp-nondue/);
  assert.match(h, /<span class="tagv">non à fournir<\/span>/);
  assert.match(h, new RegExp(`<b>${r.compte.juste}</b> justes sur ${IDS.length}`));
});
