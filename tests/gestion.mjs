// Tests des outils de gestion FCI, Chelsy Invest et Compta perso (sans réseau) : node tests/gestion.mjs
// Noms de fichiers = forme des noms vus dans OneDrive (mémoire Mon QG, 20/11/2026).
import assert from 'node:assert/strict';
import { SOCIETES, casesGestion, etatDepuisFichiers, decisionGestionValide, cheminsGroupe } from '../api/_gestion.js';
import { configLue } from './aide-reglages-prives.js';

const doc = (s, gr, id) => SOCIETES[s].groupes.find((g) => g.id === gr).docs.find((d) => d.id === id);
const f = (...noms) => noms.map((nom, i) => ({ id: 'f' + i + nom.length, nom, lien: 'x', dossier: '' }));
const etats = (cs) => cs.map((c) => c.etat);
const AUJ = '2026-11-20';
// Numéros des deux comptes : lus dans les motifs du réglage privé posé (lot 52a), vrais en recette, inventés sans la clé
const [NUM_EXCEDENT, NUM_COURANT] = [true, false].map((ex) => (configLue('chelsy.json').releves.comptes.find((c) => (c.compte === '512100') === ex).motif.match(/\d{8,}/) || [''])[0]);
assert.ok(NUM_EXCEDENT && NUM_COURANT && NUM_EXCEDENT !== NUM_COURANT);

// Chelsy Invest : relevés du compte courant janv.–sept. 2026 → oct. manquant (5/11 + 7 j), nov.–déc. à venir
const ccCI = f(...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => `2026-${String(m).padStart(2, '0')}-28 - Relevé 00${m} compte courant ${NUM_COURANT} - Chelsy Invest.pdf`));
assert.deepEqual(etats(casesGestion(doc('chelsy', 'banque', 'releve'), ccCI, 2026, AUJ)), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'manque', 'a_venir', 'a_venir']);
// … et le compte excédent n'est jamais pris pour le compte courant
assert.equal(casesGestion(doc('chelsy', 'banque', 'releve'), f(`2026-02-28 - Relevé 001 compte excédent ${NUM_EXCEDENT} - Chelsy Invest.pdf`), 2026, AUJ)[1].etat, 'manque');
assert.deepEqual(etats(casesGestion(doc('chelsy', 'banque', 'excedent'), f(`2026-02-28 - Relevé 001 compte excédent ${NUM_EXCEDENT} - Chelsy Invest.pdf`, `2026-05-31 - Relevé 002 compte excédent ${NUM_EXCEDENT} - Chelsy Invest.pdf`, `2026-08-31 - Relevé 003 compte excédent ${NUM_EXCEDENT} - Chelsy Invest.pdf`), 2026, AUJ)), ['ok', 'ok', 'ok', 'a_venir']);
// E-relevé des frais bancaires
// 26/11 : en 2026, un e-relevé par trimestre (janv., avril, juil., oct.) ; 2025 : chaque mois
const fraisCI = (fs, an) => casesGestion(doc('chelsy', 'banque', 'frais'), f(...fs), an, AUJ);
assert.deepEqual(etats(fraisCI(['2026-01 - E-relevé de factures (frais bancaires) - Chelsy Invest.pdf', '2026-04 - E-relevé de factures (frais bancaires) - Chelsy Invest.pdf', '2026-07 - E-relevé de factures (frais bancaires) - Chelsy Invest.pdf', '2026-10 - E-relevé de factures (frais bancaires) - Chelsy Invest.pdf'], 2026)), ['ok', 'ok', 'ok', 'ok']);
assert.equal(fraisCI([], 2025).length, 12);
// IFU : nommé avec l'année des revenus, reçu l'année suivante → revenus 2026 à venir jusqu'au 31/03/2027 ; 2025 reçu
const ifu = doc('chelsy', 'banque', 'ifu');
assert.equal(casesGestion(ifu, [], 2026, AUJ)[0].etat, 'a_venir');
assert.equal(casesGestion(ifu, [], 2026, AUJ)[0].limite, '2027-03-31');
assert.equal(casesGestion(ifu, f('2025 - IFU revenus mobiliers Crédit Agricole - Chelsy Invest.pdf'), 2025, AUJ)[0].etat, 'ok');
assert.equal(casesGestion(ifu, [], 2025, AUJ)[0].etat, 'manque');
// SCI détenues : compte courant de Chelsy chez Les 3M (exercice 2025, attendu en 2026) ; pas confondu avec le bilan des 3M
assert.equal(casesGestion(doc('chelsy', 'sci', 'cc3m'), f('2025 - Compte courant Chelsy Invest - Les3M.pdf'), 2025, AUJ)[0].etat, 'ok');
assert.equal(casesGestion(doc('chelsy', 'sci', 'les3m'), f('2025 - Compte courant Chelsy Invest - Les3M.pdf'), 2025, AUJ)[0].etat, 'manque');
assert.equal(casesGestion(doc('chelsy', 'sci', 'les3m'), f('2025 - Bilan - Les3M.pdf'), 2025, AUJ)[0].etat, 'ok');
// Comptes annuels Chelsy : PV d'AG 2025 et affectation du résultat reçus en 2026
assert.equal(casesGestion(doc('chelsy', 'comptes', 'appro'), f("2026-06-28 - Procès-verbal de l'Assemblée 2025 - Chelsy Invest.pdf"), 2025, AUJ)[0].etat, 'ok');
assert.equal(casesGestion(doc('chelsy', 'comptes', 'fideliance'), f('2026-03-09 - Facture Fideliance 00401221 (bilan 2025) - 966,00 EUR - Chelsy Invest.pdf'), 2025, AUJ)[0].etat, 'ok');

// FCI : bilan 2025 attendu en 2026 (exercice précédent) ; statuts d'origine trouvés « une fois »
assert.equal(casesGestion(doc('fci', 'comptes', 'bilan'), f('2025 - Bilan - FCI.pdf'), 2025, AUJ)[0].etat, 'ok');
assert.equal(casesGestion(doc('fci', 'comptes', 'bilan'), f('2021 - Bilan - FCI.pdf'), 2025, AUJ)[0].etat, 'manque');
assert.equal(casesGestion(doc('fci', 'juridique', 'statuts'), f("2011 - Statuts d'origine - FCI.pdf"), 2026, AUJ)[0].etat, 'ok');
assert.equal(casesGestion(doc('fci', 'comptes', 'appro'), f('2021-05-10 - Décisions associé unique approbation comptes 2020 - FCI.pdf'), 2020, AUJ)[0].etat, 'ok');
// FCI : factures du mois (dossier FRAIS 2026), tout fichier daté compte
assert.equal(casesGestion(doc('fci', 'frais', 'note'), f('2026-03-05 - 19-21 - FCI.pdf'), 2026, AUJ)[2].etat, 'ok');
assert.equal(cheminsGroupe(SOCIETES.fci.groupes.find((g) => g.id === 'frais'), 2026)[0], '02 - Activités Professionnelles/21.FCI/214 - Factures fournisseurs et frais/FRAIS 2026');

// Perso : avis 2026 sur revenus 2025 ; avance de janvier ; attestation France Travail des revenus 2026 pas encore due
assert.equal(casesGestion(doc('perso', 'declaration', 'avis'), f('2026 - Avis impot 2026 sur revenus 2025.pdf'), 2026, AUJ)[0].etat, 'ok');
assert.equal(casesGestion(doc('perso', 'declaration', 'avance'), f('2025 - Impot sur les revenus Avance de reductions et credits d impot - Perso.pdf'), 2025, AUJ)[0].etat, 'ok');
assert.equal(casesGestion(doc('perso', 'justificatifs', 'francetravail'), [], 2026, AUJ)[0].etat, 'a_venir');
assert.equal(casesGestion(doc('perso', 'justificatifs', 'per'), f('2025 - Ag2r - 144 Rue Du Marechal Leclerc - Avis d\'imposition - Perso.pdf'), 2025, AUJ)[0].etat, 'ok');

// État complet : décisions de Franck (« n'existe pas », « je ne l'ai pas »), dossier absent, fichier à classer
const soc = SOCIETES.chelsy;
const lus = new Map([[`02 - Activités Professionnelles/22.Chelsy Invest/222 - Banque`, { fichiers: [...ccCI, ...f('2026-07-15 - Information facturation électronique - Chelsy Invest.pdf')] }],
  ['01 - Immobilier/13.SCI & SAS/137.LeTrident (SCI)/Administratif', { fichiers: [], absent: true }]]);
const e = etatDepuisFichiers(soc, lus, 2026, AUJ, { 'doc|banque|releve|2026-10': 'introuvable', 'doc|sci|trident|2026': 'sansobjet' });
const banque = e.groupes.find((g) => g.id === 'banque');
assert.equal(banque.docs.find((d) => d.id === 'releve').cases[9].etat, 'introuvable');
assert.equal(e.groupes.find((g) => g.id === 'sci').docs.find((d) => d.id === 'trident').cases[0].etat, 'a_venir'); // 26/11 : exercice 2026 pas clos → à venir
assert.deepEqual(e.groupes.find((g) => g.id === 'sci').dossiersAbsents, ['01 - Immobilier/13.SCI & SAS/137.LeTrident (SCI)/Administratif']);
// 26/11 : un courrier d'information de la banque n'est pas un justificatif à classer
assert.deepEqual(banque.aClasser.map((x) => x.nom), []);
assert.equal(e.groupes.find((g) => g.id === 'sci').aClasser.length, 0);
assert.ok(e.total.manque > 0 && e.total.introuvable === 1);

// Réponses acceptées
assert.ok(decisionGestionValide('doc|banque|releve|2026-10', 'introuvable'));
assert.ok(decisionGestionValide('fic|01FRNT2NOXPHMT7OTWSVA3MHAEOH46G35K', 'banque|frais'));
assert.ok(decisionGestionValide('doc|banque|releve|2026-10', 'depose')); // 20/11 : « c'est dans A TRAITER » (mode « On en est où ? »)
assert.ok(!decisionGestionValide('../x', 'ignore'));
// Chaque document a un id unique dans son groupe et des mots-clés
for (const s of Object.values(SOCIETES)) for (const g of s.groupes) {
  assert.equal(new Set(g.docs.map((d) => d.id)).size, g.docs.length, `${s.id}/${g.id} : id en double`);
  for (const d of g.docs) assert.ok(d.mots instanceof RegExp && d.freq, `${s.id}/${g.id}/${d.id}`);
}
console.log('OK : outils de gestion FCI, Chelsy Invest, perso');
