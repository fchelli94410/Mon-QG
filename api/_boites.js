// Boîtes mail lues par la collecte (COL15, 06/12/2026 ; demande de changement DC8, docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md § 4.3).
// Toute adresse de facturation d'une source est une boîte de config/boites.json. Une source la déclare (champ « boite » d'un
// document de config/lmnp.json ou config/gestion.json) ; sans champ, un document « collecte: mail » dépend de la boîte principale.
//  - chaque dossier lu d'une boîte (boîte de réception, Indésirables) a son dernier passage réussi (état du serveur, clé
//    « boites-passages », écrit par le tri après le succès de la collecte des pièces jointes, api/_tri_pieces.js) ;
//  - boîte lue habituellement et non lue depuis plus de delaiHeures : alerte bloquante de nuit, et les cases « manque » attendues
//    après son dernier passage réussi (moins margeJours) deviennent « à vérifier » motif « non vérifié » ;
//  - boîte jamais connectée (cf@) ou jamais lue (Gmail) : toutes les cases « manque » des sources qui la déclarent sont « non
//    vérifiées » ; alerte MINEURE persistante « en attente de Franck » (hors compteur des 30 nuits) ;
//  - boîte lue mais aucun passage encore noté (juste après la mise en ligne) : « en attente du premier passage », neutre, puis en
//    panne si rien n'est passé 48 h après la date de mise en ligne gardée au premier calcul (« _debut ») ;
//  - une case en manque sans date limite (papier « une fois ») ne passe jamais « non vérifié » quand la boîte lue est en panne ;
//  - une case déjà reçue avec sa pièce reste verte ; une année close n'est jamais touchée ;
//  - chaque source d'une boîte non lue va dans la liste des trous (boites.trous ; etat_lmnp / etat_gestion › boites_non_lues).
// Gmail n'est JAMAIS lu (api/_chercher.js, api/_regles.js) : la seule sortie est de changer l'adresse de facturation.
import { BOITES, LMNP, GESTION, PRENOM } from './_config.js';
import { valeurEtat } from './_etat.js';

export const CLE_PASSAGES = 'boites-passages';
export const PRINCIPALE = BOITES.principale; // boîte lue par le tri des mails (api/_tri.js, api/_tri_pieces.js)
const H = 3600e3, J = 24 * H;
const ETATS_CASE = ['ok', 'manque', 'a_verifier', 'a_venir', 'introuvable', 'a_reverifier']; // a_reverifier (V1, 07/12) : deux valeurs, rouge
const quandParis = (t) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace(' ', ' à ');
const date = (x) => { const t = Date.parse(String(x || '')); return Number.isFinite(t) ? t : null; };

/** Boîte dont dépend un document : son champ « boite », sinon la boîte principale s'il arrive par mail, sinon aucune. */
export const boiteDeDoc = (doc, conf = BOITES) => (doc && doc.boite ? doc.boite : doc && doc.collecte === 'mail' ? conf.principale : null);

/**
 * État de chaque boîte (pur). passages : { [boite]: { [dossier]: iso, _premier: iso } } ; erreur : lecture des passages en échec ;
 * nonMesure : mémoire du serveur pas branchée (poste, tests) : boîtes du tri non jugées, la nuit le dit.
 * @param {{ passages?: any, erreur?: string|null, nonMesure?: boolean, maintenant?: number, conf?: any, env?: Record<string, string|undefined> }} [o]
 */
export function etatsBoites({ passages = {}, erreur = null, nonMesure = false, maintenant = Date.now(), conf = BOITES, env = process.env } = {}) {
  const delai = Number(conf.delaiHeures) || 48;
  return (conf.boites || []).map((b) => {
    const base = { id: b.id, adresse: b.adresse, lecture: b.lecture, consigne: b.consigne || '', sourcesHorsCases: b.sourcesHorsCases || [] };
    if (b.lecture === 'jamais') return { ...base, etat: 'jamais_lue', lue: false, attenteFranck: true, dernierReussi: null, message: `${b.adresse} n'est jamais lue : ${b.consigne}` };
    if (b.lecture === 'non_connectee') return { ...base, etat: 'non_connectee', lue: false, attenteFranck: true, dernierReussi: null, message: `${b.adresse} n'est pas connectée à la collecte : ${b.consigne}` };
    // point 9 (07/12) : boîte IMAP sans son mot de passe dans Vercel : en attente de Franck, comme une boîte non connectée
    if (b.lecture === 'imap' && !env[(b.imap || {}).variableMdp]) return { ...base, etat: 'non_connectee', lue: false, attenteFranck: true, dernierReussi: null, message: `${b.adresse} n'est pas connectée à la collecte : ${b.consigne}` };
    if (nonMesure) return { ...base, etat: 'non_mesuree', lue: false, nonMesure: true, dernierReussi: null, message: `${b.adresse} : passages non mesurés (mémoire du serveur pas branchée)` };
    if (erreur) return { ...base, etat: 'inconnu', lue: false, dernierReussi: null, message: `${b.adresse} : derniers passages illisibles (${erreur}), boîte non vérifiée` };
    const p = (passages && passages[b.id]) || {};
    const premier = date(p._premier);
    const dossiers = (b.dossiers || []).map((d) => { const t = date(p[d.id]); return { id: d.id, nom: d.nom, reussi: t === null ? null : new Date(t).toISOString() }; });
    const lus = dossiers.filter((d) => d.reussi).map((d) => /** @type {number} */ (date(d.reussi)));
    if (premier === null && !lus.length) {
      // contre-relecture 4 : en attente du premier passage, mais pas plus de delaiHeures après la mise en ligne (premier calcul)
      const debut = date(passages && passages._debut);
      if (debut !== null && maintenant - debut > delai * H) return { ...base, etat: 'panne', lue: false, dossiers, dernierReussi: new Date(debut).toISOString(), message: `${b.adresse} : aucun passage réussi depuis la mise en ligne du ${quandParis(debut)}` };
      return { ...base, etat: 'attente', lue: false, neutre: true, dossiers, dernierReussi: null, message: `${b.adresse} : en attente du premier passage du tri` };
    }
    // dossier jamais lu depuis le premier passage de la boîte : compté depuis ce premier passage
    const ref = (d) => date(d.reussi) ?? premier ?? Math.min(...lus);
    const dernierReussi = new Date(Math.min(...dossiers.map(ref))).toISOString();
    const vieux = dossiers.filter((d) => maintenant - ref(d) > delai * H);
    if (vieux.length) return { ...base, etat: 'panne', lue: false, dossiers, dernierReussi, message: `${b.adresse} : ${vieux.map((d) => (d.reussi ? `${d.nom} non lu depuis ${Math.floor((maintenant - ref(d)) / H)} h (dernier passage réussi le ${quandParis(ref(d))})` : `${d.nom} jamais lu depuis le premier passage du ${quandParis(ref(d))}`)).join(' ; ')}` };
    return { ...base, etat: 'ok', lue: true, dossiers, dernierReussi, message: null };
  });
}

const recompter = (docs) => { const c = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 }; for (const d of docs) for (const x of d.cases || []) if (ETATS_CASE.includes(x.etat)) c[x.etat] = (c[x.etat] || 0) + 1; return c; }; // a_reverifier : clé seulement s'il y en a (comme le moteur)
// Date à partir de laquelle une case « manque » peut attendre dans la boîte : après le dernier passage réussi (moins la marge) ;
// boîte jamais lue ou inconnue de la config : toutes les cases.
function borneDe(e, maintenant, conf) {
  const marge = (Number(conf.margeJours) || 0) * J;
  if (e.etat === 'panne') return /** @type {number} */ (date(e.dernierReussi)) - marge;
  if (e.etat === 'inconnu') return maintenant - (Number(conf.delaiHeures) || 48) * H - marge;
  return -Infinity;
}
const attendueApres = (c, borne) => borne === -Infinity || (!!c.limite && /** @type {number} */ (date(`${c.limite}T23:59:59Z`)) >= borne);

/**
 * Applique l'état des boîtes aux groupes de cases (biens LMNP ou groupes d'une société) ; modifie les groupes et rend la liste
 * des trous : chaque source (document) dont la boîte n'est pas lue, puis chaque source connue hors catalogue d'une boîte non lue.
 * Seules les cases « manque » attendues après la borne changent (« à vérifier », motif « non vérifié », plus « à demander ») ;
 * reçues, à venir ou introuvables par décision : inchangées. close : année close, aucune case touchée.
 * @param {any[]} groupes @param {any[]} etats résultat d'etatsBoites @param {{ conf?: any, maintenant?: number, close?: boolean }} [o]
 */
export function appliquerBoites(groupes, etats, { conf = BOITES, maintenant = Date.now(), close = false } = {}) {
  const parId = new Map((etats || []).map((e) => [e.id, e])), trous = [];
  for (const g of close ? [] : groupes || []) {
    let change = false;
    for (const doc of g.docs || []) {
      const id = boiteDeDoc(doc, conf);
      if (!id) continue;
      const e = parId.get(id) || { id, adresse: id, etat: 'inconnue', lue: false, message: `boîte « ${id} » absente de config/boites.json` };
      if (e.lue || e.nonMesure || e.neutre) continue;
      const borne = borneDe(e, maintenant, conf);
      let n = 0;
      doc.cases = (doc.cases || []).map((c) => {
        if (c.etat !== 'manque' || !attendueApres(c, borne)) return c;
        n++; change = true;
        const { aDemander, ...reste } = c;
        return { ...reste, etat: 'a_verifier', nonVerifie: true, boite: e.id, motif: `non vérifié : ${e.message}` };
      });
      trous.push({ groupe: g.nom, document: doc.nom, boite: e.id, adresse: e.adresse, etat: e.etat, cases_non_verifiees: n, message: e.message });
    }
    if (change && g.compte) g.compte = recompter(g.docs || []);
  }
  for (const e of etats || []) if (!e.lue && !e.nonMesure && !e.neutre) for (const s of e.sourcesHorsCases || []) trous.push({ source: s.nom, horsCatalogue: true, boite: e.id, adresse: e.adresse, etat: e.etat, ...(s.depuis ? { depuis: s.depuis } : {}), message: e.message });
  return trous;
}

/** Recalcule le total d'un écran après appliquerBoites (mêmes clés que le moteur des cases). */
export function totalDe(groupes) {
  const t = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const g of groupes || []) { for (const k of Object.keys(g.compte || {})) t[k] = (t[k] || 0) + g.compte[k]; t.a_classer += (g.aClasser || []).length; }
  return t;
}

/** Derniers passages lus dans l'état du serveur. @param {(k: string) => Promise<any>} [lire] */
export async function lirePassages(lire) {
  try {
    const lit = lire || (await import('./_souvenirs.js')).etatLire;
    const { _maj, ...passages } = valeurEtat(await lit(CLE_PASSAGES)) || {};
    return { passages, erreur: null, nonMesure: false };
  } catch (e) {
    const x = /** @type {any} */ (e);
    return x && x.pasBranchee ? { passages: null, erreur: null, nonMesure: true } : { passages: null, erreur: (x && x.message) || 'erreur inconnue', nonMesure: false };
  }
}

/**
 * Date de mise en ligne (premier calcul) gardée une fois dans les passages (« _debut ») : une boîte qui attend encore son premier
 * passage 48 h après passe en panne. Écrit seulement avec la mémoire réelle ou un écrivain fourni ; échec d'écriture : sans effet.
 * @param {{ passages: any }} r @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, maintenant?: number }} o
 */
export async function retenirDebut(r, { lire, ecrire, maintenant = Date.now() }) {
  if (!r.passages || r.passages._debut || (lire && !ecrire)) return r;
  r.passages = { ...r.passages, _debut: new Date(maintenant).toISOString() };
  try {
    const s = ecrire ? null : await import('./_souvenirs.js');
    const lit = lire || /** @type {any} */ (s).etatLire, ecrit = ecrire || /** @type {any} */ (s).etatEcrire;
    const { _maj, ...v } = valeurEtat(await lit(CLE_PASSAGES)) || {};
    if (!v._debut) await ecrit(CLE_PASSAGES, { ...v, _debut: r.passages._debut });
  } catch (e) { console.warn('mise en ligne des boîtes', /** @type {any} */ (e).message); }
  return r;
}

/**
 * Écran (LMNP ou société) : lit les passages, applique les boîtes aux groupes, recalcule le total, rend { etats, trous }.
 * Ne lève jamais : une erreur est rendue dans « erreur » (l'écran reste debout). Année close (config/lmnp.json › anneesCloses) :
 * aucune case touchée.
 * @param {any} data écran (total) @param {any[]} groupes @param {{ an?: number, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, maintenant?: number }} [o]
 */
export async function boitesDeLEcran(data, groupes, { an, lire, ecrire, maintenant = Date.now() } = {}) {
  try {
    const etats = etatsBoites({ ...(await retenirDebut(await lirePassages(lire), { lire, ecrire, maintenant })), maintenant });
    const trous = appliquerBoites(groupes, etats, { maintenant, close: !!(an && (LMNP.anneesCloses || {})[an]) });
    if (data && data.total) data.total = totalDe(groupes);
    return { etats: etats.map(({ consigne, sourcesHorsCases, ...e }) => e), trous };
  } catch (e) { return { etats: [], trous: [], erreur: `boîtes mail non vérifiées : ${/** @type {any} */ (e).message}` }; }
}

/**
 * Le tri a lu ces dossiers de la boîte (après le succès de la collecte) : leur dernier passage réussi est noté ; le premier passage
 * de la boîte est gardé (un dossier jamais lu est compté depuis lui).
 * @param {string} boite @param {Record<string, string>} dossiers @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any> }} [o]
 */
export async function noterPassages(boite, dossiers, { lire, ecrire } = {}) {
  const s = lire && ecrire ? null : await import('./_souvenirs.js');
  const lit = lire || /** @type {any} */ (s).etatLire, ecrit = ecrire || /** @type {any} */ (s).etatEcrire;
  const { _maj, ...v } = valeurEtat(await lit(CLE_PASSAGES)) || {};
  const avant = v[boite] || {};
  v[boite] = { ...avant, ...dossiers, _premier: avant._premier || Object.values(dossiers).sort()[0] || new Date().toISOString() };
  await ecrit(CLE_PASSAGES, v);
  return v;
}

/**
 * Indésirables de la boîte principale (COL15, relecture G1) : 50 derniers mails avec leurs en-têtes ; un mail n'entre dans la
 * collecte que si le DOMAINE de l'adresse (jamais le nom affiché) est celui d'une source connue, ancré en fin d'adresse, ET si
 * SPF et DKIM (aligné) sont « pass » (api/_lmnp_mails.js › classerIndesirable). Source connue non authentifiée : rien n'est
 * rangé, le mail est rendu « à vérifier ». Échec de lecture : levé (le passage n'est pas noté).
 * @param {string} at @param {{ get?: (at: string, url: string) => Promise<any>, classer?: (m: any) => string|null }} [o]
 * @returns {Promise<{ mails: any[], aVerifier: { de: string, sujet: string, recu: string }[], quand: string }>}
 */
export async function lireIndesirables(at, { get, classer } = {}) {
  const lit = get || (await import('./_tri_boite.js')).gget;
  const quand = new Date().toISOString();
  const r = await lit(at, '/me/mailFolders/junkemail/messages?$select=id,subject,from,receivedDateTime,isRead,bodyPreview,conversationId,hasAttachments,internetMessageId,internetMessageHeaders&$orderby=receivedDateTime desc&$top=50');
  const cl = classer || (await import('./_lmnp_mails.js')).classerIndesirable;
  const mails = [], aVerifier = [];
  for (const m of (r && r.value) || []) {
    const c = cl(m);
    if (c === 'collecte') mails.push({ ...m, indesirable: true });
    else if (c === 'a_verifier') aVerifier.push({ de: String(((m.from || {}).emailAddress || {}).address || ''), sujet: String(m.subject || '').slice(0, 80), recu: m.receivedDateTime });
  }
  return { mails, aVerifier, quand };
}

/** Vrai si une source dépend de la boîte : boîte principale, document qui la cite, ou source connue hors catalogue. */
export function aDesSources(e, conf = BOITES, catalogues = [LMNP, GESTION]) {
  if (e.id === conf.principale || (e.sourcesHorsCases || []).length) return true;
  const docs = catalogues.flatMap((c) => [...(c.biens || []).flatMap((b) => b.docs || []), ...Object.values(c.societes || {}).flatMap((s) => (s.groupes || []).flatMap((gr) => gr.docs || []))]);
  return docs.some((d) => d.boite === e.id);
}

/**
 * Contrôle de nuit (SUI2) : boîte lue habituellement et non lue depuis plus de 48 h (ou passages illisibles) = alerte bloquante ;
 * boîte jamais connectée ou jamais lue qui a des sources = alerte mineure persistante « en attente de Franck » (hors compteur) ;
 * boîte en attente de son premier passage : rien.
 * @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, maintenant?: number, conf?: any }} [o] @returns {Promise<{ decl: string, message: string, bloquant: boolean }[]>}
 */
export async function controlesBoitesNuit({ lire, ecrire, maintenant = Date.now(), conf = BOITES } = {}) {
  const etats = etatsBoites({ ...(await retenirDebut(await lirePassages(lire), { lire, ecrire, maintenant })), maintenant, conf });
  const sources = (e) => ((e.sourcesHorsCases || []).length ? ` (sources : ${e.sourcesHorsCases.map((s) => s.nom).join(', ')})` : '');
  return etats.filter((e) => !e.lue && !e.neutre && aDesSources(e, conf))
    .map((e) => (e.attenteFranck ? { decl: 'boîtes mail', message: `en attente de ${PRENOM} : ${e.message}${sources(e)}`, bloquant: false } : { decl: 'boîtes mail', message: `${e.message}${sources(e)}`, bloquant: true }));
}
