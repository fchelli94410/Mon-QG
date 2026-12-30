// Lot SJ-1 (23/12/2026) : dépense dont le justificatif reste introuvable, validée par l'utilisateur (« Valider sans justificatif ») ou
// écartée (« Ne pas compter »). Règle comptable : config/decisions-compta.json › lmnp-sans-justificatif ; natures, comptes et refus :
// config/journal-entites.json › lmnp.sans_justificatif. Ne touche qu'un débit « pièce attendue » : tout autre cas garde son écriture et la
// décision est refusée avec un code (ordre unique, premier motif gagnant). Une dépense validée reste « à prouver » : jamais prouvée.
// Limites dites : pièce à un autre montant ou hors de la fenêtre du juge, paiement groupé, achat fractionné, charge à cheval sur deux
// années : pas vus. Fonctions pures ; montants en centimes. Cas : docs/lancements/LOT-SJ-1.json.
// Lot SJ-4 (24/12/2026) : « compter » refusé aussi si le bénéficiaire n'est pas connu (virement, chèque, service de paiement, relevé sans
// mode de paiement), si le marchand a remboursé ensuite, ou si l'adresse de livraison n'est pas lue. Aucun montant n'est marié à un autre.
// Pas vus : remboursement sur un autre compte, sous un autre nom, en bon d'achat, après le délai. Cas : docs/lancements/LOT-SJ-4.json.
// Lot a-part-1 (29/12/2026) : dépenses que l'utilisateur accepte en une fois de mettre à part (règle lmnp-non-rattache, clé
// non-rattache:<an>) : mêmes contrôles que « ne pas compter », écrites au compte réglé non_rattache. Cas : docs/lancements/LOT-a-part-1.json.

import { CONSTATS, ENTREES, jugerPapiersLus } from './papiers-lus.js';

export const VERSION_DECISIONS = 'sans-justificatif-1';
export const VERSION_MISES_A_PART = 'non-rattache-1';
export const CHOIX = ['compter', 'ne-pas-compter'];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** texte en mots entiers, sans accent ni signe, une espace de chaque côté */
export const mots = (/** @type {any} */ s) => ` ${String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
/** nom comparé en minuscules, sans accent ni signe */
export const net = (/** @type {any} */ s) => mots(s).replace(/ /g, '');
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;

/** mots du libellé qui peuvent nommer un marchand : trois lettres au moins, sans chiffre, hors des mots de banque réglés @param {any} s @param {Set<string>} vides */
const motsUtiles = (s, vides) => mots(s).trim().split(' ').filter((m) => m.length >= 3 && !/\d/.test(m) && !vides.has(m));

/** erreurs du bloc sans_justificatif ; bloc absent = aucune (décisions alors refusées) @param {any} b @returns {string[]} */
export function erreursSansJustificatif(b) {
  if (b === undefined) return [];
  if (!objet(b)) return ['sans_justificatif : bloc attendu'];
  /** @type {string[]} */ const err = [], listes = [b.regles_refusees, b.mots_refuses];
  if (!listes.every((l) => Array.isArray(l) && l.every((x) => typeof x === 'string' && net(x) !== ''))) err.push('sans_justificatif : listes de mots attendues (regles_refusees, mots_refuses)');
  const texte = (/** @type {any} */ l) => Array.isArray(l) && l.length > 0 && l.every((x) => typeof x === 'string' && net(x) !== ''), bi = b.beneficiaire_inconnu, m = b.remboursement_marchand;
  if (!objet(bi) || !texte(bi.mots) || !texte(bi.comptes_sans_mode)) err.push('sans_justificatif : beneficiaire_inconnu avec mots et comptes_sans_mode attendu');
  if (!objet(b.livraison_inconnue) || !texte(b.livraison_inconnue.regles)) err.push('sans_justificatif : livraison_inconnue avec regles attendu');
  if (!objet(m) || !texte(m.mots_vides) || !(Number.isInteger(m.delai_jours) && m.delai_jours > 0 && m.delai_jours <= 366)) err.push('sans_justificatif : remboursement_marchand avec delai_jours et mots_vides attendu');
  const ns = Array.isArray(b.natures) ? b.natures : [];
  if (!ns.length || !ns.every((/** @type {any} */ n) => objet(n) && typeof n.id === 'string' && n.id !== '' && typeof n.lib === 'string' && n.lib !== '' && (n.compte === null || /^6\d{5}$/.test(String(n.compte))))) err.push('sans_justificatif : natures avec id, lib et compte de classe 6 (ou null) attendues');
  else if (new Set(ns.map((/** @type {any} */ n) => n.id)).size !== ns.length) err.push('sans_justificatif : nature en double');
  return err;
}

/** suite des changements { le, ligne, avant, apres } ; absente = vide @param {any} h */
const historiqueOk = (h) => h === undefined || (Array.isArray(h) && h.every((x) => objet(x) && typeof x.le === 'string' && typeof x.ligne === 'string' && [x.avant, x.apres].every((d) => d === null || objet(d))));
/** décisions rangées en base : absentes = aucune ; toute autre forme = illisible, jamais « aucune » @param {any} v
 * @returns {{ ok: true, decisions: Record<string, any> } | { ok: false }} */
export function lireDecisions(v) {
  if (v === null || v === undefined) return { ok: true, decisions: {} };
  if (!objet(v) || v.version !== VERSION_DECISIONS || !objet(v.decisions) || !Object.values(v.decisions).every((d) => objet(d) && CHOIX.includes(d.choix)) || !historiqueOk(v.historique)) return { ok: false };
  return { ok: true, decisions: v.decisions };
}

/** compte des dépenses mises à part : subdivision du 108, distincte du compte de l'exploitant ; absent = aucune mise à part @param {any} c @returns {string[]} */
export function erreursNonRattache(c) {
  const n = c.non_rattache;
  if (n === undefined) return [];
  return objet(n) && /^108\d{3}$/.test(String(n.compte)) && n.compte !== c.exploitant && typeof n.lib === 'string' && n.lib.trim() !== '' ? [] : ['non_rattache : compte 108xxx distinct du compte de l\'exploitant, avec lib, attendu'];
}

/** liste acceptée des dépenses mises à part : absente = null ; toute autre forme, ligne en double, nombre ou total différent de l'accord =
 * illisible en entier, jamais une liste partielle @param {any} v @param {number} an
 * @returns {null | { ok: false } | { ok: true, accord: { le: string, nombre: number, total: number }, lignes: Map<string, any> }} */
export function lireMisesAPart(v, an) {
  if (v === null || v === undefined) return null;
  const a = objet(v) ? v.accord : null, ls = objet(v) && Array.isArray(v.lignes) ? v.lignes : [], texte = (/** @type {any} */ x) => typeof x === 'string' && x.trim() !== '';
  if (!objet(v) || v.version !== VERSION_MISES_A_PART || !objet(a) || !texte(a.le) || Number.isNaN(Date.parse(a.le)) || !texte(a.question) || !texte(a.reponse) || !ls.length) return { ok: false };
  if (!ls.every((/** @type {any} */ l) => objet(l) && typeof l.ligne === 'string' && /#\d+$/.test(l.ligne) && texte(l.compte) && dateOk(l.date) && l.date.startsWith(`${an}-`) && (l.date_achat === null || dateOk(l.date_achat)) && Number.isSafeInteger(l.montant) && l.montant < 0 && typeof l.libelle === 'string')) return { ok: false };
  const lignes = new Map(ls.map((/** @type {any} */ l) => [l.ligne, l]));
  if (lignes.size !== ls.length || a.nombre !== ls.length || a.total !== ls.reduce((/** @type {number} */ s, /** @type {any} */ l) => s - l.montant, 0)) return { ok: false };
  return { ok: true, accord: { le: a.le, nombre: a.nombre, total: a.total }, lignes };
}

/**
 * Juge les décisions pendant la construction du journal.
 * @param {{ an: number, cfg: any, decisions: any, libelles: any, verdicts: any, biens: Map<string, string> | null, quotes: Set<string> | null,
 *   credits: { date: string, montant: number, compte?: string, libelle?: string | null }[], deja: Set<number>, verifiable: boolean, blocage: string | null, doubles: Set<string>, regles?: Map<string, any>, reglees?: Map<string, any>, aPart?: ReturnType<typeof lireMisesAPart>, papiersLus?: any, expliquees?: Map<string, any>, pieces?: any, unites?: Map<string, any>, lignesSuivantes?: any[], nonClassees?: any[], creances?: Set<number> | null, compteLoyer?: (bien: string) => { compte: string, bien: string } | null }} e
 *   cfg : configuration du journal ; libelles : id d'unité → libellé de base-banque ; biens : nom net → identifiant ; quotes : noms nets des
 *   biens à quote-part non prouvée ; deja : montants des charges et dettes écrites ailleurs ; verifiable : ces écritures sont fournies ;
 *   blocage : réserve des à-nouveaux ; doubles : lignes de banque répétées ; regles : règles de config/classement.json par identifiant ;
 *   aPart : lireMisesAPart (dépenses mises à part d'un seul accord) ; papiersLus : lirePapiersLus (papiers-lus.js), jugée contre pieces (contextePieces), unites, les unités écrites, lignesSuivantes, lignes de la banque datées de l'exercice suivant, nonClassees, lignes au classement absent ou illisible, creances et compteLoyer (loyer direct)
 */
export function jugeDecisions(e) {
  const { an, cfg, verdicts, credits } = e, decisions = new Map(Object.entries(objet(e.decisions) ? e.decisions : {})), libelles = objet(e.libelles) ? e.libelles : {};
  const b = cfg.sans_justificatif, delai = cfg.comptes_pieces.delai_remboursement_jours, plafond = cfg.comptes_pieces.plafond_consommable;
  const vides = new Set(b ? b.remboursement_marchand.mots_vides.map((/** @type {string} */ m) => net(m)) : []);
  /** @type {any[]} */ const comptees = [], /** @type {any[]} */ nonComptees = [], /** @type {{ ligne: string, code: string }[]} */ refusees = [];
  const parts = e.aPart && e.aPart.ok ? e.aPart.lignes : new Map(), partsVues = new Set(), /** @type {{ ligne: string, code: string }[]} */ partsRefusees = [];
  const lus = jugerPapiersLus({ an, liste: e.papiersLus ?? null, unites: e.unites || new Map(), libelles, verdicts, credits, suivants: e.lignesSuivantes || [], nonClassees: e.nonClassees || [], delai, doubles: e.doubles, choisies: new Set(decisions.keys()), comptables: new Set([...decisions].filter(([, d]) => !d || d.choix !== 'ne-pas-compter').map(([id]) => id)), reglees: e.reglees || null, pieces: e.pieces || null, deja: e.deja, expliquees: e.expliquees || new Map(), creances: e.creances ?? null, compteLoyer: e.compteLoyer });
  /** @type {any[]} */ const cherchees = [], /** @type {any[]} */ entreesLues = [], /** @type {{ ligne: string, code: string }[]} */ dejaAPart = [];
  const vues = new Set(), /** @type {Map<string, any>} */ examinees = new Map();
  const libelleDe = (/** @type {any} */ u) => (Object.hasOwn(libelles, u.id) && typeof libelles[u.id] === 'string' ? libelles[u.id] : null);

  // contrôles qui ne dépendent que de la ligne : les mêmes pour le juge et pour l'examen
  const nonTranchable = (/** @type {any} */ u) => {
    if (e.doubles.has(String(u.id).replace(/#\d+$/, ''))) return 'ligne-inconnue';
    if (u.montant > 0) return 'recette';
    if (u.statut === 'piece-reliee' || u.statut === 'hors-lmnp') return 'papier-retrouve';
    return u.statut !== 'piece-attendue' ? 'sans-objet' : null;
  };
  const douteux = (/** @type {any} */ u, /** @type {string} */ datePayee) => {
    if (!/#0$/.test(String(u.id))) { // part de carte : comptée à sa date d'achat
      if (!dateOk(u.date_achat) || u.date_achat > datePayee) return 'date-achat-illisible';
      if (u.date_achat < `${an}-01-01`) return 'autre-annee';
    }
    const vs = verdicts && verdicts.ok ? verdicts.parLigne.get(String(u.id)) || [] : [];
    if (vs.length !== 1) return 'recherche-a-refaire';
    if (vs[0].verdict === 'annule') return 'remboursement-possible';
    if (vs[0].verdict !== 'a-prouver' || !Array.isArray(vs[0].pieces) || vs[0].pieces.length) return 'papier-possible';
    const date = dateOk(u.date_achat) ? u.date_achat : u.date;
    if (credits.some((c) => c.montant === -u.montant && jours(date, c.date) >= 0 && jours(date, c.date) <= delai)) return 'remboursement-possible';
    return null;
  };
  const partPrivee = (/** @type {any[]} */ noms) => !e.quotes || noms.some((n) => /** @type {Set<string>} */ (e.quotes).has(net(n)));
  const contraire = (/** @type {any} */ u, /** @type {string} */ lib) => [...b.regles_refusees, ...cfg.comptes_pieces.regles_en_attente].includes(u.regle) || b.mots_refuses.some((/** @type {string} */ m) => mots(lib).includes(mots(m)));

  const categorieDe = (/** @type {any} */ u) => ((e.regles && e.regles.get(u.regle)) || {}).categorie || {};
  /** ce qui manque pour croire une dépense sans papier : qui est payé, combien au bout du compte, pour où ; ou null */
  const nonEtabli = (/** @type {any} */ u, /** @type {string} */ lib) => {
    // la règle qui nomme le bénéficiaire et sa charge (le syndic) suffit ; le type de la ligne, lui, change avec la part privée
    if (categorieDe(u).type !== 'lmnp' && b.beneficiaire_inconnu.mots.some((/** @type {string} */ m) => mots(lib).includes(mots(m)))) return 'beneficiaire-inconnu';
    const date = dateOk(u.date_achat) ? u.date_achat : u.date, marchand = motsUtiles(lib, vides)[0], limite = b.remboursement_marchand.delai_jours;
    if (marchand && credits.some((c) => c.compte === u.compte && jours(date, c.date) >= 0 && jours(date, c.date) <= limite && motsUtiles(c.libelle, vides).includes(marchand))) return 'marchand-a-rembourse';
    if (b.livraison_inconnue.regles.includes(u.regle)) return 'livraison-inconnue';
    return b.beneficiaire_inconnu.comptes_sans_mode.includes(u.compte) ? 'beneficiaire-inconnu' : null;
  };

  /** motif de refus commun aux deux choix */
  const commun = (/** @type {any} */ u, /** @type {any} */ d, /** @type {string} */ datePayee) => {
    const non = nonTranchable(u), lib = libelleDe(u);
    if (non) return non;
    if (lib === null || d.libelle !== lib || d.compte !== u.compte || d.date !== u.date || d.montant !== u.montant || (d.date_achat ?? null) !== (u.date_achat ?? null)) return 'ligne-changee';
    return douteux(u, datePayee);
  };

  /** refus de « compter » que la ligne impose quelle que soit la réponse, dans l'ordre du juge */
  const refusConnu = (/** @type {any} */ u) => {
    const bien = e.biens && u.bien ? e.biens.get(net(u.bien)) : undefined;
    if (!e.biens || (u.bien && !bien)) return 'logement-a-dire';
    if (categorieDe(u).quotePart || partPrivee(bien ? [u.bien, bien] : [])) return 'part-privee';
    if (contraire(u, String(libelleDe(u)))) return 'nature-contraire';
    const manque = nonEtabli(u, String(libelleDe(u)));
    if (manque) return manque;
    return e.deja.has(-u.montant) ? 'deja-en-charge-possible' : null;
  };
  /** examen d'un débit « pièce attendue », tranché ou non : ce que l'écran peut proposer */
  const examiner = (/** @type {any} */ u, /** @type {string} */ datePayee) => {
    const ligne = String(u.id), code = nonTranchable(u) || (libelleDe(u) === null ? 'libelle-absent' : douteux(u, datePayee));
    examinees.set(ligne, { ligne, code, refus_compter: code ? null : refusConnu(u), plafond: -u.montant > plafond, tranchee: decisions.has(ligne) });
  };

  /** nature choisie, ou motif de refus propre à « compter » @returns {{ code: string, nature?: undefined } | { nature: any, code?: undefined }} */
  const aCompter = (/** @type {any} */ u, /** @type {any} */ d) => {
    if (!Number.isInteger(d.annee_charge)) return { code: 'annee-a-dire' };
    if (d.annee_charge !== an) return { code: 'autre-annee' };
    const bien = e.biens && d.bien ? e.biens.get(net(d.bien)) : undefined;
    if (!bien || (u.bien && /** @type {Map<string, string>} */ (e.biens).get(net(u.bien)) !== bien)) return { code: 'logement-a-dire' };
    if (categorieDe(u).quotePart) return { code: 'part-privee' }; // la ligne nomme son logement : en choisir un autre ne l'ôte pas
    if (partPrivee([d.bien, bien])) return { code: 'part-privee' };
    const nature = b.natures.find((/** @type {any} */ n) => n.id === d.nature);
    if (!nature || !nature.compte) return { code: 'nature-sans-compte' };
    if (contraire(u, d.libelle)) return { code: 'nature-contraire' };
    const manque = nonEtabli(u, d.libelle);
    if (manque) return { code: manque };
    if (nature.plafond && -u.montant > plafond) return { code: 'a-immobiliser-possible' };
    if (e.deja.has(-u.montant)) return { code: 'deja-en-charge-possible' };
    return { nature };
  };

  /** dépense mise à part : { contre… }, ou null (absente de la liste, ou refusée et dite) @param {any} u @param {string} datePayee @param {string | null} [avant] motif qui passe avant la liste */
  const misePart = (u, datePayee, avant = null) => {
    const id = String(u.id), p = parts.get(id);
    if (!p) return null;
    partsVues.add(id);
    const code = !b || !cfg.non_rattache ? 'reglages-absents' : avant || commun(u, p, datePayee);
    if (code) { partsRefusees.push({ ligne: id, code }); return null; }
    nonComptees.push({ source: id, montant: -u.montant, a_part: true });
    examinees.set(id, { ...examinees.get(id), a_part: true });
    return { contre: String(cfg.non_rattache.compte), prouve: false, raison: 'non rattaché, à prouver : mis à part avec l\'accord de l\'utilisateur, rien déduit', lib: null };
  };

  return {
    /** logement lu d'un loyer direct admis, sinon null @param {any} u */
    bienLu: (u) => (lus.entrees.get(String(u.id)) || {}).bien || null,
    /** contrepartie voulue par l'utilisateur, ou null (pas de décision, ou refusée) @param {any} u unité classée @param {string} datePayee date de la ligne de banque */
    contrepartie(u, datePayee) {
      const id = String(u.id), d = decisions.get(id);
      // lot dette-reglee-2 : la ligne règle une facture déjà comptée l'exercice précédent : ni question ni choix
      if (e.reglees && e.reglees.has(id)) { if (d) { vues.add(id); refusees.push({ ligne: id, code: 'deja-en-charge-possible' }); } return misePart(u, datePayee, 'deja-en-charge-possible'); }
      if (b && u.statut === 'piece-attendue' && u.montant < 0) examiner(u, datePayee);
      const lu = lus.admises.get(id);
      if (lu) {
        misePart(u, datePayee, 'papier-retrouve');
        nonComptees.push({ source: id, montant: -u.montant, papier_lu: true });
        if (examinees.has(id)) examinees.set(id, { ...examinees.get(id), papier_lu: true });
        return { ...lu, contre: cfg.exploitant, prouve: false, lib: null };
      }
      // lot attente-restes-1 : entrée dont la nature est lue ; un loyer va au compte de son bien, jamais parmi les lignes « non comptées »
      const en = lus.entrees.get(id);
      if (en) { entreesLues.push({ nature: en.nature, montant: u.montant }); return { contre: en.compte ?? cfg.exploitant, prouve: false, raison: [en.raison, en.compte ? e.blocage : null].filter(Boolean).join(' ; '), lib: null }; }
      const part = misePart(u, datePayee, d ? 'choix-de-l-utilisateur' : null);
      const ch = lus.cherchees.get(id);
      if (part) { if (ch) dejaAPart.push({ ligne: id, code: 'deja-mise-a-part' }); return part; }
      // lot attente-cherchee-1 : reste au compte d'attente et toujours à trancher à l'écran ; seule la cause change
      if (ch) { cherchees.push({ constat: ch.constat, montant: u.montant }); return { contre: cfg.attente, prouve: false, raison: ch.raison, codes: [ch.code], lib: 'Ligne à justifier' }; }
      if (!d) return null;
      vues.add(id);
      const refuser = (/** @type {string} */ code) => { refusees.push({ ligne: id, code }); return null; };
      if (!b) return refuser('reglages-absents');
      const code = commun(u, d, datePayee);
      if (code) return refuser(code);
      if (d.choix === 'ne-pas-compter') {
        nonComptees.push({ source: id, montant: -u.montant });
        return { contre: cfg.exploitant, prouve: false, raison: 'sans justificatif : pas compté, choix de l\'utilisateur', lib: null };
      }
      const r = aCompter(u, d);
      if (r.code !== undefined) return refuser(r.code);
      comptees.push({ source: id, compte: String(r.nature.compte), montant: -u.montant });
      return { contre: String(r.nature.compte), prouve: false, lib: null, raison: ['sans justificatif : validé par l\'utilisateur', e.blocage, r.nature.periode ? 'période non lue : charge d\'un autre exercice possible' : null,
        e.verifiable ? null : 'double charge non vérifiée', jours(u.date, `${an}-12-31`) < Math.max(delai, b.remboursement_marchand.delai_jours) /* carte : date du prélèvement, plus tard que l'achat */ ? 'remboursement après le 31/12 non vérifié' : null].filter(Boolean).join(' ; ') };
    },
    /** bilan des décisions, une fois toutes les lignes écrites ; une décision sans ligne écrite est « ligne-inconnue » */
    bilan() {
      const absentes = [...decisions.keys()].filter((id) => !vues.has(id)).map((id) => ({ ligne: id, code: b ? 'ligne-inconnue' : 'reglages-absents' }));
      const mises = nonComptees.filter((x) => x.a_part), perdues = [...parts.keys()].filter((id) => !partsVues.has(id)).map((id) => ({ ligne: id, code: 'ligne-inconnue' }));
      const aPart = e.aPart && e.aPart.ok ? { a_part: { accord: e.aPart.accord, nombre: mises.length, total: mises.reduce((s, x) => s + x.montant, 0), refusees: [...partsRefusees, ...perdues] } } : {};
      const papiers = nonComptees.filter((x) => x.papier_lu), relies = papiers.filter((x) => lus.reliees.has(x.source)), somme = (/** @type {number} */ s, l = papiers) => l.reduce((t, x) => t + Math.max(0, s * x.montant), 0);
      const papiersLus = e.papiersLus && e.papiersLus.ok ? { papiers_lus: { lu_le: e.papiersLus.lu_le, nombre: papiers.length, debit: somme(1), credit: somme(-1), ...(lus.reliees.size ? { relies: { nombre: relies.length, debit: somme(1, relies), credit: somme(-1, relies) } } : {}), ...(e.papiersLus.cherchees.size ? { cherchees: Object.keys(CONSTATS).map((constat) => ({ constat, lignes: cherchees.filter((x) => x.constat === constat) })).map(({ constat, lignes }) => ({ constat, nombre: lignes.length, debit: lignes.reduce((t, x) => t + Math.max(0, -x.montant), 0), credit: lignes.reduce((t, x) => t + Math.max(0, x.montant), 0) })) } : {}), ...(e.papiersLus.entrees.size ? { entrees: Object.keys(ENTREES).map((nature) => entreesLues.filter((x) => x.nature === nature)).map((l, i) => ({ nature: Object.keys(ENTREES)[i], nombre: l.length, credit: l.reduce((t, x) => t + x.montant, 0) })) } : {}), refusees: [...lus.refusees, ...dejaAPart] } } : {};
      return { comptees, total: comptees.reduce((s, x) => s + x.montant, 0), non_comptees: nonComptees, refusees: [...refusees, ...absentes], examinees: b ? [...examinees.values()] : null, ...aPart, ...papiersLus, ...(b ? {} : { code: 'reglages-absents' }) };
    }
  };
}

/** ligne entière : « X » dans les écritures, « X#0 » au classement */
const uniteDe = (/** @type {any} */ source) => String(source).replace(/#0$/, '');

/**
 * Débits du compte d'attente par cause, chaque jambe une fois : dépense examinée, achat annulé (soldé par son crédit), ou autre avec sa
 * raison. null si la somme n'est pas le débit de la balance : jamais un chiffre faux.
 * @param {{ ecritures: any[], balance: Record<string, any>, compte: string, examinees: any[] | null }} e
 */
export function attenteParCause({ ecritures, balance, compte, examinees }) {
  const vues = new Set((examinees || []).map((x) => uniteDe(x.ligne))), examinee = { nombre: 0, total: 0 }, annulee = { nombre: 0, total: 0 };
  const autre = { nombre: 0, total: 0, raisons: /** @type {Record<string, number>} */ ({}) };
  for (const x of ecritures) for (const y of x.lignes) if (y.compte === compte && y.debit > 0) {
    const c = vues.has(uniteDe(x.source)) ? examinee : y.statut === 'reliee' && !y.raison ? annulee : autre;
    c.nombre++; c.total += y.debit;
    if (c === autre) { const r = String(y.raison || 'sans-raison'); autre.raisons[r] = (autre.raisons[r] || 0) + 1; }
  }
  return examinee.total + annulee.total + autre.total === (balance[compte] ? balance[compte].debit : 0) ? { examinee, annulee, autre } : null;
}

/**
 * Charges (classe 6, débit moins crédit, centimes) : prouvées (« prouve » ou « reliee »), sans justificatif (validées par l'utilisateur), encore
 * à prouver (tout le reste, dotations, intérêts et gérants compris). null si le total du juge, la balance ou un statut ne s'accordent pas.
 * @param {{ ecritures: any[], balance: Record<string, any>, comptees: { source: string }[], total: number }} e
 */
export function chargesParStatut({ ecritures, balance, comptees, total }) {
  const choisies = new Set(comptees.map((x) => uniteDe(x.source))), r = { prouve: 0, sans_justificatif: 0, a_prouver: 0 };
  for (const x of ecritures) for (const y of x.lignes) if (/^6/.test(String(y.compte))) {
    if (!['prouve', 'reliee', 'a-prouver'].includes(y.statut)) return null;
    r[y.statut !== 'a-prouver' ? 'prouve' : choisies.has(uniteDe(x.source)) ? 'sans_justificatif' : 'a_prouver'] += y.debit - y.credit;
  }
  const classe6 = Object.entries(balance).reduce((s, [c, b]) => s + (/^6/.test(c) ? b.solde : 0), 0);
  return r.sans_justificatif === total && r.prouve + r.sans_justificatif + r.a_prouver === classe6 ? { ...r, total: classe6 } : null;
}
