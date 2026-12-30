// Lots factures-etat-1 et 2 (28/12/2026), étape 77 : état de chaque facture des locations meublées datée de l'année : payée, payée l'année
// suivante, non payée, à prouver (chaque ligne à prouver nomme le papier qui manque). Lit les pièces rangées dans la base de l'année ET dans celle de l'année suivante (une facture de décembre
// rangée en janvier est vue), et les liens déjà faits (joindre.js, gerants.js, pieces-reportees.js).
// Un lien absent est complété ici pour cette liste seule quand un seul débit, dans toutes les lignes lues, porte le montant et le nom entier.
// « non payée » = aucun débit possible sur les comptes lus, relevés lus au-delà du délai ; tout doute donne « à prouver » avec sa raison.
// Aucune écriture comptable : la dette au 401 a son propre calcul (dettes-cloture.js). Fonctions pures, sans réseau.
import { APRES_J, PRELEVE_APRES_J, delaiDuVendeur, libellesVendeurs, motsDeBanque, net, paiementsGroupes, vendeurDans } from './joindre.js';
import { CFG_RECUL, destinataire, prouveurDeNom, tousDans } from './dettes-cloture.js';
import { pieceLueOcr, pieceVerifiee } from './piece-verifiee.js';
import { RAISONS } from './raisons.js';

export const VERSION_FACTURES_ETAT = 'factures-etat-3';
export const ETATS = ['payee', 'payee-ensuite', 'non-payee', 'a-prouver'];
/** papiers qui demandent un paiement à un fournisseur ; les autres sont comptés à part */
export const TYPES_LISTES = ['facture', 'appel-fonds'];
/** un paiement peut précéder la facture (commande, acompte) de ce nombre de jours */
export const AVANT_FACTURE_J = 60;
/** un compte sans aucune ligne pendant plus de jours que cela : relevé peut-être absent */
export const TROU_J = 31;

/** @typedef {{ cle: string, vendeur: string|null, type: string, date: string|null, montant: number|null, etat: string, code: string, raison: string, papier?: string, cles: string[], montant_sur: boolean, paiement?: any, remboursement?: any, piece_citee?: string }} Etat */

const LISIBLE = 'facture lisible (date, montant et numéro)', COMMANDE = 'détail de la commande : numéro, date et moyen de paiement', GERANT = 'compte rendu du gérant qui montre la dépense', SUITE = 'relevés de banque manquants, jusqu’à la fin du délai de paiement', GENERAL = 'preuve du paiement de cette facture';
/** papier qui manque, par code d'une ligne « à prouver » ; tout autre code a le papier général */
const PAPIERS = /** @type {Record<string, string>} */ ({
  'montant-a-verifier': 'facture lisible et relevé du compte qui l’a payée', 'montant-non-lu': LISIBLE, 'date-non-lue': LISIBLE, 'vendeur-illisible': LISIBLE, 'copies-differentes': LISIBLE, 'doublon-possible': LISIBLE, 'montant-du-groupe': LISIBLE, 'echeance-non-lue': LISIBLE,
  'cheque-au-montant': 'copie du chèque', 'debit-avant-facture': 'preuve de commande ou d’acompte', 'autre-devise': 'relevé qui montre le montant en euros', plateforme: 'relevé des versements de la plateforme qui montre la commission retenue', 'appel-fonds': 'compte individuel de copropriété, tenu par le syndic',
  'gerant-part': GERANT, 'gerant-sans-date': GERANT, 'bien-en-gerance': GERANT, intermediaire: 'compte rendu ou relevé de la conciergerie qui montre la retenue', echeancier: 'échéancier du contrat', 'remboursement-possible': 'avis de rejet ou avoir', 'avoir-possible': 'avoir, avec la facture qu’il corrige',
  'banque-avant-absente': 'relevés de banque de l’année d’avant', 'banque-suivante-absente': SUITE, 'releves-trop-courts': SUITE, 'releves-troues': SUITE, 'lien-ambigu-ref-paiement': COMMANDE, 'lien-ref-paiement-aucune-ligne': COMMANDE,
});
/** lot factures-dites-1 : codes « à prouver » qu'un papier lèvera (liste fermée) ; tout autre code vient du calcul et n'est jamais mis en attente */
const LIENS_DU_CODE = ['ref-paiement-vendeur-non-configure', 'document-sans-demande-de-paiement'];
export const CODES_PAPIER = new Set(['montant-a-verifier', 'montant-non-lu', 'date-non-lue', 'vendeur-illisible', 'copies-differentes', 'doublon-possible', 'montant-du-groupe', 'echeance-non-lue', 'cheque-au-montant', 'debit-avant-facture',
  'debit-au-montant', 'debit-au-vendeur', 'avoir-possible', 'remboursement-possible', 'autre-devise', 'plateforme', 'appel-fonds', 'gerant-part', 'gerant-sans-date', 'bien-en-gerance', 'intermediaire', 'echeancier', 'a-cheval',
  'payee-en-partie', 'paiement-plus-grand', 'plusieurs-paiements', 'dite-reglee', 'releves-trop-courts', 'releves-troues', 'banque-avant-absente', ...Object.keys(RAISONS).filter((c) => !LIENS_DU_CODE.includes(c)).map((c) => `lien-${c}`)]);
/** formes juridiques : seuls mots du nom qui peuvent manquer au libellé */
const FORMES = new Set(['sa', 'sas', 'sasu', 'sarl', 'eurl', 'sci', 'snc', 'ste', 'societe', 'ets', 'etablissements', 'cie', 'compagnie']);
const motsEntiers = (/** @type {any} */ v) => net(v).split(' ').filter((m) => m && !FORMES.has(m));
/** la remarque dit que ce débit n'est pas le paiement de la pièce, ou pas le sien seul */
const CONTREDIT = /\b(?:annul\w*|especes?|cheques?|rembours\w*|avoir|acomptes?|reste|solde)\b/;
const DIT_REMBOURSE = /\b(?:remb|rembt|rembourse(?:ment|e)?|refund|avoir)\b/, DIT_REJET = /\b(?:rejet\w*|rejete\w*|retour\w*|impaye\w*|annul\w*)\b/, PAR_CARTE = /\b(?:carte|cb)\b/;
/** commerçant d'un libellé : sans date, numéro, carte ni mot de remboursement */
const marchand = (/** @type {any} */ l) => net(l).split(' ').filter((m) => !/\d/.test(m) && !DIT_REMBOURSE.test(m) && !['carte', 'cb'].includes(m)).join(' ');

const JOUR = 864e5;
const num = (/** @type {string} */ d) => Date.parse(`${d}T12:00:00Z`) / JOUR;
const dateOk = (/** @type {any} */ d) => /^\d{4}-\d\d-\d\d$/.test(String(d || '')) && Number.isFinite(num(d)) && new Date(num(d) * JOUR).toISOString().slice(0, 10) === d;
const plus = (/** @type {string} */ d, /** @type {number} */ n) => new Date((num(d) + n) * JOUR).toISOString().slice(0, 10);
const annee = (/** @type {string} */ d) => Number(d.slice(0, 4));
const fr = (/** @type {string} */ d) => d.split('-').reverse().join('/');
/** date d'un compte rendu de gérant : un jour, ou un mois seulement @param {any} d */
const dateOuMois = (d) => dateOk(d) || dateOk(`${d}-01`);
const operation = (/** @type {string} */ id) => id.replace(/#\d+$/, '');
/** la remarque lue sur la pièce dit un règlement, ou un montant à payer autre que le total */
const DIT_REGLE = /\b(?:payee?s?|payable|reglee?s?|debitee?s?|encaissee?s?|versements?|prelevements?|remboursements?|carte (?:bancaire|bleue)|cb|tip|paypal|paid|reste du|virements?|cheques?|especes|remboursee?s?|annulee?s?|acquittee?s?|quittance|prelevee?s?|soldee?s?|acompte|paiements?|reglements?|net a (?:payer|prelever)|mensualites?|echeancier)\b/;
/** échéance imprimée, écrite dans la remarque : « échéance 07/03/2031 », « à payer avant le 09/05/2031 » */
const ECHEANCE = /(?:[ée]ch[ée]ance|(?:à payer|payable)(?: avant)?(?: le)?|avant le)\D{0,12}(\d\d)[./](\d\d)[./](\d{4})/gi;
const DIT_ECHEANCE = /[ée]ch[ée]ance|à payer|avant le/i;
/** refus de joindre.js qui laissent la recherche ouverte ; tout autre refus est un doute, donc « à prouver » */
const SANS_PAIEMENT = ['aucune-ligne-au-montant', 'fenetre-au-dela-des-lignes', 'paiement-apres-fin-lignes'];

/** dernier jour où le paiement est attendu @param {any} p */
export function finDuDelai(p) {
  const ds = [...String(p.remarque || '').matchAll(ECHEANCE)].map((m) => `${m[3]}-${m[2]}-${m[1]}`).filter(dateOk);
  return [plus(p.date, APRES_J), ...ds].sort().at(-1);
}

/** pourquoi une pièce n'est pas dans la liste ; null si elle y est @param {number} an @param {any} p */
const motifHors = (an, p) => (!p.domaine ? 'sans-domaine' : p.domaine !== 'lmnp' ? 'privee-ou-societe' : !p.type ? 'sans-type'
  : !TYPES_LISTES.includes(p.type) ? `type-${p.type}` : dateOk(p.date) && annee(p.date) !== an ? 'autre-annee' : null);

/**
 * pièces listées, écartées (comptées par motif) et doublons ; chaque pièce lue a une seule place. Les copies sont réunies AVANT d'écarter :
 * même fichier et même rang (toute pièce), ou même vendeur, date, montant et numéro lu (pièces listées) ; réunies de proche en proche, dans tout ordre
 * @param {number} an @param {any[]} pieces
 */
function trier(an, pieces) {
  /** @type {Map<string, any[]>} */ const groupe = new Map();
  /** @type {Set<any[]>} */ const tous = new Set();
  for (const p of [...pieces].sort((a, b) => (a.cle < b.cle ? -1 : 1))) {
    const n = net(p.numero) && jumelle(p) && !motifHors(an, p) ? `n|${jumelle(p)}|${net(p.numero)}` : null;
    /** @type {any[]} */ const g = [{ p, ids: [`c|${p.cle}`, ...(p.empreinte_fichier ? [`f|${p.empreinte_fichier}|${p.rang}`] : []), ...(n ? [n] : [])] }];
    for (const v of new Set(g[0].ids.map((/** @type {string} */ x) => groupe.get(x)).filter(Boolean))) { g.push(.../** @type {any[]} */ (v)); tous.delete(/** @type {any[]} */ (v)); }
    tous.add(g);
    for (const x of g) for (const id of x.ids) groupe.set(id, g);
  }
  /** @type {Record<string, number>} */ const hors = {};
  /** @type {{ p: any, cles: string[], copies: any[] }[]} */ const listees = [];
  let doublons = 0;
  /** @type {{ cle: string, date: string|null }[]} */ const sansNature = [];
  /** @type {Record<string, number>} */ const natures = {};
  for (const g of tous) {
    const copies = g.map((x) => x.p).sort((a, b) => (a.cle < b.cle ? -1 : 1)), p = copies.find((x) => !motifHors(an, x));
    if (p) { listees.push({ p, cles: [...new Set(copies.map((x) => x.cle))], copies }); doublons += copies.length - 1; continue; }
    // lot factures-dites-1 : papiers de l'année ou sans date, à nature ou domaine non lu ; autres natures de l'année, comptées
    const q = copies.find((x) => x.domaine && x.type), de = (/** @type {any} */ x) => !dateOk(x.date) || annee(x.date) === an;
    // une copie lue ne répond pour l'autre que si sa date ne la contredit pas
    const couverte = (/** @type {any} */ x) => copies.some((y) => y.domaine && y.type && (!dateOk(x.date) || de(y)));
    if (copies.some((x) => de(x) && ['sans-domaine', 'sans-type'].includes(String(motifHors(an, x))) && !couverte(x))) sansNature.push({ cle: copies[0].cle, date: dateOk(copies[0].date) ? copies[0].date : null });
    if (q && q.domaine === 'lmnp' && !TYPES_LISTES.includes(q.type) && de(q)) natures[q.type] = (natures[q.type] || 0) + 1;
    for (const x of copies) { const m = String(motifHors(an, x)); hors[m] = (hors[m] || 0) + 1; }
  }
  return { hors, listees, doublons, sansNature, natures };
}
/** même vendeur, même date, même montant ; null si l'un manque @param {any} p */
const jumelle = (p) => (net(p.vendeur) && dateOk(p.date) && Number.isInteger(p.montant) ? `${net(p.vendeur)}|${p.date}|${p.montant}` : null);

/**
 * Débits et crédits possibles : chaque ligne seule ; puis le total d'une opération répartie entre plusieurs biens (même opération, même date,
 * même libellé). Les achats d'un relevé de carte à débit différé partagent leur opération : ceux de libellés différents ne sont jamais
 * additionnés ; deux achats de même libellé le sont en plus de chaque ligne, ce qui ne peut donner qu'un « à prouver ».
 * @param {any[]} lignes
 */
function mouvements(lignes) {
  /** @type {Map<string, any>} */ const parts = new Map(), parId = new Map();
  const seules = lignes.map((l) => {
    const k = [operation(l.id), l.date, l.libelle].join('|'), g = parts.get(k) || { ids: [], compte: l.compte, date: l.date, libelle: l.libelle, montant: 0 };
    g.montant += l.montant; g.ids.push(l.id); parts.set(k, g); parId.set(l.id, l);
    return { ids: [l.id], compte: l.compte, date: l.date, libelle: l.libelle, montant: l.montant };
  });
  const ordre = (/** @type {any} */ o) => `${o.date}|${o.ids[0]}|${o.ids.length}`;
  return { mvts: [...seules, ...[...parts.values()].filter((g) => g.ids.length > 1)].sort((a, b) => (ordre(a) < ordre(b) ? -1 : 1)), parId };
}

/** paiements de chaque pièce : lignes de banque (liens de l'année, de la suivante, reportés) et comptes rendus de gérant @param {any[]} bases */
function paiementsDe(bases) {
  /** @type {Map<string, any[]>} */ const res = new Map();
  /** @type {Map<string, any[]>} */ const refus = new Map();
  const ajoute = (/** @type {string} */ piece, /** @type {any} */ v) => { const t = res.get(piece) || []; if (!t.some((x) => x.cle === v.cle)) t.push(v); res.set(piece, t); };
  for (const b of bases) {
    for (const x of b.liens) {
      const ls = x.lignes && x.lignes.length ? x.lignes : x.ligne ? [x.ligne] : [];
      if (ls.length) ajoute(x.piece, { cle: [...ls].sort().join('+'), lignes: ls, regle: String(x.regle || '') });
      else if (x.gerant) ajoute(x.piece, { cle: `gerant|${(x.gerant.faits || []).join('+')}`, gerant: x.gerant, regle: String(x.regle || '') });
      else refus.set(x.piece, [...(refus.get(x.piece) || []), x]);
    }
    for (const x of b.reportees || []) ajoute(x.piece, { cle: [...x.lignes].sort().join('+'), lignes: x.lignes, regle: String(x.regle || '') });
  }
  return { paiements: res, refus };
}

const forme = (/** @type {boolean} */ ok, /** @type {string} */ quoi) => { if (!ok) throw new Error(`forme inattendue : ${quoi}`); };
/** formes contrôlées avant tout calcul : une donnée illisible ne donne aucune liste @param {any} e */
function controler({ an, pieces, bases, banques }) {
  forme(Number.isInteger(an), 'année');
  forme(Array.isArray(pieces) && pieces.every((p) => p && typeof p.cle === 'string' && p.cle), 'pièces');
  forme(Array.isArray(bases) && bases.length > 0 && bases.every((b) => b && Array.isArray(b.liens) && b.liens.every((/** @type {any} */ x) => x && typeof x.piece === 'string')
    && (b.reportees === undefined || (Array.isArray(b.reportees) && b.reportees.every((/** @type {any} */ x) => x && typeof x.piece === 'string' && Array.isArray(x.lignes))))), 'liens');
  forme(!!banques && Array.isArray(banques[an]), 'banque de l’année');
  for (const ls of Object.values(banques)) forme(ls === null || (Array.isArray(ls) && ls.every((l) => l && typeof l.id === 'string' && Number.isInteger(l.montant) && dateOk(l.date) && !!l.compte)), 'lignes de banque');
}

/**
 * @param {{ an: number, pieces: any[], bases: { liens: any[], reportees?: any[], refusees?: any[] }[], banques: Record<number, any[]|null>, plateformes?: string[], alias?: any[], geres?: string[], intermediaires?: RegExp[], groupes?: any, datesGerant?: Map<string, string|null> }} e
 *   pieces : celles des deux bases ; bases : base-liens de l'année puis de la suivante ; banques : lignes par année (null = pas lue) ;
 *   plateformes : noms des plateformes qui retiennent leur commission ; geres : biens confiés à un gérant ; intermediaires : noms des conciergeries et gérants, qui peuvent retenir leur facture ; datesGerant : fait du compte rendu → date ;
 *   groupes : config/classement.json › paiementsGroupes (délai d'un vendeur payé à l'expédition, lot liens-2026-2)
 * @returns {{ version: string, an: number, lignes: Etat[], etats: Record<string, number>, hors: Record<string, number>, sans_nature: { cle: string, date: string|null }[], autres_natures: Record<string, number>, doublons: number, lues: number, lus_jusquau: Record<string, string> }}
 */
export function facturesEtat({ an, pieces, bases, banques, plateformes = [], alias = [], geres = [], intermediaires = [], groupes: cfgGroupes = [], datesGerant = new Map() }) {
  controler({ an, pieces, bases, banques });
  const { hors, listees, doublons, sansNature, natures } = trier(an, pieces), { paiements, refus } = paiementsDe(bases), { avec, motsCles } = motsDeBanque(alias);
  const { mvts, parId } = mouvements(Object.values(banques).flatMap((x) => x || []));
  const plats = plateformes.map(net).filter(Boolean), parCle = new Map(pieces.map((p) => [p.cle, p]));
  const avoirs = pieces.filter((p) => p.domaine === 'lmnp' && p.type === 'avoir');
  // factures d'un même paiement : une facture en double n'y compte qu'une fois
  const unique = new Map(listees.flatMap((x) => x.cles.map((/** @type {string} */ c) => [c, x.p.cle])));
  /** @type {Map<string, Set<string>>} */ const groupes = new Map();
  /** @type {Map<string, string>} */ const prises = new Map();
  for (const [piece, ps] of paiements) for (const v of ps) {
    if (!v.lignes) continue;
    const g = groupes.get(v.cle) || new Set(); g.add(unique.get(piece) || piece); groupes.set(v.cle, g);
    for (const l of v.lignes) if (piece < (prises.get(l) || '\uffff')) prises.set(l, piece);
  }
  // lot liens-2026-2 : ligne au lien refusé (délai dépassé) : réservée, jamais le « seul débit » d'une autre facture
  const refusees = new Set();
  for (const b of bases) for (const x of [...b.liens, ...(b.refusees || [])]) if (x.refusee && !prises.has(x.refusee)) { prises.set(x.refusee, x.piece); refusees.add(x.refusee); }
  const pg = paiementsGroupes(cfgGroupes), dateAchat = (/** @type {any} */ o) => { const l = parId.get(o.ids[0]); return (l && l.date_achat) || o.date; };
  /** @type {Map<string, number>} */ const jumelles = new Map();
  for (const { p } of listees) { const j = jumelle(p); if (j) jumelles.set(j, (jumelles.get(j) || 0) + 1); }
  // une date par compte lu l'année étudiée : les relevés doivent continuer après la facture
  /** @type {Map<string, string[]>} */ const dates = new Map([...new Set(/** @type {any[]} */ (banques[an]).map((l) => String(l.compte)))].map((c) => [c, []]));
  for (const o of mvts) dates.get(String(o.compte))?.push(o.date);
  const nommer = (/** @type {string} */ c) => { const q = parCle.get(c); return q ? `${q.vendeur || 'pièce sans vendeur'}${dateOk(q.date) ? ` du ${fr(q.date)}` : ''}` : 'une autre pièce'; };

  /** crédit qui rembourse en entier cette seule facture, chez le même commerçant ; null au moindre doute @param {any} p @param {any} v @param {any[]} xs lignes du paiement */
  const rembourse = (p, v, xs) => {
    const x = xs[0], qui = marchand(x.libelle);
    if (xs.length !== 1 || (groupes.get(v.cle) || new Set()).size !== 1 || -x.montant !== p.montant || annee(x.date) > an || p.preleve_le || !PAR_CARTE.test(net(x.libelle)) || !vendeurDans(avec(motsCles(p.vendeur)), qui)) return null;
    const cs = mvts.filter((o) => o.montant === p.montant && o.compte === x.compte && o.date >= x.date && o.date <= plus(x.date, APRES_J)), c = cs[0], dit = c ? net(c.libelle) : '';
    if (cs.length !== 1 || c.ids.length !== 1 || prises.has(c.ids[0]) || marchand(c.libelle) !== qui || !DIT_REMBOURSE.test(dit) || DIT_REJET.test(dit)) return null;
    return mvts.filter((o) => o.montant === x.montant && marchand(o.libelle) === qui).length === 1 ? c : null;
  };

  /** facture payée par des lignes de banque @param {any} p @param {any} v @param {any[]} copies */
  const parBanque = (p, v, copies) => {
    const xs = v.lignes.map((/** @type {string} */ id) => parId.get(id));
    if (xs.some((/** @type {any} */ x) => !x)) return ['a-prouver', 'ligne-introuvable', 'ligne du paiement introuvable dans la banque lue'];
    const ds = xs.map((/** @type {any} */ x) => x.date).sort(), fin = ds.at(-1), paye = -xs.reduce((/** @type {number} */ s, /** @type {any} */ x) => s + x.montant, 0);
    const paiement = { date: fin, montant: paye, lignes: v.lignes, regle: v.regle };
    if (annee(ds[0]) <= an && annee(fin) > an) return ['a-prouver', 'a-cheval', 'paiements des deux côtés du 31 décembre', { paiement }];
    const autres = [...(groupes.get(v.cle) || new Set([p.cle]))].filter((c) => c !== p.cle).map((c) => (parCle.get(c) || {}).montant).filter(Number.isInteger).slice(0, 10);
    const rendus = autres.reduce((s, m) => [...s, ...s.map((/** @type {number} */ x) => x + m)], [p.montant]);
    // crédit égal au total, à une seule de ses lignes (échéance rejetée), à cette facture ou à cette facture et d'autres du même paiement (remboursement en partie)
    const retour = mvts.find((o) => o.montant > 0 && o.date <= plus(fin, APRES_J) && xs.some((/** @type {any} */ x) => x.compte === o.compte && x.date <= o.date && (o.montant === -x.montant || o.montant === paye || rendus.includes(o.montant))));
    if (retour) {
      const r = v.seul ? null : rembourse(p, v, xs);
      if (r) return ['payee', 'remboursee', `payée le ${fr(fin)}, remboursée en entier le ${fr(r.date)}`, { paiement, remboursement: { date: r.date, ligne: r.ids[0] } }];
    }
    if (retour) return ['a-prouver', 'remboursement-possible', `crédit du même montant le ${fr(retour.date)} : paiement rejeté ou remboursé ?`, { paiement }];
    // le prélèvement imprimé fait foi (remise, mensualité) ; sinon le débit est comparé à la somme des factures qu'il paie
    if (!v.regle.startsWith('prelevement')) {
      const ms = [...(groupes.get(v.cle) || new Set([p.cle]))].map((c) => (parCle.get(c) || {}).montant), du = ms.reduce((s, m) => s + m, 0);
      if (!ms.every(Number.isInteger)) return ['a-prouver', 'montant-du-groupe', 'montant d’une facture du même paiement non lu', { paiement }];
      if (paye < du) return ['a-prouver', v.regle.startsWith('contrat') ? 'echeancier' : 'payee-en-partie', v.regle.startsWith('contrat') ? 'échéancier : les paiements trouvés font moins que le total' : 'payée en partie : le débit est plus petit que la facture', { paiement }];
      if (paye > du) return ['a-prouver', 'paiement-plus-grand', 'le débit est plus grand que les factures reliées', { paiement }];
    }
    const ocr = copies.every(pieceVerifiee) ? '' : ', montant lu par reconnaissance de caractères';
    return annee(fin) > an ? ['payee-ensuite', 'banque', `payée le ${fr(fin)}${ocr}`, { paiement }] : ['payee', 'banque', `payée le ${fr(fin)}${ocr}`, { paiement }];
  };
  /** facture payée par le gérant @param {any} v */
  const parGerant = (v) => {
    const fs = v.gerant.faits || [], ds = fs.map((/** @type {string} */ f) => datesGerant.get(f)).sort(), paiement = { gerant: v.gerant.source, faits: v.gerant.faits, regle: v.regle, date: ds.at(-1) || null };
    if (!fs.length || !fs.every((/** @type {string} */ f) => datesGerant.has(f))) return ['a-prouver', 'fait-introuvable', 'ligne du compte rendu introuvable dans les comptes rendus lus', { paiement }];
    if (v.gerant.reste > 0) return ['a-prouver', 'gerant-part', 'payée par le gérant pour la part du lot seulement', { paiement, reste: v.gerant.reste }];
    if (!ds.every(dateOuMois)) return ['a-prouver', 'gerant-sans-date', 'payée par le gérant, date du compte rendu non lue', { paiement }];
    if (annee(ds[0]) <= an && annee(ds.at(-1)) > an) return ['a-prouver', 'a-cheval', 'paiements des deux côtés du 31 décembre', { paiement }];
    return [annee(ds.at(-1)) > an ? 'payee-ensuite' : 'payee', 'gerant', `payée par le gérant, compte rendu : ${fr(ds.at(-1))}`, { paiement }];
  };
  /** relevés d'un compte absents entre deux dates, sinon null @param {string} debut @param {string} fin */
  const trous = (debut, fin) => {
    for (const [c, ds] of dates) {
      if (/** @type {string} */ (ds.at(-1)) < fin) return ['a-prouver', 'releves-trop-courts', `relevés ${c} lus jusqu’au ${fr(/** @type {string} */ (ds.at(-1)))} seulement`];
      if (num(ds[0]) - num(debut) > TROU_J) return ['a-prouver', 'releves-trop-courts', `relevés ${c} lus depuis le ${fr(ds[0])} seulement`];
      const i = ds.findIndex((d, k) => k > 0 && d > debut && ds[k - 1] < fin && num(d) - num(ds[k - 1]) > TROU_J);
      if (i > 0) return ['a-prouver', 'releves-troues', `aucune ligne ${c} du ${fr(ds[i - 1])} au ${fr(ds[i])} : relevé peut-être absent`];
    }
    return null;
  };
  /** aucun paiement relié : « non payée » seulement si rien n'est possible @param {any} p @param {any} r refus du lien */
  const sansPaiement = (p, r) => {
    const v = net(p.vendeur), code = r.raison_code;
    // dû au calcul, aux réglages ou inconnu : dit avant tout le reste, jamais caché par un papier réclamé
    if (!CODES_PAPIER.has(`lien-${code || 'sans-code'}`)) return ['a-prouver', `lien-${code || 'sans-code'}`, `paiement non tranché : ${r.raison || 'raison absente'}`];
    if (plats.some((x) => ` ${v} `.includes(` ${x} `)) || code === 'commission-retenue-sur-versements') return ['a-prouver', 'plateforme', 'commission retenue par la plateforme sur ses versements : aucun débit attendu'];
    if (p.type === 'appel-fonds') return ['a-prouver', 'appel-fonds', 'appel du syndic : un virement peut payer plusieurs appels'];
    const debut = plus(p.date, -AVANT_FACTURE_J), debits = mvts.filter((o) => o.montant < 0 && o.date >= debut), egal = debits.find((o) => o.montant === -p.montant);
    const cite = (/** @type {any} */ o) => { const id = o.ids.find((/** @type {string} */ i) => prises.has(i)), q = id && prises.get(id); return { texte: q ? `, ${refusees.has(id) ? 'refusé pour' : 'déjà relié à'} ${nommer(q)}` : '', plus: { debit: { date: o.date, ligne: o.ids[0] }, ...(q ? { piece_citee: q } : {}) } }; };
    if (egal && /\bcheque\b/.test(net(egal.libelle)) && egal.date >= p.date) return ['a-prouver', 'cheque-au-montant', `un chèque au même montant le ${fr(egal.date)}${cite(egal).texte}`, cite(egal).plus];
    if (!pieceVerifiee(p)) return ['a-prouver', 'montant-a-verifier', pieceLueOcr(p) ? 'montant lu par reconnaissance de caractères seulement' : 'montant non vérifié sur le texte'];
    if (!SANS_PAIEMENT.includes(code)) return ['a-prouver', `lien-${code || 'sans-code'}`, `paiement non tranché : ${r.raison || 'raison absente'}`];
    if (p.preleve_le || DIT_REGLE.test(net(p.remarque))) return ['a-prouver', 'dite-reglee', 'la pièce dit un règlement ou un autre montant à payer'];
    if (DIT_ECHEANCE.test(String(p.remarque || '')) && ![...String(p.remarque).matchAll(ECHEANCE)].length) return ['a-prouver', 'echeance-non-lue', 'la pièce dit une échéance dont la date n’est pas lue'];
    const fin = /** @type {string} */ (finDuDelai(p)), mots = avec(motsCles(p.vendeur));
    if (!mots.length) return ['a-prouver', 'vendeur-illisible', 'nom du vendeur inutilisable pour chercher en banque'];
    if (egal && egal.date < p.date && vendeurDans(mots, egal.libelle)) { const c = cite(egal); return ['a-prouver', 'debit-avant-facture', `un débit au nom du vendeur et au même montant avant la facture, le ${fr(egal.date)}${c.texte}`, c.plus]; }
    if (egal) { const c = cite(egal); return ['a-prouver', 'debit-au-montant', `un débit au même montant le ${fr(egal.date)}${c.texte}`, c.plus]; }
    const nom = debits.find((o) => o.date <= fin && vendeurDans(mots, o.libelle));
    if (nom) { const c = cite(nom); return ['a-prouver', 'debit-au-vendeur', `un débit au nom du vendeur d’un autre montant le ${fr(nom.date)}${c.texte}`, c.plus]; }
    const av = avoirs.find((a) => vendeurDans(motsCles(p.vendeur), a.vendeur));
    if (av) return ['a-prouver', 'avoir-possible', `avoir du même vendeur${dateOk(av.date) ? ` du ${fr(av.date)}` : ''}`, { piece_citee: av.cle }];
    if (geres.includes(p.bien) || geres.includes(p.bien_du_dossier)) return ['a-prouver', 'bien-en-gerance', 'bien en gérance : le gérant a pu la payer, compte rendu à lire'];
    if (intermediaires.some((x) => x.test(v))) return ['a-prouver', 'intermediaire', 'conciergerie ou gérant : sa facture a pu être retenue sur les loyers encaissés'];
    if (annee(debut) < an && !banques[an - 1]) return ['a-prouver', 'banque-avant-absente', 'relevés de l’année d’avant pas lus : un paiement d’avance est possible'];
    if (!banques[an + 1]) return ['a-prouver', 'banque-suivante-absente', 'relevés de l’année suivante pas lus'];
    const manque = trous(debut, fin);
    if (manque) return manque;
    return ['non-payee', 'aucun-paiement', 'aucun paiement trouvé sur les comptes lus ; un autre moyen de paiement n’est pas exclu'];
  };
  /** noms du vendeur et de son alias, pour comparer deux vendeurs @param {any} v */
  const noms = (v) => avec(motsCles(v));
  const exacts = libellesVendeurs(alias);
  const prouve = prouveurDeNom([...parId.values()].filter((l) => l.montant < 0));
  /** nom entier du vendeur chez le bénéficiaire du débit, ou son alias exact, ou nom prouvé par un autre virement au même compte @param {any} p @param {any} l */
  const auNom = (p, l) => {
    const m = motsEntiers(p.vendeur), k = motsCles(p.vendeur), a = destinataire(l.libelle);
    if (!k.length) return false;
    const nom = m.join(' '), al = exacts.find((x) => x.vendeur === nom || x.libelle.includes(nom));
    return tousDans(m, a) || (!!al && [al.vendeur, ...al.libelle].some((x) => tousDans([x], a))) || (m.every((x) => k.includes(x)) && !!prouve(p, l));
  };
  /**
   * seul débit, dans toutes les lignes lues, au montant et au nom du vendeur ; libre, après la facture et dans le délai ; null au moindre doute
   * @param {any} p @param {string[]} cles @param {any[]} copies
   */
  const debitSeul = (p, cles, copies) => {
    if (p.type !== 'facture' || !dateOk(p.date) || !Number.isInteger(p.montant) || p.montant <= 0 || (p.devise && p.devise !== 'EUR') || !banques[an + 1]) return null;
    const v = net(p.vendeur), mots = noms(p.vendeur), refuses = copies.flatMap((c) => refus.get(c.cle) || [null]);
    if (!mots.length || plats.some((x) => ` ${v} `.includes(` ${x} `)) || cles.some((c) => paiements.has(c)) || !refuses.every((r) => r && [...SANS_PAIEMENT, 'vendeur-absent-libelle'].includes(r.raison_code))) return null;
    const egaux = mvts.filter((o) => o.montant === -p.montant && (vendeurDans(mots, o.libelle) || auNom(p, parId.get(o.ids[0])))), o = egaux[0];
    if (egaux.length !== 1 || o.ids.length !== 1 || prises.has(o.ids[0]) || !copies.every((c) => auNom(c, parId.get(o.ids[0]))) || o.date < p.date || o.date > /** @type {string} */ (finDuDelai(p))) return null;
    const delai = delaiDuVendeur(pg, p.vendeur);
    if (delai !== null && dateAchat(o) > plus(p.date, delai)) return null; // même délai que joindre.js : jamais « payée » par un débit que le lien refuse
    if (copies.some((c) => c.preleve_le && !(dateOk(c.preleve_le) && Math.abs(num(c.preleve_le) - num(o.date)) <= PRELEVE_APRES_J))) return null;
    if (copies.some((c) => CONTREDIT.test(net(c.remarque)) || (Number.isInteger(c.montant_preleve) && c.montant_preleve !== p.montant))) return null;
    // une autre pièce de toute nature, au même montant, au nom proche, au nom du même débit ou sans vendeur lu
    if (pieces.some((q) => !cles.includes(q.cle) && q.montant === p.montant && (!net(q.vendeur) || noms(q.vendeur).some((m) => mots.includes(m)) || auNom(q, parId.get(o.ids[0]))))) return null;
    if (mvts.some((c) => c.montant > 0 && c.montant < p.montant && c.date >= o.date && c.date <= plus(o.date, APRES_J) && DIT_REMBOURSE.test(net(c.libelle)) && vendeurDans(mots, c.libelle))) return null;
    if (avoirs.some((a) => noms(a.vendeur).some((m) => mots.includes(m)))) return null;
    return o;
  };
  /** @type {Map<string, any>} */ const seuls = new Map();
  for (const { p, cles, copies } of listees) { const o = debitSeul(p, cles, copies); if (o) seuls.set(p.cle, o); }
  /** état d'une facture payée par ce seul débit @param {any} p @param {any} o @param {any[]} copies */
  const parDebitSeul = (p, o, copies) => {
    const debut = plus(p.date, -AVANT_FACTURE_J), manque = trous(limite(p) ? `${an}-01-01` : debut, /** @type {string} */ (finDuDelai(p)));
    if (manque) return manque;
    if (String((dates.get(String(o.compte)) || []).at(-1) || '') < plus(o.date, CFG_RECUL)) return ['a-prouver', 'releves-trop-courts', `relevés ${o.compte} lus moins de ${CFG_RECUL} jours après le débit : un rejet ne se verrait pas`];
    const [etat, code, raison, suite] = parBanque(p, { cle: o.ids[0], lignes: o.ids, regle: 'montant et nom, débit seul', seul: true }, copies), l = etat === 'a-prouver' ? null : limite(p);
    return [etat, code, etat === 'a-prouver' ? raison : `${raison}, seul débit lu à ce montant et à ce nom${motsCles(p.vendeur).length === 1 ? ' (nom d’un seul mot)' : ''}${l ? ` ; ${l}` : ''}`, suite];
  };
  /** l'année d'avant, si un paiement d'avance a pu y être fait et que ses relevés ne sont pas lus @param {any} p */
  const limite = (p) => (dateOk(p.date) && annee(plus(p.date, -AVANT_FACTURE_J)) < an && !banques[an - 1] ? `relevés de banque de ${an - 1} pas lus : paiement d’avance non exclu` : null);
  /** ligne « à prouver » : le papier qui manque, et la limite de l'année d'avant @param {any} p @param {string} code @param {string} raison @param {any} suite */
  const aProuver = (p, code, raison, suite) => {
    const l = code === 'banque-avant-absente' ? null : limite(p), date = code === 'cheque-au-montant' ? ` du ${fr(suite.debit.date)}` : '';
    return { raison: l ? `${raison} ; ${l}` : raison, papier: `${PAPIERS[code] || GENERAL}${date}${l ? ` ; relevés de banque de ${an - 1}` : ''}` };
  };
  const juger = (/** @type {any} */ p, /** @type {string[]} */ cles, /** @type {any[]} */ copies) => {
    /** @type {any[]} */ const vs = [...new Map(cles.flatMap((c) => paiements.get(c) || []).map((v) => [v.cle, v])).values()];
    if (new Set(copies.map((c) => JSON.stringify([c.date || null, c.montant ?? null, c.devise || 'EUR', c.type || null, c.domaine || null]))).size > 1) return ['a-prouver', 'copies-differentes', 'deux lectures du même papier ne disent pas la même chose (date, montant, devise ou nature)'];
    if (!dateOk(p.date)) return ['a-prouver', 'date-non-lue', 'date non lue sur la pièce'];
    if (p.devise && p.devise !== 'EUR') return ['a-prouver', 'autre-devise', 'montant dans une autre devise'];
    if (!Number.isInteger(p.montant) || p.montant <= 0) return ['a-prouver', 'montant-non-lu', 'montant absent, nul ou négatif'];
    if (vs.length > 1) return ['a-prouver', 'plusieurs-paiements', 'reliée à plusieurs paiements différents'];
    if ((jumelles.get(String(jumelle(p))) || 0) > 1 && doublonPossible(p)) return ['a-prouver', 'doublon-possible', 'même vendeur, même date et même montant qu’une autre pièce, numéro non lu'];
    if (vs.length) return vs[0].lignes ? parBanque(p, vs[0], copies) : parGerant(vs[0]);
    const o = seuls.get(p.cle);
    if (o) return parDebitSeul(p, o, copies);
    // une copie que le calcul des liens n'a pas vue : jamais un papier réclamé (lot factures-dites-1)
    if (copies.some((c) => !refus.has(c.cle))) return ['a-prouver', 'sans-lien', 'pièce absente des liens calculés'];
    // chaque copie et chaque refus de lien : le doute l'emporte, dans tout ordre ; un code du calcul d'abord
    const dits = copies.flatMap((c) => (refus.get(c.cle) || []).map((x) => sansPaiement(c, x)));
    return dits.filter((d) => d[0] === 'a-prouver').sort((a, b) => Number(CODES_PAPIER.has(String(a[1]))) - Number(CODES_PAPIER.has(String(b[1]))) || (a[1] < b[1] ? -1 : 1))[0] || dits[0];
  };
  /** une pièce jumelle, elle ou l'autre sans numéro lu @param {any} p */
  const doublonPossible = (p) => listees.some((x) => x.p !== p && jumelle(x.p) === jumelle(p) && (!net(p.numero) || !net(x.p.numero)));

  const lignes = listees.map(({ p, cles, copies }) => { const [etat, code, raison, suite] = /** @type {any[]} */ (juger(p, cles, copies));
    return { cle: p.cle, vendeur: p.vendeur ?? null, type: p.type, date: dateOk(p.date) ? p.date : null, montant: Number.isInteger(p.montant) ? p.montant : null, etat, code, raison, ...suite, ...(etat === 'a-prouver' ? aProuver(p, code, raison, suite) : {}),
      cles, montant_sur: copies.some(pieceVerifiee) && new Set(copies.map((c) => c.montant)).size === 1 }; })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.cle.localeCompare(b.cle));
  const etats = Object.fromEntries(ETATS.map((e) => [e, lignes.filter((l) => l.etat === e).length]));
  const ecartees = Object.values(hors).reduce((s, n) => s + n, 0);
  if (pieces.length !== lignes.length + ecartees + doublons || lignes.length !== Object.values(etats).reduce((s, n) => s + n, 0)) throw new Error('compte des pièces faux');
  return { version: VERSION_FACTURES_ETAT, an, lignes, etats, hors, sans_nature: sansNature.sort((a, b) => (a.cle < b.cle ? -1 : 1)), autres_natures: natures, doublons, lues: pieces.length, lus_jusquau: Object.fromEntries([...dates].map(([c, ds]) => [c, String(ds.at(-1))])) };
}
