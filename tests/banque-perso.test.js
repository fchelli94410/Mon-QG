// 06/12 (COL5 perso, fin) : test d'acceptation écrit avant le code.
// - la feuille de contrôle perso a une ligne « banque » : débits perso jugés, « à justifier » de plus de 45 jours, bloquant ;
// - PayPal perso : un relevé PayPal lu, ou l'alerte « relevé PayPal à fournir » ; jamais un vert sans relevé ;
// - LCL et bunq (comptes des biens) : listés « non repris » avec la raison, dans etat et à l'écran.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { etatPaypal, ligneBanquePerso } from '../api/_banque_perso.js';
import { jugerDebitsPerso } from '../api/_banque_societe.js';
import { debitsSociete, SOCIETES } from '../api/_gestion.js';
import { feuillePerso } from '../api/_signature.js';
import { PERSO, LMNP } from '../api/_config.js';

const MAINTENANT = Date.parse('2026-12-05T12:00:00Z');
const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
const pointage = { maj: '2026-12-05T03:00:00Z', lignes: [
  { cle: 'BRED|2026-11-05|820,00', compte: 'BRED', date: '2026-11-05', libelle: 'Ech Pret 0123', montant: 820, sens: 'debit', statut: 'sans facture', raison: "échéance de prêt (tableau d'amortissement)" },
  { cle: 'BRED|2026-09-01|61,20', compte: 'BRED', date: '2026-09-01', libelle: 'Carte Leroy Merlin', montant: 61.2, sens: 'debit', statut: 'à justifier' },
  { cle: 'LCL|2026-11-10|30,00', compte: 'LCL', date: '2026-11-10', libelle: 'Prlv Sfr', montant: 30, sens: 'debit', statut: 'à justifier' },
  { cle: 'bunq Courbevoie|2026-11-12|9,99', compte: 'bunq Courbevoie', date: '2026-11-12', libelle: 'Netflix', montant: 9.99, sens: 'debit', statut: 'justifié' },
] };
const PAYPAL_LU = { etat: 'lu', releve: '03 - Finances personnelles/Banques/PayPal/2026-11 - PayPal relevé.csv', operations: 2, debits: 1 };

test('LCL et bunq : chaque compte pointé est soit repris côté perso, soit « non repris » avec sa raison', () => {
  const comptes = LMNP.comptesPointes.map(([, c]) => c);
  const nonRepris = PERSO.releves.nonRepris || [];
  for (const c of comptes) {
    const n = nonRepris.find((x) => x.compte === c);
    assert.ok(PERSO.releves.comptes.includes(c) || (n && n.raison.length > 20), `${c} ni repris ni listé « non repris » avec sa raison`);
  }
  assert.deepEqual(nonRepris.map((x) => x.compte).sort(), ['LCL', 'bunq']);
  const r = jugerDebitsPerso(pointage, PERSO.releves, MAINTENANT);
  assert.deepEqual(r.nonRepris.map((x) => [x.compte, x.debits]), [['LCL', 1], ['bunq', 1]]);
  assert.match(r.nonRepris[0].raison, /LMNP/);
});

test('à justifier de plus de 45 jours sur un compte perso (même jugé côté LMNP) : compté et bloquant', () => {
  const r = jugerDebitsPerso(pointage, PERSO.releves, MAINTENANT);
  assert.equal(r.voirLmnp.aJustifier, 1);
  assert.equal(r.voirLmnp.enRetard, 1);
  assert.equal(r.bloquant, true);
});

test('PayPal : sans relevé = « relevé PayPal à fournir », jamais vert', async () => {
  const r = await etatPaypal(2026, { lister: async () => [], lire: async () => '' });
  assert.equal(r.etat, 'à fournir');
  assert.match(r.alerte, /relevé PayPal à fournir/);
  // relevé d'une autre année : pas un relevé de 2026
  const autre = await etatPaypal(2026, { lister: async () => [{ nom: '2024 - PayPal relevé.pdf', dossier: 'x' }], lire: async () => '01/02/2024 Achat -12,00' });
  assert.equal(autre.etat, 'à fournir');
});

test('PayPal : OneDrive en panne ou relevé illisible = « non vérifié », jamais « lu »', async () => {
  const panne = await etatPaypal(2026, { lister: async () => { throw new Error('OneDrive a répondu 500'); }, lire: async () => '' });
  assert.equal(panne.etat, 'non vérifié');
  assert.match(panne.erreur, /500/);
  const vide = await etatPaypal(2026, { lister: async () => [{ nom: '2026-11 - PayPal relevé.pdf', dossier: 'x' }], lire: async () => 'rien de lisible' });
  assert.equal(vide.etat, 'non vérifié');
  const casse = await etatPaypal(2026, { lister: async () => [{ nom: '2026-11 - PayPal relevé.pdf', dossier: 'x' }], lire: async () => { throw new Error('PDF scanné sans texte'); } });
  assert.equal(casse.etat, 'non vérifié');
});

test('PayPal : relevé de l’année lu = opérations et débits comptés', async () => {
  const texte = '"Date","Heure","Nom","Brut"\n"03/11/2026","10:00","OpenAI","-23,00"\n"05/11/2026","11:00","Remboursement","12,00"\n"05/11/2025","11:00","Vieux","-5,00"';
  const r = await etatPaypal(2026, { lister: async () => [{ nom: 'Relevé PayPal 2026.csv', dossier: 'P' }], lire: async () => texte });
  assert.equal(r.etat, 'lu');
  assert.equal(r.operations, 2);
  assert.equal(r.debits, 1);
  assert.equal(r.releve, 'P/Relevé PayPal 2026.csv');
});

test('etat (etat_gestion perso) : PayPal et comptes non repris dans banque ; PayPal à fournir = bloquant', async () => {
  const lire = async () => pointage;
  const sans = await debitsSociete('t', perso, 2026, new Map(), {}, lire, { paypal: async () => ({ etat: 'à fournir', alerte: 'relevé PayPal à fournir (dossier PayPal)' }) });
  assert.equal(sans.juge.paypal.etat, 'à fournir');
  assert.deepEqual(sans.juge.nonRepris.map((x) => x.compte), ['LCL', 'bunq']);
  assert.equal(sans.juge.bloquant, true);
  const ok = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [pointage.lignes[0]] }), { paypal: async () => PAYPAL_LU });
  assert.equal(ok.juge.paypal.etat, 'lu');
  assert.equal(ok.juge.bloquant, false);
});

test('feuille de contrôle perso : ligne banque (débits jugés, à justifier > 45 jours, bloquant)', async () => {
  const banque = await debitsSociete('t', perso, 2026, new Map(), {}, async () => pointage, { paypal: async () => PAYPAL_LU });
  const l = ligneBanquePerso(banque);
  assert.equal(l.bloquant, true);
  assert.match(l.texte, /1 débit perso jugé ;/); // Leroy Merlin à justifier reste jugé côté LMNP, mais son retard compte ici
  assert.match(l.texte, /1 « à justifier » de plus de 45 jours/);
  assert.match(l.texte, /PayPal : relevé lu/);
  assert.match(l.texte, /non repris : LCL .*bunq/);
  const f = await feuillePerso(2025, banque);
  assert.equal(f.banque.bloquant, true);
  assert.equal(f.signable, false);
  assert.ok(f.raisons.some((x) => /banque perso/.test(x)));
  const propre = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [pointage.lignes[0]] }), { paypal: async () => PAYPAL_LU });
  assert.equal(ligneBanquePerso(propre).bloquant, false);
  assert.ok(!(await feuillePerso(2025, propre)).raisons.some((x) => /banque perso/.test(x)));
});

test('feuille perso sans banque lue, ou PayPal non fourni : jamais vert', async () => {
  const f = await feuillePerso(2025);
  assert.equal(f.banque.bloquant, true);
  assert.match(f.banque.texte, /non vérifiée/);
  const l = ligneBanquePerso({ juge: null, erreurs: ['débits perso non jugés : pointage LMNP 2025 non lu (OneDrive a répondu 500)'] });
  assert.equal(l.bloquant, true);
  assert.match(l.texte, /non vérifiée/);
  const sansPaypal = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [pointage.lignes[0]] }), { paypal: async () => ({ etat: 'à fournir', alerte: 'relevé PayPal à fournir' }) });
  const lp = ligneBanquePerso(sansPaypal);
  assert.equal(lp.bloquant, true);
  assert.match(lp.texte, /relevé PayPal à fournir/);
});

test('écran : la feuille perso affiche la ligne banque, PayPal et les comptes non repris', () => {
  const js = fs.readFileSync(new URL('../public/feuille.js', import.meta.url), 'utf8');
  assert.match(js, /f\.banque/);
  assert.match(js, /non repris/);
});
