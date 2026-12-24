// Lot tva-commissions-1 (24/12/2026, actions 55 et 56) : TVA due sur les commissions d'une plateforme étrangère, écrite au journal, et ligne
// de fidélité du rapport de paiement d'Abritel. Un test au moins par cas de docs/lancements/LOT-tva-commissions-1.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { faitsFacture, jeuFacture, lecteurFacture } from '../compta/faits/factures.js';
import { faitsPaiementsAbritel, faitsTaxeAbritel } from '../compta/faits/releves-taxe.js';
import { jeuTaxeTva } from '../compta/faits/taxe-tva.js';
import { codesPublics } from '../compta/preuves/journal-message.js';
import { ecrituresTvaCommissions, jeuxTvaCommissions, tvaInattendue } from '../compta/preuves/journal-tva-commissions.js';
import { rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';

const req = createRequire(import.meta.url), AN = 2031, ID = 'booking-saint-maurice', V = /** @type {any} */ (lecteurFacture('booking')).version, LMNP = req('../config/journal-entites.json').lmnp;
const VRAIE = req('../config/taxe-tva.json').tva;
const TVA = { ...VRAIE, biens: { b1: { statut: 'a-prouver', source: 's', raison: 'r' }, b2: { statut: 'a-prouver', source: 's', raison: 'r' } } };

// ---------- lecture de la facture ----------
const MENTION = "* TVA sujette à la directive 2001/115/CE sur l'autoliquidation";
/** facture à la mise en page des vraies : commission 10,03 + frais 2,00 = 12,03 (inventé) */
const texte = (/** @type {any} */ o = {}) => { const v = { heb: '111', per: '01/06/2031 - 30/06/2031', pays: 'NL', com: '10,03', frais: ['Coûts de transaction', '2,00'], total: '12,03', mention: MENTION, ...o };
  return ['Plateforme Fictive', ...(v.pays ? [`                 N° de TVA: ${v.pays}123456789B01`] : []), `Identifiant de l'hébergement : ${v.heb}`, 'Date :      03/07/2031', `Période :    ${v.per}`,
    `Réservations                EUR 1 100,00                EUR ${v.com}`, ...(v.frais ? [`${v.frais[0]}                      EUR ${v.frais[1]}`] : []), ...(v.plus ? [v.plus] : []), `Montant total dû                      EUR ${v.total}`, ...(v.mention ? [v.mention] : [])].join('\n'); }; // inventé
const SOURCE = { id: ID, proprietes: { 111: 'b1', 222: 'b2' }, faits: { type: 'facture', lecteur: 'booking', annee: 'periode' } };
const jeu = (/** @type {string[]} */ textes, an = AN) => jeuFacture(an, textes.map((t, i) => { const r = faitsFacture('booking', { id: `F${i}`, nom: `f${i}.pdf`, texte: t, octetsSha: createHash('sha256').update(`${i}${t}`).digest('hex') }); return { doc: r.doc[0], id: `F${i}`, modifie: null, nom: `f${i}.pdf`, faits: r.faits }; }), SOURCE, { fec: null, jeuFec: null }, new Date('2031-12-31T00:00:00Z')).jeu[1];
const R = (/** @type {any} */ valeur, x = {}) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: { [ID]: valeur && { cle: 'j', valeur } }, versements: [], ...x }));
const fam = (/** @type {any} */ r, f = ID) => r.familles.find((/** @type {any} */ x) => x.famille === f);

test('facture sans TVA, mention lue, commission + frais = total : une écriture 622620 / 445200 au dernier jour du mois, au centime, à prouver', () => {
  const v = jeu([texte()]), r = R(v); assert.equal(r.erreur, undefined); assert.equal(r.od.length, 1);
  const [o] = r.od; assert.equal(o.date, '2031-06-30'); assert.equal(o.statut, 'a-prouver');
  assert.deepEqual(o.lignes.map((/** @type {any} */ l) => [l.compte, l.debit, l.credit, l.statut]), [['622620', 241, 0, 'a-prouver'], ['445200', 0, 241, 'a-prouver']]); // 12,03 × 20 % = 2,406 (inventé)
  assert.match(o.lignes[0].raison, /ni déclarée ni payée/); assert.deepEqual([fam(r).ecrites, fam(r).base, fam(r).tva], [1, 1203, 241]); // inventé
  assert.equal(fam(r).etat, 'incomplete', 'complétude des mois non garantie'); assert.match(fam(r).raisons.join(), /complétude/);
});

test('arrondi au centime par facture, jamais sur la somme ; frais de service de paiement lus ; frais absents = commission seule', () => {
  const v = jeu([texte(), texte({ per: '01/11/2031 - 30/11/2031', frais: ['Frais de service de paiement', '2,00'] }), texte({ per: '01/12/2031 - 31/12/2031', frais: null, total: '10,03' })]), r = R(v); // inventé
  assert.deepEqual(r.od.map((/** @type {any} */ o) => [o.date, o.lignes[1].credit]).sort(), [['2031-06-30', 241], ['2031-11-30', 241], ['2031-12-31', 201]]); // inventé
});

test('mention absente, émetteur en France ou non lu, ligne inconnue : aucune TVA, facture écartée avec sa raison ; la facture reste lue dans le jeu', () => {
  for (const [o, re] of /** @type {[any, RegExp][]} */ ([[{ mention: null }, /mention/], [{ pays: 'FR' }, /France/], [{ pays: null }, /pays/], [{ plus: 'TVA 20 %                       EUR 2,41', total: '14,44' }, /ligne inconnue ou TVA/]])) { // inventé
    const v = jeu([texte(o)]), r = R(v); assert.equal(v.lignes.length, 1); assert.equal(r.od.length, 0, String(re)); assert.match(r.ecartees[0].raison, re); assert.equal(fam(r).etat, 'incomplete');
  }
  const l = jeu([texte()]).lignes[0]; delete l.tva; assert.match(R({ version_code: V, lignes: [l], a_prouver: [] }).ecartees[0].raison, /pas lues/);
});

test('même document deux fois, deux factures du même mois, autre exercice, avoir, zéro', () => {
  const [l] = jeu([texte()]).lignes, avec = (/** @type {any[]} */ lignes) => R({ version_code: V, lignes, a_prouver: [] });
  let r = avec([l, l]); assert.equal(r.od.length, 1); assert.match(r.ecartees[0].raison, /déjà écrit/);
  const deux = jeu([texte(), texte({ com: '20,00', total: '22,00' })]); assert.equal(R(deux).od.length, 1); assert.ok(deux.a_prouver.some((/** @type {any} */ x) => /même hébergement/.test(x.raison))); // inventé
  assert.equal(R(jeu([texte({ per: '01/12/2030 - 31/12/2030' })])).od.length, 0); assert.match(avec([{ ...l, periode: '2030-12' }]).ecartees[0].raison, /exercice/);
  assert.match(avec([{ ...l, montants: { ventes: 0, commission: -500 } }]).ecartees[0].raison, /avoir/); assert.match(avec([{ ...l, montants: {} }]).ecartees[0].raison, /illisible/); // inventé
  r = avec([{ ...l, montants: { ventes: 0, commission: 0 }, tva: { pays: 'NL', mention: true, commission: 0, frais: 0 } }]); assert.deepEqual([r.od.length, r.ecartees.length, fam(r).etat], [0, 0, 'complete']);
  assert.equal(avec([l]).familles[0].etat, 'complete');
});

test('bien : statut « à prouver » ou franchise = écrite ; assujetti prouvé = écartée ; bien inconnu = erreur, rien d\'écrit', () => {
  const v = jeu([texte()]), p = { piece: 'a.pdf' }, de = (/** @type {any} */ b1) => R(v, { tva: { ...TVA, biens: { b1 } } });
  assert.equal(de({ statut: 'franchise', source: 'CGI art. 293 B' }).od.length, 1);
  const r = de({ statut: 'assujetti', source: 's', prestations: Object.fromEntries(TVA.prestations.slice(0, 3).map((/** @type {string} */ k) => [k, p])) }); assert.equal(r.od.length, 0); assert.match(r.ecartees[0].raison, /assujetti/);
  assert.match(String(R(v, { tva: { ...TVA, biens: {} } }).erreur), /sans statut/);
});

test('jeu absent, d\'une ancienne version ou illisible ; réglages invalides : rien d\'écrit, dit, jamais une exception', () => {
  assert.equal(fam(R(null)).etat, 'absente'); assert.equal(fam(R({ ...jeu([texte()]), version_code: 'booking-v1' })).etat, 'refusee'); assert.equal(fam(R({ version_code: V })).etat, 'refusee');
  const a = TVA.autoliquidation;
  for (const x of [{ taux: undefined }, { taux: '20' }, { taux: 0 }, { compte: undefined }, { compte: '445710' }, { factures: [] }, { factures: undefined }, { factures: [{ jeu: ID, etiquette: 'x' }] }, { factures: [{ jeu: 'inconnu', etiquette: 'commission' }] }]) { const r = R(jeu([texte()]), { tva: { ...TVA, autoliquidation: { ...a, ...x } } }); assert.ok(r.erreur, JSON.stringify(x)); assert.deepEqual(r.od, []); }
  for (const comptes of [undefined, '(', '^999']) { const t = { ...TVA, comptes }; assert.ok(R(jeu([texte()]), { tva: t }).erreur, String(comptes)); assert.equal(tvaInattendue([], t), 0); }
  for (const x of [null, {}]) assert.ok(ecrituresTvaCommissions(/** @type {any} */ (x)).erreur);
});

test('commission lue au récapitulatif sans facture : dite par bien et par mois ; un mois qui a sa facture n\'est pas repris ; Airbnb et Abritel non jugés', () => {
  const s = (/** @type {string} */ depart, commission = -300, frais = -50) => ({ reference: depart, devise: 'EUR', date: depart, montant: 1, champs: { depart, commission, frais } }); // inventé
  const versements = [{ sorte: 'versements-booking', bien: 'b2', doc: 'd', faits: [s('2031-05-02'), s('2031-05-09'), s('2031-06-03'), s('2030-12-30'), s('2031-08-01', /** @type {any} */ (null))].map((x, i) => [`k${i}`, x]) }];
  const r = R(jeu([texte({ heb: '222' })]), { versements }), sans = r.ecartees.filter((x) => x.famille === 'sans-facture');
  assert.deepEqual(sans.map((x) => [x.source, x.montant]), [['b2|2031-05', 700], ['b2|2031-08', null]]); assert.equal(r.od.length, 1); assert.equal(fam(r, 'sans-facture').etat, 'incomplete'); // inventé
  for (const x of [{ illisible: 'x', faits: [] }, { illisible: null, faits: [] }]) { const y = R(jeu([texte()]), { versements: [{ sorte: 'versements-booking', bien: 'b2', doc: null, ...x }] }); assert.match(y.ecartees[0].raison, /illisible ou sans ligne/); assert.equal(fam(y, 'sans-facture').etat, 'incomplete'); }
  assert.match(R(jeu([texte()]), { attendus: true }).ecartees[0].raison, /aucun récapitulatif/); assert.equal(R(jeu([texte()])).ecartees.length, 0);
  for (const pf of ['airbnb', 'abritel']) assert.match(fam(r, pf).raisons[0], /non jugée/);
});

test('contrôle : tout autre compte de TVA au journal est compté ; paiement de la dette admis ; codes publics connus', () => {
  const w = (/** @type {string} */ source, /** @type {string} */ compte, debit = 0, credit = 0) => ({ source, lignes: [{ compte, debit, credit }] });
  assert.equal(tvaInattendue([w('tva-commission|x', '445200', 0, 5), w('banque|1', '445200', 5), w('banque|1', '512000', 0, 5)], TVA), 0);
  assert.equal(tvaInattendue([w('banque|1', '445200', 0, 5), w('banque|1', '445660', 5), w('tva-commission|x', '445710', 0, 5)], TVA), 3);
  assert.equal(tvaInattendue([w('ouverture-2031', '445200', 0, 5)], TVA), 0); assert.equal(tvaInattendue([w('banque|1', '445660', 5)], { ...TVA, autoliquidation: undefined }), 0);
  for (const code of ['tva-commissions-en-erreur', 'tva-commissions-refusees', 'tva-commissions-incompletes', 'tva-inattendue']) assert.equal(codesPublics([{ code }])[0].code, code);
});

test('vraie configuration : jeu de factures connu, compte 4452, report au 1er janvier 2027 écrit aux deux endroits', () => {
  assert.deepEqual(jeuxTvaCommissions(VRAIE), [ID]); const regle = req('../config/decisions-compta.json'); assert.match(JSON.stringify(regle), /CIBS au 01\/01\/2027/);
  assert.match(VRAIE.franchise._seuils, /CIBS au 01\/01\/2027/); assert.doesNotMatch(JSON.stringify([VRAIE, regle]), /CIBS depuis le 01\/09\/2026/);
});

// ---------- branchement ----------
async function base() {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits; const CFGC = { regles: [], prets: [], quotesParts: {} }, MAJ = `${AN}-12-31T01:00:00.000Z`;
  const poser = async (/** @type {string} */ mot, /** @type {any} */ valeur, le = '02') => { const k = cleJeu(mot, AN, valeur); await faits.ajouter([[k, valeur], [cleFin(mot, AN, new Date(`2026-01-${le}T01:00:00.000Z`)), { jeu: k, version_code: 'x' }]]); return k; };
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [] }); await poser('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: null, lignes: [] });
  await poser('releves', { complet: true, comptes: [{ compte: 'c', banque: 'BA', solde_ouverture: 0, solde_31_12: 70000, releves: [] }] }); // inventé
  const k = await poser(ID, jeu([texte()])), cfgTaxe = { taxe: { autresProfils: [] }, tva: TVA };
  const lancer = (/** @type {any} */ o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: [{ compte: 'BA', releve: 'a'.repeat(64), rang: 1, date: '2031-05-17', montant: 70000, libelle: 'ZORGLUB' }] }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfgTaxe, biensConnus: [{ id: 'b1', nom: 'b1', type: 'bien' }], cfg: { ...LMNP, comptes: { BA: '512910' }, journaux: { BA: { code: 'BA', lib: 'Banque A' } } }, ...o }); // inventé
  return { depot, poser, lancer, k, lu: () => depot.etatLire(`base-journal-lmnp:${AN}`) };
}

test('robot : TVA écrite au journal même quand la commission ne l\'est pas, équilibrée, clé du jeu dans les sources ; 2e passage = rien d\'écrit', async () => {
  const b = await base(), r = await b.lancer(), j = await b.lu(); assert.equal(r.ok, true, JSON.stringify(r));
  const e = j.journal.ecritures.filter((/** @type {any} */ x) => String(x.source).startsWith('tva-commission|')); assert.equal(e.length, 1); assert.equal(j.journal.balance['445200'].solde, -241); assert.equal(j.journal.controles.equilibre, true); // inventé
  assert.deepEqual([j.sources.tva_commissions, j.tva_commissions.od], [[b.k], 1]); assert.ok(!r.raisons.some((/** @type {any} */ x) => x.code === 'tva-inattendue')); assert.ok(r.raisons.some((/** @type {any} */ x) => x.code === 'tva-commissions-incompletes'));
  assert.equal((await b.lancer()).deja, true); assert.doesNotMatch(JSON.stringify(r), /241|1203/); // inventé
});

test('robot : jeu de factures changé pendant le passage = entrees-changees ; réglages invalides = dit, journal rendu sans cette TVA', async () => {
  const b = await base(); assert.equal((await b.lancer({ porte: async () => { await b.poser(ID, jeu([texte({ com: '20,00', total: '22,00' })]), '03'); } })).code, 'entrees-changees'); assert.equal(await b.lu(), null); // inventé
  for (const autoliquidation of [{ ...TVA.autoliquidation, taux: null }, undefined, { ...TVA.autoliquidation, factures: 'x' }]) { const c = await base(), r = await c.lancer({ cfgTaxe: { taxe: { autresProfils: [] }, tva: { ...TVA, autoliquidation } } }); assert.equal(r.ok, true); assert.ok(r.raisons.some((/** @type {any} */ x) => x.code === 'tva-commissions-en-erreur')); assert.equal((await c.lu()).journal.balance['445200'], undefined); }
});

// ---------- ligne de fidélité du rapport de paiement d'Abritel ----------
const q = (/** @type {any[]} */ l, sep = ',') => l.map((x) => `"${x}"`).join(sep), F = (/** @type {string} */ t, id = 'F1') => ({ octets: Buffer.from(t), nom: `${id}.csv`, id, modifie: '2031-12-01T00:00:00Z' });
const TETE = ['Numéro de réference', ' Identifiant de paiement', 'Numéro de réservation', 'Arrivée ', 'Départ ', 'Nombre de nuits ', 'Site Source', 'Date de Paiement', 'Date de versement', 'Type de Paiement', "Numéro de l'annonce", 'Nom du vacancier', 'Méthode de paiement', 'Taxe', 'Frais de service', 'Devise', 'Paiement du vacancier', 'Vos Revenus', 'Frais de Commission', 'TVA sur Commission', 'Frais de transaction', 'Taxe de séjour (versée par Abritel® - HomeAway™)', 'Taxe de séjour (versée par vous)', 'Caution remboursable', 'Montant à régler', 'Versement'];
const eur = (/** @type {any} */ x) => (x === null ? '' : typeof x === 'string' ? x : `${x.toFixed(2).replace('.', ',')} €`);
const pay = (/** @type {any} */ o = {}) => { const v = { op: 'op1', n: 'HA-1', a: '6 Jan 2025', d: '9 Jan 2025', type: 'Payé', prop: '900', taxe: 0, devise: 'EUR', R: 100, C: -8, tva: null, F: 4, T: -6, vous: 0, M: 102, ...o };
  return [v.op, 'lot', v.n, v.a, v.d, '3', 'Site', '1 Jan 2025', '', v.type, `=""${v.prop}""`, 'Nomfictif', 'Carte', eur(v.taxe), eur(12), v.devise, eur(112), eur(v.R), eur(v.C), eur(v.tva), eur(v.F), eur(v.T), eur(v.vous), '', eur(v.M), eur(v.M)].map((x) => `"${x}"`).join(','); }; // inventé
const fid = (/** @type {any} */ o = {}) => pay({ op: '', type: '', C: 0, F: 0, T: 0, M: 'Inconnu', ...o });
const PE = 'Taxes perçues et versées par Abritel | ', PV = 'Taxes perçues et versées par vous | ';
const COL = ['N° de propriété', 'N° de réservation', "Date d'arrivée", 'Date de départ', 'Nombre de nuits', 'Nom de la juridiction', 'Niveau de juridiction', 'Type de taxe', `${PE}Taxes envoyées à Abritel`, `${PE}Devise`, `${PE}Taxes versées par Abritel`, `${PE}Devise locale`, `${PV}Taxes qui vous sont envoyées`, `${PV}Devise`, `${PV}Taxes versées par vous*`, `${PV}Devise locale`];
const CONFIG = { biens: [{ id: 'b1', nuits: { abritel: true } }], taxe: { plateformes: { abritel: { type: 'export', jeu: 'abritel', releve: 'taxe-abritel', paiements: 'paiements-abritel', typesPayes: ['Payé'], champs: {} } }, autresProfils: [], manque: 'aucune source' }, tva: TVA, versions: {}, lecture: { devise: 'EUR', proprietes: { 900: 'b1' }, statutsAbritel: { 'Réservée': 'ok' }, statutsBooking: {}, codes_postaux: { '00001': 'b1' }, typesAirbnb: {} } };
const juger = (/** @type {string[]} */ ...rapports) => {
  const taxe = faitsTaxeAbritel(F([q(COL, ';'), ...[['1 mai 2024', '3 mai 2024', 'HA-V', 2, '4.00'], ['6 janvier 2025', '9 janvier 2025', 'HA-1', 3, '12.00']].map(([a, d, n, nu, t]) => q(['900', n, a, d, nu, 'Ville', 'CITY', 'Taxe', t, 'EUR', t, 'EUR', '0.00', 'EUR', '0.00', 'EUR'], ';')), '"* note"'].join('\r\n') + '\r\n', 'T')); // inventé
  const pieces = [{ sorte: 'taxe-abritel', bien: 'b1', doc: taxe.doc[0], modifie: '2031-12-01', illisible: null, faits: taxe.faits }, ...rapports.map((t, i) => { const lu = faitsPaiementsAbritel(F(`\uFEFF${[TETE.join(','), t].join('\n')}\n`, `P${i}`)); return { sorte: 'paiements-abritel', bien: 'b1', doc: lu.doc[0], modifie: '2031-12-01', illisible: null, faits: lu.faits }; })];
  return jeuTaxeTva(2025, /** @type {any} */ ({ pieces, abritel: { jeu: 'j', lignes: [], faits: {} } }), /** @type {any} */ (CONFIG), new Date('2026-12-23T00:00:00Z')).jeu[1].a_prouver_706.filter((/** @type {any} */ x) => !x.couple && /HA-1/.test(x.raison)).map((/** @type {any} */ x) => x.raison);
};
const DEUX = [pay(), pay({ op: 'op2' })];

test('ligne de fidélité qui répète une ligne payée : ignorée, séjour prouvé, même répétée ou lue dans un second rapport', () => {
  assert.deepEqual(juger(DEUX.join('\n')), [], 'sans fidélité');
  assert.deepEqual(juger([...DEUX, fid()].join('\n')), []); assert.deepEqual(juger([fid(), ...DEUX, fid()].join('\n')), []); assert.deepEqual(juger([...DEUX, fid()].join('\n'), [...DEUX, fid()].join('\n')), []);
});

test('toute autre ligne inconnue, ou sans ligne payée : le séjour reste à prouver', () => {
  for (const o of [{ R: 90 }, { a: '7 Jan 2025' }, { d: '10 Jan 2025' }, { prop: '901' }, { devise: 'USD' }, { R: 'Inconnu' }, { M: 0 }, { M: null }, { T: -1 }, { C: -1 }, { F: 1 }, { vous: 1 }, { taxe: 1 }, { tva: 1 }, { op: 'op3' }, { type: 'Payé' }, { R: 0 }, { R: -100 }]) assert.equal(juger([...DEUX, fid(o)].join('\n')).length, 1, JSON.stringify(o)); // inventé
  assert.match(juger(fid())[0], /sans ce séjour/); assert.equal(juger([pay({ op: 'r1', type: 'Remboursé' }), fid(), fid()].join('\n')).length, 1);
});

test('lot A77n3 : écriture de TVA sur commissions reçue par le journal LMNP : reste au journal OD, libellé de la liste fermée, aucun refus', async () => {
  const { journalLmnp } = await import('../compta/preuves/journal-lmnp.js');
  const r = R(jeu([texte()])), od = req('../config/fin-lmnp.json').regularisation.journal_od, lib = req('../config/journal-entites.json').journaux_communs[od];
  const j = journalLmnp({ an: AN, banque: [], classement: [], cfgClassement: { prets: [], quotesParts: {}, regles: [] }, cfg: { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } } }, verdicts: {}, releves: [], od: [], odPlateformes: r.od, biensQuotePart: [], tableaux: [], lus: {}, ouvertures: [] });
  assert.equal(j.erreur, undefined); assert.deepEqual(j.listes.refusees, []);
  const e = j.ecritures.filter((/** @type {any} */ x) => x.source === r.od[0].source); assert.equal(e.length, 1);
  assert.deepEqual([e[0].journal, e[0].journalLib], [od, lib]); assert.deepEqual(e[0].lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit]), r.od[0].lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit]));
});
