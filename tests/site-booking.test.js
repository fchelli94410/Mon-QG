// D287 (22/12/2026) : chemin Booking suivi à la main le 22/12 (factures, versements, relevé de réservations), rejoué par le robot. Ids et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aPrendre, bookingDemande, csvDuPdf, dateLue, documentPermis, exportPermis, factureLue, prendreBooking, releveLisible, versementLu } from '../pc/site-booking.mjs';

const ID = '1234567', H = 'https://admin.booking.com';
const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const fac = (id = ID, { type = 'Commission', n = '1600000001', date = '3 janv. 2026', periode = '2025-12', montant = '10,50' } = {}) => ({ cases: [type, `${n} `, date, '1er déc. - 31 déc.', '3 janv. 2026', 'PDF | Voir le relevé', 'Payée', `€ ${montant}`], liens: [`${H}/fresa/extranet/finance/invoices/get_document?ses=x&hotel_id=${id}&invoice_name=${n}`, `${H}/hotel/hoteladmin/extranet_ng/manage/finance_reservations.html?hotel_id=${id}&period=${periode}`] });
const texteFac = (id = ID, n = '1600000001', montant = '10,50') => `Identifiant de l'hébergement : ${id}\nNuméro de facture : ${n}\nDate : 03/01/2026\nFACTURE\nMontant total dû EUR ${montant}`;
const texteVer = (id = ID, mois = 'janvier 2025') => `Identifiant de l'établissement\n${id}\nRécapitulatif des paiements ( ${mois})\nRéservation 111 Réservation 9\nMontant total de votre paiement € 9,00`;
const ver = (an, m, id = ID) => ({ cases: [`Récapitulatif des paiements`, '-', '8 janv. 2025', '26 déc. - 8 janv.', 'PDF | CSV', '€ 99,00'], liens: ['monthlyStatementPDF', 'migrated/historyCSV'].map((x) => `${H}/fresa/payment/payout/${x}?hotel_id=${id}&year=${an}&month=${m}`) });
const RELEVE = (id = ID) => `"Booking number","Status","Hotel id"\n"111","OK","${id}"\n`;
const VERS = 'Type,"Numéro de réservation",Net,"Identifiant du paiement"\nRéservation,111,9.00,abc\n';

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
  assert.deepEqual(aPrendre([fac(), ver(2025, 1), ver(2025, 12)], o).map((x) => `${x.sous}/${x.nom}`), [
    'Booking factures 2025/2026-01-03 - Booking - Facture commission décembre 2025 - n° 1600000001 - 10,50 € - Bien.pdf',
    'Booking versements 2025/2025-01 - Booking - Récapitulatif des versements - Bien.pdf',
    'Booking versements 2025/2025-01 - Booking - Récapitulatif des versements - Bien.csv']);
});

test('relecture : avoir, numéro ou date illisible, autre année, autre établissement, adresse changée : jamais pris, toujours dit', () => {
  const o = { id: ID, nom: 'Bien', an: '2025', jour: '2026-12-22' }, sansPdf = ver(2025, 1); sansPdf.liens.shift();
  const cas = [[fac(ID, { type: 'Note de crédit' }), /avoir/], [fac(ID, { n: '-' }), /illisible/], [fac(ID, { date: '?' }), /illisible/], [fac(ID, { montant: '-10,50' }), /illisible/], [fac(ID, { periode: '2024-03' }), /hors de 2025/],
    [fac('7654321'), /aucun document reconnu/], [ver(2025, 3, '7654321'), /aucun document reconnu/], [ver(2024, 3), /hors de 2025/], [sansPdf, /pas reconnue/], [{ cases: ['Commission'], liens: [`${H}/nouvelle/adresse?hotel_id=${ID}`] }, /aucun document reconnu/]];
  for (const [l, re] of cas) { const r = aPrendre([l], o); assert.equal(r.length, 1); assert.match(r[0].illisible || '', re, JSON.stringify(l.cases)); }
});

test('relecture : PDF et CSV contrôlés dans leur texte (établissement, numéro, date, montant, mois, réservations)', () => {
  const v = { numero: '1600000001', date: '2026-01-03', montant: '10,50' };
  assert.equal(factureLue(texteFac(), ID, v), true);
  assert.equal(factureLue(texteFac(ID, '1600000001', '1 010,50'), ID, { ...v, montant: '1.010,50' }), true, 'séparateur de milliers'); // inventé
  for (const t of [texteFac('7654321'), texteFac(ID, '1600000002'), texteFac(ID, '1600000001', '77,00'), texteFac().replace('03/01', '03/02'), texteFac().replace('FACTURE', 'NOTE DE CRÉDIT'), '']) assert.equal(factureLue(t, ID, v), false, t);
  assert.equal(versementLu(texteVer(), ID, '2025-01'), true);
  for (const t of [texteVer('7654321'), texteVer(ID, 'février 2025'), texteVer(ID, 'janvier 2024'), '']) assert.equal(versementLu(t, ID, '2025-01'), false, t);
  assert.equal(csvDuPdf(VERS, texteVer()), true);
  assert.equal(csvDuPdf(VERS.replace('111', '222'), texteVer()), false, 'réservation absente du PDF');
  assert.equal(csvDuPdf(VERS, ''), false, 'pas de PDF contrôlé');
  const deux = texteVer().replace('€ 9,00', '€ 1 018,50'); // inventé
  assert.equal(csvDuPdf(VERS, deux), false, 'CSV incomplet : somme des nets différente du total payé');
  assert.equal(csvDuPdf(`${VERS}Réservation,9,1009.50,abd\n`, deux), true, 'total avec séparateur de milliers'); // inventé
  assert.equal(csvDuPdf(VERS, texteVer().replace(/Montant total.*/, '')), false, 'total pas lu');
  assert.equal(csvDuPdf(VERS, `${texteVer()}\nMontant total de votre paiement € 5,00`), false, 'deux totaux : lequel ? pas rangé');
});

/** Fausse page Booking : clics et adresses lues notés. */
function fausse({ ses = 'abc', autreId = false, exportId = ID, pret = false, pdf = null, annees = ['2026', '2025'], factures = [fac()], versements = [ver(2025, 1)], vers = VERS, message = true, sansFiltre = false, perime = 0 } = {}) {
  const clics = [], lus = [], e = { url: `${H}/hotel/hoteladmin/groups/home/index.html?ses=${ses}`, an: '2026', onglet: '', pret };
  const el = (t, o = {}) => { const x = { first: () => x, last: () => x, filter: () => x, count: async () => 1, click: async () => { clics.push(t); if (o.faire) o.faire(); }, innerText: async () => t, waitFor: async () => {}, ...o }; return x; };
  const ligne = el('ligne', { count: async () => (e.pret ? 1 : 0), getByRole: () => el('lien', { evaluate: async () => `https://fintooling-x.s3.eu-central-1.amazonaws.com/a/partners/${exportId}/fr/r_2025.csv?z` }) });
  const fen = el('fenetre', { locator: () => ligne, getByLabel: () => ({ selectOption: async (x) => { clics.push(x.label); } }), getByRole: (r, { name }) => el(name, { faire: () => { if (name === 'Générer') e.pret = true; } }) });
  const filtre = el('filtre', { innerText: async () => e.an, waitFor: async () => { if (sansFiltre) throw new Error('Timeout 20000ms exceeded'); } });
  let vieux = perime; // lectures où le tableau montre encore l'année d'avant
  const vues = () => (e.an !== '2025' ? [] : /à Booking/.test(e.onglet) ? factures : versements);
  const panneau = { getByRole: () => filtre, innerText: async () => (vues().length || !message ? 'Filtrer par année' : `Filtrer par année\n\nVous n'avez pas encore de factures pour cette année.`), locator: () => ({ evaluateAll: async () => (vieux-- > 0 ? [fac(ID, { periode: '2026-03', n: `16000000${10 + vieux}` })] : vues()) }) };
  const page = { url: () => e.url, waitForTimeout: async () => {}, locator: () => ({ innerText: async () => `Bien ${autreId ? '7654321' : ID}` }),
    goto: async (u) => { e.url = ses === 'expire' ? 'https://account.booking.com/sign-in' : u; if (/invoices/.test(u)) e.an = '2026'; },
    getByRole: (r, { name } = {}) => (r === 'dialog' ? fen : r === 'tabpanel' ? panneau : r === 'menuitem' && name instanceof RegExp ? el('menu') : r === 'menuitem' ? el(name, { count: async () => (annees.includes(name) ? 1 : 0), faire: () => { e.an = name; } }) : el(name, { faire: () => { if (r === 'tab') { e.onglet = name; e.an = '2026'; } } })),
    context: () => ({ request: { get: async (u) => { lus.push(u); return { ok: () => true, body: async () => Buffer.from(/amazonaws/.test(u) ? RELEVE(exportId) : /CSV/.test(u) ? vers : pdf ?? `%PDF-${/get_document/.test(u) ? texteFac(ID, /invoice_name=(\d+)/.exec(u)[1], factures.find((x) => x.liens[0] === u).cases.at(-1).replace('€ ', '')) : texteVer()}`) }; } } }) };
  return { page, clics, lus };
}
const lancer = async (opt = {}, { jour = '2026-12-22', an = '2025', d = fs.mkdtempSync(path.join(os.tmpdir(), 'booking-')), prive = { booking: { [ID]: { dossier: 'LMNP{AA}/Bien', nom: 'Bien' } } } } = {}) => {
  const f = fausse(opt), b = { pris: 0, deja: 0, erreur: '' }, journal = [];
  await prendreBooking(f.page, { id: 'booking' }, b, Date.now() + 9e5, { log: (t) => journal.push(t), jour, an, onedrive: d, prive, pause: 0, textePdf: async (x) => [x.toString('utf8').replace('%PDF-', '')] });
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
  for (const o of [{ annees: ['2026'] }, { factures: [], versements: [] }]) { const v = await lancer(o); assert.deepEqual([v.b.pris, v.b.erreur, v.clics.includes('Générer un relevé')], [0, '', false]); }
});

test('connexion ou code demandé, autre établissement, document illisible : arrêt ou refus, rien rangé à tort', async () => {
  for (const o of [{ ses: '' }, { ses: 'expire' }, { autreId: true }]) { const r = await lancer(o); assert.ok(r.b.erreur, JSON.stringify(o)); assert.deepEqual([r.fichiers.length, r.lus.length], [0, 0]); assert.doesNotMatch(r.b.erreur, /ses=/); }
  const x = await lancer({ exportId: '7654321' }); assert.match(x.b.erreur, /autre établissement/); assert.equal(x.fichiers.length, 3);
  const p = await lancer({ pdf: '<html>' }); assert.match(p.b.erreur, /illisible/); assert.ok(!p.fichiers.some((f) => f.endsWith('.pdf')));
  const sans = await lancer({}, { prive: {} }); assert.match(sans.b.erreur, /regles\.json/); assert.equal(sans.clics.length, 0);
  const futur = await lancer({}, { an: '2027' }); assert.match(futur.b.erreur, /année/); assert.equal(futur.clics.length, 0);
});

test('relecture : page pas lue n’est jamais « rien » ; tableau encore en retard : attendu', async () => {
  const f = await lancer({ sansFiltre: true }); assert.match(f.b.erreur, /Timeout/); assert.equal(f.b.pris, 0);
  const m = await lancer({ factures: [], message: false }); assert.match(m.b.erreur, /page pas lue/); assert.equal(m.b.pris, 0);
  const p = await lancer({ perime: 2 }); assert.deepEqual([p.b.pris, p.b.erreur], [4, '']);
});

test('relecture 2 : CSV qui ne va pas avec le PDF du mois : pas rangé ; facture affichée sans lien : dite', async () => {
  const r = await lancer({ vers: VERS.replace('111', '222') }); assert.match(r.b.erreur, /pas rangé.*\.csv/); assert.ok(!r.fichiers.some((x) => /versements.*\.csv$/.test(x))); assert.equal(r.b.pris, 3);
  const s = await lancer({ factures: [fac(), { ...fac(ID, { n: '1600000002' }), liens: [] }] }); assert.match(s.b.erreur, /aucun document reconnu : Commission 1600000002/); assert.equal(s.b.pris, 4);
});

test('relecture : deux factures le même jour : les deux ; déjà rangée seulement si son numéro est lu, et le journal dit où', async () => {
  const deux = [fac(), fac(ID, { n: '1600000002', montant: '77,00' })], r = await lancer({ factures: deux });
  assert.equal(r.fichiers.filter((x) => /Facture/.test(x)).length, 2); assert.equal(r.b.erreur, '');
  const avec = async (nom, contenu) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'booking-')); fs.mkdirSync(path.join(d, 'LMNP25/Bien'), { recursive: true }); fs.writeFileSync(path.join(d, 'LMNP25/Bien', nom), contenu); return lancer({}, { d }); };
  for (const [nom, contenu] of [['Booking 1000-1600000001.pdf', '%PDF-'], ['2025-12 - Booking - Facture commission - 10,50 € - Bien.pdf', `%PDF-${texteFac()}`]]) { const x = await avec(nom, contenu); assert.deepEqual([x.b.pris, x.b.deja], [3, 1], nom); assert.ok(x.journal.includes(`déjà rangée : ${nom}`)); }
  for (const nom of ['2026-01-03 - Booking - Facture commission décembre 2025 - 10,50 € - Bien.pdf', '2025-01 - EDF.pdf']) { const x = await avec(nom, '%PDF-autre'); assert.deepEqual([x.b.pris, x.b.deja], [4, 0], nom); }
});

test('relecture : deux établissements dans le même dossier, ou l’un dans l’autre : rien ouvert', async () => {
  for (const [a, z] of [['LMNP{AA}/Bien', 'LMNP{AA}/Bien'], ['LMNP{AA}', 'LMNP{AA}/Bien'], ['LMNP{AA}/bien/', 'LMNP{AA}/Bien']]) {
    const r = await lancer({}, { prive: { booking: { [ID]: { dossier: a, nom: 'Un' }, 7654321: { dossier: z, nom: 'Deux' } } } });
    assert.match(r.b.erreur, /même dossier/); assert.equal(r.clics.length, 0);
  }
});

test('robot : prise seulement si Booking est nommé à la main ; jamais la nuit, au passage, à l’apprentissage ni à la connexion', () => {
  assert.equal(bookingDemande(['node', 'pc/factures.mjs', '--seul=booking', '--voir', '--an=2025']), true);
  for (const a of [[], ['--voir'], ['--si-du=7'], ['--passage'], ['--apprendre'], ['--seul=airbnb'], ['--seul=booking', '--passage'], ['--seul=booking', '--apprendre'], ['--seul=booking', '--connecter'], ['--seul=booking', '--si-du=7']]) assert.equal(bookingDemande(['node', 'pc/factures.mjs', ...a]), false, a.join(' '));
  const t = lire('pc/factures.mjs');
  assert.match(t, /const BOOKING = bookingDemande\(process\.argv\)/);
  assert.equal(t.split('prendreBooking').length, 3, 'un import, un seul branchement');
  assert.match(t, /booking: BOOKING \? prendreBooking : null/); assert.match(t, /'--an='/);
  assert.doesNotMatch(lire('pc/site-booking.mjs'), /\b\d{7,8}\b/);
});
