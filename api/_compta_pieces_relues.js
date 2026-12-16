// D383 (16/12/2026, coordinateur : « rouvre et relis le montant de chaque fichier, ne te contente pas de vérifier qu'il existe ») :
// une pièce « nommée au registre, pas encore relue » est relue par sa fiche (montant lu dans le fichier : Factur-X, texte, OCR,
// api/_pieces.js). Les lignes du même bien qui citent le même fichier sont additionnées (facture payée en 2 fois : DKAIR 180 + 36
// = 216,00 lus). Somme = montant lu au centime : pièce relue. Montant lu différent : écart, la ligne reste à vérifier.
// Fichier sans montant lu (lot de tickets) ou fiche introuvable ou ambiguë : rien ne change (« nommée, pas encore relue »).
/** Nom du seul fichier cité par le justificatif (dernier segment du chemin), normalisé ; '' si aucun ou plusieurs fichiers cités. */
export function fichierCite(/** @type {any} */ justif) {
  const t = String(justif || '').normalize('NFC');
  const avec = [...t.matchAll(/(\d{4}-\d\d[^/«»]*?\.(?:pdf|jpe?g|png|heic))\b/gi)].map((m) => m[1]);
  const brut = avec.length ? (avec.length === 1 ? avec[0] : '') : (/«\s*(\d{4}-\d\d[^/«»]*?)\s*»/.exec(t) || /^(?:[^/]*\/)*(\d{4}-\d\d[^/«»()]*)$/.exec(t.trim()) || [])[1] || '';
  const n = norm(brut);
  return n.length >= 15 ? n : '';
}
const norm = (/** @type {any} */ t) => String(t || '').normalize('NFC').toLowerCase().replace(/\.(pdf|jpe?g|png|heic)$/i, '').replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim();

/**
 * @param {{ nom: string, lignesCharges?: any[] }[]} biens registre (lignes de charges : justificatif, montant en centimes TTC)
 * @param {{ nom: string, montant_centimes?: number|null }[] | null | undefined} fiches fiches lues (api/_pieces.js)
 * @returns {Map<any, { relue: boolean, nom: string, lu: number, registre: number }>} ligne du registre → verdict
 */
export function piecesRelues(biens, fiches) {
  const out = new Map();
  const fs = (Array.isArray(fiches) ? fiches : []).map((f) => ({ ...f, n: norm(f && f.nom) })).filter((f) => f.n.length >= 15);
  for (const b of Array.isArray(biens) ? biens : []) {
    const groupes = new Map();
    for (const c of b.lignesCharges || []) {
      const j = fichierCite(c && c.justificatif);
      if (!j) continue;
      const vus = fs.filter((f) => f.n === j);
      const f = vus.length === 1 ? vus[0] : null; // aucune fiche, ou deux fiches du même nom (deux dossiers) : rien de sûr
      if (!f) continue;
      if (!groupes.has(f)) groupes.set(f, []);
      groupes.get(f).push(c);
    }
    for (const [f, ls] of groupes) {
      const lu = Number(f.montant_centimes);
      if (!Number.isInteger(lu) || f.montant_centimes == null) continue;
      const registre = ls.reduce((a, c) => a + (Number(c.montant) || 0), 0);
      // signe lu : avoir lu négatif ; avoir lu en positif accepté seulement si toutes les lignes sont des avoirs (jamais un groupe mêlé)
      for (const c of ls) out.set(c, { relue: registre === lu || (ls.every((x) => Number(x.montant) < 0) && lu === -registre), nom: f.nom, lu, registre });
    }
  }
  return out;
}

/** Fiches (nom, montant lu) des fichiers dont le nom figure dans un justificatif du registre ; lecture de la base des fiches. */
export async function fichesNommees(/** @type {any[]} */ biens, depot = null) {
  const P = await import('./_pieces.js');
  const d = depot || P.depotSupabase();
  const js = new Set((Array.isArray(biens) ? biens : []).flatMap((b) => (b.lignesCharges || []).map((c) => fichierCite(c && c.justificatif))).filter(Boolean));
  if (!js.size) return [];
  const ids = (await d.toutes()).filter((f) => f && f.id && js.has(norm(f.nom))).map((f) => f.id);
  if (!ids.length) return [];
  const { fiches, erreur } = await P.fichesPour(ids, d);
  if (erreur) throw new Error(erreur);
  return [...fiches.values()].map((f) => ({ nom: f.nom, montant_centimes: f.montant_centimes == null ? null : Number(f.montant_centimes) }));
}
