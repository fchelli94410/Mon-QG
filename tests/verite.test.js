// Règle de vérité (V1, V2 ; DC17 du 06/12/2026) : api/_verite.js, branchée sur les points d'écriture existants
// (api/_sites.js : saisie et passage du robot ; api/_gestion.js : noter_chiffre → qg_etat « chiffres_connus » et passage au vert).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STATUTS, controlerEnregistrement, raisonSource, refuserStatutSaisi, statutDeControle, estVert, couleur, alerteControleImpossible } from '../api/_verite.js';
import { ajouterSite, controlerSaisie, noterPassage, statutSite, tableauSites } from '../api/_sites.js';
import { noterChiffre, marquerConnuEtDemande, avecNotes, SOCIETES } from '../api/_gestion.js';

const SHA = 'b'.repeat(64);
const PIECE = { type: 'piece', nom: 'Avis 2025.pdf', empreinte: SHA };
const BON = { valeur: 2604, source: PIECE, date: '2026-12-06', methode: 'double lecture' };

test('V1 : un enregistrement complet (valeur, source, date, méthode) est accepté', () => {
  assert.ok('enregistrement' in controlerEnregistrement(BON));
  assert.ok('enregistrement' in controlerEnregistrement({ ...BON, source: { type: 'releve', releve: 'Relevé CA 2026-07', ligne: 12 } }));
  assert.ok('enregistrement' in controlerEnregistrement({ ...BON, source: { type: 'site', site: 'Ameli', lu_le: '2026-12-06T09:00:00.000Z' } }));
});

test('V1 : une écriture sans source (ou sans valeur, date, méthode) est refusée', () => {
  for (const k of ['valeur', 'source', 'date', 'methode']) {
    const { [k]: _, ...sans } = BON;
    assert.match(/** @type {any} */ (controlerEnregistrement(sans)).erreur, new RegExp(`il manque ${k}`), k);
  }
  assert.match(/** @type {any} */ (controlerEnregistrement({ ...BON, date: '06/12/2026' })).erreur, /date illisible/);
});

test('V1 : une note libre n’est jamais une preuve', () => {
  assert.match(String(raisonSource('avis 2025')), /note libre/);
  assert.match(String(raisonSource({ nom: 'avis' })), /inconnu/);
  assert.match(String(raisonSource({ type: 'piece', nom: 'avis' })), /sans empreinte/);
  assert.match(String(raisonSource({ type: 'releve', releve: 'CA' })), /incomplète/);
  assert.match(String(raisonSource({ type: 'site', site: 'Ameli' })), /sans date/);
  assert.ok('erreur' in controlerEnregistrement({ ...BON, source: 'noté par Claude' }));
});

test('V1 : noter_chiffre sans source est refusé, rien n’est écrit', async () => {
  let base = {};
  const m = { etatLire: async () => JSON.parse(JSON.stringify(base)), etatEcrire: async (_k, v) => { base = JSON.parse(JSON.stringify(v)); } };
  const r = await noterChiffre({ an: 2025, libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604 }, m);
  assert.match(r.erreur, /sans source refusée/);
  assert.deepEqual(base, {});
  assert.match((await noterChiffre({ an: 2025, libelle: 'X', montant: 1, source: 'avis', empreinte: 'abc' }, m)).erreur, /empreinte refusée/);
  assert.deepEqual(base, {});
});

test('V1 : une note libre ne fait passer aucune case en vert ; une note prouvée (pièce à empreinte, relue) oui', async () => {
  const doc = SOCIETES.perso.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
  const c = { periode: '2026', libelle: '2026', etat: 'manque' };
  let base = {};
  const m = { etatLire: async () => JSON.parse(JSON.stringify(base)), etatEcrire: async (_k, v) => { base = JSON.parse(JSON.stringify(v)); } };
  // note libre : nom du document seul, même relue deux fois
  const libre = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604, source: 'avis 2025' }, m);
  assert.equal(libre.ok, true); assert.equal(libre.prouve, false);
  const gris = marquerConnuEtDemande(doc, c, 2026, [], /perso/, avecNotes({}, base));
  assert.equal(gris.etat, 'a_verifier', 'note libre : jamais verte');
  assert.equal(gris.aDemander, undefined, 'connue : jamais redemandée');
  // notes d'avant la règle (sans preuve) : « non vérifié »
  const ancienne = { annee2025: [{ cle: 'avis.avance', libelle: 'Avance', montant: 2604, source: 'noté par Claude', relu: true }] };
  assert.notEqual(marquerConnuEtDemande(doc, c, 2026, [], /perso/, avecNotes({}, ancienne)).etat, 'ok');
  // prouvée mais pas relue : pas verte non plus
  base = {};
  await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, source: 'avis 2025', empreinte: SHA }, m);
  assert.notEqual(marquerConnuEtDemande(doc, c, 2026, [], /perso/, avecNotes({}, base)).etat, 'ok');
  // pièce avec empreinte ET relue : verte
  const ok = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604, source: 'avis 2025', empreinte: SHA.toUpperCase() }, m);
  assert.equal(ok.prouve, true);
  assert.equal(marquerConnuEtDemande(doc, c, 2026, [], /perso/, avecNotes({}, base)).etat, 'ok');
});

test('V2 : un statut « vérifié » posé à la main est refusé partout', async () => {
  assert.ok(refuserStatutSaisi({ statut: 'vérifié' }));
  assert.ok(refuserStatutSaisi({ verifie: true }));
  assert.equal(refuserStatutSaisi({ valeur: 1 }), null);
  assert.match(/** @type {any} */ (controlerEnregistrement({ ...BON, statut: 'vérifié' })).erreur, /jamais à la main/);
  assert.match(/** @type {any} */ (controlerSaisie({ site: 'Ameli', module: 'perso', statut: 'vérifié' })).erreur, /jamais à la main/);
  assert.match(/** @type {any} */ (ajouterSite([], { site: 'Ameli', module: 'perso', verifie_le: '2026-12-06' }, '2026-12-06')).erreur, /jamais à la main/);
  const m = { etatLire: async () => ({}), etatEcrire: async () => { throw new Error('écrit'); } };
  assert.match((await noterChiffre({ an: 2025, libelle: 'X', montant: 1, source: 'avis', statut: 'vérifié' }, m)).erreur, /jamais à la main/);
});

test('V2 : le code de contrôle fixe pose les 7 statuts ; seul « vérifié » est vert', () => {
  assert.equal(STATUTS.length, 7);
  assert.equal(statutDeControle(null), 'non vérifié');
  assert.equal(statutDeControle({ valeur: 'a@b.fr' }, { attendu: 'A@B.fr' }), 'vérifié');
  assert.equal(statutDeControle({ valeur: 'x@b.fr' }, { attendu: 'a@b.fr' }), 'à revérifier');
  assert.equal(statutDeControle({ valeur: 'a' }, { attendu: '' }), 'non vérifié');
  assert.equal(statutDeControle({ valeur: 'a' }, { verifiable: false }), 'non vérifiable');
  assert.equal(statutDeControle({ valeur: 'a' }, { attendu: 'a', clos: true }), 'compte clos');
  assert.equal(statutDeControle({ liste: [], lu_le: '2026-12-06' }, { listeAttendue: true }), 'aucun document attendu');
  assert.equal(statutDeControle({ liste: [] }, { listeAttendue: true }), 'contrôle impossible', 'liste vide non datée : pas « rien à télécharger »');
  assert.equal(statutDeControle({ liste: ['f'], lu_le: '2026-12-06' }, { listeAttendue: true }), 'non vérifié');
  for (const s of STATUTS) assert.equal(estVert(s), s === 'vérifié', s);
});

test('V2 : une source en panne ne donne ni vert ni rouge (contrôle impossible), alerte au-delà de 7 jours', () => {
  for (const lecture of [{ ok: false }, { erreur: '503' }, { valeur: '' }, { valeur: null }]) {
    const s = statutDeControle(lecture, { attendu: 'a@b.fr' });
    assert.equal(s, 'contrôle impossible', JSON.stringify(lecture));
    assert.equal(couleur(s), 'gris');
  }
  assert.equal(alerteControleImpossible('2026-12-01', '2026-12-08'), false);
  assert.equal(alerteControleImpossible('2026-12-01', '2026-12-09'), true);
});

test('V2 (sites) : passage du robot en panne = « contrôle impossible », gris ; un passage réussi efface ; alerte à 8 jours', () => {
  const FICHE = { site: 'Ameli', module: 'perso', identifiant: 'franck.exemple@exemple.invalid', mode: 'identifiant + mot de passe' };
  let liste = /** @type {any} */ (ajouterSite([], FICHE, '2026-12-01T09:00:00.000Z')).liste;
  const id = liste[0].id;
  liste = /** @type {any} */ (noterPassage(liste, id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, '2026-12-01T10:00:00.000Z')).liste;
  assert.equal(statutSite(liste[0], '2026-12-01'), 'vérifié');
  const p = /** @type {any} */ (noterPassage(liste, id, null, '2026-12-02T10:00:00.000Z'));
  assert.equal(p.impossible, true);
  assert.equal(statutSite(p.site, '2026-12-02'), 'contrôle impossible', 'jamais resté vert sur une lecture en panne');
  assert.equal(couleur(statutSite(p.site, '2026-12-02')), 'gris', 'ni rouge');
  const vide = /** @type {any} */ (noterPassage(p.liste, id, { identifiant: '', mode: '' }, '2026-12-03T10:00:00.000Z'));
  assert.equal(vide.site.impossible_depuis, '2026-12-02T10:00:00.000Z', 'la panne garde sa première date');
  assert.equal(tableauSites(vide.liste, {}, '2026-12-09')[0].alerte, false);
  assert.equal(tableauSites(vide.liste, {}, '2026-12-11')[0].alerte, true);
  const ok = /** @type {any} */ (noterPassage(vide.liste, id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, '2026-12-12T10:00:00.000Z'));
  assert.equal(statutSite(ok.site, '2026-12-12'), 'vérifié');
  assert.equal(tableauSites(ok.liste, {}, '2026-12-12')[0].alerte, false);
});

test('V1 : lire_piece_jointe rend l’empreinte SHA-256 de la pièce (preuve pour noter_chiffre)', () => {
  const src = readFileSync(new URL('../api/_pj.js', import.meta.url), 'utf8');
  assert.equal((src.match(/empreinte: empreinte\(buf\)/g) || []).length, 2, 'mail et OneDrive');
});
