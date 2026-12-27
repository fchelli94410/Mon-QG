// Lot SJ-4 (24/12/2026) : ce qui ne peut pas être compté sans justificatif : bénéficiaire inconnu, marchand qui a remboursé ensuite,
// livraison non lue, logement à part privée nommé par la règle. Un essai au moins par cas de docs/lancements/LOT-SJ-4.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { erreursSansJustificatif } from '../compta/preuves/sans-justificatif.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp, CLASSEMENT = req('../config/classement.json'), B = CFG0.sans_justificatif;
const AN = 2031, ATTENTE = '471000', EXPLOITANT = '108000', SITE = B.livraison_inconnue.regles[0], SANS_MODE = B.beneficiaire_inconnu.comptes_sans_mode[0], DELAI = B.remboursement_marchand.delai_jours;
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920', [SANS_MODE]: '512930' }, journaux: { A: { code: 'BA', lib: 'A' }, B: { code: 'BB', lib: 'B' }, [SANS_MODE]: { code: 'BC', lib: 'C' } }, intermediaires: {} };
const SYNDIC = { type: 'lmnp', compte: '614000', bien: 'b2', quotePart: 'b2' };
const CFGC = { prets: [], quotesParts: {}, regles: [...['piece', 'enseigne', SITE].map((id) => ({ id, categorie: { type: 'piece' } })), { id: 'syndic', categorie: SYNDIC }, { id: 'syndic-entier', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', type: 'bien' }];
const jourApres = (/** @type {number} */ n) => new Date(Date.UTC(AN, 2, 10) + n * 86400000).toISOString().slice(0, 10);
const ACHAT = 'CARTE X1 10/03 ZORGLUB SHOP | COMMERCE ELECTRONIQUE', RETOUR = 'CARTE X1 REMBT 20/03 ZORGLUB SHOP | COMMERCE ELECTRONIQUE', AUTRE = 'CARTE X1 REMBT 20/03 PLOUC | COMMERCE ELECTRONIQUE';

/** une dépense de 34,90 € ; credits : [jours après, montant, libellé, compte, unité] ; rend { code, compte, examen, raison, j } */
function essai(/** @type {string} */ libelle, /** @type {any[][]} */ credits = [], o = /** @type {any} */ ({})) {
  const { choix = 'compter', regle = 'piece', compte = 'A', date = jourApres(0), bien = 'b1', unite = {}, verdict = {}, sansChoix = false, pieces = [] } = o;
  const L = (/** @type {number} */ rang, /** @type {any} */ x) => ({ releve: 'r1', rang, ...x }), U = (/** @type {any} */ l, x = {}) => ({ id: `${l.compte}|r1|${l.rang}#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [], ...x });
  const l = L(1, { compte, date, montant: -3490, libelle }), u = U(l, { regle, ...unite }), cs = credits.map(([n, montant, lib, c = 'A', x = {}], i) => { const y = L(i + 2, { compte: c, date: jourApres(n), montant, libelle: lib }); return { l: y, u: U(y, x) }; });
  const us = [u, ...cs.map((c) => c.u)], decision = { compte, date, date_achat: null, montant: -3490, libelle, choix, bien, nature: 'reparation', annee_charge: AN, le: '2032-01-02T10:00:00.000Z' };
  const j = /** @type {any} */ (journalLmnp({ an: AN, banque: [l, ...cs.map((c) => c.l)], classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }], od: [], biensQuotePart: [], biensConnus: BIENS, pieces,
    verdicts: /** @type {any} */ ({ ok: true, sha: 'x', parLigne: new Map(us.map((x) => [x.id, [{ ligne: x.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...(x === u ? verdict : {}) }]])) }), decisions: sansChoix ? null : { [u.id]: decision }, libelles: Object.fromEntries([[u.id, libelle], ...cs.map((c) => [c.u.id, c.l.libelle])]) }));
  assert.equal(j.erreur, undefined); const s = j.sans_justificatif, x = j.ecritures.find((/** @type {any} */ e) => e.source === `${compte}|r1|1`).lignes.find((/** @type {any} */ y) => !/^512/.test(y.compte));
  return { code: s.refusees.length ? s.refusees[0].code : null, compte: x.compte, examen: s.examinees.find((/** @type {any} */ y) => y.ligne === u.id), raison: x.raison, j, total: s.total };
}
/** « compter » refusé avec ce code, à l'examen comme chez le juge ; « ne pas compter » accepté */
const bloque = (/** @type {string} */ code, /** @type {string} */ libelle, /** @type {any[][]} */ credits = [], o = {}) => {
  const r = essai(libelle, credits, o); assert.deepEqual([r.code, r.compte, r.total, r.examen.code, r.examen.refus_compter], [code, ATTENTE, 0, null, code], libelle);
  const n = essai(libelle, credits, { ...o, choix: 'ne-pas-compter' }); assert.deepEqual([n.code, n.compte], [null, EXPLOITANT], libelle);
};
const passe = (/** @type {string} */ libelle, /** @type {any[][]} */ credits = [], o = {}) => { const r = essai(libelle, credits, o); assert.deepEqual([r.code, r.compte, r.examen.code, r.examen.refus_compter], [null, '615200', null, null], libelle); return r; };

test('marchand qui a remboursé ensuite : tard, en deux fois, en partie ou avec un autre achat : « compter » refusé', () => {
  for (const credits of [[[92, 3490, RETOUR]], [[11, 1000, RETOUR], [13, 2490, RETOUR]], [[11, 1554, RETOUR]], [[11, 9000, RETOUR]]]) bloque('marchand-a-rembourse', ACHAT, credits);
});

test('délai : 0 et 180 jours juste refusés ; 181 jours et la veille comptés', () => {
  assert.equal(DELAI, 180); for (const n of [0, DELAI]) bloque('marchand-a-rembourse', ACHAT, [[n, 1000, RETOUR]]);
  for (const n of [DELAI + 1, -1]) passe(ACHAT, [[n, 1000, RETOUR]]);
});

test('aucun montant marié par hasard : autres marchands dont la somme égale l\'achat, autre compte, crédit déjà apparié', () => {
  passe(ACHAT, [[11, 1000, AUTRE], [13, 2490, AUTRE]]); passe(ACHAT, [[11, 1000, RETOUR, 'B']]); passe(ACHAT, [[11, 1000, RETOUR, 'A', { statut: 'annulee' }]]);
  assert.equal(essai(ACHAT, [[11, 3490, AUTRE]]).code, 'remboursement-possible', 'même montant sous 90 jours : refus d\'avant, inchangé');
});

test('même marchand : reconnu sous d\'autres mots de banque, après « DE: » et si le classement du crédit est douteux ; encaisseur commun, mot de banque ou libellé absent : pas un marchand', () => {
  bloque('marchand-a-rembourse', 'PRLV SEPA Zorglub 10.03.31', [[20, 500, 'VIR RECU 123S | DE: SOCIETE ZÔRGLUB | MOTIF: X']]); bloque('marchand-a-rembourse', ACHAT, [[20, 500, RETOUR, 'A', { compte: 'B' }]]);
  passe('CARTE X1 SUMUP *ZORGLUB', [[20, 500, 'CARTE X1 REMBT SUMUP *PLOUC']]); passe('CARTE X1 10/03 AB 12', [[20, 500, 'CARTE X1 REMBT AB 12']]);
  for (const lib of [null, undefined, '', '12 | 34']) passe(ACHAT, [[20, 500, lib]]);
});

test('carte à paiement différé : le remboursement se lit au libellé de la part, et le délai part de la date d\'achat', () => {
  const l = { compte: 'A', releve: 'r1', rang: 1, date: '2031-04-04', montant: -2490, libelle: 'PRELEVEMENT CARTE' }, part = (/** @type {number} */ n, /** @type {number} */ montant, /** @type {string} */ date_achat) => ({ id: `A|r1|1#${n}`, compte: 'A', date: l.date, date_achat, montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'x', journal_ok: true, pieces: [] });
  const faire = (/** @type {string} */ retour, /** @type {string} */ quand) => {
    const us = [part(1, -3490, '2031-03-10'), part(2, 1000, quand)], j = /** @type {any} */ (journalLmnp({ an: AN, banque: [l], classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }], od: [], biensQuotePart: [], biensConnus: BIENS, pieces: [], libelles: { [us[0].id]: 'ZORGLUB SHOP', [us[1].id]: retour },
      verdicts: /** @type {any} */ ({ ok: true, sha: 'x', parLigne: new Map(us.map((x) => [x.id, [{ ligne: x.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [] }]])) }) }));
    return j.sans_justificatif.examinees.find((/** @type {any} */ y) => y.ligne === us[0].id).refus_compter;
  };
  assert.equal(faire('ZORGLUB SHOP', '2031-03-20'), 'marchand-a-rembourse', 'avant le prélèvement, après l\'achat'); assert.equal(faire('PLOUC', '2031-03-20'), null); assert.equal(faire('ZORGLUB SHOP', '2031-03-09'), null);
});

test('site de vente dont la livraison n\'est pas lue : « compter » refusé même sans remboursement', () => { bloque('livraison-inconnue', 'ZORGLUB PAYMENTS', [], { regle: SITE }); });

test('virement à une personne, chèque, service de paiement ou d\'envoi d\'argent : refusé quelle que soit la règle de classement', () => {
  for (const lib of ['VIR INSTANTANE EMIS WERO | POUR: Jeanne Z', '01.04 Virement Vir Inst vers Jeanne Z', 'CHEQUE 12', '10.11 Chèque 12', '02.12 Prlv Paypal Europe', 'PAYPAL *ZORGLUB', 'CARTE X1 Wise | COMMERCE', 'CARTE X1 revolut.me/jeanne', 'CARTE X1 Remitly', 'CARTE X1 MGP*Leetchi SA', 'WESTERN UNION 12', 'CARTE X1 LYDIA APP']) bloque('beneficiaire-inconnu', lib);
  for (const lib of ['Virement 123456 vers Jeanne Z', 'VIR EMIS Jeanne Bricozor']) bloque('beneficiaire-inconnu', lib, [], { regle: 'enseigne' });
});

test('commerçant nommé derrière un encaisseur, poste, hébergeur, eau : toujours comptés ; un mot entier seulement', () => {
  for (const lib of ['CARTE X1 SUMUP *ZORGLUB', 'CARTE X1 LA POSTE.FR', 'Zorgheb SAS 59', 'PRELEVEMENT EUROPEEN 12 | DE: ZORGLUB EAU', 'CARTE X1 VIRGULE', 'CARTE X1 OTHERWISE']) passe(lib);
});

test('compte dont le relevé ne garde pas le mode de paiement : un nom seul ne prouve pas un achat', () => {
  bloque('beneficiaire-inconnu', 'Jeanne Z', [], { compte: SANS_MODE }); bloque('beneficiaire-inconnu', 'Jeanne Bricozor', [], { compte: SANS_MODE, regle: 'enseigne' });
});

test('syndic nommé par sa règle : part privée quel que soit le logement choisi ; jamais « bénéficiaire inconnu »', () => {
  for (const bien of ['b1', 'b2']) bloque('part-privee', 'VIR EMIS | POUR: SYNDIC ZORG', [], { regle: 'syndic', bien });
  passe('VIR EMIS | POUR: SYNDIC ZORG', [], { regle: 'syndic-entier' });
});

test('plusieurs motifs : même code à l\'examen et chez le juge', () => {
  bloque('beneficiaire-inconnu', 'PAYPAL *ZORGLUB', [[5, 100, RETOUR]], { regle: SITE }); bloque('marchand-a-rembourse', ACHAT, [[5, 100, RETOUR]], { regle: SITE });
  bloque('livraison-inconnue', 'ZORGLUB', [], { regle: SITE, compte: SANS_MODE });
});

test('fin d\'exercice : réserve sur les 180 derniers jours ; avant, aucune', () => {
  const r = (/** @type {string} */ date) => passe(ACHAT, [], { date }).raison; assert.match(r('2031-09-01'), /remboursement après le 31\/12 non vérifié/); assert.match(r('2031-07-05'), /31\/12/); assert.doesNotMatch(r('2031-07-04'), /31\/12/);
});

test('papier relié depuis : la pièce gagne, pour un virement comme pour un site de vente', () => {
  for (const o of [{ regle: SITE }, {}]) assert.equal(essai('VIR EMIS Jeanne Z', [], { ...o, unite: { statut: 'piece-reliee', pieces: ['p1'] }, verdict: { verdict: 'reliee', pieces: ['p1'] } }).code, 'papier-retrouve');
});

test('sans décision : la dépense reste en attente ; seul l\'examen dit le motif', () => {
  const r = essai('CHEQUE 12', [], { sansChoix: true }), t = essai('ZORGLUB 12', [], { sansChoix: true }); assert.deepEqual([r.compte, r.total, r.examen.refus_compter, r.examen.tranchee], [ATTENTE, 0, 'beneficiaire-inconnu', false]);
  const sansSource = (/** @type {any} */ j) => j.ecritures.map((/** @type {any} */ e) => e.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut])); assert.deepEqual(sansSource(r.j), sansSource(t.j)); assert.deepEqual(r.j.balance, t.j.balance);
});

test('réglages : bloc absent, vide ou mal formé = erreur nommée ; vrai réglage bon, chaque règle citée existe au classement', () => {
  assert.deepEqual(erreursSansJustificatif(B), []); const ids = new Set(CLASSEMENT.regles.map((/** @type {any} */ r) => r.id)); for (const r of B.livraison_inconnue.regles) assert.ok(ids.has(r), r);
  for (const [cle, v] of /** @type {[string, any][]} */ ([['beneficiaire_inconnu', undefined], ['beneficiaire_inconnu', { ...B.beneficiaire_inconnu, mots: [] }], ['beneficiaire_inconnu', { mots: ['x'] }], ['livraison_inconnue', undefined], ['livraison_inconnue', { regles: [3] }],
    ['remboursement_marchand', undefined], ['remboursement_marchand', { ...B.remboursement_marchand, delai_jours: 0 }], ['remboursement_marchand', { ...B.remboursement_marchand, delai_jours: 400 }], ['remboursement_marchand', { delai_jours: 180, mots_vides: [''] }]])) assert.match(erreursSansJustificatif({ ...B, [cle]: v }).join(), new RegExp(cle), cle);
  assert.match(String(/** @type {any} */ (journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: CFGC, cfg: { ...CFG, sans_justificatif: { ...B, livraison_inconnue: null } } })).erreur || JSON.stringify(journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: CFGC, cfg: { ...CFG, sans_justificatif: { ...B, livraison_inconnue: null } } }))), /livraison_inconnue/);
});
