// Lot 51e (étape 51, 23/12/2026) : un test par choix comptable (config/decisions-compta.json) et par règle de classement des sociétés
// (config/classement-entites.json), bloquant en recette. Tableau : tests/regles-choix.json ; essais : tests/aide-pannes.js. Exemples inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { classer } from '../compta/preuves/classement.js';
import { reglesTestees, metriques, RAISONS } from '../scripts/tableau-pro.mjs';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { RACINE, aLancer, ecartsChoix, ecartsEntites, empreinteChoix, empreinteRegle, lancer, panneVue, parPaquets, refusPanne, voitLaPanne } from './aide-pannes.js';

const lire = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(path.join(RACINE, f), 'utf8'));
const CHOIX = lire('config/decisions-compta.json').choix, ENTITES = lire('config/classement-entites.json').entites, T = lire('tests/regles-choix.json');
// seuls choix admis sans test, faute de code : la liste ne s'allonge que par une relecture de ce fichier
const SANS_TEST = ['correction-erreur-comptable', 'correction-erreur-fiscale', 'part-charges-tantiemes'];
// choix découpés en parties (lot 51h-journal) : tout ce que chacun prouve, et les phrases sans code ou qui ne sont pas une règle de calcul. En retirer ou en déplacer une = relecture de ce fichier
const PARTIES = /** @type {Record<string, { essais: string[], sans_code: string[], hors_regle: string[] }>} */ ({
  'lmnp-journal-passage': {
    essais: [
      'chaque ligne de banque est écrite au 512 de son propre compte',
      'ouvert à la date du 1er janvier',
      'ouvert contre le compte de l\'exploitant',
      'ouvert pour le solde imprimé, au centime',
      'soldé à la date du 31 décembre',
      'soldé contre le compte de l\'exploitant',
      'clôture seulement après contrôle avec le relevé',
      'les comptes suivis sont clôturés : aucun 512 au bilan',
      'une opération privée va au 108',
      'un virement interne sans compte en face ne va pas en charge',
      'un virement entre deux comptes suivis ne va pas en charge',
      'l\'ouverture d\'un compte suivi ne va pas en charge',
      'la clôture d\'un compte suivi ne va pas en charge',
      'une opération privée ne va pas en charge',
      'une dépense pas encore imputée va au 471',
      '471 non soldé : dit',
      'les deux côtés du virement passent au 580, qui se solde',
      'virement entre deux comptes suivis au 580',
      'un prélèvement de carte passe par le compte de la carte',
      'chaque achat sort du compte de la carte, qui se solde',
      'un achat par carte est à sa date d\'achat',
      'la date de la facture reliée ne date jamais l\'achat de carte',
      'achat de l\'exercice précédent : écrit au 1er janvier',
      'achat de l\'exercice précédent : contre le 108, jamais une charge',
      'l\'achat sans date lisible est écrit à la date du prélèvement',
      'date d\'achat absente ou postérieure : date du prélèvement, « à prouver »',
      'achats de décembre prélevés en janvier : dits dans les raisons du journal',
      'le journal est toujours rendu « brouillon »',
      'une dépense est écrite à la date de sa ligne de banque',
      'un compte de banque dans les à-nouveaux : aucun à-nouveau écrit'
    ],
    sans_code: [
      'Comptes soldés avant validation :',
      'une dette de carte restant au 31/12 relèverait du 468).',
      'C\'est une date d\'attente, pas la règle : la charge suit la livraison du bien ou l\'exécution du service (PCG art. 322-7), ni le paiement ni la facture.',
      'même s\'il a été livré dans l\'exercice (à reprendre alors à la main)',
      'Avant validation, vérifier sur la pièce les achats proches du 31/12 (livraison) et les services à période (assurance, abonnement, séjour).',
      'Vaut tant qu\'aucun compte bancaire n\'est inscrit au bilan'
    ],
    hors_regle: [
      'Location meublée d\'une personne physique dont les opérations passent par ses comptes personnels, comptes absents du bilan déposé.',
      'Moyen de contrôle interne : aucun texte lu ne parle de comptes « de passage ».',
      'La date retenue pour un achat par carte peut, elle, changer l\'exercice de la charge.',
      'Pour un bien, le BOI-BIC-CHG-10-30-10 § 20 retient l\'achat ferme, quelle que soit la livraison : écart avec le PCG non tranché ici.',
      'le rattachement à l\'année (dettes, créances, stocks, avances) vient des écritures de fin d\'année, hors de cette règle.'
    ]
  },
  'a-nouveaux-bilan-cloture': {
    essais: [
      'chaque compte de bilan est rouvert pour son solde de clôture, débits moins crédits',
      'un solde créditeur est rouvert au crédit',
      'un compte de charge ou de produit n\'est jamais rouvert',
      'un bénéfice est rouvert au 120, pas en report à nouveau',
      'une perte est rouverte au 129, pas en report à nouveau'
    ],
    sans_code: [],
    hors_regle: []
  },
  'repli-prudent': {
    essais: [
      'une dépense dont la pièce manque sort « non déduite »',
      'une dépense qu\'aucune règle ne classe sort « non déduite »',
      'une recette dont la pièce manque est comptée',
      'une recette qu\'aucune règle ne classe est comptée'
    ],
    sans_code: [],
    hors_regle: []
  },
  'lmnp-prorata-jours': {
    essais: [
      'annuité réduite aux jours amortis dans l\'année',
      'les jours vont jusqu\'au 31 décembre',
      'un seul arrondi au centime',
      'départ à la mise en service déclarée, pas à l\'achat (bien entré au tableau dans l\'exercice)',
      'jour de mise en service compris',
      'diviseur 365 ou 366, pas 360',
      'diviseur 366 une année bissextile',
      'dernière dotation = reste à amortir',
      'le montant en 360 jours n\'est jamais la dotation retenue',
      'le reste à amortir part du cumul déposé',
      'année qui suit l\'entrée : cumul déposé gardé, pas recalculé en jours',
      'la dotation déposée est rendue à côté, jamais remplacée'
    ],
    sans_code: [
      'Biens entrés dès 2025 ;'
    ],
    hors_regle: [
      'Cession en cours d\'année : hors de cette règle.'
    ]
  },
  'lmnp-zero-cabinet': {
    essais: [
      'un compte qui n\'a que des à-nouveaux touche la case',
      '2033-B : la cause dit que seul le cabinet donne ce 0',
      'case de la 2033-A sans écriture : jamais « prouvée »',
      'case de la 2033-B sans aucun compte : « lu-cabinet »',
      'case de la 2033-C sans écriture : jamais « prouvée »',
      'case de la 2033-D sans écriture : jamais « prouvée »',
      'total dont une composante n\'a aucun compte : jamais « prouvé »',
      'ouverture égale à l\'an dernier : prouve l\'ouverture seulement (« ouverture-n-1 »)',
      'la colonne fin à 0 ne prend pas le statut de l\'ouverture'
    ],
    sans_code: [
      'tant qu\'une source indépendante (relevés, pièces, papiers du gérant) ne dit pas 0.'
    ],
    hors_regle: [
      'c\'est un élément d\'origine interne, qui ne prouve pas seul la clôture.'
    ]
  }
});
const CODE = ['compta', 'api'].flatMap((d) => fs.readdirSync(path.join(RACINE, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.m?js$/.test(f.name)).map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'utf8'))).join('\n');
const rendue = (/** @type {any} */ l, /** @type {string} */ e, /** @type {any} */ cfg = reglesDe(e)) => classer(l, cfg);

test('51e : chaque choix comptable a sa ligne, à jour ; sans test = liste fermée, et jamais cité dans le code', () => {
  const e = ecartsChoix(CHOIX, T.choix, SANS_TEST, CODE, PARTIES);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(CHOIX.length >= 36, 'aucun choix perdu');
});

test('51e : chaque test nommé réussit sans la panne et échoue avec elle, sur une comparaison', async () => {
  const lignes = aLancer(T.choix), sains = new Map();
  const r = await parPaquets(lignes, 4, (l) => voitLaPanne(l, sains));
  const e = lignes.map((l, i) => r[i] && `${l.id}${l.phrase ? ` › ${l.prouve}` : ''} : ${r[i]}`).filter(Boolean);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(lignes.length >= 89, 'aucune ligne ni partie perdue');
});

test('51e : chaque règle FCI et Chelsy a sa ligne, dans l\'ordre, et son exemple la rend', () => {
  const e = ecartsEntites(ENTITES, T.entites, rendue);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  assert.ok(T.entites.length >= 23, 'aucune règle perdue');
});

test('51e : choix ajouté, retiré, changé, double, sans « non_couvert » ou « sans test » hors liste : vu', () => {
  const ligne = (/** @type {string} */ id) => T.choix.find((/** @type {any} */ l) => l.id === id), C = T.choix.find((/** @type {any} */ l) => l.panne && l.non_couvert).id, S = SANS_TEST[0];
  const avec = (/** @type {(c: any[], l: any[]) => void} */ f, code = '') => { const c = structuredClone(CHOIX), l = structuredClone(T.choix); f(c, l); return ecartsChoix(c, l, SANS_TEST, code, PARTIES); };
  const trouve = (/** @type {any[]} */ xs, /** @type {string} */ id) => xs.find((x) => x.id === id);
  assert.deepEqual(avec(() => {}), []);
  assert.match(avec((c) => { c.push({ id: 'nouveau', choix: 'x' }); }).join(), /^choix nouveau sans ligne .*"empreinte": "[0-9a-f]{16}"$/);
  assert.deepEqual(avec((c) => { c.splice(c.findIndex((x) => x.id === C), 1); }), [`ligne sans choix : ${C}`]);
  for (const k of ['choix', 'source', 'passage', 'date_texte', 'premiere_annee']) assert.match(avec((c) => { trouve(c, C)[k] = 'autre'; }).join(), new RegExp(`^choix ${C} changé`), k);
  assert.deepEqual(avec((c) => { Object.assign(trouve(c, C), { verdict: 'autre', rapport: 'autre', relecteur: 'autre' }); }), [], 'un verdict ne change pas la règle');
  assert.match(avec((_c, l) => { l.push(structuredClone(ligne(C))); }).join(), /ligne en double/);
  assert.match(avec((_c, l) => { delete trouve(l, C).non_couvert; }).join(), /« non_couvert » obligatoire/);
  for (const v of [undefined, '', ' ']) assert.match(avec((_c, l) => { trouve(l, C).prouve = v; }).join(), /« prouve » obligatoire/);
  assert.match(avec((_c, l) => { trouve(l, C).non_couvert = ['']; }).join(), /« non_couvert » obligatoire/);
  assert.match(avec((_c, l) => { const x = trouve(l, C); for (const k of ['test', 'titre', 'panne', 'prouve', 'non_couvert']) delete x[k]; x.sans_test = { raison: 'x', etape: 'y' }; }).join(), /liste fermée/);
  assert.match(avec((_c, l) => { trouve(l, S).sans_test = { raison: '' }; }).join(), /raison et étape/);
  assert.match(avec((_c, l) => { trouve(l, S).test = 'x'; }).join(), /à la fois/);
  assert.match(avec(() => {}, `// règle ${S}`).join(), /cité dans le code/);
  assert.equal(empreinteChoix(trouve(CHOIX, C)), ligne(C).empreinte);
});

test('51h : choix découpé : mot oublié, phrase fausse ou déplacée, partie retirée, mal écrite, en double ou hors liste fermée : vu', () => {
  const D = 'lmnp-journal-passage', avec = (/** @type {(l: any, c: any) => void} */ f, fermees = PARTIES) => { const c = structuredClone(CHOIX), l = structuredClone(T.choix); f(l.find((/** @type {any} */ x) => x.id === D), c.find((/** @type {any} */ x) => x.id === D)); return ecartsChoix(c, l, SANS_TEST, '', fermees).join('\n'); };
  const rang = (/** @type {any} */ l, /** @type {string} */ k) => l.parties.findIndex((/** @type {any} */ p) => p[k]), essai = (/** @type {any} */ l) => l.parties[rang(l, 'panne')];
  assert.equal(avec(() => {}), '');
  const i = T.choix.find((/** @type {any} */ x) => x.id === D).parties.findIndex((/** @type {any} */ p) => p.phrase === 'ouvert au 1er janvier');
  assert.match(avec((l) => { l.parties.splice(i, 1); }), /aucune partie pour « .*ouvert au 1er janvier.* »/);
  assert.match(avec((l) => { l.parties[i].phrase = 'ouvert au 2 janvier'; }), /phrase absente du choix.*« ouvert au 2 janvier »/);
  assert.match(avec((l) => { [l.parties[i], l.parties[i + 1]] = [l.parties[i + 1], l.parties[i]]; }), /phrase absente du choix ou pas dans l'ordre/);
  assert.match(avec((_l, c) => { c.choix += ' Règle ajoutée.'; }), /aucune partie pour « .*Règle ajoutée\. »/);
  // une phrase qui porte plusieurs parties reste couverte si l'une d'elles disparaît : seule la liste fermée le voit
  const [un, deux] = T.choix.find((/** @type {any} */ x) => x.id === D).parties.filter((/** @type {any} */ p) => p.phrase === 'soldé au 31 décembre par le 108');
  assert.ok(un && deux);
  assert.match(avec((l) => { l.parties = l.parties.filter((/** @type {any} */ p) => p.prouve !== un.prouve); }), /liste fermée/);
  for (const v of [[], 'x', null, {}]) assert.match(avec((l) => { l.parties = v; }), /« parties » vide ou mal écrite/);
  assert.match(avec((l) => { l.parties[i] = null; }), /partie mal écrite/);
  for (const k of ['prouve', 'titre', 'test', 'panne', 'phrase']) assert.match(avec((l) => { delete l.parties[i][k]; }), /partie mal écrite/, k);
  assert.match(avec((l) => { l.parties[i].sans_code = { raison: 'x', etape: 'y' }; }), /partie mal écrite/);
  assert.match(avec((l) => { const s = l.parties[rang(l, 'sans_code')]; s.sans_code = { raison: 'x' }; }), /partie mal écrite/);
  assert.match(avec((l) => { const s = l.parties[rang(l, 'hors_regle')]; s.hors_regle = ' '; }), /partie mal écrite/);
  assert.match(avec((l) => { l.parties[i] = { phrase: l.parties[i].phrase, hors_regle: 'x' }; }), /liste fermée/);
  // une phrase entre, une autre sort : même nombre, refusé
  assert.match(avec((l) => { const h = l.parties[rang(l, 'hors_regle')], a = { ...l.parties[i] }; l.parties[i] = { phrase: a.phrase, hors_regle: 'x' }; const p = h.phrase; delete h.hors_regle; Object.assign(h, a, { phrase: p }); }), /liste fermée/);
  assert.match(avec((l) => { l.parties[i].panne = { ...essai(l).panne }; }), /même panne que/);
  assert.match(avec((l) => { l.entiere = true; }), /rien d'autre au premier niveau/);
  assert.match(avec(() => {}, {}), /liste fermée/);
});

test('51h : programme cassé et avalé par le code : jamais une panne vue', () => {
  const tap = (/** @type {string} */ m) => `not ok 1 - x\n  ---\n  error: |-\n    ${m}\n  code: 'ERR_ASSERTION'\n`;
  assert.equal(panneVue(tap('Expected values to be strictly deep-equal:')), true);
  assert.equal(panneVue(tap('Expected values').replace('ERR_ASSERTION', 'ERR_TEST_FAILURE')), false);
  for (const m of ["Cannot read properties of undefined (reading 'x')", 'x is not defined', "Cannot set properties of null (setting 'x')", 'Cannot convert undefined or null to object', 'compte A sans numéro en config', 'x.y is not a function', 'x is not iterable', "Cannot access 'x' before initialization", 'Assignment to constant variable.', 'X is not a constructor', 'Invalid time value', "Unexpected token ')'", 'configuration : compte attendu', 'déclaration du prêt illisible']) assert.equal(panneVue(tap(m)), false, m);
});

test('51e : règle de société ajoutée, retirée, changée, déplacée ou cachée : vue, sans jamais montrer le motif', () => {
  const avec = (/** @type {(e: any, l: any[]) => void} */ f) => { const e = structuredClone(ENTITES), l = structuredClone(T.entites); f(e, l); return ecartsEntites(e, l, (x, ent) => rendue(x, ent, { ...reglesDe(ent), regles: e[ent].regles })); };
  assert.deepEqual(avec(() => {}), []);
  const neuve = { id: 'neuve', libelle: 'zorglub', sens: 'debit', famille: 2, categorie: { type: 'frais' }, source: 'x' };
  const ajout = avec((e) => { e.FCI.regles.push(neuve); });
  assert.match(ajout.join(), /^règle FCI › neuve : sans ligne ; .*"empreinte": "[0-9a-f]{16}"/);
  assert.ok(!ajout.join().includes('zorglub'), 'motif jamais affiché');
  assert.match(avec((e) => { e.CHELSY.regles.pop(); }).join(), /ligne sans règle : CHELSY ›/);
  assert.match(avec((e) => { e.FCI.regles[0].famille = 99; }).join(), /^règle FCI › \S+ changée/);
  assert.match(avec((e) => { e.FCI.regles.push(e.FCI.regles.shift()); }).join(), /déplacée/);
  const cache = avec((e) => { e.CHELSY.regles.unshift({ ...e.CHELSY.regles[0], id: 'neuve', libelle: '.', sens: undefined, comptes: undefined }); });
  assert.ok(cache.some((x) => /son exemple est rendu par neuve/.test(x)), cache.join('\n'));
  assert.match(avec((_e, l) => { l[0].exemple = ['x', 'autre', 'y']; }).join(), /exemple mal écrit/);
  // classement abîmé : sens ignoré, compte ignoré, catégorie perdue
  const abime = (/** @type {(r: any) => any} */ regle, sortie = (/** @type {any} */ x) => x) => ecartsEntites(ENTITES, T.entites, (x, ent) => sortie(rendue(x, ent, { ...reglesDe(ent), regles: ENTITES[ent].regles.map(regle) })));
  assert.match(abime((r) => ({ ...r, sens: undefined })).join(), /rendue malgré le sens inverse/);
  assert.match(abime((r) => ({ ...r, comptes: undefined })).join(), /rendue sur un autre compte/);
  assert.equal(abime((r) => r, (x) => ({ ...x, categorie: null })).length, T.entites.length, 'catégorie perdue : vue pour chaque règle');
  assert.equal(empreinteRegle({ b: 1, a: { d: 2, c: [3] } }), empreinteRegle({ a: { c: [3], d: 2 }, b: 1 }), 'ordre des clés sans effet');
});

test('51e : la panne est posée quelle que soit la façon de lire le fichier (import, require, readFileSync), une seule fois', () => {
  const panne = { fichier: 'config/journal-entites.json', de: '"_source": "', par: '"_source": "PANNE ' };
  const lu = (/** @type {string} */ code) => spawnSync(process.execPath, ['--import', './tests/panne-chargee.mjs', '--input-type=module', '-e', code], { cwd: RACINE, encoding: 'utf8', env: { ...process.env, PANNE: JSON.stringify(panne) } });
  const dire = 'process.stdout.write(x._source.slice(0, 12))';
  for (const [quoi, code] of [
    ['import', `import x from './config/journal-entites.json' with { type: 'json' }; ${dire}`],
    ['require', `import { createRequire } from 'node:module'; const x = createRequire(process.cwd() + '/')('./config/journal-entites.json'); ${dire}`],
    ['readFileSync', `import { readFileSync } from 'node:fs'; const x = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')); ${dire}`],
    ['readFileSync sans encodage', `import fs from 'node:fs'; const x = JSON.parse(fs.readFileSync(new URL('file://' + process.cwd() + '/config/journal-entites.json')).toString()); ${dire}`]
  ]) {
    const r = lu(code);
    assert.equal(r.stderr, 'PANNE POSEE\n', quoi);
    assert.match(r.stdout, /^PANNE (?!PANNE)/, quoi);
  }
});

test('51e : test inutile, absent, double, sauté ou panne qui casse le programme : refusé avec sa raison', async () => {
  const bon = aLancer(T.choix).find((/** @type {any} */ l) => l.id === 'lmnp-prorata-jours' && l.prouve === 'diviseur 365 ou 366, pas 360'), p = bon.panne;
  const dit = async (/** @type {any} */ x, /** @type {RegExp} */ attendu) => assert.match(String(await voitLaPanne({ ...bon, ...x })), attendu);
  await Promise.all([
    dit({ panne: { ...p, de: '/** Part de l\'année', par: '/** Portion de l\'année' } }, /panne non vue/),
    dit({ panne: { ...p, de: 'export function dotationTheorique(', par: 'export function (((' } }, /titre introuvable|casse le programme/),
    dit({ panne: { ...p, de: 'const v = cts(l.valeur), j = joursAmortis(l.debut, an);', par: 'const v = inconnue, j = null;' } }, /casse le programme/),
    dit({ panne: { fichier: 'compta/faits/ca3-entite.js', de: 'option pour les débits : non traitée', par: 'autre' } }, /jamais chargé/),
    dit({ titre: `${bon.titre} x` }, /introuvable/),
    dit({ test: 'tests/inconnu.test.js' }, /fichier de test absent/),
    dit({ test: 'compta/preuves/part-privee.js' }, /mal écrit/)
  ]);
  for (const [x, attendu] of /** @type {[any, RegExp][]} */ ([
    [{ ...p, de: 'morceau inconnu' }, /vu 0 fois/], [{ ...p, de: 'annee' }, /vu \d+ fois/], [{ ...p, par: p.de }, /mal écrite/], [null, /mal écrite/],
    [{ fichier: 'tests/aide-regles.js', de: 'a', par: 'b' }, /non permis/], [{ fichier: 'config/../tests/aide-regles.js', de: 'a', par: 'b' }, /non permis/], [{ fichier: 'config/decisions-compta.json', de: 'a', par: 'b' }, /non permis/],
    [{ fichier: 'compta/preuves/inconnu.js', de: 'a', par: 'b' }, /fichier absent/], [{ fichier: 'compta/preuves/liasse.js', de: "'liasse-10';", par: "'liasse-9';" }, /ligne de version/], [{ fichier: 'compta/preuves/liasse.js', de: "'liasse-10'", par: "'autre'" }, /ligne de version/]
  ])) assert.match(String(refusPanne(x)), attendu);
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-51e-'));
  try {
    const f = path.join(dossier, 'x.test.js');
    fs.writeFileSync(f, "import { test } from 'node:test';\ntest('double', () => {});\ntest('double', () => {});\ntest('saute', { skip: 'données absentes' }, () => {});\ntest('long', async () => { await new Promise((r) => setTimeout(r, 20000)); });\ntest('dièse # et (signes) \\\\ .*', () => {});\n");
    const etats = await Promise.all([['double'], ['saute'], ['long', null, 1500], ['dièse # et (signes) \\ .*']].map(([t, q, ms]) => lancer(f, /** @type {any} */ (t), q, /** @type {any} */ (ms))));
    assert.deepEqual(etats.map((x) => x.etat), ['double', 'saute', 'trop-long', 'ok']);
  } finally { fs.rmSync(dossier, { recursive: true }); }
});

test('51e : métrique 8 du tableau : testés, en partie, sans test ; verte seulement si tout est testé', () => {
  const j = { choix: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, l = { choix: [{ id: 'a', titre: 'x', entiere: true, non_couvert: [] }, { id: 'b', titre: 'x', non_couvert: ['reste'] }], entites: [{ id: 'r' }] }, r = { regles: [{ id: 'q' }, { id: 's' }] };
  const m = reglesTestees(j, l, r);
  assert.deepEqual([m.id, m.vert], ['8', false]);
  assert.match(m.valeur, /3 règles de classement testées/); assert.match(m.valeur, /choix comptables : 1 testés, 1 en partie, 1 sans test \(c\)/); assert.match(m.valeur, /hors config\/decisions-ecarts\.json/);
  assert.equal(reglesTestees({ choix: [{ id: 'a' }] }, l, r).vert, true);
  assert.equal(reglesTestees({ choix: [{ id: 'a' }, { id: 'b' }] }, l, r).vert, false, '« en partie » n\'est jamais « testé »');
  for (const faux of [{}, { entiere: 'true' }, { entiere: true, non_couvert: ['reste'] }]) assert.match(reglesTestees({ choix: [{ id: 'a' }] }, { choix: [{ id: 'a', titre: 'x', non_couvert: [], ...faux }], entites: [{ id: 'r' }] }, r).valeur, /0 testés, 1 en partie/, 'liste vide seule : jamais « testé »');
  // choix découpé en parties : « testé » si tout a son essai ou n'est pas une règle ; jamais sur une liste vide ou une partie sans code
  const E = { phrase: 'p', prouve: 'q', test: 't', titre: 'x', panne: {} }, dit = (/** @type {any} */ parties) => reglesTestees({ choix: [{ id: 'a' }] }, { choix: [{ id: 'a', parties }], entites: [{ id: 'r' }] }, r).valeur;
  assert.match(dit([E, { phrase: 'p', hors_regle: 'r' }]), /1 testés, 0 en partie, 0 sans test/);
  assert.match(dit([E, { phrase: 'p', sans_code: { raison: 'r', etape: '1' } }]), /0 testés, 1 en partie, 0 sans test/);
  for (const faux of [[], 'x', [null], [E, {}], [{ phrase: 'p', hors_regle: 'r' }]]) assert.match(dit(faux), /0 testés, 0 en partie, 1 sans test/);
  for (const abime of [null, {}, { choix: 'x' }]) assert.equal(reglesTestees({ choix: [{ id: 'a' }] }, /** @type {any} */ (abime), r).vert, false, 'tableau abîmé = rouge');
  assert.equal(reglesTestees(j, { choix: [null, { id: 'a', titre: 'x' }], entites: [] }, r).vert, false, 'ligne mal écrite = sans test');
  const vrai = metriques({}).find((x) => x.id === '8');
  assert.deepEqual(vrai, reglesTestees()); assert.ok(vrai.vert || RAISONS()['8'], 'rouge sans raison');
});
