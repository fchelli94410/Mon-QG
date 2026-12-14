// D167 (14/12/2026, point 7 de LISTE-100) : chaque papier attendu a une date où on vient le chercher.
// Le moteur des cases (api/_gestion.js › casesGestion) donne une date limite à chaque case en manque ; l'état des sociétés
// (etat_gestion, api/_outils_notes.js › lignesEtatGestion) la transmet à l'écran /compta (Agenda : ligne datée, plus « Sans date »).
import test from 'node:test';
import assert from 'node:assert/strict';
import { casesGestion } from '../api/_gestion.js';
import { documentsCollecte } from '../api/_agenda_collecte.js';
import { lignesEtatGestion } from '../api/_outils_notes.js';

test('D167 : toute case en manque d’un document attendu (sociétés et location meublée) a une date limite', () => {
  const sans = [];
  for (const x of documentsCollecte()) {
    for (const c of casesGestion(x.doc, [], 2026, '2026-12-31')) if (c.etat === 'manque' && !c.limite) sans.push(`${x.cle} ${c.periode}`);
  }
  assert.deepEqual(sans, []);
});

test('D167 : etat_gestion transmet la date limite de chaque papier manquant', () => {
  const d = { groupes: [{ id: 'g', nom: 'Banque', docs: [{ id: 'd', nom: 'Relevé', ou: 'site', cases: [{ etat: 'manque', periode: '2026-01', libelle: 'janvier', limite: '2026-02-10' }, { etat: 'manque', periode: '2026-02', libelle: 'février' }] }] }] };
  const l = lignesEtatGestion(d, 'manque');
  assert.equal(l[0].limite, '2026-02-10');
  assert.equal('limite' in l[1], false, 'sans date du moteur : rien d’inventé');
});

test('D167 (prod 14/12) : une case reçue garde sa date limite, donc une case générique repassée « manque » par les débits aussi', async () => {
  const { appliquerCaseGenerique } = await import('../api/_case_generique.js');
  const doc = { id: 'note', nom: 'Factures du mois', freq: 'mois', mois: [1, 2], jour: 28, mots: /./, collecte: 'toi' };
  const cs = casesGestion(doc, [{ nom: '2026-01-15 - facture.pdf', id: 'x', pour: 'note' }], 2026, '2026-12-14');
  const jan = cs.find((c) => c.periode === '2026-01');
  assert.equal(jan.etat, 'ok');
  assert.ok(jan.limite);
  const e = appliquerCaseGenerique({ groupes: [{ id: 'g', docs: [{ id: 'note', cases: cs }] }] }, { mois: { '2026-01': { aJustifier: 1, exemples: ['x'], total: 1 } } }, new Set(['g|note']));
  const c = e.groupes[0].docs[0].cases.find((x) => x.periode === '2026-01');
  assert.equal(c.etat, 'manque');
  assert.equal(c.limite, jan.limite);
});
