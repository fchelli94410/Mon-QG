// Lot energie-eau-1 (24/12/2026, règle lmnp-energie-eau-sur-piece) : facture d'électricité, de gaz ou d'eau du bien loué → 606100, à prouver.
// Cas de docs/lancements/LOT-energie-eau-1.json. Fournisseurs, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { comptePiece, compteDette, contextePieces, erreursComptesPieces } from '../compta/preuves/compte-piece.js';
import { causeDe } from '../compta/preuves/causes.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';

const CFG = createRequire(import.meta.url)('../config/journal-entites.json').lmnp.comptes_pieces, AN = 2031, ENERGIE_EAU = ['energie', 'eau'];
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', type: 'bien' }];
const P = (o = {}) => ({ cle: 'f#1', domaine: 'lmnp', type: 'facture', theme: 'energie', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Zorglub Watts', remarque: 'électricité, prélevé le 10/03/2031', date: '2031-02-23', montant: 4960, devise: 'EUR', montant_verifie: true, montant_ocr: false, ...o });
const X = (ps, o = {}) => contextePieces({ an: AN, cfg: CFG, pieces: ps, biensConnus: BIENS, quotes: new Set(['biendeux', 'b2']), credits: [], ...o });
const un = (p, montant = -4960, o = {}, u = {}) => {
  const ps = Array.isArray(p) ? p : [p], cles = [...new Set(ps.map((x) => x.cle))];
  return comptePiece({ montant, pieces: cles, regle: 'zorglub', ...u }, [{ verdict: 'reliee', montant_ocr: false, pieces: cles }], '2031-03-10', X(ps, o));
};
const choisi = (r, reserve = /autre année, solde antérieur et options/) => { assert.equal(r.raison, undefined, r.raison); assert.equal(r.compte, '606100'); assert.match(r.reserves.join(' ; '), reserve); assert.ok(r.reserves.length); return r; };
const attend = (r, raison) => { assert.equal(r.compte, undefined); assert.match(r.raison, raison); };

test('facture d\'électricité, de gaz ou d\'eau reliée à son paiement : 606100, avec ses réserves', () => {
  assert.deepEqual(erreursComptesPieces(CFG), []);
  for (const theme of ENERGIE_EAU) for (const remarque of ['électricité, prélevé le 10/03/2031', null, 'gaz naturel', 'pages 5-6 bilan annuel (pas une facture)', 'facture intermédiaire, à payer avant le 24/03/2031']) choisi(un(P({ theme, remarque })), /période non lue/);
  choisi(un(P({ bien: 'b2', bien_du_dossier: 'b2' })), /part privée à retirer/);
  choisi(un(P({ periode_du: '2030-12-20', periode_au: '2031-02-20' })), /période à répartir/); choisi(un(P({ date: '2031-01-05' })), /période non lue/);
  // la mention du compteur relevé ou de la date d'échéance n'écarte pas une facture
  for (const remarque of ['relevé du compteur le 20/02', 'date d\'échéance 10/03/2031']) choisi(un(P({ remarque })));
});

test('échéance, impayé, matériel, travaux, combustible, entretien, dépôt de garantie : attente', () => {
  const r = /échéance, impayé, matériel, travaux, combustible ou entretien possible/;
  for (const theme of ENERGIE_EAU) for (const remarque of ['échéancier 2031', 'échéance du calendrier de prélèvements', 'mensualité 3 sur 10', 'acompte', 'solde antérieur 12', 'impayé de janvier', 'relance', 'raccordement', 'branchement neuf', 'travaux', 'pose de compteur', 'matériel', 'contrat d\'entretien', 'intervention du plombier', 'dépôt de garantie', 'caution', 'remboursement', 'chaudière', 'cumulus', 'bouteille']) attend(un(P({ theme, remarque })), r);
  for (const remarque of ['pompe à chaleur', 'poêle', 'kit photovoltaïque', 'panneaux', 'radiateur', 'borne de recharge', 'carburant', 'fioul', 'granulés', 'bois de chauffage', 'ramonage']) attend(un(P({ remarque })), r);
  for (const remarque of ['recherche de fuite', 'vidange de fosse', 'adoucisseur']) attend(un(P({ theme: 'eau', remarque })), r);
  attend(un(P({ vendeur: 'Zorglub Plomberie' })), r);
  // trous montrés à la relecture : pluriels, synonymes, combustibles stockables, calendrier noté « facture », solde écrit autrement
  for (const theme of ENERGIE_EAU) for (const remarque of ['échéance 3/10', 'échéance 10 sur 12', 'échéances', 'plan de prélèvements', 'montant mensuel prévisionnel', 'contrat mensualisé', 'solde précédent', 'report de solde', 'arriéré', 'raccord', 'branchements', 'chaudières', 'ballons d\'eau chaude', 'chauffe-eau']) attend(un(P({ theme, remarque })), r);
  for (const remarque of ['gaz propane', 'gaz butane', 'GPL', 'bûches', 'poêles', 'onduleurs', 'convecteur']) attend(un(P({ remarque })), r);
});

test('type autre que facture : échéance « autre », appel de fonds, avoir, ticket : attente', () => {
  for (const theme of ENERGIE_EAU) for (const type of ['autre', 'appel-fonds', 'avoir', 'ticket', 'contrat', null]) attend(un(P({ theme, type })), /type de pièce hors liste/);
});

test('montant différent, non vérifié, crédit, remboursement : attente ; plusieurs factures à la somme juste : 606100', () => {
  attend(un(P(), -2175), /somme des pièces différente/); attend(un(P(), 4960), /jamais une charge négative/);
  attend(un(P({ montant_verifie: false, montant_ocr: true })), /non vérifié/); attend(un(P(), -4960, { credits: [{ date: '2031-03-20', montant: 4960 }] }), /remboursement possible/);
  choisi(un([P(), P({ cle: 'f#2' })], -9920)); choisi(un([P(), P({ cle: 'f#2', theme: 'eau', remarque: null })], -9920));
  attend(un([P(), P({ cle: 'f#2', theme: 'menage', remarque: 'lessive' })], -9920), /comptes différents/);
  // duplicata : les deux copies pour un seul prélèvement
  attend(un([P(), P({ cle: 'f#2' })]), /somme des pièces différente/); attend(un([P(), P()]), /en double/);
});

test('autre exercice, autre entité, bien absent, inconnu ou différent du dossier, nature illisible : attente', () => {
  for (const o of [{ date: '2030-12-23' }, { date: '2032-01-23' }, { date: null }]) attend(un(P(o)), /autre exercice/);
  attend(un(P({ periode_du: '2030-10-20', periode_au: '2030-12-20' })), /hors de l'exercice/); attend(un(P({ domaine: 'societe' })), /autre entité/);
  attend(un(P({ bien: null })), /bien non noté/); attend(un(P({ bien: 'zz' })), /bien inconnu/); attend(un(P({ bien_du_dossier: 'b2' })), /différent du dossier/);
  attend(un(P(), -4960, { biensConnus: null }), /liste des biens/); attend(un(P(), -4960, { pieces: null }), /non fournies/);
  for (const theme of [null, '', 'internet', 'telephone', 'chauffage']) attend(un(P({ theme })), /hors liste/);
  choisi(un(P({ theme: 'Énergie' })));
});

test('facture de décembre payée après la clôture : dette au 606100, mêmes refus', () => {
  const r = compteDette('f#1', 4960, X([P({ date: '2031-12-23' })])); assert.equal(r.compte, '606100'); assert.match(/** @type {any} */ (r).reserves.join(' ; '), /après la clôture non vérifié/);
  attend(compteDette('f#1', 4960, X([P({ date: '2031-12-23', remarque: 'mensualité' })])), /échéance, impayé/); attend(compteDette('f#1', 100, X([P({ date: '2031-12-23' })])), /différent/);
});

test('règle de classement à compte fixe : elle passe avant la pièce, une seule charge ; sans elle, le compte vient de la pièce', () => {
  const entite = createRequire(import.meta.url)('../config/journal-entites.json').lmnp, cfg = { ...entite, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} };
  const banque = [{ compte: 'A', releve: 'r1', rang: 1, date: '2031-03-10', montant: -4960, libelle: 'ZORGLUB' }], id = 'A|r1|1#0', p = P(), regles = [{ id: 'fixe', sens: 'debit', categorie: { type: 'lmnp', compte: '606100' } }, { id: 'piece', sens: 'debit', categorie: { type: 'piece' } }];
  const joue = (o) => journalLmnp({ an: AN, banque, classement: [{ id, compte: 'A', date: '2031-03-10', date_achat: null, montant: -4960, pcg: null, bien: null, raison: null, journal_ok: true, pieces: [], ...o }], cfgClassement: { prets: [], quotesParts: {}, regles }, cfg, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: [p], verdicts: { ok: true, sha: 'x', parLigne: new Map([[id, [{ ligne: id, verdict: 'reliee', montant_ocr: false, pieces: [p.cle], biens: [] }]]]) } });
  for (const [o, dit] of /** @type {[any, boolean][]} */ ([[{ regle: 'fixe', type: 'lmnp', pcg: '606100', statut: 'classee' }, false], [{ regle: 'piece', type: 'piece', statut: 'piece-reliee', pieces: [p.cle] }, true]])) {
    const j = joue(o); assert.equal(j.erreur, undefined); const charges = j.ecritures.flatMap((/** @type {any} */ e) => e.lignes).filter((/** @type {any} */ l) => l.compte === '606100');
    assert.equal(charges.length, 1, JSON.stringify(j.ecritures)); assert.equal(charges[0].debit, 4960); assert.equal(/compte choisi sur la pièce/.test(charges[0].raison || ''), dit);
  }
});

test('raisons et réserves : chacune a son code de cause ; aucun nom de fournisseur ni de bien dans la liste ; autres natures inchangées', () => {
  const siens = CFG.couples.filter((c) => ENERGIE_EAU.includes(c.nature)); assert.equal(siens.length, 2);
  for (const c of siens) { assert.notEqual(causeDe(c.reserve), 'cause-inconnue'); assert.notEqual(causeDe(c.raison_exclus), 'cause-inconnue'); assert.equal(c.compte, '606100'); assert.deepEqual(c.types, ['facture']); assert.equal(c.periode, true); }
  assert.deepEqual(CFG.couples.map((c) => [c.nature, c.compte]), [['conciergerie', '622620'], ['impots', '635120'], ['copro', '614000'], ['assurance', '616120'], ['energie', '606100'], ['eau', '606100'], ['menage', '606300']]);
});
