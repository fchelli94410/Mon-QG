// P9 (06/12/2026) : PDF de la déclaration et de l'avis d'impôt de chaque année trouvés dans OneDrive
// (« 03 - Finances personnelles/31 - Impôts », sous-dossiers « Déclarations et avis … » et « Revenus AAAA »), sinon signalés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { anneeRevenus, natureFichier, archivesAnnee, fichiersImpots, archivesIR, RACINE_IMPOTS } from '../api/_declaration_archives.js';
import { PERSO, CALENDRIER } from '../api/_config.js';

const D = `${RACINE_IMPOTS}/Déclarations et avis IR 2021-2026`;
// Les vrais noms des PDF déjà rangés (config/perso.json › sources)
const VRAIS = [...new Set(Object.values(PERSO).flatMap((a) => (a && Array.isArray(a.sources) ? a.sources : [])))]
  .map((p) => ({ dossier: p.slice(0, p.lastIndexOf('/')), nom: p.slice(p.lastIndexOf('/') + 1) }));

test('P9 : racine des impôts lue dans la configuration', () => {
  assert.equal(RACINE_IMPOTS, '03 - Finances personnelles/31 - Impôts');
});

test('P9 : nature et année des vrais noms de fichiers', () => {
  assert.equal(natureFichier('2026-06-03 - Declaration revenus 2025.pdf'), 'declaration');
  assert.equal(natureFichier('2026 - Avis impot 2026 sur revenus 2025.pdf'), 'avis');
  assert.equal(natureFichier('Liasse 2033 et 2031 déclaration.pdf'), null, 'une liasse n’est pas la déclaration de revenus');
  assert.equal(natureFichier('Avis de situation déclarative 2026.pdf'), null);
  assert.equal(natureFichier('2026 - Avis de taxe foncière.pdf'), null);
  assert.equal(natureFichier('Declaration revenus 2025.docx'), null);
  assert.equal(anneeRevenus('2026 - Avis impot 2026 sur revenus 2025.pdf'), 2025);
  assert.equal(anneeRevenus('avis.pdf', 'Revenus 2024'), 2024);
  assert.equal(anneeRevenus('avis.pdf', 'Divers'), null);
});

test('P9 : revenus 2025 rangés = déclaration et avis trouvés ; 2021 à 2024 : avis trouvés', () => {
  const r = archivesAnnee(VRAIS, 2025, { aujourdhui: '2026-12-06' });
  assert.equal(r.ok, true);
  assert.equal(r.declarations.length, 1);
  assert.equal(r.avis.length, 1);
  for (const an of [2021, 2022, 2023, 2024]) assert.equal(archivesAnnee(VRAIS, an, { aujourdhui: '2026-12-06' }).avis.length, 1, `avis ${an}`);
});

test('P9 : déclaration ou avis manquant = signalé (orange l’année qui suit, rouge ensuite) ; pas avant la date limite', () => {
  const sansAvis = VRAIS.filter((f) => !/avis/i.test(f.nom));
  const r = archivesAnnee(sansAvis, 2025, { aujourdhui: '2026-12-06' });
  assert.equal(r.ok, false);
  assert.deepEqual(r.manques.map((m) => [m.quoi, m.niveau]), [['avis', 'orange']]);
  assert.match(r.manques[0].texte, /avis d'impôt sur les revenus 2025 introuvable/);
  assert.deepEqual(archivesAnnee([], 2024, { aujourdhui: '2026-12-06' }).manques.map((m) => [m.quoi, m.niveau]), [['declaration', 'rouge'], ['avis', 'rouge']]);
  assert.equal(archivesAnnee([], 2026, { aujourdhui: '2027-05-01', dateLimite: '2027-05-20' }).ok, true, 'avant la date limite, rien n’est attendu');
  assert.equal(archivesAnnee([], 2026, { aujourdhui: '2027-05-21', dateLimite: '2027-05-20' }).manques.length, 2);
});

test('P9 : recherche OneDrive dans la racine et ses dossiers « Déclarations et avis » et « Revenus AAAA » (réseau simulé)', async () => {
  const arbre = {
    [RACINE_IMPOTS]: [{ name: 'Déclarations et avis IR 2021-2026', folder: {} }, { name: 'Revenus 2026', folder: {} }, { name: 'Autre', folder: {} }, { name: 'note.txt', file: {} }],
    [D]: [{ name: '2026-06-03 - Declaration revenus 2025.pdf', file: {} }],
    [`${RACINE_IMPOTS}/Revenus 2026`]: [{ name: 'Avis.pdf', file: {} }],
    [`${RACINE_IMPOTS}/Autre`]: [{ name: '2026 - Avis impot 2026 sur revenus 2025.pdf', file: {} }]
  };
  const vus = [];
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (url) => {
    const chemin = decodeURIComponent(String(url).split('/root:/')[1].split(':/children')[0]);
    vus.push(chemin);
    return arbre[chemin] ? { ok: true, status: 200, json: async () => ({ value: arbre[chemin] }) } : { ok: false, status: 404 };
  });
  try {
    const f = await fichiersImpots('jeton');
    assert.deepEqual(f.map((x) => x.nom).sort(), ['2026-06-03 - Declaration revenus 2025.pdf', 'Avis.pdf']);
    assert.ok(!vus.includes(`${RACINE_IMPOTS}/Autre`), 'les autres dossiers ne sont pas fouillés');
    const r = await archivesIR('jeton', 2025, { aujourdhui: '2026-12-06', calendrier: CALENDRIER });
    assert.equal(r.declarations.length, 1);
    assert.deepEqual(r.manques.map((m) => m.quoi), ['avis'], 'l’avis rangé hors des dossiers d’archives est signalé manquant');
    assert.equal(archivesAnnee(f, 2026, { aujourdhui: '2028-01-02' }).avis.length, 1, 'avis du dossier « Revenus 2026 »');
  } finally { globalThis.fetch = avant; }
});

test('point 22 : vrais noms du dossier « Déclarations et avis IR 2021-2026 » (relevés le 07/12) : 2021 à 2025 complets ; un accusé de réception n’est jamais la déclaration', () => {
  const d = `${RACINE_IMPOTS}/Déclarations et avis IR 2021-2026`;
  const noms = ['2022 - Avis impot 2022 sur revenus 2021.pdf', '2022-06-08 - Declaration revenus 2021 (1).pdf', '2023 - Avis impot 2023 sur revenus 2022.pdf', '2023-06-05 - Declaration revenus 2022.pdf',
    '2023-06-05 - Declaration revenus fonciers 2022.pdf', '2023-09-29 - Relevé - MAISONS-ALFORT - Perso.pdf', '2024 - Avis impot 2024 sur revenus 2023.pdf', '2024-06-05 - Declaration revenus 2023.pdf',
    '2025 - Avis impot 2025 sur revenus 2024.pdf', '2025-06-04 - Declaration revenus 2024.pdf', '2026 - Avis impot 2026 sur revenus 2025.pdf', '2026-06-03 - Accuse reception teledeclaration revenus 2025.pdf',
    '2026-06-03 - Avis situation declarative 2026 revenus 2025.pdf', '2026-06-03 - Declaration revenus 2025.pdf'];
  const f = noms.map((nom) => ({ nom, dossier: d }));
  for (const an of [2021, 2022, 2023, 2024, 2025]) assert.equal(archivesAnnee(f, an, { aujourdhui: '2026-12-07' }).ok, true, String(an));
  assert.equal(natureFichier('2026-06-03 - Accuse reception teledeclaration revenus 2025.pdf'), null);
  assert.equal(natureFichier('2026-06-03 - Avis situation declarative 2026 revenus 2025.pdf'), null);
  const seulAccuse = f.filter((x) => !/^2026-06-03 - Declaration/.test(x.nom));
  assert.deepEqual(archivesAnnee(seulAccuse, 2025, { aujourdhui: '2026-12-07' }).manques.map((m) => m.quoi), ['declaration'], 'accusé seul = déclaration manquante');
});
