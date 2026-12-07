// 9e relecture V1/V2 (07/12/2026) : libellé officiel 2042 admis après le code (1), année suivie de « : » seulement (2),
// la note garde sa clé après un choix de Franck (3), un conflit passe avant une case déposée ou sans objet (4).
// Un test par scénario (TZ=Europe/Paris, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { montantsDuTexte, contextesDuTexte, montantDansPiece, clePiece, libelleDeCle } from '../api/_verite.js';
import { noterChiffre, marquerConnuEtDemande, avecNotes, SOCIETES } from '../api/_gestion.js';
import { trancher } from '../api/_trancher.js';
import { autocontroleGestion } from '../api/_autocontrole.js';
import { appliquerBoites, totalDe } from '../api/_boites.js';

const AVIS = 'Avis impot 2025 sur revenus 2024.pdf', RECTIF = 'Avis rectificatif 2025.pdf', SHA = 'd'.repeat(64), AUTRE = 'e'.repeat(64);
const fiche = (texte, noms = [AVIS]) => ({ noms, le: '2026-12-07T09:00:00.000Z', texte: true, montants: montantsDuTexte(texte), contextes: contextesDuTexte(texte) });
const dans = (texte, montant, q) => montantDansPiece(fiche(texte), montant, q);
const GB = { libelle: 'Revenus de gérant (case 1GB)' }, AVANCE = { cle: 'avis.avance', libelle: libelleDeCle('avis.avance') };

test('9e relecture 1 : après le code, les mots du libellé officiel 2042 de la case sont admis ; les autres limités à 3', () => {
  assert.equal(dans('1GB Revenus des gérants et associés 27 655', 27655, GB), 'oui');
  assert.equal(dans('1GB Revenus des gérants et associés (art. 62 du CGI) 27 655 €', 27655, GB), 'oui', '« art. 62 » n’est pas un montant');
  assert.equal(dans('Case 1GB salaires 27 655', 27655, GB), 'hors contexte', 'autre libellé connu');
  assert.equal(dans('1GB Total imposable 27 655', 27655, GB), 'hors contexte', 'mots de montant');
  assert.equal(dans('1GB Revenus des gérants et associés montant brut 27 655', 27655, GB), 'hors contexte');
  assert.equal(dans('1AJ Salaires et assimilés traitements salaires 31 200', 31200, { libelle: 'Salaires (case 1AJ)' }), 'oui');
  assert.equal(dans('1AJ Revenus des gérants et associés 31 200', 31200, { libelle: 'Salaires (case 1AJ)' }), 'hors contexte', 'libellé officiel d’une AUTRE case : plus de 3 mots');
});

test('9e relecture 2 : l’année n’est admise que suivie directement de « : »', () => {
  assert.equal(dans('Montant de votre avance 2025 1 000 €', 1000, AVANCE), 'hors contexte');
  assert.equal(dans('Montant de votre avance 2025 : 1 000 €', 1000, AVANCE), 'oui');
  assert.equal(dans('Montant de votre avance 2025 = 1 000 €', 1000, AVANCE), 'hors contexte');
});

function depot() {
  const etat = new Map([[clePiece(SHA), fiche('Montant de votre avance 2 604 €')], [clePiece(AUTRE), fiche('Montant de votre avance 2 700 €', [RECTIF])]]);
  return { m: { etatLire: async (k) => structuredClone(etat.get(k) || {}), etatEcrire: async (k, v) => { etat.set(k, structuredClone(v)); } }, chiffres: () => etat.get('chiffres_connus') || {} };
}
async function conflit(d) {
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2604, montant_relu: 2604, source: AVIS, empreinte: SHA }, d.m);
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, montant_relu: 2700, source: RECTIF, empreinte: AUTRE }, d.m);
}

test('9e relecture 3 : un choix de Franck sans clé dans le POST garde la clé de la note', async () => {
  const d = depot();
  await conflit(d);
  const r = await trancher({ an: 2025, libelle: AVANCE.libelle, montant: 2700 }, d.m, '2026-12-07T12:00:00.000Z');
  assert.equal(r.ok, true);
  const l = d.chiffres().annee2025;
  assert.equal(l.length, 1); assert.equal(l[0].cle, 'avis.avance'); assert.equal(l[0].decision.montant, 2700);
});

test('9e relecture 4 : un conflit « à revérifier » passe avant une case déposée ou décidée sans objet, et il est compté', async () => {
  const d = depot();
  await conflit(d);
  const doc = SOCIETES.perso.groupes.flatMap((g) => g.docs).find((x) => x.id === 'avance');
  const perso = avecNotes({}, d.chiffres());
  for (const etat of ['ok', 'introuvable', 'manque']) {
    const c = marquerConnuEtDemande(doc, { periode: '2026', libelle: '2026', etat, ...(etat === 'ok' ? { fichiers: [{ nom: 'avis.pdf', lien: 'x' }] } : {}) }, 2026, [], /perso/, perso);
    assert.equal(c.etat, 'a_reverifier', etat); assert.match(c.motif, /à revérifier/);
  }
  assert.equal(marquerConnuEtDemande(doc, { periode: '2026', libelle: '2026', etat: 'a_venir' }, 2026, [], /perso/, perso).etat, 'a_venir');
  // l'autocontrôle et les boîtes comptent la case « à revérifier » comme les autres (même une case déposée avant)
  const c = marquerConnuEtDemande(doc, { periode: '2026', libelle: '2026', etat: 'ok', fichiers: [{ nom: 'avis.pdf', lien: 'x' }] }, 2026, [], /perso/, perso);
  const groupes = [{ id: 'g', nom: 'Impôts', docs: [{ id: 'avance', nom: 'Avance', boite: 'b', cases: [c, { periode: '2026', etat: 'manque', limite: '2026-12-31' }] }], compte: { ok: 0, manque: 1, a_verifier: 0, a_venir: 0, introuvable: 0, a_reverifier: 1 }, aClasser: [] }];
  const trous = appliquerBoites(groupes, [{ id: 'b', adresse: 'b@x', etat: 'panne', lue: false, dernierReussi: '2026-01-01T00:00:00Z', message: 'boîte non lue' }], { conf: { margeJours: 0 } });
  assert.equal(trous.length, 1);
  assert.deepEqual(groupes[0].docs[0].cases.map((x) => x.etat), ['a_reverifier', 'a_verifier'], 'la boîte ne touche pas au conflit');
  assert.equal(groupes[0].compte.a_reverifier, 1);
  const total = totalDe(groupes);
  assert.equal(total.a_reverifier, 1);
  assert.equal(autocontroleGestion({ groupes, total }).ok, true);
  assert.equal(autocontroleGestion({ groupes: [{ ...groupes[0], compte: { ...groupes[0].compte, a_reverifier: 0 } }], total }).ok, false, 'un compte faux est vu');
});
