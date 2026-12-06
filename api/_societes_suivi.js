// Suivi des sociétés à l'IS (FCI, Chelsy Invest), 06/12/2026, exigences S3, S6 et S7 du cahier des charges compta.
// S7 : TVA suivie depuis la balance (FEC lu, écritures tenues ou balance de la configuration) : chaque compte 445 rangé dans un
//      poste de config/<société>.json › tva ; total des postes = total des comptes 445 de la balance. Société non assujettie
//      (Chelsy, à confirmer au SIE) : un compte 445 mouvementé est une anomalie signalée.
// S3 : années d'origine des déficits reportables (config › deficits) ; le FEC de chaque année d'origine doit être gardé tant que
//      le déficit sert (contrôle fiscal : l'administration peut vérifier l'année d'origine). Année inconnue ou FEC absent = signalé.
// S6 : dossier de dépôt des comptes au greffe par société (config › greffe) et option de confidentialité (art. L232-25 C. com.).
// Fonctions pures, en centimes ; aucun chiffre ni nom dans le code (tout vient de la configuration).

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
/**
 * @param {any} cfg config de la société (bloc deficits)
 * @param {Record<string, 'present'|'absent'|'nonLu'|'refuse'> | null} [fecPresents] année → état du FEC dans OneDrive (null : OneDrive pas lu)
 */
export function deficitsSuivi(cfg, fecPresents = {}) {
  const d = (cfg && cfg.deficits) || null;
  if (!d) return { ok: true, sansDeficit: true, total: 0, origines: [], points: [] };
  const origines = (d.origines || []).filter((/** @type {any} */ o) => o.montant > 0).map((/** @type {any} */ o) => ({ an: o.an ?? null, montant: o.montant, source: o.source || null, fec: o.an == null ? 'inconnu' : fecPresents == null ? 'nonLu' : (fecPresents[String(o.an)] || 'absent') }));
  const total = origines.reduce((s, o) => s + o.montant, 0);
  const points = [];
  const sansAnnee = origines.filter((o) => o.an == null);
  if (sansAnnee.length) points.push({ titre: `${eurRond(sansAnnee.reduce((s, o) => s + o.montant, 0))} de déficits sans année d'origine connue`, detail: `Retrouver dans les liasses passées (tableau des déficits, 2033-B ou 2058-B) l'année de chaque perte, puis garder le FEC de chacune de ces années tant que le déficit sert.` });
  for (const o of origines) {
    if (o.fec === 'absent') points.push({ titre: `FEC ${o.an} manquant (déficit de ${eurRond(o.montant)} né en ${o.an})`, detail: `Le FEC ${o.an} doit être gardé tant que ce déficit sert : le demander au cabinet et le ranger dans « Bilans et impôts ».` });
    if (o.fec === 'nonLu') points.push({ titre: `FEC ${o.an} non vérifié (OneDrive en panne)`, detail: 'Rien n’est sûr : réessayer.' });
    if (o.fec === 'refuse') points.push({ titre: `FEC ${o.an} trouvé mais refusé`, detail: 'Il existe mais ne passe pas les contrôles : en redemander un conforme au cabinet.' });
  }
  return { ok: !points.length, total, origines, annees: origines.filter((o) => o.an != null).map((o) => o.an), points };
}

/** État d'un FEC rendu par fecAnnee (api/_compta.js) @param {any} r */
export const etatFEC = (r) => (!r ? 'absent' : r.nonLu ? 'nonLu' : r.rejete ? 'refuse' : r.comptes ? 'present' : 'absent');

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
 */
export function dossierGreffe(cfg, an, chiffres = {}, chiffresAvant = null) {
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
      possible = 'compte de résultat seulement (à confirmer par Franck)';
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
  return { ok: !points.length, an, obligatoire: true, categorie, categorieConfirmee: cat.confirmee, confidentialite: { possible, detail, choix }, pieces,
    echeances, source: g.source, points };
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
