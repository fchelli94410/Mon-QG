// Audit des données d'entrée du 07/12/2026 (exigences L14, P4, S7, S5, S6, P2 de docs/MATRICE-EXIGENCES.md).
// Pour chaque donnée : d'où elle vient, qui la fournit, ce qui se passe si elle manque (jamais 0 ni vert : « inconnu » ou
// « contrôle impossible », plus une case de collecte), et Fideliance seulement en dernier recours (aucune autre source).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { docDeLAnnee, cases, BIENS } from '../api/_lmnp.js';
import { docDeLAnnee as docDeLAnneeAgenda } from '../api/_agenda_collecte.js';
import { SOCIETES, casesGestion, marquerConnuEtDemande, malAdresse } from '../api/_gestion.js';
import { destinataire } from '../api/_papiers_demandes.js';
import { LMNP, FCI, CHELSY, PERSO, verifierDocs } from '../api/_config.js';
import { comparerGrandLivreFEC, collecteGrandLivreFEC, soldesGrandLivre } from '../api/_lmnp_recoupements.js';
import { calculer2044, declarations2044 } from '../api/_foncier.js';
import { caseDRI, etatDri3916 } from '../api/_dri3916.js';
import { rapprocherTVA, sourceFEC } from '../api/_tva_declarations.js';
import { donnee, testDonnees } from './donnees-lues.js';
import { testVraisSocietes, testVraisPerso } from './aide-reglages-prives.js';
const testD = testDonnees('releves-fci-2026/');

const AUJ = '2026-12-07';
const doc = (s, g, d) => SOCIETES[s].groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
const docLmnp = (b, d) => BIENS.find((x) => x.id === b).docs.find((x) => x.id === d);
/** une clé « société|groupe|document » pointe vers une vraie case de collecte */
const caseExiste = (cle) => { const [s, g, d] = cle.split('|'); return s === 'lmnp' ? !!docLmnp(g, d) : !!(SOCIETES[s] && doc(s, g, d)); };
const COMPTABLE = { ...LMNP, contacts: { comptable: { nom: 'Fideliance', mail: 'compta@fideliance.fr', societes: ['FCI', 'Chelsy Invest'] } }, franck: { mail: 'f@x.fr' } };

// ---------- règle commune : aPartirDe (changement durable à partir d'une année de suivi) ----------
test('aPartirDe : la plus grande année ≤ an l’emporte, parAn passe par-dessus ; même règle dans l’agenda ; idempotent', () => {
  const d = { id: 'x', ou: 'A', collecte: 'mail', aPartirDe: { 2027: { ou: 'B' }, 2029: { ou: 'C', collecte: 'toi' } }, parAn: { 2028: { ou: 'P' } } };
  for (const f of [docDeLAnnee, docDeLAnneeAgenda]) {
    assert.deepEqual([2026, 2027, 2028, 2029, 2035].map((a) => f(d, a).ou), ['A', 'B', 'P', 'C', 'C']);
    assert.equal(f(d, 2026), d, 'rien ne s’applique : même objet');
    assert.deepEqual(f(f(d, 2029), 2029), f(d, 2029));
  }
  assert.ok(verifierDocs([{ id: 'x', nom: 'X', freq: 'an', mots: /x/, aPartirDe: { 27: {} } }], 't').some((e) => /aPartirDe/.test(e)));
  assert.deepEqual(verifierDocs([{ id: 'x', nom: 'X', freq: 'an', mots: /x/, aPartirDe: { 2027: { ou: 'B' } } }], 't'), []);
});

// ---------- L14 : grand livre ↔ FEC ----------
test('L14 : pièce absente = « inconnu », bloquant, avec où la trouver (cabinet ≤ 2025 : ses mails d’abord ; ensuite Mon QG)', () => {
  assert.equal(LMNP.cabinet.dernierExercice, 2025, 'décision D01 : plus de comptable dès 2026');
  const fec = { comptes: { 606100: { lib: 'Achats', debit: 10000, credit: 0 } } };
  const [r] = comparerGrandLivreFEC(null, fec, {}, { an: 2025 });
  assert.deepEqual([r.etat, r.ok, r.bloquant], ['inconnu', false, true]);
  assert.equal(r.collecte[0].source, 'cabinet');
  assert.equal(r.collecte[0].case, 'lmnp|fiscal|grandlivre');
  assert.ok(caseExiste(r.collecte[0].case));
  assert.match(r.collecte[0].ou, /mails reçus de Fideliance.*OneDrive/);
  assert.match(r.collecte[0].demander, /seulement si introuvable/);
  assert.match(r.nom, /mails reçus de Fideliance/);
  // exercice 2026 et suivants (D01) : pas de grand livre du cabinet : sans objet, jamais vert ni bloquant à vie, rien à demander
  const [r26] = comparerGrandLivreFEC(null, fec, {}, { an: 2026 });
  assert.deepEqual([r26.code, r26.etat, r26.ok, r26.bloquant, r26.collecte[0].source, r26.collecte[0].demander], ['grand_livre_sans_objet', 'sans_objet', false, false, 'Mon QG', false]);
  assert.doesNotMatch(r26.collecte[0].ou, /Fideliance/);
  assert.match(r26.nom, /circulaire.*pointage des relevés bancaires/, 'relecture M5 : la comparaison registre / FEC de l’outil est dite circulaire');
  const [av] = comparerGrandLivreFEC(null, null, {}, { an: 2027 });
  assert.match(av.nom, /FEC produit par l'outil.*pas encore produit/);
  // un grand livre lu en 2026 (cas imprévu) reste comparé ; FEC absent = inconnu, FEC à produire par Mon QG
  const [g26] = comparerGrandLivreFEC(soldesGrandLivre('Compte 606100 Achats\nTotal compte 606100 100,00 0,00'), null, {}, { an: 2026 });
  assert.deepEqual([g26.etat, g26.ok, g26.collecte[0].source], ['inconnu', false, 'Mon QG']);
  assert.equal(comparerGrandLivreFEC(null, null, {}, { an: 2025 })[0].code, 'gl_fec_a_venir');
  // année ou règle inconnue : source « inconnue », jamais une demande à Fideliance
  assert.deepEqual(collecteGrandLivreFEC(['grandLivre'], undefined).map((x) => [x.source, x.demander]), [['inconnue', false]]);
  assert.deepEqual(collecteGrandLivreFEC(['fec'], 2025, {}).map((x) => [x.source, x.demander]), [['inconnue', false]]);
});

test('L14 : case de collecte « grand livre et FEC du cabinet » pour l’exercice 2025, plus aucune à partir de l’exercice 2026', () => {
  const d = docLmnp('fiscal', 'grandlivre');
  const d25 = docDeLAnnee(d, 2025);
  assert.equal(d25.collecte, 'mail');
  assert.ok(!d25.absent);
  assert.equal(cases(d, [], 2025, AUJ).length, 1);
  assert.equal(docDeLAnnee(d, 2026).absent, true);
  assert.deepEqual(cases(d, [], 2026, AUJ), []);
  assert.deepEqual(cases(d, [], 2027, AUJ), []);
  assert.ok(d.mots.test('2026-11-25 - Grand livre 2025 - LMNP.pdf') && d.mots.test('FEC20251231.txt'));
});

// ---------- P2 : 2044, jamais un faux 0 ----------
test('P2 : ligne 211 absente = totaux et cases de la 2042 inconnus (null), contrôles impossibles, case de collecte', () => {
  const x = calculer2044({ immeubles: [{ nom: 'F2', lignes: { 222: 20, 224: 1000, 250: 500 } }], deficitsAnterieurs: [], declare: { '4BA': 0 } });
  assert.deepEqual([x.immeubles[0][215], x.immeubles[0][261], x.immeubles[0][263]], [null, null, null]);
  assert.equal(x.immeubles[0][240], 1020, 'les frais connus restent connus');
  assert.deepEqual(['420', '431', '4BA', '4BB', '4BC'].map((k) => x.cases[k]), [null, null, null, null, null]);
  assert.ok(x.controles.length && x.controles.every((c) => c.ok === false), 'aucun contrôle vert sur un montant inconnu');
  assert.ok(x.controles.some((c) => /case 4BA : contrôle impossible/.test(c.nom)));
  const c = x.aCollecter.find((a) => a.ligne === '211');
  assert.equal(c.case, 'perso|justificatifs|recapbaltard');
  assert.ok(caseExiste(c.case));
  assert.ok(x.aCollecter.every((a) => !/fideliance/i.test(`${a.ou} ${a.case}`)), 'jamais Fideliance : loyers et intérêts ont leurs sources');
  assert.ok(caseExiste(calculer2044({ immeubles: [{ nom: 'P', lignes: { 211: 100 } }], deficitsAnterieurs: [] }).aCollecter.find((a) => a.ligne === '250').case));
});

testVraisPerso('P2 : ligne illisible = inconnu ; déficits d’avant non renseignés = 451 et 4BD inconnus (pas 0) ; 2025 inchangée', () => {
  const ill = calculer2044({ immeubles: [{ nom: 'F2', lignes: { 211: 1000, 224: 'x', 250: 0 } }], deficitsAnterieurs: [] });
  assert.deepEqual([ill.immeubles[0][240], ill.cases[420], ill.cases['4BA']], [null, null, null]);
  const sans = calculer2044({ immeubles: [{ nom: 'F2', lignes: { 211: 1000, 222: 20, 250: 0 } }] });
  assert.deepEqual([sans.cases[451], sans.cases['4BD']], [null, null]);
  assert.equal(sans.cases['4BA'], 980);
  assert.ok(sans.aCollecter.some((a) => a.ligne === '451' && caseExiste(a.case)));
  assert.equal(sans.comparee, false, 'pas de déclaration déposée : rien n’est dit « retombe sur la déclaration »');
  const d25 = declarations2044(PERSO).find((d) => d.annee === 2025);
  assert.deepEqual([d25.cases['4BA'], d25.cases['4BD'], d25.comparee, d25.aCollecter.length], [15, 0, true, 0]);
  // écran : « inconnu », jamais « – » ni 0 ; le vert seulement contre une déclaration déposée
  const ecran = fs.readFileSync(new URL('../public/perso.js', import.meta.url), 'utf8');
  assert.match(ecran, /const inc = \(v\) => \(v == null \? '<span class="erreur">inconnu<\/span>'/);
  // 07/12 (relecture F3, M4) : plus de vert global : seules les cases comparées sont nommées ; DRI « vraisemblable », jamais ✅
  assert.match(ecran, /x\.comparee \? `✅ Cases comparées à la déclaration déposée : \$\{x\.controles\.filter\(\(c\) => c\.attendu !== undefined\)/);
  assert.doesNotMatch(ecran, /Chaque case retombe/);
  assert.match(ecran, /DRI vraisemblable .*règle de calcul de la DSEC pas encore validée.*\(pas vert\)/); // 08/12 (P4) : la DSEC est comparée aux comptes, jamais verte tant que la règle n'est pas validée
  // F2 : travaux d'énergie non renseignés sur un déficit : 4BB et 4BC inconnues, jamais 0
  const def = calculer2044({ immeubles: [{ nom: 'A', lignes: { 211: 5000, 222: 20, 224: 14000, 250: 8000 } }], deficitsAnterieurs: [{ annee: 2024, montant: 'x' }] });
  assert.deepEqual([def.cases['4BB'], def.cases['4BC'], def.cases[434], def.cases[451]], [null, null, null, null]);
  assert.ok(def.points.some((p) => /ligne 434/.test(p.titre)) && def.points.some((p) => /illisibles/.test(p.titre)));
});

// ---------- P4 : DRI ----------
test('P4 : DRI pas remplie : DSAE inconnue (pas décochée), DSEC et DSAA à collecter aux bonnes sources, jamais Fideliance', () => {
  const r = caseDRI(undefined, { distributions: null });
  assert.deepEqual(r.cases, { DSAE: null, DSEC: null, DSAA: null });
  assert.deepEqual(r.aCollecter.filter((a) => a.case).map((a) => a.case), ['perso|justificatifs|gerant', 'fci|social|attestation']);
  assert.ok(r.aCollecter.filter((a) => a.case).every((a) => caseExiste(a.case)));
  assert.ok(r.aCollecter.every((a) => !/fideliance|fiche de paie/i.test(a.ou)));
  const y26 = etatDri3916(PERSO).find((y) => y.annee === 2026);
  assert.equal(y26.dri.cases.DSAE, null);
  assert.deepEqual(etatDri3916(PERSO).find((y) => y.annee === 2025).dri.aCollecter, [], '2025 déposée : rien à collecter');
});

test('P4 : revenu de gérant (1GB, 6DE) : déclaration déposée pour 2025, comptes FCI de Mon QG et Urssaf dès 2026 ; aucun brouillon à Fideliance', () => {
  const g = doc('perso', 'justificatifs', 'gerant');
  const d25 = docDeLAnnee(g, 2025), d26 = docDeLAnnee(g, 2026);
  assert.equal(d25.collecte, 'toi');
  assert.match(d25.ou, /déclaration de revenus déposée/);
  // 07/12 (relecture M2) : calcul 644 + 646 depuis le FEC pas branché : la case reste « à collecter » (toi), jamais « à produire »
  assert.equal(d26.collecte, 'toi');
  assert.match(d26.ou, /Mon QG.*644.*646.*tant que le calcul n’est pas branché.*urssaf\.fr/);
  assert.ok(!marquerConnuEtDemande(d26, { periode: '2026', etat: 'manque' }, 2026, [], 'perso').aProduire);
  for (const d of [d25, d26]) {
    assert.doesNotMatch(d.ou, /sinon Fideliance/);
    assert.equal(destinataire(d, { etat: 'manque' }, COMPTABLE, 'Compta perso'), null);
  }
});

// ---------- S7 : TVA de FCI ----------
test('S7 : aucune déclaration = inconnu (pas vert) + case de collecte impots.gouv ; périodicité inconnue = à recopier depuis impots.gouv', () => {
  const r = rapprocherTVA(FCI, null, [], { an: 2026, op: 'fci', nom: 'FCI' });
  assert.deepEqual([r.etat, r.ok], ['inconnu', null]);
  const decl = r.aCollecter.find((a) => a.case === 'fci|comptes|tva');
  assert.ok(decl && caseExiste(decl.case));
  assert.match(decl.ou, /impots\.gouv/);
  // 07/12 (points 27 et 29) : 2026 a sa périodicité (message de Franck) : plus rien à recopier ; sans elle, à recopier
  assert.ok(!r.aCollecter.some((a) => /périodicité/.test(a.quoi)));
  const sans = rapprocherTVA({ ...FCI, tva: { ...FCI.tva, periodiciteLue: {} } }, null, [], { an: 2026, op: 'fci', nom: 'FCI' });
  assert.ok(sans.aCollecter.some((a) => /périodicité/.test(a.quoi) && /impots\.gouv/.test(a.ou)));
  const t = doc('fci', 'comptes', 'tva');
  assert.equal(t.collecte, 'toi');
  assert.doesNotMatch(t.ou, /Fideliance/);
  assert.ok(t.mots.test('2026-05-20 - Déclaration de TVA CA3 avril 2026 - FCI.pdf'));
});

test('S7 : lignes du FEC absentes : exercice 2026 = écritures de Mon QG (rien à demander) ; 2025 = FEC du cabinet, Fideliance seulement si introuvable', () => {
  const decl = [{ periode: '2026-01', collectee: 10, deductible: 5, netAPayer: 5 }];
  const r = rapprocherTVA(FCI, null, decl, { an: 2026 });
  assert.deepEqual([r.etat, r.ok, r.aCollecter[0].source, r.aCollecter[0].demander], ['inconnu', null, 'Mon QG', false]);
  const s25 = sourceFEC(FCI, 2025, 'fci');
  assert.deepEqual([s25.source, s25.case], ['cabinet', 'fci|comptes|fec']);
  assert.match(s25.ou, /mails reçus du cabinet/);
  assert.match(s25.demander, /seulement si introuvable/);
  assert.equal(sourceFEC({}, 2026).source, 'inconnue');
});

// ---------- S5 : comptes annuels et décision ----------
test('S5 : bilan, approbation, affectation : exercice 2025 = mails et impots.gouv / greffe (pas de brouillon à Fideliance) ; exercice 2026 = Mon QG', () => {
  const liste = [['fci', 'bilan', 'FCI'], ['fci', 'appro', 'FCI'], ['chelsy', 'bilan', 'Chelsy Invest'], ['chelsy', 'appro', 'Chelsy Invest'], ['chelsy', 'affectation', 'Chelsy Invest']];
  for (const [s, id, nom] of liste) {
    const d = doc(s, 'comptes', id), d25 = docDeLAnnee(d, 2025), d26 = docDeLAnnee(d, 2026);
    assert.notEqual(d25.collecte, 'comptable', `${s} ${id} 2025`);
    assert.match(d25.ou, /seulement si introuvable/, `${s} ${id} 2025 : Fideliance en dernier recours`);
    assert.equal(d26.collecte, 'outil', `${s} ${id} 2026 : produit par Mon QG`);
    const c = marquerConnuEtDemande(d26, { etat: 'manque', periode: '2026' }, 2026, [], null, {}, /fideliance/);
    assert.deepEqual([c.aDemander, c.demande, c.malAdresse, c.aProduire], [undefined, undefined, undefined, d26.ou], `${s} ${id} 2026 : à produire, jamais à demander`);
    assert.match(d26.ou, /Mon QG/, `${s} ${id} 2026`);
    assert.doesNotMatch(d26.ou, /Fideliance/, `${s} ${id} 2026`);
    assert.equal(docDeLAnnee(d, 2030).ou, d26.ou, 'durable : les exercices suivants aussi');
    for (const x of [d25, d26]) assert.equal(destinataire(x, { etat: 'manque' }, COMPTABLE, nom), null, `${s} ${id} : aucun brouillon à Fideliance`);
    // la case de l'exercice 2026 (papier de clôture rangé l'année suivante) suit bien la règle de 2026
    assert.ok(casesGestion(d, [], 2026, AUJ).length >= 1, `${s} ${id} : une case pour l’exercice 2026`);
  }
});

// ---------- S6 : dépôt au greffe ----------
test('S6 : Chelsy (société civile) : aucune case « dépôt au greffe », comme la règle greffe ; FCI : infogreffe, puis dépôt par toi', () => {
  assert.equal(CHELSY.greffe.depotObligatoire, false);
  const ch = doc('chelsy', 'comptes', 'greffe');
  for (const an of [2025, 2026, 2027]) { assert.equal(docDeLAnnee(ch, an).absent, true); assert.deepEqual(cases(ch, [], an, AUJ), []); }
  assert.equal(FCI.greffe.depotObligatoire, true);
  const f = doc('fci', 'comptes', 'greffe'), f25 = docDeLAnnee(f, 2025), f26 = docDeLAnnee(f, 2026);
  assert.equal(f25.collecte, 'toi');
  assert.match(f25.ou, /infogreffe\.fr/);
  assert.match(f26.ou, /guichet unique.*Mon QG/);
  for (const x of [f25, f26]) { assert.doesNotMatch(x.ou, /Fideliance/); assert.equal(destinataire(x, { etat: 'manque' }, COMPTABLE, 'FCI'), null); }
  assert.ok(cases(f, [], 2026, AUJ).length >= 1, 'FCI garde sa case');
});

test('S7 (relecture G2, G3) : noter_tva : formulaire lu, montants retrouvés dans la pièce, net contrôlé, Chelsy refusée, double lecture en deux appels', async () => {
  const { importerDeclarationTVA, declarationsTVA, periodiciteTVA } = await import('../api/_tva_declarations.js');
  const { contextesDuTexte, montantsDuTexte, formulairesDuTexte } = await import('../api/_verite.js');
  const { OUTILS } = await import('../api/_outils_notes.js');
  const outil = OUTILS.find((o) => o.name === 'noter_tva');
  assert.ok(outil);
  assert.ok(outil.inputSchema.required.includes('formulaire') && !outil.inputSchema.required.includes('relu'));
  assert.deepEqual(outil.inputSchema.properties.societe.enum, ['fci']);
  assert.match(doc('fci', 'comptes', 'tva').ou, /noter_tva/);
  const { contextesDuTexte: ctx, periodesDuTexte } = await import('../api/_verite.js');
  // vrais libellés de la 3310-CA3 ; la base hors taxe (602,50) n'est sur aucune ligne de TVA
  const texte = 'Déclaration de TVA 3310CA3\nPériode du 01/01/2026 au 31/03/2026\nBase hors taxe 602,50\nTotal de la TVA brute due 120,50\nTotal TVA déductible 20,00\nTVA nette due 100,50\nTotal à payer 100,50\n';
  assert.deepEqual(periodesDuTexte(texte), ['2026-T1']);
  assert.deepEqual(periodesDuTexte('du 01/03/2026 au 31/03/2026 ; du 01/01/2026 au 31/12/2026 ; du 01/01/2026 au 30/03/2026'), ['2026-03', '2026']);
  const fiche = (t, nom, le = '2026-12-07T09:00:00Z') => ({ noms: [nom], le, texte: true, montants: montantsDuTexte(t), contextes: contextesDuTexte(t), formulaires: formulairesDuTexte(t), periodes: periodesDuTexte(t) });
  const sha = 'a'.repeat(64), sha2 = 'c'.repeat(64), sha3 = 'd'.repeat(64), sha4 = 'e'.repeat(64);
  const sansDates = texte.replace('Période du 01/01/2026 au 31/03/2026\n', '');
  const deux = texte + 'Période du 01/04/2026 au 30/06/2026\n';
  const m = new Map([[`piece_lue:${sha}`, fiche(texte, '2026-04 declaration FCI.pdf')],
    [`piece_lue:${sha2}`, { noms: ['scan TVA.pdf'], texte: false, montants: [] }],
    [`piece_lue:${sha3}`, fiche(deux, 'deux periodes.pdf')],
    [`piece_lue:${sha4}`, fiche(sansDates, 'sans dates.pdf')]]);
  assert.equal(typeof ctx, 'function');
  const lire = async (k) => m.get(k) ?? {}, ecrire = async (k, v) => { m.set(k, v); return v; };
  const base = { op: 'fci', an: 2026, periode: '2026-T1', formulaire: 'CA3', collectee: 120.5, deductible: 20, netAPayer: 100.5, source: '2026-04 declaration FCI.pdf', empreinte: sha };
  const err = async (x) => (await importerDeclarationTVA({ ...base, ...x }, { lire, ecrire })).erreur;
  assert.match(await err({ op: 'chelsy' }), /pas assujettie/);
  assert.match(await err({ formulaire: undefined }), /formulaire manquant/);
  assert.match(await err({ periode: '2026' }), /CA3 couvre un mois .* jamais l'année/);
  assert.match(await err({ formulaire: 'CA12', periode: '2026-T1' }), /CA12 couvre l'année/);
  assert.match(await err({ formulaire: 'CA12', periode: '2026' }), /formulaire CA12 introuvable/);
  assert.match(await err({ collectee: undefined }), /jamais 0/);
  assert.match(await err({ netAPayer: 99.5 }), /≠ net à payer/);
  assert.match(await err({ collectee: 130.5, netAPayer: 110.5 }), /130\.50 € introuvable/);
  assert.match(await err({ empreinte: 'b'.repeat(64) }), /empreinte refusée/);
  assert.match(await err({ empreinte: sha2, source: 'scan TVA.pdf' }), /formulaire CA3 introuvable|pas de texte/);
  assert.match(await err({ periode: '2025-12' }), /hors de l'année/);
  // M-b : période saisie absente de la pièce, ou dates introuvables : refusé
  assert.match(await err({ periode: '2026-T2' }), /2026-T2.*absente.*couvre 2026-T1/);
  assert.match(await err({ empreinte: sha4, source: 'sans dates.pdf' }), /dates de la période .* introuvables/);
  // M-a : montant présent dans la pièce mais pas sur la ligne de son libellé (hors contexte) : refusé
  assert.match(await err({ collectee: 602.5, deductible: 502, netAPayer: 100.5 }) || '', /introuvable|pas sur la ligne/);
  assert.match(await err({ deductible: 100.5, netAPayer: 20 }), /TVA déductible.*100\.50 € présent .* pas sur la ligne « Total TVA déductible »/);
  // M-b : une pièce ne sert qu'à une période (même en attente de 2e lecture)
  assert.equal((await importerDeclarationTVA({ ...base, empreinte: sha3, source: 'deux periodes.pdf' }, { lire, ecrire, maintenant: '2026-12-07T09:30:00Z' })).aRelire, true);
  assert.match(await err({ empreinte: sha3, source: 'deux periodes.pdf', periode: '2026-T2' }), /sert déjà à la période 2026-T1/);
  // « relu » dans le même appel ne compte pas : 1re lecture seulement
  const un = await importerDeclarationTVA({ ...base, relu: { collectee: 120.5, deductible: 20, netAPayer: 100.5 } }, { lire, ecrire, maintenant: '2026-12-07T10:00:00Z' });
  assert.equal(un.aRelire, true);
  assert.match(un.message, /relu.*ignoré/);
  assert.equal((await declarationsTVA('fci', 2026, lire)).liste.length, 0, 'rien de chargé après une seule lecture');
  // F-a : 2e appel sans relecture de la pièce (fiche datée avant la 1re saisie) : refusé, la 1re lecture reste en attente
  const sansRelire = await importerDeclarationTVA(base, { lire, ecrire, maintenant: '2026-12-07T10:02:00Z' });
  assert.match(sansRelire.erreur, /n'a pas été relue .* depuis la 1re saisie/);
  m.set(`piece_lue:${sha}`, fiche(texte, '2026-04 declaration FCI.pdf', '2026-12-07T10:03:00Z')); // relue par lire_piece_jointe
  const ok = await importerDeclarationTVA(base, { lire, ecrire, maintenant: '2026-12-07T10:05:00Z' });
  assert.deepEqual([ok.ok, ok.cle, ok.nombre], [true, 'tva-declarations:fci:2026', 1], JSON.stringify(ok));
  const { liste } = await declarationsTVA('fci', 2026, lire);
  assert.deepEqual([liste[0].formulaire, liste[0].collectee, liste[0].horsContexte], ['CA3', 120.5, undefined]);
  assert.match(liste[0].methode, /deux lectures .*10:00.*10:05/);
  // une CA3 trimestrielle lue prouve la périodicité 2026 (même formulaire que l'indice 3310CA3)
  assert.equal(periodiciteTVA(FCI.tva, 2026, liste).valeur, 'trimestrielle');
  assert.notEqual(rapprocherTVA(FCI, null, liste, { an: 2026 }).points[0].titre, 'TVA 2026 : aucune déclaration chargée');
});

test('S5 : état réel de l’exercice 2026 de FCI : bilan, FEC et décision « à produire » par Mon QG, aucun « à demander »', async () => {
  const { etatDepuisFichiers } = await import('../api/_gestion.js');
  const e = etatDepuisFichiers(SOCIETES.fci, new Map(), 2026, '2027-07-15', {}, [], [], {});
  const cs = (id) => e.groupes.find((g) => g.id === 'comptes').docs.find((d) => d.id === id);
  for (const id of ['bilan', 'fec', 'appro']) {
    assert.equal(cs(id).collecte, 'outil', id);
    assert.ok(cs(id).cases.length, id);
    for (const c of cs(id).cases) { assert.ok(!c.aDemander && !c.demande, id); if (c.etat === 'manque') assert.ok(c.aProduire, id); }
  }
});

// ---------- 07/12, suite : RBE, cession, SCI de Chelsy, périodicité de TVA de FCI ----------
test('RBE et cession : papier unique manquant = « à retrouver » (mails, OneDrive, infogreffe, impots.gouv), jamais « à produire » ; Fideliance en dernier recours', async () => {
  for (const [s, g, id] of [['fci', 'juridique', 'rbe'], ['chelsy', 'juridique', 'rbe'], ['chelsy', 'juridique', 'cession']]) {
    const d = doc(s, g, id);
    for (const an of [2025, 2026, 2027]) {
      const da = docDeLAnnee(d, an);
      assert.equal(da.collecte, 'mail', `${s} ${id} ${an} : jamais « outil » ni brouillon direct au comptable`);
      assert.equal(destinataire(da, { etat: 'manque' }, undefined, s), null, `${s} ${id} : aucun brouillon à Fideliance`);
      const c = marquerConnuEtDemande(da, { periode: 'unique', etat: 'manque' }, an, [], s);
      assert.ok(c.aRetrouver && !c.aProduire && !c.aDemander, `${s} ${id} ${an} : à retrouver`);
      assert.match(c.aRetrouver, /mails reçus.*OneDrive.*(infogreffe|impots\.gouv).*Fideliance seulement si introuvable/);
    }
    assert.match(d.ou, /dès 2026 : .*Mon QG/, 'les changements futurs passent par Mon QG (D01)');
  }
  // la configuration refuse un papier unique en collecte « outil »
  const faux = { ...CHELSY, groupes: [{ id: 'juridique', nom: 'J', docs: [{ id: 'rbe', nom: 'RBE', freq: 'unique', mots: { re: 'rbe' }, collecte: 'mail', ou: 'x', aPartirDe: { 2026: { collecte: 'outil' } } }] }] };
  assert.ok(verifierDocs(faux.groupes.flatMap((g) => g.docs), 'test').some((e) => /papier unique en collecte « outil »/.test(e)));
  // écran : « À retrouver » et « À produire par Mon QG », jamais « Pas encore demandé »
  const ecran = fs.readFileSync(new URL('../public/gestion.js', import.meta.url), 'utf8');
  // la vraie fonction de l'écran, exécutée (relecture F5 : une ligne mêlée est dite case par case)
  const corps = ecran.slice(ecran.indexOf('  function statutDemande('), ecran.indexOf('\n  }\n', ecran.indexOf('  function statutDemande(')) + 4);
  const statutDemande = new Function('esc', 'jjmm', `${corps}; return statutDemande;`)((x) => String(x), (x) => x);
  const brut = (h) => h.replace(/<[^>]+>/g, '|');
  assert.match(brut(statutDemande([{ libelle: 'une fois', aRetrouver: 'x' }], { collecte: 'mail' })), /À retrouver \(mails, OneDrive, infogreffe…\)/);
  assert.doesNotMatch(brut(statutDemande([{ libelle: 'une fois', aRetrouver: 'x' }], { collecte: 'mail' })), /Pas encore demandé/);
  assert.match(brut(statutDemande([{ libelle: 'exercice 2026', aProduire: 'Mon QG' }], { collecte: 'outil' })), /À produire par Mon QG/);
  const mele = brut(statutDemande([{ libelle: '2025-T1', aRetrouver: 'x' }, { libelle: '2025-T2', aProduire: 'y' }, { libelle: '2025-T3', aDemander: true }], { collecte: 'mail' }));
  assert.match(mele, /À produire par Mon QG \(2025-T2\)/);
  assert.match(mele, /À retrouver \(mails, OneDrive, infogreffe…\) \(2025-T1\)/);
  assert.match(mele, /Pas encore demandé \(2025-T3\)/);
  // état réel : RBE de FCI manquant en 2026 = à retrouver
  const { etatDepuisFichiers } = await import('../api/_gestion.js');
  const e = etatDepuisFichiers(SOCIETES.fci, new Map(), 2026, '2027-07-15', {}, [], [], {});
  const rbe = e.groupes.find((x) => x.id === 'juridique').docs.find((x) => x.id === 'rbe');
  assert.ok(rbe.cases.every((c) => c.etat !== 'manque' || (c.aRetrouver && !c.aProduire)), JSON.stringify(rbe.cases));
});

test('SCI de Chelsy : plaquette jamais à Fideliance ni produite par Mon QG ; compte courant lu dans le FEC de Chelsy dès 2026', () => {
  for (const id of ['les3m', 'freeriders', 'trident']) {
    const d = doc('chelsy', 'sci', id), d25 = docDeLAnnee(d, 2025), d26 = docDeLAnnee(d, 2026);
    assert.equal(d25.collecte, 'mail');
    assert.match(d25.ou, /mails reçus.*OneDrive.*seulement si introuvable : le gérant ou l’expert-comptable/);
    assert.equal(d26.collecte, 'mail', `${id} : les comptes de la SCI ne sont pas tenus par Mon QG`);
    assert.match(d26.ou, /gérant ou l’expert-comptable.*ni demandée à Fideliance/);
    assert.equal(destinataire(d26, { etat: 'manque' }, undefined, 'chelsy'), null);
  }
  for (const id of ['cc3m', 'ccfreeriders', 'cctrident']) {
    const d = doc('chelsy', 'sci', id);
    assert.notEqual(docDeLAnnee(d, 2025).collecte, 'comptable');
    // 07/12 (relecture M2) : calcul depuis le FEC de Chelsy pas branché : reste « à collecter » (toi), jamais « à produire »
    assert.equal(docDeLAnnee(d, 2026).collecte, 'toi');
    assert.match(docDeLAnnee(d, 2026).ou, /comptes de Chelsy Invest.*tant que le calcul n’est pas branché/);
  }
  const reste = Object.values(SOCIETES).filter((s) => ['fci', 'chelsy'].includes(s.id)).flatMap((s) => s.groupes.flatMap((g) => g.docs.map((x) => [s.id, g.id, x])))
    .filter(([, , x]) => docDeLAnnee(x, 2026).collecte === 'comptable').map(([s, g, x]) => `${s}|${g}|${x.id}`);
  assert.deepEqual(reste, [], 'aucun papier FCI ou Chelsy demandé au comptable pour 2026 (D01)');
});

testVraisSocietes('S7 : périodicité de TVA de FCI lue dans les documents déjà là (CA3 du 1er trimestre 2024), jamais devinée pour 2026', async () => {
  const { periodiciteTVA } = await import('../api/_tva_declarations.js');
  assert.equal(FCI.tva.periodicite, null, 'aucune valeur pour toutes les années');
  const p24 = periodiciteTVA(FCI.tva, 2024, []);
  assert.equal(p24.valeur, 'trimestrielle');
  assert.match(p24.source, /01\/01\/2024 au 31\/03\/2024.*EDI-TVA 03 2024.*empreinte [0-9a-f]{64}/);
  // 07/12 (points 27 et 29) : Franck a dit « TVA au trimestre » : 2026 a maintenant sa source ; une année sans source reste inconnue
  const p26 = periodiciteTVA(FCI.tva, 2026, []);
  assert.equal(p26.valeur, 'trimestrielle');
  assert.match(p26.source, /Franck, message du 07\/12\/2026.*TVA au trimestre/);
  const p25 = periodiciteTVA(FCI.tva, 2025, []);
  assert.equal(p25.valeur, null, '2024 ne vaut pas pour 2025');
  assert.match(p25.indice, /trimestrielle en 2024.*ne vaut pas pour 2025/); // relecture 08/12 : dernière année AVANT celle demandée
  assert.equal(periodiciteTVA(FCI.tva, 2028, []).valeur, null, '2027 ne vaut pas pour 2028'); // action 75 : 2027 écrit, avec la loi pour source
  const sansFranck = { ...FCI.tva, periodiciteLue: { 2024: FCI.tva.periodiciteLue['2024'] } };
  const r = rapprocherTVA({ ...FCI, tva: sansFranck }, null, [], { an: 2026 });
  const per = r.aCollecter.find((x) => /périodicité/.test(x.quoi));
  assert.equal(per.qui, 'Franck');
  assert.match(per.ou, /jamais/);
  assert.doesNotMatch(JSON.stringify(per), /Fideliance/);
  // une déclaration 2026 chargée (noter_tva) prouve la périodicité de 2026, avec sa source
  assert.equal(periodiciteTVA(sansFranck, 2026, [{ periode: '2026-T1', source: '2026-04 CA3 FCI.pdf' }]).valeur, null, 'sans formulaire lu : rien de prouvé');
  const q = periodiciteTVA(sansFranck, 2026, [{ periode: '2026-T1', formulaire: 'CA3', source: '2026-04 CA3 FCI.pdf' }]);
  assert.deepEqual([q.valeur, /2026-T1.*CA3/.test(q.source)], ['trimestrielle', true]);
});

// ---------- relecture du 07/12 (G1, G4, M6, F4, F6) ----------
test('G1 : casesDeCollecte(an) suit l’exercice collecté (an-1) : bilan FCI 2025 attendu par mail en 2026, produit par l’outil en 2027', async () => {
  const { casesDeCollecte } = await import('../api/_sites.js');
  const { exerciceCollecte, docCollecteEn } = await import('../api/_doc_annee.js');
  const bilan = doc('fci', 'comptes', 'bilan');
  assert.equal(exerciceCollecte(bilan, 2026), 2025, 'papier « an-1 » : exercice précédent');
  assert.equal(exerciceCollecte({ freq: 'mois' }, 2026), 2026);
  assert.equal(docCollecteEn(bilan, 2026).collecte, 'mail');
  assert.equal(docCollecteEn(bilan, 2027).collecte, 'outil');
  const c26 = casesDeCollecte(2026).find((c) => c.cle === 'fci|comptes|bilan');
  assert.deepEqual([c26 && c26.collecte, c26 && c26.attendus], ['mail', 1]);
  assert.equal(casesDeCollecte(2027).find((c) => c.cle === 'fci|comptes|bilan'), undefined, 'exercice 2026 produit par l’outil : pas de site');
  // F4 : papiers sans objet absents de la liste (greffe de Chelsy, grand livre LMNP dès l'exercice 2026)
  assert.equal(casesDeCollecte(2026).find((c) => c.cle === 'chelsy|comptes|greffe'), undefined);
  assert.equal(casesDeCollecte(2027).find((c) => c.cle === 'lmnp|fiscal|grandlivre'), undefined);
});

test('G4 : FEC 2025 de FCI et Chelsy manquant = « à retrouver » (mails, OneDrive), jamais « pas encore demandé » ; la garde ne pousse pas à demander', async () => {
  const { lignesEtatGestion } = await import('../api/_outils_notes.js');
  const { textePapiers } = await import('../api/_garde.js');
  for (const s of ['fci', 'chelsy']) {
    const d = doc(s, 'comptes', 'fec');
    const c = marquerConnuEtDemande(docDeLAnnee(d, 2025), { periode: '2025', etat: 'manque' }, 2025, [], s, {});
    // F-c : « ou » dit déjà « mails reçus … puis OneDrive » : repris tel quel, sans texte en double
    assert.equal(c.aRetrouver, d.ou, s);
    assert.match(c.aRetrouver, /^mails reçus (de|du) [^ ]+.*puis OneDrive/, s);
    assert.doesNotMatch(c.aRetrouver, /mails reçus.*mails reçus/, s);
    assert.ok(!c.aDemander && !c.demande, `${s} : pas de demande`);
    assert.equal(destinataire(docDeLAnnee(d, 2025), COMPTABLE), null, `${s} : aucun brouillon au comptable`);
    // M6 : etat_gestion montre « à retrouver » et « à produire »
    const etat = { groupes: [{ id: 'comptes', nom: 'Comptes', docs: [{ id: 'fec', nom: 'FEC', ou: d.ou, cases: [c, { periode: '2026', etat: 'manque', aProduire: 'Mon QG' }] }] }] };
    const l = lignesEtatGestion(etat, 'manque');
    assert.match(l[0].a_retrouver, /OneDrive/);
    assert.ok(!l[0].pas_encore_demande);
    assert.equal(l[1].a_produire, 'Mon QG');
  }
  // exercice 2026 (après le cabinet) : la règle ne s'applique plus (outil)
  assert.ok(!marquerConnuEtDemande(docDeLAnnee(doc('fci', 'comptes', 'fec'), 2026), { periode: '2026', etat: 'manque' }, 2026, [], 'fci', {}).aRetrouver);
  const t = textePapiers(['FCI › FEC 2025 : à retrouver (mails reçus, puis OneDrive)'], '2026-12-07');
  assert.match(t.detail, /cherche les papiers à retrouver/);
  assert.match(t.detail, /le cabinet seulement en dernier recours/);
  assert.doesNotMatch(t.detail, /« prépare les demandes des papiers manquants »/);
});

test('F6 : verifierDocs refuse une méthode de collecte inconnue (document, aPartirDe, parAn)', () => {
  const base = { id: 'x', nom: 'X', freq: 'an', mots: /x/ };
  assert.deepEqual(verifierDocs([{ ...base, collecte: 'outil' }], 't'), []);
  assert.deepEqual(verifierDocs([{ ...base, collecte: 'robot:free' }], 't'), []);
  assert.match(verifierDocs([{ ...base, collecte: 'fideliance' }], 't').join(), /collecte « fideliance » inconnue/);
  assert.match(verifierDocs([{ ...base, collecte: 'mail', aPartirDe: { 2026: { collecte: 'logiciel' } } }], 't').join(), /aPartirDe 2026 : collecte/);
  assert.match(verifierDocs([{ ...base, collecte: 'mail', parAn: { 2025: { collecte: '' } } }], 't').join(), /parAn 2025 : collecte/);
});

// ---------- 2e relecture du 07/12 (M-a, F-b, F-d, F-e) ----------
test('M-a : montant sur la ligne de son libellé, variantes CA3 et CA12 ; libellé seul sur la ligne d’au-dessus accepté', async () => {
  const { surSaLigne } = await import('../api/_tva_declarations.js');
  const { contextesDuTexte } = await import('../api/_verite.js');
  const f = (t) => ({ contextes: contextesDuTexte(t) });
  const ca12 = f('3517-S CA12\nTotal de la taxe due\n1 250,00\nTotal des taxes déductibles\n250,00\nTaxe nette due\n1 000,00\nCrédit de taxe antérieur\n40,00\n');
  assert.equal(surSaLigne(ca12, 'collectee', 1250), true);
  assert.equal(surSaLigne(ca12, 'deductible', 250), true);
  assert.equal(surSaLigne(ca12, 'netAPayer', 1000), true);
  assert.equal(surSaLigne(ca12, 'creditReporte', 40), true);
  assert.equal(surSaLigne(ca12, 'creditDegage', 40), false, '« crédit de taxe antérieur » n’est pas le crédit dégagé');
  assert.equal(surSaLigne(ca12, 'netAPayer', 250), false, 'montant de la ligne déductible');
  const ca3 = f('25 Crédit de TVA 75,00\nTVA collectée 75,00\n'); // numéro de ligne de la CA3 devant le libellé : accepté
  assert.equal(surSaLigne(ca3, 'creditDegage', 75), true);
  assert.equal(surSaLigne(f('TVA collectée 75,00\n'), 'collectee', 75), false, '« TVA collectée » n’est pas un libellé de la déclaration');
});

testD('F-b : l’indice TVA 2026 de FCI cite le relevé d’avril et son texte gardé ; le prélèvement y est bien', () => {
  const ind = FCI.tva.indices['2026'];
  assert.equal(ind.formulaire, 'CA3');
  assert.match(ind.source, /tests\/donnees\/releves-fci-2026\/2026-04\.txt/);
  const t = donnee('releves-fci-2026/2026-04.txt', 'utf8');
  assert.match(t, /22\.04 22\.04 Prlv B2B Dgfip\s*\nTVA1-04(?:2026)-3310CA3\S*\s*\n395,00/); // mois 04, année 2026, imprimé 3310-CA3 : pas un numéro privé, groupé pour l'essai 52b
});

test('F-d, F-e : papier « mail » d’avant 2026 (tout expéditeur) à retrouver ; introuvable 30 jours après la date attendue = brouillon « dernier recours » à Fideliance si « ou » la nomme, jamais envoyé', async () => {
  const { papiersEnRetard, brouillonDemande, dernierRecoursDe } = await import('../api/_papiers_demandes.js');
  const { papiersJamaisDemandes } = await import('../api/_garde.js');
  const { DEMANDES } = await import('../api/_config.js');
  const cfg = { ...DEMANDES, contacts: { ...DEMANDES.contacts, comptable: { ...DEMANDES.contacts.comptable, mail: 'compta@fideliance.fr' } } };
  // F-d : un papier « mail » d'un autre expéditeur (facture Microsoft 2025) est aussi « à retrouver »
  const ms = { id: 'm365', nom: 'Microsoft 365', collecte: 'mail', ou: 'facture Microsoft par mail', freq: 'an' };
  assert.match(marquerConnuEtDemande(ms, { periode: '2025', etat: 'manque' }, 2025, [], 'fci', {}).aRetrouver, /^mails reçus, puis OneDrive : facture Microsoft/);
  const fec = doc('fci', 'comptes', 'fec');
  const c = { ...marquerConnuEtDemande(docDeLAnnee(fec, 2025), { periode: '2025', libelle: 'exercice 2025', etat: 'manque' }, 2025, [], 'fci', {}), limite: '2026-06-30' };
  const etats = [{ societe: 'fci', nom: 'FCI', groupes: [{ id: 'comptes', nom: 'Comptes', docs: [{ id: 'fec', nom: fec.nom, collecte: 'mail', ou: docDeLAnnee(fec, 2025).ou, cases: [c] }, { ...ms, cases: [{ ...marquerConnuEtDemande(ms, { periode: '2025', etat: 'manque' }, 2025, [], 'fci', {}), limite: '2026-01-31' }] }] }] }];
  // moins de 30 jours après la date attendue : rien
  assert.deepEqual(papiersEnRetard(etats, '2026-07-20', cfg), []);
  const l = papiersEnRetard(etats, '2026-08-15', cfg);
  assert.equal(l.length, 1, 'Microsoft : « ou » ne nomme pas Fideliance, aucun brouillon');
  assert.deepEqual([l[0].type, l[0].a, l[0].vers], ['dernier-recours', 'compta@fideliance.fr', 'comptable']);
  const b = brouillonDemande(l[0]);
  assert.match(b.objet, /^Demande \(dernier recours\) : Fichier des écritures/);
  assert.match(b.corps, /ni dans mes mails ni dans mes dossiers/);
  // jamais pour une société que Fideliance ne tient pas
  assert.equal(dernierRecoursDe(fec, cfg, 'participations'), null);
  // la garde dit la même chose (ligne, pas d'envoi)
  const g = papiersJamaisDemandes(etats, '2026-08-15');
  assert.ok(g.some((x) => /FEC|écritures/.test(x) && /à retrouver .* toujours introuvable 30 jours après le 30\/06\/2026 : à demander à Fideliance \(dernier recours, brouillon seulement\)/.test(x)), JSON.stringify(g));
  assert.ok(g.some((x) => /Microsoft 365 : à retrouver/.test(x) && !/dernier recours/.test(x)));
});
