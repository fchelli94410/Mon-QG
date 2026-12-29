// Lot grand-livre-papiers-1 : une année inventée de la location meublée (journal du vrai moteur, vraies cases, verdicts, fiches), à jour de ses
// sources, et sa base en mémoire ; sortie de tests/ouverture-locations-1.test.js pour servir aussi au grand livre. Montants en centimes, tous inventés.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLES, sourcesComparees } from '../../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire } from '../../api/_faits.js';
import { depotMemoire } from '../../api/_pieces.js';
import { construireJournal } from '../../compta/faits/journal.js';
import { verdictsDuJeu } from '../../compta/faits/classement-verdicts.js';
import { casesDuJournal } from '../../compta/preuves/cases-lmnp.js';
import { BIENS_LMNP } from '../../compta/preuves/config-lmnp.js';
import { VERSION_VERDICTS } from '../../compta/preuves/verdicts.js';

export const lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')), copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
export const CFG = lireJson('config/journal-entites.json').lmnp, REGLES = lireJson('config/liasse_is.json').resultat, SIX = CFG.cases_journal, CARTE = CFG.journal_carte.code;
export const [BANQUE, CB] = /** @type {[string, string]} */ (Object.entries(CFG.comptes)[0]);
export const AN = new Date().getFullYear() - 1, MAJ = `${AN + 1}-01-05T10:00:00Z`, CALCUL = 'c'.repeat(64), DOTATIONS = '254';
export const EMPREINTE = 'ab12'.repeat(10), ID = (/** @type {string} */ x) => `01ESSAI${x}`;
const l = (/** @type {string} */ compte, /** @type {number} */ debit, credit = 0, o = {}) => ({ compte, debit, credit, statut: 'prouve', ...o });
const od = (/** @type {string} */ source, /** @type {any[]} */ lignes, o = {}) => ({ journal: 'OD', date: `${AN}-06-30`, source, piece: source, lib: source, lignes, ...o });
export const releve = (/** @type {number} */ n, /** @type {number} */ montant, /** @type {string} */ regle, o = {}) => ({ id: `${BANQUE}|${EMPREINTE}|${n}`, compte: BANQUE, date: `${AN}-03-${String(n).padStart(2, '0')}`, montant, regle, statut: 'reliee', libelle: `RELEVE ${n}`, ...o });
export const verdict = (/** @type {number | string} */ n, /** @type {string} */ v, /** @type {any} */ pieces) => ({ ligne: typeof n === 'string' ? n : `${BANQUE}|${EMPREINTE}|${n}#0`, verdict: v, raison: 'inventée', pieces });

/** une année inventée, à jour de ses sources ; plus : relevés ajoutés @param {(x: any) => void} [change] @param {{ an?: number, plus?: any[] }} [o] */
export function monde(change = () => {}, { an = AN, plus = [] } = {}) {
  const lignes = [releve(1, 50000, 'loyer'), releve(2, -6000, 'eau', { libelle: '<img src=x onerror=alert(1)>' }), releve(3, -7000, 'eau', { statut: undefined, raison: 'prêt essai-un, échéance du 2031-12-07 : non débitée' }), releve(4, -800, 'eau'), releve(5, -900, 'eau'), releve(6, -1000, 'eau'), releve(7, -1100, 'eau'), releve(8, -1200, 'eau'), releve(9, -1300, 'eau'), releve(10, -1400, 'eau', { statut: undefined, raison: 'période non lue' }), releve(11, -1500, 'eau'), releve(12, -1600, 'eau'), ...plus]; // inventé
  const { controles, ...j } = construireJournal({ an, cfg: { comptes: { [BANQUE]: CB }, journaux: { [BANQUE]: CFG.journaux[BANQUE] }, contreparties: { eau: '606100', loyer: '706100' }, attente: CFG.attente, virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' } },
    ouvertures: [{ compte: '210000', debit: 1000 }, { compte: '108000', credit: 1000 }], lignes: lignes.map((x) => ({ ...x, date: x.date.replace(String(AN), String(an)) })),
    od: [od('gerant|1', [l('613200', 2000), l('706100', 0, 9000), l('108000', 7000)], { date: `${an}-02-28`, piece: 'Compte rendu du gérant 02/2031, bien un' }),
      od('conciergerie|1', [l('622600', 300), l('622600', 200, 0, { statut: 'a-prouver', raison: 'période non lue' }), l('401000', 0, 500)], { date: `${an}-02-28`, piece: 'Facture de la conciergerie 02/2031, bien un' }),
      od(`${BANQUE}|${EMPREINTE}|30#2`, [l('606300', 400), l('512900', 0, 400)], { date: `${an}-04-02`, journal: CARTE, journalLib: 'Carte', lib: 'ACHAT CARTE' }),
      od('plateforme|1', [l('622600', 100), l('401000', 0, 100)], { date: `${an}-04-03`, piece: 'HMESSAI1' }), od('sans', [l('622600', 50), l('401000', 0, 50)], { date: `${an}-04-04`, piece: `Compte rendu du gérant 02/2031, ${EMPREINTE}` }),
      od('dotation-1', [l('681100', 1000), l('281000', 0, 1000)], { date: `${an}-12-31`, piece: 'Tableau des amortissements, ligne 4' }), od('interets', [l('661100', 90), l('164100', 0, 90)], { date: `${an}-12-31`, piece: 'echeance|x|1' })] }); // inventé
  assert.deepEqual(controles.refusees, []);
  const x = /** @type {any} */ ({ an, banque: { maj: MAJ, lignes: [] }, liens: { maj: MAJ }, liasse: { maj: MAJ }, cl: { cle: 'k1', valeur: { lignes: [] } }, releves: { cle: 'k2', valeur: {} },
    fiches: [{ id: ID('A'), nom: 'Facture <b>eau</b>.pdf', dossier: 'essai' }, { id: ID('B'), nom: 'Facture deux.pdf', dossier: 'essai' }, { id: ID('Q'), nom: 'secret-quarantaine.pdf', dossier: 'essai', erreur: 'quarantaine : trop gros' }, { id: ID('C'), nom: 'candidate.pdf', dossier: 'essai' }],
    bruts: { version: VERSION_VERDICTS, maj: MAJ, banque_maj: MAJ, verdicts: [verdict(2, 'reliee', [`${ID('A')}#1`, `${ID('A')}#2`, `${ID('B')}#1`]), verdict(`${BANQUE}|${EMPREINTE}|2#1`, 'reliee', [`${ID('C')}#1`]), verdict(3, 'a-prouver', [`${ID('C')}#1`]),
      verdict(4, 'reliee', [`${ID('Z')}#1`]), verdict(5, 'reliee', [`${ID('Q')}#1`]), verdict(6, 'reliee', [`${ID('B')}#1`]), verdict(6, 'reliee', [`${ID('A')}#1`]), verdict(7, 'autre', [`${ID('C')}#1`]), verdict(8, 'reliee', ['doc:contrat:v1']), verdict(9, 'reliee', [`${ID('B')}#1`]), verdict(10, 'reliee', [`${ID('B')}#1`]), verdict(11, 'perso', [`${ID('C')}#1`]), verdict(12, 'annule', [`${ID('C')}#1`])] } });
  x.v = { an, maj: MAJ, calcul: CALCUL, raisons: [], journal: { ...j, an, statut: 'brouillon', raisons: [], listes: { refusees: [] } } };
  x.v.sources = copie({ ...sourcesComparees({ cl: x.cl, verdicts: verdictsDuJeu(x.bruts, MAJ, MAJ), choix: null, libelles: {}, cfgClassement: lireJson('config/classement.json'), cfg: CFG, biensConnus: BIENS_LMNP }), releves: 'k2' });
  x.cases = { an, maj: MAJ, calcul: CALCUL, liasse_maj: MAJ, ...casesDuJournal({ journal: x.v.journal, regles: REGLES, cases: SIX, attente: CFG.attente, dotations: { case: DOTATIONS, ecartees: [], controles: [], famille: { etat: 'complete' } } }) };
  x.comp = { an, calcul: CALCUL, erreur: 'fec-absent' };
  change(x);
  return x;
}
/** base en mémoire de ces années ; lues : nombre de lectures de la base et des fiches */
export async function base(/** @type {any[]} */ annees, reglage = /** @type {any} */ ({ ms: 0 })) {
  const depot = depotMemoire([]), st = stockageMemoire(), faits0 = creerFaits(st), lues = { base: 0, fiches: /** @type {string[][]} */ ([]) };
  for (const x of annees) {
    for (const [c, y] of [[CLES(x.an)[0], x.v], [CLES(x.an)[1], x.comp], [CLES(x.an)[2], x.cases], [`base-liasse:${x.an}`, x.liasse], [`base-banque:${x.an}`, x.banque], [`base-liens:${x.an}`, x.liens], [`base-verdicts:${x.an}`, x.bruts]]) if (y) await depot.etatEcrire(c, copie(y));
    await depot.ecrire(x.fiches); if (x.gel) await x.gel(st);
  }
  const lente = (/** @type {any} */ f, /** @type {any} */ noter) => async (/** @type {any[]} */ ...a) => { noter(a); await new Promise((ok) => setTimeout(ok, reglage.ms)); if (reglage.panne) throw new Error('panne'); return f(...a); };
  const jeuActif = async (/** @type {string} */ id, /** @type {number} */ a) => { const x = annees.find((y) => y.an === a); return !x ? null : id === 'classement' ? x.cl : id === 'releves' ? x.releves : null; };
  return { lues, depot: { ...depot, etatLire: lente(depot.etatLire.bind(depot), () => { lues.base++; }), ...(depot.etatPlusieurs ? { etatPlusieurs: lente(depot.etatPlusieurs.bind(depot), () => { lues.base++; }) } : {}),
    lire: async (/** @type {string[]} */ ids) => { lues.fiches.push(ids); if (reglage.fiches === 'muettes') return new Promise(() => {}); if (reglage.fiches) throw new Error('fiches'); return lente(depot.lire.bind(depot), () => {})(ids); } }, faits: { ...faits0, jeuActif } };
}
