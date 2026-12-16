// D248 (Franck 15/12/2026 12 h 21 : « tout chiffre … une preuve incontestable : pièce + mouvement bancaire ») : un loyer du
// registre est prouvé par le relevé de versement de la plateforme ou le rapport de la conciergerie (pièce : loyer − retenues =
// versement) ET par le crédit de ce versement lu sur le relevé bancaire, au centime. Année et noms fictifs (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { normaliserReleves } = await import('../api/_compta_releves.js');
const { rapprocherLoyers, relierPaiements } = await import('../api/_compta_paiements.js');
const { cashflowLMNP } = await import('../api/_compta_cashflow.js');

const BIENS = [{ nom: 'Bien A', nomCourt: 'A', nuits: { plateformex: ['E1'], conc: ['Prop A1', 'Prop A2'] } }, { nom: 'B', nuits: { plateformex: ['E2'] } }];
const REGLES = { plateformex: /x/, conc: /y/, versements: { plateformex: { type: 'etablissement' }, conc: { type: 'rapport' } } };
const RE = /plateformex|conciergerie z/i;
const res = (versements, lignes, erreurs = []) => ({ versements, lignes, erreurs });
const credit = (date, euros, libelle, compte = 'COMMUN') => ({ date, montant: euros, sens: 'credit', libelle, compte });

test('normaliser : établissement → bien, versement pris une fois sur deux exports, versement en erreur jamais pris', () => {
  const v1 = { ref: 'R1', date: '2031-03-04', centimes: 90000 }, v2 = { ref: 'R2', date: '2031-04-04', centimes: 5000 };
  const l1 = { cleBien: 'E1', mois: '2031-03', loyer: 100000, retenues: 10000, ref: 'R1' };
  const n = normaliserReleves({ biens: BIENS, regles: REGLES, lus: { plateformex: [
    { nom: 'export 2', res: res([v1, v2], [l1, { cleBien: 'E2', mois: '2031-04', loyer: 6000, retenues: 1000, ref: 'R2' }], ['versement R2 du 2031-04-04 : 50 € versés, 40 € lus']) },
    { nom: 'export 1', res: res([v1], [l1]) }] } });
  assert.equal(n.versements.length, 1);
  assert.deepEqual(n.versements[0], { id: 'plateformex|R1', payeur: 'plateformex', du: '2031-03-03', au: '2031-03-11', centimes: 90000, fichier: 'export 2' });
  assert.deepEqual(n.lignes.map((l) => [l.bien, l.mois, l.loyer]), [['A', '2031-03', 100000]], 'une seule ligne (pas de doublon), bien = nom court');
  assert.equal(n.erreurs.length, 1);
});

test('normaliser : conciergerie = un versement par mois, Σ des montants dus de ses rapports, payé du 1er au 10 du mois suivant', () => {
  const r = (propriete, encaisse, retenues, mois = '2031-12', erreurs = []) => ({ source: 'conciergerie z', fichier: `${propriete}.pdf`, propriete, mois, encaisse, retenues, du: encaisse - retenues, erreurs });
  const n = normaliserReleves({ biens: BIENS, regles: REGLES, rapports: [r('Prop A1', 150000, 40000), r('Prop A2', 20000, 5000), r('Prop A1', 150000, 40000), r('Prop A2', 20000, 5000, '2031-10'), r('Prop A2', 20001, 5000, '2031-10'), r('Prop A1', 1000, 0, '2031-11', ['illisible'])] });
  assert.deepEqual(n.versements.map((v) => [v.id, v.du, v.au, v.centimes]), [['conciergerie z|2031-12', '2032-01-01', '2032-01-10', 125000]]);
  assert.equal(n.lignes.length, 3, 'rapport en double (même propriété, même mois) lu une fois ; rapport illisible : aucune ligne');
  assert.ok(!n.versements.some((v) => v.id.endsWith('2031-11')), 'mois avec un rapport illisible : aucun versement');
  assert.ok(!n.versements.some((v) => v.id.endsWith('2031-10')), 'deux rapports du même mois aux montants différents : aucun versement');
});

const RELEVES = {
  versements: [{ id: 'plateformex|R1', payeur: 'plateformex', du: '2031-03-03', au: '2031-03-11', centimes: 90000 }],
  lignes: [{ payeur: 'plateformex', bien: 'A', mois: '2031-03', loyer: 70000, retenues: 7000, versement: 'plateformex|R1' },
    { payeur: 'plateformex', bien: 'A', mois: '2031-03', loyer: 30000, retenues: 3000, versement: 'plateformex|R1' }]
};
const SANS_RETENUE = { versements: [{ ...RELEVES.versements[0], centimes: 100000 }], lignes: RELEVES.lignes.map((l) => ({ ...l, retenues: 0 })) };
const LOYER = (montant = 100000, bien = 'A') => ({ id: `${bien}|0`, bien, date: '2031-03', source: 'Plateformex', objet: 'séjours mars', montant });
const RETENUE = (montant = 10000) => ({ id: 'A|r', bien: 'A', date: '2031-03', fournisseur: 'Plateformex', justificatif: 'commission', montant });

test('BLOQUANT D248 : Σ loyers du relevé = registre au centime ET versement lu en banque (payeur nommé) → prouvé, retenues aussi', () => {
  const out = rapprocherLoyers({ loyers: [LOYER()], retenues: [RETENUE()], credits: [credit('2031-03-06', 900, 'VIR PLATEFORMEX BV')], retenu: RE, an: 2031, releves: RELEVES });
  assert.equal(out.get('A|0').comment, 'releve');
  assert.equal(out.get('A|0').credits.length, 1);
  assert.ok(out.retenuesPrises.has('A|r'));
});

test('BLOQUANT D248 : un centime d’écart, versement absent de la banque, hors fenêtre ou payeur non nommé → rien prouvé', () => {
  const cas = [
    { loyers: [LOYER(100001)], credits: [credit('2031-03-06', 900, 'VIR PLATEFORMEX')] },
    { loyers: [LOYER()], credits: [] },
    { loyers: [LOYER()], credits: [credit('2031-03-20', 900, 'VIR PLATEFORMEX')] },
    { loyers: [LOYER()], credits: [credit('2031-03-06', 900, 'VIR INCONNU')] },
    { loyers: [LOYER()], credits: [credit('2031-03-06', 900.01, 'VIR PLATEFORMEX')] }
  ];
  for (const c of cas) {
    const out = rapprocherLoyers({ ...c, retenues: [RETENUE()], retenu: RE, an: 2031, releves: RELEVES });
    assert.notEqual((out.get('A|0') || {}).comment, 'releve', JSON.stringify(c));
    if (!out.has('A|0')) assert.ok(!out.retenuesPrises.has('A|r'), 'retenue jamais prouvée sans loyer prouvé');
  }
});

test('BLOQUANT D248 : retenues du registre ≠ retenues du relevé → registre hors trésorerie, retenues LUES sur le relevé déduites', () => {
  const out = rapprocherLoyers({ loyers: [LOYER()], retenues: [RETENUE(9999)], credits: [credit('2031-03-06', 900, 'VIR PLATEFORMEX')], retenu: RE, an: 2031, releves: RELEVES });
  assert.equal(out.get('A|0').comment, 'releve');
  assert.equal(out.get('A|0').retenuesReleve, 10000);
  assert.ok(!out.retenuesPrises.has('A|r'));
  const ok = rapprocherLoyers({ loyers: [LOYER()], retenues: [RETENUE()], credits: [credit('2031-03-06', 900, 'VIR PLATEFORMEX')], retenu: RE, an: 2031, releves: RELEVES });
  assert.equal(ok.get('A|0').retenuesReleve, 0, 'registre = relevé : la retenue du registre compte, pas en double');
});

test('BLOQUANT D248 : payeur nommé mais compte d’un autre bien → refusé ; deux versements pour un seul crédit → aucun prouvé', () => {
  const biensDe = (/** @type {string} */ c) => (c === 'CPT-B' ? ['B'] : null);
  const a = rapprocherLoyers({ loyers: [LOYER()], retenues: [RETENUE()], credits: [credit('2031-03-06', 900, 'VIR PLATEFORMEX', 'CPT-B')], retenu: RE, an: 2031, releves: RELEVES, biensDe });
  assert.notEqual((a.get('A|0') || {}).comment, 'releve');
  const deux = { versements: [...RELEVES.versements, { id: 'plateformex|R9', payeur: 'plateformex', du: '2031-03-01', au: '2031-03-09', centimes: 90000 }],
    lignes: [...RELEVES.lignes, { payeur: 'plateformex', bien: 'A', mois: '2031-02', loyer: 100000, retenues: 10000, versement: 'plateformex|R9' }] };
  const b = rapprocherLoyers({ loyers: [LOYER()], retenues: [RETENUE()], credits: [credit('2031-03-06', 900, 'VIR PLATEFORMEX')], retenu: RE, an: 2031, releves: deux });
  assert.notEqual((b.get('A|0') || {}).comment, 'releve');
});

test('D248 : compte attitré au bien sans nom du payeur → prouvé ; compte attitré à un autre bien → non', () => {
  const biensDe = (/** @type {string} */ c) => (c === 'CPT-A' ? ['A'] : c === 'CPT-B' ? ['B'] : null);
  const ok = rapprocherLoyers({ loyers: [LOYER()], credits: [credit('2031-03-06', 1000, 'VIR SEPA', 'CPT-A')], retenu: RE, an: 2031, releves: SANS_RETENUE, biensDe });
  assert.equal(ok.get('A|0').comment, 'releve');
  const non = rapprocherLoyers({ loyers: [LOYER()], credits: [credit('2031-03-06', 1000, 'VIR SEPA', 'CPT-B')], retenu: RE, an: 2031, releves: SANS_RETENUE, biensDe });
  assert.notEqual((non.get('A|0') || {}).comment, 'releve');
});

test('D248 : trésorerie — loyer prouvé par relevé + banque compté ; lignes de relevés illisibles dites avec une règle automatique', () => {
  const cf = cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-03', montant: 100000, compte: true, source: 'Plateformex', objet: 'séjours mars' }], lignesCharges: [] }],
    pointage: { lignes: [], entrees: [credit('2031-03-06', 1000, 'VIR PLATEFORMEX')], releves: [] },
    releves: { ...SANS_RETENUE, erreurs: ['fichier x : ligne 3 illisible'] } });
  const b = cf.biens.find((x) => x.nom === 'A');
  assert.equal(b.preuve.loyersRelies, 1);
  assert.equal(b.preuve.loyersARapprocher, 0);
  const d = cf.doutes.find((x) => /lecture des relevés de versement/.test(x.texte));
  assert.ok(d && d.auto && d.auto.length > 5);
});

test('BLOQUANT D248 : registre sans retenues au mois (bloc) → loyer prouvé ET retenues du relevé sorties de la trésorerie (net reçu)', () => {
  const out = rapprocherLoyers({ loyers: [LOYER()], retenues: [], credits: [credit('2031-03-06', 900, 'VIR PLATEFORMEX')], retenu: RE, an: 2031, releves: RELEVES });
  assert.equal(out.get('A|0').comment, 'releve');
  assert.equal(out.get('A|0').retenuesReleve, 10000);
  const cf = cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-03', montant: 100000, compte: true, source: 'Plateformex', objet: 'séjours mars' }], lignesCharges: [] }],
    pointage: { lignes: [], entrees: [credit('2031-03-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves: { ...RELEVES, erreurs: [] } });
  const b = cf.biens.find((x) => x.nom === 'A');
  assert.equal(b.loyers - b.depenses, 90000, 'trésorerie = net réellement reçu');
  assert.equal(b.preuve.depensesProuvees, 1);
});

test('BLOQUANT D248 : retenue du registre ≠ relevé → remplacée par celle du relevé, ni comptée deux fois ni « sans débit » avec bouton', () => {
  const cf = cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-03', montant: 100000, compte: true, source: 'Plateformex', objet: 'séjours mars' }],
      lignesCharges: [{ date: '2031-03', montant: 9999, deductible: 9999, fournisseur: 'Plateformex', objet: 'commission mars', categorie: 'Commissions', traitement: 'Charge' }] }],
    pointage: { lignes: [], entrees: [credit('2031-03-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves: { ...RELEVES, erreurs: [] } });
  const b = cf.biens.find((x) => x.nom === 'A');
  assert.equal(b.loyers - b.depenses, 90000, 'net reçu, commission comptée une seule fois');
  assert.ok(!cf.doutes.some((d) => /sans débit/.test(d.texte)), 'pas de bouton « payées autrement » sur la retenue remplacée');
});

test('D249 : gérance — état récapitulatif = versement si le compte du bien suivi a son compte-rendu au même montant ; autres comptes lus sur le récapitulatif', () => {
  const B = [{ id: 'g', nom: 'G' }];
  const R = { versements: { gerance: { type: 'gerance', payeur: 'agencez', comptes: { g: ['00001'] } } } };
  const crg = (compte, mois, loyer, retenues, autres = []) => ({ fichier: `crg ${compte} ${mois}`, mois, lots: [{ compte, loyer, retenues, autres, verse: loyer - retenues }], comptes: [], erreurs: [] });
  const recap = { fichier: 'recap', mois: '2031-11', lots: [], comptes: [{ compte: '00001', centimes: 60000 }, { compte: '00009', centimes: 80000 }], faitLe: '2031-11-18', versement: { centimes: 140000 }, erreurs: [] };
  const n = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', '2031-11', 70000, 10000), recap, crg('00001', '2031-10', 70000, 10000, [{ centimes: -500 }])] });
  const v = n.versements.find((x) => x.centimes === 140000);
  assert.deepEqual([v.du, v.au, v.payeur], ['2031-11-16', '2031-11-28', 'agencez']);
  assert.equal(n.lignes.find((l) => l.mois === '2031-11').versement, v.id);
  assert.equal(n.lignes.find((l) => l.mois === '2031-10').versement, null, 'autres mouvements (report) : ne prouve rien');
  const deux = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', '2031-11', 70000, 10000), recap, { ...recap, faitLe: '2031-11-25', fichier: 'recap bis' }] });
  assert.ok(deux.lignes.every((l) => l.versement === null), 'compte-rendu cité par deux récapitulatifs : rien de prouvé');
  const seul = normaliserReleves({ biens: B, regles: R, gerance: [crg('00001', '2031-11', 70000, 10000)] });
  // D252 : sans récapitulatif, versement = Σ des comptes-rendus lus du mois (ici un seul compte), cherché du 10 du mois au 1er du suivant
  assert.deepEqual(seul.versements.map((x) => [x.centimes, x.du, x.au]), [[60000, '2031-11-10', '2031-12-01']]);
  const sansCrg = normaliserReleves({ biens: B, regles: R, gerance: [recap] });
  assert.equal(sansCrg.versements.length, 0, 'compte du bien sans compte-rendu lu : récapitulatif inutilisable');
});

test('D248 cache : fichier inchangé ni retéléchargé ni relu ; fichier modifié relu ; panne de cache = relu', async () => {
  const { relevesVersements, CLE_CACHE, LECTURE_VERSION } = await import('../api/_compta_releves.js');
  const csv = 'Type/Type de transaction,Libellé de relevé\n'; // en-têtes incomplets : lu avec une erreur, ça suffit pour compter
  const regles = { plateformex: /^export/, versements: { plateformex: { type: 'etablissement' } } };
  const memoire = new Map(); let n = 0;
  const cache = { lire: async (/** @type {string} */ k) => memoire.get(k) || null, ecrire: async (/** @type {string} */ k, /** @type {any} */ v) => { memoire.set(k, v); } };
  const o = (modifie) => ({ an: 2031, biens: BIENS, regles, cache, lister: async () => ({ fichiers: [{ id: 'f1', nom: 'export 2031.csv', modifie }], erreurs: [] }), telecharger: async () => { n++; return Buffer.from(csv); } });
  await relevesVersements(null, o('2031-03-01T00:00:00Z'));
  await relevesVersements(null, o('2031-03-01T00:00:00Z'));
  assert.equal(n, 2, 'lecture en erreur (en-têtes incomplets) : jamais gardée, relue');
  await relevesVersements(null, o('2031-04-01T00:00:00Z'));
  assert.equal(n, 3, 'modifié : relu');
  await relevesVersements(null, { ...o('2031-04-01T00:00:00Z'), cache: { lire: async () => { throw new Error('panne'); }, ecrire: async () => { throw new Error('panne'); } } });
  assert.equal(n, 4, 'cache en panne : relu, sans erreur');
  const bon = 'Type/Type de transaction,Libellé de relevé,Date du versement,Montant du versement,Identifiant de l\'établissement,Numéro de référence,Montant payable,Date de départ,Montant brut,Taxe de séjour,Commission,Frais de service de paiement,TVA,Taxes,Devise de la transaction\n';
  let m = 0; memoire.clear();
  const o2 = { ...o('2031-03-01T00:00:00Z'), telecharger: async () => { m++; return Buffer.from(bon); } };
  await relevesVersements(null, o2); await relevesVersements(null, o2);
  assert.equal(m, 1, 'lecture sans erreur, fichier inchangé : gardée, pas relue');
  assert.equal(memoire.get(`${CLE_CACHE}:2031`).v, LECTURE_VERSION);
});

test('D248 : ajustement de commission = retenue du mois de SA réservation (n° lu ; absente : mois du versement si ses séjours sont de ce mois) ; garantie reçue ignorée, rendue → versement écarté ; autre nature → écarté', () => {
  const v = (ref) => ({ ref, date: '2031-05-04', centimes: 90000 });
  const l = (ref, mois, numero) => ({ cleBien: 'E1', mois, loyer: 100000, retenues: 12000, ref, numero });
  const x = (ref, nature, centimes, numero = 'N1') => ({ ref, nature, cleBien: 'E1', numero, centimes });
  const n = normaliserReleves({ biens: BIENS, regles: REGLES, lus: { plateformex: [{ nom: 'e', res: { versements: ['C1', 'G1', 'A1', 'M1', 'R1'].map(v), erreurs: [],
    lignes: [l('C1', '2031-03', 'N0'), l('C1', '2031-04', 'N1'), l('G1', '2031-04', 'N1'), l('A1', '2031-04', 'N1'), l('M1', '2031-04', 'N1'), l('R1', '2031-04', 'N1')],
    autres: [x('C1', 'Ajustement de la commission', 2000), x('G1', 'Dépôt de garantie', 30000), x('A1', 'Frais divers', 500), x('M1', 'Ajustement de la commission', 700, 'N9'), x('R1', 'Dépôt de garantie', -30000)] } }] } });
  assert.deepEqual(n.versements.map((y) => y.id), ['plateformex|C1', 'plateformex|G1'], 'frais inconnus, garantie rendue, réservation absente avec séjours d’un autre mois que le versement : écartés');
  const v5 = { ref: 'P1', date: '2031-04-20', centimes: 1 };
  const n2 = normaliserReleves({ biens: BIENS, regles: REGLES, lus: { plateformex: [{ nom: 'f', res: { versements: [v5], erreurs: [], lignes: [l('P1', '2031-04', 'N1')], autres: [x('P1', 'Ajustement de la commission', -526, 'N8')] } }] } });
  assert.deepEqual(n2.lignes.filter((y) => !y.loyer).map((y) => [y.mois, y.retenues]), [['2031-04', 526]], 'réservation absente (année close), séjours et versement du même mois : retenue de ce mois');
  const c1 = n.lignes.filter((y) => y.versement === 'plateformex|C1');
  assert.deepEqual(c1.map((y) => [y.mois, y.loyer, y.retenues]), [['2031-03', 100000, 12000], ['2031-04', 100000, 12000], ['2031-04', 0, -2000]], 'commission rendue au mois de SA réservation (N1 = avril), pas au mois voisin');
  assert.deepEqual(n.lignes.filter((y) => y.versement === 'plateformex|G1').map((y) => y.loyer), [100000], 'garantie : jamais une ligne de loyer');
});

test('BLOQUANT D248 : retenues nettes négatives sur le relevé (commission rendue > prise) → rien prouvé', () => {
  const rel = { versements: [{ ...RELEVES.versements[0], centimes: 101000 }], lignes: [{ ...RELEVES.lignes[0], loyer: 100000, retenues: -1000 }] };
  const out = rapprocherLoyers({ loyers: [LOYER()], retenues: [], credits: [credit('2031-03-06', 1010, 'VIR PLATEFORMEX BV')], retenu: RE, an: 2031, releves: rel });
  assert.notEqual(out.get('A|0')?.comment, 'releve');
});

test('BLOQUANT D250 : compte du gérant — relevé du compte mandant lu sans erreur = loyer encaissé prouvé sans virement ; mois en double différent, relevé en erreur ou immeuble inconnu → rien', () => {
  const B = [{ id: 'b1', nom: 'Bien A', nomCourt: 'A' }];
  const R = { versements: { ag: { type: 'immeuble', payeur: 'z', immeubles: { b1: 'essais' } } } };
  const rel = (mois, loyer, fichier, o = {}) => ({ fichier, mois, immeuble: '8, rue des Essais VILLE', lots: [{ lot: '1', loyer, retenues: 3960, autres: [], totalPeriode: loyer }], erreurs: [], ...o });
  const n = normaliserReleves({ biens: B, regles: R, immeubles: [rel('2031-05', 66000, 'a'), rel('2031-05', 66000, 'b'), rel('2031-06', 66000, 'c'), rel('2031-06', 66100, 'd'),
    rel('2031-07', 66000, 'e', { erreurs: ['e : total du compte ne retombe pas'] }), rel('2031-08', 66000, 'f', { immeuble: 'ailleurs' })] });
  assert.deepEqual(n.versements.map((v) => [v.id, v.mandant, v.centimes]), [['ag|A|2031-05', true, 62040]], 'mai une fois ; juin deux montants ; juillet en erreur ; août immeuble inconnu');
  assert.deepEqual(n.lignes.map((l) => [l.payeur, l.bien, l.mois, l.loyer, l.retenues]), [['z', 'A', '2031-05', 66000, 3960]]);
  assert.equal(n.erreurs.length, 3);
  const L = (montant) => ({ id: 'A|m', bien: 'A', date: '2031-05', source: 'Agence Z', objet: 'loyer mai', montant });
  const RZ = /agence z/i;
  const ok = rapprocherLoyers({ loyers: [L(66000)], retenues: [], credits: [], retenu: RZ, an: 2031, releves: n });
  assert.equal(ok.get('A|m').comment, 'releve', 'aucun virement exigé : le mouvement est sur le compte mandant');
  assert.equal(ok.get('A|m').retenuesReleve, 3960, 'honoraires lus sur le relevé sortis de la trésorerie');
  const ko = rapprocherLoyers({ loyers: [L(66001)], retenues: [], credits: [], retenu: RZ, an: 2031, releves: n });
  assert.notEqual(ko.get('A|m')?.comment, 'releve', 'un centime d’écart avec le registre : rien');
});

test('BLOQUANT D250 relecture : acompte de l’agence lu en banque jamais pris pour un autre loyer ; dépense payée par l’agence reliée à sa charge, sinon mois non prouvé', () => {
  const B = [{ id: 'b1', nom: 'A' }];
  const R = { versements: { ag: { type: 'immeuble', payeur: 'z', immeubles: { b1: 'essais' } } } };
  const rel = (mois, o = {}) => ({ fichier: mois, mois, immeuble: 'Essais', lots: [{ lot: '1', loyer: 66000, retenues: 3960, autres: [], totalPeriode: 66000 }], autres: [], erreurs: [], ...o });
  const n = normaliserReleves({ biens: B, regles: R, immeubles: [rel('2031-05'), rel('2031-06', { autres: [{ libelle: 'Syndic Q - appel de fonds', centimes: -18121, date: '2031-06-01' }] })] });
  assert.deepEqual(n.versements.map((v) => v.mois), ['2031-05', '2031-06']);
  assert.deepEqual(n.debitsMandant.map((d) => [d.date, d.montant, d.bien, d.versement]), [['2031-06-01', 181.21, 'A', 'ag|A|2031-06']], 'appel de fonds = débit du compte du gérant');
  const L = (m, montant) => ({ id: `A|${m}`, bien: 'A', date: m, source: 'Agence Z', objet: `loyer ${m}`, montant });
  const out = rapprocherLoyers({ loyers: [L('2031-05', 66000), L('2031-06', 66000)], retenues: [], credits: [credit('2031-06-15', 660, 'VIR AGENCE Z ACOMPTE')], retenu: /agence z/i, an: 2031,
    releves: { ...n, versements: n.versements.map((v) => (v.mois === '2031-06' ? { ...v, bloque: true } : v)) } });
  assert.equal(out.get('A|2031-05').comment, 'releve');
  assert.equal(out.get('A|2031-05').mandant, true);
  assert.equal(out.get('A|2031-06'), undefined, 'mois bloqué : l’acompte de 660 € viré par l’agence ne le prouve pas (transfert interne)');
  // trésorerie : charge du registre présente → reliée au débit du compte du gérant, juin prouvé ; absente → juin non prouvé, dit
  const cf = (charges) => cashflowLMNP({ an: 2031, aujourdhui: '2031-08-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: /agence z/i }], biensCompte: [],
    biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-05', montant: 66000, compte: true, source: 'Agence Z', objet: 'loyer mai' }, { date: '2031-06', montant: 66000, compte: true, source: 'Agence Z', objet: 'loyer juin' }], lignesCharges: charges }],
    pointage: { lignes: [], entrees: [], releves: [] }, releves: JSON.parse(JSON.stringify(n)) });
  const avec = cf([{ date: '2031-06-01', montant: 18121, fournisseur: 'Syndic Q', objet: 'appel de fonds', traitement: 'Charge', categorie: 'Charges de copropriété', deductible: 18121 }]);
  assert.equal(avec.biens.find((x) => x.nom === 'A').preuve.loyersRelies, 2);
  // relecture D250 (GRAVE) : la dépense payée par l'agence a sa pièce (le relevé du compte du gérant) et entre dans la trésorerie avec le loyer
  assert.equal(avec.biens.find((x) => x.nom === 'A').preuve.sansPiece, 0, 'appel de fonds relié au relevé du compte du gérant : pièce jointe');
  const sans = cf([]);
  assert.equal(sans.biens.find((x) => x.nom === 'A').preuve.loyersRelies, 1, 'appel de fonds sans charge au registre : juin non prouvé');
  assert.match(sans.doutes.find((x) => /lecture des relevés/.test(x.texte)).detail, /relié à aucune charge/);
});

test('BLOQUANT D251 : locataire nommé sans gérant — crédit du même montant dont le libellé porte son nom → prouvé ; nom absent ou montant différent → rien', () => {
  const L = (id, montant, source = 'Societe Fictive') => ({ id, bien: 'A', date: '2031-03', source, objet: 'Loyer bureau mars', montant });
  const NOM = /societe fictive/i;
  const ok = rapprocherLoyers({ loyers: [L('x', 79900)], credits: [credit('2031-03-08', 799, 'VIR RECU 123 DE: SOCIETE FICTIVE / MOTIF LOYER')], nommes: NOM, an: 2031 });
  assert.equal(ok.get('x')?.comment, 'credit');
  const sansNom = rapprocherLoyers({ loyers: [L('x', 79900)], credits: [credit('2031-03-08', 799, 'VIR RECU 123 DE: AUTRE')], nommes: NOM, an: 2031 });
  assert.equal(sansNom.get('x'), undefined, 'compte non attitré et nom absent : rien');
  const ecart = rapprocherLoyers({ loyers: [L('x', 79900)], credits: [credit('2031-03-08', 799.01, 'DE: SOCIETE FICTIVE')], nommes: NOM, an: 2031 });
  assert.equal(ecart.get('x'), undefined, 'un centime : rien');
});

test('BLOQUANT D251 relecture : payeur nommé — 2 crédits possibles, crédit du mois suivant, nom collé à un autre mot ou somme sur l’année → rien', () => {
  const NOM = /\bsf\b/i;
  const L = (id, date) => ({ id, bien: 'A', date, source: 'SF', objet: 'Loyer bureau', montant: 79900 });
  const deux = rapprocherLoyers({ loyers: [L('x', '2031-03-08')], credits: [credit('2031-03-08', 799, 'DE: SF / LOYER'), credit('2031-03-12', 799, 'DE: SF / REMBT CC')], nommes: NOM, an: 2031 });
  assert.equal(deux.get('x'), undefined, 'deux crédits candidats : rien');
  const suivant = rapprocherLoyers({ loyers: [L('x', '2031-03-08')], credits: [credit('2031-04-08', 799, 'DE: SF / LOYER')], nommes: NOM, an: 2031 });
  assert.equal(suivant.get('x'), undefined, 'mars impayé : le crédit d’avril ne le prouve pas');
  const colle = rapprocherLoyers({ loyers: [L('x', '2031-03-08')], credits: [credit('2031-03-08', 799, 'DE: SOSFIMMO')], nommes: NOM, an: 2031 });
  assert.equal(colle.get('x'), undefined, 'nom dans un autre mot : rien');
  const annee = rapprocherLoyers({ loyers: [L('x', '2031-03-08'), L('y', '2031-06-08')], credits: [credit('2031-09-20', 1598, 'DE: SF / REMBT')], nommes: NOM, an: 2031 });
  assert.equal(annee.size, 0, 'somme des crédits de l’année : jamais pour un payeur nommé');
});

test('BLOQUANT D250 : charge que le registre dit « retenue par le gérant » mais payée sur le compte du gérant → reliée à ce débit (même bien, montant au centime) ; autre bien ou 2 débits → non', () => {
  const dm = (montant, bien, date = '2031-02-10') => ({ date, montant, sens: 'debit', libelle: 'Syndic Q - appels de fonds travaux', compte: 'compte du gérant z', bien });
  const ch = { id: 'c', bien: 'A', date: '2031-02', fournisseur: 'Syndic Q', objet: 'Appel de fonds travaux', justificatif: 'relevé agence z', montant: 238237 };
  const ok = relierPaiements({ lignes: [ch], debits: [dm(2382.37, 'A')], retenu: /agence z/i, an: 2031 });
  assert.equal(ok.get('c').comment, 'debit');
  assert.equal(relierPaiements({ lignes: [ch], debits: [dm(2382.37, 'B')], retenu: /agence z/i, an: 2031 }).get('c').comment, 'retenu', 'débit du compte du gérant d’un autre bien : jamais');
  assert.equal(relierPaiements({ lignes: [ch], debits: [dm(2382.37, 'A'), dm(2382.37, 'A', '2031-02-20')], retenu: /agence z/i, an: 2031 }).get('c').comment, 'retenu', 'deux débits possibles : rien');
  // relecture D250 (MOYEN) : charge que la règle « retenue » ne vise pas, montant rond, sans nom dans le libellé : jamais prise par le montant seul
  const autre = { id: 'c', bien: 'A', date: '2031-02', fournisseur: 'Banque Y', objet: 'Frais', montant: 200000 };
  assert.notEqual(relierPaiements({ lignes: [autre], debits: [dm(2000, 'A')], retenu: /agence z/i, an: 2031 }).get('c').comment, 'debit');
});

test('BLOQUANT D252 : gérance sans état récapitulatif — Σ « à votre crédit » des comptes-rendus du mois de tous les comptes du gérant = crédit qui le nomme → prouvé ; compte-rendu manquant, report ou mois déjà récapitulé → rien', () => {
  const B = [{ id: 'g', nom: 'G' }];
  const R = { versements: { gerance: { type: 'gerance', payeur: 'agencez', comptes: { g: ['00001'] } } } };
  const crg = (compte, mois, loyer, retenues, autres = []) => ({ fichier: `crg ${compte} ${mois}`, mois, lots: [{ compte, loyer, retenues, autres, verse: loyer - retenues + autres.reduce((a, x) => a + x.centimes, 0) }], comptes: [], erreurs: [] });
  const trois = [crg('00001', '2031-04', 69147, 6154), crg('00009', '2031-04', 92615, 8234), crg('00008', '2031-04', 0, 0)];
  const n = normaliserReleves({ biens: B, regles: R, gerance: trois });
  assert.deepEqual(n.versements.map((v) => [v.centimes, v.du, v.au]), [[147374, '2031-04-10', '2031-05-01']], 'studio 629,93 + autre compte 843,81 + parking 0');
  const L = { id: 'x', bien: 'G', date: '2031-04', source: 'Agencez', objet: 'loyer avril', montant: 69147 };
  const ok = rapprocherLoyers({ loyers: [L], credits: [credit('2031-04-17', 1473.74, 'VIR RECU DE: AGENCEZ / MOTIF: CRG du 16/04/2031')], an: 2031, retenu: /agencez/i, releves: n });
  assert.equal(ok.get('x')?.comment, 'releve');
  // compte-rendu d'un autre compte manquant : la somme lue (629,93) ne retombe sur aucun crédit
  const manque = normaliserReleves({ biens: B, regles: R, gerance: [trois[0]] });
  assert.equal(rapprocherLoyers({ loyers: [L], credits: [credit('2031-04-17', 1473.74, 'DE: AGENCEZ')], an: 2031, retenu: /agencez/i, releves: manque }).get('x'), undefined);
  // crédit d'un autre mois, ou qui ne nomme pas le gérant sur un compte non attitré : rien
  assert.equal(rapprocherLoyers({ loyers: [L], credits: [credit('2031-05-17', 1473.74, 'DE: AGENCEZ')], an: 2031, retenu: /agencez/i, releves: n }).get('x'), undefined);
  // relecture D252 : loyer fixe, virement du mois d'avant (versé le 2 du mois) jamais pris pour celui-ci
  assert.equal(rapprocherLoyers({ loyers: [L], credits: [credit('2031-04-02', 1473.74, 'DE: AGENCEZ')], an: 2031, retenu: /agencez/i, releves: n }).get('x'), undefined);
  assert.equal(rapprocherLoyers({ loyers: [L], credits: [credit('2031-04-17', 1473.74, 'VIR RECU DE: AUTRE')], an: 2031, retenu: /agencez/i, releves: n }).get('x'), undefined);
  // un compte du mois avec un autre mouvement (report, dépense) : mois entier sans versement
  const report = normaliserReleves({ biens: B, regles: R, gerance: [trois[0], crg('00009', '2031-04', 92615, 8234, [{ centimes: -500 }])] });
  assert.equal(report.versements.length, 0);
  // même compte lu deux fois aux montants différents : rien
  const double = normaliserReleves({ biens: B, regles: R, gerance: [...trois, crg('00009', '2031-04', 92615, 8000)] });
  assert.equal(double.versements.length, 0);
});

test('BLOQUANT D255 : bloc de retenues = Σ des retenues lues sur les relevés reliés de CHAQUE mois cité → ni compté deux fois ni « à découper » ; un mois sans relevé ou un centime d’écart → reste un bloc', async () => {
  const { moisDuBloc } = await import('../api/_compta_cashflow.js');
  assert.deepEqual(moisDuBloc('Commissions janv.-mars'), [1, 2, 3]);
  assert.deepEqual(moisDuBloc('Frais mars à mai'), [3, 4, 5]);
  assert.deepEqual(moisDuBloc('Frais janv. et mars'), [1, 3]);
  assert.deepEqual(moisDuBloc('Frais janv.-mars et juin'), [], 'plage parmi 3 mois : jamais dépliée (relecture)');
  assert.deepEqual(moisDuBloc('Frais déc.-mars'), [], 'à cheval sur 2 années : pas sûr');
  const rel = (m, j) => ({ versements: [{ id: `plateformex|R${m}`, payeur: 'plateformex', du: `2031-0${m}-03`, au: `2031-0${m}-11`, centimes: 90000 }],
    lignes: [{ payeur: 'plateformex', bien: 'A', mois: `2031-0${m}`, loyer: 100000, retenues: 10000, versement: `plateformex|R${m}` }] });
  const R2 = { versements: [...rel(1).versements, ...rel(2).versements], lignes: [...rel(1).lignes, ...rel(2).lignes], erreurs: [] };
  const run = (bloc, releves = R2) => cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [1, 2].map((m) => ({ date: `2031-0${m}`, montant: 100000, compte: true, source: 'Plateformex', objet: `séjours ${m === 1 ? 'janvier' : 'février'}` })),
      lignesCharges: [{ date: '2031-02-28', montant: bloc, deductible: bloc, traitement: 'Charge', categorie: 'Commissions', fournisseur: 'Plateformex', objet: 'Commissions janv.-févr.', justificatif: 'relevés' }] }],
    pointage: { lignes: [], entrees: [credit('2031-01-06', 900, 'VIR PLATEFORMEX'), credit('2031-02-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves });
  const ok = run(20000).biens.find((x) => x.nom === 'A');
  assert.equal(ok.preuve.blocs, 0, 'bloc couvert par les relevés : plus à découper');
  assert.equal(ok.loyers - ok.depenses, 180000, 'retenues comptées une seule fois (lues sur les relevés)');
  assert.equal(run(20001).biens.find((x) => x.nom === 'A').preuve.blocs, 1, 'un centime d’écart : reste un bloc');
  const un = { versements: rel(1).versements, lignes: rel(1).lignes, erreurs: [] };
  assert.equal(run(20000, un).biens.find((x) => x.nom === 'A').preuve.blocs, 1, 'février sans relevé relié : reste un bloc');
  const autre = cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: /plateformex|conciergerie z/i }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [1, 2].map((m) => ({ date: `2031-0${m}`, montant: 100000, compte: true, source: 'Plateformex', objet: `séjours ${m === 1 ? 'janvier' : 'février'}` })),
      lignesCharges: [{ date: '2031-02-28', montant: 20000, deductible: 20000, traitement: 'Charge', categorie: 'Commissions', fournisseur: 'Conciergerie Z', objet: 'Commissions janv.-févr.', justificatif: 'rapports' }] }],
    pointage: { lignes: [], entrees: [credit('2031-01-06', 900, 'VIR PLATEFORMEX'), credit('2031-02-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves: R2 });
  assert.equal(autre.biens.find((x) => x.nom === 'A').preuve.blocs, 1, 'bloc d’un autre payeur : jamais couvert');
  const futur = cashflowLMNP({ an: 2031, aujourdhui: '2031-02-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [1, 2].map((m) => ({ date: `2031-0${m}`, montant: 100000, compte: true, source: 'Plateformex', objet: `séjours ${m === 1 ? 'janvier' : 'février'}` })),
      lignesCharges: [{ date: '2031-01-31', montant: 20000, deductible: 20000, traitement: 'Charge', categorie: 'Commissions', fournisseur: 'Plateformex', objet: 'Commissions janv.-févr.', justificatif: 'relevés' }] }],
    pointage: { lignes: [], entrees: [credit('2031-01-06', 900, 'VIR PLATEFORMEX'), credit('2031-02-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves: R2 });
  assert.equal(futur.biens.find((x) => x.nom === 'A').horsTresorerie.filter((h) => h.dejaCompte).length, 0, 'février pas encore compté (mois en cours) : jamais « déjà compté »');
});

test('BLOQUANT D256 : bloc de retenues janv.-mars ; mois sans aucun loyer de ce payeur au registre = 0 de retenue → couvert si Σ au centime ; mois avec un loyer mais sans relevé relié → reste un bloc', async () => {
  const rel = (m) => ({ versements: [{ id: `plateformex|R${m}`, payeur: 'plateformex', du: `2031-0${m}-03`, au: `2031-0${m}-11`, centimes: 90000 }],
    lignes: [{ payeur: 'plateformex', bien: 'A', mois: `2031-0${m}`, loyer: 100000, retenues: 10000, versement: `plateformex|R${m}` }] });
  const R13 = { versements: [...rel(1).versements, ...rel(3).versements], lignes: [...rel(1).lignes, ...rel(3).lignes], erreurs: [] };
  const run = (moisLoyers, bloc = 20000) => cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: moisLoyers.map((m) => ({ date: `2031-0${m}`, montant: 100000, compte: true, source: 'Plateformex', objet: `séjours mois ${m}` })),
      lignesCharges: [{ date: '2031-03-31', montant: bloc, deductible: bloc, traitement: 'Charge', categorie: 'Commissions', fournisseur: 'Plateformex', objet: 'Commissions janv.-mars', justificatif: 'relevés' }] }],
    pointage: { lignes: [], entrees: [credit('2031-01-06', 900, 'VIR PLATEFORMEX'), credit('2031-03-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves: R13 });
  const ok = run([1, 3]).biens.find((x) => x.nom === 'A');
  assert.equal(ok.preuve.blocs, 0, 'février sans loyer de ce payeur : 0, bloc couvert par janvier + mars');
  assert.equal(ok.loyers - ok.depenses, 180000);
  assert.equal(run([1, 2, 3]).biens.find((x) => x.nom === 'A').preuve.blocs, 1, 'février a un loyer sans relevé relié : reste un bloc');
  assert.equal(run([1, 3], 20001).biens.find((x) => x.nom === 'A').preuve.blocs, 1, 'un centime d’écart : reste un bloc');
  const blocLoyer = cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [1, 3].map((m) => ({ date: `2031-0${m}`, montant: 100000, compte: true, source: 'Plateformex', objet: `séjours mois ${m}` })).concat([{ date: '2031-03-31', montant: 50000, compte: true, source: 'Plateformex', objet: 'séjours janv.-mars' }]),
      lignesCharges: [{ date: '2031-03-31', montant: 20000, deductible: 20000, traitement: 'Charge', categorie: 'Commissions', fournisseur: 'Plateformex', objet: 'Commissions janv.-mars', justificatif: 'relevés' }] }],
    pointage: { lignes: [], entrees: [credit('2031-01-06', 900, 'VIR PLATEFORMEX'), credit('2031-03-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves: R13 });
  assert.ok(blocLoyer.biens.find((x) => x.nom === 'A').preuve.blocs >= 1, 'loyers du payeur saisis en bloc sur ces mois : février n’est pas « sans loyer »');
  const avec = (extra, rel = R13) => cashflowLMNP({ an: 2031, aujourdhui: '2031-07-02', config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE }], biensCompte: [[/^CPT-A$/, /^A$/]],
    biens: [{ nom: 'A', lignesRecettes: [1, 3].map((m) => ({ date: `2031-0${m}`, montant: 100000, compte: true, source: 'Plateformex', objet: `séjours mois ${m}` })).concat(extra),
      lignesCharges: [{ date: '2031-03-31', montant: 20000, deductible: 20000, traitement: 'Charge', categorie: 'Commissions', fournisseur: 'Plateformex', objet: 'Commissions janv.-mars', justificatif: 'relevés' }] }],
    pointage: { lignes: [], entrees: [credit('2031-01-06', 900, 'VIR PLATEFORMEX'), credit('2031-03-06', 900, 'VIR PLATEFORMEX')], releves: [] }, releves: rel }).biens.find((x) => x.nom === 'A').preuve.blocs;
  assert.equal(avec([{ date: '2031-02-10', montant: 30000, compte: false, source: 'Plateformex', objet: 'séjour annulé' }]), 1, 'relecture : loyer « Compté = Non » en février : février n’est pas « sans loyer »');
  assert.equal(avec([{ date: '2031', montant: 30000, compte: true, source: 'Plateformex', objet: 'séjour' }]), 1, 'relecture : loyer daté de l’année seule : tous les mois ont un loyer');
  assert.equal(avec([{ date: '2031-02-10', montant: 30000, compte: true, source: 'Virement', objet: 'séjour Dupont' }]), 1, 'relecture : loyer de février sans payeur nommé : février jamais à 0');
  assert.equal(avec([{ date: '2030-02-10', montant: 30000, compte: true, source: 'Plateformex', objet: 'séjour' }]), 0, 'loyer d’une autre année : ignoré');
});

test('BLOQUANT D257 : payeur dont les versements se lisent sur un relevé — sans ligne de relevé, le seul crédit bancaire ne prouve rien (pièce ET mouvement)', () => {
  // relevé lu pour le bien A seulement ; le bien B reçoit aussi de Plateformex, crédit nommé au centime, mais aucune ligne de relevé
  const lb = { id: 'B|0', bien: 'B', date: '2031-04-10', source: 'Plateformex', objet: 'reconstitué des virements', montant: 45630 };
  const out = rapprocherLoyers({ loyers: [LOYER(), lb], credits: [credit('2031-03-06', 1000, 'VIR PLATEFORMEX'), credit('2031-04-10', 456.30, 'VIR PLATEFORMEX PAYMENTS')], retenu: RE, an: 2031, releves: SANS_RETENUE });
  assert.equal(out.get('A|0') && out.get('A|0').comment, 'releve');
  assert.equal(out.has('B|0'), false, 'étapes 1 à 4 interdites au payeur d’un relevé');
  // groupe (étape 3/4) non plus
  const lb2 = [{ ...lb, id: 'B|1', date: '2031-05', montant: 20000 }, { ...lb, id: 'B|2', date: '2031-05', montant: 10000 }];
  const g = rapprocherLoyers({ loyers: lb2, credits: [credit('2031-05-12', 300, 'VIR PLATEFORMEX')], retenu: RE, an: 2031, releves: SANS_RETENUE });
  assert.equal(g.size, 0);
  // payeur sans aucun relevé lu (ou relevés absents) : étapes 1 à 4 inchangées
  const autre = { id: 'B|3', bien: 'B', date: '2031-04-10', source: 'Conciergerie Z', objet: 'avril', montant: 45630 };
  const o2 = rapprocherLoyers({ loyers: [autre], credits: [credit('2031-04-10', 456.30, 'VIR CONCIERGERIE Z')], retenu: RE, an: 2031, releves: SANS_RETENUE });
  assert.equal(o2.get('B|3') && o2.get('B|3').comment, 'credit');
  // relecture D257 : relevés absents ou en panne (releves null) mais payeur listé dans la config → toujours rien
  const o3 = rapprocherLoyers({ loyers: [lb], credits: [credit('2031-04-10', 456.30, 'VIR PLATEFORMEX')], retenu: RE, parReleve: /plateformex/i, an: 2031 });
  assert.equal(o3.has('B|0'), false);
  // aucun relevé ni liste en config : étapes 1 à 4 inchangées (dépôt sans plateforme)
  const o4 = rapprocherLoyers({ loyers: [lb], credits: [credit('2031-04-10', 456.30, 'VIR PLATEFORMEX')], retenu: RE, an: 2031 });
  assert.equal(o4.get('B|0') && o4.get('B|0').comment, 'credit');
  // relecture D257 : le crédit d'un payeur par relevé ne prouve pas un loyer sans payeur du même montant (compte attitré)
  const loc = { id: 'A|9', bien: 'A', date: '2031-04-10', source: 'locataire', objet: 'avril', montant: 45630 };
  const o5 = rapprocherLoyers({ loyers: [loc], credits: [credit('2031-04-10', 456.30, 'VIR PLATEFORMEX', 'CPT-A')], retenu: RE, parReleve: /plateformex/i, an: 2031, biensDe: (c) => (c === 'CPT-A' ? ['A'] : null) });
  assert.equal(o5.has('A|9'), false);
  // payeur avec lignes de relevé mais aucun versement lu : rien
  const o6 = rapprocherLoyers({ loyers: [LOYER()], credits: [credit('2031-03-06', 1000, 'VIR PLATEFORMEX')], retenu: RE, parReleve: /plateformex/i, an: 2031, releves: { versements: [], lignes: SANS_RETENUE.lignes.map((l) => ({ ...l, versement: null })) } });
  assert.equal(o6.size, 0);
});
