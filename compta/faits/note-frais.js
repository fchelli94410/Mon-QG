// Lot FCI-31c-2a (21/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-31c2.md v2 relu « pro ») : note de frais et relevé de
// kilomètres d'une entité (dossier FRAIS <an>) lus une fois et rangés en FAITS (api/_faits.js). Deux formes reconnues par leurs mots
// imprimés, sinon « forme non reconnue » (à prouver) ; valeurs IMPRIMÉES seulement, montants en centimes entiers :
// - relevé de km (tableur, texte de compta/faits/texte-office.js) : ligne d'en-tête « Date », « Kms », « TOTAL » ; cellule « Taux / Km »
//   et son taux (millièmes d'euro, 3 décimales au plus) ; ligne « TOTAL » sous l'en-tête (total imprimé) ; une ligne par jour avec
//   des km (date = numéro de série du tableur, système 1900 ou 1904 lu dans le classeur). Faits : 1 « releve-km » (montant = total,
//   champs taux_millieme, km_total) + 1 « trajet » par ligne (date, champs km). Contrôles : km entiers ; dates d'un seul mois ;
//   Σ km × taux = total au centime (aucun arrondi ligne par ligne : le taux s'applique au total des km).
// - note de frais (texte d'un .doc, .docx ou PDF) : en-tête « Frais [FCI] mm/aaaa » ou « Frais <mois> <aaaa> » (une seule fois) ;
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
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const sansAccent = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dateVraie = (/** @type {string} */ d) => { if (!/^\d{4}-\d\d-\d\d$/.test(d)) return false; const t = Date.parse(`${d}T12:00:00Z`); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };

/** cellules « REF=valeur » d'un texte de tableur → lignes { n, cells: Map(colonne → valeur) } */
function lignesTableur(/** @type {string} */ texte) {
  const rows = [];
  for (const l of texte.split('\n')) {
    if (l.startsWith('#')) continue;
    /** @type {Map<string, string>} */ const cells = new Map();
    let n = null;
    for (const c of l.split('\t')) {
      const m = /^([A-Z]+)(\d+)=(.*)$/.exec(c);
      if (!m) continue;
      n = Number(m[2]); cells.set(m[1], m[3].trim());
    }
    if (n !== null) rows.push({ n, cells });
  }
  return rows;
}
/** numéro de série d'une date de tableur → ISO (null si illisible) */
const serieIso = (/** @type {string} */ v, /** @type {number} */ d1904) => {
  if (!/^\d{4,5}$/.test(v)) return null;
  const base = d1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(base + Number(v) * 864e5).toISOString().slice(0, 10);
};
/** nombre de tableur (« 542.64 », « 542.6400000001 ») → centimes exacts, sinon null */
const centimesTableur = (/** @type {string} */ v) => {
  if (!/^-?\d+(\.\d+)?(E-?\d+)?$/i.test(v)) return null;
  const n = Number(v) * 100, c = Math.round(n);
  return Math.abs(n - c) < 1e-6 ? c : null;
};

/** @param {string} texte */
function lireReleveKm(texte) {
  /** @type {string[]} */ const aProuver = [];
  const d1904 = /^#date1904=1$/m.test(texte) ? 1 : 0;
  const rows = lignesTableur(texte);
  const vals = (/** @type {any} */ r) => [...r.cells.entries()];
  const ent = rows.findIndex((r) => { const v = [...r.cells.values()]; return v.includes('Date') && v.includes('Kms') && v.some((x) => /^TOTAL$/.test(x)); });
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
  /** @type {number | null} */ let total = null;
  if (lTot.length !== 1) aProuver.push('ligne « TOTAL » non lue une seule fois');
  else {
    total = centimesTableur(String(lTot[0].cells.get(colTotal) || ''));
    if (total === null) aProuver.push('total imprimé illisible ou pas au centime');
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
  if (taux !== null && total !== null && (kmTotal * taux % 10 !== 0 || kmTotal * taux / 10 !== total)) aProuver.push('total imprimé différent de km × taux');
  return { forme: 'releve-km', aProuver, total, taux, kmTotal, trajets, mois: trajets.length ? trajets[0].date.slice(0, 7) : null, pos: rows[ent].n };
}

const DATE_T = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/;
const MONTANT_T = /^(\d{1,5})(?:([.,])(\d{0,2}))?€?$/;

/** @param {string} texte */
function lireNote(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte).replace(/\f/g, '\n');
  const plat = sansAccent(t);
  const ent = [...plat.matchAll(new RegExp(`\\bfrais\\s+(?:[a-z]{2,12}\\s+)?(?:(\\d{2})\\/(\\d{4})|(${MOIS.join('|')})\\s+(\\d{4}))\\b`, 'g'))];
  const moisDe = (/** @type {RegExpMatchArray} */ m) => (m[1] ? `${m[2]}-${m[1]}` : `${m[4]}-${String(MOIS.indexOf(/** @type {string} */ (m[3])) + 1).padStart(2, '0')}`);
  const moisLus = [...new Set(ent.map(moisDe))];
  if (moisLus.length !== 1) return { forme: 'note', aProuver: ['en-tête « Frais <mois> <année> » non lu une seule fois'], total: null, lignes: [], mois: null, entete: null, double: ent.length > 1, pos: 0 };
  const mois = moisLus[0], debut = /** @type {number} */ (ent[0].index) + ent[0][0].length;
  const entete = t.slice(/** @type {number} */ (ent[0].index), debut).replace(/\s+/g, ' ').trim();
  let corrections = 0;
  // « 6 .10 » → « 6.10 » (montant corrigé)
  const corps = t.slice(debut).replace(/(\d)[ \t]+([.,]\d{1,2})(?!\d)/g, (m, a, b) => { corrections++; return `${a}${b}\u0001`; });
  const tokens = corps.split(/\s+/).filter(Boolean);
  /** @type {{ date: string | null, hors?: boolean, mots: string[], montants: { c: number, corrige: boolean }[], pos: number }[]} */ const segs = [];
  let avant = false, pos = debut;
  for (const tk of tokens) {
    pos++;
    const marque = tk.includes('\u0001'), x = tk.replace(/\u0001/g, '');
    const dm = DATE_T.exec(x);
    if (dm) {
      // relecture 1 (MOYEN 1) : année absente = celle de l'en-tête SEULEMENT pour une ligne du mois imprimé ; une date après le mois
      // imprimé, ou sans année hors de ce mois, n'est pas devinée (ligne « hors période imprimée », document à prouver)
      const an = dm[3] ? (dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : mois.slice(0, 4);
      const d = `${an}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
      const hors = dateVraie(d) && ((!dm[3] && d.slice(0, 7) !== mois) || d.slice(0, 7) > mois);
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
  /** @type {{ date: string, montant: number, libelle: string, corrige: boolean, pos: number }[]} */ const lignes = [];
  for (const s of segs) {
    if (!s.date) { aProuver.push(/** @type {any} */ (s).hors ? 'date d\'une ligne hors de la période imprimée (après le mois, ou sans année hors du mois)' : 'date d\'une ligne illisible'); continue; }
    if (s.montants.length !== 1) { aProuver.push(s.montants.length ? 'ligne avec plusieurs montants' : 'ligne sans montant'); continue; }
    lignes.push({ date: s.date, montant: s.montants[0].c, libelle: s.mots.join(' ').slice(0, 120), corrige: s.montants[0].corrige, pos: s.pos });
  }
  const somme = lignes.reduce((a, l) => a + l.montant, 0);
  if (total !== null && lignes.length === segs.length && somme !== total) aProuver.push(lignes.some((l) => l.corrige) || corrections ? 'montant corrigé non confirmé : somme des lignes différente du total imprimé' : 'somme des lignes différente du total imprimé');
  return { forme: 'note', aProuver, total, lignes, mois, entete, pos: debut };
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
    faits.push([cle(lu.pos), { ...(lu.total !== null ? { montant: lu.total } : {}), texte_sha: texteSha, champs: { etiquette: 'releve-km', taux_millieme: lu.taux, km_total: lu.kmTotal } }]);
    for (const x of lu.trajets) faits.push([cle(x.pos), { date: x.date, texte_sha: texteSha, champs: { etiquette: 'trajet', km: x.km } }]);
  } else if (lu.forme === 'note' && lu.entete) {
    faits.push([cle(lu.pos), { ...(lu.total !== null ? { montant: lu.total } : {}), periode_imprimee: lu.entete, texte_sha: texteSha, champs: { etiquette: 'note' } }]);
    for (const x of lu.lignes) faits.push([cle(x.pos), { date: x.date, montant: x.montant, libelle_imprime: x.libelle, texte_sha: texteSha, champs: { etiquette: 'depense', corrige: x.corrige ? 1 : 0 } }]);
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
    const p = sansAccent(String(note[1].periode_imprimee || ''));
    const m = /(\d{2})\/(\d{4})/.exec(p) || null, w = new RegExp(`(${MOIS.join('|')})\\s+(\\d{4})`).exec(p);
    const mois = m ? `${m[2]}-${m[1]}` : w ? `${w[2]}-${String(MOIS.indexOf(w[1]) + 1).padStart(2, '0')}` : null;
    const lignes = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'depense').map(([cle, v]) => ({ cle, date: v.date, montant: v.montant, libelle: v.libelle_imprime, corrige: v.champs.corrige === 1 })).sort((a, b) => a.date.localeCompare(b.date));
    return { forme: 'note', du: null, au: null, mois, total: note[1].montant ?? null, lignes };
  }
  return { forme: null, du: null, au: null, mois: null, total: null, lignes: [] };
}
