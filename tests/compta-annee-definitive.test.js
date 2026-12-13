// D88 (Franck, 09/12/2026, « comme un expert-comptable ») : année close dont la liasse corrigée du cabinet est déposée = année signée.
// Parcours du bilan tout « fait » avec la pièce déposée comme preuve, verrou V6 actif (correction seulement avec un motif), aucun
// jargon à l'écran. DC43 : résumé du bilan lu dans la liasse corrigée. Données inventées (année fictive, fichiers fictifs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { etapesBilan, documentsBilan, etatBilan, ETATS } from '../api/_compta_bilan.js';
import { anneesSignees, verrouPeriode } from '../api/_porte.js';
import { fiscalDefinitif } from '../api/_compta_etat.js';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-comptable.js');
const ui = globalThis.ComptaUI;
const vue = globalThis.ComptaVues.comptable;

const AN = 2040, APRES = `${AN + 2}-01-10`;
const FICHIER = 'Impôts/2041-12-02 - Liasse corrigée 2040.pdf';
const LM = { anneesCloses: { [AN]: 'tout fourni' }, plaquettesCorrigees: { [AN]: { fichier: FICHIER, luLe: '2041-12-09', resultatFiscal: 0, b: { 218: 1000, 242: 300, 244: 50, 254: 900, 294: 100, 310: -350, 318: 350 }, e39C: { H: 800 } } }, biens: [] };
const DEF = { fichier: FICHIER, luLe: '2041-12-09' };
const vide = (x) => !/à faire|à vérifier|bloqué/.test(x);

test('D88 : année définitive = 6 étapes « fait », pièce déposée citée, même sans registre ni papiers lus', () => {
  const l = etapesBilan({ an: AN, auj: APRES, close: 'tout fourni', definitif: DEF, papiers: null, papiersErreur: 'lecture trop longue', ch: null, chErreur: 'OneDrive',
    c2042: { source: 'Déclaration 2040.pdf', cases: { '5NA': 0 }, corrective: { source: 'Déclaration corrective 2040', cases: {} } } });
  assert.equal(l.length, 6);
  assert.ok(l.every((e) => e.etat === ETATS.fait), JSON.stringify(l.map((e) => [e.id, e.etat])));
  assert.ok(l.every((e) => vide(e.detail)), 'aucun « à faire / à vérifier / bloqué » dans le texte');
  assert.match(l.find((e) => e.id === 'liasse').source, /Liasse corrigée 2040\.pdf/);
  assert.match(l.find((e) => e.id === '2042cpro').detail, /corrective/);
  // relecture (G2) : déclaration des revenus non lue : 2042 C PRO et dépôt « à vérifier », jamais un faux « fait »
  const sansDecl = etapesBilan({ an: AN, auj: APRES, close: 'tout fourni', definitif: DEF });
  assert.deepEqual(sansDecl.filter((e) => e.etat !== ETATS.fait).map((e) => e.id), ['2042cpro', 'depot']);
  // sans année définitive : rien ne change (jamais un faux « fait »)
  assert.ok(etapesBilan({ an: AN, auj: APRES, close: 'tout fourni', papiers: null, ch: null }).every((e) => e.etat !== ETATS.fait));
});

test('D88 : documents d’une année définitive : verrou actif, aucun bloc « Modification », plus de note « ces pages s’ouvrent… »', () => {
  const d = documentsBilan(AN, { close: 'tout fourni', signee: true, definitif: true, anEnCours: AN + 2 });
  assert.equal(d.verrou, true); assert.equal(d.rectification, null); assert.equal(d.noteAnnee, undefined);
});

test('D88 : porte V6 : année définitive = signée (lmnp seulement, close ET liasse corrigée avec fichier)', async () => {
  const rien = async () => null;
  const s = await anneesSignees('lmnp', [AN, AN + 1], rien, LM);
  assert.equal(s.length, 1); assert.equal(s[0].an, AN); assert.equal(s[0].definitive, true); assert.ok(s[0].empreinte);
  assert.deepEqual(await anneesSignees('fci', [AN], rien, LM), []);
  assert.deepEqual(await anneesSignees('lmnp', [AN], rien, { ...LM, anneesCloses: {} }), [], 'pas close : pas signée');
  assert.deepEqual(await anneesSignees('lmnp', [AN], rien, { ...LM, plaquettesCorrigees: { [AN]: { resultatFiscal: 0 } } }), [], 'sans fichier : pas signée');
  await assert.rejects(verrouPeriode({ decl: 'lmnp', an: AN, lireEtat: rien, configLmnp: LM }), (x) => x.status === 423 && x.verrou && /liasse corrigée déposée/.test(x.message));
  const panne = async () => { throw new Error('base en panne'); };
  assert.equal((await anneesSignees('lmnp', [AN], panne, LM)).length, 1, 'relecture (M3) : la config suffit, la base n’est pas lue');
  const ok = await verrouPeriode({ decl: 'lmnp', an: AN, motif: 'erreur de saisie corrigée', lireEtat: rien, configLmnp: LM });
  assert.equal(ok.verrouillee, true);
  assert.equal((await verrouPeriode({ decl: 'lmnp', an: AN + 1, lireEtat: rien, configLmnp: LM })).verrouillee, false);
});

test('D88 : etatBilan d’une année définitive : tout « fait », verrou, sans signature dans Mon QG', async () => {
  const deps = { at: 'j', auj: APRES, delaiMs: 1000, ce: { cleCopie: () => 'k', copieLue: async () => ({}), copieGardee: async () => true }, lmnp: { aujourdhuiParis: () => APRES },
    config: { LMNP: LM, PERSO: { [`annee${AN}`]: { cases2042: { source: 'Déclaration 2040.pdf', cases: { '5NA': 0 } } } }, CALENDRIER: {} },
    chiffres: async () => ({ absent: true, registre: 'R.xlsx' }), etat: async () => ({}), resume: () => null,
    signature: async () => ({ signature: { etat: 'non signée' } }), archives: async () => ({ declarations: [] }), lien: async () => null };
  const b = await etatBilan('lmnp', new URLSearchParams(`an=${AN}`), deps);
  assert.ok(b.etapes.every((e) => e.etat === ETATS.fait), JSON.stringify(b.etapes.map((e) => [e.id, e.etat])));
  assert.equal(b.definitif, true); assert.equal(b.documents.verrou, true); assert.equal(b.documents.rectification, null);
  const h = vue({ id: 'lmnp' }, { annee: AN, _photo: { an: AN, close: true }, _bilan: b }, ui);
  assert.doesNotMatch(h, /Modification|V6|s’ouvrent sur l’année|Modifier :|tago|tagr|tagv/);
  assert.match(h, /Année 2040 signée/);
});

test('DC43 : résumé du bilan lu dans la liasse corrigée : réintégration 318, résultat fiscal, case 5NA et impôt', async () => {
  const f = (await fiscalDefinitif(AN, { configLmnp: LM, configPerso: { [`annee${AN}`]: { cases2042: { cases: { '5NA': 0 }, source: 'Déclaration 2040.pdf' } } } })).fiscalDefinitif;
  assert.equal(f.reintegration, 35000); assert.equal(f.resultat, 0);
  assert.deepEqual(f.impot, { montant: 0, case5NA: 0, source: 'Déclaration 2040.pdf : case 5NA' });
  const sans = (await fiscalDefinitif(AN, { configLmnp: LM, configPerso: {} })).fiscalDefinitif;
  assert.equal(sans.impot, null, '5NA non lue : impôt à vérifier, jamais déduit');
  const pos = (await fiscalDefinitif(AN, { configLmnp: { ...LM, plaquettesCorrigees: { [AN]: { ...LM.plaquettesCorrigees[AN], resultatFiscal: 500 } } }, configPerso: { [`annee${AN}`]: { cases2042: { cases: { '5NA': 500 } } } } })).fiscalDefinitif;
  assert.equal(pos.impot, null, 'résultat positif : impôt non lu, à vérifier');
  const h = vue({ id: 'lmnp' }, { annee: AN, _bilan: {}, _photo: { an: AN, close: true, fiscalDefinitif: f } }, ui);
  for (const t of ['Résumé du bilan 2040', 'Loyers et produits', 'Résultat comptable', 'Réintégration', 'Résultat fiscal', 'Amortissements reportés', 'Impôt'])
    assert.match(h, new RegExp(t), t);
  assert.match(h, /−350,00 €/); assert.match(h, /350,00 €/);
});
