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

test('contrôle de bout en bout : raté si une étape échoue ou ne tient plus dans les 60 s de Vercel ; plus de 20 s = « lente », signalée', async () => {
  const { bilanControle, TEMPS_REEL_MS, LIMITE_ETAPE_MS, controle, partiesControle } = await import('../api/_garde.js');
  assert.equal(bilanControle([{ nom: 'écran jour', ok: true, ms: 800 }]).ok, true);
  const b = bilanControle([{ nom: 'ce qui manque LMNP 2026', ok: true, ms: TEMPS_REEL_MS + 1 }, { nom: 'calculs FCI', ok: false, ms: 5, erreur: 'écart 0,02 €' }]);
  assert.equal(b.ok, false);
  assert.deepEqual(b.rates, ['calculs FCI : écart 0,02 €']);
  assert.deepEqual(b.lents, ['ce qui manque LMNP 2026 : lent (20 s, plus de 20 s)'], 'lenteur jamais muette');
  // 07/12 : coupée (ratée) seulement au-delà de 50 s, sous les 60 s de api/home.js (maxDuration)
  const maxDuration = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).functions['api/home.js'].maxDuration;
  assert.ok(LIMITE_ETAPE_MS + 5000 <= maxDuration * 1000, 'une étape coupée laisse le temps de répondre avant Vercel');
  assert.deepEqual(bilanControle([{ nom: 'x', ok: true, ms: LIMITE_ETAPE_MS + 1 }]).rates, ['x : trop lent (50 s)']);
  assert.match(bilanControle([{ nom: 'ce qui manque participations', ok: false, ms: LIMITE_ETAPE_MS, erreur: 'trop lent (coupé à 50 s)' }]).rates[0], /coupé à 50 s/);
  // une partie par étape lourde : le robot de nuit appelle exactement toutes les parties ; partie inconnue = ratée
  const { SOCIETES } = await import('../api/_gestion.js');
  const n = partiesControle(Object.keys(SOCIETES).length);
  const c = readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8');
  assert.equal(c.match(/for P in ([\d ]+); do\n[^\n]*\n[^\n]*quoi=controle&partie/)[1].trim(), Array.from({ length: n }, (_, i) => i + 1).join(' '));
  const inconnue = await controle({ partie: n + 1 });
  assert.equal(inconnue.ok, false); assert.match(inconnue.rates[0], /partie inconnue/);
  const v = readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8');
  assert.match(v, /quoi=controle/, 'contrôle lancé après chaque mise en ligne');
  assert.match(readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8'), /quoi=controle&partie/, 'et chaque nuit');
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

test('07/12 lenteur de nuit : un dossier suivi dans un autre est pris dans la lecture du parent, même résultat (5 niveaux sous chacun)', async () => {
  const { lecturesDossiers, restreindreLecture, SOCIETES, cheminsGroupe } = await import('../api/_gestion.js');
  const P = 'A/131.Othenys (SAS)', E = `${P}/Administratif`;
  const l = lecturesDossiers([P, E, 'B/215 - Banque', `${P}/Archive 2020/x`, 'C/1/2/3/4/5/6/7', 'C/1']);
  assert.deepEqual(l, [
    { chemin: P, niveaux: 6, dedans: [E] }, { chemin: 'B/215 - Banque', niveaux: 5, dedans: [] },
    { chemin: `${P}/Archive 2020/x`, niveaux: 5, dedans: [] }, // jamais lu par le parent (dossier « Archive » entre les deux)
    { chemin: 'C/1/2/3/4/5/6/7', niveaux: 5, dedans: [] }, // à 6 niveaux du parent : lu seul
    { chemin: 'C/1', niveaux: 5, dedans: [] }
  ]);
  // participations : 14 dossiers suivis, 7 lectures (les « Administratif » sont dans le dossier de leur société)
  const ch = [...new Set(SOCIETES.participations.groupes.flatMap((gr) => cheminsGroupe(gr, 2025, true)))];
  assert.equal(lecturesDossiers(ch).length, ch.filter((c) => !/\/Administratif$/.test(c)).length);
  for (const s of Object.keys(SOCIETES)) { const c = [...new Set(SOCIETES[s].groupes.flatMap((gr) => cheminsGroupe(gr, 2025, true)))]; assert.deepEqual(lecturesDossiers(c).flatMap((x) => [x.chemin, ...x.dedans]).sort(), [...c].sort(), `${s} : chaque dossier lu`); }
  // lecture du parent sur 6 niveaux → résultat de chacun sur 5 niveaux, comme une lecture à part
  const prof = (k) => Array.from({ length: k }, (_, i) => `n${i + 1}`).join('/');
  const dossiers = [P, E, ...[1, 2, 3, 4, 5, 6].map((k) => `${E}/${prof(k)}`), `${P}/${prof(6)}`, ...[1, 2, 3, 4, 5].map((k) => `${P}/${prof(k)}`)];
  const fichiers = dossiers.map((d, i) => ({ id: `f${i}`, nom: `f${i}.pdf`, dossier: d }));
  const lu = { fichiers, dossiers, absent: false };
  const parent = restreindreLecture(lu, P, P), enfant = restreindreLecture(lu, P, E);
  assert.ok(!parent.dossiers.includes(`${P}/${prof(6)}`) && parent.dossiers.includes(`${P}/${prof(5)}`), 'parent : 5 niveaux, pas 6');
  assert.ok(!parent.fichiers.some((f) => f.dossier === `${E}/${prof(5)}`), 'parent : Administratif/… à 6 niveaux exclu');
  assert.ok(enfant.dossiers.includes(`${E}/${prof(5)}`) && !enfant.dossiers.includes(`${E}/${prof(6)}`), 'enfant : 5 niveaux sous lui');
  assert.ok(enfant.fichiers.every((f) => f.dossier.startsWith(E)) && enfant.absent === false);
  assert.deepEqual(restreindreLecture({ fichiers: [], dossiers: [P], absent: false }, P, E), { fichiers: [], dossiers: [], absent: true }, 'sous-dossier introuvable = absent');
  assert.deepEqual(restreindreLecture({ fichiers: [], erreur: 'OneDrive ne répond pas' }, P, E), { fichiers: [], erreur: 'OneDrive ne répond pas' }, 'erreur du parent = erreur du sous-dossier (lecture incomplète dite)');
  assert.deepEqual(restreindreLecture({ fichiers: [], dossiers: [], absent: true }, P, E).absent, true);
  const g = readFileSync(new URL('../api/_gestion.js', import.meta.url), 'utf8');
  assert.match(g, /fichiersDe\(at, l\.chemin, \{ niveaux: l\.niveaux \}\)/);
  assert.match(readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8'), /d\.niveau < niveaux && !\/archive\/i/);
});

test('07/12 papiers : les 4 sociétés lues en même temps ; OneDrive qui demande d’attendre (429) : attente suivie, 5 s au plus', async () => {
  const garde = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  const i = garde.indexOf('export async function papiers(');
  assert.match(garde.slice(i, i + 2500), /Promise\.all\(Object\.keys\(SOCIETES\)\.map\(\(s\) => etatGestion\(at, \{ societe: s, an \}\)\)\)/);
  const { g } = await import('../api/_jsonsur.js');
  const avant = globalThis.fetch, attentes = [], st = globalThis.setTimeout;
  let n = 0;
  globalThis.fetch = /** @type {any} */ (async () => (++n < 3 ? { status: 429, ok: false, headers: new Headers({ 'retry-after': n === 1 ? '2' : '30' }) } : { status: 200, ok: true, headers: new Headers(), json: async () => ({ v: 1 }) }));
  globalThis.setTimeout = /** @type {any} */ ((f, ms) => { attentes.push(ms); return st(f, 0); });
  try { assert.deepEqual(await g('jeton', '/me/drive/x'), { v: 1 }); } finally { globalThis.fetch = avant; globalThis.setTimeout = st; }
  assert.deepEqual(attentes, [2000, 5000]);
});
