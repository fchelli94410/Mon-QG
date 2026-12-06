// Onglet « Collecte » de l'outil LMNP : voyant de chaque automatisme et bilan d'un site après un passage (règles pures, sans réseau).
// Sortis de api/_lmnp.js le 06/12/2026 (fichier au plafond de lignes) ; tests/collecte-sources.test.js.
// Voyant d'un automatisme d'après ses derniers passages GitHub (pur, testable)
export function voyant(runs) {
  const liste = runs || [];
  const enCours = liste.find((r) => r.status !== 'completed');
  const dernier = liste.find((r) => r.status === 'completed');
  if (enCours) return { etat: 'encours', texte: 'En cours…', quand: enCours.created_at, reussi: (liste.find((r) => r.status === 'completed' && r.conclusion === 'success') || {}).created_at || null };
  if (!dernier) return { etat: 'jamais', texte: 'Jamais lancé', quand: null, reussi: null };
  const ok = dernier.conclusion === 'success';
  // 05/12 (COL7) : date du dernier passage réussi, même si le dernier a échoué (null si aucun succès dans les passages lus)
  const reussi = (liste.find((r) => r.status === 'completed' && r.conclusion === 'success') || {}).created_at || null;
  return { etat: ok ? 'ok' : 'panne', texte: ok ? 'A marché' : 'En panne', quand: dernier.created_at, lien: dernier.html_url, reussi };
}
// Bilan d'un site après un passage (pur, testable ; COL7) : la date du dernier passage réussi est gardée quand celui-ci échoue.
export function bilanSuivant(ancien, b, quand) {
  const erreur = String((b && b.erreur) || '').slice(0, 200), sansAcces = !!(b && b.sansAcces);
  return { quand, ranges: Number(b && b.ranges) || 0, deja: Number(b && b.deja) || 0, erreur, sansAcces, reussi: !erreur && !sansAcces ? quand : (ancien && ancien.reussi) || null };
}
