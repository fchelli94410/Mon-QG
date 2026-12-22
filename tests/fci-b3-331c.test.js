// Lot FCI-B3-33-1c (plan /mnt/project-files/refaire-zero/fci/plan-B3-33-1c.md v1.1 « pro ») : type du contrat imprimé (« contrat de
// retraite » / « contrat de prévoyance ») lu par le lecteur d'assureur ; compte de la cotisation choisi par ce type pour une ligne reliée
// à ce seul document. Données INVENTÉES (aucun n°, montant ni nom réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReleveAssureur, faitsReleveAssureur, lectureAssureur, VERSION_ASSUREUR } from '../compta/faits/releve-assureur.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { controlerConfigJournal, journalDe } from '../compta/faits/journal.js';

const releve = (type = 'VOTRE CONTRAT DE RETRAITE', extra = '') => `
                                        ${type}
                                        Numéro RA 000000000011
                                        LE TOTAL DES VERSEMENTS BRUTS* EFFECTUÉS EN 2025 S’ÉLÈVE À 20,00 €
   ART 154 BIS DU CGI                 VERSEMENT                     05/01/2025                            10,00 €
                                      VERSEMENT TOTAL               05/02/2025                            10,00 €
${extra}
`; // inventé

test('331c-1 : lecteur : type du contrat lu ; les deux types ou aucun = inconnu ; attestation de paiement sans type', () => {
  assert.equal(lireReleveAssureur(releve()).nature, 'retraite');
  assert.equal(lireReleveAssureur(releve('versées sur votre Contrat de\nprévoyance n°')).nature, 'prevoyance');
  assert.equal(lireReleveAssureur(releve('VOTRE CONTRAT DE RETRAITE', 'voir votre contrat de prévoyance')).nature, null);
  assert.equal(lireReleveAssureur(releve('VOTRE RELEVÉ')).nature, null);
  assert.equal(lireReleveAssureur('ATTESTATION DE PAIEMENT DE COTISATION\ncontrat de retraite\n').nature, null);
  const sha = 'a'.repeat(64);
  const f = faitsReleveAssureur({ texte: releve(), octetsSha: sha, nom: 'n.pdf', id: 'i' });
  const n = f.faits.filter(([, v]) => v.champs.etiquette === 'type-contrat');
  assert.equal(n.length, 1); assert.equal(n[0][1].champs.type_imprime, 'retraite');
  assert.equal(new Set(f.faits.map(([k]) => k)).size, f.faits.length, 'aucune clé de fait en double (position du type ≠ 0)');
  assert.equal(lectureAssureur(f.faits).nature, 'retraite');
  assert.equal(lectureAssureur(f.faits).contrat, 'RA000000000011');
  assert.equal(VERSION_ASSUREUR, 'releve-assureur-v3');
});

// journal
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const D1 = `doc:${'1'.repeat(64)}:${VERSION_ASSUREUR}`, D2 = `doc:${'2'.repeat(64)}:${VERSION_ASSUREUR}`;
const BASE = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { pr: '471000' } };
const T = { regles: ['pr'], noms: { 'NOM RETRAITE': '646001' }, natures: { retraite: '646001', prevoyance: '646002' } };
const lig = (id, lib, statut, preuve) => [id, 'b', '2030-01-05', -1000, lib, 'pr', 'piece', 4, statut, statut === 'reliee' ? 'reliée par total' : 'à prouver', null, preuve];
const run = (lignes, cfg = { ...BASE, compte_libelle: [T] }, assureurs = { [D1]: 'retraite', [D2]: 'prevoyance' }) => journalEntite({ an: 2030, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, assureurs });
const jambe = (r, id) => r.journal.ecritures.find((x) => String(x.source) === id).lignes.find((y) => y.compte !== '512001');

test('331c-2 : ligne reliée à UN document de type connu → compte du type ; statut du classement gardé', () => {
  const r = run([lig('a', 'Prlv ASSUREUR', 'reliee', `total-annuel assureur|${D1} ${D1}`)]);
  assert.equal(jambe(r, 'a').compte, '646001');
  const p = run([lig('p', 'Prlv ASSUREUR', 'reliee', `total-annuel assureur|${D2} ${D2}`)]);
  assert.equal(jambe(p, 'p').compte, '646002');
});

test('331c-3 : à prouver, deux documents, type inconnu, jeton non exact, version ancienne → attente', () => {
  assert.equal(jambe(run([lig('a', 'Prlv ASSUREUR', 'a-prouver', `total-annuel assureur|${D1}`)]), 'a').compte, '471000');
  assert.equal(jambe(run([lig('a', 'Prlv ASSUREUR', 'reliee', `total-annuel assureur|${D1} ${D2}`)]), 'a').compte, '471000');
  assert.equal(jambe(run([lig('a', 'Prlv ASSUREUR', 'reliee', `total-annuel assureur|${D1}`)], undefined, {}), 'a').compte, '471000');
  assert.equal(jambe(run([lig('a', 'Prlv ASSUREUR', 'reliee', `total-annuel assureur|x${D1}`)]), 'a').compte, '471000');
  const vieux = `doc:${'1'.repeat(64)}:releve-assureur-v1`;
  assert.equal(jambe(run([lig('a', 'Prlv ASSUREUR', 'reliee', `total-annuel assureur|${vieux}`)], undefined, { [vieux]: 'retraite' }), 'a').compte, '471000');
});

test('331c-4 : nom et type → même compte : ce compte ; comptes différents : attente « plusieurs »', () => {
  assert.equal(jambe(run([lig('a', 'Prlv NOM RETRAITE', 'reliee', `total-annuel assureur|${D1}`)]), 'a').compte, '646001');
  const r = run([lig('a', 'Prlv NOM RETRAITE', 'reliee', `total-annuel assureur|${D2}`)]);
  assert.equal(jambe(r, 'a').compte, '471000'); assert.match(jambe(r, 'a').raison, /plusieurs/);
});

test('331c-5 : option absente → inchangé ; config réelle valide ; FCI : natures réglées', () => {
  const { natures, ...sans } = T;
  assert.equal(jambe(run([lig('a', 'Prlv ASSUREUR', 'reliee', `total-annuel assureur|${D1}`)], { ...BASE, compte_libelle: [sans] }), 'a').compte, '471000');
  assert.ok(controlerConfigJournal({ ...BASE, compte_libelle: [{ ...T, natures: { sante: '646001' } }] }).some((e) => /natures/.test(e)));
  assert.ok(controlerConfigJournal({ ...BASE, compte_libelle: [{ ...T, natures: { retraite: '64x' } }] }).some((e) => /natures/.test(e)));
  assert.deepEqual(controlerConfigJournal({ ...BASE, compte_libelle: [T] }), []);
  assert.deepEqual(controlerConfigJournal(journalDe('FCI')), [], 'config réelle de FCI valide');
  const f = journalDe('FCI');
  const r = f.compte_libelle.find((x) => x.natures);
  assert.ok(r && /^\d+$/.test(r.natures.retraite) && /^\d+$/.test(r.natures.prevoyance));
});

// ---------- chargement serveur (MOYEN de la relecture du code) : rangement réel → type lu par annuelsControles ----------
import { createHash } from 'node:crypto';
import { rangerDocuments } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { assureursDe } from '../api/_compta_journal_entite.js';

test('331c-6 : assureursDe : documents rangés → doc (version en vigueur) → type ; sans option natures → null', async () => {
  const h = (t) => createHash('sha256').update(t).digest('hex');
  const textes = { a: releve() }, fichiers = [{ id: 'a', nom: 'a' }];
  const faits = creerFaits(stockageMemoire());
  const d = { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: h(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') };
  const r = await rangerDocuments('at', 2025, { documents: [{ id: 'a', empreinte: h(textes.a), texte: textes.a }] }, d, 'FCI', 'assureur');
  assert.equal(r.ok, true);
  const m = await assureursDe(2025, 'FCI', journalDe('FCI'), faits);
  const cles = Object.keys(m);
  assert.equal(cles.length, 1);
  assert.match(cles[0], new RegExp(`^doc:[0-9a-f]{64}:${VERSION_ASSUREUR}$`), 'clé = jeton exact attendu par le journal');
  assert.equal(m[cles[0]], 'retraite');
  assert.equal(await assureursDe(2025, 'FCI', { compte_libelle: [{ regles: ['pr'], noms: {} }] }, faits), null);
});
