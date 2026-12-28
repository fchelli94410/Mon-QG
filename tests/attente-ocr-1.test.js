// Lot attente-ocr-1 (28/12/2026) : pièce lue par OCR, confirmée par la banque (règle lmnp-montant-ocr-banque) → compte de la pièce au lieu du
// compte d'attente, jamais « prouvé ». Un essai par cas de docs/lancements/LOT-attente-ocr-1.json. Vendeurs, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { jugerLignes, VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { compteDette, contextePieces } from '../compta/preuves/compte-piece.js';
import { trancherPieces } from '../compta/faits/classement-verdicts.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp, ATTENTE = '471000';
const CFG = { ...CFG0, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} };
const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', sens: 'debit', categorie: { type: 'piece' } }] };
const BIENS = [{ id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }, { id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
/** pièce lue par OCR : montant retrouvé dans le texte OCR, pas dans un texte natif */
const P = (c, o = {}) => ({ cle: c, domaine: 'lmnp', type: 'facture', theme: 'energie', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Zorglub', remarque: 'électricité', date: '2031-03-08', montant: 1200, devise: 'EUR', montant_verifie: false, montant_ocr: true, periode_du: null, periode_au: null, ...o });
const ASSU = { type: 'facture', theme: 'assurance', remarque: "contrat habitation, avis d'échéance", date: '2031-01-05', montant: 12000, mensualites: [1000, 1200], periode_du: '2031-01-01', periode_au: '2031-12-31' };
const lien = (piece, l, regle = 'unique+ocr') => ({ piece, ligne: `${cle(l)}#0`, regle });
/** le verdict de la ligne, rendu par le vrai juge */
const juge = (l, liens, pieces, autres = []) => jugerLignes([l, ...autres].map((x) => ({ ...x, id: `${cle(x)}#0`, type: 'piece' })), liens, pieces).verdicts.find((v) => v.ligne === `${cle(l)}#0`);
/** la contrepartie écrite au journal pour cette ligne, avec ce verdict */
const jambe = (l, v, pieces, regle = 'piece') => {
  const u = { id: `${cle(l)}#0`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle, type: 'piece', pcg: null, bien: null, statut: 'piece-reliee', raison: null, journal_ok: true, pieces: v.pieces };
  const j = journalLmnp({ an: 2031, banque: [l], classement: [u], cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces, verdicts: { ok: true, sha: 'x', parLigne: new Map([[u.id, [v]]]) } });
  assert.equal(j.erreur, undefined); return j.ecritures.find((x) => x.source === cle(l)).lignes.find((x) => !/^512/.test(x.compte));
};
const passe = (l, liens, pieces) => { const v = juge(l, liens, pieces); return { v, x: jambe(l, v, pieces) }; };
const choisi = (x, compte) => { assert.equal(x.compte, compte); assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, /compte choisi sur la pièce/); };
const attend = (x, raison) => { assert.equal(x.compte, ATTENTE); assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, raison); };
/** une pièce p (et des voisines sans ligne), un débit de 12 € : confirmée ou non, et le compte */
const cas = (p, { l = L(1, -1200), regle, voisines = [] } = {}) => passe(l, [lien(p.cle, l, regle)], [p, ...voisines]);
const refuse = (r, raison = /./) => { assert.ok(!('ocr_confirme_banque' in r.v), JSON.stringify(r.v)); attend(r.x, raison); };

test('facture scannée payée au centime : compte de charge au lieu de l\'attente, à prouver, lecture OCR toujours dite', () => {
  for (const regle of ['unique+ocr', 'prelevement+ocr']) {
    const { v, x } = cas(P('f#1'), { regle });
    assert.equal(v.verdict, 'reliee'); assert.equal(v.montant_ocr, true); assert.equal(v.ocr_confirme_banque, true); assert.ok(!('echeance' in v)); choisi(x, '606100');
  }
  assert.equal(VERSION_VERDICTS, 'verdicts-6');
});

test('assurance scannée payée par mois : chaque débit au 616120 pour sa mensualité, période à répartir', () => {
  const { v, x } = cas(P('f#1', ASSU), { regle: 'contrat+ocr' });
  assert.equal(v.ocr_confirme_banque, true); assert.equal(v.echeance, true); choisi(x, '616120'); assert.match(cas(P('f#1', { ...ASSU, periode_au: '2032-01-04' }), { regle: 'contrat+ocr' }).x.raison, /période à répartir/); attend(cas(P('f#1', { ...ASSU, date: '2030-12-15' }), { regle: 'contrat+ocr' }).x, /exercice/); assert.equal(Math.abs(x.debit), 1200);
});

test('contrat : débit absent des mensualités, mensualités illisibles, ou contrat venu d\'une autre règle : attente', () => {
  for (const mensualites of [[1000], [], null, '1200', undefined]) refuse(cas(P('f#1', { ...ASSU, mensualites }), { regle: 'contrat+ocr' }));
  refuse(cas(P('f#1', { ...ASSU, montant: 1200 }), { regle: 'abonnement+ocr' }));
  refuse(cas(P('f#1', { ...ASSU }), { regle: 'unique+ocr' }));
});

test('règles où un débit ne répond pas à une seule pièce : jamais confirmées', () => {
  for (const regle of ['abonnement+ocr', 'mensuel+ocr', 'reference+ocr', 'unique', 'prelevement', null, 'decision']) refuse(cas(P('f#1'), { regle }));
});

test('rivale : autre pièce sans ligne au même montant, payable par ce débit, de n\'importe quel vendeur ou domaine', () => {
  const sans = { montant_ocr: false };
  for (const o of [{}, sans, { ...sans, vendeur: 'Autre' }, { domaine: 'fci' }, { type: 'devis' }, { montant: 9900, montant_preleve: 1200 }, { date: null }, { date: 'mars' }, { date: '2031-01-09' }, { date: '2031-03-20' }, { date: '2030-12-20', type: 'avis-impot' }, { date: '2030-06-01', preleve_le: '2031-03-08' }, { date: '2030-06-01', preleve_le: '2031-03-12' }]) refuse(cas(P('f#1'), { voisines: [P('f#2', o)] }));
  for (const o of [{ montant: 1201 }, { montant: -1200 }, { date: '2031-01-08' }, { date: '2031-03-21' }, { date: '2030-06-01', preleve_le: '2031-03-05' }, { date: '2030-06-01', preleve_le: '2031-03-13' }]) assert.equal(cas(P('f#1'), { voisines: [P('f#2', o)] }).v.ocr_confirme_banque, true, JSON.stringify(o));
});

test('rivale déjà payée par sa propre ligne : elle ne dispute plus ce débit', () => {
  const l = L(1, -1200), m = L(2, -1200, { date: '2031-03-12' });
  assert.equal(juge(l, [lien('f#1', l), lien('f#2', m)], [P('f#1'), P('f#2')], [m]).ocr_confirme_banque, true);
  assert.ok(!('ocr_confirme_banque' in juge(l, [lien('f#1', l), { piece: 'f#2', ligne: null, raison: 'aucune ligne' }], [P('f#1'), P('f#2')], [m])));
});

test('rivale contrat : une mensualité au montant du débit, sur toute sa période imprimée ; période illisible = rivale', () => {
  const contrat = (o = {}) => P('c#1', { ...ASSU, date: '2030-01-05', ...o });
  for (const o of [{}, { periode_du: null }, { periode_au: 'fin' }]) refuse(cas(P('f#1'), { voisines: [contrat(o)] }));
  assert.equal(cas(P('f#1'), { voisines: [contrat({ periode_au: '2031-02-28' })] }).v.ocr_confirme_banque, true);
  // et l'inverse : une facture sans ligne au montant de la mensualité du contrat relié
  refuse(cas(P('f#1', ASSU), { regle: 'contrat+ocr', voisines: [P('f#2')] }));
});

test('montant de la pièce différent du débit, ou illisible : pas confirmée', () => {
  for (const o of [{ montant: 1201 }, { montant: 1199 }, { montant: 9900, montant_preleve: 1200 }, { montant: null }, { montant: 1200.5 }, { montant: '1200' }]) refuse(cas(P('f#1', o)));
});

test('deux pièces, ou une vérifiée et une OCR, sur le même débit : attente', () => {
  const l = L(1, -1200);
  for (const o of [{}, { montant_verifie: true, montant_ocr: false }]) refuse(passe(l, [lien('f#1', l), lien('f#2', l)], [P('f#1', { montant: 700 }), P('f#2', { montant: 500, ...o })]));
});

test('crédit relié à un avoir lu par OCR ; pièce d\'une autre entité ; ligne illisible : rien de neuf', () => {
  const c = L(1, 1200), v = juge(c, [lien('f#1', c)], [P('f#1', { montant: -1200 })]); assert.equal(v.verdict, 'reliee'); assert.ok(!('ocr_confirme_banque' in v));
  const l = L(1, -1200), w = juge(l, [lien('f#1', l)], [P('f#1', { domaine: 'perso' })]); assert.equal(w.verdict, 'perso'); assert.ok(!('ocr_confirme_banque' in w));
});

test('montant ni vérifié ni retrouvé par OCR : attente, comme avant ; montant vérifié sur le texte : aucun champ de plus', () => {
  for (const o of [{ montant_ocr: false }, { montant_ocr: null }, { montant_ocr: 'true' }, { montant_ocr: 1 }]) refuse(cas(P('f#1', o)));
  const { v, x } = cas(P('f#1', { montant_verifie: true, montant_ocr: false }), { regle: 'unique' }); assert.equal(v.montant_ocr, false); assert.ok(!('ocr_confirme_banque' in v)); choisi(x, '606100');
});

test('les autres contrôles restent : devise, année de la pièce, nature hors liste, meuble', () => {
  attend(cas(P('f#1', { devise: 'USD' })).x, /devise/);
  const janvier = L(1, -1200, { date: '2031-01-05' }), dec = passe(janvier, [lien('f#1', janvier)], [P('f#1', { date: '2030-12-20' })]);
  assert.equal(dec.v.ocr_confirme_banque, true); attend(dec.x, /exercice|année/);
  for (const o of [{ theme: 'outillage', remarque: 'perceuse' }, { theme: 'equipement', remarque: 'canapé' }]) { const r = cas(P('f#1', o)); assert.equal(r.v.ocr_confirme_banque, true); attend(r.x, /./); assert.doesNotMatch(r.x.raison, /OCR/); }
});

test('taxe foncière lue par OCR et payée au centime : 635120, jamais prouvée', () => {
  const { x } = cas(P('f#1', { type: 'avis-impot', theme: 'impots', remarque: 'Taxes foncières pour 2031, somme à prélever' })); choisi(x, '635120');
});

test('contrat lu sur son texte : la mensualité est acceptée pour une assurance seulement ; énergie, copropriété, impôt : somme différente', () => {
  const texte = { montant_verifie: true, montant_ocr: false }, a = cas(P('f#1', { ...ASSU, ...texte }), { regle: 'contrat' });
  assert.equal(a.v.echeance, true); assert.ok(!('ocr_confirme_banque' in a.v)); choisi(a.x, '616120');
  for (const t of [{ theme: 'energie', remarque: 'électricité' }, { theme: 'copro', type: 'appel-fonds', remarque: 'appel du 1er trimestre' }, { type: 'avis-impot', theme: 'impots', remarque: 'Taxes foncières pour 2031, mensualisée' }]) for (const [o, regle] of [[texte, 'contrat'], [{}, 'contrat+ocr']]) {
    attend(cas(P('f#1', { ...ASSU, ...t, ...o }), { regle }).x, /somme des pièces différente du montant payé/);
  }
});

const x0 = (pieces) => contextePieces({ an: 2031, cfg: CFG.comptes_pieces, pieces, biensConnus: BIENS });
test('seul le vrai strict compte, et pour une seule pièce', () => {
  const l = L(1, -1200), v0 = { ligne: `${cle(l)}#0`, verdict: 'reliee', montant_ocr: true, pieces: ['f#1'], biens: ['b1'] };
  for (const ocr_confirme_banque of ['true', 1, null, undefined, {}]) attend(jambe(l, { ...v0, ocr_confirme_banque }, [P('f#1')]), /verdict/);
  choisi(jambe(l, { ...v0, ocr_confirme_banque: true }, [P('f#1')]), '606100');
  for (const echeance of ['true', 1, undefined]) attend(jambe(l, { ...v0, ocr_confirme_banque: true, echeance }, [P('f#1', ASSU)]), /somme des pièces différente/);
  const deux = { ...v0, pieces: ['f#1', 'f#2'], ocr_confirme_banque: true, echeance: true }; attend(jambe(l, deux, [P('f#1', { ...ASSU, montant: 700 }), P('f#2', { ...ASSU, montant: 500 })]), /./);
  attend(jambe(l, { ...deux, montant_ocr: false }, [P('f#1', { ...ASSU, montant_verifie: true }), P('f#2', { ...ASSU, montant_verifie: true })]), /somme des pièces différente/);
});

test('verdict rangé avant ce lot, sans le champ : attente, comme avant ; verdict fabriqué à un centime : somme différente', () => {
  const l = L(1, -1200), v0 = { ligne: `${cle(l)}#0`, verdict: 'reliee', montant_ocr: true, pieces: ['f#1'], biens: ['b1'] };
  attend(jambe(l, v0, [P('f#1')]), /verdict/); attend(jambe(l, { ...v0, ocr_confirme_banque: true }, [P('f#1', { montant: 1201 })]), /somme des pièces différente/);
});

test('règle à compte fixe : rien ne change, la lecture par OCR reste une réserve ; dette au 31/12 lue par OCR : refusée', () => {
  assert.match(String(compteDette('f#1', 1200, x0([P('f#1')])).raison), /vérifié|OCR/);
  assert.equal(compteDette('f#1', 1200, x0([P('f#1', { montant_verifie: true })])).compte, '606100');
  const l = L(1, -1200), u = { id: `${cle(l)}#0`, compte: 'A', date: l.date, date_achat: null, montant: -1200, regle: 'fixe', type: 'lmnp', pcg: '616120', bien: 'b1', statut: 'classee', raison: null, journal_ok: true, pieces: ['f#1'] };
  const cfgClassement = { ...CFGC, regles: [{ id: 'fixe', sens: 'debit', categorie: { type: 'lmnp', compte: '616120', bien: 'b1', piece: true } }] };
  const ecrit = (plus) => { const v = { ligne: u.id, verdict: 'reliee', montant_ocr: true, pieces: ['f#1'], biens: ['b1'], ...plus }; const j = journalLmnp({ an: 2031, banque: [l], classement: [u], cfgClassement, cfg: CFG, ouvertures: AN_VIDE, biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces: [P('f#1', ASSU)], verdicts: { ok: true, sha: 'x', parLigne: new Map([[u.id, [v]]]) } }); assert.equal(j.erreur, undefined); return j.ecritures; };
  assert.deepEqual(ecrit({ ocr_confirme_banque: true, echeance: true }), ecrit({}));
});

test('classement : pièce lue par OCR confirmée = pièce reliée, dit dans la raison ; sans le champ, ou autre que le vrai strict : pièce attendue', () => {
  const ligne = { id: 'x#0', montant: -1200, statut: 'piece-attendue', type: 'piece', regle: 'piece' };
  const tranche = (plus) => trancherPieces([ligne], { ok: true, parLigne: new Map([['x#0', [{ ligne: 'x#0', verdict: 'reliee', montant_ocr: true, pieces: ['f#1'], biens: ['b1'], raison: 'pièce', ...plus }]]]) }).get('x#0');
  const oui = tranche({ ocr_confirme_banque: true }); assert.equal(oui.statut, 'piece-reliee'); assert.equal(oui.repli, 'depense-a-categoriser'); assert.match(oui.raison, /montant lu par OCR et confirmé par la banque/);
  for (const plus of [{}, { ocr_confirme_banque: 'true' }, { ocr_confirme_banque: 1 }]) { const non = tranche(plus); assert.equal(non.statut, 'piece-attendue'); assert.match(non.raison, /OCR seulement/); }
  assert.doesNotMatch(tranche({ montant_ocr: false }).raison, /OCR/);
});
