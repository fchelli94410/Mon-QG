// D420 (lot 5 de l'audit « outil pro » du 17/12/2026, critère de Franck 17/12 13 h 58 : « n'importe quel chiffre presque
// instantanément, calculs préparés à l'avance ; si le chiffre est dans l'outil il est sûr à 100 % ; une erreur ne peut venir que
// d'une panne, et la panne se voit »).
// Constat (rapport /mnt/project-files/audit-outil-pro/rapport.md, C1) : rien n'était préparé ; la copie d'écran (D43) n'était gardée
// qu'à l'ouverture de /compta et seulement si tout était lu ; sinon chaque question relisait OneDrive (10 à 45 s, coupure à 60 s).
// Ici : chaque nuit (robot « Chiffres préparés », .github/workflows/chiffres-prets.yml) la photo /compta de chaque entité et de
// chaque année récente est calculée par le MÊME moteur que l'écran (api/_compta_etat.js › photo : une seule source par chiffre)
// et gardée TOUJOURS, complète ou non, avec son état :
//   « sûr »       : tout lu, rien à prouver, contrôles au centime justes ;
//   « incomplet » : un manque est connu, avec ses raisons (jamais présenté comme sûr) ;
//   « provisoire »: résultat d'une année pas close (il bouge tant que l'année n'est pas arrêtée) ;
//   « panne »     : lecture en échec, calcul de nuit pas passé depuis plus de 26 h, ou chiffre d'une année close qui a changé.
// Rien n'est calculé ici : l'état est lu dans la photo. Fonctions pures testées : tests/chiffres-prets.test.js.

export const CLE = (/** @type {string} */ s, /** @type {number} */ an) => `chiffres-prets:${String(s).replace(/[^\w-]/g, '').slice(0, 20)}:${Number(an)}`;
/** Au-delà, le calcul préparé est trop vieux : le robot de nuit n'est pas passé (panne visible). */
export const AGE_MAX_H = 26;
const ORDRE = { 'sûr': 0, provisoire: 1, incomplet: 2, panne: 3 };
const pire = (/** @type {string[]} */ e) => e.reduce((a, x) => (ORDRE[/** @type {keyof ORDRE} */ (x)] > ORDRE[/** @type {keyof ORDRE} */ (a)] ? x : a), 'sûr');
const L = (/** @type {any} */ v) => (Array.isArray(v) ? v : []);
const txt = (/** @type {any} */ x) => String((x && (x.texte || x.titre)) || x || '').slice(0, 200);

/**
 * État de chaque famille de chiffres d'une photo /compta. Pur.
 * @param {string} s entité (lmnp, perso ou id de société) @param {any} p photo (api/_compta_etat.js › photo)
 * @returns {{ etat: string, etats: Record<string, string>, raisons: string[] }}
 */
export function etatPhoto(s, p) {
  const raisons = /** @type {string[]} */ ([]);
  const etats = /** @type {Record<string, string>} */ ({});
  const panne = (/** @type {string} */ r) => { raisons.push(`panne : ${r}`); return 'panne'; };
  if (!p || typeof p !== 'object') return { etat: 'panne', etats: { tout: 'panne' }, raisons: ['panne : photo absente'] };
  if (p.erreur) return { etat: 'panne', etats: { tout: 'panne' }, raisons: [`panne : ${String(p.erreur).slice(0, 200)}`] };
  const close = p.close === true;
  if (s === 'perso' || p.type === 'foyer') {
    // relecture D420 (M5) : avis lu dont le contrôle diffère, ou estimation à compléter = incomplet ; seule « Chiffre définitif sur l'avis » est normale
    const manquesImpot = L(p.impot && p.impot.aVerifier).filter((x) => !/^Chiffre définitif sur l/.test(txt(x)));
    if (p.impotErreur) etats.impot = panne(`impôt illisible : ${p.impotErreur}`);
    else if (p.impot && p.impot.statut === 'lu' && !manquesImpot.length && p.impot.controleOk !== false) etats.impot = 'sûr';
    else if (p.impot && p.impot.statut === 'lu') { etats.impot = 'incomplet'; raisons.push(...manquesImpot.map((x) => `impôt : ${txt(x)}`), ...(p.impot.controleOk === false ? ['impôt : recalcul de l’appli ≠ avis'] : [])); }
    else if (p.impot && p.impot.statut === 'estime' && !manquesImpot.length) { etats.impot = 'provisoire'; raisons.push('impôt estimé : année pas encore close (avis d’impôt pas reçu)'); }
    else if (p.impot && p.impot.statut === 'estime') { etats.impot = 'incomplet'; raisons.push(...manquesImpot.map((x) => `impôt estimé : ${txt(x)}`)); }
    else { etats.impot = 'incomplet'; raisons.push(...(L(p.impot && p.impot.aVerifier).length ? L(p.impot.aVerifier).map((x) => `impôt : ${txt(x)}`) : ['impôt : ni avis lu ni estimation'])); }
  } else if (p.type === 'societeIS' || p.tresorerie) {
    if (p.photoErreur) etats.tresorerie = panne(p.photoErreur);
    else if (L(p.erreursTenue).length) etats.tresorerie = panne(`relevés mal lus : ${L(p.erreursTenue).slice(0, 3).join(' ; ')}`);
    else if (close) { etats.tresorerie = 'incomplet'; raisons.push('trésorerie : année close, relevés pas recalculés (résultat lu dans la décision signée)'); }
    // relecture D420 (M3) : « sûr » seulement si le contrôle au centime (variation des soldes = mouvements) a été fait et tombe juste
    else if (p.tresorerie && p.tresorerie.total && p.tresorerie.total.complet === true && !L(p.tresorerie.alertes).length && p.tresorerie.controle && p.tresorerie.controle.egal === true) etats.tresorerie = 'sûr';
    else if (p.tresorerie && p.tresorerie.total && p.tresorerie.total.complet === true && !L(p.tresorerie.alertes).length) { etats.tresorerie = 'incomplet'; raisons.push('trésorerie : contrôle des soldes au centime pas fait (solde de départ non lu)'); }
    else { etats.tresorerie = 'incomplet'; raisons.push(...(L(p.tresorerie && p.tresorerie.alertes).length ? L(p.tresorerie.alertes).map((a) => `trésorerie : ${txt(a)}`) : ['trésorerie : un mois ou un compte pas encore lu en entier'])); }
    const r = p.resultat || {};
    // D422 (lot 3) : une anomalie de révision (471 non soldé, sens anormal, trou dans les factures) = résultat jamais sûr ni « provisoire » seul
    if (L(p.revision).length) { etats.resultat = 'incomplet'; raisons.push(...L(p.revision).slice(0, 5).map((x) => `révision : ${txt(x)}`), ...(close ? [] : ['résultat : année pas close, provisoire jusqu’à l’arrêté des comptes'])); }
    else if (close && typeof r.resultat === 'number' && !L(r.aVerifier).length) etats.resultat = 'sûr';
    else if (close) { etats.resultat = 'incomplet'; raisons.push(...(L(r.aVerifier).length ? L(r.aVerifier).map((x) => `résultat : ${txt(x)}`) : ['résultat de l’année close pas lu'])); }
    else { etats.resultat = 'provisoire'; raisons.push('résultat : année pas close, provisoire jusqu’à l’arrêté des comptes'); }
  } else {
    // location meublée
    if (p.biensErreur) etats.resultat = panne(`registre : ${p.biensErreur}`);
    else if (L(p.sourcesNonLues).length) etats.resultat = panne(`sources non lues : ${L(p.sourcesNonLues).slice(0, 3).map(txt).join(' ; ')}`);
    else if (p.erreursRegistre) etats.resultat = panne(`${p.erreursRegistre} ligne(s) du registre illisible(s)`);
    else if (close && p.lignesNonReprises) { etats.resultat = 'incomplet'; raisons.push(`résultat : ${txt(p.lignesNonReprises)}`); } // relecture D420 (M4a)
    else if (close && p.fiscalDefinitif && p.fiscalDefinitif.comptable && typeof p.fiscalDefinitif.comptable.ecartRegistre === 'number' && p.fiscalDefinitif.comptable.ecartRegistre !== 0) { etats.resultat = 'incomplet'; raisons.push('résultat : registre ≠ liasse (écart à l’écran ; le résultat fiscal lu dans la liasse fait foi)'); } // M4b ; D422 : aucun montant dans les raisons (journal public du robot, D104)
    else if (close && p.fiscalDefinitif && typeof p.fiscalDefinitif === 'object' && Object.keys(p.fiscalDefinitif).length) etats.resultat = 'sûr';
    else if (close) { etats.resultat = 'incomplet'; raisons.push('résultat : année close sans liasse corrigée lue'); }
    else { etats.resultat = 'provisoire'; raisons.push('résultat : année pas close, provisoire jusqu’à l’arrêté des comptes'); }
    const cf = p.cashflow;
    if (p.cashflowErreur) etats.tresorerie = panne(`trésorerie : ${p.cashflowErreur}`);
    else if (!cf || !cf.total) etats.tresorerie = panne('trésorerie non calculée');
    // relecture D420 (M2) : pointage, relevés de versement ou fiches illisibles = lecture en échec = panne (jamais un simple manque)
    else if ([...L(cf.alertes), ...L(cf.doutes)].some((x) => /illisible/i.test(txt(x)))) etats.tresorerie = panne(`trésorerie : ${[...L(cf.alertes), ...L(cf.doutes)].filter((x) => /illisible/i.test(txt(x))).map(txt).join(' ; ')}`);
    else {
      const pr = cf.total.preuve || {};
      const manques = [
        ...(cf.total.complet === true ? [] : ['un mois ou un appartement pas complet']),
        ...L(cf.alertes).map((a) => txt(a)),
        ...(pr.lignesAProuver ? [`${pr.lignesAProuver} ligne(s) à prouver (pièce ou paiement)`] : []),
        ...L(cf.doutes).map((d) => txt(d)),
        ...(close ? ['année close : loyers et dépenses tirés du registre, sans rapprochement bancaire'] : []),
      ];
      if (manques.length) { etats.tresorerie = 'incomplet'; raisons.push(...manques.slice(0, 30).map((m) => `trésorerie : ${m}`)); } else etats.tresorerie = 'sûr';
    }
  }
  return { etat: pire(Object.values(etats)), etats, raisons };
}

/** Seulement les montants d'un objet (textes, sources et dates retirés), pour l'empreinte. @param {any} o @returns {any} */
const nombres = (o) => (typeof o === 'number' ? o : Array.isArray(o) ? o.map(nombres) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' || (v && typeof v === 'object')).map(([k, v]) => [k, nombres(v)])) : null);

/**
 * Empreinte des chiffres clés d'une photo (pour voir qu'un chiffre d'une année close a bougé). Pur.
 * @param {any} p
 */
export function empreinte(p) {
  if (!p || typeof p !== 'object') return '';
  const cf = p.cashflow && p.cashflow.total ? { l: p.cashflow.total.loyers, d: p.cashflow.total.depenses, p: p.cashflow.total.pret, i: p.cashflow.total.impots, r: p.cashflow.total.reste } : null;
  return JSON.stringify({
    total: p.total ? { r: p.total.recettes, c: p.total.charges, a: p.total.amort, rc: p.total.resultatComptable } : null,
    biens: L(p.biens).map((b) => [b.nom, b.recettes, b.charges, b.amort, b.resultatComptable]),
    fiscal: p.fiscalDefinitif ? nombres(p.fiscalDefinitif) : null, cf,
    tre: p.tresorerie && p.tresorerie.total ? { e: p.tresorerie.total.entrees, s: p.tresorerie.total.sorties } : null,
    res: p.resultat ? p.resultat.resultat : null,
    impot: p.impot ? p.impot.montant ?? p.impot.impot ?? null : null,
  });
}

/**
 * Prépare et garde les chiffres d'une entité pour une année. Toujours gardés, même incomplets ou en panne (l'état le dit).
 * Année close : si l'empreinte change par rapport au calcul gardé, état « panne » (un chiffre arrêté ne bouge jamais seul) et
 * l'ancien calcul est gardé à côté.
 * @param {{ s: string, an: number }} a
 * @param {{ robots?: () => Promise<{ enPanne: string[], inconnus: string[] }>, photo?: (s: string, q: URLSearchParams) => Promise<any>, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, maintenant?: string, horloge?: () => number }} [deps]
 */
/**
 * D470 (lot 4 de l'audit « outil pro », B2) : robots dont les données entrent dans les chiffres (config/fraicheur.json › chiffres).
 * Pur : runs[workflow] = derniers passages terminés (GitHub) ou null (illisible). Même règle que l'écran (etatRuns ; seulPlanifie).
 * @param {any} regles @param {Record<string, any[]|null>} runs @param {(l: any[]) => { etat: string }} etatRuns
 * @returns {{ enPanne: string[], inconnus: string[] }}
 */
export function jugerRobotsDesChiffres(regles, runs, etatRuns) {
  const enPanne = /** @type {string[]} */ ([]), inconnus = /** @type {string[]} */ ([]);
  if (!regles || regles.illisible || !L(regles.robots).length) return { enPanne, inconnus: ['réglages des robots illisibles'] };
  for (const rb of L(regles.robots).filter((x) => x && x.chiffres)) {
    const liste = runs[rb.workflow];
    if (!Array.isArray(liste)) { inconnus.push(rb.nom); continue; }
    const e = etatRuns(rb.seulPlanifie ? liste.filter((x) => x && x.event === 'schedule') : liste).etat;
    if (e === 'rouge') enPanne.push(rb.nom); else if (e === 'inconnu') inconnus.push(rb.nom);
  }
  return { enPanne, inconnus };
}

/** D470 : lecture réelle (GitHub) des robots des chiffres. */
export async function robotsDesChiffres() {
  const F = await import('./_compta_fraicheur.js'), O = await import('./_orga_robots.js');
  const rbs = L(F.REGLES_FRAICHEUR.robots).filter((x) => x && x.chiffres);
  const runs = Object.fromEntries(await Promise.all(rbs.map(async (/** @type {any} */ rb) => {
    const r = await Promise.resolve().then(() => O.ghLire(`/actions/workflows/${rb.workflow}/runs?per_page=10&status=completed`)).catch(() => null);
    return [rb.workflow, r && Array.isArray(r.workflow_runs) ? r.workflow_runs : null];
  })));
  return jugerRobotsDesChiffres(F.REGLES_FRAICHEUR, runs, O.etatRuns);
}

/** D470 : robot des chiffres en échec ou d'état inconnu = chiffres « incomplets » (pas revérifiés), jamais « sûrs ». Pur. @param {any} st @param {{ enPanne: string[], inconnus: string[], illisible?: string }} rb */
export function appliquerRobots(st, rb) {
  if (!st || st.etat === 'panne' || !rb || (!L(rb.enPanne).length && !L(rb.inconnus).length && !rb.illisible)) return st;
  const raisons = [...(rb.illisible ? [String(rb.illisible)] : []), ...L(rb.enPanne).map((n) => `robot « ${n} » en échec au dernier passage : chiffres pas revérifiés`), ...L(rb.inconnus).map((n) => `état du robot « ${n} » inconnu : chiffres pas revérifiés`)];
  const etats = { ...st.etats, robots: 'incomplet' };
  return { ...st, etats, etat: pire(Object.values(etats)), raisons: [...raisons, ...L(st.raisons)] };
}

export async function preparer({ s, an }, deps = {}) {
  const horloge = deps.horloge || Date.now;
  const t0 = horloge();
  const photo = deps.photo || (async (/** @type {string} */ e, /** @type {URLSearchParams} */ q) => (await import('./_compta_etat.js')).photo(e, q, null));
  const lire = deps.lire || (await import('./_souvenirs.js')).etatLire;
  const ecrire = deps.ecrire || (await import('./_souvenirs.js')).etatEcrire;
  let p = null, erreur = '';
  try { p = await photo(s, new URLSearchParams({ s, an: String(an) })); } catch (e) { erreur = String((e && /** @type {any} */ (e).message) || e).slice(0, 300); }
  const st0 = erreur ? { etat: 'panne', etats: { tout: 'panne' }, raisons: [`panne : calcul en échec : ${erreur}`] } : etatPhoto(s, p);
  // D470 (B2) : robot des chiffres en panne ou d'état illisible = « incomplet » (lecture en échec = inconnu, jamais ignorée)
  const st = deps.robots ? appliquerRobots(st0, await Promise.resolve().then(() => deps.robots && deps.robots()).catch(() => ({ enPanne: [], inconnus: [], illisible: 'état des robots illisible (GitHub injoignable) : chiffres pas revérifiés' }))) : st0;
  const emp = erreur ? '' : empreinte(p);
  /** @type {any} */
  const rec = { s, an, calcule_le: deps.maintenant || new Date(t0).toISOString(), ms: horloge() - t0, ...st, empreinte: emp, photo: p };
  // 2e relecture D420 : lecture de l'ancien calcul en échec = panne et RIEN réécrit (sinon la référence d'année close serait perdue)
  let echecLecture = '';
  const avant = await Promise.resolve().then(() => lire(CLE(s, an))).catch((e) => { echecLecture = String((e && e.message) || e).slice(0, 200); return null; });
  if (echecLecture) return { s, an, etat: 'panne', etats: { tout: 'panne' }, raisons: [`panne : calcul précédent illisible (${echecLecture}) : rien réécrit`], ms: rec.ms };
  const ancien = avant && avant.d ? avant.d : avant;
  // relecture D420 (GRAVE 1) : année close : la RÉFÉRENCE est la 1re empreinte d'année close ; elle n'est jamais remplacée par un
  // calcul différent ni par une empreinte vide (calcul en échec) : un chiffre arrêté qui bouge reste en panne chaque nuit
  const ref = ancien && ancien.reference ? ancien.reference : (ancien && ancien.photo && ancien.photo.close === true && ancien.empreinte && ancien.etat !== 'panne' ? { calcule_le: ancien.calcule_le, empreinte: ancien.empreinte } : null);
  if (ref) rec.reference = ref;
  else if (p && p.close === true && emp && st.etat !== 'panne') rec.reference = { calcule_le: rec.calcule_le, empreinte: emp };
  if (p && p.close === true && ref && emp && ref.empreinte !== emp) {
    rec.etat = 'panne';
    rec.raisons = [`panne : année close ${an} : chiffres différents du calcul de référence du ${String(ref.calcule_le || '?').slice(0, 16)} (un chiffre arrêté ne doit jamais bouger seul ; une rectification se fait avec sa trace, V6, puis la clé ${CLE(s, an)} est effacée avec l'accord de l'utilisateur)`, ...rec.raisons];
  }
  await ecrire(CLE(s, an), { d: rec });
  return { s, an, etat: rec.etat, etats: rec.etats, raisons: rec.raisons.slice(0, 10), ms: rec.ms };
}

/**
 * Chiffres préparés d'une entité et d'une année, avec leur état ; trop vieux = « panne » (robot de nuit pas passé).
 * @param {string} s @param {number} an @param {{ lire?: (k: string) => Promise<any>, maintenant?: number }} [deps]
 * @returns {Promise<any|null>} null si jamais préparé
 */
export async function lirePrets(s, an, deps = {}) {
  const lire = deps.lire || (await import('./_souvenirs.js')).etatLire;
  const v = await Promise.resolve().then(() => lire(CLE(s, an))).catch((e) => ({ d: { s, an, calcule_le: new Date(deps.maintenant || Date.now()).toISOString(), etat: 'panne', etats: { tout: 'panne' }, raisons: [`panne : calcul préparé illisible : ${String((e && e.message) || e).slice(0, 200)}`], photo: null } }));
  const r = v && v.d ? v.d : v;
  if (!r || typeof r !== 'object' || !r.calcule_le) return null;
  const age = ((deps.maintenant || Date.now()) - Date.parse(r.calcule_le)) / 36e5;
  if (!(age <= AGE_MAX_H)) return { ...r, etat: 'panne', raisons: [`panne : calcul préparé du ${String(r.calcule_le).slice(0, 16)}, plus de ${AGE_MAX_H} h : le robot de nuit n'est pas passé`, ...L(r.raisons)] };
  return r;
}

/** Entités et années préparées chaque nuit : location meublée, sociétés tenues (config), perso ; année en cours et la précédente. */
export async function listeAPreparer(deps = {}) {
  const C = /** @type {any} */ (deps).config || (await import('./_config.js'));
  const auj = /** @type {any} */ (deps).auj || (await import('./_lmnp.js')).aujourdhuiParis();
  const an = Number(String(auj).slice(0, 4));
  const ids = ['lmnp', ...L(C.SOCIETES_TENUES).map((x) => x && x.id).filter(Boolean), 'perso'];
  return ids.flatMap((s) => [an - 1, an].map((a) => ({ s, an: a })));
}

/**
 * Op du robot de nuit (api/home.js › op=garde&quoi=chiffres-prets) : sans s ni an = la liste à préparer ; sinon prépare cette
 * entité et cette année (entité et année contrôlées contre la liste, jamais une valeur libre).
 * @param {string|null} s @param {string|null} an
 */
export async function preparerServeur(s, an) {
  const liste = await listeAPreparer();
  if (!s && !an) return { liste };
  const x = liste.find((y) => y.s === String(s) && y.an === Number(an));
  if (!x) return { ok: false, erreur: 'entité ou année hors de la liste à préparer', liste };
  const r = await preparer(x, { robots: robotsDesChiffres }); // D470
  return { ok: r.etat !== 'panne', ...r };
}
