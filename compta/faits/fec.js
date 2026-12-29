// Lot base 2 (21/12/2026, plan de la base v4, ordre des lots § 7.1) : le FEC du cabinet rangé en FAITS (api/_faits.js).
// Une ligne du FEC = un fait « fec » : valeurs IMPRIMÉES seulement (journal, n° d'écriture, date, compte, pièce, libellé,
// débit, crédit), source = position de la ligne (caractère) dans le texte décodé du fichier, empreinte de ce texte jointe.
// Le jeu « fec » de l'exercice porte ce que le robot CALCULE : totaux débit / crédit par compte, nombre de lignes, et le
// compteur bloquant « documents sans fait » (§ 7.7). Fonctions pures : aucune lecture réseau ici (api/_compta_faits_fec.js).
import { createHash } from 'node:crypto';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { createRequire } from 'node:module';

// même forme que les autres lectures de config (req('chemin littéral')) : le bundler de Vercel suit ce chemin ;
// en plus, config/lecteurs.json est listé dans includeFiles de api/compta.js (vercel.json) : le 1er passage en ligne ne le trouvait pas
const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_FEC = LECTEURS.fec;
// lot C1 (21/12/2026) : FEC d'une entité (CHELSY, FCI…) lu avec CompteLib et CompAuxNum/Lib (colonnes réglementaires facultatives
// ici), version à part : les faits et le jeu « fec » LMNP (fec-v1) ne changent pas.
export const VERSION_FEC_ENTITE = LECTEURS['fec-entite'];
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');

/** texte en UTF-8 s'il est valide, sinon Windows-1252 (export Windows du cabinet) ; jamais de caractère perdu en silence */
export function texteDesOctets(/** @type {Buffer} */ octets) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(octets).replace(/^\uFEFF/, ''); } catch { return new TextDecoder('windows-1252').decode(octets); }
}

const ENTETES = ['JournalCode', 'EcritureNum', 'EcritureDate', 'CompteNum', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit'];
// montant imprimé « 1234,56 » / « 1234.56 » / vide → centimes entiers ; tout autre texte = erreur (jamais un 0 inventé)
const centimes = (/** @type {string} */ s, /** @type {string} */ quoi) => {
  const t = String(s || '').replace(/\s/g, '');
  if (!t) return 0;
  if (!/^-?\d+([.,]\d{1,2})?$/.test(t)) throw new Error(`FEC : ${quoi} illisible`);
  const [e, d = ''] = t.replace('-', '').split(/[.,]/);
  return (t.startsWith('-') ? -1 : 1) * (Number(e) * 100 + Number((d + '00').slice(0, 2)));
};
const dateIso = (/** @type {string} */ d) => (/^\d{8}$/.test(String(d)) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null);

/**
 * Faits du FEC : une paire [clé, valeur] par ligne d'écriture, plus la paire du document.
 * @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f @param {{ version?: string }} [o]
 */
export function faitsDuFec(f, { version = VERSION_FEC } = {}) {
  const complet = version !== VERSION_FEC;
  const docSha = sha(f.octets), texte = texteDesOctets(f.octets), texteSha = sha(texte);
  const lignes = [];
  let pos = 0;
  for (const brut of texte.split('\n')) { lignes.push({ pos, l: brut.replace(/\r$/, '') }); pos += brut.length + 1; }
  const tete = (lignes.shift() || { l: '' }).l.split('\t');
  const i = Object.fromEntries([...ENTETES, 'CompteLib', 'CompAuxNum', 'CompAuxLib'].map((n) => [n, tete.indexOf(n)]));
  const manque = ENTETES.filter((n) => i[n] < 0);
  if (manque.length) throw new Error(`FEC : en-têtes normés absents (${manque.join(', ')})`);
  /** @type {[string, any][]} */ const faits = [];
  for (const { pos: o, l } of lignes) {
    if (!l.trim()) continue;
    const c = l.split('\t');
    // relecture lot 2 : ligne coupée (moins de colonnes que l'en-tête) ou sans aucun montant imprimé = erreur, jamais un 0
    if (c.length !== tete.length) throw new Error('FEC : ligne coupée ou décalée (nombre de colonnes différent de l\'en-tête)');
    if (!String(c[i.Debit] || '').trim() && !String(c[i.Credit] || '').trim()) throw new Error('FEC : ligne sans débit ni crédit imprimé');
    const debit = centimes(c[i.Debit], 'débit'), credit = centimes(c[i.Credit], 'crédit');
    const date = dateIso(c[i.EcritureDate]);
    if (!date) throw new Error('FEC : date d\'écriture illisible');
    const lu = (/** @type {number} */ k) => (k >= 0 && String(c[k] || '').trim() ? String(c[k]).trim() : null);
    const plus = complet ? { compte_lib: lu(i.CompteLib), aux_num: lu(i.CompAuxNum), aux_lib: lu(i.CompAuxLib) } : {};
    faits.push([cleFait({ type: 'fec', sha: docSha, position: o, version }), {
      journal_fec: c[i.JournalCode] || null, date, compte_fec: c[i.CompteNum] || null, reference: c[i.PieceRef] || null,
      libelle_imprime: c[i.EcritureLib] || null, montant: debit || credit, sens_fec: debit ? 'D' : credit ? 'C' : null,
      champs: { ecriture_num: c[i.EcritureNum] || null, piece_date: c[i.PieceDate] || null, debit, credit, ...plus }, texte_sha: texteSha
    }]);
  }
  const doc = [cleDoc(docSha, version), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: version, texte_sha: texteSha }];
  return { doc: /** @type {[string, any]} */ (doc), faits };
}

/**
 * Jeu « fec » de l'exercice : totaux par compte calculés depuis les faits (jamais depuis un rapport), et fin du passage.
 * @param {number} an @param {[string, any]} doc @param {[string, any][]} faits @param {{ id: string, modifie?: string | null }} fichier @param {Date} maintenant @param {{ mot?: string, version?: string }} [o]
 */
export function jeuDuFec(an, doc, faits, fichier, maintenant, { mot = 'fec', version = VERSION_FEC } = {}) {
  /** @type {Record<string, { debit: number, credit: number, lignes: number, lib?: string }>} */ const totaux = {};
  for (const [, v] of faits) {
    const t = totaux[v.compte_fec] || (totaux[v.compte_fec] = { debit: 0, credit: 0, lignes: 0 });
    t.debit += v.champs.debit; t.credit += v.champs.credit; t.lignes++;
    if (version !== VERSION_FEC && v.champs.compte_lib && !t.lib) t.lib = v.champs.compte_lib;
  }
  const contenu = {
    regle: 'totaux débit et crédit par compte = somme des lignes du FEC rangées en faits « fec »',
    version_code: version, doc: doc[0], fichier: { id: fichier.id, modifie: fichier.modifie || null },
    lignes: faits.length, totaux, docs_sans_fait: faits.length ? 0 : 1
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(mot, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(mot, an, maintenant), { jeu: jeu[0], version_code: version, lignes: faits.length }]);
  return { jeu, fin };
}

// Lot fec-libelles-lmnp-4 : CompteLib du FEC de la location meublée, lu une fois par contenu, dans un jeu à part « fec-libelles » (le jeu
// « fec » fec-v1 et ses faits ne changent pas). Deux libellés différents pour un compte (comparés sans les espaces de bord) = null.
export const VERSION_FEC_LIBELLES = LECTEURS['fec-libelles'];
export const MOT_FEC_LIBELLES = 'fec-libelles';

/** libellés par compte, lus dans le texte du FEC @param {Buffer} octets @returns {{ libelles: Record<string, string | null>, sans_libelle: number }} */
export function libellesDuFec(octets) {
  const lignes = texteDesOctets(octets).split('\n').map((l) => l.replace(/\r$/, ''));
  const tete = (lignes.shift() || '').split('\t'), ic = tete.indexOf('CompteNum'), il = tete.indexOf('CompteLib');
  const manque = ENTETES.filter((n) => !tete.includes(n));
  if (manque.length) throw new Error(`FEC : en-têtes normés absents (${manque.join(', ')})`);
  /** @type {Map<string, Set<string>>} */ const m = new Map();
  for (const l of lignes) {
    if (!l.trim()) continue;
    const c = l.split('\t'), n = String(c[ic] || '').trim();
    if (!/^\d{3,}$/.test(n)) continue; // compte non numérique : jamais un libellé de forme
    const s = m.get(n) || new Set(), lib = il >= 0 ? String(c[il] || '').trim() : '';
    if (lib) s.add(lib);
    m.set(n, s);
  }
  /** @type {Record<string, string | null>} */ const libelles = {};
  let sans = 0;
  for (const [n, s] of [...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) { if (!s.size) sans++; else libelles[n] = s.size === 1 ? [...s][0] : null; }
  return { libelles, sans_libelle: sans };
}

/** jeu « fec-libelles » lié au doc fec-v1 du même contenu @param {number} an @param {string} doc @param {{ libelles: Record<string, string | null>, sans_libelle: number }} l @param {{ id: string, modifie?: string | null }} fichier @param {Date} maintenant */
export function jeuLibellesFec(an, doc, l, fichier, maintenant) {
  const contenu = { regle: 'CompteLib par compte lu dans le FEC du cabinet ; deux libellés différents = null', version_code: VERSION_FEC_LIBELLES, doc, fichier: { id: fichier.id, modifie: fichier.modifie || null }, libelles: l.libelles, sans_libelle: l.sans_libelle };
  const jeu = /** @type {[string, any]} */ ([cleJeu(MOT_FEC_LIBELLES, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(MOT_FEC_LIBELLES, an, maintenant), { jeu: jeu[0], version_code: VERSION_FEC_LIBELLES, comptes: Object.keys(l.libelles).length }]);
  return { jeu, fin };
}

/** jeu « fec-libelles » bien formé, sinon null @param {any} v */
export function libellesLisibles(v) {
  if (!v || typeof v !== 'object' || v.version_code !== VERSION_FEC_LIBELLES || typeof v.doc !== 'string' || !v.doc || !Number.isInteger(v.sans_libelle) || v.sans_libelle < 0) return null;
  const l = v.libelles;
  if (!l || typeof l !== 'object' || Array.isArray(l)) return null;
  return Object.entries(l).every(([k, x]) => /^\d{3,}$/.test(k) && (x === null || (typeof x === 'string' && x.trim() !== ''))) ? /** @type {Record<string, string | null>} */ (l) : null;
}

const NOM_FEC = /(?<!\d)(\d{9})FEC(\d{8})(?!\d)/gi;
/** clé de contrôle d'un SIREN (Luhn) ; neuf zéros refusés */
const sirenJuste = (/** @type {string} */ s) => !/^0+$/.test(s) && [...s].reduce((t, c, i) => { const x = Number(c) * (i % 2 ? 2 : 1); return t + (x > 9 ? x - 9 : x); }, 0) % 10 === 0;
/**
 * Lot siren-fec-1 : SIREN imprimé dans le nom des FEC rangés, « <SIREN>FEC<clôture AAAAMMJJ> » (LPF, art. A. 47 A-1 ; exercice civil). Tous les
 * noms lus, et la config si elle le donne, doivent être d'accord ; sinon aucun. Rien n'est ignoré sans le dire (`dits` : codes seulement).
 * @param {{ an: number, doc?: string, nom?: any, perdu?: boolean }[]} fecs @param {string | null | undefined} config
 * @returns {{ siren: string | null, docs: string[], dits: string[] }} docs : fiches qui portent le numéro
 */
export function sirenDesFec(fecs, config) {
  const dits = new Set(), lus = /** @type {{ siren: string, doc: string }[]} */ ([]);
  for (const f of fecs) {
    if (f.perdu) { dits.add('siren-fec-perdu'); continue; }
    if (typeof f.nom !== 'string' || !f.nom) { dits.add('siren-fiche-absente'); continue; }
    const m = [...f.nom.matchAll(NOM_FEC)];
    if (m.length === 1 && m[0][2] === `${f.an}1231` && sirenJuste(m[0][1])) lus.push({ siren: m[0][1], doc: String(f.doc) });
    else if (/\dFEC\d/i.test(f.nom)) dits.add('siren-nom-illisible');
  }
  const tous = new Set([...lus.map((x) => x.siren), ...(config ? [String(config)] : [])]);
  if (tous.size > 1) return { siren: null, docs: [], dits: [...dits, 'siren-discordant'] };
  if (lus.length === 1 && !config) dits.add('siren-un-seul-nom');
  return { siren: [...tous][0] ?? null, docs: lus.map((x) => x.doc), dits: [...dits] };
}
