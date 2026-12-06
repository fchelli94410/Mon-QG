// 06/12 (COL12, banque LMNP) : le pointage LMNP ne gardait que les débits. Les entrées d'argent des comptes des biens
// (loyers virés en direct, cautions, remboursements, versements des plateformes) sont jugées avec les règles des sociétés
// (api/_banque_entrees.js) : reconnue comme recette du registre LMNP (onglet Recettes, même montant à ±3 jours) = classée ;
// sinon question « c'est quoi ? » ; réponse par decider_lmnp, clé banque|compte|date|montant|c, libellé gardé (libelle|…).
// Les entrées des plateformes (Airbnb, Booking, Abritel) sont rapprochées de leurs versements (ligne de versements du
// registre, total du mois, ou relevé de versement rangé). Onglet Recettes = le vrai registre 2026 (tests/registre-2026.json) ;
// aucun relevé LMNP réel dans tests/donnees : les entrées sont écrites ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { jugerEntreesLMNP, entreesDuPointage, deciderEntreeLMNP } from '../api/_lmnp_entrees.js';

const j = JSON.parse(fs.readFileSync(new URL('./registre-2026.json', import.meta.url), 'utf8'));
const [tete, ...rangs] = j.Recettes;
const recettes = rangs.map((r) => Object.fromEntries(tete.map((c, i) => [c, r[i]])));
const e = (compte, date, montant, libelle) => ({ compte, date, montant, libelle, sens: 'credit' });
const ligne = (r, date, montant) => r.lignes.find((l) => l.date === date && l.montant === montant);

test('loyer viré en direct reconnu dans le registre (même montant, même mois à ±3 jours) = classé ; une recette ne sert qu’une fois', () => {
  const r = jugerEntreesLMNP({ entrees: [e('BRED', '2026-03-10', 3700, 'VIR SEPA GERVAIS LOCATION'), e('BRED', '2026-03-12', 3700, 'VIR SEPA GERVAIS LOCATION')], recettes });
  assert.equal(ligne(r, '2026-03-10', 3700).statut, 'classée');
  assert.match(ligne(r, '2026-03-10', 3700).lib, /Gervais \(direct\)/);
  assert.equal(ligne(r, '2026-03-12', 3700).statut, 'question', 'la recette de 3 700 € a déjà servi');
  assert.equal(r.questions[0].cle, 'banque|BRED|2026-03-12|3700.00|c');
});

test('« 7 x 799 » au registre : 7 loyers de 799 € classés, le 8e (hors période) est une question', () => {
  const loyers = ['01', '02', '03', '04', '05', '06', '07', '08'].map((m) => e('BRED', `2026-${m}-05`, 799, 'VIR FCI LOYER BUREAU'));
  const r = jugerEntreesLMNP({ entrees: loyers, recettes });
  assert.equal(r.lignes.filter((l) => l.statut === 'classée').length, 7);
  assert.equal(ligne(r, '2026-08-05', 799).statut, 'question');
});

test('plateformes : rapprochées de leurs versements (ligne du registre, total du mois, relevé de versement), jamais d’une recette directe', () => {
  const entrees = [
    e('Crédit Agricole', '2026-02-06', 500, 'VIR AIRBNB PAYMENTS'), e('Crédit Agricole', '2026-02-20', 412.6, 'VIR AIRBNB PAYMENTS'), // février : 912,60 au registre (Arles)
    e('Crédit Agricole', '2026-03-17', 726.69, 'VIR AIRBNB PAYMENTS'), // mars : 726,69
    e('BRED', '2026-03-06', 1100, 'VIR BOOKING.COM BV'), // brut des nuitées au registre (1 302,40) : pas le versement
    e('BRED', '2026-04-06', 950, 'VIR BOOKING.COM BV'), // relevé de versement rangé
    e('Crédit Agricole', '2026-05-07', 691.47, 'VIR AIRBNB PAYMENTS') // même montant qu'un loyer Baltard : pas un versement Airbnb
  ];
  const versements = ['LMNP26/Saint-Maurice/2026-04-05 - Booking - Relevé de versement - 950,00 € - Saint-Maurice.pdf'];
  const r = jugerEntreesLMNP({ entrees, recettes, versements });
  assert.deepEqual(entrees.map((x) => ligne(r, x.date, x.montant).statut), ['classée', 'classée', 'classée', 'question', 'classée', 'question']);
  assert.match(ligne(r, '2026-02-06', 500).lib, /total du mois/);
  assert.match(ligne(r, '2026-04-06', 950).lib, /Relevé de versement/);
  assert.match(r.questions.find((q) => q.montant === 1100).question, /versement Booking pas retrouvé/);
});

test('entrée inconnue (caution, remboursement) = question « c’est quoi ? » ; mauvais bien = question', () => {
  const r = jugerEntreesLMNP({ entrees: [e('BRED', '2026-05-02', 800, 'VIR M DUPONT CAUTION'), e('bunq Arles', '2026-06-03', 694.13, 'VIR IMMO BALTARD')], recettes });
  assert.deepEqual(r.lignes.map((l) => l.statut), ['question', 'question'], 'le loyer de Montévrain ne se pose pas sur le compte d’Arles');
  assert.equal(r.bloquant, true);
  assert.match(r.questions[0].question, /^Entrée de 800,00 € le 02\/05\/2026 sur le compte BRED \(« VIR M DUPONT CAUTION »\) : .*c'est quoi \?$/);
});

test('virement entre tes comptes = classé ; compte mixte : entrée sans piste LMNP = perso probable, avec piste = jugée ; sociétés jugées ailleurs', () => {
  const r = jugerEntreesLMNP({ entrees: [e('LCL', '2026-04-02', 1500, 'VIR SEPA FRANCK CHELLI'), e('N26', '2026-04-03', 2500, 'SALAIRE ACME'), e('N26', '2026-04-04', 120, 'VIR AIRBNB PAYMENTS'), e('FCI', '2026-04-05', 30, 'Avoir')], recettes });
  assert.equal(r.total, 3, 'les comptes des sociétés sont jugés par etat_gestion');
  assert.deepEqual(r.lignes.map((l) => l.statut), ['classée', 'classée', 'question']);
  assert.match(r.lignes[0].lib, /virement entre tes comptes/);
  assert.match(r.lignes[1].lib, /perso probable/);
});

test('réponse de Franck (decider_lmnp) : décidée si le libellé gardé est le même ; libellé changé = la question revient', () => {
  const cle = 'banque|BRED|2026-05-02|800.00|c';
  const ok = jugerEntreesLMNP({ entrees: [e('BRED', '2026-05-02', 800, 'VIR M DUPONT CAUTION')], recettes, decisions: { [cle]: 'caution du locataire Dupont (à rendre)', [`libelle|${cle}`]: 'VIR M DUPONT CAUTION' } });
  assert.equal(ok.lignes[0].statut, 'décidée');
  assert.equal(ok.bloquant, false);
  const change = jugerEntreesLMNP({ entrees: [e('BRED', '2026-05-02', 800, 'VIR M MARTIN')], recettes, decisions: { [cle]: 'caution', [`libelle|${cle}`]: 'VIR M DUPONT CAUTION' } });
  assert.equal(change.lignes[0].statut, 'question');
  assert.match(change.questions[0].question, /ne correspond plus/);
});

test('pointage déposé : entrées absentes (robot pas repassé) dites ; onglet Recettes illisible = non jugées, bloquant', async () => {
  const absent = await entreesDuPointage({ lignes: [] }, { recettes: async () => recettes, decisions: async () => ({}) });
  assert.equal(absent.absent, true);
  assert.equal(absent.bloquant, false);
  const panne = await entreesDuPointage({ lignes: [], entrees: [e('BRED', '2026-05-02', 800, 'X')] }, { recettes: async () => { throw new Error('OneDrive 503'); }, decisions: async () => ({}) });
  assert.equal(panne.bloquant, true);
  assert.match(panne.erreur, /OneDrive 503/);
  const lu = await entreesDuPointage({ lignes: [], entrees: [e('BRED', '2026-05-02', 800, 'VIR M DUPONT CAUTION')] }, { recettes: async () => recettes, decisions: async () => null });
  assert.equal(lu.questions.length, 1);
  assert.equal(lu.lignes, undefined, 'résumé : les questions, pas toutes les lignes');
  assert.match(lu.consigne, /decider_lmnp/);
});

test('decider_lmnp sur une entrée (faux OneDrive) : libellé obligatoire, décision et libellé gardés ensemble', async () => {
  const avant = globalThis.fetch, ecrit = [];
  globalThis.fetch = async (url, o = {}) => {
    if (o.method === 'PUT') { ecrit.push({ url: String(url), corps: JSON.parse(o.body) }); return new Response('{}', { status: 200 }); }
    return new Response(JSON.stringify({ 'banque|BRED|2026-01-02|1.00|c': 'ancienne' }), { status: 200 });
  };
  try {
    const cle = 'banque|BRED|2026-05-02|800.00|c';
    assert.match((await deciderEntreeLMNP('t', 2026, cle, 'caution du locataire Dupont', '')).erreur, /libellé/);
    assert.equal((await deciderEntreeLMNP('t', 2026, 'banque|BRED|2026-05-02|800,00', 'perso', 'X')).erreur, 'décision illisible');
    assert.equal((await deciderEntreeLMNP('t', 2026, cle, 'x', 'VIR M DUPONT CAUTION')).erreur, 'décision illisible');
    assert.equal(ecrit.length, 0);
    assert.deepEqual(await deciderEntreeLMNP('t', 2026, cle, 'caution du locataire Dupont', 'VIR M DUPONT CAUTION'), { ok: true });
    assert.equal(ecrit.length, 1);
    assert.match(decodeURIComponent(ecrit[0].url), /Pointage décisions\.json/);
    assert.equal(ecrit[0].corps[cle], 'caution du locataire Dupont');
    assert.equal(ecrit[0].corps[`libelle|${cle}`], 'VIR M DUPONT CAUTION');
    assert.equal(ecrit[0].corps['banque|BRED|2026-01-02|1.00|c'], 'ancienne', 'rien n’est effacé');
  } finally { globalThis.fetch = avant; }
});

test('decider_lmnp envoie les clés d’entrée (…|c) vers la décision d’entrée, avec le libellé', () => {
  const src = fs.readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8');
  const i = src.indexOf("name: 'decider_lmnp'");
  const bloc = src.slice(i, src.indexOf("name: 'etat_lmnp'"));
  assert.match(bloc, /deciderEntreeLMNP/);
  assert.match(bloc, /libelle/);
});

test('le robot dépose les entrées et les relevés de versement des plateformes avec le pointage', () => {
  const run = fs.readFileSync(new URL('../robots/pointage-run.mjs', import.meta.url), 'utf8'), lmnp = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(run, /entrees/);
  assert.match(run, /versements/);
  assert.match(lmnp.slice(lmnp.indexOf('export async function deposerPointage'), lmnp.indexOf('export async function deposerPointage') + 900), /entrees/);
});
