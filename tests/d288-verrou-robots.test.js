// D288 (16/12/2026) : robots GitHub (robots/sites.mjs) : aucun site ouvert si la pièce attendue est déjà rangée, ou si la liste est illisible.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { verrou } from '../api/_agenda_collecte.js';

const dossier = (o) => async (bien, an) => o[`${bien}|${an}`] || [];
const box = (an, n) => Array.from({ length: n }, (_, i) => `${an}-${String(i + 1).padStart(2, '0')}-19 - Orange - Box internet - Courbevoie.pdf`);

test('D288 : facture attendue déjà rangée = site pas ouvert ; facture manquante = site ouvert', async () => {
  const plein = { 'Courbevoie|2025': box(2025, 12), 'Courbevoie|2026': box(2026, 11) };
  const oui = await verrou('orange', '2026-12-16', dossier(plein));
  assert.equal(oui.ouvrir, false); assert.equal(oui.trouve, true);
  const non = await verrou('orange', '2026-12-16', dossier({ ...plein, 'Courbevoie|2026': box(2026, 10) }));
  assert.equal(non.ouvrir, true); assert.match(non.raison, /2026-11/);
  // un an plus tard, la facture du mois dernier manque de nouveau
  assert.equal((await verrou('orange', '2027-01-25', dossier(plein))).ouvrir, true);
});

test('D288 : liste illisible ou site sans pièce attendue = site pas ouvert', async () => {
  const v = await verrou('orange', '2026-12-16', async () => { throw new Error('OneDrive 503'); });
  assert.equal(v.ouvrir, false); assert.match(v.erreur, /OneDrive 503/);
  assert.equal((await verrou('inconnu', '2026-12-16', dossier({}))).ouvrir, false);
});

test('D288 : Airbnb et Abritel, un relevé du mois fini ou plus récent suffit, même dans Recettes', async () => {
  assert.equal((await verrou('abritel', '2026-12-16', dossier({ 'Recettes|2026': ['2026-12-15 - Abritel - Versements.csv'] }))).ouvrir, false);
  assert.equal((await verrou('abritel', '2026-12-16', dossier({ 'Recettes|2026': ['2026-10 - Abritel paiements 2026.csv'] }))).ouvrir, true);
});

test('D288 : avis AXA dont la date est à la fin du nom = trouvé', async () => {
  const avis = (b, d) => [`AXA habitation ${b} - Avis d'échéance ${d}.pdf`];
  const o = { 'Montévrain|2026': avis('Montévrain', '2026-10-01'), 'Saint-Maurice|2026': avis('Saint-Maurice', '2026-03-01'), 'Arles|2026': avis('Arles', '2026-05-01'), 'Courbevoie|2026': avis('Courbevoie', '2026-04-01') };
  assert.equal((await verrou('axa', '2026-12-16', dossier(o))).ouvrir, false);
  assert.equal((await verrou('axa', '2026-12-16', dossier({ ...o, 'Arles|2026': [] }))).ouvrir, true);
});

test('D288 : bouton « Tester » de Franck = ouvert ; le robot appelle le verrou avant de lire les accès', async () => {
  assert.equal((await verrou('orange', '2026-12-16', dossier({}), true)).ouvrir, true);
  const t = fs.readFileSync(new URL('../robots/passage-sites.mjs', import.meta.url), 'utf8');
  assert.ok(t.indexOf('await verrou(') > 0 && t.indexOf('await verrou(') < t.indexOf('await comptesDuCoffre('));
});

test('D288 relecture : jamais de faux « déjà rangé »', async () => {
  const ouvre = async (site, o, jour = '2026-12-08') => (await verrou(site, jour, dossier(o))).ouvrir;
  for (const n of ['2026-11-03 - Airbnb - Versements.csv', '2026-11 - Airbnb (x) - Commun.csv', '2026-02-01 - Airbnb - Export 2026-01-01 au 2026-12-31.csv', '2026-12-02 - Airbnb - Facture commission HM123.pdf']) assert.equal(await ouvre('airbnb', { 'Commun|2026': [n] }), true, n);
  assert.equal(await ouvre('airbnb', { 'Commun|2026': ['2026-11 - Airbnb - Rapport de revenus - Tous biens.pdf'] }), false);
  // janvier : un relevé de décembre pris en janvier suffit, dans l'ancien ou le nouveau dossier
  assert.equal(await ouvre('airbnb', { 'Recettes|2026': ['2027-01-04 - Airbnb - Versements.csv'] }, '2027-01-08'), false);
  const af = (t) => `2026-${['01-15', '04-24', '07-10', '10-05'][t - 1]} - AF T${t} 2026 - ETC Gestion - Saint-Maurice.pdf`, dec = '2025-12-20 - Décompte annuel de copropriété 2025 - ETC Gestion.pdf';
  const etc = (l) => ({ 'Saint-Maurice|2026': l, 'Saint-Maurice|2025': [dec] });
  assert.equal(await ouvre('etcgestion', etc([1, 2, 3, 4].map(af))), false);
  assert.equal(await ouvre('etcgestion', etc([...[1, 2, 3].map(af), '2026-11 - Copropriété ETC Gestion (PV AG) - Saint-Maurice.pdf'])), true);
  const biens = { 'Montévrain|2026': ["AXA habitation - Avis d'échéance 2026-10-01.pdf"], 'Saint-Maurice|2026': ["AXA habitation - Avis d'échéance 2026-03-01.pdf"], 'Courbevoie|2026': ["AXA habitation - Avis d'échéance 2026-04-01.pdf"] };
  for (const n of ['2026-01 - Assurance AXA (attestation).pdf', '2026-02 - Assurance emprunteur prêt.pdf', '2026-05-26 - AXA - Indemnité sinistre.pdf']) assert.equal(await ouvre('axa', { ...biens, 'Arles|2026': [n] }), true, n);
});
