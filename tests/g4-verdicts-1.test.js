// Lot g4-verdicts-1 (étape 77, g4, 27/12/2026) : causes des lignes « pièce attendue » du journal LMNP.
// Un test au moins par ligne de la table, par cas et par panne de docs/lancements/LOT-g4-verdicts-1.json. Règles, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { codePieceAttendue } from '../compta/preuves/causes-pieces.js';
import { AUCUNE_PIECE, DOMAINES, LIGNE_ILLISIBLE, jugerLignes } from '../compta/preuves/verdicts.js';
import { bloque } from '../compta/preuves/causes.js';
import { CONFIG_PAYPAL_LIEN } from '../compta/preuves/paypal-lien.js';
import { VERSION_PAYPAL_BANQUE } from '../compta/faits/paypal-banque.js';
const req = createRequire(import.meta.url), JE = req('../config/journal-entites.json');

const CFGC = {
  prets: [], quotesParts: {},
  regles: [
    { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } },
    { id: 'piece', categorie: { type: 'piece' } }
  ]
};
const CFG = { comptes: { A: '512010' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, contreparties: {}, attente: '471000', virement_interne: '580000',
  ouverture: { code: 'AN', lib: 'À-nouveaux' }, exploitant: '108000', carte: '467900', passage: { code: 'PS', lib: 'Passage' }, journal_carte: { code: 'CB', lib: 'Carte' }, intermediaires: {}, delai_virement_jours: 5,
  comptes_pieces: JE.lmnp.comptes_pieces, journal_prets: { code: 'EP', lib: 'Prêts' }, interets: '661900', assurance_pret: '616900' };
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const id = (l, part = 0) => `${l.compte}|${l.releve}|${l.rang}#${part}`;
const src = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const RIEN = `${AUCUNE_PIECE} (fenêtre inventée)`;
/** unité « pièce attendue » telle que trancherPieces la laisse : verdict et pièces du verdict */
const P = (l, v, o = {}, part = 0) => ({ id: id(l, part), compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null,
  statut: 'piece-attendue', raison: `pièce attendue : à prouver selon le juge des pièces (${v ? v.raison : 'x'})`, verdict: v ? v.verdict : null, pieces: v ? v.pieces : null, journal_ok: true, ...o });
const VD = (l, o = {}, part = 0) => ({ ligne: id(l, part), verdict: 'a-prouver', raison: RIEN, pieces: [], ...o });
const V = (...vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
const J = (banque, classement, o = {}) => journalLmnp({ an: 2031, banque, classement, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: [], biensConnus: BIENS, ...o });
const ecr = (j, source) => { const e = j.ecritures.filter((x) => x.source === source); assert.equal(e.length, 1, source); return e[0]; };
/** causes de la contrepartie d'une ligne entière dont le verdict est v (o : options de l'unité, du jeu) */
const causes = (montant, vo, uo = {}, jo = {}) => {
  const l = L(1, montant), v = VD(l, vo), j = J([l], [P(l, v, uo)], { verdicts: V(v), ...jo });
  return ecr(j, src(l)).lignes[1].causes;
};

test('constantes du juge : mêmes textes qu\'avant le lot, écrites par le juge lui-même', () => {
  assert.equal(AUCUNE_PIECE, 'aucune pièce rangée au montant');
  assert.equal(LIGNE_ILLISIBLE, 'montant ou date de la ligne illisible');
  assert.equal(DOMAINES, 'pièces de domaines différents reliées à la ligne');
  const r = jugerLignes([{ id: 'x1', compte: 'A', date: '2031-03-10', montant: -1200, type: 'piece', libelle: 'ZORGLUB' }, { id: 'x2', compte: 'A', date: 'pas une date', montant: -5, type: 'piece' }], [], []);
  const par = new Map(r.verdicts.map((v) => [v.ligne, v]));
  assert.ok(par.get('x1').raison.startsWith(`${AUCUNE_PIECE} (`)); assert.deepEqual(par.get('x1').pieces, []);
  assert.equal(par.get('x2').raison, LIGNE_ILLISIBLE);
});

test('garde : nombre de chemins « a-prouver » du juge et du contrat figé (paiement-non-trouve et cause-inconnue choisis par élimination)', () => {
  const sans = (f) => readFileSync(new URL(`../compta/preuves/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.equal(sans('verdicts.js').match(/verdict: 'a-prouver'/g).length, 4, 'nouveau chemin a-prouver dans verdicts.js : revoir compta/preuves/causes-pieces.js');
  assert.equal(sans('contrat-loyer.js').match(/return non\(/g).length, 10, 'nouveau refus du contrat : revoir compta/preuves/causes-pieces.js');
  assert.equal(sans('contrat-loyer.js').match(/verdict: 'a-prouver'/g).length, 1);
});

test('cas 1 et 2 : débit et crédit sans aucune pièce au montant : nature-non-lue, ref = source de l\'écriture de banque', () => {
  const l = L(1, -1200), v = VD(l), j = J([l], [P(l, v)], { verdicts: V(v) });
  assert.deepEqual(ecr(j, src(l)).lignes[1].causes, [{ code: 'nature-non-lue', ref: src(l) }]);
  assert.equal(Object.hasOwn(ecr(j, src(l)).lignes[0], 'causes'), false);
  assert.deepEqual(causes(800), [{ code: 'nature-non-lue', ref: src(L(1, 800)) }]);
  assert.equal(bloque(ecr(j, src(l)).lignes[1].causes), true);
});

test('cas 3, 4 et 5 : parts de carte : code du verdict ; date d\'achat absente : puis periode-a-prouver ; exercice précédent : periode-a-prouver (lot causes-rangees-2)', () => {
  const a = L(1, -500), p1 = { montant: -300, date_achat: '2031-02-20' }, p2 = { montant: -150, date_achat: null }, p3 = { montant: -50, date_achat: '2030-12-30' };
  const v1 = VD(a, {}, 1), v2 = VD(a, {}, 2), v3 = VD(a, {}, 3);
  const j = J([a], [P(a, v1, p1, 1), P(a, v2, p2, 2), P(a, v3, p3, 3)], { verdicts: V(v1, v2, v3) });
  assert.deepEqual(ecr(j, id(a, 1)).lignes[1].causes, [{ code: 'nature-non-lue', ref: id(a, 1) }]);
  assert.deepEqual(ecr(j, id(a, 2)).lignes[1].causes, [{ code: 'nature-non-lue', ref: id(a, 2) }, { code: 'periode-a-prouver', ref: id(a, 2) }]);
  assert.ok(ecr(j, id(a, 2)).lignes[1].raison.startsWith('date d\'achat absente'));
  assert.deepEqual(ecr(j, id(a, 3)).lignes[1].causes, [{ code: 'periode-a-prouver', ref: id(a, 3) }], 'lot causes-rangees-2 : achat de l\'exercice précédent');
  assert.equal(ecr(j, id(a, 3)).lignes[1].compte, '108000');
  assert.equal(ecr(j, id(a, 1)).lignes[0].causes, undefined);
  assert.equal(ecr(j, src(a)).lignes[1].causes, undefined, 'prélèvement de la carte prouvé : aucune cause');
});

test('cas 6 : parts d\'un prélèvement de carte à zéro : même règle', () => {
  const a = L(1, 0), v1 = VD(a, {}, 1), v2 = VD(a, { raison: 'achat remboursé (inventé)', verdict: 'annule' }, 2);
  const j = J([a], [P(a, v1, { montant: -40, date_achat: '2031-03-01' }, 1), P(a, v2, { montant: 40, date_achat: '2031-03-02' }, 2)], { verdicts: V(v1, v2) });
  assert.deepEqual(ecr(j, id(a, 1)).lignes[1].causes, [{ code: 'nature-non-lue', ref: id(a, 1) }]);
  assert.deepEqual(ecr(j, id(a, 2)).lignes[1].causes, [{ code: 'remboursement-possible', ref: id(a, 2) }]);
});

test('cas 7 : ligne en double au classement, gardée une fois : une seule écriture, même cause', () => {
  const l = L(1, -1200), v = VD(l), j = J([l, { ...l }], [P(l, v)], { verdicts: V(v) });
  assert.deepEqual(ecr(j, src(l)).lignes[1].causes, [{ code: 'nature-non-lue', ref: src(l) }]);
});

test('cas 8 à 12 : verdicts « a-prouver » avec pièce, domaines, illisible, contrat, texte vide avec pièces', () => {
  assert.deepEqual(causes(-1200, { raison: 'pièce Zorg du 2031-03-01 non reliée : inventé', pieces: ['k1'] }).map((c) => c.code), ['paiement-non-trouve']);
  assert.deepEqual(causes(-1200, { raison: `${DOMAINES} (lmnp, perso)`, pieces: ['k1', 'k2'] }).map((c) => c.code), ['autre-regime']);
  assert.deepEqual(causes(-1200, { raison: LIGNE_ILLISIBLE }).map((c) => c.code), ['controle-non-fait']);
  assert.deepEqual(causes(800, { raison: 'contrat de loyer non prouvé : inventé' }).map((c) => c.code), ['cause-inconnue']);
  assert.deepEqual(causes(-1200, { raison: RIEN, pieces: ['k1'] }).map((c) => c.code), ['controle-non-fait']);
});

test('cas 13 et 14 : reliee non vérifiée = montant-incertain ; vérifiée sur une unité restée « pièce attendue » = controle-non-fait', () => {
  assert.deepEqual(causes(-1200, { verdict: 'reliee', raison: 'pièce inventée', pieces: ['k1'], montant_ocr: true }).map((c) => c.code), ['montant-incertain']);
  assert.deepEqual(causes(-1200, { verdict: 'reliee', raison: 'pièce inventée', pieces: ['k1'] }).map((c) => c.code), ['montant-incertain']);
  assert.deepEqual(causes(-1200, { verdict: 'reliee', raison: 'pièce inventée', pieces: ['k1'], montant_ocr: false }).map((c) => c.code), ['controle-non-fait']);
});

test('cas 15 : perso sans entité = controle-non-fait ; annule = remboursement-possible', () => {
  assert.deepEqual(causes(-1200, { verdict: 'perso', raison: 'pièce inventée', pieces: ['k1'] }).map((c) => c.code), ['controle-non-fait']);
  assert.deepEqual(causes(-1200, { verdict: 'annule', raison: 'achat remboursé (inventé)', pieces: [] }).map((c) => c.code), ['remboursement-possible']);
});

test('cas 16 : verdicts absents, périmés, en double, verdict de l\'unité null ou différent, pièces différentes : controle-non-fait', () => {
  const l = L(1, -1200), v = VD(l), c = (cl, verdicts) => ecr(J([l], cl, { verdicts }), src(l)).lignes[1].causes.map((x) => x.code);
  assert.deepEqual(c([P(l, v)], { ok: false, raison: 'verdicts périmés (inventé)' }), ['controle-non-fait']);
  assert.deepEqual(c([P(l, v)], undefined), ['controle-non-fait']);
  assert.deepEqual(c([P(l, v)], { ok: true, sha: 'x', parLigne: new Map([[v.ligne, [v, v]]]) }), ['controle-non-fait']);
  assert.deepEqual(c([P(l, null)], V(v)), ['controle-non-fait']);
  assert.deepEqual(c([P(l, v, { verdict: 'annule' })], V(v)), ['controle-non-fait']);
  assert.deepEqual(c([P(l, v, { pieces: ['k9'] })], V(v)), ['controle-non-fait']);
  assert.deepEqual(c([P(l, v, { pieces: null })], V(v)), ['controle-non-fait']);
});

test('pannes : verdict ou pièces illisibles = controle-non-fait, jamais sans cause', () => {
  assert.deepEqual(causes(-1200, { pieces: 'k1' }, { pieces: 'k1' }).map((c) => c.code), ['controle-non-fait']);
  assert.deepEqual(causes(-1200, { raison: 12 }).map((c) => c.code), ['controle-non-fait']);
  assert.deepEqual(causes(-1200, { verdict: 'zorg' }).map((c) => c.code), ['controle-non-fait']);
  assert.equal(codePieceAttendue({ statut: 'classee' }, V()), null);
  assert.equal(codePieceAttendue(null, V()), null);
});

test('cas 17 : retrait PayPal (opération en face écrite, ligne prouvée) : aucune cause ; sans le retrait : cause posée', () => {
  const REGLE = CONFIG_PAYPAL_LIEN.regle_credit, cfgc = { ...CFGC, regles: [...CFGC.regles, { id: REGLE, sens: 'credit', categorie: { type: 'piece', raison: 'virement du compte PayPal' } }] };
  const l = L(1, 5000), v = VD(l), u = P(l, v, { regle: REGLE }); // inventé
  const jeu = { cle: 'jPB', valeur: { version_code: VERSION_PAYPAL_BANQUE, mouvements: [{ fait: 'f1', date: '2031-03-09', sens: 'vers-banque', montant: -5000, achat: null, raison: null }], a_prouver: [], complet: true } };
  const avec = J([l], [u], { verdicts: V(v), cfgClassement: cfgc, paypalBanque: jeu }), sans = J([l], [u], { verdicts: V(v), cfgClassement: cfgc, paypalBanque: null });
  assert.equal(ecr(avec, src(l)).lignes[1].statut, 'reliee'); assert.equal(Object.hasOwn(ecr(avec, src(l)).lignes[1], 'causes'), false);
  assert.deepEqual(ecr(sans, src(l)).lignes[1].causes, [{ code: 'nature-non-lue', ref: src(l) }]);
});

test('cas 18 : ligne « pièce attendue » prise par une décision écrite du propriétaire : aucune cause de ce lot', () => {
  const l = L(1, -3490), v = VD(l), u = P(l, v), d = { compte: u.compte, date: u.date, date_achat: null, montant: u.montant, libelle: `L ${u.id}`, choix: 'compter', bien: 'b1', nature: 'fournitures', annee_charge: 2031, le: '2032-01-02T10:00:00.000Z' }; // inventé
  const j = J([l], [u], { cfg: { ...CFG, sans_justificatif: JE.lmnp.sans_justificatif }, verdicts: V(v), od: [], pieces: [], decisions: { [u.id]: d }, libelles: { [u.id]: `L ${u.id}` } });
  const c = ecr(j, src(l)).lignes[1];
  assert.deepEqual(j.sans_justificatif.refusees, []); assert.equal(j.sans_justificatif.comptees.length, 1, 'la décision est bien prise');
  assert.equal(Object.hasOwn(c, 'causes'), false);
});

test('cas 19 : lignes classées par une règle LMNP, à prouver : cause posée par le chemin (lot causes-rangees-2)', () => {
  const l = L(1, -1200), u = { id: id(l), compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'charge', type: 'lmnp', pcg: '614000', bien: 'b1', statut: 'classee', raison: null, journal_ok: true };
  const j = J([l], [u], { verdicts: V() });
  assert.equal(ecr(j, src(l)).lignes[1].statut, 'a-prouver');
  assert.deepEqual(ecr(j, src(l)).lignes[1].causes, [{ code: 'cause-inconnue', ref: src(l) }]); // aucune pièce reliée
});
