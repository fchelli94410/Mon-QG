// RET3 (G54, décision C91) : la copie de l'organisation vers Notion (tâches, attentes, fiches des dossiers, idées) est COUPÉE.
// Le cœur (Supabase, qg_*) est la seule vérité ; Notion n'est plus ni écrit ni relu pour ces données.
// UN seul réglage la rallume en secours : config/organisation.json › notion › copie = true, ou la variable COPIE_NOTION=1.
// Restent hors de cette coupure (exceptions de C91) : le Journal Mon QG (noter_journal, mon_journal, noter_bilan, lignes
// « Mail à valider », questions Coach d'avant le guichet) et la compta.
// Sans base branchée (tests sans cœur, dépannage) : Notion reste la seule source, comme avant (ce n'est pas une copie).
// Lu comme api/_reglages_ecran.js (createRequire sur sa propre ligne) : Vercel embarque ainsi le fichier.
import { createRequire } from 'node:module';
import { baseActive } from './base.js';

const req = createRequire(import.meta.url);
const NOTION = req('../../config/organisation.json').notion || {};

let impose = /** @type {boolean | null} */ (null); // tests : copie forcée (true) ou coupée (false) ; null = le réglage
/** Tests : impose la copie (true), la coupe (false) ou revient au réglage (null). @param {boolean | null} v */
export const imposerCopie = (v) => { impose = v; };

/** La copie vers Notion est-elle allumée ? Par défaut non (RET3). @param {any} [reglages] */
export const copieNotion = (reglages = NOTION) => (impose !== null ? impose : (process.env.COPIE_NOTION === '1' || (reglages || {}).copie === true));

/** Notion est-il coupé ? = copie éteinte ET cœur branché (sans base, Notion reste la source, comme avant).
 * Tests : imposerCopie(false) coupe partout, même avec une base en mémoire (tests/orga-retraits-ret3.test.js). */
export const sansNotion = () => (impose === false ? true : !copieNotion() && baseActive());

export const COUPEE = 'copie Notion coupée (RET3)';
