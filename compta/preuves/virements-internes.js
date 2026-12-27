// Lot A77vi (étape 77, 24/12/2026) : virements internes de la location meublée. Pour chaque ligne de banque classée « interne », dit où
// est l'autre moitié du virement, seulement quand elle est imprimée sur les relevés lus : livret du même relevé, annulation ou rejet sur
// le même compte, autre compte suivi. Tout doute = rien, la ligne reste « à prouver ». Règle : config/decisions-compta.json ›
// lmnp-journal-passage. Cas : docs/lancements/LOT-A77vi.json. Réglages : config/journal-entites.json › lmnp.virements_internes.
// Fonction pure, aucune lecture ; montants en centimes. Aucun nom, numéro ni montant réel ici.

/** @typedef {{ id: string, compte: string, date: string, montant: number, libelle?: string | null, regle?: string | null }} Ligne */

export const REGLAGE_ILLISIBLE = 'réglage des virements illisible';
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
      annulations: c.annulations.map((/** @type {any} */ a) => ({ debit: motif(a.debit), credit: motif(a.credit) }))
    };
  } catch { return null; }
}

/** paires entre deux comptes suivis : débit et crédit opposés au centime, dans le délai, la plus proche d'abord */
function paires(/** @type {Ligne[]} */ lignes, /** @type {number} */ delai) {
  const c = [];
  for (const a of lignes) if (a.montant < 0) for (const b of lignes) { const j = Math.abs(ecart(a.date, b.date)); if (b.montant === -a.montant && b.compte !== a.compte && j <= delai) c.push({ a: a.id, b: b.id, j }); }
  c.sort((x, y) => x.j - y.j || parTexte(x.a, y.a) || parTexte(x.b, y.b));
  /** @type {Set<string>} */ const pris = new Set();
  for (const { a, b } of c) if (!pris.has(a) && !pris.has(b)) { pris.add(a); pris.add(b); }
  return pris;
}

/**
 * @param {{ lignes: Ligne[], delai: number, reglages?: any, regles: Map<string, any> }} e lignes classées « interne » de l'exercice, règles
 *   de classement par identifiant ; réglages absents = paires entre comptes suivis seulement ; illisibles = rien de prouvé
 * @returns {{ sort: Map<string, 'livret' | 'annule' | 'paire'>, raison: string | null }}
 */
export function jugeVirements({ lignes, delai, reglages, regles }) {
  /** @type {Map<string, 'livret' | 'annule' | 'paire'>} */ const sort = new Map();
  const finir = (/** @type {Ligne[]} */ l) => { for (const id of paires(l, delai)) sort.set(id, 'paire'); return { sort, raison: null }; };
  if (reglages === undefined) return finir(lignes);
  const R = lireReglages(reglages, regles);
  if (!R) return { sort, raison: REGLAGE_ILLISIBLE };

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
      return nom ? vises.filter((d) => (a.debit.exec(plat(d.libelle)) || [])[1] === nom) : [];
    });
    if (candidats.length && new Set(candidats.map((d) => plat(d.libelle))).size === 1) {
      const d = candidats.sort((x, y) => parTexte(y.date, x.date) || parTexte(x.id, y.id))[0];
      sort.set(d.id, 'annule'); sort.set(c.id, 'annule');
    }
    // débits que ce retour peut viser : jamais appariés à un autre compte
    for (const d of vises) exclues.add(d.id);
  }

  // 3. deux comptes suivis ; une ligne qui dit elle-même épargne ou placement n'est jamais l'autre moitié
  return finir(reste.filter((l) => !exclues.has(l.id) && !R.horsSuivis.some((/** @type {RegExp} */ m) => m.test(String(l.libelle ?? '')))));
}
