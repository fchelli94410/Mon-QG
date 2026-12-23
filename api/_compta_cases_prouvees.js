// Lot e48-carte (23/12/2026, fiche docs/lancements/LOT-e48-carte.json relue « pro », maquette validée par l'utilisateur le 23/12) :
// carte « Liasse <année> · cases prouvées » de l'Accueil Compta d'une société à l'IS (GET /api/compta-etat?s=<société>&an=<année>&vue=cases-prouvees).
// Lecture seule, aucun statut ni montant écrit. Un seul calcul : compta/preuves/preuve-case.js › classerCases (lot e48-calc).
//  - fraîcheur : chercherLiasseEntite (api/_compta_liasse_entite.js), telle quelle ; calcul périmé = aucune case juste ni par calcul ;
//  - journal classé = celui que cite le jeu de la liasse (sources.journal) ; liasse et journal relus = mêmes clés que la fraîcheur, sinon erreur ;
//  - montants « à 0 » : montant de l'appli seul (jamais la plaquette ni le montant repris) ; null n'est pas 0 ;
//  - affichage : date, libellé et lignes de l'écriture lus ; pièce = champ « nom » de la fiche doc: citée ; aucun net ni signe calculé.
import { classerCases, docsDe } from '../compta/preuves/preuve-case.js';
import { LIASSE_CASES, idCase } from '../compta/faits/liasse-cases.js';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const DEP = req('../config/liasse-dependances.json');
export const REGLE_CASES = '« juste » = une pièce ET une ligne de banque pour chaque écriture de la case ; « par calcul » = écriture sans banque par nature (intérêts courus, extourne, inventaire), comptée à part ; « à 0 sans écriture » comptée à part ; le reste à prouver, avec sa raison';

/** cases dont une part ne vient d'aucun compte (corrections fiscales, résultat fiscal), et les totaux qui en dépendent */
export function casesSansCompte() {
  const sans = new Set([...Object.keys(DEP.corrections || {}), ...Object.keys(DEP.resultat_fiscal || {})].filter((k) => !k.startsWith('_')));
  const formules = [...Object.entries(DEP.totaux || {}), ...Object.entries(DEP.resultat_fiscal || {})].filter(([k]) => !k.startsWith('_'));
  for (let change = true; change;) {
    change = false;
    for (const [id, f] of formules) if (!sans.has(id) && [...(f.plus || []), ...(f.moins || [])].some((x) => sans.has(x))) { sans.add(id); change = true; }
  }
  return sans;
}

/**
 * @param {string} s id de la société (config) @param {number} an année affichée
 * @param {{ faits: any, lireCles: (cles: string[]) => Promise<Map<string, any>>, liasseEntite?: Function, journalDe?: (e: string) => any, estSociete: (s: string) => boolean }} d
 */
export async function etatCasesProuvees(s, an, d) {
  if (!d.estSociete(s)) return { entite: s, an, sans_carte: true, note: 'preuve pièce + banque par case : liasses des sociétés seulement' };
  if (!d.faits) return { entite: s, an, erreur: 'base des faits pas branchée' };
  const e = s.toLowerCase(), E = s.toUpperCase();
  try {
    // année affichée ; sans liasse rangée (absence lue, pas une erreur) : l'année d'avant, dite dans la réponse
    let lu = an, actif = await d.faits.jeuActif(`liasse-appli-${e}`, an);
    if (!actif) { lu = an - 1; actif = await d.faits.jeuActif(`liasse-appli-${e}`, lu); }
    if (!actif) return { entite: s, an, absente: true, note: 'pas de liasse rangée (passage du robot « Journal de banque » avec plaquette réglée)', regle: REGLE_CASES };
    const lire = d.liasseEntite || (await import('./_compta_liasse_entite.js')).chercherLiasseEntite;
    const r = await lire(lu, E, { max: 2000 }, '', d.faits);
    if (r.erreur) return { entite: s, an, an_liasse: lu, erreur: r.erreur };
    const v = actif.valeur;
    if (!v || typeof v.cases !== 'object' || !v.cases) return { entite: s, an, an_liasse: lu, erreur: 'liasse illisible (jeu sans cases)' };
    if (r.enPlus.jeu !== actif.cle) return { entite: s, an, an_liasse: lu, erreur: 'jeu de la liasse changé pendant la lecture : recharger' };
    const jo = await d.faits.jeuActif(`journal-${e}`, lu);
    if (!jo || !v.sources || jo.cle !== v.sources.journal) {
      if (r.enPlus.a_jour) return { entite: s, an, an_liasse: lu, erreur: 'journal changé pendant la lecture : recharger' };
    }
    const journal = jo && jo.valeur;
    if (r.enPlus.a_jour && (!journal || !Array.isArray(journal.ecritures))) return { entite: s, an, an_liasse: lu, erreur: 'journal illisible (jeu sans écritures)' };
    const perimes = r.enPlus.a_jour ? [] : (r.enPlus.raisons_perime || ['calcul périmé']);
    const ecr = journal && Array.isArray(journal.ecritures) ? journal.ecritures : [];
    // fiches des documents cités (quelques centaines d'octets chacune) : présence en base et nom du fichier
    const cites = [...new Set(ecr.flatMap((x) => (x.lignes || []).flatMap((/** @type {any} */ l) => docsDe(l.preuve))))];
    const fiches = cites.length ? await d.lireCles(cites) : new Map();
    const cfg = (d.journalDe || (await import('../compta/faits/journal.js')).journalDe)(E);
    const o = { docs: new Set(fiches.keys()), virement: cfg && cfg.virement_interne ? String(cfg.virement_interne) : null };
    /** @type {Map<string, number | null>} */ const montants = new Map(r.lignes.map((/** @type {any} */ l) => [l.case, Number.isFinite(l.appli) ? l.appli : null]));
    const casesJeu = Object.fromEntries(LIASSE_CASES.cases.map((c) => [idCase(c.formulaire, c.case), v.cases[idCase(c.formulaire, c.case)] || null]));
    const { cases, classes } = classerCases({ ecritures: ecr, preuves_lignes: !!(journal && journal.preuves_lignes === true) }, /** @type {any} */ (casesJeu), o, montants);
    const sansCompte = casesSansCompte();
    const lignesParId = new Map(r.lignes.map((/** @type {any} */ l) => [l.case, l]));
    /** @type {Set<number>} */ const utiles = new Set();
    const liste = LIASSE_CASES.cases.map((c) => {
      const id = idCase(c.formulaire, c.case), x = /** @type {any} */ (cases.get(id)), jeu = casesJeu[id], l = lignesParId.get(id) || {};
      let etat = x.etat, raison = x.raison;
      if (!jeu) { etat = 'a-prouver'; raison = 'case absente du jeu (liste commune changée depuis le calcul) : relancer le robot'; }
      else if (jeu.statut !== 'juste') raison = `statut « ${jeu.statut || 'aucun'} » au calcul de la liasse${jeu.raison ? ` : ${jeu.raison}` : ''}`;
      else if ((etat === 'juste' || etat === 'calcul') && sansCompte.has(id)) { etat = 'a-prouver'; raison = 'une part de la case ne vient d\'aucun compte (corrections fiscales ou résultat fiscal) : pas de pièce ni de banque montrées'; }
      if (perimes.length) { etat = 'a-prouver'; raison = `calcul périmé : ${perimes.join(' ; ')}`; }
      else if (etat === 'a-prouver' && jeu && jeu.statut === 'juste' && !x.ecritures.length && jeu.raison) raison = `${raison} (${jeu.raison})`;
      const comptes = new Set((jeu && jeu.comptes) || []);
      const ecritures = perimes.length ? [] : x.ecritures.map((/** @type {number} */ i) => {
        utiles.add(i);
        return { i, lignes: (ecr[i].lignes || []).filter((/** @type {any} */ y) => comptes.has(String(y.compte))).map((/** @type {any} */ y) => ({ compte: String(y.compte), debit: y.debit || 0, credit: y.credit || 0 })) };
      });
      return { case: id, formulaire: c.formulaire, code: c.case, libelle: c.libelle, etat, raison, appli: l.appli ?? null, ecritures };
    });
    const compte = { juste: 0, calcul: 0, zero: 0, a_prouver: 0 };
    for (const c of liste) compte[c.etat === 'a-prouver' ? 'a_prouver' : /** @type {'juste' | 'calcul' | 'zero'} */ (c.etat)]++;
    /** @type {Record<number, any>} */ const table = {};
    for (const i of [...utiles].sort((a, b) => a - b)) {
      const x = ecr[i], k = classes[i], b = x.origine === 'banque' ? (x.lignes || [])[0] : null;
      table[i] = { date: x.date || null, lib: x.lib || null, etat: k.etat, raison: k.raison,
        banque: b ? { date: x.date || null, compte: String(b.compte), debit: b.debit || 0, credit: b.credit || 0 } : null,
        pieces: k.pieces.map((p) => { const f = fiches.get(p); return { doc: p, nom: f && typeof f.nom === 'string' && f.nom ? f.nom : null }; }) };
    }
    return { entite: s, an, an_liasse: lu, jeu: actif.cle, journal: jo ? jo.cle : null, a_jour: !perimes.length, ...(perimes.length ? { raisons_perime: perimes } : {}), regle: REGLE_CASES,
      total: liste.length, compte, cases: liste, ecritures: table, montants: 'centimes (lignes du journal de l\'appli) ; appli = euros arrondis de la liasse de l\'appli' };
  } catch (x) {
    return { entite: s, an, erreur: `lecture impossible : ${String((x && /** @type {any} */ (x).message) || x)}` };
  }
}
