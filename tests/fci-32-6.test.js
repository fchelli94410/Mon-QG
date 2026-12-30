// Lot FCI-32-6, reprise de FCI-32-5 (fiche docs/lancements/LOT-FCI-32-6.json, avis « pro » avant le code) : liasse passée à la TVA par la fonction
// partagée « liasse lue », raisons « OD du cabinet » sans cause retirées, noms à voir des achats jugés tiers par tiers, étape C du lien
// encaissement-facture. Tests écrits avant le code. Données inventées : clients, tiers, n°, comptes et montants n'existent pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerCa3, VERSION_CA3, RAISONS_CA3, textesOdTrimestre, TEXTES_OD_DEFAUT } from '../compta/faits/ca3-entite.js';
import { liasseLue } from '../compta/faits/liasse-lue.js';
import { liasseTva, rangerTvaEntite } from '../api/_compta_faits_tva.js';
import { reglesDe, COLONNES, jugerBanqueEntite, entreeAchats, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { jugerAchats, empreinteTva, RAISONS_ACHATS } from '../compta/faits/achats-entite.js';
import { listerDocuments, rangerDocuments, achatsControles } from '../api/_compta_faits_documents.js';
import { compteSuivi } from '../api/_compta_journal.js';
import { entreeDe } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { createHash } from 'node:crypto';

// ——— même entrée inventée que tests/fci-32-od-3.test.js ———
const TVA = { collectee: [12], deductible: [2], bloquentCollectee: [10, 11, 'sans-regle'], bloquentDeductible: [6, 7, 10, 11, 15, 'sans-regle'], source: 'inventé',
  motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3', odCabinetTextes: { nonLu: 'en attente : grand livre du cabinet non lu' }, pieceLiquidation: 'RTVA', comptesCabinet: ['44566', '44571'] };
const SOC = { ventes: { exigibilite: 'encaissements', exigibiliteSource: 'inventé' }, tva: { periodiciteLue: {} }, fec: { premierExercice: 2026 } };
const L = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {number} */ famille, statut = 'reliee', /** @type {any} */ preuve = null, libelle = '') => ({ id, compte: 'c', date, montant, famille, statut, preuve, libelle, regle: `r${famille}` });
const P = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ mm) => L(id, date, montant, 5, 'a-prouver', null, `Prlv TVA1-${mm}-3310CA3`);
const LIGNES = [P('p0', '2025-01-23', -900, '012025'), P('p1', '2025-04-25', -1700, '042025'), P('p2', '2025-07-24', -1900, '072025'), // inventé
  L('a', '2025-02-10', 120000, 12, 'reliee', 'fa'), L('d', '2025-02-03', -300, 2, 'reliee', 'k1 doc1'), L('b', '2025-08-10', 6000, 12, 'reliee', 'fb')]; // inventé
const base = (/** @type {any} */ o = {}) => ({ an: 2025, lignes: LIGNES, ventes: [{ cle: 'fa', ht: 100000, tva: 20000, ttc: 120000 }, { cle: 'fb', ht: 5000, tva: 1000, ttc: 6000 }], // inventé
  factures: [{ cle: 'k1', tva: 50, ht: 250, avoir: false }], societe: SOC, tvaCfg: TVA, horsSuivi: [], relevesComplet: true, // inventé
  suivant: { cle: 's', lignes: [P('s1', '2026-01-22', -300, '012026')], couvertJusqu: '2026-11-30' }, ...o }); // inventé
const E = (/** @type {string} */ compte, /** @type {string} */ journal, /** @type {string} */ date, /** @type {number} */ debit, /** @type {number} */ credit, /** @type {string} */ piece) => ({ compte, journal, date, debit, credit, piece });
const GL = [E('445710', 'OD', '2025-03-31', 2000, 0, '2503-RTVA-000001'), E('445660', 'OD', '2025-03-31', 0, 2000, '2503-RTVA-000001'), // inventé
  E('445660', 'OD', '2025-10-31', 25, 0, 'OD-1'), E('445710', 'VE', '2025-02-10', 0, 2000, 'VE-01')]; // inventé
const LU = { etat: 'lu', ecritures: GL, egaux: ['445660', '445710'] };
const CASE = (/** @type {any} */ x) => ({ etat: 'imprime', type: 'montant', raison: null, fait: 'fait:inventé', ...x });
/** jeu liasse inventé : un document, cases 374 (collectée) et 378 (déductible) */
const JEU_LIASSE = (/** @type {any} */ cases = {}, /** @type {any} */ x = {}) => ({ cle: 'jeu:liasse-fci:2025:inventé', valeur: { docs: ['doc:inventé'], nb_erreurs: 0, a_prouver: [],
  cases: { '2033-D|374': CASE({ centimes: 100000 }), '2033-D|378': CASE({ centimes: 32000 }), ...cases }, ...x } }); // inventé

test('32-5 L1 : liasseLue (compta/faits/liasse-lue.js) : ses raisons ; même réponse que la condition de lue et lue1 (contrôle réel : test 32-6 M1)', () => {
  const avant = (/** @type {any} */ v) => !!v && Array.isArray(v.docs) && v.docs.length === 1 && !!v.cases && Object.keys(v.cases).length > 0; // copie des l. 57 et 62 d'avant ce lot
  const jeux = [null, undefined, {}, { docs: [] }, { docs: ['a'] }, { docs: ['a'], cases: {} }, { docs: ['a'], cases: { x: 1 } }, { docs: ['a', 'b'], cases: { x: 1 } }, { docs: 'a', cases: { x: 1 } }];
  for (const v of jeux) assert.equal(liasseLue(v).lue, avant(v), JSON.stringify(v));
  assert.match(String(liasseLue({ docs: ['a', 'b'], cases: { x: 1 } }).raison), /plusieurs liasses rangées/);
  assert.match(String(liasseLue({ docs: ['a'], cases: {} }).raison), /aucune case lue/);
  assert.match(String(liasseLue(null).raison), /jeu liasse-<entité> de l'exercice absent/);
  assert.equal(liasseLue({ docs: ['a'], cases: { x: 1 } }).raison, null);
});

test('32-5 L2 : liasseTva : cases 374 et 378 lues = { valeur, source, case } ; jamais la liasse de l’exercice précédent', () => {
  const r = liasseTva(JEU_LIASSE());
  assert.deepEqual(r.collectee, { valeur: 100000, source: 'jeu:liasse-fci:2025:inventé', case: '2033-D|374' }); // inventé
  assert.deepEqual(r.deductible, { valeur: 32000, source: 'jeu:liasse-fci:2025:inventé', case: '2033-D|378' }); // inventé
  const abs = liasseTva(null);
  for (const c of ['collectee', 'deductible']) { assert.equal(/** @type {any} */ (abs)[c].valeur, undefined); assert.match(/** @type {any} */ (abs)[c].raison, /^à comparer : jeu liasse-<entité> de l'exercice absent/); }
});

test('32-5 L3 : case illisible, vide-ancre ou sans centimes = « case non lisible », jamais 0 ; l’autre case reste lue', () => {
  for (const c378 of [CASE({ etat: 'illisible', raison: 'trait inventé', centimes: null }), CASE({ etat: 'vide-ancre', centimes: 0 }), CASE({ centimes: null }), undefined]) {
    const r = liasseTva(JEU_LIASSE({ '2033-D|378': c378 }));
    assert.equal(r.collectee.valeur, 100000); // inventé
    assert.equal(r.deductible.valeur, undefined);
    assert.match(r.deductible.raison, /^à comparer : case 378 de la liasse lue non lisible \(/);
  }
});

test('32-5 L4 : deux liasses ou aucune case : la vraie cause, aucune case choisie', () => {
  assert.match(liasseTva(JEU_LIASSE({}, { docs: ['d1', 'd2'] })).collectee.raison, /liasse non lue \(plusieurs liasses rangées\)/);
  assert.match(liasseTva({ cle: 'j', valeur: { docs: ['d1'], cases: {} } }).deductible.raison, /liasse non lue \(aucune case lue\)/);
});

test('32-5 L5 : contrôles faux sur d’autres pages : dits pour information, sans bloquer la comparaison', () => {
  const r = liasseTva(JEU_LIASSE({}, { nb_erreurs: 2, a_prouver: ['inventé'] }));
  assert.equal(r.collectee.valeur, 100000); // inventé
  assert.match(String(r.collectee.info), /contrôles faux sur d'autres pages de la liasse/);
});

test('32-5 L6 : calculerCa3 compare chaque total à la liasse : écart = appli − liasse, statut jamais relevé, causes sans montant', () => {
  const sans = calculerCa3(base({ cabinet: LU }));
  const avec = calculerCa3(base({ cabinet: LU, liasse: liasseTva(JEU_LIASSE()) }));
  const c = /** @type {any} */ (avec.totaux.collectee.comparaison), d = /** @type {any} */ (avec.totaux.deductible.comparaison);
  assert.equal(c.liasse, 100000); assert.equal(c.case, '2033-D|374'); assert.equal(c.source, 'jeu:liasse-fci:2025:inventé'); // inventé
  assert.equal(c.ecart, /** @type {number} */ (avec.totaux.collectee.valeur) - 100000); // inventé
  assert.equal(d.ecart, /** @type {number} */ (avec.totaux.deductible.valeur) - 32000);
  assert.ok(c.causes_possibles.some((/** @type {string} */ x) => /TVA collectée comptabilisée/.test(x) && /269-2-c/.test(x)));
  assert.ok(d.causes_possibles.some((/** @type {string} */ x) => /immobilisations exclues/.test(x)));
  assert.equal(avec.totaux.collectee.statut, sans.totaux.collectee.statut);
  assert.equal(avec.totaux.deductible.statut, sans.totaux.deductible.statut);
  assert.deepEqual(avec.trimestres.map((q) => q.cases), sans.trimestres.map((q) => q.cases));
  assert.ok(!JSON.stringify(avec.totaux).includes('jeu liasse-<entité> absent'));
  // case non lisible : aucune valeur, aucun écart
  const nl = calculerCa3(base({ cabinet: LU, liasse: liasseTva(JEU_LIASSE({ '2033-D|378': CASE({ etat: 'illisible', centimes: null }) })) }));
  assert.equal(/** @type {any} */ (nl.totaux.deductible.comparaison).ecart, undefined);
  assert.match(/** @type {any} */ (nl.totaux.deductible.comparaison).raison, /case 378 de la liasse lue non lisible/);
});

test('32-5 OD1 : grand livre lu sans OD hors liquidation : aucune raison « OD du cabinet » (ce n’était pas une cause) ; statut au plus « a-comparer »', () => {
  const lu = { ...LU, ecritures: GL.filter((x) => x.piece !== 'OD-1') };
  assert.deepEqual(textesOdTrimestre({ etat: 'lu', regs: { 1: [], 2: [], 3: [], 4: [] } }, TVA, 1), []);
  const r = calculerCa3(base({ cabinet: lu }));
  const tout = JSON.stringify(r);
  assert.ok(!/lot suivant|décision|aucune OD de TVA hors liquidation/.test(tout), 'raison sans cause retirée');
  for (const q of r.trimestres) assert.ok(['a-comparer', 'a-prouver'].includes(q.cases.deductible.statut));
  assert.ok(r.trimestres.every((q) => q.cases.deductible.statut !== 'prouvee'));
  assert.ok(r.trimestres.some((q) => q.cases.deductible.statut === 'a-comparer'), 'trimestre sans autre manque : a-comparer, plus à prouver');
});

test('32-5 OD2 : OD hors liquidation : raison vraie avec date et pièce, sans « lot suivant », statut à prouver', () => {
  const r = calculerCa3(base({ cabinet: LU }));
  const d4 = r.trimestres[3].cases.deductible;
  assert.equal(d4.statut, 'a-prouver');
  assert.ok(d4.raisons.includes('OD de TVA du cabinet du 2025-10-31, pièce OD-1 : correction du cabinet hors liquidation, sans pièce lue par l\'appli qui l\'explique'));
  assert.ok(!JSON.stringify(TEXTES_OD_DEFAUT).match(/lot suivant|décision/));
});

test('32-5 OD3 : config FCI : textes sans « lot suivant » ni « décision » ; version de la TVA montée', () => {
  const t = reglesDe('FCI').tva;
  assert.deepEqual(Object.keys(t.odCabinetTextes).sort(), ['nonLu', 'regul']);
  assert.ok(!JSON.stringify(t.odCabinetTextes).match(/lot suivant|décision/));
  assert.equal(VERSION_CA3, 'ca3-entite-10');
  assert.ok(RAISONS_CA3.liasse.length > 10);
});

test('32-5 OD4 : rangerTvaEntite lit le jeu liasse de l’exercice et le passe au calcul ; règle du jeu sans « aucune OD hors liquidation »', async () => {
  const enLigne = (/** @type {any} */ l) => COLONNES.map((k) => (k in l ? l[k] : null));
  const classement = /** @type {[string, any]} */ (['jeu:classement-fci:2025:inventé', { lignes: LIGNES.map(enLigne) }]);
  const essai = async (/** @type {any} */ jeux) => {
    /** @type {any[]} */ const ecrits = []; /** @type {any[]} */ const demandes = [];
    const faits = { jeuActif: async (/** @type {string} */ n, /** @type {number} */ an) => { demandes.push(`${n}:${an}`); return jeux[`${n}:${an}`] || null; }, ajouter: async (/** @type {any[]} */ js) => { ecrits.push(...js); return { ecrites: js.length }; },
      lire: async () => new Map(), faitsDuDoc: async () => [] };
    await rangerTvaEntite(2025, 'FCI', { faits, classement, ventes: base().ventes, factures: base().factures });
    return { jeu: ecrits[0][1], demandes };
  };
  const avec = await essai({ 'liasse-fci:2025': JEU_LIASSE() });
  assert.equal(avec.jeu.totaux.collectee.comparaison.liasse, 100000); // inventé
  assert.equal(avec.jeu.version_code, 'ca3-entite-10');
  assert.ok(!/aucune OD hors liquidation|lot suivant|décision/.test(avec.jeu.regle));
  const sans = await essai({ 'liasse-fci:2024': JEU_LIASSE() });
  assert.match(sans.jeu.totaux.collectee.comparaison.raison, /jeu liasse-fci de l'exercice absent/); // relecture du 28/12/2026 (FAIBLE 1) : nommé avec l'entité
  assert.equal(sans.jeu.totaux.collectee.comparaison.liasse, undefined);
  assert.ok(!sans.demandes.includes('liasse-fci:2024'), 'jamais la liasse de l’exercice précédent');
  assert.notEqual(avec.jeu.config_sha, undefined);
});

// ——— Achats : noms à voir du dossier des frais jugés tiers par tiers ———
const AN = 2029;
const TVA_A = 'FR00000000011', TVA_B = 'FR00000000022'; // inventé
const FA = { id: 'fa', motif: '\\bfournia\\b', tva_sha256: /** @type {string} */ (empreinteTva(TVA_A)), nature: 'services' };
const FB = { id: 'fb', motif: '\\bfournib\\b', tva_sha256: /** @type {string} */ (empreinteTva(TVA_B)), nature: 'services' };
const TIERS = [{ id: 'boutique-beta', motif: '\\bboutique beta\\b', source: 'inventé : nom de fichier lu dans le jeu documents-x-frais' }]; // inventé
const CFG = { fournisseurs: [FA, FB], tiers_hors_fournisseurs: TIERS, max_factures_combinaisons: 20, max_noeuds_combinaisons: 9000 };
const fac = (/** @type {string} */ cle, /** @type {string} */ numero, /** @type {string} */ date, /** @type {number} */ ttc, tva = TVA_A) =>
  ({ cle, numero, date, fournisseurTva: tva, clientTva: 'FR00000000099', ttc, tva: Math.round(ttc / 6), etiquette: 'facture', mention: 'encaissements', raisons: [], copie: false, autreExercice: false }); // inventé
const deb = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle) => ({ id, compte: 'c', date, montant, libelle, famille: 15, annee: true });
const net = (/** @type {string} */ l) => String(l).toLowerCase();
const FACT = [fac('a1', 'FC000101', `${AN}-05-30`, 300000), fac('b1', '00000201', `${AN}-09-05`, 30000, TVA_B)]; // inventé
const DEB = [deb('l1', `${AN}-06-03`, -300000, 'virement fournia'), deb('l2', `${AN}-09-16`, -30000, 'vir inst vers fournib')]; // inventé
// un tiers et un n° court
const NOMS_TIERS = ['Facture Boutique Beta 2.pdf', 'facture boutique  beta 7.pdf'.replace('  ', ' ')]; // inventé
const jugerA = (/** @type {any[]} */ it, /** @type {any} */ a = {}, /** @type {any} */ cfg = CFG) =>
  jugerAchats({ an: AN, it, pris: new Set(), net, achats: { familles: [15], lu: true, complet: true, raison: null, factures: FACT, nomsAVoir: [], ...a }, cfg });
const etatA = (/** @type {any} */ r, /** @type {number} */ i) => (r.reliees.has(i) ? r.preuves.get(i) : r.raisons.get(i));

test('32-5 A1 : 2 noms à voir d’un seul tiers listé (n° court ignoré) : dits, ne bloquent plus ; portage et cabinet jugés comme sans nom', () => {
  const sans = jugerA(DEB), avec = jugerA(DEB, { nomsAVoir: NOMS_TIERS });
  assert.deepEqual([etatA(avec, 0), etatA(avec, 1)], ['a1', 'b1']);
  assert.deepEqual([etatA(avec, 0), etatA(avec, 1)], [etatA(sans, 0), etatA(sans, 1)]);
  assert.deepEqual(avec.dits, ['2 fichier(s) à voir d\'un tiers hors fournisseurs (boutique-beta), rangé(s) à l\'entrée frais : pas une facture de fournisseur des achats']);
});

test('32-5 A2 : débit au libellé d’un tiers listé : raison propre qui cite le tiers et le fichier à voir, jamais relié', () => {
  const it = [...DEB, deb('l3', `${AN}-12-20`, -4999, 'carte boutique beta paris')]; // inventé
  const r = jugerA(it, { nomsAVoir: NOMS_TIERS });
  assert.equal(etatA(r, 2), RAISONS_ACHATS.tiersListe.replace('{id}', 'boutique-beta'));
  assert.match(RAISONS_ACHATS.tiersListe, /fichier à voir du dossier des frais/);
  assert.equal(r.reliees.size, 2);
  // sans fichier à voir de ce tiers : raison d'avant (« fournisseur non reconnu »)
  assert.equal(etatA(jugerA(it), 2), RAISONS_ACHATS.fournisseur);
});

test('32-5 A3 : nom à voir d’un fournisseur : seuls ses débits à prouver ; les autres jugés (fournisseur par fournisseur)', () => {
  const r = jugerA(DEB, { nomsAVoir: ['Avoir Fournia 12.pdf'] }); // inventé
  assert.equal(etatA(r, 0), RAISONS_ACHATS.nomFournisseur);
  assert.equal(etatA(r, 1), 'b1');
});

test('32-5 A4 : nom sans tiers, avec deux tiers, ou n° seul : toute la famille à prouver ; un n° ne désigne jamais un fournisseur', () => {
  for (const noms of [['Facture divers.pdf'], ['Facture Fournia Fournib.pdf'], ['Facture Fournia boutique beta.pdf'], ['facture 2.pdf'], ['Facture FC000101.pdf']]) { // inventé
    const r = jugerA(DEB, { nomsAVoir: noms });
    assert.deepEqual([etatA(r, 0), etatA(r, 1)], [RAISONS_ACHATS.nomSansTiers, RAISONS_ACHATS.nomSansTiers], noms[0]);
  }
});

test('32-5 A5 : ancien jeu (noms inconnus), liste des tiers absente ou illisible = même effet que « sans tiers reconnu »', () => {
  const tous = (/** @type {any} */ r) => [etatA(r, 0), etatA(r, 1)].every((x) => x === RAISONS_ACHATS.nomSansTiers);
  assert.ok(tous(jugerA(DEB, { nomsAVoir: null })));
  assert.ok(tous(jugerA(DEB, { nomsAVoir: NOMS_TIERS }, { ...CFG, tiers_hors_fournisseurs: undefined })));
  assert.ok(tous(jugerA(DEB, { nomsAVoir: NOMS_TIERS }, { ...CFG, tiers_hors_fournisseurs: [{ id: 'x', motif: '(', source: 'inventé' }] })));
  assert.ok(tous(jugerA(DEB, { nomsAVoir: NOMS_TIERS }, { ...CFG, tiers_hors_fournisseurs: [{ id: 'x', motif: 'beta' }] })), 'tiers sans source');
  assert.ok(tous(jugerA(DEB, { nomsAVoir: NOMS_TIERS }, { ...CFG, tiers_hors_fournisseurs: 'beta' })));
  // aucun nom à voir : liste des tiers sans effet
  assert.deepEqual([etatA(jugerA(DEB, { nomsAVoir: [] }, { ...CFG, tiers_hors_fournisseurs: undefined }), 0)], ['a1']);
});

test('32-5 A6 : autres manques du jeu : inchangés, toute la famille à prouver avec la raison actuelle', () => {
  const r = jugerA(DEB, { complet: false, raison: '1 fichier(s) non lu(s)', nomsAVoir: NOMS_TIERS });
  assert.equal(etatA(r, 0), `${RAISONS_ACHATS.incomplet} (1 fichier(s) non lu(s))`);
});

const C = (() => { const E = entreeDe('FCI', 'achats'); return { E, C: compteSuivi(E.compte) }; })();
const DOSS_F = `${C.C.racine}/214 - Factures fournisseurs et frais/FRAIS 2029`;
const onedrive = (/** @type {Record<string, any[]>} */ arbre) => async (/** @type {any} */ u) => {
  const m = /root:\/(.+):\/children/.exec(decodeURIComponent(String(u)));
  const l = m && arbre[m[1]];
  return l ? new Response(JSON.stringify({ value: l.map((x) => (x.sous ? { name: x.sous, folder: {} } : { name: x.nom, id: x.id, file: {} })) }), { status: 200 }) : new Response('{}', { status: 404 });
};

test('32-5 A7 : la liste des fichiers garde les noms à voir (dossier des frais) ; le jeu des achats les range ; aucun document relu', async () => {
  const avant = globalThis.fetch;
  /** @type {any} */ let l;
  try { globalThis.fetch = /** @type {any} */ (onedrive({ [DOSS_F]: [{ sous: '1229' }], [`${DOSS_F}/1229`]: [{ nom: NOMS_TIERS[0], id: 'f1' }, { nom: 'Ticket.pdf', id: 'f2' }, { nom: NOMS_TIERS[1], id: 'f3' }] })); l = await listerDocuments('at', AN, 'FCI', 'achats'); }
  finally { globalThis.fetch = avant; }
  assert.equal(l.nomsAVoir, 2);
  assert.deepEqual(l.nomsAVoirNoms, [...NOMS_TIERS].sort());
  const faits = creerFaits(stockageMemoire());
  const sha = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
  await rangerDocuments('at', AN, { documents: [] }, { faits, societe: () => ({ siren: '100000009' }), sansClassement: true, maintenant: new Date(Date.UTC(2026, 11, 24)),
    lister: async () => ({ ok: true, fichiers: [], introuvables: [], nomsAVoir: 2, nomsAVoirNoms: NOMS_TIERS }), telecharger: async () => ({ empreinte: sha('x') }) }, 'FCI', 'achats');
  const j = /** @type {any} */ (await faits.jeuActif('documents-fci-achats', AN)).valeur;
  assert.deepEqual([j.noms_a_voir, j.noms_a_voir_noms], [2, NOMS_TIERS]);
});

test('32-5 A8 : achatsControles rend les noms à voir sans en faire un manque ; ancien jeu (nombre sans noms) = null', async () => {
  const essai = async (/** @type {any} */ x) => achatsControles(AN, 'FCI', { jeuActif: async () => ({ cle: 'j', valeur: { version_code: (await import('../compta/faits/facture-recue.js')).VERSION_FACTURE_RECUE, docs: [], ...x } }), faitsDuDoc: async () => [] });
  const neuf = /** @type {any} */ (await essai({ noms_a_voir: 2, noms_a_voir_noms: NOMS_TIERS }));
  assert.deepEqual(neuf.nomsAVoir, NOMS_TIERS);
  assert.ok(!/nom\(s\) de fichier à voir/.test(String(neuf.raison)));
  assert.equal(/** @type {any} */ (await essai({ noms_a_voir: 2 })).nomsAVoir, null);
  assert.deepEqual(/** @type {any} */ (await essai({ noms_a_voir: 0 })).nomsAVoir, []);
});

test('32-5 A9 : famille 7 (notes de frais) inchangée mot pour mot, avec ou sans les noms dits ; jeu des frais non touché', () => {
  const cfg = /** @type {any} */ (reglesDe('FCI'));
  const ea = entreeAchats(cfg);
  // fournisseur réel de config (motif lu à l'exécution, jamais écrit ici) avec l'empreinte d'un n° de TVA inventé
  const motif = ea.fournisseurs[0].motif.replace(/\\b/g, '');
  const cfg2 = { ...cfg, documents: cfg.documents.map((/** @type {any} */ d) => (d === ea ? { ...d, fournisseurs: [{ ...d.fournisseurs[0], tva_sha256: empreinteTva(TVA_A) }], tiers_hors_fournisseurs: TIERS } : d)) };
  const L = (/** @type {string} */ id, /** @type {string} */ d, /** @type {number} */ m, /** @type {string} */ lib) => ({ id, compte: 'fci-ca-courant', date: d, montant: m, libelle: lib });
  const lignes = [L('n1', `${AN}-12-31`, -12000, '31.12 Virement Web Gerant frais decembre'), L('n2', `${AN}-12-31`, -3000, '31.12 Virement Web Gerant frais km decembre'), // inventé
    L('p1', `${AN}-06-03`, -300000, `03.06 Virement Web ${motif}`)]; // inventé
  const achats = (/** @type {any} */ nomsAVoir) => ({ familles: [15], lu: true, complet: true, raison: null, factures: FACT, nomsAVoir });
  const a = jugerBanqueEntite({ an: AN, lignes, cfg: cfg2, achats: achats(NOMS_TIERS) });
  const b = jugerBanqueEntite({ an: AN, lignes, cfg: cfg2, achats: achats([]) });
  const f7 = (/** @type {any} */ j) => j.lignes.filter((/** @type {any} */ l) => l.famille === 7).map((/** @type {any} */ l) => [l.id, l.statut, l.raison, l.preuve]);
  assert.equal(f7(a).length, 2);
  assert.deepEqual(f7(a), f7(b));
  assert.equal(a.lignes.find((/** @type {any} */ l) => l.id === 'p1').statut, 'reliee');
  assert.deepEqual([a.achatsDits.length, b.achatsDits.length], [1, 0]);
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19');
  // le jeu des frais n'est pas une entrée de ce calcul : son hors_motif n'est lu que par l'entrée « frais » (aucun code de ce lot ne l'écrit)
  assert.ok(!('tiers_hors_fournisseurs' in (entreeDe('FCI', 'frais') || {})));
});

test('32-5 A10 : config FCI : liste des tiers hors fournisseurs, chacun avec motif et source ; aucun n° comme motif', () => {
  const ea = /** @type {any} */ (entreeAchats(reglesDe('FCI')));
  assert.ok(Array.isArray(ea.tiers_hors_fournisseurs) && ea.tiers_hors_fournisseurs.length >= 1);
  for (const t of ea.tiers_hors_fournisseurs) { assert.ok(t.id && t.motif && String(t.source).length > 30); new RegExp(t.motif); assert.ok(!/\\d/.test(t.motif)); }
});

// ——— Ventes : étape C, lien encaissement-facture par client et TTC uniques des deux côtés ———
const { jugerVentes, RAISONS_VENTES: RV, soldesClientsN1 } = await import('../compta/faits/ventes-entite.js');
const { RAISONS_FACTURES: RF } = await import('../compta/faits/facture-emise.js');
const netV = (/** @type {string} */ l) => l.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\d\d\.\d\d\s+/, '');
const enc = (/** @type {string} */ id, /** @type {string} */ date, /** @type {number} */ montant, /** @type {string} */ libelle) => ({ id, compte: 'c', date, montant, libelle, famille: 12, annee: true });
/** facture émise inventée (toutes : même sans n°) */
const FE = (/** @type {string} */ cle, /** @type {string | null} */ numero, /** @type {string | null} */ date, /** @type {string | null} */ client, /** @type {number | null} */ ttc, /** @type {string[]} */ raisons = []) => ({ cle, numero, date, client, ttc, raisons });
const ALPHA = FE('doc:901', '901', '2025-05-25', 'CLIENT ALPHA', 90000); // inventé
const FEC_OK = { lu: true, comptes: [{ auxLib: 'Client Alpha', solde: 0 }, { auxLib: 'Client Gamma', solde: 5000 }] }; // inventé
/** ventes contrôlées (avec n°) tirées de « toutes » : forme de ventesControlees */
const ctl = (/** @type {any[]} */ toutes) => toutes.filter((f) => f.numero).map((f) => ({ cle: f.cle, numero: f.numero, date: f.date, client: f.client, ttc: f.ttc, aProuver: f.raisons[0] || null, raisons: f.raisons }));
const jugerC = (/** @type {any[]} */ it, /** @type {any[]} */ toutes, /** @type {any} */ o = {}) => jugerVentes({ an: 2025, it, pris: new Set(), net: netV, ventes: ctl(toutes), etapeC: { manque: [], factures: toutes, fecN1: FEC_OK, ...o } });
const etatV = (/** @type {any} */ r, /** @type {number} */ i) => (r.reliees.has(i) ? r.preuves.get(i) : r.raisons.get(i));
const E1 = enc('e1', '2025-05-28', 90000, '28.05 Virement Client Alpha prestation'); // inventé

test('32-5 V1 : client, TTC, facture et encaissement uniques, solde N-1 du client à 0 : relié par l’étape C', () => {
  const r = jugerC([E1], [ALPHA]);
  assert.equal(etatV(r, 0), 'doc:901');
  // sans l'étape C (appelant d'avant) : raison d'avant
  assert.equal(jugerVentes({ an: 2025, it: [E1], pris: new Set(), net: netV, ventes: ctl([ALPHA]) }).raisons.get(0), RV.sansNumero);
});

test('32-5 V2 : seule raison « n° en double » avec un autre client non candidat : relié ; même client ou candidat : lien à confirmer', () => {
  const a = FE('doc:901a', '901', '2025-05-25', 'CLIENT ALPHA', 90000, [RF.double]), b = FE('doc:901b', '901', '2025-09-25', 'CLIENT BETA', 40000, [RF.double]); // inventé
  assert.equal(etatV(jugerC([E1], [a, b]), 0), 'doc:901a');
  // même client
  const b2 = FE('doc:901b', '901', '2025-04-02', 'CLIENT ALPHA', 40000, [RF.double]); // inventé
  assert.equal(etatV(jugerC([E1], [a, b2]), 0), 'vente : facture 901 vue en base, lien à confirmer : n° en double avec une facture candidate ou du même client');
});

test('32-5 V3 : solde N-1 du client non nul : lettrage non rangé ; client introuvable, en double ou FEC absent : pièces non lues', () => {
  const gamma = FE('doc:902', '902', '2025-05-25', 'CLIENT GAMMA', 90000), eg = enc('e2', '2025-05-28', 90000, 'Virement Client Gamma'); // inventé
  assert.equal(etatV(jugerC([eg], [gamma]), 0), 'vente : facture 902 vue en base, lien à confirmer : lettrage de l\'exercice précédent non rangé (solde du client non nul)');
  const NONLU = 'vente : facture 901 vue en base, lien à confirmer : pièces de l\'exercice précédent du client non lues';
  assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: { lu: false, comptes: [] } }), 0), NONLU);
  assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: { lu: true, comptes: [] } }), 0), NONLU);
  assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: { lu: true, comptes: [{ auxLib: 'CLIENT ALPHA', solde: 0 }, { auxLib: 'Client  Alpha', solde: 0 }] } }), 0), NONLU);
});

test('32-5 V4 : soldesClientsN1 : par compte auxiliaire 411 (aux_lib), somme débit − crédit ; jamais le total du collectif', () => {
  const f = (/** @type {string} */ c, /** @type {string | null} */ n, /** @type {string | null} */ lib, /** @type {number} */ d, /** @type {number} */ k) => ({ compte_fec: c, champs: { aux_num: n, aux_lib: lib, debit: d, credit: k } });
  // ligne 411 sans compte auxiliaire : non lu, test R3
  const s = soldesClientsN1([f('411', 'CA', 'Client Alpha', 1000, 0), f('411', 'CA', 'Client Alpha', 0, 1000), f('411', 'CB', 'Client Beta', 500, 0), f('411', 'CC', 'Client Gamma', 0, 500), f('512', null, null, 0, 500)]); // inventé
  assert.deepEqual(s, { lu: true, comptes: [{ aux: 'CA', auxLib: 'Client Alpha', solde: 0 }, { aux: 'CB', auxLib: 'Client Beta', solde: 500 }, { aux: 'CC', auxLib: 'Client Gamma', solde: -500 }], ouverts: [] }); // inventé
  assert.deepEqual(soldesClientsN1(null), { lu: false, comptes: [] });
  // montant illisible : non lu (jamais un 0 créé)
  assert.deepEqual(soldesClientsN1([f('411', 'CA', 'Client Alpha', /** @type {any} */ (null), 0)]), { lu: false, comptes: [] });
});

test('32-5 V5 : deux factures du client à ce TTC (dont une sans n° ou bloquée) : aucun lien', () => {
  for (const autre of [FE('doc:x', null, '2025-05-01', 'CLIENT ALPHA', 90000, [RF.numero]), FE('doc:y', '905', '2025-05-02', 'CLIENT ALPHA', 90000, [RF.somme])]) { // inventé
    assert.match(String(etatV(jugerC([E1], [ALPHA, autre]), 0)), /^vente : facture (901|sans n° lu|905), (901|sans n° lu|905) vue en base, lien à confirmer : plusieurs factures du client à ce TTC$/);
  }
});

test('32-5 V6 : deux encaissements du client au même montant (dont un à n° refusé par A) : aucun lien pour les deux', () => {
  // n° sans facture
  const e2 = enc('e2', '2025-06-02', 90000, '02.06 Virement Client Alpha Fact 999'); // inventé
  const r = jugerC([E1, e2], [ALPHA]);
  assert.equal(etatV(r, 0), 'vente : facture 901 vue en base, lien à confirmer : plusieurs encaissements du client à ce montant');
  assert.equal(r.reliees.size, 0);
  const r2 = jugerC([E1, enc('e3', '2025-06-02', 90000, 'Virement Client Alpha')], [ALPHA]); // inventé
  assert.equal(r2.reliees.size, 0);
  assert.deepEqual([etatV(r2, 0), etatV(r2, 1)].map((x) => /plusieurs encaissements/.test(String(x))), [true, true]);
});

test('32-5 V7 : facture bloquée par une autre raison, ou datée après l’encaissement : lien à confirmer avec cette raison', () => {
  assert.equal(etatV(jugerC([E1], [FE('doc:901', '901', '2025-05-25', 'CLIENT ALPHA', 90000, [RF.doublon])]), 0), `vente : facture 901 vue en base, lien à confirmer : ${RF.doublon}`); // inventé
  assert.equal(etatV(jugerC([E1], [FE('doc:901', '901', '2025-05-30', 'CLIENT ALPHA', 90000)]), 0), 'vente : facture 901 vue en base, lien à confirmer : facture datée après l\'encaissement'); // inventé
});

test('32-5 V8 : jeu des factures incomplet ou facture sans TTC ou client lu : aucune étape C, raison actuelle complétée', () => {
  assert.equal(etatV(jugerC([E1], [ALPHA], { manque: ['1 fichier(s) du dossier non lu(s)'] }), 0), `${RV.sansNumero} ; lien par client et TTC impossible : 1 fichier(s) du dossier non lu(s)`);
  assert.equal(etatV(jugerC([E1], [ALPHA, FE('doc:z', '906', '2025-01-01', null, 1000)]), 0), `${RV.sansNumero} ; lien par client et TTC impossible : facture émise sans TTC ou client lu`); // inventé
});

test('32-5 V9 : n° imprimé, deux clients, montant différent d’un centime : pas d’étape C, raison actuelle', () => {
  assert.equal(etatV(jugerC([enc('e', '2025-05-28', 90000, 'Virement Client Alpha Fact 999')], [ALPHA]), 0), `${RV.sansFacture} (n° 999)`); // inventé
  const ab = FE('doc:b', '907', '2025-01-01', 'CLIENT BETA', 1000); // inventé
  assert.equal(etatV(jugerC([enc('e', '2025-05-28', 90000, 'Virement Client Alpha Client Beta')], [ALPHA, ab]), 0), RV.clientNonLu); // inventé
  assert.equal(etatV(jugerC([enc('e', '2025-05-28', 90001, 'Virement Client Alpha')], [ALPHA]), 0), RV.sansNumero); // inventé
});

test('32-5 V10 : facture déjà touchée par A (acompte) : pas candidate ; ordre des lignes sans effet', () => {
  // acompte
  const a1 = enc('a', '2025-05-26', 30000, 'Virement Client Alpha Fact 901'); // inventé
  const r = jugerC([a1, E1], [ALPHA]);
  assert.equal(etatV(r, 0), 'doc:901');
  assert.equal(etatV(r, 1), RV.reste);
  const g = FE('doc:903', '903', '2025-05-20', 'CLIENT ALPHA', 50000), e5 = enc('e5', '2025-05-29', 50000, 'Virement Client Alpha'); // inventé
  const x = jugerC([E1, e5], [ALPHA, g]), y = jugerC([e5, E1], [ALPHA, g]);
  assert.deepEqual([etatV(x, 0), etatV(x, 1)], [etatV(y, 1), etatV(y, 0)]);
  assert.deepEqual([etatV(x, 0), etatV(x, 1)], ['doc:901', 'doc:903']);
});

test('32-5 V11 : crédit d’une autre famille (compte courant) au montant d’une facture : non concerné', () => {
  const cc = { ...E1, famille: 10 };
  assert.equal(jugerC([cc], [ALPHA]).raisons.size, 0);
});

test('32-5 V12 : ventesEtapeC : toutes les factures du jeu (copie écartée, « ordre » retiré), manques du jeu dits ; jeu absent = manque', async () => {
  const { ventesEtapeC, rangerDocuments: ranger } = await import('../api/_compta_faits_documents.js');
  const { chiffresSociete } = await import('../api/_config.js');
  const siren = String(chiffresSociete('fci').siren).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  const t = (/** @type {string} */ n, /** @type {string} */ date, /** @type {string} */ ttc) => [' EMETTEUR - 1 rue Exemple', '      CLIENT ALPHA', '      2 rue du Client', '      FACTURE', ' Date    Numéro de facture    Votre référence', ` ${date}     ${n}     REF${n}`,
    ' Base HT   Taux TVA   Montant TVA   Total HT  1,000.00 €', ' 1,000.00 €   20.00   200.00 €   Total TVA  200.00 €', ` Total TTC  ${ttc}`, ` Siren ${siren} 000 17`].join('\n'); // inventé
  /** @type {Record<string, string>} */ const textes = { a: t('901', '10/03/2025', '1,200.00 €'), b: t('901', '10/03/2025', '1,200.00 €') + '\n', c: t('903', '20/03/2025', '1,500.00 €') }; // inventé
  const fichiers = [{ id: 'a', nom: '2025-03-10 - Facture 901 - FCI.pdf' }, { id: 'b', nom: '2025-03-10 - Facture 901 - copie 2 - FCI.pdf' }, { id: 'c', nom: '2025-03-20 - Facture 903 - FCI.pdf' }];
  const sha = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
  const faits = creerFaits(stockageMemoire());
  assert.deepEqual(await ventesEtapeC(2025, 'FCI', faits), { manque: ['jeu des factures émises absent ou d\'une autre version'], factures: [] });
  const d = { faits, lister: async () => ({ ok: true, fichiers, horsMotif: [] }), telecharger: async (/** @type {any} */ _, /** @type {string} */ id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') };
  assert.equal((await ranger('at', 2025, { documents: Object.keys(textes).map((id) => ({ id, empreinte: sha(textes[id]), texte: textes[id] })) }, d, 'FCI', 'ventes')).ok, true);
  const r = await ventesEtapeC(2025, 'FCI', faits);
  assert.deepEqual(r.manque, ['1 n° manquant(s) dans la séquence']); // 902 absent : unicité impossible à prouver
  assert.deepEqual(r.factures.map((f) => [f.numero, f.client, f.ttc, f.date]).sort(), [['901', 'CLIENT ALPHA', 120000, '2025-03-10'], ['903', 'CLIENT ALPHA', 150000, '2025-03-20']]); // inventé
  assert.match(String(r.factures.find((f) => f.numero === '903')?.raisons[0]), /HT \+ TVA/);
});

test('32-5 V13 : classement : étape C passée par jugerBanqueEntite (famille 12 réelle de config), clé du FEC N-1 dans le jeu', async () => {
  const { jeuBanqueEntite } = await import('../compta/faits/banque-entite.js');
  const cfg = reglesDe('FCI');
  const l = { id: 'e1', compte: 'fci-ca-courant', date: '2025-05-28', montant: 90000, libelle: '28.05 Virement Client Alpha prestation' }; // inventé
  const ventesC = { manque: [], factures: [ALPHA], fecN1: FEC_OK, fecN1Cle: 'jeu:fec-fci:2024:inventé' };
  const j = jugerBanqueEntite({ an: 2025, lignes: [l], cfg, ventes: ctl([ALPHA]), ventesC });
  const x = /** @type {any} */ (j.lignes[0]);
  assert.equal(x.famille, 12);
  assert.deepEqual([x.statut, x.preuve], ['reliee', 'doc:901']);
  assert.equal(jugerBanqueEntite({ an: 2025, lignes: [l], cfg, ventes: ctl([ALPHA]) }).lignes[0].statut, 'a-prouver');
  const { jeu } = jeuBanqueEntite('FCI', 2025, { lignes: [l], releves: 'jeu:r', ventes: ctl([ALPHA]), ventesC }, new Date('2026-12-21T12:00:00Z'));
  assert.equal(jeu[1].fec_n1, 'jeu:fec-fci:2024:inventé');
});

// ——— Relecture « non » du 28/12/2026 (/tmp/l325-relecture.md) : un test par GRAVE et MOYEN, écrit avant la correction ———
test('32-5 R1 (GRAVE 1) : reste dû d’autres factures du client égal au montant : aucun lien C (unicité sur les restes dus)', () => {
  const f801 = FE('doc:801', '801', '2025-05-01', 'CLIENT ALPHA', 150000), f802 = FE('doc:802', '802', '2025-05-02', 'CLIENT ALPHA', 190000), f803 = FE('doc:803', '803', '2025-05-03', 'CLIENT ALPHA', 90000); // inventé
  const a1 = enc('a1', '2025-05-10', 60000, 'Virement Client Alpha Fact 801'), a2 = enc('a2', '2025-05-11', 100000, 'Virement Client Alpha Fact 802'); // inventé
  const r = jugerC([a1, a2, E1], [f801, f802, f803]);
  assert.deepEqual([etatV(r, 0), etatV(r, 1)], ['doc:801', 'doc:802']);
  assert.equal(r.reliees.has(2), false, 'S4 : l’étape B a refusé (plusieurs candidats), l’étape C ne relie pas');
  assert.equal(etatV(r, 2), 'vente : facture 803, 801, 802 vue en base, lien à confirmer : plusieurs factures ou plusieurs encaissements candidats à l\'étape B');
  // une seule autre facture touchée garde ce reste dû, datée après l’encaissement (B ne la voit pas) : aucun lien C non plus
  const g = FE('doc:804', '804', '2025-06-01', 'CLIENT ALPHA', 150000), ag = enc('ag', '2025-06-10', 60000, 'Virement Client Alpha Fact 804'); // inventé
  const r2 = jugerC([ag, E1], [g, f803]);
  assert.equal(etatV(r2, 0), 'doc:804');
  assert.equal(etatV(r2, 1), 'vente : facture 803, 804 vue en base, lien à confirmer : autre facture du client avec un reste dû égal au montant');
  // sans reste dû égal : le lien C reste fait
  // reste dû 400 ≠ 900
  const f805 = FE('doc:805', '805', '2025-05-03', 'CLIENT ALPHA', 100000), a5 = enc('a5', '2025-05-10', 60000, 'Virement Client Alpha Fact 805'); // inventé
  const r3 = jugerC([a5, E1], [f805, f803]);
  assert.deepEqual([etatV(r3, 0), etatV(r3, 1)], ['doc:805', 'doc:803']);
});

test('32-5 R2 (GRAVE 2, MOYEN 4) : ventesEtapeC applique la règle « sans date » du lot 72b, mêmes raisons que ventesControlees ; aucun lien C', async () => {
  const { ventesEtapeC, ventesControlees } = await import('../api/_compta_faits_documents.js');
  const { chiffresSociete } = await import('../api/_config.js');
  const siren = String(chiffresSociete('fci').siren).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  const t = (/** @type {string} */ n, /** @type {string} */ date, /** @type {string} */ ttc, tva = '200.00') => [' EMETTEUR - 1 rue Exemple', '      CLIENT ALPHA', '      2 rue du Client', '      FACTURE', ' Date    Numéro de facture    Votre référence', ` ${date}     ${n}     REF${n}`, // inventé
    ' Base HT   Taux TVA   Montant TVA   Total HT  1,000.00 €', ` 1,000.00 €   20.00   ${tva} €   Total TVA  ${tva} €`, ` Total TTC  ${ttc}`, ` Siren ${siren} 000 17`].join('\n'); // inventé
  /** @type {Record<string, string>} */ const textes = { a: t('905', '10/03/2025', '1,200.00 €'), b: t('905', '2/3/2025', '1,250.00 €', '250.00'), c: t('904', '20/03/2025', '1,300.00 €', '300.00') }; // inventé
  // 2e version sans date certaine ; 904 hors ordre
  const fichiers = [{ id: 'a', nom: '2025-03-10 - Facture 905 - FCI.pdf' }, { id: 'b', nom: '2025 - Facture 905 - copie 2 - FCI.pdf' }, { id: 'c', nom: '2025-03-20 - Facture 904 - FCI.pdf' }];
  const sha = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
  const faits = creerFaits(stockageMemoire());
  const d = { faits, lister: async () => ({ ok: true, fichiers, horsMotif: [] }), telecharger: async (/** @type {any} */ _, /** @type {string} */ id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') };
  assert.equal((await rangerDocuments('at', 2025, { documents: Object.keys(textes).map((id) => ({ id, empreinte: sha(textes[id]), texte: textes[id] })) }, d, 'FCI', 'ventes')).ok, true);
  const c = await ventesEtapeC(2025, 'FCI', faits), ctlr = await ventesControlees(2025, 'FCI', faits);
  const datee = c.factures.find((f) => f.numero === '905' && f.date);
  assert.ok(datee && datee.raisons.includes(RF.sansDate), 'version datée : raison « sans date » du lot 72b');
  const jeuV = /** @type {any} */ ((await faits.jeuActif('documents-fci-ventes', 2025))?.valeur);
  assert.ok(jeuV.docs.some((/** @type {any} */ x) => (x.a_prouver || []).includes(RF.ordre)), 'le jeu porte « ordre » (non bloquant)');
  assert.equal(ctlr.length, 3);
  for (const f of ctlr) assert.deepEqual(c.factures.find((g) => g.cle === f.cle)?.raisons, f.raisons, 'mêmes raisons que ventesControlees');
  const e = enc('e', '2025-04-10', 120000, 'Virement Client Alpha'); // inventé
  const r = jugerVentes({ an: 2025, it: [e], pris: new Set(), net: netV, ventes: ctlr, etapeC: { ...c, fecN1: FEC_OK } });
  assert.equal(r.reliees.size, 0);
  assert.equal(etatV(r, 0), `vente : facture 905 vue en base, lien à confirmer : ${RF.sansDate}`);
  // même facture sans la raison : relié (la raison seule empêche le lien)
  assert.equal(etatV(jugerC([e], [FE('doc:x', '905', '2025-03-10', 'CLIENT ALPHA', 120000)]), 0), 'doc:x');
});

test('32-5 R3 (MOYEN 2) : ligne 411 du FEC N-1 sans compte auxiliaire : pièces non lues, aucun lien', () => {
  const f = (/** @type {string | null} */ n, /** @type {string | null} */ lib, /** @type {number} */ dd, /** @type {number} */ k) => ({ compte_fec: '411000', champs: { aux_num: n, aux_lib: lib, debit: dd, credit: k } });
  const s = soldesClientsN1([f('CA', 'Client Alpha', 1000, 0), f('CA', 'Client Alpha', 0, 1000), f(null, null, 0, 700)]); // inventé
  assert.deepEqual(s, { lu: false, comptes: [] });
  assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: s }), 0), 'vente : facture 901 vue en base, lien à confirmer : pièces de l\'exercice précédent du client non lues');
});

test('32-5 R4 (MOYEN 3) : cause « OD hors liquidation » seulement s’il y a une OD hors liquidation lue, ou grand livre non lu', () => {
  const liasse = liasseTva(JEU_LIASSE());
  const causes = (/** @type {any} */ r) => [r.totaux.collectee.comparaison.causes_possibles, r.totaux.deductible.comparaison.causes_possibles];
  const sansOd = calculerCa3(base({ cabinet: { ...LU, ecritures: GL.filter((x) => x.piece !== 'OD-1') }, liasse }));
  for (const c of causes(sansOd)) assert.ok(!c.includes(RAISONS_CA3.causeOdLiasse), 'aucune OD hors liquidation : cause non dite');
  for (const c of causes(calculerCa3(base({ cabinet: LU, liasse })))) assert.ok(c.includes(RAISONS_CA3.causeOdLiasse), 'OD lue : cause dite');
  // relecture 2 du 28/12/2026 (FAIBLE 1) : grand livre non lu : sa propre cause (test 32-6 G3)
  for (const c of causes(calculerCa3(base({ cabinet: { etat: 'non-lu' }, liasse })))) assert.ok(c.includes(RAISONS_CA3.causeGlNonLu), 'grand livre non lu : cause possible');
});

test('32-5 R5 (FAIBLE 1, 2) : jeu liasse absent nommé avec l’entité ; arrondi à l’euro dit seulement si le total de l’appli a des centimes', async () => {
  assert.match(String(liasseTva(null, 'liasse-fci').collectee.raison), /jeu liasse-fci de l'exercice absent/);
  const r = calculerCa3(base({ cabinet: LU, liasse: liasseTva(JEU_LIASSE()) }));
  for (const c of ['collectee', 'deductible']) {
    const t = /** @type {any} */ (r.totaux)[c];
    assert.equal(t.comparaison.causes_possibles.includes(RAISONS_CA3.causeArrondi), Number(t.valeur) % 100 !== 0);
  }
});

test('32-5 R6 (MOYEN 1) : rangerClassementEntite branche l’étape C : jeu FEC N-1 lu, clé dans le classement, encaissement relié par C', async () => {
  const { rangerClassementEntite } = await import('../api/_compta_faits_releves.js');
  const { cleJeu, cleFin } = await import('../api/_faits.js');
  const { chiffresSociete } = await import('../api/_config.js');
  const siren = String(chiffresSociete('fci').siren).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  const texte = [' EMETTEUR - 1 rue Exemple', '      CLIENT ALPHA', '      2 rue du Client', '      FACTURE', ' Date    Numéro de facture    Votre référence', ' 10/03/2025     901     REF901',
    ' Base HT   Taux TVA   Montant TVA   Total HT  1,000.00 €', ' 1,000.00 €   20.00   200.00 €   Total TVA  200.00 €', ' Total TTC  1,200.00 €', ` Siren ${siren} 000 17`].join('\n'); // inventé
  const sha = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
  const MT = new Date('2026-12-21T00:00:00Z');
  const monter = async (/** @type {boolean} */ avecFec, nbJeu = 2) => {
    const faits = creerFaits(stockageMemoire());
    const d = { faits, lister: async () => ({ ok: true, fichiers: [{ id: 'a', nom: '2025-03-10 - Facture 901 - FCI.pdf' }], horsMotif: [] }), telecharger: async () => ({ empreinte: sha(texte) }), classement: async () => ({ ok: true }), maintenant: MT };
    assert.equal((await rangerDocuments('at', 2025, { documents: [{ id: 'a', empreinte: sha(texte), texte }] }, d, 'FCI', 'ventes')).ok, true);
    const R = 'c'.repeat(64), rel = { regle: 'r', version_code: 'v', complet: true, docs: [{ doc: `doc:${R}:v1`, compte: 'fci-ca-courant' }], docs_sans_fait: 0, manquants: [], a_prouver: [], compteurs: {}, comptes: [] };
    await faits.ajouter([[cleJeu('releves-fci', 2025, rel), rel], [cleFin('releves-fci', 2025, MT), { jeu: cleJeu('releves-fci', 2025, rel) }]]);
    if (avecFec) {
      const F = 'f'.repeat(64), lignes = [{ compte_fec: '411000', journal_fec: 'VE', date: '2024-02-01', libelle_imprime: 'x', champs: { aux_num: 'CA', aux_lib: 'Client Alpha', debit: 5000, credit: 0 } }, // inventé
        { compte_fec: '411000', journal_fec: 'BQ', date: '2024-03-01', libelle_imprime: 'x', champs: { aux_num: 'CA', aux_lib: 'Client Alpha', debit: 0, credit: 5000 } }]; // inventé
      await faits.ajouter(lignes.map((l, i) => [`fait:fec:${F}:o${i}:fec-entite-v1`, { ...l, texte_sha: F }]));
      const v = { doc: `doc:${F}:fec-entite-v1`, lignes: nbJeu };
      await faits.ajouter([[cleJeu('fec-fci', 2024, v), v], [cleFin('fec-fci', 2024, MT), { jeu: cleJeu('fec-fci', 2024, v) }]]);
    }
    const journal = async () => new Map([[R, { releve: {}, lignes: [{ rang: 1, date_op: '2025-04-10', montant: 120000, libelle: '10.04 Virement Client Alpha prestation' }] }]]); // inventé
    const r = await rangerClassementEntite(2025, 'FCI', { faits, journal, autres: async () => [], maintenant: MT });
    assert.equal(r.ok, true, r.erreur);
    const jeu = /** @type {any} */ ((await faits.jeuActif('classement-fci', 2025))?.valeur);
    const o = Object.fromEntries(jeu.colonnes.map((/** @type {string} */ k, /** @type {number} */ i) => [k, jeu.lignes[0][i]]));
    return { jeu, o };
  };
  const avec = await monter(true);
  assert.match(String(avec.jeu.fec_n1), /^jeu:fec-fci:2024:/);
  assert.equal(avec.o.famille, 12);
  assert.deepEqual([avec.o.statut, String(avec.o.preuve).startsWith('doc:')], ['reliee', true]);
  const sans = await monter(false);
  assert.equal(sans.jeu.fec_n1, null);
  assert.equal(sans.o.statut, 'a-prouver');
  assert.match(String(sans.o.raison), /pièces de l'exercice précédent du client non lues/);
  // relecture 2 du 28/12/2026 (FAIBLE 3) : nombre de faits lus ≠ champ « lignes » du jeu FEC N-1 : FEC non lu, aucun lien
  const ecart = await monter(true, 3);
  assert.equal(ecart.o.statut, 'a-prouver');
  assert.match(String(ecart.o.raison), /pièces de l'exercice précédent du client non lues/);
});

// ——— Lot FCI-32-6 : avis avant code (/tmp/l326-avis.md, « pro ») : MOYEN 1, MOYEN 2, FAIBLE 1 ; tests écrits avant le code ———

test('32-6 M1 (MOYEN 1) : « liasse lue » concorde avec la vraie liasse IS (rangerLiasseEntite), 4 formes de jeu, exercice et N-1', async () => {
  const { rangerLiasseEntite } = await import('../api/_compta_liasse_entite.js');
  const { cleJeu, cleFin } = await import('../api/_faits.js');
  const AN = 2025, CFG = { comptes: { 'banque-x': '512000' }, comptes_a_prouver: {}, alternatives: {} };
  const b = (/** @type {number} */ d, /** @type {number} */ k) => ({ debit: d, credit: k, solde: d - k, statut: 'prouve' });
  const journal = { balance: { '101300': b(0, 1000), '512000': b(1000, 0) }, statuts: [], controles: { ok: true, a_prouver: [], soldes_banque: [{ compte: 'banque-x', num: '512000', date: `${AN}-12-31`, egal: true }] } }; // inventé
  const doc = (/** @type {number} */ i) => `doc:${'c'.repeat(63)}${i}:v`;
  // 4 formes : un document avec cases, deux documents, aucune case, jeu absent ; a_prouver vide partout (effet visible = celui de la règle seule)
  const formes = [{ docs: [doc(0)], cases: { '2033-D|870': { etat: 'imprime', centimes: 400000 } }, a_prouver: [] }, // inventé
    { docs: [doc(0), doc(1)], cases: { '2033-D|870': { etat: 'imprime', centimes: 400000 } }, a_prouver: [] }, // inventé
    { docs: [doc(0)], cases: {}, a_prouver: [] }, null];
  const monter = async (/** @type {any} */ n, /** @type {any} */ n1) => {
    const faits = creerFaits(stockageMemoire());
    /** @type {[string, any][]} */ const p = [];
    const jeu = (/** @type {string} */ mot, /** @type {number} */ an, /** @type {any} */ c) => { const k = cleJeu(mot, an, c); p.push([k, c], [cleFin(mot, an, new Date('2026-01-02T00:00:00Z')), { jeu: k }]); };
    jeu('journal-chelsy', AN, journal);
    if (n) jeu('liasse-chelsy', AN, n);
    if (n1) jeu('liasse-chelsy', AN - 1, n1);
    await faits.ajouter(p);
    const r = await rangerLiasseEntite(AN, 'CHELSY', { faits, cfg: CFG, maintenant: new Date('2026-01-03T00:00:00Z') });
    return { r, v: (await faits.jeuActif('liasse-appli-chelsy', AN)).valeur };
  };
  for (const f of formes) {
    // exercice : effet = « plaquette » rendue (lue), sources.liasse, a_prouver_plaquette sans la raison de non-lecture
    const ex = await monter(f, null);
    assert.equal(ex.r.plaquette, liasseLue(f).lue, `exercice : ${JSON.stringify(f && { docs: f.docs.length, cases: Object.keys(f.cases).length })}`);
    assert.equal(ex.v.sources.liasse === null, f === null);
    // exercice précédent : effet = n1 (982 reprise de la 870 lue, ou raison de non-lecture « aucune ou plusieurs plaquettes rangées »)
    const pr = await monter(formes[0], f), c982 = pr.v.cases['2033-D|982'];
    const lue1 = f !== null && !/aucune ou plusieurs plaquettes rangées/.test(String(c982.raison));
    assert.equal(lue1, liasseLue(f).lue, `N-1 : ${JSON.stringify(f && { docs: f.docs.length, cases: Object.keys(f.cases).length })} (${c982.raison})`);
    if (liasseLue(f).lue) assert.equal(c982.appli, 4000); // inventé
  }
});

const FEC_LIGNE = (/** @type {string} */ c, /** @type {string | null} */ n, /** @type {string | null} */ lib, /** @type {number} */ d, /** @type {number} */ k) => ({ compte_fec: c, champs: { aux_num: n, aux_lib: lib, debit: d, credit: k } });
const NONLU_901 = 'vente : facture 901 vue en base, lien à confirmer : pièces de l\'exercice précédent du client non lues';

test('32-6 M2 (MOYEN 2) : pièce ouverte au 416 ou au 4191 du client au FEC N-1 (411 soldé) : FEC N-1 non lu pour ce client, aucun lien', () => {
  const solde411 = [FEC_LIGNE('411000', 'CA', 'Client Alpha', 1000, 0), FEC_LIGNE('411000', 'CA', 'Client Alpha', 0, 1000)]; // inventé
  for (const autre of [FEC_LIGNE('419100', 'CA', 'Client Alpha', 0, 30000), FEC_LIGNE('416000', 'CA', 'Client Alpha', 30000, 0), FEC_LIGNE('416000', 'CD', 'Client Alpha', 30000, 0)]) { // inventé
    const s = soldesClientsN1([...solde411, autre]);
    assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: s }), 0), NONLU_901, `${autre.compte_fec} ${autre.champs.aux_num}`);
  }
  // pièces soldées sur ces comptes : sans effet, relié
  const s2 = soldesClientsN1([...solde411, FEC_LIGNE('419100', 'CA', 'Client Alpha', 0, 30000), FEC_LIGNE('419100', 'CA', 'Client Alpha', 30000, 0)]); // inventé
  assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: s2 }), 0), 'doc:901');
  // pièce ouverte d'un autre client : sans effet pour Client Alpha
  const s3 = soldesClientsN1([...solde411, FEC_LIGNE('411000', 'CB', 'Client Beta', 0, 0), FEC_LIGNE('419100', 'CB', 'Client Beta', 0, 30000)]); // inventé
  assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: s3 }), 0), 'doc:901');
});

test('32-6 M2b (MOYEN 2) : ligne 416, 418 ou 419 du FEC N-1 sans compte auxiliaire : FEC N-1 non lu pour tous, aucun lien', () => {
  const s = soldesClientsN1([FEC_LIGNE('411000', 'CA', 'Client Alpha', 1000, 0), FEC_LIGNE('411000', 'CA', 'Client Alpha', 0, 1000), FEC_LIGNE('419100', null, null, 0, 30000)]); // inventé
  assert.equal(s.lu, false);
  assert.equal(etatV(jugerC([E1], [ALPHA], { fecN1: s }), 0), NONLU_901);
});

test('32-6 F1 (FAIBLE 1) : le texte « regle » du jeu classement décrit l\'étape C et les noms à voir tiers par tiers', async () => {
  const { jeuBanqueEntite } = await import('../compta/faits/banque-entite.js');
  const { jeu } = jeuBanqueEntite('FCI', 2025, { lignes: [], releves: 'jeu:r' }, new Date('2026-12-21T12:00:00Z'));
  const r = String(jeu[1].regle);
  assert.match(r, /étape C, ligne sans n°/);
  assert.match(r, /solde du client au FEC de l'exercice précédent/);
  assert.match(r, /noms à voir jugés tiers par tiers/);
});

test('32-6 F4 (FAIBLE 4) : deux encaissements du client au même montant, l\'autre hors exercice : aucun lien (toutes années comptées)', () => {
  const hors = { ...enc('e9', '2026-01-05', 90000, '05.01 Virement Client Alpha'), annee: false }; // inventé
  const r = jugerC([E1, hors], [ALPHA]);
  assert.equal(etatV(r, 0), 'vente : facture 901 vue en base, lien à confirmer : plusieurs encaissements du client à ce montant');
  assert.equal(r.reliees.size, 0);
});

// ——— Lot FCI-32-6 : relecture du 28/12/2026 (/tmp/l326-relecture.md, « non ») : GRAVE 1, GRAVE 2, FAIBLE 1 ; tests écrits avant le code ———

const PLUSIEURS_901 = /^vente : facture 901\w? vue en base, lien à confirmer : plusieurs encaissements à ce montant/;

test('32-6 G1 (GRAVE 1, panne P1) : autre encaissement au même montant qui imprime le n° de la facture sans le nom du client : aucun lien', () => {
  const y = enc('y', '2025-05-29', 90000, '29.05 VIR FACT 901'); // inventé
  const r = jugerC([E1, y], [ALPHA]);
  assert.equal(r.reliees.has(0), false, 'X jamais relié à 901');
  assert.match(String(etatV(r, 0)), PLUSIEURS_901);
  assert.equal(r.reliees.has(1), false);
  // ordre des lignes sans effet
  assert.match(String(etatV(jugerC([y, E1], [ALPHA]), 1)), PLUSIEURS_901);
});

test('32-6 G1b (GRAVE 1, panne P1b) : même cas avec la facture « n° en double » (autre porteur d’un autre client) : aucun lien', () => {
  const a = FE('doc:901a', '901', '2025-05-25', 'CLIENT ALPHA', 90000, [RF.double]), b = FE('doc:901b', '901', '2025-09-25', 'CLIENT BETA', 40000, [RF.double]); // inventé
  const y = enc('y', '2025-05-29', 90000, '29.05 VIR FACT 901'); // inventé
  const r = jugerC([E1, y], [a, b]);
  assert.equal(r.reliees.size, 0);
  assert.match(String(etatV(r, 0)), PLUSIEURS_901);
});

test('32-6 G1c (GRAVE 1) : toute ligne de crédit au même montant non reliée compte (sans nom ni n°, autre famille, hors exercice) ; reliée sans ambiguïté : non', () => {
  const autres = [enc('y1', '2025-06-03', 90000, '03.06 Virement recu'), { ...enc('y2', '2025-06-03', 90000, '03.06 Remise'), famille: 10 }, // inventé
    { ...enc('y3', '2026-01-04', 90000, '04.01 Virement'), annee: false }]; // inventé
  for (const y of autres) {
    const r = jugerC([E1, y], [ALPHA]);
    assert.equal(r.reliees.has(0), false, y.id);
    assert.match(String(etatV(r, 0)), PLUSIEURS_901, y.id);
  }
  // ligne déjà reliée sans ambiguïté (« pris » : virement interne apparié) ou débit au même montant : sans effet, relié
  const r2 = jugerVentes({ an: 2025, it: [E1, { ...enc('y4', '2025-06-03', 90000, 'Virement interne'), famille: 10 }], pris: new Set([1]), net: netV, ventes: ctl([ALPHA]), etapeC: { manque: [], factures: [ALPHA], fecN1: FEC_OK } }); // inventé
  assert.equal(etatV(r2, 0), 'doc:901');
  assert.equal(etatV(jugerC([E1, enc('y5', '2025-06-03', -90000, 'Prlv')], [ALPHA]), 0), 'doc:901'); // inventé
  // ligne reliée par l'étape A à une autre facture au même montant : sans effet, relié
  const g = FE('doc:908', '908', '2025-05-01', 'CLIENT BETA', 90000), yb = enc('yb', '2025-05-29', 90000, 'Virement Client Beta Fact 908'); // inventé
  const r3 = jugerC([E1, yb], [ALPHA, g]);
  assert.deepEqual([etatV(r3, 0), etatV(r3, 1)], ['doc:901', 'doc:908']);
});

test('32-6 G2 (GRAVE 2, panne P6) : périodicité lue avec sa source, grand livre lu : la déductible n’est jamais « prouvee », au plus « a-comparer »', () => {
  const soc = { ...SOC, tva: { periodiciteLue: { 2025: { valeur: 'trimestrielle', source: 'doc:inventé' } } } };
  const sansOd = { ...LU, ecritures: GL.filter((x) => x.piece !== 'OD-1') };
  for (const cabinet of [sansOd, LU]) {
    const r = calculerCa3(base({ societe: soc, cabinet }));
    assert.equal(r.periodicite.statut, 'prouvee', 'la périodicité est bien lue avec sa source');
    for (const q of r.trimestres) for (const c of ['deductible', 'collectee', 'base_ht']) assert.notEqual(/** @type {any} */ (q.cases)[c].statut, 'prouvee', `T${q.t} ${c}`);
    assert.ok(r.trimestres.some((q) => q.cases.deductible.statut === 'a-comparer'), 'trimestre sans OD ni manque : a-comparer');
    assert.notEqual(r.totaux.deductible.statut, 'prouvee');
  }
});

test('32-6 G3 (FAIBLE 1) : grand livre du cabinet non lu : cause dite « grand livre du cabinet non lu », pas « OD hors liquidation »', () => {
  const liasse = liasseTva(JEU_LIASSE());
  const r = calculerCa3(base({ cabinet: { etat: 'non-lu' }, liasse }));
  for (const c of ['collectee', 'deductible']) {
    const cs = /** @type {any} */ (r.totaux)[c].comparaison.causes_possibles;
    assert.ok(cs.includes(RAISONS_CA3.causeGlNonLu), c);
    assert.ok(!cs.includes(RAISONS_CA3.causeOdLiasse), c);
  }
  assert.match(String(RAISONS_CA3.causeGlNonLu), /^grand livre du cabinet non lu/);
});
