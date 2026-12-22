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
const SEJOUR = (r, d, { bien = '111', depart = '9 mai 2024', abritel = '12.34', vous = '0.00' } = {}) => `"${bien}";"1 rue Inventée ";"${r}";"${d}";"${depart}";"3";"${abritel}";"${vous}"`;
const NOTE = '"* Si le montant des taxes de séjour vous semble disproportionné, il est possible que le vacancier ait payé dans une devise différente."';
const rapport = (...l) => [TETE, ...l, NOTE, ''].join('\n');
const RAPPORT = rapport(SEJOUR('HA-AAA111', '1 août 2024'), SEJOUR('HA-BBB222', '31 décembre 2024', { depart: '1 janvier 2025', abritel: '-5.00' }));
test('D478 : adresse du rapport = une année entière, par date d\'arrivée', () => {
  const u = new URL(adresseTaxe('2024'));
  assert.equal(u.origin + u.pathname, 'https://www.abritel.fr/p/opr/api/download');
  assert.deepEqual(Object.fromEntries(u.searchParams), { startDate: '2024-01-01', endDate: '2024-12-31', dateFilterType: 'checkindate', reportType: 'lodgingtaxreports' });
});
test('D478 : rapport gardé seulement s\'il est entier, reconnu et de la bonne année', () => {
  assert.deepEqual(rapportTaxe(RAPPORT, '2024'), { lignes: 2 }, 'la note d\'Abritel n\'est pas un séjour');
  assert.deepEqual(rapportTaxe('\ufeff' + RAPPORT.replace(/\n/g, '\r\n'), '2024'), { lignes: 2 });
  assert.deepEqual(rapportTaxe(rapport(), '2024'), { lignes: 0 }, 'année sans séjour');
  assert.deepEqual(rapportTaxe(rapport(SEJOUR('HA-AAA111', '1er mai 2024')), '2024'), { lignes: 1 });
  assert.match(rapportTaxe(RAPPORT, '2025').erreur, /ligne 2 pas/, 'autre année');
  assert.match(rapportTaxe(RAPPORT.replace(NOTE, `${NOTE};"x"`), '2024').erreur, /incomplet/, 'note à plusieurs cellules');
  const mauvaises = [SEJOUR('', '6 mai 2024'), SEJOUR('HA-A1', '45 truc 2024'), SEJOUR('HA-A1', '2024'), SEJOUR('HA-A1', '6 mai 2024', { bien: '' }), SEJOUR('HA-A1', '6 mai 2024', { depart: '' }),
    SEJOUR('HA-A1', '6 mai 2024', { abritel: '' }), SEJOUR('HA-A1', '6 mai 2024', { vous: 'N/A' }), SEJOUR('HA-A1', '6 mai 2024') + ';"en trop"', NOTE];
  for (const l of mauvaises) assert.match(rapportTaxe(rapport(SEJOUR('HA-BON1', '6 mai 2024'), l), '2024').erreur || '', /ligne 3 pas reconnue/, l);
  for (const t of ['', '<html>Connexion</html>', RAPPORT.replace('versées par vous*', 'autre')]) assert.match(rapportTaxe(t, '2024').erreur, /colonnes/);
});
test('D478 : un rapport coupé, à n\'importe quel caractère, n\'est jamais pris pour un rapport entier', () => {
  const fin = RAPPORT.lastIndexOf('"'); // après ce guillemet, il ne manque que le retour à la ligne
  for (let i = 0; i <= fin; i++) assert.ok('erreur' in rapportTaxe(RAPPORT.slice(0, i), '2024'), `coupé au caractère ${i}`);
});
/** fausse page Abritel : le rapport demandé (selon l'adresse), puis un tableau des versements. */
const fausse = (reponse, demandes) => ({
  goto: async () => {}, waitForTimeout: async () => {}, evaluate: async () => LIGNES,
  getByRole: () => ({ waitFor: async () => {}, click: async () => {} }),
  request: { get: async (u) => { demandes.push(u); const r = typeof reponse === 'function' ? reponse(u) : reponse; if (r instanceof Error) throw r; return { ok: () => r.statut === 200, status: () => r.statut, body: async () => Buffer.from(r.corps) }; } },
});
const passage = async (reponse, { an = '', jour = '2026-12-22', b = {} } = {}) => {
  const sortie = fs.mkdtempSync(path.join(os.tmpdir(), 'abritel-')), demandes = [];
  try {
    await prendreAbritel(fausse(reponse, demandes), { id: 'abritel' }, b, Date.now() + 60000, { log: () => {}, jour, an, sortie, pause: 0 });
    const f = Object.fromEntries(fs.readdirSync(sortie).map((x) => [x, fs.readFileSync(path.join(sortie, x), 'utf8')]));
    assert.ok(Object.keys(f).some((x) => x.includes('versements')), 'versements pris quand même');
    return { b, demandes, taxe: Object.fromEntries(Object.entries(f).filter(([x]) => x.includes('taxe de séjour'))) };
  } finally { fs.rmSync(sortie, { recursive: true, force: true }); }
};
test('D478 : le robot garde le rapport octet pour octet ; un rapport vide est nommé vide et dit au bilan', async () => {
  for (const [corps, vide, b] of [[RAPPORT, '', {}], [rapport(), ' (vide)', { erreur: 'Abritel : taxe de séjour 2024 : rapport vide, à recouper avec les versements' }]]) {
    const r = await passage({ statut: 200, corps }, { an: '2024' });
    assert.deepEqual(r.taxe, { [`abritel - taxe de séjour 2024${vide} lue le 2026-12-22.csv`]: corps });
    assert.deepEqual(r.b, b); assert.deepEqual(r.demandes, [adresseTaxe('2024')]);
  }
});
test('D478 : refus, coupure ou année à venir : rien gardé, dit au bilan sans cacher l\'erreur d\'avant', async () => {
  for (const [reponse, an, dit] of [[{ statut: 403, corps: RAPPORT }, '2024', /refusé \(403\)/], [{ statut: 200, corps: '<html></html>' }, '2024', /colonnes/],
    [{ statut: 200, corps: RAPPORT.replace(NOTE, '') }, '2024', /incomplet/], [new Error('coupure'), '2024', /coupure/], [{ statut: 200, corps: RAPPORT }, '2099', /à venir/]]) {
    const r = await passage(reponse, { an, b: { erreur: 'avant' } });
    assert.deepEqual(r.taxe, {}); assert.match(r.b.erreur, dit); assert.match(r.b.erreur, /^avant ; /);
    assert.equal(r.demandes.length, an === '2099' ? 0 : 1);
  }
});
test('D478 : sans --an, l\'année finie puis l\'année en cours (dite partielle) ; l\'une n\'empêche pas l\'autre', async () => {
  const selon = (u) => (u.includes('2023-01-01') ? { statut: 500, corps: '' } : { statut: 200, corps: RAPPORT });
  for (const jour of ['2024-01-05', '2024-12-22']) {
    const r = await passage(selon, { jour });
    assert.deepEqual(r.demandes, [adresseTaxe('2023'), adresseTaxe('2024')]);
    assert.deepEqual(Object.keys(r.taxe), [`abritel - taxe de séjour 2024 (année en cours) lue le ${jour}.csv`]);
    assert.match(r.b.erreur, /2023 : rapport refusé \(500\)/);
  }
});
