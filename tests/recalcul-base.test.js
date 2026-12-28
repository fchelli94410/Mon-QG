// Lot recalcul-base (24/12/2026, docs/lancements/LOT-recalcul-base.json) : passage du robot « Classement » depuis la base, sans OneDrive.
// Données INVENTÉES (dépôt public) ; règles du dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { partsCompletes, recalculerBase } from '../api/_compta_recalcul.js';
import { empreinteDuCode, fichiersDuCode } from '../compta/preuves/empreinte-code.js';
import { compterLignes } from '../compta/preuves/compteur-lignes.js';
import { passageDepuisLaBase } from '../compta/preuves/classement-base.mjs';
import { rangerBanque, chercherBase } from '../api/_compta_base.js';
import { REGLES } from '../api/_compta_faits_classement.js';
import { classementDesRegles } from '../compta/faits/classement.js';
import { rangerTaxeTva, configTaxeTva } from '../api/_compta_faits_taxe.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { ACCES_COMPTA, opAutorisee } from '../api/_compta_acces.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AN = 2025, COMPLET = '2025-12-20T10:00:00.000Z', RECALCUL = '2025-12-24T10:00:00.000Z';
const PE = 'Taxes perçues et versées par Abritel | ', PV = 'Taxes perçues et versées par vous | ';
const COLONNES_ABRITEL = ['N° de propriété', 'N° de réservation', "Date d'arrivée", 'Date de départ', 'Nombre de nuits', 'Nom de la juridiction', 'Niveau de juridiction', 'Type de taxe', `${PE}Taxes envoyées à Abritel`, `${PE}Devise`, `${PE}Taxes versées par Abritel`, `${PE}Devise locale`,
  `${PV}Taxes qui vous sont envoyées`, `${PV}Devise`, `${PV}Taxes versées par vous*`, `${PV}Devise locale`];
const JOURNAL = [
  { compte: 'BQ1', releve: 'e1', rang: 1, date: '2025-02-03', montant: -4200, libelle: 'PRLV FICTIF EAU' }, // inventé
  { compte: 'BQ1', releve: 'e1', rang: 2, date: '2025-02-05', montant: 9000, libelle: `VIR FICTIF ${'long '.repeat(150)}` }, // inventé ; plus de 500 signes
  { compte: 'BQ1', releve: 'e2', rang: 1, date: '2025-06-30', montant: -3000, libelle: 'PRLV DEPENSES CARTE' }, // inventé
  { compte: 'BQ1', releve: 'e9', rang: 1, date: '2026-01-04', montant: -100, libelle: 'EXERCICE SUIVANT' } // inventé
];
const brute = (/** @type {string} */ id, /** @type {any} */ l, plus = {}) => ({ id, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, ...plus });
const LIGNES = [brute('BQ1|e1|1#0', JOURNAL[0]), brute('BQ1|e1|2#0', JOURNAL[1], { libelle: JOURNAL[1].libelle.slice(0, 500) }),
  brute('BQ1|e2|1#1', JOURNAL[2], { date_achat: '2025-06-10', montant: -1000, libelle: 'CB CARREFOUR FICTIF' }),
  brute('BQ1|e2|1#2', JOURNAL[2], { date_achat: '2025-06-12', montant: -2000, libelle: 'CB QUINCAILLERIE FICTIVE' })]
  .map((l) => { const c = classementDesRegles(l, REGLES.cfg, REGLES.sources); return { ...l, regle: c.regle, type: c.type, pcg: c.pcg, bien: c.bien }; });

/** base après un passage complet @param {any[]} [lignes] @param {any[]} [journal] */
async function apresComplet(lignes = LIGNES, journal = JOURNAL) {
  const etat = { journal }, depot = Object.assign(depotMemoire([]), { faits: creerFaits(stockageMemoire()), journalBanque: async () => ({ ok: true, lignes: etat.journal }) });
  await rangerBanque({ an: AN, lignes }, { depot, porte: async () => ({}), maintenant: () => COMPLET });
  return { depot, etat };
}
const d = (/** @type {any} */ depot, plus = {}) => ({ depot, porte: async () => ({}), maintenant: () => RECALCUL, code: () => 'c1', ...plus });
const banque = (/** @type {any} */ depot) => depot.etat.get(`base-banque:${AN}`);
const refuse = async (/** @type {any} */ depot, /** @type {string} */ code, b = { an: AN, code: 'c1' }, plus = {}) => {
  const avant = JSON.stringify([...depot.etat]);
  const r = await recalculerBase(b, d(depot, plus));
  assert.deepEqual([r.ok, r.code], [false, code]);
  assert.equal(JSON.stringify([...depot.etat]), avant, 'rien écrit');
  return r;
};

test('mêmes règles : mêmes lignes, même jeu « classement » que le passage complet ; date du dernier passage complet gardée, deux fois de suite', async () => {
  const { depot } = await apresComplet(), avant = banque(depot).lignes, jeu = (await depot.faits.jeuActif('classement', AN)).cle;
  for (let i = 0; i < 2; i++) {
    const r = await recalculerBase({ an: AN, code: 'c1' }, d(depot));
    assert.deepEqual([r.ok, r.lignes, r.classement.deja, r.releves_lus_le], [true, 4, true, COMPLET]);
    assert.deepEqual([banque(depot).lignes, banque(depot).maj, banque(depot).releves_lus_le], [avant, RECALCUL, COMPLET]);
  }
  assert.equal((await depot.faits.jeuActif('classement', AN)).cle, jeu);
  const vu = await chercherBase({ table: 'banque', an: AN }, { depot, faits: depot.faits });
  assert.deepEqual([vu.maj, vu.releves_lus_le], [RECALCUL, COMPLET]);
});

test('base d’avant ce lot (sans date de passage complet) : sa date d’écriture en tient lieu', async () => {
  const { depot } = await apresComplet();
  delete banque(depot).releves_lus_le;
  assert.equal((await recalculerBase({ an: AN, code: 'c1' }, d(depot))).releves_lus_le, COMPLET);
});

test('règles changées depuis le dernier passage : la ligne prend celles du dépôt ; achats de carte gardés', async () => {
  const { depot } = await apresComplet(LIGNES.map((l) => ({ ...l, regle: 'ancienne', type: 'lmnp', pcg: '606100', bien: 'ancien' })));
  const r = await recalculerBase({ an: AN, code: 'c1' }, d(depot));
  assert.equal(r.ok, true);
  assert.deepEqual(banque(depot).lignes.map((/** @type {any} */ l) => [l.id, l.date_achat ?? null, l.montant, l.regle, l.type, l.pcg, l.bien]), LIGNES.map((l) => [l.id, /** @type {any} */ (l).date_achat ?? null, l.montant, l.regle, l.type, l.pcg, l.bien]));
  assert.ok(LIGNES.some((l) => l.regle), 'une ligne au moins suit une règle du dépôt');
  assert.equal(r.sans_regle, LIGNES.filter((l) => !l.regle).length);
});

test('journal de banque changé (ligne ajoutée, disparue, montant, date, libellé, montant de la carte) : refus, rien écrit', async () => {
  const cas = /** @type {[any[], number, number][]} */ ([
    [[...JOURNAL, { ...JOURNAL[0], rang: 7 }], 0, 1], [JOURNAL.slice(1), 1, 0],
    ...[{ montant: -4300 }, { date: '2025-02-04' }, { libelle: 'AUTRE' }].map((x) => [[{ ...JOURNAL[0], ...x }, ...JOURNAL.slice(1)], 1, 0]), // inventé
    [JOURNAL.map((l) => (l.releve === 'e2' ? { ...l, montant: -3100 } : l)), 2, 0]]); // inventé
  for (const [journal, differentes, nouvelles] of cas) {
    const { depot, etat } = await apresComplet();
    etat.journal = journal;
    const r = await refuse(depot, 'journal-change');
    assert.deepEqual([r.differentes, r.nouvelles], [differentes, nouvelles]);
  }
});

test('lecture vide, partielle ou en panne, base absente, année fausse, sauvegarde trop vieille : jamais d’écriture', async () => {
  const { depot, etat } = await apresComplet();
  etat.journal = [];
  await refuse(depot, 'journal-illisible');
  await assert.rejects(recalculerBase({ an: AN, code: 'c1' }, d(depot, { journal: async () => { throw new Error('panne'); } })), /panne/);
  etat.journal = JOURNAL;
  await refuse(depot, 'annee-illisible', { an: 0, code: 'c1' });
  const avant = JSON.stringify([...depot.etat]);
  await assert.rejects(recalculerBase({ an: AN, code: 'c1' }, d(depot, { porte: async () => { throw new Error('sauvegarde trop vieille'); } })), /trop vieille/);
  assert.equal(JSON.stringify([...depot.etat]), avant);
  await refuse(Object.assign(depotMemoire([]), { faits: depot.faits, journalBanque: depot.journalBanque }), 'base-absente');
});

test('parts d’une carte : #0 seul ou 1 à n, sans trou ni double', async () => {
  for (const [ids, bon] of /** @type {[string[], boolean][]} */ ([[['a#0'], true], [['a#2', 'a#1', 'b#0'], true], [['a#1', 'a#3'], false], [['a#1', 'a#1'], false], [['a#0', 'a#1'], false], [['a#0', 'a#0'], false], [['a'], false]])) assert.equal(partsCompletes(ids), bon, ids.join());
  const { depot } = await apresComplet([LIGNES[0], LIGNES[1], LIGNES[2], { ...LIGNES[3], id: 'BQ1|e2|1#3' }]);
  await refuse(depot, 'parts-incompletes');
});

test('code du serveur différent de celui du robot, ou illisible : refus', async () => {
  const { depot } = await apresComplet();
  await refuse(depot, 'code-different', { an: AN, code: 'c2' });
  await refuse(depot, 'code-different', /** @type {any} */ ({ an: AN }));
  await refuse(depot, 'code-inconnu', undefined, { code: () => { throw new Error('ENOENT'); } });
});

test('empreinte du code : change avec tout module ou réglage de l’appli, pas avec un programme de robot ni les réglages privés générés', () => {
  const r = mkdtempSync(join(tmpdir(), 'code-'));
  try {
    for (const x of ['api/auth', 'compta/faits', 'compta/preuves', 'config', 'pc/node_modules', 'public', 'robots']) mkdirSync(join(r, x), { recursive: true });
    const lus = ['api/_liasse_is.js', 'api/auth/login.js', 'compta/ecarts-acceptes.json', 'compta/faits/classement.js', 'compta/preuves/liasse.js', 'config/classement.json', 'pc/sites.mjs', 'public/dominos.js', 'robots/regles.mjs'];
    for (const f of [...lus, 'pc/node_modules/x.json', 'api/_prive_genere.json', 'compta/preuves/robot.mjs']) writeFileSync(join(r, f), '1');
    assert.deepEqual(fichiersDuCode(r), lus);
    const vues = new Set([empreinteDuCode(r)]);
    for (const f of ['api/_prive_genere.json', 'compta/preuves/robot.mjs']) { writeFileSync(join(r, f), '2'); vues.add(empreinteDuCode(r)); }
    assert.equal(vues.size, 1);
    for (const f of lus) { writeFileSync(join(r, f), '2'); vues.add(empreinteDuCode(r)); }
    assert.equal(vues.size, 1 + lus.length);
    rmSync(join(r, 'config'), { recursive: true });
    assert.throws(() => empreinteDuCode(r));
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('empreinte du code : contient tout ce que les trois opérations importent', () => {
  const dans = new Set(fichiersDuCode()), vus = new Set(), aVoir = ['api/_compta_recalcul.js', 'api/_compta_faits_taxe.js', 'api/_compta_journal_lmnp.js'];
  /** @type {string[]} */ const oublies = [];
  for (let f = aVoir.pop(); f; f = aVoir.pop()) {
    if (vus.has(f)) continue;
    vus.add(f);
    if (!dans.has(f)) { oublies.push(f); continue; }
    if (f.endsWith('.js')) for (const m of lire(f).matchAll(/(?:from|import|import\(|req(?:uire)?\(|URL\()\s*'(\.\.?\/[^']+\.(?:js|mjs|json))'/g)) aVoir.push(posix.join(posix.dirname(f), m[1]));
  }
  assert.ok(vus.has('api/_liasse_is.js') && vus.has('compta/ecarts-acceptes.json') && vus.size > 60, `${vus.size} fichiers suivis`);
  assert.deepEqual(oublies.filter((f) => f !== 'api/_prive_genere.json'), [], 'seuls les réglages privés, générés chez chacun, sont hors de l’empreinte');
});

test('exceptions d’une ligne comptées avec les règles du dépôt', async () => {
  const { depot } = await apresComplet(), regle = { id: 'essai-exception', libelle: '^PRLV FICTIF EAU', sens: 'debit', categorie: { type: 'perso', exception: true, raison: 'inventé' } };
  REGLES.cfg.regles.unshift(regle);
  try { assert.equal((await recalculerBase({ an: AN, code: 'c1' }, d(depot))).exceptions, 1); } finally { REGLES.cfg.regles.shift(); }
  assert.equal((await recalculerBase({ an: AN, code: 'c1' }, d(depot))).exceptions, 0);
});

test('taxe de séjour depuis la base : aucun appel à OneDrive, marque « liste reprise » ; refus sans jeu, liste ou lecteur changés ; le passage complet retire la marque', async () => {
  const q = (/** @type {any[]} */ c) => c.map((x) => `"${x}"`).join(';');
  const rapport = '\uFEFF' + [q(COLONNES_ABRITEL), q(['900', 'HA-1', '6 janvier 2025', '9 janvier 2025', 3, 'Ville', 'CITY', 'Taxe', '6.00', 'EUR', '6.00', 'EUR', '0.00', 'EUR', '0.00', 'EUR'])].join('\r\n') + '\r\n'; // inventé
  /** @type {any[]} */ const lus = [];
  const memoire = creerFaits(stockageMemoire()), vraie = configTaxeTva();
  const faits = /** @type {any} */ ({ ...memoire, faitsDuDoc: async (/** @type {string} */ type, /** @type {string} */ doc, /** @type {any} */ o) => { const r = await memoire.faitsDuDoc(type, doc, o); lus.push([type, doc, r.length]); return r; } });
  const config = /** @type {any} */ ({ ...vraie, lecture: { ...vraie.lecture, proprietes: { 900: vraie.biens[0].id } }, pieces: { sources: [{ id: 's1', sorte: 'taxe-abritel', plateforme: 'abritel', dossier: 'D', motif: 'csv$' }] } });
  const interdit = async () => { throw new Error('OneDrive appelé'); };
  let t = 0;
  const base = (cfg = config) => rangerTaxeTva(AN, { faits, config: cfg, base: true, lister: interdit, telecharger: interdit, maintenant: new Date(Date.parse(COMPLET) + 1000 * ++t) });
  const complet = (cfg = config) => rangerTaxeTva(AN, { faits, config: cfg, at: 'j', lister: async () => [{ id: 'X', nom: 'x.csv', modifie: '2026-01-01' }], telecharger: async () => Buffer.from(rapport), maintenant: new Date(Date.parse(COMPLET) + 1000 * ++t) });
  const jeu = async () => (await faits.jeuActif('taxe-tva', AN)).valeur;
  assert.match(/** @type {any} */ (await base()).erreur, /passage complet nécessaire/);
  assert.equal(await faits.jeuActif('taxe-tva', AN), null);
  await complet();
  const pieces = (await jeu()).entrees.pieces;
  assert.deepEqual([pieces.length, pieces[0].illisible], [1, null]);
  assert.equal((await faits.faitsDuDoc('taxe-abritel', pieces[0].doc)).length, 1);
  assert.equal(/** @type {any} */ (await base()).deja, true, 'rien de changé : rien écrit');
  // un réglage hors pièces a changé : recalcul avec les pièces du jeu
  const cfg2 = { ...config, taxe: { ...config.taxe, manque: 'autre phrase' } };
  lus.length = 0;
  assert.equal(/** @type {any} */ (await base(cfg2)).deja, false);
  assert.deepEqual(lus, [['taxe-abritel', pieces[0].doc, 1]], 'les faits de la pièce sont relus en base');
  assert.deepEqual([(await jeu()).entrees.liste_reprise, (await jeu()).entrees.pieces], [true, pieces]);
  const repris = await jeu();
  assert.equal(/** @type {any} */ (await complet(cfg2)).deja, false);
  const relu = await jeu();
  assert.equal(relu.entrees.liste_reprise, undefined);
  assert.deepEqual({ ...repris, entrees: { ...repris.entrees, liste_reprise: undefined } }, { ...relu, entrees: { ...relu.entrees, liste_reprise: undefined } }, 'même jeu que le passage complet, à la marque près');
  assert.equal(/** @type {any} */ (await complet(cfg2)).deja, true, 'puis plus rien à écrire');
  assert.equal(/** @type {any} */ (await base({ ...config, pieces: { sources: [] } })).ok, false, 'liste de sources changée');
  // lecteur changé depuis le jeu
  const j = await jeu(), autres = creerFaits(stockageMemoire());
  const ancien = { jeuActif: async (/** @type {string} */ id) => (id === 'taxe-tva' ? { cle: 'k', valeur: { ...j, entrees: { ...j.entrees, pieces: [{ ...pieces[0], version: 'vieux' }] } } } : null), ajouter: interdit, lire: autres.lire, faitsDuDoc: autres.faitsDuDoc };
  assert.equal(/** @type {any} */ (await rangerTaxeTva(AN, { faits: /** @type {any} */ (ancien), config: cfg2, base: true })).ok, false);
});

test('robot : trois opérations dans l’ordre, dit ce qui n’est pas relu, jamais « OK » ; refus ou jeu en erreur = la suite ne part pas', async () => {
  const bon = { ok: true, lignes: 100, pieces: 1, reliees: 1, sans_lien: 0, sans_regle: 0, exceptions: 5, releves_lus_le: COMPLET, classement: { ecrites: 0, deja: true, lignes: 100, a_prouver: 0, sans_classement: 0 }, compteur_lignes: compterLignes([{ id: 'a', montant: -1, regle: 'r', type: 'perso' }], []) };
  const cfg = { regles: [] };
  const passer = async (/** @type {any} */ bb) => {
    /** @type {string[]} */ const ops = [], dits = [];
    const n = await passageDepuisLaBase(AN, { cfg, code: 'c1', dire: (t) => dits.push(t), appel: async (q, c) => { ops.push(q); if (q === 'op=recalculbase') { assert.deepEqual(c, { an: AN, code: 'c1' }); return bb; } return { ok: true, couples: 1, code: 'x' }; } });
    return { n, ops, texte: dits.join('\n') };
  };
  const r = await passer(bon), suite = ['op=recalculbase', `op=facturesbase&an=${AN}`, `op=taxefaits&base=1&an=${AN}`, `op=journallmnp&an=${AN}`];
  assert.deepEqual(r.ops, suite);
  assert.match(r.texte, /DEPUIS LA BASE, incomplet[\s\S]*relevés lus le 2025-12-20/);
  for (const x of ['relevés de banque', 'relevés de taxe des plateformes', 'cartes à débit différé', 'papiers', 'scans', 'FEC du cabinet', 'liasse déposée', 'comptes face au FEC', 'virements internes', 'registre des écarts', 'ouverture de l’année suivante inchangée']) assert.ok(r.texte.includes(x), x);
  assert.doesNotMatch(r.texte, /\bOK\b/);
  for (const mauvais of [{ ok: false, code: 'journal-change', erreur: 'recalcul refusé (journal-change)', differentes: 2, nouvelles: 1 }, { ...bon, classement: undefined, erreur_jeu: 'panne' }]) {
    const x = await passer(mauvais);
    assert.deepEqual(x.ops, suite.slice(0, 1));
    assert.ok(x.n > r.n, 'bloquant de plus');
    assert.match(x.texte, /pas lancés/);
  }
  assert.match((await passer({ ok: false, code: 'journal-change', erreur: 'x', differentes: 2, nouvelles: 1 })).texte, /2 ligne\(s\) différente\(s\), 1 nouvelle/);
  for (const plus of [{ sans_regle: 1 }, { exceptions: 6 }, { erreur_liasse: 'x' }, { erreur_fin: 'x' }, { erreur_ecarts: 'x' }, { erreur_acquisitions: 'x' }]) assert.equal((await passer({ ...bon, ...plus })).n, r.n + 1, JSON.stringify(plus));
});

test('accès et réglage du robot : robot « Classement » seul, avant la demande de jeton OneDrive, à la main, adresse écrite, sans couper un passage', () => {
  assert.ok(Object.hasOwn(ACCES_COMPTA, 'recalculbase'));
  for (const [wf, bon] of /** @type {[string, boolean][]} */ ([['classement', true], ['journal', false], ['intermediaires', false], ['garde', false]])) assert.equal(opAutorisee('recalculbase', `x/y/.github/workflows/compta-${wf}.yml@refs/heads/main`), bon, wf);
  const route = lire('api/compta.js'), jeton = route.indexOf('jetonServeur(');
  for (const op of ["op === 'recalculbase'", "u.get('base') === '1'", "op === 'journallmnp'"]) { const i = route.indexOf(op); assert.ok(i > 0 && i < jeton, op); }
  const y = lire('.github/workflows/compta-classement.yml').split('\n  # lot nuit-legere-1')[0]; // la tâche de nuit : tests/nuit-legere-1.test.js
  assert.match(y, /depuis_la_base:[\s\S]*?type: choice\n\s+options: \['non', 'oui'\]\n\s+default: 'non'/);
  assert.match(y, /cancel-in-progress: .*inputs\.depuis_la_base != 'oui'/);
  assert.match(y, /^ {8}if: inputs\.depuis_la_base == 'oui'\n {8}env:\n {10}MONQG_URL: https:\/\/[a-z.-]+ /m); // l'adresse du secours, sur la seule étape « depuis la base »
  assert.equal((y.match(/MONQG_URL:/g) || []).length, 2);
  assert.match(y, /^ {6}MONQG_URL: \$\{\{ vars\.MONQG_URL \}\}/m);
  assert.match(y, /if: inputs\.depuis_la_base != 'oui'\n\s+env:\n\s+OCR2_PYTHON/);
});
