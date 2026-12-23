// Étape 4 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md) : classer chaque ligne de banque.
// Règles 1, 2, 3 : chaque ligne (ou chaque part d'une ligne ventilée, ex. achats d'une carte à débit différé) reçoit une
// catégorie par UNE règle écrite de config/classement.json (libellé, compte suivi, sens ; jamais de montant, de date ni de
// numéro de ligne), ou reste « à classer » avec sa raison ; jamais « perso » par défaut. Le juge compare ensuite, compte par
// compte du plan comptable, les lignes classées au FEC du cabinet (écritures hors sources de l'étape 3), au centime, et liste
// chaque écriture ou ligne sans vis-à-vis. Aucune donnée ici (dépôt public, règle 11) ; montants en centimes signés
// (débit < 0) ; raisons sans montant.

import crypto from 'node:crypto';
import { partValide } from './quote-part.js'; // lot A-19b : quote-part prouvée = fraction ou taux valide (un seul endroit)

export const VERSION_CLASSEMENT = 'classement-1';

/** types de catégorie permis (config/classement.json › regles[].categorie.type) */
export const TYPES = ['lmnp', 'perso', 'interne', 'intermediaire', 'pret', 'piece', 'societe'];

/**
 * Contrôle de la configuration (règle 3) : chaque règle a un id unique, un motif de libellé, une catégorie connue et une
 * source écrite ; aucun montant ni date dans le motif.
 * @param {{ regles: any[], prets?: any[] }} cfg
 * @returns {string[]} défauts (vide = config juste)
 */
export function controlerConfig(cfg) {
  const d = [];
  const ids = new Set();
  for (const r of cfg.regles || []) {
    if (!r.id || ids.has(r.id)) d.push(`règle sans id ou id en double : ${r.id}`);
    ids.add(r.id);
    if (!r.libelle) d.push(`${r.id} : motif de libellé absent`);
    try { new RegExp(r.libelle, 'i'); } catch { d.push(`${r.id} : motif illisible`); }
    if (/\d+[.,]\d\d\b/.test(String(r.libelle))) d.push(`${r.id} : montant dans le motif (règle 3)`);
    if (/\b\d\d[./]\d\d[./]\d{2,4}\b|\b20\d\d-\d\d-\d\d\b/.test(String(r.libelle))) d.push(`${r.id} : date dans le motif (règle 3)`);
    if (r.sens && !['debit', 'credit'].includes(r.sens)) d.push(`${r.id} : sens inconnu`);
    const c = r.categorie || {};
    if (!TYPES.includes(c.type)) d.push(`${r.id} : type de catégorie inconnu`);
    if (c.type === 'lmnp' && !/^\d{3,6}$/.test(String(c.compte))) d.push(`${r.id} : compte du plan comptable absent`);
    if (c.type === 'pret' && !(cfg.prets || []).some((p) => p.id === c.pret)) d.push(`${r.id} : prêt inconnu`);
    if (c.quotePart && !(/** @type {any} */ (cfg).quotesParts || {})[c.quotePart]) d.push(`${r.id} : quote-part inconnue`);
    if (/(^|[^\d])20[2-3]\d([^\d]|$)/.test(String(r.libelle))) d.push(`${r.id} : année dans le motif (une règle sert toutes les années)`);
    if (c.exception && !c.piece) d.push(`${r.id} : exception sans pièce (règle 3)`);
    if (!r.source) d.push(`${r.id} : source de la règle absente`);
  }
  return d;
}

/** libellé sans le pied ou l'en-tête de page collé par la lecture (« | Page 1 / 3 | … » porte le nom du titulaire) */
export const sansPied = (/** @type {string} */ l) => String(l).replace(/\s*\|\s*Page \d+ \/ \d+\b.*$/s, '');

/**
 * Classe une ligne : la PREMIÈRE règle dont le compte suivi, le sens et le motif conviennent. Sans règle : à classer.
 * @param {{ compte: string, montant: number, libelle: string }} ligne @param {{ regles: any[], quotesParts?: any }} cfg
 */
export function classer(ligne, cfg) {
  const sens = ligne.montant < 0 ? 'debit' : 'credit';
  for (const r of cfg.regles) {
    if (r.comptes && !r.comptes.includes(ligne.compte)) continue;
    if (r.sens && r.sens !== sens) continue;
    if (!new RegExp(r.libelle, 'i').test(sansPied(ligne.libelle))) continue;
    // quote-part sans taux prouvé : la part LMNP n'est pas connue, la ligne attend sa pièce (jamais 100 % LMNP par défaut)
    const qp = r.categorie?.quotePart ? (/** @type {any} */ (cfg).quotesParts || {})[r.categorie.quotePart] : null;
    if (qp && !partValide(qp)) return { regle: r.id, categorie: { type: 'piece', raison: qp.raison || 'quote-part à prouver', lmnp: r.categorie } };
    return { regle: r.id, categorie: r.categorie };
  }
  return { regle: null, categorie: null, raison: 'aucune règle écrite ne couvre ce libellé (règle 2 : rien par défaut)' };
}

/**
 * Lot 16 (20/12/2026) : bien d'un versement de plateforme lu sur le n° de propriété ou d'établissement imprimé dans le libellé
 * (source.proprietes de config/intermediaires.json : n° → bien). Aucun n°, ou les n° de deux biens = null (règle 2 : rien par défaut).
 * @param {string} libelle @param {{ proprietes?: Record<string, string> }} [source]
 */
export function bienDuLibelle(libelle, source) {
  const biens = new Set(Object.entries(source?.proprietes || {}).filter(([n]) => new RegExp(`(?:^|\\D)${n}(?:\\D|$)`).test(String(libelle))).map(([, b]) => b));
  return biens.size === 1 ? [...biens][0] : null;
}

/**
 * Unités à classer : les lignes de banque, sauf celles ventilées (prélèvement d'une carte à débit différé), remplacées par
 * leurs parts. Chaque unité garde l'identifiant de sa ligne (compte|fichier|rang) et son rang de part.
 * @param {{ compte: string, fichier?: string, empreinte?: string, rang: number, date: string, montant: number, libelle: string }[]} lignes
 * @param {{ ligne: { compte: string, rang: number, empreinte?: string, fichier?: string }, parts: { date: string|null, montant: number, libelle: string }[] }[]} ventilations
 */
export function unites(lignes, ventilations = []) {
  const cle = (/** @type {any} */ l) => `${l.compte}|${l.releve || l.empreinte || l.fichier || ''}|${l.rang}`;
  const v = new Map(ventilations.map((x) => [cle(x.ligne), x]));
  const out = [];
  for (const l of lignes) {
    const x = v.get(cle(l));
    if (!x) { out.push({ ...l, id: cle(l), part: 0 }); continue; }
    x.parts.forEach((p, i) => out.push({ ...l, id: cle(l), part: i + 1, dateAchat: p.date, montant: p.montant, libelle: p.libelle }));
  }
  return out;
}

/**
 * Juge de l'étape 4 sur une année.
 * @param {{ unites: any[], fec: { num: string, date: string, compte: string, libelle: string, debit: number, credit: number, journal?: string }[]|null,
 *   cfg: any, an: number, prisParSource?: (l: any) => boolean }} p
 *   prisParSource : écriture du FEC déjà jugée à l'étape 3 (intermédiaires) ; elle sort du juge de l'étape 4
 */
export function jugerClassement({ unites: us, fec, cfg, an, prisParSource = () => false }) {
  const annee = us.filter((u) => String(u.date).startsWith(`${an}`));
  const classees = annee.map((u) => ({ ...u, ...classer(u, cfg) }));
  const aClasser = classees.filter((u) => !u.regle);
  /** @type {Record<string, number>} */ const parType = {};
  for (const u of classees) if (u.categorie) parType[u.categorie.type] = (parType[u.categorie.type] || 0) + 1;
  /** @type {Record<string, number>} */ const parRegle = {};
  for (const u of classees) if (u.regle) parRegle[u.regle] = (parRegle[u.regle] || 0) + 1;
  // comptes du plan comptable jugés : ceux des règles lmnp + ceux listés dans la config (même sans ligne de banque)
  const comptes = [...new Set([...(cfg.comptesJuges || []), ...cfg.regles.filter((r) => r.categorie?.type === 'lmnp').map((r) => r.categorie.compte)])].sort();
  /** @type {any[]} */ const parCompte = [];
  if (fec) {
    for (const c of comptes) {
      const ecr = fec.filter((l) => l.compte === c && l.date.startsWith(`${an}`) && !(cfg.journauxHorsJuge || []).includes(l.journal) && !prisParSource(l))
        .map((l) => ({ num: l.num, date: l.date, montant: l.debit - l.credit, libelle: l.libelle }));
      const ban = classees.filter((u) => u.categorie?.type === 'lmnp' && u.categorie.compte === c).map((u) => ({ id: `${u.id}#${u.part}`, date: u.date, montant: -u.montant, libelle: u.libelle, regle: u.regle }));
      const p = apparierGroupes(apparier(ecr, ban, cfg.fenetreJours || 120));
      parCompte.push({ compte: c, fec: ecr.reduce((s, e) => s + e.montant, 0), banque: ban.reduce((s, b) => s + b.montant, 0), ecritures: ecr.length, lignes: ban.length, fecSeul: p.gauche, banqueSeule: p.droite, groupes: p.groupes.length, annulees: p.annulees.length });
    }
  }
  // prêts : chaque échéance prélevée = une échéance passée par le cabinet (crédit du compte 164 du prêt, ventilée ensuite en
  // capital et intérêts par le tableau d'amortissement) ; un prêt sans compte 164 au FEC garde toutes ses lignes en écart
  if (fec) {
    for (const pr of cfg.prets || []) {
      const ecr = (pr.comptes || []).length ? fec.filter((l) => pr.comptes.includes(l.compte) && l.credit > 0 && l.date.startsWith(`${an}`) && !(cfg.journauxHorsJuge || []).includes(l.journal))
        .map((l) => ({ num: l.num, date: l.date, montant: l.credit - l.debit, libelle: l.libelle })) : [];
      const ban = classees.filter((u) => u.categorie?.type === 'pret' && u.categorie.pret === pr.id).map((u) => ({ id: `${u.id}#${u.part}`, date: u.date, montant: -u.montant, libelle: u.libelle, regle: u.regle }));
      const p = apparierGroupes(apparier(ecr, ban, cfg.fenetreJours || 120));
      parCompte.push({ compte: `pret:${pr.id}`, fec: ecr.reduce((s, e) => s + e.montant, 0), banque: ban.reduce((s, b) => s + b.montant, 0), ecritures: ecr.length, lignes: ban.length, fecSeul: p.gauche, banqueSeule: p.droite, groupes: p.groupes.length, annulees: p.annulees.length });
    }
  }
  // virements internes : chaque sortie d'un compte suivi a son arrivée sur un autre compte suivi (montant opposé au centime,
  // au plus 5 jours) ; une jambe seule = compte non suivi (règle 10) ou erreur de règle : écart « interne »
  {
    // lot A26e : ligne appariée au poste annexe du même relevé (jambe « poste-annexe ») : son autre jambe est imprimée, jamais cherchée
    const toutes = us.map((u) => ({ ...u, ...classer(u, cfg) })).filter((u) => u.categorie?.type === 'interne' && u.categorie.jambe !== 'poste-annexe');
    const it = toutes.map((u) => ({ id: `${u.id}#${u.part}`, date: u.date, montant: u.montant, compte: u.compte, libelle: u.libelle, annee: String(u.date).startsWith(`${an}`) }));
    const pris = new Set();
    apparierVirements(it, { predicat: (x, y) => y.compte !== x.compte || /annul|rejet/i.test(`${x.libelle} ${y.libelle}`), depart: 'debits', ordre: 'glouton', pris });
    const seuls = it.filter((x, i) => x.annee && !pris.has(i));
    parCompte.push({ compte: 'interne', fec: 0, banque: 0, ecritures: 0, lignes: it.filter((x) => x.annee).length, fecSeul: [], banqueSeule: seuls, groupes: 0, annulees: 0 });
  }
  // comptes de charges, produits et immobilisations du FEC de l'année que le juge ne regarde pas : jamais en silence
  const horsJuge = !fec ? [] : [...new Set(fec.filter((l) => /^[267]/.test(l.compte) && l.date.startsWith(`${an}`) && !(cfg.journauxHorsJuge || []).includes(l.journal) && !prisParSource(l)).map((l) => l.compte))]
    .filter((c) => !comptes.includes(c) && !(cfg.prets || []).some((p) => (p.comptes || []).includes(c)) && !(cfg.comptesExclus || {})[c]).sort();
  const exceptions = classees.filter((u) => u.categorie?.exception).length;
  return { unites: classees.length, aClasser, parType, parRegle, parCompte, horsJuge, exceptions, partExceptions: classees.length ? exceptions / classees.length : 0, classees };
}

/** écart en jours calendaires entre deux dates AAAA-MM-JJ */
const ecartJours = (/** @type {string} */ x, /** @type {string} */ y) => Math.abs(Date.parse(`${x}T12:00:00Z`) - Date.parse(`${y}T12:00:00Z`)) / 864e5;
/** fenêtre d'appariement de deux jambes d'un virement (jours calendaires) : celle de l'étape 4 (virements internes) */
export const VIREMENT_J = 5;

/**
 * Lot FCI-31a : LA fonction qui apparie deux lignes de banque de montants opposés au centime, à VIREMENT_J jours au plus
 * (virements internes de l'étape 4, annulations et lignes en face d'une entité). Chaque ligne est prise une seule fois ; les
 * lignes déjà dans « pris » (famille précédente) ne sont plus candidates.
 *   ordre « glouton » (étape 4, inchangé) : chaque débit de l'exercice, dans l'ordre reçu, prend la candidate la plus proche (depart ignoré) ;
 *   ordre « paires » : toutes les paires possibles triées par écart de jours, puis date, puis id, prises dans cet ordre
 *     (aucune jambe volée par une ligne lue plus tôt) ; depart « tous » : débits ET crédits de l'exercice.
 * @param {{ id?: string, date: string, montant: number, compte: string, libelle: string, annee: boolean }[]} it
 * @param {{ predicat: (x: any, y: any) => boolean, depart?: 'debits' | 'tous', ordre?: 'glouton' | 'paires', pris?: Set<number> }} o
 * @returns {[number, number][]} paires d'indices (x = la ligne de départ)
 */
export function apparierVirements(it, { predicat, depart = 'debits', ordre = 'glouton', pris = new Set() }) {
  /** @type {[number, number][]} */ const out = [];
  const part = (/** @type {any} */ x) => x.annee && (depart === 'tous' || x.montant < 0);
  const ok = (/** @type {number} */ i, /** @type {number} */ k) => k !== i && !pris.has(k) && it[k].montant === -it[i].montant && predicat(it[i], it[k]) && ecartJours(it[i].date, it[k].date) <= VIREMENT_J;
  if (ordre === 'glouton') {
    for (const [i, x] of it.entries()) {
      if (pris.has(i) || x.montant >= 0 || !x.annee) continue;
      let best = -1, d = Infinity;
      it.forEach((y, k) => { if (ok(i, k) && ecartJours(x.date, y.date) < d) { best = k; d = ecartJours(x.date, y.date); } });
      if (best >= 0) { pris.add(i); pris.add(best); out.push([i, best]); }
    }
    return out;
  }
  /** @type {[number, number, number][]} */ const c = [];
  it.forEach((x, i) => { if (part(x) && !pris.has(i)) it.forEach((_, k) => { if (ok(i, k) && !(part(it[k]) && k < i && ok(k, i))) c.push([ecartJours(x.date, it[k].date), i, k]); }); });
  const cle = (/** @type {number} */ i) => `${it[i].date}|${String(i).padStart(9, '0')}`; // ordre reçu (rang du relevé), jamais l'id en texte (« 10 » < « 9 »)
  c.sort((a, b) => a[0] - b[0] || cle(Math.min(a[1], a[2])).localeCompare(cle(Math.min(b[1], b[2]))) || cle(a[1]).localeCompare(cle(b[1])) || cle(a[2]).localeCompare(cle(b[2])));
  for (const [, i, k] of c) if (!pris.has(i) && !pris.has(k)) { pris.add(i); pris.add(k); out.push([i, k]); }
  return out;
}

/**
 * Appariement d'écritures du FEC et de lignes classées du même compte : même montant au centime, dates à au plus « fenetre »
 * jours, les paires les plus proches d'abord, chacune une seule fois. Rend ce qui reste de chaque côté.
 * @param {{ date: string, montant: number }[]} a @param {{ date: string, montant: number }[]} b @param {number} fenetre
 */
export function apparier(a, b, fenetre) {
  const jours = (/** @type {string} */ x, /** @type {string} */ y) => Math.abs(Date.parse(`${x}T12:00:00Z`) - Date.parse(`${y}T12:00:00Z`)) / 864e5;
  const prisB = new Set(), prisA = new Set();
  // toutes les paires possibles (même montant, dans la fenêtre), les plus proches d'abord : un mois sans ligne ne décale
  // jamais les mois suivants ; à égalité, l'ordre des dates décide (stable)
  const paires = [];
  a.forEach((x, i) => b.forEach((y, k) => { if (y.montant === x.montant) { const d = jours(x.date, y.date); if (d <= fenetre) paires.push([d, i, k]); } }));
  paires.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  for (const [, i, k] of paires) if (!prisA.has(i) && !prisB.has(k)) { prisA.add(i); prisB.add(k); }
  return { gauche: a.filter((_, i) => !prisA.has(i)), droite: b.filter((_, i) => !prisB.has(i)) };
}

/**
 * Après l'appariement 1 à 1, trois appariements par groupe, sans montant écrit dans aucune règle :
 * 1) deux écritures du FEC de même libellé qui s'annulent (passée puis annulée) ;
 * 2) une écriture du FEC = somme des lignes de banque restantes d'une même règle (ex. loyer annuel passé en une fois) ;
 * 3) une ligne de banque = somme des écritures restantes du FEC de même libellé (ex. facture HT + TVA passées à part).
 * @param {{ gauche: any[], droite: any[] }} p
 */
export function apparierGroupes({ gauche, droite }) {
  let g = [...gauche], d = [...droite];
  const annulees = [];
  for (let i = 0; i < g.length; i++) {
    const j = g.findIndex((y, k) => k > i && y.libelle === g[i].libelle && y.montant === -g[i].montant);
    if (j > 0) { annulees.push(g[i], g[j]); g = g.filter((_, k) => k !== i && k !== j); i--; }
  }
  const groupes = [];
  for (const e of [...g]) {
    /** @type {Record<string, any[]>} */ const parRegle = {};
    for (const b of d) (parRegle[b.regle || ''] ||= []).push(b);
    const trouve = Object.values(parRegle).find((bs) => bs.reduce((s, b) => s + b.montant, 0) === e.montant);
    if (trouve) { groupes.push({ fec: [e], banque: trouve }); g = g.filter((x) => x !== e); d = d.filter((x) => !trouve.includes(x)); }
  }
  for (const b of [...d]) {
    /** @type {Record<string, any[]>} */ const parLib = {};
    for (const e of g) (parLib[e.libelle] ||= []).push(e);
    const trouve = Object.values(parLib).find((es) => es.length > 1 && es.reduce((s, e) => s + e.montant, 0) === b.montant);
    if (trouve) { groupes.push({ fec: trouve, banque: [b] }); d = d.filter((x) => x !== b); g = g.filter((x) => !trouve.includes(x)); }
  }
  return { gauche: g, droite: d, annulees, groupes };
}

/**
 * Écarts du juge de l'étape 4, un par compte du plan comptable (ou par prêt) qui ne tombe pas juste : la clé est le compte,
 * la valeur (signée par le serveur, jamais publiée) la liste triée de ce qui reste de chaque côté. Raison SANS montant.
 * @param {ReturnType<typeof jugerClassement>} j
 */
export function ecartsClassement(j) {
  // valeur envoyée au serveur = condensé SHA-256 de la liste (une liste longue dépasserait la taille permise ; le serveur
  // signe ensuite ce condensé par HMAC : la liste ne quitte jamais le robot)
  const h = (/** @type {string} */ v) => `sha256:${crypto.createHash('sha256').update(v).digest('hex')}`;
  return ecartsBruts(j).map((e) => ({ ...e, valeur: h(e.valeur) }));
}

/** @param {ReturnType<typeof jugerClassement>} j */
function ecartsBruts(j) {
  const pieces = j.classees.filter((u) => u.categorie?.type === 'piece');
  const enAttente = pieces.length ? [{ cle: 'pieces', valeur: JSON.stringify(pieces.map((u) => [u.id, u.part, u.regle]).sort()), raison: `pieces : ${pieces.length} ligne(s) dont la catégorie attend sa pièce (étape 5)` }] : [];
  return [...enAttente, ...j.parCompte.filter((c) => c.fecSeul.length || c.banqueSeule.length).map((c) => ({
    cle: c.compte,
    valeur: JSON.stringify({ fec: c.fecSeul.map((/** @type {any} */ e) => [e.date, e.montant]).sort(), banque: c.banqueSeule.map((/** @type {any} */ b) => [b.date, b.montant]).sort() }),
    raison: c.compte === 'interne' ? `interne : ${c.banqueSeule.length} virement(s) entre comptes de Franck sans l'autre jambe sur un compte suivi (règle 10)`
      : `${c.compte} : ${c.fecSeul.length} écriture(s) du FEC sans ligne de banque, ${c.banqueSeule.length} ligne(s) de banque sans écriture`,
  }))];
}
