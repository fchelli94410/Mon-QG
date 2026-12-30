// Lot A63d (action 63, 23/12/2026) : causes des écarts avec le FEC du cabinet que des règles suffisent à calculer, pour comparerFec()
// (compta/preuves/fec-comptes.js), qui les contrôle ensuite comme toute autre cause. Quatre familles : dotations aux amortissements, prêts
// entièrement partagés, intérêts courus, ventes (lot A63f, causesVentes). Une cause cite des lignes, jamais un montant ; elle dit d'où
// vient l'écart, elle ne le prouve pas.
//  - un défaut possible de l'appli (dotation manquante, prêt incomplet, restant dû différent) n'est jamais expliqué : raison rendue ;
//  - jamais une cause partielle ni une contrepartie « au plus proche » : montant exact ou rien ;
//  - à-nouveaux et écritures d'une autre famille : jamais cités.
// Contrôle interne, aucune règle comptable. Cas : docs/lancements/LOT-A63d.json. Fonctions pures, montants en centimes.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
/** @type {any} */ const PLAN = req('../../config/plan-comptable-lmnp.json');
/** journaux d'ouverture du FEC du cabinet, lus dans la configuration (jamais devinés) ; liste vide = aucune cause « passage » côté cabinet */
const JOURNAUX_AN = new Set((req('../../config/liasse_is.json').journauxOuverture || []).map((/** @type {any} */ j) => String(j).trim().toUpperCase()));
/** compte d'immobilisation → compte de ses amortissements */
const PLAN_28 = new Map(Object.values(PLAN.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.values(c)).filter((/** @type {any} */ x) => x && x.compte && x.amort).map((/** @type {any} */ x) => [String(x.compte), String(x.amort)]));

/** comptes de tiers et de passage permis pour la cause « passage » (liste fermée, avis d'expert du lot ecarts-passage-1) */
export const PASSAGE = /^(401|411|467|47[1-3]|1648|1688)/;
const COURUS = /^(1648|1688)/, FAMILLE_PRET = /^(661|616|658|758|108)/, UN_COTE = 'd\'un seul côté : à lire', SANS_CONTRE = 'contrepartie exacte absente ou ambiguë dans une écriture';
const parTexte = (/** @type {any} */ a, /** @type {any} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const net = (/** @type {any} */ l) => l.debit - l.credit;
const signe = (/** @type {any} */ l) => (l.cote === 'appli' ? net(l) : -net(l));
const total = (/** @type {any[]} */ ls, /** @type {(l: any) => number} */ f) => ls.reduce((s, l) => s + f(l), 0);

/**
 * Une ligne de contrepartie, de montant exact et de sens opposé, jamais déjà prise ; null si aucune, ou si deux comptes différents conviennent.
 * @param {any[]} lignes @param {number} montant net à compenser @param {RegExp} re comptes permis @param {Set<string>} prises
 */
function contrepartie(lignes, montant, re, prises) {
  const c = lignes.filter((l) => re.test(l.compte) && net(l) === -montant && net(l) !== 0 && !prises.has(l.cle)).sort((a, b) => parTexte(a.cle, b.cle));
  return c.length && new Set(c.map((l) => l.compte)).size === 1 ? c[0] : null;
}

/** lignes sans celles qui se rapprochent entre elles (même compte, sens et montant, une de chaque côté) : elles n'ont rien à expliquer, et la
 * somme ne change pas ; les lignes déjà restées seules sont gardées d'abord @param {any[]} ls @param {Set<string>} seules */
function sansPaires(ls, seules) {
  const m = new Map(), otees = new Set(), ordre = (/** @type {any} */ a, /** @type {any} */ b) => Number(seules.has(a.cle)) - Number(seules.has(b.cle)) || parTexte(a.cle, b.cle);
  for (const l of ls) { const k = `${l.compte}|${l.debit}|${l.credit}`, g = m.get(k); if (g) g.push(l); else m.set(k, [l]); }
  for (const g of m.values()) {
    const A = g.filter((/** @type {any} */ l) => l.cote === 'appli').sort(ordre), K = g.filter((/** @type {any} */ l) => l.cote === 'cabinet').sort(ordre), n = Math.min(A.length, K.length);
    for (const l of [...A.slice(0, n), ...K.slice(0, n)]) otees.add(l.cle);
  }
  return ls.filter((l) => !otees.has(l.cle));
}

/** lignes au compte 28 d'une écriture, chacune avec sa ligne 681 ; null si une seule n'en a pas @param {any[]} g @param {string} compte @param {Set<string>} prises */
function morceauDotation(g, compte, prises) {
  const out = [], ici = new Set(prises);
  for (const l of g.filter((y) => y.compte === compte).sort((a, b) => parTexte(a.cle, b.cle))) {
    const c = g.filter((y) => /^681/.test(y.compte) && net(y) === -net(l) && !ici.has(y.cle)).sort((a, b) => parTexte(a.cle, b.cle))[0];
    if (!c) return null;
    ici.add(c.cle); out.push(l, c);
  }
  return out;
}

/** lignes d'un prêt dans une écriture : l'écriture entière si elle ne porte que lui, sinon ses lignes et une seule contrepartie exacte ; null sinon
 * @param {any[]} g @param {string} compte @param {Set<string>} prises */
function morceauPret(g, compte, prises) {
  const siennes = g.filter((l) => l.compte === compte), autres = g.filter((l) => l.compte !== compte);
  if (autres.every((l) => FAMILLE_PRET.test(l.compte))) return g;
  const m = total(siennes, net), c = m ? contrepartie(autres, m, FAMILLE_PRET, prises) : null;
  return c ? [...siennes, c] : null;
}

/** raison qui empêche d'expliquer un prêt, ou null @param {any[]} ps prêts de ce compte */
function pretNonCitable(ps) {
  return ps.some((p) => p.complet !== true) ? 'prêt pas entièrement partagé par l\'appli : l\'écart peut venir d\'elle'
    : ps.some((p) => p.attestation !== null) ? 'attestation de la banque contraire ou non lue'
      : ps.some((p) => p.ecart_restant_du !== 0) ? 'restant dû différent du tableau, ou non comparé' : null;
}

const SHA = /^[0-9a-f]{64}$/;
/** lot causes-pret-expliquees-1 : empreintes des tableaux de tous les prêts du compte (« mêmes montants » seulement), null si un prêt
 * n'a aucun tableau lu : la cause reste alors à prouver @param {any[]} ps prêts du compte @param {any} t prêt → empreintes */
function tableauxDuCompte(ps, t) {
  if (!t || typeof t !== 'object' || !ps.length) return null;
  const ls = ps.map((p) => (Object.hasOwn(t, String(p.pret)) && Array.isArray(t[p.pret]) ? t[p.pret] : []));
  return ls.every((l) => l.length && l.every((x) => typeof x === 'string' && SHA.test(x))) ? [...new Set(ls.flat())].sort(parTexte) : null;
}

/**
 * lot causes-pret-expliquees-1 : par prêt, empreintes de ses tableaux d'échéances lus (hors attestations) ; un tableau non lu (texte
 * vide, empreinte absente ou illisible) vide la liste du prêt. pieces : une par empreinte, avec la date de lecture.
 * @param {{ tableaux: any[] | null, lus: Record<string, any> | null, ids: string[] | null, attestations?: string[] } | null | undefined} e
 * @returns {{ tableauxPrets: Record<string, string[]>, pieces: { id: string, date: string | null }[] }}
 */
export function tableauxDesPrets(e) {
  /** @type {Record<string, string[]>} */ const tableauxPrets = {}; /** @type {Map<string, string | null>} */ const pieces = new Map();
  if (!e || !Array.isArray(e.ids) || !Array.isArray(e.tableaux) || !e.lus || typeof e.lus !== 'object') return { tableauxPrets, pieces: [] };
  const att = Array.isArray(e.attestations) ? e.attestations : [], lus = /** @type {Record<string, any>} */ (e.lus);
  for (const id of e.ids) {
    if (typeof id !== 'string' || Object.hasOwn(tableauxPrets, id)) continue;
    const ts = e.tableaux.filter((x) => x && (x.pret === id || x.pretDe === id) && !att.includes(x.lecteur));
    const docs = ts.map((x) => (Object.hasOwn(lus, String(x.pret)) ? lus[x.pret] : null));
    const ok = docs.length > 0 && docs.every((d) => d && typeof d === 'object' && typeof d.texte === 'string' && d.texte.trim() !== '' && typeof d.sha256 === 'string' && SHA.test(d.sha256));
    tableauxPrets[id] = ok ? [...new Set(docs.map((d) => String(d.sha256)))].sort(parTexte) : [];
    if (ok) for (const d of docs) pieces.set(d.sha256, typeof d.le === 'string' ? d.le : null);
  }
  return { tableauxPrets, pieces: [...pieces].map(([id, date]) => ({ id, date })).sort((a, b) => parTexte(a.id, b.id)) };
}

/**
 * Causes calculables par règle. lignes : lignes normalisées de comparerFec (cote, cle, ecriture, date, origine, compte, debit, credit) ;
 * seules : identifiants des lignes que rien ne rapproche ; prets : journalLmnp().prets, au compte comparé ; dotationsEcartees :
 * dotationsManquantes(), null = non fournie.
 * @param {{ an: number, exploitant: string, lignes: any[], seules: Set<string>, prets: any, dotationsEcartees: { compte28: string | null, raison: string }[] | null, delai: number, tableauxPrets?: any }} e
 * @returns {{ causes: { id: string, type: string, motif: string, compte: string, lignes: string[] }[], non_calculees: { famille: string, compte: string, raison: string }[] }}
 */
export function causesCalculees({ an, exploitant, lignes, seules, prets, dotationsEcartees, delai, tableauxPrets = null }) {
  /** @type {any[]} */ const causes = [], non_calculees = [];
  /** @type {Map<string, any[]>} */ const ecritures = new Map();
  for (const l of [...lignes].sort((a, b) => parTexte(a.cle, b.cle))) { const k = `${l.cote}|${l.ecriture}`, g = ecritures.get(k); if (g) g.push(l); else ecritures.set(k, [l]); }
  const ouverture = (/** @type {any[]} */ g) => (g[0].cote === 'appli' ? g[0].ecriture.startsWith('ouverture-') : g.some((l) => /^1[012]/.test(l.origine) && !/^108/.test(l.origine)));
  const vives = [...ecritures.values()].filter((g) => !ouverture(g)), touche = (/** @type {string} */ c) => vives.filter((g) => g.some((l) => l.compte === c));
  const comptes = (/** @type {RegExp} */ re) => [...new Set(vives.flat().map((l) => l.compte))].filter((c) => re.test(c)).sort(parTexte), enEcart = (/** @type {string} */ c) => lignes.some((l) => l.compte === c && seules.has(l.cle));
  const non = (/** @type {string} */ famille, /** @type {string} */ compte, /** @type {string} */ raison) => { non_calculees.push({ famille, compte, raison }); };
  const deux = (/** @type {any[]} */ ls) => ls.some((l) => l.cote === 'appli') && ls.some((l) => l.cote === 'cabinet');
  const ajouter = (/** @type {string} */ id, /** @type {string} */ type, /** @type {string} */ compte, /** @type {string} */ motif, /** @type {any[]} */ ls, /** @type {string[] | null} */ pieces = null) => { if (ls.length) causes.push({ id: `calcul|${id}`, type, motif, compte, lignes: ls.map((l) => l.cle).sort(parTexte), ...(pieces ? { pieces } : {}) }); };

  /** @type {Set<string>} */ const prises = new Set();
  for (const c of comptes(/^28/)) {
    // seules les écritures de dotation (28 et 681) ; une sortie d'immobilisation n'est jamais citée ni bloquante
    const gs = touche(c).filter((g) => g.some((l) => /^681/.test(l.compte))), ms = gs.map((g) => morceauDotation(g, c, prises));
    if (!enEcart(c)) { if (ms.every(Boolean)) for (const l of ms.flat()) prises.add(/** @type {any} */ (l).cle); continue; } // sa ligne 681 est la sienne
    if (!ms.length || ms.some((m) => !m)) { non('dotations', c, ms.length ? SANS_CONTRE : 'aucune dotation à ce compte'); continue; }
    const ls = /** @type {any[]} */ (ms.flat()), effet = total(ls.filter((l) => l.compte === c), signe);
    if (!deux(ls)) { non('dotations', c, `dotation présente ${UN_COTE}`); continue; }
    const manque = effet !== 0 && (!Array.isArray(dotationsEcartees) || dotationsEcartees.some((x) => !x || !x.compte28 || x.compte28 === c));
    for (const l of ls) prises.add(l.cle);
    if (manque) { non('dotations', c, 'une dotation manque peut-être dans l\'appli (écartée, refusée, ou achats non comparés au tableau)'); continue; }
    // une fois les lignes pareilles ôtées, un seul côté reste : immobilisation absente de l'autre, à lire
    const restent = sansPaires(ls, seules);
    if (restent.length && !deux(restent)) { non('dotations', c, `dotation restante ${UN_COTE}`); continue; }
    ajouter(`amortissement|${c}`, 'amortissement', c, `dotations écrites par immobilisation dans l'appli, par compte chez le cabinet${effet ? ' ; montant de la dotation différent' : ''}`, restent);
  }

  const lus = (Array.isArray(prets) ? prets : []).filter((p) => p && typeof p === 'object' && /^\d{3,}$/.test(String(p.compte || ''))), comptesPrets = [...new Set(lus.map((p) => String(p.compte)))].sort(parTexte);
  for (const c of comptesPrets) {
    if (!enEcart(c)) continue;
    const refus = pretNonCitable(lus.filter((p) => String(p.compte) === c)), gs = touche(c);
    if (refus) { non('prets', c, refus); continue; }
    if (!deux(gs.flat())) { non('prets', c, `prêt présent ${UN_COTE}`); continue; }
    const ms = gs.map((g) => morceauPret(g, c, prises));
    if (ms.some((m) => !m)) { non('prets', c, SANS_CONTRE); continue; }
    const ls = /** @type {any[]} */ (ms.flat()), soldes = new Map();
    for (const l of ls) { prises.add(l.cle); if (l.compte !== exploitant) soldes.set(l.compte, (soldes.get(l.compte) || 0) + signe(l)); }
    const memes = ![...soldes.values()].some((s) => s !== 0);
    ajouter(`pret|${c}`, 'pret', c, `échéances du prêt : ${memes ? 'mêmes montants, écrits autrement' : 'montants différents'}, part privée comprise`, sansPaires(ls, seules), memes ? tableauxDuCompte(lus.filter((p) => String(p.compte) === c), tableauxPrets) : null);
  }

  const couru = (/** @type {string} */ c) => COURUS.test(c) && !comptesPrets.includes(c), chezLui = /* à-nouveau compris : « absents » serait faux */ lignes.some((l) => l.cote === 'cabinet' && COURUS.test(l.compte));
  for (const g of vives.filter((x) => x[0].cote === 'appli' && x.some((l) => couru(l.compte)))) {
    if (g[0].date !== `${an}-12-31` || !g.every((l) => (couru(l.compte) ? l.credit > 0 : /^661/.test(l.compte) && l.debit > 0))) continue;
    const c = g.find((l) => couru(l.compte)).compte;
    if (chezLui) { if (!non_calculees.some((x) => x.compte === c)) non('interets-courus', c, 'intérêts courus aussi chez le cabinet : à rapprocher'); continue; }
    ajouter(`interets-courus|${g[0].ecriture}`, 'pret', c, 'intérêts courus de fin d\'année, absents chez le cabinet aux comptes 1648 et 1688', g);
  }
  for (const c of comptes(/^16/)) if (!COURUS.test(c) && !comptesPrets.includes(c) && enEcart(c)) non('prets', c, 'aucun prêt calculé à ce compte');
  causes.push(...causesVentes({ lignes, seules, delai }));
  // lot ecarts-passage-1 : compte d'un seul côté, soldé dans l'exercice (ses lignes s'annulent), calculé en dernier : jamais une ligne déjà prise
  const citees = new Set([...prises, ...causes.flatMap((k) => k.lignes)]);
  for (const c of [...new Set(lignes.map((l) => l.compte))].filter((x) => PASSAGE.test(x)).sort(parTexte)) {
    const ls = lignes.filter((l) => l.compte === c), cote = ls[0].cote;
    const aNouveau = (/** @type {any} */ l) => (l.cote === 'cabinet' ? !JOURNAUX_AN.size || JOURNAUX_AN.has(String(l.ecriture).split('|')[0].trim().toUpperCase()) : false) || ouverture(/** @type {any[]} */ (ecritures.get(`${l.cote}|${l.ecriture}`)));
    if (ls.length < 2 || ls.some((l) => l.cote !== cote || !seules.has(l.cle) || citees.has(l.cle) || aNouveau(l)) || total(ls, net) !== 0) continue;
    ajouter(`passage|${c}`, 'passage', c, `compte présent ${cote === 'appli' ? 'dans l\'appli' : 'chez le cabinet'} seulement, soldé dans l'exercice : ses lignes s'annulent`, ls);
  }
  return { causes, non_calculees };
}

const VENTE = /^706/, PRODUIT = /^70/, COMMISSION = /^622/, jour = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`);
/** dernier jour du mois AAAA-MM */
const finDuMois = (/** @type {string} */ m) => Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0);
/**
 * Lot A63f : ventes que le cabinet inscrit en une seule ligne, l'appli séjour par séjour (ou loyer par loyer), commissions à part.
 * Un groupe est toujours entier : toutes les ventes du mois au compte, toutes les ventes seules de l'année, ou toutes celles d'un même
 * montant sans commission. Il est retenu si une seule ligne du cabinet, jamais antérieure à sa dernière vente, porte son net au centime.
 * Ligne annulée, avoir, groupes qui se partagent une ligne : aucune cause. Dans un seul mois, seul le mois entier, avec sa date limite,
 * explique ; une commission commune à deux produits (compte 70) n'explique rien (lot A63f2). Ces refus se font après la recherche des partages.
 * @param {{ lignes: any[], seules: Set<string>, delai: number }} e
 */
export function causesVentes({ lignes, seules, delai }) {
  /** @type {any[]} */ const trouves = [], parEcriture = new Map();
  for (const l of lignes) if (l.cote === 'appli') { const g = parEcriture.get(l.ecriture); if (g) g.push(l); else parEcriture.set(l.ecriture, [l]); }
  const uneVente = (/** @type {any} */ l) => l.credit > 0 && seules.has(l.cle) && !l.ecriture.startsWith('ouverture-') && parEcriture.get(l.ecriture).filter((/** @type {any} */ y) => VENTE.test(y.compte)).length === 1;
  const commissions = (/** @type {any} */ l) => parEcriture.get(l.ecriture).filter((/** @type {any} */ y) => COMMISSION.test(y.compte));
  for (const compte of [...new Set(lignes.filter((l) => VENTE.test(l.compte)).map((l) => l.compte))].sort(parTexte)) {
    const A = lignes.filter((l) => l.compte === compte && l.cote === 'appli'), K = lignes.filter((l) => l.compte === compte && l.cote === 'cabinet'), restent = A.filter((l) => seules.has(l.cle));
    const libres = K.filter((k) => k.credit > 0 && seules.has(k.cle) && !K.some((y) => y.debit === k.credit));
    /** ventes du groupe, et date limite de la ligne du cabinet (null : aucune) @type {{ ventes: any[], limite: number | null }[]} */
    const groupes = [
      ...[...new Set(A.map((l) => l.date.slice(0, 7)))].map((m) => ({ ventes: A.filter((l) => l.date.startsWith(m)), limite: finDuMois(m) + delai * 864e5 })),
      ...[...new Set(restent.map((l) => l.credit))].map((x) => restent.filter((l) => l.credit === x)).filter((ls) => !ls.some((l) => commissions(l).length)).map((ventes) => ({ ventes, limite: null })),
      { ventes: restent, limite: null }];
    for (const { ventes, limite } of groupes) {
      if (!ventes.length || !ventes.every(uneVente)) continue;
      const coms = ventes.flatMap(commissions), m = -total([...ventes, ...coms], net), derniere = Math.max(...ventes.map((l) => jour(l.date)));
      const en = libres.filter((k) => k.credit === m && jour(k.date) >= derniere && (limite === null || jour(k.date) <= limite));
      if (en.length !== 1 || coms.some((l) => !l.debit) || (!coms.length && ventes.length < 2)) continue;
      const permis = (limite !== null || new Set(ventes.map((l) => l.date.slice(0, 7))).size > 1) && !ventes.some((l) => commissions(l).length && parEcriture.get(l.ecriture).filter((/** @type {any} */ y) => PRODUIT.test(y.compte)).length > 1);
      trouves.push({ permis, compte, brut: coms.length > 0, cabinet: en[0].cle, cles: [...ventes, ...coms, en[0]].map((l) => l.cle).sort(parTexte) });
    }
  }
  // groupes identiques : un seul, permis si l'un d'eux l'est
  const memes = (/** @type {any} */ g) => trouves.filter((h) => h.cles.join() === g.cles.join()), uniques = trouves.filter((g) => memes(g)[0] === g).map((g) => ({ ...g, permis: memes(g).some((h) => h.permis) }));
  return uniques.filter((g) => g.permis && !uniques.some((h) => h !== g && h.cles.some((/** @type {string} */ c) => g.cles.includes(c)))).map((g) => ({ id: `calcul|ventes|${g.compte}|${g.cabinet}`, type: g.brut ? 'brut-ou-net' : 'regroupement', compte: g.compte, lignes: g.cles,
    motif: g.brut ? 'ventes nettes de commission en une ligne chez le cabinet ; vente brute et commission séparées dans l\'appli' : 'plusieurs encaissements dans l\'appli, une seule ligne du même total chez le cabinet' }));
}

/**
 * Dotations que l'appli n'a pas écrites, avec leur compte 28 (null = compte introuvable) ; null si on ne peut pas le savoir.
 * @param {{ an: number, tableau: any, achatsLus: boolean, ecartees: any, refusees: any, plan?: Map<string, string> }} e
 *   tableau : dotations-jours.js (lignes, anomalies) ; ecartees : ecrituresFinAnnee().ecartees ; refusees : journalLmnp().listes.refusees
 * @returns {{ compte28: string | null, raison: string }[] | null}
 */
export function dotationsManquantes({ an, tableau: t, achatsLus, ecartees, refusees, plan = PLAN_28 }) {
  if (achatsLus !== true || !t || t.an !== an || !Array.isArray(t.lignes) || !Array.isArray(t.anomalies) || !Array.isArray(ecartees) || !Array.isArray(refusees)) return null;
  const debut = `dotation-${an}-`, de = (/** @type {any} */ compte) => plan.get(String(compte)) || null;
  // numéro porté par plusieurs lignes du tableau : tous leurs comptes ; numéro inconnu : compte introuvable
  const comptes28 = (/** @type {any} */ source) => { const c = [...new Set(t.lignes.filter((/** @type {any} */ l) => l && `${debut}${l.numero}` === source).map((/** @type {any} */ l) => de(l.compte)))]; return c.length ? c : [null]; };
  return [
    ...ecartees.filter((x) => x && x.famille === 'dotations' && x.montant !== 0).flatMap((x) => comptes28(x.source).map((compte28) => ({ compte28, raison: String(x.raison) }))),
    ...refusees.filter((x) => x && String(x.source).startsWith(debut)).flatMap((x) => comptes28(x.source).map((compte28) => ({ compte28, raison: String(x.raison) }))),
    ...t.anomalies.filter((/** @type {any} */ a) => !a || a.raison === 'achat-sans-ligne').map((/** @type {any} */ a) => ({ compte28: a ? de(a.compte) : null, raison: 'achat sans ligne au tableau' })),
  ];
}
