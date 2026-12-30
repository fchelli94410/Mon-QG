// Lot tva-commissions-1 (24/12/2026, action 56) : TVA due par le preneur (autoliquidation) sur les factures d'une plateforme non établie en
// France, écrite au journal de la location meublée. Règle : config/decisions-compta.json › lmnp-tva-franchise-en-base ; réglages :
// config/taxe-tva.json › tva.autoliquidation (taux, compte, factures, non_juges).
//  - une écriture par facture rangée : débit du compte des commissions, crédit du 4452, taux × total dû hors taxe, au centime, à la fin du
//    mois facturé ; toujours « à prouver » : cette TVA n'est ni déclarée ni payée, régulariser est la décision de l'utilisateur ;
//  - écrite seulement si la facture imprime la mention d'autoliquidation, un émetteur hors de France, et des lignes qui font le total dû ;
//  - bien sans jeu de factures (lot tva-factures-texte-2) : facture lue dans son texte gardé en base, écrite seulement si le récapitulatif des
//    versements porte la même commission, au centime, pour ce bien et ce mois ; aucun loyer n'en vient ;
//  - lot tva-plateformes-1 : complétude d'un jeu de factures = chaque mois de séjour ou de commission a la sienne ; frais d'Airbnb et d'Abritel jugés par
//    tva-frais-plateformes.js, réservation par réservation, sans écriture ;
//  - ce qui n'est pas écrit est dans « ecartees » ou dans les raisons de sa famille. Fonctions pures, montants en centimes.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { MASQUE } from '../../api/_secret.js';
import { faitsFacture, jeuFacture, lecteurFacture, versionsMemesMontants } from '../faits/factures.js';
import { statutTva } from '../faits/taxe-tva.js';
import { lignesVersements, versementsDe } from '../faits/taxe-releves.js';
import { finDeMois } from './journal-plateformes.js';
import { fraisPlateforme } from './tva-frais-plateformes.js';

const req = createRequire(import.meta.url);
const SOURCES = req('../../config/intermediaires.json').sources, REG = req('../../config/fin-lmnp.json').regularisation;
const COMMISSION = req('../../config/plan-comptable-lmnp.json').charges.regles.find((/** @type {any} */ x) => x.categorie === 'Commissions');
export const VERSION_TVA_COMMISSIONS = 'journal-tva-commissions-5'; // lot dates-pieces-cb-tva-1 : date de pièce = date de la facture lue
/** part de la configuration qui décide de ces écritures (son empreinte va dans les sources du journal) */
export const CONFIG_TVA_COMMISSIONS = [req('../../config/taxe-tva.json').tva];
/** jeux de factures lus @param {any} tva config taxe-tva.json › tva @returns {string[]} */
export const jeuxTvaCommissions = (tva) => { const l = tva && tva.autoliquidation && tva.autoliquidation.factures; return [...new Set((Array.isArray(l) ? l : []).map((/** @type {any} */ x) => String(x && x.jeu)))].sort(); };

const RESERVE = 'TVA due par le preneur, ni déclarée ni payée : régularisation à décider';
const SOURCE = 'tva-commission';
const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** réglages valides, sinon une exception dite dans « erreur » @param {any} tva */
function reglages(tva) {
  const a = tva && tva.autoliquidation;
  if (!a || !Number.isInteger(a.taux) || a.taux <= 0 || a.taux > 100) throw new Error('TVA des commissions : taux absent ou invalide dans la configuration');
  if (typeof a.comptes !== 'string' || !/^4452\d*$/.test(String(a.compte)) || !new RegExp(a.comptes).test(String(a.compte))) throw new Error('TVA des commissions : compte absent ou invalide dans la configuration');
  if (typeof tva.comptes !== 'string' || !new RegExp(tva.comptes).test(String(a.compte))) throw new Error('TVA des commissions : comptes de TVA à contrôler absents ou invalides dans la configuration');
  if (!Array.isArray(a.factures) || !a.factures.length || !a.factures.every((/** @type {any} */ x) => x && SOURCES.some((/** @type {any} */ s) => s.id === x.jeu && s.faits && lecteurFacture(s.faits.lecteur)?.montants.includes(x.etiquette)))) throw new Error('TVA des commissions : liste des factures absente ou invalide dans la configuration');
  return a;
}

/** le bien est-il assujetti prouvé (sa TVA serait déductible : hors de cette règle) @param {any} tva @param {string} bien @param {number} an */
function assujetti(tva, bien, an) {
  const k = Object.keys(tva.biens || {}).find((x) => memeBien(x, bien));
  if (!k) throw new Error('TVA des commissions : bien sans statut dans la configuration');
  return statutTva(tva.biens[k], tva, an).statut === 'assujetti';
}

/** pourquoi la TVA de cette facture n'est pas écrite, ou null @param {any} l ligne du jeu @param {number | undefined} base */
function refusFacture(l, base) {
  const t = l.tva;
  if (!entier(base) || /** @type {number} */ (base) < 0) return 'montant illisible ou avoir : TVA à juger à la main';
  if (!t) return 'mentions de TVA pas lues sur la facture';
  if (!t.pays || t.pays === 'FR') return 'émetteur établi en France, ou pays pas lu sur la facture';
  if (!t.mention) return 'aucune mention d\'autoliquidation lue sur la facture';
  return !entier(t.commission) || !entier(t.frais) || t.commission + t.frais !== base ? 'commission et frais lus différents du total dû : ligne inconnue ou TVA facturée' : null;
}

/** @param {any} g { jeu, etiquette } @param {any} a réglages @param {any} e */
function famille(g, a, e) {
  const { an, tva } = e, id = String(g.jeu), v = e.jeux && e.jeux[id] && e.jeux[id].valeur;
  /** @type {any} */ const f = { famille: id, etat: 'complete', raisons: [], lignes: 0, ecrites: 0, base: 0, tva: 0, ecartees: 0 };
  const od = /** @type {any[]} */ ([]), ecartees = /** @type {any[]} */ ([]);
  const fermer = (/** @type {string} */ etat, /** @type {string} */ raison) => ({ f: { ...f, etat, raisons: [raison] }, od, ecartees });
  const incomplet = (/** @type {string} */ r) => { f.etat = 'incomplete'; if (!f.raisons.includes(r)) f.raisons.push(r); };
  if (!v) return fermer('absente', 'jeu de factures absent');
  if (!Array.isArray(v.lignes) || !Array.isArray(v.a_prouver)) return fermer('refusee', 'jeu de factures illisible');
  const lecteur = SOURCES.find((/** @type {any} */ s) => s.id === id).faits.lecteur;
  // les mentions de TVA ne sont lues que par la version courante : jamais une TVA supposée
  if (v.version_code !== lecteurFacture(lecteur)?.version) return fermer('refusee', versionsMemesMontants(lecteur).includes(v.version_code) ? 'factures à relire : mentions de TVA pas lues par l\'ancien lecteur, TVA non écrite' : 'jeu de factures d\'une autre version que le lecteur');

  const vus = new Set();
  for (const l of v.lignes) {
    const base = l.montants && l.montants[g.etiquette], date = finDeMois(l.periode);
    f.lignes += 1;
    const non = !l.doc || vus.has(l.doc) ? 'document absent ou déjà écrit' : !date || !date.startsWith(`${an}-`) ? 'période illisible ou hors de l\'exercice' : refusFacture(l, base) || (assujetti(tva, l.bien, an) ? 'bien assujetti prouvé : TVA déductible, hors de cette règle' : null);
    vus.add(l.doc);
    if (non) { f.ecartees += 1; ecartees.push({ famille: id, source: String(l.doc || '?'), montant: entier(base) ? base : null, raison: non }); incomplet('factures écartées : voir la liste'); continue; }
    if (!base) continue; // facture à zéro : aucune TVA due
    const { m, o } = ecriture(e, a, String(date), String(l.doc), `TVA due sur commission ${id} ${l.periode}`, base, datePiece(l.date, l.periode));
    od.push(o);
    f.ecrites += 1; f.base += base; f.tva += m;
  }
  // liste des mois attendus absente du jeu : cherchée dans les séjours et les commissions du bien
  const sansListe = (/** @type {any} */ x) => x && !x.doc && !x.periode && /^complétude/.test(String(x.raison)), autres = v.a_prouver.filter((/** @type {any} */ x) => !sansListe(x)).length;
  if (autres) incomplet(`factures à prouver dans le jeu : ${autres}`);
  if (autres < v.a_prouver.length) { const doute = douteSur(e, SOURCES.find((/** @type {any} */ s) => s.id === id), lecteur, v.lignes, g.etiquette); if (doute) incomplet(`complétude des factures non prouvée : ${doute}`); }
  return { f, od, ecartees };
}

/** pièces du récapitulatif des versements d'un bien @param {any} e @param {string} bien */
const recapDe = (e, bien) => (e.versements || []).filter((/** @type {any} */ p) => p.sorte === 'versements-booking' && memeBien(p.bien, bien));
const pieceVide = (/** @type {any} */ p) => p.illisible || !Array.isArray(p.faits) || !p.faits.length;
/** commission et frais du récapitulatif par mois de départ de l'exercice ; null = montant illisible, « ? » = date illisible @param {any} e @param {string} bien @returns {Map<string, number | null>} */
function moisRecap(e, bien) {
  /** @type {Map<string, number | null>} */ const mois = new Map();
  for (const l of lignesVersements(versementsDe({ pieces: e.versements || [] }, bien))) {
    const m = /^\d{4}-\d\d-\d\d$/.test(String(l.depart)) ? String(l.depart).slice(0, 7) : '?', avant = mois.has(m) ? mois.get(m) : 0;
    if (m !== '?' && !m.startsWith(`${e.an}-`)) continue;
    mois.set(m, avant === null || avant === undefined || !entier(l.commission) || !entier(l.frais) ? null : avant - l.commission - l.frais);
  }
  return mois;
}

/** écart admis, en centimes, quand la facture d'un mois dépasse le récapitulatif (arrondi par séjour) : la facture compte */
const ARRONDI = 5;
/** une donnée abîmée laisse la complétude à prouver, jamais les écritures perdues @type {typeof douteComplet} */
const douteSur = (...x) => { try { return douteComplet(...x); } catch { return 'séjours ou récapitulatif de forme inattendue'; } };
/** pourquoi la liste des factures d'un bien n'est pas prouvée complète, ou null : chaque mois où un séjour finit (jeu « nuits ») ou une commission est
 * versée (récapitulatif) doit avoir sa facture, d'un total égal à la commission du mois @param {any} e @param {any} source @param {string} plateforme @param {any[]} lignes factures @param {string} etiquette */
function douteComplet(e, source, plateforme, lignes, etiquette) {
  const { an } = e, b = ((e.nuits && e.nuits.valeur && e.nuits.valeur.biens) || []).find((/** @type {any} */ x) => memeBien(x.bien, source.bien)), pieces = recapDe(e, source.bien);
  if (!b || !Array.isArray(b.mois) || b.mois.length !== 12) return 'aucune liste des mois attendus (séjours du bien absents du jeu des nuits)';
  if (b.mois.some((/** @type {any} */ m) => m.etat !== 'ok' || m.incomplet || m.trop || m.aVerifier || (m.aFournir || []).length || !Array.isArray(m.reservations) || m.reservations.some((/** @type {any} */ r) => r.douteux))) return 'séjours du bien incomplets ou douteux dans le jeu des nuits';
  if (!pieces.length || pieces.some(pieceVide)) return 'récapitulatif des versements absent ou illisible';
  if (pieces.some((/** @type {any} */ p) => (p.hors || []).some((/** @type {any} */ h) => /^Ajustement/.test(h.type)))) return 'ajustement de la commission au relevé des versements, sans mois : facture ou avoir à lire';
  const recap = moisRecap(e, source.bien), siennes = lignes.filter((l) => memeBien(l.bien, source.bien));
  const sejours = b.mois.flatMap((/** @type {any} */ m) => m.reservations).filter((/** @type {any} */ r) => r.plateforme === plateforme).map((/** @type {any} */ r) => String(r.depart).slice(0, 7)).filter((/** @type {string} */ m) => m.startsWith(`${an}-`));
  for (const m of [...new Set([...sejours, ...recap.keys(), ...siennes.map((l) => String(l.periode))])].sort()) {
    const f = siennes.filter((l) => l.periode === m), du = recap.get(m) ?? (recap.has(m) ? null : 0), total = f.length === 1 ? f[0].montants[etiquette] : null;
    if (!f.length && du === 0 && !sejours.includes(m)) continue; // versement sans commission
    if (m === '?' || du === null) return 'date ou commission illisible au récapitulatif des versements';
    if (!f.length) return `aucune facture pour ${m}`;
    if (!entier(total) || total < du || total > du + ARRONDI) return `total de la facture de ${m} différent de la commission du récapitulatif, ou plusieurs factures`;
  }
  return null;
}

/** lot dates-pieces-cb-tva-1 : date de pièce = date de la facture lue par le lecteur, réelle et pas avant le 1er jour du mois facturé ; sinon
 * null (jamais supposée) ; après la date de l'écriture : gardée (facture émise après la période, norme FEC) @param {any} d @param {any} periode */
function datePiece(d, periode) {
  const ok = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
  return ok && /^\d{4}-\d{2}$/.test(String(periode)) && d >= `${periode}-01` ? d : null;
}

/** écriture de TVA due, à prouver @param {any} e @param {any} a réglages @param {string} date @param {string} piece @param {string} lib @param {number} base @param {string | null} [pieceDate] date de la pièce, ou null */
function ecriture(e, a, date, piece, lib, base, pieceDate = null) {
  const m = Math.round(base * a.taux / 100), x = { statut: 'a-prouver', raison: RESERVE };
  return { m, o: { journal: REG.journal_od, date, ...(pieceDate ? { pieceDate } : {}), piece, source: `${SOURCE}|${e.an}|${piece}`, lib, statut: 'a-prouver', lignes: [{ compte: String(COMMISSION.compte), debit: m, credit: 0, ...x }, { compte: String(a.compte), debit: 0, credit: m, ...x }] } };
}

/** plateformes sans jeu de factures : leurs frais sont jugés réservation par réservation @param {any} tva @returns {string[]} */
const nonJuges = (tva) => ((tva && tva.autoliquidation && tva.autoliquidation.non_juges) || []).map(String);
/** mots du nom de fichier des factures à chercher parmi les textes gardés @param {any} tva @returns {string[]} */
export const nomsFactures = (tva) => { const l = tva && tva.autoliquidation && tva.autoliquidation.factures; return [...new Set([...(Array.isArray(l) ? l : []).map((/** @type {any} */ x) => x && x.nom), ...nonJuges(tva)].filter((/** @type {any} */ x) => typeof x === 'string' && x.trim()))].sort(); };
/** le fichier est-il une facture de cette plateforme, d'après son nom @param {any} nom @param {string} mot */
export const nomDeFacture = (nom, mot) => { const n = String(nom ?? '').toLowerCase(); return n.includes(mot.toLowerCase()) && n.includes('facture'); };

/** mots simples d'un texte, sans accents ni ponctuation @param {any} s */
const mots = (s) => ` ${String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
/** la facture est-elle adressée au loueur : son nom entier, dans un ordre ou l'autre, avant le tableau des montants (la TVA est due par le preneur)
 * @param {string} texte @param {any} loueur nom entier lu dans les réglages, jamais écrit ici */
export function adresseeAu(texte, loueur) {
  const n = mots(loueur).trim().split(' '), tete = mots(texte.split(/Réservations/)[0]);
  return n.length > 1 && [n, [...n.slice(1), n[0]]].some((x) => tete.includes(` ${x.join(' ')} `));
}
/** la période imprimée est-elle un mois civil entier @param {string} texte @param {string} mois AAAA-MM */
const moisEntier = (texte, mois) => { const p = /Période\s*:\s*(\d\d)\/(\d\d)\/(\d{4})\s*-\s*(\d\d)\/(\d\d)\/(\d{4})/.exec(texte); return !!p && p[1] === '01' && `${p[3]}-${p[2]}` === mois && `${p[6]}-${p[5]}-${p[4]}` === finDeMois(mois); };

/** factures lues dans les textes gardés, une par une, par le lecteur du jeu : bien, mois, numéro, total dû, ou la raison du doute @param {any} e @param {any} a réglages */
function facturesEnTexte(e, a) {
  const lues = /** @type {any[]} */ ([]); let illisibles = 0;
  for (const g of a.factures) {
    if (typeof g.nom !== 'string' || !g.nom.trim()) continue;
    const src = SOURCES.find((/** @type {any} */ s) => s.id === String(g.jeu)), nom = src.faits.lecteur, biens = (e.sources && e.sources[g.jeu]) || src.proprietes || {};
    for (const { sha, texte: t } of (e.textes || []).filter(Boolean)) {
      if (!t || !nomDeFacture(t.nom, g.nom)) continue;
      if (t.origine !== 'texte' || t.complet !== true || t.tronque !== false || typeof t.texte !== 'string' || t.texte.includes(MASQUE) || t.texte.includes('=== Lu par OCR ===')) { illisibles += 1; continue; }
      try {
        const r = faitsFacture(nom, { texte: t.texte, octetsSha: sha, nom: String(t.nom), id: sha }), heb = r.faits.filter(([, v]) => v.champs.etiquette === 'hebergement');
        if (heb.length !== 1) { illisibles += 1; continue; }
        const ref = String(heb[0][1].reference), bien = Object.hasOwn(biens, ref) ? String(biens[ref]) : null;
        if (!bien) continue; // hébergement d'un autre
        const v = jeuFacture(e.an, [{ doc: r.doc[0], id: sha, modifie: null, nom: String(t.nom), faits: r.faits }], { ...src, proprietes: biens }, { fec: null, jeuFec: null }, new Date(0)).jeu[1], doute = v.a_prouver.find((/** @type {any} */ x) => x.doc);
        if (doute && !doute.periode) { illisibles += 1; continue; }
        const l = v.lignes[0], num = [...t.texte.matchAll(/(?:Numéro|N°) de facture\s*:\s*(\d+)/g)];
        // lot dates-pieces-cb-tva-1 : uneDate = une seule valeur « Date : » dans le texte (le lecteur prend la première) : garde de la date de pièce
        if (l || doute) lues.push({ entier: moisEntier(t.texte, l ? l.periode : doute.periode), adressee: adresseeAu(t.texte, e.loueur), jeu: g.jeu, plateforme: nom, bien, sha, mois: l ? l.periode : doute.periode, ligne: l || null, base: l ? l.montants[g.etiquette] : null, numero: num.length === 1 ? num[0][1] : null, doute: doute ? doute.raison : null, uneDate: new Set([...t.texte.matchAll(/^\s*Date\s*:\s*(.*?)\s*$/gm)].map((x) => x[1])).size === 1 });
      } catch { illisibles += 1; } // un papier abîmé n'arrête pas les autres
    }
  }
  return { lues, illisibles };
}

/** pourquoi ces factures d'un même bien et d'un même mois ne donnent pas d'écriture, ou null @param {any} e @param {any[]} f @param {number | null} montant commission et frais du récapitulatif */
function refusTexte(e, f, montant) {
  const douteuse = f.find((x) => x.doute || !x.ligne);
  if (douteuse) return `facture lue en partie : ${douteuse.doute}`;
  if (f.some((x) => !x.entier)) return 'période imprimée différente d\'un mois civil entier : à répartir à la main';
  if (f.some((x) => !x.adressee)) return 'facture adressée à un autre que le loueur, ou destinataire pas reconnu : TVA à juger à la main';
  if (f.length > 1 && (f.some((x) => !x.numero) || new Set(f.map((x) => `${x.numero}|${x.base}`)).size > 1)) return 'plusieurs factures pour ce bien et ce mois : doublon, avoir ou rectificatif à trancher';
  if (montant === null) return 'commission illisible au récapitulatif des versements';
  if (f[0].base !== montant) return 'total dû de la facture différent de la commission et des frais du récapitulatif des versements';
  return refusFacture(f[0].ligne, f[0].base) || (assujetti(e.tva, f[0].bien, e.an) ? 'bien assujetti prouvé : TVA due par le preneur à traiter dans sa déclaration, hors de cette règle' : null);
}

/** commissions lues au récapitulatif des versements, sans facture dans un jeu pour ce bien et ce mois : facture cherchée dans les textes gardés, sinon TVA non écrite, dite par bien et par mois @param {any} e @param {any[]} lignes factures des jeux @param {any} a réglages */
function sansFacture(e, lignes, a) {
  const pieces = e.versements || [], ecartees = /** @type {any[]} */ ([]), od = /** @type {any[]} */ ([]), f = { base: 0, tva: 0 };
  const { lues, illisibles } = facturesEnTexte(e, a), non = (/** @type {string} */ source, /** @type {number | null} */ montant, /** @type {string} */ raison) => ecartees.push({ famille: 'sans-facture', source, montant, raison });
  // un bien qui a son jeu de factures n'est jamais repris ici : ses factures écartées par le jeu le restent
  const aSonJeu = (/** @type {string} */ bien) => lignes.some((l) => memeBien(l.bien, bien)) || a.factures.some((/** @type {any} */ g) => { const s = SOURCES.find((/** @type {any} */ x) => x.id === String(g.jeu)); return s && s.bien && memeBien(s.bien, bien); });
  const vues = new Set(), biens = [...new Set(pieces.filter((/** @type {any} */ p) => p.sorte === 'versements-booking').map((/** @type {any} */ p) => String(p.bien)))].sort();
  if (!biens.length && e.attendus) non('?', null, 'aucun récapitulatif des versements lu : commissions sans facture non cherchées');
  for (const bien of biens) {
    const jeu = aSonJeu(bien);
    if (pieces.some((/** @type {any} */ p) => p.sorte === 'versements-booking' && String(p.bien) === bien && pieceVide(p))) {
      non(bien, null, 'récapitulatif des versements illisible ou sans ligne : TVA du bien non jugée');
      for (const x of lues) if (memeBien(x.bien, bien)) vues.add(x); // déjà dit pour le bien
      if (!jeu) continue;
    }
    for (const [m, montant] of [...moisRecap(e, bien)].sort((x, y) => parTexte(x[0], y[0]))) if (montant !== 0 && !lignes.some((l) => memeBien(l.bien, bien) && l.periode === m)) {
      const fs = jeu ? [] : lues.filter((x) => x.mois === m && memeBien(x.bien, bien)).sort((x, y) => parTexte(x.sha, y.sha));
      for (const x of fs) vues.add(x);
      const raison = fs.length ? refusTexte(e, fs, montant ?? null) : `commission lue au récapitulatif des versements, aucune facture rangée pour ce mois : TVA non écrite`;
      if (raison) { non(`${bien}|${m}`, montant ?? null, raison); continue; }
      const { m: tva, o } = ecriture(e, a, String(finDeMois(m)), `texte-piece:${fs[0].sha}`, `TVA due sur commission ${fs[0].plateforme} ${bien} ${m}`, fs[0].base, fs[0].uneDate ? datePiece(fs[0].ligne && fs[0].ligne.date, m) : null);
      od.push(o); f.base += fs[0].base; f.tva += tva;
    }
  }
  if (illisibles) non('?', null, `${illisibles} facture(s) de la plateforme au texte illisible ou incomplet : bien et mois pas sûrs, à relire`);
  for (const x of lues) if (!vues.has(x) && !aSonJeu(x.bien)) non(`${x.bien}|${x.mois}`, x.base, 'facture sans commission au récapitulatif des versements pour ce mois : TVA non écrite');
  return { ecartees, od, famille: od.length ? [{ famille: 'factures-en-texte', etat: ecartees.length ? 'incomplete' : 'complete', raisons: ecartees.length ? ['commissions sans facture retenue : voir la liste'] : [], lignes: od.length, ecrites: od.length, base: f.base, tva: f.tva, ecartees: 0 }] : [] };
}

/**
 * Écritures de TVA due sur les commissions ; jamais une exception ({ od: [], erreur }).
 * @param {{ an: number, tva: any, jeux: Record<string, { cle: string, valeur: any } | null>, versements: any[], attendus?: boolean, textes?: { sha: string, texte: any }[], sources?: any, loueur?: any, nuits?: any, reservations?: Record<string, any>, autresProfils?: any }} e nuits : jeu « nuits » ; reservations : jeux des réservations des plateformes sans jeu de factures ; autresProfils : exports des autres profils Airbnb, null = l'un manque ; textes : textes gardés au nom de la plateforme ; sources : hébergements par jeu (essais) ; attendus : un bien a ses commissions au récapitulatif des versements ; tva : config taxe-tva.json › tva ; jeux : jeux de factures ; versements : pièces du
 *   jeu « taxe-tva » avec leurs faits (récapitulatifs des versements)
 * @returns {{ version: string, od: any[], familles: any[], ecartees: any[], erreur?: string }}
 */
export function ecrituresTvaCommissions(e) {
  try {
    const a = reglages(e.tva), r = a.factures.map((/** @type {any} */ g) => famille(g, a, e));
    const lignes = jeuxTvaCommissions(e.tva).flatMap((id) => { const v = e.jeux && e.jeux[id] && e.jeux[id].valeur; return v && Array.isArray(v.lignes) ? v.lignes : []; }), s = sansFacture(e, lignes, a), sans = s.ecartees;
    const frais = nonJuges(e.tva).map((pf) => {
      try { return fraisPlateforme(pf, { an: e.an, taux: a.taux, jeu: e.reservations && e.reservations[pf], textes: e.textes || [], loueur: e.loueur, autres: pf === 'airbnb' ? e.autresProfils : undefined }, { nomDeFacture, adresseeAu }); } catch { return { f: { famille: pf, etat: 'refusee', raisons: ['données de la plateforme de forme inattendue : TVA des frais non jugée'], lignes: 0, ecrites: 0, base: 0, tva: 0, ecartees: 0 }, ecartees: [] }; } // les écritures des autres familles restent
    });
    const familles = [...r.map((/** @type {any} */ x) => x.f), ...s.famille, ...(sans.length ? [{ famille: 'sans-facture', etat: 'incomplete', raisons: ['commissions sans facture rangée : TVA non écrite'], lignes: sans.length, ecrites: 0, base: 0, tva: 0, ecartees: sans.length }] : []), ...frais.map((x) => x.f)];
    return { version: VERSION_TVA_COMMISSIONS, od: [...r.flatMap((/** @type {any} */ x) => x.od), ...s.od].sort((/** @type {any} */ x, /** @type {any} */ y) => parTexte(x.source, y.source)), familles, ecartees: [...r.flatMap((/** @type {any} */ x) => x.ecartees), ...sans, ...frais.flatMap((x) => x.ecartees)] };
  } catch (x) { return { version: VERSION_TVA_COMMISSIONS, od: [], familles: [], ecartees: [], erreur: String((x && /** @type {any} */ (x).message) || x) }; }
}

/** jambes du journal sur un compte de TVA qui ne sont ni une dette écrite ici ou reprise à l'ouverture, ni un paiement (débit) de cette dette ; réglages invalides : 0, l'erreur est déjà dite @param {any[]} ecritures @param {any} tva @returns {number} */
export function tvaInattendue(ecritures, tva) {
  try { reglages(tva); } catch { return 0; }
  const tous = new RegExp(tva.comptes), dette = new RegExp(tva.autoliquidation.comptes);
  return (ecritures || []).flatMap((w) => (w.lignes || []).map((/** @type {any} */ l) => [w, l])).filter(([w, l]) => tous.test(String(l.compte)) && !(dette.test(String(l.compte)) && (String(w.source).startsWith(`${SOURCE}|`) || String(w.source).startsWith('ouverture-') || l.debit > 0))).length;
}
