// 05/12 (COL5, faille vue le 05/12) : le robot de pointage déclarait d'office « sans facture » tous les débits de FCI et Chelsy :
// aucun débit de société n'était jugé. Ici, chaque débit des relevés d'une société reçoit un statut (mêmes statuts que la
// banque LMNP, api/_banque_juge.js) :
// - décidé : Franck (ou Claude avec preuve) a tranché, clé banque|<compte>|<date>|<montant> ;
// - sans facture : la règle du relevé dit que le papier n'est pas une facture (prêt, virement interne, frais de banque…) ;
// - justifié : papier annuel du contrat (r.annuel, 06/12 ; V5 fin : seulement si le montant du prélèvement est lu sur le papier, au
//   centime : échéance de l'échéancier lu, montant du contrôle ou du nom ; sinon question) ; ou un fichier de la société porte ce montant au centime dans son nom, même tiers,
//   daté dans la fenêtre de son type (V5, api/_rapprochement.js ; un fichier = un débit) ;
//   ou, à défaut, porte le nom du fournisseur, daté à 31 jours au plus, avec un contrôle lu dont le montant est celui du débit au
//   centime (V5 fin, 07/12 : sans contrôle lu, question ; plus jamais « approx ») ;
//   06/12 (COL9) : ou une facture pour 2 à 3 débits (montant du fichier = leur somme), ou 2 fichiers pour 1 débit (somme des 2
//   = le débit) ; chaque fois daté à 45 jours au plus de chaque débit et avec un mot du fournisseur commun ; un fichier ne sert qu'une fois ;
// - à justifier : rien de tout cela.
// 07/12 (COL21) : facture en devise (contrôle lu sur la facture, api/_facture_controle.js) : rapprochée seulement si UN seul débit
// en euros resté à justifier correspond au taux moyen de l'année à ±3 %, daté dans la fenêtre de la facture, même tiers ;
// plusieurs débits possibles (ou un débit visé par plusieurs factures) = question, jamais un choix deviné ; aucun = manque ;
// taux estimé (moyenne BCE pas encore publiée) = « à confirmer ». Fichier contrôlé qui n'existe plus = « fichier disparu ».
// Règle pure, sans réseau (tests/banque-societe.test.js).
import { jugerBanque, STATUTS_BANQUE, statutJuge, couvertureDesLignes, couverturePointage, A_CONFIRMER, A_VERIFIER_CONTROLE } from './_banque_juge.js';
// V5 (06/12) : règles uniques du rapprochement relevé ↔ pièce : montant au centime, fenêtre écrite par type de pièce, tiers
// concordant, somme exacte, une pièce pour une ligne au plus (api/_rapprochement.js)
import { dansFenetre, typePiece, tiersConcorde, tiersDuNom, sommeExacteCentimes, FENETRES, dateDuNom, question, echeanceExacte, registrePieces } from './_rapprochement.js';
import { rapprocherDevise, tauxInfo, lireDevise, CONFIG as CONFIG_FACTURES } from './_facture_controle.js';
import { MOTS_UTILISATEUR } from './_config.js';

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
const MOTS_VIDES_FIXES = /^(carte|prlv|prelevement|europeen|sepa|virement|vers|inst|instantane|web|facture|frais|paiement|cb|achat|from|pour|sarl|sas|ste|des|les|the|com|prl|vir|web|gs|sg|eur|ech|pret|avec|sur|paypal|france|mobile|services|service|payments|payment|europe|online|store|recu|pdf|msg)$/;
const MOTS_VIDES = { test: (/** @type {string} */ w) => MOTS_VIDES_FIXES.test(w) || MOTS_UTILISATEUR.has(w) }; // 07/12 (T13) : mots de l'utilisateur et de ses sociétés lus dans les réglages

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
// une fois ; les papiers annuels ou de contrat ne servent pas. V5 fin (07/12) : somme exacte au centime, même tiers, fenêtre : règle
// exacte, plus « approx ».
const justifierDans = (lignes) => (l, extra) => { const i = lignes.indexOf(l); const { compteProbable, lib, question: _q, candidat: _c, piste: _p, ...b } = l; lignes[i] = { ...b, statut: 'justifié', ...extra }; };
// 1) une facture = somme de 2 ou 3 débits restés « à justifier » (lignes modifiées sur place). 06/12 (COL9 LMNP) : repris par le
// pointage LMNP (robots/pointage_plusieurs.mjs) avec ses propres bornes : fenetre (jours papier-débit), serre (jours entre les
// débits du groupe), accepte(f, l) (papier rangé dans un bien payé par ce compte). Par défaut : bornes des sociétés.
/** @param {any[]} lignes @param {any[]} fs @param {Set<any>} pris @param {(f: any) => void} prendre @param {{ fenetre?: number, serre?: number, accepte?: (f: any, l: any) => boolean, groupeOk?: (ls: any[]) => boolean }} [o] */
export function unPourPlusieurs(lignes, fs, pris, prendre, { fenetre = FENETRES.groupe.apres, serre = 10, accepte = () => true, groupeOk = () => true } = {}) {
  const justifier = justifierDans(lignes);
  for (const f of fs.filter((x) => x.montants.length)) {
    if (pris.has(f)) continue;
    const c = lignes.filter((l) => l.statut === 'à justifier' && proche(f, l, fenetre) && commun(f, l) && tiersOk(f, l) && accepte(f, l)).slice(0, 30), m = grand(f);
    let trouve = null;
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) {
      if (sommeExacteCentimes([cents(c[a].montant), cents(c[b].montant)], m) && serres([c[a], c[b]], serre) && groupeOk([c[a], c[b]]) && motsCommuns(f, [c[a], c[b]]).length) trouve = [c[a], c[b]];
    }
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) for (let d = b + 1; d < c.length && !trouve; d++) {
      if (sommeExacteCentimes([cents(c[a].montant), cents(c[b].montant), cents(c[d].montant)], m) && serres([c[a], c[b], c[d]], serre) && groupeOk([c[a], c[b], c[d]]) && motsCommuns(f, [c[a], c[b], c[d]]).length) trouve = [c[a], c[b], c[d]];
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
 * 07/12 (COL21) : factures en devise ↔ débits en euros. Relecture du 07/12 :
 * - fournisseur : tiers concordant ; pour une marque à plusieurs services (config/factures.json › servicesParMarque : AWS ou achats
 *   Amazon, Workspace ou Ads Google…), le libellé doit dire LE service de la facture, sinon question (jamais rapprochée) ;
 * - taux estimé (moyenne BCE de l'année pas encore publiée) : débit « à confirmer (taux estimé) », jamais « justifié ».
 */
const JUSTIFIANTS = new RegExp(CONFIG_FACTURES.justificatifsSansFacture, 'i'), JAMAIS = new RegExp(CONFIG_FACTURES.jamaisJustificatif, 'i');
const SERVICES = (CONFIG_FACTURES.servicesParMarque || []).map((m) => ({ marque: new RegExp(m.marque, 'i'), services: m.services.map((s) => ({ nom: s.service, fournisseur: new RegExp(s.fournisseur, 'i'), libelles: s.libelles.map((x) => new RegExp(x, 'i')) })) }));
/** Marque à plusieurs services de la facture, et son service s'il est reconnu. @param {any} f @param {any} c */
export function serviceDe(f, c) {
  const t = plat(`${c.fournisseur || ''} ${tiersDuNom(f.nom)}`);
  for (const m of SERVICES) if (m.marque.test(t)) return { marque: m.marque, service: m.services.find((s) => s.fournisseur.test(t)) || null };
  return null;
}
/**
 * Débits (lignes ou opérations) qui peuvent payer une facture en devise : date dans la fenêtre de la facture, même fournisseur,
 * montant converti à ±3 %. precis : le libellé dit le bon service (ou fournisseur sans services) ; imprecis : marque seule.
 * @param {{ f: any, c: any }} x @param {any[]} items
 */
/** @returns {any} */
export function candidatsDevise({ f, c }, items) {
  const montant = Number(c.montant_devise) > 0 ? Number(c.montant_devise) : null;
  if (!montant) return { erreur: `montant en ${c.devise} non lu sur la facture : rapprochement impossible, à vérifier` };
  const mois = /^\d{4}-\d\d$/.test(String(c.periode || '')) ? String(c.periode) : null;
  const periode = f.paye || (f.date ? periodeDe(f) : c.date || (mois ? { du: `${mois}-01`, au: finDuMois(`${mois}-01`) } : null));
  if (!periode) return { erreur: 'date de la facture non lue : rapprochement impossible, à vérifier' };
  const annee = c.annee || Number(String(typeof periode === 'string' ? periode : periode.du).slice(0, 4));
  if (!tauxInfo(c.devise, annee).taux) return { erreur: `taux ${c.devise} inconnu (ni moyenne BCE ni taux estimé en config) : rapprochement impossible, à ajouter`, tauxInconnu: true };
  const tiers = c.fournisseur || tiersDuNom(f.nom), type = f.paye ? 'paye' : typePiece(f.nom), sv = serviceDe(f, c);
  const precis = [], imprecis = [];
  for (const l of items) {
    const lib = plat(l.libelle);
    if (!dansFenetre(type, periode, l.date) || !(tiersConcorde(tiers, l.libelle) || (sv && sv.marque.test(lib)))) continue;
    const r = rapprocherDevise({ montant, devise: c.devise, annee }, l.montant);
    if (!r.ok) continue;
    (!sv || (sv.service && sv.service.libelles.some((re) => re.test(lib))) ? precis : imprecis).push({ l, r });
  }
  return { montant, annee, precis, imprecis, service: sv ? (sv.service ? sv.service.nom : 'service non reconnu sur la facture') : null };
}

/**
 * Rapproche les factures en devise des débits restés « à justifier » (lignes modifiées sur place). Statut par facture :
 * « rapprochée » (un seul débit au bon service, visé par cette seule facture ; « à confirmer » si le taux est estimé),
 * « question » (plusieurs débits, débit visé par plusieurs factures, libellé sans le service, montant ou date non lus),
 * « manque » (aucun débit), « déjà couvert » (le débit qui colle est déjà décidé, sans facture par règle ou justifié par un autre
 * papier : la vraie raison est dite), « taux inconnu ». 2e relecture : toute facture non rapprochée peut être fermée par Franck
 * (decider_gestion, clé « devise|<id du fichier> », raison écrite) : « fermée ». Jamais de choix deviné.
 * @param {any[]} lignes @param {{ f: any, c: any }[]} factures @param {Record<string, string>} [decisions]
 */
export function rapprocherFacturesDevise(lignes, factures, decisions = {}) {
  const tol = (r) => `${r.attendu.toFixed(2).replace('.', ',')} € attendus`;
  const libres = () => lignes.filter((l) => l.statut === 'à justifier');
  const vus = factures.map(({ f, c }) => ({ f, c, base: { fichier: f.nom, ...(f.id ? { cle: `devise|${f.id}` } : {}), devise: c.devise, montant: Number(c.montant_devise) > 0 ? Number(c.montant_devise) : null }, k: candidatsDevise({ f, c }, libres()) }));
  const vise = new Map();
  for (const x of vus) for (const k of x.k.precis || []) vise.set(k.l, (vise.get(k.l) || 0) + 1);
  const debitsDe = (ks) => ks.map(({ l, r }) => ({ cle: l.cle, date: l.date, montant: l.montant, libelle: l.libelle, attendu: r.attendu, ecart: r.ecart, estime: r.estime }));
  const res = vus.map(/** @returns {any} */ (x) => {
    const { k, base } = x;
    if (k.erreur) return { ...base, statut: k.tauxInconnu ? 'taux inconnu' : 'question', raison: k.erreur };
    if (k.precis.length !== 1 || vise.get(k.precis[0].l) > 1) return null; // décidé après les rapprochements sûrs
    const { l, r } = k.precis[0], i = lignes.indexOf(l), { compteProbable: _c, lib: _l, ...lb } = l;
    const devise = { montant: base.montant, devise: base.devise, taux: r.taux, source: r.source, attendu: r.attendu, ecart: r.ecart };
    lignes[i] = r.estime
      ? { ...lb, statut: A_CONFIRMER, justif: base.fichier, devise, raison: `${r.source} : moyenne BCE de l'année pas encore publiée, rapprochement à confirmer (${tol(r)})` }
      : { ...lb, statut: 'justifié', justif: base.fichier, devise };
    return { ...base, statut: 'rapprochée', debit: l.cle, attendu: r.attendu, ecart: r.ecart, taux: r.source, ...(k.service ? { service: k.service } : {}), ...(r.estime ? { aConfirmer: true } : {}) };
  });
  const pris = new Set(res.filter((x) => x && x.debit).map((x) => x.debit));
  const fermer = (y) => (y.statut !== 'rapprochée' && y.cle && decisions[y.cle] ? { ...y, statut: 'fermée', avant: y.statut, decision: decisions[y.cle] } : y);
  const dire = (l) => `débit du ${l.date} de ${Number(l.montant).toFixed(2).replace('.', ',')} € déjà ${l.statut === 'décidé' ? `décidé (${l.raison})` : l.statut === 'sans facture' ? `sans facture par règle (${l.raison})` : `justifié par ${l.justif || 'un autre papier'}`}`;
  return res.map((y, n) => fermer(y || ouverte(n)));
  /** @param {number} n */
  function ouverte(n) {
    const { k, base, f, c } = vus[n];
    const precis = k.precis.filter((x) => !pris.has(x.l.cle)), imprecis = k.imprecis.filter((x) => !pris.has(x.l.cle));
    if (precis.length > 1) return { ...base, statut: 'question', raison: `${precis.length} débits possibles : lequel paie cette facture ?`, debits: debitsDe(precis) };
    if (precis.length === 1) return { ...base, statut: 'question', raison: 'ce débit correspond aussi à une autre facture en devise : laquelle paie-t-il ?', debits: debitsDe(precis) };
    if (imprecis.length) return { ...base, statut: 'question', raison: `le libellé du débit ne dit pas le service de la facture (${k.service}) : est-ce bien ce débit ?`, debits: debitsDe(imprecis) };
    // 2e relecture : le débit qui colle est déjà couvert (décision, règle, autre papier) : la vraie raison, et Franck peut fermer
    const couverts = candidatsDevise({ f, c }, lignes.filter((l) => l.statut !== 'à justifier' && !(l.devise && l.justif === base.fichier)));
    const deja = [...(couverts.precis || []), ...(couverts.imprecis || [])];
    if (deja.length) return { ...base, statut: 'déjà couvert', raison: `${deja.map((x) => dire(x.l)).join(' ; ')} : vérifier ; si c'est bien le paiement de cette facture, la fermer (decider_gestion, cle « ${base.cle || 'devise|<id>'} »)`, debits: debitsDe(deja) };
    return { ...base, statut: 'manque', raison: 'aucun débit à 3 % près du montant converti, même fournisseur, à une date proche de la facture' };
  }
}

/**
 * Factures en devise de la liste, une seule par pièce : même empreinte (contenu), même nom, même papier, ou même contenu lu
 * (devise, montant, fournisseur et date de facture). 2e relecture : même montant et fournisseur mais une date absente = doute :
 * les deux pièces mises de côté et UNE question pour les deux (doutes), jamais deux factures ni un choix deviné.
 * @param {{ f: any, c: any }[]} xs @returns {{ garde: { f: any, c: any }[], doutes: { f: any, c: any }[][] }}
 */
export function uneParPiece(xs) {
  const nomSans = (f) => plat(String(f.nom).replace(/\.\w{2,4}$/, ''));
  const dateDe = (x) => x.f.date || x.c.date || null;
  const contenu = (a, b) => a.c.devise === b.c.devise && Number(a.c.montant_devise) > 0 && Number(a.c.montant_devise) === Number(b.c.montant_devise) && !!a.c.fournisseur && plat(a.c.fournisseur) === plat(b.c.fournisseur || '');
  const meme = (a, b) => (!!a.f.empreinte && a.f.empreinte === b.f.empreinte) || nomSans(a.f) === nomSans(b.f) || memePapier(a.f, b.f) || (contenu(a, b) && !!dateDe(a) && dateDe(a) === dateDe(b));
  const doute = (a, b) => contenu(a, b) && (!dateDe(a) || !dateDe(b));
  const tri = [...xs].sort((a, b) => Number(!/\.pdf$/i.test(a.f.nom)) - Number(!/\.pdf$/i.test(b.f.nom))); // le PDF d'abord
  const uniques = tri.filter((x, i) => !tri.slice(0, i).some((y) => meme(x, y)));
  const doutes = [], vus = new Set();
  for (const a of uniques) {
    if (vus.has(a)) continue;
    const g = [a, ...uniques.filter((b) => b !== a && !vus.has(b) && doute(a, b))];
    if (g.length > 1) { g.forEach((x) => vus.add(x)); doutes.push(g); }
  }
  return { garde: uniques.filter((x) => !vus.has(x)), doutes };
}

// papier lu par son nom : montants, date (jour connu ou non), date de paiement, nom collé, mots du fournisseur
/** @param {{ nom: string, id?: string }} f @returns {any} */
export function fichierBanque(f) {
  const sansExt = String(f.nom).replace(/\.\w{2,4}$/, '');
  // colle : nom aplati sans espaces ni signes, pour le 1 fichier / 1 débit (« OVHcloud », « GoogleWorkspace », « Freemobile »)
  return { ...f, montants: montantsDuNom(f.nom), ...dateDuNom(f.nom), colle: plat(sansExt).replace(/[^a-z0-9]/g, ''), mots: new Set(motsDe(sansExt)) };
}

/**
 * @param {{ operations: any[], fichiers: { nom: string, lien?: string, id?: string }[], regles?: any[], decisions?: Record<string, string>, maintenant?: number, attendue?: boolean, an?: number|string|null, couverture?: { compte?: string, du?: string, au?: string }[]|null, comptes?: any[]|null, nonLus?: any[], controles?: any[]|null, echeanciers?: Record<string, any> }} o
 * operations : [{ compte, date, libelle, montant, sens }] lues sur les relevés ; regles : règles « releves » de la société (première qui répond gagne)
 * controles : contrôles gardés des factures de la société (COL21 ; fichiers disparus : api/_facture_controle.js › facturesDisparues) ;
 * undefined = société sans contrôles (pointage par le nom comme avant) ; null = contrôles non lus (aucun papier par le nom n'est sûr)
 * echeanciers (V5 fin) : { [id ou nom du fichier]: { echeances, mensualite } } lus dans le texte des échéanciers et contrats
 * (api/_rapprochement.js › lireEcheancier) ; un contrôle lu peut aussi porter son échéancier (c.echeancier)
 */
export function jugerDebitsSociete({ operations, fichiers, regles = [], decisions = {}, maintenant = Date.now(), attendue = false, an = null, couverture = null, comptes = null, nonLus = [], controles = undefined, echeanciers = {} }) {
  echeanciers = echeanciers || {}; // relecture du 07/12 : null = aucun échéancier lu
  const debits = (operations || []).filter((o) => o && o.sens === 'debit').sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const fs = (fichiers || []).map(fichierBanque);
  const pris = new Set(), servis = new Set(), lignes = [];
  const prendre = (f) => { for (const x of fs) if (memePapier(f, x)) pris.add(x); };
  // 07/12 (COL21) : facture en devise = rapprochée par sa devise seulement (jamais par son nom, jamais lue comme des euros) ;
  // relecture : ses copies (.msg, même papier, même nom) aussi mises de côté ; une seule facture par pièce ; un débit qu'une
  // facture en devise peut payer n'est jamais pris par le pointage par le nom (les factures en devise passent avant)
  // 2e relecture : pièce dont le contrôle dit devise ≠ EUR (devis en dollars compris) ou « pas une facture » : jamais un justificatif
  // par son nom (mise de côté du pointage par le nom et des groupes) ; papier sans contrôle lu : « à vérifier (contrôle non lu) »
  const parId = new Map(fs.filter((f) => f.id).map((f) => [f.id, f]));
  // D374 : la devise et le montant écrits dans le NOM du fichier (« 4214 THB », « 29,04 USD », « 340,80 € ») passent avant ceux du
  // contrôle lu dans le texte (OCR) : le contrôle avait pris un ticket en bahts pour des dollars ; nom muet ou signe seul (« 340,80 € ») = contrôle gardé (relecture)
  const ctl = (controles || []).filter((c) => c && c.id).map((c) => { const f = parId.get(c.id), n = f ? lireDevise(String(f.nom).replace(/\.\w{2,4}$/, '')) : null; return n && n.devise && n.devise !== c.devise && new RegExp(`\\b${n.devise}\\b`).test(String(f.nom)) ? { ...c, devise: n.devise, montant_devise: n.montant, deviseLue: c.devise, deviseDe: 'nom du fichier' } : c; });
  const ctlDe = new Map(ctl.map((c) => [c.id, c])), pasFacture = (c) => (c.infos || []).includes('pas une facture');
  const enDeviseTous = ctl.filter((c) => parId.has(c.id) && c.devise && c.devise !== 'EUR' && !pasFacture(c)).map((c) => ({ f: parId.get(c.id), c }));
  const { garde: enDevise, doutes } = uneParPiece(enDeviseTous);
  const nomSans = (f) => plat(String(f.nom).replace(/\.\w{2,4}$/, ''));
  const aCote = (f) => { prendre(f); pris.add(f); for (const x of fs) if (nomSans(x) === nomSans(f)) pris.add(x); };
  for (const c of ctl) if (parId.has(c.id) && c.devise && c.devise !== 'EUR') aCote(parId.get(c.id));
  const horsNom = new Set(ctl.filter((c) => parId.has(c.id) && pasFacture(c)).map((c) => parId.get(c.id)));
  // 3e relecture : seuls les vrais justificatifs (quittance, reçu, avis d'échéance, attestation de paiement : liste blanche de
  // config/factures.json) gardent la règle V5 du montant au centime ; tout autre « pas une facture » est mis de côté ; un devis,
  // proforma, quote, estimation ou bon de commande ne justifie jamais un débit (contrôlé ou non)
  for (const f of horsNom) if (!JUSTIFIANTS.test(plat(f.nom))) aCote(f);
  for (const f of fs) if (JAMAIS.test(plat(f.nom))) pris.add(f);
  const viseDevise = new Set(enDevise.flatMap((x) => { const k = candidatsDevise(x, debits); return [...(k.precis || []), ...(k.imprecis || [])].map((y) => y.l); }));
  // V5 fin : montant d'un prélèvement lu sur un papier annuel ou de contrat : son échéance (échéancier lu, une échéance = un débit),
  // la mensualité du contrat lu dans sa période, le montant de son contrôle lu en euros ou un montant de son nom, au centime
  const echeancesPrises = registrePieces();
  // relecture du 07/12 (G2) : le vert est réservé au montant lu dans le TEXTE (échéance ou mensualité) ; un montant pris dans le
  // nom du fichier ou dans le contrôle = question
  // relecture du 07/12 (M-B) : échéance datée = registre `${f.nom}#n` d'echeanceExacte (un débit du 30/04 prend l'échéance du
  // 01/05, pas un « double ») ; mensualité sans tableau = clé `${f.nom}#${mois}` (echeanceExacte aussi). Le doublon = un débit
  // qui aurait pris une échéance si un autre débit ne l'avait pas déjà prise.
  const montantLuSur = (f, o, du, au) => {
    const c = f.id ? ctlDe.get(f.id) : null, e = (f.id && echeanciers[f.id]) || echeanciers[f.nom] || (c && c.echeancier) || null;
    if (!e) return null;
    const x = echeanceExacte({ ...e, du, au }, o, f.nom, echeancesPrises);
    if (x) return { echeance: x.date };
    return echeanceExacte({ ...e, du, au }, o, f.nom, registrePieces()) ? { doublon: true } : null;
  };
  const sansMontant = (f, quoi, o, lu) => {
    const m = cents(o.montant), c = f.id ? ctlDe.get(f.id) : null;
    if (lu && lu.doublon) return question(`${quoi} : l’échéance de ce prélèvement est déjà justifiée par un autre débit ; prélèvement en double ?`, f.nom);
    if (f.montants.includes(m) || (c && c.devise === 'EUR' && cents(c.montant_devise) === m)) return question(`${quoi} : le montant n’est lu que dans le nom du fichier ou son contrôle, pas dans un échéancier ; est-ce bien ce papier ?`, f.nom);
    return question(`${quoi} : le montant de ce prélèvement n’est pas lu sur le papier (échéancier ou mensualité) ; est-ce bien ce papier ?`, f.nom);
  };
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
      // point 3 (07/12) : l'année écrite dans le nom (hors date de tête) gagne : « 2027-02-10 - Attestation 2026 » couvre 2026
      const anNom = (/** @type {any} */ x) => (String(x.nom).replace(/^\d{4}(?:-\d\d){0,2}\s*-\s*/, '').match(/\b20\d\d\b/g) || /** @type {string[]} */ ([]));
      const f = fs.find((x) => re.test(x.nom) && (anNom(x).length ? anNom(x).includes(an) : x.date ? x.date.slice(0, 4) === an : String(x.nom).includes(an)));
      if (f) { servis.add(f); const x = montantLuSur(f, o, `${an}-01-01`, `${an}-12-31`); lignes.push(x && x.echeance ? { ...base, statut: 'justifié', justif: f.nom, annuel: true, ...x } : { ...base, ...sansMontant(f, 'papier annuel du contrat', o, x), annuel: true }); continue; }
      // point 3 (07/12) : papier annuel qui ne sort que l'année suivante (réglage attenduApres = mois de l'année suivante, ex. 4 = fin
      // avril) : « attendu le … » jusqu'à cette date, puis à justifier en retard (api/_banque_juge.js)
      const mois = Number(r.attenduApres);
      if (Number.isInteger(mois) && mois >= 1 && mois <= 12) {
        const fin = new Date(Date.UTC(Number(an) + 1, mois, 0)).toISOString().slice(0, 10);
        lignes.push({ ...base, statut: 'à justifier', annuel: true, attenduLe: fin, question: `papier annuel du contrat (${r.lib || r.annuel}) attendu au plus tard le ${fin.split('-').reverse().join('/')}` });
        continue;
      }
    }
    // contrat permanent (convention de bureau signée une fois) : le contrat daté d'avant le débit le couvre, quelle que soit l'année
    if (r && r.contrat) {
      const re = r.contrat instanceof RegExp ? r.contrat : new RegExp(r.contrat, 'i');
      const f = fs.find((x) => re.test(x.nom) && (!x.date || x.date <= o.date));
      if (f) { servis.add(f); const x = montantLuSur(f, o, f.date || '2000-01-01', '2999-12-31'); lignes.push(x && x.echeance ? { ...base, statut: 'justifié', justif: f.nom, contrat: true, ...x } : { ...base, ...sansMontant(f, 'contrat', o, x), contrat: true }); continue; }
    }
    const m = cents(o.montant);
    const ecart = (f) => (f.paye ? Math.abs(jour(f.paye) - jour(o.date)) : f.date ? Math.abs(jour(f.date) - jour(o.date)) : 46);
    // V5 : même montant au centime, date dans la fenêtre du type de papier (facture, loyer, prélèvement, « PAYEE »), même tiers ;
    // chèque : le relevé ne dit pas le tiers : V5 fin (07/12), question avec le papier du même montant en candidat, jamais justifié
    const cheque = /^ch[eè]que\b/i.test(String(o.libelle || '').trim());
    const parMontant = fs.filter((f) => !pris.has(f) && f.montants.length && grand(f) === m && f.date
      && dansFenetre(f.paye ? 'paye' : typePiece(f.nom, o.libelle), periodeDe(f), o.date) && (cheque || tiersOk(f, o)))
      .sort((a, b) => ecart(a) - ecart(b))[0];
    if (parMontant) { prendre(parMontant); lignes.push(cheque ? { ...base, ...question('chèque : le relevé ne dit pas à qui ; ce papier du même montant est-il le bon ?', parMontant.nom) } : { ...base, statut: 'justifié', justif: parMontant.nom }); continue; }
    const mots = motsDe(o.libelle);
    // 2e relecture : avec des contrôles (sociétés), le papier pris par le nom doit avoir un contrôle lu en euros dont le montant est
    // celui du débit au centime ; contrôle absent, devise ou montant non lus, contrôles non lus = « à vérifier (contrôle non lu) »
    const lu = (f) => { const c = f.id ? ctlDe.get(f.id) : null; return controles === undefined ? 'ok' : !c || c.devise !== 'EUR' || !(Number(c.montant_devise) > 0) ? 'non lu' : cents(c.montant_devise) === m ? 'ok' : 'autre montant'; };
    const parNom = mots.length && !viseDevise.has(o) && fs.find((f) => !pris.has(f) && !horsNom.has(f) && !f.montants.length && f.date && Math.abs(jour(f.date) - jour(o.date)) <= 31 && mots.some((w) => f.colle.includes(w)) && lu(f) !== 'autre montant');
    if (parNom && lu(parNom) === 'non lu') { prendre(parNom); lignes.push({ ...base, statut: A_VERIFIER_CONTROLE, justif: parNom.nom, raison: controles === null ? 'contrôles des factures non lus : montant du papier non vérifié' : 'papier sans contrôle lu (devise ou montant non lus) : montant non vérifié' }); continue; }
    // V5 fin : avec un contrôle lu, le montant lu est celui du débit au centime (règle exacte) ; sans contrôles (société sans contrôle
    // des factures), le nom seul ne dit pas le montant : question avec le papier en candidat
    if (parNom) { prendre(parNom); lignes.push(controles !== undefined ? { ...base, statut: 'justifié', justif: parNom.nom, montantLu: true } : { ...base, ...question('papier du fournisseur sans montant dans son nom : le montant de ce débit n’est pas vérifié ; est-ce bien ce papier ?', parNom.nom) }); continue; }
    lignes.push({ ...base, statut: 'à justifier', ...(r ? { compteProbable: r.compte, lib: r.lib } : {}) });
  }
  const douteuses = doutes.map((g) => ({ fichier: g[0].f.nom, ...(g[0].f.id ? { cle: `devise|${g[0].f.id}` } : {}), devise: g[0].c.devise, montant: Number(g[0].c.montant_devise), statut: 'question', raison: `pièces peut-être identiques (${g.map((x) => x.f.nom).join(', ')}) : même montant et même fournisseur, date absente sur l'une : une seule facture ?`, fichiers: g.map((x) => x.f.nom) }));
  const facturesDevise = [...rapprocherFacturesDevise(lignes, enDevise, decisions), ...douteuses.map((y) => (y.cle && decisions[y.cle] ? { ...y, statut: 'fermée', avant: y.statut, decision: decisions[y.cle] } : y))];
  rapprocherGroupes(lignes, fs.filter((f) => !servis.has(f) && !horsNom.has(f)), pris, prendre);
  // V3 : un mois attendu sans relevé lu = contrôle impossible (couverture des relevés, sinon déduite des opérations, crédits compris)
  const juge0 = jugerBanque(lignes, maintenant, { attendue, an, couverture: couverture || couvertureDesLignes(operations), comptes, nonLus });
  // relecture : facture en devise en question ou en manque = jamais vert (bloquant), comme un débit à confirmer
  const ouvertes = facturesDevise.filter((x) => !['rapprochée', 'fermée'].includes(x.statut)).length;
  const juge = ouvertes && !juge0.bloquant ? { ...juge0, etat: 'bloquant', bloquant: true } : juge0;
  return { ...juge, aJustifier: lignes.filter((l) => statutJuge(l) === 'à justifier'), lignes, ...(facturesDevise.length ? { facturesDevise } : {}) };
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
