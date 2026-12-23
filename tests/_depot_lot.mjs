// Dépôts git jetables pour les tests de scripts/controle-lot.mjs (controle-lot-criteres*.test.js).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { controlerLot } from '../scripts/controle-lot.mjs';

const CRITERES = 'docs/lancements/CRITERES.json', JOURNAL = 'config/decisions-compta.json';
export const DEUX = "test('a', f);\ntest('b', f);\n";
/**
 * Dépôt git jetable avec une version en ligne, une fiche de lancement et une fiche de fin en règle.
 * @param {{ marqueur?: boolean, enLigne?: Record<string, string> }} [o] marqueur : CRITERES.json déjà arrivé ; enLigne : fichiers en plus sur main
 */
export function depot({ marqueur = true, enLigne = {} } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'criteres-'));
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  const ecrire = (f, c) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), c); };
  const commit = (fs, m = 'x') => { for (const [f, c] of Object.entries(fs)) { if (c === null) rmSync(join(d, f)); else ecrire(f, c); } g('add', '-A'); g('commit', '-q', '-m', m); return g('rev-parse', 'HEAD'); };
  commit({ 'api/a.js': '1\n', 'compta/faits/journal.js': '1\n', 'tests/a.test.js': DEUX, [JOURNAL]: '{"choix":[]}\n', 'docs/lancements/MODELE.json': '{}\n', ...(marqueur ? { [CRITERES]: '{"criteres":[]}\n' } : {}), ...enLigne });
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
