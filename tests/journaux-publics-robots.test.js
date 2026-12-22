// Lot journaux-filtre-2 (22/12/2026) : 167 journaux publics de GitHub montraient des noms de fichiers, des montants et des mails.
// Chaque étape de ces robots est jouée pour de vrai avec un faux Mon QG qui met un mot témoin dans tous les textes, les noms de clés
// et les types inattendus : le mot ne sort ni au journal, ni en erreur, ni dans les sorties de l'étape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { jouer, yml } from './aide-robots.js';

const RACINE = new URL('../', import.meta.url).pathname, T = 'TEMOINPRIVE';
const FAITS = ['bilan-nuit', 'controles-nuit', 'surveillance', 'tri-mails'];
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
  fermees: [T], cochees: [T], taches: [T], questions: [T], manque: [T], brouillons: { erreur: T }, immediates: T, groupee: T, relances: T, tirage: T, 'ratés': ['T1', T], place: { ok: false, erreur: T, disque: [{ point: T, libre_mo: 1, total_mo: 2 }] },
  raison: T, T6: T, valeur: T, garde: T, refus: T, compteur: { n: 3, derniere: '2026-12-20', derniereCause: T }, bloquantes: [T], mineures: [T], notification: { ok: false, erreurs: [T] }, detail: T, ecarts: [T], drapeau: { le: T }, fini: true, resume: T, tache: T, [T]: T
}).map(([k, v]) => [k, change(v)])));

test('chaque étape de ces robots, jouée avec un mot témoin partout : il ne sort nulle part, et le robot reste rouge ou vert comme il faut', () => {
  const cas = /** @type {[string, [number, number, string][]][]} */ ([
    ['ok', [[200, 0, reponse(true)]]], ['ok: false', [[200, 0, reponse(false)]]], ['ok illisible', [[200, 0, reponse(T)]]],
    ['ok sans rien d’autre', [[200, 0, `{"ok":true,"message":"${T}"}`]]], ['types inattendus', [[200, 0, reponse(false, (v) => (Array.isArray(v) || (v && typeof v === 'object') ? T : [T]))]]], ['liste', [[200, 0, JSON.stringify([T, { [T]: T }])]]],
    ['500', [[500, 0, JSON.stringify({ ok: false, message: `${T} op=${T} quoi=${T}`, error: T })]]], ['page', [[200, 0, `<html>${T}</html>`]]], ['500 puis coupé', [[500, 0, JSON.stringify({ message: T })], [0, 56, '']]]
  ]);
  let n = 0;
  for (const f of FAITS) for (const nom of etapes(f)) for (const [quoi, reponses] of cas) {
    const env = { RESULTATS: 'failure', CONTROLES: 'failure', MODE: 'essai', NOM: 'Robot', TITRE: '', DEPOT: 'x/mon-qg' };
    const r = jouer(f, nom, { reponses, env, outils: { gh: 'echo success', node: ':' } }); n++;
    assert.ok(!(r.texte + r.sortie).includes(T), `${f} › ${nom} › ${quoi} : ${r.texte}`);
    assert.doesNotMatch(r.texte, /jq: |parse error/, `${f} › ${nom} › ${quoi} : message de jq`);
    // les contrôles ne finissent jamais en vert sur « ok: false » ou une réponse illisible
    if (!quoi.startsWith('ok sans') && quoi !== 'ok' && f === 'controles-nuit' && !/Texte des fonctions|Contrôle du contrôle/.test(nom)) assert.ok(r.code, `${f} › ${nom} › ${quoi} : vert à tort`);
  }
  assert.ok(n >= 120, `${n} essais`);
});

test('rouge ou vert de chaque étape sur « ok: false », 500 et liste : comme avant le lot', () => {
  // [robot, étape, « ok: false », 500, liste] ; 1 = rouge
  const attendu = /** @type {[string, string, number, number, number][]} */ ([
    ['controles-nuit', 'Contrôle du contrôle', 0, 1, 1], ['controles-nuit', 'Contrôle de bout en bout', 1, 1, 1], ["controles-nuit", "Boîte d'arrivée", 1, 1, 1], ['controles-nuit', 'Abonnements', 1, 1, 1],
    ['controles-nuit', 'Séance', 1, 1, 1], ['controles-nuit', 'Boîtes lues en IMAP', 1, 1, 1], ['controles-nuit', 'Factures cherchées', 1, 1, 1], ['controles-nuit', 'Robots du PC', 1, 1, 1], ['bilan-nuit', 'Faire le bilan', 0, 1, 1]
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
  const i = jouer('controles-nuit', 'Boîtes lues en IMAP', { reponses: [[200, 0, '{"ok":true,"boites":[{"boite":"x","ok":true,"mails":3,"ranges":["a","b"],"laisses":[{"raison":"x.pdf"}],"message":"x"}]}']] }); assert.match(i.texte, /"mails":3,"ranges":2.*"laisses":1.*"message":true/); assert.doesNotMatch(i.texte, /pdf/);
  const b = jouer('controles-nuit', "Boîte d'arrivée", { reponses: [[200, 0, '{"ok":true,"societes":["fci"]}'], [200, 0, '{"ok":true,"posees":2,"suivi":{"questions":5,"retenues_plafond":{"ouvertes_autres":4,"gardees":1,"montrees_le":["x"]},"pas_posee":{"a":2,"b":3}}}']] }); assert.equal(b.code, 0, b.texte); assert.match(b.texte, /boîte fci \d{4} : .*"posees":2.*"questions":5.*"retenues":\{"ouvertes_autres":4,"gardees":1\},"pas_posees":5/);
});

test('comparaison des fonctions de la base : réponse « ok: false » ou fonction inconnue = rouge, sans texte ni nom inconnu', () => {
  const lancer = (/** @type {any} */ v) => { const f = join(mkdtempSync(join(tmpdir(), 'fn-')), 'f.json'); writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); const r = spawnSync(process.execPath, [RACINE + 'scripts/comparer-fonctions.mjs', f], { encoding: 'utf8' }); assert.ok(!(r.stdout + r.stderr).includes(T), r.stdout + r.stderr); return r; };
  for (const v of [{ ok: false, message: T }, [T], T, '', {}, { f: { [T]: T } }]) { const r = lancer(v); assert.equal(r.status, 1); assert.match(r.stdout, /réponse illisible/); }
  const sql = readFileSync(RACINE + 'docs/fonctions-memoire.sql', 'utf8');
  const bon = Object.fromEntries([...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?\$function\$[\s\S]*?\$function\$;?/g)].map((m) => [m[1], m[0]]));
  assert.equal(lancer(bon).status, 0);
  const r = lancer({ ...bon, qg_chercher: T, [T]: T }); assert.equal(r.status, 1); assert.match(r.stdout, /fonction qg_chercher : texte différent/); assert.match(r.stdout, /1 fonction\(s\) de la base absente\(s\)/);
});

test('nom d’appel dit par lire-qg.sh : adresse et arguments exacts, jamais un mot pris dans un message envoyé', () => {
  const r = spawnSync('bash', ['scripts/lire-qg.sh', '--essais', '1', '--chemin', '/api/home?op=garde&quoi=mesures', '--data-urlencode', 'op=mesures-nuit', '--data-urlencode', `t6={"erreur":"op=${T} quoi=${T}\nop=${T}"}`, '--data-urlencode', `quoi=x ${T}`], { cwd: RACINE, encoding: 'utf8', env: { ...process.env, QG_SITE: 'http://127.0.0.1:9', ACTIONS_ID_TOKEN_REQUEST_URL: 'http://127.0.0.1:9/x?a=1', no_proxy: '127.0.0.1' } });
  assert.equal(r.status, 1); assert.match(r.stderr, /quoi=mesures op=mesures-nuit : essai 1/); assert.ok(!(r.stdout + r.stderr).includes(T), r.stderr);
});

test('dans ces robots, aucun texte d’une réponse n’est écrit hors de scripts/public.sh, et les réponses aux alertes sont jetées', () => {
  for (const f of FAITS) for (const l of yml(f).split('\n').filter((x) => !/^\s*#/.test(x))) {
    assert.doesNotMatch(l, /head -c|del\(/, `${f} : ${l.trim()}`);
    // jq seulement pour décider (comparaison, compte, variable) ou lire le jeton : ce qui reste écrirait au journal
    const reste = l.replace(/\[ "\$\(echo "\$R" \| jq (-r )?('[^']*'|\.[\w.]+) 2>\/dev\/null( \|\| true)?\)"/g, '').replace(/\b[A-Z]+=\$\([^\n]*?\| jq -r [^\n]*?( 2>\/dev\/null[^)]*)?\)/g, '').replace(/\+ \$\(echo "\$R" \| jq '[^']*' 2>\/dev\/null\)/g, '')
      .replace(/jq -e '[^']*'( "\$RUNNER_TEMP\/bilan\.json")? >\s?\/dev\/null/g, '');
    assert.doesNotMatch(reste, /(?<!-)\bjq\b/, `${f} : ${l.trim()}`);
    if (/"\$\{A\[@\]\}"|quoi=retabli"/.test(l) && /lire-qg\.sh|curl/.test(l)) assert.match(l, /\/dev\/null/, `${f} : ${l.trim()}`);
  }
});
