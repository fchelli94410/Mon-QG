// V8 (07/12/2026) : authentification du robot du PC vers l'API pour la seule action « passage » (api/_cle_pc.js,
// api/_sites.js traiterSites, pc/passage-qg.mjs). Signature Ed25519 : le serveur ne connaît que la clé publique (QG_PC_CLE).
// Clé bonne, clé fausse, rejeu, heure trop vieille, autre action, absence de clé (refus et « contrôle impossible »).
// Données FAUSSES uniquement. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { configLue } from './aide-reglages-prives.js'; // identifiants posés depuis le jeu privé (lot 72g)
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ajouterSite, statutSite, traiterSites, siteParAdresse, CLE_LISTE, CLE_RELEVES } from '../api/_sites.js';
import { signerPc, verifierPc, messagePc, CLE_DERNIER_PC, FENETRE_MS } from '../api/_cle_pc.js';
import { vuDuPassage, envoyerPassage, lireClePc, doitEnvoyer, pasEssaye, MODE_MDP_SEUL } from '../pc/passage-qg.mjs';
import { comparerChamp, MODES_EQUIVALENTS } from '../api/_formats.js';
import { noterPassage } from '../api/_sites.js';
import { secondMoyen } from '../api/_controle_controle.js';
import { validerConfig } from '../pc/sites.mjs';
import { nouvellePaire, publiqueDe } from '../pc/cle-pc.mjs';

const LE = '2026-12-07T10:00:00.000Z', AUJ = '2026-12-07', T = Date.parse(LE);
const FICHE = { site: 'Banque Fausse', connexion: 'https://www.banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: MODE_MDP_SEUL, module: 'fci', paiement: 'compte courant faux' };
const PAIRE = nouvellePaire(), AUTRE = nouvellePaire();
const prive = (p) => crypto.createPrivateKey({ key: Buffer.from(p.prive, 'base64'), format: 'der', type: 'pkcs8' });
const VU = { identifiant: FICHE.identifiant, mode: MODE_MDP_SEUL };

function serveur({ env = { QG_PC_CLE: PAIRE.publique }, maintenant = LE, fiche = FICHE } = {}) {
  const etat = new Map(), gardes = [];
  const liste = /** @type {any} */ (ajouterSite([], fiche, '2026-12-01T10:00:00.000Z')).liste;
  etat.set(CLE_LISTE, { sites: liste, version: 1 });
  const d = { guard: (req) => { gardes.push(req.method); return false; }, send: (res, status, body) => { res.status = status; res.body = body; return res; }, vientDeGithub: async () => false, env,
    lire: async (k) => (etat.has(k) ? { ...etat.get(k), _maj: 'x' } : {}), ecrire: async (k, v) => { etat.set(k, JSON.parse(JSON.stringify(v))); },
    etats: async () => ({ gestion: {}, lmnp: null, erreurs: [] }), aujourdhui: () => AUJ, maintenant: () => maintenant };
  const appel = async (body, methode = 'POST', url = '/api/home?op=sites') => traiterSites({ method: methode, url, body: JSON.parse(JSON.stringify(body)) }, {}, d);
  return { etat, gardes, appel, id: liste[0].id, site: () => etat.get(CLE_LISTE).sites[0] };
}
const signe = (p, corps, o = {}) => signerPc({ action: 'passage', connexion: FICHE.connexion, vu: { ...VU }, ...corps }, prive(p), { maintenant: T, ...o });

test('V8 PC : clé bonne = passage noté (vérifié), relevé gardé, réponse sans aucune donnée', async () => {
  const s = serveur();
  const r = await s.appel(signe(PAIRE, {}));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true }, 'le PC n’apprend rien de la base');
  assert.equal(statutSite(s.site(), AUJ), 'vérifié');
  assert.equal(s.etat.get(CLE_RELEVES)[s.id].at(-1).identifiant, FICHE.identifiant, 'second moyen du contrôle du contrôle');
  assert.equal(s.etat.get(CLE_DERNIER_PC).ts, T, 'heure gardée pour l’anti-rejeu');
  assert.equal(s.gardes.length, 0, 'aucune connexion de Franck demandée');
  // id donné explicitement (champ qg de pc/sites-factures.json) : marche aussi ; écart réel vu = « à revérifier »
  const e = await s.appel(signe(PAIRE, { id: s.id, vu: { identifiant: 'autre@exemple.invalid', mode: MODE_MDP_SEUL } }, { maintenant: T + 1 }));
  assert.equal(e.status, 200);
  assert.equal(statutSite(s.site(), AUJ), 'à revérifier', 'jamais choisi d’après l’identifiant : l’écart est vu');
});

test('V8 PC : clé fausse, empreinte imitée ou message modifié = refus, rien d’écrit', async () => {
  const s = serveur(), avant = JSON.stringify(s.etat.get(CLE_LISTE));
  const faux = await s.appel(signe(AUTRE, {}));
  assert.equal(faux.status, 401);
  assert.match(faux.body.erreur, /clé inconnue/);
  const imite = signe(AUTRE, {});
  imite.pc.kid = signe(PAIRE, {}).pc.kid; // bonne empreinte, signature d'une autre clé
  assert.match((await s.appel(imite)).body.erreur, /signature fausse/);
  const change = signe(PAIRE, {});
  change.vu.identifiant = 'pirate@exemple.invalid'; // signé puis modifié
  assert.equal((await s.appel(change)).status, 401);
  const sansSig = signe(PAIRE, {}); sansSig.pc.sig = 'A'.repeat(86);
  assert.equal((await s.appel(sansSig)).status, 401);
  assert.equal(JSON.stringify(s.etat.get(CLE_LISTE)), avant, 'liste intacte');
  assert.ok(!s.etat.has(CLE_DERNIER_PC) && !s.etat.has(CLE_RELEVES), 'aucune écriture après un refus');
});

test('V8 PC : signature vieille ou rejouée = refus (anti-rejeu)', async () => {
  const s = serveur();
  const vieux = await s.appel(signe(PAIRE, {}, { maintenant: T - FENETRE_MS - 1 }));
  assert.equal(vieux.status, 401);
  assert.match(vieux.body.erreur, /hors délai/);
  assert.equal((await s.appel(signe(PAIRE, {}, { maintenant: T + FENETRE_MS + 1 }))).status, 401, 'heure dans le futur aussi');
  const env = signe(PAIRE, {});
  assert.equal((await s.appel(env)).status, 200);
  const rejeu = await s.appel(env);
  assert.equal(rejeu.status, 401);
  assert.match(rejeu.body.erreur, /rejeu/);
  assert.equal((await s.appel(signe(PAIRE, {}, { maintenant: T - 1 }))).status, 401, 'plus ancien que le dernier accepté = refusé');
  assert.equal((await s.appel(signe(PAIRE, {}, { maintenant: T + 1 }))).status, 200, 'envoi suivant, plus récent : accepté');
});

test('V8 PC : portée limitée au passage (autre action, lecture, GET refusés)', async () => {
  const s = serveur(), avant = JSON.stringify(s.etat.get(CLE_LISTE));
  for (const action of ['modifier', 'retirer', 'ajouter', 'description', 'document']) {
    const c = signe(PAIRE, {});
    c.action = action; c.fiche = { ...FICHE, identifiant: 'pirate@exemple.invalid' }; c.raison = 'x'; c.texte = 'x';
    const r = await s.appel(c);
    assert.equal(r.status, 403, action);
    assert.match(r.body.erreur, /action non permise/);
  }
  assert.equal(JSON.stringify(s.etat.get(CLE_LISTE)), avant, 'aucune autre opération possible');
  // GET (fiches de passage, tableau) avec une signature : passe par la connexion de Franck (refusée ici)
  const g = await s.appel(signe(PAIRE, {}), 'GET', '/api/home?op=sites&vue=passage');
  assert.equal(g, undefined, 'rien renvoyé');
  assert.deepEqual(s.gardes, ['GET'], 'aucune lecture sans Franck');
  // sans signature, un passage reste refusé (connexion de Franck exigée, puis 403 même connecté)
  await s.appel({ action: 'passage', id: s.id, vu: VU });
  assert.deepEqual(s.gardes, ['GET', 'POST']);
});

test('V8 PC : absence de clé = refus et « contrôle impossible » dit (serveur et PC)', async () => {
  for (const env of [{}, { QG_PC_CLE: '' }, { QG_PC_CLE: 'pas-une-cle' }, { QG_PC_CLE: crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }]) {
    const s = serveur({ env });
    const r = await s.appel(signe(PAIRE, {}));
    assert.equal(r.status, 401);
    assert.match(r.body.erreur, /contrôle impossible/);
    assert.equal(statutSite(s.site(), AUJ), 'non vérifié');
  }
  // côté PC : pas de clé dans le coffre = rien envoyé, « contrôle impossible »
  let appels = 0;
  const sans = await envoyerPassage({ cle: null, connexion: FICHE.connexion, vu: VU, fetch: async () => { appels++; return { ok: true }; } });
  assert.equal(sans.etat, 'contrôle impossible');
  assert.match(sans.raison, /cle-pc\.bat/);
  assert.equal(appels, 0);
  assert.equal(lireClePc(() => null), null);
  assert.equal(lireClePc(() => { throw new Error('coffre illisible'); }), null);
  // clé sur le PC mais pas encore sur Vercel : le refus du serveur devient « contrôle impossible » dans le bilan
  const s = serveur({ env: {} });
  const r = await envoyerPassage({ cle: PAIRE.prive, connexion: FICHE.connexion, vu: VU, maintenant: T, fetch: pont(s) });
  assert.equal(r.etat, 'contrôle impossible');
  assert.match(r.raison, /QG_PC_CLE/);
  const panne = await envoyerPassage({ cle: PAIRE.prive, connexion: FICHE.connexion, vu: VU, fetch: async () => { throw new TypeError('réseau'); } });
  assert.equal(panne.etat, 'contrôle impossible');
});

/** fetch du PC branché directement sur traiterSites (même chemin que la vraie requête, sans réseau). */
const pont = (s) => async (_url, o) => { const r = await s.appel(JSON.parse(o.body)); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };

test('V8 PC : de bout en bout, pc/passage-qg.mjs signe et Mon QG note ; site retrouvé par le domaine seulement s’il est seul', async () => {
  const s = serveur();
  assert.deepEqual(await envoyerPassage({ cle: PAIRE.prive, connexion: 'https://banque-fausse.invalid/login', vu: VU, maintenant: T, fetch: pont(s) }), { etat: 'noté' });
  assert.equal(statutSite(s.site(), AUJ), 'vérifié');
  const deux = [{ id: 's-a', connexion: 'https://x.invalid/' }, { id: 's-b', connexion: 'https://www.x.invalid/b' }];
  assert.match(/** @type {any} */ (siteParAdresse(deux, 'https://x.invalid/login')).erreur, /plusieurs/);
  assert.deepEqual(siteParAdresse([deux[0], { ...deux[1], clos: true }], 'https://x.invalid/login'), { id: 's-a' });
  assert.match(/** @type {any} */ (siteParAdresse(deux, 'https://y.invalid/')).erreur, /aucun site/);
  // id donné : refusé si le domaine du site n'est pas celui de l'adresse signée
  assert.deepEqual(siteParAdresse(deux, 'https://x.invalid/login', 's-b'), { id: 's-b' });
  assert.match(/** @type {any} */ (siteParAdresse(deux, 'https://y.invalid/login', 's-b')).erreur, /domaine du site différent/);
  // D198 : id donné, même domaine de base (sous-domaine différent) accepté ; autre domaine de base toujours refusé
  assert.deepEqual(siteParAdresse(deux, 'https://espace-client.x.invalid/pro', 's-b'), { id: 's-b' });
  assert.match(/** @type {any} */ (siteParAdresse(deux, 'https://x.autre.invalid/', 's-b')).erreur, /domaine du site différent/);
  assert.match(/** @type {any} */ (siteParAdresse(deux, 'https://x.invalid/login', 's-zz')).erreur, /site inconnu/);
  const avant = JSON.stringify(s.etat.get(CLE_LISTE));
  const r = await s.appel(signe(PAIRE, { id: s.id, connexion: 'https://autre-domaine.invalid/' }, { maintenant: T + 5 }));
  assert.equal(r.status, 400);
  assert.equal(JSON.stringify(s.etat.get(CLE_LISTE)), avant, 'rien noté sur un site d’un autre domaine');
  assert.equal(publiqueDe(PAIRE.prive), PAIRE.publique);
});

test('V8 PC : ce que le robot envoie est ce qu’il a vu (jamais la fiche)', () => {
  assert.deepEqual(vuDuPassage({ resultat: 'seul', mode: 'identifiant et mot de passe du coffre', identifiantTape: 'a@b.invalid' }), { identifiant: 'a@b.invalid', mode: MODE_MDP_SEUL });
  assert.deepEqual(vuDuPassage({ resultat: 'seul', mode: 'identifiant puis mot de passe (deux écrans) + code d’appli calculé (TOTP)', identifiantTape: 'a@b.invalid' }), { identifiant: 'a@b.invalid', mode: '' }, 'code demandé : mode non affirmé');
  // connexion seule sans champ identifiant trouvé (rien tapé) : identifiant du coffre jamais compté comme vu, sauf écrit sur le profil
  assert.deepEqual(vuDuPassage({ resultat: 'seul', mode: 'identifiant et mot de passe du coffre', identifiantCoffre: 'a@b.invalid' }), { identifiant: '', mode: MODE_MDP_SEUL });
  assert.deepEqual(vuDuPassage({ resultat: 'seul', mode: 'identifiant et mot de passe du coffre', identifiantCoffre: 'a@b.invalid', texteProfil: 'Compte : a@b.invalid' }), { identifiant: 'a@b.invalid', mode: MODE_MDP_SEUL });
  assert.deepEqual(vuDuPassage({ resultat: 'deja', mode: 'session gardée', identifiantCoffre: 'a@b.invalid', texteProfil: 'Bonjour, compte A@B.invalid' }), { identifiant: 'a@b.invalid', mode: '' }, 'session gardée : identifiant lu sur le profil');
  assert.deepEqual(vuDuPassage({ resultat: 'deja', mode: 'session gardée', identifiantCoffre: 'a@b.invalid', texteProfil: 'Bonjour' }), { identifiant: '', mode: '' }, 'rien vu = vide = contrôle impossible côté serveur');
  for (const resultat of ['refuse', 'code', 'captcha', 'page', 'franck', 'absent']) {
    assert.deepEqual(vuDuPassage({ resultat, mode: 'x', identifiantTape: 'a@b.invalid', identifiantCoffre: 'a@b.invalid', texteProfil: 'a@b.invalid' }), { identifiant: '', mode: '' }, `${resultat} : pas connecté = rien vu`);
  }
  assert.ok(validerConfig({ sites: [{ id: 'clepc', nom: 'x', type: 'logiciel', source: 'x', connexion: 'https://x.invalid/' }] }).some((p) => /réservé/.test(p)), 'id « clepc » interdit');
  assert.ok(validerConfig({ sites: [{ id: 'abc', nom: 'x', type: 'logiciel', source: 'x', connexion: 'https://x.invalid/', qg: 'pas un id' }] }).some((p) => /qg/.test(p)));
});

test('V8 PC : aucune clé privée dans le dépôt ni dans les journaux du serveur', async () => {
  // préfixe base 64 d'une clé privée Ed25519 PKCS8 et en-tête PEM : absents des fichiers suivis par git
  const suivis = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => f && !/\.(png|jpe?g|pdf|docx|xlsx|zip|ico)$/i.test(f));
  // motifs construits à l'exécution (deux morceaux collés) : ce fichier ne se trouve pas lui-même
  const prefixe = 'MC4CAQAw' + 'BQYDK2VwBCIE', pem = '-----BEGIN ' + 'PRIVATE KEY-----', pemEd = '-----BEGIN ' + 'ED25519 PRIVATE KEY-----';
  assert.ok(PAIRE.prive.startsWith(prefixe), 'le motif est bien celui d’une vraie clé privée Ed25519');
  const avec = suivis.filter((f) => { try { const t = readFileSync(f, 'utf8'); return t.includes(prefixe) || t.includes(pem) || t.includes(pemEd); } catch { return false; } });
  assert.deepEqual(avec, []);
  const journal = [], warn = console.warn;
  console.warn = (...a) => journal.push(a.join(' '));
  try { await serveur().appel(signe(AUTRE, {})); } finally { console.warn = warn; }
  assert.equal(journal.length, 1);
  assert.ok(!journal[0].includes(signe(AUTRE, {}).pc.sig.slice(0, 20)) && !journal[0].includes(FICHE.identifiant), 'ni signature ni identifiant au journal');
  // le texte signé lie action, site, identifiant, mode, heure et nombre au hasard
  assert.equal(messagePc({ id: 'a', connexion: 'b', vu: { identifiant: 'c', mode: 'd' } }, 1, 'n'), '["mon-qg-pc-v1","passage","a","b","c","d",1,"n"]');
  assert.equal(verifierPc({ action: 'passage' }, { env: { QG_PC_CLE: PAIRE.publique } }).ok, false, 'sans signature : refus');
});

// GRAVE 2 de la relecture : liste fermée des modes équivalents ; un mode non comparable = « contrôle impossible »
const PAGE_FREE = ['Mot de passe seul / site', 'Mot de passe', 'mot de passe seul/site', 'MOT DE PASSE SEUL'];
test('V8 PC : modes équivalents (Free, ETC Gestion, Urssaf, France Travail, Infogreffe) : plus d’écart quand le robot se connecte seul', async () => {
  for (const m of PAGE_FREE) assert.equal(comparerChamp('mode', MODE_MDP_SEUL, m), 'même', m);
  assert.equal(comparerChamp('mode', MODE_MDP_SEUL, 'Code SMS'), 'non comparable');
  assert.equal(comparerChamp('mode', MODE_MDP_SEUL, 'Validation tel'), 'non comparable');
  assert.equal(comparerChamp('mode', 'code SMS', 'Code sms'), 'même', 'même texte : règle unique memeValeur');
  assert.equal(comparerChamp('identifiant', 'a@b.invalid', 'c@d.invalid'), 'différent');
  assert.ok(MODES_EQUIVALENTS.every((g) => g.every((x) => x === x.toLowerCase())));
  // vrais modes des fiches de départ des 5 sites cités : le robot connecté seul donne « vérifié »
  const depart = configLue('sites-depart.json').sites;
  for (const n of [8, 13, 26, 29, 30]) {
    const f = depart.find((x) => x.n === n).fiche;
    const s = serveur({ fiche: { ...FICHE, mode: f.mode } });
    const r = await s.appel(signe(PAIRE, {}));
    assert.equal(r.status, 200);
    assert.equal(statutSite(s.site(), AUJ), 'vérifié', `${f.site} (« ${f.mode} »)`);
  }
});

test('V8 PC : mode non comparable = « contrôle impossible », jamais vert ni rouge (passage et second moyen)', async () => {
  for (const mode of ['Code SMS', 'Validation tel', 'Site et code mail']) {
    const s = serveur({ fiche: { ...FICHE, mode } });
    assert.equal((await s.appel(signe(PAIRE, {}))).status, 200);
    assert.equal(statutSite(s.site(), AUJ), 'contrôle impossible', mode);
    assert.ok(!s.site().ecart_le && !s.site().verifie_le, 'ni écart ni vérifié');
  }
  const liste = /** @type {any} */ (ajouterSite([], { ...FICHE, mode: 'Mot de passe' }, '2026-12-01T10:00:00.000Z')).liste;
  const p = /** @type {any} */ (noterPassage(liste, liste[0].id, VU, LE));
  assert.equal(statutSite(p.site, AUJ), 'vérifié');
  const info = { id: 'x', site: liste[0].id, champ: 'mode', valeur: 'Mot de passe', verifie_le: '2026-11-01T10:00:00.000Z' };
  assert.equal(secondMoyen(info, { releves: { [liste[0].id]: [{ le: LE, identifiant: '', mode: MODE_MDP_SEUL }] } }).resultat, 'confirmé', 'second moyen : même liste fermée');
  assert.equal(secondMoyen({ ...info, valeur: 'Code SMS' }, { releves: { [liste[0].id]: [{ le: LE, mode: MODE_MDP_SEUL }] } }).resultat, 'non revérifiable', 'non comparable : jamais un écart');
});

test('V8 PC : robot pas connecté = passage signé envoyé vide, site en « contrôle impossible », jamais vert', async () => {
  const s = serveur();
  assert.equal((await s.appel(signe(PAIRE, {}))).status, 200);
  assert.equal(statutSite(s.site(), AUJ), 'vérifié');
  for (const [i, resultat] of ['refuse', 'code', 'captcha', 'page'].entries()) {
    const vu = vuDuPassage({ resultat, mode: 'identifiant et mot de passe du coffre', identifiantTape: FICHE.identifiant });
    assert.deepEqual(await envoyerPassage({ cle: PAIRE.prive, connexion: FICHE.connexion, vu, maintenant: T + 10 + i, fetch: pont(s) }), { etat: 'noté' });
    assert.equal(statutSite(s.site(), AUJ), 'contrôle impossible', `${resultat} : le vert d'avant ne reste pas`);
  }
});

// Dernière retouche : site « à faire par Franck » (accesRobot) contre site où le robot se connecte seul
test('V8 PC : site « à faire par Franck » pas connecté = rien envoyé, état gardé, jamais vert à cause du silence', async () => {
  // côté PC : connexionSeule false et rien vu = aucun envoi
  const rien = vuDuPassage({ resultat: 'franck', mode: 'connexion par Franck' });
  assert.equal(doitEnvoyer({ aFaireParFranck: true, vu: rien }), false);
  // Franck connecté pendant la séance (session gardée) et identifiant lu sur le profil : le PC envoie ce qu'il a vu
  const vuProfil = vuDuPassage({ resultat: 'deja', mode: 'session gardée', identifiantCoffre: FICHE.identifiant, texteProfil: `Compte ${FICHE.identifiant}` });
  assert.equal(doitEnvoyer({ aFaireParFranck: true, vu: vuProfil }), true);
  // côté serveur : même un envoi vide signé ne change rien sur un site « à faire par Franck »
  for (const mode of ['Code Microsoft', 'Appli seulement', 'Compte Google']) { // accesRobot = « franck »
    const s = serveur({ fiche: { ...FICHE, mode } }), avant = JSON.stringify(s.etat.get(CLE_LISTE));
    const r = await envoyerPassage({ cle: PAIRE.prive, connexion: FICHE.connexion, vu: rien, maintenant: T, fetch: pont(s) });
    assert.deepEqual(r, { etat: 'gardé' });
    assert.equal(JSON.stringify(s.etat.get(CLE_LISTE)), avant, `${mode} : état gardé, rien écrit`);
    assert.equal(statutSite(s.site(), AUJ), 'non vérifié', 'jamais vert à cause du silence');
    assert.ok(!s.etat.has(CLE_RELEVES), 'aucun relevé');
    // ce qui a été vu pendant la séance de Franck est noté (identifiant lu ; mode non affirmé = contrôle impossible, pas vert)
    assert.deepEqual(await envoyerPassage({ cle: PAIRE.prive, connexion: FICHE.connexion, vu: vuProfil, maintenant: T + 1, fetch: pont(s) }), { etat: 'noté' });
    assert.equal(statutSite(s.site(), AUJ), 'contrôle impossible');
    assert.equal(s.etat.get(CLE_RELEVES)[s.id].at(-1).identifiant, FICHE.identifiant);
  }
});

test('V8 PC : site où le robot se connecte seul, pas connecté = envoi vide, « contrôle impossible »', async () => {
  const s = serveur();
  assert.equal((await s.appel(signe(PAIRE, {}))).status, 200);
  assert.equal(statutSite(s.site(), AUJ), 'vérifié');
  const vu = vuDuPassage({ resultat: 'refuse', mode: 'identifiant et mot de passe du coffre', identifiantTape: FICHE.identifiant });
  assert.deepEqual(vu, { identifiant: '', mode: '' });
  assert.equal(doitEnvoyer({ aFaireParFranck: false, vu }), true, 'envoi vide quand même');
  assert.deepEqual(await envoyerPassage({ cle: PAIRE.prive, connexion: FICHE.connexion, vu, maintenant: T + 1, fetch: pont(s) }), { etat: 'noté' });
  assert.equal(statutSite(s.site(), AUJ), 'contrôle impossible');
});

// D202 (15/12/2026) : le passage de nuit (session gardée) effaçait en « contrôle impossible » les 3 sites vérifiés en fenêtre neuve
test('D202 : site du robot déjà connecté (session gardée) = rien envoyé, la vérification d’un passage --frais reste', () => {
  const vuGarde = vuDuPassage({ resultat: 'deja', mode: 'session gardée dans le profil du robot' });
  assert.deepEqual(vuGarde, { identifiant: '', mode: '' });
  assert.equal(doitEnvoyer({ sessionGardee: true, vu: vuGarde }), false);
  assert.equal(doitEnvoyer({ sessionGardee: true, vu: { identifiant: 'x@y.fr', mode: '' } }), false, 'identifiant seul ne prouve pas le mode');
  assert.equal(doitEnvoyer({ sessionGardee: false, vu: vuGarde }), true, 'pas connecté : envoi vide (contrôle impossible)');
  const src = readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  assert.match(src, /const gardee = r\.resultat === 'deja' && s\.connexionSeule !== false, nonEssaye = pasEssaye\(r\), e = doitEnvoyer\(\{ aFaireParFranck: s\.connexionSeule === false, sessionGardee: gardee, nonEssaye, vu \}\)/);
});

// D293 (16/12/2026) : le passage de nuit envoyait « pas connecté » pour des sites pas essayés (essai du jour déjà fait : Free, ETC ;
// page des documents inconnue : Cleerz) et effaçait leur vérification --frais de 0 h 53
test('D293 : site pas essayé = rien envoyé ; page à régler après réponse du site, code, captcha, refus = passage vide', () => {
  const pasTentes = [{ resultat: 'franck', mode: 'essai du jour déjà fait', pasEssaye: true }, { resultat: 'page', mode: 'page des documents inconnue', pasEssaye: true }, { resultat: 'absent', mode: 'mot de passe pas encore rangé', pasEssaye: true }];
  for (const r of pasTentes) assert.equal(doitEnvoyer({ nonEssaye: pasEssaye(r), vu: vuDuPassage(r) }), false, r.mode);
  const tentes = [{ resultat: 'page', mode: 'champ mot de passe introuvable' }, { resultat: 'page', mode: 'page de connexion hors du domaine du site : rien saisi' }, { resultat: 'page', mode: 'temps maximum du site dépassé' },
    { resultat: 'page', mode: 'mot de passe ; page des documents pas atteinte' }, { resultat: 'code', mode: 'code' }, { resultat: 'captcha', mode: '' }, { resultat: 'refuse', mode: '' }];
  for (const r of tentes) assert.equal(doitEnvoyer({ nonEssaye: pasEssaye(r), vu: vuDuPassage(r) }), true, r.mode);
  assert.equal(pasEssaye(null), false);
  const src = readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  assert.equal((src.match(/pasEssaye: true/g) || []).length, 4, 'marque posée aux 4 seuls non-essais (défaut, 2 coffres vides, essai du jour)');
  assert.match(src, /let r = \{ resultat: 'page', mode: 'page des documents inconnue', pasEssaye: true \}/);
  assert.match(src, /return \{ resultat: 'franck', mode: 'essai du jour déjà fait', pasEssaye: true \}/);
});
