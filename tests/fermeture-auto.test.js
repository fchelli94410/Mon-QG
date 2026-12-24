// Fermeture automatique des attentes (04/12/2026, demande de Franck) : une information qui règle une attente la ferme
// seule, quel que soit le fil de mails ; une question seulement en cas de vrai doute, et elle dit ce qui a été trouvé.
// Cas réel de départ : les deux attentes Fideliance restées ouvertes du 25/11 au 04/12 (docs/PROMPT-FERMETURE-AUTO.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { elementsDe, evaluerAttente, evaluerElement, contexteAttente, memeSociete, verifierAttentes, depuisMemoire, ligneNote, reglesDansNotes, couverture } from '../api/_fermeture.js';
import { MOI } from './aide-adresses.js';

const FIDELIANCE = {
  id: 'rel-fid-1', dossier: 'Fideliance : FEC 2025, accusé de dépôt liasse LMNP corrigée, contrat Pennylane FCI, réponses impôts perso',
  contact: 'Viviane Sombrail (Fideliance)', notes: '', envoye_le: '2026-11-25', nombre_relances: 1, canal: 'Mail'
};
// Ce qui est réellement arrivé (mémoire de Mon QG), aucun dans le fil du mail du 25/11
const FICHIERS = [
  { nom: '2026-12-02 - FEC 2025 LMNP - Fideliance (Viviane SOMBRAIL).txt', quand: '2026-12-03' },
  { nom: '2026-12-02 - Document - LMNP - Viviane SOMBRAIL (ar lmnp chelli 2025 rectif).pdf', quand: '2026-12-02' },
  { nom: '2026-02 - Archive comptable FEC (Fideliance) - Chelsy Invest.zip', quand: '2026-02-10' }
];
const MAILS = [
  { objet: 'RE: Dernières Questions 2025 – FCI et ma déclaration', texte: 'Pour le PER, non, il n’est pas déduit… les pertes reportables sur le LMNP sont bien celles inscrites ci-dessous.', de: 'm.sombise@crowe-fideliance.fr', de_nom: 'Marie SOMBISE', quand: '2026-11-30 13:06' },
  { objet: 'Rappel : votre mandat pour la facturation électronique reste à signer', texte: 'FIDELIANCE SERRIS - PONTAULT vous invite à signer votre mandat. Signer le mandat', de: 'no-reply-support@headsup.pennylane.com', de_nom: 'Pennylane', quand: '2026-11-25 20:49' },
  { objet: 'RE: LMNP 2025 – Courbevoie : recette Cleerz de janvier manquante (517,36 €)', texte: 'Voila l’accusé réception', de: 'v.sombrail@crowe-fideliance.fr', de_nom: 'Viviane SOMBRAIL', quand: '2026-12-02 13:01', pieces: ['ar lmnp chelli 2025 rectif.pdf'] }
];

test('F1 : le titre est découpé en éléments, jamais dans une parenthèse', () => {
  const { qui, elements } = elementsDe(FIDELIANCE.dossier);
  assert.equal(qui, 'Fideliance');
  assert.deepEqual(elements.map((e) => e.libelle), ['FEC 2025', 'accusé de dépôt liasse LMNP corrigée', 'contrat Pennylane FCI', 'réponses impôts perso']);
  assert.deepEqual(elementsDe('Fideliance : abandons FCI (1 800 €) et validation des baux des bureaux').elements.map((e) => e.libelle), ['abandons FCI (1 800 €)', 'validation des baux des bureaux']);
  assert.equal(elementsDe('Attestation BRED 2025').elements.length, 1);
});

test('cas Fideliance du 04/12 : tout est réglé, l’attente se ferme seule, Pennylane devient une tâche, aucune question', () => {
  const v = evaluerAttente(FIDELIANCE, { fichiers: FICHIERS, mails: MAILS, envoyes: [], aujourdhui: '2026-12-04' });
  const etat = Object.fromEntries(v.elements.map((e) => [e.libelle, e.etat]));
  assert.deepEqual(etat, { 'FEC 2025': 'coche', 'accusé de dépôt liasse LMNP corrigée': 'coche', 'contrat Pennylane FCI': 'tache', 'réponses impôts perso': 'coche' });
  assert.equal(v.fermer, true);
  assert.equal(v.question, null);
  assert.match(v.elements[0].preuve.texte, /FEC 2025 LMNP/);
  assert.match(v.elements[3].preuve.texte, /Marie SOMBISE/);
});

test('fichier rangé : coché s’il porte les mots, jamais s’il est plus vieux que l’envoi', () => {
  const el = { libelle: 'FEC 2025', mots: ['fec', '2025'], type: 'document' };
  const ctx = contexteAttente(FIDELIANCE, 'Fideliance');
  assert.equal(evaluerElement(el, { depuis: '2026-11-25', fichiers: [FICHIERS[0]], mails: [], ctx }).etat, 'coche');
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', fichiers: [{ nom: 'FEC 2025 LMNP.txt', quand: '2026-11-01' }], mails: [], ctx }).etat, 'coche');
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', fichiers: [FICHIERS[2]], mails: [], ctx }).etat, 'coche', 'un vieux FEC de Chelsy ne coche rien');
});

test('pièce jointe : d’une autre personne de la même société → cochée ; d’une adresse gmail inconnue → non', () => {
  const el = elementsDe(FIDELIANCE.dossier).elements[1];
  const ctx = contexteAttente(FIDELIANCE, 'Fideliance');
  const pj = { objet: 'Accusé', texte: 'ci-joint', de: 'x.autre@crowe-fideliance.fr', de_nom: 'Collègue', quand: '2026-12-02', pieces: ['ar lmnp chelli 2025 rectif.pdf'] };
  assert.equal(evaluerElement(el, { depuis: '2026-11-25', mails: [pj], ctx }).etat, 'coche');
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...pj, de: 'inconnu.42@gmail.com' }], ctx }).etat, 'coche');
  assert.equal(memeSociete('m.sombise@crowe-fideliance.fr', ctx), true);
  assert.equal(memeSociete('fideliance.fan@gmail.com', ctx), false, 'Gmail & co ne sont jamais « la même société »');
  assert.equal(memeSociete('voisin.du.5@orange.fr', contexteAttente({ contact: 'Service client Orange' }, 'Orange')), false, 'un particulier chez orange.fr n’est pas la société Orange');
});

test('réponse partielle : 2 éléments sur 4 cochés, l’attente reste ouverte, aucune question', () => {
  const v = evaluerAttente(FIDELIANCE, { fichiers: FICHIERS.slice(0, 2), mails: [], envoyes: null, aujourdhui: '2026-12-04' });
  assert.equal(v.elements.filter((e) => e.etat === 'coche').length, 2);
  assert.equal(v.fermer, false);
  assert.equal(v.question, null);
  assert.equal(v.nouveaux.length, 2);
});

test('simple accusé de réception (« bien reçu, je regarde ») : rien n’est coché', () => {
  const r = { ...FIDELIANCE, dossier: 'Fideliance : réponses impôts perso' };
  const v = evaluerAttente(r, { mails: [{ objet: 'RE: impôts perso', texte: 'Bien reçu, je regarde.', de: 'v.sombrail@crowe-fideliance.fr', quand: '2026-11-26' }], aujourdhui: '2026-11-27' });
  assert.notEqual(v.elements[0].etat, 'coche');
  assert.equal(v.fermer, false);
});

test('promesse, citation de la question, logo seul : rien n’est coché', () => {
  const el = { libelle: 'FEC 2025', mots: ['fec', '2025'], type: 'document' };
  const ctx = contexteAttente(FIDELIANCE, 'Fideliance');
  const de = { de: 'v.sombrail@crowe-fideliance.fr', de_nom: 'Viviane', quand: '2026-11-27' };
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...de, objet: 'RE: FEC 2025', texte: 'Bonjour, je vous l’envoie demain.', pieces: ['image001.png'] }], ctx }).etat, 'coche', 'promesse + logo');
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...de, objet: 'Divers', texte: 'Voir plus bas.\nDe : Franck Chelli\nPouvez-vous m’envoyer le FEC 2025 ?', pieces: ['planning.pdf'] }], ctx }).etat, 'coche', 'les mots ne sont que dans la question citée');
  const rep = { libelle: 'réponses impôts perso', mots: ['impots'], type: 'reponse' };
  assert.notEqual(evaluerElement(rep, { depuis: '2026-11-25', mails: [{ ...de, objet: 'RE: impôts perso', texte: 'Bonjour Franck, pour vos impôts je vous tiens au courant la semaine prochaine.' }], ctx }).etat, 'coche', 'promesse de réponse');
  assert.equal(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...de, objet: 'Documents', texte: 'Ci-joint.', pieces: ['image002.png', 'FEC 2025 chelli.txt'] }], ctx }).etat, 'coche', 'vraie pièce jointe');
});

test('attente posée sur un mail jamais envoyé (brouillon) : tâche « Envoyer », jamais « on attend »', () => {
  const r = { id: 'rel-fid-2', dossier: 'Fideliance : abandons FCI (1 800 €) et validation des baux des bureaux', contact: 'Marie Sombise (Fideliance)', notes: 'mail resté en brouillon', envoye_le: '2026-11-25', nombre_relances: 0, canal: 'Mail' };
  const envoyes = [{ objet: 'Dernières Questions 2025 – FCI et ma déclaration', texte: 'Abandons de compte courant FCI 1 800 € : comment les passer ?', a: ['m.sombise@crowe-fideliance.fr'], quand: '2026-11-29' }];
  const mails = [{ objet: 'RE: Dernières Questions 2025 – FCI et ma déclaration', texte: 'Abandons de compte courant Dormez Bien 1 100 € et 5 Fantastiques 700 €, les charges sont déduites fiscalement.', de: 'm.sombise@crowe-fideliance.fr', de_nom: 'Marie SOMBISE', quand: '2026-11-30 12:59' }];
  const v = evaluerAttente(r, { mails, envoyes, aujourdhui: '2026-12-04' });
  assert.equal(v.elements[0].etat, 'coche');
  assert.equal(v.elements[1].etat, 'a_envoyer');
  assert.match(v.elements[1].titre, /^Envoyer à Marie Sombise/);
  assert.equal(v.fermer, true);
  // posée par le tri sur un mail réellement envoyé (marqueur « envoi: ») : jamais « pas envoyé »
  assert.notEqual(evaluerAttente({ ...r, notes: 'envoi:<abc@x>' }, { mails, envoyes, aujourdhui: '2026-12-04' }).elements[1].etat, 'a_envoyer');
  // rattrapage du 04/12 : sans mention « brouillon », ne pas trouver le mail envoyé ne prouve rien (site impots.gouv, lettre)
  const sip = { ...r, notes: '', dossier: 'TH Arles 2026 : réponse du SIP à la nouvelle réclamation', contact: 'SIP Arles (impots.gouv) – Mme Verdelin' };
  const vs = evaluerAttente(sip, { mails: [], envoyes: [], aujourdhui: '2026-12-04' });
  assert.equal(vs.fermer, false, 'attente envoyée par le site : jamais fermée faute de mail envoyé');
  assert.ok(vs.elements.every((e) => e.etat !== 'a_envoyer'));
  assert.equal(memeSociete('taxe-sejour@ville-arles.fr', contexteAttente(sip, 'TH Arles 2026')), false, 'la mairie d\'Arles n\'est pas le SIP Arles');
  // par téléphone : jamais « pas envoyé »
  assert.notEqual(evaluerAttente({ ...r, canal: 'Téléphone' }, { mails, envoyes, aujourdhui: '2026-12-04' }).elements[1].etat, 'a_envoyer');
  // sans liste des envois (lecture ratée) : on ne conclut rien
  assert.notEqual(evaluerAttente(r, { mails, envoyes: null, aujourdhui: '2026-12-04' }).elements[1].etat, 'a_envoyer');
});

test('élément déjà réglé (noté dans l’attente) : jamais refait, et la question du Coach n’a plus lieu d’être', () => {
  const v1 = evaluerAttente(FIDELIANCE, { fichiers: FICHIERS.slice(0, 2), mails: [], envoyes: null, aujourdhui: '2026-12-04' });
  const notes = v1.nouveaux.map(ligneNote).join('\n');
  assert.equal(reglesDansNotes(notes).size, 2);
  const v2 = evaluerAttente({ ...FIDELIANCE, notes }, { fichiers: [], mails: MAILS, envoyes: [], aujourdhui: '2026-12-05' });
  assert.equal(v2.fermer, true);
  assert.equal(v2.nouveaux.length, 2, 'seuls les 2 éléments nouveaux sont écrits');
});

test('doute vrai (une partie des mots) : une question qui cite le fichier trouvé et sa date', () => {
  const r = { ...FIDELIANCE, dossier: 'Fideliance : attestation intérêts prêt BRED 2025' };
  const v = evaluerAttente(r, { fichiers: [{ nom: '2026-12-01 - BRED - attestation 2024.pdf', quand: '2026-12-01' }], mails: [], aujourdhui: '2026-12-04' });
  assert.equal(v.fermer, false);
  assert.ok(v.question, 'une question est posée');
  // REL3 (spec § 4.10) : « Tu as déjà reçu A de X ? » ; le fichier trouvé et sa date vont avec la question (preuve → contexte, lien)
  assert.equal(v.question.texte, 'Tu as déjà reçu « attestation intérêts prêt BRED 2025 » de Viviane Sombrail ?');
  assert.match(v.question.preuve.nom, /BRED - attestation 2024/);
  assert.equal(v.question.preuve.quand, '2026-12-01');
  assert.doesNotMatch(v.question.texte, /même attente/);
});

test('une même preuve ne coche jamais un élément dont les mots n’y sont pas', () => {
  const v = evaluerAttente(FIDELIANCE, { fichiers: [FICHIERS[0]], mails: [], envoyes: null, aujourdhui: '2026-12-04' });
  assert.deepEqual(v.elements.filter((e) => e.etat === 'coche').map((e) => e.libelle), ['FEC 2025']);
  assert.equal(couverture(['accuse', 'depot', 'liasse', 'lmnp', 'corrigee'], FICHIERS[0].nom).part < 0.66, true);
});

test('mutation : sans la date d’envoi ou sans la même société, un test échoue', () => {
  const ctx = contexteAttente(FIDELIANCE, 'Fideliance');
  const el = elementsDe(FIDELIANCE.dossier).elements[3];
  // réponse d'une autre société (domaine sans rapport) : jamais cochée
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...MAILS[0], de: 'jean@autre-cabinet.fr' }], ctx }).etat, 'coche');
  // réponse d'avant l'envoi : jamais cochée
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...MAILS[0], quand: '2026-11-20' }], ctx }).etat, 'coche');
});

test('passe complète : écrit les preuves, crée la tâche, ferme l’attente, et lit la mémoire au format de qg_chercher', async () => {
  const memoire = [
    { source: 'document', titre: FICHIERS[0].nom, quand: '2026-12-03 10:00' },
    { source: 'document', titre: FICHIERS[1].nom, quand: '2026-12-02 13:05' },
    { source: 'mail_recu', titre: MAILS[0].objet, quand: '2026-11-30 13:06', personnes: 'Marie SOMBISE <m.sombise@crowe-fideliance.fr>, Franck Chelli <' + MOI + '>', extrait: MAILS[0].texte },
    { source: 'mail_recu', titre: MAILS[1].objet, quand: '2026-11-25 20:49', personnes: 'Pennylane <no-reply-support@headsup.pennylane.com>, Franck Chelli <' + MOI + '>', extrait: MAILS[1].texte }
  ];
  assert.equal(depuisMemoire(memoire[2]).de, 'm.sombise@crowe-fideliance.fr');
  const chercher = async (q, { sources }) => memoire.filter((x) => sources.includes(x.source));
  const fait = { notes: [], fermees: [], taches: [], questions: [] };
  const agir = {
    noter: async (r, l) => fait.notes.push(...l), fermer: async (r, res) => fait.fermees.push([r.id, res]),
    tache: async (r, e) => fait.taches.push(e.titre), question: async (r, q) => fait.questions.push(q.texte)
  };
  const b = await verifierAttentes({ ouvertes: [FIDELIANCE], chercher, agir, aujourdhui: '2026-12-04' });
  assert.deepEqual(b.fermees, [FIDELIANCE.dossier]);
  assert.equal(fait.taches.length, 1);
  assert.match(fait.taches[0], /Pennylane/);
  assert.equal(fait.notes.length, 4);
  assert.equal(fait.questions.length, 0);
});

// D172 (15/12, règle de Franck) : un mail encore dans la boîte de réception n'a rien réglé ; sorti de la boîte (À ranger, Archive, rangé par le robot), il compte
test('D172 : un mail de la boîte de réception ne coche rien, le même mail rangé coche', async () => {
  const { estRange, depuisMemoire } = await import('../api/_fermeture.js');
  assert.equal(estRange({ dossier: 'Boîte de réception' }), false);
  assert.equal(estRange({ dossier: 'inbox' }), false);
  assert.equal(estRange({ dossier: 'À traiter' }), false, 'À traiter = encore à faire (C138)');
  assert.equal(estRange({ dossier: 'A ranger' }), true);
  assert.equal(estRange({ dossier: 'Boîte de réception/À ranger' }), true);
  assert.equal(estRange({ dossier: 'Archive' }), true, 'archivé par Franck');
  assert.equal(estRange({ dossier: 'Sociétés' }), true, 'rangé ensuite par le robot de nuit : la preuve reste');
  assert.equal(estRange({}), true, 'dossier inconnu : comme avant');
  assert.equal(depuisMemoire({ source: 'mail_recu', titre: 'x', personnes: 'a@b.fr', infos: { dossier: 'Boîte de réception' } }).dossier, 'Boîte de réception');
  const el = elementsDe('Fideliance : FEC 2025').elements[0];
  const ctx = contexteAttente({ dossier: 'Fideliance : FEC 2025', contact: 'v.sombrail@crowe-fideliance.fr' }, 'Fideliance');
  const pj = { objet: 'FEC 2025', texte: 'Ci-joint le FEC 2025', de: 'v.sombrail@crowe-fideliance.fr', quand: '2026-11-26', pieces: ['FEC 2025.txt'] };
  assert.notEqual(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...pj, dossier: 'Boîte de réception' }], ctx }).etat, 'coche');
  assert.equal(evaluerElement(el, { depuis: '2026-11-25', mails: [{ ...pj, dossier: 'À ranger' }], ctx }).etat, 'coche');
});

test('C163 : le contrat ne prouve pas sa résiliation (ni coche ni question) ; la lettre de résiliation, si', () => {
  const r = { id: 'x', dossier: 'Confirmation de la résiliation du contrat Alpha Énergie', contact: 'Alpha Énergie', notes: '', envoye_le: '2026-12-05' };
  const avec = (nom) => evaluerAttente(r, { fichiers: [{ nom, quand: '2026-12-10' }], mails: [], aujourdhui: '2026-12-16' });
  const vieux = avec('2026-02-17 - Alpha Energie - Contrat electricite CT-1, 1er prelevement.pdf');
  assert.equal(vieux.fermer, false);
  assert.equal(vieux.question, null);
  assert.equal(avec('2026-12-10 - Alpha Energie - Contrat résilié.pdf').fermer, true);
  const mail = (texte) => evaluerAttente({ ...r, conversation_id: 'c1' }, { fichiers: [], aujourdhui: '2026-12-16',
    mails: [{ objet: 'Votre contrat Alpha Energie', texte, de: 'contact@alpha-energie.fr', quand: '2026-12-10', pieces: ['contrat.pdf'], conv: 'c1' }] });
  assert.equal(mail('Voici votre contrat.').fermer, false);
  assert.equal(mail('Votre contrat est résilié.').fermer, true);
  // l'acte écrit avant les deux-points compte aussi ; un infinitif ne prouve rien
  assert.equal(evaluerAttente({ ...r, dossier: 'Résiliation : contrat Alpha Energie' }, { fichiers: [{ nom: 'Contrat Alpha Energie.pdf', quand: '2026-12-10' }], mails: [], aujourdhui: '2026-12-16' }).fermer, false);
  assert.equal(mail('Voici votre contrat. Vous pouvez résilier à tout moment.').fermer, false);
  const remb = evaluerAttente({ ...r, dossier: 'Remboursement Alpha Energie', conversation_id: 'c1' }, { fichiers: [], aujourdhui: '2026-12-16', mails: [{ objet: 'Alpha Energie', texte: 'Nous ne pouvons pas vous rembourser.', de: 'contact@alpha-energie.fr', quand: '2026-12-10', conv: 'c1' }] });
  assert.equal(remb.fermer, false);
});

test('C163 : une question pas posée (déjà répondue « Non ») n’est pas comptée dans le bilan', async () => {
  const att = { id: 'q1', dossier: 'Attestation Urssaf FCI', contact: 'Alpha', notes: '', envoye_le: '2026-12-01' };
  const chercher = async (q, { sources }) => (sources[0] === 'document' ? [{ source: 'document', titre: '2026-12-10 - Attestation Alpha.pdf', quand: '2026-12-10' }] : []);
  const passe = (rep) => verifierAttentes({ ouvertes: [att], chercher, aujourdhui: '2026-12-16', agir: { noter: async () => {}, fermer: async () => {}, tache: async () => {}, question: async () => rep } });
  assert.equal((await passe(true)).questions.length, 1);
  assert.equal((await passe(false)).questions.length, 0);
});
