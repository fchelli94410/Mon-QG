// Écran « Pièces » (08/12/2026, « go » de Franck après l'étude d'indexation) : chercher et compter les pièces lues
// (api/_compta_pieces.js, public/lmnp-pieces-recherche.js). Rien deviné : montants lus sur la pièce, « à vérifier » sous le seuil,
// sans fiche compté à part (jamais 0 €), papier de locataire jamais montré, lecture seule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as R from '../api/_compta_pieces.js';
import { depotMemoire } from '../api/_pieces.js';

const fichiers = [
  { id: 'A1', nom: '2026-01-12 - Facture électricité - Bien A.pdf', dossier: 'Immo/Bien A/Charges', bien: 'ba' },
  { id: 'A2', nom: '2026-02-12 - Facture électricité - Bien A.pdf', dossier: 'Immo/Bien A/Charges', bien: 'ba' },
  { id: 'B1', nom: '2026-02-03 - Assurance - Bien B.pdf', dossier: 'Immo/Bien B/Assurance', bien: 'bb' },
  { id: 'B2', nom: 'scan.pdf', dossier: 'Immo/Bien B/Divers', bien: 'bb' },
  { id: 'C1', nom: 'Acte notarié.pdf', dossier: 'Immo/Bien B/Achat', bien: 'bb' },
  { id: 'L1', nom: 'Bail.pdf', dossier: 'Immo/Bien A/Locataires/Dupont', bien: 'ba' }
];
const fiches = [
  { id: 'A1', nom: fichiers[0].nom, fournisseur: 'Électricité Énergie', montant_centimes: 6050, periode: '2026-01', date_piece: '2026-01-12', bien: 'ba', type_doc: 'elec', confiance: 0.95, erreur: null },
  { id: 'A2', nom: fichiers[1].nom, fournisseur: 'Electricite Energie', montant_centimes: 7000, periode: '2026-02', date_piece: null, bien: 'ba', type_doc: 'elec', confiance: 0.9, erreur: null },
  { id: 'B1', nom: fichiers[2].nom, fournisseur: 'Assureur Sûr', montant_centimes: null, periode: '2026', date_piece: '2026-02-03', bien: 'bb', type_doc: 'pno', confiance: 0.5, erreur: null },
  { id: 'B2', nom: 'scan.pdf', erreur: 'ia indisponible (claude 429)' }
];
const liste = { fichiers, biens: [{ id: 'ba', nom: 'Bien A' }, { id: 'bb', nom: 'Bien B' }], docs: { ba: [{ id: 'elec', nom: 'Facture d’électricité' }], bb: [{ id: 'pno', nom: 'Assurance PNO' }] } };
const depot = () => { const d = depotMemoire(fiches); d.etat.set('pieces-liste:lmnp:2026', liste); return d; };
const AUJ = { aujourdhui: '2026-12-08' };

test('pièces : comptes justes (fiche, à vérifier, sans fiche, protégé) et totaux lus sur les pièces seulement', async () => {
  const r = await R.recherchePieces({ domaine: 'lmnp', an: 2026 }, { depot: depot(), ...AUJ });
  assert.deepEqual(r.compte, { suivis: 6, fiche: 2, 'hors liste': 0, 'à vérifier': 1, 'sans fiche': 2, 'protégé': 1, illisible: 0 });
  assert.deepEqual(r.total, { nombre: 3, total_centimes: 13050, sans_montant: 1, a_verifier_nombre: 0, a_verifier_centimes: 0, hors_liste_nombre: 0, hors_liste_centimes: 0 }, 'sans montant lu = pas compté à 0 €, signalé');
  assert.equal(r.incompletFichiers, 2, 'fichiers pas encore lus : totaux incomplets');
  assert.equal(r.lignes.find((l) => l.id === 'B1').etat, 'à vérifier', 'confiance sous le seuil');
  assert.ok(!JSON.stringify(r).includes('Dupont'), 'papier de locataire jamais montré');
  assert.deepEqual(r.sansFiche.map((s) => s.id).sort(), ['B2', 'C1']);
  assert.equal(r.lignes.find((l) => l.id === 'A1').type_nom, 'Facture d’électricité');
  assert.equal(r.lignes.find((l) => l.id === 'A1').bien_nom, 'Bien A');
});

test('pièces : filtres marchand (sans accents ni casse), bien, mois, année, type ; regroupements', async () => {
  const d = depot();
  const elec = await R.recherchePieces({ domaine: 'lmnp', an: 2026, q: 'electricite' }, { depot: d, ...AUJ });
  assert.equal(elec.total.nombre, 2);
  assert.equal(elec.total.total_centimes, 13050);
  const fev = await R.recherchePieces({ domaine: 'lmnp', an: 2026, mois: '2026-02' }, { depot: d, ...AUJ });
  assert.deepEqual(fev.lignes.map((l) => l.id).sort(), ['A2', 'B1'], 'mois = période mensuelle lue, sinon date de la pièce');
  assert.equal(R.moisDe({ periode: '2026-03', date_piece: '2026-05-02' }), '2026-03', 'la période lue passe avant la date du nom');
  assert.equal((await R.recherchePieces({ domaine: 'lmnp', an: 2026, bien: 'bb' }, { depot: d, ...AUJ })).total.nombre, 1);
  assert.equal((await R.recherchePieces({ domaine: 'lmnp', an: 2026, type: 'elec' }, { depot: d, ...AUJ })).total.nombre, 2);
  assert.equal((await R.recherchePieces({ domaine: 'lmnp', an: 2026, mois: '2026' }, { depot: d, ...AUJ })).total.nombre, 3);
  const tout = await R.recherchePieces({ domaine: 'lmnp', an: 2026 }, { depot: d, ...AUJ });
  assert.deepEqual(tout.parMois.map((g) => [g.cle, g.nombre]), [['2026-01', 1], ['2026-02', 2]]);
  assert.deepEqual(tout.choix.mois, ['2026-01', '2026-02']);
});

test('pièces : liste pas encore faite = incomplet (jamais « 0 pièce ») ; outil ou année refusés', async () => {
  const r = await R.recherchePieces({ domaine: 'perso', an: 2026 }, { depot: depot(), ...AUJ });
  assert.equal(r.incomplet, true);
  assert.match(r.message, /pas encore faite/);
  assert.match((await R.recherchePieces({ domaine: 'inconnu' }, { depot: depot(), ...AUJ })).erreur, /outil inconnu/);
  assert.match((await R.recherchePieces({ domaine: 'lmnp', an: 1999 }, { depot: depot(), ...AUJ })).erreur, /hors bornes/);
});

test('pièces : lien OneDrive seulement pour une pièce suivie ; identifiant refusé', async () => {
  const fe = async (u) => ({ ok: true, json: async () => ({ webUrl: 'https://onedrive.example/x?u=' + encodeURIComponent(u) }) });
  assert.match((await R.lienPiece('jeton', 'A1', { depot: depot(), fetch: fe })).url, /^https:\/\/onedrive/);
  assert.deepEqual(await R.lienPiece('jeton', 'ZZZZZ', { depot: depot(), fetch: fe }), { erreur: 'pièce inconnue' });
  assert.deepEqual(await R.lienPiece('jeton', '../x', { depot: depot(), fetch: fe }), { erreur: 'identifiant refusé' });
});

test('pièces : route GET seulement, garde de session, écriture refusée', async () => {
  const rep = () => { const r = { statusCode: 0, corps: null, entetes: {}, setHeader(k, v) { this.entetes[k] = v; }, end() {} }; return r; };
  const send = (res, s, c) => { res.statusCode = s; res.corps = c; };
  const r1 = rep();
  await R.opPieces('pieces-recherche', { method: 'GET', url: '/api/home?op=pieces-recherche&domaine=lmnp&an=2026&q=assur' }, r1, { send, guard: () => true, depot: depot() });
  assert.equal(r1.statusCode, 200);
  assert.equal(r1.corps.total.nombre, 1);
  const r2 = rep();
  await R.opPieces('pieces-recherche', { method: 'POST', url: '/api/home?op=pieces-recherche' }, r2, { send, guard: () => true, depot: depot() });
  assert.equal(r2.statusCode, 405);
  const r3 = rep(); let garde = 0;
  await R.opPieces('pieces-recherche', { method: 'GET', url: '/api/home?op=pieces-recherche' }, r3, { send, guard: () => { garde++; return false; }, depot: depot() });
  assert.equal(garde, 1);
  assert.equal(r3.statusCode, 0, 'sans session : la garde a déjà répondu');
  const r4 = rep();
  await R.opPieces('pieces-ouvrir', { method: 'GET', url: '/api/home?op=pieces-ouvrir&id=A1' }, r4, { send, guard: () => true, jetonServeur: async () => null, depot: depot() });
  assert.equal(r4.statusCode, 503);
});

test('pièces : page (public/lmnp-pieces-recherche.js) montre les nombres reçus, échappe le texte, lie /pieces et Mes comptes', async () => {
  const r = await R.recherchePieces({ domaine: 'lmnp', an: 2026 }, { depot: depot(), ...AUJ });
  r.lignes[0].fournisseur = '<script>alert(1)</script>';
  const ctx = { globalThis: {}, URLSearchParams };
  vm.runInNewContext(readFileSync(new URL('../public/lmnp-pieces-recherche.js', import.meta.url), 'utf8'), ctx);
  const page = ctx.globalThis.QGPieces.html(r);
  assert.match(page, /3 pièces · 130,50/);
  assert.match(page, /1 pièce\(s\) sans montant lu/);
  assert.match(page, /6 fichiers suivis : 2 avec fiche, 1 à vérifier, 2 sans fiche, 1 papiers de locataire/);
  assert.ok(!page.includes('<script>alert'), 'texte échappé');
  assert.match(page, /op=pieces-ouvrir&id=/);
  const inc = ctx.globalThis.QGPieces.html(await R.recherchePieces({ domaine: 'perso', an: 2026 }, { depot: depot(), ...AUJ }));
  assert.match(inc, /pas encore faite/);
  assert.match(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'), /"source": "\/pieces"/);
  assert.match(readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8'), /href="\/pieces"/);
});

test('relecture 08/12 : montant « à vérifier » hors du total sûr ; fichier changé, bien contredit, fiche de Franck', async () => {
  const d = depotMemoire([
    { id: 'X1', type_doc: 'eau', fournisseur: 'Eau', montant_centimes: 1000, periode: '2026-01', bien: 'ba', confiance: 0.95, modifie: '2026-01-01T00:00:00Z', erreur: null },
    { id: 'X2', type_doc: 'eau', fournisseur: 'Eau', montant_centimes: 2000, periode: '2026-02', bien: 'ba', confiance: 0.95, modifie: '2026-01-01T00:00:00Z', erreur: null },
    { id: 'X3', type_doc: 'eau', fournisseur: 'Eau', montant_centimes: 4000, periode: '2026-03', bien: 'bb', confiance: 0.95, erreur: null },
    { id: 'X4', fournisseur: 'Eau', montant_centimes: 8000, periode: '2026-04', bien: 'ba', confiance: 0.2, source: 'franck', erreur: null }
  ]);
  d.etat.set('pieces-liste:lmnp:2026', { fichiers: [
    { id: 'X1', nom: 'a.pdf', bien: 'ba', modifie: '2026-01-01T00:00:00Z' }, { id: 'X2', nom: 'b.pdf', bien: 'ba', modifie: '2026-06-01T00:00:00Z' },
    { id: 'X3', nom: 'c.pdf', bien: 'ba' }, { id: 'X4', nom: 'd.pdf', bien: 'ba' }], biens: [], docs: {} });
  const r = await R.recherchePieces({ domaine: 'lmnp', an: 2026 }, { depot: d, ...AUJ });
  assert.equal(r.total.total_centimes, 9000, 'X1 + X4 (classée par Franck) seulement');
  assert.equal(r.total.a_verifier_nombre, 2);
  assert.equal(r.total.a_verifier_centimes, 6000);
  assert.match(r.lignes.find((l) => l.id === 'X2').a_verifier, /fichier changé/);
  assert.match(r.lignes.find((l) => l.id === 'X3').a_verifier, /bien lu différent/);
  assert.match((await R.recherchePieces({ domaine: 'lmnp', an: '2026x' }, { depot: d, ...AUJ })).erreur, /année refusée/);
});

test('relecture 08/12 (SEC2) : jamais de lien vers un papier de locataire ni une quarantaine', async () => {
  const d = depotMemoire([{ id: 'L1', nom: 'Bail.pdf', dossier: 'Immo/Bien A/Locataires/Dupont', erreur: 'quarantaine : fichier de locataire' }, { id: 'Q1', nom: 'x.pdf', dossier: 'Immo', erreur: 'quarantaine : trop long à lire' }]);
  let appels = 0;
  const fe = async () => { appels++; return { ok: true, json: async () => ({ webUrl: 'https://x' }) }; };
  assert.deepEqual(await R.lienPiece('j', 'L1', { depot: d, fetch: fe }), { erreur: 'pièce protégée' });
  assert.deepEqual(await R.lienPiece('j', 'Q1', { depot: d, fetch: fe }), { erreur: 'pièce protégée' });
  assert.equal(appels, 0, 'OneDrive jamais appelé');
});

test('essai en production 08/12 : dates de modification comparées comme instants ; fichier non lisible ou en double hors du compte ; illisible à part', async () => {
  const d = depotMemoire([{ id: 'M1', type_doc: 'eau', fournisseur: 'Eau', montant_centimes: 100, periode: '2026-01', confiance: 0.9, modifie: '2026-01-01T10:00:00+00:00', erreur: null }, { id: 'I1', erreur: 'illisible : texte vide, lu par le robot GitHub' }]);
  d.etat.set('pieces-liste:lmnp:2026', { fichiers: [{ id: 'M1', nom: 'a.pdf', modifie: '2026-01-01T10:00:00Z' }, { id: 'M1', nom: 'a.pdf' }, { id: 'X', nom: 'tableau.xlsx' }, { id: 'I1', nom: 'scan.pdf' }], biens: [], docs: {} });
  const r = await R.recherchePieces({ domaine: 'lmnp', an: 2026 }, { depot: d, ...AUJ });
  assert.deepEqual(r.compte, { suivis: 2, fiche: 1, 'hors liste': 0, 'à vérifier': 0, 'sans fiche': 0, 'protégé': 0, illisible: 1 });
  assert.equal(r.incompletFichiers, 1, 'un scan illisible rend les totaux incomplets');
  assert.deepEqual(r.sansFiche.map((x) => x.id), ['I1']);
});

test('09/12 (D44) : lue sûrement sans case = « hors liste », hors du total sûr et compté à part ; classée par l’utilisateur = fiche', async () => {
  const d = depotMemoire([
    { id: 'H1', fournisseur: 'Ticket', montant_centimes: 549, periode: '2026-03', bien: 'ba', confiance: 0.9, erreur: null },
    { id: 'H2', type_doc: 'eau', fournisseur: 'Eau', montant_centimes: 1000, periode: '2026-01', bien: 'ba', confiance: 0.9, erreur: null },
    { id: 'H3', fournisseur: 'Contrat', montant_centimes: null, bien: 'ba', confiance: 0.6, erreur: null },
    { id: 'H4', fournisseur: 'Ticket', montant_centimes: 300, bien: 'ba', confiance: 1, source: 'franck', erreur: null }
  ]);
  d.etat.set('pieces-liste:lmnp:2026', { fichiers: [{ id: 'H1', nom: 'a.pdf', bien: 'ba' }, { id: 'H2', nom: 'b.pdf', bien: 'ba' }, { id: 'H3', nom: 'c.pdf', bien: 'ba' }, { id: 'H4', nom: 'd.pdf', bien: 'ba' }], biens: [], docs: {} });
  const r = await R.recherchePieces({ domaine: 'lmnp', an: 2026 }, { depot: d, ...AUJ });
  assert.deepEqual(r.compte, { suivis: 4, fiche: 2, 'hors liste': 1, 'à vérifier': 1, 'sans fiche': 0, 'protégé': 0, illisible: 0 });
  assert.equal(r.total.total_centimes, 1300, 'H2 + H4 seulement');
  assert.equal(r.total.hors_liste_nombre, 1); assert.equal(r.total.hors_liste_centimes, 549);
  assert.equal(r.lignes.find((l) => l.id === 'H3').etat, 'à vérifier', 'douteuse sans case : reste à vérifier');
});

test('09/12 (D45) : fichier suivi par deux outils, une fiche : un bien d’un autre outil ne contredit pas le dossier ; un bien de cet outil, si', async () => {
  const { lignePiece } = await import('../api/_compta_pieces.js');
  const v = { biens: [{ id: 'perso:justificatifs', nom: 'Justificatifs' }, { id: 'perso:declaration', nom: 'Déclaration' }], docs: {} };
  const f = { id: 'T1', nom: 'tf.pdf', bien: 'perso:justificatifs' };
  const autre = lignePiece(f, { type_doc: 'tf', bien: 'montevrain', confiance: 0.9, montant_centimes: 169800, erreur: null }, v);
  assert.equal(autre.etat, 'hors liste', 'case de l’autre outil inconnue ici : lue, hors du total sûr');
  assert.equal(autre.type_nom, null);
  assert.equal(autre.bien, 'perso:justificatifs', 'bien du dossier, pas celui de l’autre outil');
  const vCase = { ...v, docs: { 'perso:justificatifs': [{ id: 'tf', nom: 'Taxe foncière', freq: 'an' }] } };
  assert.equal(lignePiece(f, { type_doc: 'tf', bien: 'montevrain', confiance: 0.9, erreur: null }, vCase).etat, 'fiche');
  const ici = lignePiece(f, { type_doc: 'tf', bien: 'perso:declaration', confiance: 0.9, erreur: null }, v);
  assert.equal(ici.etat, 'à vérifier');
  assert.match(ici.a_verifier, /bien lu différent/);
});

test('D165 (point 1) : dossier commun ou partagé par plusieurs biens : le bien lu sur la pièce ne le contredit pas ; dossier d’un seul bien, si', async () => {
  const { lignePiece } = await import('../api/_compta_pieces.js');
  const v = { biens: [{ id: 'a', nom: 'Bien A' }, { id: 'b', nom: 'Bien B' }, { id: 'banques', nom: 'Relevés', commun: true }], docs: {} };
  const fiche = { type_doc: 'releve', bien: 'a', confiance: 0.9, erreur: null };
  const commun = lignePiece({ id: 'C1', nom: 'releve.pdf', bien: 'banques' }, fiche, v);
  assert.doesNotMatch(String(commun.a_verifier || ''), /bien lu différent/);
  assert.equal(commun.bien, 'a', 'le bien lu sur la pièce est montré');
  const partage = lignePiece({ id: 'C2', nom: 'recette.pdf', bien: 'b', partage: ['a', 'b'] }, fiche, v);
  assert.doesNotMatch(String(partage.a_verifier || ''), /bien lu différent/);
  const v3 = { ...v, biens: [...v.biens, { id: 'c', nom: 'Bien C' }] };
  assert.match(lignePiece({ id: 'C4', nom: 'r.pdf', bien: 'b', partage: ['b', 'c'] }, fiche, v3).a_verifier, /bien lu différent/, 'bien lu hors des biens du dossier partagé : toujours « à vérifier »');
  assert.match(lignePiece({ id: 'C3', nom: 'x.pdf', bien: 'b' }, fiche, v).a_verifier, /bien lu différent/, 'dossier d’un seul bien : toujours « à vérifier »');
});
