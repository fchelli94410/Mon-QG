// Point 1 de docs/LISTE-100.md (COL2), 07/12/2026 : les 4 pannes vues dans les journaux du robot pieces.yml de la nuit du 07/12.
// 1. FCI, Chelsy, perso jamais lus (« SOCIETES.find is not a function ») ; 2. longs scans en quarantaine pour toujours (voie
// lente sur la machine GitHub) ; 3. IA refusée sans raison notée ; 4. papiers de locataire comptés « sans fiche » (100 % impossible).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../api/_pieces.js';
import * as T from '../api/_pieces_taux.js';
import { ligneJournal, passerLent } from '../robots/pieces-lent.mjs';
import { readFileSync } from 'node:fs';

const MOD = '2026-11-02T00:00:00Z';
const F = (id, nom = `${id}.pdf`, o = {}) => ({ id, nom, dossier: '01 - Immobilier/11.LMNP/115-Arles - André Benoît/1 - Achat, prêt et gros travaux', modifie: MOD, taille: 3e6, bien: 'arles', ...o });

test('point 1 : FCI, Chelsy et perso se listent (SOCIETES est un objet : plus de « SOCIETES.find is not a function »)', async () => {
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' }));
  try {
    for (const d of ['fci', 'chelsy', 'perso']) assert.ok(Array.isArray(await P.SOURCES[d]('jeton', 2026)), d);
    await assert.rejects(P.fichiersGestion('jeton', 'inconnue', 2026), /société inconnue/);
  } finally { globalThis.fetch = avant; }
});

test('point 1 : IA des pièces : Gemini refusé = mis en pause 60 s, Claude prend le relais ; les deux refusés = raison gardée', async () => {
  let t = 0, appelsGemini = 0;
  const gemini = async (_x, _n, diag) => { appelsGemini++; diag.push('gemini-3.8-flash 429'); return null; };
  const claudeKo = async (_x, { diag }) => { diag.push('claude 401'); return null; };
  const ia = P.iaPieces({ gemini, claude: claudeKo, horloge: () => t });
  assert.deepEqual(await ia('x'), { raison: 'gemini-3.8-flash 429, claude 401' });
  t = 30e3;
  assert.deepEqual(await ia('x'), { raison: 'gemini en pause, claude 401' }, 'Gemini pas rappelé pendant 60 s');
  t = 61e3;
  await ia('x');
  assert.equal(appelsGemini, 2, 'Gemini rappelé après la pause');
  const ok = P.iaPieces({ gemini: async () => null, claude: async () => ({ out: { type_doc: 'acte' }, model: 'c' }) });
  assert.deepEqual((await ok('x')).out, { type_doc: 'acte' });
});

test('point 1 : la fiche garde la raison du refus de l’IA (« ia indisponible (…) »), toujours relue au passage suivant', async () => {
  const f = F('R');
  const fiche = await P.lireUneFiche(f, { lire: async () => ({ texte: 'Offre de prêt Crédit Agricole, montant 121 245 euros, Arles.' }), ia: async () => ({ raison: 'gemini-3.8-flash 429, claude 529' }) });
  assert.equal(fiche.erreur, 'ia indisponible (gemini-3.8-flash 429, claude 529)');
  assert.equal(P.aRelire({ ...fiche, lu_le: new Date(Date.now() - 2 * 60e3).toISOString() }, f), true);
  const sansRaison = await P.lireUneFiche(f, { lire: async () => ({ texte: 'Offre de prêt Crédit Agricole, montant 121 245 euros.' }), ia: async () => null });
  assert.equal(sansRaison.erreur, 'ia indisponible');
});

test('point 1 : voie lente : quarantaines « trop long » ou « trop gros », lectures coupées et échecs de la voie lente ; jamais le reste', () => {
  const f = F('L'), vieux = new Date(Date.now() - 11 * 60e3).toISOString(), recent = new Date().toISOString();
  const fiche = (erreur, o = {}) => ({ id: 'L', modifie: MOD, erreur, lu_le: vieux, ...o });
  for (const e of ['quarantaine : trop long à lire', 'quarantaine : trop gros (17 Mo)', 'trop long 1', 'illisible : Trop gros pour la lecture (plus de 15 Mo).', 'lecture : OneDrive a répondu 500', 'ia indisponible (lecture lente : claude 429)', 'en cours 1']) assert.equal(P.aLireLentement(fiche(e), f), true, e);
  assert.equal(P.aLireLentement(fiche('en cours 1', { lu_le: recent }), f), false, 'lecture peut-être encore en cours');
  for (const e of [null, 'ia indisponible', 'illisible : texte vide', 'illisible : texte vide, lu par le robot GitHub', 'quarantaine : fichier de locataire : jamais envoyé à une IA (SEC2)']) assert.equal(P.aLireLentement(fiche(e), f), false, String(e));
  assert.equal(P.aLireLentement(fiche('quarantaine : trop long à lire', { source: 'franck' }), f), false, 'classement de Franck jamais relu');
  assert.equal(P.aLireLentement(fiche('quarantaine : trop long à lire', { modifie: '2026-12-01T00:00:00Z' }), f), false, 'fichier changé : au robot des fiches');
  assert.equal(P.aLireLentement(fiche('quarantaine : trop gros (90 Mo)'), F('L', 'L.pdf', { taille: 90e6 })), false, 'au-delà de 80 Mo');
  assert.equal(P.aLireLentement(fiche('quarantaine : trop long à lire'), F('L', 'L.xlsx')), false);
  assert.equal(P.aRelire(fiche('ia indisponible (lecture lente : claude 429)'), f), false, 'laissé à la voie lente, jamais renvoyé aux 20 s');
});

// dépôt mémoire avec la liste des fichiers suivis en cache (comme qg_etat « pieces-liste:… »)
function depotAvec(fichiers, fiches) {
  const d = /** @type {any} */ (P.depotMemoire(fiches));
  d.listeLire = async () => ({ fichiers, docs: { arles: [{ id: 'acte', nom: 'Acte de vente', freq: 'unique' }] }, biens: [{ id: 'arles', nom: 'Arles' }] });
  d.listeEcrire = async () => {};
  return d;
}
const LOC = F('LOC', '2019 - ARL Bail meuble Condrache.pdf', { dossier: '01 - Immobilier/11.LMNP/115-Arles - André Benoît/2 - Locataires' });
const enQuarantaine = (f) => ({ id: f.id, nom: f.nom, dossier: f.dossier, modifie: MOD, erreur: 'quarantaine : trop long à lire', lu_le: '2026-12-07T02:40:00Z' });

test('point 1 : pile lente sans papier de locataire ; lien refusé hors de la pile ; lien OneDrive de courte durée rendu', async () => {
  const A = F('A', '2019-02-05 - ARL Acte de vente Coutant-Chelli.pdf'), B = F('B');
  const depot = depotAvec([A, B, LOC], [enQuarantaine(A), { id: 'B', modifie: MOD, erreur: null }, enQuarantaine(LOC)]);
  const l = await P.listeLente('jeton', { domaine: 'lmnp', an: 2026, depot });
  assert.equal(l.total, 1);
  assert.deepEqual(l.fichiers, [{ id: 'A', ext: 'pdf', taille: 3e6 }], 'ni le nom, ni le papier de locataire');
  const vus = [];
  const fetch = async (u) => { vus.push(u); return { ok: true, status: 200, json: async () => ({ size: 3e6, '@microsoft.graph.downloadUrl': 'https://lien-court' }) }; };
  assert.deepEqual(await P.lienLent('jeton', { domaine: 'lmnp', an: 2026, id: 'A', depot, fetch }), { id: 'A', url: 'https://lien-court', taille: 3e6 });
  assert.deepEqual(await P.lienLent('jeton', { domaine: 'lmnp', an: 2026, id: 'LOC', depot, fetch }), { erreur: 'fichier hors de la pile lente' });
  assert.deepEqual(await P.lienLent('jeton', { domaine: 'lmnp', an: 2026, id: 'B', depot, fetch }), { erreur: 'fichier hors de la pile lente' });
  assert.equal(vus.length, 1, 'OneDrive interrogé pour le seul fichier de la pile');
});

test('point 1 : fiche faite depuis le texte rendu par le robot GitHub (empreinte notée) ; IA refusée = reste à la voie lente ; texte vide = illisible à part', async () => {
  const A = F('A', '2019-02-05 - ARL Acte de vente Coutant-Chelli.pdf');
  const depot = depotAvec([A, LOC], [enQuarantaine(A), enQuarantaine(LOC)]);
  const sha = 'a'.repeat(64), texte = 'ACTE DE VENTE. Par devant Maître Dupont, notaire à Arles. Prix : 120 000,00 EUR.';
  const refus = await P.ficheLente('jeton', { domaine: 'lmnp', an: 2026, id: 'A', texte, sha256: sha, taille: 3e6, depot, ia: async () => ({ raison: 'claude 429' }) });
  assert.equal(refus.ok, false);
  assert.equal(depot.lignes.get('A').erreur, 'ia indisponible (lecture lente : claude 429)');
  assert.equal(P.aLireLentement(depot.lignes.get('A'), A), true, 'reprise par la voie lente la fois suivante');
  let consigne = '';
  const r = await P.ficheLente('jeton', { domaine: 'lmnp', an: 2026, id: 'A', texte, sha256: sha, taille: 3e6, depot, ia: async (c) => { consigne = c; return { out: { type_doc: 'acte', periode: null, montant: '120 000,00', fournisseur: 'Maître Dupont', bien: 'arles', confiance: 0.95 } }; } });
  assert.equal(r.ok, true);
  assert.match(consigne, /Prix : 120 000,00 EUR/, 'la consigne de l’IA contient le texte lu sur la machine GitHub');
  const x = depot.lignes.get('A');
  assert.equal(x.erreur, null);
  assert.equal(x.type_doc, 'acte');
  assert.equal(x.source, 'contenu');
  assert.equal(r.empreintes, 1, 'empreinte SHA-256 du fichier entier notée au registre');
  const B = F('B', 'scan.pdf');
  const d2 = depotAvec([B], [enQuarantaine(B)]);
  const vide = await P.ficheLente('jeton', { domaine: 'lmnp', an: 2026, id: 'B', texte: '  \n ', lu_par: 'OCR des premières pages', depot: d2, ia: async () => { throw new Error('IA appelée pour un texte vide'); } });
  assert.equal(vide.erreur, 'illisible : texte vide, lu par le robot GitHub (OCR des premières pages)');
  assert.equal(P.aLireLentement(d2.lignes.get('B'), B), false, 'jamais relu en boucle');
  assert.deepEqual(await P.ficheLente('jeton', { domaine: 'lmnp', an: 2026, id: 'LOC', texte, depot, ia: async () => { throw new Error('papier de locataire envoyé à une IA'); } }), { erreur: 'fichier hors de la pile lente' });
});

test('point 1 : robot de la voie lente : compteurs seulement dans le journal, pause sur refus de l’IA, arrêt après 2 refus de suite (08/12 : moins de minutes payées)', async () => {
  const journal = [], pauses = [];
  const fichiers = Array.from({ length: 9 }, (_, i) => ({ id: 'f' + i, ext: 'pdf', taille: 1000 }));
  const reponses = ['ok', 'illisible', ...Array(7).fill('refus')];
  let n = 0;
  const appel = async (op, params, corps) => {
    assert.equal(params.an, '2026');
    if (op === 'pieces-lent-liste') return { total: 9, fichiers };
    if (op === 'pieces-lent-url') return { id: params.id, url: 'https://lien-court/' + params.id };
    assert.match(corps.sha256, /^[0-9a-f]{64}$/);
    const r = reponses[n++];
    return r === 'ok' ? { ok: true } : r === 'illisible' ? { ok: false, erreur: 'illisible : texte vide, lu par le robot GitHub' } : { ok: false, erreur: 'ia indisponible (lecture lente : claude 429)' };
  };
  const c = await passerLent('lmnp', { an: '2026', appel, telecharger: async () => Buffer.from('%PDF-1.4 secret du client'), lireTexte: async () => ({ texte: 'texte', lu_par: 'texte du PDF' }), dormir: async (ms) => { pauses.push(ms); }, ecrireJournal: (l) => journal.push(l) });
  assert.equal(c.fiches, 1);
  assert.equal(c.illisibles, 1);
  assert.equal(c.refusIA, 2, 'arrêt après 2 pièces refusées de suite');
  assert.equal(c.reprisesIA, 4, 'chaque pièce refusée reprise 2 fois');
  assert.equal(c.arretIA, true, 'signale l’arrêt : les autres outils ne sont pas tentés');
  assert.deepEqual(c.raisonsIA, { 'claude 429': 2 });
  assert.deepEqual(pauses, [75000, 150000, 30000, 75000, 150000]);
  assert.ok(journal.every((l) => !/secret|Coutant|\.pdf/.test(l)), 'jamais un nom ni un contenu dans le journal');
});

test('point 1 : papier de locataire compté à part (« protégé ») : le 100 % redevient possible ; jamais retiré s’il a une fiche', () => {
  const A = F('A');
  const r = T.tauxFiches([A, LOC], new Map([['A', { id: 'A', erreur: null }], ['LOC', enQuarantaine(LOC)]]));
  assert.equal(r.taux, 100);
  assert.equal(r.proteges, 1);
  assert.equal(r.sans_fiche, 0);
  assert.equal(r.proteges_liste[0].raison, 'papier de locataire : jamais lu par une IA (SEC2)');
  assert.equal(T.alerteTaux(r), null);
  const jamais = T.tauxFiches([A, LOC], new Map([['A', { id: 'A', erreur: null }]]));
  assert.equal(jamais.taux, 100, 'papier de locataire jamais lu : protégé aussi');
  const tousProteges = T.tauxFiches([LOC], new Map());
  assert.equal(tousProteges.taux, null, 'aucun fichier comptable : mesure impossible, jamais un faux 100 %');
  const autre = T.tauxFiches([A, F('Q')], new Map([['A', { id: 'A', erreur: null }], ['Q', { id: 'Q', erreur: 'quarantaine : trop long à lire' }]]));
  assert.equal(autre.taux, 50, 'une quarantaine qui n’est pas un papier de locataire reste « sans fiche »');
});

test('point 1 (08/12) : sans lien dans l’élément OneDrive, lien pris dans la redirection de /content ; aucune redirection = raison dite', async () => {
  const A = F('A', 'acte.pdf');
  const depot = depotAvec([A], [enQuarantaine(A)]);
  const appels = [];
  const fetch = async (u, o) => { appels.push([u.endsWith('/content'), o && o.redirect]); return u.endsWith('/content') ? { status: 302, headers: { get: (k) => (k === 'location' ? 'https://lien-redirige' : null) } } : { ok: true, status: 200, json: async () => ({ size: 1000 }) }; };
  assert.deepEqual(await P.lienLent('jeton', { domaine: 'lmnp', an: 2026, id: 'A', depot, fetch }), { id: 'A', url: 'https://lien-redirige', taille: 1000 });
  assert.deepEqual(appels, [[false, undefined], [true, 'manual']], 'redirection non suivie : le jeton OneDrive ne part jamais vers le lien');
  const sans = async (u) => (u.endsWith('/content') ? { status: 200, headers: { get: () => null } } : { ok: true, status: 200, json: async () => ({ size: 1000 }) });
  assert.deepEqual(await P.lienLent('jeton', { domaine: 'lmnp', an: 2026, id: 'A', depot, fetch: sans }), { erreur: 'pas de lien de téléchargement (OneDrive 200)' });
});

test('point 1 (08/12) : robot de la voie lente : chaque erreur comptée par sa raison, sans nom ni identifiant', async () => {
  const fichiers = [{ id: '01FRNT2NOKTXWLGLVDWNC23D2ZBAAPAEQD', ext: 'pdf' }, { id: 'b', ext: 'pdf' }, { id: 'c', ext: 'pdf' }];
  const appel = async (op, params) => {
    if (op === 'pieces-lent-liste') return { total: 3, fichiers };
    if (op === 'pieces-lent-url') return params.id === 'c' ? { error: 'serveur', message: 'boom 01FRNT2NOKTXWLGLVDWNC23D2ZBAAPAEQD' } : { erreur: 'OneDrive a répondu 400' };
    return {};
  };
  const c = await passerLent('fci', { appel, telecharger: async () => Buffer.from(''), dormir: async () => {}, ecrireJournal: () => {} });
  assert.equal(c.erreurs, 3);
  assert.deepEqual(c.raisonsErreurs, { 'lien : OneDrive a répondu 400': 2, 'lien : boom 01FRNT2NOKTXWLGLVDWNC23D2ZBAAPAEQD': 1 }, 'texte entier en mémoire');
  assert.match(ligneJournal(c), /"raisonsErreurs":\{"lien : OneDrive a répondu 400":2,"lien : cause non affichée ici":1\}/, 'au journal : une phrase fixe');
});

test('08/12 : ancienne fiche « illisible : texte vide » relue une fois, la nouvelle jamais', async () => {
  const { aRelire } = await import('../api/_pieces.js');
  const f = { id: 'B', nom: 'b.pdf', modifie: '2026-01-01T00:00:00Z' };
  assert.equal(aRelire({ id: 'B', modifie: f.modifie, erreur: 'illisible : texte vide', lu_le: '2026-12-08T01:00:00Z', source: 'contenu' }, f), true);
  const nouvelle = { id: 'B', modifie: f.modifie, erreur: 'illisible : texte vide (lecture lente : autre lecteur, robot GitHub)', lu_le: '2026-12-08T01:00:00Z', source: 'contenu' };
  assert.equal(aRelire(nouvelle, f), false);
  const { aLireLentement } = await import('../api/_pieces.js');
  assert.equal(aLireLentement(nouvelle, { ...f, taille: 1000 }), true); // idée de Franck : un autre lecteur essaie
  assert.equal(aLireLentement({ ...nouvelle, erreur: 'illisible : texte vide, lu par le robot GitHub' }, { ...f, taille: 1000 }), false);
  assert.equal(aRelire({ id: 'B', modifie: f.modifie, erreur: 'illisible : texte vide, lu par le robot GitHub', lu_le: '2026-12-08T01:00:00Z', source: 'contenu' }, f), false);
});

test('08/12 puis D399 (17/12) : pieces.yml attend 2 min après un lot refusé par l’IA, s’arrête sans rouge après 3 lots de suite ou 40 refus', () => {
  const y = readFileSync(new URL('../.github/workflows/pieces.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(y, /sleep 60/, 'plus de pause de 60 s à chaque refus');
  assert.match(y, /\[ "\$MAUVAIS" -ge 3 \] \|\| \[ "\$IA_TOT" -ge 40 \]/);
  assert.match(y, /\[ "\$MAUVAIS" -gt 0 \] && \{[^}]*sleep 120; continue; \}/, 'un lot refusé ne compte pas comme « passage sans fiche » (pas de rouge)');
  assert.match(y, /STOP_IA=1; break/);
  assert.match(y, /::warning::/);
  const lent = readFileSync(new URL('../robots/pieces-lent.mjs', import.meta.url), 'utf8');
  assert.match(lent, /if \(c\.arretIA\) \{ arretIA = true; break tous; \}/, 'voie lente : arrêt de tous les outils');
  assert.doesNotMatch(lent, /c\.erreurs \|\| c\.refusIA/, 'un refus de l’IA ne met plus le robot en rouge');
});

// ——— 22/12/2026, lot reprise-2 : la voie lente n'abandonne plus au premier raté
const VOIE = (/** @type {any} */ o) => ({ dormir: async () => {}, ecrireJournal: () => {}, telecharger: async () => Buffer.from('x'), lireTexte: async () => ({ texte: 'texte', lu_par: 'OCR' }), ...o });
const REFUS = { ok: false, erreur: 'ia indisponible (lecture lente : x 503)' };

test('voie lente : pièce refusée par l’IA puis acceptée = même texte renvoyé, ni téléchargement ni OCR refaits', async () => {
  let n = 0, lus = 0, telecharges = 0; const envois = /** @type {any[]} */ ([]);
  const c = await passerLent('fci', VOIE({ telecharger: async () => { telecharges++; return Buffer.from('x'); }, lireTexte: async () => { lus++; return { texte: 't', lu_par: 'OCR' }; },
    appel: async (/** @type {string} */ op, /** @type {any} */ _p, /** @type {any} */ corps) => { if (op === 'pieces-lent-liste') return { total: 1, fichiers: [{ id: 'a', ext: 'pdf' }] }; if (op === 'pieces-lent-url') return { url: 'u' }; envois.push(corps); return ++n < 3 ? REFUS : { ok: true }; } }));
  assert.deepEqual([c.fiches, c.refusIA, c.reprisesIA, c.erreurs, lus, telecharges, envois.length], [1, 0, 2, 0, 1, 1, 3]);
  assert.deepEqual(envois[2], envois[0]);
});

test('voie lente : temps presque écoulé = pas de pause ni de nouvel essai', async () => {
  let t = 0, liens = 0; const pauses = /** @type {number[]} */ ([]);
  const appel = async (/** @type {string} */ op) => { if (op === 'pieces-lent-liste') return { total: 2, fichiers: [{ id: 'a' }, { id: 'b' }] }; if (op === 'pieces-lent-url') { liens++; return { url: 'u' }; } return REFUS; };
  const c = await passerLent('fci', VOIE({ appel, finA: 100e3, maintenant: () => t, dormir: async (/** @type {number} */ ms) => { pauses.push(ms); t += ms; } }));
  assert.deepEqual(pauses, [75000, 30000], '2 min 30 de pause dépasseraient la fin');
  assert.deepEqual([c.reprisesIA, liens], [1, 1], 'pièce suivante laissée au prochain passage');
  t = 0; liens = 0;
  const lent = await passerLent('fci', VOIE({ appel, finA: 100e3, maintenant: () => t, telecharger: async () => { t += 300e3; throw Object.assign(new Error('x'), { name: 'TimeoutError' }); } }));
  assert.deepEqual([liens, lent.erreurs, lent.raisonsErreurs], [1, 1, { 'robot : délai dépassé': 1 }]);
});

test('voie lente : téléchargement coupé = nouveau lien puis lue ; 3 ratés = erreur comptée une fois', async () => {
  const urls = /** @type {string[]} */ ([]); let l = 0;
  const appel = async (/** @type {string} */ op) => { if (op === 'pieces-lent-liste') return { total: 1, fichiers: [{ id: 'a' }] }; if (op === 'pieces-lent-url') return { url: 'lien' + ++l }; return { ok: true }; };
  const c = await passerLent('fci', VOIE({ appel, telecharger: async (/** @type {string} */ u) => { urls.push(u); if (urls.length === 1) throw Object.assign(new Error('x'), { code: 'ECONNRESET' }); return Buffer.from('x'); } }));
  assert.deepEqual([urls, c.fiches, c.erreurs], [['lien1', 'lien2'], 1, 0]);
  const rate = await passerLent('fci', VOIE({ appel, telecharger: async () => { throw Object.assign(new Error('x'), { code: 'ECONNRESET' }); } }));
  assert.deepEqual([rate.fiches, rate.erreurs, rate.raisonsErreurs], [0, 1, { 'robot : ECONNRESET': 1 }]);
});
