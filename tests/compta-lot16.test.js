// Lot 16 (20/12/2026, étape 4/5) : écrits AVANT le code.
// (1) une date imprimée en lettres (« 20 octobre 2025 », « 1er octobre 2025 », « October 20, 2025 », « 20. Oktober 2025 ») est
//     reconnue dans le texte de la pièce ; une autre date reste refusée.
// (2) le bien d'un versement de plateforme se lit sur le n° de propriété ou d'établissement imprimé dans le libellé
//     (source.proprietes de config/intermediaires.json) ; aucun n° = bien vide (règle 2).
// (3) chercher_base : filtre bien insensible aux tirets (« saintmaurice » = « saint-maurice »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dateDansTexte, chercherBase } from '../api/_compta_base.js';
import { bienDuLibelle } from '../compta/preuves/classement.js';

test('date en lettres reconnue, autre date refusée', () => {
  assert.ok(dateDansTexte('2025-10-20', 'Date de facture 20 octobre 2025 Total'));
  assert.ok(dateDansTexte('2025-10-01', 'Date de la commande 1er octobre 2025'));
  assert.ok(dateDansTexte('2025-02-04', 'Date : 4 février 2025'));
  assert.ok(dateDansTexte('2025-02-04', 'DATE : 04 FEVRIER 2025'));
  assert.ok(dateDansTexte('2025-10-20', 'Invoice date October 20, 2025'));
  assert.ok(dateDansTexte('2025-10-20', 'Rechnungsdatum 20. Oktober 2025'));
  assert.ok(dateDansTexte('2025-10-20', 'le 20/10/2025'));
  assert.ok(dateDansTexte('2025-10-20', '20.10.2025'));
  assert.ok(dateDansTexte('2025-10-20', '2025-10-20'));
  assert.ok(!dateDansTexte('2025-10-20', 'Date de facture 21 octobre 2025'));
  assert.ok(!dateDansTexte('2025-10-02', 'Date de facture 12 octobre 2025'));
  assert.ok(!dateDansTexte('2025-10-20', 'octobre 2025'));
});

test('bien du versement lu sur le n° de propriété imprimé dans le libellé', () => {
  const src = { proprietes: { '111': 'arles', '222': 'courbevoie' } };
  assert.equal(bienDuLibelle('Virement paypal | abritel,111,arles,13200,fr', src), 'arles');
  assert.equal(bienDuLibelle('VIR RECU | MOTIF: NO.x/ID.222 | REF: 9', src), 'courbevoie');
  assert.equal(bienDuLibelle('VIR RECU | REF: 1110', src), null);
  assert.equal(bienDuLibelle('VIR RECU | REF: 111 et 222', src), null, 'deux biens = rien par défaut');
  assert.equal(bienDuLibelle('Virement airbnb', {}), null);
});

test('config : Abritel et Booking ont leurs n° de propriété → bien', () => {
  const cfg = JSON.parse(readFileSync(new URL('../config/intermediaires.json', import.meta.url), 'utf8'));
  for (const id of ['abritel', 'booking-saint-maurice']) {
    const s = cfg.sources.find((x) => x.id === id);
    assert.ok(s && s.proprietes && Object.keys(s.proprietes).length >= 1, `${id} : proprietes`);
  }
});

test('chercher_base : filtre bien sans tiret', async () => {
  const lignes = [{ id: 'a', compte: 'b', date: '2025-02-24', montant: 100, libelle: 'abritel', regle: 'abritel', type: 'intermediaire', pcg: null, bien: 'saint-maurice' }];
  const depot = { etatLire: async (k) => (k.startsWith('base-banque') ? { lignes, maj: 'x' } : null), etatListe: async () => [] };
  const r = await chercherBase({ table: 'banque', an: 2025, bien: 'saintmaurice' }, { depot });
  assert.equal(r.nombre, 1, JSON.stringify(r).slice(0, 300));
});
