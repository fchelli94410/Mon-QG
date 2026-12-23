// Lot SJ-1 (23/12/2026) : dépense dont le justificatif reste introuvable, validée par l'utilisateur (« Valider sans justificatif ») ou
// écartée (« Ne pas compter »). Règle comptable : config/decisions-compta.json › lmnp-sans-justificatif ; natures, comptes et refus :
// config/journal-entites.json › lmnp.sans_justificatif. Ne touche qu'un débit « pièce attendue » : tout autre cas garde son écriture et la
// décision est refusée avec un code (ordre unique, premier motif gagnant). Une dépense validée reste « à prouver » : jamais prouvée.
// Limites dites : pièce à un autre montant ou hors de la fenêtre du juge, paiement groupé, achat fractionné, remboursement groupé ou après
// le délai, charge à cheval sur deux années : pas vus. Fonctions pures ; montants en centimes. Cas : docs/lancements/LOT-SJ-1.json.

export const VERSION_DECISIONS = 'sans-justificatif-1';
const CHOIX = ['compter', 'ne-pas-compter'];

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const mots = (/** @type {any} */ s) => ` ${String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const net = (/** @type {any} */ s) => mots(s).replace(/ /g, '');
const dateOk = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const jours = (/** @type {string} */ de, /** @type {string} */ a) => (Date.parse(a) - Date.parse(de)) / 86400000;

/** erreurs du bloc sans_justificatif ; bloc absent = aucune (décisions alors refusées) @param {any} b @returns {string[]} */
export function erreursSansJustificatif(b) {
  if (b === undefined) return [];
  if (!objet(b)) return ['sans_justificatif : bloc attendu'];
  /** @type {string[]} */ const err = [], listes = [b.regles_refusees, b.mots_refuses];
  if (!listes.every((l) => Array.isArray(l) && l.every((x) => typeof x === 'string' && net(x) !== ''))) err.push('sans_justificatif : listes de mots attendues (regles_refusees, mots_refuses)');
  const ns = Array.isArray(b.natures) ? b.natures : [];
  if (!ns.length || !ns.every((/** @type {any} */ n) => objet(n) && typeof n.id === 'string' && n.id !== '' && typeof n.lib === 'string' && n.lib !== '' && (n.compte === null || /^6\d{5}$/.test(String(n.compte))))) err.push('sans_justificatif : natures avec id, lib et compte de classe 6 (ou null) attendues');
  else if (new Set(ns.map((/** @type {any} */ n) => n.id)).size !== ns.length) err.push('sans_justificatif : nature en double');
  return err;
}

/** décisions rangées en base : absentes = aucune ; toute autre forme = illisible, jamais « aucune » @param {any} v
 * @returns {{ ok: true, decisions: Record<string, any> } | { ok: false }} */
export function lireDecisions(v) {
  if (v === null || v === undefined) return { ok: true, decisions: {} };
  if (!objet(v) || v.version !== VERSION_DECISIONS || !objet(v.decisions) || !Object.values(v.decisions).every((d) => objet(d) && CHOIX.includes(d.choix))) return { ok: false };
  return { ok: true, decisions: v.decisions };
}

/**
 * Juge les décisions pendant la construction du journal.
 * @param {{ an: number, cfg: any, decisions: any, libelles: any, verdicts: any, biens: Map<string, string> | null, quotes: Set<string> | null,
 *   credits: { date: string, montant: number }[], deja: Set<number>, verifiable: boolean, blocage: string | null, doubles: Set<string> }} e
 *   cfg : configuration du journal ; libelles : id d'unité → libellé de base-banque ; biens : nom net → identifiant ; quotes : noms nets des
 *   biens à quote-part non prouvée ; deja : montants des charges et dettes écrites ailleurs ; verifiable : ces écritures sont fournies ;
 *   blocage : réserve des à-nouveaux ; doubles : lignes de banque répétées
 */
export function jugeDecisions(e) {
  const { an, cfg, verdicts, credits } = e, decisions = new Map(Object.entries(objet(e.decisions) ? e.decisions : {})), libelles = objet(e.libelles) ? e.libelles : {};
  const b = cfg.sans_justificatif, delai = cfg.comptes_pieces.delai_remboursement_jours, plafond = cfg.comptes_pieces.plafond_consommable;
  /** @type {any[]} */ const comptees = [], /** @type {any[]} */ nonComptees = [], /** @type {{ ligne: string, code: string }[]} */ refusees = [];
  const vues = new Set();

  /** motif de refus commun aux deux choix */
  const commun = (/** @type {any} */ u, /** @type {any} */ d, /** @type {string} */ datePayee) => {
    if (e.doubles.has(String(u.id).replace(/#\d+$/, ''))) return 'ligne-inconnue';
    if (u.montant > 0) return 'recette';
    if (u.statut === 'piece-reliee' || u.statut === 'hors-lmnp') return 'papier-retrouve';
    if (u.statut !== 'piece-attendue') return 'sans-objet';
    const lib = Object.hasOwn(libelles, u.id) ? libelles[u.id] : undefined;
    if (typeof lib !== 'string' || d.libelle !== lib || d.compte !== u.compte || d.date !== u.date || d.montant !== u.montant || (d.date_achat ?? null) !== (u.date_achat ?? null)) return 'ligne-changee';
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

  /** nature choisie, ou motif de refus propre à « compter » @returns {{ code: string, nature?: undefined } | { nature: any, code?: undefined }} */
  const aCompter = (/** @type {any} */ u, /** @type {any} */ d) => {
    if (!Number.isInteger(d.annee_charge)) return { code: 'annee-a-dire' };
    if (d.annee_charge !== an) return { code: 'autre-annee' };
    const bien = e.biens && d.bien ? e.biens.get(net(d.bien)) : undefined;
    if (!bien || (u.bien && /** @type {Map<string, string>} */ (e.biens).get(net(u.bien)) !== bien)) return { code: 'logement-a-dire' };
    if (!e.quotes || [d.bien, bien].some((n) => /** @type {Set<string>} */ (e.quotes).has(net(n)))) return { code: 'part-privee' };
    const nature = b.natures.find((/** @type {any} */ n) => n.id === d.nature);
    if (!nature || !nature.compte) return { code: 'nature-sans-compte' };
    if ([...b.regles_refusees, ...cfg.comptes_pieces.regles_en_attente].includes(u.regle) || b.mots_refuses.some((/** @type {string} */ m) => mots(d.libelle).includes(mots(m)))) return { code: 'nature-contraire' };
    if (nature.plafond && -u.montant > plafond) return { code: 'a-immobiliser-possible' };
    if (e.deja.has(-u.montant)) return { code: 'deja-en-charge-possible' };
    return { nature };
  };

  return {
    /** contrepartie voulue par l'utilisateur, ou null (pas de décision, ou refusée) @param {any} u unité classée @param {string} datePayee date de la ligne de banque */
    contrepartie(u, datePayee) {
      const id = String(u.id), d = decisions.get(id);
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
      const date = dateOk(u.date_achat) ? u.date_achat : u.date;
      comptees.push({ source: id, compte: String(r.nature.compte), montant: -u.montant });
      return { contre: String(r.nature.compte), prouve: false, lib: null, raison: ['sans justificatif : validé par l\'utilisateur', e.blocage, r.nature.periode ? 'période non lue : charge d\'un autre exercice possible' : null,
        e.verifiable ? null : 'double charge non vérifiée', jours(date, `${an}-12-31`) < delai ? 'remboursement après le 31/12 non vérifié' : null].filter(Boolean).join(' ; ') };
    },
    /** bilan des décisions, une fois toutes les lignes écrites ; une décision sans ligne écrite est « ligne-inconnue » */
    bilan() {
      const absentes = [...decisions.keys()].filter((id) => !vues.has(id)).map((id) => ({ ligne: id, code: b ? 'ligne-inconnue' : 'reglages-absents' }));
      return { comptees, total: comptees.reduce((s, x) => s + x.montant, 0), non_comptees: nonComptees, refusees: [...refusees, ...absentes] };
    }
  };
}
