// DON1 (cahier agenda, colonne « Si elle manque » ; spec technique § 7 ; plan de tests § 4.2) : 4 pannes simulées (mails D1,
// base D3, agenda D4, robots D6) → 4 messages justes ; jamais une liste vide ni un faux zéro. Données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { manqueMails, lectureRobots, passagePrecedent } from '../api/_orga_robots.js';

const H = 3600e3;
async function vue(base) {
  const api = await import('../api/_coeur/api.js');
  const projets = api.lecteurs.projets;
  api.lecteurs.projets = async () => [];
  try { return await api.lireVue('jour', {}, coeur({ base, qui: 'ecran' })); } finally { api.lecteurs.projets = projets; }
}
const robotsOk = (quand = new Date().toISOString()) => ({ quand, jour: quand.slice(0, 10), robots: ['Tri des mails', 'Mémoire et robots de nuit', 'Rangement de nuit des mails', 'Copie de la sauvegarde'].map((nom) => ({ nom, etat: 'ok', quand })), rouges_du_jour: [] });

test('DON1 : sources à jour → aucun message de manque pour les mails ni les robots', async () => {
  const base = baseMemoire({ qg_taches: [{ id: 't1', cle: 'a', titre: 'Appeler le plombier', statut: 'ouverte', date: '2026-01-01' }] });
  base.kv.set('tri:dernier', { quand: new Date().toISOString(), statut: 'OK', ok_le: new Date().toISOString() });
  base.kv.set('robots:etat', robotsOk());
  base.kv.set('fiches:import', { le: new Date().toISOString(), importees: 0 }); // lot 5 : fiches des dossiers copiées (sinon « Dossiers ? » dit dans À savoir)
  const v = await vue(base);
  assert.deepEqual(v.manque.filter((m) => m.source !== 'D4').map((m) => m.source), []);
  assert.deepEqual(v.alertes_robots, []);
  assert.equal(v.lignes.length, 1);
});

test('DON1 panne D1 : tri des mails pas passé → « Mails non lus depuis … », rien d’inventé', async () => {
  const vieux = new Date(Date.now() - 2 * 24 * H).toISOString();
  const base = baseMemoire();
  base.kv.set('tri:dernier', { quand: vieux, statut: 'OK', ok_le: vieux });
  base.kv.set('robots:etat', robotsOk());
  const v = await vue(base);
  const m = v.manque.find((x) => x.source === 'D1');
  assert.ok(m, 'message D1 présent');
  assert.match(m.texte, /^Mails non lus depuis le \d\d\/\d\d à \d{1,2} h \d\d\. Rien n’est fermé ni créé depuis les mails\.$/);
  // jamais connu : le dit aussi
  assert.match(manqueMails(null).texte, /aucun tri des mails connu/);
  // passage raté : la date gardée est celle du dernier passage réussi
  const r = manqueMails({ quand: new Date().toISOString(), statut: 'Raté', ok_le: vieux });
  assert.match(r.texte, /Mails non lus depuis/);
});

test('DON1 panne D3 : base illisible → « Je n’arrive pas à lire tes données », écran entier, jamais une liste vide', async () => {
  const base = baseMemoire();
  base.lire = async () => { throw new Error('base 503'); };
  await assert.rejects(vue(base), (e) => {
    assert.equal(e.message, 'Je n’arrive pas à lire tes données. Réessaie dans un moment.');
    assert.deepEqual(e.manque.map((m) => m.source), ['D3']);
    return true;
  });
  // la route renvoie ce message (503) au lieu d'une liste vide
  const home = readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /send\(res, e\.manque \? 503 : 500, \{ ok: false, message: e\.message, \.\.\.\(e\.manque \? \{ manque: e\.manque \} : \{\}\) \}\)/);
});

test('DON1 panne D4 : agenda pas lu → « Agenda pas lu », jamais « aucun rendez-vous »', async () => {
  const base = baseMemoire();
  base.kv.set('tri:dernier', { quand: new Date().toISOString(), statut: 'OK', ok_le: new Date().toISOString() });
  base.kv.set('robots:etat', robotsOk());
  base.kv.set('fiches:import', { le: new Date().toISOString(), importees: 0 }); // lot 5 : fiches des dossiers copiées (sinon « Dossiers ? » dit dans À savoir)
  const v = await vue(base); // sans connexion Outlook (tests) : l'agenda n'est pas lu
  assert.notEqual(v.agenda, 'ok');
  assert.deepEqual(v.manque, [{ source: 'D4', texte: 'Agenda pas lu : les rendez-vous ne sont pas affichés.' }]);
});

test('DON1 panne D6 : état des robots non lu ou trop vieux → « État des robots inconnu » (alerte)', async () => {
  const base = baseMemoire();
  base.kv.set('tri:dernier', { quand: new Date().toISOString(), statut: 'OK', ok_le: new Date().toISOString() });
  const v = await vue(base);
  const m = v.manque.find((x) => x.source === 'D6');
  assert.ok(m); assert.match(m.texte, /^État des robots inconnu/);
  const vieux = lectureRobots(robotsOk(new Date(Date.now() - 9 * H).toISOString()));
  assert.match(vieux.manque.texte, /État des robots inconnu depuis le/);
  const un = lectureRobots({ ...robotsOk(), robots: [{ nom: 'Copie de la sauvegarde', etat: 'inconnu' }] });
  assert.match(un.manque.texte, /\(Copie de la sauvegarde\)/);
});

test('MES4 à l’écran : un robot rouge devient une alerte de l’accueil le jour même', async () => {
  const base = baseMemoire();
  base.kv.set('tri:dernier', { quand: new Date().toISOString(), statut: 'OK', ok_le: new Date().toISOString() });
  const e = robotsOk();
  e.robots[3] = { nom: 'Copie de la sauvegarde', etat: 'rouge', detail: 'passage raté' };
  base.kv.set('robots:etat', e);
  const v = await vue(base);
  assert.deepEqual(v.alertes_robots, [{ robot: 'Copie de la sauvegarde', texte: 'Robot « Copie de la sauvegarde » en panne (passage raté) : le faire réparer par Claude.' }]);
});

test('D1 : passage prévu lu dans les heures de config/organisation.json (5 0-18/3 en UTC)', () => {
  const t = Date.parse('2026-12-08T10:00:00Z');
  assert.equal(new Date(passagePrecedent('5 0-18/3 * * *', t)).toISOString(), '2026-12-08T09:05:00.000Z');
  assert.equal(new Date(passagePrecedent('5 0-18/3 * * *', Date.parse('2026-12-08T00:01:00Z'))).toISOString(), '2026-12-07T18:05:00.000Z');
  assert.equal(passagePrecedent('*/10 * * * *', t), null);
  // GitHub en retard de 50 min : pas encore de manque ; 2 passages ratés : manque
  assert.equal(manqueMails({ ok_le: '2026-12-08T06:06:00Z' }, Date.parse('2026-12-08T09:55:00Z'), '5 0-18/3 * * *'), null);
  assert.ok(manqueMails({ ok_le: '2026-12-08T03:06:00Z' }, Date.parse('2026-12-08T10:10:00Z'), '5 0-18/3 * * *'));
});
