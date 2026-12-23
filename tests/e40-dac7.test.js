// Lot e40-2 (23/12/2026, action 40) : montants des relevés DAC7 (compta/faits/dac7.js) et statut des blocs « économie
// collaborative » de la déclaration (compta/faits/cases40.js › statutsEco, api/_compta_faits_cases40.js).
// Données INVENTÉES (dépôt public), mises en page recopiées des vrais relevés (colonnes, libellés, coupures de page).
import test from 'node:test';
import assert from 'node:assert/strict';
import { centimesDac7, faitsDac7, totauxDac7 } from '../compta/faits/dac7.js';
import { statutsEco } from '../compta/faits/cases40.js';
import { jugerCases40 } from '../api/_compta_faits_cases40.js';
import { jugerCases40 as robot } from '../compta/preuves/avis.mjs';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';

const AN = 2031;
const f = (/** @type {string} */ texte, nom = 'x.csv') => ({ octets: Buffer.from(texte, 'utf8'), nom, id: `id-${nom}`, modifie: '2031-12-01T00:00:00Z' });

// Airbnb : une ligne par annonce ; colonnes nominatives (avec virgules entre guillemets) jamais gardées
const Q = [1, 2, 3, 4], col = (/** @type {string} */ x) => Q.map((q) => `Q${q}${x}`);
const TETE_AIRBNB = ['listingId', 'listingTitle', 'listingAddress', 'firstName', 'lastName', 'individualOrBusiness', 'resCountryCode', 'dateOfBirth', 'taxIdentificationNumber', '"financialAccountIdentifier"', 'businessName', 'organizationIdentifier', 'hostAddress', 'reportingCurrency', 'rentedDays', ...col('TaxPaid'), ...col('FeesPaid'), ...col('Payouts'), ...col('Checkins'), 'productType'].join(',');
const ligneAirbnb = (/** @type {string} */ id, /** @type {number[]} */ tax, /** @type {number[]} */ fees, /** @type {number[]} */ pay, /** @type {number[]} */ chk, devise = 'EUR') =>
  [id, '"Studio, vue"', '"1 rue Exemple, Ville, 00000, FR"', 'Prenom', 'Nom', 'Individual', 'FR', '1900-01-01', '"*** 000"', '"Titulaire,Titulaire"', '', '', '"2 rue Hote, 00000, FR"', devise, '10', ...tax, ...fees, ...pay, ...chk, 'Homes'].join(',');
const AIRBNB = [TETE_AIRBNB, ligneAirbnb('111', [0, 0, 0, 0], [0, 0, 0, 20], [0, 0, 0, 300], [0, 0, 0, 1]), ligneAirbnb('222', [10, 20, 30, 0], [40, 50, 60, 70], [400, 500, 600, 700], [2, 3, 4, 5])].join('\n');

// Booking : une ligne par établissement ; aucune commission imprimée
const TETE_BOOKING = ['Property ID', 'Property type', 'Details', 'Address type', 'Property address (country code)', 'Address', 'Land registration number', 'Total booked nights per year',
  ...Q.map((q) => `Number of paid bookings with check-out date in Q${q}`),
  ...Q.flatMap((q) => [`Total monetary value of paid bookings with check-out date in Q${q} (rounded)`, `Currency for Q${q} bookings value`]),
  ...Q.flatMap((q) => [`Tax amount withheld by Booking.com from bookings with check-out date in Q${q} (rounded)`, `Currency for Q${q} Tax`])].join(',');
const ligneBooking = (/** @type {string} */ id, /** @type {number[]} */ n, /** @type {number[]} */ v, /** @type {number[]} */ t) =>
  [id, 'Apartment', '', 'residential or business', 'FR', '"1 Rue Exemple,Ville,00000,fr,Ville,fr"', '', '9', ...n, ...v.flatMap((x) => [`${x}.0`, 'EUR']), ...t.flatMap((x) => [`${x}.0`, 'EUR'])].join(',');
const BOOKING = [TETE_BOOKING, ligneBooking('9001', [0, 0, 2, 1], [0, 0, 800, 100], [0, 0, 0, 0]), ligneBooking('9002', [0, 1, 2, 3], [0, 200, 400, 600], [0, 10, 20, 0])].join('\n');

// Abritel : texte du PDF ; synthèse imprimée deux fois ; blocs des biens coupés par les en-têtes de page
const ENTETE = (/** @type {number} */ p) => `DAC7 Notification #0000\nPlateforme Exemple Ltd\nAddress / Adresse:\n1 rue Exemple 00000 Ville\nTax Identification Number / Numéro d’identification fiscale:\n000, -, -\nVAT Identification Number / Numéro d’identification TVA:\n0000000000\n`;
const PIED = (/** @type {number} */ p, an = AN) => `Reporting period - 01/01/${an} - 31/12/${an} page ${p} of 3\n`;
const RANGS = [['first', 'premier'], ['second', 'deuxième'], ['third', 'troisième'], ['fourth', 'quatrième']];
const eur = (/** @type {number} */ c) => `EUR  ${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
const blocAbritel = (/** @type {number} */ i, /** @type {string} */ cp, /** @type {number[]} */ cons, /** @type {number[]} */ fees, /** @type {number[]} */ act) =>
  `Relevant Activity ${i} / Activité concernée ${i}: Immovable Property\nAddress of the property ${i} / Adresse du bien ${i}: 1 rue Exemple,\nVille, ${cp}\nRented days ${i} / Jours loués ${i}: 5\n` +
  RANGS.map(([en, fr], q) => `Consideration received in the ${en} quarter / Contrepartie\nversée au ${fr} trimestre: ${eur(cons[q])}\n`).join('') +
  RANGS.map(([en, fr], q) => `Fees or commissions withheld in the ${en} quarter / Frais\nou commissions retenus au ${fr} trimestre: ${eur(fees[q])}\n`).join('') +
  RANGS.map(([en, fr]) => `Taxes withheld in the ${en} quarter / Taxes retenus au\n${fr} trimestre: EUR  0.00\n`).join('') +
  RANGS.map(([en, fr], q) => `Number of relevant activities in the ${en} quarter /\nNombre d'activités concernées qualifiées au ${fr}\ntrimestre: ${act[q]}\n`).join('');
const synthese = (/** @type {number} */ total) => `Consideration received in the first quarter /\nContrepartie versée au premier trimestre: EUR  0.00\nTotal consideration received\n${eur(total)}\n`;
const pagesAbritel = (total = 148400, an = AN) => {
  const b2 = blocAbritel(2, '22222', [0, 0, 0, 25000], [0, 0, 0, 3000], [0, 0, 0, 1]), coupe = b2.indexOf('Number of relevant activities in the third');
  return [ENTETE(1) + synthese(total) + synthese(total) + blocAbritel(1, '11111', [0, 0, 123400, 0], [0, 0, 14000, 0], [0, 0, 4, 0]) + PIED(1, an),
    ENTETE(2) + b2.slice(0, coupe) + PIED(2, an), ENTETE(3) + b2.slice(coupe) + PIED(3, an)];
};

const piece = (/** @type {string} */ plateforme, /** @type {any} */ lu, extra = {}) => ({ plateforme, doc: lu.doc[0], illisible: null, faits: lu.faits, ...extra });

test('D7-1 : montants imprimés en centimes ; vide, négatif ou illisible refusé', () => {
  assert.equal(centimesDac7('12', 'x'), 1200); // inventé
  assert.equal(centimesDac7('34.0', 'x'), 3400); // inventé
  assert.equal(centimesDac7('5,678.00', 'x'), 567800); // inventé
  assert.equal(centimesDac7('12,345,678.9', 'x'), 1234567890);
  for (const v of ['', '-5', '1.234', 'abc', '1,35.00']) assert.throws(() => centimesDac7(v, 'x'), /illisible/);
});

test('D7-2 : Airbnb lu par annonce (4 trimestres), noms et numéros jamais gardés ; devise ou colonne inconnue = relevé refusé', () => {
  const { doc, faits } = faitsDac7('airbnb', f(AIRBNB));
  assert.equal(faits.length, 2);
  // valeurs imprimées par trimestre, jamais des sommes (relecture e40-2)
  const c1 = faits[1][1].champs;
  assert.deepEqual([c1.contrepartie_t1, c1.contrepartie_t2, c1.contrepartie_t3, c1.contrepartie_t4], [40000, 50000, 60000, 70000]);
  assert.deepEqual([c1.commissions_t1, c1.taxes_t3, c1.transactions_t4], [4000, 3000, 5]);
  assert.equal(faits[0][1].champs.commissions_t4, 2000);
  assert.equal(totauxDac7(AN, [piece('airbnb', { doc: [faitsDac7('airbnb', f(AIRBNB)).doc[0]], faits: [faits[1]] })]).airbnb.total?.contrepartie, 220000);
  assert.match(doc[0], /^doc:/);
  assert.doesNotMatch(JSON.stringify([doc, faits]), /Prenom|Nom\b|1900|Titulaire|Hote|\*\*\*/);
  assert.throws(() => faitsDac7('airbnb', f(AIRBNB.replace('Q2FeesPaid', 'Q2Fees'))), /colonnes absentes/);
  assert.throws(() => faitsDac7('airbnb', f([TETE_AIRBNB, ligneAirbnb('1', [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 1], [0, 0, 0, 1], 'USD')].join('\n'))), /devise/);
  assert.throws(() => faitsDac7('airbnb', f([TETE_AIRBNB, ligneAirbnb('1', [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, -1], [0, 0, 0, 1])].join('\n'))), /illisible/);
});

test('D7-3 : Booking lu par établissement ; commissions null (non imprimées), jamais 0', () => {
  const { faits } = faitsDac7('booking', f(BOOKING));
  assert.deepEqual(faits.map(([, v]) => [v.champs.contrepartie_t3, v.champs.commissions_t1, v.champs.commissions_t4, v.champs.taxes_t3, v.champs.transactions_t4]), [[80000, null, null, 0, 1], [40000, null, null, 2000, 3]]);
  const t = totauxDac7(AN, [piece('booking', { doc: ['d'], faits })]).booking.total;
  assert.deepEqual(t, { contrepartie: 210000, commissions: null, taxes: 3000, transactions: 9 });
  assert.throws(() => faitsDac7('booking', f(BOOKING.replace(/,EUR,/, ',GBP,'))), /devise/);
});

test('D7-4 : Abritel : blocs des biens recollés par-dessus les en-têtes de page, synthèse (deux fois) jamais comptée mais contrôlée ; période lue', () => {
  const { faits } = faitsDac7('abritel', f('', 'x.pdf'), pagesAbritel());
  assert.deepEqual(faits.map(([, v]) => [v.reference, v.champs.contrepartie_t3, v.champs.contrepartie_t4, v.champs.commissions_t3, v.champs.commissions_t4, v.champs.transactions_t3, v.champs.transactions_t4]),
    [['11111', 123400, 0, 14000, 0, 4, 0], ['22222', 0, 25000, 0, 3000, 0, 1]]);
  const sansSynthese = pagesAbritel(); sansSynthese[0] = sansSynthese[0].replace(/Total consideration received/g, 'Total');
  assert.throws(() => faitsDac7('abritel', f('', 'x.pdf'), sansSynthese), /synthèse .* introuvable/);
  assert.equal(faits[0][1].periode_imprimee, `${AN}-01-01/${AN}-12-31`);
  assert.throws(() => faitsDac7('abritel', f('', 'x.pdf'), pagesAbritel(150000)), /synthèse différente/);
  const sansT4 = pagesAbritel(); sansT4[2] = sansT4[2].replace(/Number of relevant activities in the fourth[^]*?trimestre: 1\n/, '');
  assert.throws(() => faitsDac7('abritel', f('', 'x.pdf'), sansT4), /incomplet/);
});

const TOUTES = () => [piece('airbnb', faitsDac7('airbnb', f(AIRBNB))), piece('booking', faitsDac7('booking', f(BOOKING))), piece('abritel', faitsDac7('abritel', f('', 'x.pdf'), pagesAbritel()))];

test('D7-5 : totaux par plateforme ; copie au même texte = un relevé ; textes différents, illisible, absent ou autre période = raison, jamais additionnés', () => {
  const t = totauxDac7(AN, TOUTES());
  assert.deepEqual(t.airbnb.total, { contrepartie: 250000, commissions: 24000, taxes: 6000, transactions: 15 });
  assert.equal(t.booking.total.commissions, null);
  assert.deepEqual(t.abritel.total, { contrepartie: 148400, commissions: 17000, taxes: 0, transactions: 5 });
  const a = faitsDac7('airbnb', f(AIRBNB));
  assert.deepEqual(totauxDac7(AN, [piece('airbnb', a), piece('airbnb', a)]).airbnb.total, t.airbnb.total);
  const autre = faitsDac7('airbnb', f(AIRBNB.replace('Homes', 'Experiences')));
  assert.match(totauxDac7(AN, [piece('airbnb', a), piece('airbnb', autre)]).airbnb.raison, /plusieurs relevés DAC7 différents/);
  assert.match(totauxDac7(AN, [{ plateforme: 'airbnb', doc: null, illisible: 'colonnes absentes', faits: [] }]).airbnb.raison, /illisible : colonnes absentes/);
  assert.equal(totauxDac7(AN, []).booking.raison, 'relevé DAC7 absent');
  assert.match(totauxDac7(AN, [piece('abritel', faitsDac7('abritel', f('', 'x.pdf'), pagesAbritel(148400, AN - 1)))]).abritel.raison, /période imprimée/);
});

const PLATS = [{ imprime: 'PLATEFORME A', plateforme: 'airbnb' }, { imprime: 'PLATEFORME B', plateforme: 'booking' }, { imprime: 'PLATEFORME V', plateforme: 'abritel' }];
const DAC7 = () => ({ plateformes: PLATS, totaux: totauxDac7(AN, TOUTES()) });
const blocA = { raison: 'PLATEFORME A 123456789', brut: 280000, commissions: 24000, transactions: 15 };
const blocB = { raison: 'PLATEFORME B 123456789', brut: 250000, commissions: 30000, transactions: 9 };
const blocV = { raison: 'PLATEFORME V 123456789', brut: 165400, commissions: 17000, transactions: 5 };

test('D7-6 : bloc juste si brut = contrepartie + commissions + taxes et commissions, transactions égales ; Booking : brut et commissions à prouver', () => {
  const r = statutsEco([blocA, blocB, blocV], [], DAC7());
  assert.deepEqual(r.map((x) => [x.case, x.statut]), [['eco 1', 'juste'], ['eco 2', 'à prouver'], ['eco 3', 'juste']]);
  assert.match(r[1].raison, /commissions non imprimées par le relevé DAC7.*justes : transactions/);
  assert.equal(r[0].preuves.plateforme, 'airbnb');
});

test('D7-7 : écart chiffré ; moins d\'un euro = à prouver (arrondi) ; transactions différentes = écart', () => {
  const [e] = statutsEco([{ ...blocA, brut: blocA.brut + 500 }], [], DAC7());
  assert.equal(e.statut, 'écart'); assert.match(e.raison, /brut/); assert.equal(e.preuves.champs.brut.ecart, 500);
  const [a] = statutsEco([{ ...blocA, commissions: blocA.commissions - 40 }], [], DAC7());
  assert.equal(a.statut, 'à prouver'); assert.match(a.raison, /arrondi/);
  const [t] = statutsEco([{ ...blocB, transactions: 8 }], [], DAC7());
  assert.equal(t.statut, 'écart'); assert.match(t.raison, /transactions/);
});

test('D7-8 : même plateforme deux fois : « imprimé deux fois » si identiques, sinon tous à prouver ; plateforme hors liste ; relevé sans bloc', () => {
  const r = statutsEco([blocV, blocA, blocV], [], DAC7());
  assert.deepEqual(r.slice(0, 3).map((x) => x.statut), ['juste', 'juste', 'écart']);
  assert.match(r[2].raison, /imprimé deux fois.*bloc 1/);
  const d = statutsEco([blocV, { ...blocV, brut: 1000 }], [], DAC7());
  assert.ok(d.slice(0, 2).every((x) => x.statut === 'à prouver' && /deux blocs différents/.test(String(x.raison))));
  const h = statutsEco([{ ...blocA, raison: 'AUTRE 123' }, { ...blocA, raison: 'PLATEFORME AB 123' }], [], DAC7());
  assert.ok(h.slice(0, 2).every((x) => /hors de la liste/.test(String(x.raison))));
  assert.deepEqual(r.filter((x) => /^eco relevé/.test(x.case)).map((x) => x.case), ['eco relevé booking']);
  assert.equal(r.find((x) => x.case === 'eco relevé booking')?.statut, 'à prouver');
});

test('D7-9 : bloc illisible ou incomplet jamais juste ; relevé absent = à prouver', () => {
  const [i] = statutsEco([blocA], ['eco_commissions PLATEFORME A 123456789'], DAC7());
  assert.match(String(i.raison), /illisible/);
  const [m] = statutsEco([{ raison: blocA.raison, brut: blocA.brut, transactions: 15 }], [], DAC7());
  assert.match(String(m.raison), /rubrique non imprimée : commissions/);
  const [s] = statutsEco([blocA], [], { plateformes: PLATS, totaux: totauxDac7(AN, []) });
  assert.equal(s.statut, 'à prouver'); assert.match(String(s.raison), /relevé DAC7 absent/);
});

test('D7-10 : jugerCases40 lit les relevés « annuel » une fois (2e passage : rien téléchargé ni écrit) ; robot sans montant', async () => {
  const faits = creerFaits(stockageMemoire()), t = new Date('2026-01-01T00:00:00Z');
  const dv = { lecture: { cases: {}, fois: {}, illisibles: [], eco: [blocA, blocB, blocV] } }, kd = cleJeu('declaration', AN, dv);
  await faits.ajouter([[kd, dv], [cleFin('declaration', AN, t), { jeu: kd }]]);
  const perso = { papiersFiscaux: { declaration: { actions: { 40: ['5NA'] }, eco: { plateformes: PLATS } } } };
  const piecesNuits = { sources: [
    { id: 'b-sejours', sorte: 'sejours', plateforme: 'booking', dossier: 'D', motif: '^{an} - sejours' },
    { id: 'b', sorte: 'annuel', plateforme: 'booking', dossier: 'D', motif: '^{an} - booking\\.csv$' },
    { id: 'a', sorte: 'annuel', plateforme: 'airbnb', dossier: 'D', motif: '^{an} - airbnb\\.csv$' },
    { id: 'v', sorte: 'annuel', plateforme: 'abritel', dossier: 'D', motif: '^{an} - abritel\\.pdf$' }] };
  const fichiers = { b: BOOKING, a: AIRBNB, v: 'pdf' };
  /** @type {string[]} */ const tel = [];
  const d = { faits, perso, at: 'jeton', piecesNuits,
    lister: async () => [['b', 'booking.csv'], ['a', 'airbnb.csv'], ['v', 'abritel.pdf'], ['s', 'sejours.csv']].map(([id, n]) => ({ id, nom: `${AN} - ${n}`, modifie: '2031-12-01T00:00:00Z' })),
    telecharger: async (/** @type {string} */ _at, /** @type {string} */ id) => { tel.push(id); return Buffer.from(/** @type {any} */ (fichiers)[id] || 'pdf'); },
    textePdf: async () => pagesAbritel() };
  // INTERMEDIAIRES.racine est préfixé au dossier : le lister de test l'ignore
  const r1 = await jugerCases40(AN, { ...d, maintenant: new Date('2026-01-01T01:00:00Z') });
  assert.equal(r1.ok, true); assert.equal(r1.releves, 3); assert.equal(r1.relevesIllisibles, 0); assert.equal(r1.telecharges, 3);
  assert.equal(r1.eco, 3); assert.equal(r1.ecoJustes, 2); assert.equal(r1.sansStatut, 0);
  const r2 = await jugerCases40(AN, { ...d, maintenant: new Date('2026-01-01T02:00:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.telecharges, 0); assert.equal(r2.ecrites, 0); assert.equal(tel.length, 3);
  /** @type {string[]} */ const lignes = [];
  assert.equal(await robot(AN, async () => r1, (/** @type {string} */ l) => lignes.push(l)), 0);
  assert.match(lignes[0], /3 bloc\(s\) d'économie collaborative \(2 juste\(s\) ; 3 relevé\(s\) DAC7 dont 0 illisible\(s\), 3 téléchargé\(s\)\)/);
  assert.doesNotMatch(lignes[0], /PLATEFORME|€/);
});
