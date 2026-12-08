// Point 3 (07/12/2026) : chaque débit a son papier ou une décision de la personne. Plus de « perso probable » écrit dans le
// code : décision une fois par marchand, règle « sans facture » validée une fois, ligne mal lue = question, papier annuel
// « attendu le … ». Dernier test : la même appli avec les réglages d'une AUTRE personne et des relevés inventés de 2027
// (rien de Franck en dur dans le code).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { regleMixte, reclasserParSociete, cleMarchand, ligneMalLue, cleDecisionRegle, fusionnerReglesAnterieures, aDeciderDuPointage, dateDecision, raisonMarchand } from '../api/_marchands.js';
import { appliquerDecisions, vueMarchands, reappliquerDecisions } from '../api/_marchands_op.js';
import { jugerBanque } from '../api/_banque_juge.js';
import { jugerDebitsSociete } from '../api/_banque_societe.js';
import { pointer } from '../robots/pointage.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('marchand lu dans le libellé ; ligne sans libellé lisible = mal lue', () => {
  assert.equal(cleMarchand('CARTE X1234 12/03 MONOPRIX PARIS'), cleMarchand('CARTE X9999 02/05 MONOPRIX PARIS'));
  assert.equal(cleMarchand('RETRAIT DAB 12/03 PARIS'), 'retrait d’espèces');
  assert.ok(ligneMalLue('12,50 / 03'));
  assert.ok(ligneMalLue(''));
  assert.equal(cleMarchand(''), null);
  assert.equal(ligneMalLue('CARTE X1234 MONOPRIX'), false);
  // relecture du 07/12 : une date « 12/03 » n'est pas un séparateur ; un libellé court mais écrit est lisible
  for (const x of ['CB 12/03 AMAZON PAYMENTS', '12/03 CARREFOUR', 'CB H&M 12/03', 'M.S / Mastercard', 'N26 / ATM Withdrawal Fee']) assert.equal(ligneMalLue(x), false, x);
  for (const x of [' / N° ADEME : FR23', '/ *** SOLDE AU 30/09/2026 ***', '   ']) assert.equal(ligneMalLue(x), true, x);
  assert.notEqual(cleMarchand('N26 / ATM Withdrawal Fee'), 'retrait d’espèces', 'des frais ne sont pas un retrait');
});

test('clé de règle : change si le motif change (une règle modifiée redemande sa validation)', () => {
  assert.equal(cleDecisionRegle('frais', [/a/, /b/]), cleDecisionRegle('frais', [/b/, /a/]));
  assert.notEqual(cleDecisionRegle('frais', [/a/]), cleDecisionRegle('frais', [/a|c/]));
});

test('décisions de l’an passé : marchands et règles repris, jamais les débits ; l’année en cours gagne', () => {
  const n1 = { 'marchand|monoprix': 'perso|2026-11-02', 'regle|x|1': 'valide|2026-10-01', 'BRED|2026-03-01|10,00': 'perso' };
  const n = { 'marchand|monoprix': 'perso|2027-01-05' };
  assert.deepEqual(fusionnerReglesAnterieures(n, n1), { 'marchand|monoprix': 'perso|2027-01-05', 'regle|x|1': 'valide|2026-10-01' });
  assert.equal(dateDecision('perso|2027-01-05', 'perso'), '2027-01-05');
  assert.equal(dateDecision('valide|2027-01-05', 'perso'), null);
  assert.equal(dateDecision('perso', 'perso'), null);
});

test('écran : regroupe par marchand, applique « perso » et recompte', () => {
  const p = { an: 2027, lignes: [
    { cle: 'A|2027-01-03|5,00', compte: 'A', date: '2027-01-03', montant: 5, sens: 'debit', libelle: 'CARTE MONOPRIX', statut: 'à justifier', piste: 'à rattacher', marchand: 'monoprix' },
    { cle: 'A|2027-01-09|7,50', compte: 'A', date: '2027-01-09', montant: 7.5, sens: 'debit', libelle: 'CARTE MONOPRIX', statut: 'à justifier', piste: 'à rattacher', marchand: 'monoprix' },
    { cle: 'A|2027-01-10|99,00', compte: 'A', date: '2027-01-10', montant: 99, sens: 'debit', libelle: '99,00 / x', statut: 'à justifier', malLue: true },
    { cle: 'A|2027-01-11|3,00', compte: 'A', date: '2027-01-11', montant: 3, sens: 'debit', libelle: 'FRAIS', statut: 'sans facture', raison: 'frais', regleAValider: 'regle|frais|z' }
  ] };
  const a = aDeciderDuPointage(p);
  assert.deepEqual(a.marchands.map((x) => [x.marchand, x.n, x.total]), [['monoprix', 2, 12.5]]);
  assert.equal(a.malLues.length, 1);
  assert.deepEqual(a.regles.map((x) => [x.cle, x.n]), [['regle|frais|z', 1]]);
  appliquerDecisions(p, ['monoprix'], ['regle|frais|z'], '2027-01-20');
  const l = p.lignes.filter((x) => x.marchand === 'monoprix');
  assert.ok(l.every((x) => x.statut === 'décidé' && x.raison === raisonMarchand('monoprix', '2027-01-20') && !x.piste));
  assert.equal(p.lignes[3].regleAValider, undefined);
  assert.equal(p.lignes[2].statut, 'à justifier', 'une ligne mal lue ne se décide jamais par marchand');
  assert.equal(vueMarchands(p, {}).marchands.length, 0);
});

test('banque : règle à valider bloque ; papier annuel attendu ne bloque pas avant sa date, bloque après', () => {
  const r = jugerBanque([{ cle: 'a', date: '2027-02-01', montant: 3, statut: 'sans facture', raison: 'frais', regleAValider: 'regle|frais|z' }], Date.parse('2027-03-01T12:00:00Z'));
  assert.equal(r.reglesAValider.length, 1);
  assert.equal(r.bloquant, true);
  const l = [{ cle: 'b', date: '2027-01-05', montant: 80, statut: 'à justifier', attenduLe: '2028-04-30' }];
  const avant = jugerBanque(l, Date.parse('2028-04-01T12:00:00Z'));
  assert.equal(avant.enRetard.length, 0);
  assert.equal(avant.attendus.length, 1);
  assert.equal(jugerBanque(l, Date.parse('2028-05-02T12:00:00Z')).enRetard.length, 1);
});

test('société : attestation annuelle « attendue le … » (réglage attenduApres) ; l’année écrite dans le nom gagne', () => {
  const regles = [{ re: 'Prlv Mutuelle Exemple', annuel: 'attestation', attenduApres: 4, lib: 'mutuelle' }];
  const ops = [{ compte: '512000', date: '2027-03-05', libelle: 'Prlv Mutuelle Exemple', montant: 40, sens: 'debit' }];
  const sans = jugerDebitsSociete({ operations: ops, fichiers: [], regles, maintenant: Date.parse('2027-12-01T12:00:00Z') });
  assert.equal(sans.lignes[0].attenduLe, '2028-04-30');
  assert.match(sans.lignes[0].question, /attendu au plus tard le 30\/04\/2028/);
  const avec = jugerDebitsSociete({ operations: ops, fichiers: [{ nom: '2028-03-10 - Mutuelle - Attestation 2027.pdf' }], regles, maintenant: Date.parse('2028-03-20T12:00:00Z') });
  assert.notEqual(avec.lignes[0].attenduLe, '2028-04-30');
  assert.equal(avec.lignes[0].annuel, true);
});

test('pointage : plus de « perso probable », ligne mal lue = question, décision par marchand reprise', () => {
  const ops = [
    { date: '2026-03-02', libelle: 'CARTE X1234 01/03 MONOPRIX PARIS', montant: 12.3, sens: 'debit', compte: 'N26' },
    { date: '2026-03-04', libelle: '29 250,00 / 04', montant: 29250, sens: 'debit', compte: 'Trade Republic' },
    { date: '2026-03-05', libelle: 'AMAZON PAYMENTS / COMMERCE', montant: 18.4, sens: 'debit', compte: 'Société Générale' }
  ];
  const r = pointer(ops, [], { 'marchand|monoprix': 'perso|2026-12-07' });
  assert.ok(!r.some((l) => /probable/.test(l.raison || '')));
  const mal = r.find((l) => l.montant === 29250);
  assert.equal(mal.malLue, true);
  assert.equal(mal.statut, 'à justifier');
  // 08/12 14 h 25 (décision de Franck) : sans facture rangée = « pro, à justifier » par défaut ; perso seulement s'il le dit
  const amz = r.find((l) => l.montant === 18.4);
  assert.equal(amz.statut, 'à justifier');
  assert.equal(amz.piste, 'à rattacher');
  assert.equal(amz.marchand, 'amazon payments');
  const pro = pointer(ops, [], { 'marchand|amazon payments': 'pro|2026-12-08' }).find((l) => l.montant === 18.4);
  assert.equal(pro.statut, 'à justifier');
  assert.equal(pro.piste, 'papier attendu');
  const mono = r.find((l) => l.montant === 12.3);
  assert.equal(mono.marchand, 'monoprix');
  assert.equal(mono.statut, 'décidé');
});

test('autre personne, 2027 : mêmes règles avec SES réglages, rien de Franck dans le code', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qg-autre-'));
  for (const d of ['api', 'robots', 'config']) fs.cpSync(path.join(RACINE, d), path.join(dir, d), { recursive: true });
  fs.copyFileSync(path.join(RACINE, 'package.json'), path.join(dir, 'package.json'));
  fs.symlinkSync(path.join(RACINE, 'node_modules'), path.join(dir, 'node_modules'));
  const c = JSON.parse(fs.readFileSync(path.join(dir, 'config/pointage.json'), 'utf8'));
  // réglages d'une autre personne : ses comptes, ses achats en ligne, une seule règle sans facture, aucun bien de Franck
  Object.assign(c, {
    sansFacture: [[{ re: 'frais tenue de compte' }, 'frais bancaires']], parDefaut: [], fournisseurs: [], biensCompte: [], groupes: [], villes: [],
    sansFactureMixte: undefined, comptesMixtes: { re: '^Boursorama', f: '' }, achatsEnLigne: { re: 'cdiscount' }, comptesAchatsPerso: { re: '^Hello bank', f: '' }, pisteLmnp: { re: 'leroy' }
  });
  fs.writeFileSync(path.join(dir, 'config/pointage.json'), JSON.stringify(c));
  const script = `import { pointer } from './robots/pointage.mjs';
    const ops = [
      { date: '2027-02-03', libelle: 'CB BOULANGERIE DUPONT 02/02', montant: 4.2, sens: 'debit', compte: 'Boursorama' },
      { date: '2027-02-10', libelle: 'CB BOULANGERIE DUPONT 09/02', montant: 6.1, sens: 'debit', compte: 'Boursorama' },
      { date: '2027-02-11', libelle: 'CDISCOUNT PAIEMENT', montant: 59.99, sens: 'debit', compte: 'Hello bank' },
      { date: '2027-02-12', libelle: 'FRAIS TENUE DE COMPTE', montant: 2, sens: 'debit', compte: 'Boursorama' },
      { date: '2027-02-13', libelle: '1 234,00 / 13', montant: 1234, sens: 'debit', compte: 'Boursorama' },
      { date: '2027-02-14', libelle: 'CB LEROY MERLIN', montant: 33, sens: 'debit', compte: 'Boursorama' },
      { date: '2027-02-15', libelle: 'AMAZON EU', montant: 20, sens: 'debit', compte: 'Hello bank' }
    ];
    const d1 = pointer(ops, [], {});
    const m = d1.find((l) => l.montant === 4.2).marchand;
    const d2 = pointer(ops, [], { ['marchand|' + m]: 'perso|2027-03-01', [d1.find((l) => l.montant === 2).regleAValider]: 'valide|2027-03-01' });
    console.log(JSON.stringify({ d1, d2 }));`;
  fs.writeFileSync(path.join(dir, 'essai.mjs'), script);
  const { d1, d2 } = JSON.parse(execFileSync(process.execPath, ['essai.mjs'], { cwd: dir, encoding: 'utf8' }));
  fs.rmSync(dir, { recursive: true, force: true });
  const par = (r, m) => r.find((l) => l.montant === m);
  // 1er passage, aucune décision : tout est à décider, rien n'est deviné
  assert.equal(par(d1, 4.2).piste, 'à rattacher');
  assert.equal(par(d1, 4.2).marchand, par(d1, 6.1).marchand, 'même boulangerie = même marchand');
  assert.equal(par(d1, 59.99).piste, 'à rattacher', 'achat en ligne de SON réglage');
  assert.equal(par(d1, 20).piste, undefined, 'Amazon n’est pas un achat en ligne pour elle : simple « à justifier »');
  assert.equal(par(d1, 20).statut, 'à justifier');
  assert.equal(par(d1, 2).statut, 'sans facture');
  assert.ok(par(d1, 2).regleAValider, 'SA règle sans facture doit être validée une fois');
  assert.equal(par(d1, 1234).malLue, true);
  assert.equal(par(d1, 33).piste, undefined, 'piste LMNP de SON réglage : pas « à rattacher »');
  assert.ok(!d1.some((l) => /probable|franck|chelli/i.test(JSON.stringify(l))));
  // 2e passage : sa décision « perso » sur la boulangerie et sa règle validée sont reprises
  assert.equal(par(d2, 4.2).statut, 'décidé');
  assert.equal(par(d2, 6.1).statut, 'décidé');
  assert.match(par(d2, 6.1).raison, /décidé pour .* le 01\/03\/2027/);
  assert.equal(par(d2, 2).regleAValider, undefined);
  assert.equal(par(d2, 59.99).statut, 'à justifier', 'un autre marchand reste à décider');
});

test('dépôt du robot : décisions par marchand et règles validées réappliquées avec LEUR date', () => {
  const p = { lignes: [
    { cle: 'a', compte: 'A', date: '2027-02-01', montant: 4, sens: 'debit', libelle: 'CB DUPONT', statut: 'à justifier', piste: 'à rattacher', marchand: 'dupont' },
    { cle: 'b', compte: 'A', date: '2027-02-02', montant: 5, sens: 'debit', libelle: 'CB AUTRE', statut: 'à justifier', piste: 'à rattacher', marchand: 'autre' },
    { cle: 'c', compte: 'A', date: '2027-02-03', montant: 6, sens: 'debit', libelle: '', statut: 'à justifier', piste: 'à rattacher' },
    { cle: 'd', compte: 'A', date: '2027-02-04', montant: 2, sens: 'debit', libelle: 'FRAIS', statut: 'sans facture', raison: 'frais', regleAValider: 'regle|frais|z' }
  ] };
  assert.equal(reappliquerDecisions(p, { 'marchand|dupont': 'perso|2027-02-20', 'regle|frais|z': 'valide|2027-02-21', 'marchand|autre': 'perso' }), 2);
  assert.equal(p.lignes[0].raison, raisonMarchand('dupont', '2027-02-20'));
  assert.equal(p.lignes[1].statut, 'à justifier', 'valeur sans date = pas une décision de l’écran');
  assert.equal(p.lignes[3].regleAValider, undefined);
  assert.equal(vueMarchands(p, {}).sansMarchand.length, 1, 'à rattacher sans marchand lisible : montré');
});

test('défaut perso : facture rangée chez une société = plus perso ; « pro » sur l’écran = papier attendu', () => {
  const l = [{ cle: 'k', compte: 'N26', date: '2027-03-01', montant: 30, statut: 'sans facture', raison: 'perso par défaut (compte mixte, aucune facture rangée)', parDefautMixte: true, marchand: 'ovh', regleAValider: 'regle|x|y' }];
  assert.equal(reclasserParSociete(l, [{ cle: 'k', statut: 'justifié', societe: 'FCI', paye: 'perso', justif: 'FCI/2027-03-01 - OVH - 30,00 €.pdf' }]), 1);
  assert.equal(l[0].raison, 'facture rangée chez FCI');
  assert.equal(l[0].parDefautMixte, undefined);
  assert.equal(reclasserParSociete(l, [{ cle: 'k', statut: 'à classer', societe: 'FCI ?', paye: 'perso' }]), 0, 'une question n’est pas une facture');
  const p = { lignes: [{ cle: 'a', compte: 'N26', date: '2027-03-02', montant: 9, sens: 'debit', libelle: 'OVH', statut: 'sans facture', raison: 'perso par défaut', parDefautMixte: true, marchand: 'ovh', regleAValider: 'regle|x|y' }] };
  assert.deepEqual(vueMarchands(p, {}).marchands.map((x) => [x.marchand, x.parDefaut]), [['ovh', true]]);
  appliquerDecisions(p, [], [], '2027-03-05', ['ovh']);
  assert.equal(p.lignes[0].statut, 'à justifier');
  assert.equal(p.lignes[0].piste, 'papier attendu');
  assert.deepEqual(vueMarchands(p, {}).pro, ['ovh']);
});

test('relecture du 08/12 : « pro » ou décidé perso par marchand + facture chez une société = reclassé ; « pro » annulable', () => {
  const l = [
    { cle: 'p', compte: 'N26', date: '2027-03-01', montant: 30, statut: 'à justifier', piste: 'papier attendu', marchand: 'ovh' },
    { cle: 'd', compte: 'N26', date: '2027-03-02', montant: 12, statut: 'décidé', raison: raisonMarchand('ovh', '2027-03-01'), marchand: 'ovh' }
  ];
  const dep = (cle) => ({ cle, statut: 'justifié', societe: 'S1', paye: 'perso', justif: 'S1/facture.pdf' });
  assert.equal(reclasserParSociete(l, [dep('p'), dep('d')]), 2);
  assert.ok(l.every((x) => x.raison === 'facture rangée chez S1' && !x.piste));
  const p = { lignes: [{ cle: 'a', compte: 'N26', date: '2027-03-02', montant: 9, sens: 'debit', libelle: 'OVH', statut: 'à justifier', piste: 'papier attendu', marchand: 'ovh' },
    { cle: 'b', compte: 'N26', date: '2027-03-03', montant: 4, sens: 'debit', libelle: '', statut: 'sans facture', raison: 'perso par défaut', parDefautMixte: true }] };
  assert.equal(vueMarchands(p, {}).sansMarchand.length, 1, 'ligne par défaut sans marchand lisible : montrée');
  appliquerDecisions(p, ['ovh'], [], '2027-03-06');
  assert.equal(p.lignes[0].statut, 'décidé', '« pro » remis en perso');
});

test('réglage sansFactureMixte : absent = pas de défaut perso ; présent = règle à valider dont la clé suit les comptes visés', () => {
  assert.equal(regleMixte({}), null);
  const a = regleMixte({ sansFactureMixte: 'perso par défaut', comptesMixtes: /^A/ }), b = regleMixte({ sansFactureMixte: 'perso par défaut', comptesMixtes: /^B/ });
  assert.equal(a.raison, 'perso par défaut');
  assert.notEqual(a.cle, b.cle);
});
