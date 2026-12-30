// Lot « robot incrémental » (21/12/2026 ; « pourquoi ton robot il met 2 heures à chaque fois ») : le robot « Classement » range en
// base ce qu'il a lu (pièces des biens, pièces jointes des mails) et fouillé (mails), et ne relit au passage suivant que le
// nouveau, le modifié ou ce dont la version de lecture a changé. Le résultat d'un passage avec mémoire = celui d'un passage sans
// mémoire (--sans-cache). Données INVENTÉES (dépôt public) : noms, montants, textes et identifiants fictifs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { repondreCacheRobot, PREFIXE } from '../api/_compta_cache_robot.js';
import { creerCache, cleFouille, cleLecture, clePJ, extraits, fouilleRangeable, sha256, versionDe } from '../compta/preuves/cache-robot.js';
import { etapePieces } from '../compta/preuves/pieces-classement.mjs';
import { lirePieceJointe } from '../compta/preuves/pj.js';
import { opAutorisee } from '../api/_compta_acces.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

/** dépôt qg_etat en mémoire (forme de depotSupabase) */
function depotMemoire() {
  const m = new Map();
  return { m, async etatPlusieurs(/** @type {string[]} */ cles) { return new Map(cles.map((c) => [c, m.has(c) ? structuredClone(m.get(c)) : null])); }, async etatEcrirePlusieurs(/** @type {[string, any][]} */ ps) { for (const [c, v] of ps) m.set(c, structuredClone(v)); } };
}
const porte = async () => ({ ok: true });
const SHA_A = 'a'.repeat(64), SHA_B = 'b'.repeat(64);

// ---------- serveur : op cacherobot, schéma fermé ----------
test('op cacherobot : rangement puis lecture ; clé ou champ inconnu refusé ; valeur absente = null', async () => {
  const depot = depotMemoire(), o = { depot, porte };
  const lec = { v: 'v1', texte: 'Total 12,34 // inventé', relues: 0, nonLues: 0 };
  const e = await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_A}`, valeur: lec }, { cle: `pdf:${SHA_B}`, valeur: { ...lec, autre: 1 } }, { cle: 'pdf:xyz', valeur: lec }] }, o);
  assert.deepEqual([e.ok, e.ecrites, e.refusees, e.secrets], [true, 1, 2, 0]);
  const l = await repondreCacheRobot({ mode: 'lire', genre: 'lecture', cles: [`pdf:${SHA_A}`, `pdf:${SHA_B}`] }, o);
  assert.deepEqual(l.valeurs, [lec, null]);
  assert.equal(depot.m.has(`${PREFIXE}lecture:pdf:${SHA_A}`), true);
  // corps illisible, genre inconnu, clé hors forme : refus sans rien lire
  assert.equal((await repondreCacheRobot({ mode: 'lire', genre: 'autre', cles: [] }, o)).ok, false);
  assert.equal((await repondreCacheRobot({ mode: 'lire', genre: 'pj', cles: ['../x'] }, o)).ok, false);
  assert.equal((await repondreCacheRobot({ mode: 'lire', genre: 'pj', cles: [], de: 1 }, o)).ok, false);
  assert.equal((await repondreCacheRobot({ mode: 'effacer', genre: 'pj' }, o)).ok, false);
});

test('op cacherobot : un texte qui contient un secret n’est jamais rangé (relu au passage suivant)', async () => {
  const depot = depotMemoire();
  const r = await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_A}`, valeur: { v: 'v1', texte: 'mot de passe : abcd1234 // inventé', relues: 0, nonLues: 0 } }] }, { depot, porte, cle: null });
  assert.deepEqual([r.ecrites, r.secrets], [0, 1]); // sans clé du serveur ; avec clé : rangé chiffré (tests/compta-cache-robot-2.test.js)
  assert.equal(depot.m.size, 0);
});

test('op cacherobot : une pièce des biens déjà lue au lot 14 (piece-robot:<id>) est retrouvée sans téléchargement', async () => {
  const depot = depotMemoire();
  depot.m.set('piece-robot:ID1', { sha: SHA_A, modifie: '2025-03-05T10:00:00Z', le: '2026-12-20T00:00:00Z' });
  const r = await repondreCacheRobot({ mode: 'lire', genre: 'fichier', cles: ['ID1', 'ID2'] }, { depot, porte });
  assert.deepEqual(r.valeurs, [{ sha: SHA_A, modifie: '2025-03-05T10:00:00Z' }, null]);
});

test('op cacherobot : réservée au robot « Classement » (table d’accès et garde du handler)', () => {
  const ref = (/** @type {string} */ wf) => `x/y/.github/workflows/${wf}@refs/heads/main`;
  assert.equal(opAutorisee('cacherobot', ref('compta-classement.yml')), true);
  for (const wf of ['compta-journal.yml', 'compta-intermediaires.yml', 'compta-garde.yml', 'recette.yml']) assert.equal(opAutorisee('cacherobot', ref(wf)), false, wf);
  assert.match(lire('api/compta.js'), /op === 'cacherobot'[^\n]*\n[^\n]*\n[^\n]*compta-classement\\\.yml@refs\\\/heads\\\/main/);
  // chaque op appelée par les modules du robot est permise à son workflow
  for (const f of ['compta/preuves/pieces-classement.mjs', 'compta/preuves/cache-robot.js']) {
    for (const m of lire(f).matchAll(/op=([a-z]+)/g)) assert.equal(opAutorisee(m[1], ref('compta-classement.yml')), true, `${f} › op=${m[1]}`);
  }
});

// ---------- robot : fouille rangeable ----------
test('fouille rangée seulement fenêtre close et sans cause passagère', () => {
  assert.equal(fouilleRangeable({ mails: 1, avecMontant: 0, complet: true }, '2025-03-20', '2025-03-21'), true);
  assert.equal(fouilleRangeable({ mails: 1, avecMontant: 0, complet: true }, '2025-03-20', '2025-03-20'), false, 'fenêtre encore ouverte : un mail peut arriver');
  assert.equal(fouilleRangeable({ complet: false, causes: { 'mail joint ou lien en ligne': 1 } }, '2025-03-20', '2026-01-01'), true);
  assert.equal(fouilleRangeable({ complet: false, causes: { 'recherche coupée': 1 } }, '2025-03-20', '2026-01-01'), false, 'relecture 2 (GRAVE) : serveur sans « coupes: taille » (coupure par le temps confondue) = passagère ; lot robot-cache-2 : tests/compta-cache-robot-2.test.js');
  for (const c of ['temps', 'erreur Outlook (429)', 'pièces jointes injoignables', 'ligne illisible']) assert.equal(fouilleRangeable({ complet: false, causes: { [c]: 1 } }, '2025-03-20', '2026-01-01'), false, c);
});

test('version : un octet changé dans une source change la version', () => {
  assert.notEqual(versionDe({ textes: ['a'] }), versionDe({ textes: ['b'] }));
  assert.equal(versionDe({ textes: ['a'] }), versionDe({ textes: ['a'] }));
  assert.match(versionDe({ fichiers: [new URL('../compta/preuves/pj.js', import.meta.url)] }), /^[0-9a-f]{16}$/);
});

test('version : seul le code qui lit compte (autre fonction du fichier changée = même version) ; nom introuvable = fichier entier', () => {
  const src = 'const A = 1;\nexport function lire(x) {\n  return x + A;\n}\nfunction autre() {\n  return 2;\n}\n';
  const v = extraits(src, ['A', 'lire']);
  assert.equal(v, 'const A = 1;\nexport function lire(x) {\n  return x + A;\n}');
  assert.equal(extraits(src.replace('return 2', 'return 3'), ['A', 'lire']), v);
  assert.notEqual(extraits(src.replace('x + A', 'x - A'), ['A', 'lire']), v);
  assert.equal(extraits(src, ['absente']), src);
  const relier = lire('compta/preuves/relier.js');
  for (const n of ['lettresDe', 'relireParOcr', 'texteDExport', 'COMMUNS', 'sansAccent', 'motsDuLibelle', 'MT', 'montantsDuTexte']) assert.notEqual(extraits(relier, [n]), relier, `${n} trouvée dans relier.js`);
});

// ---------- robot : étape « pièces » de bout en bout, sur un monde inventé ----------
const AN = 2025;
/** monde inventé : pièces des biens (PDF = texte en clair), fichiers au nom non daté, mails et pièces jointes */
function monde() {
  const fichiers = new Map([
    ['B1', { dossier: 'BienA', nom: '2025-03 - Fournisseur Alpha - Facture.pdf', modifie: '2025-03-05T10:00:00Z', contenu: 'Fournisseur Alpha SA facture total 45,95 EUR // inventé' }],
    ['B2', { dossier: 'BienB', nom: '2025-06 - Beta - Facture.pdf', modifie: '2025-06-05T10:00:00Z', contenu: 'Beta services total 120,00 EUR // inventé' }],
    ['B3', { dossier: 'BienA', nom: '2025-09 - Scan.pdf', modifie: '2025-09-05T10:00:00Z', contenu: '' }],
    ['H1', { dossier: 'BienA', nom: 'releve.csv', modifie: '2025-10-01T10:00:00Z', contenu: 'date;montant\n2025-10-01;77,70\n' }],
    ['H2', { dossier: 'BienB', nom: 'ticket.png', modifie: '2025-10-02T10:00:00Z', contenu: 'IMG Ticket Gamma total 9,99 // inventé' }],
  ]);
  const pjs = new Map([['M1|P1', 'Facture Delta total 33,30 EUR // inventé'], ['M2|P2', 'Commande Epsilon 18,00 // inventé']]);
  return { fichiers, pjs };
}
const attendues = [
  { id: 'L1#0', date: '2025-03-10', montant: -4595, libelle: 'PRLV FOURNISSEUR ALPHA', regle: 'r1' }, // inventé
  { id: 'L2#0', date: '2025-06-10', montant: -12000, libelle: 'CB BETA', regle: 'r2' }, // inventé
  { id: 'L3#0', date: '2025-04-10', montant: -3330, libelle: 'CB DELTA', regle: 'r3' }, // inventé
  { id: 'L4#0', date: '2025-05-10', montant: -999, libelle: 'CB GAMMA', regle: 'r3' }, // inventé
  { id: 'L5#0', date: '2025-07-10', montant: -1800, libelle: 'CB EPSILON', regle: 'r3' }, // inventé
];

/** appel inventé à l'appli : sert le monde et route cacherobot vers le vrai serveur sur un dépôt en mémoire */
function appli(/** @type {ReturnType<typeof monde>} */ w, /** @type {ReturnType<typeof depotMemoire>} */ depot) {
  const n = { piecebien: 0, mailspieces: 0, mailpj: 0, piecesrobot: 0, cacherobot: 0 };
  /** @param {string} q @param {any} [corps] */
  const appel = async (q, corps) => {
    const u = new URLSearchParams(q), op = String(u.get('op'));
    if (op in n) n[/** @type {keyof typeof n} */ (op)]++;
    if (op === 'cacherobot') return repondreCacheRobot(corps, { depot, porte });
    if (op === 'piecesbiens') {
      const tout = [...w.fichiers].map(([id, f]) => ({ id, dossier: f.dossier, nom: f.nom, modifie: f.modifie }));
      return { ok: true, pieces: tout.filter((x) => /^\d{4}/.test(x.nom)), horsNom: tout.filter((x) => !/^\d{4}/.test(x.nom)), dossiersEnErreur: 0, dossiersNonLus: 0 };
    }
    if (op === 'piecebien') { const o = Buffer.from(w.fichiers.get(String(u.get('id')))?.contenu ?? '', 'utf8'); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    if (op === 'piecesrobot') return { ok: true, rangees: corps.fichiers.length, refusees: 0, non_relues: 0, textes_gardes: corps.fichiers.length };
    if (op === 'mailspieces') {
      return { ok: true, resultats: corps.lignes.map((/** @type {any} */ l) => (l.id === 'L3#0' ? { id: l.id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: [{ m: 'M1', pj: 'P1', ext: 'pdf', ko: 10, genre: 'fichier' }] }
        : l.id === 'L5#0' ? { id: l.id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: [{ m: 'M2', pj: 'P2', ext: 'pdf', ko: 10, genre: 'fichier' }, { m: 'M1', pj: 'P1', ext: 'pdf', ko: 10, genre: 'fichier' }] }
          : { id: l.id, mails: 0, avecMontant: 0, complet: true })) };
    }
    if (op === 'mailpj') { const o = Buffer.from(w.pjs.get(`${u.get('m')}|${u.get('pj')}`) ?? '', 'utf8'); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    return { ok: false, erreur: `op inattendue ${op}` };
  };
  return { appel, n };
}
/** lecteurs inventés : un « PDF » est son texte ; une image est lue « par OCR » (son texte) ; tout appel est compté */
function lecteurs() {
  const n = { pdf: 0, pj: 0 };
  const L = 'x'.repeat(50); // assez de lettres pour qu'une page compte comme du vrai texte
  return {
    n,
    pdf: (/** @type {Buffer} */ o) => { n.pdf++; const t = o.toString('utf8'); return t ? { texte: `${L} ${t}`, relues: 0, nonLues: 0 } : { texte: '', relues: 0, nonLues: 1 }; },
    pj: (/** @type {Buffer} */ o, /** @type {string} */ ext) => { n.pj++; return lirePieceJointe(o, ext, { pdf: (x) => ({ texte: `${L} ${x.toString('utf8')}`, complet: true }), image: (x) => x.toString('utf8') }); }
  };
}
const versions = { lecture: 'lec-1', fouille: 'req-1' };
const HORLOGE = () => Date.parse('2026-12-21T08:00:00Z');
async function passage(/** @type {ReturnType<typeof monde>} */ w, /** @type {ReturnType<typeof depotMemoire>} */ depot, { sansCache = false, v = versions } = {}) {
  const a = appli(w, depot), lec = lecteurs(), journal = /** @type {string[]} */ ([]);
  const cache = creerCache({ appel: a.appel, sansCache });
  const r = await etapePieces({ an: AN, attendues, inter: { piecesBiens: {} }, appel: a.appel, cache, versions: v, lecteurs: lec, log: (l) => journal.push(l), horloge: HORLOGE });
  // résultat comparé : verdicts des lignes, liens, causes (aucune durée)
  const resultat = JSON.stringify({ verdicts: r.jp?.verdicts, compte: r.jp?.compte, reliees: r.r?.reliees.map((x) => [x.ligne, x.dossier]), sansPiece: r.r?.sansPiece.map((x) => x.ligne), journal: journal.filter((l) => !l.startsWith('bilan ') && !l.startsWith('pièces lues rangées en base')) });
  return { resultat, appels: a.n, lectures: lec.n, journal, compte: r.compte };
}

test('2e passage sans changement : 0 fichier téléchargé ni relu, 0 fouille, 0 pièce jointe ; même résultat', async () => {
  const w = monde(), depot = depotMemoire();
  const p1 = await passage(w, depot);
  assert.ok(p1.appels.piecebien === 5 && p1.lectures.pdf === 3 && p1.lectures.pj === 3, `1er passage : tout est lu (${JSON.stringify([p1.appels, p1.lectures])})`);
  assert.equal(p1.appels.mailpj, 3, 'une pièce jointe vue par deux lignes est lue une fois : deux contenus, et l\'empreinte de la seconde, de même taille (lot pj-gardees-1)');
  assert.ok(p1.appels.mailspieces > 0);
  const p2 = await passage(w, depot);
  // lot textes-complets-1 : un seul appel piecesrobot reste, la réparation des textes depuis la mémoire (aucun fichier envoyé)
  assert.deepEqual([p2.appels.piecebien, p2.appels.mailspieces, p2.appels.mailpj, p2.appels.piecesrobot], [0, 0, 0, 1], 'rien retéléchargé, rien refouillé, rien re-rangé');
  assert.deepEqual(p2.lectures, { pdf: 0, pj: 0 }, 'rien relu');
  assert.equal(p2.resultat, p1.resultat, 'même résultat');
  assert.ok(p2.journal.some((l) => /^bilan pièces des biens : \d+ s, listées 5, déjà en base 5, téléchargées 0, relues 0/.test(l)), p2.journal.join('\n'));
  assert.ok(p2.journal.some((l) => /^bilan fouille des mails : \d+ s, lignes \d+, déjà en base \d+, fouillées 0/.test(l)));
  assert.ok(p2.journal.some((l) => /^bilan pièces jointes des mails : \d+ s, listées \d+, déjà en base \d+, téléchargées 0, relues 0/.test(l)));
});

test('un fichier modifié : seul ce fichier est retéléchargé et relu ; résultat = passage sans mémoire', async () => {
  const w = monde(), depot = depotMemoire();
  await passage(w, depot);
  w.fichiers.set('B2', { ...w.fichiers.get('B2'), modifie: '2025-06-07T10:00:00Z', contenu: 'Beta services total 121,00 EUR // inventé' });
  const p = await passage(w, depot);
  assert.equal(p.appels.piecebien, 1, 'seul le fichier modifié est téléchargé');
  assert.deepEqual(p.lectures, { pdf: 1, pj: 0 });
  const complet = await passage(w, depotMemoire(), { sansCache: true });
  assert.equal(p.resultat, complet.resultat, 'passage avec mémoire = passage complet');
  // date de modification changée, contenu identique : téléchargé (empreinte), jamais relu
  w.fichiers.set('B1', { ...w.fichiers.get('B1'), modifie: '2025-03-09T10:00:00Z' });
  const q = await passage(w, depot);
  assert.deepEqual([q.appels.piecebien, q.lectures.pdf], [1, 0]);
});

test('version de lecture changée : tout est relu une fois ; version des requêtes changée : les fouilles sont refaites', async () => {
  const w = monde(), depot = depotMemoire();
  const p1 = await passage(w, depot);
  const p2 = await passage(w, depot, { v: { ...versions, lecture: 'lec-2' } });
  assert.deepEqual([p2.lectures.pdf, p2.lectures.pj], [3, 3], 'pièces relues');
  assert.equal(p2.appels.mailspieces, 0, 'fouilles gardées (version des requêtes inchangée)');
  assert.equal(p2.resultat, p1.resultat);
  const p3 = await passage(w, depot, { v: { lecture: 'lec-2', fouille: 'req-2' } });
  assert.ok(p3.appels.mailspieces > 0 && p3.lectures.pdf === 0, 'fouilles refaites, pièces gardées');
  assert.equal(p3.resultat, p1.resultat);
});

test('--sans-cache : rien n’est lu en mémoire, tout est relu, résultat identique au passage incrémental', async () => {
  const w = monde(), depot = depotMemoire();
  const inc1 = await passage(w, depot), inc2 = await passage(w, depot);
  const sans = await passage(w, depot, { sansCache: true });
  assert.deepEqual([sans.appels.piecebien, sans.lectures.pdf, sans.lectures.pj], [5, 3, 3]);
  assert.equal(sans.resultat, inc1.resultat);
  assert.equal(sans.resultat, inc2.resultat);
  // le résultat n'est pas vide : des lignes reliées, d'autres trouvées dans les mails
  const r = JSON.parse(inc2.resultat);
  assert.ok(r.reliees.length >= 1 && r.verdicts.length === attendues.length, inc2.resultat);
});

test('une fouille dont la fenêtre est encore ouverte n’est pas rangée (un mail peut encore arriver)', async () => {
  const w = monde(), depot = depotMemoire();
  const a = appli(w, depot);
  const recent = [{ id: 'R1#0', date: '2026-12-20', montant: -555, libelle: 'CB ZETA', regle: 'r9' }]; // inventé
  const cache = creerCache({ appel: a.appel });
  await etapePieces({ an: AN, attendues: recent, inter: { piecesBiens: {} }, appel: a.appel, cache, versions, lecteurs: lecteurs(), log: () => {}, horloge: HORLOGE });
  assert.equal([...depot.m.keys()].filter((k) => k.startsWith(`${PREFIXE}fouille:`)).length, 0);
  assert.equal(cleFouille(recent[0]), cleFouille({ ...recent[0] }));
  assert.notEqual(clePJ({ m: 'M1', pj: 'P1' }), clePJ({ m: 'M1', pj: 'P2' }));
});

test('aucune coupure à l’horloge dans le robot ; journal sans montant ; un seul plafond (job) ; lancement à la main non empilé', () => {
  for (const f of ['compta/preuves/classement.mjs', 'compta/preuves/pieces-classement.mjs', 'compta/preuves/lecture.mjs']) {
    const s = lire(f);
    assert.doesNotMatch(s, /\bFIN_(ROBOT|MAILS|PJ)\b|Date\.now\(\) > |horloge\(\) > /, `${f} : plus de budget horloge qui change le résultat`);
  }
  const y = lire('.github/workflows/compta-classement.yml');
  assert.match(y, /timeout-minutes: \d+/);
  // lot recalcul-base : les lancements vers l’appli de secours (depuis la base, par le secours) attendent leur tour au lieu de couper le passage en cours
  assert.match(y, /cancel-in-progress: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.depuis_la_base != 'oui' && inputs\.par_le_secours != 'oui' \}\}/);
  assert.match(y, /--sans-cache/);
});

test('journal du passage : bilans en secondes et en nombres, aucun montant ni libellé', async () => {
  const p = await passage(monde(), depotMemoire());
  const bilans = p.journal.filter((l) => l.startsWith('bilan '));
  assert.equal(bilans.length, 3);
  for (const l of p.journal) {
    assert.doesNotMatch(l, /\d+,\d\d|ALPHA|BETA|DELTA|GAMMA|EPSILON|Fournisseur|\.pdf|\.png|\.csv/i, l);
  }
});

test('relecture 2 (MOYEN) : mêmes octets, extensions différentes = deux lectures distinctes ; pdf et export inchangés', () => {
  const h = sha256('octets-inventes');
  assert.notEqual(cleLecture('pj', h, 'eml'), cleLecture('pj', h, 'pdf'));
  assert.equal(cleLecture('pj', h, 'PDF'), cleLecture('pj', h, 'pdf'));
  assert.match(cleLecture('pj', h, 'eml'), /^pj:[0-9a-f]{64}$/);
  assert.equal(cleLecture('pdf', h), `pdf:${h}`); assert.equal(cleLecture('export', h, 'csv'), `export:${h}`);
});

// ---------- mesure du 21/12 (3e passage : 429 pièces retéléchargées à chaque passage, 7 appels en erreur) ----------
// Une lecture de 400 clés de genre « lecture » (textes jusqu'à 200 000 caractères) dépasse la réponse permise par l'hébergeur :
// l'appel échoue et TOUT le lot était pris pour absent. Le lot est maintenant redécoupé en deux jusqu'à une clé.
test('precharger : un lot trop gros pour une réponse est redécoupé ; seules les clés vraiment illisibles restent absentes', async () => {
  const base = new Map();
  for (let i = 0; i < 60; i++) base.set(`pdf:${String(i).padStart(64, '0')}`, { v: 'v1', texte: 'x'.repeat(1000), relues: 0, nonLues: 0 });
  let appels = 0;
  const appel = async (/** @type {string} */ _q, /** @type {any} */ corps) => {
    appels++;
    if (corps.cles.length > 8) throw new Error('réponse trop lourde'); // limite simulée de l'hébergeur
    if (corps.cles.includes(`pdf:${'7'.padStart(64, '0')}`)) return { ok: false }; // une clé en panne : seule elle reste absente
    return { ok: true, valeurs: corps.cles.map((/** @type {string} */ c) => base.get(c) ?? null) };
  };
  const c = creerCache({ appel });
  await c.precharger('lecture', [...base.keys()]);
  const trouves = [...base.keys()].filter((k) => c.obtenir('lecture', k));
  assert.equal(trouves.length, 59);
  assert.equal(c.obtenir('lecture', `pdf:${'7'.padStart(64, '0')}`), null);
  assert.equal(c.compte.erreurs, 1);
  assert.ok(appels < 60 * 2, `appels ${appels}`);
});

test('vider : un lot refusé par l\'hébergeur est redécoupé ; seule l\'entrée en panne n\'est pas rangée', async () => {
  const rangees = new Map();
  const appel = async (/** @type {string} */ _q, /** @type {any} */ corps) => {
    if (corps.entrees.length > 4) throw new Error('corps trop lourd');
    if (corps.entrees.some((/** @type {any} */ e) => e.cle === 'k3')) return { ok: false };
    for (const e of corps.entrees) rangees.set(e.cle, e.valeur);
    return { ok: true, ecrites: corps.entrees.length, refusees: 0, secrets: 0 };
  };
  const c = creerCache({ appel });
  for (let i = 0; i < 12; i++) c.noter('fichier', `k${i}`, { sha: SHA_A, modifie: '2025-01-01T00:00:00Z' });
  await c.vider();
  assert.equal(rangees.size, 11);
  assert.equal(c.compte.ecrits, 11);
  assert.equal(c.compte.erreurs, 1);
});

test('scan nommé d’une autre année, mais qui porte une pièce en doute de l’année : lu pour le second lecteur, sans rien changer au juge ni à ses compteurs (22/12/2026)', async () => {
  const w = monde(), sans = await passage(monde(), depotMemoire());
  w.fichiers.set('X1', { dossier: 'BienA', nom: '2026-08-06 - Facturette.pdf', modifie: '2026-08-06T10:00:00Z', contenu: 'tickets // inventé' });
  w.fichiers.set('X2', { dossier: 'BienA', nom: '2026-08-07 - Autre.pdf', modifie: '2026-08-07T10:00:00Z', contenu: 'rien de 2025 // inventé' });
  const depot = depotMemoire(), lancer = async (/** @type {any} */ liste) => {
    const a = appli(w, depot), journal = /** @type {string[]} */ ([]), lec = lecteurs();
    const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => (q === 'op=scansrobot' ? liste : a.appel(q, corps));
    const r = await etapePieces({ an: AN, attendues, inter: { piecesBiens: {} }, appel, cache: creerCache({ appel }), versions, lecteurs: { ...lec, pdf: (/** @type {Buffer} */ o) => ({ ...lec.pdf(o), ...(o.length ? { relues: 1 } : {}) }) }, log: (l) => journal.push(l), horloge: HORLOGE });
    return { r, a, journal };
  };
  const { r, a, journal } = await lancer({ ok: true, fichiers: ['X1', 'B1', 'absent'] });
  assert.ok(r.scans?.some((/** @type {any} */ s) => s.id === 'X1' && s.sha), 'donné au second lecteur');
  assert.ok(!r.scans?.some((/** @type {any} */ s) => s.id === 'X2'), 'aucune pièce en doute : jamais ouvert');
  assert.ok(journal.some((l) => /autre année par leur nom : 1 listé\(s\), 1 lu\(s\), 0 injoignable/.test(l)), journal.join('\n'));
  assert.equal(JSON.stringify(r.jp?.verdicts), JSON.stringify(JSON.parse(sans.resultat).verdicts), 'même jugement');
  assert.equal(a.n.piecebien, 6);
  assert.equal((await lancer({ ok: true, fichiers: ['X1'] })).a.n.piecebien, 0, 'lu une fois : pas retéléchargé');
  const panne = await lancer({ ok: false });
  assert.ok(!panne.r.scans?.some((/** @type {any} */ s) => s.id === 'X1') && panne.journal.some((l) => /liste indisponible, non lus/.test(l)));
});
