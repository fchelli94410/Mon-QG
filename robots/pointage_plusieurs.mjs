// Pointage bancaire LMNP, 06/12/2026 (exigence COL9) : un papier pour plusieurs débits.
// robots/pointage.mjs rapprochait déjà 2 ou 3 papiers d'un même débit (achats groupés), pas l'inverse : une facture payée en
// 3 fois, un appel de fonds réglé en 2 prélèvements restaient « à justifier ». Deux règles, sur les débits encore à justifier :
// 1) somme exacte : le papier vaut la somme de 2 ou 3 débits (même règle que FCI et Chelsy, api/_banque_societe.js
//    unPourPlusieurs), avec les bornes du LMNP : papier à 100 jours au plus de chaque débit (comme le 1 papier = 1 débit),
//    débits du groupe à 62 jours au plus entre eux (3 échéances mensuelles) ;
// 2) échéances égales : le papier vaut n fois le même débit (n de 2 à 12) ; les k échéances déjà sur les relevés (k ≥ 2,
//    à 45 jours au plus l'une de l'autre) sont justifiées, jamais plus de n (« echeances : k/n »).
// Garde-fous (repris des sociétés) : un vrai mot du fournisseur commun au papier et à chaque débit (les mots du dossier du
// bien, « Arles », « LMNP26 », ne comptent pas) ; papier rangé dans un bien payé par ce compte ; un papier déjà servi (1 papier
// = 1 débit, attestation, référence, fournisseur, ticket groupé), ni son double (.pdf et .msg), ne sert jamais une 2e fois ; un avoir, un papier « Hors LMNP »
// ou « pas un justificatif » ne sert pas. Un papier ne justifie jamais plus que son montant : le reste demeure « à justifier ».
// V5 fin (07/12) : plus de « approx » : 1) est une somme exacte au centime ; 2) paiement en cours (k/n) : la somme exacte des
// échéances payées (k × a) est comparée au total du papier (n × a) et le reste dû est dit (paye, total, resteDu, raison).
// Relecture du 07/12 (G1) : vert seulement si k = n (somme exacte) ou si le nombre de fois / l'échéancier est lu dans le texte
// du papier (echeanciers[papier], api/_echeanciers.js) ; sinon question « paiement en plusieurs fois ? reste dû X € ».
// Un papier candidat d'une question (ligne « à justifier » avec candidat) ne sert pas non plus. Règle pure (tests/banque-lmnp-plusieurs.test.js).
import { fichierBanque, unPourPlusieurs, memePapier, motsDe } from '../api/_banque_societe.js';
import { FENETRES, tiersConcorde, tiersDuNom, question, echeanceExacte, registrePieces } from '../api/_rapprochement.js'; // V5 : fenêtre « travaux » (100 jours) écrite une fois

export const FENETRE = FENETRES.travaux.apres, SERRE = 62, ECART_ECHEANCES = 45, ECHEANCES_MAX = 12;
const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000;
const cents = (x) => Math.round(Number(x) * 100);

/**
 * @param {any[]} resultat lignes du pointage (débits), modifiées sur place
 * @param {string[]} justifs chemins des papiers LMNP (« LMNP26/Arles/2026-03-02 - … - 900,00 € - Arles.pdf »)
 * @param {{ accepte?: (papier: string, ligne: any) => boolean, exclu?: (papier: string) => boolean, echeanciers?: Record<string, any>, groupeOk?: (lignes: any[]) => boolean }} [o]
 */
export function unPapierPlusieursDebits(resultat, justifs, { accepte = () => true, exclu = () => false, echeanciers = {}, groupeOk = () => true } = {}) {
  echeanciers = echeanciers || {};
  const servis = new Set(resultat.flatMap((l) => (l.statut === 'justifié' && l.justif ? String(l.justif).split(' + ') : l.candidat ? [l.candidat] : [])));
  const fs = (justifs || []).filter((j) => !exclu(j)).map((j) => {
    const parts = String(j).split('/'), base = parts.pop();
    const dossier = new Set(motsDe(parts.join(' ')));
    const f = fichierBanque({ nom: base });
    return { ...f, nom: j, mots: new Set([...f.mots].filter((w) => !dossier.has(w))) };
  }).filter((f) => f.montants.length && f.mots.size);
  const pris = new Set();
  const prendre = (f) => { for (const x of fs) if (memePapier(f, x)) pris.add(x); };
  // relecture du 06/12 : un papier déjà servi ET son double (.pdf et .msg du même papier : memePapier) ne servent plus
  for (const f of fs) if (servis.has(f.nom)) prendre(f);
  // 1) somme exacte de 2 ou 3 débits
  // point 3 (07/12) : les débits d'un groupe viennent du même compte (essai sur le vrai pointage : 3 achats Amazon de 2 comptes,
  // étalés sur 2 mois, tombaient au centime sur une facture Amazon : hasard, pas un paiement en 3 fois)
  unPourPlusieurs(resultat, fs, pris, prendre, { fenetre: FENETRE, serre: SERRE, accepte: (f, l) => accepte(f.nom, l), groupeOk: (ls) => new Set(ls.map((l) => l.compte)).size === 1 && groupeOk(ls) });
  // 2) échéances égales, paiement fini ou en cours
  for (const f of fs) {
    if (pris.has(f) || !(f.paye || f.date)) continue;
    const m = Math.max(...f.montants), ref = jour(f.paye || f.date);
    const cands = resultat.filter((l) => l.statut === 'à justifier' && Math.abs(jour(l.date) - ref) <= FENETRE && accepte(f.nom, l) && motsDe(l.libelle).some((w) => f.mots.has(w)) && tiersConcorde(tiersDuNom(f.nom), l.libelle)); // V5 fin : tiers obligatoire
    const ech = echeanciers[f.nom];
    let choix = null;
    for (const a of new Set(cands.map((l) => cents(l.montant)))) {
      // relecture du 07/12 (M-A) : nombre lu = échéances lues de CE montant au centime (et chaque débit doit tomber sur l'une
      // d'elles, echeanceExacte), sinon « en N fois », « nombre de mensualités : N » ou « N mensualités de X € » avec X = a
      const ecDeA = ech ? (ech.echeances || []).filter((e) => e.centimes === a) : [];
      const parEcheances = ecDeA.length >= 2;
      const nLu = !ech ? null : parEcheances ? ecDeA.length : ech.nombre || (ech.nombreDe && ech.nombreDe.centimes === a ? ech.nombreDe.n : null);
      const n = a > 0 && m % a === 0 ? m / a : 0;
      if (n < 2 || n > ECHEANCES_MAX || (nLu && nLu !== n)) continue;
      const suite = [];
      for (const l of cands.filter((x) => cents(x.montant) === a).sort((x, y) => x.date.localeCompare(y.date))) {
        if (suite.length && jour(l.date) - jour(suite[suite.length - 1].date) > ECART_ECHEANCES) break;
        if (suite.length < n) suite.push(l);
      }
      let lu = nLu === n;
      if (lu && parEcheances) { const reg = registrePieces(); lu = suite.every((l) => echeanceExacte({ echeances: ecDeA }, l, f.nom, reg)); }
      if (suite.length >= 2 && (!choix || suite.length > choix.suite.length)) choix = { suite, n, a, lu };
    }
    if (!choix) continue;
    prendre(f);
    const cles = choix.suite.map((l) => l.cle);
    const paye = choix.suite.length * choix.a, resteDu = m - paye, eur = (c) => (c / 100).toFixed(2).replace('.', ',');
    // relecture du 07/12 (G1) : vert seulement si la somme est exacte (k = n) ou si le nombre de fois (ou l'échéancier) est lu
    // dans le TEXTE du papier ; un n deviné (m % a === 0) avec un reste dû est une question, le papier en candidat.
    if (choix.suite.length === choix.n || choix.lu) {
      for (const l of choix.suite) {
        const { question: _q, candidat: _c, piste: _p, ...propre } = l;
        resultat[resultat.indexOf(l)] = { ...propre, statut: 'justifié', justif: f.nom, plusieursDebits: cles, echeances: `${choix.suite.length}/${choix.n}`,
          paye: paye / 100, total: m / 100, resteDu: resteDu / 100, raison: `paiement en ${choix.n} fois${choix.lu ? ' (lu dans le papier)' : ''} : ${eur(paye)} € payés sur ${eur(m)} € du papier${resteDu ? `, reste dû ${eur(resteDu)} €` : ''}` };
      }
    } else {
      for (const l of choix.suite) resultat[resultat.indexOf(l)] = { ...l, ...question(`paiement en plusieurs fois ? reste dû ${eur(resteDu)} €`, f.nom), paye: paye / 100, total: m / 100, resteDu: resteDu / 100 };
    }
  }
  return resultat;
}
