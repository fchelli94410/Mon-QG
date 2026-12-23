// N° 6 et 7 de la liste de Franck (07/12/2026) : vrai grand livre 2025 « après modifs » de Fideliance (édition du 25/11/2026,
// tests/donnees/lmnp-grand-livre-2025.txt = texte du PDF) contre le vrai FEC 2025 du 02/12/2026 (tests/donnees/lmnp-fec-2025.txt).
// Le PDF colle débit et crédit (« 241 388,01147 556,14 -93 831,87 ») : lu par la seule lecture où débit − crédit = solde.
import test from 'node:test';
import { donnee, donneeBrute, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt', 'lmnp-grand-livre-2025.txt');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { soldesGrandLivre, comparerGrandLivreFEC, controlesRecoupements } from '../api/_lmnp_recoupements.js';
import { documentsCompta } from '../api/_compta.js';
import { parseFEC } from '../api/_fec.js';
import { LMNP } from '../api/_config.js';

const L = /** @type {any} */ (LMNP);
const GL = donnee('lmnp-grand-livre-2025.txt');
const FEC = parseFEC(donneeBrute('lmnp-fec-2025.txt'));

testD('L14 réel 2025 : grand livre lu sans erreur, 65 comptes, amortissements cumulés = 158 553,42 €', () => {
  const gl = soldesGrandLivre(GL);
  assert.deepEqual(gl.erreurs, []);
  assert.equal(Object.keys(gl.comptes).length, 65);
  assert.deepEqual(gl.comptes['108000'], { lib: "COMPTE DE L'EXPLOITANT", debit: 14755614, credit: 24138801 });
  assert.deepEqual([gl.comptes['211000'].debit, gl.comptes['211000'].credit], [3177000, 0]);
  const amort = Object.entries(gl.comptes).filter(([n]) => n.startsWith('28')).reduce((s, [, v]) => s + v.credit - v.debit, 0);
  assert.equal(amort, 15855342);
});

testD('L14 réel 2025 : grand livre ↔ FEC, 59 comptes égaux, 6 écarts tous expliqués par les écritures du 02/12, 0 rouge', () => {
  const r = comparerGrandLivreFEC(soldesGrandLivre(GL), FEC, L.ecartsGrandLivreFEC['2025'], { an: 2025, cabinet: L.cabinet });
  assert.deepEqual(r.filter((x) => !x.ok).map((x) => x.nom), []);
  assert.deepEqual(r.filter((x) => x.etat === 'explique').map((x) => x.compte).sort(), ['108000', '606300', '615200', '622620', '661100', '706500']);
  assert.equal(r.filter((x) => x.etat === 'ok').length, 59);
  const sans = comparerGrandLivreFEC(soldesGrandLivre(GL), FEC, {}, { an: 2025, cabinet: L.cabinet });
  assert.equal(sans.filter((x) => x.etat === 'ecart').length, 6, 'sans explication : les 6 écarts sont rouges');
});

test('L14 : total collé incohérent (débit − crédit ≠ solde) = illisible, jamais deviné ; sans colonne Solde : ancien comportement', () => {
  const t = (l) => soldesGrandLivre(`Date Crédit SoldeLibellé compte\nCompte 108000 EXPLOITANT\n${l}`);
  assert.equal(t('Total 241 388,01147 556,14 -90 000,00').erreurs.length, 1);
  assert.equal(t('Total 100,00 50,00').erreurs.length, 1, 'un montant, solde différent');
  assert.deepEqual(t('Total 1 011,602 139,60 1 128,00').comptes['108000'], { lib: 'EXPLOITANT', debit: 213960, credit: 101160 }); // inventé
  assert.deepEqual(t('Total 14 240,71 -14 240,71').comptes['108000'], { lib: 'EXPLOITANT', debit: 0, credit: 1424071 }); // inventé
  assert.deepEqual(t('Total 28 886,00 28 886,00').comptes['108000'], { lib: 'EXPLOITANT', debit: 2888600, credit: 0 }); // inventé
});

testD('N° 6 : dotations 2025 par bien de la config (deduitsHistorique) = mouvements 2025 des comptes 28 du vrai grand livre, bien par bien', () => {
  const norme = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/^SAINT\b/, 'ST').replace(/[-\s]+/g, ' ');
  /** @type {Record<string, number>} */ const parBien = {};
  let num = null;
  for (const l of GL.split('\n')) {
    const h = /^Compte (28\d+) (.*)$/.exec(l); if (h) { num = h[2]; continue; }
    if (/^Compte /.test(l)) num = null;
    const d = /Trf immob\. Dotation ([\d  ]+,\d{2})/.exec(l);
    if (num && d) { const bien = Object.keys(L.deduitsHistorique.biens).find((b) => norme(num).includes(norme(b))); assert.ok(bien, num); parBien[bien] = (parBien[bien] || 0) + Number(d[1].replace(/[  ]/g, '').replace(',', '')); }
  }
  for (const [b, v] of Object.entries(L.deduitsHistorique.biens)) assert.equal(parBien[b], Math.round(/** @type {any} */ (v)['2025'].calcule * 100), b);
  assert.equal(Object.values(parBien).reduce((a, b) => a + b, 0), 2992587);
});

test('documentsCompta : deux grands livres de la même année = le plus récent d’abord (date en tête du nom)', () => {
  const d = (nom) => ({ nom, dossier: '01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/Échanges comptables' });
  const l = documentsCompta([d('2026-11-18 - Fideliance - Grand livre LMNP 2025 (gd livre) - Compta LMNP.pdf'), d('2026-11-25 - Grand livre comptable - LMNP - Viviane SOMBRAIL (GD LIVRE 2025 chelli après modifs).pdf')], { annee: 2025, entite: 'LMNP' });
  assert.equal(l.length, 2);
  assert.match(l[0].nom, /après modifs/);
});

test('L14 relecture : colonne Solde + sens « C » écrit = ancien chemin ; plus de 3 montants = illisible', () => {
  const t = (l) => soldesGrandLivre(`Date Débit Crédit Solde\nCompte 706300 LOC\n${l}`);
  assert.deepEqual(t('Total compte 706300 50,00 100,00 50,00 C').comptes['706300'], { lib: 'LOC', debit: 5000, credit: 10000 });
  assert.equal(t('Total 1,00 2,00 3,00 4,00').erreurs.length, 1);
  assert.equal(t('Total 100,00 50,00 50,00 0,00').erreurs.length, 1);
});

testD('N° 4 (08/12) : écran 2025, année close → la ligne L14 s’affiche quand même (59 égaux, 6 expliqués) ; un échec d’année close reste caché', () => {
  const close = (/** @type {any[]} */ r) => r.map((x) => ({ ...x, bloquant: false })); // comme recoupementsLMNP({ close: true })
  const r = close(comparerGrandLivreFEC(soldesGrandLivre(GL), FEC, L.ecartsGrandLivreFEC['2025'], { an: 2025, cabinet: L.cabinet }));
  assert.deepEqual(controlesRecoupements(r), [{ libelle: 'L14 : 65 recoupement(s) vérifié(s) sans écart non expliqué (59 égaux, 6 écart(s) expliqué(s))', ok: true }]);
  const sans = close(comparerGrandLivreFEC(soldesGrandLivre(GL), FEC, {}, { an: 2025, cabinet: L.cabinet }));
  assert.deepEqual(controlesRecoupements(sans), [], 'année close avec écarts non expliqués : pas de faux vert');
  const ouvert = comparerGrandLivreFEC(soldesGrandLivre(GL), FEC, {}, { an: 2025, cabinet: L.cabinet });
  assert.equal(controlesRecoupements(ouvert).filter((x) => !x.ok).length, 6, 'année ouverte : les 6 écarts restent rouges');
});
