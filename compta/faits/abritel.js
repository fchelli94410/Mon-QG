// Lot base 3 (21/12/2026, plan de la base v4) : export « Revenus » Abritel rangé en FAITS (api/_faits.js).
// Une ligne de l'export = un fait « abritel » : valeurs IMPRIMÉES (n° de propriété, n° de réservation, statut, dates, montants,
// devise), source = position de la ligne dans le texte décodé, empreinte du texte jointe. Les noms des voyageurs et l'adresse
// ne sont JAMAIS gardés (inutiles au calcul). Le jeu « abritel » de l'exercice porte ce que le robot CALCULE : bien (n° de
// propriété → bien, config/intermediaires.json), exercice (date de paiement, config abritel.annee), dédoublonnage des exports
// cumulés (§ 7.3 : une ligne par réservation + date de paiement + montant, prise dans le document le plus récent), totaux par
// bien, vue à plat triable (§ 7.5) et comparaison au FEC (faits « fec » du jeu actif). Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { montant, dateLongue } from '../preuves/pieces.js';
import { texteDesOctets } from './fec.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_ABRITEL = LECTEURS.abritel;
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');

/** CSV (« ; », guillemets) avec la position de début de chaque ligne dans le texte ; ligne vide ignorée */
export function lignesCsv(/** @type {string} */ texte, sep = ';') {
  /** @type {{ pos: number, cells: string[] }[]} */ const out = [];
  let cel = '', ligne = /** @type {string[]} */ ([]), q = false, debut = 0;
  const fin = (/** @type {number} */ i) => { ligne.push(cel); if (ligne.some((c) => c !== '')) out.push({ pos: debut, cells: ligne }); ligne = []; cel = ''; debut = i + 1; };
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (q) { if (c === '"' && texte[i + 1] === '"') { cel += '"'; i++; } else if (c === '"') q = false; else cel += c; continue; }
    if (c === '"') q = true; else if (c === sep) { ligne.push(cel); cel = ''; } else if (c === '\n') fin(i); else if (c !== '\r') cel += c;
  }
  if (q) throw new Error('CSV : guillemet non fermé');
  if (cel || ligne.length) fin(texte.length);
  return out;
}

const COLONNES = { propriete: 'N° de propriété', reservation: 'N° de réservation', statut: 'Statut de réservation', arrivee: 'Arrivée', depart: 'Départ', nuitees: 'Nuitées', paiement_le: 'Date de paiement', brut: 'Montant brut de la réservation', deductions: 'Déductions', paiement: 'Montant du paiement', devise: 'Devise de paiement' };
const centimes = (/** @type {string} */ s, /** @type {string} */ quoi) => { const m = montant(s); if (m == null || !Number.isInteger(m)) throw new Error(`Abritel : ${quoi} illisible`); return m; };

/** @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f */
export function faitsAbritel(f) {
  const docSha = sha(f.octets), texte = texteDesOctets(f.octets), texteSha = sha(texte);
  const lignes = lignesCsv(texte);
  const tete = (lignes.shift() || { cells: [] }).cells.map((x) => x.replace(/^\uFEFF/, ''));
  const i = Object.fromEntries(Object.entries(COLONNES).map(([k, n]) => [k, tete.indexOf(n)]));
  const manque = Object.entries(i).filter(([, x]) => x < 0).map(([k]) => COLONNES[/** @type {keyof typeof COLONNES} */ (k)]);
  if (manque.length) throw new Error(`Abritel : colonnes absentes (${manque.join(', ')})`);
  /** @type {[string, any][]} */ const faits = [];
  for (const { pos, cells: c } of lignes) {
    if (c.length !== tete.length) throw new Error('Abritel : ligne coupée ou décalée (nombre de colonnes différent de l\'en-tête)');
    const date = dateLongue(c[i.paiement_le]);
    if (!date) throw new Error('Abritel : date de paiement illisible');
    const brut = centimes(c[i.brut], 'montant brut'), deductions = centimes(c[i.deductions], 'déductions'), paiement = centimes(c[i.paiement], 'montant du paiement');
    faits.push([cleFait({ type: 'abritel', sha: docSha, position: pos, version: VERSION_ABRITEL }), {
      date, reference: c[i.reservation] || null, montant: paiement, devise: c[i.devise] || null,
      champs: { propriete: c[i.propriete] || null, statut: c[i.statut] || null, arrivee: c[i.arrivee] || null, depart: c[i.depart] || null, nuitees: c[i.nuitees] || null, paiement_imprime: c[i.paiement_le] || null, brut, deductions, paiement },
      texte_sha: texteSha
    }]);
  }
  const doc = /** @type {[string, any]} */ ([cleDoc(docSha, VERSION_ABRITEL), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: VERSION_ABRITEL, texte_sha: texteSha }]);
  return { doc, faits };
}

/**
 * Jeu « abritel » de l'exercice, depuis les faits de chaque export (le plus récent d'abord pour le dédoublonnage) et les faits
 * « fec » du jeu actif. Règles lues dans config : proprietes (n° → bien), annee (« paiement »), fec.totaux (comptes, sens, libellé).
 * @param {number} an @param {{ doc: string, modifie: string | null, id: string, faits: [string, any][] }[]} exports
 * @param {any} source config/intermediaires.json › sources[abritel] @param {{ fec: [string, any][] | null, jeuFec: string | null }} fec
 * @param {Date} maintenant
 */
export function jeuAbritel(an, exports, source, fec, maintenant) {
  if (source.annee !== 'paiement') throw new Error('Abritel : règle d\'année absente de la configuration (annee = « paiement »)');
  const recents = [...exports].sort((a, b) => String(b.modifie || '').localeCompare(String(a.modifie || '')) || a.doc.localeCompare(b.doc));
  const vus = new Set(), lignes = [], doublons = [], aProuver = [];
  for (const e of recents) for (const [cle, v] of e.faits) {
    if (!String(v.date).startsWith(`${an}-`)) continue;
    const k = `${v.reference}|${v.date}|${v.champs.paiement}`;
    if (vus.has(k)) { doublons.push(cle); continue; }
    vus.add(k);
    const bien = source.proprietes?.[v.champs.propriete] || null;
    if (!bien) { aProuver.push({ fait: cle, raison: 'propriété inconnue de la configuration' }); continue; }
    if (v.champs.brut - v.champs.deductions !== v.champs.paiement) { aProuver.push({ fait: cle, raison: 'brut − déductions ≠ paiement' }); continue; }
    lignes.push({ fait: cle, bien, mois: v.date.slice(0, 7), date: v.date, reservation: v.reference, brut: v.champs.brut, frais: v.champs.deductions, paiement: v.champs.paiement });
  }
  lignes.sort((a, b) => a.date.localeCompare(b.date) || a.fait.localeCompare(b.fait));
  /** @type {Record<string, { brut: number, frais: number, paiement: number, lignes: number }>} */ const parBien = {};
  for (const l of lignes) { const t = parBien[l.bien] || (parBien[l.bien] = { brut: 0, frais: 0, paiement: 0, lignes: 0 }); t.brut += l.brut; t.frais += l.frais; t.paiement += l.paiement; t.lignes++; }
  /** @type {Record<string, { export: number, fec: number | null, ecart: number | null }>} */ const comparaison = {};
  for (const [cleTotal, g] of Object.entries(/** @type {Record<string, any>} */ (source.fec?.totaux || {}))) {
    const [genre, bien] = cleTotal.split(':');
    const lu = parBien[bien] ? (genre === 'brut' ? parBien[bien].brut : parBien[bien].frais) : 0;
    let total = null;
    if (fec.fec) {
      const re = new RegExp(g.libelle ?? source.fec.libelle ?? '', 'i');
      total = 0;
      for (const [, v] of fec.fec) if (g.comptes.includes(v.compte_fec) && re.test(v.libelle_imprime || '')) total += g.sens === 'credit' ? v.champs.credit - v.champs.debit : v.champs.debit - v.champs.credit;
    }
    comparaison[cleTotal] = { export: lu, fec: total, ecart: total === null ? null : lu - total };
  }
  const contenu = {
    regle: 'ligne Abritel dans l\'exercice de sa date de paiement ; bien = n° de propriété (config) ; une ligne par réservation + date + montant payé, document le plus récent ; brut et frais (déductions) par bien ; comparaison aux faits « fec » du jeu actif (comptes et libellé de config)',
    version_code: VERSION_ABRITEL, docs: recents.map((e) => ({ doc: e.doc, id: e.id, modifie: e.modifie })), jeu_fec: fec.jeuFec,
    lignes, par_bien: parBien, comparaison, doublons: doublons.length, a_prouver: aProuver, docs_sans_fait: exports.filter((e) => !e.faits.length).length
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('abritel', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('abritel', an, maintenant), { jeu: jeu[0], version_code: VERSION_ABRITEL, lignes: lignes.length }]);
  return { jeu, fin };
}
