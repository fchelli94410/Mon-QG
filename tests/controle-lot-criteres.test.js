// Lot criteres-1 (22/12/2026, Franck : « fait ton outils ») : les critères des trois rôles qu'un programme peut juger bloquent la recette.
// C1 texte officiel, C2 première année, C3 avis d'un expert-comptable, 51 test présent dans le lot, 65 test retiré.
// Nouveaux lots seulement : un lot commencé avant l'arrivée de docs/lancements/CRITERES.json n'est pas concerné.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { controlerLot, sourceOfficielle, estCalculComptable, compterTests, defautsRegles, groupesCriteres } from '../scripts/controle-lot.mjs';
import { decisionsCompta } from '../scripts/tableau-pro.mjs';

const CRITERES = 'docs/lancements/CRITERES.json', JOURNAL = 'config/decisions-compta.json';
const lireDepot = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const REGLE = { id: 'tva-services', date: '2026-12-22', choix: 'TVA des services due à l’encaissement', source: 'CGI art. 269-2-c', date_texte: '2022-01-01', passage: 'lors de l’encaissement des acomptes, du prix ou de la rémunération', premiere_annee: 2025, verdict: 'pro', relecteur: 'agent aaaaaaaaaaaaa1111', auteur: 'fil A', rapport: 'docs/lots/LOT-tva-expert.md' };
const RAPPORT = `Verdict : pro\nChoix tva-services : pro (expert-comptable, agent aaaaaaaaaaaaa1111)\n${REGLE.choix}\n${REGLE.source}\n${REGLE.passage}\nPremière année : 2025\n`;
const juger = ({ fiche = {}, regle = {}, rapport = RAPPORT, touchees = [], calcul = true, choix = null } = {}) => defautsRegles({
  fiche: { auteur: 'fil A', relecteur: 'agents abbbbbbbbbbbb2222 et accccccccccc3333', regles_comptables: ['tva-services'], ...fiche },
  choix: choix || [{ ...REGLE, ...regle }], lire: (f) => (f === REGLE.rapport ? rapport : null), calcul, touchees,
}).join('\n');

test('source officielle : un article ou un BOI complet, pas un titre seul', () => {
  for (const s of ['CGI art. 269-2-c', 'PCG art. 112-2', 'C. com. R123-174', 'CGCT art. L2333-29', 'LPF art. L169, L190, R*196-1', 'Code de la sécurité sociale art. L611-1', 'BOI-BIC-BASE-20-10 § 140', 'Code de commerce L123-22', 'article 39 du CGI', 'art. 269-2-c du CGI', 'articles L. 123-12 à L. 123-14 du code de commerce', 'loi n° 2008-776 du 4 août 2008 art. 7', 'décret n° 83-1020 article 3', 'BOI-BAREME-000001', 'CGI 39', 'Article 39 du CGI', 'CGI, Art. 39', 'CGI art.\u00a039', 'BOI-LETTRE-000242', 'loi n° 89-462 article 22']) assert.equal(sourceOfficielle(s), true, s);
  for (const s of ['', null, 'PCG 2025', 'BOFiP', 'BOI-BIC', 'comme le cabinet', 'règlement ANC 2014-03', 'site impots.gouv.fr', 'le code du fichier art. 12', 'code postal L75', 'PCG version A 2025', 'CGI ; art. 39 du contrat']) assert.equal(sourceOfficielle(s), false, String(s));
});

test('le tableau « travail pro » juge les sources comme la recette', () => {
  const sources = ['CGI art. 269-2-c', 'C. com. R123-174', 'PCG 2025', 'BOFiP', 'BOI-BIC-BASE-20-10', ''];
  const r = decisionsCompta({ choix: sources.map((source, i) => ({ id: String(i), source })) }, () => '');
  assert.deepEqual(r.sansSource, sources.map((s, i) => (sourceOfficielle(s) ? null : String(i))).filter(Boolean));
});

test('chemins : calcul comptable oui ; transport, lecteurs, écrans et agenda non', () => {
  for (const f of ['compta/faits/journal.js', 'compta/preuves/liasse.js', 'api/_compta_journal.js', 'api/_lmnp_calculs.js', 'api/_societe_commun.js', 'api/_registre39c.js', 'api/_fec.js', 'api/_soc1.js', 'api/_soc1_2025.js', 'config/soc1.json', 'config/fiscalite.json', 'config/journal-entites.json', JOURNAL, 'robots/pointage_regles.mjs', 'compta/ecarts-acceptes.json']) assert.equal(estCalculComptable(f, ['soc1']), true, f);
  for (const f of ['api/_compta_mails.js', 'api/_compta_acces.js', 'api/_compta_cache_robot.js', 'config/lecteurs.json', 'public/compta.js', 'api/_coeur/base.js', 'docs/PLAN-RECONSTRUCTION.md', 'tests/fec.test.js', 'compta/preuves/ocr2.py', 'config/calendrier.json', 'api/_soc12.js', 'api/_compta_mails.js']) assert.equal(estCalculComptable(f, ['soc1']), false, f);
});

test('chaque fichier de calcul nommé dans la liste existe (un renommage ne passe pas inaperçu)', () => {
  const suivis = execFileSync('git', ['ls-files', 'api', 'config', 'compta', 'robots'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).split('\n');
  assert.ok(suivis.filter((f) => estCalculComptable(f)).length > 100);
  for (const f of ['api/_foncier.js', 'api/_dri3916.js', 'api/_regime.js', 'api/_simulations.js', 'api/_cloture.js', 'robots/virements_internes.mjs', 'config/liasse_is.json']) assert.ok(suivis.includes(f) && estCalculComptable(f), f);
});

test('règle comptable complète : acceptée ; lot hors calcul : rien demandé', () => {
  assert.equal(juger(), '');
  assert.equal(juger({ calcul: false, fiche: { regles_comptables: undefined } }), '');
});

test('calcul touché sans règle changée : une ligne « aucune : raison » suffit, rien d’écrit est refusé', () => {
  assert.equal(juger({ fiche: { regles_comptables: 'aucune : relance d’une lecture coupée' } }), '');
  for (const x of [undefined, '', [], 'aucune', 'aucune : ok', 'non']) assert.match(juger({ fiche: { regles_comptables: x } }), /regles_comptables/, JSON.stringify(x));
});

test('texte officiel, date, passage, année, avis : chaque manque est nommé', () => {
  for (const [champ, v, dit] of [['source', 'PCG 2025', /source/], ['date_texte', '', /date_texte/], ['date_texte', '9999-99-99', /date_texte/], ['date_texte', '2025-02-30', /date_texte/], ['auteur', '', /auteur/], ['passage', 'court', /passage/], ['premiere_annee', '', /premiere_annee/], ['premiere_annee', 'bientôt', /premiere_annee/], ['verdict', '', /verdict/], ['relecteur', '', /relecteur/], ['rapport', 'docs/lots/autre.md', /rapport/]]) assert.match(juger({ regle: { [champ]: v } }), dit, `${champ} = ${v}`);
  assert.match(juger({ fiche: { regles_comptables: ['inconnue'] } }), /inconnue.*absente/);
});

test('l’expert-comptable n’est ni l’auteur ni le relecteur du code', () => {
  assert.match(juger({ fiche: { relecteur: 'agents aaaaaaaaaaaaa1111 et accccccccccc3333' } }), /relecteur du code/);
  assert.match(juger({ fiche: { relecteur: ' AGENT  aaaaaaaaaaaaa1111' } }), /relecteur du code/);
  assert.match(juger({ fiche: { auteur: 'agent aaaaaaaaaaaaa1111' } }), /auteur/);
  assert.match(juger({ fiche: { relecteur: 'agent AAAAAAAAAAAAA1111 bis' } }), /relecteur du code/);
  assert.match(juger({ regle: { relecteur: 'fil A, expert-comptable' } }), /est l’auteur/);
  for (const nom of ['agent indépendant', 'agent expert-comptable', 'relecteur expert-comptable', 'expert-comptable senior', 'sous-agent', 'un autre agent', 'agent expert-comptable indépendant', 'expert-comptable du projet', 'agent expert fiscal', 'agent n°2']) assert.match(juger({ regle: { relecteur: nom }, rapport: RAPPORT.replaceAll('agent aaaaaaaaaaaaa1111', nom) }), /nom précis/, nom);
});

test('règle changée après l’avis : refusée, le rapport doit recopier la règle actuelle', () => {
  for (const r of [{ choix: 'TVA des services due à la facture' }, { source: 'CGI art. 269-2-d' }, { passage: 'un autre passage cité mot pour mot' }, { premiere_annee: 2026 }]) assert.match(juger({ regle: r }), /ne recopie pas/, JSON.stringify(r));
  assert.match(juger({ rapport: RAPPORT.replace('Verdict : pro', 'Verdict : non') }), /rapport/);
  assert.equal(juger({ rapport: RAPPORT.replace(/ /g, '  ') .replace('Verdict  :  pro', 'Verdict : pro').replace(/^Choix.*$/m, 'Choix tva-services : pro (expert-comptable, agent aaaaaaaaaaaaa1111)') }), '', 'espaces en plus sans effet');
});

test('règle ajoutée ou changée dans le journal : citée, ou mise en attente avec sa raison', () => {
  const choix = [REGLE, { id: 'part-prive', choix: 'clé de répartition' }];
  assert.match(juger({ choix, touchees: ['part-prive'] }), /part-prive/);
  assert.equal(juger({ choix, touchees: ['part-prive'], fiche: { regles_en_attente: [{ id: 'part-prive', raison: 'texte officiel pas encore trouvé' }] } }), '');
  assert.match(juger({ choix, touchees: ['part-prive'], fiche: { regles_en_attente: [{ id: 'part-prive', raison: '' }] } }), /raison/);
  assert.match(juger({ fiche: { regles_en_attente: [{ id: 'tva-services', raison: 'texte officiel pas encore trouvé' }] } }), /tva-services.*appliquée et en attente/);
  assert.match(juger({ choix: null, fiche: { regles_comptables: 'aucune : relance d’une lecture coupée' }, touchees: ['tva-services'] }), /tva-services/, 'une règle changée ne se cache pas derrière « aucune »');
});

test('journal des règles illisible : refusé, jamais accepté en silence', () => {
  const d = defautsRegles({ fiche: { regles_comptables: 'aucune : relance d’une lecture coupée' }, choix: null, lire: () => null, calcul: true, touchees: [] }).join('\n');
  assert.match(d, /decisions-compta\.json illisible/);
  for (const choix of [[null, REGLE], [REGLE, { choix: 'sans identifiant' }], [REGLE, { ...REGLE, choix: 'ancienne version' }]]) assert.match(juger({ choix }), /decisions-compta\.json illisible/);
});

test('compter les tests : sous-tests compris, commentaires et .test() des expressions exclus', () => {
  assert.deepEqual(compterTests("test('a', () => {});\n  await t.test('b', f);\n// test('c')\nif (/x/.test(s)) {}\n"), { tests: 2, sautes: 0 });
  assert.deepEqual(compterTests("test('a', { skip: true }, f);\ntest.only('b', f);\ntest.skip('c', f);\n"), { tests: 3, sautes: 3 });
  assert.deepEqual(compterTests(''), { tests: 0, sautes: 0 });
  assert.deepEqual(compterTests("const testD = testDonnees('x/');\ntestD('a', f);\nit('b', f);\n/* test('c', f);\n*/\n"), { tests: 2, sautes: 0 }, 'tests sur vrais papiers comptés, bloc mis en commentaire exclu');
  assert.deepEqual(compterTests("test('a', { skip: !chromium && 'absent' }, f);\nconst x = { todo: 3 };\n"), { tests: 1, sautes: 0 }, 'saut sous condition et simple donnée : pas des tests sautés');
});

test('chaque fichier de tests du dépôt a au moins un test compté (sinon un retrait ne se verrait pas)', () => {
  const l = execFileSync('git', ['ls-files', 'tests'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.test.js'));
  assert.ok(l.length > 100);
  assert.deepEqual(l.filter((f) => !compterTests(lireDepot(f)).tests), []);
});

test('liste des critères : 113, chacun dans un seul groupe, aucun « relecteur » affiché comme contrôlé', () => {
  const j = JSON.parse(lireDepot(CRITERES));
  assert.equal(j.criteres.length, 113);
  assert.equal(new Set(j.criteres.map((c) => c.id)).size, 113);
  const g = groupesCriteres(lireDepot(CRITERES));
  const ligne = (x) => g.find((y) => x.test(y)) || '';
  assert.match(ligne(/^Critères contrôlés à cette étape/), /\(16\) : .*C1, C2, C3/);
  assert.match(ligne(/npm test/), /\(5\) : 54, 55, 64, 69, 73$/);
  assert.match(ligne(/PAS contrôlés ici/), /\(25\).*comptes/);
  assert.match(ligne(/pas encore codés/), /PAS contrôlés \(5\)/);
  assert.match(ligne(/PAS contrôlés par un programme/), /\(62\).*relecteur/);
  assert.match(ligne(/limite C1 /), /au relecteur.*public\//);
  assert.match(ligne(/limite .*65/), /affaibli/);
  assert.deepEqual(groupesCriteres('{cassé'), ['Liste des critères illisible (docs/lancements/CRITERES.json) : aucun contrôle coupé, affichage seul.']);
});

// ——— branchement dans la recette, sur de vrais dépôts git jetables
const DEUX = "test('a', f);\ntest('b', f);\n";
function depot({ marqueur = true } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'criteres-'));
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  const ecrire = (f, c) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), c); };
  const commit = (fs, m = 'x') => { for (const [f, c] of Object.entries(fs)) { if (c === null) rmSync(join(d, f)); else ecrire(f, c); } g('add', '-A'); g('commit', '-q', '-m', m); return g('rev-parse', 'HEAD'); };
  commit({ 'api/a.js': '1\n', 'compta/faits/journal.js': '1\n', 'tests/a.test.js': DEUX, [JOURNAL]: '{"choix":[]}\n', 'docs/lancements/MODELE.json': '{}\n', ...(marqueur ? { [CRITERES]: '{"criteres":[]}\n' } : {}) });
  g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const ok = { ok: true, preuve: 'branches comparées une par une' }, cas = ['Un total simple de deux lignes', 'Une ligne vide au milieu du relevé'], dem = 'La case du total est juste';
  const pannes = { reponse_illisible: 'réponse coupée : refusée et notée', service_sature: 'trois essais puis « en panne »', donnee_absente: 'sans objet : aucune donnée n’est lue' };
  const lancer = () => commit({ 'docs/lancements/LOT-1.json': JSON.stringify({ lot: '1', demande: [dem], existant: 'fonction total() déjà là', preuve_de_fin: 'le test du total est vert', cas_reels: cas.map((c, i) => ({ cas: c, attendu: 'juste', piege: i === 1 })), pannes, avis_avant_code: { relecteur: 'agent B', verdict: 'pro', avis: 'cas et pannes complets, rien à ajouter' }, controles: { etapes_avant: ok, fichiers_libres: ok, donnees_acces: ok, risques: ok, retour_arriere: ok } }) });
  const finir = (relu, { base = g('rev-parse', 'origin/main'), ...champs } = {}) => {
    const rapport = 'docs/lots/LOT-1-relecture.md', t = `Verdict : pro\n${base}..${relu}\n${'Détail des contrôles faits. '.repeat(10)}\n`;
    commit({ [rapport]: t, 'docs/lots/LOT-1.json': JSON.stringify({ lot: '1', auteur: 'fil A', relecteur: 'agent R', verdict: 'pro', graves: 0, base, relu, rapport, rapport_sha256: createHash('sha256').update(t).digest('hex'), fin: { points: [{ demande: dem, fait: true, preuve: 'tests/a.test.js au vert' }], cas: cas.map((c) => ({ cas: c, fait: true, preuve: 'tests/a.test.js au vert' })), pannes, tests: 'npm test : 0 échec', retour_arriere: 'git revert du commit', controle_en_ligne: 'ouvrir la page et relire' }, ...champs }) });
    return controlerLot({ cwd: d }).erreurs.join('\n');
  };
  return { d, g, commit, lancer, finir };
}
const AUCUNE = { regles_comptables: 'aucune : relance d’une lecture coupée' };

test('recette : calcul comptable changé sans texte officiel ni « aucune » = refusé ; avec la raison = accepté', () => {
  const r = depot(); r.lancer();
  const c = r.commit({ 'compta/faits/journal.js': '2\n', 'tests/a.test.js': `${DEUX}test('c', f);\n` });
  assert.match(r.finir(c), /regles_comptables/);
  assert.equal(r.finir(c, AUCUNE), '');
});

test('recette : règle ajoutée au journal sans être citée = refusée', () => {
  const r = depot(); r.lancer();
  const c = r.commit({ [JOURNAL]: '{"choix":[{"id":"nouvelle","choix":"x"}]}\n', 'tests/a.test.js': `${DEUX}test('c', f);\n` });
  assert.match(r.finir(c, AUCUNE), /nouvelle/);
});

test('recette : lot sans aucun test, test retiré, test sauté = refusés sans raison, acceptés avec', () => {
  const r = depot(); r.lancer();
  let c = r.commit({ 'api/a.js': '2\n' });
  assert.match(r.finir(c), /sans_test/);
  assert.equal(r.finir(c, { sans_test: 'texte affiché seulement, déjà couvert' }), '');
  c = r.commit({ 'tests/a.test.js': "test('a', { skip: true }, f);\n" });
  assert.match(r.finir(c), /tests\/a\.test\.js.*tests_retires/);
  assert.equal(r.finir(c, { tests_retires: 'a.test.js : règle abandonnée le 22/12', sans_test: 'règle abandonnée, rien à tester' }), '');
});

test('recette : tests ajoutés puis retirés dans le même lot, ou renommés à nombre égal = rien à écrire', () => {
  const r = depot(); r.lancer();
  r.commit({ 'api/a.js': '2\n', 'tests/a.test.js': `${DEUX}test('c', f);\ntest('d', f);\n` });
  const c = r.commit({ 'tests/a.test.js': "test('a2', f);\ntest('b', f);\n" });
  assert.equal(r.finir(c), '');
});

test('recette : tests retirés sur main par un autre fil et reçus par fusion = pas comptés ici ; retirés en réglant un conflit = comptés', () => {
  const r = depot(); r.lancer();
  r.commit({ 'api/a.js': '2\n', 'tests/b.test.js': "test('x', f);\n" });
  const mien = r.g('rev-parse', 'HEAD');
  r.g('checkout', '-q', '-b', 'autre', 'origin/main');
  const main = r.commit({ 'tests/a.test.js': "test('a', f);\n" });
  r.g('checkout', '-q', 'main'); r.g('merge', '-q', '--no-edit', 'autre');
  const base = r.g('rev-parse', 'origin/main');
  r.g('update-ref', 'refs/remotes/origin/main', main);
  assert.equal(r.finir(mien, { base }), '');
  const q = depot(); q.lancer();
  q.commit({ 'api/a.js': '2\n', 'tests/a.test.js': `test('a', f);\ntest('b1', f);\ntest('c', f);\n` });
  q.g('checkout', '-q', '-b', 'autre', 'origin/main');
  const m2 = q.commit({ 'tests/a.test.js': "test('a', f);\ntest('b2', f);\n" });
  q.g('checkout', '-q', 'main');
  assert.throws(() => q.g('merge', '-q', '--no-edit', 'autre'));
  const c = q.commit({ 'tests/a.test.js': '' }, 'conflit réglé');
  const b2 = q.g('rev-parse', 'origin/main');
  q.g('update-ref', 'refs/remotes/origin/main', m2);
  assert.match(q.finir(c, { base: b2 }), /tests\/a\.test\.js/);
});

test('recette : règle de main perdue ou remise à l’ancienne version en réglant un conflit = refusée', () => {
  const regle = (v) => `{"choix":[{"id":"tva","choix":"${v}"}]}\n`;
  for (const [avant, enLigne, lot, garde] of [['{"choix":[]}\n', regle('v1'), '{"choix":[ ]}\n', '{"choix":[ ]}\n'], [regle('v1'), regle('v2'), regle('v3'), regle('v1')]]) {
    const r = depot();
    r.g('update-ref', 'refs/remotes/origin/main', r.commit({ [JOURNAL]: avant, 'compta/faits/journal.js': '0\n' }));
    r.lancer();
    const base = r.g('rev-parse', 'origin/main');
    r.commit({ [JOURNAL]: lot, 'tests/a.test.js': `${DEUX}test('c', f);\n` });
    r.g('checkout', '-q', '-b', 'autre', base);
    const main = r.commit({ [JOURNAL]: enLigne });
    r.g('checkout', '-q', 'main');
    assert.throws(() => r.g('merge', '-q', '--no-edit', 'autre'));
    const c = r.commit({ [JOURNAL]: garde }, 'conflit réglé');
    r.g('update-ref', 'refs/remotes/origin/main', main);
    assert.match(r.finir(c, { base, ...AUCUNE }), /règle « tva »/);
  }
});

test('recette : fichier de tests supprimé = refusé, même sans test compté dedans ; le nom d’un autre fichier ne suffit pas', () => {
  const r = depot(); r.lancer();
  r.g('update-ref', 'refs/remotes/origin/main', r.commit({ 'tests/verif.mjs': 'ok(1);\n' }));
  const base = r.g('rev-parse', 'origin/main');
  const c = r.commit({ 'api/a.js': '2\n', 'tests/verif.mjs': null, 'tests/a.test.js': `${DEUX}test('c', f);\n` });
  assert.match(r.finir(c, { base }), /verif\.mjs : fichier de tests retiré/);
  assert.match(r.finir(c, { base, tests_retires: 'autre-verif.mjs : remplacé par a.test.js' }), /verif\.mjs/);
  assert.equal(r.finir(c, { base, tests_retires: 'tests/verif.mjs : remplacé par a.test.js' }), '');
});

test('recette : société lue dans config/gestion.json ; règle ajoutée puis retirée dans le lot = rien à citer', () => {
  const r = depot(); r.lancer();
  r.commit({ 'config/gestion.json': '{"societes":{"soc1":{}}}\n', 'api/_soc1.js': '1\n', [JOURNAL]: '{"choix":[{"id":"essai"}]}\n' });
  const c = r.commit({ [JOURNAL]: '{"choix":[]}\n', 'tests/a.test.js': `${DEUX}test('c', f);\n` });
  assert.equal(r.finir(c, AUCUNE), '');
  const q = depot(); q.lancer();
  const c2 = q.commit({ 'config/gestion.json': '{"societes":{"soc1":{}}}\n', 'api/_soc1.js': '1\n', 'tests/a.test.js': `${DEUX}test('c', f);\n` });
  assert.match(q.finir(c2), /regles_comptables/);
});

test('recette : lot commencé avant l’arrivée des critères = exempté', () => {
  const r = depot({ marqueur: false }); r.lancer();
  const c = r.commit({ 'compta/faits/journal.js': '2\n' });
  assert.equal(r.finir(c), '');
});

test('recette : effacer la liste des critères dans le lot ne coupe aucun contrôle', () => {
  const r = depot(); r.lancer();
  const c = r.commit({ [CRITERES]: null, 'compta/faits/journal.js': '2\n' });
  assert.match(r.finir(c), /regles_comptables[\s\S]*sans_test|sans_test[\s\S]*regles_comptables/);
});
