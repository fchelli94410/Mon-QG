// V8 (DC17 du 06/12/2026) : contrôle du contrôle. Critères d'acceptation : une valeur hors format est refusée ; un tirage
// mensuel est tracé. Données FAUSSES uniquement (aucun identifiant réel). Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controlerFormat, refuserHorsFormat, identifiantHorsFormat, montantEnNombre } from '../api/_formats.js';
import {
  tirer, graineAleatoire, informationsVerifiees, secondMoyen, reglesARelire, tirageMensuel, alerteDuMois, tirageManquant,
  controleDuControle, controleDuControleServeur, texteAlerteMois, CLE_TRACE, NB_TIRAGE
} from '../api/_controle_controle.js';
import { ajouterSite, noterPassage, modifierSite, controlerSaisie, noterReleve, traiterSites, CLE_LISTE, CLE_RELEVES } from '../api/_sites.js';
import { ligneChargeValide } from '../api/_lmnp.js';
import { noterChiffre } from '../api/_gestion.js';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PASSE = '2026-11-20T09:00:00.000Z';
const ident = (i) => `client${i}@exemple.invalid`;

/** n sites faux, tous « vérifiés » par un passage du robot, et leurs relevés bruts gardés à part. */
function monde(n) {
  let liste = [], releves = {};
  for (let i = 0; i < n; i++) {
    const r = /** @type {any} */ (ajouterSite(liste, { site: `Site Faux ${i}`, connexion: `https://faux${i}.invalid/connexion`, identifiant: ident(i), mode: 'code SMS', module: 'fci' }, '2026-11-01T09:00:00.000Z'));
    const vu = { identifiant: ident(i), mode: 'code SMS' };
    liste = /** @type {any} */ (noterPassage(r.liste, r.site.id, vu, PASSE)).liste;
    releves = noterReleve(releves, r.site.id, vu, PASSE);
  }
  return { liste, releves };
}

test('V8 formats : SIRET, IBAN, e-mail, date, montant ; une valeur hors format est refusée', () => {
  for (const [t, v] of [
    ['siret', '73282932000074'], ['siret', '732 829 320 00074'], ['siret', '35600000000048'], // La Poste : somme multiple de 5
    ['iban', 'FR76 3000 6000 0112 3456 7890 189'], ['iban', 'FR76-3000-6000-0112-3456-7890-189'], ['iban', 'DE89370400440532013000'],
    ['email', 'faux.client@exemple.invalid'], ['date', '2026-02-28'], ['date', '29/02/2024'],
    ['montant', '1234.56'], ['montant', '1 234,56'], ['montant', '1840,00 €'], ['montant', '+12,30'], ['montant', '−12,30'], ['montant', '-12,30'],
    ['montant', '12'], ['montant', 12.3], ['montant', 1234.56]
  ]) assert.equal(controlerFormat(t, v), null, `${t} « ${v} » doit passer`);
  for (const [t, v] of [
    ['siret', '7328293200007'], ['siret', '73282932000075'], ['siret', '7328293200007A'], ['siret', '35600000000049'],
    ['iban', 'FR76 3000 6000 0112 3456 7890 188'], ['iban', 'FR76300060000112345678901'], ['iban', '76FR30006000011234567890189'],
    ['email', 'faux@@exemple.invalid'], ['email', 'faux@exemple'], ['email', 'faux exemple@x.fr'], ['email', 'faux..x@exemple.fr'],
    ['date', '2026-02-30'], ['date', '31/04/2026'], ['date', '2026-13-01'], ['date', '06/12/26'],
    ['montant', '12.3'], ['montant', '12.345'], ['montant', '1,234.56'], ['montant', 12.345], ['montant', '1e21'], ['montant', 1e21], ['montant', NaN],
    ['siret', ''], ['inconnu', 'x']
  ]) assert.ok(controlerFormat(t, v), `${t} « ${v} » aurait dû être refusé`);
  assert.equal(montantEnNombre('−1 840,00 €'), -1840);
  const r = /** @type {any} */ (refuserHorsFormat({ siret: '73282932000074', iban: 'FR76 3000 6000 0112 3456 7890 188' }, { siret: 'siret', iban: 'iban' }));
  assert.equal(r.champ, 'iban'); assert.match(r.erreur, /iban refusé : clé/);
});

test('V8 formats branchés aux vrais points de saisie : registre LMNP, chiffres notés, identifiant des sites', async () => {
  const charge = { date: '2026-03-15', bien: 'Arles', fournisseur: 'Fournisseur Faux', objet: 'Objet faux', montant: '1 840,00 €' };
  assert.equal(/** @type {any} */ (ligneChargeValide(charge)).valeurs[5], 1840);
  assert.match(String(ligneChargeValide({ ...charge, montant: '12.345' }).erreur), /montant refusé/);
  assert.match(String(ligneChargeValide({ ...charge, montant: '1e21' }).erreur), /montant refusé/);
  assert.match(String(ligneChargeValide({ ...charge, deductible: 10.001 }).erreur), /deductible refusé/);
  assert.match(String(ligneChargeValide({ ...charge, date: '2026-02-30' }).erreur), /Date|date refusé/);
  // noterChiffre : refusé AVANT toute écriture
  let ecrit = 0; const m = { etatLire: async () => ({}), etatEcrire: async () => { ecrit++; } };
  assert.match(String((await noterChiffre({ an: 2025, libelle: 'Faux', montant: '12,3' }, m)).erreur), /montant refusé/);
  assert.match(String((await noterChiffre({ an: 2025, libelle: 'Faux', montant: 100, montant_relu: '1e21' }, m)).erreur), /montant_relu refusé/);
  assert.equal(ecrit, 0);
  // identifiant de site : e-mail mal formé refusé ; « @pseudo » n'est pas un e-mail
  const base = { site: 'Site Faux', module: 'fci', mode: 'code SMS' };
  assert.match(/** @type {any} */ (controlerSaisie({ ...base, identifiant: 'faux@exemple' })).erreur, /identifiant refusé : adresse e-mail/);
  for (const ok of ['faux@exemple.invalid', '@pseudo', '90825948 (faux@exemple.invalid)', 'fbx13493905', '']) assert.ok('valeurs' in controlerSaisie({ ...base, identifiant: ok }), `« ${ok} » doit passer`);
  assert.equal(identifiantHorsFormat('@pseudo'), null);
  for (const x of JSON.parse(lire('config/sites-depart.json')).sites) assert.ok('valeurs' in controlerSaisie(x.fiche), `${x.fiche.site} refusé`);
  // aucun point de saisie de SIRET ni d'IBAN dans api/ : dit dans la matrice (reste), pas annoncé comme fait
  assert.match(lire('docs/MATRICE-EXIGENCES.md').split('\n').find((l) => l.startsWith('| V8 |')) || '', /reste :.*SIRET.*IBAN/);
});

test('V8 tirage : graine aléatoire gardée, même graine = même tirage (relecture), 10 informations distinctes', () => {
  const { liste } = monde(12);
  const pop = informationsVerifiees(liste, '2026-12-06');
  assert.equal(pop.length, 24);
  const g = graineAleatoire(); assert.ok(Number.isInteger(g) && g >= 0);
  const a = tirer(pop, NB_TIRAGE, g);
  assert.equal(a.length, 10); assert.equal(new Set(a.map((x) => x.id)).size, 10);
  assert.deepEqual(a, tirer(pop, NB_TIRAGE, g));
  const modifie = /** @type {any} */ (modifierSite(liste, liste[0].id, { mode: 'appli' }, '2026-12-01T09:00:00.000Z')).liste;
  assert.ok(!informationsVerifiees(modifie, '2026-12-06').some((i) => i.site === liste[0].id));
});

test('V8 second moyen indépendant : une valeur fausse marquée « vérifiée » est signalée ; sans source = non revérifiable', () => {
  const { liste, releves } = monde(10);
  // triche : identifiant changé sur la fiche ET verifie_le reposé (ligne d'historique comprise) sans passage du robot
  const faux = liste.map((s, i) => (i === 3 ? { ...s, identifiant: 'pirate@exemple.invalid', verifie_le: '2026-12-01T09:00:00.000Z', historique: [...s.historique, { le: '2026-12-01T09:00:00.000Z', quoi: 'passage : identifiant et mode de connexion vérifiés' }] } : s));
  const t = tirageMensuel({ sites: faux, auj: '2026-12-06', quand: 'x', graine: 7, restauration: '2026-12-05T01:00:00.000Z', releves });
  assert.equal(t.tirees.length, 10); // population 20, 10 tirées : on la cherche dans toute la population pour la preuve
  const info = informationsVerifiees(faux, '2026-12-06').find((i) => i.site === faux[3].id && i.champ === 'identifiant');
  const r = secondMoyen(info, { releves });
  assert.equal(r.resultat, 'écart'); assert.equal(r.valeur_source, ident(3)); assert.equal(r.source, 'relevé du robot'); assert.equal(r.le_source, PASSE);
  // le tirage qui la prend la signale et n'est pas « ok »
  const seul = tirageMensuel({ sites: [faux[3]], auj: '2026-12-06', quand: 'x', graine: 1, restauration: '2026-12-05T01:00:00.000Z', releves, n: 2 });
  assert.equal(seul.ok, false); assert.equal(seul.ecarts, 1);
  assert.ok(seul.problemes.some((p) => /pirate@exemple\.invalid.*relevé du robot dit « client3@exemple\.invalid »/.test(p)), seul.problemes.join(' | '));
  assert.ok(seul.tirees.every((x) => 'valeur_source' in x));
  // liste de départ de Franck en second moyen quand le robot n'a rien relevé
  const depart = new Map([['sitefaux3', { identifiant: ident(3), mode: 'code SMS' }]]);
  assert.equal(secondMoyen({ ...info, valeur: ident(3) }, { depart }).source, 'liste de départ de Franck');
  // aucune source : non revérifiable, jamais « ok »
  const sans = tirageMensuel({ sites: liste, auj: '2026-12-06', quand: 'x', graine: 1, restauration: '2026-12-05T01:00:00.000Z' });
  assert.equal(sans.non_reverifiables, 10); assert.equal(sans.ok, false);
});

test('V8 règles des sites relues au moins tous les 12 mois', () => {
  const { liste } = monde(2);
  assert.deepEqual(reglesARelire(liste, '2026-12-06'), []);
  const vieux = [{ ...liste[0], verifie_le: '2025-11-01T09:00:00.000Z' }, liste[1], { ...liste[1], id: 's-jamais', site: 'Jamais Lu', verifie_le: null }, { ...liste[1], id: 's-clos', clos: { le: PASSE, raison: 'fermé' }, verifie_le: null }];
  assert.deepEqual(reglesARelire(vieux, '2026-12-06').map((s) => s.id).sort(), [liste[0].id, 's-jamais'].sort());
});

test('V8 tirage tracé : ok jamais réécrit ; pas ok refait ; lecture en échec ou population vide = rien de figé', async () => {
  const { liste, releves } = monde(6);
  const etat = new Map([['sauvegarde', { quand: '2026-12-05T01:50:00.000Z' }], [CLE_RELEVES, releves]]);
  let ecritures = 0, sites = liste;
  const o = { lire: async (k) => etat.get(k) || {}, ecrire: async (k, v) => { ecritures++; etat.set(k, v); }, lireSites: async () => sites, depart: new Map() };
  // population vide : essai noté, aucun tirage figé
  sites = [];
  const vide = await controleDuControle({ ...o, maintenant: new Date('2026-12-06T02:00:00.000Z') });
  assert.equal(vide.ok, false); assert.equal(vide.trace, false);
  assert.equal(etat.get(CLE_TRACE).tirages['2026-12'], undefined); assert.equal(etat.get(CLE_TRACE).essais['2026-12'].n, 1);
  assert.match(String(alerteDuMois(etat.get(CLE_TRACE), '2026-12-06')), /impossible/);
  // lecture en échec : pareil
  const panne = await controleDuControle({ ...o, lireSites: async () => { throw new Error('base 503'); }, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.match(panne.problemes[0], /lecture en échec : base 503/); assert.equal(etat.get(CLE_TRACE).essais['2026-12'].n, 2);
  // tirage ok : graine gardée, valeurs vues par la source gardées
  sites = liste;
  const t1 = await controleDuControle({ ...o, graine: 42, maintenant: new Date('2026-12-08T02:00:00.000Z') });
  assert.ok(t1.ok, t1.problemes.join(' ; ')); assert.equal(t1.graine, 42); assert.equal(t1.tirees.length, 10);
  const trace = etat.get(CLE_TRACE).tirages['2026-12'];
  assert.equal(trace.tire_le, '2026-12-08T02:00:00.000Z');
  assert.ok(trace.tirees.every((x) => x.resultat === 'confirmé' && x.valeur_source && x.source === 'relevé du robot'));
  assert.equal(alerteDuMois(etat.get(CLE_TRACE), '2026-12-08'), null);
  // nuit suivante : un tirage ok n'est jamais réécrit
  const n = ecritures;
  const t2 = await controleDuControle({ ...o, maintenant: new Date('2026-12-20T02:00:00.000Z') });
  assert.equal(t2.deja, true); assert.equal(ecritures, n); assert.deepEqual(t2.tirees, t1.tirees);
  // mois suivant, restauration trop vieille : tirage pas ok, refait la nuit d'après (essai 2), l'ancien mois gardé
  etat.set('sauvegarde', { quand: '2026-11-01T01:00:00.000Z' });
  const j1 = await controleDuControle({ ...o, graine: 1, maintenant: new Date('2027-01-10T02:00:00.000Z') });
  assert.equal(j1.ok, false); assert.equal(j1.essai, 1);
  etat.set('sauvegarde', { quand: '2027-01-10T01:00:00.000Z' });
  const j2 = await controleDuControle({ ...o, graine: 2, maintenant: new Date('2027-01-11T02:00:00.000Z') });
  assert.ok(j2.ok); assert.equal(j2.essai, 2); assert.equal(j2.graine, 2);
  assert.deepEqual(Object.keys(etat.get(CLE_TRACE).tirages), ['2026-12', '2027-01']);
});

test('V8 alerte : tâche du mois (une seule clé par mois) quand le tirage n’est pas ok ; tirage manquant signalé dès le 3', async () => {
  assert.equal(tirageManquant({}, '2026-12-02'), null);
  assert.match(String(tirageManquant({}, '2026-12-03')), /aucun tirage .* 2026-12/);
  assert.match(String(alerteDuMois({ tirages: { '2026-12': { ok: false, problemes: ['écart X'] } } }, '2026-12-20')), /pas bon : écart X/);
  const t = texteAlerteMois('écart X', '2026-12');
  assert.equal(t.source_id, 'controle-du-controle:2026-12'); assert.ok(t.detail.length <= 250);
  assert.match(lire('api/_controle_controle.js'), /tacheGarde/);
  assert.match(lire('api/_garde.js'), /export async function tacheGarde/);
  assert.equal(typeof controleDuControleServeur, 'function');
  // bilan de nuit : la ligne du contrôle du contrôle est lue
  assert.match(lire('api/_bilan_nuit.js'), /alerteDuMois/);
});

test('V8 passage du robot : le relevé brut est gardé à part (second moyen), même en cas d’écart', async () => {
  const { liste } = monde(1);
  const etat = new Map([[CLE_LISTE, { sites: liste, version: 3 }]]);
  let code = 0, corps = null;
  const res = {}, send = (_r, c, b) => { code = c; corps = b; };
  await traiterSites({ method: 'POST', url: '/api/home?op=sites', body: { action: 'passage', id: liste[0].id, vu: { identifiant: 'autre@exemple.invalid', mode: 'code SMS' } } }, res, {
    guard: () => true, send, vientDeGithub: async () => true, lire: async (k) => etat.get(k) || {}, ecrire: async (k, v) => { etat.set(k, v); }, maintenant: () => '2026-12-06T10:00:00.000Z', aujourdhui: () => '2026-12-06'
  });
  assert.equal(code, 200, JSON.stringify(corps));
  assert.deepEqual(etat.get(CLE_RELEVES)[liste[0].id], { le: '2026-12-06T10:00:00.000Z', identifiant: 'autre@exemple.invalid', mode: 'code SMS', source: 'robot' });
});

test('V8 branchement : op garde et robot de sauvegarde (restauration avant, échec jamais silencieux)', () => {
  assert.match(lire('api/home.js'), /'controle-du-controle'.*controleDuControleServeur/);
  const y = lire('.github/workflows/sauvegarde.yml');
  const i = y.indexOf('quoi=controle-du-controle'), etape = y.slice(y.lastIndexOf('- name:', i), y.indexOf('- name:', i));
  assert.ok(y.indexOf('restaurer-sauvegarde.sh') < y.indexOf('quoi=sauvegarde-faite') && y.indexOf('quoi=sauvegarde-faite') < i);
  assert.match(etape, /set -o pipefail/); assert.match(etape, /curl -sS --fail/); assert.match(etape, /jq -e/);
  assert.doesNotMatch(etape, /\|\| true/);
});
