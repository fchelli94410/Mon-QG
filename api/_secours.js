// Secours Gemini (décision du 08/11) : quand la limite Claude de Franck est atteinte, ce qui tournait avec Claude continue avec Gemini (gratuit).
// 1. Réponses préparées aux mails : retirées par RET2 (09/12/2026, C84 ; le robot mails-claude n'existe plus).
// 2. Brief du matin de secours : retiré le 09/12 (RET1, décision C76 : plus de brief ; workflow secours-gemini supprimé).
// Reste : gemini() (appel gratuit partagé, utilisé par _pieces.js) et les deux réponses vides gardées pour api/home.js (gelé).

import { MODELES, MORT_MS } from './_gemini.js';

// 07/12 (point 1) : diag (facultatif) reçoit la raison de chaque échec (« modèle code »), pour la noter dans la fiche
// 22/12/2026 (robot des fiches rouge, passages 76 et 77) : la même liste vérifiée que le reste de l'appli (api/_gemini.js), chaque
// modèle ayant son propre quota ; avant : 2 modèles ici, l'un saturé (503), l'autre sans réponse = pièce sans fiche.
const FIXES = MODELES;
export const BUDGET_MS = 16000;
// 07/12 soir (point 1) : chaque modèle gratuit a SON quota ; quand les modèles fixes refusent (429, 404), la liste des modèles
// est LUE chez Google (GET /v1beta/models, une fois par instance) et les autres modèles gratuits « flash » ou « gemma » qui
// savent générer du texte sont essayés à leur tour (aucun nom de modèle deviné). Gemma : sans mode JSON (non pris en charge).
let lus = null, lusLe = 0;
/** @param {string} key @param {any} [fe] @returns {Promise<string[]>} */
export function modelesLus(key, fe = fetch) {
  // une seule lecture partagée (appels en parallèle), gardée 1 h ; échec gardé 5 min (pas de relecture à chaque appel)
  if (lus && Date.now() - lusLe < 3600e3) return lus;
  lusLe = Date.now();
  lus = (async () => {
    try {
      const r = await fe('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
      if (!r || !r.ok) { lusLe = Date.now() - 3300e3; return []; }
      const d = await r.json();
      const noms = (d.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//, ''))
        // alias et variantes (latest, -001, preview) partagent souvent le quota du modèle refusé : écartés
        .filter((n) => /flash|gemma/i.test(n) && !/image|tts|audio|live|embed|latest|preview|exp|-\d{3}$/i.test(n));
      // Gemma d'abord (quota à part, gratuit seulement)
      return [...noms.filter((n) => /gemma/i.test(n)), ...noms.filter((n) => !/gemma/i.test(n))];
    } catch { lusLe = Date.now() - 3300e3; return []; }
  })();
  return lus;
}
// 07/12 soir (relecture) : modèle qui a répondu 429 = quota vide : plus essayé pendant 10 min (évite 2 refus par fiche) ;
// 22/12 : 404 = modèle retiré : plus essayé (MORT_MS, 7 jours, le temps de l'instance)
const vides = new Map();
export const oublierModeles = () => { lus = null; lusLe = 0; vides.clear(); };
/** @param {string} texte @param {number} [maxTokens] @param {string[]} [diag] @param {any} [fe] @param {number} [decalage] */
export async function gemini(texte, maxTokens = 2000, diag, fe = fetch, decalage = 0) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) { if (diag) diag.push('gemini sans clé'); return null; }
  // 22/12 (relecture) : 16 s pour tous les modèles ensemble (la lecture d'une pièce a 20 s) : au-delà, la pièce finissait « trop long »
  // puis en quarantaine au lieu d'être reprise. Un modèle muet laisse du temps au suivant : 10 s au plus, puis la moitié du reste.
  const finLe = Date.now() + BUDGET_MS;
  const essayer = async (model) => {
    const reste = finLe - Date.now(), delai = Math.min(10000, reste, Math.max(3000, reste / 2 + 2000));
    if (reste < 500) return null;
    let minuteur;
    try {
      const json = /gemma/i.test(model) ? {} : { responseMimeType: 'application/json' };
      const r = await Promise.race([fe(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: texte }] }], generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens, ...json } })
      }), new Promise((ok) => { minuteur = setTimeout(() => ok(null), delai); })]);
      if (!r || !r.ok) { if (r && r.status === 429) vides.set(model, Date.now() + 600e3); if (r && r.status === 404) vides.set(model, Date.now() + MORT_MS);  if (diag) diag.push(`${model} ${r ? r.status : 'délai'}`); return null; }
      const d = await r.json();
      const t = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
      const brut = t.replace(/^```(json)?|```$/g, '').trim();
      let out; try { out = JSON.parse(brut); } catch { const m = brut.match(/\{[\s\S]*\}/) || brut.match(/\[[\s\S]*\]/); if (m) try { out = JSON.parse(m[0]); } catch { /* lu plus bas */ } }
      if (out == null) { if (diag) diag.push(`${model} sans JSON`); return null; }
      return { out, model };
    } catch (e) { console.warn('secours gemini', model, e.message); if (diag) diag.push(`${model} erreur`); return null; } finally { clearTimeout(minuteur); }
  };
  const fixes = [...new Set([process.env.GEMINI_TRI_MODEL, ...FIXES].filter(Boolean))];
  const libre = (m) => !(vides.get(m) > Date.now());
  for (const model of fixes.filter(libre)) { const g = await essayer(model); if (g) return g; }
  let n = 0;
  // 07/12 soir : décalage = point de départ dans la liste lue ; chaque outil (FCI, Chelsy, perso) part d'un modèle différent,
  // donc d'un quota différent, et ils peuvent tourner en même temps
  const liste = (await modelesLus(key, fe)).filter((m) => !fixes.includes(m));
  // départs espacés de 2 (chaque outil essaie 2 modèles) : pas de modèle partagé entre deux outils voisins
  const k = liste.length ? (Math.abs(Math.trunc(decalage)) * 2) % liste.length : 0;
  for (const model of [...liste.slice(k), ...liste.slice(0, k)].filter(libre)) {
    if (n >= 2) break;
    const g = await essayer(model); if (g) return g;
    // 22/12 : un modèle retiré par Google (404) ne compte pas comme un essai (les 2 essais se perdaient sur des modèles retirés)
    if (!(vides.get(model) - Date.now() > 600e3)) n++;
  }
  return null;
}

// ---------- 1. Réponses aux mails : retirées par RET2 (09/12/2026, C84) ----------
// api/home.js (gelé) appelle encore reponsesSecours pour op=secours-mails : réponse vide, rien n'est lu ni écrit.
/** @param {...any} _ignores jeton Outlook de l'ancien appel, ignoré */
export async function reponsesSecours(..._ignores) { return { mails: 0, faits: 0, retire: 'RET2' }; }

// RET1 (09/12, C81) : le brief de secours est retiré (plus de workflow secours-gemini, plus de brief). Seul reste ce mot pour
// l'action secours-brief d'api/home.js, que les contrôles des lots (tests X-2, AG-X) interdisent de modifier : elle répond
// « rien fait », sans rien lire ni écrire.
export async function briefSecours() { return { fait: false, raison: 'brief retiré (RET1)' }; }
