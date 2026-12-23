// D286 (16/12/2026, ordre de Franck : « tu ne vas pas plus loin tant que tu n'as pas compris qu'il faut fouiller avant ») :
// le robot du PC REFUSE d'ouvrir un site tant que la pièce n'a pas été cherchée ailleurs et le résultat écrit.
// Constat du 16/12 : la tâche de nuit rouvrait tous les sites chaque nuit, même sans rien de nouveau à y prendre.
// Trois cas, tous écrits dans le journal du robot avant toute ouverture :
// 1. site ouvert exprès (--seul, --voir, --connecter, --frais, ou sans option) : une fiche de fouille de moins de 24 h est exigée :
//    node pc/fouille.mjs --site=<id> --piece="ce qu'on cherche" --mots="a b|c d|e f" --index="réponse de chercher_document"
//    (3 façons de chercher au moins ; cherche dans l'inventaire de tout OneDrive et du PC, le texte des PDF, les relevés « Passages
//    sites » et les mails d'Outlook). Quelque chose de trouvé = refus, sauf --pas-la-piece="pourquoi ce n'est pas la bonne pièce" ;
// 2. tour de nuit : site à un document par mois (« attendu ») dont chaque mois fini est déjà rangé = pas ouvert ; même
//    manque qu'à la dernière visite (mois sans facture, documents pas décrits) = pas rouvert avant 14 jours ;
// 3. passage et recherche des pages, la nuit : pas ouvert si un passage réussi date de moins de 25 jours ; raté = un essai par
//    semaine, ou dès que sa fiche change ou qu'un mot de passe est rangé (pc/ranger-mot-de-passe.bat).
// --par-franck (double-clic de Franck sur un .bat) : ouvert, la recherche est faite et écrite quand même. Jamais ajouté par Claude.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chercher, lireInventaire } from './chercher.mjs';
import { dossierOneDrive, heureParis } from './sites.mjs';

const INDEX = path.join(os.homedir(), 'IndexDocs');
export const FICHES_F = path.join(INDEX, 'fouilles.json'), ETAT_F = path.join(INDEX, 'fouilles-nuit.json');
const JOUR_MS = 24 * 3600 * 1000;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const sa = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ecart = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / JOUR_MS);

/** Mois écrit dans le nom d'un document : « novembre 2026 » d'abord, sinon la date du début du nom ; sinon null (rien deviné). */
export function moisDuDocument(nom) {
  const m = new RegExp(`\\b(${MOIS.join('|')}) (20\\d{2})\\b`).exec(sa(nom));
  if (m) return `${m[2]}-${String(MOIS.indexOf(m[1]) + 1).padStart(2, '0')}`;
  const d = /^(20\d{2}-(?:0[1-9]|1[0-2]))\b/.exec(String(nom));
  return d ? d[1] : null;
}
/** Année du dernier mois fini (en janvier : l'année d'avant). */
export const anFini = (jour) => { const [a, m] = jour.split('-').map(Number); return m === 1 ? a - 1 : a; };
/** Mois finis de l'année ; jusqu'à fin juin, aussi les 12 mois de l'année d'avant (un papier de décembre arrive souvent tard). */
export function moisFinis(jour) {
  const [a, m] = jour.split('-').map(Number), mois = (an, n) => Array.from({ length: n }, (_, i) => `${an}-${String(i + 1).padStart(2, '0')}`);
  return [...(m <= 6 ? mois(a - 1, 12) : []), ...mois(a, m - 1)];
}
/** Mois finis pour lesquels aucun document « attendu » n'est dans l'inventaire. */
export function moisManquants(attendu, inventaire, jour) {
  const r = new RegExp(attendu, 'i'), vus = new Set(inventaire.filter((c) => r.test(c[2])).map((c) => moisDuDocument(c[2])));
  return moisFinis(jour).filter((x) => !vus.has(x));
}
/** Export cumulé (« toutes dates ») fait après la fin du dernier mois fini : date lue au début du nom. Pas d'export attendu = à jour. */
export const exportAJour = (motif, inventaire, jour) => !motif || inventaire.some((c) => new RegExp(motif, 'i').test(c[2]) && /^20\d{2}-\d{2}-\d{2} /.test(c[2]) && c[2].slice(0, 7) >= jour.slice(0, 7));
export const ficheValide = (f, maintenant) => !!(f && f.quand && maintenant - Date.parse(f.quand) < JOUR_MS && maintenant >= Date.parse(f.quand) - 60000 && (!f.trouve || f.pasLaPiece));

/**
 * Le site peut-il être ouvert ? Fonction pure (tests/fouille.test.js). Doute = non.
 * @param {any} s fiche du site
 * @param {{ mode: 'nomme'|'tour'|'passage'|'apprendre', jour: string, maintenant: number, parFranck?: boolean, inventaire: string[][]|null,
 *   passages?: { jour: string, connecte: boolean }[], etat?: any, fiche?: any, empreinte?: string }} o
 * @returns {{ ouvrir: boolean, raison: string, manque?: string }}
 */
export function decider(s, o) {
  if (!o.inventaire && o.parFranck) return { ouvrir: true, raison: 'recherche impossible (inventaire absent ou trop vieux) ; ouverture demandée par Franck (double-clic)' };
  if (!o.inventaire) return { ouvrir: false, raison: 'recherche impossible (inventaire des documents absent, vide ou de plus de 7 jours)' };
  const mot = sa(s.nom).split(/[^a-z0-9+]+/).find((x) => x.length > 1) || s.id;
  const n = chercher([`(^|[^a-z0-9])${mot.replace(/[+]/g, '\\+')}($|[^a-z0-9])`], o.inventaire).length, vu = `${n} document(s) « ${mot} » dans l'inventaire`;
  if (o.parFranck) return { ouvrir: true, raison: `${vu} ; ouverture demandée par Franck (double-clic)` };
  if (o.mode === 'nomme') {
    if (ficheValide(o.fiche, o.maintenant)) return { ouvrir: true, raison: `fouille faite pour « ${o.fiche.piece} »${o.fiche.pasLaPiece ? ` ; trouvé mais pas la bonne pièce : ${o.fiche.pasLaPiece}` : ' : rien trouvé'}` };
    return { ouvrir: false, raison: o.fiche && o.fiche.trouve && !o.fiche.pasLaPiece ? `la pièce « ${o.fiche.piece} » semble déjà là : la lire d'abord` : 'aucune fouille de moins de 24 h (node pc/fouille.mjs --site=… --piece=… --mots=… --index=…)' };
  }
  if (o.mode === 'tour') {
    const manque0 = !s.attendu ? ['documents mensuels pas décrits (« attendu »)'] : null;
    const manque = manque0 || [...moisManquants(s.attendu, o.inventaire, o.jour), ...(exportAJour(s.attenduExport, o.inventaire, o.jour) ? [] : ['export depuis la fin du dernier mois'])];
    if (!manque.length) return { ouvrir: false, raison: `${vu} ; au moins un document rangé pour chaque mois fini` };
    const t = (o.etat || {})[`tour|${s.id}`], cle = manque.join(', ');
    if (t && t.manque === cle && ecart(o.jour, t.jour) < 14) return { ouvrir: false, raison: `${vu} ; même manque qu'à la visite du ${t.jour} (${cle}) : pas avant 14 jours` };
    return { ouvrir: true, raison: `${vu} ; pas trouvé : ${cle}`, manque: cle };
  }
  const e = (o.etat || {})[`${o.mode}|${s.id}`], change = !!(e && e.empreinte !== o.empreinte), attend = o.mode === 'apprendre' ? 30 : 7;
  if (o.mode === 'passage') {
    const bon = (o.passages || []).filter((p) => p.connecte).map((p) => p.jour).sort().pop();
    if (bon && ecart(o.jour, bon) < 25 && !change) return { ouvrir: false, raison: `déjà lu le ${bon} (Passages sites), connecté : rien à revérifier avant 25 jours` };
  }
  if (e && !change && ecart(o.jour, e.jour) < attend) return { ouvrir: false, raison: `déjà essayé le ${e.jour}, rien de changé depuis : prochain essai après ${attend} jours` };
  return { ouvrir: true, raison: `${vu} ; ${e ? (change ? 'fiche ou coffre changé depuis le dernier essai' : `dernier essai le ${e.jour}`) : 'aucun essai noté'}` };
}

/** Cas d'un lancement de pc/factures.mjs, d'après ses options. */
export function modeDuLancement(argv) {
  const a = (x) => argv.some((y) => y === x || y.startsWith(`${x}=`));
  if (a('--seul') || a('--voir') || a('--connecter') || a('--frais')) return 'nomme';
  return a('--passage') ? 'passage' : a('--apprendre') ? 'apprendre' : a('--si-du') ? 'tour' : 'nomme';
}

/** Racine de OneDrive (parent de « 00 - Claude ») ou null. */
export const racineOneDrive = () => { const d = dossierOneDrive(process.env, fs.existsSync); return d ? path.dirname(d) : null; };
/** Règles gardées hors GitHub : OneDrive « 00 - Claude/Ranger/regles.json » (« cohotes », « bunqComptes », D287) ; {} si illisible. */
export const reglesPrivees = () => { const d = dossierOneDrive(process.env, fs.existsSync); return d ? lireJson(path.join(d, 'Ranger', 'regles.json')) : {}; };
const lireJson = (f) => { try { const x = JSON.parse(fs.readFileSync(f, 'utf8')); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch { return {}; } };
/** Inventaire de tout OneDrive et du PC (refait chaque nuit) ; null = recherche impossible. */
export function inventaireRecent(maintenant = Date.now(), d = dossierOneDrive(process.env, fs.existsSync)) {
  try {
    const f = path.join(d || '', 'Ranger', 'Inventaire des documents.csv');
    if (!d || maintenant - fs.statSync(f).mtimeMs > 7 * JOUR_MS) return null;
    const l = lireInventaire(fs.readFileSync(f, 'utf8')).filter((c) => c.length >= 5);
    return l.length ? l : null;
  } catch { return null; }
}
/** Relevés déjà faits d'un site : OneDrive « 00 - Claude/Passages sites/<jour>/<id>.txt ». */
export function passagesDuSite(id, d = dossierOneDrive(process.env, fs.existsSync)) {
  const p = d && path.join(d, 'Passages sites');
  if (!p || !fs.existsSync(p)) return [];
  return fs.readdirSync(p).filter((j) => /^20\d{2}-\d{2}-\d{2}$/.test(j) && fs.existsSync(path.join(p, j, `${id}.txt`)))
    .map((jour) => ({ jour, connecte: /^Connexion : (déjà connecté|connecté seul)/m.test(fs.readFileSync(path.join(p, jour, `${id}.txt`), 'utf8')) }));
}

/** @type {Record<string, { cle: string, valeur: any }>} */ const aNoter = {};
/** Appelé par pc/factures.mjs avant Chrome : renvoie les seuls sites permis, chaque recherche écrite dans le journal. */
export function sitesPermis(liste, { argv, log, coffre = () => false, tapee = () => '' }) {
  const mode = modeDuLancement(argv), parFranck = argv.includes('--par-franck'), maintenant = Date.now(), jour = heureParis().jour;
  const inventaire = inventaireRecent(maintenant), fiches = lireJson(FICHES_F), etat = lireJson(ETAT_F), permis = [];
  for (const s of liste) {
    if (mode === 'apprendre' && s.documents && s.paiement && s.profil) continue; // aucune page à chercher : jamais ouvert
    const { source, remarque, ...utile } = s;
    const empreinte = crypto.createHash('sha256').update(JSON.stringify([utile, !!coffre(s.id), ...[tapee(s.id)].filter(Boolean)], (_, v) => (v instanceof RegExp ? v.source : v))).digest('hex').slice(0, 16);
    const r = decider(s, { mode, jour, maintenant, parFranck, inventaire, passages: mode === 'passage' ? passagesDuSite(s.id) : [], etat, fiche: fiches[s.id], empreinte });
    log(`[${s.id}] fouille avant d'ouvrir : ${r.raison} : ${r.ouvrir ? 'site ouvert' : 'SITE PAS OUVERT'}`);
    if (!r.ouvrir) continue;
    permis.push(s);
    if (mode !== 'nomme') aNoter[s.id] = { cle: `${mode}|${s.id}`, valeur: { jour, empreinte, ...(r.manque ? { manque: r.manque } : {}) } };
  }
  return permis;
}
/** Visite réellement tentée : notée après coup seulement (Chrome en panne ou essai du jour déjà pris = rien de noté). */
export function noterVisite(id) { const n = aNoter[id]; if (n) fs.writeFileSync(ETAT_F, JSON.stringify({ ...lireJson(ETAT_F), [n.cle]: n.valeur }, null, 1)); }

/** Pour tout autre script qui ouvre un site : lève une erreur sans fiche de fouille valable. */
export function exigerFouille(id, { fiches = lireJson(FICHES_F), maintenant = Date.now() } = {}) {
  const r = decider({ id, nom: id }, { mode: 'nomme', jour: '', maintenant, inventaire: [], fiche: fiches[id] });
  if (!r.ouvrir) throw new Error(`Site « ${id} » pas ouvert : ${r.raison}`);
}

// --- Fiche de fouille (ligne de commande)
/** Mots de recherche : « a b|c d » → [['a','b'],['c','d']] ; lettres et chiffres seulement. */
export const formulations = (t) => String(t || '').split('|').map((x) => x.replace(/[^\p{L}\p{N}.,+-]+/gu, ' ').trim().split(' ').filter(Boolean)).filter((x) => x.length);
/** Résultat de la recherche → fiche, ou la liste de ce qui manque. */
export function faireFiche({ piece, mots, index, mails, pasLaPiece, inventaire, textes = null }) {
  const manque = [], f = formulations(mots);
  if (String(piece || '').trim().length < 8) manque.push('--piece : dire précisément la pièce cherchée');
  if (new Set(f.map((x) => sa(x.join(' ')))).size < 3) manque.push('--mots : au moins 3 façons différentes de chercher, séparées par |');
  if (String(index || '').trim().length < 4) manque.push('--index : réponse de l’outil Mon QG chercher_document (« rien » si rien)');
  if (!inventaire) manque.push('inventaire des documents illisible ou trop vieux');
  if (textes == null) manque.push('texte des PDF (IndexDocs\\ranger-textes.json) absent ou illisible');
  if (mails == null) manque.push('mails : recherche Outlook impossible, donner --mails="résultat de la recherche dans les mails"');
  if (pasLaPiece !== undefined && String(pasLaPiece).trim().length < 20) manque.push('--pas-la-piece : dire pourquoi, en une phrase');
  if (manque.length) return { manque };
  const trouves = [...new Map(f.flatMap((m) => chercher(m.map((x) => x.replace(/[.+]/g, '\\$&')), inventaire)).filter((c) => !/^\.?(js|mjs|css|html?|ico|svg|json|map|gif|woff2?)$/i.test(c[3])).map((c) => [`${c[1]}/${c[2]}`, c])).keys()];
  const rien = (t) => /^\s*(rien|aucune?( \p{L}+)?|0( \p{L}+)?)\s*\.?\s*$/iu.test(String(t)); // toute autre réponse (« rien en 2025 mais… », dossiers pas lus) = doute = trouvé
  const trouve = trouves.length > 0 || textes > 0 || !rien(index) || !rien(mails);
  return { fiche: { piece: String(piece).trim(), mots, index, mails, textes, documents: trouves.length, exemples: trouves.slice(0, 30), trouve, ...(pasLaPiece ? { pasLaPiece: String(pasLaPiece).trim() } : {}) } };
}
// Lu par cscript (JScript) : PowerShell ne sait pas charger Outlook sur ce PC (vu le 16/12, TYPE_E_CANTLOADLIBRARY). Lecture seule ;
// Outlook ouvert par la recherche seule (aucune fenêtre) est refermé, jamais celui de Franck.
const SCRIPT_MAILS = `var sh = WScript.CreateObject('WScript.Shell'), env = sh.Environment('PROCESS'), filtre = env('QG_FILTRE');
var ol = WScript.CreateObject('Outlook.Application'), seul = ol.Explorers.Count === 0, n = 0, ko = 0, r = [];
function esc(s) { return String(s).replace(/[^ -~]|%/g, function (c) { return '%u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4); }).replace(/[\\r\\n]/g, ' '); }
function j(d) { var x = new Date(d); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
function voir(f) { try { if (f.DefaultItemType === 0) { var it = f.Items.Restrict(filtre); for (var i = 1; i <= it.Count; i++) { var m = it.Item(i); if (m.Class === 43) r.push(j(m.ReceivedTime) + ' ' + m.Subject); } n++; } var s = f.Folders, t = s.Count; for (var k = 1; k <= t; k++) voir(s.Item(k)); } catch (e) { ko++; } }
var racines = ol.GetNamespace('MAPI').Folders; for (var q = 1; q <= racines.Count; q++) voir(racines.Item(q));
WScript.Echo('DOSSIERS ' + n + ' ILLISIBLES ' + ko); for (var y = 0; y < r.length; y++) WScript.Echo(esc(r[y])); try { if (seul && ol.Explorers.Count === 0) ol.Quit(); } catch (e) {}`;
/** Sortie du script → phrase ; null si aucun dossier n'a pu être lu. */
export function mailsLus(sortie) {
  const l = String(sortie).split(/\r?\n/).filter(Boolean), n = /^DOSSIERS (\d+) ILLISIBLES (\d+)$/.exec(l.shift() || '');
  if (!n || !+n[1]) return null;
  const vus = [...new Set(l.map((x) => x.replace(/%u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))))].sort().reverse();
  const trou = +n[2] ? ` (${n[2]} dossier(s) d'Outlook pas lus)` : '';
  return vus.length ? `${vus.length} mail(s)${trou} : ${vus.slice(0, 15).join(' ; ')}` : `rien${trou}`;
}
/** Mails d'Outlook du PC (tous les dossiers) où tous les mots d'une formulation sont dans l'objet ou le texte ; null = impossible. */
function chercherMails(f) {
  if (process.platform !== 'win32') return null;
  const un = (m) => `("urn:schemas:httpmail:subject" ci_phrasematch '${m}' OR "urn:schemas:httpmail:textdescription" ci_phrasematch '${m}')`;
  const filtre = `@SQL=${f.map((x) => `(${x.map(un).join(' AND ')})`).join(' OR ')}`;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fouille-')), js = path.join(d, 'mails.js');
  try {
    fs.writeFileSync(js, SCRIPT_MAILS);
    return mailsLus(execFileSync('cscript.exe', ['//nologo', '//E:jscript', js], { env: { ...process.env, QG_FILTRE: filtre }, timeout: 9 * 60000, maxBuffer: 8e6, windowsHide: true }).toString('latin1'));
  } catch (e) { console.log(`Outlook : ${String(e.stderr || e.message).split('\n')[0]}`); return null; } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opt = (k) => { const x = process.argv.find((y) => y.startsWith(`--${k}=`)); return x === undefined ? undefined : x.slice(k.length + 3); };
  const site = opt('site') || '', f = formulations(opt('mots'));
  if (!/^[a-z0-9]+$/.test(site)) { console.log('Usage : node pc/fouille.mjs --site=<id> --piece="…" --mots="a b|c d|e f" --index="réponse de chercher_document" [--mails="…"] [--pas-la-piece="…"]'); process.exit(1); }
  const cache = lireJson(path.join(INDEX, 'ranger-textes.json')), l = Object.values(cache).map(sa);
  const textes = !l.length ? null : l.filter((t) => f.some((m) => m.every((x) => t.includes(sa(x))))).length;
  const r = faireFiche({ piece: opt('piece'), mots: opt('mots'), index: opt('index'), mails: opt('mails') ?? (f.length ? chercherMails(f) : null), pasLaPiece: opt('pas-la-piece'), inventaire: inventaireRecent(), textes });
  if (r.manque) { console.log(`Fouille incomplète, site pas ouvert :\n- ${r.manque.join('\n- ')}`); process.exit(1); }
  const p = passagesDuSite(site), quand = new Date().toISOString();
  fs.writeFileSync(FICHES_F, JSON.stringify({ ...lireJson(FICHES_F), [site]: { ...r.fiche, quand } }, null, 1));
  const ligne = `[${site}] FOUILLE « ${r.fiche.piece} » : ${r.fiche.documents} document(s), ${textes} PDF par leur texte, index : ${r.fiche.index}, mails : ${String(r.fiche.mails).slice(0, 60)}, ${p.length} relevé(s) du site${r.fiche.pasLaPiece ? ` ; pas la bonne pièce : ${r.fiche.pasLaPiece}` : ''} → ${ficheValide({ ...r.fiche, quand }, Date.now()) ? 'ouverture permise 24 h' : 'TROUVÉ : lire ces documents, site pas ouvert'}`;
  fs.appendFileSync(path.join(INDEX, 'factures-journal.txt'), `${quand.slice(0, 16).replace('T', ' ')} ${ligne}\n`);
  console.log(`${ligne}\n${r.fiche.exemples.join('\n')}\nRelevés déjà faits : ${p.map((x) => `${x.jour}${x.connecte ? ' (connecté)' : ''}`).join(', ') || 'aucun'}\nMails : ${r.fiche.mails}`);
}
