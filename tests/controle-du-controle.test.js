// V8 (DC17 du 06/12/2026) : contrôle du contrôle. Critères d'acceptation : une valeur hors format est refusée ; un tirage
// mensuel est tracé. Données FAUSSES uniquement (aucun identifiant réel). Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  controlerFormat, refuserHorsFormat, identifiantHorsFormat, graineDuMois, tirer, informationsVerifiees, secondMoyen,
  reglesARelire, tirageMensuel, tirageManquant, controleDuControle, CLE_TRACE, NB_TIRAGE
} from '../api/_controle_controle.js';
import { ajouterSite, noterPassage, modifierSite, controlerSaisie } from '../api/_sites.js';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PASSE = '2026-11-20T09:00:00.000Z';

/** n sites faux, tous « vérifiés » par un passage du robot. */
function sitesVerifies(n) {
  let liste = [];
  for (let i = 0; i < n; i++) {
    const r = /** @type {any} */ (ajouterSite(liste, { site: `Site Faux ${i}`, connexion: `https://faux${i}.invalid/connexion`, identifiant: `client${i}@exemple.invalid`, mode: 'code SMS', module: 'fci' }, '2026-11-01T09:00:00.000Z'));
    liste = r.liste;
    liste = /** @type {any} */ (noterPassage(liste, r.site.id, { identifiant: `client${i}@exemple.invalid`, mode: 'code SMS' }, PASSE)).liste;
  }
  return liste;
}

test('V8 formats : SIRET, IBAN, e-mail, date, montant à 2 décimales ; une valeur hors format est refusée', () => {
  // bons
  assert.equal(controlerFormat('siret', '73282932000074'), null); // SIRET public connu (clé de Luhn juste)
  assert.equal(controlerFormat('siret', '732 829 320 00074'), null);
  assert.equal(controlerFormat('iban', 'FR76 3000 6000 0112 3456 7890 189'), null);
  assert.equal(controlerFormat('iban', 'DE89370400440532013000'), null);
  assert.equal(controlerFormat('email', 'faux.client@exemple.invalid'), null);
  assert.equal(controlerFormat('date', '2026-02-28'), null);
  assert.equal(controlerFormat('date', '29/02/2024'), null);
  for (const m of ['1234.56', '1 234,56', '-12,30', '0,00', 12.3, 1234.56]) assert.equal(controlerFormat('montant', m), null, String(m));
  // hors format : tous refusés avec une raison
  const refus = [
    ['siret', '7328293200007'], ['siret', '73282932000075'], ['siret', '7328293200007A'],
    ['iban', 'FR76 3000 6000 0112 3456 7890 188'], ['iban', 'FR76300060000112345678901'], ['iban', '76FR30006000011234567890189'],
    ['email', 'faux@@exemple.invalid'], ['email', 'faux@exemple'], ['email', 'faux exemple@x.fr'], ['email', 'faux..x@exemple.fr'],
    ['date', '2026-02-30'], ['date', '31/04/2026'], ['date', '2026-13-01'], ['date', '06/12/26'],
    ['montant', '12.3'], ['montant', '12.345'], ['montant', '12'], ['montant', '1,234.56'], ['montant', 12.345],
    ['siret', ''], ['inconnu', 'x']
  ];
  for (const [t, v] of refus) assert.ok(controlerFormat(t, v), `${t} « ${v} » aurait dû être refusé`);
  // fiche contrôlée par un schéma : la première valeur hors format est refusée, rien n'est corrigé en silence
  const r = /** @type {any} */ (refuserHorsFormat({ siret: '73282932000074', iban: 'FR76 3000 6000 0112 3456 7890 188', montant: '10,00' }, { siret: 'siret', iban: 'iban', montant: 'montant' }));
  assert.equal(r.champ, 'iban'); assert.match(r.erreur, /iban refusé : clé/);
  assert.deepEqual(/** @type {any} */ (refuserHorsFormat({ montant: '10,00' }, { montant: 'montant' })).valeurs, { montant: '10,00' });
});

test('V8 formats : un identifiant de site écrit comme une adresse e-mail mal formée est refusé à la saisie', () => {
  const base = { site: 'Site Faux', module: 'fci', mode: 'code SMS' };
  assert.match(/** @type {any} */ (controlerSaisie({ ...base, identifiant: 'faux@exemple' })).erreur, /identifiant refusé : adresse e-mail/);
  assert.match(/** @type {any} */ (controlerSaisie({ ...base, identifiant: 'faux@@exemple.invalid' })).erreur, /identifiant refusé/);
  for (const ok of ['faux@exemple.invalid', '90825948 (faux@exemple.invalid)', 'fbx13493905', '0650869510', '']) {
    assert.ok('valeurs' in controlerSaisie({ ...base, identifiant: ok }), `« ${ok} » doit passer`);
  }
  assert.equal(identifiantHorsFormat('pas un mail'), null);
  // la liste de départ de Franck passe entière (aucune fiche réelle refusée par le nouveau contrôle)
  const depart = JSON.parse(lire('config/sites-depart.json'));
  for (const x of depart.sites) assert.ok('valeurs' in controlerSaisie(x.fiche), `${x.fiche.site} refusé`);
});

test('V8 tirage : 10 informations « vérifiées » au hasard, même mois = même tirage, autre mois = autre tirage', () => {
  const sites = sitesVerifies(12);
  const pop = informationsVerifiees(sites, '2026-12-06');
  assert.equal(pop.length, 24); // identifiant + mode par site
  const a = tirer(pop, NB_TIRAGE, graineDuMois('2026-12')), b = tirer(pop, NB_TIRAGE, graineDuMois('2026-12')), c = tirer(pop, NB_TIRAGE, graineDuMois('2027-01'));
  assert.equal(a.length, 10); assert.equal(new Set(a.map((x) => x.id)).size, 10);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map((x) => x.id), c.map((x) => x.id));
  // un site non vérifié (jamais passé, modifié à la main) n'est jamais dans la population
  const modifie = /** @type {any} */ (modifierSite(sites, sites[0].id, { mode: 'appli' }, '2026-12-01T09:00:00.000Z')).liste;
  assert.ok(!informationsVerifiees(modifie, '2026-12-06').some((i) => i.site === sites[0].id));
});

test('V8 second moyen : confirme un passage daté du robot, signale un statut posé autrement ou une valeur changée', () => {
  const sites = sitesVerifies(1), [info] = informationsVerifiees(sites, '2026-12-06');
  assert.equal(secondMoyen(info, sites).resultat, 'confirmé');
  // statut « vérifié » posé à la main (verifie_le sans passage dans l'historique) : écart
  const triche = [{ ...sites[0], historique: [] }];
  assert.match(secondMoyen(info, triche).raison, /aucun passage du robot/);
  assert.match(secondMoyen(info, [{ ...sites[0], identifiant: 'autre@exemple.invalid' }]).raison, /différent de la fiche/);
  assert.match(secondMoyen(info, []).raison, /disparu/);
  assert.match(secondMoyen({ ...info, valeur: 'faux@exemple' }, [{ ...sites[0], identifiant: 'faux@exemple' }]).raison, /hors format/);
});

test('V8 règles des sites relues au moins tous les 12 mois', () => {
  const sites = sitesVerifies(2);
  assert.deepEqual(reglesARelire(sites, '2026-12-06'), []);
  const vieux = [{ ...sites[0], verifie_le: '2025-11-01T09:00:00.000Z' }, sites[1], { ...sites[1], id: 's-jamais', site: 'Jamais Lu', verifie_le: null }, { ...sites[1], id: 's-clos', clos: { le: PASSE, raison: 'fermé' }, verifie_le: null }];
  assert.deepEqual(reglesARelire(vieux, '2026-12-06').map((s) => s.id).sort(), [sites[0].id, 's-jamais'].sort());
});

test('V8 tirage tracé : un par mois, jamais réécrit ; restauration et règles dans la trace ; jamais vert sur du vide', async () => {
  const etat = new Map([['sauvegarde', { quand: '2026-12-05T01:50:00.000Z' }]]);
  let ecritures = 0;
  const o = { lire: async (k) => etat.get(k) || {}, ecrire: async (k, v) => { ecritures++; etat.set(k, v); }, lireSites: async () => sitesVerifies(6) };
  const t1 = await controleDuControle({ ...o, maintenant: new Date('2026-12-06T02:00:00.000Z') });
  assert.equal(t1.deja, false); assert.equal(t1.mois, '2026-12'); assert.equal(t1.tirees.length, 10); assert.equal(t1.population, 12);
  assert.ok(t1.ok, t1.problemes.join(' ; '));
  const trace = etat.get(CLE_TRACE).tirages['2026-12'];
  assert.equal(trace.tire_le, '2026-12-06T02:00:00.000Z'); assert.equal(trace.graine, graineDuMois('2026-12'));
  assert.ok(trace.tirees.every((t) => t.id && t.resultat === 'confirmé' && t.raison));
  // 2e nuit du mois : la trace existante est rendue, rien n'est réécrit
  const t2 = await controleDuControle({ ...o, maintenant: new Date('2026-12-20T02:00:00.000Z') });
  assert.equal(t2.deja, true); assert.equal(ecritures, 1); assert.deepEqual(t2.tirees, t1.tirees);
  // mois suivant : nouveau tirage, l'ancien gardé
  await controleDuControle({ ...o, maintenant: new Date('2027-01-02T02:00:00.000Z') });
  assert.deepEqual(Object.keys(etat.get(CLE_TRACE).tirages), ['2026-12', '2027-01']);
  // aucune information vérifiée, pas de restauration : tracé quand même, jamais « ok »
  const vide = tirageMensuel({ sites: [], auj: '2026-12-06', quand: '2026-12-06T02:00:00.000Z', restauration: null });
  assert.equal(vide.ok, false);
  assert.ok(vide.problemes.some((p) => /contrôle impossible/.test(p)) && vide.problemes.some((p) => /aucune restauration/.test(p)));
  const vieille = tirageMensuel({ sites: sitesVerifies(6), auj: '2026-12-06', quand: 'x', restauration: '2026-10-01T01:00:00.000Z' });
  assert.equal(vieille.restauration.ok, false); assert.equal(vieille.ok, false);
});

test('V8 tirage manquant : alerte à partir du 3 du mois si rien n’est tracé', () => {
  assert.equal(tirageManquant({}, '2026-12-02'), null);
  assert.match(String(tirageManquant({}, '2026-12-03')), /aucun tirage .* 2026-12/);
  assert.equal(tirageManquant({ tirages: { '2026-12': {} } }, '2026-12-20'), null);
});

test('V8 branchement : op garde et robot de sauvegarde de nuit (restauration vérifiée avant)', () => {
  assert.match(lire('api/home.js'), /'controle-du-controle'.*controleDuControleServeur/);
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.match(y, /quoi=controle-du-controle/);
  assert.ok(y.indexOf('restaurer-sauvegarde.sh') < y.indexOf('quoi=sauvegarde-faite') && y.indexOf('quoi=sauvegarde-faite') < y.indexOf('quoi=controle-du-controle'), 'restauration, puis date notée, puis tirage');
});
