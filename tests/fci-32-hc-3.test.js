// Lot FCI-32-hc-3 (fiche docs/lancements/LOT-FCI-32-hc-3.json, avis « pro ») : débits des familles « hors champ ou exonéré possible »
// sortis de « débit sans facture reliée » (jamais prouvés dans ce lot), notes de frais par forme LUE (note, relevé de km, forme non lue),
// champ comparaison_ca3 par trimestre. Aucun statut ni aucune valeur de case ne change. Test écrit avant le code.
// Données inventées (identifiants, libellés, clés et montants inventés, en centimes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculerCa3, CASES, VERSION_CA3 } from '../compta/faits/ca3-entite.js';
import { moisDuVirement, RAISONS_FRAIS } from '../compta/faits/frais-entite.js';
import { nette, MOTIF_EN_FACE } from '../compta/faits/banque-entite.js';

const HC = [
  { famille: 10, nature: 'avance', texte: 'CGI art. 256-I', libelle: 'hors champ' },
  { famille: 11, nature: 'gérant', texte: 'CGI art. 256 A', libelle: 'hors champ' },
  { famille: 6, nature: 'loyer', texte: 'CGI art. 261 D-2°, sans option art. 260-2°', libelle: 'hors champ ou exonéré', piece: 'bail' }
];
const TVA0 = { collectee: [12], deductible: [2], bloquentCollectee: [10, 11, 'sans-regle'], bloquentDeductible: [6, 7, 10, 11, 'sans-regle'], source: 'inventé',
  motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3' };
const TVA = { ...TVA0, horsChamp: HC, notesFrais: 7 };
const SOC = { ventes: { exigibilite: 'encaissements', exigibiliteSource: 'inventé' }, tva: { periodiciteLue: {} }, fec: { premierExercice: 2026 } };
const L = (id, date, montant, famille, o = {}) => ({ id, compte: 'c', date, montant, famille, statut: 'a-prouver', preuve: null, raison: null, libelle: '', regle: famille === null ? null : `r${famille}`, ...o });
const P = (id, date, montant, mm) => L(id, date, montant, 5, { libelle: `Prlv TVA1-${mm}-3310CA3` });
const EF = `${MOTIF_EN_FACE} (c9)`;
const LIGNES = [
  P('p0', '2025-01-23', -900, '012025'), P('p1', '2025-04-25', -1700, '042025'), P('p2', '2025-07-24', -1900, '072025'), // inventé
  L('a', '2025-02-10', 12000, 12, { statut: 'reliee', preuve: 'fa' }), L('d', '2025-02-03', -300, 2, { statut: 'reliee', preuve: 'k1 doc1' }), // inventé
  L('av1', '2025-02-12', -5000, 10, { statut: 'reliee', preuve: 'doc:convention-inventee:1', raison: 'reliée par période (inventé)' }), // inventé
  L('av2', '2025-05-12', 4000, 10), // inventé : crédit d'avance, reste côté collectée
  L('ge1', '2025-03-05', -700, 11), // inventé
  L('lo1', '2025-04-02', -800, 6, { preuve: 'doc:attestation-bailleur-inventee:1' }), // inventé
  L('sr1', '2025-06-20', -60, null), // inventé : sans règle
  L('n1', '2025-02-20', -110, 7, { preuve: 'doc:note-inventee:1', raison: RAISONS_FRAIS.note, libelle: 'VIR frais janv 2025' }), // inventé
  L('n2', '2025-05-20', -120, 7, { preuve: 'doc:note-inventee:2', raison: `${RAISONS_FRAIS.note}${EF}`, libelle: 'VIR SEPA' }), // inventé
  L('k1', '2025-05-21', -130, 7, { preuve: 'doc:km-invente:1', raison: RAISONS_FRAIS.km, libelle: 'VIR frais avril 2025' }), // inventé
  L('k2', '2025-08-21', -140, 7, { raison: RAISONS_FRAIS.aucun, libelle: 'VIR remboursement km juillet 2025' }), // inventé
  L('k3', '2025-09-21', -150, 7, { raison: RAISONS_FRAIS.lecture, libelle: 'VIR indemnite kilometrique aout 2025' }), // inventé
  L('f1', '2025-08-22', -160, 7, { raison: `${RAISONS_FRAIS.aucun}${EF}`, libelle: 'VIR SEPA' }), // inventé
  L('f2', '2025-10-22', -170, 7, { raison: `${RAISONS_FRAIS.total}${EF}`, libelle: 'VIR frais sept 2025' }), // inventé
  L('b1', '2025-10-23', -180, 7, { raison: RAISONS_FRAIS.aucun, libelle: 'VIR frais sept 2025' }), // inventé
  L('t1', '2025-11-23', -190, 7, { raison: RAISONS_FRAIS.total, libelle: 'VIR note de frais oct 2025' }), // inventé
  L('r0', '2025-11-24', -200, 7, { raison: RAISONS_FRAIS.sansMois, libelle: 'VIR DUPONTEL' }), // inventé : aucun mot repère
  L('w1', '2025-12-02', -210, 7, { raison: RAISONS_FRAIS.aucun, libelle: 'VIR AKMO frais nov 2025' }), // inventé : « km » dans un autre mot
  L('c7', '2025-12-03', 220, 7, { raison: RAISONS_FRAIS.credit }) // inventé : crédit famille 7
];
const base = (o = {}) => ({ an: 2025, lignes: LIGNES, ventes: [{ cle: 'fa', ht: 10000, tva: 2000, ttc: 12000 }], factures: [{ cle: 'k1', tva: 50, ht: 250, avoir: false }], // inventé
  societe: SOC, tvaCfg: TVA, horsSuivi: [], relevesComplet: true, suivant: { cle: 's', lignes: [P('s1', '2026-01-22', -300, '012026')], couvertJusqu: '2026-11-30' }, ...o }); // inventé
const raisonDe = (r, id) => {
  const m = r.trimestres.flatMap((q) => q.cases.deductible.manque || []).filter((x) => x.id === id);
  return m.length ? m.map((x) => x.raison) : null;
};
const KM = 'indemnité kilométrique : aucune TVA déductible (pas de facture, CGI art. 271)';
const NOTE_RELIEE = 'justificatifs des dépenses non reliés : TVA des tickets en attente';
const FORME = ' : forme (note ou km) non lue, TVA à prouver';
const TICKETS = ' : TVA des tickets en attente';
// statuts et valeurs de ca3-entite-5 sur cette même entrée (config TVA), figés avant le code (lancé sur e58b0f14)
const V5 = JSON.parse(readFileSync(new URL('./donnees-inventees/fci-32-hc-3-v5.json', import.meta.url), 'utf8'));
const statutsValeurs = (r) => ({ cases: r.trimestres.map((q) => CASES.map((c) => [q.cases[c].statut, q.cases[c].valeur])), trimestres: r.trimestres.map((q) => [q.statut, q.a_prouver]),
  totaux: [r.totaux.collectee.statut, r.totaux.collectee.valeur, r.totaux.deductible.statut, r.totaux.deductible.valeur],
  ctl: [r.controle_annuel.statut, r.controle_annuel.gauche, r.controle_annuel.droite, r.controle_annuel.ecart], causes: r.controle_annuel.causes.lignes.map((x) => [x.id, x.montant]) });

test('HC3-1 : version 6 ; statuts, valeurs, a_prouver, contrôle et lignes des causes identiques à ca3-entite-5 (test bloquant)', () => {
  assert.equal(VERSION_CA3, 'ca3-entite-10');
  assert.deepEqual(statutsValeurs(calculerCa3(base())), V5.config);
  assert.deepEqual(statutsValeurs(calculerCa3(base({ tvaCfg: TVA0 }))), V5.sans);
});

test('HC3-2 : avance, gérant, loyer : raison « hors champ ou exonéré possible, non prouvé », mot pour mot ; restent dans le manque et les causes', () => {
  const r = calculerCa3(base());
  assert.deepEqual(raisonDe(r, 'av1'), ['hors champ ou exonéré possible, non prouvé : avance (CGI art. 256-I), pièce en attente']);
  assert.deepEqual(raisonDe(r, 'ge1'), ['hors champ ou exonéré possible, non prouvé : gérant (CGI art. 256 A), pièce en attente']);
  assert.deepEqual(raisonDe(r, 'lo1'), ['hors champ ou exonéré possible, non prouvé : loyer (CGI art. 261 D-2°, sans option art. 260-2°), bail en attente']);
  const causes = r.controle_annuel.causes.lignes;
  for (const id of ['av1', 'ge1', 'lo1']) assert.ok(causes.some((x) => x.id === id && /^hors champ ou exonéré possible, non prouvé : /.test(x.raison)), id);
  assert.ok(!causes.some((x) => ['av1', 'ge1', 'lo1'].includes(x.id) && x.raison === 'débit sans facture reliée (TVA non lue)'));
});

test('HC3-3 : bloc hors_champ : statut « non-prouve », preuve null, même si la ligne porte une preuve doc: (convention ou attestation du bailleur)', () => {
  const r = calculerCa3(base());
  const hc = r.trimestres.flatMap((q) => q.hors_champ);
  assert.deepEqual(hc.map((x) => x.id).sort(), ['av1', 'ge1', 'lo1']);
  for (const x of hc) { assert.equal(x.statut, 'non-prouve'); assert.equal(x.preuve, null); assert.ok(x.texte && x.nature && x.libelle); }
  const lo = hc.find((x) => x.id === 'lo1');
  assert.deepEqual(lo, { id: 'lo1', date: '2025-04-02', famille: 6, nature: 'loyer', texte: 'CGI art. 261 D-2°, sans option art. 260-2°', libelle: 'hors champ ou exonéré', statut: 'non-prouve', preuve: null });
  assert.equal(r.trimestres[0].hors_champ.length, 2);
});

test('HC3-4 : crédit d\'une famille hors champ inchangé côté collectée ; jamais dans hors_champ ni dans la déductible', () => {
  const r = calculerCa3(base());
  assert.equal(raisonDe(r, 'av2'), null);
  assert.ok(r.trimestres[1].cases.collectee.manque.some((x) => x.id === 'av2' && x.raison === 'crédit de nature non prouvée'));
});

test('HC3-5 : débit sans règle inchangé : « débit sans facture reliée »', () => {
  assert.deepEqual(raisonDe(calculerCa3(base()), 'sr1'), ['débit sans facture reliée (TVA non lue)']);
});

test('HC3-6 : notes de frais : (a) reliée note ou km, (b\') motif en face, (b) forme lue sur le libellé, sans mot repère = forme non lue', () => {
  const r = calculerCa3(base());
  assert.deepEqual(raisonDe(r, 'n1'), [NOTE_RELIEE]);
  assert.deepEqual(raisonDe(r, 'n2'), [NOTE_RELIEE], 'reliée avec motif en face : (a) avant (b\')');
  assert.deepEqual(raisonDe(r, 'k1'), [KM], 'relié à un relevé de km : forme du document, jamais celle du libellé');
  assert.deepEqual(raisonDe(r, 'k2'), [KM]);
  assert.deepEqual(raisonDe(r, 'k3'), [KM]);
  assert.deepEqual(raisonDe(r, 'f1'), [`${RAISONS_FRAIS.aucun}${EF}${FORME}`]);
  assert.deepEqual(raisonDe(r, 'f2'), [`${RAISONS_FRAIS.total}${EF}${FORME}`], 'total différent à motif en face : (b\')');
  assert.deepEqual(raisonDe(r, 'b1'), [`${RAISONS_FRAIS.aucun}${TICKETS}`]);
  assert.deepEqual(raisonDe(r, 't1'), [`${RAISONS_FRAIS.total}${TICKETS}`]);
  assert.deepEqual(raisonDe(r, 'r0'), [`${RAISONS_FRAIS.sansMois}${FORME}`], 'sans mot repère : jamais « note » par défaut');
  assert.deepEqual(raisonDe(r, 'w1'), [`${RAISONS_FRAIS.aucun}${TICKETS}`], 'forme lue comme le classement');
  assert.equal(moisDuVirement(nette('VIR AKMO frais nov 2025')).forme, 'note');
  assert.equal(raisonDe(r, 'c7'), null, 'crédit famille 7 inchangé');
  const toutes = r.trimestres.flatMap((q) => q.cases.deductible.manque);
  assert.ok(!toutes.some((x) => ['k1', 'k2', 'k3'].includes(x.id) && /tickets/.test(x.raison)));
  assert.ok(!toutes.some((x) => /note de frais non lue/.test(x.raison)));
  assert.equal(r.trimestres.flatMap((q) => q.hors_champ).filter((x) => x.famille === 7).length, 0, 'notes de frais jamais hors champ');
});

test('HC3-7 : famille à la fois déductible et hors champ : « à prouver : famille à la fois déductible et hors champ » ; hors champ sans texte ignoré', () => {
  const r = calculerCa3(base({ tvaCfg: { ...TVA, deductible: [2, 10] } }));
  assert.deepEqual(raisonDe(r, 'av1'), ['à prouver : famille à la fois déductible et hors champ']);
  const r2 = calculerCa3(base({ tvaCfg: { ...TVA, horsChamp: [{ famille: 10, nature: 'avance', texte: '', libelle: 'hors champ' }, HC[1], HC[2]] } }));
  assert.deepEqual(raisonDe(r2, 'av1'), ['débit sans facture reliée (TVA non lue)']);
  assert.ok(!r2.trimestres.flatMap((q) => q.hors_champ).some((x) => x.id === 'av1'));
});

test('HC3-8 : comparaison_ca3 « à comparer : CA3 introuvable » sur les 4 trimestres ; statut du trimestre inchangé (case la plus faible)', () => {
  const r = calculerCa3(base());
  for (const q of r.trimestres) assert.equal(q.comparaison_ca3, 'à comparer : CA3 introuvable');
  assert.ok(r.trimestres.some((q) => q.statut === 'a-prouver'));
  const r0 = calculerCa3(base({ lignes: LIGNES.filter((l) => [5, 12, 2].includes(l.famille)) }));
  for (const q of r0.trimestres) assert.equal(q.comparaison_ca3, 'à comparer : CA3 introuvable');
});

test('HC3-9 : entité sans horsChamp ni notesFrais : sortie identique à ca3-entite-5 hors version et comparaison_ca3', () => {
  const r = calculerCa3(base({ tvaCfg: TVA0 }));
  for (const q of r.trimestres) assert.equal(q.hors_champ, undefined);
  const m = r.trimestres.flatMap((q) => q.cases.deductible.manque);
  for (const id of ['av1', 'ge1', 'lo1', 'n1', 'k2', 'f1', 'r0']) assert.deepEqual(m.filter((x) => x.id === id).map((x) => x.raison), ['débit sans facture reliée (TVA non lue)'], id);
  const sansChamp = (x) => JSON.parse(JSON.stringify({ ...x, version: null, trimestres: x.trimestres.map(({ comparaison_ca3, ...q }) => q) }));
  assert.deepEqual(sansChamp(r), V5.sansComplet);
});

test('HC3-10 : config réelle : chaque horsChamp a un texte, jamais une famille déductible ; plus de « impots.gouv non lu » dans le jeu tva', () => {
  const cfg = JSON.parse(readFileSync(new URL('../config/classement-entites.json', import.meta.url), 'utf8'));
  let vu = 0;
  for (const [e, c] of Object.entries(cfg.entites || {})) {
    const tva = c.tva || {};
    for (const h of tva.horsChamp || []) {
      vu++;
      assert.ok(typeof h.texte === 'string' && h.texte.trim(), `${e} : texte obligatoire`);
      assert.ok(typeof h.nature === 'string' && h.nature.trim(), `${e} : nature obligatoire`);
      assert.ok(!(tva.deductible || []).includes(h.famille), `${e} : famille ${h.famille} à la fois déductible et hors champ`);
      assert.ok(!/\d{3,}/.test(JSON.stringify(h).replace(/art\. \d+/g, '')), `${e} : aucun montant ni numéro`);
    }
    assert.ok(!/impots\.gouv non lu/.test(JSON.stringify(tva)), `${e} : texte deposee à jour`);
  }
  assert.ok(vu >= 3);
  const fci = Object.values(cfg.entites).find((c) => c.tva && c.tva.horsChamp);
  assert.equal(Object.values(fci.tva.deposees)[0], 'déposée introuvable : CA3 de l\'exercice absentes de l\'espace impôts (constat du 27/12/2026)');
});

test('HC3-11 : moisDuVirement garde mois et forme, ajoute repere ; nette exportée sans changement', () => {
  assert.deepEqual(moisDuVirement('vir frais mars 2025'), { mois: ['2025-03'], forme: 'note', repere: true });
  assert.deepEqual(moisDuVirement('vir km avril 25'), { mois: ['2025-04'], forme: 'releve-km', repere: true });
  assert.deepEqual(moisDuVirement('vir dupontel'), { mois: [], forme: 'note', repere: false });
  assert.equal(nette('12.03  VIR  Frais  Décembre 2025'), 'vir frais decembre 2025');
});
