// 04/12 : écarts relevés par le robot écran. Chaque erreur a sa règle.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseFEC, fusionProvisions } from '../api/_fec.js';

const ent = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const ligne = (d, c, deb, cre) => `BQ\tBanque\t1\t${d}\t${c}\tx\t\t\t1\t${d}\tx\t${deb}\t${cre}\t\t\t${d}\t\t`;

test('FEC : on lit l\'année de l\'exercice dans les écritures (le FEC 2025 rangé le 02/12/2026 n\'est pas celui de 2026)', () => {
  const r = parseFEC([ent, ligne('20251231', '512000', '100,00', '0,00'), ligne('20251231', '706000', '0,00', '100,00')].join('\n'));
  assert.equal(r.annee, 2025);
  const src = fs.readFileSync(new URL('../api/_compta.js', import.meta.url), 'utf8');
  assert.match(src, /r\.annee !== Number\(an\)/);
});

test('provisions : une provision lue deux fois (FEC, liste connue, fichier) ne compte qu\'une fois', () => {
  const p = { compte: '408', montant: 120 };
  assert.equal(fusionProvisions(fusionProvisions([p], [p]), [p]).length, 1);
  const src = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(src, /provisionsN1 = fusionProvisions\(fusionProvisions\(/); // D260 : la même liste fusionnée sert à la reprise au 01/01 et au contrôle
});

test('2025 close : les écarts Montévrain ont leur cause écrite, et le FEC ne déclenche plus d\'alerte', () => {
  const c = JSON.parse(fs.readFileSync(new URL('../config/commun.json', import.meta.url), 'utf8'));
  const ex = c.ecartsExpliques.filter((e) => e.an === 2025);
  assert.deepEqual(ex.map((e) => e.ecart), [-101575, 3143, 17157]);
  for (const e of ex) { assert.ok(c.controles.some((x) => x.libelle === e.libelle)); assert.ok(e.cause.length > 20); }
  assert.match(fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8'), /ANNEES_CLOSES\[an\] \? \[\] : ecartsFEC/);
});

test('documents comptables : « 2026-11-18 - Grand livre LMNP 2025 » est un document 2025, pas 2026', async () => {
  const { documentsCompta } = await import('../api/_compta.js');
  const l = [{ nom: '2026-11-18 - Fideliance - Grand livre LMNP 2025 (gd livre) - Compta LMNP.pdf', dossier: 'LMNP' }, { nom: 'LMNP 2026 - Registre.xlsx', dossier: 'LMNP/LMNP26' }];
  assert.deepEqual(documentsCompta(l, { annee: 2026, entite: 'LMNP' }).map((x) => x.nom), ['LMNP 2026 - Registre.xlsx']);
  assert.equal(documentsCompta(l, { annee: 2025, entite: 'LMNP' }).length, 1);
});

test('provision N-1 : une extourne du même montant l\'annule, plus d\'alerte', async () => {
  const { provisionsRededuites } = await import('../api/_controles.js');
  const prov = [{ fournisseur: 'Fideliance', montant: 1032, compte: '408100' }];
  // 04/12 (audit B6) : 10 × 103,20 = 1 032 € exactement (une somme qui DÉPASSE la provision n'est plus une alerte)
  const ch = Array.from({ length: 10 }, () => ({ Traitement: 'Charge', Fournisseur: 'Fideliance', 'Déductible': 103.2, Bien: 'Le Havre', Date: '2026-02-01' }));
  assert.equal(provisionsRededuites(prov, ch).length, 1);
  assert.equal(provisionsRededuites(prov, [...ch, { Traitement: 'Charge', Fournisseur: 'Fideliance', 'Déductible': -1032, Bien: 'Le Havre', Date: '2026-01-01' }]).length, 0);
});

test('perso : un point réglé ne compte plus dans « À faire », aucune échéance passée sans suite', () => {
  const c = JSON.parse(fs.readFileSync(new URL('../config/perso.json', import.meta.url), 'utf8'));
  const pts = c.annee2025 ? c.annee2025.points : JSON.stringify(c).includes('"points"') && Object.values(c).find((v) => v && v.points).points;
  for (const p of pts) {
    const m = String(p.action).match(/avant le (\d\d)\/(\d\d)\/(20\d\d)/);
    if (m && !p.regle) assert.ok(!p.echeance || p.echeance >= `${m[3]}-${m[2]}-${m[1]}`, p.id + ' : échéance plus ancienne que la date affichée');
  }
  const js = fs.readFileSync(new URL('../public/perso.js', import.meta.url), 'utf8');
  assert.match(js, /a\.points\.filter\(\(p\) => !p\.regle\)\.length/);
  assert.doesNotMatch(js, /visio Fideliance du 25\/11/);
  assert.match(fs.readFileSync(new URL('../robots/ecran.mjs', import.meta.url), 'utf8'), /échéance dépassée affichée/);
});

test('alerte robot : un passage réussi ferme la tâche « en panne » de ce robot, et seulement elle', async () => {
  const { alertesAFermer, texteAlerte } = await import('../api/_garde.js');
  const t = texteAlerte({ robot: 'Tests à la mise en ligne' }).titre;
  const taches = [{ id: 1, statut: 'ouverte', source: 'garde', titre: t }, { id: 2, statut: 'ouverte', source: 'garde', titre: texteAlerte({ robot: 'Tri des mails' }).titre }, { id: 3, statut: 'faite', source: 'garde', titre: t }, { id: 4, statut: 'ouverte', source: 'mail', titre: t }];
  assert.deepEqual(alertesAFermer(taches, 'Tests à la mise en ligne').map((x) => x.id), [1]);
  assert.match(fs.readFileSync(new URL('../.github/workflows/surveillance.yml', import.meta.url), 'utf8'), /quoi=retabli/);
});

test('accueil Mois : un long texte ne fait plus déborder la page ; date de l\'alerte en JJ/MM/AAAA', async () => {
  assert.match(fs.readFileSync(new URL('../public/jour.css', import.meta.url), 'utf8'), /\.mois-grille > \* \{ min-width: 0; \}/);
  const { texteAlerte } = await import('../api/_garde.js');
  const t = texteAlerte({ robot: 'X', lien: '', quand: '2026-12-04' });
  assert.match(t.detail, /le 04\/12\/2026/);
  assert.match(t.source_id, /2026-12-04/);
});

test('D142 (point 23, S1) : un FEC rangé dans le dossier de travail de l’appli n’est jamais pris pour le FEC du cabinet', async () => {
  const { documentsCompta } = await import('../api/_compta.js');
  const appli = '05 - projets/56.mon qg appli';
  const copie = { nom: '534399787FEC20261231.txt', dossier: '05 - Projets/56.Mon QG appli/code/test-compta-demat' };
  const indexe = { nom: '534399787FEC20261231.txt', dossier: '', lien: 'https://x.sharepoint.com/personal/u/Documents/05%20-%20Projets/56.Mon%20QG%20appli/code/test-compta-demat/534399787FEC20261231.txt' };
  const cabinet = { nom: '534399787FEC20251231.txt', dossier: '02 - Activités Professionnelles/21.FCI/217 - Bilans et impôts' };
  assert.deepEqual(documentsCompta([copie, indexe], { annee: 2026, entite: 'fci', siren: '534399787', appli }), [], 'copie de travail (dossier ou lien) écartée');
  assert.deepEqual(documentsCompta([cabinet], { annee: 2025, entite: 'fci', siren: '534399787', appli }).map((x) => x.nom), ['534399787FEC20251231.txt'], 'FEC rangé ailleurs : gardé');
  assert.equal(documentsCompta([copie], { annee: 2026, entite: 'fci', siren: '534399787', appli: '' }).length, 1, 'sans dossier d’appli configuré : rien d’écarté');
  assert.deepEqual(documentsCompta([copie, indexe], { annee: 2026, entite: 'fci', siren: '534399787' }), [], 'valeur par défaut lue dans config/profil.json');
  const graph = { nom: '534399787FEC20261231.txt', dossier: '/drives/abc/root:/05%20-%20Projets/56.Mon%20QG%20appli/code', lien: 'https://x.sharepoint.com/_layouts/15/Doc.aspx?sourcedoc=%7B1%7D' };
  assert.deepEqual(documentsCompta([graph], { annee: 2026, entite: 'fci', siren: '534399787', appli }), [], 'chemin Graph /drives/…/root: encodé, lien Doc.aspx');
  const voisin = { ...copie, dossier: '05 - Projets/56.Mon QG appli 2/fci' };
  assert.equal(documentsCompta([voisin], { annee: 2026, entite: 'fci', siren: '534399787', appli }).length, 1, 'dossier voisin au nom proche : gardé');
  const cfg = JSON.parse(fs.readFileSync(new URL('../config/profil.json', import.meta.url), 'utf8'));
  assert.ok(String(cfg.dossiers.appli || '').length > 3, 'config/profil.json › dossiers.appli renseigné');
});
