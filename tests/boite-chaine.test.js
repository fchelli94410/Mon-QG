// Point 2 (COL4, 07/12/2026) : « pour un fichier inconnu, poser la question « c'est quoi ? » une seule fois, puis retenir la réponse ».
// Fini = 0 fichier sans statut, contrôlé chaque nuit. Cas réels (noms des fichiers de Franck, catalogue réel config/gestion.json) :
// - un papier rangé dans le dossier d'un groupe mais dont la case est dans un autre (relevé PER dans « Revenus 2025 », lu par le
//   groupe « Déclaration », case « per » du groupe « justificatifs ») est rangé seul quand sa fiche du contenu est sûre ;
// - sinon une chaîne Oui / Non : 2 propositions lues au plus (contenu, puis sous-dossier), puis « pour la compta ? » ; chaque
//   « Non » est retenu, jamais redemandé ; un fichier n'est jamais dans deux questions ouvertes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as B from '../api/_boite_question.js';
import { SOCIETES, cheminsGroupe, etatDepuisFichiers } from '../api/_gestion.js';
import { ficheDepuisIA, aRelire, sourceLecture } from '../api/_pieces.js';

const MAINTENANT = Date.parse('2026-12-07T09:00:00Z');
const perso = SOCIETES.perso;
const RACINE = '03 - Finances personnelles/31 - Impôts/Revenus 2025';
const groupeDe = (id) => perso.groupes.find((g) => g.id === id);
// état comme le rend etatClassement (docs de chaque groupe avec leurs mots, racines des dossiers suivis)
const etatPerso = (aClasser) => ({
  societe: 'perso', nom: 'Perso', an: 2025, racines: [...new Set(perso.groupes.flatMap((g) => cheminsGroupe(g, 2025, true)))],
  groupes: perso.groupes.map((g) => ({ id: g.id, nom: g.nom, docs: g.docs.map((d) => ({ id: d.id, nom: d.nom, mots: d.mots })), aClasser: g.id === 'declaration' ? aClasser : [] }))
});

test('point 2 : l’IA voit toutes les cases de la société (« groupe|doc ») et une fiche « justificatifs|per » est gardée', () => {
  const docs = [...groupeDe('declaration').docs.map((d) => ({ id: d.id, nom: d.nom, freq: d.freq })), ...groupeDe('justificatifs').docs.map((d) => ({ id: `justificatifs|${d.id}`, nom: d.nom, freq: d.freq }))];
  const f = ficheDepuisIA({ type_doc: 'justificatifs|per', periode: '2025', confiance: 0.92, fournisseur: 'La Mondiale' }, { docs, biens: [{ id: 'perso:declaration' }], bienSource: 'perso:declaration' });
  assert.equal(f.type_doc, 'justificatifs|per');
  assert.equal(ficheDepuisIA({ type_doc: 'inventé|x', confiance: 0.9 }, { docs }).type_doc, null, 'hors liste : jamais gardé');
  assert.equal(sourceLecture({ docs }), 'contenu-societe');
  assert.equal(sourceLecture({ docs: [{ id: 'loyer' }] }), 'contenu', 'LMNP : inchangé');
  const code = readFileSync(new URL('../api/_pieces.js', import.meta.url), 'utf8');
  assert.match(code, /id: `\$\{x\.id\}\|\$\{d\.id\}`/, 'fichiersGestion donne les cases des autres groupes');
});

test('point 2 : fiche perso lue avec l’ancienne liste (seul groupe), sans case sûre → relue une fois ; lue avec la liste large → jamais en boucle', () => {
  const f = { id: 'A', bien: 'perso:declaration', modifie: '2026-11-02T10:00:00Z' };
  const base = { id: 'A', modifie: '2026-11-02T10:00:00Z', lu_le: '2026-12-07T03:00:00Z', erreur: null };
  const large = { ...f, docs: [{ id: 'avis' }, { id: 'justificatifs|per' }] };
  assert.equal(aRelire({ ...base, source: 'contenu', type_doc: null, confiance: 0.2 }, large, MAINTENANT), true);
  assert.equal(aRelire({ ...base, source: 'contenu', type_doc: 'avis', confiance: 0.95 }, large, MAINTENANT), false, 'case sûre : gardée');
  assert.equal(aRelire({ ...base, source: 'contenu', lu_le: '2026-12-07T22:00:00Z', type_doc: null, confiance: 0.2 }, large, MAINTENANT), false, 'lue après la liste large : jamais en boucle');
  assert.equal(aRelire({ ...base, source: 'contenu', type_doc: null, confiance: 0.2 }, { ...f, docs: [{ id: 'loyer' }] }, MAINTENANT), false, 'LMNP : inchangé');
  assert.equal(aRelire({ ...base, source: 'franck', type_doc: null }, large, MAINTENANT), false);
});

test('point 2 : relevé PER rangé dans « Revenus 2025 », fiche sûre « justificatifs|per » → rangé seul dans sa case (plus à classer)', () => {
  const lus = new Map(perso.groupes.flatMap((g) => cheminsGroupe(g, 2025, true)).map((c) => [c, { fichiers: [] }]));
  const per = { id: 'PER1', nom: 'Relevé annuel de situation.pdf', dossier: `${RACINE}/Divers`, modifie: '2026-03-01T10:00:00Z' };
  const doute = { id: 'D1', nom: 'Attestation fiscale.pdf', dossier: `${RACINE}/Divers`, modifie: '2026-03-01T10:00:00Z' };
  lus.set(RACINE, { fichiers: [per, doute] });
  const fiches = new Map([
    ['PER1', { id: 'PER1', type_doc: 'justificatifs|per', periode: '2025', confiance: 0.92, bien: 'perso:declaration', fournisseur: 'La Mondiale' }],
    ['D1', { id: 'D1', type_doc: 'justificatifs|per', periode: '2025', confiance: 0.5, bien: 'perso:declaration' }]
  ]);
  const e = etatDepuisFichiers(perso, lus, 2025, '2026-12-07', {}, [], [], undefined, fiches, null);
  const tous = e.groupes.flatMap((g) => g.aClasser.map((f) => f.id));
  assert.ok(!tous.includes('PER1'), 'fiche sûre : rangé, plus « à classer »');
  assert.ok(tous.includes('D1'), 'fiche douteuse : reste à classer (question)');
  const caseper = e.groupes.find((g) => g.id === 'justificatifs').docs.find((d) => d.id === 'per').cases[0];
  assert.ok((caseper.fichiers || []).some((f) => f.nom === per.nom), JSON.stringify(caseper));
  // le choix de Franck passe toujours avant la fiche
  const e2 = etatDepuisFichiers(perso, lus, 2025, '2026-12-07', { 'fic|PER1': 'ignore' }, [], [], undefined, fiches, null);
  assert.ok(!(e2.groupes.find((g) => g.id === 'justificatifs').docs.find((d) => d.id === 'per').cases[0].fichiers || []).some((f) => f.nom === per.nom));
});

test('point 2 : propositions lues (contenu puis sous-dossier), 2 au plus, autre groupe nommé', () => {
  const f = { id: 'AG', nom: '2025 - relevé.pdf', dossier: `${RACINE}/Retraite AG2R`, modifie: '2026-02-01T10:00:00Z' };
  const fiches = new Map([['AG', { id: 'AG', type_doc: 'justificatifs|ifu', confiance: 0.5, fournisseur: 'AG2R La Mondiale' }]]);
  const [q] = B.questionsBoite(etatPerso([f]), fiches, 2025, MAINTENANT);
  assert.equal(q.action.groupe, 'justificatifs');
  assert.equal(q.action.doc, 'ifu', '1re proposition : la case lue dans le contenu');
  assert.deepEqual(q.action.paquet.suite.map((c) => c.doc), ['per'], '2e : le sous-dossier « Retraite AG2R » (mots de la case PER)');
  assert.match(q.texte, /\(Justificatifs des revenus de l’année\) \?$/);
  assert.match(q.contexte.non, /ensuite si c'est « Plan d’épargne retraite|ensuite si c'est « /);
  assert.ok(q.cle.endsWith(':justificatifs|ifu'));
  // fichier posé à la racine du dossier suivi : son dossier ne propose rien ; sans fiche : « pour la compta ? »
  const [r] = B.questionsBoite(etatPerso([{ ...f, id: 'R', dossier: RACINE }]), new Map(), 2025, MAINTENANT);
  assert.equal(r.action.doc, null);
  assert.ok(r.cle.endsWith(':compta'));
});

test('point 2 : « Non » retenu puis question suivante tout de suite ; au bout, « pour la compta ? » ; jamais redemandé', async () => {
  const f = { id: 'AG', nom: '2025 - relevé.pdf', dossier: `${RACINE}/Retraite AG2R`, modifie: '2026-02-01T10:00:00Z' };
  const fiches = new Map([['AG', { id: 'AG', type_doc: 'justificatifs|ifu', confiance: 0.5 }]]);
  const kv = new Map(), posees = [];
  const deps = { etatLire: async (c) => kv.get(c) || null, etatEcrire: async (c, v) => { kv.set(c, v); }, poser: async (q) => { posees.push(q); return { nouvelle: true }; } };
  const [q1] = B.questionsBoite(etatPerso([f]), fiches, 2025, MAINTENANT);
  const r1 = await B.repondreBoite(q1.action, 'Non', deps);
  assert.equal(r1.refuse, 'justificatifs|ifu');
  assert.deepEqual(kv.get('boite-non:perso:AG').refuses, ['justificatifs|ifu']);
  assert.equal(posees[0].action.doc, 'per');
  assert.notEqual(posees[0].cle, q1.cle);
  const r2 = await B.repondreBoite(posees[0].action, 'Non', deps);
  assert.equal(r2.suivante, posees[1].cle);
  assert.equal(posees[1].action.doc, null, 'après 2 propositions : « pour la compta ? »');
  assert.match(posees[1].texte, /papier pour la compta \?$/);
  assert.deepEqual(kv.get('boite-non:perso:AG').refuses, ['justificatifs|ifu', 'justificatifs|per']);
  // la nuit d'après : mêmes refus relus → même question « compta » (même clé, jamais une 2e), aucune proposition refusée reposée
  const refus = new Map([['AG', kv.get('boite-non:perso:AG').refuses]]);
  const [q3] = B.questionsBoite(etatPerso([f]), fiches, 2025, MAINTENANT, { refus });
  assert.equal(q3.cle, posees[1].cle);
  // réponse finale : un statut pour le fichier (à suivre ou pas pour la compta)
  const ecrits = [];
  const dOui = { jeton: async () => 'at', lireDecisions: async () => ({ decisions: {} }), decider: async (at, soc, an, cle, d) => { ecrits.push([cle, d]); return { ok: true }; } };
  await B.repondreBoite(posees[1].action, 'Oui', dOui);
  await B.repondreBoite(posees[1].action, 'Non', dOui);
  assert.deepEqual(ecrits, [['fic|AG', 'suivre'], ['fic|AG', 'ignore']]);
  // « Oui » à une proposition d'un autre groupe : rangé dans ce groupe (fic|… → justificatifs|per)
  ecrits.length = 0;
  await B.repondreBoite(posees[0].action, 'Oui', dOui);
  assert.deepEqual(ecrits, [['fic|AG', 'justificatifs|per']]);
  // cœur absent au moment du « Non » : erreur, la question reste ouverte (rien de perdu)
  await assert.rejects(() => B.repondreBoite(q1.action, 'Non', {}), /question reste ouverte/);
});

test('point 2 : un fichier déjà dans une question ouverte n’entre dans aucune autre ; 5 questions ouvertes au plus par société', async () => {
  const fs = Array.from({ length: 8 }, (_, i) => ({ id: 'F' + i, nom: `papier ${i}.pdf`, dossier: RACINE, modifie: `2026-01-0${i + 1}T10:00:00Z` }));
  const ouvertes = [{ id: 'q', cle: 'boite:perso:declaration:autre:compta', statut: 'ouverte', action: { type: 'boite_quoi', societe: 'perso', fichiers: ['F0'] } }];
  const posees = [];
  const lues = new Map(fs.map((f) => [f.id, { id: f.id, type_doc: null, confiance: 0 }]));
  const r = await B.poserQuestionsBoite([etatPerso(fs)], 2025, { poser: async (q) => { posees.push(q); return { nouvelle: true }; }, fiches: async () => ({ fiches: lues, erreur: null }),
    historique: async () => ({ refus: new Map(), ouvertes }), maintenant: MAINTENANT, signee: async () => false, alerter: async () => null });
  assert.ok(!posees.some((q) => q.action.fichiers.includes('F0')), 'F0 déjà en question');
  assert.equal(posees.length, 4, '5 au plus, la question déjà ouverte compte');
  assert.equal(r.suivi.perso.deja_en_question, 1);
  assert.equal(new Set(posees.map((q) => q.cle)).size, posees.length, '0 doublon');
  // historique illisible : aucune question pour la société, et c'est dit
  const r2 = await B.poserQuestionsBoite([etatPerso(fs)], 2025, { poser: async () => ({ nouvelle: true }), fiches: async () => ({ fiches: new Map(), erreur: null }),
    historique: async () => { throw new Error('base en panne'); }, maintenant: MAINTENANT, signee: async () => false, alerter: async () => null });
  assert.equal(r2.posees, 0);
  assert.match(r2.erreurs[0], /aucune question posée/);
});

test('point 2 : fichier lisible pas encore lu par le robot des fiches = attend sa fiche ; illisible (pas un PDF ou une image) = demandé', () => {
  const suivi = {};
  const qs = B.questionsBoite(etatPerso([{ id: 'P', nom: 'axa.pdf', dossier: RACINE, modifie: '2026-01-01T00:00:00Z' }, { id: 'X', nom: 'tableau.xlsx', dossier: RACINE, modifie: '2026-01-01T00:00:00Z' }]), new Map(), 2025, MAINTENANT, { attendreFiche: true, suivi });
  assert.deepEqual(qs.map((q) => q.action.fichiers[0]), ['X']);
  assert.equal(suivi.fiche_attendue, 1);
  assert.equal(suivi.a_classer, 2);
});

test('point 2 : étape de nuit légère à part (une société, une année), branchée dans le robot et dans home.js', () => {
  const garde = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  assert.match(garde, /export async function boiteNuit\(/);
  assert.match(garde, /etatClassement\(at, \{ societe: String\(societe\), an \}\)/);
  assert.doesNotMatch(garde, /await questionsBoiteNuit\(etats, an, avant\)/, 'plus au bout de l’étape lourde des papiers');
  const home = readFileSync(new URL('../api/home.js', import.meta.url), 'utf8');
  assert.match(home, /u\.get\('quoi'\) === 'boite' \? await g\.boiteNuit\(\{ societe: u\.get\('societe'\), annee: u\.get\('an'\) \}\)/);
  const yml = readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8');
  assert.match(yml, /for S in \$L; do/, 'sociétés lues dans config, pas écrites dans le robot');
  assert.deepEqual(B.SOCIETES_BOITE, ['fci', 'chelsy', 'perso'], 'config/gestion.json « questionBoite »');
  assert.match(yml, /quoi=boite&societe=\$S&an=\$A/);
  const gestion = readFileSync(new URL('../api/_gestion.js', import.meta.url), 'utf8');
  const leger = gestion.slice(gestion.indexOf('export async function etatClassement'), gestion.indexOf('export async function etatClassement') + 2500);
  assert.doesNotMatch(leger, /relevesComptes|debitsSociete|mailsEnvoyes|fichiersDesAnnees/, 'ni banque, ni mails, ni recherche partout');
});

test('07/12 soir : une fiche lue avec les cases de la société garde source « contenu » (la base refuse toute autre valeur, erreur 23514)', async () => {
  const { lireUneFiche } = await import('../api/_pieces.js');
  const f = { id: 'Z', nom: '2026-02 - Releve - FCI.pdf', dossier: 'x', bien: 'fci:banque', docs: [{ id: 'releve' }, { id: 'frais|note' }] };
  const fi = await lireUneFiche(f, { lire: async () => ({ texte: 'Relevé de compte du mois de février 2026, solde 100,00 EUR' }), ia: async () => ({ out: '{"type_doc":"releve","periode":"2026-02","confiance":0.9}' }) });
  assert.ok(['contenu', 'nom', 'franck'].includes(fi.source), `source ${fi.source} refusée par la base`);
});

test('07/12 soir : dates lues dans les réglages ; fiche de société bloquée « en cours 2 » par l’erreur 23514 reprise une fois', async () => {
  const P = await import('../api/_pieces.js');
  assert.ok(P.LISTE_LARGE_DEPUIS > 0 && P.REPRENDRE_SOCIETES_AVANT > P.LISTE_LARGE_DEPUIS, 'les deux heures sont lues dans config/gestion.json');
  const f = { id: 'B', bien: 'chelsy:banque', modifie: '2026-11-02T10:00:00Z', docs: [{ id: 'releve' }, { id: 'frais|note' }] };
  const fiche = { id: 'B', modifie: '2026-11-02T10:00:00Z', source: 'contenu', erreur: 'en cours 2', lu_le: '2026-12-07T21:55:00Z' };
  const apres = Date.parse('2026-12-07T23:00:00Z');
  assert.equal(P.aRelire(fiche, f, apres), true, 'bloquée par la base : reprise');
  assert.equal(P.aRelire({ ...fiche, lu_le: '2026-12-07T22:30:00Z' }, f, apres), false, 'échec après la correction : règle normale (quarantaine)');
  assert.equal(P.aRelire(fiche, { ...f, docs: [{ id: 'loyer' }] }, apres), false, 'LMNP : inchangé');
});
