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
