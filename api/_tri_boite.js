// Boîte Outlook du tri des mails (04/12 : sorti de api/_tri.js, trop gros, bonne pratique 3.4) :
// connexion Outlook gardée sur le serveur (chiffrée), dossiers Outlook, règle « sans intérêt », regroupement des anciens dossiers,
// jeton du serveur, entretien de nuit de la liste. Aucun import de _tri.js (pas de boucle).
import crypto from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { notion, withRetry, DEFAULT_JOURNAL } from './_lib.js';
import { msConfig } from './_ms.js';
import { reglageLecture, jetonLecture } from './_ms_lecture.js';
import { BOITES, TRI } from './_config.js';

export const TRI_NOM = 'Tri des mails (Mon QG)';
export const journalDs = () => (process.env.NOTION_JOURNAL_ID || DEFAULT_JOURNAL).trim();
export const G = 'https://graph.microsoft.com/v1.0';
// Décision du 04/11 : 4 grands dossiers seulement (+ « Sans intérêt »).
export const IMMO = 'Immobilier', SOC = 'Sociétés', PRO = 'Pro et projets', PERSO = 'Perso';
export const SANS = 'Sans intérêt';

// ---------- Jeton Outlook gardé sur le serveur (chiffré, dans la ligne « Tâche auto » du Journal) ----------
const cle = () => crypto.createHash('sha256').update('mon-qg-tri-v1|' + (process.env.MICROSOFT_CLIENT_SECRET || '')).digest();
function chiffre(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', cle(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
function dechiffre(b64) {
  try {
    const b = Buffer.from(b64, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', cle(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}
export const morceaux = (s) => { const out = []; for (let i = 0; i < s.length; i += 1900) out.push({ type: 'text', text: { content: s.slice(i, i + 1900) } }); return out; };

export async function ligneEtat() {
  const d = await notion(`data_sources/${journalDs()}/query`, 'POST', {
    page_size: 1,
    filter: { and: [{ property: 'Type', select: { equals: 'Tâche auto' } }, { property: 'Titre', title: { equals: TRI_NOM } }] }
  });
  let row = (d.results || [])[0];
  if (!row) {
    row = await notion('pages', 'POST', {
      parent: { type: 'data_source_id', data_source_id: journalDs() },
      properties: { Titre: { title: [{ text: { content: TRI_NOM } }] }, Type: { select: { name: 'Tâche auto' } }, 'Résumé': { rich_text: [{ text: { content: 'Pas encore lancée.' } }] } }
    });
  }
  const kids = await notion(`blocks/${row.id}/children?page_size=20`);
  const bloc = (kids.results || []).find((b) => b.type === 'code');
  const etat = bloc ? dechiffre((bloc.code.rich_text || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('')) : null;
  const quand = row.properties && row.properties.Quand && row.properties.Quand.date && row.properties.Quand.date.start;
  const statut = row.properties && row.properties.Statut && row.properties.Statut.select && row.properties.Statut.select.name;
  return { rowId: row.id, blocId: bloc && bloc.id, etat: etat || {}, dernier: quand ? new Date(quand) : null, statut };
}
export async function ecrireEtat(L, etat) {
  const code = { rich_text: morceaux(chiffre(etat)), language: 'plain text' };
  if (L.blocId) await withRetry(() => notion(`blocks/${L.blocId}`, 'PATCH', { code }));
  else {
    const r = await withRetry(() => notion(`blocks/${L.rowId}/children`, 'PATCH', { children: [{ object: 'block', type: 'code', code }] }));
    L.blocId = ((r.results || [])[0] || {}).id;
  }
}

// Appelé quand l'appli est ouverte avec Outlook connecté : garde (au plus une fois par jour) la connexion pour le tri.
export async function garderConnexion(refreshToken, { force = false } = {}) {
  if (!refreshToken) return;
  const L = await ligneEtat();
  if (!force && L.etat.rt && L.etat.rtLe && Date.now() - L.etat.rtLe < 20 * 3600 * 1000) return;
  await ecrireEtat(L, { ...L.etat, rt: refreshToken, rtLe: Date.now() });
}

// Règles Outlook « Copie dans Archive (1/2) et (2/2) » créées le 20/11/2026 : tout mail reçu depuis a sa copie dans Archive
export const COPIE_ARCHIVE_DEPUIS = BOITES.copieArchiveDepuis || '9999'; // 07/12 (T13) : config/boites.json ; absente = aucune copie supposée
export const COPIE_ARCHIVE_JUSQUA = BOITES.copieArchiveJusqua || '9999'; // 09/12 : copies vers Archive coupées ; « Archive » rangé chaque nuit après cette date

export async function jetonMail(rt, scope = 'Mail.ReadWrite offline_access') {
  if (reglageLecture().etat !== 'aucune') return null; // lot secours-lecture-2 : ce programme lit seulement, jamais par l'ancienne connexion
  const c = msConfig();
  if (c.error || !c.secret || !rt) return null;
  const body = new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, refresh_token: rt, grant_type: 'refresh_token', scope });
  const r = await fetch(`https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`, { method: 'POST', body });
  const d = await r.json().catch(() => ({}));
  return d.access_token ? { at: d.access_token, rt: d.refresh_token || rt } : { erreur: d.error || 'refus' };
}

export const gget = async (at, url) => {
  const r = await fetch(url.startsWith('http') ? url : G + url, { headers: { Authorization: 'Bearer ' + at, Prefer: 'IdType="ImmutableId", outlook.body-content-type="text"' } });
  if (!r.ok) { throw Object.assign(new Error('Outlook ' + r.status), { status: r.status }); }
  return r.json();
};
// Dossier Outlook par nom (créé s'il manque) ; « Sans intérêt » reprend l'ancien dossier « Pub » (renommé, rien perdu)
export async function dossierNom(at, nom, ancien) {
  const cherche = async (n) => { const d = await gget(at, `/me/mailFolders?$filter=${encodeURIComponent(`displayName eq '${n.replace(/'/g, "''")}'`)}&$select=id`).catch(() => ({})); return d.value && d.value[0] && d.value[0].id; };
  let id = await cherche(nom);
  if (id) return id;
  const h = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' };
  if (ancien && (id = await cherche(ancien))) {
    await fetch(`${G}/me/mailFolders/${id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ displayName: nom }) }).catch(() => {});
    return id;
  }
  const c = await (await fetch(G + '/me/mailFolders', { method: 'POST', headers: h, body: JSON.stringify({ displayName: nom }) })).json().catch(() => ({}));
  return c.id || null;
}
// 09/12 (Franck : « si ce dossier est déplacé ou renommé, il garde toujours cette règle ») : chaque dossier du tri est
// retrouvé par son identifiant fixe, noté la première fois (memo = état du tri › dossiers). Renommé ou glissé dans un autre
// dossier, il garde le même identifiant : les règles le suivent. Le nom ne sert que si l'identifiant n'existe plus
// (dossier supprimé pour de bon) ; un dossier mis dans « Éléments supprimés » (memo.corbeille) ne reçoit plus rien.
/** @param {any} at @param {string} nom @param {{ ids: Record<string, string>, corbeille?: string }} memo @param {string} [ancien] */
export async function dossierStable(at, nom, memo, ancien) {
  const connu = memo.ids[nom];
  if (connu) {
    const f = await gget(at, `/me/mailFolders/${encodeURIComponent(connu)}?$select=id,parentFolderId`).catch((e) => (e.status === 404 ? null : { id: connu, garde: true }));
    if (f && f.garde) return connu; // Outlook injoignable un instant : on garde l'identifiant noté, jamais un nouveau dossier
    if (f && f.id && !(memo.corbeille && f.parentFolderId === memo.corbeille)) return f.id;
  }
  const id = await dossierNom(at, nom, ancien);
  if (id) memo.ids[nom] = id;
  return id;
}
// 28/11 (Franck : « que ça se classe plus vite ») : les expéditeurs SÛRS (liste sans intérêt + « je range » de la revue du
// dimanche) partent dès l'arrivée grâce à une règle d'Outlook tenue à jour par Mon QG (marche même si Mon QG est en panne).
// Il faut le droit « MailboxSettings.ReadWrite » : sans lui, rien ne change (le tri toutes les 10 min les range quand même).
export const REGLE_OUTLOOK = 'Mon QG – sans intérêt';
// 09/12 : mots de l'objet qui gardent un mail dans la boîte malgré la règle « sans intérêt » (Outlook ne lit pas les expressions)
export const MOTS_IMPORTANTS = ['facture', 'paiement', 'prélèvement', 'échéance', 'appel de fonds', 'compte-rendu', 'contrat', 'impôt', 'impots', 'commande', 'rendez-vous', 'virement', 'relance', 'sinistre', 'résiliation', 'avis d', 'document', 'urgent', 'remboursement', 'livraison'];
export function corpsRegleOutlook(liste, dossier) {
  const exp = [...new Set(liste.map((x) => String(x || '').trim().toLowerCase()).filter((x) => x.length >= 4))].sort().slice(0, 400);
  // 09/12 (Franck) : un mail important d'un expéditeur « sans intérêt » (paiement, facture, contrat…) reste dans la boîte
  return { displayName: REGLE_OUTLOOK, sequence: 1, isEnabled: true, conditions: { senderContains: exp }, exceptions: { subjectContains: MOTS_IMPORTANTS }, actions: { moveToFolder: dossier, stopProcessingRules: false } };
}
export async function tenirRegleOutlook(rt, liste, dossier, etat) {
  if (!dossier || !liste.length) return null;
  const corps = corpsRegleOutlook(liste, dossier);
  const cle = crypto.createHash('sha1').update(JSON.stringify(corps)).digest('hex');
  if (etat.regleOutlook === cle && Date.now() - (etat.regleOutlookLe || 0) < 86400000) return 'à jour';
  const j = await jetonMail(rt, 'MailboxSettings.ReadWrite offline_access');
  if (!j || !j.at) return 'droit Outlook manquant (MailboxSettings.ReadWrite)';
  if (j.rt) etat.rt = j.rt;
  const h = { Authorization: 'Bearer ' + j.at, 'Content-Type': 'application/json' };
  const l = await fetch(`${G}/me/mailFolders/inbox/messageRules`, { headers: h });
  if (!l.ok) return 'règles Outlook illisibles (' + l.status + ')';
  const ex = ((await l.json()).value || []).find((r) => r.displayName === REGLE_OUTLOOK);
  const r = await fetch(`${G}/me/mailFolders/inbox/messageRules${ex ? '/' + ex.id : ''}`, { method: ex ? 'PATCH' : 'POST', headers: h, body: JSON.stringify(corps) });
  if (!r.ok) return 'règle Outlook refusée (' + r.status + ')';
  etat.regleOutlook = cle; etat.regleOutlookLe = Date.now();
  return ex ? 'mise à jour' : 'créée';
}

// « Sans intérêt » vidé tout seul : plus de 30 jours → « Éléments supprimés » (récupérable), 50 par passage
export async function viderSansInteret(at, id) {
  if (!id) return 0;
  const avant = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  // 03/12 soir : 150 par nuit (avant 50 : « Sans intérêt » gardait plus de 2 300 mails)
  let n = 0;
  for (let p = 0; p < 3; p++) {
    const d = await gget(at, `/me/mailFolders/${id}/messages?$select=id&$top=50&$filter=${encodeURIComponent(`receivedDateTime lt ${avant}`)}`).catch(() => ({ value: [] }));
    if (!(d.value || []).length) break;
    n += (await deplacer(at, d.value.map((m) => ({ id: m.id, vers: 'deleteditems' })))) || 0;
  }
  return n;
}
// Regroupement des anciens dossiers (décision du 04/11) : leurs mails vont dans les 4 grands dossiers,
// un peu à chaque passage de rangement. Les dossiers vides restent (jamais de suppression). Un dossier inconnu n'est pas touché.
/** @type {Array<[string, RegExp]>} */
const ANCIENS = Object.entries(TRI.anciensDossiers || {}).map(([k, re]) => /** @type {[string, RegExp]} */ ([{ IMMO, SOC, PRO, PERSO }[k], re])); // 07/12 (T13) : config/tri.json
const NOUVEAUX = new Set([IMMO, SOC, PRO, PERSO, SANS]);
export async function regrouper(at, budget = 300) {
  const cibles = {};
  const aVider = [];
  const inconnus = [];
  async function parcours(id, herite, prof) {
    const d = await gget(at, `/me/mailFolders/${id}/childFolders?$select=id,displayName,totalItemCount,childFolderCount&$top=100`).catch(() => ({ value: [] }));
    for (const f of d.value || []) {
      if (NOUVEAUX.has(f.displayName) && prof === 0) continue;
      const m = (ANCIENS.find(([, re]) => re.test(f.displayName)) || [])[0] || herite;
      if (m && f.totalItemCount > 0) aVider.push({ id: f.id, vers: m });
      if (!m && prof === 0 && f.totalItemCount + f.childFolderCount > 0 && !/^(bo[îi]te de r[ée]ception|inbox|[ée]l[ée]ments|sent|brouillons|drafts|courrier ind[ée]sirable|junk|archive|bo[îi]te d'envoi|outbox|historique|conversation|notes|rss|sync|flux|journal|t[âa]ches|tasks|calendrier|contacts)/i.test(f.displayName)) inconnus.push(f.displayName);
      if (f.childFolderCount && prof < 4) await parcours(f.id, m, prof + 1);
    }
  }
  const racine = await gget(at, '/me/mailFolders/msgfolderroot?$select=id').catch(() => ({}));
  if (!racine.id) return { deplaces: 0, reste: 0, inconnus };
  await parcours(racine.id, null, 0);
  let deplaces = 0;
  for (const f of aVider) {
    if (deplaces >= budget) break;
    if (!(f.vers in cibles)) cibles[f.vers] = await dossierNom(at, f.vers);
    if (!cibles[f.vers]) continue;
    const l = await gget(at, `/me/mailFolders/${f.id}/messages?$select=id&$top=${Math.min(50, budget - deplaces)}`).catch(() => ({ value: [] }));
    const n = await deplacer(at, (l.value || []).map((m) => ({ id: m.id, vers: cibles[f.vers] })));
    deplaces += n;
    if (n === (l.value || []).length && n === 50) aVider.push(f); // encore des mails : on y revient
  }
  return { deplaces, reste: Math.max(0, aVider.length), inconnus };
}
// ---------- Regroupement des anciens dossiers mails : retiré (RET5, 09/12, C89) ----------
// Le workflow de regroupement des dossiers mails (lancé à la main, dernier passage en novembre) est retiré. L'op « regrouper »
// d'api/home.js (fichier gelé, contrôles X-2 et AG-X) reste écrite mais répond vide : rien n'est lu, déplacé ni supprimé.
// À retirer de home.js quand il sera rouvert.
/** @param {any} _at @returns {Promise<any[]>} */
export async function inventaireDossiers(_at) { return []; }
/** @param {any} _at @param {any} [_options] */
export async function regrouperTout(_at, _options) { return { deplaces: 0, fini: true, sansCarte: [], supprimes: [], dossiers: [] }; }
// Déplacements groupés (20 par appel) ; renvoie le nombre réussi
export async function deplacer(at, moves) {
  let ok = 0;
  for (let i = 0; i < moves.length; i += 20) {
    const requests = moves.slice(i, i + 20).map((m, k) => ({ id: String(k), method: 'POST', url: `/me/messages/${m.id}/move`, headers: { 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' }, body: { destinationId: m.vers } }));
    const r = await fetch(G + '/$batch', { method: 'POST', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, body: JSON.stringify({ requests }) });
    const d = await r.json().catch(() => ({}));
    ok += (d.responses || []).filter((x) => x.status >= 200 && x.status < 300).length;
  }
  return ok;
}

// Jeton Outlook gardé côté serveur (connexion du tri), pour les routes qui écrivent un brouillon
// 18/11 (chrono) : chaque appel relisait la ligne d'état dans Notion (2 appels), redemandait un jeton à Microsoft et
// réécrivait la clé dans Notion : ~1 s par outil qui touche Outlook, parfois 2 fois dans le même outil.
// Le jeton (valable 60 à 90 min) est gardé 30 min en mémoire par périmètre ; les appels simultanés partagent la même demande.
const JETONS = new Map();
export function oublierJetons() { JETONS.clear(); LIGNE = null; }
/** @param {string} [scope] @param {{ lecture?: boolean }} [o] lecture : l'appelant lit seulement, même s'il demande un droit d'écriture */
export async function jetonServeur(scope, { lecture = false } = {}) {
  if (reglageLecture().etat !== 'aucune') return jetonLecture(scope, { lecture }); // avant les jetons gardés : une écriture n'en reçoit aucun
  const k = scope || '';
  const c = JETONS.get(k);
  if (c && c.exp > Date.now()) return c.p;
  const p = jetonNeuf(scope);
  JETONS.set(k, { p, exp: Date.now() + 30 * 60000 });
  p.then((at) => { if (!at) JETONS.delete(k); }, () => JETONS.delete(k));
  return p;
}
// la ligne d'état (requête lente sur le gros Journal) est lue une fois pour les demandes simultanées de plusieurs périmètres
let LIGNE = null;
function ligneJeton() {
  if (!LIGNE || LIGNE.exp < Date.now()) { const p = ligneEtat(); LIGNE = { p, exp: Date.now() + 60000 }; p.catch(() => { LIGNE = null; }); }
  return LIGNE.p;
}
async function jetonNeuf(scope) {
  const L = await ligneJeton();
  const j = L.etat.rt ? await jetonMail(L.etat.rt, scope) : null;
  if (!j || !j.at) return null;
  // 18/11 (chrono en ligne : cette écriture du bloc Notion prenait 13 à 16 s et bloquait l'outil) : la nouvelle clé est gardée
  // en arrière-plan, au plus une fois toutes les 12 h. L'ancienne clé reste valable (Microsoft ne la révoque pas, 90 jours).
  if (j.rt && j.rt !== L.etat.rt) {
    L.etat.rt = j.rt;
    // 27/11 : la version de test (preview) ne réécrit jamais la ligne d'état : elle écraserait l'état du tri de l'appli en service
    if (process.env.VERCEL_ENV !== 'preview' && (!L.etat.rtLe || Date.now() - L.etat.rtLe > 12 * 3600 * 1000)) {
      L.etat.rtLe = Date.now();
      waitUntil(ecrireEtat(L, L.etat).catch((e) => console.warn('clé outlook', e.message)));
    }
  }
  return j.at;
}

// 03/12 (Franck) : entretien de la liste (doublons, petits dossiers « · » → tâches, rattachement aux dossiers).
// Chaque nuit, et à la demande depuis l'appli (/api/home?op=entretien) pour voir l'effet tout de suite.
// Ne touche pas aux mails (le rangement de la boîte reste la nuit).
export async function entretienListe({ max = 40 } = {}) {
  const bilan = {};
  // 04/12 : fiches créées à la main dans Notion recopiées dans le cœur (celles déjà dans le cœur ne sont pas écrasées)
  bilan.fiches = await (await import('./_coeur/fiches.js')).importer().catch((e) => ({ erreur: e.message }));
  // 03/12 (Franck) : chaque tâche et attente rattachée à son dossier (lien Notion, sinon l'IA sûre, sinon une question)
  await (async () => {
    const { dossiersOuverts } = await import('./_dossiers.js');
    const { ficheDe } = await import('./_coeur/miroir.js');
    const { coeur } = await import('./_coeur/index.js');
    const k = coeur({ qui: 'nuit' });
    const tous = await dossiersOuverts();
    // 03/12 (Franck) : les petits dossiers « · » (une seule chose à suivre) deviennent des tâches ; fiche archivée
    const { transformerPetitsDossiers, estPetit } = await import('./_coeur/petits.js');
    const { propsMiseAJour, ecrirePageFiche } = await import('./_dossiers.js');
    const { jourParis } = await import('./_coeur/dates.js');
    const devenus = await transformerPetitsDossiers(k, tous, (d, note) => ecrirePageFiche(d.id, propsMiseAJour(d, { note, clos: true })), jourParis());
    bilan.petits = devenus; if (devenus.length) console.log('petits dossiers :', JSON.stringify(devenus));
    // 03/12 : dossiers déclarés finis à la revue du dimanche → fiche Notion archivée (rien n'est supprimé)
    const finis = await k.base.etats('dossier-fini:').catch(() => ({}));
    for (const d of tous.filter((x) => finis[x.id] && !finis[x.id].archive)) {
      await ecrirePageFiche(d.id, propsMiseAJour(d, { note: 'Dossier fini (revue du dimanche)', clos: true }))
        .then(() => k.base.etatEcrire('dossier-fini:' + d.id, { ...finis[d.id], archive: jourParis() })).catch((e) => console.warn('dossier fini', e.message));
    }
    const dossiers = tous.filter((d) => !estPetit(d)).map((d) => ({ id: d.id, titre: d.titre, ou: d.fiche && d.fiche.ou, contact: d.contact }));
    const b = await k.rattacherDossiers({ max, dossiers, parentNotion: (table, el) => ficheDe(table, { ...el, dossier_id: null }) });
    bilan.dossiers = b; if (b.rattachees.length || b.questions) console.log('dossiers :', JSON.stringify(b));
  })().catch((e) => console.warn('rattachement dossiers', e.message));
  // 03/12 (Franck) : attente envers un site (impôts, Ameli…) arrivée à sa date → tâche « Vérifier sur le site »
  await (async () => {
    const { verifierSites } = await import('./_coeur/sites.js');
    const { coeur } = await import('./_coeur/index.js');
    const { jourParis } = await import('./_coeur/dates.js');
    bilan.sites = await verifierSites(coeur({ qui: 'nuit' }), jourParis());
    if (bilan.sites.length) console.log('vérifier sur un site :', JSON.stringify(bilan.sites));
  })().catch((e) => console.warn('vérifier sites', e.message));
  // R8 : attente relancée 2 fois sans réponse → question « relancer, appeler, attendre ou abandonner ? »
  await import('./_coeur/index.js').then(({ coeur }) => coeur({ qui: 'nuit' }).deciderRelances())
    .then((n) => { bilan.decider = n; }).catch((e) => console.warn('relances à décider', e.message));
  // TAC4 et TAC6 (refonte agenda, spec § 4.4) : premier passage du jour de Paris (0 h 17 l'hiver) : retard de plus de 7 jours →
  // « Un jour » (ligne « Fait seul » avec Annuler) ; 31e jour dans « Un jour » → « Je la remets dans une semaine ? »
  await import('./_coeur/unJour.js').then(async (U) => { const k = (await import('./_coeur/index.js')).coeur({ qui: 'nuit' }); bilan.unJour = await U.passerUnJour(k); bilan.unJourQuestions = await U.poserUnJour(k); })
    .catch((e) => console.warn('un jour', e.message));
  // REL10 : documents attendus des dossiers ouverts → une attente par dossier, un élément par document (idempotent)
  await import('./_coeur/documentsAttente.js').then(async (D) => { bilan.documents = await D.attentesDesDossiers((await import('./_coeur/index.js')).coeur({ qui: 'nuit' })); })
    .catch((e) => console.warn('documents attendus', e.message));
  // TAC2 (08/12/2026) : anciennes tâches des robots pour eux-mêmes sorties de la liste vers le journal technique
  await import('./_coeur/index.js').then(async ({ coeur }) => { bilan.versJournalTechnique = await (await import('./_coeur/technique.js')).sortirTachesRobots(coeur({ qui: 'nuit' })); })
    .catch((e) => console.warn('journal technique', e.message));
  // 03/12 (Franck) : doublons de tâches déjà dans la liste, réglés seuls quand l'IA est sûre, sinon une question ;
  // TAC9 : toutes les paires de 50 à 90 % ont leur question au plus tard à ce passage du soir (api/_coeur/regroupement.js)
  const { rendezVous } = await import('./_coeur/api.js');
  const { jourParis, ajouterJours } = await import('./_coeur/dates.js');
  const aj = jourParis();
  const rv = await rendezVous(aj, ajouterJours(aj, 14)).catch(() => ({ evenements: [] }));
  await import('./_coeur/index.js').then(({ coeur }) => coeur({ qui: 'nuit' }).nettoyerDoublons({ evenements: /** @type {any} */ (rv.evenements || []) }))
    .then((b) => { if (b && (b.reunies.length || b.questions)) console.log('doublons :', JSON.stringify(b)); bilan.doublons = b; })
    .catch((e) => console.warn('doublons', e.message));
  return bilan;
}
// 09/12 : comme dossierStable, mais ne crée jamais le dossier (« À ranger », remplacé par « Archive »)
/** @param {any} at @param {string} nom @param {{ ids: Record<string, string>, corbeille?: string }} memo */
export async function chercherDossierSansCreer(at, nom, memo) {
  const connu = memo.ids[nom];
  if (connu) { const f = await gget(at, `/me/mailFolders/${encodeURIComponent(connu)}?$select=id,parentFolderId`).catch(() => null); if (f && f.id && f.parentFolderId !== memo.corbeille) return f.id; }
  const d = await gget(at, `/me/mailFolders?$filter=${encodeURIComponent(`displayName eq '${nom.replace(/'/g, "''")}'`)}&$select=id`).catch(() => ({}));
  const id = ((d && d.value) || [])[0]?.id || null;
  if (id) memo.ids[nom] = id;
  return id;
}
