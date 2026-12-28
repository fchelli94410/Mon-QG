// Lot A77vi (étape 77, 24/12/2026) : virements internes de la location meublée. Pour chaque ligne de banque classée « interne », dit où
// est l'autre moitié du virement, seulement quand elle est imprimée sur les relevés lus : livret du même relevé, annulation ou rejet sur
// le même compte, autre compte suivi. Tout doute = rien, la ligne reste « à prouver ». Règle : config/decisions-compta.json ›
// lmnp-journal-passage. Cas : docs/lancements/LOT-A77vi.json. Réglages : config/journal-entites.json › lmnp.virements_internes.
// Lot virements-2026-1 (étapes 43 et 76, 28/12/2026) : la référence et la banque nommées au libellé passent avant le montant ; une égalité que
// rien ne départage ne prouve rien ; un débit qui attend une pièce peut être celui qu'une annulation rend, jamais la moitié d'une paire.
// Fonction pure, aucune lecture ; montants en centimes. Aucun nom, numéro ni montant réel ici.

/** @typedef {{ id: string, compte: string, date: string, montant: number, libelle?: string | null, regle?: string | null, piece?: boolean }} Ligne piece : ligne « pièce attendue », jamais classée interne */

export const REGLAGE_ILLISIBLE = 'réglage des virements illisible', PLUSIEURS = 'virement interne : plusieurs lignes possibles en face, rien ne les départage';
const parTexte = (/** @type {any} */ a, /** @type {any} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const ecart = (/** @type {string} */ a, /** @type {string} */ b) => (Date.parse(b) - Date.parse(a)) / 86400000;
/** sans accents ni majuscules, espaces simples, avant la première barre (la suite est ajoutée par le relevé) */
const plat = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split('|')[0].replace(/\s+/g, ' ').trim();
const toutPlat = (/** @type {any} */ s) => plat(String(s ?? '').replaceAll('|', ' '));

/** réglages lus, ou null au moindre doute (motif illisible, règle inconnue, liste vide) */
function lireReglages(/** @type {any} */ c, /** @type {Map<string, any>} */ regles) {
  const motif = (/** @type {any} */ t, f = '') => { if (typeof t !== 'string' || !t.trim()) throw new Error('motif'); return new RegExp(t, f); };
  try {
    if (!Array.isArray(c.hors_suivis) || !c.hors_suivis.length || !Array.isArray(c.annulations) || !c.annulations.length) return null;
    return {
      marque: motif(c.marque_livret), retour: motif(c.retour),
      horsSuivis: c.hors_suivis.map((/** @type {any} */ id) => motif((regles.get(id) || {}).libelle, 'i')),
      annulations: c.annulations.map((/** @type {any} */ a) => { if (a.largeur !== undefined && !(Number.isInteger(a.largeur) && a.largeur > 0)) throw new Error('largeur'); return { debit: motif(a.debit), credit: motif(a.credit), largeur: a.largeur }; }),
      banques: lireBanques(c.banques, motif)
    };
  } catch { return null; }
}

/** morceaux du libellé, entre les barres */
const morceaux = (/** @type {any} */ s) => String(s ?? '').split('|').map(plat).filter(Boolean);
/** @param {any} b @param {(t: any, f?: string) => RegExp} motif */
function lireBanques(b, motif) {
  if (!b || typeof b !== 'object' || !b.codes || typeof b.codes !== 'object' || !Object.keys(b.codes).length || !b.noms || typeof b.noms !== 'object' || !Object.keys(b.noms).length) throw new Error('banques');
  if (![...Object.entries(b.codes).flat(), ...Object.keys(b.noms)].every((x) => typeof x === 'string' && x !== '')) throw new Error('banques');
  return { reference: motif(b.reference), beneficiaire: motif(b.beneficiaire), code: motif(b.code), codes: new Map(Object.entries(b.codes)), noms: Object.entries(b.noms).map(([compte, t]) => ({ compte, motif: motif(t) })) };
}
/** référence européenne et banques en face, lues morceau par morceau (jamais dans le motif du virement) ; code absent du réglage = « ? », banque non suivie */
function lireLibelle(/** @type {Ligne} */ l, /** @type {any} */ B) {
  const m = morceaux(l.libelle), refs = new Set(), banques = new Set();
  for (const [i, t] of m.entries()) {
    const r = (B.reference.exec(t) || [])[1], c = (B.code.exec(t) || []).slice(1).find(Boolean);
    if (r) refs.add(r);
    if (c) banques.add(B.codes.get(c.slice(0, 4)) ?? '?');
    // nom d'une banque : au bénéficiaire seulement (premier morceau ou « POUR: »), un motif libre peut citer n'importe quelle banque
    if (l.montant < 0 && (i === 0 || B.beneficiaire.test(t))) for (const n of B.noms) if (n.motif.test(t)) banques.add(n.compte);
  }
  return { refs, banques };
}

/** chaque ligne du groupe trouve-t-elle une ligne en face ? (couplage complet) */
function complet(/** @type {{ a: string, b: string }[]} */ liens) {
  const debits = [...new Set(liens.map((x) => x.a))], credits = new Set(liens.map((x) => x.b));
  if (debits.length !== credits.size) return false;
  /** @type {Map<string, string>} */ const tenu = new Map();
  const placer = (/** @type {string} */ a, /** @type {Set<string>} */ vus) => liens.some((x) => { if (x.a !== a || vus.has(x.b)) return false; vus.add(x.b); const d = tenu.get(x.b); if (d !== undefined && !placer(d, vus)) return false; tenu.set(x.b, a); return true; });
  return debits.every((a) => placer(a, new Set()));
}

/**
 * Paires entre deux comptes suivis : débit et crédit opposés au centime, dans le délai. Ordre : même référence, banque nommée, puis montant seul ;
 * à rang égal la plus proche d'abord. Une banque nommée autre que le compte en face, ou deux références différentes = jamais une paire.
 * @param {Ligne[]} lignes @param {number} delai @param {any} B réglage des banques, null = montant et date seulement
 */
function paires(lignes, delai, B) {
  const lu = new Map(lignes.map((l) => [l.id, B ? lireLibelle(l, B) : { refs: new Set(), banques: new Set() }]));
  /** @type {{ a: string, b: string, rang: number, j: number }[]} */ let c = [];
  for (const a of lignes) if (a.montant < 0) for (const b of lignes) {
    const j = Math.abs(ecart(a.date, b.date)); if (b.montant !== -a.montant || b.compte === a.compte || !(j <= delai)) continue;
    const A = /** @type {any} */ (lu.get(a.id)), C = /** @type {any} */ (lu.get(b.id));
    if ([...A.banques].some((x) => x !== b.compte) || [...C.banques].some((x) => x !== a.compte)) continue;
    const meme = [...A.refs].some((r) => C.refs.has(r)); if (!meme && A.refs.size && C.refs.size) continue;
    c.push({ a: a.id, b: b.id, rang: meme ? 0 : A.banques.size || C.banques.size ? 1 : 2, j });
  }
  /** @type {Set<string>} */ const pris = new Set(), doutes = new Set();
  while (c.length) {
    const [r, j] = c.reduce((m, x) => (x.rang < m[0] || (x.rang === m[0] && x.j < m[1]) ? [x.rang, x.j] : m), [Infinity, Infinity]);
    let reste = c.filter((x) => x.rang === r && x.j === j); // égaux, jugés groupe par groupe
    while (reste.length) {
      const g = new Set([reste[0].a, reste[0].b]); for (let n = 0; n !== g.size;) { n = g.size; for (const x of reste) if (g.has(x.a) || g.has(x.b)) { g.add(x.a); g.add(x.b); } }
      const liens = reste.filter((x) => g.has(x.a)), ou = complet(liens) ? pris : doutes;
      for (const id of g) ou.add(id);
      reste = reste.filter((x) => !g.has(x.a));
    }
    c = c.filter((x) => ![x.a, x.b].some((id) => pris.has(id) || doutes.has(id)));
  }
  return { pris, doutes };
}

/**
 * @param {{ lignes: Ligne[], delai: number, reglages?: any, regles: Map<string, any> }} e lignes classées « interne » de l'exercice, règles
 *   de classement par identifiant ; réglages absents = paires entre comptes suivis seulement ; illisibles = rien de prouvé
 * @returns {{ sort: Map<string, 'livret' | 'annule' | 'paire'>, raison: string | null, doutes: Set<string>, couples: Map<string, string> }}
 *   doutes : lignes à égalité que rien ne départage ; couples : les deux lignes de chaque annulation, dans les deux sens
 */
export function jugeVirements({ lignes, delai, reglages, regles }) {
  /** @type {Map<string, 'livret' | 'annule' | 'paire'>} */ const sort = new Map();
  /** @type {Map<string, string>} */ const couples = new Map();
  const finir = (/** @type {Ligne[]} */ l, /** @type {any} */ B) => { const { pris, doutes } = paires(l.filter((x) => !x.piece), delai, B); for (const id of pris) sort.set(id, 'paire'); return { sort, raison: null, doutes, couples }; };
  if (reglages === undefined) return finir(lignes, null);
  const R = lireReglages(reglages, regles);
  if (!R) return { sort, raison: REGLAGE_ILLISIBLE, doutes: new Set(), couples };

  // 1. livret imprimé sur le même relevé : la règle ET la marque du lecteur ; l'une sans l'autre : à prouver, jamais dans une paire
  /** @type {Set<string>} */ const exclues = new Set();
  for (const l of lignes) {
    const regle = ((regles.get(String(l.regle)) || {}).categorie || {}).jambe === 'poste-annexe', marque = R.marque.test(String(l.libelle ?? ''));
    if (regle && marque && l.montant) sort.set(l.id, 'livret');
    if (regle || marque) exclues.add(l.id);
  }

  // 2. annulation ou rejet sur le même compte : crédits par date puis identifiant
  const reste = lignes.filter((l) => !exclues.has(l.id));
  const vise = (/** @type {Ligne} */ d, /** @type {Ligne} */ c) => { const j = ecart(d.date, c.date); return d.montant < 0 && d.montant === -c.montant && d.compte === c.compte && j >= 0 && j <= delai; };
  const retours = reste.filter((l) => l.montant > 0 && R.retour.test(toutPlat(l.libelle))).sort((a, b) => parTexte(a.date, b.date) || parTexte(a.id, b.id));
  for (const c of retours) {
    exclues.add(c.id);
    const vises = reste.filter((d) => !sort.has(d.id) && vise(d, c)), texte = plat(c.libelle);
    const candidats = R.annulations.flatMap((/** @type {any} */ a) => {
      const nom = (a.credit.exec(texte) || [])[1];
      // nom coupé par la banque : admis seulement quand le libellé du crédit remplit toute la colonne (largeur du réglage)
      const memeNom = (/** @type {any} */ n) => n === nom || (!!n && texte.length === a.largeur && n.startsWith(nom));
      return nom ? vises.filter((d) => memeNom((a.debit.exec(plat(d.libelle)) || [])[1])) : [];
    });
    if (candidats.length && new Set(candidats.map((d) => plat(d.libelle))).size === 1) {
      const d = candidats.sort((x, y) => parTexte(y.date, x.date) || parTexte(x.id, y.id))[0];
      sort.set(d.id, 'annule'); sort.set(c.id, 'annule'); couples.set(d.id, c.id).set(c.id, d.id);
    }
    // débits que ce retour peut viser : jamais appariés à un autre compte
    for (const d of vises) exclues.add(d.id);
  }

  // 3. deux comptes suivis ; une ligne qui dit elle-même épargne ou placement n'est jamais l'autre moitié
  return finir(reste.filter((l) => !exclues.has(l.id) && !R.horsSuivis.some((/** @type {RegExp} */ m) => m.test(String(l.libelle ?? '')))), R.banques);
}

/**
 * Débits « pièce attendue » qu'une annulation ou un rejet de la banque rend en entier : { débit → crédit }. Même calcul que le journal.
 * @param {any[]} lignes lignes de base-banque (id, compte, date, montant, libelle, type, regle)
 * @param {{ delai: number, reglages: any, regles: Map<string, any> }} o
 * @returns {Map<string, any>}
 */
export function virementsRendus(lignes, { delai, reglages, regles }) {
  const vues = (lignes || []).filter((l) => l && Number.isInteger(l.montant) && /#0$/.test(String(l.id)) && (l.type === 'interne' || (l.type === 'piece' && l.montant < 0)));
  const parId = new Map(vues.map((l) => [String(l.id), l]));
  if (parId.size !== vues.length || !reglages) return new Map();
  const { couples } = jugeVirements({ lignes: vues.map((l) => ({ id: String(l.id), compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: l.regle, piece: l.type === 'piece' })), delai, reglages, regles });
  return new Map([...couples].filter(([d]) => /** @type {any} */ (parId.get(d)).type === 'piece').map(([d, c]) => [d, parId.get(c)]));
}
