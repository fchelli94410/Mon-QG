// Lot ouverture-source-2 (étape 77, a3) : la source de chaque ouverture de banque, rangée avec le journal de la location meublée. Un essai par
// cas de docs/lancements/LOT-ouverture-source-2.json, écrits AVANT le code, sur le vrai rangerJournalLmnp : relevés inventés rangés par les
// vraies fonctions, base en mémoire. Données INVENTÉES (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { CLES, VERSIONS, VERSION_BRANCHEMENT, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { ouvertureSourceDe } from '../api/_compta_ouverture_source.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { faitsReleve, jeuReleves } from '../compta/faits/releves.js';
import { jugerForme } from '../compta/preuves/forme-journaux.js';
import { validerJournalLmnp } from '../compta/preuves/journal-fige-lmnp.js';
import { VERSION_OUVERTURE_SOURCE } from '../compta/preuves/ouverture-source.js';
import { lireReleve } from '../compta/preuves/releves.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';

const AN = 2025, MAJ = '2026-02-01T10:00:00.000Z', JOURNAL = createRequire(import.meta.url)('../config/journal-entites.json').lmnp;
const CFG = { ...JOURNAL, comptes: { CA: '512910' }, journaux: { CA: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} }; // inventé
const CFGC = { regles: [{ id: 'perso', sens: 'debit', categorie: { type: 'perso' } }], prets: [], quotesParts: {} };
const sha = (x) => createHash('sha256').update(x).digest('hex'), D = 80, C = 100, col = (g, m, fin) => g.padEnd(fin - m.length) + m, fr = (iso) => iso.split('-').reverse().join('.');
const ENTETE = 'Date'.padEnd(10) + 'Libellé'.padEnd(D - 15) + 'Débit' + ' '.repeat(C - 6 - D) + 'Crédit', eur = (c) => `${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;
const cote = (g, c) => col(g, eur(c), c < 0 ? D : C);
/** relevé inventé, équilibré */
function releve(r, ancien) {
  const nouveau = ancien + r.ops.reduce((s, o) => s + o[1], 0), deb = r.ops.reduce((s, o) => s + (o[1] < 0 ? -o[1] : 0), 0), cred = nouveau - ancien + deb;
  return { nouveau, texte: ['RELEVE DE COMPTE FICTIF', ENTETE, col(`        Ancien solde créditeur au ${fr(r.du)}`, eur(ancien), C), ...r.ops.map((o, i) => cote(`  ${fr(o[0]).slice(0, 5)}  VIREMENT FICTIF ${i}`, o[1])),
    col('        Total des opérations', eur(deb), D) + ' '.repeat(C - D - eur(cred).length) + eur(cred), col(`        Nouveau solde créditeur au ${fr(r.au)}`, eur(nouveau), C)].join('\n') };
}
const CHEVAL = { du: '2024-12-05', au: '2025-01-20', ops: [['2024-12-06', 700], ['2024-12-20', -300], ['2025-01-15', -50]] }, FIN = { du: '2025-01-20', au: '2025-12-31', ops: [['2025-06-02', -80]] };
const COMPTES = [{ id: 'x', banque: 'CA', debut: null, fin: null }];

async function monde({ releves = [CHEVAL, FIN], depart = 50000, comptes = COMPTES, retouche = null, lignes: changer = null } = {}) {
  const depot = depotMemoire([]), stock = stockageMemoire(), faits = creerFaits(stock), table = [], docs = [], journal = new Map(), lus = []; depot.faits = faits;
  let solde = depart;
  releves.forEach((r, i) => {
    const x = releve(r, solde), s = sha(`x${i}`), nom = `${r.au} - x.pdf`; solde = x.nouveau;
    const f = faitsReleve({ texte: x.texte, banque: 'CA', octetsSha: s, nom, id: `x${i}` }), l = lireReleve(x.texte, 'CA'); assert.deepEqual(f.aProuver, [], x.texte);
    journal.set(s, { releve: { ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, du: l.du, au: l.au, operations: l.ops.length }, lignes: l.ops.map((y) => ({ rang: y.rang, date_op: y.date, montant: y.montant, libelle: y.libelle })) });
    table.push(...l.ops.map((y) => ({ releve: s, page: y.page, rang: y.rang, date_op: y.date, montant: y.montant })));
    docs.push({ doc: f.doc[0], compte: 'x', id: `x${i}`, nom, modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits, _doc: f.doc });
  });
  const jr = jeuReleves(AN, { comptes, docs, journal, manquants: [] }, new Date('2026-01-10T00:00:00Z'));
  if (retouche) { retouche(jr.jeu[1]); jr.jeu[0] = cleJeu('releves', AN, jr.jeu[1]); jr.fin[1].jeu = jr.jeu[0]; }
  await faits.ajouter([...docs.flatMap((d) => [d._doc, ...d.faits]), jr.jeu, jr.fin]);
  const banque = table.filter((x) => x.date_op >= `${AN}-01-01`).map((x) => ({ id: `CA|${x.releve}|${x.rang}#0`, compte: 'CA', releve: x.releve, rang: x.rang, date: x.date_op, montant: x.montant, libelle: `ZORGLUB ${x.rang}` }));
  const jeu = async (mot, an, v, le = '2026-01-11T00:00:00Z') => { const cle = cleJeu(mot, an, v); await faits.ajouter([[cle, v], [cleFin(mot, an, new Date(le)), { jeu: cle, version_code: 'x' }]]); };
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: banque }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] });
  await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: [] });
  await jeu('classement', AN, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts([]), lignes: banque.map((l) => ({ id: l.id, compte: 'CA', date: l.date, date_achat: null, montant: l.montant, regle: 'perso', type: 'perso', pcg: null, bien: null, statut: 'classee', pieces: [] })) });
  const base = async (c) => { lus.push(c); const q = new URLSearchParams(c.split('?')[1]), de = Number(q.get('offset')), l = table.filter((x) => `eq.${x.releve}` === q.get('releve')).map(({ releve: _r, ...x }) => x); return (changer ? changer(l) : l).slice(de, de + 1000); };
  const ecrites = [], vrai = depot.etatEcrire.bind(depot); depot.etatEcrire = async (c, v) => { ecrites.push(c); return vrai(c, v); };
  const lancer = (o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: banque }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, base, comptesReleves: comptes, ...o });
  return { depot, stock, faits, jeu, lancer, lus, ecrites, trio: () => Promise.all(CLES(AN).map((c) => depot.etatLire(c))) };
}
const bloquants = (v) => jugerForme(v, 'lmnp', { an: AN, comptes: 1, a_jour: true, calcul: v.calcul }), siens = (v) => bloquants(v).bloquants.filter((x) => x.champ.startsWith('.ouverture_banque')).map((x) => x.champ);
const inconnus = (v) => bloquants(v).inconnus.filter((x) => x.includes('ouverture_banque'));

test('ouverture prouvée : rubrique rangée avec le jeu du journal, une pièce par banque ; ne bloque pas ; écriture d\'ouverture inchangée', async () => {
  const m = await monde(), r = await m.lancer(), [v] = await m.trio(), o = v.ouverture_banque;
  assert.equal(r.ok, true); assert.equal(o.ok, true); assert.equal(o.jeu, v.sources.releves); assert.deepEqual(o.comptes.map((c) => [c.banque, c.etat, c.rangs]), [['CA', 'bonne', [1, 2]]]);
  assert.equal(o.comptes[0].piece, 'CA, relevé arrêté le 20/01/2025, solde imprimé + opérations 1 à 2 (opérations p. 1)');
  const e = v.journal.ecritures.find((x) => x.source === 'passage-ouverture|CA'); assert.equal(e.lignes.find((l) => l.compte === '512910').debit, 50400); // inventé
  assert.match(v.sources.part_privee_sha, /^[0-9a-f]{16,}$/); assert.ok(VERSIONS.includes('part-privee-controle-1')); // a7 branché : empreinte de la part privée dans les sources
  assert.deepEqual(siens(v), []); assert.deepEqual(inconnus(v), []);
  assert.ok(!JSON.stringify(r).includes('relevé arrêté') && !('ouverture_banque' in r)); // réponse publique inchangée
  assert.deepEqual([v.sources.releves_precedent, typeof v.sources.ouverture_banque_sha], [null, 'string']); assert.equal(VERSION_BRANCHEMENT, 'journal-lmnp-base-52'); /* fusion attente-papiers-1 et papiers-lus-1 : 51 → 52 ; lot lmnp-attente-en-face-1 : 38 → 39 ; lot d6-gerant-havre-1 : 39 → 40 ; lot a7-part-privee-1 : 40 → 41 ; lot d6-ouverture-havre-1 : 41 → 42 ; lot d6-ouverture-havre-2 : 42 → 43 */ assert.ok(VERSIONS.includes(VERSION_OUVERTURE_SOURCE));
});

test('compte ouvert après le 1er janvier : « sans-ouverture », ne bloque pas', async () => {
  const comptes = [{ id: 'x', banque: 'CA', debut: '2025-02-01', fin: null }], m = await monde({ comptes, depart: 0, releves: [{ du: '2025-02-01', au: '2025-12-31', ops: [['2025-02-03', 900], ['2025-06-02', -80]] }] });
  assert.equal((await m.lancer()).ok, true); const [v] = await m.trio(); assert.deepEqual(v.ouverture_banque.comptes.map((c) => c.etat), ['sans-ouverture']); assert.deepEqual(siens(v), []); assert.deepEqual(inconnus(v), []);
});

test('ouverture pas refaite, opération illisible, règles ou comptes différents : journal rangé, validation bloquée, aucun champ inconnu', async () => {
  for (const [nom, o, plus, comptes] of [
    ['opération changée', { lignes: (l) => l.map((x, i) => (i ? x : { ...x, montant: x.montant + 1 })) }, {}, 1], ['opération vide', { lignes: (l) => [null, ...l.slice(1)] }, {}, 1],
    ['autres règles', { retouche: (j) => { j.regles_jeu = 'jeu-releves-0'; } }, {}, 0], ['autres comptes', {}, { comptesReleves: [...COMPTES, { id: 'y', banque: 'SG', debut: null, fin: null }] }, 0]]) {
    const m = await monde(o), r = await m.lancer(plus), [v] = await m.trio();
    assert.equal(r.ok, true, nom); assert.equal(v.ouverture_banque.ok, false, nom); assert.equal(v.ouverture_banque.comptes.length, comptes, nom); assert.ok(v.ouverture_banque.raisons.length, nom);
    assert.ok(siens(v).includes('.ouverture_banque.ok'), nom); assert.equal(siens(v).includes('.ouverture_banque.comptes[].etat'), comptes === 1, nom); assert.deepEqual(inconnus(v), [], nom);
    assert.ok(v.journal.ecritures.some((x) => x.source === 'passage-ouverture|CA'), nom);
  }
});

test('compte fermé avant l\'exercice, sans relevé : absent de la rubrique, ne bloque pas', async () => {
  const m = await monde({ comptes: [...COMPTES, { id: 'z', banque: 'SG', debut: null, fin: '2024-06-30' }] }), r = await m.lancer(), [v] = await m.trio();
  assert.equal(r.ok, true); assert.equal(v.ouverture_banque.ok, true); assert.deepEqual(v.ouverture_banque.comptes.map((c) => [c.banque, c.etat]), [['CA', 'bonne']]); assert.deepEqual(siens(v), []);
});

test('ancien journal sans la rubrique : champ absent, jamais prouvé', async () => {
  const m = await monde(); await m.lancer(); const [v] = await m.trio(); delete v.ouverture_banque;
  assert.ok(siens(v).includes('.ouverture_banque.ok'));
});

test('jeu des relevés de N ou de N-1 changé pendant le calcul : rien d\'écrit', async () => {
  for (const an of [AN, AN - 1]) {
    const m = await monde(); let fait = false;
    const porte = async () => { if (!fait) { fait = true; await m.jeu('releves', an, { comptes: [], docs: [], a_prouver: [], autre: an }, '2026-01-20T00:00:00Z'); } };
    m.ecrites.length = 0; assert.equal((await m.lancer({ porte })).code, 'entrees-changees', String(an)); assert.equal(fait, true); assert.deepEqual(m.ecrites, []);
  }
});

test('le module reçoit les jeux du journal et ne les relit jamais en base', async () => {
  const m = await monde(), vus = [], vrai = m.faits.jeuActif, relus = [], espion = Object.assign(Object.create(m.faits), { jeuActif: (n, a) => { if (n === 'releves') vus.push(a); return vrai(n, a); } });
  const module = async (f, an, o) => { const avant = vus.length, r = await ouvertureSourceDe(f, an, o); relus.push(vus.length - avant); return r; };
  assert.equal((await m.lancer({ faits: espion, modules: { ouvertureSourceDe: module } })).ok, true); assert.deepEqual(relus, [0]); assert.equal(vus.filter((a) => a === AN - 1).length, 2); // N-1 : lu pour juger, puis relu une fois avant l'écriture
});

test('lecture ratée ou réponse illisible du module : rien d\'écrit, l\'ancien journal reste', async () => {
  const m = await monde(); await m.lancer(); const avant = await m.trio(); m.ecrites.length = 0;
  assert.equal((await m.lancer({ base: async () => { throw new Error('saturé'); } })).code, 'lecture-ratee');
  for (const x of [null, {}, { ok: 'oui', comptes: [] }, { ok: true }, { ok: true, comptes: [], raisons: null }]) assert.equal((await m.lancer({ modules: { ouvertureSourceDe: async () => x } })).code, 'lecture-ratee', JSON.stringify(x));
  assert.deepEqual(m.ecrites, []); assert.deepEqual(await m.trio(), avant);
});

test('arrêt du calcul : même valeur qu\'avant, module pas appelé, jeu de N-1 pas relu', async () => {
  const m = await monde(), vus = [], vrai = m.faits.jeuActif, espion = Object.assign(Object.create(m.faits), { jeuActif: (n, a) => { if (n === 'releves') vus.push(a); return vrai(n, a); } });
  const r = await m.lancer({ faits: espion, banque: async () => ({ ok: true, lignes: [] }) }), [v] = await m.trio();
  assert.deepEqual(r, { ok: false, code: 'banque-absente', deja: false }); assert.equal(v.erreur, 'banque-absente'); assert.ok(!('ouverture_banque' in v) && !('releves_precedent' in v.sources)); assert.deepEqual(m.lus, []); assert.ok(!vus.includes(AN - 1));
});

test('rien de changé : « deja », aucune écriture ; année validée, rubrique différente : écritures intactes', async () => {
  const m = await monde(); await m.lancer(); m.ecrites.length = 0;
  assert.equal((await m.lancer()).deja, true); assert.deepEqual(m.ecrites, []);
  const t = await m.trio(), g = validerJournalLmnp({ an: AN, trio: t, calculVerifie: t[0].calcul, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: new Date(MAJ), ficheLue: { presente: false } });
  assert.equal(g.ok, true, g.erreur); await m.faits.ajouter([g.copie]); await m.stock.inserer([[g.cle, g.fiche]]);
  const r = await m.lancer({ modules: { ouvertureSourceDe: async () => ({ ...t[0].ouverture_banque, ok: false }) } }), [v] = await m.trio();
  assert.equal(r.ok, true); assert.equal(r.fige, true); assert.equal(v.ouverture_banque.ok, false); assert.deepEqual(v.journal.ecritures, t[0].journal.ecritures);
});
