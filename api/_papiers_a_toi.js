// D314 (15/12/2026, points 3 et 6 de LISTE-100, MAR7, D225) : ce qui reste sans preuve après toutes les voies automatiques
// (dépenses sans papier, entrées d'argent sans explication) devient UNE demande « À toi de faire » par entité et par mois, avec un
// bouton qui ouvre la revue unique (onglet Papiers). Jamais deux fois dans le mois ; fermée seule quand plus rien ne manque.
// Rien n'est compté : les lignes restent « à prouver », hors des totaux, tant que la personne n'a pas répondu.
import { ajouterDemande, repondre } from './_a_toi.js';

export const FAMILLE = 'papiers-sans-preuve';
const moisParis = (/** @type {number} */ t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t)).slice(0, 7);
const pl = (/** @type {number} */ n, /** @type {string} */ un, /** @type {string} */ plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

/** Voies essayées avant de demander (D225, règle 1), écrites telles que le pointage les fait. */
export const VOIES_PAPIERS = Object.freeze([
  { voie: 'range', resultat: 'papiers rangés dans OneDrive et leurs fiches rapprochés au centime par le robot du pointage' },
  { voie: 'mails', resultat: 'factures cherchées dans les mails chaque nuit pour les débits à justifier (COL23), hors contrats, échéanciers, chèques et retraits' },
  { voie: 'releves', resultat: 'relevés lus en entier ; virements internes, prêts, frais et versements des plateformes reconnus' },
  { voie: 'sites_pc', resultat: 'factures téléchargées par le robot du PC rangées dans OneDrive, comprises dans le rapprochement' },
  { voie: 'regle_expert', resultat: 'règles d’expert-comptable sourcées appliquées (D310 pièce non requise, D311 remboursements)' }
]);

/**
 * Met à jour la liste « À toi de faire » pour une entité et une année (pur).
 * @param {any[]} liste demandes en cours @param {{ entite: string, nom: string, an: number, depenses: number, entrees: number, maintenant?: number }} o
 * @returns {{ liste: any[], change: boolean, ajoutee?: any, fermees: string[] }}
 */
export function majDemandePapiers(liste, { entite, nom, an, depenses, entrees, maintenant = Date.now() }) {
  const l = Array.isArray(liste) ? liste : [];
  const prefixe = `${FAMILLE}|${entite}|${an}|`;
  const ouvertes = l.filter((x) => x && x.statut === 'ouverte' && String(x.sujet || '').startsWith(prefixe));
  const n = Math.max(0, Number(depenses) || 0), m = Math.max(0, Number(entrees) || 0);
  if (!n && !m) { // plus rien sans preuve : les demandes ouvertes se ferment seules
    let out = l;
    for (const x of ouvertes) out = repondre(out, x.id, { reponse: 'réglé : plus aucune ligne sans preuve', maintenant });
    return { liste: out, change: ouvertes.length > 0, fermees: ouvertes.map((x) => x.id) };
  }
  const quoi = `${nom} ${an} : ${[n ? pl(n, 'dépense sans papier', 'dépenses sans papier') : '', m ? pl(m, 'entrée d’argent sans explication', 'entrées d’argent sans explication') : ''].filter(Boolean).join(' et ')}`;
  // une seule demande ouverte à la fois ; ses nombres sont tenus à jour (sans nouvelle alerte ni nouveau sujet)
  if (ouvertes.length) { const a = ouvertes[0]; return a.quoi === quoi ? { liste: l, change: false, fermees: [] } : { liste: l.map((x) => (x.id === a.id ? { ...x, quoi } : x)), change: true, fermees: [] }; }
  const r = ajouterDemande(l, {
    sujet: `${prefixe}${moisParis(maintenant)}`, cause: 'info_utilisateur',
    quoi,
    pourquoi: 'Hors des totaux tant qu’il manque le papier ou ce que c’est ; une réponse par groupe',
    minutes: Math.min(60, Math.max(5, Math.ceil((n + m) / 6))), lien: `/compta?e=${encodeURIComponent(entite)}&an=${an}&o=2&ouvrir=revue`,
    voies: VOIES_PAPIERS, source: 'robot du pointage'
  }, { maintenant });
  return r.ok ? { liste: r.liste, change: true, ajoutee: r.demande, fermees: [] } : { liste: l, change: false, fermees: [] };
}

/** Après un dépôt du pointage de la location meublée (année ouverte) : relit le pointage jugé et met à jour la demande du mois.
 * @param {number} an @param {() => Promise<any>} lire pointage jugé ({ juge: { aJustifierListe, entrees: { questions } } })
 * @param {{ maintenant?: number, etat?: any, delaiMs?: number }} [o] */
export async function apresDepot(an, lire, { maintenant = Date.now(), etat = null, delaiMs = 20000 } = {}) {
  // relecture D314 : borné à 20 s (le dépôt est déjà écrit, le robot ne doit pas attendre la fin de la fonction)
  /** @type {any} */ let minuteur = null;
  const lu = await Promise.race([lire(), new Promise((_, ko) => { minuteur = setTimeout(() => ko(new Error(`relecture du pointage > ${delaiMs / 1000} s`)), delaiMs); })]).finally(() => clearTimeout(minuteur));
  if (!lu || !lu.juge) return null;
  const en = lu.juge.entrees || {};
  // relecture D314 (GRAVE) : une lecture ratée n'est jamais « 0 ligne » : rien n'est changé (la demande ne se ferme pas sur une panne)
  if (en.erreur || en.alerte || en.absent || !Array.isArray(en.questions) || !Array.isArray(lu.juge.aJustifierListe)) return null;
  const depenses = lu.juge.aJustifierListe.length, entrees = en.questions.length;
  const { listeDe } = await import('./_etat.js'), { CLE_A_TOI } = await import('./_a_toi.js');
  const E = /** @type {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any> }} */ (etat || await import('./_souvenirs.js').then((s) => ({ lire: s.etatLire, ecrire: s.etatEcrire })));
  const r = majDemandePapiers(listeDe(await E.lire(CLE_A_TOI)), { entite: 'lmnp', nom: 'Location meublée', an, depenses, entrees, maintenant });
  if (r.change) {
    // relecture D314 : état relu juste avant d'écrire, seul le changement de cette demande y est reporté (une réponse donnée entre-temps est gardée)
    const frais = listeDe(await E.lire(CLE_A_TOI)), change = new Map(r.liste.filter((x) => x && (x.sujet || '').startsWith(`${FAMILLE}|lmnp|${an}|`)).map((x) => [x.id, x]));
    const fusion = [...frais.map((x) => (change.has(x.id) && x.statut === 'ouverte' ? change.get(x.id) : x)), ...[...change.values()].filter((x) => !frais.some((y) => y.id === x.id))];
    await E.ecrire(CLE_A_TOI, fusion);
  }
  console.log(`À toi (papiers) : ${depenses} dépenses, ${entrees} entrées${r.ajoutee ? ', demande ajoutée' : ''}${r.fermees.length ? `, ${r.fermees.length} fermée(s)` : ''}`);
  return r;
}
