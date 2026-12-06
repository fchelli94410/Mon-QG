// Boîtes mail lues par la collecte (COL15, 06/12/2026 ; demande de changement DC8, docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md § 4.3).
// Toute adresse de facturation d'une source est une boîte de config/boites.json. Une source la déclare (champ « boite » d'un
// document de config/lmnp.json ou config/gestion.json) ; sans champ, un document « collecte: mail » dépend de la boîte principale.
//  - chaque dossier lu d'une boîte (boîte de réception, Indésirables) a son dernier passage réussi (état du serveur, clé
//    « boites-passages », écrit par le tri des mails) ;
//  - boîte non lue (jamais connectée, jamais lue comme Gmail, ou plus de delaiHeures sans passage réussi) : les cases « manque »
//    de ses sources deviennent « à vérifier » avec le motif « non vérifié » (jamais « manque », jamais vertes par la boîte), la
//    source va dans la liste des trous (boites.trous) et la nuit a une alerte bloquante (api/_bilan_nuit.js).
// Gmail n'est JAMAIS lu (api/_chercher.js, api/_regles.js) : la seule sortie est de changer l'adresse de facturation.
import { BOITES, LMNP, GESTION } from './_config.js';
import { valeurEtat } from './_etat.js';

export const CLE_PASSAGES = 'boites-passages';
export const PRINCIPALE = BOITES.principale; // boîte lue par le tri des mails (api/_tri.js)
const H = 3600e3;
const ETATS_CASE = ['ok', 'manque', 'a_verifier', 'a_venir', 'introuvable'];
const quandParis = (t) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace(' ', ' à ');

/** Boîte dont dépend un document : son champ « boite », sinon la boîte principale s'il arrive par mail, sinon aucune. */
export const boiteDeDoc = (doc, conf = BOITES) => (doc && doc.boite ? doc.boite : doc && doc.collecte === 'mail' ? conf.principale : null);

/**
 * État de chaque boîte (pur). passages : { [boite]: { [dossier]: iso } } ; erreur : lecture des passages en échec (boîte non
 * vérifiée) ; nonMesure : mémoire du serveur pas branchée (poste de travail, tests) : les boîtes lues par le tri ne sont pas
 * jugées (cases laissées telles quelles), mais la nuit le dit (alerte bloquante).
 * @param {{ passages?: any, erreur?: string|null, nonMesure?: boolean, maintenant?: number, conf?: any }} [o]
 */
export function etatsBoites({ passages = {}, erreur = null, nonMesure = false, maintenant = Date.now(), conf = BOITES } = {}) {
  const delai = Number(conf.delaiHeures) || 48;
  return (conf.boites || []).map((b) => {
    const base = { id: b.id, adresse: b.adresse, lecture: b.lecture, consigne: b.consigne || '', sourcesHorsCases: b.sourcesHorsCases || [] };
    if (b.lecture === 'jamais') return { ...base, etat: 'jamais_lue', lue: false, dernierReussi: null, message: `${b.adresse} n'est jamais lue : ${b.consigne}` };
    if (b.lecture === 'non_connectee') return { ...base, etat: 'non_connectee', lue: false, dernierReussi: null, message: `${b.adresse} n'est pas connectée à la collecte : ${b.consigne}` };
    if (nonMesure) return { ...base, etat: 'non_mesuree', lue: false, nonMesure: true, dernierReussi: null, message: `${b.adresse} : passages non mesurés (mémoire du serveur pas branchée)` };
    if (erreur) return { ...base, etat: 'inconnu', lue: false, dernierReussi: null, message: `${b.adresse} : derniers passages illisibles (${erreur}), boîte non vérifiée` };
    const p = (passages && passages[b.id]) || {};
    const dossiers = (b.dossiers || []).map((d) => { const t = Date.parse(String(p[d.id] || '')); return { id: d.id, nom: d.nom, reussi: Number.isFinite(t) ? new Date(t).toISOString() : null }; });
    const jamais = dossiers.filter((d) => !d.reussi);
    if (jamais.length) return { ...base, etat: 'jamais', lue: false, dossiers, dernierReussi: null, message: `${b.adresse} : ${jamais.map((d) => d.nom).join(', ')} jamais lu${jamais.length > 1 ? 's' : ''} par la collecte (aucun passage réussi enregistré)` };
    const plusVieux = Math.min(...dossiers.map((d) => Date.parse(/** @type {string} */ (d.reussi))));
    const vieux = dossiers.filter((d) => maintenant - Date.parse(/** @type {string} */ (d.reussi)) > delai * H);
    const dernierReussi = new Date(plusVieux).toISOString();
    if (vieux.length) return { ...base, etat: 'panne', lue: false, dossiers, dernierReussi, message: `${b.adresse} : ${vieux.map((d) => `${d.nom} non lu depuis ${Math.floor((maintenant - Date.parse(/** @type {string} */ (d.reussi))) / H)} h (dernier passage réussi le ${quandParis(Date.parse(/** @type {string} */ (d.reussi)))})`).join(' ; ')}` };
    return { ...base, etat: 'ok', lue: true, dossiers, dernierReussi, message: null };
  });
}

const recompter = (docs) => { const c = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 }; for (const d of docs) for (const x of d.cases || []) if (ETATS_CASE.includes(x.etat)) c[x.etat]++; return c; };

/**
 * Applique l'état des boîtes aux groupes de cases (biens LMNP ou groupes d'une société) ; modifie les groupes et rend la liste
 * des trous : chaque source (document) dont la boîte n'est pas lue, puis chaque source connue hors catalogue d'une boîte non lue.
 * Une case « manque » d'une boîte non lue devient « à vérifier » (motif « non vérifié … ») et n'est plus « à demander » ; les
 * autres cases (déjà reçues avec leur pièce, à venir, introuvables par décision) ne changent pas.
 * @param {any[]} groupes @param {any[]} etats résultat d'etatsBoites @param {any} [conf]
 */
export function appliquerBoites(groupes, etats, conf = BOITES) {
  const parId = new Map((etats || []).map((e) => [e.id, e])), trous = [];
  for (const g of groupes || []) {
    let change = false;
    for (const doc of g.docs || []) {
      const id = boiteDeDoc(doc, conf);
      if (!id) continue;
      const e = parId.get(id) || { id, adresse: id, etat: 'inconnue', lue: false, message: `boîte « ${id} » absente de config/boites.json` };
      if (e.lue || e.nonMesure) continue;
      let n = 0;
      doc.cases = (doc.cases || []).map((c) => {
        if (c.etat !== 'manque') return c;
        n++; change = true;
        const { aDemander, ...reste } = c;
        return { ...reste, etat: 'a_verifier', nonVerifie: true, boite: e.id, motif: `non vérifié : ${e.message}` };
      });
      trous.push({ groupe: g.nom, document: doc.nom, boite: e.id, adresse: e.adresse, etat: e.etat, cases_non_verifiees: n, message: e.message });
    }
    if (change && g.compte) g.compte = recompter(g.docs || []);
  }
  for (const e of etats || []) if (!e.lue && !e.nonMesure) for (const s of e.sourcesHorsCases || []) trous.push({ source: s.nom, horsCatalogue: true, boite: e.id, adresse: e.adresse, etat: e.etat, ...(s.depuis ? { depuis: s.depuis } : {}), message: e.message });
  return trous;
}

/** Recalcule le total d'un écran après appliquerBoites (mêmes clés que le moteur des cases). */
export function totalDe(groupes) {
  const t = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const g of groupes || []) { for (const k of Object.keys(g.compte || {})) t[k] += g.compte[k]; t.a_classer += (g.aClasser || []).length; }
  return t;
}

/** Derniers passages lus dans l'état du serveur. @param {(k: string) => Promise<any>} [lire] */
export async function lirePassages(lire) {
  try {
    const lit = lire || (await import('./_souvenirs.js')).etatLire;
    const v = valeurEtat(await lit(CLE_PASSAGES)) || {};
    const { _maj, ...passages } = v;
    return { passages, erreur: null, nonMesure: false };
  } catch (e) {
    const x = /** @type {any} */ (e);
    return x && x.pasBranchee ? { passages: null, erreur: null, nonMesure: true } : { passages: null, erreur: (x && x.message) || 'erreur inconnue', nonMesure: false };
  }
}

/**
 * Écran (LMNP ou société) : lit les passages, applique les boîtes aux groupes, recalcule le total, rend { etats, trous }.
 * @param {any} data écran (total) @param {any[]} groupes @param {{ lire?: (k: string) => Promise<any>, maintenant?: number }} [o]
 */
export async function boitesDeLEcran(data, groupes, { lire, maintenant = Date.now() } = {}) {
  const etats = etatsBoites({ ...(await lirePassages(lire)), maintenant });
  const trous = appliquerBoites(groupes, etats);
  if (data && data.total) data.total = totalDe(groupes);
  return { etats: etats.map(({ consigne, sourcesHorsCases, ...e }) => e), trous };
}

/** Le tri a lu ces dossiers de la boîte : leur dernier passage réussi est noté. @param {string} boite @param {Record<string, string>} dossiers @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any> }} [o] */
export async function noterPassages(boite, dossiers, { lire, ecrire } = {}) {
  const s = lire && ecrire ? null : await import('./_souvenirs.js');
  const lit = lire || /** @type {any} */ (s).etatLire, ecrit = ecrire || /** @type {any} */ (s).etatEcrire;
  const { _maj, ...v } = valeurEtat(await lit(CLE_PASSAGES)) || {};
  v[boite] = { ...(v[boite] || {}), ...dossiers };
  await ecrit(CLE_PASSAGES, v);
  return v;
}

/**
 * Indésirables de la boîte principale (COL15) : les 50 derniers mails, seuls ceux des sources connues de la collecte sont rendus
 * (jamais une pièce de pub rangée) ; lecture réussie = passage noté. Échec : [] et rien de noté (la boîte passera « non lue »).
 * @param {string} at @param {{ get?: (at: string, url: string) => Promise<any>, noter?: (b: string, d: Record<string, string>) => Promise<any>, connu?: (m: any) => boolean }} [o]
 */
export async function indesirablesConnus(at, { get, noter, connu } = {}) {
  try {
    const lit = get || (await import('./_tri_boite.js')).gget;
    const r = await lit(at, '/me/mailFolders/junkemail/messages?$select=id,subject,from,receivedDateTime,isRead,bodyPreview,conversationId,hasAttachments,internetMessageId&$orderby=receivedDateTime desc&$top=50');
    const estConnu = connu || (await import('./_lmnp_mails.js')).connuDeLaCollecte;
    const mails = ((r && r.value) || []).filter(estConnu).map((m) => ({ ...m, indesirable: true }));
    await (noter || noterPassages)(BOITES.principale, { junkemail: new Date().toISOString() }).catch((e) => console.warn('passage des Indésirables', e.message));
    return mails;
  } catch (e) { console.warn('Indésirables non lus', /** @type {any} */ (e).message); return []; }
}

/** Vrai si une source dépend de la boîte : boîte principale, document qui la cite, ou source connue hors catalogue. */
export function aDesSources(e, conf = BOITES, catalogues = [LMNP, GESTION]) {
  if (e.id === conf.principale || (e.sourcesHorsCases || []).length) return true;
  const docs = catalogues.flatMap((c) => [...(c.biens || []).flatMap((b) => b.docs || []), ...Object.values(c.societes || {}).flatMap((s) => (s.groupes || []).flatMap((gr) => gr.docs || []))]);
  return docs.some((d) => d.boite === e.id);
}

/**
 * Contrôle de nuit (SUI2) : toute boîte qui a des sources et n'est pas lue = alerte bloquante (jamais connectée : permanente).
 * @param {{ lire?: (k: string) => Promise<any>, maintenant?: number, conf?: any }} [o] @returns {Promise<{ decl: string, message: string, bloquant: boolean }[]>}
 */
export async function controlesBoitesNuit({ lire, maintenant = Date.now(), conf = BOITES } = {}) {
  const etats = etatsBoites({ ...(await lirePassages(lire)), maintenant, conf });
  return etats.filter((e) => !e.lue && aDesSources(e, conf)).map((e) => ({ decl: 'boîtes mail', message: `${e.message}${(e.sourcesHorsCases || []).length ? ` (sources : ${e.sourcesHorsCases.map((s) => s.nom).join(', ')})` : ''}`, bloquant: true }));
}
