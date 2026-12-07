// V8 (07/12/2026) : authentification du robot du PC vers l'API pour la seule action « passage » (api/_cle_pc.js,
// api/_sites.js traiterSites, pc/passage-qg.mjs). Signature Ed25519 : le serveur ne connaît que la clé publique (QG_PC_CLE).
// Clé bonne, clé fausse, rejeu, heure trop vieille, autre action, absence de clé (refus et « contrôle impossible »).
// Données FAUSSES uniquement. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ajouterSite, statutSite, traiterSites, siteParAdresse, CLE_LISTE, CLE_RELEVES } from '../api/_sites.js';
import { signerPc, verifierPc, messagePc, CLE_DERNIER_PC, FENETRE_MS } from '../api/_cle_pc.js';
import { vuDuPassage, envoyerPassage, lireClePc, MODE_MDP_SEUL } from '../pc/passage-qg.mjs';
import { nouvellePaire, publiqueDe } from '../pc/cle-pc.mjs';

const LE = '2026-12-07T10:00:00.000Z', AUJ = '2026-12-07', T = Date.parse(LE);
const FICHE = { site: 'Banque Fausse', connexion: 'https://www.banque-fausse.invalid/connexion', identifiant: 'faux.client@exemple.invalid', mode: MODE_MDP_SEUL, module: 'fci', paiement: 'compte courant faux' };
const PAIRE = nouvellePaire(), AUTRE = nouvellePaire();
const prive = (p) => crypto.createPrivateKey({ key: Buffer.from(p.prive, 'base64'), format: 'der', type: 'pkcs8' });
const VU = { identifiant: FICHE.identifiant, mode: MODE_MDP_SEUL };

function serveur({ env = { QG_PC_CLE: PAIRE.publique }, maintenant = LE } = {}) {
  const etat = new Map(), gardes = [];
  const liste = /** @type {any} */ (ajouterSite([], FICHE, '2026-12-01T10:00:00.000Z')).liste;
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
  assert.equal(publiqueDe(PAIRE.prive), PAIRE.publique);
});

test('V8 PC : ce que le robot envoie est ce qu’il a vu (jamais la fiche)', () => {
  assert.deepEqual(vuDuPassage({ resultat: 'seul', mode: 'identifiant et mot de passe du coffre', identifiant: 'a@b.invalid' }), { identifiant: 'a@b.invalid', mode: MODE_MDP_SEUL });
  assert.deepEqual(vuDuPassage({ resultat: 'seul', mode: 'identifiant puis mot de passe (deux écrans) + code d’appli calculé (TOTP)', identifiant: 'a@b.invalid' }), { identifiant: 'a@b.invalid', mode: '' }, 'code demandé : mode non affirmé');
  assert.deepEqual(vuDuPassage({ resultat: 'deja', mode: 'session gardée', identifiant: 'a@b.invalid', texteProfil: 'Bonjour, compte A@B.invalid' }), { identifiant: 'a@b.invalid', mode: '' }, 'session gardée : identifiant lu sur le profil');
  assert.deepEqual(vuDuPassage({ resultat: 'deja', mode: 'session gardée', identifiant: 'a@b.invalid', texteProfil: 'Bonjour' }), { identifiant: '', mode: '' }, 'rien vu = vide = contrôle impossible côté serveur');
});

test('V8 PC : aucune clé privée dans le dépôt ni dans les journaux du serveur', async () => {
  // préfixe base 64 d'une clé privée Ed25519 PKCS8 et en-tête PEM : absents des fichiers suivis par git
  const suivis = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => f && !/\.(png|jpe?g|pdf|docx|xlsx|zip|ico)$/i.test(f));
  const avec = suivis.filter((f) => { try { const t = readFileSync(f, 'utf8'); return t.includes('MC4CAQAwBQYDK2VwBCIE') || /-----BEGIN (ED25519 |)PRIVATE KEY-----/.test(t); } catch { return false; } });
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
