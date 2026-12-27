// Lot papiers-manquants-1 (27/12/2026), ESSAI BLOQUANT : un chiffre provisoire n'est jamais prouvé, jamais dans une déclaration. Première
// partie : un montant repère rangé en base n'est dans aucune sortie (journal, cases, FEC, grand livre, recherche en base, récapitulatifs de
// l'export), et lire sa clé fait échouer l'essai. Seconde partie : dans tout le code, seule la route de l'écran connaît ces clés. Pour s'en
// servir ailleurs un jour, il faut d'abord l'accord écrit de l'utilisateur, jamais corriger cet essai pour qu'il passe ; seul l'écran de cette route
// complétera la liste des noms. Limite : une clé cachée exprès dans le code passe ; la relecture la cherche. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { extractText, getDocumentProxy } from 'unpdf';
import { CLE_CHOIX, CLE_LISTE, opPapiersManquants } from '../api/_compta_papiers_manquants.js';
import { TABLES, chercherBase } from '../api/_compta_base.js';
import { rangerFormeFec } from '../api/_compta_fec_forme.js';
import { opGrandLivre } from '../api/_compta_grand_livre.js';
import { exportTout } from '../api/_export_tables.js';
import { masquerObjet, nomSecret } from '../api/_secret.js';
import { VERSION_LISTE } from '../compta/preuves/papiers-manquants.js';
import { AN, MAJ, P, monde } from './monde-sans-justificatif.js';

/** montant repère, en centimes ; et toutes les façons de l'écrire, en centimes ou en euros */
const REPERE = 987654321, ECRIT = /987[\s.,\u00a0\u202f]?654[\s.,\u00a0\u202f]?321|9[\s.,\u00a0\u202f]?876[\s.,\u00a0\u202f]?54[34]/;
const LIGNE = { id: 'PAPIER-REPERE', entite: 'lmnp', annee: AN, papier: 'Facture ZORGLUB', pour: 'charge', attendu: 'TTC', cherche: ['OneDrive'], trouve: null };
const LIGNES = [P(1, -3490), P(2, -120000), P(3, 50000, { regle: 'recette' })];

/** range le provisoire par la vraie route, comme l'écran @param {any} depot */
async function ranger(depot) {
  await depot.etatEcrire(CLE_LISTE, { version: VERSION_LISTE, maj: MAJ, lignes: [LIGNE] });
  const appel = async (/** @type {any} */ requete) => { /** @type {any} */ let r; await opPapiersManquants({ url: '/', headers: {}, ...requete }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c }; }, guard: () => true, isLoggedIn: () => true, porte: async () => {}, maintenant: () => MAJ, depot }); return r; };
  const { c } = await appel({ method: 'GET' }), r = await appel({ method: 'POST', body: { id: LIGNE.id, choix: 'avancer', provisoire: true, montant: REPERE, empreinte: c.lignes[0].empreinte, vu: null } });
  assert.deepEqual([r.s, r.c.ok], [200, true]); assert.equal((await depot.etatLire(CLE_CHOIX)).choix[LIGNE.id].montant, REPERE);
}
/** toute lecture qui nomme ou couvre une des deux clés est notée @param {any} depot @returns {string[]} */
function surveiller(depot) {
  const lus = /** @type {string[]} */ ([]), couvre = (/** @type {any} */ c) => [CLE_LISTE, CLE_CHOIX].some((k) => k === c), debut = (/** @type {any} */ p) => [CLE_LISTE, CLE_CHOIX].some((k) => k.startsWith(String(p)));
  for (const m of ['etatLire', 'etatLireMaj']) { const vrai = depot[m]; depot[m] = async (/** @type {any[]} */ ...a) => { if (couvre(a[0])) lus.push(`${m} ${a[0]}`); return vrai.apply(depot, a); }; }
  for (const m of ['etatPrefixe', 'etatNoms']) { const vrai = depot[m]; depot[m] = async (/** @type {any[]} */ ...a) => { if (debut(a[0])) lus.push(`${m} ${a[0]}`); return vrai.apply(depot, a); }; }
  if (depot.etatPlusieurs) { const vrai = depot.etatPlusieurs; depot.etatPlusieurs = async (/** @type {any[]} */ ...a) => { for (const c of a[0]) if (couvre(c)) lus.push(`etatPlusieurs ${c}`); return vrai.apply(depot, a); }; }
  return lus;
}
/** tout ce que les comptes rendent, après un vrai calcul @param {boolean} avec le provisoire est rangé avant le calcul */
async function sorties(avec) {
  const m = await monde({ lignes: LIGNES, sansCalcul: true }); if (avec) await ranger(m.depot);
  const lus = surveiller(m.depot), journal = await m.calculer(); assert.equal(journal.ok, true, journal.code);
  const forme = await rangerFormeFec(AN, 'LMNP', { depot: m.depot, faits: m.faits, porte: async () => {}, maintenant: () => MAJ, siren: null }); assert.equal(forme.ok, true, forme.code);
  /** @type {Record<string, any>} */ const s = { journal, forme };
  for (const [cle, v] of m.depot.etat) if (cle !== CLE_LISTE && cle !== CLE_CHOIX) s[`base ${cle}`] = v;
  for (const table of TABLES) for (const domaine of [undefined, 'lmnp', 'fci', 'chelsy', 'perso']) for (const q of [undefined, 'repere', String(REPERE)]) {
    // les relevés inventés et le classement inventés n'ont pas de quoi rendre ces deux tables : leur erreur est comparée comme une réponse
    const { ms: _duree, ...r } = /** @type {any} */ (await chercherBase({ table, an: AN, max: 2000, ...(domaine ? { domaine } : {}), ...(q ? { q } : {}) }, { depot: m.depot, faits: m.faits }).catch((e) => { if (!['soldes', 'classement'].includes(table)) throw e; return { erreur: String(e.message) }; })); s[`chercher ${table} ${domaine} ${q}`] = r;
  }
  const garde = console.log; console.log = () => {};
  try { for (const format of ['json', 'csv']) { const res = /** @type {any} */ ({ setHeader() {}, end(/** @type {any} */ t) { s[`grand livre ${format}`] = t; } }); await opGrandLivre({ url: `/api/home?op=grand-livre-lmnp&an=${AN}&format=${format}`, method: 'GET', headers: {} }, res, { send: (/** @type {any} */ _r, /** @type {number} */ c, /** @type {any} */ v) => { s[`grand livre ${format}`] = [c, v]; }, guard: () => true, depot: m.depot, faits: m.faits }); } } finally { console.log = garde; }
  return { s: JSON.parse(JSON.stringify(s)), lus, depot: m.depot };
}

test('BLOQUANT : journal, cases, FEC, grand livre et recherche en base : identiques avec et sans provisoire, montant nulle part, clés jamais lues', async () => {
  const sans = await sorties(false), avec = await sorties(true);
  assert.deepEqual(avec.lus, []); assert.deepEqual(avec.s, sans.s); for (const [quoi, v] of Object.entries(avec.s)) assert.doesNotMatch(JSON.stringify(v), ECRIT, quoi);
  // l'essai regarde de vraies sorties, pas du vide
  assert.ok(sans.s[`base base-journal-lmnp:${AN}`].journal.ecritures.length > 1); assert.ok(sans.s[`base base-fec-forme:lmnp:${AN}`].forme); assert.ok(sans.s[`base base-cases-lmnp:${AN}`]); assert.ok(sans.s['chercher banque undefined undefined'].nombre > 1); assert.ok(sans.s['grand livre csv'].length > 0);
});

test('le repère et la surveillance attrapent bien une fuite', async () => {
  for (const t of ['987654321', '9876543,21', '9876543.21', '9 876 543,21', '9\u202f876\u202f543,21', '9.876.543,21', '9876543', '9 876 543', '9876544', '-9876543,21']) assert.match(t, ECRIT, t); // inventé
  const { depot } = await monde({ lignes: LIGNES, sansCalcul: true }); await ranger(depot); /** @type {any} */ (depot).etatPlusieurs = async () => new Map(); const lus = surveiller(depot);
  await depot.etatLire(CLE_CHOIX); await depot.etatLireMaj(CLE_LISTE); await depot.etatPrefixe('prov'); await depot.etatNoms('', 'x'); await depot.etatLire(`base-banque:${AN}`); await depot.etatPrefixe('base-'); await /** @type {any} */ (depot).etatPlusieurs(['x', CLE_CHOIX]); assert.equal(lus.length, 5);
});

test('BLOQUANT : export mensuel : le provisoire n\'est que dans la copie brute de la base, avec le mot ; absent des chiffres, décisions, PDF et comptes', async () => {
  const { depot } = await monde({ lignes: LIGNES, sansCalcul: true }); await ranger(depot); const autre = { cle: 'chiffres_connus', valeur: { [`annee${AN}`]: [{ cle: 'x', libelle: 'Inventé', montant: 12.5, source: 's', date: '2031-01-01' }] }, maj: MAJ };
  const etat = [autre, { cle: 'decide:x', valeur: { choix: 'rien' }, maj: MAJ }], prov = [CLE_LISTE, CLE_CHOIX].map((cle) => ({ cle, valeur: depot.etat.get(cle), maj: MAJ })), faire = (/** @type {any[]} */ qg_etat) => exportTout({ tables: { qg_etat, qg_pieces: [] }, version: 'x', le: MAJ });
  const sans = faire(etat).fichiers, avec = faire([...etat, ...prov]).fichiers; assert.deepEqual(Object.keys(avec).sort(), Object.keys(sans).sort());
  for (const nom of ['chiffres-connus.csv', 'decisions-base.csv', 'export-compta.pdf']) assert.ok(avec[nom], nom); assert.ok(Object.keys(avec).some((f) => f.startsWith('compta/')) && Object.keys(avec).some((f) => f.startsWith('recapitulatifs/')));
  const lire = async (/** @type {any} */ v) => (typeof v === 'string' ? v : (await extractText(await getDocumentProxy(new Uint8Array(v)), { mergePages: true })).text);
  for (const f of Object.keys(avec)) { const t = await lire(avec[f]); if (f === 'tables/qg_etat.csv') { assert.match(t, ECRIT); assert.match(t, /provisoire/); continue; } assert.doesNotMatch(t, ECRIT, f); if (f !== 'LISEZ-MOI.txt') assert.equal(t, await lire(sans[f]), f); }
});

test('sauvegarde : les deux clés y sont, telles quelles ; un chiffre donné par l\'utilisateur ne se perd pas', async () => {
  const { depot } = await monde({ lignes: LIGNES, sansCalcul: true }); await ranger(depot); for (const cle of [CLE_LISTE, CLE_CHOIX]) { assert.ok(!nomSecret(cle)); assert.deepEqual(masquerObjet({ cle, valeur: depot.etat.get(cle) }), { cle, valeur: depot.etat.get(cle) }); }
});

// ——— le code : tout fichier du dépôt qui tourne ou se déploie, sauf les essais, les documents et ce qui est installé
const RACINE = new URL('../', import.meta.url), ROUTE = 'api/_compta_papiers_manquants.js', MODULE = 'compta/preuves/papiers-manquants.js';
const HORS = new Set(['node_modules', '.git', 'tests', 'docs', 'graphify-out', '.codegraph', '.claude', 'skills-a-installer', 'research_notes', 'reports']), TEXTE = /\.(?:[cm]?[jt]sx?|json|ya?ml|sh|sql|html|css|py|ps1|bat|cmd|toml|txt)$/;
/** @param {string} d @returns {string[]} */
const sous = (d) => readdirSync(new URL(d || '.', RACINE), { withFileTypes: true }).flatMap((e) => (HORS.has(e.name) ? [] : e.isDirectory() ? sous(`${d}${e.name}/`) : TEXTE.test(e.name) ? [d + e.name] : []));
const FICHIERS = [...sous(''), ...readdirSync(new URL('docs/', RACINE)).filter((f) => f.endsWith('.sql')).map((f) => `docs/${f}`)], CODE = new Map(FICHIERS.map((f) => [f, readFileSync(new URL(f, RACINE), 'utf8')]));
const quiDit = (/** @type {RegExp} */ re, code = CODE) => [...code].filter(([, t]) => re.test(t)).map(([f]) => f).sort();
const CLES = /provisoire-papiers/, NOMS = /papiers-manquants|_compta_papiers_manquants|opPapiersManquants/;

const MORCEAUX = /provisoire-?['"`]\s*(?:\+|,\s*['"`]papiers)|['"`]provisoire-(?!papiers)|['"`]-papiers/;

test('BLOQUANT : seule la route connaît les clés ; seul home.js appelle la route ; seule la route lit le module', () => {
  for (const d of ['api/home.js', 'public/', 'config/', 'supabase/', '.github/workflows/', 'robots/', 'scripts/', 'pc/', 'docs/schema-memoire.sql']) assert.ok(FICHIERS.some((f) => f.startsWith(d)), `${d} regardé`);
  assert.deepEqual(quiDit(CLES), [ROUTE], 'un autre fichier nomme les clés du provisoire'); assert.deepEqual(quiDit(MORCEAUX), [], 'clé fabriquée en morceaux');
  assert.deepEqual(quiDit(NOMS), ['api/_lib.js', ROUTE, 'api/home.js', MODULE, 'config/inventaire.json'].sort(), 'un autre fichier appelle l’opération, la route ou le module');
  assert.deepEqual(quiDit(/(?:from|import\(?)\s*\(?['"`][^'"`]*preuves\/papiers-manquants/), [ROUTE]); assert.deepEqual(quiDit(/import\(\s*['"`][^'"`]*_compta_papiers_manquants/), ['api/home.js']); assert.equal((CODE.get('api/home.js') || '').split('_compta_papiers_manquants').length, 2);
  assert.doesNotMatch(CODE.get('api/_lib.js') || '', /import[^;]*papiers.manquants/);
  for (const t of ["['provisoire','papiers','choix'].join('-')", '`provisoire-${x}`', "'provisoire' + '-papiers'"]) assert.match(t, MORCEAUX, t);
  // la règle attrape un fichier de plus, quel que soit son dossier
  assert.deepEqual(quiDit(CLES, new Map([...CODE, ['supabase/functions/x/index.ts', `lire('${CLE_CHOIX}')`]])), [ROUTE, 'supabase/functions/x/index.ts']);
});

/** début de clé écrit en clair dans une lecture par préfixe @param {string} t @returns {string[]} */
const prefixes = (t) => [...t.matchAll(/cle=like\.([^'"`$*&\s]+)|(?:cle=like\.\$\{encodeURIComponent\(|etatPrefixe\(|etatNoms\()\s*['"`]([^'"`$*]*)/g)].map((m) => m[1] ?? m[2]);
/** requête sur qg_etat sans clé exacte ni début de clé écrit : elle peut rendre toute la base (« on_conflict » : écriture) @param {string} t */
const requeteLarge = (t) => [...t.matchAll(/qg_etat\?[^'"`\n]*/g)].some(([q]) => !/[?&](?:cle=(?:eq|in)\.|cle=like\.[^*%\s]|on_conflict=)/.test(q));
/** requête sur une table dont le nom est calculé : peut être qg_etat @param {string} t */
const tableCalculee = (t) => /\$\{[\w.]+\}\?[^'"`\n]*(?<!\$)\b(?:select|order|limit)=/.test(t);
/** SQL : table entière, ou condition sur la clé qui laisse passer le provisoire @param {string} t */
const sqlLarge = (t) => [...t.matchAll(/(?:from|join)\s+(?:public\.)?qg_etat\b[^;\n]*/gi)].some(([q]) => {
  if (/\bcle\s*(?:=|in\b)/i.test(q)) return false;
  const re = /\bcle\s*~\*?\s*'([^']*)'/i.exec(q), like = /\bcle\s+i?like\s+'([^'%_]*)/i.exec(q), avant = /\bcle\s*<=?\s*'([^']*)'/i.exec(q), apres = /\bcle\s*>=?\s*'([^']*)'/i.exec(q);
  if (re) return new RegExp(re[1], 'i').test(CLE_CHOIX) || new RegExp(re[1], 'i').test(CLE_LISTE);
  if (like) return CLE_CHOIX.startsWith(like[1]);
  return !((avant && avant[1] <= CLE_LISTE) || (apres && apres[1] > CLE_CHOIX));
});
const quiLit = (/** @type {(t: string) => boolean} */ f) => [...CODE].filter(([, t]) => f(t)).map(([n]) => n).sort();
test('BLOQUANT : aucune lecture par début de clé ne couvre le provisoire ; lectures entières de la base : liste fermée', () => {
  const couvre = [...CODE].flatMap(([f, t]) => prefixes(t).filter((p) => p && CLE_CHOIX.startsWith(p)).map((p) => `${f} : ${p}`)); assert.deepEqual(couvre, []);
  // constantes données comme début de clé : leur valeur, là où elle est écrite
  const noms = new Set([...CODE.values()].flatMap((t) => [...t.matchAll(/etat(?:Prefixe|Noms)\(\s*(?:[A-Z]\w*\.)?([A-Z][A-Z_0-9]+)/g), ...t.matchAll(/cle=like\.\$\{encodeURIComponent\(\s*(?:\w+\.)?([A-Za-z_][\w.]*)/g)].map((m) => String(m[1].split('.').pop()))));
  const valeurs = [...CODE.values()].flatMap((t) => [...t.matchAll(/\b([A-Za-z_]\w*)\s*[:=]\s*['"`]([^'"`$]*)/g)].filter((m) => noms.has(m[1])).map((m) => m[2])); assert.ok(noms.size > 2 && valeurs.length > 2); assert.deepEqual(valeurs.filter((v) => v && CLE_CHOIX.startsWith(v)), []);
  // chacune copie la base telle quelle, ou n'en rend aucun montant (regardées le 27/12/2026)
  assert.deepEqual(quiLit(requeteLarge), ['api/_fichiers_annees.js']); assert.deepEqual(quiLit(sqlLarge), ['docs/fonctions-memoire.sql']);
  assert.deepEqual(quiLit(tableCalculee), ['api/_coeur/base.js', 'api/_garde.js', 'api/_pieces.js']); // fiches du cœur, sauvegarde et export brut, fiches des pièces
  for (const q of ['select=cle,valeur&order=cle', 'order=cle', 'select=valeur&cle=neq.x', 'select=valeur&cle=like.*choix', 'select=valeur&cle=gte.p&cle=lt.q', 'select=valeur&maj=gt.x']) assert.ok(requeteLarge(`rest('qg_etat?${q}')`), q);
  for (const q of ['select=valeur&cle=eq.x', 'on_conflict=cle', 'select=cle&cle=like.base-*']) assert.ok(!requeteLarge(`rest('qg_etat?${q}')`), q);
  assert.ok(tableCalculee('rest(`${T}?select=cle,valeur`)')); for (const c of ['', ' where maj > now()', " where cle ~ '^prov'", " where cle ~ 'choix$'", " where cle like 'prov%'", " where cle >= 'p'", " where cle not like 'x%'"]) assert.ok(sqlLarge(`select valeur from qg_etat${c}`), c);
  for (const c of [" where cle = 'x'", " where cle ~ '^base-'", " where cle like 'base-%'", " where cle >= 'fin:' and cle < 'fin.'"]) assert.ok(!sqlLarge(`select valeur from qg_etat${c}`), c);
  assert.deepEqual(prefixes("depot.etatPrefixe('provisoire-') ; `qg_etat?cle=like.${encodeURIComponent('prov')}*`"), ['provisoire-', 'prov']);
  assert.ok(existsSync(new URL(ROUTE, RACINE)));
});
