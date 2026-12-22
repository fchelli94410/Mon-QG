// 08/12 (n° 1, COL2) : fiches écrites par Claude après lecture de la pièce (pieces_a_lire, noter_fiche_lue)
import test from 'node:test';
import assert from 'node:assert/strict';
import { piecesALire, noterFicheLue, CLE_LU_PAR_CLAUDE } from '../api/_compta_pieces_claude.js';
import { depotMemoire } from '../api/_pieces.js';
import { clePiece } from '../api/_verite.js';
import { OUTILS } from '../api/_outils_notes.js';

const SHA = 'a'.repeat(64), SHA2 = 'b'.repeat(64);
const liste = {
  fichiers: [
    { id: 'F1', nom: '2026-03-02 - EDF facture.pdf', dossier: 'LMNP/Arles/2026', modifie: '2026-03-02T10:00:00Z', bien: 'arles' },
    { id: 'F2', nom: 'scan.pdf', dossier: 'LMNP/Arles/2026', modifie: '2026-03-03T10:00:00Z', bien: 'arles' },
    { id: 'F3', nom: 'carte identite locataire.pdf', dossier: 'LMNP/Arles/Locataires', modifie: '2026-01-01T10:00:00Z', bien: 'arles' },
    { id: 'F4', nom: 'note.txt', dossier: 'LMNP/Arles/2026', modifie: '2026-01-01T10:00:00Z', bien: 'arles' },
    { id: 'F5', nom: 'deja.pdf', dossier: 'LMNP/Arles/2026', modifie: '2026-01-01T10:00:00Z', bien: 'arles' }
  ],
  docs: { arles: [{ id: 'edf', nom: 'Facture électricité', freq: 'mensuel' }, { id: 'acte', nom: 'Acte', freq: 'unique' }] },
  biens: [{ id: 'arles', nom: 'Arles' }, { id: 'lyon', nom: 'Lyon' }]
};
const depot = () => {
  const d = depotMemoire([{ id: 'F5', nom: 'deja.pdf', source: 'franck', type_doc: 'edf', confiance: 1, modifie: '2026-01-01T10:00:00Z', bien: 'arles' }]);
  d.etat.set('pieces-liste:lmnp:2026', liste);
  return d;
};
const etat = (m) => ({ etatLire: async (k) => m[k] || {} });
const lue = { [clePiece(SHA)]: { noms: ['2026-03-02 - EDF facture.pdf'], fichiers: { F1: '2026-03-02T10:00:00Z' }, texte: true, montants: [8450, 1200] }, [clePiece(SHA2)]: { noms: ['scan.pdf'], fichiers: { F2: '2026-03-03T10:00:00Z' }, texte: false, montants: [] }, [clePiece('d'.repeat(64))]: { noms: ['scan.pdf'], fichiers: { AUTRE: null }, texte: false, montants: [] }, [clePiece('e'.repeat(64))]: { noms: ['2026-03-02 - EDF facture.pdf'], fichiers: { F1: '2026-05-01T10:00:00Z' }, texte: true, montants: [8450] } };
const ok = { domaine: 'lmnp', an: 2026, id: 'F1', empreinte: SHA, type_doc: 'edf', periode: '2026-02', montant: 84.5, fournisseur: 'EDF', bien: 'arles', confiance: 0.95, preuve: 'Facture EDF période février 2026, total 84,50 €' };
const sansPorte = { porte: async () => ({ ok: true }) };

test('pieces_a_lire : sans fiche, avec chemin et cases ; jamais locataire, format non lisible ni fiche de l’utilisateur', async () => {
  const r = await piecesALire({ domaine: 'lmnp', an: 2026 }, depot());
  assert.deepEqual(r.fichiers.map((f) => f.id).sort(), ['F1', 'F2']);
  assert.equal(r.fichiers.find((f) => f.id === 'F1').chemin, 'LMNP/Arles/2026/2026-03-02 - EDF facture.pdf');
  assert.equal(r.fichiers[0].cases.length, 2);
});

test('pieces_a_lire : liste pas encore faite par le robot de nuit : faite à la demande, une fois ; jamais pour une année ou un outil illisible (22/12/2026)', async () => {
  const d = depot(), faits = /** @type {any[]} */ ([]), faire = async (/** @type {string} */ dom, /** @type {number} */ an) => { faits.push([dom, an]); d.etat.set(`pieces-liste:${dom}:${an}`, { ...liste, fichiers: liste.fichiers.slice(0, 1) }); };
  assert.deepEqual((await piecesALire({ domaine: 'chelsy', an: 2025 }, d, faire)).fichiers.map((/** @type {any} */ f) => f.id), ['F1']);
  await piecesALire({ domaine: 'chelsy', an: 2025 }, d, faire);
  assert.match(String((await piecesALire({ domaine: 'zzz', an: 2025 }, d, faire)).erreur), /outil inconnu/);
  assert.match(String((await piecesALire({ domaine: 'chelsy', an: 1900 }, d, faire)).erreur), /pas encore faite/);
  assert.deepEqual(faits, [['chelsy', 2025]]);
});

test('noter_fiche_lue : fiche écrite, relue, sûre à l’écran, trace gardée', async () => {
  const d = depot();
  const r = await noterFicheLue(ok, { depot: d, etat: etat(lue), ...sansPorte });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.etat_ecran, 'fiche');
  const l = d.lignes.get('F1');
  assert.equal(l.source, 'contenu'); assert.equal(l.montant_centimes, 8450); assert.equal(l.periode, '2026-02'); assert.equal(l.erreur, null);
  assert.equal(l.modifie, '2026-03-02T10:00:00Z'); assert.equal(l.date_piece, '2026-03-02');
  assert.ok(d.etat.get(CLE_LU_PAR_CLAUDE + 'F1').preuve);
  assert.equal((await piecesALire({ domaine: 'lmnp', an: 2026 }, d)).fichiers.some((f) => f.id === 'F1'), false);
});

test('refus : pièce pas lue, empreinte d’une autre pièce, montant absent du texte, case ou bien inconnu, sans preuve', async () => {
  const d = depot(), o = { depot: d, etat: etat(lue), ...sansPorte };
  assert.match((await noterFicheLue({ ...ok, empreinte: 'c'.repeat(64) }, o)).erreur, /inconnue/);
  assert.match((await noterFicheLue({ ...ok, empreinte: SHA2 }, o)).erreur, /pas de/);
  assert.match((await noterFicheLue({ ...ok, montant: 99 }, o)).erreur, /absent du texte/);
  assert.match((await noterFicheLue({ ...ok, type_doc: 'loyer' }, o)).erreur, /case inconnue/);
  assert.match((await noterFicheLue({ ...ok, bien: 'paris' }, o)).erreur, /bien inconnu/);
  assert.match((await noterFicheLue({ ...ok, periode: 'février' }, o)).erreur, /période illisible/);
  assert.match((await noterFicheLue({ ...ok, preuve: '' }, o)).erreur, /preuve/);
  assert.match((await noterFicheLue({ ...ok, id: 'F2', empreinte: 'd'.repeat(64) }, o)).erreur, /ne vient pas de ce fichier/);
  assert.match((await noterFicheLue({ ...ok, empreinte: 'e'.repeat(64) }, o)).erreur, /fichier changé/);
  assert.equal(d.lignes.has('F1'), false);
});

test('sans période pour un document mensuel : jamais « sûre » ; sans case : « hors liste » (D44), jamais « fiche »', async () => {
  const d = depot(), o = { depot: d, etat: etat(lue), ...sansPorte };
  assert.equal((await noterFicheLue({ ...ok, periode: null }, o)).etat_ecran, 'à vérifier');
  assert.equal((await noterFicheLue({ ...ok, type_doc: null }, o)).etat_ecran, 'hors liste');
  assert.equal((await noterFicheLue({ ...ok, type_doc: null, confiance: 0.6 }, o)).etat_ecran, 'à vérifier', 'lecture douteuse sans case : reste à vérifier');
  assert.equal((await noterFicheLue({ ...ok, type_doc: 'acte', periode: null }, o)).etat_ecran, 'fiche');
});

test('refus : locataire, fiche de l’utilisateur, fichier hors liste', async () => {
  const d = depot(), o = { depot: d, etat: etat(lue), ...sansPorte };
  assert.match((await noterFicheLue({ ...ok, id: 'F3' }, o)).erreur, /locataire/);
  assert.match((await noterFicheLue({ ...ok, id: 'F5' }, o)).erreur, /à la main/);
  assert.match((await noterFicheLue({ ...ok, id: 'ZZ' }, o)).erreur, /hors de la liste/);
  assert.equal(d.lignes.get('F5').source, 'franck');
});

test('scan lu à l’œil : montant accepté, confiance basse = reste « à vérifier »', async () => {
  const d = depot();
  const r = await noterFicheLue({ ...ok, id: 'F2', empreinte: SHA2, montant: 12, confiance: 0.6 }, { depot: d, etat: etat(lue), ...sansPorte });
  assert.equal(r.ok, true); assert.equal(r.etat_ecran, 'à vérifier');
});

test('porte d’écriture fermée = rien écrit', async () => {
  const d = depot();
  await assert.rejects(noterFicheLue(ok, { depot: d, etat: etat(lue), porte: async () => { throw new Error('sauvegarde trop vieille'); } }));
  assert.equal(d.lignes.has('F1'), false);
});

test('outils MCP : pieces_a_lire en lecture seule, noter_fiche_lue en écriture non destructrice', () => {
  assert.equal(OUTILS.find((x) => x.name === 'pieces_a_lire').annotations.readOnlyHint, true);
  const n = OUTILS.find((x) => x.name === 'noter_fiche_lue');
  assert.equal(n.annotations.destructiveHint, false);
  assert.deepEqual(n.inputSchema.required, ['id', 'confiance', 'preuve']); // 09/12 (D50) : empreinte obligatoire sauf « illisible » (contrôlée par noterFicheLue)
});

test('chaîne réelle : réponse de lire_piece_jointe → piece_lue (empreintesDe, fusionPiece) → noter_fiche_lue accepte CE fichier seulement', async () => {
  const { empreintesDe, fusionPiece } = await import('../api/_verite.js');
  const r = { nom: '2026-03-02 - EDF facture.pdf', empreinte: SHA, onedrive_id: 'F1', modifie: '2026-03-02T10:00:00Z', _texte: true, _montants: [8450] };
  const [x] = empreintesDe(r);
  const gardee = fusionPiece(null, x, '2026-12-08T23:00:00Z');
  assert.deepEqual(gardee.fichiers, { F1: '2026-03-02T10:00:00Z' });
  const d = depot(), o = { depot: d, etat: etat({ [clePiece(SHA)]: gardee }), ...sansPorte };
  assert.equal((await noterFicheLue(ok, o)).ok, true);
  const ancienne = fusionPiece({ noms: ['vieux.pdf'] }, empreintesDe({ ...r, onedrive_id: undefined })[0], 'x');
  assert.equal(ancienne.fichiers, undefined, 'lecture sans identifiant : aucun fichier rattaché');
});

test('09/12 : la base rend lu_le en « +00:00 » : fiche quand même relue (plus de faux « non relue »)', async () => {
  const d = depot(), ecrire = d.ecrire.bind(d);
  d.ecrire = async (l) => ecrire(l.map((x) => ({ ...x, lu_le: String(x.lu_le).replace('Z', '+00:00') })));
  const r = await noterFicheLue(ok, { depot: d, etat: etat(lue), ...sansPorte, maintenant: () => '2026-12-09T01:00:00.000Z' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(d.etat.get(CLE_LU_PAR_CLAUDE + 'F1'));
});

test('D50 (09/12) : pièce illisible ou pas une pièce comptable : notée avec sa raison, comptée à part, sans empreinte ; refus clairs', async () => {
  const d = depot(), o = { depot: d, etat: etat(lue), ...sansPorte };
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F2', illisible: 'pas une pièce comptable : logo', confiance: 0, preuve: 'image : logo seul, sans date ni montant' }, o)).erreur, /lis d’abord/);
  const r = await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F2', empreinte: SHA2, illisible: 'pas une pièce comptable : logo', confiance: 0, preuve: 'image : logo seul, sans date ni montant' }, o);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.etat_ecran, 'illisible');
  const l = d.lignes.get('F2');
  assert.equal(l.erreur, 'illisible : pas une pièce comptable : logo'); assert.equal(l.montant_centimes, null); assert.equal(l.type_doc, null);
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F2', illisible: 'flou', confiance: 0, preuve: 'image floue partout' }, o)).erreur, /trop courte/);
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F2', illisible: 'trop gros pour la lecture', confiance: 0, preuve: 'fichier de 17 Mo' }, o)).erreur, /relu/);
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F5', illisible: 'pas une pièce comptable : logo', confiance: 0, preuve: 'image : logo seul' }, o)).erreur, /à la main/);
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F3', illisible: 'pas une pièce comptable : identité', confiance: 0, preuve: 'carte identité' }, o)).erreur, /locataire/);
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F1', confiance: 0.9, preuve: 'Facture EDF février 2026' }, o)).erreur, /empreinte|inconnue|pas de/i);
  assert.ok(OUTILS.find((t) => t.name === 'noter_fiche_lue').inputSchema.properties.illisible);
  // sans empreinte : permis seulement après un échec de lecture ; jamais sur une fiche sûre ni une fiche qui attend la voie lente
  const d2 = depot(), o2 = { depot: d2, etat: etat(lue), ...sansPorte };
  d2.lignes.set('F2', { id: 'F2', nom: 'scan.pdf', source: 'contenu', erreur: 'ia indisponible', modifie: '2026-03-03T10:00:00Z' });
  assert.equal((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F2', illisible: 'texte du PDF codé et aucune image', confiance: 0, preuve: 'lire_piece_jointe sans texte ni image' }, o2)).etat_ecran, 'illisible');
  d2.lignes.set('F2', { id: 'F2', nom: 'scan.pdf', source: 'contenu', erreur: 'illisible : texte vide (lecture lente)', modifie: '2026-03-03T10:00:00Z' });
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F2', illisible: 'texte du PDF codé et aucune image', confiance: 0, preuve: 'lire_piece_jointe sans texte' }, o2)).erreur, /lecture lente/);
  assert.equal((await noterFicheLue(ok, o2)).ok, true);
  assert.match((await noterFicheLue({ domaine: 'lmnp', an: 2026, id: 'F1', empreinte: SHA, illisible: 'pas une pièce comptable : logo', confiance: 0, preuve: 'image : logo seul' }, o2)).erreur, /fiche sûre/);
});
