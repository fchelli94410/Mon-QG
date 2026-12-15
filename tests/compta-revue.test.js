// D205 (points 3 et 6) : revue unique, lignes sans papier groupées par payeur ou fournisseur (valeurs fictives).
import test from 'node:test';
import assert from 'node:assert/strict';
await import('../public/compta-ui.js');
await import('../public/compta-revue.js');
await import('../public/compta-papiers.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;
const texte = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const SOC = { annee: 2031, total: { ok: 1 }, banque: { moisManquants: [], aJustifier: [
  { cle: 'banque|512001|2031-01-05|46.14', compte: '512001', date: '2031-01-05', montant: 46.14, libelle: 'Prlv AXA France Vie SA / I000092 CONTRAT0001', sens: 'debit' },
  { cle: 'banque|512001|2031-02-05|46.14', compte: '512001', date: '2031-02-05', montant: 46.14, libelle: 'Prlv AXA France Vie SA / I000093', sens: 'debit' },
  { cle: 'banque|512001|2031-03-10|9.99', compte: '512001', date: '2031-03-10', montant: 9.99, libelle: 'Carte X1234 Free Mobile 10/03', sens: 'debit' }],
  entrees: { questions: [{ cle: 'banque|512001|2031-05-07|12000.00|c', compte: '512001', date: '2031-05-07', montant: 12000, libelle: 'Vir Les Freeriders / Rembcc Fci' }] } } };

test('D205 : lignes groupées par payeur ou fournisseur, libellé exact gardé, totaux justes', () => {
  const L = V.papiersListes({ id: 'fci' }, SOC);
  const G = V.revueGroupes({ id: 'fci' }, SOC, L.depenses.liste);
  assert.equal(G.length, 3);
  assert.equal(G[0].lignes.length, 2); assert.equal(G[0].total, 92.28); assert.equal(G[0].sens, 'debit');
  assert.ok(G.every((g) => g.lignes.every((l) => l.libelle)));
  const e = G.find((g) => g.sens === 'entree'); assert.equal(e.total, 12000);
  assert.ok(e.lignes.every((l) => !l.decidable), 'entrées : aucune réponse envoyée depuis cet écran (lot suivant)');
});

test('D205 : boutons du groupe = clés des lignes, valeurs existantes ; « Je ne sais pas » n\'envoie rien', () => {
  const L = V.papiersListes({ id: 'fci' }, SOC);
  const h = V.revue({ id: 'fci' }, SOC, ui, L.depenses.liste);
  assert.match(h, /data-rev-dec="perso"[^>]*data-rev-cles="banque\|512001\|2031-01-05\|46\.14\nbanque\|512001\|2031-02-05\|46\.14"/);
  assert.match(h, /data-rev-dec="sansfacture"/);
  assert.ok(V.papiersDecisions.perso && V.papiersDecisions.sansfacture);
  assert.match(texte(h), /Écrit par la banque : « Prlv AXA France Vie SA \/ I000092 CONTRAT0001 »/);
  assert.match(texte(h), /4 lignes sans papier en 3 groupes/);
  assert.ok(!/data-rev-nsp="1"[^>]*data-rev-cles/.test(h));
});

test('D205 : location meublée = « Perso » seulement (pas de « Pas besoin de facture » ici, comme la liste existante)', () => {
  const D = { annee: 2031, banque: { aJustifierListe: [{ cle: 'Banque A|2031-01-08|15,88', date: '2031-01-08', montant: 15.88, libelle: 'Cb Leroy Merlin 08/01', compte: 'Banque A' }] } };
  const h = V.revue({ id: 'lmnp' }, D, ui, V.papiersListes({ id: 'lmnp' }, D).depenses.liste);
  assert.match(h, /data-rev-dec="perso"/); assert.ok(!/sansfacture/.test(h));
});

test('D205 : l\'onglet Papiers propose la revue et la liste s\'ouvre par la même mécanique', () => {
  const h = V.papiers({ id: 'fci' }, SOC, ui);
  assert.match(h, /data-pap="revue"/); assert.match(h, /data-pap-liste="revue"/);
  assert.match(texte(h), /Revue unique : 4 lignes sans papier en 3 groupes/);
});

test('D205 (relecture) : libellé sans nom de tiers lisible = une ligne par groupe, jamais deux fournisseurs mêlés', () => {
  const D = { annee: 2031, banque: { aJustifier: [
    { cle: 'banque|512001|2031-01-05|10.00', compte: '512001', date: '2031-01-05', montant: 10, libelle: 'CB 1234', sens: 'debit' },
    { cle: 'banque|512001|2031-01-06|20.00', compte: '512001', date: '2031-01-06', montant: 20, libelle: 'PRLV SEPA 12/03', sens: 'debit' }] } };
  const G = V.revueGroupes({ id: 'fci' }, D, V.papiersListes({ id: 'fci' }, D).depenses.liste);
  assert.equal(G.length, 2); assert.ok(G.every((g) => g.lignes.length === 1 && g.nom !== 'libellé non lu'));
});
