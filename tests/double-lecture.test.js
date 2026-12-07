// Double lecture (05/12, faille A09) : un chiffre lu dans un scan ou un avis n'est sûr qu'après une seconde lecture.
// Sans seconde lecture : noté mais « à relire » ; deux lectures différentes : rien n'est noté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { noterChiffre, chiffresARelire, noterChiffreDans } from '../api/_gestion.js';

// 06/12 (V1) : « sûr » = relu ET rattaché à la pièce lue (gardée par le serveur à la lecture de « avis 2026.pdf ») où figure le montant
const SHA = 'c'.repeat(64);
const memoire = () => {
  let base = {};
  const etat = { [`piece_lue:${SHA}`]: { noms: ['avis 2026.pdf'], le: '2026-12-06T09:00:00.000Z', texte: true, montants: [260400, 2674900], contextes: [{ c: 260400, avant: 'Avance de janvier 2026 : ' }, { c: 2674900, avant: 'Revenu fiscal de référence : ' }] } }; // pièce lue : texte, montants
  return { m: { etatLire: async (k) => JSON.parse(JSON.stringify(k === 'chiffres_connus' ? base : etat[k] || {})), etatEcrire: async (k, v) => { if (k === 'chiffres_connus') base = JSON.parse(JSON.stringify(v)); else etat[k] = v; } }, lire: () => base };
};

test('deux lectures égales : noté comme sûr', async () => {
  const s = memoire();
  const sans = await noterChiffre({ an: 2025, libelle: 'Avance de janvier', montant: 2604, montant_relu: '2 604', source: 'avis 2026' }, s.m);
  assert.equal(sans.relu, true); assert.equal(sans.prouve, false);
  assert.equal(chiffresARelire(s.lire()).length, 1, 'relu sans empreinte : encore à relire (V1)');
  const r = await noterChiffre({ an: 2025, libelle: 'Avance de janvier', montant: 2604, montant_relu: '2 604', source: 'avis 2026', empreinte: SHA }, s.m);
  assert.equal(r.relu, true); assert.equal(r.prouve, true);
  assert.deepEqual(chiffresARelire(s.lire()), []);
});

test('deux lectures différentes : refusé, rien n’est noté', async () => {
  const s = memoire();
  const r = await noterChiffre({ an: 2025, libelle: 'Avance de janvier', montant: 2604, montant_relu: 2640, source: 'avis 2026' }, s.m);
  assert.match(r.erreur, /deux lectures diffèrent/);
  assert.deepEqual(s.lire(), {});
});

test('une seule lecture : noté mais signalé « à relire » jusqu’à la seconde lecture', async () => {
  const s = memoire();
  const r = await noterChiffre({ an: 2025, cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 26749, source: 'avis 2026' }, s.m);
  assert.equal(r.a_relire, true);
  assert.deepEqual(chiffresARelire(s.lire()), [{ an: 2025, cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 26749, source: 'avis 2026' }]);
  await noterChiffre({ an: 2025, cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 26749, montant_relu: 26749, source: 'avis 2026', empreinte: SHA }, s.m);
  assert.deepEqual(chiffresARelire(s.lire()), []);
  // les anciens chiffres notés avant la règle (sans « relu ») sont à relire
  assert.equal(chiffresARelire({ annee2024: [{ libelle: 'X', montant: 1 }] }).length, 1);
  assert.equal(noterChiffreDans({}, { an: 2024, libelle: 'Y', montant: 2 }, 'd').annee2024[0].relu, false);
});
