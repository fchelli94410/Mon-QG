// D398 (17/12/2026, ordre écrit de l'utilisateur, hors liste des 17) : « si un robot de contrôle tombe, affiche une alerte rouge
// visible sur l'écran de Mon QG, sans passer par Claude ». Pannes du 15 au 17/12 : surveillance.yml ne s'est pas lancée après les
// passages programmés (workflow_run absent), donc personne ne prévenait ; et la panne gardée n'allait qu'à Claude (C146).
// D399 : causes des pannes réparées dans les robots (2e passage des fiches après la remise à zéro des quotas, 2e essai des papiers).
// Données inventées, base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { pannesEcran, fermerTechnique, noterTechnique } from '../api/_coeur/technique.js';
import { sourcesSures } from '../api/_coeur/api.js';
import { alerte, texteAlerte } from '../api/_garde.js';
import { accueil, bandeauPannes } from '../public/accueil.js';
import { pageJours } from '../public/jours-tel.js';
import { planche, resume } from '../public/huit.js';

const lire = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const texte = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const neuf = (jour) => coeur({ base: baseMemoire(), aujourdhui: () => jour, qui: 'garde' });
const deps = (c, quand) => ({ k: c, quand, noterJournal: async () => {} });

test('D398 : pannesEcran = une ligne par robot en panne, la plus ancienne date ; réparé = plus rien', async () => {
  const c = neuf('2026-12-17');
  await alerte({ robot: 'Fiches des pièces (lecture du contenu)', lien: 'https://exemple.test/1' }, deps(c, '2026-12-16'));
  await alerte({ robot: 'Fiches des pièces (lecture du contenu)', lien: 'https://exemple.test/2' }, deps(c, '2026-12-17'));
  await alerte({ robot: 'Contrôles de nuit', lien: '' }, deps(c, '2026-12-17'));
  await noterTechnique(c.base, { titre: 'Ajouter la colonne x', source_id: 'colonne:t.x' }); // pas une panne
  const p = await pannesEcran(c.base);
  assert.deepEqual(p.map((x) => x.robot), ['Fiches des pièces (lecture du contenu)', 'Contrôles de nuit']);
  assert.deepEqual(p.map((x) => x.depuis), ['2026-12-16', '2026-12-17'], 'date de la 1re alerte du robot ; la plus ancienne panne d’abord');
  // même fermeture que « rétabli » (api/_garde.js › retabli : lignes du journal au titre de l'alerte)
  const titre = texteAlerte({ robot: 'Fiches des pièces (lecture du contenu)', lien: '', quand: '' }).titre;
  await fermerTechnique(c.base, (l) => l.titre === titre);
  assert.deepEqual((await pannesEcran(c.base)).map((x) => x.robot), ['Contrôles de nuit'], 'robot réparé : son bandeau part seul');
});

test('D398 : sourcesSures donne les pannes ; journal illisible = dit en clair, jamais « aucune panne » muet', async () => {
  const c = neuf('2026-12-17');
  await alerte({ robot: 'Contrôles de nuit', lien: '' }, deps(c, '2026-12-17'));
  const s = await sourcesSures(c);
  assert.deepEqual(s.pannes.map((x) => x.robot), ['Contrôles de nuit']);
  const etats = c.base.etats.bind(c.base);
  c.base.etats = async (k) => { if (String(k).startsWith('journal-technique')) throw new Error('base injoignable'); return etats(k); };
  const s2 = await sourcesSures(c);
  assert.equal(s2.pannes, null);
  assert.ok(!s2.manque.some((m) => /Pannes des robots/.test(m.texte)), 'dit une seule fois : le bandeau rouge « État des robots illisible »');
});

test('D398 : bandeau rouge (accueil ordinateur et iPhone), toujours visible, texte échappé', () => {
  assert.equal(bandeauPannes({}), '');
  assert.equal(bandeauPannes({ pannes_robots: [] }), '');
  const un = bandeauPannes({ pannes_robots: [{ robot: 'Fiches des pièces', depuis: '2026-12-16' }] });
  assert.match(un, /class="bandeau-rouge" role="alert"/);
  assert.equal(texte(un), 'Robot en panne « Fiches des pièces » depuis le 16/12');
  const deux = texte(bandeauPannes({ pannes_robots: [{ robot: '<b>X</b>', depuis: null }, { robot: 'Y', depuis: '2026-12-17' }] }));
  assert.match(deux, /^2 robots en panne/);
  assert.ok(deux.includes('« <b>X</b> »') === false && bandeauPannes({ pannes_robots: [{ robot: '<b>X</b>' }] }).includes('&lt;b&gt;X'), 'nom échappé');
  const d = { aujourdhui: '2026-12-17', lignes: [], fait: 0, faites_jour: [], en_retard: 0, attends: 0, fait_seul: [], manque: [], alertes_robots: [], pannes_robots: [{ robot: 'Contrôles de nuit', depuis: '2026-12-16' }] };
  const h = accueil(d);
  assert.ok(h.indexOf('bandeau-rouge') > h.indexOf('class="titre') && h.indexOf('bandeau-rouge') < h.indexOf('À faire'), 'en haut, sous le titre, avant la liste');
  assert.ok(!accueil({ ...d, pannes_robots: [] }).includes('bandeau-rouge'), 'aucune panne : aucun bandeau');
  const t = pageJours({ aujourdhui: '2026-12-17', jours: [], pannes_robots: d.pannes_robots });
  assert.ok(t.includes('bandeau-rouge') && t.includes('Contrôles de nuit'), 'iPhone : même bandeau');
  const hp = planche({ date: '2026-12-17', jours: [], manque: [], pannes_robots: d.pannes_robots });
  assert.ok(hp.includes('bandeau-rouge') && hp.includes('Contrôles de nuit'), 'ordinateur (planche 8 jours) : même bandeau');
  const hr = resume({ date: '2026-12-17', jours: [], manque: [], resume: { genres: [] }, tuiles: {}, pannes_robots: d.pannes_robots });
  assert.ok(hr.includes('bandeau-rouge') && hr.includes('Contrôles de nuit'), 'ordinateur (Résumé) : même bandeau');
  // journal des pannes illisible (null) : dit en rouge aussi ; réponse ancienne sans le champ : rien
  assert.match(texte(bandeauPannes({ pannes_robots: null })), /^État des robots illisible/);
  assert.equal(bandeauPannes({ pannes_robots: undefined }), '');
  assert.match(lire('public/v4.css'), /\n\.bandeau-rouge \{[^}]*background: #B91C1C/);
});

test('D398 : la vue du jour et la vue 8 jours portent pannes_robots', () => {
  assert.match(lire('api/_coeur/vueJour.js'), /pannes_robots: sources\.pannes \?\? null/);
  assert.match(lire('api/_coeur/huitJours.js'), /pannes_robots: s\.pannes \?\? null/);
  assert.match(lire('api/_coeur/api.js'), /SOURCES_INCONNUES = \(\) => \(\{ alertes: \[\], pannes: null,/);
});

// D398 : les robots de contrôle préviennent eux-mêmes (le workflow_run de surveillance.yml ne part pas toujours)
const prevenir = (y) => y.slice(y.indexOf('\n  prevenir:'));
test('D398 : fiches des pièces et contrôles de nuit préviennent l’écran eux-mêmes (alerte si un job rate, sinon fermée)', () => {
  const p = lire('.github/workflows/pieces.yml'), c = lire('.github/workflows/controles-nuit.yml');
  assert.match(prevenir(p), /needs: \[fiches, lent, empreintes, taux, controle, export\]\n    if: always\(\) && !inputs\.fiche && !inputs\.retirer && \(!inputs\.domaine \|\| inputs\.domaine == 'tous'\)/);
  assert.match(prevenir(c), /needs: \[deja, controles\]\n    if: always\(\)/);
  for (const y of [p, c]) {
    const x = prevenir(y);
    assert.match(x, /RESULTATS: \$\{\{ join\(needs\.\*\.result, ' '\) \}\}/);
    assert.ok(x.includes("grep -Eq ' (failure|cancelled) '; then Q=alerte; else Q=retabli; fi"));
    assert.match(x, /--data-urlencode "quoi=\$Q" --data-urlencode "robot=\$ROBOT"/);
  }
  // relecture : le passage du matin des fiches (sans empreintes, contrôle ni export) n'efface jamais une alerte de la nuit
  assert.match(prevenir(p), /MATIN: \$\{\{ github\.event\.schedule == '23 8 \* \* \*' && '1' \|\| '0' \}\}/);
  assert.ok(prevenir(p).includes('if [ "$Q" = retabli ] && [ "$MATIN" = 1 ]; then'));
  assert.ok(prevenir(p).includes('[ "$RATES" = 0 ] || {'), 'le matin ne ferme que si la nuit est prouvée bonne');
  assert.match(p, /permissions:\n  id-token: write\n  contents: read\n  actions: read/);
  // contrôles sautés (déjà faits, ou lancés par le passage du matin des fiches) : rien dit à l'écran
  assert.ok(prevenir(c).includes('[ "$CONTROLES" = skipped ] && [ "${{ needs.deja.result }}" = success ] && {'));
  assert.match(c, /if: github\.event_name == 'workflow_run' && github\.event\.workflow_run\.event == 'schedule'[\s\S]*\[ "\$H" -ge 7 \] && echo "passe=1"/);
  assert.match(c, /passe: \$\{\{ steps\.matin\.outputs\.passe == '1' && '1' \|\| steps\.vu\.outputs\.passe \}\}/);
  const b = lire('.github/workflows/bilan-nuit.yml');
  assert.match(b, /if: failure\(\) \|\| cancelled\(\)[\s\S]*quoi=alerte/);
  assert.match(b, /if: success\(\)[\s\S]*quoi=retabli/);
});

test('D399 : 2e passage des fiches après la remise à zéro des quotas Gemini ; empreintes, contrôle, export la nuit seulement', () => {
  const p = lire('.github/workflows/pieces.yml');
  assert.match(p, /- cron: '23 2 \* \* \*'/);
  assert.match(p, /- cron: '23 8 \* \* \*'/);
  for (const job of ['empreintes', 'controle', 'export']) {
    const bloc = p.slice(p.indexOf(`\n  ${job}:\n`) + 1).split('\n  ').slice(0, 3).join('\n  ');
    assert.match(bloc, /github\.event\.schedule != '23 8 \* \* \*'/, job);
  }
  for (const job of ['fiches', 'lent', 'taux']) {
    const bloc = p.slice(p.indexOf(`\n  ${job}:\n`) + 1).split('\n    steps:')[0];
    assert.doesNotMatch(bloc, /23 8/, `${job} tourne aussi le matin`);
  }
});

test('D399 : papiers coupés par « temps dépassé » (rien écrit) = un seul 2e essai, puis rouge comme avant', () => {
  const c = lire('.github/workflows/controles-nuit.yml');
  const etape = c.slice(c.indexOf('- name: Papiers attendus jamais demandés'), c.indexOf('- name: Boîte d'));
  assert.match(etape, /for ESSAI in 1 2; do/);
  assert.match(etape, /\[ "\$ESSAI" = 1 \] && \[ "\$\(echo "\$R" \| jq -r \.ok 2>\/dev\/null\)" != "true" \] && echo "\$R" \| grep -q 'temps dépassé' && \{[^}]*sleep 30; continue; \}/);
  assert.match(etape, /\[ "\$OK" = 1 \]/);
});
