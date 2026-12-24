// Lot A77vg (24/12/2026) : une année d'un gérant qui paie chaque mois un virement pour plusieurs lots du même propriétaire.
// Comptes rendus, récapitulatifs, banque et classement cohérents ; libellés de forme réelle, montants (centimes) et noms inventés.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { VERSION_GERANT } from '../compta/faits/gerant.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, REC = req('../config/journal-gerants.json').gerants['baltard-montevrain'].recapitulatif;
export const AN = 2031, GERANT = 'baltard-montevrain', RECAP = REC.jeu, K = LMNP.intermediaires[GERANT], X = LMNP.exploitant, [PARKING, NU] = REC.lots_hors_lmnp;
export const BIENS = [{ id: 'montevrain', nom: 'Montévrain', type: 'bien' }];
export const REGLE = { id: 'baltard', sens: 'credit', categorie: { type: 'intermediaire', source: GERANT } };
export const mois = (/** @type {number} */ k) => `${AN}-${String(k).padStart(2, '0')}`;
const LOYER = 60000, HON = -4200, DEBUT = 41000, LOT = LOYER + HON, S_LOT = 'a'.repeat(64), S_REC = 'b'.repeat(64); // inventé
export const autre = (/** @type {number} */ k) => 70000 + k; // inventé
export const total = (/** @type {number} */ k) => LOT + autre(k);
const imprime = (/** @type {number} */ c) => `${Math.trunc(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;

/** @param {{ compte?: string, releve?: string, rang?: number, nu?: Record<number, number>, changer?: (b: any) => void }} [o] nu : part du lot loué nu d'un mois (0 : aucune part) ; changer : dernier mot sur le monde */
export function annee(o = {}) {
  const { compte = 'BRED', releve = 'r', rang = 0, nu = {} } = o, lignes = [], recap = [], classement = [], banque = [];
  let n = 0; const fait = (/** @type {number} */ pos = n++) => `fait:gerant:${S_LOT}:o${pos}:${VERSION_GERANT}`;
  const ligne = (/** @type {string} */ f, /** @type {string} */ classe, /** @type {number} */ m, /** @type {string} */ libelle, /** @type {string} */ periode, x = {}) => ({ fait: f, bien: 'montevrain', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date: null, periode, controlee: true, ...x });
  let texte = 'Récapitulatif\f';
  const ecrire = (/** @type {string} */ quoi, /** @type {number} */ m) => { texte += `${quoi} `; const pos = texte.length; texte += `${imprime(m)}\n`; return `fait:gerant:${S_REC}:o${pos}:${VERSION_GERANT}`; };
  for (let k = 1, avant = DEBUT; k <= 12; k++) {
    const p = mois(k), le = k === 1 ? `14/12/${AN - 1}` : `15/${mois(k - 1).slice(5)}/${AN}`, part = nu[k] ?? autre(k), t = LOT + part;
    lignes.push(ligne(fait(), 'compte', avant, '01 Solde de votre compte précédent', p), ligne(fait(), 'compte', -avant, `02 REGLEMENT PAR VIREMENT DU ${le}`, p), ligne(fait(), 'memoire', LOYER, `LOYER DU ${p.slice(5)}/${AN}`, p, { sens: 'memoire', controlee: false }),
      ligne(fait(), 'recette', LOYER, `${p.slice(5)}/${AN} ZORGLUB Ada`, p), ligne(fait(), 'depense', HON, 'Nos honoraires de gestion 7.00 % sur 600.00', p), ligne(fait(), 'solde', LOT, 'Soit à votre crédit la somme de', p)); // inventé
    recap.push(ligne(ecrire('lot', LOT), 'lots', LOT, `${REC.lot} 1 rue Zorglub`, p), ligne(ecrire('parking', 0), 'lots', 0, `${PARKING} 1 rue Zorglub`, p), ligne(ecrire('nu', part), 'lots', part, `${NU} 1 rue Zorglub`, p), ligne(ecrire('Soit à vous régler', t), 'solde', t, 'Soit à vous devoir la somme de', p));
    const l = { compte, releve, rang: rang + k, montant: t, date: `${p}-16`, libelle: 'VIR IMMO BALTARD' }; banque.push(l); avant = LOT;
    classement.push({ statut: 'classee', id: `${compte}|${releve}|${l.rang}#0`, compte, montant: t, date: l.date, date_achat: null, type: 'intermediaire', regle: REGLE.id, journal_ok: true, pcg: null, bien: null, raison: null });
  }
  const entete = { version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0, a_prouver: [] };
  const b = { lot: { ...entete, docs: [{ id: 'CR', doc: `doc:${S_LOT}:${VERSION_GERANT}` }], lignes }, recap: { ...entete, docs: [{ id: 'REC', doc: `doc:${S_REC}:${VERSION_GERANT}`, texte_sha: createHash('sha256').update(texte).digest('hex') }], lignes: recap }, classement, banque, textes: { [S_REC]: { texte } } };
  if (o.changer) o.changer(b); return b;
}
