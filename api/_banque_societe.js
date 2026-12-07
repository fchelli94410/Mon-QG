// 05/12 (COL5, faille vue le 05/12) : le robot de pointage déclarait d'office « sans facture » tous les débits de FCI et Chelsy :
// aucun débit de société n'était jugé. Ici, chaque débit des relevés d'une société reçoit un statut (mêmes statuts que la
// banque LMNP, api/_banque_juge.js) :
// - décidé : Franck (ou Claude avec preuve) a tranché, clé banque|<compte>|<date>|<montant> ;
// - sans facture : la règle du relevé dit que le papier n'est pas une facture (prêt, virement interne, frais de banque…) ;
// - justifié : papier annuel du contrat (r.annuel, 06/12) ; ou un fichier de la société porte ce montant au centime dans son nom, même tiers,
//   daté dans la fenêtre de son type (V5, api/_rapprochement.js ; un fichier = un débit) ;
//   ou, à défaut, porte le nom du fournisseur, daté à 31 jours au plus (approx) ;
//   06/12 (COL9) : ou une facture pour 2 à 3 débits (montant du fichier = leur somme), ou 2 fichiers pour 1 débit (somme des 2
//   = le débit) ; chaque fois daté à 45 jours au plus de chaque débit et avec un mot du fournisseur commun ; un fichier ne sert qu'une fois ;
// - à justifier : rien de tout cela.
// 07/12 (COL21) : facture en devise (contrôle lu sur la facture, api/_facture_controle.js) : rapprochée seulement si UN seul débit
// en euros resté à justifier correspond au taux moyen de l'année à ±3 %, daté dans la fenêtre de la facture, même tiers ;
// plusieurs débits possibles (ou un débit visé par plusieurs factures) = question, jamais un choix deviné ; aucun = manque ;
// taux estimé (moyenne BCE pas encore publiée) = « à confirmer ». Fichier contrôlé qui n'existe plus = « fichier disparu ».
// Règle pure, sans réseau (tests/banque-societe.test.js).
import { jugerBanque, STATUTS_BANQUE, statutJuge, couvertureDesLignes, couverturePointage } from './_banque_juge.js';
// V5 (06/12) : règles uniques du rapprochement relevé ↔ pièce : montant au centime, fenêtre écrite par type de pièce, tiers
// concordant, somme exacte, une pièce pour une ligne au plus (api/_rapprochement.js)
import { dansFenetre, typePiece, tiersConcorde, tiersDuNom, sommeExacteCentimes, FENETRES, dateDuNom } from './_rapprochement.js';
import { rapprocherDevise } from './_facture_controle.js';

const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000;
const cents = (x) => Math.round(Number(x) * 100);
export const cleBanque = (o) => `banque|${o.compte}|${o.date}|${Number(o.montant).toFixed(2)}`;
// montants écrits dans un nom de fichier : « 23,00 € », « 1 234,56 EUR », « 23.00€ »
// montant avec centimes (« 23,00 € ») ou rond (« 1000 € », 06/12 : reçu de don)
export const montantsDuNom = (nom) => [...String(nom).matchAll(/(?<![\d,.-])(\d{1,3}(?:[  .]\d{3})*|\d+)(?:[,.](\d{2}))?\s*(?:€|eur\b)/gi)].map((m) => Number(m[1].replace(/[  .]/g, '')) * 100 + Number(m[2] || 0));
// date du papier (jour connu ou mois seul) et date de paiement « PAYEE jj-mm-aaaa » : lecteur unique api/_rapprochement.js › dateDuNom
// (relecture V5 du 06/12 : même date pour le même papier dans le pointage LMNP, les notes de frais et les sociétés)
// 06/12 (relecture COL9) : mots trop courants pour désigner un fournisseur (PayPal, « France », « Services »…)
const MOTS_VIDES = /^(carte|prlv|prelevement|europeen|sepa|virement|vers|inst|instantane|web|facture|frais|paiement|cb|achat|from|pour|sarl|fci|sas|ste|des|les|the|com|prl|vir|web|gs|sg|eur|chelli|franck|ech|pret|avec|sur|paypal|france|mobile|services|service|payments|payment|europe|online|store|recu|pdf|msg)$/;

// 06/12 (2e relecture COL9) : mots de catégorie (nature de la dépense, mois) : jamais un nom de fournisseur
const MOTS_CATEGORIE = /^(assurance|assurances|abonnement|abonnements|loyer|loyers|commande|cotisation|cotisations|echeance|echeances|mensualite|facture|factures|ttc|location|charges|reglement|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|jan|janv|fev|fevr|avr|juil|aou|sep|sept|oct|nov|dec)$/;
export const motsDe = (lib) => (plat(lib).match(/[a-z]{3,}/g) || []).filter((w) => !MOTS_VIDES.test(w) && !MOTS_CATEGORIE.test(w));
// groupes : un vrai mot de fournisseur, entier, commun au fichier et à TOUS les débits du groupe (« ovh » ne se trouve pas dans « couvhxx »)
const motsCommuns = (f, ls) => [...f.mots].filter((w) => ls.every((l) => motsDe(l.libelle).includes(w)));
const commun = (f, l) => motsCommuns(f, [l]).length > 0;
const dateRef = (f) => f.paye || f.date;
// V5 : tiers du papier (nom du fichier sans date ni montant) retrouvé dans le libellé du débit
const tiersOk = (f, l) => tiersConcorde(tiersDuNom(f.nom), l.libelle);
// V5 : période du papier (jour connu, ou mois entier) pour la fenêtre de son type
const finDuMois = (d) => { const [a, m] = d.split('-').map(Number); return `${d.slice(0, 7)}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`; };
const periodeDe = (f) => (f.paye ? f.paye : f.jourConnu ? f.date : { du: `${f.date.slice(0, 7)}-01`, au: finDuMois(f.date) });
// fichier « PAYEE jj-mm-aaaa » : 10 jours autour du paiement ; sinon 45 jours autour de sa date
const proche = (f, l, fenetre = 45) => !!dateRef(f) && Math.abs(jour(dateRef(f)) - jour(l.date)) <= (f.paye ? 10 : fenetre);
const grand = (f) => Math.max(...f.montants); // HT et TTC dans le nom : seul le plus grand (TTC) compte
// même papier en deux exemplaires (.pdf et .msg) : même montant, même date (ou même mois si l'un n'a pas le jour), un mot fournisseur commun
export const memePapier = (a, b) => a === b || (!!a.date && !!b.date && (a.montants.length ? grand(a) : 0) === (b.montants.length ? grand(b) : 0)
  && (a.date === b.date || ((!a.jourConnu || !b.jourConnu) && a.date.slice(0, 7) === b.date.slice(0, 7))) && [...a.mots].some((w) => b.mots.has(w)));
const serres = (ls, serre = 10) => { const j = ls.map((l) => jour(l.date)); return Math.max(...j) - Math.min(...j) <= serre; };
// 06/12 (COL9) : rapprochements « une facture pour plusieurs débits » et « deux factures pour un débit », sur les débits restés à justifier.
// Garde-fous (relecture du 06/12) : débits d'un groupe à 10 jours au plus les uns des autres ; un papier en double (.pdf et .msg) compte
// une fois ; les papiers annuels ou de contrat ne servent pas ; justification « approx » (à confirmer), comme le rapprochement par nom.
const justifierDans = (lignes) => (l, extra) => { const i = lignes.indexOf(l); const { compteProbable, lib, ...b } = l; lignes[i] = { ...b, statut: 'justifié', approx: true, ...extra }; };
// 1) une facture = somme de 2 ou 3 débits restés « à justifier » (lignes modifiées sur place). 06/12 (COL9 LMNP) : repris par le
// pointage LMNP (robots/pointage_plusieurs.mjs) avec ses propres bornes : fenetre (jours papier-débit), serre (jours entre les
// débits du groupe), accepte(f, l) (papier rangé dans un bien payé par ce compte). Par défaut : bornes des sociétés.
/** @param {any[]} lignes @param {any[]} fs @param {Set<any>} pris @param {(f: any) => void} prendre @param {{ fenetre?: number, serre?: number, accepte?: (f: any, l: any) => boolean }} [o] */
export function unPourPlusieurs(lignes, fs, pris, prendre, { fenetre = FENETRES.groupe.apres, serre = 10, accepte = () => true } = {}) {
  const justifier = justifierDans(lignes);
  for (const f of fs.filter((x) => x.montants.length)) {
    if (pris.has(f)) continue;
    const c = lignes.filter((l) => l.statut === 'à justifier' && proche(f, l, fenetre) && commun(f, l) && tiersOk(f, l) && accepte(f, l)).slice(0, 30), m = grand(f);
    let trouve = null;
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) {
      if (sommeExacteCentimes([cents(c[a].montant), cents(c[b].montant)], m) && serres([c[a], c[b]], serre) && motsCommuns(f, [c[a], c[b]]).length) trouve = [c[a], c[b]];
    }
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) for (let d = b + 1; d < c.length && !trouve; d++) {
      if (sommeExacteCentimes([cents(c[a].montant), cents(c[b].montant), cents(c[d].montant)], m) && serres([c[a], c[b], c[d]], serre) && motsCommuns(f, [c[a], c[b], c[d]]).length) trouve = [c[a], c[b], c[d]];
    }
    if (!trouve) continue;
    prendre(f);
    const cles = trouve.map((l) => l.cle);
    for (const l of trouve) justifier(l, { justif: f.nom, plusieursDebits: cles });
  }
}
function rapprocherGroupes(lignes, fs, pris, prendre) {
  const restants = () => lignes.filter((l) => l.statut === 'à justifier');
  const justifier = justifierDans(lignes);
  const libres = fs.filter((f) => f.montants.length);
  unPourPlusieurs(lignes, libres, pris, prendre);
  // 2) un débit = somme de 2 fichiers (jamais un papier et son double)
  for (const l of restants()) {
    const m = cents(l.montant);
    const c = libres.filter((f) => !pris.has(f) && proche(f, l) && commun(f, l) && tiersOk(f, l));
    let paire = null;
    for (let a = 0; a < c.length && !paire; a++) for (let b = a + 1; b < c.length && !paire; b++) {
      if (!memePapier(c[a], c[b]) && sommeExacteCentimes([grand(c[a]), grand(c[b])], m) && motsCommuns(c[a], [l]).some((w) => c[b].mots.has(w))) paire = [c[a], c[b]];
    }
    if (!paire) continue;
    paire.forEach(prendre);
    justifier(l, { justif: paire.map((f) => f.nom).join(' + '), justifs: paire.map((f) => f.nom) });
  }
}

/**
 * 07/12 (COL21) : factures en devise ↔ débits en euros restés « à justifier » (lignes modifiées sur place).
 * factures = [{ f: fichier (fichierBanque), c: contrôle gardé ({ devise, montant_devise, annee, fournisseur, date, periode }) }].
 * Rend un statut par facture : « rapprochée » (un seul débit possible, et visé par cette seule facture), « question » (plusieurs
 * débits possibles, débit visé par plusieurs factures, montant ou date non lus), « manque » (aucun débit). Jamais de choix deviné.
 * @param {any[]} lignes @param {{ f: any, c: any }[]} factures
 */
export function rapprocherFacturesDevise(lignes, factures) {
  const tol = (r) => `${r.attendu.toFixed(2).replace('.', ',')} € attendus`;
  const vus = factures.map(/** @returns {any} */ ({ f, c }) => {
    const base = { fichier: f.nom, devise: c.devise, montant: Number(c.montant_devise) > 0 ? Number(c.montant_devise) : null };
    if (!base.montant) return { ...base, statut: 'question', raison: `montant en ${c.devise} non lu sur la facture : rapprochement impossible, à vérifier` };
    const mois = /^\d{4}-\d\d$/.test(String(c.periode || '')) ? String(c.periode) : null;
    const periode = f.paye || (f.date ? periodeDe(f) : c.date || (mois ? { du: `${mois}-01`, au: finDuMois(`${mois}-01`) } : null));
    if (!periode) return { ...base, statut: 'question', raison: 'date de la facture non lue : rapprochement impossible, à vérifier' };
    const annee = c.annee || Number(String(typeof periode === 'string' ? periode : periode.du).slice(0, 4));
    const tiers = c.fournisseur || tiersDuNom(f.nom), type = f.paye ? 'paye' : typePiece(f.nom);
    const candidats = lignes.filter((l) => l.statut === 'à justifier' && dansFenetre(type, periode, l.date) && tiersConcorde(tiers, l.libelle))
      .map((l) => ({ l, r: rapprocherDevise({ montant: Number(base.montant), devise: c.devise, annee }, l.montant) })).filter((x) => x.r.ok);
    return { ...base, annee, candidats };
  });
  const vise = new Map();
  for (const x of vus) for (const k of x.candidats || []) vise.set(k.l, (vise.get(k.l) || 0) + 1);
  return vus.map((x) => {
    if (!x.candidats) return x;
    const { candidats, ...b } = x;
    if (!candidats.length) return { ...b, statut: 'manque', raison: 'aucun débit resté à justifier à 3 % près du montant converti, même fournisseur, à une date proche de la facture' };
    if (candidats.length > 1 || vise.get(candidats[0].l) > 1) {
      const raison = candidats.length > 1 ? `${candidats.length} débits possibles : lequel paie cette facture ?` : 'ce débit correspond aussi à une autre facture en devise : laquelle paie-t-il ?';
      return { ...b, statut: 'question', raison, debits: candidats.map(({ l, r }) => ({ cle: l.cle, date: l.date, montant: l.montant, attendu: r.attendu, ecart: r.ecart, estime: r.estime })) };
    }
    const { l, r } = candidats[0], i = lignes.indexOf(l), { compteProbable: _c, lib: _l, ...lb } = l;
    const devise = { montant: b.montant, devise: b.devise, taux: r.taux, source: r.source, attendu: r.attendu, ecart: r.ecart };
    lignes[i] = { ...lb, statut: 'justifié', justif: b.fichier, devise, ...(r.estime ? { approx: true, raisonApprox: `${r.source} : moyenne BCE de l'année pas encore publiée, à confirmer (${tol(r)})` } : {}) };
    return { ...b, statut: 'rapprochée', debit: l.cle, attendu: r.attendu, ecart: r.ecart, taux: r.source, ...(r.estime ? { aConfirmer: true } : {}) };
  });
}

// papier lu par son nom : montants, date (jour connu ou non), date de paiement, nom collé, mots du fournisseur
/** @param {{ nom: string, id?: string }} f @returns {any} */
export function fichierBanque(f) {
  const sansExt = String(f.nom).replace(/\.\w{2,4}$/, '');
  // colle : nom aplati sans espaces ni signes, pour le 1 fichier / 1 débit (« OVHcloud », « GoogleWorkspace », « Freemobile »)
  return { ...f, montants: montantsDuNom(f.nom), ...dateDuNom(f.nom), colle: plat(sansExt).replace(/[^a-z0-9]/g, ''), mots: new Set(motsDe(sansExt)) };
}

/**
 * @param {{ operations: any[], fichiers: { nom: string, lien?: string, id?: string }[], regles?: any[], decisions?: Record<string, string>, maintenant?: number, attendue?: boolean, an?: number|string|null, couverture?: { compte?: string, du?: string, au?: string }[]|null, comptes?: any[]|null, nonLus?: any[], controles?: any[]|null, listeComplete?: boolean }} o
 * operations : [{ compte, date, libelle, montant, sens }] lues sur les relevés ; regles : règles « releves » de la société (première qui répond gagne)
 * controles : contrôles gardés des factures de la société (COL21) ; listeComplete : tous les dossiers de l'année lus sans erreur
 */
export function jugerDebitsSociete({ operations, fichiers, regles = [], decisions = {}, maintenant = Date.now(), attendue = false, an = null, couverture = null, comptes = null, nonLus = [], controles = null, listeComplete = false }) {
  const debits = (operations || []).filter((o) => o && o.sens === 'debit').sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const fs = (fichiers || []).map(fichierBanque);
  const pris = new Set(), servis = new Set(), lignes = [];
  // 07/12 (COL21) : facture en devise = rapprochée par sa devise seulement (jamais par son nom, jamais lue comme des euros) ;
  // contrôle d'un fichier qui n'est plus dans les dossiers de l'année (tous lus) = « fichier disparu »
  const parId = new Map(fs.filter((f) => f.id).map((f) => [f.id, f])), ctl = (controles || []).filter((c) => c && c.id);
  const enDevise = ctl.filter((c) => parId.has(c.id) && c.devise && c.devise !== 'EUR').map((c) => ({ f: parId.get(c.id), c }));
  for (const { f } of enDevise) pris.add(f);
  const disparues = listeComplete && an != null ? ctl.filter((c) => !parId.has(c.id) && Number(c.annee) === Number(an)).map((c) => ({ id: c.id, nom: c.nom })) : [];
  const prendre = (f) => { for (const x of fs) if (memePapier(f, x)) pris.add(x); };
  const regleDe = (o) => regles.find((r) => r && r.re && (!r.comptes || r.comptes.includes(o.compte)) && (!r.sens || r.sens === 'debit') && (r.re instanceof RegExp ? r.re : new RegExp(r.re, 'i')).test(o.libelle));
  for (const o of debits) {
    const cle = cleBanque(o), base = { cle, compte: o.compte, date: o.date, montant: o.montant, libelle: o.libelle, sens: 'debit' };
    if (decisions[cle]) { lignes.push({ ...base, statut: 'décidé', raison: decisions[cle] }); continue; }
    const r = regleDe(o);
    if (r && r.piece === false) { lignes.push({ ...base, statut: 'sans facture', raison: r.raison || r.lib }); continue; }
    // 06/12 : contrat payé chaque mois (prévoyance, mutuelle, loyer) : un papier de l'année du contrat (attestation annuelle,
    // bail, échéancier) couvre tous ses prélèvements de l'année ; r.annuel = mots du nom de ce papier
    if (r && r.annuel) {
      const re = r.annuel instanceof RegExp ? r.annuel : new RegExp(r.annuel, 'i'), an = String(o.date).slice(0, 4);
      const f = fs.find((x) => re.test(x.nom) && (x.date ? x.date.slice(0, 4) === an : String(x.nom).includes(an)));
      if (f) { servis.add(f); lignes.push({ ...base, statut: 'justifié', justif: f.nom, annuel: true }); continue; }
    }
    // contrat permanent (convention de bureau signée une fois) : le contrat daté d'avant le débit le couvre, quelle que soit l'année
    if (r && r.contrat) {
      const re = r.contrat instanceof RegExp ? r.contrat : new RegExp(r.contrat, 'i');
      const f = fs.find((x) => re.test(x.nom) && (!x.date || x.date <= o.date));
      if (f) { servis.add(f); lignes.push({ ...base, statut: 'justifié', justif: f.nom, contrat: true }); continue; }
    }
    const m = cents(o.montant);
    const ecart = (f) => (f.paye ? Math.abs(jour(f.paye) - jour(o.date)) : f.date ? Math.abs(jour(f.date) - jour(o.date)) : 46);
    // V5 : même montant au centime, date dans la fenêtre du type de papier (facture, loyer, prélèvement, « PAYEE »), même tiers ;
    // chèque : le relevé ne dit pas le tiers, justifié « approx » (à confirmer), jamais sûr
    const cheque = /^ch[eè]que\b/i.test(String(o.libelle || '').trim());
    const parMontant = fs.filter((f) => !pris.has(f) && f.montants.length && grand(f) === m && f.date
      && dansFenetre(f.paye ? 'paye' : typePiece(f.nom, o.libelle), periodeDe(f), o.date) && (cheque || tiersOk(f, o)))
      .sort((a, b) => ecart(a) - ecart(b))[0];
    if (parMontant) { prendre(parMontant); lignes.push({ ...base, statut: 'justifié', justif: parMontant.nom, ...(cheque ? { approx: true, raisonApprox: 'chèque : tiers absent du relevé' } : {}) }); continue; }
    const mots = motsDe(o.libelle);
    const parNom = mots.length && fs.find((f) => !pris.has(f) && !f.montants.length && f.date && Math.abs(jour(f.date) - jour(o.date)) <= 31 && mots.some((w) => f.colle.includes(w)));
    if (parNom) { prendre(parNom); lignes.push({ ...base, statut: 'justifié', justif: parNom.nom, approx: true }); continue; }
    lignes.push({ ...base, statut: 'à justifier', ...(r ? { compteProbable: r.compte, lib: r.lib } : {}) });
  }
  const facturesDevise = rapprocherFacturesDevise(lignes, enDevise);
  rapprocherGroupes(lignes, fs.filter((f) => !servis.has(f)), pris, prendre);
  // V3 : un mois attendu sans relevé lu = contrôle impossible (couverture des relevés, sinon déduite des opérations, crédits compris)
  const juge = jugerBanque(lignes, maintenant, { attendue, an, couverture: couverture || couvertureDesLignes(operations), comptes, nonLus });
  return { ...juge, aJustifier: lignes.filter((l) => statutJuge(l) === 'à justifier'), lignes, ...(facturesDevise.length ? { facturesDevise } : {}), ...(disparues.length ? { facturesDisparues: disparues } : {}) };
}

// 06/12 (COL5 perso) : les relevés perso (BRED, compte courant Crédit Agricole) sont déjà lus et pointés débit par débit par le robot
// du pointage LMNP (robots/pointage.mjs) ; l'outil perso reprend ce résultat (« Pointage bancaire.json ») au lieu de relire les PDF,
// sans rejuger. rcfg = config/perso.json « releves » :
// - comptes : comptes du pointage qui sont des comptes perso (BRED, Crédit Agricole, et les mixtes N26, Société Générale, Trade Republic) ;
// - perso : raisons « sans facture » du pointage qui sont du perso (virements entre comptes, prêt, frais bancaires, dépenses perso).
// Un débit perso garde son statut ; un débit décidé « perso » aussi ; un débit sans statut connu est compté « sans statut » (bloquant) ;
// tout autre débit (papier LMNP, à justifier, décidé LMNP ou société) n'entre pas dans les chiffres perso : seulement dénombré dans
// voirLmnp, il reste jugé et tranché dans l'outil LMNP.
/** @param {any} pointage contenu de « Pointage bancaire.json » @param {any} rcfg @param {number} [maintenant] @param {{ attendue?: boolean, an?: number|string|null }} [o] */
export function jugerDebitsPerso(pointage, rcfg, maintenant = Date.now(), { attendue = false, an = null } = {}) {
  // comptes : nom, ou { compte, ouvert, ferme } (config/perso.json › releves.comptes) ; le nom sert au tri des lignes
  const declares = (rcfg && rcfg.comptes) || [], comptes = declares.map((c) => (typeof c === 'string' ? c : String((c && c.compte) || '')));
  const raisonPerso = rcfg && rcfg.perso ? (rcfg.perso instanceof RegExp ? rcfg.perso : new RegExp(rcfg.perso, 'i')) : /^$/;
  const duCompte = (l) => comptes.some((c) => String(l.compte || '') === c || String(l.compte || '').startsWith(c + ' '));
  const lignes = [], voirLmnp = { total: 0, aJustifier: 0, enRetard: 0 }, autres = [];
  // 06/12 (fin COL5 perso) : comptes pointés mais pas repris ici (LCL, bunq) : listés avec leur raison et leurs débits, jamais tus
  const nonRepris = ((rcfg && rcfg.nonRepris) || []).map((n) => ({ compte: n.compte, raison: n.raison, debits: 0 }));
  for (const l of ((pointage && pointage.lignes) || [])) {
    if (!l || l.sens === 'credit') continue;
    if (!duCompte(l)) { const n = nonRepris.find((x) => String(l.compte || '') === x.compte || String(l.compte || '').startsWith(x.compte + ' ')); if (n) n.debits++; continue; }
    const perso = (l.statut === 'sans facture' && raisonPerso.test(String(l.raison || ''))) || (l.statut === 'décidé' && /^perso/i.test(String(l.raison || '')));
    if (perso || !STATUTS_BANQUE.has(l.statut)) { lignes.push(l); continue; }
    voirLmnp.total++;
    if (statutJuge(l) === 'à justifier') { voirLmnp.aJustifier++; autres.push(l); }
  }
  // un « à justifier » de plus de 45 jours sur un compte perso bloque aussi le perso (il peut être perso tant qu'il n'est pas tranché)
  voirLmnp.enRetard = jugerBanque(autres, maintenant).enRetard.length;
  // V3 : couverture compte par compte des comptes perso (relevés lus par le robot, sinon débits LMNP compris et entrées) ;
  // un relevé perso que le robot n'a pas pu lire est dit (relevesNonLus)
  const couverture = couverturePointage(pointage).filter((c) => duCompte(c));
  const nonLus = ((pointage && pointage.relevesNonLus) || []).filter((r) => r && duCompte(r));
  const juge = jugerBanque(lignes, maintenant, { attendue, an, couverture, comptes: declares, nonLus });
  return { ...juge, bloquant: juge.bloquant || voirLmnp.enRetard > 0, aJustifier: [], voirLmnp, nonRepris, maj: (pointage && pointage.maj) || null, source: 'pointage LMNP', lignes };
}
