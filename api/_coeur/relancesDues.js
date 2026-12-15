// Refonte agenda (lot 1a) — REL6 : le jour dû, et seulement si la recherche de la réponse (REL1, api/_fermeture.js) n'a rien
// trouvé de sûr, le brouillon de relance est préparé seul dans Outlook (api/_coeur/relanceBrouillon.js : police réglée,
// jamais envoyé). Doute = une question « Tu as déjà reçu A de X ? » ouverte sur l'attente → pas de brouillon tant qu'elle est
// ouverte ; « Non » à cette question → le brouillon de CETTE attente, tout de suite (et d'aucune autre : raté R3).
// Sources : cahier des charges agenda REL6 (G37, R2, R3) ; spécifications § 4.3 et § 4.10 ; spec technique § 4 ; plan de
// tests REL6. Test : tests/relances-brouillon.test.js (20 attentes inventées sur 10 jours simulés, faux Outlook).
//
// Règles (pures, relancesAPreparer) : attente ouverte (pas une échéance), relance due (prochaine ≤ aujourd'hui), vue par REL1
// aujourd'hui (verifiees), aucune question de doute ouverte dessus, moins de 2 relances déjà faites (REL7 : après 2, la question
// « Tu l'appelles ? », jamais de 3e brouillon), pas déjà de brouillon pour cette échéance (qg_etat CLE + id : { prochaine }).
// Quand l’utilisateur envoie la relance, le tri des mails la compte (prochaine change) : le cycle suivant aura son brouillon.
// DON2 (spec § 4.3, api/_coeur/inventaireDocs.js) : inventaire des documents de plus de 48 h, ou de date inconnue → brouillon
// quand même, avec « Documents non vérifiés depuis … » gardé dans l'état (montré par la fiche de l'attente et J'attends).
// NON COUVERT : une attente de la base sans copie Notion n'est pas vue par REL1 (passerAttentes lit Notion) : pas de brouillon
// seul, le bouton « Préparer la relance » reste ; le mot « [plus utile] » sur un brouillon d'une attente fermée (spec É3).

import { attenteDeClaude } from './technique.js'; // C157 : le travail de Claude n'a ni brouillon ni question
import { RELANCES_AVANT_DECISION } from './regles.js';
import { etatDocuments, lireEtatDocuments } from './inventaireDocs.js';
import { ajouterJours } from './dates.js';
import { RE_REPERES_MOI } from '../_config.js';

export const CLE = 'relance-brouillon:';

export const relanceDue = (r, aujourdhui) => !!(r && r.statut === 'ouverte' && r.genre !== 'echeance' && r.prochaine && r.prochaine <= aujourdhui);
// C119 : la question « À qui envoyer la relance … ? » (attente sans adresse) compte comme un doute : pas de brouillon retenté,
// pas comptée dans T5 (MES2) tant qu'elle est ouverte.
export const TYPE_ADRESSE = 'adresse_relance';
const DOUTES = new Set(['fermer_relance', TYPE_ADRESSE]);
export const doutesOuverts = (questions) => new Set((questions || []).filter((q) => q.statut === 'ouverte' && q.action && DOUTES.has(q.action.type)).map((q) => String(q.action.relance)));
const dejaPrete = (r, prepares) => !!(prepares && prepares[r.id] && prepares[r.id].prochaine === r.prochaine);

/** @param {{ relances: any[], aujourdhui: string, verifiees: Set<string>, questions?: any[], prepares?: Record<string, any> }} o */
export function relancesAPreparer({ relances, aujourdhui, verifiees, questions = [], prepares = {} }) {
  const doutes = doutesOuverts(questions);
  return (relances || []).filter((r) => relanceDue(r, aujourdhui) && !attenteDeClaude(r) && (r.nb_relances || 0) < RELANCES_AVANT_DECISION
    && verifiees.has(String(r.id)) && !doutes.has(String(r.id)) && !dejaPrete(r, prepares));
}

// inventaireDu null (date illisible) = périmé (DON2 : âge inconnu, jamais compté à jour) ; maintenant = AAAA-MM-JJ ou ISO.
export const avertissementDe = (inventaireDu, maintenant) => etatDocuments(inventaireDu, maintenant).texte;

async function outils({ at, preparer }) {
  const prep = preparer || (await import('./relanceBrouillon.js')).preparerRelance;
  const jeton = at !== undefined ? at : await (await import('../_tri.js')).jetonServeur().catch(() => null);
  return { prep, jeton };
}

// Un brouillon pour une attente ; l'état garde l'échéance (pas deux brouillons pour la même) et le lien. Le bouton « Préparer
// la relance » passe aussi par ici (relecture G1) : un brouillon fait à la main n'est pas refait par le passage seul.
/** @param {any} c @param {any} r @param {{ prep: Function, jeton: any, aujourdhui: string, avertissement?: string|null, par: string }} o
 * @returns {Promise<{ ok: boolean, message?: string, lien?: string|null }>} */
export async function preparerUne(c, r, { prep, jeton, aujourdhui, avertissement = null, par }) {
  const b = await prep(jeton, r);
  if (!b || !b.ok) return { ok: false, message: (b && b.message) || 'Brouillon impossible', ...(b && b.sansAdresse ? { sansAdresse: true } : {}) };
  await c.base.etatEcrire(CLE + r.id, { prochaine: r.prochaine, le: aujourdhui, brouillon: b.id || null, lien: b.lien || null, par, avertissement });
  if (c.commenter) await c.commenter('qg_relances', r.id, par === 'bouton' ? 'Relance préparée en brouillon dans Outlook' : 'Relance préparée seule en brouillon dans Outlook').catch(() => {});
  return { ok: true, lien: b.lien || null };
}

// DON2 (relecture M2) : bouton « Préparer la relance » et « Non » à un doute portent la même mention que le passage seul ;
// la date de l'inventaire est lue une seule fois par geste (lireEtat remplaçable pour les tests).
/** @param {any} c @param {any} r @param {{ prep: Function, jeton: any, aujourdhui: string, par: string, lireEtat?: Function }} o */
export async function preparerAvecMention(c, r, { prep, jeton, aujourdhui, par, lireEtat = lireEtatDocuments }) {
  const docs = await lireEtat().catch(() => etatDocuments(null));
  return preparerUne(c, r, { prep, jeton, aujourdhui, avertissement: docs.texte, par });
}

// Passage seul (après REL1, api/_fermeture.js passerAttentes) : verifiees = ids (base) des attentes vues par REL1 aujourd'hui.
/** @param {any} c @param {{ aujourdhui: string, verifiees: Set<string>, at?: any, preparer?: Function, inventaireDu?: string|null, maintenant?: string, max?: number, finA?: number }} o */
export async function preparerRelancesDues(c, { aujourdhui, verifiees, at, preparer, inventaireDu = null, maintenant = aujourdhui, max = 6, finA = Infinity }) {
  const [relances, questions, prepares] = await Promise.all([c.base.lire('qg_relances', { statut: 'ouverte' }), c.base.lire('qg_questions', { statut: 'ouverte' }), c.base.etats(CLE)]);
  const liste = relancesAPreparer({ relances, aujourdhui, verifiees, questions, prepares }).slice(0, max);
  const bilan = { prepares: /** @type {string[]} */ ([]), echecs: /** @type {string[]} */ ([]), questions: /** @type {string[]} */ ([]) };
  if (!liste.length) return bilan;
  const { prep, jeton } = await outils({ at, preparer });
  if (!jeton) return { ...bilan, echecs: liste.map((r) => r.objet), message: 'Outlook ne répond pas : brouillons au prochain passage' };
  const avertissement = avertissementDe(inventaireDu, maintenant);
  for (const r of liste) {
    if (Date.now() > finA) break;
    /** @type {any} */
    const x = await preparerUne(c, r, { prep, jeton, aujourdhui, avertissement, par: 'seul' }).catch((e) => ({ ok: false, message: e.message }));
    (x.ok ? bilan.prepares : bilan.echecs).push(r.objet);
    if (x.sansAdresse && (await questionAdresse(c, r).catch((e) => { console.warn('question adresse', e.message); return null; }))) bilan.questions.push(r.objet);
  }
  return bilan;
}

// « Non » à la question de doute (spec § 4.10) : le brouillon de cette attente seulement, si elle est due ; sinon il viendra
// seul le jour dû (la question n'est plus ouverte). Jamais pour une autre attente.
/** @param {any} c @param {string} id @param {{ aujourdhui: string, at?: any, preparer?: Function, lireEtat?: Function }} o */
export async function brouillonApresNon(c, id, { aujourdhui, at, preparer, lireEtat = lireEtatDocuments }) {
  const r = await c.base.un('qg_relances', 'id', id);
  if (!relanceDue(r, aujourdhui)) return { ok: true, message: null };
  if ((r.nb_relances || 0) >= RELANCES_AVANT_DECISION) return { ok: true, message: null }; // REL7 : jamais de 3e brouillon
  if (dejaPrete(r, await c.base.etats(CLE))) return { ok: true, message: 'Relance déjà prête dans tes brouillons Outlook' };
  const { prep, jeton } = await outils({ at, preparer });
  if (!jeton) return { ok: false, message: 'Noté. Outlook ne répond pas : la relance sera préparée au prochain passage' };
  const x = await preparerAvecMention(c, r, { prep, jeton, aujourdhui, par: 'non', lireEtat }).catch((e) => ({ ok: false, message: e.message, lien: null }));
  return x.ok ? { ok: true, lien: x.lien, message: 'Noté. Relance prête dans tes brouillons Outlook' } : { ok: false, message: `Noté. ${x.message}` };
}

// ---------- C119 : attente sans adresse (ni conversation, ni adresse dans le contact) ----------
// Avant : REL6 échouait chaque jour en silence (« Pas d'adresse ») et T5 la comptait « non préparée » chaque nuit. Une question
// par échéance, par le guichet (QUE1 une à la fois, QUE5 5 par jour ; clé = attente + échéance : jamais deux fois).
// Oui = « Je m'en occupe » : tâche du jour « Relancer : … » et l'attente est close (rien de supprimé) ; Non = « Plus tard » :
// échéance + 7 jours (la question revient alors une fois) ; réponse donnée à Claude avec une adresse mail = contact noté, le
// brouillon vient au passage suivant.
/** @param {any} c cœur @param {any} r attente */
export async function questionAdresse(c, r) {
  if (!c || !c.poserQuestion) return null;
  const objet = String(r.objet || 'Sans objet').replace(/\s+/g, ' ').trim().slice(0, 80);
  const { question } = await c.poserQuestion({ cle: `adresse-relance:${r.id}:${r.prochaine || ''}`, texte: `À qui envoyer la relance « ${objet} » ?`,
    source: 'relance', objet, echeance: r.prochaine || null, action: { type: TYPE_ADRESSE, relance: r.id, objet, prochaine: r.prochaine || null } });
  return question || null;
}
export const ADRESSE_MAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
/** Réponse à la question « À qui envoyer… ? » (aussi « pas claire » = Non, guichet.pasClaire). Attente déjà close = rien (F2).
 * @param {{ relance: (id: string) => Promise<any>, changerRelance: Function, fermerRelance: Function, reporterRelance: Function, creerTache: Function, aujourdhui: () => string }} k @param {any} action @param {string} choix */
export async function repondreAdresse(k, action, choix) {
  const rel = await k.relance(action.relance);
  if (!rel || rel.statut !== 'ouverte') return { rien: true };
  const mail = String(choix || '').match(ADRESSE_MAIL);
  if (mail && RE_REPERES_MOI.test(mail[0])) throw new Error('c’est ta propre adresse : donne celle de la personne à relancer'); // F5
  if (mail) {
    const a = mail[0];
    return k.changerRelance(action.relance, (r) => ({ destinataires: [...new Set([...(r.destinataires || []), a])], contact: ADRESSE_MAIL.test(String(r.contact || '')) ? r.contact : String(r.contact || '').trim() ? `${String(r.contact).trim()} <${a}>` : a }), 'adresse');
  }
  if (/^(Oui|Je m.en occupe)$/i.test(String(choix || '').trim())) {
    const t = await k.creerTache({ titre: `Relancer : ${action.objet || 'attente'}`.slice(0, 120), date: k.aujourdhui(), source: 'decision', source_id: `adresse:${action.relance}:${action.prochaine || ''}`, forcer: true });
    return { ...(await k.fermerRelance(action.relance, 'tache', null, { dominos: false })), tache: t && t.tache }; // C121 : la tâche « Relancer » qui la remplace n'est pas rangée
  }
  const res = await k.reporterRelance(action.relance, ajouterJours(k.aujourdhui(), 7));
  await (await import('./miroir.js')).copierRelance(res && res.relance, 'reportee').catch(() => null); // F4 : la date reportée recopiée
  return res;
}
