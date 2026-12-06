// COL4 (06/12/2026) : un fichier de plus de 7 jours dans la boîte d'arrivée de FCI, Chelsy ou perso devient une question
// « c'est quoi ? » dans la liste des questions (Oui / Non, repondre_question). La réponse est retenue par fournisseur :
// une seule question pour les fichiers d'un même fournisseur, et la règle apprise range seuls les suivants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as B from '../api/_boite_question.js';
import { regleDepuisDecision, classerParRegle } from '../api/_boite_arrivee.js';
import { questionClaire } from '../api/_coeur/api.js';

const MAINTENANT = Date.parse('2026-12-06T09:00:00Z');
const etat = {
  societe: 'fci', nom: 'FCI',
  groupes: [
    { id: 'banque', nom: 'Banque', docs: [{ id: 'releve', nom: 'Relevé Qonto' }], aClasser: [
      { id: 'V1', nom: 'scan 1.pdf', dossier: 'FCI/Banque', modifie: '2026-11-01T10:00:00Z' },
      { id: 'V2', nom: 'scan 2.pdf', dossier: 'FCI/Banque', modifie: '2026-11-03T10:00:00Z' },
      { id: 'R1', nom: 'récent.pdf', dossier: 'FCI/Banque', modifie: '2026-12-04T10:00:00Z' },
      { id: 'S1', nom: 'sans fiche.pdf', dossier: 'FCI/Banque', modifie: 'illisible' }
    ] },
    { id: 'frais', nom: 'Frais', docs: [{ id: 'note', nom: 'Note de frais' }], aClasser: [{ id: 'P1', nom: 'pub.pdf', dossier: 'FCI/Frais', modifie: '2026-10-01T10:00:00Z' }] }
  ]
};
const fiches = new Map([
  ['V1', { id: 'V1', fournisseur: 'Qonto SAS', type_doc: 'releve', confiance: 0.5, bien: 'fci:banque' }],
  ['V2', { id: 'V2', fournisseur: 'QONTO', type_doc: null, confiance: 0.2, bien: 'fci:banque' }],
  ['P1', { id: 'P1', fournisseur: 'Leroy Publicité', type_doc: null, confiance: 0.1, bien: 'fci:frais' }]
]);

test('COL4 : seuls les fichiers de plus de 7 jours (ou sans date lisible) sont demandés ; une question par fournisseur', () => {
  const qs = B.questionsBoite(etat, fiches, 2026, MAINTENANT);
  assert.equal(qs.length, 3, 'Qonto (2 fichiers), fichier sans fiche, Leroy ; le fichier récent attend');
  const qonto = qs.find((q) => q.action.fournisseur === 'Qonto SAS');
  assert.deepEqual(qonto.action.fichiers.sort(), ['V1', 'V2']);
  assert.ok(!qs.some((q) => q.action.fichiers.includes('R1')));
  assert.ok(qs.some((q) => q.action.fichiers.includes('S1')), 'date illisible : jamais « récent »');
  assert.equal(qs[0].action.fichiers.includes('P1'), true, 'le plus vieux d’abord');
});

test('COL4 : question Oui / Non claire, avec la proposition lue dans le contenu quand il y en a une', () => {
  const qs = B.questionsBoite(etat, fiches, 2026, MAINTENANT);
  const qonto = qs.find((q) => q.action.fournisseur === 'Qonto SAS');
  assert.equal(qonto.action.type, 'boite_quoi');
  assert.deepEqual(qonto.action, { type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'banque', doc: 'releve', fichiers: qonto.action.fichiers, fournisseur: 'Qonto SAS' });
  assert.match(qonto.texte, /^Fichier « scan 1\.pdf » et 1 autre : c'est « Relevé Qonto » \?/);
  assert.match(qonto.contexte.oui, /Qonto SAS/);
  const pub = qs.find((q) => q.action.fichiers.includes('P1'));
  assert.equal(pub.action.doc, null);
  assert.match(pub.texte, /papier pour la compta \?/);
  for (const q of qs) {
    assert.ok(q.cle.startsWith('boite:fci:'), q.cle);
    assert.ok(questionClaire({ titre: q.contexte.titre, sous: q.contexte.sous, oui: q.contexte.oui, non: q.contexte.non }), q.contexte.sous);
    assert.ok(q.contexte.sous.length <= 200);
  }
  // nouveau fichier du même fournisseur en attente = nouvelle question (clé différente) qui les reprend tous
  const avecP2 = B.questionsBoite({ ...etat, groupes: [{ ...etat.groupes[1], aClasser: [...etat.groupes[1].aClasser, { id: 'P2', nom: 'pub 2.pdf', modifie: '2026-10-02T00:00:00Z' }] }] }, new Map([...fiches, ['P2', { id: 'P2', fournisseur: 'LEROY publicite' }]]), 2026, MAINTENANT);
  assert.equal(avecP2.length, 1);
  assert.deepEqual(avecP2[0].action.fichiers, ['P1', 'P2']);
  assert.notEqual(avecP2[0].cle, pub.cle);
});

test('COL4 : LMNP non concerné ici (déjà sur son écran) ; participations non plus ; au plus MAX_PAR_SOCIETE questions', () => {
  assert.deepEqual(B.questionsBoite({ ...etat, societe: 'lmnp' }, fiches, 2026, MAINTENANT), []);
  assert.deepEqual(B.questionsBoite({ ...etat, societe: 'participations' }, fiches, 2026, MAINTENANT), []);
  const beaucoup = { ...etat, groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: Array.from({ length: 20 }, (_, i) => ({ id: 'Z' + i, nom: `z${i}.pdf`, modifie: '2026-10-01T00:00:00Z' })) }] };
  assert.equal(B.questionsBoite(beaucoup, new Map(), 2026, MAINTENANT).length, B.MAX_PAR_SOCIETE);
});

test('COL4 : réponse Oui avec proposition → chaque fichier rangé (decider_gestion) et règle du fournisseur apprise', async () => {
  const appels = [];
  const deps = { jeton: async () => 'at', lireDecisions: async () => ({ decisions: { 'fic|V2': 'banque|releve' } }), decider: async (at, soc, an, cle, decision) => { appels.push([soc, an, cle, decision]); return { ok: true }; } };
  const r = await B.repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'banque', doc: 'releve', fichiers: ['V1', 'V2'], fournisseur: 'Qonto SAS' }, 'Oui', deps);
  assert.deepEqual(appels, [['fci', 2026, 'fic|V1', 'banque|releve']], 'V2 déjà tranché : pas réécrit');
  assert.deepEqual(r, { decision: 'banque|releve', ranges: 1, deja_tranches: 1 });
  // la règle retenue par fournisseur (deciderGestion → regleDepuisDecision) range seul le fichier suivant
  const rg = regleDepuisDecision('fic|V1', 'banque|releve', fiches.get('V1'));
  assert.deepEqual(rg, { cle: 'four|banque|qonto', valeur: 'releve' });
  const suivant = classerParRegle({ id: 'V9', nom: 'x.pdf' }, { fournisseur: 'Qonto', periode: '2026-11' }, 'banque', { [rg.cle]: rg.valeur }, [{ id: 'releve' }]);
  assert.equal(suivant.pour, 'releve');
});

test('COL4 : Non avec proposition = rien d’écrit (reste à classer) ; sans proposition : Oui = à suivre, Non = pas pour la compta, retenu par fournisseur', async () => {
  const appels = [];
  const deps = { jeton: async () => 'at', lireDecisions: async () => ({ decisions: {} }), decider: async (at, soc, an, cle, decision) => { appels.push(decision); return { ok: true }; } };
  assert.deepEqual(await B.repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'banque', doc: 'releve', fichiers: ['V1'] }, 'Non', deps), { rien: true, reste_a_classer: 1 });
  assert.deepEqual(appels, []);
  await B.repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'frais', doc: null, fichiers: ['P1'] }, 'Oui', deps);
  await B.repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'frais', doc: null, fichiers: ['P1'] }, 'Non', deps);
  assert.deepEqual(appels, ['suivre', 'ignore']);
  // « pas pour la compta » retenu pour le fournisseur même quand la fiche porte « société:groupe »
  assert.deepEqual(regleDepuisDecision('fic|P1', 'ignore', fiches.get('P1')), { cle: 'four|frais|leroy publicite', valeur: 'ignore' });
});

test('COL4 : sans OneDrive ou décisions illisibles, la réponse échoue (la question reste ouverte), rien n’est écrit à moitié', async () => {
  const action = { type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'banque', doc: 'releve', fichiers: ['V1'] };
  await assert.rejects(() => B.repondreBoite(action, 'Oui', { jeton: async () => null, lireDecisions: async () => ({ decisions: {} }), decider: async () => ({}) }), /OneDrive/);
  await assert.rejects(() => B.repondreBoite(action, 'Oui', { jeton: async () => 'at', lireDecisions: async () => ({ decisions: {}, erreur: 'décisions illisibles' }), decider: async () => ({}) }), /illisibles/);
  await assert.rejects(() => B.repondreBoite(action, 'Oui', { jeton: async () => 'at', lireDecisions: async () => ({ decisions: {} }), decider: async () => ({ erreur: 'sauvegarde trop vieille' }) }), /sauvegarde trop vieille/);
});

test('COL4 : posées chaque nuit dans la liste des questions (garde papiers), réponse exécutée par le cœur', async () => {
  const posees = [];
  const r = await B.poserQuestionsBoite([etat, { societe: 'perso', nom: 'Perso', groupes: [] }, { erreur: 'x' }], 2026, { poser: async (q) => { posees.push(q); return { nouvelle: true }; }, fiches: async () => ({ fiches, erreur: null }), maintenant: MAINTENANT });
  assert.equal(r.posees, 3);
  assert.equal(posees.length, 3);
  const sansCoeur = await B.poserQuestionsBoite([etat], 2026, { poser: null, fiches: async () => ({ fiches, erreur: null }), maintenant: MAINTENANT });
  assert.match(sansCoeur.erreur, /cœur/);
  const garde = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  assert.match(garde, /poserQuestionsBoite\(/);
  const coeur = readFileSync(new URL('../api/_coeur/index.js', import.meta.url), 'utf8');
  assert.match(coeur, /case 'boite_quoi': return \(await import\('\.\.\/_boite_question\.js'\)\)\.repondreBoite\(action, choix\)/);
});
