// Taux de fiches des pièces (06/12/2026, exigence COL2 ; docs/MATRICE-EXIGENCES.md). Chaque nuit, après le robot des fiches
// (.github/workflows/pieces.yml, op=pieces-taux), pour chacun des 4 outils (LMNP, FCI, Chelsy, perso) : parmi les fichiers
// lisibles suivis (PDF, images : LISIBLE de api/_pieces.js), combien ont une fiche d'identité dans qg_pieces.
// - fichier illisible (scan sans texte ni OCR : « illisible ») : compté À PART, avec sa raison ;
// - fichier sans fiche (jamais lu, lecture en cours ou en échec passager, QUARANTAINE : trop gros, trop long, papier de
//   locataire) : listé, avec sa raison ; une quarantaine n'est jamais retirée du compte (elle n'a pas de fiche) ;
// - jusqu'au 30/06, l'année précédente est mesurée avec l'année en cours (ses papiers arrivent encore) ;
// - 07/12 (point 1, accord de Franck) : papier de locataire (SEC2 : jamais lu ni envoyé à une IA, api/_locataires.js) compté À
//   PART comme « protégé » (avant : « sans fiche », 100 % impossible par construction) ;
// - taux = avec fiche / (lisibles - illisibles - protégés), arrondi vers le BAS (99,95 % n'est jamais 100 %) ; aucun fichier = null.
// Mesure gardée dans qg_etat « pieces-taux:<outil> » ; lue par etat_lmnp et etat_gestion (lireTaux, api/_outils_notes.js).
// Sous 100 %, pas mesuré, mesure trop vieille ou illisible = alerte, jamais un vert inventé. Ne modifie pas api/_pieces.js.

import { LISIBLE, SOURCES, depotSupabase, CLE_FACTURE } from './_pieces.js';
import { porteEcriture } from './_porte.js';
import { CLE_CONTROLE } from './_facture_controle.js';
import { valeurEtat } from './_etat.js';
import { estLocataire } from './_locataires.js';
import { IDS_SOCIETES } from './_config.js';
import { suspendu } from './_departs_robots.js';

export const DOMAINES = ['lmnp', ...IDS_SOCIETES, 'perso']; // 07/12 (T13) : config/gestion.json
export const MAX_LISTE = 50; // fichiers listés au plus (le nombre exact est toujours dit)
export const VIEILLE_MS = 36 * 3600e3; // mesure de plus de 36 h : le robot de nuit n'est pas passé
const ILLISIBLE = /^illisible/; // 06/12 (relecture) : une quarantaine compte comme « sans fiche », pas à part
// 08/12 (point 1, relecture) : « illisible » qui attend encore le robot GitHub (voie lente) = « sans fiche », jamais un faux vert
const ATTEND_LENT = /\(lecture lente|^illisible : trop gros/;
export const cleTaux = (/** @type {string} */ domaine) => `pieces-taux:${domaine}`;

/**
 * Taux d'un outil (pur). fichiers : fichiers suivis { id, nom, dossier } ; fiches : Map id → ligne de qg_pieces.
 * @param {any[]} fichiers @param {Map<string, any>} fiches
 */
export function tauxFiches(fichiers, fiches) {
  const vus = new Set(), sansFiche = [], illisibles = [], proteges = [];
  let avec = 0;
  for (const f of fichiers || []) {
    if (!f || !f.id || vus.has(f.id) || !LISIBLE.test(String(f.nom || ''))) continue;
    vus.add(f.id);
    const fiche = fiches.get(f.id), ligne = { nom: f.nom, dossier: f.dossier || '' };
    if (estLocataire(f) && !(fiche && !fiche.erreur)) proteges.push({ ...ligne, raison: 'papier de locataire : jamais lu par une IA (SEC2)' });
    else if (!fiche) sansFiche.push({ ...ligne, raison: 'jamais lu' });
    else if (!fiche.erreur) avec++;
    else if (ILLISIBLE.test(String(fiche.erreur)) && !ATTEND_LENT.test(String(fiche.erreur))) illisibles.push({ ...ligne, raison: String(fiche.erreur) });
    else sansFiche.push({ ...ligne, raison: String(fiche.erreur) });
  }
  const comptes = vus.size - illisibles.length - proteges.length;
  const parNom = (a, b) => String(a.nom).localeCompare(String(b.nom));
  return {
    lisibles: vus.size, avec_fiche: avec, sans_fiche: sansFiche.length, illisibles: illisibles.length, proteges: proteges.length,
    taux: comptes > 0 ? Math.floor((avec * 1000) / comptes) / 10 : null,
    sans_fiche_liste: sansFiche.sort(parNom), illisibles_liste: illisibles.sort(parNom), proteges_liste: proteges.sort(parNom)
  };
}

/** Alerte d'un taux (pur) : null seulement à 100 %. @param {{ taux: number | null, sans_fiche: number }} r */
export function alerteTaux(r) {
  if (r.taux === null) return 'aucun fichier lisible trouvé : mesure impossible (dossiers à vérifier)';
  if (r.taux < 100) return `${r.sans_fiche} fichier${r.sans_fiche > 1 ? 's' : ''} lisible${r.sans_fiche > 1 ? 's' : ''} sans fiche (taux ${String(r.taux).replace('.', ',')} %) : liste dans sans_fiche_liste`;
  return null;
}

/** Années mesurées : celle demandée, sinon l'année en cours, plus l'année précédente jusqu'au 30/06 inclus. @param {any} an @param {string} jour AAAA-MM-JJ */
export function anneesMesurees(an, jour) {
  if (Number(an)) return [Number(an)];
  const y = Number(jour.slice(0, 4));
  return jour.slice(5) <= '06-30' ? [y - 1, y] : [y];
}

/**
 * Mesure de nuit d'un outil (op=pieces-taux) : fichiers suivis (liste gardée 30 min par le robot des fiches, sinon relue dans
 * OneDrive), fiches lues dans qg_pieces, résultat gardé dans qg_etat. Base ou OneDrive illisible = erreur levée (robot rouge).
 * @param {any} at @param {{ domaine?: string, an?: any, depot?: any, source?: (at: any, an: number) => Promise<any[]>, maintenant?: () => string }} [o]
 */
export async function mesurerDomaine(at, { domaine = 'lmnp', an, depot = depotSupabase(), source, maintenant = () => new Date().toISOString() } = {}) {
  if (!DOMAINES.includes(domaine)) throw new Error('outil inconnu : ' + domaine);
  const quand = maintenant(), jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(quand));
  const annees = anneesMesurees(an, jour);
  const fichiers = [];
  for (const a of annees) {
    let l = null;
    if (!source && depot.listeLire) { const v = await depot.listeLire(`pieces-liste:${domaine}:${a}`).catch(() => null); if (v && Array.isArray(v.fichiers)) l = v.fichiers; }
    fichiers.push(...(l || await (source || SOURCES[domaine])(at, a)));
  }
  const fiches = await depot.lire([...new Set(fichiers.map((f) => f.id).filter(Boolean))]);
  const r = tauxFiches(fichiers, fiches);
  const mesure = { ...r, sans_fiche_liste: r.sans_fiche_liste.slice(0, MAX_LISTE), illisibles_liste: r.illisibles_liste.slice(0, MAX_LISTE), proteges_liste: r.proteges_liste.slice(0, MAX_LISTE), an: annees[annees.length - 1], annees, mesure_le: quand };
  await depot.etatEcrire(cleTaux(domaine), mesure);
  return { domaine, ok: r.taux === 100, alerte: alerteTaux(r), ...mesure };
}

/**
 * Taux lu pour etat_lmnp et etat_gestion. Jamais d'exception : base illisible, pas mesuré ou trop vieux = alerte.
 * Outil sans fiches suivies (participations) → null.
 * @param {string} domaine @param {{ lire?: (k: string) => Promise<any>, maintenant?: () => number, suspendus?: import('./_departs_robots.js').Suspension }} [o]
 */
export async function lireTaux(domaine, { lire, maintenant = Date.now, suspendus } = {}) {
  if (!DOMAINES.includes(domaine)) return null;
  const vide = { taux: null, sans_fiche_liste: [], illisibles_liste: [] };
  let v;
  try { v = valeurEtat(await (lire || (await import('./_souvenirs.js')).etatLire)(cleTaux(domaine))); }
  catch (e) { return { ...vide, alerte: `taux des fiches illisible (${String((e && e.message) || e).slice(0, 120)})` }; }
  if (!v) return { ...vide, alerte: 'taux des fiches pas encore mesuré par le robot de nuit (pieces.yml)' };
  const { _maj, ...m } = v;
  const age = maintenant() - Date.parse(String(m.mesure_le || _maj || ''));
  const arret = suspendu('pieces.yml', Number.isFinite(age) ? maintenant() - age : null, maintenant(), suspendus);
  const alertes = [alerteTaux({ taux: m.taux ?? null, sans_fiche: Number(m.sans_fiche) || 0 }), !(age <= VIEILLE_MS) ? `mesure de plus de 36 h : le robot de nuit des fiches ${arret ? 'est ' + arret : 'n’est pas passé'}` : null].filter(Boolean);
  return { ...m, alerte: alertes.length ? alertes.join(' ; ') : null };
}

// ---------- 08/12 (n° 2 de Franck, accord du 08/12 12 h 43) : fiche d'un fichier (outil fiche_fichier) ----------
// Fiche d'identité gardée (qg_pieces) + facture électronique (qg_etat facture:<id>) + contrôle de facture (qg_etat controle:<id>).
// Lecture seule : prouve qu'un fichier a été lu (ex. fichier TEST Tiime) ; rien n'est écrit ni relancé.

const platNom = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const MAX_FICHES = 10;
// montants gardés en centimes (fiche et facture électronique, api/_facturx.js) : montrés en euros
const euros = (c) => (c == null || !Number.isFinite(Number(c)) ? null : (Number(c) / 100).toFixed(2).replace('.', ',') + ' €');
const avecEuros = (f) => ({ ...f, ...Object.fromEntries(['ht', 'tva', 'ttc'].filter((k) => f[k] != null).map((k) => [k, euros(f[k])])) });

/** Fiche gardée d'un fichier, cherchée par identifiant OneDrive ou par morceau de nom (10 au plus).
 * @param {{ id?: string, nom?: string }} a @param {any} depot */
export async function ficheDuFichier(a, depot = depotSupabase()) {
  const id = String((a && a.id) || '').trim(), nom = platNom(a && a.nom);
  if (!id && nom.length < 3) return { erreur: 'donner id (identifiant OneDrive) ou nom (3 lettres au moins)' };
  let lignes;
  if (id) lignes = [...(await depot.lire([id])).values()];
  else {
    const tous = (await depot.toutes()).filter((f) => platNom(f.nom).includes(nom));
    lignes = tous.length ? [...(await depot.lire(tous.slice(0, MAX_FICHES).map((f) => f.id))).values()] : [];
    if (tous.length > MAX_FICHES) lignes.push({ _reste: tous.length - MAX_FICHES });
  }
  const reste = lignes.find((l) => l._reste);
  const fiches = await Promise.all(lignes.filter((l) => !l._reste).map(async (l) => {
    // panne de la base = dite (« non lu »), jamais montrée comme une absence (rien n'est deviné)
    const lire = (c) => depot.etatLire(c).then((v) => ({ v }), (e) => ({ erreur: 'non lu : ' + String((e && e.message) || e).slice(0, 120) }));
    const [fa, co] = await Promise.all([lire(CLE_FACTURE + l.id), lire(CLE_CONTROLE + l.id)]);
    const facture = fa.erreur ? fa.erreur : fa.v ? avecEuros(fa.v) : null;
    const controle = co.erreur ? co.erreur : co.v ? { client: co.v.client || null, alertes: co.v.alertes || [], infos: co.v.infos || [] } : null;
    return {
      id: l.id, nom: l.nom, dossier: l.dossier || null, modifie: l.modifie || null, date_piece: l.date_piece || null, lu_le: l.lu_le || null, source: l.source || null,
      fournisseur: l.fournisseur || null, type_doc: l.type_doc || null, periode: l.periode || null,
      montant: euros(l.montant_centimes),
      bien: l.bien || null, confiance: l.confiance ?? null, erreur: l.erreur || null,
      ...(facture ? { facture } : {}), ...(controle ? { controle } : {})
    };
  }));
  return { trouve: fiches.length, fiches, ...(reste ? { autres_non_montres: reste._reste } : {}), ...(fiches.length ? {} : { message: 'aucune fiche gardée pour ce fichier : pas encore lu par le robot des fiches' }) };
}

// 08/12 (n° 2, accord de Franck 13 h 50 : « supprime les 3 fichiers TEST et leurs fiches ») : retire la fiche d'un fichier
// SUPPRIMÉ de OneDrive (404 vérifié pour chaque identifiant), avec sa facture et son contrôle ; un fichier encore présent est
// refusé. Le registre des empreintes est gardé (historique de conservation, CON1). 10 identifiants au plus par appel.
/** @param {any} at @param {string[]} ids @param {{ depot?: any, existe?: (id: string) => Promise<boolean> }} [o] */
export async function retirerFichesSupprimees(at, ids, { depot = depotSupabase(), existe } = {}) {
  await porteEcriture(); // SEC1 : écriture seulement avec une sauvegarde de moins de 26 h
  // présence lue chez OneDrive : 404 = supprimé ; toute autre réponse que 200 = erreur (rien retiré, jamais deviné)
  const voir = existe || (async (id) => {
    const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(id)}?$select=id`, { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 404) return false;
    if (r.ok) return true;
    throw new Error('OneDrive a répondu ' + r.status);
  });
  const liste = [...new Set((ids || []).map((x) => String(x).trim()).filter(Boolean))];
  if (!liste.length || liste.length > 10) return { erreur: 'donner 1 à 10 identifiants OneDrive' };
  const retires = [], refuses = [];
  // une panne en cours de route est dite, avec ce qui a déjà été retiré (jamais un 500 muet)
  for (const id of liste) {
    try {
      if (await voir(id)) { refuses.push({ id, raison: 'fichier encore dans OneDrive : rien retiré' }); continue; }
      const avant = (await depot.lire([id])).get(id);
      const n = await depot.retirer(id); // nombre de lignes effacées LU dans la réponse de la base
      if (!n || !n.fiches) { refuses.push({ id, raison: avant ? 'fiche non effacée par la base' : 'aucune fiche gardée', ...(n && n.etats ? { facture_controle_effaces: n.etats } : {}) }); continue; }
      retires.push({ id, nom: (avant && avant.nom) || null, facture_controle_effaces: n.etats });
    } catch (e) { refuses.push({ id, raison: 'erreur : ' + String((e && e.message) || e).slice(0, 120) }); }
  }
  return { retires, refuses };
}
