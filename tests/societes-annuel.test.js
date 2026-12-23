// S1 (FEC conforme, contrôle local proche de Test Compta Demat), S5 (comptes annuels et projet de décision d'approbation
// et d'affectation), S7 (déclarations de TVA de FCI comparées aux écritures ; Chelsy non assujettie à confirmer au SIE).
// Écrit AVANT le code (06/12/2026). Config réelle (config/fci.json, config/chelsy.json) et cas limites ; sans réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FCI, CHELSY } from '../api/_config.js';
import { genererFEC } from '../api/_fec.js';
import { controleConformiteFEC, nomFichierFEC } from '../api/_fec_conformite.js';
import { comptesAnnuels, projetDecision, CONTROLES_REQUIS } from '../api/_comptes_annuels.js';
import { rapprocherTVA, declarationsTVA } from '../api/_tva_declarations.js';
import { suiviAnnuel, tachesAnnuelles } from '../api/_societes_annuel.js';
import { comptaTenue } from '../api/_ecritures.js';
import { liasseSociete } from '../api/_liasse_is.js';
import { donnee, nomsDonnees, testDonnees } from './donnees-lues.js';
import { testVraisSocietes } from './aide-reglages-prives.js';
const testD = testDonnees('releves-fci-2026/');

const E = (num, date, lignes, o = {}) => ({ journal: o.journal || 'OD', journalLib: 'Opérations diverses', num, date, piece: o.piece ?? `P-${num}`, lib: o.lib || 'Écriture', lignes });
const L = (compte, debit, credit) => ({ compte, compteLib: `Compte ${compte}`, debit, credit });
const bon = () => genererFEC([
  E('OD1', '2026-01-10', [L('627500', 1000, 0), L('512000', 0, 1000)]),
  E('OD2', '2026-02-10', [L('613000', 2500, 0), L('512000', 0, 2500)])
], { an: 2026 }).texte;
const echec = (r, id) => r.controles.find((c) => c.id === id && !c.ok);

// ---------- S1 ----------
test('S1 : FEC juste = tous les contrôles verts, nom de fichier SIREN + FEC + date de clôture, tâche Test Compta Demat jamais faite', () => {
  const r = controleConformiteFEC(bon(), { an: 2026, siren: '534399787' });
  for (const c of r.controles) assert.ok(c.ok, `${c.id} ${c.detail}`);
  assert.equal(r.ok, true);
  assert.equal(r.nomFichier, '534399787FEC20261231.txt');
  assert.equal(nomFichierFEC('534399787', 2026), '534399787FEC20261231.txt');
  assert.equal(r.tache.faite, false, 'le passage réel sur Test Compta Demat reste à Franck');
  assert.match(r.tache.titre, /Test Compta Demat/);
});

test('S1 : 18 colonnes dans l’ordre de l’art. A47 A-1, séparateur, encodage', () => {
  const t = bon();
  const inverse = t.replace('JournalCode\tJournalLib', 'JournalLib\tJournalCode');
  assert.ok(echec(controleConformiteFEC(inverse, { an: 2026, siren: '1' }), 'colonnes'), 'ordre des colonnes');
  const dixSept = t.split('\n').map((l) => l.split('\t').slice(0, 17).join('\t')).join('\n');
  assert.ok(echec(controleConformiteFEC(dixSept, { an: 2026, siren: '1' }), 'colonnes'));
  assert.ok(echec(controleConformiteFEC(t.replace(/\t/g, ';'), { an: 2026, siren: '1' }), 'separateur'), '« ; » refusé');
  assert.equal(controleConformiteFEC(t.replace(/\t/g, '|'), { an: 2026, siren: '534399787' }).ok, true, '« | » admis');
  // UTF-8 admis par Test Compta Demat : apostrophe typographique et BOM acceptés ; texte mal décodé ou caractère de contrôle refusés
  assert.equal(controleConformiteFEC(t.replace('Écriture', 'Écriture d’ouverture'), { an: 2026, siren: '534399787' }).ok, true, 'apostrophe ’ admise');
  assert.equal(controleConformiteFEC('\uFEFF' + t, { an: 2026, siren: '534399787' }).ok, true, 'BOM UTF-8 admis');
  assert.ok(echec(controleConformiteFEC(t.replace('Écriture', 'Ecriture \uFFFD'), { an: 2026, siren: '1' }), 'encodage'), 'caractère illisible');
  assert.ok(echec(controleConformiteFEC(t.replace('Écriture', 'Ecriture \u0007'), { an: 2026, siren: '1' }), 'encodage'), 'caractère de contrôle');
  assert.match(controleConformiteFEC(t, { an: 2026, siren: '1' }).controles.find((c) => c.id === 'encodage').nom, /Caractères lisibles/);
});

test('S1 : dates AAAAMMJJ, équilibre par écriture, numérotation continue', () => {
  const t = bon();
  assert.ok(echec(controleConformiteFEC(t.replace(/20260110/g, '2026-01-10'), { an: 2026, siren: '1' }), 'dates'));
  assert.ok(echec(controleConformiteFEC(t.replace(/20260110/g, '20260231'), { an: 2026, siren: '1' }), 'dates'), 'date qui n’existe pas');
  assert.ok(echec(controleConformiteFEC(t.replace(/20260110/g, '20250110'), { an: 2026, siren: '1' }), 'dates'), 'hors exercice');
  assert.ok(echec(controleConformiteFEC(t.replace('10,00\t0,00', '10,01\t0,00'), { an: 2026, siren: '1' }), 'equilibre'));
  assert.ok(echec(controleConformiteFEC(t.replace(/OD2/g, 'OD3'), { an: 2026, siren: '1' }), 'numerotation'), 'trou OD1 → OD3');
  const avantApres = genererFEC([E('OD1', '2026-03-10', [L('627500', 1, 0), L('512000', 0, 1)]), E('OD2', '2026-01-10', [L('627500', 1, 0), L('512000', 0, 1)])], { an: 2026 }).texte;
  assert.ok(echec(controleConformiteFEC(avantApres, { an: 2026, siren: '1' }), 'numerotation'), 'numéros dans l’ordre des dates');
  assert.ok(echec(controleConformiteFEC(t.replace('10,00\t0,00', '1 0,00\t0,00'), { an: 2026, siren: '1' }), 'montants'));
  const sansPiece = genererFEC([E('OD1', '2026-01-10', [L('627500', 1, 0), L('512000', 0, 1)], { piece: '' })], { an: 2026 }).texte;
  assert.ok(echec(controleConformiteFEC(sansPiece, { an: 2026, siren: '1' }), 'obligatoires'), 'PieceRef vide');
  assert.ok(echec(controleConformiteFEC(t, { an: 2026, siren: null }), 'nom'), 'SIREN inconnu : nom du fichier impossible');
});

test('S1 : EcritureLet et DateLet cohérents (les deux ou aucun, date valide et pas avant l’écriture, lettrage équilibré)', () => {
  const lignes = bon().split('\n');
  const lettrer = (i, code, date) => { const c = lignes[i].split('\t'); c[13] = code; c[14] = date; return c.join('\t'); };
  const avec = (a, b) => [lignes[0], a, b, ...lignes.slice(3)].join('\n');
  assert.ok(controleConformiteFEC(avec(lettrer(1, 'A', '20260115'), lignes[2]), { an: 2026, siren: '534399787' }).controles.find((c) => c.id === 'lettrage').ok === false, 'lettrage d’une seule ligne : déséquilibré');
  assert.ok(echec(controleConformiteFEC(avec(lettrer(1, 'A', ''), lignes[2]), { an: 2026, siren: '1' }), 'lettrage'), 'code sans date');
  assert.ok(echec(controleConformiteFEC(avec(lettrer(1, '', '20260115'), lignes[2]), { an: 2026, siren: '1' }), 'lettrage'), 'date sans code');
  assert.ok(echec(controleConformiteFEC(avec(lettrer(1, 'A', '20260105'), lignes[2]), { an: 2026, siren: '1' }), 'lettrage'), 'lettré avant d’être écrit');
  // 512000 au crédit (OD1) lettré avec 512000 au débit : FEC à 3 écritures
  const t = genererFEC([E('OD1', '2026-01-10', [L('411000', 500, 0), L('706000', 0, 500)]), E('OD2', '2026-01-20', [L('512000', 500, 0), L('411000', 0, 500)])], { an: 2026 }).texte.split('\n');
  const lt = (i) => { const c = t[i].split('\t'); c[13] = 'AA'; c[14] = '20260120'; return c.join('\t'); };
  const ok = [t[0], lt(1), t[2], t[3], lt(4), ...t.slice(5)].join('\n');
  assert.equal(controleConformiteFEC(ok, { an: 2026, siren: '534399787' }).controles.find((c) => c.id === 'lettrage').ok, true);
});

test('S1 : FEC 2026 de FCI et de Chelsy contrôlés ; tout échec bloque (erreur dans l’écran, jamais de vert)', async () => {
  for (const [op, cfg] of [['fci', FCI], ['chelsy', CHELSY]]) {
    const tenue = await comptaTenue(op, 2026);
    const r = liasseSociete(cfg, 2026, null, tenue);
    const s = await suiviAnnuel(op, cfg, 2026, { r, comptes: tenue.fec.comptes, lire: async () => ({}), aujourdhui: '2026-12-06' });
    assert.equal(typeof s.fec.ok, 'boolean');
    // numérotation continue depuis Mon QG (un numéro par journal, dans l'ordre des dates)
    assert.ok(s.fec.controles.find((c) => c.id === 'numerotation').ok, `${op} : numérotation`);
    assert.ok(s.fec.controles.find((c) => c.id === 'equilibre').ok, `${op} : équilibre`);
    if (!s.fec.ok) assert.ok(s.bloquants.some((b) => /FEC 2026 non conforme/.test(b)), `${op} : échec non bloquant`);
    assert.equal(s.taches.find((t) => /Test Compta Demat/.test(t.titre)).faite, false);
  }
  // SIREN de Chelsy (Kbis) dans la configuration : nom réglementaire du FEC ; SIREN retiré → nom impossible → bloquant
  const tenue = await comptaTenue('chelsy', 2026);
  const r = liasseSociete(CHELSY, 2026, null, tenue);
  const s = await suiviAnnuel('chelsy', CHELSY, 2026, { r, comptes: tenue.fec.comptes, lire: async () => ({}), aujourdhui: '2026-12-06' });
  assert.equal(s.fec.nomFichier, '535049019FEC20261231.txt');
  const sans = await suiviAnnuel('chelsy', { ...CHELSY, identite: { ...CHELSY.identite, siren: null } }, 2026, { r, comptes: tenue.fec.comptes, lire: async () => ({}), aujourdhui: '2026-12-06' });
  assert.equal(sans.fec.ok, false);
  assert.ok(echec(sans.fec, 'nom'));
  assert.ok(sans.bloquants.length);
});

// ---------- S5 ----------
test('S5 : comptes annuels 2026 tirés des écritures : bilan équilibré, résultat = compte de résultat', async () => {
  for (const [op, cfg] of [['fci', FCI], ['chelsy', CHELSY]]) {
    const tenue = await comptaTenue(op, 2026);
    const r = liasseSociete(cfg, 2026, null, tenue);
    const c = comptesAnnuels(r);
    assert.equal(c.bilan.totalActifNet, c.bilan.totalPassif, `${op} : actif = passif`);
    assert.equal(c.compteResultat.resultat, r.b.cases['310']);
    assert.equal(c.bilan.resultat, c.compteResultat.resultat);
    assert.ok(c.bilan.actif.length && c.bilan.passif.length && c.compteResultat.charges.length);
    assert.equal(c.provisoire, true, 'année en cours : provisoire');
  }
  assert.equal(comptesAnnuels(null).ok, false, 'sans liasse : rien de vert');
});

test('S5 : les 4 contrôles de la liasse sont exigés ; un contrôle introuvable (renommé, retiré) = rouge, jamais un vert vide', async () => {
  const tenue = await comptaTenue('fci', 2026);
  const r = liasseSociete(FCI, 2026, null, tenue);
  assert.equal(comptesAnnuels(r).controles.length, CONTROLES_REQUIS.length);
  assert.ok(comptesAnnuels(r).controles.every((c) => c.ok));
  const renomme = { ...r, controles: r.controles.map((c) => (/^FEC équilibré/.test(c.nom) ? { ...c, nom: 'Équilibre du FEC' } : c)) };
  const c = comptesAnnuels(renomme);
  assert.equal(c.ok, false);
  assert.match(c.controles.find((x) => !x.ok).detail, /contrôle introuvable/);
  assert.equal(comptesAnnuels({ ...r, controles: [] }).ok, false, 'aucun contrôle = rouge');
});

test('S5 : projet de décision : FCI selon config (associé unique ou AGO), Chelsy décision des associés ; affectation vide sans décision de Franck', async () => {
  const tenue = await comptaTenue('fci', 2026);
  const r = liasseSociete(FCI, 2026, null, tenue);
  const c = comptesAnnuels(r);
  const d = projetDecision(FCI, 2026, { comptes: c, balance: tenue.fec.comptes, decision: null, aujourdhui: '2026-12-06' });
  assert.equal(d.organe, FCI.approbation.organe);
  assert.match(d.titre, FCI.approbation.organe === 'ago' ? /assemblée générale ordinaire/i : /associé unique/i);
  assert.equal(d.echeance, '2027-06-30');
  assert.equal(d.pretAvant, '2027-06-15');
  assert.deepEqual(d.affectation.lignes, [], 'aucun montant inventé');
  assert.equal(d.affectation.decidee, false);
  assert.match(d.texte, /à décider par Franck/);
  assert.equal(d.pret, false);
  assert.ok(d.manques.some((m) => /affectation/i.test(m)));
  const ago = projetDecision({ ...FCI, approbation: { ...FCI.approbation, organe: 'ago' } }, 2026, { comptes: c, balance: tenue.fec.comptes, decision: null, aujourdhui: '2026-12-06' });
  assert.match(ago.titre, /assemblée générale ordinaire/i);
  const tc = await comptaTenue('chelsy', 2026);
  const dc = projetDecision(CHELSY, 2026, { comptes: comptesAnnuels(liasseSociete(CHELSY, 2026, null, tc)), balance: tc.fec.comptes, decision: null, aujourdhui: '2026-12-06' });
  assert.equal(dc.organe, 'associes');
  assert.match(dc.titre, /décisions des associés/i);
  assert.deepEqual(dc.affectation.lignes, []);
  // configuration sans bloc « approbation » : pas de projet, signalé
  assert.equal(projetDecision({}, 2026, { comptes: c }).ok, false);
});

test('S5 : décision de Franck notée = affectation calculée ; dossier « prêt » seulement si tout y est ; retard au 15/06/2027', () => {
  const comptes = { bilan: { totalActifNet: 1000, totalPassif: 1000, resultat: 100 }, compteResultat: { resultat: 100 }, ok: true, provisoire: false };
  const balance = { 101300: { lib: 'Capital', debit: 0, credit: 100000 }, 512000: { lib: 'Banque', debit: 110000, credit: 0 }, 706000: { lib: 'Prestations', debit: 0, credit: 10000 } };
  const decision = { reserveLegale: 5, dividendes: 0, reste: '110000', decidePar: 'Franck', le: '2027-05-10' };
  const d = projetDecision(FCI, 2026, { comptes, balance, decision, fecOk: true, aujourdhui: '2027-05-20' });
  assert.equal(d.affectation.decidee, true);
  assert.deepEqual(d.affectation.lignes.map((l) => [l.vers, l.montant]), [['106100', 5], ['110000', 95]]);
  assert.equal(d.pret, true, d.manques.join(' ; '));
  const sansFec = projetDecision(FCI, 2026, { comptes, balance, decision, fecOk: false, aujourdhui: '2027-06-16' });
  assert.equal(sansFec.pret, false);
  assert.equal(sansFec.enRetard, true, 'pas prêt au 15/06/2027 = alerte');
  assert.equal(projetDecision(FCI, 2026, { comptes: { ...comptes, provisoire: true }, balance, decision, fecOk: true, aujourdhui: '2027-05-20' }).pret, false, 'comptes provisoires : jamais prêts');
});

// ---------- S7 ----------
// vente 1 000 € + 200 € de TVA, achat avec 20 € de TVA, avoir de 20 € de TVA, achat intracommunautaire autoliquidé (10 €),
// puis liquidation : 445712 et 445200 soldés, 445660 soldé, 160 € à décaisser (445510)
const fecTVA = (liquidation = true) => genererFEC([
  E('OD1', '2026-01-15', [L('411000', 120000, 0), L('706000', 0, 100000), L('445712', 0, 20000)]),
  E('OD2', '2026-02-10', [L('627500', 10000, 0), L('445660', 2000, 0), L('512000', 0, 12000)]),
  E('OD3', '2026-03-05', [L('706000', 10000, 0), L('445712', 2000, 0), L('411000', 0, 12000)]),
  E('OD4', '2026-04-10', [L('604000', 5000, 0), L('445660', 1000, 0), L('445200', 0, 1000), L('401000', 0, 5000)]),
  ...(liquidation ? [E('OD5', '2026-04-20', [L('445712', 18000, 0), L('445200', 1000, 0), L('445660', 0, 3000), L('445510', 0, 16000)])] : [])
], { an: 2026 }).texte;
const annuelle = { ...FCI, tva: { ...FCI.tva, periodicite: 'annuelle' } };
const decl = [{ periode: '2026', collectee: 190, deductible: 30, netAPayer: 160 }];

test('S7 : sans déclaration chargée, état « inconnu » (jamais vert) et tâche pour les charger', () => {
  const r = rapprocherTVA(FCI, fecTVA(), [], { an: 2026 });
  assert.equal(r.etat, 'inconnu');
  assert.equal(r.ok, null);
  assert.ok(r.taches.some((t) => /déclarations de TVA/.test(t.titre) && t.faite === false));
  assert.equal(rapprocherTVA(annuelle, null, decl, { an: 2026 }).etat, 'inconnu', 'lignes du FEC indisponibles (balance seule)');
});

test('S7 : déclarations de FCI = écritures : 4457x en net (avoirs déduits), 4452 autoliquidée comptée, liquidations à part', () => {
  const r = rapprocherTVA(annuelle, fecTVA(), decl, { an: 2026 });
  assert.equal(r.etat, 'egal', JSON.stringify(r.lignes));
  assert.equal(r.ok, true);
  assert.deepEqual(r.lignes.map((l) => [l.id, l.ecritures]), [['collectee', 19000], ['deductible', 3000], ['netAPayer', 16000]]);
  // un centime d'écart sur la TVA collectée = écart prouvé
  const faux = rapprocherTVA(annuelle, fecTVA(), [{ ...decl[0], collectee: 190.01 }], { an: 2026 });
  assert.equal(faux.etat, 'ecart');
  assert.equal(faux.lignes.find((l) => l.id === 'collectee').ecart, 1);
  // avoir oublié (TVA prise en crédits seulement) : 200 € déclarés ≠ 190 € nets
  assert.equal(rapprocherTVA(annuelle, fecTVA(), [{ ...decl[0], collectee: 200 }], { an: 2026 }).etat, 'ecart');
  // 07/12 (2e relecture M-a) : déclaration ancienne avec un montant hors de la ligne de son libellé : jamais vert, « à vérifier »
  const douteuse = rapprocherTVA(annuelle, fecTVA(), [{ ...decl[0], horsContexte: ['collectee'] }], { an: 2026 });
  assert.equal(douteuse.etat, 'a_verifier');
  assert.match(douteuse.points.find((p) => /à relire/.test(p.titre)).detail, /collectee.*pas sur la ligne/);
});

test('S7 : liquidation de décembre passée en janvier N+1 : écart sur le net à payer « à vérifier », pas « écart »', () => {
  const r = rapprocherTVA(annuelle, fecTVA(false), decl, { an: 2026 });
  assert.equal(r.etat, 'a_verifier');
  assert.equal(r.ok, false);
  const l = r.lignes.find((x) => x.id === 'netAPayer');
  assert.equal(l.aVerifier, true);
  assert.match(r.points.find((p) => /à vérifier/.test(p.titre)).detail, /janvier/);
});

testVraisSocietes('S7 : périodicité inconnue ou période manquante = à compléter ; montant illisible = refusé', () => {
  const sansLue = { 2024: FCI.tva.periodiciteLue['2024'] }; // 08/12 : périodicité 2026 de Franck retirée pour simuler une année sans source
  const p = rapprocherTVA({ ...FCI, tva: { ...FCI.tva, periodicite: null, periodiciteLue: sansLue } }, fecTVA(), decl, { an: 2026 });
  assert.equal(p.etat, 'a_completer', 'une période « 2026 » sans formulaire lu ne prouve pas une CA12 : périodicité jamais devinée');
  assert.equal(p.ok, false);
  assert.ok(p.aCollecter.some((x) => x.qui === 'Franck' && /périodicité/.test(x.quoi)));
  // 07/12 (relecture G2) : CA12 lue = annuelle, sauf si l'indice de l'année (prélèvement 3310CA3 de 2026) dit CA3 : inconnue
  const ca12 = [{ ...decl[0], formulaire: 'CA12' }];
  assert.equal(rapprocherTVA({ ...FCI, tva: { ...FCI.tva, periodicite: null, indices: {} } }, fecTVA(), ca12, { an: 2026 }).etat, 'egal');
  const contredit = rapprocherTVA({ ...FCI, tva: { ...FCI.tva, periodicite: null } }, fecTVA(), ca12, { an: 2026 });
  assert.equal(contredit.etat, 'a_completer');
  assert.match(contredit.periodicite.contradiction, /CA12.*3310CA3.*CA3/);
  const vide = genererFEC([E('OD1', '2026-01-10', [L('627500', 100, 0), L('512000', 0, 100)])], { an: 2026 }).texte;
  const m = Array.from({ length: 11 }, (_, i) => ({ periode: `2026-${String(i + 1).padStart(2, '0')}`, collectee: 0, deductible: 0, netAPayer: 0 }));
  assert.equal(rapprocherTVA({ ...FCI, tva: { ...FCI.tva, periodicite: 'mensuelle' } }, vide, m, { an: 2026 }).etat, 'a_completer');
  assert.equal(rapprocherTVA(annuelle, fecTVA(), [{ periode: '2026', collectee: 'abc', deductible: 0, netAPayer: 0 }], { an: 2026 }).etat, 'illisible');
});

test('S7 : déclarations lues dans l’état du serveur avec listeEtat (forme réelle d’etatLire)', async () => {
  const lire = async (k) => (k === 'tva-declarations:fci:2026' ? { 0: { periode: '2026', collectee: 1, deductible: 0, netAPayer: 1 }, _maj: 'x' } : {});
  assert.deepEqual((await declarationsTVA('fci', 2026, lire)).liste.length, 1);
  assert.deepEqual((await declarationsTVA('fci', 2025, lire)), { lue: false, liste: [] });
});

test('S7 : Chelsy non assujettie : tâche « confirmer au SIE », jamais faite d’office', () => {
  const r = rapprocherTVA(CHELSY, {}, [], { an: 2026 });
  assert.equal(r.etat, 'non_assujettie_a_confirmer');
  const t = r.taches.find((x) => /SIE/.test(x.titre));
  assert.ok(t);
  assert.equal(t.faite, false);
});

test('tâches de Franck : Test Compta Demat du FEC N seulement après la clôture (janvier N+1), SIE (Chelsy), clés uniques, jamais faites', () => {
  const avant = tachesAnnuelles(2026, { aujourdhui: '2026-12-06' });
  assert.ok(!avant.some((x) => /Test Compta Demat/.test(x.titre)), 'FEC 2026 pas clos : pas de tâche en 2026');
  assert.ok(avant.some((x) => x.source_id === 'tva-sie:chelsy'));
  assert.ok(!tachesAnnuelles(2025, { aujourdhui: '2026-12-06' }).some((x) => /Test Compta Demat/.test(x.titre)), 'FEC 2025 du cabinet : pas produit par Mon QG');
  const t = tachesAnnuelles(2026, { aujourdhui: '2027-01-02' });
  const ids = t.map((x) => x.source_id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('test-compta-demat:fci:2026') && ids.includes('test-compta-demat:chelsy:2026') && ids.includes('tva-sie:chelsy'));
  for (const x of t) assert.equal(x.faite, false);
  for (const x of t.filter((y) => /Test Compta Demat/.test(y.titre))) assert.ok(x.date >= '2027-01-01', 'datée après la clôture');
});

// 08/12 (S1, n° FEC de Franck) : FEC 2026 tenu sur les VRAIS relevés de FCI (compte courant janvier-octobre, excédent
// janvier-avril) et sur l'estimation de Chelsy : tous les contrôles locaux verts. PieceRef = nom du relevé lu (pièce de
// banque), « Bilan N-1 » pour l'extourne, « Estimation N » pour les lignes encore estimées ; CompteLib jamais vide.
testD('S1 : FEC 2026 réel de FCI et de Chelsy conforme (PieceRef et CompteLib remplis depuis leur source)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const D = 'releves-fci-2026/';
  const f = nomsDonnees(D);
  const lit = (n) => ({ nom: `${n.replace('.txt', '')} - Releve CA - FCI.pdf`, texte: donnee(D + n, 'utf8') });
  const releves = { '512001': f.filter((n) => /^2026-/.test(n)).map(lit), '512200': f.filter((n) => /^excedent-/.test(n)).map(lit) };
  for (const [op, cfg, rel] of [['fci', FCI, releves], ['chelsy', CHELSY, null]]) {
    const t = await comptaTenue(op, 2026, rel ? { releves: rel } : {});
    assert.deepEqual(t.erreurs, [], op);
    const r = controleConformiteFEC(t.texte, { an: 2026, siren: cfg.identite.siren, societe: op, op });
    for (const c of r.controles) assert.ok(c.ok, `${op} ${c.id} : ${c.detail}`);
    const lignes = t.texte.trim().split('\n').slice(1).map((l) => l.split('\t'));
    assert.ok(lignes.every((c) => c[8] && c[8] !== 'relevé'), `${op} : chaque ligne porte sa pièce`);
    if (op === 'fci') {
      assert.ok(lignes.some((c) => c[0] === 'BQ' && c[8] === '2026-10 - Releve CA - FCI'), 'pièce = relevé d’octobre');
      assert.ok(lignes.some((c) => c[0] === 'OD' && c[8] === 'Bilan 2025'), 'extourne : bilan 2025');
    }
    // un seul libellé par compte, celui de la balance 2025 quand le compte y est (relecture 2e agent)
    const vus = new Map(); for (const c of lignes) { if (vus.has(c[4])) assert.equal(c[5], vus.get(c[4]), `${op} : compte ${c[4]} avec deux libellés`); vus.set(c[4], c[5]); }
    for (const b of cfg.liasse.annees['2025'].balance) if (b.lib && vus.has(String(b.num))) assert.equal(vus.get(String(b.num)), b.lib, `${op} : libellé de ${b.num} = balance`);
    assert.ok(lignes.filter((c) => c[0] === 'EST').every((c) => c[8] === 'Estimation 2026'), `${op} : lignes estimées dites estimées`);
  }
});

testD('S1 : relevé sans nom de fichier → pièce « à vérifier » et point écrit, jamais « relevé » muet', async () => {
  const { readFileSync } = await import('node:fs');
  const texte = donnee('releves-fci-2026/2026-01.txt', 'utf8');
  const t = await comptaTenue('fci', 2026, { releves: { '512001': [{ nom: '', texte }] } });
  assert.ok(t.texte.includes('relevé sans nom (à vérifier)'));
  assert.ok(t.points.some((p) => /sans nom de fichier/.test(p.titre)));
});

testVraisSocietes('rejeu 2025 (08/12) : affectation FCI 2025 lue dans la décision signée du 04/06/2026 = comptes (perte 41 421,75 € en autres réserves)', async () => {
  const { balanceVersComptes } = await import('../api/_liasse_is.js');
  const r = liasseSociete(FCI, 2025, null);
  const comptes = balanceVersComptes(FCI.liasse.annees['2025'].balance).comptes;
  const s = await suiviAnnuel('fci', FCI, 2025, { r, comptes, lire: async () => ({}), aujourdhui: '2026-12-08' });
  const af = s.approbation.affectation;
  assert.equal(s.approbation.resultat, -41422, 'comptes annuels en euros entiers ; la décision est comparée au centime au résultat de la balance');
  assert.equal(af.decidee, true);
  assert.deepEqual(af.erreurs, []);
  assert.deepEqual(af.lignes, [{ vers: '106800', montant: 41421.75, libelle: 'Perte imputée sur les réserves' }]);
  assert.match(af.source, /2026-06-04 - FCI - Décision affectation résultat 2025\.pdf/);
  assert.ok(af.points.some((p) => /décidée le 04\/06\/2026/.test(p.titre)));
  assert.ok(!s.taches.some((t) => /décider l’affectation/.test(t.titre)), 'plus de tâche « décider » pour 2025');
});

test('affectation lue : résultat différent des comptes, résultat absent ou source vide = pas de décision prise pour vraie', async () => {
  const bal = { '101300': { debit: 0, credit: 100000 }, '512000': { debit: 90000, credit: 0 }, '606000': { debit: 10000, credit: 0 } };
  const cfg = (d) => ({ approbation: { ...FCI.approbation, decisionsLues: { 2025: d } } });
  const run = async (d) => (await suiviAnnuel('fci', cfg(d), 2025, { r: null, comptes: bal, lire: async () => ({}) })).approbation.affectation;
  assert.match((await run({ reste: '106800', resultat: -99, source: 'doc' })).erreurs[0], /≠ comptes/);
  assert.match((await run({ reste: '106800', source: 'doc' })).erreurs[0], /sans le résultat/);
  assert.equal((await run({ reste: '106800', resultat: -100, source: '' })).decidee, false);
  const notee = (await suiviAnnuel('fci', cfg({ reste: '106800', resultat: -100, source: 'doc' }), 2025, { r: null, comptes: bal, lire: async () => ({ reste: '119000' }) })).approbation.affectation;
  assert.equal(notee.lignes[0].vers, '119000', 'décision notée dans l’outil passe devant');
  assert.ok(notee.erreurs.some((e) => /différente de la décision signée/.test(e)), 'mais la contradiction est dite');
});

testVraisSocietes('relecture (08/12) : l’à-nouveau 2026 de FCI suit la décision signée 2025 (perte en autres réserves, pas en report à nouveau)', async () => {
  const { decisionOuverture, aNouveaux } = await import('../api/_ecritures.js');
  assert.equal(decisionOuverture(FCI, 2026).reste, '106800');
  const { affecter } = await import('../api/_ecritures.js');
  const a = affecter(FCI.liasse.annees['2025'].balance, decisionOuverture(FCI, 2026));
  const s = Object.fromEntries(a.soldes.map((x) => [x.num, x.solde]));
  assert.equal(s['106800'], -130178.83);
  assert.ok(!Object.keys(s).some((n) => n.startsWith('119')));
  void aNouveaux;
});

// D471 (lot 3 de l'audit « outil pro », A14 : « le blocage CA3 ≠ 445 n'est jamais testé ») : comptes tenus par l'appli, TVA déclarée
// ≠ comptes 445 au centime = BLOQUANT pour l'exercice ; égal = rien ; FEC du cabinet (pas tenu par l'appli) = jamais bloquant ici
test('BLOQUANT D471 : comptes tenus par l’appli, déclarations de TVA ≠ comptes 445 = exercice bloqué ; égal = pas bloqué', async () => {
  const lireDecl = (d) => async (k) => (k === 'tva-declarations:fci:2026' ? d : null);
  const r = { fecTexte: fecTVA(), source: { type: 'tenue' } };
  const faux = await suiviAnnuel('fci', annuelle, 2026, { r, lire: lireDecl([{ ...decl[0], collectee: 200 }]), aujourdhui: '2026-12-17' });
  assert.equal(faux.tva.etat, 'ecart');
  assert.ok(faux.bloquants.some((b) => /^TVA 2026 : déclarations ≠ comptes 445/.test(b)), faux.bloquants.join(' | '));
  const juste = await suiviAnnuel('fci', annuelle, 2026, { r, lire: lireDecl(decl), aujourdhui: '2026-12-17' });
  assert.equal(juste.tva.etat, 'egal');
  assert.ok(!juste.bloquants.some((b) => /TVA/.test(b)));
  const cabinet = await suiviAnnuel('fci', annuelle, 2026, { r: { ...r, source: { type: 'fec' } }, lire: lireDecl([{ ...decl[0], collectee: 200 }]), aujourdhui: '2026-12-17' });
  assert.ok(!cabinet.bloquants.some((b) => /TVA/.test(b)));
});
