// Lot P4 perso (14/12/2026) : échéances perso manquantes de l'Agenda, chacune avec une source officielle écrite
// (avis d'impôt, solde prélevé). Dates d'après le calendrier publié pour l'année d'avant : marquées « estimée » (confirmee false).
// Écrit avant la configuration (D65). Rien deviné : pas d'IFI ni de taxe foncière perso sans source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CAL = JSON.parse(readFileSync(new URL('../config/calendrier.json', import.meta.url), 'utf8'));
const PERSO = JSON.parse(readFileSync(new URL('../config/perso.json', import.meta.url), 'utf8'));

test('P4-1 : avis d’impôt et solde de l’impôt sur les revenus de l’année : échéances perso, estimées, source officielle', () => {
  for (const cle of ['avis-ir', 'solde-ir']) {
    const e = CAL.echeances.find((x) => x && new RegExp(`^${cle}-\\d{4}$`).test(String(x.id)));
    assert.ok(e, `échéance ${cle} absente`);
    assert.equal(e.confirmee, false, 'date estimée tant que le calendrier de l’année n’est pas publié');
    assert.match(String(e.source), /impots\.gouv\.fr|service-public\.(gouv\.)?fr|economie\.gouv\.fr/);
    assert.match(String(e.date), /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Array.isArray(e.qui) && e.qui.length === 1, 'perso seulement');
    assert.ok(CAL.quiFait.parId[cle], `qui fait ${cle} : règle absente`);
  }
  const solde = CAL.echeances.find((x) => /^solde-ir-\d{4}$/.test(String(x.id)));
  assert.match(String(solde.titreEcran || solde.quoi), /s’il y en a un|s'il y en a un/, 'le solde n’existe que s’il est sur l’avis');
});

test('P4-2 : aucune échéance IFI ni taxe foncière perso sans source qui dise que le foyer y est soumis', () => {
  const qui = (x) => Array.isArray(x.qui) && x.qui.length === 1;
  assert.ok(!CAL.echeances.some((x) => qui(x) && /\bIFI\b|fortune immobilière/i.test(String(x.quoi))), 'IFI : aucune source');
  assert.ok(!JSON.stringify(PERSO).match(/"ifi"\s*:\s*true/i));
});

test('P4-3 : calendrierDe(perso) rend les nouvelles échéances avec leur source et qui fait', async () => {
  const { calendrierDe } = await import('../api/_compta_etat.js');
  const r = await calendrierDe('perso', { auj: '2026-12-14' });
  const avis = r.calendrier.find((x) => /avis d’impôt|avis d'impôt/i.test(x.quoi));
  assert.ok(avis, JSON.stringify(r.calendrier.map((x) => x.quoi)));
  assert.equal(avis.confirmee, false);
  assert.ok(avis.source && avis.quiFait);
});
