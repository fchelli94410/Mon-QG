// Audit 16 du 05/12/2026 (api/_lmnp.js, api/_gestion.js).
//  m1. fichierCouvreCase passait au moteur une date du jour factice (01/01/2000) : pour un document « cumul » (export à jour à moins
//      de 40 jours), tout fichier vu ailleurs paraissait récent. Désormais la vraie date du jour (celle des cases) est passée.
//  m2. nonReconnus (« à classer ») lisait le document sans sa fusion parAn[an], alors que cases() la fait : un même fichier était
//      « ok » dans la case et listé « à classer ». Une seule règle : docDeLAnnee (cases, casesGestion, nonReconnus, trouverAilleurs).
import test from 'node:test';
import assert from 'node:assert/strict';
const { BIENS, cases, nonReconnus, trouverAilleurs, fichierCouvreCase, docDeLAnnee } = await import('../api/_lmnp.js');

const AUJ = '2026-12-05';

test('m1 : export « cumul » vieux de plus de 40 jours ne couvre pas la case ailleurs (vraie date du jour)', () => {
  const bunq = BIENS.find((b) => b.id === 'banques').docs.find((d) => d.id === 'bunq');
  const vieux = { nom: '2026-03-02 - bunq export compte principal.pdf', dossier: 'Banques/bunq/2026', lien: 'x' };
  const [c] = cases(bunq, [vieux], 2026, AUJ);
  assert.equal(c.etat, 'manque');
  assert.equal(trouverAilleurs(bunq, c, [vieux], /bunq/i, cases, AUJ), null);
  assert.equal(fichierCouvreCase(bunq, c, vieux, cases, AUJ), false);
  // un export récent (moins de 40 jours) couvre toujours
  const recent = { nom: '2026-11-20 - bunq export compte principal.pdf', dossier: 'Ailleurs/bunq', lien: 'y' };
  assert.ok(trouverAilleurs(bunq, c, [recent], /bunq/i, cases, AUJ));
  // sans date passée : la date du jour de Paris (jamais 2000-01-01)
  assert.equal(fichierCouvreCase(bunq, c, vieux), false);
});

test('m2 : parAn appliqué aussi dans « à classer » (un fichier « ok » dans la case n\'est pas à classer)', () => {
  const cbv = BIENS.find((b) => b.id === 'courbevoie');
  const rapport = cbv.docs.find((d) => d.id === 'rapport');
  for (const nom of ['2025 - Rapport annuel Cleerz Courbevoie.pdf', 'Rapport annuel Cleerz 2025 - Courbevoie.pdf', '2026-01-15 - Rapport annuel Cleerz 2025.pdf']) {
    const f = { id: 'id-' + nom.length, nom, dossier: 'LMNP25/Courbevoie', lien: 'x' };
    const cs = cases(rapport, [f], 2025, AUJ);
    assert.ok(cs.some((c) => c.etat === 'ok'), nom);
    assert.equal(nonReconnus(cbv.docs, [f], 2025, {}).length, 0, nom);
  }
});

test('m2 : docDeLAnnee est la seule règle (idempotente, sans parAn inchangé)', () => {
  const rapport = BIENS.find((b) => b.id === 'courbevoie').docs.find((d) => d.id === 'rapport');
  const d25 = docDeLAnnee(rapport, 2025);
  assert.equal(d25.freq, 'an');
  assert.deepEqual(docDeLAnnee(d25, 2025), d25);
  assert.equal(docDeLAnnee(rapport, 2026), rapport);
});
