// Lot A23e (action 23) : durée d'amortissement usuelle d'un achat, par NATURE lue en mots entiers dans son libellé, avec son texte officiel,
// son paragraphe et sa date de lecture (config/fin-lmnp.json › acquisitions.durees_usuelles). Fonction pure, sans IA ni réseau.
// Lot A58c : nature sans texte de durée mais avec « charge » en config, montant au plus égal au plafond = charge proposée (PCG art. 212-6).
// Indicative seulement (statut « usuelle ») : elle ne prouve rien et ne change ni le plan, ni la durée du cabinet, ni aucune dotation.

const texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
const jour = (/** @type {any} */ x) => /^\d{4}-\d\d-\d\d$/.test(String(x));
const absente = (/** @type {string} */ raison) => ({ statut: 'absente', raison });

/**
 * @param {string} libelle libellé déjà mis au net (minuscules sans accents, « œ » lu « oe »)
 * @param {any} table config acquisitions.durees_usuelles { natures: [{ id, mots, ans, fourchette, texte, paragraphe, lu_le }] } ;
 *   ans null = aucun texte trouvé pour cette nature
 * @param {any} [montant] centimes ; absent = jamais « charge »
 * @returns {any} { statut: 'charge', nature, texte, lu_le }, { statut: 'usuelle', nature, ans, fourchette, texte, paragraphe, lu_le } ou { statut: 'absente', raison }
 */
export function dureeUsuelle(libelle, table, montant) {
  const lib = ` ${typeof libelle === 'string' ? libelle : ''} `, natures = table && Array.isArray(table.natures) ? table.natures : [];
  const xs = natures.filter((/** @type {any} */ n) => n && Array.isArray(n.mots) && n.mots.some((/** @type {any} */ m) => texte(m) && lib.includes(` ${m} `)));
  if (xs.length !== 1) return absente('duree-nature-inconnue');
  const { id: nature, ans, fourchette, texte: source, paragraphe, lu_le } = xs[0];
  const c = xs[0].charge;
  if (ans === null && c && Number.isSafeInteger(montant) && montant > 0 && Number.isSafeInteger(c.plafond_centimes) && montant <= c.plafond_centimes && [nature, c.texte, c.choix].every(texte) && jour(c.lu_le)) return { statut: 'charge', nature, texte: c.texte, lu_le: c.lu_le };
  if (ans === null) return absente('duree-sans-texte');
  if (!Number.isSafeInteger(ans) || ans <= 0 || ![nature, fourchette, source, paragraphe].every(texte) || !jour(lu_le)) return absente('duree-nature-inconnue');
  return { statut: 'usuelle', nature, ans, fourchette, texte: source, paragraphe, lu_le };
}
