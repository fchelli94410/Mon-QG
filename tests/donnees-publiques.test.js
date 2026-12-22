// Action 52 (22/12/2026) : le dépôt est public, donc aucune donnée personnelle nouvelle n'y entre : téléphone, IBAN, RIB, carte,
// numéro de sécurité sociale, clé secrète, relevé ou document en clair. Ce qui y était déjà est compté par fichier dans
// donnees-publiques.connues.json (des nombres, jamais les valeurs) et ne peut que baisser. Les montants et les noms de config/
// relèvent de l'action 72. Un échec dit le fichier, la ligne et le genre, JAMAIS la valeur : le journal de la recette est public.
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
const PLAFOND = 44;

const chiffres = (s) => s.replace(/\D/g, '');
const mod97 = (s) => [...s].reduce((r, c) => Number(String(r) + parseInt(c, 36)) % 97, 0);
const luhn = (s) => [...s].reverse().reduce((t, c, i) => t + (i % 2 ? (c > '4' ? c * 2 - 9 : c * 2) : +c), 0) % 10 === 0;

/** Numéros inventés : exemples officiels (IBAN de documentation, tranches de fiction de l'Arcep) ou suites évidentes. */
const IBAN_EXEMPLES = new Set(['DE89370400440532013000', 'FR1420041010050500013M02606', 'FR7630006000011234567890189', 'GB29NWBK60161331926819', 'NL91ABNA0417164300']);
const telInvente = (n) => /^0[1-9](\d)\1{7}$/.test(n) || /^0\d(12345678|23456789)$/.test(n) || /^0(19900|26191|35301|46571|53649|63998)/.test(n);
const S = '[ .\\-\\u00a0\\u202f]';

const GENRES = [
  ['telephone', new RegExp(`(?<![\\w.,/-])(?:(?:\\+|00)33${S}?(?:\\(0\\))?${S}?|0)[1-9](?:(${S}?)\\d\\d)(?:\\1\\d\\d){3}(?![\\w]|[.,-]\\d)`, 'g'),
    (v) => { const n = '0' + chiffres(v.replace('(0)', '')).slice(-9); return !telInvente(n); }],
  ['iban', /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ \u00a0\u202f-]?[A-Z0-9]){11,30}(?![A-Za-z0-9])/g, (v) => {
    const s = v.replace(/[^A-Z0-9]/g, '');
    // le texte qui suit peut être avalé (« … 189 TOTAL ») : longueurs officielles essayées aussi
    return [s.length, 27, 24, 22, 20, 18, 16].some((l) => { const x = s.slice(0, l); return l >= 15 && x.length === l && mod97(x.slice(4) + x.slice(0, 4)) === 1 && !IBAN_EXEMPLES.has(x); })
      && ![...IBAN_EXEMPLES].some((x) => s.startsWith(x));
  }],
  ['rib', /(?<!\d)\d{5}[ \u00a0]?\d{5}[ \u00a0]?\d{11}[ \u00a0]?\d{2}(?!\d)/g, (v) => {
    const s = chiffres(v); const r = (a, b) => Number(s.slice(a, b));
    return s.slice(0, 21) !== '0'.repeat(21) && (89 * r(0, 5) + 15 * r(5, 10) + 3 * r(10, 21) + r(21, 23)) % 97 === 0;
  }],
  ['carte', /(?<![\d.,-])[3-6]\d{3}(?:[ \u00a0-]?\d{4}){3}(?![\d.,-]\d|\d)/g, (v) => luhn(chiffres(v)) && !/^(4111|4970100|4444555)/.test(chiffres(v)) && !/^(\d)\1+$/.test(chiffres(v))],
  ['secu', /(?<!\d)[12] ?\d\d ?(?:0[1-9]|1[0-2]) ?(?:\d\d|2[AB]) ?\d{3} ?\d{3} ?\d\d(?!\d)/g, (v) => {
    const s = v.replace(/ /g, ''); const n = s.slice(0, 13).replace('2A', '19').replace('2B', '18');
    return 97 - Number(BigInt(n) % 97n) === Number(s.slice(13));
  }],
  ['secret', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY|sk-ant-[\w-]{20,}|AIza[\w-]{35}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{40,}|AKIA[0-9A-Z]{16}|sbp_[a-f0-9]{40}|sb_secret_[\w-]{20,}|ntn_[A-Za-z0-9]{40,}|GOCSPX-[\w-]{20,}|xox[bp]-[\w-]{20,}|eyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{20,}/g, () => true]
];
/** Document ou relevé : jamais suivi en clair (tests/donnees/<nom>.enc, chiffré par le workflow chiffrer-donnees-test.yml). */
/** Icônes de l'appli : dessins, pas des documents. */
const DOCUMENT = /^(?!public\/icons\/).*\.(csv|tsv|txt|pdf|xls[xmb]?|ods|ofx|qif|docx?|eml|msg|zip|jpe?g|png|heic|webp|tiff?)$/i;

/** @param {string} nom @param {Buffer|string} contenu @returns {{genre:string,ligne:number}[]} */
export function relever(nom, contenu) {
  const vus = DOCUMENT.test(nom) ? [{ genre: 'document', ligne: 0 }] : [];
  if (Buffer.isBuffer(contenu) && contenu.subarray(0, 8000).includes(0)) return vus;
  const texte = String(contenu);
  for (const [genre, re, vrai] of /** @type {[string, RegExp, (v:string)=>boolean][]} */ (GENRES)) {
    for (const m of texte.matchAll(re)) if (vrai(m[0])) vus.push({ genre, ligne: texte.slice(0, m.index).split('\n').length });
  }
  return vus;
}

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
  if (plus.length) { console.error('Refusé, donnée nouvelle :\n' + plus.join('\n')); process.exit(1); }
  writeFileSync(LISTE, JSON.stringify({ _note: 'Action 52 : ce qui était déjà dans le dépôt le 22/12/2026, compté par fichier et par genre, sans les valeurs. Ne peut que baisser.', cas: Object.fromEntries(Object.entries(cas).sort()) }, null, 1) + '\n');
  process.exit(0);
}

test('action 52 : aucune donnée personnelle nouvelle dans le dépôt public', () => {
  const connus = JSON.parse(readFileSync(LISTE, 'utf8')).cas;
  const { cas, lignes, nb } = releverDepot();
  assert.ok(nb > 1000, `tous les fichiers suivis sont lus (${nb})`);
  const plus = nouveaux(cas, connus);
  assert.equal(plus.length, 0, 'Donnée personnelle dans le dépôt public (à mettre en base, à inventer ou à chiffrer) :\n'
    + plus.map((k) => `- ${k} : ${connus[k] || 0} → ${cas[k]}, ligne(s) ${lignes.filter((l) => l.k === k).map((l) => l.ligne).join(', ')}`).join('\n'));
  assert.ok(total(connus) <= PLAFOND, `la liste ne peut que baisser : ${total(connus)} > ${PLAFOND}`);
});

test('action 52 : le relevé voit chaque genre, sous plusieurs écritures (valeurs fabriquées ici, jamais écrites en entier)', () => {
  const g = (t, n = 'a.js') => relever(n, t).map((x) => x.genre);
  const tel = ['6', '51', '87', '42', '13'];
  for (const t of [`0${tel.join(' ')}`, `0${tel.join('.')}`, `0${tel.join('-')}`, `0${tel.join('')}`, `+33 ${tel.join(' ')}`, `+33${tel.join('')}`, `0033${tel.join('')}`, `+33 (0)${tel.join(' ')}`, `"tel":"0${tel.join('')}"`]) assert.deepEqual(g(`x ${t} y`), ['telephone'], t);
  const iban = (p, b) => { for (let k = 2; k < 99; k++) { const c = String(k).padStart(2, '0'); if (mod97(b + p + c) === 1) return p + c + b; } return ''; };
  const i = iban('FR', '18206' + '00041' + '65123456789' + '43');
  assert.equal(i.length, 27); assert.ok(g(`IBAN ${i}`).includes('iban')); assert.ok(g(`IBAN ${i.replace(/(.{4})/g, '$1 ')}`).includes('iban'));
  const base = '18206' + '00041' + '65123456789'; let cle = 0; while ((89 * 18206 + 15 * 41 + 3 * 65123456789 + cle) % 97) cle++;
  assert.ok(g(`rib ${base}${String(cle).padStart(2, '0')}.`).includes('rib'));
  let carte = ''; for (let k = 0; k < 10; k++) if (luhn('513283004512987' + k)) carte = '513283004512987' + k;
  assert.deepEqual(g(`cb ${carte.replace(/(.{4})/g, '$1 ')}`), ['carte']);
  const ss = '1840775' + '123456'; assert.ok(g(`nir ${ss}${String(97 - Number(BigInt(ss) % 97n)).padStart(2, '0')}`).includes('secu'));
  assert.deepEqual(g('sk-' + 'ant-' + 'a1'.repeat(15)), ['secret']); assert.deepEqual(g('-----BEGIN ' + 'PRIVATE KEY-----'), ['secret']);
  for (const n of ['tests/donnees/releve.txt', 'x/Export.CSV', 'a.pdf', 'capture.png']) assert.deepEqual(g('', n), ['document'], n);
  assert.deepEqual(g('', 'tests/donnees/releve.txt.enc'), []);
});

test('action 52 : dates, montants et numéros inventés ne sont pas pris pour des données réelles', () => {
  for (const t of ['06.01 06.01.26 12,50', '2026-12-22 17:17', '1 234 567,89', '06 12 34 56 78', '+33 6 00 00 00 00', '01 23 45 67 89', [...IBAN_EXEMPLES].join(' ; '), '4111 1111 1111 1111', 'a'.repeat(40), '0123456789abcdef']) assert.deepEqual(relever('a.js', t), [], t);
});

test('action 52 : une donnée de plus dans un fichier déjà listé est refusée ; une de moins passe', () => {
  assert.deepEqual(nouveaux({ 'a · iban': 2 }, { 'a · iban': 1 }), ['a · iban']);
  assert.deepEqual(nouveaux({ 'a · iban': 1 }, { 'a · iban': 1, 'b · secret': 3 }), []);
});
