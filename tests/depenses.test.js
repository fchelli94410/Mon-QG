// 26/11 : dépenses des sociétés et note de frais mensuelle (robots/depenses.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { ventiler, noteDeFrais, ecarts } from '../robots/depenses.mjs';

const societes = (fci = [], chelsy = []) => ({ FCI: { comptes: /^FCI/, justifs: fci }, Chelsy: { comptes: /^Chelsy/, justifs: chelsy } });
const d = (compte, date, montant, libelle) => ({ compte, date, montant, sens: 'debit', libelle });

test('compte FCI : facture du même montant rangée dans FRAIS → justifiée ; sans facture → à justifier', () => {
  const l = ventiler([d('FCI', '2026-11-03', 65.97, 'PRLV FREE TELECOM'), d('FCI', '2026-11-20', 120, 'CB AMAZON BUSINESS')], [],
    societes(['FCI/1126/2026-11-02 - Free - Box internet - 65,97 € - FCI.pdf']));
  assert.equal(l[0].statut, 'justifié');
  assert.equal(l[1].statut, 'à justifier');
});

test('compte FCI : virement de la note de frais, Urssaf et frais bancaires n’ont pas besoin de facture', () => {
  const l = ventiler([d('FCI', '2026-11-05', 925.66, 'VIR NDF JANVIER FRANCK CHELLI'), d('FCI', '2026-11-06', 800, 'PRLV URSSAF IDF'), d('FCI', '2026-11-07', 9, 'COTISATION CARTE')], [], societes());
  assert.deepEqual(l.map((x) => x.statut), ['sans facture', 'sans facture', 'sans facture']);
});

test('carte perso : restaurant avec facture rangée chez FCI (même montant) → note de frais de FCI, justifiée', () => {
  const l = ventiler([d('Société Générale', '2026-11-17', 31.4, 'CARTE X6649 LE SET GOURMAND PARIS')], [],
    societes(['FCI/1126/2026-11-17 - Repas Mirault Panda Services Le Set Gourmand - 31,40 € - FCI.pdf']));
  assert.equal(l[0].societe, 'FCI');
  assert.equal(l[0].paye, 'perso');
  const n = noteDeFrais(l, 'FCI', '2026-11');
  assert.equal(n.items.length, 1);
  assert.equal(n.total, 31.4);
  assert.equal(n.etat, 'définitive');
});

test('V5 fin : carte perso, facture du même montant rangée chez FCI mais sans le marchand du relevé : question, jamais justifiée d’office', () => {
  const sans = 'FCI/1126/2026-11-17 - Repas Mirault - 31,40 € - FCI.pdf';
  const l = ventiler([d('Société Générale', '2026-11-17', 31.4, 'CARTE X6649 LE SET GOURMAND PARIS')], [], societes([sans]));
  assert.equal(l[0].statut, 'à classer');
  assert.equal(l[0].candidat, sans);
  assert.match(l[0].question, /sans le nom du marchand du relevé/);
  assert.equal(noteDeFrais(l, 'FCI', '2026-11').etat, 'en attente', 'la note attend la réponse');
  // compte FCI : papier du fournisseur sans montant dans le nom = question (candidat), jamais justifié
  const f = ventiler([d('FCI', '2026-11-03', 65.97, 'PRLV FREE TELECOM')], [], societes(['FCI/1126/2026-11-02 - Free - Box internet - FCI.pdf']));
  assert.equal(f[0].statut, 'à justifier');
  assert.equal(f[0].candidat, 'FCI/1126/2026-11-02 - Free - Box internet - FCI.pdf');
  assert.equal(f[0].approx, undefined);
});

test('carte perso : abonnement Claude sans facture → question « c’est pour FCI ? », la note reste en attente', () => {
  const l = ventiler([d('Société Générale', '2026-11-14', 21.6, 'CARTE X6649 CLAUDE.AI SUBSCRIPTION')], [], societes());
  assert.equal(l[0].statut, 'à classer');
  assert.match(ecarts(l)[0].question, /FCI \?/);
  assert.equal(noteDeFrais(l, 'FCI', '2026-11').etat, 'en attente');
});

test('carte perso : courses et Uber Eats ne sont jamais proposés à FCI', () => {
  const l = ventiler([d('Société Générale', '2026-11-10', 54.2, 'CARTE MONOPRIX'), d('Société Générale', '2026-11-11', 16.9, 'CARTE UBER EATS')], [], societes());
  assert.equal(l.length, 0);
});

test('décision de Franck « fci: Repas Dupont - projet X » → ligne de la note avec cet objet ; « perso » → rien', () => {
  const ops = [d('Société Générale', '2026-11-12', 48, 'CARTE BRASSERIE DU MARCHE'), d('Société Générale', '2026-11-13', 30, 'CARTE BRASSERIE DU PORT')];
  const l = ventiler(ops, [], societes(), { 'Société Générale|2026-11-12|48,00': 'fci: Repas Dupont - projet X', 'Société Générale|2026-11-13|30,00': 'perso' });
  assert.equal(l.length, 1);
  assert.equal(l[0].objet, 'Repas Dupont - projet X');
  assert.equal(l[0].statut, 'à justifier');
});

test('dépense déjà justifiée pour un bien LMNP : jamais reprise pour une société', () => {
  const o = d('Société Générale', '2026-11-09', 31.4, 'CARTE BRICORAMA RESTAURANT');
  const l = ventiler([o], [{ cle: 'Société Générale|2026-11-09|31,40', statut: 'justifié' }], societes(['FCI/1126/2026-11-09 - x - 31,40 € - FCI.pdf']));
  assert.equal(l.length, 0);
});

test('compte FCI (relevés 2026) : prêt PGE, frais CA, La Mondiale/AXA du gérant, loyer à Franck, avances aux sociétés → sans facture', () => {
  const libs = ['Ech Prêt 00002241765 04/01/26 Capital', 'Cotis Offre Compte à composer Pro / Facture N', 'Prlv Offre Pro by CA - Essentiel / Facture N°',
    'Prlv La Mondiale Retraite Supplementa / La Mo', 'Prlv AXA France Vie SA / I0000922594553-CONTR', 'Virement Web chelli Sg / Lyr MselS.a.r.l. Fci',
    'Virement Vir Inst vers sleeping paris', 'Virement Web Freeriders apport en compte / ap', 'Virement Vir Inst vers chelli Sg'];
  const l = ventiler(libs.map((x, i) => d('FCI', `2026-03-${String(i + 1).padStart(2, '0')}`, 100 + i, x)), [], societes());
  assert.deepEqual(l.filter((x) => x.statut !== 'sans facture').map((x) => x.libelle), []);
  assert.match(l[5].raison, /loyer du bureau/);
});

test('carte perso : un mois déjà fait dans le tableur ne pose plus de question', () => {
  assert.equal(ventiler([d('Société Générale', '2026-09-14', 21.6, 'CARTE X6649 CLAUDE.AI SUBSCRIPTION')], [], societes()).length, 0);
});

test('note de novembre remboursée par FCI en décembre (montant exact ou libellé « NDF … ») ; montant différent = écart', () => {
  const resto = d('Société Générale', '2026-11-17', 31.4, 'CARTE X6649 LE SET GOURMAND PARIS');
  // V5 fin (07/12) : le nom de la facture cite le marchand du relevé (tiers exigé pour « justifié »)
  const j = ['FCI/1126/2026-11-17 - Repas Mirault Le Set Gourmand - 31,40 € - FCI.pdf'];
  const a = ventiler([resto, d('FCI', '2026-12-05', 31.4, 'Virement Vir Inst vers chelli Sg')], [], societes(j));
  assert.equal(noteDeFrais(a, 'FCI', '2026-11').etat, 'remboursée');
  const b = ventiler([resto, d('FCI', '2026-12-05', 30, 'Virement NDF FCI 2026-11 vers chelli Sg')], [], societes(j));
  const n = noteDeFrais(b, 'FCI', '2026-11');
  assert.equal(n.etat, 'remboursée avec un écart');
  assert.equal(n.rembourse.ecart, -1.4);
  assert.equal(noteDeFrais(ventiler([resto], [], societes(j)), 'FCI', '2026-11').etat, 'définitive');
});

test('mois déjà fait à la main dans le tableur (jusqu’à octobre 2026) : pas refait', () => {
  assert.equal(noteDeFrais([], 'FCI', '2026-10').etat, 'faite à la main (tableur)');
  assert.equal(noteDeFrais([], 'FCI', '2026-11').etat, 'rien');
});
