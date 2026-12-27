// Lot A24b, action 24 (22/12/2026) : produits à recevoir des plateformes à la clôture (compte 418) : séjours dont des nuits sont passées
// au 31/12 et que la plateforme a versés après. Séjours pris dans le jeu « nuits » (seul lecteur des séjours : compta/faits/nuits.js) ;
// dates et montants des versements pris dans les faits « airbnb » et « abritel » des mêmes documents. Partage par nuits, arrondi,
// comparaison au FEC et contrôle : regularisation.js, jamais refaits ici. Rien n'est deviné : séjour sans versement lu, versé en
// plusieurs fois, contradictoire ou absent d'une source = cause écrite, total dit incomplet. Lot A77s (étape 77, b9) : un versement
// daté après le 31/12 est cherché dans la banque de l'année suivante (versement entier qui contient le séjour, jamais le montant du seul
// séjour) : retrouvé = séjour « prouve » avec la ligne citée ; sinon « à prouver ». Contrôle seul, aucune écriture nouvelle. Aucune part privée : le loyer d'un séjour est un produit entier.
import { createRequire } from 'node:module';
import { regularisationLmnp, controlerRegularisation } from './regularisation.js';
import { dateLongue } from './pieces.js';
import { dateOk } from './ligne-fec.js';
import { parPosition } from '../faits/nuits.js';
import { lignesUniques } from '../faits/abritel.js';
import { PAYOUT } from '../faits/airbnb.js';
import { jourSuivant } from '../../api/_lmnp_nuits.js';
import { cleDoc } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').regularisation;
const SOURCES = req('../../config/intermediaires.json').sources;
const COMPTE = '418', LUES = ['airbnb', 'abritel'];
/** nuits à partir desquelles Airbnb peut payer un séjour par mensualités : jamais partagé */
export const LONG_SEJOUR = 28;
export const VERSION_SEJOURS_A_RECEVOIR = 'sejours-a-recevoir-2';
const entier = (/** @type {any} */ n) => (Number.isSafeInteger(n) ? n : null);
const plus = (/** @type {string} */ d, /** @type {number} */ n) => { let x = d; for (let i = 0; i < n; i += 1) x = jourSuivant(x); return x; };
const fr = (/** @type {string} */ d) => d.split('-').reverse().join('/');

/** séjours distincts du jeu « nuits » (un séjour est listé dans chaque mois qu'il touche) ; même n° sur deux biens = douteux @param {any} nuits */
function sejoursDuJeu(nuits) {
  /** @type {Map<string, any>} */ const par = new Map();
  for (const b of nuits.biens) for (const m of b.mois) for (const s of m.reservations) {
    const k = `${s.plateforme}|${s.code}`, deja = par.get(k);
    if (!deja) par.set(k, { ...s, bien: b.bien });
    else if (deja.bien !== b.bien || deja.arrivee !== s.arrivee || deja.depart !== s.depart) deja.douteux = true;
  }
  return [...par.values()];
}

/** faits des documents d'où viennent les séjours du jeu « nuits » (un document par export) @param {any} fx @param {any} nuits
 * @returns {Promise<Record<string, [string, any][][]>>} */
export async function lireFaitsSejours(fx, nuits) {
  /** @type {Record<string, [string, any][][]>} */ const out = {};
  /** @type {any[]} */ let cles = [];
  // jeu mal formé : aucun document à lire ; l'erreur est dite par le calcul (sejoursARecevoirSur), pas prise pour une base en panne
  try { cles = nuits ? sejoursDuJeu(nuits).flatMap((s) => s.sources || []) : []; } catch { return out; }
  for (const type of LUES) {
    const docs = new Set(cles.map((/** @type {any} */ c) => new RegExp(`^fait:${type}:([^:]+):[^:]+:([^:]+)$`).exec(String(c))).filter(Boolean).map((/** @type {any} */ m) => cleDoc(m[1], m[2])));
    out[type] = await Promise.all([...docs].map((d) => fx.faitsDuDoc(type, d, { max: 50000 })));
  }
  return out;
}

/** lignes de réservation d'une plateforme, même forme pour les deux (montants non lus = null) @param {string} pf @param {[string, any][][]} docs @param {any} src */
function lignesDe(pf, docs, src) {
  if (pf === 'abritel') {
    const { uniques } = lignesUniques(docs.map((faits, i) => ({ doc: `d${i}`, modifie: null, faits: parPosition(faits) })));
    // ligne pas encore payée (date vide) à côté d'une ligne payée : gardée, donc « versement non lu » (un solde peut rester dû)
    return uniques.map(({ cle, v }) => ({ cle, code: v.reference, date: v.date, devise: v.devise, sejour: true, debut: dateLongue(v.champs.arrivee) || null,
      brut: entier(v.champs.brut), frais: entier(v.champs.deductions), net: entier(v.champs.paiement) }));
  }
  return docs.flatMap((faits) => parPosition(faits)).filter(([, v]) => v.champs.type !== PAYOUT).map(([cle, v]) => {
    const c = v.champs, brut = entier(c.revenus_bruts), frais = entier(c.frais_service), sejour = src.nuits.sejour.includes(c.type);
    // anciens faits « v1 » : montant de la ligne absent, net = bruts − frais ; frais absents = net non lu, jamais 0
    return { cle, code: v.reference, date: v.date, devise: v.devise, sejour, debut: c.debut || null, brut, frais,
      net: entier(c.montant_ligne) ?? (brut !== null && frais !== null ? brut - frais : sejour ? null : brut) };
  });
}

/** versements entiers d'une plateforme encore en route possible au 31/12 (délai de banque de la config) @param {string} pf
 * @param {[string, any][][]} docs @param {any} src @param {string} fin */
function versementsRecents(pf, docs, src, fin) {
  const recent = (/** @type {any} */ d) => dateOk(d) && d <= fin && plus(d, src.banque.apresJours) >= fin;
  if (pf === 'abritel') return lignesDe(pf, docs, src).filter((x) => recent(x.date) && x.net !== 0).map((x) => ({ plateforme: pf, date: x.date, montant: x.net, devise: x.devise, codes: [x.code] }));
  /** @type {any[]} */ const out = [];
  for (const faits of docs) {
    /** @type {any} */ let cours = null;
    // l'export imprime chaque versement (« Payout ») puis les réservations qu'il contient
    for (const [, v] of parPosition(faits)) {
      if (v.champs.type === PAYOUT) { cours = { plateforme: pf, date: v.date, montant: entier(v.champs.verse), devise: v.devise, codes: [] }; out.push(cours); } else if (cours) cours.codes.push(v.reference);
    }
  }
  return out.filter((x) => recent(x.date) && x.montant !== 0);
}

/** versements entiers datés après le 31/12, avec la somme des nets de leurs lignes (null si une ligne n'est pas lue) : Abritel = la ligne
 * de paiement elle-même ; Airbnb = chaque « Payout » et les réservations imprimées sous lui @param {string} pf @param {[string, any][][]} docs
 * @param {any[]} lus lignes de lignesDe @param {string} fin */
function versementsApres(pf, docs, lus, fin) {
  const apres = (/** @type {any} */ d) => dateOk(d) && d > fin;
  if (pf === 'abritel') return lus.filter((x) => apres(x.date)).map((x) => ({ plateforme: pf, date: x.date, montant: x.net, codes: [x.code], somme: x.net }));
  const parCle = new Map(lus.map((l) => [l.cle, l]));
  /** @type {any[]} */ const out = [];
  for (const faits of docs) {
    /** @type {any} */ let cours = null;
    for (const [k, v] of parPosition(faits)) {
      if (v.champs.type === PAYOUT) { cours = { plateforme: pf, date: v.date, montant: entier(v.champs.verse), codes: [], nets: [] }; out.push(cours); continue; }
      if (cours) { const l = parCle.get(k); cours.codes.push(v.reference); cours.nets.push(l ? l.net : null); }
    }
  }
  return out.filter((x) => apres(x.date)).map(({ nets, ...x }) => ({ ...x, somme: nets.every((n) => n !== null) ? nets.reduce((t, n) => t + n, 0) : null }));
}

/** ligne de banque d'un versement : même montant au centime, libellé de la config, entre le versement et versement + apresJours, jamais
 * déjà prise ; deux lignes identiques (même compte, date, montant : relevés qui se chevauchent) = « ambigu » @param {any} v @param {any} s source
 * @param {any[]} banque @param {Set<any>} prises @param {(l: any) => boolean} quand */
function ligneDe(v, s, banque, prises, quand) {
  const motif = new RegExp(s.banque.libelle, 'i'), max = plus(v.date, s.banque.apresJours), comptes = Array.isArray(s.banque.comptes) ? s.banque.comptes : null;
  const k = banque.filter((l) => l && !prises.has(l) && l.montant === v.montant && dateOk(l.date) && l.date >= v.date && l.date <= max && quand(l)
    && (!comptes || comptes.includes(l.compte)) && motif.test(String(l.libelle || ''))).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  if (!k.length) return null;
  return k.some((l) => l !== k[0] && l.compte === k[0].compte && l.date === k[0].date) ? 'ambigu' : k[0];
}

/**
 * Produits à recevoir au 31/12, séjour par séjour, comparés au FEC. total_lu : somme des montants calculés (tous « à prouver »), null si
 * rien n'est lu et que les sources sont incomplètes ; complet : false dès qu'une cause peut cacher un montant ; en_transit : versements
 * partis avant le 31/12 et pas lus en banque, hors du total (« prouve » s'ils sont lus dans la banque de l'année suivante) ; od : écritures de clôture seules, sans l'extourne d'ouverture.
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], nuits: any, faits: Record<string, [string, any][][]> | null, lignes: any[] | null,
 *   banqueComplete: boolean, suivantes?: any[] | null, sources?: any[] }} e suivantes : banque des premiers mois de l'année suivante (null = non lue)
 */
export function sejoursARecevoir({ an, fec, journauxOuverture, nuits, faits, lignes, banqueComplete, suivantes = null, sources = SOURCES }) {
  const fin = `${an}-12-31`, lendemain = `${an + 1}-01-01`;
  /** @type {any[]} */ const causes = [];
  /** @param {string} cause @param {any} [x] @param {boolean} [incomplet] un montant peut manquer au total */
  const dire = (cause, x = {}, incomplet = true) => causes.push({ cause, ...x, incomplet });
  const src = Object.fromEntries(LUES.map((id) => [id, sources.find((/** @type {any} */ s) => s.id === id)]));
  const biens = nuits ? nuits.biens : [], resas = nuits ? sejoursDuJeu(nuits).filter((s) => s.arrivee <= fin) : [];
  const parCode = new Map(resas.map((s) => [`${s.plateforme}|${s.code}`, s]));
  const a = (/** @type {string} */ pf) => biens.some((/** @type {any} */ b) => b.plateformes.includes(pf));
  if (!nuits) dire('jeu « nuits » de l’exercice absent : aucun séjour lu');
  if (nuits && !faits) dire('versements des plateformes non lus');
  /** @type {Record<string, any[]>} */ const lus = Object.fromEntries(LUES.map((pf) => [pf, lignesDe(pf, (faits && faits[pf]) || [], src[pf])]));

  /** @type {any[]} */ const sejours = [];
  for (const s of resas) {
    const qui = { plateforme: s.plateforme, bien: s.bien, codes: [s.code] };
    if (!LUES.includes(s.plateforme)) continue; // Booking et autres : causes par bien plus bas
    if (s.douteux) { dire('séjour douteux dans le jeu « nuits » (lignes qui se contredisent)', qui); continue; }
    const ls = lus[s.plateforme].filter((l) => l.sejour && l.code === s.code), apres = ls.filter((l) => !dateOk(l.date) || l.date > fin);
    if (!ls.length || apres.some((l) => !dateOk(l.date))) { dire('versement non lu dans l’export de la plateforme', qui); continue; }
    if (!apres.length) {
      if (s.depart > lendemain) dire('séjour à cheval versé avant le 31/12 : produit constaté d’avance (487) pour les nuits d’après, non traité dans ce lot', qui, false);
      continue;
    }
    const l = apres[0];
    if (ls.length > 1) { dire('séjour versé en plusieurs fois, dont après le 31/12 : part de l’exercice non calculée', { ...qui, montant: apres.reduce((t, x) => t + (x.net || 0), 0) }); continue; }
    if (l.devise !== src[s.plateforme].devise) { dire('versement dans une autre devise que celle de la configuration', qui); continue; }
    if (l.net === null || l.brut === null || l.frais === null || l.brut - l.frais !== l.net) { dire('montants du versement absents ou contradictoires (brut, frais, net)', qui); continue; }
    if (l.net <= 0 || l.brut < l.net) { dire('versement nul ou négatif, ou frais négatifs : jamais un produit à recevoir', { ...qui, montant: l.net }); continue; }
    // Airbnb paie les longs séjours par mensualités : le premier versement ne couvre pas toutes les nuits
    if (s.plateforme === 'airbnb' && s.nuits >= LONG_SEJOUR) { dire(`séjour de ${s.nuits} nuits : versé par mensualités possible, part de l’exercice non calculée`, { ...qui, montant: l.net }); continue; }
    sejours.push({ cle: `recevoir-${an}-${s.plateforme}-${s.code}`, bien: s.bien, plateforme: s.plateforme, code: s.code, debut: s.arrivee, fin: s.depart, net: l.net, brut: l.brut, verse_le: l.date, fait: l.cle, lu: true, raisons: ['versement-suivant-non-controle'] });
  }
  // lignes versées après le 31/12 hors des séjours gardés : résolution, annulation indemnisée, séjour ancien ou absent du jeu « nuits »
  for (const pf of LUES) for (const l of lus[pf]) {
    if (dateOk(l.date) && l.date <= fin) continue;
    const s = parCode.get(`${pf}|${l.code}`);
    if ((s && l.sejour) || (!s && dateOk(l.debut) && l.debut > fin) || l.net === 0 || (l.sejour && !dateOk(l.date))) continue;
    dire(l.sejour ? 'versement après le 31/12 d’une réservation absente des séjours de l’exercice (annulée, ancienne ou non reconnue)' : 'régularisation versée après le 31/12 sur une réservation de l’exercice', { plateforme: pf, bien: s ? s.bien : null, codes: [l.code], montant: l.net });
  }

  // lot A77s : séjours versés après le 31/12, versement entier cherché dans la banque de l'année suivante, par date de versement
  const prises = new Set(), lue = Array.isArray(suivantes) ? suivantes : null, apres = (/** @type {any} */ l) => l.date > fin;
  const jusqua = lue ? lue.map((l) => (l && dateOk(l.date) ? l.date : '')).reduce((m, d) => (d > m ? d : m), '') : '';
  /** @type {Map<any, any>} */ const relies = new Map();
  const vApres = Object.fromEntries(LUES.map((pf) => [pf, versementsApres(pf, (faits && faits[pf]) || [], lus[pf], fin)]));
  if (lue) for (const s of [...sejours].sort((x, y) => (x.verse_le < y.verse_le ? -1 : x.verse_le > y.verse_le ? 1 : 0))) {
    const qui = { plateforme: s.plateforme, bien: s.bien, codes: [s.code], montant: s.net };
    const vs = vApres[s.plateforme].filter((v) => v.codes.includes(s.code)), v = vs[0];
    if (lus[s.plateforme].some((l) => l.code === s.code && !l.sejour && l.net !== 0 && (!dateOk(l.date) || l.date > fin))) { dire('ajustement du séjour après le 31/12 : versement non pris pour preuve', qui, false); continue; }
    if (vs.length !== 1 || v.date !== s.verse_le || !Number.isSafeInteger(v.montant) || v.montant <= 0 || v.somme !== v.montant) { dire('versement après le 31/12 illisible (montant versé différent de la somme de ses lignes, ou versement non retrouvé) : non contrôlé en banque', qui, false); continue; }
    let k = relies.get(v);
    if (k === undefined) { k = ligneDe(v, src[s.plateforme], lue, prises, apres); relies.set(v, k); if (k && k !== 'ambigu') prises.add(k); }
    if (k === 'ambigu') { dire('deux lignes de banque identiques pour un versement après le 31/12 (relevés qui se chevauchent) : non relié', qui, false); continue; }
    if (!k) { dire(jusqua ? `versement après le 31/12 non trouvé dans la banque lue jusqu’au ${fr(jusqua)}` : 'versement après le 31/12 non contrôlé : aucune ligne lue dans la banque de l’année suivante', qui, false); continue; }
    s.raisons = []; s.banque = k.id;
  }

  // versements partis avant le 31/12 : crédit du versement entier cherché en banque, chaque ligne ne servant qu'une fois
  const versements = LUES.flatMap((pf) => versementsRecents(pf, (faits && faits[pf]) || [], src[pf], fin)).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  /** @type {any[]} */ const en_transit = [];
  for (const v of versements) {
    const s = src[v.plateforme], qui = { plateforme: v.plateforme, codes: v.codes, montant: v.montant, verse_le: v.date };
    if (v.montant === null || v.montant < 0 || v.devise !== s.devise) { dire('versement de fin d’année au montant non lu, négatif ou dans une autre devise', qui, false); continue; }
    const motif = new RegExp(s.banque.libelle, 'i'), max = plus(v.date, s.banque.apresJours);
    const k = (lignes || []).filter((l) => !prises.has(l) && l.montant === v.montant && l.date >= v.date && l.date <= max && l.date <= fin && motif.test(String(l.libelle || ''))).sort((x, y) => (x.date < y.date ? -1 : 1))[0];
    if (k) { prises.add(k); continue; }
    if (banqueComplete !== true) { dire('versement de fin d’année non contrôlé en banque (relevés non prouvés complets)', qui, false); continue; }
    const t = lue ? ligneDe(v, s, lue, prises, apres) : null;
    if (t && t !== 'ambigu') { prises.add(t); en_transit.push({ ...qui, statut: 'prouve', banque: t.id }); continue; } // lot A77s : en transit, lu dans la banque suivante
    en_transit.push({ ...qui, statut: 'a-prouver', banque: null });
    dire('versement parti avant le 31/12 et pas lu en banque à cette date : en transit ou versé sur un autre compte, hors du total', qui, false);
  }

  // complétude des sources, bien par bien
  for (const b of biens) {
    const bk = resas.filter((s) => s.plateforme === 'booking' && s.bien === b.bien), tard = bk.filter((s) => s.depart >= `${an}-12-01`);
    if (tard.length) dire(`Booking : ${tard.length} séjour(s) partis en décembre ou après, versement non lu (relevé des réservations sans versement)`, { plateforme: 'booking', bien: b.bien, codes: tard.map((s) => s.code) });
    if (bk.length > tard.length) dire('Booking : versements des séjours partis avant décembre non lus un par un', { plateforme: 'booking', bien: b.bien });
    const autres = b.plateformes.filter((/** @type {string} */ p) => ![...LUES, 'booking'].includes(p));
    if (autres.length) dire(`séjours non rangés en faits : ${autres.join(', ')}`, { bien: b.bien });
    if (b.nuits_a_prouver !== 0) dire(b.nuits_a_prouver ? `${b.nuits_a_prouver} nuit(s) en direct à prouver` : 'locations directes de l’exercice non déclarées', { bien: b.bien });
    for (const pf of [...LUES, 'booking'].filter((x) => b.plateformes.includes(x))) {
      const p = (b.preuves_annuelles || []).find((/** @type {any} */ x) => x.plateforme === pf);
      if (p && p.prouvee) continue;
      const compte = p && Number.isInteger(p.sejours_lus) && Number.isInteger(p.sejours_releves) ? ` : ${p.sejours_lus} séjour(s) lu(s), ${p.sejours_releves} au relevé annuel` : '';
      dire(`séjours de la plateforme non prouvés complets par son relevé annuel${compte}`, { plateforme: pf, bien: b.bien });
    }
  }
  if (nuits && nuits.a_prouver.length) dire(`${nuits.a_prouver.length} ligne(s) de réservation à prouver dans le jeu « nuits »`);
  const cv = (nuits && nuits.couverture) || {};
  if (a('airbnb')) {
    const { export_le: le, marge } = cv.airbnb || {}, seuil = Number.isInteger(marge) ? plus(fin, marge) : null;
    if (!dateOk(le) || !seuil) dire('Airbnb : date de l’export ou délai de versement non lus', { plateforme: 'airbnb' });
    else if (le < seuil) dire(`Airbnb : export du ${fr(le)}, trop tôt pour contenir les versements de janvier (il en faut un du ${fr(seuil)} ou après)`, { plateforme: 'airbnb' });
  }
  if (a('abritel')) {
    const max = (cv.abritel || {}).paiement_max;
    if (!dateOk(max) || max <= fin) dire(`Abritel : ${dateOk(max) ? `dernier versement lu le ${fr(max)}` : 'aucun versement lu'}, rien après le 31/12`, { plateforme: 'abritel' });
  }

  const complet = !causes.some((x) => x.incomplet);
  const entrees = { an, fec, journauxOuverture, sejours: nuits && faits ? sejours : null, sejoursComplets: complet, echeances: null, prets: null,
    biens: [...new Set(biens.map((/** @type {any} */ b) => b.bien))].map((id) => ({ id })), quotePart: [], cfg: { ...CFG, comptes_traites: [COMPTE] } };
  const r = regularisationLmnp(entrees), manquements = controlerRegularisation(r, entrees);
  if (manquements.length) throw new Error(`contrôle bloquant des produits à recevoir : ${manquements.length} manquement(s)`);
  const c = r.comptes.find((x) => x.compte === COMPTE);
  if (!c || c.elements.length !== sejours.length) throw new Error('séjour à recevoir sans montant calculé');
  const recevoir = sejours.map((s) => {
    const { montant, produit, commission, nuits_passees, nuits_total, raisons, statut } = c.elements.find((/** @type {any} */ y) => y.cle === s.cle);
    return { plateforme: s.plateforme, bien: s.bien, code: s.code, arrivee: s.debut, depart: s.fin, verse_le: s.verse_le, fait: s.fait, net: s.net, brut: s.brut, nuits_passees, nuits_total, montant, produit, commission, statut, banque: s.banque || null,
      cause: raisons.length ? raisons.map((/** @type {string} */ k) => CFG.raisons[k]).join(' ; ') : null };
  });
  const total_lu = recevoir.length || complet ? recevoir.reduce((t, x) => t + x.montant, 0) : null;
  const fecKo = ['fec-absent', 'fec-illisible', 'fec-vide', 'entree-illisible'].some((k) => r.raisons.includes(k)), fecLu = fecKo ? null : c.fec;
  const ecart = total_lu === null || fecLu === null ? null : total_lu - fecLu;
  const dites = [fecKo ? 'FEC de l’exercice absent, vide ou illisible : produits à recevoir du cabinet non comparés' : ecart === null || ecart === 0 ? ''
    : fecLu === 0 ? 'aucun produit à recevoir au FEC du cabinet (compte 418 vide au 31/12)' : 'produits à recevoir du FEC différents du calcul sur les séjours',
  complet ? '' : 'total incomplet, écart provisoire (voir les causes)'].filter(Boolean);
  return { version: VERSION_SEJOURS_A_RECEVOIR, an, compte: COMPTE, sejours: recevoir, total_lu, complet, en_transit, statut: 'a-prouver', fec: fecLu, ecart, cause_ecart: dites.length ? dites.join(' ; ') : null, causes,
    hors_perimetre: ['loyers encaissés par les gérants (solde dû par le gérant)', 'produits à recevoir à l’ouverture de l’exercice'], od: r.od.filter((/** @type {any} */ o) => o.source.startsWith(`regul-${COMPTE}-`)) };
}

/** appel de la fin d'année (fin-lmnp.js) : panne = { erreur }, le reste est rangé comme avant @param {any} e entrées de sejoursARecevoir */
export function sejoursARecevoirSur(e) {
  try { return sejoursARecevoir(e); } catch (x) { return { version: VERSION_SEJOURS_A_RECEVOIR, erreur: `produits à recevoir en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
