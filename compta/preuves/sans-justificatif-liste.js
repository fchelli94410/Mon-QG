// Lot SJ-2c (23/12/2026) : ce que l'écran « Valider sans justificatif » peut montrer, à partir du journal LMNP déjà rangé. Rien n'est
// recalculé ni jugé ici : refus, causes et totaux viennent du journal (sans-justificatif.js), la trace de la recherche du robot
// « Classement » (recherche-papier.js). Un journal qui n'est plus à jour donne un code, jamais un ancien total ni une liste vide.
// Appli mise à jour depuis le calcul, juge des pièces compris, mêmes données (lots liste-ouverte-1 et 2) : la liste reste ouverte, totaux tus ; le calcul suivant rejuge tout.
// Une dépense = une ligne de banque : deux paiements pareils ne sont jamais réunis. Fonctions pures. Cas : docs/lancements/LOT-SJ-2c.json.
import { rangement } from './groupes-depenses.js';
import { net } from './sans-justificatif.js';
import { cleLigne, controlerRecherche } from './recherche-papier.js';

/** raisons du journal qui rendent un total faux ou incomplet : charges et attente alors tues ; toute autre raison est rendue à côté */
export const TOTAUX_NON_SURS = Object.freeze(['aucune-ligne-de-banque', 'classement-non-fourni', 'moteur-faux', 'banque-non-controlee', 'releve-manquant-ou-en-double', 'solde-fourni-different-du-releve', 'lignes-illisibles', 'lignes-en-double',
  'classement-en-trop', 'classement-en-double', 'detail-de-carte-illisible', 'ecritures-refusees', 'a-nouveaux-non-fournis', 'ecritures-de-fin-d-annee-non-fournies', 'fin-annee-en-erreur', 'liasse-absente', 'liasse-perimee',
  ...['plateformes', 'gerants', 'conciergerie', 'tva-commissions'].flatMap((x) => [`${x}-en-erreur`, `${x}-refusees`]), 'autre-profil-en-erreur', 'attente-incoherente', 'charges-incoherentes', 'amortissements-superieurs']);
// « autre-profil-refusees » (année sans facture annuelle de conciergerie) reste une réserve : sinon une telle année ne montrerait jamais ses totaux ; loyers absents dits à côté
/** entrées du journal que « à jour » ne compare pas : rattrapées par le calcul de nuit */
export const LIMITES = Object.freeze(['liasse', 'fec', 'gerants', 'plateformes', 'autre-profil', 'conciergerie', 'tva-commissions', 'releves', 'journal-de-banque', 'tableaux-de-pret', 'pieces', 'mises-a-part', 'papiers-lus']);
/** codes qui laissent la liste des dépenses lisible */
const LISIBLES = [null, 'appli-mise-a-jour', 'choix-a-calculer', 'totaux-non-surs'];
/** codes où un choix attend le prochain calcul : seuls les refus du dernier calcul encore valables sont dits */
const EN_ATTENTE = ['appli-mise-a-jour', 'choix-a-calculer'];
/** mots du juge des pièces qui disent qu'un document au même montant existe (les règles de lien s'y ajoutent) */
const DOCUMENT_VU = ['nom-non-date', 'montant-seul', 'plusieurs-biens', 'plusieurs-pieces', 'part-hors-bien-non-lue', 'quote-part', 'non-rapprochee'];
/** mots du juge compatibles avec « aucun document trouvé » ; tout autre mot, même nouveau = pas tous lus */
const RIEN_VU = ['aucune-piece', 'montant-dans-un-mail', 'mails-non-finis', 'mails-non-fouilles'];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** ligne examinée de la forme lue ici : un champ absent rendrait la dépense validable à tort @param {any} x */
const examineeOk = (x) => objet(x) && typeof x.ligne === 'string' && [x.code, x.refus_compter].every((c) => c === null || typeof c === 'string') && typeof x.plafond === 'boolean';
/** le journal dit quel programme et quels réglages l'ont calculé @param {any} src */
const programmeDit = (src) => /^[0-9a-f]{64}$/.test(src.reglages_sha) && Array.isArray(src.versions) && src.versions.length > 0 && src.versions.every((/** @type {any} */ x) => typeof x === 'string');
const memes = (/** @type {any} */ a, /** @type {any} */ b) => a != null && b != null && JSON.stringify(a) === JSON.stringify(b);

/**
 * Le journal rangé dit-il encore vrai ? Premier code gagnant ; reserves : raisons du journal qui n'empêchent pas de rendre les totaux.
 * @param {{ journal: any, tete: any, jeu: any, verdicts: any, decisions: { ok: boolean }, reglages: boolean }} e
 *   journal : clé base-journal-lmnp ; tete : sourcesComparees d'aujourd'hui ; jeu : valeur du jeu « classement » ; reglages : bloc sans_justificatif présent
 * @returns {{ a_jour: boolean, code: string | null, reserves: { code: string, nombre?: number }[] }}
 */
export function etatDuJournal({ journal: v, tete, jeu, verdicts, decisions, reglages }) {
  const non = (/** @type {string} */ code, /** @type {any[]} */ reserves = []) => ({ a_jour: false, code, reserves });
  if (!decisions.ok) return non('decisions-illisibles');
  if (v === null || v === undefined) return non('pas-calcule');
  if (objet(v) && v.erreur !== undefined) return non('journal-en-erreur');
  if (!reglages) return non('reglages-absents');
  const j = objet(v) ? v.journal : null, s = objet(j) ? j.sans_justificatif : null, src = objet(v) ? v.sources : null;
  if (!objet(s) || !objet(src) || ![s.examinees, s.comptees, s.non_comptees, s.refusees, j.raisons, v.raisons].every(Array.isArray) || !s.examinees.every(examineeOk) || !programmeDit(src)) return non('a-recalculer');
  if (!objet(jeu) || !Array.isArray(jeu.lignes) || !verdicts.ok || !['classement', 'verdicts_sha', 'lignes_sha'].every((k) => memes(src[k], tete[k]))) return non('a-recalculer');
  const raisons = [...j.raisons, ...v.raisons], reserves = raisons.filter((x) => !TOTAUX_NON_SURS.includes(x?.code)).map((x) => ({ code: String(x?.code), ...(Number.isSafeInteger(x?.nombre) ? { nombre: x.nombre } : {}) }));
  if (verdicts.autre_version || !memes(src.reglages_sha, tete.reglages_sha) || !memes(src.versions, tete.versions)) return non('appli-mise-a-jour', reserves);
  if (!memes(src.decisions_sha, tete.decisions_sha)) return non('choix-a-calculer', reserves);
  if (reserves.length !== raisons.length || !objet(s.charges) || !objet(s.attente)) return non('totaux-non-surs', reserves);
  return { a_jour: true, code: null, reserves };
}

/** résultat rangé par le robot, contrôlé, séparé de la date mise au rangement (api/_compta_recherche.js) ; null si absent ou d'une autre forme @param {any} r recherche-papier:<an> @param {any} juge config/pieces-juge.json @returns {{ le: string, resultat: any } | null} */
export function rechercheRangee(r, juge) {
  if (!objet(r) || typeof r.le !== 'string' || Number.isNaN(Date.parse(r.le))) return null;
  const { le, ...resultat } = r;
  return controlerRecherche(resultat, juge) ? { le, resultat } : null;
}

/** la même, prête à lire par ligne @param {any} r recherche-papier:<an> @param {any} juge config/pieces-juge.json */
export function lireRecherche(r, juge) {
  const x = rechercheRangee(r, juge);
  if (!x) return null;
  const { le, resultat: v } = x;
  return { le, dossiers: v.dossiers, vus: new Set([...DOCUMENT_VU, ...juge.regles.map((/** @type {any} */ x) => x.id)]), parId: new Map(v.lignes.map((/** @type {any} */ l) => [l.id, l])) };
}

/**
 * Recherche effectuée pour une ligne. « rien » seulement si elle est finie. Une pièce citée par le juge des pièces passe avant le robot :
 * il regarde aussi les documents des sociétés et du perso.
 * @param {{ id: string, date: string, montant: number, libelle: string }} ligne @param {any} verdicts verdictsDeLaListe @param {ReturnType<typeof lireRecherche>} r
 * @returns {{ le: string | null, mails: 'montant-trouve' | 'rien' | 'pas-finie' | 'pas-faite', documents: 'possible' | 'rien' | 'pas-tous-lus' | 'pas-faite' }}
 */
export function recherche(ligne, verdicts, r) {
  const vs = (verdicts.ok && verdicts.parLigne.get(String(ligne.id))) || [], citee = vs.some((/** @type {any} */ v) => Array.isArray(v.pieces) && v.pieces.length > 0);
  const lue = r ? r.parId.get(ligne.id) : null, x = lue && lue.ligne === cleLigne(ligne) ? lue : null;
  if (!r || !x) return { le: null, mails: 'pas-faite', documents: citee ? 'possible' : 'pas-faite' };
  const documents = citee || r.vus.has(x.etat) ? 'possible' : r.dossiers && vs.length === 1 && RIEN_VU.includes(x.etat) ? 'rien' : 'pas-tous-lus';
  return { le: r.le, mails: x.avec > 0 ? 'montant-trouve' : x.complet && x.close ? 'rien' : 'pas-finie', documents };
}

/** logement des réglages que nomme une ligne (identifiant, nom ou nom court, à la casse, aux accents et aux signes près), ou null @param {any[]} biens @param {any} nom */
const logementNomme = (biens, nom) => (nom ? biens.find((b) => b && [b.id, b.nom, b.nomCourt].some((n) => n && net(n) === net(nom))) ?? null : null);

/**
 * Dépenses examinées par le journal, ni mises à part ni décidées aujourd'hui ; null si l'une n'a pas sa ligne au classement ou en banque.
 * @param {{ examinees: any[], jeu: any, banque: any[], verdicts: any, decisions: Record<string, any>, natures: any[], recherches: ReturnType<typeof lireRecherche>, biens?: any[], plafond?: number, groupes?: any, journaux?: any }} e groupes : config/groupes-depenses.json (absent = pas de rangement) ; journaux : noms des banques ; biens : logements des réglages ; plafond : celui du jour, en plus de celui du calcul
 * @returns {any[] | null}
 */
export function depensesATrancher({ examinees, jeu, banque, verdicts, decisions, natures, recherches, biens = [], plafond = Infinity, groupes = null, journaux = {} }) {
  const classees = new Map(jeu.lignes.map((/** @type {any} */ l) => [String(l?.id), l])), enBanque = new Map(banque.map((l) => [String(l?.id), l]));
  if (!examinees.every((x) => classees.has(x.ligne) && enBanque.has(x.ligne))) return null;
  return examinees.filter((x) => !x.a_part && !x.papier_lu && !Object.hasOwn(decisions, x.ligne)).map((x) => {
    const l = classees.get(x.ligne), libelle = enBanque.get(x.ligne).libelle ?? null, auDessus = x.plafond || -l.montant > plafond, permises = x.code || x.refus_compter ? [] : natures.filter((n) => n.compte && !(auDessus && n.plafond));
    const d = { id: x.ligne, date: l.date, date_achat: l.date_achat ?? null, montant: l.montant, libelle, bien: l.bien ?? null, logement_id: logementNomme(biens, l.bien)?.id ?? null, code: x.code ?? null, refus_compter: x.refus_compter ?? null, natures: permises.map((n) => n.id),
      recherche: recherche({ id: x.ligne, date: l.date, montant: l.montant, libelle: String(libelle ?? '') }, verdicts, recherches) };
    return groupes ? { ...d, ...rangement(d, { regle: l.regle, banque: journaux[l.compte]?.lib ?? null }, groupes) } : d;
  }).sort((a, b) => Number(!!a.code) - Number(!!b.code) || a.montant - b.montant || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.id < b.id ? -1 : 1));
}

/** recherche du jour d'une ligne déjà tranchée ; null si elle n'est plus au classement ou en banque @param {any} jeu @param {any[]} banque @param {any} verdicts @param {ReturnType<typeof lireRecherche>} r */
export function rechercheDuJour(jeu, banque, verdicts, r) {
  const classees = new Map((jeu && Array.isArray(jeu.lignes) ? jeu.lignes : []).map((/** @type {any} */ l) => [String(l?.id), l])), enBanque = new Map(banque.map((l) => [String(l?.id), l]));
  return (/** @type {string} */ id) => { const l = classees.get(id), b = enBanque.get(id); return l && b ? recherche({ id, date: l.date, montant: l.montant, libelle: String(b.libelle ?? '') }, verdicts, r) : null; };
}

/** refus du dernier calcul encore valables quand un autre choix attend le prochain : ceux des choix pas touchés depuis @param {any} s @param {Record<string, any>} decisions @param {any} maj date du journal */
export const refusEncoreValables = (s, decisions, maj) => ({ comptees: [], non_comptees: [], refusees: s.refusees.filter((/** @type {any} */ x) => { const d = Object.hasOwn(decisions, x.ligne) ? Date.parse(decisions[x.ligne].le) : NaN; return d <= Date.parse(maj); }) });

/** décisions rangées et ce que le journal en a fait ; s absent (journal pas à jour) = toutes « pas-calculee »
 * @param {Record<string, any>} decisions @param {any} s journal.sans_justificatif @param {(id: string) => any} duJour rechercheDuJour */
export function decisionsVues(decisions, s, duJour) {
  const ids = (/** @type {any[]} */ l) => new Set(l.map((x) => x.source)), comptees = ids(s ? s.comptees : []), non = ids(s ? s.non_comptees : []), refus = new Map((s ? s.refusees : []).map((/** @type {any} */ x) => [x.ligne, x.code]));
  return Object.entries(decisions).map(([id, d]) => ({ id, ...Object.fromEntries(['choix', 'compte', 'date', 'date_achat', 'montant', 'libelle', 'bien', 'nature', 'annee_charge', 'recherche', 'le', 'groupe'].map((k) => [k, d[k] ?? null])), recherche_du_jour: duJour(id),
    etat: refus.has(id) ? 'refusee' : comptees.has(id) ? 'comptee' : non.has(id) ? 'pas-comptee' : 'pas-calculee', code: refus.get(id) ?? null }));
}

/** logements que l'utilisateur peut désigner : ceux des réglages, sauf ceux dont la part privée n'est pas prouvée @param {any[]} biens @param {string[]} aPart biensAPart */
export function biensProposes(biens, aPart) {
  const exclus = new Set(aPart.map(net));
  return biens.filter((b) => b && b.type === 'bien' && ![b.id, b.nom, b.nomCourt].some((n) => n && exclus.has(net(n)))).map((b) => ({ id: b.id, nom: b.nomCourt || b.nom || b.id }));
}

/** un papier possible que l'utilisateur doit avoir regardé */
const aRegarder = (/** @type {any} */ r) => r.mails === 'montant-trouve' || r.documents === 'possible';
const memeRecherche = (/** @type {any} */ a, /** @type {any} */ b) => objet(a) && ['le', 'mails', 'documents'].every((k) => (a[k] ?? null) === b[k]);

/**
 * Décision à ranger pour une demande de l'utilisateur, ou le code du refus. Les valeurs de la ligne viennent de la base, jamais de la
 * demande. Mêmes motifs que le juge du journal, plus deux propres à l'écran : a-regarder, recherche-pas-faite.
 * @param {{ demande: any, an: number, depenses: any[], jeu: any, biens: any[], proposes: { id: string }[], le: string }} e
 *   depenses : toutes les lignes examinées, tranchées ou non ; biens : logements des réglages ; proposes : biensProposes
 * @returns {{ code: string, decision?: undefined } | { decision: any, code?: undefined }}
 */
export function composerDecision({ demande: q, an, depenses, jeu, biens, proposes, le }) {
  const x = depenses.find((d) => d.id === q.ligne), compter = q.choix === 'compter';
  if (!x) return { code: 'ligne-inconnue' };
  if (x.code) return { code: x.code };
  if (compter) {
    if (x.refus_compter) return { code: x.refus_compter };
    if (!Number.isInteger(q.annee_charge)) return { code: 'annee-a-dire' };
    if (q.annee_charge !== an) return { code: 'autre-annee' };
    if (!proposes.some((b) => b.id === q.bien) || (x.bien && logementNomme(biens, x.bien)?.id !== q.bien)) return { code: 'logement-a-dire' };
    if (!x.natures.includes(q.nature)) return { code: 'nature-refusee' };
    if (x.recherche.mails === 'pas-faite' || x.recherche.documents === 'pas-faite') return { code: 'recherche-pas-faite' };
  }
  const regarder = aRegarder(x.recherche);
  if (regarder && !memeRecherche(q.vu, x.recherche)) return { code: 'a-regarder' };
  return { decision: { compte: jeu.lignes.find((/** @type {any} */ l) => String(l?.id) === x.id).compte, date: x.date, date_achat: x.date_achat, montant: x.montant, libelle: x.libelle, choix: q.choix,
    bien: compter ? q.bien : null, nature: compter ? q.nature : null, annee_charge: compter ? an : null, recherche: { ...x.recherche, vu: regarder }, le } };
}

/**
 * Réponse de l'écran, sans lecture ni écriture.
 * @param {{ an: number, journal: any, tete: any, jeu: any, banque: any, verdicts: any, decisions: { ok: true, decisions: Record<string, any> } | { ok: false }, rangee: any, juge: any, cfg: any, biens: any[], aPart: string[], groupes?: any }} e
 *   banque : clé base-banque ; rangee : clé recherche-papier ; aPart : biensAPart
 * @param {{ toutes?: boolean }} [o] toutes : lignes déjà tranchées comprises
 */
export function vueSansJustificatif(e, { toutes = false } = {}) {
  const bloc = e.cfg.sans_justificatif, natures = bloc ? bloc.natures : [], choix = e.decisions.ok ? e.decisions.decisions : null;
  let etat = etatDuJournal({ journal: e.journal, tete: e.tete, jeu: e.jeu, verdicts: e.verdicts, decisions: e.decisions, reglages: !!bloc });
  const s = LISIBLES.includes(etat.code) ? e.journal.journal.sans_justificatif : null;
  const banque = e.banque && Array.isArray(e.banque.lignes) ? e.banque.lignes : [], recherches = lireRecherche(e.rangee, e.juge);
  const depenses = s && choix ? depensesATrancher({ examinees: s.examinees, jeu: e.jeu, banque, verdicts: e.verdicts, decisions: toutes ? {} : choix, natures, recherches, biens: e.biens, plafond: e.cfg.comptes_pieces.plafond_consommable, groupes: e.groupes, journaux: e.cfg.journaux }) : null;
  if (s && !depenses) etat = { a_jour: false, code: 'a-recalculer', reserves: [] };
  return { an: e.an, a_jour: etat.a_jour, code: etat.code, limites: LIMITES, reserves: etat.reserves, depenses, decisions: choix && decisionsVues(choix, etat.a_jour || etat.code === 'totaux-non-surs' ? s : s && EN_ATTENTE.includes(String(etat.code)) ? refusEncoreValables(s, choix, e.journal.maj) : null, rechercheDuJour(e.jeu, banque, e.verdicts, recherches)),
    charges: etat.a_jour ? s.charges : null, attente: etat.a_jour ? s.attente : null, biens: biensProposes(e.biens, e.aPart), natures: natures.map((/** @type {any} */ n) => ({ id: n.id, lib: n.lib })) };
}
