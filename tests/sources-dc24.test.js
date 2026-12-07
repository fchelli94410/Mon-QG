// DC24 (07/12/2026, audit des sources) : chaque donnée dont une exigence a besoin vient d'une source écrite ; sans elle, l'outil dit
// « à fournir » ou « à confirmer », jamais un chiffre ou un « sans objet » deviné. L5, T12, L13 (autres revenus), relevés bunq et Trade
// Republic ; relecture du 07/12 (G1, G2, M1 à M8, F1 à F5) : chaque point passe par les vraies fonctions (jugerReleve, jugerBanque,
// signerDeclaration, donneesAgendaFEC), jamais par le texte du code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { datesMiseEnLocationDe, datesMiseEnLocation, registreDe } from '../api/_registre39c.js';
import { etat39C } from '../api/_lmnp_calculs.js';
import { applicabiliteRecalculee, donneesAgendaFEC, SEUIL_DAS2 } from '../api/_agenda_societes.js';
import { echeances } from '../api/_calendrier.js';
import { autresRevenusActivite, origineAutresRevenus, seuilsLMNP } from '../api/_controles_compta.js';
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

test('L5 (F4) : signerDeclaration avec un bien sans date de mise en location : refus 409, rien d’écrit', async () => {
  const { signerDeclaration } = await import('../api/_signature.js');
  const m = new Map([['sauvegarde', { quand: new Date().toISOString() }]]), ecrits = [];
  const lire = async (k) => m.get(k) ?? null, ecrire = async (k, v) => { ecrits.push(k); m.set(k, v); }, notes = [];
  const e39 = etat39C([{ nom: 'Bien sans date', amort: 100000, recettes: 500000, charges: 450000 }], { B: 0, C: 0, G: 0 });
  const feuille = { declaration: 'lmnp', titre: 'LMNP', an: 2026, version: 'v', empreinte: 'e'.repeat(64), lignes: [], totaux: [], signable: true, raisons: [], e39 };
  await assert.rejects(signerDeclaration({ decl: 'lmnp', an: 2026, feuille, lire, ecrire, journal: async (l) => { notes.push(l); }, jeton: async () => null }),
    (e) => e.status === 409 && /date de mise en location à fournir pour Bien sans date/.test(e.message));
  assert.deepEqual(ecrits, [], 'ni feuille, ni signature, ni registre écrits');
  assert.deepEqual(notes, [], 'rien au journal');
  // bien avec sa date (config réelle) : signé, registre gardé
  const ok = etat39C([{ nom: 'Arles', amort: 100000, recettes: 500000, charges: 450000 }], { B: 0, C: 0, G: 0 });
  await signerDeclaration({ decl: 'lmnp', an: 2026, feuille: { ...feuille, e39: ok }, lire, ecrire, journal: async () => {}, jeton: async () => null });
  assert.ok(ecrits.includes('signature:lmnp:2026') && ecrits.includes('registre39c:2026'));
});

test('L5 (F3) : une date impossible (31/02, 31/04) est illisible, jamais prise', () => {
  const r = datesMiseEnLocationDe({ parBien: { A: { debutAmortissement: '2026-02-31' }, B: { debutAmortissement: '2026-04-31' }, C: { debutAmortissement: '2024-02-29' } } }, ['A', 'B', 'C'].map((nom) => ({ nom, lignesRecettes: [] })), 2026);
  assert.deepEqual([r.parBien.A.date, r.parBien.B.date, r.parBien.C.date], [null, null, '2024-02-29']);
  assert.deepEqual(r.alertes.map((a) => [a.bien, a.bloquant]), [['A', true], ['B', true]]);
  const prem = datesMiseEnLocationDe({ parBien: { A: { debutAmortissement: '2026-03-01' } } }, [{ nom: 'A', lignesRecettes: [{ date: '2026-02-30', compte: true }] }], 2026);
  assert.deepEqual(prem.alertes, [], 'une recette datée du 30/02 n’est pas une première recette');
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
  assert.deepEqual(d.das2, { FID: 240000 }, 'clé = CompAuxNum');
  assert.deepEqual(d.das2Noms, { FID: 'Fideliance' });
  const e = ligne('das2-chelsy-2026');
  const egal = applicabiliteRecalculee(e, { Chelsy: { 2026: { fec: d } } });
  assert.equal(egal.applicabilite, 'sans objet', '2 400 € tout juste : pas plus de 2 400 €');
  assert.match(egal.source, /FEC 2026 de Chelsy \(exercice clos\), comptes 6221, 6222, 6226, 6228/);
  const plus = donneesAgendaFEC(texte.replace('600,00\t\n', '600,01\t\n').replace(/\t600,00$/, '\t600,01').replace('\t600,00\t', '\t600,01\t'), { complet: true });
  assert.ok(plus.das2.FID > SEUIL_DAS2);
  const dues = applicabiliteRecalculee(e, { Chelsy: { 2026: { fec: plus } } });
  assert.deepEqual([dues.applicabilite, dues.date], ["s'applique", '2027-01-29']);
  assert.match(dues.raison || dues.detail || JSON.stringify(dues), /Fideliance \(FID\)/, 'le message donne le nom et le numéro');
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

test('T12 (M7) : DAS2 sur 6221, 6222, 6226 et 6228, répartie par ligne 401 ; facture mêlée : seule la part de ces comptes', () => {
  const d = donneesAgendaFEC(fec([
    // une écriture, deux bénéficiaires (deux lignes 401)
    ['HA', '1', '20260131', '622100', 'Commissions', '', '', 'F1', '20260131', 'apporteurs', '1000,00', ''],
    ['HA', '1', '20260131', '622800', 'Divers', '', '', 'F1', '20260131', 'apporteurs', '500,00', ''],
    ['HA', '1', '20260131', '401000', 'Fournisseurs', 'A', 'Agent A', 'F1', '20260131', 'apporteurs', '', '1000,00'],
    ['HA', '1', '20260131', '401000', 'Fournisseurs', 'B', 'Agent B', 'F1', '20260131', 'apporteurs', '', '500,00'],
    // courtage 6222
    ['HA', '2', '20260301', '622200', 'Courtages', '', '', 'F2', '20260301', 'courtier', '2500,00', ''],
    ['HA', '2', '20260301', '401000', 'Fournisseurs', 'C', 'Courtier C', 'F2', '20260301', 'courtier', '', '2500,00'],
    // facture mêlée : 300 d'honoraires + 700 de fournitures, TVA 200 : honoraires TTC = 360
    ['HA', '3', '20260401', '622600', 'Honoraires', '', '', 'F3', '20260401', 'mixte', '300,00', ''],
    ['HA', '3', '20260401', '606400', 'Fournitures', '', '', 'F3', '20260401', 'mixte', '700,00', ''],
    ['HA', '3', '20260401', '445660', 'TVA', '', '', 'F3', '20260401', 'mixte', '200,00', ''],
    ['HA', '3', '20260401', '401000', 'Fournisseurs', 'D', 'Cabinet D', 'F3', '20260401', 'mixte', '', '1200,00'],
    // 6225 (pas une rémunération d'intermédiaire) : hors DAS2
    ['HA', '4', '20260501', '622500', 'Autre', '', '', 'F4', '20260501', 'x', '9000,00', ''],
    ['HA', '4', '20260501', '401000', 'Fournisseurs', 'E', 'Autre E', 'F4', '20260501', 'x', '', '9000,00']]), { complet: true });
  assert.deepEqual(d.das2, { A: 100000, B: 50000, C: 250000, D: 36000 });
  assert.equal(d.das2Noms.C, 'Courtier C');
  const r = applicabiliteRecalculee(ligne('das2-chelsy-2026'), { Chelsy: { 2026: { fec: d } } });
  assert.equal(r.applicabilite, "s'applique", 'Courtier C au-dessus de 2 400 €');
});

test('T12 (F5) : chaque honoraire est relié à SA ligne 401 par la pièce ; même libellé, numéros différents = deux bénéficiaires', () => {
  const d = donneesAgendaFEC(fec([
    // une écriture, deux factures : l'honoraire (pièce F1a) va à A seul, la fourniture (F1b) à B
    ['HA', '1', '20260131', '622600', 'Honoraires', '', '', 'F1a', '20260131', 'lot', '1000,00', ''],
    ['HA', '1', '20260131', '606400', 'Fournitures', '', '', 'F1b', '20260131', 'lot', '500,00', ''],
    ['HA', '1', '20260131', '401000', 'Fournisseurs', 'A', 'Agent A', 'F1a', '20260131', 'lot', '', '1000,00'],
    ['HA', '1', '20260131', '401000', 'Fournisseurs', 'B', 'Magasin B', 'F1b', '20260131', 'lot', '', '500,00'],
    // deux homonymes : même libellé, numéros auxiliaires différents
    ['HA', '2', '20260301', '622600', 'Honoraires', '', '', 'F2', '20260301', 'x', '2000,00', ''],
    ['HA', '2', '20260301', '401000', 'Fournisseurs', 'DUP1', 'Dupont', 'F2', '20260301', 'x', '', '2000,00'],
    ['HA', '3', '20260302', '622600', 'Honoraires', '', '', 'F3', '20260302', 'x', '2000,00', ''],
    ['HA', '3', '20260302', '401000', 'Fournisseurs', 'DUP2', 'Dupont', 'F3', '20260302', 'x', '', '2000,00']]), { complet: true });
  assert.deepEqual(d.das2, { A: 100000, DUP1: 200000, DUP2: 200000 });
  // 3e relecture (faible 5) : facture sans numéro, au libellé d'un seul bénéficiaire numéroté : rattachée à lui
  const x = donneesAgendaFEC(fec([
    ['HA', '1', '20261010', '622600', 'H', '', '', 'F1', '20261010', 'x', '1500,00', ''], ['HA', '1', '20261010', '401000', 'F', '401X', 'Cabinet X', 'F1', '20261010', 'x', '', '1500,00'],
    ['HA', '2', '20261011', '622600', 'H', '', 'Cabinet X', 'F2', '20261011', 'x', '1500,00', ''], ['HA', '2', '20261011', '512000', 'B', '', '', 'F2', '20261011', 'x', '', '1500,00']]), { complet: true });
  assert.deepEqual(x.das2, { '401X': 300000 });
  const homonymes = donneesAgendaFEC(fec([
    ['HA', '1', '20261010', '622600', 'H', '', '', 'F1', '20261010', 'x', '100,00', ''], ['HA', '1', '20261010', '401000', 'F', 'D1', 'Dupont', 'F1', '20261010', 'x', '', '100,00'],
    ['HA', '2', '20261010', '622600', 'H', '', '', 'F2', '20261010', 'x', '100,00', ''], ['HA', '2', '20261010', '401000', 'F', 'D2', 'Dupont', 'F2', '20261010', 'x', '', '100,00'],
    ['HA', '3', '20261011', '622600', 'H', '', 'Dupont', 'F3', '20261011', 'x', '100,00', ''], ['HA', '3', '20261011', '512000', 'B', '', '', 'F3', '20261011', 'x', '', '100,00']]), { complet: true });
  assert.deepEqual(homonymes.das2, { D1: 10000, D2: 10000, Dupont: 10000 }, 'deux numéros au même libellé : laissée à part');
  assert.equal(applicabiliteRecalculee(ligne('das2-chelsy-2026'), { Chelsy: { 2026: { fec: d } } }).applicabilite, 'sans objet', 'deux Dupont à 2 000 € : aucun au-dessus de 2 400 €');
});

// ---------- L13 : autres revenus calculés ----------
test('L13 (M8) : revenus de gérant calculés sur le FEC FCI CLOS, compte 644 seul ; seules les lignes « gérant FCI » sont écartées ; FEC pas clos = à confirmer', () => {
  const comptes = { 644000: { debit: 1200000, credit: 0 }, 646000: { debit: 150000, credit: 0 }, 641000: { debit: 999, credit: 0 } };
  const revenus = [{ libelle: 'Rémunération de gérant FCI', montant: 99999 }, { libelle: 'Revenus de gérant SAS Martin', montant: 500 }, { libelle: 'Salaires', montant: 1000 }];
  assert.equal(autresRevenusActivite({ fecFCI: { comptes, clos: true }, revenus }), 1200000 + 50000 + 100000, '644 seul ; « gérant FCI » écarté, le gérant d’une autre société gardé');
  assert.equal(autresRevenusActivite({ fecFCI: { comptes, clos: true }, comptesRevenusGerant: { comptes: ['644', '646'], source: 'BOI-RSA-GER-10-30 § 20' }, revenus: [] }), 1350000, '646 seulement avec une source fiscale écrite');
  assert.equal(autresRevenusActivite({ fecFCI: { comptes, clos: true }, comptesRevenusGerant: { comptes: ['644', '646'] }, revenus: [] }), 1200000, 'sans source écrite : 644 seul');
  assert.equal(autresRevenusActivite({ fecFCI: { comptes: {}, clos: true } }), 0, 'FEC clos sans rémunération = 0 calculé');
  // FEC pas clos : la saisie reste, et le seuil dit « à confirmer »
  const enCours = { fecFCI: { comptes, clos: false }, revenus };
  assert.equal(autresRevenusActivite(enCours), 9999900 + 50000 + 100000, 'saisie gardée');
  assert.equal(origineAutresRevenus(enCours).origine, 'à confirmer');
  const s = seuilsLMNP(2400000, [], { annee2026: enCours }, 2026, []);
  assert.match(s.find((c) => c.code === 'autres_revenus_a_confirmer').nom, /pas clos.*à confirmer/);
  assert.ok(!seuilsLMNP(2400000, [], { annee2026: { fecFCI: { comptes, clos: true } } }, 2026, []).some((c) => c.code === 'autres_revenus_a_confirmer'));
  assert.equal(autresRevenusActivite({ revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 27655 }] }), 2765500, 'sans FEC : la saisie reste');
});

test('2e relecture (M3) : la paie de gérant FCI n’est jamais comptée deux fois (libellé réel de config/perso.json)', async () => {
  const perso = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../config/perso.json', import.meta.url), 'utf8'));
  const reel = JSON.stringify(perso).match(/Revenus de g[ée]rant \(case 1GB\)/);
  assert.ok(reel, 'libellé réel présent dans config/perso.json');
  const comptes = { 644000: { debit: 1200000, credit: 0 } };
  const revenus = [{ libelle: reel[0], montant: 27655 }, { libelle: 'Rémunération de gérant SARL Dupont', montant: 300 }];
  const p = { fecFCI: { comptes, clos: true }, revenus };
  assert.equal(autresRevenusActivite(p), 1200000 + 30000, '« case 1GB » écarté ; gérant SARL Dupont gardé');
  assert.equal(origineAutresRevenus(p).origine, 'fec');
});

test('3e relecture (M3) : seules les lignes connues de FCI sont retirées ; une ligne « gérant / salaire » douteuse est gardée et « à confirmer »', () => {
  const fecFCI = { comptes: { 644000: { debit: 2765500, credit: 0 } }, clos: true };
  const un = (libelle, extra = {}) => ({ fecFCI, revenus: [{ libelle, montant: 1000 }], ...extra });
  const attendu = { 'Revenus de gérant (case 1GB)': ['fec', 2765500], 'Salaire président FCI (1AJ)': ['fec', 2765500], 'gérant sarl dupont': ['fec', 2865500], 'Gérant de la société dupont': ['fec', 2865500], 'Gérant SCI Les Pins': ['fec', 2865500],
    'Gérant de Dupont Conseil': ['à confirmer', 2865500], 'Revenus de gérant SA 2025': ['à confirmer', 2865500], 'Revenus de gérant (autre société)': ['à confirmer', 2865500], 'Salaires': ['à confirmer', 2865500] };
  for (const [lib, [origine, total]] of Object.entries(attendu)) {
    assert.equal(autresRevenusActivite(un(lib)), total, lib);
    assert.equal(origineAutresRevenus(un(lib)).origine, origine, lib);
  }
  assert.match(origineAutresRevenus(un('Gérant de Dupont Conseil')).raison, /« Gérant de Dupont Conseil ».*comptée/);
  assert.equal(autresRevenusActivite(un('Gérant de Dupont Conseil', { libellesGerantFCI: ['Gérant de Dupont Conseil'] })), 2765500, 'libellé de FCI écrit dans perso.json : retiré');
  const s = seuilsLMNP(2400000, [], { annee2026: un('Salaires') }, 2026, []);
  assert.match(s.find((c) => c.code === 'autres_revenus_a_confirmer').nom, /« Salaires »/);
});

test('2e relecture (F4) : FEC FCI clos seulement si l’outil a enregistré la clôture (cloture:fci:<an>), jamais par son nom', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  const corps = src.slice(src.indexOf('async function fecFCIDe'), src.indexOf('export function calculerChiffres'));
  assert.match(corps, /let clos = false;/);
  assert.match(corps, /etatLire\(`cloture:\$\{G\.id\}:\$\{an\}`\)/); // 07/12 (T13) : société du gérant lue dans config/gestion.json (« fci »)
  assert.doesNotMatch(corps, /clos\s*=\s*[^;]*\bnom\b/, 'le nom du fichier ne prouve jamais la clôture');
  assert.equal(origineAutresRevenus({ fecFCI: { comptes: { 644000: { debit: 1, credit: 0 } }, clos: false }, revenus: [] }).origine, 'à confirmer');
});

// ---------- relevés bancaires (bunq, Trade Republic) : tout passe par jugerReleve (robot) puis jugerBanque (écran) ----------
const RL = await import('../robots/releves_lecture.mjs');
const BJ = await import('../api/_banque_juge.js');
const { POINTAGE } = await import('../api/_config.js');
const AUJ = '2026-12-07', T = Date.parse('2026-12-07T10:00:00Z');
const opsDe = (...dates) => dates.map((date, i) => ({ date, libelle: `op ${i}`, montant: 10, sens: 'debit' }));
const juge = (compte, nom, lues, texte = 'bunq\nAperçu des Transactions') => RL.jugerReleve({ rel: { compte, nom, bunq: compte.startsWith('bunq') }, texte, lues, aujourdhui: AUJ });
const ATTENDUS = BJ.comptesAttendus(/** @type {any} */ (LMNP).comptesPointes, /** @type {any} */ (POINTAGE).biensCompte);
const SOUS = ['Arles', 'Courbevoie', 'LeHavre', 'Montevrain'].map((n) => `bunq ${n}`);
const relevesBunq = () => [
  ...SOUS.map((c) => juge(c, `2026-10-26 - Releve ${c} (2026-07-06 au 26-10).pdf`, opsDe('2026-07-06', '2026-08-05', '2026-10-11')).lu),
  // principal réel : dort jusqu'au 06/07 (« Solde au 2026-01-01: 0,00 € »), première opération le 06/07
  juge('bunq principal', '2026-10-26 - Releve bunq principal (2026-01-01 au 26-10).pdf', opsDe('2026-07-06', '2026-08-05', '2026-10-20'), 'bunq\nSolde au 2026-01-01: 0,00 €\nAperçu des Transactions').lu];

test('relevés : noms « (2026-07-06 au 26-10) » et « (2026-01 au 2026-12-05) » lus comme périodes d’export cumulé', () => {
  assert.deepEqual(RL.periodeDuReleve('2026-10-26 - Releve bunq Arles (2026-07-06 au 26-10).pdf', '', { cumule: true }), { du: '2026-07-06', au: '2026-10-26' });
  assert.deepEqual(RL.periodeDuReleve('2026-10-26 - Releve bunq principal (2026-01-01 au 26-10).pdf', '', { cumule: true }), { du: '2026-01-01', au: '2026-10-26' });
  assert.deepEqual(RL.periodeDuReleve('2026-12-05 - Releve Trade Republic compte (2026-01 au 2026-12-05).pdf', '', { cumule: true }), { du: '2026-01-01', au: '2026-12-05' });
});

test('G1 : « (2026-07-06 au 26-10-2026) » jamais lu « 2006-07-26 au 2026-10-26 » ; fin après la date d’export refusée ; début avant N-1 ramené au 01/01 de N-1 (F3)', () => {
  const j = juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2026-07-06 au 26-10-2026).pdf', opsDe('2026-07-06', '2026-10-11'));
  assert.deepEqual([j.lu.du, j.lu.au], ['2026-07-06', '2026-10-26']);
  assert.deepEqual(BJ.couvertureDesReleves([j.lu]).filter((c) => c.du).map((c) => c.du.slice(0, 7)), ['2026-08', '2026-09'], 'aucun mois de 2006 à 2026');
  const apres = juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2026-07-06 au 30-11-2026).pdf', opsDe('2026-07-06'));
  assert.match(apres.nonLu.raison, /période du nom illisible/, 'fin après la date d’export (26/10) : refusée');
  const avant = juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2024-12-31 au 26-10-2026).pdf', opsDe('2025-01-10', '2026-07-06'));
  assert.equal(avant.lu.du, '2025-01-01', 'F3 : début avant le 01/01/2025 ramené à cette date, pas refusé');
  assert.ok(juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2025-01-01 au 26-10-2026).pdf', opsDe('2025-01-10', '2026-07-06')).lu.du === '2025-01-01', '01/01 de N-1 : accepté');
});

test('M3 : export cumulé au nom « … au … » sans période lisible = non lu (période du nom illisible), jamais le mois du nom', () => {
  assert.match(juge('bunq Arles', '2026-10-26 - Releve bunq Arles (du 6 juillet au 26 oct).pdf', opsDe('2026-07-06')).nonLu.raison, /période du nom illisible/);
  assert.match(juge('Trade Republic', '2026-12-05 - Releve Trade Republic (janvier au 5 decembre).pdf', opsDe('2026-01-08')).nonLu.raison, /période du nom illisible/);
});

test('M1 : période du nom non prouvée (opération hors période, première trop tard, aucune opération) = relevé partiel, aucun mois couvert', () => {
  const hors = juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2026-07-06 au 26-10).pdf', opsDe('2026-07-01', '2026-08-05'));
  assert.match(hors.lu.partiel, /1 opération\(s\) hors de la période du nom.*2026-07-01/);
  const tard = juge('bunq principal', '2026-10-26 - Releve bunq principal (2026-01-01 au 26-10).pdf', opsDe('2026-02-15', '2026-10-20'));
  assert.match(tard.lu.partiel, /première opération le 2026-02-15, 45 jours ou plus/);
  assert.ok(juge('bunq principal', '2026-10-26 - Releve bunq principal (2026-01-01 au 26-10).pdf', opsDe('2026-02-14', '2026-10-20')).lu.du, '44 jours : prouvée');
  const vide = juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2026-07-06 au 26-10).pdf', [], 'bunq\nAucune opération');
  assert.match(vide.lu.partiel, /aucune opération datée/, '3e relecture (M1) : 0 opération sur 4 mois sans soldes datés : partiel');
  const dort = juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2026-07-06 au 26-10).pdf', [], 'bunq\nSolde au 2026-07-06: 0,00 €\nAucune opération\nSolde au 2026-10-26: 0,00 €');
  assert.deepEqual([dort.lu.du, dort.lu.au], ['2026-07-06', '2026-10-26'], 'compte qui dort : soldes de début et de fin datés aux bornes');
  assert.match(hors.lu.couvre, /^aucun mois : relevé partiel \(1 opération/, 'F1 : la raison est dite');
  for (const r of [hors, tard]) assert.deepEqual(BJ.couvertureDesReleves([r.lu]), [], 'partiel : aucun mois');
  const m = BJ.comptesManquants({ couverture: BJ.couvertureDesReleves([hors.lu]), comptes: ATTENDUS.filter((c) => c.compte === 'bunq Arles'), an: 2026, maintenant: T });
  assert.deepEqual(m[0].mois, ['2026-07', '2026-08', '2026-09', '2026-10'], 'rien de vert');
});

test('M2 : fin écrite gardée (en-tête, ou nom avec date d’export) ; coupée à la dernière opération seulement sans période écrite', () => {
  const tete = RL.jugerReleve({ rel: { compte: 'bunq Arles', nom: '2026-05 bunq Arles.pdf', bunq: true }, texte: 'bunq\nStatement May 1, 2026 - May 31, 2026', lues: opsDe('2026-05-03'), aujourdhui: AUJ });
  assert.deepEqual([tete.lu.du, tete.lu.au], ['2026-05-01', '2026-05-31']);
  const tr = juge('Trade Republic', '2026-12-05 - Releve Trade Republic compte (2026-01 au 2026-12-05).pdf', opsDe('2026-01-08', '2026-03-02', '2026-09-30'), 'TRADE REPUBLIC');
  assert.deepEqual([tr.lu.du, tr.lu.au], ['2026-01-01', '2026-12-05'], 'mois sans opération (octobre, novembre) couverts : la période est écrite');
  assert.deepEqual(BJ.comptesManquants({ couverture: BJ.couvertureDesReleves([tr.lu]), comptes: [{ compte: 'Trade Republic' }], an: 2026, maintenant: T }), []);
  const avril = juge('Trade Republic', '2026-12-05 - Releve Trade Republic compte (2026-04 au 2026-12-05).pdf', opsDe('2026-04-03', '2026-09-30'), 'TRADE REPUBLIC');
  assert.deepEqual(BJ.comptesManquants({ couverture: BJ.couvertureDesReleves([avril.lu]), comptes: [{ compte: 'Trade Republic' }], an: 2026, maintenant: T }).map((x) => x.mois), [['2026-01', '2026-02', '2026-03']], 'un mois que rien ne couvre reste manquant');
  const mois = juge('bunq Arles', '2026-09 bunq Arles.pdf', opsDe('2026-09-03'));
  assert.deepEqual([mois.lu.du, mois.lu.au], ['2026-09-01', '2026-09-30'], 'mois du nom seulement');
  assert.match(juge('bunq Arles', '2026-09 bunq Arles.pdf', [], 'bunq\nAucune opération').lu.couvre, /^aucun mois : période absente du nom et aucune opération, à renommer/);
});

test('G2 : bunq principal attendu (ouvert avant 2026) ; manque réel du 27/10 dit pour le principal comme pour les 4 sous-comptes', () => {
  const p = ATTENDUS.find((c) => c.compte === 'bunq principal');
  assert.ok(p && !p.ouvert, 'principal attendu dès janvier 2026');
  assert.match(/** @type {any} */ (LMNP).comptesPointes.find((c) => c.compte === 'bunq principal').preuveOuverture, /relevé annuel 2025/);
  for (const c of SOUS) assert.equal(ATTENDUS.find((x) => x.compte === c).ouvert, '2026-07-06', c);
  const releves = relevesBunq(), bunq = ATTENDUS.filter((c) => c.compte.startsWith('bunq'));
  const j = BJ.jugerBanque([], T, { attendue: true, an: 2026, couverture: BJ.couvertureDesReleves(releves), comptes: bunq, releves });
  assert.equal(j.etat, 'contrôle impossible', 'jamais vert');
  for (const c of [...SOUS, 'bunq principal']) assert.match(j.raison, new RegExp(`${c} : relevé lu du 01 au 26/10/2026, manque du 27 au 31/10/2026`), c);
  assert.doesNotMatch(j.raison, /2026-0[1-9]|aucun relevé/, 'aucun faux manque de janvier à septembre');
  // le 11/12, novembre est attendu : manque aussi, pour les 5
  const plusTard = BJ.jugerBanque([], Date.parse('2026-12-11T10:00:00Z'), { attendue: true, an: 2026, couverture: BJ.couvertureDesReleves(releves), comptes: bunq, releves });
  for (const c of [...SOUS, 'bunq principal']) assert.match(plusTard.raison, new RegExp(`${c} : aucun relevé lu pour 2026-11 ; relevé lu du 01 au 26/10/2026`), c);
  // relevé principal à 0 opération (« Aucune opération ») : même jugement, sans opération inventée
  const zero = juge('bunq principal', '2026-10-26 - Releve bunq principal (2026-01-01 au 26-10).pdf', [], 'bunq\nSolde au 2026-01-01: 0,00 €\nAucune opération\nSolde au 2026-10-26: 0,00 €').lu;
  assert.deepEqual([zero.du, zero.au, zero.operations], ['2026-01-01', '2026-10-26', 0]);
  const rz = [...releves.filter((r) => r.compte !== 'bunq principal'), zero];
  const jz = BJ.jugerBanque([], T, { attendue: true, an: 2026, couverture: BJ.couvertureDesReleves(rz), comptes: bunq, releves: rz });
  assert.match(jz.raison, /bunq principal : relevé lu du 01 au 26\/10\/2026, manque du 27 au 31\/10\/2026/);
  assert.doesNotMatch(jz.raison, /2026-0[1-9]|aucun relevé/);
});

test('F1 : relevé commencé le 20/07 d’un compte ouvert le 06/07 : « relevé lu du 20 au 31/07/2026, manque du 06 au 19/07/2026 »', () => {
  const r = juge('bunq Arles', '2026-10-31 - Releve bunq Arles (2026-07-20 au 31-10).pdf', opsDe('2026-07-20', '2026-10-30')).lu;
  const j = BJ.jugerBanque([], T, { attendue: true, an: 2026, couverture: BJ.couvertureDesReleves([r]), comptes: ATTENDUS.filter((c) => c.compte === 'bunq Arles') });
  assert.match(j.raison, /bunq Arles : relevé lu du 20 au 31\/07\/2026, manque du 06 au 19\/07\/2026/);
  assert.deepEqual(j.comptesManquants[0].mois, ['2026-07']);
  // deux morceaux lus avec un trou au milieu
  const a = juge('bunq Arles', '2026-07-10 - Releve bunq Arles (2026-07-06 au 10-07).pdf', opsDe('2026-07-06')).lu, b = juge('bunq Arles', '2026-10-31 - Releve bunq Arles (2026-07-15 au 31-10).pdf', opsDe('2026-07-15', '2026-10-30')).lu;
  const j2 = BJ.jugerBanque([], T, { attendue: true, an: 2026, couverture: BJ.couvertureDesReleves([a, b]), comptes: ATTENDUS.filter((c) => c.compte === 'bunq Arles') });
  assert.match(j2.raison, /relevé lu du 06 au 10\/07\/2026, du 15 au 31\/07\/2026, manque du 11 au 14\/07\/2026/);
});

test('M5 : ouverture prouvée par la première opération (virement d’ouverture) ; une opération avant la date déclarée = alerte', () => {
  for (const c of SOUS) assert.match(/** @type {any} */ (LMNP).comptesPointes.find((x) => x.compte === c).preuveOuverture, /première opération : virement d'ouverture .* le 06\/07\/2026/, c);
  const releves = relevesBunq();
  assert.ok(releves.filter((r) => SOUS.includes(r.compte)).every((r) => r.premiere === '2026-07-06'), 'première opération lue = date d’ouverture');
  assert.deepEqual(BJ.alertesOuverture(releves, ATTENDUS), []);
  const tot = juge('bunq Arles', '2026-10-26 - Releve bunq Arles (2026-07-01 au 26-10).pdf', opsDe('2026-07-01', '2026-10-11')).lu;
  const j = BJ.jugerBanque([], T, { attendue: true, an: 2026, couverture: BJ.couvertureDesReleves([tot]), comptes: ATTENDUS.filter((c) => c.compte === 'bunq Arles'), releves: [tot] });
  assert.equal(j.etat, 'contrôle impossible');
  assert.match(j.raison, /bunq Arles : opération le 01\/07\/2026 avant l'ouverture déclarée \(06\/07\/2026\)/);
});

test('M4 : export cumulé du dossier de l’année suivante gardé si la période de son nom touche l’année', () => {
  assert.equal(RL.garderReleveAnSuivant('2027-02-15 - Releve bunq principal (2026-10-27 au 15-02).pdf', 'bunq', 2026, 2027), true);
  assert.equal(RL.garderReleveAnSuivant('2027-02-15 - Releve bunq principal (2027-01-01 au 15-02).pdf', 'bunq', 2026, 2027), false);
  assert.equal(RL.garderReleveAnSuivant('2027-03-01 - Releve Trade Republic (2026-06 au 2027-03-01).pdf', 'Trade Republic', 2026, 2027), true);
  assert.equal(RL.garderReleveAnSuivant('2027-02 BRED.pdf', 'BRED', 2026, 2027), false, 'relevé mensuel de février suivant : non');
  assert.equal(RL.garderReleveAnSuivant('2027-01 BRED.pdf', 'BRED', 2026, 2027), true, 'janvier suivant : fin décembre');
  assert.equal(RL.garderReleveAnSuivant('2026-05 BRED.pdf', 'BRED', 2026, 2026), true);
});

test('2e relecture (M1) : export cumulé exporté après la fin de sa période (« 2026-11-02 … (2026-07-06 au 31-10-2026) », TR annuel exporté en janvier) : accepté', () => {
  const j = juge('bunq Arles', '2026-11-02 - Releve bunq Arles (2026-07-06 au 31-10-2026).pdf', opsDe('2026-07-06', '2026-10-30'));
  assert.deepEqual([j.lu.du, j.lu.au], ['2026-07-06', '2026-10-31']);
  const tr = RL.jugerReleve({ rel: { compte: 'Trade Republic', nom: '2027-01-04 - Releve Trade Republic (2026-01-01 au 31-12-2026).pdf' }, texte: 'TRADE REPUBLIC', lues: opsDe('2026-01-08', '2026-12-20'), aujourdhui: '2027-01-15' });
  assert.deepEqual([tr.lu.du, tr.lu.au], ['2026-01-01', '2026-12-31']);
  assert.equal(RL.garderReleveAnSuivant('2027-01-04 - Releve Trade Republic (2026-01-01 au 31-12-2026).pdf', 'Trade Republic', 2026, 2027), true);
  assert.ok(juge('bunq Arles', '2026-11-02 - Releve bunq Arles (2026-07-06 au 30-11-2026).pdf', opsDe('2026-07-06')).nonLu, 'fin après la date d’export : toujours refusée');
});

test('2e relecture (M2) : compte qui dort prouvé par le solde daté au début (« Solde au 2026-01-01 ») ; sans lui, partiel', () => {
  const nom = '2026-10-26 - Releve bunq principal (2026-01-01 au 26-10).pdf';
  const dort = juge('bunq principal', nom, opsDe('2026-07-06', '2026-10-20'), 'bunq\nSolde au 2026-01-01: 0,00 €\nAperçu des Transactions');
  assert.deepEqual([dort.lu.du, dort.lu.au], ['2026-01-01', '2026-10-26']);
  assert.equal(RL.soldeAuDebut('Balance on 01/01/2026 : 0,00', '2026-01-01'), true);
  assert.equal(RL.soldeAuDebut('Solde au 2026-02-01: 0,00 €', '2026-01-01'), false, 'solde à une autre date : non');
  assert.match(juge('bunq principal', nom, opsDe('2026-07-06', '2026-10-20')).lu.partiel, /45 jours ou plus/);
});

test('3e relecture (M1) : 0 opération sur une période du nom : un seul mois, ou soldes de début et de fin datés du bon compte', () => {
  const nom = '2026-10-26 - Releve bunq Arles (2026-01-01 au 26-10).pdf';
  const j = (texte) => RL.jugerReleve({ rel: { compte: 'bunq Arles', nom, bunq: true }, texte, lues: [], sousComptes: SOUS, aujourdhui: AUJ }).lu;
  assert.match(RL.jugerReleve({ rel: { compte: 'bunq Arles', nom, bunq: true }, texte: 'bunq Arles\nAucune opération en attente\n05/01/2026\nAchat\n-12,00', lues: [], sousComptes: SOUS, aujourdhui: AUJ }).nonLu.raison, /aucune opération lue/, '« en attente » ne prouve rien');
  assert.equal(RL.zeroOperationAccepte('bunq\nAucune opération en attente'), false);
  assert.match(j('bunq Arles\nAucune opération').partiel, /aucune opération datée/, '10 mois sans soldes datés');
  assert.deepEqual([j('bunq Arles\nSolde au 2026-01-01: 0,00\nAucune opération\nSolde au 2026-10-26: 0,00').du], ['2026-01-01']);
  assert.match(j('bunq Arles\nbunq LeHavre Solde au 2026-01-01: 0,00\nAucune opération\nbunq LeHavre Solde au 2026-10-26: 0,00').partiel, /aucune opération datée/, 'soldes d’un autre sous-compte');
  const mois = RL.jugerReleve({ rel: { compte: 'bunq Arles', nom: '2026-09-30 - Releve bunq Arles (2026-09-01 au 30-09).pdf', bunq: true }, texte: 'bunq Arles\nAucune opération', lues: [], sousComptes: SOUS, aujourdhui: AUJ }).lu;
  assert.deepEqual([mois.du, mois.au], ['2026-09-01', '2026-09-30'], 'un seul mois : accepté');
});

test('3e relecture (M2) : solde de début seulement « solde (d’ouverture|initial|au) <date> », ni clôture, ni autre sous-compte, ni date ambiguë', () => {
  assert.equal(RL.soldeAuDebut('Solde au 2026-01-01: 0,00 €', '2026-01-01'), true);
  assert.equal(RL.soldeAuDebut("Solde d'ouverture 01/03/2026 : 0,00", '2026-03-01'), true, 'français : jj/mm');
  assert.equal(RL.soldeAuDebut('Solde de clôture au 2026-10-26 ; ouverture 2026-01-01', '2026-01-01'), false, 'ligne de clôture');
  assert.equal(RL.soldeAuDebut('bunq LeHavre Solde au 2026-01-01: 500,00', '2026-01-01', ['bunq LeHavre']), false, 'autre sous-compte');
  assert.equal(RL.soldeAuDebut('Balance on 01/03/2026: 0.00', '2026-03-01'), false, 'ambiguë');
  assert.equal(RL.soldeAuDebut('Balance on 01/03/2026: 0.00', '2026-01-03'), false, 'ambiguë');
  assert.equal(RL.soldeAuDebut('Opening balance on 25/03/2026: 0.00', '2026-03-25'), true, '25/03 : sans ambiguïté');
  assert.equal(RL.soldeAuDebut('Ouverture le 2026-01-01, solde 0,00', '2026-01-01'), false, 'date pas juste après « solde »');
  // dans jugerReleve : le solde d'un autre sous-compte ne prouve pas un compte qui dort
  const r = RL.jugerReleve({ rel: { compte: 'bunq Arles', nom: '2026-10-26 - Releve bunq Arles (2026-01-01 au 26-10).pdf', bunq: true }, texte: 'bunq Arles\nbunq LeHavre Solde au 2026-01-01: 500,00\n', lues: opsDe('2026-06-05', '2026-10-20'), sousComptes: SOUS, aujourdhui: AUJ }).lu;
  assert.match(r.partiel, /45 jours ou plus/);
});

test('3e relecture (faible 4) : export cumulé jusqu’au 26/10 dont les opérations s’arrêtent bien avant : alerte « fin non prouvée »', () => {
  const nom = '2026-10-26 - Releve bunq Arles (2026-07-06 au 26-10).pdf';
  const r = juge('bunq Arles', nom, opsDe('2026-07-06', '2026-08-05'));
  assert.match(r.lu.alerteFin, /fin non prouvée : dernière opération le 2026-08-05/);
  const j = BJ.jugerBanque([], T, { attendue: true, an: 2026, couverture: BJ.couvertureDesReleves([r.lu]), comptes: ATTENDUS.filter((c) => c.compte === 'bunq Arles'), releves: [r.lu] });
  assert.equal(j.etat, 'contrôle impossible');
  assert.match(j.raison, /bunq Arles : fin non prouvée/);
  assert.equal(juge('bunq Arles', nom, opsDe('2026-07-06', '2026-08-05'), 'bunq\nSolde au 2026-10-26: 12,00 €').lu.alerteFin, undefined, 'solde de fin daté : prouvée');
  assert.equal(juge('bunq Arles', nom, opsDe('2026-07-06', '2026-10-11')).lu.alerteFin, undefined);
});

test('F5 : une seule règle des exports cumulés, insensible aux majuscules (robot et écran)', () => {
  for (const c of ['bunq Arles', 'BUNQ principal', 'N26', 'n26', 'Trade Republic', 'trade republic']) assert.equal(BJ.exportCumule(c), true, c);
  for (const c of ['BRED', 'LCL', 'N260']) assert.equal(BJ.exportCumule(c), false, c);
  const j = juge('trade republic', '2026-12-05 - Releve trade republic (2026-01 au 2026-12-05).pdf', opsDe('2026-01-08'), 'TRADE REPUBLIC');
  assert.deepEqual([j.lu.du, j.lu.au], ['2026-01-01', '2026-12-05'], 'export cumulé : plus de 95 jours accepté');
});
