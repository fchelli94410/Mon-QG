// 04/12 : sauvegarde de la base (sans secrets) et alerte robot (bonnes pratiques 6.5, 6.3, 5.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pageSauvegarde, sansSecrets, texteAlerte, TABLES_SAUVEGARDE, PAGE } from '../api/_garde.js';

test('sauvegarde : jamais de jeton ni de mot de passe dans le fichier', async () => {
  const lignes = [{ cle: 'graph:jeton', valeur: { refresh_token: 'X' } }, { cle: 'fermeture:vues', valeur: { a: 1, access_token: 'Y' } }];
  const r = await pageSauvegarde('qg_etat', 0, async () => lignes);
  assert.equal(r.lignes.length, 1, 'ligne de jeton retirée entière');
  assert.equal(r.lignes[0].valeur.access_token, '[retiré]');
  assert.equal(r.lignes[0].valeur.a, 1);
  assert.equal(r.fin, true);
  assert.deepEqual(sansSecrets({ x: { password: 'p', ok: 2 } }), { x: { password: '[retiré]', ok: 2 } });
});

test('sauvegarde : pages de 1 000 lignes jusqu’à la fin ; table inconnue refusée', async () => {
  const vus = [];
  // 07/12 (2e relecture CON2) : lecture par clé croissante (« > dernier lu »), plus par position
  const r = await pageSauvegarde('qg_taches', 'id-41', async (t, debut, n, select, apres) => { vus.push([t, n, apres]); return Array.from({ length: n }, (_, i) => ({ id: 'id-' + (42 + i) })); });
  assert.deepEqual(vus[0], ['qg_taches', PAGE, 'id-41']);
  assert.deepEqual([r.fin, r.dernier], [false, 'id-' + (41 + PAGE)]);
  await assert.rejects(pageSauvegarde('qg_memoire', 0, async () => []), /table inconnue/);
  for (const t of ['qg_taches', 'qg_relances', 'qg_questions', 'qg_historique']) assert.ok(TABLES_SAUVEGARDE.includes(t));
});

test('alerte robot : une tâche claire, une seule par robot et par jour', () => {
  const a = texteAlerte({ robot: 'Tri des mails', lien: 'https://github.com/x/actions/runs/1', quand: '2026-12-04' });
  assert.match(a.titre, /Tri des mails.*réparer par Claude/);
  assert.equal(a.source_id, 'alerte:Tri des mails:2026-12-04');
  assert.ok(a.detail.length <= 200);
});

test('robots de garde présents : sauvegarde chaque nuit, surveillance des robots et de la mise en ligne', () => {
  const s = readFileSync(new URL('../.github/workflows/sauvegarde.yml', import.meta.url), 'utf8');
  assert.match(s, /cron:/); assert.match(s, /retention-days: 90/);
  const v = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
  assert.match(v, /conclusion == 'failure'/); assert.match(v, /deployment_status/);
  // chaque robot planifié est surveillé
  const noms = [...v.match(/workflows: \[(.*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const dir = new URL('../.github/workflows/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.yml'))) {
    const y = readFileSync(new URL(f, dir), 'utf8');
    if (!/^\s*schedule:/m.test(y)) continue;
    const nom = y.match(/^name: (.*)$/m)[1].trim();
    // 07/12 : ou bien il prévient lui-même (étape « if: failure() » qui envoie l'alerte, et « if: success() » qui la ferme)
    const seul = /if: failure\(\)[\s\S]*quoi=alerte/.test(y) && /if: success\(\)[\s\S]*quoi=retabli/.test(y);
    assert.ok(noms.includes(nom) || seul, `robot planifié « ${nom} » (${f}) non surveillé`);
  }
});

test('contrôle de bout en bout : raté si une étape échoue ou dépasse le temps réel (20 s)', async () => {
  const { bilanControle, TEMPS_REEL_MS } = await import('../api/_garde.js');
  assert.equal(bilanControle([{ nom: 'écran jour', ok: true, ms: 800 }]).ok, true);
  const b = bilanControle([{ nom: 'ce qui manque LMNP 2026', ok: true, ms: TEMPS_REEL_MS + 1 }, { nom: 'calculs FCI', ok: false, ms: 5, erreur: 'écart 0,02 €' }]);
  assert.equal(b.ok, false);
  assert.deepEqual(b.rates, ['ce qui manque LMNP 2026 : trop lent (20 s)', 'calculs FCI : écart 0,02 €']);
  const v = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
  assert.match(v, /quoi=controle/, 'contrôle lancé après chaque mise en ligne');
  assert.match(readFileSync(new URL('../.github/workflows/sauvegarde.yml', import.meta.url), 'utf8'), /quoi=controle/, 'et chaque nuit');
});

test('recette : une correction ne va dans l’appli de Franck (main) qu’après tous les tests réussis', () => {
  const r = readFileSync(new URL('../.github/workflows/recette.yml', import.meta.url), 'utf8');
  assert.match(r, /branches: \[recette\]/);
  assert.match(r, /needs: tests/);
  assert.match(r, /run: npm test/);
  assert.match(r, /merge-base --is-ancestor origin\/main HEAD/);
  assert.match(r, /git push origin HEAD:main/);
  assert.match(readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8'), /'Recette \(tests avant mise en ligne\)'/);
});
