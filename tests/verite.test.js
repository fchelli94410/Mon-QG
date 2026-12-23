// Règle de vérité (V1, V2 ; DC17 du 06/12/2026) : api/_verite.js, branchée sur les points d'écriture existants
// (api/_sites.js : saisie et passage du robot ; api/_gestion.js : noter_chiffre → qg_etat « chiffres_connus » et passage au vert ;
// lire_piece_jointe → une clé par pièce lue dans qg_etat : noms, vrai texte, montants). Tests de comportement seulement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import {
  STATUTS, controlerEnregistrement, raisonSource, refuserStatutSaisi, statutDeControle, estVert, couleur, alerteControleImpossible,
  empreintesDe, raisonEmpreinte, retenirEmpreintesLues, montantsDuTexte, nomDePiece, clePiece, PREFIXE_PIECE
} from '../api/_verite.js';
import { ajouterSite, retirerSite, controlerSaisie, noterPassage, statutSite, tableauSites, COLONNES } from '../api/_sites.js';
import { noterChiffre, noterChiffreDans, marquerConnuEtDemande, avecNotes, chiffresARelire, chiffresAFaireVoir, impotsNonLus, valeurConnue, SOCIETES, CONSIGNE_RELIRE } from '../api/_gestion.js';
import { garderEmpreintes, lirePieceJointe, avecConsigneChiffres } from '../api/_outils_notes.js';
import { lireFichierOneDrive } from '../api/_pj.js';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SHA = 'b'.repeat(64), SCAN = 'a'.repeat(64), AUTRE = 'f'.repeat(64);
const AVIS = 'Avis impot 2026 sur revenus 2025.pdf';
const PIECE = { type: 'piece', nom: AVIS, empreinte: SHA, texte: true, montant_trouve: true };
const BON = { valeur: 2837, source: PIECE, date: '2026-12-06', methode: 'double lecture' };
const avance = () => SOCIETES.perso.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
const manque = () => ({ periode: '2026', libelle: '2026', etat: 'manque' });
const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
/** qg_etat en mémoire, par clé, compte les lectures ; pièces : l'avis (texte : 2 837 et 24 784) et un scan sans texte */
function depot({ delai = 0 } = {}) {
  const etat = new Map([
    [clePiece(SHA), { noms: [AVIS], le: '2026-12-06T09:00:00.000Z', texte: true, montants: [283700, 2478400], contextes: [{ c: 283700, avant: 'Avance de janvier 2026 : ' }, { c: 2478400, avant: 'Revenu fiscal de référence : ' }] }],
    [clePiece(SCAN), { noms: ['Avis scanne 2025.jpg'], le: '2026-12-06T09:00:00.000Z', texte: false, montants: [] }]
  ]);
  const lus = [];
  const pause = () => new Promise((r) => setTimeout(r, delai));
  const m = {
    etatLire: async (k) => { lus.push(k); if (delai) await pause(); return JSON.parse(JSON.stringify(etat.get(k) || {})); },
    etatEcrire: async (k, v) => { if (delai) await pause(); etat.set(k, JSON.parse(JSON.stringify(v))); }
  };
  return { m, chiffres: () => etat.get('chiffres_connus') || {}, etat, lus };
}
const noter = (d, x) => noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', source: AVIS, ...x }, d.m);

// PDF minimal avec du vrai texte (police Helvetica)
function pdfTexte(texte) {
  const flux = `BT /F1 12 Tf 50 750 Td (${texte}) Tj ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const pos = [];
  objs.forEach((o, i) => { pos.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
/** OneDrive simulé : un fichier (nom, type, contenu) */
async function avecOneDrive(nom, type, buf, fn) {
  const vrai = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async (url) => (String(url).includes('$select=')
    ? new Response(JSON.stringify({ id: 'X1', name: nom, size: buf.length, file: { mimeType: type }, lastModifiedDateTime: '2026-12-01T08:00:00Z' }), { status: 200 })
    : new Response(buf, { status: 200, headers: { 'content-type': type } })));
  try { return await fn(); } finally { globalThis.fetch = vrai; }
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
  assert.match((await noterChiffre({ an: 2025, libelle: 'Avance de janvier', montant: 2837, montant_relu: 2837 }, d.m)).erreur, /sans source refusée/);
  assert.equal(d.etat.has('chiffres_connus'), false);
});

test('2e relecture 1 (GRAVE) : le montant doit figurer dans le texte de la pièce ; deux fois le même faux nombre ne passe pas', async () => {
  assert.deepEqual(montantsDuTexte('Avance 2 837 € ; 2837,00 ; 2.837 ; 24 784 ; -163 ; 12,5'), [1250, 16300, 283700, 2478400]); // inventé
  const d = depot();
  // l'avis dit 2 837 ; Claude tape 2873 deux fois : refusé, rien n'est écrit, la case ne passe pas au vert
  const faux = await noter(d, { montant: 2873, montant_relu: 2873, empreinte: SHA });
  assert.match(faux.erreur, /montant 2873 absent du texte de la pièce/);
  assert.equal(d.etat.has('chiffres_connus'), false);
  assert.notEqual(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres())).etat, 'ok');
  // le bon montant (écrit 2837 ou « 2 837,00 ») : prouvé // inventé
  const bon = await noter(d, { montant: '2 837,00', montant_relu: 2837, empreinte: SHA }); // inventé
  assert.equal(bon.prouve, true);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres())).etat, 'ok');
});

test('2e relecture 1 (GRAVE) : scan sans texte : jamais prouvé, décision « illisible, à faire voir à Franck », plus relancé', async () => {
  const d = depot();
  const r = await noter(d, { montant: 2837, montant_relu: 2837, source: 'Avis scanne 2025.jpg', empreinte: SCAN });
  assert.equal(r.prouve, false);
  assert.equal(r.decision_proposee, 'illisible, à faire voir à Franck');
  const c = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres()));
  assert.equal(c.etat, 'a_verifier'); assert.match(c.motif, /illisible, à faire voir à Franck/);
  assert.deepEqual(chiffresARelire(d.chiffres()), [], 'plus relancé');
  assert.equal(chiffresAFaireVoir(d.chiffres())[0].decision, 'illisible, à faire voir à Franck');
  assert.deepEqual(impotsNonLus([{ nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D }], avecNotes({}, d.chiffres())), [], 'avis plus relancé');
});

test('1re relecture 1 (GRAVE) : empreinte inventée, inconnue ou d’une autre pièce = refusée, rien n’est écrit', async () => {
  const d = depot();
  const base = { montant: 2837, montant_relu: 2837 };
  assert.match((await noter(d, { ...base, empreinte: '0'.repeat(64) })).erreur, /empreinte inconnue/);
  assert.match((await noter(d, { ...base, empreinte: 'abc' })).erreur, /illisible/);
  assert.match((await noter(d, { ...base, source: 'Autre avis.pdf', empreinte: SHA })).erreur, /pas de « Autre avis\.pdf »/);
  assert.equal(d.etat.has('chiffres_connus'), false);
  const panne = { etatLire: async (k) => { if (k.startsWith(PREFIXE_PIECE)) throw new Error('Supabase 503'); return {}; }, etatEcrire: async () => { throw new Error('écrit'); } };
  assert.match((await noterChiffre({ an: 2025, libelle: 'X', montant: 2837, source: AVIS, empreinte: SHA }, panne)).erreur, /pièce illisible/);
});

test('2e relecture 3 : nom de la pièce comparé sans dossier, extension, accents ni casse ; une pièce garde tous ses noms', async () => {
  for (const n of ['dossier/Avis d’impôt 2025.pdf', 'Avis d’impôt 2025', 'avis d’impot 2025.PDF']) assert.equal(nomDePiece(n), nomDePiece('Avis d’impôt 2025.pdf'), n);
  const fiche = { noms: ['Avis d’impôt 2025.pdf', '2026-07 - Avis IR.pdf'], texte: true, montants: [] };
  for (const s of ['dossier/Avis d’impôt 2025.pdf', 'Avis d’impôt 2025', 'avis d’impot 2025.PDF', '2026-07 - Avis IR']) assert.equal(raisonEmpreinte(fiche, SHA, s), null, s);
  assert.ok(raisonEmpreinte(fiche, SHA, 'Avis 2024.pdf'));
  const d = depot();
  await retenirEmpreintesLues({ nom: 'Copie avis.pdf', empreinte: SHA, _texte: true, _montants: [283700] }, d.m);
  assert.deepEqual(d.etat.get(clePiece(SHA)).noms, [AVIS, 'Copie avis.pdf']);
});

test('2e relecture 2 : pièces gardées en file d’attente puis relues ; deux lectures en parallèle gardent les 2 clés et les 2 noms', async () => {
  const d = depot({ delai: 3 });
  const X = '1'.repeat(64), Y = '2'.repeat(64);
  const r = await Promise.all([
    retenirEmpreintesLues({ nom: 'x.pdf', empreinte: X, _texte: true, _montants: [100] }, d.m),
    retenirEmpreintesLues({ nom: 'y.pdf', empreinte: Y, _texte: true, _montants: [200] }, d.m),
    retenirEmpreintesLues({ nom: 'x bis.pdf', empreinte: X, _texte: true, _montants: [100] }, d.m)]);
  assert.deepEqual(r.map((x) => x.gardees), [1, 1, 1]);
  assert.deepEqual(d.etat.get(clePiece(X)).noms, ['x.pdf', 'x bis.pdf']);
  assert.deepEqual(d.etat.get(clePiece(Y)).montants, [200]);
  // écriture perdue (autre serveur) : 3 essais puis la raison ; panne : empreinte_non_gardee dans la réponse
  const perdu = await retenirEmpreintesLues({ nom: 'z.pdf', empreinte: X }, { etatLire: async () => ({}), etatEcrire: async () => {} });
  assert.match(perdu.erreur, /pas gardée/);
  const g = await garderEmpreintes({ nom: 'z.pdf', empreinte: X, _texte: true, _montants: [1] }, { etatLire: async () => ({}), etatEcrire: async () => { throw new Error('503'); } });
  assert.match(g.empreinte_non_gardee, /503/);
  assert.equal(g._montants, undefined, 'champs internes jamais montrés');
});

test('D45 : un caractère nul dans le texte d’un PDF n’empêche plus de garder la pièce (jsonb le refuse)', async () => {
  const d = depot();
  const X = '3'.repeat(64);
  const vu = [];
  const m = { ...d.m, etatEcrire: async (k, v) => { vu.push(JSON.stringify(v)); return d.m.etatEcrire(k, v); } };
  const r = await retenirEmpreintesLues({ nom: 'Vercel\u0000.pdf', empreinte: X, _texte: true, _montants: [24], _contextes: ['Total\u0000 $24.00'] }, m);
  assert.equal(r.gardees, 1);
  assert.ok(vu.length && vu.every((j) => !j.includes('\\u0000')), 'aucun caractère nul écrit');
  assert.deepEqual(d.etat.get(clePiece(X)).contextes, ['Total $24.00']);
});

test('1re relecture 1 : lire_piece_jointe garde la pièce lue (texte, montants) ; une lecture en échec n’a pas d’empreinte', async () => {
  const buf = pdfTexte('Impot sur le revenu 2026 : Avance de janvier : 2 837,00 EUR et revenu fiscal 24 784 EUR'); // inventé
  const d = depot();
  const r = await avecOneDrive('Avis IR 2026.pdf', 'application/pdf', buf, () => lirePieceJointe('T', { fichier: '31 - Impots/Avis IR 2026.pdf' }, d.m));
  const sha = createHash('sha256').update(buf).digest('hex');
  assert.equal(r.empreinte, sha);
  assert.equal(r._montants, undefined); assert.equal(r._texte, undefined);
  assert.match(r.consigne_chiffres, /empreinte/);
  const gardee = d.etat.get(clePiece(sha));
  assert.deepEqual({ ...gardee, contextes: undefined }, { noms: ['Avis IR 2026.pdf'], le: gardee.le, fichiers: { X1: '2026-12-01T08:00:00Z' }, texte: true, montants: [283700, 2478400], contextes: undefined, formulaires: [], periodes: [] }, 'l’année 2026 n’est pas un montant ; aucun formulaire de TVA ni période dans le texte');
  assert.deepEqual(gardee.contextes.find((x) => x.c === 283700), { c: 283700, avant: 'Impot sur le revenu 2026 : Avance de janvier : ' });
  // la chaîne entière : noter 2837 avec cette empreinte = prouvé ; 2873 = refusé
  assert.equal((await noter(d, { montant: 2837, montant_relu: 2837, source: 'Avis IR 2026.pdf', empreinte: sha })).prouve, true);
  assert.match((await noter(d, { cle: 'avis.rfr', montant: 26794, montant_relu: 26794, source: 'Avis IR 2026.pdf', empreinte: sha })).erreur, /absent/);
  // format illisible : erreur, aucune empreinte, rien gardé
  const d2 = depot();
  const e = /** @type {any} */ (await avecOneDrive('note.txt', 'text/plain', Buffer.from('2837'), () => lireFichierOneDrive('T', 'note.txt')));
  assert.ok(e.erreur); assert.equal(e.empreinte, undefined);
  const e2 = await avecOneDrive('note.txt', 'text/plain', Buffer.from('2837'), () => lirePieceJointe('T', { fichier: 'note.txt' }, d2.m));
  assert.ok(e2.erreur);
  assert.equal([...d2.etat.keys()].filter((k) => k.startsWith(PREFIXE_PIECE)).length, 2, 'rien de plus que les 2 pièces de départ');
  assert.deepEqual(empreintesDe({ lus: [{ nom: 'b.pdf', erreur: 'illisible', empreinte: AUTRE }] }), []);
});

test('2e relecture 8 : noter_chiffre ne lit que la clé de la pièce utile (pas un gros registre)', async () => {
  const d = depot();
  await noter(d, { montant: 2837, montant_relu: 2837, empreinte: SHA });
  assert.deepEqual(d.lus.filter((k) => k.startsWith(PREFIXE_PIECE)), [clePiece(SHA)]);
  assert.equal(d.lus.includes('empreintes_lues'), false);
});

test('V1 : une note libre ne fait passer aucune case en vert ; une note prouvée (pièce, relue, montant dans le texte) oui', async () => {
  const d = depot();
  const libre = await noter(d, { montant: 2837, montant_relu: 2837 });
  assert.equal(libre.prouve, false); assert.match(libre.consigne, /empreinte/);
  const gris = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres()));
  assert.equal(gris.etat, 'a_verifier'); assert.equal(gris.aDemander, undefined);
  const ancienne = { annee2025: [{ cle: 'avis.avance', libelle: 'Avance', montant: 2837, source: 'x', date: '2026-12-01', relu: true, preuve: { type: 'piece', nom: 'x', empreinte: SHA }, methode: 'double lecture' }] };
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, ancienne)).etat, 'a_verifier', 'preuve d’avant (sans montant trouvé) : non vérifié');
  const d2 = depot();
  const seule = await noter(d2, { montant: 2837, empreinte: SHA });
  assert.equal(seule.prouve, false); assert.match(seule.consigne, /montant_relu.*empreinte/);
  assert.equal((await noter(d2, { montant: 2837, montant_relu: 2837, empreinte: SHA })).prouve, true);
});

test('1re relecture 2 et 2e relecture 4 : perso.json part « non vérifié » ; une preuve contraire passe la case « à revérifier » avec les deux valeurs', () => {
  const p = { annee2025: { avis: { avance: 2837 } } };
  assert.equal(valeurConnue(avance(), 2026, p).prouve, false);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, p).etat, 'a_verifier');
  const note = (montant, relu = true) => ({ cle: 'avis.avance', libelle: 'Avance', montant, source: AVIS, date: '2026-12-06', relu, preuve: PIECE, methode: 'double lecture' });
  const contraire = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, { annee2025: { ...p.annee2025, notes: [note(2873)] } });
  assert.equal(contraire.etat, 'a_reverifier');
  assert.equal(contraire.connu.montant, 2873, 'la valeur prouvée est montrée');
  assert.match(contraire.motif, /perso\.json dit 2837 €, la pièce dit 2873 €/);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, { annee2025: { ...p.annee2025, notes: [note(2837, false)] } }).etat, 'a_verifier', 'non relue');
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, { annee2025: { ...p.annee2025, notes: [note(2837)] } }).etat, 'ok');
  for (const soc of Object.values(SOCIETES)) for (const g of /** @type {any} */ (soc).groupes) for (const doc of g.docs.filter((x) => x.connu)) {
    for (const an of [2022, 2023, 2024, 2025, 2026]) { const v = valeurConnue(doc, an); if (v) assert.equal(v.prouve, false, `${doc.id} ${an}`); }
  }
});

test('2e relecture 7 : une écriture non prouvée ne remplace jamais une valeur prouvée', async () => {
  const d = depot();
  await noter(d, { montant: 2837, montant_relu: 2837, empreinte: SHA });
  // même montant sans empreinte : preuve gardée
  assert.equal((await noter(d, { montant: 2837 })).prouve, true);
  assert.equal(d.chiffres().annee2025[0].preuve.empreinte, SHA);
  // autre montant sans preuve : refusé, la valeur prouvée reste
  const r = await noter(d, { montant: 2700, montant_relu: 2700 });
  assert.match(r.erreur, /valeur prouvée 2837 €/);
  assert.equal(d.chiffres().annee2025[0].montant, 2837);
  // pur : la valeur prouvée est gardée et le conflit noté → « à revérifier »
  const n = noterChiffreDans(d.chiffres(), { an: 2025, cle: 'avis.avance', libelle: 'Avance', montant: 2700, source: 'x', relu: true }, '2026-12-07');
  assert.equal(n.annee2025[0].montant, 2837); assert.equal(n.annee2025[0].conflit.montant, 2700);
  const c = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, n));
  assert.equal(c.etat, 'a_reverifier'); assert.match(c.motif, /valeur prouvée 2837 €.*2700 € sans preuve/);
  // 3e relecture 3 : une autre pièce prouvée d'un autre montant ne remplace plus en silence : conflit (tests/verite-3.test.js)
});

test('1re relecture 3 : une relecture sans empreinte garde la preuve du même montant ; consignes avec l’empreinte', async () => {
  const d = depot();
  await noter(d, { montant: 2837, montant_relu: 2837, empreinte: SHA });
  assert.equal((await noter(d, { montant: 2837, montant_relu: 2837 })).prouve, true);
  assert.equal(d.chiffres().annee2025.length, 1);
  assert.match(CONSIGNE_RELIRE, /empreinte/);
  assert.match(avecConsigneChiffres({ type: 'Avis d’impôt sur le revenu' }).consigne_chiffres, /empreinte/);
  assert.match((await noter(depot(), { montant: 2837 })).consigne, /empreinte/);
});

test('1re relecture 4 et 2e relecture 5 : relance tant qu’un chiffre de l’avis (perso.json compris) n’est pas prouvé', () => {
  const notes = { annee2025: [{ libelle: 'RFR', montant: 24784, source: 'avis 2026', relu: true }] };
  assert.deepEqual(chiffresARelire(notes), [{ an: 2025, libelle: 'RFR', montant: 24784, source: 'avis 2026' }]);
  const prouvee = (montant, cle = 'avis.rfr') => ({ cle, libelle: 'x', montant, source: AVIS, date: '2026-12-06', relu: true, preuve: PIECE, methode: 'double lecture' });
  assert.deepEqual(chiffresARelire({ annee2025: [prouvee(24784)] }), []);
  // perso.json : listé tant que pas prouvé par une note du même montant
  const perso = { annee2025: { revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 28765 }], avis: { rfr: 24784, tmi: 11, rembourseLe: '2026-07-24' } } };
  assert.deepEqual(chiffresARelire({}, perso).map((c) => [c.libelle, c.montant, c.source]), [['Revenus de gérant (case 1GB)', 28765, 'config/perso.json'], ['Revenu fiscal de référence', 24784, 'config/perso.json']]);
  assert.deepEqual(chiffresARelire({ annee2025: [prouvee(24784)] }, perso).map((c) => c.montant), [28765]);
  // avis : relancé tant qu'un seul chiffre de l'année n'est pas prouvé
  const f = [{ nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D }];
  assert.equal(impotsNonLus(f, { annee2025: { ...perso.annee2025, notes: [prouvee(24784)] } })[0].raison, 'chiffres non vérifiés : à relire avec l’empreinte de la pièce');
  assert.deepEqual(impotsNonLus(f, { annee2025: { ...perso.annee2025, notes: [prouvee(24784), { ...prouvee(28765, null), cle: undefined, libelle: 'Salaires case 1GB' }] } }), []);
  assert.equal(impotsNonLus(f, {})[0].raison, 'jamais lu');
});

test('V2 : un statut « vérifié » posé à la main est refusé partout', async () => {
  assert.ok(refuserStatutSaisi({ statut: 'vérifié' }));
  assert.ok(refuserStatutSaisi({ verifie: true }));
  assert.equal(refuserStatutSaisi({ valeur: 1 }), null);
  assert.match(/** @type {any} */ (controlerEnregistrement({ ...BON, statut: 'vérifié' })).erreur, /jamais à la main/);
  assert.match(/** @type {any} */ (controlerSaisie({ site: 'Ameli', module: 'perso', statut: 'vérifié' })).erreur, /jamais à la main/);
  assert.match(/** @type {any} */ (ajouterSite([], { site: 'Ameli', module: 'perso', verifie_le: '2026-12-06' }, '2026-12-06')).erreur, /jamais à la main/);
  assert.match((await noterChiffre({ an: 2025, libelle: 'X', montant: 1, source: 'avis', statut: 'vérifié' }, depot().m)).erreur, /jamais à la main/);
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
const ecran = (liste, auj) => {
  const ctx = { globalThis: {} };
  vm.runInNewContext(lire('public/sites.js'), ctx);
  return ctx.globalThis.QGSites.html({ colonnes: COLONNES.map(([cle, titre]) => ({ cle, titre })), modules: ['perso'], sites: tableauSites(liste, {}, auj), casesSansSite: 0 });
};

test('V2 (sites) : passage du robot en panne = « contrôle impossible », gris ; un passage réussi efface ; alerte à 8 jours', () => {
  const liste = verifie(), id = liste[0].id;
  const p = /** @type {any} */ (noterPassage(liste, id, null, '2026-12-02T10:00:00.000Z'));
  assert.equal(p.impossible, true);
  assert.equal(statutSite(p.site, '2026-12-02'), 'contrôle impossible');
  assert.equal(couleur(statutSite(p.site, '2026-12-02')), 'gris');
  const vide = /** @type {any} */ (noterPassage(p.liste, id, { identifiant: '', mode: '' }, '2026-12-03T10:00:00.000Z'));
  assert.equal(vide.site.impossible_depuis, '2026-12-02T10:00:00.000Z');
  assert.equal(tableauSites(vide.liste, {}, '2026-12-09')[0].alerte, false);
  assert.equal(tableauSites(vide.liste, {}, '2026-12-11')[0].alerte, true);
  const ok = /** @type {any} */ (noterPassage(vide.liste, id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, '2026-12-12T10:00:00.000Z'));
  assert.equal(statutSite(ok.site, '2026-12-12'), 'vérifié');
  assert.equal(tableauSites(ok.liste, {}, '2026-12-12')[0].alerte, false);
});

test('1re relecture 5 : lecture à moitié vide = « contrôle impossible » ; fiche à champ vide = pas un écart ; vrai écart = rouge', () => {
  const liste = verifie(), id = liste[0].id;
  for (const vu of [{ identifiant: FICHE.identifiant }, { identifiant: FICHE.identifiant, mode: '' }, { mode: FICHE.mode }]) {
    const p = /** @type {any} */ (noterPassage(liste, id, vu, '2026-12-02T10:00:00.000Z'));
    assert.equal(statutSite(p.site, '2026-12-02'), 'contrôle impossible', JSON.stringify(vu));
    assert.equal(p.site.ecart_le, null);
  }
  const e = /** @type {any} */ (noterPassage(liste, id, { identifiant: 'autre@exemple.invalid' }, '2026-12-02T10:00:00.000Z'));
  assert.equal(statutSite(e.site, '2026-12-02'), 'à revérifier');
  assert.deepEqual(e.ecartsReels, ['identifiant']);
  const sans = /** @type {any} */ (ajouterSite([], { ...FICHE, identifiant: '' }, '2026-12-01T09:00:00.000Z')).liste;
  const f = /** @type {any} */ (noterPassage(sans, sans[0].id, { identifiant: 'x@exemple.invalid', mode: FICHE.mode }, '2026-12-02T10:00:00.000Z'));
  assert.deepEqual(f.ecartsReels, []); assert.equal(f.site.ecart_le, null);
  assert.equal(statutSite(f.site, '2026-12-02'), 'non vérifié');
});

test('2e relecture 6 : un écart non résolu reste rouge pendant une panne ; l’écran montre « écart + contrôle impossible depuis … »', () => {
  const liste = verifie(), id = liste[0].id;
  const e = /** @type {any} */ (noterPassage(liste, id, { identifiant: 'autre@exemple.invalid', mode: FICHE.mode }, '2026-12-02T10:00:00.000Z'));
  const p = /** @type {any} */ (noterPassage(e.liste, id, null, '2026-12-03T10:00:00.000Z'));
  assert.equal(statutSite(p.site, '2026-12-03'), 'à revérifier', 'rouge, jamais gris');
  assert.equal(couleur(statutSite(p.site, '2026-12-03')), 'rouge');
  const ligne = tableauSites(p.liste, {}, '2026-12-03')[0];
  assert.equal(ligne.ecartEtPanne, true);
  assert.match(ecran(p.liste, '2026-12-03'), /écart \+ contrôle impossible depuis le 03\/12\/2026/);
  // passage réussi : écart résolu, plus rien
  const ok = /** @type {any} */ (noterPassage(p.liste, id, { identifiant: FICHE.identifiant, mode: FICHE.mode }, '2026-12-04T10:00:00.000Z'));
  assert.equal(statutSite(ok.site, '2026-12-04'), 'vérifié');
  assert.doesNotMatch(ecran(ok.liste, '2026-12-04'), /écart \+ contrôle impossible/);
});

test('1re relecture 6 : l’alerte « plus de 7 jours » est affichée à l’écran des sites', () => {
  const liste = verifie(), id = liste[0].id;
  const p = /** @type {any} */ (noterPassage(liste, id, null, '2026-12-02T10:00:00.000Z'));
  assert.doesNotMatch(ecran(p.liste, '2026-12-09'), /contrôle impossible depuis plus de 7 jours/);
  assert.match(ecran(p.liste, '2026-12-10'), /alerte : contrôle impossible depuis plus de 7 jours/);
});

test('1re relecture 7 : un site rouvert repart « non vérifié », sans la panne d’avant', () => {
  const liste = verifie(), id = liste[0].id;
  const p = /** @type {any} */ (noterPassage(liste, id, null, '2026-12-02T10:00:00.000Z')).liste;
  const clos = /** @type {any} */ (retirerSite(p, id, 'compte fermé', '2026-12-03T10:00:00.000Z')).liste;
  const r = /** @type {any} */ (ajouterSite(clos, FICHE, '2026-12-20T10:00:00.000Z'));
  assert.equal(r.site.impossible_depuis, null);
  assert.equal(statutSite(r.site, '2026-12-20'), 'non vérifié');
  assert.equal(tableauSites(r.liste, {}, '2026-12-20')[0].alerte, false);
});

test('1re relecture 8 : la matrice dit ce que fait le code (case introuvable ou à venir inchangée)', () => {
  const v1 = lire('docs/MATRICE-EXIGENCES.md').split('\n').find((l) => l.startsWith('| V1 |'));
  assert.match(String(v1), /« introuvable » ou « à venir »[^|]*inchangée/);
  const c = (etat) => marquerConnuEtDemande(avance(), { periode: '2026', libelle: '2026', etat }, 2026, [], /perso/, { annee2025: { avis: { avance: 1 } } });
  assert.equal(c('introuvable').etat, 'introuvable');
  assert.equal(c('a_venir').etat, 'a_venir');
  assert.equal(c('manque').etat, 'a_verifier');
});

test('n° 1 (09/12) : un PDF OneDrive de 17 Mo se lit (3 premières pages) ; une image de 17 Mo ou un PDF de plus de 40 Mo restent « trop gros »', async () => {
  const gros = Buffer.alloc(17 * 1024 * 1024, 0x20);
  const pdf = /** @type {any} */ (await avecOneDrive('Acte 17 Mo.pdf', 'application/pdf', gros, () => lireFichierOneDrive('T', 'Acte 17 Mo.pdf')));
  assert.doesNotMatch(String(pdf.erreur || ''), /Trop gros/, 'PDF 17 Mo : plus refusé pour sa taille');
  const img = /** @type {any} */ (await avecOneDrive('photo.png', 'image/png', gros, () => lireFichierOneDrive('T', 'photo.png')));
  assert.match(img.erreur, /Trop gros.*15 Mo/);
  const vrai = globalThis.fetch;
  globalThis.fetch = /** @type {any} */ (async () => new Response(JSON.stringify({ name: 'x.pdf', size: 41 * 1024 * 1024, file: { mimeType: 'application/pdf' } }), { status: 200 }));
  try { assert.match(/** @type {any} */ (await lireFichierOneDrive('T', 'x.pdf')).erreur, /40 Mo/); } finally { globalThis.fetch = vrai; }
  // le robot de nuit (lireContenu sans maxOctets, api/_pieces.js) garde 15 Mo
  const { lireContenu } = await import('../api/_pj.js');
  assert.match(/** @type {any} */ (await lireContenu('application/pdf', gros, { nom: 'Acte 17 Mo.pdf' })).erreur, /Trop gros.*15 Mo/);
});
