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
  assert.ok(e.lignes.every((l) => l.decidable), 'D208 : entrée avec clé et libellé = réponse possible depuis cet écran');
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

test('D208 : entrée d\'argent répondue à l\'écran : bouton « Remboursement d\'un achat » avec la clé et le libellé exact', () => {
  const h = V.revue({ id: 'fci' }, SOC, ui, V.papiersListes({ id: 'fci' }, SOC).depenses.liste);
  const m = /data-rev-dec="erembourse"[^>]*data-rev-cles="([^"]*)" data-rev-libs="([^"]*)"/.exec(h);
  assert.ok(m); assert.equal(m[1], 'banque|512001|2031-05-07|12000.00|c');
  assert.deepEqual(JSON.parse(m[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&')), { 'banque|512001|2031-05-07|12000.00|c': 'Vir Les Freeriders / Rembcc Fci' });
  assert.ok(!/data-rev-dec="eperso"/.test(h), 'sociétés : pas de « Perso » sur une entrée');
});

test('D208 : entrée sans libellé lu = pas de bouton (le serveur exige le libellé), dite à Claude', () => {
  const D = { annee: 2031, banque: { aJustifierListe: [], entrees: { questions: [{ cle: 'banque|Banque A|2031-02-01|50.00|c', date: '2031-02-01', montant: 50, libelle: '' }, { cle: 'banque|Banque A|2031-02-02|60.00|c', date: '2031-02-02', montant: 60, libelle: 'Vir Dupont' }] } } };
  const h = V.revue({ id: 'lmnp' }, D, ui, []);
  assert.match(h, /data-rev-dec="eperso"[^>]*data-rev-cles="banque\|Banque A\|2031-02-02\|60\.00\|c"/);
  assert.match(texte(h), /1 entrée\(s\) à dire à Claude/);
});

test('D208 : le lot des sociétés vérifie les entrées avec leur libellé (sans libellé = rien écrit)', async () => {
  const { verifierLotGestion } = await import('../api/_porte.js');
  const sans = await verifierLotGestion('fci', 2031, ['banque|512001|2031-05-07|12000.00|c'], 'remboursement d’un achat (pas une recette)', { lire: async () => ({}), lireEtat: async () => null });
  assert.match(sans.erreur, /illisible/);
});

test('D212 : liste des papiers introuvables d\'une année close (déjà tranchés + à clore), ouverte d\'un clic', () => {
  const d = { deja_tranche_ne_pas_redemander: [{ bien: 'Bien A', document: 'Facture box', periode: '2031-01', libelle: 'janv.' }],
    a_clore_par_claude_sans_rien_demander: [{ bien: 'Relevés', document: 'Justificatifs des dépenses', periode: '2031-02', libelle: 'févr. (3)', debits: [{}, {}, {}], ou: 'factures' }] };
  const h = V.introuvablesListe(d, ui);
  assert.match(texte(h), /Voir les 2 papiers introuvables/);
  assert.match(texte(h), /Facture box Bien A · janv\. 2031/);
  assert.match(texte(h), /févr\. 2031 · 3 paiements sans facture · à chercher : factures/);
  assert.equal(V.introuvablesListe({}, ui), '');
});
