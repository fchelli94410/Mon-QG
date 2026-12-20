#!/usr/bin/env node
// Lot 15a (20/12/2026, ordre de Franck relayé par le coordinateur : « pourquoi tu n'obliges pas à travailler comme un
// expert développeur professionnel ? »). Étape de la recette (.github/workflows/recette.yml, clone complet) :
// tout lot qui change du code (tout fichier hors docs/ et hors *.md) doit porter docs/lots/LOT-<n>.json avec
//   { lot, auteur, relecteur (≠ auteur), verdict: "pro", graves: 0, relu: <SHA relu>, rapport: <chemin>, rapport_sha256 }.
// Contrôles : fiche présente, verdict « pro », 0 GRAVE, relecteur différent de l'auteur, rapport commité à l'empreinte
// annoncée, SHA relu connu et contenu dans la recette, et AUCUN commit de code (hors fusions, hors code déjà sur main)
// qui ne soit pas contenu dans un SHA relu : un code changé après la relecture met la recette au rouge.
// Limite dite : la sincérité du verdict n'est pas prouvable par la machine ; le rapport est commité et son empreinte figée.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HORS_CODE = (f) => f.startsWith('docs/') || /\.md$/i.test(f);
const FICHE = /^docs\/lots\/LOT-[A-Za-z0-9-]+\.json$/;

/** @param {{ cwd?: string, principale?: string }} [o] */
export function controlerLot({ cwd = process.cwd(), principale = 'origin/main' } = {}) {
  const git = (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const ok = (...a) => { try { git(...a); return true; } catch { return false; } };
  const lignes = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  /** @type {string[]} */ const erreurs = [];
  // commits propres à ce lot : ni fusions, ni commits déjà sur la branche principale
  const commits = lignes(git('log', '--no-merges', '--format=%H', `${principale}..HEAD`));
  const fichiersDe = (c) => lignes(git('diff-tree', '--no-commit-id', '--name-only', '-r', c));
  const parCommit = commits.map((c) => ({ c, f: fichiersDe(c) }));
  const code = parCommit.filter((x) => x.f.some((f) => !HORS_CODE(f)));
  if (!code.length) return { erreurs, lots: [], commitsCode: 0 };
  const fiches = [...new Set(parCommit.flatMap((x) => x.f).filter((f) => FICHE.test(f)))].filter((f) => existsSync(join(cwd, f)));
  if (!fiches.length) {
    erreurs.push(`code changé (${code.length} commit(s)) sans docs/lots/LOT-<n>.json : verdict « pro » d'un relecteur indépendant et SHA relu obligatoires`);
    return { erreurs, lots: [], commitsCode: code.length };
  }
  /** @type {string[]} */ const relus = [];
  const lots = fiches.map((f) => {
    let l;
    try { l = JSON.parse(readFileSync(join(cwd, f), 'utf8')); } catch (e) { erreurs.push(`${f} : JSON illisible`); return { fichier: f }; }
    const dire = (m) => erreurs.push(`${f} : ${m}`);
    if (l.verdict !== 'pro') dire(`verdict « ${l.verdict} » (attendu « pro »)`);
    if (l.graves !== 0) dire(`GRAVE restants : ${l.graves} (attendu 0)`);
    if (!l.auteur || !l.relecteur || String(l.auteur).trim() === String(l.relecteur).trim()) dire('relecteur absent ou identique à l’auteur (relecture indépendante obligatoire)');
    if (!l.rapport || !existsSync(join(cwd, l.rapport))) dire('rapport du relecteur absent du dépôt');
    else if (createHash('sha256').update(readFileSync(join(cwd, l.rapport))).digest('hex') !== l.rapport_sha256) dire('empreinte du rapport du relecteur différente de rapport_sha256 (rapport changé après coup)');
    if (!/^[0-9a-f]{7,40}$/.test(String(l.relu || '')) || !ok('cat-file', '-e', `${l.relu}^{commit}`)) dire('SHA relu inconnu');
    else if (!ok('merge-base', '--is-ancestor', l.relu, 'HEAD')) dire('SHA relu absent de la recette');
    else relus.push(l.relu);
    return { fichier: f, lot: l.lot, relu: l.relu };
  });
  for (const { c } of code) {
    if (!relus.some((r) => ok('merge-base', '--is-ancestor', c, r))) erreurs.push(`commit ${c.slice(0, 8)} (${git('log', '-1', '--format=%s', c).slice(0, 70)}) : code changé après la relecture ou jamais relu`);
  }
  return { erreurs, lots, commitsCode: code.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const t0 = Date.now();
  const r = controlerLot();
  for (const e of r.erreurs) console.log(`::error::Liste pro : ${e}`);
  console.log(`Contrôle des lots : ${r.commitsCode} commit(s) de code, ${r.lots.length} fiche(s), ${r.erreurs.length} erreur(s), ${Date.now() - t0} ms.`);
  process.exit(r.erreurs.length ? 1 : 0);
}
