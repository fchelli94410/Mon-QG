// Lot e48-carte (fiche docs/lancements/LOT-e48-carte.json) : carte « Liasse · cases prouvées » de l'Accueil Compta d'une société.
// Données inventées : aucun montant, nom ni compte réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { etatCasesProuvees, casesSansCompte } from '../api/_compta_cases_prouvees.js';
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
/** @param {{ an?: number, aJour?: boolean, journal?: any, sources?: any, lireErr?: boolean, jeuLiasse?: string }} o */
function deps(o = {}) {
  const an = o.an ?? AN;
  const journal = o.journal ?? { ecritures: ECR, preuves_lignes: true };
  const liasse = { cle: o.jeuLiasse ?? 'jeu:liasse-appli-soc:L', valeur: { cases: casesJeu(), sources: o.sources ?? { journal: 'jeu:journal-soc:J' } } };
  /** @type {string[]} */ const lus = [];
  return { lus, d: {
    estSociete: (/** @type {string} */ s) => s === 'soc',
    faits: { jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => { lus.push(`${r}:${a}`); if (a !== an) return null; return r.startsWith('liasse-appli') ? liasse : r.startsWith('journal') ? { cle: 'jeu:journal-soc:J', valeur: journal } : null; } },
    liasseEntite: async () => ({ lignes: IDS.map((id) => ({ case: id, appli: id === CZ ? 0 : id === CA ? 12 : null })), enPlus: { jeu: 'jeu:liasse-appli-soc:L', a_jour: o.aJour ?? true, ...(o.aJour === false ? { raisons_perime: ['journal de l\'exercice rangé à nouveau depuis le calcul'] } : {}) } }),
    lireCles: async (/** @type {string[]} */ c) => { if (o.lireErr) throw new Error('base 503'); return new Map(c.filter((k) => k !== ABS).map((k) => [k, { nom: k === DOC ? 'Releve mars.pdf' : '' }])); },
    journalDe: () => ({ virement_interne: '580000' })
  } };
}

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
  // montant par ligne, sans compensation : l'OD sur deux comptes de la case partagée garde débit et crédit
  const od = c(CP).ecritures.find((/** @type {any} */ x) => x.i === 4);
  assert.deepEqual(od.lignes, [{ compte: '627000', debit: 300, credit: 0 }, { compte: '606000', debit: 0, credit: 300 }]);
  // pièce = nom lu de la fiche ; nom vide = null (jamais composé) ; ligne de banque lue
  assert.deepEqual(r.ecritures[0].pieces, [{ doc: DOC, nom: 'Releve mars.pdf' }]);
  assert.equal(r.ecritures[0].banque.date, `${AN}-03-14`);
  assert.equal(r.ecritures[1].banque, null, 'calcul : aucune ligne de banque');
  assert.deepEqual(r.ecritures[1].pieces, [{ doc: DOC2, nom: null }]);
  // chaque écriture envoyée une seule fois (table commune)
  assert.equal(Object.keys(r.ecritures).length, new Set(r.cases.flatMap((/** @type {any} */ x) => x.ecritures.map((/** @type {any} */ y) => y.i))).size);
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

test('E48K-3 : calcul périmé = aucune case juste ni par calcul, raison dite ; ancien journal sans preuves = à prouver', async () => {
  const r = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ aJour: false, journal: { ecritures: [ECR[0], ECR[1]], preuves_lignes: true } }).d));
  assert.equal(r.a_jour, false);
  assert.equal(r.compte.juste + r.compte.calcul + r.compte.zero, 0);
  assert.ok(r.cases.every((/** @type {any} */ x) => x.etat === 'a-prouver' && /calcul périmé/.test(x.raison) && !x.ecritures.length));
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

test('E48K-5 : pannes : base en échec, journal changé, jeu illisible = erreur, jamais de repli ni de vert', async () => {
  const e1 = /** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ lireErr: true }).d));
  assert.match(e1.erreur, /base 503/); assert.equal(e1.compte, undefined);
  const x = deps(); /** @type {any} */ (x.d.faits).jeuActif = async () => { throw new Error('base muette'); };
  const e2 = /** @type {any} */ (await etatCasesProuvees('soc', AN + 1, x.d));
  assert.match(e2.erreur, /base muette/); assert.equal(e2.an_liasse, undefined, 'lecture en échec : pas de repli sur l\'année d\'avant');
  assert.match(/** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ sources: { journal: 'jeu:journal-soc:AUTRE' } }).d)).erreur, /journal changé/);
  assert.match(/** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ jeuLiasse: 'jeu:liasse-appli-soc:AUTRE' }).d)).erreur, /changé pendant la lecture/);
  assert.match(/** @type {any} */ (await etatCasesProuvees('soc', AN, { ...deps().d, faits: null })).erreur, /pas branchée/);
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
  assert.ok(h.includes(`data-cp="${ui.esc(K)}" open`), 'case ouverte gardée sous sa société et son année');
  assert.doesNotMatch(V.carteCases({ ...r, entite: 'autre' }, ui, new Set([K])), / open>/, 'jamais ouverte chez une autre société');
  assert.match(h, /Banque : ligne du 14\/03/);
  assert.match(h, /Pièce : Releve mars\.pdf/);
  assert.match(h, /par calcul<\/span>/);
  assert.match(h, /Sans banque par nature/);
  assert.match(h, /nom non lu \(facture-y-v1\)/);
  assert.match(h, new RegExp(`class="pap-plus cp-plus"[^>]*><summary>Voir les ${r.compte.a_prouver} cases à prouver`));
  // pannes et absences : dites, jamais de compteur
  assert.match(V.carteCases({ erreur: 'base 503', an: AN }, ui), /Cases prouvées illisibles : base 503/);
  assert.doesNotMatch(V.carteCases({ erreur: 'x', an: AN }, ui), /justes sur/);
  assert.match(V.carteCases({ absente: true, an: AN, note: 'pas de liasse rangée' }, ui), /pas de liasse rangée/);
  assert.equal(V.carteCases({ sans_carte: true }, ui), '');
  assert.match(V.carteCases({ ...r, a_jour: false, raisons_perime: ['journal rangé à nouveau'] }, ui), /Calcul périmé : journal rangé à nouveau/);
  // échappement : un libellé lu n'injecte rien
  const x = V.carteCases({ ...r, ecritures: { ...r.ecritures, 0: { ...r.ecritures[0], lib: '<img src=x>' } } }, ui, new Set([K]));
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
  assert.match(/** @type {any} */ (await etatCasesProuvees('soc', AN, i1.d)).erreur, /jeu sans cases/);
  assert.match(/** @type {any} */ (await etatCasesProuvees('soc', AN, deps({ journal: { preuves_lignes: true } }).d)).erreur, /journal illisible/);
});
