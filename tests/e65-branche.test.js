// Lot e65-branche : contrôle de format (liasse-format.js › controleFormat) appelé par rangerLiasseEntite, rangé dans le jeu
// « liasse-appli-<e> », rendu par l'appli et écrit sur une ligne à part du robot. Journal et réglages inventés (montants en centimes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { rangerLiasseEntite } from '../api/_compta_liasse_entite.js';
import { journalEntite } from '../compta/preuves/pieces-entite.mjs';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { controleFormat, texteFormat } from '../compta/faits/liasse-format.js';

const CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
const b = (/** @type {number} */ debit, /** @type {number} */ credit) => ({ debit, credit, solde: debit - credit, statut: 'prouve' });
const journal = (/** @type {number} */ an) => ({
  balance: { '101300': b(0, 100000), '512000': b(190000, 30000), '706000': b(0, 90000), '613200': b(30000, 0) }, // inventé
  statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${an}-12-31`, egal: true }] },
});
async function base(/** @type {number} */ an, /** @type {boolean} */ avecJournal) {
  const faits = creerFaits(stockageMemoire());
  if (avecJournal) { const c = journal(an), k = cleJeu('journal-chelsy', an, c); await faits.ajouter([[k, c], [cleFin('journal-chelsy', an, new Date('2026-12-01T00:00:00Z')), { jeu: k }]]); }
  return faits;
}
const ranger = (/** @type {number} */ an, /** @type {any} */ faits) => rangerLiasseEntite(an, 'CHELSY', { faits, cfg: CFG, maintenant: new Date('2026-12-02T00:00:00Z') });

test('E65B-1 : exercice 2025 : format ok rangé et rendu, cases et compteur identiques au calcul sans contrôle', async () => {
  for (const avec of [true, false]) {
    const faits = await base(2025, avec);
    const r = await ranger(2025, faits);
    assert.equal(r.ok, true); assert.equal(r.format, 'ok');
    const v = (await faits.jeuActif('liasse-appli-chelsy', 2025)).valeur;
    assert.deepEqual(v.format, { ok: true, erreur: null, total: LIASSE_CASES.cases.length, absentes: [], sans_statut: [], hors_liste: [] });
    assert.equal(Object.keys(v.cases).length, LIASSE_CASES.cases.length);
    assert.deepEqual(controleFormat({ cases: v.cases }, 2025), v.format); // le champ rangé = le contrôle des cases rangées
    assert.equal(r.total, LIASSE_CASES.cases.length); assert.equal(r.journal, avec);
  }
});

test('E65B-2 : exercice 2026 : erreur millésime 2027 nommée, jeu rangé quand même ; 2024 : pas de liste 2025', async () => {
  const faits = await base(2026, true);
  const r = await ranger(2026, faits);
  assert.equal(r.ok, true); assert.match(r.format, /millésime 2027 pas encore écrite/);
  const v = (await faits.jeuActif('liasse-appli-chelsy', 2026)).valeur;
  assert.equal(v.format.ok, false); assert.equal(Object.keys(v.cases).length, LIASSE_CASES.cases.length);
  const r4 = await ranger(2024, await base(2024, true));
  assert.match(r4.format, /pas de liste pour le millésime 2025/);
});

test('E65B-3 : second passage identique = inchangé (une seule réécriture)', async () => {
  const faits = await base(2025, true);
  const r1 = await ranger(2025, faits), r2 = await ranger(2025, faits);
  assert.equal(r1.deja, false); assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.equal(r2.format, 'ok');
});

test('E65B-4 : texteFormat : ok, erreur avant les listes, incomplet compté, illisible', () => {
  assert.equal(texteFormat({ ok: true, erreur: null, absentes: [], sans_statut: [], hors_liste: [] }), 'ok');
  assert.equal(texteFormat({ ok: false, erreur: 'liste absente', absentes: [], sans_statut: [], hors_liste: [] }), 'liste absente');
  const sans = Object.fromEntries(LIASSE_CASES.cases.slice(1).map((c) => [`${c.formulaire}|${c.case}`, { statut: 'a-prouver' }]));
  sans['2033-B|9999'] = { statut: 'juste' }; const id0 = `${LIASSE_CASES.cases[1].formulaire}|${LIASSE_CASES.cases[1].case}`; sans[id0] = { statut: 'autre' };
  assert.equal(texteFormat(controleFormat({ cases: sans }, 2025)), 'incomplet : 1 absente(s), 1 sans statut, 1 hors liste');
  assert.equal(texteFormat(controleFormat({ cases: null }, 2025)), 'liasse produite illisible : objet « cases » attendu');
  assert.equal(texteFormat(null), 'contrôle de format illisible');
});

const JCFG = JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));
const LIASSE = { ok: true, deja: false, total: 360, justes: 48, a_prouver: 311, ecarts: 1, illisibles: 0, sans_cause: 1, causes_globales: 0, journal: true, plaquette: true, ecrites: 2 };
function appel(/** @type {any} */ liasse) {
  return async (/** @type {string} */ q) => {
    if (q.startsWith('op=fecfaits')) return { ok: true, lignes: 1 };
    if (q.startsWith('op=piecesentite')) return { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true };
    if (q.startsWith('op=liasseentite')) return liasse;
    if (q.startsWith('op=ouvertureentite')) return { ok: true, deja: true, statut: 'repris-egal', depot: 'non-prouve', raisons: [], dits: [], compteurs: { lignes: 2, egales: 2, zero: 0, ecarts: 0, non_lues: 0, non_comparees: 0 } }; // lot ouverture-entites-2026-1
    if (q.startsWith('op=formefec')) return { ok: true, statut: 'forme-brouillard', ecritures: 1, lignes: 2, erreurs: {}, alertes: {}, dits: {} }; // étape 71
    return { ok: true, ecritures: 1, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 1, soldes: 1, refusees: 0, aProuver: 0, comptes: 1, egaux: 1, ecarts: 0, sansCause: 0, controlesOk: true };
  };
}

test('E65B-5 : robot : ligne à part « format ok », ::warning:: non bloquant, aucune ligne sans champ format', async () => {
  /** @type {string[]} */ let log = [];
  assert.equal(await journalEntite(2025, 'CHELSY', appel({ ...LIASSE, format: 'ok' }), (m) => log.push(m), JCFG), 0);
  assert.ok(log.includes('liasse appli CHELSY 2025 : format ok'), log.join('\n'));
  log = [];
  const err = 'liste des cases du millésime 2027 pas encore écrite (formulaires DGFiP de 2027) : seule celle du millésime 2026 existe';
  assert.equal(await journalEntite(2026, 'CHELSY', appel({ ...LIASSE, format: err }), (m) => log.push(m), JCFG), 0);
  const w = log.filter((l) => l.includes('format'));
  assert.equal(w.length, 1); assert.ok(w[0].startsWith('::warning::liasse appli CHELSY 2026 : format : liste des cases du millésime'), w[0]);
  assert.ok(!/\d{5,}/.test(w[0]));
  log = [];
  assert.equal(await journalEntite(2025, 'CHELSY', appel(LIASSE), (m) => log.push(m), JCFG), 0);
  assert.ok(!log.some((l) => /format|undefined/.test(l)), log.join('\n'));
  assert.ok(log.some((l) => l.startsWith('liasse appli CHELSY 2025 : 48 justes sur 360')));
});
