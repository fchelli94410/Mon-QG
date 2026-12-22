// Consigne 24 (22/12/2026) : « vérifier avant de lancer » et « vérifier avant de dire fini » bloquent la recette.
// Fiche de lancement docs/lancements/LOT-<n>.json commitée AVANT le premier code ; champ « fin » dans docs/lots/LOT-<n>.json.
// Nouveaux lots seulement : un lot commencé avant l'arrivée de docs/lancements/MODELE.json n'est jamais bloqué.
// Vrai dépôt git jetable dans /tmp, comme tests/controle-lot.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { controlerLot, defautsLancement, defautsFin } from '../scripts/controle-lot.mjs';

const MODELE = 'docs/lancements/MODELE.json';
const LANCEMENT = 'docs/lancements/LOT-15.json';

function depot({ marqueur = true } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'lancement-'));
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  const ecrire = (f, c) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), c); };
  const commit = (f, c, m = 'x') => { ecrire(f, c); g('add', '-A'); g('commit', '-q', '-m', m); return g('rev-parse', 'HEAD'); };
  commit('api/a.js', 'export const a = 1;\n', 'départ');
  if (marqueur) commit(MODELE, '{}\n', 'la règle arrive');
  g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return { d, g, ecrire, commit, erreurs: () => controlerLot({ cwd: d }).erreurs.join('\n') };
}
const controle = (ok = true) => ({ ok, preuve: 'branches comparées une par une avec git' });
const CAS = [{ cas: 'Un total simple de deux lignes', attendu: 'la somme juste au centime', piege: false }, { cas: 'Une ligne vide au milieu du relevé', attendu: 'ligne ignorée et comptée', piege: true }];
const PANNES = { reponse_illisible: 'réponse vide ou tronquée : refusée et notée', service_sature: 'trois essais puis « en panne » affiché', donnee_absente: 'sans objet : aucune donnée n’est lue ici' };
const AVIS = { relecteur: 'agent B', verdict: 'pro', avis: 'cas et pannes complets, rien à ajouter' };
const lancement = (champs = {}) => ({
  lot: '15', demande: ['La case du total est juste', 'Le bouton imprime la page'],
  existant: 'fonction total() déjà dans api/a.js, réutilisée', preuve_de_fin: 'le test du total passe au vert',
  cas_reels: CAS, pannes: PANNES, avis_avant_code: AVIS,
  controles: { etapes_avant: controle(), fichiers_libres: controle(), donnees_acces: controle(), risques: controle(), retour_arriere: controle() }, ...champs,
});
// les tableaux de champs se testent sur les fonctions seules (rapide) ; leur branchement dans la recette, sur de vrais dépôts git
const fin = (champs = {}) => ({
  points: [{ demande: 'La case du total est juste', fait: true, preuve: 'tests/total.test.js au vert' }, { demande: 'Le bouton imprime la page', fait: true, preuve: 'capture du bouton dans le rapport' }],
  cas: CAS.map((c) => ({ cas: c.cas, fait: true, preuve: 'tests/total.test.js, cas joué' })),
  pannes: { reponse_illisible: 'test avec réponse coupée au milieu', service_sature: 'test avec trois refus de suite', donnee_absente: 'sans objet : aucune donnée n’est lue ici' },
  tests: 'npm test complet : 0 échec le 22/12', retour_arriere: 'git revert du commit de code du lot', controle_en_ligne: 'ouvrir la page et relire le total', ...champs,
});
const lancer = (r, champs, f = LANCEMENT) => r.commit(f, JSON.stringify(lancement(champs)), 'fiche de lancement');
const coder = (r, n = 2) => r.commit('api/a.js', `export const a = ${n};\n`, `code ${n}`);
function ficheDeLot(r, relu, { n = '15', base = r.g('rev-parse', 'origin/main'), ...champs } = {}) {
  const rapport = `docs/lots/LOT-${n}-relecture.md`;
  const texte = `Verdict : pro\nRelecture indépendante de ${base}..${relu}, 0 GRAVE.\n${'Détail des contrôles faits sur le code. '.repeat(6)}\n`;
  r.ecrire(rapport, texte);
  return r.commit(`docs/lots/LOT-${n}.json`, JSON.stringify({ lot: n, auteur: 'fil A', relecteur: 'agent relecteur', verdict: 'pro', graves: 0, base, relu, rapport, rapport_sha256: createHash('sha256').update(texte).digest('hex'), ...champs }), 'fiche du lot');
}

test('nouveau lot avec fiche de lancement puis code puis fin : vert', () => {
  const r = depot(); lancer(r); ficheDeLot(r, coder(r), { fin: fin() });
  assert.equal(r.erreurs(), '');
});

test('nouveau lot sans fiche de lancement : rouge, et le message dit quoi écrire', () => {
  const r = depot(); ficheDeLot(r, coder(r), { fin: fin() });
  assert.match(r.erreurs(), /fiche de lancement.*docs\/lancements\/LOT-15\.json/);
});

test('fiche de lancement écrite après le code, ou dans le même commit : rouge', () => {
  const r = depot(); const relu = coder(r); lancer(r); ficheDeLot(r, relu, { fin: fin() });
  assert.match(r.erreurs(), /avant le premier code/);
  const r2 = depot(); r2.ecrire(LANCEMENT, JSON.stringify(lancement())); ficheDeLot(r2, coder(r2), { fin: fin() });
  assert.match(r2.erreurs(), /avant le premier code/);
});

test('fiche de lancement changée après le premier code (demande réduite en route) : rouge', () => {
  const r = depot(); lancer(r); coder(r); lancer(r, { demande: ['La case du total est juste'] });
  ficheDeLot(r, coder(r, 3), { fin: fin({ points: fin().points.slice(0, 1) }) });
  assert.match(r.erreurs(), /avant le premier code/);
});

test('fiche de lancement corrigée avant le premier code : vert', () => {
  const r = depot(); lancer(r, { existant: 'rien' }); lancer(r); ficheDeLot(r, coder(r), { fin: fin() });
  assert.equal(r.erreurs(), '');
});

test('fiche de lancement incomplète : rouge, champ nommé', () => {
  const c = lancement().controles;
  for (const [champs, attendu] of [
    [{ demande: [] }, /demande/], [{ demande: 'texte' }, /demande/], [{ existant: 'ok' }, /existant/], [{ preuve_de_fin: undefined }, /preuve_de_fin/],
    [{ existant: 'À REMPLIR : ce qui existe déjà' }, /existant/], [{ controles: { ...c, risques: undefined } }, /risques/],
    [{ controles: { ...c, fichiers_libres: controle(false) } }, /fichiers_libres/], [{ controles: { ...c, donnees_acces: { ok: true, preuve: '' } } }, /donnees_acces/], [{ controles: null }, /etapes_avant/],
  ]) {
    assert.match(defautsLancement(lancement(champs), 'fil A').join('\n'), attendu, JSON.stringify(champs));
  }
});

test('fiche de lancement illisible (JSON cassé, null) : rouge sans plantage', () => {
  for (const t of ['{', 'null', '[]']) {
    const r = depot(); r.commit(LANCEMENT, t); ficheDeLot(r, coder(r), { fin: fin() });
    assert.match(r.erreurs(), /LOT-15\.json/, t);
  }
});

test('fin absente, point de la demande oublié, point ajouté, preuve vide : rouge', () => {
  const p = fin().points;
  for (const [f, attendu] of [
    [undefined, /« fin »/], [fin({ points: p.slice(0, 1) }), /Le bouton imprime la page/], [fin({ points: [...p, { demande: 'Autre chose en plus', fait: true, preuve: 'preuve assez longue ici' }] }), /Autre chose en plus/],
    [fin({ points: [p[0], { ...p[1], preuve: 'ok' }] }), /preuve/], [fin({ points: [p[0], { ...p[1], fait: undefined }] }), /fait/], [fin({ points: null }), /La case du total est juste/],
    [fin({ tests: '' }), /tests/], [fin({ retour_arriere: undefined }), /retour_arriere/], [fin({ controle_en_ligne: 'À REMPLIR avant la recette' }), /controle_en_ligne/],
  ]) {
    assert.match(defautsFin(f, lancement()).join('\n'), attendu, JSON.stringify(f));
  }
});

test('point pas fait : accepté seulement avec sa raison (dire « pas fini » plutôt qu’inventer une preuve)', () => {
  const p = fin().points;
  const r = depot(); lancer(r); ficheDeLot(r, coder(r), { fin: fin({ points: [p[0], { demande: p[1].demande, fait: false, raison: 'reporté au lot 16, imprimante absente' }] }) });
  assert.equal(r.erreurs(), '');
  const r2 = depot(); lancer(r2); ficheDeLot(r2, coder(r2), { fin: fin({ points: [p[0], { demande: p[1].demande, fait: false }] }) });
  assert.match(r2.erreurs(), /raison/);
});

test('lot commencé avant la règle : jamais bloqué, même s’il fusionne main puis continue', () => {
  const r = depot({ marqueur: false });
  r.g('checkout', '-q', '-b', 'fil'); const debut = coder(r);
  r.g('checkout', '-q', 'main'); r.commit(MODELE, '{}\n', 'la règle arrive'); r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'fil'); r.g('merge', '-q', '--no-edit', 'origin/main');
  ficheDeLot(r, coder(r, 3), { base: r.g('rev-parse', `${debut}~1`) });
  assert.equal(r.erreurs(), '');
  assert.deepEqual(controlerLot({ cwd: r.d }).exemptes, ['docs/lots/LOT-15.json']);
});

test('lot suivant du même fil, commencé après avoir reçu la règle : fiche exigée', () => {
  const r = depot({ marqueur: false });
  r.g('checkout', '-q', '-b', 'fil'); const ancien = coder(r); ficheDeLot(r, ancien);
  r.g('checkout', '-q', 'main'); r.commit(MODELE, '{}\n', 'la règle arrive'); r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  r.g('checkout', '-q', 'fil'); r.g('merge', '-q', '--no-edit', 'origin/main');
  const base = r.g('rev-parse', 'HEAD'); ficheDeLot(r, coder(r, 3), { n: '16', base });
  assert.match(r.erreurs(), /docs\/lancements\/LOT-16\.json/);
  assert.doesNotMatch(r.erreurs(), /docs\/lancements\/LOT-15\.json/);
});

test('deux nouveaux lots poussés ensemble, le second couvre aussi les commits du premier : vert', () => {
  const r = depot(); lancer(r); const relu = coder(r); ficheDeLot(r, relu, { fin: fin() });
  lancer(r, { lot: '16' }, 'docs/lancements/LOT-16.json');
  ficheDeLot(r, r.commit('api/b.js', 'export const b = 1;\n', 'code 16'), { n: '16', fin: fin() });
  assert.equal(r.erreurs(), '');
});

test('fiche de lancement seule : ce n’est pas du code', () => {
  const r = depot(); lancer(r);
  assert.equal(controlerLot({ cwd: r.d }).commitsCode, 0);
  assert.equal(r.erreurs(), '');
});

test('le modèle du dépôt existe, porte tous les champs, et recopié tel quel il est refusé', () => {
  const m = JSON.parse(readFileSync(new URL(`../${MODELE}`, import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(m.lancement.controles), Object.keys(lancement().controles));
  const r = depot(); r.commit(LANCEMENT, JSON.stringify(m.lancement)); ficheDeLot(r, coder(r), { fin: m.fin });
  for (const champ of ['demande', 'existant', 'preuve_de_fin', ...Object.keys(m.lancement.controles), 'cas_reels', ...Object.keys(PANNES), 'avis_avant_code', 'tests', 'controle_en_ligne']) assert.match(r.erreurs(), new RegExp(champ));
});

// ——— Relecture 1 (22/12) : cas trouvés par le relecteur
const arriveeRegle = (r) => { r.g('checkout', '-q', 'main'); r.commit(MODELE, '{}\n', 'la règle arrive'); r.g('update-ref', 'refs/remotes/origin/main', 'HEAD'); r.g('checkout', '-q', 'fil'); r.g('merge', '-q', '--no-edit', 'origin/main'); };

test('G1 : fiche qui ne couvre aucun code (documents seuls, ou vieille fiche retouchée) : jamais bloquée', () => {
  const r = depot({ marqueur: false }); r.g('checkout', '-q', '-b', 'fil');
  ficheDeLot(r, r.commit('docs/note.md', 'texte\n'), { n: '14' });
  const base = r.g('rev-parse', 'HEAD'); ficheDeLot(r, coder(r), { base });
  arriveeRegle(r);
  assert.equal(r.erreurs(), '');
  const r2 = depot(); const base2 = r2.g('rev-parse', 'HEAD'); const vieux = r2.commit('api/v.js', '1;\n'); ficheDeLot(r2, vieux, { n: '9', base: base2 }); r2.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  ficheDeLot(r2, vieux, { n: '9', base: base2, objet: 'retouche' }); lancer(r2); ficheDeLot(r2, coder(r2), { fin: fin() });
  assert.equal(r2.erreurs(), '');
});

test('M1 : supprimer le modèle puis le remettre n’exempte pas un nouveau lot', () => {
  const r = depot(); r.g('rm', '-q', MODELE); r.g('commit', '-q', '-m', 'ménage'); const relu = coder(r);
  r.commit(MODELE, '{}\n'); ficheDeLot(r, r.g('rev-parse', 'HEAD')); assert.ok(relu);
  assert.match(r.erreurs(), /fiche de lancement absente/);
});

test('M2 : nouveau lot qui fusionne un vieux fil déjà relu : le vieux est exempté, pas le nouveau', () => {
  const r = depot({ marqueur: false }); r.g('checkout', '-q', '-b', 'vieux'); ficheDeLot(r, coder(r)); r.g('checkout', '-q', '-b', 'fil', 'main');
  arriveeRegle(r); r.g('merge', '-q', '--no-edit', 'vieux');
  ficheDeLot(r, r.commit('api/b.js', 'export const b = 1;\n', 'code neuf'), { n: '16' });
  assert.match(r.erreurs(), /LOT-16\.json : fiche de lancement absente/);
  assert.deepEqual(controlerLot({ cwd: r.d }).exemptes, ['docs/lots/LOT-15.json']);
});

test('F1 : points et demandes nuls : rouge sans plantage', () => {
  const r = depot(); lancer(r, { demande: [null, ''] }); ficheDeLot(r, coder(r), { fin: fin({ points: [null] }) });
  assert.match(r.erreurs(), /demande/);
});

test('F2 : nom d’un lot déjà en ligne réutilisé avec son ancienne fiche de lancement : rouge', () => {
  const r = depot(); lancer(r); ficheDeLot(r, coder(r), { fin: fin() }); r.g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  ficheDeLot(r, coder(r, 3), { fin: fin() });
  assert.match(r.erreurs(), /déjà en ligne/);
});

// ——— Relecture 2 (22/12)
test('vieux lot avec une seconde fiche plus large (« -bis ») : toujours exempté', () => {
  const r = depot({ marqueur: false }); const base = r.g('rev-parse', 'HEAD'); r.g('checkout', '-q', '-b', 'fil');
  ficheDeLot(r, coder(r), { base }); arriveeRegle(r); ficheDeLot(r, coder(r, 3), { n: '15-bis', base });
  assert.equal(r.erreurs(), '');
});

test('nouveau lot qui fusionne un vieux fil avec conflit : pas exempté', () => {
  const r = depot({ marqueur: false }); r.g('checkout', '-q', '-b', 'vieux'); ficheDeLot(r, coder(r)); r.g('checkout', '-q', '-b', 'fil', 'main');
  arriveeRegle(r); coder(r, 5);
  try { r.g('merge', '-q', '--no-edit', 'vieux'); } catch { /* conflit attendu */ }
  r.ecrire('api/a.js', 'export const a = 6;\n'); r.g('add', '-A'); r.g('commit', '-q', '--no-edit');
  ficheDeLot(r, r.g('rev-parse', 'HEAD'), { n: '16' });
  assert.match(r.erreurs(), /LOT-16\.json : fiche de lancement absente/);
});

// ——— Lot lancement-24b (22/12, demande de Franck : corriger la cause) : cas réels, pannes, avis avant le code
test('24b : listes absentes, creuses ou sans piège, avis absent : rouge, champ nommé', () => {
  for (const [champs, attendu] of [
    [{ cas_reels: undefined }, /cas_reels/], [{ cas_reels: [CAS[1]] }, /cas_reels/], [{ cas_reels: [CAS[0], { ...CAS[1], piege: false }] }, /piège/], [{ cas_reels: [CAS[0], { ...CAS[1], attendu: '' }] }, /cas_reels/],
    [{ cas_reels: [CAS[0], { ...CAS[1], cas: CAS[0].cas }] }, /double/], [{ cas_reels: [null, null] }, /cas_reels/],
    [{ pannes: undefined }, /reponse_illisible/], [{ pannes: { ...PANNES, service_sature: 'ok' } }, /service_sature/], [{ pannes: { ...PANNES, donnee_absente: 'sans objet : non' } }, /donnee_absente/],
    [{ avis_avant_code: undefined }, /avis_avant_code/], [{ avis_avant_code: { ...AVIS, verdict: 'non' } }, /avis_avant_code/], [{ avis_avant_code: { ...AVIS, avis: 'ok' } }, /avis_avant_code/], [{ avis_avant_code: { ...AVIS, relecteur: ' Fil A ' } }, /avis_avant_code/],
  ]) {
    assert.match(defautsLancement(lancement(champs), 'fil A').join('\n'), attendu, JSON.stringify(champs));
  }
});

test('24b : à la fin, chaque cas et chaque panne a sa preuve ; cas non vérifié seulement avec sa raison', () => {
  const c = fin().cas;
  for (const [f, attendu] of [
    [fin({ cas: undefined }), /Une ligne vide au milieu/], [fin({ cas: c.slice(0, 1) }), /Une ligne vide au milieu/], [fin({ cas: [...c, { cas: 'Un cas jamais annoncé', fait: true, preuve: 'preuve assez longue ici' }] }), /Un cas jamais annoncé/],
    [fin({ cas: [c[0], { ...c[1], preuve: '' }] }), /Une ligne vide au milieu/], [fin({ cas: [c[0], { cas: c[1].cas, fait: false }] }), /raison/], [fin({ pannes: null }), /service_sature/], [fin({ pannes: { ...fin().pannes, service_sature: 'ok' } }), /service_sature/],
  ]) {
    assert.match(defautsFin(f, lancement()).join('\n'), attendu, JSON.stringify(f));
  }
  const r = depot(); lancer(r); ficheDeLot(r, coder(r), { fin: fin({ cas: [c[0], { cas: c[1].cas, fait: false, raison: 'relevé jamais reçu, reporté au lot 16' }] }) });
  assert.equal(r.erreurs(), '');
});

test('24b : avis du relecteur ajouté après le premier code : rouge', () => {
  const r = depot(); lancer(r, { avis_avant_code: undefined }); const relu = coder(r); lancer(r); ficheDeLot(r, relu, { fin: fin() });
  assert.match(r.erreurs(), /avant le premier code/);
});

test('relecture 3 : nouveau lot dont la plage contient la fusion de main avec conflit : pas exempté', () => {
  const r = depot({ marqueur: false }); r.g('checkout', '-q', '-b', 'fil'); ficheDeLot(r, coder(r)); const base = r.g('rev-parse', 'HEAD');
  r.g('checkout', '-q', 'main'); r.ecrire(MODELE, '{}\n'); coder(r, 5); r.g('update-ref', 'refs/remotes/origin/main', 'HEAD'); r.g('checkout', '-q', 'fil');
  try { r.g('merge', '-q', '--no-edit', 'origin/main'); } catch { /* conflit attendu */ }
  r.ecrire('api/a.js', 'export const a = 6;\n'); r.g('add', '-A'); r.g('commit', '-q', '--no-edit');
  ficheDeLot(r, r.commit('api/b.js', 'export const b = 1;\n', 'code neuf'), { n: '16', base });
  assert.match(r.erreurs(), /LOT-16\.json : fiche de lancement absente/);
});

test('fiche de lancement et fin branchées dans la recette : un défaut de chacune sort en erreur, relecteur comparé à l’auteur du lot', () => {
  const r = depot(); lancer(r, { existant: 'ok', avis_avant_code: { ...AVIS, relecteur: 'fil A' } }); ficheDeLot(r, coder(r), { fin: fin({ tests: '' }) });
  for (const m of [/« existant »/, /avis_avant_code/, /fin : « tests »/]) assert.match(r.erreurs(), m);
  assert.deepEqual(defautsLancement(lancement(), 'fil A'), []); assert.deepEqual(defautsFin(fin(), lancement()), []);
});

// ——— Relecture du lot 24b (22/12)
test('vraie fiche du dépôt : acceptée telle quelle (« attendu » court, « à remplir » au milieu d’une phrase)', () => {
  const l = JSON.parse(readFileSync(new URL('../docs/lancements/LOT-lancement-24b.json', import.meta.url), 'utf8'));
  assert.deepEqual(defautsLancement(l, 'un autre auteur'), []);
});

test('le refus nomme le cas fautif et dit pourquoi', () => {
  assert.match(defautsLancement(lancement({ cas_reels: [CAS[0], { ...CAS[1], attendu: '' }] }), 'A').join('\n'), /cas 2 : « attendu » vide/);
  assert.match(defautsLancement(lancement({ cas_reels: [CAS[0], { ...CAS[1], cas: 'court' }] }), 'A').join('\n'), /cas 2 : « cas » trop court/);
});

test('panne pas vérifiée : acceptée seulement avec sa raison', () => {
  const p = (x) => defautsFin(fin({ pannes: { ...fin().pannes, service_sature: x } }), lancement()).join('\n');
  assert.equal(p({ fait: false, raison: 'service de test fermé, reporté au lot 16' }), '');
  assert.match(p({ fait: false }), /service_sature/); assert.match(p({ fait: true }), /service_sature/);
});

test('« sans objet » creux sous toutes ses formes : refusé ; avec une vraie raison : accepté', () => {
  const p = (t) => defautsLancement(lancement({ pannes: { ...PANNES, donnee_absente: t } }), 'A').length;
  for (const t of ['Sans  objet : non applicable', 'sans\u00a0objet : non', 'sans objet — non applicable', 'sans-objet : non rien', '« sans objet » : non']) assert.equal(p(t), 1, t);
  assert.equal(p('sans objet — ce lot ne lit aucune donnée'), 0);
});

test('fiche de lot nulle, relecteur d’un mauvais type, doublon à la casse près : refusés sans plantage', () => {
  const r = depot(); coder(r); r.commit('docs/lots/LOT-15.json', 'null');
  assert.match(r.erreurs(), /LOT-15\.json : JSON illisible/);
  for (const relecteur of [5, { a: 1 }, { toString: 1, valueOf: 1 }]) assert.match(defautsLancement(lancement({ avis_avant_code: { ...AVIS, relecteur } }), 'A').join('\n'), /avis_avant_code/);
  assert.match(defautsLancement(lancement({ cas_reels: [CAS[0], { ...CAS[1], cas: CAS[0].cas.toUpperCase() }] }), 'A').join('\n'), /double/);
});

test('--fiche : la fiche se contrôle avant le code', () => {
  const lancerCmd = (f) => { try { return { code: 0, t: execFileSync('node', ['scripts/controle-lot.mjs', '--fiche', f], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }) }; } catch (e) { return { code: e.status, t: e.stdout }; } };
  assert.equal(lancerCmd('docs/lancements/LOT-lancement-24b.json').code, 0);
  const m = lancerCmd(MODELE); assert.equal(m.code, 1); assert.match(m.t, /« demande »/);
  assert.equal(lancerCmd('docs/lancements/LOT-inconnu.json').code, 1);
});
