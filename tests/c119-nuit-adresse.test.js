// C119 (docs/DECISIONS-AGENDA.md ; cahier MAI3, MES4, MES2 T5, REL6) : deux défauts vus le 13/12 et le 14/12.
// 1) Le rangement de nuit des mails n'a pas tourné : un tri lancé par l'aperçu d'un déploiement tenait le verrou « verrou:tri » ;
//    le cron est reparti aussitôt (« tri déjà en cours »), rien noté, alerte 26 h plus tard au texte trompeur.
// 2) T5 rouge chaque nuit : une attente sans adresse (ni contact, ni conversation) ne pouvait pas avoir de brouillon (REL6),
//    en silence, et T5 la comptait « non préparée » chaque jour.
// Fausse base en mémoire, faux Outlook, faux GitHub : aucune vraie donnée, aucun réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';
import { attendreVerrou, passageTri, surveillerRobots, RAISON_VERROU, etatServeur } from '../api/_orga_robots.js';
import { texteAlerte } from '../api/_garde.js';
import { triPermis } from '../public/jour.js';
import { preparerRelancesDues, TYPE_ADRESSE } from '../api/_coeur/relancesDues.js';
import { preparerRelance } from '../api/_coeur/relanceBrouillon.js';
import { compteursDuJour } from '../api/_mesures.js';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const T0 = Date.parse('2026-12-13T22:47:10Z');

// le « trier » du passage de nuit, réduit à sa prise du verrou (api/_tri.js : attendreVerrou quand nuit)
const trierNuit = (base, horloge) => async () => {
  const pris = await attendreVerrou(base, 'verrou:tri', 65000, horloge);
  if (!pris) return { fait: false, raison: 'tri déjà en cours' };
  await base.lacherVerrou('verrou:tri');
  return { fait: true, statut: 'OK', resume: 'rangé' };
};

test('C119 : verrou tenu 30 s par un tri du jour puis libéré → la nuit attend, tourne quand même et écrit tri:nuit', async () => {
  const base = baseMemoire();
  let t = T0;
  assert.equal(await base.prendreVerrou('verrou:tri', 65000, t), true, 'le tri de l’aperçu tient le verrou');
  const dormir = async (ms) => { t += ms; if (t - T0 >= 30e3) await base.lacherVerrou('verrou:tri'); };
  const r = await passageTri(trierNuit(base, { dormir, maintenant: () => t }), { base, nuit: true, maintenant: () => t });
  assert.equal(r.statut, 'OK');
  assert.ok(t - T0 >= 30e3 && t - T0 <= 90e3, 'attendu entre 30 et 90 s');
  const n = base.kv.get('tri:nuit');
  assert.equal(n.statut, 'OK'); assert.equal(n.ok_le, new Date(t).toISOString());
  // branchement réel : le passage de nuit de api/_tri.js attend le verrou, les autres repartent avec une ligne de journal
  const tri = lire('api/_tri.js');
  assert.match(tri, /const pris = nuit \? await \(await import\('\.\/_orga_robots\.js'\)\)\.attendreVerrou\(b, 'verrou:tri', 65000\) : await b\.prendreVerrou\('verrou:tri', 65000\);/);
  assert.match(tri, /if \(!pris\) \{ console\.log\('tri déjà en cours, passage repart :'/);
  assert.match(tri, /if \(nuit && Date\.now\(\) - debut > 1000\) \{ debut = Date\.now\(\); L = await ligneEtat\(\); \}/, 'après l’attente, budget et état repartent à zéro');
});

test('C119 : verrou jamais libéré → ligne de journal, tri:nuit « Raté » avec la vraie raison, alerte « pas passé depuis » la dernière réussite', async () => {
  const b2 = baseMemoire();
  b2.kv.set('tri:nuit', { quand: '2026-12-12T22:47:30.000Z', statut: 'OK', ok_le: '2026-12-12T22:47:30.000Z' });
  const vraiPrendre = b2.prendreVerrou.bind(b2);
  b2.prendreVerrou = async (c, d, m) => (c === 'verrou:tri' ? false : vraiPrendre(c, d, m)); // un autre tri ne lâche jamais
  let t = T0, essais = 0;
  const dormir = async (ms) => { t += ms; essais++; };
  const lignes = [], log = console.log;
  console.log = (...a) => { lignes.push(a.join(' ')); };
  try { await passageTri(trierNuit(b2, { dormir, maintenant: () => t }), { base: b2, nuit: true, maintenant: () => t }); } finally { console.log = log; }
  assert.ok(essais >= 8 && t - T0 <= 90e3, 'attente bornée à 90 s');
  assert.ok(lignes.some((l) => l.includes('rangement de nuit raté') && l.includes(RAISON_VERROU)), 'une ligne de journal');
  const n = b2.kv.get('tri:nuit');
  assert.deepEqual([n.statut, n.raison, n.ok_le], ['Raté', RAISON_VERROU, '2026-12-12T22:47:30.000Z']);
  // le lendemain, le passage robot du tri prévient : texte = dernière réussite et raison, jamais la date de l'alerte
  const details = [];
  await surveillerRobots({ base: b2, gh: async () => null, alerter: async (o) => { details.push(o); }, retablir: async () => {}, maintenant: Date.parse('2026-12-14T08:00:00Z') });
  assert.equal(details.length, 1);
  assert.equal(details[0].robot, 'Rangement de nuit des mails');
  assert.equal(details[0].detail, `pas passé depuis le 12/12 à 23 h 47 : ${RAISON_VERROU}`);
  const a = texteAlerte({ robot: details[0].robot, lien: '', quand: '2026-12-14', detail: details[0].detail });
  assert.match(a.detail, /^Pas passé depuis le 12\/12 à 23 h 47 : un autre tri tenait le verrou plus de 90 s\. Dire à Claude/);
  assert.doesNotMatch(a.detail, /Passage raté le 14\/12/);
  assert.equal(a.source_id, 'alerte:Rangement de nuit des mails:2026-12-14', 'une alerte par jour, comme avant');
  // nuit jamais passée depuis plus de 26 h, sans raté : « pas passé depuis » la dernière réussite
  const vieux = etatServeur({ quand: '2026-12-12T22:47:30.000Z', statut: 'OK', ok_le: '2026-12-12T22:47:30.000Z' }, 26 * 3600e3, Date.parse('2026-12-14T08:00:00Z'));
  assert.deepEqual([vieux.etat, vieux.detail], ['rouge', 'pas passé depuis le 12/12 à 23 h 47']);
  // une nuit réussie ensuite efface la raison
  await passageTri(async () => ({ fait: true, statut: 'OK' }), { base: b2, nuit: true, maintenant: () => Date.parse('2026-12-14T22:47:30Z') });
  assert.equal(b2.kv.get('tri:nuit').raison, undefined);
});

test('C119 : l’écran ne lance le tri des mails que depuis l’adresse officielle (jamais un aperçu ni l’adresse d’un déploiement)', () => {
  assert.equal(triPermis('mon-qg.vercel.app'), true);
  for (const h of ['mon-qg-a1b2c3d4e-fchelli94410.vercel.app', 'mon-qg-git-recette-fchelli94410.vercel.app', 'mon-qg-git-lot-t2-exemple.vercel.app', 'localhost', '127.0.0.1', '']) assert.equal(triPermis(h), false, h);
  const j = lire('public/jour.js');
  assert.match(j, /const trier = \(\) => \(triPermis\(location\.hostname\) \? fetch\('\/api\/tri'/);
  assert.equal((j.match(/fetch\('\/api\/tri'/g) || []).length, 1, 'un seul appel à /api/tri, gardé');
});

function monde() {
  brancherGuichet({ fiches: async () => [], journal: async () => [], noterJournal: async () => {}, noterFiche: async () => {}, filAvance: async () => null, mailParObjet: async () => null, mailDeLaPersonne: async () => null, coachNotion: async () => [] });
  const base = baseMemoire({ qg_relances: [
    { id: 'a', objet: 'Devis toiture inventé', contact: null, statut: 'ouverte', genre: 'attente', envoye_le: '2026-11-30', prochaine: '2026-12-07', nb_relances: 0, destinataires: [], version: 1 },
    { id: 'b', objet: 'Bail du garage inventé', contact: 'Agence Exemple <agence@exemple.test>', statut: 'ouverte', genre: 'attente', envoye_le: '2026-11-30', prochaine: '2026-12-07', nb_relances: 0, destinataires: [], version: 1 }
  ] });
  return { base, k: coeur({ base, aujourdhui: () => '2026-12-07' }) };
}

test('C119 : attente sans adresse → 1 question « À qui envoyer… ? », pas de doublon au 2e passage, T5 ne la compte pas', async () => {
  const { base, k } = monde();
  const appels = [];
  const f = async (u) => { appels.push(u); return { ok: true, json: async () => ({ id: 'brouillon-1', webLink: 'https://outlook.example/b' }) }; };
  const prep = (at, r) => preparerRelance(at, r, { f, ia: async () => ({ texte: '' }) });
  const verifiees = new Set(['a', 'b']);
  const b1 = await preparerRelancesDues(k, { aujourdhui: '2026-12-07', verifiees, at: 'faux', preparer: prep });
  assert.deepEqual([b1.prepares, b1.echecs, b1.questions], [['Bail du garage inventé'], ['Devis toiture inventé'], ['Devis toiture inventé']]);
  const qs = await base.lire('qg_questions', { statut: 'ouverte' });
  assert.equal(qs.length, 1);
  assert.equal(qs[0].action.type, TYPE_ADRESSE);
  assert.equal(qs[0].texte, 'À qui envoyer la relance « Devis toiture inventé » ?');
  assert.ok(appels.every((u) => !/Devis toiture/.test(decodeURIComponent(u))), 'aucun appel Outlook ni IA pour l’attente sans adresse');
  // 2e passage (même jour ou nuit suivante) : aucune nouvelle question, aucun nouvel essai de brouillon
  const b2 = await preparerRelancesDues(k, { aujourdhui: '2026-12-07', verifiees, at: 'faux', preparer: prep });
  assert.deepEqual([b2.echecs.length, b2.questions.length], [0, 0]);
  assert.equal((await base.lire('qg_questions', {})).length, 1, 'pas de doublon');
  // T5 (MES2) : pas comptée tant que la question est ouverte ; sans la question, elle serait comptée (contrôle)
  const relances = await base.lire('qg_relances', {}), prepares = await base.etats('relance-brouillon:');
  assert.equal(compteursDuJour({ relances, questions: qs, prepares }, '2026-12-07').T5.detail.relances_non_preparees, 0);
  assert.equal(compteursDuJour({ relances, questions: [], prepares }, '2026-12-07').T5.detail.relances_non_preparees, 1);
});

test('C119 : réponses à « À qui envoyer… ? » : adresse (Claude) = contact noté ; Oui = tâche du jour et attente close ; Non = dans 7 jours', async () => {
  for (const [choix, attendu] of [['devis@couvreur-exemple.test', 'adresse'], ['Oui', 'tache'], ['Non', 'plus tard']]) {
    const { base, k } = monde();
    await preparerRelancesDues(k, { aujourdhui: '2026-12-07', verifiees: new Set(['a']), at: 'faux', preparer: (at, r) => preparerRelance(at, r) });
    const [q] = await base.lire('qg_questions', { statut: 'ouverte' });
    await k.repondre(q.id, choix);
    const r = await base.un('qg_relances', 'id', 'a');
    if (attendu === 'adresse') { assert.deepEqual([r.statut, r.destinataires, r.contact], ['ouverte', ['devis@couvreur-exemple.test'], 'devis@couvreur-exemple.test']); }
    if (attendu === 'tache') {
      assert.deepEqual([r.statut, r.ferme_raison], ['fermee', 'tache']);
      const t = (await base.lire('qg_taches', { statut: 'ouverte' })).find((x) => x.titre === 'Relancer : Devis toiture inventé');
      assert.ok(t && t.date === '2026-12-07', 'tâche du jour');
    }
    if (attendu === 'plus tard') assert.deepEqual([r.statut, r.prochaine], ['ouverte', '2026-12-14']);
  }
  brancherGuichet();
  // Claude peut répondre l'adresse (repondre_question) : seulement pour cette question
  assert.match(lire('api/_coeur/pont.js'), /\(q\.action \|\| \{\}\)\.type === 'adresse_relance' && \/\^\[\\w\.\+-\]\+@/);
});

test('C119 : ajouter_relance refuse une attente sans contact ni mail (message clair) ; une échéance n’est pas concernée', async () => {
  const { OUTILS } = await import('../api/_outils_dossiers.js');
  const o = OUTILS.find((x) => x.name === 'ajouter_relance');
  const r = await o.run({ dossier: 'Attestation inventée' });
  assert.deepEqual([r.cree, r.refuse], [false, true]);
  assert.match(r.raison, /Pas d’attente sans destinataire : donne contact/);
  const r2 = await o.run({ dossier: 'Attestation inventée', contact: '   ' });
  assert.equal(r2.refuse, true);
  const src = lire('api/_outils_dossiers.js');
  assert.ok(src.indexOf('Pas d’attente sans destinataire') > src.indexOf('if (isDay(a.date_limite))'), 'contrôle après la branche des échéances');
});
