// Données inventées communes aux tests des lots A-5a-2a1 et A-5a-2a2 (acquisitions, action 23) ; aucun montant, nom ni compte réel
// (dépôt public) ; chaque montant porte la marque « inventé ». Fichier découpé du test (lot A-5a-2a2b, MOYEN : fichiers ≤ 700 lignes).
import { readFileSync } from 'node:fs';
import { controlerAcquisitions } from '../compta/preuves/acquisitions.js';

// lot A23b : une ligne de paiement porte l'id d'un compte suivi de l'entité, lu en config (1er compte LMNP), jamais écrit ici
export const SUIVI = JSON.parse(readFileSync(new URL('../config/comptes-suivis.json', import.meta.url), 'utf8')).comptes.find((/** @type {any} */ c) => (c.entites || []).includes('LMNP')).id;
export const biens = [{ id: 'bx', nom: 'Bourgxyz', nomCourt: 'Bourgxyz' }, { id: 'by', nom: 'Villeqrs', nomCourt: 'Villeqrs' }];
// FEC inventé : 1 achat (bien au libellé), 1 achat sans bien, 1 achat doublé en charge, 1 entrée par apport (terrain + structure),
// 1 à-nouveau d'immobilisation (jamais une acquisition)
export const fec = [
  { cle: 'f1', journal: 'AC', date: '2025-03-05', compte: '218420', libelle: 'ZORGLUB RENO VILLEQRS', debit: 123456, credit: 0, ecriture: 'e1' }, // inventé
  { cle: 'f1b', journal: 'AC', date: '2025-03-05', compte: '401000', libelle: 'ZORGLUB RENO VILLEQRS', debit: 0, credit: 123456, ecriture: 'e1' }, // inventé
  { cle: 'f2', journal: 'AC', date: '2025-07-22', compte: '218110', libelle: 'PLOMBIX CHAUFFE EAU', debit: 65432, credit: 0, ecriture: 'e2' }, // inventé
  { cle: 'f3', journal: 'AC', date: '2025-03-10', compte: '218430', libelle: 'GRUMPF ZAPLOU VILLEQRS', debit: 33333, credit: 0, ecriture: 'e3' }, // inventé
  { cle: 'f4', journal: 'AC', date: '2025-03-01', compte: '614000', libelle: 'STUDIO VILLEQRS', debit: 33333, credit: 0, ecriture: 'e4' }, // inventé
  { cle: 'f5', journal: 'OD', date: '2025-01-01', compte: '211400', libelle: 'TERRAIN BOURGXYZ', debit: 500000, credit: 0, ecriture: 'e5' }, // inventé
  { cle: 'f6', journal: 'OD', date: '2025-01-01', compte: '213400', libelle: 'STRUCTURE GROS OEUVRE BOURGXYZ', debit: 900000, credit: 0, ecriture: 'e5' }, // inventé
  { cle: 'f7', journal: 'OD', date: '2025-01-01', compte: '108000', libelle: 'INTEGRATION', debit: 0, credit: 1400000, ecriture: 'e5' }, // inventé
  { cle: 'f8', journal: 'AN', date: '2025-01-01', compte: '218400', libelle: 'A NOUVEAU', debit: 777700, credit: 0, ecriture: 'e8' }, // inventé
];
// lot A-5a-2a2e : relevés et comptes rendus prouvés complets jusqu'au 31/12 + fenetre_jours (dates inventées)
export const complets = { relevesCompletsJusquau: '2026-03-01', comptesRendusCompletsJusquau: '2026-03-01' };
export const base = { an: 2025, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, ...complets };
export const par = (/** @type {any} */ r, /** @type {string} */ cle) => r.acquisitions.find((/** @type {any} */ a) => a.cle === cle);
export const ctl = (/** @type {any} */ r, /** @type {any} */ o = {}) => controlerAcquisitions(r, { an: 2025, fec, journauxOuverture: ['AN'], biens, quotePart: [], actes: [], fecComplet: true, ...complets, ...o });

export const lignes = [{ id: 'L1', date: '2025-04-09', montant: -123456, pcg: '218420', type: 'lmnp', libelle: 'VIR ZORGLUB RENO', bien: 'by', compte: SUIVI }]; // inventé
export const pieces = [
  { cle: 'p1', domaine: 'lmnp', type: 'facture', vendeur: 'ZORGLUB RENO SASU', date: '2025-03-05', montant: 123456, montant_verifie: true, bien: 'by' }, // inventé
  { cle: 'p2', domaine: 'lmnp', type: 'devis', vendeur: 'PLOMBIX', date: '2025-07-01', montant: 65432, montant_verifie: false, bien: 'bx' }, // inventé
];
export const liens = [{ piece: 'p1', ligne: 'L1' }];
export const b2 = { ...base, lignes, pieces, liens, lignesGerant: [] };
export const c2 = (/** @type {any} */ r, /** @type {any} */ o = {}) => ctl(r, { pieces, lignes, liens, lignesGerant: [], quotePart: [], ...o });
export const f9 = { cle: 'f9', journal: 'AC', date: '2025-03-06', compte: '218420', libelle: 'KRONKO MEUBLE', debit: 123456, credit: 0, ecriture: 'e9' }; // inventé
export const p9 = { cle: 'p9', domaine: 'lmnp', type: 'facture', vendeur: 'KRONKO', date: '2025-03-06', montant: 123456, montant_verifie: true, bien: 'by' }; // inventé
export const L9 = { id: 'L9', date: '2025-03-20', montant: -123456, pcg: '218420', type: 'lmnp', libelle: 'CB KRONKO', bien: 'by', compte: SUIVI }; // inventé
export const fec9 = [...fec, f9];
/** fait de gérant lu et contrôlé (dépense, débit, bien by, daté) @param {string} fait @param {number} montant */
export const gf = (fait, montant) => ({ fait, montant, controlee: true, classe: 'depense', sens: 'debit', bien: 'by', date: '2025-03-20' });
/** passe la contrefaçon « prouvee » d'une acquisition au contrôle @param {any} r @param {string} cle @param {any} champs */
export const forcer = (r, cle, champs) => { const x = structuredClone(r); Object.assign(par(x, cle), { statut: 'prouvee', raisons: [] }, champs); return x; };

export const unG = { ...b2, lignes: [], liens: [{ piece: 'p1', ligne: null, gerant: { source: 'g', faits: ['k1'] } }], lignesGerant: [gf('k1', 123456)] }; // inventé
export const cG = (/** @type {any} */ r, /** @type {any} */ o = {}) => c2(r, { lignes: [], liens: unG.liens, lignesGerant: unG.lignesGerant, ...o });
