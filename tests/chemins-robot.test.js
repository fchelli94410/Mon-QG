// D287 (16/12/2026) : chemins suivis à la main le 16/12 (co-hôte Airbnb, relevés bunq), rejoués par le robot. Noms et numéros inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adresseExport, exportLisible, logementsLus, placeExport, prendreCohote } from '../pc/site-airbnb.mjs';
import { relevesBunq, prendreBunq } from '../pc/banque-bunq.mjs';

const CSV = '\ufeffDate,Arrivée au plus tard le,Type,Code,Logement,Détails,Montant,Versé,Revenus bruts\n01/23/2026,01/30/2026,Payout,,,"x",,10.00,\n01/23/2026,,Réservation,AB,Studio,,"10,00",,"12,00"\n';
const COHOTE = { dossier: 'LMNP{AA}/Bien', nom: 'Airbnb - Montant payé - toutes dates (profil co-hôte) - Bien' };
const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('export : vrai fichier de versements, pris à Airbnb seulement', () => {
  assert.equal(exportLisible(CSV), true);
  assert.equal(exportLisible(CSV.split('\n')[0]), false, 'aucun versement');
  assert.equal(exportLisible('<html>'), false);
  assert.equal(adresseExport('https://airbnb-payments.s3.amazonaws.com/x?y'), true);
  for (const u of ['https://autre.s3.amazonaws.com/x', 'http://www.airbnb.fr/x', 'https://airbnb.fr.mechant.com/x', 'blob:x']) assert.equal(adresseExport(u), false, u);
});

test('nom rangé : jamais pris par l’appli pour l’export du compte principal (nuits de config/lmnp.json)', () => {
  const p = placeExport(COHOTE, '2026-12-16');
  assert.deepEqual(p, { dossier: 'LMNP26/Bien', nom: `2026-12-16 - ${COHOTE.nom}.csv` });
  assert.equal(placeExport(COHOTE, '2027-01-03').dossier, 'LMNP26/Bien', 'en janvier : année du dernier mois fini');
  const re = new RegExp(JSON.parse(lire('config/lmnp.json')).nuits.airbnb.re, 'i'), vrai = JSON.parse(lire('pc/sites-factures.json')).sites.find((s) => s.id === 'airbnb').cohote;
  assert.equal(re.test(placeExport(vrai, '2026-12-16').nom), false);
  assert.ok(re.test('Airbnb - Montant payé - toutes dates (export 2026-12-08).csv'));
});

/** Fausse page Airbnb : écrans successifs, clics notés. */
function fausse({ code = false, profil = 'Alice Martin', autre = false } = {}) {
  const clics = [], suite = { ecran: 'revenus' };
  const corps = () => ({ revenus: 'Revenus Performances', cohote: `Revenus perçus par ${autre ? 'Bob' : 'Alice'} Performances`, paye: `Revenus perçus par Alice Montant payé Transactions effectuées ${profil} 3 sur 3` }[suite.ecran]);
  const clic = (t) => { clics.push(t); if (t === 'Consulter les revenus') suite.ecran = 'cohote'; if (t === 'Montant payé') suite.ecran = 'paye'; };
  const el = (t) => { const e = { first: () => e, last: () => e, count: async () => (t === 'Alice Martin' ? (profil === t ? 1 : 0) : 1), click: async () => clic(t) }; return e; };
  const fen = { last: () => fen, getByText: (t) => el(t), getByRole: () => el('export final'), innerText: async () => (code && suite.ecran === 'cohote' ? 'Authentification en deux étapes' : '') };
  const page = { goto: async () => {}, waitForTimeout: async () => {}, url: () => (suite.ecran === 'paye' ? 'https://www.airbnb.fr/earnings/1/paid' : 'https://www.airbnb.fr/earnings'), getByRole: (r) => (r === 'dialog' ? fen : el('export')), getByText: (t) => el(t), locator: () => ({ innerText: async () => corps() }),
    waitForEvent: async () => ({ url: () => 'https://airbnb-payments.s3.amazonaws.com/x' }), context: () => ({ request: { get: async () => ({ ok: () => true, body: async () => Buffer.from(CSV) }) } }) };
  return { page, clics };
}
const lancer = async (opt, jour = '2026-12-16', d = fs.mkdtempSync(path.join(os.tmpdir(), 'cohote-')), prive = { cohotes: { airbnb: { profil: 'Alice Martin', logements: ['Studio'] } } }) => {
  const f = fausse(opt), b = { pris: 0, deja: 0, erreur: '' };
  await prendreCohote(f.page, { id: 'airbnb', documents: 'https://www.airbnb.fr/earnings', cohote: COHOTE, attenduExport: 'profil co-hôte' }, b, Date.now() + 9e5, { log: () => {}, jour, onedrive: d, prive, pause: 0 });
  const r = path.join(d, 'LMNP26/Bien');
  return { b, clics: f.clics, d, fichiers: fs.existsSync(r) ? fs.readdirSync(r).sort() : [] };
};

test('co-hôte : chemin complet, export rangé une fois par mois, logement vérifié', async () => {
  const r = await lancer({});
  assert.deepEqual(r.clics, ['Afficher en tant que co-hôte', 'Alice Martin', 'Consulter les revenus', 'Montant payé', 'export', 'export final']);
  assert.deepEqual([r.b.pris, r.b.erreur, r.fichiers.length], [1, '', 1]);
  const meme = await lancer({}, '2026-12-20', r.d); assert.deepEqual([meme.b.pris, meme.b.deja, meme.fichiers.length, meme.clics.length], [0, 1, 1, 0]);
  assert.deepEqual(logementsLus(CSV), ['Studio']);
  const autre = await lancer({}, '2026-12-16', undefined, { cohotes: { airbnb: { profil: 'Alice Martin', logements: ['Maison'] } } });
  assert.match(autre.b.erreur, /logement inconnu/); assert.equal(autre.fichiers.length, 0);
});

test('co-hôte : code demandé, autre profil ou profil absent = arrêt, rien envoyé, rien rangé', async () => {
  const c = await lancer({ code: true });
  assert.match(c.b.erreur, /demande un code/); assert.equal(c.clics.at(-1), 'Consulter les revenus'); assert.equal(c.fichiers.length, 0);
  for (const o of [{ autre: true }, { profil: 'Bob Durand' }]) { const r = await lancer(o); assert.ok(r.b.erreur); assert.equal(r.fichiers.length, 0); assert.ok(!r.clics.includes('export')); }
  const sans = await lancer({}, '2026-12-16', undefined, {}); assert.equal(sans.clics.length, 0, 'nom du profil inconnu : rien ouvert');
});

test('bunq : mois finis, jamais deux fois, seulement les comptes du fichier privé', async () => {
  const conf = { depuis: '2026-10', comptes: { A: '11', B: '22' } };
  const l = relevesBunq(conf, { jour: '2026-12-16', pris: { 'bunq|releve|A|2026-10': 'x' }, ranges: ['2026-11-30 - Releve bunq B.pdf'] });
  assert.deepEqual(l.map((x) => [x.nom, x.mois, x.du, x.au]), [['B', '2026-10', '01-10-2026', '31-10-2026'], ['A', '2026-11', '01-11-2026', '30-11-2026']]);
  const long = ['2026-12-16 - Releve bunq A (2026-10-01 au 16-12).pdf', '2026-11-30 - Releve bunq B.pdf'];
  assert.deepEqual(relevesBunq(conf, { jour: '2026-12-16', pris: {}, ranges: long }).map((x) => [x.nom, x.mois]), [['B', '2026-10']], 'période déjà couverte : pas redemandée');
  const b = { pris: 0, deja: 0, erreur: '' };
  await prendreBunq({ url: () => 'https://web.bunq.com/user/1/x' }, { id: 'bunq' }, b, Date.now() + 1000, { log: () => {}, jour: '2026-12-16', prive: {}, pris: {} });
  assert.match(b.erreur, /absents de regles\.json/);
});

test('dépôt public : ni nom de profil ni numéro de compte bunq dans le code', () => {
  for (const f of ['pc/site-airbnb.mjs', 'pc/banque-bunq.mjs', 'pc/sites-factures.json']) assert.doesNotMatch(lire(f), /\/account\/\d|\/user\/\d|earnings\/\d/, f);
});

test('robot : les deux chemins sont branchés', () => { assert.match(lire('pc/factures.mjs'), /airbnb: prendreCohote, bunq: prendreBunq/); });
