// Lot factures-dites-1 (étape 77, 28/12/2026) : un essai au moins par cas et par panne de docs/lancements/LOT-factures-dites-1.json ; le
// branchement est dans tests/compta-lotA77n-branchement.test.js. Vendeurs, dates, montants et clés inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CODES_PAPIER, VERSION_FACTURES_ETAT, facturesEtat } from '../compta/preuves/factures-etat.js';
import { facturesDites } from '../compta/preuves/factures-dites.js';
import { CLE_FACTURES, facturesDuPassage } from '../api/_compta_factures_etat.js';
import { joindre } from '../compta/preuves/joindre.js';
import { RAISONS as RAISONS_LIENS, avecCodes } from '../compta/preuves/raisons.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { depotMemoire } from '../api/_pieces.js';
import { jugerJournal } from '../compta/preuves/journal-validable.js';
import { copie, juste } from './monde-journaux-justes.js';

const AN = 2031, NL = 'factures-de-decembre-non-payees-non-lues', AE = 'factures-de-l-exercice-a-ecrire', AP = 'factures-de-l-exercice-a-prouver', LU = 'factures-de-l-exercice-lues';
let n = 0;
const F = (etat, o = {}) => { const cle = o.cle || `f${++n}#1`; return { cle, cles: [cle], etat, code: etat === 'a-prouver' ? 'debit-au-montant' : 'banque', montant: 12000, montant_sur: true, ...(etat === 'a-prouver' ? { papier: 'preuve du paiement' } : {}), ...o }; };
const LISTE = (lignes, o = {}) => ({ version: VERSION_FACTURES_ETAT, an: AN, lignes, etats: Object.fromEntries(['payee', 'payee-ensuite', 'non-payee', 'a-prouver'].map((e) => [e, lignes.filter((x) => x.etat === e).length])), sans_nature: [], autres_natures: {}, ...o });
const dette = (cle, montant = 12000, compte = '401000') => ({ source: `dette-${AN}-${cle}`, lignes: [{ compte: '614000', debit: montant, credit: 0 }, { compte, debit: 0, credit: montant }] });
const dire = (lignes, { ecritures = [], veille = null, passe = true, ...o } = {}) => facturesDites({ an: AN, factures: { liste: LISTE(lignes, o), passe, raison: null }, veille, ecritures });
const codes = (r) => r.codes.map((x) => (x.nombre === undefined ? x.code : `${x.code} ${x.nombre}`));

test('payées ou en dette écrite : lues ; la clé de n\'importe quelle copie vaut ; autre montant, autre compte ou dette absente : à écrire', () => {
  const b = F('payee-ensuite', { cle: 'a#0', cles: ['a#0', 'b#0'] });
  const r = dire([F('payee'), b, F('non-payee', { cle: 'c#0' })], { ecritures: [dette('b#0'), dette('c#0')] });
  assert.deepEqual(codes(r), [LU]); assert.equal(r.liste.etat, 'lu'); assert.deepEqual(r.liste.sorts, { payee: 1, 'en-dette': 2 }); assert.equal(r.liste.lignes.length, 2, 'les factures payées sont comptées, pas listées');
  for (const e of [[], [dette('b#0', 11900)], [dette('b#0', 12000, '408100')], [dette('z#0')]]) assert.deepEqual(codes(dire([b], { ecritures: e })), [`${AE} 1`]);
  assert.deepEqual(codes(dire([F('non-payee')])), [`${AE} 1`]);
});

test('montant non sûr : à prouver, facture lisible ; jamais à écrire', () => {
  for (const e of ['payee-ensuite', 'non-payee']) { const r = dire([F(e, { montant_sur: false })]); assert.deepEqual(codes(r), [`${AP} 1`]); assert.match(r.liste.lignes[0].papier, /facture lisible/); }
});

test('achats de décembre : couverte seulement par une opération « facture de l\'exercice » qui n\'a que cette facture', () => {
  const f = F('payee-ensuite', { cle: 'a#0' }), v = (o, etat = 'lu') => ({ etat, operations: [{ id: 'o1', statut: 'facture-de-l-exercice', pieces: ['a#0'], ...o }] });
  assert.deepEqual(codes(dire([f], { veille: v({}) })), [LU]);
  for (const x of [v({ pieces: ['a#0', 'b#0'] }), v({ statut: 'a-prouver', motif: 'jour-non-imprime' }), v({ statut: 'dette-deja-ecrite' }), v({}, 'inconnu'), null]) assert.deepEqual(codes(dire([f], { veille: x })), [`${AE} 1`]);
});

test('à prouver : papier gardé ; papiers sans nature comptés ; avec des factures à écrire : les deux raisons', () => {
  const r = dire([F('a-prouver'), F('payee-ensuite'), F('payee')], { sans_nature: [{ cle: 'z#0', date: null }], autres_natures: { assurance: 3 } });
  assert.deepEqual(codes(r), [`${AE} 1`, `${AP} 2`]); assert.deepEqual(r.liste.autres_natures, { assurance: 3 });
  assert.deepEqual(r.liste.lignes.map((x) => x.sort), ['a-prouver', 'a-ecrire', 'a-prouver']); assert.ok(r.liste.lignes.filter((x) => x.sort === 'a-prouver').every((x) => x.papier));
});

test('code qui vient du calcul ou inconnu : non lues, bloquante, jamais un papier réclamé', () => {
  for (const code of ['sans-lien', 'ligne-introuvable', 'fait-introuvable', 'lien-sans-code', 'lien-ref-paiement-vendeur-non-configure', 'lien-document-sans-demande-de-paiement', 'banque-suivante-absente', 'zorglub']) {
    const r = dire([F('payee'), F('a-prouver', { code, papier: 'x' })]); assert.deepEqual(codes(r), [NL], code); assert.equal(r.liste.etat, 'inconnu'); assert.equal(r.liste.lignes[0].papier, null);
  }
  // liste fermée : chaque code de lien connu a sa place
  for (const c of Object.keys(RAISONS_LIENS)) assert.equal(CODES_PAPIER.has(`lien-${c}`), !['ref-paiement-vendeur-non-configure', 'document-sans-demande-de-paiement'].includes(c), c);
});

test('trop tôt, vide (avec ou sans papier sans nature), non faite, illisible, incohérente : non lues, bloquante', () => {
  assert.deepEqual(codes(dire([F('payee')], { passe: false })), [NL]);
  assert.deepEqual(codes(dire([])), [NL]); assert.deepEqual(codes(dire([], { sans_nature: [{ cle: 'z', date: null }] })), [NL]);
  for (const factures of [null, { liste: null, passe: true, raison: 'trop-long' }]) assert.deepEqual(codes(facturesDites({ an: AN, factures, veille: null, ecritures: [] })), [NL]);
  const f = F('payee');
  for (const [ls, o] of [[[{ ...f, etat: 'zut' }], {}], [[{ ...f, montant_sur: undefined }], {}], [[{ ...f, cles: undefined }], {}], [[{ ...f, cles: ['autre'] }], {}], [[f, f], {}], [[f, F('payee', { cles: ['x', f.cle], cle: 'x' })], {}], [[f], { etats: { payee: 2 } }], [[f], { an: 2030 }], [[f], { version: 'factures-etat-2' }], [[f], { sans_nature: undefined }], [[f], { lignes: 'x' }]])
    assert.deepEqual([codes(dire(ls, o)), dire(ls, o).liste.raisons], [[NL], ['liste illisible']]);
});

// ---- liste : factures-etat.js
const L = (date, montant, libelle = 'CB AUTRE') => ({ id: `B1|r|${++n}#0`, compte: 'B1', date, libelle, montant });
const P = (date, montant = 1200, o = {}) => ({ cle: `P${++n}#1`, rang: 1, domaine: 'lmnp', type: 'facture', vendeur: 'Zorbek', date, montant, devise: 'EUR', montant_verifie: true, numero: `N${n}`, empreinte_fichier: `e${n}`, ...o });
const FOND = () => { const r = []; for (let d = Date.UTC(AN - 1, 0, 5); d < Date.UTC(AN + 1, 5, 30); d += 20 * 864e5) r.push(L(new Date(d).toISOString().slice(0, 10), -77, 'CB FOND')); return r; };
const banques = (ls) => Object.fromEntries([AN - 1, AN, AN + 1].map((a) => [a, [...FOND(), ...ls].filter((l) => l.date.startsWith(String(a)))]));
const lie = (p, l) => ({ piece: p.cle, ligne: l.id, regle: 'unique', raison: null, raison_code: null }), non = (p, raison_code = 'aucune-ligne-au-montant') => ({ piece: p.cle, ligne: null, regle: null, raison: 'raison', raison_code });
const etat = (pieces, liens, ls = [], o = {}) => facturesEtat({ an: AN, pieces, bases: [{ liens }, { liens: [] }], banques: banques(ls), plateformes: ['plateo'], ...o });

test('sans lien calculé : dit avant le type, la plateforme et le montant ; une copie suffit ; un code du calcul l\'emporte toujours', () => {
  const code = (p) => etat([p], []).lignes[0].code, OCR = { montant_verifie: false, montant_ocr: true };
  for (const o of [{}, { type: 'appel-fonds' }, { vendeur: 'Plateo' }, OCR]) assert.equal(code(P('2031-12-05', 1200, o)), 'sans-lien', JSON.stringify(o));
  const a = P('2031-12-05', 1200, { numero: 'F7' }), b = P('2031-12-05', 1200, { numero: 'F7', ...OCR });
  for (const ps of [[a, b], [b, a]]) { assert.equal(etat(ps, [non(b)]).lignes[0].code, 'sans-lien'); assert.equal(etat(ps, [non(a, 'ref-paiement-vendeur-non-configure'), non(b)]).lignes[0].code, 'lien-ref-paiement-vendeur-non-configure'); }
});

test('code du calcul dit avant un chèque au montant, un appel de fonds, une plateforme ; même entre copies, dans tout ordre de codes', () => {
  const chq = L('2031-12-20', -1200, 'CHEQUE 0001');
  for (const [o, code] of [[{}, 'ref-paiement-vendeur-non-configure'], [{ type: 'appel-fonds' }, 'ref-paiement-vendeur-non-configure'], [{ vendeur: 'Plateo' }, 'zorglub'], [{}, null]]) { const p = P('2031-12-05', 1200, o); assert.equal(etat([p], [non(p, code)], [chq]).lignes[0].code, `lien-${code || 'sans-code'}`); }
  const p = P('2031-12-05'); assert.equal(etat([p], [non(p)], [chq]).lignes[0].code, 'cheque-au-montant');
  // « cheque-… » est avant « lien-… » dans l'alphabet : la priorité vient bien du calcul
  const a = P('2031-12-05', 1200, { numero: 'F8' }), b = P('2031-12-05', 1200, { numero: 'F8' });
  assert.equal(etat([a, b], [non(a), non(b, 'zorglub')], [chq]).lignes[0].code, 'lien-zorglub');
});

test('même identifiant de fichier rangé dans les deux années : une seule clé, liste lisible', () => {
  const p = P('2031-05-05'), l = L('2031-05-06', -1200, 'CB ZORBEK'), x = etat([p, { ...p }], [lie(p, l)], [l]);
  assert.deepEqual(x.lignes.map((y) => y.cles), [[p.cle]]); assert.deepEqual(facturesDites({ an: AN, factures: { liste: x, passe: true, raison: null }, veille: null, ecritures: [] }).codes, [{ code: LU }]);
});

test('l\'op du journal donne la liste du passage', () => {
  assert.match(readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), /rangerJournalLmnp\(Number\(u\.get\('an'\)\), undefined, \(await import\('\.\/_compta_factures_etat\.js'\)\)\.facturesDuPassage\)/);
  assert.match(readFileSync(new URL('../api/_compta_journal_lmnp.js', import.meta.url), 'utf8'), /calculer\(an, \{ factures \}\)/);
});

test('gérant : fait disparu ou aucun fait = fait introuvable, même pour une part ; fait sans date = à prouver', () => {
  const p = P('2031-12-02'), g = (faits, dates, o = {}) => etat([p], [{ piece: p.cle, ligne: null, gerant: { source: 'g', faits, ...o }, regle: 'gerant-1:ligne', raison: null }], [], { datesGerant: new Map(dates) }).lignes[0].code;
  assert.equal(g(['f1'], []), 'fait-introuvable'); assert.equal(g([], []), 'fait-introuvable'); assert.equal(g(['f1'], [], { reste: 60 }), 'fait-introuvable'); assert.equal(g(['f1'], [['f1', null]]), 'gerant-sans-date');
});

test('montant sûr : une copie vérifiée et le même montant partout ; clés de toutes les copies', () => {
  const a = P('2031-12-05', 1200, { numero: 'F7' }), b = P('2031-12-05', 1200, { numero: 'F7', montant_verifie: false, montant_ocr: true }), l = L('2032-01-05', -1200, 'CB ZORBEK'), x = etat([a, b], [lie(a, l), non(b)], [l]).lignes[0];
  assert.deepEqual([x.etat, x.montant_sur, x.cles], ['payee-ensuite', true, [a.cle, b.cle].sort()]);
  const y = etat([b], [lie(b, l)], [l]).lignes[0]; assert.deepEqual([y.etat, y.montant_sur], ['payee-ensuite', false]);
});

test('papiers sans nature ou sans domaine, de l\'année ou sans date : listés ; autres natures de l\'année : comptées', () => {
  const a = P('2031-05-05', 1, { type: null }), b = P(null, 1, { domaine: null }), c = P('2032-05-05', 1, { type: null }), d = P('2031-05-05', 1, { type: 'assurance' }), e = P('2032-05-05', 1, { type: 'assurance' }), q = P('2031-05-05', 1, { type: null, domaine: 'perso' });
  const r = etat([a, b, c, d, e, q], []); assert.deepEqual(r.sans_nature.map((x) => x.cle), [a.cle, b.cle].sort()); assert.deepEqual(r.autres_natures, { assurance: 1 }); assert.equal(r.lignes.length, 0);
  // une copie dont la nature est lue suffit, sauf si sa date la contredit ; la copie sans date est couverte
  const f32 = { ...a, cle: 'copie#1', type: 'facture', date: '2032-12-05' };
  assert.deepEqual(etat([a, f32], []).sans_nature.map((x) => x.cle).length, 1); assert.equal(etat([{ ...a, date: null }, f32], []).sans_nature.length, 0);
  assert.equal(etat([a, { ...a, cle: 'copie#1', type: 'ticket' }], []).sans_nature.length, 0);
});

// ---- passage : api/_compta_factures_etat.js
async function monde(pieces, ls, suite) {
  const depot = depotMemoire(), bs = banques(ls);
  for (const [an, p] of pieces) await depot.etatEcrire(`base-pieces:lmnp:${an}:${p.cle.split('#')[0]}`, { fichier: p.cle.split('#')[0], nom: 'x.pdf', empreinte: p.empreinte_fichier, pieces: [p] });
  for (const a of [AN - 1, AN, AN + 1]) await depot.etatEcrire(`base-banque:${a}`, { maj: `m${a}`, lignes: bs[a] });
  await depot.etatEcrire(`base-liens:${AN}`, { maj: 'l1', liens: avecCodes(joindre(pieces.filter(([a]) => a === AN).map(([, p]) => p), bs[AN])) });
  if (suite) await depot.etatEcrire(`base-liens:${AN + 1}`, { maj: 'l2', liens: [], ...suite });
  return depot;
}
test('facture de décembre notée après les liens de l\'année suivante, prélèvement imprimé en janvier, même prix tous les mois : reliée dans ce passage, à écrire ; reportées rangées jamais relues', async () => {
  const p = P('2031-12-20', 4000, { preleve_le: '2032-01-05', montant_preleve: 4000, remarque: 'prélevé le 05/01/2032' }), ls = ['2031-12-05', '2032-01-05', '2032-02-05'].map((d) => L(d, -4000, 'PRLV ZORBEK'));
  const attente = { type: 'lmnp', statut: 'piece-attendue', regle: 'x' }, depot = await monde([[AN, p]], ls.map((l) => ({ ...l, ...attente })), { reportees: [{ piece: p.cle, lignes: ['B1|r|perimee#0'], regle: 'unique', exercice: AN }] });
  const { valeur, reponse } = await facturesDuPassage(AN, { depot, le: 't' }); assert.equal(reponse.ok, true);
  const x = valeur.lignes[0]; assert.deepEqual([x.etat, x.paiement && x.paiement.lignes], ['payee-ensuite', [ls[1].id]], JSON.stringify(x)); assert.equal(valeur.suite, true);
  assert.equal((await depot.etatLire(CLE_FACTURES(AN))).lignes.length, 1);
});
test('liens de l\'année suivante absents : dit au journal ; rangement plus long que le délai : aucune liste, le journal part', async () => {
  const p = P('2031-12-20'); assert.equal((await facturesDuPassage(AN, { depot: await monde([[AN, p]], [], null) })).valeur.suite, false);
  const depot = await monde([[AN, p]], [], {}), e = depot.etatEcrire.bind(depot); let fini; const attendu = new Promise((ok) => { fini = ok; });
  depot.etatEcrire = async (k, v) => { await new Promise((ok) => setTimeout(ok, 40)); await e(k, v); fini(); };
  assert.deepEqual(await facturesDuPassage(AN, { depot, attente: 15 }), { reponse: { ok: false, code: 'trop-long' }, valeur: null }); await attendu;
});

// ---- validation : journal-validable.js
const PF = { journaux: { lmnp: { comptes: {}, attente: '471000', virement_interne: '580000' } }, prets: [], courus: null };
const jeu = (raisons, factures) => { const v = copie(juste('lmnp', { an: AN, entite: 'LMNP' })); v.journal.raisons = [{ code: 'operations-hors-comptes-suivis-a-prouver' }, { code: 'achats-de-decembre-carte-lus' }, ...raisons]; if (factures) v.journal.listes.factures = factures; return v; };
const M = (j) => jugerJournal({ entite: 'LMNP', an: AN, jour: '2032-06-01', a_jour: true, journal: j }, PF);
const vues = (r) => r.raisons.map((x) => x.vu).filter((x) => /factures de/.test(x) || /^factures-de/.test(x));
const TXT = 'factures de l\'exercice, à prouver';
test('validation : à prouver = en attente (3 = 3), sans montant, pas validable ; à écrire et non lues bloquent ; lues : rien', () => {
  const trois = dire([F('a-prouver'), F('a-prouver'), F('a-prouver')]), r = M(jeu(trois.codes, trois.liste));
  assert.deepEqual(vues(r), []); assert.deepEqual(r.en_attente.par_raison.filter((x) => x.vu === TXT).map((x) => [x.nombre, x.montant, x.mesure]), [[3, 0, false]]); assert.equal(r.validable, false);
  const e = dire([F('non-payee'), F('a-prouver')]); assert.deepEqual(vues(M(jeu(e.codes, e.liste))), [AE]);
  assert.deepEqual(vues(M(jeu([{ code: NL }]))), [NL], 'journal d\'avant ce lot ou liste absente');
  const l = dire([F('payee')]); assert.deepEqual(vues(M(jeu(l.codes, l.liste))), []);
});
test('validation : aucun état dit, états contraires, nombre absent, nul ou différent de la liste : bloque', () => {
  const t = dire([F('a-prouver')]), faux = 'factures de l\'exercice contradictoires';
  assert.deepEqual(vues(M(jeu([], t.liste))), ['factures de décembre non payées non dites']);
  for (const rs of [[{ code: LU }], [{ code: AP }], [{ code: AP, nombre: 0 }], [{ code: AP, nombre: 2 }], [{ code: AP, nombre: 1 }, { code: LU }], [{ code: AP, nombre: 1 }, { code: AP, nombre: 1 }], [{ code: AP, nombre: 1 }, { code: NL }], [{ code: AP, nombre: 1 }, { code: AE, nombre: 1 }]]) {
    const r = M(jeu(rs, t.liste)); assert.ok(vues(r).includes(faux), JSON.stringify(rs)); assert.ok(!r.en_attente.par_raison.some((x) => x.vu === TXT));
  }
  const l = dire([F('payee')]), mal = (/** @type {any} */ o) => vues(M(jeu(l.codes, { ...l.liste, ...o }))).includes(faux);
  assert.ok(!mal({})); for (const o of [{ sorts: {} }, { etat: 'inconnu' }, { sorts: { calcul: 1 } }, { lignes: [{ cle: 'x', sort: 'calcul', code: 'x', papier: null }] }, { sorts: { payee: 1, 'achat-de-decembre': 1 } }]) assert.ok(mal(o), JSON.stringify(o));
  assert.ok(vues(M(jeu(t.codes, { ...t.liste, lignes: [] }))).includes(faux)); assert.ok(vues(M(jeu(t.codes))).includes(faux));
});
test('codes connus du message du robot, de la forme et de l\'écran', () => {
  const E = createRequire(import.meta.url)('../config/forme-journaux.json').journaux.lmnp.exigences['.journal.raisons[].code'].valeurs;
  for (const [c, v] of [[AE, 'B'], [NL, 'B'], [AP, 'N'], [LU, 'N']]) { assert.ok(RAISONS.includes(c)); assert.equal(E[c], v); }
});
