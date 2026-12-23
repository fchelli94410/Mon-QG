// D66 (09/12/2026) : pièces comptables de la location meublée produites par l'appli à partir du registre, puis comparées aux
// documents du cabinet. Vraies données : registre 2026 (tests/registre-2026.json), FEC 2025 du cabinet (tests/donnees/lmnp-fec-2025.txt).
import test from 'node:test';
import { donnee, testDonnees } from './donnees-lues.js';
const testD = testDonnees('lmnp-fec-2025.txt');
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculerChiffres, liasseLMNP } from '../api/_lmnp.js';
import { parseFEC, reglesFEC } from '../api/_fec.js';
import { LMNP, PERSO } from '../api/_config.js';
import { ecrituresLMNP, fecLMNP, grandLivre, balance, csvBalance, csvGrandLivre, comparerFEC, comparer2042, cases2042, comparerLiasse,
  compteCharge, nomFEC, statutPieces, piecesAnnee, construirePieces, lignesDossier, texteLiasse, dateEcriture, PLAN, opPiece,
  plaquettesDefinitives, comparerGrandLivre, points2042, texte2042, resumeComparaison, expliquerLiasseParFEC, expliquerGLParFEC } from '../api/_lmnp_pieces.js';
import { pdfDepuisLignes, verifierPDF } from '../api/_export_pdf.js';
import { testVraisLmnp, testVraisPerso } from './aide-reglages-prives.js';

const REG = JSON.parse(readFileSync(new URL('./registre-2026.json', import.meta.url), 'utf8'));
const obj = (/** @type {any[][]} */ v) => { const [h, ...l] = v; return l.map((x) => Object.fromEntries(h.map((c, k) => [c, x[k]]))); };
const FEC25 = parseFEC(donnee('lmnp-fec-2025.txt'));
const REGLES = reglesFEC(LMNP.biens, LMNP.fecComptes).charges;
const chiffres2026 = () => {
  const ch = calculerChiffres({ charges: obj(REG.Charges), recettes: obj(REG.Recettes), amortissements: obj(REG.Amortissements), reports: obj(REG.Reports), an: 2026 });
  return { ...ch, liasse: liasseLMNP(ch, { immobilisations: obj(REG.Immobilisations), bilan: obj(REG['Bilan N-1']) }) };
};
const AMORT = obj(REG.Amortissements);

testD('écritures 2026 (toute l’année) : partie double équilibrée, mêmes totaux que le moteur, aucun compte inventé', () => {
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
    ...Object.values(PLAN.immobilisations).flatMap((c) => Object.values(c).flatMap((x) => [x.compte, x.amort])), ...Object.keys(FEC25.comptes),
    // résultat N-1 repris en à-nouveau avant affectation (lot A51m), soldé par l'écriture AFF
    '120000', '129000']);
  for (const x of e.ecritures) for (const l of x.lignes) assert.ok(connus.has(l.compte), l.compte);
  // achat à amortir de Courbevoie (chauffe-eau…) : agencements Courbevoie
  assert.ok(e.ecritures.some((x) => x.journal === 'AC' && x.lignes.some((l) => l.compte === '218120' && l.debit === 339955)));
  // intérêts d'emprunt en 661100, assurance emprunteur en 616110
  assert.ok(e.ecritures.some((x) => /Intérêts prêt 2026/.test(x.lib) && x.lignes[0].compte === '661100'));
  assert.ok(e.ecritures.some((x) => /Assurance emprunteur/.test(x.lib) && x.lignes[0].compte === '616110'));
});

testD('à-nouveaux 2026 = soldes de clôture du FEC 2025 du cabinet, résultat 2025 au compte de l’exploitant', () => {
  const e = ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, ouverture: FEC25, reglesLigne: REGLES });
  const an = e.ecritures.find((x) => x.journal === 'AN');
  assert.equal(an.date, '2026-01-01');
  // lot A51m : à-nouveau avant répartition (résultat en 120 / 129), puis écriture d'affectation OD AFF2025 du 01/01 : le 108 est lu sur les deux
  const aff = e.ecritures.find((x) => x.piece === 'AFF2025');
  assert.ok(aff && aff.journal === 'OD' && aff.date === '2026-01-01', 'écriture d’affectation du résultat 2025 au 01/01/2026');
  const sur = (/** @type {any[]} */ E, /** @type {string} */ c) => E.flatMap((x) => x.lignes).filter((l) => l.compte === c).reduce((t, l) => t + l.debit - l.credit, 0);
  const s = (/** @type {string} */ c) => sur([an, aff], c);
  assert.equal(s('213000'), 7413000); assert.equal(s('281300'), -1535727);
  const c = FEC25.comptes['108000'];
  assert.equal(s('108000'), c.debit - c.credit + (FEC25.resultatComptable > 0 ? -1 : 1) * Math.abs(FEC25.resultatComptable), 'perte 2025 au débit du compte de l’exploitant');
  assert.equal(sur([an], '108000'), c.debit - c.credit, 'à-nouveau : 108 tel qu’à la clôture, avant affectation');
  assert.equal(s('120000') + s('129000'), 0, 'résultat 2025 soldé par l’affectation');
  assert.equal(an.lignes.some((l) => /^[67]/.test(l.compte)), false);
  assert.match(ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, reglesLigne: REGLES }).points.join(' '), /À-nouveaux non passés : FEC 2025/);
});

testD('FEC produit : 18 colonnes, relu par parseFEC sans anomalie, équilibré ; nom SIREN si connu', () => {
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

testD('dates : mois seul = dernier jour du mois (dit), année en cours arrêtée au dernier mois clos', () => {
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

testD('grand livre et balance : totaux égaux, soldes progressifs, CSV « ; »', () => {
  const e = ecrituresLMNP({ ch: chiffres2026(), amortissements: AMORT, an: 2026, ouverture: FEC25, reglesLigne: REGLES });
  const gl = grandLivre(e.ecritures), b = balance(e.ecritures);
  assert.equal(b.total.equilibre, true); assert.equal(b.total.debit, e.totaux.debit);
  for (const c of gl) assert.equal(c.lignes[c.lignes.length - 1].solde, c.solde);
  assert.equal(b.comptes.reduce((s, c) => s + c.solde, 0), 0);
  assert.match(csvBalance(b), /^﻿Compte;Libellé;Débit;Crédit/);
  assert.match(csvGrandLivre(gl), /706100;LOYERS ARLES;/);
});

testD('comparaison FEC compte par compte : égal, expliqué (config), à expliquer ; pas de FEC du cabinet = pas de document', () => {
  const r = comparerFEC(FEC25, FEC25, { an: 2025 });
  assert.equal(r.resume.aExpliquer, 0); assert.equal(r.resume.egaux, Object.keys(FEC25.comptes).length);
  const nous = JSON.parse(JSON.stringify(FEC25));
  nous.comptes['606100'].debit += 1000; nous.comptes['108000'].credit += 1000;
  nous.comptes['164100'].debit += 500; nous.comptes['108000'].credit += 500;
  const a = comparerFEC(nous, FEC25, { an: 2025 });
  assert.equal(a.lignes.find((l) => l.compte === '606100').etat, 'a_expliquer');
  assert.equal(a.lignes.find((l) => l.compte === '606100').ecart, 1000);
  // relecture du lot D66 (M1) : compte non tenu par le registre = « non comparé », jamais « expliqué » (avant : expliqué sans borne) ;
  // 108 = contrepartie : expliqué seulement s'il porte exactement les écarts des non tenus et des expliqués (ici 606100 ne l'est pas)
  assert.equal(a.lignes.find((l) => l.compte === '164100').etat, 'non_compare', 'règle nonTenus : capital des emprunts, non comparé');
  assert.equal(a.lignes.find((l) => l.compte === '108000').etat, 'a_expliquer', '108 porte aussi l’écart non expliqué de 606100');
  assert.equal(a.resume.nonCompares, 1); assert.equal(a.resume.expliques, 0); assert.equal(a.resume.aExpliquer, 2);
  const plan = { ...PLAN, ecartsExpliques: { 2025: { 606100: { ecart: 10, raison: 'facture EDF passée deux fois', source: 'test' } } } };
  const b = comparerFEC(nous, FEC25, { an: 2025, plan });
  assert.equal(b.lignes.find((l) => l.compte === '606100').etat, 'explique'); assert.equal(b.resume.aExpliquer, 0);
  assert.equal(b.lignes.find((l) => l.compte === '108000').etat, 'explique', '108 = −(non tenus + expliqués) au centime');
  assert.match(b.lignes.find((l) => l.compte === '108000').raison, /contrepartie.*5,00 €.*10,00 €/);
  const faux = { ...PLAN, ecartsExpliques: { 2025: { 606100: { ecart: 9.99, raison: 'x' } } } };
  assert.equal(comparerFEC(nous, FEC25, { an: 2025, plan: faux }).lignes.find((l) => l.compte === '606100').etat, 'a_expliquer', 'au centime');
  const s = comparerFEC(nous, null, { an: 2026 });
  assert.equal(s.sansDocument, true); assert.match(s.message, /Pas de document du cabinet à comparer/);
});

testVraisPerso('2042 C PRO produite ↔ déclaration corrective 2025 (5NA 0, 5GE 14 219, 5GF 7 718)', () => {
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

testD('dossier complet : PDF lisible ; comparaison 2026 sans FEC du cabinet = pas de document', () => {
  const ch = chiffres2026();
  const p = construirePieces({ ch, amortissements: AMORT, an: 2026, auj: '2026-12-09', fecPrec: FEC25, fecAn: null, reglesLigne: REGLES, plaquettes: LMNP.plaquettes, c2042: null });
  assert.equal(p.comparaison.fec.sansDocument, true); assert.equal(p.comparaison.liasse.sansDocument, true); assert.equal(p.comparaison.d2042.sansDocument, true);
  assert.equal(p.statut.texte, 'provisoires, jusqu’à fin novembre');
  assert.equal(verifierPDF(pdfDepuisLignes(lignesDossier(p))).ok, true);
});

testD('opPiece : FEC téléchargé en pièce jointe, comparaison en JSON, pièce inconnue refusée', async () => {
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
  assert.deepEqual(r['2025'].c, { brutFin: 7, amortFin: 8, dotation: 9 }, 'relecture D66 (M4) : la dotation de la 2033-C est comparée aussi');
  assert.equal(r['2025'].d, undefined);
  assert.match(r['2025'].source, /corrigée.*liasse\.pdf.*2026-12-09/);
});

// ——— Relecture indépendante du lot D66 ———
testD('M1 : 99 999 € injectés sur 164100 / 108000 : 164 « non comparé » (compté à part), 108 expliqué seulement comme contrepartie exacte', () => {
  const nous = JSON.parse(JSON.stringify(FEC25));
  nous.comptes['164100'].debit += 9999900; nous.comptes['108000'].credit += 9999900;
  const r = comparerFEC(nous, FEC25, { an: 2025 });
  const l164 = r.lignes.find((l) => l.compte === '164100'), l108 = r.lignes.find((l) => l.compte === '108000');
  assert.equal(l164.etat, 'non_compare'); assert.match(l164.raison, /non tenu par le registre/);
  assert.equal(l108.etat, 'explique'); assert.equal(r.resume.nonCompares, 1); assert.equal(r.resume.expliques, 1);
  // même injection, mais le 108 ne porte pas la contrepartie (elle est passée sur 606100) : 108 n'a pas d'écart, 606100 est à expliquer
  const autre = JSON.parse(JSON.stringify(FEC25));
  autre.comptes['164100'].debit += 9999900; autre.comptes['606100'].credit += 9999900;
  const a = comparerFEC(autre, FEC25, { an: 2025 });
  assert.equal(a.lignes.find((l) => l.compte === '164100').etat, 'non_compare');
  assert.equal(a.lignes.find((l) => l.compte === '606100').etat, 'a_expliquer');
  // 108 avec un écart qui n'est PAS celui des non tenus (99 999 € sur 164100, 100 € de plus sur 108000) : à expliquer
  const faux = JSON.parse(JSON.stringify(nous));
  faux.comptes['108000'].credit += 10000; faux.comptes['512000'] = { lib: 'BANQUE', debit: 10000, credit: 0 };
  const f = comparerFEC(faux, FEC25, { an: 2025 });
  assert.equal(f.lignes.find((l) => l.compte === '108000').etat, 'a_expliquer');
  assert.equal(f.lignes.find((l) => l.compte === '164100').etat, 'non_compare');
});

test('M4 : liasse corrigée : état 39 C (B, C, H) et dotation (2033-C) comparés à ceux produits par l’appli', () => {
  const li = chiffres2026().liasse;
  const e = (/** @type {number} */ c) => Math.round(c / 100);
  const plaq = { 2026: { source: 'test', c: { dotation: e(li.c.dotations) }, e39C: { B: e(li.e39.total.B), C: e(li.e39.total.C) + 7, H: e(li.e39.total.H) } } };
  const r = comparerLiasse(li, plaq, 2026);
  assert.deepEqual(r.lignes.map((l) => [l.case, l.etat]), [['c.dotation', 'egal'], ['e39C.B', 'egal'], ['e39C.C', 'a_expliquer'], ['e39C.H', 'egal']]);
  assert.equal(r.lignes.find((l) => l.case === 'e39C.C').ecart, li.e39.total.C - (e(li.e39.total.C) + 7) * 100, 'écart en centimes (config en euros)');
  // plaquettesDefinitives garde e39C et la dotation de la liasse corrigée
  const d = plaquettesDefinitives({ plaquettesCorrigees: { 2025: { fichier: 'x.pdf', b: {}, c: { brutFin: 1, amortFin: 2, dotation: 29926 }, e39C: { B: 13292, C: 10069, H: 23361 } } } });
  assert.deepEqual(d['2025'].c, { brutFin: 1, amortFin: 2, dotation: 29926 });
  assert.deepEqual(d['2025'].e39C, { B: 13292, C: 10069, H: 23361 });
  const vraie = plaquettesDefinitives(LMNP)['2025'];
  assert.deepEqual(vraie.e39C, LMNP.plaquettesCorrigees['2025'].e39C); assert.equal(vraie.c.dotation, LMNP.plaquettesCorrigees['2025'].c.dotation);
});

testD('M4 : grand livre produit ↔ grand livre « après modifs » du cabinet, compte par compte ; sans grand livre = pas de document', () => {
  const ch = chiffres2026();
  const p = construirePieces({ ch, amortissements: AMORT, an: 2026, auj: '2027-02-01', fecPrec: FEC25, reglesLigne: REGLES });
  assert.equal(p.comparaison.grandlivre.sansDocument, true);
  const bal = balance(p.ecritures.ecritures);
  const m = (/** @type {number} */ x) => { const [e, d] = (x / 100).toFixed(2).split('.'); return `${e.replace(/\B(?=(\d{3})+$)/g, '.')},${d}`; };
  const ligne = (/** @type {any} */ c) => `Compte ${c.num} ${c.lib}\nTotal compte ${c.num} ${m(c.debit)} ${m(c.credit)}`;
  const texte = bal.comptes.map(ligne).join('\n');
  const glCab = { texte, nom: 'Grand livre 2026 après modifs.pdf' };
  const r = comparerGrandLivre(p.fec.relu, glCab, { an: 2026 });
  assert.equal(r.resume.aExpliquer, 0, JSON.stringify(r.lignes.filter((l) => l.etat !== 'egal').slice(0, 3)));
  assert.equal(r.resume.egaux, bal.comptes.length); assert.match(r.document, /après modifs/);
  const k = bal.comptes.find((c) => c.num === '213000') || bal.comptes[0];
  const r2 = comparerGrandLivre(p.fec.relu, { texte: texte.replace(ligne(k), ligne({ ...k, debit: k.debit + 100 })), nom: 'gl' }, { an: 2026 });
  assert.equal(r2.lignes.find((l) => l.compte === k.num).ecart, -100);
  const p2 = construirePieces({ ch, amortissements: AMORT, an: 2026, auj: '2027-02-01', fecPrec: FEC25, reglesLigne: REGLES, glCabinet: glCab });
  assert.equal(p2.comparaison.grandlivre.resume.aExpliquer, 0);
  assert.match(resumeComparaison(p2.comparaison).join(' | '), /Grand livre : \d+ comptes égaux/);
  assert.equal(comparerGrandLivre(p.fec.relu, { nonLu: true, erreur: 'x' }, { an: 2026 }).sansDocument, true);
});

test('M5 : déficit sans année d’origine : jamais perdu en silence dans la 2042 produite (point « à vérifier »)', () => {
  const liasse = { d2042: { '5NA': 0, '5NY': 0 } };
  const ch = { fiscal: { deficitsParAn: { debut: [{ an: 2019, montant: 1421900 }, { an: null, montant: 50000 }] } } };
  assert.deepEqual(cases2042(liasse, ch, 2025), { '5NA': 0, '5NY': 0, '5GE': 14219 });
  const pts = points2042(ch);
  assert.deepEqual(pts, ['Déficit de 500 € sans année d’origine : case inconnue, à vérifier']);
  assert.match(texte2042(cases2042(liasse, ch, 2025), 2025, '', pts), /Déficit de 500 € sans année d’origine : case inconnue, à vérifier/);
  assert.deepEqual(points2042({ fiscal: { deficitsParAn: { debut: [{ an: 2019, montant: 1 }] } } }), []);
});

test('F5 : panne pendant la production : message générique au client, détail (chemin) seulement dans le journal du serveur', async () => {
  const envoye = [];
  const send = (/** @type {any} */ r, /** @type {number} */ c, /** @type {any} */ o) => { envoye.push([c, o]); return o; };
  const avant = console.warn; const vus = []; console.warn = (...a) => { vus.push(a.join(' ')); };
  try {
    await opPiece('lmnp', new URLSearchParams('an=2026&doc=comparaison'), {}, send, { at: 'j', auj: '2027-02-01', lmnp: { aujourdhuiParis: () => '2027-02-01' },
      chiffres: async () => { throw new Error('ENOENT /drives/x/root:/03 - Finances personnelles/registre.xlsx'); }, config: { LMNP: { ...LMNP, anneesCloses: {} }, PERSO: {} } });
  } finally { console.warn = avant; }
  assert.equal(envoye[0][0], 500);
  assert.doesNotMatch(JSON.stringify(envoye[0][1]), /Finances|drives|registre\.xlsx/);
  assert.match(envoye[0][1].erreur, /réessayer/);
  assert.ok(vus.some((x) => /registre\.xlsx/.test(x)), 'détail gardé dans le journal du serveur');
});

testVraisLmnp('M3 : recoupement L2 sur la liasse CORRIGÉE (référence D68) ; la liasse d’origine reste lisible dans la config', async () => {
  const { recoupementsLMNP } = await import('../api/_lmnp_recoupements.js');
  const ch = chiffres2026(), li = ch.liasse;
  const e = (/** @type {number} */ c) => Math.round(c / 100);
  const cfg = { ...LMNP, plaquettes: { 2026: { source: 'origine', b: { 218: e(li.b[218]) + 500 } } }, plaquettesCorrigees: { 2026: { fichier: 'corrigee.pdf', b: { 218: e(li.b[218]) } } } };
  const l2 = recoupementsLMNP({ an: 2026, ch, liasse: li, cfg }).filter((x) => x.exigence === 'L2');
  assert.deepEqual(l2.map((x) => [x.case, x.etat]), [['b.218', 'ok']], 'comparé à la liasse corrigée, pas à l’origine (écart 500 €)');
  assert.equal(LMNP.plaquettes['2025'].b['310'], 14096, 'liasse d’origine 2025 toujours lisible en config (tests/lmnp.mjs)');
});

// D70 (Franck 09/12 : « pour les centimes on réfléchit comme un expert-comptable ») : liasse en euros arrondis, petit écart d'arrondi = égal
test('D70 : écart d’arrondi de la liasse (≤ arrondiLiasse.euros) = égal ; au-delà = écart', async () => {
  const { recouperPlaquette } = await import('../api/_lmnp_recoupements.js');
  const { COMMUN } = await import('../api/_config.js');
  const tol = COMMUN.arrondiLiasse.euros;
  assert.ok(Number.isFinite(tol) && tol >= 1);
  const liasse = { b: { 218: 6643500 + tol * 100, 242: 3603500 + (tol + 1) * 100 } };
  const r = recouperPlaquette(2025, liasse, { 2025: { b: { 218: 66435, 242: 36035 } } });
  assert.equal(r.find((x) => x.case === 'b.218').etat, 'ok');
  assert.match(r.find((x) => x.case === 'b.218').nom, /arrondi/);
  assert.equal(r.find((x) => x.case === 'b.242').etat, 'ecart');
});

// 2e relecture D66 (G-a) : compte du grand livre du cabinet illisible → jamais « cabinet 0 », non comparé ; 108 non vérifiable
test('G-a : compte illisible du grand livre du cabinet = non comparé, sans montant', async () => {
  const P = await import('../api/_lmnp_pieces.js');
  const produit = { comptes: { 706000: { lib: 'LOYERS', debit: 0, credit: 100000 }, 108000: { lib: 'EXPLOITANT', debit: 100000, credit: 0 } } };
  const texte = 'Compte 706000 LOYERS\nTotal compte 706000 1 000,00\nCompte 108000 EXPLOITANT\nTotal compte 108000 1 000,00 0,00\n';
  const r = P.comparerGrandLivre(produit, { texte, nom: 'gl' }, { an: 2025 });
  const l706 = r.lignes.find((/** @type {any} */ l) => l.compte === '706000');
  assert.ok(l706, JSON.stringify(r));
  assert.equal(l706.cabinet, null);
  assert.equal(l706.ecart, null);
  assert.equal(l706.etat, 'non_compare');
  assert.ok(r.erreurs.some((/** @type {string} */ e) => /706000/.test(e)));
});

// D74 (09/12/2026, Franck « il ne doit plus y avoir d'écarts ») : tests écrits avant le code.
testD('D74 : sans FEC de l’an dernier, les à-nouveaux sont repris du journal AN du FEC de l’année du cabinet (soldes d’ouverture lus)', () => {
  const ch = chiffres2026();
  const e = ecrituresLMNP({ ch, amortissements: AMORT, an: 2025, ouverture: null, ouvertureAN: FEC25, reglesLigne: REGLES });
  const an = e.ecritures.find((x) => x.journal === 'AN');
  assert.ok(an, 'écriture d’à-nouveaux passée');
  assert.match(an.lib, /journal AN du FEC 2025 du cabinet/);
  const sol = (c) => an.lignes.filter((l) => l.compte === c).reduce((s, l) => s + l.debit - l.credit, 0);
  const o = (c) => FEC25.comptes[c].ouverture.debit - FEC25.comptes[c].ouverture.credit;
  for (const c of ['211000', '213400', '281300', '164100']) assert.equal(sol(c), o(c), c);
  // résultat de l'an dernier (120 du journal AN) affecté au compte de l'exploitant : 108 + 120 ensemble
  assert.equal(sol('108000') + sol('120000'), o('108000') + (FEC25.comptes['120000'] ? o('120000') : 0));
  assert.ok(!e.points.some((p) => /À-nouveaux non passés/.test(p)));
  // FEC de l'an dernier présent : il reste la source (soldes de clôture N-1)
  const e2 = ecrituresLMNP({ ch, amortissements: AMORT, an: 2026, ouverture: FEC25, ouvertureAN: FEC25, reglesLigne: REGLES });
  assert.match(e2.ecritures.find((x) => x.journal === 'AN').lib, /soldes du FEC 2025/);
});

testVraisLmnp('D74 : déficit du registre sans année, réparti par année d’origine lue (config deficitsParOrigine) : cases 5GE / 5GF ; total différent = rien réparti', () => {
  const liasse = { d2042: { '5NA': 0, '5NY': 0 } };
  const ch = { fiscal: { deficitsParAn: { debut: [{ an: null, montant: 2193700 }] } } };
  const orig = { repartition: { 2019: 14219, 2020: 7718 }, source: 'mail du cabinet' };
  const c = cases2042(liasse, ch, 2025, orig);
  assert.equal(c['5GE'], 14219); assert.equal(c['5GF'], 7718);
  assert.deepEqual(points2042(ch, orig), []);
  const faux = cases2042(liasse, ch, 2025, { repartition: { 2019: 100 }, source: 'x' });
  assert.equal(faux['5GE'], undefined);
  assert.equal(points2042(ch, { repartition: { 2019: 100 }, source: 'x' }).length, 1);
  assert.ok(LMNP.deficitsParOrigine && LMNP.deficitsParOrigine['2025'] && /Soubise|corrective/i.test(LMNP.deficitsParOrigine['2025'].source));
});

test('D74 : année close : écart d’un compte rapproché ligne à ligne avec les écritures du cabinet (version du cabinet retenue, chaque ligne nommée) ; année ouverte : à expliquer', () => {
  const nous = { comptes: { '614000': { lib: 'CHARGES', debit: 15000, credit: 0 }, '108000': { lib: 'EXPL', debit: 0, credit: 15000 } } };
  const cab = { comptes: { '614000': { lib: 'CHARGES', debit: 10000 + 3000 + 2500, credit: 0 }, '108000': { lib: 'EXPL', debit: 0, credit: 15000 } } };
  const ecritures = [{ journal: 'AC', lignes: [{ compte: '614000', debit: 10000, credit: 0 }] }, { journal: 'AC', lib: 'Appel travaux toiture', lignes: [{ compte: '614000', debit: 5000, credit: 0 }] }];
  const detailCabinet = [{ journal: 'AC', date: '20250101', compte: '614000', lib: 'ETC GESTION 1T2025', debit: 10000, credit: 0 },
    { journal: 'OD', date: '20251231', compte: '614000', lib: 'REAFFECT PART PRIVE', debit: 3000, credit: 0 }, { journal: 'OD', date: '20251231', compte: '614000', lib: 'AUTRE', debit: 2500, credit: 0 }];
  const r = comparerFEC(nous, cab, { an: 2025, close: true, ecritures, detailCabinet });
  const l = r.lignes.find((x) => x.compte === '614000');
  assert.equal(l.etat, 'explique');
  assert.match(l.raison, /version validée du cabinet retenue/i);
  assert.match(l.raison, /REAFFECT PART PRIVE/); assert.match(l.raison, /AUTRE/); assert.match(l.raison, /Appel travaux toiture/);
  const o = comparerFEC(nous, cab, { an: 2025, close: false, ecritures, detailCabinet });
  assert.equal(o.lignes.find((x) => x.compte === '614000').etat, 'a_expliquer');
  // D80 : plus de 6 lignes = regroupées par libellé (nombre de lignes et total) ; plus de 10 groupes = à expliquer, jamais « vert »
  const mk = (n, lib) => Array.from({ length: n }, (_, i) => ({ journal: 'OD', date: '20251231', compte: '614000', lib: lib(i), debit: 100 + i, credit: 0 }));
  const essai = (lignesCab) => comparerFEC({ comptes: { '614000': nous.comptes['614000'] } }, { comptes: { '614000': { lib: 'CHARGES', debit: 15000 + lignesCab.reduce((t, x) => t + x.debit, 0) - 5000, credit: 0 } } },
    { an: 2025, close: true, ecritures, detailCabinet: [detailCabinet[0], ...lignesCab] }).lignes.find((x) => x.compte === '614000');
  const g = essai(mk(12, () => 'Intérêts des emprunts PRET-A'));
  assert.equal(g.etat, 'explique'); assert.match(g.raison, /Intérêts des emprunts PRET-A \(12 lignes\) 12,66 €/); assert.match(g.source, /regroupées par libellé/);
  const d = essai(mk(14, (i) => `X${i}`));
  assert.equal(d.etat, 'explique', 'année close : version du cabinet retenue, toutes les lignes nommées'); for (let i = 0; i < 14; i++) assert.match(d.raison, new RegExp(`X${i} `));
  // contre-relecture (G1) : une partie de l'écart vient des à-nouveaux (non nommée) = à expliquer, jamais une trace partielle
  const cab3 = { comptes: { '614000': { lib: 'CHARGES', debit: 15500 + 320000, credit: 0 } } };
  const det3 = [...detailCabinet, { journal: 'AN', date: '20250101', compte: '614000', lib: 'AN', debit: 320000, credit: 0 }];
  const u = comparerFEC({ comptes: { '614000': nous.comptes['614000'] } }, cab3, { an: 2025, close: true, ecritures, detailCabinet: det3 });
  assert.equal(u.lignes.find((x) => x.compte === '614000').etat, 'a_expliquer');
});

test('D74 : année close : case de la liasse dont l’écart est celui des comptes du FEC rapprochés (même ligne) = expliquée ; sinon reste à expliquer', () => {
  const fec = { lignes: [{ compte: '614000', ecart: 8000, etat: 'explique' }, { compte: '615200', ecart: -2000, etat: 'explique' }, { compte: '706200', ecart: 3650, etat: 'explique' }, { compte: '661100', ecart: -100, etat: 'a_expliquer' }] };
  const li = { lignes: [{ case: 'b.242', ecart: 6000, etat: 'a_expliquer' }, { case: 'b.218', ecart: -3650, etat: 'a_expliquer' }, { case: 'b.294', ecart: -100, etat: 'a_expliquer' }, { case: 'b.244', ecart: 999, etat: 'a_expliquer' }, { case: 'a.120', ecart: null, nous: null, etat: 'a_expliquer' }], resume: {} };
  const r = expliquerLiasseParFEC(li, fec, [{ prefixe: '661', ligne: 294 }, { prefixe: '63', ligne: 244 }, { prefixe: '6', ligne: 242 }]);
  const e = (c) => r.lignes.find((x) => x.case === c).etat;
  assert.equal(e('b.242'), 'explique'); assert.equal(e('b.218'), 'explique');
  assert.equal(e('b.294'), 'a_expliquer', 'compte du FEC lui-même pas expliqué');
  assert.equal(e('b.244'), 'a_expliquer', 'aucun compte du FEC ne porte cet écart');
  assert.equal(e('a.120'), 'non_compare', 'case du bilan que le registre ne calcule pas');
  assert.equal(r.resume.expliques, 2);
  // relecture D74 (M4) : l'état 39 C n'est jamais expliqué par le FEC (dépend du plafond d'amortissement)
  const r39 = expliquerLiasseParFEC({ lignes: [{ case: 'e39C.C', ecart: -3650, etat: 'a_expliquer' }] }, { lignes: [{ compte: '706200', ecart: 3650, etat: 'explique' }] }, []);
  assert.equal(r39.lignes[0].etat, 'a_expliquer');
});

test('D75 : registre brut servi pour une année close seulement (copie du test bloquant)', async () => {
  const deps = { at: 'j', auj: '2026-12-09', lmnp: { aujourdhuiParis: () => '2026-12-09', registreChemin: (/** @type {number} */ a) => `r${a}.xlsx` },
    onglet: async (/** @type {any} */ _a, /** @type {string} */ _c, /** @type {string} */ o) => (o === 'Bilan N' ? [] : [{ o }]), config: { LMNP: { ...LMNP, anneesCloses: { 2025: '2026-05-29' } }, PERSO: {} } };
  const envoye = [];
  const send = (/** @type {any} */ r, /** @type {number} */ c, /** @type {any} */ o) => { envoye.push([c, o]); return o; };
  await opPiece('lmnp', new URLSearchParams('an=2025&doc=registre'), {}, send, deps);
  assert.equal(envoye[0][0], 200); assert.equal(envoye[0][1].registre, 'r2025.xlsx');
  assert.deepEqual(envoye[0][1].Amortissements, [{ o: 'Amortissements' }]); assert.deepEqual(envoye[0][1]['Bilan N'], []);
  // relecture (M8) : un onglet obligatoire non lu = erreur, jamais une copie incomplète
  const d2 = { ...deps, onglet: async (/** @type {any} */ _a, /** @type {string} */ _c, /** @type {string} */ o) => (o === 'Amortissements' ? Promise.reject(new Error('x')) : [{ o }]) };
  const e2 = []; await opPiece('lmnp', new URLSearchParams('an=2025&doc=registre'), {}, (/** @type {any} */ r, /** @type {number} */ c, /** @type {any} */ o) => { e2.push([c, o]); return o; }, d2);
  assert.equal(e2[0][0], 502); assert.match(e2[0][1].erreur, /Amortissements/);
  await opPiece('lmnp', new URLSearchParams('an=2026&doc=registre'), {}, send, deps);
  assert.equal(envoye[1][0], 409);
});


test('D80 : année close : case de la liasse que le registre ne calcule pas (nous null, sans écart chiffré) = non comparée', () => {
  const r = expliquerLiasseParFEC({ lignes: [{ case: 'b.312', nous: null, cabinet: 1000, ecart: null, etat: 'a_expliquer' }], resume: {} }, { lignes: [] }, []);
  assert.equal(r.lignes[0].etat, 'non_compare'); assert.match(r.lignes[0].raison, /ne calcule pas/); assert.equal(r.resume.nonCompares, 1);
});

test('D81 : année close : grand livre expliqué quand le FEC est égal au cabinet et que l’écart grand livre − FEC est relevé', () => {
  const fec = { lignes: [{ compte: '706500', etat: 'egal', ecart: 0 }, { compte: '706100', etat: 'egal', ecart: 0 }] };
  const gl = { lignes: [{ compte: '706500', etat: 'a_expliquer', ecart: -61847 }, { compte: '706100', etat: 'a_expliquer', ecart: -100 }], resume: {} };
  const r = expliquerGLParFEC(gl, fec, { '706500': { ecart: 618.47, raison: 'Cleerz février corrigé' } }, 2025);
  assert.equal(r.lignes[0].etat, 'explique'); assert.match(r.lignes[0].raison, /FEC identique au cabinet ; .*Cleerz février/);
  assert.equal(r.lignes[1].etat, 'a_expliquer', 'sans écart relevé, jamais vert');
  assert.equal(r.resume.aExpliquer, 1);
  // un écart relevé d'un autre montant n'explique rien
  assert.equal(expliquerGLParFEC(gl, fec, { '706500': { ecart: 600, raison: 'x' } }, 2025).lignes[0].etat, 'a_expliquer');
});

test('D83 : année close : 264 sans les intérêts, 270, brut des immobilisations et 39 C expliqués par les mêmes écarts ; sinon à expliquer', () => {
  const fec = { lignes: [{ compte: '614000', ecart: 72421, etat: 'explique' }, { compte: '635120', ecart: 88015, etat: 'explique' }, { compte: '661100', ecart: -157189, etat: 'explique' },
    { compte: '706200', ecart: 3650, etat: 'explique' }, { compte: '213400', ecart: -10546800, etat: 'explique' }, { compte: '211400', ecart: -3102000, etat: 'explique' }] };
  const L = (c, e, et = 'a_expliquer') => ({ case: c, nous: 1, cabinet: 1, ecart: e, etat: et });
  const li = { lignes: [L('b.264', 160436), L('b.270', -164151), L('b.318', 6917, 'egal'), L('e39C.C', 6917), L('e39C.H', 6917), L('c.brutFin', -13648800 + 30)], resume: {} };
  const r = expliquerLiasseParFEC(li, fec, [{ prefixe: '661', ligne: 294 }, { prefixe: '63', ligne: 244 }, { prefixe: '6', ligne: 242 }]);
  const e = Object.fromEntries(r.lignes.map((l) => [l.case, l]));
  assert.equal(e['b.264'].etat, 'explique'); assert.equal(e['b.270'].etat, 'explique'); assert.equal(e['c.brutFin'].etat, 'explique');
  // b.318 « égal » (écart 0) : 39 C avec un écart de 69,17 € n'est PAS expliqué
  assert.equal(e['e39C.C'].etat, 'a_expliquer'); assert.equal(e['e39C.H'].etat, 'a_expliquer');
  // b.318 déjà expliqué avec le même écart que celui attendu (charges + 69,17 → résultat − 69,17 → 318 + 69,17) : 39 C C et H expliqués
  const r3 = expliquerLiasseParFEC({ lignes: [{ case: 'b.318', ecart: 6917, etat: 'explique' }, L('e39C.C', 6917), L('e39C.H', 6917)] }, { lignes: [{ compte: '606100', ecart: 6917, etat: 'explique' }] }, [{ prefixe: '6', ligne: 242 }]);
  const e3 = Object.fromEntries(r3.lignes.map((l) => [l.case, l]));
  assert.equal(e3['e39C.C'].etat, 'explique'); assert.match(e3['e39C.C'].raison, /318/); assert.equal(e3['e39C.H'].etat, 'explique');
});

test('D83 (relecture) : 39 C H comparé à l’écart attendu de 318, jamais à C (tolérances non cumulées)', () => {
  const fec = { lignes: [{ compte: '606100', ecart: 6917, etat: 'explique' }] };
  const r = expliquerLiasseParFEC({ lignes: [{ case: 'b.318', ecart: 6917, etat: 'a_expliquer' }, { case: 'e39C.C', ecart: 6917 + 450, etat: 'a_expliquer' }, { case: 'e39C.H', ecart: 6917 + 900, etat: 'a_expliquer' }] }, fec, [{ prefixe: '6', ligne: 242 }]);
  const e = Object.fromEntries(r.lignes.map((l) => [l.case, l.etat]));
  assert.equal(e['e39C.C'], 'explique', 'C à 4,50 € près'); assert.equal(e['e39C.H'], 'a_expliquer', 'H à 9 € : jamais vert');
});
