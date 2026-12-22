// Lot 38 (21/12/2026, métrique 13 du tableau pro, conception v3.1 relue « pro ») : suivi de la liasse calculée par l'appli.
//   liasseAJour : UNE règle de fraîcheur (base-liasse suit la banque, les liens, le FEC rangé, la liasse déposée, l'an dernier,
//     l'accusé et les prêts en base), partagée par l'écran (chercher_base, table « liasse ») et par les mesures ;
//   historiqueLiasse : jeu « liasse » de l'exercice (aucun montant : version, entrées, compteurs, cases prouvées) écrit après
//     base-liasse, avec une fin chaque fois que le jeu actif diffère (A→B→A = 3 fins) ;
//   nonRegression : prouvées(t−1) ⊆ prouvées(t), sauf baisse écrite dans config/tableau-pro.json › baisses ET liée à un choix
//     comptable jugé « pro » (config/decisions-compta.json), avec changement de version ou d'entrées. Fonctions pures sauf l'écriture.
import { cleJeu, cleFin } from './_faits.js';

/** identifiant d'une case (formulaire + case), jamais de montant */
export const idCase = (/** @type {any} */ x) => `${x.formulaire}|${x.case}`;

/**
 * @param {any} l base-liasse:<an>
 * @param {{ version: string, b: any, li: any, jeuFec: { cle: string } | null, jg: any, jp: any, ja: any, jr: any, finLmnp?: string | null, f2031?: string | null }} e
 *   f2031 : clé du jeu actif de la 2031 lue (lot A-5c-2), null = aucun ; différente de celle rangée = périmée
 *   finLmnp : empreinte canonique actuelle des sources de fin_lmnp (compta/preuves/fin-lmnp.js › signatureFinLmnp, lot A-5a-1b),
 *   chaîne comparée à celle rangée (fin_lmnp.sources_sha), jamais un objet relu de jsonb ; différente, absente ou panne de lecture
 *   (null) = périmée ; fin_lmnp rangé en erreur n'affiche rien de prouvé, et son empreinte est comparée aussi (lot A-5a-1c : en erreur,
 *   une source changée = périmée ; le texte de l'erreur, même vide, ne compte pas)
 * @returns {{ ok: true } | { ok: false, raison: 'absente' | 'perimee' }}
 */
export function liasseAJour(l, { version, b, li, jeuFec, jg, jp, ja, jr, finLmnp, f2031 }) {
  if (!l || !Array.isArray(l.cases) || l.version !== version) return { ok: false, raison: 'absente' };
  if (!b || !li || l.banque_maj !== b.maj || l.maj !== li.maj || !jeuFec || l.fec_jeu !== jeuFec.cle || (l.juge_sha || null) !== (jg ? jg.sha256 : null)
    || JSON.stringify(l.juge ? l.juge.plus_recentes : []) !== JSON.stringify(jg ? jg.plus_recentes || [] : [])
    || (l.prec_sha || null) !== (jp ? jp.sha256 : null) || (l.accuse_sha || null) !== (ja ? ja.sha256 || null : null) || (l.prets_sig || null) !== (jr ? jr.sig || null : null)
    || (f2031 !== undefined && (l.f2031_jeu || null) !== f2031)
    || (finLmnp !== undefined && (typeof finLmnp !== 'string' || !l.fin_lmnp || l.fin_lmnp.sources_sha !== finLmnp))) return { ok: false, raison: 'perimee' };
  return { ok: true };
}

/**
 * Contenu du jeu « liasse » : version, entrées (empreintes), compteurs par statut, cases prouvées en deux listes :
 * par le journal de l'appli (montant prouvé en centimes) et « sans écriture » (aucune écriture ni à-nouveau dans le FEC du cabinet).
 * @param {any} l base-liasse:<an>
 */
export function contenuLiasse(l) {
  const cases = Array.isArray(l && l.cases) ? l.cases : [];
  const statuts = /** @type {Record<string, number>} */ ({});
  for (const x of cases) statuts[String(x.statut)] = (statuts[String(x.statut)] || 0) + 1;
  const prouvees = cases.filter((x) => x.statut === 'prouvee');
  const tri = (/** @type {any[]} */ t) => t.map(idCase).sort();
  return {
    regle: 'liasse de l\'exercice : case juste = statut « prouvee » seulement ; « journal » = montant prouvé par le journal de l\'appli (banque et pièces) ; « sans_ecriture » = aucune écriture ni à-nouveau dans le FEC du cabinet sur les comptes de la case',
    version: String(l && l.version), fec_jeu: l && l.fec_jeu || null, ecarts_version: l && l.ecarts_version || null, juge_sha: l && l.juge_sha || null,
    prec_sha: l && l.prec_sha || null, accuse_sha: l && l.accuse_sha || null, prets_sig: l && l.prets_sig || null,
    compteurs: { cases: cases.length, prouvees: prouvees.length, prouvees_journal: prouvees.filter((x) => Number.isInteger(x.prouve_centimes)).length,
      prouvees_sans_ecriture: prouvees.filter((x) => !Number.isInteger(x.prouve_centimes)).length, statuts },
    prouvees_journal: tri(prouvees.filter((x) => Number.isInteger(x.prouve_centimes))),
    prouvees_sans_ecriture: tri(prouvees.filter((x) => !Number.isInteger(x.prouve_centimes)))
  };
}

/**
 * Jeu + fin à écrire (fin seulement si le jeu actif diffère). Fonction pure.
 * @param {number} an @param {any} l @param {{ cle: string } | null} actif @param {Date} maintenant
 */
export function jeuLiasse(an, l, actif, maintenant) {
  const contenu = contenuLiasse(l);
  const jeu = /** @type {[string, any]} */ ([cleJeu('liasse', an, contenu), contenu]);
  if (actif && actif.cle === jeu[0]) return { jeu, fin: null };
  return { jeu, fin: /** @type {[string, any]} */ ([cleFin('liasse', an, maintenant), { jeu: jeu[0], precedent: actif ? actif.cle : null, version: contenu.version, prouvees: contenu.compteurs.prouvees, cases: contenu.compteurs.cases }]) };
}

/**
 * Écrit l'historique (jeu + fin) avec sa propre erreur : un échec ne touche jamais base-liasse ni son statut.
 * @param {any} faits api/_faits.js creerFaits(...) ou null (dépôt de test sans faits) @param {number} an @param {any} l @param {Date} [maintenant]
 */
export async function historiqueLiasse(faits, an, l, maintenant = new Date()) {
  if (!faits) return { ecrites: 0 };
  try {
    const actif = await faits.jeuActif('liasse', an);
    const h = jeuLiasse(an, l, actif, maintenant);
    return { ecrites: h.fin ? (await faits.ajouter([h.jeu, h.fin])).ecrites : 0 };
  } catch (e) { return { ecrites: 0, erreur_historique: String(/** @type {Error} */ (e).message).replace(/\d{5,}/g, '…').slice(0, 160) }; }
}

/**
 * Règle de non-régression entre deux jeux « liasse » successifs. Une case prouvée perdue n'est admise que si :
 * la version ou une entrée a changé, ET une baisse de config/tableau-pro.json › baisses nomme cette case (ou « * », seulement avec la
 * version visée) et un choix de config/decisions-compta.json dont le verdict est « pro ». Un gain ne masque jamais une perte.
 * @param {any} avant contenu du jeu précédent @param {any} apres contenu du nouveau jeu
 * @param {{ version?: string, cases: string[], choix: string }[]} baisses
 * @param {{ id: string, verdict?: string }[]} decisions
 * @returns {{ ok: boolean, perdues: string[], admises: string[], refusees: string[] }}
 */
export function nonRegression(avant, apres, baisses = [], decisions = []) {
  if (!avant) return { ok: true, perdues: [], admises: [], refusees: [] };
  const toutes = (/** @type {any} */ c) => new Set([...(c.prouvees_journal || []), ...(c.prouvees_sans_ecriture || [])]);
  const a = toutes(avant), b = toutes(apres);
  const perdues = [...a].filter((x) => !b.has(x)).sort();
  const cles = ['version', 'fec_jeu', 'ecarts_version', 'juge_sha', 'prec_sha', 'accuse_sha', 'prets_sig'];
  const change = cles.some((k) => (avant[k] ?? null) !== (apres[k] ?? null));
  const pro = new Set(decisions.filter((d) => d && d.verdict === 'pro').map((d) => d.id));
  const admise = (/** @type {string} */ c) => change && baisses.some((x) => x && pro.has(x.choix) && (!x.version || x.version === apres.version) && Array.isArray(x.cases) && (x.cases.includes(c) || (x.cases.includes('*') && !!x.version)));
  const admises = perdues.filter(admise), refusees = perdues.filter((c) => !admise(c));
  return { ok: !refusees.length, perdues, admises, refusees };
}
