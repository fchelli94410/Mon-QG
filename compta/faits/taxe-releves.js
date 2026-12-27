// Lot A-55-56 (22/12/2026, action 55) : taxe de séjour jugée SÉJOUR PAR SÉJOUR sur les relevés des plateformes (compta/faits/releves-taxe.js).
// « plateforme » seulement si tout ce qui suit est lu ; sinon « a-prouver » avec la raison. Rien n'est écarté en silence.
//  - Abritel : rapport officiel de taxe (arrivées de l'année ; celui de l'année d'avant pour un séjour à cheval) : chaque séjour du
//    relevé des paiements et du rapport qui touche l'année a une taxe perçue ET versée par Abritel, rien par l'exploitant ; le relevé
//    fiscal annuel ne montre ni plus de nuits ni plus de séjours (il compte à une autre date : c'est un plancher, pas une égalité) ;
//    ligne « à prouver » du jeu Abritel (bien, dates ou montants douteux) = séjour en doute ; taxe hors du 706 seulement si elle dépasse
//    les déductions (brut = payé + déductions, et la plateforme l'a versée à la commune : elle ne peut alors être dans le brut), ou si le
//    rapport de paiement d'Abritel montre qu'elle s'ajoute aux revenus (lot A-55d, preuvePaiement) ;
//  - Booking : chaque séjour « ok » du relevé des réservations a une seule ligne de versement (taxe retenue par Booking, Montant + taxe +
//    commission + frais = net, au centime) ; un même ensemble de séjours donne les nuits ET le nombre du relevé fiscal annuel (seuls
//    les séjours à cheval sur deux années peuvent en être absents) ; le Montant imprimé INCLUT la taxe : hors du 706 seulement si le
//    net versé est, au centime, une ligne de banque de la plateforme ET si la facture du mois du départ porte des ventes égales à la
//    somme (Montant + taxe négative) des séjours partis ce mois (lot A-55c) ; ligne de banque classée
//    directement au 706 : admise seulement sans facture de la plateforme configurée ; bien dont le loyer est le total perçu de la
//    conciergerie (lot A-55d) : ce total, égal à Airbnb + Booking payés, est la somme des nets, déjà sans la taxe (loyerPercu) ;
//  - aucun séjour de l'année : « sans-objet » seulement si une pièce lue le dit (config taxeSejour.sansObjet) et que rien ne le contredit ;
//  - autres plateformes d'une conciergerie : l'export d'un autre profil Airbnb, complet si Σ Airbnb + Σ Booking payés dans l'année =
//    total perçu imprimé sur la facture annuelle de la conciergerie, au centime ;
//  - Airbnb (profil principal et autre profil) : un séjour à cheval sur le 31/12 est jugé aussi (lignesACheval), et l'export doit être
//    postérieur au 31/12 d'au moins la marge mesurée entre l'arrivée et le versement ;
//  - Abritel : les paiements de l'année d'avant et d'après, quand ils sont rangés, sont croisés avec le rapport (sinon c'est dit) ;
//  - Booking : les réservations de l'année d'avant et d'après sont croisées de même ;
//  - séjours payés en direct (config lmnp.json › nuits.directs) : toujours à prouver.
// Fonctions pures ; centimes entiers.
import { memeBien } from '../../api/_meme_bien.js';
import { ecartJours } from '../../api/_lmnp_nuits.js';
import { dateLongue } from '../preuves/pieces.js';
import { bienDeAnnonce, PAYOUT } from './airbnb.js';
import { lignesUniques } from './abritel.js';

export const DIRECTS = 'séjours payés en direct';
const jourReel = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d)) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const touche = (/** @type {any} */ s, /** @type {number} */ an) => s.arrivee <= `${an}-12-31` && s.depart > `${an}-01-01`;
const nuits = (/** @type {any[]} */ l) => l.reduce((t, s) => t + ecartJours(s.arrivee, s.depart), 0);
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** pièces d'une sorte ; même contenu déposé deux fois (même document, même bien) = une pièce @param {any[]} pieces @param {(p: any) => boolean} garder */
const uniques = (pieces, garder) => (pieces || []).filter(garder).filter((p, i, l) => !p.doc || l.findIndex((x) => x.doc === p.doc && x.bien === p.bien) === i);
const parRef = (/** @type {any[]} */ l) => { /** @type {Map<string, any[]>} */ const m = new Map(); for (const x of l) m.set(x.reference, [...(m.get(x.reference) || []), x]); return m; };
const liste = (/** @type {string[]} */ l) => `${l.slice(0, 5).join(', ')}${l.length > 5 ? `… (${l.length})` : ''}`;

/** ligne du bien dans le relevé fiscal annuel @param {any} ctx @param {string} plateforme @param {(ref: string) => boolean} estDuBien @returns {{ nuits?: number, sejours?: number, raison?: string }} */
function releveFiscal(ctx, plateforme, estDuBien) {
  const p = uniques(ctx.nuits, (x) => x.sorte === 'annuel' && x.plateforme === plateforme);
  if (!p.length) return { raison: `relevé fiscal annuel ${ctx.an} absent : complétude non prouvée` };
  if (p.some((x) => x.illisible)) return { raison: `relevé fiscal annuel ${ctx.an} illisible` };
  const periode = `01/01/${ctx.an} - 31/12/${ctx.an}`;
  const l = p.flatMap((x) => x.faits.map((/** @type {[string, any]} */ [, v]) => v)).filter((v) => estDuBien(String(v.reference)) && (!v.periode_imprimee || v.periode_imprimee === periode));
  return l.length === 1 ? { nuits: l[0].champs.nuits, sejours: l[0].champs.sejours } : { raison: `relevé fiscal annuel ${ctx.an} : ${l.length} ligne(s) pour ce bien, une attendue` };
}

/** jours entre l'arrivée et le versement, au plus, sur les séjours imprimés d'un export Airbnb, + 1 (même mesure que le jeu « nuits ») ;
 * null si rien n'est daté @param {[string, any][]} faits @param {Record<string, any>} types */
export function margeExport(faits, types) {
  const e = faits.filter(([, v]) => types[v.champs.type] && types[v.champs.type].frais && jourReel(v.date) && jourReel(v.champs.debut)).map(([, v]) => ecartJours(v.champs.debut, v.date));
  return e.length ? Math.max(0, ...e) + 1 : null;
}
/** export trop tôt pour contenir tous les séjours commencés dans l'année : la raison, sinon null @param {any} jour @param {[string, any][]} faits @param {any} types @param {number} an */
export function exportTropTot(jour, faits, types, an) {
  if (!jourReel(jour) || jour <= `${an}-12-31`) return `export Airbnb antérieur à la fin de l'année ${an} ou sans date : séjours absents`;
  const marge = margeExport(faits, types);
  if (marge === null) return 'export Airbnb : délai entre l\'arrivée et le versement non mesurable, séjours de fin d\'année peut-être absents';
  return jour < plusJours(`${an}-12-31`, marge) ? `export Airbnb du ${jour} : trop tôt pour les séjours de fin d'année (versement jusqu'à ${marge} jours après l'arrivée)` : null;
}

/**
 * Séjours Airbnb à cheval sur le 31/12 : finis après l'exercice (le jeu « airbnb » les compte seulement en « hors_exercice »), mais dont
 * des nuits sont dans l'année ; mêmes contrôles que le jeu, rien d'écarté sans raison.
 * @param {[string, any][]} faits @param {number} an @param {Record<string, string>} annonces @param {any} lecture
 * @returns {{ lignes: any[], faits: Record<string, any>, raison?: string }}
 */
export function lignesACheval(faits, an, annonces, lecture) {
  const lignes = [], lus = /** @type {Record<string, any>} */ ({}), types = lecture.typesAirbnb || {};
  for (const [cle, v] of faits) {
    const c = v.champs;
    if (c.type === PAYOUT || !c.fin || c.fin <= `${an}-12-31`) continue; // sans date de fin : déjà « à prouver » dans le jeu
    if (c.debut && c.debut > `${an}-12-31`) continue;
    const raison = !c.debut ? 'date de début illisible ou absente' : c.illisible ? `ligne illisible (${c.illisible})` : !Object.hasOwn(types, String(c.type)) ? 'type de ligne hors de la liste' : v.devise !== lecture.devise ? 'devise différente'
      : (c.frais_service != null) !== types[String(c.type)].frais ? 'frais de service absents, ou imprimés sur un type qui n\'en a pas' : null;
    const bien = bienDeAnnonce(annonces, v.libelle_imprime);
    if (raison || !bien) return { lignes: [], faits: {}, raison: `séjour à cheval sur le 31/12/${an} (${v.reference || 'sans n°'}) : ${raison || 'annonce inconnue de la configuration'}` };
    lignes.push({ fait: cle, bien, type: c.type, brut: c.revenus_bruts, frais: c.frais_service ?? null, reservation: v.reference }); lus[cle] = v;
  }
  return { lignes, faits: lus };
}

/** taxe imprimée sur une ligne Abritel : remise à l'exploitant, ou « Impôts retenus » ; illisible = oui @param {any} c champs de la ligne */
function taxeDite(c) {
  const illisible = String(c.taxe_illisible || '');
  return { remise: !!c.lodging_tax_remits || illisible.includes('lodging_tax_remits'), retenus: !!c.impots_retenus || illisible.includes('impots_retenus') };
}
const SANS_SEJOUR = 'taxe remise à l\'exploitant, ou colonne « Impôts retenus » non nulle ou illisible, sur une ligne sans séjour jugé : présence de la taxe dans le montant brut non lue';

/**
 * Lignes Abritel des documents rangés (exercice et années voisines) qui ne sont PAS dans le jeu de l'exercice : payées une autre année,
 * sans date de paiement dans un export voisin, ou payées dans l'exercice mais lues seulement dans un export voisin ; et (« change ») celles
 * dont la version la plus récente contredit le jeu (montant brut, devise, statut, dates, propriété, taxes, déductions). Une ligne sans date n'est laissée de côté
 * que si la même réservation est payée dans un export strictement plus récent.
 * @param {any} ctx @param {any} jeu
 */
function paiementsVoisins(ctx, jeu) {
  const { uniques } = lignesUniques(jeu.documents || []), cleDe = (/** @type {any} */ v) => `${v.reference}|${v.date ?? null}|${v.champs.paiement}`;
  const dit = (/** @type {any} */ { champs: c, devise }) => JSON.stringify([c.brut ?? null, devise ?? null, c.propriete, c.statut, c.arrivee, c.depart, c.lodging_tax_remits || 0, c.impots_retenus || 0, c.taxe_illisible || '']);
  const dansJeu = parRef([...jeu.lignes, ...(jeu.a_prouver || [])].map((x) => jeu.faits[x.fait]).filter(Boolean).map((v) => ({ reference: cleDe(v), dit: dit(v), deductions: v.champs.deductions, propriete: v.champs.propriete })));
  const payees = uniques.filter(({ v }) => v.date && v.reference), rang = (/** @type {any} */ e) => String(e.modifie || '');
  const lignes = [];
  for (const { cle, v, e } of uniques) {
    const l = dansJeu.get(cleDe(v)) || [], k = l.findIndex((x) => x.dit === dit(v) && x.deductions === v.champs.deductions);
    if (l.length) { const [avant] = l.splice(Math.max(k, 0), 1); if (k < 0) lignes.push({ cle, v, change: { propriete: avant.propriete } }); continue; }
    if (v.date || !payees.some((p) => p.v.reference === v.reference && rang(p.e) > rang(e))) lignes.push({ cle, v, change: null });
  }
  const manque = [ctx.an - 1, ctx.an + 1].filter((a) => !(jeu.annees_voisines || []).includes(a) || !uniques.some(({ v }) => String(v.date).startsWith(`${a}-`)));
  return { lignes: lignes.map(({ cle, v, change }) => ({ cle, v, change, s: { reference: String(v.reference || ''), arrivee: dateLongue(v.champs.arrivee ?? ''), depart: dateLongue(v.champs.depart ?? '') } })), manque };
}

/**
 * Biens d'un séjour de l'année lu dans une source de la plateforme, même hors du jeu de l'exercice (rapport de taxe, exports voisins,
 * séjours à cheval, réservations et versements Booking) ; null = bien non reconnu par la configuration.
 * @param {string} pl @param {any} cfg @param {any} ctx @returns {Set<string | null>}
 */
export function biensLus(pl, cfg, ctx) {
  const lus = /** @type {Set<string | null>} */ (new Set()), prop = ctx.lecture.proprietes || {}, jeu = cfg.type === 'export' ? ctx.exports[cfg.jeu] : null;
  const deLAnnee = (/** @type {any} */ v) => String(v && v.date).startsWith(`${ctx.an}-`);
  const deProp = (/** @type {any} */ p) => (Object.hasOwn(prop, String(p)) ? prop[String(p)] : null);
  for (const l of (jeu && jeu.lignes) || []) lus.add(l.bien || null);
  for (const x of (jeu && jeu.a_prouver) || []) {
    const c = ((jeu.faits || {})[x.fait] || {}).champs || {}, s = { arrivee: dateLongue(c.arrivee ?? ''), depart: dateLongue(c.depart ?? '') };
    if (!jourReel(s.arrivee) || !jourReel(s.depart) || touche(s, ctx.an) || deLAnnee(jeu.faits[x.fait])) lus.add(deProp(c.propriete));
  }
  if (jeu && jeu.document) { const c = lignesACheval(jeu.document.faits, ctx.an, jeu.document.annonces, ctx.lecture); if (c.raison) lus.add(null); for (const l of c.lignes) lus.add(l.bien); }
  if (jeu && jeu.documents) for (const { v, s } of paiementsVoisins(ctx, jeu).lignes) if (!jourReel(s.arrivee) || !jourReel(s.depart) || touche(s, ctx.an) || deLAnnee(v)) lus.add(deProp(v.champs.propriete));
  if (!cfg.releve) return lus;
  for (const p of (ctx.pieces || []).filter((/** @type {any} */ x) => x.sorte === cfg.releve)) for (const [, v] of p.faits) if (touche(v.champs, ctx.an)) lus.add(v.champs.propriete === undefined ? p.bien || null : deProp(v.champs.propriete));
  if (cfg.type !== 'export' && reservations(pl, ctx).some((s) => touche(s, ctx.an) && !ctx.etablissements.includes(String(s.etablissement)))) lus.add(null);
  return lus;
}

/** réservations lues (relevés de l'année et des années voisines) ; même ligne dans deux relevés = une fois @param {string} pl @param {any} ctx @returns {any[]} */
function reservations(pl, ctx) {
  const p = [ctx.nuits, ...(ctx.nuitsVoisines || []).map((/** @type {any} */ x) => x.pieces)].map((l) => uniques(l, (x) => x.sorte === 'sejours' && x.plateforme === pl)), vues = new Set(), out = [];
  for (const pieces of p) {
    const ici = pieces.flatMap((x) => x.faits.map((/** @type {[string, any]} */ [, v]) => ({ reference: v.reference, ...v.champs }))), cles = ici.map((s) => JSON.stringify(Object.entries(s).sort()));
    out.push(...ici.filter((_s, i) => !vues.has(cles[i]))); for (const c of cles) vues.add(c);
  }
  return out;
}

const ZEROS_FIDELITE = ['commission', 'frais', 'taxe', 'vous', 'autre_taxe'];
/** ligne de fidélité du rapport de paiement (lot tva-commissions-1) : ni n° d'opération ni type, seul « montant à régler » inconnu, ni taxe, ni commission, ni frais, ni TVA @param {any} c */
const estFidelite = (c) => c.operation === '' && c.type === '' && c.inconnus === 'regler' && c.regler === null && ZEROS_FIDELITE.every((k) => c[k] === 0) && !c.tva && Number.isInteger(c.revenus) && c.revenus > 0;
/** elle répète une ligne payée : mêmes revenus, dates, propriété et devise @param {any} f @param {any} x */
const repete = (f, x) => ['revenus', 'arrivee', 'depart', 'propriete', 'devise'].every((k) => f[k] === x[k]);

/**
 * Lot A-55d : le rapport de paiement d'Abritel montre-t-il que la taxe s'ajoute aux revenus ? Sur chaque ligne du n°, revenus − taxe − frais =
 * montant à régler (taxe imprimée négative) ; une ligne de fidélité qui répète une ligne payée n'est pas comptée ; en tout, taxe = rapport officiel, et revenus, commission + frais et paiement = export.
 * @param {any} b @param {any} cfg @param {any} ctx @param {any} s séjour au rapport officiel @param {number} versee taxe officielle @param {any[]} exportees lignes d'export du même n°, toutes années
 * @returns {string | null} raison ; null = prouvé
 */
function preuvePaiement(b, cfg, ctx, s, versee, exportees) {
  const pieces = (ctx.pieces || []).filter((/** @type {any} */ p) => p.sorte === cfg.paiements), prop = ctx.lecture.proprietes || {}, devise = ctx.lecture.devise;
  if (pieces.some((/** @type {any} */ p) => p.illisible && (!p.bien || memeBien(p.bien, b.id)))) return 'rapport de paiement illisible';
  const lu = lignesDuRapport(pieces, s, { bien: b.id, proprietes: prop, devise, typesPayes: cfg.typesPayes });
  if (!lu.lignes) return /** @type {string} */ (lu.raison);
  const l = lu.lignes;
  const somme = (/** @type {any[]} */ t, /** @type {string} */ k) => t.reduce((n, x) => n + x[k], 0), taxe = somme(l, 'taxe'), commission = somme(l, 'commission');
  if (-taxe !== versee) return 'rapport de paiement : taxe différente du rapport officiel de taxe';
  if (!exportees.length) return null;
  const e = exportees.map((v) => v.champs);
  if (exportees.some((v) => v.devise !== devise) || e.some((c) => ['brut', 'deductions', 'paiement'].some((k) => !Number.isInteger(c[k])) || taxeDite(c).remise || taxeDite(c).retenus)) return 'export des paiements : montant ou devise non lus, ou taxe imprimée';
  return somme(l, 'revenus') === somme(e, 'brut') && somme(l, 'frais') - commission === somme(e, 'deductions') && somme(l, 'regler') + taxe + commission === somme(e, 'paiement') ? null : 'rapport de paiement différent de l\'export des paiements';
}

/**
 * Lignes d'une réservation au rapport de paiement d'Abritel (lot d7-abritel-rapports-2 : bloc sorti tel quel de preuvePaiement, qui le
 * rappelle ; aussi lu par compta/preuves/sejours-a-recevoir.js) : dédoublonnées par n° d'opération ; ligne de fidélité qui répète une
 * ligne payée écartée ; même opération sous deux réservations, type hors liste, autre propriété, autres dates ou autre devise, montant
 * inconnu, autre taxe ou TVA, ou revenus − taxe − frais ≠ montant à régler = raison. rembourse : type de ligne « remboursé » admis en plus
 * des types payés, contrôlé avec les signes inversés (taxe et commission positives ou nulles, frais négatifs ou nuls).
 * @param {any[]} pieces pièces du rapport (illisibles déjà écartées par l'appelant) @param {{ reference: string, arrivee: string, depart: string }} s
 * @param {{ bien: string, proprietes: Record<string, string>, devise: any, typesPayes?: string[], rembourse?: string | null }} o
 * @returns {{ lignes?: any[], raison?: string }} lignes, ou raison
 */
export function lignesDuRapport(pieces, s, { bien, proprietes: prop, devise, typesPayes, rembourse = null }) {
  const b = { id: bien }, cfg = { typesPayes: [...(typesPayes || []), ...(rembourse ? [rembourse] : [])] };
  /** @type {Map<string, any>} */ const parOp = new Map(), ailleurs = new Set(), fidelites = /** @type {any[]} */ ([]), cles = /** @type {Map<string, string>} */ (new Map()), dit = (/** @type {any} */ v) => JSON.stringify([v.devise, Object.entries(v.champs).sort()]);
  for (const p of pieces) {
    const ici = new Set();
    for (const [cle, v] of p.faits) {
      const op = v.champs.operation;
      // même n° d'opération sous une autre réservation : contradiction dite, même quand elle est lue avant ou après
      if (v.reference !== s.reference) { if (op) ailleurs.add(op); continue; }
      if (estFidelite(v.champs)) { fidelites.push({ devise: v.devise, ...v.champs }); continue; }
      if (!op || ici.has(op) || (parOp.has(op) && dit(parOp.get(op)) !== dit(v))) return { raison: 'lignes du rapport de paiement sans n° d\'opération, en double ou contradictoires' };
      ici.add(op); parOp.set(op, v); if (!cles.has(op)) cles.set(op, cle);
    }
  }
  const l = [...parOp.entries()].map(([op, v]) => ({ devise: v.devise, ...v.champs, cle: cles.get(op) }));
  if (!l.length) return { raison: 'rapport de paiement absent, ou sans ce séjour' };
  if (!fidelites.every((f) => l.some((x) => repete(f, x)))) return { raison: 'rapport de paiement : ligne sans n° d\'opération qui ne répète aucune ligne payée' };
  if (l.some((x) => ailleurs.has(x.operation))) return { raison: 'même n° d\'opération pour deux réservations au rapport de paiement' };
  if (l.some((x) => !(cfg.typesPayes || []).includes(x.type))) return { raison: 'rapport de paiement : ligne remboursée ou de type hors de la liste' };
  if (l.some((x) => !Object.hasOwn(prop, x.propriete) || !memeBien(prop[x.propriete], b.id) || x.arrivee !== s.arrivee || x.depart !== s.depart || x.devise !== devise)) return { raison: 'rapport de paiement : autre propriété, autres dates ou autre devise' };
  if (l.some((x) => x.inconnus || ['revenus', 'commission', 'frais', 'taxe', 'regler'].some((k) => !Number.isInteger(x[k])))) return { raison: 'rapport de paiement : montant vide ou inconnu' };
  if (l.some((x) => x.autre_taxe !== 0 || x.vous !== 0 || (x.tva !== null && x.tva !== 0))) return { raison: 'rapport de paiement : autre taxe, taxe à reverser ou TVA imprimée, ou non lue' };
  if (l.some((x) => (rembourse && x.type === rembourse ? x.taxe < 0 || x.commission < 0 || x.frais > 0 : x.taxe > 0 || x.commission > 0 || x.frais < 0) || x.revenus - x.taxe - x.frais !== x.regler)) return { raison: 'rapport de paiement : revenus + taxe − frais ≠ montant à régler' };
  return { lignes: l };
}

/** @param {any} b @param {string} pl @param {any} cfg @param {any} ctx */
export function depuisRapportTaxe(b, pl, cfg, ctx) {
  const an = ctx.an, r = /** @type {any} */ ({ bien: b.id, plateforme: pl, source: cfg.releve });
  const ap = (/** @type {string} */ raison) => Object.assign(r, { statut: 'a-prouver', raison });
  const rapports = uniques(ctx.pieces, (p) => p.sorte === cfg.releve), jeu = ctx.exports[cfg.jeu];
  if (!rapports.length || !rapports.some((p) => p.illisible || p.faits.some((/** @type {[string, any]} */ [, v]) => v.champs.arrivee.startsWith(`${an}-`)))) return ap(`rapport de taxe de séjour ${pl} des arrivées ${an} absent : à fournir`);
  if (rapports.some((p) => p.illisible)) return ap(`rapport de taxe de séjour ${pl} illisible : ${rapports.find((p) => p.illisible).illisible}`);
  if (!rapports.some((p) => p.faits.some((/** @type {[string, any]} */ [, v]) => v.champs.arrivee.startsWith(`${an - 1}-`)))) return ap(`rapport de taxe de séjour ${pl} des arrivées ${an - 1} absent : un séjour à cheval sur les deux années pourrait manquer`);
  if (!jeu) return ap(`jeu « ${cfg.jeu} » absent : relevé des paiements ${pl} pas encore rangé en faits`);
  // un rapport enregistré avant la fin de son année n'a pas toutes ses arrivées (borne basse : la date d'export n'est pas imprimée)
  for (const a of [an, an - 1]) {
    const siens = new Set(rapports.filter((p) => p.faits.some((/** @type {[string, any]} */ [, v]) => v.champs.arrivee.startsWith(`${a}-`))).map((p) => p.doc));
    if ((ctx.pieces || []).some((/** @type {any} */ p) => p.sorte === cfg.releve && siens.has(p.doc) && !(String(p.modifie || '').slice(0, 10) > `${a}-12-31`))) return ap(`rapport de taxe de séjour ${pl} enregistré avant la fin de l'année ${a}, ou sans date : arrivées peut-être absentes`);
  }
  if (jeu.lignes.some((/** @type {any} */ x) => !x.bien)) return ap(`ligne sans bien dans le jeu « ${cfg.jeu} »`);
  // lignes du rapport ; même ligne dans deux rapports différents = une fois ; valeurs différentes = gardées toutes les deux (doute plus bas)
  const vues = new Set(), doubles = new Set(), lignes = [], imprimees = /** @type {Map<string, string>} */ (new Map());
  for (const p of rapports) {
    const ici = new Set(), sejour = /** @type {Map<string, string[]>} */ (new Map());
    for (const [, v] of p.faits) {
      const k = JSON.stringify([v.reference, v.devise, Object.entries(v.champs).sort()]);
      if (ici.has(k)) doubles.add(v.reference);
      ici.add(k); sejour.set(v.reference, [...(sejour.get(v.reference) || []), k]);
      if (!vues.has(k)) { vues.add(k); lignes.push({ reference: v.reference, devise: v.devise, ...v.champs }); }
    }
    // un rapport imprime toutes les lignes d'un séjour : deux rapports qui ne disent pas la même chose ne s'additionnent pas
    for (const [ref, l] of sejour) { const dit = l.sort().join('\n'); if (imprimees.has(ref) && imprimees.get(ref) !== dit) doubles.add(ref); imprimees.set(ref, dit); }
  }
  const dans = lignes.filter((l) => touche(l, an));
  const inconnues = dans.filter((l) => !Object.hasOwn(ctx.lecture.proprietes || {}, l.propriete));
  if (inconnues.length) return ap(`${inconnues.length} ligne(s) du rapport ${pl} d'une propriété inconnue de la configuration`);
  const duBien = parRef(dans.filter((l) => memeBien(ctx.lecture.proprietes[l.propriete], b.id)));
  // relevé des paiements : séjours du bien qui touchent l'année (une régularisation payée dans l'année pour un séjour ancien n'en est pas un)
  /** @type {Map<string, any>} */ const payes = new Map();
  /** @type {string[]} */ const doutes = [];
  let annulees = 0;
  const ailleurs = new Set(), ecartees = /** @type {any[]} */ ([]);
  const dits = new Set(), douteux706 = (/** @type {string | null} */ fait, /** @type {string} */ raison) => { if (fait && dits.has(fait)) return; if (fait) dits.add(fait); ctx.aProuver706(b.id, pl, fait, raison); };
  const etats = ctx.lecture.statutsAbritel || {};
  const toutes = parRef(lignes); // toutes les années et tous les biens des rapports lus
  // contrôles d'un séjour au rapport, les mêmes pour toutes les années ; null = la plateforme a perçu et versé toute sa taxe
  const refuse = (/** @type {string} */ ref, /** @type {any[]} */ l, /** @type {any} */ p) => {
    const s = l[0], meme = l.every((x) => x.arrivee === s.arrivee && x.depart === s.depart && x.propriete === s.propriete);
    if (doubles.has(ref) || new Set(l.map((x) => x.juridiction)).size !== l.length || !meme) return 'lignes du rapport en double ou différentes';
    if (!memeBien((ctx.lecture.proprietes || {})[s.propriete], b.id)) return 'autre propriété au rapport de taxe';
    if (ecartJours(s.arrivee, s.depart) !== s.nuits) return 'nuits imprimées ≠ dates';
    if (p && (p.arrivee !== s.arrivee || p.depart !== s.depart)) return 'dates différentes entre le rapport et le relevé des paiements';
    if (l.some((x) => x.vous_envoyee !== 0 || x.vous_versee !== 0)) return 'taxe à reverser par l\'exploitant';
    if (l.some((x) => x.devise !== ctx.lecture.devise || x.devise_locale !== ctx.lecture.devise || x.versee <= 0 || x.envoyee !== x.versee)) return 'taxe versée par la plateforme absente, nulle ou différente de la taxe perçue';
    return null;
  };
  const verseeDe = (/** @type {any[]} */ l) => l.reduce((t, x) => t + x.versee, 0);
  // déductions de tous les paiements lus d'une réservation, toutes années (exports rangés, sinon jeu de l'exercice) ; non lue = jamais « hors du brut »
  const lus = jeu.documents ? lignesUniques(jeu.documents).uniques.map((x) => x.v) : jeu.lignes.map((/** @type {any} */ l) => ({ reference: l.reservation, ...jeu.faits[l.fait] }));
  const deduit = (/** @type {string} */ ref) => lus.filter((/** @type {any} */ v) => String(v.reference) === ref).reduce((/** @type {number} */ t, /** @type {any} */ v) => t + (Number.isInteger(v.champs.deductions) ? Math.abs(v.champs.deductions) : Infinity), 0);
  // autre paiement du même n° (toutes années) qui contredit la ligne, ou qui imprime une taxe
  const contredite = (/** @type {string} */ ref, /** @type {any} */ v, taxes = true) => lus.filter((/** @type {any} */ x) => String(x.reference) === ref).some((/** @type {any} */ x) => { const y = taxeDite(x.champs); return (taxes && (y.remise || y.retenus)) || x.champs.arrivee !== v.champs.arrivee || x.champs.depart !== v.champs.depart || x.champs.propriete !== v.champs.propriete || x.devise !== v.devise; });
  const AUTRE_PAIEMENT = 'autre paiement du même n° avec une taxe imprimée, d\'autres dates, une autre propriété ou une autre devise';
  // annulée de l'année : jugée sans nuit seulement si aucun autre paiement ne la contredit ; payée dans l'année, son argent est aussi au 706
  const annulee = (/** @type {string} */ fait, /** @type {any} */ v, /** @type {string} */ ref, /** @type {boolean} */ payeeIci) => {
    annulees++;
    const nom = ref || 'ligne sans n°';
    if (payeeIci && contredite(ref, v)) douteux706(fait, `${nom} : annulée, ${AUTRE_PAIEMENT} : présence de la taxe dans le montant brut non lue`);
    if (toutes.has(ref)) doutes.push(`${nom} (annulée, mais taxée au rapport)`);
    else if (contredite(ref, v, false)) doutes.push(`${nom} (annulée, mais un autre paiement du même n° a d'autres dates, une autre propriété ou une autre devise)`);
  };
  // argent de l'exercice pour un séjour d'une autre année : même contrôle du 706
  const ancienne = (/** @type {string} */ fait, /** @type {any} */ v, /** @type {any} */ s) => {
    const nom = s.reference || 'ligne sans n°', t = taxeDite(v.champs), l = toutes.get(s.reference) || [], etat = Object.hasOwn(etats, String(v.champs.statut)) ? etats[String(v.champs.statut)] : null;
    ailleurs.add(s.reference || fait);
    if (t.remise || t.retenus) return douteux706(fait, SANS_SEJOUR);
    const autrement = contredite(s.reference, v);
    if (etat === 'annulee' && !l.length && !autrement) return undefined; // annulée, sans taxe nulle part
    const raison = !l.length && etat !== 'annulee' ? 'absent des rapports de taxe lus' : autrement ? AUTRE_PAIEMENT : etat !== 'ok' ? 'annulé ou de statut inconnu, mais au rapport de taxe'
      : refuse(s.reference, l, s) || (verseeDe(l) <= deduit(s.reference) ? 'la taxe pourrait être comprise dans les déductions' : null);
    if (raison) douteux706(fait, `${nom} : séjour d'une autre année payé dans l'année, ${raison} : présence de la taxe dans le montant brut non lue`);
  };
  // lignes que le jeu a mises « à prouver » : jamais oubliées ; écartées seulement si elles sont lues d'un autre bien ou hors de l'année
  for (const x of jeu.a_prouver || []) {
    const v = x.fait ? jeu.faits[x.fait] : null, c = (v && v.champs) || {}, autre = ctx.lecture.proprietes || {};
    if (Object.hasOwn(autre, String(c.propriete)) && !memeBien(autre[c.propriete], b.id)) { ecartees.push({ reference: String((v && v.reference) || ''), ailleurs: true }); continue; }
    const s = { arrivee: dateLongue(c.arrivee ?? ''), depart: dateLongue(c.depart ?? '') };
    const t = taxeDite(c);
    if (v && (t.remise || t.retenus)) douteux706(x.fait, SANS_SEJOUR);
    if (jourReel(s.arrivee) && jourReel(s.depart) && !touche(s, an)) {
      ecartees.push({ ...s, reference: String(v.reference || '') });
      if (String(v.date).startsWith(`${an}-`)) { ailleurs.add(v.reference || x.fait); douteux706(x.fait, `séjour d'une autre année, ligne du relevé des paiements à prouver : ${x.raison}`); }
      continue;
    }
    doutes.push(`${(v && v.reference) || 'ligne sans n°'} (relevé des paiements à prouver : ${x.raison})`);
  }
  /** @type {Map<string, { fait: string, frais: number, retenus: boolean }>} */ const paiements = new Map();
  // même réservation payée deux fois avec des dates différentes : dit, quel que soit l'ordre des lignes
  const retenir = (/** @type {any} */ s) => {
    const deja = payes.get(s.reference);
    if (deja && (deja.arrivee !== s.arrivee || deja.depart !== s.depart)) doutes.push(`${s.reference} (dates différentes entre deux paiements)`);
    payes.set(s.reference, s);
  };
  for (const l of jeu.lignes.filter((/** @type {any} */ x) => x.bien && memeBien(x.bien, b.id))) {
    const v = jeu.faits[l.fait];
    if (!v) return ap(`fait d'une ligne du jeu « ${cfg.jeu} » introuvable en base`);
    const s = { reference: String(l.reservation || ''), arrivee: dateLongue(v.champs.arrivee), depart: dateLongue(v.champs.depart) };
    if (!s.reference || !jourReel(s.arrivee) || !jourReel(s.depart)) return ap(`relevé des paiements ${pl} : n° ou dates d'un séjour illisibles`);
    const { remise, retenus } = taxeDite(v.champs);
    const etat = Object.hasOwn(etats, String(v.champs.statut)) ? etats[String(v.champs.statut)] : null;
    // argent de l'exercice sans séjour jugé : une taxe imprimée y compte aussi pour le 706
    if (!touche(s, an)) { ecartees.push(s); ancienne(l.fait, v, s); continue; }
    if ((remise || retenus) && etat === 'annulee') douteux706(l.fait, SANS_SEJOUR);
    if (remise) {
      doutes.push(`${s.reference} (taxe remise à l'exploitant, ou illisible, au relevé des paiements)`);
      douteux706(l.fait, 'taxe remise à l\'exploitant, ou illisible : présence dans le montant brut non lue');
    }
    if (!etat) doutes.push(`${s.reference} (statut inconnu)`);
    else if (etat === 'annulee') { annulee(l.fait, v, s.reference, true); continue; }
    retenir(s);
    const p = paiements.get(s.reference) || { fait: l.fait, frais: 0, retenus: false };
    p.frais += Number.isInteger(l.frais) ? Math.abs(l.frais) : Infinity; p.retenus = p.retenus || retenus; // déduction rendue ou non lue = jamais une taxe « hors du brut »
    paiements.set(s.reference, p);
  }
  // séjour de l'année payé l'année d'avant ou d'après, ou pas encore : absent du jeu de l'exercice, croisé quand même avec le rapport
  const voisins = paiementsVoisins(ctx, jeu);
  for (const { cle, v, s, change } of voisins.lignes) {
    const autre = ctx.lecture.proprietes || {}, k = String(v.champs.propriete), { remise, retenus } = taxeDite(v.champs), payeeIci = String(v.date).startsWith(`${an}-`);
    if (change && [k, String(change.propriete)].some((x) => Object.hasOwn(autre, x) && memeBien(autre[x], b.id))) { doutes.push(`${s.reference || 'ligne sans n°'} (valeurs différentes dans un export plus récent que le jeu de l'exercice)`); if (remise || retenus) douteux706(cle, SANS_SEJOUR); continue; }
    if (Object.hasOwn(autre, k) && !memeBien(autre[k], b.id)) { ecartees.push({ ...s, ailleurs: true }); continue; }
    if (jourReel(s.arrivee) && jourReel(s.depart) && !touche(s, an)) {
      ecartees.push(s);
      if (payeeIci) { ancienne(cle, v, s); douteux706(cle, `${s.reference || 'ligne sans n°'} : payée dans l'année pour un séjour d'une autre année, mais absente du jeu de l'exercice`); }
      continue;
    }
    const etat = Object.hasOwn(etats, String(v.champs.statut)) ? etats[String(v.champs.statut)] : null, nom = s.reference || 'ligne sans n°';
    if (remise) { doutes.push(`${nom} (taxe remise à l'exploitant, ou illisible, au relevé des paiements)`); douteux706(cle, 'taxe remise à l\'exploitant, ou illisible : présence dans le montant brut non lue'); }
    if (payeeIci) doutes.push(`${nom} (payée dans l'année, mais absente du jeu de l'exercice)`);
    if (etat === 'annulee' && Object.hasOwn(autre, k)) {
      if (retenus) douteux706(cle, SANS_SEJOUR);
      annulee(cle, v, s.reference, payeeIci);
      continue;
    }
    if (!s.reference || !jourReel(s.arrivee) || !jourReel(s.depart) || !Object.hasOwn(autre, k) || etat !== 'ok') { doutes.push(`${nom} (payée une autre année ou pas encore : n°, dates, propriété ou statut non lus ou hors de la liste)`); continue; }
    retenir(s);
    if (!v.date) { if (retenus) douteux706(cle, 'colonne « Impôts retenus » non nulle ou illisible sur une ligne pas encore payée : présence de la taxe dans le montant brut non lue'); continue; } // doit être au rapport ; son 706 reste « paiement non lu »
    // mêmes contrôles que le jeu de l'exercice (jeuAbritel)
    if (v.devise !== ctx.lecture.devise || v.champs.brut - v.champs.deductions !== v.champs.paiement) douteux706(cle, `${nom} : devise différente, ou brut − déductions ≠ paiement, sur une ligne payée une autre année`);
    const p = paiements.get(s.reference) || { fait: cle, frais: 0, retenus: false };
    p.frais += Number.isInteger(v.champs.deductions) ? Math.abs(v.champs.deductions) : Infinity; p.retenus = p.retenus || retenus;
    paiements.set(s.reference, p);
  }
  // séjour jugé que ces lignes placent ailleurs (autre bien, autres dates) : dit, jamais écarté en silence
  for (const l of jeu.lignes) if (l.bien && !memeBien(l.bien, b.id)) ecartees.push({ reference: String(l.reservation || ''), ailleurs: true });
  for (const x of ecartees) { const p = payes.get(x.reference) || (duBien.get(x.reference) || [])[0]; if (p && (x.ailleurs || p.arrivee !== x.arrivee || p.depart !== x.depart)) doutes.push(`${x.reference} (autre propriété ou autres dates dans une autre ligne du relevé des paiements)`); }
  if (voisins.manque.length) r.paiements_non_croises = voisins.manque;
  const refs = [...new Set([...payes.keys(), ...duBien.keys()])].sort(), juges = [];
  let taxe = 0, vous = 0;
  for (const ref of refs) {
    const l = toutes.get(ref), p = payes.get(ref); // toutes les lignes du n°, même d'une autre année ou d'un autre bien : une contradiction est dite
    if (!l) { doutes.push(`${ref} (absente du rapport de taxe)`); continue; }
    const s = l[0], raison = refuse(ref, l, p);
    if (raison) { vous += l.reduce((t, x) => t + x.vous_versee, 0); doutes.push(`${ref} (${raison})`); continue; }
    const versee = verseeDe(l), paye = paiements.get(ref);
    taxe += versee; juges.push(s);
    if (paye && paye.retenus) { douteux706(paye.fait, 'colonne « Impôts retenus » non nulle ou illisible : présence de la taxe dans le montant brut non lue'); continue; }
    if (paye && versee > paye.frais) continue;
    // lot A-55d : le rapport de paiement tranche, sauf pour un séjour déjà mis en doute
    const refus = !cfg.paiements ? '' : doutes.some((d) => d.startsWith(`${ref} (`)) ? 'séjour déjà en doute' : preuvePaiement(b, cfg, ctx, s, versee, lus.filter((/** @type {any} */ v) => String(v.reference) === ref));
    if (refus !== null) douteux706(paye ? paye.fait : null, `${paye ? 'la taxe pourrait être comprise dans les déductions, donc dans le montant brut : non lu' : `${ref} : paiement non lu, présence de la taxe dans le produit de l'année non contrôlée`}${refus ? ` (${refus})` : ''}`);
  }
  // séjour payé mais mis en doute : sa taxe n'est pas prouvée hors du montant brut
  const sains = new Set(juges.map((x) => x.reference));
  for (const [ref, p] of paiements) if (!sains.has(ref)) douteux706(p.fait, `${ref} : taxe non prouvée, présence dans le montant brut non lue`);
  Object.assign(r, { reservations: refs.length, avec_taxe: juges.length, taxe_plateforme: taxe, taxe_utilisateur: vous, hors_annee: ailleurs.size, annulees });
  if (doutes.length) return ap(`${doutes.length} séjour(s) sans taxe prouvée : ${liste(doutes)}`);
  if (!refs.length) return ap(`aucun séjour ${pl} lu pour ce bien`);
  const f = releveFiscal(ctx, pl, (ref) => memeBien(ctx.lecture.codes_postaux[ref], b.id));
  if (f.raison) return ap(f.raison);
  Object.assign(r, { nuits: nuits(juges), nuits_relevees: f.nuits, sejours_releves: f.sejours });
  if (Number(f.nuits) > nuits(juges) || Number(f.sejours) > juges.length) return ap(`relevé fiscal annuel : ${f.nuits} nuit(s) et ${f.sejours} séjour(s), plus que ceux jugés (${nuits(juges)} et ${juges.length})`);
  return Object.assign(r, { statut: 'plateforme', raison: `chaque séjour (${juges.length}) a sa taxe perçue et versée par la plateforme au rapport officiel ; rien à reverser par l'exploitant${voisins.manque.length ? ` ; paiements de ${voisins.manque.join(' et ')} non rangés : rapport non croisé avec eux` : ''}` });
}

/** versements Booking lus pour un bien @param {any} ctx @param {string} bien */
export const versementsDe = (ctx, bien) => uniques(ctx.pieces, (p) => p.sorte === 'versements-booking' && memeBien(p.bien, bien));
export const lignesVersements = (/** @type {any[]} */ pieces) => pieces.flatMap((p) => p.faits.map((/** @type {[string, any]} */ [cle, v]) => ({ cle, reference: v.reference, devise: v.devise, date: v.date, montant: v.montant, ...v.champs })));

/**
 * La vente du mois est-elle hors taxe ? Le loyer de l'appli est la facture de la plateforme du mois du départ : ses ventes doivent être, au
 * centime, la somme (Montant + taxe, la taxe étant négative) de tous les séjours du bien partis ce mois. Une facture lue mais à prouver
 * bloque son mois, ou tous les mois si le sien n'est pas lu.
 * @param {string} bien @param {any} cfg @param {any} ctx @param {string} mois @param {any[]} lignes versements lus du bien @param {(l: any) => boolean} retenue
 * @returns {string | null} raison ; null = prouvée
 */
function venteDuMois(bien, cfg, ctx, mois, lignes, retenue) {
  const ids = cfg.jeux || [], jeux = ids.map((/** @type {string} */ id) => ctx.factures[id]);
  if (!ids.length) return 'aucune facture de la plateforme configurée : vente du mois non contrôlée';
  if (jeux.some((/** @type {any} */ j) => !j)) return 'factures de la plateforme pas encore rangées : vente du mois non contrôlée';
  const douteuse = jeux.some((/** @type {any} */ j) => (j.a_prouver || []).some((/** @type {any} */ x) => x.doc && (!x.periode || x.periode === mois)));
  if (douteuse) return `facture de la plateforme à prouver pour ${mois} (ou de mois non lu) : vente du mois non contrôlée`;
  if (jeux.some((/** @type {any} */ j) => !cfg.vente || j.revenu !== cfg.vente)) return 'le loyer lu sur les factures de la plateforme n\'est pas l\'étiquette contrôlée : vente du mois non contrôlée';
  const f = jeux.flatMap((/** @type {any} */ j) => j.lignes).filter((/** @type {any} */ x) => x.periode === mois && memeBien(x.bien, bien));
  if (!f.length) return `facture de la plateforme de ${mois} absente pour ce bien : vente du mois non contrôlée`;
  if (f.length > 1) return `${f.length} factures de la plateforme pour ${mois} : vente du mois non contrôlée`;
  const ventes = f[0].montants && f[0].montants[cfg.vente], l = lignes.filter((x) => String(x.depart).startsWith(`${mois}-`));
  if (!Number.isInteger(ventes)) return `ventes de la facture de ${mois} non lues`;
  if (new Set(l.map((x) => x.reference)).size !== l.length) return `séjour de ${mois} sur deux lignes de versement : vente du mois non contrôlée`;
  if (!l.every(retenue)) return `séjour de ${mois} sans taxe retenue : vente du mois non contrôlée`;
  const brut = l.reduce((t, x) => t + x.montant, 0), taxe = l.reduce((t, x) => t + x.taxe, 0);
  if (ventes === brut + taxe) return null;
  return ventes === brut ? `ventes de la facture de ${mois} égales aux Montants, taxe comprise : la taxe est dans la vente` : `ventes de la facture de ${mois} différentes de la somme des séjours sans la taxe`;
}

/**
 * Lot A-55d : bien dont le loyer de l'appli est le « total perçu » de la conciergerie (autresProfils). Ce total est alors la somme des
 * versements nets (Airbnb + Booking, entreeAutreProfil), déjà sans la taxe retenue ; une facture de la plateforme en plus = compté deux fois.
 * @param {any} b @param {any} autre @param {any} cfg @param {any} ctx @returns {string | null} raison ; null = prouvé
 */
export function loyerPercu(b, autre, cfg, ctx) {
  const f = ctx.factures[autre.total.jeu], jeux = (cfg.jeux || []).map((/** @type {string} */ id) => ctx.factures[id]);
  if (!f || f.revenu !== autre.total.etiquette) return 'le loyer de ce bien n\'est pas le total perçu de la conciergerie';
  if ((f.a_prouver || []).some((/** @type {any} */ x) => x.doc)) return 'facture de la conciergerie à prouver';
  if (ctx.classement && ctx.classement.lignes.some((/** @type {any} */ l) => /^706/.test(String(l.pcg || '')) && l.bien && memeBien(l.bien, b.id))) return 'ligne de banque de ce bien classée au 706 en plus du total perçu : loyer peut-être compté deux fois';
  const double = facturesDuBien(b, jeux);
  if (double) return `${double} : vente peut-être comptée deux fois`;
  const { entree, raison } = entreeAutreProfil(b, autre, ctx);
  return entree ? null : String(raison);
}

/** factures de la plateforme qui concernent, ou pourraient concerner, ce bien @param {any} b @param {any[]} jeux @returns {string | null} */
function facturesDuBien(b, jeux) {
  if (jeux.some((j) => !j)) return 'factures de la plateforme pas encore rangées';
  if (jeux.some((j) => j.lignes.some((/** @type {any} */ x) => !x.bien || memeBien(x.bien, b.id)))) return 'facture de la plateforme lue pour ce bien, ou sans bien';
  return jeux.some((j) => (j.a_prouver || []).some((/** @type {any} */ x) => x.doc && (!x.bien || memeBien(x.bien, b.id)))) ? 'facture de la plateforme à prouver, bien non lu' : null;
}

/**
 * Lot A-55d : aucun séjour de l'année sur cette plateforme. Déclaration écrite en configuration (pièce lue, source, année entière, chaque annonce
 * de conciergerie du bien avec sa preuve) ; tout fait lu qui la contredit gagne.
 * @param {any} b @param {string} pl @param {any} cfg @param {any} ctx @param {any[]} resas relevés des réservations de l'année
 * @returns {{ declaration?: any, raison?: string }}
 */
function sansObjet(b, pl, cfg, ctx, resas) {
  const an = ctx.an, dit = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '', etab = (b.nuits[pl] || []).map(String);
  const d = (ctx.sansObjet || []).find((/** @type {any} */ x) => memeBien(x.bien, b.id) && x.plateforme === pl && x.annee === an);
  if (!d) return {};
  const couvre = (/** @type {string} */ a) => (Array.isArray(d.annonces) ? d.annonces : []).some((/** @type {any} */ x) => dit(x.re) && dit(x.preuve) && new RegExp(x.re).test(a));
  if (!dit(d.piece) || !dit(d.source) || !jourReel(d.du) || !jourReel(d.au) || d.du > `${an}-01-01` || d.au < `${an}-12-31` || !(b.nuits.conciergerie || []).every(couvre)) return { raison: 'déclaration « sans objet » incomplète (pièce, source, année entière, chaque annonce)' };
  if (resas.some((p) => !(String(p.modifie || '').slice(0, 10) > `${an}-12-31`))) return { raison: 'relevé des réservations enregistré avant la fin de l\'année, ou sans date' };
  const vers = versementsDe(ctx, b.id);
  if (vers.some((p) => p.illisible) || lignesVersements(vers).length) return { raison: 'versement de la plateforme lu, ou illisible, pour ce bien' };
  const fact = facturesDuBien(b, (cfg.jeux || []).map((/** @type {string} */ id) => ctx.factures[id]));
  if (fact) return { raison: fact };
  if (!ctx.classement) return { raison: 'banque pas encore classée' };
  if (ctx.classement.lignes.some((/** @type {any} */ l) => (cfg.reglesBanque || []).includes(l.regle) && (!l.bien || memeBien(l.bien, b.id)))) return { raison: 'virement de la plateforme sur ce bien, ou sans bien' };
  const fiscal = uniques(ctx.nuits, (x) => x.sorte === 'annuel' && x.plateforme === pl);
  if (!fiscal.length || fiscal.some((x) => x.illisible)) return { raison: 'relevé fiscal annuel absent ou illisible' };
  if (fiscal.some((x) => x.faits.some((/** @type {[string, any]} */ [, v]) => etab.includes(String(v.reference)) && (v.champs.nuits !== 0 || v.champs.sejours !== 0)))) return { raison: 'séjours au relevé fiscal annuel pour ce bien' };
  return { declaration: d };
}

/** @param {any} b @param {string} pl @param {any} cfg @param {any} ctx */
export function depuisVersements(b, pl, cfg, ctx) {
  const an = ctx.an, r = /** @type {any} */ ({ bien: b.id, plateforme: pl, source: cfg.releve });
  const ap = (/** @type {string} */ raison) => Object.assign(r, { statut: 'a-prouver', raison });
  const resas = uniques(ctx.nuits, (p) => p.sorte === 'sejours' && p.plateforme === pl), etab = (b.nuits[pl] || []).map(String);
  if (!resas.length) return ap(`relevé des réservations ${pl} ${an} absent (jeu « nuits »)`);
  if (resas.some((p) => p.illisible)) return ap(`relevé des réservations ${pl} ${an} illisible`);
  // le relevé des réservations et le relevé fiscal comptent par date de départ : un séjour de fin d'année peut n'être que dans le relevé voisin
  const voisines = (ctx.nuitsVoisines || []).map((/** @type {any} */ x) => ({ an: x.an, pieces: uniques(x.pieces, (p) => p.sorte === 'sejours' && p.plateforme === pl) }));
  const illisible = voisines.find((/** @type {any} */ x) => x.pieces.some((/** @type {any} */ p) => p.illisible));
  if (illisible) return ap(`relevé des réservations ${pl} ${illisible.an} illisible : séjours à cheval non croisés`);
  const manque = [an - 1, an + 1].filter((a) => !voisines.some((/** @type {any} */ x) => x.an === a && x.pieces.length));
  if (manque.length) r.reservations_non_croisees = manque;
  const st = ctx.lecture.statutsBooking || {}, lues = reservations(pl, ctx), tous = lues.filter((s) => touche(s, an));
  const inconnus = [...new Set(tous.map((s) => String(s.etablissement)).filter((x) => !ctx.etablissements.includes(x)))];
  if (inconnus.length) return ap(`relevé des réservations ${pl} : établissement(s) ${liste(inconnus)} d'aucun bien de la configuration`);
  const lus = tous.filter((s) => etab.includes(String(s.etablissement)));
  const ok = lus.filter((s) => st[s.statut] === 'ok');
  Object.assign(r, { reservations: ok.length, annulees: lus.filter((s) => st[s.statut] === 'annulee').length });
  if (lus.some((s) => !Object.hasOwn(st, s.statut))) return ap(`relevé des réservations ${pl} : statut inconnu de la configuration`);
  if (!ok.length) {
    const { declaration: d, raison } = sansObjet(b, pl, cfg, ctx, resas);
    if (d) return Object.assign(r, { statut: 'sans-objet', piece: d.piece, raison: `aucun séjour ${pl} de ce bien en ${an} : ${d.source} (${d.piece})${manque.length ? ` ; réservations de ${manque.join(' et ')} non rangées : séjours à cheval non croisés avec elles` : ''}` });
    if (raison) return ap(`aucun séjour ${pl} lu pour ce bien, absence non prouvée : ${raison}`);
  }
  if (!ok.length) return ap(`aucun séjour ${pl} lu pour ce bien : l'absence de séjour n'est pas prouvée (établissement absent des relevés, versements peut-être faits à une conciergerie : son rapport de chaque annonce est à fournir)`);
  const pieces = versementsDe(ctx, b.id);
  if (!pieces.length) return ap(`récapitulatifs des versements ${pl} ${an} absents pour ce bien`);
  if (pieces.some((p) => p.illisible)) return ap(`récapitulatif des versements ${pl} illisible : ${pieces.find((p) => p.illisible).illisible}`);
  const lignes = lignesVersements(pieces), par = parRef(lignes), refs = new Set(ok.map((s) => s.reference));
  const autres = new Set(lignesVersements(uniques(ctx.pieces, (p) => p.sorte === 'versements-booking' && !memeBien(p.bien, b.id))).map((x) => x.reference));
  /** @type {string[]} */ const doutes = [], juges = /** @type {any[]} */ ([]);
  let taxe = 0;
  for (const [ref, l] of par) if (!refs.has(ref) && l.some((x) => touche(x, an))) doutes.push(`${ref} (versée, sans séjour au relevé des réservations)`);
  for (const s of ok) {
    const l = par.get(s.reference) || [], x = l[0];
    if (lues.some((o) => o.reference === s.reference && ['statut', 'arrivee', 'depart', 'etablissement'].some((k) => o[k] !== s[k]))) { doutes.push(`${s.reference} (statuts, dates ou établissements différents entre deux relevés des réservations)`); continue; }
    if (autres.has(s.reference)) { doutes.push(`${s.reference} (versement du même n° rangé pour un autre bien)`); continue; }
    if (l.length !== 1 || ok.filter((o) => o.reference === s.reference).length !== 1) { doutes.push(`${s.reference} (${l.length} ligne(s) de versement, une attendue)`); continue; }
    if (x.arrivee !== s.arrivee || x.depart !== s.depart || ecartJours(s.arrivee, s.depart) !== s.nuits) { doutes.push(`${s.reference} (dates ou nuits différentes)`); continue; }
    if (cfg.attendu.type !== x.type || cfg.attendu.statut !== x.statut || cfg.attendu.statut_paiement !== x.statut_paiement || x.devise !== ctx.lecture.devise) { doutes.push(`${s.reference} (type, statut, paiement ou devise hors de la liste)`); continue; }
    if (!(x.taxe < 0)) { doutes.push(`${s.reference} (aucune taxe retenue par la plateforme)`); continue; }
    if (x.montant + x.taxe + x.commission + x.frais !== x.net) { doutes.push(`${s.reference} (Montant + taxe + commission + frais ≠ net)`); continue; }
    taxe -= x.taxe; juges.push(s);
  }
  // 706 : le net versé (sans la taxe) doit être, au centime, une ligne de banque reconnue par une règle de la plateforme (un loyer du même
  // montant ne prouve rien), chaque ligne du versement doit montrer sa taxe retenue, et la vente ne doit pas contenir la taxe : ligne classée
  // en compte intermédiaire = la vente est la facture du mois du départ (venteDuMois) ; ligne classée au 706 = la vente est le net lui-même,
  // admis seulement si aucune facture de la plateforme n'est configurée (sinon la même vente pourrait être comptée deux fois)
  const regles = cfg.reglesBanque || [], sure = (/** @type {any} */ l) => l.statut === 'classee' && l.journal_ok === true;
  const banque = ctx.classement ? ctx.classement.lignes.filter((/** @type {any} */ l) => (/^706/.test(String(l.pcg || '')) || l.type === 'intermediaire') && regles.includes(l.regle) && sure(l) && l.bien && memeBien(l.bien, b.id)) : [], pris = new Set();
  const retenue = (/** @type {any} */ x) => x.taxe < 0 && x.devise === ctx.lecture.devise && x.montant + x.taxe + x.commission + x.frais === x.net;
  // bien dont le loyer est le total perçu de la conciergerie (lot A-55d) : null = prouvé ; undefined = un autre bien, règle du mois
  const autre = (ctx.autresProfils || []).find((/** @type {any} */ x) => memeBien(x.bien, b.id)), percu = autre ? loyerPercu(b, autre, cfg, ctx) : undefined;
  for (const v of new Set(lignes.filter((l) => String(l.date).startsWith(`${an}-`)).map((l) => l.versement))) {
    const l = lignes.filter((x) => x.versement === v), net = l.reduce((t, x) => t + x.net, 0);
    if (!l.every(retenue)) { ctx.aProuver706(b.id, pl, l[0].cle, 'versement dont une ligne n\'a pas de taxe retenue (nulle, positive, autre devise ou net différent) : la taxe est peut-être dans le net versé'); continue; }
    const trouve = banque.find((/** @type {any} */ x) => !pris.has(x.id) && x.montant === net && x.date >= l[0].date && x.date <= plusJours(l[0].date, cfg.delaiBanque));
    if (!trouve) { ctx.aProuver706(b.id, pl, l[0].cle, 'taxe comprise dans le Montant imprimé ; net versé introuvable au centime sur une ligne de banque de la plateforme'); continue; }
    pris.add(trouve.id);
    const mois = [...new Set(l.map((x) => String(x.depart).slice(0, 7)))].sort(), direct = /^706/.test(String(trouve.pcg || ''));
    const refus = direct ? ((cfg.jeux || []).length || autre ? 'versement classé au 706 alors que le loyer vient des factures de la plateforme ou de la conciergerie : vente peut-être comptée deux fois' : null) : percu === null ? null : mois.map((m) => venteDuMois(b.id, cfg, ctx, m, lignes, retenue)).find(Boolean) || percu;
    if (refus) ctx.aProuver706(b.id, pl, l[0].cle, refus);
  }
  // nuits de l'année versées une autre année : produit de l'année quand même (décision « lmnp-sejours-a-cheval »), sans ligne de banque de l'année
  for (const x of lignes.filter((l) => touche(l, an) && !String(l.date).startsWith(`${an}-`))) ctx.aProuver706(b.id, pl, x.cle, 'séjour de l\'année versé une autre année : taxe comprise dans le Montant imprimé, produit de l\'année non contrôlé en banque');
  const horsAnnee = lignes.filter((l) => !touche(l, an) && String(l.date).startsWith(`${an}-`)).length;
  if (horsAnnee) r.hors_annee = horsAnnee;
  Object.assign(r, { avec_taxe: juges.length, taxe_plateforme: taxe });
  if (doutes.length) return ap(`${doutes.length} séjour(s) sans taxe prouvée : ${liste(doutes)}`);
  const f = releveFiscal(ctx, pl, (ref) => etab.includes(ref));
  if (f.raison) return ap(f.raison);
  // un seul et même ensemble de séjours donne les nuits ET le nombre ; seul un séjour à cheval sur deux années peut en être absent
  const cheval = juges.filter((s) => s.arrivee < `${an}-01-01` || s.depart > `${an}-12-31`);
  /** @type {any[][]} */ let ensembles = [[]];
  for (const c of cheval) ensembles = ensembles.flatMap((e) => [e, [...e, c]]);
  const bon = ensembles.find((e) => juges.length - e.length === f.sejours && nuits(juges) - nuits(e) === f.nuits);
  Object.assign(r, { nuits: nuits(juges), nuits_relevees: f.nuits, sejours_releves: f.sejours, hors_releve_fiscal: bon ? bon.map((s) => s.reference) : null });
  if (!bon) return ap(`relevé fiscal annuel : ${f.nuits} nuit(s) et ${f.sejours} séjour(s) ; jugés : ${nuits(juges)} et ${juges.length}`);
  return Object.assign(r, { statut: 'plateforme', raison: `chaque séjour (${juges.length}) a sa taxe retenue par la plateforme ; nuits et séjours égaux au relevé fiscal annuel${bon.length ? ` (sauf ${bon.length} à cheval sur deux années)` : ''}${manque.length ? ` ; réservations de ${manque.join(' et ')} non rangées : séjours à cheval non croisés avec elles` : ''}` });
}

/**
 * Export Airbnb d'un autre profil : entrée de même forme que le jeu « airbnb », ou la raison du doute.
 * @param {any} b @param {any} cfg @param {any} ctx @returns {{ entree?: any, raison?: string }}
 */
export function entreeAutreProfil(b, cfg, ctx) {
  const an = ctx.an, pieces = uniques(ctx.pieces, (p) => p.sorte === cfg.releve && memeBien(p.bien, b.id));
  if (!pieces.length) return { raison: `export Airbnb du profil qui porte l'annonce, postérieur au 31/12/${an}, absent` };
  const max = pieces.map((p) => String(p.jour || '')).sort().pop(), e = pieces.filter((p) => String(p.jour || '') === max);
  if (e.length !== 1 || e[0].illisible) return { raison: e.length !== 1 ? 'deux exports Airbnb du même jour' : `export Airbnb illisible : ${e[0].illisible}` };
  const types = ctx.lecture.typesAirbnb || {}, lignes = [], faits = /** @type {Record<string, any>} */ ({});
  const tot = exportTropTot(max, e[0].faits, types, an), cheval = lignesACheval(e[0].faits, an, { [b.id]: cfg.annonce }, ctx.lecture);
  if (tot || cheval.raison) return { raison: tot || cheval.raison };
  let paye = 0;
  for (const [cle, v] of e[0].faits) {
    const c = v.champs;
    if (c.type === PAYOUT) continue;
    // la fin du séjour donne l'exercice, comme le jeu « airbnb » (séjour à cheval : lignesACheval) ; le paiement sert au total perçu dans l'année
    if (!jourReel(c.fin) || !jourReel(v.date)) return { raison: 'export Airbnb : date d\'une ligne illisible' };
    const dansAn = c.fin.startsWith(`${an}-`), payeDansAn = v.date.startsWith(`${an}-`);
    if (!dansAn && !payeDansAn) continue;
    if (!bienDeAnnonce({ [b.id]: cfg.annonce }, v.libelle_imprime)) return { raison: 'export Airbnb : annonce inconnue de la configuration' };
    if (!Object.hasOwn(types, String(c.type)) || v.devise !== ctx.lecture.devise || c.illisible) return { raison: 'export Airbnb : type, devise ou montant d\'une ligne hors de la liste ou illisible' };
    if ((c.frais_service != null) !== types[String(c.type)].frais) return { raison: 'export Airbnb : frais de service absents, ou imprimés sur un type de ligne qui n\'en a pas' };
    if (payeDansAn) { if (!Number.isInteger(c.montant_ligne)) return { raison: 'export Airbnb : Montant d\'une ligne absent ou illisible' }; paye += c.montant_ligne; }
    if (dansAn) { lignes.push({ fait: cle, bien: b.id, type: c.type, brut: c.revenus_bruts, frais: c.frais_service, reservation: v.reference }); faits[cle] = v; }
  }
  // complet : Airbnb + Booking payés dans l'année = total perçu imprimé par la conciergerie, au centime
  const fact = ctx.factures[cfg.total.jeu];
  if (fact && fact.lignes.some((/** @type {any} */ x) => !x.bien)) return { raison: `facture sans bien dans le jeu « ${cfg.total.jeu} » : peut-être celle de ce bien` };
  const l = fact ? fact.lignes.filter((/** @type {any} */ x) => x.bien && memeBien(x.bien, b.id)) : [];
  if (l.length !== 1 || !Number.isInteger(l[0].montants && l[0].montants[cfg.total.etiquette])) return { raison: `total perçu dans l'année non lu sur la facture annuelle (jeu « ${cfg.total.jeu} »)` };
  const vers = versementsDe(ctx, b.id);
  if (!vers.length || vers.some((p) => p.illisible)) return { raison: 'versements Booking de ce bien absents ou illisibles : total perçu non contrôlé' };
  const booking = lignesVersements(vers).filter((x) => String(x.date).startsWith(`${an}-`)).reduce((t, x) => t + x.net, 0);
  if (paye + booking !== l[0].montants[cfg.total.etiquette]) return { raison: 'Airbnb + Booking payés dans l\'année ≠ total perçu imprimé par la conciergerie : une autre source existe peut-être' };
  return { entree: { jeu: e[0].doc, lignes: [...lignes, ...cheval.lignes], faits: { ...faits, ...cheval.faits }, a_cheval: cheval.lignes.length, tous: e[0].faits } };
}

/** séjours payés en direct déclarés pour l'année : la taxe serait due par l'exploitant @param {any} b @param {any} ctx */
export function sejoursDirects(b, ctx) {
  // séjours déclarés sous cette année, ou sous une autre mais qui la touchent
  const l = Object.entries(b.nuits.directs || {}).flatMap(([a, x]) => (Array.isArray(x) ? x.filter((s) => a === String(ctx.an) || touche(s, ctx.an)) : []));
  if (!l.length) return null;
  ctx.aProuver706(b.id, DIRECTS, null, 'encaissement direct : taxe de séjour comprise ou non dans la somme reçue, non lu');
  return { bien: b.id, plateforme: DIRECTS, statut: 'a-prouver', source: 'config/lmnp.json › biens[].nuits.directs', reservations: l.length, raison: `${l.length} séjour(s) payé(s) sans plateforme : ${l.map((s) => s.raison).join(' ; ')} ; s'il a eu lieu, la taxe est à reverser par l'exploitant` };
}
