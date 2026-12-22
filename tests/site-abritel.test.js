// D217 : versements Abritel lus dans le tableau affiché (structure relevée le 15/12/2026, noms inventés)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { versementsLus, csvVersements, adresseTaxe, rapportTaxe, prendreAbritel } from '../pc/site-abritel.mjs';
import { lienPermis } from '../pc/sites.mjs';

const LIGNES = [
  ['', '', 'Date de versement', 'Numéro de référence', 'Nom de compte', 'Montant du dépôt de garantie', ''],
  ['', '', '6 avr. 2026', 'ref-1', '****1111', '1\u202f049,53 €', ''],
  ['N° de l’hébergement Numéro de la réservation 111 HA-AAA Alice 1 049,53 €'],
  ['', 'N° de l’hébergement', 'Numéro de la réservation', 'Nom du voyageur', 'Montant du dépôt de garantie', ''],
  ['', '111', 'HA-AAA', 'Alice', '1\u202f049,53 €', ''],
  ['', '', '1 janv. 2026', 'ref-2', 'BANQUE 2222', '300,00 €', ''],
  ['', '222', 'HA-BBB', 'Bob "B"', '100,00 €', ''],
  ['', '222', 'HA-CCC', 'Carla', '200,00 €', ''],
];
test('D217 : chaque réservation est rattachée à SON versement, montants recopiés tels quels', () => {
  const v = versementsLus(LIGNES);
  assert.deepEqual(v.map((x) => [x.date, x.reservation, x.montant, x.total, x.compte]), [['6 avr. 2026', 'HA-AAA', '1 049,53 €', '1 049,53 €', '****1111'], ['1 janv. 2026', 'HA-BBB', '100,00 €', '300,00 €', 'BANQUE 2222'], ['1 janv. 2026', 'HA-CCC', '200,00 €', '300,00 €', 'BANQUE 2222']]);
  const t = csvVersements(v);
  assert.equal(t.trim().split('\n').length, 4); assert.match(t, /"Bob ""B"""/);
  assert.deepEqual(versementsLus([['', '222', 'HA-CCC', 'Carla', '200,00 €']]), [], 'réservation sans versement : jamais devinée');
});
test('D217 : ni impression ni CSV cliqués par la collecte ; « Télécharger le fichier » oui', () => {
  for (const t of ['Print PDF', 'Imprimer', 'Download CSV']) assert.equal(lienPermis({ texte: t }), false, t);
  assert.equal(lienPermis({ texte: 'Télécharger le fichier', href: '/p/opr/incomereports/x/regulatory-report-2025.pdf' }), true);
});

// D478 : rapport de taxe de séjour (en-tête relevé le 22/12/2026, séjours inventés)
const TETE = '"N° de propriété";"Adresse";"N° de réservation";"Date d\'arrivée";"Date de départ";"Nombre de nuits";"Taxes perçues et versées par Abritel | Taxes versées par Abritel";"Taxes perçues et versées par vous | Taxes versées par vous*"';
const SEJOUR = (r, d) => `"111";"1 rue Inventée ";"${r}";"${d}";"9 mai 2024";"3";"12.34";"0.00"`;
const NOTE = '"* Si le montant des taxes de séjour vous semble disproportionné, il est possible que le vacancier ait payé dans une devise différente."';
const RAPPORT = [TETE, SEJOUR('HA-AAA111', '6 mai 2024'), SEJOUR('HA-BBB222', '31 décembre 2024'), NOTE].join('\n');
test('D478 : adresse du rapport = une année entière, par date d\'arrivée', () => {
  const u = new URL(adresseTaxe('2024'));
  assert.equal(u.origin + u.pathname, 'https://www.abritel.fr/p/opr/api/download');
  assert.deepEqual(Object.fromEntries(u.searchParams), { startDate: '2024-01-01', endDate: '2024-12-31', dateFilterType: 'checkindate', reportType: 'lodgingtaxreports' });
});
test('D478 : rapport gardé seulement s\'il est reconnu et de la bonne année', () => {
  assert.deepEqual(rapportTaxe(RAPPORT, '2024'), { lignes: 2 }, 'la note d\'Abritel n\'est pas un séjour');
  assert.deepEqual(rapportTaxe('\ufeff' + RAPPORT.replace(/\n/g, '\r\n'), '2024'), { lignes: 2 });
  assert.deepEqual(rapportTaxe([TETE, NOTE].join('\n'), '2024'), { lignes: 0 });
  assert.match(rapportTaxe(RAPPORT, '2025').erreur, /HA-AAA111/, 'autre année');
  assert.match(rapportTaxe([TETE, SEJOUR('', '6 mai 2024')].join('\n'), '2024').erreur, /sans réservation/);
  assert.match(rapportTaxe(RAPPORT.replace('"HA-BBB222";', ''), '2024').erreur, /pas reconnue/, 'colonne décalée');
  assert.match(rapportTaxe(RAPPORT.slice(0, RAPPORT.indexOf('BBB222')), '2024').erreur, /guillemet/, 'fichier coupé');
  for (const t of ['', '<html>Connexion</html>', RAPPORT.replace('versées par vous*', 'autre')]) assert.match(rapportTaxe(t, '2024').erreur, /colonnes/);
});
/** fausse page Abritel : le rapport demandé, puis un tableau des versements. */
const fausse = (reponse, demandes) => ({
  goto: async () => {}, waitForTimeout: async () => {}, evaluate: async () => LIGNES,
  getByRole: () => ({ waitFor: async () => {}, click: async () => {} }),
  request: { get: async (u) => { demandes.push(u); if (reponse instanceof Error) throw reponse; return { ok: () => reponse.statut === 200, status: () => reponse.statut, body: async () => Buffer.from(reponse.corps) }; } },
});
test('D478 : le robot garde le rapport octet pour octet ; un refus est dit et n\'empêche pas les versements', async () => {
  for (const [reponse, an, garde, dit] of [
    [{ statut: 200, corps: RAPPORT }, '2024', true, null], [{ statut: 403, corps: 'non' }, '2024', false, /refusé \(403\)/],
    [{ statut: 200, corps: '<html></html>' }, '2024', false, /colonnes/], [new Error('coupure'), '2024', false, /coupure/], [{ statut: 200, corps: RAPPORT }, '2099', false, /à venir/],
  ]) {
    const sortie = fs.mkdtempSync(path.join(os.tmpdir(), 'abritel-')), b = {}, demandes = [];
    try {
      await prendreAbritel(fausse(reponse, demandes), { id: 'abritel' }, b, Date.now() + 60000, { log: () => {}, jour: '2026-12-22', an, sortie, pause: 0 });
      const f = fs.readdirSync(sortie), taxe = f.filter((x) => x.includes('taxe de séjour'));
      assert.deepEqual(taxe, garde ? ['abritel - taxe de séjour 2024 lue le 2026-12-22.csv'] : []);
      if (garde) assert.equal(fs.readFileSync(path.join(sortie, taxe[0]), 'utf8'), RAPPORT);
      if (dit) assert.match(b.erreur, dit); else assert.equal(b.erreur, undefined);
      assert.ok(f.some((x) => x.includes('versements')), 'versements pris quand même');
      assert.deepEqual(demandes, an === '2099' ? [] : [adresseTaxe(an)]);
    } finally { fs.rmSync(sortie, { recursive: true, force: true }); }
  }
});
