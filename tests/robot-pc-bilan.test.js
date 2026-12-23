// D483 (audit PC-2) : factures Free lues à leur adresse, journal sans session, code de fin de Windows vrai.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { prendreDirects } from '../pc/telecharger.mjs';
import { validerConfig, avecDefauts, sansRequete, siteEnPanne, ETATS } from '../pc/sites.mjs';
import { moisManquants } from '../pc/fouille.mjs';

const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const conf = JSON.parse(lire('pc/sites-factures.json'));
const FREE = avecDefauts(conf.sites.find((s) => s.id === 'free'));
const PDF = Buffer.from('%PDF-1.4 essai');
const facture = (mois, numero, session = 'S1') => ({ texte: 'Télécharger', ligne: `${mois} 10,00 €`, href: `https://adsl.free.fr/facture_pdf.pl?id=1&idt=${session}&mois=${mois.replace('-', '')}&no_facture=${numero}` });

/** Tour sur une fausse page : reponses[numero] = { statut, corps } (PDF par défaut). */
async function tour(liens, { pris = {}, reponses = {}, manquants = ['2026-10', '2026-11'], dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'free-')) } = {}) {
  const lues = [], journal = [], b = { pris: 0, deja: 0 };
  const page = {
    url: () => 'https://adsl.free.fr/facture_liste.pl?id=1&idt=SECRET',
    locator: () => ({ evaluateAll: async () => liens }),
    context: () => ({ request: { get: async (u, o) => { lues.push([u, o.maxRedirects]); const r = reponses[/no_facture=(\d+)/.exec(u)[1]]; if (r === null) throw new Error('muet'); const x = r || { statut: 200, corps: PDF }; return { ok: () => x.statut === 200, status: () => x.statut, body: async () => x.corps }; } } })
  };
  const o = { log: (t) => journal.push(t), pris, jour: '2026-12-23', sortie: dossier, propre: (t) => t.replace(/[\\/:*?"<>|]+/g, '-'), max: 12, manquants, domaines: FREE.domaines };
  await prendreDirects(page, FREE, b, Date.now() + 60000, o);
  return { b, lues, journal, pris, fichiers: fs.readdirSync(dossier) };
}

test('Free : adresse lue sans clic, PDF gardé, jamais repris avec une autre session', async () => {
  const r = await tour([facture('2026-11', 11), facture('2026-10', 10), facture('2026-10', 10)]);
  assert.deepEqual([r.b, r.fichiers.length, r.lues.map((x) => x[1])], [{ pris: 2, deja: 0 }, 2, [0, 0]]);
  const suite = await tour([facture('2026-11', 11, 'S2'), facture('2026-10', 10, 'S2')], { pris: r.pris });
  assert.deepEqual([suite.b, suite.lues.length], [{ pris: 0, deja: 2 }, 0]);
  assert.doesNotMatch(r.journal.join('\n'), /S1|SECRET|idt=/, 'session jamais au journal');
});

test('Free : même mois et même montant, deux numéros = deux documents', async () => {
  const r = await tour([facture('2026-11', 11), facture('2026-11', 12)]);
  assert.deepEqual([r.b.pris, r.fichiers.length], [2, 2]);
});

test('Free : mois déjà rangé (mail ou site) ou mois pas fini = jamais relu, aucun double ; inventaire illisible = rien pris, dit', async () => {
  const liens = ['2026-12', '2026-11', '2026-10', '2025-12'].map((m, i) => facture(m, i + 1));
  const r = await tour(liens, { manquants: ['2026-11'] });
  assert.deepEqual([r.b, r.fichiers], [{ pris: 1, deja: 3 }, ['free - facture 2026-11 - n° 2.pdf']]);
  const sans = await tour(liens, { manquants: null });
  assert.deepEqual([sans.lues.length, siteEnPanne(sans.b)], [0, true]);
  assert.match(lire('pc/factures.mjs'), /manquants: inv \? moisManquants\(s\.attendu, inv, JOUR\) : null/);
});

test('Free : page de connexion, redirection, site muet, autre domaine, lien sans numéro, lien interdit = rien gardé', async () => {
  const html = { statut: 200, corps: Buffer.from('<html>connexion') };
  const r = await tour([facture('2026-11', 1), facture('2026-11', 2), facture('2026-11', 3), { ...facture('2026-11', 4), href: 'https://pirate.example/facture_pdf.pl?mois=202611&no_facture=4' },
    { texte: 'PDF', ligne: 'E', href: 'https://adsl.free.fr/facture_pdf.pl?id=1' }, { ...facture('2026-11', 6), texte: 'Payer la facture' }, facture('2026-10', 7)], { reponses: { 1: html, 2: { statut: 302, corps: PDF }, 3: null } });
  assert.deepEqual([r.b, r.fichiers.length, r.lues.length], [{ pris: 1, deja: 0, erreur: 'facture 2026-11 pas prise' }, 1, 4], 'une ratée n’empêche pas la suivante');
  assert.deepEqual(Object.keys(r.pris), ['free|n° 7'], 'une facture ratée n’est jamais notée prise');
  assert.match(r.journal.join('\n'), /réponse 302[\s\S]*réponse absente[\s\S]*hors du site[\s\S]*sans numéro/);
});

test('fiche : lienDirect lisible, avec un numéro, sans mot interdit ; seul Free en a un', () => {
  assert.deepEqual(validerConfig(conf), []);
  assert.deepEqual(conf.sites.filter((s) => s.lienDirect).map((s) => s.id), ['free']);
  for (const m of ['(', 'facture_pdf', 'payer=(?<mois>a)(?<numero>b)', '(a)(b)', '(?<numero>b)', 3]) assert.ok(validerConfig({ ...conf, sites: conf.sites.map((s) => (s.id === 'free' ? { ...s, lienDirect: m } : s)) }).some((x) => /lienDirect/.test(x)), String(m));
});

test('fouille : box Free rangée chaque mois = site pas ouvert ; Free Mobile ne compte pas', () => {
  const box = (m) => ['OneDrive', 'x', `2026-${m}-02 - Free - Box internet (facture 1) - 10,00 € - Lieu.pdf`], tous = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'].map(box);
  assert.deepEqual(moisManquants(FREE.attendu, tous, '2026-12-23'), []);
  assert.deepEqual(moisManquants(FREE.attendu, [...tous.slice(0, 10), ['OneDrive', 'x', '2026-11-19 - Free Mobile - Facture 2 - 10,00 € - Lieu.pdf']], '2026-12-23'), ['2026-11']);
});

test('journal : requête des adresses relatives effacée, texte ordinaire gardé', () => {
  for (const [a, b] of [['Accueil → ./home.pl?id=1&idt=ab', 'Accueil → ./home.pl'], ['suivi.pl?id=1 ; x', 'suivi.pl ; x'], ['a → ?id=1&idt=ab', 'a → '], ['/liste;jsessionid=9A', '/liste'], ['/p#token=9', '/p'], ['x.php?JETON', 'x.php'],
    ['mot de passe refusé ? (le ranger)', 'mot de passe refusé ? (le ranger)'], ['Orange → #536', 'Orange → #536'], ['#/fr/mes-paiements', '#/fr/mes-paiements'], ['12,50 € ; solde = 3', '12,50 € ; solde = 3']]) assert.equal(sansRequete(a), b);
});

test('panne d’un site : erreur, page à régler, liste introuvable ; jamais une attente ni une suite prévue', () => {
  for (const b of [{ etat: 'erreur' }, { etat: ETATS.page }, { etat: ETATS.seul, erreur: 'lien « x » introuvable sur la page' }, { etat: '', erreur: 'connecté ; liste des documents illisible' }]) assert.equal(siteEnPanne(b), true, JSON.stringify(b));
  for (const b of [{}, { etat: ETATS.seul }, { etat: ETATS.code }, { etat: ETATS.absent }, { etat: 'par mail' }, { etat: ETATS.page, pasEssaye: true }, { etat: 'reconnexion', erreur: 'reconnexion : x' }, { etat: ETATS.seul, erreur: 'connecté ; téléchargement des relevés pas encore fait par le robot (espace)' }, { etat: ETATS.seul, erreur: 'arrêt avant la fin : la suite au prochain passage' }]) assert.equal(siteEnPanne(b), false, JSON.stringify(b));
  assert.match(lire('pc/factures.mjs'), /mode: 'page des documents inconnue', pasEssaye: true[\s\S]*if \(pasEssaye\(r\)\) b\.pasEssaye = true/);
  assert.match(lire('pc/factures.mjs'), /Object\.values\(bilan\)\.some\(siteEnPanne\)\) process\.exitCode = 1/);
  assert.match(lire('pc/coffre.mjs'), /r && r\.status !== 0\) process\.exitCode = 1/);
  assert.match(lire('pc/pj-outlook.ps1'), /if \(-not \$ns\) \{[^\n]*exit 1 \}/);
});

test('lancer-ranger.bat : chaque commande entre guillemets, nom de la panne et code 1', () => {
  const bat = lire('pc/lancer-ranger.bat'), etapes = [...bat.matchAll(/call :etape (\w+) "([^"\r\n]+)"/g)].map((m) => m[1]);
  assert.deepEqual(etapes, ['installation', 'outlook', 'factures', 'rangement', 'import', 'passage', 'apprendre']);
  assert.equal((bat.match(/call :etape/g) || []).length, 7);
});

test('lancer-ranger.bat lancé pour de vrai, comme la tâche Windows : 0, une panne, deux pannes', { skip: process.platform !== 'win32' }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nuit-')), pc = path.join(d, 'pc'), bin = path.join(d, 'bin'), j = path.join(d, 'IndexDocs', 'ranger-journal.txt');
  for (const x of [path.join(pc, 'node_modules', 'playwright'), bin, path.dirname(j)]) fs.mkdirSync(x, { recursive: true });
  fs.copyFileSync(new URL('../pc/lancer-ranger.bat', import.meta.url), path.join(pc, 'lancer-ranger.bat'));
  for (const n of ['node', 'powershell']) fs.writeFileSync(path.join(bin, `${n}.cmd`), `@echo ${n} %*\r\n@echo %* | findstr /r "%QG_RATE%" >nul && exit /b 1\r\n@exit /b 0\r\n`);
  const nuit = (rate) => { fs.rmSync(j, { force: true }); const r = spawnSync('cmd.exe', ['/c', `echo maj >nul & "${path.join(pc, 'lancer-ranger.bat')}"`], { windowsVerbatimArguments: true, env: { ...process.env, USERPROFILE: d, QG_RATE: rate, PATH: `${bin};${process.env.SystemRoot}\\System32` } }); return [r.status, fs.readFileSync(j, 'utf8')]; };
  const bon = nuit('jamais'); assert.equal(bon[0], 0); assert.match(bon[1], /--si-du=7[\s\S]*ranger\.mjs --go[\s\S]*--passage[\s\S]*--apprendre[\s\S]*Nuit finie sans panne/);
  const une = nuit('ranger.mjs'); assert.equal(une[0], 1); assert.match(une[1], /--apprendre[\s\S]*en panne : rangement /);
  const deux = nuit('outlook passage'); assert.equal(deux[0], 1); assert.match(deux[1], /--apprendre[\s\S]*en panne : outlook passage /);
});

test('D484 : Outlook lu par le nom, jamais par l’assembly d’Office ; aucun mail lu = code 1', () => {
  for (const f of ['pc/pj-outlook.ps1', 'pc/code-mail.mjs']) {
    assert.doesNotMatch(lire(f), /\$ol\.GetNamespace/, f);
    assert.match(lire(f), /InvokeMember\('GetNamespace', \[Reflection\.BindingFlags\]::InvokeMethod, \$null, \$ol, @\('MAPI'\)\)/, f);
  }
  assert.match(lire('pc/pj-outlook.ps1'), /if \(\$vus -eq 0\) \{[^\n]*exit 1 \}\s*$/);
  assert.match(lire('pc/code-mail.mjs'), /if \(-not \$ns\) \{ exit 1 \}/);
});
