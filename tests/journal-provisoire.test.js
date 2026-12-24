// Lot journal-provisoire-1 (étape 66c, morceau 2) : journal provisoire d'une société pour un exercice en cours, parti de l'ouverture rangée en base.
// Un test au moins par cas et par panne de docs/lancements/LOT-journal-provisoire-1.json. Montants et lignes inventés ; réglages du dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { empreinteOuverture } from '../compta/preuves/ouverture-lue.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { demanderJournal, demanderJournalProvisoire, ouvertureEcrite, rangerJournalEntite, reponseProvisoire } from '../api/_compta_journal_entite.js';
import { journalEntite as calculer } from '../compta/faits/journal-entite.js';
import { rangerFormeFec } from '../api/_compta_fec_forme.js';
import { opAutorisee } from '../api/_compta_acces.js';
import { journalEntite, journalProvisoire } from '../compta/preuves/pieces-entite.mjs';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';

const AN = 2030, JOUR = '2030-11-20', ANNEES = { jugees: [2029], limite: '04-30' }, SOCIETES = ['FCI', 'CHELSY'];
const JOURNAL = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')).entites;
/** @param {string} E @param {any} [o] @param {any[]} [l] */
const cle = (E, o = {}, l = [['101300', -90000], ['518000', 500], ['503000', 89500]]) => {
  const lignes = l.map(([compte, s]) => ({ compte, tiers: null, debit: Math.max(s, 0), credit: Math.max(-s, 0), date: `${AN}-01-01` })), t = lignes.reduce((x, y) => x + y.debit, 0);
  const v = { an: AN, exercice_clos: AN - 1, maj: 'x', entite: E, sources: {}, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: AN - 1, date: `${AN}-01-01`, statut: 'repris-egal', raisons: [], dits: [], lignes, total_debit: t, total_credit: t, compteurs: { lignes: lignes.length }, ...o } };
  return { ...v, calcul: empreinteOuverture(v) };
};
/** base inventée : jeux posés, ouverture lue @param {string} E @param {{ jeux?: Record<string, any>, ouverture?: any, base?: any, jour?: string, an?: number, annees?: any, premiereAnnee?: number }} [o] */
const monde = async (E, o = {}) => {
  const faits = creerFaits(stockageMemoire()), an = o.an || AN; let n = 1;
  for (const [nom, v] of Object.entries(o.jeux || {})) { const k = cleJeu(nom, an, v); await faits.ajouter([[k, v], [cleFin(nom, an, new Date('2026-01-01T00:00:00Z')), { jeu: k }]]); }
  const d = () => ({ faits, base: o.base || (async () => []), maintenant: new Date(Date.UTC(2026, 0, 1, 0, n++)), jour: o.jour || JOUR, annees: o.annees || ANNEES, premiereAnnee: o.premiereAnnee || 2026,
    lireCle: async () => { const v = o.ouverture === undefined ? cle(E) : o.ouverture; if (v instanceof Error) throw v; return v; } });
  const actif = async (/** @type {string} */ nom) => { const j = await faits.jeuActif(nom, an); return j && j.valeur; }, e = E.toLowerCase();
  return { faits, d, provisoire: () => demanderJournalProvisoire(an, E, d()), definitif: () => demanderJournal(an, E, d()), range: () => actif(`journal-provisoire-${e}`), vrai: () => actif(`journal-${e}`) };
};
const COMPTES = (/** @type {string} */ E) => Object.keys(JOURNAL[E].comptes);
/** relevés et classement d'une année finie : une ligne de 100 par compte suivi, soldes égaux au journal @param {string} E @param {any} [o] */
const banque = (E, { faux = 0, sans = '', attendu = 0, interne = false } = {}) => {
  const depart = (/** @type {string} */ c) => (JOURNAL[E].comptes[c] === '512200' && JOURNAL[E].reprise && JOURNAL[E].reprise['503000'] ? 89500 : 0);
  const lignes = COMPTES(E).map((c, i) => ({ id: `${c}-1`, compte: c, date: `${AN}-02-0${i + 1}`, montant: 100, libelle: 'VIR INVENTE', regle: interne && i === 0 ? Object.keys(JOURNAL[E].contreparties).find((r) => String(JOURNAL[E].contreparties[r]) === String(JOURNAL[E].virement_interne)) : null, statut: 'a-prouver', raison: 'inventé' }));
  const colonnes = Object.keys(lignes[0]);
  return { [`classement-${E.toLowerCase()}`]: { colonnes, compteurs: { lignes: lignes.length + attendu }, lignes: lignes.map((l) => colonnes.map((k) => /** @type {any} */ (l)[k])) },
    [`releves-${E.toLowerCase()}`]: { a_prouver: [], comptes: COMPTES(E).filter((c) => c !== sans).map((c) => ({ compte: c, solde_31_12: depart(c) + 100 + (c === COMPTES(E)[0] ? faux : 0), releves: [] })) } };
};
const robot = async (/** @type {any} */ rep, /** @type {boolean} */ juger = false, fec = /** @type {any} */ ({ ok: false, absent: true, jamais_range: true })) => {
  /** @type {string[]} */ const vus = [], /** @type {string[]} */ dits = [];
  const c = await journalEntite(AN, 'FCI', /** @type {any} */ (async (/** @type {string} */ q) => { vus.push(q.replace(/&.*/, '')); if (q.startsWith('op=fecfaits')) return fec; if (rep instanceof Error) throw rep; return rep; }), (m) => dits.push(m), undefined, juger);
  return { c, vus, t: dits.slice(1).join('\n') };
};

test('exercice en cours, rien de classé : l\'ouverture au centime après la table « reprise », l\'extourne, tout « à prouver » ; robot vert', async () => {
  for (const E of SOCIETES) {
    const m = await monde(E, { jeux: { [`releves-${E.toLowerCase()}`]: Object.values(banque(E))[1] } }), r = await m.provisoire(), v = await m.range(), rep = JOURNAL[E].reprise || {};
    assert.deepEqual([r.ok, r.provisoire, r.classees, r.ecritures, r.extournes, r.papiers, r.lignesBanque, r.refusees, r.controlesOk], [true, true, false, 2, 1, 0, 0, 0, true], E);
    assert.deepEqual([r.soldes, r.arretesFaux], [undefined, undefined], 'relevés rangés : soldes pas jugés');
    assert.equal(v.provisoire, true); assert.equal(v.comparaison, null); assert.equal(v.sources.ouverture.calcul, cle(E).calcul);
    assert.deepEqual(v.ecritures[0].lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit]), [['101300', 0, 90000], [rep['518000'] || '518000', 500, 0], [rep['503000'] || '503000', 89500, 0]]);
    assert.ok(v.ecritures.every((/** @type {any} */ x) => x.date === `${AN}-01-01` && x.lignes.every((/** @type {any} */ y) => y.statut === 'a-prouver')));
    assert.equal(await m.vrai(), null, 'aucun journal définitif');
    const b = await robot(r); assert.equal(b.c, 0); assert.match(b.t, /2 écritures, dont 1 d'ouverture, 1 extourne\(s\), 0 tirée\(s\) de papiers ; 0 compte\(s\) 486 \(charges payées d'avance\) non repris ; lignes de banque pas encore classées/);
    assert.doesNotMatch(b.t, /90000|89500|900,00|::error/);
  }
});

test('relevés complets et classés : toutes les lignes, soldes jugés ; un contrôle faux = rouge, rangé quand même', async () => {
  for (const E of SOCIETES) {
    const essai = async (/** @type {any} */ o) => { const m = await monde(E, { jeux: banque(E, o) }), r = await m.provisoire(); return { r, v: await m.range(), b: await robot(r) }; };
    const n = COMPTES(E).length, bon = await essai({});
    assert.deepEqual([bon.r.classees, bon.r.lignesBanque, bon.r.lignesAttendues, bon.r.soldes, bon.r.soldesEgaux, bon.r.comptesSuivis, bon.r.controlesOk], [true, n, n, n, n, n, true], E);
    assert.deepEqual([bon.r.extournes, bon.r.papiers], [1, 0]); assert.equal(bon.b.c, 0); assert.match(bon.b.t, new RegExp(`lignes de banque ${n}/${n}, soldes de banque ${n}/${n} égaux.*grand livre pas encore comparé`));
    for (const [nom, o] of /** @type {[string, any][]} */ ([['solde faux', { faux: 1 }], ['compte sans relevé', { sans: COMPTES(E)[0] }], ['ligne pas écrite', { attendu: 1 }]])) {
      const x = await essai(o); assert.equal(x.r.controlesOk, false, `${E} ${nom}`); assert.ok(x.v, `${E} ${nom} : rangé`); assert.equal(x.b.c, 1); assert.match(x.b.t, /::error::/);
    }
    const vi = await essai({ interne: true });
    assert.equal(vi.r.virementsSoldes, false, E); assert.equal(vi.r.controlesOk, E === 'FCI', `${E} : virements internes`); assert.match(vi.b.t, /virements internes NON soldés/);
  }
});

test('arrêté de relevé faux : rouge seulement quand les lignes sont classées', async () => {
  const E = 'FCI', jeux = /** @type {any} */ (banque(E)), c = COMPTES(E)[0];
  assert.equal(JOURNAL[E].arretes, true);
  jeux['releves-fci'].comptes[0].releves = [{ au: `${AN}-06-30`, nouveau: 7, equilibre: true, operations: 1, doc: 'doc:x:1', du: `${AN}-05-31`, ancien: 0 }]; assert.equal(jeux['releves-fci'].comptes[0].compte, c);
  const m = await monde(E, { jeux }), r = await m.provisoire(); assert.deepEqual([r.arretesFaux, r.controlesOk], [1, false]); assert.match((await robot(r)).t, /1 arrêté\(s\) faux/);
  const s = await monde(E, { jeux: { 'releves-fci': jeux['releves-fci'] } }); assert.equal((await s.provisoire()).controlesOk, true);
});

test('jugement au vrai jour, des deux côtés : à juger = définitif seul ; en cours = provisoire seul ; pas commencé = refus', async () => {
  const refus = async (/** @type {any} */ o, /** @type {string} */ quoi, /** @type {string} */ code) => { const m = await monde('FCI', o), r = await /** @type {any} */ (m)[quoi](); assert.deepEqual([r.ok, r.code], [false, code]); assert.deepEqual([await m.range(), await m.vrai()], [null, null]); assert.equal((await robot(r)).c, 1); };
  await refus({ annees: { ...ANNEES, jugees: [AN] } }, 'provisoire', 'exercice-a-juger');
  await refus({ jour: `${AN + 1}-05-01` }, 'provisoire', 'exercice-a-juger');
  await refus({ jour: `${AN - 1}-12-31` }, 'provisoire', 'exercice-pas-commence');
  await refus({}, 'definitif', 'exercice-pas-a-juger');
  for (const an of [NaN, 1999, 2030.5]) assert.equal((await demanderJournalProvisoire(an, 'FCI', { jour: JOUR, annees: ANNEES })).code, 'annee-illisible');
  const m = await monde('FCI', { annees: { ...ANNEES, jugees: [AN] } }); assert.equal((await m.definitif()).ok, true); assert.ok(await m.vrai()); assert.equal(await m.range(), null);
  // sans jour ni liste donnés : le vrai jour et config/annees-jugees.json
  assert.equal((await demanderJournalProvisoire(2025, 'FCI')).code, 'exercice-a-juger'); assert.equal((await demanderJournal(2999, 'FCI')).code, 'exercice-pas-a-juger');
});

test('exercice à juger : même journal rangé qu\'avant, au caractère près', async () => {
  for (const E of SOCIETES) {
    const o = { jeux: banque(E), annees: { ...ANNEES, jugees: [AN] } }, a = await monde(E, o), b = await monde(E, o);
    await a.definitif(); await rangerJournalEntite(AN, E, b.d());
    const v = await a.vrai(); assert.deepEqual(v, await b.vrai()); assert.ok(!('provisoire' in v)); assert.ok(v.comparaison);
  }
});

test('ouverture : avant la première année = sauté ; absente = pas encore rangée ou panne selon l\'exercice d\'avant ; douteuse ou base muette = rouge, rien d\'écrit', async () => {
  const dit = async (/** @type {any} */ o) => { const m = await monde('FCI', o), r = await m.provisoire(); assert.equal(r.ok, false); assert.equal(await m.range(), null); return { r, ...(await robot(r)) }; };
  const avant = await dit({ premiereAnnee: AN + 1 }); assert.equal(avant.r.code, 'avant-premiere-annee'); assert.equal(avant.c, 0); assert.match(avant.t, /sauté/);
  const tot = await dit({ ouverture: null, annees: { jugees: [], limite: '04-30' }, jour: `${AN}-01-20` }); assert.equal(tot.r.attendue, false); assert.equal(tot.c, 0); assert.match(tot.t, /ouverture pas encore rangée/);
  const panne = await dit({ ouverture: null }); assert.equal(panne.r.attendue, true); assert.equal(panne.c, 1); assert.match(panne.t, /::error::.*ouverture-absente/);
  for (const [o, code] of /** @type {[any, string][]} */ ([[{ ...cle('FCI'), calcul: 'autre' }, 'ouverture-retouchee'], [cle('FCI', { statut: 'ecart' }), 'ouverture-ecart'], [new Error('muette'), 'lecture-ratee'], [cle('CHELSY'), 'ouverture-autre-societe']])) {
    const x = await dit({ ouverture: o }); assert.equal(x.r.code, code); assert.equal(x.c, 1); assert.match(x.t, new RegExp(`::error::.*${code}`));
  }
  const m = await monde('FCI', { base: async () => { throw new Error('base muette'); } }); await assert.rejects(m.provisoire()); assert.equal(await m.range(), null);
});

test('à-nouveaux différents de l\'ouverture ou refusés : rien de rangé, nombre dit ; autre écriture refusée = rouge, même sans ligne classée', async () => {
  const l = (/** @type {string} */ compte, /** @type {number} */ debit, /** @type {number} */ credit, /** @type {any} */ aux = null) => ({ compte, aux, debit, credit }), lues = [l('101300', 0, 9), l('401000', 9, 0, 'FX')];
  const j = (/** @type {any[][]} */ ...an) => ({ ecritures: an.map((lignes) => ({ origine: 'ouverture', lignes })) });
  assert.equal(ouvertureEcrite(j(lues), lues), true);
  for (const x of [j(), j(lues, lues), j([lues[0]]), j([...lues, l('512001', 0, 0)]), j([lues[0], l('401000', 9, 0)]), j([lues[0], l('401100', 9, 0, 'FX')]), j([l('101300', 0, 8), l('401000', 8, 0, 'FX')])]) assert.equal(ouvertureEcrite(x, lues), false, JSON.stringify(x));
  // branché : le vrai calcul, puis une ligne d'ouverture perdue ou toute l'écriture refusée
  for (const abime of [(/** @type {any} */ x) => x.ecritures[0].lignes.pop(), (/** @type {any} */ x) => x.controles.refusees.push(x.ecritures.shift())]) for (const E of SOCIETES) {
    const m = await monde(E), r = await demanderJournalProvisoire(AN, E, { ...m.d(), calcul: (/** @type {any} */ o) => { const v = calculer(o); abime(v.journal); return v; } });
    assert.deepEqual([r.ok, r.code, await m.range()], [false, 'a-nouveaux-differents', null], E);
  }
  const p = await robot({ ok: false, code: 'a-nouveaux-differents', refusees: 1, erreur: 'écriture d’à-nouveaux différente de l’ouverture lue' }); assert.equal(p.c, 1); assert.match(p.t, /1 écriture\(s\) refusée\(s\)/);
  const k = { equilibre: true, refusees: [], lignes_banque: { attendu: 0, ecritures: 0 }, soldes_banque: [], a_prouver: [], virement_interne_solde: 0, ok: true }, dire = (/** @type {any} */ x) => reponseProvisoire({ ecritures: [], controles: { ...k, ...x } }, JOURNAL.FCI, false);
  assert.equal(dire({}).controlesOk, true); assert.equal(dire({ equilibre: false }).controlesOk, false);
  const r = dire({ refusees: [{}] }); assert.equal(r.controlesOk, false); assert.match((await robot(r)).t, /::error::.*1 refusée\(s\)/);
});

test('l\'exercice devient à juger : définitif calculé à neuf, provisoire laissé tel quel ; sans jour donné, le vrai jour', async () => {
  for (const E of SOCIETES) {
    const m = await monde(E, { jeux: banque(E) }); await m.provisoire(); const avant = await m.range(), apres = { ...m.d(), jour: `${AN + 1}-05-01` };
    assert.equal((await demanderJournalProvisoire(AN, E, apres)).code, 'exercice-a-juger'); assert.equal((await demanderJournal(AN, E, apres)).ok, true);
    const v = await m.vrai(); assert.equal(v.provisoire, undefined); assert.ok(v.comparaison); assert.deepEqual(await m.range(), avant);
  }
  const an = new Date().getFullYear(), annees = { jugees: [], limite: '04-30' };
  assert.equal((await demanderJournal(an, 'FCI', { annees })).code, 'exercice-pas-a-juger');
  assert.equal((await demanderJournalProvisoire(an + 1, 'FCI', { annees })).code, 'exercice-pas-commence');
  assert.equal((await demanderJournalProvisoire(an - 2, 'FCI', { annees })).code, 'exercice-a-juger');
});

test('papiers déjà en base : comptés à part, sans écriture de fin d\'année inventée ; rien n\'est demandé au robot', async () => {
  const E = 'CHELSY', F = JOURNAL[E].od.fnp, D = JOURNAL[E].od.don, alias = Object.keys(F.alias)[0];
  const fiches = [{ id: 'f1', type_doc: F.type_doc, fournisseur: alias, periode: String(AN), date_piece: `${AN}-03-01`, montant_centimes: 1200, source: 'contenu' }, { id: 'f2', type_doc: D.type_doc, fournisseur: null, periode: null, date_piece: `${AN}-04-01`, montant_centimes: 300, source: 'contenu' }];
  const base = async (/** @type {string} */ q) => (q.startsWith('qg_pieces') ? fiches : []);
  const m = await monde(E, { base }), r = await m.provisoire(), v = await m.range();
  assert.ok(r.papiers >= 1); assert.equal(r.papiers, r.ecritures - 1 - r.extournes); assert.ok(v.ecritures.some((/** @type {any} */ x) => x.lignes.some((/** @type {any} */ l) => l.compte === D.charge))); assert.ok(v.ecritures.every((/** @type {any} */ x) => x.date !== `${AN}-12-31`));
  assert.deepEqual((await robot(r)).vus, ['op=fecfaits', 'op=journalprovisoire']);
  // 408 d'ouverture sans fournisseur : la facture de l'an dernier datée de l'exercice n'est pas écrite
  const o = cle(E, {}, [['101300', -90000], ['512001', 91200], [F.compte, -1200]]);
  const n = await monde(E, { ouverture: o, base: async (/** @type {string} */ q) => (q.startsWith('qg_pieces') ? [{ ...fiches[0], periode: String(AN - 1) }] : []) }), x = await n.provisoire();
  assert.equal(x.papiers, 0); assert.ok(!(await n.range()).ecritures.some((/** @type {any} */ y) => y.lignes.some((/** @type {any} */ l) => l.compte === F.charge)));
});

test('jeu à part : la forme du FEC ne le trouve pas ; aucun code ne le lit ; deux fois = déjà rangé ; ouverture refaite = autre jeu', async () => {
  const m = await monde('FCI'), un = await m.provisoire(), deux = await m.provisoire();
  assert.equal(un.deja, false); assert.ok(un.ecrites > 0); assert.deepEqual([deux.deja, deux.ecrites], [true, 0]); assert.match((await robot(deux)).t, /déjà rangé/);
  assert.equal((await rangerFormeFec(AN, 'FCI', { faits: m.faits, depot: { etatLire: async () => null, etatEcrire: async () => { throw new Error('écrit'); } } })).code, 'journal-absent');
  for (const f of ['_compta_liasse_entite', '_compta_fec_forme', '_compta_cases_prouvees', '_compta_piece_doc']) assert.ok(!/provisoire/.test(readFileSync(`api/${f}.js`, 'utf8')), f);
  assert.ok(!/journal-provisoire/.test(readFileSync('compta/preuves/tableau-nuit.js', 'utf8') + readFileSync('scripts/forme-journaux.mjs', 'utf8')));
  const w = cle('FCI', { dits: ['refaite'] }), r = await demanderJournalProvisoire(AN, 'FCI', { ...m.d(), lireCle: async () => w });
  assert.equal(r.deja, false); assert.equal((await m.range()).sources.ouverture.calcul, w.calcul);
});

test('robot : ancienne appli, réponse vide ou illisible, réseau coupé = rouge ; FEC en échec = arrêt avant ; à juger = passage d\'avant', async () => {
  const bon = await (await monde('FCI')).provisoire();
  assert.equal((await robot({ ok: false, erreur: 'accès refusé' })).c, 1);
  for (const x of [null, undefined, '', {}, { ok: true }, { ...bon, provisoire: undefined }, { ...bon, ecritures: '2' }, { ...bon, aProuver: -1 }, { ...bon, controlesOk: 'oui' }, { ...bon, equilibre: null }, { ...bon, classees: undefined }, { ...bon, classees: true }, { ...bon, ouverts486: null }, { ...bon, ouverts486: '1' }, { ...bon, ouverts486: -1 }, { ...bon, ouverts486: 0.5 }, new Error('coupé')]) {
    const r = await robot(x); assert.equal(r.c, 1); assert.match(r.t, /::error::journal provisoire FCI 2030 : réponse illisible/);
  }
  assert.equal((await robot({ ...bon, refusees: 1, controlesOk: false })).c, 1);
  const f = await robot(bon, false, { ok: false, erreur: 'FEC ambigu' }); assert.equal(f.c, 1); assert.deepEqual(f.vus, ['op=fecfaits']);
  const j = await robot({ ok: false, code: 'exercice-pas-a-juger', erreur: 'exercice pas encore à juger' }, true, { ok: true, lignes: 1 });
  assert.equal(j.c, 1); assert.ok(!j.vus.includes('op=journalprovisoire') && !j.vus.includes('op=formefec') && !j.vus.includes('op=liasseentite')); assert.ok(j.vus.includes('op=journalentite'));
  /** @type {string[]} */ const d = []; assert.equal(await journalProvisoire(AN, 'CHELSY', /** @type {any} */ (async () => bon), (m) => d.push(m)), 0); assert.equal(d.length, 1);
});

test('robot : nombre de comptes 486 non repris dit ; appli plus ancienne : nombre non rendu, passage jugé comme avant', async () => {
  const bon = await (await monde('FCI')).provisoire(); assert.equal(bon.ouverts486, 0);
  const d = await robot(bon); assert.equal(d.c, 0); assert.match(d.t, / ; 0 compte\(s\) 486 \(charges payées d'avance\) non repris ; /);
  const u = await robot({ ...bon, ouverts486: 2 }); assert.equal(u.c, 0); assert.match(u.t, / ; 2 compte\(s\) 486 /); assert.doesNotMatch(u.t, /486000|::error::/);
  const { ouverts486, ...vieux } = bon; void ouverts486; const v = await robot(vieux); assert.equal(v.c, 0); assert.match(v.t, / ; 486 : nombre non rendu ; /);
});

test('branchement : robot « Journal de banque » seul, opération à part, demande rejouable ; location meublée et société inconnue refusées', async () => {
  const ref = (/** @type {string} */ w) => `x/y/.github/workflows/${w}@refs/heads/main`;
  assert.equal(opAutorisee('journalprovisoire', ref('compta-journal.yml')), true);
  for (const w of ['compta-classement.yml', 'compta-intermediaires.yml', 'compta-garde.yml', 'recette.yml']) assert.equal(opAutorisee('journalprovisoire', ref(w)), false, w);
  assert.match(readFileSync('compta/preuves/charger.mjs', 'utf8'), /const relancable = [^\n]*\|journalprovisoire\|/);
  const route = readFileSync('api/compta.js', 'utf8'); assert.match(route, /op === 'journalentite' && req\.method === 'POST'\) return send\([^\n]*\.demanderJournal\(/); assert.match(route, /op === 'journalprovisoire' && req\.method === 'POST'\) return send\([^\n]*\.demanderJournalProvisoire\(/);
  assert.ok(!/\.rangerJournalEntite\(/.test(route), 'jamais le rangement sans le contrôle de l\'année');
  for (const E of ['LMNP', 'INCONNUE', 'x y', '']) { const r = await demanderJournalProvisoire(AN, E, { jour: JOUR, annees: ANNEES, faits: creerFaits(stockageMemoire()), base: async () => [], lireCle: async () => null }); assert.equal(r.ok, false, E); assert.notEqual(r.code, 'ouverture-absente'); }
});
