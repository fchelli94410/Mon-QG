// Lot C2-2b2 (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-2b2.md v2 relu « pro ») : cases de la liasse IS
// calculées par l'appli (compta/faits/liasse-entite.js › casesEntite, seule source) rangées en jeu « liasse-appli-<e> », sur demande
// du robot « Journal de banque » (POST /api/compta?op=liasseentite&entite=E&an=AAAA, compta/preuves/pieces-entite.mjs). Lit la base
// seulement (jeux « journal-<e> » et « liasse-<e> » de l'exercice) ; aucun document relu. Réponse en compteurs seulement (journal
// public du robot) : aucun montant ni nom.
import { creerFaits, stockageQgEtat, cleJeu, cleFin } from './_faits.js';
import { journalDe } from '../compta/faits/journal.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';
import { casesEntite, VERSION_LIASSE_ENTITE, STATUTS_R1, PHRASE_REPRIS_DEPOSE } from '../compta/faits/liasse-entite.js';
import { LIASSE_CASES, FORMULAIRES_LIASSE_IS, idCase } from '../compta/faits/liasse-cases.js';
import { LIASSE_IS } from './_config.js';
import { REGLES_ENTITE } from '../compta/faits/liasse-entite.js';
import { correctionsFiscales } from '../compta/faits/corrections-fiscales.js';
import { lignesCadreB } from '../compta/faits/lignes-cadre-b.js';
import { borneIs } from '../compta/faits/is-bornes.js';
import { arrondiEuro } from '../compta/preuves/liasse.js';
import { controleFormat, texteFormat } from '../compta/faits/liasse-format.js';
import { nomJeuDocuments } from './_compta_faits_documents.js';

/**
 * Lot FCI-32-5 : « liasse lue » = un seul document rangé et au moins une case ; seule règle, pour la liasse IS (exercice et exercice
 * précédent) et pour la comparaison de la TVA. Sinon la vraie cause, sans jamais choisir une case.
 * @param {any} v valeur du jeu « liasse-<e> » (ou null) @returns {{ lue: boolean, raison: string | null }}
 */
export function liasseLue(v) {
  if (!v) return { lue: false, raison: 'jeu liasse-<entité> de l\'exercice absent' };
  if (!Array.isArray(v.docs) || v.docs.length !== 1) return { lue: false, raison: Array.isArray(v.docs) && v.docs.length > 1 ? 'plusieurs liasses rangées' : 'aucune liasse rangée' };
  if (!v.cases || !Object.keys(v.cases).length) return { lue: false, raison: 'aucune case lue' };
  return { lue: true, raison: null };
}

/**
 * Lot liasse-chelsy-ameliorations-1 : pièces du loyer de l'entité (config/liasse-entite-regles.json › loyers) : clés des jeux
 * « documents-<e>-<entrée> » de l'exercice (fraîcheur) et documents contrôlés { sha, effet } d'un jeu complet. Aucune entrée : rien lu.
 * @param {number} an @param {string} E @param {any} faits @returns {Promise<{ cles: (string | null)[], pieces: { sha: string, effet: string | null }[] | null }>}
 */
async function piecesLoyer(an, E, faits) {
  const entrees = [...new Set(((REGLES_ENTITE.loyers.entites || {})[E] || []).map((/** @type {any} */ x) => String(x.entree)))].sort();
  if (!entrees.length) return { cles: [], pieces: null };
  const jeux = await Promise.all(entrees.map((id) => faits.jeuActif(nomJeuDocuments(E, id), an)));
  const pieces = jeux.flatMap((j) => (j && j.valeur && j.valeur.complet === true && Array.isArray(j.valeur.docs) ? j.valeur.docs : [])
    .filter((/** @type {any} */ x) => Array.isArray(x.a_prouver) && !x.a_prouver.length && x.annee === String(an))
    .map((/** @type {any} */ x) => ({ sha: String(x.doc).split(':')[1] || '', effet: typeof x.effet === 'string' ? x.effet : null })));
  return { cles: jeux.map((j) => (j ? j.cle : null)), pieces };
}

/**
 * @param {number} an @param {string} entite
 * @param {{ faits?: ReturnType<typeof creerFaits>, maintenant?: Date, cfg?: any }} [d]
 */
export async function rangerLiasseEntite(an, entite, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const E = String(entite || '').toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,19}$/.test(E)) return { ok: false, erreur: 'entité illisible' };
  const cfg = d.cfg || journalDe(E);
  if (!cfg) return { ok: false, erreur: 'entité sans configuration du journal' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const e = E.toLowerCase();
  // lot C2-FG1b-1 : jeu jur (attestation, statuts) pour les conditions PME
  const [jo, li, sc, ju, l1] = await Promise.all([faits.jeuActif(`journal-${e}`, an), faits.jeuActif(`liasse-${e}`, an), faits.jeuActif(`sci-${e}`, an), faits.jeuActif(`jur-${e}`, an), faits.jeuActif(`liasse-${e}`, an - 1)]);
  const journal = jo && jo.valeur ? jo.valeur : null;
  // lots C2-2b3a / 2b3b-1 : lignes des corrections fiscales (entité avec SCI ou don en config, ou produit d'impôt au journal)
  const corr = correctionsFiscales({ an, cfg, journal, sci: sc && sc.valeur ? sc.valeur : null, sciCle: sc ? sc.cle : null });
  // lot rf-lignes-1 : lignes du cadre B tirées des comptes (journal de l'appli et grand livre du cabinet), après les lignes existantes ;
  // toujours présentes : chaque case d'entrée du cadre B a une ligne (montant, 0 prouvé, ou sans montant avec sa raison)
  const corrections = { lignes: [...corr.lignes, ...lignesCadreB({ journal, existantes: corr.lignes })] };
  // plaquette lue = une seule plaquette rangée et ses cases présentes ; sinon (aucune, deux) : non lue, ses raisons gardées
  const lv = li && li.valeur ? li.valeur : null;
  const lue = liasseLue(lv).lue; // lot FCI-32-5 : règle partagée (aussi pour la TVA, api/_compta_faits_tva.js)
  // lot chelsyC2-isb : borne haute du résultat fiscal (impôt nul établi) ; seulement si un réglage od.is_bornes existe
  const borne = cfg.od && cfg.od.is_bornes ? borneIs({ an, cfg, journal, sci: sc && sc.valeur ? sc.valeur : null, sciCle: sc ? sc.cle : null }) : null;
  // lot deficits-is-1 : plaquette de l'exercice précédent (982 = 870 précédente ; 356 : lignes 352 et 370 précédentes) ; même règle « lue »
  const v1 = l1 && l1.valeur ? l1.valeur : null;
  const lue1 = liasseLue(v1).lue;
  // plaquette lue : jugée case par case (son « a_prouver » ne bloque pas, comme pour la plaquette de l'exercice) ; non lue : ses raisons bloquent
  const n1 = !v1 ? null : lue1 ? { cases: v1.cases, a_prouver: [] } : { cases: {}, a_prouver: Array.isArray(v1.a_prouver) && v1.a_prouver.length ? v1.a_prouver : ['aucune ou plusieurs plaquettes rangées'] };
  // lot liasse-chelsy-ameliorations-1 : pièces du loyer lues et contrôlées (jeux « documents-<e>-<entrée> » complets de l'exercice,
  // documents sans « à prouver ») : empreinte et date d'effet lues, jamais recalculées
  const { cles: clesLoyer, pieces } = await piecesLoyer(an, E, faits);
  const r = casesEntite({ an, cfg, journal, liasse: lue ? lv : null, regles: LIASSE_IS, corrections, jur: ju && ju.valeur ? ju.valeur : null, borne, raisonPlaquette: lv && !lue && Array.isArray(lv.a_prouver) ? lv.a_prouver : null, n1, entite: E, pieces });
  // lot e65-branche : chaque case de la liste du millésime an+1 présente avec un statut (format seulement, jamais une preuve)
  const format = controleFormat({ cases: r.cases }, an);
  const aProuverPlaquette = lv && !lue && Array.isArray(lv.a_prouver) && lv.a_prouver.length ? [...lv.a_prouver] : r.a_prouver_plaquette;
  const contenu = {
    regle: 'cases de la liasse IS calculées depuis la balance du journal de l\'entité (casesEntite), comparées à la plaquette du cabinet (à comparer, jamais une preuve) ; statuts juste, repris-n-1 (égal, appuyé sur un solde de départ repris des comptes approuvés, jamais prouvé), a-prouver, ecart, erreur-cabinet, illisible',
    version_code: VERSION_LIASSE_ENTITE, entite: E, sources: { journal: jo ? jo.cle : null, liasse: li ? li.cle : null, liasse_n1: l1 ? l1.cle : null, jur: ju ? ju.cle : null, ...(corrections && cfg.od && cfg.od.sci ? { sci: sc ? sc.cle : null } : {}), ...(clesLoyer.length ? { pieces_loyer: clesLoyer } : {}) },
    controles: r.controles, causes_globales: r.causes_globales, cases: r.cases, compteur: r.compteur, a_prouver_plaquette: aProuverPlaquette,
    ...(r.corrections ? { corrections: r.corrections } : {}), ...(r.non_a_fournir ? { non_a_fournir: r.non_a_fournir } : {}), impot: r.impot, resultat_avant_is: r.resultat_avant_is, format
  };
  const mot = `liasse-appli-${e}`;
  const jeu = /** @type {[string, any]} */ ([cleJeu(mot, an, contenu), contenu]);
  const actif = await faits.jeuActif(mot, an);
  const deja = !!actif && actif.cle === jeu[0];
  const ecrites = deja ? 0 : (await faits.ajouter([jeu, [cleFin(mot, an, d.maintenant || new Date()), { jeu: jeu[0], version_code: VERSION_LIASSE_ENTITE, cases: Object.keys(r.cases).length }]])).ecrites;
  const p = r.compteur.par_statut;
  return {
    ok: true, deja, total: Object.keys(r.cases).length, justes: r.compteur.justes, a_prouver: p['a-prouver'], repris: p[REPRIS], ecarts: p.ecart, illisibles: p.illisible,
    sans_cause: r.compteur.sans_cause, causes_globales: r.causes_globales.length, journal: !!journal, plaquette: lue, ecrites, format: texteFormat(format)
  };
}

/**
 * Lot C2-2b2b-1 (22/12/2026, plan refaire-zero/chelsy/plan-c2-2b2b-1.md v2 relu « pro ») : chercher_base, table « liasse » avec un
 * domaine d'entité : lignes du jeu actif « liasse-appli-<e> », une par case de la liste commune, sans aucun calcul (lecture du jeu ;
 * fraîcheur = comparaison des clés des jeux sources). Limites : un changement des règles, ou un FEC ou un journal refusé au dernier
 * passage (l'ancien journal reste actif), n'est pas vu ici ; le robot le dit dans sa ligne (::error:: journal) et recalcule au passage suivant. Valeurs en euros arrondis : aucune somme rendue.
 * @param {number} an @param {string} entite @param {any} a @param {string} q @param {ReturnType<typeof creerFaits> | null} faits @param {any} [cfgE] réglage de l'entité (essais)
 */
/** lot chelsy-c2-compteur : jeu périmé = étape 38 non montrée (aucune case dite en attente sur une raison périmée) */
const ETAPE38_PERIMEE = Object.freeze({ a_jour: false, justes: null, en_attente: null, bloquantes: null, total: null, affichage: 'calcul à refaire : relancer le robot « Journal de banque »', papiers: [], bloquantes_ids: [], segments_hors_liste: [] });
export async function chercherLiasseEntite(an, entite, a, q, faits, cfgE = undefined) {
  if (!faits) return { erreur: 'base des faits pas branchée' };
  if (a.statut && !STATUTS_R1.includes(String(a.statut))) return { erreur: `statut inconnu : ${STATUTS_R1.join(', ')}` };
  if (a.type && !FORMULAIRES_LIASSE_IS.includes(String(a.type))) return { erreur: `type = formulaire de la liasse : ${FORMULAIRES_LIASSE_IS.join(', ')}` };
  const max = Math.min(2000, Math.max(1, Number(a.max) || 200));
  /** @type {Record<string, any>} */ const enPlus = { somme: null, somme_centimes: null, somme_non_verifiee: null, somme_non_verifiee_centimes: null, nombre_non_verifie: null,
    montants: 'euros arrondis (appli = journal de l\'appli ; cabinet = plaquette lue, à comparer seulement) ; aucune somme', ordre_statuts: STATUTS_R1 };
  const ignores = ['bien', 'mois', 'verdict'].filter((k) => a[k]);
  if (ignores.length) enPlus.filtres_ignores = ignores;
  const e = String(entite).toLowerCase();
  const [actif, jo, li, sc, ju, l1] = await Promise.all([faits.jeuActif(`liasse-appli-${e}`, an), faits.jeuActif(`journal-${e}`, an), faits.jeuActif(`liasse-${e}`, an), faits.jeuActif(`sci-${e}`, an), faits.jeuActif(`jur-${e}`, an), faits.jeuActif(`liasse-${e}`, an - 1)]);
  if (!actif) return { lignes: [], enPlus: { ...enPlus, jeu: null, note: 'aucun passage du robot « Journal de banque » avec plaquette réglée pour cette entité et cet exercice' } };
  const v = actif.valeur, src = v.sources || {};
  /** @type {string[]} */ const perimes = [];
  if (src.journal !== (jo ? jo.cle : null)) perimes.push('journal de l\'exercice rangé à nouveau depuis le calcul');
  if (src.liasse !== (li ? li.cle : null)) perimes.push('plaquette rangée à nouveau depuis le calcul');
  if ('liasse_n1' in src && src.liasse_n1 !== (l1 ? l1.cle : null)) perimes.push('plaquette de l\'exercice précédent rangée à nouveau depuis le calcul'); // lot deficits-is-1
  if ('sci' in src && src.sci !== (sc ? sc.cle : null)) perimes.push('comptes des SCI rangés à nouveau depuis le calcul');
  if ('jur' in src && src.jur !== (ju ? ju.cle : null)) perimes.push('pièces juridiques rangées à nouveau depuis le calcul');
  if ('pieces_loyer' in src && JSON.stringify(src.pieces_loyer) !== JSON.stringify((await piecesLoyer(an, String(entite).toUpperCase(), faits)).cles)) perimes.push('pièces du loyer rangées à nouveau depuis le calcul'); // lot liasse-chelsy-ameliorations-1
  if (v.version_code !== VERSION_LIASSE_ENTITE) perimes.push(`calcul d'une autre version (${v.version_code})`);
  const aJour = !perimes.length;
  const cfgR = cfgE === undefined ? journalDe(String(entite).toUpperCase()) : cfgE;
  const repris = !!(cfgR && cfgR.liasse_repris === true);
  const rjs = [...new Set(Object.values(v.cases || {}).map((/** @type {any} */ c) => c.raison_juge))];
  const liste = new Set(LIASSE_CASES.cases.map((c) => idCase(c.formulaire, c.case)));
  const bas = (/** @type {any} */ x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const lignes = LIASSE_CASES.cases.map((lc) => {
    const id = idCase(lc.formulaire, lc.case), x = (v.cases || {})[id], type = lc.type || 'montant';
    const l = x ? { case: id, formulaire: lc.formulaire, code: lc.case, libelle: lc.libelle, type_valeur: type, appli: x.appli, cabinet: x.imprime, unite: type === 'montant' ? 'euros arrondis' : type, statut: x.statut, raison: x.raison, cause: x.cause ?? null, juge: x.juge }
      : { case: id, formulaire: lc.formulaire, code: lc.case, libelle: lc.libelle, type_valeur: type, appli: null, cabinet: null, unite: type === 'montant' ? 'euros arrondis' : type, statut: null, raison: 'case absente du jeu (liste commune changée depuis le calcul) : relancer le robot', cause: null, juge: null };
    if (x && rjs.length > 1) Object.assign(l, { raison_juge: x.raison_juge });
    if (x && x.non_a_fournir === true) Object.assign(l, { non_a_fournir: true }); // lot liasse-chelsy-ameliorations-1 : case non due, jamais montrée comme due
    // lot FCI-repris-depose-1 : montant de la plaquette repris à part, seulement avec le réglage liasse_repris
    if (repris) Object.assign(l, { repris_depose: !x ? { euros: null, repris_raison: 'case absente du jeu' } : !aJour ? { euros: null, repris_raison: 'jeu périmé : relancer le robot « Journal de banque »' } : x.repris_depose || { euros: null, repris_raison: 'champ absent : relancer le robot « Journal de banque »' } });
    return aJour ? l : { ...l, perime: true };
  }).filter((l) => (!a.statut || l.statut === a.statut) && (!a.theme || l.case === a.theme || l.formulaire === a.theme) && (!a.type || l.formulaire === a.type)
    && (!q || q.split(/\s+/).filter(Boolean).every((m) => bas([l.case, l.libelle, l.raison].join(' ')).includes(m))));
  Object.assign(enPlus, { jeu: actif.cle, a_jour: aJour, ...(aJour ? {} : { raisons_perime: perimes, note: 'statuts calculés sur un journal ou une plaquette antérieurs, ou par une autre version : relancer le robot « Journal de banque »' }),
    compteur: aJour || !v.compteur ? v.compteur : { ...v.compteur, etape38: ETAPE38_PERIMEE }, resultat_avant_is: v.resultat_avant_is || null, causes_globales: v.causes_globales, controles: v.controles, a_prouver_plaquette: v.a_prouver_plaquette, sources: src, ...(rjs.length === 1 ? { raison_juge: rjs[0] } : {}),
    hors_liste: Object.keys(v.cases || {}).filter((id) => !liste.has(id)), ...(v.non_a_fournir ? { non_a_fournir: v.non_a_fournir } : {}),
    ...(repris ? { reprise: { phrase: PHRASE_REPRIS_DEPOSE, cases_reprises: aJour && v.compteur && Number.isInteger(v.compteur.repris_depose) ? v.compteur.repris_depose : null, justes: v.compteur ? v.compteur.justes : null } } : {}),
    impot: v.impot ? { ...v.impot, euros: Number.isInteger(v.impot.centimes) ? arrondiEuro(v.impot.centimes) : null, compte_444: { ...v.impot.compte_444, euros: v.impot.compte_444.centimes === null ? null : arrondiEuro(v.impot.compte_444.centimes) }, ...(aJour ? {} : { perime: true, centimes: null, ...('montants' in v.impot ? { montants: null, partiel: null } : {}), euros: null, statut: 'a-prouver', texte: null, raison: 'impôt calculé sur un journal ou une plaquette antérieurs : relancer le robot « Journal de banque »' }) }
      : { centimes: null, euros: null, statut: null, raison: `statut de l'IS absent du jeu (calcul d'une autre version : ${v.version_code}) : relancer le robot`, compte_444: null },
    ...(Array.isArray(v.corrections) ? { corrections: v.corrections.map((/** @type {any} */ l) => ({ ...(l.sci ? { sci: l.sci } : {}), motif: l.motif, case: l.case, ...(l.dont ? { dont: l.dont } : {}), appli: l.centimes === null ? null : arrondiEuro(l.centimes), unite: 'euros arrondis', raison: l.raison, ...(aJour ? {} : { perime: true }) })) } : {}), ...(lignes.length > max ? { coupe: `liste coupée à ${max} lignes (nombre sur toutes ; max ≥ ${LIASSE_CASES.cases.length} pour tout voir)` } : {}) });
  return { lignes, enPlus };
}
