// Fiches des pièces lues par Claude dans l'appli Claude (08/12/2026, ordre de Franck « corrige définitivement », n° 1 de sa liste,
// exigence COL2). Le robot des fiches (api/_pieces.js) dépend d'une IA payée à part (Gemini gratuit saturé, clé Claude API sans
// crédit). Ici, Claude (abonnement de Franck) lit lui-même chaque pièce avec lire_piece_jointe, puis écrit la fiche par
// noter_fiche_lue : même table qg_pieces, même format, même contrôle des champs (ficheDepuisIA), source « contenu » (seules
// sources admises par la base : contenu, nom et celle de l'utilisateur).
// Rien n'est deviné : la fiche n'est acceptée que si la pièce a VRAIMENT été lue (empreinte SHA-256 rendue par lire_piece_jointe,
// connue sous le nom du fichier : raisonEmpreinte de _verite.js) ; un montant contredit par le texte du PDF est refusé ;
// un champ non lu = null ; une lecture peu sûre garde une confiance basse (l'écran la montre « à vérifier »).
// Jamais : un papier de locataire (SEC2), une fiche classée à la main par l'utilisateur, un fichier hors de la liste suivie.
import { depotSupabase, ficheDepuisIA, dateDePiece, SEUIL_CONFIANCE, LISIBLE, TABLE, fichiersSuivis } from './_pieces.js';
import { lignePiece } from './_compta_pieces.js';
import { DOMAINES } from './_pieces_taux.js';
import { estLocataire } from './_locataires.js';
import { clePiece, raisonEmpreinte } from './_verite.js';
import { porteEcriture } from './_porte.js';

export const MAX_A_LIRE = 40; // fichiers rendus par appel (le nombre total est toujours dit)
export const CLE_LU_PAR_CLAUDE = 'fiche_claude:'; // trace dans qg_etat : qui a lu, quand, avec quelle preuve
const anDe = (an) => Number(an) || Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()).slice(0, 4));
export const parUtilisateur = (fi) => !!fi && !!fi.source && !['contenu', 'nom'].includes(fi.source);

export async function listeSuivie(domaine, an, depot) {
  if (!DOMAINES.includes(domaine)) return { erreur: 'outil inconnu : ' + domaine };
  const v = await depot.etatLire(`pieces-liste:${domaine}:${an}`);
  if (!v || !Array.isArray(v.fichiers)) return { erreur: `liste des fichiers ${domaine} ${an} pas encore faite par le robot de nuit` };
  return { v };
}

/** liste des fichiers suivis faite à la demande (sans IA) quand le robot de nuit ne l'a pas encore faite : outil ou année pas encore suivis @param {string} domaine @param {number} an @param {any} depot */
async function faireListe(domaine, an, depot) {
  const at = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
  if (!at) throw new Error('OneDrive ne répond pas : liste des fichiers pas faite, réessaie');
  await fichiersSuivis(at, { domaine, an, depot });
}

/**
 * Pièces à lire (outil pieces_a_lire, lecture seule) : fichiers lisibles sans fiche ou « à vérifier » de l'écran /pieces.
 * Chaque fichier vient avec son chemin OneDrive (pour lire_piece_jointe) et les cases possibles de son bien.
 * @param {{ domaine?: string, an?: any, etat?: string, depuis?: number }} a @param {any} [depot] @param {typeof faireListe} [faire]
 */
export async function piecesALire(a = {}, depot = depotSupabase(), faire = faireListe) {
  const domaine = String(a.domaine || 'lmnp'), an = anDe(a.an);
  let l = await listeSuivie(domaine, an, depot);
  if (l.erreur && DOMAINES.includes(domaine) && Number.isInteger(an) && an >= 2015 && an <= 2100) { await faire(domaine, an, depot); l = await listeSuivie(domaine, an, depot); }
  if (l.erreur) return { erreur: l.erreur };
  const v = l.v, vus = new Set();
  const lisibles = v.fichiers.filter((f) => f && f.id && LISIBLE.test(String(f.nom || '')) && !vus.has(f.id) && vus.add(f.id));
  const fiches = await depot.lire(lisibles.map((f) => f.id));
  const voulu = a.etat === 'sans fiche' || a.etat === 'à vérifier' ? a.etat : null;
  const lignes = lisibles.map((f) => ({ f, l: /** @type {any} */ (lignePiece(f, fiches.get(f.id), v)) }))
    .filter((x) => (x.l.etat === 'sans fiche' || x.l.etat === 'à vérifier' || x.l.etat === 'illisible') && (!voulu || x.l.etat === voulu));
  const depuis = Math.max(0, Number(a.depuis) || 0);
  return {
    domaine, an, total: lignes.length, depuis, rendus: Math.min(MAX_A_LIRE, Math.max(0, lignes.length - depuis)),
    consigne: `Pour chaque fichier : lire_piece_jointe (fichier = chemin), puis noter_fiche_lue avec l'empreinte rendue et SEULEMENT ce qui est écrit sur la pièce (champ non lu = null ; type_doc parmi « cases » ; confiance sous ${SEUIL_CONFIANCE} si un doute). Jamais un papier de locataire.`,
    biens: v.biens || [],
    fichiers: lignes.slice(depuis, depuis + MAX_A_LIRE).map(({ f, l: x }) => ({
      id: f.id, nom: f.nom, chemin: [f.dossier, f.nom].filter(Boolean).join('/'), bien_du_dossier: f.bien || null,
      etat: x.etat, raison: x.raison || x.a_verifier || null,
      cases: ((v.docs && v.docs[f.bien]) || []).map((d) => ({ id: d.id, nom: d.nom, freq: d.freq }))
    }))
  };
}

/**
 * Fiche écrite après lecture par Claude (outil noter_fiche_lue). Refus clair au lieu d'une fiche douteuse.
 * @param {{ domaine?: string, an?: any, id: string, empreinte?: string, illisible?: string, type_doc?: any, periode?: any, montant?: any, fournisseur?: any, bien?: any, confiance?: any, preuve?: string }} a
 * @param {{ depot?: any, etat?: { etatLire: (k: string) => Promise<any> }, porte?: () => Promise<any>, maintenant?: () => string }} [o]
 */
export async function noterFicheLue(a, { depot = depotSupabase(), etat, porte = porteEcriture, maintenant = () => new Date().toISOString() } = {}) {
  const domaine = String((a && a.domaine) || 'lmnp'), an = anDe(a && a.an), id = String((a && a.id) || '');
  if (!id) return { erreur: 'id manquant' };
  if (String((a && a.preuve) || '').trim().length < 10) return { erreur: 'preuve manquante : recopie les mots de la pièce qui donnent la case et la période' };
  const l = await listeSuivie(domaine, an, depot);
  if (l.erreur) return { erreur: l.erreur };
  const v = l.v, f = v.fichiers.find((x) => x && x.id === id);
  if (!f) return { erreur: `fichier hors de la liste suivie ${domaine} ${an}` };
  if (!LISIBLE.test(String(f.nom || ''))) return { erreur: 'format non suivi' };
  if (estLocataire(f)) return { erreur: 'papier de locataire : jamais lu ni fiché (SEC2)' };
  const avant = (await depot.lire([id])).get(id);
  if (parUtilisateur(avant)) return { erreur: 'fiche classée à la main par l’utilisateur : jamais remplacée' };
  // 09/12 (D50) : pièce vraiment illisible (ni texte ni image exploitable) ou pas une pièce comptable (logo, pièce d'identité,
  // capture sans date ni montant, facture d'un tiers) : notée « illisible : raison », comptée à part comme les scans illisibles
  // (lignePiece, tauxFiches), jamais dans le total sûr ; relue par le robot seulement si le fichier change (aRelire)
  // la pièce doit avoir été lue par lire_piece_jointe, sous ce nom (empreinte gardée dans qg_etat « piece_lue:<sha256> »)
  const lireEtat = etat ? etat.etatLire.bind(etat) : (await import('./_souvenirs.js')).etatLire;
  const emp = String(a.empreinte || '').trim().toLowerCase();
  const piece = /^[0-9a-f]{64}$/.test(emp) ? await lireEtat(clePiece(emp)) : null;
  const refus = raisonEmpreinte(piece, emp, f.nom);
  if (a.illisible != null && a.illisible !== '') {
    // relecture D50 (GRAVE) : sans empreinte de CE fichier, « illisible » seulement si la lecture a déjà échoué (fiche en erreur) ;
    // une fiche sûre n'est jamais remplacée par « illisible » ; une fiche qui attend la voie lente (trop gros, lecture lente) non plus
    const errAvant = String((avant && avant.erreur) || '');
    const deCeFichier = !refus && piece && piece.fichiers && typeof piece.fichiers === 'object' && Object.prototype.hasOwnProperty.call(piece.fichiers, id);
    if (!deCeFichier && !errAvant) return { erreur: 'illisible refusé : lis d’abord la pièce avec lire_piece_jointe (empreinte de ce fichier), ou attends l’échec de lecture du robot' };
    if (/\(lecture lente|trop gros/.test(errAvant)) return { erreur: 'fichier qui attend la lecture lente ou trop gros : pas « illisible », il sera relu' };
    if (avant && !errAvant && Number(avant.confiance) >= SEUIL_CONFIANCE) return { erreur: 'fiche sûre déjà écrite : jamais remplacée par « illisible »' };
    return noterIllisible(f, id, String(a.illisible), String(a.preuve), { depot, porte, maintenant, v });
  }
  if (refus) return { erreur: refus };
  // relecture du 08/12 (GRAVE 2) : l'empreinte doit venir de CE fichier OneDrive (même id), pas d'un homonyme ; même version (MOYEN 3)
  const lusId = piece && piece.fichiers && typeof piece.fichiers === 'object' ? piece.fichiers : {};
  if (!Object.prototype.hasOwnProperty.call(lusId, id)) return { erreur: 'cette empreinte ne vient pas de ce fichier OneDrive : lis-le avec lire_piece_jointe (chemin de pieces_a_lire)' };
  const tLu = Date.parse(String(lusId[id] || '')), tListe = Date.parse(String(f.modifie || ''));
  if (isFinite(tLu) && isFinite(tListe) && tLu !== tListe) return { erreur: 'fichier changé depuis la liste du robot : liste à rafraîchir, fiche non écrite' };
  const docs = (v.docs && v.docs[f.bien]) || [], biens = v.biens || [];
  if (a.type_doc != null && a.type_doc !== '' && !docs.some((d) => d.id === String(a.type_doc))) return { erreur: `case inconnue pour ce bien : ${a.type_doc} (voir « cases » de pieces_a_lire)` };
  if (a.bien != null && a.bien !== '' && !biens.some((b) => b.id === String(a.bien))) return { erreur: `bien inconnu : ${a.bien}` };
  const fiche = ficheDepuisIA({ type_doc: a.type_doc, periode: a.periode, montant: a.montant, fournisseur: a.fournisseur, bien: a.bien, confiance: a.confiance }, { docs, biens, bienSource: f.bien || null });
  if (a.periode != null && a.periode !== '' && !fiche.periode) return { erreur: `période illisible : ${a.periode} (AAAA-MM, AAAA-Qn ou AAAA)` };
  // PDF à texte : le montant noté doit figurer dans le texte de la pièce (un scan lu à l'œil n'a pas de texte à comparer)
  if (fiche.montant_centimes != null && piece && piece.texte === true && Array.isArray(piece.montants) && piece.montants.length
    && !piece.montants.includes(Math.abs(fiche.montant_centimes))) return { erreur: `montant ${fiche.montant_centimes / 100} € absent du texte de la pièce : relis-la` };
  // relecture du 08/12 (MOYEN 4) : sans période pour un document périodique, la fiche n'est jamais « sûre » ; 09/12 (D44) : sans case,
  // la confiance lue est gardée et l'écran la montre « hors liste » (lignePiece), jamais « fiche » ni dans le total sûr
  const docChoisi = docs.find((d) => d.id === fiche.type_doc);
  if (fiche.type_doc && !fiche.periode && !(docChoisi && ['unique', 'cumul'].includes(docChoisi.freq))) fiche.confiance = Math.min(fiche.confiance, Math.round((SEUIL_CONFIANCE - 0.1) * 100) / 100);
  // relecture du 08/12 (MINEUR 5) : relue juste avant d'écrire : une fiche classée à la main entre-temps n'est jamais écrasée
  if (parUtilisateur((await depot.lire([id])).get(id))) return { erreur: 'fiche classée à la main par l’utilisateur : jamais remplacée' };
  const ligne = { id: f.id, nom: f.nom, dossier: f.dossier || null, modifie: f.modifie || null, source: 'contenu', lu_le: maintenant(), date_piece: dateDePiece(f.nom), ...fiche, erreur: null };
  await porte();
  await depot.ecrire([ligne]);
  const relue = (await depot.lire([id])).get(id);
  // 09/12 : dates comparées comme instants (la base rend « +00:00 » là où l'écriture envoie « Z » : fiche écrite mais dite non relue)
  if (!relue || relue.erreur || Date.parse(String(relue.lu_le)) !== Date.parse(ligne.lu_le)) return { erreur: `fiche non relue après écriture dans ${TABLE} : réessaie` };
  try { await depot.etatEcrire(CLE_LU_PAR_CLAUDE + id, { le: ligne.lu_le, empreinte: emp, preuve: String(a.preuve).slice(0, 300), par: 'Claude (lire_piece_jointe)' }); } catch { /* trace seulement */ }
  const ecran = /** @type {any} */ (lignePiece(f, relue, v));
  return { ok: true, id, etat_ecran: ecran.etat, ...(ecran.a_verifier ? { a_verifier: ecran.a_verifier } : {}), fiche: { type_doc: relue.type_doc, periode: relue.periode, montant_centimes: relue.montant_centimes, fournisseur: relue.fournisseur, bien: relue.bien, confiance: relue.confiance } };
}

/** 09/12 (D50) : « illisible » ou « pas une pièce comptable », avec sa raison ; aucun champ lu n'est écrit. */
async function noterIllisible(f, id, raison, preuve, { depot, porte, maintenant, v }) {
  const r = raison.replace(/\s+/g, ' ').trim();
  if (r.length < 10) return { erreur: 'raison de « illisible » trop courte : dis pourquoi (ex. « pas une pièce comptable : logo »)' };
  if (/trop gros|texte vide|lecture lente/i.test(r)) return { erreur: 'fichier trop gros ou texte vide : pas « illisible », il doit être relu (PDF jusqu’à 40 Mo, robot GitHub)' };
  const ligne = { id: f.id, nom: f.nom, dossier: f.dossier || null, modifie: f.modifie || null, source: 'contenu', lu_le: maintenant(), date_piece: dateDePiece(f.nom),
    type_doc: null, periode: null, montant_centimes: null, fournisseur: null, bien: null, confiance: 0, erreur: ('illisible : ' + r).slice(0, 200) };
  if (parUtilisateur((await depot.lire([id])).get(id))) return { erreur: 'fiche classée à la main par l’utilisateur : jamais remplacée' };
  await porte();
  await depot.ecrire([ligne]);
  const relue = (await depot.lire([id])).get(id);
  if (!relue || relue.erreur !== ligne.erreur) return { erreur: `fiche non relue après écriture dans ${TABLE} : réessaie` };
  try { await depot.etatEcrire(CLE_LU_PAR_CLAUDE + id, { le: ligne.lu_le, illisible: r, preuve: preuve.slice(0, 300), par: 'Claude' }); } catch { /* trace seulement */ }
  const ecran = /** @type {any} */ (lignePiece(f, relue, v));
  return { ok: true, id, etat_ecran: ecran.etat, raison: ecran.raison || ligne.erreur };
}

/**
 * Lot 13 (base des pièces) : mêmes contrôles que noter_fiche_lue avant d'écrire quoi que ce soit sur un fichier : fichier de la
 * liste suivie, format lisible, jamais un papier de locataire, jamais une fiche classée à la main, empreinte d'une lecture
 * réussie de CE fichier (même id OneDrive, même version). Rend { f, v, piece, emp } ou { erreur }.
 * @param {{ domaine?: string, an?: any, id?: string, empreinte?: string }} a @param {{ depot: any, lireEtat: (k: string) => Promise<any> }} o
 */
export async function controlerLecture(a, { depot, lireEtat }) {
  const domaine = String((a && a.domaine) || 'lmnp'), an = anDe(a && a.an), id = String((a && a.id) || '');
  if (!id) return { erreur: 'id manquant' };
  const l = await listeSuivie(domaine, an, depot);
  if (l.erreur) return { erreur: l.erreur };
  const v = l.v, f = v.fichiers.find((/** @type {any} */ x) => x && x.id === id);
  if (!f) return { erreur: `fichier hors de la liste suivie ${domaine} ${an}` };
  if (!LISIBLE.test(String(f.nom || ''))) return { erreur: 'format non suivi' };
  if (estLocataire(f)) return { erreur: 'papier de locataire : jamais lu ni fiché (SEC2)' };
  if (parUtilisateur((await depot.lire([id])).get(id))) return { erreur: 'fiche classée à la main par l’utilisateur : jamais remplacée, aucune ligne écrite' };
  const emp = String((a && a.empreinte) || '').trim().toLowerCase();
  const piece = /^[0-9a-f]{64}$/.test(emp) ? await lireEtat(clePiece(emp)) : null;
  const refus = raisonEmpreinte(piece, emp, f.nom);
  if (refus) return { erreur: refus };
  const lusId = piece && piece.fichiers && typeof piece.fichiers === 'object' ? piece.fichiers : {};
  if (!Object.prototype.hasOwnProperty.call(lusId, id)) return { erreur: 'cette empreinte ne vient pas de ce fichier OneDrive : lis-le avec lire_piece_jointe (chemin de pieces_a_lire)' };
  const tLu = Date.parse(String(lusId[id] || '')), tListe = Date.parse(String(f.modifie || ''));
  if (isFinite(tLu) && isFinite(tListe) && tLu !== tListe) return { erreur: 'fichier changé depuis la liste du robot : liste à rafraîchir, rien écrit' };
  return { domaine, an, id, f, v, piece, emp };
}
