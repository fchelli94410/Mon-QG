// Audit du 20/11 : factures d'abonnements de FCI (Anthropic, OpenAI, OVH, Microsoft, Hostinger) rangées par le tri des mails
// dans « 21.FCI/214 - Factures fournisseurs et frais/FRAIS AAAA/MMAA », sous un nom que l'outil FCI reconnaît.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fraisConnu, dossierFrais, nomFrais, montantMail, rangerMailsLMNP } from '../api/_lmnp_mails.js';
import { SOCIETES } from '../api/_gestion.js';

const FRAIS_FCI = SOCIETES.fci.groupes.find((g) => g.id === 'frais');
const doc = (id) => FRAIS_FCI.docs.find((d) => d.id === id);
const mail = (address, name, subject, extra = {}) => ({ id: 'M' + subject.length + address.length, internetMessageId: '<' + subject + address + '>', subject, from: { emailAddress: { address, name } }, receivedDateTime: '2026-11-14T09:00:00Z', hasAttachments: true, bodyPreview: '', ...extra });
const DOSSIER = '02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS 2026/1126';

test('les 5 fournisseurs (et leurs reçus PayPal) sont reconnus, rangés dans FRAIS 2026/1126, nommés pour l’outil FCI', () => {
  const cas = [
    [mail('invoice+statements@mail.anthropic.com', 'Anthropic, PBC', 'Your receipt from Anthropic, PBC #2345-6789', { bodyPreview: 'Amount paid €21.60' }), 'claude', '2026-11-14 - Anthropic (abonnement Claude) - Facture - 21,60 EUR - FCI.pdf'],
    [mail('noreply@tm.openai.com', 'OpenAI', 'Your ChatGPT receipt', { bodyPreview: 'Total $20.00' }), 'openai', '2026-11-14 - OpenAI (ChatGPT) - Facture - 20,00 USD - FCI.pdf'],
    [mail('noreply@ovh.com', 'OVHcloud', 'Votre facture FR12345 - 4,79 €'), 'ovh', '2026-11-14 - OVH - Facture - 4,79 EUR - FCI.pdf'],
    [mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Votre facture Microsoft 365 Business Standard'), 'microsoft', '2026-11-14 - Microsoft 365 - Facture - FCI.pdf'],
    [mail('billing@hostinger.com', 'Hostinger', 'Invoice H_123456 paid'), 'hostinger', '2026-11-14 - Hostinger - Facture - FCI.pdf'],
    [mail('service@paypal.fr', 'PayPal', 'Reçu de votre paiement à Hostinger International', { bodyPreview: 'Vous avez envoyé un paiement de 35,88 € EUR à Hostinger' }), 'hostinger', '2026-11-14 - Hostinger - Facture - 35,88 EUR - FCI.pdf']
  ];
  for (const [m, id, nom] of cas) {
    const f = fraisConnu(m);
    assert.ok(f, m.subject);
    assert.equal(dossierFrais(m, f), DOSSIER);
    assert.equal(nomFrais(m, { nom: 'Invoice-1.pdf' }, f), nom);
    assert.ok(doc(id).mots.test(nom), `${nom} reconnu comme ${id}`);
    assert.ok(!doc('note').mots.test(nom) || FRAIS_FCI.docs.some((d) => d.id !== 'note' && d.mots.test(nom)));
  }
  // Navigo : nom unique (07/12, COL19), sans montant (le reçu n'en donne pas dans le sujet)
  const nav = mail('noreply@iledefrance-mobilites.fr', 'IDFM', 'Votre reçu Navigo');
  assert.equal(nomFrais(nav, { nom: 'mail.eml' }, fraisConnu(nav)), "2026-11-14 - Navigo - Justificatif d'achat - FCI.eml");
});

test('les autres mails de ces expéditeurs ne sont pas pris pour des factures', () => {
  // 20/11 (contre-audit) : Microsoft 365 Personnel / Famille = abonnement perso, pas une facture de FCI
  assert.equal(fraisConnu(mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Votre facture Microsoft 365 Personnel')), null);
  assert.equal(fraisConnu(mail('account-security-noreply@accountprotection.microsoft.com', 'Microsoft', 'Activité de connexion inhabituelle')), null);
  assert.equal(fraisConnu(mail('microsoft-noreply@microsoft.com', 'Microsoft Store', 'Votre commande Microsoft Store - Surface Pro')), null);
  assert.equal(fraisConnu(mail('news@ovh.com', 'OVHcloud', 'Découvrez nos nouveautés')), null);
  assert.equal(fraisConnu(mail('service@paypal.fr', 'PayPal', 'Reçu de votre paiement à Amazon')), null);
  assert.equal(montantMail('rien ici'), null);
  assert.equal(montantMail('Total 1 234,50 €'), '1234,50 EUR');
});

test('tri : la facture PDF d’OVH va dans FRAIS AAAA/MMAA de FCI, pas dans « Pièces jointes reçues »', async () => {
  const m = { ...mail('noreply@ovh.com', 'OVHcloud', 'Votre facture FR12345 - 4,79 €'), receivedDateTime: new Date(Date.now() - 3600000).toISOString() };
  const deposes = [];
  const avant = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    const url = decodeURIComponent(String(u));
    if (o.method === 'PUT') { deposes.push(url); return { ok: true, status: 201, json: async () => ({ name: 'x', webUrl: 'w', size: 10 }) }; }
    if (/\/attachments\?/.test(url)) return { ok: true, status: 200, json: async () => ({ value: [{ '@odata.type': '#microsoft.graph.fileAttachment', id: 'A1', name: 'Facture_FR12345.pdf', size: 20000, contentType: 'application/pdf' }] }) };
    return { ok: true, status: 200, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(8) };
  };
  try {
    const r = await rangerMailsLMNP('t', [m], {});
    assert.deepEqual(r.echecs, []);
  } finally { globalThis.fetch = avant; }
  const j = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(m.receivedDateTime));
  assert.equal(deposes.length, 1);
  assert.ok(deposes[0].includes(`21.FCI/214 - Factures fournisseurs et frais/FRAIS ${j.slice(0, 4)}/${j.slice(5, 7)}${j.slice(2, 4)}/${j} - OVH - Facture - 4,79 EUR - FCI.pdf`), deposes[0]);
});
