// Lot A26d (action 26, case 218, 22/12/2026, fiche docs/lancements/LOT-A26d.json) : loyer encaissé prouvé par le contrat de
// loyer de l'entité qui le paie, déjà lu et rangé en faits (compta/faits/convention-loyer.js, jeu « documents-<entité>-<entrée> »
// de api/_compta_faits_documents.js). Fonctions pures, sans réseau. Règle 4 (consigne 11) : document ET banque.
//  - contratDuJeu : le contrat ne prouve que si le jeu actif de l'exercice est de la version courante du lecteur, complet, et
//    qu'UN seul document contrôlé couvre l'exercice ; montant_ocr = true si le document vient de l'OCR et que son empreinte
//    n'est pas dans « montant_vu » de l'entrée (montant vu à l'image et noté, comme « signes ») ; origine absente = true.
//  - jugerParContrat : verdict d'une ligne de crédit (aucune pièce reliée) : « reliee » si montant = loyer mensuel imprimé,
//    date dans la période, payeur du libellé = bénéficiaire imprimé, un seul loyer ce mois-là pour la règle, et aucun débit
//    inverse (même compte, montant opposé, 0 à 31 jours après, au nom du payeur ou avec un mot de rejet) ; sinon « a-prouver ».
//  - lot A26h : un document de nature « attestation » (compta/faits/attestation-loyer.js) rend aussi la période attestée (du, au)
//    et les dates des débits attestés : une ligne doit tomber 0 à FENETRE_J jours après UNE date attestée (virement SEPA crédité au
//    plus tard le jour ouvrable suivant, CMF art. L133-13, plus un week-end), une date ne sert qu'à une ligne de la règle, une ligne
//    proche de deux dates reste à prouver ; dates absentes ou en nombre différent du nombre de virements imprimé = à prouver.
import { net } from './joindre.js';

export const REJET_J = 31;
export const FENETRE_J = 4;
const MOTS_REJET = /\b(rejet|rejete|retour|impaye|annul|annulation)\b/;
const jour = (/** @type {string} */ d) => Date.parse(`${String(d).slice(0, 10)}T12:00:00Z`) / 864e5;
const euros = (/** @type {number} */ c) => `${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`;

/**
 * @param {any} jeu valeur du jeu actif (ou null) @param {string} version version courante du lecteur
 * @param {{ montant_vu?: string[] } | null} cfg entrée de config @param {Map<string, { lecture: any, origine: string | null }>} lus doc → lecture tirée des faits
 * @returns {{ ok: true, contrat: { doc: string, mensuel: number, effet: string, au: string | null, beneficiaire: string, montant_ocr: boolean } } | { ok: false, raison: string }}
 */
export function contratDuJeu(jeu, version, cfg, lus) {
  if (!jeu) return { ok: false, raison: 'jeu du contrat absent pour l\'exercice (robot « Journal de banque »)' };
  if (jeu.version_code !== version) return { ok: false, raison: `jeu du contrat périmé (version ${jeu.version_code || 'absente'}, attendue ${version})` };
  if (jeu.complet !== true) return { ok: false, raison: 'jeu du contrat incomplet (document à prouver, manquant ou non lu)' };
  const ok = (Array.isArray(jeu.docs) ? jeu.docs : []).filter((/** @type {any} */ x) => Array.isArray(x.a_prouver) && !x.a_prouver.length && x.couvre === true);
  if (!ok.length) return { ok: false, raison: 'aucun contrat contrôlé ne couvre l\'exercice' };
  if (ok.length > 1) return { ok: false, raison: 'plusieurs contrats couvrent l\'exercice' };
  const x = ok[0], l = lus.get(x.doc);
  const lu = l && l.lecture;
  if (!lu || !Number.isInteger(lu.mensuel) || lu.mensuel <= 0 || !lu.effet || !lu.beneficiaire || !net(lu.beneficiaire)) return { ok: false, raison: 'loyer mensuel ou bénéficiaire illisible dans les faits du contrat' };
  const sha = String(x.doc).split(':')[1] || '';
  const vu = Array.isArray(cfg && cfg.montant_vu) && /** @type {string[]} */ ((cfg || {}).montant_vu).includes(sha);
  const attestation = lu.nature === 'attestation';
  if (attestation && (!lu.du || !lu.au || !Array.isArray(lu.dates) || !lu.dates.length || lu.dates.length !== lu.nombre)) return { ok: false, raison: 'dates des virements attestés illisibles' };
  return { ok: true, contrat: { doc: x.doc, mensuel: lu.mensuel, effet: lu.effet, au: lu.au || null, beneficiaire: lu.beneficiaire, montant_ocr: !(l.origine === 'texte' || vu),
    ...(attestation ? { nature: 'attestation', du: lu.du, dates: lu.dates, signe: lu.signe || null } : {}) } };
}

/**
 * @param {any} l ligne de banque (crédit, sans pièce reliée) @param {any} c contrat de sa règle ({ ok, contrat } ou { ok: false, raison })
 * @param {any[]} ls toutes les lignes lisibles de l'année
 */
export function jugerParContrat(l, c, ls) {
  const non = (/** @type {string} */ raison) => ({ ligne: l.id, verdict: 'a-prouver', raison, pieces: [] });
  if (!c || !c.ok) return non(`contrat de loyer non prouvé : ${(c && c.raison) || 'contrat absent'}`);
  const k = c.contrat, d = String(l.date).slice(0, 10), payeur = net(k.beneficiaire);
  if (!(l.montant > 0)) return non('loyer attendu au crédit');
  if (l.montant !== k.mensuel) return non(`montant différent du loyer mensuel du contrat (${euros(k.mensuel)})`);
  if (d < k.effet || (k.du && d < k.du) || (k.au && d > k.au)) return non('hors de la période du contrat');
  if (!` ${net(l.libelle)} `.includes(` ${payeur} `)) return non('payeur différent du bénéficiaire du contrat');
  if (ls.some((m) => m !== l && m.regle === l.regle && m.montant === l.montant && String(m.date).slice(0, 7) === d.slice(0, 7))) return non('plusieurs loyers le même mois');
  if (ls.some((m) => m !== l && (m.compte || null) === (l.compte || null) && m.montant === -l.montant && jour(m.date) - jour(d) >= 0 && jour(m.date) - jour(d) <= REJET_J
    && (` ${net(m.libelle)} `.includes(` ${payeur} `) || MOTS_REJET.test(net(m.libelle))))) return non('loyer repris par un débit inverse');
  let raison = `contrat de loyer : ${euros(k.mensuel)} par mois depuis le ${k.effet}, payé par ${k.beneficiaire}`;
  if (k.nature === 'attestation') {
    // lot A26h : la ligne doit répondre à UN débit attesté, et ce débit à elle seule parmi les lignes de la règle
    const proches = (/** @type {string} */ x) => /** @type {string[]} */ (k.dates).filter((t) => jour(x) - jour(t) >= 0 && jour(x) - jour(t) <= FENETRE_J);
    const p = proches(d);
    if (!p.length) return non('aucun virement attesté à cette date');
    if (p.length > 1) return non('plusieurs virements attestés proches de cette date');
    if (ls.some((m) => m !== l && m.regle === l.regle && m.montant === l.montant && proches(String(m.date).slice(0, 10)).includes(p[0]))) return non('plusieurs lignes pour un même virement attesté');
    raison = `attestation de loyer signée le ${k.signe || 'date illisible'} (établie après l'exercice) : ${euros(k.mensuel)} par mois depuis le ${k.effet}, débit attesté le ${p[0]}, payé par ${k.beneficiaire}`;
  }
  return { ligne: l.id, verdict: 'reliee', raison, pieces: [k.doc], montant_ocr: k.montant_ocr, biens: [], domaines: ['lmnp'], contrat: true };
}
