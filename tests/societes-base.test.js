// Lot societes-base (24/12/2026, docs/lancements/LOT-societes-base.json) : passage du robot « Journal de banque » d'une société depuis la base,
// sans OneDrive. Données INVENTÉES (dépôt public) ; réglages du dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { codeRefuse, entreeSansEffet, jeuxAttendus, preparerSociete } from '../api/_compta_societe_base.js';
import { appelReseau, passageSociete, refusDeLancer } from '../compta/preuves/societe-base.mjs';
import { appli } from '../compta/preuves/charger.mjs';
import { journalEntite } from '../compta/preuves/pieces-entite.mjs';
import { rangerPiecesEntite } from '../api/_compta_faits_entite.js';
import { rangerFec } from '../api/_compta_faits_fec.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { rangerOuvertureEntite } from '../api/_compta_ouverture_entite.js';
import { rangerFormeFec } from '../api/_compta_fec_forme.js';
import { rangerLiasseEntite } from '../api/_compta_liasse_entite.js';
import { configReleves, rangerClassementEntite, nomJeu } from '../api/_compta_faits_releves.js';
import { comptesDe, SUIVIS } from '../api/_compta_journal.js';
import { REGLES_JEU_RELEVES, VERSION_RELEVES } from '../compta/faits/releves.js';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import compta from '../api/compta.js';
import { DEPOT } from '../api/_config.js';
import { ACCES_COMPTA, opAutorisee } from '../api/_compta_acces.js';

// Lot fnp-tva-1 : ce réglage se sert des achats dès le premier exercice ouvert par une clé ; ces essais prennent les achats comme exemple
// de pièce sans aucun effet, donc sans lui. Avec lui : tests/fnp-tva-1.test.js.
const essaiSansTva = (/** @type {string} */ nom, /** @type {() => Promise<void>} */ f) => test(nom, async () => { const c = /** @type {any} */ (journalDe('FCI')), tva = c.fnp_tva; delete c.fnp_tva; try { await f(); } finally { c.fnp_tva = tva; } });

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
  const f = await rangerFec('jeton', AN - 1, { faits, entite: E, siren: '000000000', choisir: async () => ({ id: 'F', nom: `000000000FEC${AN - 1}1231.txt`, modifie: 'm' }), telecharger: async () => Buffer.from(FEC), maintenant: MATIN });
  assert.ok(f.ok, JSON.stringify(f));
  for (const x of jeuxAttendus(E, AN)) {
    if (x.nom.startsWith('fec-') || x.nom.startsWith('gl-')) continue;
    if (Object.hasOwn(plus, x.nom) && plus[x.nom] === null) continue;
    const v = x.nom.startsWith('releves-') ? { version_code: x.version, regles_jeu: REGLES_JEU_RELEVES, config: configReleves(comptesDe(E)), complet: true, comptes: comptesDe(E).map((c) => ({ compte: c.id, releves: [] })), docs: [{ doc: `doc:${SHA_R}:${VERSION_RELEVES}`, compte: comptesDe(E)[0].id }] }
      : { version_code: x.version, ...(x.motif === undefined ? {} : { motif: x.motif }), ...(x.dossiers ? { dossiers: x.dossiers } : {}), complet: false, docs: [], cases: {}, factures: [], a_prouver: [], pieces: [] };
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
  // lot achats-fci-dossiers-1 : dossiers changés dans le réglage (ou absents du jeu) = jeu à refaire, quand l'entrée en a une liste
  for (const x of SOCIETES) for (const y of jeuxAttendus(x, AN).filter((z) => z.dossiers)) for (const dossiers of [null, /** @type {any[]} */ (y.dossiers).slice(1)]) await refuse(await apresComplet(x, { [y.nom]: { dossiers } }), 'jeu-perime', {}, CODE, x);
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
    // lot FCI-34-471-causes-1 (G1) : jeux des relevés des entités des AUTRES comptes suivis, lus par le classement pour juger le segment des
    // familles 6/10/11 (etatAutresComptes) ; jeu absent, incomplet ou d'une autre version = « relevés de <id> incomplets », bloquant, écrit
    // dans le jeu (autres_releves) : jamais une garde de départ, donc hors de jeuxAttendus
    const autresReleves = new Set(SUIVIS.comptes.filter((/** @type {any} */ c) => !comptesDe(E).some((x) => x.id === c.id)).flatMap((/** @type {any} */ c) => (c.entites || []).map((/** @type {string} */ X) => `${nomJeu(X)} ${AN}`)));
    // lot FCI-78-br-releve-1 : relevés lus du compte de banque sans relevé lu (mode « releve ») : jeu absent ou d'une autre version = lignes
    // à part avec la raison « relevés du compte pas encore cherchés », écrite dans le journal : jamais une garde de départ, hors de jeuxAttendus
    const cabinet = `releves-cabinet-${e} ${AN}`;
    const libres = [...lus].filter((x) => !attendus.has(x) && !autresReleves.has(x) && x !== cabinet && x !== presenceSeule && !produits.some((p) => x.startsWith(p + ' ')) && !(/^(dat|fac|not|sci|jur|liasse)-/.test(x) && !regle[x.split('-')[0]]));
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
  const y = lire('.github/workflows/compta-journal.yml').split('\n  # lot nuit-legere-1')[0]; // la tâche de nuit : tests/nuit-legere-1.test.js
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

// Lot jeu-neuf-societes-1 (docs/lancements/LOT-jeu-neuf-societes-1.json) : pièce ajoutée aux réglages, jamais rangée = réserve ; pièce disparue = refus.
const REGLES = req('../config/classement-entites.json').entites;
let pas = 0; const heure = () => new Date(SOIR.getTime() + 1000 * ++pas); // une fin par passage : jamais deux à la même seconde
const passe = (/** @type {string} */ E, /** @type {any} */ b, code = CODE, plus = {}) => demander(E, b, code, { maintenant: heure(), ...plus });
/** calculs d'un passage, dans l'ordre du robot, sur les jeux d'une société @param {string} E @param {any} b */
const calculer = async (E, b) => {
  const quand = heure(), etat = b.etat ||= new Map(), depot = { etatLire: async (/** @type {string} */ c) => etat.get(c) ?? null, etatEcrire: async (/** @type {string} */ c, /** @type {any} */ v) => { etat.set(c, JSON.parse(JSON.stringify(v))); } };
  const d = { faits: b.options.faits, base: async () => [], maintenant: quand, premiereAnnee: 2040 }, dd = { faits: b.options.faits, depot, porte: async () => ({}), maintenant: () => quand.toISOString(), siren: null };
  for (const [f, o] of /** @type {[any, any][]} */ ([[rangerOuvertureEntite, dd], [rangerJournalEntite, d], [rangerFormeFec, dd], [rangerLiasseEntite, d]])) { const r = await f(AN, E, o); assert.notEqual(r.code, 'lecture-ratee', f.name); }
};
/** contenu des calculs, sans les clés des jeux lus (une entrée de plus les change toutes) @param {string} E @param {any} b */
const resultats = async (E, b) => {
  const e = E.toLowerCase(), sansCle = (/** @type {any} */ v) => JSON.parse(JSON.stringify(v, (k, x) => (['sources', 'documents', 'releves', 'classement', 'controle_ouverture', 'config_sha', 'liasse_n1'].includes(k) ? undefined : typeof x === 'string' ? x.replace(/jeu:[^" ]+/g, 'jeu') : x)));
  const jeux = await Promise.all(['classement', 'tva', 'inventaire', 'journal', 'liasse-appli'].map(async (x) => { const j = await b.faits.jeuActif(`${x}-${e}`, AN); return [x, j && sansCle(j.valeur)]; }));
  return { ...Object.fromEntries(jeux), ...Object.fromEntries([...b.etat].map(([k, v]) => [k, sansCle({ ...v, calcul: null, maj: null })])) };
};
/** société, réglages sans la pièce neuve, façon de les remettre @type {{ E: string, nom: string, an: number, retirer: () => () => void }[]} */
const NEUFS = [
  { E: 'FCI', nom: 'documents-fci-achats', an: AN, retirer: () => { const r = REGLES.FCI, avant = r.documents; r.documents = avant.filter((/** @type {any} */ x) => x.id !== 'achats'); return () => { r.documents = avant; }; } },
  { E: 'CHELSY', nom: 'liasse-chelsy', an: AN - 1, retirer: () => { const p = JOURNAL.pieces.CHELSY, avant = p.liasse_precedente; delete p.liasse_precedente; return () => { p.liasse_precedente = avant; }; } }
];
/** base d'une société dont les calculs ont tourné AVANT l'ajout de la pièce @param {typeof NEUFS[0]} n @param {Record<string, any>} [plus] */
async function avantAjout(n, plus = {}) {
  const remettre = n.retirer();
  try {
    assert.ok(!jeuxAttendus(n.E, AN).some((x) => x.nom === n.nom && x.an === n.an), 'réglages sans la pièce');
    const b = await apresComplet(n.E, { [`sci-${n.E.toLowerCase()}`]: { sci: [] }, ...plus }); /** @type {any} */ (b.options).lireCle = async () => null;
    assert.ok((await passe(n.E, b)).ok); await calculer(n.E, b); b.ecrits.length = 0;
    return b;
  } finally { remettre(); }
}

essaiSansTva('pièce neuve (achats de FCI, plaquette N-1 de Chelsy) : réserve, mêmes résultats que sans elle dans les réglages, redite sans rien écrire, retirée une fois rangée', async () => {
  for (const n of NEUFS) {
    const b = await avantAjout(n), avant = await resultats(n.E, b), mot = `${n.nom} ${n.an}`;
    assert.ok(avant.classement && avant.journal && avant.journal.ecritures.length && avant['liasse-appli'] && Object.keys(avant).some((k) => k.startsWith('base-ouverture')) && Object.keys(avant).some((k) => k.startsWith('base-fec-forme')), `${n.E} : calculs d'avant présents`);
    const r = await passe(n.E, b);
    assert.ok(r.ok, JSON.stringify(r)); assert.deepEqual(r.neufs, [mot]); assert.equal(r.jeux, jeuxAttendus(n.E, AN).length - 1); assert.equal(r.ranges[mot], undefined);
    await calculer(n.E, b);
    assert.deepEqual(await resultats(n.E, b), avant, `${n.E} : aucun résultat changé`);
    b.ecrits.length = 0;
    assert.deepEqual((await passe(n.E, b)).neufs, [mot]); await calculer(n.E, b); assert.deepEqual((await passe(n.E, b)).neufs, [mot]);
    assert.deepEqual(b.ecrits.filter((k) => !k.startsWith('base-')), [], 'passage redit : rien de nouveau');
    const x = /** @type {any} */ (jeuxAttendus(n.E, AN).find((y) => y.nom === n.nom && y.an === n.an));
    await b.poser(n.nom, n.an, { version_code: x.version, ...(x.motif === undefined ? {} : { motif: x.motif }), ...(x.dossiers ? { dossiers: x.dossiers } : {}), docs: [], cases: {}, a_prouver: [] }, heure());
    const apres = await passe(n.E, b); assert.ok(apres.ok); assert.equal(apres.neufs, undefined); assert.equal(apres.ranges[mot], '2026-01-02');
  }
});

essaiSansTva('pièce disparue ou douteuse : refus sans rien écrire, quelle que soit la trace qui reste', async () => {
  for (const n of NEUFS) {
    const e = n.E.toLowerCase(), mot = `${n.nom} ${n.an}`, cle = `jeu:${n.nom}:${n.an}:${'d'.repeat(64)}`;
    const non = async (/** @type {any} */ b, /** @type {string} */ quoi, plus = {}) => { b.ecrits.length = 0; const r = await passe(n.E, b, CODE, plus); assert.deepEqual([r.ok, r.code, r.jeux], [false, 'jeu-absent', [mot]], `${n.E} ${quoi}`); assert.deepEqual(b.ecrits, [], quoi); };
    const b = await avantAjout(n), f = b.options.faits, avec = (/** @type {any} */ plus) => ({ faits: { ...f, ...plus } });
    // marque de fin dont le jeu a disparu ; marque dont le jeu est vide ; marque perdue, jeu encore là
    await non(b, 'marque sans jeu', avec({ jeuActifDate: async (/** @type {string} */ r, /** @type {number} */ a) => { if (r === n.nom && a === n.an) throw new Error(`fin fin:${r}:${a}:x : jeu ${cle.slice(0, 40)} introuvable`); return f.jeuActifDate(r, a); } }));
    await non(b, 'jeu vide', avec({ jeuActifDate: async (/** @type {string} */ r, /** @type {number} */ a) => (r === n.nom && a === n.an ? { cle, valeur: null, le: 'x' } : f.jeuActifDate(r, a)) }));
    const v = { version_code: 'x' }; await b.faits.ajouter([[cleJeu(n.nom, n.an, v), v]]);
    await non(b, 'jeu sans marque');
    // plus de marque ni de jeu, mais un calcul d'avant le cite ; ou ce calcul manque
    const cite = async (/** @type {string} */ nom, /** @type {number} */ a, /** @type {(v: any) => any} */ change) => { const c = await avantAjout(n), j = await c.faits.jeuActif(nom, a); await c.poser(nom, a, change(j ? j.valeur : {}), heure()); return c; };
    if (n.nom.startsWith('documents')) await non(await cite(`classement-${e}`, AN, (x) => ({ ...x, documents: { ...x.documents, achats: cle } })), 'cité au classement');
    await non(await cite(`journal-${e}`, AN, (x) => ({ ...x, controle_ouverture: { source: cle } })), 'cité au journal');
    if (n.nom.startsWith('liasse')) {
      await non(await cite(`liasse-appli-${e}`, AN - 1, () => ({ sources: { liasse: cle } })), 'cité à la liasse calculée N-1');
      await non(await avantAjout(n), 'cité à l’ouverture', { lireCle: async (/** @type {string} */ c) => (c === `base-ouverture-${e}:${AN}` ? { sources: { liasse: cle } } : null) });
    }
    await non(await cite(`classement-${e}`, AN, (x) => ({ ...x, documents: { ...x.documents, ancienne: `jeu:documents-${e}-ancienne:${AN}:x` } })), 'entrée renommée');
    await non(await cite(`classement-${e}`, AN, (x) => ({ ...x, documents: 'jeu:x' })), 'ancienne forme du classement');
    await non(b, 'jamais de journal', avec({ jeuEnBase: async () => false, jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => (r === `journal-${e}` ? null : f.jeuActif(r, a)) }));
    for (const t of ['classement', 'journal']) await non(b, `${t} perdu`, avec({ jeuEnBase: async () => false, jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => { if (r === `${t}-${e}`) throw new Error('fin x : jeu y introuvable'); return f.jeuActif(r, a); } }));
    const lit = (/** @type {string} */ nom, /** @type {string} */ erreur) => avec({ jeuEnBase: async () => false, jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => { if (r === nom && (nom !== `liasse-appli-${e}` || a === AN - 1)) throw new Error(erreur); return f.jeuActif(r, a); } });
    if (n.nom.startsWith('liasse')) await non(b, 'liasse calculée N-1 perdue', lit(`liasse-appli-${e}`, 'fin x : jeu y introuvable'));
    // trace présente, mais sans la liste des jeux lus
    const abimee = (/** @type {string} */ nom, /** @type {number} */ an, /** @type {any} */ valeur) => avec({ jeuEnBase: async () => false, jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => (r === nom && a === an ? { cle: 'jeu:x', valeur } : f.jeuActif(r, a)) });
    await non(b, 'journal sans sources', abimee(`journal-${e}`, AN, { ecritures: [] })); await non(b, 'classement, liste au lieu des entrées', abimee(`classement-${e}`, AN, { documents: [] }));
    if (n.nom.startsWith('liasse')) {
      await non(b, 'liasse calculée N-1 vide', abimee(`liasse-appli-${e}`, AN - 1, null));
      for (const v of ['texte abîmé', {}, { sources: [] }]) await non(b, 'ouverture abîmée', { ...avec({ jeuEnBase: async () => false }), lireCle: async () => v });
    }
    b.ecrits.length = 0; await assert.rejects(passe(n.E, b, CODE, lit(`classement-${e}`, 'base saturée')), /base saturée/); assert.deepEqual(b.ecrits, [], 'panne sur une trace : erreur');
    // le même nom pour une autre année, ou un nom plus long : pas une trace
    const autre = await cite(`journal-${e}`, AN, (x) => ({ ...x, note: `jeu:${n.nom}:${n.an + 5}:x jeu:${n.nom}-bis:${n.an}:x` })); assert.deepEqual((await passe(n.E, autre)).neufs, [mot]);
    // panne de la base : jamais une réserve
    const panne = avec({ jeuEnBase: async () => { throw new Error('base saturée'); } }), sain = await avantAjout(n);
    await assert.rejects(passe(n.E, sain, CODE, { faits: { ...sain.options.faits, ...{ jeuEnBase: panne.faits.jeuEnBase } } }), /base saturée/); assert.deepEqual(sain.ecrits, []);
    // une autre pièce de la société est à une version ancienne : refus gardé
    const doc = /** @type {any} */ (jeuxAttendus(n.E, AN).find((x) => x.entree && x.nom !== n.nom)), vieux = await avantAjout(n);
    await vieux.poser(doc.nom, AN, { version_code: 'ancien-v0', motif: doc.motif, docs: [] }, heure()); assert.equal((await passe(n.E, vieux)).code, 'jeu-perime');
  }
});

essaiSansTva('chaque autre jeu réglé, disparu sans marque ni jeu après des calculs : refus, avec ou sans pièce neuve à côté', async () => {
  for (const n of NEUFS) {
    const b = await avantAjout(n), f = b.options.faits, neufs = NEUFS.map((x) => `${x.nom} ${x.an}`);
    for (const x of jeuxAttendus(n.E, AN)) {
      const mot = `${x.nom} ${x.an}`; if (neufs.includes(mot)) continue;
      const r = await passe(n.E, b, CODE, { faits: { ...f, jeuActifDate: async (/** @type {string} */ q, /** @type {number} */ a) => (q === x.nom && a === x.an ? null : f.jeuActifDate(q, a)), jeuEnBase: async () => false } });
      assert.equal(r.ok, false, mot); assert.equal(r.code, 'jeu-absent'); assert.deepEqual(r.jeux, [mot]); assert.deepEqual(b.ecrits, []);
    }
  }
});

test('entrée neuve qui changerait un résultat d’avant : jamais une réserve', () => {
  const base = [{ id: 'a', lecteur: 'l1', compte: 'c', familles: [2] }], neuve = (/** @type {any} */ x) => { const e = { id: 'n', lecteur: 'l2', compte: 'c', familles: [], ...x }; return [e, [...base, e]]; };
  const juge = (/** @type {any} */ x, reglages = /** @type {any[]} */ ([])) => { const [e, l] = neuve(x); return entreeSansEffet(e, /** @type {any} */ (l), reglages); };
  assert.equal(juge({}), true); assert.equal(juge({ familles: [3] }), true); assert.equal(juge({ familles: undefined }), true); assert.equal(juge({ compte: 'd', familles: [2] }), true);
  assert.equal(juge({ lecteur: 'l1' }), false, 'même lecteur'); assert.equal(juge({ familles: [2, 3] }), false, 'même compte et même famille');
  for (const l of ['facture-emise', 'releve-assureur']) assert.equal(juge({ lecteur: l }), false, l);
  for (const r of [{ inventaire: { rubriques: [{ preuve: { entrees: ['a', 'n'] } }] } }, { soldes: { preuve: { entree: 'n' } } }, { od: { interets_suivants: { annuel: 'n' } } }]) assert.equal(juge({}, [r]), false, JSON.stringify(r));
  assert.equal(juge({}, [{ rubriques: [{ id: 'n' }] }]), true, 'même mot ailleurs');
});

test('robot : réserve dite, passage vert, rappel en fin ; aucune ligne sans réserve', async () => {
  const p = { ok: true, jeux: 3, neufs: ['documents-x-achats 2029', 'liasse-x 2028'], ranges: { 'gl-x 2029': '2026-01-01' }, inventaire: null, classement: { ok: true, lignes: 1, reliees: 1, aProuver: 0, sansLigne: 0 } };
  const r = await passer({ societebase: p }), sans = await passer();
  assert.equal(r.n, 0); assert.deepEqual(r.ops, sans.ops); assert.equal(r.t.filter((x) => /^::warning::RÉSERVE .* pas encore lu, à prouver/.test(x)).length, 2); assert.match(/** @type {string} */ (r.t.at(-1)), /2 réserve\(s\)/);
  assert.equal(sans.n, 0); assert.doesNotMatch(sans.texte, /réserve/i);
});

essaiSansTva('deux pièces neuves : deux réserves ; une neuve et une disparue : la disparue seule est nommée ; dat, fac, not, sci, jur, plaquette de l’année ou N-1 avec inventaire : jamais une réserve', async () => {
  const n = NEUFS[0], b = await avantAjout(n), attendus = jeuxAttendus('FCI', AN), entrees = REGLES.FCI.documents, bis = { nom: 'documents-fci-bis', an: AN, version: 'v1', entree: 'bis' };
  const plus = { attendus: [...attendus, bis], entrees: [...entrees, { id: 'bis', lecteur: 'autre', compte: 'c' }] };
  assert.deepEqual((await passe('FCI', b, CODE, plus)).neufs, [`${n.nom} ${AN}`, `${bis.nom} ${AN}`]);
  await b.poser(`journal-fci`, AN, { ...(await b.faits.jeuActif('journal-fci', AN)).valeur, note: `jeu:${bis.nom}:${AN}:x` }, heure()); b.ecrits.length = 0;
  assert.deepEqual((await passe('FCI', b, CODE, plus)).jeux, [`${bis.nom} ${AN}`]); assert.deepEqual(b.ecrits, []);
  for (const { E, s, an } of [...['dat', 'fac', 'not', 'sci', 'jur', 'liasse'].map((x) => ({ E: 'CHELSY', s: x, an: AN })), { E: 'FCI', s: 'liasse', an: AN - 1 }]) {
    const c = await avantAjout(/** @type {any} */ (NEUFS.find((x) => x.E === E))), nom = `${s}-${E.toLowerCase()}`, l = jeuxAttendus(E, AN).filter((x) => !(x.nom === nom && x.an === an));
    const f = c.options.faits, r = await passe(E, c, CODE, { attendus: [...l, { nom, an, version: 'v1' }], faits: { ...f, jeuActifDate: async (/** @type {string} */ q, /** @type {number} */ a) => (q === nom && a === an ? null : f.jeuActifDate(q, a)), jeuEnBase: async () => false } });
    assert.deepEqual([r.ok, r.jeux], [false, [`${nom} ${an}`]], nom);
  }
});
