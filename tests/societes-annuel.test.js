// S1 (FEC conforme, contrôle local proche de Test Compta Demat), S5 (comptes annuels et projet de décision d'approbation
// et d'affectation), S7 (déclarations de TVA de FCI comparées à la balance ; Chelsy non assujettie à confirmer au SIE).
// Écrit AVANT le code (06/12/2026). Config réelle (config/fci.json, config/chelsy.json) et cas limites ; sans réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FCI, CHELSY } from '../api/_config.js';
import { genererFEC } from '../api/_fec.js';
import { controleConformiteFEC, encoderFEC, nomFichierFEC } from '../api/_fec_conformite.js';
import { comptesAnnuels, projetDecision } from '../api/_comptes_annuels.js';
import { rapprocherTVA, declarationsTVA } from '../api/_tva_declarations.js';
import { suiviAnnuel, tachesAnnuelles } from '../api/_societes_annuel.js';
import { comptaTenue } from '../api/_ecritures.js';
import { liasseSociete, balanceVersComptes } from '../api/_liasse_is.js';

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
  assert.ok(echec(controleConformiteFEC(t.replace('Écriture', 'Écriture ’'), { an: 2026, siren: '1' }), 'encodage'), 'caractère hors ISO 8859-15');
  assert.ok(echec(controleConformiteFEC(t.replace('Écriture', 'Ecriture �'), { an: 2026, siren: '1' }), 'encodage'), 'caractère illisible');
  const octets = encoderFEC('Réserve 10 €');
  assert.deepEqual([...octets], [0x52, 0xe9, 0x73, 0x65, 0x72, 0x76, 0x65, 0x20, 0x31, 0x30, 0x20, 0xa4], 'ISO 8859-15 : é = E9, € = A4');
  assert.throws(() => encoderFEC('’'), /ISO 8859-15/);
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
  // Chelsy : SIREN absent de la configuration → nom de fichier impossible → bloquant (jamais inventé)
  if (!CHELSY.identite || !CHELSY.identite.siren) {
    const tenue = await comptaTenue('chelsy', 2026);
    const s = await suiviAnnuel('chelsy', CHELSY, 2026, { r: liasseSociete(CHELSY, 2026, null, tenue), comptes: tenue.fec.comptes, lire: async () => ({}), aujourdhui: '2026-12-06' });
    assert.equal(s.fec.ok, false);
    assert.ok(echec(s.fec, 'nom'));
  }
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
const comptesTVA = () => ({
  445660: { lib: 'TVA déductible', debit: 30000, credit: 30000, ouverture: { debit: 0, credit: 0 } },
  445670: { lib: 'Crédit de TVA à reporter', debit: 5000, credit: 0, ouverture: { debit: 5000, credit: 0 } },
  445712: { lib: 'TVA collectée', debit: 100000, credit: 100000, ouverture: { debit: 0, credit: 0 } },
  445510: { lib: 'TVA à décaisser', debit: 70000, credit: 70000, ouverture: { debit: 0, credit: 0 } }
});

test('S7 : sans déclaration chargée, état « inconnu » (jamais vert) et tâche pour les charger', () => {
  const r = rapprocherTVA(FCI, comptesTVA(), [], { an: 2026 });
  assert.equal(r.etat, 'inconnu');
  assert.equal(r.ok, null);
  assert.ok(r.taches.some((t) => /déclarations de TVA/.test(t.titre) && t.faite === false));
});

test('S7 : déclarations de FCI = balance (4457x, 4456x, 44551) ; un centime d’écart = signalé', () => {
  const cfg = { ...FCI, tva: { ...FCI.tva, periodicite: 'annuelle' } };
  const decl = [{ periode: '2026', collectee: 1000, deductible: 300, netAPayer: 700 }];
  const r = rapprocherTVA(cfg, comptesTVA(), decl, { an: 2026 });
  assert.equal(r.etat, 'egal', JSON.stringify(r.lignes));
  assert.equal(r.ok, true);
  const faux = rapprocherTVA(cfg, comptesTVA(), [{ ...decl[0], collectee: 1000.01 }], { an: 2026 });
  assert.equal(faux.etat, 'ecart');
  assert.equal(faux.ok, false);
  assert.equal(faux.lignes.find((l) => l.id === 'collectee').ecart, 1);
  // périodicité inconnue : montants égaux mais complétude non prouvée → pas vert
  const p = rapprocherTVA(FCI.tva.periodicite ? { ...FCI, tva: { ...FCI.tva, periodicite: null } } : FCI, comptesTVA(), decl, { an: 2026 });
  assert.equal(p.etat, 'a_completer');
  assert.equal(p.ok, false);
  // mensuelle : 11 mois sur 12 = à compléter
  const m = Array.from({ length: 11 }, (_, i) => ({ periode: `2026-${String(i + 1).padStart(2, '0')}`, collectee: 0, deductible: 0, netAPayer: 0 }));
  assert.equal(rapprocherTVA({ ...FCI, tva: { ...FCI.tva, periodicite: 'mensuelle' } }, {}, m, { an: 2026 }).etat, 'a_completer');
  // montant illisible : refusé, jamais un zéro
  assert.equal(rapprocherTVA(cfg, comptesTVA(), [{ periode: '2026', collectee: 'abc', deductible: 0, netAPayer: 0 }], { an: 2026 }).etat, 'illisible');
  // balance seule (pas de mouvements) : inconnu
  assert.equal(rapprocherTVA(cfg, balanceVersComptes([{ num: '445712', solde: -10 }, { num: '512000', solde: 10 }]).comptes, decl, { an: 2026, depuisBalance: true }).etat, 'inconnu');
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

test('tâches de Franck : Test Compta Demat (FCI et Chelsy), SIE (Chelsy), clés uniques, jamais faites', () => {
  const t = tachesAnnuelles(2026);
  const ids = t.map((x) => x.source_id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('test-compta-demat:fci:2026') && ids.includes('test-compta-demat:chelsy:2026') && ids.includes('tva-sie:chelsy'));
  for (const x of t) assert.equal(x.faite, false);
});
