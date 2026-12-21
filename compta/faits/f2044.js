// Action 41c2 (21/12/2026, feuille de route refaire-zero, section D) : déclaration des revenus fonciers 2044 DÉPOSÉE (PDF
// « Declaration revenus fonciers AAAA » rangé avec les avis) lue UNE fois et rangée en FAITS (api/_faits.js). Le robot envoie le
// texte « pdftotext -layout ». Ce module range, telles qu'imprimées :
//   - chaque annexe « 210 Recettes - Immeubles donnés en location » : lignes 211 à 263 (montant de la colonne de l'immeuble) et,
//     quand elle est imprimée, la colonne des totaux (lettre E, F, G, H, I puis le total) ;
//   - les lignes 111 à 114 (parts de sociétés, lettres A à D) et la ligne 420 (résultat « case D + case I », reportée en 4BA).
// Découpage d'une ligne : blocs séparés par 3 blancs ou plus. 1er bloc = libellé ; ensuite un nombre entier (« 8452 », « -850 »),
// une lettre de colonne (A-I, K) suivie de son total, ou un texte SANS nombre isolé (« report en case 4BA * »). Tout autre bloc,
// ou deux montants pour une même ligne, rend la ligne illisible (fait sans montant) : à prouver, jamais un nombre deviné.
// Fonctions pures. Aucun montant ni nom dans ce fichier.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_2044 = req('../../config/lecteurs.json').f2044;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');

const ANNEXE = /^210 Recettes - Immeubles donnés en location\b/;
const FIN_ANNEXE = /^(400 |410 |420 |210 Recettes)/;
const CODE = /^(\d{3}(?: ?bis)?) \S/;
const NOMBRE = /^-?\d+$/;
const LETTRE = /^[A-K]$/;
/** colonne (en caractères) au-delà de laquelle « pdftotext -layout » place les montants ; avant, c'est le libellé */
const COLONNE_MONTANTS = 40;
/** lignes lues dans chaque annexe d'immeuble (liste fermée) */
export const LIGNES = ['211', '212', '213', '214', '215', '221', '222', '223', '224', '224bis', '225', '226', '227', '228', '229', '230', '240', '250', '261', '262', '263'];
const TETE = ['111', '112', '113', '114'];

/**
 * Lecture d'un bloc (ligne de code + lignes de suite jusqu'au code suivant) : montant de l'immeuble, totaux par lettre.
 * @param {{ t: string, pos: number, c: number }[]} bloc
 * @returns {{ montant: { v: number, pos: number } | null, totaux: Record<string, { v: number, pos: number }>, lettres: string[], erreur: string | null }}
 */
function lireBloc(bloc) {
  /** @type {{ v: number, pos: number }[]} */ const montants = [];
  /** @type {Record<string, { v: number, pos: number }>} */ const totaux = {};
  /** @type {string[]} */ const lettres = [];
  for (const l of bloc) {
    // blocs de la ligne avec leur place dans le texte
    /** @type {{ s: string, pos: number, col: number }[]} */ const seg = [];
    const re = /\S+(?: {1,2}\S+)*/g; let m;
    while ((m = re.exec(l.t))) seg.push({ s: m[0], pos: l.pos + m.index, col: l.c + m.index });
    let lettre = null;
    for (const [i, x] of seg.entries()) {
      // un nombre dans la colonne des libellés est du texte (« au titre de 2024 » coupé à la ligne), jamais un montant
      if (NOMBRE.test(x.s) && x.col < COLONNE_MONTANTS) continue;
      if (NOMBRE.test(x.s)) {
        if (lettre) { if (totaux[lettre]) return { montant: null, totaux, lettres, erreur: `total ${lettre} imprimé deux fois` }; totaux[lettre] = { v: Number(x.s) * 100, pos: x.pos }; lettre = null; }
        else montants.push({ v: Number(x.s) * 100, pos: x.pos });
        continue;
      }
      if (LETTRE.test(x.s)) { lettre = x.s; lettres.push(x.s); continue; }
      // 1er bloc : libellé (ou suite du libellé) ; ailleurs un texte sans nombre isolé (« report en case 4BA * »)
      if (i > 0 && /(^|\s)[-+]?\d[\d.,]*(\s|$)/.test(x.s)) return { montant: null, totaux, lettres, erreur: `bloc « ${x.s.slice(0, 40)} » : nombre au format inattendu` };
    }
  }
  if (montants.length > 1) return { montant: null, totaux, lettres, erreur: 'plusieurs montants pour la ligne' };
  return { montant: montants[0] || null, totaux, lettres, erreur: null };
}

/**
 * Faits d'une 2044 déposée. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: { cle: string, raison: string }[] }}
 */
export function faits2044(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('2044 : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte);
  /** @type {{ t: string, pos: number, c: number }[]} */ const lignes = [];
  let pos = 0;
  for (const l of texte.split('\n')) { const marge = l.length - l.trimStart().length; lignes.push({ t: l.trim(), pos: pos + marge, c: marge }); pos += l.length + 1; }
  /** @type {[string, any][]} */ const faits = [];
  /** @type {{ cle: string, raison: string }[]} */ const aProuver = [];
  const ajouter = (/** @type {number} */ p, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'f2044', sha: f.octetsSha, position: p, version: VERSION_2044 }), { ...v, texte_sha: texteSha }]);
  const illisible = (/** @type {number} */ p, /** @type {string} */ nom, /** @type {string} */ libelle, /** @type {Record<string, any>} */ champs, /** @type {string} */ raison) => {
    aProuver.push({ cle: nom, raison });
    ajouter(p, { libelle_imprime: libelle.slice(0, 120), champs: { ...champs, illisible: 1, raison } });
  };
  /** blocs de code entre deux bornes : { code, libellé, lignes } */
  const blocs = (/** @type {number} */ a, /** @type {number} */ b) => {
    /** @type {{ code: string, i: number, lignes: { t: string, pos: number, c: number }[] }[]} */ const out = [];
    for (let i = a; i < b; i++) {
      const m = CODE.exec(lignes[i].t);
      if (m) out.push({ code: m[1].replace(' ', ''), i, lignes: [lignes[i]] });
      else if (out.length) out[out.length - 1].lignes.push(lignes[i]);
    }
    return out;
  };
  const debuts = lignes.map((l, i) => (ANNEXE.test(l.t) ? i : -1)).filter((i) => i >= 0);
  for (const [k, d] of debuts.entries()) {
    const e = lignes.findIndex((l, i) => i > d && FIN_ANNEXE.test(l.t));
    const fin = e < 0 ? lignes.length : e;
    const vus = new Set();
    for (const b of blocs(d + 1, fin)) {
      if (!LIGNES.includes(b.code)) continue;
      const libelle = b.lignes[0].t.split(/\s{3,}/)[0];
      if (vus.has(b.code)) { illisible(b.lignes[0].pos, `annexe ${k + 1} ligne ${b.code}`, libelle, { etiquette: b.code, annexe: k + 1 }, `ligne ${b.code} imprimée deux fois dans l'annexe`); continue; }
      vus.add(b.code);
      const r = lireBloc(b.lignes);
      if (r.erreur) { illisible(b.lignes[0].pos, `annexe ${k + 1} ligne ${b.code}`, libelle, { etiquette: b.code, annexe: k + 1 }, `ligne ${b.code} : ${r.erreur}`); continue; }
      if (r.montant) ajouter(r.montant.pos, { libelle_imprime: libelle, montant: r.montant.v, champs: { etiquette: b.code, annexe: k + 1 } });
      for (const [lettre, t] of Object.entries(r.totaux)) ajouter(t.pos, { libelle_imprime: libelle, montant: t.v, champs: { etiquette: `total_${lettre}`, annexe: k + 1, ligne: b.code } });
    }
  }
  // tête (lignes 111 à 114) et résultat (ligne 420), hors annexes
  const premiere = debuts.length ? debuts[0] : lignes.length;
  for (const b of blocs(0, premiere)) {
    if (!TETE.includes(b.code)) continue;
    const r = lireBloc(b.lignes), libelle = b.lignes[0].t.split(/\s{3,}/)[0];
    if (r.erreur) { illisible(b.lignes[0].pos, `ligne ${b.code}`, libelle, { etiquette: b.code }, `ligne ${b.code} : ${r.erreur}`); continue; }
    if (r.montant) ajouter(r.montant.pos, { libelle_imprime: libelle, montant: r.montant.v, champs: { etiquette: b.code } });
    for (const [lettre, t] of Object.entries(r.totaux)) ajouter(t.pos, { libelle_imprime: libelle, montant: t.v, champs: { etiquette: `total_${lettre}`, ligne: b.code } });
  }
  const i420 = lignes.findIndex((l) => /^420 Résultat : bénéfice ou déficit total\b/.test(l.t));
  if (i420 < 0) aProuver.push({ cle: '420', raison: 'ligne 420 (résultat) introuvable' });
  else {
    const e = lignes.findIndex((l, i) => i > i420 && CODE.test(l.t));
    const r = lireBloc(lignes.slice(i420, e < 0 ? lignes.length : e));
    if (r.erreur) illisible(lignes[i420].pos, 'ligne 420', 'Résultat : bénéfice ou déficit total', { etiquette: '420' }, `ligne 420 : ${r.erreur}`);
    else if (r.montant) ajouter(r.montant.pos, { libelle_imprime: 'Résultat : bénéfice ou déficit total', montant: r.montant.v, champs: { etiquette: '420' } });
    else illisible(lignes[i420].pos, 'ligne 420', 'Résultat : bénéfice ou déficit total', { etiquette: '420' }, 'ligne 420 imprimée sans montant');
  }
  if (!debuts.length) aProuver.push({ cle: 'annexes', raison: 'aucune annexe d\'immeuble (ligne 210) trouvée' });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_2044), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: 'texte', version_code: VERSION_2044, texte_sha: texteSha }]);
  return { doc, faits, aProuver };
}

/** valeurs de la 2044 tirées de ses faits : annexes[k][ligne], totaux par lettre, tête, 420 (centimes ; absente = non imprimée) */
export function lecture2044(/** @type {[string, any][]} */ faits) {
  /** @type {{ annexes: Record<string, number>[], totaux: Record<string, number>, tete: Record<string, number>, r420: number | null, illisibles: { cle: string, raison: string }[], doubles: string[] }} */
  const r = { annexes: [], totaux: {}, tete: {}, r420: null, illisibles: [], doubles: [] };
  for (const [, v] of faits) {
    const c = v.champs || {}, k = c.etiquette; if (!k) continue;
    if (c.illisible) { r.illisibles.push({ cle: c.annexe ? `annexe ${c.annexe} ${k}` : k, raison: c.raison }); continue; }
    if (k.startsWith('total_')) { const l = k.slice(6); if (l in r.totaux) r.doubles.push(k); r.totaux[l] = v.montant; continue; }
    if (k === '420') { r.r420 = v.montant; continue; }
    if (c.annexe) { while (r.annexes.length < c.annexe) r.annexes.push({}); r.annexes[c.annexe - 1][k] = v.montant; continue; }
    r.tete[k] = v.montant;
  }
  return r;
}

/**
 * Contrôles internes : seulement les sommes que la 2044 imprime elle-même (libellés « lignes 211 à 214 », « case D + case I »…).
 * Une ligne non imprimée vaut 0 (case vide du formulaire) ; un total de colonne absent alors que des montants existent = non vérifiable.
 * @param {ReturnType<typeof lecture2044>} r
 */
export function controles2044(r) {
  const v = (/** @type {Record<string, number>} */ a, /** @type {string} */ k) => a[k] ?? 0;
  /** @type {{ regle: string, juste: boolean | null }[]} */ const out = [];
  for (const [i, a] of r.annexes.entries()) {
    const n = `annexe ${i + 1}`;
    out.push({ regle: `${n} : 215 = 211 + 212 + 213 + 214`, juste: v(a, '215') === ['211', '212', '213', '214'].reduce((s, k) => s + v(a, k), 0) });
    out.push({ regle: `${n} : 240 = 221 à 229 − 230`, juste: v(a, '240') === ['221', '222', '223', '224', '224bis', '225', '226', '227', '228', '229'].reduce((s, k) => s + v(a, k), 0) - v(a, '230') });
    out.push({ regle: `${n} : 261 = 215 − 240 − 250`, juste: v(a, '261') === v(a, '215') - v(a, '240') - v(a, '250') });
    out.push({ regle: `${n} : 263 = 261 + 262`, juste: v(a, '263') === v(a, '261') + v(a, '262') });
  }
  const somme = (/** @type {string} */ k) => r.annexes.reduce((s, a) => s + v(a, k), 0);
  for (const [lettre, k] of [['E', '215'], ['F', '240'], ['G', '250'], ['H', '262'], ['I', '263']]) {
    const s = somme(k);
    out.push({ regle: `total ${lettre} = somme des lignes ${k}`, juste: lettre in r.totaux ? r.totaux[lettre] === s : s === 0 ? true : null });
  }
  const d = r.totaux.D ?? 0, aTete = Object.keys(r.tete).length > 0;
  out.push({ regle: 'tête : case D imprimée seulement avec ses lignes 111 à 114', juste: !aTete || 'D' in r.totaux ? true : null });
  out.push({ regle: '420 = case D + case I', juste: r.r420 === null ? null : r.r420 === d + (r.totaux.I ?? 0) });
  return out;
}

/**
 * Jeu « f2044 » de l'exercice : lecture, contrôles internes, report du résultat en 4BA contre la déclaration déposée (juge).
 * @param {number} an
 * @param {{ docs: { doc: string, id: string, nom: string, modifie: string | null, texte_sha: string | null, faits: [string, any][] }[], manquant: string | null, juge?: any }} e
 * @param {Date} maintenant
 */
export function jeu2044(an, e, maintenant) {
  /** @type {{ doc: string | null, raison: string }[]} */ const aProuver = [];
  if (e.manquant) aProuver.push({ doc: null, raison: e.manquant });
  if (e.docs.length > 1) aProuver.push({ doc: null, raison: 'plusieurs 2044 pour l\'exercice : rien pour trancher' });
  const d = e.docs.length === 1 ? e.docs[0] : null;
  const r = d ? lecture2044(d.faits) : null;
  if (r) for (const x of r.illisibles) aProuver.push({ doc: d && d.doc, raison: x.raison });
  if (r) for (const x of r.doubles) aProuver.push({ doc: d && d.doc, raison: `${x} imprimé dans plusieurs annexes` });
  if (r && r.r420 === null && !r.illisibles.some((x) => x.cle === '420')) aProuver.push({ doc: d && d.doc, raison: 'ligne 420 (résultat) non lue' });
  const controles = r ? controles2044(r) : [];
  for (const c of controles) if (c.juste !== true) aProuver.push({ doc: d && d.doc, raison: `contrôle interne ${c.juste === false ? 'faux' : 'non vérifiable'} : ${c.regle}` });
  const contenu = {
    regle: '2044 déposée : lignes des annexes d\'immeuble et totaux imprimés, rangés en faits ; contrôles = sommes imprimées par le formulaire ; résultat ligne 420 = case D + case I',
    version_code: VERSION_2044,
    docs: e.docs.map((x) => ({ doc: x.doc, id: x.id, modifie: x.modifie, texte_sha: x.texte_sha, faits: x.faits.length })),
    lecture: r, controles, a_prouver: aProuver,
    compteurs: { avis: e.docs.length, faits: e.docs.reduce((s, x) => s + x.faits.length, 0), champs_lus: r ? r.annexes.reduce((s, a) => s + Object.keys(a).length, 0) + Object.keys(r.totaux).length + (r.r420 === null ? 0 : 1) : 0, attendus: 1, attendus_lus: r && r.r420 !== null ? 1 : 0, controles_justes: controles.filter((c) => c.juste === true).length, controles_faux: controles.filter((c) => c.juste === false).length, ecarts_ancienne: 0, a_prouver: aProuver.length },
    complet: aProuver.length === 0 && e.docs.length === 1
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('f2044', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('f2044', an, maintenant), { jeu: jeu[0], version_code: VERSION_2044, avis: e.docs.length, a_prouver: aProuver.length }]);
  return { jeu, fin };
}
