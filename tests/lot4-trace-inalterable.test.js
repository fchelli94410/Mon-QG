// D472 (lot 4 de l'audit « outil pro », écart B4) : chaque écriture compta passée par la porte (avecVersion) laisse une trace
// chaînée (qg_etat `trace:<decl>:<an>`), signée ou non : qui, quand, avant, après, motif. Ajout seulement, jamais de retrait ;
// chaque ligne porte l'empreinte de la précédente : une ligne changée, retirée ou intercalée casse la chaîne. La nuit vérifie la
// chaîne et une ancre (`trace-ancre:<decl>:<an>`) : chaîne cassée ou raccourcie = alerte bloquante.
import test from 'node:test';
import assert from 'node:assert/strict';
import { verrouPeriode, avecVersion } from '../api/_porte.js';
import { chainer, verifierTrace, controlesTrace, CLE_TRACE } from '../api/_trace.js';

function faussesCles(init = {}) {
  const m = new Map(Object.entries(init));
  const lire = async (k) => { const v = m.get(k); return v === undefined ? {} : Array.isArray(v) ? Object.assign({ ...v }, { _maj: 'x' }) : { ...v, _maj: 'x' }; };
  const ecrire = async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); };
  return { m, lire, ecrire };
}
const SIG = { declaration: 'fci', an: 2025, qui: 'Franck', quand: '2026-12-05T18:00:00Z', empreinte: 'abc123def4567890' };
const MOTIF = 'relevé d’octobre jamais émis : compte fermé';

test('BLOQUANT D472 : année NON signée = écriture tracée (avant, après, qui, quand), chaîne valide', async () => {
  const e = faussesCles();
  const v = await verrouPeriode({ decl: 'lmnp', an: 2026, lireEtat: e.lire });
  assert.equal(v.verrouillee, false);
  await avecVersion({ verrou: v, cle: 'fic|x', avant: null, apres: 'perso', qui: 'Franck', quand: '2026-12-17T18:00:00Z', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => 'ok');
  const t = e.m.get(CLE_TRACE('lmnp', 2026));
  assert.equal(t.length, 2, 'demande puis issue');
  assert.deepEqual([t[0].etat, t[0].cle, t[0].avant, t[0].apres, t[0].qui, t[0].quand], ['demandée', 'fic|x', null, 'perso', 'Franck', '2026-12-17T18:00:00Z']);
  assert.deepEqual([t[1].etat, t[1].ref], ['écrite', t[0].id]);
  assert.equal(verifierTrace(t).ok, true);
  assert.equal(e.m.has('versions:lmnp:2026'), false, 'pas de version hors période signée');
});

test('BLOQUANT D472 : écriture en échec = trace « échouée », rien n’est retiré ; année signée = tracée aussi avec le motif', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  const v = await verrouPeriode({ decl: 'fci', an: 2025, motif: MOTIF, lireEtat: e.lire });
  await assert.rejects(avecVersion({ verrou: v, cle: 'k', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => { throw new Error('OneDrive a refusé (500)'); }));
  await avecVersion({ verrou: v, cle: 'k', avant: 'a', apres: 'c', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => ({ erreur: 'Ligne introuvable' }));
  await avecVersion({ verrou: v, cle: 'k', avant: 'a', apres: 'd', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => 'ok');
  const t = e.m.get(CLE_TRACE('fci', 2025));
  assert.deepEqual(t.map((x) => x.etat), ['demandée', 'échouée', 'demandée', 'échouée', 'demandée', 'écrite']);
  assert.equal(t[0].motif, MOTIF);
  assert.equal(verifierTrace(t).ok, true);
});

test('BLOQUANT D472 : trace impossible à écrire = écriture refusée (423), rien d’écrit', async () => {
  const e = faussesCles();
  const v = await verrouPeriode({ decl: 'lmnp', an: 2026, lireEtat: e.lire });
  let ecrit = 0;
  const ecrireCasse = async (k, val) => { if (String(k).startsWith('trace:')) throw new Error('base 500'); return e.ecrire(k, val); };
  await assert.rejects(avecVersion({ verrou: v, cle: 'x', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: ecrireCasse }, async () => { ecrit++; }), (x) => x.status === 423 && /trace/.test(x.message));
  assert.equal(ecrit, 0);
});

test('BLOQUANT D472 : une ligne changée, retirée ou intercalée casse la chaîne (ligne citée)', () => {
  let l = [];
  for (const apres of ['a', 'b', 'c']) l = [...l, chainer(l, { id: apres, etat: 'demandée', cle: 'k', avant: null, apres, qui: 'F', quand: '2026-12-17' })];
  assert.deepEqual(verifierTrace(l), { ok: true, n: 3, h: l[2].h });
  const change = l.map((x, i) => (i === 1 ? { ...x, apres: 'z' } : x));
  assert.deepEqual([verifierTrace(change).ok, verifierTrace(change).n], [false, 2]);
  const retire = [l[0], l[2]];
  assert.deepEqual([verifierTrace(retire).ok, verifierTrace(retire).n], [false, 2]);
  // ordre des clés changé par la base (jsonb) : pas une rupture
  const reordonne = l.map((x) => Object.fromEntries(Object.entries(x).reverse()));
  assert.equal(verifierTrace(reordonne).ok, true);
});

test('BLOQUANT D472 : la nuit, chaîne cassée ou raccourcie sous l’ancre = alerte bloquante ; chaîne saine = ancre posée', async () => {
  let l = [];
  for (const apres of ['a', 'b']) l = [...l, chainer(l, { id: apres, etat: 'demandée', cle: 'k', avant: null, apres, qui: 'F', quand: '2026-12-17' })];
  const e = faussesCles({ [CLE_TRACE('lmnp', 2026)]: l });
  assert.deepEqual(await controlesTrace({ lit: e.lire, ecrit: e.ecrire, decls: ['lmnp'], ans: [2026], maintenant: Date.parse('2026-12-17') }), []);
  assert.deepEqual(e.m.get('trace-ancre:lmnp:2026').n, 2);
  // quelqu'un retire la dernière ligne (chaîne encore valide mais plus courte que l'ancre)
  e.m.set(CLE_TRACE('lmnp', 2026), [l[0]]);
  const s = await controlesTrace({ lit: e.lire, ecrit: e.ecrire, decls: ['lmnp'], ans: [2026], maintenant: Date.parse('2026-12-17') });
  assert.equal(s.length, 1);
  assert.equal(s[0].bloquant, true);
  assert.match(s[0].message, /réécrite|raccourcie/);
  // une ligne modifiée
  e.m.set(CLE_TRACE('lmnp', 2026), [l[0], { ...l[1], apres: 'z' }]);
  const s2 = await controlesTrace({ lit: e.lire, ecrit: e.ecrire, decls: ['lmnp'], ans: [2026], maintenant: Date.parse('2026-12-17') });
  assert.equal(s2[0].bloquant, true);
  assert.match(s2[0].message, /ligne 2/);
  // base illisible = bloquant (jamais « tout va bien » sans avoir lu)
  const s3 = await controlesTrace({ lit: async () => { throw new Error('500'); }, ecrit: e.ecrire, decls: ['lmnp'], ans: [2026], maintenant: Date.parse('2026-12-17') });
  assert.equal(s3[0].bloquant, true);
});

test('BLOQUANT D472 : deux serveurs en même temps : l’ajout conditionnel relit et recommence, aucune ligne perdue', async () => {
  const { ajouterTrace } = await import('../api/_trace.js');
  const m = new Map(); let maj = 0;
  const lit = async (k) => (m.has(k) ? Object.assign({ ...m.get(k).v }, { _maj: String(m.get(k).maj) }) : {});
  const ecritSi = async (k, v, majLue) => { const cur = m.get(k); if ((cur ? String(cur.maj) : null) !== majLue) return false; m.set(k, { v, maj: ++maj }); return true; };
  // l'autre serveur écrit entre la lecture et l'écriture du 1er essai
  let premier = true;
  const litCourse = async (k) => { const r = await lit(k); if (premier) { premier = false; await ajouterTrace(k, { id: 'autre', etat: 'demandée' }, lit, async () => {}, ecritSi); } return r; };
  await ajouterTrace('trace:t:2026', { id: 'moi', etat: 'demandée' }, litCourse, async () => {}, ecritSi);
  const l = m.get('trace:t:2026').v;
  assert.deepEqual(l.map((x) => x.id), ['autre', 'moi']);
  assert.equal(verifierTrace(l).ok, true);
});

test('D472 : valeur de plus de 2 000 caractères gardée par son empreinte ; objet non simple refusé ; demandée sans issue = signalée', async () => {
  const { valeurTrace, canonique } = await import('../api/_trace.js');
  const g = valeurTrace({ a: 'x'.repeat(3000) });
  assert.equal(typeof g.empreinte, 'string'); assert.ok(g.taille > 3000);
  assert.deepEqual(valeurTrace({ b: 1, a: [1, 'z'] }), { a: [1, 'z'], b: 1 });
  assert.throws(() => canonique({ d: new Date() }), /non simple/);
  const l = [chainer([], { id: 'i1', etat: 'demandée', cle: 'k', quand: '2026-12-17T10:00:00Z' })];
  const e = faussesCles({ [CLE_TRACE('lmnp', 2026)]: l });
  const s = await controlesTrace({ lit: e.lire, ecrit: e.ecrire, decls: ['lmnp'], ans: [2026], maintenant: Date.parse('2026-12-17T12:00:00Z') });
  assert.equal(s.length, 1); assert.equal(s[0].bloquant, false); assert.match(s[0].message, /sans issue/);
});
