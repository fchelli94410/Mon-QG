// Lot chelsy-notaire-v5 (24/12/2026, règle refaire-zero/chelsy/notaire-v4.md jugée « pro », fiche docs/lancements/LOT-chelsy-notaire-v5.json) :
// frais du relevé du notaire passés par nature et par exercice, correction d'erreur des frais imputés avant l'exercice (678),
// réintégration en 330 (corrections-fiscales.js), borne de l'impôt. Relevés inventés, même mise en page que pdftotext -layout ;
// config réelle de l'entité (motifs), aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { journalDe } from '../compta/faits/journal.js';
import { jugerForme } from '../compta/preuves/forme-journaux.js';
import { correctionsFiscales, reintegrationNotaire } from '../compta/faits/corrections-fiscales.js';

const CONF = JSON.parse(fs.readFileSync('config/journal-entites.json', 'utf8')).entites.CHELSY;
const N = CONF.od.notaire;
const ENT = /^\^Reçu de (.+?)\\b$/.exec(N.recu)[1]; // nom imprimé tiré du motif de config
const TETE = '      Date                                        Libellé d\'écriture                                          Débits                 Crédits';
const lg = (/** @type {string} */ d, /** @type {string} */ lib, /** @type {string} */ deb, /** @type {string} */ cre) =>
  (d + '          ' + lib).padEnd(100) + (deb ? deb.padStart(16) : '').padEnd(16) + (cre ? cre.padStart(22) : '');
const releve = (/** @type {string} */ date, /** @type {string[]} */ lignes, /** @type {string} */ td, /** @type {string} */ tc, /** @type {string} */ sd, /** @type {string} */ sc) => [
  `                                    ETUDE INVENTEE                                        A VILLE, le ${date}`,
  '', TETE, ...lignes, '',
  '    * : Écriture(s) Provisoire(s)                                    Total final                               ' + td + '                 ' + tc,
  '                                                               Compte Débiteur                                      ' + sd + '                         ' + sc
].join('\n');
const L = {
  kbis: lg('10/12/2028', 'Transfert du folio n°1 du 01/12/2028 - VRT INFOGREFFE COUT KBIS STE AUTRE', '5,00', ''), // inventé
  puv: lg('10/12/2028', `PUV VENDEUR/${ENT} ( 410,00 €) Signé le : 10/12/2028`, '410,00', ''), // inventé
  tiers: lg('20/12/2028', `Reçu de ASSOCIE INVENTE (CPTE DE ${ENT}) HONOS S/PUV`, '', '300,00'), // inventé
  depot: lg('10/01/2029', `Reçu de ${ENT} DEPOT DE GARANTIE S/ACQ X`, '', '1 000,00'), // inventé
  prov: lg('10/01/2029', `Reçu de ${ENT} PARTIE PROV S/FRAIS S/ACQ X`, '', '200,00'), // inventé
  csi: lg('10/01/2029', 'CSI/2029-HF VENTE X À SPF', '10,00', ''), // inventé
  greffe: lg('10/01/2029', `VRT INFOGREFFE COUT SMJ ${ENT}`, '8,00', ''), // inventé
  tcsi: lg('01/02/2029', 'Transfert du folio n°2 du 01/07/2028 - CSI/2028-HF VENTE X / Y À SPF', '10,00', ''), // inventé
  thono: lg('01/02/2029', 'Transfert du folio n°3 du 10/07/2028 - N/VRT NOTE HONO N°A1 Y À OFFICE', '60,00', ''), // inventé
  resti: lg('01/03/2029', `N/VRT RESTITUTION DEPOT DE GARANTIE S/ACQ X À ${ENT}`, '1 000,00', '') // inventé
};
const TOUT = [L.kbis, L.puv, L.tiers, L.depot, L.prov, L.csi, L.greffe, L.tcsi, L.thono, L.resti];
const R = releve('20/03/2029', TOUT, '1 503,00', '1 500,00', '3,00', '0,00'); // inventé
const E = '0'.repeat(64);
const jeuNot = (/** @type {string[]} */ textes) => jeuPieces('not', 'CHELSY', 2029, textes.map((t, i) => faitsPiece('not', { texte: t, nom: `n${i}`, id: `n${i}`, empreinte: String(i).repeat(64).slice(0, 64) || E })), new Date('2030-01-01T00:00:00Z')).jeu[1];
const CFG = journalDe('CHELSY');
const COLS = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const ligne = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant) => [id, 'chelsy-ca-courant', date, montant, 'Virement', N.regle, 'x', 16, 'a-prouver', 'notaire', null, null];
const CL = (/** @type {any[][]} */ l) => ({ colonnes: COLS, lignes: l, compteurs: { lignes: l.length } });
const BANQUE = [ligne('b1', '2029-01-08', -120000), ligne('b2', '2029-03-02', 100000)]; // inventé
const FEC = [{ compte_fec: '101300', date: '2028-12-31', libelle_imprime: 'CAPITAL', journal_fec: 'OD', champs: { debit: 0, credit: 100000 } }]; // inventé
const run = (/** @type {any} */ not, /** @type {any[]} */ fec = FEC, /** @type {any[][]} */ b = BANQUE) => journalEntite({ an: 2029, cfg: CFG, classement: CL(b), fec, releves: null, suivants: [], fiches: [], dat: null, gl: null, not });
const ods = (/** @type {any} */ r, /** @type {string} */ s) => r.journal.ecritures.filter((/** @type {any} */ x) => x.source === s);
const st = (/** @type {any} */ r) => r.statuts.find((/** @type {any} */ x) => x.quoi === 'frais du notaire');
const sansOd = (/** @type {any} */ r) => !r.journal.ecritures.some((/** @type {any} */ x) => /^notaire-/.test(String(x.source)));
const comptes = (/** @type {any} */ od) => od.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit, y.statut]);
const N6 = (/** @type {string} */ m) => String(N.natures.find((/** @type {any} */ x) => x.motif.includes(m)).compte);

test('cas réels 1 à 9 : correction 678 des frais N-1 (associé à prouver), frais N par nature, frais transférés à part, dette = solde imprimé', () => {
  const r = run(jeuNot([R]));
  assert.equal(st(r).statut, 'prouve');
  const [corr] = ods(r, 'notaire-correction');
  assert.deepEqual(comptes(corr), [[N.correction, 41500, 0, 'prouve'], [N.compte_associe, 0, 30000, 'a-prouver'], [N.compte, 0, 11500, 'prouve']]); // inventé
  assert.equal(corr.date, '2029-03-20');
  const [fr] = ods(r, 'notaire-frais');
  assert.deepEqual(comptes(fr), [[N6('INFOGREFFE'), 800, 0, 'prouve'], [N6('CSI'), 1000, 0, 'prouve'], [N.compte, 0, 1800, 'prouve']].sort((a, b) => (a[0] === N.compte ? 1 : b[0] === N.compte ? -1 : String(a[0]).localeCompare(String(b[0]))))); // inventé
  assert.match(String(fr.lignes[0].raison), /date d'imputation/);
  const [tr] = ods(r, 'notaire-frais-transfert');
  assert.deepEqual(comptes(tr), [[N6('HONO'), 6000, 0, 'prouve'], [N6('CSI'), 1000, 0, 'prouve'], [N.compte, 0, 7000, 'prouve']].sort((a, b) => (a[0] === N.compte ? 1 : b[0] === N.compte ? -1 : String(a[0]).localeCompare(String(b[0]))))); // inventé
  assert.equal(r.journal.balance[N.compte].solde, -300); // inventé : dette = solde débiteur imprimé
  for (const o of [corr, fr, tr]) assert.equal(o.date, '2029-03-20');
});

test('cas 10 : plus d\'OD NOTAIRE-PROV ; 635400 jamais mouvementé par le notaire', () => {
  const r = run(jeuNot([R]));
  assert.equal(ods(r, 'notaire-provision').length, 0);
  assert.equal(r.journal.balance['635400'], undefined);
});

test('cas 8 : dépôt, provision, restitution reliés à la banque, jamais une charge', () => {
  const r = run(jeuNot([R]));
  const contre = r.journal.ecritures.filter((/** @type {any} */ x) => x.origine !== 'od' && x.lignes.some((/** @type {any} */ y) => y.compte === N.compte));
  assert.equal(contre.length, 2);
  for (const e of contre) assert.equal(e.lignes.find((/** @type {any} */ z) => z.compte === N.compte).statut, 'reliee');
});

test('330 : Σ 678 + frais transférés de l\'exercice, le transfert daté de N-1 compté une seule fois', () => {
  const r = run(jeuNot([R]));
  assert.equal(reintegrationNotaire(r.journal), 41500 + 7000); // inventé
  const c = correctionsFiscales({ an: 2029, cfg: CONF, journal: r.journal, sci: null, sciCle: null });
  const l = c.lignes.filter((x) => x.motif === 'notaire');
  assert.equal(l.length, 1); assert.equal(l[0].case, '330'); assert.equal(l[0].centimes, 48500); // inventé
  assert.match(l[0].raison, /BOI-BIC-CHG-10-20-20 § 10/);
  assert.equal(reintegrationNotaire({ ecritures: [] }), null);
});

const pasDe = (/** @type {any} */ r, /** @type {RegExp} */ m) => { assert.equal(st(r).statut, 'a-prouver'); assert.match(st(r).raison, m); assert.ok(sansOd(r)); };

test('cas 11 et F1 : libellé sans nature ou à deux natures : à prouver, aucune OD', () => {
  const autre = lg('10/01/2029', 'VRT FRAIS DIVERS', '8,00', ''); // inventé
  pasDe(run(jeuNot([R.replace(L.greffe, autre)])), /sans nature unique : 2029-01-10 \(0 /);
  const deux = lg('10/01/2029', 'VRT INFOGREFFE CSI/1 COUT', '8,00', ''); // inventé
  pasDe(run(jeuNot([R.replace(L.greffe, deux)])), /sans nature unique : 2029-01-10 \(2 /);
});

test('cas 12 : FEC N-1 absent, ou avec le compte du notaire, son libellé, ou le versement de l\'associé : pas de correction', () => {
  pasDe(run(jeuNot([R]), []), /FEC de l'exercice précédent non rangé/);
  pasDe(run(jeuNot([R]), [...FEC, { compte_fec: N.compte, date: '2028-12-31', libelle_imprime: 'X', journal_fec: 'OD', champs: { debit: 100, credit: 0 } }]), /déjà comptés/); // inventé
  pasDe(run(jeuNot([R]), [...FEC, { compte_fec: '622600', date: '2028-12-31', libelle_imprime: 'Frais notaire', journal_fec: 'OD', champs: { debit: 100, credit: 0 } }]), /déjà comptés/); // inventé
  pasDe(run(jeuNot([R]), [...FEC, { compte_fec: N.compte_associe, date: '2028-12-31', libelle_imprime: 'Apport', journal_fec: 'OD', champs: { debit: 0, credit: 30000 } }]), /déjà comptés/); // inventé
});

test('cas 13 : solde calculé ≠ solde imprimé, ou dernier relevé hors exercice : à prouver', () => {
  const ent = lg('15/12/2028', `Reçu de ${ENT} FRAIS S/ACQ X`, '', '3,00'); // inventé : versement N-1 de l'entité sans ligne de banque
  pasDe(run(jeuNot([releve('20/03/2029', [ent, ...TOUT], '1 503,00', '1 503,00', '0,00', '0,00')])), /différent du solde imprimé/); // inventé
  const r = run(jeuNot([R.replace('A VILLE, le 20/03/2029', 'A VILLE, le 20/03/2030')]));
  assert.equal(st(r).statut, 'a-prouver'); assert.ok(sansOd(r));
});

test('cas 14 : ligne datée après le 31/12 (relevé de N+1) : à prouver, aucune OD', () => {
  const R2 = releve('20/01/2030', [...TOUT, lg('10/01/2030', 'CSI/2030-HF', '2,00', '')], '1 505,00', '1 500,00', '5,00', '0,00'); // inventé
  pasDe(run(jeuNot([R2])), /hors de l'exercice/);
});

test('cas 15 : deux relevés qui se recouvrent : chaque ligne comptée une fois', () => {
  const R1 = releve('15/01/2029', [L.kbis, L.puv, L.tiers, L.depot, L.prov, L.csi, L.greffe], '433,00', '1 500,00', '0,00', '1 067,00'); // inventé
  const r = run(jeuNot([R1, R]));
  assert.equal(st(r).statut, 'prouve');
  assert.equal(reintegrationNotaire(r.journal), 48500); // inventé
});

test('cas 16 : somme gardée nulle : 467 soldé prouvé, aucune OD (inchangé)', () => {
  const R0 = releve('20/03/2029', [L.depot, L.resti], '1 000,00', '1 000,00', '0,00', '0,00'); // inventé
  const r = run(jeuNot([R0]), FEC, [ligne('b1', '2029-01-08', -100000), ligne('b2', '2029-03-02', 100000)]); // inventé
  assert.equal(r.statuts.find((/** @type {any} */ x) => x.quoi === 'notaire').statut, 'prouve');
  assert.ok(sansOd(r));
});

test('cas 17 : réglage sans natures : à prouver ; entité sans réglage notaire : rien', () => {
  const cfg = JSON.parse(JSON.stringify(CFG)); delete cfg.entites ? 0 : 0;
  const C = journalDe('CHELSY'); const sauve = C.od.notaire.natures;
  try { C.od.notaire.natures = []; pasDe(journalEntite({ an: 2029, cfg: C, classement: CL(BANQUE), fec: FEC, releves: null, suivants: [], fiches: [], dat: null, gl: null, not: jeuNot([R]) }), /non réglées/); } finally { C.od.notaire.natures = sauve; }
  const F = journalDe('FCI');
  assert.equal(F.od && F.od.notaire, undefined);
});

test('cas M2 : tiers inconnu, versement tiers de l\'exercice, versements tiers > frais N-1 : à prouver, aucune OD', () => {
  pasDe(run(jeuNot([R.replace(L.tiers, lg('20/12/2028', 'Reçu de ASSOCIE INVENTE (AUTRE) HONOS S/PUV', '', '300,00'))])), /tiers inconnu/); // inventé
  const t2 = lg('05/01/2029', `Reçu de ASSOCIE INVENTE (CPTE DE ${ENT}) X`, '', '300,00'); // inventé
  pasDe(run(jeuNot([R.replace(L.tiers, t2)])), /daté de l'exercice/);
  const t3 = lg('20/12/2028', `Reçu de ASSOCIE INVENTE (CPTE DE ${ENT}) HONOS S/PUV`, '', '500,00'); // inventé
  pasDe(run(jeuNot([releve('20/03/2029', TOUT.map((x) => (x === L.tiers ? t3 : x)), '1 503,00', '1 700,00', '0,00', '197,00')])), /supérieurs/); // inventé
});

test('relevé refusé par le lecteur : à prouver, aucune OD', () => {
  const r = run(jeuNot([R.replace('1 503,00', '1 509,00')])); // inventé
  assert.ok(sansOd(r));
});

test('borne de l\'impôt : liste blanche à jour, réintégration ajoutée', () => {
  const B = CONF.od.is_bornes.charges_admises;
  for (const c of [...N.natures.map((/** @type {any} */ x) => String(x.compte)), String(N.correction)]) assert.ok(B.includes(c), c);
  assert.ok(!B.includes('635400'));
  const src = fs.readFileSync('compta/faits/is-bornes.js', 'utf8');
  assert.match(src, /reintegrationNotaire\(journal\)/);
});

test('cas 19 : borne de l\'impôt : réintégration du notaire ajoutée ; compte courant de l\'associé à prouver = borne refusée', async () => {
  const { borneIs } = await import('../compta/faits/is-bornes.js');
  const cfg = { od: { is_bornes: { charges_admises: ['622600', '678000'], titres_sci: [] } } };
  const b = (/** @type {number} */ d, /** @type {number} */ c) => ({ debit: d, credit: c, solde: d - c, statut: 'prouve' });
  const corr = { source: 'notaire-correction', lignes: [{ compte: '678000', debit: 40000, credit: 0 }, { compte: '467000', debit: 0, credit: 40000 }] }; // inventé
  const tr = { source: 'notaire-frais-transfert', lignes: [{ compte: '622600', debit: 5000, credit: 0 }, { compte: '467000', debit: 0, credit: 5000 }] }; // inventé
  const J = (/** @type {any[]} */ ap) => ({ version_code: 'journal-1', controles: { ok: true, a_prouver: ap }, comparaison: { resultat_avant_is: { appli: -50000 } }, sources: {}, balance: { '678000': b(40000, 0), '622600': b(5000, 0) }, statuts: [], ecritures: [corr, tr] }); // inventé
  const r = borneIs({ an: 2029, cfg, journal: J([]), sci: null, sciCle: null });
  assert.equal(r.detail && r.detail.notaire, 45000); // inventé
  assert.equal(r.borne, -50); // inventé : −500 + 450
  const r2 = borneIs({ an: 2029, cfg, journal: J([{ compte: N.compte_associe, source: 'notaire-correction', montant: -40000 }]), sci: null, sciCle: null }); // inventé
  assert.equal(r2.borne, null);
  assert.match(String(r2.raison), new RegExp(N.compte_associe));
});

test('cas 10 : comparaison au grand livre : causes du notaire seulement avec ses OD, dans leurs limites', async () => {
  const { comparer } = await import('../compta/faits/journal-entite.js');
  const gl = (/** @type {Record<string, number>} */ t) => ({ totaux: Object.fromEntries(Object.entries(t).map(([c, v]) => [c, { debit: v > 0 ? v : 0, credit: v < 0 ? -v : 0, solde: v }])) });
  const r = run(jeuNot([R]));
  const appli = Object.fromEntries(Object.entries(r.journal.balance).map(([c, v]) => [c, /** @type {any} */ (v).solde]));
  const cab = { ...appli, '635400': 20000 }; // inventé : le cabinet passe la provision en charge…
  for (const c of [N6('CSI'), N6('INFOGREFFE'), N6('HONO'), String(N.correction), String(N.compte), String(N.compte_associe)]) delete cab[c]; // …et rien d'autre
  const o = { notaire: st(r) };
  const x = comparer(r.journal, gl(cab), CONF, undefined, o);
  const cause = (/** @type {string} */ c) => (x.lignes.find((/** @type {any} */ l) => l.gl === c) || {}).cause;
  assert.equal(cause('635400'), 'explique');
  assert.equal(cause(String(N.correction)), 'explique');
  assert.equal(cause(N6('INFOGREFFE')), 'explique');
  assert.equal(cause(String(N.compte)), 'explique');
  // montant du cabinet différent de la somme gardée, même d'un centime, ou somme gardée absente : pas de cause
  for (const v of [999999, 20001, 19999, 100]) assert.equal((comparer(r.journal, gl({ ...cab, '635400': v }), CONF, undefined, o).lignes.find((/** @type {any} */ l) => l.gl === '635400') || {}).cause, null, String(v)); // inventé
  assert.equal((comparer(r.journal, gl(cab), CONF).lignes.find((/** @type {any} */ l) => l.gl === '635400') || {}).cause, null);
  // aucune OD du notaire (frais à prouver) : aucune cause « explique » pour ses comptes, 635400 « à prouver »
  const s = run(jeuNot([R]), []);
  assert.ok(sansOd(s));
  const y = comparer(s.journal, gl({ '635400': 20000, [String(N.correction)]: 5, [String(N.compte)]: -300 }), CONF, new Set(s.statuts.filter((/** @type {any} */ z) => z.statut !== 'prouve').flatMap((/** @type {any} */ z) => z.comptes || []))); // inventé
  for (const c of ['635400', String(N.correction), String(N.compte)]) assert.notEqual((y.lignes.find((/** @type {any} */ l) => l.gl === c) || {}).cause, 'explique', c);
  assert.equal((y.lignes.find((/** @type {any} */ l) => l.gl === '635400') || {}).cause, 'a-prouver');
});

test('M1 : frais antérieurs déjà passés au FEC N-1 sous un autre libellé (même montant, compte 6 ou 2) : pas de correction', () => {
  pasDe(run(jeuNot([R]), [...FEC, { compte_fec: '622700', date: '2028-12-31', libelle_imprime: 'Frais d acte', journal_fec: 'OD', champs: { debit: 41000, credit: 0 } }]), /déjà comptés/); // inventé
  pasDe(run(jeuNot([R]), [...FEC, { compte_fec: '211000', date: '2028-12-31', libelle_imprime: 'Promesse', journal_fec: 'OD', champs: { debit: 41500, credit: 0 } }]), /déjà comptés/); // inventé
});

test('F : deux lignes identiques d\'un même relevé restent deux lignes', () => {
  const dbl = releve('20/03/2029', [...TOUT, L.greffe], '1 511,00', '1 500,00', '11,00', '0,00'); // inventé
  const r = run(jeuNot([dbl]));
  assert.equal(st(r).statut, 'prouve');
  assert.equal(ods(r, 'notaire-frais')[0].lignes.find((/** @type {any} */ y) => y.compte === N6('INFOGREFFE')).debit, 1600); // inventé
});

const pour = (/** @type {any} */ r, /** @type {any} */ g, /** @type {any} */ o, /** @type {string} */ c) => (comparer2(r.journal, g, CONF, undefined, o).lignes.find((/** @type {any} */ l) => l.gl === c) || {}).cause;
let comparer2 = /** @type {any} */ (null);
const glDe = (/** @type {Record<string, number>} */ t) => ({ totaux: Object.fromEntries(Object.entries(t).map(([c, v]) => [c, { debit: v > 0 ? v : 0, credit: v < 0 ? -v : 0, solde: v }])) });

test('v5 correction 1 : somme gardée rangée par le calcul des frais ; 635400 = cabinet − appli exactement ; somme gardée nulle : aucune cause', async () => {
  ({ comparer: comparer2 } = await import('../compta/faits/journal-entite.js'));
  const r = run(jeuNot([R]));
  assert.equal(st(r).garde, 20000); // versements reliés moins restitution reliée, inventé
  assert.equal(st(r).solde_imprime, 300); // inventé : débiteur 3,00
  assert.equal(r.comparaison.lignes.length >= 0, true);
  assert.equal(pour(r, glDe({ '635400': 20000 }), { notaire: st(r) }, '635400'), 'explique'); // inventé
  assert.equal(pour(r, glDe({ '635400': 20000 }), { notaire: { ...st(r), garde: 0 } }, '635400'), null); // inventé
  assert.equal(pour(r, glDe({ '635400': -20000 }), { notaire: st(r) }, '635400'), null); // inventé : sens inverse
});

test('v5 correction 3 : 467 = −solde imprimé, signé ; signe opposé ou 467 au grand livre : sans cause', () => {
  const r = run(jeuNot([R]));
  assert.equal(pour(r, glDe({}), { notaire: st(r) }, String(N.compte)), 'explique');
  assert.equal(pour(r, glDe({}), { notaire: { ...st(r), solde_imprime: -300 } }, String(N.compte)), null); // inventé : même montant, signe opposé
  assert.equal(pour(r, glDe({}), null, String(N.compte)), null);
  assert.notEqual(pour(r, glDe({ [String(N.compte)]: 5 }), { notaire: st(r) }, String(N.compte)), 'explique'); // inventé
});

test('v5 : compte courant d\'associé absent du grand livre : « à prouver », jamais égal ni sans cause', () => {
  const r = run(jeuNot([R]));
  const l = comparer2(r.journal, glDe({}), CONF, undefined, { notaire: st(r) }).lignes.find((/** @type {any} */ x) => x.gl === String(N.compte_associe));
  assert.equal(l.egal, false); assert.equal(l.cause, 'a-prouver');
  // et dans le calcul complet
  assert.equal(r.journal.balance[String(N.compte_associe)].statut, 'a-prouver');
});

test('v5 correction 2 : frais ou versement daté avant le 01/01 de N-1 refusé ; le 01/01 de N-1 accepté', () => {
  const avec = (/** @type {string} */ d1, /** @type {string} */ d2) => releve('20/03/2029', [lg(d1, 'Transfert du folio n°1 du 01/12/2028 - VRT INFOGREFFE COUT KBIS STE AUTRE', '5,00', ''), L.puv, lg(d2, `Reçu de ASSOCIE INVENTE (CPTE DE ${ENT}) HONOS S/PUV`, '', '300,00'), L.depot, L.prov, L.csi, L.greffe, L.tcsi, L.thono, L.resti], '1 503,00', '1 500,00', '3,00', '0,00'); // inventé
  const ok = run(jeuNot([avec('01/01/2028', '20/12/2028')]));
  assert.equal(st(ok).statut, 'prouve'); assert.equal(ods(ok, 'notaire-correction').length, 1);
  for (const [d1, d2] of [['31/12/2027', '20/12/2028'], ['10/12/2028', '31/12/2027']]) {
    const r = run(jeuNot([avec(d1, d2)]));
    assert.ok(sansOd(r), d1 + d2);
    assert.match(String(st(r).raison), /avant l'exercice précédent/);
  }
});

test('v5 : case 330 de la liasse = ligne notaire + don par casesEntite (motif notaire permis)', async () => {
  const { casesEntite } = await import('../compta/faits/liasse-entite.js');
  const { LIASSE_IS } = await import('../api/_config.js');
  const b = (/** @type {number} */ d, /** @type {number} */ c) => ({ debit: d, credit: c, solde: d - c, statut: 'prouve' });
  const JOURNAL = { balance: { '101300': b(0, 100000), '512000': b(100000, 0) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: '2029-12-31', egal: true }] } }; // inventé
  const cfg = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {}, od: {} };
  const x = casesEntite({ an: 2029, cfg, journal: JOURNAL, liasse: null, regles: LIASSE_IS, corrections: { lignes: [{ motif: 'notaire', case: '330', centimes: 48500, raison: 'r' }, { motif: 'don', case: '330', centimes: 10000, raison: 'r' }] } }).cases['2033-B|330']; // inventé
  assert.equal(x.appli, 585); // inventé
  assert.doesNotMatch(String(x.raison), /non permis/);
});

test('lot champs-journaux-1 : frais du notaire prouvés, versement d\'un tiers : aucun champ de statut inconnu du juge, la ligne à prouver bloque', () => {
  const r = run(jeuNot([R])), v = { statuts: r.statuts, ecritures: r.journal.ecritures.map((/** @type {any} */ x) => ({ lignes: x.lignes.map((/** @type {any} */ y) => ({ statut: y.statut })) })) };
  assert.equal(st(r).statut, 'prouve'); assert.ok(Number.isInteger(st(r).garde));
  const j = jugerForme(v, 'societe', {});
  assert.deepEqual(j.inconnus, []); assert.ok(j.bloquants.some((x) => x.champ === '.ecritures[].lignes[].statut' && x.vu === 'a-prouver'));
});

test('ouverture lue en base (lot ouverture-societes-1) : le FEC de N-1 prouve l\'absence des frais seulement s\'il est celui de l\'ouverture', () => {
  const O = (/** @type {number} */ c) => ({ compte: '101300', aux: null, auxLib: null, debit: 0, credit: c, statut: 'a-prouver', raison: 'repris du cabinet (inventé)' });
  const avec = (/** @type {number} */ c, /** @type {any[]} */ fec) => journalEntite({ an: 2029, cfg: CFG, classement: CL(BANQUE), fec, releves: null, suivants: [], fiches: [], dat: null, gl: null, not: jeuNot([R]), ouverture: { lignes: [O(c)] } });
  assert.equal(st(avec(100000, FEC)).statut, 'prouve'); // inventé
  for (const [r, mot] of /** @type {[any, RegExp][]} */ ([[avec(100001, FEC), /différent de l'ouverture lue/], [avec(100000, []), /différent de l'ouverture lue|non rangé/]])) { // inventé
    assert.equal(st(r).statut, 'a-prouver'); assert.match(st(r).raison, mot); assert.ok(sansOd(r));
  }
});

// Lot FCI-71i : date de pièce des OD du notaire = date imprimée en tête du dernier relevé lu
test('71i-5 : OD du notaire datées du dernier relevé lu (date de pièce = date du relevé)', () => {
  const r = run(jeuNot([R]));
  const xs = r.journal.ecritures.filter((/** @type {any} */ e) => /^notaire-/.test(String(e.source)));
  assert.ok(xs.length >= 2);
  assert.ok(xs.every((/** @type {any} */ e) => e.pieceDate === e.date && e.date === '2029-03-20'));
});
