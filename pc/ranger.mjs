// Robot de rangement du PC (26/11/2026, demande de Franck : « ne plus jamais oublier un document déjà en ma possession »).
// Lit chaque PDF des dossiers « sources » (Téléchargements, Bureau, pièces jointes reçues, archives, zips compris),
// reconnaît le document d'après son CONTENU (n° de compte, nom de la société, période), puis le COPIE au bon endroit
// sous le nom de la règle de Franck « AAAA-MM - Type - Entité ». Ne déplace et ne supprime jamais rien.
// 06/12 (COL19) : une règle qui donne « type » (et « emetteur », « entite ») nomme ses NOUVELLES copies par le nom unique
// « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité » (api/_nom_range.js) ; les autres gardent leur gabarit « nom ».
// Le dossier d'arrivée unique (config/commun.json › dossierArrivee, téléchargements faits à la main) est toujours lu.
// Règles et sources : OneDrive « 00 - Claude/Ranger/regles.json » (hors GitHub : contient des n° de compte).
// Journal : « 00 - Claude/Ranger/journal.json » (un fichier n'est traité qu'une fois) ; rapport : « Rapport - AAAA-MM-JJ.csv ».
// Usage : node pc/ranger.mjs            (essai à blanc : affiche ce qu'il ferait)
//         node pc/ranger.mjs --go       (copie pour de vrai)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { rangementBanque, memeTexte, copiesAussi, texteBrouille, releveDejaLa } from './ranger-banques.mjs'; // D209, D281
import { operationsARanger } from './titres-cragr.mjs'; // D282
import { nomRange, lireNomRange } from '../api/_nom_range.js'; // 06/12 (COL19) : nom unique, lu aussi par lireNom

const GO = process.argv.includes('--go');
// --seul=id : essai d'UNE règle (même coupée), pour la vérifier avant de la remettre en marche
const SEUL = (process.argv.find((a) => a.startsWith('--seul=')) || '').slice(7) || null;
const ONEDRIVE = process.env.ONEDRIVE_ALTEDIS || path.join(os.homedir(), 'Onedrive_FC', 'OneDrive - ALTEDIS');
const DOSSIER = path.join(ONEDRIVE, '00 - Claude', 'Ranger');
const REGLES_F = path.join(DOSSIER, 'regles.json');
// sansAcc est utilisé plus bas par bienDe/regleDe (déclaré ici pour être prêt dès l'import)
export const REGLES = fs.existsSync(REGLES_F) ? JSON.parse(fs.readFileSync(REGLES_F, 'utf8')) : { sources: [], ignorer: [], regles: [] };
// 06/12 (COL19) : dossier d'arrivée unique, écrit une seule fois (config/commun.json), ajouté aux sources s'il n'y est pas
export const ARRIVEE = (() => { try { return JSON.parse(fs.readFileSync(new URL('../config/commun.json', import.meta.url), 'utf8')).dossierArrivee || null; } catch { return null; } })();
// D196 (15/12) : les factures prises sur les sites par le robot du PC (pc/factures.mjs) arrivent dans ce dossier ;
// il n'était dans aucune source : rien de ce que le robot prenait seul n'était rangé
export const FACTURES_SITES = path.join(os.homedir(), 'IndexDocs', 'Factures sites');
export function sourcesDuRobot(regles = REGLES, arrivee = ARRIVEE, autres = []) {
  const pareil = (x) => path.resolve(x).normalize('NFC').toLowerCase(); // OneDrive et Windows : accents (NFC/NFD) et casse indifférents
  const s = [];
  const a = arrivee ? path.join(ONEDRIVE, ...arrivee.split('/')) : null;
  for (const x of [...(regles.sources || []).map(remplace), ...(a ? [a] : []), ...autres]) if (!s.some((y) => pareil(y) === pareil(x))) s.push(x);
  return s;
}
const JOURNAL_F = path.join(DOSSIER, 'journal.json');
const journal = fs.existsSync(JOURNAL_F) ? JSON.parse(fs.readFileSync(JOURNAL_F, 'utf8')) : {};
const PDFTOTEXT = REGLES.pdftotext || path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Git', 'ucrt64', 'bin', 'pdftotext.exe');
let TMP = null;

const p2 = (n) => String(n).padStart(2, '0');
const sansAcc = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
const hash = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const remplace = (s) => s.replace(/^~/, os.homedir()).replace('{ONEDRIVE}', ONEDRIVE);

// Texte des 2 premières pages, gardé en cache sur le PC (par contenu) pour que les passages suivants soient rapides
const CACHE_F = path.join(os.homedir(), 'IndexDocs', 'ranger-textes.json');
let cache = null;
export function texteDe(f, h) {
  // un scan déjà passé à l'OCR sans résultat n'est pas relu à chaque passage (repère « h:ocr », 90 s de gagnées par scan)
  if (h) { if (!cache) { try { cache = JSON.parse(fs.readFileSync(CACHE_F, 'utf8')); } catch { cache = {}; } } if (cache[h] !== undefined && ((cache[h].replace(/\s/g, '').length >= 50 && !texteBrouille(cache[h])) || cache[h + ':ocr'])) return cache[h]; }
  let t = '';
  try { t = execFileSync(PDFTOTEXT, ['-l', '2', '-enc', 'UTF-8', f, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }); } catch { t = ''; }
  // scan sans texte : OCR intégré à Windows (pc/ocr.ps1, gratuit, local)
  if (t.replace(/\s/g, '').length < 50 || texteBrouille(t)) { // D281 : ou texte brouillé
    t = ocr(f) || t; if (h) cache[h + ':ocr'] = 1; }
  if (h) cache[h] = t.slice(0, 4000);
  return t;
}
const OCR_PS1 = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'ocr.ps1');
export function ocr(f) {
  if (process.platform !== 'win32') return '';
  try { return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', decodeURIComponent(OCR_PS1), f, '2'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 }); } catch { return ''; }
}
const garderCache = () => { if (cache) { fs.mkdirSync(path.dirname(CACHE_F), { recursive: true }); fs.writeFileSync(CACHE_F, JSON.stringify(cache)); } };

// Date du document : d'abord le texte (période « du … au … », « nouveau solde au … »), puis le nom du fichier
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
export function dateDe(texte, nom) {
  const t = sansAcc(texte).replace(/\s+/g, ' ');
  const d = (j, m, a) => ({ an: +a, mois: +m, jour: +j });
  let m;
  if ((m = /\bdu \d{1,2}[./-]\d{2}[./-]20\d\d au (\d{1,2})[./-](\d{2})[./-](20\d\d)/i.exec(t))) return d(m[1], m[2], m[3]);
  if ((m = /\d{2}\.\d{2}\.20\d\d jusqu.au (\d{2})\.(\d{2})\.(20\d\d)/i.exec(t))) return d(m[1], m[2], m[3]); // N26
  if ((m = /p.riode du \d{2}\/\d{2}\/20\d\d au (\d{2})\/(\d{2})\/(20\d\d)/i.exec(t))) return d(m[1], m[2], m[3]);
  if ((m = /nouveau solde (?:crediteur|debiteur)? ?au (\d{2})[./](\d{2})[./](20\d\d)/i.exec(t))) return d(m[1], m[2], m[3]);
  if ((m = /date d.arrete ?: ?(\d{1,2}) (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) (20\d\d)/i.exec(t))) return d(m[1], MOIS.indexOf(m[2].toLowerCase()) + 1, m[3]); // relevés CA
  const n = sansAcc(nom);
  if ((m = /du (\d{2})[ -](\d{2})[ -](20\d\d)/.exec(n))) return d(m[1], m[2], m[3]);
  if ((m = /[_ ](20\d\d)(\d{2})(\d{2})(?:\D|$)/.exec(n))) return d(m[3], m[2], m[1]);
  if ((m = /du (\d{1,2}) (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) (20\d\d)/i.exec(n))) return d(m[1], MOIS.indexOf(m[2].toLowerCase()) + 1, m[3]);
  if ((m = /^(20\d\d)-(\d{2})(?:-(\d{2}))?/.exec(n))) return d(m[3] || 1, m[2], m[1]);
  return null;
}

// 26/11 : une règle fournisseur peut dire OÙ lire la date (« date » : motifs à groupes nommés j, m ou mois, a).
// Dans ce cas, rien d'autre n'est essayé (ni la date de réception, ni la période de consommation) :
// pas de date lue = « sans date », le document n'est pas rangé. (Erreur du 26/11 : 37 copies mal datées.)
export function dateRegle(regle, texte) {
  const t = sansAcc(texte).replace(/\s+/g, ' ');
  for (const motif of regle.date || []) {
    const m = new RegExp(motif, 'i').exec(t);
    if (!m || !m.groups || !m.groups.a) continue;
    let a = +m.groups.a; if (a < 100) a += 2000;
    const mois = m.groups.m ? +m.groups.m : m.groups.mois ? MOIS.indexOf(m.groups.mois.toLowerCase().replace(/^fevr?$/, 'fevrier')) + 1 : 1;
    if (mois < 1 || mois > 12) continue;
    // groupe « n » (n° de facture) : deux factures du même jour ne s'écrasent pas ({N} dans le nom)
    // 07/12 (COL19) : jour non lu = « sansJour » : le nom unique s'arrête alors au mois (« AAAA-MM »), jamais un « 01 » inventé
    return { an: a, mois, jour: m.groups.j ? +m.groups.j : 1, ...(m.groups.j ? {} : { sansJour: true }), ...(m.groups.n ? { n: m.groups.n.toUpperCase() } : {}) };
  }
  return null;
}

export function regleDe(texte, seul) {
  const t = sansAcc(texte).replace(/\s+/g, ' ');
  return REGLES.regles.find((r) => (seul ? r.id === seul : r.actif !== false) && r.si.every((x) => new RegExp(x, 'i').test(t)) && !(r.sauf || []).some((x) => new RegExp(x, 'i').test(t)));
}

// Bien d'après l'adresse lue dans le document (Saint-Maurice en dernier : c'est aussi l'adresse postale de Franck).
// « apres » : ne chercher l'adresse que juste après ce mot (ex. « lieu de consommation »), pas dans l'adresse d'envoi.
// « liste » : adresses propres à la règle (ex. commune d'imposition de la taxe foncière), à la place des adresses communes.
export function bienDe(texte, apres, liste) {
  let t = sansAcc(texte).replace(/\s+/g, ' ');
  if (apres) { const m = new RegExp(apres, 'i').exec(t); if (!m) return null; t = t.slice(m.index, m.index + 160); }
  const a = (liste || REGLES.adresses || []).find((x) => new RegExp(x.motif, 'i').test(t));
  return a ? a.bien : null;
}

// Deux formes de règle acceptées dans regles.json (OneDrive, jamais modifié par le code) — passage au nom unique (07/12, COL19) :
//   ancienne : { "id": "poulet-havre", "si": [...], "date": [...], "dossier": "…/{AAAA}", "nom": "{AAAA}-{MM} - Poulet - Relevé de gérance - Le Havre" }
//   nouvelle : la même règle où « nom » est remplacé par « emetteur » (facultatif), « type » et « entite » (facultative : sinon le bien
//     lu), plus « montant » (motifs à groupe m, facultatif) : { …, "emetteur": "Poulet", "type": "Relevé de gérance", "entite": "Le Havre",
//     "montant": ["total : (?<m>[\d ]+,\d\d)"] } → « 2025-07-31 - Poulet - Relevé de gérance - 1 234,56 EUR - Le Havre.pdf ».
//   Pour passer une règle : écrire « type » (et « emetteur », « entite ») à côté de « nom », la vérifier avec --seul=id (essai à blanc),
//   puis retirer « nom ». Une règle qui a les deux suit « type ». Les copies déjà faites ne sont jamais renommées (journal + empreinte :
//   un document déjà rangé sous l'ancien nom n'est pas recopié). Une règle sans « type » ni « nom » n'est jamais appliquée (« règle sans nom »).
export const formeRegle = (regle) => (regle && typeof regle.type === 'string' && regle.type.trim() ? 'type' : regle && typeof regle.nom === 'string' && regle.nom.trim() ? 'nom' : null);
export function cible(regle, date, bien = '', centimes = null) {
  const v = { '{AAAA}': String(date.an), '{AA}': String(date.an).slice(2), '{MM}': p2(date.mois), '{JJ}': p2(date.jour), '{BIEN}': bien, '{N}': date.n || '' };
  const rempl = (s) => Object.entries(v).reduce((a, [k, x]) => a.split(k).join(x), s);
  // 06/12 (COL19) : règle au nom unique (« type ») ; entité = celle de la règle, sinon le bien lu ; jour non lu : nom au mois
  const jour = date.sansJour ? { an: date.an, mois: date.mois } : date;
  const nom = formeRegle(regle) === 'type' ? nomRange({ date: jour, emetteur: regle.emetteur ? rempl(regle.emetteur) : '', type: rempl(regle.type), centimes, entite: regle.entite ? rempl(regle.entite) : bien }) : rempl(regle.nom);
  return { dossier: path.join(ONEDRIVE, rempl(regle.dossier)), nom: nom + '.pdf' };
}
// 06/12 (COL19) : montant lu là où la règle le dit (« montant » : motifs à groupe nommé m, ex. « total ttc : (?<m>[\d ]+,\d\d) ») ; sinon null
export function montantRegle(regle, texte) {
  const t = sansAcc(texte).replace(/\s+/g, ' ');
  for (const motif of regle.montant || []) {
    const m = new RegExp(motif, 'i').exec(t);
    const x = m && m.groups && m.groups.m ? Number(m.groups.m.replace(/[\s.]/g, '').replace(',', '.')) : NaN;
    if (isFinite(x)) return Math.round(x * 100);
  }
  return null;
}

// 07/12 (COL19) : place libre pour une copie : le nom voulu, sinon « nom (2).pdf », « nom (3).pdf »… ; un nom déjà pris par un
// fichier de même taille = le même document (→ { deja }). tailleDe(chemin) : taille, ou null si rien à ce nom.
const tailleDe = (p) => { try { return fs.statSync(p).size; } catch { return null; } };
export function placeLibre(dossier, nom, taille, tailleA = tailleDe) {
  const ext = path.extname(nom), base = ext ? nom.slice(0, -ext.length) : nom;
  for (let i = 1; i <= 50; i++) {
    const n = i === 1 ? nom : `${base} (${i})${ext}`, t = tailleA(path.join(dossier, n));
    if (t == null) return { nom: n };
    if (taille != null && t === taille) return { deja: path.join(dossier, n) };
  }
  return { erreur: 'plus de 50 documents sous ce nom' };
}

// Tous les PDF d'une source (zips ouverts dans un dossier temporaire)
function lister(dir, profondeur = 0, out = []) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { if (profondeur < 8 && !REGLES.ignorer.some((x) => f.includes(x))) lister(f, profondeur + 1, out); }
    else if (/\.pdf$/i.test(e.name)) out.push({ f, source: f });
    else if (/\.zip$/i.test(e.name)) {
      const z = path.join(TMP, crypto.createHash('md5').update(f).digest('hex').slice(0, 10));
      try { fs.mkdirSync(z, { recursive: true }); execFileSync('tar', ['-xf', f, '-C', z], { stdio: 'ignore', timeout: 60000 }); for (const x of lister(z, 99, [])) out.push({ f: x.f, source: f + ' ! ' + path.relative(z, x.f) }); } catch { /* zip illisible */ }
    }
  }
  return out;
}

const hashesDossier = new Map(); // dossier cible → hashes déjà présents (doublon = même contenu)
function dejaDans(dossier, h) {
  if (!hashesDossier.has(dossier)) {
    const s = new Set();
    try { for (const n of fs.readdirSync(dossier)) { const f = path.join(dossier, n); if (fs.statSync(f).isFile() && /\.pdf$/i.test(n)) s.add(hash(f)); } } catch { /* dossier absent */ }
    hashesDossier.set(dossier, s);
  }
  return hashesDossier.get(dossier).has(h);
}

// ---------- Inventaire : TOUS les fichiers (tous formats), PC + OneDrive, sans les ouvrir (pas de téléchargement) ----------
// Une ligne par fichier : où il est, date, type et entité lus dans le nom (règle « AAAA-MM - Type - Entité »), rangé ou non.
const ENTITES = ['Le Havre', 'Montévrain', 'Saint-Maurice', 'Arles', 'Courbevoie', 'FCI', 'Chelsy Invest', 'Perso', 'Compta LMNP', 'Othenys', 'Les 3 M', 'Freeriders', 'Trident', 'Boost Invest', 'LMNP', 'Impôts perso', 'SleepingParis', 'Les3M'];
// 06/12 (COL19) : lit aussi le nom unique « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité » (lecteur commun, api/_nom_range.js) :
// jour, émetteur et montant en plus quand le nom les porte ; le type ne contient jamais le montant.
export function lireNom(nom) {
  const r = lireNomRange(nom, ENTITES);
  if (!r) return { range: false };
  return { range: true, periode: r.date.slice(0, 7), type: r.type, entite: r.entite, ...(r.jour ? { jour: r.jour } : {}), ...(r.emetteur ? { emetteur: r.emetteur } : {}), ...(r.centimes != null ? { centimes: r.centimes } : {}) };
}
function inventaire(extra) {
  const lignes = [['zone', 'dossier', 'fichier', 'format', 'taille_ko', 'modifie', 'range_selon_la_regle', 'periode', 'type', 'entite', 'reconnu_par_le_robot']];
  const zones = [['OneDrive', ONEDRIVE], ...REGLES.sources.map(remplace).filter((s) => !s.startsWith(ONEDRIVE)).map((s) => ['PC', s])];
  const vus = new Set();
  const marcher = (zone, racine, dir, prof) => {
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) { if (prof < 12 && !REGLES.ignorer.some((x) => f.includes(x.replace(/\\/g, path.sep)))) marcher(zone, racine, f, prof + 1); continue; }
      if (vus.has(f) || /^(desktop\.ini|thumbs\.db|~\$.*)$/i.test(e.name)) continue;
      vus.add(f);
      let st; try { st = fs.statSync(f); } catch { continue; }
      const n = lireNom(e.name);
      lignes.push([zone, path.relative(racine, dir), e.name, path.extname(e.name).slice(1).toLowerCase(), Math.round(st.size / 1024), st.mtime.toISOString().slice(0, 10), n.range ? 'oui' : 'non', n.periode || '', n.type || '', n.entite || '', extra.get(f) || '']);
    }
  };
  for (const [zone, racine] of zones) marcher(zone, racine, racine, 0);
  const csv = '﻿' + lignes.map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n');
  fs.writeFileSync(path.join(DOSSIER, 'Inventaire des documents.csv'), csv);
  const nonRanges = lignes.slice(1).filter((l) => l[6] === 'non' && l[0] === 'PC').length;
  return { fichiers: lignes.length - 1, pcNonRanges: nonRanges };
}

// D209 : copie d'un PDF de banque. Déjà là = mêmes octets, même texte, ou (relevé mensuel : la banque y écrit la date du jour) même nom.
const BANQUES = JSON.parse(fs.readFileSync(new URL('./sites-factures.json', import.meta.url), 'utf8')).sites.filter((s) => s.rangement);
const textesDossier = new Map();
function dejaParTexte(dossier, texte) {
  if (!textesDossier.has(dossier)) textesDossier.set(dossier, (fs.existsSync(dossier) ? fs.readdirSync(dossier) : []).filter((n) => /\.pdf$/i.test(n)).map((n) => { const p = path.join(dossier, n); return { n, t: texteDe(p, hash(p)) }; }));
  return textesDossier.get(dossier).find((x) => memeTexte(x.t, texte)) || null;
}
function rangerBanque(b, { f, h, source, texte, lignes, stats, prevus }) {
  for (const c of copiesAussi(REGLES.aussi, b.site, texte)) {
    const d = path.join(ONEDRIVE, c.dossier); if (dejaDans(d, h) || dejaParTexte(d, texte)) { lignes.push(['deja range', 'aussi', source, d]); continue; }
    const p = placeLibre(d, c.nom, tailleDe(f), (x) => (prevus.has(x) ? prevus.get(x) : tailleDe(x))); if (!p.nom) continue;
    const vers = path.join(d, p.nom); prevus.set(vers, tailleDe(f)); lignes.push(['copie', 'aussi', source, vers]); stats.copies++;
    if (GO) { fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(f, vers); hashesDossier.get(d)?.add(h); }
  }
  const dossier = path.join(ONEDRIVE, b.dossier), id = `banque-${b.site}`, le = new Date().toISOString().slice(0, 10), voulu = path.join(dossier, b.nom);
  const voisins = [dossier, ...(b.dossier.endsWith(String(b.an)) ? [path.join(path.dirname(dossier), String(b.an + 1))] : [])]; // l'IFU de l'année est parfois rangé dans l'année suivante
  const meme = voisins.some((d) => dejaDans(d, h) || dejaParTexte(d, texte)) || (b.mensuel && fs.existsSync(voulu));
  const place = meme ? null : placeLibre(dossier, b.nom, tailleDe(f), (p) => (prevus.has(p) ? prevus.get(p) : tailleDe(p)));
  if (meme || !place.nom) { stats.deja++; lignes.push([meme || place.deja ? 'deja range' : 'nom pris', id, source, dossier]); if (GO && (meme || place.deja)) journal[h] = { source, deja: dossier, le }; return; }
  const but = path.join(dossier, place.nom); prevus.set(but, tailleDe(f)); lignes.push(['copie', id, source, but]); stats.copies++;
  if (GO) { fs.mkdirSync(dossier, { recursive: true }); fs.copyFileSync(f, but); hashesDossier.get(dossier).add(h); journal[h] = { source, cible: but, le }; }
}

function main() {
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ranger-'));
  const lignes = [['action', 'regle', 'source', 'cible']];
  const stats = { copies: 0, deja: 0, inconnus: 0, sansDate: 0 };
  const reconnus = new Map(); // fichier source → règle (pour l'inventaire)
  const prevus = new Map(); // copies prévues dans ce passage : chemin → taille
  for (const src of sourcesDuRobot(REGLES, ARRIVEE, [FACTURES_SITES])) {
    for (const { f, source } of lister(src)) {
      let h; try { h = hash(f); } catch { continue; }
      if (journal[h] && !journal[h].inconnu) continue; // déjà rangé une autre nuit (les inconnus sont relus : une nouvelle règle peut les reconnaître)
      const texte = texteDe(f, h);
      // D209 : PDF de banque pris par le robot : le site décide ; règle de texte seulement si elle est de la même entité (FCI, Chelsy)
      const b = src === FACTURES_SITES ? rangementBanque(path.basename(f), BANQUES) : null, pref = b && BANQUES.find((s) => s.id === b.site).rangement.regles;
      const lue = regleDe(texte, SEUL), r = !b || (lue && pref && lue.id.startsWith(pref)) ? lue : null;
      if (b && !r) { if (!SEUL) rangerBanque(b, { f, h, source, texte, lignes, stats, prevus }); continue; }
      if (!r) { if (SEUL) continue; stats.inconnus++; lignes.push(['inconnu', '', source, '']); if (GO) journal[h] = { source, inconnu: true, le: new Date().toISOString().slice(0, 10) }; continue; }
      if (source === f) reconnus.set(f, r.id);
      const date = r.date ? dateRegle(r, texte) : dateDe(texte, path.basename(f));
      if (!date) { stats.sansDate++; lignes.push(['sans date', r.id, source, '']); continue; }
      if (r.depuis && date.an < r.depuis) { lignes.push(['trop ancien', r.id, source, '']); continue; } // pas de dossiers créés pour les vieilles années
      const bien = r.bien ? (typeof r.bien === 'string' ? r.bien : bienDe(texte, r.bienApres, r.adresses)) : '';
      if (r.bien && !bien) { stats.inconnus++; lignes.push(['bien inconnu', r.id, source, '']); continue; }
      if (!formeRegle(r)) { lignes.push(['regle sans nom', r.id, source, '']); continue; } // ni « type » ni « nom » : rien n'est copié
      const c = cible(r, date, bien, formeRegle(r) === 'type' ? montantRegle(r, texte) : null);
      if (dejaDans(c.dossier, h)) { stats.deja++; lignes.push(['deja range', r.id, source, c.dossier]); if (GO) journal[h] = { source, deja: c.dossier, le: new Date().toISOString().slice(0, 10) }; continue; }
      if (releveDejaLa(r, b, fs.existsSync(path.join(c.dossier, c.nom)))) { stats.deja++; lignes.push(['deja range (meme releve)', r.id, source, c.dossier]); if (GO) journal[h] = { source, deja: c.dossier, le: new Date().toISOString().slice(0, 10) }; continue; }
      // 07/12 (COL19) : même nom et même taille = même document, déjà là ; même nom, autre document (même mois sans jour) :
      // suffixe « (2) », « (3) »… jamais rien d'écrasé
      const place = placeLibre(c.dossier, c.nom, tailleDe(f), (p) => (prevus.has(p) ? prevus.get(p) : tailleDe(p)));
      if (place.deja || place.erreur) {
        stats.deja++; lignes.push([place.deja ? 'deja range (meme nom)' : 'nom pris', r.id, source, place.deja || c.dossier]);
        if (GO && place.deja) journal[h] = { source, deja: place.deja, le: new Date().toISOString().slice(0, 10) };
        continue;
      }
      const nom = place.nom; prevus.set(path.join(c.dossier, nom), tailleDe(f));
      lignes.push(['copie', r.id, source, path.join(c.dossier, nom)]);
      stats.copies++;
      if (GO) {
        fs.mkdirSync(c.dossier, { recursive: true });
        fs.copyFileSync(f, path.join(c.dossier, nom));
        hashesDossier.get(c.dossier).add(h);
        journal[h] = { source, cible: path.join(c.dossier, nom), le: new Date().toISOString().slice(0, 10) };
      }
    }
  }
  let titres = []; try { titres = operationsARanger(FACTURES_SITES, ONEDRIVE, SEUL ? [] : BANQUES); } catch (e) { lignes.push([`pas lu (${e.code || 'erreur'})`, 'titres', FACTURES_SITES, '']); }
  for (const c of titres) { // D282 : historique des titres, un CSV par année
    try { if (GO) { fs.mkdirSync(path.dirname(c.vers), { recursive: true }); fs.copyFileSync(c.de, c.vers); } lignes.push([c.change ? 'copie (ligne changee par la banque)' : 'copie', 'titres', c.de, c.vers]); stats.copies++; } catch (e) { lignes.push([`pas copie (${e.code || 'erreur'})`, 'titres', c.de, c.vers]); } // ouvert dans Excel : la nuit suivante
  }
  const csv = '﻿' + lignes.map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n');
  const rapport = path.join(DOSSIER, `Rapport${GO ? '' : ' (essai)'} - ${new Date().toISOString().slice(0, 10)}.csv`);
  fs.writeFileSync(rapport, csv);
  if (GO) fs.writeFileSync(JOURNAL_F, JSON.stringify(journal, null, 1));
  fs.rmSync(TMP, { recursive: true, force: true });
  garderCache();
  if (!SEUL) Object.assign(stats, inventaire(reconnus));
  console.log(JSON.stringify(stats), '\nRapport :', rapport);
  for (const l of lignes.filter((x) => x[0] === 'copie' || (SEUL && x[0] !== 'inconnu'))) console.log(l[0].padEnd(12), l[1].padEnd(16), path.basename(l[3] || ''), '  <=', l[2].slice(-90));
}
if (/ranger\.mjs$/.test(process.argv[1] || '')) main();
