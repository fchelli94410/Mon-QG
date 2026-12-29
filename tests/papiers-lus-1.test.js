// Lot papiers-lus-1 (29/12/2026) : lignes dont un papier lu ne montre aucune location, au 108000, à prouver, rien déduit. Un essai au moins par
// cas et par panne de docs/lancements/LOT-papiers-lus-1.json. Lignes, biens, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { VERSION_MISES_A_PART, lireMisesAPart } from '../compta/preuves/sans-justificatif.js';
import { ANNULE, NATURES, NON_VERIFIE, VERSION_PAPIERS_LUS, lirePapiersLus } from '../compta/preuves/papiers-lus.js';
import { depensesATrancher } from '../compta/preuves/sans-justificatif-liste.js';
import { CLES, CLE_PAPIERS_LUS, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031, ATTENTE = '471000', EXPLOITANT = '108000';
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const PRET = CFG0.comptes_pieces.regles_en_attente[0], IMPOT = CFG0.sans_justificatif.regles_refusees[0];
const CFGC = { prets: [], quotesParts: {}, regles: [...['piece', PRET, IMPOT].map((id) => ({ id, sens: 'debit', categorie: { type: 'piece' } })), { id: 'loyer', sens: 'credit', categorie: { type: 'lmnp', compte: '706300', bien: 'b1' } }, { id: 'interne', categorie: { type: 'interne' } }, { id: 'perso', categorie: { type: 'perso' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, o = {}, part = 0) => ({ id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [], ...o });
const V = (u, o = {}) => ({ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...o });
const D = (u, o = {}) => ({ compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `L ${u.id}`, choix: 'compter', bien: 'b1', nature: 'fournitures', annee_charge: AN, le: '2032-01-02T10:00:00.000Z', ...o });
const parLigne = (vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
const libs = (us) => Object.fromEntries(us.map((u) => [u.id, `L ${u.id}`]));
const J = (banque, us, decisions, o = {}) => { const { cfg, ...reste } = o; return journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: { ...CFG, ...(cfg || {}) }, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces: [], verdicts: parLigne(us.map((u) => V(u))), decisions, libelles: libs(us), ...reste }); };
const jambe = (j, l) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((x) => x.source === cle(l)); assert.equal(e.length, 1); return e[0].lignes.find((x) => !/^512/.test(x.compte)); };
const HORS = NATURES['hors-location'], SANS_USAGE = NATURES['usage-non-ecrit'], PROPRE = NATURES['virement-propre'];
/** ligne de la liste, telle que rangée en base */
const P = (u, o = {}) => ({ ligne: u.id, compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `L ${u.id}`, nature: 'hors-location', papier: 'facture lue', pieces: [], ...o });
const LISTE = (lignes, o = {}) => ({ version: VERSION_PAPIERS_LUS, lu_le: '2032-01-02', lignes, ...o });
const LUS = (...lignes) => ({ papiersLus: lirePapiersLus(LISTE(lignes), AN) });
const parts = (us) => ({ aPart: lireMisesAPart({ version: VERSION_MISES_A_PART, accord: { le: '2032-01-02T10:00:00.000Z', question: 'Mettre à part ?', reponse: 'Oui', nombre: us.length, total: us.reduce((s, u) => s - u.montant, 0) }, lignes: us.map((u) => ({ ligne: u.id, compte: u.compte, date: u.date, date_achat: null, montant: u.montant, libelle: `L ${u.id}` })) }, AN) });
/** un achat de 34,90 € de la liste ; p : champs de la liste, u : classement, v : verdict, avec : autres lignes hors de la liste */
const une = ({ p = {}, u = {}, v = null, d = null, avec = [], o = {} } = {}) => {
  const l = L(1, -3490), a = U(l, u), us = [a, ...avec.map((x) => U(x))];
  const j = J([l, ...avec], us, d ? { [a.id]: D(a, d) } : null, { ...LUS(P(a, p)), ...(v ? { verdicts: parLigne([V(a, v), ...us.slice(1).map((y) => V(y))]) } : {}), ...o });
  return { j, x: jambe(j, l), s: j.sans_justificatif, id: a.id };
};
/** une sortie et son entrée du même montant, toutes deux dans la liste */
const paire = ({ nature = 'hors-location', l1 = {}, l2 = {}, u1 = {}, u2 = {}, p1 = {}, p2 = {}, v1 = {}, v2 = {}, o = {} } = {}) => {
  const a = L(1, -3490, l1), b = L(2, 3490, { date: '2031-03-20', ...l2 }), ua = U(a, u1), ub = U(b, u2), liste = LUS(P(ua, { nature, ...p1 }), P(ub, { nature, annule: ua.id, ...p2 }));
  return { a, b, ua, ub, liste, j: J([a, b], [ua, ub], null, { ...liste, verdicts: parLigne([V(ua, v1), V(ub, v2)]), ...o }) };
};
const refusee = (r, code, num = ATTENTE) => { assert.deepEqual(r.s.papiers_lus.refusees, [{ ligne: r.id, code }]); assert.equal(r.s.papiers_lus.nombre, 0); assert.ok(!r.s.non_comptees.some((x) => x.papier_lu)); assert.equal(r.x.compte, num); };
const code = (j, c) => { const x = j.raisons.find((y) => y.code === c); return x ? x.nombre ?? 1 : 0; };

test('achat de la société ou ticket sans usage écrit : débit du 108000, à prouver, jamais une charge, plus rien au compte d\'attente', () => {
  for (const [nature, raison] of [['hors-location', HORS], ['usage-non-ecrit', SANS_USAGE]]) {
    const r = une({ p: { nature } }); assert.deepEqual([r.x.compte, r.x.debit, r.x.credit, r.x.statut, r.x.raison], [EXPLOITANT, 3490, 0, 'a-prouver', raison]);
    assert.equal(r.j.balance[ATTENTE], undefined); assert.ok(!Object.keys(r.j.balance).some((c) => /^[67]/.test(c)));
    assert.deepEqual(r.s.papiers_lus, { lu_le: '2032-01-02', nombre: 1, debit: 3490, credit: 0, refusees: [] }); assert.deepEqual(r.s.non_comptees, [{ source: r.id, montant: 3490, papier_lu: true }]);
  }
});

test('achat puis remboursement, ou virement entre deux comptes suivis : débit et crédit au 108000, effet nul, jamais un produit', () => {
  const r = paire(); assert.equal(jambe(r.j, r.a).raison, HORS); assert.equal(jambe(r.j, r.b).raison, `${HORS} ; ${ANNULE}`);
  const w = paire({ nature: 'virement-propre', l2: { compte: 'B', date: '2031-03-10' } }); assert.equal(jambe(w.j, w.a).raison, PROPRE); assert.equal(jambe(w.j, w.b).raison, PROPRE);
  for (const { j, a, b } of [r, w]) {
    assert.deepEqual([jambe(j, a).compte, jambe(j, a).debit, jambe(j, b).compte, jambe(j, b).credit], [EXPLOITANT, 3490, EXPLOITANT, 3490]); assert.equal(j.balance[ATTENTE], undefined); assert.ok(!Object.keys(j.balance).some((c) => /^[67]/.test(c)));
    assert.deepEqual(j.sans_justificatif.papiers_lus, { lu_le: '2032-01-02', nombre: 2, debit: 3490, credit: 3490, refusees: [] });
  }
});

test('crédit sans sa sortie, deux crédits pour une sortie, crédit antérieur, autre montant ou autre nature : liste refusée en entier', () => {
  const a = U(L(1, -3490)), b = U(L(2, 3490, { date: '2031-03-20' })), c = U(L(3, 3490, { date: '2031-03-21' })), pa = P(a), pb = P(b, { annule: a.id }), lire = (...ls) => lirePapiersLus(LISTE(ls), AN);
  assert.equal(lire(pa, pb).ok, true); assert.equal(lire(pb, pa).ok, true);
  for (const ls of [[P(b)], [pa, P(b)], [pb], [pa, pb, P(c, { annule: a.id })], [pa, { ...pb, date: '2031-03-09' }], [pa, { ...pb, montant: 3489 }], [pa, { ...pb, nature: 'usage-non-ecrit' }], [{ ...pa, annule: b.id }, pb], [{ ...pa, nature: 'virement-propre' }], [{ ...pa, nature: 'virement-propre' }, { ...pb, nature: 'virement-propre' }]]) assert.deepEqual(lire(...ls), { ok: false }, JSON.stringify(ls));
  const l = L(2, 3490), j = J([l], [U(l)], null, LUS(P(U(l)))); assert.equal(jambe(j, l).compte, ATTENTE); assert.equal(code(j, 'papiers-lus-illisible'), 1);
});

test('part de carte : à sa date d\'achat, l\'autre part reste au compte d\'attente ; achat de l\'année d\'avant ou postérieur au débit : refusé', () => {
  const l = L(1, -5000), faire = (date_achat) => { const a = U(l, { montant: -3000, date_achat }, 1), b = U(l, { montant: -2000, date_achat: '2031-03-02' }, 2); return { a, b, j: J([l], [a, b], null, LUS(P(a))) }; };
  const { a, b, j } = faire('2031-03-01'), e = j.ecritures.find((x) => x.source === a.id); assert.equal(e.date, '2031-03-01'); assert.equal(e.lignes[1].raison, HORS); assert.equal(j.ecritures.find((x) => x.source === b.id).lignes[1].compte, ATTENTE);
  for (const [date, c] of [['2030-12-28', 'autre-annee'], ['2031-03-11', 'date-achat-illisible']]) { const r = faire(date); assert.deepEqual(r.j.sans_justificatif.papiers_lus.refusees, [{ ligne: r.a.id, code: c }]); assert.equal(r.j.sans_justificatif.papiers_lus.nombre, 0); }
});

test('pièce reliée depuis, ou citée par le juge sans avoir été examinée : refusée ; citée et déjà examinée : acceptée ; juge non fait : refusée', () => {
  const r = une({ u: { statut: 'piece-reliee' }, v: { verdict: 'reliee', pieces: ['x'] } }); assert.deepEqual(r.s.papiers_lus.refusees, [{ ligne: r.id, code: 'papier-retrouve' }]);
  refusee(une({ v: { pieces: ['x'] } }), 'papier-possible'); refusee(une({ p: { pieces: ['x'] }, v: { pieces: ['x', 'y'] } }), 'papier-possible'); refusee(une({ v: { verdict: 'reliee', pieces: [] } }), 'papier-possible');
  assert.equal(une({ p: { pieces: ['x', 'z'] }, v: { pieces: ['x'] } }).x.compte, EXPLOITANT); refusee(une({ o: { verdicts: { ok: false } } }), 'recherche-a-refaire');
});

test('ligne changée depuis la lecture (libellé, montant, date, compte, date d\'achat) : refusée, reste au compte d\'attente', () => {
  for (const p of [{ libelle: 'autre' }, { montant: -3491 }, { date: '2031-03-11' }, { compte: 'B' }, { date_achat: '2031-03-09' }]) refusee(une({ p }), 'ligne-changee');
});

test('deux lignes pareilles le même jour : seule la ligne listée bouge ; ligne absente du relevé : dite, rien d\'écrit', () => {
  const a = L(1, -3490, { libelle: 'X' }), b = L(2, -3490, { libelle: 'X' }), j = J([a, b], [U(a), U(b)], null, LUS(P(U(b)))); assert.equal(jambe(j, a).compte, ATTENTE); assert.equal(jambe(j, b).compte, EXPLOITANT);
  const k = J([a], [U(a)], null, LUS(P(U(L(9, -100))))); assert.deepEqual(k.sans_justificatif.papiers_lus.refusees.map((x) => x.code), ['ligne-inconnue']); assert.equal(k.balance[ATTENTE].solde, 3490);
});

test('ligne aussi mise à part d\'un seul accord : une seule écriture au 108000, l\'autre liste dit « papier retrouvé »', () => {
  const l = L(1, -3490), r = une({ o: parts([U(l)]) }); assert.equal(r.x.compte, EXPLOITANT); assert.equal(r.j.balance['108900'], undefined); assert.deepEqual(r.s.a_part.refusees, [{ ligne: r.id, code: 'papier-retrouve' }]); assert.equal(r.s.non_comptees.length, 1);
});

test('choix de l\'utilisateur : il gagne, accepté ou non, et la ligne de la liste est dite écartée', () => {
  const oui = une({ d: {} }); assert.equal(oui.x.compte, '606300'); assert.deepEqual(oui.s.papiers_lus.refusees, [{ ligne: oui.id, code: 'choix-de-l-utilisateur' }]);
  const non = une({ d: { choix: 'ne-pas-compter' } }); assert.deepEqual(non.s.non_comptees, [{ source: non.id, montant: 3490 }]); assert.equal(non.x.raison, 'sans justificatif : pas compté, choix de l\'utilisateur');
});

test('ligne qui règle une dette de l\'exercice précédent : reste au 401 ; ligne rangée par une règle : la règle gagne', () => {
  const l = L(1, -3490), u = U(l), dettesAvant = { etat: 'lue', lignes: new Map([[u.id, { compte: '401000', raison: 'règle une dette', cause: 'cause-inconnue', sort: 'reglee' }]]), attente: new Map(), doutes: new Map(), montants: [], dettes: [], jusquau: `${AN}-01-31` };
  const j = J([l], [u], null, { ...LUS(P(u)), dettesAvant }); assert.equal(jambe(j, l).compte, '401000'); assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, [{ ligne: u.id, code: 'deja-en-charge-possible' }]);
  const r = une({ u: { regle: 'perso', type: 'perso', statut: 'perso' } }); assert.deepEqual(r.s.papiers_lus.refusees, [{ ligne: r.id, code: 'sans-objet' }]); assert.notEqual(r.x.raison, HORS);
});

test('une jambe refusée : l\'autre l\'est aussi, dans les deux sens', () => {
  for (const [o, qui] of [[{ p1: { libelle: 'autre' } }, 'ua'], [{ p2: { libelle: 'autre' } }, 'ub'], [{ v2: { pieces: ['x'] } }, 'ub'], [{ v1: { pieces: ['x'] } }, 'ua']]) {
    const r = paire(o), autre = qui === 'ua' ? 'ub' : 'ua', codes = new Map(r.j.sans_justificatif.papiers_lus.refusees.map((x) => [x.ligne, x.code]));
    assert.equal(codes.size, 2); assert.notEqual(codes.get(r[qui].id), 'paire-refusee'); assert.equal(codes.get(r[autre].id), 'paire-refusee'); assert.deepEqual([jambe(r.j, r.a).compte, jambe(r.j, r.b).compte], [ATTENTE, ATTENTE]);
  }
});

test('paire que le juge dit annulée : acceptée si les deux jambes sont listées ; annulée sans sa paire dans la liste : refusée', () => {
  const l1 = L(1, -3490), l2 = L(2, 3490), v = (l) => ({ verdict: 'annule', contrepartie: U(l).id }), n = { statut: 'annulee' };
  for (const u of [{}, n]) { const r = paire({ u1: u, u2: u, v1: v(l2), v2: v(l1) }); assert.deepEqual([jambe(r.j, r.a).compte, jambe(r.j, r.b).compte], [EXPLOITANT, EXPLOITANT]); assert.equal(r.j.balance[ATTENTE], undefined); }
  const seul = une({ u: n, v: v(l2), avec: [l2] }); assert.deepEqual(seul.s.papiers_lus.refusees, [{ ligne: seul.id, code: 'sans-objet' }]); assert.equal(seul.x.compte, ATTENTE);
  const x = une({ v: v(l2), avec: [L(2, 3490, { date: '2031-03-01' })] }); assert.deepEqual(x.s.papiers_lus.refusees, [{ ligne: x.id, code: 'remboursement-possible' }]);
});

test('le juge désigne une troisième ligne (remboursement d\'une charge déduite) : la paire de la liste est refusée, le crédit reste au compte d\'attente', () => {
  const l1 = L(1, -3490), l2 = L(2, 3490, { date: '2031-03-20' }), l3 = L(3, -3490, { date: '2031-03-17' }), ua = U(l1), ub = U(l2), uc = U(l3, { regle: 'charge', type: 'lmnp', pcg: '614000', bien: 'b1', statut: 'a-prouver' }), us = [ua, ub, uc];
  const lire = (va, vb) => J([l1, l2, l3], us, null, { ...LUS(P(ua), P(ub, { annule: ua.id })), verdicts: parLigne([V(ua, va), V(ub, vb), V(uc)]) }), vers = { verdict: 'annule', contrepartie: uc.id };
  for (const [j, premier] of [[lire({}, vers), ub.id], [lire(vers, {}), ua.id]]) { assert.deepEqual([jambe(j, l1).compte, jambe(j, l2).compte], [ATTENTE, ATTENTE]); assert.deepEqual(j.sans_justificatif.papiers_lus.refusees.map((x) => x.code).sort(), ['paire-refusee', 'remboursement-possible']); assert.equal(j.sans_justificatif.papiers_lus.refusees.find((x) => x.code === 'remboursement-possible').ligne, premier); }
});

test('sortie de fin d\'année : crédit du même montant en janvier dans la banque = refusée ; banque de janvier absente = raison « non vérifié »', () => {
  const l = L(1, -3490, { date: '2031-12-20' }), u = U(l), jan = L(2, 3490, { date: '2032-01-05' }), j = J([l, jan], [u], null, LUS(P(u))); assert.equal(jambe(j, l).compte, ATTENTE); assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, [{ ligne: u.id, code: 'remboursement-possible' }]);
  const k = J([l], [u], null, LUS(P(u))); assert.equal(jambe(k, l).compte, EXPLOITANT); assert.equal(jambe(k, l).raison, `${HORS} ; ${NON_VERIFIE}`);
});

test('même ligne de banque imprimée deux fois : refusée, reste au compte d\'attente', () => {
  const l = L(1, -3490), u = U(l), j = J([l, { ...l }], [u], null, LUS(P(u))); assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, [{ ligne: u.id, code: 'ligne-inconnue' }]); assert.equal(j.balance[ATTENTE].solde, 3490); assert.equal(j.balance[EXPLOITANT]?.solde ?? 0, J([l], [u], null).balance[EXPLOITANT]?.solde ?? 0);
});

test('crédit du même montant après l\'achat, hors de la liste : refusé ; avant l\'achat ou après le délai : sans effet', () => {
  refusee(une({ avec: [L(2, 3490, { date: '2031-03-20' })] }), 'remboursement-possible'); assert.equal(une({ avec: [L(2, 3490, { date: '2031-03-01' })] }).x.compte, EXPLOITANT); assert.equal(une({ avec: [L(2, 3490, { date: '2031-12-30' })] }).x.compte, EXPLOITANT);
});

test('sans liste : journal identique au champ près ; liste d\'une autre forme : illisible en entier, bloquante, rien ne bouge', () => {
  const l = L(1, -3490), u = U(l), p = P(u), a = J([l], [u], null); assert.deepEqual(J([l], [u], null, { papiersLus: lirePapiersLus(undefined, AN) }), a); assert.doesNotMatch(JSON.stringify(a), /papiers?_lu/);
  const faux = [{}, [], 'x', LISTE([]), LISTE([p], { version: 'autre' }), LISTE([p], { lu_le: 'hier' }), LISTE([p, p]), ...[{ nature: 'autre' }, { nature: 'toString' }, { papier: ' ' }, { papier: undefined }, { pieces: null }, { pieces: [''] }, { date: '2030-12-31' }, { date: '2031-02-30' }, { date_achat: undefined }, { montant: -34.9 }, { montant: 0 }, { libelle: null }, { ligne: 'A|r1|1' }, { compte: '' }].map((o) => LISTE([{ ...p, ...o }]))];
  for (const v of faux) assert.deepEqual(lirePapiersLus(v, AN), { ok: false }, JSON.stringify(v));
  const j = J([l], [u], null, { papiersLus: { ok: false } }); assert.equal(jambe(j, l).compte, ATTENTE); assert.equal(code(j, 'papiers-lus-illisible'), 1); assert.ok(RAISONS.includes('papiers-lus-illisible')); assert.equal(Object.hasOwn(j.sans_justificatif, 'papiers_lus'), false);
});

test('validation : la ligne ne compte plus dans les lignes à prouver ni au compte d\'attente, et reste listée à prouver', () => {
  const l = L(1, -3490), sans = J([l], [U(l)], null), r = une(); assert.equal(code(sans, 'attente-non-soldee'), 1); assert.equal(code(r.j, 'attente-non-soldee'), 0); assert.equal(code(r.j, 'lignes-a-prouver'), code(sans, 'lignes-a-prouver') - 1); assert.equal(code(r.j, 'sans-justificatif'), 1); assert.equal(r.j.controles.a_prouver.length, sans.controles.a_prouver.length);
  const p = paire(), p0 = J([p.a, p.b], [p.ua, p.ub], null); assert.equal(code(p.j, 'lignes-a-prouver'), code(p0, 'lignes-a-prouver') - 2);
});

test('écran : la ligne n\'est plus posée comme question ; refusée, elle l\'est encore', () => {
  const liste = (r) => depensesATrancher({ examinees: r.s.examinees, jeu: { lignes: [U(L(1, -3490))] }, banque: [{ id: r.id, libelle: `L ${r.id}` }], verdicts: parLigne([]), decisions: {}, natures: [], recherches: null });
  assert.deepEqual(liste(une()), []); assert.equal(liste(une({ p: { libelle: 'autre' } })).length, 1);
});

// branchement sur la base
const MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64);
async function base(libelle = 'ZORGLUB') {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  const l = { compte: 'A', releve: S1, rang: 1, date: '2031-03-10', montant: -3490, libelle: 'ZORGLUB' }, u = U(l), vs = [V(u)];
  const jeu = async (mot, valeur) => { const c = cleJeu(mot, AN, valeur); await faits.ajouter([[c, valeur], [cleFin(mot, AN, new Date('2026-01-02T01:00:00.000Z')), { jeu: c, version_code: 'x' }]]); };
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [{ id: u.id, libelle }] }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] }); await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: vs });
  await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(vs), lignes: [u] });
  await jeu('releves', { complet: true, comptes: [{ compte: 'a-courant', banque: 'A', solde_ouverture: 10000, solde_31_12: 6510, releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: '2031-01-01', au: '2031-12-31', ancien: 10000, nouveau: 6510 }] }] });
  const lancer = (o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: [l] }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, biensConnus: BIENS, ...o });
  return { depot, u, lancer, lu: () => Promise.all(CLES(AN).map((c) => depot.etatLire(c))) };
}
const enBase = (u, o = {}) => LISTE([P(u, { libelle: 'ZORGLUB', ...o })]);

test('base : liste lue, journal rangé, réponse en codes seuls ; jamais écrite par le calcul ; retirée = la ligne revient au compte d\'attente', async () => {
  const b = await base(), v = enBase(b.u), c = CLE_PAPIERS_LUS(AN); await b.lancer(); const [j0] = await b.lu(); assert.equal(Object.hasOwn(j0.sources, 'papiers_lus_sha'), false); assert.equal(await b.depot.etatLire(c), null);
  await b.depot.etatEcrire(c, v); const r = await b.lancer(), [j] = await b.lu(); assert.equal(r.ok, true); assert.equal(r.deja, false); assert.equal(j.journal.sans_justificatif.papiers_lus.debit, 3490); assert.equal(j.journal.balance[ATTENTE], undefined); assert.match(j.sources.papiers_lus_sha, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(r), /3490|ZORGLUB|facture lue/); assert.deepEqual(await b.depot.etatLire(c), v); assert.equal((await b.lancer()).deja, true);
  await b.depot.etatEcrire(c, null); await b.lancer(); const [k] = await b.lu(); assert.equal(k.journal.balance[ATTENTE].solde, 3490);
});

test('base : liste illisible = code au journal, ligne au compte d\'attente ; changée pendant le calcul ou lecture ratée = rien d\'écrit', async () => {
  const b = await base(), c = CLE_PAPIERS_LUS(AN); await b.depot.etatEcrire(c, { version: 'autre' }); const r = await b.lancer(); assert.equal(r.ok, true); assert.ok(r.raisons.some((x) => x.code === 'papiers-lus-illisible')); assert.equal((await b.lu())[0].journal.balance[ATTENTE].solde, 3490);
  const d = await base(); assert.equal((await d.lancer({ porte: async () => { await d.depot.etatEcrire(c, enBase(d.u)); } })).code, 'entrees-changees'); assert.deepEqual(await d.lu(), [null, null, null]);
  const e = await base(), lire = e.depot.etatLire.bind(e.depot); e.depot.etatPlusieurs = async () => { throw new Error('saturé'); }; e.depot.etatLire = async (k) => { if (k === c) throw new Error('saturé'); return lire(k); };
  assert.equal((await e.lancer()).code, 'lecture-ratee'); assert.deepEqual(await Promise.all(CLES(AN).map(lire)), [null, null, null]);
});
