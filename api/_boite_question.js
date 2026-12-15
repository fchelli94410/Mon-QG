// Question « c'est quoi ? » de la boîte d'arrivée de FCI, Chelsy et perso (06/12/2026, exigence COL4 ; docs/MATRICE-EXIGENCES.md).
// Chaque nuit (api/_garde.js, papiers), un fichier « à classer » depuis plus de 7 jours (ou sans date lisible : jamais « récent »)
// devient une question Oui / Non dans la liste des questions (guichet du cœur ; Claude y répond avec repondre_question).
// - Paquet (une question pour plusieurs fichiers) seulement s'il est HOMOGÈNE : même groupe, même fournisseur (normFournisseur)
//   ET même type_doc, chaque fiche sûre à CONFIANCE_PAQUET au moins ; 5 fichiers au plus par paquet, tous nommés dans la
//   question. Sinon (fiche absente, peu sûre, sans fournisseur) : une question par fichier.
// - Fiche qui propose un document du groupe : « c'est « <document> » ? » Oui = chaque fichier rangé comme ce document
//   (deciderGestion) ; Non = refus retenu et question suivante (07/12, point 2 : voir MAX_PROPOSITIONS plus bas).
// - Sans proposition : « c'est un papier pour la compta ? » Oui = nouveau papier à suivre (« suivre », case à ajouter) ;
//   Non = pas pour la compta (« ignore »).
// - La règle du fournisseur (les suivants rangés seuls, _boite_arrivee.js) n'est retenue que pour une question homogène
//   (action.regle) : une réponse sur un fichier à fiche douteuse ne s'applique jamais aux autres papiers du fournisseur.
// Clé : paquet homogène = société, groupe, fournisseur et type (+ n° de lot au-delà de 5 fichiers) ; une nouvelle pièce du même
// fournisseur et type s'ajoute à la question encore ouverte (ajouter). Fichier seul = sa clé à lui. Jamais posée deux fois.
// Réponse (action « boite_quoi », api/_coeur/index.js) : sans OneDrive, décisions illisibles ou écriture refusée = erreur (la
// question reste ouverte). Un fichier déjà tranché entre-temps n'est jamais réécrit. Le LMNP a son propre écran (« C'est quel document ? »).

import { normFournisseur } from './_boite_arrivee.js';
import { relancerTemps } from './_papiers_demandes.js';
import { LISIBLE } from './_pieces.js';
import { GESTION } from './_config.js'; // 07/12 (point 2) : fichier qui aura une fiche du contenu // 07/12 (4e relecture) : « temps dépassé » jamais avalé

// 07/12 (point 2) : sociétés à question lues dans config/gestion.json (« questionBoite »: true), jamais écrites dans le code
export const SOCIETES_BOITE = Object.values(/** @type {Record<string, any>} */ (GESTION.societes || {})).filter((s) => s && s.questionBoite === true).map((s) => String(s.id));
export const AGE_MIN_JOURS = 7;
export const MAX_PAR_SOCIETE = 5; // questions au plus par société et par nuit (la file en montre une à la fois)
export const CONFIANCE_PAQUET = 0.7; // fiche assez sûre pour regrouper des fichiers dans une même question
export const MAX_PAQUET = 5; // fichiers au plus dans une question (tous nommés)
const court = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const jjmm = (t) => new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' });
const hash = (s) => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };

// 07/12 (point 2, COL4) : chaîne de questions Oui / Non, jamais sans fin. Propositions lues (jamais devinées) : 1) la case que
// la fiche du contenu propose (toutes les cases de la société, « groupe|doc » pour un autre groupe), 2) la case dont les mots
// reconnaissent le nom du sous-dossier où le fichier est rangé. 2 propositions au plus ; « Non » à une proposition = retenu
// (qg_etat « boite-non:<société>:<id> ») et la suivante est posée tout de suite ; plus de proposition = « c'est un papier pour la
// compta ? » (Oui = à suivre, Non = pas pour la compta). Chaque réponse donne un statut ou la question suivante : jamais « Claude te
// demandera ». Un fichier déjà dans une question ouverte n'est jamais mis dans une autre (0 doublon).
export const MAX_PROPOSITIONS = 2;
const cleDe = (c) => `${c.groupe}|${c.doc}`;
/** Propositions lues pour un paquet : fiche du contenu puis sous-dossier ; refusées par Franck retirées. */
export function candidatsPaquet(etat, g, fiches, fichiers, refus = new Map()) {
  const groupes = etat.groupes || [];
  const trouver = (gid, did) => { const gr = groupes.find((x) => x.id === gid); const d = gr && (gr.docs || []).find((x) => x.id === did); return d ? { groupe: gr.id, groupeNom: gr.nom, doc: d.id, nom: d.nom } : null; };
  const out = [];
  const ajouter = (c) => { if (c && !out.some((x) => cleDe(x) === cleDe(c))) out.push(c); };
  for (const fi of fiches) {
    const t = String((fi && !fi.erreur && fi.type_doc) || '');
    if (!t) continue;
    const m = /^([^|]+)\|(.+)$/.exec(t);
    ajouter(m ? trouver(m[1], m[2]) : trouver(g.id, t));
  }
  const racines = new Set(etat.racines || []);
  for (const f of fichiers) {
    const dossier = String(f.dossier || '');
    if (!dossier || racines.has(dossier)) continue; // fichier posé à la racine d'un dossier suivi : son nom de dossier ne dit rien
    const sous = dossier.split('/').pop();
    for (const gr of groupes) for (const d of gr.docs || []) if (d.mots instanceof RegExp && String(d.mots) !== '/./' && d.mots.test(sous)) ajouter(trouver(gr.id, d.id));
  }
  const refuses = new Set(fichiers.flatMap((f) => [...(refus.get(f.id) || [])]));
  const deja = Math.max(0, ...fichiers.map((f) => (refus.get(f.id) || []).length));
  return out.filter((c) => !refuses.has(cleDe(c))).slice(0, Math.max(0, MAX_PROPOSITIONS - deja));
}

/**
 * Questions à poser pour l'état d'une société (etatClassement), pur. fiches : Map id → fiche (qg_pieces).
 * o.refus : Map id → ['groupe|doc' refusés] ; o.occupes : Map id → clé de la question OUVERTE où le fichier est déjà.
 * @param {any} etat @param {Map<string, any>} fiches @param {number} an @param {number} [maintenant]
 * @param {{ refus?: Map<string, string[]>, occupes?: Map<string, string>, max?: number, attendreFiche?: boolean, suivi?: Record<string, number> | null }} [o]
 */
export function questionsBoite(etat, fiches, an, maintenant = Date.now(), { refus = new Map(), occupes = new Map(), max = MAX_PAR_SOCIETE, attendreFiche = false, suivi = null } = {}) {
  if (!etat || !SOCIETES_BOITE.includes(etat.societe)) return [];
  const compte = /** @type {any} */ (suivi || {});
  for (const k of ['a_classer', 'recents', 'fiche_attendue', 'deja_en_question', 'questions']) compte[k] = compte[k] || 0;
  const paquets = [];
  for (const g of etat.groupes || []) {
    const parCle = new Map();
    for (const f of g.aClasser || []) {
      if (!f || !f.id) continue;
      compte.a_classer++;
      const t = Date.parse(String(f.modifie || ''));
      if (!Number.isNaN(t) && maintenant - t <= AGE_MIN_JOURS * 864e5) { compte.recents++; continue; } // récent : on attend
      // 07/12 (point 2) : fichier lisible pas encore lu par le robot des fiches : on attend sa fiche (sa proposition vient du contenu)
      if (attendreFiche && !fiches.has(f.id) && LISIBLE.test(String(f.nom || ''))) { compte.fiche_attendue++; continue; }
      const fiche = fiches.get(f.id) || null, four = normFournisseur(fiche && fiche.fournisseur);
      const sure = !!(fiche && four && !fiche.erreur && Number(fiche.confiance) >= CONFIANCE_PAQUET);
      const k = sure ? `four:${four}|${fiche.type_doc || '-'}` : 'fic:' + f.id;
      if (!parCle.has(k)) parCle.set(k, { g, k, homogene: sure, fichiers: [], fiches: [] });
      const p = parCle.get(k);
      p.fichiers.push({ ...f, t: Number.isNaN(t) ? null : t });
      if (fiche) p.fiches.push(fiche);
    }
    // 5 fichiers au plus par question : lots suivants avec leur numéro (le plus vieux d'abord)
    for (const p of parCle.values()) {
      p.fichiers.sort((a, b) => (a.t ?? Infinity) - (b.t ?? Infinity));
      for (let i = 0; i < p.fichiers.length; i += MAX_PAQUET) {
        const lot = p.fichiers.slice(i, i + MAX_PAQUET), ids = new Set(lot.map((f) => f.id));
        paquets.push({ ...p, lot: i / MAX_PAQUET, fichiers: lot, fiches: p.fiches.filter((x) => ids.has(x.id)) });
      }
    }
  }
  const age = (p) => (p.fichiers[0].t === null ? Infinity : p.fichiers[0].t);
  const out = [];
  for (const p of paquets.sort((a, b) => age(a) - age(b))) {
    const P = paquetDe(etat, p, an, refus);
    // déjà dans une AUTRE question ouverte : jamais demandé deux fois (sa question en cours suffit)
    const n = P.fichiers.length;
    P.fichiers = P.fichiers.filter((f) => !occupes.has(f.id) || occupes.get(f.id) === cleQuestion(P));
    compte.deja_en_question += n - P.fichiers.length;
    if (!P.fichiers.length) continue;
    if (out.filter((q) => !q.action.auto).length >= max && !P.auto) { compte.au_prochain_passage = (compte.au_prochain_passage || 0) + P.fichiers.length; continue; } // 5 par nuit : le reste demain
    out.push(construireQuestion(P));
    compte.questions++;
  }
  return out;
}

const noms = (fichiers, n) => fichiers.map((f) => `« ${court(f.nom, n)} »`).join(', ');
// Paquet → données gardées dans l'action (la question suivante de la chaîne se construit sans relire OneDrive)
function paquetDe(etat, { g, k, lot, homogene, fichiers, fiches }, an, refus) {
  const four = (fiches.find((x) => x.fournisseur) || {}).fournisseur || null;
  const candidats = candidatsPaquet(etat, g, fiches, fichiers, refus);
  // D211 (15/12, Franck : « à toi de savoir si cela sert ») : paquet sûr (fiche lue, fournisseur, même type) dont la proposition vient
  // du CONTENU lu (ou sans proposition) = rangé seul comme le ferait un expert-comptable : la case lue, sinon « papier à suivre »
  // (une pièce de la société, lue et reconnue, se garde au dossier). Question à Franck seulement si le contenu n'a pas pu être lu
  // ou si la seule proposition vient du nom du dossier.
  const lus = new Set(fiches.map((x) => String((x && !x.erreur && x.type_doc) || '')).filter(Boolean).map((t) => (t.includes('|') ? t : `${g.id}|${t}`)));
  // relecture D211 : un fichier déjà refusé par Franck (« Non ») n'est jamais rangé seul ; « suivre » sans case lue n'apprend pas de
  // règle du fournisseur (ses papiers suivants restent lus un par un)
  const auto = homogene && !!four && !fichiers.some((f) => (refus.get(f.id) || []).length) && (!candidats.length || lus.has(cleDe(candidats[0])));
  return { auto, societe: etat.societe, nomSociete: etat.nom, an, origine: { id: g.id, nom: g.nom }, base: `boite:${etat.societe}:${g.id}:${hash(k)}${lot ? ':' + (lot + 1) : ''}`,
    fichiers: fichiers.map((f) => ({ id: f.id, nom: f.nom, ...(f.modifie ? { modifie: f.modifie } : {}) })), fournisseur: four, regle: homogene && !!four && !(auto && !candidats.length), candidats };
}
const cleQuestion = (P) => `${P.base}:${P.candidats.length ? cleDe(P.candidats[0]) : 'compta'}`;
/** Question de l'étape en cours du paquet P (P.candidats[0] = proposition posée ; vide = « pour la compta ? »). */
export function construireQuestion(P) {
  const ids = P.fichiers.map((f) => f.id), c = P.candidats[0] || null, suite = P.candidats.slice(1);
  const premier = P.fichiers[0], t0 = Date.parse(String(premier.modifie || '')), pluriel = P.fichiers.length > 1;
  const quoi = `${pluriel ? 'Fichiers' : 'Fichier'} ${noms(P.fichiers, 60)}`;
  const depuis = !Number.isNaN(t0) ? ` (dans la boîte depuis le ${jjmm(t0)})` : '';
  const de = P.fournisseur ? ` de ${court(P.fournisseur, 25)}` : '';
  const ailleurs = c && c.groupe !== P.origine.id ? ` (${court(c.groupeNom, 20)})` : '';
  const fin = c ? ` : c'est « ${court(c.nom, 40)} »${ailleurs} ?` : ' : papier pour la compta ?';
  // tous les noms dans la phrase (raccourcis pour tenir en 200 signes)
  const place = Math.max(12, Math.floor((200 - fin.length - de.length - 12) / P.fichiers.length) - 5);
  const sous = `${pluriel ? 'Fichiers' : 'Fichier'} ${noms(P.fichiers, place)}${de}${fin}`;
  const les = pluriel ? 'les' : 'le';
  const apres = suite.length ? `je demande ensuite si c'est « ${court(suite[0].nom, 40)} »` : `je demande ensuite si c'est un papier pour la compta`;
  return {
    cle: cleQuestion(P),
    texte: `${quoi} : ${c ? `c'est « ${c.nom} »${c.groupe !== P.origine.id ? ` (${c.groupeNom})` : ''} ?` : "c'est un papier pour la compta ?"}`,
    action: { type: 'boite_quoi', ...(P.auto ? { auto: true } : {}), societe: P.societe, an: P.an, groupe: c ? c.groupe : P.origine.id, doc: c ? c.doc : null, fichiers: ids, fournisseur: P.fournisseur, regle: P.regle,
      paquet: { nomSociete: P.nomSociete, origine: P.origine, base: P.base, noms: P.fichiers.map((f) => f.nom), modifie: premier.modifie || null, suite } },
    contexte: {
      titre: court(`${P.nomSociete} · ${P.origine.nom} : ${pluriel ? `${P.fichiers.length} fichiers` : 'un fichier'} à classer${depuis}`, 70), sous: court(sous, 200), source: 'boite', quand: premier.modifie || null,
      oui: c ? `je ${les} range comme « ${court(c.nom, 40)} »${P.regle ? `, et les prochains papiers de ${court(P.fournisseur, 30)} seront rangés seuls` : ''}` : `je ${les} garde comme nouveau papier à suivre (sa case sera ajoutée)`,
      non: c ? apres : `je ${les} laisse de côté, pas pour la compta${P.regle ? `, et les prochains papiers de ${court(P.fournisseur, 30)} aussi` : ''}`
    }
  };
}
/** Après un « Non » à une proposition : la question suivante de la chaîne (proposition suivante, sinon « pour la compta ? »). */
export function questionSuivante(action) {
  const p = action.paquet;
  if (!p || !action.doc) return null;
  return construireQuestion({ societe: action.societe, nomSociete: p.nomSociete, an: action.an, origine: p.origine, base: p.base,
    fichiers: action.fichiers.map((id, i) => ({ id, nom: (p.noms || [])[i] || id, ...(i === 0 && p.modifie ? { modifie: p.modifie } : {}) })), fournisseur: action.fournisseur, regle: action.regle, candidats: p.suite || [] });
}

/**
 * Pose les questions de la nuit. etats : états etatClassement ; poser(q) : guichet du cœur (null = cœur éteint) ;
 * fiches(ids) : { fiches, erreur } (fichesPour) ; ajouter(ancienne, q) : complète une question encore ouverte (même clé) avec ses
 * nouvelles pièces ; historique(societe) : { refus: Map id → ['groupe|doc'], ouvertes: questions « boite_quoi » ouvertes }.
 * → { posees, completees, erreurs } ou { erreur }
 * 06/12 (V6) : société dont l'année est signée (signee) = aucune question (la réponse écrirait dans l'année signée et la
 * question tournerait en boucle) : une alerte unique à la place (alerter). Signature illisible = questions posées.
 * 07/12 (point 2) : historique illisible = aucune question pour la société (risque de doublon), et c'est dit.
 * @param {any[]} etats @param {number} an @param {{ poser: ((q: any) => Promise<any>) | null, ajouter?: ((ancienne: any, q: any) => Promise<any>) | null, fiches?: (ids: string[]) => Promise<{ fiches: Map<string, any>, erreur: string | null }>, historique?: ((societe: string) => Promise<{ refus: Map<string, string[]>, ouvertes: any[] }>) | null, repondre?: ((id: string, choix: string) => Promise<any>) | null, maintenant?: number, signee?: (societe: string, an: number) => Promise<boolean>, alerter?: (a: any) => Promise<any> }} o
 */
export async function poserQuestionsBoite(etats, an, { poser, repondre = null, ajouter = null, fiches, historique = null, maintenant = Date.now(), signee, alerter }) {
  if (!poser) return { erreur: 'cœur de Mon QG éteint : questions de la boîte non posées' };
  const P = signee && alerter ? null : await import('./_porte.js');
  const estSignee = signee || ((soc, a) => /** @type {any} */ (P).anneesSignees(soc, [a]).then((x) => x.length > 0));
  const alerte = alerter || ((x) => /** @type {any} */ (P).alerteVerrou(x));
  const validees = [];
  for (const e of (etats || []).filter((x) => x && !x.erreur && SOCIETES_BOITE.includes(x.societe))) {
    if (await estSignee(e.societe, an).catch(() => false)) { validees.push(e.societe); await alerte({ decl: e.societe, an, sujet: 'boite', genre: 'fichier', pieces: (e.groupes || []).flatMap((g) => (g.aClasser || []).map((f) => ({ id: f.id, nom: f.nom }))) }).catch(relancerTemps); } // une alerte par lot de fichiers (nouveau fichier = nouvelle alerte)
  }
  const lus = (etats || []).filter((e) => e && !e.erreur && SOCIETES_BOITE.includes(e.societe) && !validees.includes(e.societe));
  const ids = lus.flatMap((e) => (e.groupes || []).flatMap((g) => (g.aClasser || []).map((f) => f.id))).filter(Boolean);
  const lire = fiches || (async (x) => (await import('./_pieces.js')).fichesPour(x));
  const { fiches: map, erreur } = await lire(ids);
  // fiches illisibles : questions posées quand même (une par fichier, sans proposition du contenu), et c'est dit
  const r = { posees: 0, completees: 0, erreurs: erreur ? [`fiches non lues (${erreur}) : une question par fichier, sans proposition du contenu`] : [] };
  for (const e of lus) {
    let h = /** @type {{ refus: Map<string, string[]>, ouvertes: any[] }} */ ({ refus: new Map(), ouvertes: [] });
    if (historique) { try { h = await historique(e.societe); } catch (err) { r.erreurs.push(`${e.nom} : réponses déjà données illisibles (${(err && err.message) || err}) : aucune question posée`); continue; } }
    const ouvertes = (h.ouvertes || []).filter((q) => q && q.action && q.action.type === 'boite_quoi' && q.action.societe === e.societe);
    const occupes = new Map(ouvertes.flatMap((q) => (q.action.fichiers || []).map((id) => [id, q.cle])));
    // 5 questions ouvertes au plus par société : celles déjà ouvertes dont les fichiers ne sont plus à classer comptent aussi
    const suivi = /** @type {Record<string, any>} */ ({});
    const qs0 = questionsBoite(e, map || new Map(), an, maintenant, { refus: h.refus || new Map(), occupes, max: MAX_PAR_SOCIETE, attendreFiche: !erreur, suivi });
    const autres = ouvertes.filter((q) => !qs0.some((x) => x.cle === q.cle)).length;
    const qsA = qs0.filter((q) => !q.action.auto), qs = [...qs0.filter((q) => q.action.auto), ...qsA.slice(0, Math.max(0, MAX_PAR_SOCIETE - autres))]; // D211 : rangés seuls hors plafond
    if (qs.length < qs0.length) { // D166 : plafond de 5 questions ouvertes atteint ; pourquoi les autres ne sont pas à l'écran (journal : mots fixes, dates)
      const pres = await import('./_coeur/api.js').then((A) => A.presenter).catch(() => null);
      const lst = ouvertes.filter((q) => !qs0.some((x) => x.cle === q.cle));
      suivi.retenues_plafond = { ouvertes_autres: autres, gardees: qs.length, pas_claires: pres ? lst.filter((q) => { try { return !!pres(q).inutile; } catch { return true; } }).length : null,
        montrees_le: [...new Set(lst.map((q) => (q.contexte || {}).posee_jour || 'jamais'))].sort(), creees_le: [...new Set(lst.map((q) => String(q.cree_le || '').slice(0, 10)))].sort() };
    }
    r.suivi = { ...(r.suivi || {}), [e.societe]: suivi };
    for (const q of qs) {
      try {
        const x = await poser(q);
        // D211 : paquet sûr = la question est répondue tout de suite (« Oui » : la case lue, sinon papier à suivre), trace gardée
        if (q.action.auto && repondre && x && x.question && x.question.statut === 'ouverte') { await repondre(x.question.id, 'Oui'); r.ranges_seuls = (r.ranges_seuls || 0) + 1; continue; }
        if (x && x.nouvelle) r.posees++;
        else { // D166 : pourquoi pas posée (journal du robot : mots fixes seulement, aucun nom de fichier)
          const st = x && x.question ? `${x.question.statut}${x.question.statut === 'repondue' ? (x.question.reponse === 'Traité' ? ' (close seule)' : ' (réponse donnée)') : ''}` : x && x.evitee ? 'évitée (même question déjà répondue)' : 'non posée';
          suivi.pas_posee = { ...(suivi.pas_posee || {}), [st]: ((suivi.pas_posee || {})[st] || 0) + 1 };
        }
        const anc = x && !x.nouvelle && x.question;
        // même fournisseur et même type, question pas encore répondue : la nouvelle pièce s'y ajoute
        if (anc && anc.statut === 'ouverte' && ajouter && q.action.fichiers.some((id) => !((anc.action || {}).fichiers || []).includes(id))) { await ajouter(anc, q); r.completees++; }
      } catch (err) { r.erreurs.push(`${e.nom} : ${(err && err.message) || err}`); }
    }
  }
  if (validees.length) r.anneeValidee = validees; // V6 : sociétés sans question (année signée), alerte unique posée
  return r;
}

/**
 * Réponse de Franck (action « boite_quoi »). deps remplaçables (tests) : jeton(), lireDecisions(at, societe, an), decider(at, …).
 * La règle du fournisseur n'est apprise (deciderGestion, apprendre) que si la question était homogène (action.regle).
 * 06/12 (V6) : année signée (refus 423 « verrou ») = rien écrit, alerte unique ; la question est close (jamais rouverte en boucle).
 * 07/12 (point 2) : deps.etatLire / etatEcrire / poser (cœur) pour retenir un « Non » et poser la question suivante.
 * @param {any} action @param {string} choix @param {{ etatLire?: (cle: string) => Promise<any>, etatEcrire?: (cle: string, v: any) => Promise<any>, poser?: (q: any) => Promise<any>, jeton?: () => Promise<any>, lireDecisions?: (at: any, societe: string, an: number) => Promise<{ decisions: Record<string, any>, erreur?: string | null }>, decider?: (at: any, societe: string, an: number, cle: string, decision: string, o: { apprendre: boolean }) => Promise<any>, alerter?: (a: any) => Promise<any> }} [deps]
 */
export async function repondreBoite(action, choix, deps = {}) {
  const oui = choix === 'Oui', fichiers = (action && action.fichiers) || [];
  const decision = action.doc ? (oui ? `${action.groupe}|${action.doc}` : null) : (oui ? 'suivre' : 'ignore');
  if (!decision) {
    // 07/12 (point 2) : « Non » à une proposition : refus retenu pour chaque fichier, puis question suivante posée tout de suite
    // (proposition suivante, sinon « pour la compta ? »). Échec d'écriture = erreur : la question reste ouverte.
    const suivante = questionSuivante(action);
    if (!suivante) return { rien: true, reste_a_classer: fichiers.length }; // ancienne question (sans paquet) : reprise par la nuit
    if (!deps.etatLire || !deps.etatEcrire || !deps.poser) throw new Error('cœur de Mon QG indisponible : réponse non retenue, la question reste ouverte');
    const non = `${action.groupe}|${action.doc}`;
    for (const id of fichiers) {
      const cle = `boite-non:${action.societe}:${id}`, avant = (await deps.etatLire(cle)) || {};
      const refuses = Array.isArray(avant.refuses) ? avant.refuses : [];
      if (!refuses.includes(non)) await deps.etatEcrire(cle, { refuses: [...refuses, non], le: new Date().toISOString().slice(0, 10) });
    }
    const x = await deps.poser(suivante);
    return { rien: true, refuse: non, suivante: suivante.cle, posee: !!(x && x.nouvelle) };
  }
  const jeton = deps.jeton || (async () => (await import('./_tri.js')).jetonServeur('Files.ReadWrite offline_access'));
  const at = await jeton();
  if (!at) throw new Error('OneDrive pas autorisé : la réponse sera reprise (Réglages > Reconnecter Outlook)');
  const lireDec = deps.lireDecisions || (async (a, soc, an) => { const G = await import('./_gestion.js'); return G.lireDecisions(a, G.SOCIETES[soc].decisions(an)); });
  const decider = deps.decider || (async (a, soc, an, cle, d, o) => (await import('./_gestion.js')).deciderGestion(a, soc, an, cle, d, o));
  const { decisions, erreur } = await lireDec(at, action.societe, action.an);
  if (erreur) throw new Error(`décisions illisibles (${erreur}) : rien n'est écrit`);
  let ranges = 0, deja = 0;
  for (const id of fichiers) {
    if (decisions && decisions[`fic|${id}`]) { deja++; continue; } // tranché entre-temps (écran, Claude) : jamais réécrit
    let r;
    try { r = await decider(at, action.societe, action.an, `fic|${id}`, decision, { apprendre: action.regle === true }); }
    catch (e) {
      if (!(e && e.verrou)) throw e;
      const alerter = deps.alerter || (async (a) => (await import('./_porte.js')).alerteVerrou(a));
      const reponse = { choix, outil: 'decider_gestion', societe: action.societe, an: Number(action.an), decision, cles: fichiers.map((id) => `fic|${id}`), apprendre: action.regle === true }; // V6 : dans la tâche, la correction avec motif ne redemande rien
      const al = await alerter({ decl: action.societe, an: Number(action.an), sujet: 'boite', genre: 'fichier', pieces: fichiers.map((id) => ({ id })), reponse })
        .catch((err) => { // V6 : une alerte en échec ne fait jamais échouer la réponse (réessayée la nuit si elle a été gardée)
          console.warn('alerte verrou (boîte)', (err && err.message) || err);
          return null;
        });
      return { decision, ranges, deja_tranches: deja, annee_validee: true, alerte: al && al.texte };
    }
    if (r && r.erreur) throw new Error(r.erreur);
    ranges++;
  }
  return { decision, ranges, deja_tranches: deja };
}
