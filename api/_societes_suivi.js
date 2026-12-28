// Suivi des sociétés à l'IS (FCI, Chelsy Invest), 06/12/2026, exigences S3, S6 et S7 du cahier des charges compta.
// S7 : TVA suivie depuis la balance (FEC lu, écritures tenues ou balance de la configuration) : chaque compte 445 rangé dans un
//      poste de config/<société>.json › tva ; total des postes = total des comptes 445 de la balance. Société non assujettie
//      (Chelsy, à confirmer au SIE) : un compte 445 mouvementé est une anomalie signalée.
// S3 : années d'origine des déficits reportables (config › deficits) ; le FEC de chaque année d'origine doit être gardé tant que
//      le déficit sert (contrôle fiscal : l'administration peut vérifier l'année d'origine). Année inconnue ou FEC absent = signalé.
// S6 : dossier de dépôt des comptes au greffe par société (config › greffe) et option de confidentialité (art. L232-25 C. com.).
// Fonctions pures, en centimes ; aucun chiffre ni nom dans le code (tout vient de la configuration).

import { PRENOM } from './_config.js';
import { millionsFiscaux, tauxFiscal, valeurFiscale } from './_fiscalite.js';
const eur = (/** @type {number} */ c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const eurRond = (/** @type {number} */ e) => Math.round(e).toLocaleString('fr-FR') + ' €'; // montants des déficits : euros

// ---------- S7 : TVA ----------
/**
 * @param {any} cfg config/fci.json ou config/chelsy.json
 * @param {Record<string, { lib?: string, debit: number, credit: number }> | null} comptes comptes du FEC (centimes) ou balanceVersComptes
 */
export function tvaSociete(cfg, comptes) {
  const t = (cfg && cfg.tva) || null;
  if (!t) return { ok: false, points: [{ titre: 'TVA : règle absente de la configuration', detail: 'bloc « tva » manquant' }] };
  if (!comptes) return { ok: false, assujettie: t.assujettie, points: [{ titre: 'TVA : balance non lue', detail: 'ni FEC, ni écritures, ni balance : TVA non contrôlée' }] };
  const tva = Object.entries(comptes).filter(([num]) => num.startsWith('445')).map(([num, c]) => ({ num, lib: c.lib || '', solde: (c.debit || 0) - (c.credit || 0) }));
  const mouvementes = tva.filter((x) => x.solde !== 0 || (comptes[x.num].debit || 0) !== 0);
  if (t.assujettie === false) {
    const points = mouvementes.map((x) => ({ titre: `Compte de TVA ${x.num} mouvementé alors que la société est traitée non assujettie`, detail: `${x.lib} : solde ${eur(x.solde)}. À expliquer (ou la société est assujettie : ${t.aConfirmer || 'à confirmer au SIE'}).` }));
    if (t.aConfirmer) points.push({ titre: 'Non assujettie à la TVA : à confirmer', detail: t.aConfirmer });
    return { ok: !mouvementes.length, assujettie: false, comptes: mouvementes, points };
  }
  const postes = (t.postes || []).map((/** @type {any} */ p) => ({ id: p.id, nom: p.nom, prefixes: p.prefixes, solde: 0, comptes: /** @type {any[]} */ ([]) }));
  const nonSuivis = [];
  for (const x of tva) {
    // le préfixe le plus long l'emporte (44567 crédit à reporter avant 4456 déductible)
    let mieux = null, lg = -1;
    for (const p of postes) for (const pre of p.prefixes) if (x.num.startsWith(pre) && pre.length > lg) { mieux = p; lg = pre.length; }
    if (!mieux) { nonSuivis.push(x); continue; }
    mieux.solde += x.solde; mieux.comptes.push(x);
  }
  const totalBalance = tva.reduce((s, x) => s + x.solde, 0), totalPostes = postes.reduce((s, p) => s + p.solde, 0);
  const points = nonSuivis.map((x) => ({ titre: `Compte de TVA ${x.num} non suivi`, detail: `${x.lib} : solde ${eur(x.solde)}, rangé dans aucun poste de TVA de la configuration` }));
  if (totalPostes !== totalBalance) points.push({ titre: 'TVA suivie ≠ balance', detail: `postes ${eur(totalPostes)}, comptes 445 de la balance ${eur(totalBalance)}` });
  return { ok: !points.length, assujettie: true, postes: postes.map(({ prefixes: _p, ...p }) => p), totalBalance, totalPostes, egalBalance: totalPostes === totalBalance, nonSuivis, points };
}

// ---------- S3 : années d'origine des déficits ----------
/** Plafond d'imputation d'un déficit antérieur (art. 209 I CGI) : franchise + part du bénéfice au-delà (config/fiscalite.json › reportDeficitsIS ;
 * lot deficits-is-1 : réglage passé en option, même calcul pour la 2033-D). @param {number} b bénéfice (euros) @param {any} [config] */
export const plafondImputation = (b, config = undefined) => { const c = config && typeof config === 'object' ? config : undefined; /* .map passe l'indice : ignoré */ const f = valeurFiscale('reportDeficitsIS', 'franchise', c); return b <= f ? b : f + Math.floor((b - f) * valeurFiscale('reportDeficitsIS', 'tauxAuDela', c)); };

/**
 * Relit la suite des tableaux de déficits (2033-D : 982 début, 983 imputé, 860 créé, 870 fin) année par année :
 * imputation dans l'ordre d'ancienneté, plafond, et chaque écart entre deux liasses (jamais corrigé en silence).
 * Un écart de report (début ≠ fin de l'an passé) est porté sur l'origine la plus ancienne encore ouverte.
 * @param {{ an: number, debut: number, impute?: number, cree?: number, fin?: number, benefice?: number, creeResultatFiscal?: number, source?: string }[]} liasses
 */
export function originesDepuisLiasses(liasses) {
  const stock = /** @type {{ an: number, montant: number }[]} */ ([]);
  const ecarts = /** @type {{ an: number, type?: string, montant: number, titre: string, detail: string }[]} */ ([]);
  const reste = () => stock.reduce((t, o) => t + o.montant, 0);
  const ajuster = (/** @type {number} */ d) => { // + : sur la plus ancienne ; - : retiré dans l'ordre d'ancienneté
    if (d > 0) { if (stock.length) stock[0].montant += d; return; }
    for (const o of stock) { const k = Math.min(o.montant, -d); o.montant -= k; d += k; if (!d) break; }
  };
  for (const l of [...liasses].sort((a, b) => a.an - b.an)) {
    const avant = reste(), impute = l.impute || 0, cree = l.cree || 0;
    if (l.debut !== avant) {
      ecarts.push({ an: l.an, type: 'report', montant: l.debut - avant, titre: `Déficits ${l.an} : report du début (${eurRond(l.debut)}) ≠ fin ${l.an - 1} (${eurRond(avant)})`,
        detail: `Écart de ${eurRond(l.debut - avant)}${Math.abs(l.debut - avant) <= 1 ? ' (arrondi)' : ' sans explication dans les liasses : à faire expliquer par le cabinet'}. ${l.source || ''}`.trim() });
      ajuster(l.debut - avant);
    }
    if (impute > l.debut) ecarts.push({ an: l.an, montant: impute - l.debut, titre: `Déficits ${l.an} : imputé (${eurRond(impute)}) plus que le report (${eurRond(l.debut)})`, detail: l.source || '' });
    if (l.benefice != null) {
      const max = Math.min(l.debut, plafondImputation(l.benefice));
      if (impute > max) ecarts.push({ an: l.an, montant: impute - max, titre: `Déficits ${l.an} : imputation au-delà du plafond (${millionsFiscaux('reportDeficitsIS', 'franchise')} + ${tauxFiscal('reportDeficitsIS', 'tauxAuDela')})`, detail: `imputé ${eurRond(impute)}, maximum ${eurRond(max)}. ${l.source || ''}`.trim() });
      if (impute < max) ecarts.push({ an: l.an, montant: max - impute, titre: `Déficits ${l.an} : imputation incomplète`, detail: `bénéfice ${eurRond(l.benefice)}, imputé ${eurRond(impute)} au lieu de ${eurRond(max)} (l'imputation n'est pas facultative). ${l.source || ''}`.trim() });
    }
    ajuster(-impute); // ordre d'ancienneté
    if (cree > 0) stock.push({ an: l.an, montant: cree });
    if (l.creeResultatFiscal != null && l.creeResultatFiscal !== cree) {
      ecarts.push({ an: l.an, type: 'resultatFiscal', montant: cree - l.creeResultatFiscal, titre: `Déficit ${l.an} : ${eurRond(cree)} au tableau des déficits (2033-D) mais ${eurRond(l.creeResultatFiscal)} au résultat fiscal (2033-B, 2065)`,
        detail: `Écart de ${eurRond(cree - l.creeResultatFiscal)} sans explication dans la liasse : à faire expliquer par le cabinet (le montant du tableau des déficits est celui reporté). ${l.source || ''}`.trim() });
    }
    if (l.fin != null && l.fin !== reste()) {
      ecarts.push({ an: l.an, type: 'fin', montant: l.fin - reste(), titre: `Déficits ${l.an} : report de fin (${eurRond(l.fin)}) ≠ début - imputé + créé (${eurRond(reste())})`,
        detail: `Écart de ${eurRond(l.fin - reste())}${Math.abs(l.fin - reste()) <= 1 ? ' (arrondi de la liasse)' : ''}. ${l.source || ''}`.trim() });
      ajuster(l.fin - reste()); // le report de fin de la liasse fait foi pour l'année suivante (écart dit une seule fois)
    }
  }
  return { origines: stock.filter((o) => o.montant > 0), total: reste(), ecarts };
}

/**
 * @param {any} cfg config de la société (bloc deficits)
 * @param {Record<string, 'present'|'absent'|'nonLu'|'refuse'> | null} [fecPresents] année → état du FEC dans OneDrive (null : OneDrive pas lu)
 */
export function deficitsSuivi(cfg, fecPresents = {}) {
  const d = (cfg && cfg.deficits) || null;
  if (!d) return { ok: true, sansDeficit: true, total: 0, origines: [], points: [] };
  const origines = (d.origines || []).filter((/** @type {any} */ o) => o.montant > 0).map((/** @type {any} */ o) => ({ an: o.an ?? null, montant: o.montant, source: o.source || null, fecConnu: o.fecConnu || null, fec: o.an == null ? 'inconnu' : fecPresents == null ? 'nonLu' : (fecPresents[String(o.an)] || 'absent') }));
  const total = origines.reduce((s, o) => s + o.montant, 0);
  const points = [], notes = /** @type {{ titre: string, detail: string }[]} */ ([]);
  const sansAnnee = origines.filter((o) => o.an == null);
  if (sansAnnee.length) points.push({ titre: `${eurRond(sansAnnee.reduce((s, o) => s + o.montant, 0))} de déficits sans année d'origine connue`, detail: `Retrouver dans les liasses passées (tableau des déficits, 2033-B ou 2058-B) l'année de chaque perte, puis garder le FEC de chacune de ces années tant que le déficit sert.` });
  // liasses relues : les origines de la configuration doivent retomber sur la reconstitution, et leur somme sur le total d'avant
  let reconstitution = null;
  if (Array.isArray(d.liasses) && d.liasses.length) {
    reconstitution = originesDepuisLiasses(d.liasses);
    const dernier = Math.max(...d.liasses.map((/** @type {any} */ l) => l.an));
    const avant = origines.filter((o) => o.an != null && o.an <= dernier);
    const somme = avant.reduce((s, o) => s + o.montant, 0);
    // 1 € au plus : arrondi de la liasse, à noter (pas rouge) ; au-delà : écart à expliquer (rouge)
    // 08/12 (S3) : écart tranché par écrit (deficits › tranches : même année, même type, même montant, décision et source) = noté, plus rouge
    const tranche = (/** @type {any} */ e) => (d.tranches || []).find((/** @type {any} */ t) => t.an === e.an && t.type === e.type && t.montant === e.montant && String(t.decision || '').trim() && String(t.source || '').trim());
    // une décision écrite qui ne retombe plus sur aucun écart (liasse corrigée, montant changé) est dite, jamais ignorée en silence
    for (const t of d.tranches || []) if (!reconstitution.ecarts.some((e) => e.an === t.an && e.type === t.type && e.montant === t.montant)) points.push({ titre: `Décision écrite sur les déficits ${t.an} sans écart correspondant`, detail: `${t.type} de ${eurRond(t.montant)} : la liasse a changé ? Revoir deficits › tranches.` });
    for (const e of reconstitution.ecarts) { const t = tranche(e); if (t) notes.push({ titre: `${e.titre} : tranché`, detail: `${t.decision} (${t.source})` }); else (Math.abs(e.montant) <= 1 ? notes : points).push({ titre: e.titre, detail: e.detail }); }
    const attendu = Object.fromEntries(reconstitution.origines.map((o) => [String(o.an), o.montant]));
    for (const o of avant) if (attendu[String(o.an)] !== o.montant) points.push({ titre: `Déficit né en ${o.an} : ${eurRond(o.montant)} en configuration, ${eurRond(attendu[String(o.an)] || 0)} d'après les liasses`, detail: o.source || '' });
    for (const o of reconstitution.origines) if (!avant.some((x) => x.an === o.an)) points.push({ titre: `Déficit né en ${o.an} (${eurRond(o.montant)}) absent de la configuration`, detail: 'à ajouter dans deficits › origines' });
    if (d.totalAvant != null && somme !== d.totalAvant) points.push({ titre: `Somme des années d'origine (${eurRond(somme)}) ≠ déficits reportables d'avant (${eurRond(d.totalAvant)})`, detail: d.totalAvantSource || '' });
  }
  for (const o of origines) {
    if (o.fec === 'absent') points.push({ titre: `FEC ${o.an} manquant (déficit de ${eurRond(o.montant)} né en ${o.an})`, detail: `Le FEC ${o.an} doit être gardé tant que ce déficit sert${o.fecConnu ? ` : rangé autrefois dans « ${o.fecConnu} », introuvable aujourd'hui` : ' : le demander au cabinet et le ranger dans « Bilans et impôts »'}.` });
    if (o.fec === 'nonLu') points.push({ titre: `FEC ${o.an} non vérifié (OneDrive en panne)`, detail: 'Rien n’est sûr : réessayer.' });
    if (o.fec === 'refuse') points.push({ titre: `FEC ${o.an} trouvé mais refusé`, detail: 'Il existe mais ne passe pas les contrôles : en redemander un conforme au cabinet.' });
  }
  return { ok: !points.length, total, origines, annees: origines.filter((o) => o.an != null).map((o) => o.an), reconstitution, points, notes };
}

/** État d'un FEC rendu par fecAnnee ou fecTrouve (api/_compta.js) @param {any} r */
export const etatFEC = (r) => (!r ? 'absent' : r.nonLu ? 'nonLu' : r.rejete ? 'refuse' : r.comptes || r.trouve ? 'present' : 'absent');

/**
 * FEC des années d'origine, lus dans OneDrive (en même temps). deja : FEC déjà lu pour une année (pas relu).
 * @param {any} cfg @param {(an: number) => Promise<any>} lireFEC @param {Record<string, any>} [deja]
 */
export async function fecDesDeficits(cfg, lireFEC, deja = {}) {
  const ans = [...new Set(((cfg && cfg.deficits && cfg.deficits.origines) || []).filter((/** @type {any} */ o) => o.an != null && o.montant > 0).map((/** @type {any} */ o) => o.an))];
  const etats = await Promise.all(ans.map(async (an) => (String(an) in deja ? etatFEC(deja[String(an)]) : etatFEC(await lireFEC(an).catch((e) => { if (e && e.reconnect) throw e; return { nonLu: true }; })))));
  return Object.fromEntries(ans.map((an, i) => [String(an), etats[i]]));
}

// ---------- S6 : dossier de dépôt au greffe ----------
/** Catégorie au sens des art. L123-16 et D123-200 du Code de commerce : pas plus d'un seuil dépassé sur trois.
 * @param {any} seuils @param {{ bilan: number|null, ca: number|null, salaries: number|null }} v */
export function categorieEntreprise(seuils, { bilan, ca, salaries }) {
  if (bilan == null || ca == null) return null;
  for (const c of ['micro', 'petite']) {
    const s = seuils[c], depasse = [bilan > s.bilan, ca > s.ca, salaries == null ? null : salaries > s.salaries];
    const n = depasse.filter((x) => x === true).length, inconnus = depasse.filter((x) => x === null).length;
    if (n + inconnus < 2) return c; // au plus un seuil dépassé, même si l'effectif inconnu le dépassait
    if (n < 2) return null; // tout dépend de l'effectif inconnu
  }
  return 'autre';
}

// même jour n mois plus tard (fin de mois si le jour n'existe pas) : « 2027-06-30 » + 1 → « 2027-07-30 »
const plusMois = (/** @type {string} */ d, /** @type {number} */ n) => {
  const [y, m, j] = d.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1));
  const fin = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(j, fin)).padStart(2, '0')}`;
};

/**
 * Catégorie retenue : elle ne change que si les seuils sont dépassés (ou cessent de l'être) deux exercices de suite
 * (art. L123-16 du Code de commerce). Un seul exercice connu : catégorie provisoire, dite à confirmer.
 * @param {any} seuils @param {any} chiffres exercice an @param {any} [avant] exercice an - 1
 */
export function categorieRetenue(seuils, chiffres, avant = null) {
  const n = categorieEntreprise(seuils, chiffres), n1 = avant ? categorieEntreprise(seuils, avant) : null;
  if (n && n1 && n === n1) return { categorie: n, confirmee: true, detail: 'même catégorie deux exercices de suite' };
  if (n && n1) return { categorie: n1, confirmee: false, detail: `${n} cet exercice, ${n1} l’exercice précédent : la catégorie ne change qu’après deux exercices consécutifs ; ${n1} retenue, à revoir avec l’exercice suivant` };
  if (n) return { categorie: n, confirmee: false, detail: 'un seul exercice connu : catégorie à confirmer avec l’exercice précédent (elle ne change qu’après deux exercices consécutifs)' };
  return { categorie: null, confirmee: false, detail: 'bilan ou chiffre d’affaires inconnus : catégorie non calculée' };
}

/**
 * Dossier greffe d'une société pour l'exercice an (clôture au 31/12) : pièces, échéances, confidentialité possible et choisie.
 * @param {any} cfg config de la société (bloc greffe) @param {number} an
 * @param {{ bilan?: number|null, ca?: number|null, salaries?: number|null }} [chiffres] en euros (liasse : 2033-A case 180, 2033-B 210 + 214 + 218)
 * @param {{ bilan?: number|null, ca?: number|null, salaries?: number|null } | null} [chiffresAvant] exercice an - 1
 * @param {string} [aujourdhui] AAAA-MM-JJ (tests)
 */
export function dossierGreffe(cfg, an, chiffres = {}, chiffresAvant = null, aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })) {
  const g = (cfg && cfg.greffe) || null;
  if (!g) return { ok: false, points: [{ titre: 'Greffe : règle absente de la configuration', detail: 'bloc « greffe » manquant' }] };
  if (!g.depotObligatoire) return { ok: true, an, obligatoire: false, pieces: [], raison: g.raison, points: [] };
  const v = (/** @type {any} */ x) => ({ bilan: x.bilan ?? null, ca: x.ca ?? null, salaries: x.salaries ?? g.salaries ?? null });
  const cat = categorieRetenue(g.seuils, v(chiffres), chiffresAvant ? v(chiffresAvant) : null);
  const categorie = cat.categorie;
  const c = g.confidentialite || {};
  let possible, detail;
  if (categorie === 'micro') {
    if (c.activiteTitres === false) { possible = 'totale'; detail = 'micro-entreprise : bilan, compte de résultat et annexe peuvent rester confidentiels'; }
    else if (c.activiteTitres === true) { possible = c.groupe === false ? 'compte de résultat' : 'à trancher'; detail = 'société qui gère des titres de participations : pas de confidentialité totale (art. L232-25) ; seulement le compte de résultat, si elle n’appartient pas à un groupe'; }
    else if (c.activiteInscrite && c.activiteInscrite.gestionParticipations) {
      // activité inscrite (Kbis) avec gestion de participations : conséquence affichée, décision finale à Franck (activiteTitres)
      possible = `compte de résultat seulement (à confirmer par ${PRENOM})`;
      detail = `activité inscrite : « ${c.activiteInscrite.texte} » (${c.activiteInscrite.source}). Elle inclut la gestion de participations : confidentialité totale exclue (art. L232-25) ; seul le compte de résultat peut rester confidentiel${c.groupe === false ? '' : ', si la société n’appartient pas à un groupe'}`;
    }
    else { possible = 'à trancher'; detail = `micro-entreprise : confidentialité totale, sauf si l’activité est la gestion de titres de participations (alors compte de résultat seulement). ${c.note || ''}`.trim(); }
  } else if (categorie === 'petite') { possible = c.groupe === false ? 'compte de résultat' : 'à trancher'; detail = 'petite entreprise : seul le compte de résultat peut rester confidentiel (pas si la société appartient à un groupe)'; }
  else if (categorie === 'autre') { possible = 'non'; detail = 'au-delà des seuils des petites entreprises : comptes publics'; }
  else { possible = 'à trancher'; detail = cat.detail; }
  const choix = c.choix ?? null; // « demandee », « non » ou null (pas encore décidé par Franck)
  const pieces = (g.pieces || []).filter((/** @type {any} */ p) => !p.siConfidentialite || choix === 'demandee').map((/** @type {any} */ p) => ({ id: p.id, nom: p.nom }));
  // deux cas d'échéance, toujours affichés tous les deux (jamais une date de dépôt fixe)
  const approbation = `${an + 1}-${g.approbationAvant}`, delai = g.delaiDepot || {};
  const echeances = [
    ...(g.depotVautApprobation ? [{ cas: 'Dépôt des comptes signés valant approbation (associé unique seul gérant, art. L223-31)', depotAvant: approbation }] : []),
    { cas: 'Approbation par décision, puis dépôt', approbationAvant: approbation, depot: `dans le mois qui suit l’approbation (${delai.moisEnLigne || 2} mois en ligne)`,
      depotAuPlusTard: plusMois(approbation, delai.mois || 1), depotAuPlusTardEnLigne: plusMois(approbation, delai.moisEnLigne || 2) }
  ];
  const points = [];
  if (!cat.confirmee) points.push({ titre: 'Catégorie (micro, petite) à confirmer', detail: cat.detail });
  if (choix == null && possible !== 'non') points.push({ titre: 'Confidentialité des comptes au greffe : à décider', detail: `${detail.replace(/\.$/, '')}. Choix à noter dans la configuration (greffe › confidentialite › choix : « demandee » ou « non »).` });
  if (choix === 'demandee' && possible === 'non') points.push({ titre: 'Confidentialité demandée mais pas possible', detail });
  // 08/12 (rejeu 2025) : dépôt constaté seulement s'il est lu (source obligatoire) ; date ou certificat manquants = « à vérifier », jamais déduits
  const lu = g.depotsLus && g.depotsLus[String(an)];
  const depot = lu && lu.source ? { etat: lu.etat || 'depose', date: lu.date || null, certificat: lu.certificat || null, source: lu.source,
    aVerifier: [...(lu.date ? [] : ['date du dépôt']), ...(lu.certificat ? [] : ['certificat de dépôt du greffe'])] } : null;
  const limite = plusMois(approbation, delai.moisEnLigne || 2);
  if (depot && (depot.etat === 'indice' || depot.aVerifier.length)) points.push({ titre: `Dépôt au greffe des comptes ${an} : à vérifier`, detail: `${depot.etat === 'indice' ? 'indice seulement, dépôt non prouvé' : 'dépôt lu'}${depot.aVerifier.length ? ` ; manque : ${depot.aVerifier.join(', ')}` : ''} ; fournir le certificat de dépôt du greffe (infogreffe.fr, espace de la société)` });
  if (!depot && aujourdhui > limite) points.push({ titre: `Dépôt au greffe des comptes ${an} : aucune preuve lue`, detail: `date limite dépassée (${limite.split('-').reverse().join('/')}) : fournir le certificat de dépôt du greffe (infogreffe.fr, espace de la société) ou la preuve du dépôt` });
  return { ok: !points.length, an, obligatoire: true, categorie, categorieConfirmee: cat.confirmee, confidentialite: { possible, detail, choix }, pieces,
    echeances, depot, source: g.source, points };
}

/**
 * Les trois suivis d'une société pour l'écran « Déclaration » (route declarationSociete de api/_liasse_is.js).
 * liasseAvant : liasse de l'exercice précédent (catégorie sur deux exercices).
 * @param {any} cfg @param {number} an @param {{ comptes?: any, liasse?: any, liasseAvant?: any, fecPresents?: Record<string, any> | null }} o
 */
export function suiviSociete(cfg, an, { comptes = null, liasse = null, liasseAvant = null, fecPresents = {} } = {}) {
  const chiffresDe = (/** @type {any} */ l) => {
    const a = l && l.a && l.a.cases, b = l && l.b && l.b.cases;
    return { bilan: a ? a['180'] ?? null : null, ca: b ? ['210', '214', '218'].reduce((s, k) => s + (b[k] || 0), 0) : null };
  };
  return { tva: tvaSociete(cfg, comptes), deficits: deficitsSuivi(cfg, fecPresents), greffe: dossierGreffe(cfg, an, chiffresDe(liasse), liasseAvant && liasseAvant.a ? chiffresDe(liasseAvant) : null) };
}
