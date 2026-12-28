// Écran Compta v4 (09/12/2026, 21 maquettes validées par Franck, D47) : une page par entité (Location meublée, sociétés, perso),
// 5 onglets Accueil · Résultats · Papiers · Agenda · Bilan comptable (D60). Les données sont celles des outils etat_lmnp / etat_gestion
// (/api/compta-etat), affichées sans rien calculer d'autre que des nombres de lignes et des sommes de lignes lues.
// Liste des entités lue sur le serveur (réglages), jamais écrite ici.
(function (racine) {
  const ui = racine.ComptaUI;
  const VUES = ['accueil', 'bilan', 'papiers', 'agenda', 'comptable']; // D60 (Franck, 09/12) : onglet Comptes retiré (son contenu utile est dans Papiers), Résultats en 2e
  // D102 (audit de forme du 13/12, correction 10) : sous le nom de l'entité, l'année seule (le titre de l'onglet est dans l'en-tête de page)
  const TITRES = ['', 'Résultats', 'Papiers', 'Agenda', 'Bilan comptable'];
  const COULEURS = ['#2463CF', '#6D5BD0', '#C2410C', '#2E9E62', '#0F766E', '#9A6212'];
  // Onglet de l'adresse (?o=) : numéro 0 à 4, ou nom (anciens favoris et liens : accueil, resultats, papiers, agenda, comptable).
  const NOMS_ONGLETS = ['accueil', 'resultats', 'papiers', 'agenda', 'comptable'];
  const ongletDe = (o) => { const s = String(o == null ? '' : o).trim().toLowerCase(); const i = NOMS_ONGLETS.indexOf(s); return i >= 0 ? i : Math.min(4, Math.max(0, Number(s) || 0)); };
  const initiales = (nom) => String(nom || '?').split(/\s+/).filter(Boolean).map((m) => m[0]).join('').slice(0, 3).toUpperCase();

  /**
   * Lot agenda-calendrier-frais-1 : le calendrier lu à part (vue=calendrier, sans OneDrive) remplace celui de l'état des lieux,
   * souvent une vieille copie quand la lecture des chiffres échoue. Calendrier non lu : dates de la copie gardées et dites « non lues » ;
   * un état des lieux lu en direct garde le sien. Posé à l'affichage seulement, jamais rangé avec l'état des lieux.
   * @param {any} photo @param {any} cal réponse de vue=calendrier, { calendrierErreur } si elle a échoué, ou rien (pas encore reçue)
   */
  function avecCalendrier(photo, cal) {
    if (!cal) return photo;
    const p = { ...(photo || { _enCours: true }) };
    if (cal.calendrierErreur) return !photo || p.copie || p._echec || p._ratee ? { ...p, calendrierErreur: cal.calendrierErreur } : photo;
    delete p.calendrierErreur;
    return { ...p, calendrier: cal.calendrier, ...(cal.quiFait ? { quiFait: cal.quiFait } : {}) };
  }

  /** Copie d'une autre année que celle à l'écran (sans année dans l'adresse, la clé de la copie n'en a pas) : jamais montrée. */
  const autreAnnee = (lue, an, anChoisi) => !anChoisi && Number(lue) !== Number(an);

  /** Page complète (pure, testée) : entites = [{id, nom}], ent = id choisi, onglet = 0..4 (VUES), d = état reçu (ou null pendant le chargement). */
  function page(entites, ent, onglet, d, an, menu) {
    const i = Math.max(0, entites.findIndex((e) => e.id === ent));
    const e = entites[i] || { id: ent, nom: ent };
    const coul = COULEURS[i % COULEURS.length];
    const sous = `Année ${an} ▾`;
    const haut = `<div class="top"><div class="sel" data-action="menu"><span class="av" style="background:${coul}${initiales(e.nom).length > 2 ? ';font-size:12px' : ''}">${ui.esc(initiales(e.nom))}</span><span class="nm">${ui.esc(e.nom)}<small>${ui.esc(sous)}</small></span>${ui.ic('down', 11, 2.8)}</div><a class="ico" href="/" aria-label="Accueil Mon QG" title="Accueil Mon QG">${ui.ic('home', 18)}</a></div>`
      // D102 (correction 5) : menu ordinateur comme la maquette validée : « Toutes mes entités » en haut, « Réglages » en bas (page des sites
      // et de la collecte, /sites, en attendant l'onglet Réglages complet) ; D135 (REG3) : écran Réglages /reglages-compta
      + `<div class="lien-ent" data-action="menu">‹ Toutes mes entités</div><a class="regl" href="/reglages-compta">${ui.GEAR}Réglages</a>`;
    const liste = menu ? `<div class="card menu-ent">${entites.map((x, k) => ui.row(COULEURS[k % COULEURS.length] + '1A', COULEURS[k % COULEURS.length], 'home', ui.esc(x.nom), x.id === ent ? 'ouverte' : 'ouvrir', ` data-ent="${ui.esc(x.id)}"`)).join('')}<a class="row menu-regl" href="/reglages-compta">${ui.GEAR}<div><div class="t">Réglages</div><div class="s">comptes et collecte</div></div></a></div>` : ''; // D135 (REG3) : Réglages aussi sur téléphone
    let corps;
    // Lot agenda-calendrier-frais-1 : papiers pas (encore) lus : l'Agenda montre quand même les échéances du calendrier, et dit ce qui manque
    const ph = (d && d._photo) || {}, seul = !!d && !!(d.erreur || d._lecture) && VUES[onglet] === 'agenda' && !ph.close && Array.isArray(ph.calendrier) && ph.calendrier.length > 0;
    if (seul) {
      const quoi = d.erreur ? `Relevés et papiers non lus : ${ui.esc(String(d.erreur).replace(/[.\s]+$/, ''))}. Ce qu’ils demandent n’est pas dans cette liste.` : 'Lecture des relevés et des papiers en cours : ce qu’ils demandent s’ajoutera à cette liste.';
      try { corps = `<p class="copie">${quoi}</p>` + racine.ComptaVues.agenda(e, { annee: an, _photo: ph, _type: e.type, _sansPapiers: true }, ui); } catch (err) { corps = `<p class="err">Écran indisponible : ${ui.esc(err.message)}</p>`; }
    } else if (!d || d._lecture) corps = '<p class="charge">Lecture des relevés et des papiers…</p>';
    else if (d.erreur) corps = `<p class="err">Écran indisponible : ${ui.esc(d.erreur)}</p>`;
    else {
      const vue = racine.ComptaVues && racine.ComptaVues[VUES[onglet]];
      try { corps = vue ? vue(e, d, ui) : '<p class="charge">Écran en préparation.</p>'; } catch (err) { corps = `<p class="err">Écran indisponible : ${ui.esc(err.message)}</p>`; }
    }
    const quand = d && d.copie && !isNaN(new Date(d.copie).getTime()) ? new Date(d.copie).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(' ', ' à ') : '';
    // D102 (correction 6) : la fraîcheur est dans la pastille « À jour au … » (D100) ; la date de lecture n'est redite qu'en cas d'échec
    const bandeau = quand && d._echec ? `<p class="copie">Chiffres de la lecture du ${ui.esc(quand)} · mise à jour impossible : ${ui.esc(d._echec)}</p>` : '';
    // D102 (correction 5) : en-tête de page ordinateur (maquette validée) : titre de l'onglet et année, pastilles d'exercice, et en haut à
    // droite « Ajouter un papier » (D106, X2 : le mot de toute l'appli) et « Scanner » (sauf année close : plus rien ne se dépose)
    const close = !!(d && ((d._photo && d._photo.close) || d.annee_close));
    const exos = d && racine.ComptaVues && racine.ComptaVues.exercices ? racine.ComptaVues.exercices(d, an, ui) : '';
    // D128 (P6, X1) : en-tête identique sur chaque onglet et chaque année : titre et années sur une ligne, boutons jamais coupés.
    // Perso : boutons gardés en année close (l'avis corrigé attendu est un papier à ajouter) ; autres entités, année close figée (D102) :
    // boutons masqués mais leur place gardée, la barre d'années ne saute pas.
    const foyerTete = !!(d && d._photo && d._photo.type === 'foyer');
    const boutons = (a) => `<button type="button" class="pbtn fonce"${a ? ' data-action="deposer"' : ' tabindex="-1"'}>${ui.ic('up', 15)}Ajouter un papier</button><button type="button" class="pbtn"${a ? ' data-action="scanner"' : ' tabindex="-1"'}>${ui.ic('cam', 15)}Scanner</button>`;
    const actions = close && !foyerTete ? `<div class="pact" style="visibility:hidden" aria-hidden="true">${boutons(false)}</div>` : `<div class="pact">${boutons(true)}</div>`;
    // D116 (B-6) : le badge « Année close » seulement s'il n'y a pas de pastilles d'années (la pastille « ✓ close » le dit déjà)
    // D106 (G5) : l'Agenda liste aussi des dates de l'année suivante : titre « Agenda » sans année (l'année est dans les pastilles)
    // D131 (P9, X1) : perso : titre seul sur sa ligne et années dessous, sur les 5 onglets (Agenda compris : son titre court ne
    // remonte plus les années à côté) ; autres entités inchangées (2 années, une ligne)
    const tete = `<div class="ptete"><div class="ptete-g${foyerTete ? ' ptete-an' : ''}"><h1>${ui.esc(TITRES[onglet] || e.nom)}${VUES[onglet] === 'agenda' ? '' : ' ' + ui.esc(an)}</h1>${close && !exos ? '<span class="tagg">Année close · chiffres finalisés</span>' : ''}${exos}</div>${actions}</div>`;
    // D90 : « Haut de page » (NN/g, Back-to-Top : bas à droite, libellé texte, montré seulement en remontant après plusieurs écrans)
    const btnHaut = `<button type="button" class="haut" data-action="haut" aria-label="Revenir en haut de la page" hidden>${ui.ic('up', 14)}Haut de page</button>`;
    // D132 (P10, R14) : tant que l'état « À jour » n'est pas lu, sa place est gardée (même hauteur d'en-tête sur chaque onglet)
    const ajAttente = '<div class="aj"><span class="aj-p aj-att" aria-busy="true"><i></i>À jour au …</span></div>';
    return `<div class="tel">${haut}${liste}<div class="main">${d && d._fraicheur ? aJour(d._fraicheur, d._ajOuvert, ui, close) : ajAttente}${tete}${bandeau}${corps}</div>${ui.tabs(onglet)}${btnHaut}</div>`;
  }

  /** D100 : pastille « À jour au … · N retards ▾ » et son panneau (maquette validée par Franck le 13/12). f = réponse de vue=fraicheur. */
  const hParis = (iso) => { const t = new Date(iso); if (isNaN(t.getTime())) return ''; const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).formatToParts(t).map((x) => [x.type, x.value])); return `${p.day}/${p.month} à ${Number(p.hour)} h ${p.minute}`; };
  const jParis = (j) => (/^\d{4}-\d{2}-\d{2}$/.test(j || '') ? `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}` : '');
  // D131 (P9, X7) : les retards sont ceux des sources de l'appli aujourd'hui (relevés, robots : api/_compta_fraicheur.js), pas des
  // tâches de l'année : en année close, pas de « N retards » rouge (règle de l'année close) ; le détail reste au clic.
  function aJour(f, ouvert, ui, close) {
    if (!f) return '';
    if (f.erreur) return `<div class="aj"><span class="aj-p aj-r" title="${ui.esc(f.erreur)}"><i></i><b>${f.reconnect ? 'Reconnecter OneDrive' : 'État à jour illisible'}</b></span></div>`;
    const n = Number(f.retards) || 0;
    const q = f.aJourAu ? `À jour au ${hParis(f.aJourAu)}` : 'Jamais pointé';
    // D133 (P11, C1) : le retard est nommé sur la pastille (nom de la source en retard lu dans f.groupes), pas seulement au clic.
    // D134 (P12, C1) : un robot de l'appli en retard (ligne robot) n'est pas une tâche de l'utilisateur : gris, hors du rouge, nommé.
    const lignesR = (f.groupes || []).flatMap((g) => (g.lignes || []).filter((l) => l.retard));
    const aToi = lignesR.filter((l) => !l.robot).map((l) => l.nom).filter(Boolean), robotsR = lignesR.filter((l) => l.robot).map((l) => l.nom).filter(Boolean);
    const k = Math.min(n, Number(f.robots) || robotsR.length), u = n - k;
    const nomR = u === 1 && aToi.length === 1 ? ` : ${aToi[0]}` : '';
    const grisR = k ? (k === 1 && robotsR.length === 1 ? `${robotsR[0]} : robot en retard` : `${k} robots en retard`) : '';
    const r = close ? 0 : u, sens = `retards des sources de l’appli (relevés, robots), aujourd’hui, toutes années confondues${lignesR.length ? ` : ${lignesR.map((l) => l.nom).join(', ')}` : ''}${k ? ' ; robot en retard = réparation de l’appli, pas une tâche pour toi' : ''}`;
    const etat = u ? `<b>${u} retard${u > 1 ? 's' : ''}${ui.esc(nomR)}</b>` : k ? '' : 'rien en retard';
    const pastille = `<button type="button" class="aj-p${r ? ' aj-r' : !close && k ? ' aj-pg' : ''}" data-action="ajour" title="${ui.esc(sens)}" aria-expanded="${ouvert ? 'true' : 'false'}"><i></i>${ui.esc(q)}${close ? '' : `${etat ? ` · ${etat}` : ''}${grisR ? ` · <span class="aj-gr">${ui.esc(grisR)}</span>` : ''}`} ▾</button>`;
    if (!ouvert) return `<div class="aj">${pastille}</div>`;
    const lignes = (g) => g.lignes.map((l) => `<div class="aj-l${l.retard ? (l.robot ? ' aj-lg' : ' aj-lr') : ''}"><div><span>${ui.esc(l.nom)}</span>${l.action ? `<small>${ui.esc(l.action)}</small>` : ''}</div><em>${ui.esc(l.date ? jParis(l.date) : l.quand ? hParis(l.quand) : 'jamais')}</em></div>`).join('');
    const panneau = `<div class="aj-pan" role="dialog" aria-label="Jusqu'où l'appli est à jour"><div class="aj-t">Jusqu'où l'appli est à jour</div><p class="aj-s">Heure de Paris. Rouge = une source en retard, avec ce qu'il faut faire. Gris = robot de l'appli en retard : son dernier passage est à regarder.</p>${(f.groupes || []).map((g) => `<div class="aj-g">${ui.esc(g.titre)}</div>${lignes(g)}`).join('')}</div>`;
    return `<div class="aj">${pastille}${panneau}</div>`;
  }

  /** D90 : bouton « Haut de page » visible seulement après 2 écrans de défilement ET quand on remonte (NN/g, Back-to-Top). */
  function hautVisible(y, hauteur, monte) {
    return Number.isFinite(y) && Number.isFinite(hauteur) && hauteur > 0 && !!monte && y > 2 * hauteur;
  }

  racine.ComptaPage = page;
  racine.ComptaOngletDe = ongletDe;
  racine.ComptaHautVisible = hautVisible;
  racine.ComptaAJour = aJour; racine.ComptaHParis = hParis;
  if (typeof module !== 'undefined') module.exports = { page, avecCalendrier, autreAnnee, initiales, ongletDe, hautVisible, aJour, hParis };
  if (typeof document === 'undefined') return;

  const app = document.getElementById('app');
  const q = new URLSearchParams(location.search);
  // D314 : bouton de « À toi de faire » (…&o=2&ouvrir=revue) : la revue unique de l'onglet Papiers s'ouvre directement
  if (q.get('ouvrir') === 'revue') (/** @type {any} */ (window).ComptaVues = /** @type {any} */ (window).ComptaVues || {})._papOuvert = 'revue';
  let entites = [], ent = q.get('e') || 'lmnp', onglet = ongletDe(q.get('o')), menu = false;
  const an = Number(q.get('an')) || Number(new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 4)); // année à l'heure de Paris, comme le serveur
  const cache = {};
  const photos = {}, photoVive = {}; // état des lieux de la 1re page (D53) : location meublée, et société à l'IS (D110)
  const annees = () => { const e = entites.find((x) => x.id === ent); return e && Array.isArray(e.annees) ? e.annees : undefined; };
  // D110 (lot F1) : l'état des lieux chiffré dépend du type d'entité lu en config (liste des entités), jamais de son nom
  const avecPhoto = (s) => { const e = entites.find((x) => x.id === s); return !!e && (e.type === 'location' || e.type === 'societeIS' || e.type === 'foyer'); }; // D123 (P1) : perso (« foyer ») : calendrier et rendez-vous
  // Lot agenda-calendrier-frais-1 : calendrier de chaque entité, lu à part ; jamais pour une année close (écran figé)
  const cals = /** @type {Record<string, any>} */ ({}), calTour = /** @type {Record<string, number>} */ ({});
  const anneeClose = (s) => { const e = entites.find((x) => x.id === s); return !!((e && Array.isArray(e.annees) && e.annees.find((x) => x && x.an === an)) || {}).close; };
  async function lireCalendrier(s) {
    if (!avecPhoto(s) || anneeClose(s) || (cals[s] && !cals[s].calendrierErreur)) return;
    const moi = calTour[s] = (calTour[s] || 0) + 1;
    let c;
    try {
      const r = await fetch(`/api/compta-etat?s=${encodeURIComponent(s)}&vue=calendrier`, options());
      const j = r.status === 401 ? null : await r.json().catch(() => null);
      if (moi !== calTour[s]) return; // un essai plus récent, ou une reconnexion, est passé depuis
      if (r.status === 401) { connexion(); return; }
      c = r.ok && j && Array.isArray(j.calendrier) && !j.calendrierErreur ? j : { calendrierErreur: (j && (j.calendrierErreur || j.erreur || j.message)) || (r.ok ? 'réponse illisible' : `Erreur ${r.status}`) };
    } catch { if (moi !== calTour[s]) return; c = { calendrierErreur: 'réseau indisponible' }; }
    cals[s] = c;
    if (s === ent) montrer();
  }
  const montrer = () => { if (dehors || !entites.length) return; const lu = cache[ent] || (cals[ent] && !cals[ent].calendrierErreur ? { _lecture: true } : null); app.innerHTML = page(entites, ent, onglet, lu ? { ...lu, _photo: avecPhoto(ent) ? avecCalendrier(photos[ent], cals[ent]) || { _enCours: true } : photos[ent], _type: (entites.find((x) => x.id === ent) || {}).type, _annees: annees(), _anChoisi: q.get('an') ? an : undefined, _fraicheur: fraiche, _ajOuvert: ajOuvert, _cases: casesP[`${ent}|${an}`], _casesOuvertes: casesOuvertes } : null, an, menu); guetter(); };
  // Lot e48-carte : carte « X justes sur Y » des sociétés à l'IS (vue=cases-prouvees), lue à part : l'Accueil ne l'attend pas ;
  // réponse rangée sous sa société et son année (une réponse tardive n'est jamais affichée sous une autre) ; lot e48-carte-2 : erreur = phrase française seule
  const casesP = /** @type {Record<string, any>} */ ({}), casesOuvertes = new Set();
  async function lireCases(s) {
    const e = entites.find((x) => x.id === s), cle = `${s}|${an}`;
    if (!e || (e.type !== 'societeIS' && s !== 'lmnp') || (casesP[cle] && !casesP[cle].erreur)) return;
    casesP[cle] = { _enCours: true, an };
    try { const r = await fetch(`/api/compta-etat?s=${encodeURIComponent(s)}&vue=cases-prouvees&an=${an}`, options()); const j = await r.json().catch(() => null); casesP[cle] = r.ok && j ? j : { an, ...(j && j.genre === 'location' ? { genre: j.genre, an_liasse: j.an_liasse } : {}), erreur: (j && j.erreur) || `Les cases prouvées n’ont pas pu être lues (erreur ${r.status}). Recharge la page dans une minute.` }; } catch { casesP[cle] = { an, erreur: 'Pas de réseau : les cases prouvées n’ont pas pu être lues. Recharge la page dans une minute.' }; }
    if (s === ent) montrer();
  }
  /** lot e48-carte-3 : écritures d'une case (vue=cases-prouvees&case=&jeu=), rangées sous la liste lue (même société, année et jeu) */
  async function lireCase(s, a, c, cc) {
    // lot ouverture-locations-1 : location meublée : une lecture rend les écritures de toutes ses cases ; une seule à la fois
    const loc = c.genre === 'location', dt = c._detail, cles = loc ? c.cases.filter((x) => x.lignes && !(dt[x.case] && dt[x.case].ecritures && !dt[x.case].relire)).map((x) => x.case) : [cc];
    cles.forEach((k) => { dt[k] = { _enCours: true }; });
    if (loc) montrer();
    let r = null, j = null;
    try { r = await fetch(`/api/compta-etat?s=${encodeURIComponent(s)}&vue=cases-prouvees&an=${a}&case=${encodeURIComponent(cc)}&jeu=${encodeURIComponent(c.jeu)}`, options()); j = await r.json().catch(() => null); } catch { r = null; }
    const lu = !r ? { erreur: 'Pas de réseau : les écritures n’ont pas pu être lues. Ferme puis rouvre la case.' }
      : r.status === 401 ? { erreur: 'Connexion expirée : recharge la page.' }
        : !r.ok || !j ? { erreur: (j && j.erreur) || `Les écritures n’ont pas pu être lues (erreur ${r.status}). Ferme puis rouvre la case.` }
          : j.a_refaire || j.a_jour === false ? { erreur: 'Calcul à refaire : recharge la page.' }
            : j.absente ? { erreur: 'Pas de liasse rangée : recharge la page.' }
              : Array.isArray(j.ecritures) ? { ecritures: j.ecritures } : loc && j.jeu === c.jeu && j.ecritures && cles.every((k) => Array.isArray(j.ecritures[k])) ? { cases: j.ecritures, relire: j.papiers_non_lus === true } : { erreur: 'Écritures illisibles. Ferme puis rouvre la case.' };
    // échec ou papiers non lus : gardé seulement sur la case ouverte ; une case fermée se relit dès son ouverture
    cles.forEach((k) => { if (loc && (lu.erreur || lu.relire) && !casesOuvertes.has(`${c.entite}|${c.an_liasse}|${k}`)) delete dt[k]; else dt[k] = lu.cases ? { ecritures: lu.cases[k], relire: lu.relire } : lu; });
    if (s === ent && casesP[`${s}|${a}`] === c) montrer();
  }
  // Lot 49-2 : limite d'attente (public/attente-max.js). On suit ce qui manque à l'écran, pas chaque lecture : une copie affichée et relue
  // derrière ne donne aucun bandeau ; une partie encore vide depuis 20 s, ou en échec, donne « Réessayer ».
  const A = /** @type {any} */ (window).QGAttente;
  const parcours = () => (racine.ComptaVues && racine.ComptaVues.parcoursAttente) || null;
  /** @type {Map<string, () => void>} zone vide → fin de son attente */
  const attentes = new Map();
  let dehors = false, listeRatee = false, relance = false, echecVu = '', tourListe = 0;
  const essais = /** @type {Record<string, number>} */ ({}), affiches = /** @type {Record<string, number>} */ ({}); // par lecture : dernier essai parti, essai affiché
  const echecs = /** @type {Record<string, boolean>} */ ({}); // état des lieux : le dernier essai a échoué
  const options = () => /** @type {RequestInit} */ ({ credentials: 'same-origin', ...(relance ? { cache: 'no-store' } : {}) });
  const sansPhoto = () => avecPhoto(ent) && (!photos[ent] || photos[ent]._ratee);
  /** Zones vides de l'écran ouvert : [clé, en échec ?]. @returns {[string, boolean][]} */
  function manques() {
    if (dehors) return [];
    if (!entites.length) return [['liste', listeRatee]];
    const c = cache[ent], cle = `${ent}|${an}`;
    if (!c || c.erreur) return [[`entite|${cle}`, !!c]];
    return [...(sansPhoto() ? [/** @type {[string, boolean]} */ ([`photo|${cle}`, !!photos[ent]])] : []), ...(parcours() ? parcours().manques() : [])];
  }
  function guetter() {
    if (!A) return;
    const m = manques(), vides = new Set(m.filter((x) => !x[1]).map((x) => x[0])), echec = m.filter((x) => x[1]).map((x) => x[0]).join(' ');
    for (const cle of vides) if (!attentes.has(cle)) attentes.set(cle, A.veiller(relancerTout, () => attentes.has(cle)));
    for (const [cle, fin] of [...attentes]) if (!vides.has(cle)) { attentes.delete(cle); fin(); }
    if (echecVu && echec !== echecVu) A.oublier(); // autre entité, autre onglet ou lecture repartie
    echecVu = echec;
    if (echec && !document.getElementById('attente-max')) A.suivre(Promise.reject(new Error(echec)), relancerTout).catch(() => {});
  }
  /** « Réessayer » : relit tout ce qui manque à l'écran ; les anciennes lectures ne sont pas coupées. */
  function relancerTout() {
    for (const fin of attentes.values()) fin();
    attentes.clear(); relance = true;
    if (!entites.length) { app.innerHTML = '<p class="charge">Chargement…</p>'; demarrer(); return; }
    const s = ent, photo = sansPhoto(), c = cache[s];
    if (parcours()) parcours().relancer();
    if (!c || c.erreur) { delete cache[s]; vivant[s] = false; copie(s).then(() => { if (s === ent) montrer(); }, () => {}); relire(s); }
    if (photo) { photoVive[s] = false; lirePhoto(s); }
    lireCalendrier(s); // sans effet s'il est déjà lu
    montrer();
  }
  racine.ComptaGuetter = guetter; racine.ComptaSessionFinie = () => connexion();
  // D100 : « À jour au … » lu une fois par visite (même réponse pour toutes les entités : relevés et robots sont communs)
  let fraiche = /** @type {any} */ (null), ajOuvert = false;
  function fermerAJour() { ajOuvert = false; const p = app.querySelector('.aj-pan'); if (p) p.remove(); const b = app.querySelector('[data-action="ajour"]'); if (b) b.setAttribute('aria-expanded', 'false'); }
  async function lireFraicheur() {
    try { const r = await fetch('/api/compta-etat?s=lmnp&vue=fraicheur', { credentials: 'same-origin' }); const j = await r.json().catch(() => null); fraiche = r.ok && j ? j : { erreur: (j && (j.erreur || j.message)) || `Erreur ${r.status}` }; } catch { fraiche = { erreur: 'réseau indisponible' }; }
    montrer();
  }
  // D90 : changer d'onglet ajoute une étape à l'historique (le bouton Retour du navigateur ramène à l'onglet d'avant, à sa place)
  const adresse = () => `?e=${encodeURIComponent(ent)}&o=${onglet}${q.get('an') ? '&an=' + an : ''}`;
  const url = (pousser) => (pousser ? history.pushState({ onglet }, '', adresse()) : history.replaceState({ onglet }, '', adresse()));
  const places = {}; // D90 : place gardée par onglet (Apple HIG, Tab bars), pour cette visite
  const ouvrir = (o, pousser) => {
    places[onglet] = window.scrollY; onglet = o; menu = false; url(pousser); montrer();
    window.scrollTo(0, places[o] || 0);
  };

  function connexion(msg) {
    if (dehors && !msg) return; // déjà demandé : ne pas effacer la saisie
    dehors = true; guetter();
    app.innerHTML = `<div class="tel"><div class="main"><form class="card pad"><div class="t">Mon QG · Compta</div><p class="s">${ui.esc(msg || 'Mot de passe')}</p><input type="password" autocomplete="current-password" style="width:100%;margin:10px 0;padding:10px;border-radius:10px;border:1px solid #E1E3E7;font:inherit"><button class="pill dark" type="submit">Entrer</button></form></div></div>`;
    const f = app.querySelector('form');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.querySelector('input').value }) });
      if (r.ok) {
        dehors = false; entites = [];
        for (const x of [vivant, photoVive, affiches, cache, photos, echecs, cals]) for (const k of Object.keys(x)) delete x[k];
        for (const k of Object.keys(calTour)) calTour[k] += 1; // une réponse partie avant la reconnexion est ignorée
        if (parcours()) parcours().oublier();
        demarrer();
      } else connexion('Mot de passe incorrect.');
    };
  }
  // Ouverture rapide (D52) : la dernière lecture gardée sur le serveur s'affiche tout de suite, avec sa date ; la relecture
  // en direct de OneDrive (souvent plus de 30 s) la remplace dès qu'elle arrive. Jamais une copie sans sa date.
  const vivant = {};
  async function lirePhoto(s) {
    if (!avecPhoto(s) || photoVive[s]) return;
    photoVive[s] = true;
    if (photos[s] && photos[s]._ratee) delete photos[s];
    const base = `/api/compta-etat?s=${encodeURIComponent(s)}&vue=photo${qa()}`, cle = `photo|${s}`, moi = essais[cle] = (essais[cle] || 0) + 1;
    delete echecs[s];
    const lireCopie = async () => {
      const rc = await fetch(base + '&copie=1', options()); const jc = rc.ok ? await rc.json().catch(() => null) : null;
      if (jc && !jc.copieAbsente && jc.copie && !autreAnnee(jc.an, an, q.get('an')) && (!photos[s] || photos[s]._ratee)) { photos[s] = { ...jc, _enCours: !echecs[s], ...(echecs[s] ? { _echec: true } : {}) }; if (s === ent) montrer(); }
    };
    const ratee = (/** @type {string} */ m) => {
      if (moi !== essais[cle] || affiches[cle]) return; // un essai plus récent tourne, ou une lecture bonne est à l'écran
      echecs[s] = true; photoVive[s] = false;
      photos[s] = photos[s] && !photos[s]._ratee ? { ...photos[s], _enCours: false, _echec: true } : { biensErreur: m, _ratee: true };
    };
    try {
      if (!photos[s]) { const c = lireCopie(); if (relance) c.catch(() => {}); else await c; } // « Réessayer » n'attend pas la copie
      const r = await fetch(base, options());
      if (r.status === 401) { photoVive[s] = false; connexion(); return; }
      const j = await r.json().catch(() => null), p = photos[s] || {};
      if (r.ok && j && !(j.biensErreur && p.biens) && !(j.photoErreur && p.tresorerie && p.tresorerie.lignes && p.tresorerie.lignes.length)) { if ((affiches[cle] || 0) > moi) return; affiches[cle] = moi; photos[s] = j; }
      else ratee((j && (j.erreur || j.message)) || `Erreur ${r.status}`);
    } catch { ratee('réseau indisponible'); }
    if (s === ent) montrer();
  }
  const qa = () => (q.get('an') ? '&an=' + an : '');
  async function copie(s) {
    if (cache[s]) return;
    const r = await fetch(`/api/compta-etat?s=${encodeURIComponent(s)}&copie=1${qa()}`, options());
    if (r.status === 401) { connexion(); throw new Error('connexion'); }
    const j = await r.json().catch(() => null), e = cache[s] && cache[s].erreur; // lecture en direct déjà en échec : la copie datée la remplace
    if (r.ok && j && !j.copieAbsente && !j.erreur && j.copie && !autreAnnee(j.annee, an, q.get('an')) && !isNaN(new Date(j.copie).getTime()) && (!cache[s] || e)) cache[s] = { ...j, _enCours: !e, ...(e ? { _echec: e } : {}) };
  }
  async function relire(s) {
    if (vivant[s]) return;
    vivant[s] = true;
    const cle = `entite|${s}`, moi = essais[cle] = (essais[cle] || 0) + 1;
    const ratee = (/** @type {string} */ m) => {
      if (moi !== essais[cle] || affiches[cle]) return;
      vivant[s] = false; // relecture en échec (délai dépassé, réseau coupé) : relancée au prochain choix de l'entité
      cache[s] = cache[s] && cache[s].copie ? { ...cache[s], _enCours: false, _echec: m } : { erreur: m };
    };
    try {
      const r = await fetch(`/api/compta-etat?s=${encodeURIComponent(s)}${qa()}`, options());
      if (r.status === 401) { vivant[s] = false; connexion(); return; }
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) ratee((j && (j.erreur || j.message)) || (r.ok ? 'réponse illisible' : `Erreur ${r.status}`));
      else if ((affiches[cle] || 0) <= moi) { affiches[cle] = moi; cache[s] = j; }
    } catch { ratee('réseau indisponible'); }
    if (s === ent) montrer();
  }
  async function lire(s) {
    if (cache[s] && cache[s].erreur) delete cache[s];
    lirePhoto(s); lireCases(s); lireCalendrier(s); // jamais attendu : l'écran ne dépend pas de lui
    if (!cache[s]) { montrer(); try { await copie(s); } catch (e) { if (e.message === 'connexion') throw e; } }
    if (cache[s] && cache[s].copie) { montrer(); relire(s); return; } // copie à l'écran, relecture derrière
    await relire(s);
  }
  async function demarrer() {
    const moi = ++tourListe;
    listeRatee = false; guetter();
    try {
      const r = await fetch('/api/compta-etat?s=liste', options());
      if (r.status === 401) return connexion();
      const j = await r.json().catch(() => null);
      if (moi !== tourListe && entites.length) return; // un autre essai a déjà affiché la page
      if (!r.ok || !j || !Array.isArray(j.entites) || !j.entites.length) throw new Error((j && (j.erreur || j.message)) || (r.ok ? 'réponse illisible' : `Erreur ${r.status}`));
      entites = j.entites;
      if (!entites.some((x) => x.id === ent)) ent = entites[0].id;
      lireFraicheur();
      await lire(ent); montrer();
      for (const x of entites) if (x.id !== ent) copie(x.id).catch(() => {}); // changer d'entité : la copie est déjà là
    } catch (e) {
      if (e.message === 'connexion' || moi !== tourListe) return;
      if (!entites.length) listeRatee = true;
      app.innerHTML = `<p class="err">Écran indisponible : ${ui.esc(e.message)}</p>`; guetter();
    }
  }
  // lot e48-carte : case ouverte gardée d'un affichage à l'autre (l'écran est redessiné à chaque lecture)
  // lot e48-carte-3 : écritures d'une case lues à son premier dépliage ; une erreur reste affichée (aucune relecture au redessin,
  // qui redéclenche « toggle ») et n'est relue qu'après fermeture puis réouverture
  app.addEventListener('toggle', (ev) => {
    const t = /** @type {HTMLDetailsElement} */ (ev.target), k = t && t.getAttribute && t.getAttribute('data-cp'); if (!k) return;
    if (t.open) casesOuvertes.add(k); else casesOuvertes.delete(k);
    const cc = t.getAttribute('data-cp-case'), c = casesP[`${ent}|${an}`];
    if (!cc || !c || !c.jeu) return;
    const dt = (c._detail = c._detail || {});
    if (!t.open && dt[cc] && dt[cc].relire) delete dt[cc]; // papiers non lus : relus en rouvrant (lot ouverture-locations-1)
    if (!t.open) { if (dt[cc] && dt[cc].erreur) delete dt[cc]; return; }
    if (!dt[cc]) lireCase(ent, an, c, cc);
  }, true);
  app.addEventListener('click', async (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (t.closest('[data-action="ajour"]')) { ajOuvert = !ajOuvert; montrer(); return; } // D100 : pastille « À jour au … »
    if (ajOuvert && !t.closest('.aj-pan')) fermerAJour(); // tout autre clic ferme le panneau sans redessiner la page
    const ex = t.closest('[data-an]'); // D90 : pastille d'exercice : rouvre la page sur cette année, même onglet
    if (ex) { const a = Number(ex.getAttribute('data-an')); if (Number.isInteger(a)) location.href = `?e=${encodeURIComponent(ent)}&o=${onglet}&an=${a}`; return; }
    // D91 : un montant touché ouvre sa fiche (formule, source, lignes) ; fermée par le fond, « Fermer » ou Échap
    const ch = t.closest('[data-chiffre]');
    if (ch) { ouvrirFiche(/** @type {HTMLElement} */ (ch)); return; }
    const lp = t.closest('a[href="/pieces"]'); // lien sans entité (ancien) : complété au clic
    if (lp) { ev.preventDefault(); location.href = `/pieces?domaine=${encodeURIComponent(ent)}`; return; }
    const li = t.closest('[data-lien]'); // D56 : ligne qui ouvre une page existante de Mon QG (même site seulement)
    // D102 (correction 8) : une ancienne page de Mon QG s'ouvre dans un nouvel onglet : on ne quitte pas la page Compta
    if (li) { const h = li.getAttribute('data-lien') || ''; if (/^\/[^/\\]/.test(h)) window.open(h, '_blank', 'noopener'); return; }
    const o = t.closest('[data-onglet]'), m = t.closest('[data-action="menu"]'), x = t.closest('[data-ent]'), a = t.closest('[data-action]');
    if (o) {
      const n = Number(o.getAttribute('data-onglet'));
      // D90 : onglet déjà ouvert retouché = haut de page (comme une barre d'onglets iOS) ; lien vers un autre onglet = sa place gardée
      if (n === onglet && o.closest('.tabs')) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      ouvrir(n, true); return;
    }
    if (t.closest('[data-action="haut"]')) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (m) { menu = !menu; montrer(); return; }
    if (x) { ent = x.getAttribute('data-ent') || ent; menu = false; onglet = 0; url(); try { await lire(ent); } catch { return; } montrer(); return; }
    if (a) {
      const act = a.getAttribute('data-action');
      if (act === 'deposer' || act === 'scanner') location.href = '/'; // dépôt existant : bouton « + » de l'accueil (photo, fichier)
      else if (act === 'pieces') location.href = `/pieces?domaine=${encodeURIComponent(ent)}`; // pièces de l'entité ouverte (sinon /pieces montre la location meublée)
      else if (act === 'ancien') location.href = ent === 'lmnp' ? '/lmnp' : ent === 'perso' ? '/perso' : `/gestion?s=${encodeURIComponent(ent)}`;
    }
  });
  let ficheDe = /** @type {HTMLElement|null} */ (null); // montant cliqué : le focus y revient à la fermeture
  function fermerFiche() { const f = document.querySelector('.fi-fond'); if (!f) return; f.remove(); const sel = ficheDe && ficheDe.getAttribute('data-chiffre'); const el = sel ? app.querySelector(`[data-chiffre="${sel}"]`) : null; if (el) /** @type {HTMLElement} */ (el).focus(); ficheDe = null; }
  function ouvrirFiche(el) {
    fermerFiche(); ficheDe = el;
    const sel = { chiffre: el.getAttribute('data-chiffre'), bien: el.getAttribute('data-bien') || undefined, famille: el.getAttribute('data-famille') || undefined, mois: el.getAttribute('data-mois') || undefined, case: el.getAttribute('data-case') || undefined };
    const V = racine.ComptaVues || {};
    const corps = V.fiche ? V.fiche(ui, photos[ent], sel) : '<div class="s">Détail indisponible.</div>';
    const fond = document.createElement('div');
    fond.className = 'fi-fond';
    fond.innerHTML = `<div class="fi" role="dialog" aria-modal="true" aria-label="Détail du chiffre"><button type="button" class="fi-x" aria-label="Fermer">Fermer</button>${corps}</div>`;
    fond.addEventListener('click', (e) => { const x = /** @type {HTMLElement} */ (e.target); if (x === fond || x.closest('.fi-x')) fermerFiche(); });
    document.body.appendChild(fond);
    const b = fond.querySelector('.fi-x'); if (b) /** @type {HTMLElement} */ (b).focus();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { fermerFiche(); if (ajOuvert) fermerAJour(); } });
  // D90 : bouton Retour du navigateur = onglet d'avant ; « Haut de page » montré en remontant après 2 écrans (NN/g)
  window.addEventListener('popstate', (ev) => {
    const o = ev.state && Number.isInteger(ev.state.onglet) ? ev.state.onglet : ongletDe(new URLSearchParams(location.search).get('o'));
    if (o !== onglet) ouvrir(o, false);
  });
  let dernierY = window.scrollY;
  window.addEventListener('scroll', () => {
    const y = window.scrollY, b = app.querySelector('[data-action="haut"]');
    if (b) b.hidden = !hautVisible(y, window.innerHeight, y < dernierY);
    dernierY = y;
  }, { passive: true });
  demarrer();
})(typeof window !== 'undefined' ? window : globalThis);
