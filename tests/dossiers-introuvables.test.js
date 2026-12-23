// Lot C3-2-a0 : un dossier OneDrive introuvable (404) n'est jamais pris pour un dossier vide. Faux OneDrive, noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enfants, lireDossier, listerReleves, SUIVIS } from '../api/_compta_journal.js';
import { INTERMEDIAIRES, listerPieces, choisirFec } from '../api/_compta_intermediaires.js';
import { rangerReleves } from '../api/_compta_faits_releves.js';
import { ligneDossiers } from '../compta/preuves/dossiers.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const rep = (/** @type {any} */ corps, status = 200) => new Response(typeof corps === 'string' ? corps : JSON.stringify(corps), { status });
const plein = (/** @type {string[]} */ ...noms) => rep({ value: noms.map((name) => ({ id: name, name, file: {} })) });
/** faux OneDrive : dossier demandé → réponse ; rend le résultat et les dossiers demandés @param {(d: string) => Response} reponse @param {() => Promise<any>} f */
async function avec(reponse, f) {
  const vrai = globalThis.fetch; /** @type {string[]} */ const vus = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => {
    const m = /root:\/(.*?):\/children/.exec(decodeURIComponent(String(u))); const d = m ? m[1] : String(u);
    vus.push(d); return reponse(d);
  });
  try { return { r: await f(), vus }; } finally { globalThis.fetch = vrai; }
}
const compte = (/** @type {any} */ l, /** @type {string} */ id) => l.comptes.find((/** @type {any} */ x) => x.id === id);
const source = (/** @type {any} */ l, /** @type {string} */ id) => l.sources.find((/** @type {any} */ x) => x.id === id);

test('lireDossier : introuvable, vide et plein sont trois réponses différentes ; enfants garde ses listes', async () => {
  assert.deepEqual((await avec(() => rep({}, 404), () => lireDossier('j', 'a'))).r, { trouve: false, fichiers: [] });
  assert.deepEqual((await avec(() => plein(), () => lireDossier('j', 'a'))).r, { trouve: true, fichiers: [] });
  assert.deepEqual((await avec(() => plein('x.pdf'), () => lireDossier('j', 'a'))).r, { trouve: true, fichiers: [{ nom: 'x.pdf', id: 'x.pdf' }] });
  const melange = () => rep({ value: [{ id: 's', name: 'sous-dossier', folder: {} }, { id: 'x', name: 'x.pdf', file: {} }] });
  assert.deepEqual((await avec(melange, () => lireDossier('j', 'a'))).r.fichiers.map((/** @type {any} */ x) => x.nom), ['x.pdf'], 'un sous-dossier n\'est pas un fichier');
  assert.deepEqual((await avec(() => rep({}, 404), () => enfants('j', 'a'))).r, []);
  assert.deepEqual((await avec(() => plein('x.pdf'), () => enfants('j', 'a'))).r, [{ nom: 'x.pdf', id: 'x.pdf' }]);
});

test('réponse anormale ou refus : erreur, jamais « vide » ni « introuvable », sans nom de fichier', async () => {
  for (const s of [429, 500, 503]) await assert.rejects(avec(() => rep({}, s), () => lireDossier('j', 'a')), new RegExp(`OneDrive ${s}`));
  for (const c of [{}, { value: null }, 'null']) await assert.rejects(avec(() => rep(c), () => lireDossier('j', 'a')), /réponse illisible/);
  await assert.rejects(avec(() => rep('{"value":[{"name":"Secret.pdf"'), () => lireDossier('j', 'a')), (/** @type {Error} */ e) => /réponse illisible/.test(e.message) && !/Secret/.test(e.message));
  await assert.rejects(avec(() => { throw new TypeError('fetch failed'); }, () => lireDossier('j', 'a')), /fetch failed/);
  // page suivante perdue : jamais une liste coupée rendue comme entière
  const page = (/** @type {string} */ d) => d === 'a' ? rep({ value: [{ id: '1', name: 'x.pdf', file: {} }], '@odata.nextLink': 'https://graph.exemple/suite' }) : rep({}, 404);
  await assert.rejects(avec(page, () => lireDossier('j', 'a')), /OneDrive 404/);
  const deux = (/** @type {string} */ d) => d === 'a' ? page(d) : plein('y.pdf');
  assert.deepEqual((await avec(deux, () => enfants('j', 'a'))).r.map((/** @type {any} */ x) => x.nom), ['x.pdf', 'y.pdf']);
  // autre usage de enfants (FEC) : même erreur, jamais « absent »
  await assert.rejects(avec(() => rep({}), () => choisirFec('j', 2025)), /réponse illisible/);
});

test('op=releves : chaque dossier introuvable est dit, les autres restent listés, aucun appel de plus', async () => {
  for (const entite of ['LMNP', 'FCI', 'CHELSY']) {
    const suivis = SUIVIS.comptes.filter((c) => c.entites.includes(entite)); if (!suivis.length) continue;
    const appels = suivis.reduce((n, c) => n + (c.annees === false ? 1 : 2), 0);
    const tous = (/** @type {string[]} */ mots, /** @type {any} */ c) => c.annees === false ? (mots.length ? ['dossier'] : []) : mots;
    for (const [reponse, mots] of /** @type {[(d: string) => Response, string[]][]} */ ([[() => plein(), []], [() => plein('autre nom.txt'), []], [() => rep({}, 404), ['annee', 'suivante']]])) {
      const { r, vus } = await avec(reponse, () => listerReleves('j', 2025, entite));
      assert.equal(vus.length, appels, `${entite} : même nombre d'appels`);
      for (const c of suivis) { const x = compte(r, c.id); assert.deepEqual(x.introuvables, tous(mots, c), c.id); assert.deepEqual([x.annee, x.suivante], [[], []]); }
    }
  }
  const n26 = '2026-10-31', c = /** @type {any} */ (SUIVIS.comptes.find((x) => x.id === 'n26-courant'));
  const nom = `${n26} - Releve N26 compte ${/** @type {any} */ (/(\d{4})\\\.pdf\$$/.exec(c.motif))[1]}.pdf`;
  const un = await avec((d) => d.endsWith('/2027') ? rep({}, 404) : plein(nom), () => listerReleves('j', 2026));
  assert.deepEqual(compte(un.r, 'n26-courant').introuvables, ['suivante']);
  assert.deepEqual(compte(un.r, 'n26-courant').annee, [{ nom, id: nom }]);
  const autre = await avec((d) => d.endsWith('/2026') ? rep({}, 404) : plein(), () => listerReleves('j', 2026));
  assert.deepEqual(compte(autre.r, 'n26-courant').introuvables, ['annee']);
});

test('op=pieces : année, année précédente, et année suivante d\'un export cumulé', async () => {
  const src = INTERMEDIAIRES.sources.filter((/** @type {any} */ s) => s.dossier && s.motif);
  const cas = (/** @type {string} */ aa) => avec((d) => d.includes(`/LMNP${aa}/`) ? rep({}, 404) : plein(), () => listerPieces('j', 2025));
  for (const [aa, simple, exporte] of /** @type {[string, string[], string[]][]} */ ([['25', ['annee'], ['annee']], ['24', ['precedente'], []], ['26', [], ['suivante']], ['99', [], []]])) {
    const { r, vus } = await cas(aa);
    assert.equal(vus.length, 2 * src.length, 'même nombre d\'appels');
    for (const s of src) assert.deepEqual(source(r, s.id).introuvables, s.export ? exporte : simple, `${s.id} LMNP${aa}`);
  }
  // export cumulé : même fichier choisi (le plus récent) quand l'autre dossier manque
  const e = /** @type {any} */ (src.find((/** @type {any} */ x) => x.export));
  const bon = ['2025-12-31', '2026-02-01'].map((j) => `Airbnb - Montant payé - toutes dates (export ${j}).csv`);
  assert.ok(bon.every((n) => new RegExp(e.motif).test(n)), 'noms d\'export au motif suivi');
  for (const [aa, mot] of [['25', 'annee'], ['26', 'suivante']]) {
    const { r } = await avec((d) => d.includes(`/LMNP${aa}/`) ? rep({}, 404) : plein(...bon), () => listerPieces('j', 2025));
    assert.deepEqual([source(r, e.id).annee.map((/** @type {any} */ x) => x.nom), source(r, e.id).introuvables], [bon.slice(-1), [mot]]);
  }
  const rien = await avec(() => rep({}, 404), () => listerPieces('j', 2025));
  for (const s of src) assert.deepEqual(source(rien.r, s.id), { id: s.id, annee: [], precedente: [], introuvables: s.export ? ['annee', 'suivante'] : ['annee', 'precedente'] });
});

test('ranger les relevés en faits : le champ nouveau n\'entre pas en base', async () => {
  const jeu = async (/** @type {any} */ plus) => {
    /** @type {any[]} */ const ecrits = [];
    const faits = /** @type {any} */ ({ lire: async () => new Map(), jeuActif: async () => null, ranger: async (/** @type {any} */ x) => { ecrits.push(x); return { ecrites: 0 }; } });
    const e = { compte: 'c', id: 'i', nom: 'n', empreinte: 'a'.repeat(64) };
    const r = await rangerReleves('j', 2025, { releves: [e] }, { faits, comptes: [{ id: 'c', banque: 'LCL' }], lister: /** @type {any} */ (async () => ({ ok: true, comptes: [{ id: 'c', annee: [{ id: 'i', nom: 'n' }], suivante: [], ...plus }] })) });
    return { ...r, ms: 0, ecrits };
  };
  const sans = await jeu({}); assert.equal(sans.ok, true);
  assert.deepEqual(await jeu({ introuvables: ['suivante'] }), sans);
  for (const f of ['_compta_faits_releves', '_compta_faits_gerants', '_compta_faits_factures', '_compta_faits_plateformes']) assert.doesNotMatch(lire(`api/${f}.js`), /[a-z0-9]\.introuvables/, f);
});

test('ligne des robots : trouvés, introuvables, non vérifiés ; jamais comptée', () => {
  assert.equal(ligneDossiers([{ id: 'c1', introuvables: [] }]), 'dossiers OneDrive : tous trouvés');
  assert.equal(ligneDossiers([{ id: 'c1', introuvables: ['annee', 'suivante'] }, { id: 'c2', introuvables: [] }, { id: 'c3', introuvables: ['precedente'] }, { id: 'c4', introuvables: ['dossier'] }]),
    'dossiers OneDrive introuvables : c1 (année, année suivante), c3 (année précédente), c4 (dossier unique)');
  for (const l of [undefined, [], [{ id: 'c1' }], [{ id: 'c1', introuvables: [] }, { id: 'c2' }], [{ id: 'c1', introuvables: ['autre'] }]]) assert.equal(ligneDossiers(/** @type {any} */ (l)), 'dossiers OneDrive : non vérifiés');
  assert.match(lire('compta/preuves/charger.mjs'), /^  console\.log\(ligneDossiers\(liste\.comptes\)\);/m);
  assert.match(lire('compta/preuves/intermediaires.mjs'), /^  console\.log\(ligneDossiers\(pieces\.sources\)\);/m);
});
