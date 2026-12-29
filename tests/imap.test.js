// Point 9 (07/12/2026, décision de Franck) : boîte de la société lue en IMAP, LECTURE SEULE, sans bibliothèque ajoutée.
// Faux serveur IMAP local : on vérifie que seules LOGIN, EXAMINE, UID SEARCH, UID FETCH (BODY.PEEK) et LOGOUT sont envoyées,
// que le mot de passe n'apparaît dans aucune réponse ni erreur, que les pièces jointes PDF sont rangées dans le dossier FCI,
// et que le passage n'est noté que si tout est traité.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { ouvrir, guillemets, dateImap, lireMessage, motsEncodes } from '../api/_imap.js';
import { lireBoiteImap, boitesImap, imapNuit } from '../api/_compta_imap.js';
import { BOITES, verifierBoites } from '../api/_config.js';
import { etatsBoites } from '../api/_boites.js';
import { SOCIETE, motif } from './aide-adresses.js';

const PDF = Buffer.from('%PDF-1.4\n' + 'x'.repeat(800) + '\n%%EOF');
const mail = (sujet, pieces) => {
  const b = 'LIMITE42';
  return Buffer.from([
    'From: "Free Pro" <factures@free.fr>', `Subject: ${sujet}`, 'Date: Tue, 03 Nov 2026 10:00:00 +0100', 'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${b}"`, '', `--${b}`, 'Content-Type: text/plain', '', 'Bonjour', ...pieces.flatMap((p) => [
      `--${b}`, `Content-Type: ${p.type}; name="${p.nom}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${p.nom}"`, '',
      p.contenu.toString('base64').replace(/(.{76})/g, '$1\r\n')]), `--${b}--`, ''].join('\r\n'), 'latin1');
};

/** Faux serveur : boîte { uid: Buffer }, journal des commandes reçues. */
function fauxServeur(boite, { mdp = 'secret"\\1', uidvalidity = '7' } = {}) {
  const recues = [];
  const srv = net.createServer((s) => {
    s.write('* OK IMAP pret\r\n');
    let t = '';
    s.on('data', (d) => {
      t += d.toString('latin1');
      let i;
      while ((i = t.indexOf('\r\n')) >= 0) {
        const l = t.slice(0, i); t = t.slice(i + 2);
        const [tag, ...reste] = l.split(' '); const cmd = reste.join(' ');
        recues.push(cmd.replace(guillemets(mdp), '«MDP»'));
        if (/^LOGIN /.test(cmd)) s.write(cmd.endsWith(guillemets(mdp)) ? `${tag} OK connecte\r\n` : `${tag} NO [AUTHENTICATIONFAILED] mauvais identifiants\r\n`);
        else if (/^EXAMINE /.test(cmd)) s.write(`* ${Object.keys(boite).length} EXISTS\r\n* OK [UIDVALIDITY ${uidvalidity}] ok\r\n${tag} OK [READ-ONLY] fait\r\n`);
        else if (/^UID SEARCH UID (\d+):\*/.test(cmd)) { const n = Number(/UID (\d+)/.exec(cmd)[1]); const u = Object.keys(boite).map(Number); const l2 = u.filter((x) => x >= n); s.write(`* SEARCH ${(l2.length ? l2 : [Math.max(...u)]).join(' ')}\r\n${tag} OK\r\n`); }
        else if (/^UID SEARCH SINCE /.test(cmd)) s.write(`* SEARCH ${Object.keys(boite).join(' ')}\r\n${tag} OK\r\n`);
        else if (/^UID FETCH (\d+) \(RFC822\.SIZE\)/.test(cmd)) { const u = /FETCH (\d+)/.exec(cmd)[1]; s.write(`* 1 FETCH (UID ${u} RFC822.SIZE ${boite[u].length})\r\n${tag} OK\r\n`); }
        else if (/^UID FETCH (\d+) \(BODY\.PEEK\[\]\)/.test(cmd)) { const u = /FETCH (\d+)/.exec(cmd)[1]; s.write(`* 1 FETCH (UID ${u} BODY[] {${boite[u].length}}\r\n`); s.write(boite[u]); s.write(`)\r\n${tag} OK\r\n`); }
        else if (/^LOGOUT/.test(cmd)) { s.write(`* BYE\r\n${tag} OK\r\n`); s.end(); }
        else s.write(`${tag} BAD inconnu\r\n`);
      }
    });
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ srv, port: /** @type {any} */ (srv.address()).port, recues })));
}
const BOITE = BOITES.boites.find((b) => b.id === 'fci');
const memoire = () => { const m = new Map(); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); } }; };

test('config : cf@ lue en IMAP, mot de passe seulement par variable, bloc vérifié', () => {
  assert.equal(BOITE.lecture, 'imap');
  assert.equal(BOITE.imap.serveur, 'imap.hostinger.com');
  assert.equal(BOITE.imap.port, 993);
  assert.equal(BOITE.imap.variableMdp, 'QG_IMAP_FCI_MDP');
  assert.deepEqual(verifierBoites(BOITES), []);
  assert.deepEqual(boitesImap().map((b) => b.id), ['fci']);
  const mauvais = { ...BOITES, boites: [{ ...BOITE, imap: { ...BOITE.imap, motDePasse: 'x' } }, BOITES.boites[0]] };
  assert.ok(verifierBoites(mauvais).some((e) => /mot de passe interdit/.test(e)));
  const incomplet = { ...BOITES, boites: [{ ...BOITE, imap: { serveur: 'x' } }, BOITES.boites[0]] };
  assert.ok(verifierBoites(incomplet).some((e) => /bloc imap incomplet/.test(e)));
});

test('état : sans mot de passe dans Vercel = en attente de Franck ; avec = jugée sur ses passages', () => {
  const T = Date.parse('2026-12-08T03:00:00Z');
  const sans = etatsBoites({ passages: {}, maintenant: T, env: {} }).find((e) => e.id === 'fci');
  assert.equal(sans.etat, 'non_connectee'); assert.equal(sans.attenteFranck, true); assert.match(sans.message, /QG_IMAP_FCI_MDP/); assert.match(sans.message, /n'est pas connectée/);
  const avec = etatsBoites({ passages: { fci: { INBOX: new Date(T - 3600e3).toISOString(), _premier: new Date(T - 7200e3).toISOString() } }, maintenant: T, env: { QG_IMAP_FCI_MDP: 'x' } }).find((e) => e.id === 'fci');
  assert.equal(avec.etat, 'ok'); assert.equal(avec.lue, true);
  const vieux = etatsBoites({ passages: { fci: { INBOX: new Date(T - 60 * 3600e3).toISOString(), _premier: new Date(T - 90 * 3600e3).toISOString() } }, maintenant: T, env: { QG_IMAP_FCI_MDP: 'x' } }).find((e) => e.id === 'fci');
  assert.equal(vieux.etat, 'panne');
});

test('outils : guillemets, date, mots encodés, pièces jointes', () => {
  assert.equal(guillemets('a"b\\c'), '"a\\"b\\\\c"');
  assert.throws(() => guillemets('a\r\nLOGOUT'));
  assert.equal(dateImap('2026-01-05'), '05-Jan-2026');
  assert.equal(motsEncodes('=?utf-8?B?RmFjdHVyZSDDqXTDqQ==?='), 'Facture été');
  const m = lireMessage(mail('Votre facture', [{ nom: 'facture-nov.pdf', type: 'application/pdf', contenu: PDF }, { nom: 'logo.png', type: 'image/png', contenu: Buffer.from('png') }]));
  assert.equal(m.pieces.length, 1); assert.equal(m.pieces[0].nom, 'facture-nov.pdf'); assert.ok(m.pieces[0].contenu.equals(PDF));
  assert.match(m.de, /factures@free\.fr/);
});

test('lecture : seules des commandes de lecture, mot de passe jamais renvoyé, PDF rangé dans FCI, passage noté', async () => {
  const mdp = 'secret"\\1';
  const { srv, port, recues } = await fauxServeur({ 3: mail('Facture novembre', [{ nom: 'facture-nov.pdf', type: 'application/pdf', contenu: PDF }]), 4: mail('Faux', [{ nom: 'piege.pdf', type: 'application/pdf', contenu: Buffer.from('pas un pdf') }]) }, { mdp });
  const mem = memoire(), depots = [], notes = [];
  try {
    const r = await lireBoiteImap(BOITE, { env: { QG_IMAP_FCI_MDP: mdp }, connecter: (x) => ouvrir({ ...x, hote: '127.0.0.1', port, tls: false }), ...mem, deposer: async (c, b) => { depots.push([c, b]); return 'ok'; }, noter: async (b, d) => { notes.push([b, d]); }, maintenant: Date.parse('2026-12-08T03:00:00Z') });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.mails, 2);
    assert.equal(depots.length, 1);
    assert.match(depots[0][0], /^02 - Activités Professionnelles\/21\.FCI\//);
    assert.match(depots[0][0], /2026-11-03 - Free Pro - facture-nov - FCI\.pdf$/);
    assert.equal(r.laisses.length, 1); assert.match(r.laisses[0].raison, /pas un vrai PDF/);
    assert.deepEqual(notes.map((n) => n[0]), ['fci']);
    assert.deepEqual(mem.m.get('imap:fci'), { uidvalidity: '7', dernierUid: 4, maj: '2026-12-08T03:00:00.000Z' });
    assert.ok(!JSON.stringify(r).includes('secret'));
    for (const c of recues) assert.match(c, motif`^(LOGIN "${SOCIETE}" «MDP»|EXAMINE "INBOX"|UID SEARCH SINCE 01-Jan-2026|UID FETCH \d+ \((RFC822\.SIZE|BODY\.PEEK\[\])\)|LOGOUT)$`);
    assert.ok(!recues.some((c) => /^(SELECT|STORE|EXPUNGE|COPY|MOVE|APPEND|DELETE)/.test(c)));
    // nuit suivante : rien de neuf (le serveur rend le dernier uid pour « 5:* ») : aucun dépôt, passage noté
    depots.length = 0;
    const r2 = await lireBoiteImap(BOITE, { env: { QG_IMAP_FCI_MDP: mdp }, connecter: (x) => ouvrir({ ...x, hote: '127.0.0.1', port, tls: false }), ...mem, deposer: async (c, b) => { depots.push([c, b]); return 'ok'; }, noter: async (b, d) => { notes.push([b, d]); } });
    assert.equal(r2.mails, 0); assert.equal(depots.length, 0); assert.equal(notes.length, 2);
    assert.ok(recues.includes('UID SEARCH UID 5:*'));
  } finally { srv.close(); }
});

test('lot boite-lue-1 : 41 mails en attente = 40 lus, 1 en reste, passage pas noté ; au passage suivant, le dernier est lu et le passage noté', async () => {
  const { srv, port } = await fauxServeur(Object.fromEntries(Array.from({ length: 41 }, (_, i) => [i + 1, mail('x', [])]))), mem = memoire(), notes = [];
  const lire = () => lireBoiteImap(BOITE, { env: { QG_IMAP_FCI_MDP: 'secret"\\1' }, connecter: (x) => ouvrir({ ...x, hote: '127.0.0.1', port, tls: false }), ...mem, deposer: async () => 'ok', noter: async (b) => { notes.push(b); } });
  try {
    const a = await lire(); assert.deepEqual([a.ok, a.mails, a.reste, notes.length, mem.m.get('imap:fci').dernierUid], [true, 40, 1, 0, 40]);
    const b = await lire(); assert.deepEqual([b.ok, b.mails, b.reste, notes.length, mem.m.get('imap:fci').dernierUid], [true, 1, 0, 1, 41]);
  } finally { srv.close(); }
});

test('échec : mauvais mot de passe = erreur sans le mot de passe, passage non noté ; sans variable = attente', async () => {
  const { srv, port } = await fauxServeur({ 1: mail('x', []) });
  const notes = [];
  try {
    const r = await lireBoiteImap(BOITE, { env: { QG_IMAP_FCI_MDP: 'mauvais-mdp-123' }, connecter: (x) => ouvrir({ ...x, hote: '127.0.0.1', port, tls: false }), ...memoire(), deposer: async () => 'ok', noter: async (b) => { notes.push(b); } });
    assert.equal(r.ok, false); assert.match(r.erreurs[0], /AUTHENTICATIONFAILED/);
    assert.ok(!JSON.stringify(r).includes('mauvais-mdp-123'));
    assert.equal(notes.length, 0);
  } finally { srv.close(); }
  const a = await lireBoiteImap(BOITE, { env: {}, ...memoire() });
  assert.equal(a.attente, true); assert.equal(a.ok, true);
  const n = await imapNuit({ env: {}, ...memoire() });
  assert.equal(n.ok, true); assert.equal(n.boites[0].attente, true);
});

test('dépôt OneDrive en échec : le mail n\'avance pas, passage non noté', async () => {
  const { srv, port } = await fauxServeur({ 9: mail('Facture', [{ nom: 'f.pdf', type: 'application/pdf', contenu: PDF }]) });
  const mem = memoire(), notes = [];
  try {
    const r = await lireBoiteImap(BOITE, { env: { QG_IMAP_FCI_MDP: 'secret"\\1' }, connecter: (x) => ouvrir({ ...x, hote: '127.0.0.1', port, tls: false }), ...mem, deposer: async () => { throw new Error('OneDrive a refusé (500)'); }, noter: async (b) => { notes.push(b); } });
    assert.equal(r.ok, false); assert.equal(notes.length, 0);
    assert.equal(mem.m.get('imap:fci').dernierUid, 0);
  } finally { srv.close(); }
});

test('relecture 08/12 : autre pièce au même nom = rangée avec le numéro du mail ; date du mail illisible = laissée, jamais devinée', async () => {
  const sansDate = Buffer.from(mail('Facture', [{ nom: 'facture.pdf', type: 'application/pdf', contenu: PDF }]).toString('latin1').replace(/Date: [^\r]*\r\n/, ''), 'latin1');
  const { srv, port } = await fauxServeur({ 3: mail('Facture', [{ nom: 'facture.pdf', type: 'application/pdf', contenu: PDF }]), 5: sansDate });
  const depots = [], notes = [];
  try {
    const r = await lireBoiteImap(BOITE, { env: { QG_IMAP_FCI_MDP: 'secret"\\1' }, connecter: (x) => ouvrir({ ...x, hote: '127.0.0.1', port, tls: false }), ...memoire(),
      deposer: async (c) => { depots.push(c); return depots.length === 1 ? 'conflit' : 'ok'; }, noter: async (b) => { notes.push(b); }, maintenant: Date.parse('2026-12-08T03:00:00Z') });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(depots.length, 2);
    assert.match(depots[1], /2026-11-03 - Free Pro - facture \(mail 3\) - FCI\.pdf$/);
    assert.deepEqual(r.ranges, [depots[1]]);
    assert.equal(r.laisses.length, 1); assert.equal(r.laisses[0].uid, 5); assert.match(r.laisses[0].raison, /date du mail illisible/);
    assert.ok(!depots.some((c) => /2026-12-08/.test(c)), 'aucune date devinée');
  } finally { srv.close(); }
});
