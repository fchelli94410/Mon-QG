// Aides communes aux outils de Mon QG pour l'appli Claude (04/12 : sorties de api/mcp.js, trop gros, bonne pratique 3.4).
// api/mcp.js garde le protocole ; les outils sont rangés par famille dans _outils_journee.js, _outils_notes.js, _outils_dossiers.js.
import crypto from 'node:crypto';
import { config, notion, notionErrorMessage, toItem, toProperties, patchItem, assurerNoublie, withRetry, readBody, DEFAULT_JOURNAL, DOMAINS } from './_lib.js';
import { relancesDs, isDay, addDays, relance, openRelances, getRelance, relanceProps } from './_relances.js';
import { modifierItem, changerRelance } from './_cascade.js';
import { prochaineRelanceParDefaut } from './_coeur/regles.js'; // REL11 : 5 jours ouvrés, fériés compris
import { oauth, bearerOk, WWW_AUTH } from './_oauth.js';
import { REGLES, RAPPEL } from './_regles.js';
import { waitUntil } from '@vercel/functions';
import { syncRappels } from './_rappels.js';
import { jetonServeur, drapeauTermine, lignesDesMails, MOI_MAIL } from './_tri.js';
import { createDraft, getMsEvents, finirRdv, CAT_FAIT } from './_ms.js';
import { listerPJ, dossierExiste, rangerPJ, lirePJ, lireFichierOneDrive, trouverBrouillons, joindreFichiers, dezipperOneDrive } from './_pj.js';
import { chercherDocument } from './_chercher.js';
import { verifierCompta } from './_compta.js';
import { ajouterChargeLMNP, majReportLMNP, etatLMNP, resumeEtatLMNP } from './_lmnp.js';
import { chercherDirect, lireDirect } from './_recherche_directe.js'; // lot mails-recherche-1 : outil « memoire »
import { memoireActive, etatMemoire, synchroniser, retenirDiscussion, dernieresDiscussions, discussionComplete, sujetComplet, dossiersRapides, journalRapide } from './_souvenirs.js';
import { dossiersOuverts, sommaire, versDossier, propsMiseAJour, etatDocuments, dayParis as jourP } from './_dossiers.js';
import * as Fiches from './_coeur/fiches.js'; // 04/12 : fiches dossiers dans le cœur, copie Notion ensuite
import * as QG from './_coeur/claude.js'; // 03/12 phase 2 : Claude lit et écrit d'abord dans le cœur
import { verdictTache, tacheCreee, tacheModifiee, verdictRelance, relanceCreee, relanceModifiee, questionsOuvertes, repondreQuestion, demandesPourClaude, demandeFaite, reglerParClaude, poserParClaude } from './_coeur/pont.js';
import { RE_SOI, RE_MESSAGERIE_PUBLIQUE } from './_config.js';
import { sansNotion, lectureCoeur } from './_coeur/copieNotion.js'; // RET3 (G54, C91) : copie Notion coupée = les outils ne lisent ni n'écrivent plus Notion (hors Journal)

export {
  config, notion, notionErrorMessage, toItem, toProperties, patchItem, assurerNoublie, withRetry, readBody, DEFAULT_JOURNAL, DOMAINS,
  relancesDs, isDay, addDays, relance, openRelances, getRelance, relanceProps, modifierItem, changerRelance, oauth, bearerOk, WWW_AUTH,
  REGLES, RAPPEL, waitUntil, syncRappels, jetonServeur, drapeauTermine, lignesDesMails, MOI_MAIL, createDraft, getMsEvents, finirRdv, CAT_FAIT,
  listerPJ, dossierExiste, rangerPJ, lirePJ, lireFichierOneDrive, trouverBrouillons, joindreFichiers, dezipperOneDrive, chercherDocument, verifierCompta,
  ajouterChargeLMNP, majReportLMNP, etatLMNP, resumeEtatLMNP, memoireActive, chercherDirect, lireDirect, etatMemoire, synchroniser, retenirDiscussion,
  dernieresDiscussions, discussionComplete, sujetComplet, dossiersRapides, journalRapide, dossiersOuverts, sommaire, versDossier, propsMiseAJour,
  etatDocuments, jourP, Fiches, QG, verdictTache, tacheCreee, tacheModifiee, verdictRelance, relanceCreee, relanceModifiee, questionsOuvertes,
  repondreQuestion, demandesPourClaude, demandeFaite, reglerParClaude, poserParClaude, sansNotion, lectureCoeur
};

export const TZ = 'Europe/Paris';
export const PROTOCOL = '2025-06-18';
export const dayParis = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
export const txt = (p) => ((p && (p.title || p.rich_text)) || []).map((t) => t.plain_text || '').join('').trim();
export const sel = (p) => (p && p.select && p.select.name) || '';
export const num = (p) => (p && typeof p.number === 'number' ? p.number : null);
export const CASE_NAMES = { 1: 'Tout de suite', 2: 'Important pas pressé', 3: 'Vite fait', 4: 'Peut attendre' };

// Accès : jeton de connexion (bouton « Connecter » de Claude, voir _oauth.js) ou clé dans l'adresse.
export function keyOk(req) {
  if (bearerOk(req)) return true;
  const want = (process.env.MCP_KEY || '').trim();
  if (want.length < 20) return false;
  const url = new URL(req.url, 'http://x');
  const got = url.searchParams.get('key') || '';
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function allItems(seulement) {
  const { dataSource } = config();
  const items = [];
  let cursor; let n = 0;
  const filter = seulement ? { and: [{ property: 'Archivé', checkbox: { equals: false } }, seulement] } : { property: 'Archivé', checkbox: { equals: false } };
  do {
    const page = await withRetry(() => notion(`data_sources/${dataSource}/query`, 'POST', {
      page_size: 100,
      filter,
      ...(cursor ? { start_cursor: cursor } : {})
    }));
    for (const r of page.results || []) if (r.object === 'page' && !r.in_trash) items.push(toItem(r));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor && ++n < 30);
  return items;
}


export const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
// Contexte d'un rendez-vous Outlook : description, personnes externes, derniers mails échangés avec elles,
// fiche de sujet liée, site web de leur société (domaine de l'adresse, hors messageries grand public).
export const PERSO_DOM = RE_MESSAGERIE_PUBLIQUE; // C88 : config/fermeture.json › generiques
// Titre + description d'une page d'accueil (3 s max) : dit en une ligne ce que fait la société d'un contact
export async function presentationSite(url) {
  try {
    const r = await Promise.race([fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Mon QG)' } }), new Promise((_, k) => setTimeout(() => k(new Error('lent')), 3000))]);
    if (!r.ok) return null;
    const h = (await r.text()).slice(0, 60000);
    const dec = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
    const titre = dec((h.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1]);
    const desc = dec((h.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i) || h.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)/i) || [])[1]);
    const t = [titre, desc].filter(Boolean).join(' : ').slice(0, 300);
    return t || null;
  } catch { return null; }
}
export async function contexteRdv(atCal, evs) {
  if (!atCal || !evs.length) return {};
  // 18/11 (chrono : ma_journee 13 à 15 s) : jeton mail et sujets lus en même temps ; les sujets seulement s'il y a un invité
  // à relier, d'abord dans l'index (comme lire_en_premier), Notion seulement si l'index ne répond pas
  const atMailP = jetonServeur().catch(() => null);
  let dossiersP = null;
  // 04/12 : fiches du cœur d'abord (la vérité) ; l'index de la mémoire seulement sans base
  const lesDossiers = () => (dossiersP = dossiersP || ((memoireActive() && !Fiches.coeurActif()) ? dossiersRapides().catch(() => null) : Promise.resolve(null)).then((l) => l || dossiersOuverts()).catch(() => []));
  const errs = [];
  const g = async (at, path) => { const r = await fetch('https://graph.microsoft.com/v1.0' + path, { headers: { Authorization: 'Bearer ' + at } }); if (!r.ok) errs.push(r.status + ' ' + path.split('?')[0].slice(0, 40)); return r.ok ? r.json() : null; };
  const out = {};
  await Promise.all(evs.map(async (e) => {
    const id = String(e.id || '').replace(/^ms_/, '');
    if (!id) return;
    const d = await g(atCal, `/me/events/${encodeURIComponent(id)}?$select=organizer,attendees,bodyPreview,location`).catch(() => null);
    if (!d) return;
    const gens = [d.organizer, ...(d.attendees || [])].map((x) => (x && x.emailAddress) || {}).filter((x) => x.address && !RE_SOI.test(x.address + ' ' + (x.name || '')));
    const vus = new Set();
    // 18/11 (audit) : les invités en même temps (avant : un par un, jusqu'à ~17 s pour 5 invités)
    const uniques = gens.filter((p) => { const k = String(p.address).toLowerCase(); if (vus.has(k)) return false; vus.add(k); return true; });
    const personnes = await Promise.all(uniques.map(async (p) => {
      const adr = String(p.address).toLowerCase();
      const dom = adr.split('@')[1] || '';
      const site = dom && !PERSO_DOM.test(dom) ? 'https://' + dom : null;
      const presentationP = site ? presentationSite(site) : Promise.resolve(null); // en même temps que les mails
      let mails = [];
      const atMail = await atMailP;
      if (atMail) {
        const m = await g(atMail, `/me/messages?$search=${encodeURIComponent('"participants:' + adr + '"')}&$top=5&$select=subject,receivedDateTime,from,bodyPreview`).catch(() => null);
        mails = ((m && m.value) || []).filter((x) => !/^(Invitation|Accepté|Accepted|Updated invitation|Invitation mise à jour)/i.test(x.subject || ''))
          .map((x) => ({ date: String(x.receivedDateTime || '').slice(0, 10), sujet: x.subject, extrait: String(x.bodyPreview || '').replace(/\s+/g, ' ').slice(0, 200) }));
      }
      const nom = norm(p.name || '');
      const dossiers = (await lesDossiers()) || [];
      const fiche = dossiers.find((f) => norm(f.contact).includes(adr) || (nom.length > 4 && norm(f.contact + ' ' + f.titre).includes(nom)));
      const presentation = await presentationP;
      return { nom: p.name || adr, adresse: adr, ...(site ? { site_societe: site } : {}), ...(presentation ? { presentation_societe: presentation } : {}),
        derniers_mails: mails, ...(fiche ? { sujet_lie: { id: fiche.id, titre: fiche.titre, ou: fiche.fiche.ou } } : {}) };
    }));
    if (!personnes.length && !d.bodyPreview) return;
    out[e.id] = { description: String(d.bodyPreview || '').replace(/\s+/g, ' ').trim().slice(0, 300) || null, personnes,
      consigne: "Pour dire « à quel dossier » : description, puis derniers mails, puis dossier lié ; si rien, ouvre le site de la société (ou cherche la personne sur Internet) et dis qui elle est et ce qu'elle fait, sans demander." };
  }));
  if (errs.length && !Object.keys(out).length) out._erreur = errs.slice(0, 3).join(' | ');
  return out;
}

// Références d'un sujet (n° client, contrats, téléphones…) : rangées dans le CORPS de la fiche Notion, sans limite de taille
// 04/12 : références lues dans le cœur ; pas encore recopiées → lues dans le corps de la page Notion puis gardées dans le cœur
// RET3 (G2 de la 2e relecture) : lues dans le cœur ; tant que la reprise unique (fiches.importerReferences) n'est pas faite,
// elle est faite d'abord ; ratée = erreur claire, jamais une réponse vide qui aurait l'air vraie.
async function repriseReferences() {
  if (await Fiches.referencesReprises()) return;
  try { await Fiches.importerReferences(referencesNotion); }
  catch (e) { throw new Error('Références des dossiers pas encore reprises de Notion dans Mon QG : ' + e.message); }
}
export async function referencesDe(id) {
  if (lectureCoeur()) {
    await repriseReferences();
    const c = await Fiches.references(id);
    if (c !== null) return c;
    if (!(await Fiches.page(id))) throw new Error('Fiche introuvable dans Mon QG : références illisibles');
    return ''; // fiche du cœur sans références (née après la reprise) : vraiment vide
  }
  const c = await Fiches.references(id).catch(() => null);
  if (c !== null) return c;
  const txt = await referencesNotion(id);
  await Fiches.garderReferences(id, txt).catch(() => {});
  return txt;
}
export async function referencesNotion(id) {
  const out = [];
  let cursor, n = 0;
  do {
    const r = await notion(`blocks/${id}/children?page_size=100${cursor ? '&start_cursor=' + cursor : ''}`);
    for (const b of r.results || []) { const v = b[b.type] || {}; const t = (v.rich_text || []).map((x) => x.plain_text || '').join('').trim(); if (t) out.push(t); }
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor && ++n < 3);
  return out.join('\n').slice(0, 4000);
}
export async function ajouterReferences(id, texte) {
  const lignes = String(texte).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 60);
  const jour = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit' }).format(new Date());
  // 04/12 : d'abord dans le cœur (la vérité), puis copie dans le corps de la page Notion ; RET3 : jamais relues dans Notion
  if (lectureCoeur()) {
    await repriseReferences(); // les anciennes références de Notion d'abord : jamais perdues sous les nouvelles
    if (!(await Fiches.garderReferences(id, ['Références (' + jour + ')', ...lignes].join('\n'), { ajouter: true }))) throw new Error('Fiche introuvable dans Mon QG : références pas gardées');
    if (sansNotion()) return;
  } else if ((await Fiches.references(id).catch(() => null)) === null) await Fiches.garderReferences(id, await referencesNotion(id).catch(() => '')).catch(() => {});
  if (!lectureCoeur()) await Fiches.garderReferences(id, ['Références (' + jour + ')', ...lignes].join('\n'), { ajouter: true }).catch((e) => console.warn('références cœur', e.message));
  await notion(`blocks/${id}/children`, 'PATCH', { children: [
    { object: 'block', type: 'heading_3', heading_3: { rich_text: [{ type: 'text', text: { content: 'Références (' + jour + ')' } }] } },
    ...lignes.map((l) => ({ object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: [{ type: 'text', text: { content: l.slice(0, 1900) } }] } }))
  ] });
}

// Sujet par id ou par mots du titre : un seul -> la fiche ; plusieurs ou aucun -> la liste (vide si aucun)
export function trouverDossier(tous, a) {
  if (a.id) { const c = String(a.id).replace(/-/g, ''); const d = tous.find((x) => x.id.replace(/-/g, '') === c); if (d) return d; }
  const mots = norm(a.recherche || a.titre || '').split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  if (!mots.length) return [];
  // 12/11 : un mot du titre compte double, un mot trouvé dans la fiche (état, attente, étape, historique) ou le contact compte simple
  // (ex. « Orange » n'est que dans la fiche « Suffren 27 »)
  const texte = (d) => norm([d.fiche.ou, d.fiche.attend, d.fiche.etape, ...(d.fiche.histo || []), d.contact, d.question].join(' '));
  const scores = tous.map((d) => [d, mots.reduce((n, w) => n + (norm(d.titre).includes(w) ? 2 : texte(d).includes(w) ? 1 : 0), 0)]).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
  if (!scores.length) return [];
  const top = scores.filter(([, n]) => n === scores[0][1]).map(([d]) => d);
  return top.length === 1 ? top[0] : top;
}
// 05/11 : « traité » = drapeau terminé sur le mail dans Outlook (+ ligne À valider du Journal). Utilisé par mail_traite
// et par les outils qui transforment un mail en tâche, relance ou réponse : le mail sort de l'accueil dans la même action.
export async function boiteOutlook(at) {
  const depuis = new Date(Date.now() - 30 * 86400000).toISOString();
  const r = await fetch('https://graph.microsoft.com/v1.0/me/messages?$top=150&$select=id,subject,from,flag,receivedDateTime&$filter=' + encodeURIComponent(`receivedDateTime ge ${depuis}`) + '&$orderby=receivedDateTime desc', { headers: { Authorization: 'Bearer ' + at, Prefer: 'IdType="ImmutableId"' } });
  if (!r.ok) throw new Error('Outlook ' + r.status);
  return ((await r.json()).value || []).filter((m) => !(m.flag && m.flag.flagStatus === 'complete'))
    .filter((m) => !MOI_MAIL.test(((m.from || {}).emailAddress || {}).address || '')) // jamais un mail de Franck (adresses dans _tri.js MOI_MAIL)
    .map((m) => ({ id: m.id, de: ((m.from || {}).emailAddress || {}).name || ((m.from || {}).emailAddress || {}).address || '', sujet: m.subject || '', recu: m.receivedDateTime }));
}
// 14/11 (décision de Franck) : un mail qui devient une TÂCHE pas encore faite reste dans la boîte de réception
// (drapeau « à suivre » + catégorie « Tâche Mon QG », jamais rangé la nuit, pas compté deux fois dans Mails).
// Il passe « terminé » seulement quand la tâche est cochée. Cas d'origine : avenant AG2R du 12/11 parti dans « Perso » sans être vu.
export const CAT_TACHE = 'Tâche Mon QG';
export async function marquerTraite(cle, { garder = false } = {}) {
  const ds = journalDs();
  // 18/11 (chrono) : Journal et boîte Outlook lus en même temps (avant : l'un après l'autre)
  const dP = withRetry(() => notion(`data_sources/${ds}/query`, 'POST', { page_size: 50, filter: { and: [{ property: 'Type', select: { equals: 'Mail' } }, { property: 'Statut', select: { equals: 'À valider' } }] } }));
  dP.catch(() => {});
  const at = await jetonServeur().catch(() => null);
  let boite = [];
  if (at) { try { boite = await boiteOutlook(at); } catch (e) { console.warn('traité boîte', e.message); } }
  const d = await dP;
  const lignes = (d.results || []).map((r) => ({ id: r.id, de: txt(r.properties.De), sujet: txt(r.properties.Titre), question: txt(r.properties.Question) }));
  const parId = cle && /^[A-Za-z0-9_=+\/-]{20,}$/.test(cle) && !/\s/.test(cle);
  const mots = parId ? [] : norm(cle).split(/\s+/).filter((w) => w.length >= 3);
  const colle = (l) => { const t = norm(l.de + ' ' + l.sujet); return mots.length && mots.every((w) => t.includes(w)); };
  if (!parId && !mots.length) return { a_valider: lignes, boite_outlook: boite.slice(0, 30) };
  const cible = parId ? lignes.filter((l) => cleanId(l.id) === cleanId(cle)) : lignes.filter(colle);
  const cibleO = parId ? boite.filter((m) => m.id === cle) : boite.filter(colle);
  if (cible.length > 1 || cibleO.length > 1) return { trouve: cible.length + cibleO.length, choix: { journal: cible, outlook: cibleO }, message: 'Plusieurs mails correspondent : demande lequel (ou donne l’id).' };
  if (!cible.length && !cibleO.length) return { trouve: 0, message: 'Aucun mail ne correspond (ni à valider, ni dans la boîte Outlook).' };
  const fait = { ok: true };
  if (cible.length) {
    await withRetry(() => notion('pages/' + cible[0].id, 'PATCH', { properties: { Statut: { select: { name: 'Traité' } } } })); fait.journal = cible[0];
    if (!cibleO.length && !garder) await drapeauTermine(cible[0].id, at).catch(() => {}); // domino : le mail perd aussi son drapeau
  }
  if (cibleO.length) {
    const corps = garder ? { flag: { flagStatus: 'flagged' }, categories: [CAT_TACHE] } : { flag: { flagStatus: 'complete' }, isRead: true };
    const r = await fetch('https://graph.microsoft.com/v1.0/me/messages/' + encodeURIComponent(cibleO[0].id), { method: 'PATCH', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' }, body: JSON.stringify(corps) });
    if (r.ok && !cible.length) await lignesDesMails([cibleO[0].id]).catch(() => {}); // domino : sa ligne du Journal passe « Traité »
    fait.outlook = r.ok ? { ...cibleO[0], ...(garder ? { garde_dans_la_boite: true } : { traite: true }) } : { ...cibleO[0], erreur: 'Outlook ' + r.status };
    if (!r.ok) fait.ok = false;
  }
  return fait;
}
// 05/11 15 h 48 : une échéance traitée avec Claude (tâche ou décision prise) est décalée DANS LA MÊME ACTION, jamais « de mémoire »
export const ECHEANCE_PARAM = { type: 'string', description: "Si cette tâche règle une échéance (relance arrivée à date) : mots du dossier ou du contact, ou id de la relance. La relance est décalée dans la même action à la date de la tâche (sinon 5 jours ouvrés plus tard) et sort des Échéances." };
export async function decalerEcheance(cle, jour) {
  // 03/12 phase 2 : décalée d'abord dans le cœur ; la copie Notion suit
  if (QG.actif()) {
    const auj0 = dayParis(new Date());
    const j0 = isDay(jour) && jour > auj0 ? jour : prochaineRelanceParDefaut(auj0);
    const r = await QG.decalerRelance(cle, j0);
    if (!r.ok) return { ok: false, trouve: r.trouve, choix: r.choix, message: r.trouve ? 'Plusieurs attentes : redonne l’id.' : 'Aucune attente ouverte ne correspond.' };
    if (r.relance.notion_id && !sansNotion()) await withRetry(() => notion('pages/' + r.relance.notion_id, 'PATCH', { properties: { 'Prochaine relance': { date: { start: j0 } } } })).catch(() => {});
    return { ok: true, id: r.relance.id, dossier: r.relance.objet, prochaine_relance: j0 };
  }
  const ouvertes = await openRelances();
  const id = /^[0-9a-f-]{32,36}$/i.test(String(cle || '')) ? cle : null;
  const mots = id ? [] : norm(cle).split(/\s+/).filter((w) => w.length >= 3);
  const l = id ? ouvertes.filter((r) => cleanId(r.id) === cleanId(id)) : ouvertes.filter((r) => { const t = norm((r.dossier || '') + ' ' + (r.contact || '')); return mots.length && mots.every((w) => t.includes(w)); });
  if (l.length !== 1) return { ok: false, trouve: l.length, choix: l.slice(0, 6).map((r) => ({ id: r.id, dossier: r.dossier, contact: r.contact })), message: l.length ? 'Plusieurs relances : redonne l’id.' : 'Aucune relance ouverte ne correspond.' };
  const auj = dayParis(new Date());
  const j = isDay(jour) && jour > auj ? jour : prochaineRelanceParDefaut(auj);
  await withRetry(() => notion('pages/' + l[0].id, 'PATCH', { properties: { 'Prochaine relance': { date: { start: j } } } }));
  return { ok: true, id: l[0].id, dossier: l[0].dossier, prochaine_relance: j };
}
export const avecEcheance = async (a, jour, res) => { if (!a.echeance) return res; let e; try { e = await decalerEcheance(a.echeance, jour); } catch (er) { e = { ok: false, erreur: er.message }; } return { ...res, echeance: e }; };
export const MAIL_PARAM = { type: 'string', description: "Si cette action vient d'un mail reçu : mots de l'expéditeur et de l'objet (ou id du mail). Pour une tâche pas encore faite, le mail RESTE dans la boîte de réception (drapeau à suivre) jusqu'à ce que la tâche soit cochée ; sinon il est marqué traité dans la même action." };
export const avecMail = async (a, res, opts = {}) => { if (!a.mail) return res; let t; try { t = await marquerTraite(a.mail, opts); } catch (e) { t = { ok: false, erreur: e.message }; } return { ...res, mail_traite: t }; };

// « 2026-11-03T14:00 » (heure de Paris) -> date Notion avec le bon décalage horaire.
export function parisDate(s) {
  s = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) throw Object.assign(new Error('Date invalide : ' + s), { status: 400 });
  const guess = new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, timeZoneName: 'longOffset' }).formatToParts(guess);
  const off = ((parts.find((p) => p.type === 'timeZoneName') || {}).value || 'GMT+01:00').replace('GMT', '') || '+00:00';
  return `${m[1]}T${m[2]}:${m[3]}:00${off === '' ? '+00:00' : off}`;
}

export async function findProject(name) {
  const q = norm(name);
  // RET3 (C91) : dossiers lus dans le cœur (fiches) quand il est branché ; Notion seulement sans cœur
  const projets = QG.actif() ? (await dossiersOuverts()).map((d) => ({ id: d.id, title: d.titre })) : (await allItems()).filter((i) => i.type === 'Projet');
  return projets.find((p) => norm(p.title) === q) || projets.find((p) => norm(p.title).includes(q)) || null;
}

export const clip = (t) => String(t || '').trim().slice(0, 1900);
export const cleanId = (id) => String(id || '').replace(/-/g, '').toLowerCase();
export const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
export function nextWeekday(day) {
  const d = new Date(day + 'T12:00:00Z');
  do { d.setUTCDate(d.getUTCDate() + 1); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

// 17/11 : questions du Coach réglées dans une discussion Claude -> « Traité » (réponse gardée si claire), elles quittent l'accueil
export async function fermerCoach(ids, reponse, ds) {
  if (!Array.isArray(ids) || !ids.length) return null;
  return Promise.all(ids.slice(0, 20).map(async (id) => {
    try {
      if (!/^[0-9a-f-]{32,36}$/i.test(id)) return { id, ok: false, erreur: 'Identifiant invalide.' };
      const cur = await withRetry(() => notion('pages/' + id));
      const p = cur.properties || {};
      if (cleanId(cur.parent && cur.parent.data_source_id) !== cleanId(ds) || sel(p.Type) !== 'Coach') return { id, ok: false, erreur: 'Pas une question du Coach.' };
      const props = { Statut: { select: { name: 'Traité' } } };
      if (reponse) props['Étiquettes'] = { rich_text: [{ text: { content: 'Réponse (avec Claude) : ' + reponse } }] };
      await withRetry(() => notion('pages/' + id, 'PATCH', { properties: props }));
      return { id, ok: true, titre: txt(p.Titre) };
    } catch (e) { return { id, ok: false, erreur: e.message }; }
  }));
}

// 18/11 : rendez-vous Outlook fait (ou décoché) depuis une discussion Claude : catégorie « Fait (Mon QG) », il sort de Mon QG.
// Rien n'est supprimé (la suppression reste soumise à l'accord de Franck) ; seul « fait » / « effacer » est possible ici.
export const jetonAgenda = () => jetonServeur('Calendars.ReadWrite offline_access').catch(() => null);
export async function rdvParTitre(q) {
  const at = await jetonAgenda();
  if (!at) return [];
  const r = await getMsEvents(at, new Date(Date.now() - 8 * 86400000).toISOString(), new Date(Date.now() + 2 * 86400000).toISOString());
  return (r.events || []).filter((e) => norm(e.title).includes(q));
}
export async function rdvOutlookFait(a, id) {
  const fait = a.effacer === true ? true : a.fait;
  if (typeof fait !== 'boolean') return { modifie: false, raison: "Pour un rendez-vous Outlook, seul « fait » (ou effacer) se fait ici ; pour changer l'heure ou le titre, passe par Outlook." };
  const r = await finirRdv(await jetonAgenda(), id, fait);
  if (r.erreur) return { modifie: false, raison: r.erreur };
  const it = /** @type {any} */ (r.item); // présent quand pas d'erreur
  return avecMail(a, await avecEcheance(a, null, { modifie: true, id: it.id, titre: it.title, type: 'Rendez-vous Outlook', fait: fait && a.effacer !== true, ...(a.effacer === true ? { effacee: true } : {}),
    date: it.date ? it.date.start : null, outlook: fait ? 'Catégorie « ' + CAT_FAIT + ' » posée : sorti de Mon QG, toujours dans l’agenda Outlook (rien supprimé).' : 'Catégorie « ' + CAT_FAIT + ' » retirée : il revient dans Mon QG.' }), { garder: !fait });
}
// C90 (M2, DON1) : avertissement pour Claude quand le tri des mails (D1) ou les robots (D6) sont en panne, lu en parallèle de la
// liste (ma_journee, mes_relances) : une liste n'est jamais présentée comme à jour quand elle ne l'est pas ; lecture ratée = le dire aussi
export const avertirSources = (pour) => import('./_coeur/api.js').then((m) => m.avertissementSources(pour))
  .catch(() => 'Attention, cette liste n’est peut-être pas à jour : état des mails et des robots illisible. Dis-le en clair avant la liste.');
