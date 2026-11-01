// Mémoire de la voix (Gemini Live) dans Mon QG.
// Au démarrage : ce que Claude a appris de Franck + dernier bilan + dernières conversations vocales + tâches du jour.
// À la fin : petit résumé de la conversation écrit dans le Journal Mon QG (ligne Activité « Voix : … »).
// Tout est « au mieux » : si Notion est lent ou refuse, la voix démarre quand même, sans mémoire.
import { notion, withRetry, DEFAULT_JOURNAL } from './_lib.js';

const TZ = 'Europe/Paris';
export const APPREND_PAGE = (process.env.NOTION_APPREND_ID || '4095061e-c9b2-8112-a81a-cdcad0486b2c').trim();
export const VOIX_PREFIX = 'Voix : ';
const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const rich = (arr) => (arr || []).map((t) => t.plain_text || '').join('').trim();
const txt = (p) => rich(p && (p.title || p.rich_text));
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

// ---------- Lecture ----------

// Page « Ce que Claude apprend de Franck » : on garde les principes et tout ce qui a été appris,
// pas les listes de livres ni les phrases d'aide entre parenthèses. Gardée 10 min en mémoire.
let APPREND = { at: 0, text: '' };
async function apprend() {
  if (APPREND.text && Date.now() - APPREND.at < 10 * 60000) return APPREND.text;
  // toute la page (plus de 100 blocs) : ce que « retenir » ajoute arrive tout en bas
  const blocs = [];
  let cursor, n = 0;
  do {
    const d = await notion(`blocks/${APPREND_PAGE}/children?page_size=100${cursor ? '&start_cursor=' + cursor : ''}`);
    blocs.push(...(d.results || []));
    cursor = d.has_more ? d.next_cursor : null;
  } while (cursor && ++n < 5);
  // ce qui a été appris d'abord, les principes des inspirations à la fin (coupés en premier si c'est trop long)
  const out = [], insp = [];
  let inspirations = false;
  for (const b of blocs) {
    const v = b[b.type] || {};
    const t = rich(v.rich_text);
    if (!t) continue;
    if (b.type === 'heading_1' || b.type === 'heading_2') {
      inspirations = /inspiration/i.test(t);
      (inspirations ? insp : out).push('\n# ' + t);
      continue;
    }
    if (/^\(.*\)$/.test(t)) continue; // phrase d'aide vide
    if (inspirations && b.type !== 'paragraph') continue; // listes de livres et sous-titres
    if (inspirations && /^(Références données|Rempli par Claude|Franck veut que Claude)/.test(t)) continue;
    (inspirations ? insp : out).push((b.type.includes('list') ? '- ' : '') + t);
  }
  let text = out.concat(insp).join('\n').trim();
  if (text.length > 4000) text = text.slice(0, 3999) + '…';
  APPREND = { at: Date.now(), text };
  return text;
}

async function journal() {
  const since = dayParis(new Date(Date.now() - 14 * 86400000));
  const d = await withRetry(() => notion(`data_sources/${journalDs()}/query`, 'POST', {
    page_size: 40,
    sorts: [{ property: 'Quand', direction: 'descending' }],
    filter: { and: [
      { property: 'Quand', date: { on_or_after: since } },
      { or: [{ property: 'Type', select: { equals: 'Bilan' } }, { property: 'Titre', title: { starts_with: VOIX_PREFIX } }] }
    ] }
  }));
  const rows = (d.results || []).map((r) => {
    const p = r.properties || {};
    return { type: (p.Type && p.Type.select && p.Type.select.name) || '', quand: (p.Quand && p.Quand.date && p.Quand.date.start) || '', titre: txt(p.Titre), resume: txt(p['Résumé']) };
  });
  const bilan = rows.find((r) => r.type === 'Bilan');
  const voix = rows.filter((r) => r.titre.startsWith(VOIX_PREFIX)).slice(0, 6).reverse();
  const fmt = (q) => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: q.length > 10 ? '2-digit' : undefined, minute: q.length > 10 ? '2-digit' : undefined }).format(new Date(q.length > 10 ? q : q + 'T12:00:00Z'));
  return {
    bilan: bilan ? `Dernier bilan (pour le ${fmt(bilan.quand)}) : priorité « ${bilan.titre} ». ${clip(bilan.resume, 300)}` : '',
    voix: voix.map((r) => `- ${fmt(r.quand)} : ${clip(r.resume || r.titre.slice(VOIX_PREFIX.length), 400)}`).join('\n')
  };
}

async function journee(tools) {
  const t = tools.find((x) => x.name === 'ma_journee');
  if (!t) return '';
  const j = await t.run({});
  const line = (i) => `- ${i.titre}${i.case ? ' (case ' + i.case + ')' : ''}${i.projet ? ' [' + i.projet + ']' : ''}`;
  const parts = [];
  if (j.du_jour && j.du_jour.length) parts.push("Aujourd'hui :\n" + j.du_jour.slice(0, 12).map(line).join('\n'));
  if (j.en_retard && j.en_retard.length) parts.push(`En retard (${j.en_retard.length}) :\n` + j.en_retard.slice(0, 6).map(line).join('\n'));
  return parts.join('\n');
}

// Texte ajouté aux consignes de la voix. Chaque morceau a 2,5 s au plus pour arriver.
export async function memoireVoix(tools) {
  const safe = (p) => withTimeout(p.catch((e) => { console.warn('mémoire voix :', e.message); return null; }), 2500);
  const [a, j, t] = await Promise.all([safe(apprend()), safe(journal()), safe(journee(tools))]);
  const parts = [];
  if (a) parts.push('CE QUE TU SAIS DE FRANCK (page « Ce que Claude apprend de Franck ») :\n' + a);
  if (j && j.bilan) parts.push(j.bilan);
  if (j && j.voix) parts.push('VOS DERNIÈRES CONVERSATIONS À LA VOIX (les plus anciennes d’abord) :\n' + j.voix);
  if (t) parts.push('SES TÂCHES (aperçu au démarrage, appelle ma_journee pour le détail à jour) :\n' + t);
  return { texte: parts.join('\n\n'), sources: { apprend: !!a, journal: !!j, taches: t !== null } };
}

// ---------- Écriture du résumé ----------

async function resumeGemini(dialogue) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  const prompt = "Voici une conversation à l'oral entre Franck et son assistant vocal. Résume-la en français, en 2 phrases maximum, au passé, du point de vue d'un assistant qui veut s'en souvenir : ce que Franck a dit, demandé ou décidé, ce qui a été fait, ce qui reste à faire. Pas de politesse, pas de détail inutile. Si rien d'important, réponds exactement RIEN.\n\n" + dialogue;
  for (const model of [process.env.GEMINI_TEXT_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'].filter(Boolean)) {
    try {
      const r = await withTimeout(fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 300 } })
      }), 8000);
      if (!r || !r.ok) { if (r) console.warn('résumé voix :', model, r.status); continue; }
      const d = await r.json();
      const out = (((d.candidates || [])[0] || {}).content || {}).parts;
      const s = (out || []).map((p) => p.text || '').join('').trim();
      if (s) return s;
    } catch { /* modèle suivant */ }
  }
  return null;
}

// lignes : [{ qui: 'moi' | 'qg', texte }]. Rien n'est écrit si Franck n'a quasiment rien dit.
export async function noterConversation(lignes) {
  const clean = (Array.isArray(lignes) ? lignes : []).slice(-80)
    .map((l) => ({ qui: l && l.qui === 'moi' ? 'Franck' : 'Assistant', texte: clip(l && l.texte, 600) }))
    .filter((l) => l.texte);
  const ditParFranck = clean.filter((l) => l.qui === 'Franck').map((l) => l.texte).join(' ');
  if (ditParFranck.split(/\s+/).filter(Boolean).length < 4) return { ok: true, note: 'trop court' };
  const dialogue = clip(clean.map((l) => `${l.qui} : ${l.texte}`).join('\n'), 12000);
  let resume = await resumeGemini(dialogue);
  if (resume && /^RIEN\.?$/i.test(resume)) return { ok: true, note: 'rien d’important' };
  if (!resume) resume = 'Franck a dit : ' + clip(ditParFranck, 600); // secours sans résumé
  resume = clip(resume, 1900);
  const titre = VOIX_PREFIX + clip(resume.split(/(?<=[.!?])\s/)[0], 90);
  await withRetry(() => notion('pages', 'POST', {
    parent: { type: 'data_source_id', data_source_id: journalDs() },
    properties: {
      Titre: { title: [{ text: { content: titre } }] },
      'Résumé': { rich_text: [{ text: { content: resume } }] },
      Type: { select: { name: 'Activité' } },
      Quand: { date: { start: new Date().toISOString() } }
    }
  }));
  return { ok: true, note: 'noté' };
}
