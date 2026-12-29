// Bilan de nuit, compteur des 30 nuits, classement des demandes et 3 feux de « terminé » (05/12/2026, étape 6 ;
// exigences SUI2, SUI3, SUI4 ; spécifications § 2.1, 5.2, 5.3, 7 ; spécifications techniques § 4 et 6).
//  - SUI2 : chaque nuit, le robot « bilan-nuit » liste les alertes BLOQUANTES ouvertes (liste fermée, § 7). Aucune → compteur
//    +1 ; au moins une → compteur à 0, date et cause gardées. Les mineures sont listées et ne touchent pas le compteur.
//  - SUI3 : toute demande faite à Franck est classée H1 (choisir), H2 (code SMS), H3 (papier introuvable ailleurs),
//    H4 (signer, saisir, envoyer, payer) ou « défaut » (demande qu'il n'aurait pas dû avoir), avec sa cause.
//  - SUI4 : les 3 feux en haut de « Mes comptes » : Ligne d'arrivée, 30 nuits, Franck seulement H1-H4.
import { listeEtat, valeurEtat } from './_etat.js';
import { IDS_SOCIETES, PRENOM } from './_config.js';
import { SUSPENDUS, robotsRepris, suspendu } from './_departs_robots.js';

export const NUITS_VISEES = 30;
export const HISTORIQUE_NUITS = 60;
const H = 3600e3, J = 24 * H;

// ---------- SUI3 : classe d'une demande ----------
// Défauts d'abord (exemples du § 5.3) : ce sont des demandes que l'outil devait faire lui-même.
/** @type {[RegExp, string][]} */
const DEFAUTS = [
  [/recopi|tape(r)? (le|les|ce) (montant|chiffre)|saisis (le|ce) (montant|chiffre) ici|quel est le montant/i, 'demande de recopier un chiffre'],
  [/renomm/i, 'demande de renommer un fichier'],
  [/peux.tu (me )?(retrouver|chercher)|où (est|se trouve) (le|la|ton|ta)/i, 'demande un papier que l’outil pouvait chercher'],
  [/\b(re)?demande d[ée]j[àa] (faite|répondue)|d[ée]j[àa] r[ée]pondu/i, 'redemande une réponse déjà donnée']
];
/** @param {{ texte?: string, action?: any, contexte?: any }} q @returns {{ classe: 'H1'|'H2'|'H3'|'H4'|'défaut', cause?: string }} */
export function classerDemande(q = {}) {
  const t = `${q.texte || ''} ${(q.contexte || {}).objet || ''}`, type = String((q.action || {}).type || '');
  if ((q.contexte || {}).deja_repondu) return { classe: 'défaut', cause: 'redemande une réponse déjà donnée' };
  for (const [re, cause] of DEFAUTS) if (re.test(t)) return { classe: 'défaut', cause };
  if (/code (sms|reçu|de vérification)|\bsms\b|double authentification/i.test(t)) return { classe: 'H2' };
  if (/signe|signature|saisi[rs]? sur impots|envoi(e|er)? (le|la|ce|ces)|brouillon|payer|paiement|virement à faire/i.test(t) || /^(envoyer|signer|payer)/.test(type)) return { classe: 'H4' };
  if (/introuvable|pas (trouvé|trouvée) (dans|sur|ailleurs)|donne(r|s)?(-moi)? (le|la|ce) (papier|document|justificatif)/i.test(t)) return { classe: 'H3' };
  return { classe: 'H1' }; // une question à choix (Oui / Non, ou une liste) : Franck choisit
}

// ---------- SUI2 : alertes de la nuit ----------
// Lot 50a (23/12) : démarches ouvertes par le robot « garde » (papier à demander, RIB à changer, rendez-vous…), qui ne sont pas des
// pannes. LISTE FERMÉE, lue dans la famille (source_id avant « : »), jamais dans le titre : toute autre famille remet le compteur à 0.
const DEMARCHES = new Set(['rib', 'papiers', 'trancher', 'tva-sie', 'test-compta-demat', 'seance', 'verrou', 'controle-du-controle', '2072']);
const jourParis = (/** @type {number} */ t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));
const fr = (/** @type {string} */ d) => d.split('-').reverse().join('/');
/**
 * Lignes ouvertes des robots (tâches « garde » et journal technique) → { titre, date, mineure } pour jugerNuit. La date est la PREMIÈRE
 * connue : certaines lignes sont redatées à chaque passage. Aucune date lisible = ancienne (dans le doute, elle compte).
 * `arrete` (29/12, lot boite-lue-1) : posé par marquerArretes, l'arrêt lui-même reste compté, une fois, par robotsArretes.
 * @param {any[]} lignes @param {number} maintenant
 */
export function trierAlertes(lignes, maintenant) {
  return lignes.map((l) => {
    const id = String(l.source_id || ''), cree = Date.parse(String(l.cree_le || '')), vue = Date.parse(String(l.maj_le || ''));
    const dates = [l.date ? String(l.date).slice(0, 10) : '', cree ? jourParis(cree) : ''].filter(Boolean).sort();
    const r = { titre: String(l.titre || id || 'alerte sans titre'), date: dates[0] || '1970-01-01', mineure: false };
    if (l.source === 'garde' && DEMARCHES.has(id.split(':')[0])) r.mineure = true;
    // signal de l'export du dimanche, écrit « sans bloquer » : surtout des identifiants, aucun code ne ferme la ligne
    else if (id === 'signal:longues-chaines') r.mineure = true;
    // secret : la sauvegarde le redit chaque nuit ; plus redit depuis plus de 26 h = retiré (sauvegarde muette = déjà bloquante)
    else if (id === 'signal:secret-sauvegarde' && vue && maintenant - vue > 26 * H) { r.mineure = true; r.titre += ` (plus revu depuis le ${fr(jourParis(vue))})`; }
    else if (l.arrete === true) { r.mineure = true; r.titre += ' (arrêté exprès)'; }
    return r;
  });
}
/** Lignes ouvertes des robots. Illisible = erreur, jamais « aucune panne » ; journal jamais créé (nouvel utilisateur) = vide. @param {any} base */
async function lignesRobots(base) {
  if (!base) throw new Error('base pas branchée');
  const { CLE_JOURNAL_TECHNIQUE } = await import('./_coeur/technique.js');
  const [taches, etats] = await Promise.all([base.lire('qg_taches', { statut: 'ouverte' }), base.etats(CLE_JOURNAL_TECHNIQUE)]);
  const v = etats[''];
  if (!Array.isArray(taches) || (v && !Array.isArray(v.lignes))) throw new Error('journal des pannes abîmé');
  return [...taches.filter((/** @type {any} */ t) => t.source === 'garde'), ...((v && v.lignes) || []).filter((/** @type {any} */ l) => l && l.statut === 'ouverte')];
}
/** Robots arrêtés exprès (config/organisation.json) et pas encore repassés : une nuit sans eux ne prouve rien. Reprise illisible = `arretes`
 * vide (aucune alerte n'est mise de côté) et une ligne bloquante.
 * @param {(k: string) => Promise<any>} lit @param {import('./_departs_robots.js').Suspension} s @param {number} maintenant
 * @returns {Promise<{ arretes: string[], lignes: { decl: string, message: string, bloquant: boolean }[] }>} */
async function robotsArretes(lit, s, maintenant) {
  const liste = (s.robots || []).filter((f) => f !== 'bilan-nuit.yml' && suspendu(f, null, maintenant, s)); // le bilan tourne, puisqu'il juge
  if (!liste.length) return { arretes: [], lignes: [] };
  let repris;
  try { repris = robotsRepris((valeurEtat(await lit('robots:etat')) || {}).repris, [], s).robots; }
  catch (e) { return { arretes: [], lignes: [{ decl: 'robots', message: `robots arrêtés exprès, reprise non lue : ${/** @type {any} */ (e).message}`, bloquant: true }] }; }
  const arretes = liste.filter((f) => !repris.includes(f)), n = arretes.length, x = n > 1 ? 's' : '';
  return { arretes, lignes: n ? [{ decl: 'robots', message: `${n} robot${x} arrêté${x} exprès : nuit sans preuve`, bloquant: true }] : [] };
}
/** 29/12 (lot boite-lue-1) : l'alerte d'un robot compté dans `arretes`, raté avant l'arrêt, est la même cause : marquée, jamais retirée. Seules
 * les lignes du journal technique (source « robot ») peuvent l'être. @param {any[]} lignes @param {string[]} arretes @param {import('./_departs_robots.js').Suspension} s @param {number} maintenant */
async function marquerArretes(lignes, arretes, s, maintenant) {
  if (!arretes.length) return lignes;
  const { fichierArrete } = await import('./_coeur/technique.js');
  return Promise.all(lignes.map(async (l) => (l.source === 'robot' && arretes.includes(String(await fichierArrete(l, maintenant, s))) ? { ...l, arrete: true } : l)));
}

/**
 * @param {{ sauvegarde?: { quand?: string } | null, robotsEnPanne?: { titre: string, date?: string, mineure?: boolean }[], echeances?: { quoi: string, jours: number, etat: string }[],
 *   arrivee?: { nom: string, pct: number | null }[], controles?: { decl: string, message: string, bloquant: boolean }[], mineures?: string[], maintenant?: number }} e
 * @returns {{ bloquantes: string[], mineures: string[] }}
 */
export function jugerNuit({ sauvegarde = null, robotsEnPanne = [], echeances = [], arrivee = [], controles = [], mineures = [], maintenant = Date.now() } = {}) {
  const bloquantes = [], mins = [...mineures];
  const t = sauvegarde && Date.parse(String(sauvegarde.quand || ''));
  if (!t || maintenant - t > 26 * H) bloquantes.push(t ? `sauvegarde non restaurée depuis ${Math.round((maintenant - t) / H)} h` : 'aucune sauvegarde restaurée connue');
  const auj = new Date(maintenant).toISOString().slice(0, 10);
  for (const r of robotsEnPanne) { const bloque = !r.mineure && r.date && r.date < auj; (bloque ? bloquantes : mins).push(bloque ? `${r.titre} (2 nuits de suite)` : r.titre); }
  for (const c of controles) (c.bloquant ? bloquantes : mins).push(`${c.decl} : ${c.message}`);
  const sous100 = arrivee.filter((a) => a.pct !== null && a.pct < 100);
  for (const e of echeances) if (e.etat !== 'faite' && e.etat !== 'à confirmer' && e.jours >= 0 && e.jours < 15 && sous100.length) bloquantes.push(`${e.quoi} dans ${e.jours} j et Ligne d’arrivée sous 100 % (${sous100.map((a) => a.nom).join(', ')})`);
  return { bloquantes, mineures: mins };
}

/**
 * Compteur après la nuit `date`. Relancé la même nuit : la nuit est remplacée, jamais comptée deux fois.
 * Comparé à la veille (lot 50a) : nAvant = sa valeur ; `raison` = pourquoi il n'est pas monté de 1 (cause bloquante, ou nuit sans
 * bilan : les 30 nuits doivent se suivre, donc la suite repart à 1).
 * @param {{ n?: number, nAvant?: number, date?: string, raison?: string | null, nuits?: { date: string, bloquantes: number, mineures: number, cause?: string }[] } | null} ancien
 * @param {{ bloquantes: string[], mineures: string[] }} nuit @param {string} date AAAA-MM-JJ
 */
export function compteurSuivant(ancien, nuit, date) {
  const a = ancien || {}, memeNuit = a.date === date;
  const avant = memeNuit ? a.nAvant || 0 : a.n || 0, bloque = nuit.bloquantes.length > 0;
  const nuits = (a.nuits || []).filter((x) => x.date !== date);
  const precedente = [...nuits.map((x) => x.date), ...(a.date && !memeNuit ? [a.date] : [])].filter((d) => d < date).sort().pop();
  const jour = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(d + 'T00:00:00Z') + n * J).toISOString().slice(0, 10);
  const de = precedente ? jour(precedente, 1) : date, au = jour(date, -1); // nuits manquantes : de … au
  const trou = de < date ? `${de === au ? `nuit du ${fr(de)}` : `nuits du ${fr(de)} au ${fr(au)}`} sans bilan` : null;
  nuits.push({ date, bloquantes: nuit.bloquantes.length, mineures: nuit.mineures.length, ...(bloque ? { cause: nuit.bloquantes.join(' ; ') } : {}) });
  nuits.sort((x, y) => x.date.localeCompare(y.date));
  const garde = nuits.slice(-HISTORIQUE_NUITS), der = [...nuits].reverse().find((x) => x.cause);
  return { n: bloque ? 0 : trou ? 1 : avant + 1, nAvant: avant, date, raison: bloque ? nuit.bloquantes.join(' ; ') : trou, derniere: der ? der.date : null, derniereCause: der ? der.cause : null, nuits: garde };
}

// ---------- SUI4 : les 3 feux ----------
/**
 * @param {{ arrivee: { nom: string, pct: number | null }[], vieuxManques?: number, compteur?: { n?: number, raison?: string | null, derniere?: string | null, derniereCause?: string | null } | null, demandes?: { classe: string, cause?: string, quand?: string }[], maintenant?: number }} e
 */
export function feux({ arrivee, vieuxManques = 0, compteur = null, demandes = [], maintenant = Date.now() }) {
  const lues = arrivee.filter((a) => a.pct !== null), toutes = lues.length === arrivee.length;
  const a100 = toutes && lues.every((a) => a.pct === 100) && !vieuxManques;
  const n = (compteur && compteur.n) || 0;
  const depuis = new Date(maintenant - 30 * J).toISOString().slice(0, 10);
  const defauts = demandes.filter((d) => d.classe === 'défaut' && String(d.quand || '') >= depuis);
  return [
    { id: 'arrivee', titre: 'Ligne d’arrivée', vert: a100, texte: !toutes ? `pas lu en entier : ${arrivee.filter((a) => a.pct === null).map((a) => a.nom).join(', ')}` : a100 ? 'papiers des 4 déclarations tous reçus' : [lues.some((a) => (a.pct ?? 0) < 100) ? `pas au complet : ${lues.filter((a) => (a.pct ?? 0) < 100).map((a) => a.nom).join(', ')}` : '', vieuxManques ? `${vieuxManques} papier${vieuxManques > 1 ? 's' : ''} en manque depuis plus de 30 j` : ''].filter(Boolean).join(' ; ') },
    { id: 'nuits', titre: `${NUITS_VISEES} nuits sans alerte`, vert: n >= NUITS_VISEES, texte: compteur ? `${n} / ${NUITS_VISEES}${n && compteur.raison ? ` · reparti à 1 : ${compteur.raison}` : ''}${compteur.derniere ? ` · dernière alerte le ${compteur.derniere.split('-').reverse().join('/')} : ${compteur.derniereCause}` : ''}` : 'compteur pas encore lancé' },
    { id: 'demandes', titre: `${PRENOM} seulement H1-H4`, vert: !defauts.length, texte: defauts.length ? `${defauts.length} demande${defauts.length > 1 ? 's' : ''} « défaut » en 30 j (${[...new Set(defauts.map((d) => d.cause))].join(', ')})` : '0 demande « défaut » en 30 j' }
  ];
}

// ---------- Robot (op garde, quoi=bilan-nuit) ----------
/**
 * Lit l'état, juge la nuit, écrit `nuit:<date>` et `compteur-nuits`. Dépendances injectables (tests).
 * @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, base?: any, suspendus?: import('./_departs_robots.js').Suspension, robotsEnPanne?: () => Promise<any[]>, echeancesDuJour?: () => Promise<any[]>, archivesImpots?: () => Promise<{ nom: string, dossier: string }[]>, alertesAgenda?: () => Promise<{ quoi: string, bloquante: boolean }[]>, boites?: () => Promise<{ decl: string, message: string, bloquant: boolean }[]>, sourcesControle?: (o: { an: number }) => Promise<any>, controle?: (o: any) => Promise<any>, delaiArchivesMs?: number, delaiControleMs?: number, notifier?: () => Promise<any>, maintenant?: number }} [o]
 */
export async function bilanNuit({ lire, ecrire, base, suspendus = SUSPENDUS, robotsEnPanne, echeancesDuJour, archivesImpots, alertesAgenda, boites, sourcesControle, controle, delaiArchivesMs = 20000, delaiControleMs, notifier, maintenant = Date.now() } = {}) {
  const s = await import('./_souvenirs.js');
  const lit = lire || s.etatLire, ecrit = ecrire || s.etatEcrire;
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(maintenant));
  const sauvegarde = await lit('sauvegarde').catch(() => null);
  /** @type {{ decl: string, message: string, bloquant: boolean }[]} */ const lectures = [];
  const arret = await robotsArretes(lit, suspendus, maintenant);
  const robots = robotsEnPanne ? await robotsEnPanne() : await (async () => {
    const b = base !== undefined ? base : (await import('./_coeur/robots.js')).coeurActif() ? (await import('./_coeur/index.js')).coeur({ qui: 'bilan-nuit' }).base : null;
    return trierAlertes(await marquerArretes(await lignesRobots(b), arret.arretes, suspendus, maintenant), maintenant);
  })().catch((e) => { lectures.push({ decl: 'robots', message: `alertes des robots non lues : ${e.message}`, bloquant: true }); return []; });
  lectures.push(...arret.lignes);
  const ech = echeancesDuJour ? await echeancesDuJour() : await (async () => {
    const { CALENDRIER } = await import('./_config.js'); const { echeances } = await import('./_calendrier.js');
    return echeances(CALENDRIER, date).echeances.filter((e) => /déclaration|liasse|2031|2033|2065|2042|solde/i.test(e.quoi));
  })();
  const arrivee = (await lit('arrivee').catch(() => null))?.lignes || [];
  // R2 (CP32) : une règle gelée modifiée = alerte bloquante
  const { FISCALITE_BRUT } = await import('./_config.js'); const { gelsRompus } = await import('./_regles_gel.js');
  // V4 (06/12) : contrôle quotidien sans connexion aux sites (outil ↔ banque ↔ pièces rangées). Le jour sans rapport est vu ICI,
  // par le passage suivant (rapport de la veille), avant que le contrôle du jour n'écrive le sien ; le contrôle tourne en parallèle
  // des archives (bilan entier sous 60 s) ; son témoin est vérifié APRÈS coup.
  const cq = await import('./_controle_quotidien.js');
  const veille = await cq.rapportVeille({ lire: lit, date });
  const enCours = Promise.resolve().then(() => (controle || cq.controleQuotidien)({ lire: lit, ecrire: ecrit, sources: sourcesControle, maintenant, ...(delaiControleMs ? { delaiMs: delaiControleMs } : {}) }))
    .then((x) => (x && x.signaux) || [], (e) => [{ decl: 'contrôle quotidien', message: `n’a pas tourné : ${e.message}`, bloquant: true }]);
  const controles = [...lectures, ...veille, ...gelsRompus(/** @type {any} */ (FISCALITE_BRUT)).map((g) => ({ decl: `règles ${g.an}`, message: `règle modifiée après le gel du ${g.date}`, bloquant: true }))];
  // S2 (CP27) : exercice clos recalculé ; un centime de différence = alerte bloquante
  controles.push(...await (await import('./_cloture.js')).verifierClotures({ lire: lit }).catch((e) => [{ decl: 'clôtures', message: `vérification impossible : ${e.message}`, bloquant: false }]));
  // D472 (B4) : trace chaînée des changements compta (lmnp, perso, sociétés ; année en cours et les 2 d'avant) ; cassée ou raccourcie = bloquant
  controles.push(...await Promise.all([import('./_trace.js'), import('./_config.js')]).then(([T, C]) => T.controlesTrace({ lit, ecrit, decls: ['lmnp', 'perso', ...C.IDS_SOCIETES], ans: [2, 1, 0].map((i) => Number(date.slice(0, 4)) - i), maintenant }), (e) => [{ decl: 'trace', message: `contrôle impossible : ${e.message}`, bloquant: true }]));
  controles.push(...await archivesNuit({ lit, ecrit, archivesImpots, delaiArchivesMs, date }));
  // T12 (Agenda 2) : alertes de l'agenda des sociétés (périodicité de TVA à recopier…), bloquantes après leur date limite
  controles.push(...await Promise.resolve().then(alertesAgenda || (async () => { const { CALENDRIER } = await import('./_config.js'); return (await import('./_calendrier.js')).echeances(CALENDRIER, date).alertes; }))
    .then((al) => al.map((a) => ({ decl: 'agenda', message: a.quoi, bloquant: Boolean(a.bloquante) })), (e) => [{ decl: 'agenda', message: `calendrier illisible : ${e.message}`, bloquant: false }]));
  // COL15 (06/12) : boîte de facturation non lue depuis plus de 48 h, ou jamais connectée (cf@, Gmail) = alerte bloquante
  controles.push(...await (boites ? boites() : import('./_boites.js').then((b) => b.controlesBoitesNuit({ lire: lit, ecrire: ecrit, maintenant }))).catch((e) => [{ decl: 'boîtes mail', message: `contrôle impossible : ${e.message}`, bloquant: true }]));
  // témoin : rapport du jour absent (contrôle pas lancé) ou témoin raté = bloquant ; état illisible = mineure (nouvel essai).
  // Lot 50a : sources vides = mineure (ancien registre, abandonné comme source le 18/12) ; la ligne « contrôle impossible » le dit déjà
  controles.push(...await enCours);
  const temoin = await cq.verifierTemoin({ lire: lit, date });
  if (!temoin.ok && !temoin.sources && !controles.some((c) => c.decl === 'contrôle quotidien' && c.bloquant && /n’a pas tourné|témoin/.test(c.message))) controles.push({ decl: 'contrôle quotidien', message: temoin.raison, bloquant: temoin.lecture });
  // V8 : contrôle du contrôle du mois absent ou pas bon = ligne visible (la tâche du mois est créée par le robot « Contrôles de nuit », .github/workflows/controles-nuit.yml, depuis le 07/12)
  controles.push(...await Promise.all([lit('controle-du-controle'), import('./_controle_controle.js')]).then(([j, c]) => { const m = c.alerteDuMois(valeurEtat(j), date); return m ? [{ decl: 'contrôle du contrôle', message: m, bloquant: false }] : []; }, (e) => [{ decl: 'contrôle du contrôle', message: `trace illisible : ${e.message}`, bloquant: false }]));
  // compteur de la veille : illisible = nuit bloquante et rien d'écrasé ; abîmé = bloquante, puis il repart
  let ancien = null, lu = true;
  try { ancien = valeurEtat(await lit('compteur-nuits')) || null; } catch { lu = false; }
  if (!lu || (ancien && !Number.isInteger(ancien.n))) { controles.push({ decl: 'compteur', message: 'compteur de la veille illisible', bloquant: true }); ancien = null; }
  const nuit = jugerNuit({ sauvegarde, robotsEnPanne: robots, echeances: ech, arrivee, controles, maintenant });
  const compteur = compteurSuivant(ancien, nuit, date);
  await ecrit(`nuit:${date}`, { ...nuit, quand: new Date(maintenant).toISOString() });
  if (lu) await ecrit('compteur-nuits', compteur);
  // point 34 (V4, 07/12) : le résumé du jour part en notification (sans contenu) sur le téléphone ; un échec ne casse pas le bilan
  const notification = await (notifier || (async () => (await import('./_push.js')).notifierTelephones()))().catch((e) => ({ ok: false, erreurs: [String(e.message).slice(0, 120)] }));
  return { ok: true, date, ...nuit, compteur: { n: compteur.n, veille: ancien ? compteur.nAvant : null, remis_a_zero: compteur.n < compteur.nAvant, raison: compteur.raison, derniere: compteur.derniere, derniereCause: compteur.derniereCause }, notification };
}

// P9 (06/12) : déclaration et avis introuvables dans OneDrive après leur date normale (mineure). OneDrive n'est appelé que si une
// pièce est attendue et pas encore trouvée (état `archives-ir:trouves`) ; arrêt propre à 20 s ; échec ou délai = « non vérifié ».
async function archivesNuit({ lit, ecrit, archivesImpots, delaiArchivesMs, date }) {
  const ar = await import('./_declaration_archives.js');
  const trouves = (await listeEtat('archives-ir:trouves', lit)).liste;
  const attendus = ar.attendusArchivesNuit(date, trouves);
  if (!attendus.length) return [];
  let minuterie;
  const delai = new Promise((_, non) => { minuterie = setTimeout(() => non(new Error(`délai de ${Math.round(delaiArchivesMs / 1000)} s dépassé`)), delaiArchivesMs); });
  const chercher = archivesImpots || (async () => { const at = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access'); if (!at) throw new Error('OneDrive indisponible'); return ar.fichiersImpots(at); });
  const r = await Promise.race([Promise.resolve().then(chercher), delai]).then((f) => ({ fichiers: f, erreur: null }), (e) => ({ fichiers: null, erreur: e.message || 'erreur inconnue' })).finally(() => clearTimeout(minuterie));
  if (r.fichiers) { const nouveaux = ar.presentsArchives(attendus, r.fichiers); if (nouveaux.length) await ecrit('archives-ir:trouves', [...trouves, ...nouveaux.map((x) => ({ revenus: x.revenus, nature: x.nature }))]).catch(() => {}); }
  return ar.signauxArchivesNuit({ ...r, aujourdhui: date, trouves });
}

// SUI3 : une demande « défaut » est gardée 60 jours (état `demandes-defaut`) ; le feu 3 compte celles des 30 derniers jours.
/** @param {{ quand: string, cause?: string, texte?: string }} d @param {{ lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any> }} [o] */
export async function noterDefaut(d, { lire, ecrire } = {}) {
  const s = lire && ecrire ? null : await import('./_souvenirs.js');
  const lit = /** @type {(k: string) => Promise<any>} */ (lire || s?.etatLire), ecrit = /** @type {(k: string, v: any) => Promise<any>} */ (ecrire || s?.etatEcrire);
  const limite = new Date(Date.parse(d.quand) - HISTORIQUE_NUITS * J).toISOString().slice(0, 10);
  const liste = (await listeEtat('demandes-defaut', lit)).liste.filter((x) => String(x.quand) >= limite); // forme réelle d'etatLire (api/_etat.js)
  liste.push({ classe: 'défaut', quand: d.quand, cause: d.cause || 'hors H1 à H4', texte: d.texte || '' });
  await ecrit('demandes-defaut', liste);
  return liste.length;
}

// SUI4 : feux pour l'écran. L'écran donne la Ligne d'arrivée qu'il vient de calculer (elle est gardée pour le bilan de nuit).
/** @param {{ arrivee: { nom: string, pct: number | null }[], vieuxManques?: number, an?: number | null, lire?: (k: string) => Promise<any>, ecrire?: (k: string, v: any) => Promise<any>, maintenant?: number }} o */
export async function feuxEcran({ arrivee, vieuxManques = 0, an = null, lire, ecrire, maintenant = Date.now() }) {
  const s = lire && ecrire ? null : await import('./_souvenirs.js');
  const lit = /** @type {(k: string) => Promise<any>} */ (lire || s?.etatLire), ecrit = /** @type {(k: string, v: any) => Promise<any>} */ (ecrire || s?.etatEcrire);
  const [compteur, demandes] = await Promise.all([lit('compteur-nuits').then(valeurEtat).catch(() => null), listeEtat('demandes-defaut', lit)]);
  if (arrivee.length && arrivee.every((a) => a.pct !== null)) await ecrit('arrivee', { lignes: arrivee, vieuxManques, quand: new Date(maintenant).toISOString() }).catch(() => {});
  // T9 : signatures de l'année en cours (la Ligne d'arrivée n'est à 100 % que si la feuille est signée)
  const signatures = an ? Object.fromEntries(await Promise.all(['lmnp', 'perso', ...IDS_SOCIETES].map(async (d) => [d, await lit(`signature:${d}:${an}`).then(valeurEtat).catch(() => null)]))) : {};
  return { feux: feux({ arrivee, vieuxManques, compteur, demandes: demandes.liste, maintenant }), nuits: (compteur && compteur.nuits) || [], signatures };
}
