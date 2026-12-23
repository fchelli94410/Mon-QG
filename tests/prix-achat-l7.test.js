// Point 4 (D95, 13/12/2026) : prix d'achat hors terrain des biens loués, lu sur l'acte, part du terrain lue au FEC du cabinet.
// Tests écrits avant le code (D65). Données réelles : config/lmnp.json et tests/donnees/lmnp-fec-2025.txt (copie du FEC Fideliance 2025).
import test from 'node:test';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { composantsDepuisFEC, controleComposants } from '../api/_lmnp_recoupements.js';
import { parseFEC } from '../api/_fec.js';
import { LMNP } from '../api/_config.js';
import { blocStatut, blocComposants } from '../api/_compta_bilan.js';

const cfg = /** @type {any} */ (LMNP);
const biens = cfg.biens.filter((b) => b.type === 'bien');
const fec = parseFEC(donnee('lmnp-fec-2025.txt'));

test('D95 : chaque bien loué a un prix hors terrain renseigné et sa source (acte, page, compte terrain du FEC)', () => {
  for (const b of biens) {
    assert.equal(typeof b.prixAchatHorsTerrain, 'number', `${b.nom} : prix hors terrain non renseigné`);
    const s = b.prixAchatSource;
    assert.ok(s && typeof s === 'object', `${b.nom} : prixAchatSource absent`);
    assert.ok(String(s.document || '').trim(), `${b.nom} : document source absent`);
    assert.ok(Number.isFinite(s.prix) && s.prix > 0, `${b.nom} : prix lu absent`);
    assert.ok(/^211\d*$/.test(String(s.compteTerrain || '')), `${b.nom} : compte terrain du FEC absent`);
    assert.ok(Number.isFinite(s.terrain) && s.terrain > 0, `${b.nom} : terrain lu au FEC absent`);
    assert.equal(Math.round((s.prix - s.terrain - (s.agencements || 0)) * 100), Math.round(b.prixAchatHorsTerrain * 100), `${b.nom} : prix hors terrain ≠ prix lu − terrain lu (− agencements compris dans une valeur d'entrée)`);
  }
});

testD('D95 : le terrain de la config est celui du FEC 2025 (compte 211…), au centime', () => {
  for (const b of biens) {
    const s = b.prixAchatSource, c = fec.comptes[String(s.compteTerrain)];
    assert.ok(c, `${b.nom} : compte ${s.compteTerrain} absent du FEC`);
    assert.equal(c.debit - c.credit, Math.round(s.terrain * 100), `${b.nom} : terrain ${s.terrain} ≠ FEC`);
  }
});

testD('D95 : L7 sur le FEC 2025 réel : 5 biens égaux au centime (construction 213 = prix hors terrain)', () => {
  const r = controleComposants(composantsDepuisFEC(fec, biens, cfg.fecComptes), biens);
  assert.equal(r.filter((x) => x.code === 'composants_non_rattaches').length, 0);
  assert.equal(r.length, biens.length);
  for (const x of r) assert.ok(x.ok && x.etat === 'ok', `${x.bien} : ${x.etat} ${x.nom}`);
});

testD('D95 (relecture, D72) : une autre année où le mobilier et les agencements changent reste verte (année en paramètre, pas d’écart figé)', () => {
  const comptes = JSON.parse(JSON.stringify(fec.comptes));
  for (const [n, v] of Object.entries(comptes)) if (/^218[14]/.test(n)) /** @type {any} */ (v).debit += 123456;
  comptes['218499'] = { lib: 'MOBILIER ARLES 2026', debit: 50000, credit: 0 };
  const r = controleComposants(composantsDepuisFEC({ ...fec, comptes }, biens, cfg.fecComptes), biens);
  for (const x of r) assert.ok(x.ok && x.etat === 'ok', `${x.bien} : ${x.etat}`);
});

testD('D95 : un prix faux de 2 € (au-delà de la marge d’1 €) fait passer le bien en écart (pas de faux vert)', () => {
  const faux = biens.map((b, i) => (i === 0 ? { ...b, prixAchatHorsTerrain: b.prixAchatHorsTerrain + 2 } : b));
  const r = controleComposants(composantsDepuisFEC(fec, faux, cfg.fecComptes), faux);
  assert.equal(r[0].etat, 'ecart');
  assert.equal(r[0].ok, false);
});

// ---------- Écran Bilan comptable : 2 blocs lus, jamais recalculés ----------
test('D95 : blocStatut reprend le contrôle LMNP/LMP de l’année tel quel (aucun calcul)', () => {
  const seuils = [{ code: 'lmp', nom: 'Passage en LMP : recettes 66 398,85 € > 23 000 € et > autres revenus 28 765,00 €', ok: false, bloquant: true }, { code: 'cfe_due', nom: 'CFE due', ok: false, bloquant: false }]; // inventé
  const b = blocStatut({ controles: { seuils } });
  assert.equal(b.statut, 'LMP');
  assert.equal(b.ok, false);
  assert.match(b.texte, /66 398,85/);
  assert.match(b.regle, /155/);
  assert.match(b.aConfirmer, /cabinet/);
  assert.equal(blocStatut({ controles: { seuils: [{ code: 'lmnp', nom: 'LMNP : recettes 20 000,00 € ≤ 23 000 €', ok: true }] } }).statut, 'LMNP');
  assert.equal(blocStatut({ controles: { seuils: [{ code: 'lmp_a_verifier', nom: 'LMP impossible à exclure', ok: false }] } }).statut, 'à vérifier');
  assert.equal(blocStatut(null), null);
  assert.equal(blocStatut({ controles: {} }), null);
  const close = blocStatut({ controles: { seuils: [{ code: 'lmp', nom: 'Passage en LMP : recettes … (CGI art. 155, IV) : autre régime, ne pas déclarer en LMNP', ok: false }] } }, true);
  assert.doesNotMatch(close.texte, /ne pas déclarer/);
  assert.match(close.aConfirmer, /déjà déclarée/);
  assert.equal(blocStatut({ controles: { seuils: [{ code: 'lmnp', nom: 'LMNP', ok: true }] } }).aConfirmer, undefined);
});

test('D95 : blocComposants = une ligne par bien, reprise des recoupements L7', () => {
  const rec = [{ exigence: 'L7', bien: 'Arles', etat: 'explique', ok: true, composants: 8544166, prix: 8189000, nom: 'x' }, { exigence: 'L2', etat: 'ok', ok: true, nom: 'y' }, { exigence: 'L7', bien: 'Le Havre', etat: 'a_renseigner', ok: false, nom: 'z' }];
  const b = blocComposants({ recoupements: rec }, [{ nomCourt: 'Arles', prixAchatSource: { document: 'acte.pdf', prix: 1 }, composantsEcart: { ecart: 1, raison: 'meubles' } }]);
  assert.equal(b.length, 2);
  assert.deepEqual(b.map((x) => x.bien), ['Arles', 'Le Havre']);
  assert.equal(b[0].ok, true);
  assert.equal(b[1].ok, false);
  assert.equal(b[0].source, 'acte.pdf'); assert.equal(b[0].nature, 'acte'); assert.equal(b[0].raison, 'meubles'); assert.equal(b[1].source, null);
  assert.equal(blocComposants({ recoupements: [{ exigence: 'L2', ok: true }] }), null, 'aucune ligne L7 = à vérifier');
  assert.equal(blocComposants(null), null);
  assert.equal(blocComposants({}), null);
});

test('D95 : onglet Bilan comptable affiche le statut et le tableau des prix hors terrain (et « à vérifier » sans lecture)', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  require('../public/compta-ui.js');
  require('../public/compta-comptable.js');
  const ui = /** @type {any} */ (globalThis).ComptaUI, parcours = /** @type {any} */ (globalThis).ComptaVues.comptable.parcours;
  const base = { an: 2025, etapes: [], documents: { docs: [] } };
  const h = parcours({ ...base, statut: { statut: 'LMP', ok: false, texte: 'Passage en LMP : 66 398,85 €', aConfirmer: 'À confirmer par le cabinet', regle: 'CGI art. 155, IV' }, composants: [{ bien: 'Arles', ok: true, etat: 'explique', composants: 8544166, prix: 8189000, ecart: 355166, texte: 'x', raison: 'meubles <b>', source: 'acte.pdf', nature: 'acte' }, { bien: 'Saint-Maurice', ok: true, etat: 'ok', composants: 1, prix: 1, texte: 'y', source: 'FEC', nature: 'valeur d’entrée', aConfirmer: 'même écriture' }] }, ui); // inventé
  assert.match(h, /Loueur professionnel ou non \?/); // D107 (K2)
  assert.match(h, /tagr">LMP/);
  assert.match(h, /66 398,85/);
  assert.match(h, /À confirmer par le cabinet/);
  assert.match(h, /Prix d’achat hors terrain/);
  assert.match(h, /Arles/);
  assert.match(h, /écart expliqué/);
  assert.match(h, /meubles &lt;b&gt;/);
  assert.match(h, /acte : acte\.pdf/);
  assert.match(h, /à confirmer : même écriture/); assert.match(h, /<table class="bc-num"><thead><tr><th>Appartement<\/th><th>Prix hors terrain/); // D103 : tableau, sources repliées
  const vide = parcours({ ...base, statut: null, composants: null }, ui);
  assert.match(vide, /contrôle non lu/);
  assert.match(vide, /comptes d’immobilisations non lus/);
});
