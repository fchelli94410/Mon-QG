// Lot FCI-31c-2a (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31c2.md v2 relu « pro ») : note de frais et relevé de
// kilomètres d'une entité (dossier FRAIS <an>) lus une fois et rangés en FAITS (api/_faits.js). Deux formes reconnues par leurs mots
// imprimés, sinon « forme non reconnue » (à prouver) ; valeurs IMPRIMÉES seulement, montants en centimes entiers :
// - relevé de km (tableur, texte de compta/faits/texte-office.js) : ligne d'en-tête « Date », « Kms », « TOTAL » ; cellule « Taux / Km »
//   et son taux (millièmes d'euro, 3 décimales au plus) ; ligne « TOTAL » sous l'en-tête (total imprimé) ; une ligne par jour avec
//   des km (date = numéro de série du tableur, système 1900 ou 1904 lu dans le classeur). Faits : 1 « releve-km » (montant = total,
//   champs taux_millieme, km_total) + 1 « trajet » par ligne (date, champs km). Contrôles : km entiers ; dates d'un seul mois ;
//   Σ km × taux = total au centime (aucun arrondi ligne par ligne : le taux s'applique au total des km).
// - note de frais (texte d'un .doc, .docx ou PDF) : en-tête « Frais [mot] mm/aaaa » ou « Frais <mois> <aaaa> » (une seule fois) ;
//   lignes « jj/mm[/aa[aa]] nature montant » ; le dernier montant de la dernière ligne, s'il y en a deux, = total imprimé.
//   Montants mal tapés (« 6 .10 », « 101. ») : lus « montant corrigé » et acceptés SEULEMENT si Σ lignes = total imprimé (sinon le
//   document est à prouver, aucun chiffre retenu). Faits : 1 « note » (montant = total, periode_imprimee = en-tête recopié) +
//   1 « depense » par ligne (date, montant, libelle_imprime = nature imprimée, champs corrige 0/1).
// La nature n'est pas classée ici (amende, repas…) : le classement en charges déductibles ou non se fait au jeu (lot 31c-2b).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_NOTE_FRAIS = req('../../config/lecteurs.json').notefrais;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const sansAccent = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dateVraie = (/** @type {string} */ d) => { if (!/^\d{4}-\d\d-\d\d$/.test(d)) return false; const t = Date.parse(`${d}T12:00:00Z`); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };

/** cellules « REF=valeur » d'un texte de tableur → lignes { n, cells: Map(colonne → valeur) } */
function lignesTableur(/** @type {string} */ texte) {
  const rows = [];
  let feuille = 0;
  for (const l of texte.split('\n')) {
    // lot 31c-2a bis : chaque ligne garde sa feuille (les lignes d'une autre feuille ne se mêlent jamais au relevé)
    if (l.startsWith('#feuille ')) { feuille++; continue; }
    if (l.startsWith('#')) continue;
    /** @type {Map<string, string>} */ const cells = new Map();
    let n = null;
    for (const c of l.split('\t')) {
      const m = /^([A-Z]+)(\d+)=(.*)$/.exec(c);
      if (!m) continue;
      n = Number(m[2]); cells.set(m[1], m[3].trim());
    }
    if (n !== null) rows.push({ n, feuille, cells });
  }
  return rows;
}
/** numéro de série d'une date de tableur → ISO (null si illisible) */
const serieIso = (/** @type {string} */ v, /** @type {number} */ d1904) => {
  if (!/^\d{4,5}(\.0+)?$/.test(v)) return null; // lot 31c-2b-1 (FAIBLE 31c-2a) : « 45000.0 » = numéro entier
  const base = d1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(base + Number(v) * 864e5).toISOString().slice(0, 10);
};
/** nombre de tableur (« 542.64 », « 542.6400000001 ») → centimes exacts, sinon null */
const centimesTableur = (/** @type {string} */ v) => {
  if (!/^-?\d+(\.\d+)?(E-?\d+)?$/i.test(v)) return null;
  const n = Number(v) * 100, c = Math.round(n);
  return Math.abs(n - c) < 1e-6 ? c : null;
};
/** nombre de tableur → millièmes exacts (valeur en cache d'une formule km × taux), sinon null */
const milliemesTableur = (/** @type {string} */ v) => {
  if (!/^-?\d+(\.\d+)?(E-?\d+)?$/i.test(v)) return null;
  const n = Number(v) * 1000, c = Math.round(n);
  return Math.abs(n - c) < 1e-6 ? c : null;
};

/** @param {string} texte */
function lireReleveKm(texte) {
  /** @type {string[]} */ const aProuver = [];
  const d1904 = /^#date1904=1$/m.test(texte) ? 1 : 0;
  const tous = lignesTableur(texte);
  const vals = (/** @type {any} */ r) => [...r.cells.entries()];
  const entT = tous.findIndex((r) => { const v = [...r.cells.values()]; return v.includes('Date') && v.includes('Kms') && v.some((x) => /^TOTAL$/.test(x)); });
  // lot 31c-2a bis : seules les lignes de la feuille de l'en-tête sont lues (une feuille « clients » avec une colonne « Kms » n'est pas un relevé)
  const rows = entT < 0 ? [] : tous.filter((r) => r.feuille === tous[entT].feuille);
  const ent = entT < 0 ? -1 : rows.indexOf(tous[entT]);
  if (ent < 0) return { forme: 'releve-km', aProuver: ['en-tête « Date / Kms / TOTAL » non lu'], total: null, taux: null, kmTotal: 0, trajets: [], mois: null, pos: 0 };
  const colDate = /** @type {string} */ (vals(rows[ent]).find(([, v]) => v === 'Date')[0]);
  const colKm = /** @type {string} */ (vals(rows[ent]).find(([, v]) => v === 'Kms')[0]);
  const colTotal = /** @type {string} */ (vals(rows[ent]).find(([, v]) => /^TOTAL$/.test(v))[0]);
  // taux : cellule « Taux / Km » puis le premier nombre à sa droite sur la même ligne
  /** @type {number | null} */ let taux = null;
  const lt = rows.filter((r) => vals(r).some(([, v]) => /^Taux\s*\/\s*Km\s*:?$/i.test(v)));
  if (lt.length !== 1) aProuver.push('taux « Taux / Km » non lu une seule fois');
  else {
    const cols = vals(lt[0]).sort((a, b) => a[0].length - b[0].length || a[0].localeCompare(b[0]));
    const i = cols.findIndex(([, v]) => /^Taux\s*\/\s*Km/i.test(v));
    const t = cols.slice(i + 1).find(([, v]) => /^\d+(\.\d+)?$/.test(v));
    if (!t || !/^\d+(\.\d{1,3})?$/.test(t[1])) aProuver.push('taux au km illisible (3 décimales au plus)');
    else taux = Math.round(Number(t[1]) * 1000);
  }
  // total : ligne sous l'en-tête qui porte « TOTAL » (hors en-tête) → valeur de la colonne TOTAL
  const lTot = rows.filter((r, k) => k > ent && vals(r).some(([c, v]) => /^TOTAL$/.test(v) && c !== colTotal));
  /** @type {number | null} */ let total = null, totalMillieme = null;
  if (lTot.length !== 1) aProuver.push('ligne « TOTAL » non lue une seule fois');
  else {
    // lot 31c-2a bis : la cellule garde km × taux en millièmes (ex. 751 km × 0,595 = x,845) ; le tableur l'imprime au centime
    // (format monétaire, arrondi au plus proche, demi vers le haut) : total = cet arrondi, millièmes gardés en champ
    totalMillieme = milliemesTableur(String(lTot[0].cells.get(colTotal) || ''));
    if (totalMillieme === null || totalMillieme < 0) { totalMillieme = null; aProuver.push('total imprimé illisible (plus de 3 décimales)'); }
    else total = Math.floor((totalMillieme + 5) / 10);
  }
  /** @type {{ date: string, km: number, pos: number }[]} */ const trajets = [];
  for (const r of rows.slice(ent + 1)) {
    const km = r.cells.get(colKm), dv = r.cells.get(colDate);
    if (km === undefined || km === '') continue;
    const date = serieIso(String(dv || ''), d1904);
    if (!date) { aProuver.push('date d\'un trajet illisible'); continue; }
    if (!/^\d{1,4}$/.test(km)) { aProuver.push('km d\'un trajet non entier ou illisible'); continue; }
    trajets.push({ date, km: Number(km), pos: r.n });
  }
  if (!trajets.length) aProuver.push('aucun trajet lu');
  if (new Set(trajets.map((t) => t.date.slice(0, 7))).size > 1) aProuver.push('trajets de plusieurs mois dans un même relevé');
  const kmTotal = trajets.reduce((s, t) => s + t.km, 0);
  if (taux !== null && totalMillieme !== null && kmTotal * taux !== totalMillieme) aProuver.push('total imprimé différent de km × taux');
  return { forme: 'releve-km', aProuver, total, totalMillieme, taux, kmTotal, trajets, mois: trajets.length ? trajets[0].date.slice(0, 7) : null, pos: rows[ent].n };
}

const DATE_T = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/;
// lot 31c-2a bis (en-têtes vus sur les vraies notes) : « Frais [mot] mm/aaaa », « Frais [mot] <mois> <aa|aaaa> », mois abrégé
// (« DEC 25 »), deux mois (« juin juillet 25 », « juin-juillet 2025 »), mot « Déplacement(s) » au lieu de « Frais »
const MOIS_T = '(janvier|janv|fevrier|fevr|fev|mars|avril|avr|mai|juin|juillet|juil|aout|septembre|sept|octobre|oct|novembre|nov|decembre|dec)\\.?';
const MOIS_COURT = ['janv', 'fev', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const numMois = (/** @type {string} */ m) => { const x = m.replace(/\.$/, ''); return MOIS_COURT.findIndex((c) => x.startsWith(c)) + 1; };
const ENTETE = new RegExp(`\\b(?:frais|deplacements?)\\s+(?:(?!${MOIS_T.replace('(', '(?:')}\\s)[a-z]{2,12}\\s+)?(?:(\\d{2})\\/(\\d{4})|${MOIS_T}(?:(?:\\s*(?:-|et|&)\\s*|\\s+)${MOIS_T})?[ \\t\\u00a0]+(\\d{4}|\\d{2})(?![\\/\\d]|[.,]\\d))\\b`, 'g');
/** mois imprimés d'un en-tête trouvé (« AAAA-MM », un ou deux) @param {RegExpMatchArray} m */
const moisEntete = (m) => {
  if (m[1]) return [`${m[2]}-${m[1]}`];
  const an = m[5].length === 2 ? `20${m[5]}` : m[5];
  const a = numMois(/** @type {string} */ (m[3])), b = m[4] ? numMois(m[4]) : a;
  if (a < 1 || b < a) return [];
  return Array.from({ length: b - a + 1 }, (_, k) => `${an}-${String(a + k).padStart(2, '0')}`);
};
/** en-têtes lus dans un texte sans accents @param {string} plat */
export const entetesNote = (plat) => [...plat.matchAll(ENTETE)].map((m) => ({ m, mois: moisEntete(m) }));
const MONTANT_T = /^(\d{1,5})(?:([.,])(\d{0,2}))?€?$/;

/** @param {string} texte */
function lireNote(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte).replace(/\f/g, '\n');
  const plat = sansAccent(t);
  const lus = entetesNote(plat).filter((e) => e.mois.length);
  const ent = lus.map((e) => e.m);
  const moisLus = [...new Set(lus.map((e) => e.mois.join(',')))];
  if (moisLus.length !== 1) return { forme: 'note', aProuver: ['en-tête « Frais <mois> <année> » non lu une seule fois'], total: null, lignes: [], mois: null, moisImprimes: [], entete: null, double: ent.length > 1, pos: 0 };
  const moisImprimes = lus[0].mois, mois = moisImprimes[0], dernierMois = moisImprimes[moisImprimes.length - 1];
  const debut = /** @type {number} */ (ent[0].index) + ent[0][0].length;
  const entete = t.slice(/** @type {number} */ (ent[0].index), debut).replace(/\s+/g, ' ').trim();
  let corrections = 0;
  // « 6 .10 » → « 6.10 » (montant corrigé)
  // lot 31c-2a bis : espace insécable (U+00A0, U+202F) compris (vu sur une vraie note .docx)
  const corps = t.slice(debut).replace(/(\d)[ \t\u00a0\u202f]+([.,]\d{1,2})(?!\d)/g, (m, a, b) => { corrections++; return `${a}${b}\u0001`; });
  const tokens = corps.split(/\s+/).filter(Boolean);
  /** @type {{ date: string | null, jour?: string | null, hors?: boolean, mots: string[], montants: { c: number, corrige: boolean }[], pos: number }[]} */ const segs = [];
  let avant = false, pos = debut;
  /** @type {string | null} */ let virement = null;
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    pos++;
    const marque = tk.includes('\u0001'), x = tk.replace(/\u0001/g, '');
    // lot 31c-2a bis : « Virement le jj/mm[/aa] » = date du remboursement imprimée, pas une dépense (gardée en texte)
    if (sansAccent(x) === 'virement' && sansAccent(tokens[i + 1] || '') === 'le' && DATE_T.test(tokens[i + 2] || '')) { virement = tokens[i + 2]; i += 2; pos += 2; continue; }
    const dm = DATE_T.exec(x);
    if (dm) {
      // relecture 1 (MOYEN 1) : année absente = celle de l'en-tête SEULEMENT pour une ligne d'un mois imprimé ; une date après les mois
      // imprimés est « hors période imprimée » (document à prouver). Lot 31c-2a bis : une date sans année hors des mois imprimés n'est
      // pas devinée : la ligne est gardée SANS date (jour et mois imprimés gardés en texte), jamais une année supposée.
      const jm = `${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
      const sansAn = !dm[3] && !moisImprimes.some((mo) => mo.slice(5) === jm.slice(0, 2));
      const an = dm[3] ? (dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : (moisImprimes.find((mo) => mo.slice(5) === jm.slice(0, 2)) || mois).slice(0, 4);
      const d = `${an}-${jm}`;
      if (sansAn) { segs.push({ date: null, jour: dateVraie(`${mois.slice(0, 4)}-${jm}`) ? x : null, mots: [], montants: [], pos }); continue; }
      const hors = dateVraie(d) && d.slice(0, 7) > dernierMois;
      segs.push({ date: dateVraie(d) && !hors ? d : null, hors, mots: [], montants: [], pos });
      continue;
    }
    const mm = MONTANT_T.exec(x);
    if (mm) {
      const dec = mm[3] === undefined ? '' : mm[3];
      const c = Number(mm[1]) * 100 + (dec.length === 2 ? Number(dec) : dec.length === 1 ? Number(dec) * 10 : 0);
      const corrige = marque || (mm[2] !== undefined && dec.length === 0);
      if (!segs.length) { avant = true; continue; }
      segs[segs.length - 1].montants.push({ c, corrige });
      continue;
    }
    if (x === '€') continue;
    if (segs.length) segs[segs.length - 1].mots.push(x);
  }
  if (avant) aProuver.push('montant imprimé hors d\'une ligne datée');
  if (!segs.length) aProuver.push('aucune ligne de dépense lue');
  /** @type {number | null} */ let total = null;
  const dernier = segs[segs.length - 1];
  if (dernier && dernier.montants.length === 2) total = /** @type {{ c: number }} */ (dernier.montants.pop()).c;
  else aProuver.push('total imprimé non lu (dernier montant de la note)');
  /** @type {{ date: string | null, jour?: string, montant: number, libelle: string, corrige: boolean, pos: number }[]} */ const lignes = [];
  for (const s of segs) {
    if (!s.date && s.jour) {
      if (s.montants.length !== 1) { aProuver.push(s.montants.length ? 'ligne avec plusieurs montants' : 'ligne sans montant'); continue; }
      lignes.push({ date: null, jour: s.jour, montant: s.montants[0].c, libelle: s.mots.join(' ').slice(0, 120), corrige: s.montants[0].corrige, pos: s.pos });
      continue;
    }
    if (!s.date) { aProuver.push(/** @type {any} */ (s).hors ? 'date d\'une ligne après la période imprimée' : 'date d\'une ligne illisible'); continue; }
    if (s.montants.length !== 1) { aProuver.push(s.montants.length ? 'ligne avec plusieurs montants' : 'ligne sans montant'); continue; }
    lignes.push({ date: s.date, montant: s.montants[0].c, libelle: s.mots.join(' ').slice(0, 120), corrige: s.montants[0].corrige, pos: s.pos });
  }
  const somme = lignes.reduce((a, l) => a + l.montant, 0);
  if (total !== null && lignes.length === segs.length && somme !== total) aProuver.push(lignes.some((l) => l.corrige) || corrections ? 'montant corrigé non confirmé : somme des lignes différente du total imprimé' : 'somme des lignes différente du total imprimé');
  return { forme: 'note', aProuver, total, lignes, mois, moisImprimes, entete, virement, pos: debut };
}

/** lecture d'un texte : relevé de km (texte de tableur) ou note de frais @param {string} texte */
export function lireNoteFrais(texte) {
  const t = String(texte || '');
  if (/^#date1904=[01]$/m.test(t)) return /Taux\s*\/\s*Km/i.test(t) ? lireReleveKm(t) : { forme: null, aProuver: ['forme non reconnue (tableur sans « Taux / Km »)'] };
  if (!t.trim()) return { forme: null, aProuver: ['texte vide'] };
  const n = lireNote(t);
  return n.entete === null && !n.double ? { forme: null, aProuver: ['forme non reconnue (ni relevé de km ni note de frais)'] } : n;
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsNoteFrais(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('note de frais : empreinte du fichier invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = /** @type {any} */ (lireNoteFrais(texte));
  /** @type {[string, any][]} */ const faits = [];
  const cle = (/** @type {number} */ p) => cleFait({ type: 'note-frais', sha: f.octetsSha, position: p, version: VERSION_NOTE_FRAIS });
  if (lu.forme === 'releve-km') {
    faits.push([cle(lu.pos), { ...(lu.total !== null ? { montant: lu.total } : {}), texte_sha: texteSha, champs: { etiquette: 'releve-km', taux_millieme: lu.taux, km_total: lu.kmTotal, ...(lu.totalMillieme !== null && lu.totalMillieme !== undefined ? { total_millieme: lu.totalMillieme } : {}) } }]);
    for (const x of lu.trajets) faits.push([cle(x.pos), { date: x.date, texte_sha: texteSha, champs: { etiquette: 'trajet', km: x.km } }]);
  } else if (lu.forme === 'note' && lu.entete) {
    faits.push([cle(lu.pos), { ...(lu.total !== null ? { montant: lu.total } : {}), periode_imprimee: lu.entete, texte_sha: texteSha, champs: { etiquette: 'note', ...(lu.virement ? { virement_imprime: lu.virement } : {}) } }]);
    for (const x of lu.lignes) faits.push([cle(x.pos), { ...(x.date ? { date: x.date } : {}), montant: x.montant, libelle_imprime: x.libelle, texte_sha: texteSha, champs: { etiquette: 'depense', corrige: x.corrige ? 1 : 0, ...(x.date ? {} : { jour_imprime: x.jour }) } }]);
  }
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_NOTE_FRAIS), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_NOTE_FRAIS, texte_sha: texteSha }]);
  const aProuver = [...new Set(lu.aProuver), ...(f.origine === 'ocr' ? ['texte OCR : note non prouvée (pièce à fournir : fichier texte)'] : [])];
  return { doc, faits, aProuver };
}

/**
 * Lecture tirée des faits (sans relire le fichier).
 * @param {[string, any][]} faits
 */
export function lectureNoteFrais(faits) {
  const km = faits.find(([, v]) => v.champs && v.champs.etiquette === 'releve-km');
  const note = faits.find(([, v]) => v.champs && v.champs.etiquette === 'note');
  if (km) {
    const trajets = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'trajet').map(([cle, v]) => ({ cle, date: v.date, km: v.champs.km })).sort((a, b) => a.date.localeCompare(b.date));
    return { forme: 'releve-km', du: null, au: null, mois: trajets.length ? trajets[0].date.slice(0, 7) : null, total: km[1].montant ?? null, taux: km[1].champs.taux_millieme, km: km[1].champs.km_total, lignes: trajets };
  }
  if (note) {
    const e = entetesNote(sansAccent(String(note[1].periode_imprimee || ''))).find((x) => x.mois.length);
    const moisImprimes = e ? e.mois : [];
    const lignes = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'depense').map(([cle, v]) => ({ cle, date: v.date ?? null, jour: v.champs.jour_imprime ?? null, montant: v.montant, libelle: v.libelle_imprime, corrige: v.champs.corrige === 1 })).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || a.cle.localeCompare(b.cle));
    return { forme: 'note', du: null, au: null, mois: moisImprimes[0] || null, moisImprimes, total: note[1].montant ?? null, lignes };
  }
  return { forme: null, du: null, au: null, mois: null, total: null, lignes: [] };
}
