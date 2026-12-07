// Excel des sites (scripts/tableau-sites-excel.py, COL14, 07/12/2026) : la Description de Franck (valeur et style) est gardée à
// l'identique, jamais reprise de config ; Description orpheline ou fichier non lu = rien n'est écrit ; mêmes cases sûres et même
// compteur que l'écran ; colonne Payeur masquée ; les preuves douteuses (aVerifier, transfert, publicité) ne sont jamais vertes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, statSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tableauSites, listeDeDepart, compteurCases, CASES_COMPTEES } from '../api/_sites.js';

const SCRIPT = new URL('../scripts/tableau-sites-excel.py', import.meta.url).pathname;
const OK = spawnSync('python3', ['-c', 'import openpyxl']).status === 0;
const lancer = (...a) => spawnSync('python3', [SCRIPT, ...a], { encoding: 'utf8' });
const py = (code, f) => { const r = spawnSync('python3', ['-c', code, f], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const LIRE = `import sys, json
from openpyxl import load_workbook
s = load_workbook(sys.argv[1])['Sites']; t = [c.value for c in s[3]]; i = t.index('Description')
lignes = {str(l[0].value): l for l in s.iter_rows(min_row=4)}
vert = lambda c: bool(c.fill.fgColor.rgb and str(c.fill.fgColor.rgb).endswith('E2F0D9'))
print(json.dumps({'tete': t, 'a2': s['A2'].value,
  'd': {n: l[i].value for n, l in lignes.items()},
  'style5': {'gras': lignes['5'][i].font.b, 'couleur': str(lignes['5'][i].font.color.rgb if lignes['5'][i].font.color else ''), 'fond': str(lignes['5'][i].fill.fgColor.rgb)},
  'vert': [c.coordinate for l in s.iter_rows(min_row=4) for c in l if vert(c)],
  'verts': {n: [t[c.column - 1] for c in l if vert(c)] for n, l in lignes.items()},
  'cel': {n: {t[k]: l[k].value for k in range(len(t))} for n, l in lignes.items()}}, ensure_ascii=False))`;
const lire = (f) => JSON.parse(py(LIRE, f));
const ecrire = (f, code) => py(`import sys
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill
w = load_workbook(sys.argv[1]); s = w['Sites']; t = [c.value for c in s[3]]
def ligne(n): return next(l for l in s.iter_rows(min_row=4) if l[0].value == n)
${code}
w.save(sys.argv[1])`, f);
const dossier = () => mkdtempSync(join(tmpdir(), 'sites-xlsx-'));

test('Excel : aucun fichier actuel lu = rien écrit (sauf --premier) ; fichier illisible = rien écrit', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  const r = lancer(f);
  assert.notEqual(r.status, 0); assert.match(r.stdout, /Aucun fichier actuel lu/); assert.equal(existsSync(f), false);
  assert.notEqual(lancer(join(d, 'autre.xlsx'), '--existant', join(d, 'absent.xlsx')).status, 0);
  assert.equal(lancer(f, '--premier').status, 0); assert.ok(existsSync(f));
  const casse = join(d, 'casse.xlsx'); writeFileSync(casse, 'pas un classeur');
  assert.notEqual(lancer(casse).status, 0);
  assert.equal(readFileSync(casse, 'utf8'), 'pas un classeur');
});

test('Excel : la Description (valeur ET style) est gardée à l’identique ; ancien titre lu ; jamais reprise de config ni verte', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  ecrire(f, `c = ligne(5)[t.index('Description')]; c.value = 'Ma note  « é » \\nligne 2'
c.font = Font(bold=True, color='FFC00000'); c.fill = PatternFill('solid', fgColor='FFFFFF00')`);
  assert.equal(lancer(f).status, 0);
  let r = lire(f);
  assert.equal(r.d['5'], 'Ma note  « é » \nligne 2');
  assert.deepEqual(r.style5, { gras: true, couleur: 'FFC00000', fond: 'FFFFFF00' }, 'style de Franck gardé');
  assert.equal(r.d['6'], null, 'aucune Description reprise de config');
  assert.ok(r.tete.includes('Description') && !r.tete.includes('Description (Franck)') && r.tete.includes('Mail qui reçoit'));
  const col = String.fromCharCode(64 + r.tete.indexOf('Description') + 1);
  assert.ok(!r.vert.some((c) => c.replace(/\d+$/, '') === col), 'Description jamais verte');
  // M2 : ancien titre « Description (Franck) » lu ; réécrit sous « Description »
  ecrire(f, `s.cell(row=3, column=t.index('Description') + 1).value = 'Description (Franck)'
ligne(6)[t.index('Description')].value = 'note sous l’ancien titre'`);
  assert.equal(lancer(f).status, 0);
  r = lire(f);
  assert.equal(r.d['6'], 'note sous l’ancien titre');
  assert.equal(r.d['5'], 'Ma note  « é » \nligne 2');
});

test('Excel : une Description sans ligne correspondante = erreur, rien écrit (M1)', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  for (const [nom, code] of [
    ['N° absent de la liste', `s.append([999] + [None] * (len(t) - 2) + ['note du site 999'])`],
    ['ligne ajoutée sans N°', `s.append([None] * (len(t) - 1) + ['note perdue'])`],
    ['ligne 49 retirée de la liste', `s.append([49] + [None] * (len(t) - 2) + ['ancienne note'])`]]) {
    const d = dossier(), f = join(d, 'tableau.xlsx');
    assert.equal(lancer(f, '--premier').status, 0);
    ecrire(f, code);
    const avant = statSync(f).mtimeMs, taille = statSync(f).size;
    const res = lancer(f);
    assert.notEqual(res.status, 0, nom); assert.match(res.stdout, /Descriptions sans ligne correspondante/, nom);
    assert.equal(statSync(f).mtimeMs, avant, nom); assert.equal(statSync(f).size, taille, nom);
  }
});

test('Excel : mêmes cases sûres et même compteur que l’écran ; Payeur masqué ; preuves douteuses jamais vertes', { skip: !OK && 'python3 + openpyxl absents' }, () => {
  const d = dossier(), f = join(d, 'tableau.xlsx');
  assert.equal(lancer(f, '--premier').status, 0);
  const r = lire(f);
  const [, sures, total] = r.a2.match(/^vert = information vérifiée avec sa source — (\d+) cases sûres sur (\d+)/).map(Number);
  assert.equal(sures, r.vert.length, 'compteur = cases vertes');
  const ecran = compteurCases(tableauSites(listeDeDepart().liste, {}, '2026-12-07'));
  assert.deepEqual({ sures, total }, ecran, 'même X et même Y qu’à l’écran');
  assert.equal(total, Object.keys(r.cel).length * CASES_COMPTEES.length);
  // M4 : IBAN de RED by SFR masqué ; aucune suite de 12 chiffres dans la colonne Payeur
  const PAYEUR = 'Payeur (compte, carte, PayPal, IBAN)';
  assert.match(r.cel['7'][PAYEUR], /IBAN …4242/); assert.doesNotMatch(r.cel['7'][PAYEUR], /2763|FR76/);
  for (const [n, c] of Object.entries(r.cel)) assert.doesNotMatch(String(c[PAYEUR] || ''), /\d(?:[ .*-]?\d){11}/, `n° ${n}`);
  // G3 : adresses « à vérifier » (n° 17, 50) blanches ; G2 : mails douteux (n° 11, 27, 30, 40) blancs, avec leur raison
  for (const n of ['17', '50']) assert.ok(!r.verts[n].includes('Adresse de connexion'), `n° ${n}`);
  for (const [n, raison] of [['11', /publicité/], ['27', /transfert/], ['30', /Tribunal Digital/], ['40', /WDRP/]]) {
    assert.ok(!r.verts[n].includes('Mail qui reçoit'), `n° ${n}`); assert.match(r.cel[n]['Mail qui reçoit'], raison, `n° ${n}`);
  }
  // chaque case verte est une case comptée par l'écran, jamais la Description ni l'arrivée des factures
  const comptees = ['Site', 'Adresse de connexion', 'Identifiant', 'Mode de connexion', 'Module', PAYEUR, 'Mail qui reçoit'];
  for (const [n, v] of Object.entries(r.verts)) for (const titre of v) assert.ok(comptees.includes(titre), `n° ${n} : ${titre}`);
});
