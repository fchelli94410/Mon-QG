// 06/12 (COL5 perso, fin) : test d'acceptation écrit avant le code.
// - la feuille de contrôle perso a une ligne « banque » : débits perso jugés, « à justifier » de plus de 45 jours, bloquant ;
// - PayPal perso : un relevé PayPal lu, ou l'alerte « relevé PayPal à fournir » ; jamais un vert sans relevé ;
// - LCL et bunq (comptes des biens) : listés « non repris » avec la raison, dans etat et à l'écran.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { etatPaypal, ligneBanquePerso, banqueExemptee, paypalPartage } from '../api/_banque_perso.js';
import { jugerDebitsPerso } from '../api/_banque_societe.js';
import { debitsSociete, SOCIETES } from '../api/_gestion.js';
import { feuillePerso } from '../api/_signature.js';
import { PERSO, LMNP } from '../api/_config.js';
import { testVraisPerso } from './aide-reglages-prives.js';
import { PERSO as ADRESSE_PERSO } from './aide-adresses.js';

const MAINTENANT = Date.parse('2026-12-05T12:00:00Z');
const perso = Object.values(SOCIETES).find((s) => s.id === 'perso');
const pointage = { maj: '2026-12-05T03:00:00Z', lignes: [
  { cle: 'BRED|2026-11-05|820,00', compte: 'BRED', date: '2026-11-05', libelle: 'Ech Pret 0123', montant: 820, sens: 'debit', statut: 'sans facture', raison: "échéance de prêt (tableau d'amortissement)" },
  { cle: 'BRED|2026-09-01|61,20', compte: 'BRED', date: '2026-09-01', libelle: 'Carte Leroy Merlin', montant: 61.2, sens: 'debit', statut: 'à justifier' },
  { cle: 'LCL|2026-11-10|30,00', compte: 'LCL', date: '2026-11-10', libelle: 'Prlv Sfr', montant: 30, sens: 'debit', statut: 'à justifier' },
  { cle: 'bunq Courbevoie|2026-11-12|9,99', compte: 'bunq Courbevoie', date: '2026-11-12', libelle: 'Netflix', montant: 9.99, sens: 'debit', statut: 'justifié' },
] };
// V3 (relecture du 06/12) : relevés lus chaque mois de 2026 sur chaque compte perso configuré, au vrai format du pointage :
// les crédits sont dans « entrees » (robots/pointage-run.mjs). Sans eux, un mois attendu sans relevé lu sur un compte rend la
// banque « contrôle impossible » (api/_banque_juge.js, comptesManquants).
// V3 (4e relecture) : un compte s'écrit par son nom ou en objet { compte, ouvert, ferme } (perso) / { dossier, compte, … } ou [dossier, compte] (LMNP)
const nomCompte = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c[1] : c.compte);
const COUVRE = PERSO.releves.comptes.map(nomCompte).flatMap((c) => Array.from({ length: 12 }, (_, i) => ({ compte: c, date: `2026-${String(i + 1).padStart(2, '0')}-28`, libelle: 'Vir salaire', montant: 100, sens: 'credit' })));
const PAYPAL_LU = { etat: 'lu', releve: '03 - Finances personnelles/Banques/PayPal/2026 - PayPal relevé.csv', operations: 12, debits: 0, depenses: [] }; // 06/12 : dépenses de l'export CSV, jugées (tests/paypal.test.js)
const APRES = '2027-02-01', AVANT = '2026-12-06'; // relevé PayPal 2026 demandé à partir du 15/01/2027
// relevé PayPal perso de 2026 : titulaire Franck, une opération par mois (12 mois couverts)
const ENTETE = 'Relevé d’activité PayPal\nFranck Chelli\n"Date","Heure","Nom","Brut"\n';
const op = (m, brut) => `"03/${String(m).padStart(2, '0')}/2026","10:00","Marchand","${brut}"`;
const DOUZE = ENTETE + Array.from({ length: 12 }, (_, i) => op(i + 1, i % 2 ? '12,00' : '-23,00')).join('\n');
const lister1 = async () => [{ nom: 'Relevé PayPal 2026.csv', dossier: 'P' }];
// config de test : 2026 comme 2025, mais pas encore déposée (pour la ligne banque d'une année suivie)
const CFG2026 = { ...PERSO, annee2026: { ...PERSO.annee2026, cases2042: { ...PERSO.annee2025.cases2042, source: 'cases préparées par Mon QG (pas encore déposées)' } } };

test('LCL et bunq : chaque compte pointé est soit repris côté perso, soit « non repris » avec sa raison', () => {
  const comptes = LMNP.comptesPointes.map(nomCompte);
  const nonRepris = PERSO.releves.nonRepris || [];
  for (const c of comptes) {
    const n = nonRepris.find((x) => x.compte === c || c.startsWith(x.compte + ' ')); // « bunq Montevrain » : famille « bunq »
    assert.ok(PERSO.releves.comptes.map(nomCompte).includes(c) || (n && n.raison.length > 20), `${c} ni repris ni listé « non repris » avec sa raison`);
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

test('PayPal : sans relevé après le 15/01/N+1 = « relevé PayPal à fournir », jamais vert ; avant = « à venir », pas demandé', async () => {
  const r = await etatPaypal(2026, { lister: async () => [], lire: async () => '', aujourdhui: APRES });
  assert.equal(r.etat, 'à fournir');
  assert.equal(r.du, true);
  assert.match(r.alerte, /relevé PayPal à fournir/);
  const autre = await etatPaypal(2026, { lister: async () => [{ nom: '2024 - PayPal relevé.pdf', dossier: 'x' }], lire: async () => '01/02/2024 Achat -12,00', aujourdhui: APRES });
  assert.equal(autre.etat, 'à fournir');
  const tot = await etatPaypal(2026, { lister: async () => [], lire: async () => '', aujourdhui: '2027-01-14' });
  assert.equal(tot.etat, 'à venir');
  assert.equal(tot.du, false);
  assert.match(tot.texte, /15\/01\/2027/);
});

test('PayPal : OneDrive en panne ou relevé illisible = « non vérifié », jamais « lu »', async () => {
  const panne = await etatPaypal(2026, { lister: async () => { throw new Error('OneDrive a répondu 500'); }, lire: async () => '', aujourdhui: APRES });
  assert.equal(panne.etat, 'non vérifié');
  assert.match(panne.erreur, /500/);
  const vide = await etatPaypal(2026, { lister: lister1, lire: async () => 'Franck Chelli rien de lisible', aujourdhui: APRES });
  assert.equal(vide.etat, 'non vérifié');
  const casse = await etatPaypal(2026, { lister: lister1, lire: async () => { throw new Error('PDF scanné sans texte'); }, aujourdhui: APRES });
  assert.equal(casse.etat, 'non vérifié');
});

test('PayPal : le relevé doit être celui de Franck (son nom ou son adresse), jamais celui d’une société', async () => {
  const anonyme = await etatPaypal(2026, { lister: lister1, lire: async () => DOUZE.replace('Franck Chelli', 'Titulaire inconnu'), aujourdhui: APRES });
  assert.notEqual(anonyme.etat, 'lu');
  assert.match(anonyme.erreur, /titulaire/);
  const fci = await etatPaypal(2026, { lister: lister1, lire: async () => DOUZE.replace('Franck Chelli', 'Franck Chelli — FCI SAS'), aujourdhui: APRES });
  assert.notEqual(fci.etat, 'lu');
  assert.match(fci.erreur, /société/);
  const mail = await etatPaypal(2026, { lister: lister1, lire: async () => DOUZE.replace('Franck Chelli', ADRESSE_PERSO), aujourdhui: APRES });
  assert.equal(mail.etat, 'lu');
});

test('PayPal : « lu » exige les 12 mois couverts ; sinon « relevé partiel, mois manquants »', async () => {
  const r = await etatPaypal(2026, { lister: lister1, lire: async () => DOUZE, aujourdhui: APRES });
  assert.equal(r.etat, 'lu');
  assert.equal(r.operations, 12);
  assert.equal(r.debits, 6);
  assert.equal(r.releve, 'P/Relevé PayPal 2026.csv');
  const nov = await etatPaypal(2026, { lister: lister1, lire: async () => ENTETE + op(11, '-23,00') + '\n' + op(12, '12,00'), aujourdhui: APRES });
  assert.equal(nov.etat, 'partiel');
  assert.match(nov.alerte, /relevé partiel, mois manquants : janvier, février, .*octobre/);
  // période écrite sur le relevé : du 01/01/2026 au 31/12/2026 = 12 mois couverts, même sans opération chaque mois
  const periode = await etatPaypal(2026, { lister: lister1, lire: async () => ENTETE + 'Période : 01/01/2026 - 31/12/2026\n' + op(11, '-23,00'), aujourdhui: APRES });
  assert.equal(periode.etat, 'lu');
});

test('PayPal : résultat partagé (feuille, plan B, saisie) ; une panne n’est pas gardée', async () => {
  let n = 0;
  const calc = async () => { n++; return { etat: 'à fournir', alerte: 'x' }; };
  await paypalPartage(1999, calc); await paypalPartage(1999, calc);
  assert.equal(n, 1);
  let m = 0;
  const panne = async () => { m++; return { etat: 'non vérifié', erreur: 'OneDrive 500' }; };
  await paypalPartage(1998, panne); await paypalPartage(1998, panne);
  assert.equal(m, 2);
});

test('etat (etat_gestion perso) : PayPal et comptes non repris dans banque ; PayPal à fournir = bloquant après le 15/01/N+1 seulement', async () => {
  // relecture V3 : débits propres et relevés lus partout : PayPal « à fournir » est la SEULE cause du blocage
  const une = { lignes: [pointage.lignes[0]], entrees: COUVRE };
  const sans = await debitsSociete('t', perso, 2026, new Map(), {}, async () => une, { paypal: async () => ({ etat: 'à fournir', alerte: 'relevé PayPal à fournir (dossier PayPal)' }), aujourdhui: APRES });
  assert.equal(sans.juge.paypal.etat, 'à fournir');
  assert.deepEqual(sans.juge.nonRepris.map((x) => x.compte), ['LCL', 'bunq']);
  assert.deepEqual([sans.juge.etat, sans.juge.bloquantDebits], ['ok', false], 'débits et relevés : rien à redire');
  assert.equal(sans.juge.bloquant, true, 'PayPal à fournir bloque à lui seul');
  const tot = await debitsSociete('t', perso, 2026, new Map(), {}, async () => une, { paypal: async () => ({ etat: 'à venir', du: false, texte: 'à demander' }), aujourdhui: AVANT });
  assert.equal(tot.juge.bloquant, false, 'avant le 15/01/N+1 : jamais bloquant (Ligne d’arrivée, bilan de nuit)');
  const ok = await debitsSociete('t', perso, 2026, new Map(), {}, async () => une, { paypal: async () => PAYPAL_LU, aujourdhui: APRES });
  assert.equal(ok.juge.paypal.etat, 'lu');
  assert.equal(ok.juge.bloquant, false);
  const js = fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8');
  assert.match(js, /paypal\.du/, 'la Ligne d’arrivée ne demande PayPal que s’il est dû');
});

testVraisPerso('années déposées ou closes (2024, 2025) : pas de ligne banque rouge, la feuille reste signable', async () => {
  for (const an of [2024, 2025]) assert.ok(banqueExemptee(an), `${an} exemptée`);
  assert.match(banqueExemptee(2025), /03\/06\/2026/);
  assert.equal(banqueExemptee(2026, CFG2026), null);
  const bloquante = await debitsSociete('t', perso, 2025, new Map(), {}, async () => pointage, { paypal: async () => ({ etat: 'à fournir', alerte: 'relevé PayPal à fournir' }), aujourdhui: APRES });
  const nue = await feuillePerso(2025), avec = await feuillePerso(2025, bloquante);
  for (const f of [nue, avec]) {
    assert.equal(f.banque.bloquant, false);
    assert.equal(f.banque.exemptee, true);
    assert.ok(!f.raisons.some((x) => /banque perso/.test(x)), f.raisons.join(' ; '));
  }
  assert.equal(avec.signable, (await feuillePerso(2025)).signable);
});

test('feuille de contrôle perso d’une année suivie : ligne banque (débits jugés, à justifier > 45 jours, bloquant)', async () => {
  const banque = await debitsSociete('t', perso, 2026, new Map(), {}, async () => pointage, { paypal: async () => PAYPAL_LU, aujourdhui: APRES });
  const l = ligneBanquePerso(banque);
  assert.equal(l.bloquant, true);
  assert.match(l.texte, /1 débit perso jugé ;/); // Leroy Merlin à justifier reste jugé côté LMNP, mais son retard compte ici
  assert.match(l.texte, /1 « à justifier » de plus de 45 jours/);
  assert.match(l.texte, /PayPal : relevé lu/);
  assert.match(l.texte, /non repris : LCL .*bunq/);
  const f = await feuillePerso(2026, banque, CFG2026);
  assert.equal(f.banque.bloquant, true);
  assert.equal(f.signable, false);
  assert.ok(f.raisons.some((x) => /banque perso/.test(x)));
  const propre = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [pointage.lignes[0]], entrees: COUVRE }), { paypal: async () => PAYPAL_LU, aujourdhui: APRES });
  assert.equal(ligneBanquePerso(propre).bloquant, false);
  assert.ok(!(await feuillePerso(2026, propre, CFG2026)).raisons.some((x) => /banque perso/.test(x)));
});

test('feuille perso d’une année suivie sans banque lue, ou PayPal non fourni : jamais vert', async () => {
  const f = await feuillePerso(2026, null, CFG2026);
  assert.equal(f.banque.bloquant, true);
  assert.match(f.banque.texte, /non vérifiée/);
  const l = ligneBanquePerso({ juge: null, erreurs: ['débits perso non jugés : pointage LMNP 2026 non lu (OneDrive a répondu 500)'] });
  assert.equal(l.bloquant, true);
  assert.match(l.texte, /non vérifiée/);
  const sansPaypal = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [pointage.lignes[0]] }), { paypal: async () => ({ etat: 'à fournir', alerte: 'relevé PayPal à fournir' }), aujourdhui: APRES });
  const lp = ligneBanquePerso(sansPaypal);
  assert.equal(lp.bloquant, true);
  assert.match(lp.texte, /relevé PayPal à fournir/);
  const tot = await debitsSociete('t', perso, 2026, new Map(), {}, async () => ({ lignes: [pointage.lignes[0]] }), { paypal: async () => ({ etat: 'à venir', du: false, texte: 'relevé PayPal 2026 à demander à partir du 15/01/2027' }), aujourdhui: AVANT });
  assert.equal(ligneBanquePerso(tot).bloquant, true, 'feuille : PayPal pas encore lu = pas vert');
});

test('écran : la feuille perso affiche la ligne banque, PayPal et les comptes non repris', () => {
  const js = fs.readFileSync(new URL('../public/feuille.js', import.meta.url), 'utf8');
  assert.match(js, /f\.banque/);
  assert.match(js, /non repris/);
  assert.match(js, /b\.bloquant \? '✖' : 'ℹ'/); // jamais de coche verte, année exemptée ou non (lot ecrans-bandeau)
});

test('V3 (4e relecture) : les comptes écrits en objet sont acceptés (perso { compte, ouvert }, LMNP { dossier, compte, ouvert })', () => {
  assert.deepEqual([{ compte: 'N26', ouvert: '2026-04-02' }, ['bunq', 'bunq'], { dossier: 'bunq', compte: 'bunq Montevrain', ouvert: '2026-05' }, 'BRED'].map(nomCompte), ['N26', 'bunq', 'bunq Montevrain', 'BRED']);
  for (const c of LMNP.comptesPointes.map(nomCompte)) assert.equal(typeof c, 'string');
});
