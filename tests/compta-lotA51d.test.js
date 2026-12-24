// Lot A51d (action 51, 23/12/2026) : compteur 2025 gelé. La copie de la mesure de nuit (docs/tableau-nuit.json, nombres seulement) est
// comparée à celle du point de départ commun avec main : toute baisse portée par la copie est refusée, sauf raison nouvelle et datée.
// Un test au moins par cas de docs/lancements/LOT-A51d.json. Nombres inventés, sauf la copie du dépôt, lue telle quelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lireCompteurs, comparerCopies, controlerDepot, COPIE, CONFIG_TABLEAU } from './aide-compteur.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIGNES = 'A 2031 : 100 lignes, 40 reliées, 2 annulées, 30 à prouver (3 sans règle), 20 perso et 8 virements internes à part ; B 2031 : 50 lignes, 50 reliées, 0 annulées, 0 à prouver';
const CASES = 'A 2031 : 20 justes sur 300, 0 perdue(s) sur 5 calculs ; B 2031 : 200 justes sur 360, 0 perdue(s) sur 5 calculs';
const copie = (jour = 1, lignes = LIGNES, cases = CASES) => ({ relu_le: `2031-05-0${jour}T09:00:00.000Z`, mesure: { le: `2031-05-0${jour}T01:00:00.000Z`, metriques: [{ id: '12', vert: false, valeur: lignes }, { id: '13', vert: true, valeur: cases }] } });
const R = (compteur, de, a, o = {}) => ({ compteur, de, a, date: '02/05/2031', raison: 'une raison écrite et assez longue pour cet essai', ...o });
const SANS = { annee: 2031, jusqu_au: '2031-05-03T00:00:00Z', source: 'source inventée et assez longue pour cet essai' };
const reglage = (o = {}) => ({ annees_gelees: [2031], sans_annee: SANS, baisses: [], ...o });
const comparer = (avant, apres, { baisses = [], baissesAvant = [], ...o } = {}) => comparerCopies({ avant, apres, reglage: reglage({ baisses }), reglageAvant: reglage({ baisses: baissesAvant }), aujourdhui: '2031-05-09', ...o });
const sansAnnee = (x) => x.replace(/ 2031 :/g, ' :');
const accepte = (r) => assert.deepEqual(r.refus, []), refuse = (r, re) => { assert.ok(r.refus.length > 0, 'accepté à tort'); assert.match(r.refus.join('\n'), re); };

test('copie inchangée ou en hausse : acceptée ; à prouver en hausse, ou à prouver devenues perso : acceptées', () => {
  assert.equal(comparer(copie(), copie()).etat, 'inchangee');
  accepte(comparer(copie(), { ...copie(), relu_le: '2031-05-08T09:00:00.000Z' }));
  accepte(comparer(copie(), copie(2, LIGNES.replace('40 reliées', '41 reliées'), CASES.replace('20 justes', '25 justes'))));
  accepte(comparer(copie(), copie(2, LIGNES.replace('30 à prouver', '35 à prouver').replace('20 perso', '15 perso'))));
  accepte(comparer(copie(), copie(2, LIGNES.replace('30 à prouver', '25 à prouver').replace('20 perso', '25 perso'))));
});

test('cases justes ou lignes reliées en baisse : refusées avec le nom et les deux nombres, même si une autre entité monte', () => {
  refuse(comparer(copie(), copie(2, LIGNES, CASES.replace('A 2031 : 20 justes', 'A 2031 : 19 justes').replace('B 2031 : 200', 'B 2031 : 250'))), /A 2031, cases justes : 20 vers 19/);
  refuse(comparer(copie(), copie(2, LIGNES.replace('40 reliées, 2 annulées', '39 reliées, 3 annulées'))), /A 2031, lignes reliées : 40 vers 39/);
  refuse(comparer(copie(), copie(2, LIGNES.replace('40 reliées', '39 reliées'), CASES.replace('A 2031 : 20', 'A 2031 : 90'))), /A 2031, lignes reliées/);
});

test('total en baisse, anomalies en hausse : chaque compteur refusé et nommé', () => {
  const l = (de, a) => comparer(copie(), copie(2, LIGNES.replace(de, a))), fin = '8 virements internes à part';
  refuse(l('100 lignes', '99 lignes'), /A 2031, lignes : 100 vers 99/);
  refuse(l('3 sans règle', '4 sans règle'), /A 2031, lignes sans règle : 3 vers 4/);
  refuse(l(fin, `${fin}, 1 sans statut`), /A 2031, lignes sans statut : 0 vers 1/);
  refuse(l(fin, `${fin}, 2 ligne(s) de banque hors du classement`), /A 2031, lignes de banque hors du classement : 0 vers 2/);
  refuse(l(fin, `${fin}, 2 ligne(s) du classement hors de la banque`), /A 2031, lignes du classement hors de la banque : 0 vers 2/);
  refuse(comparer(copie(), copie(2, LIGNES, CASES.replace('sur 300', 'sur 299'))), /A 2031, cases : 300 vers 299/);
  refuse(comparer(copie(), copie(2, LIGNES, CASES.replace('0 perdue(s)', '1 perdue(s)'))), /A 2031, cases perdues : 0 vers 1/);
});

test('51f : ancienne phrase « (3 sans règle) » et nouvelle « , 3 sans règle » lues pareil', () => {
  const l = (n) => LIGNES.replace(' (3 sans règle)', n);
  accepte(comparer(copie(), copie(2, l(', 3 sans règle'))));
  refuse(comparer(copie(), copie(2, l(', 4 sans règle'))), /A 2031, lignes sans règle : 3 vers 4/);
  refuse(comparer(copie(2, l(', 3 sans règle')), copie(3, l(', 5 sans règle'))), /A 2031, lignes sans règle : 3 vers 5/);
});

test('baisse voulue : seulement avec une raison nouvelle, exacte, datée et écrite', () => {
  const b = copie(2, LIGNES.replace('40 reliées', '35 reliées')), avec = (r, o = {}) => comparer(copie(), b, { baisses: [r], ...o }), bon = R('A 2031, lignes reliées', 40, 35);
  accepte(avec(bon));
  for (const r of [R('A 2031, lignes reliées', 40, 34), R('A 2031, lignes reliées', 41, 35), R('B 2031, lignes reliées', 40, 35), R('A 2031, cases justes', 40, 35), { ...bon, date: undefined }, { ...bon, date: ['02/05/2031'] }, { ...bon, date: '31/02/2031' }, { ...bon, date: '10/05/2031' }, { ...bon, raison: 'voulu' }, { ...bon, raison: ' '.repeat(30) }, null, 'x']) refuse(avec(r), /A 2031, lignes reliées : 40 vers 35/);
  // déjà présente au point de départ : ne sert pas une deuxième fois ; la même avec sa nouvelle date, si
  refuse(avec(bon, { baissesAvant: [bon] }), /A 2031, lignes reliées/); refuse(avec({ ...bon, raison: `${bon.raison} ` }, { baissesAvant: [bon] }), /A 2031, lignes reliées/);
  accepte(comparer(copie(), b, { baisses: [bon, { ...bon, date: '03/05/2031' }], baissesAvant: [bon] }));
  // retirée puis remise, elle resservirait : le retrait est refusé, même copie inchangée
  refuse(comparer(copie(), copie(), { baissesAvant: [bon] }), /A 2031, lignes reliées, 40 vers 35.*retirée/); accepte(comparer(copie(), copie(), { baisses: [bon, R('B 2031, cases', 360, 350)], baissesAvant: [bon] }));
  for (const x of [{ de: '40' }, { a: 35.5 }, { de: null }]) refuse(avec({ ...bon, ...x }), /40 vers 35/);
  // une raison n'admet pas une autre baisse de la même copie
  refuse(comparer(copie(), copie(2, LIGNES.replace('40 reliées', '35 reliées'), CASES.replace('200 justes', '199 justes')), { baisses: [bon] }), /^B 2031, cases justes : 200 vers 199/m);
});

test('lots empilés : chaîne continue de raisons nouvelles acceptée, maillon manquant refusé', () => {
  const b = copie(2, LIGNES.replace('40 reliées', '30 reliées')), n = 'A 2031, lignes reliées';
  accepte(comparer(copie(), b, { baisses: [R(n, 35, 30), R(n, 40, 35)] }));
  refuse(comparer(copie(), b, { baisses: [R(n, 40, 35), R(n, 34, 30)] }), /40 vers 30.*une seule ligne/s);
  refuse(comparer(copie(), b, { baisses: [R(n, 40, 35), R(n, 35, 40)] }), /40 vers 30/); // boucle : fin, jamais sans fin
});

test('mesuré puis non mesuré : toujours refusé, même avec une raison ; nouveau compteur accepté', () => {
  const n = 'A 2031, cases justes', B = CASES.split(' ; ')[1];
  for (const t of ['liasse absente', 'liasse illisible']) refuse(comparer(copie(), copie(2, LIGNES, `A 2031 : ${t} ; ${B}`), { baisses: [R(n, 20, 0), R(n, 20, null)] }), /A 2031, cases justes : 20 vers non mesuré.*garder la copie d'avant/s);
  for (const t of ['classement absent', 'classement illisible']) refuse(comparer(copie(), copie(2, LIGNES.replace(/^A 2031 : [^;]+ ;/, `A 2031 : ${t} ;`))), /A 2031, lignes reliées : 40 vers non mesuré/);
  refuse(comparer(copie(), copie(2, LIGNES, B)), /A 2031, cases justes : 20 vers non mesuré/);
  for (const t of ['non lue, restauration ratée', 'non lue, base restaurée illisible', 'aucun compte ou aucune année à mesurer']) refuse(comparer(copie(), copie(2, LIGNES, t)), /A 2031, cases justes : 20 vers non mesuré/);
  refuse(comparer(copie(), copie(2, LIGNES, CASES.replace('0 perdue(s) sur 5 calculs', 'rien à comparer'))), /A 2031, cases perdues : 0 vers non mesuré/);
  accepte(comparer(copie(1, LIGNES, `A 2031 : liasse absente ; ${B}`), copie(2)));
  accepte(comparer(copie(1, LIGNES, B), copie(2)));
});

test('périmé avec des nombres : comparés quand même ; morceau inconnu : échec qui le nomme, jamais 0', () => {
  refuse(comparer(copie(), copie(2, LIGNES, CASES.replace('A 2031 : 20 justes sur 300, 0 perdue(s) sur 5 calculs', 'A 2031 : 19 justes sur 300, 0 perdue(s) sur 5 calculs, périmé (liasse)'))), /20 vers 19/);
  accepte(comparer(copie(), copie(2, LIGNES, CASES.replace('calculs ;', 'calculs, périmé (journal-banque) ;'))));
  for (const [l, c, re] of [[LIGNES.replace('8 virements', '8 virement'), CASES, /métrique 12.*A 2031 : /], [`${LIGNES}, 3 choses`, CASES, /métrique 12.*B 2031 : /], [LIGNES, CASES.replace('perdue(s)', 'perdues'), /métrique 13.*A 2031 : /], [LIGNES, '', /métrique 13/], [LIGNES, `${CASES} ; A 2031 : 20 justes sur 300, rien à comparer`, /métrique 13.*deux fois/]]) {
    refuse(comparer(copie(), copie(2, l, c)), re); refuse(comparer(copie(1, l, c), copie(2)), re);
  }
});

test('copie illisible, retirée, plus ancienne ou retouchée : refusée ; absente au départ : premier passage', () => {
  for (const x of [undefined, 'x', {}, { mesure: null }, { mesure: { le: 'hier', metriques: [] } }, { mesure: { ...copie().mesure, metriques: [copie().mesure.metriques[0]] } }]) { refuse(comparer(copie(), x), /illisible/); refuse(comparer(x, copie(2)), /illisible/); }
  refuse(comparer(copie(), null), /retirée/);
  refuse(comparer(copie(2), copie(1)), /plus ancienne/);
  refuse(comparer(copie(), copie(1, LIGNES.replace('40 reliées', '44 reliées'))), /même mesure.*retouchée/);
  assert.deepEqual(comparer(null, copie()), { etat: 'premier-passage', refus: [] });
  // une métrique ajoutée à la mesure n'est pas lue
  const plus = copie(2); plus.mesure.metriques.push({ id: '18', vert: true, valeur: 'autre' }); accepte(comparer(copie(), plus));
});

test('copie sans année : vaut l\'année écrite dans la config, au départ comme à l\'arrivée, jusqu\'à la date écrite', () => {
  const s = (jour, l = LIGNES) => copie(jour, sansAnnee(l), sansAnnee(CASES)), moins = LIGNES.replace('40 reliées', '39 reliées'), n = 'A 2031, lignes reliées';
  assert.deepEqual([...lireCompteurs(s(1), SANS).valeurs.keys()], ['A 2031', 'B 2031']);
  accepte(comparer(s(1), s(2))); refuse(comparer(s(1), s(2, moins)), /A 2031, lignes reliées : 40 vers 39/);
  // passage à la première copie avec année
  accepte(comparer(s(1), copie(4))); refuse(comparer(s(1), copie(4, moins)), /A 2031, lignes reliées : 40 vers 39/);
  accepte(comparer(s(1), copie(4, moins), { baisses: [R(n, 40, 38), R(n, 38, 39)] }));
  accepte(comparer(copie(1), s(2)));
  refuse(comparer(copie(1), s(4)), /sans année.*après.*jusqu_au.*copie du lot/s); refuse(comparer(s(4), copie(5)), /jusqu_au.*point de départ/s);
  // le même nom avec et sans année dans une phrase = deux fois
  refuse(comparer(copie(1), copie(2, LIGNES, `${CASES} ; A : 1 justes sur 300, rien à comparer`)), /A 2031 écrit deux fois/);
  for (const x of [undefined, null, 2031, {}, { ...SANS, annee: '2031' }, { ...SANS, annee: 31 }, { ...SANS, jusqu_au: 'demain' }, { ...SANS, jusqu_au: undefined }, { ...SANS, source: '' }]) {
    refuse(comparer(s(1), s(2), { reglage: reglage({ sans_annee: x }) }), /sans_annee absent ou mal formé/);
    accepte(comparer(copie(1), copie(2), { reglage: reglage({ sans_annee: x }) })); // toutes les copies ont leur année : le réglage ne sert plus
  }
  // changer l'année des copies d'avant les sortirait du gel
  refuse(comparer(s(1), s(2, moins), { reglage: reglage({ sans_annee: { ...SANS, annee: 2030 } }) }), /sans_annee\.annee changée \(2031 vers 2030\)/);
});

test('exercices gelés : disparu ou dégelé = refusé ; un autre exercice est lu mais libre de bouger', () => {
  const autre = (an, l, c) => copie(l, LIGNES.replace(/2031/g, an), CASES.replace(/2031/g, an).replace('20 justes', `${c} justes`));
  const deux = (l, c30, c31 = '20') => copie(l, `${LIGNES} ; ${LIGNES.replace(/2031/g, '2030')}`, `${CASES.replace('20 justes', `${c31} justes`)} ; ${CASES.replace(/2031/g, '2030').replace('20 justes', `${c30} justes`)}`);
  refuse(comparer(copie(1), autre('2032', 2, 90)), /A 2031, cases justes : 20 vers non mesuré/);
  accepte(comparer(copie(1), deux(2, '5'))); accepte(comparer(deux(1, '9'), deux(2, '3'))); accepte(comparer(deux(1, '9'), copie(2)));
  refuse(comparer(deux(1, '9'), deux(2, '9', '19')), /^A 2031, cases justes : 20 vers 19/m);
  refuse(comparer(deux(1, '9'), copie(2, LIGNES, `${CASES} ; A 2030 : 9 juste`)), /métrique 13.*A 2030/); // lu et contrôlé en forme
  refuse(comparer(deux(1, '9'), deux(2, '3'), { reglage: reglage({ annees_gelees: [2030, 2031] }) }), /A 2030, cases justes : 9 vers 3/);
  for (const g of [[], undefined, 2031, ['2031'], [2031, 'x']]) refuse(comparer(copie(1), copie(1), { reglage: reglage({ annees_gelees: g }) }), /annees_gelees/);
  for (const x of [undefined, null, 'x', { annees_gelees: [2031] }]) refuse(comparer(copie(1), copie(1), { reglage: x }), /compteur absent ou mal formé/);
  refuse(comparer(copie(1), copie(1), { reglage: reglage({ annees_gelees: [2032] }) }), /exercice 2031 retiré/); // même si la copie n'a pas changé
  // exercice ou entité nouveaux, sans liasse ni classement : acceptés, rien ne disparaît
  accepte(comparer(copie(1), copie(2, `${LIGNES} ; A 2032 : classement absent ; C 2031 : classement absent`, `${CASES} ; A 2032 : liasse absente ; C 2031 : liasse absente`)));
  for (const x of ['x', null]) accepte(comparer(copie(1), copie(2), { reglageAvant: reglage({ baisses: x }) }));
  accepte(comparer(copie(1), copie(2), { reglageAvant: undefined })); // point de départ d'avant ce lot
});

/** petit dépôt : main porte une copie ; rend { dossier, git, ecrire, controle } */
function depot(t, premiere = copie()) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'a51d-')); t.after(() => fs.rmSync(dossier, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT|GITHUB)_/.test(k)));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd: dossier, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const ecrire = (f, v) => { const p = path.join(dossier, f); fs.mkdirSync(path.dirname(p), { recursive: true }); if (v === null) fs.rmSync(p); else fs.writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); };
  const commit = (m) => { git('add', '-A'); git('commit', '-q', '--allow-empty', '-m', m); return git('rev-parse', 'HEAD'); };
  git('init', '-q', '-b', 'main'); if (premiere) ecrire(COPIE, premiere); ecrire(CONFIG_TABLEAU, { compteur: reglage() });
  const main = commit('départ'); git('update-ref', 'refs/remotes/origin/main', main); git('checkout', '-q', '-b', 'lot');
  return { dossier, git, ecrire, commit, controle: (e = {}) => controlerDepot({ dossier, env: { ...env, ...e }, aujourdhui: '2031-05-09' }) };
}

test('dépôt : HEAD = main et copie inchangée = « deja-en-ligne », jamais comparée ; copie de travail modifiée = comparée', (t) => {
  const d = depot(t); assert.equal(d.controle().etat, 'deja-en-ligne');
  d.ecrire(COPIE, copie(2, LIGNES.replace('40 reliées', '39 reliées')));
  refuse(d.controle(), /40 vers 39[\s\S]*git checkout [0-9a-f]{40} -- docs\/tableau-nuit\.json docs\/TABLEAU-PRO\.md/);
  d.ecrire(CONFIG_TABLEAU, { compteur: reglage({ baisses: [R('A 2031, lignes reliées', 40, 39)] }) }); accepte(d.controle());
  d.ecrire(COPIE, null); refuse(d.controle(), /retirée/);
});

test('dépôt : branche en retard comparée à son départ, puis à main après fusion ; raison déjà en ligne sans effet', (t) => {
  const d = depot(t); d.ecrire('autre.txt', 'x'); d.commit('lot');
  d.git('checkout', '-q', 'main'); d.ecrire(COPIE, copie(2, LIGNES.replace('40 reliées', '45 reliées'))); d.git('update-ref', 'refs/remotes/origin/main', d.commit('main avance'));
  d.git('checkout', '-q', 'lot'); assert.equal(d.controle().etat, 'inchangee'); accepte(d.controle());
  d.git('merge', '-q', '--no-edit', 'main'); accepte(d.controle());
  d.ecrire(COPIE, copie(3, LIGNES.replace('40 reliées', '44 reliées'))); d.commit('baisse'); refuse(d.controle(), /45 vers 44/);
  d.ecrire(CONFIG_TABLEAU, { compteur: reglage({ baisses: [R('A 2031, lignes reliées', 45, 44)] }) }); const h = d.commit('raison'); accepte(d.controle());
  d.git('update-ref', 'refs/remotes/origin/main', h); d.ecrire(COPIE, copie(4, LIGNES.replace('40 reliées', '45 reliées'))); d.git('update-ref', 'refs/remotes/origin/main', d.commit('remonte'));
  d.ecrire(COPIE, copie(5, LIGNES.replace('40 reliées', '44 reliées'))); refuse(d.controle(), /45 vers 44/);
});

test('dépôt : historique mêlé (relu_le réécrit seul, dates en désordre, fusion avec conflit) : seules comptent la copie de travail et celle du départ', (t) => {
  const d = depot(t);
  d.git('checkout', '-q', '-b', 'x'); d.ecrire(COPIE, copie(2)); d.commit('mesure 2');
  d.git('checkout', '-q', 'lot'); d.ecrire(COPIE, { ...copie(1), relu_le: '2031-05-08T09:00:00.000Z' });
  d.git('add', '-A'); d.git('commit', '-q', '-m', 'mesure 1 relue', '--date=2040-01-01T00:00:00Z'); accepte(d.controle());
  d.git('merge', '-q', '--no-commit', '-s', 'ours', 'x'); d.ecrire(COPIE, copie(2)); d.git('update-ref', 'refs/remotes/origin/main', d.commit('fusion, copie refaite'));
  d.ecrire(COPIE, copie(3)); accepte(d.controle());
  d.ecrire(COPIE, copie(3, LIGNES.replace('40 reliées', '39 reliées'))); refuse(d.controle(), /40 vers 39/);
});

test('dépôt : exercice dégelé sans toucher à la copie, même non commité = refusé ; réglage illisible = refusé', (t) => {
  const d = depot(t); d.ecrire(CONFIG_TABLEAU, { compteur: reglage({ annees_gelees: [2032] }) }); refuse(d.controle(), /2031 retiré/); d.commit('dégel'); refuse(d.controle(), /2031 retiré/);
  d.ecrire(CONFIG_TABLEAU, 'pas du json'); refuse(d.controle(), /compteur absent ou mal formé/);
});

test('dépôt : main introuvable = échec sur recette et main, « non faite » ailleurs ; copie absente du départ = premier passage ; illisible au départ = échec', (t) => {
  const d = depot(t); d.ecrire('autre.txt', 'x'); const h = d.commit('lot'); d.git('update-ref', '-d', 'refs/remotes/origin/main');
  refuse(d.controle({ GITHUB_REF_NAME: 'recette' }), /origin\/main introuvable/); refuse(d.controle({ GITHUB_REF_NAME: 'main', GITHUB_SHA: 'autre' }), /introuvable/);
  assert.deepEqual(d.controle({ GITHUB_REF_NAME: 'main', GITHUB_SHA: h }), { etat: 'deja-en-ligne', refus: [] });
  assert.deepEqual(d.controle(), { etat: 'non-faite', refus: [] }); assert.deepEqual(d.controle({ GITHUB_REF_NAME: 'claude/x' }), { etat: 'non-faite', refus: [] });
  const p = depot(t, null); p.ecrire(COPIE, copie()); p.commit('copie'); assert.equal(p.controle().etat, 'premier-passage');
  const i = depot(t, 'pas du json'); i.ecrire(COPIE, copie()); i.commit('copie'); refuse(i.controle(), /illisible/);
});

test('vrai dépôt : chaque exercice gelé est mesuré et ne baisse pas', (t) => {
  const { compteur } = JSON.parse(fs.readFileSync(path.join(RACINE, CONFIG_TABLEAU), 'utf8'));
  assert.ok(compteur.annees_gelees.includes(2025), '2025 est gelé'); if (compteur.sans_annee) assert.equal(compteur.sans_annee.annee, 2025);
  const c = lireCompteurs(JSON.parse(fs.readFileSync(path.join(RACINE, COPIE), 'utf8')), compteur.sans_annee);
  // exercices gelés seulement ; une entité ou une année nouvelle peut arriver sans liasse : c'est la comparaison qui refuse ce qui disparaît
  for (const an of compteur.annees_gelees) for (const n of ['lignes reliées', 'cases justes']) assert.ok([...c.valeurs].some(([nom, v]) => nom.endsWith(` ${an}`) && Number.isInteger(v[n])), `${an} : ${n} mesurées pour aucune entité`);
  const r = controlerDepot({ dossier: RACINE, env: process.env });
  t.diagnostic(`compteur gelé : ${r.etat === 'comparee' ? 'comparé, aucune baisse sans raison' : r.etat === 'non-faite' ? 'comparaison non faite (origin/main introuvable)' : r.etat === 'deja-en-ligne' ? 'déjà en ligne, rien à comparer' : r.etat}`);
  assert.deepEqual(r.refus, [], r.refus.join('\n'));
});
