// Page /compta (D47, 09/12/2026) : cadre de la page et op compta-etat (lecture seule, connexion exigée).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta.js');

test('compta.js : cadre, entités et onglets sans rien écrit en dur', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../public/compta.js', import.meta.url), 'utf8');
  assert.ok(!/\b20\d\d\b/.test(src.replace(/\/\/.*$/gm, '')), 'aucune année écrite dans le code');
  const ui = globalThis.ComptaUI;
  assert.equal(typeof ui.esc, 'function');
  assert.equal(ui.esc('<b>'), '&lt;b&gt;');
});

test('op compta-etat : connexion exigée, entité inconnue et année illisible refusées, liste lue dans les réglages', async () => {
  const { opComptaEtat } = await import('../api/_compta_etat.js');
  const appel = async (url, connecte = true) => {
    let r = null;
    const send = (_res, status, corps) => { r = { status, corps }; };
    const guard = () => { if (!connecte) r = { status: 401 }; return connecte; };
    await opComptaEtat({ url }, {}, { send, guard });
    return r;
  };
  assert.equal((await appel('/api/home?op=compta-etat&s=liste', false)).status, 401);
  const l = await appel('/api/home?op=compta-etat&s=liste');
  assert.equal(l.status, 200);
  assert.equal(l.corps.entites[0].id, 'lmnp');
  assert.equal(l.corps.entites.at(-1).id, 'perso');
  const { IDS_SOCIETES } = await import('../api/_config.js');
  assert.deepEqual(l.corps.entites.slice(1, -1).map((e) => e.id), IDS_SOCIETES);
  assert.equal((await appel('/api/home?op=compta-etat&s=inconnue')).status, 400);
  assert.equal((await appel('/api/home?op=compta-etat&s=lmnp&an=abc')).status, 400);
});

test('lignes : le chevron ›, seulement quand la ligne mène quelque part', () => {
  const ui = globalThis.ComptaUI;
  assert.match(ui.row('#fff', '#000', 'doc', 'A', 'b', ' data-onglet="1"'), /M9 6l6 6-6 6/);
  assert.doesNotMatch(ui.row('#fff', '#000', 'doc', 'A', 'b'), /M9 6l6 6-6 6/);
  assert.doesNotMatch(ui.H('Titre', '3'), /<a\b/, 'un en-tête de section n’a pas l’air d’un lien');
});

test('ouverture rapide (D52, D102) : copie gardée sans bandeau pendant la mise à jour ; date dite seulement si elle échoue', () => {
  const page = globalThis.ComptaPage;
  const ents = [{ id: 'a', nom: 'Entité A' }];
  const h = page(ents, 'a', 0, { copie: '2026-12-09T11:01:00Z', _enCours: true, banque: {} }, 2026, false);
  assert.doesNotMatch(h, /Chiffres de la lecture|mise à jour en cours/); // D102 (correction 6)
  const h2 = page(ents, 'a', 0, { copie: '2026-12-09T11:01:00Z', _echec: '<b>' }, 2026, false);
  assert.match(h2, /Chiffres de la lecture du 09\/12 à 12:01 · mise à jour impossible : &lt;b&gt;/);
  assert.doesNotMatch(page(ents, 'a', 0, { banque: {} }, 2026, false), /Chiffres de la lecture/, 'lecture en direct : pas de bandeau');
});

test('op compta-etat copie=1 : répond tout de suite, sans lire OneDrive, même sans copie gardée', async () => {
  const { opComptaEtat } = await import('../api/_compta_etat.js');
  let r = null;
  await opComptaEtat({ url: '/api/home?op=compta-etat&s=lmnp&copie=1' }, {}, { send: (_x, status, corps) => { r = { status, corps }; }, guard: () => true });
  assert.equal(r.status, 200);
  assert.ok(r.corps && typeof r.corps === 'object');
});

test('09/12 : onglet de l’adresse par numéro (0 à 4) ou par nom (anciens favoris) ; inconnu = Accueil', () => {
  const ongletDe = (o) => globalThis.ComptaOngletDe(o);
  assert.deepEqual(['accueil', 'resultats', 'papiers', 'agenda', 'comptable', 'Papiers'].map(ongletDe), [0, 1, 2, 3, 4, 2]);
  assert.deepEqual(['0', '3', '4', '5', '9', '-1', null, 'x'].map(ongletDe), [0, 3, 4, 4, 4, 0, 0, 0]);
});

test('D106 (G5, X2) : titre « Agenda » sans année ; bouton « Ajouter un papier »', () => {
  const page = globalThis.ComptaPage;
  const ag = page([{ id: 'lmnp', nom: 'Location' }], 'lmnp', 3, { _photo: { an: 2040 } }, 2040, false);
  assert.match(ag, /<h1>Agenda<\/h1>/); assert.match(ag, /Ajouter un papier/); assert.doesNotMatch(ag, /justificatif/);
  assert.match(page([{ id: 'lmnp', nom: 'Location' }], 'lmnp', 1, { _photo: { an: 2040 } }, 2040, false), /<h1>Résultats 2040<\/h1>/);
});
