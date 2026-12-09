// RET3 (G54, décision C91) : l'organisation (tâches, attentes, fiches des dossiers, idées) quitte Notion EN DEUX TEMPS.
// Temps 1 (maintenant) : toutes les LECTURES de l'organisation passent par le cœur (Supabase, qg_*), la seule vérité, dès qu'il
// est branché (lectureCoeur) ; la COPIE vers Notion (écritures) continue par défaut, parce que la compta lit encore les bases
// Notion « Liste » et « Relances » (api/_gestion.js, api/_lmnp.js : jamais modifiées par l'organisation) ; la synchro
// Notion → cœur continue aussi (elle ramène dans le cœur les dominos appliqués dans Notion : G1 de la 2e relecture).
// Temps 2 (quand la refonte compta lira le cœur ET que le cœur appliquera lui-même les dominos) : config/organisation.json › notion › copie = false, ou COPIE_NOTION=0,
// coupe aussi les écritures (sansNotion) : plus aucun appel aux bases Liste et Relances. COPIE_NOTION=1 la force (secours).
// Le pont du cœur arrêté (COEUR_SANS_PONT, Claude lit Notion comme avant) : ni lecture du cœur ici, ni coupure (M3 de la relecture).
// Hors de ce réglage (exceptions de C91) : le Journal Mon QG, la mémoire, la compta.
// Lu comme api/_reglages_ecran.js (createRequire sur sa propre ligne) : Vercel embarque ainsi le fichier.
import { createRequire } from 'node:module';
import { baseActive } from './base.js';

const req = createRequire(import.meta.url);
const NOTION = req('../../config/organisation.json').notion || {};

let impose = /** @type {boolean | null} */ (null); // tests : copie forcée (true) ou coupée (false) ; null = le réglage
let imposeLecture = /** @type {boolean | null} */ (null); // tests : lecture du cœur forcée (true) ou non (false)
/** Tests : impose la copie (true), la coupe (false) ou revient au réglage (null). @param {boolean | null} v */
export const imposerCopie = (v) => { impose = v; };
/** Tests : impose la lecture dans le cœur (true / false) ou revient au branchement réel (null). @param {boolean | null} v */
export const imposerLecture = (v) => { imposeLecture = v; };

const pont = () => baseActive() && !process.env.COEUR_SANS_PONT;

/** La copie vers Notion est-elle allumée ? Par défaut oui (temps 1 de RET3). @param {any} [reglages] */
export const copieNotion = (reglages = NOTION) => {
  if (impose !== null) return impose;
  if (process.env.COPIE_NOTION === '1') return true;
  if (process.env.COPIE_NOTION === '0') return false;
  return (reglages || {}).copie !== false;
};

/** L'organisation lit-elle dans le cœur (jamais dans les bases Notion Liste et Relances) ? Oui dès que le cœur est branché. */
export const lectureCoeur = () => (imposeLecture !== null ? imposeLecture : impose === false ? true : pont());

/** Les écritures vers Notion sont-elles coupées ? = copie éteinte ET cœur branché (temps 2). Sans cœur, Notion reste la source. */
export const sansNotion = () => (impose === false ? true : impose === true ? false : !copieNotion() && pont());

export const COUPEE = 'copie Notion coupée (RET3)';
export const LECTURE = 'organisation lue dans le cœur (RET3) : Notion n’est plus relu';
