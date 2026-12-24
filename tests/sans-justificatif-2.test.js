// Lot SJ-2a (23/12/2026) : liste des dépenses sans justificatif à trancher, compte d'attente par cause et trois chiffres des charges, calculés
// avec le journal LMNP. Écrit avant le code ; un test au moins par cas et par panne de docs/lancements/LOT-SJ-2a.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { VERSION_DECISIONS, attenteParCause, chargesParStatut } from '../compta/preuves/sans-justificatif.js';
import { CLES, CLE_DECISIONS, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031, ATTENTE = '471000', EXPLOITANT = '108000';
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const PRET = CFG0.comptes_pieces.regles_en_attente[0], IMPOT = CFG0.sans_justificatif.regles_refusees[0], PLAFOND = CFG0.comptes_pieces.plafond_consommable;
const CFGC = { prets: [], quotesParts: {}, regles: [...['piece', PRET, IMPOT].map((id) => ({ id, sens: 'debit', categorie: { type: 'piece' } })), { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }, { id: 'pret-x', sens: 'debit', categorie: { type: 'pret', pret: 'inconnu' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, o = {}, part = 0) => ({ id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [], ...o });
const V = (u, o = {}) => ({ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...o });
const D = (u, o = {}) => ({ compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `lib ${u.id}`, choix: 'compter', bien: u.bien || 'b1', nature: 'internet', annee_charge: AN, le: '2032-01-02T10:00:00.000Z', ...o });
const parLigne = (vs) => ({ ok: true, sha: 'x', parLigne: vs.reduce((m, v) => m.set(v.ligne, [...(m.get(v.ligne) || []), v]), new Map()) });
const J = (banque, us, decisions = null, o = {}) => { const { cfg, ...reste } = o; return journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: { ...CFG, ...(cfg || {}) }, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }], od: [], biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces: [], verdicts: parLigne(us.map((u) => V(u))), decisions, libelles: Object.fromEntries(us.map((u) => [u.id, `lib ${u.id}`])), ...reste }); };
const classe6 = (j) => Object.entries(j.balance).filter(([c]) => /^6/.test(c)).reduce((s, [, b]) => s + b.solde, 0);
/** contrôles communs à tout journal : les causes font le débit du 471, les trois chiffres font la classe 6 */
const juste = (j) => {
  assert.equal(j.erreur, undefined); const s = j.sans_justificatif, a = s.attente, c = s.charges; assert.ok(a && c);
  assert.equal(a.examinee.total + a.annulee.total + a.autre.total, (j.balance[ATTENTE] || { debit: 0 }).debit); assert.equal(Object.values(a.autre.raisons).reduce((t, n) => t + n, 0), a.autre.nombre);
  assert.equal(c.prouve + c.sans_justificatif + c.a_prouver, classe6(j)); assert.equal(c.total, classe6(j)); assert.equal(c.sans_justificatif, s.total);
  return s;
};
/** une dépense seule : son examen, contrôlé contre ce que le juge fait d'une vraie décision */
const un = ({ m = -3490, l = {}, u = {}, v = {}, avec = [], ...o } = {}) => {
  const li = L(1, m, l), x = U(li, u), autres = avec.map((y) => y.u), us = [x, ...autres], verdicts = v === null ? parLigne([]) : parLigne([V(x, v), ...autres.map((y) => V(y))]), banque = [li, ...avec.map((y) => y.l)];
  const j = J(banque, us, null, { verdicts, ...o }), e = juste(j).examinees.find((y) => y.ligne === x.id);
  const essai = (d) => { const s = juste(J(banque, us, { [x.id]: D(x, d) }, { verdicts, ...o })); return s.refusees[0] ? s.refusees[0].code : null; };
  assert.equal(essai({ choix: 'ne-pas-compter' }), e.code === 'libelle-absent' ? 'ligne-changee' : e.code, 'même refus que le juge');
  if (!e.code) for (const bien of ['b1', 'b2'].filter((b) => !x.bien || e.refus_compter || b === x.bien)) { const r = essai({ bien }); if (e.refus_compter) assert.ok(r, 'refusé quel que soit le logement'); else if (bien === 'b1') assert.equal(r, null); }
  return { e, j, x, essai };
};
const RIEN = { code: null, refus_compter: null, plafond: false, tranchee: false };
const codes = (j) => j.raisons.map((r) => r.code);

test('dépense sans facture, logement inconnu : peut être tranchée ; aucun montant ni libellé dans la liste', () => {
  const { e, x, j } = un(); assert.deepEqual(e, { ligne: x.id, ...RIEN }); assert.doesNotMatch(JSON.stringify(j.sans_justificatif.examinees), /3490|ZORGLUB|lib /);
  assert.deepEqual(j.sans_justificatif.attente, { examinee: { nombre: 1, total: 3490 }, annulee: { nombre: 0, total: 0 }, autre: { nombre: 0, total: 0, raisons: {} } });
});

test('parts de carte : achat de l\'année tranchable ; achat de l\'année d\'avant examiné mais hors du compte d\'attente ; date illisible', () => {
  const l = L(1, -6000), a = U(l, { montant: -3000, date_achat: '2031-03-01' }, 1), b = U(l, { montant: -2000, date_achat: '2030-12-28' }, 2), c = U(l, { montant: -1000 }, 3), s = juste(J([l], [a, b, c]));
  assert.deepEqual(s.examinees.map((x) => [x.ligne, x.code]), [[a.id, null], [b.id, 'autre-annee'], [c.id, 'date-achat-illisible']]); assert.deepEqual(s.attente.examinee, { nombre: 2, total: 4000 });
});

test('dépense déjà tranchée : comptée, écartée ou refusée, elle reste dans la liste avec le même code', () => {
  const l = L(1, -3490), u = U(l);
  for (const d of [{}, { choix: 'ne-pas-compter' }, { nature: 'autre' }]) { const s = juste(J([l], [u], { [u.id]: D(u, d) })); assert.deepEqual(s.examinees, [{ ligne: u.id, ...RIEN, tranchee: true }]); assert.equal(s.attente.examinee.nombre, d.nature ? 1 : 0); }
});

test('plafond des petites fournitures : seules les natures à plafond sont interdites', () => {
  assert.equal(un({ m: -PLAFOND }).e.plafond, false); const r = un({ m: -PLAFOND - 1 }); assert.deepEqual([r.e.plafond, r.e.refus_compter], [true, null]);
  assert.equal(r.essai({ nature: 'fournitures' }), 'a-immobiliser-possible'); assert.equal(r.essai({ nature: 'internet' }), null);
});

test('« compter » impossible d\'avance : raison dite, « ne pas compter » reste permis', () => {
  const dette = [{ journal: 'OD', date: '2031-12-31', piece: 'x', source: 'dette', lib: 'x', lignes: [{ compte: '606300', debit: 3490, credit: 0 }, { compte: '401000', debit: 0, credit: 3490 }] }];
  for (const [o, code] of [[{ u: { regle: IMPOT } }, 'nature-contraire'], [{ u: { regle: PRET } }, 'nature-contraire'], [{ libelles: { 'A|r1|1#0': 'TRESOR PUBLIC' } }, 'nature-contraire'], [{ libelles: { 'A|r1|1#0': 'VIR TAXE DE SEJOUR' } }, 'nature-contraire'], [{ u: { bien: 'Bien Deux' } }, 'part-privee'], [{ biensQuotePart: null }, 'part-privee'], [{ od: dette }, 'deja-en-charge-possible'],
    [{ u: { bien: 'commun' } }, 'logement-a-dire'], [{ u: { bien: 'zorglub' } }, 'logement-a-dire'], [{ biensConnus: null }, 'logement-a-dire']]) {
    if (o.libelles) { const l = L(1, -3490), u = U(l); assert.equal(juste(J([l], [u], null, o)).examinees[0].refus_compter, code); continue; }
    const { e } = un(o); assert.equal(e.code, null, code); assert.equal(e.refus_compter, code);
  }
});

test('choix impossible : remboursement, papier possible, recherche absente ou en double, libellé absent', () => {
  const c = L(2, 3490, { date: '2031-04-10' });
  for (const [o, code] of [[{ avec: [{ l: c, u: U(c) }] }, 'remboursement-possible'], [{ v: { pieces: ['p1'] } }, 'papier-possible'], [{ v: null }, 'recherche-a-refaire'], [{ libelles: {} }, 'libelle-absent']]) { const { e } = un(o); assert.equal(e.code, code); assert.equal(e.refus_compter, null); }
  const l = L(1, -3490), u = U(l); assert.equal(juste(J([l], [u], null, { verdicts: parLigne([V(u), V(u)]) })).examinees[0].code, 'recherche-a-refaire');
});

test('ligne présente deux fois à l\'identique : une seule fois dans la liste, jamais tranchable', () => {
  const l = L(1, -3490), u = U(l), s = juste(J([l, { ...l }], [u])); assert.deepEqual(s.examinees.map((x) => x.code), ['ligne-inconnue']);
});

test('compte d\'attente : autres causes comptées avec leur raison ; achat annulé à part', () => {
  const ls = [L(1, -100), L(2, -200), L(3, -300), L(4, -400), L(5, -500), L(6, 500, { date: '2031-03-12' })], us = [U(ls[0]), U(ls[1], { type: 'zorglub' }), U(ls[2], { regle: 'pret-x', type: 'pret' }), U(ls[3], { statut: 'piece-reliee', pieces: ['absente'] }), U(ls[4], { statut: 'annulee' }), U(ls[5], { statut: 'annulee' })];
  us[2].statut = 'classee'; us[1].statut = 'classee';
  const verdicts = parLigne([V(us[0]), V(us[3], { verdict: 'reliee', pieces: ['absente'] }), V(us[4], { verdict: 'annule', contrepartie: us[5].id }), V(us[5], { verdict: 'annule', contrepartie: us[4].id })]), a = juste(J(ls, us, null, { verdicts })).attente;
  assert.deepEqual(a.examinee, { nombre: 1, total: 100 }); assert.deepEqual(a.annulee, { nombre: 1, total: 500 }); assert.equal(a.autre.nombre, 3); assert.equal(a.autre.total, 900); assert.equal(Object.keys(a.autre.raisons).length, 3 - (Object.values(a.autre.raisons).includes(2) ? 1 : 0));
  const l = L(1, -5000), s = juste(J([l], [U(l, { montant: -3000, date_achat: '2031-03-01' }, 1)])); assert.equal(s.attente.autre.total, 5000, 'détail de carte illisible'); assert.deepEqual(s.examinees, []);
});

test('trois chiffres : prouvé (preuve ou facture reliée), sans justificatif et à prouver font la classe 6 ; avoir déduit', () => {
  const ls = [L(1, -3490), L(2, -7000), L(3, -900)], us = [U(ls[0]), U(ls[1], { regle: 'charge', type: 'lmnp', pcg: '614000', statut: 'classee', bien: 'b1' }), U(ls[2], { regle: 'charge', type: 'lmnp', pcg: '614000', statut: 'classee', bien: 'b1' })];
  const o = (source, compte, debit, credit, statut) => ({ journal: 'OD', date: '2031-12-31', piece: 'x', source, lib: 'x', lignes: [{ compte, debit, credit, statut }, { compte: '213000', debit: credit, credit: debit, statut: 'prouve' }] });
  const od = [o('dot', '681120', 10000, 0, 'prouve'), o('avoir', '614000', 0, 250, 'prouve'), o('int', '661160', 333, 0, 'a-prouver')], verdicts = parLigne([V(us[0]), V(us[1], { verdict: 'reliee', montant_ocr: false, pieces: ['p'], biens: ['b1'] }), V(us[2])]);
  const s = juste(J(ls, us, { [us[0].id]: D(us[0]) }, { od, verdicts })); assert.deepEqual(s.charges, { prouve: 7000 + 10000 - 250, sans_justificatif: 3490, a_prouver: 900 + 333, total: 21473 });
});

test('aucune dépense « pièce attendue » : liste vide, chiffres calculés ; avoir seul : chiffre négatif', () => {
  const l = L(1, -700), s = juste(J([l], [U(l, { regle: 'charge', type: 'lmnp', pcg: '614000', statut: 'classee' })])); assert.deepEqual(s.examinees, []); assert.equal(s.charges.a_prouver, 700); assert.equal(s.code, undefined);
  const od = [{ journal: 'OD', date: '2031-12-31', piece: 'x', source: 'av', lib: 'x', lignes: [{ compte: '614000', debit: 0, credit: 900, statut: 'a-prouver' }, { compte: '213000', debit: 900, credit: 0 }] }]; assert.equal(juste(J([l], [U(l, { regle: 'charge', type: 'lmnp', pcg: '614000', statut: 'classee' })], null, { od })).charges.a_prouver, -200);
});

test('réglages sans bloc sans_justificatif : liste absente et dite, écritures et chiffres inchangés', () => {
  const l = L(1, -3490), u = U(l), a = J([l], [u]), b = J([l], [u], null, { cfg: { sans_justificatif: undefined } }), s = juste(b);
  assert.equal(s.examinees, null); assert.equal(s.code, 'reglages-absents'); assert.equal(s.attente.autre.total, 3490); assert.deepEqual(b.ecritures, a.ecritures); assert.deepEqual(b.balance, a.balance); assert.deepEqual(b.raisons, a.raisons);
});

test('facture reliée depuis la décision : hors de la liste, décision refusée « papier-retrouve »', () => {
  const l = L(1, -3490), u = U(l, { statut: 'piece-reliee', pieces: ['p1'] }), s = juste(J([l], [u], { [u.id]: D(u) }, { verdicts: parLigne([V(u, { verdict: 'reliee', pieces: ['p1'] })]) })); assert.deepEqual(s.examinees, []); assert.deepEqual(s.refusees.map((x) => x.code), ['papier-retrouve']);
});

test('chiffres faux ou statut inconnu : aucun chiffre rendu, code dit', () => {
  const ecritures = [{ source: 'A|r|1', lignes: [{ compte: '606300', debit: 100, credit: 0, statut: 'a-prouver' }] }, { source: 'z', lignes: [{ compte: '614000', debit: 50, credit: 0, statut: 'reliee' }, { compte: ATTENTE, debit: 30, credit: 0, statut: 'a-prouver', raison: 'r' }] }];
  const balance = { 606300: { solde: 100 }, 614000: { solde: 50 }, [ATTENTE]: { solde: 30, debit: 30 } }, comptees = [{ source: 'A|r|1#0', montant: 100 }];
  assert.deepEqual(chargesParStatut({ ecritures, balance, comptees, total: 100 }), { prouve: 50, sans_justificatif: 100, a_prouver: 0, total: 150 });
  for (const o of [{ comptees: [] }, { total: 90 }, { balance: { ...balance, 614000: { solde: 51 } } }, { ecritures: [...ecritures, { source: 'q', lignes: [{ compte: '606300', debit: 0, credit: 0, statut: 'zorglub' }] }] }]) assert.equal(chargesParStatut({ ecritures, balance, comptees, total: 100, ...o }), null);
  assert.equal(attenteParCause({ ecritures, balance, compte: ATTENTE, examinees: [] }).autre.total, 30); assert.equal(attenteParCause({ ecritures, balance: { [ATTENTE]: { debit: 31 } }, compte: ATTENTE, examinees: [] }), null);
  for (const c of ['attente-incoherente', 'charges-incoherentes']) assert.ok(RAISONS.includes(c), c);
  const l = L(1, -700), od = [{ journal: 'OD', date: '2031-12-31', piece: 'x', source: 'z', lib: 'x', lignes: [{ compte: '614000', debit: 5, credit: 0, statut: 'zorglub' }, { compte: '213000', debit: 0, credit: 5 }] }], j = J([l], [U(l)], null, { od }); assert.equal(j.sans_justificatif.charges, null); assert.ok(codes(j).includes('charges-incoherentes'));
});

test('deux parts d\'un même paiement de carte ne se confondent pas ; crédit absent de la liste ; code d\'abord, sans refus de compter', () => {
  const l = L(1, -5000), a = U(l, { montant: -3000, date_achat: '2031-03-01' }, 1), b = U(l, { montant: -2000, date_achat: '2031-03-01', statut: 'classee', type: 'zorglub' }, 2), s = juste(J([l], [a, b]));
  assert.deepEqual(s.examinees.map((x) => x.ligne), [a.id]); assert.deepEqual([s.attente.examinee.total, s.attente.autre.total], [3000, 2000]);
  const c = L(1, 3490); assert.deepEqual(juste(J([c], [U(c)])).examinees, []);
  const { e } = un({ u: { regle: IMPOT }, v: { pieces: ['p1'] } }); assert.deepEqual([e.code, e.refus_compter], ['papier-possible', null]);
});

// branchement sur la base
const S1 = 'a'.repeat(64);
async function base(libelle = 'ZORGLUB') {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  const l = { compte: 'A', releve: S1, rang: 1, date: '2031-03-10', montant: -3490, libelle: 'ZORGLUB' }, u = U(l), vs = [V(u)];
  const jeu = async (mot, valeur) => { const c = cleJeu(mot, AN, valeur); await faits.ajouter([[c, valeur], [cleFin(mot, AN, new Date('2026-01-02T01:00:00.000Z')), { jeu: c, version_code: 'x' }]]); };
  const ranger = async (maj, lib = libelle) => { await depot.etatEcrire(`base-banque:${AN}`, { maj, lignes: [{ id: u.id, libelle: lib }] }); await depot.etatEcrire(`base-liens:${AN}`, { maj, liens: [] }); await depot.etatEcrire(`base-verdicts:${AN}`, { maj, banque_maj: maj, version: VERSION_VERDICTS, verdicts: vs }); };
  await ranger('2031-12-31T01:00:00.000Z');
  await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(vs), lignes: [u] });
  await jeu('releves', { complet: true, comptes: [{ compte: 'a-courant', banque: 'A', solde_ouverture: 10000, solde_31_12: 6510, releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: '2031-01-01', au: '2031-12-31', ancien: 10000, nouveau: 6510 }] }] });
  const lancer = (o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: [l] }), porte: async () => {}, cfgClassement: CFGC, cfg: CFG, biensConnus: BIENS, ...o });
  return { depot, u, lancer, ranger, lu: () => depot.etatLire(CLES(AN)[0]) };
}

test('base : liste et chiffres rangés avec le journal ; même contenu à une nouvelle date = rien d\'écrit ; libellé changé = recalculé', async () => {
  const b = await base(), r = await b.lancer(); assert.equal(r.ok, true); const j = await b.lu(); assert.deepEqual(j.journal.sans_justificatif.examinees, [{ ligne: b.u.id, ...RIEN }]); assert.match(j.sources.lignes_sha, /^[0-9a-f]{64}$/); assert.doesNotMatch(JSON.stringify([r, j.sources]), /ZORGLUB|"maj"|2031-12-31T/);
  await b.ranger('2032-01-01T01:00:00.000Z'); assert.equal((await b.lancer()).deja, true); assert.equal((await b.lu()).maj, j.maj);
  await b.ranger('2032-01-02T01:00:00.000Z', 'AUTRE'); assert.equal((await b.lancer()).deja, false); assert.notEqual((await b.lu()).sources.lignes_sha, j.sources.lignes_sha);
});

test('base : lecture ratée = rien d\'écrit ; décisions illisibles = arrêt dit, aucun chiffre', async () => {
  const b = await base(), lire = b.depot.etatLire.bind(b.depot); b.depot.etatPlusieurs = undefined; b.depot.etatLire = async (k) => { if (k === `base-banque:${AN}`) throw new Error('saturé'); return lire(k); }; assert.equal((await b.lancer()).code, 'lecture-ratee'); assert.equal(await lire(CLES(AN)[0]), null);
  const c = await base(); await c.depot.etatEcrire(CLE_DECISIONS(AN), { version: `${VERSION_DECISIONS}x`, decisions: {} }); assert.equal((await c.lancer()).code, 'decisions-illisibles'); assert.equal((await c.lu()).journal, undefined);
});

test('exploitant : une dépense écartée quitte l\'attente sans entrer dans les charges', () => {
  const l = L(1, -3490), u = U(l), j = J([l], [u], { [u.id]: D(u, { choix: 'ne-pas-compter' }) }), s = juste(j); assert.equal(j.balance[EXPLOITANT].debit, 3490); assert.deepEqual(s.charges, { prouve: 0, sans_justificatif: 0, a_prouver: 0, total: 0 });
});
