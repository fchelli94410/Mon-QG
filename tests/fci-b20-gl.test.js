// Lot FCI-B2-0 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2.md, accord du coordinateur : seulement l'entrée FCI de
// config/journal-entites.json) : grand livre du cabinet de FCI rangé en faits (lecteur gl du fil Chelsy, v2) par le robot « Journal de
// banque », tant que l'entité n'a pas d'étape « pièces et journal » (fec.<E> absent). Exactement un grand livre, sinon robot rouge.
// Test écrit avant le code ; données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { reglagesPiece } from '../api/_compta_faits_entite.js';

const J = createRequire(import.meta.url)('../config/journal-entites.json');

test('B20-1 : réglage FCI : grand livre seul, motif sans nom, exercice dans le nom ; CHELSY inchangé', () => {
  assert.deepEqual(Object.keys(J.pieces.FCI).sort(), ['gl', 'jur', 'liasse', 'liasse_precedente', 'racine'], 'lot FCI-32ter-1 : plaquette N-1 ; lot FCI-B3-AFF : PV de décisions (jur) ; lot FCI-B3-34-1 : plaquette N (liasse)');
  assert.ok(J.fec.FCI.journal === undefined && J.entites.FCI, 'lot FCI-B3-78a-1b : FCI a son journal (étape « pièces et journal ») ; grand livre et inventaire gardés par charger.mjs');
  assert.ok(!('journal' in J.fec.CHELSY), 'CHELSY inchangé');
  const r = reglagesPiece('FCI', 2025, 'gl');
  assert.ok(r.dossier.endsWith('/217 - Bilans et impôts'));
  assert.ok(r.motif.test('2026-11-25 - Grand livre comptable - X - Y Z (GD LIVRE 2025 X).pdf'));
  assert.ok(!r.motif.test('2026-11-25 - Grand livre comptable - X - Y Z (GD LIVRE 2024 X).pdf'));
  assert.ok(!r.motif.test('2025 - Bilan - X.pdf'));
  assert.ok(!/[a-z]{3,} [A-Z]{3,}/.test(J.pieces.FCI.gl.motif), 'aucun nom de personne');
  assert.equal(J.pieces.CHELSY.gl.motif, '^{an} - Grand livre - .+\\.pdf$');
});

const passage = async (reponses, fec = { ok: true, deja: true, lignes: 9 }, fecs = []) => {
  const { rangerGrandLivre } = await import('../compta/preuves/charger.mjs');
  const logs = [], appels = [];
  let i = 0;
  const appel = async (q, corps) => { if (/op=fecfaits/.test(q)) { fecs.push(q); return fec; } if (/precedente=1/.test(q)) return { ok: true, deja: true, pieces: 1, faits: 1, aProuver: 0 }; appels.push(q); return reponses[Math.min(i++, reponses.length - 1)]; };
  const ecarts = await rangerGrandLivre(2025, 'FCI', appel, (m) => logs.push(m));
  return { ecarts, logs, appels, fecs };
};

test('B20-2 : un grand livre rangé = vert, journal sans montant ; zéro ou deux = rouge ; refus serveur = rouge', async () => {
  const ok = { ok: true, deja: true, pieces: 1, lus: 0, faits: 9, aProuver: 2, comptes: 3, ecritures: 7, ecrituresAProuver: 1, ecrites: 0, // lot B2-1a-1 : FCI a un réglage d'inventaire
    inventaire: { ok: true, erreurs: [], compteurs: { pieces: 1, lignes: 2, prouvees: 0, aProuver: 1, sansStatut: 0, horsRubrique: 0, ouverture: 0, aNouveaux: 0, aNouveauxConformes: 0, soldes: 1, soldesNonRetenus: 0, soldesSansStatut: 0 } } }; // lot B2-2-2 : à-nouveaux
  let r = await passage([ok]);
  assert.equal(r.ecarts, 0);
  assert.ok(r.appels.every((q) => /op=piecesentite&an=2025&entite=FCI&sorte=gl/.test(q)));
  assert.ok(r.logs.some((l) => /gl FCI 2025 : 1 pièce/.test(l)));
  r = await passage([{ ...ok, pieces: 0 }]);
  assert.equal(r.ecarts, 1);
  assert.ok(r.logs.some((l) => /ÉCART grand livre/.test(l)));
  assert.equal((await passage([{ ...ok, pieces: 2 }])).ecarts, 1);
  assert.equal((await passage([{ ok: false, erreur: 'panne' }])).ecarts, 1);
  assert.ok(r.logs.length);
  // relecture code 1 (GRAVE) : 1 fichier rangé mais aucun compte ou aucune écriture lus = rouge, aussi au passage suivant (deja)
  assert.equal((await passage([{ ...ok, comptes: 0, ecritures: 0 }])).ecarts, 1);
  assert.equal((await passage([{ ...ok, ecritures: 0 }])).ecarts, 1);
  assert.ok((await passage([ok])).logs.some((l) => /3 comptes, 7 écritures lues, 1 à prouver/.test(l)));
});

test('B20-3 : entité sans réglage gl, ou avec étape « pièces et journal » (fec réglé) : rien appelé', async () => {
  const { rangerGrandLivre } = await import('../compta/preuves/charger.mjs');
  const appels = [];
  const appel = async (q) => { appels.push(q); return { ok: true }; };
  assert.equal(await rangerGrandLivre(2025, 'CHELSY', appel, () => {}), 0);
  assert.equal(await rangerGrandLivre(2025, 'LMNP', appel, () => {}), 0);
  assert.equal(appels.length, 0);
});

test('B20-4 (lot B2-2-1, B3-78a-1b) : FEC N-1 rangé avant le grand livre (entité avec inventaire) ; FEC non rangé = rouge', async () => {
  const ok = { ok: true, deja: true, pieces: 1, lus: 0, faits: 9, aProuver: 2, comptes: 3, ecritures: 7, ecrituresAProuver: 1, ecrites: 0,
    inventaire: { ok: true, erreurs: [], compteurs: { pieces: 1, lignes: 2, prouvees: 0, aProuver: 1, sansStatut: 0, horsRubrique: 0, ouverture: 1, ouvertureConformes: 1, aNouveaux: 2, aNouveauxConformes: 2, soldes: 1, soldesNonRetenus: 0, soldesSansStatut: 0 } } };
  let r = await passage([ok]);
  assert.equal(r.ecarts, 0); assert.deepEqual(r.fecs, ['op=fecfaits&an=2024&entite=FCI']);
  assert.ok(r.logs.some((l) => /dont 1 conformes au FEC 2024/.test(l)));
  r = await passage([ok], { ok: false, erreur: 'absent' });
  assert.equal(r.ecarts, 1); assert.equal(r.appels.length, 0, 'grand livre non rangé si le FEC manque');
});

test('B20-5 (lot B2-2-2) : à-nouveaux comptés au journal ; compteurs absents = rouge', async () => {
  const k = { pieces: 1, lignes: 2, prouvees: 0, aProuver: 1, sansStatut: 0, horsRubrique: 0, ouverture: 0, soldes: 1, soldesNonRetenus: 0, soldesSansStatut: 0 }; // lot B2-3-2 : soldes
  const ok = { ok: true, deja: true, pieces: 1, lus: 0, faits: 9, aProuver: 2, comptes: 3, ecritures: 7, ecrituresAProuver: 1, ecrites: 0 };
  let r = await passage([{ ...ok, inventaire: { ok: true, erreurs: [], compteurs: { ...k, aNouveaux: 4, aNouveauxConformes: 3 } } }]);
  assert.equal(r.ecarts, 0); assert.ok(r.logs.some((l) => /à-nouveaux FCI 2025 : 4 comptes, 3 conformes au FEC 2024, 1 avec écart/.test(l)));
  r = await passage([{ ...ok, inventaire: { ok: true, erreurs: [], compteurs: k } }]);
  assert.equal(r.ecarts, 1);
});
