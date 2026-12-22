// Lot F2 FCI (D113, 14/12/2026) : onglet Agenda d'une société à l'IS, au même modèle que la location meublée : une liste par date
// limite, retards en tête, « qui le fait », lien, tâches sans date à part. Échéances = calendrier de la photo société
// (api/_compta_etat.js › calendrierDe, config/calendrier.json réel). Aucun montant inventé (CA3 2026 et CFE 2026 non lues).
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { calendrierDe } from '../api/_compta_etat.js';
import { echeances } from '../api/_calendrier.js';
import { FCI } from '../api/_config.js';

const require = createRequire(import.meta.url);
require('../public/compta-ui.js'); require('../public/compta-agenda.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;
const ENT = { id: 'x', nom: 'Société X', type: 'societeIS' };
const texte = (h) => h.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const blocs = (h) => [...h.matchAll(/<div class="ag2-it[^"]*" data-tache="([^"]+)" data-date="([^"]*)">([\s\S]*?)<\/div><\/div>(?=<div class="ag2-it|<\/div><\/section>)/g)].map((m) => ({ cle: m[1], date: m[2], h: m[3], t: texte(m[3]) }));
// État de gestion réduit (forme etat_gestion) : papiers attendus sans date et lignes à justifier
const D = { annee: 2026, controle: { le: '2026-12-17T03:00:00.000Z' }, manquants: [{ document: 'Factures du mois', periode: '2026-11', libelle: 'nov.', ou: 'factures' }], banque: { aJustifier: [{ date: '2026-11-02', montant: 12 }] }, a_verifier: [], a_classer: [] };

// action 75 (22/12/2026) : 2027 est écrit dans la configuration ; calendrier d'une année dont le rythme de TVA n'est pas encore écrit
const periodiciteLue = Object.fromEntries(Object.entries(FCI.tva.periodiciteLue).filter(([an]) => an !== '2027'));
const non2027 = { echeances: (c, j, o) => echeances(c, j, { ...o, societes: { FCI: { ...FCI, tva: { ...FCI.tva, periodiciteLue } } } }) };

async function ecran(auj, deps = {}) {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(`${auj}T10:00:00Z`) });
  try {
    const cal = await calendrierDe('fci', { auj, ...deps });
    const photo = { type: 'societeIS', an: 2026, agenda: 'ok', rdv: [], ...cal };
    return { cal, h: V.agenda(ENT, { ...D, _photo: photo }, ui) };
  } finally { mock.timers.reset(); }
}

test('F2 (D113) : Agenda société : échéances datées du calendrier, retards en tête, qui le fait, tâches sans date à part', async () => {
  const { cal, h } = await ecran('2026-12-17');
  assert.ok(!cal.calendrierErreur, cal.calendrierErreur);
  assert.ok(cal.calendrier.length >= 10, 'échéances FCI servies par la photo');
  const B = blocs(h), dates = B.filter((b) => b.cle === 'calendrier');
  assert.equal(dates.length, cal.calendrier.length, 'chaque échéance du calendrier est une ligne datée');
  for (const t of [/CFE 2026/, /TVA du 4e trimestre 2026 \(CA3\)/, /DAS2/, /IFU 2561/, /liasse 2065/, /solde de l&#39;impôt sur les sociétés \(2572\)/, /acomptes d&#39;impôt sur les sociétés/, /Approuver les comptes 2026/, /greffe/]) assert.ok(dates.some((b) => t.test(b.t)), String(t));
  // CFE 2026 (15/12/2026) passée au 17/12 : en retard, en tête de liste, étiquette rouge
  assert.equal(B[0].cle, 'calendrier'); assert.match(B[0].t, /CFE 2026/); assert.match(B[0].h, /ag2-late/); assert.match(B[0].t, /en retard de 2 jours/);
  // D115 (F5, G12) : les tâches sans date (« À faire maintenant ») juste après les retards, avant les mois
  assert.match(h, /data-groupe="retard"[\s\S]*data-groupe="sans-date"[\s\S]*data-groupe="2027-01"/);
  assert.match(h, /À faire maintenant/);
  assert.doesNotMatch(texte(h).split(' Sources ')[0], / de FCI\b/, 'D115 (G6) : plus de « de FCI » dans les titres');
  assert.doesNotMatch(texte(h).split(' Sources ')[0], /config\/|docs\/|LISTE-100/, 'D115 (G1, G2) : aucun chemin de fichier à l’écran (hors Sources)');
  // qui le fait : une étiquette par ligne datée (règles de config/calendrier.json › quiFait)
  assert.ok(dates.every((b) => /data-qui/.test(b.h)), 'qui le fait sur chaque échéance');
  // tâches sans date (papiers, lignes à justifier) à part, juste après les retards (D115, G12)
  const sd = B.filter((b) => !b.date);
  assert.deepEqual(sd.map((b) => b.cle), ['papiers', 'justifier']);
  const iSd = B.findIndex((b) => !b.date);
  assert.ok(B.slice(0, iSd).every((b) => /en retard/.test(b.t)) && B.slice(iSd + 2).every((b) => !!b.date), 'retards, puis sans date, puis datées');
  // Comment faire sur les tâches qui ont une aide ; texte propre à la location meublée absent
  assert.match(h, /Comment faire/);
  assert.doesNotMatch(texte(h), /appartement|loyer|location meublée|plateforme de réservation/i);
});

test('action 75 : TVA 2027 au trimestre à l’écran : 4 CA3 datées, source de la loi citée, aucune « à confirmer »', async () => {
  const { cal, h } = await ecran('2026-12-22');
  const tva = cal.calendrier.filter((c) => /Déclarer la TVA/.test(c.quoi));
  assert.deepEqual(tva.map((c) => [c.date, c.etat]), [['2027-01-15', 'proche'], ['2027-04-15', 'à venir'], ['2027-07-15', 'à venir'], ['2027-10-15', 'à venir']]);
  assert.match(h, /<li>Déclarer la TVA du 1er trimestre \(CA3\) : (?:(?!<\/li>)[\s\S])*régime simplifié supprimé/);
  assert.doesNotMatch(h, /Rythme 2027 à confirmer/);
});

test('F2 (D113) : TVA : CA3 du 4e trimestre 2026 ferme (régime 2026 cité), T1 à T3 2027 « à confirmer » ; aucun montant inventé', async () => {
  const { cal, h } = await ecran('2026-12-17', { calendrier: non2027 });
  const tva = cal.calendrier.filter((c) => /Déclarer la TVA/.test(c.quoi)); // D115 (F5) : titre en mots simples
  assert.equal(tva.filter((c) => /4e trimestre 2026/.test(c.quoi)).length, 1, 'une seule CA3 du 4e trimestre 2026');
  const t4 = tva.find((c) => /4e trimestre 2026/.test(c.quoi));
  assert.equal(t4.date, '2027-01-15'); assert.equal(t4.etat, 'proche'); assert.equal(t4.confirmee, false); assert.ok(!t4.aConfirmer);
  assert.match(t4.sourcePeriodicite, /TVA au trimestre/);
  assert.deepEqual(tva.filter((c) => c !== t4).map((c) => [c.date, c.etat]), [['2027-04-15', 'à confirmer'], ['2027-07-15', 'à confirmer'], ['2027-10-15', 'à confirmer']]);
  const B = blocs(h);
  const b4 = B.find((b) => /4e trimestre 2026/.test(b.t));
  assert.match(b4.t, /estimée/, 'jour exact dans l’espace professionnel : date estimée');
  assert.match(h, /Sources[\s\S]*<li>Déclarer la TVA du 4e trimestre 2026 \(CA3\) : (?:(?!<\/li>)[\s\S])*périodicité de TVA lue : (?:(?!<\/li>)[\s\S])*TVA au trimestre/);
  assert.doesNotMatch(h, /<li>Déclarer la TVA du 1er trimestre \(CA3\) : (?:(?!<\/li>)[\s\S])*périodicité de TVA lue/, 'ligne « à confirmer » : pas de périodicité lue citée');
  // D115 (F5, G1) : une note courte sur la ligne ; la raison complète (sources, LISTE-100…) seulement dans « Sources »
  const autres = B.filter((b) => /1er trimestre|2e trimestre|3e trimestre/.test(b.t));
  assert.equal(autres.length, 3);
  assert.ok(autres.every((b) => /Rythme 2027 à confirmer \(en 2026 : chaque trimestre\)/.test(b.t) && !/LISTE-100|périodicité 2027 non écrite/.test(b.t)));
  assert.match(h, /Sources[\s\S]*à confirmer : périodicité 2027 non écrite/);
  // montants inconnus (CA3 2026 non lues, avis de CFE 2026 non lu) : aucun montant sur ces lignes
  for (const b of B.filter((x) => /la TVA|CFE 2026/.test(x.t))) assert.doesNotMatch(b.t, /\d\s?€/, b.t);
});
