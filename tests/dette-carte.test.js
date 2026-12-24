// Lot dette-carte-2 (étape 77, a5) : dette d'une carte à débit différé au 31/12, prouvée nulle, à écrire ou inconnue.
// Essais écrits AVANT le code. Les relevés inventés passent par les vraies fonctions de rangement (faitsReleve, jeuReleves, dépôt
// en mémoire) ; données INVENTÉES (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { faitsReleve, jeuReleves } from '../compta/faits/releves.js';
import { lireReleve } from '../compta/preuves/releves.js';
import { cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { detteCarteDe } from '../api/_compta_dette_carte.js';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const D = 80, C = 100;
const col = (/** @type {string} */ g, /** @type {string} */ m, /** @type {number} */ fin) => g.padEnd(fin - m.length) + m;
const ENTETE = 'Date'.padEnd(10) + 'Libellé'.padEnd(D - 5 - 10) + 'Débit' + ' '.repeat(C - 6 - D) + 'Crédit';
const eur = (/** @type {number} */ c) => `${String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+$)/g, ' ')},${String(Math.abs(c) % 100).padStart(2, '0')}`;
const cote = (/** @type {string} */ g, /** @type {number} */ c) => (c < 0 ? col(g, eur(c), D) : col(g, eur(c), C));
const fr = (/** @type {string} */ iso) => iso.split('-').reverse().join('.');

/** @typedef {{ le: string, ops: [string, number][], n?: string }} Bloc prélèvement (date ISO) et opérations [jour imprimé, centimes signés] */
/** @typedef {{ du: string, au: string, cartes?: Bloc[], plus?: string[] }} R */
/** relevé inventé, équilibré ; solde courant tenu par la fabrique */
function releve(/** @type {R} */ r, /** @type {number} */ ancien) {
  const blocs = (r.cartes || []).map((b) => ({ ...b, total: b.ops.reduce((s, o) => s + o[1], 0) }));
  const recu = 10000, nouveau = ancien + recu + blocs.reduce((s, b) => s + b.total, 0);
  const deb = blocs.filter((b) => b.total < 0).reduce((s, b) => s - b.total, 0), cred = recu + blocs.filter((b) => b.total > 0).reduce((s, b) => s + b.total, 0);
  const jm = (/** @type {string} */ d) => fr(d).slice(0, 5);
  const totaux = col('        Total des opérations', eur(deb), D);
  const texte = ['RELEVE DE COMPTE FICTIF', ENTETE,
    col(`        Ancien solde créditeur au ${fr(r.du)}`, eur(ancien), C),
    col(`  ${jm(r.du)}  VIREMENT FICTIF RECU`, eur(recu), C),
    ...blocs.map((b) => cote(`  ${jm(b.le)}  ${b.total < 0 ? 'Prlv Dépenses' : 'Virement'} Carte X1234`, b.total)),
    totaux + ' '.repeat(C - D - eur(cred).length) + eur(cred),
    col(`        Nouveau solde créditeur au ${fr(r.au)}`, eur(nouveau), C),
    ...blocs.flatMap((b, i) => [`Mr Fictif - Carte n° 123456xxxxxxxx${b.n || 42 + i}`, ENTETE,
      ...b.ops.map(([j, m]) => cote(` ${j}  Commerce inventé`, m)),
      cote(`        Montant ${b.total < 0 ? 'prélevé' : 'crédité'} au ${fr(b.le)}`, b.total)])].join('\n');
  return { texte, nouveau };
}
/** jeux rangés comme le vrai robot. @param {Record<number, Record<string, R[]>>} annees @param {any} [o] */
async function base(annees, o = {}) {
  const faits = creerFaits(stockageMemoire());
  for (const [an, comptes] of Object.entries(annees)) {
    /** @type {any[]} */ const docs = [];
    const journal = new Map();
    for (const [compte, liste] of Object.entries(comptes)) {
      let solde = o.soldes?.[`${compte}:${an}`] ?? 1000000;
      liste.forEach((r, i) => {
        const x = releve(r, solde); solde = x.nouveau;
        const s = sha(`${compte}${an}${i}`), nom = `${r.au} - ${compte}.pdf`;
        const f = faitsReleve({ texte: x.texte, banque: 'CA', octetsSha: s, nom, id: `${compte}${an}${i}` }), l = lireReleve(x.texte, 'CA');
        assert.deepEqual(f.aProuver, [], x.texte);
        journal.set(s, { releve: { ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, du: l.du, au: l.au, operations: l.ops.length }, lignes: l.ops.map((/** @type {any} */ y) => ({ rang: y.rang, date_op: y.date, montant: y.montant, libelle: y.libelle })) });
        docs.push({ doc: f.doc[0], compte, id: `${compte}${an}${i}`, nom, modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits, _doc: f.doc });
      });
    }
    const conf = (o.config || Object.keys(comptes).map((id) => ({ id }))).map((/** @type {any} */ c) => ({ banque: 'CA', debut: null, fin: null, ...c }));
    const jeu = jeuReleves(Number(an), { comptes: conf, docs, journal, manquants: (o.manquants || []).filter((/** @type {any} */ m) => m.an === Number(an)) }, new Date('2026-12-20T00:00:00Z'));
    if (o.changerJeu) { o.changerJeu(Number(an), jeu.jeu[1]); jeu.jeu[0] = cleJeu('releves', Number(an), jeu.jeu[1]); jeu.fin[1].jeu = jeu.jeu[0]; }
    await faits.ajouter([...docs.flatMap((d) => [d._doc, ...d.faits]), jeu.jeu, jeu.fin]);
  }
  return faits;
}
const M = { maintenant: new Date('2026-12-24T06:00:00Z') };
const an25 = (/** @type {Bloc[]} */ ...cartes) => [{ du: '2025-01-01', au: '2025-12-31', cartes }];
const DEC = { le: '2025-12-31', ops: /** @type {[string, number][]} */ ([['02.12', -3000], ['10.12', -2000]]) }; // inventé
const JANV = { le: '2026-01-30', ops: /** @type {[string, number][]} */ ([['01.01', -1500], ['05.01', 900], ['05.01', 800]]) }; // inventé
const r26 = (/** @type {Bloc[]} */ janv, /** @type {Bloc[]} */ fev = []) => [{ du: '2026-01-01', au: '2026-01-31', cartes: janv }, { du: '2026-01-31', au: '2026-02-28', cartes: fev }];
const un = async (/** @type {R[]} */ a, /** @type {R[]} */ b, /** @type {any} */ o) => detteCarteDe(/** @type {any} */ (await base({ 2025: { x: a }, 2026: { x: b } }, o)), 2025, M);

test('dette de carte nulle : premier prélèvement de janvier, somme égale, tout est daté de janvier', async () => {
  const r = await un(an25(DEC), r26([JANV]));
  assert.deepEqual(r.raisons, []);
  assert.equal(r.etat, 'nulle'); assert.equal(r.couverture, true); assert.match(r.portee, /charges à payer/);
  assert.equal(r.comptes[0].sources.length, 1);
  assert.deepEqual([r.comptes[0].sources[0].preleve_le, r.comptes[0].sources[0].achats, r.comptes[0].sources[0].pages], ['2026-01-30', 3, [1]]);
  assert.match(r.comptes[0].sources[0].releve, /^doc:[0-9a-f]{64}:/);
  assert.equal(r.comptes[0].lu_jusqu_au, '2026-02-28');
  // ni montant, ni commerce, ni numéro de carte
  assert.doesNotMatch(JSON.stringify(r), /Commerce|X1234|xxxx|montant|Fictif/i);
});
test('un achat du 31/12 dans le prélèvement de janvier : nommé, pas celui du 1er janvier', async () => {
  const r = await un(an25(DEC), r26([{ le: '2026-01-30', ops: [['31.12', -500], ['01.01', -700]] }]));
  assert.equal(r.etat, 'a-ecrire');
  assert.deepEqual(r.comptes[0].achats.map((/** @type {any} */ x) => [x.date, x.preleve_le]), [['2025-12-31', '2026-01-30']]);
  assert.match(r.comptes[0].achats[0].fait, /^fait:carte:/);
});
test('avoir de décembre, seul ou qui annule un achat : à écrire, jamais nulle', async () => {
  assert.equal((await un(an25(DEC), r26([{ le: '2026-01-30', ops: [['20.12', 500], ['02.01', 100]] }]))).etat, 'a-ecrire');
  const r = await un(an25(DEC), r26([{ le: '2026-01-30', ops: [['20.12', -500], ['22.12', 500], ['02.01', -100]] }]));
  assert.equal(r.etat, 'a-ecrire'); assert.equal(r.comptes[0].achats.length, 2);
});
test('achat de décembre présenté en février : vu', async () => {
  const r = await un(an25(DEC), r26([JANV], [{ le: '2026-02-27', ops: [['29.12', -500], ['03.02', -100]] }]));
  assert.equal(r.etat, 'a-ecrire'); assert.equal(r.comptes[0].achats[0].preleve_le, '2026-02-27');
});
test('prélèvement du 31/12 même : déjà payé, pas dans la dette, même s\'il est aussi dans un relevé de l\'exercice suivant', async () => {
  const r = await un(an25(DEC), [{ du: '2025-12-20', au: '2026-01-31', cartes: [DEC, JANV] }, { du: '2026-01-31', au: '2026-02-28' }]);
  assert.equal(r.etat, 'nulle'); assert.equal(r.comptes[0].sources.length, 1);
});
test('relevés lus jusqu\'à fin janvier : nulle, mais couverture pas encore atteinte', async () => {
  const r = await un(an25(DEC), r26([JANV]).slice(0, 1));
  assert.equal(r.etat, 'nulle'); assert.equal(r.couverture, false); assert.equal(r.comptes[0].lu_jusqu_au, '2026-01-31');
});
test('exercice suivant sans jeu, sans compte ou sans carte : inconnue', async () => {
  assert.equal((await detteCarteDe(/** @type {any} */ (await base({ 2025: { x: an25(DEC) } })), 2025, M)).etat, 'inconnue');
  assert.equal((await detteCarteDe(/** @type {any} */ (await base({ 2026: { x: r26([JANV]) } })), 2025, M)).etat, 'inconnue');
  assert.equal((await detteCarteDe(/** @type {any} */ (await base({ 2025: { x: an25(DEC) }, 2026: { y: r26([JANV]) } })), 2025, M)).etat, 'inconnue');
  const r = await un(an25(DEC), r26([]));
  assert.equal(r.etat, 'inconnue'); assert.match(r.raisons[0], /sans aucun prélèvement/);
});
test('janvier sans prélèvement : inconnue tant que le 28/02 n\'est pas couvert, puis jugé sur les prélèvements lus', async () => {
  const mars = { du: '2026-01-31', au: '2026-03-31', cartes: [{ le: '2026-03-31', ops: /** @type {[string, number][]} */ ([['05.03', -100]]) }] };
  assert.equal((await un(an25(DEC), [r26([])[0], mars])).etat, 'nulle');
  const court = { du: '2026-01-31', au: '2026-02-27', cartes: [{ le: '2026-02-27', ops: /** @type {[string, number][]} */ ([['05.02', -100]]) }] };
  assert.equal((await un(an25(DEC), [r26([])[0], court])).etat, 'inconnue');
});
test('deux cartes en décembre, une seule en janvier : inconnue avant le 28/02', async () => {
  const deux = an25(DEC, { le: '2025-12-31', ops: [['03.12', -700]], n: '77' });
  assert.equal((await un(deux, r26([JANV]).slice(0, 1))).etat, 'inconnue');
  assert.equal((await un(deux, r26([JANV, { le: '2026-01-30', ops: [['04.01', -300]], n: '77' }]).slice(0, 1))).etat, 'nulle');
});
test('deux cartes ou deux comptes : le plus grave gagne', async () => {
  const deux = an25(DEC, { le: '2025-12-31', ops: [['03.12', -700]], n: '77' });
  assert.equal((await un(deux, r26([JANV, { le: '2026-01-30', ops: [['30.12', -300]], n: '77' }]))).etat, 'a-ecrire');
  const f = await base({ 2025: { a: an25(DEC), b: an25(DEC) }, 2026: { a: r26([JANV]), b: r26([]) } });
  const r = await detteCarteDe(/** @type {any} */ (f), 2025, M);
  assert.deepEqual([r.etat, ...r.comptes.map((/** @type {any} */ c) => c.etat)], ['inconnue', 'nulle', 'inconnue']);
});
test('aucune carte : sans-carte ; un compte sans carte ne gêne pas celui qui en a une', async () => {
  assert.equal((await un(an25(), r26([]))).etat, 'sans-carte');
  const f = await base({ 2025: { a: an25(DEC), b: an25() }, 2026: { a: r26([JANV]), b: r26([]) } });
  assert.equal((await detteCarteDe(/** @type {any} */ (f), 2025, M)).etat, 'nulle');
});
test('relevé manquant ou à prouver, dans l\'un ou l\'autre exercice : inconnue, même sans carte', async () => {
  for (const an of [2025, 2026]) assert.equal((await un(an25(), r26([]), { manquants: [{ an, compte: 'x', id: 'm', nom: 'm.pdf' }] })).etat, 'inconnue');
  const troue = [r26([JANV])[0], { du: '2026-03-15', au: '2026-04-30' }];
  assert.equal((await un(an25(DEC), troue)).etat, 'inconnue');
  assert.equal((await un(an25(DEC), [{ ...r26([JANV])[0], du: '2026-01-10' }])).etat, 'inconnue');
  assert.equal((await un([{ du: '2025-01-01', au: '2025-11-30' }], r26([JANV]))).etat, 'inconnue');
  assert.equal((await un(an25(DEC), r26([JANV]), { changerJeu: (/** @type {number} */ an, /** @type {any} */ j) => { if (an === 2026) j.a_prouver.push({ compte: 'x', doc: null, raison: 'carte à débit différé : ligne 4 : carte à débit différé sans détail lu' }); } })).etat, 'inconnue');
});
test('jeu et faits qui se contredisent : inconnue', async () => {
  /** @type {((c: any, j: any) => void)[]} */ const cas = [(c) => { c.somme_egale = false; }, (c) => { c.achats++; }, (c) => { c.preleve--; }, (c) => { c.preleve = null; }, (c) => { c.preleve_le = null; },
    (c) => { c.preleve_le = '2026-01-29'; }, (c) => { c.ligne_rang = null; }, (c) => { c.bloc = 2; }, (c) => { c.doc = 'doc:inconnu'; }, (_c, j) => { j.docs[0].texte_sha = 'autre'; }];
  for (const [i, f] of cas.entries()) assert.equal((await un(an25(DEC), r26([JANV]), { changerJeu: (/** @type {number} */ an, /** @type {any} */ j) => { if (an === 2026) f(j.comptes[0].cartes[0], j); } })).etat, 'inconnue', `cas ${i}`);
});
test('jour imprimé impossible : inconnue', async () => {
  assert.equal((await un(an25(DEC), r26([{ le: '2026-01-30', ops: [['31.02', -500], ['04.01', -100]] }]))).etat, 'inconnue');
});
test('jeu illisible : inconnue, jamais une exception', async () => {
  for (const v of [{}, { comptes: null }, { comptes: [null], docs: [], a_prouver: [] }, { comptes: [{ compte: 'x' }], docs: [], a_prouver: [] }, 'x', { comptes: [], docs: [], a_prouver: [] }]) {
    const faux = { jeuActif: async () => ({ cle: 'j', valeur: v }), faitsDuDoc: async () => [] };
    assert.equal((await detteCarteDe(/** @type {any} */ (faux), 2025, M)).etat, 'inconnue');
  }
});
test('lecture de la base ratée : l\'erreur remonte', async () => {
  const f = /** @type {any} */ (await base({ 2025: { x: an25(DEC) }, 2026: { x: r26([JANV]) } }));
  await assert.rejects(detteCarteDe({ ...f, faitsDuDoc: async () => { throw new Error('saturé'); } }, 2025, M), /saturé/);
  await assert.rejects(detteCarteDe({ ...f, jeuActif: async () => { throw new Error('saturé'); } }, 2025, M), /saturé/);
});
test('autre année et exercice pas fini', async () => {
  const f = /** @type {any} */ (await base({ 2027: { x: [{ du: '2027-01-01', au: '2027-12-31', cartes: [{ le: '2027-12-31', ops: [['02.12', -300]] }] }] }, 2028: { x: [{ du: '2028-01-01', au: '2028-02-29', cartes: [{ le: '2028-01-31', ops: [['30.12', -300]] }] }] } }));
  assert.equal((await detteCarteDe(f, 2027, { maintenant: new Date('2028-03-01T10:00:00Z') })).etat, 'a-ecrire');
  assert.equal((await detteCarteDe(f, 2027, { maintenant: new Date('2027-12-31T20:00:00Z') })).etat, 'inconnue');
});
test('compte ouvert après le 31/12, ou fermé avant sans carte : ne bloque pas ; fermé avec une carte : inconnue', async () => {
  const conf = [{ id: 'a' }, { id: 'n', debut: '2026-03-01' }, { id: 'v', fin: '2025-06-30' }];
  const f = await base({ 2025: { a: an25(DEC), v: [{ du: '2025-01-01', au: '2025-06-30' }] }, 2026: { a: r26([JANV]), n: [{ du: '2026-03-01', au: '2026-03-31' }] } }, { config: conf });
  const r = await detteCarteDe(/** @type {any} */ (f), 2025, M), etats = Object.fromEntries(r.comptes.map((/** @type {any} */ c) => [c.compte, c.etat]));
  assert.deepEqual([r.etat, etats.a, etats.n, etats.v], ['nulle', 'nulle', 'sans-carte', 'sans-carte']);
  // fermé, mais ses relevés s'arrêtent avant la fermeture : une carte peut s'y cacher
  const h = await base({ 2025: { a: an25(DEC), v: [{ du: '2025-01-01', au: '2025-03-31' }] }, 2026: { a: r26([JANV]) } }, { config: conf });
  assert.equal((await detteCarteDe(/** @type {any} */ (h), 2025, M)).etat, 'inconnue');
  const g = await base({ 2025: { v: an25(DEC) }, 2026: { v: [] } }, { config: [{ id: 'v', fin: '2025-12-31' }] });
  assert.equal((await detteCarteDe(/** @type {any} */ (g), 2025, M)).etat, 'inconnue');
});
test('relecture 1 : compte fermé pendant l\'exercice suivant, relevés lus jusqu\'à la fermeture : jugé normalement', async () => {
  const conf = [{ id: 'x', fin: '2026-02-10' }], b = [r26([JANV])[0], { du: '2026-01-31', au: '2026-02-10' }];
  const r = await un(an25(DEC), b, { config: conf });
  assert.deepEqual([r.etat, r.couverture], ['nulle', true]);
  const sans = await un(an25(), [r26([])[0], b[1]], { config: conf });
  assert.deepEqual([sans.etat, sans.couverture], ['sans-carte', true]);
  assert.equal((await un(an25(DEC), b.slice(0, 1), { config: conf })).couverture, false);
});
test('relecture 1 : sans-carte pas avant la fin janvier (carte ouverte en décembre)', async () => {
  assert.equal((await un(an25(), [{ du: '2026-01-01', au: '2026-01-05' }])).etat, 'inconnue');
  assert.equal((await un(an25(), [{ du: '2026-01-01', au: '2026-01-31' }])).etat, 'sans-carte');
});
test('relecture 1 : « inconnue » l\'emporte sur « à écrire »', async () => {
  const f = await base({ 2025: { a: an25(DEC), b: an25(DEC) }, 2026: { a: r26([{ le: '2026-01-30', ops: [['30.12', -300]] }]), b: r26([]) } });
  const r = await detteCarteDe(/** @type {any} */ (f), 2025, M);
  assert.deepEqual([r.etat, ...r.comptes.map((/** @type {any} */ c) => c.etat)], ['inconnue', 'a-ecrire', 'inconnue']);
});
test('relecture 1 : trou dans l\'exercice clos, ou compte sans carte absent de l\'exercice suivant : inconnue', async () => {
  const troue = [{ du: '2025-01-01', au: '2025-05-31' }, { du: '2025-08-01', au: '2025-12-31' }];
  assert.equal((await un(troue, r26([]))).etat, 'inconnue');
  const f = await base({ 2025: { a: an25(), b: an25() }, 2026: { a: r26([]) } });
  assert.equal((await detteCarteDe(/** @type {any} */ (f), 2025, M)).etat, 'inconnue');
});
