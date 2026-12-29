// Fichier préfixé « _compta » (rangé avec la compta, tests/independance.test.js) ; écran pour LMNP, sociétés et perso.
// Écran « Pièces » (08/12/2026, accord « go » de Franck à 21 h 34 après l'étude docs : indexation des pièces) : chercher et
// compter les pièces déjà lues par le robot des fiches (qg_pieces), par marchand, bien et mois, pour LMNP, les sociétés et perso.
// Rien n'est deviné ni recalculé : chaque valeur vient de la fiche lue sur la pièce (fournisseur, montant, période, bien) ;
// une fiche sous le seuil de confiance est montrée « à vérifier » ; un fichier sans fiche est compté à part, jamais à 0 €.
// Liste des fichiers : celle que le robot des fiches garde chaque nuit (qg_etat « pieces-liste:<outil>:<année> »), sans OneDrive.
// Papier de locataire (SEC2) : compté « protégé », jamais affiché avec un contenu (il n'est jamais lu par une IA).
// Lecture seule : aucune écriture.
import { depotSupabase, SEUIL_CONFIANCE, LISIBLE } from './_pieces.js';
import { DOMAINES } from './_pieces_taux.js';
import { SOCIETES_TENUES } from './_config.js';
import { estLocataire } from './_locataires.js';

export const MAX_LIGNES = 500; // lignes détaillées envoyées à l'écran (les totaux comptent toujours tout)
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Nom affiché d'un outil. @param {string} d */
export function nomOutil(d) {
  if (d === 'lmnp') return 'LMNP';
  if (d === 'perso') return 'Perso';
  const s = SOCIETES_TENUES.find((x) => x.id === d);
  return s ? s.nom : d;
}

/** Mois d'une pièce : période mensuelle lue dans le contenu d'abord ; sinon la date de la pièce (facture électronique, ou nom
 * donné au rangement : relecture du 08/12, souvent la date du scan) ; sinon null (« sans mois »). @param {any} fi */
export function moisDe(fi) {
  if (!fi) return null;
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(fi.periode || ''))) return String(fi.periode);
  const d = /^(\d{4}-\d{2})-\d{2}/.exec(String(fi.date_piece || ''));
  return d ? d[1] : null;
}

// fiche classée à la main par l'utilisateur : la base n'admet que 3 sources (contenu, nom, et celle de l'utilisateur, schema-coeur.sql)
const parUtilisateur = (/** @type {any} */ fi) => !!fi.source && !['contenu', 'nom'].includes(fi.source);

/** Une ligne de l'écran pour un fichier suivi et sa fiche (ou rien). @param {any} f @param {any} fi @param {any} v liste gardée */
export function lignePiece(f, fi, v) {
  const base = { id: f.id, nom: f.nom, dossier: f.dossier || '' };
  if (estLocataire(f)) return { ...base, etat: 'protégé' };
  // même tri que le taux des fiches (api/_pieces_taux.js › tauxFiches) : scan illisible compté à part, pas « sans fiche »
  if (fi && /^illisible/.test(String(fi.erreur || '')) && !/\(lecture lente|^illisible : trop gros/.test(String(fi.erreur))) return { ...base, etat: 'illisible', raison: String(fi.erreur).slice(0, 120) };
  if (!fi || fi.erreur) return { ...base, etat: 'sans fiche', raison: fi && fi.erreur ? String(fi.erreur).slice(0, 120) : 'pas encore lu' };
  // 09/12 (D45) : un fichier suivi par deux outils (ex. taxe foncière de Montévrain, dans LMNP et dans perso) n'a qu'une fiche ;
  // un bien lu qui n'est pas un bien de CET outil ne le contredit pas (ni « à vérifier », ni affiché) : le bien du dossier compte
  const biensIci = ((v && v.biens) || []).map((/** @type {any} */ b) => b.id);
  const bienLu = fi.bien && (!biensIci.length || biensIci.includes(fi.bien)) ? fi.bien : null;
  const bien = bienLu || f.bien || null;
  // relecture du 08/12 : « à vérifier » si la lecture est peu sûre, si le fichier a changé depuis (critère de aRelire), ou si le
  // bien lu contredit le dossier (même rejet que verdict, sauf un bien d'un autre outil : D45) ; une fiche classée par l'utilisateur est sûre
  const raisons = [];
  if (!parUtilisateur(fi) && !(Number(fi.confiance) >= SEUIL_CONFIANCE)) raisons.push('lecture peu sûre');
  // essai en production du 08/12 : dates à comparer comme instants (formats différents entre la base et la liste), comme aRelire
  const t1 = Date.parse(String(fi.modifie || '')), t2 = Date.parse(String(f.modifie || ''));
  if (isFinite(t1) && isFinite(t2) && t1 !== t2) raisons.push('fichier changé depuis la lecture');
  // D165 (point 1) : dossier commun = pas de bien, donc pas de contradiction ; dossier partagé par plusieurs biens : seul un bien
  // lu hors de ces biens le contredit
  const dossierCommun = (Array.isArray(f.partage) && f.partage.includes(bienLu)) || ((v && v.biens) || []).some((/** @type {any} */ b) => b.id === f.bien && b.commun);
  if (bienLu && f.bien && bienLu !== f.bien && !dossierCommun) raisons.push('bien lu différent du dossier');
  const biens = (v && v.biens) || [], docs = (v && v.docs && bien && v.docs[bien]) || [];
  const doc = docs.find((/** @type {any} */ x) => x.id === fi.type_doc);
  // 09/12 (D44, accord de Franck du 09/12 1 h 21) : lecture sûre mais aucune case du catalogue = « hors liste » (ticket, contrat,
  // relevé non attendu) : lue, jamais « à vérifier », jamais dans le total sûr (compté à part) ; une fiche classée par l'utilisateur reste « fiche »
  // D45 (relecture 2e agent) : fiche d'un autre outil dont la case n'existe pas ici = « hors liste » aussi (jamais dans le total sûr)
  const autreOutil = !!fi.bien && !bienLu;
  const horsListe = !raisons.length && !parUtilisateur(fi) && (!fi.type_doc || (autreOutil && !doc));
  return {
    ...base, etat: raisons.length ? 'à vérifier' : horsListe ? 'hors liste' : 'fiche', ...(raisons.length ? { a_verifier: raisons.join(', ') } : {}),
    fournisseur: fi.fournisseur || null,
    montant_centimes: fi.montant_centimes == null ? null : Number(fi.montant_centimes),
    mois: moisDe(fi), periode: fi.periode || null, date_piece: fi.date_piece || null,
    bien, bien_nom: (biens.find((/** @type {any} */ b) => b.id === bien) || {}).nom || bien,
    type_doc: fi.type_doc || null, type_nom: doc ? doc.nom : autreOutil ? null : fi.type_doc || null,
    confiance: fi.confiance == null ? null : Number(fi.confiance)
  };
}

/** Regroupe des lignes par clé : nombre, total lu (centimes), pièces sans montant. @param {any[]} lignes @param {(l: any) => string} cle */
function grouper(lignes, cle) {
  const m = new Map();
  for (const l of lignes) {
    const k = cle(l);
    const g = m.get(k) || { cle: k, nombre: 0, total_centimes: 0, sans_montant: 0, a_verifier_nombre: 0, a_verifier_centimes: 0, hors_liste_nombre: 0, hors_liste_centimes: 0 };
    g.nombre++;
    // relecture du 08/12 : un montant « à vérifier » n'entre jamais dans le total sûr, il est compté à part
    if (l.montant_centimes == null) g.sans_montant++;
    else if (l.etat === 'à vérifier') { g.a_verifier_nombre++; g.a_verifier_centimes += l.montant_centimes; }
    else if (l.etat === 'hors liste') { g.hors_liste_nombre++; g.hors_liste_centimes += l.montant_centimes; } // 09/12 (D44) : hors du total sûr
    else g.total_centimes += l.montant_centimes;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.nombre - a.nombre || a.cle.localeCompare(b.cle, 'fr'));
}

/** Filtres de l'écran appliqués aux lignes avec fiche (pur). @param {any[]} lignes @param {{ q?: string, bien?: string, mois?: string, type?: string }} f */
export function filtrer(lignes, { q = '', bien = '', mois = '', type = '' } = {}) {
  const mot = plat(q);
  return lignes.filter((l) => (l.etat === 'fiche' || l.etat === 'à vérifier' || l.etat === 'hors liste')
    && (!mot || plat(l.fournisseur).includes(mot) || plat(l.nom).includes(mot))
    && (!bien || l.bien === bien)
    && (!mois || (mois === 'sans' ? !l.mois : l.mois === mois || (mois.length === 4 && String(l.mois || '').startsWith(mois))))
    && (!type || l.type_doc === type));
}

/**
 * Recherche et comptage (op=pieces-recherche). @param {{ domaine?: string, an?: any, q?: string, bien?: string, mois?: string, type?: string }} p
 * @param {{ depot?: any, aujourdhui?: string }} [d]
 */
export async function recherchePieces(p = {}, { depot = depotSupabase(), aujourdhui } = {}) {
  const domaine = String(p.domaine || 'lmnp');
  if (!DOMAINES.includes(domaine)) return { erreur: 'outil inconnu : ' + domaine };
  const jour = aujourdhui || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const anEnCours = Number(jour.slice(0, 4));
  if (p.an != null && p.an !== '' && !/^\d{4}$/.test(String(p.an))) return { erreur: 'année refusée : ' + p.an };
  const an = Number(p.an) || anEnCours;
  if (an < 2000 || an > anEnCours + 1) return { erreur: 'année hors bornes : ' + p.an };
  const outils = DOMAINES.map((id) => ({ id, nom: nomOutil(id) })), bornes = { min: 2000, max: anEnCours + 1 };
  const v = await depot.etatLire(`pieces-liste:${domaine}:${an}`);
  if (!v || !Array.isArray(v.fichiers)) return { domaine, an, outils, bornes, incomplet: true, message: `Liste des fichiers ${nomOutil(domaine)} ${an} pas encore faite par le robot de nuit des fiches : rien à montrer pour l'instant.` };
  const fiches = await depot.lire([...new Set(v.fichiers.map((/** @type {any} */ f) => f.id).filter(Boolean))]);
  // essai en production du 08/12 : seulement les fichiers lisibles, une fois chacun (même périmètre que le taux des fiches)
  const vus = new Set(), lisibles = v.fichiers.filter((/** @type {any} */ f) => f && f.id && LISIBLE.test(String(f.nom || '')) && !vus.has(f.id) && vus.add(f.id));
  const toutes = lisibles.map((/** @type {any} */ f) => lignePiece(f, fiches.get(f.id), v));
  const compte = { suivis: toutes.length, fiche: 0, 'hors liste': 0, 'à vérifier': 0, 'sans fiche': 0, 'protégé': 0, illisible: 0 };
  for (const l of toutes) compte[/** @type {'fiche'} */ (l.etat)]++;
  const choisies = filtrer(toutes, p);
  const total = grouper(choisies, () => 'total')[0] || { nombre: 0, total_centimes: 0, sans_montant: 0, a_verifier_nombre: 0, a_verifier_centimes: 0, hors_liste_nombre: 0, hors_liste_centimes: 0 };
  const lues = toutes.filter((l) => l.etat === 'fiche' || l.etat === 'à vérifier' || l.etat === 'hors liste');
  return {
    domaine, an, outils, bornes, compte,
    // relecture du 08/12 : des fichiers pas encore lus = totaux incomplets (jamais présentés comme complets)
    incompletFichiers: compte['sans fiche'] + compte.illisible, // relecture : un scan illisible n'a pas de montant lu non plus
    filtres: { q: p.q || '', bien: p.bien || '', mois: p.mois || '', type: p.type || '' },
    choix: {
      biens: grouper(lues.filter((l) => l.bien), (l) => l.bien).map((g) => ({ id: g.cle, nom: (lues.find((l) => l.bien === g.cle) || {}).bien_nom || g.cle })),
      mois: [...new Set(lues.map((l) => l.mois).filter(Boolean))].sort(),
      types: grouper(lues.filter((l) => l.type_doc), (l) => l.type_doc).map((g) => ({ id: g.cle, nom: (lues.find((l) => l.type_doc === g.cle) || {}).type_nom || g.cle }))
    },
    total: { nombre: total.nombre, total_centimes: total.total_centimes, sans_montant: total.sans_montant, a_verifier_nombre: total.a_verifier_nombre, a_verifier_centimes: total.a_verifier_centimes, hors_liste_nombre: total.hors_liste_nombre, hors_liste_centimes: total.hors_liste_centimes },
    parFournisseur: grouper(choisies, (l) => l.fournisseur || '(émetteur non lu)').slice(0, 50),
    parMois: grouper(choisies, (l) => l.mois || 'sans mois').sort((a, b) => a.cle.localeCompare(b.cle)),
    parBien: grouper(choisies, (l) => l.bien_nom || '(bien non lu)'),
    lignes: choisies.sort((a, b) => String(b.mois || '').localeCompare(String(a.mois || '')) || String(a.fournisseur || '').localeCompare(String(b.fournisseur || ''), 'fr')).slice(0, MAX_LIGNES),
    coupe: choisies.length > MAX_LIGNES ? choisies.length - MAX_LIGNES : 0,
    sansFiche: toutes.filter((l) => l.etat === 'sans fiche' || l.etat === 'illisible').slice(0, 50),
    source: `Fiches lues sur les pièces par le robot de nuit (qg_pieces), liste des fichiers de son dernier passage. Montants = ceux lus sur la pièce ; « à vérifier » = lecture peu sûre (confiance sous ${SEUIL_CONFIANCE}) ; « hors liste » = lue sûrement mais sans case du catalogue, hors du total sûr.`
  };
}

/** identifiant de fichier accepté, et papier jamais ouvert ni nommé : locataire ou quarantaine ; mêmes règles pour les cases des locations (_compta_cases_locations.js) */
export const idPieceOk = (/** @type {any} */ id) => /^[A-Za-z0-9!_-]{1,80}$/.test(String(id));
export const pieceProtegee = (/** @type {any} */ l) => estLocataire(l) || /^quarantaine/.test(String(l.erreur || ''));

/** Lien OneDrive d'une pièce suivie (op=pieces-ouvrir) : seulement un fichier qui a une ligne dans qg_pieces. @param {any} at @param {string} id */
export async function lienPiece(at, id, { depot = depotSupabase(), fetch: f = fetch } = {}) {
  if (!idPieceOk(id)) return { erreur: 'identifiant refusé' };
  const l = (await depot.lire([id])).get(id);
  if (!l) return { erreur: 'pièce inconnue' };
  // relecture du 08/12 (SEC2) : jamais un papier de locataire (sa ligne existe, en quarantaine), ni un fichier en quarantaine
  if (pieceProtegee(l)) return { erreur: 'pièce protégée' };
  const r = await f(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(id)}?$select=webUrl`, { headers: { Authorization: 'Bearer ' + at } });
  if (!r.ok) return { erreur: 'OneDrive a répondu ' + r.status };
  const j = await r.json();
  return j && /^https:\/\//.test(String(j.webUrl || '')) ? { url: j.webUrl } : { erreur: 'lien OneDrive absent' };
}

/** Route de l'écran (GET seulement, session connectée ou robot en lecture : guard). @param {string} op @param {any} req @param {any} res @param {any} d */
export async function opPieces(op, req, res, { send, guard, jetonServeur, depot } = /** @type {any} */ ({})) {
  if (!guard(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'GET seulement' });
  const q = new URL(req.url, 'http://x').searchParams;
  try {
    if (op === 'pieces-ouvrir') {
      if (!/^[A-Za-z0-9!_-]{1,80}$/.test(String(q.get('id') || ''))) return send(res, 400, { error: 'identifiant refusé' });
      const at = await jetonServeur('Files.Read.All offline_access');
      if (!at) return send(res, 503, { error: 'onedrive', message: 'OneDrive ne répond pas, réessaie.' });
      const r = await lienPiece(at, String(q.get('id') || ''), depot ? { depot } : {});
      if (r.url) { res.statusCode = 302; res.setHeader('Location', r.url); return res.end(); }
      return send(res, 404, { error: 'introuvable', message: r.erreur });
    }
    const r = await recherchePieces({ domaine: q.get('domaine') || 'lmnp', an: q.get('an'), q: q.get('q') || '', bien: q.get('bien') || '', mois: q.get('mois') || '', type: q.get('type') || '' }, depot ? { depot } : {});
    return send(res, r.erreur ? 400 : 200, r);
  } catch (e) { console.warn(op, e && e.message); return send(res, 500, { error: 'serveur', message: 'Fiches des pièces illisibles : ' + String((e && e.message) || e).slice(0, 160) }); }
}
