// COL17 (06/12/2026, DC10) : moyen de paiement d'aujourd'hui de chaque abonnement, société qui doit payer, et ligne
// « RIB à changer » dans la liste de Franck (H4) pour un abonnement FCI payé hors moyen FCI. Règles : api/_moyen_paiement.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { moyensDePaiement, ribAChanger, synchroRib, tacheRib, ribNuit, moyenDe, marchandDe, estPaiement, societeDe, moyensPourEtat } from '../api/_moyen_paiement.js';
import { lireReleveCA } from '../api/_releves.js';
import { lireCsvPaypal, depensesPaypal, jugerPaypal } from '../api/_paypal.js';
import { classerDemande } from '../api/_bilan_nuit.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
const testD = testDonnees('2026-12-05 - Releve PayPal activite (2026-01-03 au 2026-12-01).csv', 'releves-fci-2026/');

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

test('une seule ligne par marchand, même payé par plusieurs moyens ; décision « perso » contre le catalogue FCI : à trancher, aucune ligne', () => {
  const l = [...CLAUDE_TR, d('N26', '2026-11-14', 108, 'CB ANTHROPIC* CLAUDE.AI')];
  assert.deepEqual(ribAChanger(moyensDePaiement({ lignes: l })).map((r) => r.moyen), ['carte N26']);
  const perso = [...l.slice(0, 3), { ...l[3], statut: 'décidé', raison: 'perso' }];
  const t = moyensDePaiement({ lignes: perso });
  assert.equal(t[0].doit_payer, 'à trancher');
  assert.match(t[0].pourquoi, /contradiction : décision « perso »/);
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
  assert.equal(par.Bolt.par_defaut, true, 'Bolt/Uber : FCI par défaut');
  assert.equal(par.Bolt.moyen, 'carte Société Générale');
  assert.equal(par.Github.doit_payer, 'FCI');
  assert.equal(par.Sfr.doit_payer, 'FCI');
  assert.equal(par.Sfr.moyen, 'prélèvement FCI');
  assert.equal(par.Edf.doit_payer, 'LMNP');
  assert.equal(par.Netflix.doit_payer, 'perso');
  assert.deepEqual(ribAChanger(t).map((r) => r.marchand), ['Github'], 'destination par défaut : pas de « RIB à changer » (note de frais, COL16)');
});

test('pas des abonnements : virements, retraits, prêts, frais, prélèvement PayPal ; un seul mois = pas récurrent (sauf annuel connu)', () => {
  assert.equal(estPaiement(d('BRED', '2026-10-01', 500, 'VIR SEPA VERS CHELLI FRANCK')), false);
  assert.equal(estPaiement(d('FCI', '2026-10-04', 630.88, 'Ech Prêt 00002241765 04/10/26 Capital')), false);
  assert.equal(estPaiement(d('Crédit Agricole', '2026-10-06', 23.6, 'PRLV SEPA PAYPAL EUROPE S.A.R.L. ET CIE S.C.A')), false);
  assert.equal(estPaiement(d('FCI', '2026-10-03', 35, 'Cotis Offre Compte à composer Pro')), false);
  assert.equal(marchandDe(d('FCI', '2026-10-05', 944, "Prlv URSSAF D'ile De France")).nom, 'Urssaf', 'URSSAF Île-de-France n’est pas le Navigo');
  assert.deepEqual(moyensDePaiement({ lignes: [d('N26', '2026-10-02', 40, 'CB ZORGLUB')] }), []);
  const ovh = moyensDePaiement({ lignes: [d('BRED', '2026-12-01', 7.19, 'CB OVH 01/12')] });
  assert.equal(ovh[0].frequence, 'annuel');
  assert.equal(ovh[0].doit_payer, 'FCI');
});

test('règle « personnel » du pointage (« ovh sas ») contre le catalogue FCI (« Nom de domaine OVH ») : à trancher, aucune tâche', () => {
  const t = moyensDePaiement({ lignes: [d('BRED', '2026-12-01', 7.19, 'CB OVH SAS 01/12', { statut: 'sans facture', raison: 'personnel' })] });
  assert.equal(t[0].marchand, 'Nom de domaine OVH');
  assert.equal(t[0].doit_payer, 'à trancher');
  assert.match(t[0].pourquoi, /règle du pointage « personnel » contre l'abonnement de FCI « Nom de domaine OVH »/);
  assert.deepEqual(ribAChanger(t), []);
  // la décision de Franck « fci: … » tranche
  const f = moyensDePaiement({ lignes: [d('BRED', '2026-12-01', 7.19, 'CB OVH SAS 01/12', { statut: 'décidé', raison: 'fci: nom de domaine' })] });
  assert.equal(f[0].doit_payer, 'FCI');
  assert.equal(ribAChanger(f).length, 1);
});

test('dépenses PayPal classées FCI par le robot des dépenses : lues même sans export PayPal', () => {
  const dep = [{ cle: 'PayPal|2026-10-28|23,00', compte: 'PayPal', date: '2026-10-28', montant: 23, libelle: 'GitHub, Inc.', societe: 'FCI', paye: 'perso', statut: 'à justifier', raison: 'décidé par toi', via: 'Crédit Agricole|2026-10-30|23,00' },
    { cle: 'PayPal|2026-11-28|23,00', compte: 'PayPal', date: '2026-11-28', montant: 23, libelle: 'GitHub, Inc.', societe: 'FCI', paye: 'perso', statut: 'à justifier', raison: 'décidé par toi' }];
  const t = moyensDePaiement({ depenses: dep });
  assert.deepEqual([t[0].marchand, t[0].doit_payer, t[0].moyen], ['Github', 'FCI', 'PayPal']);
  assert.equal(ribAChanger(t).length, 1);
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
  assert.equal(tacheRib({ ...rib[0], cle: 'a:b', texte: 'x'.repeat(200) }).source_id, 'rib:a%3Ab:2026-10-14', 'marchand encodé');
  assert.equal(tacheRib({ ...rib[0], texte: 'x'.repeat(200) }).titre.length, 120, 'titre coupé à 120 comme le cœur');
  assert.equal(classerDemande({ texte: `${t.titre} ${t.detail}` }).classe, 'H4');
  let s = synchroRib(rib, []);
  assert.equal(s.creer.length, 1);
  const ouverte = { id: 7, statut: 'ouverte', source: 'garde', source_id: t.source_id, titre: t.titre };
  s = synchroRib(rib, [ouverte, { id: 8, statut: 'ouverte', source: 'garde', source_id: 'papiers:2026-12-06', titre: 'x' }]);
  assert.deepEqual([s.creer.length, s.fermer.length, s.maj.length], [0, 0, 1], 'déjà dans la liste : pas de 2e ligne (détail remis à jour)');
  assert.equal(synchroRib(rib, [{ ...ouverte, detail: t.detail }]).maj.length, 0);
  assert.deepEqual(synchroRib([], [ouverte]).fermer.map((x) => x.id), [7], 'payé par FCI : la ligne disparaît');
  assert.deepEqual(synchroRib([], [ouverte], { fermer: false }).fermer, [], 'source en panne : jamais de fausse disparition');
  const autre = ribAChanger(moyensDePaiement({ lignes: [...CLAUDE_TR, d('N26', '2026-11-14', 108, 'CB ANTHROPIC')] }));
  s = synchroRib(autre, [ouverte]);
  assert.deepEqual([s.fermer.map((x) => x.id), s.creer.map((x) => x.titre)], [[7], ['RIB à changer : Abonnement Claude (Anthropic) payé par carte N26']], 'autre moyen : la ligne est remplacée, jamais doublée');
});

// faux cœur au comportement du vrai (api/_coeur/index.js › creerTache) : titre coupé à 120, même source_id = refusé (même faite)
function faux() {
  const taches = [];
  let id = 0;
  return { taches, coeur: {
    base: { lire: async () => taches.filter((x) => x.statut === 'ouverte'), modifier: async (_t, i, champs) => Object.assign(taches.find((x) => x.id === i), champs) },
    creerTache: async (x) => {
      const deja = taches.find((t) => t.source_id === x.source_id);
      if (deja) return { action: 'maj', tache: deja, raison: 'meme_source' };
      const t = { ...x, titre: String(x.titre).slice(0, 120), id: ++id, version: 1, statut: 'ouverte' }; taches.push(t); return { action: 'cree', tache: t };
    },
    terminerTache: async (i) => { const t = taches.find((x) => x.id === i); t.statut = 'faite'; return { tache: t }; }
  } };
}

test('robot de nuit (vrai comportement du cœur) : tâche créée, détail mis à jour, fermée au premier débit FCI, recréée si FCI ne paie plus', async () => {
  const { taches, coeur } = faux(), ecrit = {};
  const ecrire = async (k, v) => { ecrit[k] = v; };
  const lirePaypal = async () => ({ lignes: [] });
  let lignes = CLAUDE_TR;
  const lirePointage = async (a) => (a === 2026 ? { lignes } : null);
  let r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.rib, r.creees, r.fermees], [1, 1, 0]);
  assert.deepEqual(r.manques, ['pointage 2025 pas encore déposé (robot lmnp-pointage)']);
  assert.equal(r.ok, true, 'pointage pas encore déposé : un manque, pas une panne');
  assert.equal(ecrit['moyens-paiement'].table[0].moyen, 'carte Trade Republic');
  r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.creees, r.fermees, r.majs], [0, 0, 0], 'nuit suivante : pas de doublon');
  lignes = [...CLAUDE_TR, d('Trade Republic', '2026-11-14', 110, 'Anthropic')];
  r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.creees, r.fermees, r.majs], [0, 0, 1], 'nouveau paiement, même moyen : même ligne, détail à jour');
  assert.match(taches[0].detail, /14\/11\/2026 : 110,00 €/);
  lignes = [...lignes, d('FCI', '2026-12-14', 110, 'Carte X4321 14/12 ANTHROPIC')];
  r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.rib, r.creees, r.fermees], [0, 0, 1]);
  assert.equal(taches.filter((x) => x.statut === 'ouverte').length, 0);
  // la carte perso revient : nouvelle ligne (nouveau source_id, jamais refusée par le cœur)
  lignes = [...lignes, d('N26', '2027-01-14', 110, 'CB ANTHROPIC')];
  r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire, coeur });
  assert.deepEqual([r.rib, r.creees], [1, 1]);
  assert.equal(taches.filter((x) => x.statut === 'ouverte')[0].source_id, 'rib:fci-claude:2027-01-14');
});

test('robot de nuit : vraie panne = aucune fermeture ; export PayPal ou pointage « à venir » = fermetures permises', async () => {
  const { taches, coeur } = faux();
  taches.push({ id: 99, version: 1, statut: 'ouverte', source: 'garde', source_id: 'rib:fci-claude:2026-10-14', titre: 'RIB à changer : Abonnement Claude (Anthropic) payé par carte Trade Republic' });
  const ecrire = async () => {};
  let r = await ribNuit({ an: 2026, lirePointage: async () => { throw new Error('OneDrive 500'); }, lirePaypal: async () => ({ lignes: [] }), ecrire, coeur });
  assert.equal(r.fermees, 0);
  assert.match(r.erreurs.join(), /pointage 2026 non lu/);
  assert.equal(r.ok, false, '07/12 (relecture) : panne = ok: false, robot rouge'); assert.match(r.erreur, /pointage 2026 non lu/);
  r = await ribNuit({ an: 2026, lirePointage: async (a) => (a === 2026 ? { lignes: [] } : null), lirePaypal: async () => ({ lignes: [], erreur: 'relevé PayPal non vérifié : OneDrive 503' }), ecrire, coeur });
  assert.equal(r.fermees, 0, 'PayPal en panne : rien fermé');
  r = await ribNuit({ an: 2026, lirePointage: async (a) => (a === 2026 ? { lignes: [] } : null), lirePaypal: async () => ({ lignes: [], erreur: 'PayPal non jugé (à venir)' }), ecrire, coeur });
  assert.deepEqual([r.erreurs, r.fermees], [[], 1], 'PayPal à venir : pas une panne');
  assert.equal(r.ok, true);
  // cœur inactif : aucune tâche possible = ok: false (jamais vert sans avoir rien créé ni fermé)
  const sans = await ribNuit({ an: 2026, lirePointage: async (a) => (a === 2026 ? { lignes: CLAUDE_TR } : null), lirePaypal: async () => ({ lignes: [] }), ecrire, coeur: null });
  assert.equal(sans.ok, false); assert.match(sans.erreur, /cœur inactif/);
  // 2e relecture du 07/12 : écriture de l'état en échec = dite dans erreurs, ok: false (avant : avalée)
  const ecr = await ribNuit({ an: 2026, lirePointage: async (a) => (a === 2026 ? { lignes: [] } : null), lirePaypal: async () => ({ lignes: [] }), ecrire: async () => { throw new Error('base 503'); }, coeur });
  assert.equal(ecr.ok, false); assert.match(ecr.erreurs.join(), /non écrit : base 503/); assert.match(ecr.erreur, /base 503/);
  const y = (await import('node:fs')).readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8');
  const i = y.indexOf('quoi=rib'), etape = y.slice(y.lastIndexOf('- name:', i), y.indexOf('- name:', i));
  assert.match(etape, /\[ "\$\(echo "\$R" \| jq -r \.ok 2>\/dev\/null\)" = "true" \] \|\| \{[^}]*exit 1; \}/, 'robot rouge si ok n’est pas true');
  assert.match(etape, /\.erreur \/\/ \.message/, 'erreur affichée');
});

test('robot de nuit : pointage passé à PayPal (pas relu), lectures en parallèle, durée sur les données de test', async () => {
  const lus = [], vus = [];
  const P = { 2025: { lignes: [] }, 2026: { lignes: CLAUDE_TR } };
  const lirePointage = async (a) => { lus.push(a); await new Promise((ok) => setTimeout(ok, 150)); return P[a]; };
  const lirePaypal = async (a, p) => { vus.push([a, p === P[a]]); await new Promise((ok) => setTimeout(ok, 150)); return { lignes: [] }; };
  const t0 = Date.now();
  const r = await ribNuit({ an: 2026, lirePointage, lirePaypal, ecrire: async () => {}, coeur: faux().coeur });
  assert.ok(Date.now() - t0 < 450, `2 × 2 lectures de 150 ms (600 ms en série) en parallèle : ${Date.now() - t0} ms`);
  assert.deepEqual(lus.sort(), [2025, 2026]);
  assert.deepEqual(vus.sort(), [[2025, true], [2026, true]], 'PayPal jugé avec le pointage déjà lu');
  assert.equal(typeof r.ms, 'number');
});

test('etat_gestion : moyens_paiement filtré par société', async () => {
  const table = moyensDePaiement({ lignes: [...CLAUDE_TR, d('FCI', '2026-09-24', 40.9, 'Prlv SFR'), d('FCI', '2026-10-24', 40.9, 'Prlv SFR'),
    d('N26', '2026-09-02', 13.49, 'NETFLIX.COM', { statut: 'sans facture', raison: 'perso probable (compte mixte)' }), d('N26', '2026-10-02', 13.49, 'NETFLIX.COM', { statut: 'sans facture', raison: 'perso probable (compte mixte)' })] });
  const lire = async () => ({ table, rib_a_changer: ribAChanger(table), _maj: 'x' });
  const fci = await moyensPourEtat({ lire, societe: 'fci' }), perso = await moyensPourEtat({ lire, societe: 'perso' }), ch = await moyensPourEtat({ lire, societe: 'chelsy' });
  assert.deepEqual(fci.table.map((r) => r.marchand), ['Abonnement Claude (Anthropic)', 'Sfr']);
  assert.equal(fci.rib_a_changer.length, 1);
  assert.deepEqual([perso.table.map((r) => r.marchand), perso.rib_a_changer], [['Netflix'], []]);
  assert.deepEqual(ch.table, []);
  assert.ok(!('_maj' in fci) && !fci.calcule);
});

testD('données réelles (tests/donnees : relevés FCI 2026 et PayPal perso) : liste « RIB à changer »', () => {
  const lignes = [];
  const dos = 'releves-fci-2026/';
  for (const f of nomsDonnees(dos).filter((n) => /^2026-\d\d\.txt$/.test(n))) {
    const x = lireReleveCA(donnee(dos + f, 'utf8'), { an: 2026 });
    lignes.push(...x.operations.filter((o) => o.sens === 'debit').map((o) => ({ ...o, compte: 'FCI', cle: `FCI|${o.date}|${o.montant}`, statut: 'sans facture', raison: 'compte d’une société (hors LMNP)' })));
  }
  const csv = donnee('2026-12-05 - Releve PayPal activite (2026-01-03 au 2026-12-01).csv', 'utf8');
  const pp = jugerPaypal(depensesPaypal(lireCsvPaypal(csv), 2026).depenses, { pointage: { lignes: [] }, maintenant: Date.parse('2026-12-06T12:00:00Z') });
  const t = moyensDePaiement({ lignes, paypal: pp.lignes });
  assert.ok(t.filter((r) => r.moyen === 'prélèvement FCI').every((r) => r.doit_payer === 'FCI'), 'payé par FCI = FCI');
  assert.ok(t.some((r) => r.marchand === 'Urssaf' && r.frequence === 'mensuel'));
  assert.deepEqual(ribAChanger(t).map((r) => r.texte), ['RIB à changer : Abonnement ChatGPT (OpenAI) payé par PayPal', 'RIB à changer : Nom de domaine OVH payé par PayPal']);
});
