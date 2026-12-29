// Lot attente-restes-1 (29/12/2026) : papier au même montant sans lien prouvé, même montant parti puis revenu, entrée dont la nature est lue. Un essai au
// moins par cas et par panne de docs/lancements/LOT-attente-restes-1.json. Lignes, montants et identifiants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { AVANT_NON_VERIFIE, CAUTION_NON_VERIFIEE, CHARGES_A_REVOIR, CONDITIONS_PLACE, CONSTATS, ENTREES, NON_VERIFIE, RENDU_APRES, VERSION_PAPIERS_LUS, jugerPapiersLus, lirePapiersLus } from '../compta/preuves/papiers-lus.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { VERSION_PAYPAL_BANQUE } from '../compta/faits/paypal-banque.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp, RECETTES = req('../config/plan-comptable-lmnp.json').recettes;
const AN = 2031, ATTENTE = '471000', DELAI = CFG0.comptes_pieces.delai_remboursement_jours, [NOM] = Object.keys(RECETTES), LOYER = String(RECETTES[NOM].compte);
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', categorie: { type: 'piece' } }, { id: 'interne', categorie: { type: 'interne' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] };
const BIENS = [{ id: 'b1', nom: NOM, nomCourt: NOM, type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }]; // inventé
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-06-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, o = {}, part = 0) => ({ id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', verdict: 'a-prouver', journal_ok: true, pieces: [], ...o });
const V = (u, o = {}) => ({ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...o });
const parLigne = (vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
const base = (u) => ({ ligne: u.id, compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `L ${u.id}`, papier: 'mails, dossiers et scans lus', pieces: [] });
const vue = (u) => ({ ligne: u.id, date: u.date, montant: u.montant }), id0 = (l) => vue({ ...l, id: `${cle(l)}#0` });
/** lignes de la liste : papier au même montant, retour, papier absent, loyer direct, place de parking */
const LIEN = (u, o = {}) => ({ ...base(u), constat: 'lien-non-prouve', papier_montant: -u.montant, ...o });
const RETOUR = (u, a, o = {}) => ({ ...base(u), constat: 'retour-non-prouve', autre: a, ...o });
const ABSENT = (u) => ({ ...base(u), constat: 'papier-absent' });
const DIRECT = (u, o = {}) => ({ ...base(u), nature: 'loyer-direct', bien: 'b1', ...o });
const OUI = Object.fromEntries(CONDITIONS_PLACE.map((c) => [c, true])), PLACE = (u, o = {}) => ({ ...base(u), nature: 'autre-activite', conditions: OUI, ...o });
const LISTE = (o) => ({ version: VERSION_PAPIERS_LUS, lu_le: '2032-01-02', lignes: [], ...o });
const lire = (o) => lirePapiersLus(LISTE(o), AN).ok;
/** journal : banque, unités (null = ligne de l'exercice suivant), liste */
const J = (banque, us, liste, { vs = us.map((u) => V(u, { pieces: u.pieces })), ...o } = {}) => journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: [], verdicts: parLigne(vs), libelles: Object.fromEntries(us.map((u) => [u.id, `L ${u.id}`])), papiersLus: liste && lirePapiersLus(LISTE(liste), AN), ...o });
const jambe = (j, l) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((x) => x.source === cle(l)); assert.equal(e.length, 1); return e[0].lignes.find((x) => !/^512/.test(x.compte)); };
const codes = (x) => (x.causes || []).map((c) => c.code), lus = (j) => j.sans_justificatif.papiers_lus, refus = (j) => lus(j).refusees;
const attend = (j, l, code, raison) => { const x = jambe(j, l); assert.deepEqual([x.compte, x.statut, codes(x), x.raison], [ATTENTE, 'a-prouver', [code], raison]); };
const RL = CONSTATS['lien-non-prouve'].sortie, RR = CONSTATS['retour-non-prouve'].sortie, RD = ENTREES['loyer-direct'], RA = ENTREES['autre-activite'];
const bilan = (o = {}) => Object.keys(CONSTATS).map((constat) => ({ constat, nombre: 0, debit: 0, credit: 0, ...o[constat] }));
const charges = (j) => Object.entries(j.balance).filter(([c]) => /^[67]/.test(c)).map(([c, b]) => [c, b.solde]);

test('papier au même montant, lien non prouvé : reste au compte d\'attente, à prouver, dans son propre total ; deux factures pour trois débits', () => {
  const ls = [1, 2, 3].map((r) => L(r, -1400, { date: `2031-06-1${r}` })), us = ls.map((l) => U(l, { pieces: ['f1#1', 'f2#1'] })), j = J(ls, us, { cherchees: us.map((u) => LIEN(u, { pieces: ['f1#1', 'f2#1'] })) }, { vs: us.map((u) => V(u, { pieces: ['f1#1', 'f2#1'] })) });
  assert.deepEqual(refus(j), []); for (const l of ls) attend(j, l, 'lien-non-prouve', RL);
  assert.deepEqual(lus(j).cherchees, bilan({ 'lien-non-prouve': { nombre: 3, debit: 4200 } })); assert.equal(lus(j).entrees, undefined); assert.deepEqual(charges(j), []);
  const f = L(1, -1400, { date: '2031-12-20' }), k = J([f], [U(f)], { cherchees: [LIEN(U(f))] }); attend(k, f, 'lien-non-prouve', `${RL} ; ${NON_VERIFIE}`);
});

test('lien non prouvé sur une entrée, sans montant de papier ou d\'un autre montant : liste refusée en entier ; papier cité non nommé : ligne refusée', () => {
  const u = U(L(1, -1400)), w = U(L(2, 1400));
  assert.equal(lire({ cherchees: [LIEN(u)] }), true);
  for (const x of [LIEN(w, { papier_montant: 1400 }), LIEN(w), LIEN(u, { papier_montant: undefined }), LIEN(u, { papier_montant: 1399 })]) assert.equal(lire({ cherchees: [x] }), false);
  const j = J([L(1, -1400)], [u], { cherchees: [LIEN(u)] }, { vs: [V(u, { pieces: ['f9#1'] })] }); assert.deepEqual(refus(j), [{ ligne: u.id, code: 'papier-possible' }]);
});

test('achat rendu un mois plus tard, aucun papier : les deux lignes au compte d\'attente, chacune nommant l\'autre, solde nul et résultat inchangé', () => {
  const d = L(1, -3700), c = L(2, 3700, { date: '2031-07-10' }), [ud, uc] = [U(d), U(c)], j = J([d, c], [ud, uc], { cherchees: [RETOUR(ud, vue(uc)), RETOUR(uc, vue(ud))] });
  assert.deepEqual(refus(j), []); attend(j, d, 'retour-non-prouve', RR); attend(j, c, 'retour-non-prouve', RR);
  assert.equal(j.balance[ATTENTE].solde, 0); assert.deepEqual(charges(j), []); assert.deepEqual(lus(j).cherchees, bilan({ 'retour-non-prouve': { nombre: 2, debit: 3700, credit: 3700 } }));
});

/** une entrée et la dépense qu'elle nomme, écrite ailleurs ou non */
const entree = (o = {}, { c = {}, avec = [], ...r } = {}) => { const d = L(1, -3700), e = L(2, 3700, { date: '2031-07-10' }), ud = U(d, o), ue = U(e), us = [ud, ue, ...avec.map((x) => U(x))]; return { d, e, ud, ue, j: J([d, e, ...avec], us, { cherchees: [RETOUR(ue, vue(ud), c)] }, r) }; };

test('entrée qui rend une dépense déjà mise à part ou chez l\'exploitant : admise, la dépense reste où elle est', () => {
  const u = U(L(1, -3700)), aPart = { ok: true, accord: '2032-01-03', lignes: new Map([[u.id, { ligne: u.id, compte: 'A', date: u.date, date_achat: null, montant: -3700, libelle: `L ${u.id}` }]]) }, tard = L(2, 3700, { date: '2031-10-20' }), ut = U(tard);
  const loin = J([L(1, -3700), tard], [u, ut], { cherchees: [RETOUR(ut, vue(u))] }, { aPart }); assert.deepEqual(refus(loin), []); attend(loin, tard, 'retour-non-prouve', RR); assert.equal(jambe(loin, L(1, -3700)).compte, String(CFG0.non_rattache.compte));
  // retour dans le délai : la mise à part est refusée comme avant ce lot, la dépense listée reste au compte d'attente avec sa raison
  const c = L(2, 3700, { date: '2031-07-10' }), uc = U(c), pres = J([L(1, -3700), c], [u, uc], { cherchees: [RETOUR(uc, vue(u)), RETOUR(u, vue(uc))] }, { aPart }); assert.deepEqual(refus(pres), []); attend(pres, L(1, -3700), 'retour-non-prouve', RR);
  const p = entree({ type: 'perso', statut: 'hors-lmnp' }); assert.deepEqual(refus(p.j), []); assert.equal(jambe(p.j, p.d).compte, CFG.exploitant);
  const choix = { [u.id]: { compte: 'A', date: u.date, date_achat: null, montant: -3700, libelle: `L ${u.id}`, choix: 'ne-pas-compter', le: '2032-01-02T10:00:00.000Z' } }; assert.deepEqual(refus(entree({}, { decisions: choix }).j), []);
});

test('la dépense nommée est en charge, reliée, ou comptée par l\'utilisateur : entrée refusée et dite', () => {
  const dit = (r, code = 'remboursement-possible') => assert.deepEqual(refus(r.j), [{ ligne: r.ue.id, code }]), u = U(L(1, -3700));
  dit(entree({ statut: 'classee', raison: null, type: 'lmnp', regle: 'charge', pcg: '614000', bien: 'b1' })); dit(entree({ statut: 'piece-reliee' })); dit(entree({ type: 'interne', regle: 'interne', statut: 'classee', raison: null }));
  dit(entree({}, { decisions: { [u.id]: { compte: 'A', date: u.date, date_achat: null, montant: -3700, libelle: `L ${u.id}`, choix: 'compter', le: '2032-01-02T10:00:00.000Z' } } }));
  dit(entree({}, { c: { autre: { ligne: 'A|r1|9#0', date: '2031-06-10', montant: -3700 } } }), 'ligne-inconnue'); dit(entree({}, { c: { autre: { ...vue(u), date: '2031-06-09' } } }), 'ligne-changee');
});

test('la dépense nommée règle une dette de l\'exercice précédent (compte 401) : refusée ; sans dette : admise', () => {
  const u = U(L(1, -3700)), e = U(L(2, 3700, { date: '2031-07-10' })), unites = new Map([[u.id, u], [e.id, e]]), juge = (reglees) => jugerPapiersLus({ an: AN, liste: lirePapiersLus(LISTE({ cherchees: [RETOUR(e, vue(u))] }), AN), unites, libelles: { [e.id]: `L ${e.id}` }, verdicts: parLigne([V(u), V(e)]), credits: [], delai: DELAI, doubles: new Set(), choisies: new Set(), reglees });
  assert.deepEqual(juge(null).refusees, []); assert.deepEqual(juge(new Map([[u.id, {}]])).refusees, [{ ligne: e.id, code: 'remboursement-possible' }]);
});

test('autre ligne du même montant dans le délai, dépense ou crédit, non nommée : refusée ; nommée telle quelle : admise ; hors du délai : sans effet', () => {
  const jour = (n, m, rang = 3) => L(rang, m, { date: new Date(Date.parse(n < 0 ? '2031-07-10' : '2031-06-10') + n * 864e5).toISOString().slice(0, 10) });
  const code = (x, c) => refus(entree({}, { avec: [x], ...(c ? { c } : {}) }).j).map((y) => y.code);
  assert.deepEqual(code(jour(-DELAI, -3700)), ['remboursement-possible']); assert.deepEqual(code(jour(-DELAI - 1, -3700)), []);
  assert.deepEqual(code(jour(DELAI, 3700)), ['remboursement-possible']); assert.deepEqual(code(jour(DELAI + 1, 3700)), []); assert.deepEqual(code(jour(-5, -3701)), []);
  for (const x of [jour(-5, -3700), jour(40, 3700)]) { assert.deepEqual(code(x, { autres_vues: [id0(x)] }), []); assert.deepEqual(code(x, { autres_vues: [{ ...id0(x), date: '2031-06-11' }] }), ['remboursement-possible']); }
});

test('dépense qui nomme son retour : un second crédit du même montant la refuse ; crédit en recette, relié ou qui annule une autre sortie : refusée', () => {
  const d = L(1, -3700), c = L(2, 3700, { date: '2031-07-10' }), k = L(3, 3700, { date: '2031-07-20' }), z = L(4, -3700, { date: '2031-07-01' }), [ud, uc, uk, uz] = [d, c, k, z].map((l) => U(l));
  const code = (ls, us, o = {}, r = {}) => refus(J(ls, us, { cherchees: [RETOUR(ud, vue(uc), r)], ...o })).filter((x) => x.ligne === ud.id).map((x) => x.code), NON = ['remboursement-possible'];
  assert.deepEqual(code([d, c], [ud, uc]), []); assert.deepEqual(code([d, c, k], [ud, uc, uk]), NON); assert.deepEqual(code([d, c, k], [ud, uc, uk], {}, { autres_vues: [vue(uk)] }), []);
  assert.deepEqual(code([d, c], [ud, U(c, { statut: 'piece-reliee' })]), NON); assert.deepEqual(code([d, c], [ud, U(c, { statut: 'annulee' })]), NON);
  assert.deepEqual(code([d, c], [ud, uc], { entrees: [DIRECT(uc)] }), NON);
  const paire = [{ ...base(uz), nature: 'hors-location' }, { ...base(uc), nature: 'hors-location', annule: uz.id }]; assert.deepEqual(code([d, c, z], [ud, uc, uz], { lignes: paire }, { autres_vues: [vue(uz)] }), NON);
});

test('taxe rendue en février suivant : crédit de la banque de l\'année suivante exigé tel quel ; « rendu après l\'exercice » seulement avec un papier ou un motif', () => {
  const d = L(1, -5200, { date: '2031-12-28' }), c = L(7, 5200, { date: '2032-02-20', releve: 'r2' }), u = U(d), o = { rendu_apres: 'motif bancaire : excédent d\'impôt rendu' };
  const j = (banque, x = {}) => J(banque, [u], { cherchees: [RETOUR(u, id0(c), x)] });
  assert.deepEqual(refus(j([d, c], o)), []); attend(j([d, c], o), d, 'retour-non-prouve', RENDU_APRES); attend(j([d, c]), d, 'retour-non-prouve', RR);
  const code = (b) => refus(j(b, o)).map((x) => x.code); assert.deepEqual(code([d]), ['ligne-inconnue']); assert.deepEqual(code([d, { ...c, montant: 5201 }]), ['ligne-changee']); assert.deepEqual(code([d, { ...c, date: '2032-02-21' }]), ['ligne-changee']);
  assert.deepEqual(code([d, c, { ...c, rang: 8 }]), ['remboursement-possible']); assert.deepEqual(code([d, c, { ...c, rang: 8, montant: -5200, date: '2032-01-15' }]), ['remboursement-possible']); assert.deepEqual(code([d, c, c]), ['ligne-inconnue']);
  const dedans = L(2, 5200, { date: '2031-12-30' }); assert.equal(lire({ cherchees: [RETOUR(u, id0(dedans), o)] }), false); assert.equal(lire({ cherchees: [RETOUR(u, id0(c), { rendu_apres: ' ' })] }), false);
});

test('retour mal nommé : montant non opposé, ordre faux, autre année, ligne absente, deux fois le même, ou lignes qui ne se répondent pas : liste refusée', () => {
  const d = U(L(1, -3700)), c = U(L(2, 3700, { date: '2031-07-10' })), e = U(L(3, -3700, { date: '2031-07-01' })), k = U(L(4, 3700, { date: '2031-07-12' }));
  assert.equal(lire({ cherchees: [RETOUR(d, vue(c)), RETOUR(c, vue(d))] }), true);
  for (const cs of [[RETOUR(d, { ...vue(c), montant: 3699 })], [RETOUR(d, { ...vue(c), date: '2031-06-09' })], [RETOUR(c, { ...vue(d), date: '2031-07-11' })], [RETOUR(c, { ...vue(d), date: '2030-12-30' })], [RETOUR(d, { ...vue(c), date: '2033-01-02' })], [RETOUR(d, undefined)], [RETOUR(d, vue(c)), RETOUR(e, vue(c))],
    [RETOUR(d, vue(c)), RETOUR(c, vue(e))], [RETOUR(d, vue(c)), ABSENT(c)], [RETOUR(d, vue(c), { depenses_vues: [] })], [RETOUR(c, vue(d), { rendu_apres: 'x' })], [RETOUR(d, vue(c), { autres_vues: [vue(c)] })], [RETOUR(d, vue(c), { autres_vues: [{ ...vue(k), montant: 3 }] })], [RETOUR(d, vue(c), { constat: 'constructor' })]]) assert.equal(lire({ cherchees: cs }), false);
  const j = J([L(1, -3700)], [d], { cherchees: [RETOUR(d, undefined)] }); assert.equal(j.raisons.filter((r) => r.code === 'papiers-lus-illisible').length, 1); assert.equal(jambe(j, L(1, -3700)).compte, ATTENTE);
});

test('entrée du début d\'année : dépense de l\'exercice précédent non vérifiée, dite', () => {
  const d = L(1, -3700, { date: '2031-01-05' }), c = L(2, 3700, { date: '2031-01-20' }), [ud, uc] = [U(d), U(c)]; attend(J([d, c], [ud, uc], { cherchees: [RETOUR(uc, vue(ud))] }), c, 'retour-non-prouve', `${RR} ; ${AVANT_NON_VERIFIE}`);
});

/** une entrée lue, seule ou avec d'autres lignes de banque */
const recu = (f, c = {}, { l1 = {}, u = {}, v = {}, avec = [], suivant = [], ...o } = {}) => { const l = L(1, 25500, l1), a = U(l, u); const j = J([l, ...avec, ...suivant], [a, ...avec.map((x) => U(x))], { entrees: [f(a, c)] }, { vs: [V(a, v), ...avec.map((x) => V(U(x)))], ...o }); return { j, l, a, x: jambe(j, l) }; };
const nonDit = (r, code) => { assert.deepEqual(refus(r.j), [{ ligne: r.a.id, code }]); assert.ok(!/^70/.test(r.x.compte)); assert.deepEqual(lus(r.j).entrees.map((x) => x.nombre), [0, 0]); };

test('loyer direct : au compte de recettes de son bien, à sa date, à prouver, bien posé sur la ligne, bilan propre, jamais « non compté »', () => {
  const r = recu(DIRECT); assert.deepEqual(refus(r.j), []); assert.deepEqual([r.x.compte, r.x.credit, r.x.statut, r.x.raison, r.x.biens, codes(r.x)], [LOYER, 25500, 'a-prouver', RD, ['b1'], []]);
  assert.equal(r.j.ecritures.find((e) => e.source === cle(r.l)).date, r.l.date);
  assert.deepEqual(lus(r.j).entrees, [{ nature: 'loyer-direct', nombre: 1, credit: 25500 }, { nature: 'autre-activite', nombre: 0, credit: 0 }]);
  assert.deepEqual([r.j.sans_justificatif.non_comptees, r.j.sans_justificatif.total, lus(r.j).nombre, lus(r.j).cherchees], [[], 0, 0, undefined]); assert.ok(r.j.raisons.some((x) => x.code === 'lignes-a-prouver' && x.nombre >= 1));
});

test('loyer direct : débit du même montant ensuite, le jour même ou en janvier suivant (caution rendue) : refusé ; dépense d\'avant non nommée : refusé', () => {
  for (const date of ['2031-06-10', '2031-06-25']) nonDit(recu(DIRECT, {}, { avec: [L(2, -25500, { date })] }), 'remboursement-possible');
  const l1 = { date: '2031-12-05' }, s = (date, montant) => L(9, montant, { date, releve: 'r2' }); nonDit(recu(DIRECT, {}, { l1, suivant: [s('2032-01-08', -25500)] }), 'remboursement-possible');
  assert.equal(recu(DIRECT, {}, { l1 }).x.raison, `${RD} ; ${CAUTION_NON_VERIFIEE}`); assert.equal(recu(DIRECT, {}, { l1, suivant: [s('2032-01-08', -100)] }).x.raison, `${RD} ; ${CAUTION_NON_VERIFIEE}`); assert.equal(recu(DIRECT, {}, { l1, suivant: [s('2032-03-20', -100)] }).x.raison, RD);
  const d = L(2, -25500, { date: '2031-06-01' }); for (const f of [DIRECT, PLACE]) { nonDit(recu(f, {}, { avec: [d] }), 'remboursement-possible'); assert.deepEqual(refus(recu(f, { depenses_vues: [id0(d)] }, { avec: [d] }).j), []); }
});

test('loyer direct : même montant ailleurs en banque, ou créance des à-nouveaux : double possible ; à-nouveaux absents : jamais admis', () => {
  nonDit(recu(DIRECT, {}, { avec: [L(2, 25500, { date: '2031-02-01', compte: 'B' })] }), 'double-possible');
  const ouv = (m) => [...AN_VIDE, { compte: '467100', debit: m, credit: 0 }, { compte: '108000', debit: 0, credit: m }]; // inventé
  nonDit(recu(DIRECT, {}, { ouvertures: ouv(25500) }), 'double-possible'); assert.equal(recu(DIRECT, {}, { ouvertures: ouv(25400) }).x.compte, LOYER); nonDit(recu(DIRECT, {}, { ouvertures: null }), 'double-possible');
});

test('loyer direct d\'un bien inconnu, sans compte de recettes, ou biens non fournis : refusé, jamais un compte deviné', () => {
  nonDit(recu(DIRECT, { bien: 'b9' }), 'bien-inconnu'); nonDit(recu(DIRECT, { bien: 'b2' }), 'bien-inconnu'); nonDit(recu(DIRECT, {}, { biensConnus: undefined }), 'bien-inconnu');
});

test('place de parking louée seule : compte de l\'exploitant, à prouver, total à part ; charges à revoir dites ; une condition non montrée : reste en attente', () => {
  const r = recu(PLACE, {}, { avec: [L(2, 25500, { date: '2031-07-10' })] }); assert.deepEqual([r.x.compte, r.x.statut, r.x.raison], [CFG.exploitant, 'a-prouver', RA]);
  assert.deepEqual(lus(r.j).entrees[1], { nature: 'autre-activite', nombre: 1, credit: 25500 }); assert.deepEqual(r.j.sans_justificatif.non_comptees, []); assert.deepEqual(charges(r.j), []);
  assert.equal(recu(PLACE, { charges_a_revoir: true }).x.raison, `${RA} ; ${CHARGES_A_REVOIR}`);
  for (const c of CONDITIONS_PLACE) { const n = recu(PLACE, { conditions: { ...OUI, [c]: false } }); nonDit(n, 'nature-contraire'); assert.equal(n.x.compte, ATTENTE); }
});

test('entrées : dépense glissée, ligne dans deux tableaux, nature inconnue, bien ou conditions absents : liste refusée en entier', () => {
  const u = U(L(1, 25500)), d = U(L(2, -25500)); assert.equal(lire({ entrees: [DIRECT(u)] }), true); assert.equal(lire({ entrees: [PLACE(u)] }), true);
  for (const o of [{ entrees: [DIRECT(d)] }, { entrees: [DIRECT(u)], cherchees: [ABSENT(u)] }, { entrees: [DIRECT(u), PLACE(u)] }, { entrees: [DIRECT(u, { nature: 'constructor' })] }, { entrees: [DIRECT(u, { bien: ' ' })] }, { entrees: [PLACE(u, { conditions: undefined })] }, { entrees: [PLACE(u, { conditions: { ...OUI, sans_service: 'oui' } })] }, { entrees: [PLACE(u, { charges_a_revoir: 'oui' })] }, { entrees: {} }, { entrees: [] }, { entrees: [DIRECT(u, { papier: '' })] }, { entrees: [DIRECT(u, { depenses_vues: [{ ...vue(d), montant: -1 }] })] }]) assert.equal(lire(o), false, JSON.stringify(o));
});

test('entrée lue reliée, classée, changée, à pièce non nommée ou tranchée par l\'utilisateur : refusée et dite ; retrait PayPal : la règle gagne', () => {
  nonDit(recu(DIRECT, {}, { u: { statut: 'piece-reliee' } }), 'papier-retrouve'); nonDit(recu(DIRECT, {}, { u: { statut: 'classee', type: 'interne', regle: 'interne', raison: null } }), 'sans-objet'); nonDit(recu(DIRECT, { libelle: 'autre' }), 'ligne-changee'); nonDit(recu(DIRECT, {}, { v: { pieces: ['f1#1'] } }), 'papier-possible');
  nonDit(recu(DIRECT, {}, { u: { pieces: ['f9#1'] } }), 'recherche-a-refaire');
  const k = `${cle(L(1, 1))}#0`, r = recu(DIRECT, {}, { decisions: { [k]: { compte: 'A', date: '2031-06-10', date_achat: null, montant: 25500, libelle: `L ${k}`, choix: 'ne-pas-compter', le: '2032-01-02T10:00:00.000Z' } } }); assert.ok(refus(r.j).some((x) => x.code === 'choix-de-l-utilisateur')); assert.ok(!/^70/.test(r.x.compte));
  const REGLE = 'paypal-compte', cfgClassement = { ...CFGC, regles: [...CFGC.regles, { id: REGLE, sens: 'credit', categorie: { type: 'piece', raison: 'virement du compte PayPal' } }] };
  const paypalBanque = { cle: 'jPB', valeur: { version_code: VERSION_PAYPAL_BANQUE, mouvements: [{ fait: 'f1', date: '2031-06-09', sens: 'vers-banque', montant: -25500, achat: null, raison: null }], a_prouver: [], complet: true } };
  const p = recu(DIRECT, {}, { u: { regle: REGLE }, cfgClassement, paypalBanque }); nonDit(p, 'sans-objet'); assert.equal(p.x.statut, 'reliee');
});

test('liste d\'avant, sans les ajouts : écritures, soldes et raisons identiques, constats neufs à zéro, bilan des entrées absent', () => {
  const l = L(1, -2300), u = U(l), j = J([l], [u], { cherchees: [ABSENT(u)] }), sans = J([l], [u], null);
  assert.deepEqual(j.balance, sans.balance); assert.deepEqual(j.raisons, sans.raisons); assert.deepEqual(lus(j).cherchees, bilan({ 'papier-absent': { nombre: 1, debit: 2300 } })); assert.ok(!Object.hasOwn(lus(j), 'entrees'));
});

// ——— juge de fin d'étape, sur un vrai journal ———
const CALCUL = 'c'.repeat(64), REL = { releve: 'a'.repeat(64) }, LAP = 'lignes-a-prouver', ANS = 'attente-non-soldee'; // inventé
const juger = (j, comptes = null) => { const m = juste('lmnp', { ...attenduDe('LMNP', AN, REGLAGES.journaux), calcul: CALCUL }), f = juste('fec-lmnp', { an: AN, calcul: CALCUL }); m.calcul = CALCUL; f.calcul = CALCUL; m.journal = j; if (comptes) m.lettrage = { ...m.lettrage, comptes }; return sansLimite(jugerJournal({ entite: 'LMNP', an: AN, jour: `${AN + 1}-01-01`, a_jour: true, journal: m, comparaison: f }, REGLAGES)); };
const bloque = (r) => [r.raisons.filter((x) => String(x.exige).includes('aucune ligne au compte d\'attente')).reduce((t, x) => t + x.nombre, 0), r.raisons.filter((x) => x.champ === '.journal.raisons[].code').map((x) => x.vu).filter((x) => x === LAP || x === ANS).sort()];
/** compte d'attente fait de lignes cherchées de tous constats ; entrées lues en plus */
const vrai = (entrees = false) => {
  const l = [[1, -2300], [2, 4700], [3, -1400], [4, -3700], [5, 3700]].map(([r, m]) => L(r, m, { ...REL, date: `2031-06-${10 + r}` })), k = L(6, 25500, REL), us = l.map((x) => U(x)), uk = U(k);
  return J([...l, ...(entrees ? [k] : [])], [...us, ...(entrees ? [uk] : [])], { cherchees: [ABSENT(us[0]), { ...base(us[1]), constat: 'loyer-non-exclu' }, LIEN(us[2]), RETOUR(us[3], vue(us[4])), RETOUR(us[4], vue(us[3]))], ...(entrees ? { entrees: [DIRECT(uk)] } : {}) });
};

test('juge : compte d\'attente fait de lignes cherchées de tous constats : les deux raisons tombent, chaque total est dit, jamais validable', () => {
  const j = vrai(); assert.deepEqual(refus(j), []); const r = juger(j); assert.deepEqual(bloque(r), [0, []]); assert.equal(r.validable, false);
  assert.deepEqual(r.en_attente.par_raison.filter((x) => /recherche finie/.test(x.vu)).map((x) => [x.vu, x.nombre, x.montant]), [['recherche finie, aucun papier : dépense', 1, 2300], ['recherche finie, un loyer n\'est pas exclu : entrée', 1, 4700], ['recherche finie, papier au même montant, lien ou logement non prouvé : dépense', 1, 1400], ['recherche finie, même montant parti puis revenu : dépense', 1, 3700], ['recherche finie, même montant parti puis revenu : entrée', 1, 3700]]);
});

test('juge : lignes cherchées de tous constats et paire annulée lettrée : les deux raisons tombent, la paire n\'est pas dite cherchée', () => {
  const p = L(8, -900, { ...REL, date: '2031-03-01' }), q = L(9, 900, { ...REL, date: '2031-03-04' }), l = L(3, -1400, REL), [up, uq] = [p, q].map((x) => U(x, { statut: 'annulee' })), u = U(l);
  const j = J([p, q, l], [up, uq, u], { cherchees: [LIEN(u)] }, { vs: [V(up, { verdict: 'annule', contrepartie: uq.id }), V(uq, { verdict: 'annule', contrepartie: up.id }), V(u)] }); assert.deepEqual(refus(j), []);
  assert.deepEqual(bloque(juger(j, [{ compte: ATTENTE, groupes: [{ sources: [cle(p), cle(q)] }] }])), [0, []]); assert.equal(bloque(juger(j))[0], 2); // sans lettrage rangé, la paire bloque comme avant
});

test('juge : bilan rangé avant ce lot (deux constats), ou nombre ou total d\'un constat neuf différent : rien n\'est levé, sans panne', () => {
  for (const change of [(b) => b.slice(0, 2), (b) => b.map((x) => (x.constat === 'retour-non-prouve' ? { ...x, nombre: 3 } : x)), (b) => b.map((x) => (x.constat === 'lien-non-prouve' ? { ...x, debit: 1401 } : x)), (b) => b.map((x) => (x.constat === 'retour-non-prouve' ? { ...x, credit: 3699 } : x))]) { // inventé
    const j = vrai(); j.sans_justificatif.papiers_lus.cherchees = change(lus(j).cherchees); assert.deepEqual(bloque(juger(j)), [5, [ANS, LAP].sort()]);
  }
});

test('juge : loyer direct au compte de recettes : il reste parmi les lignes à prouver, cette raison-là n\'est pas levée par ce lot', () => {
  const j = vrai(true); assert.deepEqual(refus(j), []); assert.deepEqual(bloque(juger(j)), [0, [LAP]]);
});
