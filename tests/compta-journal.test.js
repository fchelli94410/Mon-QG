// Plan de reconstruction (docs/PLAN-RECONSTRUCTION.md), étapes 2A et 2B : lecteur des relevés, juge, chargement en ajout seul.
// Données FICTIVES (dépôt public, règle 11) : relevés écrits ici dans la mise en page de « pdftotext -layout ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireReleve, jugerReleve, jugerChaine, banqueDuNom, VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { couvertureAnnee, couvreFinAnnee, relevesDuCompte, soldeFinAnnee } from '../compta/preuves/comptes.js';
import { comparerBase, doublonsEntreReleves } from '../compta/preuves/charger.mjs';
import { controlerLecture, chargerReleve, journalDuReleve, etatJournal, SUIVIS } from '../api/_compta_journal.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
// une ligne en colonnes : texte à gauche, montant qui FINIT à la colonne donnée
const col = (/** @type {string} */ gauche, /** @type {string} */ montant, /** @type {number} */ fin) => gauche.padEnd(fin - montant.length) + montant;
const D = 80, C = 100; // fins des mots « Débit » et « Crédit » dans l'en-tête
const ENTETE = 'Date'.padEnd(10) + 'Libellé'.padEnd(D - 5 - 10) + 'Débit' + ' '.repeat(C - 6 - D) + 'Crédit';

function lclFictif({ ancien = '1 000,00', debit = '30,00', credit = '200,50', nouveau = '1 170,50', totD = '30,00', totC = '1 200,50' } = {}) {
  return [
    'RELEVE DE COMPTE du 01.12.2025 au 31.12.2025',
    ENTETE,
    col('        ANCIEN SOLDE', ancien, C),
    col('  03.12  PRLV ASSURANCE FICTIVE', debit, D),
    '         REF 123 FICTIVE',
    '\f' + col('  15.12  VIR LOYER FICTIF', credit, C),
    col('        TOTAUX', totD, D) + ' '.repeat(C - D - totC.length) + totC,
    col('  31.12  SOLDE EN EUROS', nouveau, C)
  ].join('\n');
}

test('2A : relevé fictif lu (soldes, totaux, lignes datées, libellé sur deux lignes) et jugé juste au centime', () => {
  const r = lireReleve(lclFictif(), 'LCL');
  assert.equal(r.ancien, 100000); assert.equal(r.nouveau, 117050); assert.equal(r.au, '2025-12-31');
  assert.deepEqual(r.ops.map((/** @type {any} */ o) => [o.date, o.montant, o.rang, o.page]), [['2025-12-03', -3000, 1, 1], ['2025-12-15', 20050, 2, 2]], 'page lue au saut de page (règle 8)');
  assert.equal(r.ops[0].libelle, 'PRLV ASSURANCE FICTIVE | REF 123 FICTIVE');
  assert.deepEqual(jugerReleve(r), { ok: true, ecarts: [], operations: 2 });
});

test('2A : une ligne mal lue ou un total imprimé différent = écart, sans montant dans la raison', () => {
  const j = jugerReleve(lireReleve(lclFictif({ totD: '31,00' }), 'LCL'));
  assert.equal(j.ok, false);
  assert.ok(j.ecarts.includes('somme des débits ≠ total imprimé'));
  for (const e of j.ecarts) assert.doesNotMatch(e, /\d,\d\d|\d{3}/, 'aucun montant dans la raison (journal public)');
  assert.equal(jugerReleve(lireReleve(lclFictif({ nouveau: '1 170,51' }), 'LCL')).ok, false, 'soldes imprimés incohérents');
});

test('2A : SG et N26 fictifs (dates complètes, colonnes par page, compte principal N26 seulement)', () => {
  const sg = [
    'VOS CONTACTS'.padEnd(100) + 'du 23/11/2025 au 22/12/2025',
    '    Date           Valeur           Nature de l\'opération'.padEnd(70) + 'Débit' + ' '.repeat(15) + 'Crédit',
    '                SOLDE PRÉCÉDENT AU 22/11/2025'.padEnd(85) + '1.000,00',
    col(' 01/12/2025     01/12/2025       CARTE FICTIVE', '12,34', 75),
    col(' 05/12/2025     05/12/2025       VIR PLATEFORME FICTIVE', '112,34', 96),
    '                TOTAUX DES MOUVEMENTS'.padEnd(64) + '12,34' + ' '.repeat(15) + '112,34',
    '                NOUVEAU SOLDE AU 22/12/2025'.padEnd(85) + '+ 1.100,00'
  ].join('\n');
  const r = lireReleve(sg, 'SG');
  assert.deepEqual(r.ops.map((/** @type {any} */ o) => [o.date, o.montant]), [['2025-12-01', -1234], ['2025-12-05', 11234]]);
  assert.equal(jugerReleve(r).ok, true);
  const n26 = [
    '01.12.2025 jusqu\'au 31.12.2025',
    'Achat fictif          02.12.2025    -10,00€',
    'Remboursement fictif  03.12.2025    +5,00€',
    'Ancien solde                 +100,00€',
    'Transactions sortantes        -10,00€',
    'Transactions entrantes         +5,00€',
    'Votre nouveau solde           +95,00€',
    'Sous-compte fictif    04.12.2025    -99,00€'
  ].join('\n');
  const n = lireReleve(n26, 'N26');
  assert.equal(n.ops.length, 2, 'rien après « Ancien solde » (récapitulatif, sous-comptes)');
  assert.equal(jugerReleve(n).ok, true);
});

test('règle 1 et étape 1 : soldes ET périodes enchaînés ; un relevé manquant dont les mouvements s\'annulent est vu', () => {
  const a = { du: '2025-01-01', au: '2025-01-31', ancien: 0, nouveau: 100 }, b = { du: '2025-02-01', au: '2025-02-28', ancien: 100, nouveau: 50 }, c = { du: '2025-03-01', au: '2025-03-31', ancien: 60, nouveau: 0 };
  assert.deepEqual(jugerChaine([b, a]), { ok: true, ruptures: [], trous: [], releves: 2 });
  assert.deepEqual(jugerChaine([a, b, c]).ruptures, [3]);
  const d = { du: '2025-04-01', au: '2025-04-30', ancien: 50, nouveau: 50 }; // mars manque, soldes pourtant égaux
  assert.deepEqual(jugerChaine([a, b, d]), { ok: false, ruptures: [], trous: [3], releves: 3 });
});

test('2A : BRED fictive : année des dates « jj.mm » prise dans l\'en-tête du relevé, opération hors période = écart', () => {
  const bred = (/** @type {string} */ entete, /** @type {string} */ op) => [
    '                           Relevé de comptes',
    entete,
    '',
    ENTETE,
    col('     01.12                 Solde précédent', '100,00', C),
    col(`  ${op}  CARTE FICTIVE`, '10,00', D),
    col('                           Total des mouvements', '10,00', D),
    col('  31.12                    Nouveau solde', '90,00', C),
    'Avis tarifaire du 1er mars 2027'
  ].join('\n');
  const r = lireReleve(bred('                  2 janvier 2026', '15.12'), 'BRED');
  assert.deepEqual([r.du, r.au, r.ops[0].date], ['2025-12-01', '2025-12-31', '2025-12-15']);
  assert.equal(jugerReleve(r).ok, true);
  assert.equal(lireReleve(bred('', '15.12'), 'BRED').au, undefined, 'date hors en-tête jamais prise (avis tarifaire plus bas)');
  const hors = lireReleve(bred('                  2 janvier 2026', '15.10'), 'BRED');
  assert.ok(jugerReleve(hors).ecarts.includes('opération datée hors de la période du relevé'));
});

test('règle 10 : comptes suivis sans numéro complet ; banque du nom ; couverture jusqu\'au relevé qui contient le 31/12', () => {
  for (const c of SUIVIS.comptes) {
    assert.doesNotMatch(c.motif, /\d{5,}/, `${c.id} : aucun numéro de compte complet dans le dépôt`);
    assert.ok(c.debut && 'fin' in c && c.banque && c.dossier);
  }
  assert.equal(banqueDuNom('2025-01-02 - Releve BRED compte 999 n01.pdf'), 'BRED');
  assert.deepEqual(relevesDuCompte({ motif: '^\\d{4}-\\d\\d-\\d\\d - Releve N26 compte 1234\\.pdf$' }, ['2025-02-28 - Releve N26 compte 1234.pdf', 'autre.pdf', '2025-01-31 - Releve N26 compte 1234.pdf']),
    ['2025-01-31 - Releve N26 compte 1234.pdf', '2025-02-28 - Releve N26 compte 1234.pdf']);
  const fins = { 'j1': '2025-12-31', 'j2': '2026-01-05', 'j3': '2026-02-05' };
  assert.deepEqual(couvertureAnnee(['d'], ['j3', 'j1', 'j2'], 2025, (n) => fins[/** @type {'j1'} */ (n)]), ['d', 'j1']);
  // relevé de décembre qui finit le 31/12 : le 1er relevé de l'année suivante est quand même lu (opérations datées de l'année)
  assert.deepEqual(couvertureAnnee(['d12'], ['j1', 'j2'], 2025, (n) => (n === 'd12' ? '2025-12-31' : n === 'j1' ? '2026-01-31' : '2026-02-28')), ['d12', 'j1']);
  assert.deepEqual(couvertureAnnee(['d'], ['j1', 'j2'], 2025, (n) => (n === 'j1' ? '2025-12-31' : n === 'd' ? '2025-12-01' : '2026-02-01')), ['d', 'j1']);
  assert.equal(couvreFinAnnee('2025-12-31', 2025), true); assert.equal(couvreFinAnnee('2025-12-30', 2025), false); assert.equal(couvreFinAnnee(null, 2025), false);
  // relevé de l'année illisible (fin vide) : l'année suivante est lue ; relevé de l'année qui finit après le 31/12 : rien de plus
  assert.deepEqual(couvertureAnnee(['d'], ['j1', 'j2'], 2025, (n) => (n === 'd' ? null : n === 'j1' ? '2026-01-05' : '2026-02-05')), ['d', 'j1']);
  assert.deepEqual(couvertureAnnee(['d'], ['j1'], 2025, (n) => (n === 'd' ? '2026-01-03' : '2026-02-03')), ['d', 'j1']);
  // fin vide dans l'année suivante : la lecture s'arrête (l'écart « fin d'année non couverte » est donné par le chargeur)
  assert.deepEqual(couvertureAnnee(['d'], ['j1', 'j2'], 2025, (n) => (n === 'd' ? '2025-12-01' : n === 'j1' ? null : '2026-02-05')), ['d', 'j1']);
});

const lectureOk = () => { const r = lireReleve(lclFictif(), 'LCL'); return { ...r, empreinte: 'a'.repeat(64), version_lecteur: VERSION_LECTEUR }; };

test('5 bis : ligne sans empreinte de relevé = refus (rouge) ; mauvaise version, montant nul, date ou rang illisibles aussi', () => {
  assert.deepEqual(controlerLecture(lectureOk()), []);
  assert.ok(controlerLecture({ ...lectureOk(), empreinte: '' }).includes('ligne sans empreinte de relevé'));
  assert.ok(controlerLecture({ ...lectureOk(), version_lecteur: 'autre' }).includes('version du lecteur différente de celle du serveur'));
  const l = lectureOk(); l.ops[0] = { ...l.ops[0], montant: 0 };
  assert.ok(controlerLecture(l).some((x) => /montant illisible/.test(x)));
  const p = lectureOk(); p.ops[0] = { ...p.ops[0], page: 0 };
  assert.ok(controlerLecture(p).some((x) => /page/.test(x)), 'ligne sans page = refus (règle 8)');
  const m = lectureOk(); m.ops[1] = { ...m.ops[1], rang: 5, date: null };
  assert.ok(controlerLecture(m).some((x) => /rang/.test(x)) && controlerLecture(m).some((x) => /date illisible/.test(x)));
  assert.deepEqual(controlerLecture(null), ['lecture illisible']);
});

/** OneDrive fictif : un PDF d'un compte suivi, empreinte calculée par le serveur */
function oneDriveFictif(octets, { parent = `/drive/root:/${SUIVIS.racine}/N26/2025`, nom = '2025-12-31 - Releve N26 compte 7040.pdf' } = {}) {
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => (u.endsWith('/content')
    ? new Response(octets)
    : new Response(JSON.stringify({ name: nom, parentReference: { path: parent } }))));
  return () => { globalThis.fetch = avant; };
}

test('2B : chargement en ajout seul : empreinte refaite par le serveur, refus si le PDF a changé ; reprise d\'un chargement coupé', async () => {
  const octets = Buffer.from('pdf fictif');
  const sha = (await import('node:crypto')).createHash('sha256').update(octets).digest('hex');
  const appels = /** @type {any[]} */ ([]);
  /** @type {any[]} */ let releves = []; /** @type {any[]} */ let lignes = []; let couper = false;
  const base = async (/** @type {string} */ c, /** @type {any} */ o = {}) => {
    const t = c.split('?')[0]; appels.push([t, o.method || 'GET']);
    if (o.method === 'POST') { if (t === 'compta_lignes' && couper) throw new Error('base 500'); (t === 'compta_releves' ? releves : lignes).push(...o.body); return null; }
    return t === 'compta_releves' ? releves.map(({ version_code, empreinte, version_lecteur, banque, ...x }) => x) : lignes.map((x) => ({ rang: x.rang }));
  };
  const remettre = oneDriveFictif(octets);
  try {
    const l = { ...lectureOk(), empreinte: sha };
    const args = { at: 'x', compte: 'n26-courant', id: 'i', lecture: l, versionCode: 'abc', base };
    couper = true; // l'en-tête passe, les lignes plantent
    await assert.rejects(chargerReleve(args), /base 500/);
    assert.equal(releves.length, 1); assert.equal(lignes.length, 0);
    couper = false; appels.length = 0;
    assert.deepEqual(await chargerReleve(args), { ok: true, deja: false, ajoutees: 2, operations: 2 }, 'le passage suivant ajoute les lignes manquantes');
    assert.deepEqual(appels.map((a) => a.join(' ')), ['compta_releves GET', 'compta_lignes GET', 'compta_lignes POST'], 'en-tête jamais réécrit');
    assert.ok(appels.every((a) => a[1] !== 'PATCH' && a[1] !== 'DELETE'));
    assert.deepEqual(lignes.map((x) => [x.releve, x.rang, x.page, x.version_lecteur]), [[sha, 1, 1, VERSION_LECTEUR], [sha, 2, 2, VERSION_LECTEUR]]);
    assert.deepEqual(await chargerReleve(args), { ok: true, deja: true, ajoutees: 0, operations: 2 });
    assert.equal(lignes.length, 2, 'rien en double');
    const autre = { ...l, ops: l.ops.map((/** @type {any} */ o) => o), nouveau: l.nouveau };
    releves[0].au = '2025-11-30'; // en-tête en base différent de la lecture : refus, rien ajouté
    assert.deepEqual(await chargerReleve({ ...args, lecture: autre }), { ok: false, refus: ['en-tête déjà en base différent (au)'] });
    const r = await chargerReleve({ ...args, lecture: { ...l, empreinte: 'b'.repeat(64) } });
    assert.deepEqual(r, { ok: false, refus: ['PDF changé depuis la lecture (empreinte différente)'] });
  } finally { remettre(); }
  const r2 = oneDriveFictif(octets, { parent: '/drive/root:/Ailleurs' });
  try { await assert.rejects(chargerReleve({ at: 'x', compte: 'n26-courant', id: 'i', lecture: { ...lectureOk(), empreinte: sha }, versionCode: 'abc', base }), /hors des relevés du compte suivi/); }
  finally { r2(); }
  await assert.rejects(chargerReleve({ at: 'x', compte: 'inconnu', id: 'i', lecture: lectureOk(), versionCode: 'abc', base }), /compte non suivi/);
});

test('11 : juge rejouable : base = relevé ligne à ligne ; lignes sans relevé connu = rouge ; doublons comptés', async () => {
  const l = { ...lectureOk(), compte: 'lcl-courant' };
  const enBase = { releve: { operations: 2, ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, au: l.au, du: l.du, compte: 'lcl-courant' },
    lignes: l.ops.map((/** @type {any} */ o) => ({ compte: 'lcl-courant', page: o.page, rang: o.rang, date_op: o.date, montant: String(o.montant), libelle: o.libelle, version_lecteur: VERSION_LECTEUR })) };
  assert.deepEqual(comparerBase(l, enBase), []);
  enBase.lignes[1].libelle = 'autre';
  assert.deepEqual(comparerBase(l, enBase), ['ligne 2 différente']);
  enBase.lignes[1].libelle = l.ops[1].libelle; enBase.lignes[0].page = 9;
  assert.deepEqual(comparerBase(l, enBase), ['ligne 1 différente'], 'page comparée');
  assert.deepEqual(comparerBase(l, { releve: null, lignes: [] }), ['absent de la base']);
  const base = async (/** @type {string} */ c) => (c.startsWith('compta_releves') ? [{ empreinte: 'a'.repeat(64), operations: 2 }] : [{ releve: 'a'.repeat(64) }, { releve: 'c'.repeat(64) }]);
  assert.deepEqual(await etatJournal(base), { ok: false, tables: true, releves: 1, lignes: 2, sansReleve: 1, attendu: 2 });
  assert.equal((await etatJournal(async () => { throw new Error('base 404 PGRST205 (table du journal absente : docs/schema-compta-journal.sql)'); })).tables, false);
  await assert.rejects(journalDuReleve('pas-une-empreinte'), /empreinte illisible/);
  assert.equal(doublonsEntreReleves([{ empreinte: 'a', ops: [{ date: 'd', montant: 1, libelle: 'x' }] }, { empreinte: 'b', ops: [{ date: 'd', montant: 1, libelle: 'x' }] }]), 1);
});

test('5 bis : tables en ajout seul (déclencheurs UPDATE, DELETE, TRUNCATE), aucun accès public, colonnes = schéma du dépôt', async () => {
  const sql = lire('docs/schema-compta-journal.sql');
  for (const t of ['compta_releves', 'compta_lignes']) {
    assert.match(sql, new RegExp(`before update or delete on ${t} for each row execute function compta_ajout_seul`));
    assert.match(sql, new RegExp(`before truncate on ${t} for each statement execute function compta_ajout_seul`));
    assert.match(sql, new RegExp(`alter table ${t} enable row level security`));
  }
  assert.match(sql, /revoke all on compta_releves, compta_lignes from anon, authenticated/);
  assert.match(sql, /releve text not null check \(releve ~ '\^\[0-9a-f\]\{64\}\$'\)/, 'aucune ligne sans empreinte');
  const { TABLES } = await import('../api/_schema.js');
  for (const t of ['compta_releves', 'compta_lignes']) {
    const bloc = sql.slice(sql.indexOf(`create table if not exists ${t}`), sql.indexOf(');', sql.indexOf(`create table if not exists ${t}`)));
    const cols = [...bloc.matchAll(/^\s{2}([a-z_]+) (?:text|int|bigint|bigserial|date|timestamptz)/gm)].map((m) => m[1]);
    assert.deepEqual(cols, TABLES[/** @type {'compta_lignes'} */ (t)], `${t} : colonnes du SQL = api/_schema.js`);
  }
});

test('11 : robot public sans montant ni libellé ; écriture réservée au robot « Journal de banque » de main ; aucune écriture hors ajout', async () => {
  const robot = lire('compta/preuves/charger.mjs');
  for (const m of robot.matchAll(/console\.log\(`([^`]*)`\)/g)) {
    assert.doesNotMatch(m[1], /montant|libelle|\.ancien|\.nouveau|totD|totC/, `journal public : ${m[1].slice(0, 60)}`);
    for (const e of m[1].matchAll(/\$\{([^}]*erreur[^}]*)\}/g)) assert.match(e[1], /^sansChiffre\(|^l\.erreur$/, `message d'erreur filtré : ${e[1]}`);
  }
  const { sansChiffre } = await import('../compta/preuves/charger.mjs');
  assert.equal(sansChiffre('Unexpected token in JSON at "1 234,56 VIR 0051802111"'), 'Unexpected token in JSON at "… VIR …"');
  const route = lire('api/compta.js');
  assert.match(route, /if \(!\(await vientDeGithub\(req\)\)\) return send\(res, 401/);
  assert.match(route, /job_workflow_ref[^\n]*endsWith\('\/\.github\/workflows\/compta-journal\.yml@refs\/heads\/main'\)\) return send\(res, 403/);
  assert.match(route, /versionCode: String\(pay\.sha/, 'version = commit signé dans le jeton, jamais le corps de la requête');
  const serveur = lire('api/_compta_journal.js');
  assert.doesNotMatch(serveur, /method: '(PATCH|DELETE|PUT)'/);
  const y = lire('.github/workflows/compta-journal.yml');
  assert.match(y, /id-token: write/); assert.match(y, /poppler-utils/); assert.match(y, /compta\/preuves\/charger\.mjs/);
});

test('règle 7 : solde au 31/12 prouvé par deux calculs, écart sinon (données fictives)', () => {
  const r1 = { du: '2024-12-10', au: '2025-01-09', ancien: 1000, nouveau: 1150, ops: [{ date: '2024-12-20', montant: 100 }, { date: '2025-01-05', montant: 50 }] };
  const r2 = { du: '2025-01-10', au: '2025-12-09', ancien: 1150, nouveau: 900, ops: [{ date: '2025-06-01', montant: -250 }] };
  const r3 = { du: '2025-12-10', au: '2026-01-09', ancien: 900, nouveau: 870, ops: [{ date: '2025-12-31', montant: -10 }, { date: '2026-01-02', montant: -20 }] };
  assert.deepEqual(soldeFinAnnee([r3, r1, r2], 2025), { ok: true, solde: 890, debut: 1100 });
  // relevés pile au 31/12 et au 01/01 ; opération du 31/12 imprimée seulement dans le relevé de janvier (avant son début)
  const p1 = { du: '2025-01-01', au: '2025-12-31', ancien: 500, nouveau: 600, ops: [{ date: '2025-03-01', montant: 100 }] };
  const p2 = { du: '2026-01-01', au: '2026-01-31', ancien: 600, nouveau: 570, ops: [{ date: '2026-01-10', montant: -30 }] };
  assert.deepEqual(soldeFinAnnee([p1, p2], 2025), { ok: true, solde: 600, debut: 500 });
  const p2b = { du: '2026-01-01', au: '2026-01-31', ancien: 600, nouveau: 560, ops: [{ date: '2025-12-31', montant: -10 }, { date: '2026-01-10', montant: -30 }] };
  assert.equal(soldeFinAnnee([p1, p2b], 2025).ok, false, 'opération de 2025 lue hors du relevé du 31/12 : écart, jamais un solde faux');
  // mouvement de 2025 lu en double dans un autre relevé : les deux calculs divergent
  const r3b = { ...r3, ops: [...r3.ops, { date: '2025-06-01', montant: -250 }] };
  assert.equal(soldeFinAnnee([r1, r2, r3b], 2025).ok, false);
  assert.equal(soldeFinAnnee([r1, r2], 2025).ecart, 'aucun relevé ne contient le 31/12');
  assert.equal(soldeFinAnnee([r2, r3], 2025).ecart, 'aucun relevé ne contient le 01/01');
  assert.equal(soldeFinAnnee([r1, r2, { ...r3, nouveau: NaN }], 2025).ecart, 'solde imprimé illisible');
});
