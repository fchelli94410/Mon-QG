// Lot cloture-exercice-1 (étape 77, e5 ; fiche docs/lancements/LOT-cloture-exercice-1.json) : fermer un exercice et tenir le verrou.
// Vrais modules e2 (validation) et e3 (correction), dépôt en mémoire. Sociétés, comptes et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as M from '../compta/preuves/cloture-exercice.js';
import { cleValidation, etatGel, validerJournal } from '../compta/preuves/journal-fige.js';
import { proposerCorrections } from '../compta/preuves/journal-corrections.js';
import { creerFaits, stockageMemoire, cleJeu } from '../api/_faits.js';

const { VERSION_CLOTURE, anneeValidable, cleCloture, etatExercice, jugerCloture, lireCloture, periodeExercice, permettreEcriture } = M;
const AN = 2031, FIN = '2031-12-31', REG = { premiereAnnee: AN, societes: ['SOCA', 'SOCB'] }, VRAI = { juger: () => ({ validable: true, raisons: [] }) };
const LE_V = new Date('2032-02-01T09:00:00.000Z'), LE_C = new Date('2032-03-01T09:00:00.000Z');
const l = (compte, debit, credit, x = {}) => ({ compte, aux: null, debit, credit, statut: 'prouve', raison: null, lettrage: null, preuve: null, ...x });
const e = (source, num, d, c, m, x = {}) => ({ journal: 'BQ1', num, date: '2031-03-15', piece: source, lib: `libellé ${source}`, source, origine: 'banque', lignes: [l(d, m, 0), l(c, 0, m)], ...x });
const A = e('a', 'BQ1-000001', '606300', '512010', 1000), B = e('b', 'BQ1-000002', '615200', '512010', 700), A2 = e('a', 'BQ1-000001', '615200', '512010', 1000); // inventé
const codes = (r) => r.raisons.map((x) => x.code);
const ABS = { lu: true, presente: false }, cle = (valeur) => ({ lu: true, presente: true, valeur }), PAS = { etat: 'absente' };

/** gel rendu par le vrai etatGel sur un journal validé par le vrai validerJournal */
async function geler(es = [A, B], an = AN, entite = 'SOCA', le = LE_V) {
  const s = stockageMemoire(), valeur = { an, ecritures: es }, k = cleJeu(`journal-${entite.toLowerCase()}`, an, valeur);
  const v = validerJournal({ entite, an, jeu: { cle: k, valeur }, cleVerifiee: k, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: le, ficheLue: { presente: false } });
  assert.equal(v.ok, true, v.erreur); await s.inserer([[k, valeur], [cleValidation(entite, an), v.fiche]]);
  const g = await etatGel(creerFaits(s), entite, an); assert.equal(g.etat, 'ok', g.erreur); return g;
}
/** corrections proposées par le vrai e3 : le compte de a change */
const corriger = (g) => proposerCorrections({ entite: 'SOCA', an: AN, valide: { entite: 'SOCA', an: AN, valeur: g.valide }, corrections: [], recalcul: entrees([A2, B]).recalcul, jour: '2032-02-10', a_jour: true, cloture: 'ouvert', versions: {} }, VRAI).corrections;
const lecture = (gel, x = {}) => ({ entite: 'SOCA', an: AN, cloture: ABS, gel, corrections: ABS, ...x });
const entrees = (es, x = {}) => ({ recalcul: { entite: 'SOCA', an: AN, valeur: { an: AN, ecritures: es } }, a_jour: true, suivantOuvert: false, versions: { valide: 'v1', recalcul: 'v1' }, ...x });
const demande = (gel, x = {}) => ({ lecture: lecture(gel), precedente: null, auteur: 'utilisateur', maintenant: LE_C, entrees: entrees([A, B]), ...x });
const J = (x, reg = REG) => jugerCloture(x, reg, VRAI);
const refuse = (r, ...attendus) => { assert.equal(r.closable, false); assert.equal(r.fiche, null); assert.equal(r.cle, null); assert.deepEqual(codes(r), attendus); };

test('période : l\'exercice entier ; année illisible refusée', () => {
  assert.deepEqual(periodeExercice(AN), { debut: '2031-01-01', fin: FIN });
  for (const x of ['2031', 31, 2031.5, null, undefined, 12031]) assert.throws(() => periodeExercice(/** @type {any} */ (x)), /annee-illisible/);
});

test('exercice fini, validé, sans écart : closable, fiche complète, sans montant ; la clé ne ressemble pas à l\'ancienne clôture', async () => {
  const g = await geler(), r = J(demande(g));
  assert.deepEqual(r.raisons, []); assert.equal(r.closable, true); assert.equal(r.precedente, 'cabinet'); assert.equal(r.cle, 'journal-clos:soca:2031'); assert.equal(r.cle, cleCloture('SocA', AN));
  const { empreinte, ...c } = r.fiche.corrections; assert.match(empreinte, /^[0-9a-f]{64}$/); assert.deepEqual(c, { nombre: 0 });
  assert.deepEqual({ ...r.fiche, corrections: 0 }, { version: VERSION_CLOTURE, entite: 'SOCA', an: AN, debut: '2031-01-01', fin: FIN, jour: '2032-03-01', le: LE_C.toISOString(), auteur: 'utilisateur', valide: { cle: g.fiche.cle, empreinte: g.fiche.empreinte, le: LE_V.toISOString() }, corrections: 0 });
  assert.equal(lireCloture(true, r.fiche, 'SOCA', AN).etat, 'ok'); assert.doesNotMatch(JSON.stringify(r), /1000|700|606300|libellé/); // inventé
});

test('journal pas validé, fiche de validation en erreur ou d\'une autre société : nommés, e3 pas appelé', async () => {
  const jamais = { juger: () => { throw new Error('e3 appelé'); } }, g = await geler();
  refuse(jugerCloture(demande(PAS), REG, jamais), 'journal-non-valide');
  const m = jugerCloture(demande({ etat: 'erreur', erreur: 'journal validé modifié' }), REG, jamais); refuse(m, 'journal-valide-illisible'); assert.equal(m.raisons[0].detail, 'journal validé modifié');
  for (const x of [null, undefined, {}, await geler([A, B], AN, 'SOCB'), await geler([A, B].map((y) => ({ ...y, date: '2030-03-15' })), 2030), { ...g, fiche: { ...g.fiche, empreinte: 'x' } }]) refuse(jugerCloture(demande(x), REG, jamais), 'journal-valide-illisible');
});

test('correction en attente, e3 bloqué ou en erreur : pas closable ; correction validée : closable, comptée', async () => {
  const g = await geler(), p = J(demande(g, { entrees: entrees([A2, B]) })); refuse(p, 'corrections-en-attente'); assert.equal(p.raisons[0].detail, 2);
  const b = J(demande(g, { entrees: entrees([A]) })); refuse(b, 'corrections-bloquees'); assert.deepEqual(b.raisons[0].detail, ['disparue-sans-raison']);
  refuse(J(demande(g, { entrees: entrees([A, B], { a_jour: false }) })), 'corrections-bloquees');
  for (const x of [undefined, null, {}, entrees([A, B], { recalcul: { entite: 'SOCB', an: AN, valeur: { ecritures: [A, B] } } }), entrees([A, B], { recalcul: { entite: 'SOCA', an: 2030, valeur: { ecritures: [A, B] } } }), entrees('x')]) refuse(J(demande(g, { entrees: x })), 'corrections-illisibles');
  const corr = corriger(g);
  const r = J(demande(g, { lecture: lecture(g, { corrections: cle(corr) }), entrees: entrees([A2, B]) })); assert.deepEqual(r.raisons, []); assert.equal(r.fiche.corrections.nombre, 2);
  // une raison donnée à e3 lui arrive telle quelle
  const d = J(demande(g, { entrees: entrees([A], { raisons: [{ source: 'b', raison: 'piece-annulee' }] }) })); refuse(d, 'corrections-en-attente');
});

test('corrections non lues, illisibles, ou sans journal validé : jamais une liste vide par défaut', async () => {
  const g = await geler();
  for (const [c, code] of [[undefined, 'corrections-non-lues'], [{ lu: false, presente: false }, 'corrections-non-lues'], [{ lu: true }, 'corrections-non-lues'], [cle('x'), 'corrections-illisibles'], [cle(null), 'corrections-illisibles']]) {
    const x = lecture(g, { corrections: /** @type {any} */ (c) }); assert.deepEqual(etatExercice(x, REG), { etat: 'a-prouver', raison: code, valide: true }); refuse(J(demande(g, { lecture: x })), /** @type {string} */ (code));
  }
  // chaque correction et leur chaîne sont lues : une seule abîmée = à prouver, verrou fermé
  const bon = corriger(g);
  for (const v of [[null], [1], ['x'], [{}], new Array(3), [A], [bon[0]], [bon[1]], [bon[1], bon[0]], [...bon, null], [bon[0], { ...bon[1], num: bon[0].num }]]) {
    const x = lecture(g, { corrections: cle(v) }); assert.deepEqual(etatExercice(x, REG), { etat: 'a-prouver', raison: 'corrections-illisibles', valide: true }); assert.equal(permettreEcriture({ lecture: x, nature: 'correction', date: FIN }, REG).raison, 'cloture-a-prouver'); refuse(J(demande(g, { lecture: x })), 'corrections-illisibles');
  }
  assert.equal(permettreEcriture({ lecture: lecture(g, { corrections: cle(bon) }), nature: 'correction', date: FIN }, REG).permis, true);
  assert.deepEqual(etatExercice(lecture({ ...g, valide: { ecritures: 'x' } }), REG), { etat: 'a-prouver', raison: 'journal-valide-illisible', valide: null });
  assert.deepEqual(etatExercice(lecture(PAS, { corrections: cle([A]) }), REG), { etat: 'a-prouver', raison: 'corrections-sans-journal-valide', valide: false });
});

test('écarts sans écriture : rendus, sans bloquer ; règle du programme changée : signal', async () => {
  const g = await geler(), r = J(demande(g, { entrees: entrees([{ ...A, lib: 'autre', lignes: [{ ...A.lignes[0], statut: 'a-prouver' }, A.lignes[1]] }, B], { versions: { valide: 'v1', recalcul: 'v2' } }) }));
  assert.equal(r.closable, true); assert.equal(r.ecarts.libelles, 1); assert.equal(r.ecarts.comptables, 0); assert.deepEqual(r.signaux, ['regle-changee']);
  const p = J(demande(g, { entrees: entrees([{ ...A, lignes: [{ ...A.lignes[0], statut: 'a-prouver' }, A.lignes[1]] }, B]) })); assert.equal(p.closable, true); assert.equal(p.ecarts.preuves_perdues, 1); assert.deepEqual(p.signaux, []);
});

test('exercice pas fini à l\'heure de Paris, instant absent, avant la validation, clôture tardive', async () => {
  const g = await geler(), tot = await geler([A, B], AN, 'SOCA', new Date('2031-06-01T00:00:00.000Z')), a = (x) => J(demande(tot, { maintenant: new Date(x) }));
  refuse(a('2031-12-31T22:59:59.000Z'), 'exercice-pas-fini'); assert.equal(a('2031-12-31T23:00:00.000Z').closable, true); assert.equal(a('2031-12-31T23:00:00.000Z').fiche.jour, '2032-01-01');
  for (const x of [undefined, null, '2032-03-01', new Date('x')]) refuse(J(demande(g, { maintenant: x })), 'instant-absent');
  refuse(J(demande(g, { maintenant: new Date(LE_V.getTime() - 1) })), 'cloture-avant-validation'); assert.equal(J(demande(g, { maintenant: LE_V })).closable, true);
  assert.deepEqual(J(demande(g, { maintenant: new Date('2032-12-31T12:00:00.000Z') })).signaux, []); const t = J(demande(g, { maintenant: new Date('2033-01-01T12:00:00.000Z') })); assert.equal(t.closable, true); assert.deepEqual(t.signaux, ['cloture-tardive']);
});

test('ordre des années : première année sans précédente, avant = cabinet, après = exige la première close ; même règle pour valider', async () => {
  const E = (an) => [A, B].map((x) => ({ ...x, date: `${an}-03-15` })), g31 = await geler(), g32 = await geler(E(2032), 2032, 'SOCA', new Date('2033-02-01T00:00:00.000Z'));
  const l31 = lecture(g31, { cloture: cle(J(demande(g31)).fiche) }), en32 = { recalcul: { entite: 'SOCA', an: 2032, valeur: { ecritures: E(2032) } }, a_jour: true, suivantOuvert: false, versions: { valide: 'v1', recalcul: 'v1' } };
  const d32 = (precedente) => J({ lecture: lecture(g32, { an: 2032 }), precedente, auteur: 'utilisateur', maintenant: new Date('2033-03-01T00:00:00.000Z'), entrees: en32 });
  const bon = d32(l31); assert.deepEqual(bon.raisons, []); assert.equal(bon.precedente, 'close');
  const doute = { ...l31, corrections: { lu: false, presente: false } };
  for (const p of [null, undefined, lecture(g31), doute, { ...l31, entite: 'SOCB' }, { ...l31, an: 2030 }, 'close']) { refuse(d32(p), 'precedente-pas-close'); assert.deepEqual(anneeValidable({ entite: 'SOCA', an: 2032, precedente: /** @type {any} */ (p) }, REG), { ok: false, raison: 'precedente-pas-close', precedente: null }); }
  assert.deepEqual(anneeValidable({ entite: 'SOCA', an: 2032, precedente: l31 }, REG), { ok: true, raison: null, precedente: 'close' });
  assert.deepEqual(anneeValidable({ entite: 'soca', an: AN, precedente: null }, REG), { ok: true, raison: null, precedente: 'cabinet' });
  assert.equal(anneeValidable({ entite: 'SOCA', an: 2030, precedente: null }, REG).raison, 'annee-du-cabinet');
  const v = lecture(PAS, { an: 2030 }); assert.deepEqual(etatExercice(v, REG), { etat: 'clos', raison: 'annee-du-cabinet', valide: null }); refuse(J(demande(PAS, { lecture: v })), 'annee-du-cabinet');
  assert.deepEqual(permettreEcriture({ lecture: v, nature: 'ecriture', date: '2030-05-05' }, REG), { permis: false, raison: 'exercice-clos' });
});

test('réglages : absents ou illisibles = erreur ; entité inconnue refusée ; les vrais réglages sont lisibles', async () => {
  const g = await geler();
  for (const reg of [undefined, null, {}, { ...REG, premiereAnnee: undefined }, { ...REG, premiereAnnee: '2031' }, { premiereAnnee: AN }]) { refuse(J(demande(g), /** @type {any} */ (reg === undefined ? null : reg)), 'reglage-illisible'); assert.equal(etatExercice(lecture(g), /** @type {any} */ (reg)).etat, 'a-prouver'); }
  for (const x of ['SOCZ', '', null, 3]) { refuse(J(demande(g, { lecture: lecture(PAS, { entite: x }) })), 'entite-inconnue'); assert.deepEqual(etatExercice(lecture(PAS, { entite: /** @type {any} */ (x) }), REG).etat, 'a-prouver'); assert.equal(anneeValidable({ entite: /** @type {any} */ (x), an: AN, precedente: null }, REG).ok, false); }
  refuse(J(demande(g, { lecture: lecture(g, { an: '2031' }) })), 'annee-illisible');
  // à la racine des réglages, pas « cloture.premiereAnnee » : la première année tenue passe sans précédente, celle d'avant est du cabinet
  const req = createRequire(import.meta.url), societes = Object.keys(req('../config/journal-entites.json').entites);
  for (const [entite, c] of [['LMNP', req('../config/lmnp.json')], [societes[0], req('../config/gestion.json')]]) { const reg = { premiereAnnee: c.premiereAnnee, societes }; assert.equal(anneeValidable({ entite, an: c.premiereAnnee, precedente: null }, reg).precedente, 'cabinet'); assert.equal(anneeValidable({ entite, an: c.premiereAnnee - 1, precedente: null }, reg).raison, 'annee-du-cabinet'); }
});

test('déjà clos, fiche illisible ou nulle, clé non lue : jamais une seconde fiche, jamais « ouvert »', async () => {
  const g = await geler(), f = J(demande(g)).fiche, avec = (c) => lecture(g, { cloture: c });
  assert.deepEqual(etatExercice(avec(cle(f)), REG), { etat: 'clos', raison: null, valide: true }); refuse(J(demande(g, { lecture: avec(cle(f)) })), 'deja-clos');
  for (const x of [null, {}, 'x', { ...f, version: 'z' }, { ...f, entite: 'SOCB' }, { ...f, an: 2030 }, { ...f, fin: '2031-12-30' }, { ...f, jour: '2032-03-02' }, { ...f, debut: '2031-01-02' }, { ...f, jour: FIN, le: '2031-12-31T12:00:00.000Z', valide: { ...f.valide, le: '2031-06-01T00:00:00.000Z' } }, { ...f, valide: { ...f.valide, empreinte: 'x' } }, { ...f, corrections: { nombre: 0, empreinte: 'x' } }, { ...f, le: 'x' }, { ...f, auteur: 'robot' }, { ...f, valide: null }, { ...f, valide: { ...f.valide, le: '2032-04-01T00:00:00.000Z' } }, { ...f, corrections: { nombre: -1, empreinte: f.corrections.empreinte } }]) {
    assert.deepEqual(etatExercice(avec(cle(x)), REG), { etat: 'a-prouver', raison: 'fiche-illisible', valide: true }); refuse(J(demande(g, { lecture: avec(cle(x)) })), 'fiche-illisible'); }
  for (const c of [undefined, null, { lu: false, presente: false }, { presente: false }, { lu: true }]) assert.deepEqual(etatExercice(avec(/** @type {any} */ (c)), REG), { etat: 'a-prouver', raison: 'cloture-non-lue', valide: null });
  assert.equal(lireCloture(true, f, 'SOCA', /** @type {any} */ ('2031')).etat, 'illisible');
  assert.equal(etatExercice(avec(ABS), REG).etat, 'ouvert'); assert.deepEqual(etatExercice(lecture(PAS), REG), { etat: 'ouvert', raison: null, valide: false });
  assert.equal(etatExercice(lecture({ etat: 'erreur', erreur: 'x' }), REG).etat, 'a-prouver');
  for (const x of [null, undefined, 3, {}]) { assert.equal(etatExercice(/** @type {any} */ (x), REG).etat, 'a-prouver'); assert.equal(jugerCloture(/** @type {any} */ (x), REG).closable, false); assert.equal(permettreEcriture(/** @type {any} */ (x), REG).permis, false); assert.equal(anneeValidable(/** @type {any} */ (x), REG).ok, false); }
});

test('changé après la clôture : autre validation, validation absente, correction ajoutée = à prouver, verrou fermé', async () => {
  const g = await geler(), f = cle(J(demande(g)).fiche), autre = await geler([A2, B]), refaite = await geler([A, B], AN, 'SOCA', new Date('2032-02-02T00:00:00.000Z'));
  for (const [x, code] of [[lecture(autre, { cloture: f }), 'journal-valide-change'], [lecture(refaite, { cloture: f }), 'journal-valide-change'], [lecture(PAS, { cloture: f }), 'journal-non-valide'], [lecture(g, { cloture: f, corrections: cle(corriger(g)) }), 'corrections-changees'], [lecture({ etat: 'erreur', erreur: 'journal validé absent' }, { cloture: f }), 'journal-valide-illisible']]) {
    const s = etatExercice(/** @type {any} */ (x), REG); assert.deepEqual([s.etat, s.raison], ['a-prouver', code]); assert.deepEqual(permettreEcriture({ lecture: /** @type {any} */ (x), nature: 'correction', date: FIN }, REG), { permis: false, raison: 'cloture-a-prouver' });
  }
});

test('verrou : selon la nature, la validation, la date d\'écriture', async () => {
  const g = await geler(), f = cle(J(demande(g)).fiche), P = (lec, nature, date) => { const r = permettreEcriture({ lecture: lec, nature, date }, REG); assert.equal(r.permis, r.raison === null); return r.raison; };
  const libre = lecture(PAS), valide = lecture(g), clos = lecture(g, { cloture: f });
  assert.equal(P(libre, 'ecriture', '2031-05-05'), null); assert.equal(P(libre, 'ecriture', '2031-01-01'), null); assert.equal(P(libre, 'ecriture', FIN), null); assert.equal(P(libre, 'correction', FIN), 'journal-non-valide');
  assert.equal(P(valide, 'ecriture', '2031-05-05'), 'journal-valide'); assert.equal(P(valide, 'correction', FIN), null); assert.equal(P(valide, 'correction', '2031-12-30'), 'correction-pas-au-dernier-jour');
  for (const n of ['ecriture', 'correction']) { assert.equal(P(clos, n, FIN), 'exercice-clos'); assert.equal(P(lecture({ etat: 'erreur' }), n, FIN), 'cloture-a-prouver'); assert.equal(P(lecture(undefined), n, FIN), 'cloture-a-prouver'); }
  for (const d of ['2030-12-31', '2032-01-01', '2031-02-30', '31/12/2031', null, undefined]) assert.equal(P(libre, 'ecriture', d), 'date-hors-periode');
  assert.equal(P(libre, 'autre', FIN), 'nature-inconnue'); assert.equal(P(valide, undefined, FIN), 'nature-inconnue');
});

test('bout en bout : validé, clos, puis fait nouveau = écarts listés, aucune écriture ; aucune fonction ne rouvre', async () => {
  const g = await geler(), c = lecture(g, { cloture: cle(J(demande(g)).fiche) }), s = etatExercice(c, REG);
  const p = proposerCorrections({ entite: 'SOCA', an: AN, valide: { entite: 'SOCA', an: AN, valeur: g.valide }, corrections: [], recalcul: entrees([A2, B]).recalcul, jour: '2032-05-01', a_jour: true, cloture: /** @type {any} */ (s.etat), versions: {} }, VRAI);
  assert.equal(p.etat, 'clos'); assert.deepEqual(p.corrections, []); assert.deepEqual(p.ecarts.comptables, ['a']);
  assert.deepEqual(Object.keys(M).sort(), ['VERSION_CLOTURE', 'anneeValidable', 'cleCloture', 'etatExercice', 'jugerCloture', 'lireCloture', 'periodeExercice', 'permettreEcriture']);
});

test('entrées de e3 transmises telles quelles : comparaison, remplacement, écriture d\'un autre exercice ; location meublée le jour où e2 la prendra', async () => {
  const g = await geler(); /** @type {any} */ let vu = null; const espion = { juger: (x) => { vu = x; return { validable: true, raisons: [] }; } };
  jugerCloture(demande(g, { entrees: entrees([A, B], { comparaison: { ici: 1 } }) }), REG, espion); assert.deepEqual(vu.comparaison, { ici: 1 }); assert.equal(vu.jour, '2032-03-01'); assert.equal(vu.a_jour, true);
  jugerCloture(demande(g), REG, espion); assert.equal('comparaison' in vu, false);
  const C2 = { ...A2, source: 'c', piece: 'c' }; refuse(J(demande(g, { entrees: entrees([C2, B], { remplacements: [{ ancienne: 'a', nouvelle: 'c' }] }) })), 'corrections-en-attente');
  refuse(J(demande(g, { entrees: entrees([A], { raisons: [{ source: 'b', raison: 'autre-exercice', voisin: { an: 2032, source: 'v' } }], voisins: [{ an: 2032, etat: 'ouvert', ecritures: [{ ...B, source: 'v', date: '2032-01-02' }] }] }) })), 'corrections-en-attente');
  // valeur rangée de la location meublée : le journal est à l'intérieur
  const lm = { an: AN, journal: { ecritures: [A, B] } }, gl = { etat: 'ok', fiche: { ...g.fiche, entite: 'LMNP' }, valide: lm };
  const r = J(demande(gl, { lecture: lecture(gl, { entite: 'LMNP' }), entrees: entrees([], { recalcul: { entite: 'LMNP', an: AN, valeur: lm } }) })); assert.deepEqual(r.raisons, []); assert.equal(r.cle, 'journal-clos:lmnp:2031');
});

test('auteur : l\'utilisateur seul ; casse du nom sans effet ; location meublée sans gel ; plusieurs raisons, une fois, ordre fixe', async () => {
  const g = await geler(); for (const a of ['robot', undefined, '']) refuse(J(demande(g, { auteur: a })), 'auteur-non-permis');
  const m = J(demande(g, { lecture: { ...lecture(g), entite: 'soca' } })); assert.deepEqual(m.fiche, J(demande(g)).fiche);
  assert.deepEqual(etatExercice({ ...lecture(g, { cloture: cle(m.fiche) }), entite: 'soca' }, REG).etat, 'clos');
  refuse(J(demande(PAS, { lecture: lecture(await etatGel(creerFaits(stockageMemoire()), 'LMNP', AN), { entite: 'LMNP' }) })), 'journal-non-valide');
  const r = J({ lecture: lecture(PAS, { an: 2032, corrections: { lu: false, presente: false } }), precedente: null, auteur: 'robot', maintenant: new Date('2032-05-01T00:00:00.000Z') });
  refuse(r, 'auteur-non-permis', 'exercice-pas-fini', 'journal-non-valide', 'corrections-non-lues', 'precedente-pas-close');
});
