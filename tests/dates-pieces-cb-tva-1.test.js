// Lot dates-pieces-cb-tva-1 (étape 71, partie 2025) : date de pièce des achats par carte (date d'achat de la ligne du relevé de carte) et des
// OD de TVA sur commissions (date de la facture lue par le lecteur). Un test au moins par cas de docs/lancements/LOT-dates-pieces-cb-tva-1.json.
// Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { journalLmnp, VERSION_JOURNAL_LMNP } from '../compta/preuves/journal-lmnp.js';
import { faitsFacture, jeuFacture } from '../compta/faits/factures.js';
import { ecrituresTvaCommissions, VERSION_TVA_COMMISSIONS } from '../compta/preuves/journal-tva-commissions.js';
import { formeFec } from '../compta/preuves/forme-fec.js';

const AN = 2031, req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} };
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', sens: 'debit', categorie: { type: 'piece' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const cle = (/** @type {any} */ l) => `${l.compte}|${l.releve}|${l.rang}`;
// prélèvement de la carte à débit différé (inventé) et un achat détaillé du relevé de carte, relié à une facture
const prelevement = (/** @type {string} */ date, /** @type {number} */ montant) => ({ compte: 'A', releve: 'r1', rang: 1, date, montant, libelle: 'CARTE DEBIT DIFFERE', });
const achat = (/** @type {any} */ l, /** @type {string} */ dateAchat, /** @type {number} */ montant) => ({ id: `${cle(l)}#1`, compte: l.compte, date: l.date, date_achat: dateAchat, montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces: ['f#1'] });
const factureCarte = (/** @type {string} */ date, /** @type {number} */ montant) => ({ cle: 'f#1', domaine: 'lmnp', type: 'facture', theme: 'menage', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Vendeur Zorglub', remarque: 'lessive', date, montant, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null });
const verdicts = (/** @type {any} */ u) => ({ ok: true, sha: 'x', parLigne: new Map([[u.id, [{ ligne: u.id, verdict: 'reliee', montant_ocr: false, pieces: u.pieces, biens: [] }]]]) });
/** écriture de l'achat de carte : date de prélèvement, date d'achat, date de facture, montant en centimes (inventé) */
const ID = 'booking-saint-maurice', VRAIE = req('../config/taxe-tva.json').tva;
const TVA = { ...VRAIE, biens: Object.fromEntries(['b1', 'b2', 'b3'].map((b) => [b, { statut: 'a-prouver', source: 's', raison: 'r' }])) };
const BIENS_TVA = { 111: 'b1', 222: 'b2', 333: 'b3' }, SOURCE = { id: ID, proprietes: BIENS_TVA, faits: { type: 'facture', lecteur: 'booking', annee: 'periode' } };
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
/** facture de b2, août : commission 10,03 + frais 2,00 = 12,03 (inventé) */
const facture = (/** @type {any} */ o = {}) => { const v = { heb: '222', num: '900001', date: '03/09/2031', per: '01/08/2031 - 31/08/2031', pour: 'Entreprise individuelle Zoé DURÂND', pays: 'NL', com: '10,03', frais: '2,00', total: '12,03', mention: "* TVA sujette à la directive 2001/115/CE sur l'autoliquidation", ...o };
  return ['Plateforme Fictive', ...(v.pour ? [`${v.pour}          Nº: 1`] : []), ...(v.pays ? [`                 N° de TVA: ${v.pays}123456789B01`] : []), ...(v.heb ? [`Identifiant de l'hébergement : ${v.heb}`] : []), ...(v.num ? [`Numéro de facture : ${v.num}`] : []), `Date :      ${v.date}`, `Période :    ${v.per}`,
    `Réservations                EUR 100,00                EUR ${v.com}`, ...(v.frais ? [`Coûts de transaction                      EUR ${v.frais}`] : []), `Montant total dû                      EUR ${v.total}`, ...(v.mention ? [v.mention] : [])].join('\n'); };
const T = (/** @type {string} */ texte, x = {}) => ({ sha: sha(texte), texte: { nom: '2031-09-03 - Booking - Facture commission.pdf', origine: 'texte', complet: true, tronque: false, texte, ...x } });
let rang = 0;
/** ligne du récapitulatif : commission et frais sont négatifs, comme sur le vrai */
const V = (/** @type {any} */ depart, /** @type {any} */ commission = -1003, /** @type {any} */ frais = -200) => [`k${rang++}`, { reference: `r${rang}`, devise: 'EUR', date: depart, montant: 5000, champs: { depart, commission, frais } }];
const recap = (/** @type {any[]} */ faits, bien = 'b2', x = {}) => ({ sorte: 'versements-booking', bien, doc: `d${bien}`, illisible: null, faits, ...x });
const AOUT = () => [recap([V('2031-08-09')])];
const R = (/** @type {any[]} */ textes, x = {}) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: {}, versements: AOUT(), attendus: true, loueur: 'Zoé Durand', textes, sources: { [ID]: BIENS_TVA }, ...x }));
const jeuDe = (/** @type {string[]} */ textes, an = AN) => jeuFacture(an, textes.map((t, i) => { const r = faitsFacture('booking', { id: `F${i}`, nom: `f${i}.pdf`, texte: t, octetsSha: createHash('sha256').update(`${i}${t}`).digest('hex') }); return { doc: r.doc[0], id: `F${i}`, modifie: null, nom: `f${i}.pdf`, faits: r.faits }; }), SOURCE, { fec: null, jeuFec: null }, new Date('2031-12-31T00:00:00Z')).jeu[1];
/** écritures de carte d'un prélèvement et de ses achats [date d'achat, centimes] (inventé) */
function carteDe(/** @type {string} */ datePrelevement, /** @type {[string | null, number][]} */ achats) {
  const total = achats.reduce((s, [, m]) => s + m, 0), l = prelevement(datePrelevement, total);
  const us = achats.map(([d, m], i) => ({ ...achat(l, /** @type {any} */ (d), m), id: `${cle(l)}#${i + 1}`, pieces: [] , statut: 'piece-attendue' }));
  const j = journalLmnp({ an: AN, banque: [l], classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: [], biensConnus: BIENS, pieces: [], verdicts: { ok: true, sha: 'x', parLigne: new Map() } });
  assert.equal(j.erreur, undefined);
  return us.map((u) => j.ecritures.find((/** @type {any} */ x) => x.source === u.id));
}

test('versions montées', () => {
  assert.match(VERSION_JOURNAL_LMNP, /^journal-lmnp-(3[7-9]|[4-9]\d)$/); assert.equal(VERSION_TVA_COMMISSIONS, 'journal-tva-commissions-5');
});

test("Achat par carte avec date d'achat lue sur le relevé, avant le prélèvement", () => {
  const [e] = carteDe('2031-03-10', [['2031-03-02', -1200]]);
  assert.equal(e.journal, CFG.journal_carte.code); assert.equal(e.pieceDate, '2031-03-02'); assert.equal(e.piece, e.source);
  const r = formeFec({ an: AN, journal: { ecritures: [{ ...e, num: 'CB-000001' }] }, cfg: { ...CFG, reprise: {} }, communs: {}, fecAvant: [], siren: '000000000' });
  assert.equal(r.dits['date-piece-lue'], 2); assert.equal(r.erreurs['date-piece-non-rangee'], undefined);
});

test("Achat par carte sans date d'achat lisible, ou date d'achat après le prélèvement", () => {
  for (const d of [null, '', '2031-02-30', '2031-3-02', '2031-03-12']) {
    const [e] = carteDe('2031-03-10', [[d, -1200]]);
    assert.equal(e.pieceDate ?? null, null, String(d)); assert.equal(e.date, '2031-03-10');
  }
});

test("Achat par carte de décembre de l'exercice d'avant, prélevé en janvier", () => {
  const [e] = carteDe('2031-01-10', [['2030-12-28', -1200]]);
  assert.equal(e.pieceDate, '2030-12-28'); assert.equal(e.date, '2031-01-01'); assert.equal(e.lignes[1].compte, CFG.exploitant); assert.equal(e.lignes[1].statut, 'a-prouver');
});

test('Remboursement ou avoir sur le relevé de carte (montant négatif)', () => {
  const [a, r] = carteDe('2031-03-10', [['2031-03-02', -1200], ['2031-03-05', 500]]);
  assert.equal(a.pieceDate, '2031-03-02'); assert.equal(r.pieceDate, '2031-03-05');
  const [r2] = carteDe('2031-03-10', [['2031-03-15', 500]]); assert.equal(r2.pieceDate ?? null, null);
});

test('Prélèvement carte net nul ou « Virement Carte » (remboursements plus grands que les achats)', () => {
  const es = carteDe('2031-03-10', [['2031-03-02', -500], ['2031-03-04', 500]]);
  assert.deepEqual(es.map((e) => e && e.pieceDate), ['2031-03-02', '2031-03-04']);
  const plus = carteDe('2031-03-10', [['2031-03-02', -500], ['2031-03-04', 900]]);
  assert.deepEqual(plus.map((e) => e && e.pieceDate), ['2031-03-02', '2031-03-04']);
});

// ---- TVA sur commissions ----
const RJ = (/** @type {any} */ valeur) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: { [ID]: valeur && { cle: 'j', valeur } }, versements: [] }));

test('TVA sur commission depuis un jeu de factures dont la ligne porte une date lue', () => {
  const v = jeuDe([facture({ heb: '111' })]); assert.equal(v.lignes[0].date, '2031-09-03');
  const r = RJ(v); assert.equal(r.od.length, 1); assert.equal(r.od[0].pieceDate, '2031-09-03'); assert.equal(r.od[0].date, '2031-08-31'); assert.equal(r.od[0].piece, v.lignes[0].doc);
});

test("TVA sur commission depuis le texte d'une facture Booking avec « Date : jj/mm/aaaa »", () => {
  const r = R([T(facture())]); assert.equal(r.od.length, 1);
  assert.deepEqual([r.od[0].date, r.od[0].pieceDate, r.od[0].piece], ['2031-08-31', '2031-09-03', `texte-piece:${sha(facture())}`]);
  const f = formeFec({ an: AN, journal: { ecritures: [{ ...r.od[0], num: 'OD-000001' }] }, cfg: { ...CFG, reprise: {} }, communs: {}, fecAvant: [], siren: '000000000' });
  assert.equal(f.dits['date-piece-lue'], 2); assert.equal(f.alertes['date-piece-apres-ecriture'], 2);
});

test('Plusieurs factures en texte retenues pour le même mois (même numéro, dates différentes)', () => {
  const a = facture(), b = facture({ date: '04/09/2031' }), r = R([T(a), T(b)]);
  if (r.od.length) { const [premier] = [a, b].sort((x, y) => (sha(x) < sha(y) ? -1 : 1)); assert.equal(r.od[0].piece, `texte-piece:${sha(premier)}`); assert.equal(r.od[0].pieceDate, premier === a ? '2031-09-03' : '2031-09-04'); }
  else assert.ok(r.ecartees.length > 0); // refusées en amont : aucune écriture, aucune date
});

test('Texte de facture sans « Date : » lisible, à deux « Date : », date impossible ou format anglais', () => {
  for (const t of [facture().replace(/Date :.*\n/, ''), facture({ date: '31/02/2031' }), facture({ date: '2031-09-03' }), facture({ date: '03/09/31' })]) {
    const r = R([T(t)]); assert.equal(r.od.length, 0, t.split('\n').filter((x) => x.startsWith('Date')).join('|')); assert.ok(r.ecartees.length > 0);
  }
  // deux « Date : » différentes : le lecteur garde la facture (première ligne lue, comme avant le lot) ; la date de pièce reste vide, jamais l'une des deux
  const deux = R([T(facture().replace('Date :      03/09/2031', 'Date :      03/09/2031\nDate :      05/09/2031'))]);
  assert.equal(deux.od.length, 1); assert.equal(deux.od[0].pieceDate ?? null, null);
  const memes = R([T(facture().replace('Date :      03/09/2031', 'Date :      03/09/2031\nDate :      03/09/2031'))]);
  if (memes.od.length) assert.equal(memes.od[0].pieceDate, '2031-09-03');
});

test('Ligne de jeu ou de facture sans date réelle (défense : les lecteurs l\'exigent)', () => {
  const v = jeuDe([facture({ heb: '111' })]);
  for (const d of [undefined, null, '2031-02-30', '03/09/2031']) { const l = { ...v.lignes[0], date: d }; const r = RJ({ ...v, lignes: [l] }); assert.equal(r.od.length, 1); assert.equal(r.od[0].pieceDate ?? null, null, String(d)); }
});

test('Date de facture avant le début du mois facturé, par le jeu ou par le texte', () => {
  const v = jeuDe([facture({ heb: '111' })]), r = RJ({ ...v, lignes: [{ ...v.lignes[0], date: '2031-07-31' }] });
  assert.equal(r.od[0].pieceDate ?? null, null);
  const t = R([T(facture({ date: '30/07/2031' }))]); if (t.od.length) assert.equal(t.od[0].pieceDate ?? null, null);
  assert.equal(RJ({ ...v, lignes: [{ ...v.lignes[0], date: '2031-08-01' }] }).od[0].pieceDate, '2031-08-01');
});

test('Écritures de banque, de prêt, des intermédiaires et des sociétés', () => {
  const l = prelevement('2031-03-10', -1200), j = journalLmnp({ an: AN, banque: [l], classement: [{ ...achat(l, /** @type {any} */ (null), -1200), id: `${cle(l)}#0`, statut: 'piece-attendue', pieces: [] }], cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: [], biensConnus: BIENS, pieces: [], verdicts: { ok: true, sha: 'x', parLigne: new Map() } });
  for (const e of j.ecritures.filter((/** @type {any} */ x) => x.journal !== CFG.journal_carte.code)) assert.equal(e.pieceDate ?? null, null, e.journal);
});
