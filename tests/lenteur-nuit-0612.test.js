// 06/12 : le contrôle de bout en bout du robot « sauvegarde » ratait 9 fois sur 10 (« ce qui manque participations : trop lent
// (20 s) »). Cause : chaque case en manque relisait TOUS les mails envoyés de l'année (citation, signature, accents, date de
// Paris refaits ~3 000 × 50 fois : 8 s de calcul pour FCI), et les lectures OneDrive / base partaient l'une après l'autre.
// Le seuil de 20 s n'est pas relâché : le calcul est plus rapide, avec le même résultat.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { etatDepuisFichiers, demandeDe, relevesPourBanque, SOCIETES, mailsEnvoyes, ENVOIS } from '../api/_gestion.js';
import { lireParLots, relevesComptes } from '../api/_releves.js';
import { texteDe } from '../api/_compta.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
const testD = testDonnees('releves-fci-2026/');

const mail = (i, an = 2026) => ({ titre: i % 5 ? `RE: point ${i}` : `Demande ${i}`, texte: `Bonjour,\nMerci de m'envoyer le document divers ${i}.\nLe mar. 4 nov. 2026 à 10:12, X <x@y.fr> a écrit :\n> blabla\nCordialement\nFranck Chelli\n06 20 26 14 15`, personnes: 'franck@chelli.fr, compta@cabinet.fr', quand: `${an}-${String(1 + (i % 11)).padStart(2, '0')}-1${i % 10}T10:00:00Z`, lien: null });

test('3 000 mails envoyés : les 4 sociétés calculées en moins de 2 s en tout (avant : 14 s, FCI seule 8 s)', () => {
  const envois = Array.from({ length: 3000 }, (_, i) => mail(i));
  const t = Date.now();
  let manque = 0;
  for (const an of [2025, 2026]) for (const soc of Object.values(SOCIETES)) manque += etatDepuisFichiers(soc, new Map(), an, '2026-12-06', {}, [], envois).total.manque;
  const ms = Date.now() - t;
  assert.ok(manque > 50, `assez de cases en manque pour mesurer (${manque})`);
  assert.ok(ms < 2000, `calcul trop lent : ${ms} ms`);
});

test('même mail relu pour deux papiers : chaque papier garde ses propres mots et années (rien de mémorisé à tort)', () => {
  const e = { titre: 'Bilan 2024', texte: 'Pouvez-vous m’envoyer le bilan 2024 et l’attestation Urssaf 2025 de FCI ?', personnes: 'franck@chelli.fr, compta@cabinet.fr', quand: '2026-02-03T10:00:00Z' };
  const bilan = { mots: /bilan/i }, urssaf = { mots: /urssaf/i };
  const c = (periode) => ({ etat: 'manque', periode });
  const fci = /fci/i;
  // bilan de l'exercice 2025 : le mail ne cite que 2024 collé au mot → pas la demande ; attestation 2025 : oui
  assert.equal(demandeDe({ ...bilan, freq: 'an-1' }, c('2025'), [e], fci), null);
  assert.equal(demandeDe(urssaf, c('2025'), [e], fci)?.date, '2026-02-03');
  assert.equal(demandeDe({ ...bilan, freq: 'an-1' }, c('2025'), [e], fci), null); // relu après : même réponse
  assert.equal(demandeDe(urssaf, c('2025'), [e], /chelsy/i), null); // autre société : pas une demande
  assert.equal(demandeDe(urssaf, c('2025'), [null, 'texte', { quand: 'x' }, e], fci)?.date, '2026-02-03'); // lignes abîmées ignorées
});

test('lectures par lots : 4 à la fois au plus, résultats dans l’ordre, erreurs gardées à leur place', async () => {
  let enCours = 0, max = 0;
  const r = await lireParLots([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4, async (x) => {
    enCours++; max = Math.max(max, enCours);
    await new Promise((ok) => setTimeout(ok, 10 * (11 - x)));
    enCours--;
    if (x === 7) throw new Error('sept');
    return x * 2;
  });
  assert.equal(max, 4);
  assert.deepEqual(r.map((x) => (x.status === 'fulfilled' ? x.value : x.reason.message)), [2, 4, 6, 8, 10, 12, 'sept', 16, 18, 20]);
});

testD('vrais relevés FCI 2026 : lus 4 à la fois (avant un par un), même résultat ; accès refusé remonte', async () => {
  const D = 'releves-fci-2026/';
  const noms = nomsDonnees(D).filter((f) => /^titres/.test(f) || /^\d{4}-\d\d\.txt$/.test(f));
  const fci = Object.values(SOCIETES).find((s) => s.id === 'fci');
  const fichiers = noms.map((n, i) => ({ id: 'f' + i, nom: `2026-${String(i + 1).padStart(2, '0')} - Releve CA Especes titres - FCI.pdf`, src: n }));
  const lus = new Map([['x', { fichiers }]]);
  let enCours = 0, max = 0;
  const lire = async (at, f) => {
    enCours++; max = Math.max(max, enCours);
    await new Promise((ok) => setTimeout(ok, 30));
    enCours--;
    return donnee(D + f.src, 'utf8');
  };
  const t = Date.now();
  const { banque, erreurs } = await relevesPourBanque('t', fci, 2026, lus, lire);
  const ms = Date.now() - t;
  assert.ok(max > 1 && max <= 4, `lectures en même temps : ${max}`);
  assert.ok(ms < 30 * fichiers.length, `${ms} ms pour ${fichiers.length} relevés`);
  const l = banque.get('coupons') || [];
  assert.equal(l.length + erreurs.length, fichiers.length, 'chaque relevé lu une fois : décodé ou erreur dite');
  await assert.rejects(relevesPourBanque('t', fci, 2026, lus, async () => { throw Object.assign(new Error('accès refusé'), { reconnect: true }); }), /accès refusé/);
});

// ---------- 06/12 : relecture de la branche (essais, version du relevé, délai des mails envoyés) ----------
const PDF = fs.readFileSync(new URL('./donnees/factures/facture-facturx.pdf', import.meta.url));
const reponse = (status, corps = '') => new Response(status === 200 ? corps : 'x', { status });
async function avecFetch(faux, fn) { const avant = globalThis.fetch; globalThis.fetch = faux; try { return await fn(); } finally { globalThis.fetch = avant; } }

test('1. OneDrive qui freine (429, 503) : texteDe réessaie ; même fichier demandé 2 fois en même temps = 1 téléchargement', async () => {
  let n = 0;
  const t = await avecFetch(async () => (++n === 1 ? reponse(503) : reponse(200, 'bonjour')), () => texteDe('t', { dossier: 'Essai-essais', nom: 'a.txt', modifie: 'v1' }));
  assert.equal(t, 'bonjour'); assert.equal(n, 2);
  n = 0;
  const [a, b] = await avecFetch(async () => { n++; await new Promise((ok) => setTimeout(ok, 20)); return reponse(200, 'titres'); }, () => Promise.all([texteDe('t', { dossier: 'Essai-partage', nom: 'b.txt', modifie: 'v1' }), texteDe('t', { dossier: 'Essai-partage', nom: 'b.txt', modifie: 'v1' })]));
  assert.deepEqual([a, b, n], ['titres', 'titres', 1]);
  n = 0;
  await assert.rejects(avecFetch(async () => { n++; return reponse(429); }, () => texteDe('t', { dossier: 'Essai-429', nom: 'c.txt' })), /429/);
  assert.equal(n, 3, '3 essais puis l’erreur dite');
});

test('1. relevés de 3 comptes : liste réessayée sur 429 ; 4 téléchargements en même temps AU TOTAL', async () => {
  let enCours = 0, max = 0, listes = 0;
  const faux = async (url) => {
    if (/children/.test(url)) { if (++listes === 1) return reponse(429); return reponse(200, JSON.stringify({ value: Array.from({ length: 5 }, (_, i) => ({ name: `2026-0${i + 1} - Releve ${url.match(/Cpt(\d)/)[1]}.pdf`, lastModifiedDateTime: 'v1' })) })); }
    enCours++; max = Math.max(max, enCours); await new Promise((ok) => setTimeout(ok, 15)); enCours--;
    return new Response(PDF, { status: 200 });
  };
  const rcfg = { comptes: [1, 2, 3].map((k) => ({ compte: 'c' + k, dossier: `Essai-limite/Cpt${k}`, motif: 'Releve' })) };
  const r = await avecFetch(faux, () => relevesComptes('t', rcfg, 2026));
  assert.deepEqual(Object.values(r).map((l) => (Array.isArray(l) ? l.length : l.erreur)), [5, 5, 5]);
  assert.ok(max <= 4, `${max} téléchargements en même temps`);
});

test('2. relevé redéposé sous le même nom : relu (date de modification passée au cache)', async () => {
  let version = 'v1', telecharges = 0;
  const faux = async (url) => {
    if (/children/.test(url)) return reponse(200, JSON.stringify({ value: [{ name: '2026-01 - Releve X.pdf', lastModifiedDateTime: version }] }));
    telecharges++; return new Response(PDF, { status: 200 });
  };
  const rcfg = { comptes: [{ compte: 'c', dossier: 'Essai-redepose', motif: 'Releve' }] };
  await avecFetch(faux, () => relevesComptes('t', rcfg, 2026));
  await avecFetch(faux, () => relevesComptes('t', rcfg, 2026));
  assert.equal(telecharges, 1, 'même version : texte gardé');
  version = 'v2';
  await avecFetch(faux, () => relevesComptes('t', rcfg, 2026));
  assert.equal(telecharges, 2, 'nouvelle version : relue');
});

test('3. mails envoyés : base muette coupée au délai, lecture oubliée, l’appel suivant réessaie', async () => {
  ENVOIS.delete(1999);
  const muette = (path, { signal }) => new Promise((ok, ko) => signal.addEventListener('abort', () => ko(signal.reason)));
  const t = Date.now();
  const garde = setTimeout(() => {}, 3000); // AbortSignal.timeout ne retient pas le test en vie
  await assert.rejects(mailsEnvoyes(1999, { lire: muette, delai: 50 }));
  clearTimeout(garde);
  assert.ok(Date.now() - t < 2000);
  await new Promise((ok) => setImmediate(ok));
  assert.equal(ENVOIS.has(1999), false, 'échec non gardé');
  const r = await mailsEnvoyes(1999, { lire: async () => [{ titre: 'a' }] });
  assert.deepEqual([r.l.length, r.coupe], [1, false]);
  assert.equal(ENVOIS.has(1999), true, 'réussite gardée 10 min');
  ENVOIS.delete(1999);
});
