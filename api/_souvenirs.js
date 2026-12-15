// Mémoire totale de Mon QG (17/11, demande de Franck : « que Claude se rappelle de tout, tout de suite »).
// Une base Postgres (Supabase, gratuite) garde une copie cherchable de TOUT :
//   - tous les mails reçus et envoyés (sujet, personnes, texte, noms des pièces jointes), tous dossiers confondus ;
//   - Notion : fiches des sujets (ouvertes et closes), tâches, journal (décisions, activité, bilans), relances ;
//   - OneDrive : nom et dossier de chaque fichier ;
//   - chaque discussion avec Claude (un « dossier » par discussion : résumé, faits retenus, échanges). Elle se met à jour toute seule : à chaque mail reçu (alerte Outlook), à chaque début de discussion (lire_en_premier),
// et toutes les 3 h (GitHub Actions, .github/workflows/memoire.yml). La recherche répond en moins d'une seconde (outil « memoire »). Lecture seule sur Outlook, OneDrive et Notion : rien n'y est modifié ni supprimé.
import { preparerRetenir } from './_secret.js'; // V3 : aucun mot de passe dans la mémoire (refus ou masquage en tête de retenirDiscussion)
import { notion, withRetry, config, DEFAULT_JOURNAL, surPageEcrite } from './_lib.js';
import { jetonServeur } from './_tri.js';
import { relancesDs } from './_relances.js'; import { syncCoeur, garderSource } from './_memoire_coeur.js'; // RET3 (C91) : lue dans le cœur = seul le Journal est relu dans Notion
import { versDossier, noter, ecrireFiche, dayParis, lirePageFiche, ecrirePageFiche } from './_dossiers.js';
import { lienPC } from './_outlookpc.js';
import { profilFiche, meilleureFiche, ficheDuProjet, tacheRegleeParEnvoi, objetNu, SEUIL_AUTO, SEUIL_COACH, QUESTION_UTILE, A_MOI } from './_liens.js';
// 26/11 (Franck : « les questions reviennent vite sans que je comprenne pourquoi ») : une question de lien par
// CONVERSATION et par fiche (objet sans « RE: », « TR: »), plus une par mail : un même échange posait 4 fois la même question.
export const cleLien = (titre, ficheId) => 'lien:' + String(ficheId || '').replace(/-/g, '').slice(0, 32) + ':' + objetNu(titre).slice(0, 80);
import { waitUntil } from '@vercel/functions';
import { fichierTechnique, garderOcr } from './_scans.js'; export { fichierTechnique }; // 04/12 : règle des fichiers techniques dans _scans.js
import { ligneFichier, syncOneDrive, reecrireRefus, garderRefus } from './_memoire_onedrive.js'; export { ligneFichier }; import { PRENOM } from './_config.js'; const ANCIEN_CHAMP = String(PRENOM || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); // 08/12 (IND1) : dit par l'utilisateur = « utilisateur » ; anciens échanges sous son prénom

const G = 'https://graph.microsoft.com/v1.0';
const base = () => (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const cle = () => (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
export const memoireActive = () => !!(base() && cle());

const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
const plat = (s) => String(s || '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
// 18/11 : couper au milieu d'un emoji laissait un demi-caractère que la base refusait (« Unicode low surrogate… ») :
// la synchro des mails échouait à chaque passage depuis le 17/11 9 h 30. On retire les demi-caractères isolés.
const propre = (s) => s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|\u0000/g, '');
export const coupe = (s, n) => { s = plat(s); return propre(s.length > n ? s.slice(0, n - 1) + '…' : s); };
const rich = (arr) => (arr || []).map((t) => t.plain_text || '').join('').trim();

// ---------- Base ----------
/** @param {string} path @param {{ method?: string, body?: any, prefer?: string, signal?: AbortSignal }} [opts] */ async function sb(path, { method = 'GET', body, prefer, signal } = {}) {
  if (!memoireActive()) throw Object.assign(new Error('mémoire pas branchée (SUPABASE_URL / SUPABASE_SERVICE_KEY manquants sur Vercel)'), { pasBranchee: true });
  const r = await fetch(base() + '/rest/v1/' + path, {
    method,
    headers: { apikey: cle(), Authorization: 'Bearer ' + cle(), 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}), ...(signal ? { signal } : {}) // 06/12 : signal = délai (mails envoyés : 15 s)
  });
  if (!r.ok) throw new Error('mémoire ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
// 04/12 : lecture directe de la mémoire (guichet des questions : fiches, journal)
export const lireMemoire = (path, opts) => sb(path, opts);
// 26/11 (Franck : « case rouge = introuvable partout ») : tous les fichiers OneDrive dont le nom cite une des années, où qu'ils soient.
export const PREFIXE_FICHIER = 'fichier:';
const FIN_FICHIER = 'fichies'; // 04/12 : « fichier; » donnait 0 fichier (la base ignore « : » et « ; » en triant) ; « fichies » suit tout « fichier… »
const FICHIERS_CACHE = new Map(); // 04/12 : 28 s pour LMNP 2025 → lecture gardée 10 min ; audit 04/12 (B5) : tableau marqué .pas_branchee ou .coupee ; { frais: true } relit
export async function fichiersDesAnnees(ans, o = {}) { const k = ans.join(','), c = FICHIERS_CACHE.get(k); if (!o.frais && c && Date.now() - c.t < 600000) return c.l; const l = fichiersLus(ans, o); FICHIERS_CACHE.set(k, { t: Date.now(), l }); l.catch(() => FICHIERS_CACHE.delete(k)); return l; }
export const filtreAnnees = /* audit 04/12 (H5) : titre OU dossier qui cite l'année (« LMNP25/Arles/2025/relevé.pdf ») */ (ans) => ans.flatMap((a) => [`titre.ilike.*${Number(a)}*`, `meta->>dossier.ilike.*${Number(a)}*`]).join(',');
async function fichiersLus(ans, { max = 20000 } = {}) {
  if (!memoireActive()) return Object.assign([], { pas_branchee: true });
  const ou = filtreAnnees(ans);
  const out = [];
  // 03/12 : pagination par identifiant (« id > dernier »), pas par décalage (coupure 57014) ; coupure : même page plus petite, 3 fois.
  // 04/12 : les fichiers ont tous un identifiant « fichier:… » : on lit seulement cette tranche de la clé primaire
  // (index déjà là), au lieu de parcourir les ~130 000 éléments en filtrant « source = document » (coupure 57014 par moments).
  let dernier = null, taille = 1000;
  while (out.length < max) {
    const apres = dernier === null ? `&id=gte.${encodeURIComponent(PREFIXE_FICHIER)}` : `&id=gt.${encodeURIComponent(dernier)}`;
    let page = null, essais = 0;
    for (;;) {
      try { page = await sb(`qg_memoire?select=id,titre,lien,dossier:meta->>dossier&source=eq.document&or=(${ou})${apres}&id=lt.${encodeURIComponent(FIN_FICHIER)}&order=id&limit=${taille}`); break; }
      catch (e) { if (!/57014|timeout/i.test(String(e.message)) || ++essais > 3) throw e; taille = Math.max(50, Math.floor(taille / 2)); }
    }
    out.push(...(page || []).map((x) => ({ nom: x.titre, lien: x.lien, dossier: x.dossier || (x.meta && x.meta.dossier) || '' })));
    if (!page || page.length < taille) break;
    dernier = page[page.length - 1].id; if (out.length >= max) return Object.assign(out, { coupee: true });
  }
  return out;
}
// audit 04/12 (H2) : ecrire renvoie les lignes VRAIMENT écrites ; refusées comptées ici. Audit 2 (F1) : et gardées (lignes, par id) pour être réécrites. Audit 4 (F1) : levée seulement par la même ligne, une ligne qui garde meta.ocr_texte, ou si elle n'avait pas de texte lu
export const REFUS = { n: 0, erreur: /** @type {string | null} */ (null), lignes: /** @type {Map<string, any>} */ (new Map()), lever(/** @type {any} */ x) { const r = REFUS.lignes.get(x.id); if (r && (!(r.meta || {}).ocr_texte || (x.meta || {}).ocr_texte || JSON.stringify({ ...r, maj: 0 }) === JSON.stringify({ ...x, maj: 0 }))) REFUS.lignes.delete(x.id); } };
export async function ecrire(lignes) {
  const parId = new Map();
  for (const x of lignes || []) if (x && x.id) parId.set(x.id, { ...x, maj: new Date().toISOString() }); // même id deux fois = refus de tout le paquet par Postgres : la dernière gagne
  const l = [...parId.values()]; let ecrites = 0;
  // une écriture par jeu de colonnes : une colonne absente (refs, fiche_id) n'est jamais écrasée
  const groupes = {};
  for (const x of l) { const k = Object.keys(x).sort().join(','); (groupes[k] = groupes[k] || []).push(x); }
  for (const [cols, g] of Object.entries(groupes)) {
    const url = 'qg_memoire?on_conflict=id&columns=' + encodeURIComponent(cols);
    const opts = { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal' };
    for (let i = 0; i < g.length; i += 200) {
      const paquet = g.slice(i, i + 200);
      // 18/11 : refus → ligne par ligne, seule la fautive sautée ; audit 3 (G-1) : refusée SEULE dans son paquet, elle levait (curseur bloqué) : REFUS aussi
      const refusee = (x, e1) => { REFUS.n++; REFUS.lignes.set(x.id, x); REFUS.erreur = String(x.id).slice(0, 60) + ' : ' + String(e1.message || e1).slice(0, 120); };
      try { await sb(url, { ...opts, body: paquet }); ecrites += paquet.length; for (const x of paquet) REFUS.lever(x); } catch (e) {
        if (e.pasBranchee) throw e;
        if (paquet.length === 1) { refusee(paquet[0], e); continue; }
        for (const x of paquet) { try { await sb(url, { ...opts, body: [x] }); ecrites++; REFUS.lever(x); } catch (e1) { refusee(x, e1); } }
      }
    }
  }
  return ecrites;
}
export async function effacer(ids) {
  for (let i = 0; i < ids.length; i += 100) {
    const liste = ids.slice(i, i + 100).map((x) => '"' + String(x).replace(/"/g, '') + '"').join(',');
    await sb('qg_memoire?id=in.(' + encodeURIComponent(liste) + ')', { method: 'DELETE', prefer: 'return=minimal' });
  }
}
export async function etatLire(k) {
  const r = await sb('qg_etat?select=valeur,maj&cle=eq.' + encodeURIComponent(k));
  return (r && r[0]) ? { ...r[0].valeur, _maj: r[0].maj } : {};
}
export async function etatEcrire(k, valeur) {
  await sb('qg_etat?on_conflict=cle', { method: 'POST', body: [{ cle: k, valeur, maj: new Date().toISOString() }], prefer: 'resolution=merge-duplicates,return=minimal' });
}

// ---------- Recherche ----------
export const SOURCES = ['mail_recu', 'mail_envoye', 'mail_pub', 'fiche', 'tache', 'journal', 'relance', 'document', 'discussion'];
export const SOURCES_DEFAUT = SOURCES.filter((s) => s !== 'mail_pub');
// « jusqu'au 17/11 » = toute la journée du 17/11 (une date seule valait minuit : la journée était perdue)
const finDeJour = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d + 'T23:59:59.999Z' : (d || null);
const tropLong = (e) => /57014|statement timeout/.test(String(e && e.message));
const MOTS_VIDES = new Set('le la les un une des du de d l au aux et ou en est sont pour par sur dans avec sans pas plus que qui quoi ce cette ces mon ma mes ton ta tes son sa ses as tu il elle on nous vous ils elles fait faire prêt prête début fin voir être avoir'.split(' '));
// mots les plus parlants d'une phrase (noms, lieux, numéros) : 3, puis 2, puis 1 ; jamais deux fois la même liste
export function motsForts(q) {
  const mots = [...new Set(String(q).toLowerCase().replace(/[«»"“”'’?!.,;:()\[\]📌📝🧵↩·…-]/g, ' ').split(/\s+/))]
    .filter((m) => m.length > 2 && !MOTS_VIDES.has(m) && !/^fil$|vercel|mon-qg/.test(m))
    .sort((a, b) => (Number(/\d/.test(b)) - Number(/\d/.test(a))) || b.length - a.length);
  const out = [];
  for (const k of [3, 2, 1]) { const l = mots.slice(0, k).join(' '); if (l && l !== String(q).trim().toLowerCase() && !out.includes(l)) out.push(l); }
  return out;
}
// 26/11 : lien qui ouvre le mail dans Outlook du PC (Outlook web reste dans « lien »)
const lienMailPC = (r) => (/^mail/.test(r.source || '') ? lienPC((r.meta && r.meta.mail_id) || r.lien) : null);
/** @param {any} question @param {{ sources?: string[], depuis?: string, jusqua?: string, limite?: number }} [opts] */ export async function chercher(question, { sources, depuis, jusqua, limite = 15 } = {}) {
  const src = (Array.isArray(sources) && sources.length ? sources : SOURCES_DEFAUT).filter((s) => SOURCES.includes(s));
  const n = Math.min(Math.max(Number(limite) || 15, 1), 50);
  const q = String(question || '').trim();
  let rows;
  if (q) {
    // 19/11 (« aucune mémoire quand j'ouvre Claude depuis une carte ») : avec 150 000 éléments, une phrase entière
    // (titre de carte, question du Coach) dépassait le temps permis par la base (erreur 57014) et Claude repartait de zéro.
    // En cas de dépassement, on recommence avec les 3, puis 2, puis 1 mots les plus parlants (les plus longs).
    const essais = [q, ...motsForts(q)];
    for (let i = 0; i < essais.length; i++) {
      try { rows = await sb('rpc/qg_chercher', { method: 'POST', body: { q: essais[i], sources: src, depuis: depuis || null, jusqua: finDeJour(jusqua), limite: n } }); break; } catch (e) {
        if (!tropLong(e) || i === essais.length - 1) throw e;
      }
    }
  } else {
    // 17/11 : sans mots (« les discussions d'aujourd'hui »), liste les plus récents de la période au lieu de répondre « question vide »
    const f = [`source=in.(${src.join(',')})`];
    if (depuis) f.push('quand=gte.' + encodeURIComponent(depuis));
    if (jusqua) f.push('quand=lte.' + encodeURIComponent(finDeJour(jusqua)));
    rows = ((await sb(`qg_memoire?select=id,source,titre,personnes,quand,lien,meta,texte&${f.join('&')}&order=quand.desc.nullslast&limit=${n}`)) || [])
      .map((r) => ({ ...r, extrait: r.texte }));
  }
  return (rows || []).map((r) => ({
    source: r.source, titre: r.titre, quand: r.quand ? String(r.quand).slice(0, 16).replace('T', ' ') : null,
    ...(r.personnes ? { personnes: coupe(r.personnes, 200) } : {}), extrait: coupe(r.extrait, 400), ...(r.lien ? { lien: r.lien } : {}), ...(lienMailPC(r) ? { lien_pc: lienMailPC(r) } : {}),
    ...(r.meta && Object.keys(r.meta).length ? { infos: r.meta } : {}), id: r.id
  }));
}
export async function elementComplet(id) {
  const r = await sb('qg_memoire?select=id,source,titre,personnes,texte,quand,lien,meta&id=eq.' + encodeURIComponent(id));
  const e = (r && r[0]) || null;
  return e && lienMailPC(e) ? { ...e, lien_pc: lienMailPC(e) } : e;
}
export async function etatMemoire() {
  const [e, n] = await Promise.all([
    etatLire('synchro').catch(() => ({})),
    fetch(base() + '/rest/v1/qg_memoire?select=id&limit=1', { headers: { apikey: cle(), Authorization: 'Bearer ' + cle(), Prefer: 'count=estimated' } }).then((r) => Number(String(r.headers.get('content-range') || '').split('/')[1]) || null).catch(() => null)
  ]);
  return { elements: n, derniere_synchro: e._maj || null, ...(e.retard ? { rattrapage_en_cours: true } : {}) };
}

// ---------- Discussions avec Claude (un dossier par discussion) ----------
const nouvelId = () => 'd' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 8);
export function ligneDiscussion(d) {
  const faits = (d.faits || []).map((f) => '- ' + f).join('\n');
  const echanges = (d.echanges || []).slice(-30).map((e) => `[${String(e.quand || '').slice(0, 16)}] ${PRENOM} : ${e.utilisateur ?? e[ANCIEN_CHAMP] ?? ''}\nClaude : ${e.claude || ''}`).join('\n');
  return { id: 'discussion:' + d.id, source: 'discussion', titre: d.titre || 'Discussion', personnes: d.sujets || '', texte: coupe([d.resume, faits, echanges].filter(Boolean).join('\n'), 12000), quand: d.maj || new Date().toISOString(), lien: null, meta: { discussion_id: d.id, debut: d.debut } };
}
export async function retenirDiscussion(a) {
  const ps = preparerRetenir(a); if ('erreur' in ps) return { ok: false, erreur: ps.erreur }; a = ps.a; const { masques, attention } = ps; // V3 : secret refusé, ou masqué (••••) dans les échanges
  const maintenant = new Date().toISOString();
  let d = null;
  if (a.discussion_id) { const r = await sb('qg_discussions?select=*&id=eq.' + encodeURIComponent(a.discussion_id)); d = r && r[0]; }
  if (!d) d = { id: a.discussion_id && /^[\w-]{4,60}$/.test(a.discussion_id) ? a.discussion_id : nouvelId(), titre: '', resume: '', faits: [], echanges: [], sujets: '', debut: maintenant, origine: a.origine || 'claude' };
  if (a.titre) d.titre = coupe(a.titre, 120);
  if (a.resume) d.resume = coupe(a.resume, 3000);
  if (a.sujets) d.sujets = coupe([d.sujets, a.sujets].filter(Boolean).join(' · '), 500);
  const faits = (Array.isArray(a.faits) ? a.faits : a.faits ? [a.faits] : []).map((f) => coupe(f, 400)).filter(Boolean);
  d.faits = [...(d.faits || []), ...faits.filter((f) => !(d.faits || []).includes(f))].slice(-120);
  const ditUtilisateur = a.utilisateur ?? a[ANCIEN_CHAMP]; if (ditUtilisateur || a.claude) d.echanges = [...(d.echanges || []), { quand: maintenant, utilisateur: coupe(ditUtilisateur, 1500), claude: coupe(a.claude, 1500) }].slice(-200);
  d.maj = maintenant;
  if (!d.titre) d.titre = coupe(ditUtilisateur || d.resume || 'Discussion', 80);
  await sb('qg_discussions?on_conflict=id', { method: 'POST', body: [d], prefer: 'resolution=merge-duplicates,return=minimal' });
  await ecrire([ligneDiscussion(d)]);
  return { ok: true, discussion_id: d.id, titre: d.titre, faits_retenus: d.faits.length, echanges: d.echanges.length, ...(masques ? { masques, attention } : {}) };
}
export async function dernieresDiscussions(n = 8) {
  const r = await sb(`qg_discussions?select=id,titre,resume,maj&order=maj.desc&limit=${n}`);
  return (r || []).map((d) => ({ id: d.id, quand: String(d.maj).slice(0, 16).replace('T', ' '), titre: d.titre, resume: coupe(d.resume, 300) }));
}
// 17/11 (demande de Franck : « pas repartir de zéro à chaque fois ») : fil d'une carte de Mon QG.
// Le bouton Claude d'une carte envoie « 🧵 fil-xxxx » : Claude retient la discussion sous cet id, et la fois suivante
// le bouton renvoie le dernier point (resume) pour que la nouvelle discussion reprenne là où la précédente s'est arrêtée.
export const estFil = (id) => /^fil-[a-z0-9]{4,20}$/.test(String(id || ''));
export async function filsCartes(jours = 120) {
  const depuis = new Date(Date.now() - jours * 86400000).toISOString();
  const r = await sb(`qg_discussions?select=id,resume,maj&id=like.fil-*&maj=gte.${encodeURIComponent(depuis)}&order=maj.desc&limit=500`);
  const out = {};
  for (const d of r || []) if (estFil(d.id) && d.resume) out[d.id] = { resume: coupe(d.resume, 300), maj: d.maj };
  return out;
}
export async function discussionComplete(id) {
  const r = await sb('qg_discussions?select=*&id=eq.' + encodeURIComponent(id));
  return (r && r[0]) || null;
}

// ---------- Mails (Outlook, tous dossiers) ----------
const adr = (x) => { const e = (x && x.emailAddress) || {}; return [e.name, e.address && '<' + e.address + '>'].filter(Boolean).join(' '); };
export function ligneMail(m, dossiers = {}) {
  const dossier = dossiers[m.parentFolderId] || '';
  const envoye = dossier === 'sentitems' || A_MOI.test(String(((m.from || {}).emailAddress || {}).address || '').trim()); // audit 04/12 (H8) : de Franck = envoyé, même rangé dans Archive
  const pub = /sans int[ée]r[êe]t|courrier ind[ée]sirable|junk/i.test(dossiers['nom:' + m.parentFolderId] || '') || dossier === 'junkemail';
  const pjs = (m.attachments || []).map((p) => p.name).filter(Boolean);
  const corps = (m.body && m.body.content) || m.bodyPreview || '';
  // 25/11 (base Supabase gratuite pleine, accord de Franck) : mail de plus de 3 ans = début du texte seulement (500 car.).
  // Sujet, personnes, date, pièces jointes et lien vers le mail entier dans Outlook restent.
  const date = (envoye ? m.sentDateTime : m.receivedDateTime) || m.receivedDateTime || '';
  const vieux = date && Date.now() - +new Date(date) > 3 * 365.25 * 86400000;
  return {
    id: 'mail:' + m.id,
    source: envoye ? 'mail_envoye' : pub ? 'mail_pub' : 'mail_recu',
    titre: coupe(m.subject || '(sans objet)', 300),
    personnes: coupe([adr(m.from), ...(m.toRecipients || []).map(adr), ...(m.ccRecipients || []).map(adr)].filter(Boolean).join(', '), 1000),
    texte: coupe((pjs.length ? 'Pièces jointes : ' + pjs.join(', ') + '\n' : '') + (pub ? String(m.bodyPreview || '') : corps), pub ? 300 : vieux ? 500 : 3500),
    quand: (envoye ? m.sentDateTime : m.receivedDateTime) || m.receivedDateTime || null,
    lien: m.webLink || null,
    meta: { mail_id: m.id, dossier: dossiers['nom:' + m.parentFolderId] || dossier || null, ...(pjs.length ? { pieces_jointes: pjs.slice(0, 10) } : {}), ...(m.conversationId ? { conv: m.conversationId } : {}), ...(dossier === 'deleteditems' ? { supprime: true } : {}) }
  };
}
async function graph(at, url, headers = {}) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { headers: { Authorization: 'Bearer ' + at, ...headers } });
  if (!r.ok) throw Object.assign(new Error('Microsoft ' + r.status + ' ' + (await r.text()).slice(0, 160)), { status: r.status });
  return r.json();
}
async function dossiersMail(at) {
  const out = {};
  for (const k of ['sentitems', 'deleteditems', 'junkemail', 'drafts', 'inbox', 'archive']) {
    const f = await graph(at, `/me/mailFolders/${k}?$select=id,displayName`).catch(() => null);
    if (f) { out[f.id] = k; out['nom:' + f.id] = f.displayName; }
  }
  let url = '/me/mailFolders?$top=100&$select=id,displayName,childFolderCount&includeHiddenFolders=false';
  const aVoir = [];
  for (let n = 0; url && n < 10; n++) {
    const d = await graph(at, url).catch(() => null);
    if (!d) break;
    for (const f of d.value || []) { out['nom:' + f.id] = out['nom:' + f.id] || f.displayName; if (f.childFolderCount) aVoir.push(f); }
    url = d['@odata.nextLink'] || null;
  }
  for (const p of aVoir.slice(0, 40)) {
    const d = await graph(at, `/me/mailFolders/${p.id}/childFolders?$top=100&$select=id,displayName`).catch(() => null);
    for (const f of (d && d.value) || []) out['nom:' + f.id] = p.displayName + '/' + f.displayName;
  }
  return out;
}
const CHAMPS_MAIL = 'id,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,lastModifiedDateTime,parentFolderId,conversationId,webLink,isDraft,bodyPreview,body,hasAttachments,internetMessageId';
async function syncMails(fin, stats) {
  const at = await jetonServeur();
  if (!at) { stats.mails_erreur = 'connexion Outlook à refaire dans Mon QG'; return false; }
  const e = await etatLire('mails');
  let dossiers = e.dossiers, dossiersLe = e.dossiersLe;
  let curseur = e.depuis || '2000-01-01T00:00:00Z', sansPJ = !!e.sansPJ, n = 0;
  const sauver = () => etatEcrire('mails', { depuis: curseur, dossiers, dossiersLe, sansPJ });
  // 18/11 : la liste des dossiers (jusqu'à ~56 appels) est gardée tout de suite, pas seulement en fin d'historique
  if (!dossiers || !dossiersLe || Date.now() - +new Date(dossiersLe) > 86400000) {
    dossiers = await dossiersMail(at); dossiersLe = new Date().toISOString(); await sauver();
  }
  const PJ = '&$expand=' + encodeURIComponent('attachments($select=name)');
  const hdr = { Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' };
  const requete = (filtre, sens) => `/me/messages?$filter=${encodeURIComponent(filtre)}&$orderby=lastModifiedDateTime ${sens}&$top=50&$select=${CHAMPS_MAIL}${sansPJ ? '' : PJ}`;
  // une page : écrite dans la mémoire ; $expand refusé (400) -> on continue sans les noms de pièces jointes
  const lot = async (u) => {
    let d;
    try { d = await graph(at, u, hdr); } catch (er) {
      if (sansPJ || er.status !== 400) throw er;
      sansPJ = true; await sauver();
      d = await graph(at, u.replace(PJ, ''), hdr);
    }
    const msgs = (d.value || []).filter((m) => !m.isDraft && dossiers[m.parentFolderId] !== 'drafts');
    n += await ecrireRelie(msgs.map((m) => ligneMail(m, dossiers)));
    const suiv = d['@odata.nextLink'] || null;
    return { der: (d.value || []).slice(-1)[0], suiv: suiv && sansPJ ? suiv.replace(PJ, '') : suiv };
  };
  // 18/11 (raté syndic Montévrain : mails du 07 au 12/11 absents de la mémoire) : l'historique partait de 2000 et n'en
  // était qu'à 2022. D'abord les mails RÉCENTS : les nouveautés depuis le dernier passage (haut), puis la descente du
  // plus récent au plus ancien sur 2 ans (bas). L'historique ne fait ensuite que ce qui est plus vieux que « bas ».
  const r = await etatLire('mails_recents').catch(() => ({}));
  const rec = { haut: r.haut || null, bas: r.bas || null, fini: !!r.fini };
  const limite = new Date(Date.now() - 730 * 86400000).toISOString();
  const debut = new Date().toISOString();
  if (rec.haut) {
    let u = requete(`lastModifiedDateTime ge ${rec.haut}`, 'asc');
    while (u && Date.now() < fin) {
      const { der, suiv } = await lot(u);
      if (der && der.lastModifiedDateTime) rec.haut = der.lastModifiedDateTime;
      u = suiv;
      await etatEcrire('mails_recents', rec);
    }
  } else { rec.haut = debut; await etatEcrire('mails_recents', rec); }
  if (!rec.fini) {
    let u = /** @type {string | null} */ (requete(`lastModifiedDateTime lt ${rec.bas || debut}`, 'desc'));
    while (u && Date.now() < fin) {
      const { der, suiv } = await lot(u);
      if (der && der.lastModifiedDateTime) rec.bas = der.lastModifiedDateTime;
      u = suiv;
      if (!u || (rec.bas && (rec.bas < limite || rec.bas <= curseur))) { rec.fini = true; u = null; }
      await etatEcrire('mails_recents', rec);
    }
    if (!rec.fini) { stats.mails = n; return true; }
  }
  // historique : seulement le plus vieux que « bas » (le reste est déjà fait par la descente)
  const plafond = rec.bas || debut;
  let url = curseur < plafond ? requete(`lastModifiedDateTime ge ${curseur} and lastModifiedDateTime lt ${plafond}`, 'asc') : null;
  let suite = false;
  while (url) {
    if (Date.now() > fin) { suite = true; break; }
    const { der, suiv } = await lot(url);
    if (der && der.lastModifiedDateTime) curseur = der.lastModifiedDateTime;
    url = suiv;
    if (!url) curseur = plafond;
    await sauver();
  }
  stats.mails = n;
  return suite;
}

// ---------- Notion (fiches, tâches, journal, relances) ----------
function valeur(p) {
  if (!p) return '';
  switch (p.type) {
    case 'title': return rich(p.title);
    case 'rich_text': return rich(p.rich_text);
    case 'select': return (p.select && p.select.name) || '';
    case 'multi_select': return (p.multi_select || []).map((x) => x.name).join(', ');
    case 'status': return (p.status && p.status.name) || '';
    case 'date': return (p.date && p.date.start) || '';
    case 'checkbox': return p.checkbox ? 'oui' : '';
    case 'number': return p.number == null ? '' : String(p.number);
    case 'email': return p.email || '';
    case 'phone_number': return p.phone_number || '';
    case 'url': return p.url || '';
    default: return '';
  }
}
const relId = (p) => (p && p.type === 'relation' && p.relation && p.relation[0] && p.relation[0].id) || null;
export function ligneNotion(page, genre) {
  const props = page.properties || {};
  const t = Object.values(props).find((v) => v && v.type === 'title');
  const titre = t ? rich(t.title) : '(sans titre)';
  const type = valeur(props.Type);
  const source = genre === 'journal' ? 'journal' : genre === 'relance' ? 'relance' : type === 'Projet' ? 'fiche' : 'tache';
  const corps = Object.entries(props).filter(([, v]) => v && v.type !== 'title').map(([k, v]) => [k, valeur(v)]).filter(([, v]) => v).map(([k, v]) => k + ' : ' + v).join('\n');
  const quand = valeur(props.Quand) || valeur(props.Date) || page.last_edited_time;
  const archive = !!(props['Archivé'] && props['Archivé'].checkbox);
  const meta = /** @type {any} */ ({ notion_id: page.id, ...(type ? { type } : {}), ...(archive ? { clos: true } : {}), modifie: page.last_edited_time });
  if (source === 'fiche') meta.dossier = versDossier(page);
  if (source === 'tache') {
    const parent = relId(props['Projet parent']);
    if (parent) meta.parent = parent;
    if (valeur(props.Date)) meta.date = valeur(props.Date).slice(0, 16);
    const io = valeur(props['Id Outlook']).trim().split(/\s+/)[0];
    if (io) meta.id_outlook = io;
    if (page.created_time) meta.cree = page.created_time;
  }
  if (source === 'relance') Object.assign(meta, { statut: valeur(props.Statut) || null, prochaine: valeur(props['Prochaine relance']) || null, projet: valeur(props.Projet) || null });
  if (source === 'journal' && valeur(props.Statut)) meta.statut = valeur(props.Statut);
  return { id: 'notion:' + page.id, source, titre: coupe(titre, 300), personnes: coupe(valeur(props.Contact) || valeur(props.De) || '', 300), texte: coupe(corps, 6000), quand: quand || null, lien: page.url || null, meta };
}
// Références d'une fiche (n° client, contrats, téléphones…) : rangées dans le corps de la page Notion
async function refsDeFiche(id) {
  const out = [];
  let cursor, n = 0;
  do {
    const r = await withRetry(() => notion(`blocks/${id}/children?page_size=100${cursor ? '&start_cursor=' + cursor : ''}`));
    for (const b of r.results || []) { const v = b[b.type] || {}; const t = rich(v.rich_text); if (t) out.push(t); }
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && ++n < 3);
  return out.join('\n').slice(0, 6000);
}

// ---------- Liens fiche <-> éléments (calculés à l'écriture) ----------
let PROFILS = { at: 0, l: /** @type {any} */ (null) };
export async function profilsFiches({ frais = false } = {}) {
  if (!frais && PROFILS.l && Date.now() - PROFILS.at < 30000) return PROFILS.l;
  const r = await sb('qg_memoire?select=id,titre,refs,meta&source=eq.fiche&limit=2000');
  PROFILS = { at: Date.now(), l: (r || []).map((f) => profilFiche({ id: f.id.replace(/^notion:/, ''), titre: f.titre, refs: f.refs, dossier: (f.meta || {}).dossier, clos: !!(f.meta || {}).clos })) };
  return PROFILS.l;
}
const A_RELIER = new Set(['mail_recu', 'mail_envoye', 'tache', 'relance', 'journal', 'discussion']);
// Calcule fiche_id (lien automatique, 80 % et plus) ; renvoie les cas à 50-80 % pour le Coach
export function relier(lignes, profils) {
  const doutes = [];
  for (const l of lignes) {
    if (!A_RELIER.has(l.source)) continue;
    if (l.source === 'tache' && l.meta && l.meta.parent) { l.fiche_id = l.meta.parent; l.lien_score = 1; continue; } // lien posé à la main (Projet parent)
    const fp = l.source === 'relance' && l.meta && l.meta.projet ? ficheDuProjet(l.meta.projet, profils) : null;
    if (fp) { l.fiche_id = fp.id; l.lien_score = 0.9; continue; }
    const el = { titre: [l.titre, l.meta && l.meta.projet].filter(Boolean).join(' · '), texte: l.source === 'journal' || l.source === 'discussion' ? String(l.texte || '').slice(0, 800) : l.texte, personnes: l.personnes };
    const m = /** @type {any} */ (meilleureFiche(el, profils));
    if (m.mode === 'auto') { l.fiche_id = m.fiche_id; l.lien_score = m.score; }
    // 17/11 19 h 45 (Franck : « que des informations avec de l'intérêt ») : le Coach ne demande un lien que si une PERSONNE
    // du sujet est dans l'élément (adresse, nom) ; jamais pour des mots du titre ou un numéro seuls (newsletters, pubs)
    else if (m.mode === 'coach' && QUESTION_UTILE.test(m.pourquoi || '')) doutes.push({ ligne: l, ...m });
  }
  return doutes;
}
// D173 (15/12, Franck : « tes questions sont trop vagues ») : la question « ce mail concerne-t-il ce dossier ? » dit de quoi parle
// le mail (qui, quand, début du texte lu dans le mail), pas seulement son objet ni un pourcentage.
/** @param {any} d */
export function resumeLien(d) {
  const l = d.ligne || {}, mail = String(l.source || '').startsWith('mail');
  const qui = l.source === 'mail_envoye' ? 'toi' : String(l.personnes || '').split(',')[0].trim();
  const quand = l.quand ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(new Date(l.quand)) : '';
  const texte = plat(String(l.texte || '').replace(/^Pi[èe]ces jointes : [^\n]*\n?/i, '')).replace(/\s+/g, ' ');
  const tete = [mail ? 'Mail' : 'Élément', qui && (l.source === 'mail_envoye' ? 'envoyé par toi' : 'de ' + qui), quand && 'du ' + quand].filter(Boolean).join(' ');
  return coupe(`${tete}${texte ? ' : « ' + coupe(texte, 110) + ' »' : ''}. Oui = je le range dans ce dossier.`, 160);
}
export async function ecrireRelie(lignes, { coach = false } = {}) {
  const profils = await profilsFiches().catch(() => []);
  const doutes = profils.length ? relier(lignes, profils) : [];
  const n = await ecrire(lignes);
  if (coach) for (const d of doutes.slice(0, 3)) await questionCoach(`« ${coupe(d.ligne.titre, 70)} » concerne-t-il le dossier « ${coupe(d.titre, 50)} » ?`, resumeLien(d), cleLien(d.ligne.titre, d.fiche_id), { fiche: d.fiche_id, mail: (d.ligne.meta || {}).mail_id || null, fil: (d.ligne.meta || {}).conv || null, objet: d.ligne.source.startsWith('mail') ? d.ligne.titre : null, qui: d.ligne.source === 'mail_envoye' ? 'toi' : String(d.ligne.personnes || '').split(',')[0] || null, quand: d.ligne.quand || null, envoye: d.ligne.source === 'mail_envoye' }).catch(() => {});
  return n;
}
// Question « ce mail / cet élément concerne-t-il ce sujet ? » : 04/12 (règle A) elle passe par le guichet unique
// (api/_coeur/guichet.js) ; plus rien n'est écrit dans le Journal Notion. Sans cœur branché : pas de question.
export async function questionCoach(titre, resume, cleUnique, lien = {}) {
  const { baseActive } = await import('./_coeur/base.js');
  if (!baseActive()) return false;
  const { coeur } = await import('./_coeur/index.js');
  const r = await coeur({ qui: 'memoire' }).poserQuestion({
    cle: 'coach:' + cleUnique, texte: titre, action: { type: lien.type || 'coach_lien', fiche: lien.fiche || null, mail: lien.mail || null },
    contexte: { titre: coupe(titre, 80), sous: coupe(resume, 160), objet: lien.objet || null, qui: lien.qui || null, quand: lien.quand || null, fil: lien.fil || null, mail_id: lien.mail || null, mail_envoye: !!lien.envoye, source: 'lien' }
  });
  return !!r.nouvelle;
}

// ---------- Index tenu à jour à CHAQUE écriture Notion faite par Mon QG (appli, Claude, tri) ----------
// La page renvoyée par Notion après l'écriture suffit : pas de relecture.
const genreDe = (page) => {
  const ds = cleanDs(page.parent && (page.parent.data_source_id || page.parent.database_id));
  if (ds && ds === cleanDs(journalDs())) return 'journal';
  if (ds && ds === cleanDs(relancesDs())) return 'relance';
  if (ds && ds === cleanDs(config().dataSource)) return 'liste';
  return null;
};
const cleanDs = (x) => String(x || '').replace(/-/g, '').toLowerCase();
export async function indexerPage(page) {
  if (!memoireActive() || !page || page.object !== 'page') return false;
  const genre = genreDe(page);
  if (!genre) return false;
  if (page.in_trash || page.archived) { await effacer(['notion:' + page.id]); return true; }
  const l = ligneNotion(page, genre);
  await ecrireRelie([l], { coach: l.source === 'tache' });
  if (l.source === 'fiche') PROFILS.at = 0;
  return true;
}
surPageEcrite((page) => { if (memoireActive()) waitUntil(indexerPage(page).catch((e) => console.warn('index page', e.message))); });

async function syncNotion(fin, stats) {
  const sources = [[config().dataSource, 'liste'], [journalDs(), 'journal'], [relancesDs(), 'relance']].filter(([ds, g]) => ds && garderSource(g));
  let n = 0, suite = false;
  for (const [ds, genre] of sources) {
    const k = 'notion:' + ds;
    const e = await etatLire(k);
    let curseur = e.depuis || '2000-01-01T00:00:00.000Z';
    let start;
    do {
      if (Date.now() > fin) { suite = true; break; }
      const d = await withRetry(() => notion(`data_sources/${ds}/query`, 'POST', {
        page_size: 100, sorts: [{ timestamp: 'last_edited_time', direction: 'ascending' }],
        filter: { timestamp: 'last_edited_time', last_edited_time: { on_or_after: curseur } }, ...(start ? { start_cursor: start } : {})
      }));
      const pages = (d.results || []).filter((p) => p.object === 'page');
      const vivantes = pages.filter((p) => !p.in_trash && !p.archived);
      const lignes = vivantes.map((p) => ligneNotion(p, genre));
      for (const l of lignes.filter((x) => x.source === 'fiche')) { const r = await refsDeFiche(l.meta.notion_id).catch(() => null); if (r !== null) l.refs = r; } // audit 2 : lecture ratée ≠ refs vides
      if (lignes.some((x) => x.source === 'fiche')) { await ecrire(lignes.filter((x) => x.source === 'fiche')); PROFILS.at = 0; }
      n += await ecrireRelie(lignes.filter((x) => x.source !== 'fiche'));
      n += lignes.filter((x) => x.source === 'fiche').length;
      const jetees = pages.filter((p) => p.in_trash || p.archived).map((p) => 'notion:' + p.id);
      if (jetees.length) await effacer(jetees);
      const der = pages.slice(-1)[0];
      if (der) curseur = der.last_edited_time;
      start = d.has_more ? d.next_cursor : null;
      await etatEcrire(k, { depuis: curseur });
    } while (start);
  }
  stats.notion = n;
  return suite;
}

// ---------- OneDrive (noms et dossiers des fichiers) : synchro dans api/_memoire_onedrive.js ----------
export async function indexerFichier(item) { // audit 04/12 (M12) : fichier rangé (ranger_piece_jointe, dezipper) en mémoire tout de suite ; liste par année oubliée
  if (!memoireActive() || !item || !item.id || fichierTechnique(item)) return 0;
  const n = await ecrire(await garderOcr([ligneFichier(item)], sb)); FICHIERS_CACHE.clear(); return n;
}

// ---------- Synchronisation ----------
// budgetMs : temps maximum (les fonctions Vercel s'arrêtent à 60 s). Chaque partie reprend où elle s'était arrêtée.
// Un seul passage à la fois (verrou de 70 s) ; les écritures sont sans doublon (même id = mise à jour).
export async function synchroniser({ budgetMs = 45000, parties = ['notion', 'mails', 'onedrive'], force = false } = {}) {
  if (!memoireActive()) return { ok: false, erreur: 'mémoire pas branchée' };
  const debut = Date.now();
  const fin = debut + budgetMs;
  const v = await etatLire('verrou').catch(() => ({}));
  if (!force && v.jusqua && new Date(v.jusqua) > new Date()) return { ok: true, deja_en_cours: true };
  await etatEcrire('verrou', { jusqua: new Date(fin + 25000).toISOString() });
  const stats = /** @type {any} */ ({});
  let suite = false; REFUS.n = 0; REFUS.erreur = null;
  const essais = await reecrireRefus();
  const etapes = { notion: async (/** @type {number} */ f, /** @type {any} */ s) => { const a = await syncNotion(f, s); return (await syncCoeur(f, s)) || a; }, mails: syncMails, onedrive: syncOneDrive };
  // 18/11 : les mails (gros rattrapage) passent en dernier et laissent 8 s pour relier les mails aux fiches :
  // avant, ils prenaient tout le budget, OneDrive n'était plus jamais synchronisé et la liaison dépassait les 60 s de Vercel.
  const ordre = ['notion', 'onedrive', 'mails'].filter((p) => parties.includes(p));
  for (const p of ordre) {
    if (Date.now() > fin) { suite = true; break; }
    const finEtape = p === 'mails' && parties.includes('notion') ? fin - 8000 : p === 'onedrive' && parties.includes('mails') ? Math.min(fin, Date.now() + budgetMs / 3) : fin; // C116 : OneDrive et ses lots de scans au plus 1/3, les mails ne sont plus affamés
    try { if (await etapes[p](finEtape, stats)) suite = true; } catch (e) { stats[p + '_erreur'] = String(e.message || e).slice(0, 200); console.warn('mémoire', p, e.message); }
  }
  // 26/11 : 130 coupures « 60 s dépassées » en 7 jours : la liaison partait même à 1 s de la fin du budget
  if (Date.now() < fin - 8000 && parties.includes('notion')) { try { stats.relies = await relierRecents(); } catch (e) { stats.relier_erreur = e.message; } }
  if (REFUS.n) { stats.lignes_refusees = REFUS.n; stats.refus_exemple = REFUS.erreur; } await garderRefus(essais, stats); await etatEcrire('verrou', {});
  if (parties.length === 3) await etatEcrire('synchro', { ...stats, retard: suite, duree_s: Math.round((Date.now() - debut) / 1000) }).catch(() => {});
  return { ok: true, suite, ...stats, duree_s: Math.round((Date.now() - debut) / 1000) };
}

// ---------- Lecture rapide (un appel, sans Notion) ----------
// Sujet complet : fiche + tâches ouvertes + relances + mails reliés + journal + discussions
/** @param {{ recherche?: string, id?: string }} [opts] */ export async function sujetComplet({ recherche, id } = {}) {
  return sb('rpc/qg_sujet', { method: 'POST', body: { q: recherche || null, fid: id || null } });
}
// Fiches ouvertes (même forme que dossiersOuverts) pour le sommaire de lire_en_premier
export async function dossiersRapides() {
  const r = await sb('qg_memoire?select=meta&source=eq.fiche&meta->>clos=is.null&limit=2000');
  const l = (r || []).map((x) => (x.meta || {}).dossier).filter((d) => d && d.id && !d.archive);
  return l.length ? l : null;
}
export async function journalRapide(type, depuis, n = 25) {
  const r = await sb(`qg_memoire?select=titre,texte,quand,meta&source=eq.journal&meta->>type=eq.${encodeURIComponent(type)}&quand=gte.${encodeURIComponent(depuis)}&order=quand.desc&limit=${n}`);
  return (r || []).map((x) => ({ quand: String(x.quand || '').slice(0, 10), titre: x.titre, resume: (String(x.texte || '').match(/Résumé : ([^\n]*)/) || [])[1] || null }));
}

// ---------- Mail ENVOYÉ par Franck : rattaché à sa fiche et tâche cochée, dès l'envoi ----------
const rt = (s) => ({ rich_text: s ? [{ type: 'text', text: { content: String(s).slice(0, 1990) } }] : [] });
async function noterSurFiche(ficheId, m, sens) {
  const page = await lirePageFiche(ficheId); // 04/12 : fiche du cœur, copie Notion ensuite
  const d = versDossier(page);
  const quand = sens === 'envoyé' ? m.sentDateTime : m.receivedDateTime;
  const jour = dayParis(new Date(quand));
  if (d.dernierFait && d.dernierFait >= jour && (d.fiche.histo || []).some((h) => h.includes(String(m.subject || '').slice(0, 40)))) return false; // déjà noté
  const qui = sens === 'envoyé' ? (((m.toRecipients || [])[0] || {}).emailAddress || {}) : ((m.from || {}).emailAddress || {});
  const f = noter(d.fiche, jour, `mail ${sens} ${sens === 'envoyé' ? 'à' : 'de'} ${qui.name || qui.address || 'contact'} : « ${String(m.subject || '').slice(0, 80)} »`);
  const props = { 'Détail': rt(ecrireFiche(f)), 'Envoyé le': { date: { start: jour } }, 'Nombre de relances': { number: 0 } };
  if (sens === 'envoyé') props['Reporté au'] = { date: { start: dayParis(new Date(new Date(quand).getTime() + 4 * 86400000)) } };
  await ecrirePageFiche(ficheId, props);
  return true;
}
// 04/12 : tâches ouvertes lues dans le cœur (la vérité) ; l'index de la mémoire seulement sans base.
// id = id de la copie Notion s'il y en a une (anciens appelants), sinon id du cœur ; coeur_id toujours donné.
async function tachesDuCoeur() {
  const QG = await import('./_coeur/claude.js');
  if (!QG.actif()) return null;
  return (await QG.k().base.lire('qg_taches', { statut: 'ouverte' })).map((x) => ({ id: x.notion_id || x.id, coeur_id: x.id, notion_id: x.notion_id || null, titre: x.titre, detail: x.detail || '',
    cree: x.cree_le || null, id_outlook: String(x.source_id || '').startsWith('outlook:') ? x.source_id.slice(8) : null, fiche_id: x.dossier_id || null }));
}
export async function tachesOuvertes() {
  const duCoeur = await tachesDuCoeur().catch((e) => { console.warn('tâches du cœur', e.message); return null; });
  const r = duCoeur ? [] : await sb('qg_memoire?select=id,titre,texte,quand,meta,fiche_id&source=eq.tache&meta->>clos=is.null&limit=1000');
  const t = duCoeur || (r || []).map((x) => ({ id: x.id.replace(/^notion:/, ''), titre: x.titre, detail: (String(x.texte || '').match(/Détail : ([^\n]*)/) || [])[1] || '', cree: (x.meta || {}).cree || null, id_outlook: (x.meta || {}).id_outlook || null, fiche_id: x.fiche_id || (x.meta || {}).parent || null }));
  // conversation du mail de chaque tâche « mail » (lue dans l'index, sans Outlook)
  const ids = t.filter((x) => x.id_outlook).map((x) => '"mail:' + x.id_outlook.replace(/"/g, '') + '"');
  if (ids.length) {
    const ms = await sb('qg_memoire?select=id,titre,personnes,meta&id=in.(' + encodeURIComponent(ids.join(',')) + ')').catch(() => []);
    const parId = Object.fromEntries((ms || []).map((m) => [m.id.slice(5), m]));
    for (const x of t) {
      const m = x.id_outlook && parId[x.id_outlook];
      if (!x.id_outlook) continue;
      x.conv = (m && (m.meta || {}).conv) || null;
      // objet et expéditeur du mail (1re personne = l'expéditeur) : la réponse peut changer de conversation dans Outlook
      if (m) { x.mail_objet = m.titre || ''; x.mail_de = (String(m.personnes || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [''])[0]; }
    }
  }
  return t;
}
// 26/11 : Outlook prévient avec l'id « ordinaire » du mail (AAMk…), la synchro l'enregistre avec l'id « fixe » (AAkALg…) :
// chaque mail reçu ou envoyé était gardé DEUX fois dans la mémoire (et le Coach posait deux fois la même question).
// On convertit toujours vers l'id fixe avant de lire le mail.
export async function idFixe(at, id) {
  if (!/^AAMk/.test(String(id || ''))) return id;
  const r = await fetch(G + '/me/translateExchangeIds', { method: 'POST', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ inputIds: [id], sourceIdType: 'restId', targetIdType: 'restImmutableEntryId' }) }).catch(() => null);
  const d = r && r.ok ? await r.json().catch(() => ({})) : {};
  return ((d.value || [])[0] || {}).targetId || id;
}
/** @param {any} messageId @param {{ at?: string }} [opts] */ export async function apresEnvoi(messageId, { at: atDonne } = {}) {
  if (!memoireActive()) return { ok: false, erreur: 'mémoire pas branchée' };
  const at = atDonne || await jetonServeur();
  if (!at) return { ok: false, erreur: 'Outlook' };
  messageId = await idFixe(at, messageId);
  const m = await graph(at, `/me/messages/${encodeURIComponent(messageId)}?$select=${CHAMPS_MAIL}`, { Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' });
  if (m.isDraft) return { ok: true, brouillon: true };
  // 27/11 refonte : brouillon de Claude lié à une tâche → tâche cochée + une question « tu attends une réponse ? »
  let brouillonLie = null;
  try {
    const { coeur } = await import('./_coeur/index.js');
    brouillonLie = await (await import('./_coeur/brouillons.js')).envoiTraite(coeur({ qui: 'envoi' }), messageId, m);
  } catch (e) { console.warn('brouillon lié :', e.message); }
  const dossiers = (await etatLire('mails').catch(() => ({}))).dossiers || {};
  const l = ligneMail(m, dossiers);
  l.source = 'mail_envoye';
  const profils = await profilsFiches({ frais: true });
  const lien = /** @type {any} */ (meilleureFiche({ titre: l.titre, texte: l.texte, personnes: l.personnes }, profils));
  if (lien.mode === 'auto') { l.fiche_id = lien.fiche_id; l.lien_score = lien.score; }
  await ecrire([l]);
  const out = { ok: true, mail: m.subject, fiche: /** @type {any} */ (null), taches_cochees: /** @type {any[]} */ ([]), questions: /** @type {string[]} */ ([]), ...(brouillonLie ? { brouillon_lie: brouillonLie } : {}) };
  if (lien.mode === 'auto') { out.fiche = { id: lien.fiche_id, titre: lien.titre, score: lien.score, pourquoi: lien.pourquoi }; await noterSurFiche(lien.fiche_id, m, 'envoyé').catch((e) => console.warn('fiche envoi', e.message)); }
  else if (lien.mode === 'coach' && QUESTION_UTILE.test(lien.pourquoi || '')) { if (await questionCoach(`Ton mail « ${coupe(m.subject, 60)} » concerne-t-il « ${coupe(lien.titre, 50)} » ?`, `Lien proposé à ${Math.round(lien.score * 100)} % (${lien.pourquoi}).`, cleLien(m.subject, lien.fiche_id), { fiche: lien.fiche_id, mail: m.id, fil: m.conversationId, objet: m.subject, qui: 'toi', quand: m.sentDateTime, envoye: true }).catch(() => false)) out.questions.push('fiche ' + lien.titre); }
  // tâches réglées par ce mail
  const envoi = { ...m, texte: (m.body && m.body.content) || m.bodyPreview || '' };
  const notes = (await tachesOuvertes()).map((t) => ({ t, ...tacheRegleeParEnvoi(t, envoi) })).filter((x) => x.score >= SEUIL_COACH).sort((a, b) => b.score - a.score);
  // 03/12 (Franck) : cochée seule seulement si c'est sûr à 90 % (même règle que les doublons) ; en dessous, une question
  const SEUIL_COCHER = 0.9;
  const sures = notes.filter((x) => x.score >= SEUIL_COCHER);
  if (sures.length <= 3) { // garde-fou : plus de 3 d'un coup = règle qui s'emballe, rien coché
    const { modifierItem } = await import('./_cascade.js');
    for (const x of sures) {
      if (x.t.coeur_id) { // 04/12 : cochée dans le cœur d'abord, la copie Notion suit (s'il y en a une)
        await (await import('./_coeur/claude.js')).k().terminerTache(x.t.coeur_id, { dominos: false }); // C121 : geste de robot = aucun domino
        if (x.t.notion_id) await modifierItem(x.t.notion_id, { archived: true, faitLe: dayParis(new Date()) }, { dominos: false }).catch((e) => console.warn('copie Notion tâche', e.message));
      } else {
        await modifierItem(x.t.id, { archived: true, faitLe: dayParis(new Date()) }, { dominos: false });
        await (await import('./_coeur/pont.js')).tacheModifiee(x.t.id, { fait: true, dominos: false }).catch(() => null); // le cœur aussi, tout de suite
      }
      out.taches_cochees.push({ titre: x.t.titre, score: x.score, pourquoi: x.pourquoi });
    }
  }
  // 28/11 refonte : la question part sur l'accueil (cœur) ; l'ancien Coach seulement si le cœur ne répond pas
  let parCoeur = false;
  try {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (coeurActif()) {
      const { questionEnvoiTache } = await import('./_coeur/robots.js');
      for (const x of notes.filter((y) => y.score < SEUIL_COCHER).slice(0, 1)) { const q = await questionEnvoiTache(m, x.t, x.pourquoi); if (q) out.questions.push('tâche ' + x.t.titre); }
      parCoeur = true;
    }
  } catch (e) { console.warn('question envoi → tâche', e.message); }
  if (!parCoeur) for (const x of notes.filter((y) => y.score < SEUIL_COCHER).slice(0, 2)) {
    if (await questionCoach(`Ton mail à ${coupe(((((m.toRecipients || [])[0] || {}).emailAddress || {}).name) || 'ton contact', 30)} règle-t-il « ${coupe(x.t.titre, 60)} » ?`, `Proposé à ${Math.round(x.score * 100)} % (${x.pourquoi}). Oui = je coche la tâche.`, 'tache:' + x.t.id + ':' + m.id, { type: 'coach_claude', mail: m.id, fil: m.conversationId, objet: m.subject, qui: 'toi', quand: m.sentDateTime, envoye: true }).catch(() => false)) out.questions.push('tâche ' + x.t.titre);
  }
  if (out.taches_cochees.length) await withRetry(() => notion('pages', 'POST', { parent: { type: 'data_source_id', data_source_id: journalDs() }, properties: {
    Titre: { title: [{ text: { content: coupe(`Tâche cochée seule : mail envoyé à ${((((m.toRecipients || [])[0] || {}).emailAddress || {}).name) || 'ton contact'}`, 190) } }] },
    'Résumé': { rich_text: [{ text: { content: coupe(out.taches_cochees.map((t) => `• ${t.titre} (${Math.round(t.score * 100)} %, ${t.pourquoi})`).join('\n') + `\nMail « ${m.subject || ''} »` + (out.fiche ? ` rattaché à « ${out.fiche.titre} ».` : '.'), 1900) } }] },
    Type: { select: { name: 'Activité' } }, Quand: { date: { start: new Date().toISOString() } } } })).catch((e) => console.warn('journal envoi', e.message));
  return out;
}
// Mail REÇU : copié et rattaché à sa fiche tout de suite (l'historique de la fiche reste noté par le tri, en direct lui aussi)
/** @param {any} messageId @param {{ at?: string }} [opts] */ export async function apresReception(messageId, { at: atDonne } = {}) {
  if (!memoireActive()) return { ok: false };
  const at = atDonne || await jetonServeur();
  if (!at) return { ok: false };
  messageId = await idFixe(at, messageId);
  const m = await graph(at, `/me/messages/${encodeURIComponent(messageId)}?$select=${CHAMPS_MAIL}`, { Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' });
  const dossiers = (await etatLire('mails').catch(() => ({}))).dossiers || {};
  const l = ligneMail(m, dossiers);
  await ecrireRelie([l], { coach: l.source === 'mail_recu' });
  return { ok: true, fiche: l.fiche_id || null };
}
// Éléments récents encore sans fiche (une fiche vient d'être créée ou complétée) : on retente le lien
export async function relierRecents({ jours = 45, max = 400 } = {}) {
  const depuis = new Date(Date.now() - jours * 86400000).toISOString();
  const r = await sb(`qg_memoire?select=id,source,titre,texte,personnes,meta&fiche_id=is.null&source=in.(mail_recu,mail_envoye,tache,relance,journal,discussion)&quand=gte.${encodeURIComponent(depuis)}&order=quand.desc&limit=${max}`);
  const lignes = r || [];
  const profils = await profilsFiches({ frais: true });
  relier(lignes, profils);
  const relies = lignes.filter((l) => l.fiche_id).map((l) => ({ id: l.id, source: l.source, fiche_id: l.fiche_id, lien_score: l.lien_score }));
  for (let i = 0; i < relies.length; i += 200) await sb('qg_memoire?on_conflict=id&columns=id,source,fiche_id,lien_score', { method: 'POST', body: relies.slice(i, i + 200), prefer: 'resolution=merge-duplicates,return=minimal' });
  return relies.length;
}
