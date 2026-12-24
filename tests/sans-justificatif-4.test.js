// Lot SJ-2d (23/12/2026) : POST op=sans-justificatif, enregistrer ou annuler un choix. Le journal est celui du vrai calcul, sur une base
// en mémoire ; un test au moins par cas et par panne de docs/lancements/LOT-SJ-2d.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { opSansJustificatif } from '../api/_compta_sans_justificatif.js';
import { CLE_DECISIONS } from '../api/_compta_journal_lmnp.js';
import { CLE_RECHERCHE } from '../api/_compta_recherche.js';
import home from '../api/home.js';
import { guard, isLoggedIn, send, setSessionCookie } from '../api/_lib.js';
import { depotMemoire, depotSupabase } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { cleLigne } from '../compta/preuves/recherche-papier.js';
import { VERSION_DECISIONS, lireDecisions } from '../compta/preuves/sans-justificatif.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { AN, BIENS, CFG, CFGC, D, IMPOT, LE, MAJ, P, PLAFOND, S1, TOUTES, decider, fouille, idDe, monde } from './monde-sans-justificatif.js';

const CLE = CLE_DECISIONS(AN), QUAND = '2032-02-01T08:00:00.000Z';
const C = (/** @type {number} */ rang, o = {}) => ({ an: AN, ligne: idDe(rang), choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, ...o });
const NON = (/** @type {number} */ rang, o = {}) => ({ an: AN, ligne: idDe(rang), choix: 'ne-pas-compter', ...o });
const RETIRE = (/** @type {number} */ rang) => ({ an: AN, ligne: idDe(rang), annuler: true });
const options = { isLoggedIn: () => true, porte: async () => {}, maintenant: () => QUAND };
/** envoi d'une demande par une personne connectée @param {any} m @param {any} body @param {any} [x] */
const poste = (m, body, x = {}) => m.appel({ method: 'POST', body }, { ...options, ...x });
const lue = (/** @type {any} */ m) => m.depot.etatLire(CLE);
const accepte = async (/** @type {any} */ m, /** @type {any} */ body, deja = false, /** @type {any} */ x = {}) => { const r = await poste(m, body, x); assert.deepEqual([r.s, r.c], [200, { ok: true, code: null, deja }]); };
/** refusé avec ce statut et ce code, message en mots fixes, rien écrit */
const refuse = async (/** @type {any} */ m, /** @type {any} */ body, /** @type {number} */ s, /** @type {string} */ code, /** @type {any} */ x = {}) => {
  const avant = structuredClone(await lue(m)), r = await poste(m, body, x); assert.deepEqual([r.s, r.c.ok, r.c.code], [s, false, code]); assert.deepEqual(Object.keys(r.c), ['ok', 'code', 'message']); assert.ok(r.c.message); assert.deepEqual(await lue(m), avant);
};
const etats = (/** @type {any} */ v) => v.decisions.map((/** @type {any} */ x) => [x.id, x.etat, x.code]);

test('compter : valeurs de la base seules écrites, visible tout de suite, comptée à part après le calcul, prouvé inchangé', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -4000)] }), avant = await m.vue();
  await accepte(m, C(1, { montant: -1, date: '2030-01-01', libelle: 'FAUX', compte: 'B', plus: 1, recherche: 'faux', le: 'hier' }));
  const decision = { ...D(P(1, -3490)), le: QUAND, recherche: { le: LE, mails: 'rien', documents: 'rien', vu: false } };
  assert.deepEqual(await lue(m), { version: VERSION_DECISIONS, decisions: { [idDe(1)]: decision }, historique: [{ le: QUAND, ligne: idDe(1), avant: null, apres: decision }] });
  const v = await m.vue(); assert.equal(v.code, 'choix-a-calculer'); assert.equal(v.charges, null); assert.deepEqual(v.depenses.map((/** @type {any} */ x) => x.id), [idDe(2)]); assert.deepEqual(etats(v), [[idDe(1), 'pas-calculee', null]]);
  await m.calculer(); const w = await m.vue(); assert.equal(w.a_jour, true); assert.deepEqual(etats(w), [[idDe(1), 'comptee', null]]); assert.equal(w.charges.sans_justificatif, 3490); assert.equal(w.charges.prouve, avant.charges.prouve); assert.deepEqual(w.depenses.map((/** @type {any} */ x) => x.id), [idDe(2)]);
});

test('ne pas compter : ni logement, ni nature, ni année écrits, même envoyés ; pas-comptee, charges inchangées', async () => {
  const m = await monde(), avant = (await m.vue()).charges; await accepte(m, NON(1, { bien: 'b1', nature: 'internet', annee_charge: AN }));
  const d = (await lue(m)).decisions[idDe(1)]; assert.deepEqual([d.choix, d.bien, d.nature, d.annee_charge], ['ne-pas-compter', null, null, null]);
  await m.calculer(); const v = await m.vue(); assert.deepEqual(etats(v), [[idDe(1), 'pas-comptee', null]]); assert.deepEqual(v.charges, avant);
});

test('annuler avant et après le calcul, changer d\'avis : la dernière décision seule, historique complet ; annuler sans décision = rien écrit', async () => {
  const m = await monde(), suite = async () => (await lue(m)).historique.map((/** @type {any} */ h) => [h.avant && h.avant.bien, h.apres && h.apres.bien, h.apres && h.apres.choix]);
  await accepte(m, RETIRE(1), true); assert.equal(await lue(m), null);
  await accepte(m, C(1)); await accepte(m, RETIRE(1)); assert.deepEqual((await lue(m)).decisions, {}); assert.deepEqual((await m.vue()).depenses.map((/** @type {any} */ x) => x.id), [idDe(1)]); await accepte(m, RETIRE(1), true);
  await accepte(m, C(1)); await m.calculer(); assert.equal((await m.vue()).charges.sans_justificatif, 3490); await accepte(m, RETIRE(1)); const v = await m.vue(); assert.equal(v.code, 'choix-a-calculer'); assert.equal(v.depenses.length, 1); await m.calculer(); assert.equal((await m.vue()).charges.sans_justificatif, 0);
  await accepte(m, C(1)); await accepte(m, C(1, { bien: 'b2' })); await accepte(m, NON(1)); assert.deepEqual(Object.values((await lue(m)).decisions).map((/** @type {any} */ d) => d.choix), ['ne-pas-compter']);
  assert.deepEqual(await suite(), [[null, 'b1', 'compter'], ['b1', null, null], [null, 'b1', 'compter'], ['b1', null, null], [null, 'b1', 'compter'], ['b1', 'b2', 'compter'], ['b2', null, 'ne-pas-compter']]);
});

test('double appui : même choix à une autre heure, ou recherche refaite à l\'identique = deja, une seule ligne d\'historique', async () => {
  const p = P(1, -3490), m = await monde({ lignes: [p] }); await accepte(m, C(1)); const avant = structuredClone(await lue(m));
  await accepte(m, C(1), true, { maintenant: () => '2032-03-01T08:00:00.000Z' }); await m.depot.etatEcrire(CLE_RECHERCHE + AN, { ...fouille([p]), le: '2032-01-05T02:00:00.000Z' }); await accepte(m, C(1), true); assert.deepEqual(await lue(m), avant);
  // la base rend les clés dans un autre ordre
  const envers = (/** @type {any} */ v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse().map(([k, w]) => [k, envers(w)])) : Array.isArray(v) ? v.map(envers) : v);
  await m.depot.etatEcrire(CLE, envers(avant)); await accepte(m, C(1), true); assert.equal((await lue(m)).historique.length, 1);
  const o = await monde(), depot = Object.assign(Object.create(coupe(o.depot, 0, async () => {})), { etatEcrireSi: async (/** @type {any[]} */ ...a) => { await o.depot.etatEcrireSi(a[0], envers(a[1]), a[2]); throw new Error('coupée'); } }); await accepte(o, C(1), false, { depot }); assert.equal((await lue(o)).historique.length, 1);
  // les deux envois en même temps
  const n = await monde(), r = await Promise.all([poste(n, C(1)), poste(n, C(1))]); assert.deepEqual(r.map((x) => [x.s, x.c.deja]).sort(), [[200, false], [200, true]]); assert.equal((await lue(n)).historique.length, 1);
});

test('ligne inconnue, crédit, hors de la liste, « constructor » : ligne-inconnue ; corps sans ligne lisible, deux actions ou aucune : demande-illisible, rien lu', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, 3490, { regle: 'recette', verdict: null, date: '2031-11-20' })] });
  for (const ligne of [idDe(9), idDe(2), 'constructor', '__proto__', 'toString']) { await refuse(m, C(1, { ligne }), 400, 'ligne-inconnue'); await accepte(m, { an: AN, ligne, annuler: true }, true); }
  let lus = 0; const compte = new Proxy({}, { get: () => () => { lus++; return null; } }), x = { depot: compte, faits: compte, porte: async () => { lus++; } };
  const { an: _an, ...sansAn } = C(1), { ligne: _l, ...sansLigne } = C(1), { choix: _c, ...sansChoix } = C(1);
  for (const b of [sansAn, sansLigne, sansChoix, C(1, { an: 'x' }), C(1, { an: 1999 }), C(1, { ligne: 5 }), C(1, { ligne: '' }), C(1, { ligne: null }), C(1, { annuler: true }), C(1, { annuler: false }), C(1, { choix: 'autre' }), { an: AN, ligne: idDe(1), annuler: 'oui' }, { an: AN, annuler: true }, {}, [], [C(1)], 'texte', '{', '[]', 'null', '5']) await refuse(m, b, 400, 'demande-illisible', x);
  // corps que le serveur n'arrive pas à lire
  const r = await m.appel(Object.defineProperty({ method: 'POST' }, 'body', { enumerable: true, value: undefined }), { ...options, ...x }); assert.equal(r.s, 400);
  /** @type {any} */ let vu; await opSansJustificatif({ method: 'POST', url: '/', headers: {}, get body() { throw new Error('JSON'); } }, {}, { send: (_r, s, c) => { vu = [s, c.code]; }, guard: () => true, ...options, ...x }); assert.deepEqual(vu, [400, 'demande-illisible']); assert.equal(lus, 0);
  // texte JSON lisible : accepté comme un objet
  await accepte(m, JSON.stringify(C(1)));
});

test('refus du juge : même code pour les deux choix ; impôt, part privée : ne pas compter reste permis', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, 3490, { date: '2031-03-20', regle: 'recette', verdict: null }), P(3, -7100, { verdict: { pieces: ['p'] } }), P(4, -8000, { regle: IMPOT }), P(5, -9000, { bien: 'Bien Deux' })], cfgClassement: { ...CFGC, quotesParts: { 'Bien Deux': 1 } } });
  for (const [rang, code] of /** @type {[number, string][]} */ ([[1, 'remboursement-possible'], [3, 'papier-possible']])) for (const q of [C(rang), NON(rang)]) await refuse(m, q, 400, code);
  for (const [rang, code] of /** @type {[number, string][]} */ ([[4, 'nature-contraire'], [5, 'part-privee']])) { await refuse(m, C(rang), 400, code); await accepte(m, NON(rang)); }
});

test('nature, logement, année : refusés un à un, avec leur code', async () => {
  const m = await monde({ lignes: [P(1, -PLAFOND - 1), P(2, -3000, { bien: 'Bien Deux' })] });
  for (const nature of ['meuble', 'autre', 'inconnue', 'fournitures', undefined, null, ['internet'], 5]) await refuse(m, C(1, { nature }), 400, 'nature-refusee');
  for (const bien of ['commun', 'b9', undefined, null, 'Bien Un', ['b1'], 5]) await refuse(m, C(1, { bien }), 400, 'logement-a-dire');
  await refuse(m, C(2, { bien: 'b1' }), 400, 'logement-a-dire'); await accepte(m, C(2, { bien: 'b2' }));
  for (const annee_charge of [undefined, null, String(AN), AN + 0.5]) await refuse(m, C(1, { annee_charge }), 400, 'annee-a-dire'); await refuse(m, C(1, { annee_charge: AN - 1 }), 400, 'autre-annee');
  // le logement connu d'une ligne n'est plus dans les réglages
  const n = await monde({ lignes: [P(1, -3000, { bien: 'Bien Parti' })] }); await refuse(n, C(1), 400, 'logement-a-dire'); await accepte(n, NON(1));
});

test('mail au même montant ou document possible : la recherche du jour doit avoir été montrée', async () => {
  for (const [etat, mails, documents] of [['montant-dans-un-mail', 'montant-trouve', 'rien'], ['montant-seul', 'pas-finie', 'possible']]) {
    const m = await monde({ recherche: { 1: { etat, complet: false, avec: mails === 'montant-trouve' ? 1 : 0 } } }), jour = { le: LE, mails, documents };
    for (const q of [C(1), NON(1)]) for (const vu of [undefined, true, null, {}, { ...jour, le: '2031-12-30T02:00:00.000Z' }, { ...jour, mails: 'rien' }, { ...jour, documents: 'pas-tous-lus' }]) await refuse(m, { ...q, vu }, 400, 'a-regarder');
    await accepte(m, C(1, { vu: { ...jour, plus: 1 } })); assert.deepEqual((await lue(m)).decisions[idDe(1)].recherche, { ...jour, vu: true });
  }
  // rien à regarder : « vu » envoyé quand même n'est jamais écrit vrai
  const m = await monde(); await accepte(m, C(1, { vu: { le: LE, mails: 'rien', documents: 'rien' } })); assert.equal((await lue(m)).decisions[idDe(1)].recherche.vu, false); await accepte(m, C(1), true);
});

test('recherche pas finie : acceptée et écrite telle quelle ; jamais faite : compter refusé, ne pas compter accepté', async () => {
  const m = await monde({ recherche: { dossiers: false, 1: { etat: 'mails-non-finis', complet: false } } }); await accepte(m, C(1)); assert.deepEqual((await lue(m)).decisions[idDe(1)].recherche, { le: LE, mails: 'pas-finie', documents: 'pas-tous-lus', vu: false });
  const n = await monde({ recherche: null }); await refuse(n, C(1), 400, 'recherche-pas-faite'); await accepte(n, NON(1)); assert.deepEqual((await lue(n)).decisions[idDe(1)].recherche, { le: null, mails: 'pas-faite', documents: 'pas-faite', vu: false });
});

/** dépôt où un autre appareil écrit juste avant nos `fois` premières écritures @param {any} depot @param {number} fois @param {(n: number) => Promise<any>} autre */
const coupe = (depot, fois, autre) => { let n = 0; return Object.assign(Object.create(depot), { etatPlusieurs: depot.etatPlusieurs && depot.etatPlusieurs.bind(depot), etatLire: depot.etatLire.bind(depot), etatLireMaj: depot.etatLireMaj.bind(depot), etatEcrireSi: async (/** @type {any[]} */ ...a) => { if (n < fois) await autre(++n); return depot.etatEcrireSi(...a); } }); };

test('deux appareils en même temps : lignes différentes = les deux gardées ; même ligne = le dernier gagne, les deux dans l\'historique', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -4000)] }), autre = (/** @type {any} */ q) => coupe(m.depot, 1, async () => { const lu = await m.depot.etatLireMaj(CLE), v = lireDecisions(lu ? lu.valeur : null), d = { ...D(P(2, -4000)), ...q.d }; assert.ok(v.ok); await m.depot.etatEcrireSi(CLE, { version: VERSION_DECISIONS, decisions: { ...v.decisions, [q.id]: d }, historique: [...(lu?.valeur.historique || []), { le: QUAND, ligne: q.id, avant: null, apres: d }] }, lu ? lu.maj : null); });
  await accepte(m, C(1), false, { depot: autre({ id: idDe(2) }) }); let v = await lue(m); assert.deepEqual(Object.keys(v.decisions).sort(), [idDe(1), idDe(2)].sort()); assert.deepEqual(v.historique.map((/** @type {any} */ h) => h.ligne), [idDe(2), idDe(1)]);
  await accepte(m, NON(1), false, { depot: autre({ id: idDe(1), d: { bien: 'b2' } }) }); v = await lue(m); assert.equal(v.decisions[idDe(1)].choix, 'ne-pas-compter'); assert.equal(v.historique.length, 4); assert.equal(v.historique[3].avant.bien, 'b2');
  // tout est recontrôlé à chaque essai : le journal n'est plus à jour au second
  const n = await monde({ lignes: [P(1, -3490)] }), r = await poste(n, C(1), { depot: coupe(n.depot, 1, async () => { await decider(n.depot, {}); await n.depot.etatEcrire(`base-liens:${AN}`, { maj: 'autre', liens: [] }); }) }); assert.deepEqual([r.s, r.c.code], [409, 'a-recalculer']);
});

test('clé toujours changée par d\'autres : cinq essais, puis 503, rien écrit par nous', async () => {
  const m = await monde(); let vus = 0; const r = await poste(m, C(1), { depot: coupe(m.depot, 99, async (n) => { vus = n; await decider(m.depot, {}); }) }); assert.deepEqual([r.s, r.c.code, vus], [503, 'occupe', 5]); assert.deepEqual((await lue(m)).decisions, {}); assert.match(r.dit, /enregistrer occupe 5$/);
});

test('clé ou historique d\'une autre forme : 500, jamais écrasée, annuler compris ; la liste et le calcul le disent aussi', async () => {
  const m = await monde(), h = { le: QUAND, ligne: idDe(1), avant: null, apres: null }, bon = { version: VERSION_DECISIONS, decisions: {} };
  for (const x of [{ version: 'autre', decisions: {} }, 'x', { ...bon, decisions: { a: { choix: '?' } } }, { ...bon, historique: 'x' }, { ...bon, historique: null }, { ...bon, historique: {} }, { ...bon, historique: [5] }, { ...bon, historique: [{ ...h, le: 5 }] }, { ...bon, historique: [{ ...h, ligne: undefined }] }, { ...bon, historique: [{ ...h, avant: 'x' }] }, { ...bon, historique: [{ ...h, apres: undefined }] }]) {
    await m.depot.etatEcrire(CLE, x); for (const q of [C(1), RETIRE(1)]) await refuse(m, q, 500, 'decisions-illisibles'); assert.equal((await m.vue()).code, 'decisions-illisibles'); assert.equal((await m.calculer()).code, 'decisions-illisibles');
  }
  // clé d'avant ce lot, sans historique : lisible, l'historique commence ici
  const n = await monde({ decisions: { [idDe(1)]: D(P(1, -3490)) } }); assert.equal((await n.vue()).a_jour, true); await accepte(n, RETIRE(1)); assert.equal((await lue(n)).historique.length, 1); assert.equal(lireDecisions({ ...bon, historique: [h, h] }).ok, true);
});

test('journal pas à jour, absent, en erreur ou sans réglages : enregistrer 409 avec son code, annuler possible', async () => {
  const p = P(1, -3490), decisions = { [idDe(1)]: D(p) }, essai = async (/** @type {any} */ o, /** @type {string} */ code, /** @type {(m: any) => any} */ f = () => {}, /** @type {any} */ x = {}) => { const m = await monde({ lignes: [p, P(2, -4000)], decisions, ...o }); await f(m); await refuse(m, C(2), 409, code, x); await refuse(m, NON(2), 409, code, x); await accepte(m, RETIRE(1), false, x); assert.deepEqual((await lue(m)).decisions, {}); };
  await essai({}, 'a-recalculer', (m) => m.depot.etatEcrire(`base-liens:${AN}`, { maj: 'autre', liens: [] })); await essai({}, 'a-recalculer', (m) => m.ranger(MAJ, [{ ...p, libelle: 'AUTRE' }])); await essai({ sans: ['verdicts'] }, 'a-recalculer');
  await essai({ sansCalcul: true }, 'pas-calcule'); await essai({}, 'journal-en-erreur', async (m) => { const cle = `base-journal-lmnp:${AN}`; await m.depot.etatEcrire(cle, { an: AN, sources: {}, erreur: 'x' }); });
  const { sans_justificatif: _s, ...sans } = CFG; await essai({}, 'reglages-absents', (m) => m.calculer({ cfg: sans }), { cfg: sans });
  // totaux non sûrs : la liste est bonne, le choix est permis
  const m = await monde({ ecartBanque: 5 }); assert.equal((await m.vue()).code, 'totaux-non-surs'); await accepte(m, C(1));
});

test('facture citée ou charge ailleurs après la validation : refusée au calcul suivant, hors des totaux, visible et annulable', async () => {
  const m = await monde(); await accepte(m, C(1)); await m.calculer(); assert.equal((await m.vue()).charges.sans_justificatif, 3490);
  const n = await monde({ lignes: [P(1, -3490, { verdict: { pieces: ['p'] } })], decisions: (await lue(m)).decisions }), v = await n.vue(); assert.deepEqual(etats(v), [[idDe(1), 'refusee', 'papier-possible']]); assert.equal(v.charges.sans_justificatif, 0); assert.deepEqual(v.depenses, []); await refuse(n, C(1), 400, 'papier-possible'); await accepte(n, RETIRE(1));
  // le remboursement arrive après
  const r = await monde({ lignes: [P(1, -3490), P(2, 3490, { date: '2031-03-20', regle: 'recette', verdict: null })], decisions: (await lue(m)).decisions }), w = await r.vue(); assert.deepEqual(etats(w), [[idDe(1), 'refusee', 'remboursement-possible']]); assert.equal(w.charges.sans_justificatif, 0); await accepte(r, RETIRE(1));
});

test('choix arrivé pendant le calcul de nuit : gardé, jamais dit à jour sans lui', async () => {
  const m = await monde({ lignes: [P(1, -3490), P(2, -4000)] }); await accepte(m, C(1)); let arrive = 0; const depot = Object.create(m.depot);
  for (const k of ['etatEcrire', 'etatEcrirePlusieurs', 'listeEcrire']) if (m.depot[k]) depot[k] = async (/** @type {any[]} */ ...a) => { if (!arrive++) await accepte(m, C(2)); return m.depot[k](...a); };
  await m.calculer({ depot }); assert.ok(arrive); const v = await m.vue(); assert.equal(v.code, 'choix-a-calculer'); assert.equal(v.charges, null); assert.deepEqual(Object.keys((await lue(m)).decisions).sort(), [idDe(1), idDe(2)].sort());
  await m.calculer(); const w = await m.vue(); assert.equal(w.a_jour, true); assert.equal(w.charges.sans_justificatif, 7490);
});

test('mail trouvé après la validation : décision gardée, recherche du jour rendue avec elle ; revalidée = réécrite, vue', async () => {
  const p = P(1, -3490), m = await monde({ lignes: [p] }); await accepte(m, C(1)); await m.calculer(); const jour = { le: '2032-01-09T02:00:00.000Z', mails: 'montant-trouve', documents: 'rien' };
  await m.depot.etatEcrire(CLE_RECHERCHE + AN, { ...fouille([p], { 1: { etat: 'montant-dans-un-mail', complet: false, avec: 1 } }), le: jour.le });
  let [d] = (await m.vue()).decisions; assert.equal(d.etat, 'comptee'); assert.deepEqual(d.recherche, { le: LE, mails: 'rien', documents: 'rien', vu: false }); assert.deepEqual(d.recherche_du_jour, jour);
  await refuse(m, C(1), 400, 'a-regarder'); await accepte(m, C(1, { vu: jour })); [d] = (await m.vue()).decisions; assert.deepEqual(d.recherche, { ...jour, vu: true }); assert.equal((await lue(m)).historique.length, 2);
  // ligne partie de la banque : pas de recherche du jour, jamais « rien »
  await m.ranger(MAJ, []); [d] = (await m.vue()).decisions; assert.equal(d.recherche_du_jour, null);
});

test('écriture ratée : réponse perdue = enregistré une fois ; vraie panne = 503, rien dit enregistré ; lecture ratée = 503', async () => {
  const m = await monde(), base = coupe(m.depot, 0, async () => {}), panne = async () => { throw new Error('secret interne'); };
  await accepte(m, C(1), false, { depot: Object.assign(Object.create(base), { etatEcrireSi: async (/** @type {any[]} */ ...a) => { await m.depot.etatEcrireSi(...a); throw new Error('coupée'); } }) }); assert.equal((await lue(m)).historique.length, 1); await accepte(m, C(1), true);
  const n = await monde(), avec = (/** @type {any} */ o) => ({ depot: Object.assign(Object.create(coupe(n.depot, 0, async () => {})), o) });
  await refuse(n, C(1), 503, 'ecriture-ratee', avec({ etatEcrireSi: panne })); for (const q of [C(1), RETIRE(1)]) await refuse(n, q, 503, 'lecture-ratee', avec({ etatLireMaj: panne })); await refuse(n, C(1), 503, 'lecture-ratee', { faits: { jeuActif: panne } }); await refuse(n, C(1), 500, 'erreur', { biensConnus: 5 });
  // relecture ratée elle aussi : 503, et le nouvel envoi dit « deja » si l'écriture était passée
  let lectures = 0; const perdu = { etatLireMaj: async (/** @type {string} */ c) => { if (lectures++) throw new Error('muette'); return n.depot.etatLireMaj(c); }, etatEcrireSi: async (/** @type {any[]} */ ...a) => { await n.depot.etatEcrireSi(...a); throw new Error('coupée'); } };
  const r = await poste(n, C(1), avec(perdu)); assert.deepEqual([r.s, r.c.code], [503, 'lecture-ratee']); assert.doesNotMatch(r.dit + JSON.stringify(r.c), /secret|muette|coupée/); await accepte(n, C(1), true);
});

test('part d\'un paiement de carte : la date d\'achat de la base est écrite, la dépense est comptée', async () => {
  const id = `A|${S1}|1#1`, m = await monde({ sansCalcul: true }), vs = [{ ligne: id, verdict: 'a-prouver', raison: 'x', pieces: [] }], u = { ...m.us[0], id, date_achat: '2031-02-20' }, l = { id, date: u.date, montant: u.montant, libelle: 'ZORGLUB 1' };
  await m.depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [{ ...l, compte: 'A' }] }); await m.depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: vs });
  await m.jeu('classement', AN, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(vs), lignes: [u] }, '2026-01-03'); const f = fouille([P(1, -3490)]); f.lignes[0] = { ...f.lignes[0], id, ligne: cleLigne(l) }; await m.depot.etatEcrire(CLE_RECHERCHE + AN, f);
  await m.calculer(); await accepte(m, C(1, { ligne: id })); assert.equal((await lue(m)).decisions[id].date_achat, '2031-02-20'); await m.calculer(); assert.deepEqual(etats(await m.vue()), [[id, 'comptee', null]]);
});

test('sauvegarde trop vieille ou invérifiable : 423, rien lu ni écrit, annuler compris', async () => {
  const m = await monde({ decisions: { [idDe(1)]: D(P(1, -3490)) } }), porte = async () => { throw Object.assign(new Error('secret'), { status: 423 }); };
  for (const q of [NON(1), RETIRE(1)]) { let lus = 0; await refuse(m, q, 423, 'sauvegarde', { porte, depot: new Proxy({}, { get: () => () => { lus++; } }) }); assert.equal(lus, 0); }
});

test('accès : personne connectée seulement ; robot, session de lecture, jeton de service et inconnu = 401, rien lu ; aiguillage de /api/home', async () => {
  let lus = 0; const compte = new Proxy({}, { get: () => () => { lus++; return null; } }), x = { depot: compte, faits: compte, porte: async () => { lus++; } };
  const env = { ...process.env }, reglages = ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE', 'CRON_SECRET']; for (const k of reglages) process.env[k] = k.repeat(4);
  try {
    const vrai = async (/** @type {any} */ headers) => { /** @type {any} */ const res = { statusCode: 0, setHeader() {}, end() {} }; await opSansJustificatif({ url: '/api/home?op=sans-justificatif', method: 'POST', headers, body: C(1) }, res, { send, guard, isLoggedIn, ...x }); return res.statusCode; };
    const lecture = `qg_lecture=${createHmac('sha256', 'ROBOT_LECTURE'.repeat(4)).update('mon-qg-lecture-v1').digest('hex')}`;
    for (const h of [{}, { cookie: lecture }, { cookie: 'qg=faux' }, { authorization: `Bearer ${'CRON_SECRET'.repeat(4)}` }, { authorization: `Bearer ${'APP_PASSWORD'.repeat(4)}` }]) assert.equal(await vrai(h), 401, JSON.stringify(h)); assert.equal(lus, 0);
    let cookie = ''; setSessionCookie({ setHeader: (/** @type {string} */ _n, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    // sauvegarde vérifiée par la vraie porte quand rien ne la remplace : base muette = 423
    const garde = [globalThis.fetch, process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY]; process.env.SUPABASE_URL = 'https://x.invalid'; process.env.SUPABASE_SERVICE_KEY = 'SUPABASE'.repeat(3); let demandes = 0;
    try { globalThis.fetch = async () => { demandes++; return new Response('[]', { status: 200 }); }; const m = await monde(), r = await poste(m, C(1), { porte: undefined }); assert.deepEqual([r.s, r.c.code], [423, 'sauvegarde']); assert.ok(demandes); assert.equal(await lue(m), null); }
    finally { globalThis.fetch = garde[0]; for (const [i, k] of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY'].entries()) { if (garde[i + 1] === undefined) delete process.env[k]; else process.env[k] = garde[i + 1]; } }
    // par /api/home : connectée, la demande arrive bien ici (corps refusé avant toute lecture) ; sans connexion 401
    for (const [headers, statut, code] of /** @type {[any, number, string][]} */ ([[{ cookie }, 400, 'demande-illisible'], [{}, 401, 'login']])) { let corps = ''; const res = { statusCode: 0, setHeader() {}, end(/** @type {string} */ c) { corps = c; } }; await home({ url: '/api/home?op=sans-justificatif', method: 'POST', headers, query: { op: 'sans-justificatif' }, body: {} }, res); assert.equal(res.statusCode, statut); if (statut === 400) assert.equal(JSON.parse(corps).code, code); }
  } finally { for (const k of reglages) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; } }
  const m = await monde(), r = await m.appel({ method: 'POST', body: C(1) }, { porte: async () => {} }); assert.equal(r.s, 401); assert.equal(await lue(m), null);
});

test('une seule clé écrite : liasse, signature, versions et journal intacts ; journal du serveur sans montant, libellé ni ligne', async () => {
  const m = await monde(), ecrits = /** @type {string[]} */ ([]), depot = coupe(m.depot, 0, async () => {}), si = depot.etatEcrireSi; Object.assign(depot, { etatEcrireSi: (/** @type {any[]} */ ...a) => { ecrits.push(a[0]); return si(...a); } }); for (const k of ['etatEcrire', 'etatEcrirePlusieurs', 'listeEcrire']) depot[k] = async () => { ecrits.push(k); };
  const r = await poste(m, C(1), { depot }), s = await poste(m, RETIRE(1), { depot }); assert.deepEqual(ecrits, [CLE, CLE]); assert.equal(r.dit, `sans-justificatif ${AN} enregistrer ok 1`); assert.equal(s.dit, `sans-justificatif ${AN} annuler ok 1`);
});

test('test croisé : toute réponse possible acceptée ici est comptée par le juge, toute réponse refusée l\'est aussi', async () => {
  const ps = [P(1, -3490), P(2, -PLAFOND - 1), P(3, -7100, { regle: IMPOT }), P(4, -5000, { bien: 'Bien Deux' }), P(5, -6000, { verdict: { pieces: ['p'] } }), P(6, -6500, { bien: 'Bien Un' }), P(7, -1234), P(8, 1234, { regle: 'recette', verdict: null, date: '2031-03-20', libelle: 'PLOUC 8' })], cfgClassement = { ...CFGC, quotesParts: { b1: 1 } };
  const m = await monde({ lignes: ps, cfgClassement }); let oui = 0, non = 0;
  for (const p of ps.slice(0, 7)) {
    const reponses = [NON(p.rang), ...['b1', 'b2', 'commun', 'b9'].flatMap((bien) => [...TOUTES, 'meuble', 'autre'].flatMap((nature) => [AN, AN - 1].map((annee_charge) => C(p.rang, { bien, nature, annee_charge }))))];
    for (const q of reponses) {
      await m.depot.etatEcrire(CLE, null); await m.calculer(); const r = await poste(m, q);
      if (r.s !== 200) await decider(m.depot, { [q.ligne]: { ...D(p), choix: q.choix, bien: q.bien ?? null, nature: q.nature ?? null, annee_charge: q.annee_charge ?? null } });
      await m.calculer(); const [d] = (await m.vue()).decisions; if (r.s === 200) { oui++; assert.equal(d.etat, q.choix === 'compter' ? 'comptee' : 'pas-comptee', JSON.stringify(q)); } else { non++; assert.equal(d.etat, 'refusee', JSON.stringify([q, r.c.code])); }
    }
  }
  assert.ok(oui > 10 && non > 100, `${oui} acceptées, ${non} refusées`);
});

test('dépôt en mémoire : écriture conditionnelle, dates toujours croissantes', async () => {
  const d = depotMemoire([]); assert.equal(await d.etatLireMaj('k'), null); assert.equal(await d.etatEcrireSi('k', 1, 'x'), false); assert.equal(await d.etatEcrireSi('k', 1, null), true); assert.equal(await d.etatEcrireSi('k', 2, null), false);
  const a = await d.etatLireMaj('k'); assert.equal(a.valeur, 1); await d.etatEcrire('k', 3); const b = await d.etatLireMaj('k'); assert.ok(b.maj > a.maj); assert.equal(await d.etatEcrireSi('k', 4, a.maj), false); assert.equal(await d.etatEcrireSi('k', 4, b.maj), true); assert.ok((await d.etatLireMaj('k')).maj > b.maj);
});

test('base : requêtes exactes de l\'écriture conditionnelle ; conflit = faux ; autre erreur ou réponse illisible = erreur', async () => {
  const env = { ...process.env }; for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY']) process.env[k] = `https://${k.length}.invalid`;
  try {
    const vus = /** @type {any[]} */ ([]); let rend = /** @type {[number, string]} */ ([200, '[]']); const depot = depotSupabase({ fetch: async (/** @type {string} */ u, /** @type {any} */ i) => { vus.push([i.method || 'GET', u.split('/rest/v1/')[1], i.body && JSON.parse(i.body), i.headers.Prefer]); const [s, t] = rend; return { ok: s < 300, status: s, text: async () => t }; } });
    assert.equal(await depot.etatLireMaj(CLE), null); rend = [200, '[{"valeur":{"a":1},"maj":"2099-01-01T00:00:00.123456+00:00"}]']; const lu = await depot.etatLireMaj(CLE); assert.deepEqual(lu, { valeur: { a: 1 }, maj: '2099-01-01T00:00:00.123456+00:00' }); assert.deepEqual(vus.pop().slice(0, 2), ['GET', `qg_etat?select=valeur,maj&cle=eq.${encodeURIComponent(CLE)}`]);
    rend = [201, '']; assert.equal(await depot.etatEcrireSi(CLE, { b: 1 }, null), true); const [methode, chemin, corps, prefer] = vus.pop(); assert.deepEqual([methode, chemin, prefer], ['POST', 'qg_etat', 'return=minimal']); assert.deepEqual([corps.length, corps[0].cle, corps[0].valeur], [1, CLE, { b: 1 }]); assert.ok(Date.parse(corps[0].maj));
    rend = [409, 'duplicate']; assert.equal(await depot.etatEcrireSi(CLE, {}, null), false); rend = [500, 'base 409 ']; await assert.rejects(depot.etatEcrireSi(CLE, {}, null)); vus.length = 0;
    rend = [200, `[{"cle":"${CLE}"}]`]; assert.equal(await depot.etatEcrireSi(CLE, { c: 1 }, lu.maj), true); const [p, q, c, r] = vus.pop(); assert.deepEqual([p, q, r], ['PATCH', `qg_etat?select=cle&cle=eq.${encodeURIComponent(CLE)}&maj=eq.2099-01-01T00%3A00%3A00.123456%2B00%3A00`, 'return=representation']); assert.deepEqual(c.valeur, { c: 1 }); assert.ok(Date.parse(c.maj) > Date.parse(lu.maj));
    rend = [200, '[]']; assert.equal(await depot.etatEcrireSi(CLE, {}, lu.maj), false); rend = [200, '']; await assert.rejects(depot.etatEcrireSi(CLE, {}, lu.maj)); rend = [409, 'x']; await assert.rejects(depot.etatEcrireSi(CLE, {}, lu.maj));
    // clés réservées aux documents lus : refusées, aucune requête
    vus.length = 0; for (const maj of [null, lu.maj]) for (const d of [depot, depotMemoire([])]) await assert.rejects(d.etatEcrireSi('fin' + ':r:2031:2031-12-31T00:00:00Z', {}, maj), /réservée/); assert.equal(vus.length, 0);
  } finally { for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; } }
});
