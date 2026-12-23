// verifier_compta (23/11) : une question de compta se répond avec les LIGNES du grand livre / FEC / registre, jamais avec un résumé.
// Raté à l'origine : Claude a dit « électricité et frais Booking pas déduits » (Saint-Maurice 2025) d'après un mail,
// alors que le grand livre les montrait bien.
// Les modules qui touchent au réseau sont chargés à l'appel : la logique pure se teste sans eux.
import { lireZip } from './_zip.js';
import { fetchEssais } from './_jsonsur.js';
import { estCopieArchive } from './_archive_nom.js'; // lot 74a-archive : une copie de sécurité n'est jamais un document
import { LMNP, IDS_SOCIETES, PRENOM, PROFIL } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
export const MAX_LIGNES = 150;
const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Mots cherchés : séparés par les espaces, sans accents ni casse ; une ligne doit les contenir TOUS.
export const motsCompta = (mots) => [...new Set(sansAccent(mots).split(/[\s,;]+/).map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')).filter(Boolean))];

const PAGE = /^=== (?:Page|Feuille) (.+?) ===$/;
const TOTAL = /^\s*(sous[- ]?)?(totaux|total)\b/i;
// En-tête de compte : « Compte 622620 HONORAIRES GESTION » ou « 622620 HONORAIRES GESTION » (libellé sans date ni montant)
function enTete(l) {
  // 04/12 (audit) : « 2025 EXERCICE COMPLET » n'est pas un compte (une année n'est pas un numéro de compte)
  const m = l.match(/^\s*compte\s*:?\s*(\d{3,10})\b\s*[-:]?\s*(.*)$/i) || (/^\s*(19|20)\d\d\s/.test(l) ? null : l.match(/^\s*([1-8]\d{2,9})\s+([A-Za-zÀ-ÿ][^\d]*)$/));
  return m ? ('Compte ' + m[1] + (m[2].trim() ? ' ' + m[2].trim() : '')).replace(/\s+/g, ' ') : null;
}

// Pure : lignes d'un texte comptable qui contiennent tous les mots, avec page et compte, plus les lignes de total
// de ces comptes. Un en-tête de compte qui contient tous les mots ramène toutes les lignes du compte.
// Le texte peut contenir des repères « === Page N === » (PDF) ou « === Feuille X === » (tableur) ; un FEC
// (colonnes CompteNum / CompteLib) donne le compte de chaque ligne.
export function lignesCompta(texte, mots, { document = '' } = {}) {
  const ws = Array.isArray(mots) ? mots.map(sansAccent).filter(Boolean) : motsCompta(mots);
  const res = [];
  if (!ws.length) return res;
  const vaut = (l) => { const n = sansAccent(l); return ws.every((w) => n.includes(w)); };
  let page = null, compte = null, compteEntier = false, fec = null;
  const touches = new Set();
  for (const brut of String(texte || '').split(/\r?\n/)) {
    const l = brut.replace(/\s+$/, '');
    if (!l.trim()) continue;
    const p = l.trim().match(PAGE);
    if (p) { page = p[1]; continue; }
    // FEC : ligne d'en-tête des colonnes, puis chaque ligne porte son compte
    if (!fec && /comptenum/i.test(l) && /comptelib/i.test(l)) {
      const sep = l.includes('\t') ? '\t' : l.includes('|') ? '|' : ';';
      const cols = l.split(sep).map((c) => c.trim().toLowerCase());
      fec = { sep, num: cols.indexOf('comptenum'), lib: cols.indexOf('comptelib') };
      continue;
    }
    if (fec) {
      const c = l.split(fec.sep);
      const cpt = c[fec.num] ? ('Compte ' + c[fec.num].trim() + ' ' + (c[fec.lib] || '').trim()).trim() : null;
      if (vaut(l)) res.push({ document, page, compte: cpt, ligne: l.trim() });
      continue;
    }
    const h = enTete(l);
    if (h) { compte = h; compteEntier = vaut(l); if (compteEntier) touches.add(compte); continue; }
    if (TOTAL.test(l)) {
      if (compte && touches.has(compte)) res.push({ document, page, compte, ligne: l.trim(), total: true });
      continue;
    }
    if (compteEntier || vaut(l)) { res.push({ document, page, compte, ligne: l.trim() }); if (compte) touches.add(compte); }
  }
  return res;
}

// Pure : texte d'un classeur xlsx (Buffer) → « === Feuille N === » puis une ligne par rangée, cellules séparées par des espaces.
// 07/12 (COL12, 5e relecture) : colonnes = true : cellules à leur colonne (référence « B2 »), séparées par « ; » (vides gardées,
// guillemets si besoin), cellule numérique notée « nombre:450.5 » (date Excel = numéro de série) : l'historique des versements
// d'un classeur se lit alors comme un CSV, sans texte collé.
/** @param {Buffer} buf @param {{ colonnes?: boolean }} [o] */
export function texteXlsx(buf, { colonnes = false } = {}) {
  const fichiers = lireZip(buf);
  const xml = (n) => { const f = fichiers.find((x) => x.nom === n); return f ? f.donnees.toString('utf8') : ''; };
  const ent = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const partages = [...xml('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => ent([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const noms = [...xml('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]*)"/g)].map((m) => ent(m[1]));
  const feuilles = fichiers.filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f.nom)).sort((a, b) => parseInt(/** @type {RegExpMatchArray} */ (a.nom.match(/\d+/))[0]) - parseInt(/** @type {RegExpMatchArray} */ (b.nom.match(/\d+/))[0]));
  const col = (ref) => { let n = 0; for (const ch of String(ref || '').replace(/\d+$/, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const cel = (x) => (/[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
  if (colonnes) return feuilles.map((f, i) => {
    const rangees = [...f.donnees.toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
      const ligne = [];
      for (const c of r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1] || '', corps = c[2] || '', ref = /\br="([A-Z]+\d+)"/.exec(attrs), j = ref ? col(ref[1]) : ligne.length;
        const v = corps.match(/<v>([^<]*)<\/v>/);
        let x = '';
        if (/t="s"/.test(attrs)) x = v ? partages[+v[1]] || '' : '';
        else if (/t="inlineStr"/.test(attrs)) x = ent([...corps.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''));
        else if (v) x = /t="(str|e|b)"/.test(attrs) ? ent(v[1]) : `nombre:${v[1]}`;
        if (j >= 0 && j < 200) { while (ligne.length < j) ligne.push(''); ligne[j] = cel(x); }
      }
      return ligne;
    }).filter((l) => l.some((x) => x));
    const large = Math.max(0, ...rangees.map((l) => l.length)); // même nombre de cellules partout (le lecteur refuse sinon)
    return `=== Feuille ${noms[i] || i + 1} ===\n` + rangees.map((l) => [...l, ...Array(large - l.length).fill('')].join(';')).join('\n');
  }).join('\n');
  return feuilles.map((f, i) => {
    const rangees = [...f.donnees.toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) =>
      [...r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((c) => {
        const attrs = c[1] || '', corps = c[2] || '';
        if (/t="s"/.test(attrs)) { const v = corps.match(/<v>([^<]*)<\/v>/); return v ? partages[+v[1]] || '' : ''; }
        if (/t="inlineStr"/.test(attrs)) return ent([...corps.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''));
        const v = corps.match(/<v>([^<]*)<\/v>/); return v ? ent(v[1]) : '';
      }).filter((x) => x !== '').join(' ')).filter(Boolean);
    return `=== Feuille ${noms[i] || i + 1} ===\n` + rangees.join('\n');
  }).join('\n');
}

// 04/12 (audit) : « immobili » ramassait aussi « 01 - Immobilier/13.SCI & SAS » (compta d'une SCI prise pour celle du LMNP)
const ENTITES = { lmnp: LMNP.motsCompta || /lmnp|meubl/, // 07/12 (T13) : config/lmnp.json
   ...Object.fromEntries(IDS_SOCIETES.map((id) => [id, new RegExp(`\\b${id}\\b`)])), perso: /perso/, sci: /\bsci\b/ }; // 07/12 (T13) : sociétés de config/gestion.json
const EXCLURE = { lmnp: /\bsci\b|\bsas\b/ };
// 04/12 (audit) : nom officiel du FEC « SIRENFECAAAAMMJJ » (812345678FEC20251231.txt) reconnu
export const FEC_NOM = /\bfec\b|\d{9}fec\d{8}/;
const FEC_TEXTE = /\.(txt|csv)$/i;
// 05/12 (audit 11, M3) : FEC rangé dans un format que Mon QG ne lit pas (archive, XML, tableur) : « trouvé, format non lu », jamais « absent ».
// Seulement un fichier qui EST un FEC (nom officiel SIRENFECAAAAMMJJ ou nom qui commence par « FEC ») : « Envoi du FEC 2025.xlsx »
// (courrier) n'en est pas un ; un PDF non plus (scan, audit 10 m2).
const FEC_AUTRE_FORMAT = /\.(zip|7z|rar|xml|xlsx?|ods)$/i;
const FEC_LUI_MEME = /^(\d{4}-\d{2}(-\d{2})?\s*-\s*)?(fec\b|\d{9}fec\d{8})/;
const GENRE = /gr(an)?d?s?[ ._-]*livres?|\bgd[ ._-]*livre|\bfec\b|\d{9}fec\d{8}|registre|plaquette|comptes annuels|bilan/;
const LISIBLE = /\.(pdf|txt|csv|xlsx)$/i;

// D142 (14/12, point 23, S1) : le dossier de travail de l'appli (config/profil.json › dossiers.appli) n'est jamais une source comptable.
// Cause lue en production le 14/12 : le FEC 2026 de FCI produit par Mon QG et copié le 08/12 dans « …/code/test-compta-demat » pour
// Test Compta Demat était repris comme « FEC du cabinet » (même nom officiel SIRENFECAAAAMMJJ) : chiffres 2026 figés au 08/12 et
// contrôle de conformité sauté. Le chemin est lu dans le dossier, sinon dans le lien OneDrive (fichiers venus de l'index mémoire).
const dossierAppli = () => sansAccent(String((PROFIL && PROFIL.dossiers && PROFIL.dossiers.appli) || '').trim());
/** @param {any} x @param {string} appli */
const dansAppli = (x, appli) => {
  if (!appli) return false;
  const dec = (/** @type {any} */ c) => { const t = String(c || ''); try { return decodeURIComponent(t); } catch { return t; } }; // mal formé : pris tel quel
  const net = (/** @type {string} */ c) => sansAccent(c).replace(/\\/g, '/').replace(/^\/?drives?\/(?:[^/]*\/)?root:\/?/, '');
  const dossier = '/' + net(dec(x.dossier)).replace(/^\/+|\/+$/g, '') + '/';
  return dossier.includes('/' + appli + '/') || net(dec(x.lien)).includes('/' + appli + '/');
};
// Pure : parmi des fichiers { nom, dossier, lien, modifie }, ceux qui sont des documents comptables de l'année et de l'entité
// 06/12 (S3) : siren donné : un FEC au nom officiel de la société (SIRENFEC…) est à elle même si son chemin ne la nomme pas.
/** @param {any[]} liste @param {{ annee?: any, entite?: string, lisible?: RegExp, siren?: string, appli?: string }} [opts] */
export function documentsCompta(liste, { annee, entite, lisible = LISIBLE, siren, appli = dossierAppli() } = {}) {
  const ent = entite ? ENTITES[sansAccent(entite)] : null;
  const vus = new Set();
  const ordre = (n) => (/livre/.test(n) ? 0 : FEC_NOM.test(n) ? 1 : /registre/.test(n) ? 2 : 3);
  return liste.filter((x) => {
    const n = sansAccent(x.nom), tout = sansAccent((x.dossier || '') + '/' + x.nom);
    if (dansAppli(x, appli)) return false; // D142 (point 23, S1) : copie de travail de l'appli (ex. code/test-compta-demat), jamais une pièce du cabinet
    // 04/12 : la date de rangement en tête du nom (« 2026-11-18 - … grand livre 2025 ») ne dit pas l'exercice
    const sansDate = sansAccent(x.nom).replace(/^\d{4}-\d{2}(-\d{2})?\s*-\s*/, '');
    const off = /\d{9}fec(20\d\d)\d{4}/.exec(sansDate); // nom officiel : l'exercice est la date de clôture
    const ans = /** @type {string[]} */ (off ? [off[1]] : sansDate.match(/20\d\d/g) || []);
    if (annee && ans.length && !ans.includes(String(annee))) return false;
    const k = tout;
    if (vus.has(k) || !lisible.test(x.nom) || !GENRE.test(n) || !tout.includes(String(annee))) return false;
    const aSonSiren = !!siren && n.includes(String(siren) + 'fec');
    if (ent && !aSonSiren && (!ent.test(tout) || (EXCLURE[sansAccent(entite)] && EXCLURE[sansAccent(entite)].test(tout)))) return false;
    vus.add(k); return true;
  }).sort((a, b) => ordre(sansAccent(a.nom)) - ordre(sansAccent(b.nom)) || dateNom(b.nom).localeCompare(dateNom(a.nom)));
}
// 07/12 : deux versions d'une même pièce (grand livre du 18/11 puis « après modifs » du 25/11) : la plus récente d'abord, d'après la
// date de rangement en tête du nom (règle de nommage AAAA-MM-JJ) ; sans date = après les datées.
const dateNom = (/** @type {string} */ n) => (/^(\d{4}-\d{2}(?:-\d{2})?)\s*-/.exec(String(n || '')) || ['', ''])[1];

async function graphJson(at, url) {
  const r = await fetch(G + url, { headers: { Authorization: 'Bearer ' + at } });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès refusé'), { reconnect: true });
  if (r.status === 404) return { value: [] }; // 05/12 (audit 9) : 404 = rien trouvé (absent), pas une panne
  if (!r.ok) throw new Error('Microsoft a répondu ' + r.status);
  return r.json();
}

async function trouverFichiers(at, requetes) {
  const { chercher } = await import('./_souvenirs.js');
  const net = (s) => String(s).replace(/['"]/g, ' ').trim();
  const lots = await Promise.allSettled([
    ...requetes.map(async (q) => ((await graphJson(at, `/me/drive/root/search(q='${encodeURIComponent(net(q))}')?$top=50&$select=name,parentReference,file,webUrl,lastModifiedDateTime`)).value || [])
      .filter((x) => x.file && !estCopieArchive(x.name)).slice(0, 25).map((x) => ({ nom: x.name, dossier: ((x.parentReference && x.parentReference.path) || '').replace(/^\/drive\/root:\/?/, ''), lien: x.webUrl, modifie: x.lastModifiedDateTime }))),
    ...requetes.map(async (q) => (await chercher(q, { sources: ['document'], limite: 15 })).map((x) => ({ nom: x.titre, dossier: (x.infos && x.infos.dossier) || '', lien: x.lien, modifie: x.quand })))
  ]);
  const err = /** @type {PromiseRejectedResult | undefined} */ (lots.find((l) => l.status === 'rejected' && l.reason && l.reason.reconnect));
  if (err) throw err.reason;
  // 04/12 (audit) : toutes les recherches en panne ≠ « introuvable »
  if (lots.length && lots.every((l) => l.status === 'rejected')) throw new Error('recherche OneDrive et mémoire en panne : réessayer (ne pas conclure « introuvable »)');
  // 05/12 (audit 9) : une recherche OneDrive en panne (même si l'index mémoire a répondu) est signalée : « rien trouvé » ≠ « introuvable »
  // 05/12 (audit 14, M1/M2) : chaque recherche en panne est nommée (« FEC 2025 » : Microsoft a répondu 503), index mémoire compris
  // (sauf mémoire pas branchée : configuration, pas une panne). « Absent » n'est permis que si TOUTES ont répondu.
  const pannes = lots.flatMap((l, i) => {
    if (l.status !== 'rejected') return [];
    const e = /** @type {any} */ (l).reason || {};
    if (i >= requetes.length && e.pasBranchee) return [];
    return [`« ${net(requetes[i % requetes.length])} »${i >= requetes.length ? ' (index mémoire)' : ''} : ${e.message || 'erreur inconnue'}`];
  });
  return Object.assign(lots.flatMap((l) => (l.status === 'fulfilled' ? l.value : [])), { pannes });
}

// Cache du texte extrait (même instance de fonction) : clé = chemin + date de modification
const CACHE = new Map();
// Adresse de téléchargement : par le chemin si on le connaît, sinon (fichier venu de l'index sans dossier) par son lien OneDrive.
// Cause du 404 du 03/12/2026 : un fichier de l'index sans dossier était demandé « à la racine » sous son seul nom.
export function urlContenu(f) {
  if (f.dossier) return G + '/me/drive/root:/' + (f.dossier + '/' + f.nom).split('/').map(encodeURIComponent).join('/') + ':/content';
  if (f.lien) return G + '/shares/u!' + Buffer.from(String(f.lien)).toString('base64url') + '/driveItem/content';
  return G + '/me/drive/root:/' + encodeURIComponent(f.nom) + ':/content';
}
// 06/12 (relecture lenteur de nuit) : un même fichier demandé deux fois en même temps (relevé « espèces titres » de FCI, lu par
// COL12 et par les débits COL5) n'est téléchargé qu'une fois : la lecture en cours est partagée (oubliée dès qu'elle finit)
const EN_COURS = new Map();
export async function texteDe(at, f) {
  const chemin = (f.dossier ? f.dossier + '/' : '') + f.nom;
  const cle = chemin + '|' + (f.modifie || '') + (f.colonnes ? '|colonnes' : '') + (f.ocr ? '|ocr' : '');
  if (CACHE.has(cle)) return CACHE.get(cle);
  if (EN_COURS.has(cle)) return EN_COURS.get(cle);
  const p = telecharger(at, f, cle).finally(() => EN_COURS.delete(cle));
  EN_COURS.set(cle, p);
  return p;
}
const OCR_FIN = { t: 0 }; // D197 : fin commune des lectures OCR de relevés lancées ensemble (fonction de 60 s)
async function telecharger(at, f, cle) {
  // 06/12 (relecture) : 3 essais sur 429 et 5xx (OneDrive qui freine pendant les lectures en parallèle)
  const r = await fetchEssais(urlContenu(f), { headers: { Authorization: 'Bearer ' + at } });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès refusé'), { reconnect: true });
  if (!r.ok) throw Object.assign(new Error('OneDrive a répondu ' + r.status), { statut: r.status });
  const buf = Buffer.from(await r.arrayBuffer());
  let t;
  if (/\.pdf$/i.test(f.nom)) {
    const { textePDF } = await import('./_pj.js');
    const pages = await textePDF(buf);
    if (pages) t = pages.map((p, i) => `=== Page ${i + 1} ===\n${p}`).join('\n');
    // D197 (15/12/2026) : relevé bancaire scanné (f.ocr) : lu par l'OCR gratuit de l'appli ; le texte porte « === OCR === »
    // et lireReleveCA ne l'accepte que si soldes et totaux tombent juste au centime (api/_releves.js normaliserOCR)
    else if (f.ocr) {
      const { lireContenu } = await import('./_pj.js');
      // relecture : échéance commune (20 s depuis la première lecture OCR de la vague), lecture coupée ou peu sûre refusée
      // (jamais gardée en cache) ; le relevé reste alors « PDF scanné » avec la raison
      if (!OCR_FIN.t || Date.now() > OCR_FIN.t) OCR_FIN.t = Date.now() + 20000;
      const r = /** @type {any} */ (await lireContenu('application/pdf', buf, { complet: true, nom: f.nom, maxOctets: 40 * 1024 * 1024, fin: OCR_FIN.t }));
      const lu = r && String(r.texte_complet || r.texte || '').trim();
      if (!lu) throw new Error(`PDF scanné sans texte, OCR en échec${r && r.erreur ? ' : ' + r.erreur : ''}`);
      if (r.coupe || r.a_verifier || !(Number(r.confiance) >= 70)) throw new Error(`PDF scanné : lecture OCR ${r.coupe ? 'coupée (temps)' : `peu sûre (confiance ${r.confiance})`}, relevé non pris`);
      t = '=== OCR ===\n' + lu;
    } else throw new Error('PDF scanné sans texte : lis-le avec lire_piece_jointe (complet = true)');
  } else if (/\.xlsx$/i.test(f.nom)) t = texteXlsx(buf, { colonnes: !!f.colonnes });
  else { t = buf.toString('utf8'); if (t.includes('�')) t = buf.toString('latin1'); }
  // 06/12 (lenteur de nuit) : 60 textes gardés (avant 20 : les relevés FCI et Chelsy de l'année, ~30 PDF, se chassaient l'un l'autre)
  if (CACHE.size > 60) CACHE.delete(CACHE.keys().next().value);
  CACHE.set(cle, t);
  return t;
}

/** @param {{ mots?: any, annee?: any, entite?: string }} [opts] @param {() => Promise<string|null>} [jeton] (tests : jeton OneDrive simulé) */
export async function verifierCompta({ mots, annee, entite } = {}, jeton) {
  const ws = motsCompta(mots);
  if (!ws.length) return { erreur: 'Donne les mots à chercher (ex. « nom du bien booking »).' };
  const an = Number(annee) || new Date().getFullYear() - 1;
  const at = await (jeton || (async () => (await import('./_tri.js')).jetonServeur('Mail.ReadWrite Files.ReadWrite offline_access')))().catch(() => null);
  if (!at) return { erreur: `OneDrive pas autorisé : ${PRENOM} doit faire Réglages > Reconnecter Outlook dans Mon QG.` };
  const e = entite ? ' ' + entite : '';
  const requetes = [`grand livre ${an}${e}`, `gd livre ${an}${e}`, `FEC ${an}${e}`, `registre ${an}${e}`, `plaquette ${an}${e}`];
  let docs;
  let nonLus = 0, pannes = [];
  try { const trouves = await trouverFichiers(at, requetes); pannes = trouves.pannes || []; const tous = documentsCompta(trouves, { annee: an, entite }); docs = tous.slice(0, 6); nonLus = tous.length - docs.length; }
  catch (err) { return { erreur: err.reconnect ? `OneDrive refuse : ${PRENOM} doit faire Réglages > Reconnecter Outlook dans Mon QG.` : err.message }; }
  // 05/12 (audit 9) : recherche OneDrive en panne et rien trouvé → jamais « introuvable »
  if (!docs.length && pannes.length) return { annee: an, entite: entite || null, documents_lus: [], lignes: [], recherches_en_panne: pannes, erreur: `Recherche OneDrive en panne (${pannes[0]}) : dis « OneDrive ne répond pas, réessaie dans une minute », jamais « introuvable » ni « pas déduit ».` };
  // 05/12 (audit 14, M2) : une recherche en panne est TOUJOURS dite, même si d'autres documents ont été lus (avant : « pas trouvé
  // dans Plaquette 2025 » alors que la recherche FEC avait répondu 503 → conclusion fausse possible)
  const panne = pannes.length ? { recherches_en_panne: pannes, avertissement: `Recherche en panne — ${pannes.join(' ; ')} : ces documents n'ont pas pu être cherchés ; ne pas conclure « pas trouvé », réessaie dans une minute.` } : {};
  if (!docs.length) return { annee: an, entite: entite || null, documents_lus: [], lignes: [], consigne: `Aucun grand livre, FEC, registre ni plaquette ${an}${e} trouvé dans OneDrive : dis « document comptable ${an} introuvable », jamais « pas déduit ». Retrouve-le avec chercher_document puis rappelle.` };
  const lus = await Promise.allSettled(docs.map((d) => texteDe(at, d)));
  const documents_lus = [], lignes = [];
  docs.forEach((d, i) => {
    const chemin = (d.dossier ? d.dossier + '/' : '') + d.nom;
    if (lus[i].status === 'rejected') { documents_lus.push({ nom: d.nom, chemin, erreur: lus[i].reason && lus[i].reason.message }); return; }
    const l = lignesCompta(lus[i].value, ws, { document: d.nom });
    documents_lus.push({ nom: d.nom, chemin, lien: d.lien, lignes_trouvees: l.length });
    lignes.push(...l);
  });
  const noms = documents_lus.filter((d) => !d.erreur).map((d) => d.nom).join(', ') || 'les documents';
  const enPanne = documents_lus.filter((d) => d.erreur).map((d) => d.nom);
  const quoi = pannes.map((p) => p.split(' : ')[0]).join(', ');
  // 05/12 (audit 9) : aucun document lu (OneDrive en panne) → pas de « pas trouvé »
  if (enPanne.length === documents_lus.length) return { cherche: ws, annee: an, entite: entite || null, documents_lus, lignes: [], ...panne, erreur: `Aucun document comptable n'a pu être lu (${documents_lus[0].erreur}) : dis « documents non lus, réessaie dans une minute », jamais « pas trouvé » ni « pas déduit ».` };
  return {
    cherche: ws, annee: an, entite: entite || null, documents_lus, ...panne, ...(nonLus ? { documents_non_lus: `${nonLus} autre(s) document(s) comptable(s) pas lus (6 au plus) : précise l'entité` } : {}),
    lignes: lignes.slice(0, MAX_LIGNES), ...(lignes.length > MAX_LIGNES ? { tronque: `${lignes.length} lignes, ${MAX_LIGNES} montrées : précise les mots` } : {}),
    consigne: lignes.length
      ? 'Réponds avec ces lignes (document, page, compte, montant), jamais avec un résumé, une fiche ou un mail.'
        + (pannes.length ? ` Ajoute : « la recherche ${quoi} n'a pas répondu : il peut manquer des lignes, réessaie dans une minute ».` : '')
      : pannes.length
        ? `Aucune ligne dans ${noms}${enPanne.length ? ` (non lus : ${enPanne.join(', ')})` : ''}, mais la recherche ${quoi} n'a pas répondu : dis « rien dans ${noms} ; la recherche ${quoi} n'a pas répondu, je ne peux pas conclure — réessaie dans une minute », jamais « pas trouvé » tout court ni « pas déduit ».`
        : `Aucune ligne : dis « pas trouvé dans ${noms} »${enPanne.length ? ` (non lus : ${enPanne.join(', ')})` : ''}, jamais « pas déduit ». Essaie d'autres mots (ex. un seul mot, le nom du fournisseur).`
  };
}

// FEC d'une année lu dans OneDrive (n'importe quelle année, n'importe quel nom contenant « FEC »). Jamais une valeur inventée :
// null = absent (toutes les recherches ont répondu, rien trouvé ou fichier disparu : 404) ; { rejete } = FEC faux ; { nonLu, erreur } = OneDrive en panne
// (05/12, audit 9 : avant, la panne rendait null comme « absent » → provisions codées en dur utilisées sans le dire, écran vert).
// 05/12 (audit 11, M3) : TROUVÉ mais illisible ≠ absent. Avant, un FEC présent mais refusé par parseFEC (séparateur, colonnes)
// ou répondu 4xx par OneDrive (423 verrouillé…) était sauté comme s'il n'existait pas → liasse sur la balance de la config
// avec « ✅ », ou « Pas de FEC dans OneDrive… demande-le au cabinet » alors qu'il y est. Désormais
// { nonLu: true, illisible: true, erreur: 'FEC trouvé mais illisible : <nom> (<raison>)' } (bandeau orange, contrôle « FEC lu » en échec).
// Un FEC rangé en .zip/.xml/.xlsx : { nonLu, illisible, erreur: 'FEC trouvé dans un format non lu (<nom>)…' }.
// FEC candidats d'une année : recherche OneDrive + index mémoire (avec le nom officiel « SIRENFECAAAA1231 » si siren donné).
// 05/12 (audit 10, m2) : un FEC est un fichier texte (.txt/.csv) ; un PDF ou un tableur nommé « FEC 2025 » (courrier, scan)
// n'est pas un candidat (avant : PDF scanné illisible → « non lu » orange pour toujours)
/** @param {any} at @param {any} an @param {{ entite?: string, siren?: string }} opts */
async function candidatsFEC(at, an, { entite, siren }) {
  const trouves = await trouverFichiers(at, [`FEC ${an}${entite ? ' ' + entite : ''}`, ...(siren ? [`${siren}FEC${an}1231`] : [])]);
  const docs = documentsCompta(trouves, { annee: an, entite, siren }).filter((d) => FEC_NOM.test(sansAccent(d.nom)) && FEC_TEXTE.test(d.nom));
  return { trouves, docs };
}

/**
 * 06/12 (S3) : le FEC d'une année existe-t-il ? Recherche seule, rien n'est téléchargé (FEC des années d'origine des déficits).
 * { trouve, nom } ; { nonLu, erreur } (recherche en panne ou FEC dans un format non lu) ; null = absent.
 * @param {any} at @param {any} an @param {{ entite?: string, siren?: string }} [opts]
 */
export async function fecTrouve(at, an, { entite, siren } = {}) {
  try {
    const { trouves, docs } = await candidatsFEC(at, an, { entite, siren });
    if (docs.length) return { trouve: true, nom: docs[0].nom };
    const autre = documentsCompta(trouves, { annee: an, entite, siren, lisible: FEC_AUTRE_FORMAT }).find((d) => FEC_LUI_MEME.test(sansAccent(d.nom)));
    if (autre) return { nonLu: true, illisible: true, erreur: `FEC trouvé dans un format non lu (${autre.nom})` };
    const pannes = trouves.pannes || [];
    if (pannes.length) return { nonLu: true, erreur: `recherche OneDrive en panne (${pannes.join(' ; ')})` };
    return null;
  } catch (e) { if (e && e.reconnect) throw e; return { nonLu: true, erreur: (e && e.message) || 'erreur inconnue' }; }
}

// 06/12 (S3) : siren donné : on cherche aussi le nom officiel « SIRENFECAAAA1231 » (les FEC rangés par le cabinet, ex.
// 21.FCI/299 - Archives/…/534399787FEC20201231.txt, ne sortent pas sur « FEC 2020 FCI » : ils auraient été dits absents).
/** @param {any} at @param {any} an @param {{ entite?: string, siren?: string, garderTexte?: boolean }} [opts] */
export async function fecAnnee(at, an, { entite, siren, garderTexte = false } = {}) {
  let nonLu = null, illisible = null;
  try {
    const { parseFEC, controleFEC } = await import('./_fec.js');
    const { trouves, docs } = await candidatsFEC(at, an, { entite, siren });
    let rejete = null;
    for (const d of docs) {
      let texte;
      try { texte = await texteDe(at, d); } catch (e) {
        if (e && e.reconnect) throw e;
        if (e && e.statut === 404) continue; // 404 : fichier de l'index disparu (absent)
        // audit 11 (M3) : autre 4xx (423 verrouillé, 400…) sur un fichier TROUVÉ = illisible, pas absent
        if (e && e.statut && e.statut < 500 && ![408, 429].includes(e.statut)) { illisible = illisible || `FEC trouvé mais illisible : ${d.nom} (${e.message})`; continue; }
        // vraies pannes (5xx, réseau, 408, 429) : « non lu », réessayer
        nonLu = nonLu || `${d.nom} : ${e && e.message}`; continue;
      }
      const r = parseFEC(texte);
      // audit 11 (M3) : format refusé (séparateur, colonnes, vide) = illisible signalé, plus jamais sauté en silence
      if (!r.equilibre) { illisible = illisible || `FEC trouvé mais illisible : ${d.nom} (${(r.erreurs || []).join(' ; ') || 'format inconnu'})`; continue; }
      if (r.annee && r.annee !== Number(an)) continue; // 04/12 : « 2026-12-02 - FEC 2025 » n'est pas le FEC 2026
      // 04/12 (audit) : un FEC déséquilibré ou avec des lignes illisibles n'est plus pris pour juste : il est signalé
      const anomalies = controleFEC(r);
      if (!anomalies.length) return { nom: d.nom, ...(garderTexte ? { texte } : {}), ...r }; // 06/12 (CON2) : texte seulement pour l’export mensuel (api/_export_mensuel.js)
      rejete = rejete || { rejete: true, nom: d.nom, anomalies };
    }
    if (nonLu) return { nonLu: true, erreur: nonLu };
    if (rejete) return rejete;
    if (illisible) return { nonLu: true, illisible: true, erreur: illisible };
    if (!docs.length) {
      const autre = documentsCompta(trouves, { annee: an, entite, siren, lisible: FEC_AUTRE_FORMAT }).find((d) => FEC_LUI_MEME.test(sansAccent(d.nom)));
      if (autre) return { nonLu: true, illisible: true, erreur: `FEC trouvé dans un format non lu (${autre.nom}) : il faut le fichier texte (.txt), dézippé ou réexporté` };
    }
    // 05/12 (audit 14, M1) : « absent » (null) seulement si TOUTES les recherches ont répondu. Avant : recherche OneDrive en 503
    // + candidat de l'index mémoire en 404 (ancien chemin) → null = « pas de FEC » → provisions codées en dur, écran vert.
    const pannes = trouves.pannes || [];
    if (pannes.length) return { nonLu: true, erreur: `recherche OneDrive en panne (${pannes.join(' ; ')})` };
  } catch (e) { if (e && e.reconnect) throw e; console.warn('fec', e && e.message); return { nonLu: true, erreur: (e && e.message) || 'erreur inconnue' }; }
  return null;
}

// 06/12/2026 (L14) : grand livre d'une année (PDF, tableur ou texte), pour le comparer au FEC compte par compte.
// null = absent (toutes les recherches ont répondu) ; { nom, texte } = lu ; { nonLu, erreur } = trouvé mais pas lu, ou recherche en panne.
/** @param {any} at @param {any} an @param {{ entite?: string }} [opts] */
export async function grandLivreAnnee(at, an, { entite } = {}) {
  try {
    const e = entite ? ' ' + entite : '';
    const trouves = await trouverFichiers(at, [`grand livre ${an}${e}`, `gd livre ${an}${e}`]);
    const docs = documentsCompta(trouves, { annee: an, entite }).filter((d) => /livre/.test(sansAccent(d.nom)));
    for (const d of docs) {
      try { return { nom: d.nom, texte: await texteDe(at, d) }; } catch (err) {
        if (err && err.reconnect) throw err;
        if (err && err.statut === 404) continue; // fichier de l'index disparu
        return { nonLu: true, erreur: `${d.nom} : ${err && err.message}` };
      }
    }
    const pannes = trouves.pannes || [];
    if (pannes.length) return { nonLu: true, erreur: `recherche OneDrive en panne (${pannes.join(' ; ')})` };
  } catch (err) { if (err && err.reconnect) throw err; return { nonLu: true, erreur: (err && err.message) || 'erreur inconnue' }; }
  return null;
}
