// Plan de tests agenda § 4 — retraits (RET1 à RET8) sans écran.
// RET8 (C02) : la phrase « dès qu'il est testé » est retirée de api/_regles.js (mise en ligne une fois par lot, par recette).
// RET1 (C76, C81, 09/12) : brief retiré après le test AGE4 (tests/agenda-accueil.test.js), qui reste vert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('RET8 : phrase « dès qu’il est testé » absente de api/_regles.js, règles toujours 5 au plus', async () => {
  const texte = fs.readFileSync(new URL('../api/_regles.js', import.meta.url), 'utf8');
  assert.doesNotMatch(texte, /dès qu['’]il est test[ée]/i);
  assert.doesNotMatch(texte, /mis en ligne d[èe]s/i);
  const { REGLES } = await import('../api/_regles.js');
  assert.ok(REGLES.length <= 5);
  assert.ok(REGLES.every((r) => !/mets en ligne/.test(r)));
});

test('RET1 : brief retiré (fabriquerBrief, outil mon_brief, vue « brief », brief de secours, workflow secours-gemini) ; semaineAVenir gardée', async () => {
  const lireSi = (f) => { const u = new URL('../' + f, import.meta.url); return fs.existsSync(u) ? fs.readFileSync(u, 'utf8') : null; };
  assert.equal(lireSi('api/_coeur/brief.js'), null, 'api/_coeur/brief.js supprimé');
  assert.equal(lireSi('.github/workflows/secours-gemini.yml'), null, 'workflow secours-gemini supprimé');
  for (const f of ['api/_coeur/api.js', 'api/_outils_journee.js', 'api/_secours.js', 'api/mcp.js']) {
    const t = lireSi(f);
    assert.ok(t, f);
    assert.doesNotMatch(t, /fabriquerBrief|mon_brief|briefFaitAujourdhui|CONSIGNE_BRIEF|vue === 'brief'/, f);
  }
  // api/home.js est gelé par les contrôles des lots (X-2, AG-X) : son action de brief de secours reste, mais ne fait plus rien
  const { briefSecours } = await import('../api/_secours.js');
  assert.deepEqual(await briefSecours(), { fait: false, raison: 'brief retiré (RET1)' });
  const wf = new URL('../.github/workflows/', import.meta.url);
  assert.ok(!fs.readdirSync(wf).some((f) => fs.readFileSync(new URL(f, wf), 'utf8').includes('secours-brief')), 'aucun robot ne l’appelle plus');
  // relecture F1 : le nom du robot supprimé n'est plus surveillé, et son alerte « en panne » encore ouverte se ferme au passage du tri
  const NOM = 'Secours Gemini (brief du matin)';
  assert.ok(!fs.readdirSync(wf).some((f) => fs.readFileSync(new URL(f, wf), 'utf8').includes(NOM)), `${NOM} : plus cité par aucun robot (surveillance.yml)`);
  const { ROBOTS_RETIRES, fermerAlerteTri } = await import('../api/_orga_robots.js');
  assert.ok(ROBOTS_RETIRES.includes(NOM));
  const { texteAlerte } = await import('../api/_garde.js');
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const titre = texteAlerte({ robot: NOM, lien: '', quand: '' }).titre;
  const base = baseMemoire({ qg_taches: [{ id: 'al', cle: 'al', titre, statut: 'ouverte', source: 'garde', source_id: `alerte:${NOM}:2026-12-08`, date: '2026-12-08' }] });
  const fermees = [];
  assert.equal(await fermerAlerteTri(base, async (o) => { fermees.push(o.robot); }), true);
  assert.deepEqual(fermees, [NOM], 'seule l’alerte du robot retiré est fermée (aucune du tri ouverte)');
  assert.equal(await fermerAlerteTri(baseMemoire(), async (o) => { fermees.push(o.robot); }), false, 'rien d’ouvert : rien fermé');
  const { TOOLS } = await import('../api/mcp.js');
  assert.ok(TOOLS.length > 20, 'les outils sont lus');
  assert.ok(!TOOLS.some((t) => t.name === 'mon_brief'), 'le connecteur n’annonce plus mon_brief');
  assert.ok(TOOLS.some((t) => t.name === 'ma_journee'), 'ma_journee reste');
  const { semaineAVenir } = await import('../api/_coeur/semaine.js');
  assert.equal(typeof semaineAVenir, 'function', 'la ligne « Cette semaine » (AGE4) reste');
});
