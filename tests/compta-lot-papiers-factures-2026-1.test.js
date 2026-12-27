// Lot papiers-factures-2026-1 (27/12/2026, étape 76) : factures Cleerz et Booking triées par ce qui est imprimé, à partir de 2026.
// Textes inventés à la mise en page des vraies (pdftotext -layout) ; règles et lecteurs réels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { rangerFacture, relireFacturesBase } from '../api/_compta_faits_factures.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { INTERMEDIAIRES, listerPieces } from '../api/_compta_intermediaires.js';
import { candidat, identifier, nomDUneAutreAnnee, papiersDuJuge, reglesPapier } from '../compta/preuves/papier.js';
import { LECTEURS_FACTURES } from '../compta/faits/factures.js';
import { LECTEURS } from '../compta/preuves/pieces.js';

const CL = 'cleerz-courbevoie', BK = 'booking-saint-maurice';
const source = (/** @type {string} */ id) => /** @type {any} */ (INTERMEDIAIRES.sources.find((s) => s.id === id));
const R26 = (/** @type {string} */ id) => /** @type {any} */ (reglesPapier(id, 2026, source(id).proprietes));
const numero = (/** @type {string} */ bien) => /** @type {string} */ (Object.keys(source(BK).proprietes).find((k) => source(BK).proprietes[k] === bien));
const SM = numero('saint-maurice'), ARLES = numero('arles');

const cleerz = (mois = 'octobre 2026', date = '31 oct. 2026', ttc = '300,00') => ['                         Envoyée par', '                         CLEERZ', '                         1 rue Fictive',
  'Facture                                    2 rue Inventée', 'Numéro                 F-1', `Date d’émission        ${date}`, 'Type de vente          Prestations de services', '',
  `Facture de prestation - ${mois} - PRS - T1`, '', `Prestations de conciergerie                      1          ${ttc} €`, `                                         Total TTC   ${ttc} €`, 'Total encaissé sur les plateformes : 900,00 €', ''].join('\n');
const booking = (du = '01/11/2026', au = '30/11/2026', n = SM, titre = 'FACTURE', ventes = '900,00') => ['                                        Booking.com B.V.', '                                        1 rue Fictive', '',
  `Identifiant de l'hébergement :          ${n}`, 'Numéro de facture :                     1', 'Date :                                  03/12/2026', `Période :                               ${du} - ${au}`, '', `                       ${titre}`, '',
  `Réservations            EUR ${ventes}        EUR 170,00`, 'Montant total dû                            EUR 170,00', ''].join('\n');
const RAPPORT = 'CLEERZ\nPériode : Octobre 2026\nRapport de gestion\nFactures fournisseur refacturées 10,00\n';

const pap = (/** @type {string} */ id, /** @type {string} */ nom, /** @type {string} */ texte, octets = id, modifie = 'j1') => ({ id, nom, modifie, texte, octetsSha: createHash('sha256').update(octets).digest('hex') });
/** robot simulé : liste, lecture de ce qui est demandé, rangement */
function banc(/** @type {string} */ id, an = 2026) {
  const faits = creerFaits(stockageMemoire()); let n = 0;
  const passe = async (/** @type {any[]} */ papiers, src = source(id)) => {
    const nu = papiers.map(({ texte: _t, octetsSha: _o, ...x }) => x), d = { faits, source: src, lister: /** @type {any} */ (async () => ({ sources: [{ id, annee: nu, precedente: [] }] })), maintenant: new Date(Date.UTC(2026, 11, 26, n++)) };
    const a = /** @type {any} */ (await rangerFacture('j', an, id, {}, d)); if (!a.ok || a.deja || !a.aLire.length) return { ...a, demandes: [] };
    const demandes = a.aLire.map((/** @type {any} */ x) => x.id);
    return { .../** @type {any} */ (await rangerFacture('j', an, id, { fichiers: papiers.filter((x) => demandes.includes(x.id)) }, d)), demandes };
  };
  return { faits, passe, jeu: async () => /** @type {any} */ (await faits.jeuActif(id, an)).valeur };
}
const juge = (/** @type {string} */ id, /** @type {any[]} */ papiers, an = 2026) => papiersDuJuge(papiers, an, R26(id), source(id).motif, (t, n) => LECTEURS[source(id).lecteur](t, n, source(id)));
const douteux = (/** @type {any} */ v) => v.a_prouver.filter((/** @type {any} */ x) => x.doc);

test('noms à ouvrir et règles : rien avant 2026', () => {
  for (const id of [CL, BK]) assert.equal(reglesPapier(id, 2025, {}), null);
  for (const n of ['2026-10 - Facture Cleerz - Courbevoie.pdf', '2026-10 - Cleerz - Rapport gestion.pdf']) assert.ok(candidat(R26(CL), n), n);
  for (const n of ['2026-02-03 - Booking - Commission janvier - x.pdf', '2026-12-03 - Facture commission Booking novembre 2026.PDF']) assert.ok(candidat(R26(BK), n), n);
  for (const n of ['2026 - Booking - Factures.zip', '2026-10 - Facture Artisan.pdf']) assert.ok(!candidat(R26(BK), n), n);
});

test('en-tête, établissement et période imprimés', () => {
  const nom = '2026-01 - Cleerz Booking.pdf', c = (/** @type {string} */ t, n = nom) => identifier(t, R26(CL), n, source(CL).motif), b = (/** @type {string} */ t, n = nom) => identifier(t, R26(BK), n, source(BK).motif);
  assert.deepEqual(c(cleerz()), { nature: 'oui', periode: '2026-10' }); assert.deepEqual(b(booking()), { nature: 'oui', periode: '2026-11' });
  assert.deepEqual(b(booking().replace('hébergement', 'établissement')), { nature: 'oui', periode: '2026-11' });
  assert.deepEqual(b(booking(undefined, undefined, ARLES)), { nature: 'autre' }, 'Arles : jamais compté ici');
  assert.match(String(b(booking(undefined, undefined, '1')).raison), /établissement inconnu/); assert.match(String(b(booking(undefined, undefined, `${SM}1`)).raison), /établissement inconnu/);
  assert.match(String(identifier(booking(), /** @type {any} */ (reglesPapier(BK, 2026)), nom).raison), /inconnu/, 'sans configuration : rien d\'accepté');
  assert.deepEqual(c(RAPPORT, '2026-10 - Cleerz - Rapport gestion.pdf'), { nature: 'autre' }); assert.deepEqual(c(RAPPORT, '2026-10-01 - Cleerz - Relevé de versement.pdf'), { nature: 'autre' });
  for (const n of ['2026-10 - Facture Cleerz.pdf', '2026-10 - Cleerz - Avoir.pdf', '2026-10 - Cleerz - Commission.pdf']) assert.match(String(c(RAPPORT, n).raison), /en-tête non reconnu/, n);
  assert.deepEqual(c(booking(), '2026-10 - Facture Cleerz Booking.pdf'), { nature: 'autre' }, 'reconnu par une autre source');
  for (const t of [cleerz().replace('Facture   ', 'Avoir     '), booking(undefined, undefined, undefined, 'NOTE DE CRÉDIT')]) { const r = t.includes('Booking') ? b(t) : c(t); assert.equal(r.nature, 'illisible'); assert.match(String(r.raison), /avoir/); }
  // relecture : un avoir dont les montants sont imprimés positifs n'est jamais une facture, même si le mot « Facture » est imprimé seul
  for (const [x, n] of [[cleerz().replace('Facture   ', "Facture d'avoir "), nom], [cleerz().replace('Numéro  ', "Facture d’origine F-0\nNuméro  ").replace('Facture   ', 'Avoir     '), nom], [cleerz(), '2026-10 - Cleerz - Avoir.pdf'], [cleerz().replace('Type de vente', 'Annule et remplace la facture F-0\nType de vente'), nom]]) assert.match(String(c(x, n).raison), /avoir/, n);
  for (const [x, n] of [[booking().replace('FACTURE', 'FACTURE\n  Note de crédit'), nom], [booking(), '2026-12 - Booking - Note de crédit.pdf']]) assert.match(String(b(x, n).raison), /avoir/, n);
  assert.equal(c('CLEERZ\nAvoir de prestation - octobre 2026\n', '2026-10 - Cleerz.pdf').nature, 'illisible', 'titre d\'avoir sous un nom neutre'); assert.deepEqual(b(booking(undefined, undefined, ARLES, 'AVOIR')), { nature: 'autre' });
  assert.match(String(b(booking() + booking('01/10/2026', '31/10/2026', ARLES)).raison), /plusieurs papiers/); assert.match(String(c(cleerz() + cleerz('novembre 2026')).raison), /plusieurs papiers/);
  for (const [du, au] of [['01/11/2026', '31/12/2026'], ['02/11/2026', '30/11/2026'], ['31/02/2026', '31/02/2026']]) assert.equal(b(booking(du, au)).nature, 'illisible');
  for (const m of ['brumaire 2026', 'octobre']) assert.notEqual(c(cleerz(m), '2026-10 - Facture Cleerz.pdf').nature, 'oui', m);
});

test('décembre nommé en janvier : reste de l\'année de décembre', () => {
  assert.equal(nomDUneAutreAnnee('2027-01-03 - Booking - Commission décembre.pdf', 2026), false); assert.equal(nomDUneAutreAnnee('2027-01-03 - Booking - Commission janvier.pdf', 2026), true);
  assert.equal(nomDUneAutreAnnee('2026-03 - Booking - décembre.pdf', 2027), true); assert.equal(nomDUneAutreAnnee('Booking - décembre.pdf', 2026), false);
});

test('rangement Booking : bons mois, Arles écarté, avoir et inconnu à prouver avec leur mois', async () => {
  const b = banc(BK), l = [pap('a', '2026-12-03 - Facture commission Booking novembre 2026.pdf', booking()), pap('b', '2026-11-03 - Booking - Commission octobre.pdf', booking('01/10/2026', '31/10/2026', ARLES)),
    pap('c', '2026-10-03 - Booking - Commission septembre.pdf', booking('01/09/2026', '30/09/2026', '1')), pap('d', '2026-10-04 - Booking - Avoir août.pdf', booking('01/08/2026', '31/08/2026', SM, 'AVOIR')),
    pap('e', '2026-01-03 - Booking - Commission décembre.pdf', booking('01/12/2025', '31/12/2025')), pap('f', '2027-01-03 - Booking - Commission décembre.pdf', booking('01/12/2026', '31/12/2026')), pap('g', '2027-01-05 - Booking - Commission décembre scan.pdf', '')];
  const r = await b.passe(l), v = await b.jeu(); assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(r.papiers, { autres: 1, illisibles: 3, copies: 0, horsExercice: 1 });
  assert.deepEqual(v.lignes.map((/** @type {any} */ x) => [x.bien, x.periode, x.montants.ventes, x.montants.commission]).sort(), [['saint-maurice', '2026-11', 90000, 17000], ['saint-maurice', '2026-12', 90000, 17000]]);
  assert.deepEqual(douteux(v).map((/** @type {any} */ x) => x.periode).sort(), ['2026-08', '2026-09', null].sort()); assert.ok(douteux(v).every((/** @type {any} */ x) => /^doc:/.test(x.doc)), JSON.stringify(douteux(v)));
  assert.ok(v.a_prouver.some((/** @type {any} */ x) => !x.doc && /^complétude/.test(x.raison))); assert.ok(!JSON.stringify(v.ecartes).includes('Booking'), 'aucun nom gardé');
  const deux = await b.passe(l); assert.equal(deux.deja, true); assert.equal(deux.ecrites, 0);
  const s = source(BK); assert.equal((await b.passe(l, { ...s, proprietes: { ...s.proprietes, 1: 'saint-maurice' } })).demandes.length, l.length, 'établissements changés : tout relu');
  assert.deepEqual((await b.jeu()).lignes.map((/** @type {any} */ x) => x.periode).sort(), ['2026-09', '2026-11', '2026-12']);
  const j = juge(BK, l); assert.deepEqual([j.autres, j.illisibles, j.copies], [1, 3, 0]); assert.deepEqual(j.docs.filter((x) => !x.aProuver).map((x) => [x.periode, !!x.precedente]).sort(), [['2025-12', true], ['2026-11', false], ['2026-12', false]]);
});

test('rangement Cleerz : mois imprimé, rapport écarté, copies, doublon', async () => {
  const b = banc(CL), l = [pap('a', '2026-11 - Facture Cleerz - Courbevoie.pdf', cleerz(), 'A'), pap('b', '2026-10 - Facture Cleerz (2).pdf', cleerz(), 'B'), pap('c', '2026-10 - Cleerz - Rapport gestion.pdf', RAPPORT), pap('d', '2027-01 - Facture Cleerz.pdf', cleerz('décembre 2026', '31 déc. 2026'))];
  const r = await b.passe(l), v = await b.jeu(); assert.deepEqual(r.papiers, { autres: 1, illisibles: 0, copies: 1, horsExercice: 0 });
  assert.deepEqual(v.lignes.map((/** @type {any} */ x) => [x.bien, x.periode, x.montants.ttc]).sort(), [['courbevoie', '2026-10', 30000], ['courbevoie', '2026-12', 30000]]);
  assert.equal(v.a_prouver.length, 10, 'dix mois absents'); assert.match(v.regle, /période imprimée sur la facture/); assert.match(v.libelle_revenu, /exercice = période imprimée$/);
  assert.equal((await b.passe(l)).deja, true);
  const garde = v.docs.find((/** @type {any} */ x) => x.periode_imprimee === '2026-10').id, sans = await b.passe(l.filter((x) => x.id !== garde)); assert.deepEqual([sans.ok, sans.demandes, sans.papiers.copies], [true, [], 0]); assert.deepEqual((await b.jeu()).totaux, v.totaux);
  const c = banc(CL), m = [l[0], pap('z', '2026-10 - Facture Cleerz rectifiée.pdf', cleerz(undefined, undefined, '400,00'))]; await c.passe(m); const w = await c.jeu();
  assert.equal(w.lignes.length, 1); assert.match(douteux(w)[0].raison, /même mois/); assert.deepEqual(juge(CL, m).docs.map((x) => [x.periode, x.montants]), [['2026-10', {}]]);
  const vide = banc(CL); assert.equal((await vide.passe([l[2]])).ok, true); assert.equal((await vide.jeu()).lignes.length, 0);
});

test('fichier sans date de modification : papier écarté reconnu à ses octets, rien relu', async () => {
  const b = banc(CL), l = [pap('a', '2026-10 - Facture Cleerz.pdf', cleerz()), pap('c', '2026-10 - Cleerz - Rapport gestion.pdf', RAPPORT)].map(({ modifie: _m, ...x }) => x);
  const d = { faits: b.faits, lister: /** @type {any} */ (async () => ({ sources: [{ id: CL, annee: l.map(({ id, nom }) => ({ id, nom })), precedente: [] }] })), telecharger: /** @type {any} */ (async (/** @type {any} */ _at, /** @type {string} */ id) => Buffer.from(id)) };
  assert.equal(/** @type {any} */ (await rangerFacture('j', 2026, CL, { fichiers: /** @type {any} */ (l) }, d)).lus, 2); assert.equal(/** @type {any} */ (await rangerFacture('j', 2026, CL, {}, d)).deja, true);
});

test('relecture depuis la base : période imprimée et papiers écartés gardés', async () => {
  const L = /** @type {any} */ (LECTEURS_FACTURES.booking), neuf = L.version, b = banc(BK), l = [pap('a', '2026-12-03 - Facture Booking novembre.pdf', booking(), 'A'), pap('b', '2026-12-04 - Facture Booking copie.pdf', booking(), 'B'), pap('c', '2026-11 - Booking - Commission.pdf', booking(undefined, undefined, '1')), pap('d', '2026-11 - Booking - autre.pdf', RAPPORT)];
  L.version = L.memesMontants[0]; try { await b.passe(l); } finally { L.version = neuf; }
  const v = await b.jeu(), textes = new Map(l.map((x) => [`texte-piece:${x.octetsSha}`, { origine: 'texte', complet: true, tronque: false, texte: x.texte }]));
  const depot = { etatLire: async (/** @type {string} */ k) => textes.get(k) || null };
  const r = await relireFacturesBase(2026, { faits: b.faits, depot, sources: [source(BK)], maintenant: new Date(Date.UTC(2026, 11, 26, 0, 30)) }); assert.equal(r.sources[0].code, 'relues', JSON.stringify(r));
  const w = await b.jeu(); assert.equal(w.version_code, neuf); assert.deepEqual(w.totaux, v.totaux); assert.deepEqual(w.docs.map((/** @type {any} */ x) => x.periode_imprimee), ['2026-11']); assert.deepEqual(w.ecartes.map((/** @type {any} */ x) => x.nature).sort(), ['autre', 'illisible']);
  assert.deepEqual((await b.passe(l)).demandes, ['b'], 'seule la copie est relue'); assert.deepEqual((await b.jeu()).totaux, v.totaux);
});

test('2025 : motif de nom et mois du nom, aucun champ nouveau ; dossier suivant pas lu', async () => {
  const b = banc(CL, 2025), l = [pap('a', '2025-10 - Cleerz - Facture x.pdf', cleerz('novembre 2025', '31 oct. 2025'))]; const r = await b.passe(l), v = await b.jeu();
  assert.equal(r.papiers, undefined); assert.equal(v.lignes[0].periode, '2025-10'); assert.ok(!/papier|ecartes|nom_sha|periode_imprimee|octets_sha/.test(JSON.stringify({ ...v, regle: '' }))); assert.match(v.regle, /exercice = règle « nom » de la config ;/);
  const reel = globalThis.fetch; /** @type {string[]} */ const vus = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => { const d = decodeURIComponent(String(u)); vus.push(d); return { ok: true, status: 200, json: async () => ({ value: /LMNP26/.test(d) ? [{ id: 'n', name: '2026-10 - Facture Cleerz - Courbevoie.pdf', file: {} }] : [] }) }; });
  try { const p = async (/** @type {number} */ an) => /** @type {any} */ (await listerPieces('j', an)).sources.find((/** @type {any} */ s) => s.id === CL).annee.length; assert.equal(await p(2025), 0); assert.equal(await p(2026), 1); } finally { globalThis.fetch = reel; }
});
