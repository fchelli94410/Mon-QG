// Action 41a (21/12/2026, feuille de route refaire-zero, section D) : déclaration de revenus DÉPOSÉE (PDF « Declaration revenus
// AAAA » rangé avec les avis) lue UNE fois et rangée en FAITS (api/_faits.js). Le robot envoie le texte « pdftotext -layout ».
// Ce module range, telles qu'imprimées :
//   - chaque case « CODE libellé : valeur » (1GB, 2TR, 5GF, DSEC…) : montant en centimes (euros entiers imprimés) ou case
//     cochée « X » (champs.coche = 1) ; l'année imprimée dans le libellé d'un déficit (« Déficit de 2020 ») va dans
//     periode_imprimee ;
//   - l'avance de réductions et crédits d'impôt (« Avance de 60 % … : » puis « Déclarant 1 : N ») ;
//   - les informations connues de l'administration, par case et par payeur (« SIRET - NOM : N euros », puis « Total : N
//     euros ») : c'est le juge des IFU (action 41) ;
//   - les plateformes de l'économie collaborative (raison sociale, revenu brut, commissions, nombre de transactions) ;
//   - les comptes à l'étranger (3916 : organisme gestionnaire, nature du compte imprimée).
// Une valeur qui ne se lit pas sûrement (décimale, blanc, signe inconnu) et toute ligne chiffrée au libellé inconnu sont rangées
// « illisibles » (fait sans montant) : à prouver, jamais un nombre deviné. Fonctions pures. Aucun montant ni nom dans ce fichier.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_DECLARATION = req('../../config/lecteurs.json').declaration;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');

const CASE = /^(\d[A-Z]{2}|[A-Z]{4}) (.+) : (\S.*)$/; // libellé jusqu'au DERNIER « : » (« Case à cocher : … : X »)
const RUBRIQUE_ADMIN = /^(\d[A-Z]{2})\) \S/;
const PAYEUR = /^(\d{14}) - (.+?) : (.+?) euros$/;
const TOTAL = /^Total : (.+?) euros$/;
const AVANCE = /^Avance de 60 % de réductions et crédits d'impôt\b.*:$/;
const DECLARANT = /^Déclarant 1 : (.+)$/;
const RAISON = /^Raison sociale ou nom commercial : (.+)$/;
const ECO = /** @type {[string, RegExp, boolean][]} */ ([
  ['eco_brut', /^Revenu total brut : (.+?) €$/, true],
  ['eco_commissions', /^Montant des commissions que vous avez payées : (.+)$/, true],
  ['eco_transactions', /^Nombre de transactions réalisées : (.+)$/, false]
]);
const COMPTE_ETRANGER = /^(Compte .+?) \( \d+ \)$/;
const ORGANISME = /^Désignation de l['’]organisme gestionnaire du compte : (.+)$/;
// lignes chiffrées connues qui ne sont pas des valeurs à ranger (identifiant fiscal du titulaire d'un compte à l'étranger)
const IGNOREES = [/^DEC\d : \d+$/];
const CHIFFREE = /:\s*[-+]?\d[\d\s.,]*(euros|€)?$/;

/** valeur imprimée : euros entiers (« 1500 », « -12 ») → centimes ; « X » → coche ; sinon null (illisible) */
const valeur = (/** @type {string} */ v) => {
  if (v === 'X') return { coche: 1 };
  const m = /^(-?)(\d+)$/.exec(v);
  return m ? { montant: (m[1] ? -1 : 1) * Number(m[2]) * 100 } : null;
};

/**
 * Faits d'une déclaration déposée. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: { cle: string, raison: string }[] }}
 */
export function faitsDeclaration(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('déclaration : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte);
  /** @type {{ t: string, pos: number }[]} */ const lignes = [];
  let pos = 0;
  for (const l of texte.split('\n')) { const marge = l.length - l.trimStart().length; lignes.push({ t: l.trim().replace(/\s{2,}/g, ' '), pos: pos + marge }); pos += l.length + 1; }
  /** @type {[string, any][]} */ const faits = [];
  /** @type {{ cle: string, raison: string }[]} */ const aProuver = [];
  const ajouter = (/** @type {number} */ p, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'declaration', sha: f.octetsSha, position: p, version: VERSION_DECLARATION }), { ...v, texte_sha: texteSha }]);
  const illisible = (/** @type {number} */ p, /** @type {string} */ nom, /** @type {string} */ libelle, /** @type {Record<string, any>} */ champs, /** @type {string} */ raison) => {
    aProuver.push({ cle: nom, raison });
    ajouter(p, { libelle_imprime: libelle.slice(0, 120), champs: { ...champs, illisible: 1, raison } });
  };
  /** @type {string | null} */ let rubrique = null; // case de la rubrique « informations connues de l'administration » en cours
  /** @type {string | null} */ let raison = null; // plateforme de l'économie collaborative en cours
  /** @type {string | null} */ let compte = null; // nature du compte à l'étranger en cours
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i], t = l.t;
    if (!t) { continue; }
    let m;
    if ((m = RUBRIQUE_ADMIN.exec(t))) { rubrique = m[1]; continue; }
    if ((m = PAYEUR.exec(t)) && rubrique) {
      const v = valeur(m[3]);
      if (!v || v.coche) { illisible(l.pos, `${rubrique} ${m[2]}`, t, { rubrique: 'admin_payeur', case_imprimee: rubrique }, `${rubrique} : montant du payeur illisible`); continue; }
      ajouter(l.pos, { libelle_imprime: t.slice(0, t.lastIndexOf(' : ')), tiers_imprime: m[2], reference: m[1], montant: v.montant, champs: { rubrique: 'admin_payeur', case_imprimee: rubrique } });
      continue;
    }
    if ((m = TOTAL.exec(t)) && rubrique) {
      const v = valeur(m[1]);
      if (!v || v.coche) illisible(l.pos, `${rubrique} total`, t, { rubrique: 'admin_total', case_imprimee: rubrique }, `${rubrique} : total illisible`);
      else ajouter(l.pos, { libelle_imprime: 'Total', montant: v.montant, champs: { rubrique: 'admin_total', case_imprimee: rubrique } });
      rubrique = null;
      continue;
    }
    if ((m = RAISON.exec(t))) { raison = m[1]; rubrique = null; continue; }
    const eco = ECO.find(([, re]) => re.test(t));
    if (eco) {
      const brut = /** @type {RegExpExecArray} */ (eco[1].exec(t))[1], v = valeur(brut);
      if (!raison) { illisible(l.pos, eco[0], t, { rubrique: eco[0] }, `${eco[0]} imprimé sans raison sociale avant`); continue; }
      if (!v || v.coche) { illisible(l.pos, `${eco[0]} ${raison}`, t, { rubrique: eco[0] }, `${eco[0]} : valeur illisible`); continue; }
      const libelle = t.slice(0, t.lastIndexOf(' : '));
      if (eco[2]) ajouter(l.pos, { libelle_imprime: libelle, tiers_imprime: raison, montant: v.montant, champs: { rubrique: eco[0] } });
      else { ajouter(l.pos, { libelle_imprime: libelle, tiers_imprime: raison, champs: { rubrique: eco[0], nombre: /** @type {number} */ (v.montant) / 100 } }); raison = null; } // relecture 41a : le bloc finit au nombre de transactions
      continue;
    }
    if ((m = COMPTE_ETRANGER.exec(t))) { compte = m[1]; continue; }
    if ((m = ORGANISME.exec(t))) {
      if (!compte) { illisible(l.pos, 'compte_etranger', t, { rubrique: 'compte_etranger' }, 'organisme d\'un compte à l\'étranger sans nature de compte imprimée avant'); continue; }
      ajouter(l.pos, { libelle_imprime: compte, tiers_imprime: m[1], champs: { rubrique: 'compte_etranger' } });
      compte = null;
      continue;
    }
    if (AVANCE.test(t)) {
      const s = lignes.slice(i + 1).find((x) => x.t);
      const d = s && DECLARANT.exec(s.t), v = d && valeur(d[1]);
      if (!s || !v || v.coche) { illisible(l.pos, 'avance', t, { case_imprimee: 'avance' }, 'avance de réductions et crédits d\'impôt : montant illisible'); continue; }
      ajouter(s.pos, { libelle_imprime: t.replace(/\s*:$/, ''), montant: v.montant, champs: { case_imprimee: 'avance' } });
      i = lignes.indexOf(s);
      continue;
    }
    if ((m = CASE.exec(t))) {
      const v = valeur(m[3]);
      const an = /Déficit de (\d{4})$/.exec(m[2]);
      if (!v) { illisible(l.pos, m[1], t, { case_imprimee: m[1] }, `${m[1]} : valeur imprimée illisible`); continue; }
      ajouter(l.pos, { libelle_imprime: m[2], ...(an ? { periode_imprimee: an[1] } : {}), ...(v.coche ? { champs: { case_imprimee: m[1], coche: 1 } } : { montant: v.montant, champs: { case_imprimee: m[1] } }) });
      continue;
    }
    if (IGNOREES.some((re) => re.test(t))) continue;
    // relecture 41a (MOYEN) : un code de case en tête de ligne sans « : valeur » (valeur passée à la ligne) n'est jamais ignoré
    if ((m = /^(\d[A-Z]{2}|[A-Z]{4}) \S/.exec(t))) { illisible(l.pos, m[1], t, { case_imprimee: m[1] }, `${m[1]} : case imprimée sans « : valeur » sur sa ligne`); continue; }
    if (CHIFFREE.test(t)) illisible(l.pos, 'ligne_inconnue', t, { rubrique: 'ligne_inconnue' }, 'ligne chiffrée au libellé inconnu : rien pour la classer');
  }
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_DECLARATION), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: texte.split('\f').length, origine: 'texte', version_code: VERSION_DECLARATION, texte_sha: texteSha }]);
  return { doc, faits, aProuver };
}

/** lecture des faits : cases (centimes ou coche), informations de l'administration par case et par payeur, plateformes, comptes */
export function lectureDeclaration(/** @type {[string, any][]} */ faits) {
  /** @type {{ cases: Record<string, any>, fois: Record<string, number>, admin: Record<string, { payeurs: { siret: string, nom: string, montant: number }[], total: number | null }>, eco: { raison: string, brut?: number, commissions?: number, transactions?: number }[], comptes: { nature: string, organisme: string }[], illisibles: { cle: string, raison: string }[] }} */
  const r = { cases: {}, fois: {}, admin: {}, eco: [], comptes: [], illisibles: [] };
  /** @type {Map<string, any>} */ const eco = new Map();
  const tries = [...faits].sort(([a], [b]) => Number(/:o(\d+):/.exec(a)?.[1]) - Number(/:o(\d+):/.exec(b)?.[1]));
  for (const [, v] of tries) {
    const c = v.champs || {};
    if (c.illisible) { r.illisibles.push({ cle: c.case_imprimee || c.rubrique || 'ligne', raison: c.raison }); continue; }
    if (c.rubrique === 'admin_payeur') { (r.admin[c.case_imprimee] ||= { payeurs: [], total: null }).payeurs.push({ siret: v.reference, nom: v.tiers_imprime, montant: v.montant }); continue; }
    if (c.rubrique === 'admin_total') { (r.admin[c.case_imprimee] ||= { payeurs: [], total: null }).total = v.montant; continue; }
    if (c.rubrique === 'compte_etranger') { r.comptes.push({ nature: v.libelle_imprime, organisme: v.tiers_imprime }); continue; }
    if (/^eco_/.test(c.rubrique || '')) {
      // un bloc de plateforme commence à son revenu brut : deux blocs de la même raison sociale restent deux blocs
      if (c.rubrique === 'eco_brut' || !eco.has(v.tiers_imprime)) { const b = { raison: v.tiers_imprime }; r.eco.push(b); eco.set(v.tiers_imprime, b); }
      const b = eco.get(v.tiers_imprime);
      if (c.rubrique === 'eco_brut') b.brut = v.montant; else if (c.rubrique === 'eco_commissions') b.commissions = v.montant; else b.transactions = c.nombre;
      continue;
    }
    if (c.case_imprimee) {
      const k = c.case_imprimee;
      r.fois[k] = (r.fois[k] || 0) + 1;
      r.cases[k] = c.coche ? 'X' : v.montant;
    }
  }
  return r;
}

/**
 * Contrôles internes : informations connues de l'administration, somme des payeurs = total imprimé = case de la déclaration.
 * @param {ReturnType<typeof lectureDeclaration>} r
 */
export function controlesDeclaration(r) {
  return Object.entries(r.admin).sort(([a], [b]) => a.localeCompare(b)).flatMap(([k, a]) => {
    const somme = a.payeurs.reduce((s, p) => s + p.montant, 0);
    return [
      { regle: `${k} : somme des payeurs = total imprimé`, juste: a.total === null ? null : somme === a.total },
      { regle: `${k} : total imprimé = case ${k} de la déclaration`, juste: a.total === null || !Number.isInteger(r.cases[k]) ? null : a.total === r.cases[k] }
    ];
  });
}

/**
 * Jeu « declaration » de l'exercice : cases lues, contrôles internes, liste fermée des cases (actions 40 et 41 : toute case
 * imprimée doit y être), comparaison avec l'ancienne saisie (config/perso.json annee<AAAA>.cases2042, jamais un juge).
 * @param {number} an
 * @param {{ docs: { doc: string, id: string, nom: string, modifie: string | null, texte_sha: string | null, faits: [string, any][] }[], ancienne: Record<string, any> | null, manquant: string | null, attendus?: string[], connues?: string[] }} e
 * @param {Date} maintenant
 */
export function jeuDeclaration(an, e, maintenant) {
  /** @type {{ doc: string | null, raison: string }[]} */ const aProuver = [];
  if (e.manquant) aProuver.push({ doc: null, raison: e.manquant });
  if (e.docs.length > 1) aProuver.push({ doc: null, raison: 'plusieurs déclarations pour l\'exercice : rien pour trancher' });
  const d = e.docs.length === 1 ? e.docs[0] : null;
  const r = d ? lectureDeclaration(d.faits) : null;
  if (r) for (const x of r.illisibles) aProuver.push({ doc: d && d.doc, raison: x.raison });
  const lus = r ? Object.keys(r.cases).sort() : [];
  const attendus = [...new Set(e.attendus || [])].sort();
  const connues = new Set([...(e.connues || []), ...attendus]);
  if (r) {
    for (const k of attendus) if (!lus.includes(k)) aProuver.push({ doc: d && d.doc, raison: `${k} exigée et non rangée en fait` });
    for (const k of lus) {
      if (r.fois[k] !== 1) aProuver.push({ doc: d && d.doc, raison: `${k} imprimée ${r.fois[k]} fois : exigée une seule fois` });
      if (!connues.has(k)) aProuver.push({ doc: d && d.doc, raison: `${k} imprimée mais dans aucune action (40 ou 41) : à classer` });
    }
  }
  const controles = r ? controlesDeclaration(r) : [];
  for (const c of controles) if (c.juste === false) aProuver.push({ doc: d && d.doc, raison: `contrôle interne faux : ${c.regle}` });
  // relecture 41a (MOYEN) : un contrôle sans réponse (total absent, case absente) n'est jamais compté juste
  for (const c of controles) if (c.juste === null) aProuver.push({ doc: d && d.doc, raison: `contrôle interne non vérifiable (ligne absente) : ${c.regle}` });
  /** @type {{ cle: string, egal: boolean | null }[]} */ const comparaison = [];
  if (r && e.ancienne) for (const [k, x] of Object.entries(e.ancienne)) {
    const lu = r.cases[k];
    comparaison.push({ cle: k, egal: lu === undefined ? null : lu === 'X' ? x === true : Number.isInteger(lu) && lu === Number(x) * 100 });
  }
  const contenu = {
    regle: 'déclaration déposée : chaque case imprimée « CODE libellé : valeur » rangée en fait (centimes ou coche), informations connues de l\'administration par payeur, plateformes, comptes à l\'étranger ; contrôles = sommes imprimées ; toute case imprimée appartient à l\'action 40 ou 41 ; ancienne saisie = comparaison seulement',
    version_code: VERSION_DECLARATION,
    docs: e.docs.map((x) => ({ doc: x.doc, id: x.id, modifie: x.modifie, texte_sha: x.texte_sha, faits: x.faits.length })),
    lecture: r, champs_lus: lus, attendus, controles, comparaison, a_prouver: aProuver,
    compteurs: { avis: e.docs.length, faits: e.docs.reduce((s, x) => s + x.faits.length, 0), champs_lus: lus.length, attendus: attendus.length, attendus_lus: attendus.filter((k) => lus.includes(k) && r && r.fois[k] === 1).length, controles_justes: controles.filter((c) => c.juste === true).length, controles_faux: controles.filter((c) => c.juste === false).length, ecarts_ancienne: comparaison.filter((c) => c.egal === false).length, a_prouver: aProuver.length },
    complet: aProuver.length === 0 && e.docs.length === 1
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('declaration', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('declaration', an, maintenant), { jeu: jeu[0], version_code: VERSION_DECLARATION, avis: e.docs.length, a_prouver: aProuver.length }]);
  return { jeu, fin };
}
