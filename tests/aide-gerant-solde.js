// Lot A77lh (24/12/2026) : une année d'un gérant sans récapitulatif : acomptes, solde versé de temps en temps, puis compte débiteur gardé.
// Compte rendu, banque et classement cohérents ; libellés de forme réelle, montants (centimes) et noms inventés.
import { createRequire } from 'node:module';
import { VERSION_GERANT } from '../compta/faits/gerant.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp;
export const AN = 2031, GERANT = 'poulet-le-havre', K = LMNP.intermediaires[GERANT], X = LMNP.exploitant, S = 'c'.repeat(64);
export const BIENS = [{ id: 'lehavre', nom: 'Le Havre', type: 'bien' }];
export const mois = (/** @type {number} */ k) => `${AN}-${String(k).padStart(2, '0')}`;
const NOMS = ['Jan', 'Fév', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
const REGLES = { credit: 'poulet-credit', debit: 'poulet-debit' };
export const LOYER = 61370, HON = 3069, TVA = 614; // honoraires 5 % (demi-centime vers le haut), TVA 20 % ; inventé
/** solde versé en entier au début de ces mois-là ; acompte au milieu de ces mois-là ; grosse dépense en juillet, avance du propriétaire en novembre */
const SOLDES = [1, 4, 7], ACOMPTES = { 2: 30000, 3: 45000, 5: 20000, 6: 34710 }; // inventé

/** @param {{ debut?: number, manque?: number, changer?: (b: any) => void }} [o] debut : solde du 1er janvier ; manque : reste gardé par le gérant en juillet ; changer : dernier mot sur le monde */
export function annee(o = {}) {
  const { debut = 12300, manque = 0 } = o, lignes = [], banque = [], classement = []; let n = 0, solde = debut; // inventé
  const ligne = (/** @type {string} */ classe, /** @type {number} */ m, /** @type {string} */ libelle, /** @type {number} */ k, x = {}) => { lignes.push({ fait: `fait:gerant:${S}:o${n++}:${VERSION_GERANT}`, bien: 'le-havre', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date: null, periode: mois(k), controlee: true, ...x }); };
  const payer = (/** @type {number} */ m, /** @type {string} */ date) => { const rang = banque.length + 1; banque.push({ compte: 'LCL', releve: 'r', rang, montant: m, date, libelle: 'VIREMENT CABINET M.POULET' }); classement.push({ statut: 'classee', id: `LCL|r|${rang}#0`, compte: 'LCL', montant: m, date, date_achat: null, type: 'intermediaire', regle: m > 0 ? REGLES.credit : REGLES.debit, journal_ok: true, pcg: null, bien: null, raison: null }); };
  for (let k = 1; k <= 12; k++) {
    const jour = (/** @type {number} */ j) => `${mois(k)}-${String(j).padStart(2, '0')}`, dit = (/** @type {number} */ j) => `${String(j).padStart(2, '0')}/${mois(k).slice(5)}/${AN}`, avant = solde; let net = 0;
    const depense = (/** @type {number} */ m, /** @type {string} */ quoi, /** @type {number} */ j) => { ligne('depense', m, `${dit(j)} ${quoi}`, k, { date: jour(j) }); net += m; };
    ligne('recette', LOYER, 'Loyer', k, { sens: 'detail', controlee: false }); ligne('recette', LOYER, 'Total période', k); net += LOYER;
    if (k === 7) depense(-400000, 'ZORGLUB & FILS - Pompe', 11); // inventé
    if (k === 11) { depense(50500, 'de ZORGLUB Ada acompte', 19); payer(-50500, jour(20)); } // inventé
    depense(-HON, `Honoraires de gestion ${NOMS[k - 1]} ${AN} (613,7 x 5%)`, 28); depense(-TVA, `TVA sur Honoraires de gestion ${NOMS[k - 1]} ${AN}`, 28);
    ligne('solde', net, 'Solde', k); ligne('report', avant, 'Solde précédent', k); ligne('compte', net, 'IMMEUBLE - 1, rue Zorglub', k);
    const verser = (/** @type {number} */ m, /** @type {string} */ quoi, /** @type {number} */ j) => { ligne('compte', -m, `${dit(j)} ${quoi} Virement (N° virement)`, k, { date: jour(j) }); payer(m, jour(j + 1)); solde -= m; };
    if (SOLDES.includes(k) && solde) verser(k === 7 ? solde - manque : solde, 'Règlement', 2);
    if (ACOMPTES[/** @type {2} */ (k)]) verser(ACOMPTES[/** @type {2} */ (k)], 'Acompte', 12);
    solde += net; ligne('solde', solde, 'Solde', k);
  }
  const b = { jeu: { version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0, a_prouver: [], docs: [{ id: 'CR', doc: `doc:${S}:${VERSION_GERANT}` }], lignes }, classement, banque };
  if (o.changer) o.changer(b); return b;
}
