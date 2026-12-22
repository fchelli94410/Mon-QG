// Lot A-5a-3 (correction de la 1re relecture « non », 22/12/2026), sorti de api/_compta_base.js (≤ 700 lignes).
//  - liasseFraiche : base-liasse:<an> et sa fraîcheur (api/_compta_liasse_suivi.js › liasseAJour, sources de fin_lmnp comprises),
//    même règle pour chercher_base table « liasse » et table « fin » ;
//  - chercherFin : table « fin » de chercher_base. G1 (GRAVE) : UNE seule source par chiffre. Dotations : base-fin:<an>
//    (compta/preuves/fin-annee.js, fin-2, sans acquisitions). Acquisitions de l'exercice : base-liasse:<an> › fin_lmnp.acquisitions
//    (compta/preuves/acquisitions.js, contrôle bloquant passé), jamais recalculées ici ; montant vérifié seulement pour une
//    acquisition « prouvee » de ce module. Liasse absente ou périmée, fin d'année LMNP en erreur, acquisitions en erreur ou sans
//    contrôle passé = erreur dite (rien n'est rendu), jamais une liste vide ni un 0.
import { VERSION_FIN } from '../compta/preuves/fin-annee.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { liasseAJour } from './_compta_liasse_suivi.js';
import { memeBien } from './_meme_bien.js';

/** statuts d'une acquisition (compta/preuves/acquisitions.js) permis au filtre de chercher_base table « fin » */
export const STATUTS_FIN = ['prouvee', 'a-prouver'];

/** base-liasse et sa fraîcheur @param {any} depot @param {number} an @param {(d: any) => any} faitsDe
 * @returns {Promise<{ l: any, fr: { ok: boolean, raison?: string }, jg: any, jp: any, ja: any, jr: any }>} */
export async function liasseFraiche(depot, an, faitsDe) {
  const [l, b, li, jg, jp, ja, jr] = await Promise.all([depot.etatLire(`base-liasse:${an}`), depot.etatLire(`base-banque:${an}`), depot.etatLire(`base-liens:${an}`), depot.etatLire(`base-juge-liasse:${an}`),
    depot.etatLire(`base-juge-liasse-prec:${an}`), depot.etatLire(`base-juge-accuse:${an}`), depot.etatLire(`base-juge-prets:${an}`)]);
  const fx = faitsDe(depot), jeuFec = fx ? await fx.jeuActif('fec', an) : null;
  const finLmnp = await (await import('../compta/preuves/fin-lmnp.js')).signatureFinLmnp({ fx, an, precA: jp ? jp.page_2033a || null : null }); // lot A-5a-1
  const j31 = fx ? await fx.jeuActif('f2031', an) : null; // lot A-5c-2 : 2031 relue = liasse à recalculer
  return { l, fr: liasseAJour(l, { version: VERSION_LIASSE, b, li, jeuFec, jg, jp, ja, jr, finLmnp, f2031: j31 ? j31.cle : null }), jg, jp, ja, jr };
}

/**
 * @param {{ depot: any, an: number, a: any, q: string, faitsDe: (d: any) => any, contient: (q: string, champs: any[]) => boolean, empreinteImmos: string }} e
 * @returns {Promise<{ erreur: string } | { lignes: any[], enPlus: Record<string, any> }>}
 */
export async function chercherFin({ depot, an, a, q, faitsDe, contient, empreinteImmos }) {
  // dotations (lot 25) : base-fin, rendue seulement si elle suit la banque, les liens, le FEC et le tableau du cabinet
  const [f, b, li] = await Promise.all([depot.etatLire(`base-fin:${an}`), depot.etatLire(`base-banque:${an}`), depot.etatLire(`base-liens:${an}`)]);
  const fx = faitsDe(depot), jeuFec = fx ? await fx.jeuActif('fec', an) : null;
  if (!f || !Array.isArray(f.dotations) || f.version !== VERSION_FIN) return { erreur: 'fin d\'année pas encore calculée pour cet exercice (tableau du cabinet de l\'exercice et FEC rangé requis)' };
  if (!b || !li || f.banque_maj !== b.maj || f.maj !== li.maj || !jeuFec || f.fec_jeu !== jeuFec.cle || f.immos_sha !== empreinteImmos) return { erreur: 'fin d\'année à vérifier : calculée avant les dernières lignes, liens, FEC ou tableau des amortissements (noter_pieces ou robot « Classement » à relancer)' };
  // acquisitions (lot A-5a-3) : seule source, fin_lmnp de la liasse fraîche
  const { l, fr } = await liasseFraiche(depot, an, faitsDe);
  if (!fr.ok) return { erreur: `acquisitions de l'exercice à vérifier : liasse ${fr.raison === 'absente' ? 'pas encore calculée' : 'calculée avant les dernières sources'} (robot « Classement » à relancer)` };
  const fl = l.fin_lmnp, ac = fl && typeof fl === 'object' && !fl.erreur ? fl.acquisitions : null;
  if (!ac || typeof ac !== 'object' || ac.erreur || !Array.isArray(ac.acquisitions) || !Array.isArray(ac.controle) || ac.controle.length) {
    return { erreur: `acquisitions de l'exercice non rendues : ${String((ac && ac.erreur) || (fl && fl.erreur) || 'absentes ou sans contrôle passé').slice(0, 160)}` };
  }
  const lignes = ac.acquisitions.filter((/** @type {any} */ x) => (!q || contient(q, [x.libelle, ...(x.raisons || []), x.compte])) && (!a.statut || x.statut === a.statut) && (!a.bien || memeBien(x.bien, a.bien)))
    .map((/** @type {any} */ x) => ({ ...x, montant_verifie: x.statut === 'prouvee' }));
  return { lignes, enPlus: { compte_fin: f.compte, totaux: f.totaux, sous_totaux_differents: f.sousTotaux.filter((/** @type {any} */ x) => !x.egal),
    dotations_differentes: f.dotations.filter((/** @type {any} */ x) => !x.egal), hors_lot: f.hors_lot, fec_jeu: f.fec_jeu, maj: f.maj,
    version_acquisitions: ac.version, raisons_acquisitions: ac.raisons, completude: ac.completude, comptes_acquisitions: ac.comptes, compte_acquisitions: ac.compte,
    paiements_acquisitions: ac.paiements ?? null, // lot A23b : nombre et total par statut de paiement, jamais mélangés ; détail par ligne : verdict_paiement
    gerants_sans_jeu: ac.gerants_sans_jeu || null, source_acquisitions: 'compta/preuves/acquisitions.js (base-liasse › fin_lmnp.acquisitions)',
    dotations_jours: fl.dotations || null, // lot A28a : dotations en jours réels (compta/preuves/dotations-jours.js), 3 sommes jamais mélangées
    montant_est: 'débit de l\'acquisition de l\'exercice (centimes) ; vérifié seulement si « prouvee » ; dotations en centimes' } };
}
