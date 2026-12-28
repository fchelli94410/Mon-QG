// Lot virements-2026-1 (étapes 43 et 76, 28/12/2026) : un essai au moins par cas de docs/lancements/LOT-virements-2026-1.json.
// Noms, dates, montants, références et libellés inventés ; règles et réglages : ceux du dépôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { jugeVirements, virementsRendus, PLUSIEURS, REGLAGE_ILLISIBLE } from '../compta/preuves/virements-internes.js';
import { jugerLignes, REGLAGE_REMBOURSES } from '../compta/preuves/verdicts.js';
import { aReporter, BANQUE_ABSENTE, piecesDAvant, relierReportees, REPETE } from '../compta/preuves/pieces-reportees.js';
import { AU_DELA, APRES_LA_FIN, joindre } from '../compta/preuves/joindre.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig, jeuClassement } from '../compta/faits/classement.js';
import { empreinteVerdicts, verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { rangerBanque } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { CLES } from '../api/_compta_journal_lmnp.js';
import * as MONDE from './monde-sans-justificatif.js';

const req = createRequire(import.meta.url);
const CFGV = req('../config/classement.json'), LMNP = req('../config/journal-entites.json').lmnp, REGLAGES = LMNP.virements_internes, DELAI = LMNP.delai_virement_jours, SOURCES = req('../config/intermediaires.json').sources;
const REGLES = new Map(CFGV.regles.map((/** @type {any} */ r) => [r.id, r])), AN = 2031;
let n = 0;
const L = (/** @type {string} */ compte, /** @type {string} */ jour, /** @type {number} */ montant, /** @type {any} */ libelle, o = {}) => ({ id: `${compte}|r|${++n}#0`, compte, date: `${AN}-${jour}`, montant, libelle, regle: 'interne', type: 'interne', ...o });
const J = (/** @type {any[]} */ lignes, /** @type {any} */ reglages = REGLAGES) => jugeVirements({ lignes, delai: DELAI, reglages, regles: REGLES });
/** sort de chaque ligne, sans effet de l'ordre reçu */
const dit = (/** @type {any[]} */ ...lignes) => { const f = (/** @type {any[]} */ l) => { const r = J(l); return lignes.map((x) => (r.doutes.has(x.id) ? 'doute' : r.sort.get(x.id) ?? null)); }, a = f(lignes); assert.deepEqual(f([...lignes].reverse()), a, 'ordre reçu sans effet'); return a; };
const REF = '0'.repeat(20) + '1234', REF2 = '0'.repeat(20) + '5678'; // inventé
const EMIS = (/** @type {string} */ suite) => `000001 VIR INSTANTANE EMIS | ${suite}`;

test('virement émis le même jour que deux crédits de même montant : la référence commune choisit, l\'autre crédit reste à prouver', () => {
  const d = L('SG', '05-07', -500, EMIS(`POUR: LCL DUPONT | 07 05 BQ CRLY CPT X | REF: 12 | REF: ${REF} | CHEZ: CRLYFRPPXXX`));
  assert.deepEqual(dit(d, L('CA', '05-07', 500, '07.05 Virement De M. Dupont'), L('LCL', '05-07', 500, `VIR INST M DUPONT 07.05.31 | REF.CLIENT:${REF}`)), ['paire', null, 'paire']);
  // la référence seule suffit, même plus loin de deux jours
  assert.deepEqual(dit(L('SG', '05-07', -500, EMIS(`REF: ${REF}`)), L('CA', '05-07', 500, '07.05 Virement De M. Dupont'), L('LCL', '05-09', 500, `VIREMENT | REF.CLIENT:${REF}`)), ['paire', null, 'paire']);
});

test('banque destinataire nommée sans référence : reliée au bon compte ; seul crédit sur un autre compte : jamais une paire', () => {
  for (const t of ['POUR: LCL DUPONT', 'POUR: M DUPONT | CHEZ: CRLYFRPP', 'POUR: M DUPONT | 07 05 BQ CRLY CPT X']) {
    assert.deepEqual(dit(L('SG', '05-07', -500, EMIS(t)), L('LCL', '05-08', 500, 'VIREMENT M DUPONT | REF.CLIENT:NOTPROVIDED')), ['paire', 'paire'], t);
    assert.deepEqual(dit(L('SG', '05-07', -500, EMIS(t)), L('CA', '05-07', 500, '07.05 Virement De M. Dupont')), [null, null], t);
  }
  assert.deepEqual(dit(L('CA', '05-07', -500, '07.05 Virement Vir Inst vers dupont Sg | ¨'), L('BRED', '05-07', 500, 'Virement reçu'), L('SG', '05-08', 500, 'VIR INST RE 12 | DE: M. DUPONT')), ['paire', null, 'paire']);
  assert.deepEqual(dit(L('N26', '05-07', -500, 'LCL DUPONT'), L('N26', '05-07', -500, 'BRED DUPONT'), L('LCL', '05-07', 500, 'VIR INST'), L('BRED', '05-07', 500, 'Virement instantané reçu 12 | ntsbfrm1xxx')), ['paire', 'paire', 'paire', 'paire']);
});

test('banque émettrice nommée au crédit : un débit d\'un troisième compte n\'est jamais la paire', () => {
  assert.deepEqual(dit(L('CA', '05-07', -500, '07.05 Virement Web dupont zz'), L('BRED', '05-07', 500, 'Virement SEPA reçu 12 | m dupont | sogefrpp')), [null, null]);
  assert.deepEqual(dit(L('SG', '05-06', -500, 'VIR PERM | POUR: M DUPONT'), L('BRED', '05-07', 500, 'Virement SEPA reçu 12 | m dupont | sogefrpp')), ['paire', 'paire']);
});

test('références différentes, passe-partout, communes à banque contraire, répétées', () => {
  const V = (/** @type {string} */ r) => L('LCL', '05-07', 500, `VIREMENT M DUPONT | REF.CLIENT:${r}`);
  assert.deepEqual(dit(L('SG', '05-07', -500, EMIS(`REF: ${REF}`)), V(REF2)), [null, null]);
  // passe-partout : ne départage pas deux crédits
  assert.deepEqual(dit(L('BRED', '05-07', -500, 'Virement SEPA émis | notprovided'), V('NOTPROVIDED'), L('CA', '05-07', 500, '07.05 Virement De M. Dupont')), ['doute', 'doute', 'doute']);
  const Z = '0'.repeat(22); assert.deepEqual(dit(L('SG', '05-07', -500, EMIS(`REF: ${Z}`)), V(Z), L('CA', '05-07', 500, 'x')), ['doute', 'doute', 'doute'], 'référence faite de zéros');
  assert.deepEqual(dit(L('SG', '05-07', -500, EMIS(`POUR: BRED | REF: ${REF}`)), V(REF)), [null, null], 'banque contraire');
  assert.deepEqual(dit(L('SG', '05-07', -500, EMIS(`REF: ${REF}`)), V(REF), V(REF)), ['doute', 'doute', 'doute'], 'même référence sur deux crédits');
  assert.deepEqual(dit(L('SG', '05-01', -500, EMIS(`REF: ${REF}`)), V(REF)), [null, null], 'hors délai');
  assert.deepEqual(dit(L('SG', '05-07', -501, EMIS(`REF: ${REF}`)), V(REF)), [null, null], 'autre montant');
});

test('égalité que rien ne départage : rien de prouvé, raison dite ; groupe complet : toutes les lignes reliées', () => {
  assert.deepEqual(dit(L('SG', '05-07', -500, 'VIR PERM'), L('CA', '05-08', 500, 'x'), L('LCL', '05-06', 500, 'y')), ['doute', 'doute', 'doute']);
  assert.deepEqual(dit(L('SG', '05-07', -500, 'VIR PERM'), L('CA', '05-07', -500, 'z'), L('LCL', '05-07', 500, 'y')), ['doute', 'doute', 'doute']);
  assert.deepEqual(dit(L('SG', '05-07', -500, 'VIR'), L('SG', '05-07', -500, 'VIR'), L('N26', '05-06', 500, 'M DUPONT'), L('N26', '05-08', 500, 'M DUPONT')), ['paire', 'paire', 'paire', 'paire']);
  // un crédit que sa référence relie n'est pas pris par un débit de même jour
  assert.deepEqual(dit(L('SG', '05-05', -500, EMIS(`REF: ${REF}`)), L('CA', '05-07', -500, 'z'), L('LCL', '05-07', 500, `y | REF.CLIENT:${REF}`)), ['paire', null, 'paire']);
});

test('le motif du virement ne nomme jamais la banque ; banque absente du réglage = non suivie, jamais « non nommée »', () => {
  assert.deepEqual(dit(L('SG', '05-07', -500, EMIS('POUR: M DUPONT | MOTIF: pret LCL n26 bred')), L('BRED', '05-07', 500, 'Virement reçu')), ['paire', 'paire']);
  // motif libre sans mot « motif » devant : le nom d'une banque n'y est pas lu, la vraie paire reste et la fausse n'existe pas
  assert.deepEqual(dit(L('CA', '05-07', -500, '07.05 Virement Web m dupont | lcl loyer'), L('N26', '05-07', 500, 'M DUPONT'), L('LCL', '05-10', 500, 'VIREMENT')), ['paire', 'paire', null]);
  assert.deepEqual(dit(L('CA', '05-07', -500, '07.05 Virement Web dupont sg | bred avance'), L('SG', '05-07', 500, 'VIR INST RE 12')), ['paire', 'paire']);
  assert.deepEqual(dit(L('BRED', '05-07', -500, 'Virement SEPA émis | lcl avance | sogefrppxxx'), L('SG', '05-07', 500, 'VIR INST RE 12')), ['paire', 'paire']);
  assert.deepEqual(dit(L('SG', '05-07', -500, EMIS('POUR: M DUPONT | CHEZ: ZZZZFRPP')), L('BRED', '05-07', 500, 'Virement reçu')), [null, null]);
  assert.deepEqual(dit(L('SG', '05-07', -500, 'VIR'), L('BRED', '05-07', 500, 'Virement reçu | zzzzfrppxxx')), [null, null]);
  // second compte de la même banque, non suivi
  assert.deepEqual(dit(L('SG', '05-07', -500, EMIS('POUR: M DUPONT | CHEZ: SOGEFRPP')), L('BRED', '05-07', 500, 'Virement reçu')), [null, null]);
});

test('réglage des banques mal formé : rien de prouvé, raison dite', () => {
  const B = REGLAGES.banques, l = [L('SG', '05-07', -500, 'VIR'), L('BRED', '05-07', 500, 'y')];
  for (const banques of [undefined, null, {}, { ...B, codes: {} }, { ...B, noms: {} }, { ...B, beneficiaire: '' }, { ...B, code: '(' }, { ...B, reference: '' }, { ...B, noms: { SG: '' } }, { ...B, codes: { soge: 5 } }]) { const r = J(l, { ...REGLAGES, banques }); assert.equal(r.raison, REGLAGE_ILLISIBLE); assert.equal(r.sort.size, 0); }
  assert.equal(J(l, { ...REGLAGES, annulations: [{ ...REGLAGES.annulations[0], largeur: '44' }] }).raison, REGLAGE_ILLISIBLE);
});

// ---------- virements rendus par la banque ----------
const PIECE = { regle: 'proches', type: 'piece' }, OPT = { delai: DELAI, reglages: REGLAGES, regles: REGLES };
const INST = '26.05 Virement Vir Inst vers zoe dupontel | ¨', ANNUL = '26.05 Annul. Vir Inst vers zoe dupontel', WEB = '27.05 Virement Web zoe dupontel', COUPE = '26.05 Rejet Rejet Recu Virt Sepa zoe dupontel'.slice(0, 44);

test('largeur de colonne : nom coupé admis seulement quand le libellé remplit la colonne', () => {
  assert.equal(COUPE.length, REGLAGES.annulations[1].largeur); assert.ok(!COUPE.endsWith('dupontel'));
  const rendu = (/** @type {string} */ web, /** @type {string} */ rejet) => { const d = L('CA', '05-26', -900, web, PIECE), c = L('CA', '05-29', 900, rejet); return virementsRendus([d, c], OPT).get(d.id) === c; };
  assert.ok(rendu(WEB, COUPE)); assert.ok(!rendu(WEB, COUPE.slice(0, 41)), 'colonne pas remplie'); assert.ok(!rendu('27.05 Virement Web zoe durand', COUPE), 'autre nom');
});

test('même jour, instantané annulé et ordinaire rejeté : chaque débit « pièce attendue » avec son crédit, jamais dans une paire', () => {
  const i = L('CA', '05-26', -900, INST, PIECE), w = L('CA', '05-26', -900, WEB, PIECE), a = L('CA', '05-26', 900, ANNUL), r = L('CA', '05-29', 900, COUPE);
  assert.deepEqual([...virementsRendus([w, r, a, i], OPT)].map(([d, c]) => [d, c.id]).sort(), [[i.id, a.id], [w.id, r.id]].sort());
  // sans annulation : le débit ne prend pas la place du vrai débit et n'est jamais relié
  const p = { ...L('CA', '05-07', -500, 'x', PIECE), piece: true }, v = L('SG', '05-08', -500, 'VIR'), c = L('BRED', '05-07', 500, 'y');
  assert.deepEqual(dit(p, v, c), [null, 'paire', 'paire']); assert.deepEqual(dit(p, c), [null, null]);
  assert.equal(virementsRendus([p, c], OPT).size, 0);
  // rejet de janvier : une seule des deux lignes dans l'année ; crédit daté avant ; part de carte
  assert.equal(virementsRendus([w], OPT).size, 0); assert.equal(virementsRendus([L('CA', '05-30', -900, WEB, PIECE), r], OPT).size, 0);
  assert.equal(virementsRendus([{ ...w, id: 'CA|r|99#1' }, r], OPT).size, 0); assert.equal(virementsRendus([w, r], { ...OPT, reglages: undefined }).size, 0);
});

/** verdicts, classement et journal d'une banque inventée, par les vrais modules */
const chaine = (/** @type {any[]} */ lignes, /** @type {any} */ o = {}) => {
  const banque = lignes.map((l) => { const [compte, releve, rang] = l.id.replace('#0', '').split('|'); return { compte, releve, rang: Number(rang), date: l.date, montant: l.montant, libelle: l.libelle }; });
  const cfg = { ...CFGV, regles: CFGV.regles.map((/** @type {any} */ r) => (r.id === 'interne' ? { ...r, libelle: 'annul|rejet|virement fictif' } : r.id === 'proches' ? { ...r, libelle: 'dupontel' } : r)).filter((/** @type {any} */ r) => ['epargne-virement', 'interne', 'proches'].includes(r.id)) };
  const v = jugerLignes(lignes, o.liens || [], o.pieces || [], {}, REGLAGE_REMBOURSES, virementsRendus(lignes, OPT)), bv = { maj: 'l', banque_maj: 'b', ...v, ...(o.bv || {}) };
  const jeu = jeuClassement(AN, { journal: banque, cfg, sources: SOURCES, lignes, verdicts: bv, banqueMaj: 'b', liensMaj: 'l' }, new Date(`${AN}-12-20T10:00:00.000Z`)).jeu[1];
  const j = journalLmnp(/** @type {any} */ ({ an: AN, banque, classement: jeu.lignes, cfgClassement: cfg, cfg: LMNP, verdicts: verdictsDuJeu('journal' in o ? o.journal : bv, 'b', 'l'), od: [], ouvertures: [], biensConnus: [{ id: 'b1', nom: 'Bien Un', type: 'bien' }], pieces: o.pieces || [] }));
  assert.equal(j.erreur, undefined);
  const face = (/** @type {any} */ l) => { const e = j.ecritures.find((/** @type {any} */ y) => `${y.source}#0` === l.id).lignes.find((/** @type {any} */ y) => !String(y.compte).startsWith('512')); return [e.compte, e.statut, e.raison ?? null]; };
  const codes = (/** @type {any} */ l) => { const e = j.ecritures.find((/** @type {any} */ y) => `${y.source}#0` === l.id).lignes.find((/** @type {any} */ y) => !String(y.compte).startsWith('512')); return (e.causes || []).map((/** @type {any} */ c) => c.code); };
  return { v, jeu, j, face, codes, verdict: (/** @type {any} */ l) => v.verdicts.find((x) => x.ligne === l.id), statut: (/** @type {any} */ l) => jeu.lignes.find((/** @type {any} */ x) => x.id === l.id).statut };
};
const ABSENT = 'virement interne : compte en face absent';

test('au journal : les deux lignes d\'un virement rendu au compte d\'attente, prouvées, solde nul, listées en annulation', () => {
  const d = L('CA', '05-26', -900, INST, PIECE), c = L('CA', '05-26', 900, ANNUL), r = chaine([d, c]);
  assert.equal(r.verdict(d).verdict, 'annule'); assert.equal(r.verdict(d).contrepartie, c.id); assert.match(r.verdict(d).raison, /annulé ou rejeté par la banque/); assert.equal(r.verdict(c), undefined);
  assert.equal(r.statut(d), 'annulee'); assert.equal(r.statut(c), 'classee');
  for (const l of [d, c]) assert.deepEqual(r.face(l), [LMNP.attente, 'reliee', null]);
  assert.deepEqual(r.j.annulations, [{ sources: [c.id, d.id].map((x) => x.replace('#0', '')).sort() }]);
});

test('au journal : verdicts absents, périmés ou sans la marque : les deux lignes à prouver, jamais une seule annulée', () => {
  const d = L('CA', '05-26', -900, INST, PIECE), c = L('CA', '05-26', 900, ANNUL);
  const sansMarque = jugerLignes([d, c], [], []);
  for (const o of [{ bv: { version: 'verdicts-0' } }, { journal: null }, { journal: { maj: 'l', banque_maj: 'b', ...sansMarque } }]) {
    const r = chaine([d, c], o); assert.equal(r.face(d)[1], 'a-prouver'); assert.deepEqual(r.face(c), [LMNP.exploitant, 'a-prouver', ABSENT]);
  }
});

test('au journal : débit déjà relié à sa pièce : jamais rendu, le crédit reste à prouver ; égalité dite dans la raison', () => {
  const d = L('CA', '05-26', -900, INST, PIECE), c = L('CA', '05-26', 900, ANNUL), piece = { cle: 'p#1', domaine: 'lmnp', type: 'facture', vendeur: 'Zoe Dupontel', date: `${AN}-07-20`, montant: 900, montant_verifie: true };
  const r = chaine([d, c], { pieces: [piece], liens: [{ piece: 'p#1', ligne: d.id }] });
  assert.equal(r.verdict(d).verdict, 'reliee'); assert.deepEqual(r.face(c), [LMNP.exploitant, 'a-prouver', ABSENT]);
  const l = [L('SG', '03-07', -500, 'virement fictif'), L('CA', '03-07', 500, 'virement fictif'), L('LCL', '03-07', 500, 'virement fictif')], q = chaine(l);
  for (const x of l) assert.deepEqual(q.face(x), [LMNP.exploitant, 'a-prouver', PLUSIEURS]);
});

test('causes : virement rendu sans cause ; égalité et compte en face absent : contrôle non fait', () => {
  const d = L('CA', '05-26', -900, INST, PIECE), c = L('CA', '05-26', 900, ANNUL), r = chaine([d, c]);
  for (const x of [d, c]) assert.deepEqual(r.codes(x), []);
  const s = chaine([d, c], { journal: null }); assert.deepEqual(s.codes(c), ['controle-non-fait']);
  const l = [L('SG', '03-07', -500, 'virement fictif'), L('CA', '03-07', 500, 'virement fictif'), L('LCL', '03-07', 500, 'virement fictif')], q = chaine(l);
  for (const x of l) assert.deepEqual(q.codes(x), ['controle-non-fait']);
});

// ---------- factures de l'année d'avant payées dans l'année ----------
const P = (/** @type {string} */ cle, /** @type {string} */ date, /** @type {number} */ montant, vendeur = 'Zorblax', o = {}) => ({ cle, domaine: 'lmnp', type: 'facture', vendeur, date, montant, montant_verifie: true, empreinte_fichier: `e-${cle}`, ...o });
const D = (/** @type {string} */ jour, /** @type {number} */ montant, libelle = 'PRLV ZORBLAX', o = {}) => L('SG', jour, montant, libelle, { type: 'piece', regle: 'r', ...o });
/** dernière ligne lue du compte en N-1 : sans rapport */ const FIN = { ...D('12-31', -12345), id: 'SG|q|9#0', date: `${AN - 1}-12-31` };
const reporter = async (/** @type {any} */ { avant, liensAvant, pieces = [], lignes, banqueAvant = [FIN] }) => {
  const lues = /** @type {string[]} */ ([]), liens = joindre(pieces, lignes);
  const r = await relierReportees({ an: AN, pieces, lignes, liens, options: { groupes: CFGV.paiementsGroupes }, juger: (l, p) => jugerLignes(lignes, l, p), lire: async (c) => { lues.push(c); return c === `base-liens:${AN - 1}` ? (liensAvant === undefined ? { liens: avant.map((/** @type {any} */ p) => ({ piece: p.cle, ligne: null, raison: AU_DELA })) } : liensAvant) : { lignes: banqueAvant }; }, lirePieces: async (a) => { lues.push(`pieces:${a}`); return avant; } });
  return { ...r, lues, de: (/** @type {any} */ l) => r.verdicts.verdicts.find((/** @type {any} */ v) => v.ligne === l.id) };
};

test('facture de décembre payée en janvier, facture de l\'année rangée en N-1, par prélèvement, par carte, deux pièces pour un paiement : reliées, liens de l\'année intacts', async () => {
  const l1 = D('01-04', -700), l2 = D('02-03', -300, 'PRLV KRONOX'), l3 = D('02-05', -80, 'PRLV KRONOX'), propre = P('n#1', `${AN}-02-01`, 80, 'Kronox');
  const r = await reporter({ avant: [P('a#1', `${AN - 1}-12-20`, 700), P('a#2', `${AN}-01-28`, 300, 'Kronox')], pieces: [propre], lignes: [l1, l2, l3] });
  assert.deepEqual([l1, l2, l3].map((l) => [r.de(l).verdict, r.de(l).pieces]), [['reliee', ['a#1']], ['reliee', ['a#2']], ['reliee', ['n#1']]]);
  assert.deepEqual(r.reportees.map((x) => [x.piece, x.lignes, x.exercice]), [['a#1', [l1.id], AN - 1], ['a#2', [l2.id], AN - 1]]);
  const carte = D('01-05', -900, 'CARTE X1 03/01 AMAZON PAYMENTS'), duo = await reporter({ avant: [P('d#1', `${AN - 1}-12-30`, 500, 'Zorblax (via Amazon)', { ref_paiement: 'REF-DUO' }), P('d#2', `${AN - 1}-12-30`, 400, 'Kronox (via Amazon)', { ref_paiement: 'REF-DUO' })], lignes: [carte] });
  assert.deepEqual([duo.de(carte).verdict, duo.de(carte).pieces], ['reliee', ['d#1', 'd#2']]);
  assert.equal(r.verdicts.compte.reliee, 3); assert.equal(Object.values(r.verdicts.compte).reduce((s, x) => /** @type {any} */ (s) + x, 0), r.verdicts.verdicts.length);
});

test('déjà payée, payée par un gérant, écartée pour une autre raison, sans liens rangés : jamais proposée', async () => {
  const avant = [P('a#1', `${AN - 1}-12-20`, 700)], l = D('01-04', -700);
  for (const x of [{ ligne: 'SG|q|1#0', raison: null }, { ligne: null, raison: AU_DELA, gerant: { source: 'g' } }, { ligne: null, raison: 'montant non vérifié sur le texte' }]) { const r = await reporter({ avant, liensAvant: { liens: [{ piece: 'a#1', ...x }] }, lignes: [l] }); assert.equal(r.de(l).verdict, 'a-prouver'); assert.deepEqual(r.lues, [`base-liens:${AN - 1}`]); }
  for (const liensAvant of [null, {}, { liens: 'x' }]) assert.deepEqual((await reporter({ avant, liensAvant, lignes: [l] })).reportees, []);
  assert.equal((await reporter({ avant, liensAvant: { liens: [{ piece: 'a#1', ligne: null, raison: `${APRES_LA_FIN} sur les comptes` }] }, lignes: [l] })).de(l).verdict, 'reliee');
});

test('même facture dans les deux années : celle de l\'année gagne', () => {
  const a = P('a#1', `${AN}-01-02`, 700), cles = new Set(['a#1']);
  for (const q of [P('a#1', `${AN}-03-02`, 1), P('n#1', `${AN}-01-02`, 700, 'ZORBLAX'), P('n#1', `${AN}-03-02`, 1, 'autre', { empreinte_fichier: 'e-a#1' })]) assert.deepEqual(aReporter([a], cles, [q]), []);
  assert.deepEqual(aReporter([a], cles, [P('n#1', `${AN}-02-02`, 700)]), [a]); assert.deepEqual(aReporter([a], new Set(), []), []);
});

test('ligne qui a déjà une pièce de l\'année au montant : verdict et raison inchangés ; ligne d\'une autre nature : jamais citée', async () => {
  const l = D('01-04', -700, 'CARTE INCONNUE'), prive = D('01-05', -900, 'PRLV KRONOX', { type: 'perso' }), pieces = [P('n#1', `${AN}-01-03`, 700, 'Autrenom')];
  const r = await reporter({ avant: [P('a#1', `${AN - 1}-12-20`, 700), P('a#2', `${AN - 1}-12-20`, 900, 'Kronox')], pieces, lignes: [l, prive] });
  assert.deepEqual(r.de(l), jugerLignes([l], joindre(pieces, [l]), pieces).verdicts[0]); assert.deepEqual(r.reportees, []);
});

test('facture proposée mais non reliée : la raison de la ligne la nomme', async () => {
  const l = D('01-04', -700, 'CARTE INCONNUE'), r = await reporter({ avant: [P('a#1', `${AN - 1}-12-20`, 700)], lignes: [l] });
  assert.equal(r.de(l).verdict, 'a-prouver'); assert.match(r.de(l).raison, /Zorblax.*non reliée/); assert.deepEqual(r.reportees, []);
});

test('abonnement au même prix à cheval sur deux années : non relié, sauf date de prélèvement imprimée', async () => {
  const l = D('01-28', -700), banqueAvant = [{ ...D('01-28', -700), id: 'SG|q|1#0', date: `${AN - 1}-10-28` }, FIN];
  const r = await reporter({ avant: [P('a#1', `${AN - 1}-12-20`, 700)], lignes: [l], banqueAvant });
  assert.equal(r.de(l).verdict, 'a-prouver'); assert.ok(r.de(l).raison.includes(REPETE));
  // même prix payé par un autre compte ou rangé par une autre règle ; banque de l'année d'avant absente ou vide
  for (const m of [{ compte: 'CA' }, { regle: 'autre' }]) assert.ok((await reporter({ avant: [P('a#1', `${AN - 1}-12-20`, 700)], lignes: [l], banqueAvant: [{ ...banqueAvant[0], ...m }, FIN] })).de(l).raison.includes(REPETE));
  for (const b of [[], null, [{ ...FIN, date: `${AN - 1}-11-30` }], [{ ...FIN, compte: 'CA' }]]) { const q = await reporter({ avant: [P('a#1', `${AN - 1}-12-20`, 700)], lignes: [l], banqueAvant: b }); assert.equal(q.de(l).verdict, 'a-prouver'); assert.ok(q.de(l).raison.includes(BANQUE_ABSENTE)); }
  const s = await reporter({ avant: [P('a#1', `${AN}-01-20`, 700, 'Zorblax', { preleve_le: `${AN}-01-28` })], lignes: [l], banqueAvant });
  assert.equal(s.de(l).verdict, 'reliee');
});

test('pièces d\'avant pour le journal : seulement celles encore sans ligne en N-1 ; rien à lire sans clé', async () => {
  const p = [P('a#1', `${AN - 1}-12-20`, 700), P('a#2', `${AN - 1}-12-21`, 800)], lire = async () => ({ liens: [{ piece: 'a#1', ligne: null, raison: AU_DELA }, { piece: 'a#2', ligne: 'SG|q|1#0', raison: null }] });
  assert.deepEqual(await piecesDAvant({ an: AN, cles: ['a#1', 'a#2', 'z#1'], lire, lirePieces: async () => p }), [p[0]]);
  const jamais = async () => { throw new Error('aucune lecture attendue'); };
  assert.deepEqual(await piecesDAvant({ an: AN, cles: [], lire: jamais, lirePieces: jamais }), []);
  assert.deepEqual(await piecesDAvant({ an: AN, cles: ['a#1'], lire: async () => null, lirePieces: jamais }), []);
});

test('en base : année d\'avant jamais écrite, lien reporté rangé à part ; lecture de l\'année d\'avant ratée : rien d\'écrit', async () => {
  const d = depotMemoire(), l = D('01-04', -700), o = { depot: d, porte: async () => {}, maintenant: () => 'le' };
  d.etat.set(`base-banque:${AN - 1}`, { lignes: [FIN] });
  d.etat.set(`base-pieces-index:lmnp:${AN - 1}`, { ids: ['F1'], nb: { F1: 1 } });
  d.etat.set(`base-pieces:lmnp:${AN - 1}:F1`, { fichier: 'F1', nom: 'f.pdf', pieces: [{ rang: 1, type: 'facture', vendeur: 'Zorblax', date: `${AN - 1}-12-20`, montant: 700, montant_verifie: true }] });
  const avant = { maj: 'a', liens: [{ piece: 'F1#1', ligne: null, regle: null, raison: AU_DELA }] }; d.etat.set(`base-liens:${AN - 1}`, structuredClone(avant));
  assert.equal((await rangerBanque({ an: AN, lignes: [l] }, o)).ok, true);
  assert.equal(d.etat.get(`base-verdicts:${AN}`).verdicts[0].verdict, 'reliee');
  assert.deepEqual(d.etat.get(`base-liens:${AN}`).reportees, [{ piece: 'F1#1', lignes: [l.id], regle: 'unique', exercice: AN - 1 }]); assert.deepEqual(d.etat.get(`base-liens:${AN}`).liens, []);
  assert.deepEqual(d.etat.get(`base-liens:${AN - 1}`), avant);
  const e = depotMemoire(), lire = e.etatLire.bind(e); e.etatLire = async (/** @type {string} */ c) => { if (c === `base-liens:${AN - 1}`) throw new Error('service muet'); return lire(c); };
  await rangerBanque({ an: AN, lignes: [l] }, { ...o, depot: e }).then((x) => assert.ok(!x.verdicts, 'aucun verdict rendu'), (x) => assert.match(String(x.message), /service muet/));
  assert.ok(!e.etat.has(`base-liens:${AN}`)); assert.ok(!e.etat.has(`base-verdicts:${AN}`));
});

test('au journal : facture de l\'année d\'avant reliée à une ligne de janvier : compte d\'attente, raison dite ; facture de l\'année : jugée comme les autres', () => {
  const ligne = () => L('SG', '01-04', -700, 'dupontel', PIECE), f = (/** @type {string} */ date) => { const l = ligne(), r = chaine([l], { pieces: [P('a#1', date, 700, 'Dupontel', { theme: 'conciergerie', bien: 'b1' })], liens: [{ piece: 'a#1', ligne: l.id }] }); assert.equal(r.verdict(l).verdict, 'reliee'); return r.face(l); };
  const [compte, statut, raison] = f(`${AN - 1}-12-20`), propre = f(`${AN}-01-03`);
  assert.equal(compte, LMNP.attente); assert.equal(statut, 'a-prouver'); assert.match(String(raison), /pièce d'un autre exercice/);
  assert.equal(propre[0], LMNP.comptes_pieces.couples.find((/** @type {any} */ c) => c.nature === 'conciergerie').compte);
});

test('pièce privée de l\'année d\'avant : marquée comme venue d\'avant', async () => {
  const l = D('01-04', -700), r = await reporter({ avant: [P('a#1', `${AN - 1}-12-20`, 700, 'Zorblax', { domaine: 'perso' })], lignes: [l] });
  assert.deepEqual([r.de(l).verdict, r.de(l).reportees], ['perso', ['a#1']]);
});

test('débit déjà remboursé par le même marchand : l\'annulation de la banque ne prend pas sa place', () => {
  const d = D('02-01', -500, 'CARTE ZORBLAX'), c = D('02-05', 500, 'REMBT CARTE ZORBLAX'), autre = L('SG', '02-03', 500, 'annulation');
  const v = jugerLignes([d, c, autre], [], [], {}, REGLAGE_REMBOURSES, new Map([[d.id, autre]])).verdicts.find((x) => x.ligne === d.id);
  assert.equal(v.verdict, 'annule'); assert.equal(v.contrepartie, c.id); assert.equal(v.virement_rendu, undefined);
});

test('au journal, règle à compte fixe : facture de l\'année d\'avant absente, en double ou d\'un autre exercice : attente, jamais une charge prouvée', async () => {
  const regle = { ...CFGV.regles.find((/** @type {any} */ r) => r.categorie.compte === '218420'), libelle: 'zorblax' }, bien = regle.categorie.bien || 'b1', cfg = { ...CFGV, regles: [regle] };
  const l = L('CA', '01-08', -700, 'PRLV ZORBLAX', { regle: regle.id, type: 'lmnp', pcg: regle.categorie.compte, categorie: regle.categorie });
  const f = async (/** @type {string} */ date, /** @type {(p: any) => any[]} */ rendues) => {
    const p = P('a#1', date, 700, 'Zorblax', { bien }), r = await reporter({ avant: [p], lignes: [l], banqueAvant: [{ ...FIN, compte: 'CA' }] }), bv = { maj: 'l', banque_maj: 'b', ...r.verdicts };
    assert.deepEqual([r.de(l).verdict, r.de(l).reportees], ['reliee', ['a#1']]);
    const banque = [{ compte: 'CA', releve: l.id.split('|')[1], rang: Number(l.id.split('|')[2].replace('#0', '')), date: l.date, montant: l.montant, libelle: l.libelle }];
    const jeu = jeuClassement(AN, { journal: banque, cfg, sources: SOURCES, lignes: [l], verdicts: bv, banqueMaj: 'b', liensMaj: 'l' }, new Date(`${AN}-12-20T10:00:00.000Z`)).jeu[1];
    const j = journalLmnp(/** @type {any} */ ({ an: AN, banque, classement: jeu.lignes, cfgClassement: cfg, cfg: LMNP, verdicts: verdictsDuJeu(bv, 'b', 'l'), od: [], ouvertures: [{ compte: LMNP.exploitant, debit: 0, credit: 0, montant: 0, lib: 'x' }], biensQuotePart: [], biensConnus: [{ id: bien, nom: 'Bien Un', type: 'bien' }], pieces: rendues(p) }));
    const e = j.ecritures.flatMap((/** @type {any} */ x) => x.lignes).filter((/** @type {any} */ x) => !String(x.compte).startsWith('512') && x.debit === 700); assert.equal(e.length, 1); return [e[0].compte, e[0].statut, String(e[0].raison ?? ''), (e[0].causes || []).map((/** @type {any} */ c) => c.code)];
  };
  for (const [date, rendues, raison, code] of /** @type {[string, (p: any) => any[], RegExp, string][]} */ ([[`${AN - 1}-12-20`, (p) => [p], /autre exercice/, 'periode-a-prouver'], [`${AN}-01-02`, () => [], /introuvable/, 'controle-non-fait'], [`${AN}-01-02`, (p) => [p, p], /en double/, 'controle-non-fait']])) {
    const x = await f(date, rendues); assert.deepEqual(x.slice(0, 2), [LMNP.attente, 'a-prouver']); assert.match(String(x[2]), raison); assert.deepEqual(x[3], [code]);
  }
  assert.deepEqual(await f(`${AN}-01-02`, (p) => [p]), ['218420', 'reliee', '', []]);
});

test('en base : virement rendu par la banque : le débit est jugé annulé, avec sa contrepartie', async () => {
  const d = depotMemoire(), i = L('CA', '05-26', -900, INST, PIECE), a = L('CA', '05-26', 900, ANNUL);
  assert.equal((await rangerBanque({ an: AN, lignes: [i, a] }, { depot: d, porte: async () => {}, maintenant: () => 'le' })).ok, true);
  const v = d.etat.get(`base-verdicts:${AN}`).verdicts.find((/** @type {any} */ x) => x.ligne === i.id); assert.deepEqual([v.verdict, v.contrepartie, v.virement_rendu], ['annule', a.id, true]);
});

test('journal rangé : la facture de l\'année d\'avant est lue en N-1 ; reprise depuis en N-1, elle ne prouve plus rien, privée comprise', async () => {
  const cat = { type: 'lmnp', compte: '218420', bien: 'b1' }, cfgClassement = { ...MONDE.CFGC, regles: [...MONDE.CFGC.regles, { id: 'fixe', sens: 'debit', categorie: cat }] }, A = MONDE.AN, OUVERTE = { ligne: null, raison: AU_DELA }, REPRISE = { ligne: 'A|q|1#0', raison: null };
  const essai = async (/** @type {string} */ date, /** @type {any} */ lien, prive = false) => {
    const verdict = { verdict: prive ? 'perso' : 'reliee', raison: 'x', pieces: ['F1#1'], montant_ocr: false, biens: ['b1'], domaines: [prive ? 'perso' : 'lmnp'], reportees: ['F1#1'] };
    const m = await MONDE.monde({ cfgClassement, lignes: [MONDE.P(1, -700, { regle: 'fixe', date: `${A}-01-08`, verdict })], sansCalcul: true }), d = m.depot;
    await m.jeu('classement', A, { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(cfgClassement), verdicts_sha: empreinteVerdicts(m.vs), lignes: m.us.map((/** @type {any} */ u) => ({ ...u, type: 'lmnp', pcg: '218420', statut: prive ? 'perso' : 'classee', bien: 'b1' })) }, '2026-01-03');
    d.etat.set(`base-pieces-index:lmnp:${A - 1}`, { ids: ['F1'], nb: { F1: 1 } }); d.etat.set(`base-liens:${A - 1}`, { maj: 'a', liens: [{ piece: 'F1#1', ...lien }] });
    d.etat.set(`base-pieces:lmnp:${A - 1}:F1`, { fichier: 'F1', nom: 'f', pieces: [{ rang: 1, type: 'facture', vendeur: 'Zorblax', date, montant: 700, montant_verifie: true, bien: 'b1' }] });
    assert.equal((await m.calculer()).ok, true); const e = d.etat.get(CLES(A)[0]).journal.ecritures.filter((/** @type {any} */ x) => /^A\|/.test(String(x.source))); assert.equal(e.length, 1);
    const y = e[0].lignes.find((/** @type {any} */ x) => !String(x.compte).startsWith('512')); return [y.compte, y.statut, String(y.raison ?? '')];
  };
  assert.equal((await essai(`${A}-01-02`, OUVERTE))[0], '218420');
  const avant = await essai(`${A - 1}-12-20`, OUVERTE); assert.equal(avant[1], 'a-prouver'); assert.match(avant[2], /autre exercice/);
  for (const prive of [false, true]) { const x = await essai(`${A}-01-02`, REPRISE, prive); assert.equal(x[1], 'a-prouver'); assert.match(x[2], /introuvable/); }
  assert.deepEqual((await essai(`${A}-01-02`, OUVERTE, true)).slice(1), ['reliee', '']);
});
