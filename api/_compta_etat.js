// Page /compta (D47, maquettes validées par Franck le 09/12) : état d'une entité, lu en direct par le même moteur que
// les outils MCP etat_lmnp / etat_gestion. Lecture seule, rien n'est calculé ici. La liste des entités vient des réglages.
import { anValide } from './_lmnp.js';

/**
 * D370 (16/12/2026, ordre de Franck du 16/12) : choix de la revue unique (public/compta-revue.js) : un bouton par bien de la
 * location meublée (config/lmnp.json › biens de type « bien », nom court) et par société tenue (config/gestion.json, nom court).
 * Rien en dur : une autre personne a ses propres biens et sociétés.
 * @param {any} cl config LMNP @param {any[]} st sociétés tenues
 */
export function choixRevue(cl, st) {
  const biens = ((cl && cl.biens) || []).filter((b) => b && b.type === 'bien' && b.id).map((b) => ({ id: String(b.id), nom: String(b.nomCourt || b.nom) }));
  const societes = (st || []).filter((x) => x && x.id).map((x) => ({ id: String(x.id), nom: String(x.court || x.nom) }));
  return { biens, societes };
}

/** Années de premiere à fin (la plus récente d'abord) ; premiere absente ou plus tard que fin = l'année en cours seule.
 * @param {any} premiere @param {number} fin @param {Record<string, any>} closes */
export function anneesDe(premiere, fin, closes) {
  const p = Number(premiere), d = Number.isInteger(p) && p > 1900 && p <= fin ? p : fin, L = [];
  for (let a = fin; a >= d; a--) L.push({ an: a, close: !!closes[a] });
  return L;
}

/** Lot P1 perso (D123) : années du perso = clés « anneeAAAA » de config/perso.json, jusqu'à l'année en cours ; close = avis
 * d'impôt de l'année lu (anneeAAAA.avis). Rien d'écrit en dur. @param {any} P @param {number} fin */
export function anneesPerso(P, fin) {
  const ans = Object.keys(P || {}).map((k) => /^annee(\d{4})$/.exec(k)).filter(Boolean).map((m) => Number(/** @type {any} */ (m)[1])).filter((a) => a <= fin);
  const closes = Object.fromEntries(ans.filter((a) => P[`annee${a}`] && P[`annee${a}`].avis).map((a) => [a, true]));
  return anneesDe(ans.length ? Math.min(...ans) : fin, fin, closes);
}

/** D168 (point 10) : contrôle de nuit « chaque facture rangée a son paiement » (api/_rien_en_trop.js, gardé dans qg_etat) pour
 * une entité : { le, compte, a_voir } ; jamais lu = { absent: true } (l'écran le dit) ; perso : null (pas de contrôle).
 * @param {string} s @param {number} an @param {any[]} ST @param {any} [deps] */
export async function rienEnTropDe(s, an, ST, deps = {}) {
  if (s === 'perso' || !Number.isInteger(an)) return null;
  const dest = s === 'lmnp' ? 'LMNP' : ((ST || []).find((x) => x.id === s) || {}).court;
  if (!dest) return null;
  try {
    const { CLE_BILAN } = await import('./_rien_en_trop.js');
    const b = await (deps.etatLire || (await import('./_souvenirs.js')).etatLire)(CLE_BILAN(an));
    if (!b || !b.le) return { absent: true };
    if (b.manque) return { le: b.le, manque: String(b.manque) };
    const p = (b.par || {})[dest] || { compte: {}, a_voir: [] };
    return { le: b.le, compte: p.compte || {}, a_voir: p.a_voir || [], n_a_voir: Number.isInteger(p.n_a_voir) ? p.n_a_voir : (p.a_voir || []).length, ...(Array.isArray(b.reserves) && b.reserves.length ? { reserves: b.reserves } : {}) };
  } catch (e) { return { erreur: /** @type {Error} */ (e).message }; }
}

/** @param {any} req @param {any} res @param {{send: Function, guard: Function, location?: any}} o location : base et délais de la location meublée, remplacés par les tests */
export async function opComptaEtat(req, res, { send, guard, location = {} }) {
  if (!guard(req, res)) return;
  const q = new URL(req.url, 'http://x').searchParams;
  const s = String(q.get('s') || 'lmnp');
  const { SOCIETES_TENUES: ST, IDS_SOCIETES: IDS, LMNP: CL, GESTION: CG, PERSO: CP } = await import('./_config.js');
  if (s === 'liste') {
    // Années proposées (D54) : de premiereAnnee des réglages (config/lmnp.json, config/gestion.json) à l'année en cours ;
    // close = anneesCloses de config/lmnp.json (les sociétés n'en ont pas). Rien d'écrit en dur.
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const annees = (/** @type {any} */ c, /** @type {any} */ closes) => anneesDe(c && c.premiereAnnee, Number(aujourdhuiParis().slice(0, 4)), closes || {});
    // D123 (lot P1) : perso : type et années lus dans config/perso.json (anneesPerso), jamais repris d'un autre fichier.
    // D110 (lot F1) : type d'entité lu en config (typeCompta) ; société : année close = décision d'affectation signée lue (config).
    const { anneesClosesSociete } = await import('./_compta_tresorerie_societe.js');
    const { chiffresSociete } = await import('./_config.js');
    const choix = choixRevue(CL, ST); // D370 : boutons de la revue unique (un par bien et par société), lus en config
    return send(res, 200, { entites: [{ id: 'lmnp', nom: 'Location meublée', type: (CL && CL.typeCompta) || null, annees: annees(CL, CL && CL.anneesCloses), choix },
      ...ST.map((x) => ({ id: x.id, nom: x.nom, type: x.typeCompta || null, annees: annees(CG, anneesClosesSociete(chiffresSociete(x.id))), choix })), { id: 'perso', nom: 'Perso', type: (CP && CP.typeCompta) || null, annees: anneesPerso(CP, Number(aujourdhuiParis().slice(0, 4))), choix }] });
  }
  if (s === 'reglages') return send(res, 200, await (await import('./_compta_reglages.js')).etatReglages(q.get('r'))); // D135 (REG1-REG5) : écran Réglages, lecture seule
  if (q.get('vue') === 'piece-doc') { // lot e48-carte-4 : pièce d'une écriture de la carte « cases prouvées » ouverte dans OneDrive (lecture seule)
    const P = await import('./_compta_piece_doc.js');
    /** @param {number} code @param {string} phrase */
    const page = (code, phrase) => { res.statusCode = code; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); return res.end(P.pageErreur(phrase)); };
    if (req.method !== 'GET') return page(405, 'Ouverture du document : lecture seulement.');
    if (!(await import('./_lib.js')).isLoggedIn(req)) return page(403, 'Connexion à l\'appli demandée pour ouvrir un document.'); // jamais pour la session robot en lecture seule
    if (!anValide(q.get('an'))) return page(...P.PHRASES_PIECE.cle);
    const F = await import('./_faits.js'), st = process.env.SUPABASE_URL ? F.stockageQgEtat() : null;
    const r = await P.lienPieceDoc({ s, an: Number(q.get('an')), doc: String(q.get('doc') || '') }, { faits: st ? F.creerFaits(st) : null, lireCles: (c) => /** @type {any} */ (st).lire(c),
      estSociete: (x) => ST.some((/** @type {any} */ y) => y.id === x && y.typeCompta === 'societeIS'), jeton: async () => (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access') });
    if ('url' in r) { res.statusCode = 302; res.setHeader('Location', r.url); res.setHeader('Cache-Control', 'no-store'); return res.end(); }
    if (r.detail) console.warn('piece-doc', r.code, r.detail);
    return page(r.statut, r.phrase);
  }
  if (s !== 'lmnp' && s !== 'perso' && !IDS.includes(s)) return send(res, 400, { erreur: 'entité inconnue' });
  if (q.get('an') != null && !anValide(q.get('an'))) return send(res, 400, { erreur: 'année illisible' });
  if (q.get('vue') === 'cases-prouvees') { // lot e48-carte : carte « X justes sur Y » de l'Accueil d'une société (api/_compta_cases_prouvees.js), lecture seule
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const F = await import('./_faits.js'), st = process.env.SUPABASE_URL ? F.stockageQgEtat() : null;
    const an = q.get('an') ? Number(q.get('an')) : Number(aujourdhuiParis().slice(0, 4));
    if (s === 'lmnp') { // lot cases-locations-1 : même vue pour la location meublée
      const { statut_http: st2, ...l } = /** @type {any} */ (await (await import('./_compta_cases_locations.js')).etatCasesLocation(an, { enCours: Number(aujourdhuiParis().slice(0, 4)), caseDemandee: q.get('case'), jeuDemande: q.get('jeu'), ...location }));
      return send(res, st2 || 200, l);
    }
    // lot e48-carte-2 : erreur = vrai statut HTTP (503 base lente ou absente, 409 calcul changé, 500 illisible), phrase française dans « erreur »
    const { statut_http: code, ...o } = /** @type {any} */ (await (await import('./_compta_cases_prouvees.js')).etatCasesProuvees(s, an, { faits: st ? F.creerFaits(st) : null, lireCles: (c) => /** @type {any} */ (st).lire(c),
      estSociete: (x) => ST.some((/** @type {any} */ y) => y.id === x && y.typeCompta === 'societeIS'),
      caseDemandee: q.get('case'), jeuDemande: q.get('jeu') })); // lot e48-carte-3 : écritures d'une case au clic
    return send(res, code || 200, o);
  }
  if (q.get('vue') === 'comptable') return send(res, 200, await (await import('./_compta_bilan.js')).etatBilan(s, q)); // D64 : parcours du bilan comptable (api/_compta_bilan.js)
  if (q.get('vue') === 'piece') return (await import('./_lmnp_pieces.js')).opPiece(s, q, res, send); // D66 : pièces comptables produites par l'appli (téléchargement)
  if (q.get('vue') === 'fraicheur') { // D100 : « À jour au … » : toujours l'état d'aujourd'hui, quelle que soit l'année affichée
    const { aujourdhuiParis } = await import('./_lmnp.js');
    try {
      const at = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
      return send(res, 200, await (await import('./_compta_fraicheur.js')).lireFraicheur(at, Number(aujourdhuiParis().slice(0, 4))));
    } catch (e) {
      if (e && /** @type {any} */ (e).reconnect) return send(res, 200, { erreur: 'OneDrive à reconnecter', reconnect: true });
      throw e;
    }
  }
  if (q.get('vue') === 'preuves') { // D401 : tableau des preuves de la trésorerie (Excel), même source que l'écran
    if (s !== 'lmnp') return send(res, 400, { erreur: 'tableau des preuves : location meublée seulement' });
    const P = await import('./_compta_preuves.js'), e = await photo(s, q, send), an = (e && e.an) || q.get('an') || '';
    // D402 : ranger=1 (POST) : le serveur écrit le fichier dans OneDrive à côté du registre ; panne dite, jamais tue
    if (q.get('ranger') === '1') { if (req.method !== 'POST') return send(res, 405, { erreur: 'ranger : POST seulement' }); if (!e || !e.cashflow) return send(res, 503, { erreur: 'trésorerie illisible : rien rangé' });
      const L = await import('./_lmnp.js'), at = await (await import('./_tri.js')).jetonServeur('Files.ReadWrite offline_access'); if (!at) return send(res, 503, { erreur: 'connexion OneDrive indisponible' });
      return P.rangerPreuves(at, P.cheminPreuves(L.registreChemin(Number(an)), an), P.xlsxSimple(P.feuillesPreuves(e))).then((r) => send(res, 200, r), (x) => send(res, 502, { erreur: String((x && x.message) || x) })); }
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`Tableau des preuves ${an}.xlsx`)}`);
    return res.end(P.xlsxSimple(P.feuillesPreuves(e)));
  }
  // Lot agenda-calendrier-frais-1 (27/12/2026) : calendrier seul, lu dans config/calendrier.json (ni OneDrive, ni base) : l'Agenda reste juste
  // quand la lecture des chiffres échoue et que l'écran garde une vieille copie.
  if (q.get('vue') === 'calendrier') return send(res, 200, await calendrierDe(s));
  if (q.get('vue') === 'photo') return send(res, 200, await photo(s, q, send)); // D53 : état des lieux (appartements, rendez-vous)
  // Copie datée de la dernière lecture réussie (D43, D52) : renvoyée tout de suite, la relecture en direct (OneDrive, lente) suit.
  const ce = await import('./_copie_ecran.js');
  const cle = ce.cleCopie('compta', s, q.get('an') || '');
  if (q.get('copie') === '1') return send(res, 200, await ce.copieLue(cle));
  try {
    const { OUTILS } = await import('./_outils_notes.js');
    const outil = OUTILS.find((o) => o.name === (s === 'lmnp' ? 'etat_lmnp' : 'etat_gestion'));
    if (!outil) return send(res, 500, { erreur: 'outil introuvable' });
    const an = q.get('an') ? Number(q.get('an')) : undefined;
    const d = await /** @type {any} */ (outil).run(s === 'lmnp' ? { an } : { societe: s, an });
    if (d && !d.erreur) d.rien_en_trop = await rienEnTropDe(s, Number(d.annee || an || NaN), ST); // D168 (point 10)
    if (d && !d.erreur && s === 'lmnp') d.etape_papiers = (await import('./_compta_bilan.js')).etapePapiers(d); // lot 49-3 : même lecture pour l'Accueil et le Bilan comptable
    if (d && !d.erreur && !d.depuisCache) await ce.copieGardee(cle, d); // gardée pour l'ouverture suivante
    return send(res, d && d.erreur ? 400 : 200, d);
  } catch (e) { console.warn('compta-etat', /** @type {Error} */ (e).message); return send(res, 500, { erreur: /** @type {Error} */ (e).message }); }
}

/**
 * État des lieux de la 1re page (D53, demande de Franck du 09/12 12 h 35) : l'économie de chaque bien, lue dans le registre
 * de la location meublée (même moteur que l'onglet Chiffres de /lmnp : recettes, charges, amortissements par bien), et les
 * prochains rendez-vous de l'agenda Outlook. Rien n'est calculé ici ; une source absente est dite, jamais remplacée par 0.
 * Copie datée gardée comme pour l'état (D52).
 * @param {string} s @param {URLSearchParams} q
 */
/** Déclarations et paiements de l'année pour une entité (D58) : calendrier fiscal déjà dans l'appli (config/calendrier.json,
 * api/_calendrier.js, sources citées), filtré sur le nom de l'entité ; les faites et « sans objet » sont retirées.
 * @param {string} s entité @param {any} deps */
export async function calendrierDe(s, deps = {}) {
  try {
    const { CALENDRIER, PERSO, SOCIETES_TENUES, PRENOM } = deps.config || (await import('./_config.js'));
    const { echeances } = deps.calendrier || (await import('./_calendrier.js'));
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const nom = s === 'lmnp' ? 'LMNP' : s === 'perso' ? PRENOM : ((SOCIETES_TENUES || []).find((x) => x.id === s) || {}).court;
    // D63 : qui fait chaque tâche (config/calendrier.json › quiFait) : règle par id « <clé>-AAAA », puis par obligation ; sans règle = rien
    // (l'écran dit « à vérifier »). Jamais deviné ici : la règle est recopiée telle qu'écrite dans la configuration.
    const qf = (CALENDRIER && CALENDRIER.quiFait) || null;
    const regle = (/** @type {any} */ e) => {
      if (!qf) return null;
      const id = String(e.id || ''), parId = qf.parId || {};
      const k = Object.keys(parId).find((x) => id.length === x.length + 5 && id.startsWith(x + '-') && /^\d{4}$/.test(id.slice(-4)));
      return (k && parId[k]) || (e.obligation && (qf.parObligation || {})[e.obligation]) || null;
    };
    if (!nom) return { calendrier: [], calendrierErreur: 'entité absente du calendrier', ...(qf ? { quiFait: { libelles: qf.libelles || {}, taches: qf.taches || {} } } : {}) };
    const r = echeances(CALENDRIER, deps.auj || aujourdhuiParis(), { perso: PERSO });
    // D109 (M3) : lien d'une échéance (bouton de l'Agenda), recopié tel qu'écrit dans config/calendrier.json › echeances[].lien
    // D115 (F5) : une ligne développée (TVA, acomptes : « tva-x-t4-AAAA ») prend le lien de son échéance de départ (« tva-x-AAAA »)
    const lienDe = (/** @type {any} */ e) => { const L = ((CALENDRIER && CALENDRIER.echeances) || []), id = String(e.id || ''); const c = L.find((/** @type {any} */ x) => x && x.id === id) || L.find((/** @type {any} */ x) => x && x.regle && /-\d{4}$/.test(String(x.id)) && id.startsWith(String(x.id).slice(0, -4)) && id.endsWith(String(x.id).slice(-5))); const et = c && Array.isArray(c.etapes) ? c.etapes.filter((/** @type {any} */ x) => typeof x === 'string' && x).map(String) : []; /* D117 (G-3) : « Comment faire » lu dans config/calendrier.json (echeances[].etapes) */ return { ...(c && c.lien && /^https:\/\/[^\s"<>]+$/.test(String(c.lien.url)) && c.lien.texte ? { lien: { texte: String(c.lien.texte), url: String(c.lien.url) } } : {}), ...(et.length ? { etapes: et } : {}) }; };
    return { calendrier: r.echeances.filter((e) => e.etat !== 'faite' && Array.isArray(e.qui) && e.qui.includes(nom)).map((e) => { const q = regle(e); return { date: e.date, quoi: e.titreEcran || e.quoi, etat: e.etat, ...(e.noteEcran ? { noteEcran: e.noteEcran } : {}), confirmee: !!e.confirmee, source: e.source || null, ...(e.aConfirmer ? { aConfirmer: e.aConfirmer } : {}), ...(e.sourcePeriodicite ? { sourcePeriodicite: e.sourcePeriodicite } : {}), ...(q ? { quiFait: q } : {}), ...lienDe(e) }; }), // D113 : source de la périodicité de TVA de la ligne
      ...(qf ? { quiFait: { libelles: qf.libelles || {}, taches: qf.taches || {} } } : {}) };
  } catch (e) { return { calendrier: [], calendrierErreur: /** @type {Error} */ (e).message }; }
}

/** Prochains rendez-vous Outlook (60 jours), à partir de l'heure de Paris du moment ; les 3 premiers. @param {any} deps */
async function rendezVousFrais(deps) {
  try {
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const auj = aujourdhuiParis(), fin = new Date(Date.parse(auj + 'T12:00:00Z') + 60 * 864e5).toISOString().slice(0, 10);
    const maint = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T').slice(0, 16);
    const r = await (deps.rendezVous || (await import('./_coeur/api.js')).rendezVous)(auj, fin);
    const futur = (/** @type {any} */ e) => e && e.debut && (String(e.debut).length > 10 && !e.journee ? String(e.debut).slice(0, 16) >= maint : String(e.debut).slice(0, 10) >= auj);
    return { agenda: r.agenda, rdv: r.agenda === 'ok' ? r.evenements.filter(futur).slice(0, 3).map((e) => ({ titre: e.titre || '', debut: e.debut, journee: !!e.journee, lieu: e.lieu || null })) : [] };
  } catch { return { agenda: 'erreur', rdv: [] }; }
}

/**
 * D61 (demande de Franck du 09/12/2026) : argent qui reste à la fin du dernier mois clos, en total, par appartement et par mois
 * (api/_compta_cashflow.js, pur), et la même chose pour l'année d'avant sur les mêmes mois si son registre est lu.
 * Sources : registre de l'année (ch, déjà lu), relevés pointés (« Pointage bancaire.json »), prêts de config/lmnp.json.
 * Dépendances injectées (tests) : sans lecteur de pointage ni de registre N-1 fourni, rien n'est lu sur le réseau (null = non lu).
 * @param {any} out @param {any} ch @param {any} at @param {any} deps
 */
async function ajouterCashflow(out, ch, at, deps, closes = {}) {
  try {
    const CF = await import('./_compta_cashflow.js');
    const L = deps.lmnp || (await import('./_lmnp.js'));
    const cfg = CF.configPrets(deps.configLmnp || (await import('./_config.js')).LMNP);
    const auj = deps.auj || L.aujourdhuiParis();
    const sansReseau = !!deps.chiffres;
    const lirePointage = deps.pointage || (sansReseau ? async () => null : (/** @type {number} */ a) => L.contenuJson(at, L.pointageChemin(a)));
    const lu = async (/** @type {number} */ a) => { try { return { v: await lirePointage(a) }; } catch (e) { return { v: null, e: /** @type {Error} */ (e).message }; } };
    const an = Number(ch.an);
    const p = await lu(an);
    // Lot D66 (A3) : année close = registre fourni en entier ; un doute d'une autre année ne la rend jamais incomplète (B3)
    // D216 : points réglés à l'écran (registre « Points réglés.json » de l'année) ; lecture en panne = aucun point réglé (rien caché)
    const lireRegles = deps.regles || (sansReseau ? async () => [] : (/** @type {number} */ a) => L.contenuJson(at, L.reglesChemin(a)));
    const regles = await Promise.resolve().then(() => lireRegles(an)).then((v) => (Array.isArray(v) ? v : []), () => []);
    // D248 : relevés de versement des plateformes et de la conciergerie (pièces des loyers) ; année close ou lecture en panne = rien
    const lireReleves = deps.releves || (sansReseau ? async () => null : async (/** @type {number} */ a) => (await import('./_compta_releves.js')).relevesVersements(at, { an: a }));
    const rel = closes[an] ? null : await Promise.resolve().then(() => lireReleves(an)).catch((e) => ({ panne: /** @type {Error} */ (e).message || String(e) }));
    // D383 : fiches des fichiers nommés au registre (montant lu) ; panne = aucune (pièces restent « nommées, pas encore relues »)
    const lireFiches = deps.fiches || (sansReseau ? async () => null : async (/** @type {any[]} */ biens) => (await import('./_compta_pieces_relues.js')).fichesNommees(biens));
    let panneFiches = ''; const fichesLues = closes[an] ? null : await Promise.resolve().then(() => lireFiches(ch.biens || [])).catch((e) => { panneFiches = String((e && e.message) || e).slice(0, 150); return null; });
    const cf = CF.cashflowLMNP({ an, aujourdhui: auj, biens: ch.biens || [], acquisitions: ch.acquisitions || [], pointage: p.v, config: cfg, close: !!closes[an], regles, releves: rel && !rel.panne ? rel : null, fichesLues });
    // D400 (TRE2, sens banque → trésorerie) : mouvement d'un compte de la location compté dans aucun total = mois et bien incomplets
    if (!closes[an] && p.v) {
      const BR = await import('./_compta_banque_reliee.js'), C = deps.configBanque || (await import('./_config.js'));
      const noms = (ch.biens || []).map((/** @type {any} */ b) => b.nom), sa = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const biensDe = (/** @type {string} */ c) => { const r = ((C.POINTAGE && C.POINTAGE.biensCompte) || []).find((/** @type {any} */ [rc]) => rc instanceof RegExp && rc.test(String(c || ''))); return r && r[1] instanceof RegExp ? noms.filter((/** @type {string} */ n) => r[1].test(sa(n))) : null; };
      BR.appliquerBanqueReliee(cf, BR.mouvementsNonRelies({ an, moisMax: cf.dernierMoisClos, pointage: p.v, reliees: cf.banqueReliee || [], noms, biensDe, regles: ((C.LMNP && C.LMNP.cashflow) || {}).banqueAttendue || {}, registre: ch.biens || [] })); // D403 : registre = raisons écrites
      // D424 (lot 1, A2) : mois sans relevé d'un compte pointé = mois, bien (compte attitré) et total incomplets
      const BJ = await import('./_banque_juge.js');
      const manq = BJ.comptesManquants({ couverture: BJ.couverturePointage(p.v), comptes: BJ.comptesAttendus((C.LMNP || {}).comptesPointes, (C.POINTAGE || {}).biensCompte), an, maintenant: Date.parse(`${auj}T12:00:00Z`) });
      (await import('./_compta_releves_manquants.js')).marquerRelevesManquants(cf, manq, { an, moisMax: cf.dernierMoisClos, biensDe });
    }
    if (!closes[an]) (await import('./_compta_ecarts_gerant.js')).marquerEcartsGerant(cf); // D425 (A6) : écart gérant relié sans centime = incomplet
    if (!closes[an] && p.v && Array.isArray(p.v.doublons) && cf && cf.total) { const c = /** @type {any} */ (cf); c.doublonsLus = p.v.doublons; c.total.preuve = { ...(c.total.preuve || {}), doublonsLus: p.v.doublons.length + (Number(p.v.doublonsCoupes) || 0) }; } // D426 (A8) : mouvements lus deux fois, comptés une fois, montrés
    if (!closes[an] && p.v && Array.isArray(p.v.lignes) && cf && cf.total) { const C = deps.configBanque || (await import('./_config.js')); const lm = new Set((await import('./_banque_juge.js')).comptesAttendus((C.LMNP || {}).comptesPointes, (C.POINTAGE || {}).biensCompte).map((/** @type {any} */ x) => x.compte)); const n = (await import('../robots/virements_internes.mjs')).sansArriveeLmnp(p.v.lignes, (c) => lm.has(c)).length; if (n) { const c = /** @type {any} */ (cf); c.total.preuve = { ...(c.total.preuve || {}), virementsSansArrivee: n }; } } // D473 (A17) : mesure, aucun total changé
    if (panneFiches) cf.doutes.push({ texte: 'Fiches des pièces illisibles', detail: panneFiches, auto: 'montants relus à la prochaine ouverture ; pièces restent « nommées, pas encore relues »' });
    if (rel && rel.panne) cf.doutes.push({ texte: 'Relevés de versement illisibles', detail: rel.panne, auto: 'relus à la prochaine ouverture ; loyers non prouvés restent hors trésorerie' });

    const illisible = (/** @type {any} */ c, /** @type {number} */ a, /** @type {string} */ e) => { const x = { texte: `Relevés pointés ${a} illisibles : relancer la lecture`, detail: `« Pointage bancaire.json » ${a} : ${e}` }; c.alertes = [x, ...(c.alertes || []).filter((y) => !/^Relevés \d{4} à pointer/.test(y.texte))]; c.manques = c.alertes.map((y) => y.texte); };
    if (p.e) illisible(cf, an, p.e);
    out.cashflow = cf;
    // Année d'avant, mêmes mois : registre N-1 (onglets Recettes et Charges) et relevés pointés N-1 ; absent = pas de comparaison.
    const lireN1 = deps.chiffresN1 || (sansReseau ? async () => null : async (/** @type {number} */ a) => {
      const [recettes, charges] = await Promise.all(['Recettes', 'Charges'].map((o) => L.lireOnglet(at, L.registreChemin(a), o)));
      if (!recettes || !charges) return null;
      return L.calculerChiffres({ charges, recettes, amortissements: [], reports: [], an: a });
    });
    // Relecture du 09/12 (G2, M3) : une panne de la comparaison est dite (n1Erreur), jamais un « pas de comparaison » muet ;
    // cashflowComplet = relevés N et N-1 lus sans panne, rien d'incomplet : seule une telle copie d'année close est figée.
    let n1Sur = true;
    const premiere = Number(((deps.configLmnp || (await import('./_config.js')).LMNP) || {}).premiereAnnee) || 0;
    if (cf.dernierMoisClos > 0 && !(premiere && an - 1 < premiere)) {
      let c1 = null, e1 = null;
      try { c1 = await lireN1(an - 1); } catch (e) { e1 = /** @type {Error} */ (e).message || String(e); }
      if (e1) { out.n1Erreur = `comparaison avec ${an - 1} : lecture impossible (${e1})`; n1Sur = false; }
      else if (c1 && Array.isArray(c1.biens)) {
        const p1 = await lu(an - 1);
        out.n1 = CF.cashflowLMNP({ an: an - 1, aujourdhui: auj, biens: c1.biens, acquisitions: c1.acquisitions || [], pointage: p1.v, config: cfg, moisMax: cf.dernierMoisClos, close: !!closes[an - 1] });
        if (p1.e) illisible(out.n1, an - 1, p1.e);
        for (const x of out.n1.biens || []) { delete /** @type {any} */ (x).detail; delete /** @type {any} */ (x).horsTresorerie; } // D91 : lignes de l'année d'avant inutiles à l'écran (copie plus légère)
        n1Sur = !p1.e && p1.v != null && !!out.n1.total.complet;
      } else { out.n1Erreur = `comparaison avec ${an - 1} : registre ${an - 1} non lu`; n1Sur = false; }
    }
    out.cashflowComplet = !p.e && p.v != null && !!cf.total.complet && !cf.manques.length && n1Sur;
  } catch (e) { out.cashflowErreur = /** @type {Error} */ (e).message; out.cashflowComplet = false; }
}

/** Lot D66 (A3) : résultat fiscal définitif d'une année close, lu dans config/lmnp.json › plaquettesCorrigees (liasse corrigée
 * du cabinet, cases lues), en centimes, avec sa source ; {} si absent. @param {any} an @param {any} deps */
/** @param {number} an @param {any} [deps] @param {number|null} [registre] résultat comptable du registre (centimes), pour l'écart avec la liasse (D102) */
export async function fiscalDefinitif(an, deps = {}, registre = null) {
  const pc = (((deps.configLmnp || (await import('./_config.js')).LMNP) || {}).plaquettesCorrigees || {})[an];
  if (!pc || typeof pc.resultatFiscal !== 'number') return {};
  const src = `${pc.fichier || 'liasse corrigée'}${pc.luLe ? `, lue le ${pc.luLe}` : ''}`;
  // DC40 / DC42 (Franck, 09/12/2026) : bilan synthétique et résultat comptable d'une année close, cases LUES telles quelles (euros →
  // centimes), jamais recalculées ; case absente = null (« à vérifier » à l'écran). Déficits reportables : config/lmnp.json ›
  // deficitsParOrigine (déclaration corrective lue).
  const b = pc.b || {}, cen = (/** @type {any} */ v) => (typeof v === 'number' ? Math.round(v * 100) : null);
  const dp = ((((deps.configLmnp || (await import('./_config.js')).LMNP) || {}).deficitsParOrigine || {})[an]) || null;
  const rep = dp && dp.repartition ? Object.entries(dp.repartition).map(([a, v]) => ({ an: a, montant: cen(v) })) : null;
  const comptable = {
    lignes: [['Loyers et produits', '218', b['218']], ['Charges', '242', b['242']], ['Impôts et taxes', '244', b['244']], ['Intérêts d’emprunt', '294', b['294']], ['Amortissements de l’année', '254', b['254']]].map(([lib, c, v]) => ({ lib, case: c, montant: cen(v) })),
    resultat: cen(b['310']), source: `${src} : 2033-B, cases 218, 242, 244, 294, 254 et 310`
  };
  // D102 (audit du 13/12, chiffre « à vérifier ») : les appartements viennent du registre, le total de la liasse du cabinet (D74) :
  // l'écart entre les deux est donné ici (registre − liasse), jamais recalculé à l'écran
  if (typeof registre === 'number' && typeof comptable.resultat === 'number') /** @type {any} */ (comptable).ecartRegistre = registre - comptable.resultat;
  // DC43 (Franck, 09/12/2026 22 h 05 : « un vrai résumé du bilan ») : réintégration art. 39 C (case 318) et impôt. Impôt = 0 seulement si
  // le résultat fiscal lu vaut 0 ET la case 5NA lue dans la déclaration vaut 0 ; sinon null (« à vérifier » : jamais calculé ici).
  const c2042 = (((deps.configPerso || (await import('./_config.js')).PERSO) || {})[`annee${an}`] || {}).cases2042 || null;
  const { casesEnVigueur } = await import('./_comparer_cases.js');
  const v5NA = c2042 ? casesEnVigueur(c2042)['5NA'] : undefined;
  const impot = pc.resultatFiscal === 0 && v5NA === 0 ? { montant: 0, case5NA: 0, source: `${c2042.source || (c2042.corrective && c2042.corrective.source) || 'déclaration des revenus'} : case 5NA` } : null;
  return { fiscalDefinitif: { resultat: Math.round(pc.resultatFiscal * 100), source: `${src}${pc.resultatFiscalSource ? ` : ${pc.resultatFiscalSource}` : ''}`,
    reintegration: cen(b['318']), impot,
    amortReportes: cen(b['318']), amortSource: `${src} : 2033-B case 318 (art. 39 C)`,
    // relecture (M1) : total des amortissements reportés = état de suivi 39 C, colonne H (cumul), dont l'année = case 318
    amortReportesCumul: cen((pc.e39C || {}).H), amortCumulSource: `${src} : état de suivi 39 C, colonne H`,
    deficits: rep ? { total: rep.every((x) => typeof x.montant === 'number') ? rep.reduce((s, x) => s + /** @type {number} */ (x.montant), 0) : null, parAnnee: rep, source: String(dp.source || '') } : null, comptable } };
}

/** D91 : la copie porte-t-elle les lignes de chaque montant (cashflow.biens[].detail) ? */
const avecLignes = (/** @type {any} */ g) => Array.isArray(g.cashflow && g.cashflow.biens) && g.cashflow.biens.every((/** @type {any} */ x) => Array.isArray(x.detail) && Array.isArray(x.horsTresorerie)) && Array.isArray(g.biens) && g.biens.every((/** @type {any} */ x) => Array.isArray(x.lignes)); // D218 : + lignes du résultat et écritures sans argent
/** D91 : mêmes chiffres au centime (total et chaque appartement : 4 composantes, reste, résultat comptable). */
export function memesChiffres(/** @type {any} */ a, /** @type {any} */ b) {
  const K = ['loyers', 'depenses', 'pret', 'impots', 'reste'];
  const ta = (a.cashflow || {}).total || {}, tb = (b.cashflow || {}).total || {};
  if (K.some((k) => ta[k] !== tb[k])) return false;
  const ba = (a.cashflow || {}).biens || [], bb = (b.cashflow || {}).biens || [];
  if (ba.length !== bb.length || ba.some((x, i) => !bb[i] || bb[i].nom !== x.nom || K.some((k) => x[k] !== bb[i][k]))) return false;
  const ra = a.biens || [], rb = b.biens || [];
  return ra.length === rb.length && ra.every((x, i) => rb[i] && rb[i].nom === x.nom && rb[i].resultatComptable === x.resultatComptable);
}

/** D110 (lot F1) : type d'une entité, lu en config (config/lmnp.json › typeCompta, config/gestion.json › societes[id].typeCompta) :
 * « location » (location meublée), « societeIS » (société à l'IS) ; absent = null (pas d'état des lieux chiffré). @param {string} s @param {any} [deps] */
export async function typeEntite(s, deps = {}) {
  const C = deps.config || (await import('./_config.js'));
  if (s === 'lmnp') return (C.LMNP && C.LMNP.typeCompta) || null;
  if (s === 'perso') return (C.PERSO && C.PERSO.typeCompta) || null; // D123 (lot P1) : « foyer »
  const x = (C.SOCIETES_TENUES || []).find((/** @type {any} */ y) => y.id === s);
  return (x && x.typeCompta) || null;
}

/**
 * D110 (lot F1) : état des lieux chiffré d'une société à l'IS (même forme d'écran que la location meublée). Trésorerie nette des
 * relevés lus et résultat comptable (api/_compta_tresorerie_societe.js, pur) ; année close = résultat lu (décision signée), pas de
 * relecture des relevés. Dépendances injectées (tests) : configSociete, releves (lecteur), comptaTenue, at, auj.
 * @param {string} s @param {number} an @param {any} deps
 */
export async function photoSociete(s, an, deps = {}) {
  const TS = await import('./_compta_tresorerie_societe.js');
  const cfg = deps.configSociete || (await import('./_config.js')).chiffresSociete(s);
  if (!cfg) return { photoErreur: 'chiffres de la société absents de la configuration' };
  const { aujourdhuiParis } = await import('./_lmnp.js');
  const auj = deps.auj || aujourdhuiParis();
  const close = !!TS.anneesClosesSociete(cfg)[an];
  const rcfg = cfg.releves || {};
  const comptes = (rcfg.comptes || (rcfg.compte ? [{ compte: rcfg.compte }] : [])).map((/** @type {any} */ c) => String(c.compte));
  const prec = cfg.liasse && cfg.liasse.annees && cfg.liasse.annees[String(an - 1)];
  const out = /** @type {any} */ ({ type: 'societeIS', an, close });
  let tenue = null, estimations = [];
  if (!close) {
    try {
      const at = deps.at !== undefined ? deps.at : await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
      if (!at) out.photoErreur = 'Connexion OneDrive indisponible';
      else {
        const releves = await (deps.releves || (await import('./_releves.js')).relevesComptes)(at, rcfg, an);
        tenue = await (deps.comptaTenue || (await import('./_ecritures.js')).comptaTenue)(s, an, { releves });
        if (tenue && tenue.texte) {
          const { parseFEC } = await import('./_fec.js');
          // estimations de l'appli (journal EST) : jamais comptées, seulement dites à côté du résultat provisoire
          estimations = (parseFEC(tenue.texte, { details: true }).detail || []).filter((x) => x.journal === 'EST' && /^[67]/.test(x.compte)).map((x) => ({ compte: x.compte, lib: x.lib, montant: x.debit - x.credit }));
        }
        if (tenue && tenue.erreurs && tenue.erreurs.length) out.erreursTenue = tenue.erreurs.slice(0, 20);
        // D422 (lot 3) : révision du FEC de l'année (hors estimations) et de la suite des factures émises
        // relecture D422 (G1) : suite des factures émises PAS branchée tant que le numéro lu n'est pas sûr (lireFactureEmise peut prendre un jour de date ou la facture citée par un avoir : faux trous)
        if (tenue && tenue.texte) out.revision = (await import('./_revision.js')).revisionSociete({ an, lignes: (await import('./_fec.js')).parseFEC(tenue.texte, { details: true }).detail || [] });
      }
    } catch (e) { if (e && /** @type {any} */ (e).reconnect) out.photoErreur = 'OneDrive à reconnecter'; else out.photoErreur = /** @type {Error} */ (e).message; }
  }
  const noms = Object.fromEntries((rcfg.comptes || []).filter((/** @type {any} */ c) => c && c.nom).map((/** @type {any} */ c) => [String(c.compte), String(c.nom)])); // D115 (F5) : nom de chaque compte en mots (config › releves.comptes[].nom)
  out.tresorerie = TS.tresorerieSociete({ an, aujourdhui: auj, tenue, comptes, noms, balancePrec: prec && Array.isArray(prec.balance) ? prec.balance : null, close });
  out.resultat = TS.resultatSociete({ an, cfg, tenue, estimations, controle: out.tresorerie.controle }); // MOYEN 3 (relecture F1+F4) : même contrôle
  if (out.revision && out.revision.length && out.resultat) { // D422 : visible à l'écran, même état qu'aux chiffres préparés (relecture M2)
    out.resultat.aVerifier = [...(out.resultat.aVerifier || []), ...out.revision.map((x) => ({ texte: `Révision : ${x.texte}`, detail: x.detail }))];
    if (!close && out.resultat.statut === 'provisoire') { out.resultat.statut = 'à vérifier'; out.resultat.raisons = [...(out.resultat.raisons || []), ...out.revision.map((x) => `Révision : ${x.texte}`)]; }
  }
  // Comparé à l'année d'avant (à l'année seulement) : résultat et charges lus, si l'année d'avant est dans la configuration
  const premiere = Number(((deps.gestion || (await import('./_config.js')).GESTION) || {}).premiereAnnee) || 0;
  if (!(premiere && an - 1 < premiere)) out.n1 = { an: an - 1, resultat: TS.resultatSociete({ an: an - 1, cfg }) };
  return out;
}

export async function photo(s, q, _send, deps = {}) {
  const ce = deps.ce || (await import('./_copie_ecran.js'));
  const cle = ce.cleCopie('compta-photo', s, q.get('an') || '');
  if (q.get('copie') === '1') return ce.copieLue(cle);
  const type = await typeEntite(s, deps);
  if (type === 'foyer') {
    // D123 (lot P1) : perso : rendez-vous et calendrier perso (config/calendrier.json) ; année close = avis d'impôt lu. Chiffre : impôt sur le revenu (api/_compta_impot_perso.js).
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const auj = deps.auj || aujourdhuiParis(), an = Number(q.get('an')) || Number(auj.slice(0, 4));
    const C = deps.config || (await import('./_config.js'));
    const close = !!anneesPerso(C.PERSO, Number(auj.slice(0, 4))).find((x) => x.an === an && x.close);
    const out = /** @type {any} */ ({ entite: s, type, an, close, ...(await rendezVousFrais(deps)), ...(await calendrierDe(s, { ...deps, auj })) });
    try { // D123 (choix de Franck du 14/12 10 h 22) : chiffre du haut = impôt sur le revenu (lu sur l'avis, ou estimé provisoire)
      const PE = deps.perso || (await import('./_perso.js'));
      const etatP = PE.etatPerso();
      out.impot = (await import('./_compta_impot_perso.js')).impotPerso({ an, perso: C.PERSO, etat: etatP });
      out.resultats = (await import('./_compta_resultats_perso.js')).resultatsPerso({ an, perso: C.PERSO, etat: etatP, impot: out.impot }); // D125 (lot P3) : onglet Résultats perso
      // D128 (lot P6) : années que la page /perso montre elle-même (lues dans etatPerso, jamais tirées de l'année affichée) ;
      // année en cours : avis corrigé encore attendu de l'année d'avant (même fonction que sa carte, D72), pour l'Agenda et l'Accueil
      out.anneeCloturee = Number(etatP.anneeCloturee) || null; out.anneeEstimee = Number(etatP.annee) || null;
      if (close) out.datesAnnee = (await import('./_compta_bilan_perso.js')).datesAnneePerso((C.PERSO || {})[`annee${an}`]); // D131 (P9, A13, G5) : dates lues, même fonction que le Bilan
      if (!close) {
        const ip = (await import('./_compta_impot_perso.js')).impotPerso({ an: an - 1, perso: C.PERSO, etat: etatP }), aPrec = (C.PERSO || {})[`annee${an - 1}`] || {};
        const att = ip.statut === 'lu' && !(aPrec.avisCorrige && aPrec.avisCorrige.source) ? ip.aVerifier.find((x) => x && x.texte === 'Avis corrigé attendu') : null;
        if (att) out.avisCorrigeAttendu = { an: an - 1, detail: att.detail };
      }
    } catch (e) { out.impotErreur = /** @type {Error} */ (e).message; }
    if (!out.calendrierErreur && out.agenda === 'ok') await ce.copieGardee(cle, out);
    return out;
  }
  if (type === 'societeIS') {
    // D110 (lot F1) : société à l'IS : rendez-vous, échéances et chiffres (relevés, résultat) ; copie gardée seulement si tout est lu
    const { aujourdhuiParis } = await import('./_lmnp.js');
    const an = Number(q.get('an')) || Number((deps.auj || aujourdhuiParis()).slice(0, 4));
    const out = /** @type {any} */ ({ entite: s, ...(await rendezVousFrais(deps)), ...(await calendrierDe(s, deps)), ...(await photoSociete(s, an, deps)) });
    if (!out.photoErreur && !out.erreursTenue && !out.calendrierErreur && out.agenda === 'ok') await ce.copieGardee(cle, out);
    return out;
  }
  // Année close (config/lmnp.json anneesCloses) : chiffres figés. Une fois gardés, ils ne sont plus relus (demande de Franck
  // du 09/12 : « pour des années déjà écoulées, cette page ne bouge plus »).
  const { ANNEES_CLOSES } = deps.closes ? { ANNEES_CLOSES: deps.closes } : await import('./_lmnp.js');
  const anQ = Number(q.get('an')) || 0, close = !!(anQ && ANNEES_CLOSES[anQ]);
  // Seule une copie gardée quand l'année était déjà close est figée ; les rendez-vous, eux, sont toujours relus.
  // D61 : une copie d'avant l'argent qui reste (sans cashflow) est relue une fois pour l'ajouter. Relecture du 09/12 (G2) : seule une
  // copie dont l'argent qui reste ET la comparaison N-1 ont été lus sans panne ni manque (cashflowComplet) est figée ; sinon relue.
  let ancienne = null; // D91 : copie figée d'avant les lignes (detail) : relue une fois, gardée seulement si les chiffres sont identiques
  if (close) { const g = await ce.copieLue(cle); if (g && !g.copieAbsente && g.close === true && g.total && 'avantAmort' in g.total && (s !== 'lmnp' || (g.cashflow && g.cashflowComplet === true && g.cashflow.total && Array.isArray(g.cashflow.total.familles) && g.biens && g.biens.every((/** @type {any} */ x) => 'resultatComptable' in x)))) { if (s === 'lmnp' && !avecLignes(g)) ancienne = g; else return { ...g, ...(s === 'lmnp' ? await fiscalDefinitif(anQ, deps, ((g && g.total) || {}).resultatComptable) : {}), ...(await rendezVousFrais(deps)), ...(await calendrierDe(s, deps)), close: true, figee: true }; } }
  const out = /** @type {any} */ ({ entite: s, ...(close ? { close: true } : {}) });
  Object.assign(out, await rendezVousFrais(deps), await calendrierDe(s, deps));
  if (s === 'lmnp') {
    try {
      const at = deps.at !== undefined ? deps.at : await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
      if (!at) out.biensErreur = 'Connexion OneDrive indisponible';
      else {
        const ch = await (deps.chiffres || (await import('./_lmnp.js')).chiffresLMNP)(at, { an: q.get('an') || undefined });
        if (ch.absent) out.biensErreur = `registre absent : ${ch.registre || ''}`;
        else {
          out.close = !!ANNEES_CLOSES[ch.an]; // année close (config/lmnp.json) : chiffres finalisés, une rectification suit V6 (nouvelle version avec motif)
          out.an = ch.an; out.registre = ch.registre || null; out.lu_le = ch.maj || null;
          // DC42 (Franck, 09/12/2026) : résultat comptable par appartement = loyers − charges déductibles (intérêts et impôts compris) −
          // amortissements de l'année, calculé ICI seulement (registre) ; une valeur non lue = null, jamais un 0 supposé.
          // Relecture (M2) : par appartement, apresAmort de api/_lmnp.js (seule source) ; total = avantAmort − amort du même moteur.
          const rc = (/** @type {any} */ x) => ([x.recettes, x.charges, x.amort].every((v) => typeof v === 'number' && isFinite(v)) ? x.recettes - x.charges - x.amort : null);
          const ok = (/** @type {any} */ v) => (typeof v === 'number' && isFinite(v) ? v : null);
          // D218 : lignes du résultat comptable (registre, mêmes règles que les totaux ; écritures sans argent marquées) : clic à l'écran et chiffres_compta
          const { lignesResultatBien } = await import('./_compta_chiffres.js'), { SANS_ARGENT } = await import('./_compta_cashflow.js');
          out.biens = (Array.isArray(ch.biens) ? ch.biens : []).map((b) => ({ nom: b.nom, recettes: b.recettes, charges: b.charges, amort: b.amort, resultatComptable: 'apresAmort' in b ? ok(b.apresAmort) : rc(b), lignes: lignesResultatBien(b, ch.acquisitions || [], ch.an, SANS_ARGENT) }));
          out.total = ch.total ? { recettes: ch.total.recettes, charges: ch.total.charges, avantAmort: ch.total.avantAmort, amort: ch.total.amort, resultatComptable: rc({ recettes: ch.total.recettes, charges: ch.total.charges, amort: ch.total.amort }) } : null;
          // Résultat de la location meublée tel que calculé par le moteur (fiscalite, règle de l'article 39 C : l'amortissement
          // ne crée jamais de déficit, le surplus est reporté). Lu tel quel, jamais recalculé à l'écran (D55).
          const f = ch.fiscal, et = (/** @type {number} */ i) => (f && Array.isArray(f.etapes) && f.etapes[i] ? -Number(f.etapes[i].montant) || 0 : null);
          // Lot D66 (A3) : année close = résultat fiscal DÉFINITIF lu dans la liasse corrigée du cabinet (config/lmnp.json ›
          // plaquettesCorrigees), jamais recalculé ; absent = rien (l'écran garde le résultat du registre, dit comme tel).
          if (out.close) Object.assign(out, await fiscalDefinitif(ch.an, deps, ((out.total) || {}).resultatComptable));
          if (f && typeof f.imposable === 'number') out.fiscal = { amortDeduit: et(0), ardUtilise: et(1), defUtilise: et(2), imposable: f.imposable, ardFin: f.reportsFin ? f.reportsFin.ard : null, deficitsFin: f.reportsFin ? f.reportsFin.deficits : null };
          await ajouterCashflow(out, ch, at, deps, ANNEES_CLOSES); // D61 : ce que la location rapporte vraiment (prêts compris), et l'année d'avant
          if (Array.isArray(ch.sourcesNonLues) && ch.sourcesNonLues.length) out.sourcesNonLues = ch.sourcesNonLues;
          if (Array.isArray(ch.erreurs) && ch.erreurs.length) out.erreursRegistre = ch.erreurs.length;
        }
      }
    } catch (e) { out.biensErreur = /** @type {Error} */ (e).message; }
  }
  // D91 (relecture) : une année close figée n'est remplacée que si la relecture donne EXACTEMENT les mêmes chiffres, sans manque ;
  // sinon la copie figée reste à l'écran (sans lignes, dit), rien n'est écrit et l'écart n'est jamais montré comme un nouveau chiffre.
  if (ancienne && !(out.cashflowComplet === true && memesChiffres(ancienne, out))) {
    const g = /** @type {any} */ (ancienne);
    return { ...g, ...(s === 'lmnp' ? await fiscalDefinitif(anQ, deps, ((g && g.total) || {}).resultatComptable) : {}), ...(await rendezVousFrais(deps)), ...(await calendrierDe(s, deps)), close: true, figee: true, lignesNonReprises: 'la relecture ne redonne pas exactement les chiffres figés : lignes non montrées, copie figée gardée' };
  }
  if (!out.biensErreur && !out.cashflowErreur && !out.sourcesNonLues && !out.erreursRegistre && out.agenda === 'ok') await ce.copieGardee(cle, out); // copie complète seulement
  return out;
}
