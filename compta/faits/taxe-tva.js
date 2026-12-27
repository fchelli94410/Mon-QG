// Lot A-3a (21/12/2026, feuille de route actions 55 et 56) : taxe de séjour et TVA de la location meublée, calculées depuis les
// jeux DÉJÀ rangés en base (aucun document relu, aucun 2e lecteur) : jeux « airbnb » et « abritel » (lignes + faits des exports,
// colonnes de taxe gardées par les lecteurs airbnb-v2 et abritel-v2), jeux des factures des intermédiaires (étiquettes lues),
// jeu « classement » (lignes de banque classées) et faits « fec ». Règles et sources dans config/taxe-tva.json.
// 55 — taxe de séjour, par bien × plateforme (config/lmnp.json › biens[].nuits) : « plateforme » (chaque réservation imprime une
//   taxe reversée par la plateforme), « utilisateur » (taxe à reverser lue + Σ reversements en banque égale au centime), sinon
//   « a-prouver » avec la raison. Test bloquant « 0 taxe de séjour dans le 706 » : taxe_dans_706 (taxe lue dans un montant qui va
//   au 706, ou ligne de banque de reversement classée au 706) ; présence non lue = a_prouver_706 (jamais 0 deviné).
//   Lot A-55-56 (22/12/2026) : Abritel, Booking et l'autre profil Airbnb jugés séjour par séjour sur les relevés de la plateforme
//   (compta/faits/taxe-releves.js) ; réservation Airbnb annulée sans taxe = pas un séjour. Lot A-55d : statut « sans-objet ».
// 56 — TVA : statut de chaque bien écrit en config avec sa source, contrôlé contre ses pièces (assujetti seulement si « seuil »
//   prestations para-hôtelières sur 4 ont une pièce, CGI art. 261 D 4° b) ; test bloquant « 0 compte 445 en LMNP sauf bien
//   assujetti prouvé » sur les lignes du classement. Lot A-55-56 : statut « franchise » (CGI art. 293 B) seulement si les deux seuils
//   (année et année précédente) et l'absence d'option ont une pièce, sinon « a-prouver » ; seule la TVA autoliquidée est admise au 445.
// Fonctions pures ; montants en centimes entiers.
import { createRequire } from 'node:module';
import { cleJeu, cleFin } from '../../api/_faits.js';
import { memeBien } from '../../api/_meme_bien.js';
import { plateformesDe } from './nuits.js';
import { versementsDesExports } from './export-booking.js';
import { biensLus, depuisRapportTaxe, depuisVersements, entreeAutreProfil, exportTropTot, lignesACheval, sejoursDirects } from './taxe-releves.js';

const req = createRequire(import.meta.url);
export const VERSION_TAXE_TVA = req('../../config/lecteurs.json')['taxe-tva'];
const STATUTS_TVA = ['exonere', 'assujetti', 'franchise', 'a-prouver'];
const ecrit = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const RAISON_ROLE = 'rôle de la colonne non défini par une pièce de la plateforme';
const versionDe = (/** @type {string} */ cle) => String(cle).split(':').pop();
const cleBien = (/** @type {Record<string, any>} */ o, /** @type {string} */ id) => Object.keys(o || {}).find((k) => memeBien(k, id));

/**
 * Statut TVA d'un bien écrit en config, contrôlé contre ses pièces : jamais un statut sans source, jamais « assujetti » sans
 * « seuil » prestations prouvées par une pièce (chemin), jamais « exonere » ni « a-prouver » quand elles le sont. Relecture du
 * 21/12 : « exonere » seulement avec un « motif » écrit (pourquoi aucune prestation para-hôtelière, lu sur pièce) ; sinon
 * « a-prouver » avec sa « raison » (statut écrit : non bloquant pour le robot, jamais « sans statut »).
 * Lot A-55-56 : « franchise » (aucune TVA sur les nuitées, que les prestations soient fournies ou non) = conditions de l'année toutes
 * prouvées par une pièce (tva.franchise.annees) ; sinon « a-prouver », vise = franchise, avec les conditions qui manquent.
 * @param {any} e entrée de config/taxe-tva.json › tva.biens @param {any} tva config/taxe-tva.json › tva @param {number} [an] exercice (franchise)
 */
export function statutTva(e, tva, an) {
  if (!e || !STATUTS_TVA.includes(e.statut)) throw new Error(`TVA : statut absent ou inconnu (${STATUTS_TVA.join(' ou ')})`);
  if (typeof e.source !== 'string' || !e.source.trim()) throw new Error('TVA : statut sans source écrite');
  const connues = tva.prestations || [];
  for (const k of Object.keys(e.prestations || {})) if (!connues.includes(k)) throw new Error(`TVA : prestation inconnue « ${k} » (${connues.join(', ')})`);
  const prouvees = Object.values(e.prestations || {}).filter((p) => p && typeof p.piece === 'string' && p.piece.trim()).length;
  if (e.statut === 'franchise') {
    const fr = tva.franchise || {}, conditions = Object.entries(fr.conditions || {}), a = (fr.annees || {})[String(an)] || {};
    if (!/293 B/.test(e.source) || !conditions.length) throw new Error('TVA : « franchise » sans l\'article 293 B dans sa source, ou conditions absentes de la configuration');
    const manque = conditions.filter(([k]) => !ecrit(a[k] && a[k].piece)).map(([k, quoi]) => `${quoi}${ecrit(a[k] && a[k].raison) ? ` (${a[k].raison})` : ''}`);
    return manque.length ? { statut: 'a-prouver', vise: 'franchise', prouvees, source: e.source, raison: `franchise en base ${an ?? ''} à prouver : ${manque.join(' ; ')}${ecrit(e.raison) ? `. ${e.raison}` : ''}` } : { statut: 'franchise', prouvees, source: e.source };
  }
  const assujetti = prouvees >= tva.seuil;
  if ((e.statut === 'assujetti') !== assujetti) throw new Error(`TVA : statut « ${e.statut} » écrit en config, mais ${prouvees}/${connues.length} prestations prouvées par une pièce (seuil ${tva.seuil}) : ${assujetti ? 'assujetti' : 'exonere ou a-prouver'}`);
  if (e.statut === 'exonere' && !ecrit(e.motif)) throw new Error('TVA : « exonere » sans motif écrit (pourquoi aucune prestation para-hôtelière, lu sur pièce) : mettre « a-prouver » avec sa raison');
  if (e.statut === 'a-prouver' && !ecrit(e.raison)) throw new Error('TVA : « a-prouver » sans raison écrite');
  // lot tva-factures-texte-2 : « exonere » prouvé pour les exercices de sa pièce seulement ; les autres restent à prouver
  if (e.statut === 'exonere' && e.exercices !== undefined && !(Array.isArray(e.exercices) && e.exercices.includes(an))) return { statut: 'a-prouver', vise: 'exonere', prouvees, source: e.source, raison: `exonération ${an ?? ''} à prouver : la pièce lue couvre ${Array.isArray(e.exercices) && e.exercices.length ? e.exercices.join(', ') : 'aucun exercice'}. ${e.motif}` };
  return { statut: e.statut, prouvees, source: e.source, ...(e.statut === 'a-prouver' ? { raison: e.raison } : {}), ...(e.statut === 'exonere' ? { motif: e.motif } : {}) };
}

/**
 * TVA autoliquidée admise (lot A-55-56) : règle de classement déclarée (tva.autoliquidation.regles), compte réservé, et montant égal au
 * centime au taux appliqué à la commission d'une facture rangée de l'intermédiaire étranger (CGI art. 283, 2) ; une facture ne justifie
 * qu'une ligne (prises) @param {any} l @param {any} tva @param {Record<string, any>} factures
 */
function autoliquidee(l, tva, factures, prises = new Set()) {
  const a = tva.autoliquidation, g = a && (a.regles || []).find((/** @type {any} */ x) => x.regle === l.regle);
  if (!g || !new RegExp(a.comptes).test(String(l.pcg)) || !factures[g.jeu] || !Number.isInteger(a.taux)) return false;
  const f = factures[g.jeu].lignes.find((/** @type {any} */ x) => !prises.has(x) && Number.isInteger(x.montants && x.montants[g.etiquette]) && Math.round(x.montants[g.etiquette] * a.taux / 100) === Math.abs(l.montant));
  if (f) prises.add(f);
  return !!f;
}

/** lignes classées sur un compte de TVA (motif tva.comptes) dont le bien n'est pas assujetti prouvé, sauf TVA autoliquidée prouvée @param {any[]} lignes @param {any} tva @param {number} [an] @param {Record<string, any>} [factures] */
export function controle445(lignes, tva, an, factures = {}) {
  const re = new RegExp(tva.comptes), prises = new Set();
  return (lignes || []).filter((l) => re.test(String(l.pcg ?? l.compte_pcg ?? ''))).filter((l) => {
    const k = l.bien ? cleBien(tva.biens, l.bien) : null;
    return !(k && statutTva(tva.biens[k], tva, an).statut === 'assujetti') && !autoliquidee(l, tva, factures, prises);
  }).map((l) => ({ id: l.id, pcg: l.pcg, bien: l.bien ?? null, raison: l.bien ? 'compte de TVA sur un bien non assujetti (CGI art. 261 D 4° ou 293 B, config/taxe-tva.json), sans autoliquidation prouvée' : 'compte de TVA sans bien, sans autoliquidation prouvée' }));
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
  // relecture 3 : séjour à cheval sur le 31/12, que le jeu compte seulement en « hors_exercice » : jugé ici, depuis l'export du jeu
  if (e.document) {
    const tot = exportTropTot(e.document.jour, e.document.faits, ctx.lecture.typesAirbnb || {}, ctx.an), c = lignesACheval(e.document.faits, ctx.an, e.document.annonces, ctx.lecture);
    if (tot || c.raison) return ap(/** @type {string} */ (tot || c.raison));
    e = { ...e, lignes: [...e.lignes, ...c.lignes], faits: { ...e.faits, ...c.faits }, a_cheval: c.lignes.filter((l) => memeBien(l.bien, b.id)).length };
  } else if (e.document_perdu) return ap(`export du jeu « ${cfg.jeu} » introuvable en base : séjours à cheval et marge de fin d'année non jugés`);
  else if (e.hors_exercice) return ap(`${e.hors_exercice} ligne(s) hors de l'exercice dans le jeu « ${cfg.jeu} », export non relu : séjours à cheval non jugés`);
  if (e.a_cheval) r.a_cheval = e.a_cheval;
  // relecture A-55-56 : ligne que le jeu a mise « à prouver » = jamais oubliée (un versement sans réservation cache peut-être un séjour)
  const doute = e.a_prouver || [];
  if (doute.length) return ap(`${doute.length} ligne(s) à prouver dans le jeu « ${cfg.jeu} » : ${doute[0].raison}`);
  if (e.lignes.some((/** @type {any} */ l) => !l.bien)) return ap(`ligne sans bien dans le jeu « ${cfg.jeu} »`);
  const duBien = e.lignes.filter((/** @type {any} */ l) => memeBien(l.bien, b.id)), positif = (/** @type {any} */ l) => Number.isInteger(l.brut) && l.brut > 0;
  const toutes = duBien.filter(positif);
  // relecture 2 : ligne sans brut positif jamais écartée sans le dire. Admise seulement si c'est la régularisation (type sans frais, montant
  // négatif, aucune taxe) d'une réservation lue par ailleurs ; elle est alors comptée à part
  const regularise = (/** @type {any} */ l) => {
    const c = (e.faits[l.fait] || {}).champs || {}, t = (ctx.lecture.typesAirbnb || {})[l.type];
    return !!t && t.frais === false && Number.isInteger(l.brut) && l.brut < 0 && !c.taxe_illisible && ecrit(c.colonnes_taxe) && String(c.colonnes_taxe).split(',').every((k) => c[k] === 0 || c[k] === null) && !!l.reservation && toutes.some((x) => x.reservation === l.reservation);
  };
  const reste = duBien.filter((/** @type {any} */ l) => !positif(l)), sansBrut = reste.filter((/** @type {any} */ l) => !regularise(l));
  if (sansBrut.length) return ap(`${sansBrut.length} ligne(s) sans montant brut positif et non reliée(s) à une réservation lue : ${sansBrut.slice(0, 5).map((/** @type {any} */ l) => l.reservation || 'sans n°').join(', ')}`);
  if (reste.length) r.regularisations = reste.length;
  // lot A-55-56 : annulée (statut en liste fermée) sans taxe imprimée = aucune nuit passée, donc aucune taxe due ; l'indemnité reste un
  // revenu. Taxe non nulle ou illisible sur une annulée = comptée comme les autres (à prouver si la règle n'est pas vérifiée).
  const sansNuit = (/** @type {any} */ l) => { const c = (e.faits[l.fait] || {}).champs || {}; return (cfg.annulees || []).includes(c.statut) && !c.taxe_illisible && ecrit(c.colonnes_taxe) && String(c.colonnes_taxe).split(',').every((k) => c[k] === 0 || c[k] === null); };
  const resas = toutes.filter((/** @type {any} */ l) => !sansNuit(l));
  if (resas.length < toutes.length) r.annulees = toutes.length - resas.length;
  r.reservations = resas.length;
  if (!resas.length) return ap(`aucune réservation ${pl} de l'exercice pour ce bien dans le jeu « ${cfg.jeu} »`);
  const vs = resas.map((/** @type {any} */ l) => ({ l, v: e.faits[l.fait] }));
  if (vs.some((x) => !x.v)) return ap(`fait d'une ligne du jeu « ${cfg.jeu} » introuvable en base`);
  const vieux = vs.find((x) => !Object.hasOwn(x.v.champs || {}, 'colonnes_taxe'));
  if (vieux) return ap(`faits rangés par une version du lecteur sans les colonnes de taxe (${versionDe(vieux.l.fait)}) : relire l'export avec ${ctx.versions[cfg.lecteur]}`);
  // même code imprimé ailleurs dans l'export à d'autres dates (même hors de l'année) : contradiction dite, jamais ignorée
  const dates = (/** @type {any} */ v) => `${v.champs.debut}|${v.champs.fin}`, duCode = new Map(vs.map((x) => [x.v.reference, dates(x.v)]));
  const contredits = [...new Set(((e.document && e.document.faits) || e.tous || Object.entries(e.faits)).map((/** @type {[string, any]} */ [, v]) => v).filter((/** @type {any} */ v) => v.reference && duCode.has(v.reference) && duCode.get(v.reference) !== dates(v)).map((/** @type {any} */ v) => v.reference))];
  if (contredits.length) return ap(`${contredits.length} réservation(s) imprimée(s) à des dates différentes dans l'export : ${contredits.slice(0, 5).join(', ')}`);
  const colonnes = [...new Set(vs.flatMap((x) => String(x.v.champs.colonnes_taxe).split(',').filter(Boolean)))].sort();
  r.colonnes = colonnes;
  if (!colonnes.length) return ap(`l'export ${pl} n'imprime aucune colonne de taxe de séjour : taxe non lue`);
  // Relecture du 21/12 (GRAVE) : un rôle n'est jamais déduit du nom de la colonne. « plateforme » compte seulement si la règle
  // est vérifiée sur la ligne (dansBrut « controle » : Revenus bruts − frais = Montant imprimé), ou si une pièce de la plateforme
  // (chemin « piece » en config) définit la colonne ; « utilisateur » et « dans le brut » seulement avec cette pièce ; sinon
  // « inconnu » : à prouver, jamais « plateforme » ni écart 706 bloquant.
  let util = 0, inco = 0, plat = 0, avec = 0, nonVerif = 0, illis = 0, nega = 0;
  for (const { l, v } of vs) {
    let ici = false;
    const ill = String(v.champs.taxe_illisible || '').split(',').filter((k) => colonnes.includes(k));
    if (ill.length) illis++;
    for (const k of colonnes) {
      const t = v.champs[k];
      if (!Number.isInteger(t) || t === 0) continue;
      const c = cfg.champs[k] || {}, piece = ecrit(c.piece);
      // taxe négative = taxe rendue : elle ne prouve pas que ce séjour a été taxé
      if (t < 0) { inco += t; nega++; ctx.aProuver706(b.id, pl, l.fait, `taxe « ${k} » négative`); } else if (c.role === 'plateforme' && c.dansBrut === 'controle') {
        if (Number.isInteger(v.champs.montant_ligne) && Number.isInteger(l.frais ?? null) && l.brut - l.frais === v.champs.montant_ligne) { plat += t; ici = true; }
        else { inco += t; nonVerif++; ctx.aProuver706(b.id, pl, l.fait, `taxe « ${k} » : Revenus bruts − frais ≠ Montant imprimé (ou Montant absent ou illisible) : rôle « plateforme » et taxe hors du 706 non vérifiés ligne à ligne`); }
      } else if ((c.role === 'plateforme' || c.role === 'utilisateur') && piece) {
        if (c.role === 'plateforme') { plat += t; ici = true; } else util += t;
        if (c.dansBrut === true) ctx.dans706(b.id, pl, t, `taxe « ${k} » lue dans le montant brut de la réservation (706), pièce ${c.piece}`);
        else ctx.aProuver706(b.id, pl, l.fait, `taxe « ${k} » : sa présence dans le montant brut n'est pas imprimée`);
      } else { inco += t; ctx.aProuver706(b.id, pl, l.fait, `taxe « ${k} » : ${RAISON_ROLE} (qui la reverse, et si elle est dans le montant brut)`); }
    }
    if (ici) avec++;
  }
  Object.assign(r, { avec_taxe: avec, taxe_plateforme: plat, taxe_utilisateur: util, taxe_inconnue: inco, taxe_illisible: illis });
  if (illis > 0) return ap(`taxe illisible dans ${illis} réservation(s) de l'export (champ « taxe_illisible ») : taxe à prouver`);
  if (util > 0) {
    const rev = reversements(ctx.classement, ctx.regles, b.id);
    r.reversements = rev;
    if (rev === util) return Object.assign(r, { statut: 'utilisateur', raison: 'taxe à reverser lue dans l\'export ; reversements en banque égaux au centime' });
    return ap(`taxe à reverser par l'utilisateur lue dans l'export ; reversement en banque ${rev === null ? 'non lu (jeu « classement » absent)' : rev === 0 ? 'introuvable (aucune ligne classée par une règle de reversement)' : 'différent de la taxe lue'}`);
  }
  if (nonVerif > 0) return ap(`${nonVerif} taxe(s) dont la règle Revenus bruts − frais = Montant imprimé n'est pas vérifiée ligne à ligne : rôle « plateforme » non prouvé`);
  if (nega > 0) return ap(`${nega} taxe(s) négative(s) dans l'export : taxe rendue, séjour non prouvé taxé`);
  if (inco > 0) return ap(`colonne de taxe non nulle : ${RAISON_ROLE} (qui la reverse, et si elle est dans le montant brut)`);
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
  const toutes = ids.flatMap((/** @type {string} */ id) => ctx.factures[id].lignes);
  if (toutes.some((/** @type {any} */ l) => !l.bien)) return ap(`facture sans bien dans ${ids.join(', ')}`);
  const lignes = toutes.filter((/** @type {any} */ l) => l.bien && memeBien(l.bien, b.id));
  r.reservations = lignes.length;
  if (!lignes.length) return ap(`aucune facture ${ids.join(', ')} de l'exercice pour ce bien`);
  const etiquettes = [...new Set(lignes.flatMap((/** @type {any} */ l) => Object.keys(l.montants || {})))].sort();
  const taxes = etiquettes.filter((k) => Object.hasOwn(cfg.etiquettes || {}, k));
  if (!taxes.length) return ap(`factures lues (${lignes.length}) : étiquettes rangées (${etiquettes.join(', ')}) ; aucune taxe de séjour lue`);
  const nonLues = lignes.filter((/** @type {any} */ l) => taxes.some((k) => !Number.isInteger((l.montants || {})[k])));
  if (nonLues.length) return ap(`${nonLues.length}/${lignes.length} facture(s) sans la taxe lisible`);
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
 * @param {{ airbnb?: any, abritel?: any, factures?: Record<string, any>, pieces?: any[], nuits?: { jeu: string, pieces: any[] } | null, classement?: any, fec?: { jeu: string, comptes445: number } | null, liste_reprise?: boolean, nuits_voisines?: { an: number, jeu: string, pieces: any[] }[], cles?: Record<string, string | null> }} entrees
 *   pieces = relevés de taxe lus (api/_compta_faits_taxe.js › LECTEUR_TAXE) ; nuits = pièces du jeu « nuits » (réservations, relevés fiscaux annuels)
 *   cles = clé du jeu actif (ou null) de chaque jeu lu, gardée pour savoir si une entrée a changé
 * @param {{ biens: any[], taxe: any, tva: any, versions: Record<string, string>, lecture?: any }} config @param {Date} maintenant
 */
export function jeuTaxeTva(an, entrees, config, maintenant) {
  const { taxe, tva } = config;
  const classement = entrees.classement || null;
  /** @type {any[]} */ const dans706 = [], aProuver706 = [];
  const ctx = {
    an, exports: entrees, pieces: versementsDesExports(entrees.pieces || [], config.biens), nuits: (entrees.nuits && entrees.nuits.pieces) || [], nuitsVoisines: entrees.nuits_voisines || [], lecture: config.lecture || {},
    etablissements: config.biens.flatMap((b) => ((b.nuits && b.nuits.booking) || []).map(String)),
    autresProfils: taxe.autresProfils || [], sansObjet: taxe.sansObjet || [],
    versions: config.versions, factures: entrees.factures || {}, classement, regles: (taxe.reversement && taxe.reversement.regles) || [],
    dans706: (/** @type {string} */ bien, /** @type {string} */ plateforme, /** @type {number} */ m, /** @type {string} */ raison) => { const x = dans706.find((d) => d.bien === bien && d.plateforme === plateforme && d.raison === raison); if (x) x.montant += m; else dans706.push({ bien, plateforme, montant: m, raison }); },
    aProuver706: (/** @type {string} */ bien, /** @type {string} */ plateforme, /** @type {string | null} */ fait, /** @type {string} */ raison) => aProuver706.push({ bien, plateforme, fait, raison })
  };
  const taxeSejour = [], sansPlateforme = [];
  // aucune liste de séjours directs écrite pour l'année = non déclaré, jamais « aucun »
  const directsNonDeclares = config.biens.filter((b) => b.nuits && !Array.isArray((b.nuits.directs || {})[String(an)])).map((b) => b.id);
  for (const b of config.biens) {
    if (!b.nuits) { sansPlateforme.push(b.id); continue; }
    for (const pl of plateformesDe(b.nuits)) {
      const cfg = taxe.plateformes[pl], autre = (taxe.autresProfils || []).find((/** @type {any} */ x) => x.nom === pl && memeBien(x.bien, b.id));
      if (autre) {
        const { entree, raison } = entreeAutreProfil(b, autre, ctx);
        taxeSejour.push(entree ? depuisExport(b, pl, { ...taxe.plateformes[autre.regle], jeu: autre.releve }, entree, ctx) : { bien: b.id, plateforme: pl, statut: 'a-prouver', raison, source: autre.releve });
      } else if (cfg && cfg.releve) taxeSejour.push((cfg.type === 'export' ? depuisRapportTaxe : depuisVersements)(b, pl, cfg, ctx));
      else if (!cfg) taxeSejour.push({ bien: b.id, plateforme: pl, statut: 'a-prouver', raison: `${taxe.manque} (${pl})`, source: null });
      else if (cfg.type === 'export') taxeSejour.push(depuisExport(b, pl, cfg, /** @type {any} */ (entrees)[cfg.jeu] || null, ctx));
      else taxeSejour.push(depuisFactures(b, pl, cfg, ctx));
    }
    const directs = sejoursDirects(b, ctx);
    if (directs) taxeSejour.push(directs);
  }
  // séjours d'un export rangés sur un bien dont la configuration ne dit pas cette plateforme : jamais oubliés
  for (const [pl, cfg] of Object.entries(taxe.plateformes)) {
    const x = cfg.type === 'export' ? /** @type {any} */ (entrees)[cfg.jeu] : null, aucun = !config.biens.some((b) => b.nuits && plateformesDe(b.nuits).includes(pl));
    for (const bien of biensLus(pl, cfg, ctx)) {
      // bien non reconnu : déjà dit par chaque bien qui a la plateforme ; sinon dit ici
      if (bien === null) { if (aucun) taxeSejour.push({ bien: 'inconnu', plateforme: pl, statut: 'a-prouver', raison: `lignes ${pl} lues d'un bien que la configuration ne reconnaît pas`, source: x ? x.jeu : cfg.releve || null }); continue; }
      if (!config.biens.some((b) => memeBien(b.id, bien) && b.nuits && plateformesDe(b.nuits).includes(pl))) taxeSejour.push({ bien, plateforme: pl, statut: 'a-prouver', raison: `lignes ${pl} lues pour ce bien, mais plateforme absente de sa configuration (config/lmnp.json › biens[].nuits)`, source: x ? x.jeu : cfg.releve || null });
    }
  }
  // relecture 3 : couple à prouver sans aucun doute 706 déjà écrit = dit aussi (jamais « 0 taxe dans le 706 » sans preuve)
  for (const x of taxeSejour) if (x.statut === 'a-prouver' && !aProuver706.some((d) => d.bien === x.bien && d.plateforme === x.plateforme)) aProuver706.push({ bien: x.bien, plateforme: x.plateforme, fait: null, couple: true, raison: 'taxe de séjour à prouver pour ce couple : sa présence dans le 706 n\'est pas lue' });
  // lignes de banque de reversement classées au 706 : toujours un écart (jamais un loyer)
  if (classement) for (const l of classement.lignes) if (ctx.regles.includes(l.regle) && /^706/.test(String(l.pcg || ''))) dans706.push({ bien: l.bien ?? null, plateforme: null, montant: Math.abs(l.montant), ligne: l.id, raison: `ligne de banque classée au 706 par la règle de reversement « ${l.regle} »` });
  // TVA : chaque statut écrit contrôlé contre ses pièces ; bien LMNP sans statut = listé
  const tvaBiens = Object.keys(tva.biens).map((k) => ({ bien: k, ...statutTva(tva.biens[k], tva, an) })); // « a-prouver » = statut écrit
  const tvaManquants = config.biens.filter((b) => !cleBien(tva.biens, b.id)).map((b) => b.id);
  // recettes qui ne sont pas une location meublée d'habitation (bureaux) : statut à part, toujours écrit
  const tvaAutres = (tva.autres || []).map((/** @type {any} */ x) => ({ id: x.id, ...statutTva(x, tva, an) }));
  const comptes445 = classement ? controle445(classement.lignes, tva, an, ctx.factures) : [];
  const contenu = JSON.parse(JSON.stringify({
    regle: 'taxe de séjour (action 55) par bien × plateforme de config/lmnp.json › biens[].nuits : « plateforme » si chaque réservation de l\'exercice imprime une taxe reversée par la plateforme (colonne de rôle « plateforme », config/taxe-tva.json), « utilisateur » si la taxe à reverser lue = Σ des reversements en banque (règles de reversement) au centime, sinon « a-prouver » avec la raison ; taxe_dans_706 = taxe lue dans un montant qui va au 706 ou ligne de reversement classée au 706 (écart bloquant) ; a_prouver_706 = présence dans le brut non lue. Lot A-55-56 : relevés de la plateforme jugés séjour par séjour (compta/faits/taxe-releves.js) ; lot A-55d : taxe Abritel hors du brut prouvée aussi par le rapport de paiement, loyer = total perçu de la conciergerie, « sans-objet » = aucun séjour de l\'année, pièce écrite en config et aucun fait contraire ; franchise en base (CGI art. 293 B) seulement si toutes ses conditions ont une pièce ; TVA autoliquidée prouvée par facture admise au 445. TVA (action 56) : statut écrit en config contrôlé contre ses pièces (assujetti si seuil prestations para-hôtelières sur 4 prouvées par une pièce, CGI art. 261 D 4° b ; sinon exonéré avec un motif lu, ou a-prouver avec sa raison) ; rôle d\'une colonne de taxe : « plateforme » seulement si brut − frais = Montant imprimé sur la ligne ou pièce de la plateforme, sinon inconnu (à prouver) ; taxe illisible = à prouver ; comptes_445 = lignes classées sur un compte de TVA d\'un bien non assujetti prouvé (écart bloquant)',
    version_code: VERSION_TAXE_TVA,
    entrees: { airbnb: entrees.airbnb ? entrees.airbnb.jeu : null, abritel: entrees.abritel ? entrees.abritel.jeu : null, factures: Object.fromEntries(Object.entries(entrees.factures || {}).map(([k, v]) => [k, v.jeu])), classement: classement ? classement.jeu : null, fec: entrees.fec ? entrees.fec.jeu : null, nuits: entrees.nuits ? entrees.nuits.jeu : null, nuits_voisines: (entrees.nuits_voisines || []).map((/** @type {any} */ x) => x.jeu), pieces: (entrees.pieces || []).map(({ faits, ...p }) => p), ...(entrees.liste_reprise ? { liste_reprise: true } : {}) },
    cles_jeux: entrees.cles || null,
    config, taxe_sejour: taxeSejour, taxe_dans_706: dans706, a_prouver_706: aProuver706, sans_plateforme: sansPlateforme,
    tva: tvaBiens, tva_autres: tvaAutres, tva_manquants: tvaManquants, directs_non_declares: directsNonDeclares, comptes_445: comptes445, fec_445: entrees.fec ? entrees.fec.comptes445 : null
  }));
  const jeu = /** @type {[string, any]} */ ([cleJeu('taxe-tva', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('taxe-tva', an, maintenant), { jeu: jeu[0], version_code: VERSION_TAXE_TVA, biens: config.biens.length }]);
  return { jeu, fin };
}

/**
 * Ligne du journal du robot « Classement » (comptes seulement, aucun montant). ecart = taxe de séjour au 706, compte 445 d'un
 * bien non assujetti prouvé (ligne du classement), ou bien LMNP sans statut TVA (bloquants). Comptés, non bloquants : couples
 * à prouver, 706 à prouver, biens TVA « a-prouver », lignes 445 du FEC du cabinet.
 * @param {any} r réponse de taxefaits @param {(s: string) => string} sansChiffre
 */
export function messageTaxeTva(r, sansChiffre) {
  if (!r || !r.ok) return { ecart: true, texte: `ÉCART taxe de séjour et TVA : non rangé (${sansChiffre(String((r && r.erreur) || 'réponse vide'))})` };
  if (r.deja && r.couples === undefined) return { ecart: false, texte: 'taxe de séjour et TVA : déjà rangé, rien relu' };
  const ecarts = [r.dans706 ? `${r.dans706} taxe(s) de séjour dans le 706` : '', r.comptes445 ? `${r.comptes445} ligne(s) au compte 445 d'un bien non assujetti prouvé` : '', r.tvaManquants ? `${r.tvaManquants} bien(s) sans statut TVA` : ''].filter(Boolean);
  const texte = `taxe de séjour : ${r.couples} bien × plateforme (${r.plateforme} plateforme, ${r.utilisateur} utilisateur, ${r.aProuver} à prouver, ${r.sansObjet ?? 0} sans objet), 706 à prouver ${r.aProuver706}, séjours directs non déclarés ${r.directsNonDeclares ?? 0} bien(s) ; TVA : ${r.tvaBiens} bien(s), ${r.tvaAssujettis} assujetti(s), ${r.tvaFranchise ?? 0} en franchise, ${r.tvaAProuver ?? 0} à prouver, ${r.tvaAutres ?? 0} autre(s) recette(s) à prouver ; FEC comptes 445 : ${r.fec445 ?? 'non lu'} ligne(s) (compté, non bloquant)`;
  return ecarts.length ? { ecart: true, texte: `ÉCART ${ecarts.join(' ; ')} — ${texte}` } : { ecart: false, texte };
}
