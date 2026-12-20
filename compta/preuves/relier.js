// Étape 5 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md, règles 2, 6, 11) : relier chaque ligne de banque « pièce
// attendue » à la pièce rangée par Franck dans OneDrive (LMNP<aa>/<bien>), par programme, sans IA : la pièce doit contenir le
// MONTANT EXACT de la ligne dans son texte, et la date de la ligne doit tomber dans la fenêtre tirée du nom de la pièce
// (« AAAA-MM - … » : du 1er du mois − 45 jours à la fin du mois + 62 jours ; « AAAA - … » : l'année et janvier suivant),
// ET un 2e indice : un mot du libellé de banque (marchand, bénéficiaire) écrit dans la pièce. Montant seul = « candidat », jamais relié
// (un montant rond se retrouve dans des pièces sans rapport, mesuré le 20/12/2026).
// Une seule pièce = reliée ; plusieurs du même dossier = bien sûr (dossier), pièce non choisie (« plusieurs »). Plusieurs dossiers = ambiguë.
// Aucune = sans pièce. Le signe n'est pas lu sur la pièce (facture ou avoir) : relevé de mesure, pas encore un juge. Rien n'est deviné. Aucune donnée ici (dépôt public).

export const VERSION_RELIER = 'relier-2';

// mots de banque qui ne désignent pas le marchand
const COMMUNS = new Set('prlv prelevement sepa virement carte facture factures echeance paiement reglement retrait remise cheque recu emis inst motif creancier initial libelle mandat page releve comptes compte date client clients particuliers france paris sarl europe frais euros'.split(' '));
// un mot écrit dans plus d'un tiers des pièces lues (nom du propriétaire, ville…) n'est pas un indice
const PART_MOT_TROP_COURANT = 1 / 3;
const sansAccent = (/** @type {string} */ s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const motsDuTexte = (/** @type {string} */ t) => new Set(sansAccent(t).split(/[^a-z]+/).filter((m) => m.length >= 4));

/** mots du libellé de banque qui peuvent nommer le marchand ou le bénéficiaire (4 lettres et plus, hors mots de banque) */
export function motsDuLibelle(/** @type {string} */ libelle) {
  return [...new Set(sansAccent(libelle).split(/[^a-z]+/).filter((m) => m.length >= 4 && !COMMUNS.has(m)))];
}

// pas de date « 10.03.2025 » (suivi d'un séparateur et d'un chiffre) ni de taux « 20.00 % »
const MT = /(?<![\d.,/])[-−]?(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)[.,](\d{2})(?![\d]|[.,/]\d|\s*%)/g;

/** ensemble des montants (centimes, valeur absolue) écrits dans un texte */
export function montantsDuTexte(/** @type {string} */ texte) {
  const s = new Set();
  for (const m of String(texte || '').matchAll(MT)) {
    s.add(Number(m[1].replace(/[ \u00a0\u202f.]/g, '')) * 100 + Number(m[2]));
    // « 3 459,50 » peut être une quantité puis un prix : le dernier groupe seul est gardé aussi
    const g = /[ \u00a0\u202f](\d{3})$/.exec(m[1]);
    if (g) s.add(Number(g[1]) * 100 + Number(m[2]));
  }
  return s;
}

const jour = (/** @type {Date} */ d) => d.toISOString().slice(0, 10);
const decaler = (/** @type {string} */ iso, /** @type {number} */ j) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + j); return jour(d); };

/** fenêtre de date d'une pièce tirée de son nom ; null si le nom ne commence pas par une année */
export function fenetreDuNom(/** @type {string} */ nom) {
  const m = /^(\d{4})(?:-(\d\d))?\b/.exec(String(nom));
  if (!m) return null;
  const a = Number(m[1]);
  if (!m[2]) return { debut: `${a}-01-01`, fin: `${a + 1}-01-31` };
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  const fin = jour(new Date(Date.UTC(a, mo, 0)));
  return { debut: decaler(`${m[1]}-${m[2]}-01`, -45), fin: decaler(fin, 62) };
}

/**
 * @param {{ id: string, date: string, montant: number, libelle: string }[]} lignes lignes « pièce attendue » (centimes signés, libellé de banque)
 * @param {{ dossier: string, nom: string, id: string, texte: string }[]} pieces pièces rangées avec leur texte
 */
export function relierPieces(lignes, pieces) {
  const lues = pieces.map((p) => ({ ...p, fenetre: fenetreDuNom(p.nom), montants: montantsDuTexte(p.texte), mots: motsDuTexte(p.texte), vide: !String(p.texte || '').trim() }));
  /** @type {Record<string, number>} */ const freq = {};
  for (const p of lues) for (const m of p.mots) freq[m] = (freq[m] || 0) + 1;
  const tropCourant = (/** @type {string} */ m) => lues.length >= 3 && (freq[m] || 0) > lues.length * PART_MOT_TROP_COURANT;
  /** @type {any[]} */ const reliees = [], ambigues = [], sansPiece = [], candidats = [];
  for (const l of lignes) {
    const v = Math.abs(l.montant);
    const parMontant = lues.filter((p) => p.fenetre && l.date >= p.fenetre.debut && l.date <= p.fenetre.fin && p.montants.has(v));
    const mots = motsDuLibelle(l.libelle).filter((m) => !tropCourant(m));
    // mot entier (« martin » ne trouve pas « martine »)
    const cands = parMontant.filter((p) => mots.some((m) => p.mots.has(m)));
    const dossiers = [...new Set(cands.map((p) => p.dossier))];
    if (!cands.length) {
      if (parMontant.length) candidats.push({ ligne: l.id, dossiers: [...new Set(parMontant.map((p) => p.dossier))] });
      else sansPiece.push({ ligne: l.id });
    }
    else if (dossiers.length > 1) ambigues.push({ ligne: l.id, dossiers });
    // plusieurs pièces du même dossier : le bien est sûr, la pièce non (rien deviné : piece null, « plusieurs »)
    else reliees.push({ ligne: l.id, dossier: dossiers[0], piece: cands.length === 1 ? cands[0].id : null, plusieurs: cands.length > 1 });
  }
  return { reliees, ambigues, candidats, sansPiece, sansTexte: lues.filter((p) => p.vide).length, sansDate: lues.filter((p) => !p.fenetre).length };
}
