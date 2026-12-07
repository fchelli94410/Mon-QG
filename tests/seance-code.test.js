// Point 4 (COL7, sites à SMS) : la séance des codes a sa date calculée par l'agenda et une tâche datée prévient Franck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prochaineSeance, tacheSeance, seanceNuit, AVANCE_JOURS, MARQUE_RETIREE } from '../api/_seance_code.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { agendaCollecte } from '../api/_agenda_collecte.js';

const agendaFaux = { jours: [
  { date: '2027-01-05', seance: false, passages: [{ ou: 'Free (mail)', nom: 'Facture', periode: '2026-12' }] },
  { date: '2027-01-06', seance: true, passages: [
    { seance: true, ou: 'BRED (code SMS)', module: 'LMNP › A', nom: 'Relevé', periode: '2026-12' },
    { seance: true, ou: 'Booking (extranet, code SMS)', module: 'LMNP › B', nom: 'Relevé de réservations', periode: '2026-12' },
    { ou: 'Free (mail)', module: 'LMNP › B', nom: 'Facture box', periode: '2026-12' }] }
] };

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

async function monter() {
  const base = baseMemoire();
  const k = coeur({ base, aujourdhui: () => '2027-01-02', qui: 'garde' });
  const copies = [];
  const copier = async (t, quoi) => { copies.push([t && t.source_id, quoi]); return quoi === 'creee' ? { id: 'notion-' + copies.length } : null; };
  return { base, k, copies, copier, taches: () => base.tables.qg_taches };
}
const agendaSans = { jours: agendaFaux.jours.filter((j) => !j.seance) };
const agendaDeux = { jours: [...agendaFaux.jours, { date: '2027-01-08', seance: true, passages: [{ seance: true, ou: 'LCL (code SMS)', module: 'LMNP › A', nom: 'Relevé', periode: '2026-12' }] }] };

test('nuit (vrai cœur) : une tâche par séance de la semaine, copiée dans Notion, jamais deux', async () => {
  const m = await monter();
  let r = await seanceNuit({ agenda: agendaDeux, auj: '2027-01-02', k: m.k, copier: m.copier });
  assert.equal(r.ok, true);
  assert.deepEqual(r.seances.map((x) => [x.date, x.action]), [['2027-01-06', 'cree'], ['2027-01-08', 'cree']]);
  assert.equal(m.taches().length, 2);
  assert.ok(m.taches().every((t) => t.notion_id && t.source === 'garde' && t.statut === 'ouverte'));
  r = await seanceNuit({ agenda: agendaDeux, auj: '2027-01-03', k: m.k, copier: m.copier });
  assert.deepEqual(r.seances.map((x) => x.action), ['deja', 'deja']);
  assert.equal(m.taches().length, 2);
});

test('nuit (vrai cœur) : texte changé dans l’agenda = tâche ouverte mise à jour', async () => {
  const m = await monter();
  await seanceNuit({ agenda: agendaFaux, auj: '2027-01-02', k: m.k, copier: m.copier });
  const plus = JSON.parse(JSON.stringify(agendaFaux));
  plus.jours[1].passages.push({ seance: true, ou: 'LCL (code SMS)', module: 'LMNP › C', nom: 'Relevé', periode: '2026-12' });
  const r = await seanceNuit({ agenda: plus, auj: '2027-01-03', k: m.k, copier: m.copier });
  assert.equal(r.seances[0].action, 'maj');
  assert.match(m.taches()[0].titre, /Booking, BRED, LCL$/);
});

test('nuit (vrai cœur) : séance retirée = rappel supprimé et marqué, rouvert si elle revient ; une séance plus lointaine n’est pas touchée', async () => {
  const m = await monter();
  await seanceNuit({ agenda: agendaFaux, auj: '2027-01-02', k: m.k, copier: m.copier });
  // la séance du 06 est toujours dans l'agenda mais hors fenêtre (auj bien avant) : jamais retirée
  let r = await seanceNuit({ agenda: agendaFaux, auj: '2026-12-01', k: m.k, copier: m.copier });
  assert.equal(r.retirees, 0);
  r = await seanceNuit({ agenda: agendaSans, auj: '2027-01-03', k: m.k, copier: m.copier });
  assert.equal(r.retirees, 1);
  assert.equal(m.taches()[0].statut, 'supprimee');
  assert.ok(m.taches()[0].detail.startsWith(MARQUE_RETIREE));
  assert.deepEqual(m.copies.at(-1), ['seance:2027-01-06', 'supprimee']);
  r = await seanceNuit({ agenda: agendaFaux, auj: '2027-01-04', k: m.k, copier: m.copier });
  assert.equal(r.seances[0].action, 'rouverte');
  assert.equal(m.taches()[0].statut, 'ouverte');
  assert.ok(!m.taches()[0].detail.startsWith(MARQUE_RETIREE));
  assert.equal(m.taches().length, 1);
});

test('nuit (vrai cœur) : tâche faite ou supprimée par Franck jamais rouverte ni réécrite', async () => {
  for (const fin of ['terminerTache', 'supprimerTache']) {
    const m = await monter();
    await seanceNuit({ agenda: agendaFaux, auj: '2027-01-02', k: m.k, copier: m.copier });
    const avant = m.taches()[0];
    await m.k[fin](avant.id);
    const plus = JSON.parse(JSON.stringify(agendaFaux));
    plus.jours[1].passages.push({ seance: true, ou: 'LCL (code SMS)', module: 'LMNP › C', nom: 'Relevé', periode: '2026-12' });
    const r = await seanceNuit({ agenda: plus, auj: '2027-01-03', k: m.k, copier: m.copier });
    assert.equal(r.seances[0].action, 'deja');
    assert.notEqual(m.taches()[0].statut, 'ouverte');
    assert.equal(m.taches()[0].titre, avant.titre);
    assert.equal(m.taches().length, 1);
  }
});

test('écran LMNP : plus aucune « séance du 10 » à date fixe', () => {
  const txt = readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  assert.doesNotMatch(txt, /séance codes du 10|séance du 10/i);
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
