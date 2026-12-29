// Lot a-part-1 (29/12/2026) : dépenses sans papier mises à part d'un seul accord (108900, rien déduit). Écrit avant la relecture ; un essai
// au moins par cas et par panne de docs/lancements/LOT-a-part-1.json. Lignes, biens, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { VERSION_DECISIONS, VERSION_MISES_A_PART, erreursNonRattache, lireMisesAPart } from '../compta/preuves/sans-justificatif.js';
import { LIMITES, TOTAUX_NON_SURS, depensesATrancher } from '../compta/preuves/sans-justificatif-liste.js';
import { intituleDe } from '../compta/faits/grand-livre.js';
import { CLES, CLE_DECISIONS, CLE_MISES_A_PART, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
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
/** une dépense de 34,90 € : { j, x : jambe, s : sans_justificatif } */
const un = (d = {}, o = {}, { m = -3490, u = {}, l = {}, avec = [], v = null } = {}) => {
  const li = L(1, m, l), un1 = U(li, u), autres = avec.map((x) => x.u), us = [un1, ...autres];
  const j = J([li, ...avec.map((x) => x.l)], us, d === null ? null : { [un1.id]: D(un1, d) }, { ...(v ? { verdicts: parLigne([V(un1, v), ...autres.map((y) => V(y))]) } : {}), ...o });
  return { j, x: jambe(j, li), s: j.sans_justificatif, id: un1.id };
};
const APART = '108900';
const P = (u, o = {}) => ({ ligne: u.id, compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `L ${u.id}`, ...o });
/** la clé telle que rangée en base, sur l'accord écrit */
const LISTE = (lignes, accord = {}) => ({ version: VERSION_MISES_A_PART, accord: { le: '2032-01-02T10:00:00.000Z', question: 'Mettre à part ?', reponse: 'Oui', nombre: lignes.length, total: lignes.reduce((s, x) => s - x.montant, 0), ...accord }, lignes });
const partDe = (us, o = {}) => ({ aPart: lireMisesAPart(LISTE(us.map((u) => P(u, o))), AN) });
/** une dépense de 34,90 € de la liste */
const une = ({ p = {}, u = {}, l = {}, v = null, d = null, avec = [], o = {} } = {}) => {
  const li = L(1, -3490, l), a = U(li, u), autres = avec.map((x) => x.u), us = [a, ...autres];
  const j = J([li, ...avec.map((x) => x.l)], us, d ? { [a.id]: D(a, d) } : null, { ...partDe([a], p), ...(v ? { verdicts: parLigne([V(a, v), ...autres.map((y) => V(y))]) } : {}), ...o });
  return { j, x: jambe(j, li), s: j.sans_justificatif, id: a.id };
};
const refusee = (r, code, num = ATTENTE) => { assert.deepEqual(r.s.a_part.refusees, [{ ligne: r.id, code }]); assert.deepEqual([r.s.a_part.nombre, r.s.a_part.total], [0, 0]); assert.ok(!r.s.non_comptees.some((x) => x.a_part)); assert.equal(r.j.balance[APART], undefined); assert.equal(r.x.compte, num); };

test('dépense de la liste : débit du 108900 à la date de la banque, à prouver, jamais une charge ; l\'attente baisse d\'autant', () => {
  const l = L(1, -3490), u = U(l), sans = J([l], [u], null), r = une(), e = r.j.ecritures.find((x) => x.source === cle(l));
  assert.deepEqual([r.x.compte, r.x.debit, r.x.credit, r.x.statut, e.date], [APART, 3490, 0, 'a-prouver', '2031-03-10']); assert.match(r.x.raison, /^non rattaché, à prouver/);
  assert.equal(sans.balance[ATTENTE].solde, 3490); assert.equal(r.j.balance[ATTENTE], undefined); assert.equal(r.j.balance[APART].solde, 3490); assert.equal(r.j.balance[APART].statut, 'a-prouver');
  assert.ok(!Object.keys(r.j.balance).some((c) => /^[67]/.test(c)));
  assert.deepEqual(r.s.non_comptees, [{ source: r.id, montant: 3490, a_part: true }]); assert.deepEqual(r.s.a_part, { accord: { le: '2032-01-02T10:00:00.000Z', nombre: 1, total: 3490 }, nombre: 1, total: 3490, refusees: [] });
  assert.deepEqual([r.s.comptees, r.s.total, r.s.refusees], [[], 0, []]);
});

test('part de carte : à sa date d\'achat, l\'autre part reste au compte d\'attente ; achat de l\'année d\'avant : jamais au 108900', () => {
  const l = L(1, -5000), faire = (date_achat) => { const a = U(l, { montant: -3000, date_achat }, 1), b = U(l, { montant: -2000, date_achat: '2031-03-02' }, 2); return { a, b, j: J([l], [a, b], null, partDe([a])) }; };
  const { a, b, j } = faire('2031-03-01'), e = j.ecritures.find((x) => x.source === a.id);
  assert.equal(e.date, '2031-03-01'); assert.equal(e.lignes[1].compte, APART); assert.equal(j.ecritures.find((x) => x.source === b.id).lignes[1].compte, ATTENTE); assert.equal(j.balance[APART].solde, 3000);
  const r = faire('2030-12-28'); assert.deepEqual(r.j.sans_justificatif.a_part.refusees, [{ ligne: r.a.id, code: 'autre-annee' }]); assert.equal(r.j.balance[APART], undefined); assert.equal(r.j.ecritures.find((x) => x.source === r.a.id).lignes[1].compte, EXPLOITANT);
});

test('papier relié, cité ou rapprochement non fait : la ligne ne va jamais au 108900 et le refus est dit', () => {
  refusee(une({ v: { pieces: ['x'] } }), 'papier-possible'); refusee(une({ o: { verdicts: { ok: false } } }), 'recherche-a-refaire');
  const r = une({ u: { statut: 'piece-reliee' }, v: { verdict: 'reliee', pieces: ['x'] } }); assert.deepEqual(r.s.a_part.refusees, [{ ligne: r.id, code: 'papier-retrouve' }]); assert.equal(r.j.balance[APART], undefined);
});

test('ligne changée depuis l\'accord (libellé, montant, date, compte, date d\'achat) : refusée, reste au compte d\'attente', () => {
  for (const p of [{ libelle: 'autre' }, { montant: -3491 }, { date: '2031-03-11' }, { compte: 'B' }, { date_achat: '2031-03-09' }]) refusee(une({ p }), 'ligne-changee');
});

test('choix personnel sur la même ligne : il passe avant, accepté ou refusé, et la mise à part est dite écartée', () => {
  const oui = une({ d: {} }); assert.equal(oui.x.compte, '606300'); assert.deepEqual(oui.s.a_part.refusees, [{ ligne: oui.id, code: 'choix-de-l-utilisateur' }]); assert.equal(oui.s.comptees.length, 1); assert.deepEqual(oui.s.non_comptees, []);
  const non = une({ d: { choix: 'ne-pas-compter' } }); assert.equal(non.x.compte, EXPLOITANT); assert.deepEqual(non.s.non_comptees, [{ source: non.id, montant: 3490 }]);
  const ko = une({ d: { annee_charge: 2030 } }); refusee(ko, 'choix-de-l-utilisateur'); assert.deepEqual(ko.s.refusees, [{ ligne: ko.id, code: 'autre-annee' }]);
});

test('crédit du même montant après la dépense : remboursement possible, reste au compte d\'attente ; crédit d\'avant : sans effet', () => {
  const c = (date) => { const l = L(2, 3490, { date }); return { l, u: U(l) }; };
  refusee(une({ avec: [c('2031-03-20')] }), 'remboursement-possible'); assert.equal(une({ avec: [c('2031-03-01')] }).x.compte, APART);
});

test('entrée d\'argent, ligne rangée par une règle, ligne absente du relevé : jamais mises à part', () => {
  assert.equal(lireMisesAPart(LISTE([P(U(L(1, 3490)))]), AN).ok, false, 'une recette rend la liste illisible');
  const l = L(1, -3490), u = U(l, { regle: 'charge', type: 'lmnp', statut: 'a-prouver', bien: 'b1' }), r = J([l], [u], null, partDe([u])); assert.deepEqual(r.sans_justificatif.a_part.refusees, [{ ligne: u.id, code: 'sans-objet' }]); assert.equal(r.balance[APART], undefined);
  const p = J([l], [U(l, { regle: 'perso', type: 'perso', statut: 'perso' })], null, partDe([u])); assert.equal(p.balance[APART], undefined); assert.equal(p.sans_justificatif.a_part.refusees.length, 1);
  const perdue = J([l], [U(l)], null, partDe([U(L(9, -100))])); assert.deepEqual(perdue.sans_justificatif.a_part.refusees.map((x) => x.code), ['ligne-inconnue']); assert.equal(perdue.balance[ATTENTE].solde, 3490);
});

test('deux dépenses pareilles le même jour, une seule dans la liste : seule sa référence de banque est mise à part', () => {
  const a = L(1, -3490, { libelle: 'X' }), b = L(2, -3490, { libelle: 'X' }), j = J([a, b], [U(a), U(b)], null, partDe([U(b)]));
  assert.equal(jambe(j, a).compte, ATTENTE); assert.equal(jambe(j, b).compte, APART); assert.equal(j.sans_justificatif.a_part.nombre, 1);
});

test('ligne qui règle une facture de l\'exercice précédent : son règlement passe avant la mise à part', () => {
  const l = L(1, -3490), u = U(l), dettesAvant = { etat: 'lue', lignes: new Map([[u.id, { compte: '401000', raison: 'règle une dette', cause: 'cause-inconnue', sort: 'reglee' }]]), attente: new Map(), doutes: new Map(), montants: [], dettes: [], jusquau: `${AN}-01-31` };
  const j = J([l], [u], null, { ...partDe([u]), dettesAvant }); assert.equal(jambe(j, l).compte, '401000'); assert.deepEqual(j.sans_justificatif.a_part.refusees, [{ ligne: u.id, code: 'deja-en-charge-possible' }]);
});

test('sans liste : journal identique au champ près, aucun champ ni compte de plus', () => {
  const l = L(1, -3490), a = J([l], [U(l)], null), b = J([l], [U(l)], null, { aPart: lireMisesAPart(undefined, AN) }); assert.deepEqual(b, a); assert.equal(Object.hasOwn(a.sans_justificatif, 'a_part'), false); assert.doesNotMatch(JSON.stringify(a), /108900|a_part/);
});

test('liste d\'une autre forme, en double, nombre ou total différent de l\'accord : illisible en entier, rien mis à part', () => {
  const u = U(L(1, -3490)), p = P(u), bon = LISTE([p]); assert.equal(lireMisesAPart(bon, AN).ok, true); assert.equal(lireMisesAPart(null, AN), null);
  const faux = [{}, [], 'x', { ...bon, version: 'autre' }, LISTE([]), LISTE([p, p]), LISTE([p], { nombre: 2 }), LISTE([p], { total: 3489 }), LISTE([p], { le: 'hier' }), LISTE([p], { reponse: ' ' }), LISTE([p], { question: undefined }), ...[{ date: '2030-12-31' }, { date: 'x' }, { date_achat: undefined }, { montant: -34.9 }, { montant: 0 }, { libelle: null }, { ligne: 'A|r1|1' }, { compte: '' }].map((o) => LISTE([{ ...p, ...o }]))];
  for (const v of faux) assert.deepEqual(lireMisesAPart(v, AN), { ok: false }, JSON.stringify(v));
  const l = L(1, -3490), j = J([l], [u], null, { aPart: { ok: false } }); assert.equal(jambe(j, l).compte, ATTENTE); assert.ok(j.raisons.some((x) => x.code === 'non-rattache-illisible')); assert.equal(Object.hasOwn(j.sans_justificatif, 'a_part'), false);
  assert.ok(RAISONS.includes('non-rattache-illisible')); assert.ok(!TOTAUX_NON_SURS.includes('non-rattache-illisible'), 'les totaux restent justes');
});

test('réglage : compte 108xxx distinct du compte de l\'exploitant, avec intitulé ; absent = refus dit, rien mis à part', () => {
  assert.deepEqual(erreursNonRattache(CFG0), []); assert.equal(CFG0.non_rattache.compte, APART); assert.equal(intituleDe(APART), CFG0.non_rattache.lib);
  for (const x of [null, {}, { compte: '108000', lib: 'x' }, { compte: '471900', lib: 'x' }, { compte: '10890', lib: 'x' }, { compte: APART, lib: ' ' }]) assert.equal(erreursNonRattache({ ...CFG0, non_rattache: x }).length, 1);
  refusee(une({ o: { cfg: { non_rattache: undefined } } }), 'reglages-absents');
});

test('comparaison au cabinet : 108900 relu au 108000, mêmes comptes et mêmes écarts que si la dépense y était', () => {
  const F = (compte, m) => ({ cle: `k${compte}${m}`, journal: 'OD', ecriture: 'e1', date: '2031-03-10', compte, debit: Math.max(m, 0), credit: Math.max(-m, 0) }), fec = [F('614000', 700), F('108000', -700)];
  const c = (r) => comparerFec({ an: AN, cfg: CFG, journal: r.j, fec, causes: null, biensQuotePart: [] }), a = c(une()), b = c(une({ d: { choix: 'ne-pas-compter' } }));
  assert.equal(a.erreur, undefined); assert.ok(!a.comptes.some((x) => x.compte === APART)); assert.deepEqual(a.comptes.map((x) => [x.compte, x.appli, x.ecart, x.etat]), b.comptes.map((x) => [x.compte, x.appli, x.ecart, x.etat])); assert.equal(a.compteurs.ecritures_retirees, b.compteurs.ecritures_retirees);
});

test('validation : la ligne mise à part ne compte plus dans les lignes à prouver ni au compte d\'attente, et reste « à prouver »', () => {
  const l = L(1, -3490), sans = J([l], [U(l)], null), r = une(), n = (j, code) => { const x = j.raisons.find((y) => y.code === code); return x ? x.nombre ?? 1 : 0; };
  assert.equal(n(sans, 'attente-non-soldee'), 1); assert.equal(n(r.j, 'attente-non-soldee'), 0); assert.equal(n(r.j, 'lignes-a-prouver'), n(sans, 'lignes-a-prouver') - 1); assert.equal(n(r.j, 'sans-justificatif'), 1); assert.equal(n(r.j, 'decisions-refusees'), 0);
  assert.equal(r.j.controles.a_prouver.length, sans.controles.a_prouver.length, 'toujours listée à prouver');
});

test('écran : une dépense mise à part n\'est plus posée comme question ; refusée, elle l\'est encore ; la clé est dite hors du « à jour »', () => {
  const liste = (r) => depensesATrancher({ examinees: r.s.examinees, jeu: { lignes: [U(L(1, -3490))] }, banque: [{ id: r.id, libelle: `L ${r.id}` }], verdicts: parLigne([]), decisions: {}, natures: [], recherches: null });
  assert.deepEqual(liste(une()), []); assert.equal(liste(une({ p: { libelle: 'autre' } })).length, 1); assert.ok(LIMITES.includes('mises-a-part'));
});

// branchement sur la base
const MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64);
async function base(decisions, libelle = 'ZORGLUB') {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  const l = { compte: 'A', releve: S1, rang: 1, date: '2031-03-10', montant: -3490, libelle: 'ZORGLUB' }, u = U(l), vs = [V(u)];
  const jeu = async (mot, valeur) => { const c = cleJeu(mot, AN, valeur); await faits.ajouter([[c, valeur], [cleFin(mot, AN, new Date('2026-01-02T01:00:00.000Z')), { jeu: c, version_code: 'x' }]]); };
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [{ id: u.id, libelle }] }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] }); await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: vs });
  await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(vs), lignes: [u] });
  await jeu('releves', { complet: true, comptes: [{ compte: 'a-courant', banque: 'A', solde_ouverture: 10000, solde_31_12: 6510, releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: '2031-01-01', au: '2031-12-31', ancien: 10000, nouveau: 6510 }] }] });
  if (decisions !== undefined) await depot.etatEcrire(CLE_DECISIONS(AN), typeof decisions === 'function' ? decisions(u) : decisions);
  const lancer = (o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: [l] }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, biensConnus: BIENS, ...o });
  return { depot, u, lancer, lu: () => Promise.all(CLES(AN).map((c) => depot.etatLire(c))) };
}
const enBase = (u, o = {}) => LISTE([P(u, { libelle: 'ZORGLUB', ...o })]);

test('base : liste lue, journal rangé, réponse en codes seuls ; jamais écrite par le calcul ; retirée = la ligne revient au compte d\'attente', async () => {
  const b = await base(), v = enBase(b.u); await b.lancer(); const [j0] = await b.lu(); assert.equal(Object.hasOwn(j0.sources, 'non_rattache_sha'), false); assert.equal(await b.depot.etatLire(CLE_MISES_A_PART(AN)), null);
  await b.depot.etatEcrire(CLE_MISES_A_PART(AN), v); const r = await b.lancer(), [j] = await b.lu(); assert.equal(r.ok, true); assert.equal(r.deja, false); assert.equal(j.journal.balance[APART].solde, 3490); assert.match(j.sources.non_rattache_sha, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(r), /3490|ZORGLUB|108900/); assert.deepEqual(await b.depot.etatLire(CLE_MISES_A_PART(AN)), v); assert.equal((await b.lancer()).deja, true);
  await b.depot.etatEcrire(CLE_MISES_A_PART(AN), null); await b.lancer(); const [k] = await b.lu(); assert.equal(k.journal.balance[ATTENTE].solde, 3490); assert.equal(k.journal.balance[APART], undefined);
});

test('base : liste illisible = code au journal, ligne au compte d\'attente ; changée pendant le calcul ou lecture ratée = rien d\'écrit', async () => {
  const b = await base(); await b.depot.etatEcrire(CLE_MISES_A_PART(AN), { version: 'autre' }); const r = await b.lancer(); assert.equal(r.ok, true); assert.ok(r.raisons.some((x) => x.code === 'non-rattache-illisible')); assert.equal((await b.lu())[0].journal.balance[ATTENTE].solde, 3490);
  const c = await base(); assert.equal((await c.lancer({ porte: async () => { await c.depot.etatEcrire(CLE_MISES_A_PART(AN), enBase(c.u)); } })).code, 'entrees-changees'); assert.deepEqual(await c.lu(), [null, null, null]);
  const e = await base(), lire = e.depot.etatLire.bind(e.depot); e.depot.etatPlusieurs = async () => { throw new Error('saturé'); }; e.depot.etatLire = async (k) => { if (k === CLE_MISES_A_PART(AN)) throw new Error('saturé'); return lire(k); };
  assert.equal((await e.lancer()).code, 'lecture-ratee'); assert.deepEqual(await Promise.all(CLES(AN).map(lire)), [null, null, null]);
});
