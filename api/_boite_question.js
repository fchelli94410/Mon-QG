// Question « c'est quoi ? » de la boîte d'arrivée de FCI, Chelsy et perso (06/12/2026, exigence COL4 ; docs/MATRICE-EXIGENCES.md).
// Chaque nuit (api/_garde.js, papiers), un fichier « à classer » depuis plus de 7 jours (ou sans date lisible : jamais « récent »)
// devient une question Oui / Non dans la liste des questions (guichet du cœur ; Claude y répond avec repondre_question).
// - Paquet (une question pour plusieurs fichiers) seulement s'il est HOMOGÈNE : même groupe, même fournisseur (normFournisseur)
//   ET même type_doc, chaque fiche sûre à CONFIANCE_PAQUET au moins ; 5 fichiers au plus par paquet, tous nommés dans la
//   question. Sinon (fiche absente, peu sûre, sans fournisseur) : une question par fichier.
// - Fiche qui propose un document du groupe : « c'est « <document> » ? » Oui = chaque fichier rangé comme ce document
//   (deciderGestion) ; Non = rien n'est écrit, le fichier reste à classer (tâche « à trancher » de la nuit pour Claude).
// - Sans proposition : « c'est un papier pour la compta ? » Oui = nouveau papier à suivre (« suivre », case à ajouter) ;
//   Non = pas pour la compta (« ignore »).
// - La règle du fournisseur (les suivants rangés seuls, _boite_arrivee.js) n'est retenue que pour une question homogène
//   (action.regle) : une réponse sur un fichier à fiche douteuse ne s'applique jamais aux autres papiers du fournisseur.
// Clé : paquet homogène = société, groupe, fournisseur et type (+ n° de lot au-delà de 5 fichiers) ; une nouvelle pièce du même
// fournisseur et type s'ajoute à la question encore ouverte (ajouter). Fichier seul = sa clé à lui. Jamais posée deux fois.
// Réponse (action « boite_quoi », api/_coeur/index.js) : sans OneDrive, décisions illisibles ou écriture refusée = erreur (la
// question reste ouverte). Un fichier déjà tranché entre-temps n'est jamais réécrit. Le LMNP a son propre écran (« C'est quel document ? »).

import { normFournisseur } from './_boite_arrivee.js';
import { relancerTemps } from './_papiers_demandes.js'; // 07/12 (4e relecture) : « temps dépassé » jamais avalé
import { IDS_SOCIETES } from './_config.js';

export const SOCIETES_BOITE = [...IDS_SOCIETES, 'perso']; // 07/12 (T13) : config/gestion.json
export const AGE_MIN_JOURS = 7;
export const MAX_PAR_SOCIETE = 5; // questions au plus par société et par nuit (la file en montre une à la fois)
export const CONFIANCE_PAQUET = 0.7; // fiche assez sûre pour regrouper des fichiers dans une même question
export const MAX_PAQUET = 5; // fichiers au plus dans une question (tous nommés)
const court = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const jjmm = (t) => new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' });
const hash = (s) => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };

/**
 * Questions à poser pour l'état d'une société (etatGestion), pur. fiches : Map id → fiche (qg_pieces).
 * @param {any} etat @param {Map<string, any>} fiches @param {number} an @param {number} [maintenant]
 */
export function questionsBoite(etat, fiches, an, maintenant = Date.now()) {
  if (!etat || !SOCIETES_BOITE.includes(etat.societe)) return [];
  const paquets = [];
  for (const g of etat.groupes || []) {
    const parCle = new Map();
    for (const f of g.aClasser || []) {
      if (!f || !f.id) continue;
      const t = Date.parse(String(f.modifie || ''));
      if (!Number.isNaN(t) && maintenant - t <= AGE_MIN_JOURS * 864e5) continue; // récent : on attend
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
  return paquets.sort((a, b) => age(a) - age(b)).slice(0, MAX_PAR_SOCIETE).map((p) => question(etat, p, an));
}

const noms = (fichiers, n) => fichiers.map((f) => `« ${court(f.nom, n)} »`).join(', ');
function question(etat, { g, k, lot, homogene, fichiers, fiches }, an) {
  const ids = fichiers.map((f) => f.id);
  const four = (fiches.find((x) => x.fournisseur) || {}).fournisseur || null;
  const doc = fiches.map((x) => (g.docs || []).find((d) => d.id === x.type_doc)).find(Boolean) || null;
  const premier = fichiers[0], pluriel = fichiers.length > 1;
  const quoi = `${pluriel ? 'Fichiers' : 'Fichier'} ${noms(fichiers, 60)}`;
  const depuis = premier.t !== null ? ` (dans la boîte depuis le ${jjmm(premier.t)})` : '';
  const de = four ? ` de ${court(four, 25)}` : '';
  const fin = doc ? ` : c'est « ${court(doc.nom, 40)} » ?` : ' : papier pour la compta ?';
  // tous les noms dans la phrase (raccourcis pour tenir en 200 signes)
  const place = Math.max(12, Math.floor((200 - fin.length - de.length - 12) / fichiers.length) - 5);
  const sous = `${pluriel ? 'Fichiers' : 'Fichier'} ${noms(fichiers, place)}${de}${fin}`;
  const cle = `boite:${etat.societe}:${g.id}:${hash(k)}${lot ? ':' + (lot + 1) : ''}`;
  const regle = homogene && !!four;
  return {
    cle,
    texte: `${quoi} : ${doc ? `c'est « ${doc.nom} » ?` : "c'est un papier pour la compta ?"}`,
    action: { type: 'boite_quoi', societe: etat.societe, an, groupe: g.id, doc: doc ? doc.id : null, fichiers: ids, fournisseur: four, regle },
    contexte: {
      titre: court(`${etat.nom} · ${g.nom} : ${pluriel ? `${fichiers.length} fichiers` : 'un fichier'} à classer${depuis}`, 70), sous: court(sous, 200), source: 'boite', quand: premier.modifie || null,
      oui: doc ? `je ${pluriel ? 'les' : 'le'} range comme « ${court(doc.nom, 40)} »${regle ? `, et les prochains papiers de ${court(four, 30)} seront rangés seuls` : ''}` : `je ${pluriel ? 'les' : 'le'} garde comme nouveau papier à suivre (sa case sera ajoutée)`,
      non: doc ? `${pluriel ? 'ils restent' : 'il reste'} à classer : Claude te demandera ce que c’est` : `je ${pluriel ? 'les' : 'le'} laisse de côté, pas pour la compta${regle ? `, et les prochains papiers de ${court(four, 30)} aussi` : ''}`
    }
  };
}

/**
 * Pose les questions de la nuit. etats : états etatGestion ; poser(q) : guichet du cœur (null = cœur éteint) ;
 * fiches(ids) : { fiches, erreur } (fichesPour) ; ajouter(ancienne, q) : complète une question encore ouverte (même clé) avec ses
 * nouvelles pièces. → { posees, completees, erreurs } ou { erreur }
 * 06/12 (V6) : société dont l'année est signée (signee) = aucune question (la réponse écrirait dans l'année signée et la
 * question tournerait en boucle) : une alerte unique à la place (alerter). Signature illisible = questions posées.
 * @param {any[]} etats @param {number} an @param {{ poser: ((q: any) => Promise<any>) | null, ajouter?: ((ancienne: any, q: any) => Promise<any>) | null, fiches?: (ids: string[]) => Promise<{ fiches: Map<string, any>, erreur: string | null }>, maintenant?: number, signee?: (societe: string, an: number) => Promise<boolean>, alerter?: (a: any) => Promise<any> }} o
 */
export async function poserQuestionsBoite(etats, an, { poser, ajouter = null, fiches, maintenant = Date.now(), signee, alerter }) {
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
  // fiches illisibles : questions posées quand même (une par fichier, sans proposition), et c'est dit
  const r = { posees: 0, completees: 0, erreurs: erreur ? [`fiches non lues (${erreur}) : une question par fichier, sans proposition`] : [] };
  for (const e of lus) {
    for (const q of questionsBoite(e, map || new Map(), an, maintenant)) {
      try {
        const x = await poser(q);
        if (x && x.nouvelle) r.posees++;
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
 * @param {any} action @param {string} choix @param {{ jeton?: () => Promise<any>, lireDecisions?: (at: any, societe: string, an: number) => Promise<{ decisions: Record<string, any>, erreur?: string | null }>, decider?: (at: any, societe: string, an: number, cle: string, decision: string, o: { apprendre: boolean }) => Promise<any>, alerter?: (a: any) => Promise<any> }} [deps]
 */
export async function repondreBoite(action, choix, deps = {}) {
  const oui = choix === 'Oui', fichiers = (action && action.fichiers) || [];
  const decision = action.doc ? (oui ? `${action.groupe}|${action.doc}` : null) : (oui ? 'suivre' : 'ignore');
  if (!decision) return { rien: true, reste_a_classer: fichiers.length };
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
