// 07/12/2026 (COL21, reste) : la facture en devise est rapprochée dans le pointage bancaire des sociétés (un seul débit à ±3 %
// au taux moyen de l'année, date proche, même tiers ; plusieurs = question ; aucun = manque), taux BCE officiel pour une année
// finie (config/taux-bce.json), estimé sinon (« à confirmer »), et facture dont le fichier a disparu plus listée comme contrôlée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jugerDebitsSociete, rapprocherFacturesDevise, fichierBanque } from '../api/_banque_societe.js';
import { tauxInfo, rapprocherDevise, marquerDisparus, controlerFacture, BCE, CONFIG } from '../api/_facture_controle.js';
import { debitsSociete, SOCIETES } from '../api/_gestion.js';

const MAINTENANT = Date.parse('2026-12-07T12:00:00Z');
const op = (date, libelle, montant) => ({ compte: '512001', date, libelle, montant, sens: 'debit' });
const ctl = (id, o = {}) => ({ id, nom: `${id}.pdf`, societe: 'fci', devise: 'USD', montant_devise: 20, annee: 2025, fournisseur: 'Anthropic', alertes: [], infos: [], ...o });
const juger = (operations, fichiers, controles, o = {}) => jugerDebitsSociete({ operations, fichiers, controles, maintenant: MAINTENANT, ...o });
const ligne = (r, libelle) => r.lignes.find((l) => l.libelle === libelle);
// 20 $ au taux BCE 2025 (1 € = 1,1299831372549 $) = 17,70 €
const FACT = { id: 'a1', nom: '2025-03-05 Anthropic invoice.pdf' };

test('taux : moyenne BCE officielle pour une année finie, sans arrondi ; année en cours ou non publiée = estimé', () => {
  const t25 = tauxInfo('USD', 2025, { anCourant: 2026 });
  assert.equal(t25.estime, false);
  assert.equal(t25.taux, 1 / BCE.annees['2025'].USD, 'taux = 1/x exact, sans perte de précision');
  assert.match(t25.source, /BCE 2025/);
  assert.ok(BCE.source && BCE.releveLe && BCE.url, 'source et date du relevé écrites dans config/taux-bce.json');
  const t26 = tauxInfo('USD', 2026, { anCourant: 2026 });
  assert.equal(t26.estime, true, 'année pas finie : estimé');
  assert.equal(t26.taux, CONFIG.devises.taux.USD['2026']);
  assert.equal(tauxInfo('USD', 2026, { anCourant: 2027 }).estime, true, 'année finie mais moyenne pas encore dans le fichier : estimé');
  assert.equal(tauxInfo('USD', 2025, { anCourant: 2025, bce: BCE }).estime, true, 'moyenne présente mais année pas finie : estimé');
  assert.equal(tauxInfo('XYZ', 2025).taux, null);
});

test('un seul débit à ±3 % au taux de l’année, même fournisseur, date proche : facture rapprochée, débit justifié par sa devise', () => {
  const r = juger([op('2025-03-06', 'Carte X1234 Anthropic', 17.85), op('2025-03-07', 'Carte X1234 Leroy Merlin', 17.80)], [FACT], [ctl('a1')], { an: 2025 });
  assert.equal(r.facturesDevise.length, 1);
  const f = r.facturesDevise[0];
  assert.equal(f.statut, 'rapprochée');
  assert.equal(f.debit, 'banque|512001|2025-03-06|17.85');
  assert.equal(f.attendu, 17.7);
  assert.equal(f.aConfirmer, undefined, 'moyenne BCE : rapprochement sûr');
  const l = ligne(r, 'Carte X1234 Anthropic');
  assert.equal(l.statut, 'justifié');
  assert.equal(l.justif, FACT.nom);
  assert.equal(l.approx, undefined);
  assert.deepEqual([l.devise.montant, l.devise.devise], [20, 'USD'], 'montant et devise d’origine gardés');
  assert.equal(ligne(r, 'Carte X1234 Leroy Merlin').statut, 'à justifier', 'autre tiers : jamais pris même au bon montant');
});

test('plusieurs débits possibles : question avec les débits, aucun choix deviné', () => {
  const r = juger([op('2025-03-06', 'Carte Anthropic', 17.85), op('2025-03-20', 'Carte Anthropic', 17.6)], [FACT], [ctl('a1')], { an: 2025 });
  const f = r.facturesDevise[0];
  assert.equal(f.statut, 'question');
  assert.equal(f.debits.length, 2);
  assert.ok(r.lignes.every((l) => l.statut === 'à justifier'), 'les deux débits restent à justifier');
});

test('aucun débit à ±3 % : manque, et la facture en devise n’est jamais prise par son nom ni comme des euros', () => {
  const r = juger([op('2025-03-06', 'Carte Anthropic', 18.4)], [FACT], [ctl('a1')], { an: 2025 }); // 18,40 € = +3,96 %
  assert.equal(r.facturesDevise[0].statut, 'manque');
  assert.equal(ligne(r, 'Carte Anthropic').statut, 'à justifier', 'sans le contrôle, le nom « Anthropic » l’aurait justifié « approx »');
  const sans = juger([op('2025-03-06', 'Carte Anthropic', 18.4)], [FACT], null, { an: 2025 });
  assert.equal(ligne(sans, 'Carte Anthropic').statut, 'justifié', 'témoin : rapprochement par le nom sans contrôle');
  const loin = juger([op('2025-06-30', 'Carte Anthropic', 17.7)], [FACT], [ctl('a1')], { an: 2025 });
  assert.equal(loin.facturesDevise[0].statut, 'manque', 'débit hors de la fenêtre de la facture (7 j avant, 45 j après)');
});

test('un débit visé par deux factures en devise : question pour chacune, débit laissé à justifier', () => {
  const f2 = { id: 'a2', nom: '2025-03-04 Anthropic receipt.pdf' };
  const r = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [FACT, f2], [ctl('a1'), ctl('a2')], { an: 2025 });
  assert.deepEqual(r.facturesDevise.map((x) => x.statut), ['question', 'question']);
  assert.match(r.facturesDevise[0].raison, /autre facture/);
  assert.equal(r.lignes[0].statut, 'à justifier');
});

test('taux estimé (année en cours) : rapproché à ±3 % mais « à confirmer », jamais au-delà de ±3 %', () => {
  const f = { id: 'b1', nom: '2026-03-05 OpenAI invoice.pdf' };
  const c = ctl('b1', { annee: 2026, fournisseur: 'OpenAI' }); // 20 $ × 0,86 (estimé) = 17,20 €
  const r = juger([op('2026-03-06', 'Carte Openai', 17.5)], [f], [c], { an: 2026 });
  assert.equal(r.facturesDevise[0].statut, 'rapprochée');
  assert.equal(r.facturesDevise[0].aConfirmer, true);
  assert.equal(r.lignes[0].approx, true);
  assert.match(r.lignes[0].raisonApprox, /estimé.*à confirmer/);
  const hors = juger([op('2026-03-06', 'Carte Openai', 17.75)], [f], [c], { an: 2026 }); // +3,2 %
  assert.equal(hors.facturesDevise[0].statut, 'manque');
  assert.equal(hors.lignes[0].statut, 'à justifier');
  assert.equal(rapprocherDevise({ montant: 20, devise: 'USD', annee: 2026 }, 17.75).ok, false);
});

test('date de la facture : nom d’abord, sinon date du XML ou mois de la fiche ; aucune = question', () => {
  const f = { id: 'c1', nom: 'Anthropic invoice.pdf' };
  const xml = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [f], [ctl('c1', { date: '2025-03-05' })], { an: 2025 });
  assert.equal(xml.facturesDevise[0].statut, 'rapprochée');
  const mois = juger([op('2025-03-26', 'Carte Anthropic', 17.7)], [f], [ctl('c1', { periode: '2025-03' })], { an: 2025 });
  assert.equal(mois.facturesDevise[0].statut, 'rapprochée');
  const rien = juger([op('2025-03-06', 'Carte Anthropic', 17.7)], [f], [ctl('c1')], { an: 2025 });
  assert.equal(rien.facturesDevise[0].statut, 'question');
  assert.match(rien.facturesDevise[0].raison, /date de la facture non lue/);
  const sansMontant = rapprocherFacturesDevise([], [{ f: fichierBanque(FACT), c: ctl('a1', { montant_devise: null }) }]);
  assert.equal(sansMontant[0].statut, 'question', 'montant en devise non lu : question, jamais un chiffre deviné');
});

test('le contrôle garde fournisseur, date du XML et mois de la fiche pour le pointage', () => {
  const c = controlerFacture({ texte: 'Invoice\nBill to: FCI Consulting\nTotal $20.00', bien: 'fci:frais', fournisseur: 'Anthropic', annee: 2025, periode: '2025-03', facture: null });
  assert.deepEqual([c.fournisseur, c.date, c.periode, c.devise, c.montant_devise], ['Anthropic', null, '2025-03', 'USD', 20]);
  assert.ok(c.infos.some((i) => /moyenne BCE.*pointage bancaire/.test(i)), c.infos.join(' | '));
});

test('fichier disparu : contrôle d’un fichier absent des dossiers de l’année (tous lus) = « fichier disparu », plus listé comme contrôlé', () => {
  const controles = [ctl('a1', { devise: 'EUR' }), ctl('zz', { devise: 'EUR', nom: 'vieille facture.pdf', alertes: ['à refaire au nom de FCI Consulting'] }), ctl('autre-an', { annee: 2024 })];
  const r = juger([], [FACT], controles, { an: 2025, listeComplete: true });
  assert.deepEqual(r.facturesDisparues, [{ id: 'zz', nom: 'vieille facture.pdf' }], 'seulement l’année jugée');
  assert.equal(juger([], [FACT], controles, { an: 2025, listeComplete: false }).facturesDisparues, undefined, 'un dossier non lu : rien n’est déclaré disparu');
  const m = marquerDisparus([{ id: 'zz', fichier: 'vieille facture.pdf', alertes: ['à refaire'] }, { id: 'a1', fichier: 'x', alertes: ['y'] }], r.facturesDisparues);
  assert.deepEqual(m.controles.map((c) => c.id), ['a1']);
  assert.deepEqual(m.disparues, [{ fichier: 'vieille facture.pdf', statut: 'fichier disparu' }]);
});

test('pointage des sociétés : contrôles non lus = dit, jamais tu', async () => {
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const texte = 'Ancien solde créditeur au 30.06.2026 100,00\n28.07 28.07 Prlv Paypal Openai 23,00 ¨\nTotal des opérations 23,00\nNouveau solde créditeur au 31.07.2026 77,00';
  const lire = async () => ({ 512001: [{ nom: '2026-07 cc.pdf', texte }] });
  const { erreurs } = await debitsSociete('t', fci, 2026, new Map(), {}, lire, { controles: async () => { throw new Error('Supabase a répondu 503'); } });
  assert.ok(erreurs.some((e) => /factures en devise non rapprochées.*503/.test(e)), erreurs.join(' | '));
});
