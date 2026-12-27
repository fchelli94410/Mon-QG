// Lot ouverture-source-1 (étape 77, a3) : source du solde d'ouverture de chaque compte de banque. Essais écrits AVANT le code.
// Relevés inventés rangés par les vraies fonctions (faitsReleve, jeuReleves, dépôt en mémoire) ; table des opérations simulée.
// Données INVENTÉES (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { faitsReleve, jeuReleves } from '../compta/faits/releves.js';
import { lireReleve } from '../compta/preuves/releves.js';
import { cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { ouvertureSourceDe } from '../api/_compta_ouverture_source.js';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const D = 80, C = 100;
const col = (/** @type {string} */ g, /** @type {string} */ m, /** @type {number} */ fin) => g.padEnd(fin - m.length) + m;
const ENTETE = 'Date'.padEnd(10) + 'Libellé'.padEnd(D - 5 - 10) + 'Débit' + ' '.repeat(C - 6 - D) + 'Crédit';
const eur = (/** @type {number} */ c) => `${String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+$)/g, ' ')},${String(Math.abs(c) % 100).padStart(2, '0')}`;
const cote = (/** @type {string} */ g, /** @type {number} */ c) => (c < 0 ? col(g, eur(c), D) : col(g, eur(c), C));
const fr = (/** @type {string} */ iso) => iso.split('-').reverse().join('.');

/** relevé inventé : opérations [jour ISO, centimes signés], page 1 puis page 2 après la 3e @param {any} r @param {number} ancien */
function releve(r, ancien) {
  const nouveau = ancien + r.ops.reduce((/** @type {number} */ s, /** @type {any} */ o) => s + o[1], 0), signe = (/** @type {number} */ m) => (m < 0 ? 'débiteur' : 'créditeur');
  const deb = r.ops.filter((/** @type {any} */ o) => o[1] < 0).reduce((/** @type {number} */ s, /** @type {any} */ o) => s - o[1], 0), cred = nouveau - ancien + deb;
  const solde = (/** @type {string} */ q, /** @type {string} */ d, /** @type {number} */ m) => col(`        ${q} solde ${signe(m)} au ${fr(d)}`, eur(m), m < 0 ? D : C);
  const texte = ['RELEVE DE COMPTE FICTIF', ENTETE, solde('Ancien', r.du, ancien),
    ...r.ops.map((/** @type {any} */ o, /** @type {number} */ i) => `${i === 3 ? `\f${ENTETE}\n` : ''}${cote(`  ${fr(o[0]).slice(0, 5)}  VIREMENT FICTIF ${i}`, o[1])}`),
    col('        Total des opérations', eur(deb), D) + ' '.repeat(C - D - eur(cred).length) + eur(cred), solde('Nouveau', r.au, nouveau)].join('\n');
  return { texte, nouveau };
}
const COMPTES = [{ id: 'x', banque: 'CA', debut: null, fin: null }];
/** @param {Record<number, Record<string, any[]>>} annees @param {any} [o] */
async function monde(annees, o = {}) {
  const faits = creerFaits(stockageMemoire()), comptes = o.comptes || COMPTES;
  /** @type {any[]} */ const table = [];
  for (const [an, parCompte] of Object.entries(annees)) {
    /** @type {any[]} */ const docs = [];
    const journal = new Map();
    for (const [compte, liste] of Object.entries(parCompte)) {
      let solde = o.soldes?.[an] ?? 50000;
      liste.forEach((r, i) => {
        const x = releve(r, solde), s = sha(`${compte}${an}${i}`), nom = `${r.au} - ${compte}.pdf`; solde = x.nouveau;
        const f = faitsReleve({ texte: x.texte, banque: 'CA', octetsSha: s, nom, id: `${compte}${an}${i}`, origine: r.ocr ? 'ocr' : 'texte' }), l = lireReleve(x.texte, 'CA');
        assert.deepEqual(f.aProuver, [], x.texte); assert.equal(l.ops.length, r.ops.length, x.texte);
        const ops = l.ops.map((/** @type {any} */ y) => ({ rang: y.rang, date_op: y.date, montant: y.montant, libelle: y.libelle }));
        journal.set(s, { releve: { ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, du: l.du, au: l.au, operations: l.ops.length }, lignes: ops });
        table.push(...l.ops.map((/** @type {any} */ y) => ({ releve: s, page: y.page, rang: y.rang, date_op: y.date, montant: y.montant })));
        docs.push({ doc: f.doc[0], compte, id: `${compte}${an}${i}`, nom, modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits, _doc: f.doc });
      });
    }
    const jeu = jeuReleves(Number(an), { comptes, docs, journal, manquants: o.manquants || [] }, new Date('2026-12-20T00:00:00Z'));
    if (o.changerJeu && Number(an) === 2025) { o.changerJeu(jeu.jeu[1]); jeu.jeu[0] = cleJeu('releves', 2025, jeu.jeu[1]); jeu.fin[1].jeu = jeu.jeu[0]; }
    if (o.changerDocs) o.changerDocs(docs);
    await faits.ajouter([...docs.flatMap((d) => [d._doc, ...d.faits]), jeu.jeu, jeu.fin]);
  }
  const base = async (/** @type {string} */ c) => {
    const q = new URLSearchParams(c.split('?')[1]), de = Number(q.get('offset'));
    assert.ok(q.get('version_lecteur')?.startsWith('eq.')); assert.equal(q.get('order'), 'rang');
    const l = table.filter((x) => `eq.${x.releve}` === q.get('releve')).map(({ releve: _r, ...x }) => x);
    return (o.changerLignes ? o.changerLignes(l) : l).slice(de, de + 1000);
  };
  return { faits, d: { base, comptes: o.actuels || comptes } };
}
const src = async (/** @type {any} */ annees, /** @type {any} */ o) => { const m = await monde(annees, o); return ouvertureSourceDe(m.faits, 2025, m.d); };
const FIN = { du: '2025-01-20', au: '2025-12-31', ops: [['2025-06-02', 100]] };
const CHEVAL = { du: '2024-12-05', au: '2025-01-20', ops: [['2024-12-06', -1000], ['2024-12-20', 2500], ['2024-12-28', -300], ['2024-12-31', -200], ['2025-01-01', 700], ['2025-01-15', -50]] };
const seul = async (/** @type {any[]} */ l, /** @type {any} */ o) => (await src({ 2025: { x: l } }, o)).comptes[0];

test('relevé à cheval : solde imprimé, opérations d\'avant le 1er janvier, pages et pièce lisible', async () => {
  const r = await src({ 2025: { x: [CHEVAL, FIN] } }), c = r.comptes[0];
  assert.deepEqual([r.ok, c.etat, c.raisons], [true, 'bonne', []]);
  assert.deepEqual(c.rangs, [1, 2, 3, 4]); assert.deepEqual(c.pages, [1, 2]);
  assert.equal(c.piece, 'CA, relevé arrêté le 20/01/2025, solde imprimé + opérations 1 à 4 (opérations p. 1 à 2)');
  assert.match(c.releve, /^[0-9a-f]{64}$/); assert.ok(c.place_solde > 0); assert.match(String(r.jeu), /^jeu:releves:2025:/);
  assert.deepEqual([c.page_solde, c.complete], [null, false]);
  assert.ok(c.limites.some((/** @type {string} */ x) => /page non rangée/.test(x)) && c.limites.some((/** @type {string} */ x) => /non vérifiées autrement/.test(x)) && c.limites.some((/** @type {string} */ x) => /précédent non rangée/.test(x)));
  assert.doesNotMatch(JSON.stringify(r), /FICTIF|montant|solde_ouverture/);
});
test('relevé qui commence le 1er janvier : solde imprimé tel quel ; relevé tout entier d\'avant : toutes les opérations', async () => {
  const a = await seul([{ du: '2025-01-01', au: '2025-01-20', ops: [['2025-01-01', 700]] }, FIN]);
  assert.deepEqual([a.etat, a.rangs, a.pages, a.piece], ['bonne', [], null, 'CA, relevé arrêté le 20/01/2025, solde imprimé tel quel']);
  const b = await seul([{ du: '2024-11-12', au: '2025-01-02', ops: [['2024-11-20', -500], ['2024-12-30', 100]] }, { ...FIN, du: '2025-01-02' }]);
  assert.deepEqual([b.etat, b.rangs], ['bonne', [1, 2]]);
  const u = await seul([{ du: '2024-12-12', au: '2025-01-02', ops: [['2024-12-20', -500]] }, { ...FIN, du: '2025-01-02' }]);
  assert.match(u.piece, /\+ opération 1 \(opération p\. 1\)$/);
});
test('décembre et janvier mêlés : rangs exacts, jamais une opération de janvier', async () => {
  const c = await seul([{ ...CHEVAL, ops: [['2024-12-06', -1000], ['2024-12-20', 2500], ['2025-01-01', 700], ['2024-12-31', -200], ['2025-01-15', -50]] }, FIN]);
  assert.deepEqual([c.etat, c.rangs], ['bonne', [1, 2, 4]]); assert.match(c.piece, /opérations 1 à 2, 4 /);
});
test('deux relevés contiennent le 1er janvier : le premier arrêté ; arrêtés le même jour : inconnue', async () => {
  const premier = { du: '2024-12-05', au: '2025-01-01', ops: [['2024-12-06', -1000]] }, second = { du: '2025-01-01', au: '2025-01-20', ops: [['2025-01-10', 30]] };
  const c = await seul([premier, second, FIN]); assert.deepEqual([c.etat, c.arrete], ['bonne', '2025-01-01']);
  assert.equal((await seul([CHEVAL, { ...CHEVAL, ops: [['2024-12-06', 0 + 100]] }, FIN])).etat, 'inconnue');
});
test('soldes négatifs, ouverture nulle : même source', async () => {
  const c = await seul([CHEVAL, FIN], { soldes: { 2025: -90000 } }); assert.equal(c.etat, 'bonne');
  const nul = await seul([{ ...CHEVAL, ops: [['2024-12-06', -50000], ['2025-01-02', 100]] }, FIN]); assert.deepEqual([nul.etat, nul.rangs], ['bonne', [1]]);
});
test('jeu qui porte un doute sur le relevé ou le compte : inconnue ; doute sur un relevé plus tardif : sans effet', async () => {
  const ajoute = (/** @type {(j: any) => any} */ doc) => ({ changerJeu: (/** @type {any} */ j) => { j.a_prouver.push({ compte: 'x', doc: doc(j), raison: 'faits ≠ journal de banque (nouveau)' }); } });
  assert.equal((await seul([CHEVAL, FIN], ajoute((j) => j.comptes[0].releves[0].doc))).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], ajoute(() => null))).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], ajoute((j) => j.comptes[0].releves[1].doc))).etat, 'bonne');
  assert.equal((await seul([CHEVAL, FIN], { changerJeu: (/** @type {any} */ j) => { j.a_prouver.push({ compte: 'x', doc: j.comptes[0].releves[1].doc, raison: 'r' }); j.comptes[0].releves[1].du = null; } })).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], { manquants: [{ compte: 'x', id: 'm', nom: 'm.pdf' }] })).etat, 'inconnue');
});
test('jeu changé (équilibre, soldes, nombre, ouverture, texte, banque) : inconnue', async () => {
  /** @type {((c: any, j: any) => void)[]} */ const cas = [(c) => { c.releves[0].equilibre = null; }, (c) => { c.releves[0].ancien += 1; }, (c) => { c.releves[0].nouveau += 1; }, (c) => { c.releves[0].operations += 1; },
    (c) => { c.solde_ouverture += 1; }, (c) => { c.solde_ouverture = null; }, (_c, j) => { j.docs[0].texte_sha = 'autre'; }, (c) => { c.banque = ''; }, (c) => { c.releves.shift(); }, (c) => { c.releves[0].doc = 'doc:x'; }];
  for (const [i, f] of cas.entries()) { const c = await seul([CHEVAL, FIN], { changerJeu: (/** @type {any} */ j) => f(j.comptes[0], j) }); assert.equal(c.etat, 'inconnue', `cas ${i}`); assert.equal(c.piece, null); assert.equal(c.raisons.length, 1); }
});
test('opérations manquantes, en double, changées ou illisibles : inconnue ; page absente : dite, source gardée', async () => {
  /** @type {((l: any[]) => any[])[]} */ const cas = [(l) => l.slice(1), (l) => [...l, l[0]], (l) => l.map((x, i) => (i ? x : { ...x, montant: x.montant + 1 })), (l) => l.map((x, i) => (i ? x : { ...x, date_op: '2025-01-03' })), (l) => l.map((x, i) => (i ? x : { ...x, date_op: null })), (l) => l.map((x, i) => (i ? x : { ...x, montant: null })), (l) => l.map((x) => ({ ...x, rang: x.rang + 1 })), () => []];
  for (const [i, f] of cas.entries()) assert.equal((await seul([CHEVAL, FIN], { changerLignes: f })).etat, 'inconnue', `cas ${i}`);
  const c = await seul([CHEVAL, FIN], { changerLignes: (/** @type {any[]} */ l) => l.map((x, i) => (i ? x : { ...x, page: null })) });
  assert.deepEqual([c.etat, c.pages], ['bonne', null]); assert.doesNotMatch(c.piece, / p\. /); assert.ok(c.limites.some((/** @type {string} */ x) => /page d'une opération/.test(x)));
});
test('solde imprimé absent, en double ou différent : inconnue', async () => {
  const estAncien = (/** @type {any} */ f) => f[1].champs.etiquette === 'ancien';
  assert.equal((await seul([CHEVAL, FIN], { changerDocs: (/** @type {any[]} */ ds) => { ds[0].faits = ds[0].faits.filter((/** @type {any} */ f) => !estAncien(f)); } })).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], { changerDocs: (/** @type {any[]} */ ds) => { const f = ds[0].faits.find(estAncien); ds[0].faits = [...ds[0].faits, [f[0].replace(/:o\d+:/, ':o9999:'), f[1]]]; } })).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], { changerDocs: (/** @type {any[]} */ ds) => { ds[0].faits = ds[0].faits.map((/** @type {any} */ f) => (estAncien(f) ? [f[0], { ...f[1], montant: f[1].montant + 1 }] : f)); } })).etat, 'inconnue');
});
test('règles ou comptes changés depuis le jeu, jeu absent ou illisible : aucune source', async () => {
  for (const o of [{ actuels: [{ ...COMPTES[0], fin: '2026-01-01' }] }, { changerJeu: (/** @type {any} */ j) => { j.regles_jeu = 'autre'; } }, { changerJeu: (/** @type {any} */ j) => { j.version_code = 'autre'; } }]) {
    const r = await src({ 2025: { x: [CHEVAL, FIN] } }, o); assert.deepEqual([r.ok, r.comptes, r.raisons.length], [false, [], 1]);
  }
  for (const v of [null, {}, { comptes: [null], docs: [], a_prouver: [] }, { comptes: [], docs: [], a_prouver: [] }]) {
    const faux = { jeuActif: async () => (v ? { cle: 'j', valeur: v } : null), faitsDuDoc: async () => [], lire: async () => new Map() };
    assert.equal((await ouvertureSourceDe(faux, 2025, { base: async () => [], comptes: COMPTES })).ok, false);
  }
});
test('clôture de l\'exercice précédent : égale = dite ; différente = inconnue', async () => {
  const an24 = (/** @type {number} */ x) => [{ du: '2024-01-01', au: '2024-12-31', ops: [['2024-05-02', x]] }];
  const ok = (await src({ 2024: { x: an24(1000) }, 2025: { x: [CHEVAL, FIN] } }, { soldes: { 2024: 50000 } })).comptes[0];
  assert.equal(ok.etat, 'bonne'); assert.ok(!ok.limites.some((/** @type {string} */ x) => /précédent/.test(x))); assert.ok(ok.limites.some((/** @type {string} */ x) => /non vérifiées autrement/.test(x)));
  assert.equal((await src({ 2024: { x: an24(999) }, 2025: { x: [CHEVAL, FIN] } }, { soldes: { 2024: 50000 } })).comptes[0].etat, 'inconnue');
});
test('compte ouvert après le 1er janvier, contredit par un relevé, fermé dans l\'année', async () => {
  const mars = [{ du: '2025-03-01', au: '2025-12-31', ops: [['2025-04-01', 100]] }];
  const ouvert = { comptes: [{ ...COMPTES[0], debut: '2025-03-01' }], soldes: { 2025: 0 } };
  assert.equal((await seul(mars, ouvert)).etat, 'sans-ouverture');
  assert.equal((await seul(mars, { comptes: ouvert.comptes })).etat, 'inconnue', 'premier ancien solde non nul : le compte existait avant');
  assert.equal((await seul(mars, { ...ouvert, manquants: [{ compte: 'x', id: 'm', nom: 'm.pdf' }] })).etat, 'inconnue', 'un relevé manque');
  assert.equal((await seul([], ouvert)).etat, 'inconnue', 'aucun relevé lu');
  assert.equal((await seul(mars, { ...ouvert, changerJeu: (/** @type {any} */ j) => { j.a_prouver.push({ compte: 'x', doc: j.comptes[0].releves[0].doc, raison: 'faits ≠ journal de banque (ancien)' }); } })).etat, 'inconnue', 'doute sur le premier relevé');
  const avant = [{ du: '2024-01-01', au: '2024-12-31', ops: [['2024-05-02', 100]] }];
  assert.equal((await src({ 2024: { x: avant }, 2025: { x: mars } }, ouvert)).comptes[0].etat, 'inconnue', 'relevé dans l\'exercice précédent');
  assert.equal((await seul([CHEVAL, FIN], { comptes: [{ ...COMPTES[0], debut: '2025-03-01' }] })).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], { comptes: [{ ...COMPTES[0], fin: '2025-06-30' }] })).etat, 'inconnue');
});
test('compte dit ouvert plus tard : tout relevé d\'avant sa date, ou aux dates illisibles, le contredit ; ouvert le 1er janvier = compte normal', async () => {
  const plusTard = { comptes: [{ ...COMPTES[0], debut: '2025-03-01' }] };
  assert.equal((await seul([{ du: '2025-01-02', au: '2025-12-31', ops: [['2025-01-05', 100]] }], plusTard)).etat, 'inconnue');
  assert.equal((await seul([{ du: '2024-12-01', au: '2024-12-31', ops: [['2024-12-05', 100]] }], plusTard)).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], { ...plusTard, changerJeu: (/** @type {any} */ j) => { for (const r of j.comptes[0].releves) r.du = null; } })).etat, 'inconnue');
  assert.equal((await seul([CHEVAL, FIN], { comptes: [{ ...COMPTES[0], debut: '2025-01-01' }] })).etat, 'bonne');
});
test('doute sur le second relevé qui contient le 1er janvier ; fait d\'un autre texte ; fiche absente ; raisons propres au module', async () => {
  const deux = [{ du: '2024-12-05', au: '2025-01-01', ops: [['2024-12-06', -1000]] }, { du: '2025-01-01', au: '2025-01-20', ops: [['2025-01-10', 30]] }, FIN];
  const c = await seul(deux, { changerJeu: (/** @type {any} */ j) => { j.a_prouver.push({ compte: 'x', doc: j.comptes[0].releves[1].doc, raison: 'SECRET.pdf illisible' }); } });
  assert.deepEqual([c.etat, c.raisons], ['inconnue', ['relevé ou compte à prouver dans le jeu des relevés']]);
  const f = await seul([CHEVAL, FIN], { changerDocs: (/** @type {any[]} */ ds) => { ds[0].faits = ds[0].faits.map((/** @type {any} */ x) => (x[1].champs.etiquette === 'ancien' ? [x[0], { ...x[1], texte_sha: sha('autre') }] : x)); } });
  assert.deepEqual(f.raisons, ['solde imprimé absent, en double ou différent du jeu des relevés']);
  const m = await monde({ 2025: { x: [CHEVAL, FIN] } }), r = await ouvertureSourceDe({ ...m.faits, lire: async () => new Map() }, 2025, m.d);
  assert.deepEqual(r.comptes[0].raisons, ['fiche du relevé absente ou d\'un autre texte']);
});
test('deux comptes de la même banque : inconnue pour les deux ; relevé lu par image : dit', async () => {
  const r = await src({ 2025: { x: [CHEVAL, FIN], y: [CHEVAL, FIN] } }, { comptes: [...COMPTES, { ...COMPTES[0], id: 'y' }] });
  assert.deepEqual([r.ok, ...r.comptes.map((/** @type {any} */ c) => c.etat)], [false, 'inconnue', 'inconnue']);
  const c = await seul([{ ...CHEVAL, ocr: true }, FIN]); assert.equal(c.etat, 'bonne'); assert.match(c.piece, /lu par image$/); assert.ok(c.limites.includes('texte lu par image'));
});
test('lecture de la base ratée ou réponse illisible : l\'erreur remonte', async () => {
  const m = await monde({ 2025: { x: [CHEVAL, FIN] } });
  await assert.rejects(ouvertureSourceDe(m.faits, 2025, { ...m.d, base: async () => { throw new Error('saturé'); } }), /saturé/);
  await assert.rejects(ouvertureSourceDe(m.faits, 2025, { ...m.d, base: async () => null }), /illisibles/);
  // lot ouverture-source-2 : une opération vide ne lève plus, le compte est « inconnue »
  assert.deepEqual((await ouvertureSourceDe(m.faits, 2025, { ...m.d, base: async () => [null] })).comptes.map((/** @type {any} */ c) => c.etat), ['inconnue']);
});
