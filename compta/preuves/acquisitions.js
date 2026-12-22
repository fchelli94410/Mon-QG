// Lot A-5a-2a1, action 23 (feuille de route LMNP 2025 : acquisitions de l'exercice, case 028/182, par composants ;
// docs/PLAN-RECONSTRUCTION.md, étape 6). Fonction pure, sans réseau ni IA ; non branchée. INVENTAIRE SANS PREUVE : la preuve
// « facture + paiement au centime » vient au lot A-5a-2a2 ; d'ici là aucun achat n'est « prouvee » (raison preuve-non-branchee).
// Règles et LISTE FERMÉE des raisons : config/fin-lmnp.json › acquisitions ; toute raison du code passe par la fonction R (test config ↔ code
// dans les deux sens). Le FEC du cabinet sert de comparaison (écart avec cause), jamais de juge recopié.
//  - acquisition = ligne du FEC de l'exercice au débit d'un compte 20/21, HORS journaux d'ouverture (les à-nouveaux ne sont jamais des
//    acquisitions : piège de l'ancienne case 182 ; journaux d'ouverture inconnus = raison, aucun compte égal), lue par
//    compta/preuves/ligne-fec.js ; tout crédit 20/21 est listé « à prouver » ; écriture = clé journal|numéro (comme
//    compta/preuves/prets-interets.js › attribuerInterets), jamais le numéro seul : transfert (l'écriture crédite 20/21/23) et apport
//    (108 au crédit dans l'écriture) listés « à prouver » ; débit sans numéro d'écriture = contrepartie non lue ;
//  - terrain (comptes_terrain) : jamais amorti ; valeur = valeur de l'acte × part du terrain, lues dans l'acte (actes, fichier exigé),
//    arrondi écrit (terrain_arrondi) ; plan « à prouver » tant que la source du non-amortissement n'est pas lue ;
//  - composant et durée : UNE règle de config ; plusieurs = à prouver ; source de la durée non lue = plan « à prouver » ;
//  - même montant en charge sans contre-écriture, avec le nom du bien ou un mot distinctif de l'achat : double-passage-charge.
import { createRequire } from 'node:module';
import { lireLigneFec, codeJournal, dateOk } from './ligne-fec.js';
import { net } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').acquisitions;
export const VERSION_ACQUISITIONS = 'acquisitions-3';
/** raison de la liste fermée (repérée par le test config ↔ code) @param {string} x */
const R = (x) => x;
/** jours de a à b (signé) ; NaN si une date n'est pas AAAA-MM-JJ réelle @param {any} a @param {any} b */
const ecartJ = (a, b) => (dateOk(a) && dateOk(b) ? (Date.parse(b) - Date.parse(a)) / 864e5 : NaN);
const dansFenetre = (/** @type {any} */ a, /** @type {any} */ b, /** @type {number} */ n) => { const j = ecartJ(a, b); return Number.isFinite(j) && Math.abs(j) <= n; };
const commence = (/** @type {any} */ c, /** @type {string[]} */ ps) => ps.some((p) => String(c || '').startsWith(p));
const partOk = (/** @type {any} */ p) => p && Number.isSafeInteger(p.numerateur) && Number.isSafeInteger(p.denominateur) && p.denominateur > 0 && p.numerateur >= 0 && p.numerateur <= p.denominateur;
/** valeur du terrain lue dans l'acte (règle écrite : acquisitions.terrain_arrondi) @param {any} ac */
const terrainDe = (ac) => Math.round(ac.valeur_acte * ac.part_terrain.numerateur / ac.part_terrain.denominateur);
const acteLu = (/** @type {any} */ ac) => ac.lu === true && typeof ac.fichier === 'string' && ac.fichier.trim() !== '' && Number.isSafeInteger(ac.valeur_acte) && ac.valeur_acte > 0 && partOk(ac.part_terrain);
/** clé d'écriture journal|numéro ; null si le numéro manque @param {any} l */
const cleEcriture = (l) => { const e = l.ecriture == null ? '' : String(l.ecriture).trim(); return e && l.journal ? `${l.journal}|${e}` : null; };

/** biens : id, nom, nom court → id (un seul bien), mots des noms, bien lu dans un libellé @param {any[]} biens */
export function lesBiens(biens) {
  const bs = (biens || []).filter((b) => b && typeof b.id === 'string' && b.id);
  const cle = (/** @type {any} */ x) => net(x).replace(/ /g, '');
  const idDe = (/** @type {any} */ x) => {
    if (x == null || cle(x) === '') return null;
    const ids = new Set(bs.filter((b) => [b.id, b.nom, b.nomCourt].some((n) => n != null && cle(n) === cle(x))).map((b) => b.id));
    return ids.size === 1 ? [...ids][0] : null;
  };
  const mots = new Map(bs.map((b) => [b.id, new Set([b.id, b.nom, b.nomCourt].filter(Boolean).flatMap((n) => net(n).split(' ')).filter((m) => m.length >= 4))]));
  const noms = new Set([...mots.values()].flatMap((s) => [...s]));
  const duLibelle = (/** @type {any} */ lib) => { const l = ` ${net(lib)} `; const t = [...mots].filter(([, s]) => [...s].some((m) => l.includes(` ${m} `))); return t.length === 1 ? t[0][0] : null; };
  return { idDe, mots, noms, duLibelle };
}

/**
 * Lit le FEC : lignes de l'exercice hors ouverture, débits et crédits 20/21, écritures de transfert et d'apport (clé journal|numéro).
 * Règle unique, reprise par le contrôle. @param {any} fec @param {any} journauxOuverture @param {number} an @param {any} cfg
 */
export function lireFecAcquisitions(fec, journauxOuverture, an, cfg = CFG) {
  /** @type {string[]} */ const raisons = [];
  if (!fec.length) raisons.push(R('fec-vide'));
  const jo = Array.isArray(journauxOuverture) ? journauxOuverture : [];
  const ouv = new Set(jo.map(codeJournal));
  const ouvInconnus = !jo.length || ouv.has(null);
  if (ouvInconnus) raisons.push(R('journaux-ouverture-inconnus'));
  const lues = fec.map(lireLigneFec);
  if (lues.some((x) => x.raisons.length)) raisons.push(R('fec-illisible'));
  const ex = lues.filter((x) => !x.raisons.length).map((x) => /** @type {any} */ (x.ligne)).filter((l) => l.date.startsWith(`${an}-`) && !ouv.has(l.journal));
  const immo = (/** @type {any} */ l) => commence(l.compte, cfg.comptes_immobilisation);
  const debits = ex.filter((l) => immo(l) && l.debit - l.credit > 0);
  const credits = ex.filter((l) => immo(l) && l.debit - l.credit < 0);
  const transferts = new Set(ex.filter((l) => l.credit - l.debit > 0 && (immo(l) || commence(l.compte, cfg.comptes_en_cours))).map(cleEcriture).filter(Boolean));
  const apports = new Set(ex.filter((l) => commence(l.compte, [cfg.compte_apport]) && l.credit - l.debit > 0).map(cleEcriture).filter(Boolean));
  const charges = ex.filter((l) => commence(l.compte, cfg.comptes_charge));
  return { raisons, ouvInconnus, debits, credits, transferts, apports, charges };
}

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], biens?: any[], quotePart?: string[], actes?: any[], cfg?: any }} e
 *   actes : acquisitions.actes[an] par défaut
 */
export function acquisitionsLmnp({ an, fec, journauxOuverture, biens = [], quotePart = [], actes, cfg = CFG }) {
  const base = { version: VERSION_ACQUISITIONS, an };
  if (!Array.isArray(fec)) return { ...base, raisons: [R('fec-absent')], acquisitions: [], comptes: [], compte: { total: 0, prouvees: 0, a_prouver: 0, plans_a_prouver: 0 } };
  const F = lireFecAcquisitions(fec, journauxOuverture, an, cfg);
  const raisonsGlobales = F.raisons;
  const lesActes = Array.isArray(actes) ? actes : ((cfg.actes || {})[String(an)] || []);
  const B = lesBiens(biens);
  const qpListe = Array.isArray(quotePart) ? quotePart : [null];
  const qpInconnue = qpListe.some((q) => !B.idDe(q));
  const qp = new Set(qpListe.map(B.idDe).filter(Boolean));
  const nb = (/** @type {string} */ compte, /** @type {(r: any) => boolean} */ f) => F.charges.filter((r) => r.compte === compte && f(r)).length;

  const evaluer = (/** @type {any} */ l) => {
    const v = l.debit - l.credit, terrain = commence(l.compte, cfg.comptes_terrain), ke = cleEcriture(l);
    /** @type {string[]} */ const raisons = [];
    const bien = B.duLibelle(l.libelle);
    const a = { cle: l.cle, source: 'fec', compte: l.compte, date: l.date, montant: v, libelle: l.libelle ?? null, bien, terrain, plan: planDe(l, cfg),
      piece: /** @type {string | null} */ (null), paiement: /** @type {any} */ (null), statut: 'a-prouver', raisons };
    if (raisonsGlobales.includes(R('fec-illisible'))) raisons.push(R('fec-illisible'));
    if (F.ouvInconnus) raisons.push(R('journaux-ouverture-inconnus'));
    if (!bien) raisons.push(R('bien-inconnu'));
    if ((bien && qp.has(bien)) || qpInconnue) raisons.push(R('quote-part-a-prouver'));
    if (!ke) raisons.push(R('ecriture-inconnue'));
    if (ke && F.transferts.has(ke)) raisons.push(R('transfert-entre-immobilisations'));
    if (ke && F.apports.has(ke)) raisons.push(R('apport-exploitant'));
    // même montant en charge, sans contre-écriture, avec le nom du bien ou un mot distinctif de l'achat
    const motsAchat = net(l.libelle).split(' ').filter((m) => m.length >= 4 && !MOTS_METIER.has(m) && !B.noms.has(m));
    const nomBien = bien ? [.../** @type {Set<string>} */ (B.mots.get(bien) || new Set())] : [];
    const dbl = F.charges.filter((c) => c.debit - c.credit === v && dansFenetre(c.date, l.date, cfg.fenetre_jours)
      && [...motsAchat, ...nomBien].some((m) => ` ${net(c.libelle)} `.includes(` ${m} `))
      && nb(c.compte, (r) => r.debit - r.credit === v) > nb(c.compte, (r) => r.credit - r.debit === v));
    if (dbl.length) { raisons.push(R('double-passage-charge')); /** @type {any} */ (a).double_passage = dbl.length === 1 ? dbl[0].cle : null; }
    if (terrain) {
      const ac = lesActes.filter((/** @type {any} */ x) => x && bien && B.idDe(x.bien) === bien);
      if (!ac.length) raisons.push(R('terrain-acte-absent'));
      else if (ac.length > 1 || !acteLu(ac[0])) raisons.push(R('terrain-acte-non-lu'));
      else {
        const t = terrainDe(ac[0]);
        /** @type {any} */ (a).terrain_acte = t; /** @type {any} */ (a).acte = ac[0].fichier;
        if (t !== v) raisons.push(R('terrain-ecart-acte'));
      }
    }
    raisons.push(R('preuve-non-branchee'));
    return a;
  };
  const acquisitions = F.debits.map(evaluer);
  // crédits 20/21 de l'exercice : jamais un achat, listés à prouver
  for (const l of F.credits) {
    acquisitions.push({ cle: l.cle, source: 'fec', compte: l.compte, date: l.date, montant: l.debit - l.credit, libelle: l.libelle ?? null, bien: B.duLibelle(l.libelle),
      terrain: commence(l.compte, cfg.comptes_terrain), plan: planDe(l, cfg), piece: null, paiement: null, statut: 'a-prouver', raisons: [R('credit-immobilisation')] });
  }
  const comptes = comparerComptes(acquisitions, raisonsGlobales);
  const n = (/** @type {string} */ s) => acquisitions.filter((x) => x.statut === s).length;
  return { ...base, raisons: raisonsGlobales, acquisitions, comptes,
    compte: { total: acquisitions.length, prouvees: n('prouvee'), a_prouver: n('a-prouver'), plans_a_prouver: acquisitions.filter((x) => x.plan.statut !== 'sourcee').length } };
}

/** comparaison au FEC compte par compte : fec = débits, credits = crédits, appli = prouvées ; égal seulement au centime et sans cause
 * @param {any[]} acquisitions @param {string[]} raisonsGlobales */
function comparerComptes(acquisitions, raisonsGlobales) {
  return [...new Set(acquisitions.map((x) => x.compte))].sort().map((c) => {
    const xs = acquisitions.filter((x) => x.compte === c);
    const somme = (/** @type {any[]} */ ys) => ys.reduce((s, x) => s + x.montant, 0);
    const f = somme(xs.filter((x) => x.source === 'fec' && x.montant > 0)), credits = somme(xs.filter((x) => x.source === 'fec' && x.montant < 0));
    const appli = somme(xs.filter((x) => x.statut === 'prouvee'));
    const causes = [...new Set([...raisonsGlobales, ...xs.flatMap((x) => x.raisons)])];
    return { compte: c, fec: f, credits, appli, egal: f === appli && !causes.length, causes };
  });
}

/** composant, durée et source d'une ligne : UNE règle qui convient (plusieurs = à prouver) ; terrain jamais amorti @param {any} l @param {any} cfg */
export function planDe(l, cfg = CFG) {
  const lib = net(l.libelle), terrain = commence(l.compte, cfg.comptes_terrain);
  const rs = (cfg.composants || []).filter((/** @type {any} */ c) => commence(l.compte, c.comptes) && (!c.motif || new RegExp(c.motif).test(lib)));
  const src = cfg.composants_source || {}, srcT = cfg.comptes_terrain_source || {};
  const vide = { composant: null, amortissable: terrain ? false : null, duree_ans: null, source: null, source_lue: false, statut: 'a-prouver' };
  if (!rs.length) return { ...vide, raisons: [R('composant-sans-regle')] };
  if (rs.length > 1) return { ...vide, raisons: [R('composant-plusieurs-regles')] };
  const r = rs[0];
  // terrain : jamais de durée, jamais amorti ; plan sourcé seulement si la source du non-amortissement est lue
  if (terrain || r.amortissable !== true) {
    const lue = srcT.lue === true;
    return { composant: r.id, amortissable: false, duree_ans: null, source: srcT.texte || null, source_lue: lue, statut: lue ? 'sourcee' : 'a-prouver', raisons: lue ? [] : [R('terrain-source-non-lue')] };
  }
  const plan = { composant: r.id, amortissable: true, duree_ans: r.duree_ans ?? null, source: src.texte || null, source_lue: src.lue === true };
  return plan.duree_ans != null && plan.source_lue ? { ...plan, statut: 'sourcee', raisons: [] } : { ...plan, statut: 'a-prouver', raisons: [R('duree-source-non-lue')] };
}

/**
 * Test bloquant (action 23, lot A-5a-2a1) : aucun achat « prouvee » (preuve non branchée) ; chaque « à prouver » a une raison de la
 * liste fermée ; terrain jamais amorti ; durée seulement avec sa source lue ; chaque débit 20/21 de l'exercice hors ouverture est listé
 * au montant du FEC, et rien d'autre ; comptes[] recalculés depuis le FEC : fec, appli, et égal seulement si fec = appli au centime,
 * sans cause. Rend la liste des manquements (vide = conforme).
 * @param {any} r résultat d'acquisitionsLmnp
 * @param {{ fec?: any[] | null, journauxOuverture?: string[], cfg?: any }} [o]
 */
export function controlerAcquisitions(r, { fec = null, journauxOuverture = [], cfg = CFG } = {}) {
  /** @type {string[]} */ const err = [];
  const acqs = (r && Array.isArray(r.acquisitions)) ? r.acquisitions : [];
  for (const a of acqs) {
    const plan = a.plan || {}, rs = Array.isArray(a.raisons) ? a.raisons : [], prs = Array.isArray(plan.raisons) ? plan.raisons : [];
    for (const x of [...rs, ...prs]) if (!(x in cfg.raisons)) err.push(`${a.cle} : raison hors liste fermée (${x})`);
    if (a.terrain && (plan.amortissable !== false || plan.duree_ans != null)) err.push(`${a.cle} : terrain amorti`);
    if (plan.duree_ans != null && (cfg.composants_source || {}).lue !== true) err.push(`${a.cle} : durée sans source lue`);
    if (plan.statut !== 'sourcee' && !prs.length) err.push(`${a.cle} : plan à prouver sans raison`);
    if (a.statut === 'prouvee') { err.push(`${a.cle} : prouvée alors que la preuve n'est pas branchée`); continue; }
    if (a.statut !== 'a-prouver') { err.push(`${a.cle} : statut inconnu ${a.statut}`); continue; }
    if (!rs.length) err.push(`${a.cle} : à prouver sans raison`);
  }
  if (!Array.isArray(fec)) { if (acqs.length) err.push('acquisitions sans FEC'); return err; }
  const F = lireFecAcquisitions(fec, journauxOuverture, r && r.an, cfg);
  const l2021 = [...F.debits, ...F.credits];
  if (l2021.some((l) => typeof l.cle !== 'string' || !l.cle) || new Set(l2021.map((l) => l.cle)).size !== l2021.length) err.push('ligne 20/21 du FEC sans clé unique');
  const attendu = new Map(l2021.map((l) => [l.cle, l.debit - l.credit]));
  const vus = new Map(acqs.filter((a) => a.source === 'fec').map((a) => [a.cle, a]));
  for (const [cle, m] of attendu) { const a = vus.get(cle); if (!a) err.push(`${cle} : ligne 20/21 du FEC absente de la liste`); else if (a.montant !== m) err.push(`${cle} : montant différent du FEC`); }
  for (const a of acqs) if (a.source === 'fec' && !attendu.has(a.cle)) err.push(`${a.cle} : listée sans être une ligne 20/21 de l'exercice hors ouverture`);
  // comptes recalculés depuis le FEC (fec) et depuis les prouvées (appli)
  const cs = (r && Array.isArray(r.comptes)) ? r.comptes : [];
  const comptesVus = new Set([...acqs.map((a) => a.compte), ...F.debits.map((l) => l.compte)]);
  for (const c of comptesVus) {
    const x = cs.filter((y) => y && y.compte === c);
    if (x.length !== 1) { err.push(`compte ${c} : absent ou en double dans la comparaison`); continue; }
    const fecC = F.debits.filter((l) => l.compte === c).reduce((s, l) => s + l.debit - l.credit, 0);
    const appli = acqs.filter((a) => a.compte === c && a.statut === 'prouvee').reduce((s, a) => s + a.montant, 0);
    if (x[0].fec !== fecC) err.push(`compte ${c} : total du FEC différent du FEC`);
    if (x[0].appli !== appli) err.push(`compte ${c} : total de l'appli différent des acquisitions prouvées`);
    if (typeof x[0].egal !== 'boolean') err.push(`compte ${c} : égalité illisible`);
    const causes = acqs.filter((a) => a.compte === c).flatMap((a) => a.raisons || []);
    if (x[0].egal === true && (fecC !== appli || !Number.isSafeInteger(fecC) || F.raisons.length || causes.length)) err.push(`compte ${c} : égal sans fec = appli au centime sans cause`);
  }
  return err;
}
