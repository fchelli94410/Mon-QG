// Étape 72, lot 72h : adresses mail, téléphone, lien personnel et nom d'un artisan sortent de config/. Valeurs inventées ici ;
// un essai qui compare au vrai jeu n'écrit jamais la valeur trouvée (journal public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { jeuEmploye } from '../api/_prive.js';
import { verifierBoites, BOITE, SIGNATURE, RE_MES_ADRESSES, RE_REPERES_MOI, RE_BOITE_DANS, NOM_COMPLET, PROFIL, BOITES } from '../api/_config.js';
import { boiteLue } from '../api/_sites_preuves.js';

const racine = fileURLToPath(new URL('..', import.meta.url));
const texte = (/** @type {string} */ f) => readFileSync(join(racine, f), 'utf8');
const lireJson = (/** @type {string} */ f) => JSON.parse(texte(f));
const CONFIGS = readdirSync(join(racine, 'config')).filter((x) => x.endsWith('.json'));
const FICHIERS = ['profil.json', 'boites.json', 'demandes.json', 'gestion.json'];
const sansJeu = (/** @type {string} */ code) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { registerHooks } from 'node:module';
  registerHooks({ resolve(u, c, n) { if (u.endsWith('_prive_genere.json')) throw new Error('absent'); return n(u, c); } });
  const dit = (f) => { try { return ['rendu', String(f())]; } catch (e) { return ['arrêt', e.message.split(' (')[0]]; } };` + code], { cwd: racine, encoding: 'utf8', env: { PATH: process.env.PATH, TZ: 'Europe/Paris', NODE_TEST_CONTEXT: 'child-v8' } }).trim().split('\n').pop() || 'null');

// Adresses permises : envoi des services et exemples, en domaine ; un domaine de plus = décision relue.
const SERVICES = ['infos.saurclient.fr', 'orange.com', 'sfr.fr', 'freetelecom.fr', 'airbnb.com', 'mk.abritel.fr', 'updates.cleerz.com', 'infos.lcl.fr', 'bunq.com', 'paypal.fr', 'email.francetravail.fr', 'ag2rlamondiale.fr',
  'mail.anthropic.com', 'hostingerdomains.com', 'amazon.fr', 'achat-titres.iledefrance-mobilites.fr', 'booking.com', 'orpi.com', 'exemple.fr'];
/** Adresses d'un texte, même écrites en motif (« \. ») @param {string} t */
const adresses = (t) => [...t.replace(/\\+/g, '').matchAll(/[\w.+)-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)].map((m) => m[1].toLowerCase());
const TELEPHONE = /(?<![\d./-])(?:0|\+33[ .]?)[1-9](?:[ .-]\d\d){4}(?![\d])|(?<![\dA-Z])0[67]\d{8}(?!\d)/;

test('72h-1 : config/ et public/reglages.js : aucune adresse mail hors des services connus, aucun téléphone, aucun lien personnel', () => {
  for (const f of [...CONFIGS.map((x) => 'config/' + x), 'public/reglages.js']) {
    const t = texte(f);
    assert.equal(adresses(t).filter((d) => !SERVICES.includes(d)).length, 0, `${f} : adresse mail écrite (non dite)`);
    assert.ok(!TELEPHONE.test(t), `${f} : téléphone écrit (non dit)`);
    assert.ok(!/sharepoint\.com|onedrive\.live|\/personal\//i.test(t), `${f} : lien personnel`);
  }
  // Contre-épreuve : ce que l'essai doit voir.
  assert.deepEqual(adresses('x: "moi\\\\+(a|b)@perso\\\\.example"'), ['perso.example']);
  for (const t of [['01', '99', '00', '12', '34'].join('.'), ['+33 1', '99', '00', '12', '34'].join(' '), '06' + '99001234']) assert.ok(TELEPHONE.test(`"${t}"`), t);
});

test('72h-2 : aucune adresse, aucun numéro ni lien retiré ne se lit ailleurs dans config/ ou public/reglages.js (comparé quand le vrai jeu est là)', (t) => {
  if ([...FICHIERS, 'fci.json'].some((n) => jeuEmploye(n) !== 'vrai')) return t.skip('vrai jeu absent sur ce poste (essai fait en recette)');
  const g = lireJson('api/_prive_genere.json'), v = (/** @type {string} */ n) => g[n].valeurs;
  const cherches = [v('profil.json')['signature.1'], ...v('profil.json')['adresses.moi'], v('profil.json')['adresses.reperes.2'], v('boites.json')['boites.id=fci.adresse'], v('boites.json')['rangement.adresse'],
    v('demandes.json')['franck.mail'], /sourcedoc=([^&]+)/.exec(v('gestion.json')['societes.fci.ecran.lienFraisKm'])?.[1], v('fci.json')['releves.comptes.2.virements']].map((x) => String(x).toLowerCase());
  assert.ok(cherches.length === 11 && cherches.every((x) => x.length > 8), 'les valeurs à chercher sont lues');
  for (const f of [...CONFIGS.map((x) => 'config/' + x), 'public/reglages.js']) { const lu = texte(f).replace(/\\+/g, '').toLowerCase(); assert.equal(cherches.filter((x) => lu.includes(x)).length, 0, `${f} : valeur retirée encore écrite (non dite)`); }
});

test('72h-3 : avec le jeu, adresses, alias, domaine, repères et signature sont reconnus ; un homonyme non', () => {
  const [l, d] = BOITE.split('@');
  assert.ok(l && d && PROFIL.adresses.moi.map((/** @type {string} */ x) => x.toLowerCase()).includes(BOITE));
  for (const a of [...PROFIL.adresses.moi, `${l}+facture@${d}`, `quelquun@${PROFIL.adresses.domaines[0]}`]) assert.ok(RE_MES_ADRESSES.test(a), 'adresse à lui');
  for (const a of [`x${l}@${d}`, `${l}@${d}.example`, `${l}2@${d}`, `autre@${d}`]) assert.ok(!RE_MES_ADRESSES.test(a), 'homonyme');
  assert.ok(RE_BOITE_DANS.test(`De : ${BOITE}`) && RE_REPERES_MOI.test(PROFIL.adresses.moi[3]));
  const lignes = SIGNATURE.split('\n');
  assert.equal(lignes.length, 2);
  assert.equal(lignes[0].toLowerCase(), NOM_COMPLET.toLowerCase());
  assert.match(lignes[1], /^0\d([ .]\d\d){4}$/);
});

test('72h-4 : sans jeu, les modules se chargent et chaque valeur privée s’arrête au premier usage, jamais une réponse fausse', () => {
  const r = sansJeu(`const C = await import('./api/_config.js'), T = await import('./api/_tri.js'), B = await import('./api/_boite.js'), S = await import('./api/_sites_preuves.js'), P = await import('./api/_papiers_demandes.js');
    console.log(JSON.stringify({ moi: dit(() => C.RE_MES_ADRESSES.test('a@b.example')), repere: dit(() => C.RE_REPERES_MOI.test('a')), boite: dit(() => C.RE_BOITE.test('a')), dans: dit(() => C.RE_BOITE_DANS.source), signature: dit(() => 'x' + C.SIGNATURE),
      tri: dit(() => T.MOI_MAIL.test('a')), depot: dit(() => B.ADRESSE_RE.test('a')), lue: dit(() => S.boiteLue('a@b.example').lue), demande: dit(() => P.destinataire({ collecte: 'comptable' }, null, undefined, 'autre').a),
      lien: dit(() => C.GESTION.societes.fci.ecran.lienFraisKm), titulaire: dit(() => C.PERSO.releves.paypal.titulaire), nom: dit(() => C.NOM_COMPLET), soi: dit(() => C.RE_SOI.test('a')) }));`);
  const { nom, soi, ...prives } = r;
  assert.equal(nom[0], 'rendu'); assert.deepEqual(soi, ['rendu', 'false']);
  for (const [k, v] of Object.entries(prives)) { assert.equal(v[0], 'arrêt', k); assert.match(v[1], /^réglage privé non lu : (profil|boites|demandes|gestion|perso)\.json/, k); }
});

test('72h-5 : une boîte sans adresse est refusée, un repère privé vide ne l’est pas ; boiteLue lit le réglage posé', () => {
  const avec = (/** @type {any} */ adresse) => verifierBoites({ ...BOITES, boites: BOITES.boites.map((/** @type {any} */ b, /** @type {number} */ i) => { const { adresse: _, ...x } = b; return i || adresse === undefined ? (i ? b : x) : { ...x, adresse }; }) });
  assert.deepEqual(avec(null), []);
  for (const x of [undefined, '']) assert.ok(avec(x).some((e) => /sans id ou adresse/.test(e)));
  assert.deepEqual(boiteLue(BOITE.toUpperCase()), { lue: true, note: null });
  assert.equal(boiteLue(BOITES.boites[2].adresse).lue, false);
  assert.equal(boiteLue('autre@exemple.fr').lue, false);
});

test('72h-6 : écran des dépenses : le lien vient de la réponse, après connexion ; sans lien, pas de bouton', () => {
  const ctx = /** @type {any} */ ({ window: {}, document: {}, Intl, Date, console });
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  for (const f of ['public/reglages.js', 'public/depenses.js']) vm.runInContext(texte(f), ctx);
  const dep = { an: 2026, societe: 'FCI', lignes: [], ndf: [], ecarts: [] }, voir = (/** @type {any} */ x) => ctx.window.Depenses.html({ ...dep, ...x }, 'FCI');
  assert.match(voir({ lienFraisKm: 'https://exemple.example/a?b=1&c="2' }), /href="https:\/\/exemple\.example\/a\?b=1&amp;c=&quot;2"/);
  for (const x of [{}, { lienFraisKm: null }]) assert.ok(!/frais km \(Excel\)/.test(voir(x)));
  const home = texte('api/home.js'), bloc = home.slice(home.indexOf("get('vue') === 'depenses'"));
  assert.ok(bloc.indexOf('guard(req, res)') > 0 && bloc.indexOf('guard(req, res)') < bloc.indexOf('lienFraisKm'), 'lien donné après le contrôle de connexion');
});

test('72h-7 : la règle du diagnostiqueur prend son libellé par la forme, sans nom ; ni « diagnostic », ni un autre libellé', () => {
  const regles = lireJson('config/classement.json').regles, prend = (/** @type {string} */ x) => regles.find((/** @type {any} */ r) => r.sens !== 'credit' && !r.comptes && new RegExp(r.libelle, 'i').test(x))?.id;
  assert.equal(prend('VIR INST DUPON GEORGES DIAG'), 'diag-2');
  assert.equal(prend('vir inst dupon georges diag'), 'diag-2');
  for (const x of ['DUPON GEORGES DIAGNOSTIC', 'DUPONT GEORGES DIAG', 'DUPON JEAN DIAG', 'XDUPON GEORGES DIAG']) assert.notEqual(prend(x), 'diag-2', x);
});
