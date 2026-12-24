// Lot base 1 (20/12/2026, plan de la base v4 jugé « pro » : /mnt/project-files/cause-profonde/plan-base/plan-v4.md).
// Module api/_faits.js : faits prouvés rangés en AJOUT SEUL, indépendant du stockage (qg_etat aujourd'hui, tables SQL demain).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const charger = () => import('../api/_faits.js');
const SHA = 'a'.repeat(64);

test('clés : fait = valeur imprimée avec sa source (sha + page/rang ou position) ; rien sans source', async () => {
  const { cleDoc, cleFait, cleFin } = await charger();
  assert.equal(cleDoc(SHA, 'v1'), `doc:${SHA}:v1`);
  assert.equal(cleFait({ type: 'sejour', sha: SHA, page: 2, rang: 5, version: 'v1' }), `fait:sejour:${SHA}:p2r5:v1`);
  assert.equal(cleFait({ type: 'piece', sha: SHA, position: 1234, version: 'v1' }), `fait:piece:${SHA}:o1234:v1`);
  assert.throws(() => cleFait({ type: 'piece', sha: SHA, version: 'v1' }), /source/);
  assert.throws(() => cleFait({ type: 'piece', sha: 'xyz', page: 1, rang: 1, version: 'v1' }), /sha/);
  assert.throws(() => cleFait({ type: 'Pièce', sha: SHA, page: 1, rang: 1, version: 'v1' }), /type/);
  assert.match(cleFin('intermediaires', 2025, new Date('2026-12-20T21:00:00Z')), /^fin:intermediaires:2025:2026-12-20T21:00:00\.000Z$/);
});

test('un fait ne porte que des champs imprimés : entité, bien, nature, exercice refusés (valeurs déduites)', async () => {
  const { valeurFait } = await charger();
  assert.deepEqual(valeurFait({ montant: 12345, date: '2025-03-01', reference: 'R1' }), { montant: 12345, date: '2025-03-01', reference: 'R1' });
  for (const champ of ['entite', 'bien', 'nature', 'exercice', 'intermediaire']) assert.throws(() => valeurFait({ montant: 1, [champ]: 'x' }), /déduit/);
  assert.throws(() => valeurFait({ montant: 12.5 }), /centimes/);
});

test('jeu : clé = empreinte du contenu ; un jeu identique n\'est jamais réécrit', async () => {
  const { cleJeu } = await charger();
  const a = cleJeu('classement', 2025, { lignes: [1, 2] }), b = cleJeu('classement', 2025, { lignes: [1, 2] }), c = cleJeu('classement', 2025, { lignes: [2, 1] });
  assert.equal(a, b); assert.notEqual(a, c);
  assert.match(a, /^jeu:classement:2025:[0-9a-f]{64}$/);
});

test('ajout seul : une clé déjà écrite avec un autre contenu lève une erreur ; même contenu = rien', async () => {
  const { creerFaits, stockageMemoire } = await charger();
  const f = creerFaits(stockageMemoire());
  const k = `fait:sejour:${SHA}:p1r1:v1`;
  assert.deepEqual(await f.ajouter([[k, { montant: 100 }]]), { ecrites: 1, deja: 0 });
  assert.deepEqual(await f.ajouter([[k, { montant: 100 }]]), { ecrites: 0, deja: 1 });
  await assert.rejects(f.ajouter([[k, { montant: 101 }]]), /ajout seul/);
  assert.deepEqual((await f.lire([k])).get(k), { montant: 100 });
});

test('préfixes réservés seulement : une autre clé est refusée', async () => {
  const { creerFaits, stockageMemoire } = await charger();
  const f = creerFaits(stockageMemoire());
  await assert.rejects(f.ajouter([['piece_lue:x', {}]]), /préfixe/);
});

test('jeu actif = fin la plus récente ; un passage sans fin n\'est jamais lu', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await charger();
  const f = creerFaits(stockageMemoire());
  const j1 = cleJeu('r', 2025, { n: 1 }), j2 = cleJeu('r', 2025, { n: 2 }), j3 = cleJeu('r', 2025, { n: 3 });
  await f.ajouter([[j1, { n: 1 }], [cleFin('r', 2025, new Date('2026-12-01T00:00:00Z')), { jeu: j1 }]]);
  await f.ajouter([[j2, { n: 2 }], [cleFin('r', 2025, new Date('2026-12-02T00:00:00Z')), { jeu: j2 }]]);
  await f.ajouter([[j3, { n: 3 }]]); // passage interrompu : pas de fin
  assert.deepEqual(await f.jeuActif('r', 2025), { cle: j2, valeur: { n: 2 } });
  assert.equal(await f.jeuActif('r', 2024), null);
});

test('tranche : erreur si le plafond est atteint (jamais une coupure silencieuse)', async () => {
  const { creerFaits, stockageMemoire } = await charger();
  const f = creerFaits(stockageMemoire());
  await f.ajouter(Array.from({ length: 5 }, (_, i) => [`doc:${SHA}:v${i + 1}`, { nom: `n${i}`, origine: 'texte' }]));
  assert.equal((await f.tranche(`doc:${SHA}:`, { max: 10 })).length, 5);
  await assert.rejects(f.tranche(`doc:${SHA}:`, { max: 4 }), /plafond/);
});

test('stockage qg_etat : POST ignore-duplicates + return=representation, tranche « like » + pagination par clé', async () => {
  const { stockageQgEtat } = await charger();
  const appels = [];
  const base = new Map();
  const fetch = async (url, init = {}) => {
    appels.push({ url, init });
    const u = new URL(url);
    if (init.method === 'POST') {
      const lignes = JSON.parse(init.body).filter((l) => !base.has(l.cle));
      for (const l of lignes) base.set(l.cle, l.valeur);
      return new Response(JSON.stringify(lignes), { status: 201 });
    }
    const filtres = u.searchParams.getAll('cle');
    const like = filtres.find((x) => x.startsWith('like.'));
    if (like) {
      const prefixe = like.slice(5, -1), gt = filtres.find((x) => x.startsWith('gt.'));
      const ok = (k) => k.startsWith(prefixe) && (!gt || k > gt.slice(3));
      // page courte volontaire (2 lignes) : la lecture doit continuer jusqu'à une page vide
      return new Response(JSON.stringify([...base].sort(([a], [b]) => (a < b ? -1 : 1)).filter(([k]) => ok(k)).slice(0, 2).map(([cle, valeur]) => ({ cle, valeur }))), { status: 200 });
    }
    const cles = decodeURIComponent(u.searchParams.get('cle').slice(4, -1)).split(',').map((x) => x.replace(/"/g, ''));
    return new Response(JSON.stringify(cles.filter((k) => base.has(k)).map((cle) => ({ cle, valeur: base.get(cle) }))), { status: 200 });
  };
  process.env.SUPABASE_URL = 'https://exemple.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-test';
  const s = stockageQgEtat({ fetch });
  const ins = await s.inserer([['fin:r:2025:a', { x: 1 }], ['fin:r:2025:b', { x: 2 }], ['fin:r:2025:c', { x: 3 }]]);
  assert.deepEqual([...ins].sort(), ['fin:r:2025:a', 'fin:r:2025:b', 'fin:r:2025:c']);
  base.set('fin:r:20250', { hors: 1 }); base.set('fin:r:2025;', { hors: 2 });
  assert.equal((await s.inserer([['fin:r:2025:a', { x: 9 }]])).size, 0, 'clé existante : rien d’inséré');
  assert.match(appels[0].init.headers.Prefer, /ignore-duplicates/);
  assert.match(appels[0].init.headers.Prefer, /return=representation/);
  const t = await s.tranche('fin:r:2025:', 100);
  assert.deepEqual(t.map((x) => x.cle), ['fin:r:2025:a', 'fin:r:2025:b', 'fin:r:2025:c'], 'pages courtes suivies, bornes exactes');
});

test('anti-contournement : seul api/_faits.js écrit les préfixes doc:, fait:, jeu:, fin:', () => {
  const fichiers = [];
  const parcourir = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (n === 'node_modules') continue; if (statSync(p).isDirectory()) parcourir(p); else if (/\.(m?js)$/.test(n)) fichiers.push(p); } };
  for (const d of ['api', 'compta', 'robots', 'pc', 'scripts']) parcourir(d);
  // exceptions écrites, avec leur raison : api/_coeur/sites.js › source_id « doc:<id de mail> » d'une tâche (table des tâches, pas qg_etat) ;
  // api/_compta_garde.js (lot 9.1) › préfixes LUS par tranche pour la mesure, jamais écrits (tests/compta-garde.test.js : ni ajouter ni inserer)
  // scripts/forme-journaux.mjs (lot forme-journaux-1) › seul préfixe permis, « fin:journal », LU dans le texte d'une requête qui n'est pas lancée (tests/forme-journaux.test.js : aucun mot d'écriture)
  const permis = new Set([join('api', '_faits.js'), join('api', '_coeur', 'sites.js'), join('api', '_compta_garde.js')]);
  const fautifs = fichiers.filter((p) => !permis.has(p) && /['"`](doc|fait|jeu|fin):/.test(readFileSync(p, 'utf8').replace(/^\s*\/\/.*$/gm, '').replaceAll(p === join('scripts', 'forme-journaux.mjs') ? "'fin:journal" : '\0', '')));
  assert.deepEqual(fautifs, [], 'clés de faits écrites hors de api/_faits.js');
});

test('ajouter contrôle tout : champ déduit (même imbriqué ou accentué), montant non entier, fait sans source, jeu à empreinte fausse, fin sans jeu, undefined', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await charger();
  const f = creerFaits(stockageMemoire());
  const k = `fait:piece:${SHA}:p1r1:v1`;
  for (const v of [{ montant: 1, Bien: 'x' }, { montant: 1, annee: 2025 }, { montant: 1, societe: 'x' }, { montant: 1, bien_id: 'x' }, { montant: 1, champs: { entite: { x: 1 } } }, { montant: 1.5 }, { montant_ht: 1.5 }, { montant: 1, date: undefined }, { montant: NaN }]) await assert.rejects(f.ajouter([[k, v]]), /refusé|centimes|non JSON|champs/, JSON.stringify(v));
  await assert.rejects(f.ajouter([[`doc:${SHA}:v1`, { nom: 'x', origine: 'texte', bien: 'x' }]]), /refusé/);
  assert.deepEqual(await f.ajouter([[`doc:${SHA}:v1`, { nom: 'x.pdf', origine: 'texte', pages: 2 }]]), { ecrites: 1, deja: 0 });
  await assert.rejects(f.ajouter([['fait:x', { montant: 1 }]]), /forme/);
  await assert.rejects(f.ajouter([[`jeu:r:2025:${'0'.repeat(64)}`, { n: 1 }]]), /empreinte/);
  await assert.rejects(f.ajouter([[cleFin('r', 2025), { jeu: cleJeu('r', 2025, { n: 1 }) }]]), /introuvable/);
});

test('_pieces.js : etatEcrire et etatEcrirePlusieurs refusent les clés de faits', async () => {
  const { depotSupabase } = await import('../api/_pieces.js');
  process.env.SUPABASE_URL = 'https://exemple.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-test';
  const d = depotSupabase({ fetch: async () => new Response('', { status: 201 }) });
  await assert.rejects(d.etatEcrire(`fait:piece:${SHA}:p1r1:v1`, {}), /réservée/);
  await assert.rejects(d.etatEcrirePlusieurs([['jeu:r:2025:x', {}]]), /réservée/);
});

test('fin : jeu d\'un autre robot ou d\'un autre exercice refusé ; fin datée dans le futur refusée', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await charger();
  const f = creerFaits(stockageMemoire());
  const jA = cleJeu('a', 2025, { n: 1 }), jB = cleJeu('b', 2024, { n: 1 });
  await f.ajouter([[jA, { n: 1 }], [jB, { n: 1 }]]);
  await assert.rejects(f.ajouter([[cleFin('a', 2025), { jeu: jB }]]), /autre robot/);
  await assert.rejects(f.ajouter([[cleFin('b', 2025), { jeu: jB }]]), /autre robot/);
  await assert.rejects(f.ajouter([[cleFin('a', 2025, new Date(Date.now() + 86400000)), { jeu: jA }]]), /futur/);
});

test('relecture 3 : champ déduit dans « champs », Map, date impossible, montant décimal dans un jeu : refusés ; conflit = rien écrit, fin comprise', async () => {
  const { creerFaits, stockageMemoire, cleJeu, cleFin } = await charger();
  const st = stockageMemoire(); const f = creerFaits(st);
  const k = `fait:piece:${SHA}:p1r1:v1`;
  for (const v of [{ montant: 1, champs: { bien: 'x' } }, { montant: 1, champs: { Exercice: 2025 } }, { montant: 1, champs: new Map([['a', 1]]) }, { montant: 1, date: '2025-02-30' }]) await assert.rejects(f.ajouter([[k, v]]), /déduit|objet|non JSON|date|entiers/, JSON.stringify(v));
  await assert.rejects(f.ajouter([[cleJeu('r', 2025, { total: 12.5 }), { total: 12.5 }]]), /centimes/);
  await f.ajouter([[k, { montant: 100 }]]);
  const j = cleJeu('r', 2025, { total: 999 });
  await assert.rejects(f.ajouter([[k, { montant: 999 }], [j, { total: 999 }], [cleFin('r', 2025), { jeu: j }]]), /rien n'est écrit/);
  assert.equal(await f.jeuActif('r', 2025), null, 'aucune fin écrite après un conflit');
  assert.equal((await st.lire([j])).size, 0, 'aucun jeu écrit après un conflit');
});

test('relecture 4 : champ permis mais mal typé refusé (objet dans reference, pages en texte) ; verrous et facturesEcrire gardés en production', async () => {
  const { creerFaits, stockageMemoire } = await charger();
  const f = creerFaits(stockageMemoire());
  const k = `fait:piece:${SHA}:p1r1:v1`;
  for (const v of [{ reference: { bien: 'x', exercice: 2025 } }, { libelle_imprime: ['a'] }, { montant: '12' }, { champs: { year: 2025 } }]) await assert.rejects(f.ajouter([[k, v]]), /type|déduit|entiers/, JSON.stringify(v));
  await assert.rejects(f.ajouter([[`doc:${SHA}:v1`, { nom: 'a.pdf', origine: 'texte', pages: 'abc' }]]), /type/);
  const { baseSupabase } = await import('../api/_coeur/base.js');
  const b = baseSupabase();
  await assert.rejects(b.prendreVerrou('fin' + ':r:2025:x', 1000), /réservée/);
  await assert.rejects(b.lacherVerrou('fin' + ':r:2025:x'), /réservée/);
});

test('relecture 5 : tout écrivain de qg_etat passe par la garde commune (souvenirs, contrôle du contrôle, fichiers des années, base, pièces)', async () => {
  const { garderEcritureEtat } = await charger();
  const F = 'fin' + ':r:2025:2025-12-31T00:00:00Z';
  assert.throws(() => garderEcritureEtat('qg_etat?on_conflict=cle', 'POST', [{ cle: F }]), /réservée/);
  assert.throws(() => garderEcritureEtat(`qg_etat?cle=eq.${encodeURIComponent(F)}`, 'PATCH', {}), /réservée/);
  assert.throws(() => garderEcritureEtat('qg_etat?cle=like.f*', 'DELETE'), /like/);
  assert.throws(() => garderEcritureEtat('qg_etat?cle=like.*', 'DELETE'), /like/);
  assert.throws(() => garderEcritureEtat('qg_etat?cle=like._in:*', 'DELETE'), /like/);
  assert.throws(() => garderEcritureEtat('/QG_ETAT?on_conflict=cle', 'POST', [{ cle: F }]), /réservée/);
  assert.throws(() => garderEcritureEtat(`qg_etat?cle=in.(${encodeURIComponent('"a","' + F + '"')})`, 'DELETE'), /réservée/);
  assert.throws(() => garderEcritureEtat('qg_etat?cle=neq.x', 'DELETE'), /non permis/);
  assert.doesNotThrow(() => garderEcritureEtat(`qg_etat?cle=in.(${encodeURIComponent('"facture:1","controle:1"')})`, 'DELETE'));
  assert.doesNotThrow(() => garderEcritureEtat(`qg_etat?cle=like.${encodeURIComponent('pieces-liste:*')}`, 'DELETE'));
  assert.throws(() => garderEcritureEtat('qg_etat', 'PATCH', {}), /sans clé/);
  // régression relecture 6 : retrait d'une fiche (DELETE in + like) toujours permis
  const { depotSupabase } = await import('../api/_pieces.js');
  const vus = []; const env = { ...process.env }; process.env.SUPABASE_URL = 'https://x.invalid'; process.env.SUPABASE_SERVICE_KEY = 'k';
  try {
    const d = depotSupabase({ fetch: async (u, i) => { vus.push([i.method, u]); return new Response('[]', { status: 200 }); } });
    await d.retirer('ABC123');
    assert.equal(vus.filter(([m]) => m === 'DELETE').length, 3);
  } finally { process.env = env; }
  assert.doesNotThrow(() => garderEcritureEtat('qg_etat?select=cle&cle=like.' + 'fin' + ':*', 'GET'));
  assert.doesNotThrow(() => garderEcritureEtat('qg_etat?on_conflict=cle', 'POST', [{ cle: 'robots:etat' }]));
  const { etatEcrire, etatEcrireSi } = await import('../api/_souvenirs.js');
  await assert.rejects(etatEcrire(F, {}), /réservée/);
  await assert.rejects(etatEcrireSi(F, {}, null), /réservée/);
  const { ecrireSiInchange } = await import('../api/_controle_controle.js');
  await assert.rejects(ecrireSiInchange(async () => [], F, {}, null), /réservée/);
  // statique : tout fichier de code qui écrit dans qg_etat appelle la garde
  const fs = await import('node:fs'); const path = await import('node:path');
  const racine = path.join(import.meta.dirname, '..'); const sans = [];
  const parcourir = (d) => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, n.name); if (n.isDirectory()) { if (!/node_modules|\.git/.test(n.name)) parcourir(p); } else if (/\.(m?js)$/.test(n.name)) { const t = fs.readFileSync(p, 'utf8'); if (t.split('\n').some((l) => /qg_etat/.test(l) && /method: '(POST|PATCH|DELETE)'|on_conflict=cle/.test(l)) && !/garderEcritureEtat|refuserClesFaits/.test(t) && !p.endsWith(path.join('api', '_faits.js'))) sans.push(path.relative(racine, p)); } } };
  for (const d of ['api', 'compta', 'robots', 'scripts', 'pc']) if (fs.existsSync(path.join(racine, d))) parcourir(path.join(racine, d));
  assert.deepEqual(sans, [], 'écrivains de qg_etat sans la garde commune');
});

test('lot base 2 (MOYEN des relectures 5 à 7) : garde sans échappement ni corps objet, fait par position avec empreinte du texte, fin datée réelle, montant de jeu jamais en texte', async () => {
  const { garderEcritureEtat, creerFaits, stockageMemoire, cleJeu } = await charger();
  const F = 'fin' + ':r:2025:2025-12-31T00:00:00Z';
  assert.throws(() => garderEcritureEtat(`qg_etat?cle=like.${encodeURIComponent('d\\oc:*')}`, 'DELETE'), /oblique/);
  assert.throws(() => garderEcritureEtat(`qg_etat?cle=in.(${encodeURIComponent('"\\fin:x"')})`, 'DELETE'), /oblique/);
  assert.throws(() => garderEcritureEtat('qg_etat?cle=eq.robots:etat', 'PATCH', { cle: F }), /réservée/);
  assert.throws(() => garderEcritureEtat('qg_etat?or=(cle.eq.x)', 'PATCH', [{ cle: 'leurre' }]), /sans clé nommée/);
  assert.throws(() => garderEcritureEtat('qg_etat?or=(cle.eq.x)', 'DELETE', [{ cle: 'leurre' }]), /sans clé nommée/);
  const f = creerFaits(stockageMemoire());
  await assert.rejects(f.ajouter([[`fait:fec:${SHA}:o12:v1`, { montant: 1 }]]), /texte_sha/);
  await f.ajouter([[`fait:fec:${SHA}:o12:v1`, { montant: 1, texte_sha: SHA }]]);
  await assert.rejects(f.ajouter([[`fait:fec:${SHA}:o13:v1`, { montant: 1, texte_sha: 'x' }]]), /type/);
  await assert.rejects(f.ajouter([[cleJeu('r', 2025, { total: '12.5' }), { total: '12.5' }]]), /centimes/);
  const j = cleJeu('r', 2025, { total: 1 });
  await f.ajouter([[j, { total: 1 }]]);
  await assert.rejects(f.ajouter([['fin' + ':r:2025:2025-02-30T00:00:00.000Z', { jeu: j }]]), /ISO réel/);
});
