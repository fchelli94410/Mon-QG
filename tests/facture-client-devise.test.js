// COL21 (06/12/2026, DC14) : sur chaque facture d'une société, nom du client, devise et TVA autoliquidée lus.
// Critère d'acceptation : une facture fictive au nom d'Altedis est signalée ; une facture de 20 $ rapproche un débit de 18,40 €.
// Textes de factures fictifs (aucun vrai document).
import test from 'node:test';
import assert from 'node:assert/strict';
import { controlerFacture, lireClient, lireDevise, lirePays, lireTva, lireMontant, NOMBRE, rapprocherDevise, debitsPourFacture, tauxEuro, societeDuBien, lireControles, controlerAnciennes, CONFIG, CLE_CONTROLE } from '../api/_facture_controle.js';
import { lireUneFiche, remplirFiches, depotMemoire } from '../api/_pieces.js';

const ALTEDIS = `Anthropic, PBC
548 Market Street, San Francisco, CA 94104
United States
Invoice
Invoice number 4F2A-0001
Bill to
Altedis
12 rue Exemple, 75001 Paris, France
Description Qty Amount
Claude Pro 1 $20.00
Subtotal $20.00
Tax $0.00
Total $20.00
Amount paid $20.00`;

const FCI_EUR = `Facture n° 2025-118
OVHcloud
2 rue Kellermann, 59100 Roubaix, France
Facturé à :
FCI Consulting
Total HT 10,00 €
TVA 20 % 2,00 €
Total TTC 12,00 €`;

test('critère COL21 : une facture fictive au nom d\'Altedis est signalée « à refaire au nom de FCI »', () => {
  const c = controlerFacture({ texte: ALTEDIS, bien: 'fci:frais', fournisseur: 'Anthropic' });
  assert.equal(c.client.statut, 'a_refaire');
  assert.equal(c.client.nom, 'Altedis');
  assert.ok(c.alertes.some((a) => /à refaire au nom de FCI/.test(a)), c.alertes.join(' | '));
  assert.equal(c.devise, 'USD');
  assert.equal(c.montant_devise, 20);
  assert.ok(c.alertes.some((a) => /TVA autoliquidée à vérifier/.test(a)), 'fournisseur US sans TVA');
});

test('critère COL21 : une facture de 20 $ rapproche un débit de 18,40 €, pas un débit de 25 €', () => {
  const r = rapprocherDevise({ montant: 20, devise: 'USD', annee: 2024 }, 18.40);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(Math.abs(r.ecart) <= 0.03, 'à 3 % près même');
  assert.equal(CONFIG.devises.toleranceRapprochement, 0.03, 'tolérance en config (frais de change)');
  assert.equal(rapprocherDevise({ montant: 20, devise: 'USD', taux: 0.92 }, -18.40).ok, true, 'débit signé accepté, taux donné prioritaire');
  assert.equal(rapprocherDevise({ montant: 20, devise: 'USD', annee: 2024 }, 25).ok, false);
  assert.equal(rapprocherDevise({ montant: 20, devise: 'USD', annee: 2024 }, 17.20).ok, false, '-7 % : hors tolérance');
  const choisis = debitsPourFacture({ montant: 20, devise: 'USD', annee: 2024 }, [{ montant: 25, libelle: 'A' }, { montant: 18.40, libelle: 'ANTHROPIC' }, { montant: 18.9, libelle: 'B' }]);
  assert.deepEqual(choisis.map((d) => d.libelle), ['ANTHROPIC', 'B']);
  assert.equal(rapprocherDevise({ montant: 20, devise: 'XYZ' }, 18.4).ok, false, 'devise sans taux : jamais rapprochée');
});

test('facture au bon nom en euros, fournisseur français avec TVA : aucune alerte', () => {
  const c = controlerFacture({ texte: FCI_EUR, bien: 'fci:frais', fournisseur: 'OVHcloud' });
  assert.equal(c.client.statut, 'ok');
  assert.equal(c.devise, 'EUR');
  assert.equal(c.montant_devise, 12);
  assert.equal(c.tva, 'positive');
  assert.deepEqual(c.alertes, []);
});

test('nom du client : autre société du groupe, nom perso, nom inconnu, illisible', () => {
  assert.equal(lireClient('Invoice\nBilled to: Chelsy Invest\nTotal 10 €', 'fci').statut, 'a_refaire');
  assert.equal(lireClient('Invoice\nBilled to: Chelsy Invest\nTotal 10 €', 'chelsy').statut, 'ok');
  const perso = lireClient('Receipt\nCustomer:\nFranck Chelli\nTotal $5', 'fci');
  assert.equal(perso.statut, 'a_refaire');
  const inconnu = lireClient('Facture\nClient : Dupont Services SARL\nTotal 10 €', 'fci');
  assert.equal(inconnu.statut, 'a_refaire');
  assert.equal(inconnu.nom, 'Dupont Services SARL');
  assert.equal(inconnu.attendu, 'FCI Consulting');
  // pas de fausse alarme : numéro de client, service client, rien de lisible → « client non lu »
  const nonLu = controlerFacture({ texte: 'Facture\nN° client : 778899\nService client : 01 00 00 00 00\nTotal 10,00 €\nTVA 20 % 1,67 €', bien: 'fci:frais' });
  assert.equal(nonLu.client.statut, 'non_lu');
  assert.ok(nonLu.infos.includes('client non lu'));
  assert.deepEqual(nonLu.alertes, []);
  assert.equal(lireClient('Facture\nClient : n° 4567\nFCI Consulting\nTotal', 'fci').statut, 'ok', 'numéro ignoré, nom trouvé ailleurs');
  assert.equal(lireClient('facture\nBILL TO\nfci consulting sas\n1 rue', 'fci').statut, 'ok', 'sans majuscules');
});

test('devise : euros, dollars, livres, XML prioritaire, illisible', () => {
  assert.deepEqual(lireDevise('Invoice\nTotal USD 1,234.56\nAmount due USD 1,234.56'), { devise: 'USD', montant: 1234.56, source: 'texte' });
  assert.equal(lireDevise('Invoice\nTotal £12.00').devise, 'GBP');
  assert.equal(lireDevise('Facture\nTotal TTC 1 234,56 €').montant, 1234.56);
  assert.equal(lireDevise('Facture sans montant').devise, null);
  assert.deepEqual(lireDevise('', { facture: { devise: 'usd', ttc: 2000 } }), { devise: 'USD', montant: 20, source: 'xml' });
  assert.equal(tauxEuro('EUR', 2025), 1);
  assert.equal(tauxEuro('USD', 1999), CONFIG.devises.taux.USD.defaut);
});

test('pays et TVA : hors UE sans TVA signalé, UE ou TVA payée jamais', () => {
  assert.equal(lirePays('Some Ltd\nLondon\nUnited Kingdom', 'Some Ltd').pays, 'GB');
  assert.equal(lirePays('rien', 'GitHub, Inc.').pays, 'US', 'fournisseur connu (config)');
  assert.equal(lirePays('Musterstrasse 1, Berlin, Germany\nClient FCI Consulting, Paris, France', 'X GmbH').ue, true);
  assert.equal(lirePays('Paris, France', 'X').pays, 'FR', 'en-tête français : fournisseur français');
  assert.equal(lirePays('Invoice\nTotal 10', 'X').pays, null);
  assert.equal(lireTva('VAT (20%) $4.00'), 'positive');
  assert.equal(lireTva('Tax $0.00'), 'nulle');
  assert.equal(lireTva('VAT reverse charge applies'), 'nulle');
  assert.equal(lireTva('Total $20'), null);
  const ue = controlerFacture({ texte: 'Invoice\nBill to: FCI Consulting\nTotal 10,00 €\nVAT 0,00 €', bien: 'fci:frais', fournisseur: 'Make' });
  assert.ok(!ue.alertes.some((a) => /autoliquidée/.test(a)), 'fournisseur UE : pas le signal hors UE');
  const tvaPayee = controlerFacture({ texte: 'Invoice\nBill to: FCI Consulting\nVAT $4.00\nTotal $24.00', bien: 'fci:frais', fournisseur: 'OpenAI' });
  assert.ok(!tvaPayee.alertes.some((a) => /autoliquidée/.test(a)));
  const sansLigne = controlerFacture({ texte: 'Receipt\nBill to: FCI Consulting\nTotal $20.00', bien: 'fci:frais', fournisseur: 'Vercel Inc.' });
  assert.ok(sansLigne.alertes.some((a) => /TVA autoliquidée à vérifier/.test(a)), 'hors UE sans ligne de TVA');
});

test('seules les factures des sociétés sont contrôlées', () => {
  assert.equal(societeDuBien('fci:frais'), 'fci');
  assert.equal(societeDuBien('chelsy:banque'), 'chelsy');
  assert.equal(societeDuBien('perso:impots'), null);
  assert.equal(societeDuBien('courbevoie'), null);
  assert.equal(controlerFacture({ texte: ALTEDIS, bien: 'perso:x' }), null);
  assert.equal(controlerFacture({ texte: 'Relevé de compte\nSolde 100 €', bien: 'fci:banque' }), null, 'un relevé n\'est pas une facture');
});

test('robot des pièces : le contrôle est gardé à part (qg_etat, controle:<id>) et montré par etat_gestion', async () => {
  const f = { id: 'p1', nom: 'anthropic-2024-03.pdf', bien: 'fci:frais', docs: [{ id: 'frais', nom: 'Frais', freq: 'mensuel' }], biens: [{ id: 'fci:frais', nom: 'Frais' }] };
  const lire = async () => ({ texte: ALTEDIS });
  const ia = async () => ({ out: { type_doc: 'frais', periode: '2024-03', montant: 20, fournisseur: 'Anthropic', bien: 'fci:frais', confiance: 0.9 } });
  const une = await lireUneFiche(f, { lire, ia });
  assert.equal(une.controle.client.statut, 'a_refaire');
  assert.equal(une.controle.annee, 2024);
  const depot = depotMemoire();
  const r = await remplirFiches([f], { depot, lire, ia });
  assert.equal(r.lues, 1);
  assert.ok(!('controle' in depot.lignes.get('p1')), 'la table qg_pieces ne reçoit pas le contrôle (pas de colonne)');
  assert.ok(depot.etat.get(CLE_CONTROLE + 'p1'), 'contrôle gardé dans qg_etat');
  const vus = await lireControles('fci', depot);
  assert.equal(vus.length, 1);
  assert.equal(vus[0].fichier, 'anthropic-2024-03.pdf');
  assert.deepEqual(await lireControles('chelsy', depot), []);
  // IA en panne : le contrôle se fait quand même sur le texte
  const sansIa = await lireUneFiche(f, { lire, ia: async () => null });
  assert.equal(sansIa.erreur, 'ia indisponible');
  assert.ok(sansIa.controle.alertes.length >= 1);
  // fichier LMNP : aucun contrôle
  const lmnp = await lireUneFiche({ ...f, bien: 'courbevoie' }, { lire, ia });
  assert.equal(lmnp.controle, undefined);
});

test('base des contrôles en panne : signalé, jamais une liste vide muette', async () => {
  const r = await lireControles('fci', { etatPrefixe: async () => { throw new Error('base 500'); } });
  assert.equal(r.length, 1);
  assert.match(r[0].alertes[0], /non lus/);
});

// ---------- Relecture indépendante du 06/12 ----------
// Gabarit Stripe (reçus Anthropic, OpenAI) : Subtotal, Total excluding tax, Tax 0%, Total, Amount due, numéro de TVA du client.
const STRIPE = `Invoice
Invoice number ABCD1234-0007
Date of issue December 1, 2025
Date due December 1, 2025
OpenAI, LLC
1455 3rd Street
San Francisco, California 94158
United States
Bill to
FCI Consulting
10 rue de l'Exemple
94410 Saint-Maurice
France
FR VAT FR12345678901
$20.00 USD due December 1, 2025
Description Qty Unit price Amount
ChatGPT Plus Subscription 1 $20.00 $20.00
Subtotal $20.00
Total excluding tax $20.00
Tax 0% $0.00
Total $20.00
Amount due $20.00 USD`;

test('GRAVE 1 : facture Stripe sans TVA (numéro de TVA du client, total hors taxe) = « TVA autoliquidée à vérifier »', () => {
  assert.equal(lireTva(STRIPE), 'nulle');
  const c = controlerFacture({ texte: STRIPE, bien: 'fci:frais', fournisseur: 'OpenAI, LLC' });
  assert.equal(c.client.statut, 'ok');
  assert.equal(c.devise, 'USD');
  assert.equal(c.montant_devise, 20);
  assert.ok(c.alertes.some((a) => /TVA autoliquidée à vérifier/.test(a)), c.alertes.join(' | '));
  // même facture, fournisseur non donné : le pays vient de l'en-tête (avant « Bill to »)
  assert.ok(controlerFacture({ texte: STRIPE.replace('OpenAI, LLC', 'Some Vendor, LLC'), bien: 'fci:frais' }).alertes.some((a) => /autoliquidée/.test(a)));
  assert.equal(lireTva('Total excluding tax $20.00\nVAT number FR12345678901\nN° TVA intracommunautaire FR12345678901'), null);
  assert.equal(lireTva('Tax 0%'), 'nulle');
  assert.equal(lireTva('VAT - France (20% on €16.67) €3.33'), 'positive');
  assert.equal(lireTva('Total TVA 2,00 €'), 'positive');
  assert.equal(lireTva('Voir art 1960 du contrat'), null, '« art 196 » en mot entier');
  assert.equal(lireTva('Autoliquidation, art. 283-2 du CGI'), 'nulle');
});

test('GRAVE 2 : un montant n\'est jamais coupé (« $1234.56 », « USD 1500.00 »)', () => {
  assert.equal(lireDevise('Invoice\nTotal $1234.56').montant, 1234.56);
  assert.equal(lireDevise('Invoice\nAmount due USD 1500.00').montant, 1500);
  assert.equal(lireDevise('Facture\nTotal TTC 12345,67 €').montant, 12345.67);
  assert.equal(lireDevise('Invoice\nTotal $1,234,567.89').montant, 1234567.89);
  const tous = [...'1234.56 et 20 et 1 500,00'.matchAll(new RegExp(NOMBRE, 'g'))].map((m) => lireMontant(m[0]));
  assert.deepEqual(tous, [1234.56, 20, 1500]);
});

test('GRAVE 3 : pays du fournisseur lu dans son en-tête ou sa liste, jamais ailleurs ; pays inconnu = pas d\'alerte', () => {
  const ovh = `OVHcloud
2 rue Kellermann, 59100 Roubaix, France
Facture FR123
Facturé à :
FCI Consulting
Serveur hébergé aux USA (Virginie)
Total HT 10,00 €
Total TTC 10,00 €`;
  const c = controlerFacture({ texte: ovh, bien: 'fci:frais', fournisseur: 'OVHcloud' });
  assert.equal(c.pays, 'FR');
  assert.ok(!c.alertes.some((a) => /autoliquidée/.test(a)), 'facture française citant « USA » : pas d\'alerte');
  const inconnu = controlerFacture({ texte: ovh.replace('OVHcloud', 'Hébergeur Dupont'), bien: 'fci:frais', fournisseur: 'Hébergeur Dupont' });
  assert.equal(inconnu.pays, 'FR', 'en-tête français, « USA » plus bas ignoré');
  assert.equal(lirePays('Facture\nService de 75001 Paris', 'X').pays, null, '« de 75001 » n\'est pas un État américain');
  assert.equal(lirePays('Invoice', 'Make.com').pays, 'CZ');
  assert.equal(lirePays('Invoice', 'Notion Labs, Inc.').pays, 'US');
  assert.equal(lirePays('Invoice', 'OVHcloud').pays, 'FR');
  const sansPays = controlerFacture({ texte: 'Invoice\nBill to: FCI Consulting\nTotal $20.00', bien: 'fci:frais', fournisseur: 'Inconnu' });
  assert.ok(!sansPays.alertes.some((a) => /autoliquidée/.test(a)));
  assert.ok(sansPays.infos.includes('pays du fournisseur non lu'));
});

test('GRAVE 4 : adresse ou en-tête de tableau sous l\'étiquette = jamais « à refaire » ; FCI en 3e ligne vu', () => {
  assert.equal(lireClient('Invoice\nBill to\n12 Market Street\nSan Francisco, CA 94104', 'fci').statut, 'non_lu');
  assert.equal(lireClient('Invoice\nBill to\nDescription Qty Amount\nItem 1 $20', 'fci').statut, 'non_lu');
  assert.equal(lireClient('Invoice\nBill to\nfranck@example.com\n+33 6 00 00 00 00', 'fci').statut, 'non_lu');
  assert.equal(lireClient('Invoice\nBill to\nAttn: comptabilité\nService achats\nFCI Consulting', 'fci').statut, 'ok', 'FCI sur la 3e ligne');
  assert.equal(lireClient('Facture\nClient : Jean Martin\nTotal 10 €', 'fci').statut, 'non_lu', 'un nom sans forme de société : non lu, pas d\'alarme');
  assert.equal(lireClient('Invoice\nBill to\nAcme Ltd\nTotal $5', 'fci', { fournisseur: 'Acme Ltd' }).statut, 'non_lu', 'le fournisseur n\'est pas le client');
  assert.equal(lireClient('Invoice\nBill to\nGlobex Inc.\nTotal $5', 'fci', { fournisseur: 'Acme Ltd' }).statut, 'a_refaire');
});

test('GRAVE 5 : nom à refaire et FCI cités tous deux = « à vérifier », jamais OK', () => {
  const t = 'Receipt\nFCI Consulting\nAccount owner: Altedis\nTotal $20.00';
  const c = controlerFacture({ texte: t, bien: 'fci:frais' });
  assert.equal(c.client.statut, 'a_verifier');
  assert.ok(c.alertes.some((a) => /client à vérifier/.test(a)));
  assert.equal(lireClient('Invoice\nBill to: FCI Consulting\nc/o Altedis', 'fci').statut, 'a_verifier');
});

test('mineurs : « CA$ » et « A$ » ne sont pas des dollars US ; devise = information ; taux 2026 dit estimé', () => {
  assert.equal(lireDevise('Invoice\nTotal CA$25.00').devise, 'CAD');
  assert.equal(lireDevise('Invoice\nTotal A$25.00').devise, 'AUD');
  assert.equal(lireDevise('Invoice\nTotal US$25.00').devise, 'USD');
  const c = controlerFacture({ texte: 'Invoice\nBill to: FCI Consulting\nVAT $4.00\nTotal $24.00', bien: 'fci:frais', fournisseur: 'OpenAI', annee: 2026 });
  assert.deepEqual(c.alertes, [], 'facture en dollars avec TVA, au bon nom : aucune alerte');
  assert.ok(c.infos.some((i) => /facture en USD .*taux estimé.*3 % près/.test(i)), c.infos.join(' | '));
  assert.equal(rapprocherDevise({ montant: 20, devise: 'USD', annee: 2026 }, 17.2).estime, true);
});

test('GRAVE 6 : les factures déjà lues sont contrôlées par un passage léger, sans IA, une seule fois', async () => {
  const f = { id: 'v1', nom: 'vieille.pdf', bien: 'fci:frais', modifie: '2025-01-01' };
  const autre = { id: 'v2', nom: 'releve.pdf', bien: 'fci:banque', modifie: '2025-01-01' };
  const depot = depotMemoire([{ id: 'v1', fournisseur: 'Anthropic', periode: '2025-01', erreur: null }, { id: 'v2', erreur: null }, { id: 'v3', erreur: 'illisible : scan' }]);
  let lectures = 0;
  const lire = async (x) => { lectures++; return { texte: x.id === 'v1' ? ALTEDIS : 'Relevé de compte\nSolde au 31/01 100,00 €' }; };
  const fichiers = [f, autre, { id: 'v3', nom: 'scan.pdf', bien: 'fci:frais' }, { id: 'l1', nom: 'x.pdf', bien: 'courbevoie' }];
  const r = await controlerAnciennes(fichiers, { depot, lire });
  assert.equal(r.controles, 2);
  assert.equal(r.fin, true);
  assert.equal(r.alertes, 1);
  assert.equal(lectures, 2, 'scan illisible et pièce LMNP jamais relus');
  assert.equal((await lireControles('fci', depot)).length, 1);
  assert.deepEqual(await lireControles('fci', depot, 2024), [], 'filtre par année');
  const r2 = await controlerAnciennes(fichiers, { depot, lire });
  assert.equal(r2.controles, 0, 'déjà contrôlées : pas relues');
  assert.equal(lectures, 2);
  const r3 = await controlerAnciennes([{ ...f, modifie: '2025-02-01' }], { depot, lire });
  assert.equal(r3.controles, 1, 'fichier changé : recontrôlé');
});

test('contrôle en panne dans le robot des pièces : la fiche est gardée, le contrôle dit « impossible »', async () => {
  const f = { id: 'p9', nom: 'x.pdf', bien: 'fci:frais', docs: [], biens: [] };
  const une = await lireUneFiche(f, { lire: async () => ({ texte: 'Invoice\nBill to: FCI Consulting\nTotal $20.00' }), ia: async () => ({ out: { confiance: 0.9, periode: 'pas une periode' } }) });
  assert.ok(une.controle);
  assert.equal(une.erreur, null);
});
