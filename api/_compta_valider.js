// Lots valider-lecture-2 et valider-clic-1 (étape 48) : /api/home?op=valider-annee&e=<lmnp ou société>&an=<année>. GET : ce que l'écran « Valider l'année » montre,
// calculé à la lecture (compta/preuves/valider-annee.js), jamais écrit en base. POST : validation, api/_compta_valider_ecrire.js. Ordre des contrôles : fiche de gel ; journal
// absent ou en erreur ; clés d'un même calcul ; grand livre ; sources changées. Journal du serveur : entité, année, état et nombres seulement.
import { createRequire } from 'node:module';
import { CLES } from './_compta_journal_lmnp.js';
import { CLE_RECHERCHE } from './_compta_recherche.js';
import { jourParis } from './_compta_veille.js';
import { depotSupabase } from './_pieces.js';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { lireLmnp, MESSAGES as DU_GRAND_LIVRE, recalculer } from './_compta_grand_livre.js';
import { grandLivre, grandLivreEntite } from '../compta/faits/grand-livre.js';
import { etatGel } from '../compta/preuves/journal-fige.js';
import { etatGelLmnp, memesEcritures } from '../compta/preuves/journal-fige-lmnp.js';
import { VERSION_JOURNAL } from '../compta/faits/journal.js';
import { empreinteReglagesSociete } from '../compta/preuves/reglages-societe.js';
import { jugerJournal } from '../compta/preuves/journal-validable.js';
import { rechercheRangee } from '../compta/preuves/sans-justificatif-liste.js';
import { choixLus, controlesLus, controlesSociete, lectureValider } from '../compta/preuves/valider-annee.js';
import { CLE_CONTROLE, CLE_CONTROLE_SOCIETE, controleLe } from '../compta/preuves/controle-complet.js';

const req = createRequire(import.meta.url), LMNP = 'LMNP';
export const ENTITES = /** @type {Record<string, any>} */ (req('../config/journal-entites.json').entites), JUGE = req('../config/pieces-juge.json');
export const MESSAGES = /** @type {Record<string, string>} */ ({ ...DU_GRAND_LIVRE, 'journal-valide-illisible': 'Le journal validé de cette année est illisible ou a été modifié.', 'journal-valide-different': 'Le journal gardé n’est plus le journal validé.' });
const refus = (/** @type {string} */ code) => ({ code });

/** location meublée : lit tout (une lecture ratée lève), puis rend la fonction qui conclut @param {number} an @param {any} o @param {Date} maintenant */
export async function meuble(an, o, maintenant) {
  const depot = o.depot || depotSupabase(), faits = o.faits || depot.faits || creerFaits(stockageQgEtat());
  const [lus, gel] = await Promise.all([lireLmnp(an, { ...o, depot, faits }, { comparaison: CLES(an)[1], recherche: CLE_RECHERCHE + an, controle: CLE_CONTROLE(an) }), etatGelLmnp(faits, an)]);
  return Object.assign(() => conclureMeuble(an, lus, gel, maintenant, o.reglages), { lus, gel });
}
/** @param {number} an @param {any} lus @param {any} gel @param {Date} maintenant @param {any} [reglages] ceux du juge, remplacés par les tests */
function conclureMeuble(an, lus, gel, maintenant, reglages) {
  const { journal: v, cases, comparaison } = lus;
  if (gel.etat === 'erreur') return refus('journal-valide-illisible');
  if (gel.etat === 'ok') {
    if (!memesEcritures(an, gel, v)) return refus('journal-valide-different');
    const g = grandLivre(gel.valide, an);
    return g.code ? refus(g.code) : lectureValider({ entite: LMNP, an, gl: g, valide_le: jourParis(new Date(gel.fiche.le)), papiers: gel.fiche.papiers ?? null }); // ceux de la fiche, jamais recomptés
  }
  if (!v || v.erreur) return refus(grandLivre(v, an).code);
  if (!v.calcul || !cases || cases.calcul !== v.calcul || (comparaison && comparaison.calcul !== v.calcul)) return refus('a-recalculer');
  const gl = grandLivre(v, an);
  if (gl.code) return refus(gl.code);
  if (recalculer(lus)) return lectureValider({ entite: LMNP, an, gl, perime: true });
  // à jour : trace du dernier calcul complet de ce même journal, d'aujourd'hui ou d'hier (lot valider-fraicheur-1) ; sinon non fourni, et jugerJournal en fait une raison
  const controle_le = controleLe(lus.controle, { an, calcul: v.calcul, maintenant, jourDe: jourParis });
  const recherche = rechercheRangee(lus.recherche, JUGE)?.resultat ?? null; // rangée avec sa date, que le contrôle du résultat refuse
  const jugement = jugerJournal({ entite: LMNP, an, jour: jourParis(maintenant), a_jour: /** @type {any} */ (controle_le ? true : undefined), journal: v, comparaison: comparaison ?? undefined, recherche }, reglages);
  const r = lectureValider({ entite: LMNP, an, gl, jugement, rechercheLue: recherche !== null, controle_le, controles: controlesLus(v, comparaison, an), choix: choixLus(v) });
  return r.etat === 'pret' ? { ...r, calcul: v.calcul } : r; // ce que le clic doit renvoyer : le journal affiché, pas un autre
}

/** société : même découpe ; dernières clés de classement et de relevés sans leur contenu @param {string} E @param {number} an @param {any} o @param {Date} maintenant */
export async function societe(E, an, o, maintenant) {
  const faits = o.faits || creerFaits(stockageQgEtat()), e = E.toLowerCase(), k = CLE_CONTROLE_SOCIETE(E, an);
  const plus = Promise.all([faits.cleActive(`classement-${e}`, an), faits.cleActive(`releves-${e}`, an), faits.lire([k])]).then((l) => ({ l, x: null }), (x) => ({ l: /** @type {any[]} */ ([null, null, new Map()]), x }));
  const jeu = faits.jeuActifDate(`journal-${e}`, an).then((/** @type {any} */ a) => ({ a, x: null }), (/** @type {any} */ y) => ({ a: null, x: y }));
  const [{ a: actif, x: panne }, gel] = await Promise.all([jeu, etatGel(faits, E, an)]), { l: [classement, releves, trace], x } = await plus;
  if (panne && gel.etat !== 'erreur') throw panne; // jeu validé absent : dit par la fiche, pas « la base ne répond pas »
  if (x && gel.etat === 'absente') throw x; // année validée : ces lectures ne servent pas, leur panne non plus
  return Object.assign(() => conclureSociete(E, an, actif, gel, maintenant, { classement, releves }, trace.get(k), o.reglages || empreinteReglagesSociete), { actif, gel });
}
/** empreinte du jeu affiché, fin de sa clé : ce que le clic renvoie @param {string} cle */
export const calculDe = (cle) => cle.slice(cle.lastIndexOf(':') + 1);
/** lot valider-societe-1 : « perime » = une source comparée ou la version du journal a changé ; sans source ni jeu actif, rien à comparer : « muet », la trace ne vaut pas @param {any} v @param {Record<string, string | null>} actives */
function sourcesSociete(v, actives) {
  const s = v.sources || {}, etats = Object.entries(actives).map(([k, cle]) => (s[k] === undefined || (s[k] ?? null) !== cle ? 'perime' : cle === null ? 'muet' : 'egal'));
  return v.version_code !== VERSION_JOURNAL || etats.includes('perime') ? 'perime' : etats.includes('muet') ? 'muet' : 'egal';
}
/** @param {string} E @param {number} an @param {any} actif @param {any} gel @param {Date} maintenant @param {Record<string, string | null>} actives clés des jeux actifs @param {any} trace @param {(E: string) => string} reglages */
function conclureSociete(E, an, actif, gel, maintenant, actives, trace, reglages) {
  if (gel.etat === 'erreur') return refus('journal-valide-illisible');
  if (gel.etat === 'ok' && (!actif || actif.cle !== gel.fiche.cle)) return refus('journal-valide-different');
  const gl = grandLivreEntite(actif, an, E, { cfg: ENTITES[E], gel });
  if (gl.code) return refus(gl.code);
  if (gel.etat === 'ok') return lectureValider({ entite: E, an, gl, valide_le: jourParis(new Date(gel.fiche.le)), papiers: gel.fiche.papiers ?? null });
  const sources = sourcesSociete(actif.valeur, actives);
  if (sources === 'perime') return lectureValider({ entite: E, an, gl, perime: true });
  const controle_le = sources === 'egal' && trace && trace.reglages === reglages(E) ? controleLe(trace, { an, calcul: actif.cle, maintenant, jourDe: jourParis }) : null;
  const jugement = jugerJournal({ entite: E, an, jour: jourParis(maintenant), a_jour: /** @type {any} */ (controle_le ? true : undefined), journal: actif.valeur });
  const r = lectureValider({ entite: E, an, gl, jugement, controle_le, controles: controlesSociete(actif.valeur, an) });
  return r.etat === 'pret' ? { ...r, calcul: calculDe(actif.cle) } : r;
}

/** @param {any} requete @param {any} res
 * @param {{ send: (res: any, statut: number, corps: any) => any, guard: (req: any, res: any) => boolean, isLoggedIn?: (req: any) => boolean, depot?: any, faits?: any, stockage?: any, porte?: () => Promise<any>, maintenant?: Date }} d depot, faits, stockage, porte, maintenant : remplacés par les tests */
export async function opValider(requete, res, { send, guard, isLoggedIn, maintenant = new Date(), ...o }) {
  if (requete.method === 'POST') return (await import('./_compta_valider_ecrire.js')).enregistrer(requete, res, { send, isLoggedIn, maintenant, ...o });
  if (!guard(requete, res)) return undefined;
  if (requete.method !== 'GET') return send(res, 405, { error: 'methode', message: 'GET ou POST seulement' });
  const q = new URL(requete.url, 'http://x').searchParams, entites = q.getAll('e'), annees = q.getAll('an'), E = entites.length === 1 ? entites[0].toUpperCase() : '';
  if (E !== LMNP && !(E && Object.hasOwn(ENTITES, E))) return send(res, 400, { error: 'entite', message: 'Entité inconnue' });
  const an = annees.length === 1 && /^20\d\d$/.test(annees[0]) ? Number(annees[0]) : null;
  if (!an) return send(res, 400, { error: 'annee', message: 'Année illisible' });
  /** @type {() => any} */ let conclure;
  try { conclure = await (E === LMNP ? meuble(an, o, maintenant) : societe(E, an, o, maintenant)); } catch { console.warn('valider-annee', E, an, 'lecture-ratee'); return send(res, 503, { error: 'base', message: 'La base ne répond pas, réessayez.' }); }
  /** @type {any} */ let r;
  try { r = conclure(); } catch { console.warn('valider-annee', E, an, 'calcul-rate'); return send(res, 500, { error: 'calcul', message: 'L’appli n’a pas pu lire ce journal.' }); } // jamais « la base » pour une faute de l'appli
  if (r.code) { console.log('valider-annee', E, an, r.code); return send(res, 409, { code: r.code, message: MESSAGES[r.code] }); }
  console.log('valider-annee', E, an, r.etat, r.groupes.reduce((/** @type {number} */ s, /** @type {any} */ g) => s + g.points, 0), r.lignes ? r.lignes.total : '-');
  return send(res, 200, r);
}
