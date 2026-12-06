// COL19 (06/12/2026) : un seul rangeur, un seul nom, doublon reconnu par sa fiche (fournisseur, date, montant).
// Critère d'acceptation : la même facture reçue par mail et téléchargée compte une fois, l'autre est « doublon ».
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const D = await import('../api/_doublons.js');
const N = await import('../api/_nom_range.js');
const P = await import('../api/_pieces.js');
const L = await import('../api/_lmnp.js');
const { montantsDuNom } = await import('../api/_banque_societe.js');
const { dateDuNom } = await import('../api/_lmnp_dates.js');
const R = await import('../pc/ranger.mjs');

const EDF = { id: 'edf', nom: 'Facture EDF', freq: 'mois', mois: [10, 11, 12], jour: 20, mots: /\bedf\b/i };
const fiche = (id, nom, extra = {}) => ({ id, nom, dossier: 'd', modifie: '2026-11-14T08:00:00Z', fournisseur: 'EDF', type_doc: 'edf', periode: '2026-11', montant_centimes: 4512, bien: 'arles', confiance: 0.9, source: 'contenu', erreur: null, ...extra });
const fic = (id, nom, dossier, modifie) => ({ id, nom, dossier, modifie, lien: 'u-' + id });

test('acceptation : la même facture reçue par mail et téléchargée compte une fois, l’autre est « doublon »', () => {
  const mail = fic('PJ1', 'Facture_10613.pdf', 'Immo/Arles/3 - Factures', '2026-11-14T08:00:00Z');
  const tele = fic('DL1', 'facture-edf-novembre (1).pdf', 'Immo/Arles/Téléchargés', '2026-11-20T19:00:00Z');
  const lus = new Map([[mail.dossier, { fichiers: [mail] }], [tele.dossier, { fichiers: [tele] }]]);
  const fiches = new Map([['PJ1', fiche('PJ1', mail.nom, { fournisseur: 'EDF SA' })], ['DL1', fiche('DL1', tele.nom, { modifie: tele.modifie, fournisseur: 'E.D.F.' })]]);
  // sans la règle : les deux fichiers comptent dans la case de novembre
  const avant = L.cases(EDF, P.appliquerFiches([mail, tele], fiches, 'arles', [EDF]), 2026, '2026-12-06').find((c) => c.periode === '2026-11');
  assert.equal(avant.fichiers.length, 2);
  const doublons = D.retirerDoublons(lus, fiches, {});
  assert.equal(doublons.length, 1);
  assert.deepEqual([doublons[0].fichier, doublons[0].cle, doublons[0].doublon_de.nom, doublons[0].par, doublons[0].montant], ['facture-edf-novembre (1).pdf', 'fic|DL1', 'Facture_10613.pdf', 'periode', '45,12 €']);
  // rien n'est supprimé ni déplacé : le fichier sort seulement du calcul
  const restants = [...lus.values()].flatMap((v) => v.fichiers);
  assert.deepEqual(restants.map((f) => f.id), ['PJ1']);
  const apres = L.cases(EDF, P.appliquerFiches(restants, fiches, 'arles', [EDF]), 2026, '2026-12-06').find((c) => c.periode === '2026-11');
  assert.equal(apres.etat, 'ok');
  assert.equal(apres.fichiers.length, 1);
});

test('date à un jour près (lue dans le nom), quel que soit le dossier ; deux jours d’écart = deux factures', () => {
  const a = fiche('A', '2026-11-14 - EDF - Facture - 45,12 EUR - Arles.pdf');
  const b = fiche('B', 'EDF_20261115.pdf', { modifie: '2026-11-16T00:00:00Z', dossier: 'ailleurs' });
  const c = fiche('C', 'EDF 16-11-2026.pdf', { modifie: '2026-11-17T00:00:00Z' });
  assert.equal(D.memePiece(a, b), 'jour');
  assert.equal(D.memePiece(a, c), null);
  const m = D.doublonsParFiche(new Map([['C', c], ['B', b], ['A', a]]));
  assert.deepEqual([...m], [['B', { de: 'A', par: 'jour' }]], 'pas de chaîne : C est comparé aux originaux seulement (A, 2 jours d’écart)');
});

test('jamais de doublon décidé sur une fiche illisible, sans montant, ni entre entités, montants ou fournisseurs différents', () => {
  const a = fiche('A', 'x.pdf');
  for (const b of [
    fiche('B', 'y.pdf', { erreur: 'illisible : texte vide' }),
    fiche('B', 'y.pdf', { montant_centimes: null }),
    fiche('B', 'y.pdf', { montant_centimes: 0 }),
    fiche('B', 'y.pdf', { fournisseur: null }),
    fiche('B', 'y.pdf', { bien: 'lehavre' }),
    fiche('B', 'y.pdf', { montant_centimes: 4513 }),
    fiche('B', 'y.pdf', { fournisseur: 'Engie' }),
    fiche('B', 'y.pdf', { periode: '2026-12' })
  ]) assert.equal(D.memePiece(a, b), null, JSON.stringify(b));
  // un fichier déjà tranché par Franck n'est jamais déclaré doublon
  const fiches = new Map([['A', a], ['B', fiche('B', 'y.pdf', { modifie: '2026-11-20T00:00:00Z' })]]);
  assert.equal(D.doublonsParFiche(fiches, { 'fic|B': 'arles|edf' }).size, 0);
  assert.equal(D.doublonsParFiche(fiches, {}).size, 1);
});

test('sociétés : même société dans deux groupes (fci:frais, fci:juridique) = même entité ; FCI et Chelsy jamais mêlés', () => {
  const a = fiche('A', 'a.pdf', { bien: 'fci:frais' }), b = fiche('B', 'b.pdf', { bien: 'fci:juridique', modifie: '2026-11-20T00:00:00Z' });
  assert.equal(D.memePiece(a, b), 'periode');
  assert.equal(D.memePiece(a, { ...b, bien: 'chelsy:frais' }), null);
});

test('nom unique « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité » : entité en dernier, montant omis s’il est inconnu', () => {
  assert.equal(N.nomRange({ date: '2026-11-14', emetteur: 'EDF', type: 'Facture électricité', montant: 45.12, entite: 'Arles', ext: '.pdf' }), '2026-11-14 - EDF - Facture électricité - 45,12 EUR - Arles.pdf');
  assert.equal(N.nomRange({ date: { an: 2026, mois: 3, jour: 5 }, emetteur: 'Fideliance', type: 'Honoraires', montant: '1 840,00 €', entite: 'FCI' }), '2026-03-05 - Fideliance - Honoraires - 1840,00 EUR - FCI');
  assert.equal(N.nomRange({ date: '2026-11-14', emetteur: 'OVH', type: 'Facture', entite: 'FCI' }), '2026-11-14 - OVH - Facture - FCI');
  assert.equal(N.nomRange({ date: '2026-11-14', emetteur: 'A - B / C', type: 'Avoir', centimes: -1250, entite: 'Perso' }), '2026-11-14 - A B C - Avoir - -12,50 EUR - Perso');
});

test('les lecteurs de noms lisent les anciens ET les nouveaux noms', () => {
  const neuf = '2026-11-14 - EDF - Facture électricité - 45,12 EUR - Arles.pdf';
  assert.deepEqual(R.lireNom(neuf), { range: true, periode: '2026-11', type: 'EDF - Facture électricité', entite: 'Arles', jour: 14, emetteur: 'EDF', centimes: 4512 });
  assert.deepEqual(R.lireNom('2025-07 - Poulet - Relevé de gérance - Le Havre.pdf'), { range: true, periode: '2025-07', type: 'Poulet - Relevé de gérance', entite: 'Le Havre' });
  assert.deepEqual(R.lireNom('2025 - Taxe foncière - Arles.pdf'), { range: true, periode: '2025', type: 'Taxe foncière', entite: 'Arles' });
  assert.equal(R.lireNom('Facture_10613.pdf').range, false);
  assert.deepEqual(montantsDuNom(neuf), [4512]);
  assert.deepEqual(montantsDuNom('2026-03-05 - Fideliance - Honoraires - 1840,00 EUR - FCI.pdf'), [184000]);
  assert.deepEqual(dateDuNom(neuf), { an: 2026, mois: 11, jour: 14 });
  assert.equal(N.lireNomRange(neuf, ['Arles']).entite, 'Arles');
});

test('dossier d’arrivée unique : écrit une seule fois (config/commun.json), lu par le robot du PC et par la boîte', async () => {
  const commun = JSON.parse(fs.readFileSync(new URL('../config/commun.json', import.meta.url), 'utf8'));
  assert.equal(commun.dossierArrivee, '00 - Claude/À classer');
  assert.equal(R.ARRIVEE, commun.dossierArrivee);
  const ecrits = ['api/_boite.js', 'pc/ranger.mjs', 'api/_lmnp.js', 'api/_gestion.js', 'api/_tri_pieces.js'].filter((f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes("'00 - Claude/À classer'"));
  assert.deepEqual(ecrits, [], 'le chemin n’est écrit en dur nulle part ailleurs');
  const s = R.sourcesDuRobot({ sources: ['~/Downloads'] }, commun.dossierArrivee);
  assert.equal(s.length, 2);
  assert.match(s[1], /00 - Claude.À classer$/);
  assert.equal(R.sourcesDuRobot({ sources: ['{ONEDRIVE}/00 - Claude/À classer'] }, commun.dossierArrivee).length, 1, 'jamais lu deux fois');
  const { destination } = await import('../api/_boite.js');
  assert.equal(destination('', '', '2026-11-23').dossier, commun.dossierArrivee);
});

test('robot du PC : une règle « type » nomme ses nouvelles copies par le nom unique, montant lu là où la règle le dit', () => {
  const r = { dossier: 'X/{AAAA}', type: 'Facture', emetteur: 'EDF', entite: 'Arles', montant: [String.raw`total ttc : (?<m>[\d ]+,\d\d)`] };
  const centimes = R.montantRegle(r, 'Total TTC : 45,12 €');
  assert.equal(centimes, 4512);
  assert.equal(R.cible(r, { an: 2026, mois: 11, jour: 14 }, '', centimes).nom, '2026-11-14 - EDF - Facture - 45,12 EUR - Arles.pdf');
  assert.equal(R.cible({ dossier: 'X', nom: '{AAAA}-{MM} - Relevé BRED - FCI' }, { an: 2026, mois: 11, jour: 14 }).nom, '2026-11 - Relevé BRED - FCI.pdf', 'gabarit ancien inchangé');
});
