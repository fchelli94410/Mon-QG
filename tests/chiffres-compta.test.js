// D218 (coordinateur 15/12/2026, pour Franck) : outil Mon QG « chiffres_compta » (lecture seule) et clic sur un montant à l'écran :
// trésorerie et résultat comptable par appartement, chaque montant avec ses lignes sources ; « écriture sans argent » marquée
// (au résultat, jamais à la trésorerie) ; somme des lignes = chiffre. Écrit avant le code (D65). Données fictives (année 2031).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const BCX = [[/^X$/, /./]]; // D247 : compte « X » des essais attitré à tous les biens (loyers encaissés dessus)
const require = createRequire(import.meta.url);
const { cashflowLMNP, SANS_ARGENT } = await import('../api/_compta_cashflow.js');
const CC = await import('../api/_compta_chiffres.js');
const L = await import('../api/_lmnp.js');
const { LMNP } = await import('../api/_config.js');
require('../public/compta-ui.js');
require('../public/compta-fiches.js');
const ui = globalThis.ComptaUI, V = globalThis.ComptaVues;

const NOM = LMNP.biens.filter((b) => b.type === 'bien')[0].nomCourt; // un bien des réglages (le moteur refuse un nom inconnu)
const REC = [{ Bien: NOM, Date: '2031-01-10', Montant: 1000, 'Compté': 'Oui', Source: 'Airbnb', Objet: 'séjour' }, { Bien: NOM, Date: '2031-02-10', Montant: 500, 'Compté': 'Non', Source: 'Caution', Objet: 'caution' }];
const CH = [
  { Bien: NOM, Date: '2031-01-01', 'Montant TTC': -1032, 'Déductible': '', Traitement: 'Charge', 'Catégorie': 'Honoraires', Fournisseur: 'Cabinet', Objet: 'Extourne FNP honoraires bilan 2030' },
  { Bien: NOM, Date: '2031-03-10', 'Montant TTC': 206.4, 'Déductible': '', Traitement: 'Charge', 'Catégorie': 'Honoraires', Fournisseur: 'Cabinet', Objet: 'Bilan 2030' },
  { Bien: NOM, Date: '2031-03-12', 'Montant TTC': 80, 'Déductible': '', Traitement: 'Charge', 'Catégorie': 'Intérêts', Fournisseur: 'Banque', Objet: 'intérêts d’emprunt' },
  { Bien: NOM, Date: '2031-04-01', 'Montant TTC': 1200, 'Déductible': '', Traitement: 'À amortir', 'Catégorie': 'Mobilier', Fournisseur: 'Magasin', Objet: 'canapé' },
  { Bien: NOM, Date: '2031-04-02', 'Montant TTC': 50, 'Déductible': '', Traitement: 'Perso', 'Catégorie': 'Divers', Fournisseur: 'X', Objet: 'perso' }
];
const AMORT = [{ Bien: NOM, Composant: 'Construction', 'Montant 2031': 3000 }];

test('BLOQUANT résultat : les lignes de chaque appartement redonnent son résultat comptable au centime (moteur du registre)', () => {
  const ch = L.calculerChiffres({ charges: CH, recettes: REC, amortissements: AMORT, reports: [], an: 2031 });
  const b = ch.biens.find((x) => x.nom === NOM);
  const lignes = CC.lignesResultatBien(b, ch.acquisitions, 2031, SANS_ARGENT);
  const sg = { loyers: 1, charges: -1, amort: -1 };
  assert.equal(lignes.reduce((a, x) => a + sg[x.k] * x.montant, 0), b.apresAmort);
  assert.equal(lignes.filter((x) => x.k === 'loyers').length, 1, 'loyer « Compté = Non » jamais compté');
  assert.ok(!lignes.some((x) => /perso/.test(x.libelle)), 'ligne Perso jamais comptée');
  const ext = lignes.find((x) => /Extourne/.test(x.libelle));
  assert.equal(ext.sansArgent, true);
  assert.ok(lignes.filter((x) => x.k === 'amort').every((x) => x.sansArgent), 'un amortissement n’est jamais de l’argent');
  assert.ok(!lignes.find((x) => /Bilan 2030/.test(x.libelle)).sansArgent, 'une facture payée est de l’argent');
});

test('trésorerie : l’extourne est gardée à part (non comptée, montrée), les lignes comptées redonnent la trésorerie', () => {
  const C = (date, v, objet) => ({ date, deductible: v, montant: v, ligne: 242, traitement: 'Charge', categorie: 'Honoraires', objet, fournisseur: 'Cabinet' });
  const r = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-05-02', biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-01-10', montant: 100000, compte: true }], lignesCharges: [C('2031-01-01', -103200, 'Extourne FNP honoraires bilan 2030'), C('2031-04-10', 20640, 'Bilan 2030')] }], config: [{ nomCourt: 'A', prets: [] }], pointage: { lignes: [{ date: '2031-04-20', montant: 206.4, libelle: 'PRLV CABINET', compte: 'X', statut: 'justifié', justif: 'facture-bilan.pdf' }], entrees: [{ date: '2031-01-10', montant: 1000, sens: 'credit', libelle: 'VIR LOYER', compte: 'X' }] } });
  const b = r.biens[0];
  assert.equal(b.horsTresorerie.length, 1);
  assert.equal(b.horsTresorerie[0].montant, -103200);
  assert.equal(b.horsTresorerie[0].sansArgent, true);
  const out = CC.chiffresLMNP({ cashflow: r, biens: [{ nom: 'A', recettes: 100000, charges: -82560, amort: 0, resultatComptable: 182560 }] }, { bien: 'A' });
  const t = out.biens[0].tresorerie;
  assert.equal(t.reste, 793.6);
  assert.equal(t.controle.egal, true);
  assert.equal(t.non_comptees_sans_argent_ou_sans_debit[0].ecriture_sans_argent, true);
  assert.equal(t.non_comptees_sans_argent_ou_sans_debit[0].montant, 1032, 'extourne : effet + si on la comptait, dit sans être comptée');
  assert.equal(out.biens[0].resultat_comptable.lignes, null, 'copie sans lignes du résultat : dit, jamais inventé');
  const tous = CC.chiffresLMNP({ cashflow: r, biens: [] }, {});
  assert.equal(tous.biens[0].tresorerie.lignes, undefined, 'sans appartement précis : totaux et familles seulement');
  assert.equal(tous.biens[0].tresorerie.non_comptees_sans_argent_ou_sans_debit, 1);
  const vieux = CC.chiffresLMNP({ cashflow: { ...r, biens: r.biens.map((b) => ({ ...b, horsTresorerie: undefined })) }, biens: [] }, { bien: 'A' });
  assert.equal(vieux.biens[0].tresorerie.non_comptees_sans_argent_ou_sans_debit, null, 'copie d’avant : non lu, jamais « aucune »');
});

test('outil : copie gardée lue d’abord (rapide), appartement cherché par un mot, inconnu = liste des appartements', async () => {
  const r = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-05-02', biens: [{ nom: 'Appart Un', lignesRecettes: [{ date: '2031-01-10', montant: 5000, compte: true }], lignesCharges: [] }, { nom: 'Deux', lignesRecettes: [], lignesCharges: [] }], config: [{ nomCourt: 'Appart Un', prets: [] }, { nomCourt: 'Deux', prets: [] }], pointage: { lignes: [] } });
  const photo = { an: 2031, cashflow: r, biens: [{ nom: 'Appart Un', recettes: 5000, charges: 0, amort: 0, resultatComptable: 5000, lignes: [{ k: 'loyers', date: '2031-01-10', libelle: 'loyer', montant: 5000, source: 'registre' }] }] };
  const lus = [];
  const ce = { cleCopie: (...p) => p.join(':'), copieLue: async (k) => { lus.push(k); return k.endsWith(':2031') ? { ...photo, copie: '2031-05-02T08:00' } : { copieAbsente: true }; } };
  let direct = 0;
  const deps = { lirePrets: async () => null, ce, auj: '2031-05-02', config: { IDS_SOCIETES: ['soc'] }, photo: async () => { direct++; return photo; } };
  const o = await CC.lireChiffresCompta({ an: 2031, bien: 'un' }, deps);
  assert.equal(direct, 0, 'copie trouvée : pas de lecture en direct');
  assert.equal(o.biens.length, 1);
  assert.equal(o.biens[0].appartement, 'Appart Un');
  assert.equal(o.biens[0].resultat_comptable.controle.egal, true);
  assert.match(o.lu, /copie/);
  const x = await CC.lireChiffresCompta({ an: 2031, bien: 'zzz' }, deps);
  assert.match(x.erreur, /inconnu/);
  assert.deepEqual(x.appartements, ['Appart Un', 'Deux']);
  assert.match((await CC.lireChiffresCompta({ entite: 'autre' }, deps)).erreur, /entité inconnue/);
  const ce2 = { cleCopie: ce.cleCopie, copieLue: async () => ({ copieAbsente: true }) };
  await CC.lireChiffresCompta({ an: 2031 }, { lirePrets: async () => null, ...deps, ce: ce2 });
  assert.equal(direct, 1, 'sans copie : lecture en direct');
});

test('société : lignes de trésorerie et écritures du résultat (sans argent marqué), contrôles', () => {
  const p = { tresorerie: { an: 2031, dernierMoisClos: 2, total: { entrees: 1000, sorties: 300, reste: 700, complet: true, familles: [] }, lignes: [{ date: '2031-01-02', m: 1, libelle: 'client', montant: 1000 }, { date: '2031-02-02', m: 2, libelle: 'frais', montant: -300 }, { date: '2031-03-02', m: 3, libelle: 'hors période', montant: -5 }] },
    resultat: { resultat: 500, produits: 1000, charges: 500, lignes: [{ date: '2031-01-02', libelle: 'vente', compte: '706000', journal: 'BQ', montant: -1000 }, { date: '2031-01-01', libelle: 'Extourne 2030', compte: '622600', journal: 'EXT', montant: 500, sansArgent: true }] } };
  const o = CC.chiffresSociete(p);
  assert.equal(o.tresorerie.lignes.length, 2);
  assert.equal(o.tresorerie.controle.egal, true);
  assert.equal(o.resultat_comptable.controle.egal, true);
  assert.equal(o.resultat_comptable.lignes.find((x) => /Extourne/.test(x.libelle)).ecriture_sans_argent, true);
});

test('écran : le résultat d’un appartement montre ses lignes (sans argent marqué) ; la trésorerie montre les écritures non comptées', () => {
  const r = cashflowLMNP({ biensCompte: BCX, an: 2031, aujourdhui: '2031-05-02', biens: [{ nom: 'A', lignesRecettes: [{ date: '2031-01-10', montant: 100000, compte: true, source: 'Airbnb' }], lignesCharges: [{ date: '2031-01-01', deductible: -103200, montant: -103200, ligne: 242, traitement: 'Charge', categorie: 'Honoraires', objet: 'Extourne FNP', fournisseur: 'Cabinet' }] }], config: [{ nomCourt: 'A', prets: [] }], pointage: { lignes: [] } });
  const p = { cashflow: r, biens: [{ nom: 'A', recettes: 100000, charges: -103200, amort: 0, resultatComptable: 203200, lignes: [{ k: 'loyers', date: '2031-01-10', libelle: 'Airbnb séjour', montant: 100000, source: 'registre' }, { k: 'charges', date: '2031-01-01', libelle: 'Extourne FNP', montant: -103200, source: 'registre', sansArgent: true }] }] };
  const h = V.fiche(ui, p, { chiffre: 'comptable.bien', bien: 'A' });
  assert.match(h, /2 lignes/);
  assert.match(h, /écriture sans argent/);
  assert.match(h, /la somme des lignes = le chiffre affiché/);
  const t = V.fiche(ui, p, { chiffre: 'bien.reste', bien: 'A' });
  assert.match(t, /Non comptées : écritures sans argent/);
  assert.match(t, /Extourne FNP/);
});

test('outil déclaré en lecture seule dans Mon QG', async () => {
  const { OUTILS } = await import('../api/_outils_notes.js');
  const o = OUTILS.find((x) => x.name === 'chiffres_compta');
  assert.ok(o);
  assert.equal(o.annotations.readOnlyHint, true);
});
