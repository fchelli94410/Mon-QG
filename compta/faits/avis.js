// Action 39 de la feuille de route (21/12/2026, refaire-zero, section D « fini quand » jugée « pro ») : avis d'impôt sur le
// revenu (DGFiP) lu UNE fois et rangé en FAITS (api/_faits.js). Le robot envoie le texte « pdftotext -layout » de l'avis ; ce
// module y repère chaque ligne imprimée par son libellé officiel (liste CHAMPS ci-dessous, libellés de l'avis, jamais une
// valeur de l'utilisateur) et range la valeur telle quelle :
//   montant en centimes (l'avis imprime des euros entiers ; « - 2766 » garde son signe), date AAAA-MM-JJ, taux en centièmes
//   de point dans champs.taux (« 5,46% » → 546), année d'origine d'un déficit à reporter dans periode_imprimee (« 2020 »).
// Une ligne introuvable n'est pas un fait (le jeu dit seulement quels champs manquent) ; une ligne imprimée plusieurs fois avec
// des valeurs différentes est « à prouver » (rien pour trancher) ; plusieurs fois la même valeur = un fait (1re place).
// Le jeu « avis » de l'exercice porte ce que le robot CALCULE : contrôles internes de l'avis (lignes imprimées seulement) et
// comparaison avec l'ancienne saisie de config/perso.json (annee<AAAA>.avis : comparaison, jamais un juge, REFERENCE règle 6).
// Fonctions pures, aucune lecture réseau (api/_compta_faits_avis.js). Aucun montant ni nom dans ce fichier.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_AVIS = req('../../config/lecteurs.json').avis;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');

/**
 * Libellés imprimés de l'avis d'impôt sur le revenu. sorte : montant (euros entiers), date, taux (« 5,46% »), liste (une
 * ligne par année d'origine). prendre : rang du nombre lu après le libellé (défaut : le dernier) ; colonnes : nombre exact de valeurs exigé sur la ligne (sinon illisible, jamais une colonne devinée). bloc : la ligne n'est
 * cherchée qu'entre ces deux libellés (même libellé imprimé ailleurs pour autre chose).
 * @type {{ cle: string, re: RegExp, sorte: 'montant'|'date'|'taux'|'liste', prendre?: number, colonnes?: number, bloc?: { debut: RegExp[], fin: RegExp } }[]}
 */
export const CHAMPS = [
  { cle: 'gerants', re: /^Revenus des associés et gérants\.{3,}/, sorte: 'montant' },
  { cle: 'deduction_10', re: /^Déduction 10% ou frais réels\.{3,}/, sorte: 'montant' },
  { cle: 'salaires_nets', re: /^Salaires, pensions, rentes nets\.{3,}/, sorte: 'montant' },
  { cle: 'deficits_lmnp_declares', re: /^professionnelles antérieurs déclarés par le foyer\.{2,}/, sorte: 'montant' },
  { cle: 'deficits_lmnp_imputes', re: /^professionnelles antérieurs imputés en \d{4}\.{3,}/, sorte: 'montant' },
  { cle: 'deficits_bic_declares', re: /^professionnels antérieurs déclarés par le foyer\.{2,}/, sorte: 'montant' },
  { cle: 'deficits_bic_imputes', re: /^professionnels antérieurs imputés en \d{4}\.{3,}/, sorte: 'montant' },
  { cle: 'bic_np_imposables', re: /^BIC non pro\. imposables du foyer, hors quotient/, sorte: 'montant' },
  { cle: 'lmnp_imposables', re: /^Revenus des locations meublées non pro\. imposables du foyer/, sorte: 'montant' },
  { cle: 'fonciers_nets', re: /^Revenus fonciers nets\.{3,}/, sorte: 'montant' },
  { cle: 'brut_global', re: /^Revenu brut global\.{3,}/, sorte: 'montant' },
  { cle: 'csg_deductible', re: /^CSG déductible\.{3,}/, sorte: 'montant' },
  { cle: 'revenu_imposable', re: /^Revenu imposable\.{3,}/, sorte: 'montant' },
  { cle: 'rcm_forfaitaire', re: /^Revenus au taux forfaitaire\.{3,}.*Montant/, sorte: 'montant' },
  { cle: 'credit_2ck', re: /^sur revenus de capitaux mobiliers\.{3,}/, sorte: 'montant', prendre: 1, colonnes: 3 },
  { cle: 'impot_net', re: /^Total de l'impôt sur le revenu net\.{3,}/, sorte: 'montant' },
  { cle: 'acomptes_ir', re: /^Acomptes prélevés en \d{4} sur votre compte bancaire :/, sorte: 'montant', bloc: { debut: [/^CALCUL DU SOLDE DE VOTRE IMPOT/, /^IMPOT SUR LE REVENU$/], fin: /^PRELEVEMENTS SOCIAUX$/ } },
  { cle: 'acomptes_csg_crds', re: /^Acomptes prélevés en \d{4} sur votre compte bancaire :/, sorte: 'montant', prendre: 0, colonnes: 2, bloc: { debut: [/^CALCUL DU SOLDE DE VOTRE IMPOT/, /^PRELEVEMENTS SOCIAUX$/], fin: /^(Solde des prélèvements sociaux|COMPTE TENU|-{10,})/ } },
  { cle: 'acomptes_psol', re: /^Acomptes prélevés en \d{4} sur votre compte bancaire :/, sorte: 'montant', prendre: 1, colonnes: 2, bloc: { debut: [/^CALCUL DU SOLDE DE VOTRE IMPOT/, /^PRELEVEMENTS SOCIAUX$/], fin: /^(Solde des prélèvements sociaux|COMPTE TENU|-{10,})/ } },
  { cle: 'avance', re: /^Avance perçue sur les réductions et crédits d'impôt :/, sorte: 'montant' },
  { cle: 'solde_ir', re: /^Solde d'impôt sur les revenus \d{4} :/, sorte: 'montant' },
  { cle: 'solde_ps', re: /^Solde des prélèvements sociaux \d{4} \d+:/, sorte: 'montant' },
  { cle: 'rembourse', re: /^QUI VOUS SERA REMBOURSE \(voir notice\) EST DE/, sorte: 'montant' },
  { cle: 'rembourse_le', re: /Vous serez remboursé par virement le/, sorte: 'date' },
  { cle: 'reste_a_payer', re: /^TOTAL DE VOTRE IMPOSITION NETTE RESTANT A PAYER/, sorte: 'montant' },
  { cle: 'rfr', re: /^Revenu fiscal de référence \d+\.{3,}/, sorte: 'montant' },
  // action 41c : « Pour information » de l'avis de l'an passé : CSG déductible des revenus du patrimoine pour l'année suivante
  // (case 6DE de la déclaration de cette année-là) ; l'année imprimée est gardée (liste par année), jamais supposée
  { cle: 'csg_deductible_suivante', re: /^pour l'imposition des revenus perçus en (\d{4})\.{3,}/, sorte: 'liste', bloc: { debut: [/^Montant de CSG déductible sur revenus du patrimoine\b/], fin: /^/ } },
  { cle: 'deficits_lmnp_a_reporter', re: /^déficits provenant de l'année (\d{4})\.{3,}/, sorte: 'liste', bloc: { debut: [/^Déficits des locations meublées non professionnelles non$/], fin: /^(Déficits |Informations |$)/ } },
  { cle: 'taux_moyen', re: /^Taux moyen d'imposition\.{3,}/, sorte: 'taux' },
  { cle: 'tmi', re: /^Taux marginal d'imposition\.{3,}/, sorte: 'taux' },
  { cle: 'plafond_per', re: /^Plafond pour les cotisations versées en \d{4}\.{3,}/, sorte: 'montant' }
];
/** champs « liste » : une valeur par année imprimée */
const LISTES = CHAMPS.filter((c) => c.sorte === 'liste').map((c) => c.cle);
/** toujours imprimés sur un avis d'impôt sur le revenu : leur absence = lecture ratée (à prouver) */
export const TOUJOURS = ['revenu_imposable', 'rfr', 'impot_net', 'taux_moyen', 'tmi'];

/** nombres écrits après le libellé : « - 2766 », « + 2604 », « = 13461 », « 5,46% » (signe isolé, séparé du nombre par des espaces de colonne) */
function nombresApres(/** @type {string} */ reste, /** @type {number} */ decalage) {
  /** @type {{ brut: string, pos: number }[]} */ const out = [];
  const re = /(?:^|\s)(?:([-+=])\s+)?(\d+(?:,\d+)?%?)(?=\s|$)/g; let m;
  while ((m = re.exec(reste))) out.push({ brut: `${m[1] || ''}${m[2]}`, pos: decalage + m.index + m[0].length - m[2].length });
  return out;
}
/** libellé tel qu'imprimé sur la ligne (jusqu'à la fin du libellé repéré), sans les points de conduite */
const libelleDe = (/** @type {string} */ ligne, /** @type {RegExpExecArray} */ m) => ligne.slice(0, m.index + m[0].length).replace(/\.{2,}.*$/, '').replace(/\s+:?$/, '').trim();
const euros = (/** @type {string} */ b) => { const m = /^([-+=]?)(\d+)$/.exec(b); return m ? (m[1] === '-' ? -1 : 1) * Number(m[2]) * 100 : null; };
const taux = (/** @type {string} */ b) => { const m = /^(\d+),(\d\d)%$/.exec(b); return m ? Number(m[1]) * 100 + Number(m[2]) : null; };

/**
 * Faits d'un avis d'impôt. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: { cle: string, raison: string }[] }}
 */
export function faitsAvis(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('avis : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte);
  // lignes avec leur position dans le texte reçu ; le libellé est cherché sur la ligne débarrassée de sa marge
  /** @type {{ t: string, pos: number }[]} */ const lignes = [];
  let pos = 0;
  for (const l of texte.split('\n')) { const marge = l.length - l.trimStart().length; lignes.push({ t: l.trim(), pos: pos + marge }); pos += l.length + 1; }
  /** @type {[string, any][]} */ const faits = [];
  /** @type {{ cle: string, raison: string }[]} */ const aProuver = [];
  // un libellé repéré dont la valeur ne se lit pas sûrement est rangé quand même (fait « illisible », sans montant) : le jeu le
  // redit « à prouver » à chaque calcul, sans relire l'avis (relecture 2 : un à prouver de lecture ne se perd jamais)
  const illisible = (/** @type {string} */ cle, /** @type {string} */ nom, /** @type {number} */ p, /** @type {string} */ libelle, /** @type {string | null} */ origine, /** @type {string} */ raison) => {
    aProuver.push({ cle: nom, raison });
    // deux champs de la même ligne (ex. acomptes CSG-CRDS et PSOL) illisibles à la même place : un seul fait, les deux à prouver
    const k = cleFait({ type: 'avis', sha: f.octetsSha, position: p, version: VERSION_AVIS });
    if (faits.some(([x]) => x === k)) return;
    faits.push([cleFait({ type: 'avis', sha: f.octetsSha, position: p, version: VERSION_AVIS }), { libelle_imprime: libelle, ...(origine ? { periode_imprimee: origine } : {}), champs: { etiquette: cle, illisible: 1, raison }, texte_sha: texteSha }]);
  };
  // bloc des revenus (du 1er « Détail des revenus » à « Revenu imposable ») : toute ligne chiffrée dont le libellé n'est pas connu
  // est rangée illisible (la somme du bloc ne peut plus être vérifiée sans elle)
  const dr = lignes.findIndex((l) => /^Détail des revenus/.test(l.t)), ri = lignes.findIndex((l) => /^Revenu imposable\.{3,}/.test(l.t));
  if (dr >= 0 && ri > dr) for (const l of lignes.slice(dr + 1, ri)) {
    if (/(^|\s)[-+]?\s*\d+$/.test(l.t) && !CHAMPS.some((c) => c.re.test(l.t))) illisible('ligne_inconnue', 'ligne_inconnue', l.pos, l.t.replace(/\.{2,}.*$|\s{2,}.*$/, '').slice(0, 80), null, 'ligne chiffrée du bloc des revenus au libellé inconnu : somme du bloc non vérifiable');
  }
  for (const c of CHAMPS) {
    let debut = 0, fin = lignes.length;
    if (c.bloc) {
      // ancres successives : chaque libellé est cherché après le précédent (ex. « PRELEVEMENTS SOCIAUX » du calcul du solde)
      let d = -1;
      for (const a of c.bloc.debut) { d = lignes.findIndex((l, i) => i > d && a.test(l.t)); if (d < 0) break; }
      if (d < 0) continue;
      const fin_ = c.bloc.fin, e = lignes.findIndex((l, i) => i > d + 1 && fin_.test(l.t) && !c.re.test(l.t));
      debut = d + 1; fin = e < 0 ? lignes.length : e;
    }
    /** @type {{ valeur: string, pos: number, brut: string, origine: string | null, libelle: string }[]} */ const trouves = [];
    for (const l of lignes.slice(debut, fin)) {
      const m = c.re.exec(l.t); if (!m) continue;
      if (c.sorte === 'date') { const d = /(?<!\d)(\d\d)\/(\d\d)\/(\d{4})(?!\d)/.exec(l.t.slice(m.index + m[0].length)); if (d) trouves.push({ valeur: `${d[3]}-${d[2]}-${d[1]}`, pos: l.pos + m.index + m[0].length + /** @type {number} */ (d.index), brut: d[0], origine: null, libelle: libelleDe(l.t, m) }); continue; }
      // points de conduite remplacés par des espaces à longueur égale (places gardées) : « :.......-  290 » garde son signe
      const reste = l.t.slice(m.index + m[0].length).replace(/\.{2,}/g, (x) => ' '.repeat(x.length));
      // « 13 461 » (milliers séparés par UNE espace) serait lu « 461 » : refusé, jamais deviné
      if (/\d\s\d{3}(?!\d)/.test(reste.replace(/\s{2,}/g, '  '))) { illisible(c.cle, c.sorte === 'liste' ? `${c.cle} ${m[1]}` : c.cle, l.pos + m.index, libelleDe(l.t, m), c.sorte === 'liste' ? m[1] : null, `${c.cle} : nombre imprimé avec un blanc entre les milliers (illisible sans deviner)`); continue; }
      const ns = nombresApres(reste, l.pos + m.index + m[0].length);
      // relecture 3 : ce qui reste après le libellé et les nombres reconnus n'est fait que de lettres, blancs, « % € : ' » (liste blanche, relecture 5) (« − 100 », « 100 - »,
      // « 1.234 » seraient lus faux) ; sinon illisible, jamais un signe ou un nombre deviné
      const residu = reste.replace(/(?:^|\s)(?:[-+=]\s+)?\d+(?:,\d+)?%?(?=\s|$)/g, ' ').replace(/(?:^|\s)\d+:(?=\s|$)/g, ' ');
      if (/[^\p{L}\s%€:'’]/u.test(residu) || (c.colonnes !== undefined && ns.length !== c.colonnes)) { illisible(c.cle, c.sorte === 'liste' ? `${c.cle} ${m[1]}` : c.cle, l.pos + m.index, libelleDe(l.t, m), c.sorte === 'liste' ? m[1] : null, `${c.cle} : caractère non reconnu ou nombre de colonnes inattendu après le libellé (illisible sans deviner)`); continue; }
      const n = c.prendre === undefined ? ns[ns.length - 1] : ns[c.prendre];
      if (!n) { illisible(c.cle, c.sorte === 'liste' ? `${c.cle} ${m[1]}` : c.cle, l.pos + m.index, libelleDe(l.t, m), c.sorte === 'liste' ? m[1] : null, `${c.cle} : libellé imprimé sans nombre lisible`); continue; }
      trouves.push({ valeur: c.sorte === 'taux' ? String(taux(n.brut)) : String(euros(n.brut)), pos: n.pos, brut: n.brut, origine: c.sorte === 'liste' ? m[1] : null, libelle: libelleDe(l.t, m) });
    }
    if (!trouves.length) continue;
    // liste : une valeur par année d'origine ; sinon une seule valeur pour le champ
    const groupes = new Map();
    for (const t of trouves) groupes.set(t.origine, [...(groupes.get(t.origine) || []), t]);
    for (const [origine, g] of groupes) {
      const nom = origine ? `${c.cle} ${origine}` : c.cle;
      const x = g[0];
      if (new Set(g.map((/** @type {any} */ y) => y.valeur)).size > 1) { illisible(c.cle, nom, x.pos, x.libelle, origine, `${nom} imprimé plusieurs fois avec des valeurs différentes (rien pour trancher)`); continue; }
      if (x.valeur === 'null') { illisible(c.cle, nom, x.pos, x.libelle, origine, `${nom} : nombre illisible`); continue; }
      /** @type {Record<string, any>} */ const v = { libelle_imprime: x.libelle, champs: { etiquette: c.cle, fois: g.length }, texte_sha: texteSha };
      if (c.sorte === 'date') v.date = x.valeur;
      else if (c.sorte === 'taux') v.champs.taux = Number(x.valeur);
      else v.montant = Number(x.valeur);
      if (origine) v.periode_imprimee = origine;
      faits.push([cleFait({ type: 'avis', sha: f.octetsSha, position: x.pos, version: VERSION_AVIS }), v]);
    }
  }
  const lus = new Set(faits.filter(([, v]) => !v.champs.illisible).map(([, v]) => v.champs.etiquette));
  for (const k of TOUJOURS) if (!lus.has(k) && !aProuver.some((a) => a.cle === k)) aProuver.push({ cle: k, raison: `${k} introuvable : toujours imprimé sur un avis (lecture ratée ou autre document)` });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_AVIS), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: 'texte', version_code: VERSION_AVIS, texte_sha: texteSha }]);
  return { doc, faits, aProuver };
}

/** valeurs de l'avis tirées de ses faits (montants en centimes, taux en centièmes, date ISO, déficits par année d'origine) */
export function lectureAvis(/** @type {[string, any][]} */ faits) {
  /** @type {Record<string, any>} */ const r = { ...Object.fromEntries(LISTES.map((k) => [k, {}])), fois: {}, illisibles: [] };
  for (const [, v] of faits) {
    const k = v.champs && v.champs.etiquette; if (!k) continue;
    if (v.champs.illisible) { r.illisibles.push({ cle: k, ...(v.periode_imprimee ? { origine: v.periode_imprimee } : {}), raison: v.champs.raison }); continue; }
    if (LISTES.includes(k)) r.fois[`${k} ${v.periode_imprimee}`] = v.champs.fois || 1;
    r.fois[k] = Math.max(r.fois[k] || 0, v.champs.fois || 1);
    if (LISTES.includes(k)) r[k][v.periode_imprimee] = v.montant;
    else r[k] = v.date ?? (v.champs.taux !== undefined ? v.champs.taux : v.montant);
  }
  return r;
}

/**
 * Contrôles internes : seulement des égalités entre lignes IMPRIMÉES de l'avis (aucune règle fiscale recalculée).
 * Un contrôle dont une ligne manque n'est pas fait (dit « non vérifiable »), jamais compté juste.
 * @param {Record<string, any>} r lecture de l'avis
 */
export function controlesAvis(r) {
  const a = (/** @type {string} */ k) => (Number.isInteger(r[k]) ? r[k] : null);
  /** @type {[string, (number|null)[], (number|null)][]} */ const regles = [
    ['revenus des gérants + déduction = salaires nets', [a('gerants'), a('deduction_10')], a('salaires_nets')],
    ['salaires nets + BIC non pro + meublé imposable + revenus fonciers nets = revenu brut global', [a('salaires_nets'), a('bic_np_imposables') ?? 0, a('lmnp_imposables') ?? 0, a('fonciers_nets') ?? 0], a('brut_global')],
    ['revenu brut global + CSG déductible = revenu imposable', [a('brut_global'), a('csg_deductible')], a('revenu_imposable')],
    ['impôt net + acomptes + avance = solde de l\'impôt', [a('impot_net'), a('acomptes_ir'), a('avance')], a('solde_ir')],
    ['solde de l\'impôt + solde des prélèvements sociaux = − remboursement', [a('solde_ir'), a('solde_ps')], a('rembourse') === null ? null : -(/** @type {number} */ (a('rembourse')))],
    ['solde de l\'impôt + solde des prélèvements sociaux = reste à payer', [a('solde_ir'), a('solde_ps')], a('reste_a_payer')]
  ];
  return regles.map(([regle, termes, attendu]) => {
    if (attendu === null || termes.some((x) => x === null)) return { regle, juste: null };
    const somme = termes.reduce((/** @type {number} */ s, x) => s + /** @type {number} */ (x), 0);
    return { regle, juste: somme === attendu, ecart: somme - attendu };
  });
}

/** ancienne saisie (config/perso.json annee<AAAA>.avis) : correspondance de ses clés avec les lignes de l'avis */
const ANCIENNE = /** @type {Record<string, (r: Record<string, any>) => any>} */ ({
  impot: (r) => (Number.isInteger(r.impot_net) ? r.impot_net / 100 : null),
  acomptes: (r) => (Number.isInteger(r.acomptes_ir) ? -r.acomptes_ir / 100 : null),
  avance: (r) => (Number.isInteger(r.avance) ? r.avance / 100 : null),
  rembourse: (r) => (Number.isInteger(r.rembourse) ? r.rembourse / 100 : null),
  rembourseLe: (r) => r.rembourse_le ?? null,
  rfr: (r) => (Number.isInteger(r.rfr) ? r.rfr / 100 : null),
  tmi: (r) => (Number.isInteger(r.tmi) ? r.tmi / 100 : null)
});

/**
 * Jeu « avis » de l'exercice : lecture tirée des faits, champs lus et manquants, contrôles internes, comparaison avec
 * l'ancienne saisie (écarts listés, jamais corrigés ici).
 * @param {number} an
 * @param {{ docs: { doc: string, id: string, nom: string, modifie: string | null, texte_sha: string | null, faits: [string, any][] }[], ancienne: Record<string, any> | null, manquant: string | null, attendus?: string[] }} e
 * @param {Date} maintenant
 */
export function jeuAvis(an, e, maintenant) {
  /** @type {{ doc: string | null, raison: string }[]} */ const aProuver = [];
  if (e.manquant) aProuver.push({ doc: null, raison: e.manquant });
  if (e.docs.length > 1) aProuver.push({ doc: null, raison: 'plusieurs avis pour l\'exercice : rien pour trancher' });
  const d = e.docs.length === 1 ? e.docs[0] : null;
  const r = d ? lectureAvis(d.faits) : null;
  // lus : chaque ligne rangée ; un déficit à reporter compte par année d'origine (« deficits_lmnp_a_reporter 2020 »)
  const lus = r ? [...Object.keys(r).filter((k) => !['fois', 'illisibles', ...LISTES].includes(k)), ...LISTES.flatMap((l) => Object.keys(r[l]).map((y) => `${l} ${y}`))] : [];
  if (r) for (const x of r.illisibles) aProuver.push({ doc: d && d.doc, raison: x.raison });
  // liste fermée des champs exigés pour l'exercice (config, « fini quand ») : chacun lu, et imprimé UNE seule fois
  const attendus = [...new Set([...TOUJOURS, ...(e.attendus || [])])].sort();
  if (r) for (const k of attendus) {
    if (!lus.includes(k)) aProuver.push({ doc: d && d.doc, raison: `${k} exigé et non rangé en fait` });
    else if (r.fois[k] !== 1) aProuver.push({ doc: d && d.doc, raison: `${k} imprimé ${r.fois[k]} fois : exigé une seule fois` });
  }
  const controles = r ? controlesAvis(r) : [];
  // bloc des revenus : les 3 égalités qui relient chaque ligne du bloc (gérants, déduction, salaires, meublé, foncier, brut global,
  // CSG) au revenu imposable doivent être JUSTES ; une ligne du bloc au libellé inconnu est déjà « à prouver » (ligne_inconnue)
  if (r) for (const c of controles.slice(0, 3)) if (c.juste === null) aProuver.push({ doc: d && d.doc, raison: `contrôle du bloc des revenus non vérifiable (ligne absente) : ${c.regle}` });
  for (const c of controles) if (c.juste === false) aProuver.push({ doc: d && d.doc, raison: `contrôle interne faux : ${c.regle}` });
  /** @type {{ cle: string, egal: boolean | null }[]} */ const comparaison = [];
  if (r && e.ancienne) for (const [k, f] of Object.entries(ANCIENNE)) if (k in e.ancienne) { const lu = f(r); comparaison.push({ cle: k, egal: lu === null ? null : String(lu) === String(e.ancienne[k]) }); }
  const nonComparees = e.ancienne ? Object.keys(e.ancienne).filter((k) => !(k in ANCIENNE)).sort() : [];
  const contenu = {
    regle: 'avis d\'impôt : chaque ligne imprimée repérée par son libellé officiel (CHAMPS), lue une fois, rangée en fait ; même ligne imprimée deux fois avec deux valeurs = à prouver ; contrôles internes = égalités entre lignes imprimées ; ancienne saisie config/perso.json = comparaison seulement',
    version_code: VERSION_AVIS,
    docs: e.docs.map((x) => ({ doc: x.doc, id: x.id, modifie: x.modifie, texte_sha: x.texte_sha, faits: x.faits.length })),
    lecture: r, champs_lus: lus.sort(), attendus, controles, comparaison, non_comparees: nonComparees, a_prouver: aProuver,
    compteurs: { avis: e.docs.length, faits: e.docs.reduce((s, x) => s + x.faits.length, 0), champs_lus: lus.length, attendus: attendus.length, attendus_lus: attendus.filter((k) => lus.includes(k) && r && r.fois[k] === 1).length, controles_justes: controles.filter((c) => c.juste === true).length, controles_faux: controles.filter((c) => c.juste === false).length, ecarts_ancienne: comparaison.filter((c) => c.egal === false).length, a_prouver: aProuver.length },
    complet: aProuver.length === 0 && e.docs.length === 1
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu('avis', an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin('avis', an, maintenant), { jeu: jeu[0], version_code: VERSION_AVIS, avis: e.docs.length, a_prouver: aProuver.length }]);
  return { jeu, fin };
}
