// /api/compta : journal de banque de la compta reconstruite (docs/PLAN-RECONSTRUCTION.md, étape 2B). Réservé au robot GitHub
// « Journal de banque » (.github/workflows/compta-journal.yml), sur main : jeton OIDC signé par GitHub, vérifié ici.
//   GET  ?op=etat                      tables présentes, relevés et lignes chargés, lignes sans relevé connu
//   GET  ?op=gardecompta&mode=version|mesure  lot 9.1 : garde compta (compta-garde.yml seul), lecture seule, schéma fermé
//   Lot 9.1 : chaque op n'est permise qu'aux workflows de api/_compta_acces.js (etat, journal, releves, pdf : les 3 robots compta)
//   GET  ?op=releves&an=AAAA           relevés des comptes suivis (dossiers AAAA et AAAA+1)
//   GET  ?op=pdf&compte=ID&id=ITEM     le PDF d'un relevé d'un compte suivi (base64) et son empreinte
//   POST ?op=charger                   { compte, id, lecture } : ajout seul, après contrôle de l'empreinte et du juge ;
//                                      seulement depuis compta-journal.yml sur main (job_workflow_ref du jeton), version = sha du jeton
//   GET  ?op=journal&empreinte=SHA     lignes chargées d'un relevé (juge rejouable)
//   GET  ?op=lignes&an=AAAA            lignes du journal de l'année et du 1er trimestre suivant (étape 3, robot « Comptes intermédiaires »)
//   GET  ?op=pieces&an=AAAA            pièces des intermédiaires (config/intermediaires.json), dossiers LMNP<aa> et LMNP<aa-1>
//   GET  ?op=piece&source=ID&id=ITEM   une pièce d'une source (base64) et son empreinte
//   GET  ?op=piecesbiens&an=AAAA       pièces des biens (étape 5, config/intermediaires.json › piecesBiens), dossiers LMNP<aa> et LMNP<aa+1>
//   POST ?op=listesuivie&an=AAAA       lot liste-suivie-1 : liste des papiers suivis LMNP refaite, jamais une fiche ni un papier touché
//   GET  ?op=piecebien&id=ITEM[&partie=N] une pièce d'un bien (base64, parts de 3 Mo, 30 Mo au plus) et son empreinte
//   GET  ?op=fec&an=AAAA               FEC du cabinet de l'année (base64), rangé dans OneDrive
//   &lien=1 (ops pdf, piece, piecebien, fec) : lot onedrive-direct, lien temporaire OneDrive, taille et empreinte au lieu du contenu
//   POST ?op=liassejuge&an=AAAA       lot 28 : liasse déposée (juge) servie au robot « Classement », page 2033-B rangée en base
//                                      lot 29 : &doc=plaquette|precedente|accuse (pages 2033-A à D, 39 C, annexes ; 39 C de l'an dernier ; accusé de dépôt)
//                                      lot 30 : &doc=pret&pret=ID (tableau d'amortissement d'un prêt, texte rangé dans base-juge-prets)
//   POST ?op=fecfaits&an=AAAA[&entite=E] FEC de l'année (d'une entité : jeu « fec-<e> ») rangé en faits (api/_faits.js, ajout seul ; rien si déjà rangé) : comptes seulement
//   POST ?op=plateformefaits&source=ID&an=AAAA  exports d'une plateforme (source de config/intermediaires.json) rangés en faits, jeu comparé aux faits du FEC : comptes seulement
//   POST ?op=paypalfaits&an=AAAA  lot PP1 : versements Airbnb reçus sur PayPal, reliés à ceux de l'export Airbnb (jeu « paypal ») : comptes seulement, rien des dépenses
//   POST ?op=taxefaits&an=AAAA  lot A-3a : jeu « taxe-tva » (taxe de séjour par bien × plateforme, statut TVA, 706 et 445) : comptes seulement
//   POST ?op=journallmnp&an=AAAA  lot A77d : journal en partie double LMNP et comparaison au FEC du cabinet, rangés en base : codes et nombres seulement
//   POST ?op=formefec&an=AAAA&entite=E  étape 71 : forme du FEC (18 colonnes) tiré du journal rangé d'une société : codes et nombres seulement
//   POST ?op=societebase&an=AAAA&entite=E  société sans OneDrive : jeux contrôlés, inventaire et classement refaits depuis la base (corps { code })
//   POST ?op=ouvertureentite&an=AAAA&entite=E  ouverture d'une société de l'année suivante, tirée du grand livre du cabinet de AAAA : codes et nombres seulement
//   POST ?op=ouverturelmnp&an=AAAA  étape 66 : ouverture LMNP de l'année suivante = bilan déposé de AAAA, sans retouche, rangée en base : codes et nombres seulement
//   POST ?op=nuitsfaits&an=AAAA  lot 31 : jeu « nuits » (nuits par bien et par mois) depuis les jeux des plateformes : comptes seulement
//   POST ?op=gerantfaits&source=ID&an=AAAA  comptes rendus d'un gérant en faits : corps vide = fichiers à lire ; { fichiers: [{ id, nom, modifie, octetsSha, texte }] } = rangement
//   POST ?op=facturesbase&an=AAAA  lot booking-relecture-2 : factures relues depuis leur texte en base, sans OneDrive (codes et nombres)
//   POST ?op=facturefaits&source=ID&an=AAAA  factures d'un intermédiaire en faits (lot base 3g) : même échange que gerantfaits
//   POST ?op=avisfaits&an=AAAA[&sorte=declaration]  avis d'impôt (action 39) ou déclaration déposée (action 41a) de l'exercice en faits : {} puis { avis: [{ id, empreinte, texte }] } ;
//   GET ?op=documents&an=AAAA&entite=FCI / POST ?op=documentsfaits&an=AAAA&entite=FCI : relevés de factures en faits (lot FCI-31b-1) ;
//   POST ?op=relevefaits&an=AAAA[&entite=FCI]     valeurs imprimées des relevés en faits (lot base 4a) : { releves: [{ compte, id, nom, empreinte }] } = relevés à lire ;
//                                      puis les mêmes avec { texte } pour ceux demandés (lots de 10) ; jeu « releves » : comptes seulement
//   POST ?op=relevescabinet&an=AAAA&entite=FCI  lot FCI-78-br-releve-1 : relevés du compte de banque sans relevé lu : {} = fichiers et ids à lire ;
//                                      puis { releves: [{ id, empreinte, texte }] } ; jeu « releves-cabinet-<entité> » : comptes seulement
//   GET ?op=pdf&compte=ID&id=ID&cabinet=FCI  même lot : PDF d'un relevé du compte de banque sans relevé lu (motif du réglage banque_cabinet.releves)
//   POST ?op=empreintes                { valeurs: [{ source, cle, valeur }] } → empreintes HMAC des écarts (clé gardée ici)
//   POST ?op=mailspieces               { lignes: [{ id, date, montant, libelle, etat? }] } (5 au plus) → fouille des mails Outlook de chaque
//                                      ligne « sans pièce » (étape 5, api/_compta_mails.js) : { resultats: [{ id, mails, avecMontant, complet, causes?,
//                                      aLire?, completSiLues?, suite? }], coupes: 'taille' } ; aLire = pièces jointes à lire par le robot ({ m, pj, ext, ko, genre }) ; suite = état d'une fouille coupée par le temps, renvoyé dans etat
//   GET  ?op=mailpj&m=ID&pj=ID&partie=N une part (3 Mo) d'une pièce jointe d'un mail (base64) et l'empreinte de la pièce entière
//   POST ?op=basebanque                { an, lignes: [{ id, compte, date, date_achat?, montant, libelle, regle, type, pcg, bien }] } : lignes classées
//                                      rangées (qg_etat base-banque:<an>), liens aux pièces calculés (base-liens:<an>) ; réponse : comptes seulement
//   POST ?op=piecesrobot               { fichiers: [{ id, nom, modifie, sha256, texte, ocr, complet? }] } (lot 14) : pièces des biens lues par le
//                                      robot « Classement » rangées comme une lecture (piece_lue:<sha>, texte-piece:<sha>, piece-robot:<id>) ; comptes seulement
//   POST ?op=scansrobot                action 14 : scans lus par deux lecteurs (api/_compta_scans.js) ; comptes et empreintes seulement
//   POST ?op=cacherobot                lot « robot incrémental » : mémoire du robot « Classement » (api/_compta_cache_robot.js, schéma fermé) :
//                                      { mode: 'lire', genre, cles } → valeurs rangées ; { mode: 'ecrire', genre, entrees } → comptes seulement
//   GET, POST ?op=archive              lot 74a-archive : copies de sécurité des pièces notées de l'exercice (api/_compta_archive.js)
//   POST ?op=recherchepapier           lot SJ-2b : résultat final de la recherche des papiers (api/_compta_recherche.js), schéma fermé
//   POST ?op=rechercheimmo             lot recherche-immo-2 : papiers d'achat par bien (api/_compta_recherche.js), schéma fermé
// Aucune réponse ne contient de montant hors des ops pdf/journal/lignes/piece/piecebien/fec/mailpj/cacherobot (lire) (lues seulement par le robot, jamais imprimées).
import { vientDeGithub } from './_direct.js';
import { avecMesure } from './_octets.js';

/** @param {any} res @param {number} status @param {any} body */
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
/** @param {any} req */
async function corps(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const morceaux = [];
  for await (const c of req) morceaux.push(c);
  try { return JSON.parse(Buffer.concat(morceaux).toString('utf8') || '{}'); } catch { return {}; }
}

/** charge utile du jeton OIDC (signature DÉJÀ vérifiée par vientDeGithub) */
function chargeUtile(/** @type {any} */ req) {
  try { const p = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').split('.')[1]; return JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return {}; }
}

/** lot mesure-compta-1 : la réponse dit au robot les octets que la base a envoyés pour elle (en-tête x-qg-base-octets) */
export default avecMesure(repondre, () => process.env.SUPABASE_URL);

/** @param {any} req @param {any} res */
async function repondre(req, res) {
  if (!(await vientDeGithub(req))) return send(res, 401, { ok: false, erreur: 'réservé au robot du dépôt (main)' });
  const u = new URL(req.url, 'http://x').searchParams, op = u.get('op');
  const j = await import('./_compta_journal.js');
  try {
    // lot 9.1 : op permise au seul workflow appelant (api/_compta_acces.js, table complète testée), avant OneDrive, Outlook et la base
    const { opAutorisee, ACCES_COMPTA } = await import('./_compta_acces.js');
    if (!Object.hasOwn(ACCES_COMPTA, String(op))) return send(res, 400, { ok: false, erreur: 'op inconnue' });
    if (!opAutorisee(op, String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, erreur: 'op réservée à un autre robot', code: 'refuse' });
    if (op === 'gardecompta') {
      // lot 9.1 : garde compta, lecture seule ; schéma fermé contrôlé avant l'envoi ; erreur = code seul, jamais le message (F-4)
      const { repondreGarde } = await import('./_compta_garde.js');
      const { creerFaits, stockageQgEtat } = await import('./_faits.js');
      const r = await repondreGarde({ mode: u.get('mode'), quoi: u.get('quoi'), an: u.get('an') }, { faits: creerFaits(stockageQgEtat()) });
      return send(res, r.statut, r.corps);
    }
    // lot secours-lecture-2 : connexion en lecture de l'appli de secours ; mots d'une liste fermée, jamais un message ni une valeur
    if (op === 'lecturecode') return req.method === 'POST' ? send(res, 200, await (await import('./_ms_lecture.js')).repondreLecture(await corps(req)).catch(() => ({ ok: false, etat: 'base-muette' }))) : send(res, 405, { ok: false, etat: 'demande-inconnue' });
    // lot noter-secours-1 : pièces déjà lues rangées par ajout ; nombres et codes d'une liste fermée, jamais un message
    if (op === 'noterattente') return req.method === 'POST' ? send(res, 200, await (await import('./_compta_noter_attente.js')).noterAttente(await corps(req).catch(() => null))) : send(res, 405, { ok: false, etat: 'demande-inconnue' });
    if (op === 'etat') return send(res, 200, await j.etatJournal(undefined, u.get('fins') === '1'));
    if (op === 'journal') return send(res, 200, await j.journalDuReleve(String(u.get('empreinte') || '')));
    if (op === 'clejournal') return send(res, 200, (await import('./_compta_cle_journal.js')).repondreCleJournal()); // lot memoire-journal-1, robot vérifié par opAutorisee
    const im = await import('./_compta_intermediaires.js');
    // étape 3 : pièces et lignes servies au seul robot « Comptes intermédiaires » (et au juge du journal pour lignes)
    if (['lignes', 'pieces', 'piece', 'piecesbiens', 'piecebien', 'empreintes', 'fec', 'fecfaits', 'piecesentite', 'journalentite', 'liasseentite', 'formefec', 'ouvertureentite', 'plateformefaits', 'gerantfaits', 'facturefaits', 'relevefaits', 'avisfaits', 'mailspieces', 'mailpj', 'basebanque', 'piecesrobot', 'liassejuge'].includes(String(op)) && !/\/\.github\/workflows\/compta-(intermediaires|journal|classement)\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) {
      return send(res, 403, { ok: false, erreur: 'réservé au robot « Comptes intermédiaires »' });
    }
    if (op === 'lignes') return send(res, 200, await im.lignesDuJournal(Number(u.get('an'))));
    if (op === 'empreintes' && req.method === 'POST') return send(res, 200, { ok: true, empreintes: im.empreintesEcarts((await corps(req)).valeurs) });
    if (op === 'basebanque' && req.method === 'POST') {
      // lot 13 : lignes classées de l'année rangées en base (qg_etat base-banque, base-liens) ; réponse en comptes seulement
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, erreur: 'réservé au robot « Classement »' });
      const { rangerBanque } = await import('./_compta_base.js');
      return send(res, 200, await rangerBanque(await corps(req)));
    }
    if (op === 'piecesrobot' && req.method === 'POST') {
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, erreur: 'réservé au robot « Classement »' });
      const { rangerPiecesRobot } = await import('./_compta_pieces_robot.js'); // lot 14 : lectures du robot rangées ; réponse en comptes seulement
      return send(res, 200, await rangerPiecesRobot(await corps(req)));
    }
    if (op === 'pagesvues') { // lot constat-pages-1 : pages vues à l'œil, empreintes et numéros seulement
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, erreur: 'réservé au robot « Classement »' });
      return send(res, 200, await (await import('./_compta_pages_vues.js')).pagesVues(Number(u.get('an'))));
    }
    if (op === 'scansrobot' && req.method === 'POST') {
      // action 14 : scans lus par deux lecteurs, rangés puis jugés ; réponse en comptes seulement (robot vérifié par opAutorisee)
      const { repondreScans } = await import('./_compta_scans.js');
      return send(res, 200, await repondreScans(await corps(req)));
    }
    if (op === 'cacherobot' && req.method === 'POST') {
      // lot « robot incrémental » : ce que le robot a lu ou fouillé, rangé et relu en base ; aucun accès à OneDrive ni à Outlook
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, erreur: 'réservé au robot « Classement »' });
      const { repondreCacheRobot } = await import('./_compta_cache_robot.js');
      return send(res, 200, await repondreCacheRobot(await corps(req)));
    }
    if (op === 'recherchepapier' && req.method === 'POST') {
      // lot SJ-2b : résultat final de la recherche des papiers, rangé pour l'écran « Justificatifs manquants » ; comptes et codes seulement
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, code: 'refuse' });
      const { rangerRecherche } = await import('./_compta_recherche.js');
      return send(res, 200, await rangerRecherche(await corps(req)));
    }
    if (op === 'rechercheimmo' && req.method === 'POST') {
      // lot recherche-immo-2 : papiers d'achat par bien (chemin et nom, fichiers non ouverts) ; comptes et codes seulement
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, code: 'refuse' });
      const { rangerRechercheImmo } = await import('./_compta_recherche.js');
      return send(res, 200, await rangerRechercheImmo(await corps(req)));
    }
    // lot recalcul-base : trois ops sans OneDrive, donc avant la demande de jeton (robot « Classement », vérifié par opAutorisee)
    if (op === 'recalculbase' && req.method === 'POST') return send(res, 200, await (await import('./_compta_recalcul.js')).recalculerBase(await corps(req)));
    if (op === 'facturesbase' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_factures.js')).relireFacturesBase(Number(u.get('an'))));
    if (op === 'taxefaits' && req.method === 'POST' && u.get('base') === '1') return send(res, 200, await (await import('./_compta_faits_taxe.js')).rangerTaxeTva(Number(u.get('an')), { base: true }));
    // lot A77d : journal en partie double LMNP et comparaison au FEC du cabinet (robot « Classement », api/_compta_acces.js) ; codes et nombres seulement
    if (op === 'journallmnp' && req.method === 'POST') {
      // lot factures-dites-1 : état des factures demandé par le journal, dans son passage
      return send(res, 200, await (await import('./_compta_journal_lmnp.js')).rangerJournalLmnp(Number(u.get('an')), undefined, (await import('./_compta_factures_etat.js')).facturesDuPassage));
    }
    // lot societes-base : calculs d'une société qui lisent seulement la base, donc avant la demande de jeton ; un passage depuis la base envoie
    // l'empreinte de son code, refusée si le serveur n'a pas le même (le passage complet n'en envoie pas)
    if (op === 'societebase' && req.method === 'POST') return send(res, 200, await (await import('./_compta_societe_base.js')).preparerSociete({ an: Number(u.get('an')), entite: u.get('entite'), code: (await corps(req)).code }));
    if (['journalentite', 'journalprovisoire', 'ouvertureentite', 'formefec', 'liasseentite'].includes(String(op)) && req.method === 'POST') {
      const { code } = await corps(req), autre = code === undefined ? null : (await import('./_compta_societe_base.js')).codeRefuse(code);
      if (autre) return send(res, 200, autre);
      // lot provisoire-depuis-base-2 : ce passage saute op=societebase, ses contrôles (sauvegarde, relevés) se font dans le calcul
      if (op === 'journalprovisoire' && code !== undefined) return send(res, 200, await (await import('./_compta_journal_entite.js')).demanderJournalProvisoire(Number(u.get('an')), String(u.get('entite') || ''), { controle: (await import('./_compta_societe_base.js')).controlerProvisoire }));
    }
    // lot C1 : journal en partie double d'une entité (jeu journal-<e>) et comparaison au grand livre ; comptes seulement
    if (op === 'journalentite' && req.method === 'POST') return send(res, 200, await (await import('./_compta_journal_entite.js')).demanderJournal(Number(u.get('an')), String(u.get('entite') || '')));
    if (op === 'journalprovisoire' && req.method === 'POST') return send(res, 200, await (await import('./_compta_journal_entite.js')).demanderJournalProvisoire(Number(u.get('an')), String(u.get('entite') || ''))); // lot journal-provisoire-1
    if (op === 'formefec' && req.method === 'POST') return send(res, 200, await (await import('./_compta_fec_forme.js')).rangerFormeFec(Number(u.get('an')), String(u.get('entite') || ''))); // étape 71
    if (op === 'ouvertureentite' && req.method === 'POST') return send(res, 200, await (await import('./_compta_ouverture_entite.js')).rangerOuvertureEntite(Number(u.get('an')), String(u.get('entite') || ''))); // lot ouverture-entites-2026-1
    if (op === 'liasseentite' && req.method === 'POST') return send(res, 200, await (await import('./_compta_liasse_entite.js')).rangerLiasseEntite(Number(u.get('an')), String(u.get('entite') || ''))); // lot C2-2b2
    const { jetonServeur } = await import('./_tri.js');
    if (op === 'archive') {
      // lot 74a-archive : copies de sécurité des pièces notées (robot vérifié par opAutorisee) ; codes et nombres, ou un lien temporaire
      const aw = await jetonServeur('Files.ReadWrite offline_access').catch(() => null), an = Number(u.get('an'));
      if (!aw) return send(res, 503, { ok: false, erreur: 'connexion OneDrive indisponible', code: 'acces-refuse' });
      const { repondreArchive, lienArchive } = await import('./_compta_archive.js');
      return send(res, 200, req.method === 'POST' ? await repondreArchive(await corps(req), an, { at: aw }) : await lienArchive(u.get('quoi'), u.get('sha'), an, { at: aw, rang: Number(u.get('rang') || 0) }));
    }
    if ((op === 'mailspieces' && req.method === 'POST') || op === 'mailpj') {
      // lecture seule des mails ; le jeton Outlook du serveur est celui du tri (même droit, rien n'est écrit)
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, erreur: 'réservé au robot « Classement »' });
      const am = await jetonServeur('Mail.ReadWrite Files.ReadWrite offline_access', { lecture: true }).catch(() => null);
      if (!am) return send(res, 503, { ok: false, erreur: 'connexion Outlook indisponible' });
      if (op === 'mailpj') {
        const { partiePJ } = await import('./_compta_mails.js');
        return send(res, 200, await partiePJ(am, String(u.get('m') || ''), String(u.get('pj') || ''), Number(u.get('partie') || 0)));
      }
      const b = /** @type {any} */ (await corps(req)), ls = (Array.isArray(b.lignes) ? b.lignes : []).filter((/** @type {any} */ l) => l && typeof l === 'object').slice(0, 5);
      const { fouillerMails, causeErreur } = await import('./_compta_mails.js');
      const fin = Date.now() + 40000; // marge sous les 120 s de Vercel : l'heure est relue avant chaque appel Graph, qui dure 65 s au plus (15 s, 2 nouvelles tentatives sur 429 après 10 s au plus)
      // lignes fouillées l'une après l'autre : une boîte Outlook accepte peu d'appels à la fois (429 sinon) ; le robot fait 3 appels à la fois
      /** @type {any[]} */ const resultats = [];
      for (const l of ls) resultats.push(await (async () => {
        // entrée illisible (montant non entier en centimes, date) : fouille non faite, jamais « finie »
        if (!Number.isInteger(l.montant) || !l.montant || !/^\d{4}-\d\d-\d\d$/.test(String(l.date))) return { id: String(l.id), mails: 0, avecMontant: 0, complet: false, causes: { 'ligne illisible': 1 } };
        try {
          // lot robot-cache-2 : état d'une fouille coupée par le temps, rendu au robot et renvoyé ici (contrôlé par fouillerMails)
          return { id: String(l.id), ...(await fouillerMails(am, { date: String(l.date), montant: Number(l.montant), libelle: String(l.libelle || '') }, { fin, etat: l.etat })) };
        } catch (e) { return { id: String(l.id), mails: 0, avecMontant: 0, complet: false, causes: { [causeErreur(e)]: 1 } }; }
      })());
      // coupes: 'taille' = « recherche coupée » ne dit plus que « trop de réponses » (une coupure par le temps rend { suite })
      return send(res, 200, { ok: true, resultats, coupes: 'taille' });
    }
    const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
    if (!at) return send(res, 503, { ok: false, erreur: 'connexion OneDrive indisponible' });
    if (op === 'releves') return send(res, 200, await j.listerReleves(at, Number(u.get('an')), String(u.get('entite') || 'LMNP'))); // lot FCI-30 : entité des comptes suivis
    if (op === 'pieces') return send(res, 200, await im.listerPieces(at, Number(u.get('an'))));
    if (op === 'listesuivie') return req.method === 'POST' ? send(res, 200, await (await import('./_compta_liste_suivie.js')).refaireListeSuivie(at, Number(u.get('an')))) : send(res, 405, { ok: false, code: 'demande-inconnue' }); // lot liste-suivie-1, robot vérifié par opAutorisee
    if (op === 'piecesbiens') return send(res, 200, await im.listerPiecesBiens(at, Number(u.get('an'))));
    // lot onedrive-direct (22/12/2026) : &lien=1 (ops pdf, piece, piecebien, fec) = mêmes contrôles, puis le lien temporaire OneDrive, sa taille
    // et son empreinte au lieu du contenu ; le robot prend le fichier lui-même (compta/preuves/fichier-direct.js)
    const lien = u.get('lien') === '1';
    const parLien = (/** @type {any} */ p) => send(res, 200, { ok: true, nom: p.nom, ...(p.fichier ? { fichier: p.fichier } : {}), lien: p.lien, taille: p.taille, quickXor: p.quickXor });
    if (op === 'piecebien') {
      const p = await im.telechargerPieceBien(at, String(u.get('id') || ''), lien);
      if (lien) return parLien(p);
      // parts de 3 Mo (réponse Vercel limitée à 4,5 Mo) ; l'empreinte est celle de la pièce entière
      const { decouper } = await import('./_compta_mails.js');
      try { return send(res, 200, { nom: p.nom, ...decouper(p.octets, Number(u.get('partie') || 0)) }); } catch { return send(res, 400, { ok: false, erreur: 'part inexistante' }); }
    }
    if (op === 'fec') return send(res, 200, await im.telechargerFec(at, Number(u.get('an')), lien));
    // lot 28 : liasse déposée (juge) : PDF servi au robot « Classement », page 2033-B (-layout) rangée en base
    if (op === 'liassejuge' && req.method === 'POST') {
      if (!/\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || ''))) return send(res, 403, { ok: false, erreur: 'réservé au robot « Classement »' });
      // lot 29 : doc = plaquette (pages 2033-A à D, 39 C, annexes), precedente (39 C de l'an dernier) ou accuse (accusé de dépôt)
      const doc = String(u.get('doc') || 'plaquette');
      if (!['plaquette', 'precedente', 'accuse', 'pret'].includes(doc)) return send(res, 400, { ok: false, erreur: 'doc inconnu' });
      return send(res, 200, await (await import('./_compta_liasse_juge.js')).rangerJugeLiasse(at, Number(u.get('an')), await corps(req), undefined, doc, String(u.get('pret') || '')));
    }
    // étape 66 : ouverture LMNP de l'année suivante = bilan déposé (robot « Classement », api/_compta_acces.js)
    if (op === 'ouverturelmnp' && req.method === 'POST') return send(res, 200, await (await import('./_compta_ouverture_lmnp.js')).rangerOuvertureLmnp(Number(u.get('an')), await corps(req)));
    // lot C1 : pièces d'une entité (grand livre du cabinet, relevé annuel de DAT) en faits ; comptes seulement
    if (op === 'piecesentite' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_entite.js')).rangerPiecesEntite(at, Number(u.get('an')), String(u.get('entite') || ''), String(u.get('sorte') || ''), await corps(req), { precedente: u.get('precedente') === '1' }));
    // lot base 2 : FEC rangé en faits (ajout seul) ; comptes seulement ; lot fec-seul-1 : seul=1 = jamais un jeu actif remplacé
    if (op === 'fecfaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_fec.js')).rangerFec(at, Number(u.get('an')), { ...(u.get('entite') ? { entite: String(u.get('entite')) } : {}), ...(u.get('seul') === '1' ? { seul: true } : {}) }));
    // lot base 3 : exports d'une plateforme de l'exercice rangés en faits, jeu comparé au FEC ; comptes seulement
    if (op === 'plateformefaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_plateformes.js')).rangerPlateforme(at, Number(u.get('an')), String(u.get('source') || '')));
    if (op === 'paypalfaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_paypal.js')).rangerPaypal(at, Number(u.get('an'))));
    // lot 31 : nuits par bien et par mois depuis les jeux « abritel » et « airbnb » (faits), après eux ; réservé au robot « Comptes intermédiaires » ; comptes seulement
    if (op === 'nuitsfaits' && req.method === 'POST') return /\/\.github\/workflows\/compta-intermediaires\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || '')) ? send(res, 200, await (await import('./_compta_faits_nuits.js')).rangerNuits(Number(u.get('an')), { at })) : send(res, 403, { ok: false, erreur: 'réservé au robot « Comptes intermédiaires »' });
    // lot A-3a : taxe de séjour et TVA depuis les jeux déjà rangés (faits), après basebanque ; réservé au robot « Classement » ; comptes seulement
    if (op === 'taxefaits' && req.method === 'POST') return /\/\.github\/workflows\/compta-classement\.yml@refs\/heads\/main$/.test(String(chargeUtile(req).job_workflow_ref || '')) ? send(res, 200, await (await import('./_compta_faits_taxe.js')).rangerTaxeTva(Number(u.get('an')), { at })) : send(res, 403, { ok: false, erreur: 'réservé au robot « Classement »' });
    // lot base 3b : comptes rendus d'un gérant en faits (texte envoyé par le robot) ; comptes seulement
    if (op === 'gerantfaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_gerants.js')).rangerGerant(at, Number(u.get('an')), String(u.get('source') || ''), await corps(req)));
    if (op === 'facturefaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_factures.js')).rangerFacture(at, Number(u.get('an')), String(u.get('source') || ''), await corps(req)));
    // lot base 4a : valeurs imprimées des relevés en faits (texte envoyé par le robot « Journal de banque ») ; comptes seulement
    if (op === 'relevefaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_releves.js')).rangerReleves(at, Number(u.get('an')), await corps(req), {}, String(u.get('entite') || 'LMNP')));
    // lot FCI-78-br-releve-1 (avis M7) : relevés du compte de banque sans relevé lu (banque_cabinet, mode « releve »), jeu à part
    if (op === 'relevescabinet' && req.method === 'POST') return send(res, 200, await (await import('./_compta_banque_sans_releve.js')).rangerRelevesCabinet(at, Number(u.get('an')), await corps(req), String(u.get('entite') || '')));
    // lot FCI-31b-1 : relevés de factures des frais bancaires d'une entité en faits (texte envoyé par le robot « Journal de banque »)
    if (op === 'documentsfaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_documents.js')).rangerDocuments(at, Number(u.get('an')), await corps(req), { sansClassement: u.get('classer') === 'non' }, String(u.get('entite') || ''), String(u.get('entree') || 'factures')));
    if (op === 'documents') return send(res, 200, await (await import('./_compta_faits_documents.js')).listerEntrees(at, Number(u.get('an')), String(u.get('entite') || '')));
    // action 39 (21/12/2026) : avis d'impôt de l'exercice en faits (texte envoyé par le robot « Journal de banque ») ; comptes seulement
    if (op === 'avisfaits' && req.method === 'POST') return send(res, 200, await (await import('./_compta_faits_avis.js')).rangerAvis(at, Number(u.get('an')), await corps(req), { sorte: String(u.get('sorte') || 'avis') }));
    if (op === 'piece') {
      const p = await im.telechargerPiece(at, String(u.get('source') || ''), String(u.get('id') || ''), lien);
      if (lien) return parLien(p);
      return send(res, 200, { ok: true, nom: p.nom, empreinte: p.empreinte, contenu: p.octets.toString('base64') });
    }
    if (op === 'pdf') {
      // lot FCI-31b-1 : &document=ENTITE = document suivi de l'entité (motif de config/classement-entites.json › documents), même compte ;
      // lot FCI-31b-2 : &entree=<id> (défaut factures) = compte et motif de CETTE entrée ; lot FCI-31c-1 : et son dossier (sans année)
      const md = u.get('document') ? await import('./_compta_faits_documents.js') : null;
      const dc = md ? md.entreeDe(String(u.get('document')), String(u.get('entree') || 'factures')) : null;
      if (u.get('document') && (!dc || dc.compte !== String(u.get('compte') || ''))) return send(res, 400, { ok: false, erreur: 'document non suivi' });
      // lot FCI-31c-2a : dossier « {an} » = exercice demandé (&an=AAAA obligatoire), sous-dossiers d'un niveau si l'entrée le dit
      const anPdf = Number(u.get('an'));
      if (dc && md && md.dossierParAn(dc) && !(Number.isInteger(anPdf) && anPdf >= 2000)) return send(res, 400, { ok: false, erreur: 'année illisible' });
      const propres = dc && md ? md.dossiersEntree(dc, anPdf) : null;
      if (propres === false) return send(res, 400, { ok: false, erreur: 'réglage illisible : dossiers' });
      // lot FCI-78-br-releve-1 : &cabinet=ENTITE = relevé du compte de banque sans relevé lu : compte = dossier du réglage, motif du réglage
      const cab = u.get('cabinet') ? (await import('./_compta_banque_sans_releve.js')).reglageCabinet(String(u.get('cabinet'))) : null;
      if (u.get('cabinet') && (!cab || cab.releves.compte_dossier !== String(u.get('compte') || '') || u.get('document') || u.get('copie'))) return send(res, 400, { ok: false, erreur: 'relevé non suivi' });
      const p = cab ? await j.telechargerReleve(at, String(u.get('compte') || ''), String(u.get('id') || ''), false, cab.releves.motif, null, false, lien)
        : await j.telechargerReleve(at, String(u.get('compte') || ''), String(u.get('id') || ''), u.get('copie') === '1', dc ? dc.motif : null, propres, false, lien); // lot Chelsy-35 : copie d'un relevé
      if (lien) return parLien(p);
      return send(res, 200, { ok: true, nom: p.nom, fichier: p.fichier, empreinte: p.empreinte, pdf: p.octets.toString('base64') });
    }
    if (op === 'charger' && req.method === 'POST') {
      // règle 5 bis : seul le robot « Journal de banque » de main écrit ; la version du code = commit signé dans le jeton
      const pay = chargeUtile(req);
      if (!String(pay.job_workflow_ref || '').endsWith('/.github/workflows/compta-journal.yml@refs/heads/main')) return send(res, 403, { ok: false, erreur: 'écriture réservée au robot « Journal de banque »' });
      const b = await corps(req);
      return send(res, 200, await j.chargerReleve({ at, compte: String(b.compte || ''), id: String(b.id || ''), lecture: b.lecture, versionCode: String(pay.sha || '').slice(0, 40) }));
    }
    return send(res, 400, { ok: false, erreur: 'op inconnue' });
  } catch (e) { return send(res, 500, { ok: false, erreur: String(/** @type {Error} */ (e).message).slice(0, 200) }); }
}
