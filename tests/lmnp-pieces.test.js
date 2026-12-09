// D66 (09/12/2026) : pièces comptables de la location meublée produites par l'appli à partir du registre, puis comparées aux
// documents du cabinet. Vraies données : registre 2026 (tests/registre-2026.json), FEC 2025 du cabinet (tests/donnees/lmnp-fec-2025.txt).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculerChiffres, liasseLMNP } from '../api/_lmnp.js';
import { parseFEC, reglesFEC } from '../api/_fec.js';
import { LMNP, PERSO } from '../api/_config.js';
import { ecrituresLMNP, fecLMNP, grandLivre, balance, csvBalance, csvGrandLivre, comparerFEC, comparer2042, cases2042, comparerLiasse,
  compteCharge, nomFEC, statutPieces, piecesAnnee, construirePieces, lignesDossier, texteLiasse, dateEcriture, PLAN, opPiece } from '../api/_lmnp_pieces.js';
import { pdfDepuisLignes, verifierPDF } from '../api/_export_pdf.js';

const REG = JSON.parse(readFileSync(new URL('./registre-2026.json', import.meta.url), 'utf8'));
const obj = (/** @type {any[][]} */ v) => { const [h, ...l] = v; return l.map((x) => Object.fromEntries(h.map((c, k) => [c, x[k]]))); };
const FEC25 = parseFEC(readFileSync(new URL('./donnees/lmnp-fec-2025.txt', import.meta.url), 'utf8'));
const REGLES = reglesFEC(LMNP.biens, LMNP.fecComptes).charges;
const chiffres2026 = () => {
  const ch = calculerChiffres({ charges: obj(REG.Charges), recettes: obj(REG.Recettes), amortissements: obj(REG.Amortissements), reports: obj(REG.Reports), an: 2026 });
  return { ...ch, liasse: liasseLMNP(ch, { immobilisations: obj(REG.Immobilisations), bilan: obj(REG['Bilan N-1']) }) };
};
const AMORT = obj(REG.Amortissements);

test('écritures 2026 (toute l’année) : partie double équilibrée, mêmes totaux que le moteur, aucun compte inventé', () => {
  const ch = chiffres2026();
  const e = ecrituresLMNP({ ch, amortissements: AMORT, an: 2026, ouverture: FEC25, reglesLigne: REGLES });
  assert.deepEqual(e.erreurs, []);
  assert.ok(e.controles.every((c) => c.ok), JSON.stringify(e.controles.filter((c) => !c.ok)));
  assert.equal(e.totaux.produits, ch.total.recettes);
  assert.equal(e.totaux.charges, ch.total.charges);
  assert.equal(e.totaux.dotations, ch.total.amort);
  assert.equal(e.totaux.debit, e.totaux.credit);
  for (const x of e.ecritures) assert.equal(x.lignes.reduce((s, l) => s + l.debit - l.credit, 0), 0, x.num);
  assert.deepEqual([...new Set(e.ecritures.map((x) => x.journal))].sort(), ['AC', 'AN', 'OD', 'VT']);
  // tout compte utilisé vient du plan comptable ou du FEC de l'an dernier (à-nouveaux)
  const connus = new Set([PLAN.exploitant.compte, PLAN.dotations.compte, ...Object.values(PLAN.recettes).map((x) => x.compte), ...PLAN.charges.regles.map((x) => x.compte),
    ...Object.values(PLAN.immobilisations).flatMap((c) => Object.values(c).flatMap((x) => [x.compte, x.amort])), ...Object.keys(FEC25.comptes)]);
  for (const x of e.ecritures) for (const l of x.lignes) assert.ok(connus.has(l.compte), l.compte);
  // achat à amortir de Courbevoie (chauffe-eau…) : agencements Courbevoie
  assert.ok(e.ecritures.some((x) => x.journal === 'AC' && x.lignes.some((l) => l.compte === '218120' && l.debit === 339955)));
  // intérêts d'emprunt en 661100, assurance emprunteur en 616110
  assert.ok(e.ecritures.some((x) => /Intérêts prêt 2026/.test(x.lib) && x.lignes[0].compte === '661100'));
  assert.ok(e.ecritures.some((x) => /Assurance emprunteur/.test(x.lib) && x.lignes[0].compte === '616110'));
});

test('à-nouveaux 2026 = soldes de clôture du FEC 2025 du cabinet, résultat 2025 au compte de l’exploitant', () => {
  const e = ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, ouverture: FEC25, reglesLigne: REGLES });
  const an = e.ecritures.find((x) => x.journal === 'AN');
  assert.equal(an.date, '2026-01-01');
  const s = (/** @type {string} */ c) => an.lignes.filter((l) => l.compte === c).reduce((t, l) => t + l.debit - l.credit, 0);
  assert.equal(s('213000'), 7413000); assert.equal(s('281300'), -1535727);
  const c = FEC25.comptes['108000'];
  assert.equal(s('108000'), c.debit - c.credit + (FEC25.resultatComptable > 0 ? -1 : 1) * Math.abs(FEC25.resultatComptable), 'perte 2025 au débit du compte de l’exploitant');
  assert.equal(an.lignes.some((l) => /^[67]/.test(l.compte)), false);
  assert.match(ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, reglesLigne: REGLES }).points.join(' '), /À-nouveaux non passés : FEC 2025/);
});

test('FEC produit : 18 colonnes, relu par parseFEC sans anomalie, équilibré ; nom SIREN si connu', () => {
  const e = ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, ouverture: FEC25, reglesLigne: REGLES });
  const f = fecLMNP(e);
  assert.deepEqual(f.erreurs, []);
  assert.equal(f.texte.split('\n')[0].split('\t').length, 18);
  assert.ok(f.texte.split('\n').filter(Boolean).every((l) => l.split('\t').length === 18));
  assert.equal(f.relu.equilibre.ok, true); assert.deepEqual(f.relu.ecrituresDesequilibrees, []);
  assert.equal(f.relu.produits, e.totaux.produits); assert.equal(f.relu.amort, e.totaux.dotations);
  assert.equal(f.nom, 'FEC-LMNP-2026.txt'); assert.equal(f.conforme, false); assert.match(f.manque, /SIREN/);
  assert.equal(nomFEC(2025, { siren: '123 456 789' }).nom, '123456789FEC20251231.txt');
});

test('compte d’une charge : catégorie inconnue = erreur, jamais un compte inventé ; ligne de liasse contredite = erreur', () => {
  assert.match(/** @type {any} */ (compteCharge({ categorie: 'Voyage', objet: 'x' }, 'Arles', PLAN, REGLES)).erreur, /catégorie « Voyage » .*sans compte/);
  assert.match(/** @type {any} */ (compteCharge({ categorie: 'Prêt', objet: 'Intérêts', ligne: 242 }, 'Arles', PLAN, REGLES)).erreur, /ligne 294 .*ligne 242/);
  assert.deepEqual(compteCharge({ categorie: 'Impôts', objet: 'CFE 2026', ligne: 244 }, 'Arles', PLAN, REGLES), { compte: '635100', lib: 'CFE' });
  const ch = chiffres2026();
  ch.biens[0].lignesCharges.push({ date: '2026-03-01', categorie: 'Voyage', fournisseur: 'SNCF', objet: 'billet', montant: 1000, deductible: 1000, traitement: 'Charge', ligne: 242 });
  const e = ecrituresLMNP({ ch, amortissements: AMORT, an: 2026, reglesLigne: REGLES });
  assert.ok(e.erreurs.some((x) => /Voyage/.test(x)));
  assert.equal(e.ecritures.some((x) => /SNCF/.test(x.lib)), false);
});

test('dates : mois seul = dernier jour du mois (dit), année en cours arrêtée au dernier mois clos', () => {
  assert.deepEqual(dateEcriture('2026-02', 2026), { date: '2026-02-28', complete: false });
  assert.deepEqual(dateEcriture('07/12/2026', 2026), { date: '2026-12-07', complete: true });
  assert.equal(dateEcriture('n’importe', 2026), null);
  const e = ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, ouverture: FEC25, reglesLigne: REGLES, jusqua: '2026-11-30' });
  assert.ok(e.ecritures.every((x) => x.date <= '2026-11-30'));
  assert.ok(e.points.some((p) => /après le 30\/11\/2026 : pas encore/.test(p)));
  assert.ok(e.points.some((p) => /sans jour/.test(p)));
  assert.equal(e.controles.length, 2, 'année partielle : seuls les contrôles d’équilibre');
  assert.ok(e.controles.every((c) => c.ok));
});

test('grand livre et balance : totaux égaux, soldes progressifs, CSV « ; »', () => {
  const e = ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, ouverture: FEC25, reglesLigne: REGLES });
  const gl = grandLivre(e.ecritures), b = balance(e.ecritures);
  assert.equal(b.total.equilibre, true); assert.equal(b.total.debit, e.totaux.debit);
  for (const c of gl) assert.equal(c.lignes[c.lignes.length - 1].solde, c.solde);
  assert.equal(b.comptes.reduce((s, c) => s + c.solde, 0), 0);
  assert.match(csvBalance(b), /^﻿Compte;Libellé;Débit;Crédit/);
  assert.match(csvGrandLivre(gl), /706100;LOYERS ARLES;/);
});

test('comparaison FEC compte par compte : égal, expliqué (config), à expliquer ; pas de FEC du cabinet = pas de document', () => {
  const r = comparerFEC(FEC25, FEC25, { an: 2025 });
  assert.equal(r.resume.aExpliquer, 0); assert.equal(r.resume.egaux, Object.keys(FEC25.comptes).length);
  const nous = JSON.parse(JSON.stringify(FEC25));
  nous.comptes['606100'].debit += 1000; nous.comptes['108000'].credit += 1000;
  nous.comptes['164100'].debit += 500; nous.comptes['108000'].credit += 500;
  const a = comparerFEC(nous, FEC25, { an: 2025 });
  assert.equal(a.lignes.find((l) => l.compte === '606100').etat, 'a_expliquer');
  assert.equal(a.lignes.find((l) => l.compte === '606100').ecart, 1000);
  assert.equal(a.lignes.find((l) => l.compte === '164100').etat, 'explique', 'règle nonTenus : capital des emprunts');
  assert.equal(a.lignes.find((l) => l.compte === '108000').etat, 'explique', 'contrepartie = somme exacte des autres écarts');
  const plan = { ...PLAN, ecartsExpliques: { 2025: { 606100: { ecart: 10, raison: 'facture EDF passée deux fois', source: 'test' } } } };
  const b = comparerFEC(nous, FEC25, { an: 2025, plan });
  assert.equal(b.lignes.find((l) => l.compte === '606100').etat, 'explique'); assert.equal(b.resume.aExpliquer, 0);
  const faux = { ...PLAN, ecartsExpliques: { 2025: { 606100: { ecart: 9.99, raison: 'x' } } } };
  assert.equal(comparerFEC(nous, FEC25, { an: 2025, plan: faux }).lignes.find((l) => l.compte === '606100').etat, 'a_expliquer', 'au centime');
  const s = comparerFEC(nous, null, { an: 2026 });
  assert.equal(s.sansDocument, true); assert.match(s.message, /Pas de document du cabinet à comparer/);
});

test('2042 C PRO produite ↔ déclaration corrective 2025 (5NA 0, 5GE 14 219, 5GF 7 718)', () => {
  const liasse = { d2042: { '5NA': 0, '5NY': 0 } };
  const ch = { fiscal: { deficitsParAn: { debut: [{ an: 2019, montant: 1421900 }, { an: 2020, montant: 771800 }] } } };
  const c = cases2042(liasse, ch, 2025);
  assert.deepEqual(c, { '5NA': 0, '5NY': 0, '5GE': 14219, '5GF': 7718 });
  const r = comparer2042(c, PERSO.annee2025.cases2042);
  assert.equal(r.resume.aExpliquer, 0, JSON.stringify(r.lignes.filter((l) => l.etat !== 'egal')));
  assert.match(r.lignes.find((l) => l.case === '5GE').source, /corrective/);
  const k = comparer2042({ ...c, '5GF': 7841 }, PERSO.annee2025.cases2042);
  assert.equal(k.lignes.find((l) => l.case === '5GF').ecart, 123);
  assert.equal(comparer2042(c, null).sansDocument, true);
});

test('liasse produite ↔ liasse déposée (plaquette de config) ; année sans plaquette = pas de document', () => {
  const li = chiffres2026().liasse;
  const r = comparerLiasse(li, { 2026: { source: 'test', b: { 218: Math.round(li.b[218] / 100), 310: Math.round(li.b[310] / 100) + 5 } } }, 2026);
  assert.equal(r.resume.egaux, 1); assert.equal(r.resume.aExpliquer, 1);
  assert.equal(comparerLiasse(li, {}, 2026).sansDocument, true);
  assert.match(texteLiasse(li, 2026), /2033-C[\s\S]*Mobilier[\s\S]*39 C par bien[\s\S]*Courbevoie/);
});

test('statut : année finie = définitives ; année en cours = provisoires jusqu’à fin du dernier mois clos', () => {
  assert.equal(statutPieces(2025, '2026-12-09').texte, 'définitives');
  const s = statutPieces(2026, '2026-12-09');
  assert.equal(s.texte, 'provisoires, jusqu’à fin novembre'); assert.equal(s.jusqua, '2026-11-30');
  assert.equal(statutPieces(2027, '2027-01-15').aucune, true);
  const p = piecesAnnee(2025, '2026-12-09');
  assert.deepEqual(p.liens.map((x) => x.id), ['fec', 'grandlivre', 'balance', 'liasse', 'amortissements', '2042', 'dossier']);
  assert.ok(p.liens.every((x) => x.lien.startsWith('/api/compta-etat?s=lmnp&an=2025&vue=piece&doc=')));
});

test('dossier complet : PDF lisible ; comparaison 2026 sans FEC du cabinet = pas de document', () => {
  const ch = chiffres2026();
  const p = construirePieces({ ch, amortissements: AMORT, an: 2026, auj: '2026-12-09', fecPrec: FEC25, fecAn: null, reglesLigne: REGLES, plaquettes: LMNP.plaquettes, c2042: null });
  assert.equal(p.comparaison.fec.sansDocument, true); assert.equal(p.comparaison.liasse.sansDocument, true); assert.equal(p.comparaison.d2042.sansDocument, true);
  assert.equal(p.statut.texte, 'provisoires, jusqu’à fin novembre');
  assert.equal(verifierPDF(pdfDepuisLignes(lignesDossier(p))).ok, true);
});

test('opPiece : FEC téléchargé en pièce jointe, comparaison en JSON, pièce inconnue refusée', async () => {
  const ch = chiffres2026();
  const deps = { at: 'j', auj: '2027-02-01', lmnp: { aujourdhuiParis: () => '2027-02-01', registreChemin: () => 'r.xlsx' }, chiffres: async () => ch, onglet: async () => AMORT,
    fecs: { fecPrec: FEC25, fecAn: null }, config: { LMNP: { ...LMNP, anneesCloses: {} }, PERSO: {} } };
  const res = { h: {}, statusCode: 0, corps: null, setHeader(k, v) { this.h[k] = v; }, end(x) { this.corps = x; } };
  const envoye = [];
  const send = (/** @type {any} */ r, /** @type {number} */ c, /** @type {any} */ o) => { envoye.push([c, o]); return o; };
  await opPiece('lmnp', new URLSearchParams('an=2026&doc=fec'), res, send, deps);
  assert.equal(res.statusCode, 200); assert.match(res.h['Content-Disposition'], /FEC-LMNP-2026\.txt/);
  assert.deepEqual(parseFEC(res.corps).erreurs, []);
  await opPiece('lmnp', new URLSearchParams('an=2026&doc=comparaison'), res, send, deps);
  assert.equal(envoye[0][0], 200); assert.equal(envoye[0][1].comparaison.fec.sansDocument, true);
  await opPiece('lmnp', new URLSearchParams('an=2026&doc=x'), res, send, deps);
  assert.equal(envoye[1][0], 400);
});

// D66 : la liasse corrigée du cabinet remplace celle d'origine pour la comparaison (version définitive déposée)
test('D66 : plaquettesDefinitives prend la liasse corrigée, cases vides = 0', async () => {
  const { plaquettesDefinitives } = await import('../api/_lmnp_pieces.js');
  const r = plaquettesDefinitives({ plaquettes: { 2024: { b: { 218: 1 } }, 2025: { b: { 218: 88955 } } },
    plaquettesCorrigees: { _note: 'x', 2025: { fichier: 'd/liasse.pdf', luLe: '2026-12-09', a: { 120: 5 }, b: { 218: 66435 }, vides: ['352'], c: { brutFin: 7, amortFin: 8, dotation: 9 }, d: { neant: true } } } });
  assert.equal(r['2024'].b['218'], 1);
  assert.equal(r['2025'].b['218'], 66435);
  assert.equal(r['2025'].b['352'], 0);
  assert.deepEqual(r['2025'].c, { brutFin: 7, amortFin: 8 });
  assert.equal(r['2025'].d, undefined);
  assert.match(r['2025'].source, /corrigée.*liasse\.pdf.*2026-12-09/);
});
