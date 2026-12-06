// V6 (06/12/2026) : une période validée par Franck (feuille signée, qg_etat `signature:<decl>:<an>`) est verrouillée.
// Toute modification ensuite passe par la même porte d'écriture (api/_porte.js) : sans motif écrit = refusée, rien n'est écrit ;
// avec motif = nouvelle version (qg_etat `versions:<decl>:<an>`), l'ancienne décision reste lisible avec sa date et son motif.
import test from 'node:test';
import assert from 'node:assert/strict';
import { porteEcriture, verrouPeriode, nouvelleVersion, versionsDe, motifValide, MOTIF_MIN } from '../api/_porte.js';
import { deciderGestion } from '../api/_gestion.js';
import { deciderDoc, deciderPointage } from '../api/_lmnp.js';

const SIG = { declaration: 'fci', an: 2025, qui: 'Franck', quand: '2026-12-05T18:00:00Z', empreinte: 'abc123def4567890' };
const now = Date.parse('2026-12-06T10:00:00Z');

/** Faux qg_etat (mémoire) : même forme que etatLire (liste étalée en objet, clé absente = {}). */
function faussesCles(init = {}) {
  const m = new Map(Object.entries(init));
  const lire = async (k) => { const v = m.get(k); return v === undefined ? {} : Array.isArray(v) ? { ...v, _maj: 'x' } : { ...v, _maj: 'x' }; };
  const ecrire = async (k, v) => { m.set(k, v); };
  return { m, lire, ecrire };
}

test('motif : 10 caractères au moins', () => {
  assert.equal(MOTIF_MIN, 10);
  assert.equal(motifValide(''), false);
  assert.equal(motifValide('   oubli   '), false);
  assert.equal(motifValide('facture reçue après signature'), true);
});

test('période non validée : rien ne change (pas de verrou, pas de version)', async () => {
  const e = faussesCles();
  const v = await verrouPeriode({ decl: 'fci', an: 2026, lireEtat: e.lire });
  assert.deepEqual(v, { verrouillee: false });
  assert.equal(await nouvelleVersion({ verrou: v, cle: 'x', avant: 'a', apres: 'b' }), null);
});

test('période validée sans motif : refusée (423) avec un message clair ; base illisible : refusée', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  await assert.rejects(verrouPeriode({ decl: 'fci', an: 2025, lireEtat: e.lire }), (x) => x.status === 423 && x.verrou && /validée par Franck le 2026-12-05/.test(x.message) && /motif/.test(x.message));
  await assert.rejects(verrouPeriode({ decl: 'fci', an: 2025, motif: 'oubli', lireEtat: e.lire }), (x) => x.status === 423, 'motif trop court');
  await assert.rejects(verrouPeriode({ decl: 'fci', an: 2025, motif: 'motif assez long', lireEtat: async () => { throw new Error('mémoire 500'); } }), (x) => x.status === 423 && x.lecture);
  // la porte commune : sauvegarde récente + période validée sans motif = refus
  await assert.rejects(porteEcriture({ lire: async () => ({ quand: '2026-12-06T02:00:00Z' }), maintenant: now, periode: { decl: 'fci', an: 2025 }, lireEtat: e.lire }), (x) => x.status === 423 && x.verrou);
  const ok = await porteEcriture({ lire: async () => ({ quand: '2026-12-06T02:00:00Z' }), maintenant: now, periode: { decl: 'fci', an: 2025 }, motif: 'facture reçue après signature', lireEtat: e.lire });
  assert.equal(ok.verrou.verrouillee, true);
  assert.equal(ok.verrou.signature.empreinte, SIG.empreinte);
});

test('avec motif : nouvelle version numérotée, l’ancienne reste lisible (avant, après, motif, qui, quand)', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  const verrou = await verrouPeriode({ decl: 'fci', an: 2025, motif: 'facture reçue après signature', lireEtat: e.lire });
  const v2 = await nouvelleVersion({ verrou, cle: 'doc|banque|releve|2025-10', avant: 'introuvable', apres: 'sansobjet', quand: '2026-12-06T10:00:00Z', lireEtat: e.lire, ecrireEtat: e.ecrire });
  const v3 = await nouvelleVersion({ verrou, cle: 'doc|banque|releve|2025-10', avant: 'sansobjet', apres: 'depose|2026-12-06', lireEtat: e.lire, ecrireEtat: e.ecrire });
  assert.equal(v2.version, 2);
  assert.equal(v3.version, 3);
  const h = await versionsDe('fci', 2025, 'doc|banque|releve|2025-10', e.lire);
  assert.deepEqual(h.map((x) => [x.version, x.avant, x.apres]), [[2, 'introuvable', 'sansobjet'], [3, 'sansobjet', 'depose|2026-12-06']]);
  assert.equal(h[0].motif, 'facture reçue après signature');
  assert.equal(h[0].qui, 'Franck');
  assert.equal(h[0].quand, '2026-12-06T10:00:00Z');
  assert.equal(h[0].signature, SIG.empreinte);
});

// Bout en bout : les vrais points d'écriture (deciderGestion, deciderDoc, deciderPointage) avec une fausse base et un faux OneDrive.
async function avecFaux(etatInit, decisionsInit, fn) {
  const avant = globalThis.fetch, env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://faux.supabase.local'; process.env.SUPABASE_SERVICE_KEY = 'x';
  const etat = new Map(Object.entries({ sauvegarde: { quand: new Date().toISOString() }, ...etatInit }));
  const fichiers = new Map(), puts = [];
  globalThis.fetch = async (url, o = {}) => {
    url = String(url);
    if (url.includes('faux.supabase.local')) {
      if (url.includes('qg_etat?select')) { const k = decodeURIComponent(/cle=eq\.(.*)$/.exec(url)[1]); return new Response(JSON.stringify(etat.has(k) ? [{ valeur: etat.get(k), maj: 'x' }] : []), { status: 200 }); }
      if (url.includes('qg_etat?on_conflict')) { const [l] = JSON.parse(o.body); etat.set(l.cle, l.valeur); return new Response('', { status: 201 }); }
      return new Response('[]', { status: 200 });
    }
    if (url.includes('graph.microsoft.com') && /\.json:\/content/.test(url)) {
      if (o.method === 'PUT') { fichiers.set(url, o.body); puts.push(url); return new Response('', { status: 200 }); }
      const v = fichiers.get(url) ?? (/d%C3%A9cisions|décisions/i.test(decodeURIComponent(url)) ? JSON.stringify(decisionsInit) : null);
      return v == null ? new Response('', { status: 404 }) : new Response(v, { status: 200 });
    }
    return new Response('', { status: 404 });
  };
  try { return await fn({ etat, fichiers, puts }); } finally {
    globalThis.fetch = avant;
    if (env.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = env.u;
    if (env.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = env.k;
  }
}

test('deciderGestion sur une année signée : sans motif refusé, rien d’écrit ; avec motif = version 2, ancienne lisible', async () => {
  const cle = 'doc|banque|releve|2025-10';
  await avecFaux({ 'signature:fci:2025': SIG }, { [cle]: 'introuvable' }, async ({ etat, fichiers, puts }) => {
    await assert.rejects(deciderGestion('t', 'fci', 2025, cle, 'sansobjet'), (x) => x.status === 423 && /motif/.test(x.message));
    assert.equal(puts.length, 0, 'rien n’est écrit sans motif');
    assert.equal(etat.has('versions:fci:2025'), false);
    const r = await deciderGestion('t', 'fci', 2025, cle, 'sansobjet', { motif: 'relevé d’octobre jamais émis : compte fermé' });
    assert.equal(r.ok, true);
    assert.equal(r.version.version, 2);
    assert.equal(JSON.parse([...fichiers.values()][0])[cle], 'sansobjet', 'la nouvelle décision gagne');
    const h = await versionsDe('fci', 2025, cle);
    assert.equal(h.length, 1);
    assert.equal(h[0].avant, 'introuvable', 'l’ancienne décision reste lisible');
    assert.equal(h[0].apres, 'sansobjet');
    assert.match(h[0].motif, /compte fermé/);
    // année non signée : aucun motif demandé, aucune version
    const r2 = await deciderGestion('t', 'fci', 2026, 'doc|banque|releve|2026-10', 'sansobjet');
    assert.deepEqual(r2, { ok: true });
    assert.equal(etat.has('versions:fci:2026'), false);
  });
});

test('LMNP (deciderDoc, deciderPointage) : même verrou sur l’année signée', async () => {
  const sig = { ...SIG, declaration: 'lmnp' };
  await avecFaux({ 'signature:lmnp:2025': sig }, { 'BRED|2025-05-02|12,00': 'perso' }, async ({ puts }) => {
    await assert.rejects(deciderDoc('t', 2025, 'doc|lehavre|elec|2025-10', 'sansobjet'), (x) => x.status === 423);
    await assert.rejects(deciderPointage('t', 2025, 'BRED|2025-05-02|12,00', 'lmnp lehavre'), (x) => x.status === 423);
    assert.equal(puts.length, 0);
    const r = await deciderPointage('t', 2025, 'BRED|2025-05-02|12,00', 'lmnp lehavre', { motif: 'ampoules du Havre, facture retrouvée' });
    assert.equal(r.version.avant, 'perso');
    assert.equal(r.version.apres, 'lmnp lehavre');
    assert.deepEqual((await versionsDe('lmnp', 2025)).map((v) => v.version), [2]);
  });
});

test('le verrou passe par la porte commune (pas de verrou parallèle)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = (f) => readFileSync(new URL(`../api/${f}`, import.meta.url), 'utf8');
  for (const [f, fn] of [['_lmnp.js', 'deciderDoc'], ['_lmnp.js', 'deciderPointage'], ['_lmnp.js', 'ajouterChargeLMNP'], ['_lmnp.js', 'majReportLMNP'], ['_gestion.js', 'deciderGestion'], ['_lmnp_entrees.js', 'deciderEntreeLMNP']]) {
    const s = src(f), i = s.indexOf(`export async function ${fn}(`);
    const corps = s.slice(i, i + 2500);
    assert.ok(/porteEcriture\(\{ periode: \{ decl: /.test(corps), `${fn} : porte avec la période`);
    assert.ok(/nouvelleVersion\(\{ verrou/.test(corps), `${fn} : nouvelle version`);
  }
});
