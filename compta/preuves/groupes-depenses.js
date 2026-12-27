// Lot choix-groupe-1 (27/12/2026) : range les dépenses sans justificatif par groupe, pour un seul choix par groupe (maquette acceptée le
// 27/12/2026), et prépare l'écriture d'un lot. Ranger ne classe ni ne compte rien : chaque ligne passe par le même contrôle qu'un choix
// seul. Un nom vient du libellé imprimé ou des mots de config/groupes-depenses.json, jamais d'une ressemblance : deux écritures d'un même
// nom restent deux groupes. Limite dite : deux commerces au même nom imprimé, suivi d'un numéro de magasin ou d'un code postal, sont ensemble ; le nom de
// chaque paiement est rendu, pour être montré. Fonctions pures.
// Cas : docs/lancements/LOT-choix-groupe-1.json.
import { mots, net } from './sans-justificatif.js';

export const LOT_MAX = 200;
/** refus de « compter » qui se règlent avec un papier, pas par un choix en bloc */
const REFUS_A_PROUVER = ['nature-contraire', 'part-privee', 'livraison-inconnue', 'marchand-a-rembourse'];
const MOYENS = /** @type {Record<string, string[]>} */ ({ carte: ['carte', 'cb'], cheque: ['cheque', 'chq'], virement: ['vir', 'virement', 'wero', 'paylib'], prelevement: ['prlv', 'prelevement'] });

const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
const texte = (/** @type {any} */ x) => typeof x === 'string' && x !== '';
const aDesLettres = (/** @type {any} */ s) => /[a-z]{2}/.test(mots(s));
const segments = (/** @type {any} */ lib) => String(lib ?? '').split('|').map((s) => s.trim()).filter(Boolean);
const commence = (/** @type {string} */ s, /** @type {string[]} */ l) => l.some((m) => mots(s).startsWith(mots(m)));

/** erreurs des réglages des groupes @param {any} c config/groupes-depenses.json @returns {string[]} */
export function erreursGroupes(c) {
  const liste = (/** @type {any} */ l) => Array.isArray(l) && l.every((x) => texte(x) && net(x) !== '');
  if (!objet(c) || !Array.isArray(c.groupes) || !['mots_mode', 'encaisseurs', 'segments_vides'].every((k) => liste(c[k]))) return ['groupes-depenses : groupes, mots_mode, encaisseurs et segments_vides attendus'];
  const err = c.groupes.flatMap((/** @type {any} */ g, /** @type {number} */ i) => (objet(g) && texte(g.id) && texte(g.titre) && Array.isArray(g.regles) && g.regles.every(texte) && liste(g.mots) && [undefined, true].includes(g.virement) && [undefined, true].includes(g.seul) ? [] : [`groupes-depenses : groupe ${i} mal formé`]));
  return new Set(c.groupes.map((/** @type {any} */ g) => g && g.id)).size === c.groupes.length ? err : [...err, 'groupes-depenses : groupe en double'];
}

/** mode de paiement dit par le premier mot du libellé, hors dates et numéros ; null = pas dit @param {any} lib */
export function moyenDe(lib) {
  const premier = mots(lib).trim().split(' ').find((m) => !/\d/.test(m)) || '';
  return Object.keys(MOYENS).find((k) => MOYENS[k].includes(premier)) || null;
}

/** bénéficiaire imprimé d'un virement : après « POUR: », « vers » ou « Virement Web » ; null si aucun */
function nomDuVirement(/** @type {string[]} */ segs) {
  const pour = segs.find((s) => /^pour\s*:/i.test(s)), m = /^.*?\b(?:vers|virement web)\s+(.+)$/i.exec(segs[0] || ''), nom = pour ? pour.replace(/^pour\s*:\s*/i, '') : m ? m[1] : '';
  return aDesLettres(nom) ? nom.trim() : null;
}
/** motif imprimé d'un virement ; null si aucun : une référence n'en est un que si elle porte un mot de quatre lettres sans chiffre */
function motifDuVirement(/** @type {string[]} */ segs) {
  const motif = segs.find((s) => /^motif\s*:/i.test(s)) || segs.find((s) => /^(?:ref|libelle|objet)\b[^:]*:/i.test(s) && mots(s.slice(s.indexOf(':') + 1)).split(' ').some((m) => /^[a-z]{4,}$/.test(m))), suite = /\b(?:vers|virement web)\s/i.test(segs[0] || '') ? segs.slice(1).find(aDesLettres) : '', t = motif ? motif.slice(motif.indexOf(':') + 1) : suite || '';
  return aDesLettres(t) ? t.trim() : null;
}
/** numéro de magasin, code postal ou date : fin du nom, s'il y a déjà un vrai mot avant ; « 3B » ou « 17 » après un article restent dans le nom */
const finDuNom = (/** @type {string} */ m, /** @type {string[]} */ avant) => (/^[a-z]?\d{4,}$/i.test(m) || /^\d{2}([./]\d{2})*$/.test(m)) && avant.some((x) => net(x).length > 3);
/** nom imprimé du marchand, sans mode de paiement, encaisseur, date ni numéro ; null si aucun */
function nomDuMarchand(/** @type {string[]} */ segs, /** @type {any} */ c) {
  const deCote = new Set([...c.mots_mode, ...c.encaisseurs].map(net)), de = segs.find((s) => /^de\s*:/i.test(s));
  for (const s of [...(de ? [de.replace(/^de\s*:\s*/i, '')] : []), ...segs]) {
    if (c.segments_vides.some((/** @type {string} */ v) => net(v) === net(s))) continue;
    const l = s.split(/[\s£*_]+/).filter(Boolean), debut = l.findIndex((m) => net(m) !== '' && !/\d/.test(m) && !deCote.has(net(m)));
    if (debut < 0) continue;
    const fin = l.findIndex((m, i) => i > debut && finDuNom(m, l.slice(debut, i))), nom = l.slice(debut, fin < 0 ? undefined : fin).join(' ');
    if (aDesLettres(nom)) return nom;
  }
  return null;
}

/** rien n'interdit de la valider : aucun refus, recherche faite, au moins une nature permise (comme l'écran) @param {any} x */
const validable = (x) => !x.code && !x.refus_compter && x.recherche.mails !== 'pas-faite' && x.recherche.documents !== 'pas-faite' && x.natures.length > 0;

/**
 * Ce que l'écran doit savoir pour ranger une dépense.
 * @param {any} x dépense de depensesATrancher @param {{ regle: any, banque: string | null }} l @param {any} c config/groupes-depenses.json
 * @returns {{ nom: string | null, moyen: string | null, motif: string | null, banque: string | null, tri: 'cocher' | 'lire' | 'prouver', seul: boolean, groupe: { cle: string, titre: string, genre: string } }}
 *   tri : « lire » = un papier possible à ouvrir d'abord, choix seul ; nom : bénéficiaire imprimé, null si le libellé ne le dit pas ; seul : bénéficiaire pas dit ou motif à lire, rien à cocher d'avance
 */
export function rangement(x, l, c) {
  const segs = segments(x.libelle), moyen = moyenDe(x.libelle), virement = moyen === 'virement', nom = virement ? nomDuVirement(segs) : moyen === 'cheque' ? null : nomDuMarchand(segs, c), motif = virement ? motifDuVirement(segs) : null;
  const connu = moyen === 'cheque' ? undefined : c.groupes.find((/** @type {any} */ g) => (!virement || g.virement) && (g.regles.includes(l.regle) || (nom !== null && commence(nom, g.mots))));
  const [genre, quoi, titre] = connu ? ['reglage', connu.id, connu.titre] : moyen === 'cheque' ? ['cheque', '', 'Chèques'] : virement ? ['virement', nom ? net(nom) : '', nom || 'Virements sans nom'] : nom ? ['marchand', net(nom), nom] : ['sans-nom', '', 'Paiements sans nom'];
  const tri = x.code || REFUS_A_PROUVER.includes(x.refus_compter) || (x.refus_compter && x.bien) ? 'prouver' : x.recherche.mails === 'montant-trouve' || x.recherche.documents === 'possible' ? 'lire' : 'cocher';
  return { nom, moyen, motif, banque: l.banque, tri, seul: !!motif || (connu ? !!connu.seul : !nom || (virement && commence(nom, c.groupes.filter((/** @type {any} */ g) => g.seul).flatMap((/** @type {any} */ g) => g.mots)))), groupe: { cle: [genre, quoi, net(x.bien), validable(x) ? 'v' : 'n'].join('|'), titre, genre } };
}

/** demande d'un groupe lisible, ou null : 1 à LOT_MAX lignes différentes, toutes à choisir pareil ou toutes à annuler @param {any} b corps reçu, année déjà lue @param {string[]} choix */
export function lotLu(b, choix) {
  if (!Array.isArray(b.lot) || b.ligne !== undefined || !b.lot.length || b.lot.length > LOT_MAX || !b.lot.every((/** @type {any} */ x) => objet(x) && texte(x.ligne)) || new Set(b.lot.map((/** @type {any} */ x) => x.ligne)).size !== b.lot.length) return null;
  if (b.annuler === true) return b.choix === undefined && b.lot.every((/** @type {any} */ x) => texte(x.le)) ? { annuler: true, lot: b.lot.map((/** @type {any} */ x) => ({ ligne: x.ligne, le: x.le })) } : null;
  return b.annuler === undefined && choix.includes(b.choix) ? { annuler: false, choix: b.choix, bien: b.bien, nature: b.nature, annee_charge: b.annee_charge, lot: b.lot.map((/** @type {any} */ x) => ({ ligne: x.ligne, vu: x.vu })) } : null;
}

/** la décision rangée porte encore sur la même ligne de banque */
const memeLigne = (/** @type {any} */ a, /** @type {any} */ b) => ['compte', 'date', 'date_achat', 'montant', 'libelle'].every((k) => (a[k] ?? null) === (b[k] ?? null));
const memeChoix = (/** @type {any} */ a, /** @type {any} */ b) => ['choix', 'bien', 'nature', 'annee_charge'].every((k) => (a[k] ?? null) === (b[k] ?? null));
/**
 * Ce qu'un lot écrit, ou la première ligne refusée : tout ou rien.
 * @param {{ q: any, decisions: Record<string, any>, depenses: any[] | null, composer: (demande: any) => any, le: string }} e
 *   depenses : toutes les lignes examinées, null pour annuler ; composer : composerDecision pour une ligne
 * @returns {{ code: string, ligne: string } | { entrees: { le: string, ligne: string, avant: any, apres: any }[], code?: undefined }} entrees vides : déjà fait
 */
export function appliquerLot({ q, decisions, depenses, composer, le }) {
  const entrees = [], parId = new Map((depenses || []).map((d) => [d.id, d])); let /** @type {any} */ groupe = null;
  for (const x of q.lot) {
    const { ligne } = x, avant = Object.hasOwn(decisions, ligne) ? decisions[ligne] : null, non = (/** @type {string} */ code) => ({ code, ligne });
    if (q.annuler) {
      if (avant && avant.le !== x.le) return non('choix-change');
      if (avant) entrees.push({ le, ligne, avant, apres: null });
      continue;
    }
    const r = composer({ ...q, ligne, vu: x.vu }), d = parId.get(ligne);
    if (r.code !== undefined) return non(r.code);
    if (d.tri !== 'cocher') return non('a-regarder');
    if (groupe && groupe.cle !== d.groupe.cle) return non('groupe-change');
    groupe = d.groupe;
    if (avant && !memeChoix(avant, r.decision)) return non('choix-change');
    if (!avant || !memeLigne(avant, r.decision)) entrees.push({ le, ligne, avant, apres: { ...r.decision, groupe: { cle: d.groupe.cle, titre: d.groupe.titre } } });
  }
  return { entrees };
}
