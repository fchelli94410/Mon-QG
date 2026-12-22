// Lot FCI-B3-34-4 (22/12/2026, liste des cas cas-B3-34-4.md v2 relue « pro ») : un fichier hors motif d'un type de la liste fermée
// « autresPieces » (config de l'entrée) est signalé « autre » et ne coupe plus les liens par nom ; tout autre hors motif bloque.
// Données inventées (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { entreeDe, listerDocuments, rangerDocuments, annuelsControles, LECTEURS, autresDe } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const sha = (t) => createHash('sha256').update(t).digest('hex');
const E = entreeDe('FCI', 'conventions');
const RAPPORT = '2030-12-31 - Rapport special conventions - 1 - FCI.pdf';

/** OneDrive simulé : le dossier de l'exercice rend ces fichiers */
async function lister(noms, an = 2030) {
  const avant = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).includes(encodeURIComponent(String(an)) + ':/children')
    ? { ok: true, status: 200, json: async () => ({ value: noms.map((n, i) => ({ name: n, id: `f${i}`, file: {} })) }) }
    : { ok: false, status: 404, json: async () => ({}) });
  try { return await listerDocuments('at', an, 'FCI', 'conventions'); } finally { globalThis.fetch = avant; }
}
const autres = async (nom) => { const l = await lister([RAPPORT, nom]); assert.equal(l.ok, true, l.erreur); return l.horsMotif.map((x) => !!x.autre); };

test('344-1 : forme du cas réel (jugement daté, nommé pour l\'entité) : « autre » ; la config de l\'entrée a la liste fermée', async () => {
  assert.equal(typeof E.autresPieces, 'string');
  assert.deepEqual(await autres('2030-05-14 - Jugement exemple invente - FCI.pdf'), [true]);
  assert.deepEqual(await autres('2030-03-10 - Kbis - FCI.pdf'), [true]);
  assert.deepEqual(await autres('2030-03-10 - Statuts mis a jour - FCI.pdf'), [true]);
});

test('344-2 à 8 : pièges : rapport mal nommé, sans date, autre entité, casse, pluriel, garde rapport/convention, extension : bloquent', async () => {
  for (const n of ['2030-12-31 - Rapport special conventions - FCI.pdf', '2030-06-30 - Rapport special conventions - 3 - FCI.pdf', 'Jugement 2030.pdf',
    '2030-05-14 - Jugement x - AUTRE.pdf', '2030-05-14 - jugement x - FCI.pdf', '2030-05-14 - Jugements divers - FCI.pdf',
    '2030-12-31 - Statuts et rapport special conventions - FCI.pdf', '2030-05-14 - Jugement - Rapport conventions - FCI.pdf',
    '2030-05-14 - Jugement RAPPORT x - FCI.pdf', '2030-05-14 - Statuts CONVENTION x - FCI.pdf', '2030-05-14 - Statuts rapport conventions réglementées - FCI.pdf',
    '2030-05-14 - Jugement x - FCI.docx', 'scan.pdf']) assert.deepEqual(await autres(n), [false], n);
});

test('344-9 : entrée listerTout sans autresPieces : un jugement daté reste un hors motif sans « autre » (bloque)', async () => {
  const f = entreeDe('FCI', 'frais'); assert.equal(f.autresPieces, undefined);
  const avant = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ value: [{ name: '2030-05-14 - Jugement exemple invente - FCI.pdf', id: 'j', file: {} }] }) });
  try {
    const l = await listerDocuments('at', 2030, 'FCI', 'frais');
    assert.equal(l.ok, true, l.erreur); assert.ok(l.horsMotif.length >= 1); assert.ok(l.horsMotif.every((x) => x.autre === undefined));
  } finally { globalThis.fetch = avant; }
});

test('344-9b : garde abrégée « Rapp. », « conv. » : jamais « autre »', async () => {
  assert.deepEqual(await autres('2030-12-31 - Statuts - Rapp. special conv. - FCI.pdf'), [false]);
});

test('344-10 : autresPieces vide, non chaîne ou invalide : illisible (false) ; absente : null', () => {
  for (const v of ['', '   ', ['a'], 12, '(']) assert.equal(autresDe({ autresPieces: v }), false, JSON.stringify(v));
  assert.equal(autresDe({}), null);
  assert.ok(autresDe({ autresPieces: '^x$' }) instanceof RegExp);
});

const serveur = (horsMotif) => {
  const faits = creerFaits(stockageMemoire());
  return { faits, d: { faits, lister: async () => ({ ok: true, fichiers: [], horsMotif }), telecharger: async () => ({}), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') } };
};

test('344-11 : bout en bout : jeu rangé (autre + raison propre) puis annuelsControles : seul « autre » sort de horsControle', async () => {
  const L = LECTEURS['rapport-conventions'];
  for (const [hors, attendu] of [[[{ id: 'j', nom: '2030-05-14 - Jugement x - FCI.pdf', autre: true }], 0], [[{ id: 'j', nom: '2030-05-14 - Jugement x - FCI.pdf', autre: true }, { id: 's', nom: 'scan.pdf' }], 1]]) {
    const s = serveur(hors);
    const r = await rangerDocuments('at', 2025, { documents: [] }, s.d, 'FCI', 'conventions');
    assert.equal(r.ok, true, r.erreur); assert.equal(r.horsMotif, hors.length); assert.equal(r.autres, 1);
    const j = (await s.faits.jeuActif('documents-fci-conventions', 2025)).valeur;
    assert.equal(j.version_code, L.version);
    const a = j.hors_motif.find((x) => x.id === 'j');
    assert.equal(a.autre, true); assert.match(a.raison, /autre pièce rangée ici/);
    if (hors.length > 1) assert.match(j.hors_motif.find((x) => x.id === 's').raison, /mal nommé/);
    const c = (await annuelsControles(2025, 'FCI', s.faits)).find((x) => x.id === 'conventions');
    assert.equal(c.horsControle, attendu, JSON.stringify(hors.map((x) => x.id)));
  }
});

test('344-12 : ancien jeu sans champ « autre » : le hors motif compte (bloque)', async () => {
  const L = LECTEURS['rapport-conventions'];
  const faits = { jeuActif: async (nom) => (nom === 'documents-fci-conventions' ? { cle: 'jeu:c', valeur: { version_code: L.version, docs: [], manquants: [], hors_motif: [{ id: 'j', nom: '2030-05-14 - Jugement x - FCI.pdf' }] } } : null), faitsDuDoc: async () => [] };
  assert.equal((await annuelsControles(2030, 'FCI', faits)).find((x) => x.id === 'conventions').horsControle, 1);
});

test('344-13 : rangement : réglage illisible remonté tel quel, rien écrit', async () => {
  const s = serveur([]);
  const r = await rangerDocuments('at', 2025, { documents: [] }, { ...s.d, lister: async () => ({ ok: false, erreur: 'réglage illisible : autresPieces (expression non vide attendue)' }) }, 'FCI', 'conventions');
  assert.equal(r.ok, false); assert.match(r.erreur, /^réglage illisible/);
  assert.equal(await s.faits.jeuActif('documents-fci-conventions', 2025), null);
});
