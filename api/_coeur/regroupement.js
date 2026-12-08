// Cœur de Mon QG — regroupement des tâches ressemblantes (TAC3, TAC9 ; spec § 4.7 et § 4.10 ; spec technique § 6).
// Au passage du soir (entretien de la liste) : chaque paire de tâches ouvertes est comparée (texte.js, sans IA).
//  - ressemblance ≥ 0,9 (SEUIL_MEME) : même tâche, réunies tout de suite (la plus ancienne est gardée) : 0 paire ≥ 90 % ouverte ;
//  - de 0,5 à 0,9 : le juge (juge.js, inchangé) tranche s'il est sûr à 90 % ; sinon UNE question par paire, rang 4 de la
//    file (spec § 4.5), posée par le guichet (une question en file compte comme posée). Plus d'appels au juge que prévu :
//    la question est posée sans lui (jamais une paire laissée plus de 24 h sans question) ;
//  - moins de 0,5 : deux tâches (sauf même nom propre, règle du 03/12 gardée : le juge d'abord).
// Une paire déjà jugée ou déjà demandée (clé « juge: » ou clé de la question) ne revient jamais.
import { similarite, nomPropreCommun, SEUIL_MEME, SEUIL_DOUTE } from './texte.js';

export const RANG_REGROUPEMENT = 4;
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

/**
 * @param {{ base: any, juge: Function, poserQuestion: Function, reunirTaches: Function, trace: Function, aujourdhui: () => string }} k
 * @param {{ max?: number }} [o]
 */
export async function regrouperTaches(k, { max = 20 } = {}) {
  const bilan = { reunies: /** @type {string[]} */ ([]), questions: 0, jugees: 0, sansJuge: 0 };
  const ouvertes = await k.base.lire('qg_taches', { statut: 'ouverte' });
  const vus = await k.base.etats('juge:').catch(() => ({}));
  const noter = (/** @type {string} */ a, /** @type {string} */ b, /** @type {string} */ verdict) => k.base.etatEcrire('juge:' + cleDe(a, b), { verdict, le: k.aujourdhui() }).catch(() => {});
  const retirees = new Set();
  for (const p of pairesRessemblantes(ouvertes)) {
    const g = p.garder, t = p.retirer;
    if (retirees.has(g.id) || retirees.has(t.id) || vus[cleDe(t.id, g.id)]) continue;
    let verdict = p.score >= SEUIL_MEME ? 'meme' : 'doute', raison = p.score >= SEUIL_MEME ? 'ressemblance de 90 % ou plus' : '';
    if (verdict === 'doute' && bilan.jugees < max) {
      bilan.jugees++;
      const j = /** @type {{ verdict: string, raison?: string }} */ (await k.juge(t, g, { genre: 'tache' }).catch(() => ({ verdict: 'doute' })));
      verdict = j.verdict; raison = j.raison || '';
    } else if (verdict === 'doute') bilan.sansJuge++;
    if (verdict === 'different') { await noter(t.id, g.id, 'different'); continue; }
    if (verdict === 'meme') {
      await k.reunirTaches(g.id, t.id);
      await k.trace('qg_taches', t.id, 'doublon-auto', null, { avec: g.id, raison });
      retirees.add(t.id);
      bilan.reunies.push(`${t.titre} → ${g.titre}`);
      continue;
    }
    // doute : la question d'abord, la note ensuite (une question ratée est reposée au passage suivant)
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
