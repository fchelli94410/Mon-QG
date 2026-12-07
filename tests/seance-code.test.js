// Point 4 (COL7, sites à SMS) : la séance des codes a sa date calculée par l'agenda et une tâche datée prévient Franck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prochaineSeance, tacheSeance, seanceNuit, AVANCE_JOURS } from '../api/_seance_code.js';
import { agendaCollecte } from '../api/_agenda_collecte.js';

const agendaFaux = { jours: [
  { date: '2027-01-05', seance: false, passages: [{ ou: 'Free (mail)', nom: 'Facture', periode: '2026-12' }] },
  { date: '2027-01-06', seance: true, passages: [
    { seance: true, ou: 'BRED (code SMS)', module: 'LMNP › A', nom: 'Relevé', periode: '2026-12' },
    { seance: true, ou: 'Booking (extranet, code SMS)', module: 'LMNP › B', nom: 'Relevé de réservations', periode: '2026-12' },
    { ou: 'Free (mail)', module: 'LMNP › B', nom: 'Facture box', periode: '2026-12' }] }
] };

function faux(taches = []) {
  const k = { creees: [], fermees: [], modifs: [],
    base: { lire: async () => taches.filter((t) => t.statut === 'ouverte'), modifier: async (_t, id, x) => k.modifs.push({ id, ...x }) },
    terminerTache: async (id) => { k.fermees.push(id); },
    creerTache: async (d) => { const deja = taches.find((t) => t.source_id === d.source_id); if (deja) return { action: 'maj', tache: deja }; k.creees.push(d); return { action: 'cree', tache: { id: 'n', ...d } }; } };
  return k;
}

test('séance : seules les sources à code du jour, triées, papiers avec leur source', () => {
  const s = prochaineSeance(agendaFaux, '2027-01-01');
  assert.equal(s.date, '2027-01-06');
  assert.deepEqual(s.sources, ['Booking', 'BRED']);
  assert.equal(s.papiers.length, 2);
  const t = tacheSeance(s);
  assert.equal(t.source_id, 'seance:2027-01-06');
  assert.equal(t.date, '2027-01-06');
  assert.match(t.titre, /^Séance codes SMS le 06\/01 : Booking, BRED$/);
  assert.match(t.detail, /BRED : Relevé 2026-12/);
  assert.ok(t.titre.length <= 120 && t.detail.length <= 200);
  assert.doesNotMatch(t.detail, /Free/);
});

test(`séance : rien si elle tombe après ${AVANCE_JOURS} jours ou est passée`, () => {
  assert.equal(prochaineSeance(agendaFaux, '2026-12-29'), null);
  assert.ok(prochaineSeance(agendaFaux, '2026-12-30'));
  assert.equal(prochaineSeance(agendaFaux, '2027-01-07'), null);
});

test('nuit : une seule tâche par séance, une séance déplacée ferme l’ancienne rappel à venir', async () => {
  let k = faux();
  let r = await seanceNuit({ agenda: agendaFaux, auj: '2027-01-02', k });
  assert.equal(r.ok, true); assert.equal(k.creees.length, 1); assert.equal(k.creees[0].source, 'garde');
  // 2e nuit : déjà là, rien de neuf
  k = faux([{ id: 't1', statut: 'ouverte', source_id: 'seance:2027-01-06', titre: k.creees[0].titre, detail: k.creees[0].detail }]);
  r = await seanceNuit({ agenda: agendaFaux, auj: '2027-01-03', k });
  assert.equal(k.creees.length, 0); assert.equal(k.modifs.length, 0); assert.equal(r.action, 'maj');
  // séance déplacée au 06 alors qu'un rappel du 08 restait ouvert : fermé ; un rappel passé reste (Franck le ferme)
  k = faux([{ id: 'vieux', statut: 'ouverte', source_id: 'seance:2027-01-08' }, { id: 'passe', statut: 'ouverte', source_id: 'seance:2026-12-06' }]);
  await seanceNuit({ agenda: agendaFaux, auj: '2027-01-02', k });
  assert.deepEqual(k.fermees, ['vieux']);
  // tâche faite par Franck : jamais réécrite ni recréée
  k = faux([{ id: 'f', statut: 'faite', source_id: 'seance:2027-01-06', titre: 'x' }]);
  await seanceNuit({ agenda: agendaFaux, auj: '2027-01-02', k });
  assert.equal(k.creees.length, 0); assert.equal(k.modifs.length, 0);
});

test('vraie config : la séance de janvier tombe avant toute limite et n’a que des sources à code', () => {
  const a = agendaCollecte({ auj: '2026-12-30' });
  const s = prochaineSeance(a, '2026-12-30');
  assert.ok(s, 'une séance attendue dans la semaine');
  assert.ok(s.sources.length >= 1);
  for (const j of a.jours.filter((x) => x.date === s.date)) for (const p of j.passages.filter((x) => x.seance)) if (p.fin) assert.ok(s.date <= p.fin);
  assert.ok(!s.sources.includes('Free'));
});

test('méthode « seance » sans « code SMS » écrit : comptée dans la séance', () => {
  const lmnp = JSON.parse(readFileSync(new URL('../config/lmnp.json', import.meta.url), 'utf8'));
  const gestion = JSON.parse(readFileSync(new URL('../config/gestion.json', import.meta.url), 'utf8'));
  const d = lmnp.biens.flatMap((b) => b.docs).find((x) => x.freq === 'mois' && !/code\s*sms/i.test(String(x.ou || '')) && !x.absent);
  assert.ok(d, 'un document mensuel sans code');
  const nom = 'SourceTestSeance';
  d.ou = nom; d.collecte = 'seance';
  const a = agendaCollecte({ auj: '2026-12-30', config: { lmnp, gestion } });
  assert.ok(a.jours.some((j) => j.seance && j.passages.some((p) => p.seance && p.ou === nom)));
});
