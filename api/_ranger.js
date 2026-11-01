// Rangement automatique : chaque tâche du jour (ou en retard) sans case reçoit une case de 1 à 4
// (et un domaine s'il manque), choisis par Gemini (gratuit). Franck peut ensuite la déplacer à la main.
// Jamais bloquant : si Gemini ne répond pas vite, la tâche reste « Pas encore rangée » jusqu'au prochain chargement.
import { notion, toProperties, toItem, withRetry, DOMAINS } from './_lib.js';

const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
const parisToday = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());

const CONSIGNE = `Tu ranges les tâches de Franck (entrepreneur français : immobilier locatif, sociétés FCI et Chelsy Invest, formation IA, vie perso) selon la méthode Eisenhower.
Cases : 1 = important ET pressé (à faire aujourd'hui) ; 2 = important pas pressé (fait avancer ses projets, à planifier) ; 3 = vite fait (pressé mais peu important, quelques minutes) ; 4 = peut attendre (ni important ni pressé).
Domaines possibles : Personnel, Immobilier, Professionnel, Formation.
Réponds UNIQUEMENT en JSON : [{"id":"...","case":1,"domaine":"Professionnel"}, ...], une entrée par tâche.`;

async function demanderGemini(taches) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  const liste = taches.map((t) => `- id=${t.id} | ${t.title}${t.domain ? ` | domaine actuel : ${t.domain}` : ''}${t.retard ? ' | en retard' : ''}`).join('\n');
  for (const model of [process.env.GEMINI_TEXT_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.8-flash'].filter(Boolean)) {
    try {
      const r = await withTimeout(fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: CONSIGNE + '\n\nTâches :\n' + liste }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 800, responseMimeType: 'application/json' }
        })
      }), 4000);
      if (!r || !r.ok) { if (r) console.warn('ranger :', model, r.status); continue; }
      const d = await r.json();
      const txt = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
      const out = JSON.parse(txt.replace(/^```(json)?|```$/g, '').trim());
      if (Array.isArray(out)) return out;
    } catch (e) { console.warn('ranger :', model, e.message); }
  }
  return null;
}

// items : la liste complète renvoyée par /api/items (modifiée sur place pour les tâches rangées).
export async function rangerTaches(items) {
  const today = parisToday();
  const aRanger = items.filter((i) => i.type === 'Tâche' && !i.archived && !i.case
    && (!i.date || String(i.date.start).slice(0, 10) <= today)).slice(0, 12)
    .map((i) => ({ ...i, retard: !!(i.date && String(i.date.start).slice(0, 10) < today) }));
  if (!aRanger.length) return 0;
  const reponses = await demanderGemini(aRanger);
  if (!reponses) return 0;
  const byId = new Map(items.map((i, k) => [i.id, k]));
  let n = 0;
  await withTimeout(Promise.all(reponses.map(async (x) => {
    const k = byId.get(x && x.id);
    const c = Number(x && x.case);
    if (k === undefined || !(c >= 1 && c <= 4)) return;
    const input = { case: c };
    if (!items[k].domain && DOMAINS.includes(x.domaine)) input.domain = x.domaine;
    try {
      const page = await withRetry(() => notion('pages/' + items[k].id, 'PATCH', { properties: toProperties(input) }));
      items[k] = toItem(page);
      n++;
    } catch (e) { console.warn('ranger : écriture', e.message); }
  })), 4000);
  return n;
}
