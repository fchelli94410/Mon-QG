// Lot A-3a (21/12/2026, feuille de route actions 55 et 56) : taxe de séjour et TVA de la location meublée, calculées depuis les
// jeux DÉJÀ rangés en base (aucun document relu, aucun 2e lecteur) : jeux « airbnb » et « abritel » (lignes + faits des exports,
// colonnes de taxe gardées par les lecteurs airbnb-v2 et abritel-v2), jeux des factures des intermédiaires (étiquettes lues),
// jeu « classement » (lignes de banque classées) et faits « fec ». Règles et sources dans config/taxe-tva.json.
// 55 — taxe de séjour, par bien × plateforme (config/lmnp.json › biens[].nuits) : « plateforme » (chaque réservation imprime une
//   taxe reversée par la plateforme), « utilisateur » (taxe à reverser lue + Σ reversements en banque égale au centime), sinon
//   « a-prouver » avec la raison. Test bloquant « 0 taxe de séjour dans le 706 » : taxe_dans_706 (taxe lue dans un montant qui va
//   au 706, ou ligne de banque de reversement classée au 706) ; présence non lue = a_prouver_706 (jamais 0 deviné).
// 56 — TVA : statut de chaque bien écrit en config avec sa source, contrôlé contre ses pièces (assujetti seulement si « seuil »
//   prestations para-hôtelières sur 4 ont une pièce, CGI art. 261 D 4° b) ; test bloquant « 0 compte 445 en LMNP sauf bien
//   assujetti prouvé » sur les lignes du classement. Fonctions pures ; montants en centimes entiers.
import { createRequire } from 'node:module';
import { cleJeu, cleFin } from '../../api/_faits.js';
import { memeBien } from '../../api/_meme_bien.js';
import { plateformesDe } from './nuits.js';

const req = createRequire(import.meta.url);
export const VERSION_TAXE_TVA = req('../../config/lecteurs.json')['taxe-tva'];
const STATUTS_TVA = ['exonere', 'assujetti'];
const versionDe = (/** @type {string} */ cle) => String(cle).split(':').pop();
const cleBien = (/** @type {Record<string, any>} */ o, /** @type {string} */ id) => Object.keys(o || {}).find((k) => memeBien(k, id));

/**
 * Statut TVA d'un bien écrit en config, contrôlé contre ses pièces : jamais un statut sans source, jamais « assujetti » sans
 * « seuil » prestations prouvées par une pièce (chemin), jamais « exonere » quand elles le sont.
 * @param {any} e entrée de config/taxe-tva.json › tva.biens @param {any} tva config/taxe-tva.json › tva
 */
export function statutTva(e, tva) {
  if (!e || !STATUTS_TVA.includes(e.statut)) throw new Error(`TVA : statut absent ou inconnu (${STATUTS_TVA.join(' ou ')})`);
  if (typeof e.source !== 'string' || !e.source.trim()) throw new Error('TVA : statut sans source écrite');
  const connues = tva.prestations || [];
  for (const k of Object.keys(e.prestations || {})) if (!connues.includes(k)) throw new Error(`TVA : prestation inconnue « ${k} » (${connues.join(', ')})`);
  const prouvees = Object.values(e.prestations || {}).filter((p) => p && typeof p.piece === 'string' && p.piece.trim()).length;
  const calcule = prouvees >= tva.seuil ? 'assujetti' : 'exonere';
  if (e.statut !== calcule) throw new Error(`TVA : statut « ${e.statut} » écrit en config, mais ${prouvees}/${connues.length} prestations prouvées par une pièce (seuil ${tva.seuil}) : ${calcule}`);
  return { statut: calcule, prouvees, source: e.source };
}

/** lignes classées sur un compte de TVA (motif tva.comptes) dont le bien n'est pas assujetti prouvé @param {any[]} lignes @param {any} tva */
export function controle445(lignes, tva) {
  const re = new RegExp(tva.comptes);
  return (lignes || []).filter((l) => re.test(String(l.pcg ?? l.compte_pcg ?? ''))).filter((l) => {
    const k = l.bien ? cleBien(tva.biens, l.bien) : null;
    return !(k && statutTva(tva.biens[k], tva).statut === 'assujetti');
  }).map((l) => ({ id: l.id, pcg: l.pcg, bien: l.bien ?? null, raison: l.bien ? 'compte de TVA sur un bien non assujetti (CGI art. 261 D 4°, config/taxe-tva.json)' : 'compte de TVA sans bien' }));
}

/** règles de classement qui mettraient une taxe de séjour au 706 (motif du libellé, ou règle de reversement) @param {any} classement config/classement.json @param {any} taxe config taxeSejour */
export function regles706(classement, taxe) {
  const re = new RegExp(taxe.motif706, 'i'), rev = (taxe.reversement && taxe.reversement.regles) || [];
  return (classement.regles || []).filter((r) => /^706/.test(String(r.categorie && r.categorie.compte)) && (re.test(String(r.libelle || '')) || rev.includes(r.id)));
}

/** Σ des reversements en banque d'un bien (lignes classées par une règle de reversement) @param {any} classement @param {string[]} regles @param {string} bien */
function reversements(classement, regles, bien) {
  if (!classement) return null;
  return classement.lignes.filter((l) => regles.includes(l.regle) && l.bien && memeBien(l.bien, bien)).reduce((s, l) => s + Math.abs(l.montant), 0);
}

/**
 * Statut d'un bien × plateforme lu dans un export rangé en faits.
 * @param {any} b @param {string} pl @param {any} cfg config de la plateforme @param {any} e entrée (jeu, lignes, faits) @param {any} ctx
 */
function depuisExport(b, pl, cfg, e, ctx) {
  const r = /** @type {any} */ ({ bien: b.id, plateforme: pl, source: e ? e.jeu : null });
  const ap = (/** @type {string} */ raison) => Object.assign(r, { statut: 'a-prouver', raison });
  if (!e) return ap(`jeu « ${cfg.jeu} » absent : export ${pl} pas encore rangé en faits`);
  const resas = e.lignes.filter((/** @type {any} */ l) => l.bien && memeBien(l.bien, b.id) && Number.isInteger(l.brut) && l.brut > 0);
  r.reservations = resas.length;
  if (!resas.length) return ap(`aucune réservation ${pl} de l'exercice pour ce bien dans le jeu « ${cfg.jeu} »`);
  const vs = resas.map((/** @type {any} */ l) => ({ l, v: e.faits[l.fait] }));
  if (vs.some((x) => !x.v)) return ap(`fait d'une ligne du jeu « ${cfg.jeu} » introuvable en base`);
  const vieux = vs.find((x) => !Object.hasOwn(x.v.champs || {}, 'colonnes_taxe'));
  if (vieux) return ap(`faits rangés par une version du lecteur sans les colonnes de taxe (${versionDe(vieux.l.fait)}) : relire l'export avec ${ctx.versions[cfg.lecteur]}`);
  const colonnes = [...new Set(vs.flatMap((x) => String(x.v.champs.colonnes_taxe).split(',').filter(Boolean)))].sort();
  r.colonnes = colonnes;
  if (!colonnes.length) return ap(`l'export ${pl} n'imprime aucune colonne de taxe de séjour : taxe non lue`);
  const role = (/** @type {string} */ k) => (cfg.champs[k] && cfg.champs[k].role) || 'inconnu';
  let util = 0, inco = 0, plat = 0, avec = 0;
  for (const { l, v } of vs) {
    let ici = false;
    for (const k of colonnes) {
      const t = v.champs[k];
      if (!Number.isInteger(t) || t === 0) continue;
      const ro = role(k), dans = cfg.champs[k] ? cfg.champs[k].dansBrut : null;
      if (ro === 'plateforme') { plat += t; ici = true; } else if (ro === 'utilisateur') util += t; else inco += t;
      if (dans === true) ctx.dans706(b.id, pl, t, `taxe « ${k} » lue dans le montant brut de la réservation (706)`);
      else if (dans === 'controle') { if (!(Number.isInteger(v.champs.montant_ligne) && Number.isInteger(l.frais ?? null) && l.brut - l.frais === v.champs.montant_ligne)) ctx.aProuver706(b.id, pl, l.fait, `taxe « ${k} » : Revenus bruts − frais ≠ Montant imprimé (ou Montant absent) : taxe hors du 706 non prouvée`); }
      else ctx.aProuver706(b.id, pl, l.fait, `taxe « ${k} » : sa présence dans le montant brut n'est pas imprimée`);
    }
    if (ici) avec++;
  }
  Object.assign(r, { avec_taxe: avec, taxe_plateforme: plat, taxe_utilisateur: util, taxe_inconnue: inco });
  if (util > 0) {
    const rev = reversements(ctx.classement, ctx.regles, b.id);
    r.reversements = rev;
    if (rev === util) return Object.assign(r, { statut: 'utilisateur', raison: 'taxe à reverser lue dans l\'export ; reversements en banque égaux au centime' });
    return ap(`taxe à reverser par l'utilisateur lue dans l'export ; reversement en banque ${rev === null ? 'non lu (jeu « classement » absent)' : rev === 0 ? 'introuvable (aucune ligne classée par une règle de reversement)' : 'différent de la taxe lue'}`);
  }
  if (inco > 0) return ap('colonne de taxe imprimée sans dire qui la reverse (plateforme ou utilisateur)');
  if (avec === resas.length) return Object.assign(r, { statut: 'plateforme', raison: `chaque réservation de l'exercice (${avec}) imprime une taxe reversée par la plateforme` });
  if (avec > 0) return ap(`${avec}/${resas.length} réservations seulement impriment une taxe reversée par la plateforme`);
  return ap('colonnes de taxe imprimées à 0 ou vides pour ce bien : taxe non prouvée');
}

/** Statut d'un bien × plateforme lu sur des factures rangées (étiquettes) @param {any} b @param {string} pl @param {any} cfg @param {any} ctx */
function depuisFactures(b, pl, cfg, ctx) {
  const r = /** @type {any} */ ({ bien: b.id, plateforme: pl });
  const ap = (/** @type {string} */ raison) => Object.assign(r, { statut: 'a-prouver', raison });
  const ids = cfg.parBien ? (cfg.parBien[cleBien(cfg.parBien, b.id) || ''] || []) : (cfg.jeux || []);
  r.source = ids.join(',') || null;
  if (!ids.length) return ap(`aucune source de factures configurée pour ce bien (config/taxe-tva.json › ${pl})`);
  const absents = ids.filter((/** @type {string} */ id) => !ctx.factures[id]);
  if (absents.length) return ap(`jeu « ${absents.join(', ')} » absent : factures pas encore rangées en faits`);
  const lignes = ids.flatMap((/** @type {string} */ id) => ctx.factures[id].lignes).filter((/** @type {any} */ l) => l.bien && memeBien(l.bien, b.id));
  r.reservations = lignes.length;
  if (!lignes.length) return ap(`aucune facture ${ids.join(', ')} de l'exercice pour ce bien`);
  const etiquettes = [...new Set(lignes.flatMap((/** @type {any} */ l) => Object.keys(l.montants || {})))].sort();
  const taxes = etiquettes.filter((k) => Object.hasOwn(cfg.etiquettes || {}, k));
  if (!taxes.length) return ap(`factures lues (${lignes.length}) : étiquettes rangées (${etiquettes.join(', ')}) ; aucune taxe de séjour lue`);
  const somme = (/** @type {string} */ role) => lignes.reduce((/** @type {number} */ s, /** @type {any} */ l) => s + taxes.filter((k) => cfg.etiquettes[k] === role).reduce((t, k) => t + (Number.isInteger(l.montants[k]) ? l.montants[k] : 0), 0), 0);
  const util = somme('utilisateur'), plat = somme('plateforme');
  Object.assign(r, { taxe_plateforme: plat, taxe_utilisateur: util });
  if (util > 0) {
    const rev = reversements(ctx.classement, ctx.regles, b.id);
    r.reversements = rev;
    return rev === util ? Object.assign(r, { statut: 'utilisateur', raison: 'taxe à reverser lue sur les factures ; reversements en banque égaux au centime' }) : ap('taxe à reverser par l\'utilisateur lue sur les factures ; reversement en banque introuvable ou différent');
  }
  const avec = lignes.filter((/** @type {any} */ l) => taxes.some((k) => cfg.etiquettes[k] === 'plateforme' && l.montants[k] > 0)).length;
  return avec === lignes.length ? Object.assign(r, { statut: 'plateforme', raison: `chaque facture (${avec}) imprime une taxe collectée par la plateforme` }) : ap(`${avec}/${lignes.length} factures impriment une taxe collectée par la plateforme`);
}

/**
 * Jeu « taxe-tva » de l'exercice.
 * @param {number} an
 * @param {{ airbnb?: any, abritel?: any, factures?: Record<string, any>, classement?: any, fec?: { jeu: string, comptes445: number } | null, cles?: Record<string, string | null> }} entrees
 *   cles = clé du jeu actif (ou null) de chaque jeu lu, gardée pour savoir si une entrée a changé
 * @param {{ biens: any[], taxe: any, tva: any, versions: Record<string, string> }} config @param {Date} maintenant
 */
export function jeuTaxeTva(an, entrees, config, maintenant) {
  const { taxe, tva } = config;
  const classement = entrees.classement || null;
  /** @type {any[]} */ const dans706 = [], aProuver706 = [];
  const ctx = {
    versions: config.versions, factures: entrees.factures || {}, classement, regles: (taxe.reversement && taxe.reversement.regles) || [],
    dans706: (/** @type {string} */ bien, /** @type {string} */ plateforme, /** @type {number} */ m, /** @type {string} */ raison) => { const x = dans706.find((d) => d.bien === bien && d.plateforme === plateforme && d.raison === raison); if (x) x.montant += m; else dans706.push({ bien, plateforme, montant: m, raison }); },
    aProuver706: (/** @type {string} */ bien, /** @type {string} */ plateforme, /** @type {string} */ fait, /** @type {string} */ raison) => aProuver706.push({ bien, plateforme, fait, raison })
  };
  const taxeSejour = [], sansPlateforme = [];
  for (const b of config.biens) {
    if (!b.nuits) { sansPlateforme.push(b.id); continue; }
    for (const pl of plateformesDe(b.nuits)) {
      const cfg = taxe.plateformes[pl];
      if (!cfg) taxeSejour.push({ bien: b.id, plateforme: pl, statut: 'a-prouver', raison: `${taxe.manque} (${pl})`, source: null });
      else if (cfg.type === 'export') taxeSejour.push(depuisExport(b, pl, cfg, /** @type {any} */ (entrees)[cfg.jeu] || null, ctx));
      else taxeSejour.push(depuisFactures(b, pl, cfg, ctx));
    }
  }
  // lignes de banque de reversement classées au 706 : toujours un écart (jamais un loyer)
  if (classement) for (const l of classement.lignes) if (ctx.regles.includes(l.regle) && /^706/.test(String(l.pcg || ''))) dans706.push({ bien: l.bien ?? null, plateforme: null, montant: Math.abs(l.montant), ligne: l.id, raison: `ligne de banque classée au 706 par la règle de reversement « ${l.regle} »` });
  // TVA : chaque statut écrit contrôlé contre ses pièces ; bien LMNP sans statut = listé
  const tvaBiens = Object.keys(tva.biens).map((k) => ({ bien: k, ...statutTva(tva.biens[k], tva) }));
  const tvaManquants = config.biens.filter((b) => !cleBien(tva.biens, b.id)).map((b) => b.id);
  const comptes445 = classement ? controle445(classement.lignes, tva) : [];
  const contenu = JSON.parse(JSON.stringify({
    regle: 'taxe de séjour (action 55) par bien × plateforme de config/lmnp.json › biens[].nuits : « plateforme » si chaque réservation de l\'exercice imprime une taxe reversée par la plateforme (colonne de rôle « plateforme », config/taxe-tva.json), « utilisateur » si la taxe à reverser lue = Σ des reversements en banque (règles de reversement) au centime, sinon « a-prouver » avec la raison ; taxe_dans_706 = taxe lue dans un montant qui va au 706 ou ligne de reversement classée au 706 (écart bloquant) ; a_prouver_706 = présence dans le brut non lue. TVA (action 56) : statut écrit en config contrôlé contre ses pièces (assujetti si seuil prestations para-hôtelières sur 4 prouvées par une pièce, CGI art. 261 D 4° b ; sinon exonéré) ; comptes_445 = lignes classées sur un compte de TVA d\'un bien non assujetti prouvé (écart bloquant)',
    version_code: VERSION_TAXE_TVA,
    entrees: { airbnb: entrees.airbnb ? entrees.airbnb.jeu : null, abritel: entrees.abritel ? entrees.abritel.jeu : null, factures: Object.fromEntries(Object.entries(entrees.factures || {}).map(([k, v]) => [k, v.jeu])), classement: classement ? classement.jeu : null, fec: entrees.fec ? entrees.fec.jeu : null },
    cles_jeux: entrees.cles || null,
    config, taxe_sejour: taxeSejour, taxe_dans_706: dans706, a_prouver_706: aProuver706, sans_plateforme: sansPlateforme,
    tva: tvaBiens, tva_manquants: tvaManquants, comptes_445: comptes445, fec_445: entrees.fec ? entrees.fec.comptes445 : null
  }));
  const jeu = /** @type {[string, any]} */ ([cleJeu('taxe-tva', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('taxe-tva', an, maintenant), { jeu: jeu[0], version_code: VERSION_TAXE_TVA, biens: config.biens.length }]);
  return { jeu, fin };
}

/**
 * Ligne du journal du robot « Classement » (comptes seulement, aucun montant). ecart = taxe de séjour au 706, compte 445 d'un
 * bien non assujetti prouvé, ou bien LMNP sans statut TVA (bloquants) ; null si l'op a échoué (dit par le robot).
 * @param {any} r réponse de taxefaits @param {(s: string) => string} sansChiffre
 */
export function messageTaxeTva(r, sansChiffre) {
  if (!r || !r.ok) return { ecart: true, texte: `ÉCART taxe de séjour et TVA : non rangé (${sansChiffre(String((r && r.erreur) || 'réponse vide'))})` };
  if (r.deja && r.couples === undefined) return { ecart: false, texte: 'taxe de séjour et TVA : déjà rangé, rien relu' };
  const ecarts = [r.dans706 ? `${r.dans706} taxe(s) de séjour dans le 706` : '', r.comptes445 ? `${r.comptes445} ligne(s) au compte 445 d'un bien non assujetti prouvé` : '', r.tvaManquants ? `${r.tvaManquants} bien(s) sans statut TVA` : ''].filter(Boolean);
  const texte = `taxe de séjour : ${r.couples} bien × plateforme (${r.plateforme} plateforme, ${r.utilisateur} utilisateur, ${r.aProuver} à prouver), 706 à prouver ${r.aProuver706} ; TVA : ${r.tvaBiens} bien(s), ${r.tvaAssujettis} assujetti(s), FEC 445 : ${r.fec445 ?? 'non lu'}`;
  return ecarts.length ? { ecart: true, texte: `ÉCART ${ecarts.join(' ; ')} — ${texte}` } : { ecart: false, texte };
}
