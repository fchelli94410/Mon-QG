// Lot mails-controle-1 (23/12/2026) : mails de la base comparés à Outlook, puis essai d'allègement sur une base Postgres jetable.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chownSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dossiersSurs, pageMails, verifierMails, idFixeValable } from '../api/_mails_controle.js';
import { essai, listerOutlook, sql } from '../scripts/essai-allegement.mjs';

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
  assert.deepEqual((await verifierMails('jeton', [ID(0), ID(1), ID(2), ID(3)])).etats, [0, 'recu', null, null]); assert.equal(n, 3);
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
  assert.match(y, /if: \$\{\{ !cancelled\(\) && inputs\.allegement && steps\.export\.outcome == 'success' \}\}\n\s+env:\n\s+PGHOST: localhost[\s\S]*?run: node scripts\/essai-allegement\.mjs export-brut/);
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

const MAINTENANT = Date.parse('2026-12-23T12:00:00Z'), VIEUX = '2026-01-05T08:00:00+00:00', RECENT = '2026-12-20T08:00:00+00:00', PILE = '2026-09-24T12:00:00+00:00';
const corps = 'Bonjour, voici le détail du chantier fictif. '.repeat(20);
const mail = (/** @type {string} */ id, /** @type {string | null} */ quand, plus = {}) => ({ id: 'mail:' + id, source: 'mail_recu', titre: 'Objet é ' + id.slice(-3), personnes: 'Paul Faux <paul@exemple.invalid>', texte: corps, quand, lien: null, meta: { mail_id: id }, refs: '', fiche_id: null, lien_score: 0.5, maj: VIEUX, ...plus });
const LIGNES = [
  mail(ID(1), VIEUX), mail(ID(2), VIEUX), mail(ID(3), VIEUX), mail(ID(4), RECENT), mail(ID(5), PILE), mail(ID(6), null), mail('AAMk' + 'y'.repeat(100), VIEUX),
  mail(ID(7), VIEUX, { source: 'mail_envoye', texte: 'Pièces jointes : a.pdf, b.pdf\n' + corps, meta: { pieces_jointes: ['a.pdf'] } }),
  mail(ID(8), VIEUX, { texte: 'Pièces jointes : a.pdf', meta: { pieces_jointes: ['a.pdf'] } }), mail(ID(9), VIEUX, { texte: 'Pièces jointes : dit dans le corps\nsuite' }), mail(ID(10), VIEUX, { texte: '' }),
  mail(ID(11), VIEUX, { source: 'mail_pub' }), mail(ID(12), VIEUX, { texte: 'code •••• ' + corps }), mail(ID(13), VIEUX), mail(ID(14), VIEUX),
  { ...mail('z', VIEUX), id: 'fichier:1', source: 'document' }];
const copie = (/** @type {string} */ nom, lignes = LIGNES) => { const d = join(tmp, nom); mkdirSync(d); writeFileSync(join(d, 'qg_memoire.jsonl'), lignes.map((l) => JSON.stringify(l)).join('\n') + '\n'); writeFileSync(join(d, 'qg_discussions.jsonl'), JSON.stringify({ id: 'd1', titre: 't', resume: '', faits: ['f'], echanges: [], sujets: '', debut: VIEUX, maj: VIEUX, origine: 'claude' }) + '\n'); return d; };
// Outlook : 1, 7 à 12 dans un dossier ordinaire, 3 en corbeille ; absents de la liste : 2 (effacé), 13 (sauté, retrouvé), 14 (pas de réponse)
const demander = async (/** @type {any} */ q) => {
  if (q.etape === 'dossiers') return { surs: ['recu'] };
  if (q.etape === 'verifier') return { etats: q.ids.split(',').map((/** @type {string} */ i) => (i === ID(2) ? 0 : i === ID(13) ? 'recu' : null)) };
  return { compte: 10, mails: [1, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => [ID(n), 'recu']).concat([[ID(3), 'poub']]), suite: null };
};

test('essai entier : classes justes, seuls les vieux mails présents perdent leur texte, tout le reste identique', async () => {
  base('essai1'); const dit = /** @type {string[]} */ ([]);
  const r = await essai(copie('c1'), { demander, dire: (t) => dit.push(t), maintenant: MAINTENANT });
  assert.deepEqual(r.classes, { total: 11, present: 7, a_part: 1, absent: 1, non_verifie: 1, forme_inconnue: 1 });
  const texte = (/** @type {string} */ id) => sql('lu', `select texte from qg_memoire where id = 'mail:${id}'`);
  for (const n of [1, 9, 10, 12, 13]) assert.equal(texte(ID(n)), '', String(n));
  assert.equal(texte(ID(7)), 'Pièces jointes : a.pdf, b.pdf'); assert.equal(texte(ID(8)), 'Pièces jointes : a.pdf');
  for (const n of [2, 3, 4, 5, 6, 11, 14]) assert.equal(texte(ID(n)), corps.trim(), String(n));
  assert.equal(texte('AAMk' + 'y'.repeat(100)), corps.trim());
  const j = dit.join('\n');
  assert.match(j, /masqué dans la copie .*: 1\b/); assert.match(j, /corps entier\) : 5 mails/); assert.match(j, /200 premiers caractères gardés\) : 4 mails/);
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

test('jamais sur la vraie base : hôte distant refusé, par le programme aussi', () => {
  const h = process.env.PGHOST; process.env.PGHOST = 'db.exemple.invalid';
  try { assert.throws(() => sql('x', 'select 1'), /sur cette machine/); } finally { if (h) process.env.PGHOST = h; else delete process.env.PGHOST; }
  const r = spawnSync('node', ['scripts/essai-allegement.mjs', tmp], { cwd: RACINE, env: { ...process.env, PGHOST: 'db.exemple.invalid' }, encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stderr, /sur cette machine/);
});
