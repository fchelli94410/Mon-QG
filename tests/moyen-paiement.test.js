// COL17 (06/12/2026, DC10) : moyen de paiement d'aujourd'hui de chaque abonnement, société qui doit payer, et ligne
// « RIB à changer » dans la liste de Franck (H4) pour un abonnement FCI payé hors moyen FCI. Règles : api/_moyen_paiement.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { moyensDePaiement, ribAChanger, synchroRib, tacheRib, ribNuit, moyenDe, marchandDe, estPaiement, societeDe, moyensPourEtat } from '../api/_moyen_paiement.js';
import { lireReleveCA } from '../api/_releves.js';
import { lireCsvPaypal, depensesPaypal, jugerPaypal } from '../api/_paypal.js';
import { classerDemande } from '../api/_bilan_nuit.js';

const d = (compte, date, montant, libelle, x = {}) => ({ cle: `${compte}|${date}|${montant.toFixed(2).replace('.', ',')}`, compte, date, montant, libelle, sens: 'debit', ...x });
const CLAUDE_TR = [d('Trade Republic', '2026-08-14', 108, 'Anthropic'), d('Trade Republic', '2026-09-14', 108, 'Anthropic'), d('Trade Republic', '2026-10-14', 108, 'Anthropic')];

test('critère COL17 : un abonnement FCI payé par la carte Trade Republic apparaît « RIB à changer »', () => {
  const t = moyensDePaiement({ lignes: CLAUDE_TR });
  assert.equal(t.length, 1);
  assert.equal(t[0].marchand, 'Abonnement Claude (Anthropic)');
  assert.equal(t[0].moyen, 'carte Trade Republic');
  assert.equal(t[0].doit_payer, 'FCI');
  assert.equal(t[0].frequence, 'mensuel');
  assert.deepEqual(t[0].dernier, { date: '2026-10-14', montant: 108, libelle: 'Anthropic' });
  assert.deepEqual(ribAChanger(t).map((r) => r.texte), ['RIB à changer : Abonnement Claude (Anthropic) payé par carte Trade Republic']);
});

test('critère COL17 : la ligne disparaît au premier débit sur un compte FCI', () => {
  const t = moyensDePaiement({ lignes: [...CLAUDE_TR, d('FCI', '2026-11-14', 108, 'Carte X4321 14/11 ANTHROPIC CLAUDE.AI')] });
  assert.equal(t[0].moyen, 'carte FCI');
  assert.equal(t[0].moyen_fci, true);
  assert.deepEqual(ribAChanger(t), []);
});

test('une seule ligne par marchand, même payé par plusieurs moyens ; décision de Franck « perso » : plus de ligne', () => {
  const l = [...CLAUDE_TR, d('N26', '2026-11-14', 108, 'CB ANTHROPIC* CLAUDE.AI')];
  assert.deepEqual(ribAChanger(moyensDePaiement({ lignes: l })).map((r) => r.moyen), ['carte N26']);
  const perso = [...l.slice(0, 3), { ...l[3], statut: 'décidé', raison: 'perso' }];
  const t = moyensDePaiement({ lignes: perso });
  assert.equal(t[0].doit_payer, 'perso');
  assert.deepEqual(ribAChanger(t), []);
});

test('société qui doit payer : décision du pointage, défaut Bolt/Uber, robot des dépenses, compte de la société, LMNP, perso', () => {
  assert.equal(societeDe('fci: Abonnement logiciel'), 'FCI');
  assert.equal(societeDe('LMNP Arles'), 'LMNP');
  const bolt = [d('Société Générale', '2026-11-03', 21, 'CARTE X1111 03/11 BOLT.EU/O/2611', { statut: 'décidé', raison: 'fci par défaut : Déplacement VTC (Bolt/Uber) — dis-le si perso', destination: 'fci: Déplacement VTC (Bolt/Uber)', parDefaut: true }),
    d('Société Générale', '2026-12-01', 18, 'CARTE X1111 01/12 BOLT.EU/O/2612', { statut: 'décidé', raison: 'fci par défaut : Déplacement VTC (Bolt/Uber) — dis-le si perso', destination: 'fci: Déplacement VTC (Bolt/Uber)', parDefaut: true })];
  const gh = [d('N26', '2026-09-10', 9.5, 'GITHUB INC'), d('N26', '2026-10-10', 9.5, 'GITHUB INC')];
  const sfr = [d('FCI', '2026-09-24', 40.9, 'Prlv SFR'), d('FCI', '2026-10-24', 40.9, 'Prlv SFR')];
  const edf = [d('LCL', '2026-09-05', 60, 'PRLV SEPA EDF', { statut: 'justifié', justif: 'Le Havre/EDF.pdf' }), d('LCL', '2026-10-05', 60, 'PRLV SEPA EDF', { statut: 'justifié' })];
  const netflix = [d('N26', '2026-09-02', 13.49, 'NETFLIX.COM', { statut: 'sans facture', raison: 'perso probable (compte mixte)' }), d('N26', '2026-10-02', 13.49, 'NETFLIX.COM', { statut: 'sans facture', raison: 'perso probable (compte mixte)' })];
  const t = moyensDePaiement({ lignes: [...bolt, ...gh, ...sfr, ...edf, ...netflix], depenses: [{ cle: gh[1].cle, societe: 'FCI', statut: 'justifié' }] });
  const par = Object.fromEntries(t.map((r) => [r.marchand, r]));
  assert.equal(par.Bolt.doit_payer, 'FCI');
  assert.equal(par.Bolt.moyen, 'carte Société Générale');
  assert.equal(par.Github.doit_payer, 'FCI');
  assert.equal(par.Sfr.doit_payer, 'FCI');
  assert.equal(par.Sfr.moyen, 'prélèvement FCI');
  assert.equal(par.Edf.doit_payer, 'LMNP');
  assert.equal(par.Netflix.doit_payer, 'perso');
  assert.deepEqual(ribAChanger(t).map((r) => r.marchand).sort(), ['Bolt', 'Github']);
});

test('pas des abonnements : virements, retraits, prêts, frais, prélèvement PayPal ; un seul mois = pas récurrent (sauf annuel connu)', () => {
  assert.equal(estPaiement(d('BRED', '2026-10-01', 500, 'VIR SEPA VERS CHELLI FRANCK')), false);
  assert.equal(estPaiement(d('FCI', '2026-10-04', 630.88, 'Ech Prêt 00002241765 04/10/26 Capital')), false);
  assert.equal(estPaiement(d('Crédit Agricole', '2026-10-06', 23.6, 'PRLV SEPA PAYPAL EUROPE S.A.R.L. ET CIE S.C.A')), false);
  assert.equal(estPaiement(d('FCI', '2026-10-03', 35, 'Cotis Offre Compte à composer Pro')), false);
  assert.equal(marchandDe(d('FCI', '2026-10-05', 944, "Prlv URSSAF D'ile De France")).nom, 'Urssaf', 'URSSAF Île-de-France n’est pas le Navigo');
  assert.deepEqual(moyensDePaiement({ lignes: [d('N26', '2026-10-02', 40, 'CB ZORGLUB')] }), []);
  const ovh = moyensDePaiement({ lignes: [d('BRED', '2026-12-01', 7.19, 'CB OVH SAS 01/12')] });
  assert.equal(ovh[0].frequence, 'annuel');
  assert.equal(ovh[0].doit_payer, 'FCI');
});

test('PayPal : le moyen dit quel compte a payé PayPal ; PayPal prélevé sur un compte FCI = moyen FCI', () => {
  assert.deepEqual(moyenDe({ compte: 'PayPal', via: 'Crédit Agricole|2026-01-06|23,60' }), { moyen: 'PayPal (prélevé sur Crédit Agricole)', compte: 'PayPal/Crédit Agricole', fci: false });
  assert.equal(moyenDe({ compte: 'PayPal', via: 'FCI|2026-01-06|23,60' }).fci, true);
  assert.equal(moyenDe({ compte: 'PayPal', financement: { type: 'carte' } }).moyen, 'PayPal (carte)');
});

test('liste de Franck : une tâche par marchand, fermée quand le marchand est payé par FCI ; source en panne : rien fermé', () => {
  const rib = ribAChanger(moyensDePaiement({ lignes: CLAUDE_TR }));
  const t = tacheRib(rib[0]);
  assert.equal(t.source_id, 'rib:fci-claude:2026-10-14');
  assert.equal(classerDemande({ texte: `${t.titre} ${t.detail}` }).classe, 'H4');
  let s = synchroRib(rib, []);
  assert.equal(s.creer.length, 1);
  const ouverte = { id: 7, statut: 'ouverte', source: 'garde', source_id: t.source_id, titre: t.titre };
  s = synchroRib(rib, [ouverte, { id: 8, statut: 'ouverte', source: 'garde', source_id: 'papiers:2026-12-06', titre: 'x' }]);
  assert.deepEqual([s.creer.length, s.fermer.length], [0, 0], 'déjà dans la liste : pas de 2e ligne');
  assert.deepEqual(synchroRib([], [ouverte]).fermer.map((x) => x.id), [7], 'payé par FCI : la ligne disparaît');
  assert.deepEqual(synchroRib([], [ouverte], { fermer: false }).fermer, [], 'source en panne : jamais de fausse disparition');
  const autre = ribAChanger(moyensDePaiement({ lignes: [...CLAUDE_TR, d('N26', '2026-11-14', 108, 'CB ANTHROPIC')] }));
  s = synchroRib(autre, [ouverte]);
  assert.deepEqual([s.fermer.map((x) => x.id), s.creer.map((x) => x.titre)], [[7], ['RIB à changer : Abonnement Claude (Anthropic) payé par carte N26']], 'autre moyen : la ligne est remplacée, jamais doublée');
});

test('robot de nuit : table gardée, tâche créée puis fermée au premier débit FCI', async () => {
  const taches = [], ecrit = {};
  let id = 0;
  const coeur = {
    base: { lire: async () => taches.filter((x) => x.statut === 'ouverte') },
    creerTache: async (x) => { const t = { ...x, id: ++id, statut: 'ouverte' }; taches.push(t); return { action: 'cree', tache: t }; },
    terminerTache: async (i) => { const t = taches.find((x) => x.id === i); t.statut = 'faite'; return { tache: t }; }
  };
  const ecrire = async (k, v) => { ecrit[k] = v; };
  const lirePaypal = async () => ({ lignes: [] });
  let lignes = CLAUDE_TR;
  const lirePointage = async (a) => (a === 2026 ? { lignes } : null);
  let r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.rib, r.creees, r.fermees], [1, 1, 0]);
  assert.equal(ecrit['moyens-paiement'].table[0].moyen, 'carte Trade Republic');
  r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.creees, r.fermees], [0, 0], 'nuit suivante : pas de doublon');
  lignes = [...CLAUDE_TR, d('FCI', '2026-11-14', 108, 'Carte X4321 14/11 ANTHROPIC')];
  r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.rib, r.creees, r.fermees], [0, 0, 1]);
  assert.equal(taches.filter((x) => x.statut === 'ouverte').length, 0);
  // pointage illisible : aucune fermeture
  taches.push({ id: 99, statut: 'ouverte', source: 'garde', source_id: 'rib:fci-claude:2026-10-14', titre: 'RIB à changer : Abonnement Claude (Anthropic) payé par carte Trade Republic' });
  r = await ribNuit({ an: 2026, lirePointage: async () => { throw new Error('OneDrive 500'); }, lirePaypal, ecrire, coeur });
  assert.equal(r.fermees, 0);
  assert.match(r.erreurs.join(), /pointage 2026 non lu/);
  // etat_gestion : la table gardée est rendue telle quelle
  const e = await moyensPourEtat({ lire: async () => ({ ...ecrit['moyens-paiement'], _maj: 'x' }) });
  assert.ok(Array.isArray(e.table) && Array.isArray(e.rib_a_changer) && !e.calcule && !('_maj' in e));
});

test('données réelles (tests/donnees : relevés FCI 2026 et PayPal perso) : liste « RIB à changer »', () => {
  const lignes = [];
  const dos = new URL('./donnees/releves-fci-2026/', import.meta.url);
  for (const f of fs.readdirSync(dos).filter((n) => /^2026-\d\d\.txt$/.test(n))) {
    const x = lireReleveCA(fs.readFileSync(new URL(f, dos), 'utf8'), { an: 2026 });
    lignes.push(...x.operations.filter((o) => o.sens === 'debit').map((o) => ({ ...o, compte: 'FCI', cle: `FCI|${o.date}|${o.montant}`, statut: 'sans facture', raison: 'compte d’une société (hors LMNP)' })));
  }
  const csv = fs.readFileSync(new URL('./donnees/2026-12-05 - Releve PayPal activite (2026-01-03 au 2026-12-01).csv', import.meta.url), 'utf8');
  const pp = jugerPaypal(depensesPaypal(lireCsvPaypal(csv), 2026).depenses, { pointage: { lignes: [] }, maintenant: Date.parse('2026-12-06T12:00:00Z') });
  const t = moyensDePaiement({ lignes, paypal: pp.lignes });
  assert.ok(t.filter((r) => r.moyen === 'prélèvement FCI').every((r) => r.doit_payer === 'FCI'), 'payé par FCI = FCI');
  assert.ok(t.some((r) => r.marchand === 'Urssaf' && r.frequence === 'mensuel'));
  assert.deepEqual(ribAChanger(t).map((r) => r.texte), ['RIB à changer : Abonnement ChatGPT (OpenAI) payé par PayPal', 'RIB à changer : Nom de domaine OVH payé par PayPal']);
});
