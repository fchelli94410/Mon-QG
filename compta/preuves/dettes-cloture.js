// Lot A24g, action 24 (23/12/2026) : dettes fournisseurs à la clôture (comptes 401 et 408). Une dette n'est comptée que si une facture de
// l'exercice ET son paiement en banque après la clôture sont trouvés au centime ; jamais sur l'absence de paiement ni sur un mot imprimé.
// Compté au 401 : facture (jamais un ticket) datée dans l'exercice, montant vérifié, aucun lien de paiement, aucun débit du même montant au
// même vendeur dans tout l'exercice, aucune autre pièce du même vendeur au même montant ; puis UN SEUL débit au même montant, au nom du
// vendeur, au 1er trimestre suivant, au plus `delai_facture` jours après la facture, sur un compte dont les relevés sont lus au moins
// `recul` jours après. Le libellé porte tous les mots du vendeur et dit virement ou prélèvement (un achat par carte peut dater d'avant la
// clôture) ; un débit ne prouve qu'une facture ; une source non lue = aucune dette dite prouvée. Tout doute = « à prouver » avec sa raison. 408 : rien n'est compté, les pièces de l'année suivante qui impriment
// l'exercice sont citées. Soldes du FEC : ceux de charges-avance.js, jamais refaits ici. Aucune case de la liasse ne change.
// Lot A24h : le nom court est accepté si un autre débit du même compte du client, vers le même compte et la même banque du bénéficiaire, porte le nom entier.
// Réglages : config/fin-lmnp.json › dettes_cloture.
// Lot A77g6a-1 : pièces rangées sous l'année suivante (piecesSuivantes) : une pièce de N+1 peut retirer une dette (« récurrent »), jamais en
// ajouter ; facture de l'exercice ou appel de fonds de décembre rangé sous N+1 = à part, jamais écrit ; sans date = jamais à part (dit par la
// recherche) ; identité (année de rangement, clé) ; pièces de l'année suivante sans texte comptées (annee_suivante_non_lues).
import { createRequire } from 'node:module';
import { biensPartages, bienDe, texteDe } from './charges-avance.js';
import { motsDuVendeur, vendeurDans, net } from './joindre.js';
import { dateOk, lireLigneFec, codeJournal } from './ligne-fec.js';
import { pieceVerifiee } from './piece-verifiee.js';
import { piecesSuivantesUtiles } from './recherche-dettes.js';

const req = createRequire(import.meta.url);
const CFG = req('../../config/fin-lmnp.json').dettes_cloture, R = CFG.raisons;
const PARTS = req('../../config/classement.json').quotesParts || {};
/** noms des plateformes : premier mot de leur source */
const PLATEFORMES = /** @type {any[]} */ (req('../../config/intermediaires.json').sources || []).filter((s) => s && s.plateforme).map((s) => net(s.id).split(' ')[0]);
const SUIVIS = /** @type {any[]} */ (req('../../config/comptes-suivis.json').comptes || []).filter((c) => (c.entites || []).includes('LMNP'));
/** la banque de l'exercice écrit le nom de la banque, celle de l'année suivante l'identifiant du compte : même identifiant si l'entité n'a qu'un compte à cette banque @param {any} c */
const idCompte = (c) => { const m = SUIVIS.filter((x) => x.banque === c); return m.length === 1 ? m[0].id : String(c); };
const COMPTES = ['401', '408'], TRANSFERT = new RegExp(CFG.transfert);
export const VERSION_DETTES_CLOTURE = 'dettes-cloture-4';
const [COMPTE_B, BANQUE_B, NOM_B] = [CFG.beneficiaire.compte, CFG.beneficiaire.banque, CFG.beneficiaire.nom].map((x) => new RegExp(x, 'g'));
/** valeur imprimée une seule fois dans le libellé, sinon null @param {RegExp} re @param {any} libelle */
const seule = (re, libelle) => { const v = [...String(libelle || '').matchAll(re)].map((m) => m[1]); return v.length === 1 ? v[0] : null; };
/** compte et banque du bénéficiaire d'un virement émis, sinon null @param {any} l */
const beneficiaire = (l) => { const c = seule(COMPTE_B, l.libelle), b = seule(BANQUE_B, l.libelle); return c && b && c.replace(/\D/g, '').length >= 8 ? `${c}|${b}` : null; };
const jours = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** écritures créditrices de l'exercice encore ouvertes : un débit de même montant en solde une, la plus ancienne d'abord ; l'ouverture est soldée
 * en premier et jamais rendue @param {any[] | null} fec @param {string} compte @param {number} an @param {string[]} journauxOuverture */
function ouvertesDe(fec, compte, an, journauxOuverture) {
  const ouv = new Set((journauxOuverture || []).map(codeJournal));
  const ls = (fec || []).map((x) => ({ cle: x && x.cle, ...lireLigneFec(x) })).filter((x) => x.ligne && !x.raisons.length && String(x.ligne.date).startsWith(`${an}-`) && String(x.ligne.compte).startsWith(compte))
    .map((x) => { const l = /** @type {any} */ (x.ligne); return { cle: x.cle, date: l.date, libelle: String(l.libelle || ''), ouverture: ouv.has(l.journal), montant: l.credit - l.debit }; });
  const debits = ls.filter((x) => x.montant < 0).map((x) => -x.montant);
  return ls.filter((x) => x.montant > 0).sort((a, b) => Number(b.ouverture) - Number(a.ouverture) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .filter((x) => { const i = debits.indexOf(x.montant); if (i < 0) return true; debits.splice(i, 1); return false; }).filter((x) => !x.ouverture);
}

/** écart d'un compte et ses causes, somme égale à l'écart @param {string} c @param {any[]} siennes @param {number} solde @param {any[]} libres écritures ouvertes @param {string} fin */
function comparer(c, siennes, solde, libres, fin) {
  /** @type {any[]} */ const rapprochees = []; /** @type {any[]} */ const seules = []; let cite = 0;
  for (const d of siennes) {
    const i = libres.findIndex((x) => x.montant === d.montant);
    if (i < 0) { seules.push(d); continue; }
    const [f] = libres.splice(i, 1); cite += f.montant; rapprochees.push({ cle: d.cle, ecriture: f.cle, date: f.date, reserve: CFG.causes.montant_seul });
  }
  const dernieres = libres.filter((x) => x.date === fin);
  cite += dernieres.reduce((t, x) => t + x.montant, 0);
  /** @type {any[]} */ const causes = [...seules.map((d) => ({ nature: 'appli', cle: d.cle, montant: d.montant, cause: solde === cite ? CFG.causes.appli : CFG.causes.appli_solde })),
    ...dernieres.map((x) => ({ nature: 'cabinet', cle: x.cle, date: x.date, compte: c, libelle: x.libelle, montant: -x.montant, cause: CFG.causes.cabinet }))];
  if (solde !== cite) causes.push({ nature: 'solde', montant: cite - solde, cause: CFG.causes.solde });
  const ecart = siennes.reduce((t, d) => t + d.montant, 0) - solde;
  if (causes.reduce((t, x) => t + x.montant, 0) !== ecart) throw new Error(`compte ${c} : la somme des causes ne fait pas l’écart`);
  return { ecart, causes, rapprochees };
}

/**
 * @param {{ an: number, fec: any[] | null, soldes: Record<string, number | null>, journauxOuverture: string[], pieces: any[], liens: any[] | null, lignes: any[] | null, suivantes: any[] | null,
 *   biens: any[], quotePart: any, immobilisations: any[] | null, textes: Map<string, any>, banqueComplete: boolean, parts?: Record<string, any>, piecesSuivantes?: any[] | null }} e
 *   piecesSuivantes : pièces rangées sous l'année suivante (absent = résultat d'avant le lot A77g6a-1) ;
 *   lignes : banque de l'exercice ; suivantes : banque des premiers mois suivants { id, compte, date, montant, libelle } (null = non lue) ;
 *   soldes : solde créditeur du FEC par compte (null = non lu) ; immobilisations : clés des pièces des acquisitions contrôlées (null = non lue)
 */
export function dettesCloture({ an, fec, soldes, journauxOuverture, pieces: piecesN, liens, lignes, suivantes, biens, quotePart, immobilisations, textes, banqueComplete, parts = PARTS, piecesSuivantes = null }) {
  // identité = (année de rangement, clé) : les pièces de N+1 portent « suite » ; leurs doublons de N sont retirés avant
  const pieces = [...piecesN, ...piecesSuivantesUtiles(piecesN, piecesSuivantes || []).gardees.map((q) => ({ ...q, suite: true }))];
  const ident = (/** @type {any} */ p) => `${p.suite ? 1 : 0}|${p.cle}`;
  const debut = `${an}-01-01`, fin = `${an}-12-31`, dernierMois = `${an}-12-01`, borne = `${an + 1}-03-31`;
  const partages = biensPartages(biens, quotePart, parts), immos = new Set(immobilisations || []);
  /** @type {Map<string, any[]>} */ const liensDe = new Map();
  for (const l of liens || []) liensDe.set(l.piece, [...(liensDe.get(l.piece) || []), l]);
  /** @type {Map<string, number>} */ const nbFichier = new Map();
  // pièces par fichier comptées avant le retrait des doubles : une pièce restante d'un fichier à plusieurs pièces garde sa page
  for (const p of [...piecesN, ...(piecesSuivantes || []).map((q) => ({ ...q, suite: true }))]) nbFichier.set(`${p.suite ? 1 : 0}|${p.fichier}`, (nbFichier.get(`${p.suite ? 1 : 0}|${p.fichier}`) || 0) + 1);
  const apres = (suivantes || []).filter((l) => l && dateOk(l.date) && l.date > fin);
  /** @type {Record<string, string>} */ const lusJusquau = {};
  for (const l of apres) if (!lusJusquau[l.compte] || l.date > lusJusquau[l.compte]) lusJusquau[l.compte] = l.date;
  const debitsDe = (/** @type {any[] | null} */ ls, /** @type {any} */ p) => (ls || []).filter((l) => l && l.montant === -p.montant && vendeurDans(motsDuVendeur(p.vendeur), l.libelle));
  const tousDans = (/** @type {string[]} */ mots, /** @type {any} */ texte) => { const t = ` ${net(texte)} `; return mots.length > 0 && mots.every((m) => t.includes(` ${m} `)); };
  const debits = [...(lignes || []), ...apres].filter((l) => l && l.montant < 0);
  /** débit de référence qui prouve le nom du bénéficiaire de l (lot A24h), sinon null ; un compte qui sert aussi à un autre nom ne prouve rien @param {any} p @param {any} l */
  const nomProuve = (p, l) => {
    const mots = motsDuVendeur(p.vendeur), qui = beneficiaire(l), memes = qui ? debits.filter((x) => beneficiaire(x) === qui) : [];
    if (memes.some((x) => !vendeurDans(mots, seule(NOM_B, x.libelle) || ''))) return null;
    return memes.find((x) => x.id !== l.id && idCompte(x.compte) === idCompte(l.compte) && tousDans(mots, seule(NOM_B, x.libelle))) || null;
  };
  const pareil = (/** @type {any} */ a, /** @type {any} */ b) => ident(a) !== ident(b) && a.montant === b.montant && motsDuVendeur(a.vendeur).some((m) => motsDuVendeur(b.vendeur).includes(m));

  /** facture de l'exercice : raisons qui l'écartent (vide = dette prouvée) et ligne de banque trouvée après la clôture @param {any} p @param {any} b */
  const juger = (p, b) => {
    /** @type {string[]} */ const rs = [], mots = motsDuVendeur(p.vendeur), sur = mots.length > 0 && Number.isSafeInteger(p.montant) && p.montant > 0;
    if (!pieceVerifiee(p) || !Number.isSafeInteger(p.montant) || p.montant <= 0) rs.push(R.montant);
    if (!mots.length) rs.push(R.vendeur);
    if (mots.some((m) => PLATEFORMES.includes(m))) rs.push(R.plateforme);
    if (immos.has(p.cle)) rs.push(R.immobilisation);
    if (!b || b.type === 'commun') rs.push(R.bien); else if (partages.has(b.id)) rs.push(R.part);
    const ds = sur ? debitsDe(apres, p) : [], d = ds.filter((l) => l.date <= borne)[0] || null, doubles = sur ? pieces.filter((q) => pareil(p, q)).map((q) => q.cle) : [];
    if (sur && (ds.length > 1 || doubles.length || debitsDe(lignes, p).length)) rs.push(R.recurrent);
    /** @type {any} */ let ref = null;
    if (!d) rs.push(suivantes ? R.sans_paiement : R.banque_suivante);
    else {
      if (!tousDans(mots, d.libelle)) { ref = nomProuve(p, d); if (!ref) rs.push(R.nom); }
      if (!TRANSFERT.test(net(d.libelle))) rs.push(R.carte);
      if (jours(p.date, d.date) > CFG.delai_facture) rs.push(R.trop_tard);
      if (jours(d.date, lusJusquau[d.compte]) < CFG.recul) rs.push(R.recul);
    }
    return { raisons: rs, paiement: d ? { ligne: d.id, compte: d.compte, date: d.date, ...(ref ? { nom_prouve_par: ref.id } : {}) } : null, doubles };
  };

  /** @type {any[]} */ const dettes = []; /** @type {any[]} */ const aPart = []; /** @type {any[]} */ const suivante = [];
  const anterieures = { nb: 0, total: 0, cause: CFG.anterieures }; let nonLues = 0;
  for (const p of pieces) {
    if (!p || p.domaine !== 'lmnp') continue;
    const b = bienDe(p, biens) || null, ligne = { cle: p.cle, vendeur: p.vendeur, type: p.type, date: p.date, bien: b ? b.id : null, montant: p.montant };
    if (!dateOk(p.date)) { if (p.type === 'facture' && !p.suite) aPart.push({ ...ligne, raisons: [R.date] }); continue; } // N+1 sans date : dite par la recherche
    if (p.date > fin) {
      // 408 : pièce de l'année suivante dont le texte imprime l'exercice, citée, jamais comptée
      if (!CFG.types_suivants.includes(p.type) || p.date > `${an + 1}-12-31`) continue;
      const t = texteDe(p, textes.get(String(p.empreinte_fichier)), nbFichier.get(`${p.suite ? 1 : 0}|${p.fichier}`) || 1);
      if (t.texte === null) nonLues += 1;
      if (t.texte !== null && new RegExp(`(?<!\\d)${an}(?!\\d)`).test(t.texte)) suivante.push({ ...ligne, raisons: [R.service] });
      continue;
    }
    // rangée sous N+1 : jamais écrite ; facture de l'exercice, ou appel de fonds et ticket de décembre (lot A77g6a-3) : à part
    if (p.suite) { if (p.date >= debut && (p.type === 'facture' || (['appel-fonds', 'ticket'].includes(p.type) && p.date >= dernierMois))) aPart.push({ ...ligne, raisons: [R.suite] }); continue; }
    if (p.date < debut || (p.type !== 'facture' && p.type !== 'appel-fonds')) continue;
    const ls = liensDe.get(p.cle) || [];
    if (ls.length === 1 && (ls[0].gerant || ls[0].ligne || (Array.isArray(ls[0].lignes) && ls[0].lignes.length))) continue; // déjà reliée à un paiement, entier ou partiel
    if (p.type === 'appel-fonds') { if (p.date >= dernierMois) aPart.push({ ...ligne, raisons: [R.syndic] }); continue; }
    const j = juger(p, b), raisons = [...(ls.length === 1 ? [] : [R.lien]), ...j.raisons], vue = { ...ligne, ...(j.paiement ? { paiement: j.paiement } : {}), ...(j.doubles.length ? { doubles: j.doubles } : {}) };
    if (!raisons.length) dettes.push({ ...vue, compte: '401', statut: 'prouvee-par-le-paiement' });
    else if (p.date >= dernierMois || j.paiement) aPart.push({ ...vue, raisons });
    else { anterieures.nb += 1; anterieures.total += Number.isSafeInteger(p.montant) ? p.montant : 0; }
  }

  const sans = [!immobilisations ? CFG.sans_total.immobilisations : '', banqueComplete !== true ? CFG.sans_total.banque : '', !Array.isArray(suivantes) || !suivantes.length ? CFG.sans_total.suivantes : '',
    !Array.isArray(liens) || !Array.isArray(lignes) ? CFG.sans_total.liens : ''].filter(Boolean);
  // une source non lue, ou un même débit pour deux factures : rien n'est dit prouvé
  const partagee = (/** @type {any} */ d) => dettes.filter((x) => x.paiement.ligne === d.paiement.ligne).length > 1;
  // une pièce de N+1 retire une dette, jamais n'en ajoute : seules restent les dettes déjà prouvées sans elle (un débit partagé reste partagé)
  const sansSuite = piecesSuivantes && piecesSuivantes.length ? dettesCloture({ an, fec, soldes, journauxOuverture, pieces: piecesN, liens, lignes, suivantes, biens, quotePart, immobilisations, textes, banqueComplete, parts }) : null;
  // lot A77g6a-4 (cas 52) : garde-fou par construction : même clé, même compte, montant égal ou plus petit que sans N+1
  const avantM = sansSuite ? new Map(sansSuite.dettes.map((/** @type {any} */ d) => [d.cle, d])) : null;
  const avant = avantM ? { has: (/** @type {string} */ k) => avantM.has(k) } : null;
  const permise = (/** @type {any} */ d) => !avantM || (avantM.has(d.cle) && avantM.get(d.cle).compte === d.compte && Number.isSafeInteger(d.montant) && d.montant <= avantM.get(d.cle).montant);
  /** @type {(d: any) => string[]} */ const raisonsAvant = (d) => ((sansSuite && sansSuite.a_part.find((/** @type {any} */ x) => x.cle === d.cle)) || { raisons: [R.debit_partage] }).raisons;
  const gardees = sans.length ? [] : dettes.filter((d) => !partagee(d) && permise(d));
  for (const d of dettes.filter((x) => !gardees.includes(x))) { const { compte: _c, statut: _s, ...vue } = d; aPart.push({ ...vue, raisons: [...sans, ...(partagee(d) ? [R.debit_partage] : !sans.length && avant && !permise(d) ? raisonsAvant(d) : [])] }); }
  const comptes = COMPTES.map((c) => {
    const siennes = gardees.filter((d) => d.compte === c), calcul = sans.length ? null : siennes.reduce((t, d) => t + d.montant, 0);
    const solde = Number.isSafeInteger(soldes[c]) ? /** @type {number} */ (soldes[c]) : null;
    const base = { compte: c, calcul, fec: solde, statut: 'a-prouver', limites: [...sans, ...(solde === null ? [CFG.sans_total.fec] : []), CFG.provisoire] };
    if (calcul === null || solde === null) return { ...base, ecart: null, causes: [], rapprochees: [] };
    return { ...base, ...comparer(c, siennes, solde, solde ? ouvertesDe(fec, c, an, journauxOuverture) : [], fin) };
  });
  return { version: VERSION_DETTES_CLOTURE, an, statut: 'a-prouver', dettes: gardees, comptes, a_part: aPart, annee_suivante: suivante, annee_suivante_non_lues: nonLues, anterieures, releves_lus_jusquau: lusJusquau };
}

/** appel de la fin d'année (fin-lmnp.js) : soldes repris de charges_avance ; panne = { erreur }, le reste est rangé comme avant
 * @param {any} e entrées de dettesCloture, sans soldes @param {any} avance résultat de charges-avance.js */
export function dettesClotureSur(e, avance) {
  try {
    const nc = (avance && avance.non_calcules) || [];
    return dettesCloture({ ...e, soldes: Object.fromEntries(nc.map((/** @type {any} */ x) => [x.compte, x.fec])) });
  } catch (x) { return { version: VERSION_DETTES_CLOTURE, erreur: `dettes de clôture en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
