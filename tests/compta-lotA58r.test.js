// Lot A58r (étape 58) : restes du contrôle des immeubles non cédés : titulaire écrit à côté du nom, compte arrêté pris pour un appel, lot cité autrement.
// Fiche : docs/lancements/LOT-A58r.json. Données INVENTÉES (dépôt public) : aucun nom, adresse, base ni montant réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { immeublesSur, lireAvis, lireLots } from '../compta/preuves/immeubles-cedes.js';

const FIN = createRequire(import.meta.url)('../config/fin-lmnp.json');
const AN = 2031; // année inventée
const avis = (/** @type {number} */ an, base = 900, apres = '') => `AVIS_TF_RG\n221   Date limite de paiement : 15/10/${an}\nLes taux.\nMABC12 PROPRIETAIRE   ZORGLUB ALBERT JULES\n   9 BD DES ACACIAS\n   ${base}   ${base}\n   50   1   -   53\n   +0,10   -   -1,20\nPour assurer\n${apres}`; // inventé
const appel = (/** @type {string} */ emis, /** @type {string} */ du, /** @type {any} */ o = {}) => `${o.avant ?? '   IMMEUBLE : Z9'}\n${o.nom ?? '   M. ZORGLUB Albert'}\n${o.apres ?? '9 boulevard des Acacias'}\nVille, le ${emis}\n   APPEL DE FONDS\nAdresse : 9 boulevard des Acacias\n${o.lots ?? 'Lots : Parking (Lot 31) ; Appartement (Lot 8)'}\n${o.corps ?? ''}\n   Des provisions pour charges courantes : 12,34 €\n   Période du ${du} au 31/12\n${o.fin ?? ''}`; // inventé
const N = [`18/12/${AN - 1}`, `01/01/${AN}`], S = [`15/02/${AN + 1}`, `01/03/${AN + 1}`];
const PREUVES = { avis_suivant: 'tf2', debut: { empreinte: 'ap1', emis: `${AN - 1}-12-18`, du: `${AN}-01-01` }, suivant: { empreinte: 'ap2', emis: `${AN + 1}-02-15`, du: `${AN + 1}-03-01` } };
const raisons = (/** @type {any} */ o = {}, /** @type {any} */ textes = {}) => {
  const t = { tf1: avis(AN), tf2: avis(AN + 1, 910), ap1: appel(N[0], N[1]), ap2: appel(S[0], S[1], o), ...textes };
  const r = immeublesSur({ an: AN, biens: ['bien-x'], pieces: [{ type: 'avis-impot', bien: 'bien-x', empreinte_fichier: 'tf1' }], cessions: { statut_vente: 'aucun-credit-de-vente', raisons: [], sorties: [], compteurs: {} }, suivantes: [],
    cfg: { ...FIN.immeubles, preuves: { [AN]: { 'bien-x': PREUVES } } }, textes: new Map(Object.entries(t).map(([k, texte]) => [k, { texte, complet: true }])) });
  assert.equal(r.erreur, undefined); return r.immeubles[0].raisons;
};
const pour = (/** @type {string} */ champ, /** @type {string[]} */ valeurs, /** @type {string[]} */ attendu) => { for (const v of valeurs) assert.deepEqual(raisons({ [champ]: v }), attendu, `${champ} : ${v}`); };

test('A58r-1 : société, succession, couple ou autre personne à côté du nom : nom-different', () => {
  assert.deepEqual(raisons(), []);
  pour('avant', ['   SCI', '   S.C.I.', 'SCI DU LAC', 'Succession', 'Indivision', 'HÉRITIERS DE', 'Consorts', 'SARL', 'Société', 'M. DURAND Basile', 'M. ou Mme', 'Monsieur et', 'DURAND Zoé et', 'Société Civile Immobilière'], ['nom-different']);
  pour('apres', ['Mme DURAND Zoé', 'et Mme DURAND', 'ET DURAND Zoé', '& DURAND Zoé', 'ou DURAND Zoé', 'et madame DURAND', 'et son épouse', 'Mmes DURAND', 'Monsieur DURAND', 'Mlle DURAND'], ['nom-different']);
  pour('nom', ['   SCI   ZORGLUB Albert', '   M. ZORGLUB Albert   Mme DURAND Zoé', 'Succession   M. ZORGLUB Albert', 'Indivision    ZORGLUB Albert', 'SAS   ZORGLUB Albert'], ['nom-different']);
  pour('apres', ['Gestionnaire : MME DURAND Zoé   Mme TRUC Lise', 'Mme TRUC Lise   Gestionnaire : MME DURAND Zoé'], ['nom-different']);
});

test('A58r-2 : ce qui entoure le nom sur un vrai papier ne gêne pas', () => {
  pour('avant', ['   PROVISIONS', '-1-', `Le 26/11/${AN}`, 'Madame, Monsieur,', 'Madame, Monsieur', 'Monsieur,', 'Monsieur', '3ème appel de fonds   Budget', 'SARL TRUC IMMOBILIER', 'Syndic : SARL TRUC   Tél. 00'], []);
  pour('apres', ['Gestionnaire : MME DURAND Zoé', 'Gestionnaire   : M. DURAND Basile', 'Dossier suivi par   Mme DURAND', 'Contact :   Mme DURAND', 'ou par virement', 'Où payer', 'Copropriété   : 9 BOULEVARD DES ACACIAS'], []);
  pour('nom', ['   9 bd des Acacias   Pour le compte ZORGLUB Albert', 'LE LAC, le 03/02   Monsieur ZORGLUB ALBERT', '   Référence   Z9/0001 - ZORGLUB ALBERT'], []);
});

test('A58r-3 : compte arrêté, répartition ou vente : pas un appel ; le relevé, la clé de répartition et l\'en-tête du syndic ne gênent pas', () => {
  pour('corps', ['SOLDE DU COMPTE', 'Solde de votre compte   55,00', 'Arrêté de compte', 'Arrêté des comptes au 31/12', 'Compte arrêté au 31/12', 'Répartition de charges', 'Répartition individuelle des charges', 'Répartition des charges', 'RÉPARTITION ANNUELLE DES CHARGES', 'Suite à votre vente', 'la vente du lot étant signée'], ['copropriete-non-reconnue']); // inventé
  pour('corps', ['Provision   Clé de répartition   Vos tantièmes   Montant à répartir', 'Clé de répartition des charges : générale', 'Solde antérieur au 01/01   3,00', 'Solde débiteur   3,00', 'Votre solde précédent étant de 3,00 €, vous devez', 'Gestion - Location   Achat - Vente   Syndic'], []); // inventé
  pour('fin', ['Relevé de votre compte personnel arrêté au 26/11\nSolde du compte   55,00\nRépartition des charges   4,00'], []); // inventé
  pour('fin', ['Relevé de votre compte\nSuite à votre vente'], ['copropriete-non-reconnue']);
});

test('A58r-4 : un lot cité n\'est jamais perdu en silence, une ligne avec montant n\'ajoute jamais de lot', () => {
  pour('corps', ['Lots n° 31 et n° 8', 'Lot n° 31 et n° 48', 'Lot n° 48   55,00', 'Lot n°  48   55,00', 'Lot n° 31 et n°  48   55,00', 'Provision lot 48 55,00', 'Lot n° 48 234,00', `01/03/${AN + 1}   Provision lot 48   55,00`, 'Charges (Lots 31 et 48)   55,00'], ['lots-non-lus']); // inventé
  pour('corps', ['Total du lot 55,00', 'Total du lot   1 234,00', 'Provision lot 31   1 234,00', `Provision lot 31 au 01/01/${AN + 1}   55,00`, 'Lot 31 - 2ème trimestre   55,00', 'Total du groupe de lots   55,00', `02/01/${AN}   VIR ZORGLUB LOT 48   10,00`, 'Prélèvement lot 48+7   10,00'], []); // inventé
  assert.deepEqual([...(lireLots('Total du lot 005   1 234,00   55,00\nTotal du lot 006   33,00') || [])], [5, 6]); // inventé
  assert.deepEqual([...(lireLots('Total de charges - Parking (Lot 57) : 13,00 €') || [])], [57]); // inventé
  assert.equal(lireLots('Total du lot 55,00'), null, 'un montant ne fait pas un lot'); // inventé
  assert.deepEqual(raisons({ lots: 'Lots : Parking (Lot 31)', corps: 'Provision lot 8   55,00' }), ['lots-non-lus'], 'lot vendu cité avec un montant : jamais gardé'); // inventé
});

test('A58r-5 : tableau « Lot | Nature de l\'appel » : chaque numéro doit être lu ailleurs', () => {
  const t = (/** @type {string} */ milieu) => `   Lot   Nature de l'appel   Montant à répartir\n   31   Provision pour charges courantes\n   1 234,00 €   3 / 1000   4,00 €\n   Parking   (Charges générales)\n${milieu}   8   Provision pour fonds travaux\n   555,00 €   3 / 1000   2,00 €`; // inventé
  pour('corps', [t(''), t('   Total du lot   12,00 €\n'), `${t('')}\n15 rue du Lac\n   15   rue du Lac`], []); // inventé
  pour('corps', [t('   48   Provision pour charges courantes\n'), t('   0048 Garage\n'), t('   A48   Garage\n'), `${t('')}\nune phrase\nune autre\n   48   Provision travaux`, `${t('')}\n   48B   Cave`, '   Lot   Nature de l\'appel   Montant\n   aucune ligne'], ['lots-non-lus']);
});

test('A58r-6 : avis : adresse avec une minuscule et bases avec un tiret : avis non reconnu ; en-tête réel accepté', () => {
  assert.equal(lireAvis(avis(AN, 900, '   3 RUE NEUVE Bat A\n   40   -   40\n')), null);
  assert.ok(lireAvis(`94000 LE LAC\n   11 22 3333333 44   -\n${avis(AN)}`));
  assert.deepEqual(raisons({}, { tf2: avis(AN + 1, 910, '   3 RUE NEUVE Bat A\n   40   -   40\n') }), ['avis-suivant-non-reconnu']);
});

test('A58r-7 : bien sans syndic et meubles : mêmes raisons ; version suivie', () => {
  const r = immeublesSur({ an: AN, biens: ['bien-x'], pieces: [], cessions: null, suivantes: null, cfg: { ...FIN.immeubles, preuves: { [AN]: { 'bien-x': { avis_suivant: 'tf2' } } } }, textes: new Map() });
  assert.ok(r.immeubles[0].raisons.includes('sans-copropriete')); assert.deepEqual(r.meubles, { statut: 'a-prouver', raison: 'inventaire-absent' });
  assert.equal(r.version, 'immeubles-2');
});
