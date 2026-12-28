// Lot A-16 (action 16 du plan, 22/12/2026) : la liste du classement (repli prudent, compta/faits/classement.js) tient compte des
// verdicts du juge des pièces (compta/preuves/verdicts.js, base-verdicts:<an>). Fonctions pures, aucune lecture réseau.
// Seule une ligne « pièce attendue » du classement (type piece, envoi = journal, règle sans exception) lit son verdict ; une ligne
// « à prouver » par le classement le reste, quel que soit son verdict (décision 3 de l'avis avant code).
//   reliee, débit, toutes pièces au montant vérifié sur leur texte → « piece-reliee », repli « depense-a-categoriser » : ni déduite
//     ni rejetée ici, la part déductible se lit sur la pièce (étape 5) ; pièce d'un bien à quote-part non prouvée : dit dans la raison ;
//   reliee, débit, au moins une pièce au montant lu par OCR seulement (lot 18) → reste « pièce attendue », dépense non déduite ; montant
//     confirmé par la banque (lot attente-ocr-1, compta/preuves/verdicts.js) → comme une pièce vérifiée, dit dans la raison ;
//   reliee, crédit (avoir) → « piece-reliee », recette comptée par prudence (jamais une dépense) ;
//   perso (pièce d'une autre entité) → « hors-lmnp » avec l'entité, hors du repli LMNP (jamais « dépense non déduite ») ;
//   annule, contrepartie aussi « annule » vers cette ligne → « annulee » les deux, hors repli (net nul) ; contrepartie classée
//     « perso » par une règle → « perso » (hors LMNP) ; contrepartie classée autrement (charge…) → reste en repli, raison dite ;
//   a-prouver → reste en repli avec la raison du juge.
// Prudence (fiche § 1d) : verdicts absents, d'une autre version, calculés sur une autre banque ou d'autres liens (périmés), verdict
// absent, inconnu ou en double pour la ligne → la ligne reste en repli prudent (dépense non déduite, recette comptée), raison dite.
import { createHash } from 'node:crypto';
import { VERDICTS, VERSION_VERDICTS } from '../preuves/verdicts.js';
import { verdictVerifie } from '../preuves/piece-verifiee.js';

/** statuts d'une ligne du jeu « classement » (liste fermée) */
export const STATUTS_CLASSEMENT = ['classee', 'a-prouver', 'piece-attendue', 'piece-reliee', 'annulee', 'perso', 'hors-lmnp'];
const canon = (/** @type {any} */ v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
/** empreinte des verdicts utilisés (contenu seul, jamais la date) ; liste triée par ligne @param {any[]} vs */
export const empreinteVerdicts = (vs) => createHash('sha256').update(canon([...vs].sort((a, b) => String(a.ligne).localeCompare(String(b.ligne)) || canon(a).localeCompare(canon(b))))).digest('hex');

/**
 * Verdicts utilisables pour CE jeu : même version que le juge, calculés avec CETTE banque et CES liens.
 * @param {any} bv base-verdicts:<an> { maj, banque_maj, version, verdicts } @param {any} banqueMaj @param {any} liensMaj
 * @returns {{ ok: true, sha: string, parLigne: Map<string, any[]> } | { ok: false, raison: string, sha: null }}
 */
export function verdictsDuJeu(bv, banqueMaj, liensMaj) {
  if (!bv || !Array.isArray(bv.verdicts)) return { ok: false, raison: 'verdicts absents (juge des pièces pas encore passé)', sha: null };
  if (bv.version !== VERSION_VERDICTS || bv.banque_maj == null || bv.banque_maj !== banqueMaj || bv.maj == null || bv.maj !== liensMaj) return { ok: false, raison: 'verdicts périmés (autre version, autre banque ou autres liens)', sha: null };
  /** @type {Map<string, any[]>} */ const parLigne = new Map();
  for (const v of bv.verdicts) if (v && v.ligne != null) parLigne.set(String(v.ligne), [...(parLigne.get(String(v.ligne)) || []), v]);
  return { ok: true, sha: empreinteVerdicts(bv.verdicts), parLigne };
}

/** verdict de la forme que lit l'écran ; une ligne illisible rangée sans identifiant suffit à fermer sa liste @param {any} v */
const lisible = (v) => !!v && typeof v === 'object' && typeof v.ligne === 'string' && v.ligne !== '' && VERDICTS.includes(v.verdict) && Array.isArray(v.pieces);
/**
 * Lot liste-ouverte-2 : verdicts pour l'écran « Valider sans justificatif » SEULEMENT, jamais pour un chiffre (classement, journal, grand
 * livre : verdictsDuJeu). Écrits par une autre version du juge, ils sont lus s'ils ont la forme connue ici, avec la marque autre_version :
 * l'écran garde alors sa liste, sans total, et compare leur empreinte à celle du journal rangé.
 * @param {any} bv @param {any} banqueMaj @param {any} liensMaj @returns {ReturnType<typeof verdictsDuJeu> & { autre_version?: true }}
 */
export function verdictsDeLaListe(bv, banqueMaj, liensMaj) {
  const v = verdictsDuJeu(bv, banqueMaj, liensMaj);
  if (v.ok || !bv || typeof bv.version !== 'string' || !bv.version || !Array.isArray(bv.verdicts) || !bv.verdicts.every(lisible)) return v;
  const lus = verdictsDuJeu({ ...bv, version: VERSION_VERDICTS }, banqueMaj, liensMaj);
  return lus.ok ? { ...lus, autre_version: true } : lus;
}

const net = (/** @type {any} */ s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Tranche les lignes « pièce attendue » d'après leur verdict.
 * @param {{ id: string, montant: number, statut: string, type: string|null, regle: string|null }[]} lignes toutes les lignes du jeu
 * @param {ReturnType<typeof verdictsDuJeu>} ctx @param {string[]} [biensQuotePart] noms (id, nom, nom court) des biens à quote-part non prouvée
 * @returns {Map<string, { statut: string, repli: string|null, raison: string, verdict: string|null, pieces: string[]|null, entite: string|null, quotePart?: boolean }>}
 */
export function trancherPieces(lignes, ctx, biensQuotePart = []) {
  const parId = new Map(lignes.map((l) => [String(l.id), l]));
  /** @type {Map<string, any>} */ const out = new Map();
  /** verdict seul et connu de la ligne, sinon la raison */
  const seul = (/** @type {string} */ i) => {
    if (!ctx.ok) return { raison: ctx.raison };
    const vs = ctx.parLigne.get(i) || [];
    if (!vs.length) return { raison: 'verdict absent' };
    if (vs.length > 1) return { raison: 'verdicts en double pour la ligne' };
    if (!VERDICTS.includes(vs[0].verdict)) return { raison: `verdict inconnu (${String(vs[0].verdict).slice(0, 20)})` };
    return { v: vs[0] };
  };
  const qp = new Set((biensQuotePart || []).map(net));
  for (const l of lignes) {
    if (l.statut !== 'piece-attendue') continue;
    const debit = l.montant < 0, prudent = debit ? 'depense-non-deduite' : 'recette-comptee';
    const reste = (/** @type {string} */ r, /** @type {any} */ v = null) => out.set(l.id, { statut: 'piece-attendue', repli: prudent, raison: `pièce attendue : ${r}`, verdict: v ? v.verdict : null, pieces: v && Array.isArray(v.pieces) ? v.pieces : null, entite: null });
    const s = seul(String(l.id));
    if (!s.v) { reste(String(s.raison)); continue; }
    const v = s.v, pieces = Array.isArray(v.pieces) ? v.pieces : [];
    if (v.verdict === 'a-prouver') { reste(`à prouver selon le juge des pièces (${v.raison})`, v); continue; }
    if (v.verdict === 'perso') {
      const entite = Array.isArray(v.domaines) && v.domaines.length ? v.domaines.join('/') : null;
      if (!entite) { reste('verdict perso sans entité de la pièce', v); continue; }
      out.set(l.id, { statut: 'hors-lmnp', repli: null, raison: `pièce d'une autre entité (${entite}) : hors LMNP (${v.raison})`, verdict: v.verdict, pieces, entite });
      continue;
    }
    if (v.verdict === 'reliee') {
      if (typeof v.montant_ocr !== 'boolean') { reste('verdict reliee sans contrôle du montant de la pièce', v); continue; }
      if (!debit) { out.set(l.id, { statut: 'piece-reliee', repli: 'recette-comptee', raison: `avoir ou remboursement relié : recette comptée par prudence, jamais une dépense (${v.raison})`, verdict: v.verdict, pieces, entite: null }); continue; }
      if (!verdictVerifie(v)) { reste(`pièce reliée, montant vérifié sur OCR seulement (${v.raison})`, v); continue; }
      const biens = (Array.isArray(v.biens) ? v.biens : []).filter((b) => b != null && qp.has(net(b)));
      out.set(l.id, { statut: 'piece-reliee', repli: 'depense-a-categoriser', raison: `pièce reliée${v.montant_ocr ? ', montant lu par OCR et confirmé par la banque' : ''} : part déductible à lire sur la pièce (étape 5)${biens.length ? ` ; quote-part de ${[...new Set(biens)].join(', ')} non prouvée` : ''} (${v.raison})`, verdict: v.verdict, pieces, entite: null, ...(biens.length ? { quotePart: true } : {}) });
      continue;
    }
    // annule : l'autre ligne doit être connue
    const c = v.contrepartie != null ? parId.get(String(v.contrepartie)) : null;
    if (!c) { reste(`annulation sans contrepartie retrouvée dans le jeu (${v.raison})`, v); continue; }
    if (c.statut === 'piece-attendue') {
      const sc = seul(String(c.id));
      if (sc.v && sc.v.verdict === 'annule' && String(sc.v.contrepartie) === String(l.id) && c.montant === -l.montant) { out.set(l.id, { statut: 'annulee', repli: null, raison: `annulée avec ${c.id} : solde nul, ni dépense ni recette (${v.raison})`, verdict: v.verdict, pieces, entite: null }); continue; }
      reste(`annulation dont la contrepartie ${c.id} n'est pas annulée vers cette ligne`, v); continue;
    }
    // lot virements-2026-1 : la banque a rendu le virement ; le crédit est classé « interne » par sa règle et n'a pas de verdict
    if (v.virement_rendu === true && c.statut === 'classee' && c.type === 'interne' && c.montant === -l.montant) { out.set(l.id, { statut: 'annulee', repli: null, raison: `annulée avec ${c.id} : solde nul, ni dépense ni recette (${v.raison})`, verdict: v.verdict, pieces, entite: null }); continue; }
    if (c.statut === 'classee' && c.type === 'perso' && c.montant === -l.montant) { out.set(l.id, { statut: 'perso', repli: null, raison: `annule ${c.id}, classée perso par la règle ${c.regle} : hors LMNP, les deux ensemble (${v.raison})`, verdict: v.verdict, pieces, entite: null }); continue; }
    reste(c.statut === 'classee' ? `à prouver : annule ${c.id}, classée ${c.type} (charge ou autre) par la règle ${c.regle} ; gardée en repli, jamais une charge déduite avec son remboursement ignoré` : `annulation dont la contrepartie ${c.id} est à prouver`, v);
  }
  return out;
}
