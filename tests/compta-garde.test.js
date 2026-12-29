// Lot 9.1 (21/12/2026, étape 9, méthode v3 § 7.1 + relecture 3 : M-A, M-B, M-C) : op « gardecompta » (modes version et mesure),
// lecture seule, réservée à compta-garde.yml de main ; réponse en schéma fermé ; ops etat, journal, releves et pdf serrées aux
// 3 robots compta. Données inventées seulement (stockageMemoire), aucun montant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerFaits, stockageMemoire, cleDoc, cleFait, cleJeu, cleFin } from '../api/_faits.js';
import { opAutorisee, ACCES_COMPTA } from '../api/_compta_acces.js';
import { mesurer, controlerReponse, repondreGarde, PLAFOND_MESURE, CODES } from '../api/_compta_garde.js';
import { passage } from '../compta/garde/garde.mjs';
import handler from '../api/compta.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const REF = (/** @type {string} */ wf, branche = 'main') => `proprietaire-fictif/depot-fictif/.github/workflows/${wf}@refs/heads/${branche}`;
const ROBOTS = ['compta-journal.yml', 'compta-intermediaires.yml', 'compta-classement.yml'];
const AUTRES = ['compta-garde.yml', 'compta-acces.yml', 'compta-noter.yml', 'surveillance.yml', 'recette.yml', 'compta-autre.yml'];
const SHA1 = '1'.repeat(64), SHA2 = '2'.repeat(64);

// ---------- M-C : autorisation = fonction pure, table complète ops × workflows ----------
test('lot 9.1 : etat, journal, releves et pdf réservés aux 3 robots compta (refus de tout autre workflow de main)', () => {
  for (const op of ['etat', 'journal', 'releves', 'pdf']) {
    for (const wf of ROBOTS) assert.equal(opAutorisee(op, REF(wf)), true, `${op} ← ${wf}`);
    for (const wf of AUTRES) assert.equal(opAutorisee(op, REF(wf)), false, `${op} ← ${wf}`);
    assert.equal(opAutorisee(op, REF('compta-journal.yml', 'autre')), false, `${op} : autre branche`);
    assert.equal(opAutorisee(op, ''), false, `${op} : sans job_workflow_ref`);
  }
});

test('lot 9.1 : gardecompta réservée à compta-garde.yml de main ; le garde n’ouvre aucune autre op', () => {
  assert.equal(opAutorisee('gardecompta', REF('compta-garde.yml')), true);
  for (const wf of [...ROBOTS, 'surveillance.yml', 'recette.yml']) assert.equal(opAutorisee('gardecompta', REF(wf)), false, wf);
  assert.equal(opAutorisee('gardecompta', REF('compta-garde.yml', 'recette')), false);
  assert.equal(opAutorisee('gardecompta', 'x/.github/workflows/compta-garde.yml@refs/heads/main-bis'), false);
  for (const op of Object.keys(ACCES_COMPTA).filter((o) => o !== 'gardecompta')) assert.equal(opAutorisee(op, REF('compta-garde.yml')), false, op);
});

test('lot 9.1 : la table reprend sans changement les gardes déjà écrites des autres ops', () => {
  const trois = ['lignes', 'pieces', 'piece', 'piecesbiens', 'piecebien', 'empreintes', 'fec', 'fecfaits', 'plateformefaits', 'gerantfaits', 'facturefaits', 'relevefaits'];
  const seul = { lecturecode: 'compta-acces.yml', noterattente: 'compta-noter.yml', archive: 'compta-archive.yml', mailspieces: 'compta-classement.yml', mailpj: 'compta-classement.yml', basebanque: 'compta-classement.yml', recalculbase: 'compta-classement.yml', facturesbase: 'compta-classement.yml', piecesrobot: 'compta-classement.yml', liassejuge: 'compta-classement.yml', cacherobot: 'compta-classement.yml', scansrobot: 'compta-classement.yml', pagesvues: 'compta-classement.yml', listesuivie: 'compta-classement.yml', recherchepapier: 'compta-classement.yml', rechercheimmo: 'compta-classement.yml', nuitsfaits: 'compta-intermediaires.yml', paypalfaits: 'compta-intermediaires.yml', taxefaits: 'compta-classement.yml', journallmnp: 'compta-classement.yml', ouverturelmnp: 'compta-classement.yml', ouvertureentite: 'compta-journal.yml', charger: 'compta-journal.yml', clejournal: 'compta-journal.yml', avisfaits: 'compta-journal.yml', relevescabinet: 'compta-journal.yml', documentsfaits: 'compta-journal.yml', documents: 'compta-journal.yml', piecesentite: 'compta-journal.yml', journalentite: 'compta-journal.yml', liasseentite: 'compta-journal.yml' }; // avisfaits : action 39 (21/12/2026) ; documents* : lot FCI-31b-1
  const deux = { formefec: ['compta-journal.yml', 'compta-classement.yml'] }; // lot lmnp-fec-controle-2 : forme du FEC des sociétés (Journal) et de la LMNP (Classement)
  assert.deepEqual(Object.keys(ACCES_COMPTA).sort(), [...trois, ...Object.keys(seul), ...Object.keys(deux), 'etat', 'journal', 'releves', 'pdf', 'gardecompta', 'societebase', 'journalprovisoire'].sort()); // societebase : robots permis essayés dans tests/societes-base.test.js ; journalprovisoire : tests/journal-provisoire.test.js
  for (const [op, wfs] of Object.entries(deux)) for (const w of [...ROBOTS, ...AUTRES]) assert.equal(opAutorisee(op, REF(w)), wfs.includes(w), `${op} ← ${w}`);
  assert.match(lire('compta/preuves/classement.mjs'), /formeFec\(AN, 'LMNP', appli, console\.log\)/);
  for (const op of trois) for (const wf of ROBOTS) assert.equal(opAutorisee(op, REF(wf)), true, `${op} ← ${wf}`);
  for (const [op, wf] of Object.entries(seul)) for (const w of [...ROBOTS, ...AUTRES]) assert.equal(opAutorisee(op, REF(w)), w === wf, `${op} ← ${w}`);
  assert.equal(opAutorisee('inconnue', REF('compta-journal.yml')), false);
  assert.equal(opAutorisee('__proto__', REF('compta-journal.yml')), false);
  assert.equal(opAutorisee('toString', REF('compta-journal.yml')), false);
});

test('lot 9.1 : aucun appelant cassé — chaque op appelée par un robot est permise à son workflow', () => {
  const script = { 'compta/preuves/charger.mjs': 'compta-journal.yml', 'compta/preuves/classement.mjs': 'compta-classement.yml', 'compta/preuves/classement-base.mjs': 'compta-classement.yml', 'compta/preuves/intermediaires.mjs': 'compta-intermediaires.yml', 'compta/garde/garde.mjs': 'compta-garde.yml', 'compta/archive/archive.mjs': 'compta-archive.yml', 'compta/garde/acces.mjs': 'compta-acces.yml', 'compta/garde/noter.mjs': 'compta-noter.yml' };
  for (const [f, wf] of Object.entries(script)) {
    const s = lire(f);
    assert.ok(lire('.github/workflows/' + wf).includes(`node ${f}`), `${wf} lance ${f}`);
    const ops = new Set([...s.matchAll(/op=([a-z]+)/g)].map((m) => m[1]));
    for (const m of s.matchAll(/op=\$\{[^}?]*\? '([a-z]+)' : '([a-z]+)'\}/g)) { ops.add(m[1]); ops.add(m[2]); }
    assert.ok(ops.size > 0, f);
    for (const op of ops) assert.equal(opAutorisee(op, REF(wf)), true, `${f} appelle op=${op} depuis ${wf}`);
  }
  // les ops serrées n'ont pas d'autre appelant que ces robots (grep du dépôt hors tests)
  assert.deepEqual([...lire('compta/preuves/charger.mjs').matchAll(/op=(etat|journal|releves|pdf)\b/g)].map((m) => m[1]).sort(), ['etat', 'journal', 'pdf', 'releves']);
});

test('lot 9.1 : le handler contrôle l’op avant tout accès à OneDrive ; gardecompta sans jeton = 401', async () => {
  const route = lire('api/compta.js');
  const iAcces = route.indexOf('opAutorisee(op, '), iJeton = route.indexOf('jetonServeur('), iGarde = route.indexOf("op === 'gardecompta'");
  assert.ok(iAcces > 0 && iAcces < iJeton && iAcces < route.indexOf("op === 'etat'"), 'opAutorisee avant etat et avant jetonServeur');
  assert.ok(iGarde > iAcces && iGarde < iJeton, 'gardecompta répond avant jetonServeur (aucun accès OneDrive ni Outlook)');
  assert.match(route, /if \(!\(await vientDeGithub\(req\)\)\) return send\(res, 401/);
  const reponse = () => { const r = { statusCode: 0, corps: '', setHeader() {}, end(/** @type {any} */ x) { r.corps = String(x || ''); } }; return r; };
  for (const authorization of [undefined, 'Bearer a.b.c', 'Bearer pasunjeton']) {
    const res = reponse();
    await handler({ method: 'GET', url: '/api/compta?op=gardecompta&mode=version', headers: authorization ? { authorization } : {} }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(JSON.parse(res.corps).ok, false);
  }
});

// ---------- M-A : schéma fermé ----------
test('lot 9.1 : schéma fermé — réponses permises', () => {
  assert.deepEqual(controlerReponse({ ok: true, mode: 'version', commit: 'a'.repeat(40) }), { ok: true, mode: 'version', commit: 'a'.repeat(40) });
  assert.ok(controlerReponse({ ok: true, mode: 'version', commit: null }));
  assert.ok(controlerReponse({ ok: true, mode: 'mesure', mesures: [{ nom: 'jeu/abritel', cles: 2, octets: 10, ms: 3 }, { nom: 'doc', cles: 0, octets: 0, ms: 0 }, { nom: 'fait/fec', cles: 0, octets: 0, ms: 1, code: 'plafond', plafond: 200000 }, { nom: 'jeuactif/fec', cles: 0, octets: 0, ms: 1, code: 'absent' }] }));
  assert.ok(controlerReponse({ ok: false, mode: 'mesure', code: 'erreur' }));
  assert.ok(controlerReponse({ ok: false, code: 'erreur' }));
  assert.ok(CODES.includes('plafond') && CODES.includes('erreur'));
});

test('lot 9.1 : schéma fermé — clé complète jeu:/fin:, 64 hexadécimaux, autre clé ou valeur refusés', () => {
  const m = (/** @type {any} */ x) => ({ ok: true, mode: 'mesure', mesures: [{ nom: 'jeu/abritel', cles: 1, octets: 1, ms: 1, ...x }] });
  const jeu = cleJeu('abritel', 2025, { a: 1 }), fin = cleFin('abritel', 2025, new Date('2026-01-01T00:00:00Z'));
  const refus = [
    m({ nom: jeu }), m({ nom: fin }), m({ nom: 'jeu:abritel:2025:' }), m({ nom: 'fin/abritel', code: 'egal', extra: 1 }),
    m({ nom: 'fait/' + SHA1 }), m({ nom: 'doc/x' }), m({ nom: 'jeu/Abritel' }), m({ nom: 'jeu/abritel/2025' }),
    m({ cles: 1.5 }), m({ cles: -1 }), m({ octets: '1' }), m({ ms: null }), m({ code: 'inconnu' }), m({ plafond: 2.5 }),
    { ok: true, mode: 'mesure', mesures: [], cle: jeu }, { ok: true, mode: 'version', commit: SHA1 }, { ok: true, mode: 'version', commit: 'abc' },
    { ok: true, mode: 'version', commit: null, valeur: 1 }, { ok: true, mode: 'autre' }, { ok: 'oui', mode: 'version', commit: null },
    { ok: false, code: 'erreur', erreur: 'message brut' }, { ok: false, mode: 'mesure', code: 'pas-dans-la-liste' },
    { ok: true, mode: 'mesure', mesures: [{ nom: 'jeu/abritel', cles: 1, octets: 1 }] }, { ok: true, mode: 'mesure', mesures: 'x' },
    { ok: true, mode: 'mesure', mesures: [null] }
  ];
  for (const r of refus) assert.throws(() => controlerReponse(/** @type {any} */ (r)), /schéma fermé/, JSON.stringify(r).slice(0, 80));
});

// ---------- M-B, M-C : mesure sur stockageMemoire ----------
async function baseInventee() {
  const faits = creerFaits(stockageMemoire());
  const doc = cleDoc(SHA1, 'fec-v1');
  const f1 = cleFait({ type: 'fec', sha: SHA1, position: 0, version: 'fec-v1' }), f2 = cleFait({ type: 'fec', sha: SHA1, position: 10, version: 'fec-v1' });
  const f3 = cleFait({ type: 'abritel', sha: SHA2, position: 0, version: 'abritel-v1' });
  const jeuFec = { regle: 'inventé', doc, lignes: 2 }, jeuAb = { regle: 'inventé', docs: [{ doc: cleDoc(SHA2, 'abritel-v1') }] };
  await faits.ajouter([
    [doc, { nom: 'fec-invente.txt', origine: 'texte' }], [cleDoc(SHA2, 'abritel-v1'), { nom: 'abritel-invente.csv', origine: 'tableur' }],
    [f1, { libelle_imprime: 'ligne A', montant: 100, texte_sha: SHA1 }], [f2, { libelle_imprime: 'ligne B', montant: -100, texte_sha: SHA1 }],
    [f3, { libelle_imprime: 'séjour', montant: 50, texte_sha: SHA2 }],
    [cleJeu('fec', 2025, jeuFec), jeuFec], [cleJeu('abritel', 2025, jeuAb), jeuAb], [cleJeu('vieux', 2024, { a: 1 }), { a: 1 }]
  ]);
  await faits.ajouter([
    [cleFin('fec', 2025, new Date('2026-12-20T01:00:00Z')), { jeu: cleJeu('fec', 2025, jeuFec), lignes: 2 }],
    [cleFin('abritel', 2025, new Date('2026-12-20T02:00:00Z')), { jeu: cleJeu('abritel', 2025, jeuAb), lignes: 1 }],
    [cleFin('vieux', 2024, new Date('2026-12-20T03:00:00Z')), { jeu: cleJeu('vieux', 2024, { a: 1 }) }]
  ]);
  return { faits, octets: (/** @type {string} */ k, /** @type {any} */ v) => Buffer.byteLength(k) + Buffer.byteLength(JSON.stringify(v)), f1, f2, jeuFec };
}
const par = (/** @type {any} */ r) => Object.fromEntries(r.mesures.map((/** @type {any} */ x) => [x.nom, x]));

test('lot 9.1 : mesure — un appel par préfixe, compteurs lus en base (robots de l’an lus dans les fins)', async () => {
  const { faits, octets, f1, f2, jeuFec } = await baseInventee();
  const fins = par(await mesurer(faits, 'fins', 2025));
  assert.deepEqual(Object.keys(fins).sort(), ['fin/abritel', 'fin/fec'], 'robots de 2025 seulement, lus dans fin:*:2025:');
  assert.equal(fins['fin/fec'].cles, 1);
  const types = par(await mesurer(faits, 'faits', 2025));
  assert.deepEqual(Object.keys(types).sort(), ['fait/abritel', 'fait/fec']);
  assert.equal(types['fait/fec'].cles, 2);
  const fec = par(await mesurer(faits, 'fait/fec', 2025))['fait/fec'];
  assert.equal(fec.cles, 2);
  const lu = await faits.lire([f1, f2]);
  assert.equal(fec.octets, octets(f1, lu.get(f1)) + octets(f2, lu.get(f2)), 'octets = clé + valeur JSON');
  assert.equal(par(await mesurer(faits, 'doc', 2025)).doc.cles, 2);
  assert.equal(par(await mesurer(faits, 'jeu/fec', 2025))['jeu/fec'].cles, 1);
  assert.equal(par(await mesurer(faits, 'jeu/vieux', 2025))['jeu/vieux'].cles, 0, 'jeu d’un autre exercice non compté');
  const actif = par(await mesurer(faits, 'jeuactif/fec', 2025))['jeuactif/fec'];
  assert.equal(actif.cles, 1); assert.equal(actif.octets, octets(cleJeu('fec', 2025, jeuFec), jeuFec));
  assert.equal(par(await mesurer(faits, 'jeuactif/rien', 2025))['jeuactif/rien'].code, 'absent');
  assert.equal(par(await mesurer(faits, 'fin/gel', 2025))['fin/gel'].cles, 0, 'lecture du gel (vide aujourd’hui) mesurée');
  assert.equal(par(await mesurer(faits, 'faitsjeu/fec', 2025))['faitsjeu/fec'].cles, 2, 'faits du document du jeu actif');
  assert.equal(par(await mesurer(faits, 'faitsjeu/abritel', 2025))['faitsjeu/abritel'].cles, 1, 'documents listés dans docs[]');
  for (const q of ['fins', 'faits', 'doc', 'fait/fec', 'jeu/fec', 'fin/fec', 'jeuactif/fec', 'faitsjeu/fec']) {
    const r = await mesurer(faits, q, 2025);
    assert.ok(controlerReponse(r));
    for (const x of r.mesures) assert.ok(Number.isInteger(x.ms) && x.ms >= 0);
    const chaines = r.mesures.flatMap((/** @type {any} */ x) => Object.values(x).filter((v) => typeof v === 'string'));
    assert.doesNotMatch(chaines.join('\n'), /[0-9a-f]{64}|:|ligne A|séjour|inventé/, `${q} : aucune clé, empreinte ni valeur`);
  }
});

test('lot 9.1 : mesure — plafond explicite atteint = code « plafond », jamais une coupure silencieuse', async () => {
  const { faits } = await baseInventee();
  assert.equal(PLAFOND_MESURE, 200000);
  for (const q of ['fait/fec', 'faits', 'fins', 'faitsjeu/fec']) {
    const r = await mesurer(faits, q, 2025, { plafond: 1 });
    const x = r.mesures.find((/** @type {any} */ m) => m.code === 'plafond');
    assert.ok(x, q); assert.equal(x.plafond, 1); assert.equal(x.cles, 0);
    assert.ok(controlerReponse(r));
  }
});

test('lot 9.1 : mesure — lecture seule (aucune écriture) ; demande hors liste refusée sans écho', async () => {
  const { faits } = await baseInventee();
  const seule = { ...faits, ajouter: async () => { throw new Error('écriture interdite'); } };
  assert.ok((await mesurer(seule, 'fait/fec', 2025)).ok);
  assert.doesNotMatch(lire('api/_compta_garde.js'), /ajouter\(|inserer\(|etatEcrire|method: 'POST'/, 'aucune écriture dans le module de mesure');
  for (const q of ['', 'jeu', 'jeu:fec:2025:', 'fait/../x', 'fait/FEC', 'jeu/fec/2025', 'autre/fec', 'fait/' + 'a'.repeat(41)]) await assert.rejects(mesurer(faits, q, 2025), /demande de mesure/, q);
  await assert.rejects(mesurer(faits, 'doc', 25), /année/);
});

test('lot 9.1 : repondreGarde — version lue dans VERCEL_GIT_COMMIT_SHA ; erreur = code seul, message jamais rendu', async () => {
  const { faits } = await baseInventee();
  const v = await repondreGarde({ mode: 'version' }, { faits, env: { VERCEL_GIT_COMMIT_SHA: 'b'.repeat(40) } });
  assert.deepEqual(v, { statut: 200, corps: { ok: true, mode: 'version', commit: 'b'.repeat(40) } });
  assert.equal((await repondreGarde({ mode: 'version' }, { faits, env: {} })).corps.commit, null);
  assert.equal((await repondreGarde({ mode: 'version' }, { faits, env: { VERCEL_GIT_COMMIT_SHA: 'pas un commit' } })).corps.commit, null);
  const m = await repondreGarde({ mode: 'mesure', quoi: 'fait/fec', an: '2025' }, { faits, env: {} });
  assert.equal(m.statut, 200); assert.equal(m.corps.mesures[0].cles, 2);
  const panne = { ...faits, tranche: async () => { throw new Error(`fin ${cleJeu('fec', 2025, { a: 1 })} : jeu introuvable`); } };
  const e = await repondreGarde({ mode: 'mesure', quoi: 'fait/fec', an: '2025' }, { faits: panne, env: {} });
  assert.deepEqual(e, { statut: 500, corps: { ok: false, mode: 'mesure', code: 'erreur' } });
  const x = await repondreGarde({ mode: 'jeu:abc' }, { faits, env: {} });
  assert.deepEqual(x, { statut: 400, corps: { ok: false, code: 'erreur' } }, 'mode inconnu : rien n’est renvoyé de la demande');
  assert.equal((await repondreGarde({ mode: 'mesure', quoi: 'jeu:fec', an: '2025' }, { faits, env: {} })).statut, 400);
});

// ---------- script du garde : n'imprime que des noms, des entiers et des codes ----------
test('lot 9.1 : garde.mjs — enchaîne les mesures et n’imprime que noms, entiers et codes', async () => {
  /** @type {string[]} */ const appels = [], log = [];
  const rep = (/** @type {any} */ corps) => ({ statut: 200, octets: 99, ms: 7, corps });
  const appel = async (/** @type {string} */ q) => {
    appels.push(q);
    const quoi = new URLSearchParams(q).get('quoi');
    if (q.includes('mode=version')) return rep({ ok: true, mode: 'version', commit: 'c'.repeat(40) });
    if (quoi === 'fins') return rep({ ok: true, mode: 'mesure', mesures: [{ nom: 'fin/fec', cles: 3, octets: 30, ms: 1 }, { nom: 'fin/classement', cles: 2, octets: 20, ms: 1 }] });
    if (quoi === 'faits') return rep({ ok: true, mode: 'mesure', mesures: [{ nom: 'fait/fec', cles: 9, octets: 90, ms: 2 }] });
    return rep({ ok: true, mode: 'mesure', mesures: [{ nom: String(quoi), cles: 1, octets: 5, ms: 1 }] });
  };
  const code = await passage('2025', { appel, log: (/** @type {string} */ l) => log.push(l) });
  assert.equal(code, 0, log.join('\n'));
  const quois = appels.map((q) => new URLSearchParams(q).get('quoi')).filter(Boolean);
  for (const q of ['fins', 'faits', 'doc', 'fait/fec', 'jeu/fec', 'fin/fec', 'jeuactif/fec', 'jeu/classement', 'fin/classement', 'jeuactif/classement', 'fin/gel', 'faitsjeu/fec']) assert.ok(quois.includes(q), q);
  assert.ok(!quois.includes('faitsjeu/classement'), 'faits du jeu : seulement pour un robot qui est aussi un type de fait lu');
  assert.ok(appels.every((q) => /^op=gardecompta&mode=(version|mesure)/.test(q) && /an=2025/.test(q)));
  assert.ok(log.some((l) => l === 'version commit=present http=200 octets=99 ms=7'));
  for (const l of log) assert.match(l, /^(version commit=(present|absent)|mesure [a-z/-]+ cles=\d+ octets=\d+ ms=\d+( code=[a-z-]+)?( plafond=\d+)?|reponse [a-z/-]+ http=\d+ octets=\d+ ms=\d+|fin mesures=\d+ erreurs=\d+)( http=\d+ octets=\d+ ms=\d+)?$/, l);
});

test('lot 9.1 : garde.mjs — réponse hors schéma, erreur réseau ou HTTP : rien de la réponse imprimé, sortie 1', async () => {
  const secret = cleJeu('fec', 2025, { a: 1 });
  /** @type {string[]} */ const log = [];
  const appel = async (/** @type {string} */ q) => {
    if (q.includes('mode=version')) return { statut: 500, octets: 40, ms: 1, corps: { ok: false, erreur: secret } };
    if (q.includes('quoi=fins')) return { statut: 200, octets: 40, ms: 1, corps: { ok: true, mode: 'mesure', mesures: [{ nom: secret, cles: 1, octets: 1, ms: 1 }, { nom: 'fin/fec', cles: 1, octets: 1, ms: 1, valeur: SHA1 }] } };
    if (q.includes('quoi=faits')) { const e = new TypeError(`fetch failed ${SHA1}`); /** @type {any} */ (e).code = 'ECONNRESET'; throw e; }
    if (q.includes('quoi=doc')) { throw Object.assign(new Error('x'), { code: 'code avec ' + SHA1 }); }
    return { statut: 200, octets: 1, ms: 1, corps: { ok: true, mode: 'mesure', mesures: [] } };
  };
  const code = await passage('2025', { appel, log: (/** @type {string} */ l) => log.push(l) });
  assert.equal(code, 1);
  const tout = log.join('\n');
  assert.doesNotMatch(tout, /[0-9a-f]{64}|jeu:|fetch failed|valeur/);
  assert.ok(log.includes('erreur version classe=reponse code=http-500'), tout);
  assert.ok(log.includes('erreur fins classe=reponse code=hors-schema'), tout);
  assert.ok(log.includes('erreur faits classe=TypeError code=ECONNRESET'), tout);
  assert.ok(log.includes('erreur doc classe=Error code=-'), tout);
  assert.equal(await passage('25', { appel, log: () => {} }), 1, 'année invalide refusée');
});
