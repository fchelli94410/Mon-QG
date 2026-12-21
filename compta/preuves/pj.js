// Étape 5 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md) : lecture des pièces jointes des mails par le robot
// « Classement », pour savoir si le montant d'une ligne de banque y est écrit. Sans IA, sans dépendance. Lecture pure : les outils
// qui lancent un programme (pdftotext, OCR) sont donnés par l'appelant (compta/preuves/classement.mjs).
// Règle 2 (rien par défaut) : une pièce, ou une partie de pièce, qui n'a pas pu être lue en entier rend la lecture « non complète »,
// avec une cause en mots fixes (aucun nom de fichier, aucun contenu) ; seule une lecture complète sans le montant compte comme
// « montant absent ».
import { lireZip } from '../../api/_zip.js';
import { montantsDExport, montantsDuTexte, texteDExport } from './relier.js';

const PROFONDEUR_MAX = 3; // zip dans un mail joint dans un zip…
export const IMAGES = new Set(['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff', 'webp']);
const TEXTES = new Set(['csv', 'txt', 'tsv', 'ics', 'vcf', 'xml', 'json']);
const BUREAU = new Set(['xlsx', 'xlsm', 'docx', 'docm', 'pptx', 'odt', 'ods', 'odp']);
const SANS_CONTENU = new Set(['p7s']); // signature S/MIME : un certificat, jamais une pièce comptable
// extensions dites au journal (public) ; toute autre = « autre »
const CONNUS = new Set(['xls', 'doc', 'ppt', 'msg', 'heic', 'heif', 'rar', '7z', 'rtf', 'pages', 'numbers', 'key', 'mp4', 'mov', 'mp3', 'm4a', 'inconnu', '']);
const lettres = (/** @type {string} */ t) => (String(t || '').match(/[A-Za-zÀ-ÿ]/g) || []).length;

/** extension d'un nom de fichier (minuscules, 5 caractères au plus) ; '' si aucune */
export const extDe = (/** @type {string} */ nom) => ((/\.([a-z0-9]{1,5})$/i.exec(String(nom || '')) || ['', ''])[1]).toLowerCase();

const ENTITES = /** @type {Record<string, string>} */ ({ nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", euro: '€' });
const entites = (/** @type {string} */ t) => t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITES[e.toLowerCase()] ?? m));
/** texte d'une page HTML (corps d'un mail) : balises retirées, entités décodées */
export const texteHtml = (/** @type {string} */ h) => entites(String(h || '').replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]+>/g, ' '));

/** nombre d'un tableur (« 26.439999999999998 ») écrit à la française au centime quand c'est un montant (« 26,44 ») */
function nombreTableur(/** @type {string} */ v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  const c = Math.round(n * 100);
  return Math.abs(n * 100 - c) < 1e-6 ? (c / 100).toFixed(2).replace('.', ',') : v;
}

/** texte des fichiers bureautiques au format ouvert (xlsx, docx, pptx, odt, ods, odp) : XML lu dans le zip */
// parties sans contenu de la pièce (structure, styles, propriétés, miniature) ; toute autre partie est lue (XML) ou rend la
// pièce « non lue » (image collée, objet incorporé, macro, morceau HTML…)
const STRUCTURE = /^(\[Content_Types\]\.xml|.*\.rels|docProps\/.*|(word|xl|ppt)\/(styles|stylesWithEffects|settings|webSettings|fontTable|numbering|calcChain|presProps|viewProps|tableStyles|theme\/[^/]+|printerSettings\/[^/]+|slideLayouts\/[^/]+|slideMasters\/[^/]+|notesMasters\/[^/]+|handoutMasters\/[^/]+)\.(xml|bin)|mimetype|META-INF\/.*|meta\.xml|settings\.xml|manifest\.rdf|Thumbnails\/.*|Configurations2\/.*)$/i;
/** texte des fichiers bureautiques au format ouvert (xlsx, docx, pptx, odt, ods, odp) : toutes les parties XML du zip */
export function texteBureau(/** @type {Buffer} */ octets) {
  const parts = lireZip(octets).filter((p) => !STRUCTURE.test(p.nom));
  if (parts.some((p) => !/\.(xml|vml)$/i.test(p.nom))) throw new Error('image, objet ou morceau incorporé');
  const choisies = parts;
  if (!choisies.some((p) => /^(xl\/worksheets\/[^/]+|word\/document\d*|ppt\/slides\/[^/]+|content)\.xml$/i.test(p.nom))) throw new Error('fichier bureautique sans contenu connu');
  return choisies.map((p) => {
    let x = p.donnees.toString('utf8');
    // cellules de tableur : nombres écrits au centime ; cellules « s » = numéro de chaîne partagée (texte lu dans sharedStrings)
    if (/^xl\/worksheets\//i.test(p.nom)) x = x.replace(/<c\b[^>]*\/>/g, '').replace(/<f\b[^>]*\/>|<f\b[^>]*>[\s\S]*?<\/f>/g, '').replace(/<c\b([^>]*)>([\s\S]*?)<\/c>/g, (_, a, c) => (/\bt="s"/.test(a) ? '' : /\bt="(str|inlineStr)"/.test(a) ? `${c}\t` : `${c.replace(/<v>([^<]*)<\/v>/g, (/** @type {string} */ _m, /** @type {string} */ v) => nombreTableur(v))}\t`));
    // fin de paragraphe, de cellule ou de ligne = séparateur ; les autres balises (morceaux d'un même mot) collées
    return entites(x.replace(/<\/(w:p|a:p|text:p|text:h|si|row|table:table-row|w:tc)>|<(w:br|w:cr|w:tab|text:tab|text:line-break|a:br)\b[^>]*\/>/g, '\n').replace(/<\/table:table-cell>/g, '\t').replace(/<[^>]+>/g, ''));
  }).join('\n');
}

// ---- mails au format MIME (mail joint, .eml) -----------------------------------------------------------------------------
/** en-têtes d'une partie MIME (lignes repliées dépliées), noms en minuscules */
function entetes(/** @type {string} */ bloc) {
  /** @type {Record<string, string>} */ const h = {};
  for (const l of bloc.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
  return h;
}
const param = (/** @type {string} */ v, /** @type {string} */ n) => {
  // RFC 2231 : nom*=utf-8''… ou en morceaux nom*0*=…; nom*1*=…
  const morceaux = [...String(v || '').matchAll(new RegExp(`\\b${n}\\*(?:(\\d+)\\*?)?="?([^";]*)"?`, 'gi'))].sort((a, b) => Number(a[1] || 0) - Number(b[1] || 0));
  if (morceaux.length) { const t = morceaux.map((m) => m[2]).join(''); try { return decodeURIComponent(t.replace(/^[^']*'[^']*'/, '')); } catch { return t; } }
  const m = new RegExp(`\\b${n}=(?:"([^"]*)"|([^;\\s]*))`, 'i').exec(v || '');
  return m ? (m[1] ?? m[2]) : '';
};
/** mots encodés « =?utf-8?B?…?= » d'un en-tête */
const motsEncodes = (/** @type {string} */ s) => String(s || '').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (m, cs, enc, t) => {
  try { return decoder(enc.toUpperCase() === 'B' ? Buffer.from(t, 'base64') : qp(t.replace(/_/g, ' ')), cs); } catch { return m; }
});
function qp(/** @type {string} */ t) {
  const s = t.replace(/=\r?\n/g, ''), o = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9a-f]{2}$/i.test(s.slice(i + 1, i + 3))) { o.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; } else o.push(s.charCodeAt(i) & 0xff);
  }
  return Buffer.from(o);
}
function decoder(/** @type {Buffer} */ b, /** @type {string} */ cs) {
  const c = String(cs || 'utf-8').toLowerCase().replace(/^(latin-?1|iso-8859-15?|us-ascii|ascii)$/, 'windows-1252');
  try { return new TextDecoder(c).decode(b); } catch { return b.toString('utf8'); }
}

/**
 * Parties d'un mail MIME : textes du corps (texte et HTML décodés) et pièces jointes { nom, ext, octets } (mails joints compris).
 * @param {Buffer} octets @returns {{ textes: string[], pieces: { ext: string, octets: Buffer }[] }}
 */
export function partiesMime(octets, profondeur = 0) {
  /** @type {string[]} */ const textes = [];
  /** @type {{ ext: string, octets: Buffer }[]} */ const pieces = [];
  const s = octets.toString('latin1'); // octets gardés un pour un : chaque partie est décodée selon ses en-têtes
  // partie sans en-têtes (permis, RFC 2046) : commence par la ligne vide, tout le reste est le corps
  const coupe = /^\r?\n/.exec(s) || /\r?\n\r?\n/.exec(s);
  if (!coupe) throw new Error('mail sans corps');
  const h = entetes(s.slice(0, coupe.index)), corps = s.slice(coupe.index + coupe[0].length);
  const type = String(h['content-type'] || 'text/plain').toLowerCase();
  if (profondeur === 0 && h.subject) textes.push(motsEncodes(h.subject));
  if (type.startsWith('multipart/')) {
    const b = param(h['content-type'], 'boundary');
    if (!b) throw new Error('mail sans séparateur de parties');
    const eb = b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // séparateur annoncé absent, ou fin « --b-- » absente : mail tronqué ou mal découpé, jamais « lu en entier »
    if (!new RegExp(`(?:^|\\n)--${eb}--[ \\t]*(?:\\r?\\n|$)`).test(corps)) throw new Error('mail sans séparateur de fin');
    const morceaux = corps.split(new RegExp(`(?:^|\\r?\\n)--${eb}(--)?[ \\t]*(?:\\r?\\n|$)`));
    // split rend [préambule, fin?, partie, fin?, partie, …, fin='--', épilogue] : seules les parties entre séparateurs sont lues
    let lues = 0;
    for (let i = 2; i < morceaux.length; i += 2) {
      if (morceaux[i - 1] === '--') break; // après la fin : épilogue
      const p = morceaux[i];
      if (!p || !p.trim()) continue;
      lues++;
      const r = partiesMime(Buffer.from(p, 'latin1'), profondeur + 1);
      textes.push(...r.textes); pieces.push(...r.pieces);
    }
    if (!lues) throw new Error('mail sans partie');
    return { textes, pieces };
  }
  const enc = String(h['content-transfer-encoding'] || '').toLowerCase();
  if (enc && !/^(7bit|8bit|binary|base64|quoted-printable)$/.test(enc)) throw new Error('encodage de transfert non lu');
  const brut = enc === 'base64' ? Buffer.from(corps.replace(/\s+/g, ''), 'base64') : enc === 'quoted-printable' ? qp(corps) : Buffer.from(corps, 'latin1');
  const nom = motsEncodes(param(h['content-disposition'], 'filename') || param(h['content-type'], 'name'));
  if (type.startsWith('message/rfc822')) { pieces.push({ ext: 'eml', octets: brut }); return { textes, pieces }; }
  if (!nom && /^text\/(plain|html)/.test(type)) {
    const t = decoder(brut, param(h['content-type'], 'charset'));
    textes.push(type.startsWith('text/html') ? texteHtml(t) : t);
    return { textes, pieces };
  }
  const ext = extDe(nom) || ({ 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'text/calendar': 'ics', 'text/csv': 'csv', 'application/pkcs7-signature': 'p7s', 'application/x-pkcs7-signature': 'p7s' })[type.split(';')[0]] || 'inconnu';
  pieces.push({ ext, octets: brut });
  return { textes, pieces };
}

/**
 * Lit une pièce jointe : { textes: [{ texte, export }], complet, causes }. export = tableur ou texte exporté (montants entiers lus aussi).
 * outils.pdf(octets) → { texte, complet, ocr } (pdftotext, OCR des pages sans texte ; ocr = au moins une page relue par OCR) ; outils.image(octets, ext) → texte OCR.
 * Lot A-3b-1 : outils.xls (tableur .xls → texte), outils.doc (.doc → texte), outils.msg (.msg → mail MIME) : outils gratuits donnés par
 * l'appelant (lecture.mjs : xls2csv, catdoc, msgconvert) ; outil absent = « format non lu », outil en échec = « abîmée ou protégée ».
 * @param {Buffer} octets @param {string} ext @param {{ pdf: (o: Buffer) => { texte: string, complet: boolean, ocr?: boolean }, image: (o: Buffer, ext: string) => string,
 *   xls?: (o: Buffer) => string, doc?: (o: Buffer) => string, msg?: (o: Buffer) => Buffer }} outils
 * @returns {{ textes: { texte: string, export: boolean }[], complet: boolean, causes: string[] }}
 */
export function lirePieceJointe(octets, ext, outils, profondeur = 0) {
  const e = String(ext || '').toLowerCase();
  /** @type {{ textes: { texte: string, export: boolean }[], complet: boolean, causes: string[] }} */ const r = { textes: [], complet: true, causes: [] };
  const non = (/** @type {string} */ c) => { r.complet = false; r.causes.push(c); };
  const ajouter = (/** @type {{ textes: { texte: string, export: boolean }[], complet: boolean, causes: string[] }} */ x) => { r.textes.push(...x.textes); if (!x.complet) { r.complet = false; r.causes.push(...x.causes); } };
  try {
    if (e === 'pdf') {
      const p = outils.pdf(octets);
      r.textes.push({ texte: p.texte, export: false });
      if (!p.complet) non('PDF scanné non lu en entier');
      else if (p.ocr) non('PDF lu par OCR (absence non prouvée)'); // l'OCR peut mal lire un chiffre : il prouve un montant présent, jamais absent
    } else if (IMAGES.has(e)) {
      const t = outils.image(octets, e);
      r.textes.push({ texte: t, export: false });
      // l'OCR peut mal lire un chiffre : une image prouve un montant présent, jamais son absence
      non(lettres(t) < 40 ? 'image sans texte lisible' : 'image lue par OCR (absence non prouvée)');
    } else if (TEXTES.has(e)) {
      const t = texteDExport(octets);
      if (t === null) non('texte dans un encodage non lu'); else r.textes.push({ texte: t, export: true });
    } else if (e === 'htm' || e === 'html') r.textes.push({ texte: texteHtml(octets.toString('utf8')), export: false });
    else if (BUREAU.has(e)) r.textes.push({ texte: texteBureau(octets), export: true });
    else if (e === 'xls' && outils.xls) r.textes.push({ texte: outils.xls(octets), export: true });
    else if (e === 'doc' && outils.doc) r.textes.push({ texte: outils.doc(octets), export: false });
    else if (e === 'msg' && outils.msg) {
      if (profondeur >= PROFONDEUR_MAX) non('pièces emboîtées trop profondément'); else ajouter(lirePieceJointe(outils.msg(octets), 'eml', outils, profondeur + 1));
    } else if (e === 'zip' || e === 'eml') {
      if (profondeur >= PROFONDEUR_MAX) non('pièces emboîtées trop profondément');
      else if (e === 'zip') for (const f of lireZip(octets)) ajouter(lirePieceJointe(f.donnees, extDe(f.nom), outils, profondeur + 1));
      else {
        const m = partiesMime(octets);
        r.textes.push(...m.textes.map((t) => ({ texte: t, export: false })));
        for (const p of m.pieces) ajouter(lirePieceJointe(p.octets, p.ext, outils, profondeur + 1));
      }
    } else if (SANS_CONTENU.has(e)) { /* signature : rien à lire */ } else non(`format non lu (${CONNUS.has(e) ? e : 'autre'})`);
  } catch { non('pièce jointe abîmée ou protégée'); }
  return r;
}

/** le montant (centimes, positif) est-il écrit dans une pièce lue ? Montants entiers lus dans les tableurs et exports. */
export function porteMontant(/** @type {{ textes: { texte: string, export: boolean }[] }} */ lu, /** @type {number} */ centimes, /** @type {(t: string) => Set<number>} */ montantsTexte = montantsDuTexte) {
  return lu.textes.some((x) => (x.export ? montantsDExport(x.texte) : montantsTexte(x.texte)).has(centimes));
}

/**
 * Pièces jointes des mails lues pour chaque ligne (robot « Classement ») : modifie chaque résultat du serveur qui a completSiLues
 * et aLire. avecMontant = 1 dès qu'une pièce porte le montant ; complet = toutes les pièces lues en entier sans le montant ; sinon
 * causes (mots fixes). Une même pièce (m|pj) n'est lue qu'une fois. Les lignes à peu de pièces d'abord.
 * @param {any[]} resultats @param {Map<string, number>} montantDe centimes positifs par id de ligne
 * @param {(a: any) => Promise<ReturnType<typeof lirePieceJointe>>} lire @param {() => boolean} tard
 * @param {Map<string, ReturnType<typeof lirePieceJointe>>} [cache] @param {(t: string) => Set<number>} [montantsTexte]
 */
export async function jugerPiecesJointes(resultats, montantDe, lire, tard, cache = new Map(), montantsTexte = montantsDuTexte) {
  for (const x of resultats.filter((y) => y.completSiLues === true && Array.isArray(y.aLire) && y.aLire.length).sort((a, b) => a.aLire.length - b.aLire.length)) {
    const centimes = montantDe.get(String(x.id));
    /** @type {Record<string, number>} */ const causes = {};
    let trouve = false;
    if (!Number.isInteger(centimes) || !(/** @type {number} */ (centimes) > 0)) causes['montant illisible'] = 1;
    else {
      for (const a of x.aLire) {
        const cle = `${a.m}|${a.pj}`;
        let lu = cache.get(cle);
        if (!lu) {
          if (tard()) { causes.temps = 1; break; }
          try { lu = await lire(a); } catch { lu = { textes: [], complet: false, causes: ['pièce jointe injoignable'] }; }
          cache.set(cle, lu);
        }
        if (porteMontant(lu, /** @type {number} */ (centimes), montantsTexte)) { trouve = true; break; }
        for (const c of lu.complet ? [] : lu.causes.length ? lu.causes : ['pièce jointe non lue']) causes[c] = 1;
      }
    }
    x.avecMontant = trouve ? 1 : 0;
    x.complet = !trouve && !Object.keys(causes).length;
    x.causes = x.complet || trouve ? undefined : causes;
  }
  return cache;
}
