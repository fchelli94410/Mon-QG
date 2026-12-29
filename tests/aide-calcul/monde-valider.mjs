// Lot valider-clic-1 : base en mémoire d'une année de location meublée que la vraie route dit « prête » (journal du vrai moteur, contrôles
// inventés justes), pour tests/valider-clic-1.test.js. Montants en centimes, tous inventés. Aucune donnée réelle.
import { readFileSync } from 'node:fs';
import { construireJournal } from '../../compta/faits/journal.js';
import { attenduDe } from '../../compta/preuves/forme-journaux.js';
import { REGLAGES } from '../../compta/preuves/journal-validable.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../../compta/preuves/journal-plateformes.js';
import { verdictsDuJeu } from '../../compta/faits/classement-verdicts.js';
import { VERSION_VERDICTS } from '../../compta/preuves/verdicts.js';
import { BIENS_LMNP } from '../../compta/preuves/config-lmnp.js';
import { CLES, sourcesComparees } from '../../api/_compta_journal_lmnp.js';
import { depotMemoire } from '../../api/_pieces.js';
import { creerFaits, stockageMemoire } from '../../api/_faits.js';
import { copie, juste } from '../monde-journaux-justes.js';

export const AN = 2031, MAJ = '2032-01-05T10:00:00Z', CALCUL = 'c'.repeat(64), MAINTENANT = new Date('2032-02-05T23:30:00Z');
const FIN = `${AN}-12-31`, lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
/** réglages du juge où tous les intermédiaires sont des plateformes (comme tests/journal-validable.test.js) */
export const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];

const SRC = (/** @type {number} */ i) => `A|${'a'.repeat(64)}|${i}`;
/** recherche finie de chaque papier attendu */
const rechercheFinie = (/** @type {number} */ n) => ({ le: MAJ, v: 1, requetes: 'q1', dossiers: true, pages_blanches: false, lignes: Array.from({ length: n }, (_, i) => ({ id: `${SRC(i)}#0`, ligne: String(i + 1).padStart(64, '0'), etat: 'aucune-piece', complet: true, close: true, avec: 0 })) });
/** journal juste, écritures et balance du vrai moteur @param {string} calcul @param {number} lignes nombre d'opérations @param {number} attendus sorties sans papier, au compte d'attente */
export function journalJuste(calcul = CALCUL, lignes = 1, attendus = 0) {
  const cfg = PF.journaux.lmnp, v = juste('lmnp', { ...attenduDe('LMNP', AN, PF.journaux), calcul }), [BANQUE, CB] = Object.entries(cfg.comptes)[0];
  const { controles, ...j } = construireJournal({ an: AN, cfg: { comptes: { [BANQUE]: CB }, journaux: { [BANQUE]: cfg.journaux[BANQUE] }, contreparties: { loyer: '706100' }, attente: cfg.attente, virement_interne: '580000', ouverture: { code: 'AN', lib: 'À-nouveaux' } }, ouvertures: [], od: [],
    lignes: [...Array.from({ length: lignes }, (_, i) => ({ id: `A|r|${i}`, compte: BANQUE, date: `${AN}-05-04`, montant: 70000 + i, regle: 'loyer', statut: 'reliee', libelle: `LOYER ${i % 28}` })), // inventé
      ...Array.from({ length: attendus }, (_, i) => ({ id: SRC(i), compte: BANQUE, date: `${AN}-06-04`, montant: -(900 + i), raison: 'aucun papier à ce montant', libelle: 'ACHAT' }))] }); // inventé
  if (controles.refusees.length) throw new Error('journal inventé refusé');
  Object.assign(v, { an: AN, maj: MAJ, calcul });
  Object.assign(v.journal, { an: AN, ecritures: j.ecritures, prets: PF.prets.filter((/** @type {any} */ p) => p.comptes.length).map((/** @type {any} */ p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 })) });
  for (const e of v.journal.ecritures) for (const l of e.lignes) if (l.compte === cfg.attente) l.causes = [{ code: 'nature-non-lue', ref: null }];
  if (attendus) v.journal.raisons.push({ code: 'lignes-a-prouver', nombre: attendus }, { code: 'attente-non-soldee' });
  v.journal.balance = j.balance;
  v.journal.raisons.push({ code: 'factures-de-l-exercice-lues' }); v.journal.listes = { ...v.journal.listes, factures: { etat: 'lu', sorts: { payee: 1 }, lignes: [] } }; // inventé
  Object.assign(v.journal.controles_banque, { soldes: Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })), releves: Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN })) }); // inventé
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  v.plateformes.familles = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] })); v.gerants.familles = []; v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' }));
  return v;
}

/** @param {(x: any) => void} [change] change les valeurs avant de les ranger */
export async function mondePret(change = () => {}, lignes = 1, attendus = 0) {
  const depot = depotMemoire([]), cl = { cle: 'k1', valeur: { lignes: [] } }, bruts = { version: VERSION_VERDICTS, maj: MAJ, banque_maj: MAJ, verdicts: [] };
  const x = /** @type {any} */ ({ v: journalJuste(CALCUL, lignes, attendus), comp: { ...juste('fec-lmnp', { an: AN, calcul: CALCUL }), an: AN, calcul: CALCUL }, cases: { an: AN, calcul: CALCUL, liasse_maj: MAJ }, controle: { an: AN, calcul: CALCUL, le: '2032-02-05T05:40:00.000Z' }, recherche: attendus ? rechercheFinie(attendus) : null });
  x.v.sources = copie({ ...sourcesComparees({ cl, verdicts: verdictsDuJeu(bruts, MAJ, MAJ), choix: null, libelles: {}, cfgClassement: lireJson('config/classement.json'), cfg: lireJson('config/journal-entites.json').lmnp, biensConnus: BIENS_LMNP }), releves: 'k2' });
  change(x);
  const st = stockageMemoire(), faits = { ...creerFaits(st), jeuActif: async (/** @type {string} */ id) => (id === 'classement' ? cl : id === 'releves' ? { cle: 'k2', valeur: {} } : null) };
  for (const [c, y] of [[CLES(AN)[0], x.v], [CLES(AN)[1], x.comp], [CLES(AN)[2], x.cases], [`base-journal-controle:${AN}`, x.controle], [`recherche-papier:${AN}`, x.recherche], [`base-liasse:${AN}`, { maj: MAJ }], [`base-banque:${AN}`, { maj: MAJ, lignes: [] }], [`base-liens:${AN}`, { maj: MAJ }], [`base-verdicts:${AN}`, bruts]]) if (y) await depot.etatEcrire(/** @type {string} */ (c), y);
  return { depot, st, faits, x };
}
