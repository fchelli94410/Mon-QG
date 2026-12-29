// Lot journaux-filtre-2 (22/12/2026) : 167 journaux publics de GitHub montraient des noms de fichiers, des montants et des mails.
// Chaque étape de ces robots est jouée pour de vrai avec un faux Mon QG qui met un mot témoin dans tous les textes, les noms de clés
// et les types inattendus : le mot ne sort ni au journal, ni en erreur, ni dans les sorties de l'étape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { jouer, yml } from './aide-robots.js';
import { ligneJournal } from '../robots/pieces-lent.mjs';
import { journalT6, mesurerT6 } from '../robots/t6.mjs';

const RACINE = new URL('../', import.meta.url).pathname, T = 'TEMOINPRIVE';
const FAITS = ['bilan-nuit', 'chiffres-prets', 'controles-nuit', 'maintenance', 'memoire', 'pieces', 'surveillance', 'tri-claude', 'tri-mails'];
// Les autres fichiers de .github/workflows, chacun avec la raison : un robot nouveau est refusé tant qu'il n'est pas classé ici ou dans FAITS.
const AUTRES = /** @type {Record<string, string>} */ ({
  'chiffrer-donnees-test': 'n’écrit que des fichiers chiffrés', recette: 'tests, sans réponse de Mon QG', 'essais-branche': 'tous les essais sans clé, sans réponse de Mon QG', 'inventaire-branche': 'essai de l’inventaire, noms de fichiers du dépôt, sans réponse de Mon QG', 'valeurs-branche': 'essai 52b : fichier, ligne et genre, sans réponse de Mon QG', tests: 'tests, sans réponse de Mon QG', 'taux-bce': 'taux publics de la BCE',
  'robot-ohm': 'sortie du robot dans un fichier chiffré (D104)', 'robots-sites': 'sortie du robot dans un fichier chiffré (D104)', 'lmnp-pointage': 'sortie du robot dans un fichier chiffré (D104)',
  'compta-noter': 'nombres et codes d’une liste fermée (tests/noter-attente.test.js)', 'compta-acces': 'mots d’une liste fermée (tests/ms-lecture.test.js)', 'compta-archive': 'nombres et codes d’une liste fermée (tests/archive-pieces.test.js, 74a-14)', 'compta-classement': 'compteurs, pas encore passé par public.sh', 'compta-garde': 'compteurs, pas encore passé par public.sh', 'compta-intermediaires': 'compteurs, pas encore passé par public.sh', 'compta-journal': 'compteurs, pas encore passé par public.sh',
  ecran: 'pas encore passé par public.sh', sauvegarde: 'tenu par le fil sécurité, pas encore passé par public.sh'
});
/** @param {string} filtre @param {any} entree */
const publier = (filtre, entree) => {
  const r = spawnSync('bash', ['scripts/public.sh', filtre], { cwd: RACINE, encoding: 'utf8', input: typeof entree === 'string' ? entree : JSON.stringify(entree) });
  assert.deepEqual([r.status, r.stderr], [0, '']); return r.stdout.trimEnd();
};
const raison = (/** @type {any} */ m) => publier('.m | raison', { m });

test('raison : phrase fixe, ordre fixe, jamais le texte autour', () => {
  assert.equal(raison(`duplicate key value (cle)=(${T})`), 'cause non affichée ici');
  assert.equal(raison(`${T} cannot execute UPDATE in a read-only transaction`), "la base refuse d'écrire");
  for (const c of ['25006', '53100']) assert.equal(raison(c), "la base refuse d'écrire");
  assert.equal(raison(`Vercel 402 ${T}`), 'quota dépassé'); assert.equal(raison(`${T} : trop lent (coupé à 45 s)`), 'trop lent'); assert.equal(raison(`${T} 503`), 'service indisponible');
  assert.equal(raison(`OneDrive indisponible ${T}`), 'service indisponible');
  assert.equal(raison('indisponible, timeout, quota, read-only'), "la base refuse d'écrire", 'plusieurs mots : le premier de la liste');
  assert.equal(raison('indisponible, timeout, quota'), 'quota dépassé'); assert.equal(raison('indisponible, timeout'), 'trop lent');
  for (const vide of [null, '', []]) assert.equal(raison(vide), '');
  for (const autre of [{ [T]: T }, [T], 12, true]) assert.equal(raison(autre), 'cause non affichée ici');
});

test('raison appliquée deux fois (lire-qg.sh, puis le robot) : même phrase, code HTTP redit ; une coupure n’est pas « trop lent »', () => {
  const m = (/** @type {string} */ x) => `réponse de Mon QG refusée ou illisible (HTTP ${x}`;
  for (const p of ["la base refuse d'écrire", 'quota dépassé', 'trop lent', 'service indisponible', 'cause non affichée ici']) { assert.equal(raison(p), p); assert.equal(raison(`${m('500')}) : ${p}`), `HTTP 500 : ${p}`); }
  assert.equal(raison(`${m('0')}, coupé)`), 'HTTP 0 : cause non affichée ici'); assert.equal(raison(`${m('503')}, coupé)`), 'HTTP 503 : service indisponible');
  assert.equal(raison('jeton GitHub refusé ou illisible (HTTP 401)'), 'HTTP 401 : cause non affichée ici'); assert.equal(raison(`${T} ${m('500')})`), 'cause non affichée ici', 'ailleurs qu’en tête : pas redit');
});

test('sur : nombre, oui/non, vide et date seulement ; une date suivie d’un texte est cachée', () => {
  const sur = (/** @type {any} */ v) => JSON.parse(publier('{v: (.v | sur)}', { v })).v;
  for (const v of [0, 12.5, true, false, null, '2026', '2026-12', '2026-12-22', '2026-12-22T21:07:00.123Z']) assert.equal(sur(v), v);
  for (const v of [T, `2026-12-22 ${T}`, `2026-12-22\n${T}`, '2026-12-22\n', '7512', '']) assert.equal(sur(v), 'texte privé', JSON.stringify(v));
  assert.equal(sur([T, T]), 2); assert.equal(sur({ [T]: 1 }), 1);
});

test('compteurs et place : clés nommées seulement ; l’espace libre des disques reste lisible, sans leur nom', () => {
  assert.equal(publier('.c | compteurs(["a", "b", "z"])', { c: { a: 1, b: T, [T]: 3 } }), '{"a":1,"b":"texte privé"}');
  const place = { ok: true, mo: 614, limite_mo: 500, alerte: true, lecture_seule: false, erreur: T, disque: [{ point: '/' + T, libre_mo: 100, total_mo: 900 }], [T]: T };
  assert.deepEqual(JSON.parse(publier('.p | place', { p: place })), { ok: true, mo: 614, limite_mo: 500, alerte: true, lecture_seule: false, disques: [{ libre_mo: 100, total_mo: 900 }], erreur: 'cause non affichée ici' });
});

test('porte d’affichage : réponse illisible, vide, de type inattendu ou public.jq absent = « réponse illisible », code 0, rien sur l’erreur', () => {
  for (const e of [`<html>${T}</html>`, '', ' \n', `"${T}"`, [T], '{"ok":']) assert.equal(publier('{ok: (.ok | sur)}', e), 'réponse illisible', JSON.stringify(e));
  assert.equal(publier('.x[]', { x: T }), 'réponse illisible');
});

test('noms d’étapes : liste fermée ; tous les noms écrits dans la partie 1 du contrôle y sont, sauf les sociétés', () => {
  const g = readFileSync(RACINE + 'api/_garde.js', 'utf8');
  for (const v of ['jour', 'programme', 'projets', 'idees', 'metriques']) assert.ok(g.includes(`'${v}'`));
  for (const n of ['schéma de la base', 'base commune', 'calculs perso']) assert.ok(g.includes(`essai('${n}'`), n);
  const noms = ['écran jour', 'écran metriques', 'schéma de la base', 'OneDrive', 'base commune', 'calculs perso', 'partie 1', `calculs ${T}`, `écran jour ${T}`, `écran jour\n${T}`, null];
  const l = publier('controles, lentes', { controles: [...noms.map((nom) => ({ nom, ok: true, ms: 21000, erreur: T })), T] }).split('\n');
  assert.equal(l[0], 'écran jour : ok (21000 ms)'); assert.equal(l[6], 'partie 1 : ok (21000 ms)'); assert.equal(l[7], 'étape 8 : ok (21000 ms)'); assert.equal(l[11], 'étape 12 : illisible');
  assert.equal(l[12], '::warning::écran jour : lent (21 s)'); assert.equal(publier('controles, lentes', { controles: [{ nom: 'OneDrive', ok: true, ms: 46000 }] }), 'OneDrive : RATÉ trop lent (46000 ms)'); assert.doesNotMatch(l.join(), new RegExp(T));
});

/** Toutes les étapes qui appellent Mon QG, lues dans les fichiers : une étape nouvelle est essayée d'office. @param {string} f */
const etapes = (f) => yml(f).split(/\n {6}(?=- name: )/).slice(1).filter((b) => /run: \|/.test(b) && /lire-qg\.sh|\$JWT|public\.sh/.test(b)).map((b) => b.slice(8, b.indexOf('\n')));
/** Réponse où tout texte est le témoin, avec les champs que les robots lisent. @param {any} ok @param {(v: any) => any} [change] */
const reponse = (ok, change = (v) => v) => JSON.stringify(Object.fromEntries(Object.entries({
  ok, erreur: T, message: T, erreurs: [T, T], rates: [T], lents: [T], problemes: [T], mois: '2026-12', an: 2026, jour: T, date: T, deja: T, population: T, societe: T, societes: ['fci', `${T} x`],
  controles: [{ nom: T, ok: false, ms: T, erreur: T }], suivi: { [T]: T, questions: T }, rib: [T], seances: [T], retirees: [T], boites: [{ boite: T, ok: true, mails: T, ranges: [T], erreurs: [T], message: T }],
  ranges: [{ debit: T, dossier: T, nom: T }], pistes: [{ debit: T, pourquoi: T, mails: [T] }], cherches: 0, reportes: 0, reste: T, robots: { ok: false, detail: T, [T]: 1 }, scans: { erreur: T, lots: T, [T]: 1 }, notion: T, documents: T,
  fermees: [T], cochees: [T], taches: [T], questions: [T], manque: [T], adresses: { erreur: T }, immediates: T, groupee: T, relances: T, tirage: T, 'ratés': ['T1', T], place: { ok: false, erreur: T, disque: [{ point: T, libre_mo: 1, total_mo: 2 }] },
  raison: T, T6: T, valeur: T, garde: T, refus: T, compteur: { n: 3, derniere: '2026-12-20', derniereCause: T }, bloquantes: [T], mineures: [T], notification: { ok: false, erreurs: [T] }, detail: T, ecarts: [T], drapeau: { le: T }, fini: true, resume: T, tache: T, [T]: T,
  texte: T, taux: T, lisibles: T, avec_fiche: [T], illisibles_liste: [{ nom: T, raison: `illisible : ${T}` }], raisons: [T, `1 pièce(s) altérée(s) ${T}`], alterations: [{ nom: T }], retires: [{ id: T, nom: T }], refuses: [{ id: T, raison: `erreur : ${T}` }, T], dossier: T, fichiers: [T], manques: [T], suivis: T, alertes: T, aJour: T, restants: T, aReprendre: T, fin: T
}).map(([k, v]) => [k, change(v)])));

/** Le fichier de l'action officielle de Claude, lu par l'étape de dépôt de tri-claude. @param {any} v */
const fichierAction = (v) => { const f = join(mkdtempSync(join(tmpdir(), 'act-')), 'x.json'); writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };
const ACTION = fichierAction([{ type: 'result', structured_output: { resultats: [{ id: T }] } }]);

test('chaque étape de ces robots, jouée avec un mot témoin partout : il ne sort nulle part, et le robot reste rouge ou vert comme il faut', () => {
  const cas = /** @type {[string, [number, number, string][]][]} */ ([
    ['ok', [[200, 0, reponse(true)]]], ['ok: false', [[200, 0, reponse(false)]]], ['ok illisible', [[200, 0, reponse(T)]]],
    ['ok sans rien d’autre', [[200, 0, `{"ok":true,"message":"${T}"}`]]], ['types inattendus', [[200, 0, reponse(false, (v) => (Array.isArray(v) || (v && typeof v === 'object') ? T : [T]))]]], ['liste', [[200, 0, JSON.stringify([T, { [T]: T }])]]],
    ['500', [[500, 0, JSON.stringify({ ok: false, message: `${T} op=${T} quoi=${T}`, error: T })]]], ['page', [[200, 0, `<html>${T}</html>`]]], ['500 puis coupé', [[500, 0, JSON.stringify({ message: T })], [0, 56, '']]]
  ]);
  let n = 0;
  for (const f of FAITS) for (const nom of etapes(f)) for (const [quoi, reponses] of cas) {
    const env = { FICHIER: ACTION, RESULTATS: 'failure', CONTROLES: 'failure', MODE: 'essai', NOM: 'Robot', TITRE: '', DEPOT: 'x/mon-qg', DOMAINE: 'fci', AN: '2026' };
    const r = jouer(f, nom, { reponses, env, outils: { gh: 'echo success', node: ':' }, evenement: { inputs: { retirer: 'A1' } } }); n++;
    assert.ok(!(r.texte + r.sortie).includes(T), `${f} › ${nom} › ${quoi} : ${r.texte}`);
    assert.doesNotMatch(r.texte, /jq: |parse error/, `${f} › ${nom} › ${quoi} : message de jq`);
    // les contrôles ne finissent jamais en vert sur « ok: false » ou une réponse illisible
    if (!quoi.startsWith('ok sans') && quoi !== 'ok' && f === 'controles-nuit' && !/Texte des fonctions|Contrôle du contrôle/.test(nom)) assert.ok(r.code, `${f} › ${nom} › ${quoi} : vert à tort`);
  }
  assert.ok(n >= 200, `${n} essais`);
});

test('rouge ou vert de chaque étape sur « ok: false », 500 et liste : comme avant le lot', () => {
  // [robot, étape, « ok: false », 500, liste] ; 1 = rouge
  const attendu = /** @type {[string, string, number, number, number][]} */ ([
    ['controles-nuit', 'Contrôle du contrôle', 0, 1, 1], ['controles-nuit', 'Contrôle de bout en bout', 1, 1, 1], ["controles-nuit", "Boîte d'arrivée", 1, 1, 1], ['controles-nuit', 'Abonnements', 1, 1, 1],
    ['controles-nuit', 'Séance', 1, 1, 1], ['tri-mails', 'Boîtes lues en IMAP', 0, 0, 0], ['controles-nuit', 'Factures cherchées', 1, 1, 1], ['controles-nuit', 'Robots du PC', 1, 1, 1], ['bilan-nuit', 'Faire le bilan', 0, 1, 1]
  ]);
  for (const [f, nom, ...codes] of attendu) {
    const e = String(etapes(f).find((x) => x.startsWith(nom)));
    [reponse(false), null, JSON.stringify([T])].forEach((corps, i) => assert.equal(jouer(f, e, { reponses: [corps === null ? [500, 0, '{}'] : [200, 0, corps]] }).code, codes[i], `${f} › ${e} › ${i}`));
  }
});

test('public.jq absent ou cassé : le contrôle raté reste rouge, et l’alerte part (nuit et mise en ligne)', () => {
  for (const sans of [['public.jq'], ['public.sh'], ['public.jq', 'public.sh']]) {
    const rate = /** @type {[number, number, string][]} */ ([[200, 0, reponse(false)]]);
    const c = jouer('controles-nuit', 'Contrôle de bout en bout', { reponses: rate, sans }); assert.equal(c.code, 1); assert.match(c.texte, /::error::contrôle raté/); assert.ok(!c.texte.includes(T));
    for (const reponses of [rate, /** @type {[number, number, string][]} */ ([[500, 0, JSON.stringify({ message: T })]])]) { const m = jouer('memoire', 'Mettre la mémoire', { reponses, sans }); assert.equal(m.code, 1); assert.ok(!m.texte.includes(T)); }
    assert.equal(jouer('memoire', 'Mettre la mémoire', { reponses: [[200, 0, '{"ok":true}']], sans: ['public.jq'] }).code, 0, 'affichage raté : la mémoire réussie reste verte');
    const s = verifier(rate, sans); assert.equal(s.code, 1); assert.match(s.vus[s.vus.length - 1], /quoi=alerte/, s.texte); assert.ok(!s.texte.includes(T));
  }
});
/** Étape « Vérifier l'appli en ligne » : Vercel prêt, appli qui répond, puis le contrôle. @param {[number, number, string][]} fin @param {string[]} [sans] */
function verifier(fin, sans = []) {
  const page = /** @type {[number, number, string]} */ ([200, 0, 'Mon QG']);
  return jouer('surveillance', "Vérifier l'appli en ligne", { reponses: [...Array(6).fill(page), ...fin], sans, outils: { gh: 'echo success' }, env: { DEPOT: 'x/mon-qg' } });
}
test('contrôle : « ok: true » avec contrôles absents, vides ou qui ne sont pas une liste = rouge, l’alerte part ; appel raté = sa raison, pas « 0 étape »', () => {
  for (const x of ['', ',"controles":[]', `,"controles":"${T}"`, `,"controles":{"a":1}`]) {
    const rep = /** @type {[number, number, string][]} */ ([[200, 0, `{"ok":true${x}}`]]), c = jouer('controles-nuit', 'Contrôle de bout en bout', { reponses: rep }), s = verifier(rep);
    assert.deepEqual([c.code, s.code], [1, 1], x); assert.match(c.texte, /liste des contrôles absente ou vide/); assert.match(s.vus[s.vus.length - 1], /quoi=alerte/); assert.ok(!(c.texte + s.texte).includes(T));
  }
  const e = jouer('controles-nuit', 'Contrôle de bout en bout', { reponses: [[500, 0, `{"message":"read-only ${T}"}`]] }); assert.equal(e.code, 1); assert.match(e.texte, /::error::contrôle raté, partie 1 : HTTP 500 : la base refuse d'écrire\n/); assert.doesNotMatch(e.texte, /0 étape/);
  const n = jouer('controles-nuit', 'Contrôle de bout en bout', { reponses: [[200, 0, `{"ok":false,"rates":["x"],"controles":[{"nom":"calculs ${T}","ok":false,"ms":9},{"nom":"calculs ${T}","ok":true,"ms":21000}]}`]] }); assert.match(n.texte, /étape 1 : RATÉ {2}\(9 ms\)|étape 1 : RATÉ/); assert.match(n.texte, /étape 2 : lent \(21 s\)/); assert.ok(!n.texte.includes(T));
});
test('boîte : un nom de société qui n’est pas un identifiant n’est ni écrit ni appelé ; aucun identifiant = rouge', () => {
  const r = jouer('controles-nuit', "Boîte d'arrivée", { reponses: [[200, 0, `{"ok":true,"societes":["${T} x","fci"]}`], [200, 0, '{"ok":true}']] }); assert.equal(r.code, 0); assert.ok(!(r.texte + r.vus.join()).includes(T)); assert.match(r.vus.join(), /societe=fci/);
  const v = jouer('controles-nuit', "Boîte d'arrivée", { reponses: [[200, 0, `{"ok":true,"societes":["${T} x"]}`]] }); assert.equal(v.code, 1); assert.ok(!v.texte.includes(T)); assert.equal(v.vus.length, 1);
});
test('alertes sans le dossier scripts/ : appel direct, réponse jetée', () => {
  for (const [f, nom] of [['bilan-nuit', 'Alerte rouge'], ['tri-mails', 'Prévenir'], ['controles-nuit', 'Alerte rouge']]) {
    const e = etapes(f).find((x) => x.startsWith(nom)); assert.ok(e, `${f} › ${nom}`);
    const r = jouer(f, String(e), { copie: false, reponses: [[200, 0, `{"ok":true,"titre":"${T}"}`]], env: { RESULTATS: 'failure', CONTROLES: 'failure' }, outils: { gh: 'echo success' } }); assert.equal(r.vus.length, 1, r.texte); assert.ok(!r.texte.includes(T), r.texte);
  }
});
test('public.jq cassé (illisible par jq) : « réponse illisible », code 0, rien sur l’erreur', () => {
  const d = mkdtempSync(join(tmpdir(), 'pub-')); cpSync(RACINE + 'scripts/public.sh', join(d, 'public.sh')); writeFileSync(join(d, 'public.jq'), `def sur: ${T} (((`);
  const r = spawnSync('bash', [join(d, 'public.sh'), '{ok: (.ok | sur)}'], { encoding: 'utf8', input: `{"ok":"${T}"}` }); assert.deepEqual([r.status, r.stdout, r.stderr], [0, 'réponse illisible\n', '']);
});
test('contrôle après mise en ligne : raté = rouge, alerte envoyée, noms et phrases fixes seulement ; réussi = alerte fermée', () => {
  const r = verifier([[200, 0, reponse(false)]]);
  assert.equal(r.code, 1, r.texte); assert.match(r.texte, /étape 1 : RATÉ cause non affichée ici/); assert.match(r.texte, /contrôle raté : partie 1 : 1 étape\(s\) ratée\(s\)/); assert.match(r.vus[r.vus.length - 1], /quoi=alerte/); assert.ok(!r.texte.includes(T));
  const ok = verifier([[200, 0, '{"ok":true,"controles":[{"nom":"écran jour","ok":true,"ms":900}]}']]);
  assert.equal(ok.code, 0, ok.texte); assert.match(ok.texte, /écran jour : ok \(900 ms\)/); assert.match(ok.vus[ok.vus.length - 1], /quoi=retabli/);
});

test('passage normal : les nombres restent lisibles et vrais (vraie forme de chaque réponse)', () => {
  const de = (/** @type {string} */ f, /** @type {string} */ nom, /** @type {any} */ rep) => { const x = jouer(f, String(etapes(f).find((y) => y.startsWith(nom))), { reponses: [[200, 0, JSON.stringify(rep)]] }); assert.ok(!x.texte.includes(T), x.texte); assert.equal(x.code, 0, x.texte); return x.texte; };
  assert.match(de('controles-nuit', 'Contrôle du contrôle', { ok: false, mois: '2026-12', population: 40, ecarts: 1, non_reverifiables: 2, problemes: [T, T, T] }), /"mois":"2026-12","population":40,"ecarts":1,"non_reverifiables":2,"ok":false,"problemes":3/);
  assert.match(de('controles-nuit', 'Abonnements', { ok: true, rib: 4, liste: [T], creees: 1, fermees: 0, majs: 2, ms: 900, erreurs: [] }), /"rib":4,"creees":1,"fermees":0,"majs":2,"ms":900,"erreurs":0/);
  assert.match(de('controles-nuit', 'Factures cherchées', { ok: true, an: 2026, message: `pas de pointage ${T}` }), /"an":2026.*"message":true/);
  assert.match(de('controles-nuit', 'Robots du PC', { ok: true, robots: { ok: false, detail: T, enService: 'abc' + T } }), /::warning::Robots du PC : pas à la version en ligne/);
  assert.match(de('bilan-nuit', 'Faire le bilan', { ok: true, date: '2026-12-22', bloquantes: [T, T], mineures: [], compteur: { n: 3, derniere: '2026-12-20', derniereCause: T }, notification: { ok: true, envoyes: 0, retires: 0, erreurs: [], attente: T } }), /"date":"2026-12-22","bloquantes":2,"mineures":0,"compteur":\{"n":3,"derniere":"2026-12-20"\},"notification":\{"ok":true,"envoyes":0,"retires":0,"erreurs":0,"attente":true\}/);
  const vide = jouer('controles-nuit', "Boîte d'arrivée", { reponses: [[200, 0, '{"ok":true,"societes":["fci"]}'], [200, 0, '{"ok":true,"annee_validee":true,"suivi":null}']] }); assert.match(vide.texte, /"suivi":null,"retenues":null,"pas_posees":null/);
  const i = jouer('tri-mails', 'Boîtes lues en IMAP', { reponses: [[200, 0, '{"ok":true,"boites":[{"boite":"x","ok":true,"mails":3,"ranges":["a","b"],"laisses":[{"raison":"x.pdf"}],"message":"x"}]}']] }); assert.match(i.texte, /"mails":3,"ranges":2.*"laisses":1.*"message":true/); assert.doesNotMatch(i.texte, /pdf/);
  const b = jouer('controles-nuit', "Boîte d'arrivée", { reponses: [[200, 0, '{"ok":true,"societes":["fci"]}'], [200, 0, '{"ok":true,"posees":2,"suivi":{"questions":5,"retenues_plafond":{"ouvertes_autres":4,"gardees":1,"montrees_le":["x"]},"pas_posee":{"a":2,"b":3}}}']] }); assert.equal(b.code, 0, b.texte); assert.match(b.texte, /boîte fci \d{4} : .*"posees":2.*"questions":5.*"retenues":\{"ouvertes_autres":4,"gardees":1\},"pas_posees":5/);
});

test('comparaison des fonctions de la base : réponse « ok: false » ou fonction inconnue = rouge, sans texte ni nom inconnu', () => {
  const lancer = (/** @type {any} */ v) => { const f = join(mkdtempSync(join(tmpdir(), 'fn-')), 'f.json'); writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); const r = spawnSync(process.execPath, [RACINE + 'scripts/comparer-fonctions.mjs', f], { encoding: 'utf8' }); assert.ok(!(r.stdout + r.stderr).includes(T), r.stdout + r.stderr); return r; };
  for (const v of [{ ok: false, message: T }, [T], T, '', {}, { f: { [T]: T } }]) { const r = lancer(v); assert.equal(r.status, 1); assert.match(r.stdout, /réponse illisible/); }
  const sql = readFileSync(RACINE + 'docs/fonctions-memoire.sql', 'utf8');
  const bon = Object.fromEntries([...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?\$function\$[\s\S]*?\$function\$;?/g)].map((m) => [m[1], m[0]]));
  const seules = lancer(bon); assert.equal(seules.status, 1, 'procédure absente de la base = écart'); assert.match(seules.stdout, /fonction qg_serrer absente de la base/);
  for (const m of sql.matchAll(/CREATE OR REPLACE PROCEDURE public\.(\w+)\([\s\S]*?\$procedure\$[\s\S]*?\$procedure\$;?/g)) bon[m[1]] = m[0];
  assert.equal(lancer(bon).status, 0);
  const change = lancer({ ...bon, qg_serrer: bon.qg_serrer.replace("'2s'", "'9s'") }); assert.equal(change.status, 1); assert.match(change.stdout, /fonction qg_serrer : texte différent/);
  const r = lancer({ ...bon, qg_chercher: T, [T]: T }); assert.equal(r.status, 1); assert.match(r.stdout, /fonction qg_chercher : texte différent/); assert.match(r.stdout, /1 fonction\(s\) de la base absente\(s\)/);
});

test('mémoire : chaque nombre du journal est vrai (vraie forme de chaque réponse), aucun texte privé', () => {
  const de = (/** @type {string} */ nom, /** @type {any} */ rep) => { const x = jouer('memoire', nom, { reponses: [[200, 0, JSON.stringify(rep)]] }); assert.ok(!x.texte.includes(T), x.texte); assert.equal(x.code, 0, x.texte); return x.texte; };
  const lu = (/** @type {string} */ texte) => JSON.parse(texte.slice(texte.indexOf(' : {') + 3).split('\n')[0]);
  assert.deepEqual(lu(de('Mettre la mémoire', { ok: true, suite: false, notion: 4, documents: 7, mails: 12, relies: 3, duree_s: 31, scans: { lots: 2, textes: 5, erreur: T }, mails_erreur: T, [`${T}_erreur`]: T, refus_exemple: T })),
    { ok: true, suite: false, deja_en_cours: null, duree_s: 31, notion: 4, documents: 7, mails: 12, relies: 3, lignes_refusees: null, scans: { lots: 2, textes: 5 }, erreur_scans: true, erreurs: 2, dans: ['mails_erreur'] });
  const A = 'Fermer les attentes', att = (/** @type {any} */ adresses) => lu(de(A, { documents: T, vues: 9, fermees: [T, T], cochees: [], taches: [{ titre: T }], questions: [T, T, T], manque: [T], ...(adresses ? { adresses } : {}) }));
  assert.deepEqual(att({ questions: [], echecs: [] }), { documents: 'texte privé', vues: 9, fermees: 2, cochees: 0, taches: 1, questions: 3, manque: 1, adresses: { questions: 0, echecs: 0 }, adresses_en_panne: false });
  const cinq = att({ questions: [T, T, T, T, T], echecs: [T] }); assert.deepEqual([cinq.adresses, cinq.adresses_en_panne], [{ questions: 5, echecs: 1 }, false]);
  const panne = att({ erreur: T }); assert.deepEqual([panne.adresses, panne.adresses_en_panne], [{}, true]);
  const sans = att(null); assert.deepEqual([sans.adresses, sans.adresses_en_panne], [null, false]);
  assert.deepEqual(lu(de('Alertes « À toi', { ok: true, immediates: 2, groupee: true, relances: 0, message: T })), { ok: true, immediates: 2, groupee: true, relances: 0 });
});

test('compteurs de la nuit : tirage normal, fait ou en panne ne se confondent pas ; codes du serveur = phrase fixe ; place vide = vide, jamais 0', () => {
  const C = 'Compteurs de la nuit', de = (/** @type {any} */ rep) => { const x = jouer('memoire', C, { reponses: [[200, 0, JSON.stringify(rep)]] }); assert.ok(!x.texte.includes(T), x.texte); assert.equal(x.code, 0); return { texte: x.texte, v: JSON.parse(x.texte.slice(x.texte.indexOf('mesures : ') + 10).split('\n')[0]) }; };
  const plein = { ok: true, jour: '2026-12-22', effaces: 0, ratés: ['T4', T], place: { ok: true, mo: 614, alerte: true, lecture_seule: true, disque: [{ point: '/' + T, libre_mo: 300, total_mo: 900 }] } };
  const cause = 'cause non affichée ici';
  for (const [tirage, dit] of [['tirage du mois déjà fait', 'tirage du mois déjà fait'], [10, 10], ['25006', "tirage en panne : la base refuse d'écrire"], ['53100', "tirage en panne : la base refuse d'écrire"], ['503', 'tirage en panne : service indisponible'], ['délai dépassé', 'tirage en panne : trop lent'], ['pas de réponse', `tirage en panne : ${cause}`], ['base pas branchée', `tirage en panne : ${cause}`], [T, `tirage en panne : ${cause}`]]) assert.equal(de({ ...plein, tirage }).v.tirage, dit);
  const p = de({ ...plein, tirage: 3 }); assert.deepEqual([p.v.jour, p.v.effaces, p.v.rates], ['2026-12-22', 0, ['T4']]); assert.deepEqual(p.v.place, { ok: true, mo: 614, alerte: true, lecture_seule: true, disques: [{ libre_mo: 300, total_mo: 900 }] }); assert.doesNotMatch(p.texte, /pas lue|pas gardés/);
  const vide = de({ ok: false, erreur: 'compteurs pas gardés (25006)', place: { ok: false, erreur: T, mo: null, lecture_seule: null, disque: null } });
  assert.deepEqual([vide.v.erreur, vide.v.place], ["la base refuse d'écrire", { ok: false, mo: null, lecture_seule: null, disques: null, erreur: cause }]); assert.match(vide.texte, /::warning::compteurs de la nuit : pas gardés/); assert.match(vide.texte, /::warning::place prise par la base : pas lue/);
});

test('mémoire, rouge ou vert : tour raté puis « déjà en cours » = rouge ; tableau puis bon = vert ; les autres étapes restent vertes', () => {
  const M = 'Mettre la mémoire', deja = /** @type {[number, number, string]} */ ([200, 0, '{"ok":true,"deja_en_cours":true}']), bon = /** @type {[number, number, string]} */ ([200, 0, '{"ok":true}']), tableau = /** @type {[number, number, string]} */ ([200, 0, JSON.stringify([T])]);
  const code = (/** @type {[number, number, string][]} */ reponses) => { const r = jouer('memoire', M, { reponses }); assert.ok(!r.texte.includes(T), r.texte); return r.code; };
  assert.deepEqual([code([[500, 0, T], deja]), code([[200, 0, `{"ok":false,"message":"${T}"}`], deja]), code([tableau, deja]), code([tableau]), code([tableau, bon]), code([bon]), code([deja])], [1, 1, 1, 1, 0, 0, 0]);
  for (const nom of ['La base accepte', 'Fermer les attentes', 'Alertes « À toi', 'Compteurs de la nuit', 'Noter T6']) for (const reponses of /** @type {[number, number, string][][]} */ ([[[200, 0, reponse(false)]], [[500, 0, reponse(false)]], [tableau]])) assert.equal(jouer('memoire', nom, { reponses }).code, 0, nom);
  for (const c of ['25006', '53100']) assert.equal(jouer('memoire', 'La base accepte', { reponses: [[200, 0, `{"ok":false,"refus":"${c}"}`]] }).code, 1);
  const t = jouer('memoire', 'Noter T6', { reponses: [[200, 0, `{"ok":true,"jour":"2026-12-22","T6":null,"raison":"non mesuré : ${T}"}`]] }); assert.match(t.texte, /"T6":null.*"raison":"cause non affichée ici"/); assert.ok(!t.texte.includes(T));
});

test('T6 : au journal, jour et nombres ; vue illisible ou navigateur tombé = « pas mesuré », le message part seulement vers l’appli', async () => {
  const r = await mesurerT6({ lireVue: async () => { throw new Error(`Unexpected token, "${T}" is not valid JSON`); } });
  assert.ok(r.erreur.includes(T), 'fichier envoyé à l’appli inchangé'); assert.doesNotMatch(journalT6(r), new RegExp(T)); assert.match(journalT6(r), /^pas mesuré/);
  const p = { taches: 5, cachees: 0, coupees: 1, titres_replies: 2 };
  assert.equal(journalT6({ jour: '2026-12-22', par_taille: { 100: p, 150: p, 200: { ...p, taches: T } } }), '2026-12-22 ; 100 % : 5 tâches, 0 cachées, 1 coupées, 2 titres repliés ; 150 % : 5 tâches, 0 cachées, 1 coupées, 2 titres repliés ; 200 % : ? tâches, 0 cachées, 1 coupées, 2 titres repliés');
  assert.doesNotMatch(journalT6({ jour: T }), new RegExp(T));
  const s = readFileSync(RACINE + 'robots/t6.mjs', 'utf8'); assert.deepEqual(s.match(/console\.\w+\([^\n]*/g), ["console.log('::add-mask::' + v);", "console.log('T6 : ' + journalT6(r));"]);
});

test('nom d’appel dit par lire-qg.sh : adresse et arguments exacts, jamais un mot pris dans un message envoyé', () => {
  const r = spawnSync('bash', ['scripts/lire-qg.sh', '--essais', '1', '--chemin', '/api/home?op=garde&quoi=mesures', '--data-urlencode', 'op=mesures-nuit', '--data-urlencode', `t6={"erreur":"op=${T} quoi=${T}\nop=${T}"}`, '--data-urlencode', `quoi=x ${T}`], { cwd: RACINE, encoding: 'utf8', env: { ...process.env, QG_SITE: 'http://127.0.0.1:9', ACTIONS_ID_TOKEN_REQUEST_URL: 'http://127.0.0.1:9/x?a=1', no_proxy: '127.0.0.1' } });
  assert.equal(r.status, 1); assert.match(r.stderr, /quoi=mesures op=mesures-nuit : essai 1/); assert.ok(!(r.stdout + r.stderr).includes(T), r.stderr);
});

test('dans ces robots, aucun texte d’une réponse n’est écrit hors de scripts/public.sh, et les réponses aux alertes sont jetées', () => {
  for (const f of FAITS) for (const l of yml(f).split('\n').filter((x) => !/^\s*#/.test(x))) {
    assert.doesNotMatch(l, /head -c|del\(/, `${f} : ${l.trim()}`);
    // jq seulement pour décider (comparaison, compte, variable) ou lire le jeton : ce qui reste écrirait au journal
    const reste = l.replace(/\[ "\$\(echo "\$R" \| jq (-r )?('[^']*'|\.[\w.]+) 2>\/dev\/null( \|\| true)?\)"/g, '').replace(/\b[A-Z_]+=\$\([^\n]*?\| jq -r [^\n]*?( 2>\/dev\/null[^)]*)?\)/g, '').replace(/\b[A-Z]+=\$\(jq -r '[^']*' "\$GITHUB_EVENT_PATH" 2>\/dev\/null \|\| true\)/g, '').replace(/\+ \$\(echo "\$R" \| jq '[^']*' 2>\/dev\/null\)/g, '')
      .replace(/jq -e '[^']*'( "\$RUNNER_TEMP\/bilan\.json"| erreurs\.json)? >\s?\/dev\/null/g, '')
      // lot journaux-tri-maintenance : variable lue dans un fichier, texte rangé dans un fichier, corps envoyé à lire-qg.sh, liste lue ligne par ligne
      .replace(/\b[A-Z]+=\$\(jq -(r|e|cs) '[^']*' (secours\.json|erreurs\.json|"\$FICHIER") 2>\/dev\/null( \|\| true)?\)/g, '').replace(/jq -r '[^']*' secours\.json > a-lire\.txt 2>\/dev\/null/g, '')
      .replace(/\| jq -Rs --arg t "\$T" '[^']*' \| bash scripts\/lire-qg\.sh/g, '').replace(/done < <\(echo "\$L" \| jq -r '[^']*' 2>\/dev\/null\)/g, '');
    assert.doesNotMatch(reste, /(?<!-)\bjq\b/, `${f} : ${l.trim()}`);
    if (/"\$\{A\[@\]\}"|quoi=retabli"/.test(l) && /lire-qg\.sh|curl/.test(l)) assert.match(l, /\/dev\/null/, `${f} : ${l.trim()}`);
  }
});

test('tout robot de GitHub est classé ; la lecture de Claude ne passe jamais par une sortie d’étape (GitHub la recopierait) ; débogage refusé', () => {
  const tous = readdirSync(RACINE + '.github/workflows').filter((f) => /\.ya?ml$/.test(f)).map((f) => f.replace(/\.ya?ml$/, '')).sort();
  assert.deepEqual(tous, [...FAITS, ...Object.keys(AUTRES)].sort(), 'robot nouveau : le passer par public.sh (FAITS) ou écrire la raison (AUTRES)');
  for (const f of tous) for (const l of yml(f).split('\n').filter((x) => !/^\s*#/.test(x))) assert.doesNotMatch(l, /outputs(\.|\[')structured_output|toJSON\(\s*steps/i, `${f} : ${l.trim()}`);
  for (const f of ['tri-claude', 'maintenance']) {
    const y = yml(f); assert.match(y, /show_full_output: false/); assert.match(y, /if: runner\.debug == '1'/);
    const d = y.indexOf('- name: Refuser un passage avec le débogage'); assert.ok(d > 0 && d < y.indexOf('scripts/lire-qg.sh --budget'), 'avant toute lecture'); assert.equal(jouer(f, 'Refuser un passage avec le débogage').code, 1);
  }
});

test('tri de secours : la lecture de Claude part exacte et ne sort nulle part ; fichier illisible = rouge, rien envoyé', () => {
  const D = 'Donner la lecture', question = `${T} « é » "x" l'a $(echo casse) \\n\nfin`, bon = { resultats: [{ id: 'a', type: 'action', question, limite: null, rdv: null }] };
  const res = { type: 'result', structured_output: bon }, vieux = { type: 'result', structured_output: { resultats: [] } };
  for (const f of [fichierAction([{ type: 'system' }, vieux, res]), fichierAction([{ type: 'system' }, vieux, res].map((x) => JSON.stringify(x)).join('\n'))]) {
    const copie = join(mkdtempSync(join(tmpdir(), 'corps-')), 'c'), r = jouer('tri-claude', D, { env: { FICHIER: f }, reponses: [[200, 0, '{"ok":true,"gardes":1,"attendus":1}']], garderCorps: copie });
    assert.equal(r.code, 0, r.texte); assert.match(r.texte, /dépôt : \{"ok":true,"gardes":1,"attendus":1\}/); assert.ok(!r.texte.includes(T)); assert.deepEqual(JSON.parse(readFileSync(copie, 'utf8')), bon);
  }
  for (const v of ['', '[', [], [{ type: 'assistant' }], [{ type: 'result' }], [{ type: 'result', structured_output: T }], [{ type: 'result', structured_output: { resultats: T } }], [res, { type: 'result', structured_output: null }], [T, 1, null]]) {
    const r = jouer('tri-claude', D, { env: { FICHIER: fichierAction(v) } }); assert.deepEqual([r.code, r.vus.length], [1, 0], JSON.stringify(v)); assert.match(r.texte, /lecture de Claude illisible/); assert.doesNotMatch(r.texte, /TEMOINPRIVE|jq: /);
  }
  for (const FICHIER of ['', '/nulle/part']) assert.deepEqual(((r) => [r.code, r.vus.length])(jouer('tri-claude', D, { env: { FICHIER } })), [1, 0]);
  for (const [rep, code] of /** @type {[[number, number, string], number][]} */ ([[[200, 0, `{"ok":false,"message":"${T}"}`], 0], [[500, 0, `{"message":"${T}"}`], 1], [[200, 0, `["${T}"]`], 1], [[200, 0, `<p>${T}`], 1]])) {
    const r = jouer('tri-claude', D, { env: { FICHIER: ACTION }, reponses: [rep] }); assert.equal(r.code, code, rep[2]); assert.equal(r.vus.length, 1, 'une seule fois'); assert.ok(!r.texte.includes(T));
  }
  assert.match(yml('tri-claude'), /if: always\(\)\n {8}run: rm -f a-lire\.txt secours\.json "\$RUNNER_TEMP\/claude-execution-output\.json"/);
});

test('tri de secours : nombre de mails entier ou rouge ; absent = 0', () => {
  const de = (/** @type {string} */ corps) => jouer('tri-claude', 'Récupérer la consigne', { reponses: [[200, 0, corps]] });
  for (const [corps, n] of [[`{"mails":12,"texte":"${T}"}`, '12'], ['{"mails":0}', '0'], ['{}', '0'], ['{"mails":null}', '0']]) { const r = de(corps); assert.deepEqual([r.code, r.sortie], [0, `nombre=${n}`], corps); assert.equal(r.texte.trim(), `${n} mail(s) à lire`, 'une seule ligne : jamais le texte des mails'); }
  for (const corps of [`{"mails":"${T}"}`, '{"mails":-1}', '{"mails":1.5}', `{"mails":["${T}"]}`, `["${T}"]`]) { const r = de(corps); assert.deepEqual([r.code, r.sortie], [1, ''], corps); assert.match(r.texte, /::error::nombre de mails illisible/); assert.doesNotMatch(r.texte, /TEMOINPRIVE|jq: /); }
});

test('maintenance : bilan de Claude au Journal seulement, jamais au journal public ni dans le message de commit ; refus = rouge', () => {
  const B = 'Bilan au Journal', copie = join(mkdtempSync(join(tmpdir(), 'corps-')), 'c');
  const r = jouer('maintenance', B, { env: { ETAT: 'envoye', TESTS_OK: 'true', MODE: 'eclair' }, fichiers: { 'bilan.txt': `${T} "é" l'écran\n${'x'.repeat(900)}` }, garderCorps: copie, reponses: [[200, 0, `{"ok":true,"titre":"${T}"}`]] });
  assert.equal(r.code, 0, r.texte); assert.match(r.texte, /Journal : \{"ok":true\}/); assert.ok(!r.texte.includes(T));
  const c = JSON.parse(readFileSync(copie, 'utf8')); assert.equal(c.titre, 'correction envoyée à la recette'); assert.equal(c.resume.length, 600); assert.ok(c.resume.startsWith(`${T} "é" l'écran\nxxx`));
  const sans = jouer('maintenance', B, { env: { ETAT: '', TESTS_OK: 'true', MODE: 'eclair' }, garderCorps: copie }); assert.equal(sans.code, 0, sans.texte); assert.deepEqual(JSON.parse(readFileSync(copie, 'utf8')), { titre: 'contrôle de nuit fait', resume: "Claude n'a pas laissé de bilan." });
  const non = jouer('maintenance', B, { env: { ETAT: '', TESTS_OK: 'true' }, reponses: [[500, 0, `{"message":"${T}"}`]] }); assert.equal(non.code, 1); assert.ok(!non.texte.includes(T));
  const commit = yml('maintenance').split('\n').filter((l) => /git commit/.test(l)); assert.equal(commit.length, 1); assert.match(commit[0], /^ +git commit -q -m "[^"$`]*"$/, 'phrase fixe');
  const lignes = yml('maintenance').split('\n').filter((l) => !/^\s*#/.test(l) && /bilan\.txt|erreurs\.json/.test(l)).map((l) => l.trim().replace(/ .*/, ''));
  assert.deepEqual(lignes, ['if', 'else', 'Les', 'rm', 'git', 'R=$({'], 'bilan et erreurs : lus nulle part ailleurs (étape « Vérifier puis publier » comprise)');
  assert.match(yml('maintenance'), /git add -A [^\n]* 2>\/dev\/null\n/, 'git add nomme parfois un dossier dans ses avertissements');
});

test('chiffres préparés : états connus et nombres vrais ; panne, coupure ou entrée illisible = rouge ; les autres entités passent quand même', () => {
  const P = 'Préparer chaque entité', l = (/** @type {any[]} */ ...liste) => /** @type {[number, number, string]} */ ([200, 0, JSON.stringify({ liste })]), e = (/** @type {any} */ v) => /** @type {[number, number, string]} */ ([200, 0, JSON.stringify(v)]);
  const ok = jouer('chiffres-prets', P, { reponses: [l({ s: 'lmnp', an: 2026 }, { s: 'fci', an: '2025' }), e({ etat: 'incomplet', raisons: [T, T], ms: 900, s: T, an: T }), e({ etat: 'sûr', ms: 12 })] });
  assert.equal(ok.code, 0, ok.texte); assert.match(ok.texte, /lmnp 2026 : incomplet, 2 raison\(s\) \(900 ms\)\nfci 2025 : sûr, 0 raison\(s\) \(12 ms\)/); assert.ok(!ok.texte.includes(T)); assert.match(ok.vus[2], /quoi=chiffres-prets.*s=fci.*an=2025/);
  const mal = jouer('chiffres-prets', P, { reponses: [l({ s: T, an: 2026 }, { s: 'fci', an: T }, T, { s: 'fci', an: 2026 }, { s: 'perso', an: 2026 }, { s: 'lmnp', an: 2026 }), [500, 0, `{"message":"${T}"}`], e({ etat: 'panne', raisons: [T] }), e({ etat: T, raisons: T, ms: T })] });
  assert.equal(mal.code, 1); assert.equal(mal.vus.length, 4, 'un seul essai par calcul, entrée illisible jamais appelée'); assert.equal(mal.texte.match(/une entrée de la liste est illisible/g)?.length, 3); assert.match(mal.texte, /fci 2026 : réponse illisible ou coupée/); assert.match(mal.texte, /::error::perso 2026 en panne/); assert.match(mal.texte, /lmnp 2026 : état inconnu, texte privé raison\(s\)/); assert.doesNotMatch(mal.texte + mal.vus.join(), /TEMOINPRIVE|jq: /);
  for (const [r, dit] of /** @type {[[number, number, string], RegExp][]} */ ([[l(), /liste vide/], [e({ liste: T }), /liste vide/], [e([T]), /liste vide/], [[403, 0, T], /::error::liste illisible/]])) { const x = jouer('chiffres-prets', P, { reponses: [r] }); assert.equal(x.code, 1); assert.match(x.texte, dit); assert.doesNotMatch(x.texte, /TEMOINPRIVE|jq: /); }
});

test('pièces, passage normal : nombres vrais, ligne utile, aucun texte privé', () => {
  const de = (/** @type {string} */ nom, /** @type {any} */ rep, code = 0) => { const x = jouer('pieces', nom, { reponses: [[200, 0, JSON.stringify(rep)]], evenement: { inputs: { retirer: `${T}!1, B2` } } }); assert.ok(!x.texte.includes(T), x.texte); assert.equal(x.code, code, x.texte); return JSON.parse(x.texte.slice(x.texte.indexOf('{')).split('\n')[0]); };
  assert.deepEqual(de('Recalculer les empreintes', { ok: false, raisons: [`2 pièce(s) altérée(s) : ${T}`, '1 pièce(s) disparue(s) de OneDrive', '0 vérifiée : aucun', T], pieces: 900, avecEmpreinte: 890, verifiees: 25, posees: 3, restantes: 0, alterations: [{ nom: T }, { nom: T }], disparues: [{ nom: T }], tropGros: [], erreurs: [], message: T }, 1),
    { ok: false, pieces: 900, avecEmpreinte: 890, verifiees: 25, posees: 3, restantes: 0, alterations: 2, disparues: 1, tropGros: 0, erreurs: 0, raisons: { altérée: 1, disparue: 1, '0 vérifiée': 1, autre: 1 }, message: 'cause non affichée ici' });
  assert.deepEqual(de('Recalculer les empreintes', {}, 1), { raisons: {}, message: '' }, 'listes absentes : pas de 0 inventé');
  assert.deepEqual(de('Mesurer le taux', { ok: true, taux: 100, lisibles: 50, avec_fiche: 47, sans_fiche: 0, illisibles: 2, proteges: 1, sans_fiche_liste: [], illisibles_liste: [{ nom: T, raison: `illisible : ${T}` }] }), { taux: 100, lisibles: 50, avec_fiche: 47, sans_fiche: 0, illisibles: 2, proteges: 1, message: '' });
  assert.deepEqual(de('Contrôler les factures', { suivis: 40, controles: 5, alertes: 2, restants: 0, erreurs: 1, fin: true, message: 'trop lent ' + T }), { suivis: 40, controles: 5, alertes: 2, restants: 0, erreurs: 1, fin: true, message: 'trop lent' });
  assert.deepEqual(de('Export mensuel', { ok: true, dossier: T, resume: { ecritures: 1200, pieces: 900, avec_empreinte: 890, decisions: 4, [T]: T }, fichiers: [T, T], manques: [T] }), { ok: true, fichiers: 2, manques: 1, contenu: { ecritures: 1200, pieces: 900, avec_empreinte: 890, decisions: 4 }, erreurs: {}, message: '' });
  assert.deepEqual(de('Export mensuel', { ok: true, deja: true, dossier: T, le: T }), { ok: true, deja: true, contenu: null, erreurs: {}, message: '' });
  const refuses = [['fichier encore dans OneDrive : rien retiré', 'fichier encore dans OneDrive'], ['fiche non effacée par la base', 'fiche non effacée'], ['aucune fiche gardée', 'aucune fiche'], [`erreur : OneDrive a répondu 503 ${T}`, 'erreur : service indisponible'], [`erreur : ${T}`, 'erreur : cause non affichée ici'], [T, 'autre']];
  assert.deepEqual(de('Retirer les fiches', { retires: [{ id: T, nom: T }], refuses: refuses.map(([raison]) => ({ id: T, raison })) }, 1), { retires: 1, refuses: 6, motifs: Object.fromEntries(refuses.map(([, m]) => [m, 1])), erreur: '' });
  assert.equal(de('Retirer les fiches', { erreur: 'donner 1 à 10 identifiants OneDrive' }, 1).erreur, 'donner 1 à 10 identifiants');
});

test('export : le motif vient du début écrit par le programme, jamais du message libre ; vrais textes de l’export relus', async () => {
  const motifs = (/** @type {any} */ erreurs) => JSON.parse(publier('{e: (.erreurs | compter(motif_export))}', { erreurs })).e, C = 'cause non affichée ici';
  for (const [texte, motif] of [
    ['arrêté à 40 s : à reprendre la nuit suivante', 'arrêté à 40 s'], ['arrêté à 40 s pendant la lecture des FEC : à reprendre', 'arrêté à 40 s'],
    [`base des pièces non lue (${T} 503)`, 'base des pièces non lue : service indisponible'], [`décisions gestion-fci-2025 non lues (${T})`, `décisions gestion-fci-2025 non lues : ${C}`], [`décisions lmnp-2026 non lues (délai)`, 'décisions lmnp-2026 non lues : trop lent'], [`décisions ${T} non lues (x)`, `décisions non lues : ${C}`],
    [`FEC 2025 fci : refusé (absent, PDF, 503 ${T})`, 'FEC 2025 fci refusé'], [`FEC 2025 lmnp : non lu (quota ${T})`, 'FEC 2025 lmnp non lu : quota dépassé'], [`FEC 2025 ${T} : non lu (x)`, `FEC non lu : ${C}`],
    [`dossier OneDrive non relu (${T}.csv : absent)`, `relecture OneDrive : ${C}`], ['PDF : pages : 3 annoncées, 2 trouvées', 'PDF'], [`recap-2025-${T}.pdf : table des objets introuvable`, 'PDF'], [`${T}.pdf : objet 4 pas à sa place`, 'PDF'],
    [`${T}.csv : absent`, 'relecture CSV'], [`${T}.csv : 402 lignes relues au lieu de 403`, 'relecture CSV'], [`${T}.csv : montant ou sens illisible (lignes 3 du FEC)`, 'relecture CSV'], [`${T}.csv : totaux relus 402 / 503 au lieu de 1 / 1`, 'relecture CSV'], [`${T}.csv : débit 1200.5 ≠ crédit 12`, 'relecture CSV'],
    [`${T}.csv : absent du dossier après dépôt`, 'relecture OneDrive'], [`${T}.txt : 402 octets dans OneDrive au lieu de 503`, 'relecture OneDrive'], [`${T}.csv : déjà là, relecture ou remplacement impossible (OneDrive a refusé le remplacement (503))`, 'relecture OneDrive : service indisponible'],
    [`${T}.csv : PDF : absent ${T}`, `dépôt : ${C}`], [`${T}.csv : timeout`, 'dépôt : trop lent'], [`${T}.csv : `, 'dépôt'], [T, 'autre'], [`${T}\nPDF : x`, 'autre'], [`PDFs ${T}`, 'autre']
  ]) assert.deepEqual(motifs([texte]), { [motif]: 1 }, texte);
  assert.deepEqual(motifs([null, 3, { [T]: T }, [T], `${T}.csv : absent`, `${T}.csv : absent`]), { autre: 4, 'relecture CSV': 2 });
  assert.deepEqual([motifs(undefined), motifs(T), motifs(3)], [{}, { autre: 1 }, { autre: 1 }]);
  // mêmes débuts que dans le programme : un texte changé là-bas se voit ici
  const [exp, cons, taux] = ['api/_export_mensuel.js', 'api/_conservation.js', 'api/_pieces_taux.js'].map((f) => readFileSync(RACINE + f, 'utf8'));
  for (const s of ['`base des pièces non lue (', '`décisions ${c.source} non lues (', '`refusé (', '`non lu (', '`dossier OneDrive non relu (', '`PDF : ', ' : absent du dossier après dépôt`', ' octets dans OneDrive au lieu de ', ' : déjà là, relecture ou remplacement impossible (']) assert.ok(exp.includes(s), s);
  for (const s of [' : absent`', ' lignes relues au lieu de ', ' : montant ou sens illisible (', ' : totaux relus ', ' ≠ crédit ', ' pièce(s) altérée(s)', ' pièce(s) disparue(s)', "'0 vérifiée"]) assert.ok(cons.includes(s), s);
  for (const s of ["'fichier encore dans OneDrive", "'fiche non effacée", "'aucune fiche", "'erreur : '", "'donner 1 à 10 identifiants"]) assert.ok(taux.includes(s), s);
  const { verifierPDF } = await import('../api/_export_pdf.js');
  for (const b of ['', '%PDF-1.4\nxref\n0 3\n%%EOF', '%PDF-1.4\n/Type /Pages /Count 3\n%%EOF']) for (const e of verifierPDF(Buffer.from(b)).ecarts) assert.deepEqual(motifs([`${T}.pdf : ${e}`]), { PDF: 1 }, e);
});

test('retirer : l’identifiant tapé part entier au serveur, sans être montré ; événement illisible = aucun appel, rouge', () => {
  const nom = 'Retirer les fiches', ok = /** @type {[number, number, string][]} */ ([[200, 0, `{"retires":[{"id":"${T}"}],"refuses":[]}`]]);
  const r = jouer('pieces', nom, { reponses: ok, evenement: { inputs: { retirer: `${T}!1, B 2` } } });
  assert.equal(r.code, 0, r.texte); assert.ok(r.vus[0].includes(`ids=${T}!1, B 2`), r.vus[0]); assert.ok(!r.texte.includes(T), r.texte);
  assert.doesNotMatch(yml('pieces').split('\n  fiches:\n')[0].split('\njobs:')[1], /\$\{\{ inputs\.retirer/, 'jamais recopié par GitHub');
  for (const evenement of [{}, { inputs: null }, { inputs: { retirer: '' } }, { inputs: { retirer: [T] } }, [T]]) { const v = jouer('pieces', nom, { reponses: ok, evenement }); assert.deepEqual([v.code, v.vus.length], [1, 0]); assert.match(v.texte, /rien demandé/); assert.ok(!v.texte.includes(T)); }
});

test('pièces : affichage cassé ou absent = mêmes décisions et mêmes appels ; alerte sans scripts/ = réponse jetée', () => {
  const E = etapes('pieces').filter((n) => !/^(Alerte|Lire)/.test(n)), evenement = { inputs: { retirer: 'A1' } };
  assert.equal(E.length, 5, E.join());
  const bon = '{"ok":true,"fin":true,"retires":["a"],"refuses":[]}';
  for (const nom of E) for (const corps of [bon, reponse(false), '<html>', '{"ok":false,"a_reprendre":true}']) {
    const jeu = { reponses: /** @type {[number, number, string][]} */ ([[200, 0, corps]]), evenement }, a = jouer('pieces', nom, jeu);
    for (const sans of [['public.jq'], ['public.sh']]) { const b = jouer('pieces', nom, { ...jeu, sans }); assert.deepEqual([b.code, b.vus.length], [a.code, a.vus.length], `${nom} ${corps.slice(0, 30)} ${sans}`); assert.ok(!b.texte.includes(T)); }
  }
  const s = jouer('pieces', 'Alerte rouge', { copie: false, reponses: [[200, 0, `{"ok":true,"titre":"${T}"}`]], env: { RESULTATS: 'failure', MATIN: '0' } }); assert.deepEqual([s.code, s.vus.length], [0, 1]); assert.ok(!s.texte.includes(T), s.texte);
});

test('refus de l’IA : modèles et codes connus seulement, une clé par refus ; vraies formes de api/_secours.js, coupées à 80 caractères comprises', () => {
  const de = (/** @type {any} */ e) => publier('.e | refus_ia', { e });
  const coupe = 'gemini-3.8-flash 503, gemini-3.6-flash 503, gemini-3.5-flash-lite 503, gemini-3.1-flash-lite 503, claude 400'.slice(0, 80);
  for (const [texte, dit] of [
    ['ia indisponible (gemini-2.5-flash 429, gemma-3-27b-it 503, claude 400 credit balance is too low)', 'gemini-2.5-flash 429, gemma-3-27b-it 503, claude 400, crédit épuisé'],
    ['gemma-4-26b-a4b-it délai, gemma-3n-e4b-it 503, gemini en pause, claude sans clé', 'gemma-4-26b-a4b-it délai, gemma-3n-e4b-it 503, gemini en pause, claude sans clé'],
    ['gemini sans clé, claude réponse sans JSON', 'gemini sans clé, claude réponse sans JSON'], ['gemini-3.8-flash sans JSON, gemini-3.8-flash réponse non objet, claude erreur', 'gemini-3.8-flash sans JSON, gemini-3.8-flash réponse non objet, claude erreur'],
    [`ia indisponible (${coupe})`, 'gemini-3.8-flash 503, gemini-3.6-flash 503, gemini-3.5-flash-lite 503'], ['gemini-3.8-flash 42', 'autre'],
    ['ia indisponible (lecture lente : claude 429)', 'claude 429'], ['ia indisponible (lecture lente)', 'sans raison'], ['ia indisponible', 'sans raison'], ['aucune réponse', 'aucune réponse'],
    [`claude 529 ${T}, ${T} 503, x`, 'claude 529'], [`gemini-${T} 429, claude 429`, 'claude 429, autre'], [`${T} 429`, 'autre'], [`${T}claude 429`, 'autre'], [`claude 429${T}`, 'autre'], [`claude 4291`, 'autre'], [`ia indisponible (${T})`, 'autre'], ['', 'autre'], [null, 'autre'], [[T], 'autre']
  ]) assert.equal(de(texte), dit, String(texte));
  const s = readFileSync(RACINE + 'api/_secours.js', 'utf8'), p = readFileSync(RACINE + 'api/_pieces.js', 'utf8');
  for (const x of ["'gemini sans clé'", '`${model} ${r ? r.status : \'délai\'}`', '`${model} sans JSON`', '`${model} erreur`']) assert.ok(s.includes(x), x);
  for (const x of ["'claude sans clé'", "'claude réponse sans JSON'", "'claude erreur'", 'réponse non objet`', "'gemini en pause'", "'aucune réponse'", "'quarantaine : trop long à lire'", '`quarantaine : trop gros (', "'lecture : '", "'illisible : '", '`en cours ${', '`trop long ${', "'fichier hors de la pile lente'", "'OneDrive a répondu '", '`trop gros (', "'pas de lien de téléchargement (OneDrive '"]) assert.ok(p.includes(x), x);
});

test('lecture des fichiers : nombres vrais, motifs d’une liste, jamais la suite du texte', () => {
  const C = 'cause non affichée ici', E = [['illisible : ' + T, 'illisible'], ['illisible : Trop gros pour la lecture (plus de 20 Mo).', 'illisible : trop gros'], ['illisible : texte vide (lecture lente : autre lecteur, robot GitHub)', 'illisible : texte vide'], ['quarantaine : trop gros (45 Mo)', 'quarantaine : trop gros'], ['quarantaine : trop long à lire', 'quarantaine : trop long'],
    ['quarantaine : fichier de locataire : jamais envoyé', 'quarantaine : papier de locataire'], ['quarantaine : ' + T, 'quarantaine'], ['trop long 1', 'trop long'], ['en cours 2', 'en cours'], ['lecture : OneDrive 503 ' + T, 'lecture : service indisponible'], ['lecture : ' + T, `lecture : ${C}`], [T, 'autre'], [`${T} illisible`, 'autre']];
  const jeu = (/** @type {any} */ rep) => { const x = jouer('pieces', 'Lire les fichiers sans fiche', { reponses: [[200, 0, JSON.stringify(rep)], [200, 0, '{"fin":true}']], env: { DOMAINE: 'fci', AN: '2026' } }); assert.ok(!x.texte.includes(T), x.texte); assert.equal(x.code, 0, x.texte); return JSON.parse(x.texte.slice(x.texte.indexOf('2026 1 : ') + 9).split('\n')[0]); };
  const refus = ['claude 429', 'claude 429 ' + T, 'gemini en pause, claude sans clé'].map((r) => ({ nom: T, erreur: `ia indisponible (${r})` }));
  assert.deepEqual(jeu({ suivis: 90, aJour: 60, lues: 20, restants: 10, aReprendre: 3, fin: false, message: T, erreurs: [...E.map(([erreur]) => ({ nom: T, erreur })), ...refus] }),
    { suivis: 90, aJour: 60, lues: 20, restants: 10, aReprendre: 3, fin: false, erreurs: { ...Object.fromEntries(E.map(([, m]) => [m, m === 'autre' ? 2 : 1])), 'ia indisponible': 3 }, raisons_ia: { 'claude 429': 2, 'gemini en pause, claude sans clé': 1 }, message: C });
  assert.deepEqual(jeu({ lues: 3, erreurs: [T, null, { [T]: T }] }), { lues: 3, erreurs: { autre: 3 }, raisons_ia: {}, message: '' }, 'champ absent : pas affiché');
});

test('lecture des fichiers : « lues » ou « aReprendre » qui n’est pas un entier n’est jamais recopié par bash ; même décision', () => {
  const nom = 'Lire les fichiers sans fiche', env = { DOMAINE: 'fci', AN: '2026' };
  for (const aReprendre of [T, 1.5, [T], { [T]: 1 }, '', null]) { const r = jouer('pieces', nom, { reponses: [[200, 0, JSON.stringify({ fin: true, aReprendre })]], env }); assert.deepEqual([r.code, r.vus.length], [0, 1]); assert.doesNotMatch(r.texte, new RegExp(`${T}|integer`)); }
  assert.equal(jouer('pieces', nom, { reponses: [[200, 0, '{"fin":true,"aReprendre":"2"}'], [200, 0, '{"fin":true}']], env }).vus.length, 2, 'nombre écrit en texte : repris comme avant');
  // un lot tout refusé : 3 de suite = arrêt sans rouge ; « lues » en texte = lot pas compté mauvais, comme avant : arrêt à 40 refus, sans rouge
  const lot = (/** @type {any} */ lues) => JSON.stringify({ lues, erreurs: [{ erreur: 'ia indisponible (claude 429)' }] });
  for (const [lues, code, n] of /** @type {[any, number, number][]} */ ([[1, 0, 3], ['', 0, 3], [null, 0, 3], ['1', 0, 3], [T, 0, 40]])) { const r = jouer('pieces', nom, { reponses: [[200, 0, lot(lues)]], env }); assert.deepEqual([r.code, r.vus.length], [code, n], JSON.stringify(lues) + r.texte); assert.doesNotMatch(r.texte, new RegExp(`${T}|integer`)); }
});

test('voie lente : ligne du journal ; deux textes de même motif s’additionnent ; affichage absent = « réponse illisible »', () => {
  const C = 'cause non affichée ici', e = (/** @type {Record<string, number>} */ raisonsErreurs, /** @type {any} */ plus = {}) => { const l = ligneJournal({ domaine: 'fci', raisonsIA: {}, raisonsErreurs, ...plus }); assert.ok(!l.includes(T), l); return JSON.parse(l); };
  assert.deepEqual(e({}, { an: 2026, pile: 9, lus: 8, fiches: 5, illisibles: 1, refusIA: 5, reprisesIA: 4, arretIA: true, erreurs: 0, raisonsIA: { 'claude 429': 2, [`claude 429 ${T}`]: 1, 'sans raison': 1, [T]: 1 } }),
    { outil: 'fci', an: 2026, pile: 9, lus: 8, fiches: 5, illisibles: 1, refusIA: 5, reprisesIA: 4, arretIA: true, erreurs: 0, raisonsIA: { 'claude 429': 3, 'sans raison': 1, autre: 1 }, raisonsErreurs: {} });
  assert.deepEqual(e({ [`fiche : ${T} a`]: 2, [`fiche : ${T} b`]: 3 }).raisonsErreurs, { [`fiche : ${C}`]: 5 });
  for (const [texte, dit] of [
    ['lien : OneDrive a répondu 400', 0], ['lien : pas de lien de téléchargement (OneDrive ?)', 0], ['lien : pas de lien de téléchargement (OneDrive 200)', 0], ['robot : HTTP 404', 0], ['robot : ECONNRESET', 0], ['robot : UND_ERR_BODY_TIMEOUT', 0], ['robot : délai dépassé', 0], ['robot : TypeError', 0], ['liste : réponse vide', 0], ['liste : réponse illisible', 0],
    ['lien : trop gros (120 Mo)', 'lien : trop gros'], ['fiche : fichier hors de la pile lente', 'fiche : hors de la pile lente'], ['lien : réponse sans lien', 0], ['liste : reprise non lancée (ENOENT)', 'liste : reprise non lancée'],
    [`liste : réponse de Mon QG refusée ou illisible (HTTP 500) : trop lent`, 'liste : HTTP 500 : trop lent'], ['liste : réponse de Mon QG refusée ou illisible (HTTP 000, coupé)', `liste : HTTP 000 : ${C}`], ['liste : jeton GitHub refusé ou illisible (HTTP 401)', `liste : HTTP 401 : ${C}`], ['liste : Mon QG répond « indisponible »', 'liste : service indisponible'],
    [`robot : ECONNRESET ${T}`, `robot : ${C}`], [`lien : OneDrive a répondu 400 ${T}`, `lien : ${C}`], [`fiche : quarantaine : trop gros ${T}`, 'fiche : quarantaine : trop gros'], [`${T} : x`, 'autre'], [T, 'autre'], ['fiche : ', 'fiche : autre']
  ]) assert.deepEqual(e({ [String(texte)]: 1 }).raisonsErreurs, { [dit || texte]: 1 }, String(texte));
  for (const domaine of [`${T}`, 'a b', `fci\n${T}`, '']) assert.equal(e({}, { domaine }).outil, 'texte privé');
  const d = mkdtempSync(join(tmpdir(), 'lent-')); cpSync(RACINE + 'robots', join(d, 'robots'), { recursive: true });
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import { ligneJournal } from '${d}/robots/pieces-lent.mjs'; console.log(ligneJournal({ domaine: '${T}' }))`], { encoding: 'utf8' }); assert.deepEqual([r.stdout, r.stderr], ['réponse illisible\n', '']);
});

/** Lance robots/pieces-lent.mjs en entier contre un faux Mon QG. @param {(op: string, url: URL) => [number, string]} serveur @param {Record<string, string>} [env] */
async function lancerLent(serveur, env = {}) {
  const s = createServer((q, r) => { q.resume(); q.on('end', () => { const u = new URL(String(q.url), 'http://x'), op = u.searchParams.get('op'); const [c, t] = op ? serveur(op, u) : [200, '{"value":"jeton"}']; r.writeHead(c); r.end(t); }); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  const base = `http://127.0.0.1:${/** @type {any} */ (s.address()).port}`;
  const p = spawn(process.execPath, [RACINE + 'robots/pieces-lent.mjs'], { env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', LIRE_PAUSE: '0', QG_SITE: base, ACTIONS_ID_TOKEN_REQUEST_URL: base + '/jeton?a=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'x', DOMAINES: 'fci', ANS: '2026', ...env } });
  let texte = ''; p.stdout.on('data', (b) => { texte += b; }); p.stderr.on('data', (b) => { texte += b; });
  const code = await new Promise((ok) => p.on('close', ok)); s.close(); return { code, texte };
}
test('voie lente lancée en entier : le mot témoin ne sort jamais ; rouge ou vert comme avant ; plantage = phrase fixe, code 1', async () => {
  const pile = `{"total":2,"fichiers":[{"id":"${T}","nom":"${T}","ext":"${T}"},{"id":"b","ext":"txt"}]}`;
  const avant = (/** @type {string} */ code) => ({ NODE_OPTIONS: '--import=data:text/javascript,' + encodeURIComponent(code) });
  const jeux = /** @type {[string, (op: string, u: URL) => [number, string], number, RegExp, Record<string, string>?][]} */ ([
    ['liste refusée', () => [500, `{"message":"${T}"}`], 1, /fci : pile illisible\n.*"erreurs":1.*"liste : HTTP 500 : cause non affichée ici":1/s],
    ['page', () => [200, `<html>${T}</html>`], 1, /fci : pile illisible/], ['liste sans fichiers', () => [200, `{"${T}":"${T}"}`], 1, /"liste : réponse sans lien":1/],
    ['liens refusés', (op) => [200, op === 'pieces-lent-liste' ? pile : `{"erreur":"${T}"}`], 1, /"pile":2.*"erreurs":2.*"lien : cause non affichée ici":2/],
    ['pile vide', () => [200, '{"total":0,"fichiers":[]}'], 0, /"outil":"fci","an":2026,"pile":0/],
    ['outil tapé à la main', () => [200, `{"message":"${T}"}`], 1, /outil : pile illisible/, { DOMAINES: T }],
    ['dossier temporaire impossible', () => [200, pile], 1, /^voie lente : plantage du robot : alerte\n$/, avant(`import fs from 'node:fs/promises'; fs.mkdtemp = async () => { throw new Error('${T}'); };`)],
    ['promesse rejetée', () => [200, pile], 1, /^voie lente : plantage du robot : alerte\n$/, avant(`setTimeout(() => Promise.reject(new Error('${T}')), 60);`)],
    ['exception hors promesse', () => [200, pile], 1, /^voie lente : plantage du robot : alerte\n$/, avant(`setTimeout(() => { throw new Error('${T}'); }, 60);`)]
  ]);
  const r = await Promise.all(jeux.map(([, s, , , env]) => lancerLent(s, env)));
  jeux.forEach(([nom, , code, dit], i) => { assert.ok(!r[i].texte.includes(T), `${nom} : ${r[i].texte}`); assert.equal(r[i].code, code, `${nom} : ${r[i].texte}`); assert.match(r[i].texte, dit, nom); });
});
