// Action 41c2 (21/12/2026, feuille de route refaire-zero, section D) : 2044 déposée lue une fois, rangée en faits
// (compta/faits/f2044.js, jeu « f2044 ») ; 4BA de la déclaration = ligne 420 (jeu « cases41 »).
// Données INVENTÉES (dépôt public) : mise en page reprise d'une 2044 « pdftotext -layout », exercice 2031, montants entiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faits2044, lecture2044, controles2044, jeu2044 } from '../compta/faits/f2044.js';
import { statutsCases41 } from '../compta/faits/cases41.js';

const col = (/** @type {string} */ libelle, /** @type {string} */ v = '', /** @type {string} */ lettre = '', /** @type {string} */ total = '') => `${libelle.padEnd(78)}${v.padEnd(23)}${lettre}${total ? `     ${total}` : ''}`.trimEnd();
const annexe = (/** @type {Record<string, string>} */ v, /** @type {Record<string, string>} */ t = {}) => [
  '210 Recettes - Immeubles donnés en location',
  col('211 Loyers (ou fermages) bruts encaissés', v['211']),
  '212 Dépenses mises par convention à la charge des locataires',
  col('215 Total des recettes : lignes 211 à 214', v['215'], 'E', t.E),
  '220 Frais et charges',
  '221 Frais d’administration et de gestion (Rémunérations des gardes et',
  col('    un tiers ; frais de procédure)', v['221']),
  col('222 Autres frais de gestion (20 € par local)', v['222']),
  col(' 229 Provisions pour charges payées en 2031', v['229']),
  ' 230 Régularisation des provisions pour charges déduites au titre de',
  '     2030',
  col(' 240 Total des frais et charges : lignes 221 à 229 – ligne 230', v['240'], 'F', t.F),
  col(' 250 Intérêts d’emprunt', v['250'], 'G', t.G),
  col(' 261 Ligne 215 – ligne 240 – ligne 250', v['261']),
  col(' 262 Réintégration du supplément de déduction', '', 'H'),
  col(' 263 Bénéfice (+) ou déficit (-) : ligne 261 + ligne 262', v['263'], 'I', t.I),
  '400 Paiement des travaux (détail des lignes 224 Dépenses de réparation, d’entretien et d’amélioration et'
];
const texte = (/** @type {string} */ r420 = '15', /** @type {string} */ v211 = '9000') => [
  col('111 Revenus bruts', '', 'A'),
  col('114 Bénéfice ou déficit', '', 'D'),
  ...annexe({ 211: v211, 215: v211, 221: '500', 222: '20', 229: '900', 240: '1420', 250: '8000', 261: String(Number(v211) - 9420), 263: String(Number(v211) - 9420) }),
  ...annexe({ 211: '1000', 215: '1000', 222: '20', 229: '50', 240: '70', 261: '930', 263: '930' }, { E: String(Number(v211) + 1000), F: '1490', G: '8000', I: String(Number(v211) - 8490) }),
  `${'420 Résultat : bénéfice ou déficit total'.padEnd(87)}En cas de bénéfice, report en case 4BA *`,
  col('    case D + case I', r420)
].join('\n');
const lire = (/** @type {string} */ t) => faits2044({ texte: t, octetsSha: 'c'.repeat(64), nom: 'x', id: 'i' });

test('41c2 : 2044 lue (annexes, totaux, 420), année du libellé jamais prise pour un montant, sommes imprimées justes', () => {
  const f = lire(texte('15', '8505'));
  const r = lecture2044(f.faits);
  assert.equal(f.aProuver.length, 0);
  assert.equal(r.annexes.length, 2);
  assert.equal(r.annexes[0]['230'], undefined, '« au titre de 2030 » coupé à la ligne = libellé');
  assert.equal(r.annexes[0]['221'], 50000, 'montant sur la ligne de suite du libellé');
  assert.deepEqual(r.totaux, { E: 950500, F: 149000, G: 800000, I: 1500 });
  assert.equal(r.r420, 1500);
  assert.deepEqual(controles2044(r).filter((c) => c.juste !== true), []);
  const { jeu } = jeu2044(2031, { docs: [{ doc: 'd', id: 'i', nom: 'x', modifie: null, texte_sha: null, faits: f.faits }], manquant: null }, new Date('2026-01-01T00:00:00Z'));
  assert.equal(jeu[1].complet, true);
});

test('41c2 : somme fausse, format inattendu, deux montants ou 420 absente = à prouver (jamais complet)', () => {
  const jeu = (/** @type {string} */ t) => jeu2044(2031, { docs: [{ doc: 'd', id: 'i', nom: 'x', modifie: null, texte_sha: null, faits: lire(t).faits }], manquant: null }, new Date('2026-01-01T00:00:00Z')).jeu[1];
  assert.equal(jeu(texte('16', '8505')).complet, false, '420 ≠ D + I');
  assert.equal(jeu(texte('15', '8505').replace(col('222 Autres frais de gestion (20 € par local)', '20'), col('222 Autres frais de gestion (20 € par local)', '30'))).complet, false, '240 ≠ somme');
  const milliers = jeu(texte('15', '8505').replace('8505', '8 505'));
  assert.equal(milliers.complet, false); assert.ok(milliers.a_prouver.some((/** @type {any} */ x) => /format inattendu|illisible|faux/.test(x.raison)));
  assert.equal(jeu(texte('15', '8505').replace(col('    case D + case I', '15'), col('    case D + case I', '15') + '     15')).complet, false, 'deux montants');
  assert.equal(jeu(texte('15', '8505').replace(/^420 .*$/m, '')).complet, false, '420 absente');
  assert.equal(jeu2044(2031, { docs: [], manquant: '2044 introuvable' }, new Date('2026-01-01T00:00:00Z')).jeu[1].complet, false);
});

test('41c2 : 4BA = ligne 420 d\'une 2044 complète ; écart si différente ; déficit ou 2044 douteuse = à prouver', () => {
  const j = (/** @type {string} */ t) => jeu2044(2031, { docs: [{ doc: 'd', id: 'i', nom: 'x', modifie: null, texte_sha: null, faits: lire(t).faits }], manquant: null }, new Date('2026-01-01T00:00:00Z')).jeu[1];
  const e = (/** @type {any} */ f2044, /** @type {number} */ v4ba = 1500) => statutsCases41(2031, { decl: { lecture: { cases: { '4BA': v4ba }, fois: { '4BA': 1 }, illisibles: [], admin: {} } }, ifu: null, avis: null, avisAvant: null, f2044, banque: [], regles: { pas: { motif: 'IMPOT PAS', annee: 'REVENUS {an}' }, avance: { motif: 'AVANCE CREDIMPOT' } }, connues: ['4BA'] }).cases[0];
  assert.equal(e(j(texte('15', '8505'))).statut, 'juste');
  assert.equal(e(j(texte('15', '8505')), 1600).statut, 'écart');
  assert.equal(e(null).statut, 'à prouver');
  assert.equal(e(j(texte('16', '8505'))).statut, 'à prouver', '2044 aux sommes fausses');
  assert.equal(e(j(texte('-1010', '7480')), -101000).statut, 'à prouver', 'déficit : 4BB/4BC pas encore codés');
});
