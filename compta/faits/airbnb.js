// Lot base 3g (21/12/2026, plan de la base v4) : export Airbnb « Montant payé » (CSV « , », toutes dates) rangé en FAITS
// (api/_faits.js), même chemin que l'export Abritel (compta/faits/abritel.js, api/_compta_faits_plateformes.js).
// Une ligne de l'export = un fait « airbnb » : valeurs IMPRIMÉES (type, code de confirmation, statut, dates, nuits, titre de
// l'annonce, devise, versé, revenus bruts, frais de service), source = position de la ligne dans le texte décodé, empreinte du
// texte jointe. Le voyageur, son numéro, les « Détails » du versement (e-mail, compte) et la référence ne sont JAMAIS gardés.
// Une date ou un montant illisible est gardé vide avec la mention « illisible » (jamais 0 ni une date devinée).
// Le jeu « airbnb » de l'exercice porte ce que le robot CALCULE : bien (titre de l'annonce → motif de config annonces), exercice
// (config annee = « fin » : date de fin du séjour, BOI-BIC-BASE-20-10, comme le juge de l'étape 3), totaux brut et frais par
// bien, versements de l'exercice, comparaison aux faits « fec » du jeu actif. Export cumulé : seul le plus récent compte.
// Relecture du lot 3g : la date de l'export retenu est lue dans son nom (motif « date_export » de la config, groupe 1 =
// AAAA-MM-JJ) ; illisible, ou au plus tard le 31/12 de l'exercice (séjours finis après l'export absents) = « à prouver ».
// Frais de service : case vide = null, jamais 0. Lot base 3h : liste FERMÉE des types de ligne (config « types », lus sur le
// vrai export) avec frais attendus ou non ; type inconnu (vide, autre casse, nouveau libellé), frais absents d'un type qui les
// imprime ou présents sur un type qui n'en a pas = « à prouver ». « Payout » à date vide ou illisible = « à prouver ».
// Forme des faits inchangée (airbnb-v1) : seul le jeu change.
// Fonctions pures.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { masquerTexte } from '../../api/_secret.js';
import { montant, dateUs } from '../preuves/pieces.js';
import { texteDesOctets } from './fec.js';
import { lignesCsv } from './abritel.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_AIRBNB = LECTEURS.airbnb;
const sha = (/** @type {string | Buffer} */ x) => createHash('sha256').update(x).digest('hex');

const COLONNES = { date: 'Date', type: 'Type', code: 'Code de confirmation', statut: 'Statut de la réservation', debut: 'Date de début', fin: 'Date de fin', nuits: 'Nuits', annonce: 'Logement', devise: 'Devise', verse: 'Versé', frais: 'Frais de service', brut: 'Revenus bruts' };
export const PAYOUT = 'Payout';
// Lot A-3a (21/12/2026, action 55) : colonnes FACULTATIVES gardées telles qu'imprimées (version airbnb-v2) : taxes de séjour
// (« Taxes reversées par Airbnb », ou « Taxes de séjour » d'une autre forme de l'export) et « Montant » (ce qui revient à
// l'utilisateur pour la ligne). Colonne absente = champ absent ; case vide = null ; colonnes_taxe = taxes présentes dans l'en-tête.
// Illisible = null + « taxe_illisible » (relecture du 21/12), jamais « illisible » : brut, frais, nuits et jeu identiques à v1.
export const TAXES_AIRBNB = { taxes_reversees: 'Taxes reversées par Airbnb', taxes_sejour: 'Taxes de séjour' };
/** Lot 31 : bien de l'annonce = le seul motif de config (annonces : bien → motif) reconnu dans le titre imprimé, sinon null ;
 * même règle pour le jeu « airbnb » et le jeu « nuits » @param {Record<string, string>} annonces @param {string | null} titre */
export const bienDeAnnonce = (annonces, titre) => { const b = Object.entries(annonces || {}).filter(([, re]) => new RegExp(re, 'i').test(String(titre || ''))).map(([x]) => x); return b.length === 1 ? b[0] : null; };
const dateReelle = (/** @type {string} */ d) => { const t = Date.parse(`${d}T00:00:00Z`); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d; };

/** @param {{ octets: Buffer, nom: string, id: string, modifie?: string | null }} f */
export function faitsAirbnb(f) {
  const docSha = sha(f.octets), texte = texteDesOctets(f.octets), texteSha = sha(texte);
  const lignes = lignesCsv(texte, ',');
  const tete = (lignes.shift() || { cells: [] }).cells.map((x) => x.replace(/^\uFEFF/, '').trim());
  const i = Object.fromEntries(Object.entries(COLONNES).map(([k, n]) => [k, tete.indexOf(n)]));
  const manque = Object.entries(i).filter(([, x]) => x < 0).map(([k]) => COLONNES[/** @type {keyof typeof COLONNES} */ (k)]);
  if (manque.length) throw new Error(`Airbnb : colonnes absentes (${manque.join(', ')})`);
  const iMontant = tete.indexOf('Montant');
  const taxes = Object.entries(TAXES_AIRBNB).map(([k, n]) => /** @type {[string, number]} */ ([k, tete.indexOf(n)])).filter(([, j]) => j >= 0).sort(([a], [b]) => (a < b ? -1 : 1));
  /** @type {[string, any][]} */ const faits = [];
  for (const { pos, cells: c } of lignes) {
    if (c.length !== tete.length) throw new Error('Airbnb : ligne coupée ou décalée (nombre de colonnes différent de l\'en-tête)');
    const txt = (/** @type {string} */ k) => String(c[i[k]] ?? '').trim();
    /** @type {string[]} */ const illisibles = [];
    // date imprimée (mois/jour/année) : vide = null ; présente mais illisible = null + « illisible »
    const date = (/** @type {string} */ k) => { if (!txt(k)) return null; const d = dateUs(txt(k)); if (!d || !dateReelle(d)) { illisibles.push(k); return null; } return d; };
    // montant imprimé : vide = null (absent) ; illisible = null + « illisible »
    const cts = (/** @type {string} */ k) => { if (!txt(k)) return null; const v = montant(txt(k)); if (v == null || !Number.isInteger(v)) { illisibles.push(k); return null; } return v; };
    const type = txt('type');
    /** @type {any} */ const champs = { type: type || null, statut: txt('statut') || null, debut: date('debut'), fin: date('fin'), nuits: txt('nuits') || null, date_imprimee: txt('date') || null };
    const d = date('date');
    if (type === PAYOUT) champs.verse = cts('verse');
    else {
      champs.revenus_bruts = cts('brut'); champs.frais_service = cts('frais');
      // colonne facultative : vide = null ; illisible = null + « taxe_illisible » (jamais 0 ; la ligne reste lue)
      /** @type {string[]} */ const taxeIll = [];
      const opt = (/** @type {number} */ j, /** @type {string} */ k) => { const t = String(c[j] ?? '').trim(); if (!t) return null; const x = montant(t); if (x == null || !Number.isInteger(x)) { taxeIll.push(k); return null; } return x; };
      if (iMontant >= 0) champs.montant_ligne = opt(iMontant, 'montant_ligne');
      for (const [k, j] of taxes) champs[k] = opt(j, k);
      champs.colonnes_taxe = taxes.map(([k]) => k).join(',');
      if (taxeIll.length) champs.taxe_illisible = taxeIll.join(',');
    }
    if (illisibles.length) champs.illisible = illisibles.join(',');
    /** @type {any} */ const v = { date: d, devise: txt('devise') || null, champs, texte_sha: texteSha };
    if (type === PAYOUT) v.montant = champs.verse;
    else { v.montant = champs.revenus_bruts; v.reference = txt('code') || null; v.libelle_imprime = txt('annonce') ? masquerTexte(txt('annonce')).texte : null; }
    faits.push([cleFait({ type: 'airbnb', sha: docSha, position: pos, version: VERSION_AIRBNB }), v]);
  }
  const doc = /** @type {[string, any]} */ ([cleDoc(docSha, VERSION_AIRBNB), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: null, origine: 'tableur', version_code: VERSION_AIRBNB, texte_sha: texteSha }]);
  return { doc, faits };
}

/**
 * Jeu « airbnb » de l'exercice. Règles lues dans config : annonces (bien → motif du titre), annee (« fin »), devise, fec.totaux.
 * @param {number} an @param {{ doc: string, modifie: string | null, id: string, nom?: string, faits: [string, any][], courant?: boolean }[]} exports
 * @param {any} source config/intermediaires.json › sources[airbnb] @param {{ fec: [string, any][] | null, jeuFec: string | null }} fec
 * @param {Date} maintenant
 */
export function jeuAirbnb(an, exports, source, fec, maintenant) {
  if (source.annee !== 'fin') throw new Error('Airbnb : règle d\'année absente de la configuration (annee = « fin »)');
  if (!source.date_export) throw new Error('Airbnb : motif de la date de l\'export absent de la configuration (date_export)');
  // lot base 3h : liste FERMÉE des types de ligne connus (hors « Payout »), chacun avec ses frais attendus (true) ou non (false)
  const types = /** @type {Record<string, { frais: boolean }>} */ (source.types);
  if (!types || typeof types !== 'object' || Array.isArray(types) || !Object.keys(types).length || Object.values(types).some((t) => !t || typeof t.frais !== 'boolean')) throw new Error('Airbnb : liste fermée des types de ligne absente de la configuration (types : { <type imprimé> : { frais: true | false } })');
  if (!source.devise) throw new Error('Airbnb : devise attendue absente de la configuration');
  const annonces = Object.entries(/** @type {Record<string, string>} */ (source.annonces || {}));
  if (!annonces.length) throw new Error('Airbnb : annonces absentes de la configuration');
  for (const k of Object.keys(source.fec?.totaux || {})) { const [genre, bien] = k.split(':'); if (!['brut', 'frais'].includes(genre) || !bien) throw new Error('Airbnb : total de comparaison inconnu dans la configuration (brut:<bien> ou frais:<bien>)'); }
  // export cumulé (toutes dates) : le plus récent seul ; les autres sont comptés, jamais additionnés
  const recents = [...exports].sort((a, b) => String(b.modifie || '').localeCompare(String(a.modifie || '')) || a.doc.localeCompare(b.doc));
  const e = recents[0];
  const lignes = [], versements = [], aProuver = [];
  let horsExercice = 0;
  if (!e) aProuver.push({ fait: null, raison: 'aucun export de la source' });
  else {
    const m = new RegExp(source.date_export).exec(String(e.nom || ''));
    const de = m && m[1] && dateReelle(m[1]) ? m[1] : null;
    if (!de) aProuver.push({ fait: null, doc: e.doc, raison: 'date de l\'export illisible dans le nom (motif date_export de la configuration)' });
    else if (de <= `${an}-12-31`) aProuver.push({ fait: null, doc: e.doc, raison: `export antérieur à la fin de l'exercice (export du ${de}) : séjours finis après lui absents` });
  }
  const bienDe = (/** @type {string | null} */ t) => bienDeAnnonce(source.annonces, t);
  /** @type {{ cle: string, v: any, resas: number } | null} */ let payout = null;
  // lot base 3h : un « Payout » sans date lisible n'a pas d'exercice connu : à prouver (jamais disparu sans trace)
  const fermer = () => { if (payout && !payout.v.date) aProuver.push({ fait: payout.cle, raison: payout.v.champs.date_imprimee ? 'versement à date illisible' : 'versement à date vide' }); else if (payout && String(payout.v.date || '').startsWith(`${an}-`)) { if (!payout.resas) aProuver.push({ fait: payout.cle, raison: 'versement sans réservation qui le suit dans l\'export' }); else if (payout.v.montant == null || payout.v.champs.illisible) aProuver.push({ fait: payout.cle, raison: 'versement illisible' }); else versements.push({ fait: payout.cle, date: payout.v.date, montant: payout.v.montant }); } payout = null; };
  // ordre imprimé : chaque « Payout » est suivi de ses réservations
  const ordre = e ? [...e.faits].sort(([a], [b]) => Number(/:o(\d+):/.exec(a)?.[1]) - Number(/:o(\d+):/.exec(b)?.[1])) : [];
  for (const [cle, v] of ordre) {
    if (v.champs.type === PAYOUT) { fermer(); payout = { cle, v, resas: 0 }; continue; }
    if (payout) payout.resas++;
    const fin = v.champs.fin;
    if (fin && !fin.startsWith(`${an}-`)) { horsExercice++; continue; }
    if (!fin) { aProuver.push({ fait: cle, raison: v.champs.illisible ? `ligne illisible (${v.champs.illisible})` : 'date de fin du séjour absente' }); continue; }
    if (v.champs.illisible) { aProuver.push({ fait: cle, raison: `ligne illisible (${v.champs.illisible})` }); continue; }
    if (v.champs.revenus_bruts == null) { aProuver.push({ fait: cle, raison: 'revenus bruts absents' }); continue; }
    const t = Object.hasOwn(types, String(v.champs.type ?? '')) ? types[String(v.champs.type)] : null;
    if (!t) { aProuver.push({ fait: cle, raison: 'type de ligne inconnu de la configuration (liste fermée « types »)' }); continue; }
    if (v.champs.frais_service == null && t.frais) { aProuver.push({ fait: cle, raison: 'frais de service absents (type de ligne qui les imprime)' }); continue; }
    if (v.champs.frais_service != null && !t.frais) { aProuver.push({ fait: cle, raison: 'frais de service imprimés sur un type de ligne qui n\'en a pas (configuration « types »)' }); continue; }
    if (v.devise !== source.devise) { aProuver.push({ fait: cle, raison: 'devise différente de celle de la configuration' }); continue; }
    const bien = bienDe(v.libelle_imprime);
    if (!bien) { aProuver.push({ fait: cle, raison: 'annonce inconnue de la configuration (ou reconnue par plusieurs motifs)' }); continue; }
    lignes.push({ fait: cle, bien, mois: fin.slice(0, 7), date: fin, reservation: v.reference, type: v.champs.type, brut: v.champs.revenus_bruts, frais: v.champs.frais_service ?? null });
  }
  fermer();
  lignes.sort((a, b) => a.date.localeCompare(b.date) || a.fait.localeCompare(b.fait));
  versements.sort((a, b) => a.date.localeCompare(b.date) || a.fait.localeCompare(b.fait));
  /** @type {Record<string, { brut: number, frais: number, lignes: number }>} */ const parBien = {};
  for (const l of lignes) { const t = parBien[l.bien] || (parBien[l.bien] = { brut: 0, frais: 0, lignes: 0 }); t.brut += l.brut; if (l.frais != null) t.frais += l.frais; t.lignes++; }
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
    regle: 'ligne Airbnb (hors « Payout ») dans l\'exercice de sa date de fin de séjour ; bien = motif de config reconnu dans le titre de l\'annonce (un seul) ; brut = revenus bruts, frais = frais de service imprimés (case vide = null, jamais 0), par bien ; type de ligne hors de la liste fermée « types » de la config, ou frais présents/absents contre ce qu\'elle attend = à prouver ; versement = ligne « Payout » de l\'exercice suivie d\'au moins une ligne ; « Payout » à date vide ou illisible = à prouver ; export cumulé : le plus récent seul, daté dans son nom (motif date_export) après le 31/12 de l\'exercice, sinon à prouver ; ligne illisible, sans date de fin, devise ou annonce inconnue = à prouver ; comparaison aux faits « fec » du jeu actif (comptes et libellé de config)',
    version_code: VERSION_AIRBNB, revenu: 'brut', libelle_revenu: 'revenus bruts de l\'export Airbnb ; exercice = date de fin du séjour',
    config: { annee: source.annee ?? null, annonces: source.annonces ?? null, fec: source.fec ?? null, devise: source.devise ?? null, date_export: source.date_export ?? null, types: source.types ?? null }, docs: recents.map((x) => ({ doc: x.doc, id: x.id, nom: x.nom ?? null, modifie: x.modifie })), jeu_fec: fec.jeuFec,
    lignes, versements, par_bien: parBien, comparaison, hors_exercice: horsExercice, a_prouver: aProuver, exports_ignores: Math.max(0, recents.length - 1), biens: annonces.map(([b]) => b).sort(),
    docs_sans_fait: exports.filter((x) => !x.faits.length).length
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('airbnb', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('airbnb', an, maintenant), { jeu: jeu[0], version_code: VERSION_AIRBNB, lignes: lignes.length }]);
  return { jeu, fin };
}
