// Plan de tests agenda § 4 — REL8 (G38, raté R4) : un mail envoyé qui attend une réponse crée l'attente seul si c'est sûr ;
// sinon une question Oui/Non (rang 2 de la file, spec § 4.5) ; jamais de doublon. 20 mails envoyés INVENTÉS (dont le cas R4 :
// une facture de résiliation demandée à un fournisseur d'énergie), avis de l'IA simulé, fausse base en mémoire, aucun réseau.
// La recette (≤ 1 erreur sur les 100 derniers mails envoyés réels) se fait en ligne (plan de tests RB-5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import { brancherBase, attenteDepuisEnvoi, questionAttenteEnvoi } from '../api/_coeur/robots.js';
import { brancherGuichet } from '../api/_coeur/guichet.js';
import { rangFile } from '../api/_coeur/questionsFile.js';
import { coeur } from '../api/_coeur/index.js';

const SUJETS = [
  ['Énergie Exemple', 'Facture de résiliation du compteur', 'creer'], // R4 : jamais suivi à l'époque
  ['Banque Alpha', 'Attestation de prêt pour la mutuelle', 'creer'], ['Agence Beta', 'État des lieux de sortie signé', 'creer'],
  ['Notaire Gamma', 'Projet d’acte de vente', 'creer'], ['Syndic Delta', 'Procès-verbal de l’assemblée', 'creer'],
  ['Assurance Epsilon', 'Remboursement du sinistre', 'creer'], ['Impôts Zeta', 'Échéancier de paiement', 'creer'],
  ['Plombier Eta', 'Devis du chauffe-eau', 'creer'], ['Garage Theta', 'Facture des pneus', 'creer'],
  ['Mairie Iota', 'Copie de l’acte de naissance', 'creer'],
  ['Cousin Paul', 'Photos du week-end', 'question'], ['Club Kappa', 'Inscription au tournoi', 'question'],
  ['Voisin Lambda', 'Clé de la cave', 'question'], ['Libraire Mu', 'Commande du livre', 'question'], ['Coach Nu', 'Horaires de janvier', 'question'],
  ['Ami Xi', 'Merci pour hier', 'rien'], ['Collègue Omicron', 'Voici le document demandé', 'rien'], ['Sœur Pi', 'Bon anniversaire', 'rien'],
  ['Fournisseur Rho', 'Confirmation de commande reçue', 'rien'], ['Agence Sigma', 'Réponse à votre question', 'rien']
];
// 20 mails envoyés inventés et l'avis de l'IA (attente, sûre ou non), comme le rend classerEnvois
const mails = SUJETS.map(([qui, objet, voulu], i) => ({
  m: { id: 'env-' + i, internetMessageId: `<envoi-${i}@exemple.fr>`, conversationId: 'conv-' + i, subject: objet, sentDateTime: '2026-12-07T09:00:00Z', webLink: 'https://outlook.exemple/m' + i,
    toRecipients: [{ emailAddress: { name: qui, address: `contact${i}@domaine${i}.fr` } }] },
  x: { id: String(i + 1), attente: voulu !== 'rien', sur: voulu === 'creer' ? true : voulu === 'question' ? false : undefined, quoi: objet, contact: qui },
  voulu
}));

async function passage(decisionEnvoi) {
  for (const { m, x } of mails) {
    const d = decisionEnvoi(x);
    if (d === 'creer') await attenteDepuisEnvoi(m, x);
    else if (d === 'question') await questionAttenteEnvoi(m, x);
  }
}

test('REL8 : 20 mails envoyés → attente si sûr (10, dont R4), question rang 2 sinon (5), rien sinon (5) ; 0 doublon au 2e passage', async () => {
  const { decisionEnvoi } = await import('../api/_tri_envois.js');
  brancherGuichet({ fiches: async () => [], journal: async () => [], filAvance: async () => null, noterJournal: async () => null, noterFiche: async () => null });
  const base = baseMemoire();
  brancherBase(base);
  try {
    assert.deepEqual(mails.map(({ x }) => decisionEnvoi(x)), mails.map((e) => e.voulu), 'chaque mail a la bonne décision');
    await passage(decisionEnvoi);
    const relances = base.tables.qg_relances;
    assert.equal(relances.length, 10, 'une attente par mail sûr');
    assert.ok(relances.some((r) => /Facture de résiliation/.test(r.objet) && r.source_id === 'envoi:envoi-0@exemple.fr'), 'R4 : la facture de résiliation est suivie');
    const qs = base.tables.qg_questions.filter((q) => q.cle.startsWith('envoi-attente:'));
    assert.equal(qs.length, 5, 'une question par mail douteux');
    for (const q of qs) {
      assert.equal(rangFile(q, '2026-12-08'), 2, 'rang 2 de la file (§ 4.5)');
      assert.match(q.texte, /^Ton mail du 07\/12 à .+, “.+” : tu attends sa réponse \?$/); // C113 (règle 8)
      assert.ok(q.texte.split(/\s+/).length <= 20, '20 mots au plus');
    }
    // 2e passage avec les mêmes mails (tri relancé) : 0 doublon
    await passage(decisionEnvoi);
    assert.equal(base.tables.qg_relances.length, 10, '0 attente en double');
    assert.equal(base.tables.qg_questions.filter((q) => q.cle.startsWith('envoi-attente:')).length, 5, '0 question en double');
    // Oui → l'attente est créée ; Non → rien n'est suivi
    const c = coeur({ base, aujourdhui: () => '2026-12-08' });
    await c.repondre(qs[0].id, 'Oui');
    await c.repondre(qs[1].id, 'Non');
    assert.equal(base.tables.qg_relances.length, 11, 'Oui : une attente de plus ; Non : rien');
    assert.ok(base.tables.qg_relances.some((r) => r.objet === 'Photos du week-end'));
  } finally { brancherBase(null); }
});

test('REL8 : sans avis « sur » (ancienne réponse de l’IA), l’attente est créée comme avant (G38) ; « attente: false » ne crée rien', async () => {
  const { decisionEnvoi } = await import('../api/_tri_envois.js');
  assert.equal(decisionEnvoi({ attente: true }), 'creer');
  assert.equal(decisionEnvoi({ attente: false, sur: true }), 'rien');
  assert.equal(decisionEnvoi(null), 'rien');
  assert.equal(decisionEnvoi({ attente: true, sur: false }), 'question');
  assert.equal(decisionEnvoi({ attente: true, sur: 'false' }), 'question', 'relecture : « false » en texte = pas sûr');
  assert.equal(decisionEnvoi({ attente: 'true', sur: 'non' }), 'question');
  assert.equal(decisionEnvoi({ attente: true, sur: 'true' }), 'creer');
});

test('REL8 : branchement (lecture du code) : la consigne demande « sur », le doute pose la question avant toute création', () => {
  const code = fs.readFileSync(new URL('../api/_tri_envois.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(code, /"attente":true,"sur":true/);
  assert.ok(code.includes("console.warn('question attente', e.message); rates.push({ m, e });"), 'question qui échoue : retentée au passage suivant (comme une attente ratée)');
  const q = code.indexOf("decisionEnvoi(x) === 'question'"), cree = code.indexOf('attenteDepuisEnvoi(m, x)');
  assert.ok(q > 0 && cree > q, 'la question passe avant la création');
});
