// Lot A-4b (21/12/2026, suite du lot A-4) : (1) attestation d'intérêts de la banque lue par le robot « Classement » et source des
// intérêts du prêt (total banque « lu », part du bien jamais déduite sans quote-part prouvée) ; (2) « a-corriger » seulement avec une
// cause prouvée par une pièce nommée, sinon « a-prouver » avec la raison ; (3) tableau : dates en double refusées, 1re échéance
// retenue contrôlée comme les autres. Données fictives (aucun montant réel : dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lireAttestationInterets, controleInterets, interetsTableau, corpsDocumentPret, LECTEURS_ATTESTATION } from '../compta/preuves/prets-interets.js';
import { lireEcheances } from '../compta/preuves/prets-bilan.js';
import { VERSION_LIASSE } from '../compta/preuves/liasse.js';
import { rangerJugeLiasse } from '../api/_compta_liasse_juge.js';
import { depotMemoire } from '../api/_pieces.js';
const req = createRequire(import.meta.url);

const LIB = 'int[ée]r[êe]ts';
const ATT = ['BANQUE FICTIVE', 'Attestation d’intérêts', 'Prêt immobilier — exercice 2031', 'Montant des intérêts payés en 2031 :    1 234,56 €', 'Fait le 01/02/2032'].join('\n'); // inventé

test('attestation : un seul montant lu après le libellé des intérêts, sur la même ligne', () => {
  assert.deepEqual(lireAttestationInterets({ texte: ATT }, 2031, LIB), { ok: true, interets: 123456 }); // inventé
  // formes de l'OCR : point ou rien comme séparateur de milliers ; montant répété identique : un seul montant
  assert.equal(/** @type {any} */ (lireAttestationInterets({ texte: 'Année 2031\nIntérêts : 1.234,56\nRappel intérêts 1234,56' }, 2031, LIB)).interets, 123456); // inventé
  // un taux n'est pas un montant
  assert.equal(/** @type {any} */ (lireAttestationInterets({ texte: 'Taux d’intérêts 1,25 %\nIntérêts 2031 : 7,00' }, 2031, LIB)).interets, 700); // inventé
});

test('attestation : illisible avec la raison (sans texte, pages non lues, année absente, libellé absent, zéro ou plusieurs montants)', () => {
  const r = (/** @type {any} */ d, an = 2031) => /** @type {any} */ (lireAttestationInterets(d, an, LIB));
  assert.match(r({ texte: '   \n ' }).raison, /aucun texte/);
  assert.match(r({ texte: ATT, ocr: { relues: 1, nonLues: 2 } }).raison, /non lues/);
  assert.match(r({ texte: ATT }, 2030).raison, /année 2030/);
  assert.match(r({ texte: 'Exercice 2031\nMontant payé : 10,00' }).raison, /libellé des intérêts absent/); // inventé
  assert.match(r({ texte: 'Attestation d’intérêts 2031\n1 234,56' }).raison, /aucun montant après le libellé/, 'montant sur la ligne suivante : jamais pris'); // inventé
  assert.match(r({ texte: 'Intérêts 2031 : 10,00 assurance 2,00' }).raison, /plusieurs montants/); // inventé
  assert.match(r({ texte: 'Intérêts 2031 : 10,00\nIntérêts différés : 3,00' }).raison, /plusieurs montants/); // inventé
  assert.match(/** @type {any} */ (lireAttestationInterets({ texte: ATT }, 2031, '')).raison, /libellé des intérêts non déclaré/);
  assert.equal(lireAttestationInterets({ texte: ATT }, 2031, LIB).ok, true);
});

const PRETS = [{ id: 'p-s', comptes: [], refFec: 'VILLE S' }];
const FEC = [
  { cle: 's1', journal: 'OD', ecriture: '1', date: '2031-12-31', compte: '661100', libelle: 'INTERETS EMPRUNT VILLE S', debit: 61728, credit: 0 }, // inventé
  { cle: 's2', journal: 'OD', ecriture: '1', date: '2031-12-31', compte: '108000', libelle: 'INTERETS EMPRUNT VILLE S', debit: 0, credit: 61728 }, // inventé
];
const T_ATT = { pret: 'p-s', lecteur: 'attestation-interets', fichier: 'dossier/attestation.pdf', libelle_interets: LIB, quotePart: 'q-s' };
const LU = { 'p-s': { fichier: 'dossier/attestation.pdf', texte: ATT, sha256: 'z', ocr: { relues: 0, nonLues: 0 } } };
const E = { an: 2031, prets: PRETS, tableaux: [T_ATT], lus: LU, fec: FEC };

test('case 294 : intérêts de la banque lus sur l’attestation ; part du bien non prouvée : « a-prouver », part jamais déduite', () => {
  const r = controleInterets({ ...E, quotesParts: { 'q-s': { taux: null, raison: 'part louée à prouver' } } });
  const p = r.prets[0];
  assert.equal(p.statut, 'a-prouver'); assert.match(p.cause, /quote-part/); assert.match(p.cause, /attestation/);
  assert.equal(p.interets_banque, 123456, 'total des intérêts de la banque : lu'); assert.equal(p.attestation.statut, 'lu'); assert.equal(p.attestation.sha256, 'z'); // inventé
  assert.equal(p.tableau, null, 'part du bien non déduite'); assert.equal(p.ecart, undefined);
  assert.equal(p.fec, 61728); assert.deepEqual(p.ecritures, ['s1']); // inventé
  assert.equal(r.tableau_centimes, null);
});

test('case 294 : attestation illisible, non lue ou changée ; quote-part prouvée : comparée au FEC comme un tableau', () => {
  const qp = { 'q-s': { taux: 0.5, source: 'pièce fictive' } };
  const ill = controleInterets({ ...E, quotesParts: qp, lus: { 'p-s': { ...LU['p-s'], texte: '' } } }).prets[0];
  assert.equal(ill.statut, 'illisible'); assert.match(ill.cause, /aucun texte/); assert.equal(ill.interets_banque, undefined);
  assert.equal(controleInterets({ ...E, quotesParts: qp, lus: {} }).prets[0].statut, 'illisible');
  assert.equal(controleInterets({ ...E, quotesParts: qp, lus: { 'p-s': { ...LU['p-s'], fichier: 'autre.pdf' } } }).prets[0].statut, 'illisible');
  const ok = controleInterets({ ...E, quotesParts: qp }).prets[0];
  assert.equal(ok.statut, 'prouvee'); assert.equal(ok.tableau, 61728); assert.equal(ok.ecart, 0); // inventé
  const ecart = controleInterets({ ...E, quotesParts: { 'q-s': { taux: 0.4, source: 'pièce fictive' } } }).prets[0];
  assert.equal(ecart.statut, 'a-prouver'); assert.match(ecart.cause, /sans cause/);
  // attestation et tableau mêlés pour un même prêt : jamais additionnés
  const mele = controleInterets({ ...E, quotesParts: qp, tableaux: [T_ATT, { pret: 'p-s-2', pretDe: 'p-s', lecteur: 'ca', item: 'x' }] }).prets[0];
  assert.equal(mele.statut, 'illisible'); assert.match(mele.cause, /attestation/);
});

test('MOYEN 1 : écart avec une raison sans pièce qui prouve la cause : « a-prouver » avec la raison, jamais « a-corriger »', () => {
  const TXT = ['ECH 13/12/2030   ' + ['90,00', '10,00', '0,00', '0,00', '100,00', '500,00', '0,00', '500,00'].map((x) => x.padStart(12)).join('    '), // inventé
    'ECH 13/01/2031   ' + ['91,00', '9,00', '0,00', '0,00', '100,00', '409,00', '0,00', '409,00'].map((x) => x.padStart(12)).join('    '), // inventé
    'ECH 13/01/2032   ' + ['92,00', '8,00', '0,00', '0,00', '100,00', '317,00', '0,00', '317,00'].map((x) => x.padStart(12)).join('    ')].join('\n'); // inventé
  const prets = [{ id: 'p-m', comptes: ['164130'], refFec: 'VILLE M' }];
  const fec = [{ cle: 'm1', journal: 'OD', ecriture: '1', date: '2031-12-31', compte: '661100', libelle: 'INTERETS VILLE M', debit: 2000, credit: 0 }]; // inventé
  const t = { pret: 'p-m', lecteur: 'lcl', item: 'im', raison_interets: 'base d’intérêts du cabinet sans pièce' };
  const e = { an: 2031, prets, lus: { 'p-m': { fichier: 'im', texte: TXT, sha256: 'm' } }, quotesParts: {}, fec };
  const p = controleInterets({ ...e, tableaux: [t] }).prets[0];
  assert.equal(p.statut, 'a-prouver'); assert.match(p.cause, /base d’intérêts du cabinet sans pièce/); assert.equal(p.ecart, 900 - 2000); // inventé
  // cause écrite sans pièce nommée (source) : jamais « a-corriger »
  const sansSource = controleInterets({ ...e, tableaux: [{ ...t, raison_interets: undefined, cause_interets: 'cause', sens_interets: 'tableau<fec' }] }).prets[0];
  assert.equal(sansSource.statut, 'a-prouver');
});

test('config 2025 : Saint-Maurice lu sur l’attestation (LMNP25), quote-part non prouvée ; Montévrain « a-prouver » avec sa raison', () => {
  const cl = req('../config/classement.json'), lia = req('../config/liasses-deposees.json').lmnp['2025'];
  const sm = lia.prets.find((/** @type {any} */ x) => x.pret === 'saint-maurice-bred');
  assert.ok(LECTEURS_ATTESTATION.includes(sm.lecteur));
  assert.match(sm.fichier, /^01 - Immobilier\/11\.LMNP\/116-Comptabilité & Fiscalité LMNP\/LMNP25\/Saint-Maurice\/.*Attestation intérêts prêt 2025.*\.pdf$/);
  assert.doesNotMatch(sm.fichier, /\d,\d\d|\d{5,}/, 'aucun montant ni numéro dans le chemin (dépôt public)');
  assert.ok(sm.libelle_interets && new RegExp(sm.libelle_interets, 'i').test('Intérêts'));
  const q = cl.quotesParts[sm.quotePart];
  assert.ok(q && q.taux === null, 'quote-part de Saint-Maurice non prouvée : part LMNP jamais déduite');
  for (const t of lia.prets.filter((/** @type {any} */ x) => x.pretDe === 'montevrain-lcl')) assert.equal(t.cause_interets, undefined, t.pret);
  // lot A-19b : « aucune pièce lue ne donne la base » remplacé par l'attestation LCL lue en contrôle (contradiction « a-prouver »)
  assert.ok(lia.prets.some((/** @type {any} */ x) => x.pretDe === 'montevrain-lcl' && x.contradiction === 'a-prouver'));
  for (const t of lia.prets) if (t.cause_interets) assert.ok(t.source, t.pret);
});

test('MOYEN 2 : deux échéances à la même date = tableau illisible (jamais comptées deux fois)', () => {
  const l = (/** @type {string} */ d, /** @type {string[]} */ c) => `ECH ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;
  const t = [l('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '500,00', '0,00', '500,00']), // inventé
    l('13/01/2031', ['91,00', '9,00', '0,00', '0,00', '100,00', '409,00', '0,00', '409,00']), // inventé
    l('13/01/2031', ['0,00', '0,00', '0,00', '0,00', '0,00', '409,00', '0,00', '409,00'])].join('\n'); // inventé
  const r = /** @type {any} */ (lireEcheances(t, 'lcl'));
  assert.equal(r.ok, false); assert.match(r.raison, /même date/);
});

test('MOYEN 2 : 1re échéance du tableau retenue pour l’exercice sans restant contrôlé = illisible (case 294 comme case 156)', () => {
  const l = (/** @type {string} */ d, /** @type {string[]} */ c) => `ECH ${d}   ${c.map((x) => x.padStart(12)).join('    ')}`;
  const t = [l('13/01/2031', ['91,00', '9,00', '0,00', '0,00', '100,00', '409,00', '0,00', '409,00']), // inventé
    l('13/01/2032', ['92,00', '8,00', '0,00', '0,00', '100,00', '317,00', '0,00', '317,00'])].join('\n'); // inventé
  const r = /** @type {any} */ (interetsTableau(t, 'lcl', 2031));
  assert.equal(r.ok, false); assert.match(r.raison, /1re échéance/);
  // la même échéance précédée d'une ligne d'avant l'exercice : contrôlée par l'enchaînement du restant
  const avec = [l('13/12/2030', ['90,00', '10,00', '0,00', '0,00', '100,00', '500,00', '0,00', '500,00']), t].join('\n'); // inventé
  assert.equal(/** @type {any} */ (interetsTableau(avec, 'lcl', 2031)).interets, 900); // inventé
  // CA : 1re ligne sans restant imprimé (prêt soldé) : rien ne la contrôle
  const ca = 'ECHEANCE                         05/06/2031       1,0000        110,00    100,00       10,00'; // inventé
  assert.equal(interetsTableau(ca, 'ca', 2031).ok, false);
});

test('robot : attestation lue par OCR si besoin (version de lecture rangée) ; tableau lu « -layout » comme avant', () => {
  const outils = { texteDuPdf: () => 'layout', lirePdf: () => ({ texte: 'ocr', relues: 1, nonLues: 0 }), lecture: 'v1' };
  assert.deepEqual(corpsDocumentPret({ lecteur: 'attestation-interets' }, Buffer.from('x'), 'h', outils), { octetsSha: 'h', texte: 'ocr', ocr: { relues: 1, nonLues: 0 }, lecture: 'v1' });
  assert.deepEqual(corpsDocumentPret({ lecteur: 'lcl' }, Buffer.from('x'), 'h', outils), { octetsSha: 'h', texte: 'layout' });
});

test('serveur : attestation rangée avec sa version de lecture (relue si la version change), texte vide gardé (illisible)', async () => {
  const octets = Buffer.from('%PDF attestation'), sha = (await import('node:crypto')).createHash('sha256').update(octets).digest('hex');
  const sm = req('../config/liasses-deposees.json').lmnp['2025'].prets.find((/** @type {any} */ x) => x.pret === 'saint-maurice-bred');
  const avant = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => ({ ok: true, status: 200, arrayBuffer: async () => octets }));
  try {
    const d = depotMemoire([]);
    assert.equal((await rangerJugeLiasse('j', 2025, { lecture: 'v1' }, d, 'pret', sm.pret)).empreinte, sha);
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, texte: '', ocr: { relues: 1, nonLues: 0 }, lecture: 'v1' }, d, 'pret', sm.pret)).rangee, true);
    const doc = d.etat.get('base-juge-prets:2025').docs[sm.pret];
    assert.equal(doc.lecture, 'v1'); assert.deepEqual(doc.ocr, { relues: 1, nonLues: 0 }); assert.equal(doc.texte, '');
    assert.equal((await rangerJugeLiasse('j', 2025, { lecture: 'v1' }, d, 'pret', sm.pret)).deja, true);
    assert.equal((await rangerJugeLiasse('j', 2025, { lecture: 'v2' }, d, 'pret', sm.pret)).deja, false, 'lecteur changé : relu');
    assert.equal((await rangerJugeLiasse('j', 2025, { octetsSha: sha, texte: 'x', lecture: 'v2' }, d, 'pret', sm.pret)).ok, false, 'attestation sans compte des pages OCR : refusée');
  } finally { globalThis.fetch = avant; }
});

test('version de la liasse changée (lecteur des intérêts changé : base-liasse refaite)', () => {
  assert.equal(VERSION_LIASSE, 'liasse-10'); // lot AOUV (liasse-7 : lot A-19b ; liasse-6 : action 27)
});
