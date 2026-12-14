// D136 (14/12/2026, lot R2, REG6-REG7) : IBAN et cartes lus sur les relevés ; dernier passage des sites du robot du PC.
// Données FICTIVES seulement : IBAN d'exemple des normes bancaires (clé juste, aucun vrai compte), cartes inventées.
// Le dépôt est public : aucun IBAN ni numéro de carte réel ne doit jamais entrer ici.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ibanDuReleve, cartesDuReleve, choisirReleve, cibles, lireComptes, passageSite, fusionnerLus } from '../api/_compta_reglages_lus.js';

const EX1 = 'FR1420041010050500013M02606'; // exemple de la norme (clé juste)
const EX2 = 'DE89370400440532013000'; // exemple de la norme allemande (clé juste)

test('R2-1 IBAN lu seulement après le mot « IBAN », clé juste, seul de son espèce', () => {
  assert.deepEqual(ibanDuReleve(`RELEVE DE COMPTE\nIBAN : FR14 2004 1010 0505 0001 3M02 606\nBIC XXXXFRPP\n`), { iban: EX1 });
  // un IBAN de bénéficiaire dans une opération (sans le mot IBAN devant) n'est pas pris
  assert.equal(ibanDuReleve(`Virement vers ${EX2}\n`).iban, null);
  // deux IBAN différents après « IBAN » : aucun choisi, raison dite
  const deux = ibanDuReleve(`IBAN ${EX1}\nIBAN ${EX2}\n`);
  assert.equal(deux.iban, null);
  assert.match(deux.raison, /plusieurs IBAN/);
  // le même IBAN écrit deux fois : gardé
  assert.equal(ibanDuReleve(`IBAN ${EX1}\npage 2 IBAN : ${EX1}`).iban, EX1);
  // clé fausse : refusé
  const faux = ibanDuReleve('IBAN FR1520041010050500013M02606');
  assert.equal(faux.iban, null);
  assert.match(faux.raison, /clé/);
  assert.equal(ibanDuReleve('').iban, null);
});

test('R2-2 cartes : seulement écrites masquées, 4 chiffres', () => {
  assert.deepEqual(cartesDuReleve('12.03 CARTE X4821 SUPERMARCHE\n13.03 CARTE X4821 BOULANGERIE'), ['4821']);
  assert.deepEqual(cartesDuReleve('CB ****9012 ACHAT\nPaiement •••• 3344'), ['9012', '3344']);
  assert.deepEqual(cartesDuReleve('XXXX XXXX XXXX 7788 paiement'), ['7788']);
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
  const r = await lireComptes([{ id: 'a', dossier: 'Banques/A', sousComptes: [] }, { id: 'b', dossier: 'Banques/B', sousComptes: [] }], { an: 2026, lister, texte, societes: [] });
  assert.equal(r.a.iban, EX1);
  assert.equal(r.a.releve, '2026-11-30 - Releve A.pdf');
  assert.deepEqual(r.a.cartes, ['4821']);
  assert.equal(r.b.iban, null);
  assert.match(r.b.raison, /aucun relevé PDF/);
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

test('R2-7 dernier passage d’un site : par le domaine, date notée par le robot', () => {
  const liste = [{ id: 's1', connexion: 'https://www.exemple-a.fr/login', verifie_le: '2026-11-02T10:00:00Z' }, { id: 's2', connexion: 'https://exemple-b.fr/x' }, { id: 's3', connexion: 'https://exemple-b.fr/y' }];
  const releves = { s1: [{ le: '2026-12-01T08:00:00Z' }, { le: '2026-12-10T08:00:00Z' }] };
  assert.equal(passageSite({ connexion: 'https://exemple-a.fr/autre' }, liste, releves), '2026-12-10T08:00:00Z');
  assert.equal(passageSite({ connexion: 'https://exemple-a.fr/autre' }, liste, {}), '2026-11-02T10:00:00Z');
  assert.equal(passageSite({ connexion: 'https://exemple-b.fr/z' }, liste, {}), null); // 2 sites sur le domaine
  assert.equal(passageSite({ connexion: 'https://inconnu.fr' }, liste, releves), null);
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
