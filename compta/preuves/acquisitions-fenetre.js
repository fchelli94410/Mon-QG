// Lot A23c (action 23, fiche docs/lancements/LOT-A23c.json) : fenêtre d'un achat, seule fonction, appelée par acquisitions.js
// (raisons de l'achat) et lue par acquisitions-paiement.js (verdict de paiement) par son résultat a.fenetre.
//  - E = plus tardive des dates d'écriture, de facture et de paiement (lignes de banque, faits du gérant) + fenetre_jours ; début =
//    plus ancienne de ces dates − fenetre_jours. Une date illisible, ou un fait de gérant introuvable, = fenêtre illisible (raison gardée) ;
//    un fait de gérant daté par son seul mois (lot A23d) compte pour le premier et le dernier jour de ce mois.
//  - E après le 31/12 de l'exercice : fenêtre non couverte (aucune ligne de l'exercice suivant n'est lue).
//  - ligne de carte à débit différé sans détail (motif strict de releves.js, sans date d'achat), datée du début de la fenêtre au 31/12
//    ou non datée : bloquante (un remboursement peut s'y cacher).
//  - chaque compte suivi (lecteurCompte, seule définition) qui a des prélèvements de carte ou des parts dans l'exercice : la plus tardive date
//    d'achat LUE de ses parts doit être ≥ E (sinon un remboursement peut être sur le prélèvement suivant) ; une part sans date d'achat
//    lisible ne compte pas, jamais la date du prélèvement à sa place.
//  - lignes reçues différentes du jeu « releves » (completude.js › banqueDuJeu faux) : fenêtre non vérifiable, raison gardée.
import { lecteurCompte } from './acquisitions-paiement.js';
import { MOTIF_CARTE_DIFFEREE } from './releves.js';
import { banqueDuJeu } from './completude.js';

/** date AAAA-MM-JJ décalée de n jours (UTC), null si hors bornes @param {string} d @param {number} n */
const decaler = (d, n) => { const t = Date.parse(`${d}T00:00:00Z`) + n * 864e5; return Number.isFinite(t) && Math.abs(t) < 8.64e15 ? new Date(t).toISOString().slice(0, 10) : null; };

/**
 * @param {any} a acquisition évaluée (date, piece, paiement { lignes, gerant, faits })
 * @param {any} c contexte : an, cfg (fenetre_jours), lignes, lignesGerant, BANQUES, releves (jeu), pieceDe, ligneDe, o { dateOk }
 * @returns {{ debut: string | null, fin: string | null, raison: string | null }}
 */
export function fenetreAchat(a, c) {
  const { an, cfg, o } = c, j = cfg.fenetre_jours, fin31 = `${an}-12-31`;
  const non = (/** @type {string} */ raison, /** @type {string | null} */ debut = null, /** @type {string | null} */ fin = null) => ({ debut, fin, raison });
  if (!Number.isSafeInteger(an) || an < 1 || an > 9999 || !Number.isSafeInteger(j) || j < 0) return non('exercice ou délai de la fenêtre illisible');
  /** @type {any[]} */ const dates = [a.date];
  if (a.piece) { const f = c.pieceDe.get(a.piece); dates.push(f ? f.date : null); }
  const p = a.paiement;
  if (p) {
    for (const i of Array.isArray(p.lignes) ? p.lignes : []) { const y = c.ligneDe.get(i); dates.push(y ? y.date : null); }
    if (p.gerant) {
      const fs = Array.isArray(p.faits) ? p.faits : [];
      if (!fs.length) dates.push(null);
      for (const k of fs) {
        const gs = (c.lignesGerant || []).filter((/** @type {any} */ g) => g && g.fait === k), g = gs.length === 1 ? gs[0] : null;
        // fusion avec le lot A23d : fait de gérant sans jour, daté par son mois (periode AAAA-MM) : premier ET dernier jour du mois (prudence)
        const m = g && g.date == null ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(g.periode ?? '')) : null;
        if (m) dates.push(`${m[1]}-${m[2]}-01`, new Date(Date.UTC(+m[1], +m[2], 0)).toISOString().slice(0, 10));
        else dates.push(g ? g.date : null);
      }
    }
  }
  if (!dates.every((d) => typeof d === 'string' && o.dateOk(d))) return non('date de l\'écriture, de la facture ou du paiement illisible : fenêtre de l\'achat illisible');
  const tri = [...dates].sort(), debut = decaler(tri[0], -j), fin = decaler(tri[tri.length - 1], j);
  if (!debut || !fin) return non('fenêtre de l\'achat hors bornes');
  if (fin > fin31) return non('fenêtre de l\'achat non couverte : elle finit après le 31/12', debut, fin);
  // relecture 1 (GRAVE) : lignes reçues différentes du jeu « releves » (somme par banque ≠ écart des soldes, ou banque hors du jeu) :
  // comptes et cartes non identifiables, rien n'est jugé couvert (sinon des lignes absentes vaudraient « aucun remboursement »)
  // (sans jeu ou jeu sans compte : relevesJusquau est null, releves-incomplets déjà posé ; seuls les ids de config/comptes-suivis.json comptent)
  const jeu = c.releves && Array.isArray(c.releves.comptes) && c.releves.comptes.length > 0;
  if (jeu && !banqueDuJeu(c.releves, c.lignes)) return non('lignes de banque différentes du jeu « releves » : fenêtre de l\'achat non vérifiable', debut, fin);
  const ls = (Array.isArray(c.lignes) ? c.lignes : []).filter((/** @type {any} */ y) => y && typeof y === 'object');
  const sansDetail = (/** @type {any} */ y) => y.date_achat == null && MOTIF_CARTE_DIFFEREE.test(String(y.libelle ?? ''));
  if (ls.some((y) => sansDetail(y) && (!(typeof y.date === 'string' && o.dateOk(y.date)) || (y.date >= debut && y.date <= fin31)))) {
    return non('carte à débit différé sans détail lu dans la fenêtre de l\'achat', debut, fin);
  }
  const suivi = lecteurCompte(c);
  /** @type {Map<string, string>} */ const derniere = new Map();
  // compte « à carte » : une ligne de l'exercice au motif strict (ventilée ou non) ou une part (date d'achat présente, ou id « …#n », n ≥ 1, du
  // classement, même sans date d'achat écrite ; « #0 » = ligne entière, comme compta/faits/classement.js) ; date de prélèvement illisible = gardée (prudence) ; aucune date d'achat lue = bloqué
  const partOuCarte = (/** @type {any} */ y) => y.date_achat != null || /#[1-9]\d*$/.test(String(y.id ?? '')) || MOTIF_CARTE_DIFFEREE.test(String(y.libelle ?? ''));
  for (const y of ls) {
    const lisible = typeof y.date === 'string' && o.dateOk(y.date);
    if (!partOuCarte(y) || (lisible && !y.date.startsWith(`${an}-`)) || !suivi(y)) continue;
    const prec = derniere.get(y.compte) ?? '';
    const lue = typeof y.date_achat === 'string' && o.dateOk(y.date_achat) ? y.date_achat : '';
    derniere.set(y.compte, lue > prec ? lue : prec);
  }
  const manque = [...derniere.values()].some((d) => !d || d < fin);
  return manque ? non('fenêtre de l\'achat non couverte par les dates d\'achat de carte lues', debut, fin) : { debut, fin, raison: null };
}
