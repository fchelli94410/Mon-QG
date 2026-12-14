// Lot F2 FCI (D113, 14/12/2026) : onglet Agenda d'une société à l'IS, au même modèle que la location meublée : une liste par date
// limite, retards en tête, « qui le fait », lien, tâches sans date à part. Échéances = calendrier de la photo société
// (api/_compta_etat.js › calendrierDe, config/calendrier.json réel). Aucun montant inventé (CA3 2026 et CFE 2026 non lues).
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { calendrierDe } from '../api/_compta_etat.js';

const require = createRequire(import.meta.url);
require('../public/compta-ui.js'); require('../public/compta-agenda.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;
const ENT = { id: 'x', nom: 'Société X', type: 'societeIS' };
const texte = (h) => h.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const blocs = (h) => [...h.matchAll(/<div class="ag2-it[^"]*" data-tache="([^"]+)" data-date="([^"]*)">([\s\S]*?)<\/div><\/div>(?=<div class="ag2-it|<\/div><\/section>)/g)].map((m) => ({ cle: m[1], date: m[2], h: m[3], t: texte(m[3]) }));
// État de gestion réduit (forme etat_gestion) : papiers attendus sans date et lignes à justifier
const D = { annee: 2026, controle: { le: '2026-12-17T03:00:00.000Z' }, manquants: [{ document: 'Factures du mois', periode: '2026-11', libelle: 'nov.', ou: 'factures' }], banque: { aJustifier: [{ date: '2026-11-02', montant: 12 }] }, a_verifier: [], a_classer: [] };

async function ecran(auj) {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(`${auj}T10:00:00Z`) });
  try {
    const cal = await calendrierDe('fci', { auj });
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
  for (const t of [/CFE 2026/, /CA3 du 4e trimestre 2026/, /DAS2/, /IFU 2561/, /Liasse 2065/, /solde d&#39;IS 2572/, /Acomptes d&#39;IS/, /Approbation des comptes 2026/, /greffe/]) assert.ok(dates.some((b) => t.test(b.t)), String(t));
  // CFE 2026 (15/12/2026) passée au 17/12 : en retard, en tête de liste, étiquette rouge
  assert.equal(B[0].cle, 'calendrier'); assert.match(B[0].t, /CFE 2026/); assert.match(B[0].h, /ag2-late/); assert.match(B[0].t, /en retard de 2 jours/);
  assert.match(h, /data-groupe="retard"[\s\S]*data-groupe="2027-01"[\s\S]*data-groupe="sans-date"/);
  // qui le fait : une étiquette par ligne datée (règles de config/calendrier.json › quiFait)
  assert.ok(dates.every((b) => /data-qui/.test(b.h)), 'qui le fait sur chaque échéance');
  // tâches sans date (papiers, lignes à justifier) à part, en fin de liste
  const sd = B.filter((b) => !b.date);
  assert.deepEqual(sd.map((b) => b.cle), ['papiers', 'justifier']);
  assert.ok(B.findIndex((b) => !b.date) > B.map((b) => !!b.date).lastIndexOf(true), 'sans date après les datées');
  // Comment faire sur les tâches qui ont une aide ; texte propre à la location meublée absent
  assert.match(h, /Comment faire/);
  assert.doesNotMatch(texte(h), /appartement|loyer|location meublée|plateforme de réservation/i);
});

test('F2 (D113) : TVA : CA3 du 4e trimestre 2026 ferme (régime 2026 cité), T1 à T3 2027 « à confirmer » ; aucun montant inventé', async () => {
  const { cal, h } = await ecran('2026-12-17');
  const tva = cal.calendrier.filter((c) => /TVA de FCI/.test(c.quoi));
  assert.equal(tva.filter((c) => /4e trimestre 2026/.test(c.quoi)).length, 1, 'une seule CA3 du 4e trimestre 2026');
  const t4 = tva.find((c) => /4e trimestre 2026/.test(c.quoi));
  assert.equal(t4.date, '2027-01-15'); assert.equal(t4.etat, 'proche'); assert.equal(t4.confirmee, false); assert.ok(!t4.aConfirmer);
  assert.match(t4.sourcePeriodicite, /TVA au trimestre/);
  assert.deepEqual(tva.filter((c) => c !== t4).map((c) => [c.date, c.etat]), [['2027-04-15', 'à confirmer'], ['2027-07-15', 'à confirmer'], ['2027-10-15', 'à confirmer']]);
  const B = blocs(h);
  const b4 = B.find((b) => /4e trimestre 2026/.test(b.t));
  assert.match(b4.t, /date estimée, à confirmer/, 'jour exact dans l’espace professionnel : date estimée');
  assert.match(h, /Sources[\s\S]*<li>TVA de FCI : CA3 du 4e trimestre 2026 : (?:(?!<\/li>)[\s\S])*périodicité de TVA lue : (?:(?!<\/li>)[\s\S])*TVA au trimestre/);
  assert.doesNotMatch(h, /<li>TVA de FCI : CA3 du 1er trimestre : (?:(?!<\/li>)[\s\S])*périodicité de TVA lue/, 'ligne « à confirmer » : pas de périodicité lue citée');
  assert.ok(B.filter((b) => /1er trimestre|2e trimestre|3e trimestre/.test(b.t)).every((b) => /à confirmer : périodicité 2027 non écrite/.test(b.t)));
  // montants inconnus (CA3 2026 non lues, avis de CFE 2026 non lu) : aucun montant sur ces lignes
  for (const b of B.filter((x) => /TVA de FCI|CFE 2026/.test(x.t))) assert.doesNotMatch(b.t, /\d\s?€/, b.t);
});
