// SEC4, D481 (23/12/2026) : l'import de l'ancien tableau ne remplit que les cases absentes et ne touche jamais aux refus. Tableau, cases et secrets inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { crc32 } from 'node:zlib';
import { commandeCoffre, importer, lireCoffre, ecrireCoffre, TYPE_CS } from '../pc/coffre.mjs';

// petit fichier Excel (zip sans compression) : une seule feuille
function classeur(lignes) {
  const x = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const nom = 'xl/worksheets/sheet1.xml';
  const corps = Buffer.from(`<worksheet><sheetData>${lignes.map((l, i) => `<row>${l.map((v, k) => `<c r="${'ABCDEF'[k]}${i + 1}" t="inlineStr"><is><t>${x(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`);
  const commun = Buffer.alloc(26); commun.writeUInt16LE(20, 0); commun.writeUInt32LE(crc32(corps), 10); commun.writeUInt32LE(corps.length, 14); commun.writeUInt32LE(corps.length, 18); commun.writeUInt16LE(nom.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), commun, Buffer.from(nom), corps]);
  const central = Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), commun, Buffer.alloc(14), Buffer.from(nom)]);
  const fin = Buffer.alloc(22); fin.write('PK\x05\x06', 'latin1'); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(local.length, 16);
  return Buffer.concat([local, central, fin]);
}
const ps = (t) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(`${TYPE_CS}\n${t}`, 'utf16le').toString('base64')], { encoding: 'utf8' });

test('import : aucune ligne du code n’efface un refus ou un essai', () => {
  const code = fs.readFileSync(new URL('../pc/coffre.mjs', import.meta.url), 'utf8');
  const f = code.slice(code.indexOf('export function importer('), code.indexOf('const lanceIci'));
  assert.ok(f.length > 200);
  assert.doesNotMatch(f, /demandes-franck|essais-connexion|effacerEssais/);
  const script = Buffer.from(commandeCoffre('importer', 'MonQG:import').args.at(-1), 'base64').toString('utf16le');
  const tri = script.indexOf('[CoffreQG]::Etat('), ecrit = script.indexOf('::Ecrire("MonQG:n');
  assert.ok(tri > 0 && ecrit > tri, 'le tri des cases déjà remplies passe avant toute écriture');
  assert.equal(script.split('::Ecrire("MonQG:n').length, 3); // nuit et à la main, tous deux après le tri
});

test('import sur un vrai coffre : remplit l’absente et la vide, garde la remplie, refus et essais intacts', { skip: process.platform !== 'win32' && 'coffre de Windows : seulement sur un PC' }, () => {
  for (const n of ['n97', 'n98', 'n99']) assert.equal(lireCoffre(n), null, `case ${n} déjà prise sur ce PC`); // avant le try : une vraie case ne serait jamais retirée
  // tout le dossier de l'utilisateur est changé : le défaut d'avant écrivait dans <utilisateur>/IndexDocs, il serait vu ici (et ne toucherait pas aux vrais fichiers)
  const vrai = process.env.USERPROFILE, faux = fs.mkdtempSync(path.join(os.tmpdir(), 'qg-import-')); process.env.USERPROFILE = faux; assert.equal(os.homedir(), faux);
  const d = path.join(faux, 'IndexDocs'); fs.mkdirSync(d); const sites = path.join(d, 'Factures sites'); fs.mkdirSync(sites);
  const refus = '{ "essai": { "raison": "refuse" } }', essais = '{ "essai": ["2026-01-01"] }';
  fs.writeFileSync(path.join(sites, 'demandes-franck.json'), refus); fs.writeFileSync(path.join(sites, 'essais-connexion.json'), essais);
  const t = path.join(d, 'tableau.xlsx');
  fs.writeFileSync(t, classeur([['N°', 'Site', 'Identifiant', 'MDP'], ['97', 'Essai A', 'a@exemple.test', 'NeufA-97'], ['98', 'Essai B', 'b@exemple.test', 'NeufB-98'], ['99', 'Essai C', 'c@exemple.test', 'NeufC-99']]));
  try {
    ecrireCoffre('n97', 'a@exemple.test', 'AncienA-97');
    assert.equal(ps('[CoffreQG]::Ecrire("MonQG:n98", "b@exemple.test", "")').status, 0);
    const r = importer(true, { chemins: [t], sortie: true });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Ranges dans le coffre : 98, 99/); assert.match(r.stdout, /Deja au coffre, gardes[^\n]* : 97/);
    assert.doesNotMatch(r.stdout + r.stderr, /Neuf|Ancien|exemple\.test/);
    assert.equal(lireCoffre('n97').motDePasse, 'AncienA-97'); assert.equal(lireCoffre('n98').motDePasse, 'NeufB-98'); assert.equal(lireCoffre('n99').motDePasse, 'NeufC-99');
    // rejoué : rien à écrire, réussi quand même
    const r2 = importer(true, { chemins: [t], sortie: true, encore: true });
    assert.equal(r2.status, 0); assert.match(r2.stdout, /Deja au coffre, gardes[^\n]* : 97, 98, 99/); assert.doesNotMatch(r2.stdout, /Ranges dans le coffre : \d/);
    // aucun tableau lisible : erreur gardée
    fs.rmSync(path.join(d, 'import-tableau-fait.txt'));
    assert.equal(importer(true, { chemins: [path.join(d, 'absent.xlsx')], sortie: true }).status, 1);
    assert.equal(fs.existsSync(path.join(d, 'import-tableau-fait.txt')), false);
    assert.equal(fs.readFileSync(path.join(sites, 'demandes-franck.json'), 'utf8'), refus);
    assert.equal(fs.readFileSync(path.join(sites, 'essais-connexion.json'), 'utf8'), essais);
  } finally { process.env.USERPROFILE = vrai; for (const n of ['n97', 'n98', 'n99']) spawnSync('cmdkey', [`/delete:MonQG:${n}`]); fs.rmSync(faux, { recursive: true }); }
});

test('case pas lisible : ni écrite ni dite absente, import pas marqué « fait »', () => {
  assert.match(TYPE_CS, /GetLastWin32Error\(\) == 1168 \? 0 : 2/);
  const script = Buffer.from(commandeCoffre('importer', 'MonQG:import').args.at(-1), 'base64').toString('utf16le');
  assert.match(script, /if \(\$e -eq 0\) \{ \$aRemplir/); assert.match(script, /elseif \(\$e -eq 1\) \{ \$gardes/); assert.match(script, /else \{ \$pasLus/);
  assert.match(script, /if \(\$pasLus\.Count\) \{ exit 3 \}/);
});

test('fichiers à double-cliquer : la copie des robots passe avant le dossier de travail (D481)', () => {
  for (const f of ['tester-sites.bat', 'ranger-maintenant.bat', 'apprendre-sites.bat', 'importer-tableau.bat', 'connecter-sites.bat', 'passage-sites.bat', 'ranger-mot-de-passe.bat', 'installer-veilleur.bat']) {
    const b = fs.readFileSync(new URL(`../pc/${f}`, import.meta.url), 'utf8'), robots = b.indexOf('IndexDocs\\robots-mon-qg\\pc\\'), suite = b.search(/OneDriveCommercial%\\05|Get-ScheduledTask/);
    assert.ok(robots > 0 && suite > robots, f);
  }
});
