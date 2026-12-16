// D314 (15/12/2026) : ce qui reste sans preuve après les voies automatiques = une demande « À toi de faire » par entité et par
// mois, bouton vers la revue unique ; jamais deux fois ; fermée seule quand plus rien ne manque. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { majDemandePapiers, VOIES_PAPIERS, apresDepot } from '../api/_papiers_a_toi.js';
import { validerDemande, repondre, VOIES } from '../api/_a_toi.js';

const T = Date.parse('2026-12-15T19:00:00Z');
const o = { entite: 'lmnp', nom: 'Location meublée', an: 2026, maintenant: T };

test('D314 : une demande valide (5 voies notées, bouton vers la revue), texte court', () => {
  const r = majDemandePapiers([], { ...o, depenses: 56, entrees: 66 });
  assert.equal(r.change, true);
  const d = r.ajoutee;
  assert.deepEqual(validerDemande(d), []);
  assert.equal(d.cause, 'info_utilisateur');
  assert.deepEqual(VOIES_PAPIERS.map((v) => v.voie).sort(), [...VOIES].sort());
  assert.equal(d.lien, '/compta?e=lmnp&an=2026&o=2&ouvrir=revue');
  assert.match(d.quoi, /56 dépenses sans papier et 66 entrées/);
  assert.equal(d.sujet, 'papiers-sans-preuve|lmnp|2026|2026-12');
});

test('D314 : jamais deux fois dans le mois, même après réponse ; une seule ouverte', () => {
  const r1 = majDemandePapiers([], { ...o, depenses: 3, entrees: 0 });
  const r2 = majDemandePapiers(r1.liste, { ...o, depenses: 5, entrees: 1, maintenant: T + 3600e3 });
  assert.equal(r2.liste.filter((x) => x.statut === 'ouverte').length, 1, 'déjà une demande ouverte : pas de 2e');
  const repondue = repondre(r1.liste, r1.ajoutee.id, { reponse: 'fait', maintenant: T + 7200e3 });
  const r3 = majDemandePapiers(repondue, { ...o, depenses: 2, entrees: 0, maintenant: T + 86400e3 });
  assert.equal(r3.change, false, 'même mois : jamais redemandée');
  const r4 = majDemandePapiers(repondue, { ...o, depenses: 2, entrees: 0, maintenant: Date.parse('2027-01-05T10:00:00Z') });
  assert.equal(r4.change, true, 'mois suivant : nouvelle demande');
});

test('D314 : plus rien sans preuve = demande fermée seule ; rien à demander = rien', () => {
  const r1 = majDemandePapiers([], { ...o, depenses: 1, entrees: 1 });
  const r2 = majDemandePapiers(r1.liste, { ...o, depenses: 0, entrees: 0 });
  assert.equal(r2.fermees.length, 1);
  assert.equal(r2.liste[0].statut, 'faite');
  assert.equal(majDemandePapiers([], { ...o, depenses: 0, entrees: 0 }).change, false);
  // une autre entité ou une autre année n'est pas touchée
  const r3 = majDemandePapiers(r1.liste, { ...o, an: 2027, depenses: 0, entrees: 0 });
  assert.equal(r3.change, false);
});

test('D314 : demande ouverte : ses nombres sont tenus à jour, sans nouvelle demande', () => {
  const r1 = majDemandePapiers([], { ...o, depenses: 56, entrees: 66 });
  const r2 = majDemandePapiers(r1.liste, { ...o, depenses: 50, entrees: 66 });
  assert.equal(r2.change, true);
  assert.equal(r2.liste.length, 1);
  assert.match(r2.liste[0].quoi, /50 dépenses/);
});

const etatSimule = (depart = []) => { let v = depart; return { lire: async () => v, ecrire: async (_k, x) => { v = x; }, get: () => v }; };
const lu = (aj, q, extra = {}) => async () => ({ juge: { aJustifierListe: Array(aj).fill({}), entrees: { questions: Array(q).fill({}), ...extra } } });

test('D314 apresDepot : lecture ratée des entrées = rien changé (jamais « 0 ligne »)', async () => {
  const e = etatSimule();
  await apresDepot(2026, lu(2, 3), { maintenant: T, etat: e });
  assert.equal(e.get().length, 1);
  for (const panne of [{ erreur: 'registre illisible' }, { alerte: 'coupé' }, { absent: true }]) {
    await apresDepot(2026, async () => ({ juge: { aJustifierListe: [], entrees: { questions: [], ...panne } } }), { maintenant: T, etat: e });
    assert.equal(e.get()[0].statut, 'ouverte', `panne ${Object.keys(panne)[0]} : la demande reste ouverte`);
  }
  await apresDepot(2026, lu(0, 0), { maintenant: T, etat: e });
  assert.equal(e.get()[0].statut, 'faite', 'tout prouvé : fermée seule');
});

test('D314 apresDepot : lecture trop longue = erreur bornée ; réponse donnée entre-temps gardée', async () => {
  await assert.rejects(apresDepot(2026, () => new Promise(() => {}), { etat: etatSimule(), delaiMs: 20 }), /relecture du pointage/);
  const e = etatSimule();
  await apresDepot(2026, lu(1, 0), { maintenant: T, etat: e });
  const id = e.get()[0].id;
  let lectures = 0; // la 2e lecture (juste avant d'écrire) voit la réponse de l'utilisateur
  const e2 = { lire: async () => (++lectures === 1 ? e.get() : repondre(e.get(), id, { reponse: 'fait' })), ecrire: e.ecrire };
  await apresDepot(2026, lu(3, 0), { maintenant: T, etat: e2 });
  assert.equal(e.get()[0].statut, 'faite');
});
