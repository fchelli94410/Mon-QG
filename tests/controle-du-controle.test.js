// V8 (DC17 du 06/12/2026) : contrôle du contrôle. Critères d'acceptation : une valeur hors format est refusée ; un tirage
// mensuel est tracé. Données FAUSSES uniquement (aucun identifiant réel). Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controlerFormat, refuserHorsFormat, identifiantHorsFormat, montantEnNombre } from '../api/_formats.js';
import {
  tirer, graineAleatoire, informationsVerifiees, secondMoyen, reglesARelire, tirageMensuel, alerteDuMois, tirageManquant,
  controleDuControle, controleDuControleServeur, texteAlerteMois, tacheDuMois, reverifierEcarts, departParNom, CLE_TRACE, NB_TIRAGE
} from '../api/_controle_controle.js';
import { ajouterSite, noterPassage, modifierSite, controlerSaisie, noterReleve, traiterSites, CLE_LISTE, CLE_RELEVES } from '../api/_sites.js';
import { ligneChargeValide } from '../api/_lmnp.js';
import { noterChiffre } from '../api/_gestion.js';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PASSE = '2026-11-20T09:00:00.000Z', RESTAURE = '2026-12-05T01:00:00.000Z';
const ident = (i) => `client${i}@exemple.invalid`;

/** n sites faux « vérifiés » par un passage du robot ; relevés bruts de CE passage ; liste de départ fausse (second moyen). */
function monde(n) {
  let liste = [], releves = {};
  const depart = new Map();
  for (let i = 0; i < n; i++) {
    const r = /** @type {any} */ (ajouterSite(liste, { site: `Site Faux ${i}`, connexion: `https://faux${i}.invalid/connexion`, identifiant: ident(i), mode: 'code SMS', module: 'fci' }, '2026-11-01T09:00:00.000Z'));
    const vu = { identifiant: ident(i), mode: 'code SMS' };
    liste = /** @type {any} */ (noterPassage(r.liste, r.site.id, vu, PASSE)).liste;
    releves = noterReleve(releves, r.site.id, vu, PASSE);
    depart.set(`sitefaux${i}`, { identifiant: ident(i), mode: 'code SMS' });
  }
  return { liste, releves, depart };
}

test('V8 formats : SIRET, IBAN, e-mail, date, montant ; une valeur hors format est refusée', () => {
  for (const [t, v] of [
    ['siret', '73282932000074'], ['siret', '732 829 320 00074'], ['siret', '35600000000048'], // La Poste : somme multiple de 5
    ['iban', 'FR76 3000 6000 0112 3456 7890 189'], ['iban', 'FR76-3000-6000-0112-3456-7890-189'], ['iban', 'DE89370400440532013000'],
    ['email', 'faux.client@exemple.invalid'], ['email', 'prénom@orange.fr'], ['date', '2026-02-28'], ['date', '29/02/2024'],
    ['montant', '1234.56'], ['montant', '1 234,56'], ['montant', '1840,00 €'], ['montant', '+12,30'], ['montant', '−12,30'], ['montant', '-12,30'],
    ['montant', '12'], ['montant', '12,5'], ['montant', '12.5'], ['montant', 12.5], ['montant', 1234.56]
  ]) assert.equal(controlerFormat(t, v), null, `${t} « ${v} » doit passer`);
  for (const [t, v] of [
    ['siret', '7328293200007'], ['siret', '73282932000075'], ['siret', '7328293200007A'], ['siret', '35600000000049'],
    ['iban', 'FR76 3000 6000 0112 3456 7890 188'], ['iban', 'FR76300060000112345678901'], ['iban', '76FR30006000011234567890189'],
    ['email', 'faux@@exemple.invalid'], ['email', 'faux@exemple'], ['email', 'faux exemple@x.fr'], ['email', 'faux..x@exemple.fr'],
    ['date', '2026-02-30'], ['date', '31/04/2026'], ['date', '2026-13-01'], ['date', '06/12/26'],
    ['montant', '12.345'], ['montant', '1,234.56'], ['montant', 12.345], ['montant', '1e21'], ['montant', 1e21], ['montant', NaN],
    ['siret', ''], ['inconnu', 'x']
  ]) assert.ok(controlerFormat(t, v), `${t} « ${v} » aurait dû être refusé`);
  assert.equal(montantEnNombre('−1 840,00 €'), -1840); assert.equal(montantEnNombre('12,5'), 12.5);
  const r = /** @type {any} */ (refuserHorsFormat({ siret: '73282932000074', iban: 'FR76 3000 6000 0112 3456 7890 188' }, { siret: 'siret', iban: 'iban' }));
  assert.equal(r.champ, 'iban'); assert.match(r.erreur, /iban refusé : clé/);
});

test('V8 formats branchés aux vrais points de saisie : registre LMNP, chiffres notés, identifiant des sites', async () => {
  const charge = { date: '2026-03-15', bien: 'Arles', fournisseur: 'Fournisseur Faux', objet: 'Objet faux', montant: '1 840,00 €' };
  assert.equal(/** @type {any} */ (ligneChargeValide(charge)).valeurs[5], 1840);
  assert.equal(/** @type {any} */ (ligneChargeValide({ ...charge, montant: '12,5' })).valeurs[5], 12.5);
  assert.match(String(ligneChargeValide({ ...charge, montant: '12.345' }).erreur), /montant refusé/);
  assert.match(String(ligneChargeValide({ ...charge, montant: '1e21' }).erreur), /montant refusé/);
  assert.match(String(ligneChargeValide({ ...charge, deductible: 10.001 }).erreur), /deductible refusé/);
  assert.match(String(ligneChargeValide({ ...charge, date: '2026-02-30' }).erreur), /Date|date refusé/);
  let ecrit = 0; const m = { etatLire: async () => ({}), etatEcrire: async () => { ecrit++; } };
  assert.match(String((await noterChiffre({ an: 2025, libelle: 'Faux', montant: '12,345' }, m)).erreur), /montant refusé/);
  assert.match(String((await noterChiffre({ an: 2025, libelle: 'Faux', montant: 100, montant_relu: '1e21' }, m)).erreur), /montant_relu refusé/);
  assert.equal(ecrit, 0);
  const base = { site: 'Site Faux', module: 'fci', mode: 'code SMS' };
  assert.match(/** @type {any} */ (controlerSaisie({ ...base, identifiant: 'faux@exemple' })).erreur, /identifiant refusé : adresse e-mail/);
  for (const ok of ['faux@exemple.invalid', 'prénom@orange.fr', '@pseudo', '90825948 (faux@exemple.invalid)', 'fbx13493905', '']) assert.ok('valeurs' in controlerSaisie({ ...base, identifiant: ok }), `« ${ok} » doit passer`);
  assert.equal(identifiantHorsFormat('@pseudo'), null);
  for (const x of JSON.parse(lire('config/sites-depart.json')).sites) assert.ok('valeurs' in controlerSaisie(x.fiche), `${x.fiche.site} refusé`);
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

test('V8 second moyen : jamais le relevé du passage qui a posé « vérifié » ; liste de départ, puis passage postérieur', () => {
  const { liste, releves, depart } = monde(10);
  const info = informationsVerifiees(liste, '2026-12-06').find((i) => i.site === liste[3].id && i.champ === 'identifiant');
  // le relevé du MÊME passage ne compte pas : sans liste de départ, non revérifiable
  assert.equal(secondMoyen(info, { releves }).resultat, 'non revérifiable');
  assert.equal(tirageMensuel({ sites: liste, auj: '2026-12-06', quand: 'x', graine: 1, restauration: RESTAURE, releves }).non_reverifiables, 10);
  // liste de départ de Franck : confirmée, valeur de la source gardée
  const c = secondMoyen(info, { releves, depart });
  assert.equal(c.resultat, 'confirmé'); assert.equal(c.source, 'liste de départ de Franck'); assert.equal(c.valeur_source, ident(3));
  // valeur fausse marquée « vérifiée » (fiche changée, verifie_le reposé) : signalée par la liste de départ
  const faux = { ...liste[3], identifiant: 'pirate@exemple.invalid', verifie_le: '2026-12-01T09:00:00.000Z' };
  const seul = tirageMensuel({ sites: [faux], auj: '2026-12-06', quand: 'x', graine: 1, restauration: RESTAURE, releves, depart, n: 2 });
  assert.equal(seul.ok, false); assert.equal(seul.ecarts, 1);
  assert.ok(seul.problemes.some((p) => /pirate@exemple\.invalid.*liste de départ de Franck dit « client3@exemple\.invalid »/.test(p)), seul.problemes.join(' | '));
  // pas dans la liste de départ : seul un passage POSTÉRIEUR à la vérification sert de second moyen
  const sansDepart = new Map();
  const tard = noterReleve(releves, liste[3].id, { identifiant: ident(3), mode: 'code SMS' }, '2026-12-03T09:00:00.000Z');
  assert.equal(secondMoyen(info, { releves: tard, depart: sansDepart }).source, 'relevé d’un passage du robot postérieur');
  const tardFaux = noterReleve(releves, liste[3].id, { identifiant: 'autre@exemple.invalid', mode: 'code SMS' }, '2026-12-03T09:00:00.000Z');
  assert.equal(secondMoyen(info, { releves: tardFaux, depart: sansDepart }).resultat, 'écart');
  // vraie liste de départ lue (aucun identifiant réel dans le test : on vérifie seulement qu'elle se lit)
  assert.ok(departParNom().size > 10);
});

test('V8 règles des sites relues au moins tous les 12 mois', () => {
  const { liste } = monde(2);
  assert.deepEqual(reglesARelire(liste, '2026-12-06'), []);
  const vieux = [{ ...liste[0], verifie_le: '2025-11-01T09:00:00.000Z' }, liste[1], { ...liste[1], id: 's-jamais', site: 'Jamais Lu', verifie_le: null }, { ...liste[1], id: 's-clos', clos: { le: PASSE, raison: 'fermé' }, verifie_le: null }];
  assert.deepEqual(reglesARelire(vieux, '2026-12-06').map((s) => s.id).sort(), [liste[0].id, 's-jamais'].sort());
});

test('V8 tirage tracé : ok jamais réécrit ; lecture en échec ou population vide = rien de figé', async () => {
  const { liste, releves, depart } = monde(6);
  const etat = new Map([['sauvegarde', { quand: '2026-12-05T01:50:00.000Z' }], [CLE_RELEVES, releves]]);
  let ecritures = 0, sites = liste;
  const o = { lire: async (k) => etat.get(k) || {}, ecrire: async (k, v) => { ecritures++; etat.set(k, v); }, lireSites: async () => sites, depart };
  sites = [];
  const vide = await controleDuControle({ ...o, maintenant: new Date('2026-12-06T02:00:00.000Z') });
  assert.equal(vide.ok, false); assert.equal(vide.trace, false);
  assert.equal(etat.get(CLE_TRACE).tirages['2026-12'], undefined); assert.equal(etat.get(CLE_TRACE).essais['2026-12'].n, 1);
  assert.match(String(alerteDuMois(etat.get(CLE_TRACE), '2026-12-06')), /impossible/);
  const panne = await controleDuControle({ ...o, lireSites: async () => { throw new Error('base 503'); }, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.match(panne.problemes[0], /lecture en échec : base 503/); assert.equal(etat.get(CLE_TRACE).essais['2026-12'].n, 2);
  sites = liste;
  const t1 = await controleDuControle({ ...o, graine: 42, maintenant: new Date('2026-12-08T02:00:00.000Z') });
  assert.ok(t1.ok, t1.problemes.join(' ; ')); assert.equal(t1.graine, 42); assert.equal(t1.tirees.length, 10);
  const trace = etat.get(CLE_TRACE).tirages['2026-12'];
  assert.ok(trace.tirees.every((x) => x.resultat === 'confirmé' && x.valeur_source && x.source === 'liste de départ de Franck'));
  assert.equal(alerteDuMois(etat.get(CLE_TRACE), '2026-12-08'), null);
  const n = ecritures;
  const t2 = await controleDuControle({ ...o, maintenant: new Date('2026-12-20T02:00:00.000Z') });
  assert.equal(t2.deja, true); assert.equal(ecritures, n); assert.deepEqual(t2.tirees, t1.tirees);
});

test('V8 écart du mois : gardé, revérifié d’abord la nuit suivante, alerte tant qu’il n’est pas résolu', async () => {
  const { liste, releves, depart } = monde(8);
  const faux = liste.map((s, i) => (i === 2 ? { ...s, identifiant: 'pirate@exemple.invalid' } : s)); // marqué vérifié à tort
  const etat = new Map([['sauvegarde', { quand: RESTAURE }], [CLE_RELEVES, releves]]);
  let sites = faux;
  const o = { lire: async (k) => etat.get(k) || {}, ecrire: async (k, v) => { etat.set(k, v); }, lireSites: async () => sites, depart };
  // graine choisie pour que l'information fausse soit tirée
  let g = 0; const pop = informationsVerifiees(faux, '2026-12-06');
  while (!tirer(pop, NB_TIRAGE, g).some((x) => x.id === `site:${faux[2].id}:identifiant`)) g++;
  const n1 = await controleDuControle({ ...o, graine: g, maintenant: new Date('2026-12-06T02:00:00.000Z') });
  assert.equal(n1.ok, false); assert.equal(n1.ecarts_ouverts.length, 1);
  // nuit suivante, fiche toujours fausse : l'écart est revérifié d'abord, reste ouvert, la tentative ratée est gardée,
  // le mois n'est pas « ok » même si le nouveau tirage l'est
  let g2 = 0; while (tirer(pop.filter((x) => !n1.tirees.some((y) => y.id === x.id)).length >= NB_TIRAGE ? pop.filter((x) => !n1.tirees.some((y) => y.id === x.id)) : pop, NB_TIRAGE, g2).some((x) => x.id === `site:${faux[2].id}:identifiant`)) g2++;
  const n2 = await controleDuControle({ ...o, graine: g2, maintenant: new Date('2026-12-07T02:00:00.000Z') });
  assert.equal(n2.ok, false); assert.equal(n2.ecarts_ouverts.length, 1); assert.equal(n2.ecarts_ouverts[0].revu_le, '2026-12-07T02:00:00.000Z');
  assert.equal(n2.tentatives.length, 1); assert.equal(n2.tentatives[0].ok, false);
  assert.match(String(alerteDuMois(etat.get(CLE_TRACE), '2026-12-07')), /pirate@exemple\.invalid/);
  // fiche corrigée : l'écart est résolu, gardé dans « ecarts_resolus », alerte levée si le tirage du jour est bon
  sites = liste;
  const n3 = await controleDuControle({ ...o, graine: 5, maintenant: new Date('2026-12-08T02:00:00.000Z') });
  assert.equal(n3.ecarts_ouverts.length, 0); assert.equal(n3.ecarts_resolus.length, 1); assert.ok(n3.ok, n3.problemes.join(' ; '));
  assert.equal(n3.tentatives.length, 2);
  assert.equal(alerteDuMois(etat.get(CLE_TRACE), '2026-12-08'), null);
  // revérification pure : une information qui n'est plus « vérifiée » est résolue
  assert.equal(reverifierEcarts([{ id: 'site:disparu:mode' }], { sites: liste, auj: '2026-12-06', quand: 'q', depart }).resolus.length, 1);
});

test('V8 tâche du mois : une seule, détail mis à jour, rouverte sur un nouveau problème du même mois', async () => {
  assert.equal(tirageManquant({}, '2026-12-02'), null);
  assert.match(String(tirageManquant({}, '2026-12-03')), /aucun tirage .* 2026-12/);
  const taches = new Map(); let rouvertes = 0;
  const k = {
    creerTache: async (d) => { const t = [...taches.values()].find((x) => x.source_id === d.source_id); if (t) return { action: 'maj', tache: t }; const n = { id: 't' + taches.size, version: 1, statut: 'ouverte', ...d }; taches.set(n.id, n); return { action: 'cree', tache: n }; },
    rouvrirTache: async (id) => { rouvertes++; taches.get(id).statut = 'ouverte'; },
    base: { modifier: async (_t, id, patch) => { const x = { ...taches.get(id), ...patch }; taches.set(id, x); return x; } }
  };
  const a = texteAlerteMois('écart X', '2026-12');
  assert.equal(a.source_id, 'controle-du-controle:2026-12');
  assert.equal((await tacheDuMois(a, '2026-12-06', k)).action, 'cree');
  assert.equal((await tacheDuMois(a, '2026-12-07', k)).action, 'inchangee');
  assert.equal((await tacheDuMois(texteAlerteMois('écart X ; écart Y', '2026-12'), '2026-12-08', k)).action, 'mise_a_jour');
  assert.match(taches.get('t0').detail, /écart Y/);
  taches.get('t0').statut = 'faite'; // Franck l'a fermée
  assert.equal((await tacheDuMois(texteAlerteMois('écart X ; écart Y', '2026-12'), '2026-12-09', k)).action, 'inchangee');
  assert.equal(rouvertes, 0, 'même problème : reste fermée');
  assert.equal((await tacheDuMois(texteAlerteMois('écart Z', '2026-12'), '2026-12-10', k)).action, 'rouverte');
  assert.equal(rouvertes, 1); assert.equal(taches.size, 1, 'une seule tâche pour le mois');
  // branchement serveur : tâche injectable ; bilan de nuit lit l'alerte
  assert.equal(typeof controleDuControleServeur, 'function');
  assert.match(lire('api/_bilan_nuit.js'), /alerteDuMois/);
});

test('V8 passage du robot : relevé brut gardé à part (5 derniers), même en cas d’écart', async () => {
  const { liste } = monde(1);
  const etat = new Map([[CLE_LISTE, { sites: liste, version: 3 }]]);
  let code = 0, corps = null;
  const send = (_r, c, b) => { code = c; corps = b; };
  await traiterSites({ method: 'POST', url: '/api/home?op=sites', body: { action: 'passage', id: liste[0].id, vu: { identifiant: 'autre@exemple.invalid', mode: 'code SMS' } } }, {}, {
    guard: () => true, send, vientDeGithub: async () => true, lire: async (k) => etat.get(k) || {}, ecrire: async (k, v) => { etat.set(k, v); }, maintenant: () => '2026-12-06T10:00:00.000Z', aujourdhui: () => '2026-12-06'
  });
  assert.equal(code, 200, JSON.stringify(corps));
  assert.deepEqual(etat.get(CLE_RELEVES)[liste[0].id], [{ le: '2026-12-06T10:00:00.000Z', identifiant: 'autre@exemple.invalid', mode: 'code SMS', source: 'robot' }]);
  let r = {}; for (let i = 0; i < 7; i++) r = noterReleve(r, 'x', { identifiant: 'a', mode: 'b' }, `2026-12-0${i + 1}`);
  assert.equal(r.x.length, 5); assert.equal(r.x[4].le, '2026-12-07');
  assert.ok(!JSON.stringify(noterReleve({}, 'x', /** @type {any} */ ({ identifiant: 'a', mode: 'b', motDePasse: 'secret' }), 'l')).includes('secret'), 'aucun mot de passe gardé');
});

test('V8 robot de sauvegarde : restauration en pipefail, contrôle de bout en bout jamais sauté, V8 jamais silencieux', () => {
  assert.match(lire('api/home.js'), /'controle-du-controle'.*controleDuControleServeur/);
  const y = lire('.github/workflows/sauvegarde.yml');
  const etape = (motif) => { const i = y.indexOf(motif); return y.slice(y.lastIndexOf('- name:', i), y.indexOf('- name:', i) > 0 ? y.indexOf('- name:', i) : undefined); };
  assert.match(etape('restaurer-sauvegarde.sh sauvegarde'), /set -o pipefail/);
  const v8 = etape('quoi=controle-du-controle');
  assert.match(v8, /set -o pipefail/); assert.match(v8, /curl -sS --fail/); assert.match(v8, /jq -e/); assert.doesNotMatch(v8, /\|\| true/);
  assert.match(etape('quoi=controle&partie'), /if: always\(\)/);
  assert.ok(y.indexOf('restaurer-sauvegarde.sh') < y.indexOf('quoi=sauvegarde-faite') && y.indexOf('quoi=sauvegarde-faite') < y.indexOf('quoi=controle-du-controle'));
});
