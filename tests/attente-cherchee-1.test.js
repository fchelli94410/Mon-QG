// Lot attente-cherchee-1 (29/12/2026) : ligne du compte d'attente cherchée à la main jusqu'au bout : elle y reste, à prouver, avec sa cause, et ne bloque
// plus la fin d'étape. Un essai au moins par cas et par panne de docs/lancements/LOT-attente-cherchee-1.json. Lignes, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { AVANT_NON_VERIFIE, CONSTATS, NON_VERIFIE, VERSION_PAPIERS_LUS, lirePapiersLus } from '../compta/preuves/papiers-lus.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { casesDuJournal } from '../compta/preuves/cases-lmnp.js';
import { VERSION_PAYPAL_BANQUE } from '../compta/faits/paypal-banque.js';
import { papiersDe } from '../compta/preuves/valider-annee.js';
import { LIGNE_ILLISIBLE } from '../compta/preuves/verdicts.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { copie, juste, sansLimite } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp, CAUSES = req('../config/causes.json').codes;
const AN = 2031, ATTENTE = '471000', DELAI = CFG0.comptes_pieces.delai_remboursement_jours;
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', categorie: { type: 'piece' } }, { id: 'interne', categorie: { type: 'interne' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }]; // inventé
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-06-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, o = {}, part = 0) => ({ id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', verdict: 'a-prouver', journal_ok: true, pieces: [], ...o });
const V = (u, o = {}) => ({ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...o });
const parLigne = (vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
/** ligne du tableau « cherchees », telle que rangée en base */
const C = (u, o = {}) => ({ ligne: u.id, compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `L ${u.id}`, papier: 'mails, dossiers et scans lus', pieces: [], constat: 'papier-absent', ...o });
const vue = (u) => ({ ligne: u.id, date: u.date, montant: u.montant });
const LISTE = (cherchees, lignes = []) => ({ version: VERSION_PAPIERS_LUS, lu_le: '2032-01-02', lignes, cherchees });
const J = (banque, us, liste, { vs = us.map((u) => V(u)), ...o } = {}) => journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: [], verdicts: vs && parLigne(vs), libelles: Object.fromEntries(us.map((u) => [u.id, `L ${u.id}`])), papiersLus: liste && lirePapiersLus(liste, AN), ...o });
const jambe = (j, l) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((x) => x.source === cle(l)); assert.equal(e.length, 1); return e[0].lignes.find((x) => !/^512/.test(x.compte)); };
const codes = (x) => (x.causes || []).map((c) => c.code);
/** une ligne cherchée seule : montant, champs de la liste, options du journal */
const une = (montant, c = {}, { l1 = {}, u = {}, v = {}, avec = [], ...o } = {}) => { const l = L(1, montant, l1), a = U(l, { ...(v.pieces ? { pieces: v.pieces } : {}), ...(v.verdict ? { verdict: v.verdict } : {}), ...u }); const j = J([l, ...avec], [a, ...avec.map((x) => U(x))], LISTE([C(a, c)]), { vs: [V(a, v), ...avec.map((x) => V(U(x)))], ...o }); return { j, a, x: jambe(j, l), s: j.sans_justificatif.papiers_lus }; };
const admise = (r, code, raison) => { assert.deepEqual(r.s.refusees, []); assert.deepEqual([r.x.compte, r.x.statut, codes(r.x), r.x.raison], [ATTENTE, 'a-prouver', [code], raison]); };
const refusee = (r, code) => { assert.deepEqual(r.s.refusees, [{ ligne: r.a.id, code }]); assert.ok(!codes(r.x).some((c) => c === 'papier-cherche' || c === 'loyer-non-exclu')); assert.equal(r.s.cherchees.reduce((t, x) => t + x.nombre, 0), 0); };
const JEU_PAYPAL = ({ date, montant }) => ({ cle: 'jPB', valeur: { version_code: VERSION_PAYPAL_BANQUE, mouvements: [{ fait: 'f1', date, sens: 'vers-banque', montant: -montant, achat: null, raison: null }], a_prouver: [], complet: true } });
const S = CONSTATS['papier-absent'].sortie, E = CONSTATS['papier-absent'].entree, LNE = CONSTATS['loyer-non-exclu'].entree;

test('virement d\'un particulier, dépense sans papier, remise de chèques : au compte d\'attente, chacun sa raison, sa cause et son total', () => {
  const v = L(1, 1500), d = L(2, -2300), q = L(3, 4700), [uv, ud, uq] = [v, d, q].map((l) => U(l)), j = J([v, d, q], [uv, ud, uq], LISTE([C(uv), C(ud), C(uq, { constat: 'loyer-non-exclu' })]));
  assert.deepEqual([v, d, q].map((l) => { const x = jambe(j, l); return [x.compte, x.statut, x.raison, codes(x)]; }), [[ATTENTE, 'a-prouver', E, ['papier-cherche']], [ATTENTE, 'a-prouver', S, ['papier-cherche']], [ATTENTE, 'a-prouver', LNE, ['loyer-non-exclu']]]);
  assert.deepEqual(j.sans_justificatif.papiers_lus, { lu_le: '2032-01-02', nombre: 0, debit: 0, credit: 0, cherchees: [{ constat: 'papier-absent', nombre: 2, debit: 2300, credit: 1500 }, { constat: 'loyer-non-exclu', nombre: 1, debit: 0, credit: 4700 }, ...['lien-non-prouve', 'retour-non-prouve'].map((constat) => ({ constat, nombre: 0, debit: 0, credit: 0 }))], refusees: [] });
  assert.ok(!Object.keys(j.balance).some((c) => /^[67]/.test(c)));
});

test('solde du compte d\'attente et comptes identiques avec ou sans la liste ; sans tableau « cherchees », journal inchangé', () => {
  const l = L(1, -2300), u = U(l), avec = J([l], [u], LISTE([C(u)])), sans = J([l], [u], null);
  assert.deepEqual(avec.balance, sans.balance); assert.deepEqual(avec.raisons, sans.raisons);
  assert.equal(sans.sans_justificatif.papiers_lus, undefined);
});

test('dépense cherchée : toujours examinée pour l\'écran des dépenses sans justificatif, jamais comptée ni mise à part', () => {
  const r = une(-2300); admise(r, 'papier-cherche', S);
  assert.deepEqual(r.j.sans_justificatif.examinees.map((x) => x.ligne), [r.a.id]); assert.deepEqual(r.j.sans_justificatif.non_comptees, []);
});

test('pièce arrivée depuis : refusée ; pièces écartées et nommées, seules citées : admise', () => {
  refusee(une(-2300, {}, { v: { pieces: ['f1#1'] } }), 'papier-possible');
  admise(une(-2300, { pieces: ['f1#1', 'f2#1'] }, { v: { pieces: ['f1#1'] } }), 'papier-cherche', S);
  refusee(une(-2300, {}, { v: { verdict: 'reliee' } }), 'papier-possible');
});

test('libellé, montant, date, date d\'achat ou compte changés depuis la recherche : refusée et dite', () => {
  for (const c of [{ libelle: 'autre' }, { montant: -2301 }, { date: '2031-06-11' }, { compte: 'B' }, { date_achat: '2031-06-09' }]) refusee(une(-2300, c), 'ligne-changee');
  const r = une(-2300, { ligne: 'A|r1|99#0' }); assert.deepEqual(r.s.refusees, [{ ligne: 'A|r1|99#0', code: 'ligne-inconnue' }]);
});

test('dépense cherchée rendue ensuite : refusée ; rendue hors du délai ou avant : admise', () => {
  const rendu = (date) => une(-2300, {}, { l1: { date: '2031-03-10' }, avec: [L(2, 2300, { date })] });
  refusee(rendu('2031-03-20'), 'remboursement-possible');
  admise(rendu('2031-03-09'), 'papier-cherche', S);
});

test('forme : ligne dans deux tableaux, en double, débit « loyer non exclu », constat inconnu, sans papier ou sans pièces : liste refusée en entier', () => {
  const u = U(L(1, -2300)), w = U(L(2, 900)), lire = (cs, ls) => lirePapiersLus(LISTE(cs, ls), AN), hors = { ...C(u), nature: 'hors-location' };
  assert.equal(lire([C(u), C(w, { constat: 'loyer-non-exclu' })]).ok, true);
  assert.equal(lirePapiersLus({ ...LISTE([]), lignes: [hors] }, AN).ok, true);
  for (const [cs, ls] of [[[C(u)], [hors]], [[C(u), C(u)]], [[C(u, { constat: 'loyer-non-exclu' })]], [[C(u, { constat: 'constructor' })]], [[C(u, { papier: ' ' })]], [[C(u, { pieces: undefined })]], [[C(u, { pieces: [''] })]], [[C(u, { date: '2030-06-10' })]], [[]], [[C(u, { depenses_vues: [] })]], [[C(w, { depenses_vues: ['x'] })]], [[C(w, { depenses_vues: [{ ...vue(u), montant: -1 }] })]], [{}]]) assert.equal(lire(cs, ls).ok, false, JSON.stringify(cs));
  assert.equal(lirePapiersLus({ version: VERSION_PAPIERS_LUS, lu_le: '2032-01-02', cherchees: [C(u)] }, AN).ok, false);
  const j = J([L(1, -2300)], [u], LISTE([C(u), C(u)])); assert.equal(j.raisons.filter((r) => r.code === 'papiers-lus-illisible').length, 1); assert.equal(jambe(j, L(1, -2300)).compte, ATTENTE);
});

test('choix de l\'utilisateur : il gagne, la ligne de la liste est refusée et dite', () => {
  const u = U(L(1, -2300)), r = une(-2300, {}, { decisions: { [u.id]: { compte: 'A', date: u.date, date_achat: null, montant: -2300, libelle: `L ${u.id}`, choix: 'ne-pas-compter', le: '2032-01-02T10:00:00.000Z' } } });
  assert.deepEqual(r.s.refusees, [{ ligne: r.a.id, code: 'choix-de-l-utilisateur' }]); assert.ok(!codes(r.x).includes('papier-cherche'));
});

test('ligne rangée ailleurs par une règle ou une pièce : la règle ou la pièce gagne, la liste est dite sans objet', () => {
  const r = une(-2300, {}, { u: { raison: null, statut: 'classee', type: 'lmnp', regle: 'charge', pcg: '614000', bien: 'b1' } });
  assert.notEqual(r.x.compte, ATTENTE); assert.equal(r.s.refusees.length, 1);
  assert.equal(une(-2300, {}, { u: { statut: 'piece-reliee', pieces: ['f1#1'] } }).s.refusees[0].code, 'papier-retrouve');
});

test('ligne aussi mise à part avec l\'accord : la mise à part gagne, écrite une fois, et la liste dit « déjà mise à part »', () => {
  const l = L(1, -2300), u = U(l), aPart = { ok: true, accord: '2032-01-03', lignes: new Map([[u.id, { ligne: u.id, compte: 'A', date: l.date, date_achat: null, montant: -2300, libelle: `L ${u.id}` }]]) };
  const j = J([l], [u], LISTE([C(u)]), { aPart }), x = jambe(j, l);
  assert.equal(x.compte, String(CFG0.non_rattache.compte)); assert.equal(x.debit, 2300);
  assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, [{ ligne: u.id, code: 'deja-mise-a-part' }]); assert.equal(j.sans_justificatif.papiers_lus.cherchees[0].nombre, 0);
});

test('entrée précédée d\'une dépense du même montant : refusée, sauf si chaque dépense du délai est nommée, avec sa date et son montant', () => {
  const d1 = L(2, -1500, { date: '2031-06-01' }), d2 = L(3, -1500, { date: '2031-06-05' }), entree = (vues, avec = [d1, d2], o = {}) => une(1500, vues ? { depenses_vues: vues } : {}, { avec, ...o });
  refusee(entree(null), 'remboursement-possible'); refusee(entree([vue(U(d1))]), 'remboursement-possible');
  admise(entree([vue(U(d1)), vue(U(d2))]), 'papier-cherche', E);
  refusee(entree([vue(U(d1)), { ...vue(U(d2)), date: '2031-06-06' }]), 'remboursement-possible'); refusee(entree([vue(U(d1)), vue(U(d2)), { ligne: 'A|r1|9#0', date: '2031-06-01', montant: -1500 }]), 'remboursement-possible');
  admise(entree(null, [L(2, -1500, { date: '2031-06-11' })]), 'papier-cherche', E); // dépense après l'entrée : rien à rembourser
  // même déjà en charge
  const l = L(1, 1500), c = U(d1, { statut: 'a-prouver', type: 'lmnp', regle: 'charge', pcg: '614000', bien: 'b1' }), a = U(l); assert.deepEqual(J([l, d1], [a, c], LISTE([C(a)])).sans_justificatif.papiers_lus.refusees, [{ ligne: a.id, code: 'remboursement-possible' }]);
});

test('dépense cherchée du même montant qu\'un crédit « annule une sortie » : reste rivale, la paire est refusée', () => {
  const s = L(1, -900, { date: '2031-06-01' }), c = L(2, 900, { date: '2031-06-08' }), k = L(3, -900, { date: '2031-06-03' }), [us, uc, uk] = [s, c, k].map((l) => U(l));
  const paire = [{ ...C(us), nature: 'hors-location' }, { ...C(uc), nature: 'hors-location', annule: us.id }].map(({ constat: _c, ...x }) => x);
  const j = J([s, c, k], [us, uc, uk], LISTE([C(uk)], paire)); assert.ok(j.sans_justificatif.papiers_lus.refusees.some((x) => x.code === 'autre-depense-possible')); assert.equal(jambe(j, s).compte, ATTENTE);
});

test('bords de l\'exercice : remboursement ou dépense de l\'année voisine non vérifiés, dits dans la raison', () => {
  admise(une(-2300, {}, { l1: { date: '2031-12-20' } }), 'papier-cherche', `${S} ; ${NON_VERIFIE}`);
  admise(une(1500, {}, { l1: { date: '2031-01-09' } }), 'papier-cherche', `${E} ; ${AVANT_NON_VERIFIE}`);
  const jan = (n) => ({ l1: { date: new Date(Date.UTC(AN, 0, 1 + n)).toISOString().slice(0, 10) } });
  admise(une(1500, {}, jan(DELAI - 1)), 'papier-cherche', `${E} ; ${AVANT_NON_VERIFIE}`); admise(une(1500, {}, jan(DELAI)), 'papier-cherche', E);
  admise(une(1500, { constat: 'loyer-non-exclu' }, { l1: { date: '2031-12-20' } }), 'loyer-non-exclu', LNE);
  assert.ok(DELAI > 11 && DELAI < 200);
});

test('achat lu dans un relevé de carte (part #k) : même contrôle, à sa date d\'achat', () => {
  const l = L(1, -5000), p = [U(l, { montant: -2000, date_achat: '2031-05-20' }, 1), U(l, { montant: -3000, date_achat: '2031-05-22' }, 2)];
  const j = J([l], p, LISTE([C(p[0])])); assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, []);
  const x = j.ecritures.filter((e) => e.source.startsWith(cle(l))).flatMap((e) => e.lignes).filter((y) => codes(y).includes('papier-cherche')); assert.equal(x.length, 1); assert.equal(x[0].debit, 2000);
  assert.deepEqual(J([l], p, LISTE([C(p[0], { date_achat: '2031-05-21' })])).sans_justificatif.papiers_lus.refusees, [{ ligne: p[0].id, code: 'ligne-changee' }]);
});

test('crédit déjà expliqué par un retrait PayPal : la règle gagne, prouvé au compte de l\'exploitant, la liste est refusée et dite', () => {
  const REGLE = 'paypal-compte', cfgClassement = { ...CFGC, regles: [...CFGC.regles, { id: REGLE, sens: 'credit', categorie: { type: 'piece', raison: 'virement du compte PayPal' } }] };
  const l = L(1, 5000), u = U(l, { regle: REGLE }), paypalBanque = JEU_PAYPAL({ date: '2031-06-09', montant: 5000 }), sans = J([l], [u], null, { cfgClassement, paypalBanque });
  for (const constat of ['papier-absent', 'loyer-non-exclu']) {
    const j = J([l], [u], LISTE([C(u, { constat })]), { cfgClassement, paypalBanque }); assert.deepEqual([jambe(j, l).compte, jambe(j, l).statut], [CFG.exploitant, 'reliee']);
    assert.deepEqual(j.balance, sans.balance); assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, [{ ligne: u.id, code: 'sans-objet' }]); assert.equal(j.sans_justificatif.papiers_lus.cherchees[1].nombre, 0);
  }
});

test('classement et juge des pièces en désaccord, ou ligne illisible : contrôle à refaire, jamais caché par la recherche', () => {
  refusee(une(-2300, {}, { u: { pieces: ['f9#1'] } }), 'recherche-a-refaire'); refusee(une(-2300, {}, { u: { verdict: null } }), 'recherche-a-refaire'); refusee(une(-2300, {}, { v: { raison: LIGNE_ILLISIBLE } }), 'recherche-a-refaire');
});

test('facture reportée de l\'année d\'avant citée par le juge : refusée, même nommée dans la liste ; la ligne bloque comme avant', () => {
  const r = une(-2300, { pieces: ['f1#1'] }, { v: { pieces: ['f1#1'], reportees: ['f1#1'] } }); refusee(r, 'papier-possible'); assert.deepEqual(codes(r.x), ['controle-non-fait']);
});

test('entrée : dépense au classement illisible, dépense achetée avant le délai mais débitée dedans, virement interne et délai dépassé', () => {
  const avec = (d, ud) => { const l = L(1, 1500), a = U(l); return { a, ...(() => { const j = J([l, d], [a, ...(ud ? [ud] : [])], LISTE([C(a)]), { vs: [V(a)] }); return { j, x: jambe(j, l), s: j.sans_justificatif.papiers_lus }; })() }; };
  const d = L(2, -1500, { date: '2031-06-05' }), loin = L(2, -1500, { date: '2031-01-02' });
  refusee(avec(d, null), 'remboursement-possible'); refusee(avec(d, U(d)), 'remboursement-possible');
  const le = (n) => L(2, -1500, { date: new Date(Date.parse('2031-06-10') - n * 864e5).toISOString().slice(0, 10) }), [bord, apres, jour] = [le(DELAI), le(DELAI + 1), le(0)];
  refusee(avec(bord, U(bord)), 'remboursement-possible'); refusee(avec(jour, U(jour)), 'remboursement-possible'); admise(avec(apres, U(apres)), 'papier-cherche', E);
  admise(avec(loin, U(loin)), 'papier-cherche', E); admise(avec(d, U(d, { regle: 'interne', type: 'interne', statut: 'classee', raison: null })), 'papier-cherche', E);
  admise(avec(d, U(d, { date_achat: '2031-01-02' })), 'papier-cherche', E); // achat trop ancien : c'est la date d'achat qui compte
});

test('verdicts du juge des pièces absents : lignes cherchées refusées et dites', () => { refusee(une(-2300, {}, { vs: null, verdicts: null }), 'recherche-a-refaire'); });

test('compte d\'attente non soldé : les cases de la liasse gardent leur manque', () => {
  const r = une(-2300), c = casesDuJournal({ journal: r.j, regles: req('../config/liasse_is.json').resultat, cases: CFG0.cases_journal, attente: ATTENTE });
  assert.ok(c.manques.some((m) => m.startsWith('compte d\'attente non soldé')));
});

// ——— juge de fin d'étape ———
const CALCUL = 'c'.repeat(64), H = (c) => c.repeat(64), SRC = (n) => `A|${H('a')}|${n}`; // inventé
const CPT = 'compte d\'attente', LAP = 'lignes-a-prouver', ANS = 'attente-non-soldee', DEP = 'recherche finie, aucun papier : dépense', ENT = 'recherche finie, aucun papier ni indice de loyer : entrée', LOY = 'recherche finie, un loyer n\'est pas exclu : entrée';
const jl = (compte, debit, credit, statut = 'reliee', causes = null) => ({ compte, aux: null, debit, credit, statut, raison: null, ...(causes ? { causes: causes.map((code) => ({ code, ref: null })) } : {}) });
/** journal du juge : lignes [source, montant signé (débit > 0), causes], bilan recopié ou changé */
function monde(ls, { bilan = (b) => b, compte = ATTENTE, solde = null, lap = null } = {}) {
  const v = juste('lmnp', { ...attenduDe('LMNP', AN, REGLAGES.journaux), calcul: CALCUL }), j = v.journal; v.calcul = CALCUL;
  j.ecritures = [{ source: 'A|r|0', date: '2031-05-04', origine: 'banque', lignes: [jl('512010', 700, 0), jl('706000', 0, 700)] }]; // inventé
  for (const [s, m, causes] of ls) j.ecritures.push({ source: s, date: '2031-05-04', origine: 'banque', lignes: [jl('512010', Math.max(0, -m), Math.max(0, m)), jl(compte, Math.max(0, m), Math.max(0, -m), 'a-prouver', causes)] });
  const de = (constat, code) => { const x = ls.filter((l) => l[2].includes(code)); return { constat, nombre: x.length, debit: x.reduce((t, l) => t + Math.max(0, l[1]), 0), credit: x.reduce((t, l) => t + Math.max(0, -l[1]), 0) }; };
  const b = bilan([de('papier-absent', 'papier-cherche'), de('loyer-non-exclu', 'loyer-non-exclu'), ...['lien-non-prouve', 'retour-non-prouve'].map((c) => de(c, c))]);
  j.sans_justificatif = { ...j.sans_justificatif, comptees: [], non_comptees: [], refusees: [], papiers_lus: { lu_le: '2032-01-02', nombre: 0, debit: 0, credit: 0, ...(b ? { cherchees: b } : {}), refusees: [] } };
  j.balance = { ...j.balance, [ATTENTE]: { debit: 0, credit: 0, solde: solde ?? ls.reduce((t, l) => t + l[1], 0), statut: 'a-prouver', a_prouver: ls.length } };
  j.raisons.push({ code: LAP, nombre: lap ?? ls.length }, { code: ANS });
  return v;
}
const rech = (ids) => ({ v: 1, requetes: 'q1', dossiers: true, pages_blanches: false, lignes: ids.map((id, i) => ({ id, ligne: H(String(i + 1)), etat: 'aucune-piece', complet: true, close: true, avec: 0 })) }); // inventé
const juger = (journal, recherche, entite = 'LMNP') => { const f = juste('fec-lmnp', { an: AN, calcul: CALCUL }); f.calcul = CALCUL; return sansLimite(jugerJournal({ entite, an: AN, jour: `${AN + 1}-01-01`, a_jour: true, journal, comparaison: f, ...(recherche ? { recherche } : {}) }, REGLAGES)); };
const bloque = (r) => ({ attente: r.raisons.filter((x) => String(x.exige).includes(`aucune ligne au ${CPT}`)).reduce((t, x) => t + x.nombre, 0), codes: r.raisons.filter((x) => x.champ === '.journal.raisons[].code').map((x) => x.vu).filter((x) => x === LAP || x === ANS).sort() });
const LEVE = { attente: 0, codes: [] }, RIEN = (n) => ({ attente: n, codes: [ANS, LAP].sort() });
const dits = (r) => r.en_attente.par_raison.filter((x) => /recherche finie|^papier attendu$/.test(x.vu)).map((x) => [x.vu, x.nombre, x.montant]);
const TROIS = [[SRC(1), 23, ['papier-cherche']], [SRC(2), -15, ['papier-cherche']], [SRC(3), -47, ['loyer-non-exclu']]]; // inventé

test('juge : trois lignes cherchées, sans recherche automatique : raisons du compte d\'attente tombées, trois totaux séparés, jamais validable', () => {
  const r = juger(monde(TROIS)); assert.deepEqual(bloque(r), LEVE); assert.equal(r.validable, false);
  assert.deepEqual(dits(r), [[DEP, 1, 23], [ENT, 1, 15], [LOY, 1, 47]]); assert.equal(r.en_attente.lignes, undefined);
});

test('juge : lignes cherchées, « papier attendu » automatique et paire annulée mêlés : levées, chaque ligne comptée une fois', () => {
  const v = monde([...TROIS, [SRC(4), 9, ['nature-non-lue']]]), paire = [[SRC(5), 6], [SRC(6), -6]];
  for (const [s, m] of paire) v.journal.ecritures.push({ source: s, date: '2031-05-04', origine: 'banque', lignes: [jl('512010', Math.max(0, -m), Math.max(0, m)), jl(ATTENTE, Math.max(0, m), Math.max(0, -m))] });
  v.lettrage = { ...v.lettrage, comptes: [{ compte: ATTENTE, groupes: [{ sources: paire.map((x) => x[0]) }] }] };
  const r = juger(v, rech([`${SRC(4)}#0`])); assert.deepEqual(bloque(r), LEVE); assert.deepEqual(dits(r).map((x) => x[1]), [1, 1, 1, 1]); assert.equal(r.en_attente.lignes.length, 1);
});

test('juge : une ligne ni cherchée ni « papier attendu » : les deux raisons restent, seule cette ligne bloque', () => {
  const r = juger(monde([...TROIS, [SRC(4), 9, ['nature-non-lue']]])); assert.deepEqual(bloque(r), RIEN(1)); assert.deepEqual(dits(r).map((x) => x[1]), [1, 1, 1]);
});

test('juge : deux causes sur une ligne, source hors banque, autre compte, montant illisible, débit « loyer non exclu » : jamais levée', () => {
  assert.deepEqual(bloque(juger(monde([[SRC(1), 23, ['papier-cherche', 'nature-non-lue']]]))), RIEN(1));
  assert.deepEqual(bloque(juger(monde([['OD|1', 23, ['papier-cherche']]]))), RIEN(1));
  assert.deepEqual(bloque(juger(monde([[SRC(1), 23, ['loyer-non-exclu']]]))), RIEN(1));
  assert.ok(bloque(juger(monde([[SRC(1), 23, ['papier-cherche']]], { compte: '472000' }))).attente > 0);
  assert.deepEqual(bloque(juger(monde([[SRC(1), 23, ['papier-cherche']]], { compte: '606000', solde: 0 }))).codes, [ANS, LAP].sort());
  const v = monde([[SRC(1), 23, ['papier-cherche']]]); v.journal.ecritures.at(-1).lignes[1].debit = '23'; assert.equal(bloque(juger(v)).attente, 1);
});

test('juge : nombre ou total différents du bilan rangé, bilan absent, source en double, solde différent : rien n\'est levé', () => {
  for (const bilan of [(b) => b.map((x, i) => (i ? x : { ...x, nombre: 3 })), (b) => b.map((x, i) => (i ? x : { ...x, debit: 24 })), (b) => b.map((x, i) => (i ? { ...x, credit: 46 } : x)), () => null, (b) => b.slice(0, 1), (b) => [...b, { constat: 'autre', nombre: 1, debit: 1, credit: 0 }], (b) => [b[0], b[0]]]) assert.deepEqual(bloque(juger(monde(TROIS, { bilan }))), RIEN(3));
  assert.deepEqual(bloque(juger(monde([TROIS[0], [`${SRC(1)}#0`, 5, ['papier-cherche']]]))), RIEN(2));
  assert.deepEqual(bloque(juger(monde(TROIS, { solde: 1 }))).codes, [ANS]); assert.deepEqual(bloque(juger(monde(TROIS, { lap: 4 }))).codes, [LAP]);
});

test('écran : sans recherche automatique, ou recherche illisible, les lignes cherchées sont dites avec leur nombre et leur total, au moins', () => {
  for (const recherche of [null, { v: 1, lignes: [null] }]) {
    const r = juger(monde(TROIS), recherche), p = papiersDe(r, false); assert.deepEqual(bloque(r), LEVE); assert.equal(p.mesure, 'au-moins'); assert.match(p.phrase, /^Recherche automatique des papiers non lue\. Au moins/);
    assert.deepEqual(p.motifs.map((x) => [x.vu, x.nombre, x.montant]), [[DEP, 1, 23], [ENT, 1, 15], [LOY, 1, 47]]);
  }
});

test('juge : société : la cause neuve ne lève rien ; causes connues et bloquantes par défaut', () => {
  for (const c of ['papier-cherche', 'loyer-non-exclu']) assert.equal(CAUSES[c].bloque, true);
  const v = juste('societe', attenduDe('FCI', AN, REGLAGES.journaux)); v.ecritures = [{ source: SRC(1), date: '2031-05-04', origine: 'banque', lignes: [jl('512001', 0, 9), jl(ATTENTE, 9, 0, 'a-prouver', ['papier-cherche'])] }]; v.balance = { ...copie(v.balance), 471000: { debit: 9, credit: 0, solde: 9 } }; // inventé
  const r = juger(v, null, 'FCI'); assert.equal(r.raisons.filter((x) => String(x.exige).includes(`aucune ligne au ${CPT}`)).length, 1); assert.deepEqual(dits(r), []);
});

test('vrai journal passé au juge, part de carte comprise : lignes cherchées recoupées avec son bilan et en attente, montants justes', () => {
  const h = { releve: H('a') }, v = L(1, 1500, h), d = L(2, -2300, h), k = L(3, -5000, h), us = [U(v), U(d), U(k, { montant: -2000, date_achat: '2031-05-20' }, 1), U(k, { montant: -3000, date_achat: '2031-05-22' }, 2)];
  const j = J([v, d, k], us, LISTE([C(us[0], { constat: 'loyer-non-exclu' }), ...us.slice(1).map((u) => C(u))]));
  assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, []);
  const m = juste('lmnp', { ...attenduDe('LMNP', AN, REGLAGES.journaux), calcul: CALCUL }); m.calcul = CALCUL; m.journal = j;
  const r = juger(m); assert.equal(bloque(r).attente, 0); assert.deepEqual(bloque(r).codes, []); assert.equal(r.validable, false); assert.deepEqual(dits(r), [[DEP, 3, 7300], [LOY, 1, 1500]]);
});
