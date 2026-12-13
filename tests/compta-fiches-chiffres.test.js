// D91 (Franck, 09/12/2026 20 h 09 : « n'importe quelle chose qu'il y a sur le site, en 1 seconde, tu dois savoir ce que c'est
// exactement… les formules » ; go le 13/12/2026 11 h 24) : chaque montant de la location meublée s'ouvre en un clic sur sa fiche
// (ce que c'est, formule, source, lignes qui le composent ; somme des lignes = chiffre). Écrit AVANT le code (D65).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { cashflowLMNP } from '../api/_compta_cashflow.js';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-bilan.js');
require('../public/compta-fiches.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;

const PRET = { banque: 'BANQUE-A', compte: 'BANQUE-A', numero: 'N1', libelle: /ECH PRET N1/, source: 'tableau lu', quotePart: 'bien' };
const CFG = [{ nomCourt: 'A', quotePart: 27.94, prets: [PRET] }, { nomCourt: 'B', prets: [] }];
const R = (date, montant, source = 'Airbnb') => ({ date, montant, compte: true, source, objet: 'séjour' });
const C = (date, deductible, ligne = 242, categorie = 'Entretien', objet = 'ménage', fournisseur = 'X') => ({ date, deductible, montant: deductible, ligne, traitement: 'Charge', categorie, objet, fournisseur });
const D = (date, montant) => ({ date, montant, libelle: 'ECH PRET N1', compte: 'BANQUE-A' });
const BIENS = [
  { nom: 'A', lignesRecettes: [R('2025-01-10', 100001), R('2025-03-10', 50000), R('2025', 777, 'Booking')],
    lignesCharges: [C('2025-01-05', 2000), C('2025-02-01', 30000, 244, 'Impôts', 'Taxe foncière'), C('2025-06-01', 1234, 242, 'Énergie', 'EDF'), C('2025-12-31', 99999, 294, 'Intérêts', 'intérêts')] },
  { nom: 'B', lignesRecettes: [R('2025-05-02', 5000)], lignesCharges: [C('2025-05-03', 333, 242, 'Assurance', 'PNO')] }
];
const ACQ = [{ bien: 'B', date: '2025-07-01', montant: 117755 }];
const POINT = { lignes: [D('2025-01-05', 400.83), D('2025-02-05', 400.83), D('2025-03-05', 400.83)] };
const cf = () => cashflowLMNP({ an: 2025, aujourdhui: '2026-12-13', biens: BIENS, acquisitions: ACQ, pointage: POINT, config: CFG, close: true });
const somme = (l) => l.reduce((a, x) => a + x.montant, 0);

test('chaque appartement porte ses lignes ; la somme des lignes redonne chaque composante au centime (part du prêt comprise)', () => {
  const r = cf();
  for (const b of r.biens) {
    assert.ok(Array.isArray(b.detail), `${b.nom} : lignes présentes`);
    for (const k of ['loyers', 'depenses', 'pret', 'impots']) assert.equal(somme(b.detail.filter((x) => x.k === k)), b[k], `${b.nom} ${k}`);
    for (const x of b.detail) { assert.ok(x.libelle && x.source, `${b.nom} : chaque ligne a un libellé et une source`); assert.ok(Number.isInteger(x.montant)); }
  }
  const a = r.biens[0];
  assert.ok(!a.detail.some((x) => x.montant === 99999), 'intérêts du registre (déjà dans la mensualité) absents des lignes, comme du chiffre');
  assert.match(a.detail.find((x) => x.k === 'pret').source, /BANQUE-A/);
  assert.match(a.detail.find((x) => x.k === 'pret').libelle, /27,94 %/, 'la part du prêt est dite sur la ligne');
});

test('familles et mois : les lignes d’une famille ou d’un mois redonnent son chiffre', () => {
  const r = cf();
  for (const b of r.biens) for (const f of b.familles) assert.equal(somme(b.detail.filter((x) => x.k === 'depenses' && x.famille === f.nom)), f.montant, `${b.nom} ${f.nom}`);
  const toutes = r.biens.flatMap((b) => b.detail);
  for (const m of r.mois) {
    const n = Number(m.mois.slice(5, 7));
    for (const k of ['loyers', 'depenses', 'pret', 'impots']) assert.equal(somme(toutes.filter((x) => x.k === k && x.m === n)), m[k], `${m.mois} ${k}`);
  }
  assert.equal(somme(toutes.filter((x) => x.k === 'loyers' && x.m === null)), r.horsMois.loyers, 'lignes datées de l’année seule');
});

const PHOTO = () => { const c = cf(); return { an: 2025, close: true, cashflowComplet: true, cashflow: c, biens: [{ nom: 'A', resultatComptable: -5000 }, { nom: 'B', resultatComptable: 1200 }], total: { resultatComptable: -3800 } }; };

test('Résultats : chaque montant (trésorerie, composantes, appartements, familles, mois) est un bouton vers une fiche connue', () => {
  const h = V.bilan({ id: 'lmnp' }, { _photo: PHOTO() }, ui);
  const cles = [...h.matchAll(/data-chiffre="([^"]+)"/g)].map((x) => x[1]);
  for (const k of ['treso.reste', 'treso.loyers', 'treso.depenses', 'treso.pret', 'treso.impots', 'bien.reste', 'bien.loyers', 'bien.pret', 'famille', 'mois.reste', 'comptable.bien']) assert.ok(cles.includes(k), `bouton ${k}`);
  for (const k of new Set(cles)) { const f = V.FICHES[k]; assert.ok(f && f.titre && f.formule && f.source, `fiche du dictionnaire pour ${k}`); }
});

test('fiche : formule, source, lignes et contrôle « somme des lignes = chiffre » ; copie ancienne sans lignes = dit, jamais inventé', () => {
  const p = PHOTO();
  const h = V.fiche(ui, p, { chiffre: 'bien.loyers', bien: 'A' });
  assert.match(h, /Loyers encaissés/); assert.match(h, /séjour/); assert.match(h, /Airbnb/);
  assert.match(h, /1 507,78 €/, 'total des lignes');
  assert.match(h, /somme des lignes = le chiffre affiché/);
  const f = V.fiche(ui, p, { chiffre: 'famille', bien: 'A', famille: 'Énergie' });
  assert.match(f, /EDF/); assert.doesNotMatch(f, /ménage/);
  const m = V.fiche(ui, p, { chiffre: 'mois.reste', mois: '2025-03' });
  assert.match(m, /mars/i);
  const vieux = { ...p, cashflow: { ...p.cashflow, biens: p.cashflow.biens.map((b) => { const { detail, ...x } = b; return x; }) } };
  assert.match(V.fiche(ui, vieux, { chiffre: 'bien.loyers', bien: 'A' }), /lignes pas encore lues/i);
  assert.match(V.fiche(ui, p, { chiffre: 'inconnu' }), /fiche introuvable/);
});

test('relecture D91 : case de liasse non lue = « à vérifier », jamais 0,00 € ; ligne négative gardée avec son signe', () => {
  const p = { ...PHOTO(), fiscalDefinitif: { resultat: 0, comptable: { resultat: -100000, source: 'liasse.pdf', lignes: [{ case: '218', lib: 'Loyers', montant: 500000 }, { case: '242', lib: 'Charges', montant: null }] } } };
  const t = V.fiche(ui, p, { chiffre: 'comptable.total' });
  assert.match(t, /à vérifier/); assert.doesNotMatch(t, /Charges \(case 242\)<\/td><td class="amt">0,00/);
  assert.doesNotMatch(V.fiche(ui, p, { chiffre: 'liasse', case: '242' }), /0,00 €/);
  const neg = cashflowLMNP({ an: 2025, aujourdhui: '2026-12-13', biens: [{ nom: 'B', lignesRecettes: [R('2025-02-01', 100000), R('2025-02-02', -20000)], lignesCharges: [C('2025-02-03', -1500)] }], config: CFG, pointage: POINT, close: true });
  const h = V.fiche(ui, { cashflow: neg }, { chiffre: 'bien.loyers', bien: 'B' });
  assert.match(h, /−200,00 €/); assert.match(h, /\+800,00 €<\/b>/); assert.match(h, /= le chiffre affiché/);
  const d = V.fiche(ui, { cashflow: neg }, { chiffre: 'bien.depenses', bien: 'B' });
  assert.match(d, /\+15,00 €/, 'avoir : signe gardé'); assert.match(d, /= le chiffre affiché/);
});

test('relecture D91 : année close figée sans lignes, relue : gardée telle quelle si la relecture ne redonne pas les mêmes chiffres', async () => {
  const { photo, memesChiffres } = await import('../api/_compta_etat.js');
  const vieille = { copie: '2026-12-01', biens: [{ nom: 'A', resultatComptable: 5 }], close: true, total: { avantAmort: 0 }, cashflow: { an: 2025, total: { familles: [], loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1 }, biens: [{ nom: 'A', loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1 }] }, cashflowComplet: true };
  assert.equal(memesChiffres(vieille, vieille), true);
  const gardes = [];
  const ce = { cleCopie: (...a) => a.join('|'), copieLue: async () => vieille, copieGardee: async (c, o) => gardes.push(o) };
  const o = await photo('lmnp', new URLSearchParams('an=2025'), null, { ce, closes: { 2025: 'x' }, chiffres: async () => ({ an: 2025, biens: [{ nom: 'A', recettes: 9, charges: 0, amort: 0, apresAmort: 9, lignesRecettes: [], lignesCharges: [] }], erreurs: [] }), pointage: async () => ({ lignes: [] }), chiffresN1: async () => null, configLmnp: { biens: [] }, rendezVous: async () => ({ agenda: 'ok', evenements: [] }), at: 'j', calendrier: { echeances: () => ({ echeances: [] }) } });
  assert.equal(o.figee, true); assert.equal(o.cashflow.total.loyers, 1, 'chiffres figés gardés'); assert.match(o.lignesNonReprises, /copie figée gardée/);
  assert.equal(gardes.length, 0, 'rien écrit');
});
