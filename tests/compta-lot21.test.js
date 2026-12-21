// Lot 21 (étape 6, 21/12/2026, demande du coordinateur) : tests écrits AVANT le code. Données fictives.
// 1. « contrat » : un avis d'échéance (assurance, contrat) qui imprime sa référence de contrat, sa période et ses mensualités
//    se relie à TOUTES les lignes de la période dont le libellé porte cette référence (mot entier) au montant d'une mensualité ;
//    une ligne visée par deux contrats n'est reliée à aucun ; les champs ne sont gardés que s'ils sont écrits dans le texte gardé.
// 2. alias de libellé SOURCÉ (config/classement.json › libellesVendeurs : source obligatoire) ; vendeur de plusieurs mots.
// 3. dates imprimées JJ-MM-AA, JJ/MM/AA, JJ.MM.AA (jour et mois sur 2 chiffres) et jour ou mois sur 1 chiffre avec l'année
//    sur 4 chiffres (« 5/11/2025 ») ; jamais un chiffre collé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { joindre, VERSION_JOINDRE, libellesVendeurs } from '../compta/preuves/joindre.js';
import { jugerLignes } from '../compta/preuves/verdicts.js';
import { noterPieces, CLE_TEXTE, dateDansTexte, contratControle } from '../api/_compta_base.js';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece } from '../api/_verite.js';

const L = (id, date, montant, libelle) => ({ id, compte: 'banque1', date, montant, libelle, regle: 'r', type: 'piece' });
const C = (cle, x = {}) => ({ cle, domaine: 'lmnp', type: 'assurance', vendeur: 'Assureur Essai', date: '2025-05-20', montant: 19032, montant_verifie: true,
  ref_contrat: '1234567890', periode_du: '2025-06-08', periode_au: '2026-06-07', mensualites: [1586, 1588], ...x });
const lib = (m) => `PRLV SEPA ASSURANCE ESSAI ${m} COTISATION DU CONTRAT ASSUR 1234567890 REF.CLIENT:99`;

test('version des liens : joindre-6', () => assert.equal(VERSION_JOINDRE, 'joindre-6'));

test('contrat : toutes les lignes de la période, au montant d’une mensualité, avec la référence du contrat', () => {
  const ls = [L('mai', '2025-05-09', -1459, lib('05')), L('juin', '2025-06-10', -1586, lib('06')), L('juil', '2025-07-14', -1588, lib('07')),
    L('dec', '2025-12-08', -1588, lib('12')), L('autre', '2025-08-08', -1588, 'PRLV SEPA ASSURANCE ESSAI COTISATION DU CONTRAT 99999')];
  const r = joindre([C('c')], ls)[0];
  assert.equal(r.regle, 'contrat');
  assert.deepEqual(r.lignes, ['juin', 'juil', 'dec']);
  assert.equal(r.ligne, 'juin');
  // la référence est un mot entier : 12345678901 n'est pas 1234567890
  assert.equal(joindre([C('c')], [L('x', '2025-06-10', -1586, 'PRLV 12345678901')])[0].ligne, null);
});

test('contrat : sans ligne, ou ligne visée par deux contrats → aucun lien, avec la raison', () => {
  const r = joindre([C('c')], [L('x', '2025-06-10', -9999, lib('06'))])[0];
  assert.equal(r.ligne, null);
  assert.match(r.raison, /contrat 1234567890 : aucune ligne/);
  const deux = joindre([C('a'), C('b', { date: '2025-05-21' })], [L('juin', '2025-06-10', -1586, lib('06'))]);
  assert.deepEqual(deux.map((x) => x.ligne), [null, null]);
  assert.match(deux[0].raison, /plusieurs contrats/);
});

test('contrat : ligne déjà prise par une autre règle jamais reprise ; pièce sans champs complets suit les règles ordinaires', () => {
  const p = C('c', { periode_au: null });
  const r = joindre([p], [L('juin', '2025-06-10', -1586, lib('06'))])[0];
  assert.notEqual(r.regle, 'contrat');
});

test('verdicts : chaque ligne d’un contrat relié est « reliee »', () => {
  const ls = [L('juin', '2025-06-10', -1586, lib('06')), L('juil', '2025-07-14', -1588, lib('07'))];
  const p = C('c'), liens = joindre([p], ls);
  const v = jugerLignes(ls, liens, [p]);
  assert.deepEqual(v.verdicts.map((x) => x.verdict), ['reliee', 'reliee']);
  assert.deepEqual(v.verdicts[1].pieces, ['c']);
});

test('noter_pieces : référence, période et mensualités gardées seulement si écrites dans le texte gardé', async () => {
  const SHA = '7'.repeat(64);
  const d = depotMemoire([]);
  d.etat.set('pieces-liste:lmnp:2025', { fichiers: [{ id: 'P7', nom: 'avis.pdf', dossier: 'X/BienB/2025', modifie: '2025-06-01T10:00:00Z', bien: 'bienb' }], docs: {}, biens: [{ id: 'bienb', nom: 'Bien B' }] });
  d.etat.set(clePiece(SHA), { noms: ['avis.pdf'], fichiers: { P7: '2025-06-01T10:00:00Z' }, texte: false, montants: [] });
  d.etat.set(CLE_TEXTE + SHA, { texte: 'ASSUREUR ESSAI avis d’échéance du 20/05/2025 contrat n° 1234567890 période du 08/06/2025 au 07/06/2026 cotisation annuelle 190,32 € mensualités 15,86 € puis 15,88 €', origine: 'pdf', complet: true });
  const o = { depot: d, porte: async () => ({ ok: true }), maintenant: () => '2025-12-20T10:00:00.000Z' };
  const f = (x) => ({ type: 'assurance', vendeur: 'Assureur Essai', date: '2025-05-20', montant: '190,32', preuve: 'Avis d’échéance lu', ...x });
  await noterPieces({ domaine: 'lmnp', an: 2025, id: 'P7', empreinte: SHA, pieces: [f({ ref_contrat: '1234567890', periode_du: '2025-06-08', periode_au: '2026-06-07', mensualites: ['15,86', '15,88'] })] }, o);
  let p = d.etat.get('base-pieces:lmnp:2025:P7').pieces[0];
  assert.deepEqual([p.ref_contrat, p.periode_du, p.periode_au, p.mensualites], ['1234567890', '2025-06-08', '2026-06-07', [1586, 1588]]);
  // une valeur absente du texte : tout le contrat est refusé (null), jamais deviné
  for (const x of [{ ref_contrat: '1234567891' }, { periode_au: '2026-06-08' }, { mensualites: ['15,86', '15,99'] }, { ref_contrat: '12' }]) {
    await noterPieces({ domaine: 'lmnp', an: 2025, id: 'P7', empreinte: SHA, pieces: [f({ ref_contrat: '1234567890', periode_du: '2025-06-08', periode_au: '2026-06-07', mensualites: ['15,86', '15,88'], ...x })] }, o);
    p = d.etat.get('base-pieces:lmnp:2025:P7').pieces[0];
    assert.deepEqual([p.ref_contrat, p.periode_du, p.periode_au, p.mensualites], [null, null, null, null], JSON.stringify(x));
  }
});

test('alias : source obligatoire (config et lecture) ; vendeur de plusieurs mots', () => {
  const cfg = createRequire(import.meta.url)('../config/classement.json').libellesVendeurs;
  for (const a of cfg) assert.ok(typeof a.source === 'string' && a.source.length >= 20, `source manquante : ${a.vendeur}`);
  assert.equal(libellesVendeurs([{ vendeur: 'gerant essai', libelle: ['sdc 12'] }]).length, 0);
  const alias = [{ vendeur: 'Gérant Essai', libelle: ['sdc 12'], source: 'appel de fonds « Titulaire : SDC 12 RUE ESSAI »' }];
  const ls = [L('l1', '2025-01-15', -149414, 'Prlv Sdc 12 R. Du Port | 00EVEN')];
  const r = joindre([{ cle: 'p', type: 'appel-fonds', vendeur: 'GERANT ESSAI', date: '2025-01-02', montant: 149414, montant_verifie: true }], ls, { alias })[0];
  assert.deepEqual([r.ligne, r.regle], ['l1', 'unique']);
  // un seul des deux mots du vendeur ne suffit pas
  assert.equal(joindre([{ cle: 'p', type: 'appel-fonds', vendeur: 'Essai Immobilier', date: '2025-01-02', montant: 149414, montant_verifie: true }], ls, { alias })[0].ligne, null);
});

test('dates imprimées sur 2 chiffres d’année, jour sur 1 chiffre', () => {
  assert.equal(dateDansTexte('2025-08-24', 'ITAM 64,76 24-08-25 10:12'), true);
  assert.equal(dateDansTexte('2025-09-30', 'ASF 7,30 le 30/09/25'), true);
  assert.equal(dateDansTexte('2025-09-30', 'ASF 30.09.25'), true);
  assert.equal(dateDansTexte('2025-11-05', 'BRICORAMA 12,00 5/11/2025'), true);
  assert.equal(dateDansTexte('2025-08-24', 'date 24-08-2025'), true);
  // jamais un chiffre collé, ni une autre année
  assert.equal(dateDansTexte('2025-08-24', 'ref 124-08-25'), false);
  assert.equal(dateDansTexte('2025-08-24', 'ref 24-08-251'), false);
  assert.equal(dateDansTexte('2025-08-24', '24-08-24'), false);
  assert.equal(dateDansTexte('2025-11-05', '15/11/2025'), false);
  assert.equal(dateDansTexte('2025-11-05', '5/11/25'), false);
});

test('relecture 1 : référence courte sans le vendeur, période trop longue, alias numérique en mot entier, bornes', () => {
  // référence de 5 chiffres dans le libellé d'un autre vendeur : aucun lien
  assert.equal(joindre([C('c', { ref_contrat: '48213' })], [L('x', '2025-06-10', -1586, 'PRLV SEPA FREE MOBILE FACTURE 48213')])[0].ligne, null);
  assert.equal(joindre([C('c', { ref_contrat: '48213' })], [L('x', '2025-06-10', -1586, 'PRLV ASSUREUR ESSAI 48213')])[0].ligne, 'x');
  // période de plus de 366 jours : refusée
  assert.match(joindre([C('c', { periode_du: '2020-01-01' })], [L('juin', '2025-06-10', -1586, lib('06'))])[0].raison, /366 jours/);
  // fenêtre (relecture 4) : seulement dans la période imprimée, début et fin compris ; la veille du début jamais
  const b = joindre([C('c')], [L('a', '2025-06-08', -1586, lib('a')), L('b', '2025-06-07', -1586, lib('b')), L('z', '2026-06-07', -1586, lib('z')), L('y', '2026-06-08', -1586, lib('y'))])[0];
  assert.deepEqual(b.lignes, ['a', 'z']);
  // pièce OCR : règle contrat+ocr, toutes les lignes
  const o = joindre([C('c', { montant_verifie: false, montant_ocr: true })], [L('juin', '2025-06-10', -1586, lib('06')), L('juil', '2025-07-14', -1588, lib('07'))])[0];
  assert.deepEqual([o.regle, o.lignes], ['contrat+ocr', ['juin', 'juil']]);
  // alias « sdc 12 » : jamais « sdc 123 »
  const alias = [{ vendeur: 'Gérant Essai', libelle: ['sdc 12'], source: 'appel de fonds « Titulaire : SDC 12 RUE ESSAI »' }];
  assert.equal(joindre([{ cle: 'p', type: 'appel-fonds', vendeur: 'GERANT ESSAI', date: '2025-01-02', montant: 149414, montant_verifie: true }], [L('l', '2025-01-15', -149414, 'Prlv Sdc 123 R. Du Port')], { alias })[0].ligne, null);
  // date dans une référence : refusée
  assert.equal(dateDansTexte('2025-08-24', 'N° FA-24-08-25-0012'), false);
  assert.equal(dateDansTexte('2025-08-24', 'v 24.08.25.3'), false);
});

test('relecture 2 : lignes au-delà de l’avis (trop de lignes ou somme > pièce) → ambigu ; période > 366 jours refusée à noter_pieces', () => {
  const ls = Array.from({ length: 13 }, (_, i) => L(`l${i}`, `2025-${String(6 + Math.floor(i / 2)).padStart(2, '0')}-${i % 2 ? '20' : '10'}`, -1588, lib(i)));
  assert.match(joindre([C('c')], ls)[0].raison, /ambigu : contrat/);
  assert.match(joindre([C('c', { montant: 3000 })], ls.slice(0, 2))[0].raison, /ambigu : contrat/);
  assert.equal(dateDansTexte('2025-08-24', 'FA-24-08-25 total'), false);
});

test('relecture 2 : contratControle refuse une période de plus de 366 jours ou inversée', () => {
  const t = 'contrat 1234567890 du 01/01/2024 au 07/06/2026 et du 08/06/2025 15,86';
  assert.equal(contratControle({ ref_contrat: '1234567890', periode_du: '2024-01-01', periode_au: '2026-06-07', mensualites: ['15,86'] }, t).ref_contrat, null);
  assert.equal(contratControle({ ref_contrat: '1234567890', periode_du: '2026-06-07', periode_au: '2025-06-08', mensualites: ['15,86'] }, t).ref_contrat, null);
  assert.equal(contratControle({ ref_contrat: '1234567890', periode_du: '2025-06-08', periode_au: '2026-06-07', mensualites: ['15,86'] }, t).ref_contrat, '1234567890');
});

test('relecture 3 : un avoir (montant négatif) ne prouve jamais des débits par la règle contrat', () => {
  const r = joindre([C('c', { type: 'avoir', montant: -5000 })], [L('juin', '2025-06-10', -1586, lib('06'))])[0];
  assert.equal(r.ligne, null);
  const t = 'contrat 1234567890 du 08/06/2025 au 07/06/2026 15,86';
  assert.equal(contratControle({ type: 'avoir', montant: '-15,86', ref_contrat: '1234567890', periode_du: '2025-06-08', periode_au: '2026-06-07', mensualites: ['15,86'] }, t).ref_contrat, null);
});

test('relecture 5 : deux lignes dans le même mois du calendrier → ambigu', () => {
  const r = joindre([C('c')], [L('a', '2025-06-10', -1586, lib('a')), L('c', '2025-06-20', -1586, lib('c')), L('d', '2025-07-10', -1588, lib('d'))])[0];
  assert.equal(r.ligne, null);
  assert.match(r.raison, /même mois/);
});
