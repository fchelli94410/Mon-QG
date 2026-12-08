// REL5 (cahier des charges agenda § 4.1 ; plan de tests REL5) : relance due 5 jours ouvrés après l'envoi ou la relance
// précédente, jours fériés compris (article L3133-1 du code du travail, Pâques calculé). Fonction pure joursOuvres(date, n)
// de api/_coeur/dates.js, sur des chaînes AAAA-MM-JJ du jour de Paris : le résultat ne dépend pas du fuseau de la machine
// (lancer aussi avec TZ=Asia/Bangkok et TZ=UTC).
//  - 5 cas (envoi un vendredi ; un samedi ; veille du 1er mai ; lundi de Pâques calculé ; par-dessus le 25/12) sur l'année
//    du jour et la suivante (calculées), plus les mêmes cas écrits en dur pour 2026 et 2027, vérifiés à la main contre les
//    calendriers de https://www.service-public.gouv.fr/particuliers/vosdroits/F2405.
//  - Pâques : dates connues (Observatoire royal de Belgique, https://robinfo.oma.be/fr/astro-info/calendrier/dates-de-paques-de-1583-a-3000/).
//  NON COUVERT : jours fériés d'Alsace-Moselle et d'outre-mer (hors liste L3133-1) ; ponts ; années avant 1583.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joursOuvres, paques, joursFeries, estJourOuvre, jourParis } from '../api/_coeur/dates.js';
import { prochaineRelanceParDefaut, apresRelanceEnvoyee } from '../api/_coeur/regles.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';

const ANNEE = Number(jourParis().slice(0, 4));
const ANNEES = [ANNEE, ANNEE + 1];

// ---- Contrôle indépendant du module : ni paques, ni ajouterJours, ni jourSemaine de dates.js. ----
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const utc = (j) => { const [y, m, d] = j.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const plus = (j, n) => iso(utc(j) + n * 86400000);
const sem = (j) => (new Date(utc(j)).getUTCDay() + 6) % 7; // 0 = lundi
// Pâques par la méthode de Gauss (grégorien), avec ses deux exceptions : second algorithme, différent de Meeus.
function paquesGauss(y) {
  const k = Math.floor(y / 100), p = Math.floor((13 + 8 * k) / 25), q = Math.floor(k / 4);
  const M = (15 - p + k - q) % 30, N = (4 + k - q) % 7;
  const d = (19 * (y % 19) + M) % 30, e = (2 * (y % 4) + 4 * (y % 7) + 6 * d + N) % 7;
  let jour = 22 + d + e; // en mars
  if (d === 29 && e === 6) jour = 19 + 31;
  else if (d === 28 && e === 6 && (11 * M + 11) % 30 < 19) jour = 18 + 31;
  return plus(`${y}-03-01`, jour - 1);
}
function attendu(envoi, n, { feries: avecFeries = true } = {}) {
  const a = Number(envoi.slice(0, 4));
  const feries = new Set();
  if (avecFeries) {
    for (const y of [a, a + 1]) {
      for (const md of ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25']) feries.add(`${y}-${md}`);
      for (const k of [1, 39, 50]) feries.add(plus(paquesGauss(y), k));
    }
  }
  let j = envoi;
  for (let r = n; r > 0;) { j = plus(j, 1); if (sem(j) < 5 && !feries.has(j)) r--; }
  return j;
}
// n-ième jour de semaine js (0 = lundi) d'un mois
function nieme(annee, mois, js, n) {
  let j = `${annee}-${String(mois).padStart(2, '0')}-01`;
  while (sem(j) !== js) j = plus(j, 1);
  return plus(j, 7 * (n - 1));
}

for (const y of ANNEES) {
  test(`REL5 ${y === ANNEE ? 'année du jour' : 'année suivante'} : les 5 cas`, () => {
    const vendredi = nieme(y, 10, 4, 2); // octobre : aucun férié dans la semaine qui suit
    assert.equal(joursOuvres(vendredi, 5), plus(vendredi, 7), 'vendredi → vendredi suivant');
    const samedi = nieme(y, 10, 5, 2);
    assert.equal(joursOuvres(samedi, 5), plus(samedi, 6), 'samedi → vendredi suivant');
    const veille = `${y}-04-30`;
    assert.equal(joursOuvres(veille, 5), attendu(veille, 5), 'veille du 1er mai');
    assert.ok(joursOuvres(veille, 5) > attendu(veille, 5, { feries: false }) || sem(`${y}-05-01`) >= 5, 'le 1er mai est sauté');
    const vendrediSaint = plus(paquesGauss(y), -2);
    assert.equal(joursOuvres(vendrediSaint, 5), attendu(vendrediSaint, 5), 'par-dessus le lundi de Pâques');
    assert.equal(joursOuvres(vendrediSaint, 5), attendu(vendrediSaint, 6, { feries: false }), 'lundi de Pâques sauté : un jour ouvré de plus');
    const noel = `${y}-12-24`;
    assert.equal(joursOuvres(noel, 5), attendu(noel, 5), 'par-dessus le 25/12 (et le 1er janvier)');
    assert.equal(estJourOuvre(`${y}-12-25`), false);
  });
}

test('REL5 2026 et 2027 (données vérifiées à la main sur service-public.gouv.fr)', () => {
  const cas = [
    ['2026-10-09', '2026-10-16'], ['2026-10-10', '2026-10-16'], // vendredi, samedi
    ['2026-04-30', '2026-05-11'], // 1er mai et 8 mai (vendredis) sautés
    ['2026-04-03', '2026-04-13'], // lundi de Pâques 06/04
    ['2026-12-24', '2027-01-04'], // 25/12 et 1er janvier (vendredis) sautés
    ['2027-10-08', '2027-10-15'], ['2027-10-09', '2027-10-15'],
    ['2027-04-30', '2027-05-10'], // Ascension jeudi 06/05 sautée
    ['2027-03-26', '2027-04-05'], // lundi de Pâques 29/03
    ['2027-12-22', '2027-12-29'] // 25/12 un samedi : rien à sauter
  ];
  for (const [envoi, du] of cas) assert.equal(joursOuvres(envoi, 5), du, envoi);
});

test('Pâques juste pour des années connues ; 11 fériés par an', () => {
  const connues = { 2008: '2008-03-23', 2019: '2019-04-21', 2024: '2024-03-31', 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28', 2038: '2038-04-25', 2285: '2285-03-22' };
  for (const [a, d] of Object.entries(connues)) { assert.equal(paques(Number(a)), d, a); assert.equal(paquesGauss(Number(a)), d, 'Gauss ' + a); }
  for (let y = ANNEE - 50; y <= ANNEE + 300; y++) assert.equal(paques(y), paquesGauss(y), 'Meeus = Gauss ' + y);
  assert.deepEqual([...joursFeries(2026)].sort(), ['2026-01-01', '2026-04-06', '2026-05-01', '2026-05-08', '2026-05-14', '2026-05-25', '2026-07-14', '2026-08-15', '2026-11-01', '2026-11-11', '2026-12-25']);
  for (const y of ANNEES) assert.equal(joursFeries(y).size, 11);
});

test('n = 0, date invalide, n invalide, objet Date lu au jour de Paris', () => {
  assert.equal(joursOuvres('2026-12-05', 0), '2026-12-05');
  for (const d of ['2026-02-30', '2026-13-01', '26-12-01', '2026-12-245', '', '   ', null, undefined, 'demain', new Date('x')]) assert.equal(joursOuvres(d, 5), null, String(d));
  for (const n of [-1, 1.5, NaN, '5']) assert.equal(joursOuvres('2026-12-07', n), null, String(n));
  // 23 h 30 à Paris le jeudi 24/12 = vendredi 25/12 à Bangkok, 22 h 30 UTC le 24 : le jour compté reste le 24 (Paris).
  assert.equal(joursOuvres(new Date('2026-12-24T22:30:00Z'), 5), '2027-01-04');
});

test('REL5 branché : relance par défaut après l’envoi et après une relance', () => {
  assert.equal(prochaineRelanceParDefaut('2026-04-30'), '2026-05-11');
  assert.equal(apresRelanceEnvoyee({ nb_relances: 0 }, '2026-12-24').prochaine, '2027-01-04');
});

test('horodatages : jour de Paris si un décalage est lisible, sinon les 10 premiers caractères', () => {
  assert.equal(joursOuvres('2026-12-24T23:30:00+01:00', 0), '2026-12-24');
  assert.equal(joursOuvres('2026-12-24T23:30:00Z', 0), '2026-12-25', 'hiver : 23 h 30 UTC = 0 h 30 à Paris le lendemain');
  assert.equal(joursOuvres('2026-07-14T22:30:00.000Z', 0), '2026-07-15', 'été : 22 h 30 UTC = 0 h 30 à Paris');
  assert.equal(joursOuvres('2026-12-24 23:30:00+01:00', 0), '2026-12-24', 'espace au lieu de T');
  assert.equal(joursOuvres('2026-12-24T23:30:00+0100', 0), '2026-12-24');
  assert.equal(joursOuvres('2026-12-24T23:30:00', 0), '2026-12-24', 'sans décalage : la date écrite');
  assert.equal(joursOuvres('  2026-04-30  ', 5), '2026-05-11', 'espaces retirés');
  assert.equal(joursOuvres('2026-12-10T23:30:00Z', 1), '2026-12-14', 'jeudi 23 h 30 UTC = vendredi à Paris : + 1 = lundi');
});

test('jour mal formé : estJourOuvre renvoie false sans lever', () => {
  for (const j of ['x', '', null, undefined, 20261207, '2026-02-30', '2026-12-07T10:00']) assert.equal(estJourOuvre(j), false, String(j));
  assert.equal(estJourOuvre('2026-12-07'), true);
});

test('relance par défaut jamais nulle ; attente horodatée = date de relance au jour de Paris', async () => {
  const repli = joursOuvres(jourParis(), 5);
  for (const v of ['', null, undefined, 'n’importe quoi', '2026-02-30']) {
    assert.equal(prochaineRelanceParDefaut(v), repli, String(v));
    assert.equal(apresRelanceEnvoyee({ nb_relances: 1 }, v).prochaine, repli);
  }
  const c = coeur({ base: baseMemoire(), aujourdhui: () => '2026-04-30' });
  const { relance } = await c.creerRelance({ objet: 'Devis toiture', contact: 'Artisan', envoye_le: '2026-04-30T09:00:00.000+02:00' });
  assert.equal(relance.prochaine, '2026-05-11');
  const r2 = (await c.creerRelance({ objet: 'Attestation', contact: 'Assureur', envoye_le: '2026-04-29T23:30:00Z' })).relance;
  assert.equal(r2.prochaine, '2026-05-11', '23 h 30 UTC le 29/04 = 30/04 à Paris');
  assert.equal(relance.envoye_le, '2026-04-30', 'envoyé le : jour de Paris sans heure');
  assert.equal(r2.envoye_le, '2026-04-30', 'envoyé le : 23 h 30 UTC le 29/04 = 30/04 à Paris');
  const r3 = (await c.creerRelance({ objet: 'Bail', contact: 'Agence', envoye_le: '2026-04-30', prochaine: '2026-05-04T08:00:00+02:00' })).relance;
  assert.equal(r3.prochaine, '2026-05-04', 'prochaine donnée avec heure : jour de Paris');
});

// REL11 (G33) : les autres délais de 7 jours s'alignent sur 5 jours ouvrés (fériés compris), sauf « Continuer » une
// échéance (J+7, choisi le 03/12, tests/coeur.test.js « Échéance : Continuer »). Lecture du code + essai de sites.js.
test('REL11 : 0 délai de 7 jours restant (tri des envois, consigne et outils de Claude, réponses déposées sur un site)', async () => {
  const fs = await import('node:fs');
  const SEPT = /\b7 jours\b|\+ ?7 jours|(?:ajouterJours|addDays)\([^)]*,\s*7\)|7 \* 86400000/;
  const restes = [];
  for (const f of ['_tri_envois.js', 'mcp.js', '_coeur/sites.js', '_outils_aides.js', '_outils_journee.js', '_outils_dossiers.js']) {
    const lignes = fs.readFileSync(new URL('../api/' + f, import.meta.url), 'utf8').split(/\r?\n/);
    lignes.forEach((l, i) => { if (SEPT.test(l)) restes.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(restes, [], 'délais de 7 jours restants');
});

test('REL11 : réponse déposée sur un site → l’attente est repoussée de 5 jours ouvrés (fériés sautés), pas de 7 jours', async () => {
  const { avisDeSite, verifierSites } = await import('../api/_coeur/sites.js');
  const reportees = [];
  const attente = { id: 'a1', genre: 'attente', statut: 'ouverte', objet: 'Avis de taxe foncière', contact: 'SIP Exemple', destinataires: ['messagerie dgfip'], prochaine: '2026-12-24' };
  const k = {
    base: { lire: async () => [attente] },
    creerTache: async (t) => ({ action: 'creee', tache: { titre: t.titre } }),
    reporterRelance: async (id, jour) => { reportees.push([id, jour]); }
  };
  await avisDeSite(k, { id: 'm1', de: 'messagerie dgfip', objet: 'Un nouveau message est disponible dans votre espace', texte: '' }, '2026-12-24');
  assert.deepEqual(reportees, [['a1', joursOuvres('2026-12-24', 5)]]);
  assert.equal(reportees[0][1], '2027-01-04', '28, 29, 30, 31/12 puis 04/01 (25/12 et 01/01 fériés, week-ends sautés)');
  reportees.length = 0;
  await verifierSites(k, '2026-12-24');
  assert.deepEqual(reportees, [['a1', '2027-01-04']]);
});
