// Lot base 3b (21/12/2026) : comptes rendus de gérants en faits (compta/faits/gerant.js, api/_compta_faits_gerants.js). Textes
// inventés à la mise en page des vrais (pdftotext -layout) : montants sous les titres de colonnes imprimés, sections, mot de
// passe jamais gardé, 2e passage = 0 lecture, règles changées = jeu refait depuis les faits rangés sans relire les PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faitsGerant, jeuGerant } from '../compta/faits/gerant.js';
import { rangerGerant, lignesGerant } from '../api/_compta_faits_gerants.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const pad = (/** @type {string} */ g, /** @type {number} */ col, /** @type {string} */ v) => g.padEnd(col - v.length) + v;
const TEXTE = [
  '  Monsieur Exemple',
  'Mot de passe : SECRET123',
  pad(pad(pad(' IMMEUBLE - 1, rue Fictive', 98, 'Détail'), 117, 'Recettes'), 134, 'Dépenses'),
  '  Lot fictif/1 Appartement',
  pad('  Loyer', 106, '620,00'),
  pad('  Total période', 121, '620,00'),
  '  Dépenses de l\'immeuble',
  pad('              05/11/2025 acompte du propriétaire', 121, '500,00'),
  pad('              13/11/2025 SERRURIER - Remplct serrure', 140, '286,00'),
  pad(pad('              30/11/2025 Honoraires (620,00 x 5%)', 63, ''), 140, '31,00'),
  pad(pad('  Total      immeuble', 121, '1 120,00'), 139, '317,00'),
  pad('  Solde', 120, '803,00'),
  ''
].join('\n');
const SOURCE = { id: 'gerant-x', faits: { type: 'gerant', bien: 'bien-x', annee: 'periode', sections: { recette: '^Lot ', depense: "^Dépenses de l'immeuble$" }, cloture: '^Solde\\b', ignorer: '^Total\\s+immeuble\\b', colonnes: [['Détail', 'detail'], ['Recettes', 'credit'], ['Dépenses', 'debit']] } };
const SHA = 'b'.repeat(64);
const f1 = { id: 'G1', nom: '2025-11 - Gérant - Relevé.pdf', modifie: '2026-12-01T00:00:00Z' };

test('lot 3b : un montant sous un titre de colonne = un fait (position, libellé, date, colonne) ; mot de passe jamais gardé', () => {
  const { doc, faits } = faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 });
  assert.ok(!JSON.stringify(faits).includes('SECRET123'));
  const serrure = faits.find(([, v]) => v.montant === 28600);
  assert.ok(serrure); assert.equal(serrure[1].date, '2025-11-13'); assert.equal(serrure[1].champs.colonne, 'Dépenses');
  assert.equal(TEXTE.slice(Number(/:o(\d+):/.exec(serrure[0])[1])).slice(0, 6), '286,00');
  assert.ok(!faits.some(([, v]) => v.montant === 62000 && v.champs.colonne === undefined), 'la base d\'un % n\'est pas un montant de colonne');
  assert.equal(doc[1].origine, 'texte');
  assert.throws(() => faitsGerant({ texte: 'rien\n', octetsSha: SHA, ...f1 }), /en-tête de colonnes/);
  assert.throws(() => faitsGerant({ texte: TEXTE, octetsSha: 'x', ...f1 }), /empreinte/);
});

test('lot 3b : jeu = classe par section imprimée, sens par colonne, exercice = période du nom, totaux', () => {
  const { doc, faits } = faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 });
  const { jeu } = jeuGerant(2025, [{ doc: doc[0], ...f1, faits }], SOURCE, new Date('2026-12-01T00:00:00Z'));
  const j = jeu[1];
  assert.deepEqual(j.totaux, { recette: { detail: 62000, credit: 62000 }, depense: { credit: 50000, debit: 31700 }, solde: { credit: 80300 } });
  assert.equal(j.lignes.find((l) => l.montant === 28600).bien, 'bien-x');
  assert.equal(jeuGerant(2026, [{ doc: doc[0], ...f1, faits }], SOURCE, new Date()).jeu[1].hors_exercice, 1);
  assert.equal(jeuGerant(2025, [{ doc: doc[0], ...f1, nom: 'sans période.pdf', faits }], SOURCE, new Date()).jeu[1].a_prouver.length, 1);
  assert.throws(() => jeuGerant(2025, [], { id: 'x', faits: { type: 'gerant' } }, new Date()), /règles des faits absentes/);
});

test('lot 3b : rangerGerant = liste à lire, rangement, 2e passage 0 lecture ; règles changées = jeu refait sans relire ; fichier modifié = refus', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'gerant-x', annee: [f1], precedente: [] }] }), maintenant: new Date('2026-12-01T00:00:00Z') };
  const a = await rangerGerant('jeton', 2025, 'gerant-x', {}, d);
  assert.deepEqual(a.aLire.map((x) => x.id), ['G1']); assert.equal(a.ecrites, 0);
  assert.match((await rangerGerant('jeton', 2025, 'gerant-x', { fichiers: [{ ...f1, modifie: 'autre', octetsSha: SHA, texte: TEXTE }] }, d)).erreur, /modifié/);
  const b = await rangerGerant('jeton', 2025, 'gerant-x', { fichiers: [{ ...f1, octetsSha: SHA, texte: TEXTE }] }, d);
  assert.equal(b.ok, true); assert.equal(b.lus, 1); assert.ok(b.lignes > 0);
  const c = await rangerGerant('jeton', 2025, 'gerant-x', {}, { ...d, maintenant: new Date('2026-12-01T00:01:00Z') });
  assert.equal(c.deja, true); assert.equal(c.ecrites, 0);
  const src2 = { ...SOURCE, faits: { ...SOURCE.faits, ignorer: '^(Total|Solde)\\b' } };
  const e = await rangerGerant('jeton', 2025, 'gerant-x', {}, { ...d, source: src2, maintenant: new Date('2026-12-01T00:02:00Z') });
  assert.equal(e.lus, 0); assert.equal(e.relus, 1); assert.equal(e.ecrites, 2, 'jeu + fin seulement');
  const v = await lignesGerant('gerant-x', 2025, faits);
  assert.ok(!v.lignes.some((l) => l.classe === 'solde')); assert.equal(v.complet, true);
  assert.match((await rangerGerant('jeton', 2025, 'inconnue', {}, { ...d, source: undefined })).erreur, /source sans lecteur/);
});
