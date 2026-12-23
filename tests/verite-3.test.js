// 3e relecture V1/V2 (07/12/2026) : état « à revérifier » compté partout, preuve seulement à côté du libellé, deux preuves en
// désaccord = conflit, conflit avec perso.json « à faire voir à Franck » (plus relancé), lecteur de montants, notes non lues.
// Tests de comportement (lancés avec TZ=Europe/Paris, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { montantsDuTexte, contextesDuTexte, montantDansPiece, traiteParNote, clePiece } from '../api/_verite.js';
import { noterChiffre, noterChiffreDans, marquerConnuEtDemande, avecNotes, chiffresARelire, chiffresAFaireVoir, impotsNonLus, valeurConnue, SOCIETES } from '../api/_gestion.js';
import { autocontroleGestion } from '../api/_autocontrole.js';
import { appliquerBoites, etatsBoites, totalDe, CLE_PASSAGES } from '../api/_boites.js';
import { lignesEtatGestion } from '../api/_outils_notes.js';
import { testVraisPerso } from './aide-reglages-prives.js';

const SHA = 'c'.repeat(64), AUTRE = 'd'.repeat(64), SCAN = 'e'.repeat(64);
const AVIS = 'Avis impot 2026 sur revenus 2025.pdf', RECTIF = 'Avis rectificatif 2026.pdf';
const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
const PIECE = (nom = AVIS) => ({ type: 'piece', nom, empreinte: SHA, texte: true, montant_trouve: true });
const prouvee = (x) => ({ cle: 'avis.avance', libelle: 'Avance de janvier', source: AVIS, date: '2026-12-06', relu: true, preuve: PIECE(x.source), methode: 'double lecture', ...x });
const avance = () => SOCIETES.perso.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
const manque = () => ({ periode: '2026', libelle: '2026', etat: 'manque' });
const fiche = (texte, noms = [AVIS]) => ({ noms, le: '2026-12-06T09:00:00.000Z', texte: true, montants: montantsDuTexte(texte), contextes: contextesDuTexte(texte) });
function depot(pieces) {
  const etat = new Map(Object.entries(pieces));
  return { m: { etatLire: async (k) => structuredClone(etat.get(k) || {}), etatEcrire: async (k, v) => { etat.set(k, structuredClone(v)); } }, chiffres: () => etat.get('chiffres_connus') || {} };
}

test('3e relecture 1 (GRAVE) : « à revérifier » est un état connu de l’autocontrôle, des boîtes et des totaux', () => {
  const g = { id: 'g', nom: 'Perso', aClasser: [], compte: { ok: 0, manque: 1, a_verifier: 0, a_venir: 0, introuvable: 0, a_reverifier: 1 }, docs: [
    { id: 'avance', nom: 'Avance', collecte: 'toi', cases: [{ periode: '2026', etat: 'a_reverifier', motif: 'à revérifier : x' }] },
    { id: 'gerance', nom: 'Relevé de gérance', collecte: 'mail', cases: [{ periode: '2026-11', etat: 'manque', limite: '2026-11-30', aDemander: true }] }] };
  const T = Date.parse('2026-12-06T05:10:00Z'), H = 3600e3;
  const panne = etatsBoites({ passages: { altedis: { inbox: new Date(T - 72 * H).toISOString(), junkemail: new Date(T - 72 * H).toISOString(), _premier: new Date(T - 90 * 24 * H).toISOString() } }, maintenant: T });
  appliquerBoites([g], panne, { maintenant: T });
  assert.equal(g.docs[1].cases[0].etat, 'a_verifier', 'boîte en panne : la case mail passe « non vérifié »');
  assert.equal(g.compte.a_reverifier, 1, 'le compte « à revérifier » n’est pas effacé par la boîte en panne');
  const total = totalDe([g]);
  assert.equal(total.a_reverifier, 1);
  for (const v of Object.values(total)) assert.ok(Number.isInteger(v), JSON.stringify(total));
  const a = autocontroleGestion({ groupes: [g], total });
  assert.deepEqual(a.anomalies.filter((x) => /etat_inconnu|compteur_bien_faux|total_faux/.test(x.code)), []);
  assert.equal(autocontroleGestion({ groupes: [{ ...g, compte: { ...g.compte, a_reverifier: 0 } }], total }).anomalies.some((x) => x.code === 'compteur_bien_faux'), true, 'un compte faux est vu');
});

testVraisPerso('3e relecture 1 (GRAVE, bout en bout) : un conflit passe par etatGestion, l’autocontrôle et les totaux', async () => {
  const { etatGestion } = await import('../api/_gestion.js');
  const notes = { annee2025: [prouvee({ montant: 2640 })] }; // perso.json dit 2604
  const sauve = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY }, fetch0 = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  const json = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const vieux = new Date(Date.now() - 72 * 3600e3).toISOString();
  globalThis.fetch = /** @type {any} */ (async (u) => {
    const url = decodeURIComponent(String(u));
    if (url.includes('qg_etat?select=valeur,maj&cle=eq.chiffres_connus')) return json([{ valeur: notes, maj: vieux }]);
    if (url.includes(`qg_etat?select=valeur,maj&cle=eq.${CLE_PASSAGES}`)) return json([{ valeur: { altedis: { inbox: vieux, junkemail: vieux, _premier: '2026-01-01T00:00:00Z' } }, maj: vieux }]);
    if (url.includes('base.test')) return json([]);
    if (url.includes('api.notion.com')) return json({ results: [] });
    return new Response('', { status: 404 });
  });
  let d;
  try { d = await etatGestion('jeton', { societe: 'perso', an: 2026, frais: true }); } finally {
    globalThis.fetch = fetch0;
    if (sauve.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = sauve.u;
    if (sauve.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = sauve.k;
  }
  const l = lignesEtatGestion(d, 'a_reverifier');
  assert.ok(l.some((x) => /perso\.json dit 2604 €, la pièce dit 2640 €/.test(x.motif)), JSON.stringify(l));
  assert.ok(d.total.a_reverifier >= 1, JSON.stringify(d.total));
  for (const v of Object.values(d.total)) assert.ok(Number.isInteger(v), JSON.stringify(d.total));
  const recompte = {};
  for (const g of d.groupes) for (const doc of g.docs) for (const c of doc.cases) recompte[c.etat] = (recompte[c.etat] || 0) + 1;
  assert.equal(d.total.a_reverifier, recompte.a_reverifier);
  assert.deepEqual(d.autocontrole.anomalies.filter((x) => /etat_inconnu|compteur_bien_faux|total_faux/.test(x.code)), []);
  // conflit avec perso.json : à faire voir à Franck, jamais relancé
  assert.ok(d.chiffresAFaireVoir.some((x) => x.perso === 2604 && x.montant === 2640), JSON.stringify(d.chiffresAFaireVoir));
  assert.equal(d.chiffresARelire.some((x) => x.an === 2025 && x.cle === 'avis.avance'), false);
});

test('3e relecture 2 (GRAVE, faux vert) : un nombre de la pièce ne prouve que s’il est à côté du code de la case ou du libellé', async () => {
  const avis = 'Avis d’impôt 2026 sur les revenus 2025\n94410 Saint-Maurice\nLigne 2837 : report\nRevenu fiscal de référence : 24 784 €\nAvance de janvier : 2 837 €';
  const f = fiche(avis);
  assert.equal(montantDansPiece(f, 2837, { cle: 'avis.avance', libelle: 'Avance de janvier' }), 'oui');
  assert.equal(montantDansPiece(f, 24784, { cle: 'avis.avance', libelle: 'Avance de janvier' }), 'hors contexte', 'montant d’une autre case');
  assert.equal(montantDansPiece(f, 2025, { libelle: 'Revenus 2025' }), 'hors contexte', 'une année n’est pas un montant');
  assert.equal(montantDansPiece(f, 94410, { libelle: 'Revenus' }), 'hors contexte', 'un code postal n’est pas un montant');
  assert.equal(montantDansPiece(fiche('Case 1GB : 28 765'), 28765, { libelle: 'Revenus de gérant (case 1GB)' }), 'oui', 'le code de la case suffit');
  assert.equal(montantDansPiece(fiche('Case 1GB salaires 28 765'), 28765, { libelle: 'Revenus de gérant (case 1GB)' }), 'hors contexte', '8e relecture : « salaires », autre libellé connu, après le code');
  assert.equal(montantDansPiece(f, 9999, { libelle: 'Avance de janvier' }), 'non');
  // noter_chiffre : hors contexte = noté « non vérifié », sans refus ; jamais vert
  const d = depot({ [clePiece(SHA)]: f });
  const r = await noterChiffre({ an: 2025, cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 2837, montant_relu: 2837, source: AVIS, empreinte: SHA }, d.m);
  assert.equal(r.erreur, undefined); assert.equal(r.prouve, false); assert.match(r.consigne, /pas à côté du code de la case/);
  const ligne = await noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2837, montant_relu: 2837, source: AVIS, empreinte: SHA }, d.m);
  assert.equal(ligne.prouve, true);
});

test('3e relecture 3 : deux valeurs prouvées différentes pour la même case = conflit rouge, jamais un écrasement', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Avance de janvier : 2 837 €'), [clePiece(AUTRE)]: fiche('Avance de janvier : 2 700 €', [RECTIF]) });
  const n = (montant, source, empreinte) => noterChiffre({ an: 2025, cle: 'avis.avance', libelle: 'Avance de janvier', montant, montant_relu: montant, source, empreinte }, d.m);
  assert.equal((await n(2837, AVIS, SHA)).prouve, true);
  const r = await n(2700, RECTIF, AUTRE);
  assert.equal(r.prouve, false); assert.equal(r.a_reverifier, true); assert.match(r.consigne, /2837 € \/ 2700 €/);
  const gardee = d.chiffres().annee2025[0];
  assert.equal(gardee.montant, 2837, 'rien n’est écrasé'); assert.equal(gardee.conflit.montant, 2700); assert.equal(gardee.conflit.prouve, true);
  const c = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres()));
  assert.equal(c.etat, 'a_reverifier'); assert.match(c.motif, /deux pièces prouvées disent 2837 €.*2700 €/);
  // une relecture du premier montant n'efface pas le conflit
  assert.equal((await n(2837, AVIS, SHA)).a_reverifier, true);
  assert.equal(noterChiffreDans(d.chiffres(), { an: 2025, cle: 'avis.avance', libelle: 'Avance', montant: 2837, source: 'x', relu: true }, '2026-12-07').annee2025[0].conflit.prouve, true);
  assert.match(chiffresAFaireVoir(d.chiffres())[0].decision, /deux pièces prouvées/);
  assert.equal(c.etat === 'ok', false);
});

test('3e relecture 4 : un conflit avec perso.json va dans « à faire voir à Franck », plus relancé ; montants sans le signe', () => {
  const perso = { annee2025: { avis: { avance: 2837 } } };
  const notes = { annee2025: [prouvee({ montant: 2873 })] };
  const f = [{ nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D }];
  assert.deepEqual(chiffresARelire(notes, perso), [], 'plus dans chiffres_a_relire');
  assert.deepEqual(impotsNonLus(f, avecNotes(perso, notes)), [], 'plus dans impotsNonLus');
  const v = chiffresAFaireVoir(notes, perso);
  assert.equal(v.length, 1); assert.match(v[0].decision, /perso\.json dit 2837 €, la pièce dit 2873 €.*à faire voir à Franck/);
  // sans le signe : CSG -163 dans perso.json, lue 163 sur la pièce
  const csg = { annee2025: { revenus: [{ libelle: 'CSG déductible', montant: -163 }] } };
  const n163 = { annee2025: [prouvee({ cle: undefined, libelle: 'CSG déductible', montant: 163 })] };
  assert.deepEqual(chiffresARelire(n163, csg), []);
  assert.deepEqual(chiffresAFaireVoir(n163, csg), []);
  assert.equal(traiteParNote(n163.annee2025, { libelle: 'CSG déductible', montant: -163 }), true);
});

test('3e relecture 5 : traiteParNote compare aussi la clé ou le libellé (une note d’un autre chiffre ne traite rien)', () => {
  const rfr = prouvee({ cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 2837 });
  assert.equal(traiteParNote([rfr], { cle: 'avis.avance', libelle: 'avis.avance', montant: 2837 }), false, 'même montant, autre case');
  assert.equal(traiteParNote([rfr], { cle: 'avis.rfr', libelle: 'avis.rfr', montant: 2837 }), true);
  assert.equal(traiteParNote([prouvee({ cle: undefined, libelle: 'Salaires 1GB', montant: 28765 })], { libelle: 'Revenus de gérant (case 1GB)', montant: 28765 }), true, 'même code de case');
  assert.deepEqual(chiffresARelire({ annee2025: [rfr] }, { annee2025: { avis: { avance: 2837 } } }).map((c) => [c.cle, c.libelle]), [['avis.avance', 'Montant de votre avance']], '6e relecture : clé ET libellé réel');
});

test('3e relecture 6 : le lecteur de montants ne colle pas deux nombres et lit « 2,837.00 »', () => { // inventé
  assert.deepEqual(montantsDuTexte('abattement 2 500 100 %'), [250000]);
  assert.deepEqual(montantsDuTexte('Nombre de parts 2 837 €'), [83700]);
  assert.deepEqual(montantsDuTexte('Total 2,837.00'), [283700]); // inventé
  assert.deepEqual(montantsDuTexte('Avance 2 837 € ; 2837,00 ; 2.837 ; 24 784 ; -163 ; 12,5'), [1250, 16300, 283700, 2478400]); // inventé
  assert.deepEqual(montantsDuTexte('revenus 2025 ; 94410 Saint-Maurice ; 2025 € ; 2030,00'), [202500, 203000]);
});

test('3e relecture 7 : Supabase en panne : chiffres_a_relire vide et « notes non lues » affiché', async () => {
  const { etatGestion } = await import('../api/_gestion.js');
  const sauve = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY }, fetch0 = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  globalThis.fetch = /** @type {any} */ (async (u) => {
    const url = decodeURIComponent(String(u));
    if (url.includes('cle=eq.chiffres_connus')) return new Response('{"message":"panne"}', { status: 503 });
    if (url.includes('base.test')) return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (url.includes('api.notion.com')) return new Response('{"results":[]}', { status: 200 });
    return new Response('', { status: 404 });
  });
  let d;
  try { d = await etatGestion('jeton', { societe: 'perso', an: 2026, frais: true }); } finally {
    globalThis.fetch = fetch0;
    if (sauve.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = sauve.u;
    if (sauve.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = sauve.k;
  }
  assert.deepEqual(d.chiffresARelire, []);
  assert.deepEqual(d.chiffresAFaireVoir, []);
  assert.match(d.chiffresNonLus, /^notes non lues/);
  assert.equal(d.impotsNonLus.length, 0, 'rien de relancé à tort');
  // écran (public/gestion.js, liste « à récupérer ») et outil etat_gestion : la panne est dite
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../public/gestion.js', import.meta.url), 'utf8'), /if \(d\.chiffresNonLus\) lignes\.push\(.*Notes non lues/);
  assert.match(readFileSync(new URL('../api/_outils_notes.js', import.meta.url), 'utf8'), /chiffres_non_lus: d\.chiffresNonLus/);
});

test('3e relecture 8 : une case de perso.json avec une note de scan affiche « illisible, à faire voir à Franck »', () => {
  const scan = { cle: 'avis.avance', libelle: 'Avance de janvier', montant: 2837, source: 'Avis scanne 2025.jpg', date: '2026-12-06', relu: true, a_faire_voir: true, preuve: { type: 'piece', nom: 'Avis scanne 2025.jpg', empreinte: SCAN, texte: false, montant_trouve: false }, methode: 'double lecture' };
  const p = { annee2025: { avis: { avance: 2837 }, notes: [scan] } };
  assert.equal(valeurConnue(avance(), 2026, p).aFaireVoir, true);
  const c = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, p);
  assert.equal(c.etat, 'a_verifier'); assert.match(c.motif, /illisible, à faire voir à Franck/);
});
