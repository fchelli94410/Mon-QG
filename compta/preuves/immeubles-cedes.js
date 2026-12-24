// Lot A58d (action 58) : chaque immeuble loué a-t-il été cédé dans l'exercice ? « non-cede » seulement si les preuves de trois émetteurs
// concordent : impôts (avis de taxe foncière N et N+1), syndic (appels de début N et de N+1), banque et FEC (cessions.js). Tout doute =
// « a-prouver » avec ses raisons. Fonction pure, sans IA ni réseau : aucune écriture, aucune case ne change. Règle : config/fin-lmnp.json › immeubles.
import { createRequire } from 'node:module';
import { memeBien } from '../../api/_meme_bien.js';
import { dateOk } from './ligne-fec.js';

const req = createRequire(import.meta.url);
const TOUT = req('../../config/fin-lmnp.json'), CFG = TOUT.immeubles;
export const VERSION_IMMEUBLES = CFG.version;
const VENTE = /** @type {string[]} */ (TOUT.cessions.motifs_credit).map((m) => new RegExp(m));
/** raison de la liste fermée (test config ↔ code) @param {string} x */
const R = (x) => x;

const plat = (/** @type {any} */ x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const mots = (/** @type {any} */ x) => plat(x).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
/** mots d'une voie, sans les articles @param {any} x */
const voie = (x) => mots(x).filter((m) => !['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd'].includes(m)).join(' ');
const lignesDe = (/** @type {string} */ t) => t.split(/[\n\f]/).filter((l) => l.trim());
/** partie de l'appel avant le relevé des paiements, qui cite d'anciens lots et d'anciennes régularisations @param {string} t */
const avantReleve = (t) => { const ls = lignesDe(t), i = ls.findIndex((l) => /releve de (?:votre )?compte|extrait de compte/.test(plat(l))); return i < 0 ? ls : ls.slice(0, i); };
/** pièce ou ligne qui n'appelle pas de provisions */
const AUTRE_PIECE = /regularis|\bdecomptes?\b|\bsoldes? de (?:tout )?compte|etat date|\bmutations?\b|\bvendeurs?\b|\bacquereurs?\b|anciens? copropri|\bventes? (?:de|du|des|d)\b|\b(?:votre|la) vente\b|\bvendue?s?\b|\bcessions?\b/;
/** comptes arrêtés, lus seulement avant le relevé des paiements, qui a son propre solde */
const COMPTE_ARRETE = /\bsoldes? (?:du|de votre|de ce|des) comptes?\b|\barretes? (?:du|de|des|de votre) comptes?\b|\bcomptes? arretes?\b|\brepartitions? (?:(?:annuelle|definitive|finale|individuelle) )?(?:de|des|de vos) (?:charges|depenses)\b/;
const CLE_REPARTITION = /\bcles? de repartition(?: des charges)?/g;
const sansMontant = (/** @type {string} */ l) => !/\d,\d{2}(?!\d)/.test(l);

/** une lettre d'écart au plus @param {string} a @param {string} b */
function uneLettre(a, b) {
  if (a === b) return true;
  const [c, l] = a.length <= b.length ? [a, b] : [b, a];
  if (l.length - c.length > 1) return false;
  let i = 0;
  while (i < c.length && c[i] === l[i]) i++;
  return c.slice(c.length === l.length ? i + 1 : i) === l.slice(i + 1);
}
/** même prénom : égal, initiale, ou une lettre d'écart sur un prénom d'au moins cinq lettres @param {string} lu @param {string} attendu */
const memePrenom = (lu, attendu) => lu === attendu || (lu.length === 1 && lu === attendu[0]) || (Math.min(lu.length, attendu.length) >= 5 && uneLettre(lu, attendu));

/**
 * avis de taxe foncière du rôle général : année, numéro et noms du redevable, adresses imprimées et leur première base ; doute = null
 * @param {string} texte @returns {{ an: number, numero: string, noms: string[], adresses: { adresse: string, base: number }[], partage: boolean } | null}
 */
export function lireAvis(texte) {
  if (!/\bAVIS_TF_RG\b/.test(texte)) return null;
  const ans = new Set([...texte.matchAll(/date limite de paiement\s*:\s*\d{2}\/\d{2}\/(\d{4})/gi)].map((m) => Number(m[1])));
  if (ans.size !== 1) return null;
  const ls = lignesDe(texte);
  const titulaires = ls.flatMap((l, i) => (/^\s*[A-Z0-9]{6}\s+(?=[A-Z]).*(?:PROPRI|USUFR|INDIV|EMPHYT|FIDUCI|PRENEUR|BAILLEUR|OCCUPANT)/.test(l) ? [i] : []));
  if (!titulaires.length) return null;
  const m = /^\s*([A-Z0-9]{6})\s+PROPRIETAIRE\s+([A-Z][A-Z' -]+?)\s*$/.exec(ls[titulaires[0]]);
  const partage = titulaires.length > 1 || !m;
  /** @type {{ adresse: string, base: number }[]} */ const adresses = [];
  // sous le redevable : lignes de chiffres et adresses en capitales, jusqu'à la première phrase
  let i = titulaires[0] + 1;
  for (; i < ls.length && !/[a-zà-ÿ]/.test(ls[i]); i++) {
    if (titulaires.includes(i) || !/[A-Z]/.test(ls[i])) continue;
    const bases = /^\s*(\d+)(?:\s{2,}\d+)*\s*$/.exec(ls[i + 1] || '');
    if (!bases) return null; // adresse sans base lisible, ou second nom imprimé
    adresses.push({ adresse: mots(ls[i]).join(' '), base: Number(bases[1]) });
  }
  // une adresse écrite avec une minuscule, ou après une phrase, serait perdue : avis non reconnu
  if (!adresses.length || ls.some((l, j) => j >= i && /[a-z]/i.test(l) && /^\s*\d+(?:\s+(?:\d+|-))+\s*$/.test(ls[j + 1] || ''))) return null;
  return { an: [...ans][0], numero: m ? m[1] : '', noms: m ? mots(m[2]) : [], adresses, partage };
}

/** lots cités : « Lot n° 7 », « Lots 7 et n° 8 », « lot A12 » */
const CITES = /\blots?\s*(?:n[°o]s?\s*|num[ée]ros?\s*|:\s*)?((?:[A-Z]?\d+[A-Z]?)(?:\s*(?:,|;|et|à|au|\+|\/|-)\s*(?:n[°o]s?\s*|num[ée]ros?\s*)?[A-Z]?\d+[A-Z]?)*)/gi;
/** les mêmes sur une ligne avec montant : une colonne (deux espaces) ou un nombre à centimes n'est pas un numéro de lot */
const CITES_MONTANT = /\blots? ?(?:n[°o]s?\s*|num[ée]ros?\s*|: ?)?(?!\d+,\d{2}(?!\d))((?:[A-Z]?\d+[A-Z]?)(?: ?(?:,|;|et|à|au|\+|\/|-) ?(?:n[°o]s?\s*|num[ée]ros?\s*)?[A-Z]?\d+[A-Z]?)*)/gi;
/** date ou rang (« 2ème trimestre ») : pas un numéro de lot */
const DATE_OU_RANG = /\b\d{2}\/\d{2}\/\d{4}\b|\b\d{1,2}(?:er|e|[èe]me)(?![a-z0-9])/gi;
const PAIEMENT = /\b(?:vir|virement|prlv|prelevement|cheque)s?\b/;
const VOIE = /^\s*\d{1,4}\s*(?:[a-z]|bis|ter|quater)?[\s,]+(?:rue|r|avenue|av|boulevard|bd|bld|place|pl|quai|allee|all|impasse|imp|chemin|che|route|rte|cours|square|sq|villa|passage|pas|sentier|residence|res)\b/;

/** lots imprimés par le syndic avant le relevé des paiements ; aucun, ou un lot cité sans être lu = null @param {string} texte @returns {Set<number> | null} */
export function lireLots(texte) {
  const ls = avantReleve(texte), lots = new Set([...ls.join('\n').matchAll(/\(Lot (\d+)\)|\bTotal du lot (\d+)(?!\d|,\d| \d{3}(?: \d{3})*,\d)|\bGroupe de lots n° ?(\d+)/gi)].map((m) => Number(m[1] || m[2] || m[3])));
  const rang = (/** @type {string | undefined} */ l) => { const m = /^\s*(\d{1,4})\s{2,}\S*[a-z-]/i.exec(l || ''); return m ? Number(m[1]) : null; };
  const douteuse = (/** @type {string | undefined} */ l) => rang(l) === null && /^\s*[A-Z]?\d{1,4}[A-Z]?\s+\S*[a-z-]/i.test(l || '');
  for (let i = 0; i < ls.length; i++) {
    if (!/^\s*(?:N° ?)?Lot\s.*(?:D[ée]signation|Type de lot)/i.test(ls[i])) continue;
    let j = i + 1;
    while (j < ls.length && j <= i + 3 && rang(ls[j]) === null) { if (douteuse(ls[j])) return null; j++; }
    if (rang(ls[j]) === null) return null; // tableau annoncé, aucune ligne lue
    for (; rang(ls[j]) !== null; j++) lots.add(/** @type {number} */ (rang(ls[j])));
    if ([0, 1, 2, 3].some((k) => rang(ls[j + k]) !== null || douteuse(ls[j + k]))) return null; // ligne illisible au milieu ou à la fin
  }
  // tableau « Lot | Nature de l'appel » : il ne donne pas de lot, chaque numéro doit être lu ailleurs, jusqu'au relevé des paiements
  const nature = ls.findIndex((l) => /^\s*(?:N° ?)?Lot\s.*Nature/i.test(l));
  if (nature >= 0) {
    const suite = ls.slice(nature + 1).filter((l) => !VOIE.test(plat(l))), numeros = suite.map(rang).filter((n) => n !== null);
    if (!numeros.length || numeros.some((n) => !lots.has(/** @type {number} */ (n)))) return null;
    const dernier = suite.findLastIndex((l) => rang(l) !== null || /\bTotal du lot\b/i.test(l));
    if (suite.slice(0, dernier + 2).some(douteuse) || suite.some((l) => douteuse(l) && /^\s*\S+\s{2,}/.test(l))) return null;
  }
  // tout autre lot cité doit être un lot lu ; sur une ligne avec montant aussi, sauf un paiement
  const cites = [...ls.filter(sansMontant).join('\n').matchAll(CITES), ...ls.filter((l) => !sansMontant(l) && !PAIEMENT.test(plat(l))).flatMap((l) => [...l.replace(DATE_OU_RANG, '|').matchAll(CITES_MONTANT)])];
  if (cites.some((m) => !/^\d+$/.test(m[1]) || !lots.has(Number(m[1])))) return null;
  return lots.size ? lots : null;
}

/** le redevable seul, sur chaque ligne qui porte son nom : ni autre prénom, ni couple, société, indivision ou second nom @param {string} ligne @param {string[]} noms */
function seul(ligne, [nom, prenom, ...autres]) {
  return ligne.split(/\s{2,}/).filter((x) => mots(x).includes(nom)).every((x) => {
    const w = mots(x), i = w.indexOf(nom), avant = i > 0 && memePrenom(w[i - 1], prenom), debut = avant ? i - 1 : i, fin = avant ? i + 1 : i + 2;
    if (!avant && !(w[i + 1] && memePrenom(w[i + 1], prenom))) return false;
    if (w.lastIndexOf(nom) !== i || w.slice(fin).some((y) => !autres.some((z) => memePrenom(y, z)))) return false;
    const mot = w[debut - 1];
    return (mot === undefined || /\d/.test(mot) || ['m', 'mr', 'monsieur', 'compte', 'paiement', 'coproprietaire', 'titulaire'].includes(mot))
      && !w.slice(0, debut).some((y) => ['et', 'ou', 'mme', 'mlle', 'melle', 'madame', 'mesdames', 'messieurs', 'mm', 'indivision', 'indivis', 'succession', 'consorts', 'epoux', 'heritiers', 'hoirie', 'hoirs', 'societe'].includes(y));
  });
}

const LIBELLE = /\b(?:gestionnaire|syndic|comptable|contact|interlocuteur|conseill(?:er|ere)|suivi par)\b/;
/** ce morceau, à côté du nom, dit-il un autre titulaire (société, succession, couple, autre personne) ? @param {string} x @param {string} nom */
function autreTitulaire(x, nom) {
  const w = mots(plat(x).replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1'));
  if (w.some((y) => /^(?:sci|sccv|successions?|heriti(?:er|ere)s?|hoirie|hoirs|indivisions?|indivis|indivisaires?|consorts|epoux|epouse)$/.test(y))) return true;
  if (w.length === 1 && /^(?:sarl|sas|sasu|eurl|snc|societe)$/.test(w[0])) return true; // seule : le nom complet du syndic ne gêne pas
  if (w[0] === 'societe' && w[1] === 'civile') return true;
  if (/^(?:et|ou) (?:m|mr|mme|mlle|monsieur|madame|mesdames|messieurs)\b/.test(w.join(' '))) return true;
  if (/^\s*(?:[Ee][Tt]|[Oo][Uu]|&)\s+\p{Lu}/u.test(x) || (w.length <= 4 && /\s(?:et|&)\s*$/i.test(x))) return true;
  if (/,/.test(x) && w.every((y) => /^(?:chere?s?|madame|mademoiselle|monsieur|mesdames|messieurs)$/.test(y))) return false; // politesse
  if (/^(?:mmes?|mlles?|melle|madame|mademoiselle|mm|messieurs|mesdames)$/.test(w[0] || '')) return true;
  return /^(?:m|mr|monsieur)$/.test(w[0] || '') && w.length > 1 && !/\d/.test(w[1]) && !w.includes(nom);
}
/** morceaux d'une ligne, sans le gestionnaire ou le syndic annoncé par son libellé @param {string} ligne */
function morceaux(ligne) {
  const xs = ligne.trim().split(/\s{2,}/);
  return xs.filter((x, i) => !LIBELLE.test(plat(x)) && !(i && LIBELLE.test(plat(xs[i - 1])) && (/^:/.test(x) || /(?::|gestionnaire|syndic|comptable|contact|interlocuteur|conseill(?:er|ere)|suivi par)\s*$/.test(plat(xs[i - 1])))));
}
/** rien à côté du nom (même ligne, ligne d'avant et d'après) ne dit un autre titulaire @param {string[]} ls @param {string} nom */
const voisinsSains = (ls, nom) => ls.every((l, i) => !sansMontant(l) || !mots(l).includes(nom)
  || [ls[i - 1], l, ls[i + 1]].every((v) => !v || morceaux(v).every((x) => !autreTitulaire(x, nom))));

/** la date est-elle imprimée sur la ligne ? @param {string} l @param {string} date AAAA-MM-JJ */
const imprimee = (l, date) => l.includes(date) || l.includes(date.split('-').reverse().join('/'));

/** raisons d'un appel de copropriété, vides s'il prouve @param {string} texte @param {any} d déclaration @param {{ noms: string[], adresses: { adresse: string }[] }} avis @returns {string[]} */
function doutesAppel(texte, d, avis) {
  const ls = lignesDe(texte), nets = ls.filter(sansMontant), out = [];
  // l'appel lui-même : ce qui précède le relevé des paiements, sans l'annonce du « prochain appel »
  const appel = avantReleve(texte), corps = appel.filter(sansMontant).map((l) => ({ l, t: plat(l) })).filter((x) => !/prochain/.test(x.t));
  if (!corps.some((x) => /appel de fonds|appel n°/.test(x.t)) || !/provision|budget|charges/.test(plat(appel.join('\n'))) || [...appel, ...nets].some((l) => AUTRE_PIECE.test(plat(l))) || appel.some((l) => COMPTE_ARRETE.test(plat(l).replace(CLE_REPARTITION, ' ')))) out.push(R('copropriete-non-reconnue'));
  if (!ls.some((l) => /\ble\s+\d/i.test(l) && imprimee(l.replace(/^.*?\ble\s+(?=\d)/i, '').slice(0, 10), d.emis))) out.push(R('copropriete-date'));
  if (!corps.some((x) => /budget|periode|appel|exigible|devez/.test(x.t) && imprimee(x.l, d.du))) out.push(R('copropriete-date'));
  const citees = nets.filter((l) => mots(l).includes(avis.noms[0]));
  if (!citees.length) out.push(R('nom-absent'));
  else if (!citees.every((l) => seul(l, avis.noms)) || !voisinsSains(ls, avis.noms[0])) out.push(R('nom-different'));
  const rues = avis.adresses.map((a) => /^(\d+) ?(?:[a-z]|bis|ter|quater)? \S+ (.+)$/.exec(a.adresse)).filter((m) => m && voie(m[2]));
  if (!nets.some((l) => rues.some((m) => m && new RegExp(`\\b${m[1]}(?: ?[a-z]| bis| ter| quater)? \\w+ ${voie(m[2])}\\b`).test(voie(l))))) out.push(R('copropriete-autre-immeuble'));
  return out;
}

/** l'avis N+1 porte-t-il tout ce que porte l'avis N ? @param {any} a @param {any} b @returns {string[]} */
function doutesAvis(a, b) {
  const out = [];
  if (a.partage || b.partage) out.push(R('droit-partage'));
  if (a.numero !== b.numero || a.noms.join(' ') !== b.noms.join(' ') || !a.noms[1] || a.noms[0].length < 3 || a.noms[1].length < 2) out.push(R('redevable-different'));
  for (const adresse of new Set(a.adresses.map((/** @type {any} */ x) => x.adresse))) {
    const bases = (/** @type {any} */ v) => v.adresses.filter((/** @type {any} */ x) => x.adresse === adresse).map((/** @type {any} */ x) => x.base).sort((/** @type {number} */ x, /** @type {number} */ y) => y - x);
    const avant = bases(a), apres = bases(b);
    if (apres.length < avant.length) out.push(R('adresse-absente'));
    else if (avant.some((/** @type {number} */ x, /** @type {number} */ i) => apres[i] < x)) out.push(R('base-en-baisse'));
  }
  return out;
}

const declares = (/** @type {number} */ an, /** @type {any} */ cfg) => (cfg.preuves || {})[String(an)] || {};
const entre = (/** @type {any} */ d, /** @type {string} */ a, /** @type {string} */ b) => dateOk(d) && d >= a && d <= b;
const estAvis = (/** @type {any} */ p, /** @type {any} */ bien) => p && p.type === 'avis-impot' && p.empreinte_fichier && memeBien(p.bien, bien);

/** empreintes des textes à lire en plus des dépenses : avis des biens et pièces déclarées @param {number} an @param {any[] | null} pieces @param {string[]} biens @param {any} [cfg] @returns {string[]} */
export function textesImmeubles(an, pieces, biens, cfg = CFG) {
  const d = declares(an, cfg);
  return [...new Set(biens.flatMap((b) => [...(pieces || []).filter((p) => estAvis(p, b)).map((p) => String(p.empreinte_fichier)),
    ...(d[b] ? [d[b].avis_suivant, ...[d[b].debut, d[b].suivant].map((x) => x && x.empreinte)].filter(Boolean) : [])]))];
}

/**
 * @param {{ an: number, biens: string[], pieces: any[] | null, textes: Map<string, any>, cessions: any, suivantes: any[] | null, cfg?: any }} e
 *   biens : identifiants des immeubles ; textes : texte gardé par empreinte ; cessions : résultat de cessions.js ; suivantes : banque de début N+1
 */
export function immeublesCedes({ an, biens, pieces, textes, cessions, suivantes, cfg = CFG }) {
  const decl = declares(an, cfg), lire = (/** @type {any} */ x) => { const t = x ? textes.get(String(x)) : null; return t && t.complet === true && typeof t.texte === 'string' && t.texte.trim() ? /** @type {string} */ (t.texte) : null; };
  // communes à tous les biens : banque et FEC de N (toute raison compte), prix encaissé après la clôture
  /** @type {string[]} */ const communes = [];
  if (!cessions || cessions.statut_vente !== 'aucun-credit-de-vente' || !Array.isArray(cessions.raisons) || cessions.raisons.length || !Array.isArray(cessions.sorties) || cessions.sorties.length) communes.push(R('banque-ou-fec'));
  if ((suivantes || []).some((l) => l && !(l.montant <= 0) && VENTE.some((re) => re.test(plat(l.libelle))))) communes.push(R('credit-de-vente-suivant'));
  const vues = Object.values(decl).flatMap((d) => [d.avis_suivant, d.debut && d.debut.empreinte, d.suivant && d.suivant.empreinte]).filter(Boolean);
  const immeubles = biens.map((bien) => {
    /** @type {Set<string>} */ const r = new Set(communes);
    const d = decl[bien], avisN = [...new Set((pieces || []).filter((p) => estAvis(p, bien)).map((p) => String(p.empreinte_fichier)))];
    const tn = avisN.map((x) => ({ x, t: lire(x) })), tf = tn.filter((y) => y.t !== null && /\bAVIS_TF_RG\b/.test(y.t));
    if (tn.some((y) => y.t === null)) r.add(R('texte-non-lu'));
    if (!tf.length) r.add(R('avis-exercice-absent'));
    if (tf.length > 1) r.add(R('avis-exercice-multiple'));
    const a = tf.length === 1 ? lireAvis(/** @type {string} */ (tf[0].t)) : null;
    if (tf.length === 1 && (!a || a.an !== an)) r.add(R('avis-exercice-non-reconnu'));
    const siennes = d ? [d.avis_suivant, d.debut && d.debut.empreinte, d.suivant && d.suivant.empreinte].filter(Boolean) : [];
    if (!d || !d.avis_suivant || siennes.some((x) => vues.filter((y) => y === x).length > 1)) r.add(R('preuves-non-declarees'));
    const tb = d && d.avis_suivant ? lire(d.avis_suivant) : null, b = tb === null ? null : lireAvis(tb);
    if (d && d.avis_suivant && tb === null) r.add(R('texte-non-lu'));
    if (tb !== null && (!b || b.an !== an + 1 || avisN.includes(d.avis_suivant))) r.add(R('avis-suivant-non-reconnu'));
    if (a && b) for (const x of doutesAvis(a, b)) r.add(x);
    if (d && (!d.debut || !d.suivant)) r.add(R('sans-copropriete'));
    else if (d) {
      if (!entre(d.debut.emis, `${an - 1}-10-01`, `${an}-01-31`) || !entre(d.debut.du, `${an - 1}-12-01`, `${an}-01-31`)
        || !entre(d.suivant.emis, `${an + 1}-01-01`, `${an + 1}-12-31`) || !entre(d.suivant.du, `${an + 1}-01-01`, `${an + 1}-12-31`)) r.add(R('copropriete-date'));
      const t1 = lire(d.debut.empreinte), t2 = lire(d.suivant.empreinte);
      if (t1 === null || t2 === null) r.add(R('texte-non-lu'));
      else {
        if (a) for (const x of [...doutesAppel(t1, d.debut, a), ...doutesAppel(t2, d.suivant, a)]) r.add(x);
        const l1 = lireLots(t1), l2 = lireLots(t2);
        if (!l1 || !l2) r.add(R('lots-non-lus'));
        else if ([...l1].some((n) => !l2.has(n))) r.add(R('lot-absent'));
      }
    }
    return { bien, statut: r.size ? 'a-prouver' : 'non-cede', raisons: [...r], preuves: { avis: avisN, avis_suivant: (d && d.avis_suivant) || null, copropriete_debut: (d && d.debut && d.debut.empreinte) || null, copropriete_suivante: (d && d.suivant && d.suivant.empreinte) || null } };
  });
  const non = immeubles.filter((x) => x.statut === 'non-cede').length;
  return { version: VERSION_IMMEUBLES, an, regle: cfg.regle, statut: biens.length && non === biens.length ? 'aucun-immeuble-cede' : 'a-prouver', banque_suivante: !suivantes ? 'non-lue' : suivantes.length ? 'lue' : 'vide', immeubles,
    meubles: { statut: 'a-prouver', raison: R('inventaire-absent') }, compteurs: { immeubles: biens.length, non_cedes: non, autres_non_classes: cessions && cessions.compteurs ? cessions.compteurs.autres_non_classes ?? null : null } };
}

/** textes non lus ou calcul en panne = { erreur }, jamais « non-cede » @param {any} e @returns {any} */
export function immeublesSur(e) {
  if (!e.textes) return { erreur: 'immeubles non jugés : textes des pièces non lus' };
  try { return immeublesCedes(e); } catch (x) { return { erreur: `immeubles en panne : ${String((x && /** @type {any} */ (x).message) || 'sans message').slice(0, 120)}` }; }
}
