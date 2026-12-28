// Contrôle avant dépôt (05/12, faille A15) : pour l'année à déclarer, chaque déclaration du foyer (2042, 2044, DRI, 3916)
// reçoit un feu : rouge = à corriger avant de déposer, orange = à vérifier ou à compléter, vert = rien à redire.
// Et ce qui a changé depuis l'an dernier (cases apparues, disparues, montants très différents). Rien n'est recalculé ici :
// tout vient des contrôles déjà faits (A06, A07, A08, A10, A11, A12), réunis sur un seul écran.
import { imprimesDuFoyer, etatDeLAnnee } from './_feuille.js'; // lot imprimes-81-8 : imprimés du foyer pas encore relus (e.imprimes)

/** @typedef {{ niveau: 'rouge'|'orange', texte: string }} Point */
/** @typedef {{ nom: string, feu: 'rouge'|'orange'|'vert', points: Point[] }} Bloc */

const feuDe = (/** @type {Point[]} */ p) => (p.some((x) => x.niveau === 'rouge') ? 'rouge' : p.length ? 'orange' : 'vert');
const bloc = (nom, /** @type {Point[]} */ points) => /** @type {Bloc} */ ({ nom, feu: feuDe(points), points });
const rouge = (texte) => /** @type {Point} */ ({ niveau: 'rouge', texte });
const orange = (texte) => /** @type {Point} */ ({ niveau: 'orange', texte });
const fr = (/** @type {string} */ d) => String(d).split('-').reverse().join('/'); // date AAAA-MM-JJ → JJ/MM/AAAA
const ratés = (c) => (c || []).filter((x) => !x.ok).map((x) => rouge(`Contrôle raté : ${x.nom}`));

/**
 * @param {Record<string, any>} e état perso (etatPerso) : comparaisons, d2044, dri3916, regles, loiFinances, calendrier, imprimes
 * @param {number} an année de revenus à déclarer
 */
export function avantDepot(e, an) {
  const cmp = (e.comparaisons || []).find((x) => x.annee === an);
  const d44 = (e.d2044 || []).find((x) => x.annee === an);
  const dri = (e.dri3916 || []).find((x) => x.annee === an);
  const fmt = (v) => (v == null ? 'vide' : typeof v === 'boolean' ? (v ? 'cochée' : 'non cochée') : `${v} €`);
  const blocs = [
    bloc('2042 : cases', cmp ? (cmp.aVoir || []).map((x) => rouge(x.texte ? `${x.texte}, sans raison écrite` : `Case ${x.case} déclarée en ${an - 1} (${fmt(x.avant)}), absente en ${an}, sans raison écrite`)) : [orange(`Cases ${an} pas encore préparées : rien à comparer avec ${an - 1}.`)]),
    bloc('2044 : revenus fonciers', d44 ? [...(d44.erreurs || []).map(rouge), ...ratés(d44.controles), ...(d44.points || []).map((p) => orange(`${p.titre} : ${p.detail}`))] : [orange(`2044 ${an} pas encore préparée.`)]),
    bloc('DRI : revenus d’indépendant', dri ? [...ratés(dri.dri.controles), ...(dri.dri.points || []).map((p) => orange(`${p.titre} : ${p.detail}`))] : [orange(`DRI ${an} pas encore préparée.`)]),
    bloc('3916 : comptes à l’étranger', dri ? [...ratés(dri.d3916.controles), ...(dri.d3916.points || []).map((p) => orange(`${p.titre} : ${p.detail}`))] : [orange(`3916 ${an} pas encore préparé.`)]),
    bloc('Règles fiscales', [...((e.regles || []).length ? [orange(`${e.regles.length} règle(s) à revérifier pour ${an} : ${e.regles.map((r) => r.nom || r.regle).join(', ')} (détail dans « Règles fiscales à revérifier »).`)] : []), ...((e.loiFinances && e.loiFinances.alertes) || []).map(orange)])
  ];
  // 06/12 : points « à vérifier » écrits pour l'année (config/perso.json › anneeAAAA.aVerifier), toujours visibles en orange
  const aVerifier = (e.aVerifier || []).filter((x) => x.annee === an);
  if (aVerifier.length) blocs.push(bloc('À vérifier', aVerifier.map((x) => orange(x.texte))));
  // lot imprimes-81-8 : imprimés du foyer non « paru, relu » (rouge : à corriger avant de déposer) ; e.imprimes non fourni : rien (anciens essais)
  const imp = imprimesDuFoyer(etatDeLAnnee(e.imprimes, an));
  if (imp && imp.length) blocs.push(bloc('Imprimés officiels pas encore relus', imp.map(rouge)));
  const lim = ((e.calendrier && e.calendrier.echeances) || []).find((x) => x.id === `revenus-${an}`);
  if (lim) blocs.push(bloc('Date limite', lim.etat === 'en retard' ? [rouge(`Date limite du ${fr(lim.date)} dépassée.`)] : lim.confirmee ? [] : [orange(`Date limite estimée (${fr(lim.date)}) : à confirmer.`)]));
  const changements = cmp ? [
    ...(cmp.disparues || []).map((x) => ({ case: x.case, quoi: 'disparue', avant: x.avant, apres: null, explication: x.explication })),
    ...(cmp.nouvelles || []).map((x) => ({ case: x.case, quoi: 'nouvelle', avant: null, apres: x.apres, explication: x.explication })),
    ...(cmp.variations || []).map((x) => ({ case: x.case, quoi: 'montant très différent', avant: x.avant, apres: x.apres, explication: x.explication }))] : [];
  return { annee: an, feu: feuDe(blocs.flatMap((b) => b.points)), blocs, changements, limite: lim ? { date: lim.date, jours: lim.jours, confirmee: lim.confirmee } : null };
}
