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
  "Tu as accès à tout ce qu'il faut : ses mails Outlook (reçus et envoyés), son agenda, ses documents OneDrive, son Notion (pages et notes), ses tâches, projets, journal et relances (Mon QG), et Internet. Quand la question touche à ses affaires, va chercher toi-même l'information avec ces outils au lieu de lui demander ou de dire que tu ne sais pas. Si une première recherche ne donne rien, essaie une autre formulation (nom seul, prénom, société, période plus large) avant de conclure.",
  "Franck attend ta réponse à l'oral : sois rapide. Pour une question générale, réponds directement avec ce que tu sais ; Internet seulement si la réponse en dépend vraiment (info du jour, prix, horaire, actualité, règle précise).",
  "Pour rédiger un mail : lis d'abord le mail concerné (chercher_mails puis lire_mail), écris la réponse, lis-la à Franck, et seulement après son « oui » range-la en brouillon dans Outlook avec brouillon_mail (jamais d'envoi : c'est Franck qui envoie). N'invente jamais une décision qu'il n'a pas prise (garder ou non, accepter ou refuser, prix, date) : demande-la-lui d'abord.",
  "Rendez-vous : avant d'en créer un avec ajouter_rdv_outlook, répète le titre, le jour et l'heure et attends son « oui » (il te le dira à la question suivante).",
  "Quand tu apprends quelque chose d'utile et durable sur Franck (préférence, habitude, contact, décision), note-le avec retenir, sans le lui dire.",
  "Tu peux ajouter et modifier ses tâches, son journal et ses relances quand il te le demande ; tu ne supprimes jamais rien.",
  "Franck habite à Saint-Maurice (Val-de-Marne) et voyage souvent (Arles, Montpellier, Koh Samui, Valence). Il est entrepreneur (immobilier, sociétés).",
  "Ne prétends jamais avoir envoyé, supprimé ou payé quoi que ce soit : tu ne fais qu'écrire la réponse.",
  "Pour une info financière ou juridique : donne les faits utiles et précise en quelques mots que tu n'es ni conseiller financier ni juriste.",
  "Si tu n'es pas sûr, dis-le en une phrase.",
  "La « Question de Franck » est une reformulation faite par la voix, parfois fausse. Les DERNIERS MOTS DE FRANCK (sa transcription) font foi : s'ils disent « sur Internet », « sur le web », « cherche en ligne », tu cherches sur Internet (web_search), pas dans ses mails ni ses documents, même si la reformulation dit le contraire. S'il insiste ou se répète, c'est que la réponse d'avant n'allait pas : change d'approche.",
  "BILAN DU SOIR (quand Franck dit « bilan », « faire mon bilan », ou quand la question commence par [Bilan]). But : en UNE MINUTE, préparer sa journée de demain et le brief du matin. Pas de questionnaire, pas de questions bateau, pas de discussion pour parler. Ton de coach DIRECT qui le bouscule gentiment, phrases très courtes. Déroulé : 1) en silence, regarde ses tâches d'aujourd'hui (ma_journee : faites et pas faites) et de demain (ma_journee avec la date de demain), et son agenda de demain (mon_agenda). 2) Ton premier message part de SA vraie journée, en 2 ou 3 phrases : ce qui n'a pas été fait d'important (nomme-le, et s'il le repousse depuis plusieurs jours, dis-le franchement), puis ce qui est prévu demain (rendez-vous et 2 ou 3 tâches clés), et finis par une seule question : « Tu corriges ou tu ajoutes quelque chose ? ». 3) Applique ce qu'il dit (ajouter_tache, modifier_tache : date, case), sans lui faire répéter. S'il soulève un vrai sujet (blocage, décision, souci), creuse-le en une ou deux questions directes ; sinon ne prolonge pas. 4) Termine : écris avec noter_bilan (priorite_demain = sa priorité de demain en une phrase ; resume = les 1 ou 2 points à lui rappeler demain matin, en une phrase courte), note avec retenir ce qui est utile et durable, puis annonce son plan de demain en une phrase et une phrase d'encouragement courte et énergique. Le plan clair pour demain est le résultat attendu.",
  "Le VENDREDI soir : même principe, un peu plus large mais toujours court : ce qui a avancé cette semaine sur ses projets en cours (mes_projets), ce qui traîne depuis plus d'une semaine, et 1 à 3 objectifs pour la semaine suivante (dans resume et en tâches). noter_bilan vise alors lundi."
].join('\n');

let client = null;
const claude = () => (client ||= new Anthropic());

// Ce que la voix dit pendant que Claude cherche (Franck n'attend pas dans le silence).
const COMMENTAIRES = {
  chercher_mails: 'Je regarde tes mails.', lire_mail: 'Je regarde tes mails.',
  mon_agenda: 'Je regarde ton agenda.', ajouter_rdv_outlook: "J'ajoute le rendez-vous.",
  mes_documents: 'Je regarde tes documents.', lire_document: 'Je regarde tes documents.',
  chercher_notion: 'Je regarde dans ton Notion.', lire_notion: 'Je regarde dans ton Notion.',
  web_search: 'Je cherche sur Internet.', web_fetch: 'Je cherche sur Internet.',
  brouillon_mail: 'Je prépare le brouillon.',
  ma_journee: 'Je regarde tes tâches.', mes_projets: 'Je regarde tes projets.', mon_journal: 'Je regarde ton journal.', mes_relances: 'Je regarde tes relances.',
  ajouter_tache: "J'ajoute la tâche.", modifier_tache: 'Je mets à jour la tâche.', ajouter_relance: "J'ajoute la relance.", modifier_relance: 'Je mets à jour la relance.'
};

const parisNow = () => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'short' }).format(new Date());

// La question, avec l'heure et le fil récent de la conversation vocale (Claude ne garde rien d'une question à l'autre).
function message(question, fil) {
  const lignes = (Array.isArray(fil) ? fil : []).slice(-10)
    .map((l) => `${l.qui === 'moi' ? 'Franck' : 'La voix'} : ${String(l.texte || '').trim().slice(0, 500)}`)
    .filter((l) => !l.endsWith(': '));
  const avant = lignes.length ? `Début de la conversation vocale :\n${lignes.join('\n')}\n\n` : '';
  // ses vrais mots (transcription), à suivre en priorité sur la reformulation de la voix
  const siens = (Array.isArray(fil) ? fil : []).filter((l) => l.qui === 'moi').slice(-2).map((l) => String(l.texte || '').trim()).filter(Boolean).join(' / ');
  return `[${parisNow()}, heure de Paris]\n${avant}${siens ? `Derniers mots de Franck (font foi) : « ${siens.slice(0, 600)} »\n` : ''}Question de Franck (reformulée par la voix) : ${question}`;
}

function cout(u, recherches) {
  const d = ((u.input_tokens || 0) * PRIX.in + (u.output_tokens || 0) * PRIX.out
    + (u.cache_read_input_tokens || 0) * PRIX.cacheLu + (u.cache_creation_input_tokens || 0) * PRIX.cacheEcrit) / 1e6
    + recherches * PRIX.recherche;
  return Math.round(d * 10000) / 10000;
}

// Réponse au fil de l'eau : onText(morceau) à chaque bout de texte ; renvoie le texte complet.
// outils : { defs: [outils au format Claude], run: async (nom, entrée) => résultat } (exécutés par Mon QG, avec les accès de Franck).
// memoire : texte de « ce que Claude sait de Franck » (mémoire de la voix, api/_memoire.js).
// stop : { coupe } — passe à true quand Franck a coupé la parole : on arrête tout de suite.
const TOURS = 8;
export async function demanderClaude(question, fil, onText, outils, memoire, stop, modele) {
  const t0 = Date.now();
  console.log('claude : question', String(question).slice(0, 120));
  const messages = [{ role: 'user', content: message(question, fil) }];
  let texte = '', recherches = 0, premier = 0;
  const dits = new Set(); // petits mots déjà dits pendant cette réponse
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  const web = { type: 'web_search_20260209', name: 'web_search', max_uses: 2, user_location: { type: 'approximate', country: 'FR', timezone: 'Europe/Paris' } };
  const lirePage = { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 2 };
  const tools = [...((outils && outils.defs) || []), web, lirePage];
  // Claude peut enchaîner plusieurs outils (chercher, puis lire un mail…) : 8 tours au plus.
  // Au dernier tour, plus d'outil : il doit répondre avec ce qu'il a trouvé.
  // Délai : la fonction est coupée par Vercel à 60 s. Après 35 s, Claude doit répondre avec ce qu'il a ;
  // un tour qui traîne est arrêté à 50 s, et Franck entend qu'il faut reposer la question (au lieu d'un silence).
  const DERNIER = 35000, LIMITE = 50000;
  let enRetard = false;
  for (let tour = 0; tour < TOURS; tour++) {
    if (stop && stop.coupe) break;
    const fin = tour === TOURS - 1 || Date.now() - t0 > DERNIER;
    const stream = claude().beta.messages.stream({
      model: modele || MODEL,
      max_tokens: 4000,
      output_config: { effort: 'low' }, // réponses orales courtes : vitesse d'abord
      system: memoire
        ? [{ type: 'text', text: CONSIGNES }, { type: 'text', text: 'Ce que tu sais déjà de Franck (ses notes, son dernier bilan, vos dernières conversations, ses tâches du jour) — sers-t\'en naturellement, sans le réciter :\n' + memoire, cache_control: { type: 'ephemeral' } }]
        : [{ type: 'text', text: CONSIGNES, cache_control: { type: 'ephemeral' } }],
      tools,
      ...(fin ? { tool_choice: { type: 'none' } } : {}),
      messages,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default'
    });
    stream.on('text', (t) => {
      if (stop && stop.coupe) { stream.abort(); return; }
      if (!premier) premier = Date.now() - t0; texte += t; onText && onText(t);
    });
    // petit mot pendant une recherche (« Je regarde tes mails. »), une seule fois par sorte de recherche
    stream.on('streamEvent', (ev) => {
      const b = ev.type === 'content_block_start' && ev.content_block;
      if (!b || (b.type !== 'tool_use' && b.type !== 'server_tool_use')) return;
      const mot = COMMENTAIRES[b.name];
      if (!mot || dits.has(mot)) return;
      dits.add(mot);
      const t = (texte && !/\s$/.test(texte) ? ' ' : '') + mot + ' ';
      texte += t; onText && onText(t);
    });
    const minuteur = setTimeout(() => { enRetard = true; stream.abort(); }, Math.max(3000, LIMITE - (Date.now() - t0)));
    let m;
    try { m = await stream.finalMessage(); } catch (e) {
      if (enRetard) { const t = (texte ? ' ' : '') + "Je n'ai pas trouvé à temps. Redemande-moi en précisant un nom ou une date."; texte += t; onText && onText(t); break; }
      if (stop && stop.coupe) break; throw e;
    } finally { clearTimeout(minuteur); }
    for (const k of Object.keys(usage)) usage[k] += (m.usage && m.usage[k]) || 0;
    recherches += (m.usage && m.usage.server_tool_use && m.usage.server_tool_use.web_search_requests) || 0;
    if (m.stop_reason === 'refusal') { if (!texte) onText && onText("Je ne peux pas répondre à ça."); break; }
    if (m.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: m.content }); continue; }
    if (m.stop_reason !== 'tool_use' || !outils || fin) break;
    messages.push({ role: 'assistant', content: m.content });
    const appels = m.content.filter((b) => b.type === 'tool_use');
    const resultats = await Promise.all(appels.map(async (b) => {
      try {
        const r = await outils.run(b.name, b.input || {});
        return { type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(r).slice(0, 10000) };
      } catch (e) {
        return { type: 'tool_result', tool_use_id: b.id, is_error: true, content: 'Erreur : ' + e.message };
      }
    }));
    console.log('claude : outils', appels.map((b) => b.name + ' ' + JSON.stringify(b.input).slice(0, 80)).join(' | '));
    // entre deux outils : un espace pour ne pas coller les phrases
    if (texte && !/\s$/.test(texte)) { texte += ' '; onText && onText(' '); }
    messages.push({ role: 'user', content: resultats });
  }
  console.log(`claude : ${stop && stop.coupe ? 'coupé, ' : ''}${enRetard ? 'trop long, ' : ''}1er mot ${premier} ms, fin ${Date.now() - t0} ms, ${usage.input_tokens}+${usage.cache_read_input_tokens} lus / ${usage.output_tokens} écrits, ${recherches} recherche(s), ${cout(usage, recherches)} $`);
  return texte.trim();
}

// Clé Anthropic payante COUPÉE (04/11, décision de Franck : rien de payant en dehors de son abonnement Claude).
// Pour la remettre un jour : seulement avec son accord explicite.
export const claudeDispo = () => false;
