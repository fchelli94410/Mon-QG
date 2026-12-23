// Lot e48-1 (23/12/2026, fiche docs/lancements/LOT-e48-1.json relue « pro ») : « X justes sur Y » par entité et par année, pour la
// page /justes (GET /api/compta-etat?s=<entité>&an=<année>&vue=justes). Lecture seule, aucun calcul de statut :
//  - X et Y = justes() de la métrique 13 (compta/preuves/justes-liasse.js, partagé avec tableau-nuit.js), sur le jeu actif de la liasse de l'entité ;
//  - lignes : sociétés = chercherLiasseEntite (api/_compta_liasse_entite.js) ; location meublée = base-liasse:<an> ;
//  - fraîcheur, la plus stricte des règles existantes : sociétés = a_jour de chercherLiasseEntite ET perime() de la métrique 13
//    (chaque jeu source, sources des sources comprises, encore actif chez son robot) ; location meublée = liasseFraiche
//    (api/_compta_fin_table.js) ET accord du jeu « liasse » avec base-liasse (métrique 13). Calcul périmé = aucune case juste.
// « juste » = statut du dernier calcul (lu), jamais affirmé ici comme preuve banque + pièce : le détail vient au lot e48-2.
import { justes, perime, sourcesDe } from '../compta/preuves/justes-liasse.js';
import { arrondiEuro } from '../compta/preuves/liasse.js';
import { contenuLiasse, idCase } from './_compta_liasse_suivi.js';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';

const PRINCIPALE = 'lmnp';
const LIBELLES = new Map(LIASSE_CASES.cases.map((c) => [`${c.formulaire}|${c.case}`, c.libelle]));

/**
 * Jeux actifs nécessaires à perime() pour un jeu, lus une fois chacun (sources des sources comprises), puis perime() lui-même.
 * @param {{ jeuActif: (robot: string, an: number) => Promise<{ cle: string, valeur: any } | null> }} faits @param {any} v
 * @returns {Promise<string | null>} nom du robot dont le jeu a changé, ou null
 */
export async function perimeLu(faits, v) {
  /** @type {Map<string, { cle: string, valeur: any } | null>} */ const actifs = new Map();
  const a_lire = [v];
  for (let tour = 0; a_lire.length && tour < 50; tour++) {
    const w = a_lire.shift();
    for (const s of sourcesDe(w)) {
      const m = /^jeu:([^:]+):(\d{4}):/.exec(s);
      if (!m || actifs.has(`${m[1]}:${m[2]}`)) continue;
      const a = await faits.jeuActif(m[1], Number(m[2]));
      actifs.set(`${m[1]}:${m[2]}`, a);
      if (a && a.cle === s) a_lire.push(a.valeur);
    }
  }
  return perime({ actif: (robot, an) => actifs.get(`${robot}:${an}`) || null }, v);
}

/** euros arrondis d'un montant en centimes, null sinon @param {any} c */
const euros = (c) => (Number.isInteger(c) ? arrondiEuro(c) : null);

/**
 * @param {string} s entité (lmnp, id de société, perso) @param {number} an
 * @param {{ faits: any, depot: any, liasseEntite?: (an: number, e: string, a: any, q: string, f: any) => Promise<any>, liasseFraiche?: (depot: any, an: number, faitsDe: (d: any) => any) => Promise<any> }} d
 */
export async function etatJustes(s, an, d) {
  const regle = '« juste » = statut du dernier calcul de la liasse, lu tel quel (preuve banque et pièce de chaque case : lot e48-2) ; tout autre statut = à prouver ; calcul périmé = aucune case juste';
  if (s === 'perso') return { entite: s, an, sans_liasse: true, note: 'pas de liasse : déclaration de revenus, autre écran', regle };
  if (!d.faits) return { entite: s, an, erreur: 'base des faits pas branchée' };
  const robot = s === PRINCIPALE ? 'liasse' : `liasse-appli-${s}`;
  const actif = await d.faits.jeuActif(robot, an);
  if (!actif) return { entite: s, an, absente: true, note: s === PRINCIPALE ? 'pas de liasse rangée pour cette année (robot « Classement »)' : 'pas de liasse rangée pour cette année (aucun passage du robot « Journal de banque » avec plaquette réglée)', regle };
  const ici = justes(actif.valeur);
  if (!ici) return { entite: s, an, erreur: 'liasse illisible (forme du jeu inconnue)', jeu: actif.cle };
  const X = new Set(ici.jeu.prouvees_journal);
  /** @type {any[]} */ let cases; /** @type {string[]} */ const perimes = []; /** @type {string[]} */ let causes = [];
  if (s === PRINCIPALE) {
    const { liasseFraiche } = d.liasseFraiche ? { liasseFraiche: d.liasseFraiche } : await import('./_compta_fin_table.js');
    const { l, fr } = await liasseFraiche(d.depot, an, () => d.faits);
    if (!l) return { entite: s, an, absente: true, note: 'pas de liasse rangée pour cette année (base-liasse absente : robot « Classement »)', regle };
    if (!Array.isArray(l.cases)) return { entite: s, an, erreur: 'liasse illisible (base-liasse sans cases)', jeu: actif.cle };
    if (!fr.ok) perimes.push(fr.raison === 'absente' ? 'liasse à recalculer (calcul d\'une autre version)' : 'liasse calculée avant les dernières sources (banque, liens, FEC, liasse déposée, prêts, fin d\'année ou 2031)');
    const jour = /** @type {any} */ (justes(contenuLiasse(l))).jeu.prouvees_journal.slice().sort().join();
    if (jour !== [...X].sort().join()) perimes.push('jeu « liasse » différent de la liasse calculée (robot « Classement » à relancer)');
    cases = l.cases.map((/** @type {any} */ x) => {
      const id = idCase(x), j = x.statut === 'prouvee';
      return { case: id, formulaire: x.formulaire, code: x.case, libelle: LIBELLES.get(id) || null, statut_calcul: x.statut, juste: j, appli: j ? euros(x.prouve_centimes) : null,
        cabinet: Number.isInteger(x.fec_centimes) ? euros(x.fec_centimes) : Number.isFinite(x.cabinet) ? x.cabinet : null, /* 2033-B : FEC en centimes ; 2033-A, C, D : cabinet en euros (liasse-entiere.js) */ raison: j ? null : (Array.isArray(x.causes) && x.causes.length ? x.causes.map((/** @type {any} */ c) => c.cause).join(' ; ') : `statut « ${x.statut} »`) };
    });
  } else {
    const lire = d.liasseEntite || (await import('./_compta_liasse_entite.js')).chercherLiasseEntite;
    const r = await lire(an, s.toUpperCase(), { max: 2000 }, '', d.faits);
    if (r.erreur) return { entite: s, an, erreur: r.erreur, jeu: actif.cle };
    if (r.enPlus.jeu !== actif.cle) return { entite: s, an, erreur: 'jeu de la liasse changé pendant la lecture : recharger', jeu: actif.cle };
    if (!r.enPlus.a_jour) perimes.push(...(r.enPlus.raisons_perime || ['calcul périmé']));
    cases = r.lignes.map((/** @type {any} */ x) => ({ case: x.case, formulaire: x.formulaire, code: x.code, libelle: x.libelle, statut_calcul: x.statut, juste: x.statut === 'juste',
      appli: x.appli ?? null, cabinet: x.cabinet ?? null, raison: x.statut === 'juste' ? null : x.raison || (x.statut ? `statut « ${x.statut} »` : 'case sans statut') }));
    if (Array.isArray(r.enPlus.causes_globales)) causes = r.enPlus.causes_globales;
  }
  const vieux = await perimeLu(d.faits, actif.valeur);
  if (vieux) perimes.push(`jeu source « ${vieux} » rangé à nouveau depuis le calcul`);
  const nbJustes = cases.filter((c) => c.juste).length;
  if (!perimes.length && (nbJustes !== X.size || cases.filter((c) => c.juste).some((c) => !X.has(c.case)))) return { entite: s, an, erreur: 'liasse illisible (cases justes différentes du compteur de la métrique 13)', jeu: actif.cle };
  if (perimes.length) cases = cases.map((c) => (c.juste ? { ...c, juste: false, raison: `juste au dernier calcul, mais calcul périmé : ${perimes.join(' ; ')}` } : c));
  const vus = cases.filter((c) => c.juste);
  return { entite: s, an, jeu: actif.cle, a_jour: !perimes.length, ...(perimes.length ? { raisons_perime: perimes } : {}), regle,
    justes: vus.length, justes_calcul: X.size, dont_zero: vus.filter((c) => c.appli === 0).length, total: ici.total, causes_globales: causes,
    cases: cases.map((c) => ({ ...c, etat: c.juste ? 'juste' : 'a-prouver' })) };
}
