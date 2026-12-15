// COL4 (06/12/2026) : un fichier de plus de 7 jours dans la boîte d'arrivée de FCI, Chelsy ou perso devient une question
// « c'est quoi ? » dans la liste des questions (Oui / Non, repondre_question). La réponse est retenue par fournisseur :
// une seule question pour les fichiers d'un même fournisseur ET d'un même type, fiches sûres (paquet homogène, 5 au plus),
// et la règle apprise (seulement pour un paquet homogène) range seuls les suivants.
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

test('COL4 : seuls les fichiers de plus de 7 jours (ou sans date lisible) sont demandés ; fiches douteuses = une question par fichier', () => {
  const qs = B.questionsBoite(etat, fiches, 2026, MAINTENANT);
  assert.equal(qs.length, 4, 'V1 et V2 (Qonto, types différents, confiance < 0,7) séparés, fichier sans fiche, Leroy ; le récent attend');
  assert.ok(qs.every((q) => q.action.fichiers.length === 1));
  assert.ok(qs.every((q) => q.action.regle === false), 'aucune question homogène ici : aucune règle de fournisseur retenue');
  assert.ok(!qs.some((q) => q.action.fichiers.includes('R1')));
  assert.ok(qs.some((q) => q.action.fichiers.includes('S1')), 'date illisible : jamais « récent »');
  assert.equal(qs[0].action.fichiers[0], 'P1', 'le plus vieux d’abord');
});

// fiches sûres : même fournisseur, même type, confiance ≥ 0,7
const SURES = new Map(Array.from({ length: 7 }, (_, i) => ['Q' + i, { id: 'Q' + i, fournisseur: i % 2 ? 'QONTO' : 'Qonto SAS', type_doc: 'releve', confiance: 0.9, bien: 'fci:banque' }]));
const banque = (n, extra = []) => ({ societe: 'fci', nom: 'FCI', groupes: [{ id: 'banque', nom: 'Banque', docs: [{ id: 'releve', nom: 'Relevé Qonto' }],
  aClasser: [...Array.from({ length: n }, (_, i) => ({ id: 'Q' + i, nom: `releve ${i}.pdf`, modifie: `2026-10-0${i + 1}T10:00:00Z` })), ...extra] }] });

test('COL4 : paquet homogène (même fournisseur, même type, confiance ≥ 0,7) : une question, 5 fichiers au plus, tous nommés', () => {
  const qs = B.questionsBoite(banque(7), SURES, 2026, MAINTENANT);
  assert.equal(qs.length, 2, '7 fichiers = un lot de 5 puis un lot de 2');
  assert.deepEqual(qs[0].action.fichiers, ['Q0', 'Q1', 'Q2', 'Q3', 'Q4']);
  assert.deepEqual(qs[1].action.fichiers, ['Q5', 'Q6']);
  for (let i = 0; i < 5; i++) { assert.ok(qs[0].texte.includes(`releve ${i}.pdf`)); assert.ok(qs[0].contexte.sous.includes(`releve ${i}`)); }
  assert.equal(qs[0].action.regle, true);
  assert.equal(qs[0].action.doc, 'releve');
  assert.match(qs[0].contexte.oui, /prochains papiers de Qonto SAS/);
  assert.notEqual(qs[0].cle, qs[1].cle);
  // une pièce douteuse du même fournisseur n'entre pas dans le paquet
  const melange = B.questionsBoite(banque(2, [{ id: 'D1', nom: 'douteux.pdf', modifie: '2026-10-05T00:00:00Z' }]), new Map([...SURES, ['D1', { id: 'D1', fournisseur: 'Qonto', type_doc: 'releve', confiance: 0.5 }]]), 2026, MAINTENANT);
  assert.deepEqual(melange.map((q) => q.action.fichiers), [['Q0', 'Q1'], ['D1']]);
  assert.equal(melange[1].action.regle, false);
});

test('COL4 : clé = fournisseur + type (pas la liste des fichiers) : une nouvelle pièce garde la même question', () => {
  const avant = B.questionsBoite(banque(2), SURES, 2026, MAINTENANT)[0];
  const apres = B.questionsBoite(banque(3), SURES, 2026, MAINTENANT)[0];
  assert.equal(apres.cle, avant.cle);
  assert.deepEqual(apres.action.fichiers, ['Q0', 'Q1', 'Q2']);
});

test('COL4 : question Oui / Non claire, avec la proposition lue dans le contenu quand il y en a une', () => {
  const qs = B.questionsBoite(etat, fiches, 2026, MAINTENANT);
  const v1 = qs.find((q) => q.action.fichiers[0] === 'V1');
  const { paquet, ...act } = v1.action;
  assert.deepEqual(act, { type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'banque', doc: 'releve', fichiers: ['V1'], fournisseur: 'Qonto SAS', regle: false });
  assert.deepEqual(paquet.suite, [], 'une seule proposition lue : après « Non », « pour la compta ? »');
  assert.match(v1.contexte.non, /papier pour la compta/);
  assert.match(v1.texte, /^Fichier « scan 1\.pdf » : c'est « Relevé Qonto » \?/);
  assert.doesNotMatch(v1.contexte.oui, /prochains papiers/, 'fiche douteuse : pas de promesse de règle');
  const pub = qs.find((q) => q.action.fichiers.includes('P1'));
  assert.equal(pub.action.doc, null);
  assert.match(pub.texte, /papier pour la compta \?/);
  for (const q of [...qs, ...B.questionsBoite(banque(7), SURES, 2026, MAINTENANT)]) {
    assert.ok(q.cle.startsWith('boite:fci:'), q.cle);
    assert.ok(questionClaire({ titre: q.contexte.titre, sous: q.contexte.sous, oui: q.contexte.oui, non: q.contexte.non }), q.contexte.sous);
    assert.ok(q.contexte.sous.length <= 200);
  }
});

test('COL4 : LMNP non concerné ici (déjà sur son écran) ; participations non plus ; au plus MAX_PAR_SOCIETE questions', () => {
  assert.deepEqual(B.questionsBoite({ ...etat, societe: 'lmnp' }, fiches, 2026, MAINTENANT), []);
  assert.deepEqual(B.questionsBoite({ ...etat, societe: 'participations' }, fiches, 2026, MAINTENANT), []);
  const beaucoup = { ...etat, groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: Array.from({ length: 20 }, (_, i) => ({ id: 'Z' + i, nom: `z${i}.pdf`, modifie: '2026-10-01T00:00:00Z' })) }] };
  assert.equal(B.questionsBoite(beaucoup, new Map(), 2026, MAINTENANT).length, B.MAX_PAR_SOCIETE);
});

test('COL4 : réponse Oui avec proposition → chaque fichier rangé (decider_gestion) et règle du fournisseur apprise', async () => {
  const appels = [];
  const deps = { jeton: async () => 'at', lireDecisions: async () => ({ decisions: { 'fic|V2': 'banque|releve' } }), decider: async (at, soc, an, cle, decision, o) => { appels.push([soc, an, cle, decision, o.apprendre]); return { ok: true }; } };
  const r = await B.repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'banque', doc: 'releve', fichiers: ['V1', 'V2'], fournisseur: 'Qonto SAS', regle: true }, 'Oui', deps);
  assert.deepEqual(appels, [['fci', 2026, 'fic|V1', 'banque|releve', true]], 'V2 déjà tranché : pas réécrit ; question homogène = règle apprise');
  appels.length = 0;
  await B.repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2026, groupe: 'banque', doc: 'releve', fichiers: ['V1'], fournisseur: 'Qonto SAS', regle: false }, 'Oui', deps);
  assert.equal(appels[0][4], false, 'fiche douteuse : la règle du fournisseur n’est pas apprise');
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
  assert.equal(r.posees, 3, '07/12 (point 2) : S1 (PDF pas encore lu par le robot des fiches) attend sa fiche');
  assert.equal(posees.length, 3);
  assert.equal(r.suivi.fci.fiche_attendue, 1);
  // même clé, question encore ouverte : la nouvelle pièce s'y ajoute ; question déjà répondue : rien
  const ajouts = [];
  const ouverte = { id: 'q1', statut: 'ouverte', version: 3, action: { type: 'boite_quoi', fichiers: ['Q0', 'Q1'] }, contexte: {} };
  const r2 = await B.poserQuestionsBoite([banque(3)], 2026, { poser: async () => ({ nouvelle: false, question: ouverte }), ajouter: async (anc, q) => { ajouts.push([anc.id, q.action.fichiers]); }, fiches: async () => ({ fiches: SURES, erreur: null }), maintenant: MAINTENANT });
  assert.deepEqual(ajouts, [['q1', ['Q0', 'Q1', 'Q2']]]);
  assert.equal(r2.completees, 1);
  await B.poserQuestionsBoite([banque(3)], 2026, { poser: async () => ({ nouvelle: false, question: { ...ouverte, statut: 'repondue' } }), ajouter: async (anc, q) => { ajouts.push(q); }, fiches: async () => ({ fiches: SURES, erreur: null }), maintenant: MAINTENANT });
  assert.equal(ajouts.length, 1);
  const sansCoeur = await B.poserQuestionsBoite([etat], 2026, { poser: null, fiches: async () => ({ fiches, erreur: null }), maintenant: MAINTENANT });
  assert.match(sansCoeur.erreur, /cœur/);
  const garde = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  assert.match(garde, /poserQuestionsBoite\(/);
  assert.match(garde, /base\.modifier\('qg_questions'/);
  const coeur = readFileSync(new URL('../api/_coeur/index.js', import.meta.url), 'utf8');
  assert.match(coeur, /case 'boite_quoi': return \(await import\('\.\.\/_boite_question\.js'\)\)\.repondreBoite\(action, choix, \{ etatLire: .*poser: poserQuestion \}\)/);
});

test('D211 : paquet sûr (fiche lue) = rangé seul comme un expert-comptable, sans question à Franck ; contenu non lu = question', async () => {
  const qs = B.questionsBoite(banque(2), SURES, 2026, MAINTENANT);
  assert.ok(qs.every((q) => q.action.auto === true), 'case proposée par le contenu lu');
  const reponses = [];
  let n = 0;
  const r = await B.poserQuestionsBoite([banque(2)], 2026, { poser: async () => ({ nouvelle: true, question: { id: 'q' + (++n), statut: 'ouverte' } }), repondre: async (id, ch) => { reponses.push([id, ch]); }, fiches: async () => ({ fiches: SURES, erreur: null }), maintenant: MAINTENANT });
  assert.deepEqual(reponses, [['q1', 'Oui']]); assert.equal(r.ranges_seuls, 1); assert.equal(r.posees, 0);
  // sans fournisseur lu (fiche peu sûre) : la question reste pour Franck
  const PEU = new Map([['Q0', { id: 'Q0', fournisseur: null, confiance: 0.3 }]]);
  const q2 = B.questionsBoite(banque(1), PEU, 2026, MAINTENANT);
  assert.equal(q2.length, 1); assert.ok(!q2[0].action.auto);
  // fiche sûre sans case lue, ni proposition : papier de la société gardé (« suivre »)
  const SANS = new Map([['Q0', { id: 'Q0', fournisseur: 'Banque X', type_doc: null, confiance: 0.9 }]]);
  const etatSans = { societe: 'fci', nom: 'FCI', groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: [{ id: 'Q0', nom: 'attestation.pdf', modifie: '2026-10-01T10:00:00Z' }] }] };
  const q3 = B.questionsBoite(etatSans, SANS, 2026, MAINTENANT);
  assert.ok(q3[0].action.auto); assert.equal(q3[0].action.doc, null);
});

test('D211 : les rangés seuls ne prennent pas les 5 places de questions de la société', () => {
  const sures = Array.from({ length: 6 }, (_, i) => ({ id: 'S' + i, nom: `s${i}.pdf`, modifie: `2026-10-0${i + 1}T10:00:00Z` }));
  const F = new Map(sures.map((f, i) => [f.id, { id: f.id, fournisseur: 'Four' + i, type_doc: null, confiance: 0.9 }]));
  const peu = Array.from({ length: 5 }, (_, i) => ({ id: 'P' + i, nom: `p${i}.pdf`, modifie: `2026-09-0${i + 1}T10:00:00Z` }));
  const e = { societe: 'fci', nom: 'FCI', groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: [...peu, ...sures] }] };
  const qs = B.questionsBoite(e, F, 2026, MAINTENANT);
  assert.equal(qs.filter((q) => !q.action.auto).length, 5); assert.equal(qs.filter((q) => q.action.auto).length, 6);
});

test('D211 (relecture) : fichier déjà refusé par Franck = jamais rangé seul ; « suivre » sans case lue n\'apprend pas de règle', () => {
  const SANS = new Map([['Q0', { id: 'Q0', fournisseur: 'Banque X', type_doc: null, confiance: 0.9 }]]);
  const e = { societe: 'fci', nom: 'FCI', groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: [{ id: 'Q0', nom: 'attestation.pdf', modifie: '2026-10-01T10:00:00Z' }] }] };
  const q = B.questionsBoite(e, SANS, 2026, MAINTENANT, { refus: new Map([['Q0', ['banque|releve']]]) });
  assert.ok(!q[0].action.auto);
  const q2 = B.questionsBoite(e, SANS, 2026, MAINTENANT);
  assert.ok(q2[0].action.auto); assert.equal(q2[0].action.regle, false);
});
