// D410 et D411 (17/12/2026, demande de Franck : frais de la conciergerie oubliés en trésorerie ; contrôle des frais mois par mois).
// Cas réel reproduit avec des noms et une année fictifs (dépôt public) : janvier = facture retenue sur le versement selon le rapport
// ET virée par le propriétaire (la plateforme l'avait payé directement : l'un des deux n'était pas dû, jamais tranché seul) ;
// décembre de l'an passé = facture payée par virement en janvier (comptée) ; février = facture ≠ rapport.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { cashflowLMNP, empreintePoint } = await import('../api/_compta_cashflow.js');
const F = await import('../api/_compta_frais_gestionnaire.js');

const RE = /concz/i;
const credit = (date, euros, libelle, compte = 'CPT') => ({ date, montant: euros, sens: 'credit', libelle, compte });
const debit = (date, euros, libelle, extra = {}) => ({ date, montant: euros, sens: 'debit', libelle, compte: 'CPT', ...extra });
const RELEVES = {
  versements: [{ id: 'concz|2031-01', payeur: 'concz', du: '2031-02-01', au: '2031-02-10', centimes: 100274 },
    { id: 'concz|2031-02', payeur: 'concz', du: '2031-03-01', au: '2031-03-10', centimes: 46080 }],
  lignes: [{ payeur: 'concz', bien: 'A', mois: '2031-01', loyer: 180015, retenues: 79741, versement: 'concz|2031-01', fichier: 'rapport janvier.pdf' },
    { payeur: 'concz', bien: 'A', mois: '2031-02', loyer: 66903, retenues: 20823, versement: 'concz|2031-02', fichier: 'rapport février.pdf' }],
  erreurs: []
};
const charge = (date, euros, objet) => ({ date, montant: euros, deductible: euros, fournisseur: 'Concz', objet, justificatif: 'Rangé (facture)', categorie: 'Gestion', traitement: 'Charge' });
const RECETTES = [{ date: '2031-01', montant: 180015, compte: true, source: 'Concz', objet: 'encaissé janvier' }, { date: '2031-02', montant: 66903, compte: true, source: 'Concz', objet: 'encaissé février' }];
const CHARGES = [charge('2031-01', 79742, 'Frais Concz janvier 2031 (facture FAC-1)'), charge('2031-02', 21303, 'Frais Concz février 2031 (facture F-2)')];
const ENTREES = [credit('2031-02-03', 1002.73, 'VIR RECU DE: S.A.S. CONCZ VERSEMENT JANVIER'), credit('2031-03-12', 185.02, 'VIR INST DE: S.A.S. CONCZ'), credit('2031-03-12', 284.74, 'VIR INST DE: S.A.S. CONCZ')];
const DIRECTS = [
  debit('2031-02-17', 797.42, 'VIR EUROPEEN EMIS / POUR: Concz / MOTIF: janv31', { statut: 'justifié', justif: '112-A/3 - Factures/Concz 2031/2031-01 - Facture FAC-1 (janvier).pdf' }),
  debit('2031-01-19', 647.80, 'VIR EUROPEEN EMIS / POUR: Concz / MOTIF: dec30', { statut: 'justifié', justif: '116-Compta/LMNP30/A/2030-12-30 - Concz - Facture décembre.pdf' })
];
const cf = (lignes, fg = RE, regles = []) => cashflowLMNP({ an: 2031, regles, aujourdhui: '2031-04-02', biensCompte: [[/^CPT$/, /^A$/]],
  config: [{ nomCourt: 'A', prets: [] }, { _retenu: RE, _parReleve: RE, _ecartGerant: RE, _fraisGestionnaire: fg }],
  biens: [{ nom: 'A', lignesRecettes: RECETTES, lignesCharges: CHARGES }],
  pointage: { lignes, entrees: ENTREES, releves: [] }, releves: RELEVES });

test('BLOQUANT D410 : virement direct au gestionnaire (facture rangée) compté en trésorerie, jamais au résultat ; facture déjà retenue = doute à trancher', () => {
  const sans = cf([]).biens[0], avec = cf(DIRECTS).biens[0];
  assert.equal(sans.reste - avec.reste, 64780, 'facture de l’an passé payée cette année : comptée ; janvier (déjà retenue) : pas comptée seule');
  assert.equal(sans.resultat, avec.resultat, 'jamais au résultat');
  const l = avec.detail.filter((x) => /virement à concz/.test(x.libelle));
  assert.equal(l.length, 1);
  assert.ok(/décembre 2030/.test(l[0].libelle) && l[0].k === 'depenses' && /D410/.test(l[0].source) && l[0].famille === 'Gestion');
  const d = avec.doutes.filter((x) => /virement concz du 17\/02\/2031 à trancher/.test(x.texte));
  assert.equal(d.length, 1, 'doute visible, jamais « payée deux fois » affirmé');
  assert.match(d[0].detail, /797,42 € virés .* 797,41 € de frais déjà comptés/);
  assert.equal(d[0].actions.length, 2);
  assert.ok(!avec.alertes.some((x) => /deux fois|réclamer/.test(x.texte)));
  assert.equal(avec.detail.reduce((s, x) => s + (x.k === 'loyers' ? x.montant : -x.montant), 0), avec.reste, 'somme des lignes = chiffre');
  // tranché à l'écran
  const k = `2031-02-17|79742|${'VIR EUROPEEN EMIS / POUR: Concz / MOTIF: janv31'.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)}`;
  const deux = cf(DIRECTS, RE, [{ empreinte: empreintePoint('A', `frais_deux_fois ${k}`, '2031') }]).biens[0];
  assert.equal(sans.reste - deux.reste, 79742 + 64780, '« payée deux fois » : virement compté');
  assert.ok(deux.detail.some((x) => /janvier payée deux fois/.test(x.libelle)));
  assert.ok(deux.doutes.some((x) => /797,42 € à réclamer à concz/.test(x.texte)));
  const nonDu = cf(DIRECTS, RE, [{ empreinte: empreintePoint('A', `frais_non_du ${k}`, '2031') }]).biens[0];
  assert.equal(sans.reste - nonDu.reste, 64780, '« versement non dû » : virement hors trésorerie');
  assert.ok(!nonDu.doutes.some((x) => /à trancher/.test(x.texte)), 'plus redit');
});

test('BLOQUANT D410 : débit sans pièce, non justifié, d’un autre gestionnaire, ou gestionnaire non suivi → rien compté', () => {
  const base = cf([]).biens[0].reste;
  assert.equal(cf([debit('2031-02-17', 797.42, 'VIR POUR: Concz', { statut: 'à justifier' })]).biens[0].reste, base);
  assert.equal(cf([debit('2031-02-17', 797.42, 'VIR POUR: Concz', { statut: 'justifié' })]).biens[0].reste, base);
  assert.equal(cf([debit('2031-02-17', 797.42, 'VIR POUR: XConczY', { statut: 'justifié', justif: '112-A/f.pdf' })]).biens[0].reste, base, 'mot entier seulement');
  assert.equal(cf(DIRECTS, null).biens[0].reste, base, 'gestionnaire absent de la config : rien');
});

test('D410 : débit déjà relié à une ligne du registre jamais compté deux fois ; bien lu sur le chemin seulement, sinon rien (alerte)', () => {
  const D = [debit('2031-02-17', 10, 'POUR: Concz', { statut: 'justifié', justif: '112-A/2031-01 - f.pdf' })];
  assert.equal(F.paiementsDirects({ debits: D, pris: new Set([0]), re: RE, noms: ['A', 'B'] }).paiements.length, 0);
  assert.equal(F.paiementsDirects({ debits: D, pris: new Set(), re: RE, noms: ['A', 'B'] }).paiements[0].bien, 'A');
  const sansChemin = [debit('2031-02-17', 10, 'POUR: Concz', { statut: 'justifié', justif: 'Divers/2031-01 - f.pdf' })];
  const sc = F.paiementsDirects({ debits: sansChemin, pris: new Set(), re: RE, noms: ['A', 'B'], lignesReleves: RELEVES.lignes });
  assert.equal(sc.paiements.length, 0, 'jamais déduit des rapports');
  assert.equal(sc.sansBien.length, 1);
  const r = cf([debit('2031-02-17', 10, 'POUR: Concz', { statut: 'justifié', justif: 'Divers/2031-03 - f.pdf' })]);
  assert.ok(r.alertes.some((x) => /Virement à concz sans bien/.test(x.texte)));
  const mi = F.paiementsDirects({ debits: [debit('2031-02-17', 10, 'POUR: Concz', { statut: 'justifié', justif: '112-A/Facture.pdf' })], pris: new Set(), re: RE, noms: ['A'] }).paiements[0];
  assert.ok(mi.moisInconnu, 'mois illisible : doute');
  assert.equal(F.moisDuFichier('x/2031-02-03 - Facture janvier.pdf'), null, 'date d’émission ≠ mois cité');
  assert.equal(F.moisDuFichier('x/2031-01 - Facture (janvier).pdf'), '2031-01');
  assert.equal(F.paiementsDirects({ debits: [debit('2031-02-17', 10, 'POUR: Concz', { statut: 'justifié', justif: '112-A/2031-01 - a.pdf + Divers/b.pdf' })], pris: new Set(), re: RE, noms: ['A'] }).paiements[0].bien, 'A', 'plusieurs pièces : la première');
  assert.equal(F.moisDuFichier('x/2030-12-30 - Facture.pdf'), null, 'date d’émission seule : mois facturé illisible (relecture 2)');
  assert.equal(F.moisDuFichier('x/2030-12-30 - Facture décembre.pdf'), '2030-12');
  assert.equal(F.moisDuFichier('x/2031-01 - Décompte.pdf'), '2031-01', '« décompte » n’est pas décembre');
  assert.equal(F.moisDuFichier('x/Facture 2031-01.pdf'), null);
});

test('BLOQUANT D411 : frais du gestionnaire mois par mois — rapport ≠ résultat ou ≠ trésorerie = alerte avec les trois montants', () => {
  const r = cf(DIRECTS);
  const ctl = r.controleFrais;
  assert.deepEqual(ctl.map((x) => [x.mois, x.rapport, x.resultat, x.tresorerie, x.ok]), [['2031-01', 79741, 79742, 79741, false], ['2031-02', 20823, 21303, 20823, false]]);
  const a = r.biens[0].alertes.find((x) => /frais concz ≠ rapports \(2 mois\)/.test(x.texte));
  assert.ok(a, 'alerte visible');
  assert.match(a.detail, /février : rapport 208,23 € ; résultat 213,03 € ; trésorerie 208,23 €/);
  assert.ok(!/virement/.test(a.detail), 'le virement en double n’entre pas dans les frais du mois (il est dit à part)');
});

test('D411 : frais égaux partout = aucune alerte ; rapport lu sans ligne au registre = alerte (« résultat 0 ») ; registre sans rapport = « non lu »', () => {
  const ok = F.controleFrais({ an: 2031, M: 3, bien: 'A', re: RE, lignesReleves: RELEVES.lignes, resultat: new Map([['concz|2031-01', 79741], ['concz|2031-02', 20823]]), tresorerie: new Map([['concz|2031-01', 79741], ['concz|2031-02', 20823]]) });
  assert.ok(ok.every((x) => x.ok));
  const vide = F.controleFrais({ an: 2031, M: 3, bien: 'A', re: RE, lignesReleves: RELEVES.lignes, resultat: new Map(), tresorerie: new Map() });
  assert.deepEqual(vide.map((x) => [x.mois, x.resultat, x.ok]), [['2031-01', 0, false], ['2031-02', 0, false]]);
  const nonLu = F.controleFrais({ an: 2031, M: 3, bien: 'A', re: RE, lignesReleves: [], resultat: new Map([['concz|2031-03', 5000]]), tresorerie: new Map() });
  assert.deepEqual(nonLu.map((x) => [x.mois, x.rapport, x.ok]), [['2031-03', null, false]]);
});
