// Ops des robots GitHub sur les pièces et le pointage LMNP, sorties de api/home.js (06/12/2026 : home.js à son plafond de lignes).
// Chaque op exige le jeton GitHub vérifié (vientDeGithub) puis un jeton OneDrive du serveur. Dépendances remplaçables (tests).
// pieces : fiches des pièces, un lot borné par appel (robot pieces.yml, plan collecte sans trou, étape 1).
// empreintes : empreintes SHA-256 d'un échantillon de pièces recalculées chaque nuit (CON1, robot pieces.yml).
// pieces-controle : relecture légère (sans IA) des factures de FCI et Chelsy déjà lues : client, devise, TVA (COL21 ; api/_facture_controle.js).
// pieces-lent-liste, pieces-lent-url, pieces-lent-fiche (07/12, point 1) : voie lente des longs scans lus par le robot GitHub
//   (robots/pieces-lent.mjs) : pile à lire, lien OneDrive de courte durée d'un fichier de la pile, fiche faite ici depuis le texte rendu.
// pieces-taux : taux de fichiers lisibles avec fiche, un outil par appel (COL2, robot pieces.yml ; api/_pieces_taux.js).
// export-mensuel : export complet CSV + PDF déposé dans OneDrive « Exports Mon QG/AAAA-MM », une fois par mois (CON2 ; api/_export_mensuel.js).
// pieces-retirer : retire la fiche d'un fichier supprimé de OneDrive (404 vérifié), avec sa facture et son contrôle (n° 2, 08/12).
// pieces-fiche : fiche gardée d'un fichier (id ou morceau de nom), lecture seule, sans OneDrive (n° 2, 08/12 ; robot pieces.yml, entrée « fiche »).
// tri-secours-liste, tri-secours-depot (09/12, MAI4) : secours du tri des mails par Claude (robot tri-claude.yml) quand Gemini
//   est saturé : consigne et mails à lire, puis dépôt de la réponse, appliquée par le tri (api/_tri_secours.js). Sans OneDrive.
// vue-jour-lecture, mesures-nuit (09/12, MES2 T6, C93) : vue « jour » en lecture pure pour le robot d'écran de nuit (robots/t6.mjs :
//   ni synchro, ni tri ni planifier des questions), puis dépôt de sa mesure T6 (comptes seulement) dans les compteurs de la nuit. Sans OneDrive.
// lmnp-pointage-sources, lmnp-pointage-depot : pointage bancaire LMNP (robot GitHub) : sources à pointer, puis dépôt du résultat.
// base-ecriture (22/12) : la base accepte-t-elle les écritures ? (robot memoire.yml, api/_ecriture_base.js). Sans OneDrive.
// notif-atraiter (13/12, C112, règle 4) : avis d'Outlook « mail mis dans À traiter » (/api/notif-atraiter) : PAS de jeton GitHub,
//   mais la signature de l'abonnement (clientState), comme /api/notif ; tâche créée en moins d'une minute (api/_atraiter.js).
import { send as sendLib } from './_lib.js';

export const OPS_ROBOTS = ['pieces', 'pieces-lent-liste', 'pieces-lent-url', 'pieces-lent-fiche', 'empreintes', 'pieces-taux', 'pieces-controle', 'export-mensuel', 'lmnp-pointage-sources', 'lmnp-pointage-depot', 'pieces-fiche', 'pieces-retirer', 'tri-secours-liste', 'tri-secours-depot', 'vue-jour-lecture', 'mesures-nuit', 'notif-atraiter', 'base-ecriture'];

/**
 * @param {string} op @param {any} req @param {any} res
 * @param {{ send?: any, vientDeGithub?: (req: any) => Promise<boolean>, jetonServeur?: (portee: string) => Promise<any>, pieces?: any, lmnp?: any, triSecours?: any, lireVue?: any, noterT6?: any, notifATraiter?: any, testerEcriture?: any }} [d]
 */
export async function opRobot(op, req, res, d = {}) {
  if (op === 'notif-atraiter') return (d.notifATraiter || (await import('./_atraiter.js')).opNotifATraiter)(req, res); // signé par clientState, pas par GitHub
  const debutRequete = Date.now(); // M3 (07/12) : début de la requête, budget de lecture des échéanciers
  const send = d.send || sendLib;
  const vientDeGithub = d.vientDeGithub || (await import('./_direct.js')).vientDeGithub;
  if (!(await vientDeGithub(req))) return send(res, 401, { error: 'refusé' });
  try {
    if (op.startsWith('tri-secours-')) { const r = await (d.triSecours || (await import('./_tri_secours.js'))).opSecours(op, req); return send(res, r.statut || 200, r); }
    if (op === 'vue-jour-lecture') return send(res, 200, await (d.lireVue || (await import('./_coeur/api.js')).lireVue)('jour', {}, undefined, { lecture: true }));
    if (op === 'base-ecriture') return send(res, 200, await (d.testerEcriture || (await import('./_ecriture_base.js')).testerEcriture)());
    if (op === 'mesures-nuit') return send(res, 200, await (d.noterT6 || (await import('./_mesures.js')).noterT6Serveur)(new URL(req.url, 'http://x').searchParams.get('t6')));
    if (op === 'pieces-fiche') { const q0 = new URL(req.url, 'http://x').searchParams; return send(res, 200, await (await import('./_pieces_taux.js')).ficheDuFichier({ id: q0.get('id') || '', nom: q0.get('nom') || '' })); }
    const jetonServeur = d.jetonServeur || (await import('./_tri.js')).jetonServeur;
    const q = new URL(req.url, 'http://x').searchParams;
    const pointage = op.startsWith('lmnp-pointage');
    const ecrit = pointage || op === 'export-mensuel'; // seules ces ops écrivent dans OneDrive
    const at = await jetonServeur(ecrit ? 'Files.ReadWrite offline_access' : 'Files.Read.All offline_access');
    if (!at) return send(res, 503, { error: 'onedrive' });
    if (op === 'pieces') {
      const P = d.pieces || (await import('./_pieces.js'));
      return send(res, 200, await P.passerPieces(at, { domaine: q.get('domaine') || 'lmnp', an: q.get('an'), budgetMs: 45000, part: Number(q.get('part')) || 0, parts: Math.min(Number(q.get('parts')) || 1, 8) }));
    }
    if (op.startsWith('pieces-lent-')) {
      const P = d.pieces || (await import('./_pieces.js'));
      const o = { domaine: q.get('domaine') || 'lmnp', an: q.get('an') };
      if (op === 'pieces-lent-liste') return send(res, 200, await P.listeLente(at, o));
      if (op === 'pieces-lent-url') return send(res, 200, await P.lienLent(at, { ...o, id: q.get('id') || '' }));
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      return send(res, 200, await P.ficheLente(at, { ...o, id: String(b.id || ''), texte: String(b.texte || ''), sha256: b.sha256, taille: b.taille, lu_par: b.lu_par }));
    }
    if (op === 'empreintes') return send(res, 200, await (d.pieces || (await import('./_pieces.js'))).verifierEmpreintes(at));
    if (op === 'pieces-controle') return send(res, 200, await (await import('./_facture_controle.js')).passerControles(at, { domaine: q.get('domaine') || undefined, an: q.get('an') }));
    // 08/12 (n° 2) : fiches de fichiers supprimés de OneDrive retirées (404 vérifié pour chacun), identifiants séparés par des virgules
    if (op === 'pieces-retirer') return send(res, 200, await (await import('./_pieces_taux.js')).retirerFichesSupprimees(at, String(q.get('ids') || '').split(',')));
    if (op === 'pieces-taux') return send(res, 200, await (await import('./_pieces_taux.js')).mesurerDomaine(at, { domaine: q.get('domaine') || 'lmnp', an: q.get('an') }));
    if (op === 'export-mensuel') return send(res, 200, await (await import('./_export_mensuel.js')).exportMensuel(at));
    if (pointage) {
      const L = d.lmnp || (await import('./_lmnp.js'));
      const an = Number(q.get('an')) || new Date().getFullYear();
      if (op === 'lmnp-pointage-sources') return send(res, 200, await L.sourcesPointage(at, an, { debut: debutRequete })); // M3 (07/12) : budget des échéanciers
      return send(res, 200, await L.deposerPointage(at, an, (req.body && typeof req.body === 'object') ? req.body : {}));
    }
    return send(res, 404, { error: 'op inconnue' });
  } catch (e) { console.warn(op, e && e.message); return send(res, 500, { error: 'serveur', message: e && e.message }); }
}
