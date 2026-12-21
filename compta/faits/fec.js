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
