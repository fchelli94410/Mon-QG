// Lot FCI-164-controle-1 (29/12/2026, fiche docs/lancements/LOT-FCI-164-controle-1.json, avis avant code « pro ») : contrôle du restant dû
// des emprunts d'une société, rangé dans controles.emprunts du jeu « journal-<société> » (lu par le fil Sécurité dans
// compta/preuves/valider-annee.js › controlesSociete : lire version et statut seulement).
// Pour chaque compte 16 de la balance hors dépôts reçus 165 (même motif que controlesSociete), et chaque compte du réglage même absent de la
// balance (solde 0) : solde créditeur au 31/12 comparé, au centime, à la somme des capitaux restant dus LUS sur les tableaux des prêts
// déclarés pour ce compte (config/journal-entites.json › entites.<E>.emprunts [{ pret, compte, entree }], lien écrit, jamais déduit).
// Tableau : lecture rendue par api/_compta_faits_documents.js › annuelsControles (faits déjà rangés, un seul document contrôlé de
// l'exercice), jamais relue ici ; montant lu, jamais recalculé (règle 6 du plan).
// Statuts : egal ; ecart ; tableau-non-lu (avec la raison). Statut global : egal seulement si chaque compte 16 hors 165 de la balance a son
// entrée et que chaque entrée est egal, sans refus du réglage ; sinon non-egal. Lecture seule : aucun statut, montant ni écriture changé.
// Fonctions pures.
//
// Règle du restant au 31/12 : même règle et mêmes refus que compta/preuves/prets-bilan.js › lireCapitalRestant (LMNP, qui lit un texte et
// non des faits : pas de mise en commun, voir le renvoi dans ce fichier-là ; concordance testée par tests/fci-164-controle.test.js, 164-M1).
// Déblocage : sans objet ici. Le lecteur tableau-pret-ca (compta/faits/tableau-pret.js) ne range aucun déblocage, et un tableau à plusieurs
// déblocages n'est pas lu par ce lecteur (rangs 1..n consécutifs et dernier restant 0 exigés) : le refus « déblocage après l'échéance
// retenue » de lireCapitalRestant ne peut pas se présenter.

export const VERSION_RESTANT_DU = 'restant-du-entite-1';
/** compte d'emprunt contrôlé : 16 hors dépôts reçus 165 (même motif que valider-annee.js › controlesSociete) */
const EMPRUNT = /^16(?!5)/;
/** intérêts courus (1688) : pas un capital restant dû */
const COURUS = /^1688/;
const DATE = /^\d{4}-\d\d-\d\d$/;
/** preuve d'une ligne reliée à une échéance d'un tableau (banque-entite.js, famille 1 : « <clé du fait>:capital <doc> ») ; lue, jamais écrite */
const RELIEE_TABLEAU = /(?:^|\s)fait:tableau-pret:/;
export const RAISONS = {
  sansPret: 'aucun prêt déclaré pour ce compte (config/journal-entites.json › emprunts)',
  courus: 'intérêts courus : pas un capital restant dû',
  nonRange: 'tableau de l\'exercice non rangé ou non contrôlé (aucun ou plusieurs documents contrôlés de l\'exercice)',
  autreTableau: 'ligne du compte reliée à un autre tableau que celui du réglage',
  reglage: 'réglage des emprunts illisible pour ce compte',
  solde: 'solde du compte illisible (centimes entiers attendus)'
};

/**
 * Capital restant dû au 31/12 lu sur les échéances d'un tableau : dernière échéance datée de l'exercice ou d'avant, à condition que le
 * tableau continue après le 31/12 ou que ce restant soit nul (prêt soldé). Refus (mêmes textes que lireCapitalRestant) : aucune échéance
 * ≤ 31/12 ; tableau arrêté avant le 31/12 avec un restant ≠ 0 ; échéance retenue = 1re du tableau (restant non contrôlé par la chaîne) ;
 * en plus, sur des faits : date manquante ou en double, restant non entier ou négatif.
 * @param {any} echeances lectureTableau(...).echeances @param {number} an
 * @returns {{ ok: true, crd: number, date: string } | { ok: false, raison: string }}
 */
export function restantAu31(echeances, an) {
  if (!Array.isArray(echeances) || !echeances.length) return { ok: false, raison: 'aucune échéance lue sur le tableau' };
  if (echeances.some((x) => !x || typeof x.date !== 'string' || !DATE.test(x.date))) return { ok: false, raison: 'date d’échéance absente ou illisible' };
  if (echeances.some((x) => !Number.isSafeInteger(x.crd) || x.crd < 0)) return { ok: false, raison: 'capital restant dû non entier ou négatif' };
  if (new Set(echeances.map((x) => x.date)).size !== echeances.length) return { ok: false, raison: 'deux échéances à la même date' };
  const tri = [...echeances].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const fin = `${an}-12-31`, avant = tri.filter((x) => x.date <= fin), apres = tri.filter((x) => x.date > fin);
  if (!avant.length) return { ok: false, raison: 'aucune échéance de l’exercice ou d’avant sur le tableau' };
  const der = avant[avant.length - 1];
  if (!apres.length && der.crd !== 0) return { ok: false, raison: 'tableau arrêté avant la fin de l’exercice (aucune échéance après le 31/12)' };
  // le lecteur tableau-pret-ca n'imprime aucun déblocage : la 1re échéance n'est jamais enchaînée à un restant d'avant
  if (avant.length === 1) return { ok: false, raison: 'aucune échéance avant celle retenue : restant non contrôlable' };
  return { ok: true, crd: der.crd, date: der.date };
}

/** chaîne non vide @param {any} x */
const mot = (x) => typeof x === 'string' && x.trim() !== '';
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Contrôle du restant dû des emprunts d'une société. null quand il n'y a rien à contrôler : aucun compte 16 hors 165 dans la balance et
 * aucun prêt au réglage (Chelsy : champ absent, jeu inchangé).
 * @param {{ an: number, balance: Record<string, any>, ecritures?: any[], reglage?: any, emprunts?: { prets: string[], tableaux: { id: string, couverture: string, jeu?: string | null, doc: string | null, lecture: any }[] } }} e
 *   balance : j.balance du journal (solde = débit − crédit, centimes) ; ecritures : écritures du journal (preuves des lignes du compte) ;
 *   reglage : config › entites.<E>.emprunts ; emprunts : prêts du classement de l'entité (config/classement-entites.json › prets) et
 *   tableaux rendus par annuelsControles avec la couverture de leur entrée (api/_compta_journal_entite.js › empruntsLus)
 * @returns {null | { version: string, statut: 'egal' | 'non-egal', refus: string[], comptes: any[] }}
 */
export function controleEmprunts({ an, balance, ecritures = [], reglage, emprunts }) {
  const bal = balance && typeof balance === 'object' ? balance : {};
  const deBalance = Object.keys(bal).filter((c) => EMPRUNT.test(c));
  const liste = reglage === undefined || reglage === null ? [] : reglage;
  if (!deBalance.length && Array.isArray(liste) && !liste.length) return null;
  /** @type {string[]} */ const refus = [];
  /** @type {Map<string, any[]>} */ const parCompte = new Map();
  /** @type {Set<string>} */ const comptesRefuses = new Set();
  const prets = new Set(emprunts && Array.isArray(emprunts.prets) ? emprunts.prets : []);
  const tableaux = emprunts && Array.isArray(emprunts.tableaux) ? emprunts.tableaux : [];
  if (!Array.isArray(liste)) refus.push('réglage des emprunts illisible (liste attendue)');
  else {
    /** @type {Set<string>} */ const vus = new Set();
    for (const [i, r] of liste.entries()) {
      if (!r || !mot(r.pret) || !mot(r.compte) || !mot(r.entree)) { refus.push(`emprunt ${i + 1} : réglage illisible (pret, compte et entree attendus)`); if (r && mot(r.compte)) comptesRefuses.add(r.compte); continue; }
      const dire = (/** @type {string} */ t) => { refus.push(`emprunt ${i + 1} (${r.pret}) : ${t}`); comptesRefuses.add(r.compte); };
      if (vus.has(r.pret)) { dire('prêt en double dans le réglage'); continue; }
      vus.add(r.pret);
      if (!prets.has(r.pret)) { dire('prêt inconnu du classement de l\'entité (config/classement-entites.json › prets)'); continue; }
      if (!EMPRUNT.test(r.compte) || COURUS.test(r.compte)) { dire('compte d\'emprunt 16 attendu (hors dépôts reçus 165 et intérêts courus 1688)'); continue; }
      const t = tableaux.find((x) => x && x.id === r.entree);
      if (!t || t.couverture !== 'contrat') { dire('entrée de documents d\'un tableau à couverture contrat attendue'); continue; }
      parCompte.set(r.compte, [...(parCompte.get(r.compte) || []), { r, t }]);
    }
  }
  const comptes = [...new Set([...deBalance, ...parCompte.keys(), ...[...comptesRefuses].filter((c) => EMPRUNT.test(c))])].sort(parTexte).map((compte) => {
    const s = bal[compte] ? bal[compte].solde : 0;
    const solde = Number.isSafeInteger(s) ? -s || 0 : null; // solde créditeur positif ; jamais -0
    const nonLu = (/** @type {string} */ raison, /** @type {any[]} */ pl = []) => ({ compte, solde, restant_du: null, ecart: null, statut: 'tableau-non-lu', raison, prets: pl });
    if (COURUS.test(compte)) return nonLu(RAISONS.courus);
    if (comptesRefuses.has(compte)) return nonLu(RAISONS.reglage);
    const ps = parCompte.get(compte) || [];
    if (!ps.length) return nonLu(RAISONS.sansPret);
    const lus = ps.map(({ r, t }) => {
      const base = { pret: r.pret, entree: r.entree, doc: t.doc || null };
      if (!t.doc || !t.lecture) return { ...base, date: null, restant_du: null, raison: RAISONS.nonRange };
      const x = restantAu31(t.lecture.echeances, an);
      return x.ok ? { ...base, date: x.date, restant_du: x.crd, raison: null } : { ...base, date: null, restant_du: null, raison: x.raison };
    });
    const pl = lus.map(({ raison: _r, ...p }) => p);
    const ko = lus.find((p) => p.raison);
    if (ko) return nonLu(`${ko.pret} : ${ko.raison}`, pl);
    if (solde === null) return nonLu(RAISONS.solde, pl);
    // lignes du compte reliées à un tableau (preuve « fait:tableau-pret:… doc:… ») : chacune doit citer un document retenu pour ce compte
    const docs = new Set(lus.map((p) => p.doc));
    const autre = (Array.isArray(ecritures) ? ecritures : []).filter((x) => x && x.origine !== 'ouverture').flatMap((x) => (Array.isArray(x.lignes) ? x.lignes : []))
      .some((y) => y && y.compte === compte && typeof y.preuve === 'string' && RELIEE_TABLEAU.test(y.preuve) && !y.preuve.split(/\s+/).some((/** @type {string} */ p) => docs.has(p)));
    if (autre) return nonLu(RAISONS.autreTableau, pl);
    const restant = lus.reduce((t, p) => t + /** @type {number} */ (p.restant_du), 0), ecart = solde - restant;
    return { compte, solde, restant_du: restant, ecart, statut: ecart === 0 ? 'egal' : 'ecart', raison: ecart === 0 ? null : 'solde du compte au 31/12 différent du capital restant dû lu sur le tableau', prets: pl };
  });
  const egal = !refus.length && comptes.length > 0 && deBalance.every((c) => comptes.some((x) => x.compte === c)) && comptes.every((x) => x.statut === 'egal');
  return { version: VERSION_RESTANT_DU, statut: egal ? 'egal' : 'non-egal', refus, comptes };
}
