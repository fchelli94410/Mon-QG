// Lot A-13 (action 13 de la feuille de route, 22/12/2026) : raisons des pièces sans lien en LISTE FERMÉE (config/raisons-liens.json)
// et compteur des liens avant/après les comptes rendus de gérant. Fonctions pures, sans IA, sans réseau.
//  - codeRaison : texte de raison de compta/preuves/joindre.js → code de la liste ; texte sans code ou code hors liste = erreur
//    levée (jamais de code fourre-tout) ; relierGerants (compta/preuves/gerants.js) ne pose aucune raison, il garde celle de joindre ;
//  - avecCodes : chaque lien reçoit raison_code (null s'il est relié, à une ligne de banque ou à un compte rendu de gérant) ;
//  - compterLiens / ligneCompteur : compteur rangé dans base-liens:<an> et écrit au journal du robot Classement (sans montant).
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
/** @type {Record<string, string>} */
export const RAISONS = req('../../config/raisons-liens.json').raisons;
/** lot A-15 : règles de lien en liste fermée (joindre.js et gerants.js) @type {Record<string, string>} */
export const REGLES_LIENS = req('../../config/raisons-liens.json').regles;

// motif du texte écrit par joindre() → code ; l'ordre compte (le plus précis d'abord)
/** @type {[RegExp, string][]} */
const MOTIFS = [
  [/^montant ou date manquant$/, 'montant-date-manquant'],
  [/^montant non vérifié sur le texte$/, 'montant-non-verifie'],
  [/^(?:avoir au montant positif|dépense au montant négatif) : signe incohérent$/, 'signe-incoherent'],
  [/^contrat .+ : période de plus de 366 jours$/, 'contrat-periode-trop-longue'],
  [/^ambigu : contrat .+ : une ligne visée par plusieurs contrats$/, 'ambigu-contrat-ligne-partagee'],
  [/^contrat .+ : aucune ligne portant la référence au montant d’une mensualité dans la période /, 'contrat-aucune-ligne'],
  [/^ambigu : contrat .+ : \d+ ligne\(s\) pour \d+ mois : /, 'ambigu-contrat-lignes'],
  [/^référence de paiement : vendeur absent de config\/classement\.json › paiementsGroupes$/, 'ref-paiement-vendeur-non-configure'],
  [/^ambigu : \d+ lignes possibles pour la référence de paiement$/, 'ambigu-ref-paiement'],
  [/^référence de paiement : aucune ligne du vendeur à la somme des pièces$/, 'ref-paiement-aucune-ligne'],
  [/^prélèvement imprimé le \S+ : ligne visée aussi par une autre pièce$/, 'ambigu-prelevement-ligne-partagee'],
  [/^prélèvement imprimé le \S+ : aucune ligne du vendeur à /, 'prelevement-aucune-ligne'],
  [/^vendeur sans mot utilisable \(3 lettres ou plus\)$/, 'vendeur-sans-mot'],
  [/^ambigu : une pièce du même vendeur au même montant, à la date de prélèvement imprimée, n’a pas sa ligne$/, 'ambigu-prelevement-voisin'],
  [/^paiement attendu après la fin des lignes lues de l’année /, 'paiement-apres-fin-lignes'],
  [/^ambigu : \d+ pièce\(s\) du vendeur au montant ; une ligne du vendeur au montant reste sans pièce hors de la période du groupe$/, 'ambigu-ligne-hors-periode'],
  [/^ambigu : ligne candidate pour plusieurs vendeurs ou montants$/, 'ambigu-ligne-plusieurs-groupes'],
  [/^aucune ligne au montant dans la fenêtre de dates$/, 'aucune-ligne-au-montant'],
  [/^document sans demande de paiement \(devis, attestation ou tableau de prêt\)$/, 'document-sans-demande-de-paiement'],
  [/^fenêtre de paiement au-delà de la dernière ligne lue de l’année$/, 'fenetre-au-dela-des-lignes'],
  [/^commission retenue par la plateforme sur ses versements : aucun paiement séparé en banque$/, 'commission-retenue-sur-versements'],
  [/^vendeur absent du libellé des lignes au montant$/, 'vendeur-absent-libelle'],
  [/^lignes du vendeur au montant déjà prises par d’autres pièces$/, 'lignes-deja-prises'],
  [/^ambigu : \d+ pièce\(s\) du vendeur au montant pour \d+ ligne\(s\) candidate\(s\) sur la période ; \d+ ligne\(s\) dans la fenêtre /, 'ambigu-mensuel'],
  [/^ambigu : \d+ pièce\(s\) du vendeur au montant pour \d+ ligne\(s\) candidate\(s\) sur la période$/, 'ambigu-nombre-lignes'],
  [/^paiement trouvé trop tard : plus de \d+ jours après la pièce, /, 'paiement-trop-tardif'],
  [/^ambigu : une paire pièce ↔ ligne \(dans l’ordre des dates\) sort de la fenêtre /, 'ambigu-paire-hors-fenetre']
];

/** code de la liste fermée pour un texte de raison ; erreur levée sinon @param {string} texte @param {Record<string, string>} [raisons] */
export function codeRaison(texte, raisons = RAISONS) {
  const m = MOTIFS.find(([re]) => re.test(String(texte)));
  if (!m) throw new Error(`raison sans code dans config/raisons-liens.json : « ${String(texte).slice(0, 80)} »`);
  if (!Object.prototype.hasOwnProperty.call(raisons, m[1])) throw new Error(`code de raison ${m[1]} hors de config/raisons-liens.json`);
  return m[1];
}

/** un lien est relié à une ligne de banque ou à un compte rendu de gérant @param {any} x */
const relie = (x) => Boolean(x && (x.ligne || x.gerant));

/** liens complétés de raison_code (null pour un lien relié) ; lien non relié sans raison = erreur @param {any[]} liens */
export function avecCodes(liens) {
  return (liens || []).map((x) => {
    if (relie(x)) {
      // lot A-15, bloquant « 0 pièce classée hors règle » : le robot s'arrête, rien n'est rangé
      const regle = String(x.regle || '').replace(/\+ocr$/, '');
      if (x.raison || !Object.prototype.hasOwnProperty.call(REGLES_LIENS, regle)) throw new Error(`pièce ${x.piece} classée hors règle (« ${regle.slice(0, 40)} » absente de config/raisons-liens.json › regles, ou lien avec une raison)`);
      return { ...x, raison_code: null };
    }
    if (typeof x.raison !== 'string' || !x.raison) throw new Error(`lien de la pièce ${x && x.piece} non relié et sans raison`);
    return { ...x, raison_code: codeRaison(x.raison) };
  });
}

/** compteur : liens reliés avant (joindre seul) et après les gérants, non reliés comptés par code @param {any[]} avant @param {any[]} apres */
export function compterLiens(avant, apres) {
  /** @type {Record<string, number>} */ const raisons = {};
  for (const x of apres) if (!relie(x)) { const c = x.raison_code ?? codeRaison(x.raison); raisons[c] = (raisons[c] || 0) + 1; }
  return { reliees_avant_gerants: avant.filter(relie).length, reliees_apres_gerants: apres.filter(relie).length, raisons };
}

/** ligne du journal du robot (aucun montant) @param {any} c */
export function ligneCompteur(c) {
  if (!c || !Number.isInteger(c.reliees_avant_gerants) || !Number.isInteger(c.reliees_apres_gerants)) return 'gérants : compteur absent de la réponse de la base';
  const r = Object.entries(c.raisons || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, n]) => `${k} ×${n}`).join(' | ');
  return `gérants : ${c.reliees_avant_gerants} reliée(s) avant, ${c.reliees_apres_gerants} après ; raisons : ${r || 'aucune'}`;
}
