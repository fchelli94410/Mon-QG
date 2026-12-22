// Action 52 (22/12/2026) : le dépôt est public, donc aucune donnée personnelle nouvelle n'y entre : téléphone, IBAN, RIB, carte,
// numéro de sécurité sociale, clé secrète, relevé ou document en clair. Ce qui y était déjà est compté par fichier dans
// donnees-publiques.connues.json (des nombres, jamais les valeurs) et ne peut que baisser. Les montants et les noms de config/
// relèvent de l'action 72. Un échec dit le fichier, la ligne et le genre, JAMAIS la valeur : le journal de la recette est public.
// Limites dites : la recette passe après l'envoi de la branche (déjà publique) ; une valeur remplacée par une autre dans un fichier
// listé, une donnée ajoutée puis retirée, un message de commit, une image, un téléphone collé hors 06 et 07, une carte
// de 16 chiffres collés sans le mot « carte » ne sont pas vus :
// la relecture de chaque lot les cherche.
// Après une correction : `node tests/donnees-publiques.test.js --maj` (refuse d'augmenter la liste).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const LISTE = join(RACINE, 'tests/donnees-publiques.connues.json');
/** Total de la liste le 22/12/2026 : il ne peut que baisser. */
const PLAFOND = 41;

const chiffres = (s) => s.replace(/\D/g, '');
const alnum = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const mod97 = (s) => [...s].reduce((r, c) => Number(String(r) + parseInt(c, 36)) % 97, 0);
const luhn = (s) => [...s].reverse().reduce((t, c, i) => t + (i % 2 ? (c > '4' ? c * 2 - 9 : c * 2) : +c), 0) % 10 === 0;

/** Numéros inventés : exemples officiels (IBAN de documentation, tranches de fiction de l'Arcep) ou suites évidentes. */
const IBAN_EXEMPLES = new Set(['DE89370400440532013000', 'FR1420041010050500013M02606', 'FR7630006000011234567890189', 'GB29NWBK60161331926819', 'NL91ABNA0417164300']);
const telInvente = (n) => /^0[1-9](\d)\1{7}$/.test(n) || /^0\d(12345678|23456789|02030405)$/.test(n) || /^0(19900|26191|35301|46571|53649|63998)/.test(n);
/** Longueur officielle de l'IBAN par pays (registre SWIFT), pays plausibles ici. */
const LONGUEUR_IBAN = { FR: 27, MC: 27, DE: 22, NL: 18, BE: 16, LU: 20, ES: 24, IT: 27, PT: 25, IE: 22, GB: 22, CH: 21, LT: 20, AT: 20, EE: 20, MT: 31, CY: 28 };
/** Entre deux groupes : espace (tous genres), point, tiret, barre ; deux au plus. */
const S = '[ \\t.\\-/\\u00a0\\u202f\\u2011]{0,2}';
/** Pas collé à un autre nombre ni à un mot ; « Tél.06… » et « ,06… » sont vus. */
const AVANT = '(?<![A-Za-z0-9_+]|\\d[.-])', APRES = '(?![A-Za-z0-9_]|[.-]\\d)';

const GENRES = [
  // sans séparateur : 06 et 07 seulement (une référence de 10 chiffres commence souvent par 01 à 05)
  ['telephone', new RegExp(`${AVANT}(?:(?:\\+|00)33${S}(?:\\(0\\))?${S}[1-9](?:${S}\\d){8}|0[1-9]([ \\t.\\-/\\u00a0\\u202f\\u2011]{1,2})\\d\\d(?:\\1\\d\\d){3}|0[67]\\d{8})${APRES}`, 'g'),
    (v) => !telInvente('0' + chiffres(v).slice(-9))],
  // regard en avant : un n° de TVA ou un ICS « FR… » juste avant n'avale pas l'IBAN qui suit
  ['iban', new RegExp(`(?<![A-Za-z0-9])(?:IBAN)?(?=((?:${Object.keys(LONGUEUR_IBAN).join('|')})\\d{2}(?:${S}[A-Z0-9]){12,30}))`, 'gi'), (v) => {
    const s = alnum(v), x = s.slice(0, LONGUEUR_IBAN[s.slice(0, 2)]);
    return x.length === LONGUEUR_IBAN[s.slice(0, 2)] && mod97(x.slice(4) + x.slice(0, 4)) === 1 && !IBAN_EXEMPLES.has(x);
  }],
  ['rib', new RegExp(`(?<!\\d)\\d{5}${S}\\d{5}${S}\\d{11}${S}\\d{2}(?!\\d)`, 'g'), (v) => {
    const s = chiffres(v); const r = (a, b) => Number(s.slice(a, b));
    return !/^0+$/.test(s) && (89 * r(0, 5) + 15 * r(5, 10) + 3 * r(10, 21) + r(21, 23)) % 97 === 0;
  }],
  // 16 chiffres collés : seulement près du mot « carte » (une référence sur dix passe la clé par hasard)
  ['carte', new RegExp(`(?<=(?:carte|card|\\bcb|visa|mastercard|amex)[^\\d\\n]{0,40})(?:4\\d|5[1-5]|2[2-7]|3[47])\\d{13,14}(?!\\d)|(?<!\\d|\\d[.,-])(?:(?:4\\d|5[1-5]|2[2-7])\\d\\d([ \\t.\\-\\u00a0\\u202f])\\d{4}\\1\\d{4}\\1\\d{4}|3[47]\\d\\d([ \\t.\\-\\u00a0\\u202f])\\d{6}\\2\\d{5})(?!\\d)`, 'gi'),
    (v) => { const n = chiffres(v); return luhn(n) && !/^(4111|4970100|4444555)/.test(n); }],
  ['secu', new RegExp(`(?<!\\d)[12]${S}\\d\\d${S}(?:0[1-9]|1[0-2])${S}(?:\\d\\d|2[AB])${S}\\d{3}${S}\\d{3}${S}\\d\\d(?!\\d)`, 'g'), (v) => {
    const s = alnum(v), n = s.slice(0, 13).replace('2A', '19').replace('2B', '18');
    return 97 - Number(BigInt(n) % 97n) === Number(s.slice(13));
  }],
  ['secret', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY|sk-(?:ant|proj)-[\w-]{20,}|[sr]k_live_\w{16,}|whsec_\w{20,}|AIza[\w-]{35}|ya29\.[\w-]{20,}|\b1\/\/0[\w-]{30,}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{40,}|AKIA[0-9A-Z]{16}|sbp_[a-f0-9]{40}|sb_secret_[\w-]{20,}|ntn_[A-Za-z0-9]{40,}|\bsecret_[A-Za-z0-9]{40,}|GOCSPX-[\w-]{20,}|xox[abprs]-[\w-]{20,}|xapp-[\w-]{20,}|eyJ[\w-]{15,2000}\.eyJ[\w-]{15,2000}\.[\w-]{20,}|\bpostgres(?:ql)?:\/\/[^\s:/@]+:(?!\$|\[|<)[^\s@/]{6,}@/g, () => true]
];
/** Document ou relevé : jamais suivi en clair. Sortie : tests/donnees-inventees/ (contenu inventé) ou <nom>.enc (chiffré par le
 *  workflow chiffrer-donnees-test.yml). Icônes de l'appli : dessins, pas des documents. */
const DOCUMENT = /(?:\.(?:csv|tsv|txt|pdf|xls[xmb]?|ods|ofx|qif|xml|rtf|docx?|odt|pptx?|eml|msg|mbox|vcf|zip|7z|gz|rar|p12|pfx|jpe?g|png|gif|bmp|heic|webp|tiff?)|(?:^|\/)\.env[^/]*)$/i;
const HORS_DOCUMENT = /^(?:public\/icons|tests\/donnees-inventees)\//;

/** Texte tel qu'un lecteur le voit : UTF-16 décodé, « \n » écrit en toutes lettres = une espace. Binaire : null. */
function enTexte(contenu) {
  if (!Buffer.isBuffer(contenu)) return String(contenu).replace(/\\[nrt]/g, '  ');
  const debut = contenu.subarray(0, 2).toString('hex');
  if (debut === 'fffe') return enTexte(contenu.toString('utf16le'));
  if (debut === 'feff') return enTexte(Buffer.from(contenu.subarray(0, contenu.length & ~1)).swap16().toString('utf16le'));
  return contenu.subarray(0, 8000).includes(0) ? null : enTexte(contenu.toString('utf8'));
}

/** @param {string} nom @param {Buffer|string} contenu @returns {{genre:string,ligne:number}[]} ligne 0 = le nom du fichier */
export function relever(nom, contenu) {
  const vus = DOCUMENT.test(nom) && !HORS_DOCUMENT.test(nom) ? [{ genre: 'document', ligne: 0 }] : [];
  const texte = nom.replace(/\n/g, ' ') + '\n' + (enTexte(contenu) ?? '');
  for (const [genre, re, vrai] of /** @type {[string, RegExp, (v:string)=>boolean][]} */ (GENRES)) {
    for (const m of texte.matchAll(re)) if (vrai(m[1] && m[1].length > 9 ? m[1] : m[0])) vus.push({ genre, ligne: texte.slice(0, m.index).split('\n').length - 1 });
  }
  return vus;
}
/** Un nom de fichier peut lui-même porter un numéro : jamais montré. */
const masquer = (k) => k.replace(/\d(?:[ ._-]?\d){7,}/g, '…');

function releverDepot() {
  const noms = execFileSync('git', ['ls-files', '-z'], { cwd: RACINE, maxBuffer: 1 << 26 }).toString().split('\0').filter((f) => f && f !== 'package-lock.json');
  const cas = {}, lignes = [];
  for (const f of noms) {
    let c; try { c = readFileSync(join(RACINE, f)); } catch { continue; }
    for (const { genre, ligne } of relever(f, c)) { const k = `${f} · ${genre}`; cas[k] = (cas[k] || 0) + 1; lignes.push({ k, ligne }); }
  }
  return { cas, lignes, nb: noms.length };
}
const total = (cas) => Object.values(cas).reduce((a, b) => a + b, 0);
const nouveaux = (cas, connus) => Object.keys(cas).filter((k) => cas[k] > (connus[k] || 0));

if (process.argv.includes('--maj')) {
  const { cas } = releverDepot(), avant = JSON.parse(readFileSync(LISTE, 'utf8')).cas;
  const plus = nouveaux(cas, avant);
  if (plus.length) { console.error('Refusé, donnée nouvelle :\n' + plus.map(masquer).join('\n')); process.exit(1); }
  writeFileSync(LISTE, JSON.stringify({ _note: 'Action 52 : ce qui était déjà dans le dépôt le 22/12/2026, compté par fichier et par genre, sans les valeurs. Ne peut que baisser.', cas: Object.fromEntries(Object.entries(cas).sort()) }, null, 1) + '\n');
  process.exit(0);
}

test('action 52 : aucune donnée personnelle nouvelle dans le dépôt public', () => {
  const connus = JSON.parse(readFileSync(LISTE, 'utf8')).cas;
  const { cas, lignes, nb } = releverDepot();
  assert.ok(nb > 1000, `tous les fichiers suivis sont lus (${nb})`);
  const plus = nouveaux(cas, connus);
  assert.equal(plus.length, 0, 'Donnée personnelle dans le dépôt public (à mettre en base, à chiffrer, ou contenu inventé dans tests/donnees-inventees/) :\n'
    + plus.map((k) => `- ${masquer(k)} : ${connus[k] || 0} → ${cas[k]}, ligne(s) ${lignes.filter((l) => l.k === k).map((l) => l.ligne).join(', ')}`).join('\n'));
  assert.ok(Object.values(connus).every((n) => Number.isInteger(n) && n > 0), 'la liste ne porte que des nombres entiers positifs');
  assert.ok(total(connus) <= PLAFOND, `la liste ne peut que baisser : ${total(connus)} > ${PLAFOND}`);
});

test('action 52 : le relevé voit chaque genre, sous plusieurs écritures (valeurs fabriquées ici, jamais écrites en entier)', () => {
  const g = (t, n = 'a.js') => relever(n, t).map((x) => x.genre);
  const voit = (genre, textes) => { for (const t of textes) assert.ok(g(t).includes(genre), `${genre} non vu : ${t}`); };
  const tel = ['6', '51', '87', '42', '13'], colle = tel.join('');
  const zero = [' ', '.', '-', '/', '\t', '  ', '\u00a0', '\u2011'].map((s) => `x 0${tel.join(s)} y`);
  voit('telephone', [...zero, `x 0${colle}`, `Tél.0${colle}`, `a,0${colle},b`, `["a","0${colle}"]`, `Nom\\n0${tel.join(' ')}\\nParis`, `+33 ${tel.join(' ')}`, `+33${colle}`, `+33 6 ${colle.slice(1)}`, `0033${colle}`, `+33 (0)${tel.join(' ')}`, `12,0${colle}`, `0${colle},07`, `0${colle}/07`]);
  const bban = '18206' + '00041' + '65123456789' + '43'; let k = 2; while (mod97(bban + 'FR' + String(k).padStart(2, '0')) !== 1) k++;
  const i = 'FR' + String(k).padStart(2, '0') + bban, i4 = (s) => i.replace(/(.{4})/g, `$1${s}`);
  voit('iban', [i, i4(' '), i4('.'), i4('-'), i4('  '), i.toLowerCase(), 'IBAN' + i, `iban\\n${i}`, `${i} TOTAL`, `TVA FR12345678901 IBAN ${i}`, `FR12ZZZ123456 ${i4(' ')}`]);
  let cle = 0; while ((89 * 18206 + 15 * 41 + 3 * 65123456789 + cle) % 97) cle++;
  voit('rib', ['', ' ', '-', '.', '/', '  '].map((s) => ['18206', '00041', '65123456789', String(cle).padStart(2, '0')].join(s)));
  const luhnise = (p) => p + [...'0123456789'].find((c) => luhn(p + c));
  const v = luhnise('513283004512987'), mc2 = luhnise('222183004512987'), amex = luhnise('37128300451298');
  const g4 = (c, s) => c.match(/.{4}/g).join(s);
  voit('carte', [g4(v, ' '), g4(v, '-'), g4(v, '.'), `a,${g4(v, ' ')}`, g4(mc2, ' '), `${amex.slice(0, 4)} ${amex.slice(4, 10)} ${amex.slice(10)}`, `carte : ${v}`, `"card": "${amex}"`]);
  const ss = '1840775' + '123456', fin = String(97 - Number(BigInt(ss) % 97n)).padStart(2, '0');
  voit('secu', ['', ' ', '.', '-', '\u00a0'].map((s) => ['1', '84', '07', '75', '123', '456', fin].join(s)));
  const z = 'a1B2'.repeat(12);
  voit('secret', ['sk-' + 'ant-' + z, 'sk-' + 'proj-' + z, 'sk_' + 'live_' + z, 'whsec' + '_' + z, 'AI' + 'za' + z.slice(0, 35), 'ya' + '29.' + z, '1/' + '/0' + z, 'gh' + 'p_' + z.slice(0, 36), 'github' + '_pat_' + z, 'AK' + 'IA' + 'A1B2'.repeat(4), 'sbp' + '_' + 'a1b2'.repeat(10), 'sb_' + 'secret_' + z, 'nt' + 'n_' + z, 'secret' + '_' + z, 'GOC' + 'SPX-' + z, 'xo' + 'xb-' + z, 'xa' + 'pp-' + z, ['ey' + 'J' + z, 'ey' + 'J' + z, z].join('.'), 'postgres:' + '//moi:' + 'motdepasse1' + '@hote/base', '-----BEGIN ' + 'PRIVATE KEY-----']);
  for (const n of ['tests/donnees/releve.txt', 'x/Export.CSV', 'a.pdf', 'capture.png', 'camt.xml', '.env.local', 'cle.p12']) assert.deepEqual(g('', n), ['document'], n);
  for (const n of ['tests/donnees/releve.txt.enc', 'tests/donnees-inventees/releve.csv', 'public/icons/icon-192.png', 'config/x.json']) assert.deepEqual(g('', n), [], n);
  const u = Buffer.from('\ufeff' + `tel 0${tel.join(' ')}`, 'utf16le');
  assert.deepEqual(relever('a.js', u).map((x) => x.genre), ['telephone'], 'UTF-16 (PowerShell)');
  assert.deepEqual(relever('a.js', Buffer.from(u).swap16()).map((x) => x.genre), ['telephone'], 'UTF-16 inversé');
  assert.deepEqual(relever(`appel 0${tel.join(' ')}.js`, ''), [{ genre: 'telephone', ligne: 0 }], 'numéro dans le nom du fichier');
  assert.equal(masquer(`appel 0${tel.join(' ')}.js · telephone`), 'appel ….js · telephone');
  assert.deepEqual(relever('a.js', `un\ndeux 0${colle}`), [{ genre: 'telephone', ligne: 2 }], 'bonne ligne');
});

test('action 52 : dates, montants, références et numéros inventés ne sont pas pris pour des données réelles', () => {
  const colles = ['0123456789', '0370052920', '4970531234567890', '20261222171736', 'a1b2'.repeat(16)];
  for (const t of ['06.01 06.01.26 12,50', '2026-12-22 17:17', '1 234 567', '06 12 34 56 78', '01 02 03 04 05', '+33 6 00 00 00 00', '01 23 45 67 89', [...IBAN_EXEMPLES].join(' ; '), '4111 1111 1111 1111', ...colles]) assert.deepEqual(relever('a.js', t), [], t);
});

test('action 52 : une donnée de plus dans un fichier déjà listé est refusée ; une de moins passe', () => {
  assert.deepEqual(nouveaux({ 'a · iban': 2 }, { 'a · iban': 1 }), ['a · iban']);
  assert.deepEqual(nouveaux({ 'a · iban': 1 }, { 'a · iban': 1, 'b · secret': 3 }), []);
});
