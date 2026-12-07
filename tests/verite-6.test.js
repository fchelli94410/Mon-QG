// 6e relecture V1/V2 (07/12/2026) : un seul dictionnaire de libellés connus, le libellé le plus proche décide (A),
// avis réaliste 2025 (B), liste à relire avec le vrai libellé (C), decision_franck relue (D), décisions et conflits (E).
// Un test par scénario (TZ=Europe/Paris, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { montantsDuTexte, contextesDuTexte, montantDansPiece, clePiece, libelleDeCle } from '../api/_verite.js';
import { noterChiffre, marquerConnuEtDemande, avecNotes, chiffresARelire, chiffresAFaireVoir, SOCIETES } from '../api/_gestion.js';

const SHA = '6'.repeat(64), AUTRE = '7'.repeat(64);
const AVIS = 'Avis impot 2025 sur revenus 2024.pdf', RECTIF = 'Avis rectificatif 2025.pdf';
const fiche = (texte, noms = [AVIS]) => ({ noms, le: '2026-12-07T09:00:00.000Z', texte: true, montants: montantsDuTexte(texte), contextes: contextesDuTexte(texte) });
const dans = (texte, montant, q) => montantDansPiece(fiche(texte), montant, q);
const q = (cle) => ({ cle, libelle: libelleDeCle(cle) });
const RFR = q('avis.rfr'), IMPOT = q('avis.impot'), AVANCE = q('avis.avance');
const MAIL1 = 'AAMkADQ5ZTgxYz', MAIL2 = 'AAMkAGI2THVSAAA', ENTREE = '1f0a2b3c4d5e6f708192a3b4c5d6e7f8';
const FRANCK = 'fchelli@altedis.com';
const MAILS = { [MAIL1]: { objet: 'avance 2025', texte: 'Garde le rectificatif : montant de votre avance 2 700 €', de: FRANCK }, [MAIL2]: { objet: 'avance 2025', texte: 'Finalement le premier avis, avis.avance = 2 604 €', de: FRANCK } };
const JOURNAL = { [ENTREE]: { titre: 'Décision avance 2025', texte: 'Avance de janvier : 2 700 €', ecritParFranck: true } };
function depot(pieces) {
  const etat = new Map(Object.entries(pieces));
  const lireMail = async (id) => MAILS[id] || null, lireJournal = async (id) => JOURNAL[id] || null;
  return { m: { etatLire: async (k) => structuredClone(etat.get(k) || {}), etatEcrire: async (k, v) => { etat.set(k, structuredClone(v)); }, lireMail, lireJournal }, chiffres: () => etat.get('chiffres_connus') || {} };
}
const avance = () => SOCIETES.perso.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
const manque = () => ({ periode: '2026', libelle: '2026', etat: 'manque' });

test('6e relecture A (GRAVE) : le libellé connu le plus proche décide ; un autre libellé connu ou aucun → hors contexte', () => {
  assert.equal(dans('Impôt sur le revenu net   Prélèvements sociaux 413', 413, IMPOT), 'hors contexte');
  assert.equal(dans('Impôt sur le revenu net   Prélèvements sociaux 413', 413, q('avis.prelevementsSociaux')), 'oui');
  assert.equal(dans('Impôt sur le revenu net Montant de votre avance 2 604', 2604, IMPOT), 'hors contexte');
  assert.equal(dans('Revenu fiscal de référence Montant de votre avance\n2 604', 2604, RFR), 'hors contexte', 'dessus avec 2 libellés connus');
  for (const l of ['12 % 2 604', '2024 2 604', '94410 Paris 2 604']) assert.equal(dans(`Revenu fiscal de référence\n${l}`, 2604, RFR), 'hors contexte', l);
  // ce qui reste prouvé
  assert.equal(dans('Revenu fiscal de référence\n2 604', 2604, RFR), 'oui');
  assert.equal(dans('Impôt sur le revenu net : 1 234 €', 1234, IMPOT), 'oui');
  assert.equal(dans('Case 1AJ salaires 31 200', 31200, { libelle: 'Salaires (case 1AJ)' }), 'oui');
  assert.equal(dans('Case 1AJ salaires 31 200', 31200, { libelle: 'Revenus de gérant (case 1GB)' }), 'hors contexte');
});

const REALISTE = [
  'AVIS D’IMPÔT 2025 SUR LES REVENUS DE L’ANNÉE 2024',
  'Revenu fiscal de référence 26 749 €',
  'Nombre de parts 2,5',
  'Impôt sur le revenu net 3 120 €',
  'Prélèvements sociaux 413 €',
  'Montant de votre avance (crédits et réductions d’impôt versée en janvier 2025)',
  '2 604 €',
  'Reste à payer 929 €',
].join('\n');

test('6e relecture B : avis réaliste 2025 : chaque case « oui » à sa place, chaque valeur déplacée refusée', () => {
  const vrai = { 'avis.rfr': 26749, 'avis.parts': 2.5, 'avis.impot': 3120, 'avis.prelevementsSociaux': 413, 'avis.avance': 2604, 'avis.solde': 929 };
  for (const [cle, m] of Object.entries(vrai)) assert.equal(dans(REALISTE, m, q(cle)), 'oui', cle);
  for (const [cle] of Object.entries(vrai)) for (const [autre, m] of Object.entries(vrai)) if (autre !== cle) assert.notEqual(dans(REALISTE, m, q(cle)), 'oui', `${m} (${autre}) refusé pour ${cle}`);
});

test('6e relecture C : la liste à relire donne la clé ET le vrai libellé de l’avis, jamais « avis.rfr » seul', () => {
  const perso = { annee2024: { avis: { rfr: 26749, avance: 2604 } } };
  const l = chiffresARelire({}, perso);
  assert.deepEqual(l.map((x) => [x.cle, x.libelle]), [['avis.rfr', 'Revenu fiscal de référence'], ['avis.avance', 'Montant de votre avance']]);
  const notee = chiffresARelire({ annee2024: [{ cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 26749, source: AVIS }] });
  assert.deepEqual(notee.map((x) => [x.cle, x.libelle]), [['avis.rfr', 'Revenu fiscal de référence']]);
  assert.doesNotMatch(JSON.stringify([...l, ...notee].map((x) => x.libelle)), /avis\./);
});

test('6e relecture D : decision_franck sans référence relue (pure forme, mail inconnu, pas de jeton) refusée', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Montant de votre avance 2 604 €'), [clePiece(AUTRE)]: fiche('Montant de votre avance 2 700 €', [RECTIF]) });
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2604, montant_relu: 2604, source: AVIS, empreinte: SHA }, d.m);
  assert.equal((await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, montant_relu: 2700, source: RECTIF, empreinte: AUTRE }, d.m)).a_reverifier, true);
  const essai = (ref, m = d.m) => noterChiffre({ an: 2025, ...AVANCE, montant: 2700, source: RECTIF, decision_franck: ref }, m);
  for (const ref of ['mail de Franck du 07/12/2026', 'mail:AAMkINVENTE0000', `journal:${'0'.repeat(32)}`]) assert.match((await essai(ref)).erreur, /decision_franck refusée : référence non vérifiable/, ref);
  assert.match((await essai(`mail:${MAIL1}`, { ...d.m, lireMail: null })).erreur, /référence non vérifiable.*jeton/);
  assert.ok(d.chiffres().annee2025[0].conflit, 'rien n’a été tranché');
  const r = await essai(`journal:${ENTREE}`);
  assert.equal(r.prouve, true); assert.equal(d.chiffres().annee2025[0].decision.reference.ok, true);
});

test('6e relecture E : nouvelle décision remplace l’ancienne (historique) ; un rectificatif contraire devient un conflit visible', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Montant de votre avance 2 604 €'), [clePiece(AUTRE)]: fiche('Montant de votre avance 2 700 €', [RECTIF]), [clePiece('8'.repeat(64))]: fiche('Montant de votre avance 2 800 €', ['Avis second rectificatif 2025.pdf']) });
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2604, montant_relu: 2604, source: AVIS, empreinte: SHA }, d.m);
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, montant_relu: 2700, source: RECTIF, empreinte: AUTRE }, d.m);
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, source: RECTIF, decision_franck: `mail:${MAIL1}` }, d.m);
  // « déjà tranché » ne bloque pas une nouvelle décision valide de Franck
  const r = await noterChiffre({ an: 2025, ...AVANCE, montant: 2604, source: AVIS, decision_franck: `mail:${MAIL2}` }, d.m);
  assert.equal(r.deja_tranche, undefined); assert.equal(r.prouve, true);
  let n = d.chiffres().annee2025[0];
  assert.equal(n.montant, 2604); assert.equal(n.decision.source, `mail:${MAIL2}`); assert.deepEqual(n.decision.ecarte, [2700]);
  assert.deepEqual(n.historique_decisions.map((x) => x.source), [`mail:${MAIL1}`]);
  // sans decision_franck, la valeur écartée reste « déjà tranché »
  assert.equal((await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, montant_relu: 2700, source: RECTIF, empreinte: AUTRE }, d.m)).deja_tranche, true);
  // un nouvel avis rectificatif prouvé et contraire : conflit visible, jamais un ok silencieux
  const c = await noterChiffre({ an: 2025, ...AVANCE, montant: 2800, montant_relu: 2800, source: 'Avis second rectificatif 2025.pdf', empreinte: '8'.repeat(64) }, d.m);
  assert.equal(c.a_reverifier, true);
  n = d.chiffres().annee2025[0];
  assert.ok(n.conflit && n.conflit.prouve); assert.equal(n.decision.source, `mail:${MAIL2}`, 'l’ancienne décision reste lisible');
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres())).etat, 'a_reverifier');
  assert.equal(chiffresAFaireVoir(d.chiffres()).length, 1);
});
