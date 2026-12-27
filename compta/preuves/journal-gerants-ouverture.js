// Lot d6-ouverture-havre-1 (27/12/2026, étape 77, d6) : ouverture au 1er janvier du compte (467) d'un gérant sans récapitulatif, absent des à-nouveaux.
// Règle : config/decisions-compta.json › lmnp-gerant-ouverture-passage. Fonction pure, centimes entiers.
//  - montant = « Solde précédent » imprimé sur le compte rendu de janvier, contre le compte de l'exploitant (108), comme les comptes de passage ;
//  - écrite seulement si ce solde est lu une fois, son versement relié au centime à une seule ligne de banque, les à-nouveaux lus et vides de lui,
//    le document connu (page et ligne si le texte gardé les place) et le compte de l'exploitant lisible ; sinon rien, avec la raison.
// Cas : docs/lancements/LOT-d6-ouverture-havre-1.json.

export const SOURCE_OUVERTURE = 'gerant-ouverture';
/** réserve de l'expert : les comptes rendus de l'année d'avant ne sont jamais lus ici */
export const RESERVE_OUVERTURE = 'ouverture du compte du gérant : loyers de l\'année d\'avant peut-être oubliés dans le solde précédent (omission de cette année-là, à corriger sur elle) ; comptes rendus de l\'année d\'avant non lus : contrôle non fait';

const entier = (/** @type {any} */ n) => Number.isSafeInteger(n);
const signe = (/** @type {any} */ l) => (l.sens === 'credit' ? l.montant : -l.montant);
const lisible = (/** @type {any} */ l) => !!l && l.controlee === true && (l.sens === 'credit' || l.sens === 'debit') && entier(l.montant) && l.montant > 0;
const non = (/** @type {string} */ raison) => ({ od: null, raison });

/**
 * Écriture d'ouverture du 467 d'un gérant, ou la raison de ne pas l'écrire.
 * @param {{ an: number, id: string, compte: string, exploitant: any, janvier: any[], debuts: Map<string, number>, ouvertures: any[] | null, relies: { imprime: any, ligne: any }[],
 *   estOuverture: (l: any) => boolean, place: (l: any) => any, piece: (ref: any) => string, journal: string, journalLib: string }} x
 *   janvier : lignes lues du compte rendu de janvier ; debuts : solde imprimé au début de chaque mois ; relies : virements imprimés reliés à la banque (virementsRelies)
 * @returns {{ od: any | null, raison: string | null }}
 */
export function ouvertureGerant(x) {
  const p = `${x.an}-01`, mois = [...x.debuts.keys()].sort(), debut = x.debuts.get(p);
  if (mois[0] !== p || !entier(debut)) return non('compte rendu de janvier non lu, ou sa période ne commence pas le 1er janvier');
  if (!debut) return { od: null, raison: null };
  const ouvre = x.janvier.filter((l) => l && x.estOuverture(l)), l = ouvre[0];
  if (ouvre.length !== 1 || !lisible(l) || signe(l) !== debut) return non('solde précédent de janvier illisible ou en double');
  if (!Array.isArray(x.ouvertures)) return non('à-nouveaux absents');
  const m = Math.abs(debut);
  if (x.ouvertures.some((o) => o && /^(411|467|512)/.test(String(o.compte)) && [o.debit || 0, o.credit || 0, Math.abs((o.debit || 0) - (o.credit || 0))].includes(m))) return non('à-nouveaux portant peut-être déjà ce solde');
  const exploitant = typeof x.exploitant === 'string' ? x.exploitant : '';
  if (!/^\d{3,}$/.test(exploitant) || exploitant === String(x.compte)) return non('compte de l\'exploitant absent ou illisible');
  if (x.relies.filter((r) => r && r.imprime && r.ligne && r.imprime.periode === p && r.ligne.montant === debut).length !== 1) return non('versement du solde précédent non relié à la banque');
  const ref = x.place(l);
  // lot d6-ouverture-havre-2 : la pièce peut être le document seul (texte gardé masqué : page et ligne non placées), comme les autres lignes des gérants ;
  // document inconnu (ou clé du fait absente ou en double) : rien
  if (!ref || typeof ref.doc !== 'string' || !ref.doc) return non('document du solde précédent inconnu');
  const ligne = (/** @type {string} */ c, /** @type {number} */ s) => ({ compte: c, debit: Math.max(s, 0), credit: Math.max(-s, 0), statut: 'prouve', raison: null });
  return { raison: null, od: { journal: x.journal, journalLib: x.journalLib, date: `${x.an}-01-01`, piece: x.piece(ref), piece_ref: ref, source: `${SOURCE_OUVERTURE}|${x.an}|${x.id}`,
    lib: 'Ouverture du compte du gérant : solde précédent du compte rendu de janvier', statut: 'prouve', ouverture_gerant: x.id, lignes: [ligne(String(x.compte), debut), ligne(exploitant, -debut)] } };
}
