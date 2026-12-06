// COL18 (06/12/2026, DC11) : « rien en trop ». Chaque facture rangée chez une société ou un bien a un paiement trouvé (débit,
// PayPal, ligne de note de frais) ou une décision (« payée par l'ancienne société », « doublon », « pas encore payée ») ;
// sinon une question. Critère : une facture fictive sans débit est signalée ; une facture payée de sa poche passe dans la note de frais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../api/_rien_en_trop.js';
import { ventiler, noteDeFrais } from '../robots/depenses.mjs';
import { questionClaire } from '../api/_coeur/api.js';

const AUJ = '2026-12-06';
const fiche = (id, o) => ({ id, nom: `${id}.pdf`, dossier: 'X', bien: 'fci:frais', type_doc: 'note', confiance: 0.9, erreur: null, ...o });
const deb = (compte, date, montant, libelle, o = {}) => ({ cle: `${compte}|${date}|${montant.toFixed(2).replace('.', ',')}`, compte, date, montant, libelle, sens: 'debit', statut: 'à justifier', ...o });
const pointage = (lignes, depenses = []) => ({ lignes: [...lignes, deb('FCI', '2026-11-30', 1, 'frais')], depenses: { lignes: depenses } });

test('critère : une facture fictive sans débit est signalée par une question (une seule, réponse gardée)', async () => {
  const f = fiche('F1', { nom: '2026-03-10 Facture Fictive 123,45 €.pdf', fournisseur: 'Fictive SARL', montant_centimes: 12345 });
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage([deb('FCI', '2026-03-12', 99, 'AUTRE')]), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'sans paiement');
  const [q] = R.questionsRienEnTrop(r.verdicts, 2026);
  assert.equal(q.cle, 'rien-en-trop:paiement:F1');
  assert.match(q.texte, /Fictive SARL de 123,45 € du 10\/03\/2026 \(FCI\) : je ne trouve pas son paiement\. Payée par l'ancienne société, doublon, ou pas encore payée \?/);
  assert.deepEqual(q.action, { type: 'rien_en_trop', genre: 'paiement', piece: 'F1', nom: f.nom, an: 2026, dest: 'FCI' });
  assert.ok(questionClaire({ titre: q.contexte.titre, sous: q.contexte.sous, oui: q.contexte.oui, non: q.contexte.non }));
  // posée une fois ; la nuit suivante, rien de plus (clé gardée) ; le quota du jour est compté
  const etat = new Map(), poses = [];
  const o = { an: 2026, auj: AUJ, etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, poser: async (x) => { poses.push(x.cle); return { nouvelle: true }; } };
  assert.equal((await R.poserRienEnTrop(r.verdicts, o)).posees, 1);
  assert.equal((await R.poserRienEnTrop(r.verdicts, o)).posees, 0);
  assert.deepEqual(poses, ['rien-en-trop:paiement:F1']);
  assert.deepEqual(etat.get('veille-quota'), { jour: AUJ, n: 1 });
  // réponse : décision gardée, plus de question
  await R.repondreRienEnTrop(q.action, 'Doublon', { etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, aujourdhui: AUJ });
  const dec = etat.get(R.CLE_DECISIONS);
  assert.equal(dec['rien-en-trop:paiement:F1'].decision, 'doublon');
  const r2 = R.rienEnTrop({ fiches: [f], pointage: pointage([]), decisions: dec, an: 2026, aujourdhui: AUJ });
  assert.equal(r2.verdicts[0].statut, 'décidé');
  assert.deepEqual(R.questionsRienEnTrop(r2.verdicts, 2026), []);
});

test('critère : une facture payée de sa poche passe dans la note de frais (et rien n\'est demandé)', () => {
  const nom = '2026-11-03 Facture Hostinger 31,40 €.pdf';
  const f = fiche('H1', { nom, fournisseur: 'Hostinger', montant_centimes: 3140 });
  const ops = [deb('SG', '2026-11-04', 31.4, 'CB HOSTINGER')];
  const lignes = ventiler(ops, [], { FCI: { comptes: /^FCI/, justifs: [`FCI/FRAIS 2026/${nom}`] }, Chelsy: { comptes: /^Chelsy/, justifs: [] } });
  const n = noteDeFrais(lignes, 'FCI', '2026-11');
  assert.equal(n.items.length, 1);
  assert.equal(n.items[0].justificatif, 'OK');
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage(ops, lignes), an: 2026, aujourdhui: '2027-02-01' });
  assert.equal(r.verdicts[0].statut, 'note de frais');
});

test('payée de sa poche mais absente de la note de frais : question « je l’ajoute ? » ; Oui = décision du pointage', async () => {
  const f = fiche('H2', { nom: '2026-06-01 Facture OVH 12,99 €.pdf', fournisseur: 'OVH', montant_centimes: 1299 });
  const ops = [deb('N26', '2026-06-20', 12.99, 'CB OVH SAS')]; // 19 jours après : hors des 10 jours de ventiler
  const r = R.rienEnTrop({ fiches: [f], pointage: pointage(ops), an: 2026, aujourdhui: AUJ });
  assert.equal(r.verdicts[0].statut, 'hors note de frais');
  const [q] = R.questionsRienEnTrop(r.verdicts, 2026);
  assert.equal(q.cle, 'rien-en-trop:ndf:H2');
  assert.equal(q.action.debit, 'N26|2026-06-20|12,99');
  const etat = new Map(), appels = [];
  const deps = { etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, jeton: async () => 'at', deciderPointage: async (...a) => { appels.push(a.slice(1)); return { ok: true }; } };
  await R.repondreRienEnTrop(q.action, 'Oui', deps);
  assert.deepEqual(appels, [[2026, 'N26|2026-06-20|12,99', 'fci: facture OVH']]);
  assert.equal(etat.get(R.CLE_DECISIONS)['rien-en-trop:ndf:H2'].decision, 'note de frais');
  // refus d'écriture : erreur (la question est rendue), rien gardé
  const etat2 = new Map();
  await assert.rejects(R.repondreRienEnTrop(q.action, 'Oui', { ...deps, etatLire: async (k) => etat2.get(k), etatEcrire: async (k, v) => { etat2.set(k, v); }, deciderPointage: async () => ({ erreur: 'décision illisible' }) }), /décision illisible/);
  assert.equal(etat2.size, 0);
  await assert.rejects(R.repondreRienEnTrop({ ...q.action, genre: 'paiement' }, 'peut-être', deps), /réponse attendue/);
});

test('paiement trouvé : débit de la société, justificatif du pointage, PayPal, devise ; un débit ne paie qu’une facture', () => {
  const fiches = [
    fiche('A', { nom: '2026-02-10 Facture Free 29,99 €.pdf', montant_centimes: 2999 }),
    fiche('B', { nom: '2026-02-11 Facture Free bis 29,99 €.pdf', montant_centimes: 2999 }),
    fiche('C', { nom: 'facture eau.pdf', bien: 'arles', type_doc: 'eau', periode: '2026-04', montant_centimes: 4210 }),
    fiche('D', { nom: '2026-05-02 Facture GitHub.pdf', montant_centimes: null, facture: { date: '2026-05-02', devise: 'USD', ttc: 20 } }),
    fiche('E', { nom: '2026-07-01 Facture Canva 11,99 €.pdf', bien: 'lehavre', type_doc: 'facture', montant_centimes: 1199 })
  ];
  const lignes = [deb('FCI', '2026-02-12', 29.99, 'PRLV FREE'), deb('LCL Arles', '2026-05-02', 42.1, 'PRLV EAU', { statut: 'justifié', justif: 'Arles/2026/facture eau.pdf' }), deb('FCI', '2026-05-03', 17.4, 'CB GITHUB')];
  const paypal = [{ cle: 'PayPal|2026-07-02|11,99', date: '2026-07-02', montant: 11.99, nom: 'Canva', statut: 'à justifier' }];
  const r = R.rienEnTrop({ fiches, pointage: pointage(lignes), paypal, an: 2026, aujourdhui: AUJ });
  const st = Object.fromEntries(r.verdicts.map((v) => [v.id, v.statut]));
  assert.deepEqual(st, { A: 'débit', B: 'sans paiement', C: 'débit', D: 'débit', E: 'PayPal' });
});

test('rien pour : facture récente, pièce qui n’est pas une facture, année close, autre année, perso, sans montant, relevé pas encore pointé', async () => {
  const fiches = [
    fiche('R', { nom: '2026-11-20 Facture récente 50,00 €.pdf', montant_centimes: 5000 }),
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
  // dernier relevé pointé au 31/05 : une facture du 01/05 attend (son paiement peut tomber après)
  const p = { lignes: [deb('FCI', '2026-05-31', 1, 'x')], depenses: { lignes: [] } };
  assert.equal(R.rienEnTrop({ fiches: [fiche('Y', { nom: '2026-05-01 Facture.pdf', montant_centimes: 700 })], pointage: p, an: 2026, aujourdhui: AUJ }).verdicts[0].statut, 'récente');
  assert.deepEqual(await R.rienEnTropNuit(2025, { closes: { 2025: 'close' } }), { close: 'close' });
});

test('quota du jour partagé avec la veille : au plus ce qui reste, le reste attend la nuit suivante', async () => {
  const fiches = ['1', '2', '3', '4'].map((i) => fiche('Q' + i, { nom: `2026-0${i}-05 Facture ${i}.pdf`, montant_centimes: 1000 + Number(i) }));
  const etat = new Map([['veille-quota', { jour: AUJ, n: 2 }]]), poses = [];
  const r = await R.rienEnTropNuit(2026, { aujourdhui: AUJ, closes: {}, pointage: async () => pointage([]), fiches: async () => fiches, paypal: async () => ({ lignes: [] }),
    etatLire: async (k) => etat.get(k), etatEcrire: async (k, v) => { etat.set(k, v); }, poser: async (q) => { poses.push(q.cle); return { nouvelle: true }; } });
  assert.deepEqual(r.questions, { posees: 1, enAttente: 3 });
  assert.equal(r.compte['sans paiement'], 4);
  assert.deepEqual(etat.get('veille-quota'), { jour: AUJ, n: 3 });
  assert.deepEqual(await R.rienEnTropNuit(2026, { aujourdhui: AUJ, closes: {}, pointage: async () => null }), { erreur: 'pointage 2026 pas encore déposé (robot lmnp-pointage) : factures non vérifiées' });
});

test('branchements : la nuit (année en cours) et la réponse du guichet', () => {
  assert.match(readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8'), /an === y \? await \(await import\('\.\/_rien_en_trop\.js'\)\)\.rienEnTropNuit\(an, \{ at \}\)/);
  assert.match(readFileSync(new URL('../api/_coeur/index.js', import.meta.url), 'utf8'), /case 'rien_en_trop': return \(await import\('\.\.\/_rien_en_trop\.js'\)\)\.repondreRienEnTrop\(action, choix\)/);
});
