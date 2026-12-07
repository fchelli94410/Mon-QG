// 7e relecture V1/V2 (07/12/2026) : règle d'adjacence (le dictionnaire ne connaîtra jamais tous les libellés), ligne du
// dessus seulement sans texte à gauche, decision_franck dont le texte relu nomme la case et le montant (Franck seul),
// délai Graph, liste à relire sans doublon, faux refus réduits (libellé coupé après le montant, numéro de page).
// Un test par scénario (TZ=Europe/Paris, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montantsDuTexte, contextesDuTexte, montantDansPiece, clePiece, libelleDeCle, chiffresARelire } from '../api/_verite.js';
import { verifierReference } from '../api/_chiffres_connus.js';
import { noterChiffre } from '../api/_gestion.js';

const AVIS = 'Avis impot 2025 sur revenus 2024.pdf', RECTIF = 'Avis rectificatif 2025.pdf', SHA = '9'.repeat(64), AUTRE = 'a'.repeat(64);
const fiche = (texte, noms = [AVIS]) => ({ noms, le: '2026-12-07T09:00:00.000Z', texte: true, montants: montantsDuTexte(texte), contextes: contextesDuTexte(texte) });
const dans = (texte, montant, q) => montantDansPiece(fiche(texte), montant, q);
const q = (cle) => ({ cle, libelle: libelleDeCle(cle) });
const RFR = q('avis.rfr'), IMPOT = q('avis.impot'), AVANCE = q('avis.avance'), SOLDE = q('avis.solde');

test('7e relecture 1 (GRAVE) : entre le libellé et le montant, seulement séparateurs et mots de liaison', () => {
  assert.equal(dans('Impôt sur le revenu net avant crédits d’impôt 3 200', 3200, IMPOT), 'hors contexte');
  assert.equal(dans('Impôt net avant réductions 3 500', 3500, IMPOT), 'hors contexte');
  assert.equal(dans('Avance immédiate crédit services 1 200', 1200, AVANCE), 'hors contexte');
  assert.equal(dans('Remboursement de frais 80', 80, q('avis.rembourse')), 'hors contexte');
  assert.equal(dans('Revenu fiscal de référence   Revenu brut global   31 000', 31000, RFR), 'hors contexte');
  // séparateurs et mots de liaison permis
  assert.equal(dans('Revenu fiscal de référence du foyer : 26 749 €', 26749, RFR), 'oui');
  assert.equal(dans('Reste à payer en euros = 929', 929, SOLDE), 'oui');
  assert.equal(dans('Impôt sur le revenu net . 3 120 €', 3120, IMPOT), 'oui');
});

test('7e relecture 2 (GRAVE) : la ligne du dessus seulement si rien n’est écrit à gauche du montant ; libellé collé au montant d’avant', () => {
  assert.equal(dans('Revenu fiscal de référence\nRevenu brut global 31 000 €', 31000, RFR), 'hors contexte');
  assert.equal(dans('Impôt sur le revenu net\nTotal de l’impôt à payer 3 900', 3900, IMPOT), 'hors contexte');
  assert.equal(dans('Reste à payer\nMontant de la majoration 120 €', 120, SOLDE), 'hors contexte');
  assert.equal(dans('2 604 € Montant de votre avance 1 000 €', 1000, AVANCE), 'hors contexte');
  assert.equal(dans('Revenu fiscal de référence\n26 749 €', 26749, RFR), 'oui', 'rien à gauche : le dessus compte');
  assert.equal(dans('Revenu fiscal de référence\n: 26 749 €', 26749, RFR), 'oui');
});

const FRANCK = 'fchelli@altedis.com', M = 'AAMkDECISION01', J = '2f0a2b3c4d5e6f708192a3b4c5d6e7f8';
const AV = { montant: 2700, cle: 'avis.avance', libelle: 'Montant de votre avance' };
test('7e relecture 3 : decision_franck : le texte relu nomme le montant et la case ; journal écrit par Franck ; mail venu de Franck', async () => {
  const mail = (x) => ({ lireMail: async () => ({ objet: 'avance', de: FRANCK, texte: 'Garde 2 700 € pour le montant de votre avance', ...x }) });
  assert.equal((await verifierReference(`mail:${M}`, mail({}), AV)).ok, true);
  assert.equal((await verifierReference(`mail:${M}`, mail({ texte: 'garde avis.avance = 2700' }), AV)).ok, true, 'la clé suffit');
  assert.match(String((await verifierReference(`mail:${M}`, mail({ texte: 'Garde le rectificatif' }), AV)).erreur), /non vérifiable.*montant 2700/);
  assert.match(String((await verifierReference(`mail:${M}`, mail({ texte: 'Garde 2 700 €' }), AV)).erreur), /non vérifiable.*ne nomme pas la case/);
  assert.match(String((await verifierReference(`mail:${M}`, mail({ de: 'claude@robot.fr' }), AV)).erreur), /non vérifiable.*ne vient pas de Franck/);
  assert.match(String((await verifierReference(`mail:${M}`, mail({ brouillon: true }), AV)).erreur), /non vérifiable.*brouillon/, 'un brouillon (brouillon_mail) n’est pas un mail de Franck');
  const journal = (x) => ({ lireJournal: async () => ({ titre: 'Décision', texte: 'Montant de votre avance : 2 700 €', ...x }) });
  assert.equal((await verifierReference(`journal:${J}`, journal({ ecritParFranck: true }), AV)).ok, true);
  assert.match(String((await verifierReference(`journal:${J}`, journal({ ecritParFranck: false }), AV)).erreur), /non vérifiable.*pas été écrite par Franck/, 'noter_journal ou robot');
  assert.match(String((await verifierReference(`journal:${J}`, journal({}), AV)).erreur), /non vérifiable/);
  assert.match(String((await verifierReference(`journal:${J}`, journal({ ecritParFranck: true, texte: 'Décision : avance 2 800 €' }), AV)).erreur), /non vérifiable/);
  // de bout en bout : un mail qui ne nomme pas le montant choisi ne tranche rien
  const etat = new Map([[clePiece(SHA), fiche('Montant de votre avance 2 604 €')], [clePiece(AUTRE), fiche('Montant de votre avance 2 700 €', [RECTIF])]]);
  const m = { etatLire: async (k) => structuredClone(etat.get(k) || {}), etatEcrire: async (k, v) => { etat.set(k, structuredClone(v)); }, lireMail: async () => ({ objet: 'avance', de: FRANCK, texte: 'Garde 2 604 € pour le montant de votre avance' }) };
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2604, montant_relu: 2604, source: AVIS, empreinte: SHA }, m);
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, montant_relu: 2700, source: RECTIF, empreinte: AUTRE }, m);
  assert.match((await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, source: RECTIF, decision_franck: `mail:${M}` }, m)).erreur, /decision_franck refusée : référence non vérifiable.*2700/);
  assert.equal((await noterChiffre({ an: 2025, ...AVANCE, montant: 2604, source: AVIS, decision_franck: `mail:${M}` }, m)).prouve, true);
});

test('7e relecture 4 : la lecture Graph d’un mail de décision a un délai de 8 s', () => {
  const src = readFileSync(new URL('../api/_chiffres_connus.js', import.meta.url), 'utf8');
  const f = src.slice(src.indexOf('async function lecteurMailGraph'));
  assert.match(f, /fetch\([^;]*signal: AbortSignal\.timeout\(8000\)/);
});

test('7e relecture 5 : note non prouvée et même chiffre de perso.json au même montant : une seule ligne à relire', () => {
  const perso = { annee2024: { avis: { rfr: 26749, avance: 2604 } } };
  const notes = { annee2024: [{ cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 26749, source: AVIS }] };
  assert.deepEqual(chiffresARelire(notes, perso).map((x) => [x.cle, x.montant, x.source]), [['avis.rfr', 26749, AVIS], ['avis.avance', 2604, 'config/perso.json']]);
  // montant différent : les deux restent à relire
  const autre = { annee2024: [{ ...notes.annee2024[0], montant: 26750 }] };
  assert.equal(chiffresARelire(autre, perso).filter((x) => x.cle === 'avis.rfr').length, 2);
});

test('7e relecture 6 : faux refus réduits : libellé coupé après le montant, numéro de page', () => {
  assert.equal(dans('Revenu fiscal de   34 567\nréférence', 34567, RFR), 'oui');
  assert.equal(dans('Revenu fiscal de référence\n34 567 €   Page 1/2', 34567, RFR), 'oui');
  assert.deepEqual(montantsDuTexte('34 567 €   Page 1/2'), [3456700], 'un numéro de page n’est pas un montant');
  // sans risque : la coupure ne prouve pas un autre libellé, ni un montant suivi d'autre chose
  assert.equal(dans('Revenu fiscal de   34 567\nréférence', 34567, AVANCE), 'hors contexte');
  assert.equal(dans('Revenu fiscal de   34 567 Total\nréférence', 34567, RFR), 'hors contexte');
  assert.equal(dans('Impôt   34 567\nsur le revenu net', 34567, RFR), 'hors contexte');
});
