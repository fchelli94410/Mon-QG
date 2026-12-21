// Lot 31 (21/12/2026) : jeu « nuits » de l'exercice rangé en faits (api/_faits.js) par le robot « Comptes intermédiaires », APRÈS
// les jeux des plateformes (POST /api/compta?op=nuitsfaits&an=AAAA). Entrées : jeux actifs « abritel » (exercice et suivant :
// décembre se prouve par un paiement de l'année d'après) et « airbnb », et les faits de leurs documents ; calcul dans
// compta/faits/nuits.js (fonction pure). Lu une fois : si le jeu actif « nuits » a été calculé sur les mêmes jeux, la même
// config et la même version, rien n'est relu ni écrit. Réponse en comptes seulement (journal public des robots).
// chercher_base, table « nuits » : nuits par bien et par mois du jeu actif, complet ou incomplet, aucun calcul ici.
import { createRequire } from 'node:module';
import { creerFaits, stockageQgEtat } from './_faits.js';
import { memeBien } from './_meme_bien.js';
import { jeuNuits, VERSION_NUITS } from '../compta/faits/nuits.js';

const req = createRequire(import.meta.url);
const LMNP = req('../config/lmnp.json');
const INTER = req('../config/intermediaires.json');
const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const CLES_NUITS = ['abritel', 'airbnb', 'booking', 'conciergerie', 'manque'];

/** règles lues dans la config (gardées dans le jeu : il se refait depuis son seul contenu) */
export function configNuits(lmnp = LMNP, inter = INTER) {
  const src = (/** @type {string} */ id) => inter.sources.find((/** @type {any} */ s) => s.id === id) || {};
  const ab = src('abritel'), ai = src('airbnb');
  return {
    biens: (lmnp.biens || []).filter((/** @type {any} */ b) => b.nuits).map((/** @type {any} */ b) => ({ id: b.id, nom: b.nomCourt || b.nom || b.id, nuits: Object.fromEntries(CLES_NUITS.filter((k) => b.nuits[k] !== undefined).map((k) => [k, b.nuits[k]])) })),
    abritel: { proprietes: ab.proprietes ?? null, nuits: ab.nuits ?? null },
    airbnb: { annonces: ai.annonces ?? null, date_export: ai.date_export ?? null, types: ai.types ?? null, nuits: ai.nuits ?? null },
    autres: ((lmnp.nuits || {}).faits || {}).autres || []
  };
}

/**
 * @param {number} an @param {{ faits?: ReturnType<typeof creerFaits>, config?: ReturnType<typeof configNuits>, maintenant?: Date }} [d]
 */
export async function rangerNuits(an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const config = d.config || configNuits();
  const [ab, abSuivant, ai, actif] = await Promise.all([faits.jeuActif('abritel', an), faits.jeuActif('abritel', an + 1), faits.jeuActif('airbnb', an), faits.jeuActif('nuits', an)]);
  const jeuxAb = [ab, abSuivant].filter(Boolean).map((x) => /** @type {any} */ (x).cle);
  const entrees = { abritel: jeuxAb, airbnb: ai ? ai.cle : null };
  const v = actif && actif.valeur;
  if (v && v.version_code === VERSION_NUITS && canon(v.entrees) === canon(entrees) && canon(v.config) === canon(JSON.parse(JSON.stringify(config)))) {
    return { ok: true, deja: true, biens: v.biens.length, ecrites: 0, ms: Date.now() - t0 };
  }
  // faits des documents des jeux actifs (lus en base, jamais téléchargés)
  /** @type {Map<string, { doc: string, modifie: string | null, faits: [string, any][] }>} */ const docs = new Map();
  for (const j of [ab, abSuivant]) for (const x of (j && j.valeur.docs) || []) if (!docs.has(x.doc)) docs.set(x.doc, { doc: x.doc, modifie: x.modifie || null, faits: await faits.faitsDuDoc('abritel', x.doc, { max: 200000 }) });
  const d0 = ai && ai.valeur.docs && ai.valeur.docs[0];
  const expAi = d0 ? { doc: d0.doc, nom: String(d0.nom || ''), faits: await faits.faitsDuDoc('airbnb', d0.doc, { max: 200000 }) } : null;
  const { jeu, fin } = jeuNuits(an, {
    abritel: jeuxAb.length ? { jeux: jeuxAb, comparaison: ab ? ab.valeur.comparaison : null, exports: [...docs.values()] } : null,
    airbnb: ai ? { jeu: ai.cle, export: expAi } : null
  }, config, d.maintenant || new Date());
  const base = { ok: true, biens: jeu[1].biens.length, moisComplets: jeu[1].biens.reduce((/** @type {number} */ s, /** @type {any} */ b) => s + b.mois.filter((/** @type {any} */ m) => !m.incomplet).length, 0), mois: jeu[1].biens.length * 12, aProuver: jeu[1].a_prouver.length, abritel: jeuxAb.length > 0, airbnb: !!ai };
  if (actif && actif.cle === jeu[0]) return { ...base, deja: true, ecrites: 0, ms: Date.now() - t0 };
  const r = await faits.ajouter([jeu, fin]);
  return { ...base, deja: false, ecrites: r.ecrites, ms: Date.now() - t0 };
}

/** jeu actif « nuits » (lecture seule) @param {number} an */
export async function lignesNuits(an, faits = creerFaits(stockageQgEtat())) {
  const actif = await faits.jeuActif('nuits', an);
  return actif ? { jeu: actif.cle, valeur: actif.valeur } : { jeu: null, valeur: null };
}

/**
 * chercher_base, table « nuits » : une ligne par bien et par mois (nuits courte durée, moyenne durée, à vérifier, état, complet,
 * pièces à fournir, réservations) ; filtres bien (id ou nom) et mois (AAAA-MM). Aucun calcul : vue du jeu actif.
 * @param {number} an @param {any} a @param {any} faits
 */
export async function chercherNuits(an, a, faits) {
  if (!faits) return { erreur: 'base des faits pas branchée' };
  const r = await lignesNuits(an, faits);
  /** @type {Record<string, any>} */ const enPlus = { jeu: r.jeu };
  if (!r.valeur) return { lignes: [], enPlus: { ...enPlus, complet: false, note: 'aucun passage complet du robot « Comptes intermédiaires » pour cet exercice (jeu « nuits »)' } };
  const biens = /** @type {any[]} */ (r.valeur.biens);
  if (a.bien && !biens.some((b) => memeBien(b.bien, a.bien) || memeBien(b.nom, a.bien))) return { erreur: `bien inconnu pour les nuits : ${a.bien} (biens : ${biens.map((b) => b.bien).join(', ')})` };
  if (a.mois && !String(a.mois).startsWith(`${an}-`)) return { erreur: `mois ${a.mois} hors de l'exercice ${an}` };
  const choisis = biens.filter((b) => !a.bien || memeBien(b.bien, a.bien) || memeBien(b.nom, a.bien));
  const lignes = choisis.flatMap((b) => b.mois.map((/** @type {any} */ m) => ({ bien: b.bien, nom: b.nom, mois: `${an}-${String(m.mois).padStart(2, '0')}`, nuits: m.nuits, nuits_moyenne_duree: m.nuitsMoyenneDuree, a_verifier: m.aVerifier,
    etat: m.etat, complet: !m.incomplet, a_fournir: m.aFournir, reservations: m.reservations })))
    .filter((l) => !a.mois || l.mois === String(a.mois));
  const ignores = ['domaine', 'type', 'theme', 'verdict', 'statut', 'q'].filter((k) => a[k]);
  if (ignores.length) enPlus.filtres_ignores = ignores;
  Object.assign(enPlus, {
    nuits_est: 'nuits de courte durée (arrivée incluse, départ exclu ; plus de 30 nuits = moyenne durée, à part) ; « complet » = chaque source du bien couvre le mois (sinon a_fournir)',
    biens: choisis.map((b) => ({ bien: b.bien, nom: b.nom, plateformes: b.plateformes, total: b.total, complet: b.complet, rouge: b.rouge, a_fournir: b.aFournir, a_verifier: b.aVerifier, alertes: b.alertes })),
    complet: choisis.every((b) => b.complet), a_prouver: r.valeur.a_prouver, couverture: r.valeur.couverture
  });
  return { lignes, enPlus };
}
