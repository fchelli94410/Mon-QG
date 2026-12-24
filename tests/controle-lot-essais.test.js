// Lot essais-avant (23/12/2026, consignes 12 et 24) : chaque cas réel est essayé AVANT la relecture, et deux refus du relecteur
// arrêtent le lot (repartir du besoin). Fiche : docs/lancements/LOT-essais-avant.json. Vrais dépôts git jetables, contenus inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { controlerLot } from '../scripts/controle-lot.mjs';

const REGLE = 'docs/lancements/LOT-essais-avant.json';
const CAS = [{ cas: 'Un total simple de deux lignes', attendu: 'la somme juste', piege: false }, { cas: 'Une ligne vide au milieu du relevé', attendu: 'ligne ignorée et comptée', piege: true }];
const controle = { ok: true, preuve: 'branches comparées une par une avec git' };
const SANS = 'sans objet : aucune donnée n’est lue ici';
const LANCEMENT = {
  demande: ['La case du total est juste'], existant: 'fonction total() déjà dans api/a.js', preuve_de_fin: 'le test du total passe au vert', cas_reels: CAS,
  pannes: { reponse_illisible: SANS, service_sature: SANS, donnee_absente: SANS }, avis_avant_code: { relecteur: 'agent B', verdict: 'pro', avis: 'cas et pannes complets, rien à ajouter' },
  controles: { etapes_avant: controle, fichiers_libres: controle, donnees_acces: controle, risques: controle, retour_arriere: controle },
};
const finCas = CAS.map((c) => ({ cas: c.cas, fait: true, preuve: 'tests/total.test.js, cas joué' }));
const FIN = {
  points: [{ demande: LANCEMENT.demande[0], fait: true, preuve: 'tests/total.test.js au vert' }], cas: finCas, pannes: LANCEMENT.pannes,
  tests: 'npm test complet : 0 échec', retour_arriere: 'git revert du commit de code', controle_en_ligne: 'ouvrir la page et relire le total',
};
const RESULTATS = CAS.map((c) => ({ cas: c.cas, conforme: true, resultat: 'essayé à la main : résultat attendu' }));
const REFUS = { raison: 'un cas oublié : ligne vide comptée deux fois' };

function depot({ regle = true } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'essais-'));
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  const ecrire = (f, c) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), typeof c === 'string' ? c : JSON.stringify(c)); };
  const commit = (f, c) => { ecrire(f, c); g('add', '-A'); g('commit', '-q', '-m', f); return g('rev-parse', 'HEAD'); };
  const publier = () => g('update-ref', 'refs/remotes/origin/main', 'main');
  commit('docs/lancements/MODELE.json', '{}');
  if (regle) commit(REGLE, '{}');
  publier();
  const r = {
    g, ecrire, commit, publier, d, tete: () => g('rev-parse', 'HEAD'),
    lancer: (n = '15') => commit(`docs/lancements/LOT-${n}.json`, { lot: n, ...LANCEMENT }),
    coder: (v = 2, f = 'api/a.js') => commit(f, `export const a = ${v};\n`),
    /** @param {any} [champs] */
    essayer: (champs = {}, n = '15') => commit(`docs/essais/LOT-${n}.json`, { lot: n, code: r.tete(), cas: RESULTATS, ...champs }),
    /** @param {any} [champs] */
    finir: ({ n = '15', base = g('rev-parse', 'origin/main'), relu = r.tete(), ...champs } = {}) => {
      const rapport = `docs/lots/LOT-${n}-relecture.md`;
      const texte = `Verdict : pro\nRelecture de ${base}..${relu}.\n${'Détail des contrôles faits sur le code. '.repeat(6)}\n`;
      ecrire(rapport, texte);
      return commit(`docs/lots/LOT-${n}.json`, { lot: n, auteur: 'fil A', relecteur: 'agent R', verdict: 'pro', graves: 0, base, relu, rapport, rapport_sha256: createHash('sha256').update(texte).digest('hex'), sans_test: 'dépôt jetable de l’essai', regles_comptables: 'aucune : dépôt jetable de l’essai', refus: [], fin: FIN, ...champs });
    },
    resultat: () => controlerLot({ cwd: d }),
    erreurs: () => controlerLot({ cwd: d }).erreurs.join('\n'),
  };
  return r;
}
const pret = () => { const r = depot(); r.lancer(); r.coder(); return r; };

// ——— premier refus : cas pas essayés avant la relecture
test('cas essayés après le code et avant la version relue, aucun refus : accepté', () => {
  const r = pret(); r.essayer(); r.finir();
  assert.equal(r.erreurs(), '');
});

test('fichier des essais absent : refusé, le message dit quoi écrire et quand', () => {
  const r = pret(); r.finir();
  assert.match(r.erreurs(), /docs\/essais\/LOT-15\.json.*avant la relecture/);
});

test('essais ajoutés seulement après la relecture : refusé', () => {
  const r = pret(); const relu = r.tete(); r.essayer(); r.finir({ relu });
  assert.match(r.erreurs(), /LOT-15\.json : docs\/essais\/LOT-15\.json absent de la version relue/);
  const r2 = pret(); const relu2 = r2.tete(); r2.ecrire('docs/essais/LOT-15.json', { code: relu2, cas: RESULTATS }); r2.finir({ relu: relu2 });
  assert.match(r2.erreurs(), /absent de la version relue/);
});

test('essais lus à la version relue, pas ceux du disque', () => {
  const r = pret(); r.essayer({ cas: RESULTATS.slice(0, 1) }); const relu = r.tete(); r.ecrire('docs/essais/LOT-15.json', { code: relu, cas: RESULTATS }); r.finir({ relu });
  assert.match(r.erreurs(), /cas pas essayé.*Une ligne vide au milieu/);
});

test('cas manquant, en double, inconnu, sans résultat ou sans « conforme » : refusé, le cas est nommé', () => {
  const [a, b] = RESULTATS;
  for (const [cas, attendu] of [
    [[a], /Une ligne vide au milieu/], [[a, b, b], /Une ligne vide au milieu/], [[a, b, { ...b, cas: 'Un cas jamais annoncé' }], /Un cas jamais annoncé/],
    [[a, { ...b, resultat: 'ok' }], /résultat.*Une ligne vide au milieu/], [[a, { ...b, resultat: undefined }], /résultat.*Une ligne vide au milieu/], [[a, { ...b, conforme: 'oui' }], /conforme.*Une ligne vide au milieu/],
    [undefined, /Un total simple/], [[null, null], /Un total simple/],
  ]) {
    const r = pret(); r.essayer({ cas }); r.finir();
    assert.match(r.erreurs(), /** @type {RegExp} */ (attendu), JSON.stringify(cas));
  }
});

test('code changé après les essais et avant la relecture : essais à refaire ; refaits : accepté', () => {
  const r = pret(); r.essayer(); r.coder(3); r.finir();
  assert.match(r.erreurs(), /essais à refaire/);
  const r2 = pret(); r2.essayer(); r2.coder(3); r2.essayer(); r2.finir({ refus: [REFUS] });
  assert.equal(r2.erreurs(), '');
});

test('version essayée inconnue, d’avant le lot, d’une autre branche ou plus récente que la version relue : refusée', () => {
  for (const code of ['f'.repeat(40), undefined, 'HEAD', null]) {
    const r = pret(); r.essayer({ code }); r.finir();
    assert.match(r.erreurs(), /« code »/, String(code));
  }
  const avant = pret(); avant.essayer({ code: avant.g('rev-parse', 'origin/main') }); avant.finir();
  assert.match(avant.erreurs(), /« code »/);
  const autre = pret(); const la = autre.tete(); autre.g('checkout', '-q', '-b', 'autre'); const ailleurs = autre.coder(9); autre.g('checkout', '-q', 'main'); autre.g('reset', '-q', '--hard', la); autre.essayer({ code: ailleurs }); autre.finir();
  assert.match(autre.erreurs(), /« code »/);
});

test('fichier des essais illisible (JSON cassé, null, liste) : refusé sans plantage', () => {
  for (const t of ['{', 'null', '[]', '5']) {
    const r = pret(); r.commit('docs/essais/LOT-15.json', t); r.finir();
    assert.match(r.erreurs(), /docs\/essais\/LOT-15\.json/, t);
  }
});

test('cas essayé et pas conforme : accepté seulement si la fin dit « pas fait » avec sa raison', () => {
  const cas = [RESULTATS[0], { ...RESULTATS[1], conforme: false, resultat: 'la ligne vide est comptée' }];
  const r = pret(); r.essayer({ cas }); r.finir();
  assert.match(r.erreurs(), /pas conforme.*Une ligne vide au milieu/);
  const r2 = pret(); r2.essayer({ cas }); r2.finir({ fin: { ...FIN, cas: [finCas[0], { cas: CAS[1].cas, fait: false, raison: 'reporté au lot suivant, cas rare' }] } });
  assert.equal(r2.erreurs(), '');
});

// ——— second refus : deux relectures refusées
test('« refus » absent, mal écrit ou sans raison : refusé, le champ est nommé ; un seul refus raconté : accepté', () => {
  for (const refus of [undefined, null, 0, 'aucun', {}, [{}], [{ raison: 'non' }], [null]]) {
    const r = pret(); r.essayer(); r.finir({ refus });
    assert.match(r.erreurs(), /« refus »/, JSON.stringify(refus));
  }
  const r = pret(); r.essayer(); r.finir({ refus: [REFUS] });
  assert.equal(r.erreurs(), '');
});

test('deux refus puis un avis « pro » : refusé, repartir du besoin', () => {
  const r = pret(); r.essayer(); r.finir({ refus: [REFUS, { raison: 'encore un cas oublié, relevé vide' }] });
  assert.match(r.erreurs(), /2 refus.*repartir du besoin.*nouvelle fiche de lancement.*main/);
});

test('repris dans un nouveau lot : accepté depuis main, refusé si l’ancien code reste sur la branche', () => {
  const r = pret(); r.g('checkout', '-q', '-b', 'suite', 'origin/main'); r.lancer('16'); r.coder(4); r.essayer({}, '16'); r.finir({ n: '16' });
  assert.equal(r.erreurs(), '');
  const r2 = pret(); r2.lancer('16'); r2.coder(4); r2.essayer({}, '16'); r2.finir({ n: '16' });
  assert.match(r2.erreurs(), /avant le premier code/);
});

// ——— ce qui ne doit pas être bloqué à tort
test('lot commencé avant cette règle, qui reçoit main puis élargit sa fiche : jamais bloqué, nommé', () => {
  const r = depot({ regle: false }); r.g('checkout', '-q', '-b', 'fil'); const base = r.tete(); r.lancer(); r.coder();
  r.finir({ base, refus: undefined });
  r.g('checkout', '-q', 'main'); r.commit(REGLE, '{}'); r.publier(); r.g('checkout', '-q', 'fil'); r.g('merge', '-q', '--no-edit', 'main');
  assert.equal(r.erreurs(), '');
  r.coder(3); r.finir({ base, refus: undefined });
  assert.equal(r.erreurs(), '');
  assert.deepEqual(r.resultat().sansEssais, ['docs/lots/LOT-15.json']);
});

test('deux nouveaux lots poussés ensemble, le second couvre aussi le premier : accepté, chacun avec ses essais', () => {
  const r = pret(); r.essayer(); const base = r.g('rev-parse', 'origin/main'); r.finir();
  r.lancer('16'); r.coder(1, 'api/b.js'); r.essayer({}, '16'); r.finir({ n: '16', base });
  assert.equal(r.erreurs(), '');
  const r2 = pret(); r2.essayer(); r2.finir(); r2.lancer('16'); r2.coder(1, 'api/b.js'); r2.finir({ n: '16', base: r2.g('rev-parse', 'origin/main') });
  assert.match(r2.erreurs(), /LOT-16\.json : docs\/essais\/LOT-16\.json/);
  assert.doesNotMatch(r2.erreurs(), /LOT-15/);
});

const fusionner = (r, b) => { try { r.g('merge', '-q', '--no-edit', b); return true; } catch { return false; } };
test('fusion après les essais : main ou un fil avec sa fiche, sans conflit : rien à refaire', () => {
  const r = depot(); r.g('checkout', '-q', '-b', 'autre'); r.lancer('14'); r.coder(1, 'api/c.js'); r.essayer({}, '14'); r.finir({ n: '14' });
  r.g('checkout', '-q', '-b', 'fil', 'main'); r.lancer(); r.coder(); r.essayer();
  r.g('checkout', '-q', 'main'); r.coder(1, 'api/d.js'); r.publier(); r.g('checkout', '-q', 'fil');
  assert.ok(fusionner(r, 'main') && fusionner(r, 'autre')); r.finir({ base: r.g('merge-base', 'autre', 'main') });
  assert.equal(r.erreurs(), '');
});

test('fusion après les essais : conflit réglé à la main, ou fil sans fiche : essais à refaire', () => {
  const r = pret(); r.g('checkout', '-q', '-b', 'fil'); r.essayer(); const base = r.g('rev-parse', 'origin/main');
  r.g('checkout', '-q', 'main'); r.g('reset', '-q', '--hard', base); r.coder(7); r.publier(); r.g('checkout', '-q', 'fil');
  assert.equal(fusionner(r, 'main'), false); r.coder(8); r.finir({ base });
  assert.match(r.erreurs(), /essais à refaire/);
  r.essayer(); r.finir({ base });
  assert.equal(r.erreurs(), '');
  const r2 = depot(); r2.g('checkout', '-q', '-b', 'autre'); r2.coder(1, 'api/c.js'); r2.g('checkout', '-q', '-b', 'fil', 'main'); r2.lancer(); r2.coder(); r2.essayer();
  assert.ok(fusionner(r2, 'autre')); r2.finir();
  assert.match(r2.erreurs(), /essais à refaire/);
});

test('documents seuls, sans code : rien d’exigé', () => {
  const r = depot(); r.commit('docs/note.md', 'texte'); r.finir({ refus: undefined });
  assert.equal(r.erreurs(), '');
});

test('le modèle du dépôt porte les deux champs, et recopié tel quel il est refusé', () => {
  const m = JSON.parse(readFileSync(new URL('../docs/lancements/MODELE.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(m.essais), ['lot', 'code', 'cas']);
  const r = pret(); r.essayer(m.essais); r.finir({ refus: m.refus });
  for (const x of [/« code »/, /« refus »/, /cas pas essayé/]) assert.match(r.erreurs(), x);
});
