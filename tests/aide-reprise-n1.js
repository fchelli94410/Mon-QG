// Lots reprise-n1-1 et reprise-n1-2 : société inventée dont l'ouverture 2025 égale ses comptes 2024 approuvés (noms, comptes, montants inventés).
import { createRequire } from 'node:module';
import { aNouveauxDuFec } from '../compta/faits/journal.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { jugerRepriseN1 } from '../compta/preuves/reprise-n1.js';

export const REGLES = createRequire(import.meta.url)('../config/liasse_is.json');
export const RES = { benefice: '120000', perte: '129000' }, SHA = 'a'.repeat(64);
export const f = (/** @type {string} */ compte, /** @type {number} */ solde, /** @type {string | null} */ aux = null) => ({ compte_fec: compte, champs: { debit: solde > 0 ? solde * 100 : 0, credit: solde < 0 ? -solde * 100 : 0, aux_num: aux, aux_lib: aux } }); // inventé
export const page = (/** @type {string} */ nom, /** @type {string[]} */ lignes, date = '31/12/2024') => [`${nom}`, 'SOCIETE INVENTEE', `Etat exprimé en euros ${date}`, '12 mois 31/12/2023', ...lignes, `TOTAL DU BILAN ${/Actif/.test(nom) ? 'ACTIF' : 'PASSIF'} 9 999 9 999 100,00 100,00`].join('\n'); // inventé

/** dossier juste : 1 capital, 2 participations, 1 immobilisation et son amortissement, 2 comptes courants de sens contraires, TVA, banque et courus */
export function dossier() {
  const fec = [f('101300', -6000), f('106100', -600), f('261001', 70), f('261002', 70), f('218100', 1360), f('281810', -412), // inventé
    f('455001', 5218), f('455002', -344), f('445510', -652), f('445712', -583), f('401', -530, 'FUN'), f('408100', -391), f('512001', 3140), f('518000', 186), f('706000', -532)]; // inventé
  const libelles = { 101300: 'CAPITAL VERSE', 106100: 'RESERVE LEGALE', 261001: 'ALPHA', 261002: 'BETA', 218100: 'INSTAL. GENER. DIV.', 281810: 'AMORT INSTAL. GENER. DIV.', // inventé
    455001: 'C/C ALPHA', 455002: 'C/C GAMMA', 445510: 'TVA A DECAISSER', 445712: 'TVA COLLECTEE 20%', 401: 'Collectif fournisseur', 408100: 'FACT.NON PAR', 512001: 'BANQUE', 518000: 'Intérêts courus' }; // inventé
  const actif = ['Autres participations 140 140', 'ALPHA 70 700,02 0,02', 'BET A 70 700,02 0,02', 'INST AL. GENER. DIV. 1 360 1 3600,33 0,31', 'AMORT INST AL. GENER. DIV. (412) (209) -97,13(203)-0,11 -0,06', // inventé
    'C/C ALPHA 5 218 4 907 6,343111,27', 'BANQUE 3 140 4 260 -26,29(1 120)7,41 9,03', 'Intérêts courus 186 1860,05']; // inventé
  const passif = ['CAPIT AL VERSE 6 000 6 00051,70 48,30', 'RESERVE LEGALE 600 6005,17 4,83', 'C/C GAMMA 344 3440,09', 'COLLECT IF FOURNISSEURS CREDIT EURS 530 417 27,101130,47 0,11', 'FACT .NON PAR 391 254 53,941370,29 0,33', // inventé
    'T VA A DECAISSER 652 498 30,921540,71 0,64', 'T VA COLLECT EE 20% 583 521 11,90620,84 2,91']; // inventé
  const cases = { '040': 140, '028': 1360, '030': 412, '072': 5218, '084': 3326, 120: 6000, 126: 600, 136: 532, 166: 921, 172: 1235, 173: 344 }; // inventé
  return { fec, libelles, actif, passif, cases, reprise: /** @type {Record<string, string>} */ ({}), pv: /** @type {any} */ ({ statut: 'prouve', raison: 'PV lu' }), plus: /** @type {any} */ ({}), total: /** @type {number | null} */ (null) };
}
/** total du passif imprimé : somme des cases du passif du dossier juste (174 : ajoutée par un essai, sans compte) */
export const totalDe = (/** @type {any} */ d) => d.total ?? Object.entries(d.cases).reduce((t, [k, v]) => t + (Number(k) >= 120 && k !== '174' ? Number(v) : 0), 0); // inventé
export const lignesDe = (/** @type {any} */ d) => aNouveauxDuFec(d.fec).map((o) => ({ ...o, compte: d.reprise[o.compte] || o.compte }));
/** jeu de la plaquette et texte rangé d'un dossier */
export const liasseDe = (/** @type {any} */ d) => ({ a_prouver: [], docs: [`doc:${SHA}:juge`], cases: Object.fromEntries(Object.entries({ ...d.cases, 180: totalDe(d) }).map(([k, v]) => [`2033-A|${k}`, { type: 'montant', etat: 'imprime', centimes: /** @type {number} */ (v) * 100 }])) }); // inventé
export const plaquetteDe = (/** @type {any} */ d) => ({ sha: SHA, texte: `${page("Détail de l'Actif", d.actif)}\nPage : 14\n${page('Détail du Passif', d.passif)}\nfin`, complet: true, tronque: false });
export const juge = (/** @type {any} */ d) => jugerRepriseN1({ an: 2025, lignes: lignesDe(d), fec: d.fec, libelles: d.libelles, reprise: d.reprise, banques: ['512001'], affectation: d.pv, regles: REGLES, resultat: RES, // inventé
  liasse: liasseDe(d),
  plaquette: plaquetteDe(d), contredits: {}, ...d.plus });

/** réglages du journal de la société inventée */
export const CFG = { attente: '471000', virement_interne: '580000', comptes: { b: '512001' }, journaux: { b: { code: 'BQ1', lib: 'Banque' } }, contreparties: { frais: '627000', paie: '408100' }, reprise: {}, ouverture: { code: 'AN', lib: 'A-nouveaux', contredits: {} }, // inventé
  od: { extourne: ['518000'], produit_interets: '768000', affectation: { ...RES, report: { crediteur: '110000', debiteur: '119000' }, comptes: [{ libelle: '^autres? reserves?$', compte: '106800' }] } } }; // inventé
/** PV lu : bénéfice de 2024 porté en entier aux autres réserves */
export const PV = { clos: 2024, resultat: 53200, sens: 'benefice', affectations: [{ libelle: 'autres reserves', montant: 53200, integrale: true }], date_ag: '2025-06-12', doc: 'PV', fait: '1' }; // inventé
export const repriseDe = (/** @type {any} */ d) => ({ liasse: liasseDe(d), plaquette: plaquetteDe(d), libelles: d.libelles });
/** lignes de banque classées : [id, date, montant signé, règle, statut] @param {any[][]} l */
export const classement = (l) => ({ colonnes: ['id', 'compte', 'date', 'libelle', 'montant', 'regle', 'statut', 'raison', 'preuve'], lignes: l.map(([id, date, m, regle, statut]) => [id, 'b', date, `ligne ${id}`, m, regle, statut, statut === 'reliee' ? null : 'pièce absente', statut === 'reliee' ? `doc:${SHA}:lecteur` : null]), compteurs: { lignes: l.length } });
/** journal de la société inventée @param {any} [o] dossier (d), réglages (cfg), entrées en plus */
export function journal({ d = dossier(), cfg = CFG, banque = [], ...e } = /** @type {any} */ ({})) {
  return journalEntite({ an: 2025, cfg, entite: 'E', classement: classement(banque), fec: d.fec, releves: null, suivants: [], fiches: [], dat: null, gl: null, fac: null, jur: { pv_affectation: PV, a_prouver: [] }, repriseN1: repriseDe(d), ...e });
}
/** grand livre égal à la balance d'un journal @param {any} j @param {Record<string, any>} [autre] */
export const glDe = (j, autre = {}) => ({ totaux: { ...Object.fromEntries(Object.entries(j.balance).map(([c, b]) => [c, { debit: b.debit, credit: b.credit, solde: b.solde, lib: c }])), ...autre }, a_prouver: [] });
export const ouverture = (/** @type {any} */ r) => r.journal.ecritures.find((/** @type {any} */ x) => x.origine === 'ouverture');
