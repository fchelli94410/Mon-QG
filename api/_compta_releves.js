// D248 (Franck 15/12/2026 12 h 21 : « tout chiffre … une preuve incontestable : pièce + mouvement bancaire ») : relevés de
// versement des plateformes et rapports de la conciergerie, lus dans les dossiers du bien (comme api/_lmnp_nuits.js), mis sous une
// forme unique pour api/_compta_paiements.js › rapprocherLoyers (étape 0) :
//   lignes = [{ payeur, bien, mois, loyer, retenues, versement }] (centimes) ; versements = [{ id, payeur, du, au, centimes }].
// Quel fichier, quel lecteur et quel bien : config/lmnp.json › nuits.<clé> (motif du fichier), nuits.versements.<clé>.type
// (« etablissement », « logement », « rapport »)
// et biens[].nuits.<clé> (identifiant de l'établissement, nom du logement, nom de la propriété). Aucun nom écrit ici (T13, IND1).
// Fichier ou ligne illisible : dit dans erreurs, jamais lu à moitié ; un versement dont une ligne manque ne prouve rien.
import { lireReleveBooking } from './_compta_releve_booking.js';
import { lireReleveAirbnb } from './_compta_releve_airbnb.js';
import { lireReleveAbritel } from './_compta_releve_abritel.js';
import { lireRapportConciergerie } from './_compta_releve_conciergerie.js';
import { lireCompteRenduGerance, lireReleveImmeuble } from './_compta_releve_gerance.js';

const LECTEURS = { etablissement: lireReleveBooking, logement: lireReleveAirbnb, hebergement: lireReleveAbritel }; // D340 : hebergement = relevé Abritel
const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const GERANCE = { du: '10', au: '01' }; // D252 : virement du gérant sans état récapitulatif, du 10 du mois au 1er du suivant
const moisSuivant = (/** @type {string} */ m) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
// Délai banque vu sur les relevés 2026 : versement d'une plateforme crédité 0 à 5 jours après sa date ; rapport du mois M de la
// conciergerie versé du 1er au 6 de M + 1 (docs/DECISIONS.md D248). Fenêtres un peu plus larges, montant au centime exigé.
const DELAI = { avant: 1, apres: 7 }, RAPPORT = { du: '01', au: '10' };
/** D340 : gabarits <an> et <aa> d'un chemin de dossier. Pur. @param {string} d @param {number} an */
export const dossierDeLAn = (d, an) => String(d).replace(/<an>/g, String(an)).replace(/<aa>/g, String(an).slice(-2));
export const LECTURE_VERSION = 'D348-1', CLE_CACHE = 'releves:lus'; // D252 : date des dépenses du relevé d'immeuble (après 'D250-1') ; D253 : CRG de plusieurs folios ; D254 : « par vos soins » pour ordre (tout relire) ; D343 : récapitulatif seul au sens inconnu ; D348 : Payout Airbnb sans référence

/**
 * Pur. lus = { [clé]: [{ nom, res }] } (res = sortie du lecteur) ; rapports = sorties de lireRapportConciergerie ;
 * biens = config/lmnp.json › biens ; regles = config/lmnp.json › nuits.
 * gerance = sorties de lireCompteRenduGerance, une par fichier (D249) ; immeubles = sorties de lireReleveImmeuble (D250).
 * @param {{ lus?: Record<string, {nom: string, res: any}[]>, rapports?: any[], gerance?: any[], immeubles?: any[], biens: any[], regles: any }} p
 */
export function normaliserReleves({ lus = {}, rapports = [], gerance = [], immeubles = [], biens, regles }) {
  /** @type {any[]} */ const lignes = [];
  /** @type {any[]} */ const versements = [];
  /** @type {string[]} */ const erreurs = [];
  /** @type {any[]} */ const debitsMandant = [];
  /** @type {any[]} */ const recettesLotMandant = []; // D379 : autres recettes d'un lot lues (ex. « Entretien divers » refacturé au locataire)
  const nomDe = (/** @type {any} */ b) => b.nomCourt || b.nom;
  for (const [cle, fichiers] of Object.entries(lus)) {
    // D340 : n° de l'hébergement aussi dans nuits.versements.<clé>.biens (id du bien → n° lus sur la pièce), sans toucher biens[]
    const parBien = (((regles && regles.versements) || {})[cle] || {}).biens || {};
    const bienDe = (/** @type {string} */ x) => biens.find((b) => (b.nuits && Array.isArray(b.nuits[cle]) && b.nuits[cle].includes(x)) || (Array.isArray(parBien[b.id]) && parBien[b.id].map(String).includes(String(x)))) || null;
    const vus = new Set();
    // relecture D340 : relevé Abritel (une ligne = une réservation) : une réservation citée en erreur dans UN fichier (annulée,
    // taxe, devise…) n'est prise dans aucun autre fichier de la même clé
    const typeCle = (((regles && regles.versements) || {})[cle] || {}).type;
    const erreursCle = typeCle === 'hebergement' ? fichiers.flatMap((x) => (x.res && x.res.erreurs) || []).map(String) : [];
    for (const { nom, res } of fichiers) {
      erreurs.push(...(res.erreurs || []));
      // même versement dans deux exports : pris une fois (le 1er fichier sans erreur sur lui) ; versement cité par une erreur : pas pris
      const cite = (/** @type {string} */ ref) => new RegExp(`(^|[^\\w])${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w]|$)`);
      // autres mouvements d'un versement : ajustement de commission = retenue du mois de SA réservation (même n° de référence dans le
      // même versement, sinon le versement ne prouve rien) ; dépôt de garantie reçu = pas un loyer (laissé hors loyers : la
      // trésorerie n'en est jamais gonflée) ; garantie rendue ou autre nature : le versement ne prouve rien (relecture D248)
      const ajout = /** @type {any[]} */ ([]);
      const malPlaces = new Set();
      for (const x of res.autres || []) {
        if (!x.centimes) continue;
        if (/garantie/i.test(x.nature)) { if (x.centimes < 0) malPlaces.add(x.ref); continue; } // garantie rendue : le crédit ne couvre plus les loyers
        // mois LU : celui de la réservation même (n° de référence) dans ce versement, jamais un mois voisin
        // mois LU : celui de SA réservation dans ce même versement ; réservation absente de tout le relevé (séjour d'une année close)
        // et citée par aucune erreur : le mois des séjours de ce versement, seulement s'ils sont tous de ce mois ET du mois de la date du
        // versement (l'ajustement reste dans le groupe que ce versement prouve) ; sinon le versement ne prouve rien (relecture D248)
        const ici = (res.lignes || []).filter((l) => l.ref === x.ref && l.cleBien === x.cleBien);
        const ms = [...new Set(ici.filter((l) => x.numero && l.numero === x.numero).map((l) => l.mois))];
        const absente = !!x.numero && !(res.lignes || []).some((l) => l.numero === x.numero) && !(res.erreurs || []).some((e) => String(e).includes(x.numero));
        const vx = (res.versements || []).find((v) => v.ref === x.ref), mv = vx ? String(vx.date || '').slice(0, 7) : null;
        const mi = [...new Set(ici.map((l) => l.mois))];
        const mois = ms.length === 1 ? ms[0] : !ms.length && absente && mi.length === 1 && mi[0] === mv ? mv : null;
        if (/commission/i.test(x.nature) && mois) ajout.push({ cleBien: x.cleBien, mois, loyer: 0, retenues: -x.centimes, ref: x.ref, ajustement: String(x.numero || '') }); // D485 : n° cité par la ligne (celui de la facture ajustée)
        else malPlaces.add(x.ref);
      }
      const fautifs = new Set((res.versements || []).filter((v) => [...(res.erreurs || []), ...erreursCle].some((e) => cite(v.ref).test(String(e))) || malPlaces.has(v.ref)).map((v) => v.ref));
      for (const v of res.versements || []) {
        if (vus.has(v.ref) || fautifs.has(v.ref)) continue;
        vus.add(v.ref);
        const id = `${cle}|${v.ref}`;
        versements.push({ id, payeur: cle, du: plus(v.date, -DELAI.avant), au: plus(v.date, DELAI.apres), centimes: v.centimes, fichier: nom });
        for (const l of [...(res.lignes || []), ...ajout].filter((x) => x.ref === v.ref)) {
          const b = bienDe(l.cleBien);
          lignes.push({ payeur: cle, bien: b ? nomDe(b) : null, mois: l.mois, loyer: l.loyer, retenues: l.retenues, versement: id, fichier: nom, cleBien: l.cleBien, ...(l.ajustement !== undefined ? { ajustement: l.ajustement } : {}), ...(l.arrondi ? { arrondi: l.arrondi } : {}) }); // D360
        }
      }
    }
  }
  // Conciergerie : un versement par mois = Σ « montant dû » de tous ses rapports du mois (un rapport illisible = pas de versement)
  const parMois = new Map();
  const types = (regles && regles.versements) || {};
  const cleConc = Object.keys(types).find((k) => types[k] && types[k].type === 'rapport') || null;
  const deja = new Map();
  for (const r of rapports.slice().sort((a, b) => String(a.fichier).localeCompare(String(b.fichier)))) {
    erreurs.push(...(r.erreurs || []));
    const k = `${r.source}|${r.mois}`;
    if (!r.mois) continue;
    // même propriété, même mois : copie identique lue une fois ; montants différents (version corrigée ?) = mois sans versement
    const doublon = `${k}|${r.propriete}`, empreinte = `${r.encaisse}|${r.retenues}|${r.du}`;
    if (deja.has(doublon)) {
      if (deja.get(doublon) !== empreinte) { erreurs.push(`${r.fichier} : deux rapports ${r.mois} de « ${r.propriete} » aux montants différents`); parMois.get(k).ok = false; }
      continue;
    }
    deja.set(doublon, empreinte);
    if (!parMois.has(k)) parMois.set(k, { source: r.source, mois: r.mois, du: 0, ok: true, rs: [] });
    const g = parMois.get(k);
    if ((r.erreurs || []).length || r.du === null || r.encaisse === null || r.retenues === null || !r.source) g.ok = false;
    else { g.du += r.du; g.rs.push(r); }
  }
  for (const g of parMois.values()) {
    const id = `${g.source}|${g.mois}`, m1 = moisSuivant(g.mois);
    if (g.ok && g.du > 0) versements.push({ id, payeur: g.source, du: `${m1}-${RAPPORT.du}`, au: `${m1}-${RAPPORT.au}`, centimes: g.du, fichier: g.rs.map((r) => r.fichier).join(' + ') });
    for (const r of g.rs) {
      const b = cleConc ? biens.find((x) => x.nuits && Array.isArray(x.nuits[cleConc]) && x.nuits[cleConc].includes(r.propriete)) : null;
      lignes.push({ payeur: g.source, bien: b ? nomDe(b) : null, mois: g.mois, loyer: r.encaisse, retenues: r.retenues, versement: g.ok ? id : null, fichier: r.fichier });
    }
  }
  // D249 : comptes-rendus de gérance (un fichier par compte, état récapitulatif à part). Un versement = l'état récapitulatif (virement
  // total, tous comptes du gérant, hors LMNP compris) quand chaque compte d'un bien suivi qu'il cite a son compte-rendu lu au même
  // montant, du mois du « Fait le » (versé du « Fait le » − 2 à + 10) ; un compte-rendu sans état récapitulatif ne prouve rien (date non lue). Compte avec d'autres mouvements (report du mois d'avant…) : ne prouve rien (pas loyer − retenues).
  const cg = Object.keys(types).find((k) => types[k] && types[k].type === 'gerance') || null;
  if (cg && gerance.length) {
    const payeur = String(types[cg].payeur || cg), comptesDe = types[cg].comptes || {};
    const bienDuCompte = (/** @type {string} */ c) => biens.find((x) => Array.isArray(comptesDe[x.id]) && comptesDe[x.id].includes(c)) || null;
    const lots = new Map(), recaps = new Map();
    for (const r of gerance.slice().sort((a, b) => String(a.fichier).localeCompare(String(b.fichier)))) {
      erreurs.push(...(r.erreurs || []));
      if ((r.erreurs || []).length) continue;
      for (const l of r.lots || []) {
        if (!l.compte || !r.mois) continue;
        const k = `${r.mois}|${l.compte}`, e = `${l.loyer}|${l.retenues}|${l.verse}|${(l.autres || []).length}`;
        if (lots.has(k) && lots.get(k).e !== e) { lots.get(k).ko = true; erreurs.push(`${r.fichier} : deux comptes-rendus ${r.mois} du compte ${l.compte} aux montants différents`); continue; }
        if (!lots.has(k)) lots.set(k, { ...l, mois: r.mois, e, fichier: r.fichier, recap: null });
      }
      if ((r.comptes || []).length && r.faitLe && r.versement && r.versement.centimes > 0) recaps.set(`${r.faitLe}|${r.versement.centimes}`, { ...r });
    }
    for (const rc of recaps.values()) {
      const m0 = rc.faitLe.slice(0, 7);
      if (rc.signeInconnu) { // D343 : sens de chaque compte lu sur son CRG du mois (tous fichiers) ; un compte non lu ou un écart = rien
        const vals = rc.comptes.map((/** @type {any} */ c) => { const l = lots.get(`${m0}|${c.compte}`); return c.centimes === 0 ? 0 : l && !l.ko && typeof l.verse === 'number' && Math.abs(l.verse) === c.centimes ? l.verse : null; });
        // D363 : compte hors LMNP (jamais un compte d'un bien suivi) sans son CRG du mois : son sens est celui, unique, qui fait le
        // virement lu (Σ = virement au centime) ; deux sens possibles ou un compte suivi non lu = rien
        const inconnus = vals.map((v, i) => (v === null && !bienDuCompte(rc.comptes[i].compte) && !lots.has(`${m0}|${rc.comptes[i].compte}`) ? i : -1)).filter((i) => i >= 0);
        if (inconnus.length && inconnus.length <= 4 && vals.every((v, i) => v !== null || inconnus.includes(i))) {
          const connus = vals.reduce((/** @type {number} */ a, v) => a + (v || 0), 0), ok = [];
          for (let b = 0; b < (1 << inconnus.length); b++) { const t = inconnus.reduce((a, i, k) => a + ((b >> k) & 1 ? -1 : 1) * rc.comptes[i].centimes, connus); if (t === rc.versement.centimes) ok.push(b); }
          if (ok.length === 1) inconnus.forEach((i, k) => { vals[i] = ((ok[0] >> k) & 1 ? -1 : 1) * rc.comptes[i].centimes; });
        }
        if (vals.some((v) => v === null) || vals.reduce((a, v) => a + v, 0) !== rc.versement.centimes) { erreurs.push(`${rc.fichier} : somme des comptes ≠ virement ${(rc.versement.centimes / 100).toFixed(2)} € (CRG du mois manquant ou différent)`); continue; }
      }
      // comptes d'un bien suivi (biens[].releves) : leur compte-rendu lu au même montant est exigé ; les autres comptes (hors LMNP)
      // sont lus sur l'état récapitulatif lui-même (Σ comptes = virement, contrôlé par le lecteur)
      const suivis = rc.comptes.filter((/** @type {any} */ c) => bienDuCompte(c.compte));
      // relecture D249 : un seul mois, celui du « Fait le » lu sur la pièce ; compte-rendu revendiqué par deux récapitulatifs = aucun
      const pris = suivis.map((/** @type {any} */ c) => { const l = lots.get(`${m0}|${c.compte}`); return l && !l.ko && l.verse === c.centimes ? l : null; });
      if (!suivis.length || pris.some((l) => !l)) continue;
      if (pris.some((l) => l.recap)) { pris.forEach((l) => { l.ko = true; }); erreurs.push(`${rc.fichier} : compte-rendu ${m0} cité par deux états récapitulatifs`); continue; }
      const id = `${cg}|${rc.faitLe}|${rc.versement.centimes}`;
      versements.push({ id, payeur, du: plus(rc.faitLe, -2), au: plus(rc.faitLe, 10), centimes: rc.versement.centimes, fichier: rc.fichier });
      for (const l of pris) l.recap = id;
    }
    // D252 : mois sans état récapitulatif : le virement du gérant = Σ « à votre crédit » des comptes-rendus du mois de TOUS ses comptes
    // lus (compte du bien et comptes hors LMNP, nuits.versements.<clé>.dossiers), crédit cherché du 10 du mois au 1er du suivant
    // (virements 2026 vus du 16 au 26 du mois du compte-rendu ; relecture : jamais le virement du mois voisin, même montant fixe) ;
    // un compte-rendu manquant donne une autre somme : aucun crédit au centime, rien de prouvé. Compte en double différent, autre
    // mouvement (report…) ou mois déjà cité par un état récapitulatif : rien.
    const parMoisG = new Map();
    for (const l of lots.values()) { if (!parMoisG.has(l.mois)) parMoisG.set(l.mois, []); parMoisG.get(l.mois).push(l); }
    for (const [m, ls] of parMoisG) {
      const suivis = ls.filter((/** @type {any} */ l) => bienDuCompte(l.compte));
      if (!suivis.length || ls.some((/** @type {any} */ l) => l.recap || l.ko || typeof l.verse !== 'number' || (l.autres || []).some((/** @type {any} */ a) => a.centimes))) continue;
      const total = ls.reduce((/** @type {number} */ a, /** @type {any} */ l) => a + l.verse, 0);
      if (!(total > 0)) continue;
      const id = `${cg}|${m}|${total}`;
      versements.push({ id, payeur, du: `${m}-${GERANCE.du}`, au: `${moisSuivant(m)}-${GERANCE.au}`, centimes: total, fichier: ls.map((/** @type {any} */ l) => l.fichier).join(' + ') });
      for (const l of suivis) l.recap = id;
    }
    for (const l of lots.values()) {
      const b = bienDuCompte(l.compte);
      if (!b) continue;
      const id = l.recap; // relecture D249 : ni état récapitulatif ni somme du mois (D252) : aucun versement
      const sain = !l.ko && !(l.autres || []).some((/** @type {any} */ a) => a.centimes);
      lignes.push({ payeur, bien: nomDe(b), mois: l.mois, loyer: l.loyer, retenues: l.retenues, versement: sain ? id : null, fichier: l.fichier });
    }
  }
  // D250 (coordinateur 15/12 20 h 51 : « compte du gérant, comme un expert-comptable ») : relevé mensuel du compte mandant d'une
  // agence (loyers encaissés par l'agence pour le propriétaire, honoraires prélevés, virements au propriétaire). Ce compte est tenu
  // comme un compte bancaire du bien : le loyer encaissé sur le compte mandant est prouvé par le relevé lui-même (pièce ET
  // mouvement), sans virement au centime (l'agence paie aussi des charges et vire des acomptes : jamais loyer − retenues).
  // Seulement un relevé lu sans aucune erreur (tous ses totaux retombent au centime) ; bien = celui dont le motif
  // (nuits.versements.<clé>.immeubles.<id du bien>) est dans le nom de l'immeuble lu ; même mois lu deux fois : pris une fois s'il
  // est identique, sinon rien de ce mois.
  const ci = Object.keys(types).find((k) => types[k] && types[k].type === 'immeuble') || null;
  if (ci && immeubles.length) {
    const payeur = String(types[ci].payeur || ci), motifs = types[ci].immeubles || {};
    const bienDeImm = (/** @type {string} */ nom) => { const bs = biens.filter((x) => typeof motifs[x.id] === 'string' && new RegExp(motifs[x.id], 'i').test(String(nom || ''))); return bs.length === 1 ? bs[0] : null; };
    const parMois = new Map();
    for (const r of immeubles.slice().sort((a, b) => String(a.fichier).localeCompare(String(b.fichier)))) {
      erreurs.push(...(r.erreurs || []));
      if ((r.erreurs || []).length || !r.mois) continue;
      const b = bienDeImm(r.immeuble);
      if (!b) { erreurs.push(`${r.fichier} : immeuble « ${r.immeuble || '?'} » rattaché à aucun bien (ou à plusieurs)`); continue; }
      const k = `${nomDe(b)}|${r.mois}`, e = JSON.stringify((r.lots || []).map((/** @type {any} */ l) => [l.lot, l.loyer, l.retenues]));
      if (parMois.has(k)) { const x = parMois.get(k); if (x.e !== e && !x.ko) { x.ko = true; erreurs.push(`${r.fichier} : deux relevés ${r.mois} aux montants différents`); } continue; }
      parMois.set(k, { b, r, e, ko: false });
    }
    for (const [k, { b, r, ko }] of parMois) {
      if (ko) continue;
      const lots = (r.lots || []).filter((/** @type {any} */ l) => l.loyer > 0);
      if (!lots.length) continue;
      // relecture D250 : dépense payée par l'agence sur le compte mandant (appel de fonds, travaux…) = un débit de ce compte, lu sur le
      // relevé (debitsMandant) : relié à sa charge du registre comme un débit bancaire (api/_compta_paiements.js › relierPaiements) ;
      // si l'une n'est reliée à aucune charge, le mois ne prouve rien (api/_compta_cashflow.js), jamais une sortie oubliée
      const depenses = [...(r.autres || []), ...lots.flatMap((/** @type {any} */ l) => l.autres || [])].filter((/** @type {any} */ a) => a.centimes < 0);
      const id = `${ci}|${k}`;
      versements.push({ id, payeur, mandant: true, mois: r.mois, centimes: lots.reduce((a, /** @type {any} */ l) => a + l.loyer - l.retenues, 0), fichier: r.fichier });
      for (const a of depenses) debitsMandant.push({ date: /^\d{4}-\d\d-\d\d$/.test(String(a.date)) ? a.date : null, /* date non lue : jamais reliée, le mois reste non prouvé */ montant: -a.centimes / 100, sens: 'debit', libelle: a.libelle, compte: `compte du gérant ${payeur}`, bien: nomDe(b), versement: id, fichier: r.fichier });
      for (const l of lots) lignes.push({ payeur, bien: nomDe(b), mois: r.mois, loyer: l.loyer, retenues: l.retenues, versement: id, fichier: r.fichier });
      for (const l of lots) for (const a of (l.autres || [])) if (a.centimes > 0) recettesLotMandant.push({ gerant: ci, bien: nomDe(b), mois: r.mois, centimes: a.centimes, libelle: a.libelle, lot: l.lot, fichier: r.fichier });
    }
  }
  return { lignes: lignes.filter((l) => l.bien), versements, erreurs, debitsMandant, recettesLotMandant };
}

/**
 * Lecture OneDrive (serveur), sur le modèle de api/_lmnp_nuits.js › nuitsLMNP (mêmes dossiers, mêmes fichiers).
 * Cache (relecture D248 : 1er calcul > 45 s en prod) : la lecture de chaque fichier est gardée dans qg_etat (« releves:lus »),
 * repérée par son id, sa date de modification, sa taille et son empreinte OneDrive : un fichier inchangé n'est ni retéléchargé
 * ni relu ; un fichier modifié est relu. LECTURE_VERSION change quand un lecteur change (tout est relu). Panne du cache = relu.
 * @param {any} at @param {{ an: number, biens?: any[], regles?: any, lister?: Function, telecharger?: Function, textePdf?: Function, ocr?: Function, cache?: { lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any> } | null }} o
 */
export async function relevesVersements(at, o) {
  const { LMNP: CFG } = await import('./_config.js');
  const an = Number(o.an), regles = o.regles || CFG.nuits || {};
  const biens = (o.biens || CFG.biens).filter((/** @type {any} */ b) => b.nuits || Object.values(regles.versements || {}).some((/** @type {any} */ v) => v && ((v.comptes && v.comptes[b.id]) || (v.immeubles && v.immeubles[b.id]) || (v.biens && v.biens[b.id]))));
  const lister = o.lister || (async () => {
    const L = await import('./_lmnp.js'), vus = new Map(), erreurs = [], pannes = /** @type {string[]} */ ([]);
    // D252 : dossiers propres à un type de pièce (comptes-rendus des autres comptes du gérant, hors LMNP)
    // D340 : gabarits <an> (2026) et <aa> (26) dans ces dossiers (dossier de l'année, ex. « LMNP<aa>/Recettes »)
    const extra = Object.values(regles.versements || {}).flatMap((/** @type {any} */ v) => (v && Array.isArray(v.dossiers) ? v.dossiers : [])).map((/** @type {string} */ d) => dossierDeLAn(d, an));
    for (const d of [...new Set([...biens.flatMap((/** @type {any} */ b) => L.dossiersLus(b, an)), ...extra])]) {
      const r = await L.fichiersDe(at, d).catch((/** @type {any} */ e) => { if (e.reconnect) throw e; erreurs.push(`${d} : ${e.message}`); pannes.push(`${d} : ${e.message}`); return { fichiers: [] }; });
      if ((/** @type {any} */ (r)).absent && extra.includes(d)) erreurs.push(`${d} : dossier introuvable (nuits.versements › dossiers)`); // relecture D252
      for (const f of r.fichiers) vus.set(f.id, f);
    }
    return { fichiers: [...vus.values()], erreurs, pannes };
  });
  const telecharger = o.telecharger || (async (/** @type {any} */ f) => (await (await import('./_pieces.js')).telechargerParId(at, f)).contenu);
  const textePdf = o.textePdf || (async (/** @type {any} */ buf) => (await import('./_pj.js')).textePDFBrut(buf));
  const { fichiers, erreurs, pannes: dossiersEnPanne = [] } = await lister();
  // D485 : lectures ratées (passagères), à part des erreurs de contenu ; cle null = un dossier entier
  const pannes = dossiersEnPanne.map((/** @type {string} */ message) => ({ cle: /** @type {string | null} */ (null), message }));
  const cache = o.cache !== undefined ? o.cache : await import('./_souvenirs.js').then((S) => ({ lire: S.etatLire, ecrire: S.etatEcrire }), () => null);
  const ancien = cache ? await cache.lire(`${CLE_CACHE}:${an}`).catch(() => null) : null;
  const garde = ancien && ancien.v === LECTURE_VERSION && ancien.f && typeof ancien.f === 'object' ? ancien.f : {};
  /** @type {Record<string, any>} */ const neuf = {};
  let change = false;
  const repere = (/** @type {any} */ f) => (f.modifie || f.empreinte ? `${f.id}|${f.modifie || ''}|${f.taille || ''}|${f.empreinte || ''}` : null);
  // lecture d'un fichier, gardée si le fichier est repérable (date ou empreinte) ; une panne de téléchargement n'est jamais gardée
  // relecture : clé avec le lecteur (un fichier pris par deux motifs) ; résultat avec une erreur jamais gardé (panne passagère de
  // lecture du PDF = relu la fois suivante)
  const lu = async (/** @type {any} */ f, /** @type {string} */ type, /** @type {(buf: any) => Promise<any>} */ lire) => {
    const k0 = repere(f), k = k0 ? `${type}|${k0}` : null;
    if (k && garde[k] !== undefined) { neuf[k] = garde[k]; return garde[k]; }
    const r = await lire(await telecharger(f));
    if (k && !(r && Array.isArray(r.erreurs) && r.erreurs.length)) { neuf[k] = r; change = true; }
    return r;
  };
  /** @type {Record<string, {nom: string, res: any}[]>} */ const lus = {};
  const rapports = [], gerance = /** @type {any[]} */ ([]), immeubles = /** @type {any[]} */ ([]);
  const anDuNom = (/** @type {string} */ n) => { const m = /(20\d\d)/.exec(n); return m ? Number(m[1]) : null; };
  for (const [cle, r] of Object.entries(regles.versements || {})) {
    const m = r && typeof r.re === 'string' ? r : regles[cle], re = m instanceof RegExp ? m : m && typeof m.re === 'string' ? new RegExp(m.re, 'i') : null;
    if (!re || !r || !r.type) continue;
    const fs = fichiers.filter((/** @type {any} */ f) => re.test(f.nom) && (anDuNom(f.nom) === null || Math.abs(/** @type {number} */ (anDuNom(f.nom)) - an) <= 1))
      .filter((/** @type {any} */ f) => !(r.sauf && new RegExp(r.sauf, 'i').test(f.nom)))
      .sort((/** @type {any} */ a, /** @type {any} */ b) => String(b.nom).localeCompare(String(a.nom))); // export le plus récent d'abord
    const lire = LECTEURS[/** @type {'etablissement'|'logement'|'hebergement'} */ (r.type)];
    for (let i = 0; i < fs.length; i += 5) {
      await Promise.all(fs.slice(i, i + 5).map(async (/** @type {any} */ f) => {
        try {
          if (lire) (lus[cle] ||= []).push({ nom: f.nom, res: await lu(f, `${cle}|${r.type}`, async (buf) => lire(buf.toString('utf8'), f.nom)) });
          else if (r.type === 'rapport') rapports.push(await lu(f, `${cle}|${r.type}`, async (buf) => lireRapportConciergerie((await textePdf(buf)) || [], f.nom)));
          else if (r.type === 'gerance') gerance.push(await lu(f, `${cle}|${r.type}`, async (buf) => lireCompteRenduGerance((await textePdf(buf)) || [], f.nom)));
          else if (r.type === 'immeuble') immeubles.push(await lu(f, `${cle}|${r.type}`, async (buf) => {
            // relevé scanné (pas de texte dans le PDF) : texte de l'OCR gardé par le robot des fiches ; un OCR mal lu ne passe pas
            // les contrôles du lecteur (tous les totaux au centime) et ne prouve donc rien
            const t = (await textePdf(buf)) || [];
            const vide = (Array.isArray(t) ? t.join('') : String(t)).replace(/\s/g, '').length < 50;
            const ocr = vide && f.id ? (await (o.ocr || (async (/** @type {string} */ id) => (await (await import('./_scans.js')).textesLus([id])).textes.get(id)))(f.id).catch(() => null)) : null;
            return lireReleveImmeuble(ocr || t, f.nom);
          }));
        } catch (e) { if (/** @type {any} */ (e).reconnect) throw e; const message = `${f.nom} : ${/** @type {Error} */ (e).message}`; erreurs.push(message); pannes.push({ cle, message }); }
      }));
    }
    if (lus[cle]) lus[cle].sort((a, b) => b.nom.localeCompare(a.nom));
  }
  if (cache && (change || Object.keys(neuf).length !== Object.keys(garde).length)) await cache.ecrire(`${CLE_CACHE}:${an}`, { v: LECTURE_VERSION, f: neuf }).catch(() => null);
  const n = normaliserReleves({ lus, rapports, gerance, immeubles, biens, regles });
  return { ...n, erreurs: [...erreurs, ...n.erreurs], pannes, fichiers: fichiers.length };
}

// relecture D346 : relevés de versement lus une fois par minute et par année (dépôt du robot, etat_lmnp et /compta dans la même minute)
const MEMO_RELEVES = new Map();
/** @param {any} at @param {number} an */
export function relevesMemo(at, an) {
  const m = MEMO_RELEVES.get(an);
  if (m && Date.now() - m.t < 60e3) return m.p;
  const p = relevesVersements(at, { an });
  MEMO_RELEVES.set(an, { t: Date.now(), p }); p.catch(() => MEMO_RELEVES.delete(an));
  return p;
}
