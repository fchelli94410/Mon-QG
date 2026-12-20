// D260 (15/12/2026, audit expert-comptable G3) : écritures de fin d'année de la location meublée, tests écrits AVANT le code.
// Règles (sources dans config/lmnp.json › cloture) : facture de l'année due et non payée = charge de l'année (408) mais pas de
// trésorerie ; loyer couru dans l'année et versé l'année suivante = produit de l'année (418) ; part d'une charge ou d'un loyer
// qui court sur l'année suivante = 486 / 487 ; intérêts courus entre la dernière échéance et le 31/12 = 1688 ; tout est
// extourné au 01/01 suivant. Sans pièce : « à prouver », jamais dans un total. Rien n'est deviné (période écrite, sinon rien).
import test from 'node:test';
import assert from 'node:assert/strict';
import { periodeDe, repartirPeriode, ecrituresCloture, pretsDeConfig } from '../api/_lmnp_cloture.js';
import { calculerChiffres } from '../api/_lmnp.js';
import { deuxiemeMoteur } from '../api/_controles.js';
import { autocontroleChiffres } from '../api/_autocontrole.js';
import { cashflowLMNP } from '../api/_compta_cashflow.js';
import { ecrituresLMNP } from '../api/_lmnp_pieces.js';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('prets/');

const AN = 2031; // année fictive : rien de propre à une année
const ch = (o) => ({ Date: '2031-06-10', Bien: 'Arles', 'Catégorie': 'Copropriété', Fournisseur: 'Syndic', Objet: 'Appel de fonds', 'Montant TTC': '300', 'Déductible': '', Traitement: 'Charge', Justificatif: '', Remarque: '', ...o });
const rc = (o) => ({ Date: '2031-06-10', Bien: 'Arles', Source: 'Airbnb', Objet: 'Séjour', Montant: '700', 'Compté': 'Oui', Remarque: '', ...o });

test('periodeDe : période écrite en clair seulement (jamais une année devinée)', () => {
  assert.deepEqual(periodeDe('Assurance du 01/07/2031 au 30/06/2032'), { debut: '2031-07-01', fin: '2032-06-30', nuits: false });
  assert.deepEqual(periodeDe('Séjour du 28/12/2031 au 03/01/2032'), { debut: '2031-12-28', fin: '2032-01-03', nuits: true });
  // colonne « Période » : aussi « mois AAAA » et « JJ/MM/AAAA - JJ/MM/AAAA »
  assert.deepEqual(periodeDe('décembre 2031', { colonne: true }), { debut: '2031-12-01', fin: '2031-12-31', nuits: false });
  assert.deepEqual(periodeDe('juil. 2031 - juin 2032', { colonne: true }), { debut: '2031-07-01', fin: '2032-06-30', nuits: false });
  // relecture D260 (GRAVE 4) : dans l'Objet, un mois ou deux dates ne sont jamais pris pour une période de service
  assert.equal(periodeDe('Loyer décembre 2031'), null);
  assert.equal(periodeDe('Paiement réservation de décembre 2031 (séjour)'), null);
  assert.equal(periodeDe('réservation faite le 15/12/2031 - 20/12/2031'), null);
  assert.equal(periodeDe('Loyer décembre'), null, 'mois sans année : rien');
  assert.equal(periodeDe('Appel de fonds T3'), null);
  assert.equal(periodeDe('du 30/06/2032 au 01/07/2031'), null, 'fin avant début : rien');
});

test('repartirPeriode : prorata au jour, centimes exacts (somme = montant)', () => {
  const r = repartirPeriode(120000, periodeDe('du 01/07/2031 au 30/06/2032'), AN);
  assert.equal(r.dansN, 60328); assert.equal(r.apres, 59672); // 2032 bissextile : 184 j sur 366 / 182 j assert.equal(r.avant, 0);
  assert.equal(r.avant + r.dansN + r.apres, 120000);
  // séjour : nuits (le jour de départ ne compte pas) : 28, 29, 30, 31 décembre / 1er, 2 janvier
  const s = repartirPeriode(60000, periodeDe('Séjour du 28/12/2031 au 03/01/2032'), AN);
  assert.equal(s.dansN, 40000); assert.equal(s.apres, 20000);
});

test('408 : facture de l\'année due et non payée (« À venir » + pièce) = charge de l\'année, contrepartie 408, extournée au 01/01', () => {
  const c = ecrituresCloture({ an: AN, charges: [ch({ Date: '2031-12-10', Traitement: 'À venir', Justificatif: 'Facture syndic n° 12 du 10/12/2031' })], recettes: [] });
  assert.equal(c.ecritures.length, 1);
  const e = c.ecritures[0];
  assert.equal(e.type, 'charge_a_payer'); assert.equal(e.compte, '408100'); assert.equal(e.montant, 30000); assert.equal(e.bien, 'Arles');
  assert.equal(e.ligne, 242); assert.equal(e.date, '31/12/2031'); assert.equal(e.extourne, '01/01/2032');
  assert.match(e.piece, /Facture syndic/);
  assert.deepEqual(c.effet, { recettes: 0, charges: 30000 });
});

test('408 : sans pièce, ou simple prévision, ou facture de l\'an prochain = rien dans le résultat (« à prouver » ou ignoré)', () => {
  const c = ecrituresCloture({ an: AN, charges: [
    ch({ Date: '2031-12-10', Traitement: 'À venir' }),
    ch({ Date: '2031-12-10', Traitement: 'À venir', Justificatif: 'Devis', Remarque: 'prévision' }),
    ch({ Date: '2032-01-10', Traitement: 'À venir', Justificatif: 'Facture 2032' })], recettes: [] });
  assert.equal(c.ecritures.length, 0);
  assert.equal(c.aProuver.length, 2);
  assert.match(c.aProuver[0].motif, /pièce/); assert.match(c.aProuver[1].motif, /prévision/);
  assert.deepEqual(c.effet, { recettes: 0, charges: 0 });
});

test('486 : part d\'une charge payée qui court sur l\'année suivante sort du résultat ; dispense seulement si super-simplifiée', () => {
  const ligne = ch({ Date: '2031-07-01', 'Catégorie': 'Assurance', Fournisseur: 'AXA', Objet: 'PNO du 01/07/2031 au 30/06/2032', 'Montant TTC': '1200', Justificatif: 'Avis d\'échéance AXA' });
  const c = ecrituresCloture({ an: AN, charges: [ligne], recettes: [] });
  assert.equal(c.ecritures.length, 1);
  assert.equal(c.ecritures[0].compte, '486000'); assert.equal(c.ecritures[0].montant, -59672);
  const d = ecrituresCloture({ an: AN, charges: [ligne], recettes: [], superSimplifiee: true });
  assert.equal(d.ecritures.length, 0, 'dispense (BOI-BIC-DECLA-30-20-20 § 260-270)');
  assert.ok(d.infos.some((x) => /super-simplifiée/.test(x)));
  const n = ecrituresCloture({ an: AN, charges: [ligne], recettes: [] });
  assert.ok(n.infos.some((x) => /règle générale/.test(x)), 'option inconnue : règle générale dite');
});

test('487 : part d\'un loyer encaissé qui court sur l\'année suivante sort du résultat', () => {
  const c = ecrituresCloture({ an: AN, charges: [], recettes: [rc({ Date: '2031-12-20', Objet: 'Loyer du 01/12/2031 au 31/01/2032', Montant: '1000' })] });
  assert.equal(c.ecritures.length, 1);
  assert.equal(c.ecritures[0].compte, '487000'); assert.equal(c.ecritures[0].montant, -50000); assert.equal(c.ecritures[0].sens, 'recette');
});

test('418 : séjour de l\'année versé l\'année suivante (registre suivant) = produit de l\'année ; sans source = à prouver', () => {
  const c = ecrituresCloture({ an: AN, charges: [], recettes: [], recettesSuivantes: [
    rc({ Date: '2032-01-05', Objet: 'Séjour du 28/12/2031 au 03/01/2032', Montant: '600' }),
    rc({ Date: '2032-01-06', Source: '', Objet: 'Séjour du 20/12/2031 au 22/12/2031', Montant: '200' }),
    rc({ Date: '2032-02-05', Objet: 'Séjour du 10/01/2032 au 12/01/2032', Montant: '300' })] });
  assert.equal(c.ecritures.length, 1);
  assert.equal(c.ecritures[0].compte, '418100'); assert.equal(c.ecritures[0].montant, 40000);
  assert.equal(c.aProuver.length, 1); assert.match(c.aProuver[0].motif, /source/);
  const sans = ecrituresCloture({ an: AN, charges: [], recettes: [], recettesSuivantes: null });
  assert.ok(sans.infos.some((x) => /registre 2032/i.test(x)), 'registre suivant pas encore ouvert : dit');
});

test('intérêts courus : intérêts de la 1re échéance de l\'an prochain × jours courus au 31/12, quote-part du bien', () => {
  const papiersPret = [{ fichier: 'Tableau prêt 123.pdf', numero: '123', echeances: [{ mois: '2031-12', jour: 5, interets: 9159 }, { mois: '2032-01', jour: 5, interets: 9109 }] }];
  const c = ecrituresCloture({ an: AN, charges: [], recettes: [], papiersPret, prets: [{ bien: 'Arles', numero: '123', quotePart: 1 }, { bien: 'Le Havre', numero: '999', quotePart: 0.641 }] });
  const e = c.ecritures.find((x) => x.type === 'interets_courus');
  assert.equal(e.compte, '168800'); assert.equal(e.ligne, 294); assert.equal(e.montant, Math.round(9109 * 26 / 31));
  assert.match(e.piece, /Tableau prêt 123/);
  assert.ok(c.aProuver.some((x) => x.bien === 'Le Havre' && /tableau/.test(x.motif)), 'prêt sans tableau lu : à prouver');
  const sansJour = ecrituresCloture({ an: AN, charges: [], recettes: [], papiersPret: [{ fichier: 't.pdf', numero: '123', echeances: [{ mois: '2031-12', interets: 1 }, { mois: '2032-01', interets: 1 }] }], prets: [{ bien: 'Arles', numero: '123', quotePart: 1 }] });
  assert.equal(sansJour.ecritures.length, 0); assert.match(sansJour.aProuver[0].motif, /jour/);
  assert.deepEqual(pretsDeConfig([{ nomCourt: 'Arles', quotePart: 64.1, prets: [{ numero: '1', quotePart: 'bien' }, { numero: '2', fin: '2030-12' }] }], AN), [{ bien: 'Arles', numero: '1', quotePart: 0.641 }]);
});

test('reprise : facture non parvenue de l\'an passé (FEC du cabinet) extournée au 01/01 contre la facture payée ; jamais deux fois', () => {
  const provisionsN1 = [{ fournisseur: 'Cabinet', montant: 1032, compte: '408100', source: 'grand livre 2030' }];
  const payee = ch({ Date: '2031-04-10', 'Catégorie': 'Honoraires', Fournisseur: 'Cabinet', Objet: 'Bilan 2030', 'Montant TTC': '1032', Justificatif: 'facture' });
  const c = ecrituresCloture({ an: AN, charges: [payee], recettes: [], provisionsN1 });
  const e = c.ecritures.find((x) => x.type === 'extourne');
  assert.equal(e.montant, -103200); assert.equal(e.compte, '408100'); assert.equal(e.date, '01/01/2031');
  const deja = ecrituresCloture({ an: AN, charges: [payee, ch({ Date: '2031-01-01', 'Catégorie': 'Honoraires', Fournisseur: 'Cabinet', Objet: 'Extourne FNP bilan 2030', 'Montant TTC': '-1032' })], recettes: [], provisionsN1 });
  assert.equal(deja.ecritures.length, 0, 'extourne déjà écrite à la main dans le registre');
  assert.deepEqual(deja.effetALaMain, { charges: -103200, recettes: 0 }, 'D386 : extourne à la main gardée à part (sans argent) pour les flux de l’exploitant');
  assert.deepEqual(c.effetALaMain, { charges: 0, recettes: 0 });
  const sansFacture = ecrituresCloture({ an: AN, charges: [], recettes: [], provisionsN1 });
  assert.equal(sansFacture.ecritures.length, 0); assert.ok(sansFacture.infos.some((x) => /Cabinet/.test(x)));
});

test('reprise : fin d\'année passée par l\'appli l\'an dernier = chaque écriture extournée au 01/01', () => {
  const n1 = ecrituresCloture({ an: AN - 1, charges: [ch({ Date: '2030-12-10', Traitement: 'À venir', Justificatif: 'Facture 9' })], recettes: [] });
  const c = ecrituresCloture({ an: AN, charges: [], recettes: [], clotureN1: n1 });
  assert.equal(c.ecritures.length, 1);
  assert.equal(c.ecritures[0].type, 'extourne'); assert.equal(c.ecritures[0].montant, -30000); assert.equal(c.ecritures[0].date, '01/01/2031');
});

test('calculerChiffres : écritures dans les totaux, la liasse, le second moteur et l\'autocontrôle restent justes', () => {
  const charges = [ch({ Date: '2031-12-10', Traitement: 'À venir', Justificatif: 'Facture 12' }), ch({ Date: '2031-03-01', 'Montant TTC': '100' })];
  const recettes = [rc({ Date: '2031-12-20', Objet: 'Loyer du 01/12/2031 au 31/01/2032', Montant: '1000' }), rc({ Date: '2031-05-02', Montant: '500' })];
  const sans = calculerChiffres({ an: AN, charges, recettes, amortissements: [], reports: [] });
  const avec = calculerChiffres({ an: AN, charges, recettes, amortissements: [], reports: [], cloture: { recettesSuivantes: [] } });
  assert.equal(avec.total.charges, sans.total.charges + 30000);
  assert.equal(avec.total.recettes, sans.total.recettes - 50000);
  assert.equal(avec.parLigne[242], sans.parLigne[242] + 30000);
  assert.equal(avec.fiscal.avant ?? avec.total.avantAmort, avec.total.recettes - avec.total.charges);
  assert.deepEqual(avec.erreurs, []);
  assert.deepEqual(autocontroleChiffres(avec).anomalies, []);
  assert.deepEqual(deuxiemeMoteur({ charges, recettes, amortissements: [], an: AN }, avec).constats, []);
  const a = avec.biens.find((b) => b.nom === 'Arles');
  // mêmes contrôles que la liasse (api/_lmnp_liasse.js) : la liste des lignes fait le total
  assert.equal(a.lignesRecettes.filter((x) => x.compte).reduce((s, x) => s + x.montant, 0), a.recettes);
  assert.equal(a.lignesCharges.reduce((s, x) => s + x.deductible, 0), a.charges);
  assert.ok(avec.cloture && avec.cloture.ecritures.length === 2);
  assert.equal(sans.cloture, undefined, 'sans option (année close, autre appel) : rien ne change');
});

test('trésorerie : les écritures de fin d\'année n\'y entrent jamais (aucun argent), le résultat les garde', () => {
  const charges = [ch({ Date: '2031-01-10', Traitement: 'À venir', Justificatif: 'Facture 12' })];
  const recettes = [rc({ Date: '2031-01-20', Objet: 'Loyer du 01/01/2031 au 28/02/2031', Montant: '1000' })];
  const avec = calculerChiffres({ an: AN, charges, recettes, amortissements: [], reports: [], cloture: {} });
  const sans = calculerChiffres({ an: AN, charges, recettes, amortissements: [], reports: [] });
  const t = (c) => cashflowLMNP({ an: AN, aujourdhui: '2032-02-01', biens: c.biens, config: c.biens.map((b) => ({ nomCourt: b.nom, prets: [] })), pointage: { lignes: [] } });
  const A = t(avec), S = t(sans);
  for (const k of ['loyers', 'depenses', 'pret', 'impots', 'reste']) assert.equal(A.total[k], S.total[k], `trésorerie (${k}) identique avec ou sans écritures de fin d'année`);
  assert.notEqual(avec.total.charges, sans.total.charges);
});

test('FEC : écriture de fin d\'année passée contre son compte (408, 487…), jamais contre le compte de l\'exploitant', () => {
  const charges = [ch({ Date: '2031-12-10', Traitement: 'À venir', Justificatif: 'Facture 12' })];
  const c = calculerChiffres({ an: AN, charges, recettes: [], amortissements: [], reports: [], cloture: {} });
  const f = ecrituresLMNP({ ch: c, an: AN });
  const e = f.ecritures.find((x) => x.lignes.some((l) => l.compte === '408100'));
  assert.ok(e, 'écriture 408 dans le FEC');
  assert.equal(e.date, '2031-12-31');
  assert.ok(!e.lignes.some((l) => l.compte.startsWith('108')));
  assert.ok(f.controles.every((x) => x.ok), JSON.stringify(f.controles.filter((x) => !x.ok)));
});

testD('intérêts courus sur un vrai tableau de la banque (BRED, rectificatif) : jour et intérêts lus, rien supposé', async () => {
  const fs = await import('node:fs');
  const { lirePapierPret, papiersPretValides } = await import('../api/_pret_papier.js');
  const papier = lirePapierPret(donnee('prets/bred-rectif-06146137.txt', 'utf8'));
  const [valide] = papiersPretValides([{ fichier: 'bred.pdf', ...papier }]);
  const dec = valide.echeances.find((e) => e.mois === '2026-12'), jan = valide.echeances.find((e) => e.mois === '2027-01');
  assert.equal(dec.jour, 5, 'jour gardé par papiersPretValides (Pointage bancaire.json)');
  const c = ecrituresCloture({ an: 2026, papiersPret: [valide], prets: [{ bien: 'Saint-Maurice', numero: '06146137', quotePart: 0.641 }] });
  assert.equal(c.ecritures.length, 1);
  assert.equal(c.ecritures[0].montant, Math.round(jan.interets * 0.641 * 26 / 31));
  // lettre de pause sans colonne intérêts : à prouver, jamais un 0
  const pause = lirePapierPret(donnee('prets/ca-pause-2512919.txt', 'utf8'));
  const p = ecrituresCloture({ an: 2026, papiersPret: [{ fichier: 'pause.pdf', ...pause }], prets: [{ bien: 'Courbevoie', numero: '00002512919', quotePart: 1 }] });
  assert.equal(p.ecritures.length, 0); assert.equal(p.aProuver.length, 1);
});

test('relecture D260 : pièce « À venir » refusée, colonne Période lue, extourne manuelle de l\'an passé jamais doublée, provision ambiguë à vérifier', () => {
  const a = ecrituresCloture({ an: AN, charges: [ch({ Date: '2031-12-10', Traitement: 'À venir', Justificatif: 'À venir' }), ch({ Date: '2031-12-11', Traitement: 'À venir', Justificatif: 'en attente' })], recettes: [] });
  assert.equal(a.ecritures.length, 0); assert.equal(a.aProuver.length, 2);
  const avoir = ecrituresCloture({ an: AN, charges: [ch({ Date: '2031-12-10', Traitement: 'À venir', Justificatif: 'Avoir 7', 'Montant TTC': '-50' })], recettes: [] });
  assert.equal(avoir.ecritures.length, 0); assert.match(avoir.aProuver[0].motif, /avoir/);
  const p = ecrituresCloture({ an: AN, charges: [ch({ Date: '2031-07-01', 'Catégorie': 'Assurance', Objet: 'PNO', 'Période': '01/07/2031 - 30/06/2032', 'Montant TTC': '1200' })], recettes: [] });
  assert.equal(p.ecritures[0].montant, -59672);
  const n1 = ecrituresCloture({ an: AN - 1, charges: [ch({ Date: '2030-12-10', Traitement: 'À venir', Justificatif: 'Facture 9' })], recettes: [] });
  const manuelle = ch({ Date: '2031-01-01', Objet: 'Extourne charge à payer 2030', 'Montant TTC': '-300' });
  const c = ecrituresCloture({ an: AN, charges: [manuelle], recettes: [], clotureN1: n1 });
  assert.equal(c.ecritures.length, 0, 'extourne déjà écrite à la main : pas une 2e fois');
  assert.equal(c.effetALaMain.charges, n1.ecritures.reduce((t, x) => t - x.montant, 0), 'D386 : écriture de fin d’année écrite à la main = sans argent, gardée à part');
  const prov = [{ fournisseur: 'Cabinet', montant: 100, compte: '408100' }];
  const deux = ecrituresCloture({ an: AN, charges: [ch({ Fournisseur: 'Cabinet', 'Montant TTC': '100' }), ch({ Date: '2031-07-10', Fournisseur: 'Cabinet', 'Montant TTC': '100' })], recettes: [], provisionsN1: prov });
  assert.equal(deux.ecritures.length, 0); assert.match(deux.aProuver[0].motif, /laquelle/);
  const autre = ecrituresCloture({ an: AN, charges: [ch({ Fournisseur: 'Cabinet', 'Montant TTC': '60' })], recettes: [], provisionsN1: prov });
  assert.equal(autre.ecritures.length, 0); assert.equal(autre.provisionsReprises.length, 0, 'pas reprise : reste au contrôle « provision redéduite »');
});

test('2e relecture D260 : « payée par » n\'est pas un PAR, une date n\'est pas une pièce, provision ambiguë gardée au contrôle', async () => {
  const { vraiePiece } = await import('../api/_lmnp_cloture.js');
  for (const x of ['Demandée le 03/01/2032', 'pas encore reçue 2032', 'relance 15/01', 'Attente facture 2032', '12', 'À venir', '']) assert.equal(vraiePiece(x), false, x);
  for (const x of ['Facture 12', 'Facture syndic n° 12 du 10/12/2031', 'FA-2031-0457', 'SFR 12345678', 'facture.pdf']) assert.equal(vraiePiece(x), true, x);
  const sfr = ecrituresCloture({ an: AN, charges: [ch({ Date: '2031-12-10', Fournisseur: 'SFR', Traitement: 'À venir', Justificatif: 'Facture 12345', 'Montant TTC': '30' }), ch({ Date: '2031-11-10', Fournisseur: 'SFR', Objet: 'payée par prélèvement', 'Montant TTC': '30' })], recettes: [] });
  assert.equal(sfr.ecritures.length, 1, '« payée par » ne fait pas croire à une écriture déjà passée');
  const par = ecrituresCloture({ an: AN, recettes: [rc({ Date: '2031-11-02', Objet: 'Versement par Airbnb', Montant: '300' })], recettesSuivantes: [rc({ Date: '2032-01-05', Objet: 'Séjour du 20/12/2031 au 23/12/2031', Montant: '300' })] });
  assert.equal(par.ecritures.length, 1);
  const prov = [{ fournisseur: 'Cabinet', montant: 100, compte: '408100' }];
  const deux = ecrituresCloture({ an: AN, charges: [ch({ Fournisseur: 'Cabinet', 'Montant TTC': '100' }), ch({ Date: '2031-07-10', Fournisseur: 'Cabinet', 'Montant TTC': '100' })], recettes: [], provisionsN1: prov });
  assert.equal(deux.provisionsReprises.length, 0, 'ambiguë : reste au contrôle bloquant');
});

test('feuille de saisie : la source des cases du bilan est celle du 2033-A calculé (D234, liasse.a.source), plus « Bilan N » en dur', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(src, /bilan: liasse\.a && liasse\.a\.source \? \[\{ nom: String\(liasse\.a\.source\) \}\]/);
});

test('bilan 2033-A (fil G2) : chiffresLMNP passe à la liasse les 408 et 418 de fin d\'année et les papiers de prêt', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(src, /inventaire: \{ papiersPret: cloture \? cloture\.papiersPret : null, fournisseurs: solde\('charge_a_payer'\), fournisseurs401: null.*clients: solde\('produit_a_recevoir'\)/);
  // D244 (fil G1) : disponibilités = soldes du 31/12 lus sur les relevés des années N et N + 1 (relevé de décembre reçu en janvier)
  assert.match(src, /\[an, an \+ 1\]\.map\(\(a\) => pointageDe\(a\)[\s\S]*?disponibilitesLMNP\(/);
  assert.match(src, /disponibilites: dispo\.inventaire, apports: null, prelevements: null/);
});
