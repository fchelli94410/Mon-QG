// Lot C2-2a4b : branchement de la sorte « liasse » (plaquette IS du cabinet) : réglage CHELSY, serveur en deux temps (lu une fois),
// PDF de plus de 3 Mo refusé avant tout envoi, robot : liasse sans réglage = sautée, autre sorte sans réglage = erreur.
// Plaquette inventée (pages 2033-A et B), montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { rangerPiecesEntite, reglagesPiece } from '../api/_compta_faits_entite.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { journalEntite, SORTES } from '../compta/preuves/pieces-entite.mjs';
import { LIASSE_CASES } from '../compta/faits/liasse-cases.js';
import { page2033A, page2033B, V, NET, VB } from './chelsy-c2-pages.js';

const CFG = JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));
const TEXTE = [page2033A(V, { net: NET }), page2033B(VB)].join('\f');
const pdf = Buffer.from('%PDF plaquette inventée');
const sha = createHash('sha256').update(pdf).digest('hex');

test('C2-2a4b-1 : réglage CHELSY liasse : motif de config sur des noms inventés', () => {
  const r = reglagesPiece('CHELSY', 2029, 'liasse', CFG);
  assert.ok(r);
  assert.match(r.dossier, /223 - Bilans et impôts$/);
  assert.ok(r.motif.test('2029 - Bilan - X.pdf'));
  for (const n of ['2028 - Bilan - X.pdf', '2029 - Bilan signé (2) - X.pdf', '2029 - Grand livre - X.pdf', '2029 - Bilan - X.docx']) assert.ok(!r.motif.test(n), n);
});

test('C2-2a4b-2 : serveur, sorte liasse en deux temps : PDF renvoyé, 361 faits, puis déjà rangé', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = { faits, lister: async () => [{ nom: '2029 - Bilan - X.pdf', id: 'B1' }, { nom: '2029 - Grand livre - X.pdf', id: 'G1' }], telecharger: async () => pdf, maintenant: new Date('2026-01-02T00:00:00Z') };
  const r1 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'liasse', {}, d);
  assert.equal(r1.ok, true); assert.equal(r1.pieces, 1); assert.equal(r1.aLire.length, 1);
  const r2 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'liasse', { pieces: [{ id: 'B1', empreinte: sha, texte: TEXTE }] }, d);
  assert.equal(r2.ok, true); assert.equal(r2.aLire, undefined);
  assert.equal(r2.faits, LIASSE_CASES.cases.length + 1);
  const jeu = await faits.jeuActif('liasse-chelsy', 2029);
  assert.ok(jeu && jeu.valeur.compte.imprime > 0);
  const r3 = await rangerPiecesEntite('j', 2029, 'CHELSY', 'liasse', {}, d);
  assert.equal(r3.deja, true); assert.equal(r3.lus, 0);
});

test('C2-2a4b-3 : PDF de plus de 3 Mo refusé avant tout envoi, rien écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const gros = Buffer.alloc(3_000_001, 1);
  const d = { faits, lister: async () => [{ nom: '2029 - Bilan - X.pdf', id: 'B1' }], telecharger: async () => gros };
  const r = await rangerPiecesEntite('j', 2029, 'CHELSY', 'liasse', {}, d);
  assert.equal(r.ok, false); assert.match(String(r.erreur), /3 Mo/);
  assert.equal(r.aLire, undefined);
  assert.equal(await faits.jeuActif('liasse-chelsy', 2029), null);
  const juste = await rangerPiecesEntite('j', 2029, 'CHELSY', 'liasse', {}, { ...d, telecharger: async () => Buffer.alloc(3_000_000, 1) });
  assert.equal(juste.ok, true); assert.equal(juste.aLire.length, 1);
});

/** appel simulé de l'appli : FEC, pièces sans rien à lire, journal */
function appelSimule(/** @type {string[]} */ vus) {
  return async (/** @type {string} */ q) => {
    vus.push(q);
    if (q.startsWith('op=fecfaits')) return { ok: true, lignes: 1 };
    if (q.startsWith('op=piecesentite')) return { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true };
    if (q.startsWith('op=liasseentite')) return { ok: true, deja: true, total: 1, justes: 0, a_prouver: 1, ecarts: 0, illisibles: 0, sans_cause: 0, causes_globales: 0, journal: true, plaquette: true, ecrites: 0 }; // lot C2-2b2
    if (q.startsWith('op=ouvertureentite')) return { ok: true, deja: true, statut: 'repris-egal', depot: 'non-prouve', raisons: [], dits: [], compteurs: { lignes: 2, egales: 2, zero: 0, ecarts: 0, non_lues: 0, non_comparees: 0 } }; // lot ouverture-entites-2026-1
    if (q.startsWith('op=formefec')) return { ok: true, statut: 'forme-brouillard', ecritures: 1, lignes: 2, erreurs: {}, alertes: {}, dits: {} }; // étape 71
    return { ok: true, ecritures: 1, lignesBanque: 1, lignesAttendues: 1, equilibre: true, soldesEgaux: 1, soldes: 1, refusees: 0, aProuver: 0, comptes: 1, egaux: 1, ecarts: 0, sansCause: 0, controlesOk: true };
  };
}

test('C2-2a4b-4 : robot : liasse dans les sortes ; sans réglage = sautée (code 0), autre sorte sans réglage = erreur', async () => {
  assert.deepEqual(SORTES, ['gl', 'dat', 'fac', 'not', 'liasse', 'sci', 'cc', 'jur']); // sci : lot C2-SCI-A ; jur : lot C2-FG1a-1 ; cc : lot chelsy-cc-sci-3
  /** @type {string[]} */ const vus = [], log = [];
  assert.equal(await journalEntite(2029, 'CHELSY', appelSimule(vus), (m) => log.push(m), CFG), 0);
  assert.ok(vus.includes('op=piecesentite&an=2029&entite=CHELSY&sorte=liasse'));
  const sans = { ...CFG, pieces: { ...CFG.pieces, CHELSY: Object.fromEntries(Object.entries(CFG.pieces.CHELSY).filter(([k]) => k !== 'liasse' && k !== 'liasse_precedente')) } }; // lot chelsy-an-controle-1 : la plaquette N-1 est aussi une sorte « liasse »
  /** @type {string[]} */ const vus2 = [], log2 = [];
  assert.equal(await journalEntite(2029, 'CHELSY', appelSimule(vus2), (m) => log2.push(m), sans), 0);
  assert.ok(!vus2.some((q) => /sorte=liasse/.test(q)));
  assert.ok(log2.includes('liasse CHELSY 2029 : aucun réglage, sautée'));
  // gl sans réglage : demandé quand même, l'appli refuse = erreur (comportement inchangé)
  /** @type {string[]} */ const log3 = [];
  const refuse = async (/** @type {string} */ q) => (/sorte=gl/.test(q) ? { ok: false, erreur: 'réglages de la pièce absents' } : appelSimule([])(q));
  assert.equal(await journalEntite(2029, 'CHELSY', refuse, (m) => log3.push(m), sans), 1);
});
