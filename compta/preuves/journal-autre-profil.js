// Lot arles-brut-1 (23/12/2026) : loyers bruts et commissions d'un bien loué par une conciergerie à facture annuelle, dont l'annonce
// Airbnb est sur un autre profil (config/taxe-tva.json › taxeSejour.autresProfils). Documents déjà rangés en faits par le jeu « taxe-tva » :
// export Airbnb de ce profil et récapitulatifs des versements Booking. Règle : config/decisions-compta.json › lmnp-loyers-bruts-commissions.
//  - rien n'est écrit si loyerPercu (compta/faits/taxe-releves.js) refuse : total perçu différent, facture Booking du bien, 706 en banque ;
//  - un séjour est prouvé si son document est sans doute ET si son versement entier est UN crédit de banque, au centime ; sinon à prouver ;
//  - ce qui n'est pas écrit est dans « ecartees » avec sa raison. Fonctions pures, montants en centimes. Cas : docs/lancements/LOT-arles-brut-1.json.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { PAYOUT } from '../faits/airbnb.js';
import { parPosition } from '../faits/nuits.js';
import { VERSION_TAXE_TVA } from '../faits/taxe-tva.js';
import { entreeAutreProfil, lignesVersements, loyerPercu, versementsDe } from '../faits/taxe-releves.js';
import { compteLoyer, motifDe } from './journal-plateformes.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const AIRBNB = req('../../config/intermediaires.json').sources.find((/** @type {any} */ s) => s.id === 'airbnb'), TAXE = req('../../config/taxe-tva.json').taxeSejour;
const COMMISSION = req('../../config/plan-comptable-lmnp.json').charges.regles.find((/** @type {any} */ x) => x.categorie === 'Commissions'), REG = req('../../config/fin-lmnp.json').regularisation;
export const VERSION_AUTRE_PROFIL = 'journal-autre-profil-1';
/** part de la configuration qui décide de ces écritures (son empreinte va dans les sources du journal) */
export const CONFIG_AUTRE_PROFIL = [TAXE.autresProfils, TAXE.plateformes.booking, AIRBNB.banque, AIRBNB.nuits];
/** jeux de factures dont le jeu « taxe-tva » doit avoir lu la même version @param {any} taxe config taxeSejour */
export const jeuxAutreProfil = (taxe) => [...new Set([...(taxe.autresProfils || []).map((/** @type {any} */ x) => x.total.jeu), ...((taxe.plateformes.booking || {}).jeux || [])])].map(String).sort();

const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const plusJours = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** lignes et versements d'un export Airbnb : chaque « Payout » est suivi des lignes qu'il contient @param {[string, any][]} faits @param {any} devise */
function versementsAirbnb(faits, devise) {
  /** @type {any[]} */ const versements = [], lignes = [];
  /** @type {any} */ let cours = null;
  for (const [cle, v] of parPosition(faits)) {
    const c = v.champs;
    if (c.type === PAYOUT) { cours = { date: v.date, montant: c.verse, somme: 0, vide: true, illisible: !!c.illisible || v.devise !== devise }; versements.push(cours); continue; }
    if (cours) { cours.vide = false; if (v.date !== cours.date) cours.illisible = true; if (entier(c.montant_ligne)) cours.somme += c.montant_ligne; else cours.illisible = true; }
    const sejour = AIRBNB.nuits.sejour.includes(c.type), frais = c.frais_service ?? null;
    lignes.push({ cle, code: v.reference, debut: c.debut, fin: c.fin, brut: c.revenus_bruts, frais: frais ?? 0, net: c.montant_ligne, date: v.date, versement: cours, non: null,
      doutes: [...(sejour && Object.hasOwn(AIRBNB.nuits.statuts, String(c.statut)) ? [] : ['nature non lue : résolution ou réservation annulée payée']), ...(sejour && (frais < 0 || !(c.revenus_bruts > 0) || !(c.fin > c.debut)) ? ['signe de la commission ou dates du séjour inattendus'] : [])] });
  }
  // un long séjour a plusieurs versements ; même numéro et même montant = peut-être la même ligne deux fois
  for (const l of lignes) if (lignes.some((x) => x !== l && x.code === l.code && x.brut === l.brut && x.debut === l.debut)) l.doutes.push('même réservation et même montant sur deux lignes');
  return { versements, lignes };
}

/** même forme pour les récapitulatifs Booking : un versement = un identifiant de paiement @param {any[]} lus @param {any} cfg @param {any} devise */
function versementsBooking(lus, cfg, devise) {
  /** @type {Map<string, any>} */ const par = new Map();
  const lignes = lus.map((x) => {
    const v = par.get(x.versement) || { date: x.date, montant: 0, somme: 0, vide: false, illisible: false }; par.set(x.versement, v);
    if (entier(x.net)) { v.montant += x.net; v.somme += x.net; } else v.illisible = true;
    if (v.date !== x.date || !x.versement) v.illisible = true;
    const a = cfg.attendu, doutes = [];
    if (a.type !== x.type || a.statut !== x.statut || a.statut_paiement !== x.statut_paiement || x.devise !== devise) doutes.push('type, statut, paiement ou devise hors de la liste');
    if (x.commission > 0 || x.frais > 0 || !(x.depart > x.arrivee)) doutes.push('signe de la commission ou dates du séjour inattendus');
    if (x.taxe === 0) doutes.push('taxe de séjour imprimée à zéro');
    const non = !entier(x.taxe) || x.taxe > 0 ? 'taxe de séjour absente, illisible ou positive : loyer non calculable' : lus.filter((y) => y.reference === x.reference).length > 1 ? 'même numéro de réservation sur deux lignes de versement' : null;
    return { cle: x.cle, code: x.reference, debut: x.arrivee, fin: x.depart, brut: x.montant + x.taxe, frais: -(x.commission + x.frais), net: x.net, date: x.date, versement: v, doutes, non };
  });
  return { versements: [...par.values()], lignes };
}

/** pourquoi le versement n'est pas prouvé en banque ; null = un seul crédit, au centime, que rien d'autre ne réclame
 * @param {any} v @param {any[]} credits lignes sûres @param {any[]} tous toutes les lignes de banque de la plateforme, sûres ou non @param {any[]} rivaux tous les versements de la plateforme @param {number} delai @param {number} an */
function doutePaiement(v, credits, tous, rivaux, delai, an) {
  if (!v || !dateOk(v.date) || v.illisible || v.vide || !entier(v.montant)) return 'versement absent, sans date ou illisible dans le document';
  if (v.somme !== v.montant) return 'versement imprimé différent de la somme de ses lignes';
  if (!v.date.startsWith(`${an}-`)) return 'versement hors de l\'exercice : non contrôlé en banque';
  const dans = (/** @type {any} */ x, /** @type {any} */ l) => x.montant === l.montant && dateOk(x.date) && l.date >= x.date && l.date <= plusJours(x.date, delai), trouves = credits.filter((l) => dans(v, l));
  if (!trouves.length) return 'versement introuvable au centime en banque';
  return tous.filter((l) => dans(v, l)).length > 1 || rivaux.some((x) => x !== v && (dans(x, trouves[0]) || (x.montant === v.montant && !dateOk(x.date)) || (!entier(x.montant) && dans({ ...x, montant: v.montant }, trouves[0])))) ? 'rapprochement ambigu : plusieurs versements ou crédits du même montant' : null;
}

/** pourquoi rien ne peut être écrit pour ce bien, ou null @param {any} b @param {any} autre @param {any} e @param {any} ctx */
function refusBien(b, autre, e, ctx) {
  const { an, taxeTva, config, jeux } = e, v = taxeTva && taxeTva.valeur, r = e.sejoursARecevoir, booking = config.taxe.plateformes.booking;
  if (v.version_code !== VERSION_TAXE_TVA) return 'jeu « taxe-tva » d\'une autre version : jeu périmé';
  if (['nuits', ...jeuxAutreProfil(config.taxe)].some((id) => ((v.cles_jeux || {})[id] ?? null) !== (jeux[id] ? jeux[id].cle : null))) return 'jeu « taxe-tva » calculé sur d\'autres jeux : jeu périmé';
  if (!e.liasseFraiche || !Array.isArray(e.od) || !r || r.erreur || r.an !== an || !Array.isArray(r.sejours)) return 'liasse périmée, écritures de fin d\'année ou séjours à recevoir absents : double compte avec le 418 non vérifiable';
  if (!Array.isArray(e.classement)) return 'classement de la banque non fourni';
  if (!Array.isArray(e.piecesDebits)) return 'pièces reliées non lues : commission peut-être déjà en charge';
  const deJeu = new Set((booking.jeux || []).flatMap((/** @type {string} */ id) => (jeux[id] && jeux[id].valeur.docs) || []).map((/** @type {any} */ d) => String(d && d.id))), motifs = [motifDe('airbnb'), motifDe('booking-saint-maurice')];
  if (e.piecesDebits.some((/** @type {any} */ x) => (!x.vendeur || motifs.some((m) => m.test(String(x.vendeur)))) && !deJeu.has(String(x.cle).split('#')[0]))) return 'pièce d\'une plateforme, ou sans vendeur, reliée à un débit : commission peut-être déjà en charge';
  const siennes = ctx.pieces.filter((/** @type {any} */ p) => memeBien(p.bien, b.id));
  if (siennes.some((/** @type {any} */ p) => p.illisible || !p.faits.length)) return 'pièce illisible ou document sans aucun fait en base';
  if (!compteLoyer(b.id, e.biensConnus || [])) return 'bien sans compte de loyer unique';
  return loyerPercu(b, autre, booking, ctx);
}

/** @param {any} b @param {any} autre @param {any} e */
function familles(b, autre, e) {
  const { an, config, jeux } = e, booking = config.taxe.plateformes.booking, debutAn = `${an}-01-01`, finAn = `${an}-12-31`, suivant = `${an + 1}-01-01`;
  const neuve = (/** @type {string} */ pf) => /** @type {any} */ ({ famille: `${pf}-${b.id}`, etat: 'complete', raisons: [], lignes: 0, brut: 0, ecrites: 0, brut_ecrit: 0, prouvees: 0, brut_prouve: 0, ecartees: 0, brut_ecarte: 0, brut_a_cheval: 0, produit_manquant: [], biens: [b.id] });
  const fermer = (/** @type {string} */ etat, /** @type {string} */ raison) => ['airbnb', 'booking'].map((pf) => ({ f: { ...neuve(pf), etat, raisons: [raison] }, od: [], ecartees: [], ecrits: [] }));
  if (!e.taxeTva || !e.taxeTva.valeur || !e.taxeTva.valeur.entrees) return fermer('absente', 'jeu « taxe-tva » absent');
  const factures = Object.fromEntries(jeuxAutreProfil(config.taxe).filter((id) => jeux[id]).map((id) => { const v = jeux[id].valeur; return [id, { jeu: jeux[id].cle, lignes: v.lignes || [], a_prouver: v.a_prouver || [], revenu: v.revenu || null }]; }));
  const ctx = { an, pieces: e.pieces || [], factures, classement: { lignes: e.classement || [] }, lecture: config.lecture };
  const refus = refusBien(b, autre, e, ctx);
  if (refus) return fermer('refusee', refus);

  const { entree } = entreeAutreProfil(b, autre, ctx), principal = Array.isArray(e.airbnbPrincipal) ? versementsAirbnb(e.airbnbPrincipal, config.lecture.devise) : null, compte = compteLoyer(b.id, e.biensConnus);
  const possible = (/** @type {string[]} */ regles) => e.classement.filter((/** @type {any} */ l) => l && regles.includes(l.regle) && l.montant > 0 && (!l.bien || memeBien(l.bien, b.id)));
  const sure = (/** @type {any} */ l) => l && l.statut === 'classee' && l.journal_ok === true && /#0$/.test(String(l.id)) && l.montant > 0 && dateOk(l.date);
  const a = versementsAirbnb(entree.tous, config.lecture.devise), k = versementsBooking(lignesVersements(versementsDe(ctx, b.id)), booking, config.lecture.devise);
  const plateformes = [
    { pf: 'airbnb', nom: autre.nom, compte: e.comptes.airbnb, delai: AIRBNB.banque.apresJours, ...a, rivaux: principal && [...a.versements, ...principal.versements], pris: new Set((principal ? principal.lignes : []).map((x) => x.code)), tous: possible([autre.regle]), credits: possible([autre.regle]).filter(sure) },
    { pf: 'booking', nom: 'booking', compte: e.comptes['booking-saint-maurice'], delai: booking.delaiBanque, ...k, rivaux: k.versements, pris: new Set(), tous: possible(booking.reglesBanque), credits: possible(booking.reglesBanque).filter((/** @type {any} */ l) => sure(l) && l.bien) }
  ];
  return plateformes.map((p) => {
    const f = neuve(p.pf), od = /** @type {any[]} */ ([]), ecartees = /** @type {any[]} */ ([]), ecrits = /** @type {string[]} */ ([]);
    if (!p.compte) return { f: { ...f, etat: 'refusee', raisons: ['compte intermédiaire absent de la configuration'] }, od, ecartees, ecrits };
    const incomplet = (/** @type {string} */ r) => { f.etat = 'incomplete'; if (!f.raisons.includes(r)) f.raisons.push(r); };
    const couple = e.taxeTva.valeur.taxe_sejour.filter((/** @type {any} */ x) => memeBien(x.bien, b.id) && x.plateforme === p.nom), taxeOk = couple.length === 1 && couple[0].statut === 'plateforme';
    if (!taxeOk) incomplet('taxe de séjour, ou séjour sans versement, à prouver dans le jeu « taxe-tva »');
    for (const l of p.lignes) {
      const datee = dateOk(l.debut) && dateOk(l.fin);
      if (datee && !String(l.date).startsWith(`${an}-`) && (l.fin <= debutAn || l.debut > finAn)) continue; // ni séjour ni versement de l'exercice
      f.lignes += 1; if (entier(l.brut)) f.brut += l.brut;
      const non = !datee ? 'dates du séjour illisibles' : l.non || (![l.brut, l.frais, l.net].every(entier) ? 'montant illisible' : l.brut - l.frais !== l.net ? 'net imprimé différent de brut moins commission' : !l.brut && !l.frais ? 'brut et commission nuls : rien à écrire'
        : e.sejoursARecevoir.sejours.some((/** @type {any} */ s) => s.plateforme === p.pf && s.code === l.code) ? 'séjour présent dans les séjours à recevoir (418)' : p.pris.has(l.code) ? 'même réservation déjà lue sur le profil principal'
          : l.fin <= debutAn ? 'séjour entièrement de l\'exercice précédent' : l.debut > finAn ? 'séjour entièrement de l\'exercice suivant' : l.fin === suivant && l.debut >= debutAn ? 'produit entier de l\'exercice, non écrit : séjour parti le 1er janvier suivant' : l.fin > finAn ? 'séjour à cheval sur la clôture, non écrit : produit de l\'exercice trop faible' : null);
      if (non) { f.ecartees += 1; if (entier(l.brut)) f.brut_ecarte += l.brut; ecartees.push({ famille: f.famille, source: String(l.cle), montant: entier(l.brut) ? l.brut : null, raison: non }); incomplet('lignes écartées : voir la liste'); continue; }

      const paiement = doutePaiement(l.versement, p.credits, p.tous, p.rivaux || [], p.delai, an), doutes = [...l.doutes, ...(taxeOk ? [] : ['taxe de séjour à prouver pour ce couple']), ...(p.rivaux ? [] : ['versements du profil principal non lus : unicité du crédit non contrôlée']), ...(paiement ? [paiement] : [])];
      if (l.debut < debutAn) { doutes.push('nuits d\'un autre exercice comprises, produit peut-être déjà compté l\'an dernier'); f.brut_a_cheval += l.brut; }
      doutes.forEach(incomplet);
      const x = { statut: doutes.length ? 'a-prouver' : 'reliee', raison: doutes.join(' ; ') || null }, jambe = (/** @type {string} */ c, /** @type {number} */ m) => ({ compte: c, debit: Math.max(m, 0), credit: Math.max(-m, 0), ...x });
      od.push({ journal: REG.journal_od, date: l.fin, piece: String(l.code || l.cle), source: `autre-profil|${an}|${l.cle}`, lib: `Loyer et commission ${p.pf}`, statut: x.statut,
        lignes: [jambe(p.compte, l.net), jambe(String(COMMISSION.compte), l.frais), jambe(/** @type {string} */ (compte), -l.brut)].filter((y) => y.debit || y.credit) });
      f.ecrites += 1; f.brut_ecrit += l.brut; ecrits.push(`${p.pf}|${l.code}`);
      if (!doutes.length) { f.prouvees += 1; f.brut_prouve += l.brut; }
    }
    return { f, od, ecartees, ecrits };
  });
}

/**
 * Écritures de loyers et commissions des biens d'un autre profil ; jamais une exception ({ od: [], erreur }).
 * @param {{ an: number, comptes: Record<string, string>, biensConnus: any[] | null, config: any, taxeTva: { cle: string, valeur: any } | null, jeux: Record<string, { cle: string, valeur: any } | null>, pieces: any[],
 *   airbnbPrincipal: [string, any][] | null, liasseFraiche: boolean, sejoursARecevoir: any, od: any[] | null, classement: any[], piecesDebits: { cle: string, vendeur: any }[] | null }} e
 *   config : configTaxeTva() ; jeux : nuits et jeux de factures ; pieces : pièces du jeu « taxe-tva » de ces biens, avec leurs faits ; airbnbPrincipal : faits de l'export du profil principal (null = non lu)
 * @returns {{ version: string, od: any[], familles: any[], ecartees: any[], ecrits: string[], erreur?: string }} ecrits : « plateforme|numéro »
 */
export function ecrituresAutreProfil(e) {
  try {
    const r = (e.config.taxe.autresProfils || []).flatMap((/** @type {any} */ autre) => familles({ id: autre.bien }, autre, e));
    return { version: VERSION_AUTRE_PROFIL, od: r.flatMap((/** @type {any} */ x) => x.od).sort((/** @type {any} */ a, /** @type {any} */ b) => parTexte(a.source, b.source)), familles: r.map((/** @type {any} */ x) => x.f), ecartees: r.flatMap((/** @type {any} */ x) => x.ecartees), ecrits: r.flatMap((/** @type {any} */ x) => x.ecrits) };
  } catch (x) { return { version: VERSION_AUTRE_PROFIL, od: [], familles: [], ecartees: [], ecrits: [], erreur: String((x && /** @type {any} */ (x).message) || x) }; }
}
