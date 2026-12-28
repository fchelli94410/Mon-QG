// Lot 30 (21/12/2026) : capital restant dû des prêts lu sur les tableaux d'amortissement, contrôle de la case 156 (2033-A).
// Données fictives (aucun montant réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lireCapitalRestant, controlePrets, LECTEURS, lireEcheances } from '../compta/preuves/prets-bilan.js';
import { liasseEntiere } from '../compta/preuves/liasse-entiere.js';
import { LECTEURS_ATTESTATION } from '../compta/preuves/prets-interets.js';
import { rangerJugeLiasse, pretsPourLiasse, signaturePrets } from '../api/_compta_liasse_juge.js';
import { depotMemoire } from '../api/_pieces.js';

const ca = (/** @type {string} */ type, /** @type {string} */ d, /** @type {string} */ reste) => `${type.padEnd(33)}${d}       1,0000        100,00    90,00                        10,00                                           ${reste}`;
const lcl = (/** @type {string} */ d, /** @type {string} */ reste, cols = 8, diff = '0,00', total = reste) => `ECH ${d}  ${['90,00', '10,00', '0,00', '0,00', '100,00', reste, diff, total, '1,00'].slice(0, cols).map((x) => x.padStart(12)).join('  ')}`;
// relecture A-4 (M5) : échéance différée au format réel (un seul montant, le différé), lue par le lecteur commun des cases 156 et 294
const caDiff = (/** @type {string} */ d, /** @type {string} */ x, /** @type {string} */ reste) => `${'ECHEANCE DIFFEREE'.padEnd(33)}${d}       1,0000                                ${x}                           ${reste}`;
const TCA = ['Caractéristiques du prêt', ca('ECHEANCE', '05/11/2030', '1 200,00'), 'PAUSE                            05/12/2030     TEMPORAIRE', caDiff('05/12/2030', '10,00', '1 210,00'), ca('ECHEANCE', '05/01/2031', '1 110,00')].join('\n'); // inventé

test('tableau Crédit Agricole : dernière échéance de l\'exercice, échéance différée comprise, ligne de pause ignorée', () => {
  // relecture A-4 (M5) : intérêts différés dus lus par le lecteur commun (au CA, ajoutés au restant imprimé)
  assert.deepEqual(lireCapitalRestant(TCA, 'ca', 2030), { ok: true, crd: 121000, differes: 1000, date: '2030-12-05' });
  assert.equal(lireEcheances(TCA, 'ca').ok, true, 'ligne de pause : information');
});

test('tableau LCL : 8 colonnes, capital restant = 6e montant, intérêts différés = 7e ; autre nombre de colonnes = rien lu', () => {
  const t = [lcl('13/11/2030', '2 435,67'), lcl('13/12/2030', '2 345,67'), lcl('13/01/2031', '2 255,67')].join('\n');
  assert.deepEqual(lireCapitalRestant(t, 'lcl', 2030), { ok: true, crd: 234567, differes: 0, date: '2030-12-13' });
  assert.match(/** @type {any} */ (lireEcheances([lcl('13/11/2030', '2 435,67'), lcl('13/12/2030', '2 345,67', 7)].join('\n'), 'lcl')).raison, /2030-12-13.*illisibles/); // inventé
  assert.match(/** @type {any} */ (lireEcheances([lcl('13/11/2030', '2 435,67'), lcl('13/12/2030', '2 345,67', 9)].join('\n'), 'lcl')).raison, /2030-12-13.*illisibles/); // inventé
  assert.equal(lireCapitalRestant(lcl('13/12/2030', '1,00', 7), 'lcl', 2030).ok, false);
  // relecture G3 : intérêts différés (report d'échéances) : capital restant (6e) ≠ total restant (8e)
  const d = [lcl('13/11/2030', '2 435,67'), lcl('13/12/2030', '2 345,67', 8, '79,51', '2 425,18'), lcl('13/01/2031', '2 255,67')].join('\n'); // inventé
  assert.deepEqual(lireCapitalRestant(d, 'lcl', 2030), { ok: true, crd: 234567, differes: 7951, date: '2030-12-13' });
  assert.equal(lireEcheances(t + '\nPAUSE 13/12/2030', 'lcl').ok, true, 'ligne datée sans montants : ignorée');
});

test('relecture G1 : une échéance aux montants illisibles rend le tableau illisible, jamais sautée', () => {
  const colle = ca('ECHEANCE', '05/12/2030', '1 210,00').replace(/\s+1 210,00$/, ' 1 210,00x');
  const t = [ca('ECHEANCE', '05/11/2030', '1 300,00'), colle, ca('ECHEANCE', '05/01/2031', '1 110,00')].join('\n');
  const r = /** @type {any} */ (lireCapitalRestant(t, 'ca', 2030));
  assert.equal(r.ok, false); assert.match(r.raison, /05.*illisibles|2030-12-05/);
  const lclMal = [lcl('13/10/2030', '9,90'), lcl('13/11/2030', '9,00'), lcl('13/12/2030', '8,00', 7), lcl('13/01/2031', '7,00')].join('\n');
  assert.equal(lireCapitalRestant(lclMal, 'lcl', 2030).ok, false);
});

test('tableau illisible : arrêté avant le 31/12, hors ordre, date impossible, aucune échéance, mise en page inconnue ; soldé = 0 lu', () => {
  const raison = (/** @type {string} */ t, l = 'ca') => /** @type {any} */ (lireCapitalRestant(t, l, 2030)).raison;
  assert.match(raison(ca('ECHEANCE', '05/11/2030', '1 200,00')), /arrêté avant/);
  assert.deepEqual(lireCapitalRestant([ca('ECHEANCE', '05/10/2030', '90,00'), ca('ECHEANCE', '05/11/2030', '0,00')].join('\n'), 'ca', 2030), { ok: true, crd: 0, differes: 0, date: '2030-11-05' });
  assert.match(raison([ca('ECHEANCE', '05/12/2030', '1 200,00'), ca('ECHEANCE', '05/11/2030', '1 110,00'), ca('ECHEANCE', '05/01/2031', '1 020,00')].join('\n')), /ordre/); // inventé
  assert.match(raison([ca('ECHEANCE', '31/02/2030', '9,00'), ca('ECHEANCE', '05/01/2031', '8,00')].join('\n')), /impossible/);
  assert.match(raison('rien'), /aucune échéance/);
  assert.match(raison(ca('ECHEANCE', '05/01/2031', '8,00')), /aucune échéance de l’exercice/);
  // relecture 2 : restant contrôlé sur la ligne d'avant ; ligne d'échéance de l'exercice non reconnue
  assert.match(raison([ca('ECHEANCE', '05/11/2030', '1 300,00'), ca('ECHEANCE', '05/12/2030', '1 250,00'), ca('ECHEANCE', '05/01/2031', '1 160,00')].join('\n')), /non enchaîné/);
  assert.match(raison([ca('ECHEANCE', '05/12/2030', '1 300,00'), ca('ECHEANCE', '05/01/2031', '1 210,00')].join('\n')), /non contrôlable/);
  assert.match(raison([ca('ECHEANCE', '05/11/2030', '1 300,00'), ca('ECHEANCE  DIFFEREE', '05/12/2030', '1 310,00'), ca('ECHEANCE', '05/01/2031', '1 210,00')].join('\n')), /non reconnue/);
  assert.equal(lireCapitalRestant([ca('ECHEANCE DE', '05/11/2029', '1 300,00'), TCA].join('\n'), 'ca', 2030).ok, false, 'relecture A-4 (G1) : ligne d\'une autre année lue et contrôlée, jamais sautée'); // inventé
  // frais en fin de ligne sans restant imprimé : enchaînement faux
  const sansReste = ca('ECHEANCE', '05/12/2030', '10,00');
  assert.equal(lireCapitalRestant([ca('ECHEANCE', '05/11/2030', '1 300,00'), sansReste, ca('ECHEANCE', '05/01/2031', '1 110,00')].join('\n'), 'ca', 2030).ok, false);
  assert.match(raison(TCA, 'autre'), /inconnue/);
});

const PRETS = [{ id: 'p1', comptes: ['164001'] }, { id: 'p2', comptes: ['164002'] }, { id: 'p3', comptes: ['164003'] }, { id: 'p4', comptes: [] }, { id: 'p5', comptes: ['164005'] }, { id: 'p6', comptes: ['164006'] }, { id: 'p7', comptes: ['164007'] }];
const TABLEAUX = [{ pret: 'p1', lecteur: 'ca', fichier: 'f1' }, { pret: 'p2', lecteur: 'ca', fichier: 'f2', cause_ecart: 'pause ignorée', source: 'accord de pause', sens_ecart: 'tableau>fec' }, { pret: 'p3', lecteur: 'ca', fichier: 'f3' },
  { pret: 'p5', lecteur: 'ca', quotePart: 'q', item: 'i5' }, { pret: 'p6', lecteur: 'ca', fichier: 'f6', cause_ecart: 'sans source' }, { pret: 'p7', lecteur: 'ca', fichier: 'f7' }];
const LUS = { p1: { texte: TCA, sha256: 's1', fichier: 'f1' }, p2: { texte: TCA, fichier: 'f2' }, p3: { texte: TCA, fichier: 'f3' }, p5: { texte: TCA, fichier: 'i5' }, p6: { texte: TCA, fichier: 'f6' }, p7: { texte: 'rien', fichier: 'f7' }};

test('contrôle par prêt : égal = prouvée, écart avec cause et source = à corriger, sinon à prouver ; non lu, sans compte, quote-part', () => {
  const r = controlePrets({ an: 2030, prets: PRETS, tableaux: TABLEAUX, lus: LUS, soldes: { 164001: 121000, 164002: 120000, 164003: 120000, 164005: 1, 164006: 1 }, quotesParts: { q: { taux: null } } });
  const s = Object.fromEntries(r.map((x) => [x.pret, x]));
  assert.equal(s.p1.statut, 'prouvee'); assert.equal(s.p1.ecart, 0); assert.equal(s.p1.sha256, 's1');
  assert.equal(s.p2.statut, 'a-corriger'); assert.equal(s.p2.ecart, 1000); assert.equal(s.p2.source, 'accord de pause');
  assert.equal(s.p3.statut, 'a-prouver'); assert.match(s.p3.cause, /sans cause/);
  assert.equal(s.p4.statut, 'a-prouver'); assert.match(s.p4.cause, /sans compte/);
  assert.equal(s.p5.statut, 'a-prouver'); assert.match(s.p5.cause, /quote-part/);
  assert.equal(s.p6.statut, 'a-prouver', 'cause sans source = écart non expliqué');
  assert.equal(s.p7.statut, 'illisible');
  // intérêts différés lus à part, jamais ajoutés au restant
  const dif = [lcl('13/11/2030', '2 435,67'), lcl('13/12/2030', '2 345,67', 8, '79,51', '2 425,18'), lcl('13/01/2031', '2 255,67')].join('\n'); // inventé
  const rd = controlePrets({ an: 2030, prets: [PRETS[0]], tableaux: [{ pret: 'p1', lecteur: 'lcl', fichier: 'f1' }], lus: { p1: { texte: dif, fichier: 'f1' } }, soldes: { 164001: 234567 }, quotesParts: {} })[0];
  assert.equal(rd.statut, 'prouvee'); assert.equal(rd.differes, 7951);
  const q = controlePrets({ an: 2030, prets: [PRETS[4]], tableaux: TABLEAUX, lus: LUS, soldes: { 164005: 60500 }, quotesParts: { q: { taux: 0.5 } } });
  assert.equal(q[0].statut, 'prouvee', 'quote-part prouvée appliquée au restant lu'); assert.equal(q[0].crd, 60500);
  const nonLu = controlePrets({ an: 2030, prets: [PRETS[0]], tableaux: TABLEAUX, lus: {}, soldes: {}, quotesParts: {} });
  assert.equal(nonLu[0].statut, 'illisible');
  assert.equal(controlePrets({ an: 2030, prets: [PRETS[0]], tableaux: [], lus: LUS, soldes: {}, quotesParts: {} })[0].statut, 'a-prouver', 'tableau non déclaré');
  // relecture M1 : texte rangé d'un autre document que celui déclaré = illisible
  const autre = controlePrets({ an: 2030, prets: [PRETS[0]], tableaux: [{ ...TABLEAUX[0], fichier: 'nouveau' }], lus: LUS, soldes: { 164001: 121000 }, quotesParts: {} })[0];
  assert.equal(autre.statut, 'illisible'); assert.match(autre.cause, /déclaré/);
});

const E = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, journal = 'OD', date = '2030-12-31') => ({ compte, debit, credit, journal, date, libelle_compte: compte });
const FEC = [E('706000', 0, 100000), E('606000', 50000, 0), E('108000', 0, 50000), E('164001', 0, 121000, 'AN', '2030-01-01'), E('164002', 0, 120000, 'AN', '2030-01-01')];
const CFG = createRequire(import.meta.url)('../config/liasse_is.json');

test('case 156 : causes prêt par prêt dans la liasse ; le pire statut gagne', () => {
  const b = { cases: [], etat39c: {} };
  const c156 = (/** @type {any} */ prets) => liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b, pages: {}, prec39c: null, accuseOk: true, prets }).cases.find((/** @type {any} */ x) => x.case === '156');
  const ok = c156({ prets: PRETS.slice(0, 1), tableaux: TABLEAUX, lus: LUS, quotesParts: {} });
  assert.equal(ok.causes.find((/** @type {any} */ x) => x.pret === 'p1').statut, 'prouvee');
  const deux = c156({ prets: PRETS.slice(0, 3), tableaux: TABLEAUX, lus: LUS, quotesParts: {} });
  assert.deepEqual(deux.causes.filter((/** @type {any} */ x) => x.pret).map((/** @type {any} */ x) => x.statut), ['a-corriger', 'a-prouver', 'prouvee']); // lot A22d : non prouvés d'abord
  assert.equal(c156({ prets: PRETS.slice(0, 1), tableaux: TABLEAUX, lus: {}, quotesParts: {} }).statut, 'illisible', 'tableau non lu');
  assert.match(c156(null).causes.map((/** @type {any} */ x) => x.cause).join(), /prêts non fournis/);
  assert.match(c156({ prets: [], tableaux: [], lus: {}, quotesParts: {} }).causes.map((/** @type {any} */ x) => x.cause).join(), /aucun prêt au classement/);
});

test('robot : tableau d\'un prêt servi puis rangé (empreinte contrôlée) dans base-juge-prets, signature qui suit les tableaux', async () => {
  const octets = Buffer.from('%PDF tableau'), sha = (await import('node:crypto')).createHash('sha256').update(octets).digest('hex');
  const cfg = createRequire(import.meta.url)('../config/liasses-deposees.json').lmnp['2025'];
  const [t, ti] = cfg.prets.filter((/** @type {any} */ x) => x.item);
  const avant = globalThis.fetch;
  /** @type {string[]} */ const urls = [];
  globalThis.fetch = /** @type {any} */ (async (/** @type {string} */ u) => { urls.push(u); return { ok: true, status: 200, arrayBuffer: async () => octets }; });
  try {
    const d = depotMemoire([]);
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'pret', t.pret)).empreinte, sha);
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: 'autre', texte: 'x' }, d, 'pret', t.pret)).ok, false);
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, texte: 'x'.repeat(200001) }, d, 'pret', t.pret)).ok, false);
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, texte: TCA }, d, 'pret', t.pret)).rangee, true);
    const v = d.etat.get('base-juge-prets:2025');
    assert.equal(v.docs[t.pret].sha256, sha); assert.match(v.sig, /^[0-9a-f]{64}$/);
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'pret', t.pret)).deja, true);
    assert.equal((await rangerJugeLiasse('j', 2025, {}, d, 'pret', 'inconnu')).absent, true);
    assert.equal(pretsPourLiasse(2025, v).lus[t.pret].texte, TCA);
    assert.ok(pretsPourLiasse(2025, v).prets.length > 0);
    // relecture M3 : tableau désigné par son identifiant OneDrive
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, texte: TCA }, d, 'pret', ti.pret)).rangee, true);
    assert.ok(urls.some((u) => u.includes(`/items/${ti.item}/content`)));
    assert.equal(d.etat.get('base-juge-prets:2025').docs[ti.pret].fichier, ti.item);
    // relecture G2 : la signature suit le document et son empreinte
    const docs = d.etat.get('base-juge-prets:2025').docs, s0 = signaturePrets(docs);
    assert.equal(d.etat.get('base-juge-prets:2025').sig, s0);
    assert.notEqual(signaturePrets({ ...docs, [t.pret]: { ...docs[t.pret], sha256: 'autre' } }), s0);
    assert.notEqual(signaturePrets({ ...docs, [t.pret]: { ...docs[t.pret], fichier: 'autre' } }), s0);
  } finally { globalThis.fetch = avant; }
});

test('config : chaque tableau déclaré nomme un prêt du classement, un lecteur connu et, s\'il a une cause d\'écart, sa source', () => {
  const req = createRequire(import.meta.url);
  const prets = req('../config/classement.json').prets.map((/** @type {any} */ p) => p.id);
  for (const t of Object.values(req('../config/liasses-deposees.json').lmnp).flatMap((/** @type {any} */ x) => x.prets || [])) { // lot prets-2026-3 : chaque exercice
    assert.ok(prets.includes(t.pretDe || t.pret), t.pret); // lot A-4 : document successif d'un prêt (pretDe)
    if (t.fichier || t.item) assert.ok(LECTEURS.includes(t.lecteur) || LECTEURS_ATTESTATION.includes(t.lecteur), t.pret); // lot A-4b : attestation d'intérêts
    assert.ok(!t.fichier || !/\d{5,}/.test(t.fichier), 'aucun numéro de contrat ni montant dans un chemin (dépôt public)');
    if (t.cause_ecart) { assert.ok(t.source, t.pret); assert.doesNotMatch(t.cause_ecart + t.source, /\d+,\d\d/, 'aucun montant (dépôt public)'); }
    if (t.cause_interets) { assert.ok(t.source, t.pret); assert.doesNotMatch(t.cause_interets + t.source, /\d+,\d\d/, 'aucun montant (dépôt public)'); }
  }
});

test('relecture G2 : liasse en base périmée si les tableaux changent (signature écrite et comparée)', async () => {
  const { readFileSync } = await import('node:fs');
  const b = readFileSync('api/_compta_base.js', 'utf8');
  assert.match(b, /prets_sig: jr \? jr\.sig \|\| null : null/);
  assert.match(readFileSync('api/_compta_liasse_suivi.js', 'utf8'), /\(l\.prets_sig \|\| null\) !== \(jr \? jr\.sig \|\| null : null\)/); // lot 38 : fraîcheur partagée
  assert.match(readFileSync('api/_compta_fin_table.js', 'utf8'), /liasseAJour\(l, \{ version: VERSION_LIASSE, b, li, jeuFec, jg, jp, ja, jr(, finLmnp)?(, f2031: j31 \? j31\.cle : null)? \}\)/); // lot A-5a-1 : + sources de fin_lmnp ; A-5a-3 : déplacé dans api/_compta_fin_table.js
  assert.match(b, /etatLire\(`base-juge-prets:\$\{an\}`\)\]\);\n\s+const \{ acc/);
});

test('relecture 2 (GRAVE) : case 156 lue sur une page 2033-A : le statut des prêts y entre (le pire gagne)', async () => {
  const { page2033A } = await import('./aide-liasse.js');
  const page = page2033A({ brut: '0', amort: '0', net: '0', capital: '0', resultat: '0', total1: '0', emprunts: '2 410', fourn: '0', total3: '2 410', total: '2 410', plusUnAn: '0', acquis: '0' });
  const c156 = (/** @type {any} */ prets) => liasseEntiere({ an: 2030, fec: FEC, journauxOuverture: ['AN'], regles: CFG, b: { cases: [], etat39c: {} }, pages: { '2033-A': page }, prec39c: null, accuseOk: true, prets }).cases.find((/** @type {any} */ x) => x.case === '156');
  const base = { prets: PRETS.slice(0, 2), tableaux: TABLEAUX, quotesParts: {} };
  const ok = c156({ ...base, lus: LUS });
  assert.equal(ok.juge, 2410); assert.equal(ok.cabinet, 2410);
  assert.equal(ok.statut, 'a-prouver', 'prêt prouvé et prêt à corriger : à-nouveaux à prouver reste le pire');
  assert.equal(c156({ ...base, lus: { p1: LUS.p1 } }).statut, 'illisible', 'un tableau non lu rend la case illisible');
});
