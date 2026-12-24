// Lot memoire-journal-1 (24/12/2026) : le robot « Journal de banque » ne reprend plus et ne relit plus les fichiers qui n'ont pas changé.
// Le vrai programme tourne (compta/preuves/charger.mjs) ; appli, OneDrive et outils de lecture sont faux. Données INVENTÉES (dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { opAutorisee } from '../api/_compta_acces.js';
import { cleFichier } from '../api/_compta_cache_robot.js';
import { repondreCleJournal } from '../api/_compta_cle_journal.js';
import { lireDossier, listerReleves, SUIVIS } from '../api/_compta_journal.js';
import { rangerFaitsDocuments } from '../compta/preuves/charger.mjs';
import { quickXorHash } from '../compta/preuves/fichier-direct.js';
import { chiffrerFichier, ouvrirFichier } from '../compta/preuves/memoire-fichier.js';
import { cleSuivi, empreinteLecture, memoireJournal } from '../compta/preuves/memoire-journal.js';
import { lireReleve, VERSION_LECTEUR } from '../compta/preuves/releves.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url)), lire = (/** @type {string} */ f) => readFileSync(join(RACINE, f), 'utf8');
const CLE = 'c1'.repeat(32), AUTRE = 'd2'.repeat(32), JOUR = 86_400_000;
const sha = (/** @type {Buffer} */ o) => createHash('sha256').update(o).digest('hex');
const DOSSIER = 'Banques inventées/Compte Alpha';

/** relevé N26 inventé d'un mois : un achat et un remboursement du même montant, solde stable */
function texteN26(/** @type {number} */ an, /** @type {number} */ mois, montant = '10,00') {
  const mm = String(mois).padStart(2, '0'), fin = new Date(Date.UTC(an, mois, 0)).getUTCDate();
  return { nom: `${an}-${mm}-${fin} - Releve invente.pdf`, texte: [`01.${mm}.${an} jusqu'au ${fin}.${mm}.${an}`, `Achat fictif          02.${mm}.${an}    -${montant}€`, `Remboursement fictif  03.${mm}.${an}    +${montant}€`,
    'Ancien solde                 +100,00€', `Transactions sortantes        -${montant}€`, `Transactions entrantes         +${montant}€`, 'Votre nouveau solde           +100,00€'].join('\n') };
}
/** relevé LCL inventé de toute l'année, rendu par l'OCR en colonnes */
const col = (/** @type {string} */ g, /** @type {string} */ m, /** @type {number} */ fin) => g.padEnd(fin - m.length) + m;
const SCAN = ['  RELEVE DE COMPTE du 01.01.2025 au 31.12.2025', `  Date    Libellé${' '.repeat(58)}Débit${' '.repeat(14)}Crédit`, col('        ANCIEN SOLDE', '100,00', 100), col('  03.12  PRLV ASSURANCE FICTIVE', '30,00', 80),
  col('  15.12  VIR LOYER FICTIF', '30,00', 100), `${col('        TOTAUX', '30,00', 80)}${' '.repeat(14)}130,00`, col('  31.12  SOLDE EN EUROS', '100,00', 100)].join('\n');
/** compte et banque d'un fichier inventé */
const banqueDe = (/** @type {{ id: string }} */ f) => (f.id.startsWith('L') ? 'LCL' : 'N26'), compteDe = (/** @type {{ id: string }} */ f) => (f.id.startsWith('L') ? 'beta' : 'alpha');
/** @typedef {{ id: string, nom: string, dossier: string, octets: string, annonce?: any, recu?: string, refuse?: boolean }} F */
/** monde inventé : 12 relevés de 2025, celui de janvier 2026 ; second compte, un seul relevé, un scan (octets sans lettres, texte rendu par l'OCR) */
function monde() {
  /** @type {F[]} */ const annee = [], suivante = [];
  for (let m = 1; m <= 12; m++) { const r = texteN26(2025, m); annee.push({ id: `R${m}`, nom: r.nom, dossier: `${DOSSIER}/2025`, octets: r.texte }); }
  annee.push({ id: 'L1', nom: '2025-12-31 - Releve scan.pdf', dossier: `${DOSSIER}/2025`, octets: '5555' });
  const j = texteN26(2026, 1); suivante.push({ id: 'S1', nom: j.nom, dossier: `${DOSSIER}/2026`, octets: j.texte });
  return { annee, suivante, copies: /** @type {F[]} */ ([]), ocr: /** @type {Record<string, string>} */ ({ 5555: SCAN }), cle: /** @type {any} */ ({ ok: true, cle: CLE }), base: /** @type {Record<string, any>} */ ({}), paquets: 'poppler-utils 1\ntesseract-ocr 5\n' };
}
const annoncer = (/** @type {F} */ f) => ({ id: f.id, nom: f.nom, fichier: `${f.dossier}/${f.nom}`, taille: Buffer.byteLength(f.octets), quickXor: quickXorHash(Buffer.from(f.octets)), ...(f.annonce || {}) });
/** base inventée = ce que le lecteur lit aujourd'hui de chaque relevé (chargé un jour d'avant) */
function charger(/** @type {ReturnType<typeof monde>} */ w) {
  for (const f of [...w.annee, ...w.suivante]) {
    const x = /** @type {any} */ (lireReleve(w.ocr[f.octets] || f.octets, banqueDe(f)));
    w.base[sha(Buffer.from(f.octets))] = { ok: true, releve: { operations: x.ops.length, ancien: x.ancien, nouveau: x.nouveau, total_debit: x.totD, total_credit: x.totC, au: x.au, du: x.du || null, compte: compteDe(f), fichier: `${f.dossier}/${f.nom}` },
      lignes: x.ops.map((/** @type {any} */ o) => ({ rang: o.rang, page: o.page, date_op: o.date, montant: o.montant, libelle: o.libelle, compte: compteDe(f), version_lecteur: VERSION_LECTEUR })) };
  }
  return w;
}

/** faux réseau du robot, chargé avant lui : appli, jeton et OneDrive */
const RESEAU = `import { appendFileSync, readFileSync } from 'node:fs';
const w = JSON.parse(readFileSync(process.env.MONDE, 'utf8')), tous = [...w.annee, ...w.suivante, ...w.copies];
const rep = (x) => new Response(JSON.stringify(x), { status: 200 });
globalThis.fetch = async (u, o) => {
  u = new URL(String(u));
  if (u.hostname === 'jeton.exemple') return rep({ value: 'j' });
  if (u.hostname.endsWith('.sharepoint.com')) { const f = tous.find((x) => x.id === u.pathname.slice(1)); return new Response(Buffer.from(f.recu ?? f.octets), { status: 200 }); }
  const q = u.searchParams, op = q.get('op');
  appendFileSync(process.env.TRACE, op + (op === 'pdf' ? ' ' + q.get('id') : '') + '\\n');
  if (op === 'clejournal') return rep(w.cle);
  if (op === 'releves') return rep({ ok: true, comptes: [{ id: 'alpha', banque: 'N26', annee: w.liste.annee.filter((x) => x.id !== 'L1'), suivante: w.liste.suivante, copies: w.liste.copies, introuvables: [] }, { id: 'beta', banque: 'LCL', annee: w.liste.annee.filter((x) => x.id === 'L1'), suivante: [], introuvables: [] }] });
  if (op === 'pdf') { const f = tous.find((x) => x.id === q.get('id')); return rep(f.refuse ? { ok: false, erreur: 'OneDrive 404' } : q.get('lien') !== '1' ? { ok: true, fichier: f.dossier + '/' + f.nom, pdf: Buffer.from(f.octets).toString('base64') } : { ok: true, nom: f.nom, fichier: f.dossier + '/' + f.nom, lien: 'https://inventes.sharepoint.com/' + f.id, taille: Buffer.byteLength(f.recu ?? f.octets), quickXor: null }); }
  if (op === 'journal') return rep(w.base[q.get('empreinte')] || { ok: true, releve: null, lignes: [] });
  if (op === 'relevefaits') { appendFileSync(process.env.TRACE + '.faits', String(o.body) + '\\n'); return rep({ ok: true, aLire: [], ecrites: 0, deja: true, aProuver: 0, docsSansFait: 0, complet: true }); }
  if (op === 'charger') { appendFileSync(process.env.TRACE + '.charge', String(o.body) + '\\n'); return rep({ ok: true, deja: true }); }
  if (op === 'etat') return rep({ ok: true, tables: true, releves: 13, lignes: 26, attendu: 26, sansReleve: 0 });
  return rep({ ok: false, erreur: 'op inconnue' });
};`;
/** faux outils : pdftotext rend les octets ; pdftoppm les recopie en « image » ; tesseract rend le texte prévu, mot par mot */
const OUTILS = {
  pdftotext: '#!/bin/sh\ncat',
  pdftoppm: '#!/bin/sh\nfor a; do av="$b"; b="$a"; done\ncp "$av" "$b-1.png"',
  tesseract: `#!${process.execPath}\nconst fs = require('node:fs'), w = JSON.parse(fs.readFileSync(process.env.MONDE, 'utf8')), t = w.ocr[fs.readFileSync(process.argv[2], 'utf8')];\nfs.appendFileSync(process.env.TRACE, 'ocr\\n');\nif (t === undefined) process.exit(1);\nconsole.log('entete');\nt.split('\\n').forEach((l, i) => { for (const m of l.matchAll(/\\S+/g)) console.log([5, 1, 1, 1, i + 1, 1, Math.round(m.index * 12.4), i * 40, Math.round(m[0].length * 12.4), 30, 90, m[0]].join('\\t')); });`,
  'dpkg-query': `#!${process.execPath}\nconst v = JSON.parse(require('node:fs').readFileSync(process.env.MONDE, 'utf8')).paquets;\nif (!v) process.exit(1);\nconsole.log(v);`
};

/** poste du robot : dossier, faux outils, mémoire gardée d'un passage à l'autre */
function poste() {
  const d = mkdtempSync(join(tmpdir(), 'journal-')), bin = join(d, 'bin'), memoire = join(d, 'garde', 'memoire.bin');
  mkdirSync(bin); writeFileSync(join(d, 'reseau.mjs'), RESEAU);
  for (const [n, t] of Object.entries(OUTILS)) { writeFileSync(join(bin, n), t); chmodSync(join(bin, n), 0o755); }
  let n = 0;
  /** un passage du vrai robot @param {ReturnType<typeof monde>} w @param {Record<string, string>} [env] @param {string[]} [suite] arguments de plus */
  const passer = (w, env = {}, suite = []) => new Promise((/** @type {(x: { code: number, sortie: string, memoire: string[], verdict: string, pris: string[], ocr: number, ops: string[], faits: any, charge: string, gardee: boolean }) => void} */ ok) => {
    const p = join(d, String(++n)), liste = { annee: w.annee.map(annoncer), suivante: w.suivante.map(annoncer), copies: w.copies.map(annoncer) };
    writeFileSync(`${p}.json`, JSON.stringify({ ...w, liste })); writeFileSync(`${p}.t`, ''); writeFileSync(`${p}.out`, '');
    execFile(process.execPath, ['--import', pathToFileURL(join(d, 'reseau.mjs')).href, 'compta/preuves/charger.mjs', '--an=2025', ...suite], { cwd: RACINE, env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, GITHUB_ACTIONS: '', VOIE_FICHIERS: '', COMPARER_FICHIERS: '', MONQG_URL: 'https://appli.exemple', MONDE: `${p}.json`, TRACE: `${p}.t`, GITHUB_OUTPUT: `${p}.out`,
      MEMOIRE_JOURNAL: memoire, ACTIONS_ID_TOKEN_REQUEST_URL: 'https://jeton.exemple/?x=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', ...env } }, (e, sortie, err) => {
      const ops = readFileSync(`${p}.t`, 'utf8').trim().split('\n'), lignes = sortie.split('\n');
      const compte = (/** @type {string} */ l) => /^mémoire sur place|^fichiers pris sur OneDrive|transfert par l’appli/.test(l);
      ok({ code: e ? Number(e.code) : 0, sortie: sortie + err, memoire: lignes.filter((l) => /^mémoire/.test(l)), verdict: lignes.filter((l) => !compte(l)).join('\n').replace(/ocr-releve-\w+/g, 'ocr'), pris: ops.filter((o) => o.startsWith('pdf ')).map((o) => o.slice(4)), ocr: ops.filter((o) => o === 'ocr').length, ops,
        charge: existsSync(`${p}.t.charge`) ? readFileSync(`${p}.t.charge`, 'utf8') : '',
        faits: existsSync(`${p}.t.faits`) ? JSON.parse(readFileSync(`${p}.t.faits`, 'utf8').split('\n')[0]) : null, gardee: readFileSync(`${p}.out`, 'utf8') === 'memoire=oui\n' });
    });
  });
  return { memoire, passer, fin: () => rmSync(d, { recursive: true, force: true }) };
}
/** @param {(p: ReturnType<typeof poste>, w: ReturnType<typeof monde>) => Promise<void>} f */
const avecPoste = async (f) => { const p = poste(); try { await f(p, charger(monde())); } finally { p.fin(); } };

test('2e passage sans rien de nouveau : 0 fichier, 0 OCR, même verdict mot pour mot, fichier pas réécrit', () => avecPoste(async (p, w) => {
  const sans = await p.passer(w, { MEMOIRE_JOURNAL: '' }), un = await p.passer(w), avant = readFileSync(p.memoire), deux = await p.passer(w);
  assert.equal(sans.code, 0, sans.sortie);
  assert.match(sans.verdict, /alpha : OK 13\/13 relevés[\s\S]*beta : OK 1\/1 relevés/); assert.match(sans.verdict, /dont 1 scan\(s\) lu\(s\) par OCR/);
  assert.deepEqual([sans.pris.length, sans.ocr, sans.memoire, sans.ops.includes('clejournal')], [14, 1, [], false], 'sans chemin : aucune mémoire');
  assert.deepEqual([un.pris.length, un.ocr, un.gardee, un.code], [14, 1, true, 0]);
  assert.deepEqual([deux.pris, deux.ocr, deux.gardee, deux.code], [[], 0, false, 0], deux.sortie);
  assert.equal(un.verdict, sans.verdict); assert.equal(deux.verdict, sans.verdict); assert.deepEqual(deux.faits, sans.faits, 'mêmes empreintes, mêmes origines envoyées à l’appli');
  assert.deepEqual(readFileSync(p.memoire), avant, 'rien de nouveau = fichier intact');
  assert.match(deux.memoire.join('\n'), /14 lecture\(s\) reprise\(s\) sans reprendre le fichier, 0 nouvelle\(s\), 0 fichier\(s\) non gardable\(s\) ; fichier inchangé/);
  for (const x of [un, deux]) assert.doesNotMatch(x.memoire.join('\n'), /Banques|Releve|fictif|c1c1/, 'journal public : nombres seulement');
  assert.doesNotMatch(avant.toString('latin1'), /Achat fictif|Banques/, 'fichier chiffré');
}));

test('contenu, nom, dossier ou casse changés : ce fichier seul est repris, et l’écart avec la base est dit', () => avecPoste(async (p, w) => {
  await p.passer(w);
  /** @param {(f: F) => void} change @param {RegExp|null} ecart */
  const essai = async (change, ecart) => {
    const v = structuredClone(w); change(v.annee[2]);
    const r = await p.passer(v), sans = await p.passer(v, { MEMOIRE_JOURNAL: '' });
    assert.deepEqual(r.pris, ['R3']); assert.equal(r.verdict, sans.verdict, 'même verdict que sans mémoire'); assert.equal(r.code, ecart ? 1 : 0);
    if (ecart) assert.match(r.verdict, ecart);
  };
  await essai((f) => { f.octets = texteN26(2025, 3, '10,01').texte; }, /base ≠ relevé \(absent de la base\)/); // même taille, autre montant (inventé)
  await essai((f) => { f.octets += '\nligne de plus'; }, /absent de la base/);
  await essai((f) => { f.nom = f.nom.replace('invente', 'INVENTE'); }, /fichier différent/);
  await essai((f) => { f.dossier = f.dossier.replace('Alpha', 'ALPHA'); }, /fichier différent/);
  await essai((f) => { f.dossier = `${DOSSIER}/2026`; }, /fichier différent/);
}));

test('nouveau relevé : lui seul est pris ; base changée : écart redit ; relevé injuste : jamais rendu vert', () => avecPoste(async (p, w) => {
  const neuf = structuredClone(w); neuf.annee.splice(11, 1);
  await p.passer(neuf);
  assert.deepEqual((await p.passer(w)).pris, ['R12'], 'le nouveau seulement');
  const touche = structuredClone(w); Object.values(touche.base)[0].lignes[0].montant += 1;
  const r = await p.passer(touche);
  assert.deepEqual([r.pris, r.code], [[], 1]); assert.match(r.verdict, /ligne 1 différente/);
  const faux = structuredClone(w); faux.annee[6].octets = faux.annee[6].octets.replace('nouveau solde           +100,00', 'nouveau solde           +101,00');
  const f1 = await p.passer(faux), f2 = await p.passer(faux);
  assert.deepEqual([f1.pris, f2.pris, f1.code, f2.code], [['R7'], [], 1, 1]); assert.equal(f2.verdict, f1.verdict);
}));

test('chargement demandé : la même lecture part à l’appli, avec ou sans mémoire', () => avecPoste(async (p, w) => {
  await p.passer(w);
  const sans = await p.passer(w, { MEMOIRE_JOURNAL: '' }, ['--charger']), avec = await p.passer(w, {}, ['--charger']);
  assert.equal(sans.charge.trim().split('\n').length, 14); assert.equal(avec.charge, sans.charge); assert.deepEqual([avec.pris, avec.code], [[], 0]); assert.equal(avec.verdict, sans.verdict);
}));

test('jamais gardé : sans empreinte, taille ou chemin annoncé, octets autres que la liste, injoignable, scan illisible', () => avecPoste(async (p, w) => {
  /** @param {(f: F, v: ReturnType<typeof monde>) => void} change @param {number} code */
  const essai = async (change, code, k = 1) => {
    rmSync(p.memoire, { force: true });
    const v = structuredClone(w); change(v.annee[k], v);
    const a = await p.passer(v), b = await p.passer(v);
    assert.deepEqual([b.pris, a.code, b.code], [[v.annee[k].id], code, code], b.sortie); assert.equal(b.verdict, a.verdict);
  };
  for (const c of ['quickXor', 'taille', 'fichier']) await essai((f) => { f.annonce = { [c]: null }; }, 0);
  await essai((f) => { f.annonce = { quickXor: quickXorHash(Buffer.from('autre')) }; }, 0);
  await essai((f) => { f.annonce = { taille: 3 }; }, 0);
  await essai((f) => { f.annonce = { fichier: 'ailleurs/x.pdf' }; }, 0);
  await essai((f) => { f.refuse = true; }, 1);
  await essai((_, v) => { v.ocr = {}; }, 1, 12);
}));

test('mémoire jetée : autres outils, versions illisibles, autre clé, sept jours, futur, fichier abîmé ; clé absente = passage comme avant', () => avecPoste(async (p, w) => {
  await p.passer(w);
  const bon = readFileSync(p.memoire), f = ouvrirFichier(bon, CLE);
  /** @param {RegExp} phrase @param {Buffer} octets @param {Partial<ReturnType<typeof monde>>} [autre] */
  const essai = async (phrase, octets, autre = {}) => {
    writeFileSync(p.memoire, octets);
    const r = await p.passer({ ...w, ...autre });
    assert.deepEqual([r.pris.length, r.code], [14, 0], String(phrase)); assert.match(r.memoire.join('\n'), phrase); return r;
  };
  await essai(/code ou outils changés, tout est relu/, bon, { paquets: 'poppler-utils 2\n' });
  await essai(/versions des outils illisibles/, bon, { paquets: '' });
  await essai(/fichier illisible/, bon, { cle: { ok: true, cle: AUTRE } });
  await essai(/fichier illisible/, bon.subarray(0, bon.length - 9));
  await essai(/plus de sept jours/, chiffrerFichier({ ...f, depuis: Date.now() - 7 * JOUR }, CLE));
  await essai(/plus de sept jours/, chiffrerFichier({ ...f, depuis: Date.now() + JOUR }, CLE));
  for (const cle of [{ ok: false, erreur: 'op inconnue' }, { ok: true }, { ok: true, cle: 'courte' }]) assert.equal((await essai(/clé indisponible/, bon, { cle })).gardee, false);
  // une seule lecture illisible dans un fichier juste : ce fichier est repris, phrase fixe
  const k = [...f.lignes.keys()][0]; f.lignes.set(k, { maj: 1, json: '{"texte":"Achat fictif' });
  writeFileSync(p.memoire, chiffrerFichier(f, CLE));
  const r = await p.passer(w); assert.equal(r.pris.length, 1); assert.doesNotMatch(r.sortie, /Achat fictif/);
}));

test('« comparer » : mémoire ignorée et pas réécrite ; écriture impossible : passage inchangé', () => avecPoste(async (p, w) => {
  await p.passer(w);
  const avant = readFileSync(p.memoire), r = await p.passer(w, { COMPARER_FICHIERS: '1' });
  assert.equal(r.pris.length, 15, 'tout est pris, et un fichier l’est par les deux voies'); assert.match(r.sortie, /1 identique/); assert.deepEqual(r.memoire, []); assert.deepEqual(readFileSync(p.memoire), avant);
  assert.deepEqual((await p.passer(w, { COMPARER_FICHIERS: '0' })).pris, [], '0 = pas de comparaison');
  const sans = await p.passer(w, { MEMOIRE_JOURNAL: '/dev/null/x/memoire.bin' });
  assert.deepEqual([sans.code, sans.gardee], [0, false]); assert.match(sans.sortie, /pas gardée \(écriture impossible\)/);
}));

test('copies : identique à un relevé = sans texte ; relevé changé = copie prise et lue ; OCR raté = jamais gardé', () => avecPoste(async (p, w) => {
  const c = structuredClone(w); c.copies = [{ ...c.annee[0], id: 'C1', nom: '2025-01-31 - copie.pdf' }, { ...c.annee[1], id: 'C2', nom: '2025-02-28 - copie.pdf', octets: `${c.annee[1].octets}\nautre mise en page` }];
  const a = await p.passer(c), b = await p.passer(c);
  assert.deepEqual([a.pris.length, b.pris, a.code, b.code], [16, [], 0, 0], a.sortie); assert.equal(b.verdict, a.verdict); assert.match(b.verdict, /2 copie\(s\), 1 même PDF qu'un relevé lu, 1 même lecture/);
  const d = structuredClone(c); d.annee[0].octets += '\nautre'; // le relevé n'a plus les octets de sa copie : il faut lire la copie
  assert.deepEqual((await p.passer(d)).pris, ['R1', 'C1']);
  const e = structuredClone(w); e.copies = [{ ...e.annee[0], id: 'C3', nom: '2025-01-31 - copie scan.pdf', octets: '7777' }];
  for (const r of [await p.passer(e), await p.passer(e)]) { assert.deepEqual([r.pris, r.code], [['C3'], 1]); assert.match(r.verdict, /différente de tout relevé lu/); }
  e.ocr = { ...e.ocr, 7777: 'texte lu, autre papier' }; // lue, mais ce n'est pas un relevé connu : dite à prouver à chaque passage, sans la relire
  const f = await p.passer(e), g = await p.passer(e); assert.deepEqual([f.pris, g.pris, g.ocr, f.code, g.code], [['C3'], [], 0, 1, 1]); assert.equal(g.verdict, f.verdict);
}));

/** mémoire sans vrai robot : clé donnée, code fixe @param {string} chemin */
const ouvrir = (chemin, dire = () => {}) => memoireJournal({ appel: async () => ({ ok: true, cle: CLE }), chemin, empreinte: () => 'code', dire });

test('documents suivis : 0 téléchargement au 2e passage ; texte demandé = pris ; autre contenu = compté manquant', async () => {
  const d = mkdtempSync(join(tmpdir(), 'journal-')), chemin = join(d, 'm.bin');
  try {
    /** @type {Record<string, string>} */ const contenu = { D1: 'facture un', D2: 'facture deux' };
    const fichiers = Object.keys(contenu).map((id) => annoncer({ id, nom: `${id}.csv`, dossier: 'Docs', octets: contenu[id] }));
    /** @param {string[]} aLire empreintes demandées au 1er envoi */
    const passage = async (aLire) => {
      const memoire = await ouvrir(chemin); /** @type {string[]} */ const pris = [], dit = []; /** @type {any[]} */ const envois = [];
      const code = await rangerFaitsDocuments(2025, 'FCI', /** @type {any} */ (async (/** @type {string} */ q, /** @type {any} */ corps) => {
        if (q.startsWith('op=documents&')) return { ok: true, entrees: [{ id: 'frais', compte: 'alpha', fichiers }] };
        if (q.startsWith('op=pdf')) { const id = String(/&id=(\w+)/.exec(q)?.[1]), o = Buffer.from(contenu[id]); pris.push(id); return { ok: true, fichier: `Docs/${id}.csv`, empreinte: sha(o), pdf: o.toString('base64') }; }
        envois.push(corps.documents);
        return { ok: true, documents: corps.documents.length, lus: 0, aProuver: 0, trous: 0, manquants: 2 - corps.documents.length, complet: true, aLire: envois.length === 1 ? aLire : [], classement: { ok: true, reliees: 0, aProuver: 0, sansLigne: 0 } };
      }), (m) => dit.push(m), undefined, undefined, undefined, false, memoire);
      return { code, pris, envois, dit: dit.join('\n'), ecrit: memoire?.enregistrer() };
    };
    const S = Object.fromEntries(Object.entries(contenu).map(([k, v]) => [k, sha(Buffer.from(v))]));
    const un = await passage([]), deux = await passage([]);
    assert.deepEqual([un.pris, deux.pris, un.ecrit, deux.ecrit, deux.code], [['D1', 'D2'], [], true, false, 0]); assert.deepEqual(deux.envois, un.envois);
    const trois = await passage([S.D2]);
    assert.deepEqual([trois.pris, trois.code], [['D2'], 0]); assert.deepEqual(trois.envois[1], [{ id: 'D1', empreinte: S.D1 }, { id: 'D2', empreinte: S.D2, texte: 'facture deux' }]);
    contenu.D2 = 'facture trois'; // changée après la liste
    const quatre = await passage([S.D2]);
    assert.deepEqual([quatre.pris, quatre.code, quatre.envois[1]], [['D2'], 1, [{ id: 'D1', empreinte: S.D1 }]], 'rien envoyé sous une mauvaise empreinte'); assert.match(quatre.dit, /ÉCART documents frais : 1 fichier injoignable ou changé/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('une seule entrée par fichier : le texte reste ; les autres entités et années restent ; date de départ gardée', async () => {
  const d = mkdtempSync(join(tmpdir(), 'journal-')), chemin = join(d, 'm.bin'), o = Buffer.from('abc'), f = annoncer({ id: 'A', nom: 'a.pdf', dossier: 'X', octets: 'abc' }), g = annoncer({ id: 'B', nom: 'b.pdf', dossier: 'Y', octets: 'abc' });
  try {
    const m = await ouvrir(chemin);
    m?.noter(f, f.fichier, o, { empreinte: sha(o) }); assert.equal(m?.prendre(f, true), null, 'sans texte : à prendre si le texte est nécessaire'); assert.equal(m?.prendre(f, false)?.empreinte, sha(o));
    m?.noter(f, f.fichier, o, { empreinte: sha(o), texte: 'lu', origine: 'ocr' }); m?.noter(f, f.fichier, o, { empreinte: sha(o) });
    assert.deepEqual(m?.prendre(f, true), { empreinte: sha(o), texte: 'lu', origine: 'ocr' });
    m?.noter(g, g.fichier, o, { empreinte: sha(o), texte: '  \n', origine: 'texte' }); assert.equal(m?.prendre(g, true), null, 'texte vide jamais gardé'); assert.equal(m?.enregistrer(), true);
    const depuis = ouvrirFichier(readFileSync(chemin), CLE).depuis, n = await ouvrir(chemin), h = { ...g, id: 'C' };
    n?.noter(h, h.fichier, o, { empreinte: sha(o) }); n?.enregistrer();
    const fin = ouvrirFichier(readFileSync(chemin), CLE); assert.equal(fin.depuis, depuis); assert.deepEqual([...fin.lignes.keys()], [f, g, h].map(cleSuivi));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('liste de l’appli : chemin réel, taille et empreinte rendus ensemble ou pas du tout ; un chemin mal encodé ne casse pas la liste', async () => {
  const vrai = globalThis.fetch, h = { hashes: { quickXorHash: 'abc=' } }; let url = '';
  const avec = async (/** @type {any[]} */ value, /** @type {() => Promise<any>} */ f) => { globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => { url = String(u); return new Response(JSON.stringify({ value })); }); try { return await f(); } finally { globalThis.fetch = vrai; } };
  const x = (/** @type {any} */ p) => ({ id: '1', name: 'x.pdf', file: h, size: 3, parentReference: { path: '/drive/root:/Mes%20Banques/2025' }, ...p });
  const un = async (/** @type {any} */ p) => (await avec([x(p)], () => lireDossier('j', 'a'))).fichiers[0], plein = { nom: 'x.pdf', id: '1', fichier: 'Mes Banques/2025/x.pdf', taille: 3, quickXor: 'abc=' };
  assert.deepEqual(await un({}), plein); assert.match(url, /\$select=name,id,file,lastModifiedDateTime,size,parentReference&/);
  assert.deepEqual(await un({ parentReference: { path: '/drives/b!12/root:/Mes%20Banques/2025' } }), plein);
  for (const p of [{ size: undefined }, { file: {} }, { file: { hashes: {} } }, { parentReference: undefined }, { parentReference: { path: '/drive/root:/50%' } }]) assert.deepEqual(await un(p), { nom: 'x.pdf', id: '1' }, JSON.stringify(p));
  const c = /** @type {any} */ (SUIVIS.comptes.find((k) => k.id === 'n26-courant')), nom = `2025-10-31 - Releve N26 compte ${/(\d{4})\\\.pdf\$$/.exec(c.motif)?.[1]}.pdf`;
  const l = await avec([x({ name: nom })], () => listerReleves('j', 2025)); assert.equal(l.comptes.find((/** @type {any} */ k) => k.id === 'n26-courant').annee[0].quickXor, 'abc=', 'rendu par op=releves');
});

test('clé : à part, seulement avec le secret long, au seul robot Journal', () => {
  const avec = (/** @type {string} */ nom, /** @type {number} */ n) => ({ [['MICROSOFT', nom].join('_')]: 'x'.repeat(n) });
  const long = avec('CLIENT_SECRET', 40), r = /** @type {any} */ (repondreCleJournal(long));
  assert.match(r.cle, /^[0-9a-f]{64}$/); assert.notEqual(r.cle, cleFichier(long), 'pas celle du Classement');
  // lot passages-secours-1 : le secours n'a pas le secret de Microsoft ; clé tirée de celle de la base, à part ; avec lui, rien ne change
  const seule = { SUPABASE_SERVICE_KEY: 'b'.repeat(40) }, k = /** @type {any} */ (repondreCleJournal(seule)).cle;
  assert.match(k, /^[0-9a-f]{64}$/); assert.notEqual(k, r.cle); assert.notEqual(k, cleFichier(seule)); assert.match(String(cleFichier(seule)), /^[0-9a-f]{64}$/);
  assert.equal(/** @type {any} */ (repondreCleJournal({ ...long, ...seule })).cle, r.cle); assert.equal(cleFichier({ ...long, ...seule }), cleFichier(long));
  assert.equal(repondreCleJournal({ SUPABASE_SERVICE_KEY: 'b'.repeat(19) }).ok, false);
  for (const e of [{}, avec('CLIENT_SECRET', 19), { APP_PASSWORD: 'x' }]) assert.equal(repondreCleJournal(e).ok, false);
  const ref = (/** @type {string} */ f, b = 'main') => `a/b/.github/workflows/${f}@refs/heads/${b}`;
  assert.equal(opAutorisee('clejournal', ref('compta-journal.yml')), true);
  for (const f of ['compta-classement.yml', 'compta-intermediaires.yml', 'compta-garde.yml', 'recette.yml']) assert.equal(opAutorisee('clejournal', ref(f)), false, f);
  assert.equal(opAutorisee('clejournal', ref('compta-journal.yml', 'autre')), false);
  assert.match(lire('api/compta.js'), /op === 'clejournal'\) return send\(res, 200, \(await import\('\.\/_compta_cle_journal\.js'\)\)\.repondreCleJournal\(\)\)/);
});

test('robot : cache lu avant, gardé même en rouge mais jamais annulé ; le lecteur des relevés ne jette pas la mémoire, l’OCR si', () => {
  const y = lire('.github/workflows/compta-journal.yml');
  assert.match(y, /uses: actions\/cache\/restore@v4[\s\S]*id: juger[\s\S]*MEMOIRE_JOURNAL: \$\{\{ runner\.temp \}\}\/memoire-journal\/memoire\.bin[\s\S]*if: \$\{\{ !cancelled\(\) && steps\.juger\.outputs\.memoire == 'oui' \}\}[\s\S]*uses: actions\/cache\/save@v4/);
  assert.equal((y.match(/continue-on-error: true/g) || []).length, 2); assert.equal((y.match(/key: memoire-journal-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/g) || []).length, 2);
  const m = lire('compta/preuves/memoire-journal.js'), code = String(/const CODE = \[(.*)\]/.exec(m)?.[1]);
  for (const f of ['ocr-colonnes.js', 'charger.mjs', 'fichier-direct.js', 'memoire-journal.js']) assert.ok(code.includes(`'${f}'`), f);
  assert.ok(!code.includes('releves.js')); assert.notEqual(empreinteLecture('a'), empreinteLecture('b'));
});
