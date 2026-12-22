// D287 (22/12/2026) : chemin Booking suivi à la main le 22/12 (factures, versements, relevé de réservations), rejoué par le robot. Ids et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aPrendre, dateLue, dejaRangee, documentPermis, exportPermis, prendreBooking, releveLisible } from '../pc/site-booking.mjs';

const ID = '1234567', H = 'https://admin.booking.com';
const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const fac = (id = ID) => ({ cases: ['Commission', '1600000001 ', '3 janv. 2026', '1er déc. - 31 déc.', '3 janv. 2026', 'PDF | Voir le relevé', 'Payée', '€ 10,50'], liens: [`${H}/fresa/extranet/finance/invoices/get_document?ses=x&hotel_id=${id}&invoice_name=1`, `${H}/hotel/hoteladmin/extranet_ng/manage/finance_reservations.html?hotel_id=${id}&period=2025-12`] });
const ver = (an, m, id = ID) => ({ cases: [`Récapitulatif des paiements`, '-', '8 janv. 2025', '26 déc. - 8 janv.', 'PDF | CSV', '€ 99,00'], liens: ['monthlyStatementPDF', 'migrated/historyCSV'].map((x) => `${H}/fresa/payment/payout/${x}?hotel_id=${id}&year=${an}&month=${m}`) });
const RELEVE = (id = ID) => `"Booking number","Status","Hotel id"\n"111","OK","${id}"\n`;
const VERS = 'Type,"Numéro de réservation",Net,"Identifiant du paiement"\nRéservation,111,9,abc\n';

test('dates, adresses et export : seulement cet établissement, seulement Booking', () => {
  assert.deepEqual(['3 janv. 2026', '1er oct. 2025', '20 août 2025', '17 déc. 2025', '3 xx 2025', ''].map(dateLue), ['2026-01-03', '2025-10-01', '2025-08-20', '2025-12-17', '', '']);
  assert.deepEqual(documentPermis(ver(2025, 1).liens[1], ID), { sorte: 'csv', mois: '2025-01' });
  for (const u of [ver(2025, 1, '7654321').liens[0], ver(2025, 1).liens[0].replace('admin.booking.com', 'admin.booking.com.mechant.fr'), `${H}/fresa/payment/payer?hotel_id=${ID}`, 'x']) assert.equal(documentPermis(u, ID), null, u);
  const s3 = `https://fintooling-x-exports.s3.eu-central-1.amazonaws.com/a/partners/${ID}/fr/r_2025.csv?z=1`;
  assert.equal(exportPermis(s3, ID, '2025'), true);
  assert.equal(exportPermis(s3, ID, '2024'), false);
  assert.equal(exportPermis(s3, '7654321', '2025'), false);
  assert.equal(exportPermis(s3.replace('fintooling-x', 'autre'), ID, '2025'), false);
  assert.equal(releveLisible(RELEVE(), ID), true);
  assert.equal(releveLisible(RELEVE('7654321'), ID), false);
  assert.equal(releveLisible('"Booking number","Hotel id"\n', ID), false, 'vide');
});

test('noms rangés ; mois de versement en cours laissé ; autre établissement ignoré ; ligne illisible dite', () => {
  const o = { id: ID, nom: 'Bien', an: '2025', jour: '2025-12-22' };
  assert.deepEqual(aPrendre([fac(), ver(2025, 1), ver(2025, 12), ver(2025, 3, '7654321')], o).map((x) => `${x.sous}/${x.nom}`), [
    'Booking factures 2025/2026-01-03 - Booking - Facture commission décembre 2025 - 10,50 € - Bien.pdf',
    'Booking versements 2025/2025-01 - Booking - Récapitulatif des versements - Bien.pdf',
    'Booking versements 2025/2025-01 - Booking - Récapitulatif des versements - Bien.csv']);
  const cassee = fac(); cassee.cases[2] = '?';
  assert.deepEqual(aPrendre([cassee], o), [{ illisible: '1600000001' }]);
});

test('facture déjà reçue par mail sous un autre nom : pas reprise', () => {
  const v = aPrendre([fac()], { id: ID, nom: 'Bien', an: '2025', jour: '2026-02-01' })[0].vu;
  for (const n of ['x 1000-1600000001.pdf', '2026-01-03 - Facture commission Booking.pdf', '2025-12 - Booking - Facture commission - 10,50 € - Bien.pdf']) assert.equal(dejaRangee(v, [n]), true, n);
  for (const n of ['2025-11 - Booking - Facture commission - 10,50 € - Bien.pdf', '2025-12 - Booking - Facture commission - 210,50 € - Bien.pdf', '2026-01-03 - Internet.pdf']) assert.equal(dejaRangee(v, [n]), false, n);
});

/** Fausse page Booking : clics et adresses lues notés. */
function fausse({ ses = 'abc', autreId = false, exportId = ID, pret = false, pdf = '%PDF-1', annees = ['2026', '2025'] } = {}) {
  const clics = [], lus = [], e = { url: `${H}/hotel/hoteladmin/groups/home/index.html?ses=${ses}`, an: '2026', onglet: '', pret };
  const el = (t, o = {}) => { const x = { first: () => x, last: () => x, filter: () => x, count: async () => 1, click: async () => { clics.push(t); if (o.faire) o.faire(); }, innerText: async () => t, waitFor: async () => {}, ...o }; return x; };
  const ligne = el('ligne', { count: async () => (e.pret ? 1 : 0), getByRole: () => el('lien', { evaluate: async () => `https://fintooling-x.s3.eu-central-1.amazonaws.com/a/partners/${exportId}/fr/r_2025.csv?z` }) });
  const fen = el('fenetre', { locator: () => ligne, getByLabel: () => ({ selectOption: async (x) => { clics.push(x.label); } }), getByRole: (r, { name }) => el(name, { faire: () => { if (name === 'Générer') e.pret = true; } }) });
  const filtre = el('filtre', { innerText: async () => e.an });
  const panneau = { getByRole: () => filtre, locator: () => ({ evaluateAll: async () => (e.an !== '2025' ? [] : /à Booking/.test(e.onglet) ? [fac()] : [ver(2025, 1)]) }) };
  const page = { url: () => e.url, waitForTimeout: async () => {}, locator: () => ({ innerText: async () => `Bien ${autreId ? '7654321' : ID}` }),
    goto: async (u) => { e.url = ses === 'expire' ? 'https://account.booking.com/sign-in' : u; if (/invoices/.test(u)) e.an = '2026'; },
    getByRole: (r, { name } = {}) => (r === 'dialog' ? fen : r === 'tabpanel' ? panneau : r === 'menuitem' ? el(name, { count: async () => (annees.includes(name) ? 1 : 0), faire: () => { e.an = name; } }) : el(name, { faire: () => { if (r === 'tab') { e.onglet = name; e.an = '2026'; } } })),
    context: () => ({ request: { get: async (u) => { lus.push(u); return { ok: () => true, body: async () => Buffer.from(/amazonaws/.test(u) ? RELEVE(exportId) : /CSV/.test(u) ? VERS : pdf) }; } } }) };
  return { page, clics, lus };
}
const lancer = async (opt = {}, { jour = '2026-12-22', an = '2025', d = fs.mkdtempSync(path.join(os.tmpdir(), 'booking-')), prive = { booking: { [ID]: { dossier: 'LMNP{AA}/Bien', nom: 'Bien' } } } } = {}) => {
  const f = fausse(opt), b = { pris: 0, deja: 0, erreur: '' }, journal = [];
  await prendreBooking(f.page, { id: 'booking' }, b, Date.now() + 9e5, { log: (t) => journal.push(t), jour, an, onedrive: d, prive, pause: 0 });
  return { b, d, journal: journal.join('\n'), clics: f.clics, lus: f.lus, fichiers: fs.readdirSync(d, { recursive: true }).map(String).filter((x) => /\.(pdf|csv)$/.test(x)) };
};

test('chemin complet : 4 fichiers rangés, puis rien repris', async () => {
  const r = await lancer();
  assert.deepEqual([r.b.pris, r.b.erreur, r.fichiers.length], [4, '', 4]);
  assert.deepEqual(r.clics, ['Paiements à Booking.com', 'filtre', '2025', 'Paiements de Booking.com', 'filtre', '2025', 'Générer un relevé', '2025 (année complète)', 'Générer']);
  assert.doesNotMatch(r.journal, /ses=|https?:/, 'jeton de session jamais au journal');
  const deux = await lancer({}, { d: r.d });
  assert.deepEqual([deux.b.pris, deux.b.deja, deux.lus.length, deux.fichiers.length], [0, 4, 0, 4]);
  const pret = await lancer({ pret: true });
  assert.ok(!pret.clics.includes('Générer') && pret.b.pris === 4, 'relevé déjà prêt : pas redemandé');
});

test('année en cours : pas de relevé annuel ; année sans document : rien demandé', async () => {
  const r = await lancer({}, { jour: '2025-12-22' });
  assert.equal(r.b.pris, 3); assert.ok(!r.clics.includes('Générer un relevé'));
  const v = await lancer({ annees: ['2026'] });
  assert.deepEqual([v.b.pris, v.b.erreur, v.clics.includes('Générer un relevé')], [0, '', false]);
});

test('connexion ou code demandé, autre établissement, document illisible : arrêt ou refus, rien rangé à tort', async () => {
  for (const o of [{ ses: '' }, { ses: 'expire' }, { autreId: true }]) { const r = await lancer(o); assert.ok(r.b.erreur, JSON.stringify(o)); assert.deepEqual([r.fichiers.length, r.lus.length], [0, 0]); assert.doesNotMatch(r.b.erreur, /ses=/); }
  const x = await lancer({ exportId: '7654321' }); assert.match(x.b.erreur, /autre établissement/); assert.equal(x.fichiers.length, 3);
  const p = await lancer({ pdf: '<html>' }); assert.match(p.b.erreur, /illisible/); assert.ok(!p.fichiers.some((f) => f.endsWith('.pdf')));
  const sans = await lancer({}, { prive: {} }); assert.match(sans.b.erreur, /regles\.json/); assert.equal(sans.clics.length, 0);
  const futur = await lancer({}, { an: '2027' }); assert.match(futur.b.erreur, /année/); assert.equal(futur.clics.length, 0);
});

test('robot : branché, seulement quand Booking est nommé (--seul), année en paramètre ; aucun id d’établissement dans le code', () => {
  const t = lire('pc/factures.mjs');
  assert.match(t, /booking: prendreBooking/); assert.match(t, /s\.parMail && !\(SEUL && s\.id === 'booking'\)/); assert.match(t, /'--an='/);
  assert.doesNotMatch(lire('pc/site-booking.mjs'), /\b\d{7,8}\b/);
});
