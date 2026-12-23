// REL6 et REL7 (cahier des charges agenda ; C193) : le bouton « Préparer la relance » note son brouillon, jamais d'envoi ; après
// 2 relances sans réponse, « Tu appelles … ? ». L'interdiction de préparer un brouillon seul est testée dans
// tests/relance-sans-brouillon.test.js (bloquant). Fausse base en mémoire, données inventées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { preparerUne, CLE } from '../api/_coeur/relancesDues.js';

test('REL6 : bouton « Préparer la relance » → un brouillon noté pour l’échéance (lien gardé), jamais envoyé ; Outlook en panne → rien noté', async () => {
  const base = baseMemoire({ qg_relances: [{ id: 'a', objet: 'X : devis', statut: 'ouverte', genre: 'attente', prochaine: '2026-12-07', nb_relances: 0, version: 1 }] });
  const k = coeur({ base, aujourdhui: () => '2026-12-07' }), r = await base.un('qg_relances', 'id', 'a');
  const o = { jeton: 'faux', aujourdhui: '2026-12-07', par: 'bouton' };
  assert.equal((await preparerUne(k, r, { ...o, prep: async () => ({ ok: false, message: 'Outlook 503' }) })).ok, false);
  assert.deepEqual(await base.etats(CLE), {});
  assert.equal((await preparerUne(k, r, { ...o, prep: async () => ({ ok: true, id: 'b1', lien: 'l' }) })).ok, true);
  const e = (await base.etats(CLE)).a;
  assert.deepEqual([e.prochaine, e.lien, e.par], ['2026-12-07', 'l', 'bouton']);
  const lire = (/** @type {string} */ f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const api = lire('api/_coeur/api.js'), bouton = api.slice(api.indexOf("case 'brouillon_relance'"), api.indexOf("case 'brouillon_reponse'"));
  assert.match(bouton, /preparerAvecMention\(c, r, \{ prep: preparerRelance, jeton: at, aujourdhui: auj, par: 'bouton' \}\)/, 'le bouton écrit la marque de l’échéance');
  assert.doesNotMatch(lire('api/_coeur/relanceBrouillon.js') + lire('api/_coeur/relancesDues.js'), /\/send\b|sendMail/, 'aucun envoi : brouillon seulement');
});

// REL7 (G35, spec § 4.10, plan de tests REL7) : après 2 relances sans réponse → « Tu appelles X pour A ? » (rang 3), jamais de
// 3e brouillon, pas reposée avant 14 jours (13e jour non, 15e oui). Fausse base, guichet sans réseau, données inventées.
test('REL7 : 2 relances sans réponse → « Tu appelles X pour A ? » rang 3 ; 0 troisième brouillon ; 13e jour non, 15e oui', async () => {
  const { brancherGuichet, ouiNon } = await import('../api/_coeur/guichet.js');
  const { rangFile } = await import('../api/_coeur/questionsFile.js');
  const { ajouterJours } = await import('../api/_coeur/dates.js');
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  const J = '2026-12-10';
  const horloge = { jour: J };
  const base = baseMemoire();
  const k = coeur({ base, aujourdhui: () => horloge.jour });
  const r = (await k.creerRelance({ objet: 'Facture du chauffe-eau', contact: 'Atelier Exemple <atelier@exemple.fr>', prochaine: J, forcer: true })).relance;
  const fiche = () => base.tables.qg_relances.find((x) => x.id === r.id);
  await base.modifier('qg_relances', r.id, { nb_relances: 2 }, fiche().version);
  assert.equal(await k.deciderRelances(), 1);
  const q = base.tables.qg_questions.find((x) => x.cle.startsWith('decider:'));
  assert.equal(rangFile(q, J), 3, 'rang 3 de la file (§ 4.5)');
  assert.equal(ouiNon(q).question, 'Tu appelles Atelier Exemple pour « Facture du chauffe-eau » ?');
  assert.equal(await k.deciderRelances(), 0, 'question ouverte : pas une 2e');
  await k.repondre(q.id, 'Non');
  assert.equal(fiche().statut, 'ouverte', 'Non : l’attente reste');
  assert.equal(fiche().prochaine, ajouterJours(J, 14), 'Non : rien avant 2 semaines');
  const remettreDue = async (jour) => { horloge.jour = jour; await base.modifier('qg_relances', r.id, { prochaine: jour }, fiche().version); };
  await remettreDue(ajouterJours(J, 13));
  assert.equal(await k.deciderRelances(), 0, '13e jour : pas reposée');
  await remettreDue(ajouterJours(J, 15));
  assert.equal(await k.deciderRelances(), 1, '15e jour : reposée');
  const q2 = base.tables.qg_questions.filter((x) => x.cle.startsWith('decider:') && x.statut === 'ouverte')[0];
  await k.repondre(q2.id, 'Oui');
  const appel = base.tables.qg_taches.find((t) => /^Appeler Atelier Exemple pour Facture du chauffe-eau/.test(t.titre));
  assert.ok(appel && appel.date === horloge.jour, 'Oui : tâche du jour « Appeler X pour A »');
  assert.equal(fiche().statut, 'ouverte', 'Oui : l’attente reste');
  assert.deepEqual(await base.etats(CLE), {}, '0 brouillon préparé seul du début à la fin');
});
