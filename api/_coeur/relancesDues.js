// REL6 (C193, consigne de l'utilisateur du 22/12/2026) : AUCUN brouillon de mail préparé seul. Une relance due est une carte de la
// journée (« à relancer », regles.js maJournee) ; son brouillon Outlook (api/_coeur/relanceBrouillon.js : police réglée, jamais
// envoyé) n'est fait que par le bouton « Préparer la relance ». Avant : préparé par le passage, et après « Non » à un doute.
// Ici : la marque du brouillon (qg_etat CLE + id : { prochaine }, un seul état par échéance), le bouton, et la question
// « À qui envoyer la relance … ? » (C119) du passage. Tests : tests/relance-sans-brouillon.test.js (bloquant), c119-nuit-adresse.
// DON2 (spec § 4.3, api/_coeur/inventaireDocs.js) : inventaire des documents de plus de 48 h, ou de date inconnue → brouillon
// quand même, avec « Documents non vérifiés depuis … » gardé dans l'état (montré par la fiche de l'attente et J'attends).

import { attenteDeClaude } from './technique.js'; // C157 : le travail de Claude n'a ni brouillon ni question
import { RELANCES_AVANT_DECISION } from './regles.js';
import { etatDocuments, lireEtatDocuments } from './inventaireDocs.js';
import { ajouterJours } from './dates.js';
import { sansAdresse } from './relanceBrouillon.js';
import { RE_REPERES_MOI } from '../_config.js';

export const CLE = 'relance-brouillon:';

export const relanceDue = (r, aujourdhui) => !!(r && r.statut === 'ouverte' && r.genre !== 'echeance' && r.prochaine && r.prochaine <= aujourdhui);
export const TYPE_ADRESSE = 'adresse_relance';
const DOUTES = new Set(['fermer_relance', TYPE_ADRESSE]);
export const doutesOuverts = (questions) => new Set((questions || []).filter((q) => q.statut === 'ouverte' && q.action && DOUTES.has(q.action.type)).map((q) => String(q.action.relance)));

/** Relances dues, vues par REL1 aujourd'hui, sans adresse ni conversation, sans question ouverte, moins de 2 relances (REL7).
 * @param {{ relances: any[], aujourdhui: string, verifiees: Set<string>, questions?: any[] }} o */
export function relancesSansAdresse({ relances, aujourdhui, verifiees, questions = [] }) {
  const doutes = doutesOuverts(questions);
  return (relances || []).filter((r) => relanceDue(r, aujourdhui) && !attenteDeClaude(r) && (r.nb_relances || 0) < RELANCES_AVANT_DECISION
    && verifiees.has(String(r.id)) && !doutes.has(String(r.id)) && sansAdresse(r));
}

// Un brouillon pour une attente ; l'état garde l'échéance (pas deux brouillons pour la même) et le lien. Appelé
// seulement par preparerAvecMention (bouton « Préparer la relance »).
/** @param {any} c @param {any} r @param {{ prep: Function, jeton: any, aujourdhui: string, avertissement?: string|null, par: string }} o
 * @returns {Promise<{ ok: boolean, message?: string, lien?: string|null }>} */
export async function preparerUne(c, r, { prep, jeton, aujourdhui, avertissement = null, par }) {
  const b = await prep(jeton, r);
  if (!b || !b.ok) return { ok: false, message: (b && b.message) || 'Brouillon impossible', ...(b && b.sansAdresse ? { sansAdresse: true } : {}) };
  await c.base.etatEcrire(CLE + r.id, { prochaine: r.prochaine, le: aujourdhui, brouillon: b.id || null, lien: b.lien || null, par, avertissement });
  if (c.commenter) await c.commenter('qg_relances', r.id, 'Relance préparée en brouillon dans Outlook').catch(() => {});
  return { ok: true, lien: b.lien || null };
}

// DON2 (relecture M2) : bouton « Préparer la relance » avec la mention des documents non vérifiés ; la date de l'inventaire est lue une seule fois par geste (lireEtat remplaçable pour les tests).
/** @param {any} c @param {any} r @param {{ prep: Function, jeton: any, aujourdhui: string, par: string, lireEtat?: Function }} o */
export async function preparerAvecMention(c, r, { prep, jeton, aujourdhui, par, lireEtat = lireEtatDocuments }) {
  const docs = await lireEtat().catch(() => etatDocuments(null));
  return preparerUne(c, r, { prep, jeton, aujourdhui, avertissement: docs.texte, par });
}

// Passage (après REL1, api/_fermeture.js passerAttentes) : seulement la question d'adresse, jamais d'appel à Outlook ni de brouillon.
/** @param {any} c @param {{ aujourdhui: string, verifiees: Set<string>, max?: number }} o verifiees = ids (base) des attentes vues par REL1 aujourd'hui */
export async function demanderAdresses(c, { aujourdhui, verifiees, max = 6 }) {
  const [relances, questions] = await Promise.all([c.base.lire('qg_relances', { statut: 'ouverte' }), c.base.lire('qg_questions', { statut: 'ouverte' })]);
  const bilan = { questions: /** @type {string[]} */ ([]), echecs: /** @type {string[]} */ ([]) };
  for (const r of relancesSansAdresse({ relances, aujourdhui, verifiees, questions })) {
    if (bilan.questions.length + bilan.echecs.length >= max) break;
    try { if (await questionAdresse(c, r)) bilan.questions.push(r.objet); }
    catch (e) { console.warn('question adresse', e.message); bilan.echecs.push(r.objet); }
  }
  return bilan;
}

// ---------- C119 : attente sans adresse (ni conversation, ni adresse dans le contact) ----------
// Une question par échéance, par le guichet (QUE1 une à la fois, QUE5 5 par jour ; clé = attente + échéance : jamais deux fois).
// Oui = « Je m'en occupe » : tâche du jour « Relancer : … » et l'attente est close (rien de supprimé) ; Non = « Plus tard » :
// échéance + 7 jours (la question revient alors une fois) ; réponse donnée à Claude avec une adresse mail = contact noté, le
// bouton « Préparer la relance » marche alors.
/** @param {any} c cœur @param {any} r attente */
export async function questionAdresse(c, r) {
  if (!c || !c.poserQuestion) return null;
  const objet = String(r.objet || 'Sans objet').replace(/\s+/g, ' ').trim().slice(0, 80);
  const { question, nouvelle } = await c.poserQuestion({ cle: `adresse-relance:${r.id}:${r.prochaine || ''}`, texte: `À qui envoyer la relance « ${objet} » ?`,
    source: 'relance', objet, echeance: r.prochaine || null, action: { type: TYPE_ADRESSE, relance: r.id, objet, prochaine: r.prochaine || null } });
  return nouvelle ? question : null; // déjà demandée pour cette échéance : rien de neuf, la place va à une autre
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
