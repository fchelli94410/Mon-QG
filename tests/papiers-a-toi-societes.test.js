// D321 (16/12/2026, points 3 et 6) : la demande mensuelle « À toi de faire » des papiers sans preuve vaut aussi pour chaque
// société aux relevés jugés, après la lecture de nuit des papiers (api/_garde.js). Perso et sociétés sans
// débits jugés jamais touchées ; une lecture incomplète n'est jamais « 0 ligne ». Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apresEtatsSocietes } from '../api/_papiers_a_toi.js';
import { validerDemande } from '../api/_a_toi.js';

const T = Date.parse('2026-12-16T03:00:00Z');
const etatSimule = (depart = []) => { let v = depart; return { lire: async () => v, ecrire: async (_k, x) => { v = x; }, get: () => v }; };
const soc = (nom, aj, q, extra = {}) => ({ nom, erreursLecture: [], banque: { aJustifier: Array.from({ length: aj }, (_, i) => ({ cle: `c${i}` })), nonLus: [], entrees: { questions: Array.from({ length: q }, () => ({})) } }, ...extra });

test('D321 : une demande par société jugée, lien vers sa revue unique, perso et contrôle sans relevé ignorés', async () => {
  const e = etatSimule();
  const f = await apresEtatsSocietes(2026, [{ nom: 'Sociétés (contrôle)' }, soc('FCI', 12, 3), soc('Chelsy Invest', 1, 0), { nom: 'Compta perso', erreursLecture: [], banque: { aJustifier: [], nonLus: [] } }], ['participations', 'fci', 'chelsy', 'perso'], { maintenant: T, etat: e });
  assert.deepEqual(f.map((x) => x.societe), ['fci', 'chelsy']);
  const l = e.get();
  assert.equal(l.length, 2);
  for (const d of l) assert.deepEqual(validerDemande(d), []);
  const fci = l.find((d) => d.sujet.startsWith('papiers-sans-preuve|fci|2026|'));
  assert.equal(fci.lien, '/compta?e=fci&an=2026&o=2&ouvrir=revue');
  assert.match(fci.quoi, /^FCI 2026 : 12 dépenses sans papier et 3 entrées/);
  assert.match(l.find((d) => d.sujet.includes('|chelsy|')).quoi, /^Chelsy Invest 2026 : 1 dépense sans papier$/);
});

test('D321 : lecture incomplète (erreur, relevé non lu, entrées en panne) = rien écrit, la demande ouverte reste', async () => {
  const e = etatSimule();
  await apresEtatsSocietes(2026, [soc('FCI', 2, 0)], ['fci'], { maintenant: T, etat: e });
  const avant = JSON.stringify(e.get());
  for (const panne of [soc('FCI', 0, 0, { erreursLecture: ['relevé : illisible'] }), soc('FCI', 0, 0, { erreur: 'société inconnue' }), { nom: 'FCI', erreursLecture: [], banque: { aJustifier: [], nonLus: [{ compte: 'x' }], entrees: { questions: [] } } }, { nom: 'FCI', erreursLecture: [], banque: { aJustifier: [], nonLus: [], entrees: { erreur: 'panne', questions: [] } } }, { nom: 'FCI', erreursLecture: [], banque: { aJustifier: [] } }, null,
    { nom: 'FCI', erreursLecture: [], banque: { aJustifier: [], nonLus: [], etat: 'contrôle impossible', entrees: { questions: [] } } },
    { nom: 'FCI', erreursLecture: [], banque: { aJustifier: [], nonLus: [], moisManquants: ['2026-11'], entrees: { questions: [] } } },
    { nom: 'FCI', erreursLecture: [], banque: { aJustifier: [], nonLus: [], comptesManquants: [{ compte: 'x', mois: ['2026-11'] }], entrees: { questions: [] } } },
    { nom: 'FCI', erreursLecture: [], banque: { aJustifier: [], nonLus: [], alertesFin: ['relevé arrêté au 26/10'], entrees: { questions: [] } } }]) {
    await apresEtatsSocietes(2026, [panne], ['fci'], { maintenant: T + 3600e3, etat: e });
    assert.equal(JSON.stringify(e.get()), avant, 'une panne ne ferme jamais la demande');
  }
});

test('D321 : plus rien sans preuve = la demande de la société se ferme seule, celle des autres entités reste', async () => {
  const e = etatSimule();
  await apresEtatsSocietes(2026, [soc('FCI', 2, 0), soc('Chelsy Invest', 1, 0)], ['fci', 'chelsy'], { maintenant: T, etat: e });
  await apresEtatsSocietes(2026, [soc('FCI', 0, 0)], ['fci'], { maintenant: T + 86400e3, etat: e });
  const l = e.get();
  assert.equal(l.find((d) => d.sujet.includes('|fci|')).statut !== 'ouverte', true);
  assert.equal(l.find((d) => d.sujet.includes('|chelsy|')).statut, 'ouverte');
});

test('D321 (relecture) : heure de fin dépassée = arrêt avant d\'écrire', async () => {
  const e = etatSimule();
  await assert.rejects(apresEtatsSocietes(2026, [soc('FCI', 2, 0)], ['fci'], { maintenant: T, etat: e, avant: (x) => { throw new Error(`temps dépassé avant « ${x} »`); } }), /temps dépassé/);
  assert.deepEqual(e.get(), []);
});
