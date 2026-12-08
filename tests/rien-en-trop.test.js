// COL18 (06/12/2026, DC11) : « rien en trop ». Chaque facture rangée chez une société ou un bien a un paiement trouvé (débit,
// PayPal, ligne de note de frais) ou une décision (« payée par l'ancienne société », « doublon », « pas encore payée ») ;
// sinon une question. Critère : une facture fictive sans débit est signalée ; une facture payée de sa poche passe dans la note de frais.
// Relecture du 06/12 : un paiement exige le même montant ET le même tiers (V5) ; un débit déjà décidé n'est ni pris ni réécrit (COL16).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../api/_rien_en_trop.js';
import { ventiler, noteDeFrais } from '../robots/depenses.mjs';
import { questionClaire } from '../api/_coeur/api.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';

const AUJ = '2026-12-06';
const fiche = (id, o) => ({ id, nom: `${id}.pdf`, dossier: 'FCI/214 - Factures fournisseurs et frais/FRAIS 2026', bien: 'fci:frais', type_doc: 'note', confiance: 0.9, erreur: null, ...o });
const deb = (compte, date, montant, libelle, o = {}) => ({ cle: `${compte}|${date}|${montant.toFixed(2).replace('.', ',')}`, compte, date, montant, libelle, sens: 'debit', statut: 'à justifier', ...o });
// débits de repère : chaque compte est pointé jusqu'à fin novembre
const pointage = (lignes, depenses = []) => ({ lignes: [...lignes, ...['FCI', 'SG', 'N26', 'LCL'].map((c) => deb(c, '2026-11-30', 1, 'frais'))], depenses: { lignes: depenses } });

test('critère : une facture fictive sans débit est signalée par une question (une seule, réponse gardée)', async () => {
  const f = fiche('F1', { nom: '2026-03-10 Facture Fictive 123,45 €.pdf', fournisseur: 'Fictive SARL', montant_centimes: 12345 });
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-03-12', 99, 'AUTRE')]), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'sans paiement');
  const [q] = R.questionsRienEnTrop(r.verdicts, 2026);
  assert.equal(q.cle, 'rien-en-trop:paiement:F1');
  assert.match(q.texte, /Fictive SARL de 123,45 € du 10\/03\/2026 \(FCI\) : je ne trouve pas son paiement\. Payée par l'ancienne société, doublon, ou pas encore payée \?/);
  assert.deepEqual(q.action, { type: 'rien_en_trop', genre: 'paiement', piece: 'F1', nom: f.nom, an: 2026, dest: 'FCI' });
  assert.ok(questionClaire({ titre: q.contexte.titre, sous: q.contexte.sous, oui: q.contexte.oui, non: q.contexte.non }));
  const etat = new Map(), poses = [];
  const o = { an: 2026, auj: AUJ, etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, poser: async (x) => { poses.push(x.cle); return { nouvelle: true }; } };
  assert.equal((await R.poserRienEnTrop(r.verdicts, o)).posees, 1);
  assert.equal((await R.poserRienEnTrop(r.verdicts, o)).posees, 0);
  assert.deepEqual(poses, ['rien-en-trop:paiement:F1']);
  assert.deepEqual(etat.get('veille-quota'), { jour: AUJ, n: 1 });
  await R.repondreRienEnTrop(q.action, 'Doublon', { etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, aujourdhui: AUJ });
  const dec = etat.get(R.CLE_DECISIONS);
  assert.equal(dec['rien-en-trop:paiement:F1'].decision, 'doublon');
  const r2 = R.rienEnTrop({ fiches: [f], pointage: pointage([]), decisions: dec, an: 2026, aujourdhui: AUJ });
  assert.equal(r2.verdicts[0].statut, 'décidé');
  assert.deepEqual(R.questionsRienEnTrop(r2.verdicts, 2026), []);
});

test('tiers concordant (V5) : un 12,00 € quelconque ne paie pas une facture Splashtop ; le débit Splashtop, si', () => {
  const f = fiche('SP', { nom: '2026-04-02 Facture Splashtop 12,00 €.pdf', fournisseur: 'Splashtop Inc.', montant_centimes: 1200 });
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-04-03', 12, 'CB BOULANGERIE DU COIN')]), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'sans paiement');
  const ok = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-04-03', 12, 'CB BOULANGERIE DU COIN'), deb('FCI', '2026-04-05', 12, 'PAYPAL *SPLASHTOP 4029357733')]), an: 2026, aujourdhui: AUJ });
  assert.equal(ok.verdicts[0].statut, 'débit');
  assert.equal(ok.verdicts[0].preuve.date, '2026-04-05');
  // même tiers, autre montant (frais, acompte) : rien d'affirmé, rien demandé
  const autre = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-04-05', 12.36, 'CB SPLASHTOP')]), an: 2026, aujourdhui: AUJ });
  assert.equal(autre.verdicts[0].statut, 'tiers sans montant');
  assert.deepEqual(R.questionsRienEnTrop(autre.verdicts, 2026), []);
  assert.equal(R.tiersConcorde('OVH SAS', 'PRLV SEPA OVH SAS'), true);
  assert.equal(R.tiersConcorde('OVH SAS', 'PRLV SEPA FREE MOBILE'), false);
  assert.equal(R.tiersConcorde(null, 'CB SPLASHTOP'), false);
});

test('critère : une facture payée de sa poche passe dans la note de frais (et rien n\'est demandé)', () => {
  const nom = '2026-11-03 Facture Hostinger 31,40 €.pdf';
  const f = fiche('H1', { nom, fournisseur: 'Hostinger', montant_centimes: 3140 });
  const ops = [deb('SG', '2026-11-04', 31.4, 'CB HOSTINGER')];
  const lignes = ventiler(ops, [], { FCI: { comptes: /^FCI/, justifs: [`FCI/214 - Factures fournisseurs et frais/FRAIS 2026/${nom}`] }, Chelsy: { comptes: /^Chelsy/, justifs: [] } });
  const n = noteDeFrais(lignes, 'FCI', '2026-11');
  assert.equal(n.items.length, 1);
  assert.equal(n.items[0].justificatif, 'OK');
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage(ops, lignes), an: 2026, aujourdhui: '2027-02-01' });
  assert.equal(r.verdicts[0].statut, 'note de frais');
  // même nom rangé dans un AUTRE dossier : pas cette pièce
  const ailleurs = R.rienEnTrop({ fiches: [{ ...f, id: 'H1b', dossier: 'Chelsy/224 - Factures et frais', bien: 'chelsy:comptes' }], pointage: pointage([], lignes), an: 2026, aujourdhui: '2027-02-01' });
  assert.notEqual(ailleurs.verdicts[0].statut, 'note de frais');
});

test('payée de ta poche hors note de frais : question « je l’ajoute ? » ; Oui = décision du pointage, jamais sur un débit déjà décidé', async () => {
  const f = fiche('H2', { nom: '2026-06-01 Facture OVH 12,99 €.pdf', fournisseur: 'OVH', montant_centimes: 1299 });
  const ops = [deb('N26', '2026-06-20', 12.99, 'CB OVH SAS')]; // 19 jours après : hors des 10 jours de ventiler
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage(ops), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'hors note de frais');
  const [q] = R.questionsRienEnTrop(r.verdicts, 2026);
  assert.equal(q.cle, 'rien-en-trop:ndf:H2');
  assert.equal(q.action.debit, 'N26|2026-06-20|12,99');
  const etat = new Map(), appels = [];
  const deps = { etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, jeton: async () => 'at', decisionsPointage: async () => ({}), deciderPointage: async (...a) => { appels.push(a.slice(1)); return { ok: true }; } };
  await R.repondreRienEnTrop(q.action, 'Oui', deps);
  assert.deepEqual(appels, [[2026, 'N26|2026-06-20|12,99', 'fci: facture OVH']]);
  assert.equal(etat.get(R.CLE_DECISIONS)['rien-en-trop:ndf:H2'].decision, 'note de frais');
  // débit décidé entre-temps (« perso ») : jamais réécrit
  appels.length = 0;
  const x = await R.repondreRienEnTrop(q.action, 'Oui', { ...deps, decisionsPointage: async () => ({ 'N26|2026-06-20|12,99': 'perso' }) });
  assert.deepEqual(appels, []);
  assert.equal(x.deja, 'perso');
  // refus d'écriture : erreur (la question est rendue), rien gardé
  const etat2 = new Map();
  await assert.rejects(R.repondreRienEnTrop(q.action, 'Oui', { ...deps, etatLire: async (k) => etat2.get(k), etatEcrire: async (k, v) => { etat2.set(k, v); }, deciderPointage: async () => ({ erreur: 'décision illisible' }) }), /décision illisible/);
  assert.equal(etat2.size, 0);
});

test('un débit qui a déjà une décision (statut ou fichier des décisions) n’est jamais candidat', () => {
  const f = fiche('DD', { nom: '2026-06-01 Facture OVH 12,99 €.pdf', fournisseur: 'OVH', montant_centimes: 1299 });
  const parStatut = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('N26', '2026-06-03', 12.99, 'CB OVH', { statut: 'décidé', raison: 'perso' })]), an: 2026, aujourdhui: AUJ });
  assert.equal(parStatut.verdicts[0].statut, 'sans paiement');
  const parFichier = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('N26', '2026-06-03', 12.99, 'CB OVH')]), decisionsPointage: { 'N26|2026-06-03|12,99': 'perso' }, an: 2026, aujourdhui: AUJ });
  assert.equal(parFichier.verdicts[0].statut, 'sans paiement');
  assert.deepEqual(R.questionsRienEnTrop(parFichier.verdicts, 2026).map((q) => q.action.genre), ['paiement']);
});

test('« Oui » puis nuit suivante : le débit décidé « fci: facture OVH » paie la facture en lecture seule, plus de question', () => {
  const f = fiche('H3', { nom: '2026-06-01 Facture OVH 12,99 €.pdf', fournisseur: 'OVH', montant_centimes: 1299 });
  const cle = 'N26|2026-06-20|12,99';
  // juste après le « Oui » : décision écrite, robot pas encore repassé (la ligne garde son ancien statut)
  const avant = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('N26', '2026-06-20', 12.99, 'CB OVH SAS')]), decisionsPointage: { [cle]: 'fci: facture OVH' }, an: 2026, aujourdhui: AUJ });
  assert.equal(avant.verdicts[0].statut, 'note de frais');
  assert.equal(avant.verdicts[0].preuve.decide, true);
  // robot repassé : ligne « décidé », ligne de note de frais FCI sans justificatif trouvé
  const apres = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('N26', '2026-06-20', 12.99, 'CB OVH SAS', { statut: 'décidé', raison: 'fci: facture OVH' })], [{ cle, compte: 'N26', date: '2026-06-20', montant: 12.99, libelle: 'CB OVH SAS', societe: 'FCI', paye: 'perso', statut: 'à justifier' }]),
    decisionsPointage: { [cle]: 'fci: facture OVH' }, an: 2026, aujourdhui: AUJ });
  assert.equal(apres.verdicts[0].statut, 'note de frais');
  assert.deepEqual(R.questionsRienEnTrop([...avant.verdicts, ...apres.verdicts], 2026), []);
  // décision vers une autre destination (Chelsy, perso) : ne paie pas une facture FCI
  assert.equal(R.rienEnTrop({ fiches: [f], pointage: pointage([deb('N26', '2026-06-20', 12.99, 'CB OVH SAS')]), decisionsPointage: { [cle]: 'chelsy: x' }, an: 2026, aujourdhui: AUJ }).verdicts[0].statut, 'sans paiement');
});

test('course Bolt passée FCI par défaut (pointage) : elle paie la facture Bolt FCI, sans question ; LMNP décidé paie une facture du bien', () => {
  const f = fiche('BO', { nom: '2026-09-12 Reçu Bolt 18,40 €.pdf', fournisseur: 'Bolt Operations OÜ', montant_centimes: 1840 });
  const l = deb('SG', '2026-09-12', 18.4, 'CB BOLT.EU/O/2609', { statut: 'décidé', raison: 'FCI par défaut (course Bolt ou Uber)', destination: 'fci: déplacement VTC', parDefaut: true });
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage([l]), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'note de frais');
  const e = fiche('EL', { nom: '2026-03-04 Facture OHM 61,20 €.pdf', dossier: 'Arles/2026', bien: 'arles', type_doc: 'elec', fournisseur: 'OHM Énergie', montant_centimes: 6120 });
  const r2 = R.rienEnTrop({ fiches: [e], pointage: pointage([deb('N26', '2026-03-06', 61.2, 'PRLV OHM ENERGIE', { statut: 'décidé', raison: 'LMNP Arles' })]), an: 2026, aujourdhui: AUJ });
  assert.equal(r2.verdicts[0].statut, 'débit');
});

test('tiers concordant : mots entiers et significatifs seulement, alias connus (CLAUDE.AI ↔ Anthropic)', () => {
  for (const [f, l] of [['Orange Mobile', 'PRLV FREE MOBILE'], ['Free', 'CB FREEDOM INVEST'], ['Veolia Eau', 'PRLV EAU DE PARIS'], ['Apple', 'CB APPLEBEES PARIS'], ['Société Générale Assurances', 'PRLV SOCIETE GENERALE'], ['Hotel Ibis', 'CB HOTEL MERCURE'], ['Cabinet Martin', 'PRLV CABINET DUPONT'], ['Mairie de Paris', 'MAIRIE DE LYON'], ['Restaurant Le Zinc', 'CB RESTAURANT CHEZ PAUL'], ['Uber BV', 'CB UBER EATS']]) {
    assert.equal(R.tiersConcorde(f, l), false, `${f} ↔ ${l}`);
  }
  assert.equal(R.tiersConcorde('Anthropic, PBC', 'CB CLAUDE.AI SUBSCRIPTION'), true);
  assert.equal(R.tiersConcorde('Free', 'PRLV SEPA FREE TELECOM'), true);
  assert.equal(R.tiersConcorde('Veolia Eau', 'PRLV VEOLIA EAU IDF'), true);
});

test('compte sans aucun débit pointé : facture « non vérifiée » (comptée à part), jamais « récente » en silence', () => {
  const f = fiche('NV', { nom: '2026-03-01 Facture Chelsy 90,00 €.pdf', dossier: 'Chelsy/224 - Factures et frais', bien: 'chelsy:comptes', fournisseur: 'Fideliance', montant_centimes: 9000 });
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage([]), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'non vérifiée');
  assert.equal(r.compte['non vérifiée'], 1);
  assert.deepEqual(R.questionsRienEnTrop(r.verdicts, 2026), []);
});

test('paiement trouvé : débit de la société, justificatif du pointage, PayPal, facture électronique en devise ; un débit ne paie qu’une facture', () => {
  const fiches = [
    fiche('A', { nom: '2026-02-10 Facture Free 29,99 €.pdf', fournisseur: 'Free', montant_centimes: 2999 }),
    fiche('B', { nom: '2026-02-11 Facture Free bis 29,99 €.pdf', fournisseur: 'Free', montant_centimes: 2999 }),
    fiche('C', { nom: 'facture eau.pdf', dossier: 'Arles/2026', bien: 'arles', type_doc: 'eau', periode: '2026-04', montant_centimes: 4210 }),
    fiche('D', { nom: '2026-05-02 GitHub.xml', fournisseur: null, montant_centimes: null }),
    fiche('E', { nom: '2026-07-01 Facture Canva 11,99 €.pdf', dossier: 'Le Havre/2026', bien: 'lehavre', type_doc: 'facture', fournisseur: 'Canva', montant_centimes: 1199 })
  ];
  const factures = new Map([['D', { date: '2026-05-02', devise: 'USD', ttc: 20, fournisseur: 'GitHub, Inc.' }]]);
  const lignes = [deb('FCI', '2026-02-12', 29.99, 'PRLV SEPA FREE TELECOM'), deb('LCL', '2026-05-02', 42.1, 'PRLV EAU', { statut: 'justifié', justif: 'Arles/2026/facture eau.pdf' }), deb('FCI', '2026-05-03', 17.4, 'CB GITHUB')];
  const paypal = [{ cle: 'PayPal|2026-07-02|11,99', date: '2026-07-02', montant: 11.99, nom: 'Canva Pty Ltd', statut: 'à justifier' }];
  const r = R.rienEnTrop({ fiches, factures, pointage: pointage(lignes), paypal, an: 2026, aujourdhui: AUJ });
  const st = Object.fromEntries(r.verdicts.map((v) => [v.id, v.statut]));
  assert.deepEqual(st, { A: 'débit', B: 'sans paiement', C: 'débit', D: 'débit', E: 'PayPal' });
  // sans le détail XML (qg_etat facture:<id>) : ni montant ni devise, rien n'est affirmé ni demandé
  assert.equal(R.rienEnTrop({ fiches, pointage: pointage(lignes), paypal, an: 2026, aujourdhui: AUJ }).verdicts.find((v) => v.id === 'D').statut, 'sans montant');
});

test('rien pour : facture récente, pas une facture, année close, autre année, perso, sans montant, comptes pas encore pointés', async () => {
  const fiches = [
    fiche('R', { nom: '2026-11-20 Facture récente 50,00 €.pdf', fournisseur: 'X', montant_centimes: 5000 }),
    fiche('S', { nom: '2026-03-01 Relevé Qonto.pdf', bien: 'fci:banque', montant_centimes: 5000 }),
    fiche('T', { nom: '2026-03-01 Attestation Urssaf.pdf', montant_centimes: 5000 }),
    fiche('U', { nom: '2025-03-01 Facture 2025.pdf', montant_centimes: 5000 }),
    fiche('V', { nom: '2026-03-01 Facture perso.pdf', bien: 'perso:justificatifs', montant_centimes: 5000 }),
    fiche('W', { nom: '2026-03-01 Facture sans montant.pdf', montant_centimes: null }),
    fiche('X', { nom: '2026-03-01 Contrat bail.pdf', bien: 'arles', type_doc: 'bail', montant_centimes: 5000 })
  ];
  const r = R.rienEnTrop({ fiches, pointage: pointage([]), an: 2026, aujourdhui: AUJ });
  assert.deepEqual(r.verdicts.map((v) => [v.id, v.statut]), [['W', 'sans montant'], ['R', 'récente']]);
  assert.deepEqual(R.questionsRienEnTrop(r.verdicts, 2026), []);
  assert.equal(R.rienEnTrop({ fiches, pointage: pointage([]), an: 2025, aujourdhui: AUJ, closes: { 2025: 'close' } }).close, 'close');
  // dernier débit pointé PAR COMPTE : FCI pointé jusqu'au 31/05 seulement (même si un compte perso va plus loin) : la facture FCI du 01/05 attend
  const p = { lignes: [deb('FCI', '2026-05-31', 1, 'x'), deb('SG', '2026-11-30', 1, 'x')], depenses: { lignes: [] } };
  assert.equal(R.rienEnTrop({ fiches: [fiche('Y', { nom: '2026-05-01 Facture.pdf', fournisseur: 'Y', montant_centimes: 700 })], pointage: p, an: 2026, aujourdhui: AUJ }).verdicts[0].statut, 'récente');
  assert.deepEqual(await R.rienEnTropNuit(2025, { closes: { 2025: 'close' } }), { close: 'close' });
});

test('nuit : lectures en parallèle, pointage passé au jugement PayPal, quota du jour partagé avec la veille, durées mesurées', async () => {
  const fiches = ['1', '2', '3', '4'].map((i) => fiche('Q' + i, { nom: `2026-0${i}-05 Facture ${i}.pdf`, fournisseur: 'Z' + i, montant_centimes: 1000 + Number(i) }));
  const etat = new Map([['veille-quota', { jour: AUJ, n: 2 }]]), poses = [], vu = [];
  const P = pointage([]);
  let lecturesPointage = 0;
  const r = await R.rienEnTropNuit(2026, { aujourdhui: AUJ, closes: {}, pointage: async () => { lecturesPointage++; return P; }, decisionsPointage: async () => ({}), fiches: async () => ({ fiches }),
    paypal: async (p, d) => { vu.push(p === P, d); return { lignes: [] }; },
    etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, poser: async (q) => { poses.push(q.cle); return { nouvelle: true }; } });
  assert.deepEqual(r.questions, { posees: 1, enAttente: 3 });
  assert.equal(r.compte['sans paiement'], 4);
  assert.equal(lecturesPointage, 1);
  assert.deepEqual(vu, [true, {}]);
  assert.ok(['pointage', 'fiches', 'paypal', 'total'].every((k) => typeof r.ms[k] === 'number'));
  assert.deepEqual(etat.get('veille-quota'), { jour: AUJ, n: 3 });
  assert.deepEqual(await R.rienEnTropNuit(2026, { aujourdhui: AUJ, closes: {}, pointage: async () => null, decisionsPointage: async () => ({}), fiches: async () => ({ fiches: [] }), etatLire: async () => ({}), etatEcrire: async () => {} }),
    { manque: 'pointage 2026 pas encore déposé (robot lmnp-pointage) : factures non vérifiées' }, '07/12 : un manque, pas une panne (robot de nuit pas rouge pour ça)');
  // 3e relecture : seul un fichier absent (null) est un manque ; un fichier abîmé est une erreur
  assert.deepEqual(await R.rienEnTropNuit(2026, { aujourdhui: AUJ, closes: {}, pointage: async () => ({ autre: 1 }), decisionsPointage: async () => ({}), fiches: async () => ({ fiches: [] }), etatLire: async () => ({}), etatEcrire: async () => {} }),
    { erreur: 'pointage 2026 abîmé (pas de liste de lignes) : factures non vérifiées' });
  // étape lente (PayPal) commencée avant la marge : aucune question ni alerte posée après l'heure de fin, arrêt dit
  const { avantEcriture, MARGE_ECRITURE_MS } = await import('../api/_garde.js');
  const finA = Date.now() + MARGE_ECRITURE_MS + 30, ecrits = [];
  await assert.rejects(R.rienEnTropNuit(2026, { aujourdhui: AUJ, closes: {}, pointage: async () => ({ lignes: [] }), decisionsPointage: async () => ({}), fiches: async () => ({ fiches: [] }), etatLire: async () => ({}), etatEcrire: async () => { ecrits.push('écrit'); },
    paypal: async () => { await new Promise((ok) => setTimeout(ok, 80)); return { lignes: [] }; }, poser: async () => { ecrits.push('posé'); }, signee: false, alerter: async () => { ecrits.push('alerte'); }, avant: avantEcriture(finA) }), /temps dépassé avant « questions rien en trop »/);
  assert.deepEqual(ecrits, [], 'rien écrit après l’heure de fin');
});

test('branchements : la réponse du guichet passe par l’action « rien_en_trop » ; la nuit appelle l’année en cours', async () => {
  const k = coeur({ base: baseMemoire(), aujourdhui: () => AUJ });
  await assert.rejects(k.executer({ type: 'rien_en_trop', genre: 'paiement', piece: 'P' }, 'peut-être'), /réponse attendue : ancienne société, doublon ou pas encore payée/);
  // la nuit a besoin de OneDrive et de la base : branchement vérifié dans le source
  assert.match(readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8'), /an === y \? await \(await import\('\.\/_rien_en_trop\.js'\)\)\.rienEnTropNuit\(an, \{ at, avant \}\)/);
});
