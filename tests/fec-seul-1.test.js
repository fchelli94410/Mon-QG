// Lot fec-seul-1 (27/12/2026, fiche docs/lancements/LOT-fec-seul-1.json, avis avant code « pro ») : choix « FEC seul » du robot
// « Journal de banque » : FEC d'une entité sur une plage d'années, op=fecfaits seulement, en ajout seul. Un test par cas réel et par
// piège de la fiche (numérotés CR1 à CR20). Données inventées : SIREN 000000000, aucun nom ni montant réel (dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { rangerFec, choisirFecEntite } from '../api/_compta_faits_fec.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { VERSION_FEC_ENTITE } from '../compta/faits/fec.js';
import { lirePlage, controlerSaisie, rangerPlage, MAX_ANNEES } from '../compta/preuves/fec-seul.mjs';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const JOURNAL = createRequire(import.meta.url)('../config/journal-entites.json');
const SIREN = '000000000'; // inventé
const TETE = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const l = (/** @type {string} */ date, /** @type {string} */ cpt, /** @type {string} */ d, /** @type {string} */ c) => ['AC', 'Achats', '1', date, cpt, 'Libellé', '', '', 'P1', date, 'Pièce', d, c, '', '', date, '', ''].join('\t');
/** FEC inventé équilibré, lignes aux dates données @param {string[]} dates */
const fec = (...dates) => Buffer.from([TETE, ...dates.flatMap((d) => [l(d, '622600', '10,00', ''), l(d, '401000', '', '10,00')])].join('\n') + '\n'); // inventé
const F = (an = 2023, plus = {}) => ({ id: `ID${an}`, nom: `${SIREN}FEC${an}1231.txt`, modifie: '2024-03-01T10:00:00Z', ...plus }); // inventé
const MATIN = new Date('2026-12-01T08:00:00Z');
const toutes = async (/** @type {ReturnType<typeof stockageMemoire>} */ s) => (await s.tranche('', 1e6)).map((x) => x.cle);

/** passage serveur : d'après la fiche, un appel = rangerFec(at, an, { entite, seul }) ; téléchargements comptés */
function serveur(o = /** @type {any} */ ({})) {
  const stock = o.stock || stockageMemoire(), faits = creerFaits(stock), vus = { telecharges: 0 };
  const appel = (/** @type {number} */ an, /** @type {any} */ plus = {}) => rangerFec('jeton', an, {
    faits, entite: 'CHELSY', siren: SIREN, seul: true, maintenant: MATIN,
    choisir: async () => (o.fichier === undefined ? F(an) : o.fichier),
    telecharger: async () => { vus.telecharges++; return o.octets || fec(`${an}0310`); }, ...plus
  });
  return { stock, faits, vus, appel };
}

// ---------- serveur : api/_compta_faits_fec.js › rangerFec ----------
test('CR1 essai : FEC 2023 jamais rangé, SIREN et année justes = jeu fec-chelsy:2023 et sa fin, rien d\'autre', async () => {
  const s = serveur();
  const r = await s.appel(2023);
  assert.deepEqual([r.ok, r.deja, r.lignes, s.vus.telecharges], [true, false, 2, 1]);
  const cles = await toutes(s.stock);
  assert.equal(cles.filter((k) => k.startsWith('fin:')).length, 1);
  assert.ok(cles.find((k) => k.startsWith('fin:fec-chelsy:2023:')));
  assert.equal(cles.filter((k) => k.startsWith('jeu:')).length, 1);
  assert.ok(cles.every((k) => !/^(jeu|fin):/.test(k) || /^(jeu|fin):fec-chelsy:2023:/.test(k)));
  const actif = await s.faits.jeuActif('fec-chelsy', 2023);
  assert.equal(actif?.valeur.version_code, VERSION_FEC_ENTITE); assert.equal(actif?.valeur.fichier.id, 'ID2023'); assert.equal(actif?.valeur.lignes, 2);
});

test('CR5 déjà rangé (même fichier, même version) : « déjà », rien téléchargé, 0 clé écrite', async () => {
  const s = serveur();
  await s.appel(2023);
  const avant = await toutes(s.stock);
  const r = await s.appel(2023, { maintenant: new Date('2026-12-02T08:00:00Z') });
  assert.deepEqual([r.ok, r.deja, r.lignes, s.vus.telecharges], [true, true, 2, 1]);
  assert.deepEqual(await toutes(s.stock), avant);
});

test('CR6 seul=1 : jeu actif venu d\'un AUTRE fichier (autre id ou autre date) = refus avant téléchargement, aucune nouvelle fin', async () => {
  for (const autre of [{ id: 'AUTRE' }, { modifie: '2025-01-01T00:00:00Z' }, { modifie: undefined }]) {
    const s = serveur();
    await s.appel(2023);
    const avant = await toutes(s.stock), actif = await s.faits.jeuActif('fec-chelsy', 2023);
    const r = await s.appel(2023, { choisir: async () => F(2023, autre), maintenant: new Date('2026-12-02T08:00:00Z') });
    assert.equal(r.ok, false); assert.match(String(r.erreur), /déjà rangé depuis un autre fichier : à regarder/);
    assert.equal(s.vus.telecharges, 1, 'rien téléchargé au 2e appel');
    assert.deepEqual(await toutes(s.stock), avant);
    assert.deepEqual(await s.faits.jeuActif('fec-chelsy', 2023), actif);
  }
});

test('CR18 seul=1 : même fichier (id et date) mais version_code différente = refusé comme un autre fichier', async () => {
  const s = serveur(), f = F(2023);
  const v = { version_code: 'fec-entite-ancienne', fichier: { id: f.id, modifie: f.modifie }, lignes: 2 }, k = cleJeu('fec-chelsy', 2023, v); // inventé
  await s.faits.ajouter([[k, v], [cleFin('fec-chelsy', 2023, new Date('2026-01-01T00:00:00Z')), { jeu: k }]]);
  const avant = await toutes(s.stock);
  const r = await s.appel(2023);
  assert.equal(r.ok, false); assert.match(String(r.erreur), /à regarder/);
  assert.equal(s.vus.telecharges, 0); assert.deepEqual(await toutes(s.stock), avant);
});

test('CR15 passage ordinaire (sans seul) : un autre fichier remplace comme avant (comportement inchangé)', async () => {
  const s = serveur();
  await s.appel(2023, { seul: false });
  const r = await s.appel(2023, { seul: false, choisir: async () => F(2023, { id: 'AUTRE' }), maintenant: new Date('2026-12-02T08:00:00Z') });
  assert.deepEqual([r.ok, r.deja], [true, false]);
  assert.equal((await s.faits.jeuActif('fec-chelsy', 2023))?.valeur.fichier.id, 'AUTRE');
});

test('CR13 FEC d\'une autre société : SIREN du nom différent, ou absent de la config = rien téléchargé ni écrit, avec ou sans seul', async () => {
  for (const seul of [true, false]) {
    const s = serveur({ fichier: F(2023, { nom: `111111111FEC20231231.txt` }) }); // inventé
    const r = await s.appel(2023, { seul });
    assert.equal(r.ok, false); assert.match(String(r.erreur), /FEC d'une autre société \(SIREN du nom\)/);
    const sans = serveur();
    const r2 = await sans.appel(2023, { seul, siren: null });
    assert.equal(r2.ok, false); assert.match(String(r2.erreur), /SIREN de l'entité absent de la config/);
    for (const x of [s, sans]) { assert.equal(x.vus.telecharges, 0); assert.deepEqual(await toutes(x.stock), []); }
  }
  // nom sans SIREN en tête (jamais servi par choisirFecEntite, motif à 9 chiffres) : refusé aussi
  const t = serveur({ fichier: F(2023, { nom: 'FEC20231231.txt' }) });
  assert.match(String((await t.appel(2023)).erreur), /autre société/);
});

test('CR13 SIREN lu dans config/journal-entites.json › pieces.<E>.jur.siren_entite (aucun SIREN dans le code)', async () => {
  const vrai = String(JOURNAL.pieces.CHELSY.jur.siren_entite);
  assert.match(vrai, /^\d{9}$/);
  const pris = await rangerFec('j', 2023, { faits: creerFaits(stockageMemoire()), entite: 'CHELSY', choisir: async () => F(2023, { nom: `${vrai}FEC20231231.txt` }), telecharger: async () => fec('20230310'), maintenant: MATIN });
  assert.equal(pris.ok, true);
  const refuse = await rangerFec('j', 2023, { faits: creerFaits(stockageMemoire()), entite: 'CHELSY', choisir: async () => F(2023), telecharger: async () => { throw new Error('jamais'); } });
  assert.equal(refuse.ok, false);
  assert.doesNotMatch(lire('api/_compta_faits_fec.js'), /\d{9}/, 'aucun SIREN écrit dans le code');
});

test('CR14 FEC d\'une autre année sous le nom demandé = rien écrit ; premier exercice long (fin dans l\'année) accepté', async () => {
  const s = serveur({ octets: fec('20220310', '20221231') });
  const r = await s.appel(2023);
  assert.equal(r.ok, false); assert.match(String(r.erreur), /lignes hors de l'exercice demandé/);
  assert.deepEqual(await toutes(s.stock), []);
  const t = serveur({ octets: fec('20240105') });
  assert.match(String((await t.appel(2023)).erreur), /hors de l'exercice/);
  const long = serveur({ octets: fec('20221115', '20231231') });
  assert.equal((await long.appel(2023)).ok, true);
});

test('CR3 FEC absent : réponse absent, rien écrit', async () => {
  const s = serveur({ fichier: null });
  const r = await s.appel(2019);
  assert.deepEqual([r.ok, r.absent], [false, true]); assert.deepEqual(await toutes(s.stock), []);
});

test('CR4 FEC mal nommé (« FEC <an> » hors motif) = « à vérifier », rien écrit', async () => {
  const s = serveur();
  const r = await s.appel(2023, { choisir: (/** @type {string} */ at, /** @type {number} */ an) => choisirFecEntite(at, an, 'CHELSY', { dossiers: async () => ['2026-01 - Archive comptable FEC'], lister: async () => [{ nom: 'FEC 2023 copie.txt', id: 'x' }], existe: async () => true }) });
  assert.equal(r.ok, false); assert.match(String(r.erreur), /à vérifier/); assert.deepEqual(await toutes(s.stock), []);
});

test('CR9 année < 2000 refusée par le serveur aussi', async () => {
  await assert.rejects(() => serveur().appel(1999), /année illisible/);
});

test('CR10 op=fecfaits réservée aux robots compta de main ; seul=1 ne change rien au contrôle ; la route passe seul à rangerFec', () => {
  const REF = (/** @type {string} */ wf, b = 'main') => `x/y/.github/workflows/${wf}@refs/heads/${b}`;
  assert.equal(opAutorisee('fecfaits', REF('compta-journal.yml')), true);
  for (const r of [REF('compta-journal.yml', 'claude/x'), REF('compta-garde.yml'), REF('recette.yml'), REF('surveillance.yml'), '']) assert.equal(opAutorisee('fecfaits', r), false, r);
  const route = lire('api/compta.js'), i403 = route.indexOf("'fecfaits', 'piecesentite'"), iRang = route.indexOf("if (op === 'fecfaits'");
  assert.ok(i403 > 0 && iRang > i403, 'contrôle du robot avant le rangement');
  assert.match(route, /if \(op === 'fecfaits' && req\.method === 'POST'\)[^\n]*rangerFec\(at, Number\(u\.get\('an'\)\), \{ \.\.\.\(u\.get\('entite'\) \? \{ entite: String\(u\.get\('entite'\)\) \} : \{\}\), \.\.\.\(u\.get\('seul'\) === '1' \? \{ seul: true \} : \{\}\) \}\)/);
});

// ---------- robot : compta/preuves/fec-seul.mjs ----------
test('CR7 CR9 CR17 plage : bornes, forme, saisie piégée ; refus avant tout appel', () => {
  assert.deepEqual(lirePlage('2023', 2026), { annees: [2023] });
  assert.deepEqual(lirePlage('2016-2022', 2026), { annees: [2016, 2017, 2018, 2019, 2020, 2021, 2022] });
  assert.deepEqual(lirePlage('2025', 2026), { annees: [2025] });
  assert.equal(MAX_ANNEES, 10);
  assert.deepEqual(lirePlage('2014-2023', 2026).annees?.length, 10);
  for (const x of ['2023-2016', '2O23', '2016-2023-2024', '', ' 2023', '2023 ', '2023\n', '2023; rm -rf /', '$(id)', '2023`x`', '2013-2023', '1999', '1999-2001', '2026', '2027', '2025-2026', '٢٠٢٣']) {
    const r = lirePlage(x, 2026);
    assert.ok(r.erreur && !r.annees, JSON.stringify(x));
    assert.ok(!String(r.erreur).includes(x) || x === '', 'saisie jamais recopiée');
  }
});

test('CR8 CR20 entité inconnue, mal tapée, LMNP ; autre choix du robot = refus', () => {
  const ok = controlerSaisie({ plage: '2023', entite: 'CHELSY', autre: 'non' }, 2026);
  assert.deepEqual(ok, { entite: 'CHELSY', annees: [2023] });
  for (const entite of ['chelsy', 'CHELSI', '', 'LMNP', 'CHELSY ', '__proto__', 'toString']) assert.ok(controlerSaisie({ plage: '2023', entite, autre: 'non' }, 2026).erreur, entite);
  for (const autre of ['oui', '', 'x']) assert.match(String(controlerSaisie({ plage: '2023', entite: 'CHELSY', autre }, 2026).erreur), /seul/, autre);
  assert.ok(controlerSaisie({ plage: '2023-2016', entite: 'CHELSY', autre: 'non' }, 2026).erreur);
  for (const e of Object.keys(JOURNAL.fec)) assert.ok(!controlerSaisie({ plage: '2023', entite: e, autre: 'non' }, 2026).erreur, e);
});

test('CR17 contrôle de la saisie en ligne de commande (étape de refus) : code 1, saisie jamais recopiée ; juste = code 0', () => {
  const lancer = (/** @type {Record<string, string>} */ env) => spawnSync(process.execPath, ['compta/preuves/fec-seul.mjs', '--controle'], { encoding: 'utf8', env: { PATH: process.env.PATH, TZ: 'Europe/Paris', ...env } });
  for (const FEC_SEUL of ['2023; rm -rf /', '$(id)', '2023`x`', '2023\nx', '2023-2016']) {
    const r = lancer({ FEC_SEUL, ENTITE: 'CHELSY', AUTRE_CHOIX: 'non' });
    assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /::error::FEC seul/); assert.ok(!(r.stdout + r.stderr).includes('rm -rf') && !(r.stdout + r.stderr).includes('$(id)'));
  }
  assert.equal(lancer({ FEC_SEUL: '2023', ENTITE: 'CHELSY', AUTRE_CHOIX: 'oui' }).status, 1);
  assert.equal(lancer({ FEC_SEUL: '2023', ENTITE: 'chelsy', AUTRE_CHOIX: 'non' }).status, 1);
  const bon = lancer({ FEC_SEUL: '2023', ENTITE: 'CHELSY', AUTRE_CHOIX: 'non' });
  assert.equal(bon.status, 0, bon.stdout + bon.stderr);
  // passage lui-même : saisie refusée = aucun appel (aucun jeton ni adresse fournis : un appel planterait autrement)
  const p = spawnSync(process.execPath, ['compta/preuves/fec-seul.mjs', '--entite=CHELSY', '--annees=2023-2016'], { encoding: 'utf8', env: { PATH: process.env.PATH, TZ: 'Europe/Paris' } });
  assert.equal(p.status, 1); assert.match(p.stdout, /::error::FEC seul/); assert.doesNotMatch(p.stdout, /FEC CHELSY \d{4}/);
});

/** faux appel à l'appli : réponse par année @param {Record<number, any>} rep */
function robot(rep) {
  /** @type {[string, any][]} */ const appels = []; /** @type {string[]} */ const dits = [];
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    appels.push([q, corps]);
    const an = Number(/an=(\d{4})/.exec(q)?.[1]), r = an in rep ? rep[an] : { ok: true, lignes: 4, deja: false };
    if (r instanceof Error) throw r;
    return r;
  };
  return { appels, dits, lancer: (/** @type {number[]} */ annees) => rangerPlage('CHELSY', annees, appel, (m) => dits.push(m)) };
}

test('CR1 CR2 un appel POST op=fecfaits&seul=1 par année, ordre croissant, corps {} ; une ligne par année ; vert', async () => {
  const r = robot({});
  assert.equal(await r.lancer([2023]), 0);
  assert.deepEqual(r.appels, [['op=fecfaits&an=2023&entite=CHELSY&seul=1', {}]]);
  assert.deepEqual(r.dits, ['FEC CHELSY 2023 : 4 lignes']);
  const p = robot({});
  assert.equal(await p.lancer([2016, 2017, 2018, 2019, 2020, 2021, 2022]), 0);
  assert.deepEqual(p.appels.map(([q]) => q), [2016, 2017, 2018, 2019, 2020, 2021, 2022].map((a) => `op=fecfaits&an=${a}&entite=CHELSY&seul=1`));
  assert.equal(p.dits.length, 7);
});

test('CR5 déjà rangé : dit « déjà rangé, rien relu », vert', async () => {
  const r = robot({ 2024: { ok: true, deja: true, lignes: 9, ecrites: 0 } });
  assert.equal(await r.lancer([2023, 2024]), 0);
  assert.equal(r.dits[1], 'FEC CHELSY 2024 : 9 lignes (déjà rangé, rien relu)');
});

test('CR3 CR4 CR6 CR13 CR14 année absente ou refusée : dite, les autres continuent, rouge à la fin', async () => {
  const r = robot({ 2017: { ok: false, absent: true, erreur: 'FEC de l\'année absent du dossier des échanges comptables' }, 2018: { ok: false, erreur: 'FEC à vérifier : un fichier porte ce nom et cette année, hors du motif attendu' }, 2019: { ok: false, erreur: 'déjà rangé depuis un autre fichier : à regarder, rien écrit' } });
  assert.equal(await r.lancer([2016, 2017, 2018, 2019, 2020]), 1);
  assert.equal(r.appels.length, 5);
  assert.ok(r.dits.includes('::error::FEC CHELSY 2017 : absent du dossier'));
  assert.ok(r.dits.some((d) => d.startsWith('::error::FEC CHELSY 2018 : non rangée : FEC à vérifier')));
  assert.ok(r.dits.some((d) => d.startsWith('::error::FEC CHELSY 2019 : non rangée : déjà rangé depuis un autre fichier')));
  assert.match(r.dits[r.dits.length - 1], /^::error::FEC seul CHELSY : 2 rangée\(s\), 0 déjà rangée\(s\), 3 en échec, 0 non tentée\(s\)$/);
});

test('panne réponse illisible : année en échec (jamais « rangé »), suite tentée, rouge', async () => {
  for (const mauvaise of [null, {}, { ok: 'oui' }, { ok: true }, { ok: true, lignes: -1 }, { ok: true, lignes: '4' }, { ok: false, erreur: 'réponse illisible (500)' }]) {
    const r = robot({ 2020: mauvaise });
    assert.equal(await r.lancer([2020, 2021]), 1, JSON.stringify(mauvaise));
    assert.equal(r.appels.length, 2); assert.match(r.dits[0], /^::error::FEC CHELSY 2020 : non rangée/);
  }
});

test('CR19 réponse 504 ou coupure de délai : arrêt de la plage aussitôt, suivantes « non tentées », rouge', async () => {
  const coupe = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
  const entetes = Object.assign(new Error('fetch failed'), { cause: { code: 'UND_ERR_HEADERS_TIMEOUT' } });
  for (const panne of [{ ok: false, erreur: 'HTTP 504' }, { ok: false, erreur: 'réponse illisible (504)' }, coupe, entetes]) {
    const r = robot({ 2018: panne });
    assert.equal(await r.lancer([2016, 2017, 2018, 2019, 2020]), 1);
    assert.deepEqual(r.appels.map(([q]) => Number(/an=(\d+)/.exec(q)?.[1])), [2016, 2017, 2018]);
    assert.ok(r.dits.some((d) => /^::error::FEC CHELSY 2018 : coupé/.test(d)));
    assert.ok(r.dits.includes('::error::FEC CHELSY 2019 : non tentée') && r.dits.includes('::error::FEC CHELSY 2020 : non tentée'));
    assert.match(r.dits[r.dits.length - 1], /2 rangée\(s\), 0 déjà rangée\(s\), 1 en échec, 2 non tentée\(s\)/);
  }
});

test('panne service saturé (coupure réseau après les relances d\'appli()) : année en échec, suivantes tentées, rouge', async () => {
  const r = robot({ 2017: new Error('fetch failed'), 2018: { ok: false, erreur: 'HTTP 503' }, 2019: { ok: false, erreur: 'HTTP 402' } });
  assert.equal(await r.lancer([2016, 2017, 2018, 2019, 2020]), 1);
  assert.equal(r.appels.length, 5);
  assert.ok(r.dits.some((d) => d.startsWith('::error::FEC CHELSY 2017 : non rangée')));
});

test('journal public : aucun montant ni suite de chiffres venue de l\'appli', async () => {
  const r = robot({ 2016: { ok: false, erreur: 'total 1 234,56 compte 123456789' } }); // inventé
  await r.lancer([2016]);
  assert.ok(r.dits.every((d) => !/1 234,56|123456789/.test(d)), r.dits.join('|')); // inventé
});

test('CR11 CR12 appel par appli() de charger.mjs (garde-fou, octets comptés, relances) ; seul op : fecfaits, permis au Journal de banque', () => {
  const s = lire('compta/preuves/fec-seul.mjs');
  assert.match(s, /import \{ appli, sansChiffre \} from '\.\/charger\.mjs'/);
  assert.match(s, /appel = appli/);
  assert.deepEqual([...new Set([...s.matchAll(/op=([a-z]+)/g)].map((m) => m[1]))], ['fecfaits']);
  assert.equal(opAutorisee('fecfaits', 'x/y/.github/workflows/compta-journal.yml@refs/heads/main'), true);
  assert.doesNotMatch(s, /process\.env\.GARDE_COMPTA/, 'le garde-fou reste celui d\'appli()');
  assert.match(lire('compta/preuves/charger.mjs'), /relancable = [^\n]*fecfaits/);
});

// ---------- workflow : .github/workflows/compta-journal.yml ----------
const Y = lire('.github/workflows/compta-journal.yml').split('\n  # lot nuit-legere-1')[0]; // la tâche de nuit : tests/nuit-legere-1.test.js
const ETAPES = Y.slice(Y.indexOf('    steps:')).split(/\n {6}- /).slice(1);
const nom = (/** @type {string} */ e) => (/^name: (.*)$/m.exec(e) || /^uses: (.*)$/m.exec(e) || [])[1] || e.slice(0, 40);
const si = (/** @type {string} */ e) => (/(?:^|\n {8})if: (.*)/.exec(e) || [])[1] || null;

/** Évalue un « if: » comme GitHub (entrées en texte, étapes sautées = sorties vides). */
function tourne(/** @type {string | null} */ cond, /** @type {Record<string, string>} */ inputs, /** @type {Record<string, Record<string, string>>} */ sorties) {
  if (!cond) return true;
  const e = cond.replace(/^\$\{\{ (.*) \}\}$/, '$1').replace(/always\(\)/g, 'true').replace(/!cancelled\(\)/g, 'true').replace(/ == /g, ' === ').replace(/ != /g, ' !== ');
  const steps = new Proxy({}, { get: (_, id) => ({ outputs: new Proxy({}, { get: (__, k) => (sorties[String(id)] || {})[String(k)] ?? '' }) }) });
  return Boolean(new Function('inputs', 'steps', `return (${e})`)(new Proxy(inputs, { get: (o, k) => o[String(k)] ?? '' }), steps));
}

test('CR15 CR17 entrée fec_seul : 8 entrées, passée par env: seulement, jamais dans une commande', () => {
  assert.match(Y, /\n {6}fec_seul:\n {8}description: [^\n]+\n {8}required: false\n/);
  assert.equal((Y.slice(Y.indexOf('inputs:'), Y.indexOf('permissions:')).match(/^ {6}[a-z_]+:$/gm) || []).length, 8);
  assert.doesNotMatch(Y, /run:[^\n]*inputs\.fec_seul/);
  assert.doesNotMatch(Y, /run:[^\n]*\$\{\{/);
  assert.equal((Y.match(/FEC_SEUL: \$\{\{ inputs\.fec_seul \}\}/g) || []).length, 2);
});

test('CR16 titre du passage « · FEC <plage> », distinct du passage ordinaire de la même société (alertes séparées)', () => {
  const ligne = (/** @type {string} */ c) => (new RegExp(`^${c}: (.*)$`, 'm').exec(Y) || [])[1] || '';
  const titre = (/** @type {Record<string, string>} */ choix) => ligne('run-name').replace(/\$\{\{(.*?)\}\}/g, (_, e) => String(new Function('github', 'inputs', 'format', `return (${e})`)({ workflow: ligne('name') }, new Proxy(choix, { get: (o, k) => o[String(k)] ?? null }), (/** @type {string} */ t, /** @type {string} */ v) => t.replace('{0}', v)) ?? ''));
  assert.equal(titre({ entite: 'CHELSY', fec_seul: '2023', charger: 'non' }), 'Journal de banque (compta) · CHELSY · FEC 2023');
  assert.equal(titre({ entite: 'CHELSY', fec_seul: '2016-2022', charger: 'non' }), 'Journal de banque (compta) · CHELSY · FEC 2016-2022');
  assert.equal(titre({ entite: 'CHELSY', charger: 'non' }), 'Journal de banque (compta) · CHELSY');
  assert.equal(titre({ entite: 'CHELSY', fec_seul: '', charger: 'non' }), 'Journal de banque (compta) · CHELSY');
  assert.equal(titre({}), 'Journal de banque (compta)');
});

test('CR17 CR20 étape de refus juste après « Garde-fou », avant le secours et le recalcul ; contrôle par regex fixe', () => {
  const i = ETAPES.findIndex((e) => /garde-fou\.mjs debut-compta/.test(e));
  const r = ETAPES[i + 1];
  assert.match(r, /^name: FEC seul, saisie contrôlée/);
  assert.match(r, /\n {8}if: inputs\.fec_seul != ''\n/);
  assert.match(r, /\n {8}run: node compta\/preuves\/fec-seul\.mjs --controle$/m);
  for (const c of ["inputs.depuis_la_base == 'oui'", "inputs.par_le_secours == 'oui'", "inputs.charger == 'oui'", "inputs.date != ''", "inputs.an != ''", "inputs.comparer != ''"]) assert.ok(r.includes(c), c);
  assert.ok(ETAPES.findIndex((e) => /secours\.mjs --pret/.test(e)) > i + 1 && ETAPES.findIndex((e) => /societe-base\.mjs/.test(e)) > i + 1);
  assert.match(lire('compta/preuves/fec-seul.mjs'), /\^\\d\{4\}\(-\\d\{4\}\)\?\$/);
});

test('CR1 CR15 étapes jouées : FEC seul = garde-fou, refus, FEC seul, compte ; passage ordinaire = mêmes étapes qu\'avant', () => {
  // comme GitHub : une étape rouge saute les étapes suivantes sans always() ; l'étape de refus est rouge si controlerSaisie refuse
  const avecFec = (/** @type {Record<string, string>} */ inputs) => {
    const autre = ['depuis_la_base', 'par_le_secours', 'charger'].some((k) => inputs[k] === 'oui') || ['date', 'an', 'comparer'].some((k) => (inputs[k] || '') !== '') ? 'oui' : 'non';
    let rouge = false; /** @type {string[]} */ const jouees = [];
    for (const e of ETAPES) {
      const c = si(e);
      if ((rouge && !/always\(\)|cancelled\(\)/.test(String(c))) || !tourne(c, inputs, {})) continue;
      jouees.push(nom(e));
      if (/fec-seul\.mjs --controle/.test(e) && controlerSaisie({ plage: inputs.fec_seul, entite: inputs.entite, autre }, 2026).erreur) rouge = true;
    }
    return { jouees, rouge };
  };
  const sans = (/** @type {string[]} */ l) => l.filter((n) => !/^actions\/(checkout|setup-node)/.test(n));
  const bon = avecFec({ fec_seul: '2023', entite: 'CHELSY', charger: 'non', depuis_la_base: 'non', par_le_secours: 'non' });
  assert.deepEqual([sans(bon.jouees), bon.rouge], [['Garde-fou (place restante dans les offres gratuites)', 'FEC seul, saisie contrôlée avant tout appel', 'FEC seul d\'une entité, en ajout seul', 'Compter ce passage'], false]);
  // CR20 et saisie refusée : rouge à l'étape de refus, rien d'autre ne part (secours, recalcul, FEC seul compris), le compte reste
  for (const inputs of [{ fec_seul: '2023', entite: 'CHELSY', depuis_la_base: 'oui' }, { fec_seul: '2023', entite: 'CHELSY', par_le_secours: 'oui' }, { fec_seul: '2016-2022', entite: 'CHELSY', charger: 'oui', depuis_la_base: 'oui', par_le_secours: 'oui', date: '2026-01-01' }, { fec_seul: '2023; rm -rf /', entite: 'CHELSY' }, { fec_seul: '2023', entite: 'chelsy' }, { fec_seul: '2023', entite: 'CHELSY', an: '2025' }]) {
    const r = avecFec(inputs);
    assert.deepEqual([sans(r.jouees), r.rouge], [['Garde-fou (place restante dans les offres gratuites)', 'FEC seul, saisie contrôlée avant tout appel', 'Compter ce passage'], true], JSON.stringify(inputs));
  }
  // la nouvelle étape « FEC seul » ne reçoit pas DATE, ne lance que fec-seul.mjs avec l'entité et la plage
  const f = ETAPES.find((e) => /^name: FEC seul d'une entité/.test(e)) || '';
  assert.doesNotMatch(f, /DATE|inputs\.date|--date/);
  assert.match(f, /\n {8}run: node compta\/preuves\/fec-seul\.mjs --entite="\$ENTITE" --annees="\$FEC_SEUL"$/m);
  assert.equal(ETAPES.indexOf(f), ETAPES.findIndex((e) => /fec-seul\.mjs --controle/.test(e)) + 1, 'juste après l\'étape de refus');
  // passage ordinaire : chaque condition, sans « && inputs.fec_seul == '' », donne la même chose qu'avant (nuit, à la main, secours, base)
  const ordinaires = [{}, { entite: 'FCI', an: '2025', charger: 'oui' }, { entite: 'CHELSY', depuis_la_base: 'oui' }, { par_le_secours: 'oui' }, { entite: 'LMNP', date: '2026-01-01' }];
  for (const inputs of ordinaires) for (const sorties of [{}, { annee: { an: '2025' }, juger: { memoire: 'oui' } }]) {
    for (const e of ETAPES) {
      const c = si(e), avant = c && c.replace(/ && inputs\.fec_seul == ''/, '').replace(/^inputs\.fec_seul == ''$/, '');
      assert.equal(tourne(c, inputs, sorties), tourne(avant || null, inputs, sorties), `${nom(e)} ${JSON.stringify(inputs)}`);
    }
  }
  // chaque étape ordinaire porte inputs.fec_seul == '' (hors checkout, node, garde-fou, compte, et la mémoire gardée seulement après « Juger »),
  // sauf le secours et le recalcul : jamais always(), placés après l'étape de refus qui refuse leur choix avec le FEC seul (tests/secours.test.js
  // et tests/societes-base.test.js lisent leur condition telle quelle)
  const refus = ETAPES.findIndex((e) => /fec-seul\.mjs --controle/.test(e));
  for (const e of ETAPES) {
    if (/^uses: actions\/(checkout|setup-node)|garde-fou\.mjs|compte-compta|^name: FEC seul/.test(e)) continue;
    if (/secours\.mjs --pret|societe-base\.mjs/.test(e)) { assert.ok(ETAPES.indexOf(e) > refus); assert.match(String(si(e)), /^inputs\.(par_le_secours|depuis_la_base) == 'oui'/); continue; }
    if (/steps\.juger\.outputs\.memoire == 'oui'/.test(e)) { assert.match(ETAPES.find((x) => /\n {8}id: juger\n/.test(x)) || '', /\n {8}if: [^\n]*inputs\.fec_seul == ''/); continue; }
    assert.match(e, /(?:^|\n {8})if: [^\n]*inputs\.fec_seul == ''/, nom(e));
  }
});

test('tests existants : DATE reste passée 6 fois, aucune à l\'étape FEC seul (tests/annee-en-cours.test.js inchangé)', () => {
  assert.equal((Y.match(/DATE: \$\{\{ inputs\.date \}\}/g) || []).length, 6);
});
