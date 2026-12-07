// DC24 (07/12/2026, audit des sources) : chaque donnée dont une exigence a besoin vient d'une source écrite ; sans elle, l'outil dit
// « à fournir » ou « à confirmer », jamais un chiffre ou un « sans objet » deviné. L5, T12, L13 (autres revenus), S5, S6, S7.
import test from 'node:test';
import assert from 'node:assert/strict';
import { datesMiseEnLocationDe, datesMiseEnLocation, registreDe } from '../api/_registre39c.js';
import { etat39C } from '../api/_lmnp_calculs.js';
import { applicabiliteRecalculee, donneesAgendaFEC, SEUIL_DAS2 } from '../api/_agenda_societes.js';
import { echeances } from '../api/_calendrier.js';
import { autresRevenusActivite } from '../api/_controles_compta.js';
import { CALENDRIER, LMNP } from '../api/_config.js';

// ---------- L5 ----------
test('L5 : date de mise en location lue dans cumulOuverture.parBien[].debutAmortissement, avec sa source, pour les 5 biens', async () => {
  const d = await datesMiseEnLocation();
  assert.deepEqual(Object.keys(d).sort(), ['Arles', 'Courbevoie', 'Le Havre', 'Montévrain', 'Saint-Maurice']);
  assert.equal(d.Arles, '2019-02-05');
  const r = datesMiseEnLocationDe(/** @type {any} */ (LMNP).cumulOuverture, [{ nom: 'Arles', lignesRecettes: [{ date: '2026-01-10', compte: true }] }], 2026);
  assert.equal(r.parBien.Arles.date, '2019-02-05');
  assert.match(String(r.parBien.Arles.source), /tableau amortissements/);
  assert.deepEqual(r.alertes, []);
  // le registre gardé n'a plus de date vide
  const e = etat39C(Object.keys(d).map((nom) => ({ nom, amort: 1000, recettes: 5000, charges: 1000 })), { B: 0, C: 0, G: 0 });
  assert.deepEqual(registreDe(e, 2026, d).sansDate, []);
});

test('L5 : date absente ou illisible = alerte bloquante « à fournir » ; première recette avant la date = alerte bloquante ; recoupée dans l’année', () => {
  const cfg = { parBien: { A: { debutAmortissement: '2026-03-01' }, B: { debutAmortissement: '01/02/2020' }, D: { debutAmortissement: '2020-01-01' } } };
  const biens = [
    { nom: 'A', lignesRecettes: [{ date: '2026-02-15', compte: true }, { date: '2026-04-01', compte: true }] },
    { nom: 'B', lignesRecettes: [] }, { nom: 'C', lignesRecettes: [] },
    { nom: 'D', lignesRecettes: [{ date: '2026-01-05', compte: true }] }];
  const r = datesMiseEnLocationDe(cfg, biens, 2026);
  assert.deepEqual(r.alertes.map((a) => [a.bien, a.bloquant]), [['A', true], ['B', true], ['C', true]]);
  assert.match(r.alertes.find((a) => a.bien === 'A').texte, /première recette le 2026-02-15, avant/);
  assert.match(r.alertes.find((a) => a.bien === 'B').texte, /illisible.*à fournir/);
  assert.match(r.alertes.find((a) => a.bien === 'C').texte, /absente.*à fournir/);
  assert.equal(r.parBien.C.date, null);
  assert.match(r.parBien.D.recoupement, /antérieure à 2026/);
  const ok = datesMiseEnLocationDe({ parBien: { A: { debutAmortissement: '2026-02-01' } } }, [biens[0]], 2026);
  assert.deepEqual(ok.alertes, []);
  assert.equal(ok.parBien.A.recoupement, 'recoupée (première recette le 2026-02-15)');
  // une recette « Compté : Non » ne compte pas
  assert.deepEqual(datesMiseEnLocationDe({ parBien: { A: { debutAmortissement: '2026-03-01' } } }, [{ nom: 'A', lignesRecettes: [{ date: '2026-02-15', compte: false }] }], 2026).alertes, []);
});

test('L5 : la feuille LMNP reçoit l’alerte bloquante et le registre est calculé avant toute écriture (signature refusée sans date)', async () => {
  const { readFileSync } = await import('node:fs');
  const lmnp = readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(lmnp, /dml\.alertes\.filter\(\(a\) => a\.bloquant\)/);
  const sig = readFileSync(new URL('../api/_signature.js', import.meta.url), 'utf8');
  assert.ok(sig.indexOf('reg39.sansDate.length') > 0 && sig.indexOf('reg39.sansDate.length') < sig.indexOf("ecrit(`feuille:"), 'refus avant d’écrire la feuille signée');
});

// ---------- T12 ----------
const ligne = (id) => CALENDRIER.echeances.find((e) => e.id === id);
const fec = (lignes) => ['JournalCode\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit', ...lignes.map((l) => l.join('\t'))].join('\n');

test('T12 : config réelle : plus aucun « sans objet » tiré d’une estimation (DAS2 Chelsy, acompte de CFE FCI)', () => {
  assert.equal(ligne('das2-chelsy-2026').applicabilite, 'à confirmer');
  assert.equal(ligne('acompte-cfe-fci-2027').applicabilite, 'à confirmer');
  const r = echeances(CALENDRIER, '2026-12-07');
  const so = r.sansObjet.map((e) => e.id);
  for (const id of ['das2-chelsy-2026', 'acompte-cfe-fci-2027', 'urssaf-chelsy-2027', 'revenus-gerant-chelsy-2026']) assert.ok(!so.includes(id), `${id} : pas « sans objet » sans donnée de l’année`);
  assert.ok(so.includes('greffe-chelsy-2026'), 'un « sans objet » de droit (société civile) reste');
  assert.match(r.aConfirmer.find((e) => e.id === 'urssaf-chelsy-2027').raison, /pas encore de donnée de l'année.*644 et 646.*estimation/);
});

test('T12 : DAS2 recalculée sur le FEC (6226 par fournisseur, montant TTC du 401) ; sans objet seulement sur un FEC clos', () => {
  const texte = fec([
    ['HA', '1', '20260131', '622600', 'Honoraires', '', '', 'F1', '20260131', 'Fideliance janvier', '1500,00', ''],
    ['HA', '1', '20260131', '445660', 'TVA', '', '', 'F1', '20260131', 'Fideliance janvier', '300,00', ''],
    ['HA', '1', '20260131', '401000', 'Fournisseurs', 'FID', 'Fideliance', 'F1', '20260131', 'Fideliance janvier', '', '1800,00'],
    ['HA', '2', '20260630', '622600', 'Honoraires', '', '', 'F2', '20260630', 'Fideliance juin', '600,00', ''],
    ['HA', '2', '20260630', '401000', 'Fournisseurs', 'FID', 'Fideliance', 'F2', '20260630', 'Fideliance juin', '', '600,00']]);
  const d = donneesAgendaFEC(texte, { complet: true });
  assert.deepEqual(d.das2, { Fideliance: 240000 });
  const e = ligne('das2-chelsy-2026');
  const egal = applicabiliteRecalculee(e, { Chelsy: { 2026: { fec: d } } });
  assert.equal(egal.applicabilite, 'sans objet', '2 400 € tout juste : pas plus de 2 400 €');
  assert.match(egal.source, /FEC 2026 de Chelsy \(exercice clos\), compte 6226/);
  const plus = donneesAgendaFEC(texte.replace('600,00\t\n', '600,01\t\n').replace(/\t600,00$/, '\t600,01').replace('\t600,00\t', '\t600,01\t'), { complet: true });
  assert.ok(plus.das2.Fideliance > SEUIL_DAS2);
  const dues = applicabiliteRecalculee(e, { Chelsy: { 2026: { fec: plus } } });
  assert.deepEqual([dues.applicabilite, dues.date], ["s'applique", '2027-01-29']);
  const enCours = applicabiliteRecalculee(e, { Chelsy: { 2026: { fec: donneesAgendaFEC(texte) } } });
  assert.equal(enCours.applicabilite, 'à confirmer', 'année pas close : jamais « sans objet »');
  const sansNom = donneesAgendaFEC(fec([['HA', '9', '20260105', '622600', 'Honoraires', '', '', 'F9', '20260105', 'avocat', '500,00', ''], ['HA', '9', '20260105', '512000', 'Banque', '', '', 'F9', '20260105', 'avocat', '', '500,00']]), { complet: true });
  assert.equal(applicabiliteRecalculee(e, { Chelsy: { 2026: { fec: sansNom } } }).applicabilite, 'à confirmer');
  const illisible = donneesAgendaFEC(fec([['HA', '1', '20260105', '622600', 'H', '', '', 'F', '20260105', 'x', 'abc', '']]), { complet: true });
  assert.equal(illisible.complet, false);
  assert.equal(applicabiliteRecalculee(e, { Chelsy: { 2026: { fec: illisible } } }).applicabilite, 'à confirmer', 'FEC aux lignes illisibles = aucune preuve');
});

test('T12 : 2777 et IFU sur les comptes 455 (intérêts) et 457 (dividendes) ; acompte de CFE sur l’avis', () => {
  const div = donneesAgendaFEC(fec([['BQ', '1', '20270310', '457000', 'Dividendes', '', '', 'V', '20270310', 'dividendes', '1000,00', ''], ['BQ', '1', '20270310', '512000', 'Banque', '', '', 'V', '20270310', 'dividendes', '', '1000,00']]), { complet: false });
  const r2777 = applicabiliteRecalculee(ligne('2777-fci-2027'), { FCI: { 2027: { fec: div } } });
  assert.deepEqual([r2777.applicabilite, r2777.date], ["s'applique", '2027-04-15']);
  const rien = donneesAgendaFEC(fec([['BQ', '1', '20260310', '455000', 'Compte courant', '', '', 'V', '20260310', 'apport', '', '500,00'], ['BQ', '1', '20260310', '512000', 'Banque', '', '', 'V', '20260310', 'apport', '500,00', '']]), { complet: true });
  assert.equal(rien.interets, 0, 'un apport en compte courant n’est pas un intérêt');
  assert.equal(applicabiliteRecalculee(ligne('ifu-fci-2026'), { FCI: { 2026: { fec: rien } } }).applicabilite, 'sans objet');
  const int = donneesAgendaFEC(fec([['OD', '2', '20261231', '661500', 'Intérêts', '', '', 'I', '20261231', 'intérêts cc', '80,00', ''], ['OD', '2', '20261231', '455000', 'Compte courant', '', '', 'I', '20261231', 'intérêts cc', '', '80,00']]), { complet: true });
  const ifu = applicabiliteRecalculee(ligne('ifu-fci-2026'), { FCI: { 2026: { fec: int } } });
  assert.deepEqual([ifu.applicabilite, ifu.date], ["s'applique", '2027-02-15']);
  const cfe = ligne('acompte-cfe-fci-2027');
  assert.equal(applicabiliteRecalculee(cfe, {}).applicabilite, 'à confirmer');
  assert.equal(applicabiliteRecalculee(cfe, { FCI: { 2026: { cfeAvis: { montant: 113400, source: 'avis CFE 2026.pdf' } } } }).applicabilite, 'sans objet');
  const due = applicabiliteRecalculee(cfe, { FCI: { 2026: { cfeAvis: { montant: 300000, source: 'avis CFE 2026.pdf' } } } });
  assert.deepEqual([due.applicabilite, due.date], ["s'applique", '2027-06-15']);
  // branché dans echeances (option donnees)
  const e = echeances({ echeances: [cfe] }, '2027-01-02', { donnees: { FCI: { 2026: { cfeAvis: { montant: 300000, source: 'avis' } } } } });
  assert.equal(e.echeances[0].date, '2027-06-15');
});

// ---------- L13 : autres revenus calculés ----------
test('L13 : revenus de gérant calculés sur le FEC FCI (644 + 646), jamais saisis s’ils peuvent l’être ; autres revenus d’activité ajoutés', () => {
  const fecFCI = { comptes: { 644000: { debit: 1200000, credit: 0 }, 646000: { debit: 150000, credit: 0 }, 641000: { debit: 999, credit: 0 } } };
  const perso = { fecFCI, revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 99999 }, { libelle: 'Salaires', montant: 1000 }] };
  assert.equal(autresRevenusActivite(perso), 1350000 + 100000, 'ligne gérant saisie ignorée : le FEC fait foi');
  assert.equal(autresRevenusActivite({ fecFCI: { comptes: {} } }), 0, 'FEC lu sans rémunération = 0 calculé');
  assert.equal(autresRevenusActivite({ revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 27655 }] }), 2765500, 'sans FEC : la saisie reste');
});

// ---------- relevés bancaires (bunq, Trade Republic) ----------
test('relevés : noms « (2026-07-06 au 26-10) » et « (2026-01 au 2026-12-05) » lus comme périodes d’export cumulé', async () => {
  const RL = await import('../robots/releves_lecture.mjs');
  assert.deepEqual(RL.periodeDuReleve('2026-10-26 - Releve bunq Arles (2026-07-06 au 26-10).pdf', '', { cumule: true }), { du: '2026-07-06', au: '2026-10-26' });
  assert.deepEqual(RL.periodeDuReleve('2026-10-26 - Releve bunq principal (2026-01-01 au 26-10).pdf', '', { cumule: true }), { du: '2026-01-01', au: '2026-10-26' });
  assert.deepEqual(RL.periodeDuReleve('2026-12-05 - Releve Trade Republic compte (2026-01 au 2026-12-05).pdf', '', { cumule: true }), { du: '2026-01-01', au: '2026-12-05' });
});

test('relevés : sous-comptes bunq ouverts le 06/07/2026 (preuve : premier relevé) : rien d’attendu avant, juillet couvert dès le 06 ; seul vrai manque après le 26/10', async () => {
  const { comptesAttendus, couvertureDesReleves, comptesManquants, jugerBanque } = await import('../api/_banque_juge.js');
  const { POINTAGE } = await import('../api/_config.js');
  const attendus = comptesAttendus(/** @type {any} */ (LMNP).comptesPointes, /** @type {any} */ (POINTAGE).biensCompte);
  for (const n of ['Arles', 'Courbevoie', 'LeHavre', 'Montevrain']) assert.equal(attendus.find((c) => c.compte === `bunq ${n}`).ouvert, '2026-07-06', n);
  assert.ok(/** @type {any} */ (LMNP).comptesPointes.filter((c) => c.compte && c.ouvert).every((c) => /Releve bunq .*2026-07-06/.test(c.preuveOuverture)), 'chaque date d’ouverture cite son premier relevé');
  const sous = attendus.filter((c) => c.compte.startsWith('bunq '));
  const releves = sous.map((c) => ({ compte: c.compte, nom: `2026-10-26 - Releve ${c.compte} (2026-07-06 au 26-10).pdf`, du: '2026-07-06', au: '2026-10-26', operations: 3 }));
  const T = Date.parse('2026-12-07T10:00:00Z');
  const m = comptesManquants({ couverture: couvertureDesReleves(releves), comptes: sous, an: 2026, maintenant: T });
  // janvier à juin : pas attendus ; juillet (06 au 31), août, septembre : couverts ; octobre : lu jusqu'au 26 seulement
  assert.deepEqual(m.map((x) => [x.compte, x.mois, x.partiels]), sous.map((c) => [c.compte, ['2026-10'], { '2026-10': '2026-10-26' }]));
  const j = jugerBanque([], T, { attendue: true, an: 2026, couverture: couvertureDesReleves(releves), comptes: sous });
  assert.equal(j.etat, 'contrôle impossible', 'le vrai manque reste visible, jamais vert');
  assert.match(j.raison, /bunq Montevrain : relevé lu jusqu'au 26\/10\/2026, manque à partir du 27\/10\/2026/);
  assert.doesNotMatch(j.raison, /2026-0[1-7]/, 'aucun faux manque de janvier à juillet');
  // relevé jusqu'au 31/10 : plus rien ne manque au 07/12 (novembre attendu à partir du 10/12)
  const complet = releves.map((r) => ({ ...r, au: '2026-10-31' }));
  assert.deepEqual(comptesManquants({ couverture: couvertureDesReleves(complet), comptes: sous, an: 2026, maintenant: T }), []);
  // relevé commencé le 20/07 pour un compte ouvert le 06/07 : juillet pas couvert (rien ne couvre du 06 au 19)
  const tard = comptesManquants({ couverture: couvertureDesReleves([{ ...releves[0], du: '2026-07-20', au: '2026-10-31' }]), comptes: [sous[0]], an: 2026, maintenant: T });
  assert.deepEqual(tard.map((x) => x.mois), [['2026-07']]);
  // sans date d'ouverture, janvier à juillet restent attendus (jamais devinés : rien ne couvre du 01/07 au 05/07)
  assert.deepEqual(comptesManquants({ couverture: couvertureDesReleves([releves[0]]), comptes: [{ compte: sous[0].compte }], an: 2026, maintenant: T })[0].mois, ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-10']);
});

test('relevés : Trade Republic « 2026-01 au 2026-12-05 » couvre chaque mois, même sans opération ; un mois que rien ne couvre reste manquant', async () => {
  const { couvertureDesReleves, comptesManquants } = await import('../api/_banque_juge.js');
  const T = Date.parse('2026-12-07T10:00:00Z');
  const tr = [{ compte: 'Trade Republic', nom: '2026-12-05 - Releve Trade Republic compte (2026-01 au 2026-12-05).pdf', du: '2026-01-01', au: '2026-11-30', operations: 40 }];
  assert.deepEqual(comptesManquants({ couverture: couvertureDesReleves(tr), comptes: [{ compte: 'Trade Republic' }], an: 2026, maintenant: T }), []);
  const trou = comptesManquants({ couverture: couvertureDesReleves([{ ...tr[0], du: '2026-04-01' }]), comptes: [{ compte: 'Trade Republic' }], an: 2026, maintenant: T });
  assert.deepEqual(trou.map((x) => x.mois), [['2026-01', '2026-02', '2026-03']]);
});
