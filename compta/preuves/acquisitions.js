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
//  - même montant en charge sans contre-écriture, avec le nom du bien ou un mot distinctif de l'achat : double-passage-charge ;
//  - 1re relecture du lot A-5a-2a1 : FEC sans ligne lisible datée de l'exercice = fec-vide, ligne datée hors exercice =
//    ligne-hors-exercice (jamais filtrée en silence, même règle que compta/preuves/cessions.js) ; montant négatif ou somme hors des
//    entiers sûrs = montant-hors-bornes ; journal d'ouverture déclaré absent du FEC alors qu'un autre journal ressemble à un
//    à-nouveau (acquisitions.ressemble_a_nouveau) = journal-ouverture-absent, aucun journal choisi ; quote-part non fournie =
//    quote-part-non-fournie ; ligne 20/21 au débit et au crédit = ligne-debit-et-credit ; terrain : SOMME des débits 211 du bien
//    comparée à acte × part ; entrées lues une seule fois (copie figée : accesseur ou Proxy = entree-illisible) ;
//  - lot A-5a-2a1b (2e relecture) : bien lu seulement si le libellé contient son id, son nom complet ou son nom court en mots entiers
//    consécutifs, et seulement si ce nom a un mot distinctif (3 caractères ou plus, une lettre, ni mot de métier MOTS_METIER, ni mot
//    vide MOTS_VIDES de compta/preuves/joindre.js) ; FEC prouvé complet exigé (fecComplet === true, sinon fec-non-complet, comme
//    compta/preuves/cessions.js) ; ligne d'un journal non déclaré d'ouverture dont le code ou le libellé ressemble à un à-nouveau =
//    ligne-ressemble-a-nouveau ; autre ligne 211 sans bien lu = terrain-ligne-sans-bien ; Proxy révoqué = entree-illisible ou
//    manquement, jamais TypeError ; libellé non texte = ligne illisible (fec-illisible) ;
//  - contrôle bloquant : RECALCULE le résultat complet depuis les entrées et exige l'égalité stricte (statuts, raisons, comptes,
//    totaux, terrain, plans), puis vérifie les invariants (liste fermée, terrain non amorti, aucune « prouvee »).
import { createRequire } from 'node:module';
import { types, isDeepStrictEqual } from 'node:util';
import { lireLigneFec, codeJournal, dateOk } from './ligne-fec.js';
import { net, MOTS_VIDES } from './joindre.js';
import { MOTS_METIER } from './ecarts.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').acquisitions;
export const VERSION_ACQUISITIONS = 'acquisitions-5b';
/** raison de la liste fermée (repérée par le test config ↔ code) @param {string} x */
const R = (x) => x;
/** jours de a à b (signé) ; NaN si une date n'est pas AAAA-MM-JJ réelle @param {any} a @param {any} b */
const ecartJ = (a, b) => (dateOk(a) && dateOk(b) ? (Date.parse(b) - Date.parse(a)) / 864e5 : NaN);
const dansFenetre = (/** @type {any} */ a, /** @type {any} */ b, /** @type {number} */ n) => { const j = ecartJ(a, b); return Number.isFinite(j) && Math.abs(j) <= n; };
const commence = (/** @type {any} */ c, /** @type {string[]} */ ps) => ps.some((p) => String(c || '').startsWith(p));
const partOk = (/** @type {any} */ p) => p && Number.isSafeInteger(p.numerateur) && Number.isSafeInteger(p.denominateur) && p.denominateur > 0 && p.numerateur >= 0 && p.numerateur <= p.denominateur;
/** valeur du terrain lue dans l'acte (règle écrite : acquisitions.terrain_arrondi) @param {any} ac */
const terrainDe = (ac) => Math.round(ac.valeur_acte * ac.part_terrain.numerateur / ac.part_terrain.denominateur);
const acteLu = (/** @type {any} */ ac) => ac.lu === true && typeof ac.fichier === 'string' && ac.fichier.trim() !== '' && Number.isSafeInteger(ac.valeur_acte) && ac.valeur_acte > 0
  && partOk(ac.part_terrain) && Number.isSafeInteger(ac.valeur_acte * ac.part_terrain.numerateur);
/** clé d'écriture journal|numéro ; null si le numéro manque @param {any} l */
const cleEcriture = (l) => { const e = l.ecriture == null ? '' : String(l.ecriture).trim(); return e && l.journal ? `${l.journal}|${e}` : null; };
/** somme de montants en entiers sûrs ; null dès qu'elle en sort @param {number[]} ms */
const sommeSure = (ms) => ms.reduce((/** @type {number | null} */ s, m) => (s == null || !Number.isSafeInteger(m) || !Number.isSafeInteger(s + m) ? null : s + m), 0);

/**
 * Copie figée d'une valeur (relecture 1, FAIBLE) : chaque champ lu UNE fois par son descripteur ; seuls les tableaux et objets
 * simples sont copiés ; Proxy, accesseur (getter), fonction ou autre objet = exception (l'appelant la rend en raison ou en manquement).
 * @param {any} x @param {number} [prof]
 */
export function figer(x, prof = 0) {
  if (typeof x === 'function' || typeof x === 'symbol') throw new Error('valeur non simple');
  if (x === null || typeof x !== 'object') return x;
  if (prof > 32 || types.isProxy(x)) throw new Error('proxy ou profondeur');
  const tab = Array.isArray(x), proto = Object.getPrototypeOf(x);
  if (tab ? proto !== Array.prototype : (proto !== Object.prototype && proto !== null)) throw new Error('objet non simple');
  /** @type {any} */ const c = tab ? [] : {};
  for (const k of Object.keys(x)) {
    const d = /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(x, k));
    if (!d || !Object.prototype.hasOwnProperty.call(d, 'value')) throw new Error('accesseur');
    Object.defineProperty(c, k, { value: figer(d.value, prof + 1), enumerable: true, writable: true, configurable: true });
  }
  return c;
}

/** éléments d'un tableau lus une fois par leur descripteur (chaque ligne est lue ensuite par lireLigneFec, qui refuse les siennes) ;
 * Proxy ou accesseur = exception @param {any[]} t */
const elements = (t) => {
  if (types.isProxy(t)) throw new Error('proxy');
  return Array.from({ length: t.length }, (_, i) => { const d = Object.getOwnPropertyDescriptor(t, i); if (d && !Object.prototype.hasOwnProperty.call(d, 'value')) throw new Error('accesseur'); return d ? d.value : undefined; });
};

/** mot distinctif d'un nom : 3 caractères ou plus, une lettre, ni mot de métier ni mot vide (lot A-5a-2a1b) @param {string} m */
const distinctif = (m) => m.length >= 3 && /[a-z]/.test(m) && !MOTS_METIER.has(m) && !MOTS_VIDES.has(m);
/** biens : id, nom, nom court → id (un seul bien), noms distinctifs (texte net) de chaque bien, mots des noms, bien lu dans un libellé :
 * id, nom complet ou nom court en mots entiers consécutifs, nom avec au moins un mot distinctif, un seul bien (lot A-5a-2a1b)
 * @param {any[]} biens */
export function lesBiens(biens) {
  const bs = (Array.isArray(biens) ? biens : []).filter((b) => b && typeof b.id === 'string' && b.id);
  const cle = (/** @type {any} */ x) => net(x).replace(/ /g, '');
  const idDe = (/** @type {any} */ x) => {
    if (x == null || cle(x) === '') return null;
    const ids = new Set(bs.filter((b) => [b.id, b.nom, b.nomCourt].some((n) => n != null && cle(n) === cle(x))).map((b) => b.id));
    return ids.size === 1 ? [...ids][0] : null;
  };
  const mots = new Map(bs.map((b) => [b.id, new Set([b.id, b.nom, b.nomCourt].filter((n) => typeof n === 'string').map(net).filter((n) => n.split(' ').some(distinctif)))]));
  const noms = new Set(bs.flatMap((b) => [b.id, b.nom, b.nomCourt]).filter((n) => typeof n === 'string').flatMap((n) => net(n).split(' ')).filter(Boolean));
  const duLibelle = (/** @type {any} */ lib) => { const l = ` ${net(lib)} `; const t = [...mots].filter(([, s]) => [...s].some((n) => l.includes(` ${n} `))); return t.length === 1 ? t[0][0] : null; };
  return { idDe, mots, noms, duLibelle };
}

/** ligne qui ressemble à un à-nouveau (acquisitions.ressemble_a_nouveau : indice, jamais une décision) @param {any} l @param {number} an @param {any} cfg */
const ressembleANouveau = (l, an, cfg) => ressembleParTexte(l, cfg) || ((cfg.ressemble_a_nouveau || {}).premier_jour === true && l.date === `${an}-01-01`);
/** code de journal ou libellé qui ressemble à un à-nouveau (sans la date : indice porté sur la ligne, lot A-5a-2a1b) @param {any} l @param {any} cfg */
const ressembleParTexte = (l, cfg) => { const x = cfg.ressemble_a_nouveau || {};
  return (!!x.journal && new RegExp(x.journal).test(String(l.journal))) || (!!x.libelle && new RegExp(x.libelle).test(net(l.libelle))); };

/**
 * Lit le FEC : lignes de l'exercice hors ouverture, débits et crédits 20/21, écritures de transfert et d'apport (clé journal|numéro).
 * Règle unique, reprise par le contrôle (par le recalcul). @param {any[]} fec @param {any} journauxOuverture @param {number} an @param {any} cfg
 */
export function lireFecAcquisitions(fec, journauxOuverture, an, cfg = CFG, fecComplet = false) {
  /** @type {string[]} */ const raisons = [];
  const jo = Array.isArray(journauxOuverture) ? journauxOuverture : [];
  const ouv = new Set(jo.map(codeJournal));
  const ouvInconnus = !jo.length || ouv.has(null);
  if (ouvInconnus) raisons.push(R('journaux-ouverture-inconnus'));
  // lot A-5a-2a1b (MOYEN) : comme compta/preuves/cessions.js, FEC prouvé complet exigé (défaut false)
  if (fecComplet !== true) raisons.push(R('fec-non-complet'));
  // libellé non texte (FEC : EcritureLib obligatoire) = ligne illisible (lot A-5a-2a1b, FAIBLE)
  const lues = fec.map(lireLigneFec).map((x) => (x.ligne && typeof x.ligne.libelle !== 'string' ? { ligne: null, raisons: ['ligne-fec-illisible'] } : x));
  if (lues.some((x) => x.raisons.length)) raisons.push(R('fec-illisible'));
  const lisibles = lues.filter((x) => !x.raisons.length).map((x) => /** @type {any} */ (x.ligne));
  // montants bornés : débit et crédit entiers sûrs (lireLigneFec) et jamais négatifs
  const bornees = lisibles.filter((l) => l.debit >= 0 && l.credit >= 0);
  if (bornees.length !== lisibles.length) raisons.push(R('montant-hors-bornes'));
  // même règle que compta/preuves/cessions.js : aucune ligne datée de l'exercice = fec-vide ; ligne hors exercice = raison, jamais filtrée en silence
  const dansAn = (/** @type {any} */ l) => l.date.startsWith(`${an}-`);
  if (!bornees.some(dansAn)) raisons.push(R('fec-vide'));
  if (bornees.some((l) => !dansAn(l))) raisons.push(R('ligne-hors-exercice'));
  // journal d'ouverture déclaré absent du FEC alors qu'un autre journal ressemble à un à-nouveau : raison, aucun journal choisi
  const presents = new Set(bornees.map((l) => l.journal));
  if (!ouvInconnus && [...ouv].some((j) => !presents.has(j)) && bornees.some((l) => !ouv.has(l.journal) && ressembleANouveau(l, an, cfg))) raisons.push(R('journal-ouverture-absent'));
  const ex = bornees.filter((l) => dansAn(l) && !ouv.has(l.journal));
  const immo = (/** @type {any} */ l) => commence(l.compte, cfg.comptes_immobilisation);
  const debits = ex.filter((l) => immo(l) && l.debit - l.credit > 0);
  const credits = ex.filter((l) => immo(l) && l.debit - l.credit < 0);
  const nuls = ex.filter((l) => immo(l) && l.debit === l.credit && l.debit > 0);
  const transferts = new Set(ex.filter((l) => l.credit - l.debit > 0 && (immo(l) || commence(l.compte, cfg.comptes_en_cours))).map(cleEcriture).filter(Boolean));
  const apports = new Set(ex.filter((l) => commence(l.compte, [cfg.compte_apport]) && l.credit - l.debit > 0).map(cleEcriture).filter(Boolean));
  const charges = ex.filter((l) => commence(l.compte, cfg.comptes_charge));
  return { raisons, ouvInconnus, debits, credits, nuls, transferts, apports, charges };
}

/**
 * @param {{ an: number, fec: any[] | null, journauxOuverture: string[], biens?: any[], quotePart?: string[], actes?: any[], fecComplet?: boolean, cfg?: any }} e
 *   fecComplet : true seulement si le FEC de l'exercice est prouvé complet (défaut false = fec-non-complet, comme cessions.js)
 *   actes : acquisitions.actes[an] par défaut ; quotePart non fourni = quote-part-non-fournie (jamais [] par défaut)
 */
export function acquisitionsLmnp(e) {
  const vide = { total: 0, prouvees: 0, a_prouver: 0, plans_a_prouver: 0 };
  // lot A-5a-2a1b (FAIBLE) : Proxy (révoqué ou non) reconnu AVANT toute lecture : entree-illisible, jamais TypeError
  if (types.isProxy(e)) return { version: VERSION_ACQUISITIONS, an: null, raisons: [R('entree-illisible')], acquisitions: [], comptes: [], compte: vide };
  const { an, fec: fecBrut, journauxOuverture: joBrut, biens: biensBrut = [], quotePart: qpBrut, actes: actesBrut, fecComplet = false, cfg = CFG } = e || /** @type {any} */ ({});
  const base = { version: VERSION_ACQUISITIONS, an };
  if (types.isProxy(fecBrut)) return { ...base, raisons: [R('entree-illisible')], acquisitions: [], comptes: [], compte: vide };
  if (!Array.isArray(fecBrut)) return { ...base, raisons: [R('fec-absent')], acquisitions: [], comptes: [], compte: { total: 0, prouvees: 0, a_prouver: 0, plans_a_prouver: 0 } };
  // entrées lues une seule fois (copie figée) ; accesseur ou Proxy = entree-illisible (prudent : rien n'est prouvé)
  let illisible = false;
  const lire = (/** @type {any} */ v, /** @type {any} */ defaut) => { try { return figer(v); } catch { illisible = true; return defaut; } };
  /** @type {any[]} */ let fec = [];
  try { fec = elements(fecBrut); } catch { illisible = true; }
  const jo = lire(joBrut, []), biens = lire(biensBrut, []), quotePart = lire(qpBrut, [null]), actesLus = lire(actesBrut, []);
  const F = lireFecAcquisitions(fec, jo, an, cfg, fecComplet);
  const raisonsGlobales = illisible ? [...F.raisons, R('entree-illisible')] : F.raisons;
  const lesActes = Array.isArray(actesLus) ? actesLus : ((cfg.actes || {})[String(an)] || []);
  const B = lesBiens(biens);
  const qpNonFournie = qpBrut === undefined;
  const qpListe = Array.isArray(quotePart) ? quotePart : [null];
  const qpInconnue = qpListe.some((q) => !B.idDe(q));
  const qp = new Set(qpListe.map(B.idDe).filter(Boolean));
  const nb = (/** @type {string} */ compte, /** @type {(r: any) => boolean} */ f) => F.charges.filter((r) => r.compte === compte && f(r)).length;
  // terrain : somme des débits 211 de l'exercice par bien (comparée à acte × part)
  /** @type {Map<string, number[]>} */ const terrainsDu = new Map();
  for (const l of F.debits) if (commence(l.compte, cfg.comptes_terrain)) { const b = B.duLibelle(l.libelle); if (b) terrainsDu.set(b, [...(terrainsDu.get(b) || []), l.debit - l.credit]); }

  const evaluer = (/** @type {any} */ l) => {
    const v = l.debit - l.credit, terrain = commence(l.compte, cfg.comptes_terrain), ke = cleEcriture(l);
    /** @type {string[]} */ const raisons = [...raisonsGlobales];
    const bien = B.duLibelle(l.libelle);
    const a = { cle: l.cle, source: 'fec', compte: l.compte, date: l.date, montant: v, libelle: l.libelle ?? null, bien, terrain, plan: planDe(l, cfg),
      piece: /** @type {string | null} */ (null), paiement: /** @type {any} */ (null), statut: 'a-prouver', raisons };
    if (l.debit > 0 && l.credit > 0) raisons.push(R('ligne-debit-et-credit'));
    if (!bien) raisons.push(R('bien-inconnu'));
    if (qpNonFournie) raisons.push(R('quote-part-non-fournie'));
    else if ((bien && qp.has(bien)) || qpInconnue) raisons.push(R('quote-part-a-prouver'));
    if (!ke) raisons.push(R('ecriture-inconnue'));
    if (ressembleParTexte(l, cfg)) raisons.push(R('ligne-ressemble-a-nouveau'));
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
        // relecture 1 (MOYEN) : SOMME des débits terrain du bien = acte × part, au centime (deux lignes 211 = une seule valeur d'acte)
        // lot A-5a-2a1b (FAIBLE) : une autre ligne 211 de l'exercice sans bien lu peut appartenir à ce bien : pas de concordance
        if (F.debits.some((y) => commence(y.compte, cfg.comptes_terrain) && !B.duLibelle(y.libelle))) raisons.push(R('terrain-ligne-sans-bien'));
        if (sommeSure(/** @type {number[]} */ (terrainsDu.get(/** @type {string} */ (bien))) || []) !== t) raisons.push(R('terrain-ecart-acte'));
      }
    }
    raisons.push(R('preuve-non-branchee'));
    return a;
  };
  const acquisitions = F.debits.map(evaluer);
  // crédits 20/21 de l'exercice : jamais un achat ; lignes au débit = crédit : jamais rien ; listés à prouver
  for (const l of [...F.credits, ...F.nuls]) {
    const raisons = [...raisonsGlobales, ...(l.debit - l.credit < 0 ? [R('credit-immobilisation')] : []), ...(l.debit > 0 && l.credit > 0 ? [R('ligne-debit-et-credit')] : [])];
    acquisitions.push({ cle: l.cle, source: 'fec', compte: l.compte, date: l.date, montant: l.debit - l.credit, libelle: l.libelle ?? null, bien: B.duLibelle(l.libelle),
      terrain: commence(l.compte, cfg.comptes_terrain), plan: planDe(l, cfg), piece: null, paiement: null, statut: 'a-prouver', raisons });
  }
  const comptes = comparerComptes(acquisitions, raisonsGlobales);
  const n = (/** @type {string} */ s) => acquisitions.filter((x) => x.statut === s).length;
  return { ...base, raisons: raisonsGlobales, acquisitions, comptes,
    compte: { total: acquisitions.length, prouvees: n('prouvee'), a_prouver: n('a-prouver'), plans_a_prouver: acquisitions.filter((x) => x.plan.statut !== 'sourcee').length } };
}

/** comparaison au FEC compte par compte : fec = débits, credits = crédits, appli = prouvées ; égal seulement au centime et sans cause ;
 * somme hors des entiers sûrs = null et montant-hors-bornes @param {any[]} acquisitions @param {string[]} raisonsGlobales */
function comparerComptes(acquisitions, raisonsGlobales) {
  return [...new Set(acquisitions.map((x) => x.compte))].sort().map((c) => {
    const xs = acquisitions.filter((x) => x.compte === c);
    const somme = (/** @type {any[]} */ ys) => sommeSure(ys.map((x) => x.montant));
    const f = somme(xs.filter((x) => x.source === 'fec' && x.montant > 0)), credits = somme(xs.filter((x) => x.source === 'fec' && x.montant < 0));
    const appli = somme(xs.filter((x) => x.statut === 'prouvee'));
    const causes = [...new Set([...raisonsGlobales, ...xs.flatMap((x) => x.raisons), ...(f == null || credits == null || appli == null ? [R('montant-hors-bornes')] : [])])];
    return { compte: c, fec: f, credits, appli, egal: f != null && f === appli && !causes.length, causes };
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

/** écarts entre le résultat fourni et le recalcul, par clé (acquisitions par cle, comptes par compte) @param {any} x @param {any} att */
function ecartsAuRecalcul(x, att) {
  /** @type {string[]} */ const err = [];
  for (const k of new Set([...Object.keys(x), ...Object.keys(att)])) {
    if (k !== 'acquisitions' && k !== 'comptes' && !isDeepStrictEqual(x[k], att[k])) err.push(`${k} : différent du recalcul`);
  }
  const parCle = (/** @type {any} */ xs, /** @type {any[]} */ as, /** @type {string} */ champ, /** @type {(k: any) => string} */ nom) => {
    if (!Array.isArray(xs)) { err.push(`${champ} : illisible`); return; }
    /** @type {Map<any, any>} */ const m = new Map();
    for (const y of xs) { const k = y && typeof y === 'object' ? y[champ === 'comptes' ? 'compte' : 'cle'] : y; if (m.has(k)) err.push(`${nom(k)} : en double dans le résultat`); else m.set(k, y); }
    const ma = new Map(as.map((y) => [y[champ === 'comptes' ? 'compte' : 'cle'], y]));
    for (const [k, y] of ma) {
      if (!m.has(k)) { err.push(`${nom(k)} : absente du résultat`); continue; }
      const z = m.get(k);
      if (!z || typeof z !== 'object') { err.push(`${nom(k)} : illisible`); continue; }
      const champs = [...new Set([...Object.keys(y), ...Object.keys(z)])].filter((c) => !isDeepStrictEqual(y[c], z[c]));
      if (champs.length) err.push(`${nom(k)} : ${champs.join(', ')} différent(s) du recalcul`);
    }
    for (const k of m.keys()) if (!ma.has(k)) err.push(`${nom(k)} : en trop dans le résultat (absente du recalcul)`);
  };
  parCle(x.acquisitions, att.acquisitions, 'acquisitions', (k) => String(k));
  parCle(x.comptes, att.comptes, 'comptes', (k) => `compte ${k}`);
  if (!err.length && !isDeepStrictEqual(x, att)) err.push('résultat différent du recalcul (ordre)');
  return err;
}

/**
 * Test bloquant (action 23, lot A-5a-2a1) : RECALCULE le résultat complet depuis les entrées (an, fec, journaux d'ouverture, biens,
 * quote-part, actes) et exige l'égalité stricte avec le résultat fourni (statuts, raisons, comptes, totaux, terrain, plans, crédits,
 * doublons), puis vérifie les invariants : aucun achat « prouvee » (preuve non branchée) ; chaque « à prouver » a une raison de la
 * liste fermée ; terrain jamais amorti ; durée seulement avec sa source lue ; clé unique des lignes 20/21. Le résultat est lu une
 * seule fois (copie figée : accesseur ou Proxy = manquement). Rend la liste des manquements (vide = conforme).
 * @param {any} r résultat d'acquisitionsLmnp
 * @param {{ an?: number, fec?: any[] | null, journauxOuverture?: string[], biens?: any[], quotePart?: string[], actes?: any[], fecComplet?: boolean, cfg?: any }} [o]
 */
export function controlerAcquisitions(r, o) {
  /** @type {any} */ let x;
  try { x = figer(r); } catch { return ['résultat illisible (accesseur, Proxy ou objet non simple)']; }
  if (!x || typeof x !== 'object' || Array.isArray(x)) return ['résultat absent ou illisible'];
  if (types.isProxy(o)) return ['entrées du contrôle illisibles (Proxy)'];
  const { an, fec = null, journauxOuverture, biens, quotePart, actes, fecComplet = false, cfg = CFG } = o || /** @type {any} */ ({});
  /** @type {string[]} */ const err = [];
  if (!Number.isSafeInteger(an)) return ['exercice non fourni au contrôle'];
  if (x.an !== an) err.push('exercice du résultat différent de celui du contrôle');
  const att = acquisitionsLmnp({ an, fec, journauxOuverture, biens, quotePart, actes, fecComplet, cfg });
  err.push(...ecartsAuRecalcul(x, att));
  const cles = att.acquisitions.filter((a) => a.source === 'fec').map((a) => a.cle);
  if (cles.some((c) => typeof c !== 'string' || !c) || new Set(cles).size !== cles.length) err.push('ligne 20/21 du FEC sans clé unique');
  // invariants (sur le résultat fourni, identique au recalcul s'il est conforme)
  for (const a of Array.isArray(x.acquisitions) ? x.acquisitions : []) {
    if (!a || typeof a !== 'object') continue;
    const plan = a.plan || {}, rs = Array.isArray(a.raisons) ? a.raisons : [], prs = Array.isArray(plan.raisons) ? plan.raisons : [];
    for (const y of [...rs, ...prs]) if (!(y in cfg.raisons)) err.push(`${a.cle} : raison hors liste fermée (${y})`);
    if (a.terrain && (plan.amortissable !== false || plan.duree_ans != null)) err.push(`${a.cle} : terrain amorti`);
    if (plan.duree_ans != null && (cfg.composants_source || {}).lue !== true) err.push(`${a.cle} : durée sans source lue`);
    if (plan.statut !== 'sourcee' && !prs.length) err.push(`${a.cle} : plan à prouver sans raison`);
    if (a.statut === 'prouvee') { err.push(`${a.cle} : prouvée alors que la preuve n'est pas branchée`); continue; }
    if (a.statut !== 'a-prouver') { err.push(`${a.cle} : statut inconnu ${a.statut}`); continue; }
    if (!rs.length) err.push(`${a.cle} : à prouver sans raison`);
  }
  return err;
}
