// Lot A-5c (22/12/2026, action 62 de la feuille de route refaire-zero) : déclaration 2031 DÉPOSÉE (pages 2031, 2031 bis et sa
// suite de la plaquette jugée, config/liasses-deposees.json) lue UNE fois et rangée en FAITS (api/_faits.js). Le robot « Journal
// de banque » envoie le texte « pdftotext -layout ».
// Méthode : le texte de la page, sans espace, est comparé LIGNE À LIGNE à l'imprimé vierge de l'exercice (config/liasse-2031.json).
//   - toutes les lignes sont celles de l'imprimé : le contenu de chaque case est ce qui reste, une case sans contenu est « vide » ;
//   - une seule ligne inconnue ou manquante : rien ne dit à quelle case elle appartient, toute la page est illisible ;
//   - montant dans une rangée à deux colonnes : illisible (colonne non connue), jamais une colonne devinée.
// casesF2031 : les mêmes cases dans la liste de la liasse (formulaire, case, valeur calculée, valeur déposée, statut, causes).
// Fonctions pures. Aucun montant ni nom dans ce fichier.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { ORDRE_STATUTS } from '../preuves/liasse.js';

const req = createRequire(import.meta.url);
export const VERSION_2031 = req('../../config/lecteurs.json').f2031;
export const MODELES_2031 = /** @type {Record<string, Page[]>} */ (req('../../config/liasse-2031.json').modeles);
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');

/** @typedef {{ formulaire: string, repere: string, lignes: string[], cases: { case: string, libelle: string, type: string }[] }} Page */
/** @typedef {{ formulaire: string, case: string, libelle: string, type: string, valeur: string | number | null, vide: boolean, illisible: string | null }} CaseLue */

/** ligne sans espace, avec la colonne d'origine de chaque caractère */
function compacter(/** @type {string} */ ligne) {
  let t = ''; /** @type {number[]} */ const cols = [];
  for (let i = 0; i < ligne.length; i++) if (!/\s/.test(ligne[i])) { t += ligne[i]; cols.push(i); }
  return { t, cols };
}
const echappe = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** ligne du modèle → expression et cases de chaque trou ; ligne libre → zone @param {string} l @param {number} an */
function motif(l, an) {
  const z = /^\{\*([^@}]+)(?:@(.+))?\}$/.exec(l);
  if (z) return { zone: z[1].split('|'), limite: z[2] || null };
  /** @type {string[][]} */ const trous = [];
  const re = l.split(/(\{[^}]+\})/).map((x) => {
    if (x === '{=an}') return String(an);
    if (x === '{=an1}') return String(an + 1);
    if (!/^\{.+\}$/.test(x)) return echappe(x);
    trous.push(x.slice(1, -1).split('|')); return '(.*?)';
  }).join('');
  return { re: new RegExp(`^${re}$`), trous };
}

/** contenu d'une case selon son type @returns {{ valeur: string | number | null, illisible: string | null }} */
function valeurDe(/** @type {string} */ type, /** @type {string} */ s) {
  if (type === 'montant') return /^-?\d{1,12}$/.test(s) ? { valeur: Number(s), illisible: null } : { valeur: null, illisible: 'contenu qui n\'est pas un montant entier' };
  if (type === 'coche') return s === 'X' ? { valeur: 'X', illisible: null } : { valeur: null, illisible: 'contenu qui n\'est pas une coche' };
  if (type === 'date') return /^\d{8}$/.test(s) ? { valeur: s, illisible: null } : { valeur: null, illisible: 'contenu qui n\'est pas une date' };
  return { valeur: s, illisible: null };
}

/**
 * Une page contre son modèle. @param {string} texte @param {Page} p @param {number} an
 * @returns {{ cases: CaseLue[], raison: string | null }} raison = page illisible en entier
 */
export function lirePage2031(texte, p, an) {
  const lignes = texte.split('\n').map(compacter).filter((x) => x.t);
  /** @type {Map<string, string[]>} */ const contenus = new Map();
  /** @type {Set<string>} */ const doubles = new Set();
  const mettre = (/** @type {string[]} */ codes, /** @type {string} */ s) => { if (!s) return; if (codes.length > 1) codes.forEach((c) => doubles.add(c)); else contenus.set(codes[0], [...(contenus.get(codes[0]) || []), s]); };
  /** colonne d'un repère imprimé dans les lignes déjà lues (la dernière) */
  const colonne = (/** @type {string} */ r, /** @type {number} */ fin) => { for (let k = fin; k >= 0; k--) { const i = lignes[k].t.lastIndexOf(r); if (i >= 0) return lignes[k].cols[i]; } return null; };
  const illisible = (/** @type {string} */ raison) => ({ raison, cases: p.cases.map((c) => ({ formulaire: p.formulaire, ...c, valeur: null, vide: false, illisible: raison })) });
  let i = 0;
  const modele = p.lignes.map((l) => motif(l, an));
  for (let m = 0; m < modele.length; m++) {
    const x = modele[m];
    if (x.zone) {
      const suivante = modele[m + 1];
      while (i < lignes.length && !(suivante && suivante.re && suivante.re.test(lignes[i].t))) {
        const lim = x.limite ? colonne(x.limite, i - 1) : null;
        if (x.zone.length === 1) mettre(x.zone, lignes[i].t);
        else if (lim === null) mettre(x.zone, lignes[i].t);
        else {
          const k = lignes[i].cols.findIndex((c) => c >= lim), g = k < 0 ? lignes[i].t : lignes[i].t.slice(0, k), d = k < 0 ? '' : lignes[i].t.slice(k);
          // un mot à cheval sur le repère (aucun blanc avant lui) n'appartient sûrement à aucune des deux colonnes
          if (g && d && lignes[i].cols[k] - lignes[i].cols[k - 1] < 3) mettre(x.zone, lignes[i].t);
          else { mettre([x.zone[0]], g); mettre([x.zone[1]], d); }
        }
        i++;
      }
      continue;
    }
    const r = i < lignes.length && x.re ? x.re.exec(lignes[i].t) : null;
    if (!r || !x.trous) return illisible(`ligne ${m + 1} de l'imprimé non retrouvée : page illisible`);
    x.trous.forEach((codes, k) => mettre(codes, r[k + 1]));
    i++;
  }
  if (i < lignes.length) return illisible('ligne inconnue de l\'imprimé en fin de page : page illisible');
  return { raison: null, cases: p.cases.map((c) => {
    if (doubles.has(c.case)) return { formulaire: p.formulaire, ...c, valeur: null, vide: false, illisible: 'contenu imprimé dont la colonne n\'est pas connue' };
    const s = contenus.get(c.case);
    return !s ? { formulaire: p.formulaire, ...c, valeur: null, vide: true, illisible: null } : { formulaire: p.formulaire, ...c, vide: false, ...valeurDe(c.type, s.join(' ')) };
  }) };
}

/** toutes les cases imprimées de la 2031 de l'exercice @param {string} texte plaquette entière @param {number} an @param {Page[]} [modele] */
export function lire2031(texte, an, modele = MODELES_2031[String(an)]) {
  /** @type {CaseLue[]} */ const cases = [];
  /** @type {{ cle: string, raison: string }[]} */ const illisibles = [];
  // exercice sans modèle : les cases du dernier imprimé connu, toutes illisibles (jamais une liste vide)
  const sans = !modele, pages = modele || MODELES_2031[Object.keys(MODELES_2031).sort().slice(-1)[0]];
  const feuilles = String(texte || '').split('\f');
  for (const p of pages) {
    const re = new RegExp(p.repere), f = sans ? [] : feuilles.filter((x) => x.split('\n').some((l) => re.test(compacter(l).t)));
    const r = f.length === 1 ? lirePage2031(f[0], p, an) : null;
    const raison = sans ? `imprimé 2031 de l'exercice ${an} non réglé (config/liasse-2031.json)` : !r ? (f.length ? 'page trouvée plusieurs fois' : 'page absente de la liasse déposée') : r.raison;
    if (raison) illisibles.push({ cle: p.formulaire, raison });
    if (r) cases.push(...r.cases);
    else cases.push(...p.cases.map((c) => ({ formulaire: p.formulaire, ...c, valeur: null, vide: false, illisible: String(raison) })));
    if (r && !r.raison) for (const c of r.cases) if (c.illisible) illisibles.push({ cle: `${p.formulaire} ${c.case}`, raison: c.illisible });
  }
  return { cases, illisibles };
}

/**
 * Faits de la 2031 déposée : un fait par case imprimée, vide comprise. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, an: number }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: { cle: string, raison: string }[] }}
 */
export function faits2031(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('2031 : empreinte du PDF invalide');
  if (!Number.isInteger(f.an)) throw new Error('2031 : exercice absent');
  const texte = String(f.texte || ''), texteSha = sha(texte), { cases, illisibles } = lire2031(texte, f.an);
  const faits = cases.map((c, i) => /** @type {[string, any]} */ ([cleFait({ type: 'f2031', sha: f.octetsSha, position: i, version: VERSION_2031 }), {
    libelle_imprime: c.libelle, ...(c.type === 'montant' && typeof c.valeur === 'number' ? { montant: c.valeur * 100 } : {}),
    champs: { rang: i, formulaire: c.formulaire, etiquette: c.case, type: c.type, ...(c.illisible ? { illisible: 1, raison: c.illisible } : c.vide ? { vide: 1 } : c.type === 'montant' ? {} : { texte: String(c.valeur) }) }, texte_sha: texteSha }]));
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_2031), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: 'texte', version_code: VERSION_2031, texte_sha: texteSha }]);
  return { doc, faits, aProuver: illisibles };
}

/** cases relues de leurs faits (montants en euros, comme la liasse) @param {[string, any][]} faits @returns {CaseLue[]} */
export function lecture2031(faits) {
  // ordre de l'imprimé : la base rend les faits dans l'ordre de leurs clés
  return [...faits].sort(([, x], [, y]) => (x.champs || {}).rang - (y.champs || {}).rang).map(([, v]) => {
    const c = v.champs || {};
    return { formulaire: String(c.formulaire), case: String(c.etiquette), libelle: String(v.libelle_imprime), type: String(c.type), vide: c.vide === 1, illisible: c.illisible ? String(c.raison) : null,
      valeur: c.illisible || c.vide ? null : Number.isInteger(v.montant) ? v.montant / 100 : typeof c.texte === 'string' ? c.texte : null };
  });
}

/**
 * Contrôles imprimés : exercice de la page = exercice demandé, un seul régime coché, 4 = 3 = 1 + 2 (rien n'est compté si une case manque).
 * @param {CaseLue[]} cases @param {number} an @returns {{ regle: string, juste: boolean | null }[]}
 */
export function controles2031(cases, an) {
  const c = (/** @type {string} */ k) => cases.find((x) => x.case === k);
  const n = (/** @type {string} */ k) => { const x = c(k); return !x || x.illisible ? null : x.vide ? 0 : Number(x.valeur); };
  const dates = [['exercice-ouvert', `0101${an}`], ['exercice-clos', `3112${an}`], ['bis-cloture', `3112${an}`], ['suite-cloture', `3112${an}`]].map(([k, v]) => { const x = c(k); return !x || x.illisible ? null : x.valeur === v; });
  const s = c('regime-simplifie'), r = c('regime-normal');
  const l = (/** @type {string[]} */ ks) => ks.map(n), eg = (/** @type {(number|null)[]} */ v, /** @type {(v: number[]) => boolean} */ f) => (v.some((x) => x === null) ? null : f(/** @type {number[]} */ (v)));
  return [
    { regle: 'exercice imprimé sur les trois pages = exercice demandé', juste: dates.includes(false) ? false : dates.includes(null) ? null : true },
    { regle: 'un seul régime coché (simplifié ou réel normal)', juste: !s || !r || s.illisible || r.illisible ? null : s.vide !== r.vide },
    { regle: '3 = 1 + 2 (revenus mobiliers déduits)', juste: eg(l(['1-benefice', '1-deficit', '2-total', '3-col1', '3-col2']), ([b, d, t, x, y]) => x === b && y === d + t) },
    { regle: '4 = 3 colonne 1 − 3 colonne 2', juste: eg(l(['3-col1', '3-col2', '4-benefice', '4-deficit']), ([x, y, b, d]) => b - d === x - y) }
  ];
}

/**
 * Jeu « f2031 » de l'exercice. @param {number} an
 * @param {{ docs: { doc: string, id: string, nom: string, modifie: string | null, texte_sha: string | null, faits: [string, any][] }[], manquant: string | null }} e @param {Date} maintenant
 */
export function jeu2031(an, e, maintenant) {
  /** @type {{ doc: string | null, raison: string }[]} */ const aProuver = [];
  if (e.manquant) aProuver.push({ doc: null, raison: e.manquant });
  if (e.docs.length > 1) aProuver.push({ doc: null, raison: 'plusieurs 2031 pour l\'exercice : rien pour trancher' });
  const d = e.docs.length === 1 ? e.docs[0] : null, cases = d ? lecture2031(d.faits) : lire2031('', an).cases;
  const lues = cases.filter((x) => !x.illisible).length;
  if (d) for (const r of new Set(cases.filter((x) => x.illisible).map((x) => `${x.formulaire} : ${x.illisible}`))) aProuver.push({ doc: d.doc, raison: r });
  const controles = d ? controles2031(cases, an) : [];
  for (const c of controles) if (c.juste !== true) aProuver.push({ doc: d && d.doc, raison: `contrôle interne ${c.juste === false ? 'faux' : 'non vérifiable'} : ${c.regle}` });
  const contenu = {
    regle: '2031 déposée : chaque case imprimée des trois pages, comparées ligne à ligne à l\'imprimé vierge de l\'exercice ; case sans contenu = vide ; page qui diffère de l\'imprimé = illisible',
    version_code: VERSION_2031, docs: e.docs.map((x) => ({ doc: x.doc, id: x.id, modifie: x.modifie, texte_sha: x.texte_sha, faits: x.faits.length })),
    cases, controles, a_prouver: aProuver,
    compteurs: { avis: e.docs.length, faits: d ? d.faits.length : 0, champs_lus: lues, attendus: cases.length, attendus_lus: lues, controles_justes: controles.filter((c) => c.juste === true).length, controles_faux: controles.filter((c) => c.juste === false).length, ecarts_ancienne: 0, a_prouver: aProuver.length },
    complet: aProuver.length === 0 && !!d
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('f2031', an, contenu), contenu]);
  return { jeu, fin: /** @type {[string, any]} */ ([cleFin('f2031', an, maintenant), { jeu: jeu[0], version_code: VERSION_2031, avis: e.docs.length, a_prouver: aProuver.length }]) };
}

const pire = (/** @type {string[]} */ ss) => ORDRE_STATUTS.find((s) => ss.includes(s)) || 'a-prouver';
/** report du résultat fiscal de la 2033-B sur la 2031 (ligne 1 : « report 370 ou 372 du 2033 B ») */
const REPORTS = /** @type {Record<string, string>} */ ({ '1-benefice': '370', '1-deficit': '372', '3-col1': '370', '3-col2': '372', '4-benefice': '370', '4-deficit': '372' });
const NON_PRO = /^(7a|7b|I-(cotisations|autres|total)-(benefice|deficit))$/;

/**
 * Cases de la 2031 pour la liste de la liasse (compta/preuves/liasse-entiere.js) : chaque case imprimée, avec un statut.
 *  - résultat (lignes 1, 3, 4) : report de la 2033-B (370 / 372) ; le statut suit celui de la case reportée ;
 *  - BIC non professionnels (7a, 7b, cadre I) : 0 si le résultat est 0, sinon dépend du statut du loueur (action 61) : à prouver ;
 *  - régime : accusé de dépôt ; exercice : année civile ; tout le reste : lu sur la liasse déposée, sans autre preuve (« lu-cabinet »).
 * @param {{ an: number, jeu: any, b: any[], accuse: { ok: boolean }, plusRecentes: string[], jugeSha: string | null, panne?: boolean }} e
 *   panne = lecture du jeu en échec ; jeu = valeur du jeu « f2031 » (null = pas encore lu) ; b = cases de la 2033-B ; jugeSha = empreinte de la plaquette jugée
 */
export function casesF2031({ an, jeu, b, accuse, plusRecentes, jugeSha, panne }) {
  const doc = jeu && Array.isArray(jeu.docs) && jeu.docs.length === 1 ? String(jeu.docs[0].doc) : '';
  // la 2031 lue doit venir de la plaquette jugée elle-même (même empreinte), sinon rien n'est comparé
  const meme = !!jugeSha && String(doc).split(':')[1] === jugeSha;
  const cases = meme && Array.isArray(jeu.cases) ? /** @type {CaseLue[]} */ (jeu.cases) : lire2031('', an).cases;
  const raison = meme ? null : panne ? 'lecture de la 2031 en base en panne : relancer le robot « Classement »' : jeu ? '2031 lue sur une autre plaquette que la liasse jugée' : '2031 déposée pas encore lue (robot « Journal de banque »)';
  const B = new Map((b || []).map((x) => [x.case, x]));
  return cases.map((c) => {
    const st = [], causes = [];
    /** @type {number | string | null} */ let calcule = null;
    /** @type {number | null} */ let prouve = null; // montant prouvé au journal de la case reportée (null = aucune écriture ou non prouvé)
    const ref = REPORTS[c.case] ? B.get(REPORTS[c.case]) : null;
    if (REPORTS[c.case]) {
      if (ref && Number.isInteger(ref.cabinet)) { calcule = ref.cabinet; prouve = Number.isInteger(ref.prouve_centimes) ? ref.prouve_centimes : null; st.push(ref.statut); causes.push({ cause: `report de la case ${REPORTS[c.case]} de la 2033-B` }); }
      else { st.push('a-prouver'); causes.push({ cause: `case ${REPORTS[c.case]} de la 2033-B non calculée` }); }
    } else if (NON_PRO.test(c.case)) {
      const x = B.get('370'), y = B.get('372');
      if (x && y && x.cabinet === 0 && y.cabinet === 0) { calcule = 0; prouve = x.prouve_centimes === 0 && y.prouve_centimes === 0 ? 0 : null; st.push(x.statut, y.statut); causes.push({ cause: 'résultat fiscal nul (370 et 372 de la 2033-B) : rien à reporter, que le loueur soit professionnel ou non' }); }
      else { st.push('a-prouver'); causes.push({ cause: 'report selon le statut du loueur (CGI art. 155, IV ; jeu « statutbic »)' }); }
    } else if (c.type === 'date') { calcule = c.case === 'exercice-ouvert' ? `0101${an}` : `3112${an}`; st.push('lu-cabinet'); causes.push({ cause: 'année civile' }); }
    else { st.push('lu-cabinet'); causes.push({ cause: 'lu sur la liasse déposée ; aucune autre preuve dans l\'appli' }); }
    /** @type {number | string | null} */ const juge = c.illisible || raison ? null : c.vide ? (c.type === 'montant' ? 0 : '') : c.valeur;
    if (raison || c.illisible) { st.push('illisible'); causes.push({ cause: raison || c.illisible }); }
    else if (!accuse.ok || plusRecentes.length) st.push('juge-a-verifier');
    else if (calcule !== null && calcule !== juge) st.push('correspondance-a-verifier');
    return { formulaire: c.formulaire, case: c.case, libelle: c.libelle, cabinet: calcule, prouve_centimes: prouve, juge, statut: pire(st), causes, nb_causes: causes.length };
  });
}

/** ajoute les cases de la 2031 au reste de la liasse (résultat de liasseEntiere), compteurs refaits @param {any} ent @param {Parameters<typeof casesF2031>[0]} e */
export function ajouter2031(ent, e) {
  const plus = casesF2031(e);
  ent.cases = [...(ent.cases || []), ...plus];
  ent.compte = { ...(ent.compte || {}) };
  for (const x of plus) ent.compte[x.statut] = (ent.compte[x.statut] || 0) + 1;
  return ent;
}

/**
 * Branchement dans le recalcul de la liasse (api/_compta_base.js) : jeu actif « f2031 » lu, cases ajoutées ; rend la clé du jeu, rangée
 * avec la liasse (fraîcheur). Panne de lecture = cases illisibles et clé null : la liasse sera dite « à vérifier ».
 * @param {any} fx faits (api/_faits.js) ou null @param {number} an @param {any} ent @param {Omit<Parameters<typeof casesF2031>[0], 'an' | 'jeu'>} e
 */
export async function brancher2031(fx, an, ent, e) {
  let panne = false;
  const j = fx ? await fx.jeuActif('f2031', an).catch(() => { panne = true; return null; }) : null;
  ajouter2031(ent, { ...e, an, jeu: j ? j.valeur : null, panne });
  return j ? j.cle : null;
}
