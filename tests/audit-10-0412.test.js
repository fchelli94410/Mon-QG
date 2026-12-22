// Audit 10 du 05/12/2026 : la Déclaration (liasse 2033/2065) de FCI et Chelsy face à un FEC non lu.
//  M2. fecAnnee rend { nonLu } en panne OneDrive, mais liasseSociete ne connaissait que comptes / rejete : « Pas de FEC
//      dans OneDrive… demande-le au cabinet » (faux, il existe) ou balance prise en silence avec « ✅ Tous les contrôles
//      passent ». Sans jeton : même faux message. Désormais : nonLu + alerte, bandeau orange, jamais « pas de FEC » ni ✅.
//  m1. Depuis une balance (soldes seuls), augmentations / diminutions de la 2033-C sont des variations nettes : point
//      « à vérifier avec le détail des immobilisations » et cases marquées « à vérifier ».
//  m2. Un fichier « FEC 2025 FCI.pdf » (courrier, scan) n'est pas un FEC : ignoré, jamais « non lu » permanent.
//  Bonus. Accusés de réception illisibles (lus = null) : aucune attente du cœur fermée sur un mail reçu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const LI = await import('../api/_liasse_is.js');
const CPT = await import('../api/_compta.js');
const { FCI, CHELSY } = await import('../api/_config.js');
const PANNE = { nonLu: true, erreur: 'recherche OneDrive en panne (Microsoft a répondu 503)' };

// L'affichage (public/liasse-is.js) chargé comme dans le navigateur
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../public/liasse-is.js', import.meta.url), 'utf8'), ctx);
const ecran = (x) => ctx.window.LiasseIS.html(x, 'Test');

test('M2 : Chelsy 2024, FEC en panne et pas de balance → « FEC non lu », jamais « pas de FEC »', () => {
  const r = LI.liasseSociete(CHELSY, 2024, PANNE);
  assert.equal(r.absent, true);
  assert.equal(r.nonLu, true);
  assert.match(r.raison, /FEC non lu \(OneDrive en panne\) — rien n’est sûr/);
  assert.doesNotMatch(r.raison, /Pas de FEC|demande le FEC/);
  const h = ecran(r);
  assert.match(h, /FEC non lu \(OneDrive en panne\) — rien n’est sûr/);
  assert.match(h, /var\(--orange\)/);
  assert.doesNotMatch(h, /Pas de FEC|demande le FEC/);
});

test('M2 : FCI 2025, FEC en panne → balance prise mais signalée, jamais « ✅ Tous les contrôles passent »', () => {
  const r = LI.liasseSociete(FCI, 2025, PANNE);
  assert.equal(r.source.type, 'balance');
  assert.equal(r.nonLu, true);
  assert.ok(r.controles.some((c) => !c.ok && /FEC 2025/.test(c.nom)));
  assert.equal(r.points[0].titre, LI.FEC_NON_LU);
  const h = ecran(r);
  assert.match(h, /FEC non lu \(OneDrive en panne\) — rien n’est sûr/);
  assert.doesNotMatch(h, /✅ Tous les contrôles passent/);
});

test('M2 : FEC absent (null) → toujours « Pas de FEC… demande-le au cabinet » (rien de changé)', () => {
  const r = LI.liasseSociete(CHELSY, 2024, null);
  assert.equal(r.absent, true);
  assert.equal(r.nonLu, undefined);
  assert.match(r.raison, /Pas de FEC 2024/);
});

test('M2 : sans jeton OneDrive (horsLigne) → FEC non lu, bandeau orange', async () => {
  const r = await LI.declarationSociete('chelsy', '2024', async () => null);
  assert.equal(r.horsLigne, true);
  assert.equal(r.nonLu, true);
  assert.doesNotMatch(r.raison, /Pas de FEC/);
  const f = await LI.declarationSociete('fci', '2025', async () => null);
  assert.equal(f.horsLigne, true);
  const h = ecran(f);
  assert.match(h, /FEC non lu \(OneDrive en panne\)/);
  assert.doesNotMatch(h, /✅ Tous les contrôles passent/);
  // même sans le drapeau nonLu, horsLigne suffit à l'écran
  assert.match(ecran({ ...f, nonLu: undefined }), /FEC non lu/);
});

test('m1 : 2033-C depuis une balance → point « à vérifier » et cases augmentations / diminutions marquées', () => {
  const b = LI.balanceVersComptes([{ num: '218300', ouverture: 2000, solde: 2600 }, { num: '512000', ouverture: -2000, solde: -2600 }]);
  const l = LI.liasseIS(b, { fiscal: { deficitsAvant: 0, acomptes: 0 } });
  for (const k of ['472', '474', '492', '494', '182']) assert.ok(l.aVerifier.includes(k), k);
  assert.ok(!l.aVerifier.includes('470') && !l.aVerifier.includes('476'));
  assert.match(l.points[0].titre, /nettes calculées depuis la balance — à vérifier avec le détail des immobilisations/);
  const h = ecran({ an: 2025, source: { type: 'balance', nom: 'b' }, ...l });
  assert.match(h, /<span class="num">472<\/span> 600 € <small class="a-verifier">à vérifier<\/small>/);
  assert.match(h, /<td class="num">182<\/td><td class="txt">[^<]*<\/td><td>600 € <small class="a-verifier">à vérifier/);
  assert.doesNotMatch(h, /<span class="num">476<\/span> [^<]*<small/);
});

test('m1 : depuis un FEC (écritures détaillées) → rien « à vérifier »', () => {
  const comptes = { '218300': { lib: 'Mat', ouverture: { debit: 200000, credit: 0 }, debit: 300000, credit: 40000 }, '512000': { lib: 'Banque', ouverture: { debit: 0, credit: 200000 }, debit: 40000, credit: 300000 } };
  const l = LI.liasseIS({ comptes, erreurs: [], equilibre: { ok: true } }, { fiscal: { deficitsAvant: 0, acomptes: 0 } });
  assert.deepEqual(l.aVerifier, []);
  assert.equal(l.c['472'], 1000); assert.equal(l.c['474'], 400);
});

// Faux OneDrive : la recherche rend les fichiers donnés, leur contenu en 503
function fauxOneDrive(fichiers) {
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    const rep = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => Buffer.from(JSON.stringify(body)), headers: { get: () => null } });
    if (!u.startsWith('https://graph.microsoft.com')) return rep(404, {});
    if (u.includes('/search(q=')) return rep(200, { value: fichiers.map((n) => ({ name: n, parentReference: { path: '/drive/root:/02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts' }, file: {}, webUrl: 'u', lastModifiedDateTime: new Date(Date.now() + Math.random() * 1e6).toISOString() })) });
    return rep(503, {});
  };
}
async function vite(f) {
  const st = globalThis.setTimeout, w = console.warn, f0 = globalThis.fetch;
  globalThis.setTimeout = /** @type {any} */ ((fn) => st(fn, 0)); console.warn = () => {};
  try { return await f(); } finally { globalThis.setTimeout = st; console.warn = w; globalThis.fetch = f0; }
}

test('m2 : « FEC 2025 FCI.pdf » (courrier, scan) n’est pas un FEC → absent, pas « non lu »', () => vite(async () => {
  fauxOneDrive(['FEC 2025 FCI.pdf', 'Envoi du FEC 2025 FCI.xlsx']);
  assert.equal(await CPT.fecAnnee('t', 2025, { entite: 'FCI' }), null);
}));

test('m2 : vrai FEC texte en 503 → toujours « non lu »', () => vite(async () => {
  fauxOneDrive(['FEC 2025 FCI.txt']);
  const r = await CPT.fecAnnee('t', 2025, { entite: 'FCI' });
  assert.equal(r && r.nonLu, true);
}));

test('bonus : accusés de réception illisibles → aucune attente du cœur fermée sur les mails reçus', () => {
  const src = fs.readFileSync(new URL('../api/_tri_envois.js', import.meta.url), 'utf8');
  assert.match(src, /if \(seules\.length && lus\) for \(const m of recus/);
});

test('lot ecrans-bandeau : contrôles sans écart → jamais une coche verte ni « à recopier », l’écran dit que ce n’est pas prouvé', () => {
  const r = LI.liasseSociete(FCI, 2025, null), h = ecran({ ...r, erreurs: [], controles: r.controles.map((c) => ({ ...c, ok: true })) });
  assert.match(h, /ne sont pas prouvés par la banque et les pièces : ne pas déclarer avec/);
  assert.doesNotMatch(h, /✅|Tous les contrôles passent|à recopier/);
  assert.match(ecran({ ...r, controles: [{ nom: 'essai', ok: false }] }), /❌ Un contrôle ne passe pas/);
});
