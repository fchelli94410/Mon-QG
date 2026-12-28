// Lot e48-carte (23/12/2026, fiche docs/lancements/LOT-e48-carte.json relue « pro », maquette validée par l'utilisateur le 23/12) :
// carte « Liasse <année> · cases prouvées » de l'Accueil Compta d'une société à l'IS (GET /api/compta-etat?s=<société>&an=<année>&vue=cases-prouvees).
// Lecture seule, aucun statut ni montant écrit. Un seul calcul : compta/preuves/preuve-case.js › classerCases (lot e48-calc).
//  - fraîcheur : chercherLiasseEntite (api/_compta_liasse_entite.js), telle quelle ; calcul périmé = aucune case juste ni par calcul ;
//  - journal classé = celui que cite le jeu de la liasse (sources.journal) ; liasse et journal relus = mêmes clés que la fraîcheur, sinon erreur ;
//  - montants « à 0 » : montant de l'appli seul (jamais la plaquette ni le montant repris) ; null n'est pas 0 ;
//  - affichage : date, libellé et lignes de l'écriture lus ; pièce = champ « nom » de la fiche doc: citée ; aucun net ni signe calculé.
// Lot e48-carte-2 (fiche docs/lancements/LOT-e48-carte-2.json relue « pro ») : erreurs = phrase française + statut HTTP (statut_http,
// enlevé par la route) + détail technique à part (jamais affiché) ; base muette coupée à 15 s ; calcul périmé = « calcul à refaire »,
// raisons en mots simples, aucune case ni compteur (aucun ancien chiffre montré).
// Lot e48-carte-3 (fiche docs/lancements/LOT-e48-carte-3.json relue « pro ») : liste d'abord (cases avec état, raison, valeur de l'appli,
// nombre d'écritures, aucune écriture) ; écritures d'UNE case à la demande (caseDemandee + jeuDemande), même calcul que la liste ;
// raisons rendues sans empreinte ni clé (sansEmpreinte) ; jeuActif mémorisé pendant la requête (journal lu une seule fois).
import { classerCases, docsDe, etatPourCase } from '../compta/preuves/preuve-case.js';
import { REPRIS } from '../compta/preuves/reprise-n1.js';
import { LIASSE_CASES, idCase } from '../compta/faits/liasse-cases.js';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const DEP = req('../config/liasse-dependances.json');
const CADRE_C = Object.keys(req('../config/liasse-cadre-c.json').cases).map((k) => `2065|${k}`); // lot is-cadre-c-1 : reprises de cases sans compte, ou options
export const REGLE_CASES = '« juste » = une pièce ET une ligne de banque pour chaque écriture de la case ; « sans banque par nature » = écriture sans ligne de banque par nature (intérêts courus, extourne, inventaire : calcul ; à-nouveau repris de la clôture de l\'an dernier, lue dans le FEC de l\'exercice précédent ; affectation du résultat prouvée par le procès-verbal), comptée à part, jamais juste ; « à 0 sans écriture » comptée à part ; case non due (tableau 2033-E non à fournir) comptée à part, jamais juste ; le reste à prouver, avec sa raison';
const NON_DUE = 'non-due'; // lot liasse-chelsy-ameliorations-1

/** sorte d'erreur → [statut HTTP, phrase montrée à l'utilisateur] */
export const ERREURS_CASES = {
  lente: [503, 'La base répond trop lentement. Recharge la page dans une minute.'],
  absente: [503, 'La base n\'est pas branchée : les cases prouvées ne peuvent pas être lues.'],
  change: [409, 'Le calcul vient de changer pendant la lecture. Recharge la page.'],
  illisible: [500, 'Le calcul rangé est illisible : il faut un passage réussi du robot « Journal de banque ».'],
  autre: [500, 'Les cases prouvées n\'ont pas pu être lues. Recharge la page plus tard.'],
  case: [400, 'Case inconnue : recharge la page.'],
};

/**
 * Raison lisible : jetons doc: remplacés par le nom lu du fichier (sinon « document du lecteur <lecteur> »), clés fait:/jeu:/fin: par
 * « fait lu », toute empreinte (sha256:…, 16 caractères hexadécimaux ou plus) retirée. @param {any} t @param {Map<string, string>} [noms] doc: → nom lu
 */
export function sansEmpreinte(t, noms) {
  if (t === null || t === undefined) return t;
  let x = String(t).replace(/doc:[0-9a-f]{8,}:([A-Za-z0-9._-]+)/gi, (m, lec) => { const n = noms && noms.get(m); return n ? `« ${n} »` : `document du lecteur ${lec}`; });
  x = x.replace(/\b(?:fait|jeu|fin):[^\s;,)]+/g, 'fait lu').replace(/sha256:[0-9a-f]+/gi, 'empreinte').replace(/[0-9a-f]{16,}/gi, '…');
  return x.replace(/fait lu(?:[\s,;]+fait lu)+/g, 'fait lu');
}

/** jeuActif mémorisé pendant une requête : chaque jeu lu une seule fois (la route puis chercherLiasseEntite) @param {any} faits */
export function faitsMemo(faits) {
  /** @type {Map<string, Promise<any>>} */ const vus = new Map();
  return Object.assign(Object.create(faits), { jeuActif: (/** @type {string} */ r, /** @type {number} */ a) => { const k = `${r}|${a}`; if (!vus.has(k)) vus.set(k, faits.jeuActif(r, a)); return /** @type {Promise<any>} */ (vus.get(k)); } });
}
export const DELAI_CASES_MS = 15000; // sous les 20 s d'attente de l'écran (lot 49-2) et loin des 300 s de Vercel

/** @param {any} x erreur levée ou texte @returns {keyof typeof ERREURS_CASES} */
export function sorteErreur(x) {
  const m = String((x && x.message) || x || '');
  if (/pas branchée/.test(m)) return 'absente';
  if (/^base (5\d\d|429)\b|timeout|timed out|abort|fetch failed|ECONN|ETIMEDOUT|EAI_AGAIN|socket|network|terminated/i.test(m)) return 'lente';
  return 'autre';
}

/** @param {string} s @param {number} an @param {keyof typeof ERREURS_CASES} sorte @param {string} detail @param {Record<string, any>} [plus] */
function erreurCases(s, an, sorte, detail, plus = {}) {
  const [statut, phrase] = ERREURS_CASES[sorte];
  return { entite: s, an, ...plus, erreur: phrase, code_erreur: sorte, statut_http: statut, detail };
}

/** raisons de péremption de chercherLiasseEntite → mots simples (jamais le texte brut ni le code de version) @param {string[]} raisons */
export function raisonsSimples(raisons) {
  /** @type {[RegExp, string][]} */ const T = [[/^journal/, 'le journal de banque a été rangé à nouveau depuis le calcul'], [/^plaquette/, 'la plaquette du cabinet a été rangée à nouveau depuis le calcul'],
    [/^comptes des SCI/, 'les comptes des SCI ont été rangés à nouveau depuis le calcul'], [/^pièces juridiques/, 'des pièces juridiques ont été rangées à nouveau depuis le calcul'],
    [/autre version/, 'le code de l\'appli a changé depuis le calcul']];
  const out = (raisons && raisons.length ? raisons : ['']).map((r) => { const t = T.find(([re]) => re.test(String(r))); return t ? t[1] : 'le calcul n\'est plus à jour'; });
  return [...new Set(out)];
}

/** cases dont une part ne vient d'aucun compte (corrections fiscales, résultat fiscal), et les totaux qui en dépendent */
export function casesSansCompte() {
  const sans = new Set([...Object.keys(DEP.corrections || {}), ...Object.keys(DEP.resultat_fiscal || {}), ...CADRE_C].filter((k) => !k.startsWith('_')));
  const formules = [...Object.entries(DEP.totaux || {}), ...Object.entries(DEP.resultat_fiscal || {})].filter(([k]) => !k.startsWith('_'));
  for (let change = true; change;) {
    change = false;
    for (const [id, f] of formules) if (!sans.has(id) && [...(f.plus || []), ...(f.moins || [])].some((x) => sans.has(x))) { sans.add(id); change = true; }
  }
  return sans;
}

/**
 * @param {string} s id de la société (config) @param {number} an année affichée
 * @param {{ faits: any, lireCles: (cles: string[]) => Promise<Map<string, any>>, liasseEntite?: Function, journalDe?: (e: string) => any, estSociete: (s: string) => boolean, delaiMs?: number, caseDemandee?: string | null, jeuDemande?: string | null }} d
 */
export async function etatCasesProuvees(s, an, d) {
  /** @type {any} */ let t;
  const limite = new Promise((ok) => { t = setTimeout(() => ok(erreurCases(s, an, 'lente', `pas de réponse de la base en ${d.delaiMs ?? DELAI_CASES_MS} ms`)), d.delaiMs ?? DELAI_CASES_MS); });
  try { return await Promise.race([lireCasesProuvees(s, an, d), limite]); } finally { clearTimeout(t); }
}

/** @param {string} s @param {number} an @param {any} d */
async function lireCasesProuvees(s, an, d) {
  if (!d.estSociete(s)) return { entite: s, an, sans_carte: true, note: 'preuve pièce + banque par case : liasses des sociétés seulement' };
  if (!d.faits) return erreurCases(s, an, 'absente', 'base des faits pas branchée');
  const e = s.toLowerCase(), E = s.toUpperCase(), F = faitsMemo(d.faits);
  try {
    // année affichée ; sans liasse rangée (absence lue, pas une erreur) : l'année d'avant, dite dans la réponse
    let lu = an, actif = await F.jeuActif(`liasse-appli-${e}`, an);
    if (!actif) { lu = an - 1; actif = await F.jeuActif(`liasse-appli-${e}`, lu); }
    if (!actif) return { entite: s, an, absente: true, note: 'pas de liasse rangée (passage du robot « Journal de banque » avec plaquette réglée)', regle: REGLE_CASES };
    const lire = d.liasseEntite || (await import('./_compta_liasse_entite.js')).chercherLiasseEntite;
    const r = await lire(lu, E, { max: 2000 }, '', F);
    if (r.erreur) return erreurCases(s, an, sorteErreur(r.erreur), String(r.erreur), { an_liasse: lu });
    const v = actif.valeur;
    if (!v || typeof v.cases !== 'object' || !v.cases) return erreurCases(s, an, 'illisible', 'liasse illisible (jeu sans cases)', { an_liasse: lu });
    if (r.enPlus.jeu !== actif.cle) return erreurCases(s, an, 'change', 'jeu de la liasse changé pendant la lecture', { an_liasse: lu });
    if (d.jeuDemande && d.jeuDemande !== actif.cle) return erreurCases(s, an, 'change', 'jeu de la liasse changé depuis la lecture de la liste', { an_liasse: lu });
    // calcul périmé (autre version du code, journal ou plaquette rangés à nouveau) : « calcul à refaire », avant tout contrôle du journal
    if (!r.enPlus.a_jour) {
      const brutes = r.enPlus.raisons_perime || [];
      return { entite: s, an, an_liasse: lu, jeu: actif.cle, a_jour: false, a_refaire: true, raisons_perime: raisonsSimples(brutes), detail: brutes.join(' ; ') || 'calcul périmé', regle: REGLE_CASES,
        note: 'les chiffres reviennent après le prochain passage réussi du robot « Journal de banque »' };
    }
    const jo = await F.jeuActif(`journal-${e}`, lu);
    if (!jo || !v.sources || jo.cle !== v.sources.journal) return erreurCases(s, an, 'change', 'journal changé pendant la lecture', { an_liasse: lu });
    const journal = jo.valeur;
    if (!journal || !Array.isArray(journal.ecritures)) return erreurCases(s, an, 'illisible', 'journal illisible (jeu sans écritures)', { an_liasse: lu });
    const ecr = journal.ecritures;
    // fiches des documents cités (quelques centaines d'octets chacune) : présence en base et nom du fichier
    const cites = [...new Set(ecr.flatMap((x) => (x.lignes || []).flatMap((/** @type {any} */ l) => docsDe(l.preuve))))];
    const fiches = cites.length ? await d.lireCles(cites) : new Map();
    const cfg = (d.journalDe || (await import('../compta/faits/journal.js')).journalDe)(E);
    /** @type {Map<string, string>} */ const noms = new Map([...fiches].filter(([, f]) => f && typeof f.nom === 'string' && f.nom).map(([k, f]) => [k, f.nom]));
    const o = { docs: new Set(fiches.keys()), virement: cfg && cfg.virement_interne ? String(cfg.virement_interne) : null };
    /** @type {Map<string, number | null>} */ const montants = new Map(r.lignes.map((/** @type {any} */ l) => [l.case, Number.isFinite(l.appli) ? l.appli : null]));
    const casesJeu = Object.fromEntries(LIASSE_CASES.cases.map((c) => [idCase(c.formulaire, c.case), v.cases[idCase(c.formulaire, c.case)] || null]));
    const { cases, classes } = classerCases({ ecritures: ecr, preuves_lignes: journal.preuves_lignes === true }, /** @type {any} */ (casesJeu), o, montants);
    const sansCompte = casesSansCompte();
    const lignesParId = new Map(r.lignes.map((/** @type {any} */ l) => [l.case, l]));
    const liste = LIASSE_CASES.cases.map((c) => {
      const id = idCase(c.formulaire, c.case), x = /** @type {any} */ (cases.get(id)), jeu = casesJeu[id], l = lignesParId.get(id) || {};
      let etat = x.etat, raison = x.raison;
      if (!jeu) { etat = 'a-prouver'; raison = 'case absente du jeu (liste commune changée depuis le calcul) : relancer le robot'; }
      // lot liasse-chelsy-ameliorations-1 (relecture, MOYEN 2) : case non due (tableau 2033-E non à fournir) : état à part, jamais comptée juste
      else if (jeu.non_a_fournir === true) {
        etat = NON_DUE;
        raison = typeof jeu.raison === 'string' && jeu.raison.startsWith('non à fournir : ') ? jeu.raison
          : `non à fournir : case non due (tableau 2033-E non à fournir), statut « ${jeu.statut || 'aucun'} » au calcul, comparée à la plaquette comme contrôle seulement${jeu.raison ? ` : ${jeu.raison}` : ''}`;
      }
      else if (jeu.statut !== 'juste' && jeu.statut !== REPRIS) raison = `statut « ${jeu.statut || 'aucun'} » au calcul de la liasse${jeu.raison ? ` : ${jeu.raison}` : ''}`;
      else if ((etat === 'juste' || etat === 'calcul') && sansCompte.has(id)) { etat = 'a-prouver'; raison = 'une part de la case ne vient d\'aucun compte (corrections fiscales ou résultat fiscal) : pas de pièce ni de banque montrées'; }
      // lot FCI-34-ecart-2 : comparaison recopiée de la ligne de la liasse (sans calcul) ; champ absent (ancienne version) laissé absent : l'écran dit « écart non lu »
      const cmp = 'calcule' in l ? { calcule: l.calcule, imprime_centimes: l.imprime_centimes, ecart: l.ecart, raison_ecart: sansEmpreinte(l.raison_ecart, noms), partiel: l.partiel, aucune_ligne: l.aucune_ligne, calcule_repris: l.calcule_repris } : {};
      return { case: id, formulaire: c.formulaire, code: c.case, libelle: c.libelle, etat, raison: sansEmpreinte(raison, noms), appli: l.appli ?? null, type_valeur: l.type_valeur || c.type || 'montant', ...cmp, ...(etat === NON_DUE ? { non_a_fournir: true } : {}),
        n_ecritures: x.ecritures.length, _idx: /** @type {number[]} */ (x.ecritures), _comptes: new Set((jeu && jeu.comptes) || []) };
    });
    const base = { entite: s, an, an_liasse: lu, jeu: actif.cle, journal: jo.cle, a_jour: true, regle: REGLE_CASES };
    const sortie = (/** @type {any} */ c) => { const { _idx, _comptes, ...y } = c; return y; };
    if (d.caseDemandee !== undefined && d.caseDemandee !== null) {
      const c = liste.find((y) => y.case === d.caseDemandee);
      if (!c) return erreurCases(s, an, 'case', 'case hors de la liste commune', { an_liasse: lu });
      const ecritures = c._idx.map((i) => {
        const x = ecr[i], k = etatPourCase(classes[i], [...c._comptes].map(String)), b = x.origine === 'banque' ? (x.lignes || [])[0] : null;
        return { date: x.date || null, lib: x.lib || null, etat: k.etat, raison: sansEmpreinte(k.raison, noms),
          lignes: (x.lignes || []).filter((/** @type {any} */ y) => c._comptes.has(String(y.compte))).map((/** @type {any} */ y) => ({ compte: String(y.compte), debit: y.debit || 0, credit: y.credit || 0 })),
          banque: b ? { date: x.date || null, compte: String(b.compte), debit: b.debit || 0, credit: b.credit || 0 } : null,
          pieces: k.pieces.map((p) => ({ doc: p, nom: noms.get(p) || null, fiche: fiches.has(p) })) }; // fiche = lien possible (lot e48-carte-4)
      });
      return { ...base, ...sortie(c), ecritures, montants: 'centimes (lignes du journal de l\'appli)' };
    }
    const compte = { juste: 0, calcul: 0, zero: 0, a_prouver: 0, non_due: 0 };
    for (const c of liste) compte[c.etat === 'a-prouver' ? 'a_prouver' : c.etat === NON_DUE ? 'non_due' : /** @type {'juste' | 'calcul' | 'zero'} */ (c.etat)]++;
    const reprises = Object.values(casesJeu).filter((/** @type {any} */ c) => c && c.statut === REPRIS).length; // lot reprise-n1-2 : égales, appuyées sur un solde repris ; rangées dans « calcul » ou « à prouver », jamais « juste »
    return { ...base, total: liste.length, compte, reprises, cases: liste.map(sortie), montants: 'appli = euros arrondis de la liasse de l\'appli (valeur telle que lue si la case n\'est pas un montant) ; écritures d\'une case : case=<case>&jeu=<jeu>' };
  } catch (x) {
    return erreurCases(s, an, sorteErreur(x), `lecture impossible : ${String((x && /** @type {any} */ (x).message) || x)}`);
  }
}
