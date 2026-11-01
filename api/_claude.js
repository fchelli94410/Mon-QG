// Claude derrière la voix, directement depuis le serveur de Mon QG (API Anthropic, clé Vercel ANTHROPIC_API_KEY).
// Plus besoin du PC : la réponse arrive au fil de l'eau et la voix (Gemini) la lit mot pour mot.
// Coût : chaque réponse écrit une ligne « claude : … $ » dans les journaux Vercel (essai d'un mois, 01/11).
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-5';
const PRIX = { in: 4, out: 20, cacheLu: 0.2, cacheEcrit: 5, recherche: 0.01 }; // $ par million de jetons ; recherche : $ par recherche

const CONSIGNES = [
  "Tu es Claude. Tu réponds à Franck à travers la voix de son appli Mon QG : ta réponse sera lue à voix haute, mot pour mot, par une autre voix.",
  "Français parlé, simple, chaleureux, sans jargon. Pas de markdown, pas de liste, pas de titre, pas de lien, pas d'emoji, pas de tableau.",
  "Va droit au but : 2 à 5 phrases courtes. Plus long seulement si la question l'exige vraiment (par exemple un mail à rédiger : donne alors le texte complet du mail).",
  "Franck attend ta réponse à l'oral : réponds directement avec ce que tu sais. Ne fais une recherche sur Internet que si la réponse en dépend vraiment (info du jour, prix, horaire, actualité, règle précise) ; une seule recherche, la plus ciblée possible.",
  "Franck habite à Saint-Maurice (Val-de-Marne) et voyage souvent (Arles, Montpellier, Koh Samui, Valence). Il est entrepreneur (immobilier, sociétés).",
  "Ne prétends jamais avoir envoyé, supprimé ou payé quoi que ce soit : tu ne fais qu'écrire la réponse.",
  "Pour une info financière ou juridique : donne les faits utiles et précise en quelques mots que tu n'es ni conseiller financier ni juriste.",
  "Si tu n'es pas sûr, dis-le en une phrase."
].join('\n');

let client = null;
const claude = () => (client ||= new Anthropic());

const parisNow = () => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date());

// La question, avec l'heure et le fil récent de la conversation vocale (Claude ne garde rien d'une question à l'autre).
function message(question, fil) {
  const lignes = (Array.isArray(fil) ? fil : []).slice(-10)
    .map((l) => `${l.qui === 'moi' ? 'Franck' : 'La voix'} : ${String(l.texte || '').trim().slice(0, 500)}`)
    .filter((l) => !l.endsWith(': '));
  const avant = lignes.length ? `Début de la conversation vocale :\n${lignes.join('\n')}\n\n` : '';
  return `[${parisNow()}, heure de Paris]\n${avant}Question de Franck : ${question}`;
}

function cout(u, recherches) {
  const d = ((u.input_tokens || 0) * PRIX.in + (u.output_tokens || 0) * PRIX.out
    + (u.cache_read_input_tokens || 0) * PRIX.cacheLu + (u.cache_creation_input_tokens || 0) * PRIX.cacheEcrit) / 1e6
    + recherches * PRIX.recherche;
  return Math.round(d * 10000) / 10000;
}

// Réponse au fil de l'eau : onText(morceau) à chaque bout de texte ; renvoie le texte complet.
export async function demanderClaude(question, fil, onText) {
  const t0 = Date.now();
  const messages = [{ role: 'user', content: message(question, fil) }];
  let texte = '', recherches = 0, premier = 0;
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  // pause_turn : une recherche longue peut demander de relancer la réponse (2 fois au plus)
  for (let tour = 0; tour < 3; tour++) {
    const stream = claude().beta.messages.stream({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low' }, // réponses orales courtes : vitesse d'abord
      system: [{ type: 'text', text: CONSIGNES, cache_control: { type: 'ephemeral' } }],
      tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 1, user_location: { type: 'approximate', country: 'FR', timezone: 'Europe/Paris' } }],
      messages,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default'
    });
    stream.on('text', (t) => { if (!premier) premier = Date.now() - t0; texte += t; onText && onText(t); });
    const m = await stream.finalMessage();
    for (const k of Object.keys(usage)) usage[k] += (m.usage && m.usage[k]) || 0;
    recherches += (m.usage && m.usage.server_tool_use && m.usage.server_tool_use.web_search_requests) || 0;
    if (m.stop_reason === 'refusal') { if (!texte) onText && onText("Je ne peux pas répondre à ça."); break; }
    if (m.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: m.content });
  }
  console.log(`claude : 1er mot ${premier} ms, fin ${Date.now() - t0} ms, ${usage.input_tokens}+${usage.cache_read_input_tokens} lus / ${usage.output_tokens} écrits, ${recherches} recherche(s), ${cout(usage, recherches)} $`);
  return texte.trim();
}

export const claudeDispo = () => !!(process.env.ANTHROPIC_API_KEY || '').trim();
