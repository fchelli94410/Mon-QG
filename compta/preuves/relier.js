// Étape 5 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md, règles 2, 6, 11) : relier chaque ligne de banque « pièce
// attendue » à la pièce rangée par Franck dans OneDrive (LMNP<aa>/<bien>), par programme, sans IA : la pièce doit contenir le
// MONTANT EXACT de la ligne dans son texte, et la date de la ligne doit tomber dans la fenêtre tirée du nom de la pièce
// (« AAAA-MM - … » : du 1er du mois − 45 jours à la fin du mois + 62 jours ; « AAAA - … » : l'année et janvier suivant),
// ET un 2e indice : un mot du libellé de banque (marchand, bénéficiaire) écrit dans la pièce. Montant seul = « candidat », jamais relié
// (un montant rond se retrouve dans des pièces sans rapport, mesuré le 20/12/2026).
// Une seule pièce = reliée ; plusieurs du même dossier = bien sûr (dossier), pièce non choisie (« plusieurs »). Plusieurs dossiers = ambiguë.
// Aucune = sans pièce. Le signe n'est pas lu sur la pièce (facture ou avoir) : relevé de mesure, pas encore un juge. Rien n'est deviné. Aucune donnée ici (dépôt public).

// relier-3 : une pièce peut réunir plusieurs factures d'un même paiement (ex. récapitulatif rangé l'année suivante) : chaque
// « total à payer » est rattaché à la dernière référence de paiement et à la dernière date lues avant lui (motifs dans
// config/intermediaires.json › piecesBiens.paiements) ; une facture et la somme des factures d'une même référence deviennent
// des montants datés par le texte (de la 1re date − 15 jours à la dernière + 30 jours), en plus de la fenêtre du nom.
// relier-4 : la part d'un paiement dont les factures portent un en-tête « hors bien » (société, autre activité : motifs
// `entetesHorsBien`) est lue facture par facture (règle du cabinet relevée sur 50 factures Amazon 2025, 49/50 : seules les
// factures à l'en-tête du particulier sont en charge du bien).
// relier-5 (lot A-3b-2) : une pièce PDF rangée hors du motif des noms (« au nom non daté ») est reliée SEULEMENT par une facture
// (ou une somme de factures d'une même référence) datée dans son texte, avec un mot entier du libellé, jamais par la fenêtre de son nom.
// relier-6 (relecture du lot A-3b-2) : cette règle ne vaut que pour un PDF qui ne contient qu'UNE facture lue (sinon « à prouver »,
// recueil-non-decoupe : le mot pourrait venir d'une autre facture) ; toutes les dates distinctes lues dans ce PDF doivent mettre la
// ligne dans leur fenêtre −15/+30 jours (sinon dates-facture-hors-fenetre : échéance, impression…) ; une même pièce pour plusieurs
// lignes de banque : toutes « à prouver » (piece-plusieurs-lignes) ; le filtre « mot trop courant » compte toutes les pièces lues.
export const VERSION_RELIER = 'relier-6';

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

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const DATE_TEXTE = new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${MOIS.join('|')})\\s+(\\d{4})\\b|\\b(\\d{2})([/.])(\\d{2})\\5(\\d{4})\\b(?![-_./]\\d)`, 'g');
const MARGE_AVANT = 15, MARGE_APRES = 30;

/** dates écrites dans un texte (« 14 juillet 2025 », « 14/07/2025 », « 14.07.2025 »), avec leur position ; une date impossible est ignorée */
export function datesDuTexte(/** @type {string} */ texte) {
  /** @type {{ pos: number, iso: string }[]} */ const r = [];
  for (const m of sansAccent(texte).matchAll(DATE_TEXTE)) {
    const [j, mo, a] = m[1] ? [Number(m[1]), MOIS.indexOf(m[2]) + 1, Number(m[3])] : [Number(m[4]), Number(m[6]), Number(m[7])];
    const d = new Date(Date.UTC(a, mo - 1, j));
    if (mo < 1 || mo > 12 || d.getUTCDate() !== j) continue;
    r.push({ pos: m.index ?? 0, iso: jour(d) });
  }
  return r;
}

/**
 * Factures d'un même paiement dans le texte d'une pièce. Chaque total (motif `total`, 1er groupe = montant) est rattaché à la
 * dernière référence (motif `reference`, 1er groupe) et à la dernière date lues avant lui. Sans motifs ou sans total : [].
 * @param {string} texte @param {{ total?: string, reference?: string, finEntete?: string, colonneEntete?: number, entetesHorsBien?: string[] } | undefined} motifs
 * @returns {{ montant: number, debut: string, fin: string, par: string, hors: number | null }[]} chaque facture datée (hors : centimes des factures à en-tête hors bien, null si l'en-tête n'est pas lu), puis chaque somme par référence (2 factures et plus)
 */
export function paiementsDuTexte(texte, motifs) {
  if (!motifs?.total || !motifs?.reference) return [];
  // un seul texte (accents composés, NFC) pour les dates, les références et les totaux : positions comparables
  const t = String(texte || '').normalize('NFC');
  const refs = [...t.matchAll(new RegExp(motifs.reference, 'gi'))].map((m) => ({ pos: m.index ?? 0, ref: m[1] }));
  const dates = datesDuTexte(t);
  /** @type {Map<string, { montant: number, dates: string[], n: number }>} */ const parRef = new Map();
  /** @type {{ montant: number, debut: string, fin: string, par: string, hors: number | null }[]} */ const r = [];
  const vus = new Set();
  // en-têtes : sur chaque page qui contient le motif `finEntete`, la colonne de gauche (`colonneEntete` caractères) avant lui ;
  // une facture est « hors bien » si l'en-tête qui la précède contient un des motifs `entetesHorsBien` (relier-4)
  /** @type {{ debut: number, fin: number, hors: boolean }[]} */ const entetes = [];
  if (motifs.finEntete && Number.isInteger(motifs.colonneEntete) && Array.isArray(motifs.entetesHorsBien)) {
    const hors = motifs.entetesHorsBien.map((x) => new RegExp(x, 'i'));
    let debut = 0;
    for (const page of t.split('\f')) {
      const i = page.indexOf(motifs.finEntete);
      if (i >= 0) {
        const gauche = page.slice(0, i).split('\n').map((l) => l.slice(0, motifs.colonneEntete)).join(' ');
        entetes.push({ debut, fin: debut + page.length, hors: hors.some((h) => h.test(gauche)) });
      }
      debut += page.length + 1;
    }
  }
  /** @type {Map<string, number>} */ const horsParRef = new Map();
  for (const m of t.matchAll(new RegExp(motifs.total, 'gi'))) {
    const pos = m.index ?? 0;
    const v = [...montantsDuTexte(m[1])][0];
    const d = dates.filter((x) => x.pos < pos).pop();
    if (v === undefined || !d) continue;
    const ref = refs.filter((x) => x.pos < pos).pop();
    // un même total écrit deux fois dans une facture (même date et même référence lues avant lui) n'est compté qu'une fois
    const bloc = `${d.pos}|${ref ? ref.pos : ''}|${v}`;
    if (vus.has(bloc)) continue;
    vus.add(bloc);
    // en-tête de la MÊME page seulement (une page sans en-tête lisible : part inconnue, jamais celle d'une autre page)
    const e = entetes.find((x) => pos >= x.debut && pos <= x.fin);
    const hors = e ? (e.hors ? v : 0) : null;
    r.push({ montant: v, debut: decaler(d.iso, -MARGE_AVANT), fin: decaler(d.iso, MARGE_APRES), par: 'facture', hors });
    if (!ref) continue;
    horsParRef.set(ref.ref, hors === null || horsParRef.get(ref.ref) === null ? null : (horsParRef.get(ref.ref) || 0) + hors);
    const g = parRef.get(ref.ref) || { montant: 0, dates: [], n: 0 };
    g.montant += v; g.dates.push(d.iso); g.n++;
    parRef.set(ref.ref, g);
  }
  for (const [k, g] of parRef) {
    if (g.n < 2) continue;
    const ds = [...g.dates].sort();
    r.push({ montant: g.montant, debut: decaler(ds[0], -MARGE_AVANT), fin: decaler(ds[ds.length - 1], MARGE_APRES), par: 'somme', hors: horsParRef.get(k) ?? null });
  }
  return r;
}

/**
 * @param {{ id: string, date: string, montant: number, libelle: string }[]} lignes lignes « pièce attendue » (centimes signés, libellé de banque)
 * @param {{ dossier: string, nom: string, id: string, texte: string }[]} pieces pièces rangées avec leur texte
 * @param {{ total?: string, reference?: string }} [motifsPaiement] factures d'un même paiement (relier-3)
 * @param {{ dossier: string, nom: string, id: string, texte: string }[]} [horsNom] PDF rangés au nom non daté (relier-5) : reliés
 *   seulement par leurs factures datées dans le texte (jamais par la fenêtre du nom)
 */
export function relierPieces(lignes, pieces, motifsPaiement, horsNom = []) {
  const lire = (/** @type {any} */ p, /** @type {boolean} */ hn) => ({ ...p, fenetre: hn ? null : fenetreDuNom(p.nom), montants: montantsDuTexte(p.texte), mots: motsDuTexte(p.texte), vide: !String(p.texte || '').trim(), paiements: paiementsDuTexte(p.texte, motifsPaiement), ...(hn ? { horsNom: true } : {}) });
  const datees = pieces.map((p) => lire(p, false));
  const lues = [...datees, ...horsNom.map((p) => lire(p, true))];
  // mots trop courants : comptés sur TOUTES les pièces lues, datées et au nom non daté (relier-6)
  /** @type {Record<string, number>} */ const freq = {};
  for (const p of lues) for (const m of p.mots) freq[m] = (freq[m] || 0) + 1;
  const tropCourant = (/** @type {string} */ m) => lues.length >= 3 && (freq[m] || 0) > lues.length * PART_MOT_TROP_COURANT;
  /** @type {any[]} */ const reliees = [], ambigues = [], sansPiece = [], candidats = [], aProuver = [];
  for (const l of lignes) {
    const v = Math.abs(l.montant);
    const parNom = (/** @type {any} */ p) => p.fenetre && l.date >= p.fenetre.debut && l.date <= p.fenetre.fin && p.montants.has(v);
    const parPaiement = (/** @type {any} */ p) => {
      const ps = p.paiements.filter((/** @type {any} */ x) => x.montant === v && l.date >= x.debut && l.date <= x.fin);
      if (!ps.length) return undefined;
      // plusieurs factures ou paiements au même montant : la part hors bien n'est retenue que s'ils disent tous la même
      return { par: ps[0].par, hors: ps.every((/** @type {any} */ x) => x.hors === ps[0].hors) ? ps[0].hors : null };
    };
    const parMontant = lues.filter((p) => parNom(p) || parPaiement(p));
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
    else {
      const pp = cands.length === 1 ? parPaiement(cands[0]) : undefined;
      // relier-6 : pièce au nom non daté, une seule facture lue, toutes ses dates autour de la ligne ; sinon « à prouver »
      if (cands.length === 1 && cands[0].horsNom) {
        const c = cands[0];
        const raison = c.paiements.filter((/** @type {any} */ x) => x.par === 'facture').length !== 1 ? 'recueil-non-decoupe'
          : [...new Set(datesDuTexte(String(c.texte || '').normalize('NFC')).map((d) => d.iso))].some((d) => l.date < decaler(d, -MARGE_AVANT) || l.date > decaler(d, MARGE_APRES)) ? 'dates-facture-hors-fenetre' : null;
        if (raison) { aProuver.push({ ligne: l.id, dossier: dossiers[0], piece: c.id, raison }); continue; }
      }
      // part « hors bien » lue sur les en-têtes des factures du paiement (null : non lue)
      reliees.push({ ligne: l.id, dossier: dossiers[0], piece: cands.length === 1 ? cands[0].id : null, plusieurs: cands.length > 1, par: cands.length === 1 ? (parNom(cands[0]) ? 'nom' : pp?.par) : null, hors: pp ? pp.hors : null, ...(cands.length === 1 && cands[0].horsNom ? { horsNom: true } : {}) });
    }
  }
  // relier-6 : une pièce au nom non daté reliée à plusieurs lignes de banque : aucune n'est choisie
  /** @type {Record<string, number>} */ const parPiece = {};
  for (const x of reliees) if (x.horsNom) parPiece[x.piece] = (parPiece[x.piece] || 0) + 1;
  for (let i = reliees.length - 1; i >= 0; i--) {
    const x = reliees[i];
    if (x.horsNom && parPiece[x.piece] > 1) { reliees.splice(i, 1); aProuver.push({ ligne: x.ligne, dossier: x.dossier, piece: x.piece, raison: 'piece-plusieurs-lignes' }); }
  }
  return { reliees, ambigues, candidats, sansPiece, aProuver, sansTexte: datees.filter((p) => p.vide).length, sansDate: datees.filter((p) => !p.fenetre).length, aPaiements: datees.filter((p) => p.paiements.length).length, horsNomReliees: reliees.filter((x) => x.horsNom).length };
}

/**
 * Juge de l'étape 5 (lot A-3b-2 : deux états seulement, ids de config/pieces-juge.json) : un verdict par ligne « pièce ».
 *   reliee   + regle  : une seule pièce d'un seul bien, par une règle de lien écrite (regles) ; part hors bien lue quand le lien vient
 *                       des factures datées ; bien sans quote-part à prouver
 *   aProuver + raison : tout le reste, raison de la liste fermée (raisons) ; « aucune-piece » (prudence : non déductible) seulement si
 *                       toutes les pièces rangées ont été lues, sans page jugée blanche, et la fouille des mails finie sans le montant
 * @param {{ id: string }[]} lignes @param {any} r résultat de relierPieces
 * dossiersComplets : vrai seulement si toutes les pièces rangées des biens ont été lues (aucune injoignable, scan sans texte, sans
 * date dans le nom, dossier en erreur). pagesBlanches : pièces rangées à page jugée blanche par l'OCR (une page blanche n'est pas
 * une page lue : absence non prouvée). presents : lignes dont le montant est écrit dans une pièce rangée au nom non daté.
 * juge : config/pieces-juge.json (sinon horsRegle = null). r null (liste des pièces indisponible) : chaque ligne « à prouver »,
 * raison liste-pieces-indisponible (jamais un état manquant).
 * @param {{ mails?: Map<string, { complet: boolean, avecMontant: number }>, quotePartAProuver?: string[], dossiersComplets?: boolean, presents?: Set<string>, pagesBlanches?: number, juge?: any }} [o]
 */
export function jugerPieces(lignes, r, { mails, quotePartAProuver = [], dossiersComplets = false, presents = new Set(), pagesBlanches = 0, juge } = {}) {
  /** @type {Map<string, { verdict: string, regle?: string, raison?: string, prudence?: string }>} */ const v = new Map();
  const aProuver = (/** @type {string} */ raison) => ({ verdict: 'aProuver', raison });
  if (!r) {
    const verdicts = lignes.map((l) => ({ ligne: l.id, ...aProuver('liste-pieces-indisponible') }));
    return { verdicts, compte: { reliee: 0, aProuver: verdicts.length }, horsRegle: juge ? controlerJuge(verdicts, juge) : null };
  }
  for (const x of r.reliees) {
    const raison = x.plusieurs ? 'plusieurs-pieces'
      : (x.par === 'facture' || x.par === 'somme') && x.hors === null ? 'part-hors-bien-non-lue'
        : quotePartAProuver.includes(x.dossier) ? 'quote-part' : null;
    const regle = x.horsNom ? 'facture-datee-nom-non-date' : x.par === 'nom' ? 'piece-nom-mot' : x.par === 'facture' ? 'facture-datee-mot' : x.par === 'somme' ? 'somme-factures-mot' : null;
    v.set(x.ligne, raison ? aProuver(raison) : regle ? { verdict: 'reliee', regle } : aProuver('non-rapprochee'));
  }
  for (const x of r.ambigues) v.set(x.ligne, aProuver('plusieurs-biens'));
  for (const x of r.candidats) v.set(x.ligne, aProuver('montant-seul'));
  // relier-6 : refus de la règle « facture-datee-nom-non-date », raison écrite par relierPieces
  for (const x of r.aProuver || []) v.set(x.ligne, aProuver(x.raison));
  for (const x of r.sansPiece) {
    const m = mails ? mails.get(x.ligne) : undefined;
    v.set(x.ligne, presents.has(x.ligne) ? aProuver('nom-non-date')
      : !dossiersComplets ? aProuver('pieces-non-toutes-lues')
        : pagesBlanches > 0 ? aProuver('pages-blanches')
          : !m ? aProuver('mails-non-fouilles')
            : m.avecMontant > 0 ? aProuver('montant-dans-un-mail')
              : !m.complet ? aProuver('mails-non-finis') : { verdict: 'aProuver', raison: 'aucune-piece', prudence: 'non-deductible' });
  }
  const verdicts = lignes.map((l) => ({ ligne: l.id, ...(v.get(l.id) || aProuver('non-rapprochee')) }));
  /** @type {Record<string, number>} */ const compte = { reliee: 0, aProuver: 0 };
  for (const x of verdicts) compte[x.verdict] = (compte[x.verdict] || 0) + 1;
  return { verdicts, compte, horsRegle: juge ? controlerJuge(verdicts, juge) : null };
}

/**
 * Test bloquant « 0 ligne classée hors règle » (lot A-3b-2) : lignes dont le verdict n'est ni « reliee » avec une règle de la liste,
 * ni « aProuver » avec une raison de la liste fermée. Sans liste lue : toutes (jamais « tout va bien » par défaut).
 * @param {{ ligne: string, verdict: string, regle?: string, raison?: string }[]} verdicts @param {any} juge config/pieces-juge.json
 */
export function controlerJuge(verdicts, juge) {
  const regles = new Set((Array.isArray(juge?.regles) ? juge.regles : []).map((/** @type {any} */ x) => x.id));
  const raisons = new Set((Array.isArray(juge?.raisons) ? juge.raisons : []).map((/** @type {any} */ x) => x.id));
  return verdicts.filter((x) => !(x.verdict === 'reliee' ? regles.has(String(x.regle)) && !x.raison : x.verdict === 'aProuver' && raisons.has(String(x.raison)) && !x.regle))
    .map((x) => ({ ligne: x.ligne, verdict: x.verdict, ...(x.regle ? { regle: x.regle } : {}), ...(x.raison ? { raison: x.raison } : {}) }));
}

const lettresDe = (/** @type {string} */ t) => (String(t || '').match(/[A-Za-zÀ-ÿ]/g) || []).length;
/**
 * Pages d'une pièce sans vrai texte (moins de 40 lettres : scan, ou couche de texte réduite à un code-barres) relues par OCR,
 * page par page : chaque page relue REMPLACE sa page (jamais une 2e copie d'une page déjà lue, qui doublerait ses factures).
 * Au plus `max` pages relues ; une page qui reste sans vrai texte est « non lue ».
 * Lot A-3b-1 : ocr(i) peut rendre { texte, vierge, complete } (compta/preuves/ocr-page.js › jugerPage) : une page blanche est comptée
 * dans `vierges` (rien à lire), une page courte dont toute l'encre est dans des mots lus est « relue » ; un simple texte est jugé comme avant.
 * @param {string} texte texte du PDF, pages séparées par '\f' @param {number|null} nPages nombre de pages (pdfinfo)
 * @param {(i: number) => string | { texte: string, vierge?: boolean, complete?: boolean }} ocr texte OCR de la page i (0 = 1re) @param {number} [max]
 * @returns {{ texte: string, relues: number, nonLues: number, vierges: number }}
 */
export function relireParOcr(texte, nPages, ocr, max = 3) {
  const pages = String(texte || '').split('\f');
  if (pages.length > 1 && !pages[pages.length - 1].trim()) pages.pop(); // '\f' final de pdftotext
  if (Number.isInteger(nPages) && /** @type {number} */ (nPages) > pages.length) while (pages.length < /** @type {number} */ (nPages)) pages.push('');
  let relues = 0, nonLues = 0, essais = 0, vierges = 0;
  for (let i = 0; i < pages.length; i++) {
    if (lettresDe(pages[i]) >= 40) continue;
    if (essais >= max) { nonLues++; continue; }
    essais++;
    const o = ocr(i);
    const r = o && typeof o === 'object' ? o : { texte: String(o || '') };
    const t = String(r.texte || '');
    if (lettresDe(t) >= 40 || (r.complete === true && lettresDe(t) > 0)) { pages[i] = t; relues++; } else if (r.vierge === true) { pages[i] = ''; vierges++; } else nonLues++;
  }
  if (nPages === null && !lettresDe(pages.join(''))) nonLues = Math.max(nonLues, 1); // nombre de pages inconnu et rien lu
  return { texte: pages.join('\f'), relues, nonLues, vierges };
}

/**
 * Fichier rangé hors du motif des noms : hors de l'année jugée seulement si (1) son nom COMMENCE par une date au mois ou au jour
 * suivie de « - » (« AAAA-MM - objet », comme le motif des pièces), (2) cette date est APRÈS l'année jugée et son 1er trimestre suivant,
 * (3) aucune autre année écrite dans le nom (même collée à des lettres ou des chiffres) ne touche cette fenêtre, et (4) le nom ne dit
 * pas une période ou un export (« toutes dates », « historique », « export », « au », « exercice »…), où la date du nom n'est pas
 * celle de la pièce. Sinon le fichier doit être lu (règle 2 : dans le doute, lu).
 */
export function horsAnneeParNom(/** @type {string} */ nom, /** @type {number} */ an) {
  const debutA = `${an}-01-01`, finA = `${an + 1}-03-31`;
  const n = String(nom || '');
  const tete = /^((?:19|20)\d{2})-(\d{2})(?:-(\d{2}))? - /.exec(n);
  if (!tete || +tete[2] < 1 || +tete[2] > 12) return false;
  if (/toutes?\s+(?:les\s+)?dates|historique|export|cumul|capture|depuis|exercice|p[ée]riode|revenus?|versements?|[àa]\s+classer|identifier|image\s?\d|\bau\b|\bdu\b|[àa]\s+venir/i.test(sansAccent(n).replace(/[_-]/g, ' '))) return false;
  const [d, f] = tete[3] ? [`${tete[1]}-${tete[2]}-${tete[3]}`, `${tete[1]}-${tete[2]}-${tete[3]}`] : [`${tete[1]}-${tete[2]}-01`, `${tete[1]}-${tete[2]}-31`];
  // seule une date APRÈS la fenêtre écarte : un document plus ancien (contrat, offre, dossier d'achat) peut porter 2025
  void f;
  if (!(d > finA)) return false;
  // toute autre année du nom (collée ou non) qui touche la fenêtre : le fichier est lu
  for (const m of n.slice(tete[0].length).matchAll(/(?:19|20)\d{2}/g)) if (`${m[0]}-12-31` >= debutA && `${m[0]}-01-01` <= finA) return false;
  return true;
}

/** un fichier rangé dans le dossier de l'année jugée (LMNP<aa>) n'est jamais hors de l'année par son nom */
export const horsAnneeFichier = (/** @type {{ nom: string, lmnp?: number }} */ x, /** @type {number} */ an) => x.lmnp !== an && horsAnneeParNom(x.nom, an);

/**
 * Texte d'un export (csv, txt) : UTF-8, ou UTF-16 marqué (BOM) ; null si illisible (octets nuls sans marque) : le fichier est
 * alors « non lu ».
 */
export function texteDExport(/** @type {Buffer} */ o) {
  if (o[0] === 0xff && o[1] === 0xfe) return o.subarray(2).toString('utf16le');
  if (o[0] === 0xfe && o[1] === 0xff) return Buffer.from(o.subarray(2)).swap16().toString('utf16le');
  if (o.includes(0)) return null;
  return o.toString('utf8');
}
/** montants d'un export (csv, txt) : en plus des montants à 2 décimales, nombres entiers ou à 1 décimale (« 45 », « 45.5 ») */
export function montantsDExport(/** @type {string} */ t) {
  const s = montantsDuTexte(t);
  for (const m of String(t || '').matchAll(/(?<![\d.,])(\d{1,7})(?:[.,](\d))?(?![\d]|[.,]\d)/g)) s.add(Number(m[1]) * 100 + (m[2] ? Number(m[2]) * 10 : 0));
  return s;
}
