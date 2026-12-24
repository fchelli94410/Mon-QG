// Lot booking-relecture-2 (24/12/2026) : factures Booking relues depuis leur texte gardé en base, sans OneDrive (op « facturesbase »).
// Un test au moins par cas de docs/lancements/LOT-booking-relecture-2.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { LECTEURS_FACTURES, faitsFacture, jeuFacture } from '../compta/faits/factures.js';
import { rangerFacture, relireFacturesBase } from '../api/_compta_faits_factures.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { ecrituresTvaCommissions } from '../compta/preuves/journal-tva-commissions.js';
import { passageDepuisLaBase } from '../compta/preuves/classement-base.mjs';

const req = createRequire(import.meta.url), AN = 2025, ID = 'booking-saint-maurice', NOUVEAU = LECTEURS_FACTURES.booking.version, ANCIEN = 'booking-v1';
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const SOURCE = { id: ID, proprietes: { 111: 'b1' }, faits: { type: 'facture', lecteur: 'booking', annee: 'periode' } };
const CONC = { id: 'conciergerie-x', faits: { type: 'facture', lecteur: 'conciergerie', bien: 'b2', annee: 'imprimee', frequence: 'annuelle' } };
const texte = (/** @type {any} */ o = {}) => { const v = { mois: '06', fin: '30', ventes: '100,00', com: '10,03', total: '12,03', heb: '111', tva: true, ...o }; // inventé
  return ['Plateforme Fictive', ...(v.tva ? ['                 N° de TVA: NL123456789B01'] : []), `Identifiant de l'hébergement : ${v.heb}`, 'Date :      03/07/2025', `Période :    01/${v.mois}/2025 - ${v.fin}/${v.mois}/2025`,
    `Réservations                EUR ${v.ventes}                EUR ${v.com}`, 'Coûts de transaction                      EUR 2,00', `Montant total dû                      EUR ${v.total}`, ...(v.tva ? ['* TVA sujette à la directive 2001/115/CE sur l\'autoliquidation'] : [])].join('\n'); };
const DEUX = [texte(), texte({ mois: '07', fin: '31', com: '20,00', total: '22,00' })]; // inventé
const ficheTexte = (/** @type {string} */ t, x = {}) => ({ nom: 'f.pdf', origine: 'texte', complet: true, tronque: false, longueur: t.length, texte: t, ...x });

/** base avec un jeu rangé par la version demandée et les textes gardés @param {{ version?: string, textes?: any[], config?: any, change?: (v: any) => void }} [o] */
async function monter(o = {}) {
  const version = o.version || ANCIEN, faits = creerFaits(stockageMemoire()), depot = depotMemoire([]), vieux = (/** @type {string} */ k) => k.replace(NOUVEAU, version);
  const lus = DEUX.map((t, i) => { const octetsSha = sha(`pdf${i}`), r = faitsFacture('booking', { id: `F${i}`, nom: `f${i}.pdf`, modifie: '2026-01-05T00:00:00Z', texte: t, octetsSha }); return { r, i, octetsSha }; });
  const v = JSON.parse(JSON.stringify(jeuFacture(AN, lus.map(({ r, i }) => ({ doc: vieux(r.doc[0]), id: `F${i}`, modifie: '2026-01-05T00:00:00Z', nom: `f${i}.pdf`, texte_sha: r.doc[1].texte_sha, faits: r.faits })), SOURCE, { fec: null, jeuFec: null }, new Date()).jeu[1]));
  v.version_code = version;
  if (version !== NOUVEAU) for (const l of v.lignes) delete l.tva;
  if (o.change) o.change(v);
  const cle = cleJeu(ID, AN, v);
  await faits.ajouter([...lus.map(({ r }) => /** @type {[string, any]} */ ([vieux(r.doc[0]), { ...r.doc[1], version_code: version }])), [cle, v], [cleFin(ID, AN, new Date('2026-01-06T00:00:00Z')), { jeu: cle, version_code: version, lignes: v.lignes.length }]]);
  for (const [i, t] of (o.textes || DEUX.map((x) => ficheTexte(x))).entries()) if (t) await depot.etatEcrire(`texte-piece:${sha(`pdf${i}`)}`, t);
  const relire = (/** @type {any} */ d = {}) => relireFacturesBase(AN, { faits, depot, sources: [SOURCE], ...d });
  const actif = async () => /** @type {any} */ (await faits.jeuActif(ID, AN));
  return { faits, depot, cle, v, relire, actif };
}
/** refus : le code attendu, l'ancien jeu toujours actif, aucun document de la nouvelle version écrit */
async function refuse(/** @type {any} */ m, /** @type {string} */ code, plus = {}) {
  const r = await m.relire();
  assert.equal(r.ok, false); assert.equal(r.sources[0].code, code); for (const [k, x] of Object.entries(plus)) assert.equal(r.sources[0][k], x);
  assert.equal((await m.actif()).cle, m.cle); assert.equal((await m.faits.tranche('doc:')).filter((/** @type {any} */ x) => x.cle.endsWith(NOUVEAU)).length, 0);
}

test('ancien jeu et textes en base : nouveau jeu aux mêmes factures, biens, dates et montants, mentions de TVA lues, TVA écrite ; ancien jeu gardé ; 2e passage = rien', async () => {
  const m = await monter(), r = await m.relire();
  assert.deepEqual(r, { ok: true, sources: [{ source: ID, code: 'relues', factures: 2 }] });
  const n = (await m.actif()).valeur, fond = (/** @type {any} */ v) => v.lignes.map((/** @type {any} */ l) => [l.doc.split(':')[1], l.bien, l.periode, l.date, l.montants, l.montant]);
  assert.equal(n.version_code, NOUVEAU); assert.deepEqual(fond(n), fond(m.v)); assert.equal(n.lignes.length, 2);
  assert.deepEqual(n.docs.map((/** @type {any} */ x) => [x.id, x.modifie]), m.v.docs.map((/** @type {any} */ x) => [x.id, x.modifie]));
  assert.ok(n.lignes.every((/** @type {any} */ l) => l.tva.pays === 'NL' && l.tva.mention === true && Number.isInteger(l.tva.commission)));
  assert.ok((await m.faits.lire([m.cle])).has(m.cle));
  const tva = { ...req('../config/taxe-tva.json').tva, biens: { b1: { statut: 'a-prouver', source: 's', raison: 'r' } } };
  const e = (/** @type {any} */ v) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva, jeux: { [ID]: { cle: 'j', valeur: v } }, versements: [] })).od.length;
  assert.deepEqual([e(m.v), e(n)], [0, 2]);
  const apres = (await m.actif()).cle;
  assert.deepEqual((await m.relire()).sources, [{ source: ID, code: 'deja' }]); assert.equal((await m.actif()).cle, apres);
});

test('montant, date, bien, période ou « à prouver » différent de l’ancien jeu : rien écrit, l’ancien reste actif', async () => {
  for (const t of [{ total: '12,04' }, { ventes: '100,01' }, { mois: '05', fin: '31' }, { heb: '999' }]) await refuse(await monter({ textes: [ficheTexte(texte(t)), ficheTexte(DEUX[1])] }), 'lecture-differente', { factures: 2 }); // inventé
  await refuse(await monter({ textes: [ficheTexte(DEUX[0].replace('03/07/2025', '04/07/2025')), ficheTexte(DEUX[1])] }), 'lecture-differente');
  await refuse(await monter({ change: (v) => { v.a_prouver = []; } }), 'lecture-differente');
});

test('texte absent, coupé, incomplet, lu par reconnaissance d’image ou masqué : rien écrit pour toute la source', async () => {
  for (const x of [{ tronque: true }, { complet: false }, { origine: 'ocr' }, { texte: `${DEUX[0]}\n••••` }, { texte: '' }, { texte: 12 }]) await refuse(await monter({ textes: [ficheTexte(DEUX[0], x), ficheTexte(DEUX[1])] }), 'texte-manquant', { factures: 2, ecartees: 1 });
  await refuse(await monter({ textes: [null, ficheTexte(DEUX[1])] }), 'texte-manquant', { ecartees: 1 });
});

test('mention et pays de TVA absents du texte : facture relue, TVA jamais supposée', async () => {
  const m = await monter({ textes: [ficheTexte(texte({ tva: false })), ficheTexte(DEUX[1])] });
  assert.equal((await m.relire()).ok, true);
  assert.deepEqual((await m.actif()).valeur.lignes.map((/** @type {any} */ l) => [l.tva.pays, l.tva.mention]), [[null, false], ['NL', true]]);
});

test('version inconnue, réglages changés, jeu illisible : refus dit ; jeu absent : rien à relire ; conciergerie jamais relue par cette voie', async () => {
  await refuse(await monter({ version: 'booking-v0' }), 'version-inconnue');
  await refuse(await monter({ change: (v) => { v.config.proprietes = { 111: 'autre' }; } }), 'reglages-changes');
  await refuse(await monter({ change: (v) => { v.docs = []; } }), 'jeu-illisible');
  const m = await monter();
  assert.deepEqual(await m.relire({ faits: creerFaits(stockageMemoire()), sources: [SOURCE, CONC] }), { ok: true, sources: [{ source: ID, code: 'absent' }] });
});

test('jeu remplacé par un autre robot pendant la relecture : rien écrit', async () => {
  const m = await monter(); let n = 0;
  const faits = { ...m.faits, jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => { const x = await m.faits.jeuActif(r, a); return r === ID && ++n > 1 ? { ...x, cle: 'autre' } : x; }, ajouter: () => { throw new Error('interdit'); } };
  assert.equal((await m.relire({ faits })).sources[0].code, 'jeu-remplace'); assert.equal((await m.actif()).cle, m.cle);
});

test('OneDrive revenu : le robot habituel reconnaît les factures déjà lues ; FEC changé = jeu refait depuis les faits rangés, sans relecture', async () => {
  const m = await monter(); await m.relire();
  const lister = /** @type {any} */ (async () => ({ sources: [{ id: ID, annee: m.v.docs.map((/** @type {any} */ x, /** @type {number} */ i) => ({ id: x.id, nom: `f${i}.pdf`, modifie: x.modifie })) }] }));
  const r = /** @type {any} */ (await rangerFacture('jeton', AN, ID, {}, { faits: m.faits, lister, source: SOURCE }));
  assert.equal(r.deja, true); assert.deepEqual(r.aLire, []);
  const fec = { doc: `doc:${sha('fec')}:fec-v1`, regle: 'inventé', lignes: 0 }, k = cleJeu('fec', AN, fec);
  await m.faits.ajouter([[k, fec], [cleFin('fec', AN), { jeu: k }]]);
  const f = /** @type {any} */ (await rangerFacture('jeton', AN, ID, {}, { faits: m.faits, lister, source: SOURCE }).catch((e) => ({ erreur: e.message })));
  assert.equal(f.erreur, undefined); assert.deepEqual([f.lus, f.relus, f.lignes], [0, 2, 2]);
});

test('robot : relecture avant la taxe puis le journal ; refusée ou en panne = écart dit, et la suite passe', async () => {
  const bon = { ok: true, lignes: 100, pieces: 1, reliees: 1, sans_lien: 0, sans_regle: 0, exceptions: 0, releves_lus_le: '2025-12-20T10:00:00.000Z', classement: { ecrites: 0, deja: true, lignes: 100, a_prouver: 0, sans_classement: 0 } };
  const passer = async (/** @type {any} */ rf, /** @type {any} */ taxe = { ok: true, couples: 1 }) => { /** @type {string[]} */ const ops = [], dits = [];
    const n = await passageDepuisLaBase(AN, { cfg: { regles: [] }, code: 'c', dire: (t) => dits.push(t), appel: async (q) => { ops.push(q.split('&')[0]); if (q === 'op=recalculbase') return bon; if (q.startsWith('op=facturesbase')) { if (!rf) throw new Error('panne'); return rf; } if (q.startsWith('op=taxefaits')) { if (!taxe) throw new Error('panne'); return taxe; } return { ok: true }; } });
    return { n, ops, texte: dits.join('\n') }; };
  const a = await passer({ ok: true, sources: [{ source: ID, code: 'relues', factures: 2 }] }), suite = ['op=recalculbase', 'op=facturesbase', 'op=taxefaits', 'op=journallmnp'];
  assert.deepEqual(a.ops, suite); assert.match(a.texte, /factures relues depuis la base : booking-saint-maurice relues, 2 facture/);
  for (const [rf, dit] of /** @type {[any, RegExp][]} */ ([[{ ok: false, sources: [{ source: ID, code: 'texte-manquant', factures: 2, ecartees: 1 }] }, /ÉCART .*texte-manquant, 2 facture\(s\), 1 sans texte sûr/], [null, /ÉCART .*lecture-ratee/]])) {
    const b = await passer(rf); assert.deepEqual(b.ops, suite); assert.equal(b.n, a.n + 1); assert.match(b.texte, dit);
  }
  // relecture du lot : factures relues puis taxe pas rangée = la taxe vise l'ancien jeu ; le journal en place reste, rien de perdu
  for (const t of [null, { ok: false, erreur: 'x' }]) { const c = await passer({ ok: true, sources: [{ source: ID, code: 'relues', factures: 2 }] }, t); assert.deepEqual(c.ops, suite.slice(0, 3)); assert.equal(c.n, a.n + 1); assert.match(c.texte, /journal LMNP : pas refait, celui en place reste/); }
  const robot = readFileSync(new URL('../compta/preuves/charger.mjs', import.meta.url), 'utf8'); for (const op of ['facturesbase', 'taxefaits']) assert.match(robot, new RegExp(`const relancable = [^\\n]*\\b${op}\\b`));
  const route = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), i = route.indexOf("op === 'facturesbase'");
  assert.ok(i > 0 && i < route.indexOf('jetonServeur('), 'avant la demande de jeton OneDrive');
});

test('lot jeu-neuf-societes-1, location meublée inchangée : jeu de factures jamais rangé = « absent », sans refus ; marque de fin dont le jeu a disparu = erreur, rien d’écrit', async () => {
  const stock = stockageMemoire(), faits = creerFaits(stock), interdit = async () => { throw new Error('écriture'); }, d = { faits: { ...faits, ajouter: interdit }, depot: {}, sources: [SOURCE] };
  assert.deepEqual(await relireFacturesBase(AN, /** @type {any} */ (d)), { ok: true, sources: [{ source: SOURCE.id, code: 'absent' }] });
  await stock.inserer([[`fin:${SOURCE.id}:${AN}:2030-01-01T00:00:00.000Z`, { jeu: `jeu:${SOURCE.id}:${AN}:x` }]]);
  await assert.rejects(relireFacturesBase(AN, /** @type {any} */ (d)), /introuvable/);
});
