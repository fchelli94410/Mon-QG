// Lot societes-base (24/12/2026, docs/lancements/LOT-societes-base.json) : passage du robot « Journal de banque » d'une société depuis la base,
// sans OneDrive. Données INVENTÉES (dépôt public) ; réglages du dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { codeRefuse, jeuxAttendus, preparerSociete } from '../api/_compta_societe_base.js';
import { appelReseau, passageSociete, refusDeLancer } from '../compta/preuves/societe-base.mjs';
import { appli } from '../compta/preuves/charger.mjs';
import { journalEntite } from '../compta/preuves/pieces-entite.mjs';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { rangerFec } from '../api/_compta_faits_fec.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { rangerOuvertureEntite } from '../api/_compta_ouverture_entite.js';
import { rangerFormeFec } from '../api/_compta_fec_forme.js';
import { rangerLiasseEntite } from '../api/_compta_liasse_entite.js';
import { configReleves, rangerClassementEntite } from '../api/_compta_faits_releves.js';
import { comptesDe } from '../api/_compta_journal.js';
import { REGLES_JEU_RELEVES, VERSION_RELEVES } from '../compta/faits/releves.js';
import { reglesDe } from '../compta/faits/banque-entite.js';
import compta from '../api/compta.js';
import { DEPOT } from '../api/_config.js';
import { ACCES_COMPTA, opAutorisee } from '../api/_compta_acces.js';

const req = createRequire(import.meta.url), JOURNAL = req('../config/journal-entites.json');
const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AN = 2029, CODE = 'c'.repeat(64), MATIN = new Date('2026-01-01T06:00:00Z'), SOIR = new Date('2026-01-02T06:00:00Z');
const SOCIETES = Object.keys(JOURNAL.fec).filter((e) => JOURNAL.fec[e].journal !== false), SHA_R = 'a'.repeat(64);
const avecInventaire = /** @type {string} */ (SOCIETES.find((e) => (reglesDe(e) || {}).inventaire));
const FEC = ['JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate', 'CompteNum', 'CompteLib', 'CompAuxNum', 'CompAuxLib', 'PieceRef', 'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'EcritureLet', 'DateLet', 'ValidDate', 'Montantdevise', 'Idevise'].join('\t')
  + '\n' + [['101300', 'CAPITAL', '0,00', '10,00'], ['512000', 'BANQUE', '10,00', '0,00']].map(([c, l, d, k]) => ['AN', 'AN', '1', '20280101', c, l, '', '', 'P1', '20280101', 'A NOUVEAU', d, k, '', '', '20281231', '', ''].join('\t')).join('\n'); // inventé
/** grand livre avec une écriture dans chaque journal du cabinet que l'inventaire réglé lit */
const JOURNAUX = (() => { const j = ((reglesDe(avecInventaire) || {}).inventaire || {}).journaux; return Array.isArray(j) ? j.map((x) => (typeof x === 'string' ? x : x.code)) : Object.keys(j || {}); })();
const GL = ['Compte 101300                 CAPITAL', '01/01/2029 0001   AN    A nouveau                         C               10,00         -10,00', `${' '.repeat(59)}${'Total'.padEnd(20)}${''.padStart(15)}${'10,00'.padStart(26)}${'-10,00'.padStart(17)}`,
  ...['622600                 HONORAIRES', '408100                 FACTURES'].flatMap((c, n) => [`Compte ${c}`, ...JOURNAUX.map((j, i) => `31/12/2029 000${i + 2}   ${j}    Provision fictive                 ${' '.repeat(20)}5,00          ${n ? '-' : ''}${(i + 1) * 5},00`),
    `${' '.repeat(59)}${'Total'.padEnd(20)}${(n ? '' : `${JOURNAUX.length * 5},00`).padStart(15)}${(n ? `${JOURNAUX.length * 5},00` : '').padStart(26)}${`${n ? '-' : ''}${JOURNAUX.length * 5},00`.padStart(17)}`])].join('\n'); // inventé

/** relevés, FEC, grand livre et jeux réglés d'une société, comme après un passage complet @param {string} E */
async function apresComplet(E, plus = /** @type {Record<string, any>} */ ({})) {
  const stock = stockageMemoire(), faits = creerFaits(stock), pdf = Buffer.from('%PDF inventé');
  const poser = async (/** @type {string} */ nom, /** @type {number} */ an, /** @type {any} */ v, quand = MATIN) => { const k = cleJeu(nom, an, v); await faits.ajouter([[k, v], [cleFin(nom, an, quand), { jeu: k }]]); };
  const f = await rangerFec('jeton', AN - 1, { faits, entite: E, choisir: async () => ({ id: 'F', nom: 'x.txt', modifie: 'm' }), telecharger: async () => Buffer.from(FEC), maintenant: MATIN });
  assert.ok(f.ok, JSON.stringify(f));
  for (const x of jeuxAttendus(E, AN)) {
    if (x.nom.startsWith('fec-') || x.nom.startsWith('gl-')) continue;
    if (Object.hasOwn(plus, x.nom) && plus[x.nom] === null) continue;
    const v = x.nom.startsWith('releves-') ? { version_code: x.version, regles_jeu: REGLES_JEU_RELEVES, config: configReleves(comptesDe(E)), complet: true, comptes: comptesDe(E).map((c) => ({ compte: c.id, releves: [] })), docs: [{ doc: `doc:${SHA_R}:${VERSION_RELEVES}`, compte: comptesDe(E)[0].id }] }
      : { version_code: x.version, ...(x.motif === undefined ? {} : { motif: x.motif }), complet: false, docs: [], cases: {}, factures: [], a_prouver: [], pieces: [] };
    await poser(x.nom, x.an, { ...v, ...(plus[x.nom] || {}) });
  }
  const d = { faits, lister: async () => [{ nom: `${AN} - Grand livre - X.pdf`, id: 'G' }], telecharger: async () => pdf, maintenant: MATIN, reglages: { dossier: 'x', motif: /./ } };
  await rangerPiecesEntite('j', AN, E, 'gl', {}, d);
  const g = await rangerPiecesEntite('j', AN, E, 'gl', { pieces: [{ id: 'G', empreinte: createHash('sha256').update(pdf).digest('hex'), texte: GL }] }, d);
  assert.ok(g.ok, JSON.stringify(g));
  const journal = async () => new Map([[SHA_R, { releve: {}, lignes: [{ rang: 1, date_op: `${AN}-02-10`, montant: -4200, libelle: 'PRLV FICTIF' }] }]]); // inventé
  const classement = (/** @type {number} */ an, /** @type {string} */ e, /** @type {any} */ o) => rangerClassementEntite(an, e, { ...o, autres: async () => [] });
  /** @type {string[]} */ const ecrits = [];
  const espion = { ...faits, ajouter: async (/** @type {[string, any][]} */ p) => { ecrits.push(...p.map(([k]) => k)); return faits.ajouter(p); } };
  return { faits, poser, ecrits, inventaire: g.inventaire, options: { faits: espion, porte: async () => ({}), code: () => CODE, journal, classement, maintenant: SOIR } };
}
const demander = (/** @type {string} */ E, /** @type {any} */ b, code = CODE, plus = {}) => preparerSociete({ an: AN, entite: E, code }, { ...b.options, ...plus });

test('préparation : chaque société réglée passe depuis la base ; inventaire égal à celui du passage complet, 2e demande sans rien de nouveau', async () => {
  assert.ok(SOCIETES.length >= 2 && avecInventaire);
  for (const E of SOCIETES) {
    const b = await apresComplet(E), ancien = `classement-${E.toLowerCase()}`;
    await b.poser(ancien, AN, { regle: 'classement d’avant le changement de règle', lignes: [] });
    const r = await demander(E, b);
    assert.ok(r.ok, `${E} ${JSON.stringify(r)}`);
    assert.equal(r.jeux, jeuxAttendus(E, AN).length);
    assert.equal(r.ranges[`gl-${E.toLowerCase()} ${AN}`], '2026-01-01');
    assert.ok(r.classement.ok, JSON.stringify(r.classement)); assert.equal(r.classement.lignes, 1);
    assert.deepEqual(r.inventaire && { ok: r.inventaire.ok, compteurs: r.inventaire.compteurs }, b.inventaire ? { ok: b.inventaire.ok, compteurs: b.inventaire.compteurs } : null);
    if (E === avecInventaire) assert.equal(r.inventaire.ecrites, 0, 'même inventaire : rien de nouveau');
    assert.ok(b.ecrits.some((k) => k.startsWith(`jeu:${ancien}:`)));
    assert.equal(/** @type {any} */ (await b.faits.jeuActif(ancien, AN)).valeur.lignes.length, 1, 'le classement neuf remplace l’ancien');
    b.ecrits.length = 0;
    assert.ok((await demander(E, b)).ok);
    assert.deepEqual(b.ecrits, [], 'mêmes jeux : rien d’écrit');
  }
});

test('refus au début, sans rien écrire : code, sauvegarde, société, jeu absent, autre version, autre motif, comptes, relevés, faits partiels', async () => {
  const E = avecInventaire, e = E.toLowerCase();
  const refuse = async (/** @type {any} */ b, /** @type {string} */ code, plus = {}, cle = CODE, ent = E) => { const r = await demander(ent, b, cle, plus); assert.equal(r.ok, false, code); assert.equal(r.code, code); assert.deepEqual(b.ecrits, [], code); return r; };
  const b = await apresComplet(E);
  await refuse(b, 'code-different', {}, 'd'.repeat(64));
  await refuse(b, 'code-different', {}, /** @type {any} */ (null));
  await refuse(b, 'code-inconnu', { code: () => { throw new Error('absent'); } });
  await refuse(b, 'sauvegarde-ancienne', { porte: async () => { throw new Error('trop vieille'); } });
  for (const x of ['LMNP', 'INCONNUE', '', 'a b']) await refuse(b, 'societe-sans-reglage', {}, CODE, x);
  await refuse(b, 'releve-absent-du-journal', { journal: async () => new Map() });
  // chaque jeu attendu, un par un : absent, puis d'une autre version ; l'entrée « factures » n'a pas d'autre garde que celle-ci
  for (const x of jeuxAttendus(E, AN)) {
    const mot = `${x.nom} ${x.an}`, fait = x.nom.startsWith('fec-') || x.nom.startsWith('gl-');
    if (!fait) assert.deepEqual((await refuse(await apresComplet(E, { [x.nom]: null }), 'jeu-absent')).jeux.includes(mot), true, mot);
    const v = await apresComplet(E), actuel = /** @type {any} */ (await v.faits.jeuActif(x.nom, x.an)).valeur;
    await v.poser(x.nom, x.an, { ...actuel, version_code: 'ancien-v0' }, SOIR);
    assert.deepEqual((await refuse(v, 'jeu-perime')).jeux, [mot]);
  }
  const doc = /** @type {any} */ (jeuxAttendus(E, AN).find((x) => x.motif !== undefined));
  await refuse(await apresComplet(E, { [doc.nom]: { motif: 'autre motif' } }), 'jeu-perime');
  await refuse(await apresComplet(E, { [`releves-${e}`]: { config: { comptes: [] } } }), 'comptes-changes');
  await refuse(await apresComplet(E, { [`releves-${e}`]: { complet: false } }), 'releves-incomplets');
  const p = await apresComplet(E), fec = /** @type {any} */ (await p.faits.jeuActif(`fec-${e}`, AN - 1)).valeur;
  await p.poser(`fec-${e}`, AN - 1, { ...fec, lignes: fec.lignes + 1 }, SOIR);
  await refuse(p, 'jeu-partiel');
  const g = await apresComplet(E), gl = /** @type {any} */ (await g.faits.jeuActif(`gl-${e}`, AN)).valeur;
  await g.poser(`gl-${e}`, AN, { ...gl, docs: [...gl.docs, gl.docs[0].replace(/^doc:[0-9a-f]{64}/, `doc:${'b'.repeat(64)}`)] }, SOIR);
  await refuse(g, 'jeu-partiel');
  // même jeu douteux que celui qui rend le passage complet rouge : deux grands livres, aucun compte, aucune écriture lue
  for (const change of [(/** @type {any} */ v) => ({ docs: [v.docs[0], v.docs[0]] }), () => ({ totaux: {} }), (/** @type {any} */ v) => ({ ecritures: { ...v.ecritures, lues: 0 } })]) {
    const x = await apresComplet(E), v = /** @type {any} */ (await x.faits.jeuActif(`gl-${e}`, AN)).valeur;
    await x.poser(`gl-${e}`, AN, { ...v, ...change(v) }, SOIR); await refuse(x, 'grand-livre-douteux');
  }
  await refuse(await apresComplet(E, { [`releves-${e}`]: { regles_jeu: 'anciennes règles' } }), 'comptes-changes');
  // inventaire en erreur : le classement n'est pas refait
  await refuse(b, 'inventaire-en-erreur', { inventaire: async () => ({ ok: false, erreurs: ['x'] }) });
});

test('chaque jeu lu par les vrais calculs est contrôlé au départ : liste comparée aux lectures, pas à elle-même', async () => {
  for (const E of SOCIETES) {
    const e = E.toLowerCase(), b = await apresComplet(E); /** @type {Set<string>} */ const lus = new Set();
    const espion = { ...b.options.faits, jeuActif: (/** @type {string} */ nom, /** @type {number} */ an) => { lus.add(`${nom} ${an}`); return b.faits.jeuActif(nom, an); } };
    const d = { faits: espion, base: async () => [], maintenant: SOIR, premiereAnnee: 2040 };
    assert.ok((await preparerSociete({ an: AN, entite: E, code: CODE }, { ...b.options, faits: espion })).ok, E);
    for (const f of [rangerOuvertureEntite, rangerJournalEntite, rangerFormeFec, rangerLiasseEntite]) await f(AN, E, d).catch(() => null);
    for (const x of [`classement-${e}`, `releves-${e}`, `gl-${e}`, `liasse-${e}`, `journal-${e}`]) assert.ok(lus.has(`${x} ${AN}`), `${x} : lecture vue`);
    const attendus = new Set(jeuxAttendus(E, AN).map((x) => `${x.nom} ${x.an}`)), regle = JOURNAL.pieces[E] || {};
    const produits = [`classement-${e}`, `inventaire-${e}`, `journal-${e}`, `journal-banque-${e}`, `fec-forme-${e}`, `liasse-appli-${e}`, `ouverture-${e}`]; // refaits par ce passage
    const presenceSeule = `fec-${e} ${AN}`; // l'ouverture regarde s'il est rangé, jamais son contenu
    const libres = [...lus].filter((x) => !attendus.has(x) && x !== presenceSeule && !produits.some((p) => x.startsWith(p + ' ')) && !(/^(dat|fac|not|sci|jur|liasse)-/.test(x) && !regle[x.split('-')[0]]));
    assert.deepEqual(libres, [], `${E} : lu sans être contrôlé`);
  }
});

const OUV = { ok: true, code: 'grand-livre-absent' };
/** réponses du serveur par opération @param {Record<string, any>} [plus] */
const serveur = (plus = {}) => {
  /** @type {any} */ const r = { societebase: { ok: true, jeux: 3, ranges: { 'gl-x 2029': '2026-01-01' }, inventaire: null, classement: { ok: true, lignes: 1, reliees: 1, aProuver: 0, sansLigne: 0 } }, ouvertureentite: OUV,
    journalentite: { ok: true, ecritures: 2, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 1, soldes: 1, refusees: 0, aProuver: 0, comptes: 2, egaux: 2, ecarts: 0, sansCause: 0, controlesOk: true },
    formefec: { ok: true, code: 'range', statut: 'forme-brouillard', ecritures: 2, lignes: 4, erreurs: {}, alertes: {}, dits: {} },
    liasseentite: { ok: true, total: 1, justes: 0, a_prouver: 1, ecarts: 0, sans_cause: 0, illisibles: 0, causes_globales: 0, journal: true, plaquette: true }, fecfaits: { ok: true, lignes: 2, deja: true }, piecesentite: { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true }, ...plus };
  /** @type {{ op: string, corps: any }[]} */ const vus = [];
  return { vus, appel: async (/** @type {string} */ q, /** @type {any} */ corps) => { const op = /^op=(\w+)/.exec(q)[1]; vus.push({ op, corps }); const x = r[op]; const v = Array.isArray(x) ? (x.length > 1 ? x.shift() : x[0]) : x; if (v instanceof Error) throw v; return v; } };
};
const SANS_INV = /** @type {string} */ (SOCIETES.find((e) => !(reglesDe(e) || {}).inventaire));
const CFG = { pieces: { [SANS_INV]: { gl: {}, liasse: {} } } };
const passer = async (plus = {}) => { const s = serveur(plus); /** @type {string[]} */ const t = []; /** @type {number[]} */ const attentes = []; const n = await passageSociete(AN, SANS_INV, { appel: s.appel, dire: (x) => t.push(x), attendre: async (ms) => attentes.push(ms), code: CODE, cfg: CFG }); return { n, texte: t.join('\n'), t, ops: s.vus.map((v) => v.op), vus: s.vus, attentes }; };
const CALCULS = ['ouvertureentite', 'journalentite', 'formefec', 'liasseentite'];

test('robot : préparation puis les mêmes calculs, dans le même ordre et avec les mêmes phrases que le passage complet ; empreinte du code partout', async () => {
  const r = await passer();
  assert.deepEqual(r.ops, ['societebase', ...CALCULS]);
  assert.ok(r.vus.every((v) => v.corps.code === CODE && Object.keys(v.corps).length === 1));
  assert.match(r.texte, /DEPUIS LA BASE, incomplet/);
  for (const x of ['relevés de banque', 'papiers', 'FEC', 'avis d’impôt', 'réglages ne sont pas vus', 'sur pièces reprises', 'gl-x 2029 (2026-01-01)']) assert.ok(r.texte.includes(x), x);
  const s = serveur(); /** @type {string[]} */ const complet = [];
  const n = await journalEntite(AN, SANS_INV, s.appel, (x) => complet.push(x), CFG);
  assert.deepEqual(s.vus.map((v) => v.op).filter((o) => CALCULS.includes(o)), CALCULS);
  assert.ok(s.vus.every((v) => v.corps.code === undefined), 'le passage complet n’envoie pas d’empreinte');
  const fin = complet.slice(complet.findIndex((x) => x.startsWith('ouverture ')));
  assert.deepEqual(r.t.slice(-fin.length), fin); assert.equal(r.n, n); assert.equal(n, 0);
});

test('robot : rouge et arrêt sur refus, classement ou journal ; rouge sans arrêt sur TVA, contrôle ou inventaire manquant ; réponse perdue redemandée deux fois', async () => {
  for (const [plus, ops] of /** @type {[any, string[]][]} */ ([
    [{ societebase: { ok: false, code: 'code-different', erreur: 'refusé (code-different)' } }, ['societebase']],
    [{ societebase: { ok: true, jeux: 1, ranges: {}, inventaire: null, classement: { ok: false, erreur: 'relevés incomplets' } } }, ['societebase']],
    [{ journalentite: { ok: false, erreur: 'refusé (code-different)' } }, ['societebase', 'ouvertureentite', 'journalentite']]])) {
    const r = await passer(plus); assert.equal(r.n, 1); assert.deepEqual(r.ops, ops); assert.deepEqual(r.attentes, [], 'refus lisible jamais redemandé');
  }
  const j = serveur(), jr = await j.appel('op=journalentite', {}), pr = await j.appel('op=societebase', {});
  assert.equal((await passer({ journalentite: { ...jr, controlesOk: false } })).n, 1);
  const tva = await passer({ societebase: { ...pr, classement: { ...pr.classement, tva: { ok: false, erreur: 'x' } } } });
  assert.equal(tva.n, 1); assert.deepEqual(tva.ops, ['societebase', ...CALCULS]);
  const perdue = { ok: false, erreur: 'réponse illisible (502)' };
  const deux = await passer({ journalentite: [perdue, new Error('fetch failed'), jr] });
  assert.equal(deux.n, 0); assert.deepEqual(deux.attentes, [30e3, 60e3]);
  const jamais = await passer({ societebase: perdue });
  assert.equal(jamais.n, 1); assert.deepEqual(jamais.ops, ['societebase', 'societebase', 'societebase']);
  assert.match((await passer({ journalentite: { ...jr, controlesOk: false } })).texte, /journal /);
  // société dont l'inventaire est réglé : absent de la réponse = rouge
  const s = serveur(); assert.equal(await passageSociete(AN, avecInventaire, { appel: s.appel, dire: () => {}, code: CODE, cfg: { pieces: {} } }), 1);
});

test('robot : coupure réseau = trois demandes en tout par opération ; le passage ordinaire garde ses trois ; cause d’un inventaire refusé écrite', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  /** @type {string[]} */ const demandes = [];
  t.mock.method(globalThis, 'fetch', async (/** @type {any} */ u) => { demandes.push(String(u)); throw new Error('fetch failed'); });
  const fini = async (/** @type {Promise<any>} */ p) => { let ok = false; p.then(() => { ok = true; }, () => { ok = true; }); for (let i = 0; i < 200 && !ok; i++) { await new Promise((r) => setImmediate(r)); t.mock.timers.tick(100e3); } assert.ok(ok, 'fini'); return demandes.splice(0).length; };
  for (const op of ['societebase', ...CALCULS]) { // vrai appel, comme lancé par le robot : la première demande est celle qui échoue
    const s = serveur(), cible = `op=${op}&`;
    const appel = async (/** @type {string} */ q, /** @type {any} */ c) => (q.startsWith(cible) ? appelReseau(q, c) : s.appel(q, c));
    assert.equal(await fini(passageSociete(AN, SANS_INV, { appel, dire: () => {}, code: CODE, cfg: CFG })), 3, op);
  }
  assert.equal(await fini(appli(`op=formefec&an=${AN}&entite=${SANS_INV}`, {})), 3, 'passage ordinaire');
  /** @type {string[]} */ const dits = [];
  const refuse = async () => ({ ok: false, code: 'inventaire-en-erreur', erreur: 'refusé (inventaire-en-erreur)', inventaire: { ok: false, erreurs: ['journal inconnu'] } });
  assert.equal(await passageSociete(AN, avecInventaire, { appel: refuse, dire: (x) => dits.push(x), code: CODE, cfg: { pieces: {} } }), 1);
  assert.ok(dits.some((x) => x.includes('ÉCART inventaire') && x.includes('journal inconnu')), dits.join(' | '));
});

test('robot : société sans plaquette réglée = liasse sautée et dite, comme au passage complet', async () => {
  const s = serveur(); /** @type {string[]} */ const t = [];
  assert.equal(await passageSociete(AN, SANS_INV, { appel: s.appel, dire: (x) => t.push(x), code: CODE, cfg: { pieces: { [SANS_INV]: { gl: {} } } } }), 0);
  assert.ok(!s.vus.some((v) => v.op === 'liasseentite')); assert.match(t.join('\n'), /liasse appli .* aucun réglage, sautée/);
});

test('robot : lancements refusés en clair', () => {
  const d = { annees: { jugees: [2029], limite: '05-31' }, jour: '2030-01-10' }, o = { an: 2029, entite: SANS_INV, charger: 'non', date: '' };
  assert.equal(refusDeLancer(o, d), null);
  for (const [plus, mot] of /** @type {[any, RegExp][]} */ ([[{ entite: '' }, /société obligatoire/], [{ entite: 'LMNP' }, /Classement/], [{ entite: 'INCONNUE' }, /sans journal réglé/], [{ charger: 'oui' }, /charger/], [{ date: '2030-02-01' }, /jour simulé/], [{ an: 2031 }, /pas encore commencé/], [{ an: NaN }, /année illisible/]])) assert.match(String(refusDeLancer({ ...o, ...plus }, d)), mot);
  assert.equal(refusDeLancer({ ...o, an: 2030 }, d), null, 'exercice en cours : accepté, journal provisoire seulement (lot provisoire-depuis-base-1)');
  // le refus est bien branché : le robot lancé pour de vrai s'arrête rouge, sans rien appeler
  const r = spawnSync(process.execPath, ['compta/preuves/societe-base.mjs', `--an=${AN}`, '--entite=LMNP'], { cwd: new URL('../', import.meta.url).pathname, encoding: 'utf8', env: { ...process.env, MONQG_URL: '', ACTIONS_ID_TOKEN_REQUEST_URL: '' } });
  assert.equal(r.status, 1); assert.match(r.stdout, /^::error::passage depuis la base refusé : société obligatoire/);
});

test('accès et réglages : robot « Journal de banque » seul, avant la demande de jeton OneDrive, empreinte différente refusée, étapes OneDrive sautées', async () => {
  assert.ok(Object.hasOwn(ACCES_COMPTA, 'societebase'));
  for (const [wf, bon] of /** @type {[string, boolean][]} */ ([['journal', true], ['classement', false], ['intermediaires', false], ['garde', false]])) assert.equal(opAutorisee('societebase', `x/y/.github/workflows/compta-${wf}.yml@refs/heads/main`), bon, wf);
  assert.equal(codeRefuse(CODE, () => CODE), null); assert.equal(codeRefuse('x', () => CODE).code, 'code-different');
  const route = lire('api/compta.js'), jeton = route.indexOf('jetonServeur(');
  for (const op of ['societebase', ...CALCULS]) { const i = route.indexOf(`if (op === '${op}'`); assert.ok(i > 0 && i < jeton, op); assert.equal(route.split(`if (op === '${op}'`).length, 2, op); }
  assert.ok(route.indexOf('codeRefuse(code)') < route.indexOf("if (op === 'journalentite'"));
  for (const op of ['fecfaits', 'piecesentite', 'releves']) assert.ok(route.indexOf(`if (op === '${op}'`) > jeton, op);
  const y = lire('.github/workflows/compta-journal.yml');
  assert.match(y, /depuis_la_base:[\s\S]*?type: choice\n\s+options: \['non', 'oui'\]\n\s+default: 'non'/);
  assert.match(y, /cancel-in-progress: false/);
  assert.match(y, /^ {8}if: inputs\.depuis_la_base == 'oui'\n {8}env:\n {10}MONQG_URL: https:\/\/[a-z.-]+ /m);
  assert.equal((y.match(/MONQG_URL:/g) || []).length, 2);
  // toute étape après l'année est soit celle « depuis la base », soit sautée par elle, soit attachée au jugement, lui-même sauté
  const etapes = y.slice(y.indexOf('GITHUB_OUTPUT')).split(/\n {6}- /).slice(1).filter((x) => !/^name: Compter ce passage\n {8}if: always\(\)\n {8}uses: \.\/\.github\/actions\/compte-compta\s*$/.test(x)); // le compte ne lit que son fichier
  assert.equal(etapes.length, 8);
  for (const x of etapes) assert.match(x, /if: .*(inputs\.depuis_la_base (!=|==) 'oui'|steps\.juger\.outputs\.memoire == 'oui')/);
  // chaque calcul répond sans jeton ; aucun ne lit OneDrive
  const b = await apresComplet(avecInventaire); await demander(avecInventaire, b);
  const j = await rangerJournalEntite(AN, avecInventaire, { premiereAnnee: 2040, faits: b.faits, base: async () => [], maintenant: SOIR });
  assert.ok(j.ok); assert.equal(j.lignesBanque, 1);
});

test('appli : sans jeton OneDrive, les opérations d’un passage depuis la base répondent, les autres refusent ; autre code ou autre robot refusé', async (t) => {
  const cles = generateKeyPairSync('rsa', { modulusLength: 2048 }), b64 = (/** @type {any} */ x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  /** @type {string[]} */ const dehors = [];
  t.mock.method(globalThis, 'fetch', async (/** @type {any} */ url) => {
    if (String(url).startsWith('https://token.actions.githubusercontent.com/')) return { ok: true, json: async () => ({ keys: [{ ...cles.publicKey.export({ format: 'jwk' }), kid: 'essai' }] }) };
    dehors.push(String(url)); throw new Error('aucune sortie dans un essai');
  });
  const demande = async (/** @type {string} */ q, /** @type {any} */ corps, wf = 'journal') => {
    const s = Math.floor(Date.now() / 1000), corpsJeton = `${b64({ alg: 'RS256', kid: 'essai' })}.${b64({ iss: 'https://token.actions.githubusercontent.com', aud: 'mon-qg', repository: DEPOT, ref: 'refs/heads/main', exp: s + 60, nbf: s, job_workflow_ref: `${DEPOT}/.github/workflows/compta-${wf}.yml@refs/heads/main` })}`;
    const jeton = `${corpsJeton}.${createSign('RSA-SHA256').update(corpsJeton).sign(cles.privateKey).toString('base64url')}`;
    /** @type {any} */ const res = { statusCode: 200, corps: '', setHeader() {}, writeHead(/** @type {number} */ c) { res.statusCode = c; }, end(/** @type {any} */ x) { res.corps = String(x || ''); } };
    await compta({ method: 'POST', url: `/api/compta?${q}&an=${AN}&entite=${SANS_INV}`, headers: { authorization: `Bearer ${jeton}` }, body: corps }, res);
    return { statut: res.statusCode, ...JSON.parse(res.corps) };
  };
  for (const op of ['societebase', 'journalprovisoire', ...CALCULS]) {
    const r = await demande(`op=${op}`, { code: 'autre' });
    assert.equal(r.code, 'code-different', op); assert.equal(r.statut, 200, op);
    assert.equal((await demande(`op=${op}`, { code: CODE }, 'intermediaires')).statut, 403, op);
    if (op !== 'societebase') assert.doesNotMatch(JSON.stringify(await demande(`op=${op}`, {})), /OneDrive|code-different/, `${op} : sans empreinte, le calcul est tenté`);
  }
  for (const op of ['piecesentite&sorte=gl', 'fecfaits']) assert.match(String((await demande(`op=${op}`, {})).erreur), /OneDrive indisponible/, op);
  assert.ok(!dehors.some((x) => /microsoft|graph/.test(x)), dehors.join(' '));
});
