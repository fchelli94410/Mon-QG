// AGE3 (C92, relecture M1) : le même jour, la page Agenda, l'accueil (« Agenda (n) ») et Claude (ma_journee) comptent les mêmes
// rendez-vous, avec UNE seule règle (api/_coeur/rdvJour.js rdvTouche) : un rendez-vous en cours commencé la veille compte partout.
// Faux Outlook et faux Notion (tests/faux.js), données inventées, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerMonde, installer, ajouterRdv, LISTE, RELANCES, JOURNAL } from './faux.js';

process.env.NOTION_TOKEN = 'faux';
process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE;
process.env.NOTION_RELANCES_ID = RELANCES;
process.env.NOTION_JOURNAL_ID = JOURNAL;
process.env.MICROSOFT_CLIENT_ID = '11111111-2222-3333-4444-555555555555';
process.env.MICROSOFT_CLIENT_SECRET = 'secret-de-test';

const M = creerMonde();
installer(M);
const { TOOLS } = await import('../api/mcp.js');
const T = await import('../api/_tri.js');
const { lireVue, decalage } = await import('../api/_coeur/api.js');
const { coeur } = await import('../api/_coeur/index.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { jourParis, ajouterJours } = await import('../api/_coeur/dates.js');
const { rdvTouche } = await import('../api/_coeur/rdvJour.js');

const AUJ = jourParis(), HIER = ajouterJours(AUJ, -1), DEMAIN = ajouterJours(AUJ, 1);
// heure de Paris → instant UTC tel qu'Outlook le rend (Prefer: outlook.timezone="UTC")
const utc = (jour, hm) => new Date(Date.parse(`${jour}T${hm}:00${decalage(jour)}`)).toISOString().slice(0, 19) + '.0000000';
const jourEntier = (j) => `${j}T00:00:00.0000000`;

test('AGE3 M1 : page Agenda, accueil et ma_journee donnent le même compte du jour (rendez-vous commencé la veille compris)', async () => {
  await T.garderConnexion('rt-test');
  ajouterRdv(M, { id: 'matin', subject: 'Rendez-vous inventé du matin', start: utc(AUJ, '10:00'), end: utc(AUJ, '11:00') });
  ajouterRdv(M, { id: 'nuit', subject: 'Garde inventée de nuit', start: utc(HIER, '22:00'), end: utc(AUJ, '02:00') }); // en cours, commencé la veille
  ajouterRdv(M, { id: 'salon', subject: 'Salon inventé', isAllDay: true, start: jourEntier(HIER), end: jourEntier(ajouterJours(AUJ, 2)) }); // hier → demain
  ajouterRdv(M, { id: 'minuit', subject: 'Fin à minuit pile', start: utc(HIER, '23:00'), end: utc(AUJ, '00:00') }); // ne touche pas aujourd'hui
  ajouterRdv(M, { id: 'demain', subject: 'Demain seulement', start: utc(DEMAIN, '09:00'), end: utc(DEMAIN, '10:00') });
  const attendus = ['ms_matin', 'ms_nuit', 'ms_salon'];

  const c = coeur({ base: baseMemoire({ qg_taches: [], qg_relances: [] }), qui: 'ecran' });
  const agenda = await lireVue('agenda', {}, c);
  const page = (agenda.jours || []).find((j) => j.date === AUJ);
  const ids = (l) => l.map((e) => String(e.rdv || e.id)).sort();
  assert.deepEqual(ids(page ? page.rendez_vous : []), attendus, 'page Agenda');

  const accueil = await lireVue('jour', {}, c);
  assert.deepEqual(ids(accueil.rendez_vous || []), attendus, 'accueil (compteur « Agenda (n) »)');

  const mj = await TOOLS.find((t) => t.name === 'ma_journee').run({});
  assert.deepEqual(ids(mj.rendez_vous_outlook || []), attendus, 'ma_journee de Claude');

  assert.equal(page.rendez_vous.length, accueil.rendez_vous.length);
  assert.equal(accueil.rendez_vous.length, mj.rendez_vous_outlook.length);
});

test('AGE3 M1 : une seule règle des jours d’un rendez-vous, lue par les trois', () => {
  assert.ok(rdvTouche({ debut: `${HIER}T22:00`, fin: `${AUJ}T02:00` }, AUJ));
  assert.ok(!rdvTouche({ debut: `${HIER}T23:00`, fin: `${AUJ}T00:00` }, AUJ), 'fin à minuit pile');
  assert.ok(rdvTouche({ debut: HIER, fin: DEMAIN, journee: true }, AUJ));
  assert.ok(!rdvTouche({ debut: `${AUJ}T10:00`, annule: true }, AUJ));
  for (const f of ['../api/_coeur/agendaVue.js', '../api/_coeur/regles.js', '../api/_outils_journee.js']) {
    assert.match(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), /rdvTouche\(/, `${f} lit rdvTouche`);
  }
});
