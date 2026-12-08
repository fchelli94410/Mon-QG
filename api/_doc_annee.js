// Document du catalogue pour une année (une seule règle, partagée : api/_lmnp.js, api/_agenda_collecte.js, api/_sites.js).
// - parAn { AAAA: champs } : année exacte ;
// - aPartirDe { AAAA: champs } (07/12) : changement durable à partir d'un EXERCICE (la plus grande clé ≤ an l'emporte), ex.
//   papiers faits par Fideliance jusqu'à l'exercice 2025, par Mon QG à partir de l'exercice 2026 (décision D01).
// parAn passe par-dessus aPartirDe. Rien ne s'applique : le même objet est rendu (idempotent).
/** @param {any} doc @param {number|string} an exercice (ou année des cases) */
export const docDeLAnnee = (doc, an) => {
  if (!doc) return doc;
  const cle = doc.aPartirDe ? Object.keys(doc.aPartirDe).filter((k) => Number(k) <= Number(an)).sort((a, b) => Number(b) - Number(a))[0] : undefined;
  const exact = doc.parAn && doc.parAn[an];
  if (!cle && !exact) return doc;
  return { ...doc, ...(cle ? doc.aPartirDe[cle] : {}), ...(exact || {}) };
};

// 07/12 (relecture G1) : année de CALENDRIER (écran Sites, agenda) → exercice des papiers collectés cette année-là.
// Papier de clôture (an-1, cloture) ou des revenus de l'année passée (apres) : collecté en N pour l'exercice N-1.
/** @param {any} doc @param {number} an année de calendrier */
export const exerciceCollecte = (doc, an) => (doc && (doc.freq === 'an-1' || doc.cloture || Number(doc.apres) > 0) ? Number(an) - 1 : Number(an));
/** Document tel qu'il se collecte pendant l'année de calendrier `an` (règle de son exercice). */
export const docCollecteEn = (doc, an) => docDeLAnnee(doc, exerciceCollecte(doc, an));
