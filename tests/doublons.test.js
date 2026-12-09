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
  // même PDF (même empreinte OneDrive quickXorHash) : le seul signe qui retire une pièce du calcul
  const mail = { ...fic('PJ1', '2026-11-14 - EDF - Facture - 45,12 EUR - Arles.pdf', 'Immo/Arles/3 - Factures', '2026-11-14T08:00:00Z'), empreinte: 'qx1' };
  const tele = { ...fic('DL1', 'facture-edf-novembre (1).pdf', 'Immo/Arles/Téléchargés', '2026-11-20T19:00:00Z'), empreinte: 'qx1' };
  const lus = new Map([[mail.dossier, { fichiers: [mail] }], [tele.dossier, { fichiers: [tele] }]]);
  const fiches = new Map([['PJ1', fiche('PJ1', mail.nom, { fournisseur: 'EDF SA' })], ['DL1', fiche('DL1', tele.nom, { modifie: tele.modifie, fournisseur: 'E.D.F.' })]]);
  // sans la règle : les deux fichiers comptent dans la case de novembre
  const avant = L.cases(EDF, P.appliquerFiches([mail, tele], fiches, 'arles', [EDF]), 2026, '2026-12-06').find((c) => c.periode === '2026-11');
  assert.equal(avant.fichiers.length, 2);
  const doublons = D.retirerDoublons(lus, fiches, {});
  assert.equal(doublons.length, 1);
  assert.deepEqual([doublons[0].fichier, doublons[0].cle, doublons[0].doublon_de.nom, doublons[0].par, doublons[0].montant, doublons[0].statut, doublons[0].signe], ['facture-edf-novembre (1).pdf', 'fic|DL1', mail.nom, 'periode', '45,12 €', 'doublon', 'meme contenu']);
  // rien n'est supprimé ni déplacé : le fichier sort seulement du calcul
  const restants = [...lus.values()].flatMap((v) => v.fichiers);
  assert.deepEqual(restants.map((f) => f.id), ['PJ1']);
  const apres = L.cases(EDF, P.appliquerFiches(restants, fiches, 'arles', [EDF]), 2026, '2026-12-06').find((c) => c.periode === '2026-11');
  assert.equal(apres.etat, 'ok');
  assert.equal(apres.fichiers.length, 1);
});

test('jour lu seulement dans une vraie date du nom (jamais un n° de facture ni un « AAAAMMJJ ») ; à un jour près', () => {
  assert.equal(D.jourDuNom('INV-2025-1103.pdf'), null);
  assert.equal(D.jourDuNom('facture_20261114.pdf'), null);
  assert.equal(D.jourDuNom('INV-2026-11-03.pdf'), null, 'date collée à un n° de facture');
  assert.equal(D.jourDuNom('2026-11-14 - EDF - Facture - Arles.pdf'), Date.UTC(2026, 10, 14));
  assert.equal(D.jourDuNom('EDF 15-11-2026.pdf'), Date.UTC(2026, 10, 15));
  const a = fiche('A', '2026-11-14 - EDF - Facture - 45,12 EUR - Arles.pdf');
  const b = fiche('B', 'EDF 15-11-2026.pdf', { modifie: '2026-11-16T00:00:00Z', dossier: 'ailleurs' });
  const c = fiche('C', 'EDF 16-11-2026.pdf', { modifie: '2026-11-17T00:00:00Z' });
  assert.equal(D.memePiece(a, b), 'jour');
  assert.equal(D.memePiece(a, c), null);
  const m = D.doublonsParFiche(new Map([['C', c], ['B', b], ['A', a]]));
  assert.deepEqual([...m.keys()], ['B'], 'pas de chaîne : C est comparé aux pièces gardées seulement (A, 2 jours d’écart)');
  // deux n° de facture « INV-2025-1103 » et « INV-2025-1104 » ne donnent pas de jour : même période au mois seulement
  assert.equal(D.memePiece(fiche('X', 'INV-2025-1103.pdf', { periode: '2025-11' }), fiche('Y', 'INV-2025-1104.pdf', { periode: '2025-10' })), null);
});

test('factures Free d’octobre et de novembre téléchargées le même jour : jamais doublon (périodes différentes)', () => {
  const oct = fiche('F10', 'Free 01-12-2026.pdf', { fournisseur: 'Free', periode: '2026-10', montant_centimes: 2999 });
  const nov = fiche('F11', 'Free 01-12-2026 (1).pdf', { fournisseur: 'Free', periode: '2026-11', montant_centimes: 2999 });
  assert.equal(D.memePiece(oct, nov), null);
  assert.equal(D.doublonsParFiche(new Map([['F10', oct], ['F11', nov]])).size, 0);
});

test('on garde la pièce qui remplit une case : « scan.pdf » ancien + fichier bien nommé récent → scan.pdf est le doublon', () => {
  const scan = { ...fic('S', 'scan.pdf', 'Immo/Arles/3 - Factures', '2026-10-01T08:00:00Z'), empreinte: 'qs' };
  const bon = { ...fic('R', '2026-11-14 - EDF - Facture - 45,12 EUR - Arles.pdf', 'Immo/Arles/3 - Factures', '2026-11-20T08:00:00Z'), empreinte: 'qs' };
  const lus = new Map([['d', { fichiers: [scan, bon] }]]);
  const fiches = new Map([['S', fiche('S', scan.nom, { modifie: scan.modifie })], ['R', fiche('R', bon.nom, { modifie: bon.modifie })]]);
  const l = D.retirerDoublons(lus, fiches);
  assert.deepEqual(l.map((x) => [x.fichier, x.doublon_de.nom, x.statut]), [['scan.pdf', bon.nom, 'doublon']]);
  assert.deepEqual(lus.get('d').fichiers.map((f) => f.id), ['R']);
});

test('sans signe d’origine commune : « doublon possible », signalé mais jamais retiré (deux nuits Ibis identiques)', () => {
  const n1 = fic('I1', 'Ibis Lyon facture chambre.pdf', 'FCI/Frais', '2026-03-11T08:00:00Z');
  const n2 = fic('I2', 'Ibis Lyon facture chambre 2.pdf', 'FCI/Frais', '2026-03-11T09:00:00Z');
  const fi = (f) => fiche(f.id, f.nom, { modifie: f.modifie, fournisseur: 'Ibis', montant_centimes: 8900, periode: '2026-03', bien: 'fci:frais' });
  const lus = new Map([['FCI/Frais', { fichiers: [n1, n2] }]]);
  const l = D.retirerDoublons(lus, new Map([['I1', fi(n1)], ['I2', fi(n2)]]));
  assert.deepEqual(l.map((x) => [x.fichier, x.statut]), [['Ibis Lyon facture chambre 2.pdf', 'doublon possible']]);
  assert.equal(lus.get('FCI/Frais').fichiers.length, 2, 'les deux justificatifs restent comptés');
  // même contenu (empreinte OneDrive) ou même n° de facture dans les deux noms : retiré
  const lus2 = new Map([['FCI/Frais', { fichiers: [{ ...n1, empreinte: 'h1' }, { ...n2, empreinte: 'h1' }] }]]);
  assert.equal(D.retirerDoublons(lus2, new Map([['I1', fi(n1)], ['I2', fi(n2)]]))[0].signe, 'meme contenu');
  assert.equal(lus2.get('FCI/Frais').fichiers.length, 1);
  assert.equal(D.origineCommune({ nom: 'Facture 10613.pdf' }, { nom: 'EDF facture n° 10613 copie.pdf' }), 'meme numero');
  assert.equal(D.origineCommune({ nom: 'Facture 1840,00.pdf' }, { nom: 'Note 1840,00.pdf' }), null);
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
  // période trimestrielle ou annuelle : le jour est exigé dans les deux noms
  assert.equal(D.memePiece(fiche('A', 'tf.pdf', { periode: '2026' }), fiche('B', '2026-09-15 - DGFiP - Taxe foncière - 45,12 EUR - Arles.pdf', { periode: '2026' })), null);
  assert.equal(D.memePiece(fiche('A', 'tf 15-09-2026.pdf', { periode: '2026' }), fiche('B', '2026-09-15 - DGFiP - Taxe foncière - 45,12 EUR - Arles.pdf', { periode: '2026' })), 'jour');
  // un fichier déjà tranché par Franck n'est jamais déclaré doublon
  const fiches = new Map([['A', a], ['B', fiche('B', 'y.pdf', { modifie: '2026-11-20T00:00:00Z' })]]);
  assert.deepEqual([...D.doublonsParFiche(fiches, { 'fic|B': 'arles|edf' }).entries()].map(([id, d]) => [id, d.de]), [['A', 'B']], 'la pièce classée par Franck est gardée, l’autre est le doublon')
  assert.equal(D.doublonsParFiche(fiches, {}).size, 1);
});

test('sociétés : même société dans deux groupes (fci:frais, fci:juridique) = même entité ; FCI et Chelsy jamais mêlés', () => {
  const a = fiche('A', 'a.pdf', { bien: 'fci:frais' }), b = fiche('B', 'b.pdf', { bien: 'fci:juridique', modifie: '2026-11-20T00:00:00Z' });
  assert.equal(D.memePiece(a, b), 'periode');
  assert.equal(D.memePiece(a, { ...b, bien: 'chelsy:frais' }), null);
});

test('nom unique « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité » : entité en dernier, montant omis s’il est inconnu', () => {
  assert.equal(N.nomRange({ date: '2026-11-14', emetteur: 'EDF', type: 'Facture électricité', montant: 45.12, entite: 'Arles', ext: '.pdf' }), '2026-11-14 - EDF - Facture électricité - 45,12 EUR - Arles.pdf');
  assert.equal(N.nomRange({ date: { an: 2026, mois: 3, jour: 5 }, emetteur: 'Fideliance', type: 'Honoraires', montant: '1 840,00 €', entite: 'FCI' }), '2026-03-05 - Fideliance - Honoraires - 1 840,00 EUR - FCI');
  assert.equal(N.nomRange({ date: '2026-11-14', emetteur: 'OpenAI', type: 'ChatGPT', montant: '$20.00', entite: 'FCI' }), '2026-11-14 - OpenAI - ChatGPT - 20,00 USD - FCI', 'la devise est gardée');
  assert.equal(N.lireNomRange('2026-11-14 - OpenAI - ChatGPT - 20,00 USD - FCI.pdf', ['FCI']).devise, 'USD');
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
  assert.deepEqual(montantsDuNom('2026-03-05 - Fideliance - Honoraires - 1 840,00 EUR - FCI.pdf'), [184000]);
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
  assert.equal(R.sourcesDuRobot({ sources: ['{ONEDRIVE}/00 - claude/à classer'.normalize('NFD')] }, commun.dossierArrivee).length, 1, 'accents NFD et casse indifférents');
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

// Contre-relecture du 06/12 : seuls « même contenu » retire ; même n° ou « mail et main » = « doublon possible », compté deux fois
const uber = (id, nom, extra = {}) => fiche(id, nom, { fournisseur: 'Uber', montant_centimes: 1240, bien: 'fci:frais', ...extra });
const essai = (a, b, fa = {}, fb = {}) => {
  const f1 = { ...fic('U1', a, 'FCI/Frais', '2026-11-14T08:00:00Z'), ...fa }, f2 = { ...fic('U2', b, 'FCI/Frais', '2026-11-15T08:00:00Z'), ...fb };
  const lus = new Map([['x', { fichiers: [f1, f2] }]]);
  const l = D.retirerDoublons(lus, new Map([['U1', uber('U1', a, { modifie: f1.modifie, dossier: f1.dossier, ...fa })], ['U2', uber('U2', b, { modifie: f2.modifie, dossier: f2.dossier, ...fb })]]));
  return { l, restants: lus.get('x').fichiers.length };
};
test('jamais retirés sans même contenu : Uber_20251114 et sa copie (1), n° client Uber, n° de réservation, boîte + « Uber receipt »', () => {
  for (const [a, b, fa, fb] of [
    ['Uber_20251114.pdf', 'Uber_20251114 (1).pdf'],
    ['Uber receipt FR123456789 a.pdf', 'Uber receipt FR123456789 b.pdf'],
    ['Hôtel Ibis réservation 48213377 nuit 1.pdf', 'Hôtel Ibis réservation 48213377 nuit 2.pdf'],
    ['2026-11-14 - Uber - Reçu - 12,40 EUR - FCI.pdf', 'Uber receipt.pdf', { dossier: '02 - Activités Professionnelles/Pièces jointes reçues/2026-11' }, {}]
  ]) {
    const { l, restants } = essai(a, b, fa, fb);
    assert.equal(restants, 2, `${a} / ${b} : les deux restent comptés`);
    assert.deepEqual(l.map((x) => x.statut), ['doublon possible'], `${a} / ${b}`);
  }
  assert.deepEqual([...D.numeros('Uber_20251114.pdf'), ...D.numeros('Uber receipt FR123456789 a.pdf'), ...D.numeros('Hôtel Ibis réservation 48213377 nuit 1.pdf'), ...D.numeros('facture_20261114.pdf')], []);
  assert.deepEqual([...D.numeros('Facture n° FA2026-001.pdf')], ['FA2026-001']);
  // même n° de facture lu : signalé seulement ; n° présent sur plus de 2 pièces du fournisseur (n° client) : pas un signe
  const n = essai('Uber facture 778899.pdf', 'Uber facture 778899 copie.pdf');
  assert.deepEqual([n.restants, n.l[0].signe], [2, 'meme numero']);
  // « mail et main » seulement si le jour est lisible dans les deux noms ; le nom « AAAA-MM-JJ - » seul n'est pas « venu de la boîte »
  const m = essai('2026-11-14 - Uber - Reçu - 12,40 EUR - FCI.pdf', 'Uber 14-11-2026.pdf', { dossier: 'X/Pièces jointes reçues/2026-11' }, {});
  assert.deepEqual([m.restants, m.l[0].signe, m.l[0].statut], [2, 'mail et main', 'doublon possible']);
  assert.equal(essai('2026-11-14 - Uber - Reçu - 12,40 EUR - FCI.pdf', 'Uber 14-11-2026.pdf').l[0].signe, undefined);
});
test('même quickXorHash → retiré (compté une fois), l’autre signalé « doublon »', () => {
  const { l, restants } = essai('Uber_20251114.pdf', 'Uber_20251114 (1).pdf', { empreinte: 'QX==' }, { empreinte: 'QX==' });
  assert.equal(restants, 1);
  assert.deepEqual([l[0].statut, l[0].signe], ['doublon', 'meme contenu']);
});
test('n° vu sur plus de 2 pièces du même fournisseur (n° client) : jamais un signe', () => {
  const f = (id, j) => fiche(id, `Free facture 99887766 ${j}-11-2026.pdf`, { fournisseur: 'Free', montant_centimes: 2999 });
  const m = D.doublonsParFiche(new Map([['A', f('A', '01')], ['B', f('B', '02')], ['C', f('C', '20')]]));
  assert.deepEqual([...m].map(([id, d]) => [id, d.signe]), [['B', null]]);
});

test('09/12 : réponse « doublon » de Franck : la question ne revient jamais sur l’autre papier', () => {
  const f = (id, modifie) => ({ id, nom: `${id}.pdf`, bien: 'lmnp:x', fournisseur: 'EDF', montant_centimes: 5000, date_piece: '2026-03-10', type_doc: 'facture', confiance: 0.99, modifie });
  const fiches = new Map([['A', f('A', '2026-03-11')], ['B', f('B', '2026-03-12')]]);
  assert.deepEqual([...D.doublonsParFiche(fiches, {}).keys()], ['B']);
  assert.deepEqual([...D.doublonsParFiche(fiches, { 'fic|B': 'doublon' }).keys()], [], 'B dit doublon : A gardé, plus de question');
  assert.deepEqual([...D.doublonsParFiche(fiches, { 'fic|B': 'lehavre|facture' }).keys()], ['A'], 'B classé dans une case : B gardé (règle d’avant)');
});
