// Règle de vérité (V1, V2 ; DC17 du 06/12/2026) : api/_verite.js, branchée sur les points d'écriture existants
// (api/_sites.js : saisie et passage du robot ; api/_gestion.js : noter_chiffre → qg_etat « chiffres_connus » et passage au vert ;
// lire_piece_jointe → registre des empreintes lues dans qg_etat).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  STATUTS, controlerEnregistrement, raisonSource, refuserStatutSaisi, statutDeControle, estVert, couleur, alerteControleImpossible,
  empreintesDe, ajouterEmpreintesLues, raisonEmpreinte, retenirEmpreintesLues, CLE_EMPREINTES
} from '../api/_verite.js';
import { ajouterSite, retirerSite, controlerSaisie, noterPassage, statutSite, tableauSites, COLONNES } from '../api/_sites.js';
import { noterChiffre, noterChiffreDans, marquerConnuEtDemande, avecNotes, chiffresARelire, impotsNonLus, valeurConnue, SOCIETES } from '../api/_gestion.js';
import { garderEmpreintes } from '../api/_outils_notes.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SHA = 'b'.repeat(64), AUTRE = 'f'.repeat(64);
const PIECE = { type: 'piece', nom: 'Avis 2025.pdf', empreinte: SHA };
const BON = { valeur: 2604, source: PIECE, date: '2026-12-06', methode: 'double lecture' };
const AVIS = 'Avis impot 2026 sur revenus 2025.pdf';
const avance = () => SOCIETES.perso.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
const manque = () => ({ periode: '2026', libelle: '2026', etat: 'manque' });
/** dépôt qg_etat en mémoire, par clé ; registre : la pièce AVIS lue avec l'empreinte SHA */
function depot(registre = { [SHA]: { nom: AVIS, le: '2026-12-06T09:00:00.000Z' } }) {
  const etat = new Map([[CLE_EMPREINTES, registre]]);
  const m = { etatLire: async (k) => JSON.parse(JSON.stringify(etat.get(k) || {})), etatEcrire: async (k, v) => { etat.set(k, JSON.parse(JSON.stringify(v))); } };
  return { m, chiffres: () => etat.get('chiffres_connus') || {}, etat };
}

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
  const d = depot();
  const r = await noterChiffre({ an: 2025, libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604 }, d.m);
  assert.match(r.erreur, /sans source refusée/);
  assert.deepEqual(d.chiffres(), {});
});

test('relecture 1 (GRAVE) : empreinte inventée, inconnue ou d’une autre pièce = refusée, rien n’est écrit', async () => {
  const d = depot();
  const base = { an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604, source: AVIS };
  assert.match((await noterChiffre({ ...base, empreinte: '0'.repeat(64) }, d.m)).erreur, /empreinte inconnue/);
  assert.match((await noterChiffre({ ...base, empreinte: 'abc' }, d.m)).erreur, /illisible/);
  assert.match((await noterChiffre({ ...base, source: 'Autre avis.pdf', empreinte: SHA }, d.m)).erreur, /pas de « Autre avis\.pdf »/);
  assert.deepEqual(d.chiffres(), {});
  // registre illisible : refusé (jamais vert par défaut)
  const panne = { etatLire: async (k) => { if (k === CLE_EMPREINTES) throw new Error('Supabase 503'); return {}; }, etatEcrire: async () => { throw new Error('écrit'); } };
  assert.match((await noterChiffre({ ...base, empreinte: SHA }, panne)).erreur, /registre illisible/);
  // empreinte connue de la pièce nommée : acceptée et prouvée
  const ok = await noterChiffre({ ...base, empreinte: SHA.toUpperCase() }, d.m);
  assert.equal(ok.prouve, true);
  assert.equal(d.chiffres().annee2025[0].preuve.nom, AVIS);
});

test('relecture 1 (GRAVE) : seules les lectures réussies donnent une empreinte, gardée côté serveur avec le nom de la pièce', async () => {
  // une lecture en échec n'a pas d'empreinte (api/_pj.js) et n'est jamais gardée
  const src = lire('api/_pj.js');
  assert.equal((src.match(/\.\.\.\(lu && !lu\.erreur \? \{ empreinte: empreinte\(buf\) \} : \{\}\)/g) || []).length, 2, 'mail et OneDrive');
  assert.doesNotMatch(src, /empreinte: empreinte\(buf\), \.\.\./);
  const rep = { lus: [{ nom: 'a.pdf', empreinte: SHA, type: 'Avis' }, { nom: 'b.pdf', erreur: 'illisible', empreinte: AUTRE }] };
  assert.deepEqual(empreintesDe(rep), [{ nom: 'a.pdf', empreinte: SHA }]);
  assert.deepEqual(empreintesDe({ nom: 'c.pdf', fichier: 'x/c.pdf', empreinte: AUTRE }), [{ nom: 'c.pdf', empreinte: AUTRE }]);
  assert.deepEqual(empreintesDe({ nom: 'c.pdf', erreur: 'Trop gros', empreinte: AUTRE }), []);
  const d = depot({});
  await garderEmpreintes(rep, d.m);
  assert.deepEqual(Object.keys(d.etat.get(CLE_EMPREINTES)), [SHA]);
  assert.equal(d.etat.get(CLE_EMPREINTES)[SHA].nom, 'a.pdf');
  // écriture en panne : dite, jamais cachée
  const r = await garderEmpreintes(rep, { etatLire: async () => ({}), etatEcrire: async () => { throw new Error('503'); } });
  assert.match(r.empreinte_non_gardee, /503/);
  assert.equal((await retenirEmpreintesLues({ nom: 'x', erreur: 'e' }, d.m)).gardees, 0);
  // le registre garde les plus récentes, sans la date « _maj »
  const reg = ajouterEmpreintesLues({ _maj: 'x', [AUTRE]: { nom: 'vieux', le: '2026-01-01' } }, [{ nom: 'neuf', empreinte: SHA }], '2026-12-06');
  assert.deepEqual(Object.keys(reg).sort(), [SHA, AUTRE].sort());
  assert.equal(raisonEmpreinte(reg, SHA, 'Neuf'), null, 'nom comparé sans casse');
  assert.match(lire('api/_outils_notes.js'), /garderEmpreintes\(avecConsigneChiffres\(await lireFichierOneDrive/);
  assert.match(lire('api/_outils_notes.js'), /garderEmpreintes\(avecConsigneChiffres\(\{ mailId/);
});

test('V1 : une note libre ne fait passer aucune case en vert ; une note prouvée (pièce à empreinte, relue) oui', async () => {
  const d = depot();
  const libre = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604, source: AVIS }, d.m);
  assert.equal(libre.ok, true); assert.equal(libre.prouve, false); assert.match(libre.consigne, /empreinte/);
  const gris = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres()));
  assert.equal(gris.etat, 'a_verifier', 'note libre : jamais verte');
  assert.equal(gris.aDemander, undefined, 'connue : jamais redemandée');
  const ancienne = { annee2025: [{ cle: 'avis.avance', libelle: 'Avance', montant: 2604, source: 'noté par Claude', relu: true }] };
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, ancienne)).etat, 'a_verifier');
  // prouvée mais pas relue : pas verte
  const d2 = depot();
  const seule = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, source: AVIS, empreinte: SHA }, d2.m);
  assert.equal(seule.prouve, false); assert.match(seule.consigne, /montant_relu.*empreinte/);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d2.chiffres())).etat, 'a_verifier');
  const ok = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604, source: AVIS, empreinte: SHA }, d2.m);
  assert.equal(ok.prouve, true);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d2.chiffres())).etat, 'ok');
});

test('relecture 2 (GRAVE) : les chiffres de config/perso.json partent « non vérifié » ; verts seulement avec une note prouvée du même montant', () => {
  const p = { annee2025: { avis: { avance: 2604 } } };
  assert.equal(valeurConnue(avance(), 2026, p).prouve, false);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, p).etat, 'a_verifier');
  const note = (montant, relu = true) => ({ cle: 'avis.avance', libelle: 'Avance', montant, source: AVIS, date: '2026-12-06', relu, preuve: PIECE, methode: 'double lecture' });
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, { annee2025: { ...p.annee2025, notes: [note(2600)] } }).etat, 'a_verifier', 'autre montant');
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, { annee2025: { ...p.annee2025, notes: [note(2604, false)] } }).etat, 'a_verifier', 'non relue');
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, { annee2025: { ...p.annee2025, notes: [note(2604)] } }).etat, 'ok');
  // chiffres réels de config/perso.json : aucun vert sans preuve, sur tous les chemins (clé, mot, liste)
  for (const soc of Object.values(SOCIETES)) for (const g of /** @type {any} */ (soc).groupes) for (const doc of g.docs.filter((x) => x.connu)) {
    for (const an of [2022, 2023, 2024, 2025, 2026]) { const v = valeurConnue(doc, an); if (v) assert.equal(v.prouve, false, `${doc.id} ${an}`); }
  }
});

test('relecture 3 : une relecture sans empreinte n’efface pas la preuve du même montant ; un autre montant repart de zéro', async () => {
  const d = depot();
  await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, montant_relu: 2604, source: AVIS, empreinte: SHA }, d.m);
  const r = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2604, source: AVIS }, d.m);
  assert.equal(r.prouve, true, 'preuve gardée');
  assert.equal(d.chiffres().annee2025.length, 1);
  assert.equal(d.chiffres().annee2025[0].preuve.empreinte, SHA);
  const r2 = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2700, montant_relu: 2700, source: AVIS }, d.m);
  assert.equal(r2.prouve, false, 'nouveau montant : nouvelle preuve exigée');
  assert.equal(d.chiffres().annee2025[0].preuve, undefined);
  // pur : même règle dans noterChiffreDans
  const n = noterChiffreDans({ annee2025: [{ cle: 'k', libelle: 'K', montant: 1, source: 's', date: '2026-12-05', relu: true, preuve: PIECE, methode: 'double lecture' }] }, { an: 2025, cle: 'k', libelle: 'K', montant: 1, source: 's', relu: false }, 'd1');
  assert.equal(n.annee2025[0].preuve.empreinte, SHA); assert.equal(n.annee2025[0].relu, true);
  // consignes : elles demandent l'empreinte
  assert.match(lire('api/_outils_notes.js'), /consigne_relire: '[^']*empreinte/);
  assert.match(lire('api/_outils_notes.js'), /consigne_chiffres: "[^"]*empreinte/);
});

test('relecture 4 : les anciennes notes non prouvées sont à relire et l’avis est reproposé', () => {
  const notes = { annee2025: [{ libelle: 'RFR', montant: 26749, source: 'avis 2026', relu: true }] };
  assert.deepEqual(chiffresARelire(notes), [{ an: 2025, libelle: 'RFR', montant: 26749, source: 'avis 2026' }], 'relue mais sans empreinte : à relire');
  const prouvee = { annee2025: [{ libelle: 'RFR', montant: 26749, source: AVIS, date: '2026-12-06', relu: true, preuve: PIECE, methode: 'double lecture' }] };
  assert.deepEqual(chiffresARelire(prouvee), []);
  const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
  const f = [{ nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D }];
  assert.equal(impotsNonLus(f, avecNotes({}, notes))[0].raison, 'chiffres non vérifiés : à relire avec l’empreinte de la pièce');
  assert.deepEqual(impotsNonLus(f, avecNotes({}, prouvee)), []);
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

const FICHE = { site: 'Ameli', module: 'perso', identifiant: 'franck.exemple@exemple.invalid', mode: 'identifiant + mot de passe' };
const verifie = () => {
  let liste = /** @type {any} */ (ajouterSite([], FICHE, '2026-12-01T09:00:00.000Z')).liste;
  liste = /** @type {any} */ (noterPassage(liste, liste[0].id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, '2026-12-01T10:00:00.000Z')).liste;
  return liste;
};

test('V2 (sites) : passage du robot en panne = « contrôle impossible », gris ; un passage réussi efface ; alerte à 8 jours', () => {
  const liste = verifie(), id = liste[0].id;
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

test('relecture 5 : lecture à moitié vide = « contrôle impossible » (pas rouge) ; fiche à champ vide = pas un écart ; vrai écart = rouge', () => {
  const liste = verifie(), id = liste[0].id;
  for (const vu of [{ identifiant: FICHE.identifiant }, { identifiant: FICHE.identifiant, mode: '' }, { mode: FICHE.mode }]) {
    const p = /** @type {any} */ (noterPassage(liste, id, vu, '2026-12-02T10:00:00.000Z'));
    assert.equal(statutSite(p.site, '2026-12-02'), 'contrôle impossible', JSON.stringify(vu));
    assert.equal(p.site.ecart_le, null, 'aucun écart noté');
  }
  // un vrai écart sur l'autre champ l'emporte : rouge
  const e = /** @type {any} */ (noterPassage(liste, id, { identifiant: 'autre@exemple.invalid' }, '2026-12-02T10:00:00.000Z'));
  assert.equal(statutSite(e.site, '2026-12-02'), 'à revérifier');
  assert.deepEqual(e.ecartsReels, ['identifiant']);
  // fiche sans identifiant : rien à comparer, ni écart ni vert
  const sans = /** @type {any} */ (ajouterSite([], { ...FICHE, identifiant: '' }, '2026-12-01T09:00:00.000Z')).liste;
  const f = /** @type {any} */ (noterPassage(sans, sans[0].id, { identifiant: 'x@exemple.invalid', mode: FICHE.mode }, '2026-12-02T10:00:00.000Z'));
  assert.deepEqual(f.ecartsReels, []);
  assert.equal(f.site.ecart_le, null);
  assert.equal(statutSite(f.site, '2026-12-02'), 'non vérifié');
});

test('relecture 6 : l’alerte « plus de 7 jours » est affichée à l’écran des sites', () => {
  const liste = verifie(), id = liste[0].id;
  const p = /** @type {any} */ (noterPassage(liste, id, null, '2026-12-02T10:00:00.000Z'));
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  const page = (auj) => ctx.globalThis.QGSites.html({ colonnes: COLONNES.map(([cle, titre]) => ({ cle, titre })), modules: ['perso'], sites: tableauSites(p.liste, {}, auj), casesSansSite: 0 });
  assert.doesNotMatch(page('2026-12-09'), /contrôle impossible depuis plus de 7 jours/);
  assert.match(page('2026-12-10'), /alerte : contrôle impossible depuis plus de 7 jours/);
});

test('relecture 7 : un site rouvert repart « non vérifié », sans la panne d’avant', () => {
  const liste = verifie(), id = liste[0].id;
  const p = /** @type {any} */ (noterPassage(liste, id, null, '2026-12-02T10:00:00.000Z')).liste;
  const clos = /** @type {any} */ (retirerSite(p, id, 'compte fermé', '2026-12-03T10:00:00.000Z')).liste;
  const r = /** @type {any} */ (ajouterSite(clos, FICHE, '2026-12-20T10:00:00.000Z'));
  assert.equal(r.site.impossible_depuis, null);
  assert.equal(statutSite(r.site, '2026-12-20'), 'non vérifié');
  assert.equal(tableauSites(r.liste, {}, '2026-12-20')[0].alerte, false);
});

test('relecture 8 : la matrice dit ce que fait le code (case introuvable ou à venir inchangée par une note libre)', () => {
  const v1 = lire('docs/MATRICE-EXIGENCES.md').split('\n').find((l) => l.startsWith('| V1 |'));
  assert.match(v1, /« introuvable » ou « à venir »[^|]*inchangée/);
  const c = (etat) => marquerConnuEtDemande(avance(), { periode: '2026', libelle: '2026', etat }, 2026, [], /perso/, { annee2025: { avis: { avance: 1 } } });
  assert.equal(c('introuvable').etat, 'introuvable');
  assert.equal(c('a_venir').etat, 'a_venir');
  assert.equal(c('manque').etat, 'a_verifier');
});
