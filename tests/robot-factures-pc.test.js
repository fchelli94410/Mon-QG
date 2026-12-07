// 07/12 (point 38 B1 et point 8) : robot des factures du PC en passage normal (pc/factures.mjs sans option), et lecture
// signée de la liste des sites dans Mon QG (action « liste », api/_cle_pc.js, api/_sites.js › listePourPc). Données FAUSSES.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { horsPassageNormal, nomLibre, clePris, resumeFactures, sitesAVisiter, avecDefauts, masquer } from '../pc/sites.mjs';
import { lireListeQg } from '../pc/passage-qg.mjs';
import { ajouterSite, traiterSites, listePourPc, CLE_LISTE } from '../api/_sites.js';
import { signerPc, verifierPc } from '../api/_cle_pc.js';
import { nouvellePaire } from '../pc/cle-pc.mjs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const FACTURES = lire('pc/factures.mjs');
const CONF = JSON.parse(lire('pc/sites-factures.json'));

test('B1 : le passage normal ne va jamais sur une banque ni sur un site à faire par Franck (vraie configuration)', () => {
  const sites = CONF.sites.map(avecDefauts);
  const vus = sites.filter((s) => !horsPassageNormal(s)).map((s) => s.id);
  for (const id of ['cragr', 'cragrperso', 'cragrchelsy', 'sg', 'paypal', 'traderepublic', 'microsoft']) assert.ok(!vus.includes(id), id);
  assert.ok(vus.includes('free') && vus.includes('orange'));
  assert.match(FACTURES, /!\(NORMAL && horsPassageNormal\(s\)\)/);
});

test('B1 : jamais d’écrasement : « (2) », « (3) » si le nom existe', () => {
  const pris = new Set([path.join('D', 'free - facture.pdf'), path.join('D', 'free - facture (2).pdf')]);
  assert.equal(nomLibre('D', 'free - facture.pdf', (p) => pris.has(p)), path.join('D', 'free - facture (3).pdf'));
  assert.equal(nomLibre('D', 'autre.pdf', (p) => pris.has(p)), path.join('D', 'autre.pdf'));
});

test('B1 : clé « déjà prise » = ligne entière + adresse sans jeton ; sans adresse, rang du lien', () => {
  const debut = 'Facture du mois de janvier 2026 montant 29,99 € référence ';
  assert.notEqual(clePris('free', debut + 'A1', '', 3), clePris('free', debut + 'A2', '', 4), 'deux lignes qui commencent pareil');
  assert.equal(clePris('free', 'l', 'https://x.fr/f.pdf?token=1'), clePris('free', 'l', 'https://x.fr/f.pdf?token=2'), 'jeton de session ignoré');
  assert.notEqual(clePris('free', '', '/dl?id=1', 0), clePris('free', '', '/dl?id=2', 1), 'id de facture gardé');
  assert.equal(clePris('free', 'x'.repeat(400) + 'A', '/dl?id=1', 0), clePris('free', 'x'.repeat(400) + 'B', '/dl?id=1', 0), 'bloc trop long ignoré');
});

test('B1 : « pris » noté seulement après un enregistrement réussi ; écrit après chaque site', () => {
  const t = FACTURES.slice(FACTURES.indexOf('async function telecharger'), FACTURES.indexOf('// --apprendre'));
  assert.ok(t.indexOf('await d.saveAs(f)') < t.indexOf('noterPris(f)'));
  assert.doesNotMatch(t, /enregistrer\(/);
  assert.match(FACTURES, /écrits après chaque site[\s\S]{0,200}writeFileSync\(PRIS_F/);
});

test('B1 : connecté sans aucune facture = erreur du site ; bilan à part copié dans OneDrive ; limite du tour', () => {
  assert.match(FACTURES, /if \(!b\.pris && !b\.deja\) \{ b\.erreur = 'connecté mais aucune facture trouvée/);
  assert.match(FACTURES, /bilan-factures-\$\{JOUR\}\.json/);
  assert.match(FACTURES, /TEMPS_MAX_TOUR = 90 \* 60 \* 1000/);
  const r = resumeFactures({ free: { pris: 2, deja: 1, erreur: '' }, orange: { pris: 0, deja: 0, erreur: 'connecté mais aucune facture trouvée' } });
  assert.deepEqual([r.pris, r.erreurs], [2, 1]);
  // captcha, refus, sans page : etat seul = erreur aussi
  const c = resumeFactures({ booking: { pris: 0, deja: 0, erreur: '', etat: 'code', connexion: 'captcha', mode: 'x' } });
  assert.equal(c.erreurs, 1);
  assert.match(c.sites[0].erreur, /captcha/);
});

test('B1 : pages apprises (devinées par mots-clés) jamais utilisées pour télécharger', () => {
  assert.match(FACTURES, /APPRISES\[s\.id\]\?\.\[k\] && !NORMAL/);
});

test('B1 : texte des pages masqué dans le journal et les noms de fichiers', () => {
  assert.match(FACTURES, /const propre = \(s\) => masquer\(String\(s\)\)/);
  assert.match(masquer('Facture FR76 3000 6000 0112 3456 7890 189'), /FR •••• 0189/);
});

test('B1 : import automatique du coffre n’efface plus l’essai du jour ni les demandes', () => {
  const c = lire('pc/coffre.mjs');
  assert.match(c, /if \(!auto && r\.status === 0\) for \(const nom of \['demandes-franck\.json', 'essais-connexion\.json'\]\)/);
});

test('B1 : nuit : verrou du veilleur, passage normal une fois par mois AVANT les autres passages', () => {
  const b = lire('pc/lancer-ranger.bat');
  const iVerrou = b.indexOf('echo %date% %time% > "%VERROU%"'), iNormal = b.indexOf('node pc\\factures.mjs >>'), iApp = b.indexOf('--apprendre'), iPass = b.indexOf('--passage');
  assert.ok(iVerrou > 0 && iVerrou < iNormal && iNormal < iApp && iApp < iPass, 'ordre');
  assert.match(b, /veilleur-en-cours\.txt/);
  assert.match(b, /Get-Date -Format yyyy-MM/);
  assert.match(b, /if not errorlevel 1 > "%MARQUE%" echo %MOIS%/);
  assert.match(b, /del "%VERROU%"\s*$/);
});

test('B1 : le rangement du PC lit toujours le dossier des factures du robot', () => {
  assert.match(lire('pc/ranger.mjs'), /FACTURES_SITES = path\.join\(os\.homedir\(\), 'IndexDocs', 'Factures sites'\)/);
});

// --- Point 8 : lecture signée de la liste des sites
const LE = '2026-12-07T10:00:00.000Z', T = Date.parse(LE);
const OPERATEUR = { site: 'Opérateur Faux', connexion: 'https://www.operateur-faux.invalid/login', identifiant: 'faux@exemple.invalid', mode: 'Mot de passe seul', module: 'autre', paiement: 'compte faux' };
const BANQUE = { site: 'Banque Fausse', connexion: 'https://www.banque-fausse.invalid/connexion', identifiant: 'client@exemple.invalid', mode: 'Mot de passe seul', module: 'fci', paiement: 'compte faux' };
const PAIRE = nouvellePaire();
const prive = () => crypto.createPrivateKey({ key: Buffer.from(PAIRE.prive, 'base64'), format: 'der', type: 'pkcs8' });
function serveur() {
  const etat = new Map(), gardes = [];
  let liste = /** @type {any} */ (ajouterSite([], OPERATEUR, '2026-12-01T10:00:00.000Z')).liste;
  liste = /** @type {any} */ (ajouterSite(liste, BANQUE, '2026-12-01T10:00:00.000Z')).liste;
  etat.set(CLE_LISTE, { sites: liste, version: 1 });
  const d = { guard: (req) => { gardes.push(req.method); return false; }, send: (res, status, body) => { res.status = status; res.body = body; return res; }, vientDeGithub: async () => false, env: { QG_PC_CLE: PAIRE.publique },
    lire: async (k) => (etat.has(k) ? { ...etat.get(k), _maj: 'x' } : {}), ecrire: async (k, v) => { etat.set(k, JSON.parse(JSON.stringify(v))); },
    etats: async () => ({ gestion: {}, lmnp: null, erreurs: [] }), aujourdhui: () => '2026-12-07', maintenant: () => LE };
  const appel = async (body) => traiterSites({ method: 'POST', url: '/api/home?op=sites', body: JSON.parse(JSON.stringify(body)) }, {}, d);
  return { etat, gardes, appel, liste };
}

test('point 8 : liste signée = sites où le robot va seul, avec id, nom et adresse SEULEMENT (ni identifiant, ni banque)', async () => {
  const s = serveur(), avant = JSON.stringify(s.etat.get(CLE_LISTE));
  const r = await s.appel(signerPc({ action: 'liste' }, prive(), { maintenant: T }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.sites.map((x) => Object.keys(x).sort()), [['connexion', 'id', 'nom']]);
  assert.equal(r.body.sites[0].nom, 'Opérateur Faux');
  assert.doesNotMatch(JSON.stringify(r.body), /exemple\.invalid|banque-fausse|compte faux/);
  assert.equal(JSON.stringify(s.etat.get(CLE_LISTE)), avant, 'rien écrit dans la liste');
  assert.deepEqual(s.gardes, [], 'pas de connexion de Franck demandée');
});

test('point 8 : liste sans signature, signature fausse, rejeu, ou signature de « passage » changée en « liste » : refus', async () => {
  const s = serveur();
  await s.appel({ action: 'liste' });
  assert.deepEqual(s.gardes, ['POST'], 'sans signature : connexion de Franck exigée');
  const p = signerPc({ action: 'passage', connexion: OPERATEUR.connexion, vu: { identifiant: '', mode: '' } }, prive(), { maintenant: T });
  p.action = 'liste';
  assert.equal((await s.appel(p)).status, 401, 'l’action fait partie du texte signé');
  const l = signerPc({ action: 'liste' }, prive(), { maintenant: T + 1 });
  assert.equal((await s.appel(l)).status, 200);
  assert.equal((await s.appel(l)).status, 401, 'rejeu');
  const autre = signerPc({ action: 'liste' }, crypto.createPrivateKey({ key: Buffer.from(nouvellePaire().prive, 'base64'), format: 'der', type: 'pkcs8' }), { maintenant: T + 2 });
  assert.equal((await s.appel(autre)).status, 401, 'autre clé');
  assert.equal(verifierPc({ ...signerPc({ action: 'liste' }, prive(), { maintenant: T }), action: 'modifier' }, { env: { QG_PC_CLE: PAIRE.publique }, maintenant: T }).ok, false);
});

test('point 8 : listePourPc : site clos ou banque jamais renvoyé', () => {
  const s = serveur();
  assert.deepEqual(listePourPc(s.liste).map((x) => x.nom), ['Opérateur Faux']);
  assert.deepEqual(listePourPc(s.liste.map((x) => ({ ...x, clos: true }))), []);
});

test('point 8 : PC : lecture de la liste branchée sur le vrai serveur ; sites visités = ceux de la liste seulement', async () => {
  const s = serveur();
  const fetch = async (url, o) => { const r = await s.appel(JSON.parse(o.body)); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };
  const lu = await lireListeQg({ cle: PAIRE.prive, fetch, maintenant: T });
  assert.equal(lu.ok, true);
  const pc = [{ id: 'op', connexion: 'https://www.operateur-faux.invalid/login' }, { id: 'vieux', connexion: 'https://www.ancien.invalid/' }].map(avecDefauts);
  const v = sitesAVisiter(pc, lu.sites);
  assert.deepEqual(v.visiter.map((x) => x.id), ['op']);
  assert.deepEqual(v.horsListe, ['vieux']);
  assert.deepEqual((await lireListeQg({ cle: null, fetch })).ok, false);
  // deux sites de Mon QG sur le même domaine sans qg : non visité, dit (rien deviné)
  const deux = sitesAVisiter(pc.slice(0, 1), [{ id: 's-a', nom: 'A', connexion: 'https://www.operateur-faux.invalid/a' }, { id: 's-b', nom: 'B', connexion: 'https://www.operateur-faux.invalid/b' }]);
  assert.deepEqual([deux.visiter.length, deux.ambigus], [0, ['op']]);
  assert.match(FACTURES, /LISTE = v\.visiter;/);
});

test('relecture 2 : adresse relative avec jeton : même clé chaque mois ; ligne masquée dans la clé', () => {
  assert.equal(clePris('free', 'l', '/dl?id=1&token=abc', 0, 'https://adsl.free.fr/factures'), clePris('free', 'l', '/dl?id=1&token=xyz', 0, 'https://adsl.free.fr/factures'));
  assert.match(clePris('free', 'IBAN FR76 3000 6000 0112 3456 7890 189', '', 1), /FR •••• 0189/);
});

test('relecture 2 : sans qg, rattachement par hôte EXACT seulement (jamais un autre site du même domaine parent)', () => {
  const pc = [{ id: 'freebox', connexion: 'https://subscribe.free.fr/login/' }].map(avecDefauts);
  assert.equal(sitesAVisiter(pc, [{ id: 's-free-mobile', nom: 'Free mobile', connexion: 'https://mobile.free.fr/account/' }]).visiter.length, 0);
  assert.equal(sitesAVisiter(pc, [{ id: 's-free', nom: 'Free', connexion: 'https://subscribe.free.fr/login/' }]).visiter.length, 1);
});

test('relecture 2 : liste illisible = aucun site, code 1 ; tour sans rien de pris et en erreur = code 1 ; repli limité au domaine', () => {
  assert.match(FACTURES, /LISTE_QG = \{ lue: false, raison: r\.raison \}; LISTE = \[\];/);
  assert.match(FACTURES, /if \(!LISTE_QG\.lue \|\| \(!res\.pris && !res\.sites\.some\(\(l\) => l\.deja\) && res\.erreurs\)\) process\.exitCode = 1;/);
  assert.match(FACTURES, /cible && adressePermise\(cible, s\.domaines\) \? await ctx\.request\.get\(cible\)/);
});

test('relecture 2 : liste envoyée au PC sans requête ni fragment dans l’adresse', () => {
  assert.deepEqual(listePourPc([{ id: 's-x', site: 'X', connexion: 'https://x.invalid/login?jeton=1#a', mode: 'Mot de passe seul' }]).map((x) => x.connexion), ['https://x.invalid/login']);
});

test('relecture 2 : .bat en CRLF, verrou de 3 h des deux côtés, rafraîchi avant chaque étape', () => {
  for (const f of ['pc/lancer-ranger.bat', 'pc/veilleur.bat']) {
    const b = lire(f);
    assert.ok(!/[^\r]\n/.test(b), `${f} en CRLF`);
    assert.match(b, /TotalMinutes -gt 180/);
  }
  assert.equal((lire('pc/lancer-ranger.bat').match(/echo %date% %time% > "%VERROU%"/g) || []).length, 3);
  assert.equal((lire('pc/veilleur.bat').match(/echo %date% %time% > "%VERROU%"/g) || []).length, 3, 'veilleur : réécrit avant chaque étape');
  assert.match(lire('.gitattributes'), /\*\.bat -text/);
});
