// Lot 13 (plan de reconstruction, étape 5) : lien pièce ↔ ligne de banque, fonction pure, sans IA, sans réseau.
// Pièces : celles notées par Claude après lecture (base-pieces, api/_compta_base.js) ; lignes : celles classées par le robot
// « Classement » (base-banque). Montants en centimes : pièce positive = dépense (facture, ticket), négative = avoir ; ligne
// négative = débit. Une pièce se relie à une ligne de montant opposé au centime (dépense → débit, avoir → crédit).
// Règles :
//  a. même montant au centime, date de la ligne entre −10 et +60 jours de la date de pièce, un mot de 3 lettres ou plus du
//     vendeur (accents et mots vides retirés) dans le libellé : lien « unique » ;
//  b. plusieurs lignes possibles du même vendeur : la première ligne libre à partir de la date de pièce (abonnements mensuels),
//     pièces prises dans l'ordre des dates, chaque ligne une seule fois : lien « abonnement » ;
//  c. pièces d'une même ref_paiement : leur somme est reliée à une seule ligne dont le libellé contient un mot de MOTS_REF :
//     lien « ref_paiement » ;
//  d. sinon pas de lien, avec la raison. JAMAIS de lien par le montant seul (règle 2 du plan : rien n'est deviné).

export const VERSION_JOINDRE = 'joindre-1';
export const AVANT_J = 10;
export const APRES_J = 60;
// paiements groupés (une référence de paiement pour plusieurs factures) : libellés de banque admis
export const MOTS_REF = /amazon|amzn/;
const MOTS_VIDES = new Set(['sas', 'sasu', 'sarl', 'eurl', 'sci', 'snc', 'ste', 'societe', 'ets', 'etablissements', 'cie', 'compagnie',
  'les', 'des', 'del', 'den', 'der', 'die', 'the', 'and', 'pour', 'par', 'sur', 'aux', 'avec', 'chez', 'une', 'ltd', 'inc', 'llc', 'gmbh',
  'france', 'europe', 'group', 'groupe', 'services', 'service', 'www', 'com', 'net', 'org', 'facture', 'factures', 'client', 'clients']);

/** texte sans accents, en minuscules, ponctuation en espaces @param {any} s */
export const net = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** mots du vendeur : 3 lettres ou plus, mots vides retirés @param {any} v */
export const motsDuVendeur = (v) => [...new Set(net(v).split(' ').filter((m) => m.length >= 3 && /[a-z]/.test(m) && !MOTS_VIDES.has(m)))];
const jour = (/** @type {string} */ d) => Date.parse(`${String(d).slice(0, 10)}T12:00:00Z`) / 864e5;
const dateOk = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d || '')) && Number.isFinite(jour(d));
/** un mot du vendeur au début d'un mot du libellé */
const vendeurDans = (/** @type {string[]} */ mots, /** @type {any} */ libelle) => { const l = ` ${net(libelle)}`; return mots.some((m) => l.includes(` ${m}`)); };
const dateLigne = (/** @type {any} */ l) => l.date_achat || l.date;
const dansFenetre = (/** @type {any} */ l, /** @type {string} */ debut, /** @type {string} */ fin) => { const j = jour(dateLigne(l)); return j >= jour(debut) - AVANT_J && j <= jour(fin) + APRES_J; };
/** première ligne libre à partir de la date (sinon la plus proche avant) */
const premiere = (/** @type {any[]} */ ls, /** @type {string} */ d) => [...ls].sort((x, y) => Number(jour(dateLigne(x)) < jour(d)) - Number(jour(dateLigne(y)) < jour(d))
  || (jour(dateLigne(x)) < jour(d) ? jour(dateLigne(y)) - jour(dateLigne(x)) : jour(dateLigne(x)) - jour(dateLigne(y))) || String(x.id).localeCompare(String(y.id)))[0];

/**
 * @param {{ cle: string, vendeur?: any, date?: any, montant?: any, ref_paiement?: any }[]} pieces
 * @param {{ id: string, date: string, date_achat?: string, montant: number, libelle: string }[]} lignes
 * @returns {{ piece: string, ligne: string|null, regle: string|null, raison: string|null }[]} un résultat par pièce, dans l'ordre reçu
 */
export function joindre(pieces, lignes) {
  const ls = (lignes || []).filter((l) => l && Number.isInteger(l.montant) && dateOk(dateLigne(l)));
  const prises = new Set();
  /** @type {Map<string, { piece: string, ligne: string|null, regle: string|null, raison: string|null }>} */ const res = new Map();
  const ok = (/** @type {any} */ p) => Number.isInteger(p.montant) && p.montant !== 0 && dateOk(p.date);
  // c. références de paiement : somme des pièces du groupe → une seule ligne au libellé MOTS_REF
  /** @type {Map<string, any[]>} */ const groupes = new Map();
  for (const p of pieces) if (ok(p) && String(p.ref_paiement || '').trim()) { const k = net(p.ref_paiement); groupes.set(k, [...(groupes.get(k) || []), p]); }
  for (const g of [...groupes.values()].sort((a, b) => Math.min(...a.map((p) => jour(p.date))) - Math.min(...b.map((p) => jour(p.date))))) {
    const somme = g.reduce((s, p) => s + p.montant, 0), dates = g.map((p) => String(p.date)).sort();
    const c = ls.filter((l) => !prises.has(l.id) && l.montant === -somme && MOTS_REF.test(net(l.libelle)) && dansFenetre(l, dates[0], dates[dates.length - 1]));
    if (!c.length) continue;
    const l = premiere(c, dates[0]);
    prises.add(l.id);
    for (const p of g) res.set(p.cle, { piece: p.cle, ligne: l.id, regle: 'ref_paiement', raison: null });
  }
  // a. et b. pièce par pièce, dans l'ordre des dates
  const restes = pieces.filter((p) => !res.has(p.cle)).sort((a, b) => (ok(a) && ok(b) ? jour(a.date) - jour(b.date) : Number(ok(b)) - Number(ok(a))));
  for (const p of restes) {
    if (!ok(p)) { res.set(p.cle, { piece: p.cle, ligne: null, regle: null, raison: 'montant ou date manquant' }); continue; }
    const auMontant = ls.filter((l) => l.montant === -p.montant && dansFenetre(l, p.date, p.date));
    const mots = motsDuVendeur(p.vendeur);
    const duVendeur = auMontant.filter((l) => vendeurDans(mots, l.libelle));
    const libres = duVendeur.filter((l) => !prises.has(l.id));
    if (libres.length) {
      const l = premiere(libres, String(p.date));
      prises.add(l.id);
      res.set(p.cle, { piece: p.cle, ligne: l.id, regle: libres.length === 1 ? 'unique' : 'abonnement', raison: null });
      continue;
    }
    const raison = !auMontant.length ? 'aucune ligne au montant dans la fenêtre de dates'
      : !mots.length ? 'vendeur sans mot utilisable (3 lettres ou plus)'
        : !duVendeur.length ? 'vendeur absent du libellé des lignes au montant'
          : 'lignes du vendeur au montant déjà prises par d’autres pièces';
    res.set(p.cle, { piece: p.cle, ligne: null, regle: null, raison });
  }
  return pieces.map((p) => /** @type {any} */ (res.get(p.cle)));
}
