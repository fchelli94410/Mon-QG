// Audit du 20/11 : mode « On en est où ? » (public/lmnp-jeu.js), chargé dans une page simulée
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm';

// Page simulée : juste ce qu'utilise lmnp-jeu.js (un calque #jeu, ses boutons data-j, localStorage)
function charger() {
  const store = {};
  let btns = []; let cree = false;
  const ov = { id: 'jeu', className: '', _h: '', set innerHTML(h) { this._h = h; btns = [...h.matchAll(/data-j="(\w+)"/g)].map((m) => ({ dataset: { j: m[1] }, onclick: null, disabled: false, classList: { add() {}, remove() {} } })); },
    get innerHTML() { return this._h; }, querySelectorAll: (s) => (s === '[data-j]' ? btns : []), querySelector: () => null, appendChild() {} };
  const document = { body: { style: {}, appendChild() { cree = true; }, contains: () => false }, getElementById: () => (cree ? ov : null), createElement: () => ov,
    querySelector: () => null, querySelectorAll: (s) => (s === '.jeu-b' ? btns : []) };
  const ctx = { window: { matchMedia: () => ({ matches: true }) }, document, setTimeout, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/lmnp-jeu.js', import.meta.url), 'utf8'), ctx);
  const clic = async (j) => { await btns.find((b) => b.dataset.j === j).onclick(); };
  return { J: ctx.window.LMNPJeu, store, ov, clic };
}
const soc = { groupes: [{ id: 'banque', nom: 'Banque', docs: [{ id: 'releve', nom: 'Relevé', ou: 'Crédit Agricole Pro', cases: [{ periode: '2026-10', libelle: 'oct.', etat: 'manque' }] }], aClasser: [] }] };

test('« plus tard » sur la page FCI ne masque pas la même carte sur la page Chelsy (préfixe par société)', async () => {
  const { J, store, clic } = charger();
  J.ouvrir({ donnees: soc, an: 2026, nom: 'FCI', pref: 'fci|', decider: async () => {} }); // page /fci
  await clic('tard');
  const cles = Object.keys(JSON.parse(store.lmnp_tard));
  assert.equal(cles.join(' '), 'fci|doc|banque|releve|2026-10');
  assert.equal(J.cartes(soc, 'fci|').length, 0);
  assert.equal(J.cartes(soc, 'chelsy|').length, 1); // page /chelsy : la carte Chelsy reste
});

test('« C’est quel document ? » propose les documents de tous les groupes de la société', () => {
  const { J } = charger();
  const d = { groupes: [
    { id: 'banque', nom: 'Banque', docs: [{ id: 'releve', nom: 'Relevé', cases: [] }], aClasser: [{ id: 'F1abcd', nom: '2026-05 - truc.pdf', lien: 'x' }] },
    { id: 'comptes', nom: 'Comptes', docs: [{ id: 'bilan', nom: 'Bilan', cases: [] }], aClasser: [] }] };
  const c = J.cartes(d).find((x) => x.type === 'fichier');
  assert.equal(c.options.map((o) => o.v).join(' '), 'banque|releve comptes|bilan');
  // LMNP (biens) : inchangé, documents du bien seulement
  const l = J.cartes({ biens: [{ id: 'lehavre', nom: 'Le Havre', docs: [{ id: 'elec', nom: 'EDF', cases: [] }], aClasser: [{ id: 'F2abcd', nom: 'x.pdf' }] }, { id: 'arles', nom: 'Arles', docs: [{ id: 'eau', nom: 'Eau', cases: [] }] }] });
  assert.equal(l[0].options.map((o) => o.v).join(' '), 'lehavre|elec');
});

test('un outil illisible : pas de « Tu es à jour ! Rien ne manque »', () => {
  const { J, ov } = charger();
  J.ouvrirTout({ sources: [], an: 2026, recharger() {}, erreurs: ['FCI'] });
  assert.doesNotMatch(ov.innerHTML, /Tu es à jour|Rien ne manque/);
  assert.match(ov.innerHTML, /pas pu lire : FCI/);
  J.ouvrirTout({ sources: [], an: 2026, recharger() {} });
  assert.match(ov.innerHTML, /Aucune carte pour le moment/); // 23/12 : l'écran ne voit pas tout, il ne dit plus « à jour »
  assert.doesNotMatch(ov.innerHTML, /à jour|Rien ne manque/);
});

test('compteur : un par document manquant, hors déposés (comme les cartes du jeu)', () => {
  const { J } = charger();
  const d = { groupes: [{ id: 'banque', nom: 'Banque', aClasser: [], docs: [
    { id: 'releve', nom: 'Relevé', cases: [{ periode: '2026-09', etat: 'manque' }, { periode: '2026-10', etat: 'manque' }] },
    { id: 'frais', nom: 'Frais', cases: [{ periode: '2026-10', etat: 'manque', depose: '2026-11-19' }] },
    { id: 'dat', nom: 'DAT', cases: [{ periode: '2026', etat: 'ok' }] }] }] };
  assert.equal(J.compter(d), 1);
  assert.equal(J.cartes(d).filter((c) => c.type === 'doc').length, 1);
  assert.equal(J.compter({ erreur: 'x' }), 0);
});
