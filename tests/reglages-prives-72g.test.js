// Étape 72, lot 72g : les noms des autres personnes et les identifiants de connexion aux sites sortent de config/. Valeurs inventées ici ;
// un essai qui compare au vrai jeu n'écrit jamais la valeur trouvée (journal public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { acces, garder, jeuEmploye, poser } from '../api/_prive.js';
import { departLu, listeDeDepart } from '../api/_sites_depart.js';
import { configLue } from './aide-reglages-prives.js';

const racine = fileURLToPath(new URL('..', import.meta.url));
const texte = (/** @type {string} */ f) => readFileSync(join(racine, f), 'utf8');
const lireJson = (/** @type {string} */ f) => JSON.parse(texte(f));
const SANS_JEU = `import { registerHooks } from 'node:module'; registerHooks({ resolve(u, c, n) { if (u.endsWith('_prive_genere.json')) throw new Error('absent'); return n(u, c); } });`;
const ENV = { PATH: process.env.PATH, TZ: 'Europe/Paris', NODE_TEST_CONTEXT: 'child-v8' };
const sansJeu = (/** @type {string} */ code) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', SANS_JEU + code], { cwd: racine, encoding: 'utf8', env: ENV }).trim().split('\n').pop() || '');

test('72g-1 : un chemin « n=7 » trouve le site dont le numéro est écrit en nombre ; absent ou en double : refusé ; suivi après un déplacement', () => {
  const o = { sites: [{ n: 1, a: 'x' }, { n: 7, a: null }, { n: 17, a: null }] }, p = { 'x.json': { empreinte: 'e', chemins: ['sites.n=7.a'] } };
  assert.equal(acces(o, 'sites.n=7.a')?.rang, 'sites.1.a');
  assert.equal(acces(o, 'sites.n=8.a'), null);
  assert.equal(acces({ sites: [...o.sites, { n: 7, a: 'y' }] }, 'sites.n=7.a'), null);
  const r = poser('x.json', { sites: [...o.sites].reverse() }, p, { 'x.json': { empreinte: 'e', valeurs: { 'sites.n=7.a': 'posé' } } });
  assert.deepEqual(r.sites.map((/** @type {any} */ s) => s.a), [null, 'posé', 'x']);
});

test('72g-2 : config/sites-depart.json : aucun identifiant ni adresse d’une personne ; seules restent les adresses d’envoi des services', () => {
  const d = lireJson('config/sites-depart.json');
  for (const s of d.sites) assert.ok([null, '', 'github'].includes(s.fiche.identifiant), `n° ${s.n} : identifiant écrit`);
  const SERVICES = ['infos.saurclient.fr', 'mk.abritel.fr', 'updates.cleerz.com', 'infos.lcl.fr', 'email.francetravail.fr', 'hostingerdomains.com']; // liste fermée : envois en masse cités par « mail_vide »
  for (const s of d.sites) {
    const { mail, ...reste } = s;
    for (const [, domaine] of JSON.stringify(reste).matchAll(/[\w.+-]+@([\w.-]+\w)/g)) assert.ok(SERVICES.includes(domaine), `n° ${s.n} : adresse hors des services connus`);
    if (mail) { assert.equal(mail.valeur, null, `n° ${s.n}`); assert.equal(mail.source.a, null, `n° ${s.n}`); assert.ok(mail.source.de && mail.methode.endsWith(mail.source.de), `n° ${s.n} : la méthode ne cite que l’expéditeur`); }
  }
  for (const dom of lireJson('config/organisation.json').adresses.domaines) assert.ok(!texte('config/sites-depart.json').includes('@' + dom), 'adresse de l’utilisateur');
});

test('72g-3 : aucun nom ni identifiant retiré ne se lit ailleurs dans config/, hors adresses mail (comparé quand le vrai jeu est là)', (t) => {
  const noms = ['sites-depart.json', 'liasses-deposees.json', 'lmnp.json', 'chelsy.json'];
  if (noms.some((n) => jeuEmploye(n) !== 'vrai')) return t.skip('vrai jeu absent sur ce poste (essai fait en recette)');
  const g = lireJson('api/_prive_genere.json'), plat = (/** @type {string} */ x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const identifiants = Object.entries(g['sites-depart.json'].valeurs).filter(([k]) => k.endsWith('.identifiant')).map(([, v]) => String(v).replace(/\s*\(.*$/, '')).filter((v) => !v.includes('@'));
  const comptes = [0, 1].flatMap((i) => String(g['chelsy.json'].valeurs[`releves.comptes.${i}.motif`]).match(/\d{8,}/g) || []);
  const comptable = /([A-ZÉ][a-zé]+) ([A-Z]{4,}) \(/.exec(g['liasses-deposees.json'].valeurs['lmnp.2025.fichier']), prenom = String(g['lmnp.json'].valeurs['collecteMails.regles.id=conciergerie-arles.type']).split(' ')[0];
  assert.ok(comptable && identifiants.length > 5 && comptes.length === 2 && prenom.length > 3, 'les valeurs à chercher sont lues');
  const personnes = String(g['lmnp.json'].valeurs['collecteMails.regles.id=syndic-havre.de'].re).split('|').filter((x) => /^[a-z]+$/.test(x)); // début d'adresse d'une personne du syndic
  assert.equal(personnes.length, 1);
  const cherches = [...personnes, ...identifiants, ...comptes, comptable[1], comptable[2], prenom].map(plat).filter((x) => x.length >= 6);
  for (const f of readdirSync(join(racine, 'config')).filter((x) => x.endsWith('.json'))) {
    const lu = plat(texte('config/' + f));
    assert.equal(cherches.filter((x) => new RegExp(`(?<![a-z0-9])${x}(?![a-z0-9])`).test(lu)).length, 0, `config/${f} : valeur retirée encore écrite (non dite)`);
  }
});

test('72g-4 : la liste de départ lue par l’appli garde ses fiches complètes ; chaque lecture est une copie ; sans jeu, arrêt', () => {
  const brut = lireJson('config/sites-depart.json'), { liste, descriptions } = listeDeDepart();
  assert.equal(liste.length, brut.sites.length);
  for (const x of brut.sites) {
    const s = liste.find((/** @type {any} */ y) => y.site === x.fiche.site);
    if (x.fiche.identifiant === null) assert.ok(typeof s.identifiant === 'string' && s.identifiant.length > 3, `n° ${x.n}`);
    if (x.mail) assert.ok(s.mail && s.mail.valeur === s.mail.source.a, `n° ${x.n} : mail prouvé gardé`);
  }
  assert.ok(Object.keys(descriptions).length > 40 && Object.values(descriptions).every((x) => typeof x === 'string'));
  const a = departLu(); a.sites[0].fiche.identifiant = 'changé';
  assert.notEqual(departLu().sites[0].fiche.identifiant, 'changé');
  const m = sansJeu(`const S = await import('./api/_sites_depart.js'); let m = ''; try { S.listeDeDepart(); } catch (e) { m = e.message; } console.log(JSON.stringify(m));`);
  assert.match(m, /^réglage privé non lu : sites-depart\.json/);
});

test('72g-5 : règles de mails : sans jeu le module se charge et s’arrête à l’usage ; avec le jeu, les expéditeurs privés sont reconnus', async () => {
  const r = sansJeu(`const M = await import('./api/_lmnp_mails.js'); let m = ''; try { M.REGLES.find((x) => x.de.test('a@b.example')); } catch (e) { m = e.message; } console.log(JSON.stringify(m));`);
  assert.match(r, /^réglage privé non lu : lmnp\.json › collecteMails\.regles\.id=syndic-havre\.de/);
  const { REGLES } = await import('../api/_lmnp_mails.js'), brut = configLue('lmnp.json').collecteMails.regles;
  assert.equal(REGLES.length, brut.length);
  for (const [id, bien] of [['syndic-havre', 'Le Havre'], ['conciergerie-arles', 'Arles']]) {
    const i = brut.findIndex((/** @type {any} */ x) => x.id === id), l = /** @type {any} */ (REGLES)[i];
    assert.ok(l.de instanceof RegExp && l.de.source === brut[i].de.re && l.bien === bien && typeof l.type === 'string' && l.type.length > 3, id);
  }
});

test('72g-6 : liasse déposée : le juge et la recherche des papiers lisent le même document ; sans jeu, arrêt, jamais un motif vide ; les prêts restent lisibles', async () => {
  const { LIASSES_DEPOSEES } = await import('../api/_compta_liasse_juge.js'), { reglagesAvis } = await import('../api/_compta_faits_avis.js');
  const f = LIASSES_DEPOSEES['2025'].fichier, sorte = Object.entries(configLue('perso.json').papiersFiscaux).find(([, v]) => v && v.liasse_deposee)?.[0], r = /** @type {any} */ (reglagesAvis(2025, undefined, sorte));
  assert.equal(`${r.dossier}/`, f.slice(0, f.lastIndexOf('/') + 1));
  assert.ok(r.motif.test(f.slice(f.lastIndexOf('/') + 1)));
  const s = sansJeu(`const J = await import('./api/_compta_liasse_juge.js'), l = J.LIASSES_DEPOSEES['2025']; let m = ''; try { void l.fichier; } catch (e) { m = e.message; } console.log(JSON.stringify([m, l.prets.length]));`);
  assert.match(s[0], /^réglage privé non lu : liasses-deposees\.json › lmnp\.2025\.fichier/);
  assert.equal(s[1], LIASSES_DEPOSEES['2025'].prets.length);
});

test('72g-7 : tableau Excel des sites : sans jeu, arrêt avec le message et rien d’écrit ; la description vient des mêmes preuves', () => {
  const d = mkdtempSync(join(tmpdir(), 'p72g-'));
  try {
    writeFileSync(join(d, 'sans.mjs'), SANS_JEU);
    const lancer = (/** @type {string[]} */ avant) => spawnSync(process.execPath, [...avant, 'scripts/preuves-sites.mjs'], { cwd: racine, encoding: 'utf8', input: '', env: ENV });
    const r = lancer(['--import', pathToFileURL(join(d, 'sans.mjs')).href]);
    assert.notEqual(r.status, 0); assert.equal(r.stdout, ''); assert.match(r.stderr, /réglage privé non lu : sites-depart\.json.*node scripts\/reglages-prives\.mjs/s);
    const sites = JSON.parse(lancer([]).stdout).sites, attendu = configLue('sites-depart.json').sites;
    for (const x of attendu) assert.equal(sites[x.n].description, x.description || null, `n° ${x.n}`);
    assert.match(texte('scripts/tableau-sites-excel.py'), /desc = \(ps\['description'\] or None\) if PREMIER/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('72g-8 : robot du PC : identifiant absent de la liste publique = compté et dit, jamais rangé vide ; celui du coffre est repris avant le rangement', () => {
  const d = mkdtempSync(join(tmpdir(), 'c72g-'));
  try {
    mkdirSync(join(d, 'pc'));
    for (const f of readdirSync(join(racine, 'pc')).filter((x) => x.endsWith('.mjs'))) copyFileSync(join(racine, 'pc', f), join(d, 'pc', f));
    writeFileSync(join(d, 'pc', 'sites-depart.json'), JSON.stringify({ sites: [{ n: 1, fiche: { identifiant: null } }, { n: 2, fiche: { identifiant: 'exemple-2 (note)' } }, { n: 3, fiche: { identifiant: '' } }] }));
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const C = await import('./pc/coffre.mjs'); console.log(JSON.stringify(C.identifiantsConnus()));`], { cwd: d, encoding: 'utf8', env: ENV });
    const l = r.stdout.trim().split('\n');
    assert.deepEqual(JSON.parse(l[1] || 'null'), { 2: 'exemple-2' }, r.stderr);
    assert.match(l[0], /: 1 lus, 1 prives/);
  } finally { rmSync(d, { recursive: true, force: true }); }
  // PowerShell non lancé ici : l'ordre du script est contrôlé par son texte (à voir sur le PC)
  const s = texte('pc/coffre.mjs'), reprise = s.indexOf("if (-not $L[$k].u) { $a = [CoffreQG]::Lire(\"MonQG:n$k\"); if ($a -and $a[0]) { $L[$k].u = $a[0]"), choix = s.indexOf('if ($L[$k].u -and $L[$k].p) { $ranges +=');
  assert.ok(reprise > 0 && choix > reprise, 'repris du coffre, puis seulement les lignes complètes sont rangées');
});

test('72g-9 : phrases réécrites : elles disent encore où trouver la pièce, sans nom ; la case du syndic garde son texte', () => {
  const ou = (/** @type {string} */ f, /** @type {string} */ id) => { const l = /** @type {any[]} */ ([]); JSON.stringify(lireJson('config/' + f), (_, v) => { if (v && v.id === id && 'ou' in v) l.push(v.ou); return v; }); return l; };
  assert.ok(ou('lmnp.json', 'mandat').includes('la conciergerie'));
  assert.deepEqual(ou('gestion.json', 'recapbaltard'), ['Immo Baltard (à demander à la gérance)']);
  const e = configLue('lmnp.json').robots.ecran.find((/** @type {any} */ x) => x.id === 'etcgestion').lignes[0];
  assert.ok(e.defaut.length > 3 && e.aide === `identifiant (${e.defaut})`);
  const g = garder('lmnp.json', lireJson('config/lmnp.json')).robots.ecran.find((/** @type {any} */ x) => x.id === 'etcgestion');
  assert.equal(g.nom, 'ETC Gestion'); assert.throws(() => g.lignes[0].defaut, /réglage privé non lu/);
  assert.ok(existsSync(join(racine, 'api/_prive_genere.json')));
});
