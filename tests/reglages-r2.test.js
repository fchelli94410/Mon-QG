// D136 (14/12/2026, lot R2, REG6-REG7) : IBAN et cartes lus sur les relevés ; dernier passage des sites du robot du PC.
// Données FICTIVES seulement : IBAN d'exemple des normes bancaires (clé juste, aucun vrai compte), cartes inventées.
// Le dépôt est public : aucun IBAN ni numéro de carte réel ne doit jamais entrer ici.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ibanDuReleve, ibanDuCompte, codeEtablissement, cartesDuReleve, choisirReleve, cibles, lireComptes, passageSite, fusionnerLus } from '../api/_compta_reglages_lus.js';

const EX1 = 'FR1420041010050500013M02606'; // exemple de la norme (clé juste)
const EX2 = 'DE89370400440532013000'; // exemple de la norme allemande (clé juste)

test('R2-1 IBAN lu seulement après le mot « IBAN », clé juste, seul de son espèce', () => {
  assert.deepEqual(ibanDuReleve(`RELEVE DE COMPTE\nIBAN : FR14 2004 1010 0505 0001 3M02 606\nBIC XXXXFRPP\n05/11/2026 CB ACHAT\n`), { iban: EX1 });
  // un IBAN de bénéficiaire dans une opération (sans le mot IBAN devant) n'est pas pris
  assert.equal(ibanDuReleve(`Virement vers ${EX2}\n`).iban, null);
  // deux IBAN différents après « IBAN » : aucun choisi, raison dite
  const deux = ibanDuReleve(`IBAN ${EX1}\nIBAN ${EX2}\n`);
  assert.equal(deux.iban, null);
  assert.match(deux.raison, /plusieurs IBAN/);
  // le même IBAN écrit deux fois : gardé
  assert.equal(ibanDuReleve(`IBAN ${EX1}\n05/11/2026 CB ACHAT\npage 2 IBAN : ${EX1}`).iban, EX1);
  // clé fausse : refusé
  const faux = ibanDuReleve('IBAN FR1520041010050500013M02606');
  assert.equal(faux.iban, null);
  assert.match(faux.raison, /clé/);
  assert.equal(ibanDuReleve('').iban, null);
  // relecture D136 : l'IBAN du compte sans le mot « IBAN » devant, et un seul « IBAN: <tiers> » dans une opération : refusé
  const tiers = ibanDuReleve(`Compte ${EX1}\n12.03 VIR SEPA RECU IBAN: ${EX2}\n`);
  assert.equal(tiers.iban, null);
  assert.match(tiers.raison, /plusieurs IBAN dans le relevé/);
  // l'IBAN du compte après « IBAN » et un autre IBAN ailleurs dans le texte : refusé aussi
  assert.equal(ibanDuReleve(`IBAN ${EX1}\nVirement vers ${EX2}`).iban, null);
});

test('R2-2 cartes : seulement écrites masquées, 4 chiffres', () => {
  assert.deepEqual(cartesDuReleve('12.03 CARTE X4821 SUPERMARCHE\n13.03 CARTE X4821 BOULANGERIE'), ['4821']);
  assert.deepEqual(cartesDuReleve('CB ****9012 ACHAT\nPaiement Visa •••• 3344'), ['9012', '3344']);
  assert.deepEqual(cartesDuReleve('CARTE XXXX XXXX XXXX 7788 paiement'), ['7788']);
  // relecture D136 : sans mot de carte devant, un compte masqué n'est pas une carte
  assert.deepEqual(cartesDuReleve('VIR vers FR76 XXXX XXXX 1234'), []);
  assert.deepEqual(cartesDuReleve('Paiement •••• 3344'), []);
  // un nombre de 4 chiffres seul, un numéro long ou une référence ne sont jamais des cartes
  assert.deepEqual(cartesDuReleve('Prlv 4821 ECHEANCE PRET 1234567890123456 REF 9999'), []);
});

test('R2-3 choix du relevé : le plus récent par son nom, épargne/titres écartés, filtre du sous-compte', () => {
  const f = [
    { name: '2026-10-31 - Releve A.pdf', file: {} }, { name: '2026-11-30 - Releve A.pdf', file: {} },
    { name: '2026-12-01 - Releve PEA.pdf', file: {} }, { name: '2026-12-05 - notes.txt', file: {} }, { name: 'dossier', folder: {} },
  ];
  assert.equal(choisirReleve(f).name, '2026-11-30 - Releve A.pdf');
  const s = [{ name: '2026-11-30 - Releve bunq Ville1 (x).pdf', file: {} }, { name: '2026-11-29 - Releve bunq principal (x).pdf', file: {} }];
  assert.equal(choisirReleve(s, 'bunq principal').name, '2026-11-29 - Releve bunq principal (x).pdf');
  assert.equal(choisirReleve(s, 'bunq Ville2'), null);
  assert.equal(choisirReleve([]), null);
  // relecture D136 : un sous-compte dont le motif contient « titres » est choisi ; sans motif, titres/épargne restent écartés
  const t = [{ name: '2026-11-30 - Releve CA Especes titres.pdf', file: {} }];
  assert.equal(choisirReleve(t, 'Releve CA Especes titres').name, '2026-11-30 - Releve CA Especes titres.pdf');
  assert.equal(choisirReleve(t), null);
});

test('R2-4 cibles : un relevé par compte, ou un par sous-compte', () => {
  const comptes = [
    { id: 'a', dossier: 'Banques/A', sousComptes: [] },
    { id: 'b', dossier: 'Banques/B', sousComptes: [{ nom: 'B un' }, { nom: 'B deux' }] },
    { id: 'c', dossier: null, sousComptes: [] },
  ];
  const t = cibles(comptes, { societes: [] });
  assert.deepEqual(t.map((x) => [x.compte, x.sous, x.filtre]), [['a', null, null], ['b', 'B un', 'B un'], ['b', 'B deux', 'B deux']]);
  // société : le motif du relevé de chaque compte sert de filtre
  const soc = cibles([{ id: 's', dossier: 'Soc/Banque', societe: 'x', sousComptes: [{ nom: 'courant' }] }], { societes: [{ id: 'x', releves: { comptes: [{ nom: 'courant', motif: 'Releve courant' }] } }] });
  assert.equal(soc[0].filtre, 'Releve courant');
});

test('R2-5 lecture : IBAN et cartes avec leur relevé ; rien lu = « à renseigner » + relevé à fournir', async () => {
  const lister = async (d) => (d === 'Banques/A/2026' ? [{ name: '2026-11-30 - Releve A.pdf', file: {}, id: '1' }] : d === 'Banques/B/2026' ? [] : null);
  const texte = async (f) => (f.id === '1' ? `IBAN ${EX1}\n01.11 CARTE X4821 COURSES` : '');
  const r = await lireComptes([{ id: 'a', banque: 'A', dossier: 'Banques/A', sousComptes: [] }, { id: 'b', banque: 'A', dossier: 'Banques/B', sousComptes: [] }], { an: 2026, lister, texte, societes: [], codesBanques: { A: ['FR:20041'] } });
  assert.equal(r.a.iban, EX1);
  assert.equal(r.a.releve, '2026-11-30 - Releve A.pdf');
  assert.deepEqual(r.a.cartes, ['4821']);
  assert.equal(r.b.iban, null);
  assert.match(r.b.raison, /aucun relevé PDF/);
});

test('R2-5b pannes : OneDrive en panne, PDF scanné, délai dépassé, janvier sans relevé de l’année', async () => {
  const c = [{ id: 'a', dossier: 'Banques/A', sousComptes: [] }];
  const panne = await lireComptes(c, { an: 2027, lister: async () => { throw new Error('OneDrive a répondu 503'); }, texte: async () => '', societes: [] });
  assert.match(panne.a.raison, /OneDrive indisponible ou à reconnecter/);
  assert.doesNotMatch(panne.a.raison, /déposer/);
  const un = [{ name: '2026-12-31 - Releve A.pdf', file: {} }];
  const scan = await lireComptes(c, { an: 2027, lister: async (d) => (d === 'Banques/A/2026' ? un : []), texte: async () => { throw new Error('PDF scanné sans texte : lis-le avec lire_piece_jointe (complet = true)'); }, societes: [] });
  assert.equal(scan.a.raison, 'relevé scanné, sans texte');
  assert.equal(scan.a.releve, '2026-12-31 - Releve A.pdf'); // janvier 2027 : relevé de décembre 2026 trouvé dans le dossier de l'année d'avant
  const lent = await lireComptes(c, { an: 2027, ms: 50, lister: () => new Promise(() => {}), texte: async () => '', societes: [] });
  assert.match(lent.a.raison, /lecture trop longue/);
});

test('R2-6 fusion avec le registre : registre ≠ relevé = « à vérifier » ; sous-comptes chacun le leur', () => {
  const reg = [{ id: 'a', iban: EX2, cartes: [], sousComptes: [] }, { id: 'b', iban: null, cartes: [{ usage: 'carte', fin: null }], sousComptes: [{ nom: 'B un' }] }];
  const lus = { a: { iban: EX1, releve: 'r.pdf', cartes: [] }, 'b|B un': { iban: EX1, releve: 'b.pdf', cartes: ['4821'] } };
  const f = fusionnerLus(reg, lus);
  assert.equal(f[0].iban, EX2); // le registre garde sa valeur
  assert.match(f[0].ibanAVerifier, /différent/);
  assert.equal(f[1].iban, null); // compte à sous-comptes : l'IBAN est par sous-compte, jamais choisi pour le compte
  assert.equal(f[1].sousComptes[0].iban, EX1);
  assert.equal(f[1].sousComptes[0].releve, 'b.pdf');
  assert.deepEqual(f[1].cartesLues, [{ fin: '4821', releve: 'b.pdf' }]);
});

test('R2-7 dernier passage d’un site : date notée par le robot seulement, site trouvé comme le fait le robot', () => {
  const liste = [{ id: 's1', connexion: 'https://www.exemple-a.fr/login', verifie_le: '2026-11-02T10:00:00Z' }, { id: 's2', connexion: 'https://exemple-b.fr/x' }, { id: 's3', connexion: 'https://exemple-b.fr/y' }];
  const releves = { s1: [{ le: '2026-12-01T08:00:00Z' }, { le: '2026-12-10T08:00:00Z' }], s3: [{ le: '2026-12-09T08:00:00Z' }] };
  assert.equal(passageSite({ connexion: 'https://exemple-a.fr/autre' }, liste, releves), '2026-12-10T08:00:00Z');
  // relecture D136 : la vérification de la fiche n'est pas un passage du robot
  assert.equal(passageSite({ connexion: 'https://exemple-a.fr/autre' }, liste, {}), null);
  assert.equal(passageSite({ connexion: 'https://exemple-b.fr/z' }, liste, releves), null); // 2 sites sur le domaine, pas d'id
  assert.equal(passageSite({ connexion: 'https://exemple-b.fr/z', qg: 's3' }, liste, releves), '2026-12-09T08:00:00Z'); // id donné comme le robot
  assert.equal(passageSite({ connexion: 'https://inconnu.fr' }, liste, releves), null);
  // 3 sites du robot sur un même domaine sans « qg », une seule fiche ouverte dans Mon QG : aucune date (pas la même pour les 3)
  const pc = [{ id: 'p1', connexion: 'https://exemple-a.fr/1' }, { id: 'p2', connexion: 'https://exemple-a.fr/2' }];
  assert.equal(passageSite(pc[0], liste, releves, pc), null);
});

test('R2-8 écran : IBAN masqué dans la liste, entier dans la fiche, source dite', async () => {
  const require = createRequire(import.meta.url);
  require('../public/compta-ui.js'); require('../public/compta-reglages.js');
  const { page } = /** @type {any} */ (globalThis).ComptaReglages;
  const c = { id: 'a', nom: 'Banque A', entites: [], biens: [], prets: [], sousComptes: [], cartes: [], cartesLues: [{ fin: '4821', releve: 'r.pdf' }], iban: null, ibanLu: { iban: EX1, releve: '2026-11-30 - Releve A.pdf' }, sources: [] };
  const liste = page({ rubrique: 'comptes', comptes: [c], entites: [], charge: false });
  assert.ok(!liste.includes(EX1));
  assert.ok(liste.includes('•••• 2606'));
  const fiche = page({ rubrique: 'comptes', comptes: [c], entites: [], charge: false, fiche: 'a' });
  assert.ok(fiche.includes(EX1));
  assert.ok(fiche.includes('2026-11-30 - Releve A.pdf'));
  assert.ok(fiche.includes('•••• 4821'));
  const vide = page({ rubrique: 'comptes', comptes: [{ ...c, ibanLu: null, ibanRaison: 'aucun relevé PDF dans Banques/A', cartesLues: [] }], entites: [], charge: false, fiche: 'a' });
  assert.match(vide, /à renseigner/);
  assert.match(vide, /aucun relevé PDF/);
});

// D160 (14/12/2026, lot R3) : formes vues sur les vrais relevés (recopiées avec des IBAN d'exemple des normes, jamais les vrais).
test('R3-1 bloc d\'identité du compte (IBAN + BIC) : gardé malgré les IBAN de contreparties, IBAN coupé sur 2 lignes recollé', () => {
  const NL = 'NL91ABNA0417164300'; // exemple de la norme néerlandaise
  // forme bunq : « Informations de compte / IBAN: … (coupé) / BIC: … », puis des contreparties avec leur IBAN
  const bunq = `Informations de compte\nIBAN: FR14 2004 1010 0505 0001 3M02\n606\nBIC: XXXXFRP2\nCompte privé\n2026-11-05 SFR\n${EX2}\nPrlvt - 24,46 €\n2026-11-06 X\n${NL}\n- 0,54 €\nRiepilogo transazioni di FR14 2004 1010 0505 0001 3M02 606`;
  assert.deepEqual(ibanDuReleve(bunq), { iban: EX1 });
  // forme Trade Republic : « IBAN <collé> / BIC … » en tête, une contrepartie entre parenthèses plus bas
  assert.deepEqual(ibanDuReleve(`BANK\nIBAN ${EX1}\nBIC XXXXFRPPXXX\nNOM\n05 nov. 2026 Virement Incoming transfer from X (${EX2}) 2500,00 €`), { iban: EX1 });
  // forme BRED : « Votre Code BIC  Votre Code IBAN » puis « <BIC> <IBAN> » à la ligne
  assert.deepEqual(ibanDuReleve('Votre Code BIC Votre Code IBAN\nXXXXFRPPXXX FR14 2004 1010 0505 0001 3M02 606\n(1) tarif local\n05/11 CB ACHAT'), { iban: EX1 });
  // un autre IBAN écrit AVANT le bloc : refusé (le bloc pourrait être celui d'un tiers)
  assert.equal(ibanDuReleve(`Compte ${EX2}\nVIR RECU IBAN: FR14 2004 1010 0505 0001 3M02 606\nBIC: XXXXFRPP\n`).iban, null);
  // deux blocs IBAN + BIC différents : aucun choisi, raison dite
  const deux = ibanDuReleve(`IBAN: ${EX1}\nBIC: XXXXFRPP\nIBAN: ${EX2}\nBIC: YYYYDEFF\n`);
  assert.equal(deux.iban, null);
  assert.match(deux.raison, /plusieurs IBAN/);
  // coupé sur 2 lignes mais clé fausse après recollage : refusé
  assert.equal(ibanDuReleve('IBAN: FR15 2004 1010 0505 0001 3M02\n606\nBIC: XXXXFRP2\n').iban, null);
  // un RIB seul (sans IBAN écrit) n'est jamais converti en IBAN : rien deviné
  assert.equal(ibanDuReleve('COMPTE DE PARTICULIER\nn° 20041 01005 0500013M026 06\n').iban, null);
});

// Relecture D160 (GRAVE) : en-tête sans IBAN (RIB seul) ; un virement reçu écrit l'IBAN et le BIC du TIERS dans les opérations.
test('R3-2 bloc IBAN + BIC dans les opérations (tiers) : jamais pris pour le compte', () => {
  const DE = 'DE89 3704 0044 0532 0130 00'; // exemple de la norme allemande
  const tete = 'COMPTE DE PARTICULIER\nn° 20041 01005 0500013M026 06\nDate Libellé Débit Crédit\n';
  const a = ibanDuReleve(`${tete}05/11/2026 VIR RECU DE X\nIBAN: ${DE}\nBIC: YYYYDEFF\n250,00\n`);
  assert.equal(a.iban, null);
  assert.match(a.raison, /opérations/);
  const b = ibanDuReleve(`${tete}05.11.2026 VIR RECU DE X\nBIC IBAN\nYYYYDEFFXXX ${DE}\n250,00\n`);
  assert.equal(b.iban, null);
  // le même bloc écrit en tête, avant les opérations, reste lu
  assert.equal(ibanDuReleve(`IBAN: ${DE}\nBIC: YYYYDEFF\n${tete}05/11/2026 CB X\n`).iban, DE.replace(/\s/g, ''));
});

// Relecture D160 (FAIBLE) : recollage seulement d'un 1er morceau trop court et d'une 2e ligne de 1 à 4 caractères majuscules ou chiffres.
test('R3-3 recollage limité : ligne entière ou minuscules entre IBAN et BIC jamais recollées', () => {
  assert.equal(ibanDuReleve('Informations de compte\nIBAN: FR14 2004 1010 0505 0001 3M02\n606\nBIC: XXXXFRP2\n').iban, 'FR1420041010050500013M02606');
  assert.equal(ibanDuReleve('IBAN: FR14 2004 1010 0505 0001 3M02\nab6\nBIC: XXXXFRP2\n').iban, null);
  assert.equal(ibanDuReleve('IBAN: FR14 2004 1010 0505 0001 3M02\nCOMPTE 606\nBIC: XXXXFRP2\n').iban, null);
});

test('R3-4 début des opérations non repéré ou daté autrement : un IBAN de tiers n\'est jamais pris (contre-relecture D160)', () => {
  const D = 'DE89 3704 0044 0532 0130 00'; // IBAN d'exemple de la norme (aucune donnée réelle)
  const cas = [
    'Votre RIB 20041 01005 0500013M026 06\n1 déc. Virement reçu\nIBAN: ' + D + '\nBIC: COBADEFFXXX\n',
    'RIB 20041\n01 DEC VIR\nIBAN ' + D + '\n',
    'RIB\n05-11-2026 VIR TIERS IBAN: ' + D + '\nBIC: COBADEFFXXX\n',
    'RIB\n05/11/2026\nVIR TIERS\nIBAN: ' + D + '\nBIC: COBADEFFXXX\n',
    'RIB seul\nVIR TIERS IBAN: ' + D + '\n',
  ];
  for (const c of cas) { const r = ibanDuReleve(c); assert.equal(r.iban, null, c); assert.ok(r.raison, c); }
  assert.equal(ibanDuReleve('RIB seul\nVIR TIERS IBAN: ' + D + '\n').raison, 'début des opérations non repéré');
  // repère d'en-tête du compte lu : gardé même sans ligne datée
  assert.equal(ibanDuReleve('Titulaire M. X\nIBAN: ' + D + '\nBIC: COBADEFFXXX\n').iban, D.replace(/\s/g, ''));
});

test('R3-5 date d\'en-tête suivie de « au » ou de « Solde » : pas une opération (vrai IBAN gardé)', () => {
  const D = 'DE89 3704 0044 0532 0130 00';
  assert.equal(ibanDuReleve('Relevé\n01/11/2026 au 30/11/2026\nIBAN: ' + D + '\nBIC: COBADEFFXXX\n05/11/2026 CB ACHAT\n').iban, D.replace(/\s/g, ''));
  assert.equal(ibanDuReleve('30/11/2026 Solde créditeur\nIBAN: ' + D + '\nBIC: COBADEFFXXX\n05/11/2026 VIR\n').iban, D.replace(/\s/g, ''));
});

test('R4-1 (D161) code établissement : l\'IBAN n\'est gardé que s\'il vient de la banque du compte', async () => {
  assert.equal(codeEtablissement(EX1), 'FR:20041');
  assert.equal(codeEtablissement(EX2), 'DE:37040044');
  assert.equal(codeEtablissement('NL91ABNA0417164300'), 'NL:ABNA');
  assert.equal(codeEtablissement('ZZ00123'), null);
  const t = `RELEVE DE COMPTE\nIBAN : ${EX1}\nBIC XXXXFRPP\n05/11/2026 CB ACHAT\n`;
  assert.equal(ibanDuCompte(t, ['FR:20041']).iban, EX1); // code de la banque du compte : lu
  const autre = ibanDuCompte(t, ['FR:30003']);
  assert.equal(autre.iban, null);
  assert.match(autre.raison, /autre banque/);
  assert.match(ibanDuCompte(t, []).raison, /code de la banque absent/);
  assert.match(ibanDuCompte(t, undefined).raison, /code de la banque absent/);
  // lecture : banque sans codes dans les réglages = jamais gardé
  const lister = async (d) => (d === 'Banques/A/2026' ? [{ name: '2026-11-30 - Releve A.pdf', file: {}, id: '1' }] : null);
  const r = await lireComptes([{ id: 'a', banque: 'Z', dossier: 'Banques/A', sousComptes: [] }], { an: 2026, lister, texte: async () => t, societes: [], codesBanques: { A: ['FR:20041'] } });
  assert.equal(r.a.iban, null);
  assert.match(r.a.raison, /code de la banque absent/);
});

test('R4-2 (D161) contre-exemples des relectures : IBAN de tiers jamais gardé', () => {
  const D = 'DE89 3704 0044 0532 0130 00'; // exemple de la norme
  const cas = [
    'Votre RIB\n05 novembre 2026 Virement reçu Votre compte IBAN ' + D + '\n', // mois en entier
    'RIB\n1 décembre VIR TIERS\nIBAN: ' + D + '\nBIC: COBADEFFXXX\n',
    'Relevé\nLe 05/11/2026 Virement Votre compte IBAN ' + D + '\n', // date au milieu de la ligne + mot d'opération
    'Titulaire M. X\nRIB 20041\nVIR TIERS IBAN: ' + D + '\n', // repère trop loin (2 lignes au-dessus)
  ];
  for (const c of cas) {
    assert.equal(ibanDuReleve(c).iban, null, c);
    assert.equal(ibanDuCompte(c, ['DE:37040044']).iban, null, c); // même avec le bon code de banque
  }
  // et un IBAN de tiers d'une autre banque, même bien placé, est refusé par le code
  assert.equal(ibanDuCompte('Titulaire M. X\nIBAN: ' + D + '\nBIC: COBADEFFXXX\n', ['FR:10107']).iban, null);
});

// D163 (14/12/2026) : formes des VRAIS derniers relevés (lues côté serveur), recopiées avec les IBAN d'exemple des normes et des
// noms inventés. En prod (3cd19aad) seuls 2 comptes sur 9 étaient lus : compteur « 1/2 » et date d'édition pris pour des opérations,
// bloc d'identité BRED et LCL écrit après les opérations dans le texte du PDF, IBAN français de N26, bunq et Trade Republic.
test('R5-1 (D163) blocs d\'identité des vrais relevés : lus, même écrits après les opérations', () => {
  const NL = 'NL91ABNA0417164300';
  // N26 : « IBAN: <collé> • BIC: … » sur une ligne, répété en tête de chaque page
  const n26 = `=== Page 1 ===\nNOM PRENOM\nRue X 1, 75000 Ville\nIBAN: ${EX1} • BIC: XXXXFRM1XXX\nÉmis le\n05.12.2026\nN° 11/2026\n1 / 3\nDescription Date de réservation Montant\nAdhésion\nDate de valeur 27.11.2026\n27.11.2026 -9,90€\n=== Page 2 ===\nNOM PRENOM\nRue X 1, 75000 Ville\nIBAN: ${EX1} • BIC: XXXXFRM1XXX\nAncien solde +730,98€`;
  assert.deepEqual(ibanDuReleve(n26), { iban: EX1 });
  // BRED : date d'édition seule, opérations, puis « Opposition carte bancaire » et le bloc « Votre Code BIC  Votre Code IBAN » en bas de page
  const bred = `Date N° de compte N° de relevé Page\nRelevé de comptes\n000.00.0000 12 1/2\nM. NOM\n2 novembre 2026\nDate Référence Débit Crédit Valeur\n09.09 Solde précédent 2.897,11\n02.10 Virement SEPA reçu 3015065 1.419,86 02.10.26\nsociete x\n05.10 Prélèvement SEPA 3014425 40,00 05.10.26\n( Vos numéros et adresses utiles\nVotre agence : 0100 000 000 (1)\nOpposition carte bancaire : 33(0)1 00 00 00 00 (1)\nInternet : www.exemple.fr\nVotre Code BIC Votre Code IBAN\nXXXXFRPPXXX FR14 2004 1010 0505 0001 3M02 606\n(1) tarif local en vigueur.`;
  assert.deepEqual(ibanDuReleve(bred), { iban: EX1 });
  // LCL : texte du PDF mélangé, opérations d'abord, puis le relevé d'identité bancaire imprimé, « IBAN : … » sans BIC à côté
  const lcl = `VIR INST X\nPRLV SEPA ASSURANCE\nPage 1 / 3\nECRITURES DE LA PERIODE\ndu 06.11.2026 au 04.12.2026 - N° 93\n05.11\n07.11 07.11.26 16,00\n13.11 13.11.26 400,82 .\nBIC : XXXXFRPP\nANCIEN SOLDE 3 785,09\nM NOM\nRELEVE D'IDENTITE BANCAIRE\nDomiciliation\nRéférences bancaires nationales - RIB\nRéférences bancaires internationales\n----------------------- -----------------------\nM NOM\nAGENCE (00000)\nBanque Indicatif N° de compte Clé\n20041 01005 000\nIBAN : FR14 2004 1010 0505 0001 3M02 606\nBANQUE X\nRELEVE DE COMPTE`;
  assert.deepEqual(ibanDuReleve(lcl), { iban: EX1 });
  // bunq : compteur de page « 1/2 » en 1re ligne, IBAN coupé sur 2 lignes, contreparties nues dans les opérations
  const bunq = `=== Page 1 ===\n1/2\nInformations de compte\nIBAN: FR14 2004 1010 0505 0001 3M02\n606\nBIC: XXXXFRP2\nCompte privé\n2026-11-05 SFR\n${NL}\nPrlvt - 24,46 €`;
  assert.deepEqual(ibanDuReleve(bunq), { iban: EX1 });
  // Trade Republic : « DATE <période> » puis « IBAN <collé> » et « BIC » ; contrepartie entre parenthèses dans une opération
  const tr = `TRADE X\nDATE 01 janv. 2026 - 12 déc. 2026\nIBAN ${EX1}\nBIC XXXXFRPPXXX\nNOM\n05 nov. 2026 Virement Incoming transfer from X (${EX2}) 2500,00 €`;
  assert.deepEqual(ibanDuReleve(tr), { iban: EX1 });
  // Crédit Agricole : synthèse avec un solde en fin de ligne et une phrase « carte bancaire … au 01/01/27 » au-dessus de « IBAN : … BIC : … »
  const ca = `RELEVE DE COMPTES EN EUROS N° 010\nDate d'arrêté : 09 Octobre 2026ILE DE FRANCE\nM. NOM\nSOS carte : 09 00 00 00 00 (2)\nPage 1 /\nSYNTHESE\nCompte Chèque n° 00000000000 + 2 472,88\nLes notices d'information des garanties de votre carte bancaire évoluent au 01/01/27. Elles seront disponibles sur le\nsite de votre Caisse Régionale au 01/11/26, en agence, le 01/01/27.\nM. NOM - Compte Chèque n° 00000000000\nIBAN : FR14 2004 1010 0505 0001 3M02 606 BIC : XXXXFRPP882\nþ\nAncien solde créditeur au 09.09.2026 2 556,67\n11.09 11.09 Prlv X\nLU96ZZZ0000000000000000058 Core\n43,16 ¨`;
  assert.deepEqual(ibanDuReleve(ca), { iban: EX1 });
});

test('R5-2 (D163) contre-exemples : un bloc IBAN + BIC de tiers dans les opérations reste refusé', () => {
  const D = 'DE89 3704 0044 0532 0130 00';
  const cas = [
    // bloc après les opérations, sans repère du compte, même loin de la ligne datée
    `RIB 20041\n05/11/2026 VIR RECU DE X\nRéf 123\nMotif loyer\nIBAN: ${D} • BIC: YYYYDEFF\nSuite\n`,
    // date seule juste au-dessus (texte de PDF découpé)
    `RIB\n05/11\nIBAN: ${D} • BIC: YYYYDEFF\n`,
    // montant seul sous le bloc
    `RIB\nX\nY\nIBAN: ${D}\nBIC: YYYYDEFF\n250,00\n`,
    // « IBAN : » après un relevé d'identité imprimé trop haut (plus de 10 lignes)
    `RELEVE D'IDENTITE BANCAIRE\n1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12 nov. 2026 VIR X 10,00\nIBAN : ${D}\n`,
  ];
  // relecture D163 (GRAVE) : opération sur plusieurs lignes, date seule « 05.11 » puis bloc plus de 2 lignes plus bas ; ou sans aucune date
  cas.push(`Relevé\n05.11\nVIR SEPA RECU\nDE: X\nREF 1\nIBAN: ${D} • BIC: YYYYDEFF\n12.11 PRLV EDF 40,00\n`);
  cas.push(`Relevé\n05.11\nVIR SEPA RECU\nDE: X\nREF 1\nIBAN: ${D} • BIC: YYYYDEFF\n`);
  cas.push(`Relevé\nVIREMENT RECU\nDE X\nREF 1\nMOTIF LOYER\nIBAN: ${D} • BIC: YYYYDEFF\n`);
  for (const c of cas) assert.equal(ibanDuReleve(c).iban, null, c);
  // deux blocs d'identité différents : aucun choisi
  assert.match(ibanDuReleve(`IBAN: ${EX1} • BIC: XXXXFRM1\nIBAN: ${D} • BIC: YYYYDEFF\n`).raison, /plusieurs IBAN/);
});

test('R5-3 (D163) codes banque français de N26, bunq et Trade Republic dans les réglages, sources dites', () => {
  const cfg = createRequire(import.meta.url)('../config/comptes.json');
  assert.ok(cfg.codesBanques.N26.includes('FR:20433'));
  assert.ok(cfg.codesBanques.bunq.includes('FR:27633'));
  assert.ok(cfg.codesBanques['Trade Republic'].includes('FR:31233'));
  assert.match(cfg._sourceCodes, /REGAFI/);
  // le contrôle du code reste : un IBAN français d'une autre banque n'est pas gardé pour N26
  const t = `NOM\nIBAN: ${EX1} • BIC: XXXXFRM1XXX\n27.11.2026 -9,90€`;
  assert.equal(ibanDuCompte(t, cfg.codesBanques.N26).iban, null);
  assert.equal(ibanDuCompte(t, ['FR:20041']).iban, EX1);
});
