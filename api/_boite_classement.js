// 07/12/2026 (point 2 de docs/LISTE-100.md, exigence COL4) : classement des fichiers de la boîte d'arrivée de FCI, Chelsy et perso.
// 1) rangementsParFiche (pur) : une fiche SÛRE du contenu qui range le fichier dans la case d'un AUTRE groupe de la société
//    (type_doc « groupe|doc » : l'IA voit toutes les cases, api/_pieces.js fichiersGestion) vaut un choix de Franck
//    (fic|<id> → groupe|doc), où que le fichier soit rangé. Sûre = même règle que dans le groupe (appliquerFiches : confiance
//    ≥ 0,8, période lue sauf document « une fois »). Le choix de Franck passe toujours avant. dec = décisions + ces rangements
//    (classement et « à classer » seulement).
// 2) etatClassement : état léger d'une société pour la question « c'est quoi ? » de la nuit (api/_garde.js boiteNuit).

import { appliquerFiches, fichesPour } from './_pieces.js';
import { docDeLAnnee, fichiersDe, aujourdhuiParis, anValide } from './_lmnp.js';
import { lireDossiers } from './_lectures_dossiers.js';
import { PERSO } from './_config.js';

/** @param {any} soc @param {any[]} tous @param {number} an @param {Record<string, any>} decisions @param {Map<string, any> | null} fiches */
export function rangementsParFiche(soc, tous, an, decisions, fiches) {
  const parFicheAilleurs = new Map();
  if (fiches) for (const f of tous) {
    if (!f.id || decisions[`fic|${f.id}`] || parFicheAilleurs.has(f.id)) continue;
    const fi = fiches.get(f.id), m = /^([^|]+)\|(.+)$/.exec(String((fi && fi.type_doc) || ''));
    const cible = m && soc.groupes.find((/** @type {any} */ x) => x.id === m[1]);
    if (!cible) continue;
    const docs = cible.docs.map((/** @type {any} */ d) => docDeLAnnee(d, an)).filter((/** @type {any} */ d) => !d.absent);
    const r = appliquerFiches([{ id: f.id }], new Map([[f.id, { ...fi, type_doc: m[2], bien: null }]]), null, docs)[0];
    if (r.pour) parFicheAilleurs.set(f.id, { groupe: cible.id, pour: r.pour, ...(r.pFiche ? { pFiche: r.pFiche } : {}) });
  }
  const dec = parFicheAilleurs.size ? { ...decisions, ...Object.fromEntries([...parFicheAilleurs].map(([id, x]) => [`fic|${id}`, `${x.groupe}|${x.pour}`])) } : decisions;
  return { parFicheAilleurs, dec };
}

// 07/12 (point 2, COL4) : état LÉGER d'une société pour la question « c'est quoi ? » de la nuit : seulement les dossiers, les
// décisions et les fiches (ni banque, ni recherche partout, ni mails : etat_gestion perso à froid prenait 40 s sur 60).
// Même calcul des « à classer » que l'écran (etatDepuisFichiers). Dossier ou décisions illisibles = erreur : aucune question
// sur une lecture incomplète (un fichier déjà tranché serait redemandé). Fiches illisibles = erreurFiches (questions sans proposition).
/** @param {any} at @param {{ societe: string, an: number }} o */
export async function etatClassement(at, { societe, an }) {
  const { societeDe, cheminsGroupe, lireDecisions, decisionsAvecUniques, etatDepuisFichiers } = await import('./_gestion.js');
  const soc = societeDe(societe);
  if (!soc) return { erreur: 'société inconnue' };
  const a = anValide(an);
  if (!a) return { erreur: 'année illisible' };
  an = a;
  const chemins = [...new Set(soc.groupes.flatMap((gr) => cheminsGroupe(gr, an, true)))];
  const lus = new Map(), erreurs = [];
  const lireDec = (a) => lireDecisions(at, soc.decisions(a)).then((r) => { if (r.erreur) erreurs.push(r.erreur); return r.decisions; });
  const [m, decisionsAn, autresDec] = await Promise.all([lireDossiers(chemins, (ch, o) => fichiersDe(at, ch, o)), lireDec(an), Promise.all([an - 3, an - 2, an - 1, an + 1].map(lireDec))]);
  for (const c of chemins) { lus.set(c, m.get(c)); const v = m.get(c); if (v && v.erreur) erreurs.push(`${c} : ${v.erreur}`); }
  if (erreurs.length) return { erreur: `lecture incomplète : ${erreurs.slice(0, 3).join(' ; ')}`, societe: soc.id };
  const decisions = decisionsAvecUniques(decisionsAn, autresDec);
  const ids = [...lus.values()].flatMap((x) => ((x && x.fichiers) || []).map((f) => f.id));
  const { fiches, erreur: erreurFiches } = await fichesPour(ids).catch((e) => ({ fiches: null, erreur: e.message }));
  const e = etatDepuisFichiers(soc, lus, an, aujourdhuiParis(), decisions, [], [], PERSO, erreurFiches ? null : fiches, null);
  // docs de chaque groupe (id, nom, mots) : les propositions de la question viennent de toutes les cases de la société
  const docsGr = new Map(soc.groupes.map((gr) => [gr.id, gr.docs.map((d) => docDeLAnnee(d, an)).filter((d) => !d.absent).map((d) => ({ id: d.id, nom: d.nom, mots: d.mots }))]));
  return { societe: e.societe, nom: e.nom, an, racines: chemins, groupes: e.groupes.map((g) => ({ id: g.id, nom: g.nom, docs: docsGr.get(g.id) || [], aClasser: g.aClasser })), fiches: erreurFiches ? null : fiches, ...(erreurFiches ? { erreurFiches } : {}) };
}
