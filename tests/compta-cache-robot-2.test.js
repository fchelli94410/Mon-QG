// Lot « robot-cache-2 » (21/12/2026, métrique 17 : robot « Classement » < 10 min au 2e passage sur une base inchangée).
// Journal du 3e passage : « 22 refusées, 102 non rangées (secret) » (pièces relues à chaque passage) et « fouillées 77, rangées 3 »
// (fouilles des mails refaites à chaque passage, 48 lignes coupées par le temps du serveur). Ici : (A) un texte qui contient un
// secret ou trop long est rangé CHIFFRÉ (AES-256-GCM, compressé) par le serveur, jamais en clair, rendu au seul robot ; (B) une
// fouille coupée par le temps reprend où elle s'était arrêtée (état rendu au robot) au lieu d'être perdue, et « recherche coupée »
// (trop de réponses) n'est plus confondue avec une coupure par le temps. Un passage avec mémoire = un passage sans mémoire.
// Données INVENTÉES (dépôt public) : noms, montants, textes, secrets et identifiants fictifs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { repondreCacheRobot, PREFIXE, MAX_TEXTE, cleCache, chiffrer, dechiffrer } from '../api/_compta_cache_robot.js';
import { creerCache, fouilleRangeable, sha256 } from '../compta/preuves/cache-robot.js';
import { etapePieces } from '../compta/preuves/pieces-classement.mjs';
import { lirePieceJointe } from '../compta/preuves/pj.js';
import { fouillerMails } from '../api/_compta_mails.js';
import { secretsRestants, masquerTexte } from '../api/_secret.js';

const CLE = crypto.createHash('sha256').update('cle-de-test-inventee').digest();
const porte = async () => ({ ok: true });
function depotMemoire() {
  const m = new Map();
  return { m, async etatPlusieurs(/** @type {string[]} */ cles) { return new Map(cles.map((c) => [c, m.has(c) ? structuredClone(m.get(c)) : null])); }, async etatEcrirePlusieurs(/** @type {[string, any][]} */ ps) { for (const [c, v] of ps) m.set(c, structuredClone(v)); } };
}
const SHA_A = 'a'.repeat(64), SHA_B = 'b'.repeat(64), SHA_C = 'c'.repeat(64);
const SECRET = 'mot de passe : abcd1234'; // inventé
const TEXTE_SECRET = `Facture Alpha total 45,95 EUR // inventé ; ${SECRET}`; // inventé
/** robot relié au vrai serveur sur un dépôt en mémoire */
const robotSur = (/** @type {any} */ depot, /** @type {any} */ cle = CLE) => creerCache({ appel: async (_q, corps) => JSON.parse(JSON.stringify(await repondreCacheRobot(corps, { depot, porte, cle }))) });

// ---------- A. serveur : texte à secret ou trop long rangé chiffré ----------
test('A : un texte qui contient un secret est rangé chiffré (jamais en clair) et relu identique par le robot', async () => {
  assert.ok(masquerTexte(TEXTE_SECRET).texte !== TEXTE_SECRET, 'le texte inventé contient bien un secret');
  const depot = depotMemoire();
  const lec = { v: 'v1', texte: TEXTE_SECRET, relues: 0, nonLues: 0 };
  const r = await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_A}`, valeur: lec }] }, { depot, porte, cle: CLE });
  assert.deepEqual([r.ok, r.ecrites, r.chiffrees, r.secrets, r.refusees], [true, 1, 1, 1, 0]);
  const brut = JSON.stringify(depot.m.get(`${PREFIXE}lecture:pdf:${SHA_A}`));
  assert.ok(!brut.includes('abcd1234') && !brut.includes('Alpha'), 'rien en clair dans la base');
  assert.deepEqual(Object.keys(depot.m.get(`${PREFIXE}lecture:pdf:${SHA_A}`)), ['chiffre']);
  // la sauvegarde de nuit (scripts/verifier-secrets.mjs, api/_garde.js) ne voit aucun secret dans la valeur chiffrée
  assert.equal(secretsRestants(brut).bloquants.length, 0);
  assert.equal(masquerTexte(depot.m.get(`${PREFIXE}lecture:pdf:${SHA_A}`).chiffre).texte, depot.m.get(`${PREFIXE}lecture:pdf:${SHA_A}`).chiffre);
  // relu par le robot : même valeur
  const c = robotSur(depot);
  await c.precharger('lecture', [`pdf:${SHA_A}`]);
  assert.deepEqual(c.obtenir('lecture', `pdf:${SHA_A}`), lec);
  // réponse du serveur : jamais le texte en clair dans le JSON (compressé), seulement pour le robot
  const l = await repondreCacheRobot({ mode: 'lire', genre: 'lecture', cles: [`pdf:${SHA_A}`] }, { depot, porte, cle: CLE });
  assert.ok(!JSON.stringify(l).includes('Alpha'));
});

test('A : clé du serveur changée, valeur abîmée ou sans clé : jamais une valeur fausse (absente, relue au passage suivant)', async () => {
  const depot = depotMemoire();
  const lec = { v: 'v1', texte: TEXTE_SECRET, relues: 0, nonLues: 0 };
  await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_A}`, valeur: lec }] }, { depot, porte, cle: CLE });
  const autre = crypto.createHash('sha256').update('autre-cle-inventee').digest();
  assert.deepEqual((await repondreCacheRobot({ mode: 'lire', genre: 'lecture', cles: [`pdf:${SHA_A}`] }, { depot, porte, cle: autre })).valeurs, [null]);
  assert.deepEqual((await repondreCacheRobot({ mode: 'lire', genre: 'lecture', cles: [`pdf:${SHA_A}`] }, { depot, porte, cle: null })).valeurs, [null]);
  const v = depot.m.get(`${PREFIXE}lecture:pdf:${SHA_A}`);
  depot.m.set(`${PREFIXE}lecture:pdf:${SHA_A}`, { chiffre: v.chiffre.slice(0, -8) + (v.chiffre.endsWith('AAAAAAAA') ? 'BBBBBBBB' : 'AAAAAAAA') });
  assert.deepEqual((await repondreCacheRobot({ mode: 'lire', genre: 'lecture', cles: [`pdf:${SHA_A}`] }, { depot, porte, cle: CLE })).valeurs, [null]);
  assert.equal(dechiffrer('pas du base64 !', CLE), null);
  // sans clé du serveur : comme avant le lot, rien n'est rangé
  const d2 = depotMemoire();
  const r = await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_A}`, valeur: lec }] }, { depot: d2, porte, cle: null });
  assert.deepEqual([r.ecrites, r.secrets, r.motifs], [0, 1, { 'secret sans clé du serveur': 1 }]);
  assert.equal(d2.m.size, 0);
  // clé dérivée des secrets du serveur ; aucun secret = aucune clé
  assert.equal(cleCache({}), null);
  const faux1 = 'inventé', faux2 = `${faux1}-2`; // valeurs inventées, jamais écrites en clair à côté du nom du secret (SEC2)
  assert.ok(Buffer.isBuffer(cleCache({ MICROSOFT_CLIENT_SECRET: faux1 })) && cleCache({ MICROSOFT_CLIENT_SECRET: faux1 }).length === 32);
  assert.notDeepEqual(cleCache({ MICROSOFT_CLIENT_SECRET: faux1 }), cleCache({ MICROSOFT_CLIENT_SECRET: faux2 }));
});

test('A : texte plus long que MAX_TEXTE rangé chiffré et compressé ; envoyé compressé par le robot ; motifs des refus comptés', async () => {
  const depot = depotMemoire();
  const long = `${'Ligne de relevé inventée 12,34 // inventé\n'.repeat(Math.ceil((MAX_TEXTE + 5000) / 40))}`;
  assert.ok(long.length > MAX_TEXTE);
  const c = robotSur(depot);
  /** @type {any[]} */ const envois = [];
  const espion = creerCache({ appel: async (_q, corps) => { envois.push(corps); return JSON.parse(JSON.stringify(await repondreCacheRobot(corps, { depot, porte, cle: CLE }))); } });
  espion.noter('lecture', `pdf:${SHA_B}`, { v: 'v1', texte: long, relues: 0, nonLues: 0 });
  espion.noter('lecture', `pj:${SHA_C}`, { v: 'v1', textes: [{ texte: 'x', export: false }], complet: true, causes: [], autre: 1 }); // champ inconnu : refusé
  await espion.vider();
  assert.deepEqual([espion.compte.ecrits, espion.compte.chiffrees, espion.compte.refuses], [1, 1, 1]);
  assert.deepEqual(espion.compte.motifs, { 'schéma': 1 });
  assert.ok(envois.every((b) => Buffer.byteLength(JSON.stringify(b)) < 1.5e6), 'corps compressé, loin des 4,5 Mo');
  assert.ok(Buffer.byteLength(JSON.stringify(depot.m.get(`${PREFIXE}lecture:pdf:${SHA_B}`))) < long.length / 5, 'rangé compressé');
  await c.precharger('lecture', [`pdf:${SHA_B}`]);
  assert.equal(c.obtenir('lecture', `pdf:${SHA_B}`).texte, long);
  // un texte court sans secret reste rangé en clair (comme avant)
  const r = await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_A}`, valeur: { v: 'v1', texte: 'Total 12,34 // inventé', relues: 0, nonLues: 0 } }] }, { depot, porte, cle: CLE });
  assert.deepEqual([r.ecrites, r.chiffrees], [1, 0]);
  assert.equal(depot.m.get(`${PREFIXE}lecture:pdf:${SHA_A}`).texte, 'Total 12,34 // inventé');
  // un envoi compressé illisible ou trop gros une fois ouvert : refusé, sans planter
  const bombe = gzipSync(Buffer.alloc(20e6, 32)).toString('base64');
  const x = await repondreCacheRobot({ mode: 'ecrire', genre: 'lecture', entrees: [{ cle: `pdf:${SHA_C}`, gz: 'zz' }, { cle: `pdf:${SHA_C}`, gz: bombe }] }, { depot, porte, cle: CLE });
  assert.deepEqual([x.ok, x.ecrites, x.refusees], [true, 0, 2]);
});

test('A : chiffrer rend une chaîne base64 sans forme de secret ; dechiffrer(chiffrer(v)) = v', () => {
  for (let i = 0; i < 50; i++) {
    const v = { v: 'v1', texte: `${TEXTE_SECRET} ${i}`, relues: 0, nonLues: 0 };
    const s = chiffrer(v, CLE);
    assert.ok(typeof s === 'string' && /^[A-Za-z0-9+/=]+$/.test(s));
    assert.equal(secretsRestants(s).bloquants.length, 0);
    assert.deepEqual(dechiffrer(s, CLE), v);
  }
});

// ---------- A. robot : une pièce au texte secret n'est plus retéléchargée ni relue ----------
const AN = 2025;
const L = 'x'.repeat(50);
function monde() {
  return {
    fichiers: new Map([
      ['B1', { dossier: 'BienA', nom: '2025-03 - Fournisseur Alpha - Facture.pdf', modifie: '2025-03-05T10:00:00Z', contenu: TEXTE_SECRET }],
      ['B2', { dossier: 'BienB', nom: '2025-06 - Beta - Facture.pdf', modifie: '2025-06-05T10:00:00Z', contenu: 'Beta services total 120,00 EUR // inventé' }],
    ]),
    pjs: new Map([['M1|P1', `Facture Delta total 33,30 EUR // inventé ${SECRET}`]]),
  };
}
const attendues = [
  { id: 'L1#0', date: '2025-03-10', montant: -4595, libelle: 'PRLV FOURNISSEUR ALPHA', regle: 'r1' }, // inventé
  { id: 'L2#0', date: '2025-06-10', montant: -12000, libelle: 'CB BETA', regle: 'r2' }, // inventé
  { id: 'L3#0', date: '2025-04-10', montant: -3330, libelle: 'CB DELTA', regle: 'r3' }, // inventé
  { id: 'L4#0', date: '2025-05-10', montant: -999, libelle: 'CB GAMMA', regle: 'r3' }, // inventé
];
/** @param {any} w @param {any} depot @param {{ fouille?: (l: any, n: number) => any, coupes?: boolean }} [o] */
function appli(w, depot, { fouille, coupes = true } = {}) {
  const n = { piecebien: 0, mailspieces: 0, mailpj: 0, piecesrobot: 0, cacherobot: 0 };
  /** @type {Map<string, number>} */ const parLigne = new Map();
  /** @type {any[]} */ const etats = [];
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    const u = new URLSearchParams(q), op = String(u.get('op'));
    if (op in n) n[/** @type {keyof typeof n} */ (op)]++;
    if (op === 'cacherobot') return JSON.parse(JSON.stringify(await repondreCacheRobot(corps, { depot, porte, cle: CLE })));
    if (op === 'piecesbiens') return { ok: true, pieces: [...w.fichiers].map(([id, f]) => ({ id, dossier: f.dossier, nom: f.nom, modifie: f.modifie })), horsNom: [], dossiersEnErreur: 0, dossiersNonLus: 0 };
    if (op === 'piecebien') { const o = Buffer.from(w.fichiers.get(String(u.get('id')))?.contenu ?? '', 'utf8'); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    if (op === 'piecesrobot') return { ok: true, rangees: corps.fichiers.length, refusees: 0, non_relues: 0, textes_gardes: corps.fichiers.length };
    if (op === 'mailspieces') {
      const resultats = corps.lignes.map((/** @type {any} */ l) => {
        const k = (parLigne.get(l.id) || 0) + 1; parLigne.set(l.id, k);
        if (l.etat) etats.push(l.etat);
        const f = fouille ? fouille(l, k) : null;
        if (f) return { id: l.id, ...f };
        return l.id === 'L3#0' ? { id: l.id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: [{ m: 'M1', pj: 'P1', ext: 'pdf', ko: 10, genre: 'fichier' }] } : { id: l.id, mails: 0, avecMontant: 0, complet: true };
      });
      return { ok: true, resultats, ...(coupes ? { coupes: 'taille' } : {}) };
    }
    if (op === 'mailpj') { const o = Buffer.from(w.pjs.get(`${u.get('m')}|${u.get('pj')}`) ?? '', 'utf8'); return { ok: true, empreinte: sha256(o), parties: 1, contenu: o.toString('base64') }; }
    return { ok: false, erreur: `op inattendue ${op}` };
  };
  return { appel, n, etats };
}
function lecteurs() {
  const n = { pdf: 0, pj: 0 };
  return {
    n,
    pdf: (/** @type {Buffer} */ o) => { n.pdf++; return { texte: `${L} ${o.toString('utf8')}`, relues: 0, nonLues: 0 }; },
    pj: (/** @type {Buffer} */ o, /** @type {string} */ ext) => { n.pj++; return lirePieceJointe(o, ext, { pdf: (x) => ({ texte: `${L} ${x.toString('utf8')}`, complet: true }), image: (x) => x.toString('utf8') }); },
  };
}
const versions = { lecture: 'lec-1', fouille: 'req-1' };
const HORLOGE = () => Date.parse('2026-12-21T08:00:00Z');
async function passage(/** @type {any} */ w, /** @type {any} */ depot, { sansCache = false, fouille = /** @type {any} */ (undefined), coupes = true } = {}) {
  const a = appli(w, depot, { fouille, coupes }), lec = lecteurs(), journal = /** @type {string[]} */ ([]);
  const cache = creerCache({ appel: a.appel, sansCache });
  const r = await etapePieces({ an: AN, attendues, inter: { piecesBiens: {} }, appel: a.appel, cache, versions, lecteurs: lec, log: (l) => journal.push(l), horloge: HORLOGE });
  const resultat = JSON.stringify({ verdicts: r.jp?.verdicts, compte: r.jp?.compte, reliees: r.r?.reliees.map((x) => [x.ligne, x.dossier]), sansPiece: r.r?.sansPiece.map((x) => x.ligne), journal: journal.filter((l) => !l.startsWith('bilan ') && !l.startsWith('pièces lues rangées en base') && !l.startsWith('fouilles non rangées')) });
  return { resultat, appels: a.n, lectures: lec.n, journal, cache, etats: a.etats };
}

test('A : 2e passage, pièce des biens et pièce jointe au texte secret : 0 téléchargement, 0 relecture, même résultat que sans mémoire', async () => {
  const w = monde(), depot = depotMemoire();
  const p1 = await passage(w, depot);
  assert.ok(p1.cache.compte.chiffrees >= 2, `rangées chiffrées : ${JSON.stringify(p1.cache.compte)}`);
  const p2 = await passage(w, depot);
  assert.deepEqual([p2.appels.piecebien, p2.appels.mailspieces, p2.appels.mailpj], [0, 0, 0], JSON.stringify(p2.appels));
  assert.deepEqual(p2.lectures, { pdf: 0, pj: 0 });
  const sans = await passage(w, depotMemoire(), { sansCache: true });
  assert.equal(p2.resultat, sans.resultat);
  assert.equal(p1.resultat, sans.resultat);
  for (const v of depot.m.values()) assert.ok(!JSON.stringify(v).includes('abcd1234'), 'aucun secret en clair dans la base');
  for (const l of [...p1.journal, ...p2.journal]) assert.doesNotMatch(l, /abcd1234|\d+,\d\d|Alpha|Delta/i, l);
});

// ---------- B. fouille des mails : reprise après une coupure par le temps ----------
test('B : fouille coupée par le temps (serveur) : l’état est rendu, la reprise donne le même résultat qu’une fouille d’un seul tenant', async () => {
  const avant = globalThis.fetch;
  const mails = [
    { id: 'm1', internetMessageId: 'i1', subject: 'Commande', receivedDateTime: '2025-03-08T10:00:00Z', body: { content: 'merci' } },
    { id: 'm2', internetMessageId: 'i2', subject: 'Facture', receivedDateTime: '2025-03-09T10:00:00Z', body: { content: 'voir pièce jointe' } },
  ];
  let appels = 0;
  globalThis.fetch = async () => { appels++; return { ok: true, status: 200, json: async () => ({ value: mails }) }; };
  const lister = async (/** @type {string} */ _at, /** @type {string} */ id) => [{ id: `pj-${id}`, nom: 'f.pdf', taille_ko: 5, inline: false, image: false, fichier: true, genre: 'fichier' }];
  const ligne = { date: '2025-03-10', montant: -4595, libelle: 'CB FOURNISSEUR ALPHA' }; // inventé
  try {
    const entier = await fouillerMails('j', ligne, { fin: Date.now() + 60000, listerPJ: lister });
    assert.equal(entier.completSiLues, true);
    // temps déjà dépassé : rien de perdu, état vide rendu
    const r0 = await fouillerMails('j', ligne, { fin: Date.now() - 1, listerPJ: lister });
    assert.ok(r0.suite && r0.complet === false && !r0.causes, JSON.stringify(r0));
    // coupure après 2 recherches : l'état garde les recherches faites ; la reprise ne les refait pas
    let reste = 2;
    const fin2 = { valueOf: () => (reste-- > 0 ? Date.now() + 60000 : Date.now() - 1) };
    const r1 = await fouillerMails('j', ligne, { fin: /** @type {any} */ (fin2), listerPJ: lister });
    assert.ok(r1.suite && r1.suite.mots >= 1, JSON.stringify(r1));
    const avantReprise = appels;
    const r2 = await fouillerMails('j', ligne, { fin: Date.now() + 60000, listerPJ: lister, etat: JSON.parse(JSON.stringify(r1.suite)) });
    assert.deepEqual(r2, entier, 'même résultat qu’une fouille d’un seul tenant');
    const recherches = entier.aLire ? appels - avantReprise : 0;
    assert.ok(recherches < 7, `recherches refaites à la reprise : ${recherches}`);
    // état illisible (forme inconnue) : fouille reprise de zéro, jamais un résultat faux
    assert.deepEqual(await fouillerMails('j', ligne, { fin: Date.now() + 60000, listerPJ: lister, etat: { mots: 99, mails: 'x' } }), entier);
    // jamais « temps » ni « recherche coupée » pour une coupure par le temps
    assert.equal(JSON.stringify(r1).includes('temps'), false);
  } finally { globalThis.fetch = avant; }
});

test('B : le robot reprend une fouille coupée ; rangée ensuite ; 2e passage = 0 fouille ; résultat = passage sans mémoire', async () => {
  const w = monde(), depot = depotMemoire();
  // la ligne L4 est coupée deux fois avant d'aboutir
  const fouille = (/** @type {any} */ l, /** @type {number} */ k) => (l.id === 'L4#0' && k <= 2 ? { mails: 0, avecMontant: 0, complet: false, suite: { mots: k, coupee: false, mails: [], lus: [], aLire: [] } } : null);
  const p1 = await passage(w, depot, { fouille });
  assert.equal(p1.etats.length, 2, 'l’état rendu est renvoyé au serveur');
  assert.ok(p1.journal.some((l) => /^bilan fouille des mails : .*reprises 2/.test(l)), p1.journal.join('\n'));
  const p2 = await passage(w, depot);
  assert.equal(p2.appels.mailspieces, 0, 'toutes les fouilles rangées');
  const sans = await passage(w, depotMemoire(), { sansCache: true });
  assert.equal(p1.resultat, sans.resultat);
  assert.equal(p2.resultat, sans.resultat);
});

test('B : une fouille qui ne finit jamais (reprises épuisées) = cause « temps », passagère, non rangée ; causes de non-rangement au journal', async () => {
  const w = monde(), depot = depotMemoire();
  const fouille = (/** @type {any} */ l) => (l.id === 'L4#0' ? { mails: 0, avecMontant: 0, complet: false, suite: { mots: 0, coupee: false, mails: [], lus: [], aLire: [] } } : l.id === 'L3#0' ? { mails: 0, avecMontant: 0, complet: false, causes: { 'erreur Outlook (429)': 1 } } : null);
  const p = await passage(w, depot, { fouille });
  assert.ok(p.appels.mailspieces <= 4 + 8, `reprises bornées (${p.appels.mailspieces} appels)`);
  const ligne = p.journal.find((l) => l.startsWith('fouilles non rangées'));
  assert.ok(ligne && /temps 1/.test(ligne) && /erreur Outlook \(429\) 1/.test(ligne), String(ligne));
  const q = await passage(w, depot, { fouille });
  assert.equal(q.appels.mailspieces > 0, true, 'refaite au passage suivant');
});

test('B : « recherche coupée » (trop de réponses, fenêtre close) rangée seulement si le serveur distingue la coupure par le temps', async () => {
  assert.equal(fouilleRangeable({ complet: false, causes: { 'recherche coupée': 1 } }, '2025-03-20', '2026-01-01'), false);
  assert.equal(fouilleRangeable({ complet: false, causes: { 'recherche coupée': 1 } }, '2025-03-20', '2026-01-01', { coupeeStable: true }), true);
  assert.equal(fouilleRangeable({ complet: false, causes: { 'recherche coupée': 1, temps: 1 } }, '2025-03-20', '2026-01-01', { coupeeStable: true }), false);
  assert.equal(fouilleRangeable({ complet: false, causes: { 'recherche coupée': 1 } }, '2025-03-20', '2025-03-20', { coupeeStable: true }), false, 'fenêtre ouverte');
  const coupee = (/** @type {any} */ l) => (l.id === 'L4#0' ? { mails: 200, avecMontant: 0, complet: false, causes: { 'recherche coupée': 1 } } : null);
  const d1 = depotMemoire();
  await passage(monde(), d1, { fouille: coupee, coupes: false });
  assert.equal([...d1.m.keys()].filter((k) => k.startsWith(`${PREFIXE}fouille:`)).length, 1, 'serveur ancien : non rangée');
  const d2 = depotMemoire();
  await passage(monde(), d2, { fouille: coupee });
  assert.equal([...d2.m.keys()].filter((k) => k.startsWith(`${PREFIXE}fouille:`)).length, 2, 'serveur à jour : rangée');
});

test('B : le serveur dit « coupes: taille » et passe l’état de chaque ligne à la fouille', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8');
  assert.match(s, /coupes: 'taille'/);
  assert.match(s, /etat: l\.etat/);
});

test('B : page suivante en erreur = erreur Outlook (passagère), jamais « recherche coupée » (rangée)', async () => {
  const avant = globalThis.fetch;
  let n = 0;
  const m = { id: 'm1', internetMessageId: 'i1', subject: 'Commande', receivedDateTime: '2025-03-08T10:00:00Z', body: { content: 'merci' } };
  globalThis.fetch = async (/** @type {any} */ url) => (++n && !String(url).includes('/suite') ? { ok: true, status: 200, json: async () => ({ value: [m], '@odata.nextLink': 'https://x/suite' }) } : { ok: false, status: 500, json: async () => ({}) });
  try {
    await assert.rejects(() => fouillerMails('j', { date: '2025-03-10', montant: -4595, libelle: 'CB X' }, { fin: Date.now() + 60000, listerPJ: async () => [] }), /Outlook 500/); // inventé
  } finally { globalThis.fetch = avant; }
});
