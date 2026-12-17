// 08/12 (n° 2) : fiche d'un fichier lue dans la base, par identifiant ou par nom ; lecture seule
import test from 'node:test';
import assert from 'node:assert/strict';
import { ficheDuFichier, MAX_FICHES } from '../api/_pieces_taux.js';
import { depotMemoire, CLE_FACTURE } from '../api/_pieces.js';
import { CLE_CONTROLE } from '../api/_facture_controle.js';
import { OUTILS } from '../api/_outils_notes.js';

const fiche = { id: 'A1', nom: 'TEST - Tiime - facture reçue.pdf', dossier: 'FCI/214', source: 'contenu', lu_le: '2026-12-08T09:00:00Z', fournisseur: 'Fournisseur Test & Fils SAS', type_doc: 'frais|note', periode: '2026-10', montant_centimes: 14814, bien: 'fci:frais', confiance: 0.9, erreur: null };

test('par identifiant : fiche, facture et contrôle gardés', async () => {
  const d = depotMemoire([fiche, { id: 'B2', nom: 'autre.pdf' }]);
  await d.etatEcrire(CLE_FACTURE + 'A1', { numero: 'FX-2026-0042', ttc: 14814 });
  await d.etatEcrire(CLE_CONTROLE + 'A1', { client: { statut: 'non_lu' }, alertes: [], infos: ['client non lu'], societe: 'fci' });
  const r = await ficheDuFichier({ id: 'A1' }, d);
  assert.equal(r.trouve, 1);
  const f = r.fiches[0];
  assert.equal(f.fournisseur, 'Fournisseur Test & Fils SAS');
  assert.equal(f.montant, '148,14 €');
  assert.equal(f.facture.numero, 'FX-2026-0042');
  assert.equal(f.facture.ttc, '148,14 €');
  assert.deepEqual(f.controle.infos, ['client non lu']);
});

test('par nom, sans accent ni casse ; plusieurs fichiers', async () => {
  const d = depotMemoire([fiche, { ...fiche, id: 'C3', dossier: 'Chelsy/224' }, { id: 'B2', nom: 'autre.pdf' }]);
  const r = await ficheDuFichier({ nom: 'tiime - FACTURE recue' }, d);
  assert.equal(r.trouve, 2);
  assert.deepEqual(r.fiches.map((x) => x.id).sort(), ['A1', 'C3']);
});

test('au plus 10 fiches, le reste compté', async () => {
  const d = depotMemoire(Array.from({ length: 13 }, (_, i) => ({ ...fiche, id: 'X' + i })));
  const r = await ficheDuFichier({ nom: 'tiime' }, d);
  assert.equal(r.trouve, MAX_FICHES);
  assert.equal(r.autres_non_montres, 3);
});

test('rien trouvé = pas encore lu ; demande vide refusée', async () => {
  const d = depotMemoire([]);
  assert.match((await ficheDuFichier({ id: 'ZZ' }, d)).message, /pas encore lu/);
  assert.ok((await ficheDuFichier({ nom: 'ab' }, d)).erreur);
  assert.ok((await ficheDuFichier({}, d)).erreur);
});

test('rien n’est écrit', async () => {
  const d = depotMemoire([fiche]);
  let ecrit = 0; d.ecrire = async () => { ecrit++; }; d.etatEcrire = async () => { ecrit++; };
  await ficheDuFichier({ nom: 'tiime' }, d);
  assert.equal(ecrit, 0);
});

test('outil MCP fiche_fichier en lecture seule', () => {
  const o = OUTILS.find((x) => x.name === 'fiche_fichier');
  assert.ok(o);
  assert.equal(o.annotations.readOnlyHint, true);
});

test('panne de la base sur la facture = dite, jamais une absence', async () => {
  const d = depotMemoire([fiche]);
  d.etatLire = async () => { throw new Error('base 503'); };
  const f = (await ficheDuFichier({ id: 'A1' }, d)).fiches[0];
  assert.match(f.facture, /non lu : base 503/);
  assert.match(f.controle, /non lu/);
});

test('op robot pieces-fiche : réservée au robot GitHub, sans OneDrive', async () => {
  const { OPS_ROBOTS, opRobot } = await import('../api/_home_ops.js');
  assert.ok(OPS_ROBOTS.includes('pieces-fiche'));
  let code = null, jeton = 0;
  const send = (_r, c) => { code = c; };
  await opRobot('pieces-fiche', { url: '/api/home?op=pieces-fiche&nom=tiime' }, {}, { send, vientDeGithub: async () => false });
  assert.equal(code, 401);
  await opRobot('pieces-fiche', { url: '/api/home?op=pieces-fiche&nom=ab' }, {}, { send, vientDeGithub: async () => true, jetonServeur: async () => { jeton++; return 'x'; } });
  assert.equal(code, 200);
  assert.equal(jeton, 0, 'aucun jeton OneDrive demandé');
});

test('pieces.yml : entrée « fiche » = seul le job fiche tourne ; la nuit reste identique', async () => {
  const { readFileSync } = await import('node:fs');
  const y = readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8');
  assert.match(y, /  fiche:\n(?:.*\n){0,2}    if: inputs\.fiche/);
  assert.match(y, /  fiches:\n    if: \$\{\{ !inputs\.fiche[ &!a-z.]*\}\}/);
  for (const job of ['lent', 'empreintes', 'taux', 'controle', 'export']) {
    const bloc = y.split(`\n  ${job}:\n`)[1].split('\n  ')[0] + y.split(`\n  ${job}:\n`)[1].split('\n    steps:')[0];
    assert.match(bloc, /!inputs\.fiche/, job);
  }
});

test('retirer : seulement un fichier supprimé de OneDrive ; fiche, facture et contrôle retirés', async () => {
  const { retirerFichesSupprimees } = await import('../api/_pieces_taux.js');
  const d = depotMemoire([fiche, { ...fiche, id: 'B2', nom: 'vrai.pdf' }]);
  await d.etatEcrire(CLE_FACTURE + 'A1', { ttc: 14814 }); await d.etatEcrire(CLE_CONTROLE + 'A1', { alertes: [] });
  await d.etatEcrire('empreintes:fci:2026:0-1', { A1: { sha256: 'x' } });
  const presents = new Set(['B2']);
  const r = await retirerFichesSupprimees('at', ['A1', 'B2', 'ZZ'], { depot: d, existe: async (id) => presents.has(id) });
  assert.deepEqual(r.retires.map((x) => x.id), ['A1']);
  assert.deepEqual(r.refuses.map((x) => x.id), ['B2', 'ZZ']);
  assert.ok(!d.lignes.has('A1') && d.lignes.has('B2'));
  assert.equal(await d.etatLire(CLE_FACTURE + 'A1'), null);
  assert.equal(await d.etatLire(CLE_CONTROLE + 'A1'), null);
  assert.ok(await d.etatLire('empreintes:fci:2026:0-1'), 'registre des empreintes gardé');
  assert.ok((await retirerFichesSupprimees('at', [], { depot: d, existe: async () => false })).erreur);
});

test('pieces.yml : entrée « retirer » isolée', async () => {
  const { readFileSync } = await import('node:fs');
  const y = readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8');
  assert.match(y, /  retirer:\n(?:.*\n){0,2}    if: inputs\.retirer/);
  assert.match(y, /  fiches:\n    if: \$\{\{ !inputs\.fiche && !inputs\.retirer \}\}/);
  assert.equal((y.match(/always\(\) && !inputs\.fiche && !inputs\.retirer/g) || []).length, 6); // D398 : + job « prevenir »
});

test('retirer (base réelle simulée) : filtres exacts, contrôle avant fiche, lignes relues ; identifiant douteux refusé', async () => {
  const appels = [];
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://exemple.supabase.co';
  const avaitCle = 'SUPABASE_SERVICE_KEY' in process.env; if (!avaitCle) process.env.SUPABASE_SERVICE_KEY = 'cle-test';
  try {
    const { depotSupabase } = await import('../api/_pieces.js');
    const d = depotSupabase({ fetch: async (u, i) => { appels.push([decodeURIComponent(String(u)), i.method || 'GET']); return { ok: true, text: async () => (String(u).includes('select=') ? JSON.stringify([{}]) : '') }; } });
    assert.deepEqual(await d.retirer('01ABC!X'), { fiches: 1, etats: 1 });
    assert.deepEqual(appels.map(([u, m]) => m + ' ' + u.replace(/^.*\/rest\/v1\//, '')), [
      'DELETE qg_etat?select=cle&cle=in.("facture:01ABC!X","controle:01ABC!X")',
      'DELETE qg_pieces?select=id&id=eq.01ABC!X',
      'DELETE qg_etat?cle=like.pieces-liste:*'
    ]);
    await assert.rejects(() => d.retirer('a,b)'), /refusé/);
    await assert.rejects(() => d.retirer(''), /refusé/);
  } finally { if (!avaitCle) delete process.env.SUPABASE_SERVICE_KEY; }
});

test('retirer : OneDrive en erreur = rien retiré, erreur dite', async () => {
  const { retirerFichesSupprimees } = await import('../api/_pieces_taux.js');
  const d = depotMemoire([fiche]);
  const r = await retirerFichesSupprimees('at', ['A1'], { depot: d, existe: async () => { throw new Error('OneDrive a répondu 503'); } });
  assert.equal(r.retires.length, 0);
  assert.match(r.refuses[0].raison, /503/);
  assert.ok(d.lignes.has('A1'));
});
