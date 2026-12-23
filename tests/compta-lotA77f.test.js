// Lot A77f (action 77, 23/12/2026) : compte de charge choisi d'après la pièce reliée à la dépense, jamais « prouvé ».
// Écrit avant le code ; un test au moins par cas de docs/lancements/LOT-A77f.json (branchement sur la base : tests/compta-lotA77d.test.js).
// Pièces, vendeurs, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { erreursComptesPieces } from '../compta/preuves/compte-piece.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031, ATTENTE = '471000';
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
/** une dépense de 12 € et ses pièces : jambe de contrepartie */
const un = (p, o = {}, m = -1200) => { const l = L(1, m), ps = Array.isArray(p) ? p : [p]; return jambe(J([l], [U(l, [...new Set(ps.map((x) => x.cle))])], ps, o), l); };
const choisi = (x, compte, reserve) => { assert.equal(x.compte, compte); assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, /compte choisi sur la pièce/); if (reserve) assert.match(x.raison, reserve); };
const attend = (x, raison) => { assert.equal(x.compte, ATTENTE); assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, raison); assert.doesNotMatch(x.raison, /pas encore lu/); };
const TF = { type: 'avis-impot', theme: 'impots', remarque: 'Taxes foncières pour 2031, somme à prélever' };
const COPRO = { type: 'appel-fonds', theme: 'copro', remarque: 'appel du 1er trimestre' };
const ASSU = { type: 'facture', theme: 'assurance', remarque: 'contrat habitation, avis d\'échéance' };

test('taxe foncière : 635120 ; autre impôt, impôt non nommé, nommé avec un autre ou nié : attente', () => {
  choisi(un(P('f#1', TF)), '635120', /plusieurs lots.*pénalité/); choisi(un(P('f#1', { ...TF, remarque: 'Avis de TAXE FONCIERE' })), '635120');
  for (const r of ['taxe d\'habitation 2031', 'impôt sur le revenu', 'CFE 2031', null, 'taxe foncière et taxe d\'habitation', 'taxe foncière et cotisation foncière des entreprises', 'ce n\'est pas une taxe foncière', 'taxe foncière : non']) attend(un(P('f#1', { ...TF, remarque: r })), /taxe foncière/);
});

test('appel de fonds : 614000 ; assurance du bien loué : 616120, trois types ; période non lue dite', () => {
  choisi(un(P('f#1', COPRO)), '614000', /fonds de travaux.*gros travaux.*période non lue/);
  for (const type of ['facture', 'appel-fonds', 'assurance']) choisi(un(P('f#1', { ...ASSU, type })), '616120', /bien couvert.*période non lue/);
});

test('assurance emprunteur, automobile, santé : attente ; mots entiers seulement', () => {
  for (const o of [{ remarque: 'assurance de prêt' }, { remarque: 'contrat emprunteur' }, { remarque: 'assurance AUTO' }, { vendeur: 'Mutuelle Zorglub' }, { remarque: 'santé' }, { remarque: 'véhicule' }, { remarque: 'garantie décès invalidité' }, { remarque: 'crédit immobilier' }, { remarque: 'assurance des prêts' }, { remarque: 'moto' }]) attend(un(P('f#1', { ...ASSU, ...o })), /autre assurance/);
  choisi(un(P('f#1', { ...ASSU, remarque: 'reconduction automatique' })), '616120');
  // règle de classement d'une assurance de prêt : attente, même si la pièce ne le dit pas ; ces règles existent
  const regle = CFG0.comptes_pieces.regles_en_attente[0], l = L(1, -1200); attend(jambe(J([l], [U(l, ['f#1'], { regle })], [P('f#1', ASSU)]), l), /assurance de prêt/);
  const connues = new Set(req('../config/classement.json').regles.map((r) => r.id)); for (const r of CFG0.comptes_pieces.regles_en_attente) assert.ok(connues.has(r), r);
  for (const r of req('../config/classement.json').regles) if (/assur/.test(r.id) && /pret/.test(r.id) && r.categorie.type === 'piece') assert.ok(CFG0.comptes_pieces.regles_en_attente.includes(r.id), r.id);
});

test('fourniture consommable de 500 € au plus : 606300 ; au-dessus, jugé sur la pièce : attente', () => {
  choisi(un(P('f#1')), '606300', /consommable à confirmer/); choisi(un(P('f#1', { type: 'ticket' })), '606300');
  choisi(un(P('f#1', { montant: 50000 }), {}, -50000), '606300'); attend(un(P('f#1', { montant: 50001 }), {}, -50001), /plafond/);
  attend(un([P('f#1', { montant: 30000 }), P('f#2', { montant: 30000 })], {}, -60000), /plafond/);
  attend(un(P('f#1', { montant: 60000 }), {}, -30000), /plafond|différente/);
});

test('« ménage » qui est une prestation ou un appareil : attente ; petit outillage non reconnu : attente', () => {
  for (const o of [{ remarque: 'prestation de ménage' }, { remarque: '3 heures' }, { vendeur: 'Zorglub Services' }, { remarque: 'société de nettoyage' }, { remarque: 'aspirateur' }, { remarque: 'machine à laver' }, { remarque: 'appareil' }, { remarque: 'femme de ménage' }, { remarque: 'nettoyage fin de séjour' }, { remarque: 'forfait' }, { remarque: 'micro-ondes' }, { remarque: 'lave-linge' }]) attend(un(P('f#1', o)), /prestation ou appareil/);
  attend(un(P('f#1', { theme: 'outillage', remarque: 'perceuse du loueur' })), /hors liste/);
});

test('mobilier et équipement du logement, même à petit prix : attente, raison propre', () => {
  for (const theme of ['equipement', 'mobilier', 'Équipement']) attend(un(P('f#1', { theme })), /meuble ou équipement loué/);
});

test('nature hors liste, absente ou approchante ; accents et majuscules sans effet', () => {
  for (const theme of ['autre', 'frais-divers', 'travaux', null, 'menage divers', 'copropriete']) attend(un(P('f#1', { theme })), /nature.*hors liste/);
  choisi(un(P('f#1', { theme: 'Ménage' })), '606300');
});

test('type qui ne prouve pas une dépense, ou couple hors liste : attente', () => {
  for (const type of ['devis', 'contrat', 'attestation', 'tableau-pret', 'avoir', 'autre', 'appel-fonds', undefined]) attend(un(P('f#1', { type })), /type.*hors liste/);
  attend(un(P('f#1', { ...COPRO, type: 'facture' })), /type.*hors liste/); attend(un(P('f#1', { ...TF, type: 'facture' })), /type.*hors liste/);
});

test('bien absent, inconnu, commun ou différent du dossier : attente ; noms du même bien admis', () => {
  attend(un(P('f#1', { bien: null })), /bien non noté/);
  for (const o of [{ bien: 'zz' }, { bien: 'commun', bien_du_dossier: 'commun' }]) attend(un(P('f#1', o)), /bien inconnu/);
  attend(un(P('f#1', { bien: 'b2' })), /différent du dossier/); choisi(un(P('f#1', { bien: 'Bien Un', bien_du_dossier: null })), '606300');
  attend(un(P('f#1'), { biensConnus: null }), /biens non fournie/);
});

test('remarque de lecture douteuse : attente', () => {
  for (const r of ['adressée ailleurs : à vérifier', 'montant A CONFIRMER', 'date illisible', 'adressée à un tiers, pas au bien']) attend(un(P('f#1', { remarque: r })), /à vérifier/);
});

test('pièce d\'un autre exercice ou sans date : attente ; période débordante : réserve ; période hors exercice : attente', () => {
  for (const date of ['2030-12-20', '2032-01-02', null, '2031-02-31']) attend(un(P('f#1', { date })), /autre exercice/);
  choisi(un(P('f#1', { ...ASSU, periode_du: '2031-03-01', periode_au: '2032-02-28' })), '616120', /période à répartir/);
  const plein = un(P('f#1', { ...ASSU, periode_du: '2031-01-01', periode_au: '2031-12-31' })); choisi(plein, '616120'); assert.doesNotMatch(plein.raison, /période (non lue|à répartir)/);
  for (const [periode_du, periode_au] of [['2030-10-01', '2030-12-31'], [null, '2030-12-31'], ['2032-01-01', null]]) attend(un(P('f#1', { ...COPRO, periode_du, periode_au })), /période.*hors de l'exercice/);
  attend(un(P('f#1', { ...COPRO, periode_du: '2031-06-30', periode_au: '2031-01-01' })), /période.*illisible/);
  choisi(un(P('f#1', { ...COPRO, periode_du: '2031-01-01', periode_au: null })), '614000', /période non lue/);
});

test('plusieurs pièces : même compte = ce compte et toutes les réserves ; sinon la ligne entière en attente', () => {
  const a = P('f#1', { montant: 500 }), b = P('f#2', { montant: 700, bien: 'b2', bien_du_dossier: 'b2' }), x = un([a, b]); choisi(x, '606300', /part privée/); assert.equal(x.debit, 1200);
  attend(un([a, P('f#2', { ...ASSU, montant: 700 })]), /comptes différents/); attend(un([a, P('f#2', { montant: 700, theme: 'autre' })]), /hors liste/);
});

test('somme différente, montant absent, à zéro ou non vérifié, autre devise : attente ; devise non lue : dite', () => {
  attend(un(P('f#1', { montant: 1199 })), /différente/); attend(un(P('f#1', { ...ASSU, montant: 4800 })), /différente/);
  for (const o of [{ montant: null }, { montant: -1200 }, { montant: 12.5 }, { montant_verifie: false }]) attend(un(P('f#1', o)), /montant de la pièce/); // inventé
  attend(un(P('f#1', { devise: 'USD' })), /devise/); choisi(un(P('f#1', { devise: null })), '606300', /devise non lue/);
});

test('remboursement possible de 0 à 90 jours, tout compte de banque : tous les achats de ce montant en attente', () => {
  const a = L(1, -1200), a2 = L(2, -1200, { date: '2031-03-12' }), ps = [P('f#1'), P('f#2')];
  const voir = (credit, o) => { const us = [U(a, ['f#1']), U(a2, ['f#2']), U(credit, null, { statut: 'piece-attendue', ...o })]; const j = J([a, a2, credit], us, ps); return [jambe(j, a), jambe(j, a2)]; };
  for (const c of [L(9, 1200, { date: '2031-04-01' }), L(9, 1200, { compte: 'B', date: '2031-06-08' })]) voir(c).forEach((x) => attend(x, /remboursement possible/));
  attend(voir(L(9, 1200, { date: '2031-04-01' }), { statut: 'a-prouver' })[0], /remboursement possible/);
  // le jour 91 pour le premier achat, encore le jour 89 pour le deuxième
  const [un91, deux89] = voir(L(9, 1200, { date: '2031-06-09' })); choisi(un91, '606300'); attend(deux89, /remboursement possible/);
  for (const [c, o] of [[L(9, 1200, { date: '2031-03-01' }), {}], [L(9, 1201, { date: '2031-04-01' }), {}], [L(9, 1200, { date: '2031-04-01' }), { statut: 'classee', regle: 'loyer', type: 'lmnp', pcg: '706300' }], [L(9, 1200, { date: '2031-04-01' }), { statut: 'classee', regle: 'interne', type: 'interne' }]]) voir(c, o).forEach((x) => choisi(x, '606300'));
  // crédit classé en vie privée ou sur une charge : possible ; annulation déjà appariée : non
  for (const o of [{ statut: 'classee', regle: 'perso', type: 'perso' }, { statut: 'classee', regle: 'charge', type: 'lmnp', pcg: '614000' }]) attend(voir(L(9, 1200, { date: '2031-04-01' }), o)[0], /remboursement possible/);
  voir(L(9, 1200, { date: '2031-04-01' }), { statut: 'annulee' }).forEach((x) => choisi(x, '606300'));
  // crédit dans un prélèvement de carte à zéro ; sa date est celle de l'achat (jour 88), pas celle du prélèvement (jour 97)
  const z = L(8, 0, { date: '2031-06-15' }), part = (n, montant, date_achat) => ({ ...U({ ...z, montant }, null, { statut: 'piece-attendue', date_achat }, n) });
  attend(jambe(J([a, z], [U(a, ['f#1']), part(1, 1200, '2031-06-06'), part(2, -1200, '2031-06-06')], ps), a), /remboursement possible/);
  // crédit sans classement : possible aussi
  const c = L(9, 1200, { date: '2031-04-01' }); attend(jambe(J([a, c], [U(a, ['f#1'])], ps), a), /remboursement possible/);
});

test('achat à moins de 90 jours du 31/12 : réserve sur l\'exercice suivant', () => {
  const f = (date) => { const l = L(1, -1200, { date }); return jambe(J([l], [U(l, ['f#1'])], [P('f#1', { date })]), l); };
  choisi(f('2031-12-10'), '606300', /remboursement après le 31\/12 non vérifié/); choisi(f('2031-10-03'), '606300', /remboursement après/); assert.doesNotMatch(f('2031-10-02').raison, /remboursement/);
});

test('avoir relié au crédit : attente, jamais une charge négative', () => {
  const l = L(1, 1200), x = jambe(J([l], [U(l, ['f#1'])], [P('f#1', { type: 'avoir', montant: -1200 })]), l); attend(x, /avoir ou remboursement/); assert.equal(x.credit, 1200);
});

test('part privée, biens à quote-part non fournis, dette ouverte, à-nouveaux absents : réserves cumulées, montant entier', () => {
  const x = un(P('f#1', { bien: 'b2', bien_du_dossier: 'b2' }), { ouvertures: null }); choisi(x, '606300', /à-nouveaux non fournis.*part privée à retirer/); assert.equal(x.debit, 1200);
  choisi(un(P('f#1'), { biensQuotePart: null }), '606300', /quote-part non fournis/);
  choisi(un(P('f#1'), { ouvertures: [...AN_VIDE, { compte: '401000', debit: 0, credit: 300 }, { compte: '108000', debit: 300, credit: 0 }] }), '606300', /dette ou créance/);
});

test('achat de carte : compte choisi à la date d\'achat ; exercice précédent inchangé ; délai compté depuis l\'achat', () => {
  const l = L(1, -3000), parts = [U({ ...l, montant: -1200 }, ['f#1'], { date_achat: '2031-03-02' }, 1), U({ ...l, montant: -1800 }, ['f#2'], { date_achat: '2030-12-30' }, 2)], ps = [P('f#1'), P('f#2', { montant: 1800 })];
  const j = J([l], parts, ps), e = (n) => j.ecritures.find((x) => x.source === `${cle(l)}#${n}`), c = (n) => e(n).lignes.find((x) => x.compte !== CFG.carte);
  choisi(c(1), '606300'); assert.equal(e(1).date, '2031-03-02'); assert.equal(c(2).compte, '108000'); assert.match(c(2).raison, /exercice précédent/);
  const r = L(9, 1200, { date: '2031-06-05' }), k = J([l, r], [...parts, U(r, null, { statut: 'piece-attendue' })], ps); choisi(k.ecritures.find((x) => x.source === `${cle(l)}#1`).lignes.find((x) => x.compte !== CFG.carte), '606300');
});

test('verdict absent, en double, autre, sur OCR ou aux pièces différentes : attente', () => {
  const l = L(1, -1200), u = U(l, ['f#1']), v = { ligne: u.id, verdict: 'reliee', montant_ocr: false, pieces: ['f#1'] };
  for (const vs of [[], [v, v], [{ ...v, verdict: 'annule' }], [{ ...v, montant_ocr: true }], [{ ...v, montant_ocr: undefined }], [{ ...v, pieces: ['f#2'] }], [{ ...v, pieces: ['f#1', 'f#2'] }], [{ ...v, pieces: null }]]) attend(jambe(J([l], [u], [P('f#1'), P('f#2')], { verdicts: { ok: true, sha: 'x', parLigne: new Map([[u.id, vs]]) } }), l), /verdict/);
  attend(jambe(J([l], [u], [P('f#1')], { verdicts: { ok: false, raison: 'périmés', sha: null } }), l), /verdict/);
  const o = U(l, ['f#1'], { statut: 'piece-attendue', raison: 'montant vérifié sur OCR seulement' }); attend(jambe(J([l], [o], [P('f#1')]), l), /OCR/);
});

test('pièce introuvable, d\'une autre société, en double ou mal formée, liste absente : attente, jamais une exception', () => {
  attend(un(P('f#1'), { pieces: [] }), /introuvable/); attend(un(P('f#1', { domaine: 'fci' })), /autre entité/); attend(un([P('f#1'), P('f#1')]), /en double/); attend(un([P('f#1'), P('f#1', { domaine: 'fci' })]), /en double/);
  attend(un(P('f#1'), { pieces: [null, 3, { cle: 'f#1' }] }), /./); for (const pieces of [undefined, null, {}]) attend(un(P('f#1'), { pieces }), /pièces non fournies/);
  const l = L(1, -1200); for (const ps of [null, [], ['f#1', 'f#1']]) attend(jambe(J([l], [U(l, ps)], [P('f#1')]), l), /pièce/);
});

test('total du journal : seule la contrepartie change ; comptage par compte et par raison, rien ne disparaît', () => {
  const ls = [L(1, -1200), L(2, -900), L(3, -700)], us = [U(ls[0], ['f#1']), U(ls[1], ['f#2']), U(ls[2], ['f#3'])], ps = [P('f#1'), P('f#2', { ...COPRO, montant: 900 }), P('f#3', { montant: 700, theme: 'autre' })];
  const avec = J(ls, us, ps), sans = J(ls, us, []);
  assert.equal(avec.ecritures.length, sans.ecritures.length); assert.equal(avec.controles.equilibre, true); assert.equal(avec.controles.a_prouver.length, sans.controles.a_prouver.length);
  assert.deepEqual(['512910', '512920'].map((c) => avec.balance[c]?.solde), ['512910', '512920'].map((c) => sans.balance[c]?.solde)); assert.ok(!avec.ecritures.some((e) => e.lignes.some((x) => x.statut === 'reliee')));
  const n = avec.compteurs.pieces_reliees; assert.equal(n.total, 3); assert.deepEqual(n.comptes, { 606300: 1, 614000: 1 }); assert.equal(Object.values(n.attente).reduce((s, x) => s + x, 0), 1);
});

test('configuration : absente ou fausse = journal en erreur, jamais un compte par défaut', () => {
  const B = CFG0.comptes_pieces, c0 = B.couples[0]; assert.deepEqual(erreursComptesPieces(B), []);
  for (const x of [undefined, null, {}, { ...B, plafond_consommable: 12.5 }, { ...B, delai_remboursement_jours: 0 }, { ...B, couples: [] }, { ...B, couples: [{ ...c0, compte: '471000' }] }, { ...B, couples: [{ ...c0, compte: '6351' }] }, { ...B, couples: [c0, c0] }, { ...B, couples: [{ ...c0, types: [] }] }, { ...B, couples: [{ ...c0, reserve: '' }] }, { ...B, doutes: null }, { ...B, regles_en_attente: null }]) { // inventé
    assert.ok(erreursComptesPieces(x).length, JSON.stringify(x)); const l = L(1, -1200); assert.match(J([l], [U(l, ['f#1'])], [P('f#1')], { cfg: { ...CFG, comptes_pieces: x } }).erreur, /comptes_pieces/);
  }
});

test('comparaison au FEC du cabinet : la ligne quitte 471 ; somme des écarts à 0, aucun compte prouvé en plus', () => {
  const l = L(1, -1200), us = [U(l, ['f#1'])], F = (compte, montant) => ({ cle: `HA1-${compte}`, journal: 'HA', ecriture: '1', date: l.date, compte, libelle: 'ZORGLUB', debit: Math.max(montant, 0), credit: Math.max(-montant, 0) });
  const voir = (ps) => comparerFec({ an: AN, cfg: CFG, journal: J([l], us, ps), fec: [F('606300', 1200), F('108000', -1200)], causes: null, biensQuotePart: [] }), avec = voir([P('f#1')]), sans = voir([]);
  assert.equal(avec.erreur, undefined); const compte = (c, n) => c.comptes.find((x) => x.compte === n), somme = (c) => c.comptes.reduce((s, x) => s + x.ecart.solde, 0);
  assert.equal(somme(avec), 0); assert.equal(somme(sans), 0); assert.ok(compte(sans, ATTENTE)); assert.ok(!compte(avec, ATTENTE)); assert.ok(avec.compteurs.prouves <= sans.compteurs.prouves); assert.equal(compte(avec, '606300').prouve, false);
});

test('A77g : facture de conciergerie payée et reliée dans l\'exercice : 622620, à prouver ; caution, travaux : attente', () => {
  choisi(un(P('f#1', { theme: 'conciergerie', remarque: 'conciergerie + ménage' })), '622620', /ménage, fournitures/); attend(un(P('f#1', { theme: 'conciergerie', remarque: 'caution' })), /conciergerie avec/);
  const l = L(1, -1200), g = { ...CFGC, regles: [...CFGC.regles, { id: 'gerant', categorie: { type: 'intermediaire', source: 'g' } }] }, u = U(l, ['f#1'], { statut: 'classee', regle: 'gerant', type: 'intermediaire' });
  assert.equal(jambe(J([l], [u], [P('f#1', { theme: 'conciergerie' })], { cfgClassement: g, cfg: { ...CFG, intermediaires: { g: '467010' } } }), l).compte, '467010');
});
