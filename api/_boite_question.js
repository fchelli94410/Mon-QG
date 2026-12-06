// Question « c'est quoi ? » de la boîte d'arrivée de FCI, Chelsy et perso (06/12/2026, exigence COL4 ; docs/MATRICE-EXIGENCES.md).
// Chaque nuit (api/_garde.js, papiers), un fichier « à classer » depuis plus de 7 jours (ou sans date lisible : jamais « récent »)
// devient une question Oui / Non dans la liste des questions (guichet du cœur ; Claude y répond avec repondre_question).
// - Une seule question pour les fichiers d'un même fournisseur dans un même groupe (fournisseur lu dans la fiche du contenu,
//   api/_pieces.js ; nom comparable : normFournisseur) ; fichier sans fournisseur lisible = sa propre question.
// - Fiche qui propose un document du groupe : « c'est « <document> » ? » Oui = chaque fichier rangé comme ce document
//   (deciderGestion, qui retient aussi la règle du fournisseur : les suivants sont rangés seuls) ; Non = rien n'est écrit,
//   le fichier reste à classer (tâche « à trancher » de la nuit pour Claude).
// - Sans proposition : « c'est un papier pour la compta ? » Oui = nouveau papier à suivre (« suivre », case à ajouter) ;
//   Non = pas pour la compta (« ignore », retenu pour le fournisseur).
// Clé de la question = société, groupe et fichiers en attente : jamais posée deux fois ; un nouveau fichier = une nouvelle question.
// Réponse (action « boite_quoi », api/_coeur/index.js) : sans OneDrive, décisions illisibles ou écriture refusée = erreur (la
// question reste ouverte). Un fichier déjà tranché entre-temps n'est jamais réécrit. Le LMNP a son propre écran (« C'est quel document ? »).

import { normFournisseur } from './_boite_arrivee.js';

export const SOCIETES_BOITE = ['fci', 'chelsy', 'perso'];
export const AGE_MIN_JOURS = 7;
export const MAX_PAR_SOCIETE = 5; // questions nouvelles au plus par société et par nuit (la file en montre une à la fois)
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
      const k = four ? 'four:' + four : 'fic:' + f.id;
      if (!parCle.has(k)) parCle.set(k, { g, fichiers: [], fiches: [] });
      const p = parCle.get(k);
      p.fichiers.push({ ...f, t: Number.isNaN(t) ? null : t });
      if (fiche) p.fiches.push(fiche);
    }
    paquets.push(...parCle.values());
  }
  const age = (p) => Math.min(...p.fichiers.map((f) => (f.t === null ? Infinity : f.t)));
  return paquets.sort((a, b) => age(a) - age(b)).slice(0, MAX_PAR_SOCIETE).map((p) => question(etat, p, an));
}

function question(etat, { g, fichiers, fiches }, an) {
  fichiers.sort((a, b) => (a.t ?? Infinity) - (b.t ?? Infinity));
  const ids = fichiers.map((f) => f.id);
  const four = (fiches.find((x) => x.fournisseur) || {}).fournisseur || null;
  const doc = fiches.map((x) => (g.docs || []).find((d) => d.id === x.type_doc)).find(Boolean) || null;
  const premier = fichiers[0], autres = fichiers.length - 1;
  const quoi = `Fichier « ${court(premier.nom, 50)} »${autres ? ` et ${autres} autre${autres > 1 ? 's' : ''}` : ''}`;
  const depuis = premier.t !== null ? ` (dans la boîte depuis le ${jjmm(premier.t)})` : '';
  const de = four ? ` de ${court(four, 30)}` : '';
  const sous = `${etat.nom} · ${court(g.nom, 30)} : ${quoi.charAt(0).toLowerCase() + quoi.slice(1)}${de}. ${doc ? `C'est « ${court(doc.nom, 50)} » ?` : "C'est un papier pour la compta ?"}`;
  return {
    cle: `boite:${etat.societe}:${g.id}:${hash(ids.slice().sort().join(','))}`,
    texte: `${quoi} : ${doc ? `c'est « ${doc.nom} » ?` : "c'est un papier pour la compta ?"}`,
    action: { type: 'boite_quoi', societe: etat.societe, an, groupe: g.id, doc: doc ? doc.id : null, fichiers: ids, fournisseur: four },
    contexte: {
      titre: court(`${quoi}${depuis}`, 70), sous: court(sous, 200), source: 'boite', quand: premier.modifie || null,
      oui: doc ? `je le range comme « ${court(doc.nom, 40)} »${four ? `, et les prochains papiers de ${court(four, 30)} seront rangés seuls` : ''}` : 'je le garde comme nouveau papier à suivre (sa case sera ajoutée)',
      non: doc ? 'il reste à classer : Claude te demandera ce que c’est' : `je le laisse de côté, pas pour la compta${four ? `, et les prochains papiers de ${court(four, 30)} aussi` : ''}`
    }
  };
}

/**
 * Pose les questions de la nuit. etats : états etatGestion ; poser(q) : guichet du cœur (null = cœur éteint) ;
 * fiches(ids) : { fiches, erreur } (fichesPour). → { posees, erreurs } ou { erreur }
 * @param {any[]} etats @param {number} an @param {{ poser: ((q: any) => Promise<any>) | null, fiches?: (ids: string[]) => Promise<{ fiches: Map<string, any>, erreur: string | null }>, maintenant?: number }} o
 */
export async function poserQuestionsBoite(etats, an, { poser, fiches, maintenant = Date.now() }) {
  if (!poser) return { erreur: 'cœur de Mon QG éteint : questions de la boîte non posées' };
  const lus = (etats || []).filter((e) => e && !e.erreur && SOCIETES_BOITE.includes(e.societe));
  const ids = lus.flatMap((e) => (e.groupes || []).flatMap((g) => (g.aClasser || []).map((f) => f.id))).filter(Boolean);
  const lire = fiches || (async (x) => (await import('./_pieces.js')).fichesPour(x));
  const { fiches: map, erreur } = await lire(ids);
  // fiches illisibles : questions posées quand même (une par fichier, sans proposition), et c'est dit
  const r = { posees: 0, erreurs: erreur ? [`fiches non lues (${erreur}) : questions sans proposition`] : [] };
  for (const e of lus) {
    for (const q of questionsBoite(e, map || new Map(), an, maintenant)) {
      try { const x = await poser(q); if (x && x.nouvelle) r.posees++; } catch (err) { r.erreurs.push(`${e.nom} : ${(err && err.message) || err}`); }
    }
  }
  return r;
}

/**
 * Réponse de Franck (action « boite_quoi »). deps remplaçables (tests) : jeton(), lireDecisions(at, societe, an), decider(at, …).
 * @param {any} action @param {string} choix @param {{ jeton?: () => Promise<any>, lireDecisions?: (at: any, societe: string, an: number) => Promise<{ decisions: Record<string, any>, erreur?: string | null }>, decider?: (at: any, societe: string, an: number, cle: string, decision: string) => Promise<any> }} [deps]
 */
export async function repondreBoite(action, choix, deps = {}) {
  const oui = choix === 'Oui', fichiers = (action && action.fichiers) || [];
  const decision = action.doc ? (oui ? `${action.groupe}|${action.doc}` : null) : (oui ? 'suivre' : 'ignore');
  if (!decision) return { rien: true, reste_a_classer: fichiers.length };
  const jeton = deps.jeton || (async () => (await import('./_tri.js')).jetonServeur('Files.ReadWrite offline_access'));
  const at = await jeton();
  if (!at) throw new Error('OneDrive pas autorisé : la réponse sera reprise (Réglages > Reconnecter Outlook)');
  const lireDec = deps.lireDecisions || (async (a, soc, an) => { const G = await import('./_gestion.js'); return G.lireDecisions(a, G.SOCIETES[soc].decisions(an)); });
  const decider = deps.decider || (async (a, soc, an, cle, d) => (await import('./_gestion.js')).deciderGestion(a, soc, an, cle, d));
  const { decisions, erreur } = await lireDec(at, action.societe, action.an);
  if (erreur) throw new Error(`décisions illisibles (${erreur}) : rien n'est écrit`);
  let ranges = 0, deja = 0;
  for (const id of fichiers) {
    if (decisions && decisions[`fic|${id}`]) { deja++; continue; } // tranché entre-temps (écran, Claude) : jamais réécrit
    const r = await decider(at, action.societe, action.an, `fic|${id}`, decision);
    if (r && r.erreur) throw new Error(r.erreur);
    ranges++;
  }
  return { decision, ranges, deja_tranches: deja };
}
