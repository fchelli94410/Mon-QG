// Lot ecran-tu-es-a-jour (23/12/2026) : la fin des cartes (« On en est où ? ») dit seulement ce que cet écran sait : plus de carte,
// combien ont eu une réponse, ce qui n'a pas pu être lu. Jamais « à jour ». Vrai script, données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

/** Ouvre le vrai script ; clic(action) appuie sur un bouton de la carte et attend la suite. @param {Record<string, string>} [memoire] */
function charger(memoire = {}) {
  /** @type {any[]} */ let boutons = [];
  const ov = { _h: '', style: {}, className: '', get innerHTML() { return this._h; }, set innerHTML(h) { this._h = h; boutons = [...h.matchAll(/data-j="(\w+)"/g)].map((m) => ({ dataset: { j: m[1] }, classList: { add() {}, remove() {} } })); },
    querySelector: () => null, querySelectorAll: () => boutons, appendChild() {} };
  const document = { body: { style: {}, appendChild() {} }, getElementById: () => ov, createElement: () => ({ remove() {} }), querySelector: () => null, querySelectorAll: () => [] };
  const ctx = /** @type {any} */ ({ window: { matchMedia: () => ({ matches: true }) }, setTimeout: () => 0, document, localStorage: { getItem: (/** @type {string} */ k) => memoire[k] || null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { memoire[k] = v; } },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }) });
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../public/lmnp-jeu.js', import.meta.url), 'utf8'), ctx);
  const clic = async (/** @type {string} */ j) => { const b = boutons.find((x) => x.dataset.j === j); assert.ok(b, `bouton ${j}`); b.onclick(); await new Promise((r) => setImmediate(r)); };
  return { J: ctx.window.LMNPJeu, clic, texte: () => ov.innerHTML.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim() };
}
const cases = (/** @type {string} */ etat, n = 1, plus = {}) => Array.from({ length: n }, (_, i) => ({ id: `d${i}`, nom: `Document ${i}`, ou: 'Site', cases: [{ periode: '2031', libelle: '2031', etat, ...plus }] }));
const outil = (/** @type {any[]} */ docs, plus = {}) => ({ an: 2031, groupes: [{ id: 'g', nom: 'Groupe', docs }], attendus: [], ...plus });
const FAUX = /à jour|Rien ne manque|sont là|réglée|(^|\D)0 carte|undefined|NaN/;
/** Ouvre un seul écran, puis « Mes comptes ». */
const MODES = /** @type {[string, (J: any, d: any) => void][]} */ ([
  ['un écran', (J, d) => J.ouvrir({ donnees: d, an: 2031, nom: 'FCI', pref: 'fci|' })],
  ['Mes comptes', (J, d) => J.ouvrirTout({ sources: [{ donnees: d, ent: 'fci', nom: 'FCI' }], an: 2031 })]
]);

for (const [mode, ouvrir] of MODES) {
  test(`${mode} : aucune carte = rien d’affirmé, quel que soit ce qui reste ailleurs`, () => {
    const tard = charger(), cle = tard.J.cartes(outil(cases('manque')), 'fci|')[0].cle;
    const cas = /** @type {[any, any][]} */ ([[outil(cases('ok')), {}], [outil(cases('manque')), { lmnp_tard: JSON.stringify({ [cle]: '2099-01-01' }) }], [outil(cases('manque', 1, { depose: '2031-05-01' })), {}],
      [outil(cases('a_verifier')), {}], [outil(cases('a_reverifier')), {}], [outil(cases('ok'), { banque: { aJustifier: [{ montant: 1 }] } }), {}]]);
    for (const [d, memoire] of cas) {
      const e = charger(memoire); ouvrir(e.J, d);
      assert.match(e.texte(), /Aucune carte pour le moment Je n'ai pas de carte à te montrer\. Ce n'est pas un contrôle complet : le détail est sur ton écran\./);
      assert.doesNotMatch(e.texte(), FAUX);
    }
  });
  test(`${mode} : toutes les cartes ont une réponse = leur nombre, même pour un document seulement déposé`, async () => {
    const e = charger(); ouvrir(e.J, outil(cases('manque', 3)));
    await e.clic('depose'); await e.clic('sansobjet'); await e.clic('introuvable');
    assert.match(e.texte(), /Bravo ! Tu as répondu à 3 cartes\. Retour/); assert.doesNotMatch(e.texte(), FAUX);
    const un = charger(); ouvrir(un.J, outil(cases('manque'))); await un.clic('depose');
    assert.match(un.texte(), /Tu as répondu à 1 carte\. Retour/);
  });
  test(`${mode} : réponses et cartes remises à plus tard`, async () => {
    const e = charger(); ouvrir(e.J, outil(cases('manque', 3)));
    await e.clic('depose'); await e.clic('sansobjet'); await e.clic('tard');
    assert.match(e.texte(), /Bravo ! Tu as répondu à 2 cartes, 1 remise à plus tard : je te la redemande dans 2 jours\./); assert.doesNotMatch(e.texte(), FAUX);
  });
  test(`${mode} : tout remis à plus tard = « C’est noté »`, async () => {
    const e = charger(); ouvrir(e.J, outil(cases('manque', 2))); await e.clic('tard'); await e.clic('tard');
    assert.match(e.texte(), /C'est noté 2 cartes remises à plus tard : je te les redemande dans 2 jours\./); assert.doesNotMatch(e.texte(), /Bravo/); assert.doesNotMatch(e.texte(), FAUX);
  });
}
test('un seul écran, lecture incomplète : « Pas tout vérifié », avec son nom', () => {
  for (const p of [{ erreursLecture: ['Dossier'] }, { sourcesNonLues: ['x'] }, { fiable: false }, { verifPartout: { erreur: 'x' } }, { groupes: null }]) {
    const e = charger(); e.J.ouvrir({ donnees: outil(cases('ok'), p), an: 2031, nom: 'FCI' });
    assert.match(e.texte(), /Pas tout vérifié Je n'ai pas pu lire : FCI/, JSON.stringify(p)); assert.doesNotMatch(e.texte(), FAUX);
  }
});
test('lecture incomplète après des réponses, ou tout remis à plus tard', async () => {
  const d = outil(cases('manque', 2), { erreursLecture: ['Dossier'] });
  const e = charger(); e.J.ouvrir({ donnees: d, an: 2031, nom: 'FCI' }); await e.clic('depose'); await e.clic('tard');
  assert.match(e.texte(), /Bravo ! Tu as répondu à 1 carte, 1 remise à plus tard : je te la redemande dans 2 jours\. Je n'ai pas pu lire : FCI/);
  const t = charger(); t.J.ouvrirTout({ sources: [{ donnees: d, ent: 'fci', nom: 'FCI' }], an: 2031, erreurs: ['FCI', 'Perso'] }); await t.clic('tard'); await t.clic('tard');
  assert.match(t.texte(), /C'est noté 2 cartes remises à plus tard : je te les redemande dans 2 jours\. Je n'ai pas pu lire : FCI, Perso/); assert.doesNotMatch(t.texte(), /Bravo/); assert.doesNotMatch(t.texte(), FAUX);
});
test('« À récupérer » : document à revérifier = dit, jamais « Tout est là » ni « Rien à récupérer »', () => {
  const { J } = charger();
  assert.equal(J.phraseVide(outil(cases('a_reverifier'))), 'Il reste 1 document à revérifier.');
  assert.equal(J.phraseVide(outil([...cases('a_reverifier', 2), ...cases('a_verifier')])), 'Il reste 2 documents à revérifier, 1 document à vérifier.');
  assert.equal(J.phraseVide(outil(cases('ok'))), 'Tout est là. Rien à récupérer pour le moment.');
  assert.match(J.phraseVide(outil(cases('a_verifier'))), /^Rien à récupérer pour le moment, mais 1 document à vérifier\.$/);
});
