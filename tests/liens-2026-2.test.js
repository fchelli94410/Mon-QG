// Lot liens-2026-2 (étape 43, 29/12/2026) : un essai au moins par cas de docs/lancements/LOT-liens-2026-2.json. Noms, dates, montants et
// références inventés ; délai et vendeur payé à l'expédition : ceux de config/classement.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { AU_DELA, delaiDuVendeur, joindre, paiementsGroupes } from '../compta/preuves/joindre.js';
import { BANQUE_ABSENTE, relevesCouvrent, relierReportees, REPETE } from '../compta/preuves/pieces-reportees.js';
import { facturesEtat } from '../compta/preuves/factures-etat.js';
import { jugerLignes } from '../compta/preuves/verdicts.js';
import { relierGerants } from '../compta/preuves/gerants.js';
import { avecCodes } from '../compta/preuves/raisons.js';
import { verdictsEtReportees } from '../api/_compta_reportees.js';
import { depotMemoire } from '../api/_pieces.js';
import { CLE_FACTURES, facturesDuPassage } from '../api/_compta_factures_etat.js';

const req = createRequire(import.meta.url), CFG = req('../config/classement.json'), O = { groupes: CFG.paiementsGroupes, alias: CFG.libellesVendeurs, retenues: CFG.retenuesVersements };
const AN = 2031, TARD = /^paiement trouvé trop tard : plus de \d+ jours/;
const P = (cle, date, montant, vendeur = 'Zorblax (via Amazon)', o = {}) => ({ cle, domaine: 'lmnp', type: 'facture', vendeur, date, montant, montant_verifie: true, empreinte_fichier: `e-${cle}`, ...o });
const L = (id, date, montant, libelle = 'CARTE X1 AMAZON PAYMENTS', o = {}) => ({ id, compte: id.split('|')[0], date, montant, libelle, type: 'piece', regle: 'r', ...o });
const J = (pieces, lignes, o = O) => joindre(pieces, lignes, o), voit = (r) => r.map((x) => [x.piece, x.ligne, x.refusee ?? null]);

test('débit quarante jours après la facture d\'un vendeur payé à l\'expédition : refusé, à prouver, raison et code dits', () => {
  const p = P('a#1', `${AN}-03-05`, 700), l = L('SG|r|1#0', `${AN}-04-14`, -700), r = J([p], [l]);
  assert.deepEqual(voit(r), [['a#1', null, l.id]]); assert.match(r[0].raison, TARD); assert.equal(avecCodes(r)[0].raison_code, 'paiement-trop-tardif');
  const v = jugerLignes([l], r, [p]).verdicts[0]; assert.equal(v.verdict, 'a-prouver'); assert.match(v.raison, /^pièce Zorblax.*non reliée : paiement trouvé trop tard/); assert.deepEqual(v.pieces, ['a#1']);
});

test('délai de dix jours : dixième jour relié, onzième refusé ; date d\'achat de la carte avant la date de la ligne ; montant lu par OCR compris', () => {
  const p = P('a#1', `${AN}-03-05`, 700), ocr = { ...p, montant_verifie: false, montant_ocr: true };
  for (const q of [p, ocr]) {
    assert.equal(J([q], [L('SG|r|1#0', `${AN}-03-15`, -700)])[0].ligne, 'SG|r|1#0');
    assert.equal(J([q], [L('SG|r|1#0', `${AN}-03-16`, -700)])[0].ligne, null);
    assert.equal(J([q], [L('SG|r|1#0', `${AN}-03-18`, -700, undefined, { date_achat: `${AN}-03-15` })])[0].ligne, 'SG|r|1#0');
  }
});

test('paiement groupé : relié deux jours après la dernière facture ; refusé en entier au-delà du délai, la ligne nomme toutes ses pièces', () => {
  const ps = [P('d#1', `${AN}-03-01`, 500, undefined, { ref_paiement: 'REF-DUO' }), P('d#2', `${AN}-03-08`, 400, undefined, { ref_paiement: 'REF-DUO' })];
  assert.deepEqual(J(ps, [L('SG|r|1#0', `${AN}-03-18`, -900)]).map((x) => x.ligne), ['SG|r|1#0', 'SG|r|1#0'], 'délai compté depuis la dernière');
  const l = L('SG|r|1#0', `${AN}-03-19`, -900), r = J(ps, [l]); assert.deepEqual(voit(r), [['d#1', null, l.id], ['d#2', null, l.id]]);
  const v = jugerLignes([l], r, ps).verdicts[0]; assert.deepEqual([v.verdict, v.pieces], ['a-prouver', ['d#1', 'd#2']]); assert.match(v.raison, TARD_DEDANS);
});
const TARD_DEDANS = /non reliée : paiement trouvé trop tard.* ; pièce .*trop tard/;

test('paiement groupé avec avoir : refusé trop tard, les trois pièces tombent ; à temps, reliées quelle que soit la date de l\'avoir', () => {
  const G = (cle, jour, m, o = {}) => P(cle, `${AN}-${jour}`, m, undefined, { ref_paiement: 'REF-TRIO', ...o }), groupe = (av) => [G('d#1', '03-01', 500), G('d#2', '03-08', 400), G('v#1', av, -100, { type: 'avoir' })];
  for (const av of ['02-28', '03-05', '04-10']) {
    const ps = groupe(av), l = L('SG|r|1#0', `${AN}-04-19`, -800), r = J(ps, [l]); assert.ok(J(ps, [l], { ...O, groupes: O.groupes.map((x) => ({ ...x, delai_paiement_jours: null })) }).every((x) => x.ligne === l.id), 'témoin sans délai');
    assert.deepEqual(voit(r), ps.map((p) => [p.cle, null, l.id])); const v = jugerLignes([l], r, ps).verdicts[0]; assert.deepEqual([v.verdict, [...v.pieces].sort()], ['a-prouver', ['d#1', 'd#2', 'v#1']]);
    const b = L('SG|r|2#0', `${AN}-03-10`, -800); assert.ok(J(ps, [b]).every((x) => x.ligne === b.id), `avoir du ${av}`);
  }
});

test('vendeur écrit comme à la banque : même délai que sous son nom ; un autre vendeur jamais', () => {
  const pg = paiementsGroupes(O.groupes); assert.deepEqual(['AMZN Mktp', 'Zorblax (via Amazon)', 'Kronox', 'Zamzn'].map((v) => delaiDuVendeur(pg, v)), [10, 10, null, null]);
  const l = L('SG|r|1#0', `${AN}-04-19`, -700, 'CARTE X1 AMZN MKTP'); assert.deepEqual(voit(J([P('a#1', `${AN}-03-05`, 700, 'AMZN Mktp')], [l])), [['a#1', null, l.id]]);
});

test('vendeur sans délai écrit, avoir, prélèvement imprimé : reliés comme avant', () => {
  const l = L('SG|r|1#0', `${AN}-04-14`, -700, 'PRLV KRONOX');
  assert.equal(J([P('a#1', `${AN}-03-05`, 700, 'Kronox')], [l])[0].ligne, l.id);
  const c = L('SG|r|2#0', `${AN}-04-14`, 700), a = P('v#1', `${AN}-03-05`, -700, undefined, { type: 'avoir' }); assert.equal(J([a], [c])[0].ligne, c.id);
  const d = L('SG|r|3#0', `${AN}-04-14`, -700), pre = P('p#1', `${AN}-03-05`, 700, undefined, { preleve_le: `${AN}-04-14` }); assert.deepEqual([J([pre], [d])[0].ligne, J([pre], [d])[0].regle], [d.id, 'prelevement']);
});

test('deux pièces au même montant, une paire au-delà du délai : aucune reliée, aucune ligne reprise par une autre pièce', () => {
  const ps = [P('a#1', `${AN}-03-01`, 700), P('a#2', `${AN}-03-20`, 700)], ls = [L('SG|r|1#0', `${AN}-03-02`, -700), L('SG|r|2#0', `${AN}-04-20`, -700)], r = J(ps, ls);
  assert.deepEqual(voit(r), [['a#1', null, ls[0].id], ['a#2', null, ls[1].id]]);
  const grp = [P('g#1', `${AN}-03-01`, 700, undefined, { ref_paiement: 'REF-UN' }), P('g#2', `${AN}-03-01`, 100, undefined, { ref_paiement: 'REF-UN' }), P('u#1', `${AN}-04-10`, 800)];
  const q = J(grp, [L('SG|r|3#0', `${AN}-04-12`, -800)]); assert.ok(q.every((x) => x.ligne === null), 'ligne d\'un groupe refusé jamais rendue à une autre pièce');
});

test('règle « mensuel » visée, règle « contrat » jamais', () => {
  const ps = [P('m#1', `${AN}-03-01`, 700)], ls = [L('SG|r|1#0', `${AN}-03-25`, -700), L('SG|r|2#0', `${AN}-04-25`, -700)];
  const tel = J(ps, ls, { ...O, groupes: [] }); assert.deepEqual([tel[0].ligne, tel[0].regle], [ls[0].id, 'mensuel'], 'témoin sans délai');
  assert.deepEqual(voit(J(ps, ls)), [['m#1', null, ls[0].id]]);
  const c = P('c#1', `${AN}-01-05`, 1400, undefined, { ref_contrat: 'CTR12345', periode_du: `${AN}-01-01`, periode_au: `${AN}-12-31`, mensualites: [700] });
  const r = J([c], [L('SG|r|3#0', `${AN}-04-14`, -700, 'PRLV AMAZON CTR12345')]); assert.deepEqual([r[0].regle, r[0].ligne], ['contrat', 'SG|r|3#0']);
});

test('délai absent ou illisible dans la config : aucun refus, comme avant', () => {
  const p = [P('a#1', `${AN}-03-05`, 700)], l = [L('SG|r|1#0', `${AN}-04-14`, -700)];
  for (const d of [undefined, null, 0, -3, 2.5, '10']) { const groupes = CFG.paiementsGroupes.map((x) => ({ ...x, delai_paiement_jours: d })); assert.equal(paiementsGroupes(groupes)[0].delai, null); assert.equal(J(p, l, { ...O, groupes })[0].ligne, l[0].id); }
});

test('pièce au lien refusé : jamais reliée ensuite au compte rendu d\'un gérant', () => {
  const p = P('a#1', `${AN}-03-05`, 700, 'Zorblax (via Amazon)', { bien: 'biena' }), gerants = [{ source: 'g', complet: true, lignes: [{ controlee: true, classe: 'depense', sens: 'debit', montant: 700, fait: 'f1', date: `${AN}-03-06`, bien: 'biena', libelle: 'ZORBLAX' }] }];
  const lien = { piece: 'a#1', ligne: null, regle: null, raison: 'x' };
  assert.ok(relierGerants({ pieces: [p], liens: [lien], gerants })[0].gerant, 'témoin : relié sans refus');
  assert.equal(relierGerants({ pieces: [p], liens: [{ ...lien, refusee: 'SG|r|1#0' }], gerants })[0].gerant, undefined);
});

// ---------- factures de l'année d'avant : relevés lus en entier ----------
const AV = AN - 1, FIN = `${AV}-12-31`;
const R = (sha, du, au, ancien, nouveau, operations = 1) => ({ doc: `doc:${sha}:v1`, du, au, ancien, nouveau, operations });
const JEU = (releves, banque = 'BRED') => ({ comptes: [{ banque, releves }] });
/** relevé de décembre à cheval : une ligne en décembre, aucune les 30 et 31 */
const DEC = L('BRED|dec|1#0', `${AV}-12-09`, -50, 'PRLV AUTRE'), RDEC = R('dec', `${AV}-12-05`, `${AN}-01-02`, 1000, 950);
const EDF = (cle, date, montant = 700) => P(cle, date, montant, 'Kronox'), PAYE = (jour, m = -700) => L('BRED|jan|1#0', `${AN}-${jour}`, m, 'PRLV KRONOX');
const reporter = async ({ avant, lignes, pieces = [], banqueAvant = [DEC], jeu = JEU([RDEC]), lireReleves = async () => jeu }) => {
  const liens = J(pieces, lignes);
  const r = await relierReportees({ an: AN, pieces, lignes, liens, options: O, juger: (l, p) => jugerLignes(lignes, l, p), lireReleves, lirePieces: async () => avant,
    lire: async (c) => (c.startsWith('base-liens') ? { liens: avant.map((p) => ({ piece: p.cle, ligne: null, raison: AU_DELA })) } : { lignes: banqueAvant }) });
  return { ...r, de: (l) => r.verdicts.verdicts.find((v) => v.ligne === l.id) };
};

test('facture du 23 décembre payée en janvier, relevé lu en entier sans ligne les 30 et 31 : reliée', async () => {
  const l = PAYE('01-08'), r = await reporter({ avant: [EDF('a#1', `${AV}-12-23`)], lignes: [l] });
  assert.deepEqual([r.de(l).verdict, r.de(l).pieces, r.reportees.length], ['reliee', ['a#1'], 1]);
});

test('ligne du relevé non lue, jour manquant, soldes non enchaînés, relevé illisible : non reliée, même avec une ligne le 31', async () => {
  const l = PAYE('01-08'), avant = [EDF('a#1', `${AV}-12-23`)], ligne31 = L('BRED|fin|1#0', FIN, -5, 'PRLV AUTRE');
  const jeux = [JEU([{ ...RDEC, nouveau: 900 }]), JEU([R('dec', `${AV}-12-14`, `${AN}-01-02`, 1000, 950)]), JEU([R('dec', `${AV}-12-05`, `${AV}-12-20`, 1000, 950), R('fin', `${AV}-12-22`, `${AN}-01-02`, 950, 945)]),
    JEU([R('dec', `${AV}-12-05`, `${AV}-12-20`, 1000, 950), R('fin', `${AV}-12-21`, `${AN}-01-02`, 960, 955)]), JEU([{ ...RDEC, doc: 'x' }]), JEU([{ ...RDEC, ancien: null }]), JEU([{ ...RDEC, au: 'x' }]), JEU([{ ...RDEC, operations: 2 }]), JEU([{ ...RDEC, operations: undefined }]), JEU([R('vide', `${AV}-12-05`, `${AN}-01-02`, 950, 950, 3)]), JEU([{ ...RDEC, du: `${AV}-11-31` }])];
  for (const jeu of jeux) { const q = await reporter({ avant, lignes: [l], jeu, banqueAvant: [DEC, ligne31] }); assert.equal(q.de(l).verdict, 'a-prouver', JSON.stringify(jeu)); assert.ok(q.de(l).raison.includes(BANQUE_ABSENTE)); }
  const ok = JEU([R('dec', `${AV}-12-05`, `${AV}-12-20`, 1000, 950), R('fin', `${AV}-12-21`, `${AN}-01-02`, 950, 945)]);
  assert.equal((await reporter({ avant, lignes: [l], jeu: ok, banqueAvant: [DEC, ligne31] })).de(l).verdict, 'reliee');
});

test('deux lignes du relevé non lues qui s\'annulent : somme juste, nombre d\'opérations différent, non reliée', async () => {
  const l = PAYE('01-08'), r = await reporter({ avant: [EDF('a#1', `${AV}-12-23`)], lignes: [l], jeu: JEU([{ ...RDEC, operations: 3 }]) });
  assert.equal(r.de(l).verdict, 'a-prouver'); assert.ok(r.de(l).raison.includes(BANQUE_ABSENTE));
});

test('relevé à cheval : lignes des deux années comptées une seule fois', () => {
  const jan = L('BRED|dec|2#0', `${AN}-01-02`, -30, 'PRLV AUTRE'), jeu = JEU([{ ...RDEC, nouveau: 920, operations: 2 }]);
  assert.equal(relevesCouvrent(jeu, 'BRED', `${AV}-12-13`, FIN, [DEC, jan, { ...jan }]), true);
  assert.equal(relevesCouvrent(jeu, 'BRED', `${AV}-12-13`, FIN, [DEC]), false);
  const partagee = JEU([{ ...RDEC, nouveau: 920, operations: 1 }]); assert.equal(relevesCouvrent(partagee, 'BRED', `${AV}-12-13`, FIN, [DEC, { ...DEC, id: 'BRED|dec|1#1', montant: -30 }]), true, 'opération partagée entre deux parts');
  assert.equal(relevesCouvrent(jeu, 'SG', `${AV}-12-13`, FIN, [DEC, jan]), null); assert.equal(relevesCouvrent(null, 'BRED', `${AV}-12-13`, FIN, [DEC]), null);
  assert.equal(relevesCouvrent({ comptes: [...jeu.comptes, ...jeu.comptes] }, 'BRED', `${AV}-12-13`, FIN, [DEC, jan]), false);
});

test('facture de janvier rangée dans l\'année d\'avant : reliée sans relevé de décembre ; montant payé une autre fois, ou banque d\'avant absente : non reliée', async () => {
  const l = PAYE('02-09'), avant = [EDF('a#1', `${AN}-01-23`)], sans = JEU([{ ...RDEC, nouveau: 0 }]);
  assert.equal((await reporter({ avant, lignes: [l], jeu: sans })).de(l).verdict, 'reliee');
  const deja = await reporter({ avant, lignes: [l], jeu: sans, banqueAvant: [DEC, L('BRED|x|1#0', `${AV}-10-09`, -700, 'PRLV KRONOX')] }); assert.ok(deja.de(l).raison.includes(REPETE));
  for (const b of [[], [{ ...DEC, compte: 'CA' }]]) assert.ok((await reporter({ avant, lignes: [l], jeu: sans, banqueAvant: b })).de(l).raison.includes(BANQUE_ABSENTE));
  const borne = await reporter({ avant: [EDF('a#1', `${AN}-01-10`)], lignes: [l], jeu: sans }); assert.equal(borne.de(l).verdict, 'a-prouver', 'fenêtre ouverte le 31 décembre : relevé demandé');
});

test('débit refusé pour délai dépassé : jamais donné à une facture de l\'année d\'avant du même montant', async () => {
  const l = L('SG|r|1#0', `${AN}-02-20`, -900), ps = [P('d#1', `${AN}-01-05`, 500, undefined, { ref_paiement: 'REF-DUO' }), P('d#2', `${AN}-01-05`, 400, undefined, { ref_paiement: 'REF-DUO' })];
  const r = await reporter({ avant: [P('a#1', `${AN}-02-19`, 900)], pieces: ps, lignes: [l], banqueAvant: [L('SG|q|1#0', FIN, -5)], jeu: null });
  assert.equal(r.de(l).verdict, 'a-prouver'); assert.deepEqual(r.de(l).pieces, ['d#1', 'd#2']); assert.deepEqual(r.reportees, []);
});

test('réserve de la ligne refusée : même sans verdict de l\'année, une facture d\'avant ne la prend pas', async () => {
  const l = L('SG|r|1#0', `${AN}-02-20`, -900), a = P('a#1', `${AN}-02-19`, 900), verdict = { version: 'x', verdicts: [{ ligne: l.id, verdict: 'a-prouver', raison: 'aucune pièce rangée au montant', pieces: [] }], compte: {} };
  const passe = (refus) => relierReportees({ an: AN, pieces: [], lignes: [l], liens: refus, options: O, juger: () => verdict, lirePieces: async () => [a], lire: async (c) => (c.startsWith('base-liens') ? { liens: [{ piece: 'a#1', ligne: null, raison: AU_DELA }] } : { lignes: [L('SG|q|1#0', FIN, -5)] }) });
  assert.equal((await passe([])).reportees.length, 1, 'témoin : ligne libre');
  assert.equal((await passe([{ piece: 'd#1', ligne: null, raison: 'x', refusee: l.id }])).reportees.length, 0);
});

test('état des factures : ligne refusée jamais « seul débit » d\'une autre facture ; débit au-delà du délai jamais « payée »', () => {
  const fond = []; for (let d = Date.UTC(AV, 0, 5); d < Date.UTC(AN + 1, 5, 30); d += 20 * 864e5) fond.push(L(`SG|f|${d}#0`, new Date(d).toISOString().slice(0, 10), -77, 'CB FOND'));
  const etat = (facture, debit, autres, groupes = O.groupes) => { const toutes = [...fond, debit], par = Object.fromEntries([AV - 1, AV, AN].map((a) => [a, toutes.filter((x) => x.date.startsWith(String(a)))]));
    const r = facturesEtat({ an: AV, pieces: [facture, ...autres.map((x) => x.piece)], groupes, banques: par, bases: [{ liens: [{ piece: facture.cle, ligne: null, regle: null, raison: 'r', raison_code: 'fenetre-au-dela-des-lignes' }] }, { liens: autres.map((x) => ({ piece: x.piece.cle, ligne: null, regle: null, raison: 'r', raison_code: 'paiement-trop-tardif', refusee: debit.id })) }] });
    return r.lignes.find((x) => x.cle === facture.cle); };
  const F = (date) => P('a#1', date, 900, 'Amazon'), carte = (date) => L('SG|r|1#0', date, -900, 'CARTE X1 AMAZON');
  assert.equal(etat(F(`${AV}-12-28`), carte(`${AN}-01-04`), []).etat, 'payee-ensuite', 'témoin');
  const pris = etat(F(`${AV}-12-28`), carte(`${AN}-01-04`), [{ piece: P('d#1', `${AN}-01-01`, 500, 'Amazon') }]); assert.deepEqual([pris.etat, pris.code], ['a-prouver', 'debit-au-montant']); assert.match(pris.raison, /refusé pour/); assert.doesNotMatch(pris.raison, /déjà relié/);
  assert.equal(etat(F(`${AV}-12-15`), carte(`${AN}-01-30`), []).etat, 'a-prouver'); assert.equal(etat(F(`${AV}-12-15`), carte(`${AN}-01-30`), [], []).etat, 'payee-ensuite', 'témoin sans délai');
  assert.equal(etat(F(`${AV}-12-28`), { ...carte(`${AN}-01-10`), date_achat: `${AN}-01-06` }, []).etat, 'payee-ensuite', 'date d\'achat de la carte');
});

test('lecture des relevés ratée : l\'erreur remonte ; jeu actif de l\'année d\'avant demandé par l\'appli', async () => {
  const l = PAYE('01-08'), avant = [EDF('a#1', `${AV}-12-23`)];
  await assert.rejects(reporter({ avant, lignes: [l], lireReleves: async () => { throw new Error('saturé'); } }), /saturé/);
  const lus = [], faits = { jeuActif: async (n, a) => { lus.push([n, a]); return n === 'releves' ? { valeur: JEU([RDEC]) } : null; } };
  const r = await verdictsEtReportees(AN, { pieces: [], lignes: [l], liens: [], faits, lirePieces: async () => avant, lire: async (c) => (c.startsWith('base-liens') ? { liens: [{ piece: 'a#1', ligne: null, raison: AU_DELA }] } : c.startsWith('base-banque') ? { lignes: [DEC] } : null) });
  assert.equal(r.verdicts.verdicts[0].verdict, 'reliee'); assert.ok(lus.some(([n, a]) => n === 'releves' && a === AV));
});

test('état des factures rangé par l\'appli : le délai de config/classement.json y est branché', async () => {
  const depot = depotMemoire(), a = P('a#1', `${AN}-12-15`, 900, 'Amazon'), fond = []; for (let d = Date.UTC(AV, 0, 5); d < Date.UTC(AN + 1, 5, 30); d += 20 * 864e5) fond.push(L(`SG|f|${d}#0`, new Date(d).toISOString().slice(0, 10), -77, 'CB FOND'));
  const etat = async (/** @type {string} */ date) => {
    const toutes = [...fond, L('SG|r|1#0', date, -900, 'CARTE X1 AMAZON')]; await depot.etatEcrire(`base-pieces:lmnp:${AN}:a`, { fichier: 'a', nom: 'x.pdf', pieces: [a] });
    for (const x of [AV, AN, AN + 1]) await depot.etatEcrire(`base-banque:${x}`, { maj: 'm', lignes: toutes.filter((y) => y.date.startsWith(String(x))) });
    await depot.etatEcrire(`base-liens:${AN}`, { maj: 'l', liens: [{ piece: 'a#1', ligne: null, regle: null, raison: 'r', raison_code: 'fenetre-au-dela-des-lignes' }] }); await depot.etatEcrire(`base-liens:${AN + 1}`, { maj: 'l', liens: [] });
    assert.equal((await facturesDuPassage(AN, { depot, le: date })).reponse.ok, true); return (await depot.etatLire(CLE_FACTURES(AN))).lignes[0].etat;
  };
  assert.equal(await etat(`${AN + 1}-01-02`), 'a-prouver', 'délai dépassé'); assert.equal(await etat(`${AN}-12-20`), 'payee', 'témoin à temps');
});

test('facture de l\'année d\'avant refusée au report : sa ligne reste réservée, une autre facture n\'est jamais dite payée par elle', async () => {
  const G = (cle, jour, m, o = {}) => P(cle, `${AN}-12-${jour}`, m, 'Amazon', o), d1 = G('a#1', '20', 500, { ref_paiement: 'REF-DUO' }), d2 = G('b#1', '20', 400, { ref_paiement: 'REF-DUO' }), c = G('c#1', '28', 900);
  const fond = []; for (let d = Date.UTC(AV, 0, 5); d < Date.UTC(AN + 1, 5, 30); d += 20 * 864e5) fond.push(L(`SG|f|${d}#0`, new Date(d).toISOString().slice(0, 10), -77, 'CB FOND'));
  const etats = async (/** @type {any[]} */ ps) => {
    const depot = depotMemoire(), toutes = [...fond, L('SG|r|1#0', `${AN + 1}-01-04`, -900, 'CARTE X1 AMAZON')];
    for (const p of ps) await depot.etatEcrire(`base-pieces:lmnp:${AN}:${p.cle.split('#')[0]}`, { fichier: p.cle.split('#')[0], nom: 'x.pdf', pieces: [p] });
    for (const x of [AV, AN, AN + 1]) await depot.etatEcrire(`base-banque:${x}`, { maj: 'm', lignes: toutes.filter((y) => y.date.startsWith(String(x))) });
    await depot.etatEcrire(`base-liens:${AN}`, { maj: 'l', liens: avecCodes(ps.map((p) => ({ piece: p.cle, ligne: null, regle: null, raison: AU_DELA }))) }); await depot.etatEcrire(`base-liens:${AN + 1}`, { maj: 'l', liens: [] });
    assert.equal((await facturesDuPassage(AN, { depot, le: 't' })).reponse.ok, true); return new Map((await depot.etatLire(CLE_FACTURES(AN))).lignes.map((/** @type {any} */ x) => [x.cle, x]));
  };
  assert.equal((await etats([c])).get('c#1').etat, 'payee-ensuite', 'témoin : facture seule');
  const e = await etats([d1, d2, c]); for (const k of ['a#1', 'b#1', 'c#1']) assert.equal(e.get(k).etat, 'a-prouver', k); assert.match(e.get('c#1').raison, /refusé pour/);
});
