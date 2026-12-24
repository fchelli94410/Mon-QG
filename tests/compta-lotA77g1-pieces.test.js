// Lot A77g1, relecture 1 (MOYEN et FAIBLE) : charge extournée sur le chemin « pièce reliée », et dette 408 comptée par compte ET auxiliaire
// dans le journal. Harnais du lot A77f (tests/compta-lotA77f.test.js) recopié ; pièces, vendeurs, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { PREFIXE_EXTOURNE } from '../compta/preuves/extournes-ouverture.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031;
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', sens: 'debit', categorie: { type: 'piece' } }, { id: 'loyer', sens: 'credit', categorie: { type: 'lmnp', compte: '706300', bien: 'b1' } }, { id: 'interne', categorie: { type: 'interne' } }, { id: 'perso', categorie: { type: 'perso' } }, { id: 'charge', categorie: { type: 'lmnp', compte: '614000' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `BANQUE ${rang}`, ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, pieces, o = {}, part = 0) => ({ id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces, ...o });
const P = (c, o = {}) => ({ cle: c, domaine: 'lmnp', type: 'facture', theme: 'menage', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Vendeur Zorglub', remarque: 'lessive', date: '2031-03-08', montant: 1200, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null, ...o });
const verdicts = (us, o = {}) => ({ ok: true, sha: 'x', parLigne: new Map(us.filter((u) => u.statut === 'piece-reliee').map((u) => [u.id, [{ ligne: u.id, verdict: 'reliee', montant_ocr: false, pieces: u.pieces, biens: [], ...o }]])) });
const J = (banque, us, pieces, o = {}) => journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces, verdicts: verdicts(us), ...o });
const jambe = (j, l) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((x) => x.source === cle(l)); assert.equal(e.length, 1); return e[0].lignes.find((x) => !/^512/.test(x.compte)); };
const choisi = (x, compte, reserve) => { assert.equal(x.compte, compte); assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, /compte choisi sur la pièce/); if (reserve) assert.match(x.raison, reserve); };
const COPRO = { type: 'appel-fonds', theme: 'copro', remarque: 'appel du 1er trimestre' };
const CHARGE_EXTOURNEE = /charge de l'an dernier extournée, à prouver : ce paiement peut la solder/;
// à-nouveaux avec une charge à payer de N-1 (408100, 60 centimes) ; extourne au 1/1 sur 614000 (appel de fonds) ou 616120 (assurance)
const OUV = (aux = null) => [{ compte: '213000', debit: 5060, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }, { compte: '408100', aux, debit: 0, credit: 60 }];
const EXT = (charge, aux) => [{ journal: 'OD', date: '2031-01-01', source: `${PREFIXE_EXTOURNE}2030-OD-1`, lib: 'Extourne : x', lignes: [{ compte: '408100', ...(aux ? { aux } : {}), debit: 60, credit: 0, statut: 'a-prouver', raison: 'r' }, { compte: charge, debit: 0, credit: 60, statut: 'a-prouver', raison: 'r' }] }];
const avec = (charge, p, o = {}) => { const l = L(1, -1200), j = J([l], [U(l, [p.cle])], [p], { ouvertures: OUV(), odExtournes: EXT(charge), ...o }); return { j, x: jambe(j, l) }; };

test('pièce reliée sur la charge extournée : garde « charge de l\'an dernier extournée », reste à prouver ; autre charge : non', () => {
  const a = avec('614000', P('f#1', COPRO)); choisi(a.x, '614000'); assert.match(a.x.raison, CHARGE_EXTOURNEE); assert.deepEqual(a.j.listes.dettes_ouvertes, []);
  const b = avec('616120', P('f#1', COPRO)); choisi(b.x, '614000'); assert.doesNotMatch(b.x.raison, CHARGE_EXTOURNEE); assert.doesNotMatch(b.x.raison, /dette ou créance des à-nouveaux/);
  const c = avec('614000', P('f#1', COPRO), { odExtournes: [] }); assert.match(c.x.raison, /dette ou créance des à-nouveaux pas encore soldée/); assert.deepEqual(c.j.listes.dettes_ouvertes, ['408100']);
});

test('dette 408 par compte ET auxiliaire : une extourne d\'un autre auxiliaire ne solde rien et n\'est pas écrite', () => {
  const l = L(1, -1200), p = P('f#1', COPRO);
  const bon = J([l], [U(l, [p.cle])], [p], { ouvertures: OUV('TA'), odExtournes: EXT('614000', 'TA') }); assert.deepEqual(bon.listes.dettes_ouvertes, []);
  const autre = J([l], [U(l, [p.cle])], [p], { ouvertures: OUV('TA'), odExtournes: EXT('614000', 'TB') });
  assert.deepEqual(autre.listes.dettes_ouvertes, ['408100']); assert.equal(autre.ecritures.filter((e) => String(e.source).startsWith(PREFIXE_EXTOURNE)).length, 0);
  assert.ok(autre.listes.refusees.some((r) => String(r.source).startsWith(PREFIXE_EXTOURNE)));
});
