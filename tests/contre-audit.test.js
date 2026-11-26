// Contre-audit du 20/11 : défauts prouvés par le contre-audit, un test par point (écrit avant la correction).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fraisConnu, montantMail } from '../api/_lmnp_mails.js';
import { SOCIETES, casesGestion, etatDepuisFichiers, anneeRevenus } from '../api/_gestion.js';
import { BIENS, cases, dateDuNom } from '../api/_lmnp.js';

const AUJ = '2026-11-20';
const docG = (s, gr, id) => SOCIETES[s].groupes.find((g) => g.id === gr).docs.find((d) => d.id === id);
let n = 0; const f = (nom, extra = {}) => [{ id: 'ca' + (n++) + 'abcd', nom, lien: 'x', dossier: '', ...extra }];

// ---------- I1 : seules de vraies factures ou reçus de paiement réussis sont rangés chez FCI ----------
const mail = (address, name, subject, bodyPreview = '') => ({ id: 'x', subject, from: { emailAddress: { address, name } }, receivedDateTime: '2026-11-14T09:00:00Z', hasAttachments: false, bodyPreview });
test('I1 : relances, échecs, alertes, promos, remboursements et achats perso Microsoft ne sont pas des factures FCI', () => {
  const refuses = [
    mail('support@ovh.com', 'OVHcloud', 'Renouvellement de vos services : action requise'),
    mail('support@ovh.com', 'OVHcloud', 'Échec du paiement de votre commande'),
    mail('support@ovh.com', 'OVHcloud', 'Votre bon de commande 123456'),
    mail('no-reply@mail.anthropic.com', 'Anthropic', 'Your payment failed'),
    mail('no-reply@mail.anthropic.com', 'Anthropic', 'Billing alert: usage threshold reached'),
    mail('marketing@hostinger.com', 'Hostinger', 'Black Friday : -80 % sur votre abonnement'),
    mail('billing@hostinger.com', 'Hostinger', 'Your subscription expires in 7 days - renew now'),
    mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Votre reçu Microsoft : Minecraft Java Edition'),
    mail('microsoftrewards@email.microsoftrewards.com', 'Microsoft Rewards', 'Votre commande Microsoft Rewards'),
    mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Action requise : problème de paiement pour votre abonnement'),
    mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Votre abonnement Microsoft 365 Famille a été renouvelé'),
    mail('service@paypal.fr', 'PayPal', 'Vous avez reçu un remboursement de OVH', 'remboursement 4,79 € de OVH SAS'),
    // cas du contre-audit (mails.mjs)
    mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Votre facture Microsoft 365 Personnel'),
    mail('no-reply@mail.anthropic.com', 'Anthropic', 'Your Claude Max subscription will renew soon'),
    mail('noreply@tm.openai.com', 'OpenAI', 'Your OpenAI order confirmation'),
    mail('jean.dupont@gmail.com', 'Jean (ex-anthropic)', 'Re: facture'),
    mail('service@paypal.fr', 'PayPal', 'Reçu de votre paiement à eBay', 'Vous avez payé 15,00 € EUR à vendeur123 pour Microsoft Office 2021 clé'),
    mail('service@paypal.fr', 'PayPal', 'Reçu de votre paiement à Claude Pro Plomberie'),
    mail('service@paypal.fr', 'PayPal', 'Reçu de votre paiement', 'Vous avez envoyé 50,00 € à Claude Maxwell')
  ];
  for (const m of refuses) assert.equal(fraisConnu(m), null, m.subject);
});
test('I1 : les vraies factures et reçus restent reconnus ; Navigo inchangé', () => {
  const ok = [
    [mail('invoice+statements@mail.anthropic.com', 'Anthropic, PBC', 'Your receipt from Anthropic, PBC #2557-1219-8367'), 'Anthropic (abonnement Claude)'],
    [mail('noreply@ovh.com', 'OVHcloud', 'Votre facture OVHcloud FR123456'), 'OVH'],
    [mail('billing@hostinger.com', 'Hostinger', 'Invoice for your Hostinger order'), 'Hostinger'],
    [mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Votre facture Microsoft 365 Business Standard'), 'Microsoft 365'],
    [mail('service@paypal.fr', 'PayPal', 'Reçu de votre paiement à OVH SAS'), 'OVH'],
    [mail('service@paypal.fr', 'PayPal', 'Reçu de votre paiement à Hostinger International', 'Vous avez envoyé un paiement de 35,88 € EUR à Hostinger'), 'Hostinger'],
    [mail('noreply@iledefrance-mobilites.fr', 'IDFM', 'Votre reçu Navigo'), 'Navigo'],
    [mail('noreply@iledefrance-mobilites.fr', 'IDFM', 'Votre attestation'), 'Navigo']
  ];
  for (const [m, lib] of ok) assert.equal((fraisConnu(m) || {}).libelle, lib, m.subject);
});

// ---------- I2 : base commune — une lecture OneDrive en échec n'efface jamais les corrections de Franck ----------
test('I2 : GET 503 → aucun PUT, erreur « lecture » ; 404 → départ à vide autorisé', async () => {
  const { modifierCommun } = await import('../api/_commun.js');
  const avant = globalThis.fetch;
  let puts = 0;
  globalThis.fetch = async (u, o = {}) => (o.method === 'PUT' ? (puts++, { ok: true, status: 200 }) : { ok: false, status: 503 });
  let err = null;
  try { await modifierCommun('t', 'flux.per_ag2r.annees.2026', '3700'); } catch (e) { err = e; } finally { globalThis.fetch = avant; }
  assert.equal(puts, 0, 'aucun PUT');
  assert.ok(err && err.lecture, 'erreur de lecture signalée');
  // fichier absent : la première correction peut être écrite
  globalThis.fetch = async (u, o = {}) => (o.method === 'PUT' ? (puts++, { ok: true, status: 200 }) : { ok: false, status: 404 });
  try { assert.equal((await modifierCommun('t', 'flux.per_ag2r.annees.2026', '3700')).ok, true); } finally { globalThis.fetch = avant; }
  assert.equal(puts, 1);
});
test('I2 : lecture simple en échec → base par défaut, signalée incomplète', async () => {
  const { lireCommun, BASE } = await import('../api/_commun.js');
  const avant = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  let r;
  try { r = await lireCommun('t'); } finally { globalThis.fetch = avant; }
  assert.equal(r.incomplet, true);
  assert.deepEqual(r.base, JSON.parse(JSON.stringify(BASE)));
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ 'flux.per_ag2r.annees.2026': { valeur: 3700 } }) });
  try { r = await lireCommun('t'); } finally { globalThis.fetch = avant; }
  assert.ok(!r.incomplet);
  assert.equal(r.base.flux.per_ag2r.annees[2026], 3700);
});
test('I2 / m8 : une erreur de lecture devient un 503 avec son message (routes commun, lmnp-collecte, lmnp-robot-bilan)', async () => {
  const { reponseErreur } = await import('../api/home.js');
  const e = Object.assign(new Error('Impossible de relire « Données communes.json »'), { lecture: true });
  assert.deepEqual(reponseErreur(e, 'défaut'), { status: 503, corps: { error: 'serveur', message: e.message } });
  assert.deepEqual(reponseErreur(new Error('x'), 'défaut'), { status: 500, corps: { error: 'serveur', message: 'défaut' } });
});

// ---------- m1 : décisions d'approbation rangées dans 211 / 221 Juridique ----------
test('m1 : approbation FCI rangée dans 211 Juridique → appro ok, sans polluer « À classer »', () => {
  const J = '02 - Activités Professionnelles/21.FCI/211 - Juridique';
  const fj = [{ id: 'j1abcd', nom: "2026-06-20 - Décisions de l'associé unique - approbation des comptes 2025 - FCI.pdf", lien: 'x', dossier: J },
    { id: 'j2abcd', nom: '2026-07-10 - Greffe - certificat de dépôt des comptes - FCI.pdf', lien: 'x', dossier: J },
    { id: 'j3abcd', nom: '2026-01-15 - Extrait Kbis - FCI.pdf', lien: 'x', dossier: J }];
  const e = etatDepuisFichiers(SOCIETES.fci, new Map([[J, { fichiers: fj }]]), 2025, AUJ, {});
  const comptes = e.groupes.find((g) => g.id === 'comptes');
  assert.equal(comptes.docs.find((d) => d.id === 'appro').cases[0].etat, 'ok');
  assert.equal(comptes.docs.find((d) => d.id === 'greffe').cases[0].etat, 'ok');
  assert.deepEqual(comptes.aClasser, []);
  assert.deepEqual(e.groupes.find((g) => g.id === 'juridique').aClasser, []);
});
test('m1 : PV d’AG de Chelsy Invest rangé dans 221 Juridique → appro ok', () => {
  const CJ = '02 - Activités Professionnelles/22.Chelsy Invest/221 - Juridique';
  const cj = [{ id: 'j4abcd', nom: '2026-06-25 - PV AGO approbation des comptes 2025 - Chelsy Invest.pdf', lien: 'x', dossier: CJ }];
  const e = etatDepuisFichiers(SOCIETES.chelsy, new Map([[CJ, { fichiers: cj }]]), 2025, AUJ, {});
  assert.equal(e.groupes.find((g) => g.id === 'comptes').docs.find((d) => d.id === 'appro').cases[0].etat, 'ok');
});

// ---------- m2 : an-1, réception de janvier à juillet ; nom daté au 31/12 = exercice clos ----------
test('m2 : tableau d’amortissement de prêt reçu en septembre 2026 → exercice 2025 manquant', () => {
  const amort = BIENS.find((b) => b.id === 'fiscal').docs.find((x) => x.id === 'amort');
  assert.equal(cases(amort, f("2026-09-12 - Tableau d'amortissement du prêt BRED - Saint-Maurice.pdf"), 2025, AUJ)[0].etat, 'manque');
  assert.equal(cases(amort, f('2026-05-12 - Tableau des amortissements LMNP 2025.pdf'), 2025, AUJ)[0].etat, 'ok');
  // reçu après juillet : seulement si le nom cite l'exercice (liasse en retard, test existant d'audit-docs)
  assert.equal(casesGestion(docG('fci', 'comptes', 'bilan'), f('2026-09-10 - Liasse fiscale - FCI - Fideliance (liasse 2025).pdf'), 2025, AUJ)[0].etat, 'ok');
  assert.equal(casesGestion(docG('fci', 'comptes', 'bilan'), f('2026-09-10 - Liasse fiscale - FCI.pdf'), 2025, AUJ)[0].etat, 'manque');
});
test('m2 : « 2025-12-31 - Bilan FCI 2025 » compte pour l’exercice 2025', () => {
  assert.equal(casesGestion(docG('fci', 'comptes', 'bilan'), f('2025-12-31 - Bilan FCI 2025.pdf'), 2025, AUJ)[0].etat, 'ok');
  assert.equal(casesGestion(docG('fci', 'comptes', 'bilan'), f('2026-11-02 - Situation intermédiaire bilan 2026.pdf'), 2025, AUJ)[0].etat, 'manque');
});

// ---------- m3 : mots ----------
test('m3 : « Reçu Claude Pro » et « Facture Microsoft - FCI » reconnus ; Jean-Claude et Store toujours exclus', () => {
  const m = (s, g, d) => docG(s, g, d).mots;
  assert.ok(m('fci', 'frais', 'claude').test('2026-10-14 - Reçu Claude Pro - FCI.pdf'));
  assert.equal(casesGestion(docG('fci', 'frais', 'claude'), f('2026-10-14 - Reçu Claude Pro - FCI.pdf'), 2026, AUJ).find((c) => c.periode === '2026-10').etat, 'ok');
  assert.ok(m('fci', 'frais', 'microsoft').test('2026-02-10 - Facture Microsoft - FCI.pdf'));
  assert.ok(!m('fci', 'frais', 'claude').test('2026-05-12 - Facture plomberie Jean-Claude Dupont - FCI.pdf'));
  assert.ok(!m('fci', 'frais', 'microsoft').test('2026-03-02 - Microsoft Store - Surface Pro - FCI.pdf'));
});
test('m3 : le document qui domine le nom gagne (avis qui cite AG2R, dépôt qui cite Kbis, relevé qui cite les frais)', () => {
  const m = (s, g, d) => docG(s, g, d).mots;
  assert.ok(m('perso', 'declaration', 'avis').test("2026-08-01 - Avis d'impôt 2026 - attestation AG2R jointe.pdf"));
  assert.ok(m('fci', 'comptes', 'greffe').test('2026-07-10 - Greffe - certificat de dépôt des comptes et Kbis à jour - FCI.pdf'));
  assert.ok(m('fci', 'banque', 'releve').test('2026-02-28 - Relevé compte courant - frais bancaires inclus - FCI.pdf'));
  assert.ok(!m('fci', 'banque', 'frais').test('2026-02-28 - Relevé compte courant - frais bancaires inclus - FCI.pdf'));
  // cas existants préservés
  assert.ok(!m('perso', 'declaration', 'avis').test("2025 - Ag2r - 144 Rue Du Marechal Leclerc - Avis d'imposition - Perso.pdf"));
  assert.ok(m('perso', 'justificatifs', 'per').test("2025 - Ag2r - 144 Rue Du Marechal Leclerc - Avis d'imposition - Perso.pdf"));
  assert.ok(!m('fci', 'comptes', 'greffe').test('2026-03-01 - Extrait Kbis - Greffe - FCI.pdf'));
  assert.ok(!m('fci', 'banque', 'releve').test('2026-01-31 - Relevé annuel des frais bancaires - FCI.pdf'));
  assert.ok(m('fci', 'banque', 'frais').test('2026-01-31 - Relevé annuel des frais bancaires - FCI.pdf'));
});

// ---------- m4 : relevé de décembre arrêté début janvier ----------
test('m4 : « 2025 - Relevé n°12 du 02_01_2026 » = décembre 2025', () => {
  const d = dateDuNom('2025 - Relevé n°12 du 02_01_2026 - FCI.pdf');
  assert.equal(d.an, 2025);
  assert.equal(d.mois, 12);
  assert.equal(casesGestion(docG('fci', 'banque', 'releve'), f('2025 - Relevé n°12 du 02_01_2026 - FCI.pdf'), 2025, AUJ)[11].etat, 'ok');
  assert.deepEqual(dateDuNom('2025 - Relevé n°12 du 31_12_2025 - FCI.pdf'), { an: 2025, mois: 12, jour: 31 });
});

// ---------- m5 : justificatif sans date dans « Revenus AAAA » ----------
test('m5 : « IFU Boursorama.pdf » dans « Revenus 2025 » = revenus 2025', () => {
  const D = '03 - Finances personnelles/31 - Impôts/Revenus 2025';
  assert.equal(anneeRevenus({ nom: 'IFU Boursorama.pdf', dossier: D }, 3), 2025);
  assert.equal(casesGestion(docG('perso', 'justificatifs', 'ifu'), f('IFU Boursorama.pdf', { dossier: D, modifie: '2026-03-05T10:00:00Z' }), 2025, AUJ)[0].etat, 'ok');
});

// ---------- m6 : montants ----------
test('m6 : « 1,234.56 » (anglais) et « 1 234,56 » → 1234,56 EUR', () => {
  assert.equal(montantMail('Total 1,234.56 €'), '1234,56 EUR');
  assert.equal(montantMail('Total 1 234,56 €'), '1234,56 EUR');
  assert.equal(montantMail('Prix 1.199,00 €'), '1199,00 EUR');
  assert.equal(montantMail('Total : 4,79 € TTC'), '4,79 EUR');
  assert.equal(montantMail('Amount paid €21.60 Date 12.05.2026'), '21,60 EUR');
  assert.equal(montantMail('$1,200.00 USD'), '1200,00 USD');
});

// ---------- m7 : « CI » de Chelsy Invest ----------
test('m7 : « celle-ci » n’est pas Chelsy Invest ; « CI : relevé » l’est', () => {
  const a = SOCIETES.chelsy.attendu;
  assert.equal(a.test('Relancer le plombier, celle-ci doit envoyer la facture'), false);
  assert.equal(a.test('CI : relevé'), true);
  assert.equal(a.test('Bilan CI 2025'), true);
  assert.equal(a.test('ci : relevé'), false);
  assert.equal(a.test('Chelsy : bilan'), true);
});

// ---------- m9 : clés « plus tard » de /lmnp identiques à celles de /comptes ----------
test('m9 : public/lmnp.js ouvre le jeu avec pref « lmnp| »', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  assert.match(src, /LMNPJeu\.ouvrir\(\{[^}]*pref: 'lmnp\|'/);
});

// ---------- 3e relecture (20/11) ----------
const mailR = (address, name, subject, bodyPreview = '') => ({ id: 'x', subject, from: { emailAddress: { address, name } }, receivedDateTime: '2026-11-14T09:00:00Z', hasAttachments: false, bodyPreview });
test('R1 : un acte du greffe rangé dans 211 Juridique n’est pas le dépôt des comptes', () => {
  const J = '02 - Activités Professionnelles/21.FCI/211 - Juridique';
  const etat = (nom, id = 'greffe') => etatDepuisFichiers(SOCIETES.fci, new Map([[J, { fichiers: [{ id: 'g1abcd', nom, lien: 'x', dossier: J }] }]]), 2025, AUJ, {}).groupes.find((g) => g.id === 'comptes').docs.find((d) => d.id === id).cases[0].etat;
  assert.equal(etat('2026-03-10 - Greffe - modification des statuts (transfert de siège) - FCI.pdf'), 'manque');
  assert.equal(etat('2026-02-01 - Récépissé greffe - nomination du président - FCI.pdf'), 'manque');
  assert.equal(etat('2026-07-10 - Greffe - certificat de dépôt des comptes - FCI.pdf'), 'ok');
  assert.equal(etat("2026-03-01 - Décisions de l'associé unique - nomination commissaire aux comptes - FCI.pdf", 'appro'), 'manque');
  assert.equal(etat('2026-06-20 - PV AGO 2026 - FCI.pdf', 'appro'), 'ok');
});
test('R2 : « facturation », « upcoming invoice », impayés reformulés ne sont pas des factures FCI', () => {
  for (const m of [mailR('noreply@ovh.com', 'OVHcloud', 'Vos informations de facturation ont été modifiées'), mailR('noreply@ovh.com', 'OVHcloud', 'Évolution de nos tarifs et de la facturation au 1er janvier'), mailR('billing@hostinger.com', 'Hostinger', 'Mettez à jour votre adresse de facturation'), mailR('no-reply@mail.anthropic.com', 'Anthropic', 'Your upcoming invoice for Claude Max'), mailR('no-reply@mail.anthropic.com', 'Anthropic', "Claude Pro : votre facture n'a pas pu être payée"), mailR('noreply@ovh.com', 'OVHcloud', 'Votre facture FR123 - prélèvement rejeté'), mailR('billing@hostinger.com', 'Hostinger', 'Facture H_123 - échéance dépassée'), mailR('noreply@ovh.com.phish.ru', 'OVH', 'Votre facture')]) assert.equal(fraisConnu(m), null, m.subject);
  assert.equal((fraisConnu(mailR('noreply@ovh.com', 'OVHcloud', 'Votre facture OVHcloud FR56821439')) || {}).libelle, 'OVH');
  assert.equal((fraisConnu(mailR('billing@hostinger.com', 'Hostinger', 'Invoice H_12345678')) || {}).libelle, 'Hostinger');
  assert.equal((fraisConnu(mailR('billing@hostinger.com', 'Hostinger', 'Payment successful')) || {}).libelle, 'Hostinger');
  assert.equal((fraisConnu(mailR('service@paypal.fr', 'PayPal', 'Vous avez envoyé un paiement à Hostinger', 'paiement de 13,19 € à Hostinger')) || {}).libelle, 'Hostinger');
});
test('R3 : un mail IDFM / RATP qui n’est pas un justificatif n’est pas rangé chez FCI', () => {
  assert.equal(fraisConnu(mailR('newsletter@iledefrance-mobilites.fr', 'Île-de-France Mobilités', 'Travaux : RER B interrompu ce week-end')), null);
  assert.equal(fraisConnu(mailR('info@ratp.fr', 'RATP', 'Perturbations ligne A ce week-end')), null);
  assert.equal((fraisConnu(mailR('noreply@iledefrance-mobilites.fr', 'IDFM', 'Votre justificatif de paiement Navigo')) || {}).libelle, 'Navigo');
  assert.equal((fraisConnu(mailR('noreply@iledefrance-mobilites.fr', 'IDFM', 'Votre attestation')) || {}).libelle, 'Navigo');
});
test('montant payé : le TTC passe avant le HT', () => {
  assert.equal(montantMail('Total HT 3,99 € TTC 4,79 €'), '4,79 EUR');
  assert.equal(montantMail('Votre facture de 12,00 €'), '12,00 EUR');
});

// Relecture 4 (20/11) : régressions des correctifs du tour 3.
const mail4 = (address, subject, bodyPreview = '') => ({ id: 'x', subject, from: { emailAddress: { address, name: '' } }, receivedDateTime: '2026-11-14T09:00:00Z', bodyPreview });

test('R4-1 : une vraie facture qui parle de modification / mise à jour / tarif / conditions reste une facture FCI', () => {
  const MS = 'Microsoft 365 Business Standard 12,00 €';
  for (const [de, sujet, att] of [
    ['noreply@ovh.com', 'Votre facture de modification de service FR123', 'OVH'],
    ['noreply@ovhcloud.com', 'Facture FR123 - modification de votre abonnement', 'OVH'],
    ['noreply@ovh.com', 'Votre facture FR123 - conditions de paiement', 'OVH'],
    ['microsoft-noreply@microsoft.com', 'Votre facture Microsoft 365 Business - mise à jour de licences', 'Microsoft 365'],
    ['billing@hostinger.com', 'Votre facture Hostinger - renouvellement à tarif préférentiel', 'Hostinger'],
    ['billing@hostinger.com', 'Invoice H_3 - Terms renewal', 'Hostinger'],
    ['noreply@email.openai.com', 'Your receipt from OpenAI, LLC - modification de votre abonnement', 'OpenAI (ChatGPT)']
  ]) assert.equal((fraisConnu(mail4(de, sujet, MS)) || {}).libelle, att, sujet);
  // les avis d'information restent écartés
  for (const sujet of ['Changes to your ChatGPT billing and invoices', 'Modification de nos conditions : vos factures', 'Your upcoming invoice for Claude Max'])
    assert.equal(fraisConnu(mail4('noreply@tm.openai.com', sujet)), null, sujet);
});

test('R4-2 : « 4,79 € TTC (3,99 € HT) » → le TTC écrit après le montant', () => {
  assert.equal(montantMail('Montant : 4,79 € TTC (3,99 € HT)'), '4,79 EUR');
  assert.equal(montantMail('Total : 35,88 € TTC dont TVA 5,98 €'), '35,88 EUR');
  assert.equal(montantMail('Total HT 3,99 € TTC 4,79 €'), '4,79 EUR');
  assert.equal(montantMail('Total HT : 3,99 € - TVA : 0,80 € - Total TTC : 4,79 €'), '4,79 EUR');
});

test('R4-3 : 211/221 Juridique — « comptes clos », « AGOA », « dépôt comptes 2025 » restent reconnus', () => {
  const J = '02 - Activités Professionnelles/21.FCI/211 - Juridique', CJ = '02 - Activités Professionnelles/22.Chelsy Invest/221 - Juridique';
  const ok = (soc, dos, nom, doc) => {
    const e = etatDepuisFichiers(SOCIETES[soc], new Map([[dos, { fichiers: [{ id: 'jabcdef1', nom, lien: 'x', dossier: dos }] }]]), 2025, '2026-11-20', {});
    return e.groupes.find((g) => g.id === 'comptes').docs.find((d) => d.id === doc).cases.some((c) => c.etat === 'ok');
  };
  assert.ok(ok('fci', J, "2026-06-20 - Décisions de l'associé unique - comptes clos le 31_12_2025 - FCI.pdf", 'appro'));
  assert.ok(ok('fci', J, '2026-06-20 - PV AGOA 2026 - FCI.pdf', 'appro'));
  assert.ok(ok('chelsy', CJ, '2026-06-30 - PV AGOA 2026 - Chelsy Invest.pdf', 'appro'));
  assert.ok(ok('fci', J, '2026-07-10 - Greffe - dépôt comptes 2025 - FCI.pdf', 'greffe'));
  assert.ok(ok('fci', J, '2026-07-10 - Accusé de réception greffe - comptes 2025 - FCI.pdf', 'greffe'));
  // toujours écartés (R1 de la 3e relecture)
  assert.ok(!ok('fci', J, '2026-05-02 - Statuts mis à jour - dépôt au greffe - FCI.pdf', 'greffe'));
  assert.ok(!ok('fci', J, "2026-06-20 - Décisions de l'associé unique - nomination commissaire aux comptes - FCI.pdf", 'appro'));
});

// Relecture 5 (20/11) : promos et avis écartés, annulations / attentes écartées, montants avec plusieurs « € TTC ».
test('R5-1 : avis de prix, promos, annulations et attentes ne sont pas des factures', () => {
  for (const [de, sujet] of [
    ['no-reply@ovh.com', 'Nouveaux tarifs : ce qui change sur votre facture'],
    ['newsletter@ovhcloud.com', 'Découvrez nos offres : votre facture allégée'],
    ['no-reply@ovh.com', 'Payez moins sur vos factures avec le prélèvement'],
    ['ne-pas-repondre@iledefrance-mobilites.fr', 'Nouveau tarif Navigo au 1er janvier'],
    ['ne-pas-repondre@iledefrance-mobilites.fr', 'Navigo : grève le 5 décembre, prévoyez vos trajets'],
    ['ne-pas-repondre@iledefrance-mobilites.fr', 'Achetez votre Navigo sur votre téléphone'],
    ['service@paypal.fr', 'Paiement à OVH SAS annulé'],
    ['service@paypal.fr', 'Votre paiement à OpenAI, LLC est en attente'],
    ['service@paypal.fr', 'Vous avez autorisé un paiement à OpenAI'],
    ['billing@hostinger.com', 'Invoice #H123 cancelled'],
    ['billing@hostinger.com', 'Your invoice is due in 7 days'],
    ['billing@hostinger.com', 'Get 80% off — invoice later'],
    ['no-reply@ovh.com', 'Votre facture pro forma']
  ]) assert.equal(fraisConnu(mail4(de, sujet, '12,00 €')), null, sujet);
});
test('R5-2 : les vrais reçus restent acceptés', () => {
  for (const [de, sujet] of [
    ['billing@hostinger.com', 'Your payment was successful'],
    ['ne-pas-repondre@iledefrance-mobilites.fr', 'Votre paiement Navigo a été accepté'],
    ['no-reply@ovh.com', 'Votre facture est disponible - modification tarifaire'],
    ['invoice+statements@mail.anthropic.com', 'Your Claude Max subscription has been cancelled - final invoice']
  ]) assert.ok(fraisConnu(mail4(de, sujet, '12,00 €')), sujet);
});
test('R5-3 : le montant payé, pas le premier « € TTC »', () => {
  assert.equal(montantMail('Hébergement 3,99 € TTC, nom de domaine 7,99 € TTC. Total TTC : 11,98 €'), '11,98 EUR');
  assert.equal(montantMail('Abonnement 4,79 € TTC x 3 mois = 14,37 € TTC'), '14,37 EUR');
  assert.equal(montantMail('Remise -1,00 € TTC. Total TTC 14,40 €'), '14,40 EUR');
  assert.equal(montantMail('Subtotal €18.00 VAT €3.60 Total €21.60'), '21,60 EUR');
  assert.equal(montantMail('Prix TTC 14,40 € au lieu de 18,00 € TTC'), '14,40 EUR');
  assert.equal(montantMail('4,79 € TTC (3,99 € HT)'), '4,79 EUR');
});

// Relecture 6 (20/11) : « = » ne passe plus avant « Total TTC » ; confirmations Navigo ; mots inclus dans d'autres.
test('R6-1 : le montant payé malgré un « = » plus tôt', () => {
  assert.equal(montantMail('https://www.ovh.com/manager/?ref=fr#/billing Prix HT 3,99 € Total TTC 4,79 €'), '4,79 EUR');
  assert.equal(montantMail('TVA (20%) = 0,80 € Total TTC 4,79 €'), '4,79 EUR');
  assert.equal(montantMail('Taux TVA = 20 % Montant HT 3,99 € Montant TTC 4,79 €'), '4,79 EUR');
  assert.equal(montantMail('12 mois x 1,99 € = 23,88 € HT TVA 4,78 € Total TTC 28,66 €'), '28,66 EUR');
  assert.equal(montantMail('Abonnement 4,79 € TTC x 3 mois = 14,37 € TTC'), '14,37 EUR');
});
test('R6-2 : confirmations Navigo et factures aux mots proches acceptées', () => {
  for (const [de, sujet] of [
    ['ne-pas-repondre@iledefrance-mobilites.fr', "Confirmation d'achat Navigo Mois"],
    ['ne-pas-repondre@iledefrance-mobilites.fr', 'Votre achat a bien été effectué'],
    ['ne-pas-repondre@iledefrance-mobilites.fr', 'Confirmation de votre paiement'],
    ['ne-pas-repondre@iledefrance-mobilites.fr', 'Votre prélèvement Navigo Annuel'],
    ['noreply@tm.openai.com', 'Your receipt from OpenAI - usage-based spending'],
    ['no-reply@ovh.com', 'Facture FR123456 en devise USD'],
    ['no-reply@ovh.com', 'Votre facture simplifiée OVHcloud'],
    ['billing@hostinger.com', "Hostinger : votre facture pour l'offre Premium H_123"]
  ]) assert.ok(fraisConnu(mail4(de, sujet, '12,00 €')), sujet);
  assert.equal(fraisConnu(mail4('newsletter@ovhcloud.com', 'Découvrez nos offres : votre facture allégée')), null);
});

// Relecture 7 (20/11) : pubs Navigo et avis « Offre : votre facture » écartés ; montants avec « = » et « Montant total HT ».
test('R7-1 : pubs et avis écartés, vrais reçus gardés', () => {
  const idf = 'ne-pas-repondre@iledefrance-mobilites.fr';
  for (const [de, sujet] of [[idf, 'Votre forfait Navigo augmente'], [idf, 'Votre achat de billets pour le concert'], [idf, 'Rechargement impossible'],
    [idf, 'Votre prélèvement Navigo augmente'], [idf, 'Prélèvement SEPA : mandat à signer'], ['no-reply@ovh.com', 'Offre spéciale : votre facture OVH'],
    ['no-reply@ovh.com', 'Info : votre facture va changer'], ['no-reply@ovh.com', 'Your invoice is due in two weeks'], ['no-reply@ovh.com', 'Estimation : votre facture du mois prochain']])
    assert.equal(fraisConnu(mail4(de, sujet, '12,00 €')), null, sujet);
  for (const [de, sujet] of [[idf, 'Votre rechargement Navigo'], [idf, 'Confirmation de commande Navigo'], ['no-reply@ovh.com', 'OVHcloud : votre facture n°FR123456'],
    ['billing@hostinger.com', 'Hostinger - Your invoice is ready']])
    assert.ok(fraisConnu(mail4(de, sujet, '12,00 €')), sujet);
});
test('R7-2 : montants', () => {
  assert.equal(montantMail('Montant total HT 100,00 € Montant total TTC 120,00 €'), '120,00 EUR');
  assert.equal(montantMail('HT = 3,99 €, TVA = 0,80 €, TTC = 4,79 €'), '4,79 EUR');
  assert.equal(montantMail('Remise = 1,00 € ; Total 4,79 €'), '4,79 EUR');
  assert.equal(montantMail('Subtotal = $20.00 Tax = $4.00 Total = $24.00'), '24,00 USD');
  assert.equal(montantMail('Total payé en 3 fois : 3 x 40,00 € = 120,00 €'), '120,00 EUR');
  assert.equal(montantMail('= ' + '123 '.repeat(50000)), null);
});

// Relecture 8 (20/11) : vraies factures avec « souscription », « mandat SEPA », « Format PDF » ; « = » d'une autre ligne ignoré.
test('R8-1 : vraies factures gardées', () => {
  for (const [de, sujet] of [['billing@hostinger.com', 'Facture FR123 : souscription Hostinger'], ['no-reply@ovh.com', 'Votre facture OVHcloud - paiement par mandat SEPA'],
    ['microsoft-noreply@microsoft.com', 'Votre facture Microsoft 365 Business – abonnement annuel avec augmentation de licences'],
    ['invoice+statements@mail.anthropic.com', 'Invoice #123 – Format PDF'], ['ne-pas-repondre@iledefrance-mobilites.fr', 'Votre attestation de souscription Navigo Annuel']])
    assert.ok(fraisConnu(mail4(de, sujet, 'Microsoft 365 Business Standard 12,00 €')), sujet);
});
test('R8-2 : le montant du libellé, pas un « = » plus loin', () => {
  assert.equal(montantMail('Amount paid €24.00 VAT = €4.00'), '24,00 EUR');
  assert.equal(montantMail('Total TTC 24,00 € Solde restant = 0,00 €'), '24,00 EUR');
  assert.equal(montantMail('Montant TTC 120,00 € soit 3 mensualités = 40,00 €'), '120,00 EUR');
  assert.equal(montantMail('Amount paid €18.00 Receipt number 2345 Claude Pro x1 = €15.00'), '18,00 EUR');
  assert.equal(montantMail('ChatGPT Plus 1 × €20.00 = €20.00 Tax (20%) €4.00 Total €24.00'), '24,00 EUR');
  assert.equal(montantMail('Montant payé : 3 x 40,00 € = 120,00 €'), '120,00 EUR');
});
