// Guichet des questions (04/12) — branchements de production : mémoire (fiches, journal), Outlook (fils), Notion (journal, fiches,
// anciennes questions du Coach). Chaque lecture échoue sans bloquer : le guichet pose alors la question (jamais une réponse devinée).
import { notion, withRetry, DEFAULT_JOURNAL } from '../_lib.js';

const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
const rich = (arr) => (arr || []).map((t) => t.plain_text || '').join('').trim();
const txt = (p) => rich(p && (p.title || p.rich_text));
const sel = (p) => (p && p.select && p.select.name) || '';
const rt = (s) => ({ rich_text: s ? [{ type: 'text', text: { content: String(s).slice(0, 1990) } }] : [] });
const mem = async () => import('../_souvenirs.js');
// hors connexion (tests, version de démonstration) : rien n'est lu ni écrit, le guichet pose la question
const memoireOk = () => !!((process.env.SUPABASE_URL || '').trim() && (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim());
const notionOk = () => !!(process.env.NOTION_TOKEN || process.env.NOTION_API_KEY || '').trim();

function texteFiche(d) {
  const f = (d && d.fiche) || {};
  return [f.ou && 'Où on en est : ' + f.ou, f.attend && 'On attend : ' + f.attend, f.etape && 'Prochaine étape : ' + f.etape, d.question && 'Question : ' + d.question, ...(f.histo || [])].filter(Boolean).join('\n');
}
export async function fiches() {
  if (!memoireOk()) return [];
  const { lireMemoire } = await mem();
  const r = await lireMemoire('qg_memoire?select=id,titre,meta&source=eq.fiche&limit=3000');
  return (r || []).map((x) => {
    const d = (x.meta || {}).dossier || {};
    return { id: String(x.id).replace(/^notion:/, ''), titre: d.titre || x.titre, clos: !!((x.meta || {}).clos || d.archive), texte: texteFiche(d) };
  });
}
export async function journal(depuis) {
  if (!memoireOk()) return [];
  const { lireMemoire } = await mem();
  const r = await lireMemoire(`qg_memoire?select=id,titre,texte,quand,fiche_id,meta&source=eq.journal&quand=gte.${encodeURIComponent(depuis)}&order=quand.desc&limit=400`);
  return (r || []).map((x) => ({ id: x.id, titre: x.titre, texte: x.texte, quand: x.quand, fiche_id: x.fiche_id, type: (x.meta || {}).type || '' }));
}
// Le fil a-t-il avancé : un autre mail (reçu ou envoyé) après « apres » dans la même conversation Outlook
export async function filAvance(fil, apres, mailId) {
  if (!fil) return null;
  const { jetonServeur } = await import('../_tri.js');
  const at = await jetonServeur().catch(() => null);
  if (!at) return null;
  const filtre = encodeURIComponent(`conversationId eq '${String(fil).replace(/'/g, "''")}'`);
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/messages?$filter=${filtre}&$select=id,internetMessageId,receivedDateTime,isDraft&$top=50`, { headers: { Authorization: 'Bearer ' + at } });
  if (!r.ok) return null;
  const l = ((await r.json()).value || []).filter((m) => !m.isDraft);
  const t = apres ? new Date(apres).getTime() : 0;
  const pareil = (m) => mailId && [m.id, m.internetMessageId].some((x) => String(x || '').toLowerCase() === String(mailId).toLowerCase());
  return l.some((m) => !pareil(m) && new Date(m.receivedDateTime).getTime() > t + 60000);
}
export async function mailParObjet(objet) {
  const o = String(objet || '').replace(/…$/, '').trim();
  if (o.length < 6 || !memoireOk()) return null;
  const { chercher } = await mem();
  const l = await chercher(o, { sources: ['mail_recu', 'mail_envoye'], limite: 5 });
  const n = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ');
  const m = l.find((x) => n(x.titre).startsWith(n(o).slice(0, 40)));
  if (!m) return null;
  return { id: (m.infos || {}).mail_id || m.id, fil: (m.infos || {}).conv || null, envoye: m.source === 'mail_envoye', quand: m.quand ? m.quand.replace(' ', 'T') + ':00Z' : null, de: m.source === 'mail_envoye' ? 'toi' : String(m.personnes || '').split(',')[0] };
}
// Lot homonyme-1 (23/12/2026) : la recherche rend aussi les mails qui n'ont qu'un des mots du nom ; la personne est donc vérifiée ici.
const CIVILITES = new Set(['m', 'mr', 'mme', 'mlle', 'monsieur', 'madame', 'mademoiselle', 'maitre', 'me', 'dr', 'docteur']);
/** Mots d'un nom, sans civilité, accent, majuscule ni ordre : deux noms sont les mêmes si ce texte est le même. @param {any} s */
const cleNom = (s) => [...new Set(String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !CIVILITES.has(w)))].sort().join(' ');
/** « personnes » d'un mail, expéditeur d'abord : découpé sur <adresse>, car un nom peut contenir une virgule ; morceau coupé ignoré. @param {any} s */
const participants = (s) => [...String(s || '').matchAll(/([^<>]*)<([^<>]*)>/g)].map((x) => {
  const nom = x[1].replace(/^\s*,/, '').trim(), adresse = x[2].trim().toLowerCase(), affiche = nom && nom.toLowerCase() !== adresse;
  return { adresse, cle: cleNom(affiche ? nom : adresse.split('@')[0]), colle: affiche && nom.includes(',') };
});
/**
 * Le mail de cette personne le plus proche avant « autour » (36 h au plus), avec son fil Outlook. Adresse connue : elle décide. Sinon,
 * exactement le même nom, et une seule adresse pour ce nom ; dans le doute, null : la question reste posée.
 * @param {string} personne @param {any} autour @param {{ adresse?: string | null, complet?: string }} [plus] complet = autre écriture du même nom
 */
export async function mailDeLaPersonne(personne, autour, { adresse = null, complet = '' } = {}) {
  if (!memoireOk() || !personne || !autour) return null;
  const { chercher } = await mem();
  const { RE_MES_ADRESSES } = await import('../_config.js');
  const t = new Date(autour).getTime(), voulue = String(adresse || '').trim().toLowerCase(), cles = new Set([cleNom(personne), cleNom(complet)].filter(Boolean));
  if (!voulue && !cles.size) return null;
  const jour = (ms) => new Date(ms).toISOString().slice(0, 10);
  const l = (await chercher(personne, { sources: ['mail_recu', 'mail_envoye'], depuis: jour(t - 2 * 86400000), jusqua: jour(t), limite: 50 }))
    .map((m) => ({ m, gens: participants(m.personnes) }));
  const autre = (p) => !RE_MES_ADRESSES.test(p.adresse);
  const cest = (p) => autre(p) && (voulue ? p.adresse === voulue : cles.has(p.cle));
  // expéditeur : l'adresse d'un morceau collé (« Untel, Suivant <a@b> ») ne vaut que si le nom est le bon
  const expediteur = (p) => cest(p) && (!p.colle || cles.has(p.cle));
  if (!voulue && new Set(l.flatMap((x) => x.gens.filter(cest).map((p) => p.adresse))).size > 1) return null; // deux adresses pour ce nom : laquelle ?
  const quand = (m) => m.quand ? new Date(m.quand.replace(' ', 'T') + ':00Z').getTime() : 0;
  // l'heure de la mémoire peut être celle de Paris : 2 h de marge après la question
  const avant = l.filter(({ m, gens }) => (m.source === 'mail_envoye' ? gens.slice(1).some(cest) : gens.slice(0, 1).some(expediteur))
    && (m.infos || {}).conv && quand(m) && quand(m) <= t + 2 * 3600000 && t - quand(m) < 36 * 3600000)
    .map((x) => x.m).sort((a, b) => quand(b) - quand(a));
  const m = avant[0];
  return m ? { id: (m.infos || {}).mail_id || m.id, fil: m.infos.conv, quand: new Date(quand(m)).toISOString(), objet: m.titre } : null;
}
export async function noterJournal({ type = 'Activité', titre, resume }) {
  if (!notionOk()) return null;
  const page = await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: journalDs() }, properties: {
    Titre: { title: [{ text: { content: String(titre || '').slice(0, 190) } }] }, 'Résumé': rt(resume),
    Type: { select: { name: type } }, Quand: { date: { start: new Date().toISOString() } } } }));
  try { await (await mem()).indexerPage(page); } catch {}
  return page && page.id;
}
// Fiche du sujet : « RÉGLÉ jj/mm : … » en tête de « Où on en est », ligne d'historique, étape / question du Coach retirées si c'est ce point
export async function noterFiche(ficheId, { ligne, regle, theme = [] }) {
  if (!notionOk()) return false;
  const { versDossier, noter, ecrireFiche, dayParis } = await import('../_dossiers.js');
  const F = await import('./fiches.js'); // 04/12 : fiche lue et écrite dans le cœur, copie Notion ensuite
  const page = await F.page(ficheId);
  const d = versDossier(page);
  let f = noter(d.fiche, dayParis(), ligne);
  const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const touche = (s) => theme.filter((w) => n(s).includes(w)).length >= Math.min(2, theme.length || 1);
  const props = {};
  if (regle) {
    f = { ...f, ou: (ligne + (f.ou ? ' · ' + f.ou : '')).slice(0, 600) };
    if (f.etape && touche(f.etape)) f.etape = '';
    if (d.question && touche(d.question)) props['Question de Claude'] = rt('');
  }
  props['Détail'] = rt(ecrireFiche(f));
  const apres = await F.modifier(ficheId, props);
  try { await (await mem()).indexerPage(apres); } catch {}
  return true;
}
const ligneCoach = (p, statut) => {
  const pr = p.properties || {};
  return { id: p.id, titre: txt(pr.Titre), resume: txt(pr['Résumé']), statut: statut || sel(pr.Statut), question: txt(pr.Question), quand: (pr.Quand && pr.Quand.date && pr.Quand.date.start) || p.created_time };
};
export async function coachNotion() {
  if (!notionOk()) return [];
  const out = [];
  let cursor, n = 0;
  const depuis = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  do {
    const r = await withRetry(() => notion(`data_sources/${journalDs()}/query`, 'POST', {
      page_size: 100, filter: { and: [{ property: 'Type', select: { equals: 'Coach' } }, { property: 'Quand', date: { on_or_after: depuis } }] },
      ...(cursor ? { start_cursor: cursor } : {})
    }));
    for (const p of r.results || []) out.push(ligneCoach(p));
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && ++n < 5);
  // une question encore « À valider » plus ancienne que 90 jours est lue aussi
  const r = await withRetry(() => notion(`data_sources/${journalDs()}/query`, 'POST', { page_size: 100, filter: { and: [{ property: 'Type', select: { equals: 'Coach' } }, { property: 'Statut', select: { equals: 'À valider' } }] } }));
  for (const p of r.results || []) if (!out.some((x) => x.id === p.id)) out.push(ligneCoach(p, 'À valider'));
  return out;
}
export async function coachNotionTraiter(id, raison) {
  const page = await withRetry(() => notion('pages/' + id, 'PATCH', { properties: { Statut: { select: { name: 'Traité' } }, 'Étiquettes': rt(String(raison || '').slice(0, 300)) } }));
  try { await (await mem()).indexerPage(page); } catch {}
  return true;
}
// Oui à « ce mail concerne-t-il ce sujet ? » : le mail est relié à la fiche dans la mémoire
export async function lierFiche(mailId, ficheId) {
  if (!memoireOk() || !mailId || !ficheId) return { rien: true };
  const { lireMemoire } = await mem();
  const l = await lireMemoire(`qg_memoire?id=eq.${encodeURIComponent('mail:' + mailId)}&select=id`, { method: 'PATCH', body: { fiche_id: ficheId, lien_score: 1 }, prefer: 'return=representation' });
  return Array.isArray(l) && l.length ? { relie: true } : { rien: true, raison: 'copie du mail absente : lien non écrit' }; // lot mails-vieux-1 : jamais « relié » sans ligne changée
}
