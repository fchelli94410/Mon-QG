// D168 (14/12/2026, point 10 de LISTE-100) : le contrôle de nuit « chaque facture rangée a son paiement » est gardé
// (api/_rien_en_trop.js › bilanRienEnTrop) puis montré dans /compta › Papiers (public/compta-papiers.js). Valeurs fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bilanRienEnTrop, CLE_BILAN } from '../api/_rien_en_trop.js';
import { rienEnTropDe } from '../api/_compta_etat.js';

await import('../public/compta-ui.js');
await import('../public/compta-papiers.js');
const ui = globalThis.ComptaUI, papiers = globalThis.ComptaVues.papiers;
const texte = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const V = [
  { id: 'a', nom: '2031-03-02 - Fourn A - Facture - 12,00 EUR - Bien A.pdf', dest: 'LMNP', au: '2031-03-02', montant: 12, statut: 'sans paiement' },
  { id: 'b', nom: 'b.pdf', dest: 'LMNP', au: '2031-02-01', montant: 30, statut: 'débit' },
  { id: 'c', nom: 'c.pdf', dest: 'SOC', au: '2031-04-01', montant: null, statut: 'sans montant' },
  { id: 'd', nom: 'd.pdf', dest: 'LMNP', au: '2031-11-30', montant: 5, statut: 'récente' }
];

test('D168 : bilan par destination, factures à voir listées (les payées et récentes seulement comptées)', () => {
  const b = bilanRienEnTrop(V, '2031-12-01T03:00:00Z');
  assert.deepEqual(b.par.LMNP.compte, { 'sans paiement': 1, 'débit': 1, 'récente': 1 });
  assert.deepEqual(b.par.LMNP.a_voir.map((x) => x.id), ['a']);
  assert.deepEqual(b.par.SOC.a_voir.map((x) => x.statut), ['sans montant']);
  assert.equal(CLE_BILAN(2031), 'rien-en-trop:bilan:2031');
});

test('D168 : lecture pour l’écran : entité → destination, absent dit, perso sans contrôle', async () => {
  const b = bilanRienEnTrop(V, '2031-12-01T03:00:00Z');
  const lire = async (k) => (k === 'rien-en-trop:bilan:2031' ? b : null);
  const ST = [{ id: 'soc', court: 'SOC' }];
  assert.equal((await rienEnTropDe('lmnp', 2031, ST, { etatLire: lire })).a_voir.length, 1);
  assert.equal((await rienEnTropDe('soc', 2031, ST, { etatLire: lire })).a_voir[0].id, 'c');
  assert.deepEqual(await rienEnTropDe('lmnp', 2030, ST, { etatLire: lire }), { absent: true });
  assert.equal(await rienEnTropDe('perso', 2031, ST, { etatLire: lire }), null);
});

test('D168 : onglet Papiers montre les factures sans paiement trouvé, la date du contrôle, et « à vérifier » sans contrôle', () => {
  const b = bilanRienEnTrop(V, '2031-12-01T03:00:00Z');
  const h = texte(papiers({ id: 'lmnp' }, { annee: 2031, total: {}, manquants: [], banque: {}, rien_en_trop: { le: b.le, ...b.par.LMNP } }, ui));
  assert.match(h, /Factures sans paiement trouvé 1/);
  assert.match(h, /contrôle du 01\/12 : 3 factures rangées, 1 réglée \(paiement trouvé ou décision\), 1 récente/);
  assert.match(h, /aucun paiement trouvé/);
  assert.match(h, /12,00 €/);
  const h2 = texte(papiers({ id: 'lmnp' }, { annee: 2031, total: {}, manquants: [], banque: {}, rien_en_trop: { absent: true } }, ui));
  assert.match(h2, /chaque facture a son paiement » : à vérifier/);
  const h3 = texte(papiers({ id: 'perso' }, { annee: 2031, total: {}, manquants: [], banque: {}, rien_en_trop: null }, ui));
  assert.doesNotMatch(h3, /sans paiement trouvé/);
});

test('D168 (relecture) : PayPal non lu = « à vérifier » ; relevés pas pointés = dit ; aucune facture = pas de vert', async () => {
  const b = bilanRienEnTrop(V, '2031-12-01T03:00:00Z', ['PayPal : relevé absent']);
  const lire = async () => b;
  const r = await rienEnTropDe('lmnp', 2031, [], { etatLire: lire });
  assert.deepEqual(r.reserves, ['PayPal : relevé absent']);
  const h = texte(papiers({ id: 'lmnp' }, { annee: 2031, total: {}, manquants: [], banque: {}, rien_en_trop: r }, ui));
  assert.match(h, /sans paiement trouvé : à vérifier/);
  assert.match(h, /non lu : PayPal : relevé absent/);
  const m = await rienEnTropDe('lmnp', 2031, [], { etatLire: async () => ({ le: '2031-12-01T03:00:00Z', manque: 'relevés 2031 pas encore pointés' }) });
  assert.match(texte(papiers({ id: 'lmnp' }, { annee: 2031, total: {}, manquants: [], banque: {}, rien_en_trop: m }, ui)), /relevés 2031 pas encore pointés/);
  const vide = texte(papiers({ id: 'lmnp' }, { annee: 2031, total: {}, manquants: [], banque: {}, rien_en_trop: { le: '2031-12-01T03:00:00Z', compte: {}, a_voir: [] } }, ui));
  assert.match(vide, /Aucune facture rangée cette année/);
});

test('D168 (prod 14/12) : liste bornée à 60, nombre vrai affiché', async () => {
  const many = Array.from({ length: 70 }, (_, i) => ({ id: 'x' + i, nom: `f${i}.pdf`, dest: 'SOC', au: `2031-01-${String((i % 28) + 1).padStart(2, '0')}`, montant: 1, statut: 'sans paiement' }));
  const b = bilanRienEnTrop(many, '2031-12-01T03:00:00Z');
  assert.equal(b.par.SOC.a_voir.length, 60);
  const r = await rienEnTropDe('soc', 2031, [{ id: 'soc', court: 'SOC' }], { etatLire: async () => b });
  assert.equal(r.n_a_voir, 70);
  const h = texte(papiers({ id: 'soc' }, { annee: 2031, total: {}, manquants: [], banque: {}, rien_en_trop: r }, ui));
  assert.match(h, /Factures sans paiement trouvé 70/);
  assert.match(h, /les 60 plus récentes sur 70/);
});
