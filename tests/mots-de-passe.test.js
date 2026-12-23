// SEC4 (23/12/2026) : tableau local des mots de passe (pc/mots-de-passe.mjs, .ps1). Tous les sites, cases et secrets d'ici sont inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { listerSites, lireJournal, ligne, tableau, caseDuRobot, rangerCases, enTexte, noterEnregistrement, TYPE_LISTE } from '../pc/mots-de-passe.mjs';
import { CAUSE } from '../pc/seance.mjs';
import { TYPE_CS, caseNumero, motDePasseNouveau, noterEssaye, dateTapee, exclusImport, EXCLUS_IMPORT } from '../pc/coffre.mjs';

const PC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'pc');
const lire = (f) => fs.readFileSync(path.join(PC, f), 'utf8');
const site = (x = {}) => ({ id: 'essai', n: 7, numero: 'n7', nom: 'Essai', motif: '', min: 0, max: 0, sans: '', jamais: false, robot: true, ...x });
const plein = (ecrit = '2026-01-10T10:00:30Z', identifiant = 'moi@exemple.test') => ({ identifiant, ecrit, rempli: true });
const j = (...l) => lireJournal(l.join('\n')).essai || [];

test('case au coffre et connexion réussie : coche verte, deux dates', () => {
  const l = ligne(site(), { essai: plein() }, j('2026-01-11 02:03 [essai] connexion : connecté seul — identifiant et mot de passe du coffre'));
  assert.deepEqual([l.coche, l.etat, l.texte, l.enregistre, l.dernier.quand, l.manque], ['verte', 'ok', 'réussi', '2026-01-10T10:00:30Z', '2026-01-11T02:03:00Z', false]);
});

test('pas de case, ou case vide : pas de coche, « à taper », champ ouvert', () => {
  for (const cases of [{}, { essai: { ...plein(), rempli: false } }]) {
    const l = ligne(site(), cases, []);
    assert.deepEqual([l.coche, l.texte, l.manque, l.champ, l.enregistre], ['', 'à taper', true, true, '']);
  }
});

test('refus puis nouveau mot de passe : pas encore essayé, le refus reste dans l’historique', () => {
  const essais = j('2026-01-09 02:00 [essai] connexion : mot de passe refusé — le site a répondu');
  const l = ligne(site(), { essai: plein() }, essais, ['2026-01-10T10:00:30Z']);
  assert.deepEqual([l.coche, l.texte], ['verte', 'nouveau mot de passe, pas encore essayé']);
  assert.deepEqual(l.historique.map((h) => h.texte), ['mot de passe refusé', 'mot de passe enregistré']);
});

test('refusé au dernier essai : coche orange, jamais verte', () => {
  const l = ligne(site(), { essai: plein() }, j('2026-01-11 02:00 [essai] connexion : connecté seul — x', '2026-01-12 02:00 [essai] connexion : mot de passe refusé — x'));
  assert.deepEqual([l.coche, l.etat], ['orange', 'refuse']);
});

test('lignes sans vrai essai : la date du dernier vrai essai ne bouge pas, elles restent dans l’historique', () => {
  const essais = j('2026-01-11 02:00 [essai] connexion : mot de passe refusé — le site a répondu',
    '2026-01-12 02:00 [essai] connexion : mot de passe refusé — demande déjà faite à Franck : aucun nouvel essai',
    '2026-01-13 02:00 [essai] connexion : connexion par Franck — essai du jour déjà fait',
    '2026-01-14 02:00 [essai] connexion : mot de passe absent du coffre — mot de passe pas encore rangé',
    '2026-01-15 02:00 [essai] connexion : page à régler — page des documents inconnue',
    '2026-01-16 02:00 [essai] Essai (box) : pas de connexion seul — images à reconnaître (captcha) (demande déjà faite à Franck : aucun nouvel essai) sur https://exemple.test');
  const l = ligne(site(), { essai: plein() }, essais);
  assert.equal(l.dernier.quand, '2026-01-11T02:00:00Z');
  assert.equal(l.historique.length, 6);
});

test('refus et code écrits par la recherche des pages (« pas de connexion seul — ») : lus aussi ; chaque libellé du robot est connu', () => {
  const dit = (r) => ligne(site(), { essai: plein() }, j('2026-02-01 02:00 [essai] connexion : connecté seul — x', `2026-02-02 02:00 [essai] Essai (box) : pas de connexion seul — ${r} (identifiant et mot de passe du coffre) sur https://exemple.test, site passé.`));
  assert.deepEqual([dit(CAUSE.refuse).coche, dit(CAUSE.refuse).etat], ['orange', 'refuse']);
  assert.equal(dit(CAUSE.code).texte, 'SMS ou validation demandé');
  assert.equal(dit(CAUSE.captcha).texte, 'captcha');
  assert.equal(dit(CAUSE.page).texte, 'site pas atteint');
  const libelles = JSON.parse(`{${/const RESULTATS = \{(.*?)\};/.exec(lire('factures.mjs'))[1].replace(/'/g, '"').replace(/(\w+): "/g, '"$1": "')}}`);
  for (const [k, v] of Object.entries(libelles)) if (k !== 'franck') assert.notEqual(j(`2026-02-01 02:00 [essai] connexion : ${v} — x`)[0].resultat, 'autre', k);
});

test('site ouvert mais rien tapé : dit, le mot de passe n’est pas annoncé essayé', () => {
  for (const m of ['champ identifiant introuvable (rien saisi)', 'bouton « Se connecter » introuvable (rien envoyé)', 'champ mot de passe introuvable', 'page de connexion hors du domaine du site : rien saisi'])
    assert.equal(ligne(site(), { essai: plein() }, j(`2026-01-11 02:00 [essai] connexion : page à régler — ${m}`)).texte, 'site pas atteint (mot de passe pas essayé)', m);
});

test('mot de passe tapé pendant un tour : seul l’essai fait avec lui compte, et son refus se voit tout de suite', () => {
  const T = '2026-01-10T10:00:30Z';
  const l = (r, essayee) => ligne(site(), { essai: plein(T) }, j(`2026-01-10 10:03 [essai] connexion : ${r} — x`), [T], essayee);
  assert.deepEqual([l('mot de passe refusé', T).coche, l('mot de passe refusé', T).etat], ['orange', 'refuse']);
  assert.equal(l('connecté seul', T).etat, 'ok');
  for (const r of ['connecté seul', 'mot de passe refusé']) assert.equal(l(r, '2026-01-01T00:00:00Z').texte, 'nouveau mot de passe, pas encore essayé'); // essai fait avec l'ancien
});

test('code lu puis bouton de validation introuvable : le mot de passe, lui, a bien été essayé', () => {
  for (const m of ['code SMS lu, bouton de validation introuvable', 'identifiant et mot de passe du coffre + code par mail lu, bouton de validation introuvable'])
    assert.equal(ligne(site(), { essai: plein() }, j(`2026-01-11 02:00 [essai] connexion : page à régler — ${m}`)).texte, 'site pas atteint');
});

test('site où le robot ne se connecte pas seul : dit', () => {
  assert.match(ligne(site({ robot: false }), { essai: plein() }, []).texte, /^enregistré, jamais essayé ; le robot ne se connecte pas seul/);
  assert.match(ligne(site({ robot: false }), {}, []).texte, /^à taper ; le robot ne se connecte pas seul/);
});

test('ancien Word : n’écrase jamais une case tapée dans le tableau, ni celle qui porte le nom d’un autre site', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mdp-'));
  assert.deepEqual(exclusImport(['essai', 'n26'], d), [...EXCLUS_IMPORT, 26]);
  noterEnregistrement('n36', '2026-01-10T10:00:30Z', { dossier: d }); noterEnregistrement('essai', '2026-01-10T10:00:30Z', { dossier: d });
  assert.deepEqual(exclusImport(['essai', 'n26'], d), [...EXCLUS_IMPORT, 26, 36]);
  assert.match(lire('coffre.mjs'), /exclus: exclusImport\(ids\)/);
  fs.rmSync(d, { recursive: true });
});

test('session gardée après un nouveau mot de passe : ne le prouve pas', () => {
  const l = ligne(site(), { essai: plein() }, j('2026-01-11 02:00 [essai] connexion : déjà connecté (session gardée) — session gardée dans le profil du robot'));
  assert.deepEqual([l.texte, l.dernier, l.historique.length], ['enregistré, jamais essayé', null, 1]);
});

test('page à régler, SMS, captcha : dits tels quels, ni réussi ni refusé', () => {
  const dit = (r) => ligne(site(), { essai: plein() }, j(`2026-01-11 02:00 [essai] connexion : ${r} — x`));
  assert.equal(dit('page à régler').texte, 'site pas atteint');
  assert.equal(dit('code SMS ou double authentification demandé').texte, 'SMS ou validation demandé');
  assert.equal(dit('captcha').texte, 'captcha');
  assert.equal(dit('page à régler').etat, 'attente');
});

test('deux cases : celle au nom du site d’abord ; seule la case au numéro : lue, et l’écriture ira au nom', () => {
  assert.equal(caseDuRobot(site(), { essai: plein(), n7: plein() }).nom, 'essai');
  assert.equal(caseDuRobot(site(), { essai: { ...plein(), rempli: false }, n7: plein() }).nom, 'n7');
  assert.equal(ligne(site(), { n7: plein() }, []).coche, 'verte');
  assert.match(lire('mots-de-passe.ps1'), /Save-Secret \('MonQG:' \+ \$l\.id\)/);
});

test('un site dont le nom est le numéro d’un autre : sa case n’est jamais lue pour l’autre (robot et tableau)', () => {
  const json = (f) => JSON.parse(fs.readFileSync(path.join(PC, f), 'utf8'));
  const robot = json('sites-factures.json').sites, s = listerSites(robot, [], json('mots-de-passe.json'));
  const banque = s.find((x) => x.id === 'n26'), autre = s.find((x) => x.n === 26);
  assert.ok(banque && autre && autre !== banque);
  const cases = { n26: plein() };
  assert.equal(ligne(banque, cases, []).coche, 'verte');
  assert.deepEqual([ligne(autre, cases, []).coche, ligne(autre, cases, []).manque], ['', true]);
  assert.equal(caseNumero(autre, robot.map((r) => r.id)), '');
  assert.equal(caseNumero(banque, robot.map((r) => r.id)), 'n22');
  assert.doesNotMatch(lire('factures.mjs'), /lireCoffre\(`n\$/); // le robot passe toujours par caseNumero
});

test('identifiant d’une forme précise : autre forme = pas de coche', () => {
  const s = site({ motif: '^fbx' });
  const l = ligne(s, { essai: plein() }, []);
  assert.deepEqual([l.coche, l.manque, l.texte], ['', true, 'identifiant de la mauvaise forme : à retaper']);
  assert.equal(caseDuRobot(s, { essai: plein(), n7: plein(undefined, 'fbx123') }).nom, 'n7');
});

test('site sans mot de passe : dit, jamais compté manquant ; impôts pro : aucun champ', () => {
  const l = ligne(site({ sans: 'code reçu par mail' }), {}, []);
  assert.deepEqual([l.texte, l.manque], ['pas de mot de passe : code reçu par mail', false]);
  const p = ligne(site({ jamais: true }), { essai: plein() }, []);
  assert.deepEqual([p.champ, p.coche, p.manque, p.identifiant], [false, '', false, '']);
});

test('heures : essai de la même minute que l’enregistrement ne prouve rien ; date inconnue dite', () => {
  assert.equal(ligne(site(), { essai: plein() }, j('2026-01-10 10:00 [essai] connexion : connecté seul — x')).texte, 'nouveau mot de passe, pas encore essayé');
  assert.equal(ligne(site(), { essai: plein('') }, j('2026-01-11 10:00 [essai] connexion : connecté seul — x')).texte, 'enregistré, date inconnue');
});

test('journal illisible : « historique non lu », jamais « jamais essayé »', () => {
  assert.equal(tableau([site()], { essai: plein() }, null)[0].texte, 'enregistré ; historique non lu');
});

test('vraies listes du dépôt : chaque site une fois, impôts pro sans champ, règles de chiffres, sites en plus', () => {
  const json = (f) => JSON.parse(fs.readFileSync(path.join(PC, f), 'utf8'));
  const robot = json('sites-factures.json').sites, depart = json('../config/sites-depart.json').sites;
  const s = listerSites(robot, depart, json('mots-de-passe.json'));
  assert.equal(new Set(s.map((x) => x.id)).size, s.length);
  for (const d of depart) assert.equal(s.filter((x) => x.n === d.n || (!x.n && x.id === `n${d.n}`)).length, 1, `site n° ${d.n}`);
  assert.ok(s.every((x) => x.nom));
  assert.equal(s.find((x) => x.id === 'n27').jamais, true);
  assert.ok(s.some((x) => x.id === 'ameli'));
  assert.ok(!s.some((x) => robot.find((r) => r.id === x.id)?.pasPret));
  for (const r of robot.filter((x) => x.clavierVirtuel)) assert.ok(s.find((x) => x.id === r.id).max >= 4);
});

test('cases du coffre : le code secret à part (:totp) n’est pas un mot de passe ; texte sans identifiant', () => {
  const c = rangerCases([['MonQG:essai', 'moi@exemple.test', '2026-01-10T10:00:30Z', '1'], ['MonQG:essai:totp', 'totp', '', '1'], ['MonQG:vide', 'x', '', '']]);
  assert.deepEqual(Object.keys(c), ['essai', 'vide']);
  const t = enTexte(tableau([site()], c, { essai: [] }));
  assert.ok(!t.includes('moi@exemple.test'));
  assert.match(t, /1 enregistrés, 0 à taper$/);
});

test('nouveau mot de passe : un essai de nouveau permis, un seul ; un refus du nouveau n’est jamais effacé', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mdp-'));
  const A = '2026-01-10T10:00:30Z', B = '2026-01-11T10:00:30Z', verrou = path.join(d, 'veilleur-en-cours.txt');
  assert.equal(motDePasseNouveau('essai', d), false); // jamais tapé dans le tableau : rien ne change
  fs.writeFileSync(verrou, 'x');
  assert.match(noterEnregistrement('essai', A, { dossier: d }), /robot tourne/); fs.rmSync(verrou);
  assert.equal(motDePasseNouveau('essai', d), true);
  noterEssaye('essai', dateTapee('essai', d), d); // le robot en marche l'a pris et essayé
  assert.equal(motDePasseNouveau('essai', d), false); // refusé ou non, plus de second essai rendu
  assert.equal(noterEnregistrement('essai', B, { dossier: d }), 'Enregistré et relu.');
  assert.equal(motDePasseNouveau('essai', d), true);
  noterEssaye('autre', '', d); // site jamais tapé : rien d'écrit
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'mots-de-passe-essayes.json'), 'utf8')), { essai: A });
  fs.writeFileSync(path.join(d, 'mots-de-passe-essayes.json'), '{abîmé'); // illisible : aucun essai rendu
  assert.equal(motDePasseNouveau('essai', d), false);
  fs.rmSync(d, { recursive: true });
  // une saisie nouvelle rouvre aussi le délai de D286 (empreinte de la fiche) ; les autres sites gardent la leur
  assert.match(lire('fouille.mjs'), /\[utile, !!coffre\(s\.id\), \.\.\.\[tapee\(s\.id\)\]\.filter\(Boolean\)\]/); assert.match(lire('factures.mjs'), /tapee: dateTapee/);
  // le robot : date lue avant le secret, vieux refus et essai du jour écartés avant leur contrôle, date notée avant la connexion
  const r = lire('factures.mjs'), f = r.slice(r.indexOf('async function connecterSeul'));
  const ordreVoulu = ['const tapee = dateTapee(s.id)', 'delete demandes[s.id]; delete essais[s.id];', 'fs.writeFileSync(DEMANDES_F', 'if (demandes[s.id]', 'let acces = bon(', 'essaiDuJour(essais', 'noterEssaye(s.id, tapee)', 'try {'].map((x) => f.indexOf(x));
  assert.ok(ordreVoulu.every((x, i) => x > 0 && (!i || x > ordreVoulu[i - 1])), ordreVoulu.join());
});

test('aucun chemin pour le secret : ni Node, ni fichier, ni écran, ni commande', () => {
  const ps = lire('mots-de-passe.ps1');
  const usages = ps.split(/\r?\n/).filter((l) => /saisie\.Text/.test(l)).map((l) => l.trim());
  assert.deepEqual(usages, ['$refus = Test-Saisie $c.id.Text $c.saisie.Text $l.motif $l.min $l.max', "if (Test-DejaRange ('MonQG:' + $l.id) $c.id.Text $c.saisie.Text) {", "if (-not (Confirm-Oui 'C''est déjà ce mot de passe qui est enregistré. Laisser le robot l''essayer encore une fois ?')) { $c.saisie.Text = ''; return }", "$ok = Save-Secret ('MonQG:' + $l.id) $c.id.Text $c.saisie.Text", "$c.saisie.Text = ''"]);
  assert.match(ps, /\$c\.saisie\.UseSystemPasswordChar = \$true/);
  for (const t of [ps, lire('mots-de-passe-regles.ps1')]) assert.doesNotMatch(t, /Out-File|Set-Content|Add-Content|Write-(Host|Output|Verbose|Error)|Start-Transcript|WriteAll|Clipboard/i);
  assert.doesNotMatch(lire('mots-de-passe.mjs').replace(/^\s*\/\/.*$/gm, ''), /lireCoffre|CredRead|PtrToString/);
  assert.doesNotMatch(TYPE_LISTE, /CredRead|PtrToStringUni/);
  // Windows PowerShell lit sans marque UTF-8 les accents de travers
  for (const f of ['mots-de-passe.ps1', 'mots-de-passe-regles.ps1']) assert.equal(lire(f).charCodeAt(0), 0xfeff, f);
});

const PS = ['powershell.exe', 'pwsh'].find((x) => spawnSync(x, ['-NoProfile', '-Command', '1'], { encoding: 'utf8' }).status === 0);
const passer = (code) => {
  const r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '-'], { encoding: 'utf8', input: `[Console]::OutputEncoding=[Text.Encoding]::UTF8\n. '${path.join(PC, 'mots-de-passe-regles.ps1').replace(/'/g, "''")}'\n${code}\nexit 0\n` });
  assert.equal(r.status, 0, r.stderr); return r.stdout.replace(/\r/g, '').trim();
};
test('fenêtre et règles : PowerShell les lit sans erreur de syntaxe', { skip: PS ? false : 'pas de PowerShell ici' }, () => {
  for (const f of ['mots-de-passe.ps1', 'mots-de-passe-regles.ps1'])
    assert.equal(passer(`$e = $null; [void][Management.Automation.Language.Parser]::ParseFile('${path.join(PC, f).replace(/'/g, "''")}', [ref]$null, [ref]$e); 'erreurs:' + @($e).Count`), 'erreurs:0', f);
});
test('saisie : vide, même texte, mauvaise forme, code de banque : message, rien écrit', { skip: PS ? false : 'pas de PowerShell ici' }, () => {
  const s = passer(`Test-Saisie '' 'x1' '' 0 0
Test-Saisie 'moi' '' '' 0 0
Test-Saisie 'Secret9 ' 'secret9' '' 0 0
Test-Saisie 'moi@exemple.test' 'x1' '^fbx' 0 0
Test-Saisie 'moi' '12a456' '' 6 6
Test-Saisie 'moi' '123' '' 4 12
'fin:' + (Test-Saisie 'moi' '123456' '' 6 6) + (Test-Saisie 'fbx1' 'x 1' '^fbx' 0 0) + ':'`).split('\n');
  assert.equal(s.length, 7);
  assert.match(s[0], /^Identifiant vide/); assert.match(s[1], /^Mot de passe vide/); assert.match(s[2], /même texte/);
  assert.match(s[3], /identifiant attendu/); assert.match(s[4], /6 chiffres/); assert.match(s[5], /4 à 12 chiffres/); assert.equal(s[6], 'fin::');
});

test('vrai coffre de Windows, case d’essai inventée : relu au caractère près, listé sans son secret, puis retiré', { skip: process.platform === 'win32' ? false : 'coffre de Windows seulement' }, () => {
  const secret = 'é"\'$x `à% <&> 9 '; // inventé
  const code = Buffer.from(secret, 'utf16le').toString('base64');
  try {
    const s = passer(`${TYPE_CS}
${TYPE_LISTE}
$p = [Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${code}'))
'relu:' + (Save-Secret 'MonQG:essaitableau' 'moi@exemple.test' $p)
'deja:' + (Test-DejaRange 'MonQG:essaitableau' 'moi@exemple.test' $p) + (Test-DejaRange 'MonQG:essaitableau' 'moi@exemple.test' 'autre')
'identique:' + [string]::Equals([CoffreQG]::Lire('MonQG:essaitableau')[1], $p, 'Ordinal')
'refus:' + (Save-Secret 'Autre:essai' 'moi' $p)
$l = @([CasesQG]::Lister() | Where-Object { $_[0] -eq 'MonQG:essaitableau' })
'liste:' + $l.Count + ':' + $l[0][3] + ':' + $l[0].Count`);
    assert.match(s, /relu:True/); assert.match(s, /identique:True/); assert.match(s, /refus:False/); assert.match(s, /deja:TrueFalse/); assert.match(s, /liste:1:1:4/);
  } finally { spawnSync('cmdkey', ['/delete:MonQG:essaitableau']); }
});
