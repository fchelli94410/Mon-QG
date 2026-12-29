// Lot causes-rangees-2 (étape 77, 28/12/2026) : causes posées par chemin sur les lignes « à prouver » du journal LMNP et des dotations.
// Écrit avant la fin du code ; un essai par cas réel et par panne de docs/lancements/LOT-causes-rangees-2.json. Aucune cause « papier »
// (nature-non-lue, montant-incertain) n'est posée par ces chemins : rien ne passe en attente. Libellés, pièces, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';
import { avisRanges } from '../compta/preuves/impots-payes.js';
import { VERSION_IMMEUBLES } from '../compta/preuves/immeubles-cedes.js';
import { VERSION_IMPOTS } from '../compta/preuves/impots-taxes.js';
import { bloque } from '../compta/preuves/causes.js';
import { REGLAGES, jugerJournal, CODES_ATTENTE } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp, PAPIER = ['nature-non-lue', 'montant-incertain'];
const AN = 2031, ATTENTE = '471000';
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: { zorg: '467050' } };
const CFGC = { prets: [{ id: 'hb', comptes: [] }, { id: 'pb', comptes: ['164100'] }], quotesParts: {}, regles: [
  { id: 'piece', sens: 'debit', categorie: { type: 'piece' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '606300', bien: 'b1' } },
  { id: 'chargeSansBien', sens: 'debit', categorie: { type: 'lmnp', compte: '606300' } }, { id: 'interne', categorie: { type: 'interne' } },
  { id: 'perso', categorie: { type: 'perso' } }, { id: 'hb', categorie: { type: 'pret', pret: 'hb' } }, { id: 'pb', categorie: { type: 'pret', pret: 'pb' } },
  { id: 'pinconnu', categorie: { type: 'pret', pret: 'zz' } }, { id: 'inter', categorie: { type: 'intermediaire', source: 'zorg' } }, { id: 'interx', categorie: { type: 'intermediaire', source: 'zz' } },
  { id: 'sanscompte', categorie: { type: 'lmnp' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }]; // inventé
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `BANQUE ${rang}`, ...o }); // inventé
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
/** unité classée par une règle */
const C = (l, regle, o = {}, part = 0) => { const k = (CFGC.regles.find((r) => r.id === regle) || {}).categorie || {}; return { id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: k.type, pcg: k.compte || null, bien: k.bien || null, statut: 'classee', raison: null, journal_ok: true, ...o }; };
/** unité reliée à une pièce */
const U = (l, pieces, o = {}) => ({ id: `${cle(l)}#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces, ...o });
const P = (c, o = {}) => ({ cle: c, domaine: 'lmnp', type: 'facture', theme: 'menage', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Vendeur Zorglub', remarque: 'lessive', date: '2031-03-08', montant: 1200, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null, ...o }); // inventé
const VR = (u, o = {}) => ({ ligne: u.id, verdict: 'reliee', montant_ocr: false, pieces: u.pieces || ['k1'], biens: [], ...o });
const parLigne = (vs) => ({ ok: true, sha: 'x', parLigne: vs.reduce((m, v) => m.set(v.ligne, [...(m.get(v.ligne) || []), v]), new Map()) });
const J = (banque, us, o = {}) => journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: [], verdicts: parLigne([]), ...o });
const ecr = (j, source) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((x) => x.source === source); assert.equal(e.length, 1, source); return e[0]; };
const jambe = (j, l) => ecr(j, cle(l)).lignes[1];
const codes = (y) => (y.causes || []).map((c) => c.code);
/** une dépense reliée à une pièce : codes de la jambe de contrepartie */
const piece = (p, lo = {}, o = {}) => { const l = L(1, -1200, lo), u = U(l, [p.cle]); const y = jambe(J([l], [u], { pieces: [p], verdicts: parLigne([VR(u)]), ...o }), l); return { y, c: codes(y) }; };
/** une ligne classée par une règle : codes de la contrepartie */
const regle = (r, m = -1200, uo = {}, v, o = {}) => { const l = L(1, m), u = C(l, r, uo); const y = jambe(J([l], [u], { verdicts: parLigne(v === undefined ? [VR(u)] : v ? [v(u)] : []), ...o }), l); return { y, c: codes(y) }; };

test('Ligne de banque reliée à une pièce de nature hors liste (usage à trancher)', () => {
  const { y, c } = piece(P('f#1', { theme: 'outillage', remarque: 'perceuse du loueur' }));
  assert.deepEqual([y.compte, y.statut, c], [ATTENTE, 'a-prouver', ['compte-a-confirmer']]);
  assert.ok(CODES_ATTENTE.choix.includes('compte-a-confirmer')); assert.equal(bloque(y.causes), true);
  assert.deepEqual(piece(P('f#1', { remarque: 'prestation de ménage' })).c, ['compte-a-confirmer'], 'prestation ou appareil : jamais nature-non-lue');
});

test('Pièce reliée sans compte : montant non vérifié, ou autre devise', () => {
  for (const o of [{ montant_verifie: false, montant_ocr: true }, { devise: 'USD' }]) { const { y, c } = piece(P('f#1', o)); assert.deepEqual([y.compte, c], [ATTENTE, ['controle-non-fait']]); }
});

// avis de taxe foncière refusé (harnais repris de tests/compta-lot-foncier-prouve-1.test.js)
const MT = 71200, SHA = 'a'.repeat(64), ID = 'A|r1|1#0'; // inventé
const avis = (o = {}) => ['   CENTRE DES FINANCES PUBLIQUES', '   Somme à prélever', `   ZORGVILLE       712,00 €`, `   Date limite de paiement : 15/10/${AN}`, `   07/08/${AN}`, // inventé
  `   La somme sera prélevée le 27/10/${AN}.`, '\fMX2 PROPRIETAIRE      DUPIN', '', '      11,11      0,222   33,33', '      15 RUE DES LILAS', '      1111      1111', '      333      1     100    640', '      +1,11      0', // inventé
  'Pour assurer la compensation, votre commune fera l\'objet d\'une retenue     28', 'produit de taxe foncière de 22 €. Pour plus, consultez la notice.', ...(o.plus ?? []), '                                712', 'Références administratives : 760 01'].join('\n'); // inventé
function fonciere(plus) {
  const cfg = { ...CFG, intermediaires: {}, taxes_foncieres: { par_exercice: { [AN]: { b1: { source: `acte et bail de ${AN}, inventés`, lu_le: '2032-01-01' } } } } };
  const l = { compte: 'A', releve: 'r1', rang: 1, date: `${AN}-10-27`, montant: -MT, libelle: 'PRLV FINANCES' }, u = { id: ID, compte: 'A', date: l.date, date_achat: null, montant: -MT, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces: ['f1#1'] };
  const p = { cle: 'f1#1', empreinte_fichier: SHA, domaine: 'lmnp', type: 'avis-impot', theme: 'impots', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'FINANCES PUBLIQUES', remarque: 'Taxes foncières, somme à prélever', date: `${AN}-08-07`, montant: MT, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null };
  const X = { piece: 'f1#1', nature: 'fonciere', bien: 'b1', date: `${AN}-08-07`, avis: MT, debits: [ID], montant: MT, preuve: 'texte' };
  const taxes = { impots: { version: VERSION_IMPOTS, an: AN, case: '244', prouvees: [X], a_prouver: [], doublons: [] }, immeubles: { version: VERSION_IMMEUBLES, an: AN, immeubles: [{ bien: 'b1', statut: 'non-cede', raisons: [], preuves: { avis: [SHA] } }] }, avis: avisRanges([p]), textes: { [SHA]: { texte: avis({ plus }), complet: true, tronque: false, origine: 'texte' } } };
  const j = journalLmnp({ an: AN, banque: [l], classement: [u], cfgClassement: CFGC, cfg, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '401000', auxLib: 'Cabinet X', debit: 0, credit: 5000 }], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: [p], verdicts: parLigne([VR(u, { biens: ['b1'] })]), od: [], taxes }); // inventé
  return ecr(j, 'A|r1|1').lignes.find((y) => !/^512/.test(y.compte));
}

test('Pièce reliée avec réserves : remboursement après clôture non vérifié, taxe foncière refusée, fourniture consommable à confirmer', () => {
  const apres = piece(P('f#1', { date: '2031-12-27' }), { date: '2031-12-28' });
  assert.match(apres.y.raison, /remboursement après le 31\/12 non vérifié/); assert.deepEqual(apres.c, ['compte-a-confirmer', 'remboursement-possible']);
  const tf = fonciere(['  3 RUE HAUTE']); assert.match(tf.raison, /; taxe foncière : .*une seule adresse/);
  assert.deepEqual(codes(tf), ['ouverture-non-soldee', 'compte-a-confirmer', 'detail-a-sortir', 'remboursement-possible', 'cause-inconnue'], 'texte composé « taxe foncière : … » : cause-inconnue fixe');
  const conso = piece(P('f#1')); assert.match(conso.y.raison, /fourniture consommable à confirmer/); assert.deepEqual(conso.c, ['compte-a-confirmer']);
  assert.deepEqual(piece(P('f#1', { devise: null })).c, ['compte-a-confirmer', 'controle-non-fait'], 'devise non lue : montant-incertain remplacé');
  assert.deepEqual(piece(P('f#1', { type: 'facture', theme: 'assurance', remarque: 'contrat habitation, avis d\'échéance' })).c, ['compte-a-confirmer', 'bien-non-lu', 'periode-a-prouver']);
  assert.deepEqual(piece(P('f#1'), {}, { ouvertures: null }).c, ['controle-non-fait', 'compte-a-confirmer'], 'à-nouveaux non fournis');
});

test('Ligne a-prouver du classement dont la raison est un texte de TEXTES (ex. « recette de nature non lue »)', () => {
  for (const raison of ['recette de nature non lue', 'montant illisible ou nul', null]) {
    const { y, c } = regle('charge', 1200, { statut: 'a-prouver', raison }); assert.deepEqual([y.compte, c], [ATTENTE, ['controle-non-fait']], String(raison));
  }
});

test('Recette au compte de l\'exploitant « recette à justifier » (crédit)', () => {
  const { y, c } = regle('perso', 1200); assert.deepEqual([y.compte, y.raison, c], ['108000', 'recette à justifier', ['cause-inconnue']]); assert.equal(bloque(y.causes), true);
  assert.equal(regle('perso', -1200).y.causes, undefined, 'dépense privée prouvée : aucune cause');
});

test('Charge à règle fixe sans pièce reliée selon le juge', () => {
  assert.deepEqual(regle('charge', -1200, {}, (u) => VR(u, { verdict: 'a-prouver' })).c, ['cause-inconnue']);
  assert.deepEqual(regle('charge', -1200, {}, null).c, ['cause-inconnue'], 'aucune pièce reliée');
  assert.deepEqual(regle('charge', -1200, {}, undefined, { verdicts: undefined }).c, ['controle-non-fait'], 'verdicts non fournis');
  assert.deepEqual(regle('charge', -1200, {}, undefined, { verdicts: { ok: false, raison: 'verdicts périmés (inventé)' } }).c, ['controle-non-fait'], 'texte variable : code du chemin');
  const l = L(1, -1200), u = C(l, 'charge'); assert.deepEqual(codes(jambe(J([l], [u], { verdicts: parLigne([VR(u), VR(u)]) }), l)), ['controle-non-fait'], 'verdicts en double');
});

test('Charge à règle fixe, pièce au montant lu par OCR seulement, bien non lu, à-nouveaux non soldés', () => {
  const ouv = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '401000', auxLib: 'Fournisseur Z', debit: 0, credit: 5000 }]; // inventé
  const { y, c } = regle('chargeSansBien', -1200, {}, (u) => VR(u, { montant_ocr: true }), { ouvertures: ouv, cfgClassement: { ...CFGC, regles: CFGC.regles.map((r) => (r.id === 'chargeSansBien' ? { ...r, categorie: { type: 'lmnp', compte: '606300' } } : r)) } });
  assert.match(y.raison, /pas encore soldée.*bien non lu.*OCR seulement/);
  assert.deepEqual(c, ['ouverture-non-soldee', 'bien-non-lu', 'controle-non-fait']);
  assert.deepEqual(regle('charge', -1200, {}, undefined, { biensQuotePart: null }).c, ['controle-non-fait'], 'biens à quote-part non fournis');
  assert.deepEqual(regle('charge', -1200, { bien: 'b2' }).c, ['part-privee']);
});

test('Virement interne sans compte en face ; intermédiaire à lettrer', () => {
  const vi = regle('interne', -1200); assert.deepEqual([vi.y.statut, vi.c], ['a-prouver', ['controle-non-fait']]);
  const it = regle('inter', 1200); assert.deepEqual([it.y.compte, it.c], ['467050', ['controle-non-fait']]);
  assert.deepEqual(regle('interx', 1200).c, ['controle-non-fait'], 'intermédiaire sans compte');
  assert.deepEqual(regle('sanscompte', -1200).c, ['controle-non-fait'], 'règle sans compte');
  assert.deepEqual(regle('charge', -1200, { regle: 'inconnue' }).c, ['controle-non-fait'], 'classement différent des règles');
});

test('Prêt hors bilan ; échéance entière d\'un prêt au bilan', () => {
  assert.deepEqual(regle('hb', -1200).c, ['autre-regime']);
  const pb = regle('pb', -1200); assert.deepEqual([pb.y.compte, pb.y.statut, pb.c], ['164100', 'a-prouver', ['detail-a-sortir', 'controle-non-fait']]); // lot causes-prets-1 : partage refusé = controle-non-fait après la cause d'origine
  assert.deepEqual(regle('pinconnu', -1200).c, ['controle-non-fait'], 'prêt inconnu');
});

test('Achat de carte de l\'exercice précédent ; date d\'achat absente avec ou sans codes de la contrepartie, ou contrepartie d\'une décision sans codes', () => {
  const l = L(1, -600), a = C(l, 'charge', { montant: -300, date_achat: '2030-12-30' }, 1), b = C(l, 'charge', { montant: -200, date_achat: null }, 2), p = U(l, [], { id: `${cle(l)}#3`, montant: -100, date_achat: null, statut: 'piece-attendue', raison: 'pièce attendue : x', regle: 'piece', verdict: 'a-prouver' });
  const j = J([l], [a, b, p], { verdicts: parLigne([VR(a), VR(b), { ligne: p.id, verdict: 'a-prouver', raison: 'aucune pièce rangée au montant (inventé)', pieces: [] }]) });
  assert.deepEqual(codes(ecr(j, a.id).lignes[1]), ['periode-a-prouver']);
  assert.deepEqual(codes(ecr(j, b.id).lignes[1]), ['periode-a-prouver'], 'contrepartie prouvée : seule la période');
  assert.deepEqual(codes(ecr(j, p.id).lignes[1]), ['nature-non-lue', 'periode-a-prouver'], 'codes de la contrepartie « pièce attendue » gardés, inchangés');
  // décision « ne-pas-compter » sur une part sans date d'achat : refusée par le juge des décisions (sans-justificatif.js:75-76), la part garde sa contrepartie
  const d = { [b.id]: { compte: b.compte, date: b.date, date_achat: null, montant: b.montant, libelle: `lib ${b.id}`, choix: 'ne-pas-compter', bien: 'b1', nature: 'internet', annee_charge: AN, le: '2032-01-02T10:00:00.000Z' } }; // inventé
  const k = J([l], [a, b, p], { verdicts: parLigne([VR(a), VR(b), { ligne: p.id, verdict: 'a-prouver', raison: 'x', pieces: [] }]), decisions: d, libelles: { [b.id]: `lib ${b.id}` } });
  assert.deepEqual(codes(ecr(k, b.id).lignes[1]), ['periode-a-prouver']);
});

test('Unité absente du classement, identifiant en double, classement différent', () => {
  const l = L(1, -1200), u = C(l, 'charge');
  assert.deepEqual(codes(jambe(J([l], []), l)), ['controle-non-fait'], 'absente');
  assert.deepEqual(codes(jambe(J([l], [u, { ...u }], { verdicts: parLigne([VR(u)]) }), l)), ['controle-non-fait'], 'en double');
  assert.deepEqual(codes(jambe(J([l], [{ ...u, montant: -1100 }], { verdicts: parLigne([VR(u)]) }), l)), ['controle-non-fait'], 'différent');
});

// dotations (harnais repris de tests/compta-lotA77c.test.js)
const PLAN = req('../config/plan-comptable-lmnp.json');
const IMM = (() => { const cs = Object.values(PLAN.immobilisations).filter((c) => c && typeof c === 'object').flatMap((c) => Object.values(c)).filter((x) => x && x.compte).map((x) => String(x.compte)); return { achatsEcrits: new Map(), ouvertures: new Set(cs), ouverturesLues: true }; })();
const bienDu = (compte) => Object.values(PLAN.immobilisations).flatMap((c) => Object.entries(c)).find(([, x]) => x.compte === compte)?.[0] ?? 'b1';
const D = (x = {}) => ({ numero: 'A1', compte: '213100', bien: bienDu(x.compte || '213100'), designation: 'Zorglub', dotation: 10000, statut: 'egal-cabinet', raisons: [], ...x }); // inventé
const somme = (l) => l.reduce((s, x) => (s === null || x.dotation === null ? null : s + x.dotation), 0);
const dot = (lignes) => { const de = (s) => somme(lignes.filter((l) => l.statut === s)); return { an: AN, raisons: [], lignes, anomalies: [], sommes: { prouve: de('prouvee'), egal_cabinet: de('egal-cabinet'), a_prouver: de('a-prouver'), total: somme(lignes) } }; };
const F = (lignes, x = {}) => ecrituresFinAnnee({ an: AN, dotations: dot(lignes), interetsCourus: { an: AN, od: [], total_lu: 0, complet: true, statut: 'a-prouver' }, sejours: { an: AN, od: [], total_lu: 0, complet: true, statut: 'a-prouver', causes: [], en_transit: [] }, chargesAvance: { an: AN, retenues: [], a_part: [], total: 0 }, biensQuotePart: ['mixte'], acquisitionsLues: true, immobilisations: IMM, ...x });
const dots = (r) => r.od.map((o) => o.lignes.map(codes));

test('Dotation egal-cabinet sans autre raison ; avec part privée à répartir ; bien non lu ; mise en service à prouver', () => {
  const b = bienDu('213100');
  assert.deepEqual(dots(F([D()]))[0], [['reprise-cabinet'], ['reprise-cabinet']], 'causes sur les deux jambes');
  assert.deepEqual(dots(F([D()], { biensQuotePart: [b] }))[0][0], ['reprise-cabinet', 'part-privee']);
  assert.ok(dots(F([D({ bien: null })]))[0][0].includes('bien-non-lu'));
  assert.ok(dots(F([D({ bien: 'autre' })]))[0][0].includes('bien-non-lu'), 'bien différent de celui du compte');
  assert.deepEqual(dots(F([D({ statut: 'a-prouver', raisons: ['mise-en-service-a-prouver', 'duree-non-sourcee'] })]))[0][0], ['date-ou-duree-sans-source']);
  assert.deepEqual(dots(F([D({ statut: 'a-prouver', raisons: ['achat-non-prouve'] })]))[0][0], ['cause-inconnue'], 'autre code du tableau');
  assert.deepEqual(dots(F([D({ statut: 'a-prouver', raisons: [] })]))[0][0], ['cause-inconnue'], 'dotation à prouver selon son calcul');
  assert.deepEqual(dots(F([D({ raisons: 'x' })]))[0][0], ['controle-non-fait', 'reprise-cabinet'], 'raisons non lues');
  assert.deepEqual(dots(F([D()], { biensQuotePart: null }))[0][0], ['reprise-cabinet', 'controle-non-fait']);
  assert.equal(F([D()]).od[0].lignes[0].causes[0].ref, F([D()]).od[0].source);
  assert.equal(bloque(F([D()]).od[0].lignes[0].causes), true, 'reprise-cabinet bloque');
});

test('Texte resté sans code (prêt ou assurance, réserve propre, refus d\'abonnement)', () => {
  const pret = CFG0.comptes_pieces.regles_en_attente[0], l = L(1, -1200), u = U(l, ['f#1'], { regle: pret });
  const y = jambe(J([l], [u], { pieces: [P('f#1')], verdicts: parLigne([VR(u)]), cfgClassement: { ...CFGC, regles: [...CFGC.regles, { id: pret, sens: 'debit', categorie: { type: 'piece' } }] } }), l);
  assert.deepEqual([y.compte, codes(y)], [ATTENTE, ['cause-inconnue']]);
  const propre = regle('charge', -1200, {}, undefined, { cfg: { ...CFG, reserves_regles: [{ regle: 'charge', reserve: 'réserve inventée de la règle' }] } });
  assert.deepEqual(propre.c, ['cause-inconnue']);
  assert.deepEqual(regle('charge', -1200, {}, undefined, { cfg: { ...CFG, reserves_regles: 'illisible' } }).c, ['cause-inconnue'], 'réserve illisible');
});

test('Ligne prouvée ou reliée', () => {
  assert.equal(regle('charge', -1200).y.statut, 'reliee'); assert.equal(regle('charge', -1200).y.causes, undefined);
  assert.equal(regle('perso', -1200).y.causes, undefined);
  assert.equal(dots(F([D({ statut: 'prouvee' })]))[0][0].length, 0);
});

/** tous les chemins de ce lot en un journal */
function monde() {
  const ls = [L(1, -1200), L(2, 1200), L(3, -1200), L(4, -1200), L(5, 1200), L(6, -1200), L(7, -1200), L(8, -1200), L(9, -1200), L(10, -1200), L(11, -1200)];
  const us = [U(ls[0], ['f#1']), C(ls[1], 'perso'), C(ls[2], 'charge', { statut: 'a-prouver', raison: 'recette de nature non lue' }), C(ls[3], 'chargeSansBien'), C(ls[4], 'inter'), C(ls[5], 'interne'), C(ls[6], 'hb'),
    C(ls[7], 'pb'), C(ls[8], 'pinconnu'), C(ls[9], 'charge', { date_achat: '2030-12-01' }, 1), C(ls[9], 'charge', { date_achat: null }, 2)];
  const vs = us.filter((u) => u.statut !== 'a-prouver').map((u) => VR(u, { montant_ocr: u.regle === 'chargeSansBien' }));
  return J([...ls, L(12, -1200)], us, { pieces: [P('f#1', { theme: 'outillage', remarque: 'perceuse' }), P('f#2', { devise: null })], verdicts: parLigne(vs) });
}

// juge des journaux (harnais repris de tests/a-prouver-raisons-2.test.js)
const CALCUL = 'c'.repeat(64), APRES = `${AN + 1}-01-01`, FIN = `${AN}-12-31`; // inventé
const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUBRIQUES = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const H = (c) => c.repeat(64); // inventé
const SRC = (n, c = 'a') => `A|${H(c)}|${n}`; // inventé : forme banque compte|relevé|rang
const ligne = (compte, debit = 0, credit = 0, statut = 'reliee', causes) => ({ compte, aux: null, debit, credit, statut, raison: null, ...(causes ? { causes: causes.map((code) => ({ code, ref: null })) } : {}) });
const ecriture = (source, lignes, date = `${AN}-05-04`) => ({ source, date, origine: 'banque', lignes }); // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
const soldes = (cfg) => Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
function meuble(R = PF) {
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, R.journaux), calcul: CALCUL }), cfg = R.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [ecriture('A|r|0', [ligne('512010', 700), ligne('706000', 0, 700)])]; // inventé
  v.journal.prets = R.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', '471000', ...R.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = soldes(cfg);
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUBRIQUES.map((famille) => ({ famille, etat: 'complete' }));
  const fam = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true, imprime: null }) }));
  return v;
}
function societe() {
  const v = juste('societe', { ...attenduDe('FCI', AN, REGLAGES.journaux) }), cfg = REGLAGES.journaux.entites.FCI;
  v.ecritures = [ecriture('S|r|0', [ligne('512001', 700), ligne('706000', 0, 700)])]; // inventé
  v.balance = { 512001: vide(), 706000: vide(), 471000: vide() }; // inventé
  v.controles.soldes_banque = soldes(cfg);
  v.controles.arretes = { total: 12, controles: 12, egaux: 12, ecarts: [], non_controles: [] }; // inventé
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: AN, calcul: CALCUL }); f.calcul = CALCUL; return f; };
const M = (journal, recherche) => sansLimite(jugerJournal({ entite: 'LMNP', an: AN, jour: APRES, a_jour: true, journal, comparaison: comparaison(), ...(recherche === undefined ? {} : { recherche }) }, PF)); // lot hors-suivis-a-prouver-1 : limite jugée à part
/** une ligne au 471 à prouver (débit m), son autre côté à la banque */
const att = (v, source, causes, m = 9, statut = 'a-prouver') => { v.journal.ecritures.push(ecriture(source, [ligne('512010', 0, m), ligne('471000', m, 0, statut, causes)])); }; // inventé
/** recherche rangée : lignes {id, etat, complet, close, avec} */
const RL = (id, o = {}) => ({ id, ligne: H('e'), etat: 'aucune-piece', complet: true, close: true, avec: 0, ...o }); // inventé
const R = (lignes, o = {}) => ({ v: 1, requetes: 'q1', dossiers: true, pages_blanches: false, lignes, ...o }); // inventé
const du471 = (r) => r.raisons.filter((x) => x.champ === '.journal.ecritures[].lignes[].compte' && x.exige === 'aucune ligne au compte d\'attente');
const sansCauses = (j) => j.ecritures.map((e) => ({ ...e, lignes: e.lignes.map(({ causes, ...y }) => y) }));

test('Journal complet avant et après le lot, jugé avec une recherche finie', () => {
  const j = monde(), jambes = j.ecritures.flatMap((e) => e.lignes).filter((y) => y.statut === 'a-prouver' && !/^512|^467900/.test(y.compte));
  assert.ok(jambes.length >= 10);
  for (const y of jambes) { assert.ok(Array.isArray(y.causes) && y.causes.length, `${y.compte} ${y.raison}`); for (const c of y.causes) assert.equal(PAPIER.includes(c.code), false, `${y.raison} : ${c.code}`); }
  // même journal sans le champ causes : mêmes écritures, montants, comptes, statuts, raisons, balance
  const avant = sansCauses(j); assert.deepEqual(sansCauses(monde()), avant);
  assert.ok(j.ecritures.flatMap((e) => e.lignes).every((y) => y.statut !== 'reliee' && y.statut !== 'prouve' ? true : !('causes' in y)));
  // effet sur le juge : une ligne au compte d'attente dont toutes les causes sont des choix passe en « choix » ; jamais en papier
  const enAtt = jambes.filter((y) => y.compte === ATTENTE);
  assert.ok(enAtt.some((y) => y.causes.every((c) => CODES_ATTENTE.choix.includes(c.code))), 'au moins une ligne d\'attente en choix');
  assert.ok(enAtt.every((y) => !y.causes.some((c) => CODES_ATTENTE.papier.includes(c.code))));
  // jugerJournal, recherche finie (aucune pièce, règle du juge) : avant = sans causes ; après = causes de ce lot
  const jeux = [...new Set(enAtt.map((y) => JSON.stringify(y.causes.map((c) => c.code))))].map((x) => JSON.parse(x));
  const juge = (avec) => { const v = meuble(); jeux.forEach((cs, i) => att(v, SRC(i + 1), avec ? cs : undefined)); return M(v, R(jeux.map((_, i) => RL(SRC(i + 1))))); };
  const a = juge(false), b = juge(true);
  assert.deepEqual([b.en_attente, b.validable, b.pret], [a.en_attente, a.validable, a.pret]);
  assert.deepEqual(a.raisons.filter((x) => !du471(a).includes(x)), b.raisons.filter((x) => !du471(b).includes(x)), 'autres raisons inchangées');
  assert.ok(du471(b).some((x) => x.vu === 'compte d\'attente, choix comptable à faire'), 'code → choix');
  assert.equal(du471(b).some((x) => /papier/.test(x.vu)), false);
});

test('pannes : raison illisible ou non texte : cause-inconnue ou code du chemin, jamais d\'exception ; aucune cause papier', () => {
  assert.deepEqual(regle('charge', 1200, { statut: 'a-prouver', raison: 12 }).c, ['controle-non-fait']);
  const l = L(1, -1200), u = U(l, ['f#1']);
  assert.doesNotThrow(() => J([l], [u], { pieces: [P('f#1', { theme: null, remarque: null })], verdicts: parLigne([VR(u)]) }));
  const y = jambe(J([l], [u], { pieces: [], verdicts: parLigne([VR(u)]) }), l); assert.equal(codes(y).some((c) => PAPIER.includes(c)), false, 'pièce absente');
});
