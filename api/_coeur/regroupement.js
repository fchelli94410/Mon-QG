// Cœur de Mon QG — regroupement des tâches ressemblantes (TAC3, TAC9 ; spec § 4.7 et § 4.10 ; spec technique § 6).
// Au passage du soir (entretien de la liste) : chaque paire de tâches ouvertes est comparée (texte.js, sans IA).
//  - ressemblance ≥ 0,9 (SEUIL_MEME) et mêmes numéros / lettres isolées : même tâche, réunies tout de suite (la plus
//    ancienne est gardée) ; numéros ou lettres différents (« loyer 1 » / « loyer 2 », « SCI A » / « SCI B ») : jamais
//    réunies sans le juge (relecture G1, 08/12/2026), ni par un juge sûr : au mieux une question (cahier TAC9, C85) ;
//  - de 0,5 à 0,9 : le juge (juge.js, inchangé) tranche s'il est sûr à 90 % ; s'il hésite (avis « doute » donné), UNE question
//    par paire, rang 4 de la file (spec § 4.5), posée par le guichet ; QUESTIONS_SOIR au plus par passage, le reste au suivant ;
//  - moins de 0,5 : deux tâches ; avec un nom propre commun (règle du 03/12 gardée), le juge passe d'abord, comme ci-dessus.
// Jamais de question sans avis du juge (relecture G2) : appels épuisés, juge en panne ou sans réponse → rien, on retente au
// passage suivant. Une paire déjà jugée ou déjà demandée (clé « juge: » ou clé de la question) ne revient jamais.
import { similarite, nomPropreCommun, marquesDifferentes, SEUIL_MEME, SEUIL_DOUTE } from './texte.js';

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
      const score = similarite(l[i].titre, l[j].titre);
      if (score >= SEUIL_DOUTE || nomPropreCommun(l[i].titre, l[j].titre)) out.push({ garder: l[j], retirer: l[i], score });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// Texte de la question (spec § 4.10 : « Ces deux tâches sont la même chose : … et … ? », 20 mots au plus).
/** @param {string} a @param {string} b */
export const texteRegroupement = (a, b) => `Ces deux tâches sont la même chose : « ${court(a, 40)} » et « ${court(b, 40)} » ?`;

// Le juge a-t-il donné un avis ? (juge.js : « doute » sans certitude = pas de réponse de l'IA)
/** @param {any} j */
const avisDonne = (j) => !!j && (['meme', 'different'].includes(j.verdict) || (j.verdict === 'doute' && typeof j.certitude === 'number'));

/**
 * @param {{ base: any, juge: Function, poserQuestion: Function, reunirTaches: Function, trace: Function, aujourdhui: () => string }} k
 * @param {{ max?: number, questionsMax?: number }} [o]
 */
export async function regrouperTaches(k, { max = 20, questionsMax = QUESTIONS_SOIR } = {}) {
  const bilan = { reunies: /** @type {string[]} */ ([]), questions: 0, jugees: 0, reportees: 0 };
  const ouvertes = await k.base.lire('qg_taches', { statut: 'ouverte' });
  const vus = await k.base.etats('juge:').catch(() => ({}));
  const noter = (/** @type {string} */ a, /** @type {string} */ b, /** @type {string} */ verdict) => k.base.etatEcrire('juge:' + cleDe(a, b), { verdict, le: k.aujourdhui() }).catch(() => {});
  const retirees = new Set();
  for (const p of pairesRessemblantes(ouvertes)) {
    const g = p.garder, t = p.retirer, deja = vus[cleDe(t.id, g.id)];
    if (retirees.has(g.id) || retirees.has(t.id)) continue;
    if (deja && deja.verdict !== 'a-poser') continue;
    const meme = p.score >= SEUIL_MEME && !marquesDifferentes(g.titre, t.titre);
    let verdict = meme ? 'meme' : 'doute', raison = meme ? 'ressemblance de 90 % ou plus' : '';
    if (!meme && !deja) { // « a-poser » : le juge a déjà hésité, la question attend seulement sa place
      if (bilan.jugees >= max) { bilan.reportees++; continue; }
      bilan.jugees++;
      const j = /** @type {any} */ (await Promise.resolve().then(() => k.juge(t, g, { genre: 'tache' })).catch(() => null));
      if (!avisDonne(j)) { bilan.reportees++; continue; } // juge en panne ou sans réponse : on retente au passage suivant
      verdict = j.verdict; raison = j.raison || '';
      // cahier TAC9 (C85) : deux titres qui ne diffèrent QUE par un nombre ou une lettre (« loyer 1 » / « loyer 2 ») ne sont jamais
      // la même tâche : même un juge sûr ne les réunit pas seul, il en reste une question (Oui = l'utilisateur les réunit)
      if (verdict === 'meme' && p.score >= SEUIL_MEME && marquesDifferentes(g.titre, t.titre)) verdict = 'doute';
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
