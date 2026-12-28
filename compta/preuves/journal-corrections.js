// Lot journal-corrections-2 (étape 77, e3 ; fiche docs/lancements/LOT-journal-corrections-2.json, avis avant code « pro ») : quand un journal
// validé est recalculé avec un fait nouveau, propose des écritures de correction, jamais une réécriture (docs/REFERENCE.md règle 15).
// e2 (journal-fige.js) refuse de ranger un autre journal ; e3 propose, sans rien ranger, valider ni remettre en place. Module pur, pas branché.
// Principe : état net = journal validé + corrections déjà validées, chaque écriture reprise sous sa vraie date (gardée dans le lien) ; il est
// comparé au recalcul par la source. Changée : inverse entière + juste ; nouvelle : juste ; disparue : inverse, seulement avec une raison écrite.
// Tout est daté du dernier jour de l'exercice (validé, fini, pas clos). Tout ou rien : un seul blocage = aucune écriture. Contrôle final : par
// compte et par tiers, validé + corrections + propositions = recalcul, au centime. Le compte rendu ne porte aucun montant.
import { canon, classerEcriture, comparerJournaux } from '../faits/validation.js';
import { jugerJournal } from './journal-validable.js';

export const VERSION_CORRECTIONS = 'journal-corrections-1';
/** raisons permises d'une écriture disparue ; « remplacee » vient seulement de la liste des remplacements */
export const RAISONS = ['double', 'piece-annulee', 'autre-exercice', 'calcul-sans-objet', 'saisie-a-tort'];
/** seules écritures calculées qui peuvent disparaître sans saisie : soldes de passage de la location meublée (liste exacte) */
const CALCULS = ['passage-ouverture|', 'passage-cloture|'];
const PROUVES = new Set(['prouve', 'reliee']);
const PIECE = ['piece', 'pieceDate'];

/** @typedef {any} Ecriture */
/** @typedef {{ code: string, sources?: string[], raisons?: any[] }} Blocage */

const objet = (/** @type {any} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);
const texte = (/** @type {any} */ v) => typeof v === 'string' && v.trim() !== '';
class Illisible extends Error {}
const exiger = (/** @type {any} */ ok, /** @type {string} */ code) => { if (!ok) throw new Illisible(code); };

const montants = (/** @type {any[]} */ ls) => ls.map((y) => ({ compte: String(y.compte), aux: y.aux ?? null, debit: y.debit, credit: y.credit }));
const inverses = (/** @type {any[]} */ ls) => ls.map((y) => ({ ...y, debit: y.credit, credit: y.debit }));
/** comptes, tiers et montants d'une écriture, sans l'ordre des lignes */
const cleLignes = (/** @type {any[]} */ ls) => canon(montants(ls).map(canon).sort());
const jourVrai = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const numero = (/** @type {any} */ num, /** @type {any} */ journal) => { const m = typeof num === 'string' ? /^(.+)-(\d{6,})$/.exec(num) : null; return m && m[1] === journal ? Number(m[2]) : null; };
/** document lu qui porte l'écriture ; absent = null */
const docDe = (/** @type {Ecriture} */ e) => (objet(e.piece_ref) && texte(e.piece_ref.doc) ? e.piece_ref.doc : null);
/** pièce vraiment lue : ni vide, ni la source recopiée, ni « sans pièce » */
const pieceVraie = (/** @type {Ecriture} */ e) => (texte(e.piece) && e.piece !== e.source && !/^sans pi[eè]ce/i.test(e.piece) ? e.piece : null);

/** écriture juste en elle-même : lignes équilibrées, centimes entiers, dans l'exercice */
const juste = (/** @type {Ecriture} */ e, /** @type {number} */ an) => jourVrai(e.date) && e.date.startsWith(`${an}-`) && e.lignes.length >= 2
  && e.lignes.every((/** @type {any} */ y) => Number.isSafeInteger(y.debit) && Number.isSafeInteger(y.credit)) && e.lignes.reduce((/** @type {number} */ s, /** @type {any} */ y) => s + y.debit - y.credit, 0) === 0;

/** écritures lisibles (champs, comptes, tiers) et justes : une seule règle pour le validé, le recalcul et les corrections */
const saines = (/** @type {any[]} */ es, /** @type {number} */ an) => !comparerJournaux({ ecritures: es }, { ecritures: es }).erreur && es.every((e) => juste(e, an) && e.lignes.every((/** @type {any} */ y) => y.aux == null || texte(y.aux)));

/** Écritures d'un journal reçu { entite, an, valeur rangée }. @param {any} j @param {string} E @param {number} an @param {string} code */
function lire(j, E, an, code) {
  exiger(objet(j) && objet(j.valeur), code);
  exiger(String(j.entite || '').toUpperCase() === E && j.an === an && (j.valeur.an === undefined || j.valeur.an === an), 'autre-journal');
  const v = E === 'LMNP' ? j.valeur.journal : j.valeur, es = objet(v) ? v.ecritures : null;
  exiger(Array.isArray(es) && saines(es, an), code);
  return { es, v };
}

/**
 * État net de la chaîne : journal validé puis corrections, dans l'ordre. Un lien faux, un numéro repris ou une inverse inexacte = illisible.
 * @param {Ecriture[]} valide @param {any} corrections @param {string} fin
 */
function chaine(valide, corrections, fin) {
  /** @type {Map<string, Ecriture>} */ const net = new Map(valide.map((e) => [e.source, e]));
  /** @type {Map<string, any>} */ const retraits = new Map(); // dernière raison appliquée à une source
  /** @type {Set<string>} */ const nums = new Set();
  /** @type {Map<string, number>} */ const derniers = new Map();
  const numeroter = (/** @type {Ecriture} */ e, /** @type {string} */ code) => { const n = numero(e.num, e.journal); exiger(n !== null && !nums.has(e.num), code); nums.add(e.num); derniers.set(e.journal, Math.max(derniers.get(e.journal) || 0, /** @type {number} */ (n))); };
  for (const e of valide) numeroter(e, 'valide-illisible');
  const code = 'corrections-illisibles';
  exiger(Array.isArray(corrections), code);
  /** @type {Set<string>} */ const attendues = new Set(); // sources dont la juste doit suivre une inverse
  const an = Number(fin.slice(0, 4));
  for (const c of corrections) {
    exiger(objet(c) && objet(c.correction) && objet(c.correction.cible) && Array.isArray(c.lignes) && c.lignes.every(objet) && c.origine === 'correction' && c.date === fin, code);
    const { type, source, num, raison, cible } = c.correction;
    exiger(texte(source) && cible.source === source && cible.journal === c.journal && Array.isArray(cible.lignes) && cible.lignes.every(objet), code);
    exiger((num === null || nums.has(num)) && jourVrai(cible.date) && cible.date.startsWith(fin.slice(0, 5)), code); // vraie date dans l'exercice, numéro corrigé connu
    const { correction: _c, ...seule } = c; // le lien est jugé ici, le reste comme une écriture du journal validé
    exiger(saines([seule], an), code);
    numeroter(c, code);
    if (type === 'inverse') {
      const e = net.get(source);
      exiger(e && e.num === num && e.journal === c.journal && cleLignes(c.lignes) === cleLignes(inverses(e.lignes)) && cleLignes(cible.lignes) === cleLignes(e.lignes), code);
      net.delete(source);
      if (raison === null) attendues.add(source);
      else {
        exiger(objet(raison) && (RAISONS.includes(raison.code) || (raison.code === 'remplacee' && texte(raison.par))), code);
        if (raison.code === 'remplacee') attendues.add(raison.par);
        if (raison.code === 'autre-exercice') exiger(objet(raison.voisin), code);
        retraits.set(source, raison);
      }
    } else {
      exiger(type === 'juste' && !net.has(source) && cleLignes(c.lignes) === cleLignes(cible.lignes), code);
      const { lignes: _l, ...tete } = cible;
      const reprise = { ...tete, num: c.num, lignes: c.lignes };
      exiger(saines([reprise], an), code);
      net.set(source, reprise);
      attendues.delete(source);
    }
  }
  exiger(!attendues.size, code);
  // écritures d'un autre exercice déjà prises : seulement pour une source toujours absente (revenue = l'écriture du voisin est libre de nouveau)
  const voisins = [...retraits].filter(([s, r]) => !net.has(s) && r.code === 'autre-exercice').map(([, r]) => r.voisin);
  return { net, retraits, derniers, voisins };
}

/** Raisons et remplacements écrits par l'appelant. @param {any} raisons @param {any} remplacements @param {any} voisins */
function lireDecisions(raisons = [], remplacements = [], voisins = []) {
  const code = 'raisons-illisibles';
  exiger(Array.isArray(raisons) && Array.isArray(remplacements) && Array.isArray(voisins), code);
  /** @type {Map<string, any>} */ const parSource = new Map();
  for (const r of raisons) {
    exiger(objet(r) && texte(r.source) && RAISONS.includes(r.raison) && !parSource.has(r.source), code);
    if (r.raison === 'saisie-a-tort') exiger(texte(r.motif), code);
    if (r.raison === 'autre-exercice') exiger(objet(r.voisin) && Number.isInteger(r.voisin.an) && texte(r.voisin.source), code);
    parSource.set(r.source, { code: r.raison, ...(texte(r.motif) ? { motif: r.motif.trim() } : {}), ...(r.raison === 'autre-exercice' ? { voisin: { an: r.voisin.an, source: r.voisin.source } } : {}) });
  }
  /** @type {Set<string>} */ const cibles = new Set();
  for (const r of remplacements) {
    exiger(objet(r) && texte(r.ancienne) && texte(r.nouvelle) && r.ancienne !== r.nouvelle && !parSource.has(r.ancienne) && !cibles.has(r.nouvelle), code);
    parSource.set(r.ancienne, { code: 'remplacee', par: r.nouvelle }); cibles.add(r.nouvelle);
  }
  exiger(voisins.every((/** @type {any} */ v) => objet(v) && Number.isInteger(v.an) && Array.isArray(v.ecritures) && v.ecritures.every((/** @type {any} */ e) => objet(e) && Array.isArray(e.lignes) && e.lignes.every(objet))), code);
  return parSource;
}

/**
 * Même écriture sous un autre identifiant : disparues et nouvelles de même journal, date, comptes, tiers et montants (pièce et document
 * comparés seulement s'ils sont lus des deux côtés), en nombre égal ; sinon ambigu.
 * @param {Ecriture[]} disparues @param {Ecriture[]} nouvelles
 */
function memesEcritures(disparues, nouvelles) {
  /** @type {{ ancienne: string, nouvelle: string }[]} */ const paires = [];
  /** @type {string[]} */ const ambigues = [];
  const cle = (/** @type {Ecriture} */ e) => canon([e.journal, e.date, cleLignes(e.lignes)]);
  const pareil = (/** @type {any} */ a, /** @type {any} */ b) => a === null || b === null || a === b;
  const va = (/** @type {Ecriture} */ a, /** @type {Ecriture} */ b) => pareil(pieceVraie(a), pieceVraie(b)) && pareil(docDe(a), docDe(b));
  const exact = (/** @type {Ecriture} */ a, /** @type {Ecriture} */ b) => pieceVraie(a) === pieceVraie(b) && docDe(a) === docDe(b);
  // chaque clé est calculée une seule fois : le nom interne de toutes les écritures peut changer d'un coup
  const grouper = (/** @type {Ecriture[]} */ es) => { /** @type {Map<string, Ecriture[]>} */ const m = new Map(); for (const e of es) { const k = cle(e), g = m.get(k); if (g) g.push(e); else m.set(k, [e]); } return m; };
  const parCle = grouper(nouvelles);
  for (const [k, D0] of grouper(disparues)) {
    const N0 = parCle.get(k) || [], D = D0.filter((e) => N0.some((n) => va(e, n))), N = N0.filter((n) => D.some((e) => va(e, n)));
    if (!D.length) continue;
    const reste = [...N], trouvees = [];
    for (const test of [exact, va]) for (const d of D) {
      if (trouvees.some((p) => p.ancienne === d.source)) continue;
      const i = reste.findIndex((n) => test(d, n));
      if (i >= 0) trouvees.push({ ancienne: d.source, nouvelle: reste.splice(i, 1)[0].source });
    }
    if (D.length === N.length && trouvees.length === D.length) paires.push(...trouvees); else ambigues.push(...D.map((e) => e.source), ...N.map((e) => e.source));
  }
  return { paires, ambigues };
}

/** soldes par compte, et par compte et tiers @param {Ecriture[]} es */
function soldes(es) {
  /** @type {Map<string, number>} */ const m = new Map();
  for (const e of es) for (const y of e.lignes) for (const k of [String(y.compte), ...(y.aux ? [canon([String(y.compte), y.aux])] : [])]) m.set(k, (m.get(k) || 0) + y.debit - y.credit);
  return canon([...m].filter(([, n]) => n !== 0).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

const ECARTS = () => ({ comptables: /** @type {string[]} */ ([]), nouvelles: /** @type {string[]} */ ([]), disparues: /** @type {string[]} */ ([]), dates: /** @type {string[]} */ ([]), libelles: /** @type {string[]} */ ([]),
  pieces: /** @type {string[]} */ ([]), preuves: /** @type {string[]} */ ([]), preuves_perdues: 0, identifiants: /** @type {{ ancienne: string, nouvelle: string }[]} */ ([]) });

/** réponse unique : état, écritures proposées, écarts, blocages, signaux, compte rendu en nombres */
function rendre(/** @type {string} */ etat, /** @type {any} */ x = {}) {
  const corrections = x.corrections || [], ecarts = x.ecarts || ECARTS(), blocages = x.blocages || [], signaux = x.signaux || [], decision_regle = x.decision_regle === true;
  const de = (/** @type {string} */ t) => corrections.filter((/** @type {any} */ c) => c.correction.type === t).length;
  const nombres = Object.fromEntries(Object.entries(ecarts).map(([k, v]) => [k, Array.isArray(v) ? v.length : v]));
  return { version: VERSION_CORRECTIONS, etat, ...(x.erreur ? { erreur: x.erreur } : {}), constate_le: x.jour ?? null, corrections, ecarts, blocages, signaux, decision_regle,
    compte_rendu: { etat, ecritures: corrections.length, inverses: de('inverse'), justes: de('juste'), ...nombres, blocages: blocages.map((/** @type {Blocage} */ b) => b.code), signaux, decision_regle } };
}

/** Range chaque différence d'une écriture présente des deux côtés ; vrai si elle demande une correction. */
function classer(/** @type {Ecriture} */ a, /** @type {Ecriture} */ b, /** @type {ReturnType<typeof ECARTS>} */ ecarts) {
  const { champs } = classerEcriture(a, b), s = a.source, da = docDe(a), db = docDe(b);
  const compta = champs.includes('lignes') || champs.includes('journal') || (da !== null && db !== null && da !== db);
  if (compta) { ecarts.comptables.push(s); return true; }
  if (champs.includes('date')) ecarts.dates.push(s);
  if (champs.some((c) => PIECE.includes(c))) ecarts.pieces.push(s);
  if (champs.some((c) => ['lib', 'journalLib', 'origine', 'auxLib'].includes(c))) ecarts.libelles.push(s);
  const perdues = a.lignes.filter((/** @type {any} */ y) => PROUVES.has(y.statut)).length - b.lignes.filter((/** @type {any} */ y) => PROUVES.has(y.statut)).length;
  // la preuve n'est classée par validation.js que si rien d'autre ne change : jugée ici à part, sur la même écriture au reste égal
  const { lignes: la, ...ta } = a, { lignes: lb } = b, memes = classerEcriture({ ...ta, piece_ref: a.piece_ref, pieceManque: a.pieceManque, lignes: la.map(sansNom) }, { ...ta, piece_ref: b.piece_ref, pieceManque: b.pieceManque, lignes: lb.map(sansNom) });
  if (memes.classe === 'preuve') { ecarts.preuves.push(s); if (perdues > 0) ecarts.preuves_perdues += perdues; }
  return false;
}
const sansNom = (/** @type {any} */ y) => ({ ...y, auxLib: null });

/**
 * Écritures de correction d'un journal validé. Entrée jamais modifiée ; jamais une exception.
 * @param {{ entite: string, an: number, valide: { entite: string, an: number, valeur: any }, corrections: any[], recalcul: { entite: string, an: number, valeur: any },
 *   comparaison?: any, jour: string, a_jour: boolean, cloture: 'ouvert' | 'clos' | 'a-prouver', suivantOuvert?: boolean, versions?: { valide?: string | null, recalcul?: string | null },
 *   raisons?: { source: string, raison: string, motif?: string, voisin?: { an: number, source: string } }[], remplacements?: { ancienne: string, nouvelle: string }[],
 *   voisins?: { an: number, etat: string, ecritures: any[] }[] }} e
 *   valide : journal validé, vérifié par etatGel (e2) ; corrections : écritures de correction déjà validées, dans l'ordre ; recalcul : valeur rangée entière,
 *   même forme que le validé ; comparaison : celle au cabinet, location meublée seulement ; jour : jour de la constatation ; a_jour : mêmes jeux et versions vérifiés
 *   par l'appelant ; versions : empreinte du code des règles de chaque côté ; voisins : journaux des autres exercices cités par une raison.
 * @param {{ juger?: typeof jugerJournal }} [d] jugement du recalcul (essais)
 */
export function proposerCorrections(e, d = {}) {
  try { return proposer(e, d.juger || jugerJournal); } catch (x) { return rendre('erreur', { erreur: x instanceof Illisible ? x.message : 'entree-illisible' }); }
}

/** @param {any} e @param {typeof jugerJournal} juger */
function proposer(e, juger) {
  exiger(objet(e) && texte(e.entite) && Number.isInteger(e.an), 'entree-illisible');
  const E = e.entite.toUpperCase(), an = e.an, fin = `${an}-12-31`, ouverture = `ouverture-${an}`;
  const V = lire(e.valide, E, an, 'valide-illisible').es, { es: R, v: contenu } = lire(e.recalcul, E, an, 'recalcul-illisible');
  const refusees = [contenu.controles, contenu.listes].map((x) => (objet(x) ? x.refusees : undefined));
  exiger(refusees.every((x) => x === undefined || x === null || x === 0 || (Array.isArray(x) && !x.length)), 'recalcul-incomplet');
  const decisions = lireDecisions(e.raisons, e.remplacements, e.voisins), { net, retraits, derniers, voisins: voisinsPris } = chaine(V, e.corrections, fin);
  /** @type {Map<string, Ecriture>} */ const nouveau = new Map(R.map((/** @type {Ecriture} */ x) => [x.source, x]));

  /** @type {Blocage[]} */ const blocages = [];
  const bloquer = (/** @type {string} */ code, /** @type {string[]} */ sources) => { const b = blocages.find((x) => x.code === code); if (b) /** @type {string[]} */ (b.sources).push(...sources); else blocages.push({ code, sources: [...sources] }); };

  // 1. différences entre l'état net et le recalcul
  const ecarts = ECARTS(), estOuverture = (/** @type {Ecriture} */ x) => x.source === ouverture || x.origine === 'ouverture';
  const triees = (/** @type {Iterable<Ecriture>} */ xs) => [...xs].sort((a, b) => (a.source < b.source ? -1 : 1));
  /** @type {Ecriture[]} */ const changees = [];
  for (const a of triees(net.values())) {
    const b = nouveau.get(a.source);
    if (!b) ecarts.disparues.push(a.source);
    else if (classer(a, b, ecarts)) { if (estOuverture(a) || estOuverture(b)) bloquer('ouverture-changee', [a.source]); else changees.push(a); }
  }
  for (const b of triees(nouveau.values())) if (!net.has(b.source)) ecarts.nouvelles.push(b.source);
  const aNouveaux = [...ecarts.disparues.filter((s) => estOuverture(net.get(s))), ...ecarts.nouvelles.filter((s) => estOuverture(nouveau.get(s)))];
  if (aNouveaux.length) bloquer('ouverture-changee', aNouveaux);

  // 2. raisons et remplacements : redonnés à l'identique après coup = ignorés ; visés à côté = refusés
  /** @type {Map<string, any>} */ const retenues = new Map();
  for (const [s, r] of decisions) {
    const remplace = r.code === 'remplacee';
    if (!net.has(s)) { if (!retraits.has(s)) bloquer(remplace ? 'remplacement-mal-vise' : 'raison-inutile', [s]); else if (canon(retraits.get(s)) !== canon(r)) bloquer('raison-deja-appliquee', [s]); continue; }
    if (nouveau.has(s) || (remplace && (!nouveau.has(r.par) || net.has(r.par)))) { bloquer(remplace ? 'remplacement-mal-vise' : 'raison-inutile', [s]); continue; }
    if (r.code === 'calcul-sans-objet' && !CALCULS.some((p) => s.startsWith(p))) { bloquer('calcul-non-permis', [s]); continue; }
    retenues.set(s, r);
  }

  // 3. disparues sans raison : même écriture sous un autre nom, calcul devenu nul, sinon blocage
  const citees = new Set([...decisions.values()].filter((r) => r.code === 'remplacee').map((r) => r.par)), hors = new Set(aNouveaux);
  const sansRaison = ecarts.disparues.filter((s) => !decisions.has(s) && !hors.has(s)), libres = ecarts.nouvelles.filter((s) => !citees.has(s) && !hors.has(s));
  const { paires, ambigues } = memesEcritures(sansRaison.map((s) => net.get(s)), libres.map((s) => nouveau.get(s)));
  ecarts.identifiants = paires;
  if (ambigues.length) bloquer('identifiants-ambigus', ambigues);
  const anciennes = new Set(paires.map((p) => p.ancienne)), reglees = new Set([...anciennes, ...ambigues]), renommees = new Set(paires.map((p) => p.nouvelle));
  for (const s of sansRaison.filter((x) => !reglees.has(x))) { if (CALCULS.some((p) => s.startsWith(p))) retenues.set(s, { code: 'calcul-sans-objet' }); else bloquer('disparue-sans-raison', [s]); }
  ecarts.disparues = ecarts.disparues.filter((s) => !anciennes.has(s)); ecarts.nouvelles = ecarts.nouvelles.filter((s) => !renommees.has(s));

  // 4. raisons à vérifier : une copie reste après toutes les annulations ; l'écriture du voisin existe, une seule fois
  const annulees = new Set([...retenues.keys(), ...changees.map((x) => x.source)]), restent = [...net.values()].filter((x) => !annulees.has(x.source)).map((x) => cleLignes(x.lignes));
  const pris = new Set(voisinsPris.map((v) => canon([v.an, v.source])));
  for (const [s, r] of retenues) {
    const a = net.get(s);
    if (r.code === 'double' && !restent.includes(cleLignes(a.lignes))) bloquer('double-non-vu', [s]);
    if (r.code === 'autre-exercice') {
      const v = (e.voisins || []).filter((/** @type {any} */ x) => x.an === r.voisin.an), k = canon([r.voisin.an, r.voisin.source]), trouvees = v.length === 1 && v[0].etat === 'ouvert' && r.voisin.an !== an ? v[0].ecritures.filter((/** @type {any} */ x) => x.source === r.voisin.source && String(x.date).startsWith(`${r.voisin.an}-`)) : [];
      if (pris.has(k) || trouvees.length !== 1 || cleLignes(trouvees[0].lignes) !== cleLignes(a.lignes)) bloquer('autre-exercice-non-vu', [s]);
      pris.add(k);
    }
  }

  // 5. droit de proposer : exercice fini et ouvert, recalcul à jour et validable
  const decision_regle = !(objet(e.versions) && texte(e.versions.valide) && e.versions.valide === e.versions.recalcul), commun = { ecarts, jour: jourVrai(e.jour) ? e.jour : null, decision_regle };
  const mouvements = changees.length + ecarts.nouvelles.length + ecarts.disparues.length;
  if (e.cloture === 'clos') return rendre(mouvements || blocages.length ? 'clos' : 'rien', { ...commun, blocages: mouvements || blocages.length ? [{ code: 'exercice-clos-etape-64' }] : [] });
  if (e.cloture !== 'ouvert') blocages.push({ code: 'cloture-a-prouver' });
  if (!commun.jour) blocages.push({ code: 'jour-absent' }); else if (commun.jour <= fin) blocages.push({ code: 'exercice-pas-fini' });
  if (e.a_jour !== true) blocages.push({ code: 'recalcul-pas-a-jour' });
  /** @type {{ validable: boolean, raisons: any[], en_attente?: any, pret?: boolean }} */ let j;
  try { j = juger({ entite: E, an, jour: e.jour, a_jour: e.a_jour, journal: e.recalcul.valeur, ...(e.comparaison === undefined ? {} : { comparaison: e.comparaison }) }); } catch { j = { validable: false, raisons: [] }; }
  // lot attente-raisons-1 : lignes « papier attendu » et « prêt » transmis, pour qu'un blocage sans raison se lise ; rien n'est validé pour autant
  const enAttente = j && j.en_attente && Number.isSafeInteger(j.en_attente.nombre) ? j.en_attente : { nombre: 0, montant: 0, par_raison: [] };
  if (!j || j.validable !== true) blocages.push({ code: 'recalcul-non-validable', raisons: (j && j.raisons) || [], en_attente: enAttente, pret: !!j && j.pret === true });
  if (blocages.length) return rendre('bloque', { ...commun, blocages });

  // 6. écritures : pour chaque source, inverse puis juste ; un remplacement garde les deux ensemble
  /** @type {any[]} */ const corrections = [];
  const poser = (/** @type {'inverse' | 'juste'} */ type, /** @type {Ecriture} */ x, /** @type {any} */ raison, /** @type {string | null} */ num) => {
    const { lignes, num: _n, ...tete } = structuredClone(x), n = (derniers.get(x.journal) || 0) + 1, tiers = lignes.some((/** @type {any} */ y) => /^4[01]/.test(String(y.compte)));
    derniers.set(x.journal, n);
    const code = `${x.journal}-${String(n).padStart(6, '0')}`, signaux = [...(lignes.some((/** @type {any} */ y) => /^445/.test(String(y.compte))) ? ['tva-a-revoir'] : []), ...(type === 'inverse' && tiers ? ['a-lettrer-ensemble'] : [])];
    corrections.push({ ...tete, num: code, date: fin, pieceDate: x.pieceDate || x.date, lib: `${type === 'inverse' ? `Annulation de ${num}` : num ? `Correction de ${num}` : 'Écriture ajoutée'} : ${x.lib || ''}`.slice(0, 200), source: `correction|${code}`, origine: 'correction',
      lignes: type === 'inverse' ? inverses(lignes).map((/** @type {any} */ y) => ({ ...y, lettrage: null })) : lignes, correction: { type, source: x.source, num, raison, signaux, cible: { ...tete, lignes: montants(lignes) } } });
    return code;
  };
  const faites = new Set();
  for (const s of [...changees.map((x) => x.source), ...retenues.keys()].sort()) {
    const a = net.get(s), r = retenues.get(s) || null;
    poser('inverse', a, r, a.num);
    const suite = r ? (r.code === 'remplacee' ? r.par : null) : s;
    if (suite) { poser('juste', nouveau.get(suite), null, a.num); faites.add(suite); }
  }
  for (const s of ecarts.nouvelles) if (!faites.has(s)) poser('juste', nouveau.get(s), null, null);

  // 7. contrôle final : mêmes soldes que le recalcul, par compte et par tiers, et chaque écriture équilibrée au dernier jour
  exiger(corrections.every((c) => c.date === fin && juste(c, an)) && soldes([...V, ...e.corrections, ...corrections]) === soldes(R), 'controle-final');
  const signaux = !corrections.length ? [] : e.suivantOuvert === true ? ['ouverture-suivante-a-refaire'] : e.suivantOuvert === false ? [] : ['exercice-suivant-inconnu'];
  return rendre(corrections.length ? 'propose' : 'rien', { ...commun, corrections, signaux });
}
