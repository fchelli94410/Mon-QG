// C138 (2) : un mail de « À ranger » reste tant que sa tâche, sa relance ou son échéance est ouverte (docs/DECISIONS-AGENDA.md C138)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { affaireOuverte } from '../api/_coeur/regles.js';

const m = { id: 'AAMk1', conversationId: 'conv-1' };
test('C138 : affaire ouverte = le mail reste dans « À ranger »', () => {
  assert.equal(affaireOuverte(m, { mailsTache: new Set(), relances: [] }), false, 'rien d’ouvert : il se range');
  assert.equal(affaireOuverte(m, { mailsTache: new Set(['AAMk1']), relances: [] }), true, 'tâche ouverte du mail');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', conversation_id: 'conv-1' }] }), true, 'relance de la même conversation');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', genre: 'echeance', source_id: 'echeance:outlook:AAMk1' }] }), true, 'échéance née du mail');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'close', conversation_id: 'conv-1' }] }), false, 'relance close : le mail se range');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', conversation_id: 'conv-2' }] }), false, 'autre conversation');
  assert.equal(affaireOuverte({ id: 'x', conversationId: null }, { relances: [{ statut: 'ouverte', conversation_id: null }] }), false, 'pas de conversation : pas de faux lien');
  assert.equal(affaireOuverte(m, { relances: null }), true, 'lecture ratée : rien n’est rangé à l’aveugle');
});
test('C138 : le tri de « À ranger » passe par affaireOuverte', () => {
  const s = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(s, /if \(m\.aRanger && \(resteDansBoite\([^)]*\) \|\| affaireOuverte\(m, \{ mailsTache: avecTache, relances: affaires \}\)\)\) continue;/);
  assert.match(s, /base\.lire\('qg_relances', \{ statut: 'ouverte' \}\)/);
  assert.ok(s.indexOf('if (m.aRanger && affaireOuverte(') > 0 && s.indexOf('if (m.aRanger && affaireOuverte(') < s.indexOf('if (!m.deArchive && estConnexion(m)'), 'vérifié avant la corbeille (pub, connexion)');
  assert.match(s, /startsWith\('mail:'\)\) avecTache\.add/, 'tâche « Répondre à » (mail:) comptée');
});

// C138 (1) : la nuit, un mail de « À ranger » sans affaire est relu ; date limite = échéance, attente = relance, jamais une tâche
test('C138 (1) : mail rangé relu la nuit : échéance, relance, garde si lecture ratée ; rien deux fois', async () => {
  const { lireARanger, lireAvis } = await import('../api/_tri_aranger.js');
  const mail = (id, extra = {}) => ({ id, conversationId: 'c-' + id, aRanger: true, subject: 'Objet ' + id, from: { emailAddress: { name: 'Expéditeur ' + id } }, ...extra });
  const mails = [mail('A'), mail('B'), mail('C'), mail('D', { deArchive: true }), { id: 'E', aRanger: false }];
  const affaires = [], creees = [];
  const r = await lireARanger(mails, { affaires, auj: '2026-12-15',
    demander: async (t) => { assert.match(t, /id=A/); assert.doesNotMatch(t, /id=D|id=E/, 'Archive et boîte : hors sujet'); return [
      { id: 'A', limite: '2027-01-15', attend: false, quoi: 'Payer la taxe foncière inventée' },
      { id: 'B', limite: null, attend: true, quoi: 'Recevoir le devis inventé' }]; }, // C absent : lecture ratée pour lui
    creer: async (d) => { creees.push(d); return { relance: { id: 'r' + creees.length, statut: 'ouverte', ...d } }; } });
  assert.deepEqual(r, { lus: 3, crees: 2, gardes: 1 });
  assert.equal(creees[0].genre, 'echeance'); assert.equal(creees[0].prochaine, '2027-01-15'); assert.equal(creees[0].source_id, 'echeance:outlook:A'); assert.match(creees[0].objet, /avant le 15\/01/);
  assert.deepEqual(creees[1].destinataires, [], 'pas d’adresse inventée');
  assert.equal(creees[1].genre, 'attente'); assert.equal(creees[1].envoye_a_instant, null, 'mail sans heure : rien d’inventé'); assert.equal(creees[1].conversation_id, 'c-B'); assert.equal(creees[1].source_id, 'attente:outlook:B');
  for (const id of ['A', 'B', 'C']) assert.equal(affaireOuverte(mails.find((m) => m.id === id), { relances: affaires }), true, id + ' reste dans « À ranger »');
  // 2e passage : tout a son affaire, rien n'est relu
  const r2 = await lireARanger(mails, { affaires, auj: '2026-12-15', demander: async () => { throw new Error('ne doit pas relire'); }, creer: async () => { throw new Error('rien à créer'); } });
  assert.equal(r2.lus, 0);
  // IA en panne : tout est gardé, rien n'est créé
  const aff2 = [];
  const r3 = await lireARanger([mail('X')], { affaires: aff2, auj: '2026-12-15', demander: async () => null, creer: async () => { throw new Error('non'); } });
  assert.deepEqual(r3, { lus: 1, crees: 0, gardes: 1 });
  // dates : passée ou trop loin = pas de date
  const av = lireAvis([{ id: 'A', limite: '2026-12-01' }, { id: 'B', limite: '2029-01-01' }, { id: 'Z', limite: '2027-01-01' }, { id: 'C', limite: '2026-08-01' }], new Set(['A', 'B', 'C']), '2026-12-15');
  assert.equal(av.get('A').limite, '2026-12-01', 'en retard de 14 jours : échéance en retard'); assert.equal(av.get('C').limite, null, 'passée depuis plus de 3 mois'); assert.equal(av.get('B').limite, null); assert.equal(av.has('Z'), false);
});
test('C138 : dans le tri, la relecture de nuit est branchée et un mail rangé ne redevient jamais une tâche', () => {
  const s = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(s, /if \(nuit && affaires\) await \(await import\('\.\/_tri_aranger\.js'\)\)\.lireARanger\(inbox, \{ affaires, mailsTache: avecTache \}\)/);
  const i = s.indexOf("if (x.type === 'action' && m.aRanger && !m.deArchive) continue;"), j = s.indexOf("if (x.type === 'action' && TACHES_PAR_IA");
  assert.ok(i > 0 && i < j);
  assert.ok(s.indexOf('lireARanger(') < s.indexOf('for (const m of inbox) {', s.indexOf('const avecTache')), 'avant la boucle de rangement');
});
test('C138 (relecture) : au-delà de 20 mails, gardés pour la nuit suivante ; le secours « à vérifier » ne relit pas un mail rangé ; Archive inchangée', async () => {
  const { lireARanger, MAX_A_RANGER } = await import('../api/_tri_aranger.js');
  const l = Array.from({ length: MAX_A_RANGER + 5 }, (_, i) => ({ id: 'M' + i, aRanger: true, from: { emailAddress: { address: 'x@invente.fr' } }, receivedDateTime: '2026-12-10T08:00:00Z' }));
  const affaires = [];
  const r = await lireARanger(l, { affaires, auj: '2026-12-15', demander: async () => [], creer: async () => null });
  assert.equal(r.lus, MAX_A_RANGER);
  for (const m of l) assert.equal(affaireOuverte(m, { relances: affaires }), true, m.id + ' gardé');
  const sec = fs.readFileSync(new URL('../api/_tri_secours.js', import.meta.url), 'utf8');
  assert.match(sec, /m\.internetMessageId && !\(m\.aRanger && !m\.deArchive\)\) rel\[/);
  const tri = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(tri, /if \(x\.type === 'action' && m\.aRanger && !m\.deArchive\) continue;/);
});
test('C138 (relecture 3) : l’attente part de l’instant du mail (le mail d’origine n’est pas sa réponse) ; le plus ancien est lu d’abord', async () => {
  const { lireARanger, MAX_A_RANGER } = await import('../api/_tri_aranger.js');
  const vieux = { id: 'VIEUX', aRanger: true, receivedDateTime: '2026-11-01T08:00:00Z', from: { emailAddress: { address: 'a@invente.fr' } } };
  const recents = Array.from({ length: MAX_A_RANGER }, (_, i) => ({ id: 'N' + i, aRanger: true, receivedDateTime: '2026-12-1' + (i % 5) + 'T08:00:00Z' }));
  const lus = [], creees = [];
  await lireARanger([...recents, vieux], { affaires: [], auj: '2026-12-15', demander: async (t) => { lus.push(t); return [{ id: 'VIEUX', limite: null, attend: true, quoi: 'Recevoir le document inventé' }]; }, creer: async (d) => { creees.push(d); return { relance: { id: 'r', statut: 'ouverte', ...d } }; } });
  assert.match(lus[0], /id=VIEUX/, 'le plus ancien est lu');
  assert.equal(creees[0].envoye_a_instant, '2026-11-01T08:00:00Z'); assert.deepEqual(creees[0].destinataires, ['a@invente.fr']);
});

test('C130 : la consigne du connecteur dit à Claude de répondre lui-même aux questions après lecture du mail', () => {
  const s = fs.readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /Jamais de réponse à sa place/);
  assert.match(s, /lis toi-même le mail/);
});
