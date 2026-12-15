// Lot F1 (D110, 14/12/2026) : Accueil et Résultats d'une société à l'IS au modèle de la location meublée (écrans LMNP v8 validés).
// Pur et testé (tests/compta-tresorerie-societe.test.js), centimes entiers. Deux chiffres, chacun d'une seule source :
//  - trésorerie nette = mouvements des comptes bancaires LUS sur les relevés (api/_ecritures.js › comptaTenue › reelles), hors
//    virements entre les comptes de la société et hors placements (titres, dépôts) dits à part « non comptés » (le choix de les
//    compter revient au propriétaire : docs/DECISIONS.md D110) ; un compte lu moins loin que le dernier mois clos = incomplet ;
//  - résultat comptable : année close = LU (décision d'affectation signée, config › approbation › decisionsLues), contrôlé
//    contre le grand livre (balance de la config) ; année en cours = produits − charges des écritures tirées des relevés,
//    « provisoire » une fois la coupure de fin d'année d'avant reprise au 1er janvier (lot F4, D111), « à vérifier » tant qu'un
//    solde de coupure n'est pas repris ; écritures supposées (plus-value sur titres) jamais comptées, dites à part. Relecture
//    F1+F4 (14/12) : produits − charges des comptes 6 et 7 du FEC produit (hors EST), une seule source avec la liasse provisoire ;
//    « à vérifier » avec ses raisons (supposée, à classer, erreur de tenue, écart des relevés, coupure non reprise).
// Rien n'est deviné : une source absente = null et une alerte, jamais 0. Comptes et familles : config/plan-comptable-societe.json.
import { createRequire } from 'node:module';
import { dernierMoisClos } from './_compta_cashflow.js';
import { resultatDe } from './_ecritures.js';
import { parseFEC } from './_fec.js';
import '../public/compta-ui.js';

const req = createRequire(import.meta.url);
/** Plan comptable général pour une société (chemin écrit en entier : Vercel embarque le fichier). */
export const PLAN_SOCIETE = req('../config/plan-comptable-societe.json');
const ui = /** @type {any} */ (globalThis).ComptaUI;
const cts = (/** @type {any} */ v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : null);
const jfr = (/** @type {string} */ d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
const eurs = (/** @type {number} */ c) => ui.eur(c / 100);
const commence = (/** @type {string} */ n, /** @type {string[]} */ P) => (P || []).some((p) => String(n).startsWith(p));

/** Famille d'un compte : préfixe le plus long de la configuration ; sans famille = le compte lui-même (jamais deviné). */
export function familleDe(compte, plan = PLAN_SOCIETE) {
  const f = [...(plan.familles || [])].filter((x) => String(compte).startsWith(x.prefixe)).sort((a, b) => b.prefixe.length - a.prefixe.length)[0];
  return f ? { cle: f.prefixe, nom: f.nom, ...(f.nomEcran ? { nomEcran: f.nomEcran } : {}) } : { cle: String(compte), nom: `Compte ${compte} (famille non définie)` };
}

/** Années closes d'une société : décision d'affectation signée lue, avec sa source (config › approbation › decisionsLues). */
export function anneesClosesSociete(cfg) {
  const D = (cfg && cfg.approbation && cfg.approbation.decisionsLues) || {};
  return Object.fromEntries(Object.entries(D).filter(([a, x]) => /^\d{4}$/.test(a) && x && typeof x.resultat === 'number' && String(x.source || '').trim()).map(([a]) => [a, true]));
}

/**
 * Trésorerie nette d'une société pour l'année an, jusqu'à la fin du dernier mois clos.
 * @param {{ an: number, aujourdhui: string, tenue: any, comptes: string[], noms?: Record<string, string>, balancePrec: any[] | null, plan?: any, close?: boolean }} p
 * tenue = sortie de comptaTenue (null = relevés non lus) ; comptes = comptes bancaires de la configuration (releves.comptes).
 */
export function tresorerieSociete({ an, aujourdhui, tenue, comptes, noms = {}, balancePrec, plan = PLAN_SOCIETE, close = false }) {
  const M = dernierMoisClos(an, aujourdhui);
  const TR = plan.tresorerie || {};
  const banques = new Set(comptes || []);
  const estBanque = (/** @type {string} */ c) => banques.has(String(c)) || (TR.banque && String(c).startsWith(TR.banque));
  const lus = (tenue && tenue.releves && Array.isArray(tenue.releves.comptes)) ? tenue.releves.comptes : [];
  const alertes = [], sources = [];
  const vide = { an, dernierMoisClos: M, total: { entrees: null, sorties: null, reste: null, complet: false, familles: [] }, mois: Array.from({ length: M }, (_, i) => ({ mois: `${an}-${String(i + 1).padStart(2, '0')}`, entrees: null, sorties: null, reste: null, complet: false })), comptes: [], placements: { achats: null, ventes: null, net: null, lignes: [] }, internes: { net: null, lignes: [] }, lignes: [], alertes, sources, controle: null };
  if (!tenue || !Array.isArray(tenue.reelles) || !lus.length) {
    // FAIBLE 7 (relecture F1) : année close : les relevés ne sont pas relus, rien à déposer
    if (close) { alertes.push({ texte: `Année close : trésorerie ${an} non recalculée`, detail: `résultat ${an} lu dans la décision d’affectation signée ; les relevés d’une année close ne sont pas relus par l’appli.` }); return vide; }
    alertes.push({ texte: `Relevés ${an} pas lus : trésorerie à vérifier`, detail: tenue && tenue.erreurs && tenue.erreurs.length ? tenue.erreurs.join(' ; ') : `aucun relevé bancaire ${an} lu par l’appli (OneDrive, dossier des relevés de la société)` });
    return vide;
  }
  const depart = (/** @type {string} */ c) => { const x = (balancePrec || []).find((y) => String(y.num) === String(c)); return x ? cts(x.solde) : null; };
  const libBalance = (/** @type {string} */ c) => { const x = (balancePrec || []).find((y) => String(y.num) === String(c)); return x ? String(x.nom || x.lib || '') : ''; }; // D121 (C3, R-6) : nom d'écran lu en config (nom), sinon libellé de la balance
  // Lignes : chaque mouvement d'un compte bancaire (une opération entre deux comptes bancaires compte deux mouvements)
  const lignes = [], internes = [], placements = [];
  for (const o of tenue.reelles) {
    const c = cts(o.montant);
    if (c === null) continue;
    for (const [banque, autre, signe] of [[o.debit, o.credit, 1], [o.credit, o.debit, -1]]) {
      if (!estBanque(banque)) continue;
      const m = Number(String(o.date).slice(5, 7));
      const l = { date: o.date, m, libelle: String(o.libelle || ''), montant: signe * c, banque: String(banque), compte: String(autre), journal: o.journal, source: String(o.piece || '') };
      if (estBanque(autre) || commence(autre, TR.internes)) internes.push(l);
      else if (commence(autre, TR.placements)) placements.push(l);
      else { const f = familleDe(autre, plan); lignes.push({ ...l, famille: f.cle, familleNom: f.nom, ...(f.nomEcran ? { familleEcran: f.nomEcran } : {}) }); }
    }
  }
  const dansPeriode = (/** @type {any} */ l) => l.m >= 1 && l.m <= M;
  const somme = (/** @type {any[]} */ L) => L.reduce((a, l) => a + l.montant, 0);
  // Couverture : un compte est complet pour le mois m s'il est lu jusqu'à la fin de m (date du dernier relevé enchaîné)
  const finMois = (/** @type {number} */ m) => new Date(Date.UTC(an, m, 0)).toISOString().slice(0, 10);
  const parCompte = new Map(lus.map((/** @type {any} */ c) => [String(c.compte), c]));
  const couvre = (/** @type {string} */ c, /** @type {number} */ m) => { const x = parCompte.get(c); return !!(x && x.jusquau && String(x.jusquau) >= finMois(m)); };
  const mois = Array.from({ length: M }, (_, i) => {
    const m = i + 1, L = lignes.filter((l) => l.m === m);
    const e = somme(L.filter((l) => l.montant > 0)), s = -somme(L.filter((l) => l.montant < 0));
    return { mois: `${an}-${String(m).padStart(2, '0')}`, entrees: e, sorties: s, reste: e - s, complet: (comptes || []).every((c) => couvre(c, m)) };
  });
  const P = lignes.filter(dansPeriode);
  const entrees = somme(P.filter((l) => l.montant > 0)), sorties = -somme(P.filter((l) => l.montant < 0));
  const fam = new Map();
  for (const l of P.filter((x) => x.montant < 0)) { const f = fam.get(l.famille) || { cle: l.famille, nom: l.familleNom, ...(l.familleEcran ? { nomEcran: l.familleEcran } : {}), montant: 0 }; f.montant -= l.montant; fam.set(l.famille, f); }
  const familles = [...fam.values()].sort((a, b) => b.montant - a.montant);
  const PP = placements.filter(dansPeriode), PI = internes.filter(dansPeriode);
  const listeComptes = (comptes || []).map((c) => {
    const x = parCompte.get(String(c));
    const L = P.filter((l) => l.banque === c);
    const e = somme(L.filter((l) => l.montant > 0)), s = -somme(L.filter((l) => l.montant < 0));
    const complet = M > 0 && couvre(c, M);
    return { compte: c, nom: libBalance(c), ...(noms[c] ? { titre: noms[c] } : {}), lu: !!x, entrees: x ? e : null, sorties: x ? s : null, reste: x ? e - s : null, internes: x ? somme(PI.filter((l) => l.banque === c)) : null, placements: x ? somme(PP.filter((l) => l.banque === c)) : null,
      solde: x ? cts(x.solde) : null, depart: depart(c), jusquau: x ? x.jusquau : null, releves: x ? x.nombre : 0, complet };
  });
  // Ce qui manque : un compte lu moins loin que le dernier mois clos (mois listés), ou pas lu du tout
  for (const c of listeComptes) {
    if (!M || c.complet) continue;
    const manquants = Array.from({ length: M }, (_, i) => i + 1).filter((m) => !couvre(c.compte, m)).map((m) => `${an}-${String(m).padStart(2, '0')}`);
    alertes.push(c.lu
      ? { texte: `Compte ${c.compte} : relevés de ${ui.moisGroupes(manquants)} à déposer`, detail: `relevés lus jusqu’au ${jfr(c.jusquau)} ; un compte sans mouvement n’a parfois pas de relevé : à confirmer avant de compter le mois comme complet.` }
      : { texte: `Compte ${c.compte} : relevés ${an} pas lus`, detail: 'aucun relevé lu pour ce compte : ses mouvements manquent à la trésorerie.' });
  }
  if (tenue.releves && Array.isArray(tenue.releves.aClasser) && tenue.releves.aClasser.length) alertes.push({ texte: `${tenue.releves.aClasser.length} opération(s) à classer`, detail: 'comptées dans la famille « à classer » tant qu’une règle ne les range pas (onglet Papiers).' });
  // Contrôle au centime (MOYEN 3, relecture F1) : la somme des écritures des comptes 512 tirées des relevés (trésorerie + virements
  // internes + placements) = soldes imprimés sur les derniers relevés − soldes de départ (balance N-1). Il prouve que les relevés sont
  // lus en entier, sans ligne perdue ni doublée ; il ne contrôle PAS le classement des lignes (une ligne mal rangée garde le total).
  const variation = listeComptes.filter((c) => c.lu && c.solde !== null && c.depart !== null).reduce((a, c) => a + /** @type {number} */ (c.solde) - /** @type {number} */ (c.depart), 0);
  const mouvements = somme(lignes) + somme(internes) + somme(placements);
  const departLu = listeComptes.filter((c) => c.lu).every((c) => c.depart !== null);
  const controle = departLu ? { variationSoldes: variation, mouvements, egal: variation === mouvements } : null;
  if (controle && !controle.egal) alertes.push({ texte: 'Écart entre les relevés et leurs soldes : à vérifier', detail: `mouvements lus ${eurs(mouvements)}, variation des soldes ${eurs(variation)}.` });
  for (const c of listeComptes.filter((x) => x.lu)) sources.push(`Compte ${c.compte}${c.nom ? ` (${c.nom})` : ''} : ${c.releves} relevé(s) lu(s) jusqu’au ${jfr(c.jusquau)}, solde ${c.solde === null ? 'à vérifier' : eurs(c.solde)} retrouvé au centime${c.depart === null ? '' : ` ; départ ${eurs(c.depart)} (balance ${an - 1} du grand livre)`}.`);
  const totalComplet = M > 0 && mois.every((x) => x.complet) && !alertes.length;
  const pa = PP.filter((l) => l.montant < 0), pv = PP.filter((l) => l.montant > 0);
  return { an, dernierMoisClos: M, total: { entrees, sorties, reste: entrees - sorties, complet: totalComplet, familles }, mois, comptes: listeComptes,
    placements: { achats: -somme(pa), ventes: somme(pv), net: somme(PP), lignes: PP }, internes: { net: somme(PI), lignes: PI }, lignes, alertes, sources, controle };
}

/** Charges de classe 6 par famille, en centimes (débit positif) : [{ cle, nom, montant }]. */
function famillesCharges(/** @type {{ compte: string, montant: number }[]} */ mvts, plan) {
  const fam = new Map();
  for (const x of mvts) { if (!/^6/.test(x.compte) || !x.montant) continue; const f = familleDe(x.compte.slice(0, 2), plan); const o = fam.get(f.cle) || { ...f, montant: 0 }; o.montant += x.montant; fam.set(f.cle, o); }
  return [...fam.values()].sort((a, b) => a.cle.localeCompare(b.cle));
}

/**
 * Résultat comptable d'une société pour l'année an (centimes, + = bénéfice, − = perte).
 * Année close (décision signée lue) : LU, contrôlé contre la balance du grand livre ; sinon, écritures tirées des relevés, provisoire.
 * @param {{ an: number, cfg: any, tenue?: any, estimations?: { compte: string, lib?: string, montant: number }[], plan?: any, controle?: { egal: boolean } | null }} p
 * controle = contrôle des relevés de tresorerieSociete (même source), écart = « à vérifier »
 */
export function resultatSociete({ an, cfg, tenue = null, estimations = [], plan = PLAN_SOCIETE, controle = null }) {
  const aVerifier = [];
  const dec = ((cfg && cfg.approbation && cfg.approbation.decisionsLues) || {})[String(an)];
  const liasse = cfg && cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an)];
  const fisc = cfg && cfg[`annee${an}`] && cfg[`annee${an}`].fiscal;
  if (anneesClosesSociete(cfg)[an]) {
    const r = /** @type {number} */ (cts(dec.resultat));
    const gl = liasse && Array.isArray(liasse.balance) ? -resultatDe(liasse.balance) : null;
    const controle = gl === null ? null : { grandLivre: gl, egal: gl === r };
    if (gl === null) aVerifier.push({ texte: `Grand livre ${an} pas en config : contrôle à faire`, detail: 'résultat lu dans la décision signée seulement.' });
    else if (gl !== r) aVerifier.push({ texte: `Décision signée ≠ grand livre ${an} : à vérifier`, detail: `décision ${eurs(r)}, balance du grand livre ${eurs(gl)} (écart ${eurs(r - gl)}).` });
    const familles = liasse && Array.isArray(liasse.balance) ? famillesCharges(liasse.balance.map((/** @type {any} */ x) => ({ compte: String(x.num), montant: cts(x.solde) || 0 })), plan) : [];
    return { an, lu: true, provisoire: false, resultat: r, source: String(dec.source), sourceGrandLivre: liasse ? String(liasse.source || '') : null, controle, familles,
      fiscal: fisc && typeof fisc.resultat === 'number' ? { resultat: /** @type {number} */ (cts(fisc.resultat)), source: `${String((cfg[`annee${an}`] || {}).source || 'liasse')} : résultat fiscal (2033-B)` } : null, aVerifier };
  }
  if (!tenue || !Array.isArray(tenue.reelles) || !tenue.reelles.length) {
    aVerifier.push({ texte: `Résultat ${an} pas calculable : à vérifier`, detail: `ni décision d’affectation ${an} signée, ni écritures ${an} tirées des relevés.` });
    return { an, lu: false, provisoire: true, statut: 'à vérifier', raisons: [`ni décision signée ni relevés ${an} lus`], resultat: null, produits: null, charges: null, familles: [], extournes: null, points: [], aVerifier };
  }
  // MOYEN 5 (relecture F1+F4, 14/12) : UNE source, le FEC produit par comptaTenue : produits − charges de ses comptes 6 et 7, hors
  // estimations (journal EST). La reprise de la coupure (journal EXT) y est une fois ; une opération refusée par « passer » n'y est pas
  // (et met « à vérifier » : erreur de tenue). Les écritures supposées (plus-value sur titres) ne sont pas passées au FEC (MOYEN 4) :
  // listées à part dans tenue.supposees, « à vérifier ».
  const fec = tenue.texte ? parseFEC(String(tenue.texte), { details: true }) : null;
  const mvts = fec && Array.isArray(fec.detail) ? fec.detail.filter((x) => x.journal !== 'EST' && /^[67]/.test(x.compte)).map((x) => ({ compte: String(x.compte), montant: x.debit - x.credit })) : null;
  if (!mvts) {
    aVerifier.push({ texte: `Résultat ${an} pas calculable : à vérifier`, detail: 'FEC de la comptabilité tenue absent.' });
    return { an, lu: false, provisoire: true, statut: 'à vérifier', raisons: ['FEC de l’année absent'], resultat: null, produits: null, charges: null, familles: [], extournes: null, points: [], aVerifier };
  }
  const produits = -mvts.filter((x) => /^7/.test(x.compte)).reduce((a, x) => a + x.montant, 0);
  const charges = mvts.filter((x) => /^6/.test(x.compte)).reduce((a, x) => a + x.montant, 0);
  const exclues = Array.isArray(tenue.supposees) ? tenue.supposees : [];
  for (const o of exclues) {
    const pv = /^767/.test(String(o.credit)) || /^Plus-value/.test(String(o.libelle));
    aVerifier.push({ texte: pv ? 'Plus-value sur titres non comptée : suppose tous les titres vendus, à vérifier' : 'Écriture supposée non comptée : à vérifier',
      detail: `${o.libelle} ${eurs(/** @type {number} */ (cts(o.montant)))} (${o.debit} / ${o.credit}) : ${o.suppose || o.piece}` });
  }
  // Coupure de fin de l'année d'avant (lot F4, D111) : reprise au 1er janvier par comptaTenue (écritures lues dans le grand livre) ;
  // sans reprise rendue, chaque compte de coupure non nul de la balance an−1 reste « non repris ». Un solde non repris = « à vérifier ».
  const prec = cfg && cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an - 1)];
  const coupure = [...(plan.coupure || []), ...(((cfg && cfg.coupureAutres) || {}).comptes || [])];
  const points = [];
  let nonRepris, extournes = null;
  if (tenue.coupure) {
    nonRepris = (tenue.coupure.nonRepris || []).map((/** @type {any} */ x) => ({ num: x.compte, lib: x.lib, c: x.reste, raison: x.raison }));
    const ops = (tenue.coupure.operations || []);
    extournes = { effet: tenue.coupure.effetResultat, source: tenue.coupure.source, lignes: ops.map((/** @type {any} */ o) => ({ piece: o.piece, libelle: o.libelle, debit: o.debit, credit: o.credit, montant: cts(o.montant) })) };
    for (const a of tenue.coupure.anciens || []) points.push({ texte: `Solde ancien gardé sur ${a.compte}`, detail: `${a.compte} : ${eurs(a.montant)}, ${a.libelle} : pas une écriture de fin ${an - 1}, non repris ; à apurer avec le cabinet.` });
  } else nonRepris = prec && Array.isArray(prec.balance) ? prec.balance.filter((/** @type {any} */ x) => commence(String(x.num), coupure) && cts(x.solde)).map((/** @type {any} */ x) => ({ num: String(x.num), lib: x.lib || '', c: cts(x.solde), raison: 'pas repris' })) : [];
  if (nonRepris.length) aVerifier.push({ texte: `Écritures de fin ${an - 1} pas toutes reprises`, detail: `${nonRepris.map((x) => `${x.num} ${x.lib || ''} ${eurs(Math.abs(/** @type {number} */ (x.c)))} (${x.raison})`).join(' ; ')} : à reprendre au 1er janvier ${an} avant d’arrêter le résultat.` });
  const est = (estimations || []).filter((x) => x && /^[67]/.test(String(x.compte)) && typeof x.montant === 'number' && x.montant);
  if (est.length) aVerifier.push({ texte: 'Estimations de l’appli non comptées', detail: `${est.map((x) => `${x.compte} ${x.lib || ''} ${eurs(Math.abs(x.montant))}`).join(' ; ')} : à passer à la clôture.` });
  // MOYEN 2 (relecture F1+F4) : une seule date, celle de la compta tenue : relevés lus jusqu'au plus tôt des comptes
  const jusquau = tenue.releves && tenue.releves.jusquau ? String(tenue.releves.jusquau) : null;
  // MOYEN 3 (relecture F1+F4) : « provisoire » (année pas finie) ; « à vérifier » dès qu'une raison existe, dite en une puce courte.
  // Les estimations EST seules (non comptées, à passer à la clôture) laissent « provisoire ».
  const nc = tenue.releves && Array.isArray(tenue.releves.aClasser) ? tenue.releves.aClasser.length : 0;
  // D115 (F5) : raisons en mots simples (une puce courte chacune, sans numéro de compte ni « (s) ») ; le détail reste dans aVerifier
  const raisons = [
    ...(exclues.length ? [exclues.some((o) => /^767/.test(String(o.credit))) ? 'Plus-value sur les titres : pas encore comptée' : 'Écriture à confirmer : pas encore comptée'] : []),
    ...(nc ? [`${nc} opération${nc > 1 ? 's' : ''} à ranger`] : []),
    ...(Array.isArray(tenue.erreurs) && tenue.erreurs.length ? ['Erreur dans la tenue des comptes'] : []),
    ...(controle && controle.egal === false ? ['Écart entre les relevés et leurs soldes'] : []),
    ...(!controle ? ['Contrôle des relevés impossible : solde de départ absent'] : []),
    // relecture 881368eb M1 : comptes pas lus ou virements lus d'un seul côté = résultat incomplet
    ...((tenue.points || []).some((/** @type {any} */ x) => x && x.titre === 'Comptes pas encore lus') ? ['Relevés bancaires pas tous lus'] : []),
    ...((tenue.points || []).some((/** @type {any} */ x) => x && /^Virements internes non soldés/.test(String(x.titre))) ? ['Virements entre comptes vus d’un seul côté'] : []),
    ...(nonRepris.length ? [`Écritures de fin ${an - 1} pas toutes reprises`] : [])];
  const statut = raisons.length ? 'à vérifier' : 'provisoire';
  // D218 : lignes du résultat (écritures 6 et 7 du FEC tenu, mêmes que produits et charges) ; écriture sans argent = reprise (EXT),
  // opération diverse (OD), à-nouveaux (AN) (journaux sans banque) : comptée ici, jamais en trésorerie
  const lignes = ((fec && fec.detail) || []).filter((x) => x.journal !== 'EST' && /^[67]/.test(x.compte)).map((x) => ({ date: x.date, libelle: x.lib, compte: String(x.compte), journal: x.journal, montant: x.debit - x.credit, ...(/^(EXT|OD|AN)$/.test(x.journal) ? { sansArgent: true } : {}) }));
  return { an, lu: false, provisoire: true, statut, raisons, resultat: produits - charges, produits, charges, familles: famillesCharges(mvts, plan), jusquau, extournes, points, aVerifier, lignes };
}
