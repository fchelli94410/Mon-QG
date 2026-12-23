// Recherche d'un document dans TOUTES les sources de Franck en un seul appel (09/11, décision de Franck).
// Règle : aucun document ne se demande à Franck sans ce résultat, source par source.
// Mon QG fouille lui-même OneDrive, Outlook (mails + pièces jointes) et Notion (tâches, relances, journal, pages ; RET3 : tâches, relances et dossiers lus dans le cœur).
// Franck n'utilise ni Gmail ni Google Drive : Claude ne doit JAMAIS les fouiller (18/11).
import { notion, withRetry } from './_lib.js';
import { jetonServeur } from './_tri.js';
import { chercher } from './_souvenirs.js';
import { lienPC } from './_outlookpc.js';
import { estCopieArchive } from './_archive_nom.js'; // lot 74a-archive : une copie de sécurité n'est jamais un document
import { dossierProfil, PRENOM } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
const net = (s) => String(s || '').replace(/['"]/g, ' ').replace(/\s+/g, ' ').trim();

async function graph(at, url, headers = {}) {
  const r = await fetch(G + url, { headers: { Authorization: 'Bearer ' + at, ...headers } });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès refusé'), { reconnect: true });
  if (!r.ok) throw new Error('Microsoft a répondu ' + r.status);
  return r.json();
}

async function oneDrive(at, q) {
  const d = await graph(at, `/me/drive/root/search(q='${encodeURIComponent(net(q))}')?$top=50&$select=name,webUrl,parentReference,file,lastModifiedDateTime`);
  return (d.value || []).filter((x) => x.file && !estCopieArchive(x.name)).slice(0, 25).map((x) => ({ nom: x.name, dossier: ((x.parentReference && x.parentReference.path) || '').replace(/^\/drive\/root:\/?/, ''), lien: x.webUrl, modifie: (x.lastModifiedDateTime || '').slice(0, 10) }));
}

async function outlook(at, q) {
  const d = await graph(at, `/me/messages?$search=${encodeURIComponent('"' + net(q) + '"')}&$top=15&$select=subject,from,receivedDateTime,hasAttachments,webLink`);
  return (d.value || []).map((m) => ({ sujet: m.subject, de: m.from && m.from.emailAddress && (m.from.emailAddress.name || m.from.emailAddress.address), date: (m.receivedDateTime || '').slice(0, 10), pj: !!m.hasAttachments, lien: m.webLink, lien_pc: lienPC(m.webLink) }));
}

// RET3 (G54, C91) : organisation lue dans le cœur = tâches, attentes et dossiers cherchés dans le cœur (la vérité) ; la recherche
// Notion garde son contrat (Journal, pages du mode d'emploi, autres pages) mais n'y prend plus les lignes des bases Liste et Relances
// (copies). Dossiers illisibles = erreur claire de la source, jamais une liste vide. Sans cœur branché : comme avant.
async function coeurCherche(q) {
  const k = (await import('./_coeur/claude.js')).k(); // la porte des outils de Claude (cœur)
  const mots = sansAccent(q).split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  const colle = (t) => { const x = sansAccent(t); return mots.length > 0 && mots.every((w) => x.includes(w)); };
  const [taches, attentes, fiches] = await Promise.all([k.base.lire('qg_taches', { statut: 'ouverte' }), k.base.lire('qg_relances', { statut: 'ouverte' }), (await import('./_dossiers.js')).dossiersOuverts().catch((e) => { throw new Error('dossiers de Mon QG illisibles (' + e.message + ')'); })]);
  return [
    ...fiches.filter((d) => colle([d.titre, d.fiche.ou, d.fiche.attend, d.fiche.etape, d.contact].join(' '))).map((d) => ({ titre: 'Dossier : ' + d.titre, lien: d.url || null, modifie: String(d.edite || '').slice(0, 10) })),
    ...taches.filter((t) => colle([t.titre, t.detail].join(' '))).map((t) => ({ titre: 'Tâche : ' + t.titre, lien: t.mail_lien || null, modifie: String(t.date || '').slice(0, 10) })),
    ...attentes.filter((r) => colle([r.objet, r.contact].join(' '))).map((r) => ({ titre: (r.genre === 'echeance' ? 'Échéance : ' : 'Attente : ') + r.objet, lien: r.mail_lien || null, modifie: String(r.envoye_le || '').slice(0, 10) }))
  ].slice(0, 15);
}
async function notionCherche(q) {
  const coeur = (await import('./_coeur/copieNotion.js')).lectureCoeur();
  const [d, duCoeur] = await Promise.all([withRetry(() => notion('search', 'POST', { query: net(q), page_size: 15 })), coeur ? coeurCherche(q) : []]);
  const { config } = await import('./_lib.js');
  const { relancesDs } = await import('./_relances.js');
  const copies = new Set([config().dataSource, relancesDs()].filter(Boolean).map((x) => String(x).replace(/-/g, '').toLowerCase()));
  const garder = (p) => !coeur || !copies.has(String((p.parent && p.parent.data_source_id) || '').replace(/-/g, '').toLowerCase());
  return [...duCoeur, ...(d.results || []).filter(garder).map((p) => {
    const props = p.properties || {};
    const t = Object.values(props).find((v) => v && v.type === 'title');
    const titre = t ? (t.title || []).map((x) => x.plain_text).join('') : ((p.title || []).map((x) => x.plain_text).join('') || '(sans titre)');
    return { titre, lien: p.url, modifie: (p.last_edited_time || '').slice(0, 10) };
  })];
}

// 17/11 (raté « bilans FCI ») : CARTE.md (OneDrive 00 - Claude) dit où vit chaque sujet. Elle est lue AVANT toute fouille,
// et le dossier qu'elle indique est fouillé en premier : plus de recherche large à l'aveugle.
const CARTE = `${dossierProfil('claude')}/CARTE.md`; // 07/12 (T13) : config/profil.json
// L'index des documents (texte des scans, lu par OCR) vit sur le PC de Franck, pas dans le nuage : Mon QG ne peut pas le lire d'ici.
// 04/12 : le texte des scans du portable arrive aussi chaque nuit dans la mémoire (api/_scans.js) : « Mémoire » le trouve déjà.
export const INDEX_PC = "Index des documents du PC : son texte arrive chaque nuit dans la mémoire (source Mémoire ci-dessus) ; pour un scan de la veille, sur le portable, python -I cherche.py \"%LOCALAPPDATA%\\IndexDocs\\index.db\" <mots> (mode d'emploi : dossier Claude/Index documents/LISEZ-MOI.md) ; ailleurs, dis en une ligne qu'il n'est pas joignable d'ici";
// Pure : un fichier de la mémoire (source document) -> ligne de résultat
export const ligneFichier = (x) => ({ nom: x.titre, dossier: (x.infos && x.infos.dossier) || '', lien: x.lien, modifie: String(x.quand || '').slice(0, 10) });
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VIDES = new Set(['les', 'des', 'du', 'de', 'la', 'le', 'pour', 'avec', 'nos', 'mes', 'mon', 'ma', 'une', 'un', 'et', 'sur', 'dans', 'aux']);
const motsDe = (qs) => [...new Set(qs.flatMap((q) => sansAccent(q).split(/[^a-z0-9]+/)).filter((w) => w.length >= 3 && !VIDES.has(w) && !/^\d+$/.test(w)))];
// singulier ou pluriel dans les deux sens (« holdings » trouve « holding », « bilan » trouve « bilans »)
const contient = (texte, w) => new RegExp('(^|[^a-z0-9])' + w.replace(/(.{3,})s$/, '$1') + 's?([^a-z0-9]|$)').test(sansAccent(texte));

// Pure : à partir du texte de la carte et des formulations, les lignes utiles et les dossiers OneDrive à fouiller d'abord.
export function dossiersDeLaCarte(texte, requetes) {
  const mots = motsDe(Array.isArray(requetes) ? requetes : [requetes]);
  const lignes = [], dossiers = [];
  for (const b of String(texte || '').split(/\n(?=## )/)) {
    const od = b.split('\n').find((l) => /^- OneDrive\s*:/.test(l));
    if (!od) continue;
    const brut = od.replace(/^- OneDrive\s*:\s*/, '').replace(/\([^)]*\)/g, '');
    const [base, reste] = brut.includes('→') ? [brut.split('→')[0].trim(), brut.split('→')[1]] : ['', brut];
    const subs = reste.split(',').map((x) => x.trim()).filter(Boolean);
    const vises = subs.filter((x) => mots.some((w) => contient(x, w)));
    if (vises.length) dossiers.push(...vises.map((x) => (base ? base + '/' + x : x)));
    else if (base && mots.some((w) => contient(b, w))) dossiers.push(base);
    else continue;
    lignes.push(...b.split('\n').filter((l) => /^(## |- (OneDrive|Règles|Sujets liés)\s*:)/.test(l)));
  }
  return { lignes, dossiers: [...new Set(dossiers)] };
}

async function lireCarte(at) {
  const r = await fetch(G + '/me/drive/root:/' + CARTE.split('/').map(encodeURIComponent).join('/') + ':/content', { headers: { Authorization: 'Bearer ' + at } });
  if (!r.ok) throw new Error('CARTE.md illisible (' + r.status + ')');
  return r.text();
}

async function dansDossier(at, dossier, q) {
  const chemin = dossier.split('/').map(encodeURIComponent).join('/');
  const d = await graph(at, `/me/drive/root:/${chemin}:/search(q='${encodeURIComponent(net(q))}')?$top=50&$select=name,webUrl,parentReference,file,lastModifiedDateTime`);
  return (d.value || []).filter((x) => x.file && !estCopieArchive(x.name)).slice(0, 25).map((x) => ({ nom: x.name, dossier: ((x.parentReference && x.parentReference.path) || '').replace(/^\/drive\/root:\/?/, ''), lien: x.webUrl, modifie: (x.lastModifiedDateTime || '').slice(0, 10) }));
}

export const MAX_RESULTATS = 20;
export const listeCoupee = (n) => `liste coupée (au moins ${n} trouvés, ${Math.min(n, MAX_RESULTATS)} montrés) : précise les mots (nom de la société, du bien, année)`;
// Pure : résultats des formulations d'une source → une ligne de source sans doublon.
// Audit 04/12 (M11) : une page pleine (25 OneDrive, 15 Outlook / mémoire / Notion) ou plus de 20 résultats gardés
// = liste coupée : on le dit (« au moins N »), au lieu de laisser croire que c'est tout.
export function fusionner(nom, qs, lots, plein = 0) {
  const vus = new Set(), res = [], erreurs = [];
  let pagePleine = false;
  lots.forEach((l, i) => {
    if (l.status === 'rejected') { erreurs.push(`${qs[i]} : ${l.reason && l.reason.message}`); return; }
    if (plein && l.value.length >= plein) pagePleine = true;
    for (const x of l.value) { const k = x.lien || JSON.stringify(x); if (!vus.has(k)) { vus.add(k); res.push(x); } }
  });
  return { source: nom, cherche: qs, trouve: res.length, resultats: res.slice(0, MAX_RESULTATS), ...(pagePleine || res.length > MAX_RESULTATS ? { liste_coupee: listeCoupee(res.length) } : {}), ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}) };
}
const fouilleur = (qs) => async (nom, fn, plein = 0) => fusionner(nom, qs, await Promise.allSettled(qs.map((q) => fn(q))), plein); // 18/11 (audit) : les formulations en même temps
// 1. CARTE.md : le bon dossier, et la fouille dedans. Audit 2 (M3) : UN dossier de la carte en erreur est nommé dans « erreur »
// (avant : erreur seulement si TOUS échouaient, sinon « 0 trouvé » sans rien dire et Claude pouvait demander le document).
export async function sourceCarte(at, qs) {
  const nomC = 'CARTE.md → bon dossier';
  if (!at) return { source: nomC, erreur: `connexion OneDrive à refaire dans Mon QG : lis CARTE.md (${dossierProfil('claude')}) avec ton connecteur avant de chercher ailleurs`, trouve: null };
  try {
    const plan = dossiersDeLaCarte(await lireCarte(at), qs);
    const rates = new Map();
    const dansLaCarte = async (q) => {
      const r = await Promise.allSettled(plan.dossiers.map((d) => dansDossier(at, d, q)));
      r.forEach((x, i) => { if (x.status === 'rejected') rates.set(plan.dossiers[i], String((x.reason && x.reason.message) || x.reason)); });
      if (r.every((x) => x.status === 'rejected')) throw r[0].reason;
      return r.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
    };
    const res = /** @type {any} */ (plan.dossiers.length ? await fouilleur(qs)(nomC, dansLaCarte, 25) : { source: nomC, trouve: 0, resultats: [] });
    if (rates.size) res.erreur = [res.erreur, 'dossier(s) de la carte pas fouillé(s) : ' + [...rates].map(([d, m]) => `${d} (${m})`).join(', ')].filter(Boolean).join(' ; ');
    return { ...res, lu: CARTE, lignes_de_la_carte: plan.lignes, dossiers: plan.dossiers, ...(plan.dossiers.length ? {} : { note: 'aucun thème de la carte ne correspond à ces mots : reformule avec le nom de la société, du bien ou de la personne' }) };
  } catch (e) { return { source: nomC, erreur: e.message + ` : lis CARTE.md (${dossierProfil('claude')}) avec ton connecteur avant de chercher ailleurs`, trouve: null }; }
}
// requetes : 1 à 4 formulations (ex. ["facture eau ACCM", "ACCM", "Saur"]) — chaque source est fouillée avec chacune
export async function chercherDocument(requetes) {
  const qs = [...new Set((Array.isArray(requetes) ? requetes : [requetes]).map(net).filter(Boolean))].slice(0, 4);
  if (!qs.length) throw new Error('Donne au moins un mot à chercher.');
  const at = await jetonServeur('Mail.ReadWrite Files.ReadWrite offline_access').catch(() => null);
  const fouille = fouilleur(qs);
  const carteP = sourceCarte(at, qs); // toutes les sources partent en même temps (18/11, audit)
  // 2. Liste de tous les fichiers OneDrive gardée par la mémoire (1 s), FICHIERS SEULS : sans ce filtre les mails passent devant
  //    (raté « bilans FCI » du 17/11 : « 2025 - Bilan - FCI.pdf » y était, noyé sous les mails de « bilans holdings »).
  const [carte, fichiers, od, ol, no] = await Promise.all([
    carteP,
    fouille('Mémoire : tous les fichiers OneDrive', async (q) => (await chercher(q, { sources: ['document'], limite: 15 })).map(ligneFichier), 15),
    at ? fouille('OneDrive', (q) => oneDrive(at, q), 25) : { source: 'OneDrive', erreur: 'connexion Outlook/OneDrive à refaire dans Mon QG', trouve: null },
    at ? fouille('Outlook (mails et pièces jointes)', (q) => outlook(at, q), 15) : { source: 'Outlook', erreur: 'connexion à refaire', trouve: null },
    fouille('Notion (tâches, relances, journal, pages)', notionCherche, 15) // RET3 : tâches, relances et dossiers lus dans le cœur
  ]);
  const sources = [carte, fichiers, od, ol, no];
  return {
    cherche: qs,
    sources,
    a_fouiller_aussi_par_claude: [INDEX_PC],
    ne_jamais_fouiller: `Gmail et Google Drive : ${PRENOM} ne s'en sert pas`,
    consigne: `Commence par « CARTE.md → bon dossier », puis « Mémoire : tous les fichiers OneDrive » : si le document y est, réponds avec, sans fouiller plus loin. Si les mots de la demande ne sont pas ceux du rangement (ex. « holding » pour le nom de la société), relis lignes_de_la_carte et rappelle avec le nom de la société ou du bien. Sinon montre à ${PRENOM} une ligne par source (jamais Gmail ni Google Drive). Si une source est en erreur ou pas fouillée, tu n'as PAS le droit de lui demander le document. Ne demande que s'il est introuvable partout ET indispensable.`
  };
}
