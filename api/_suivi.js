// Tableau d'avancement (SUI1, 06/12/2026 ; cadrage § 6) : ce que Franck voit sans rien demander, pour une année
// d'imposition `an` (jamais écrite en dur) :
//  - les étapes de la méthode (leur nombre est lu, pas écrit) (api/_suivi_lire.js) ;
//  - les exigences : état Code (docs/MATRICE-EXIGENCES.md) et état Réel (api/_suivi_reel.js, ou « non mesuré ») ;
//  - les échéances de l'année (config/calendrier.json, ids qui finissent par -an) ;
//  - les lois : loi de finances de l'année du dépôt, gel des règles de l'année, règles à revérifier ;
//  - les préalables (config/suivi.json) : espace pro par SIREN, plateforme de factures, relecteur.
// Chaque nombre est compté ici à partir de ces sources ; aucun pourcentage « à l'œil ».
import { createRequire } from 'node:module';
import { echeances as calculerEcheances, anneeSuivie, anneeMax, PREMIERE_ANNEE } from './_calendrier.js';
import { reglesAVerifier, suiviLoiFinances } from './_veille.js';
import { gelsRompus } from './_regles_gel.js';
import { lireDocuments, lireMatrice, etapes } from './_suivi_lire.js';
import { etatReel, clesEtat, INDICATEURS } from './_suivi_reel.js';

const req = createRequire(import.meta.url);
const JOUR = 86400000;

export { anneeSuivie }; // règle unique de l'année par défaut (api/_calendrier.js), partagée avec la feuille de contrôle

/** Remplace {an} et {an+1} dans une date de config/suivi.json. @param {string} modele @param {number} an */
export const dateDe = (modele, an) => String(modele || '').replace('{an+1}', String(an + 1)).replace('{an}', String(an));

/** Échéances de l'année d'imposition `an` : celles de config/calendrier.json dont l'id finit par « -an ». */
export function echeancesDeLAnnee(cal, an, aujourdhui) {
  const tout = calculerEcheances(cal, aujourdhui);
  const fin = `-${an}`;
  return {
    liste: tout.echeances.filter((e) => e.id.endsWith(fin)),
    sansDate: tout.sansDate.filter((id) => id.endsWith(fin))
  };
}

/** Déclarants à SIREN de l'année : ceux qui ont une liasse (règle « liasse ») dans le calendrier de l'année. */
export function declarants(cal, an) {
  const fin = `-${an}`;
  const liasses = (cal?.echeances || []).filter((e) => e.regle === 'liasse' && String(e.id).endsWith(fin));
  return [...new Set(liasses.flatMap((e) => e.qui || []))];
}

/**
 * Préalables de l'année : un par préalable, ou un par déclarant (« parDeclarant »).
 * @param {{ sirens?: Record<string, { siren: string|null, source?: string|null }>, prealables?: any[], faits?: Record<string, Record<string, any>> }} cfg config/suivi.json
 */
export function prealables(cfg, cal, an, aujourdhui) {
  const faits = (cfg.faits || {})[String(an)] || {};
  const t = Date.parse(aujourdhui);
  const ligne = (p, cle, qui) => {
    const fait = faits[cle] || null, echeance = dateDe(p.echeance, an);
    const jours = Math.round((Date.parse(echeance) - t) / JOUR);
    const etat = fait ? 'fait' : jours < 0 ? 'en retard' : 'à faire';
    const s = qui ? (cfg.sirens || {})[qui] || {} : {};
    return { id: cle, quoi: p.quoi, qui: qui || null, siren: s.siren || null, sourceSiren: s.siren ? s.source || null : null, echeance, jours, etat, le: fait ? fait.le : null, detail: fait ? fait.detail || null : null, source: p.source || null };
  };
  return (cfg.prealables || []).flatMap((p) => (p.parDeclarant ? declarants(cal, an).map((d) => ligne(p, `${p.id}:${d}`, d)) : [ligne(p, p.id, null)]));
}

/** Lois de l'année : loi de finances de l'année du dépôt, gel des règles de l'année, règles à revérifier. */
export function lois(fiscalite, an, aujourdhui) {
  const nom = `loiFinances${an + 1}`;
  const lf = suiviLoiFinances(fiscalite[nom], aujourdhui);
  const gel = (fiscalite.gels || {})[String(an)] || null;
  const rompu = gelsRompus(fiscalite).some((g) => g.an === an);
  const regles = reglesAVerifier(fiscalite, an, aujourdhui);
  return {
    loiFinances: { annee: an + 1, statut: lf.absente ? 'non suivie' : lf.statut, etape: lf.etape || null, verifieLe: lf.verifieLe || null, alertes: lf.alertes, mesures: (lf.mesures || []).length },
    gel: { an, date: gel ? gel.date : null, rompu },
    reglesAVerifier: regles.map((r) => ({ nom: r.nom, raisons: r.raisons }))
  };
}

/** Comptes : nombre d'éléments par valeur d'une clé. */
const compter = (liste, cle) => liste.reduce((acc, x) => ({ ...acc, [x[cle]]: (acc[x[cle]] || 0) + 1 }), {});

/**
 * Exigences avec leurs deux états, et les totaux.
 * @param {string} matrice texte de docs/MATRICE-EXIGENCES.md @param {any} contexte contexte des indicateurs Réel
 */
export function exigences(matrice, contexte, indicateurs = INDICATEURS) {
  const lignes = lireMatrice(matrice).map((e) => ({ ...e, reel: etatReel(e.id, contexte, indicateurs) }));
  const code = compter(lignes, 'code');
  const reel = compter(lignes.map((l) => ({ etat: l.reel.etat })), 'etat');
  const faites = lignes.filter((l) => l.code === 'fait' && l.reel.etat === 'vert').length;
  return { lignes, totaux: { total: lignes.length, code, reel, faites } };
}

/**
 * Le tableau complet. Tout est injectable (tests) ; par défaut : documents du dépôt, configuration, état du serveur.
 * @param {{ an?: number|null, aujourdhui?: string, maintenant?: number, documents?: { matrice: string|null, methode: string|null, decisions: string|null },
 *   lire?: (k: string) => Promise<any>, fiscalite?: any, calendrier?: any, suivi?: any }} [o]
 */
export async function tableauSuivi(o = {}) {
  const maintenant = o.maintenant ?? Date.now();
  const aujourdhui = o.aujourdhui || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(maintenant));
  const an = o.an || anneeSuivie(aujourdhui);
  const docs = o.documents || lireDocuments();
  const fiscalite = o.fiscalite || req('../config/fiscalite.json');
  const calendrier = o.calendrier || req('../config/calendrier.json');
  const suivi = o.suivi || req('../config/suivi.json');
  const lire = o.lire || (await import('./_souvenirs.js')).etatLire;
  const etat = Object.fromEntries(await Promise.all(clesEtat(an).map(async (k) => [k, await lire(k).catch(() => null)])));
  const ech = echeancesDeLAnnee(calendrier, an, aujourdhui);
  const contexte = { an, aujourdhui, maintenant, etat, fiscalite, echeances: ech.liste, sansDate: ech.sansDate, fraicheurJours: (suivi.seuils || {}).fraicheurJours };
  const lesEtapes = docs.methode && docs.decisions ? etapes(docs.methode, docs.decisions) : [];
  return {
    an,
    aujourdhui,
    bornes: { min: PREMIERE_ANNEE, max: anneeMax(aujourdhui) }, // années que l'écran peut proposer
    etapes: { liste: lesEtapes, compte: compter(lesEtapes, 'etat'), lisible: lesEtapes.length > 0 },
    exigences: docs.matrice ? { ...exigences(docs.matrice, contexte), lisible: true } : { lignes: [], totaux: null, lisible: false },
    echeances: ech,
    lois: lois(fiscalite, an, aujourdhui),
    prealables: prealables(suivi, calendrier, an, aujourdhui)
  };
}
