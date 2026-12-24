// Lot mails-controle-1 (23/12/2026) : mails de la base comparés à Outlook, puis essai d'allègement sur une base Postgres jetable.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chownSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dossiersSurs, pageMails, verifierMails, idFixeValable } from '../api/_mails_controle.js';
import { comparer, essai, essaiEffacement, listerOutlook, memeTemoin, sommeJuste, sql, verifierIndex } from '../scripts/essai-allegement.mjs';
import { ecartsFonctions } from '../api/_schema.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const lire = (/** @type {string} */ f) => readFileSync(join(RACINE, f), 'utf8');
const ID = (/** @type {any} */ n) => 'AAkA' + 'x'.repeat(60) + String(n).padStart(6, '0');
const G = 'https://graph.microsoft.com/v1.0';
/** Outlook simulé. @param {(u: string, o: any) => any} f */
const outlook = (f) => { const vus = /** @type {any[]} */ ([]); globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u, /** @type {any} */ o) => {
  vus.push({ u: String(u), o }); const r = f(String(u), o); const s = r && r.status ? r.status : 200;
  return { ok: s < 400, status: s, headers: { get: () => (r && r.attente) || null }, json: async () => (r && r.corps !== undefined ? r.corps : r) };
}); return vus; };

test('dossiers : corbeille, indésirables, brouillons, envoi et leurs sous-dossiers à toute profondeur sont à part ; pages suivies', async () => {
  const arbre = /** @type {Record<string, any[]>} */ ({ arch: [{ id: 'arch-1', childFolderCount: 0 }], poub: [{ id: 'poub-1', childFolderCount: 1 }], 'poub-1': [{ id: 'poub-2', childFolderCount: 0 }] });
  const rep = (/** @type {string} */ u) => {
    const k = /mailFolders\/(\w+)\?\$select=id$/.exec(u); if (k) return { id: { deleteditems: 'poub', junkemail: 'junk', drafts: 'brou', outbox: 'envoi' }[k[1]] };
    const e = /mailFolders\/([\w-]+)\/childFolders/.exec(u); if (e) return { value: arbre[e[1]] };
    if (u.includes('skip=5')) return { value: [{ id: 'arch', childFolderCount: 1 }, { id: 'envoi' }] };
    return { value: [{ id: 'poub', childFolderCount: 1 }, { id: 'junk' }, { id: 'brou' }, { id: 'recu' }], '@odata.nextLink': G + '/me/mailFolders?skip=5' };
  };
  const vus = outlook(rep);
  assert.deepEqual((await dossiersSurs('jeton')).surs, ['arch', 'arch-1', 'recu']);
  assert.ok(vus.filter((v) => v.u.includes('childFolderCount')).every((v) => v.u.includes('includeHiddenFolders=true')));
  outlook((u) => (u.includes('poub-1/childFolders') ? { value: null } : rep(u)));
  await assert.rejects(dossiersSurs('jeton'), /illisibles/);
  outlook((u) => (u.includes('skip=5') ? { value: [] } : rep(u)));
  await assert.rejects(dossiersSurs('jeton'), /incomplets/, 'un dossier à part manque dans la liste');
});

test('page : identifiant fixe demandé à chaque page ; page illisible, identifiant ordinaire ou adresse étrangère refusés', async () => {
  let vus = outlook(() => ({ '@odata.count': 2, value: [{ id: ID(1), parentFolderId: 'recu' }, { id: ID(2), parentFolderId: 'poub' }], '@odata.nextLink': G + '/me/messages?$skip=1000' }));
  const p = await pageMails('jeton', '');
  assert.deepEqual(p, { ok: true, compte: 2, mails: [[ID(1), 'recu'], [ID(2), 'poub']], suite: G + '/me/messages?$skip=1000' });
  await pageMails('jeton', p.suite || '');
  assert.equal(vus.length, 2); assert.ok(vus.every((v) => v.o.headers.Prefer === 'IdType="ImmutableId"' && (v.o.method || 'GET') === 'GET'));
  vus = outlook(() => ({}));
  for (const u of ['https://ailleurs.example/v1.0/me/messages?', G + '/me/messages/../sendMail?', G + '.ailleurs.example/me/messages?', 'http://graph.microsoft.com/v1.0/me/messages?']) await assert.rejects(pageMails('jeton', u), /suite refusée/);
  assert.equal(vus.length, 0, 'le jeton n’est jamais parti');
  for (const d of [{}, { value: [] }, { '@odata.count': 1, value: [{ id: 'AAMkordinaire' + 'x'.repeat(40), parentFolderId: 'a' }] }, { '@odata.count': 1, value: [{ id: ID(1) }] }]) { outlook(() => d); await assert.rejects(pageMails('jeton', '')); }
  outlook(() => ({ status: 403, corps: { error: { message: 'Mail de Paul Faux' } } }));
  await assert.rejects(pageMails('jeton', ''), (e) => /Outlook 403/.test(String(e)) && !/Paul/.test(String(e)));
});

test('un par un : 404 = absent ; dossier rendu ; autre réponse = non vérifié, jamais absent', async () => {
  let n = 0;
  outlook((u, o) => { n++; return { responses: JSON.parse(o.body).requests.map((/** @type {any} */ r) => (r.id === '0' ? { id: '0', status: 404, body: { error: { code: 'ErrorItemNotFound' } } } : r.id === '1' ? { id: '1', status: 200, body: { id: ID(1), parentFolderId: 'recu' } } : r.id === '2' ? { id: '2', status: 429 } : { id: '3', status: 404, body: { error: { code: 'MailboxNotFound' } } })) }; });
  assert.deepEqual((await verifierMails('jeton', [ID(0), ID(1), ID(2), ID(3)])).etats, [0, 'recu', null, null]); assert.ok(n > 1 && n <= 12, 'redemandé, mais pas sans fin');
  await assert.rejects(verifierMails('jeton', []), /refusés/); await assert.rejects(verifierMails('jeton', ['../sendMail']), /refusés/);
  assert.ok(!idFixeValable('AAMk' + 'x'.repeat(100)) && idFixeValable(ID(1)));
});

test('lecture d’Outlook seulement : le module n’écrit ni dans la base ni dans Outlook', () => {
  const m = lire('api/_mails_controle.js');
  assert.doesNotMatch(m, /qg_|etatEcrire|ecrireEtat|supabase|rest\/v1|'(PATCH|PUT|DELETE)'/i);
  assert.deepEqual([...m.matchAll(/^import (.*) from/gm)].map((x) => x[1]), ['{ jetonServeur }', '{ G }', '{ DOSSIERS_CONNUS }']);
  assert.equal((m.match(/method: 'POST'/g) || []).length, 1); assert.match(m, /\$batch', \{ method: 'POST'/); assert.match(m, /method: 'GET', url: `\/me\/messages\//);
});

test('liste : doublons dans deux dossiers = corbeille ; moins de 99 % = arrêt ; dossier devenu à part = à part', async () => {
  const lancer = (/** @type {any[]} */ mails, /** @type {number} */ compte, surs2 = ['recu', 'arch']) => { let d = 0; const dit = /** @type {string[]} */ ([]); return listerOutlook(async (q) => (q.etape === 'dossiers' ? { surs: d++ ? surs2 : ['recu', 'arch'] } : q.suite ? { mails: mails.slice(1), suite: null } : { compte, mails: mails.slice(0, 1), suite: 's' }), (t) => dit.push(t)); };
  const r = await lancer([[ID(1), 'recu'], [ID(2), 'arch'], [ID(1), 'poub'], [ID(3), 'inconnu']], 3);
  assert.deepEqual([...r.mails.values()], [false, true, false]);
  assert.deepEqual([...(await lancer([[ID(1), 'recu'], [ID(2), 'arch']], 2, ['recu'])).mails.values()], [true, false]);
  await assert.rejects(lancer([[ID(1), 'recu'], [ID(1), 'recu'], [ID(1), 'recu']], 3), /incomplet/, 'des doublons ne comptent pas');
});

test('robot : seulement sur le choix ; sans lui, copie en clair effacée comme avant ; jamais envoyée', () => {
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.match(y, /allegement:\n\s+description: .*\n\s+type: boolean\n\s+default: false/);
  assert.match(y, /if: \$\{\{ !cancelled\(\) && inputs\.allegement && !inputs\.retrait && steps\.export\.outcome == 'success' \}\}\n\s+env:\n\s+PGHOST: localhost[\s\S]*?run: node scripts\/essai-allegement\.mjs export-brut/);
  assert.match(y, /if: \$\{\{ always\(\) && inputs\.allegement \}\}\n\s+run: rm -rf export-brut/);
  assert.match(y, /ALLEGEMENT: \$\{\{ inputs\.allegement \}\}[\s\S]*\[ "\$\{ALLEGEMENT:-\}" = true \] \|\| rm -rf export-brut/);
  assert.doesNotMatch(y, /path: export-brut/);
});

// ---------- l'essai entier, sur une base Postgres jetable ----------
const tmp = mkdtempSync(join(tmpdir(), 'qg-allege-'));
const racinePg = '/usr/lib/postgresql', bin = existsSync(racinePg) ? readdirSync(racinePg).sort().reverse().map((v) => join(racinePg, v, 'bin')).find((d) => existsSync(join(d, 'initdb'))) || '' : '';
const root = process.getuid && process.getuid() === 0, donnees = join(tmp, 'd'), journal = join(tmp, 'log');
const pg = (/** @type {string} */ p, /** @type {string[]} */ a) => execFileSync(root ? 'runuser' : join(bin, p), root ? ['-u', 'postgres', '--', join(bin, p), ...a] : a, { stdio: 'ignore' });
let lancee = false;
const base = (/** @type {string} */ nom) => {
  assert.ok(bin, 'Postgres introuvable : installer postgresql');
  if (!lancee) {
    if (root) { const i = (/** @type {string} */ o) => Number(execFileSync('id', [o, 'postgres'], { encoding: 'utf8' })); chownSync(tmp, i('-u'), i('-g')); }
    pg('initdb', ['-D', donnees, '-A', 'trust', '-U', 'qg']); pg('pg_ctl', ['-D', donnees, '-o', `-k ${tmp} -p 5497 -c listen_addresses=`, '-l', journal, '-w', 'start']); lancee = true;
    Object.assign(process.env, { PGHOST: tmp, PGPORT: '5497', PGUSER: 'qg' });
  }
  process.env.PGDATABASE = 'postgres'; sql('base', `create database ${nom} template template0 encoding 'UTF8' lc_collate 'C' lc_ctype 'C'`); process.env.PGDATABASE = nom;
};
after(() => { try { if (lancee) pg('pg_ctl', ['-D', donnees, '-m', 'immediate', 'stop']); } catch { /* arrêtée */ } rmSync(tmp, { recursive: true, force: true }); });

const MAINTENANT = Date.parse('2026-12-23T08:00:00Z'), VIEUX = '2026-01-05T08:00:00+00:00', RECENT = '2026-12-20T08:00:00+00:00', PILE = '2026-09-24T08:00:00+00:00';
const corps = 'Bonjour, voici le détail du chantier fictif. '.repeat(20);
const mail = (/** @type {string} */ id, /** @type {string | null} */ quand, plus = {}) => ({ id: 'mail:' + id, source: 'mail_recu', titre: 'Objet é ' + id.slice(-3), personnes: 'Paul Faux <paul@exemple.invalid>', texte: corps, quand, lien: null, meta: { mail_id: id }, refs: '', fiche_id: null, lien_score: 0.5, maj: VIEUX, ...plus });
const LIGNES = [
  mail(ID(1), VIEUX), mail(ID(2), VIEUX), mail(ID(3), VIEUX), mail(ID(4), RECENT), mail(ID(5), PILE), mail(ID(6), null), mail('AAMk' + 'y'.repeat(100), VIEUX),
  mail(ID(15), VIEUX, { source: 'mail_envoye' }), mail(ID(7), '2024-06-03T08:00:00+00:00', { source: 'mail_envoye', texte: 'Pièces jointes : a.pdf, b.pdf\n' + corps, meta: { pieces_jointes: ['a.pdf'] } }),
  mail(ID(8), VIEUX, { texte: 'Pièces jointes : a.pdf', meta: { pieces_jointes: ['a.pdf'] } }), mail(ID(9), VIEUX, { texte: 'Pièces jointes : dit dans le corps\nsuite' }), mail(ID(10), VIEUX, { texte: '' }),
  mail(ID(11), VIEUX, { source: 'mail_pub' }), mail(ID(12), VIEUX, { texte: 'code •••• ' + corps }), mail(ID(13), VIEUX), mail(ID(14), VIEUX),
  { ...mail('z', VIEUX), id: 'fichier:1', source: 'document' }];
const copie = (/** @type {string} */ nom, lignes = LIGNES) => { const d = join(tmp, nom); mkdirSync(d); writeFileSync(join(d, 'qg_memoire.jsonl'), lignes.map((l) => JSON.stringify(l)).join('\n') + '\n'); writeFileSync(join(d, 'qg_discussions.jsonl'), JSON.stringify({ id: 'd1', titre: 't', resume: '', faits: ['f'], echanges: [], sujets: '', debut: VIEUX, maj: VIEUX, origine: 'claude' }) + '\n'); return d; };
// Outlook : 1, 7 à 12 dans un dossier ordinaire, 3 en corbeille ; absents de la liste : 2 (effacé), 13 (sauté, retrouvé), 14 (pas de réponse)
const demander = async (/** @type {any} */ q) => {
  if (q.etape === 'dossiers') return { surs: ['recu'] };
  if (q.etape === 'verifier') return { etats: q.ids.split(',').map((/** @type {string} */ i) => (i === ID(2) ? 0 : i === ID(13) ? 'recu' : null)) };
  return { compte: 11, mails: [1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15].map((n) => [ID(n), 'recu']).concat([[ID(3), 'poub']]), suite: null };
};

test('essai entier : classes justes, seuls les vieux mails présents perdent leur texte, tout le reste identique', async () => {
  base('essai1'); const dit = /** @type {string[]} */ ([]);
  const r = await essai(copie('c1'), { demander, dire: (t) => dit.push(t), maintenant: MAINTENANT });
  assert.deepEqual(r.classes, { total: 12, present: 8, a_part: 1, absent: 1, non_verifie: 1, forme_inconnue: 1 });
  const texte = (/** @type {string} */ id) => sql('lu', `select texte from qg_memoire where id = 'mail:${id}'`);
  for (const n of [1, 9, 10, 12, 13]) assert.equal(texte(ID(n)), '', String(n));
  assert.equal(texte(ID(7)), 'Pièces jointes : a.pdf, b.pdf'); assert.equal(texte(ID(8)), 'Pièces jointes : a.pdf');
  for (const n of [2, 3, 4, 5, 6, 11, 14, 15]) assert.equal(texte(ID(n)), corps.trim(), String(n));
  assert.equal(texte('AAMk' + 'y'.repeat(100)), corps.trim());
  const j = dit.join('\n');
  assert.match(j, /masqué dans la copie .*: 1\b/);
  assert.deepEqual(r.fait, { trouves: 8, gardes: 1, retires: 5, caracteres: r.fait.caracteres }); assert.equal(r.presents.length, 8);
  assert.equal(sql('marques', "select string_agg(right(id, 2), ',' order by id) from qg_memoire where meta->>'texte_retire' = 'true'"), '01,07,09,12,13');
  // total retiré = textes des mails 1, 7, 9, 12, 13, moins la ligne des pièces jointes du 7
  const retire = [1, 7, 9, 12, 13].reduce((s, n) => s + LIGNES.find((l) => l.id === 'mail:' + ID(n))?.texte.length, 0) - 'Pièces jointes : a.pdf, b.pdf'.length;
  assert.match(j, new RegExp(`texte retiré : 5 mails, ${retire} caractères ; déjà sans texte : 2 ; mails envoyés gardés entiers : 1`));
  assert.doesNotMatch(j, /Paul|exemple|AAkA|Objet|chantier/);
  await assert.rejects(essai(copie('c1b'), { demander, maintenant: MAINTENANT }), /contient déjà une mémoire/);
});

test('ligne fautive : arrêt avant toute mesure, rien de son texte ni dans l’erreur, ni dans le journal du serveur', async () => {
  const mauvais = copie('c2'); writeFileSync(join(mauvais, 'qg_memoire.jsonl'), JSON.stringify(LIGNES[0]) + '\n{"id":"mail:x","titre":"Paul Faux", cassé\n');
  base('essai2');
  await assert.rejects(essai(mauvais, { demander, dire: () => {} }), (e) => /étape « qg_memoire restaurée » ratée \(22P02\)/.test(String(e)) && !/Paul/.test(String(e)));
  base('essai3'); await assert.rejects(essai(copie('c3', [LIGNES[0], LIGNES[0]]), { demander, dire: () => {} }), /23505/);
  base('essai4'); await assert.rejects(essai(copie('c4', [/** @type {any} */ ({ ...LIGNES[0], nouvelle: 'Paul' })]), { demander, dire: () => {} }), /colonnes inconnues 1/);
  assert.doesNotMatch(readFileSync(journal, 'utf8'), /Paul|cassé|exemple/);
});

test('Outlook saturé ou muet : attente dite respectée, sous-demandes refusées redemandées, jamais bloqué', async () => {
  const vrai = globalThis.setTimeout, pauses = /** @type {number[]} */ ([]);
  globalThis.setTimeout = /** @type {any} */ ((/** @type {any} */ f, /** @type {number} */ ms) => { pauses.push(ms); return vrai(f, 0); });
  try {
    let n = 0; outlook(() => (n++ ? { '@odata.count': 1, value: [{ id: ID(1), parentFolderId: 'recu' }] } : { status: 429, attente: '7' }));
    assert.equal((await pageMails('jeton', '')).compte, 1); assert.deepEqual(pauses, [7000]);
    n = 0; outlook(() => (n++ ? { '@odata.count': 1, value: [] } : { status: 503 })); assert.equal((await pageMails('jeton', '')).compte, 1);
    outlook(() => ({ status: 429, attente: '60' })); await assert.rejects(pageMails('jeton', ''), /Outlook 429/);
    // quatre réponses à la fois seulement : tous finissent vérifiés
    const vus = outlook((u, o) => ({ responses: JSON.parse(o.body).requests.map((/** @type {any} */ r, /** @type {number} */ i) => (i < 4 ? { id: r.id, status: 200, body: { id: ID(r.id), parentFolderId: 'recu' } } : { id: r.id, status: 429, headers: { 'Retry-After': '2' } })) }));
    pauses.length = 0; assert.deepEqual((await verifierMails('jeton', Array.from({ length: 20 }, (_, i) => ID(i)))).etats, Array(20).fill('recu')); assert.deepEqual(pauses, [2000, 2000, 2000, 2000]);
    assert.ok(vus.every((v) => v.o.signal instanceof AbortSignal && JSON.parse(v.o.body).requests.every((/** @type {any} */ r) => r.headers.Prefer === 'IdType="ImmutableId"')));
    outlook((u, o) => ({ responses: [{ id: '0', status: 200, body: { id: ID(99), parentFolderId: 'recu' } }] })); assert.deepEqual((await verifierMails('jeton', [ID(0)])).etats, [null], 'autre identifiant rendu');
  } finally { globalThis.setTimeout = vrai; }
});

test('gardes de l’essai : retrouvé en corbeille = à part, compte de fin, lignes différentes, index manquant', async () => {
  base('essai5');
  const r = await essai(copie('c5'), { maintenant: MAINTENANT, dire: () => {}, demander: async (q) => (q.etape === 'verifier' ? { etats: q.ids.split(',').map((/** @type {string} */ i) => (i === ID(13) ? 'poub' : 'inconnu')) } : demander(q)) });
  assert.deepEqual(r.classes, { total: 12, present: 7, a_part: 4, forme_inconnue: 1 }); assert.equal(sql('lu', `select texte from qg_memoire where id = 'mail:${ID(13)}'`), corps.trim());
  assert.throws(() => comparer('x', 3, 2, 0, 0), /ÉCHEC/); assert.throws(() => comparer('x', 3, 3, 0, 1), /ÉCHEC/); assert.throws(() => comparer('x', 0, 0, 0, 0), /ÉCHEC/); comparer('x', 3, 3, 0, 0);
  sql('retire', 'drop index qg_memoire_parent'); assert.throws(verifierIndex, /index différents/);
  let p = 0; await assert.rejects(listerOutlook(async (q) => (q.etape === 'dossiers' ? { surs: ['recu'] } : { compte: p++ ? 5 : 1, mails: [[ID(1), 'recu']], suite: null }), () => {}), /incomplet/);
  await assert.rejects(listerOutlook(async (q) => (q.etape === 'dossiers' ? { surs: ['recu'] } : { compte: 1, mails: [['x\n\\.', 'recu']], suite: null }), () => {}), /identifiant de mail illisible/);
  assert.throws(() => sommeJuste({ present: 2, absent: 1 }, 4), /somme/); sommeJuste({ present: 2, absent: 1 }, 3);
  assert.throws(() => memeTemoin('3 a', '3 b'), /devait être gardée/); memeTemoin('3 a', '3 a');
});

test('fonction de la base : dates trop larges refusées, à blanc rien écrit, rejouée sans effet, appelable par le serveur seulement', () => {
  base('essai6'); sql('tables', readFileSync(join(RACINE, 'docs/schema-memoire-vraie.sql'), 'utf8'));
  const f = lire('docs/fonctions-memoire.sql').split('CREATE OR REPLACE FUNCTION public.qg_mails_cites')[0], i = f.indexOf('CREATE OR REPLACE FUNCTION public.qg_alleger_mails');
  sql('rôles et fonction', 'create role anon; create role authenticated; create role service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;\n' + f.slice(i));
  for (const [r, bon] of [['anon', 'f'], ['authenticated', 'f'], ['service_role', 't']]) assert.equal(sql('droits', `select has_function_privilege('${r}', oid, 'execute') from pg_proc where proname = 'qg_alleger_mails'`), bon, r);
  // même texte que celui rendu par la base (contrôle de nuit)
  assert.deepEqual(ecartsFonctions({ qg_alleger_mails: sql('texte', "select pg_get_functiondef(oid) from pg_proc where proname = 'qg_alleger_mails'") }, f.slice(i)), []);
  const t = (/** @type {string} */ x) => `'${x}'::timestamptz`, vieux = "now() - interval '91 days'", garde = "'2020-01-01'::timestamptz";
  const appel = (/** @type {string} */ l, /** @type {string} */ g, /** @type {boolean} */ e, ids = `array['${ID(1)}', '${ID(2)}', '${ID(3)}', '${ID(4)}', '${ID(5)}']`) => JSON.parse(sql('appel', `select public.qg_alleger_mails(${ids}, ${l}, ${g}, ${e})`));
  sql('lignes', `insert into qg_memoire (id, source, titre, texte, quand, meta) values ('mail:${ID(1)}', 'mail_recu', 't', 'corps', ${t('2024-01-01')}, '{"garder_texte": true, "a": 1}'), ('mail:${ID(2)}', 'mail_envoye', 't', 'corps', ${t('2024-01-01')}, '{}'),
    ('mail:${ID(3)}', 'mail_recu', 't', 'corps', now() - interval '89 days', '{}'), ('mail:${ID(4)}', 'mail_pub', 't', 'corps', ${t('2024-01-01')}, '{}'), ('mail:${ID(6)}', 'mail_recu', 't', 'corps', ${t('2024-01-01')}, '{}')`);
  for (const [l, g] of [["now() - interval '89 days'", garde], ['null', garde], [vieux, 'null'], [vieux, "now() - interval '1 month'"], [vieux, "(date_trunc('year', now() at time zone 'Europe/Paris') - interval '11 months') at time zone 'Europe/Paris'"]]) assert.throws(() => appel(l, g, true), /22023/);
  assert.throws(() => appel(vieux, garde, true, "array(select 'x' || g from generate_series(1, 1001) g)"), /22023/);
  const { base: taille, ...n } = appel(vieux, garde, false); assert.ok(taille > 1e6); assert.deepEqual(n, { trouves: 2, gardes: 1, retires: 1, caracteres: 5 });
  assert.equal(sql('rien écrit', "select count(*) from qg_memoire where texte = 'corps'"), '5');
  assert.equal(appel(vieux, garde, true).retires, 1); assert.equal(appel(vieux, garde, true).retires, 0);
  assert.equal(sql('lu', "select string_agg(right(id, 1), '' order by id) from qg_memoire where texte = 'corps'"), '2346');
  assert.equal(sql('lu', `select meta::text from qg_memoire where id = 'mail:${ID(1)}'`), '{"a": 1, "texte_retire": true}');
});

test('jamais sur la vraie base : hôte distant refusé, par le programme aussi', () => {
  const h = process.env.PGHOST; process.env.PGHOST = 'db.exemple.invalid';
  try { assert.throws(() => sql('x', 'select 1'), /sur cette machine/); process.env.PGHOST = '/tmp/rien,db.exemple.invalid'; assert.throws(() => sql('x', 'select 1'), /sur cette machine/); } finally { if (h) process.env.PGHOST = h; else delete process.env.PGHOST; }
  const r = spawnSync('node', ['scripts/essai-allegement.mjs', tmp], { cwd: RACINE, env: { ...process.env, PGHOST: 'db.exemple.invalid' }, encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stderr, /sur cette machine/);
});

// ---------- lot mails-vieux-1 : effacement des vieilles copies sans dossier ----------
const FONCTIONS_SQL = lire('docs/fonctions-memoire.sql'), CONV = (/** @type {number} */ n) => 'AAQk' + String(n).padStart(60, 'c') + '=';
const tablesQg = () => sql('tables', readFileSync(join(RACINE, 'docs/schema-coeur.sql'), 'utf8'));
const fonctions = () => sql('fonctions', "do $$ begin create role anon; create role authenticated; create role service_role; exception when duplicate_object then null; end $$;\nalter default privileges in schema public grant execute on functions to anon, authenticated, service_role;\n" + FONCTIONS_SQL.slice(FONCTIONS_SQL.indexOf('CREATE OR REPLACE FUNCTION public.qg_mails_cites')));
const vieux = (/** @type {number} */ n, plus = {}) => mail(ID(n), VIEUX, { titre: 'Objet numéro ' + n, texte: '', meta: { texte_retire: true, conv: CONV(n), mail_id: ID(n) }, ...plus });
const poser = (/** @type {any[]} */ l) => sql('lignes', l.map((x) => `insert into qg_memoire (id, source, titre, texte, personnes, quand, lien, meta, fiche_id) select id, source, titre, texte, personnes, quand, lien, meta, fiche_id from jsonb_populate_record(null::qg_memoire, $j$${JSON.stringify(x)}$j$);`).join('\n'));
const ENVOYES = '2024-12-31T23:00:00Z', LIMITE = "now() - interval '90 days'";
const reste = () => sql('reste', "select string_agg((right(id, 3)::int)::text, ',' order by id) from qg_memoire where id like 'mail:AAkA%'");

test('effacement : seules les vieilles copies marquées, sans dossier, sans citation ni jumelle liée partent ; à blanc rien ; rejoué sans effet', () => {
  base('vieux1'); sql('mémoire', readFileSync(join(RACINE, 'docs/schema-memoire-vraie.sql'), 'utf8')); tablesQg(); fonctions();
  for (const f of ['qg_mails_cites', 'qg_effacer_mails']) {
    for (const [r, bon] of [['anon', 'f'], ['authenticated', 'f'], ['service_role', 't']]) assert.equal(sql('droits', `select has_function_privilege('${r}', oid, 'execute') from pg_proc where proname = '${f}'`), bon, f + r);
    assert.deepEqual(ecartsFonctions({ [f]: sql('texte', `select pg_get_functiondef(oid) from pg_proc where proname = '${f}'`) }, /** @type {any} */ (new RegExp(`CREATE OR REPLACE FUNCTION public\\.${f}\\([\\s\\S]*?\\$function\\$[\\s\\S]*?\\$function\\$;`).exec(FONCTIONS_SQL))[0]), []);
  }
  poser([vieux(101), vieux(102, { fiche_id: 'F1' }), vieux(103, { source: 'mail_envoye', quand: '2025-01-05T08:00:00Z' }), vieux(104, { meta: { conv: CONV(104) } }), vieux(105, { quand: new Date(Date.now() - 89 * 86400000).toISOString() }),
    vieux(106), vieux(107), vieux(108), vieux(109), vieux(110), vieux(111, { titre: 'RE: TR: Votre devis de toiture' }), vieux(112, { titre: 'Court' }), vieux(113, { fiche_id: 'F2', quand: '2026-02-01T08:00:00Z', meta: { texte_retire: true, conv: CONV(7) } }),
    vieux(114, { quand: '2026-02-01T08:00:00Z', meta: { texte_retire: true, conv: CONV(7) } }), vieux(115, { source: 'mail_pub' }), vieux(116, { quand: '2026-02-01T08:00:00Z' }), vieux(117, { source: 'mail_envoye', quand: '2024-06-01T08:00:00Z' }), { ...vieux(118), id: 'fichier:118', source: 'document' }, vieux(119, { quand: null })]);
  sql('gestes', `insert into qg_taches (cle, titre, source_id) values ('a', 'x', 'outlook:${ID(106)}'); insert into qg_relances (cle, objet, conversation_id, envoye_le) values ('b', 'y', '${CONV(107)}', current_date);
insert into qg_questions (cle, texte, action, contexte) values ('c', 'z', '{}', '{"mail_id": "${ID(108)}"}');`);
  const tous = Array.from({ length: 19 }, (_, i) => ID(101 + i)), sqlListe = (/** @type {string[]} */ l) => (l.length ? `array[${l.map((x) => `'${x}'`).join(', ')}]` : "'{}'::text[]");
  const appel = (/** @type {boolean} */ ecrire, o = {}) => { const x = { ids: tous, cites: [ID(109), CONV(110)], titres: ['votre devis de toiture', 'court'], limite: LIMITE, envoyes: `'${ENVOYES}'`, ...o };
    return JSON.parse(sql('appel', `select public.qg_effacer_mails(${sqlListe(x.ids)}, ${x.cites ? sqlListe(x.cites) : 'null'}, ${sqlListe(x.titres)}, ${x.limite}, ${x.envoyes}, ${ecrire})`)); };
  for (const o of [{ limite: "now() - interval '89 days'" }, { limite: 'null' }, { envoyes: 'null' }, { envoyes: "now()::text" .replace('::text', '') }, { cites: null }, { ids: Array(1001).fill('x') }]) assert.throws(() => appel(true, o), /22023/, JSON.stringify(o).slice(0, 60));
  const attendu = { trouves: 15, lies: 2, envoyes: 1, sans_marque: 1, attente: 0, cites: 6, jumelles: 1, effaces: 4 };
  const { base: taille, ...n } = appel(false); assert.ok(taille > 1e6); assert.deepEqual(n, attendu); assert.equal(reste().split(',').length, 18);
  assert.equal(appel(true).effaces, 4); assert.equal(reste(), '102,103,104,105,106,107,108,109,110,111,113,114,115,119'); assert.equal(sql('document', "select count(*) from qg_memoire where id = 'fichier:118'"), '1');
  const { base: b2, ...n2 } = appel(true); assert.ok(b2); assert.deepEqual(n2, { ...attendu, trouves: 11, effaces: 0 });
});

test('effacement : la plus ancienne attente ouverte recule la limite ; un dossier lié pendant l’attente du verrou sauve la ligne', async () => {
  base('vieux2'); sql('mémoire', readFileSync(join(RACINE, 'docs/schema-memoire-vraie.sql'), 'utf8')); tablesQg(); fonctions();
  poser([vieux(101, { quand: '2026-02-01T08:00:00Z' }), vieux(102, { quand: '2026-02-20T08:00:00Z' }), vieux(103, { quand: '2026-01-01T08:00:00Z' })]);
  sql('attente', "insert into qg_relances (cle, objet, envoye_le) values ('b', 'y', '2026-02-10')");
  const f = (/** @type {number[]} */ n) => `select public.qg_effacer_mails(array[${n.map((x) => `'${ID(x)}'`).join(', ')}], '{}', '{}', ${LIMITE}, '${ENVOYES}', true)`;
  assert.equal(JSON.parse(sql('appel', f([101, 102]))).attente, 1); assert.equal(reste(), '102,103');
  // attente ouverte sans date d'envoi : sa création compte
  sql('attente', "update qg_relances set envoye_le = null, cree_le = '2026-02-10'"); assert.equal(JSON.parse(sql('appel', f([102]))).attente, 1); sql('attente', "update qg_relances set envoye_le = '2026-02-10'");
  const { spawn } = await import('node:child_process');
  for (const [n, geste] of /** @type {[number, string][]} */ ([[103, "fiche_id = 'F9'"], [104, "meta = meta - 'texte_retire'"], [105, "source = 'mail_envoye', quand = '2025-06-01'"], [106, 'quand = now()']])) {
    if (n > 103) poser([vieux(n, { quand: '2026-01-01T08:00:00Z' })]);
    const p = spawn('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1'], { env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    p.stdin.end(`begin; update qg_memoire set ${geste} where id = 'mail:${ID(n)}';\n\\echo pose\nselect pg_sleep(1); commit;\n`);
    await new Promise((ok) => p.stdout.once('data', ok));
    const r = JSON.parse(sql('appel', f([n]))); await new Promise((ok) => (p.exitCode === null ? p.once('close', ok) : ok(0)));
    assert.equal(r.effaces, 0, geste); assert.ok(reste().split(',').includes(String(n)), geste);
  }
});

test('citations : toutes les tables, identifiants codés décodés, numéros, titres ; caches exclus, adresses pas prises pour des numéros', () => {
  base('vieux3'); sql('mémoire', readFileSync(join(RACINE, 'docs/schema-memoire-vraie.sql'), 'utf8')); tablesQg(); fonctions();
  const code = 'AAMk' + 'z'.repeat(50) + '%2B' + 'z'.repeat(10) + '%2Fz%3D';
  poser([{ ...vieux(120), id: 'notion:1', source: 'fiche', titre: 'Une fiche', texte: 'voir https://exemple.invalid/?ItemID=' + code, meta: {} }, { ...vieux(121), id: 'x', source: 'document', texte: ID(121), meta: {} }, vieux(122)]);
  sql('gestes', `insert into qg_taches (cle, titre, source_id) values ('a', 'Payer la note', 'mail:<Num.1@serveur.invalid>'), ('b', 'Rien', null); insert into qg_questions (cle, texte, action, contexte) values ('c', 'z', '{}', '{"objet": "Bail signé", "de": "Paul <paul@exemple.invalid>", "fil": "${CONV(3)}"}');
insert into qg_etat values ('cache-robot:fouille:1', '{"m": "${ID(130)}"}'), ('listefichiers', '{"m": "${ID(131)}"}'), ('regle-mail:a@exemple.invalid', '{}'), ('sites', '[{"m": "${ID(132)}"}]'), ('cibler', '{"trouve": "${ID(133)}"}');`);
  const l = Array.from({ length: 13 }, (_, i) => JSON.parse(sql('cites', `select public.qg_mails_cites(${i})`))), p = l.flat(), par = (/** @type {string} */ t) => p.filter((/** @type {any} */ x) => x.t === t);
  assert.deepEqual(par('taches'), [{ t: 'taches', jetons: [], numeros: ['Num.1@serveur.invalid'], titres: ['Payer la note'] }]);
  assert.deepEqual(par('questions'), [{ t: 'questions', jetons: [CONV(3)], numeros: [], titres: ['Bail signé'] }]);
  assert.deepEqual(par('memoire'), [{ t: 'memoire', jetons: ['AAMk' + 'z'.repeat(50) + '_' + 'z'.repeat(10) + '-z='], numeros: [], titres: ['Une fiche'] }]);
  assert.deepEqual(par('etat').flatMap((/** @type {any} */ x) => x.jetons).sort(), [ID(132), ID(133)]); assert.equal(p.length, 5);
  assert.throws(() => sql('cites', 'select public.qg_mails_cites(13)'), /22023/);
  // chaque table est lue ; chaque forme écrite par l'appli est reconnue ; une adresse après un nom n'est pas un numéro
  sql('vide', 'delete from qg_taches; delete from qg_questions; delete from qg_etat; delete from qg_memoire');
  sql('gestes', `insert into qg_relances (cle, objet, ferme_par, conversation_id) values ('r', 'x', '<ferme@s.invalid>', '${CONV(1)}'); insert into qg_historique (table_nom, action, apres) values ('t', 'a', '{"m": "${ID(141)}"}');
insert into qg_mails_suivis (internet_id, sens) values ('<suivi@s.invalid>', 'recu'); insert into qg_dossiers (id, cle, titre, objectif_fin, ou_on_en_est) values (gen_random_uuid(), 'd', 'x', 'fin', '${ID(142)}');
insert into qg_pieces (id, nom) values ('p', '${ID(143)}'); insert into qg_discussions (id, titre) values ('disc', '${ID(144)}');
insert into qg_questions (cle, texte, action, contexte) values ('rdv:<rdv@s.invalid>:nouveau:2026-01-02:', 'z', '{}', '{"qui": "Paul <paul@s.invalid>"}'), ('envoi-tache:<et@s.invalid>:7', 'z', '{}', '{}'), ('q3', 'z', '{"mail": "<doute@s.invalid>"}', '{"mail_id": "<mi@s.invalid>"}');
insert into qg_etat values ('e1', '{"message": "nu@s.invalid", "u": "https://x.invalid/me/messages/${ID(145)}/attachments", "v": "AAMk${'z'.repeat(50)}%2b%3d"}');`);
  const q = Array.from({ length: 13 }, (_, i) => JSON.parse(sql('cites', `select public.qg_mails_cites(${i})`))).flat();
  assert.deepEqual(q.flatMap((x) => x.numeros).sort(), ['doute', 'et', 'ferme', 'mi', 'nu', 'rdv', 'suivi'].map((x) => x + '@s.invalid'));
  assert.deepEqual(q.flatMap((x) => x.jetons).sort(), [CONV(1), 'AAMk' + 'z'.repeat(50) + '_=', ...[141, 142, 143, 144, 145].map(ID)].sort());
});

test('essai de l’effacement sur la copie : même fonction, lignes gardées identiques, remise prouvée', async () => {
  base('vieux4'); tablesQg(); const dit = /** @type {string[]} */ ([]);
  const r = await essai(copie('v4'), { demander, dire: (t) => dit.push(t), maintenant: MAINTENANT, citations: { cites: [ID(9)], titres: [] } });
  assert.deepEqual(r.efface && r.efface.fait, { trouves: 8, lies: 0, envoyes: 1, sans_marque: 2, attente: 0, cites: 1, jumelles: 0, effaces: 4 });
  const j = dit.join('\n'); assert.match(j, /lignes : 17 avant, 13 après/); assert.match(j, /taille sans les vieilles copies/); assert.match(j, /remises depuis la copie, identiques, dont 1 avec un passage masqué/);
  assert.equal(sql('remises', 'select count(*) from qg_memoire'), '17');
  // la règle est recontrôlée sans la fonction : une fonction qui oublierait les citations ferait échouer l'essai
const f = lire('docs/fonctions-memoire.sql'), bonne = f.slice(f.indexOf('CREATE OR REPLACE FUNCTION public.qg_effacer_mails'), f.indexOf('revoke all on function public.qg_effacer_mails')).trim().replace(/;$/, ''), fausse = bonne.replace('substr(v.id, 6) = any(cites)', 'false');
  assert.notEqual(fausse, bonne); sql('marques', `drop table avant; drop table efface; update qg_memoire set meta = meta || '{"texte_retire": true}' where id = 'mail:${ID(9)}'`);
  assert.throws(() => essaiEffacement(copie('v4b'), [ID(9)], r.regle, { cites: [ID(9)], titres: [] }, () => {}, fausse), /pris des lignes à garder/);
});
