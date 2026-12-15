// Cœur de Mon QG — regroupement des tâches ressemblantes (TAC3, TAC9 ; spec § 4.7 et § 4.10 ; spec technique § 6).
// Au passage du soir (entretien de la liste) : chaque paire de tâches ouvertes est comparée (texte.js, sans IA).
//  - ressemblance ≥ 0,9 (SEUIL_MEME) et mêmes numéros / lettres isolées : même tâche, réunies tout de suite (la plus
//    ancienne est gardée) ; numéros ou lettres différents (« loyer 1 » / « loyer 2 », « SCI A » / « SCI B ») : jamais
//    réunies sans le juge (relecture G1, 08/12/2026) ; mêmes mots sans les nombres, dates et lettres isolées : deux choses
//    différentes, ni juge ni question (cahier TAC9, C85 : texte.js autreMarque) ;
//  - de 0,5 à 0,9 : le juge (juge.js, inchangé) tranche s'il est sûr à 90 % ; s'il hésite (avis « doute » donné), UNE question
//    par paire, rang 4 de la file (spec § 4.5), posée par le guichet ; QUESTIONS_SOIR au plus par passage, le reste au suivant ;
//  - moins de 0,5 : deux tâches ; avec un nom propre commun (règle du 03/12 gardée), le juge passe d'abord, comme ci-dessus.
// Jamais de question sans avis du juge (relecture G2) : appels épuisés, juge en panne ou sans réponse → rien, on retente au
// passage suivant. Une paire déjà jugée ou déjà demandée (clé « juge: » ou clé de la question) ne revient jamais.
import { serieDe } from './series.js';
import { avisDonne } from './juge.js';
import { similariteComparee, nomPropreCommun, marquesEgales, autreMarque, SEUIL_MEME, SEUIL_DOUTE } from './texte.js';

export const RANG_REGROUPEMENT = 4;
export const QUESTIONS_SOIR = 3;
const court = (s, n = 50) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const cleDe = (a, b) => [a, b].sort().join(':');

// Paires à regarder, de la plus ressemblante à la moins : { garder (la plus ancienne), retirer, score }.
/** @param {any[]} ouvertes */
export function pairesRessemblantes(ouvertes) {
  const l = [...(ouvertes || [])].sort((a, b) => String(a.cree_le || '').localeCompare(String(b.cree_le || '')));
  const out = [];
  for (let i = 1; i < l.length; i++) {
    for (let j = 0; j < i; j++) {
      if (autreMarque(l[i].titre, l[j].titre)) continue; // C85 : « loyer 1 » / « loyer 2 » : deux choses, ni juge ni question
      const score = similariteComparee(l[i].titre, l[j].titre); // C85 : heures et dates sous leur forme commune
      if (score >= SEUIL_DOUTE || nomPropreCommun(l[i].titre, l[j].titre)) out.push({ garder: l[j], retirer: l[i], score });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// Texte de la question (spec § 4.10 : « Ces deux tâches sont la même chose : … et … ? », 20 mots au plus).
/** @param {string} a @param {string} b */
export const texteRegroupement = (a, b) => `Ces deux tâches sont la même chose : « ${court(a, 40)} » et « ${court(b, 40)} » ?`;

/**
 * @param {{ base: any, juge: Function, poserQuestion: Function, reunirTaches: Function, trace: Function, aujourdhui: () => string }} k
 * @param {{ max?: number, questionsMax?: number }} [o]
 */
export async function regrouperTaches(k, { max = 20, questionsMax = QUESTIONS_SOIR } = {}) {
  const bilan = { reunies: /** @type {string[]} */ ([]), questions: 0, jugees: 0, reportees: 0 };
  // C148 : les listes refaites chaque nuit ont leur propre règle (series.js) : jamais réunies avec une autre tâche
  const ouvertes = (await k.base.lire('qg_taches', { statut: 'ouverte' })).filter((/** @type {any} */ t) => !(t.source === 'garde' && serieDe(t.source_id)));
  const vus = await k.base.etats('juge:').catch(() => ({}));
  const noter = (/** @type {string} */ a, /** @type {string} */ b, /** @type {string} */ verdict) => k.base.etatEcrire('juge:' + cleDe(a, b), { verdict, le: k.aujourdhui() }).catch(() => {});
  const retirees = new Set();
  for (const p of pairesRessemblantes(ouvertes)) {
    const g = p.garder, t = p.retirer, deja = vus[cleDe(t.id, g.id)];
    if (retirees.has(g.id) || retirees.has(t.id)) continue;
    if (deja && deja.verdict !== 'a-poser') continue;
    // C153 : deux mails différents ne sont jamais réunis sur la seule ressemblance des titres : le juge lit les deux détails
    const deuxMails = /^outlook:/.test(String(g.source_id || '')) && /^outlook:/.test(String(t.source_id || '')) && g.source_id !== t.source_id;
    const meme = !deuxMails && p.score >= SEUIL_MEME && marquesEgales(g.titre, t.titre);
    let verdict = meme ? 'meme' : 'doute', raison = meme ? 'ressemblance de 90 % ou plus' : '';
    if (!meme && !deja) { // « a-poser » : le juge a déjà hésité, la question attend seulement sa place
      if (bilan.jugees >= max) { bilan.reportees++; continue; }
      bilan.jugees++;
      const j = /** @type {any} */ (await Promise.resolve().then(() => k.juge(t, g, { genre: 'tache' })).catch(() => null));
      if (!avisDonne(j)) { bilan.reportees++; continue; } // juge en panne ou sans réponse : on retente au passage suivant
      verdict = j.verdict; raison = j.raison || '';
    }
    if (verdict === 'different') { await noter(t.id, g.id, 'different'); continue; }
    if (verdict === 'meme') {
      await k.reunirTaches(g.id, t.id);
      await k.trace('qg_taches', t.id, 'doublon-auto', null, { avec: g.id, raison });
      retirees.add(t.id);
      bilan.reunies.push(`${t.titre} → ${g.titre}`);
      continue;
    }
    // doute du juge : la question, dans la limite du soir (les autres attendent leur tour, sans repasser au juge)
    if (bilan.questions >= questionsMax) { if (!deja) await noter(t.id, g.id, 'a-poser'); bilan.reportees++; continue; }
    // la question d'abord, la note ensuite (une question ratée est reposée au passage suivant)
    try {
      const { nouvelle } = await k.poserQuestion({
        cle: `reunir:${cleDe(t.id, g.id)}`,
        texte: texteRegroupement(g.titre, t.titre),
        action: { type: 'reunir_taches', garder: g.id, retirer: t.id },
        source: 'regroupement',
        contexte: { titre: court(t.titre), sous: `Même chose que « ${court(g.titre)} » ? (Oui = réunies en une)`, rang: RANG_REGROUPEMENT }
      });
      if (nouvelle) bilan.questions++;
      await noter(t.id, g.id, 'doute');
    } catch (e) { console.warn('regroupement', /** @type {any} */ (e).message); }
  }
  return bilan;
}
