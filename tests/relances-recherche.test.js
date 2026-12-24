// REL1 (cahier des charges agenda § 4.1 ; spec § 4.3 ; plan de tests REL1) : avant de relancer, Mon QG cherche la réponse depuis
// l'envoi, dans l'ordre : 1. même fil ; 2. même personne, puis même société ; 3. document rangé ; 4. courrier postal rangé
// (raté R2 : avis de réception La Poste). Un accusé de réception par mail, une promesse ou un texte cité ne cochent rien.
// 10 cas en données inventées (aucune vraie donnée), sur les éléments gardés dans la base (`elements`, spec technique § 2.1).
// NON COUVERT : la recherche réelle dans la mémoire (preuvesDe, qg_chercher) ; un mail du même fil n'est trouvé que si la
// mémoire le rend pour les mots de l'élément ou le nom du contact.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluerAttente, depuisMemoire, demandeEnvoyee, contexteAttente } from '../api/_fermeture.js';
import { elementsInitiaux } from '../api/_coeur/ecrire2.js';

const ENVOI = '2026-11-20';
const attente = (objet, extra = {}) => ({ id: 'n1', dossier: objet, contact: 'Paul Martin (Toitures Durand) <paul@toitures-durand.fr>', notes: '', envoye_le: ENVOI, conversation_id: 'FIL-1', elements: elementsInitiaux(objet), ...extra });
const mail = (x) => ({ objet: 'RE: votre demande', texte: '', quand: '2026-11-25 10:00', pieces: [], ...x });
const un = (r, sources) => { const v = evaluerAttente(r, { aujourdhui: '2026-12-01', ...sources }); return { etat: v.elements[0].etat, etape: v.elements[0].etape, preuve: v.elements[0].preuve, fermer: v.fermer }; };

test('1. même fil, même d’une adresse gmail : coché à l’étape 1', () => {
  const r = un(attente('Toitures Durand : devis toiture'), { mails: [mail({ de: 'paul.martin@gmail.com', conv: 'FIL-1', texte: 'Voici le devis toiture.', pieces: ['devis toiture.pdf'] })] });
  assert.deepEqual([r.etat, r.etape, r.fermer], ['coche', 1, true]);
});

test('2. même personne, autre fil : coché à l’étape 2', () => {
  const r = un(attente('Toitures Durand : devis toiture'), { mails: [mail({ de: 'paul@toitures-durand.fr', conv: 'FIL-9', pieces: ['devis toiture.pdf'] })] });
  assert.deepEqual([r.etat, r.etape], ['coche', 2]);
});

test('3. autre adresse de la même société : coché à l’étape 2 (société)', () => {
  const r = un(attente('Toitures Durand : devis toiture'), { mails: [mail({ de: 'compta@toitures-durand.fr', conv: 'FIL-9', pieces: ['devis toiture.pdf'] })] });
  assert.deepEqual([r.etat, r.etape], ['coche', 2]);
});

test('4. adresse gmail ou orange hors du fil : pas reconnue (F2), rien coché', () => {
  for (const de of ['paul.martin@gmail.com', 'durand@orange.fr']) {
    const r = un(attente('Toitures Durand : devis toiture'), { mails: [mail({ de, conv: 'FIL-9', pieces: ['devis toiture.pdf'] })] });
    assert.equal(r.etat, 'ouvert', de);
  }
});

test('5. document rangé daté après l’envoi : coché à l’étape 3', () => {
  const r = un(attente('Toitures Durand : devis toiture'), { fichiers: [{ nom: '2026-11-24 - Devis toiture - Toitures Durand.pdf', quand: '2026-11-24' }] });
  assert.deepEqual([r.etat, r.etape], ['coche', 3]);
});

test('6. document plus vieux que l’envoi : rien coché', () => {
  const r = un(attente('Toitures Durand : devis toiture'), { fichiers: [{ nom: '2026-10-02 - Devis toiture - Toitures Durand.pdf', quand: '2026-10-02' }] });
  assert.equal(r.etat, 'ouvert');
});

test('7. courrier postal rangé lié à l’envoi (raté R2) : coché à l’étape 4 ; sans nom du contact : doute, jamais coché', () => {
  const r0 = attente('Accusé réception', { contact: 'Service amendes (Préfecture Rennes)' });
  const r = un(r0, { fichiers: [{ nom: '2026-11-24 - Avis de réception La Poste - Rennes.pdf', quand: '2026-11-24' }] });
  assert.deepEqual([r.etat, r.etape, r.fermer], ['coche', 4, true]);
  const doute = un(r0, { fichiers: [{ nom: '2026-11-24 - Avis de réception La Poste.pdf', quand: '2026-11-24' }] });
  assert.equal(doute.etat, 'probable');
  const vieux = un(r0, { fichiers: [{ nom: '2026-11-02 - Avis de réception La Poste - Rennes.pdf', quand: '2026-11-02' }] });
  assert.equal(vieux.etat, 'ouvert', 'courrier d’avant l’envoi');
});

test('8. accusé de réception par mail (« bien reçu ») : rien coché, même dans le fil', () => {
  const r = un(attente('Toitures Durand : réponse sur le planning'), { mails: [mail({ de: 'paul@toitures-durand.fr', conv: 'FIL-1', texte: 'Bien reçu, je regarde le planning.' })] });
  assert.notEqual(r.etat, 'coche');
});

test('9. promesse (« je vous l’envoie demain ») : rien coché', () => {
  const r = un(attente('Toitures Durand : réponse sur le planning'), { mails: [mail({ de: 'paul@toitures-durand.fr', conv: 'FIL-1', texte: 'Pour le planning, je vous l’envoie demain.' })] });
  assert.notEqual(r.etat, 'coche');
});

test('10. rien trouvé : élément ouvert, attente ouverte', () => {
  const r = un(attente('Toitures Durand : devis toiture'), { mails: [mail({ de: 'info@autre-societe.fr', conv: 'FIL-7', pieces: ['devis toiture.pdf'] })], fichiers: [] });
  assert.deepEqual([r.etat, r.fermer], ['ouvert', false]);
});

test('ordre : le fil passe avant la société, la société avant le document', () => {
  const fil = mail({ de: 'paul.martin@gmail.com', conv: 'FIL-1', pieces: ['devis toiture.pdf'], objet: 'fil' });
  const soc = mail({ de: 'compta@toitures-durand.fr', conv: 'FIL-9', pieces: ['devis toiture.pdf'], objet: 'societe' });
  const doc = { nom: '2026-11-24 - Devis toiture - Toitures Durand.pdf', quand: '2026-11-24' };
  assert.match(un(attente('Toitures Durand : devis toiture'), { mails: [soc, fil], fichiers: [doc] }).preuve.objet, /fil/);
  assert.equal(un(attente('Toitures Durand : devis toiture'), { mails: [soc], fichiers: [doc] }).preuve.genre, 'mail');
});

test('le fil du mail vient de la mémoire (meta.conv)', () => {
  assert.equal(depuisMemoire({ source: 'mail_recu', titre: 'RE: devis', personnes: 'Paul <paul@x.fr>', infos: { conv: 'FIL-1' } }).conv, 'FIL-1');
});

test('« lié à l’envoi » (spec § 4.3) : le document d’une autre société ne coche rien et ne pose pas de question', () => {
  const r = un(attente('Toitures Durand : devis 2025'), { fichiers: [{ nom: '2026-11-24 - Devis 2025 - Plomberie Alpha.pdf', quand: '2026-11-24' }] });
  assert.equal(r.etat, 'ouvert');
  const lie = un(attente('Toitures Durand : devis 2025'), { fichiers: [{ nom: '2026-11-24 - Devis 2025 - Toitures Durand.pdf', quand: '2026-11-24' }] });
  assert.equal(lie.etat, 'coche');
});

test('MOYEN 6 : un courrier ordinaire ne vaut pas accusé ; il faut « avis / accusé de réception » ou un recommandé, et le nom du contact', () => {
  const r0 = attente('Accusé réception', { contact: 'Service amendes (Préfecture Rennes)' });
  assert.notEqual(un(r0, { fichiers: [{ nom: '2026-11-24 - Courrier Rennes appel de cotisations.pdf', quand: '2026-11-24' }] }).etat, 'coche');
  const urssaf = attente('Urssaf : accusé de réception', { contact: 'Urssaf' });
  assert.notEqual(un(urssaf, { fichiers: [{ nom: '2026-11-24 - Avis de réception La Poste.pdf', quand: '2026-11-24' }] }).etat, 'coche', 'sans nom du contact');
});

// Essai à blanc du 07/12 sur les vraies attentes : les trois défauts vus, refaits en données inventées
test('essai réel 1 : fichier d’une autre société (aucun mot commun de nom) : ni coche, ni question', () => {
  const r = un(attente('Résiliation contrat Énergie Alpha', { contact: 'Paul Martin <paul@energie-alpha.fr>' }), { fichiers: [{ nom: '2026-11-24 - Contrat bureau - Société Beta.docx', quand: '2026-11-24' }] });
  assert.equal(r.etat, 'ouvert');
});
test('essai réel 2 : un fichier daté après aujourd’hui (début d’un contrat) ou le jour même de l’envoi ne prouve rien', () => {
  const futur = un(attente('Toitures Durand : devis toiture'), { fichiers: [{ nom: '2027-01-01 - Devis toiture - Toitures Durand.pdf', quand: '2027-01-01' }] });
  assert.equal(futur.etat, 'ouvert');
  const memeJour = un(attente('Toitures Durand : devis toiture'), { fichiers: [{ nom: `${ENVOI} - Devis toiture - Toitures Durand.pdf`, quand: ENVOI }] });
  assert.equal(memeJour.etat, 'ouvert', 'jour même : la lettre envoyée elle-même, ni coche ni question (3e relecture)');
});
test('essai réel 3 : accusé attendu, avis de La Poste sans nom du contact : c’est LUI que la question montre', () => {
  const r0 = attente('Accusé de réception réclamation amende', { contact: 'Officier du ministère public, Rennes' });
  const r = un(r0, { fichiers: [{ nom: '2026-11-21 - Réclamation amende - Rennes.docx', quand: '2026-11-21' }, { nom: '2026-11-24 - La Poste - Avis de réception de votre lettre recommandée.pdf', quand: '2026-11-24' }] });
  assert.equal(r.etat, 'probable');
  assert.match(r.preuve.nom, /La Poste - Avis de réception/);
});

test('2e relecture 1 : un sigle court du contact (LCL, AXA) suffit comme lien', () => {
  const r = un(attente('Relevé LCL 2025', { contact: 'Mme Martin (LCL)' }), { fichiers: [{ nom: '2026-11-24 - Releve LCL 2025.pdf', quand: '2026-11-24' }] });
  assert.equal(r.etat, 'coche');
  const r2 = un(attente('Attestation habitation 2025', { contact: 'Service clients (AXA)' }), { fichiers: [{ nom: '2026-11-24 - AXA - attestation habitation 2025.pdf', quand: '2026-11-24' }] });
  assert.equal(r2.etat, 'coche');
});
test('essai réel 4 (défaut vu sur de vrais mails le 07/12, rejoué en données inventées) : une sous-adresse du contact donne une question, jamais une coche', () => {
  // contact dont le domaine ne porte pas le nom de la société : seule la règle du domaine connu joue
  const r0 = attente('Toitures Durand : devis toiture', { contact: 'Paul Martin <paul@pm-conseil.fr>' });
  const vu = (r, de) => un(r, { mails: [mail({ de, conv: 'FIL-9', pieces: ['devis toiture.pdf'] })] });
  const sous = vu(r0, 'equipe@support.pm-conseil.fr');
  assert.deepEqual([sous.etat, sous.fermer, sous.preuve.genre], ['probable', false, 'mail']);
  assert.equal(vu(r0, 'compta@pm-conseil.fr').etat, 'coche', 'même domaine exact : coche comme avant');
  assert.equal(vu(r0, 'Equipe@Support.PM-Conseil.FR').etat, 'probable', 'majuscules');
  assert.equal(vu(r0, 'equipe@xpm-conseil.fr').etat, 'ouvert');
  assert.equal(vu(r0, 'equipe@pm-conseil.fr.autre.com').etat, 'ouvert');
  // plusieurs adresses dans le contact : chacune compte
  const r2 = attente('Toitures Durand : devis toiture', { contact: 'Paul <paul@pm-conseil.fr>, Léa <lea@autre-cabinet.fr>' });
  assert.equal(vu(r2, 'x@support.autre-cabinet.fr').etat, 'probable');
  // domaine lu seulement dans les Notes : pas de sous-adresse (relecture du 07/12)
  const rNotes = attente('Toitures Durand : devis toiture', { contact: 'Paul Martin', notes: 'écrit aussi à paul@pm-conseil.fr' });
  assert.equal(vu(rNotes, 'equipe@support.pm-conseil.fr').etat, 'ouvert');
  // domaine « parapluie » : un tiers écrit depuis un sous-domaine (autre office, préfecture) : rien, pas même une question
  for (const [contact, de] of [['Office A <contact@notaires.fr>', 'x@paris.notaires.fr'], ['Service <bureau@interieur.gouv.fr>', 'x@prefecture.interieur.gouv.fr']]) {
    assert.equal(vu(attente('Toitures Durand : devis toiture', { contact }), de).etat, 'ouvert', de);
  }
  // parapluie absent de la liste (autre office) : au pire une question, jamais une coche (2e relecture du 07/12)
  assert.equal(vu(attente('Toitures Durand : devis toiture', { contact: 'Étude <s@commissaires-exemple.fr>' }), 'y@etude1.commissaires-exemple.fr').etat, 'probable');
});
test('essai réel 4 bis : un mail envoyé à une sous-adresse ne vaut pas demande faite (F4) ; à l’adresse exacte, si', () => {
  const r = attente('Toitures Durand : devis toiture', { contact: 'Paul Martin <paul@pm-conseil.fr>' });
  const ctx = contexteAttente(r);
  const el = r.elements[0];
  const envoye = (a) => demandeEnvoyee(el, { envoyes: [{ a: [a], objet: 'devis toiture', quand: '2026-11-21' }], depuisEnvoi: ENVOI, ctx });
  assert.equal(envoye('paul@pm-conseil.fr'), true);
  assert.equal(envoye('equipe@support.pm-conseil.fr'), false);
  assert.equal(envoye('equipe@xpm-conseil.fr'), false);
});

// Revue du 08/12 (REL4, en ligne) : deux questions venaient d'un mail que l'utilisateur s'était transféré depuis une autre de
// ses adresses, absente de la liste propre à la recherche. Règle : une seule liste, config/profil.json › adresses.
test('revue réelle 08/12 : toute adresse de l’utilisateur (profil) est reconnue ; un mail qu’il se transfère ne pose aucune question', async () => {
  const { readFileSync } = await import('node:fs');
  const { estMoi } = await import('../api/_fermeture.js');
  const moi = (await import('../api/_config.js')).PROFIL.adresses.moi; // lot 72h : réglage posé, vrai ou inventé ; une adresse n'est jamais dite
  for (const [i, a] of moi.entries()) assert.ok(estMoi(a) && estMoi(a.toUpperCase()), `adresse ${i}`);
  const meme = (de) => mail({ de, conv: 'FIL-1', objet: 'TR: devis toiture', texte: 'Voici le devis toiture.', pieces: ['devis toiture.pdf'] });
  assert.equal(un(attente('Toitures Durand : devis toiture'), { mails: [meme('paul.martin@gmail.com')] }).etat, 'coche', 'témoin : un tiers du même fil coche');
  for (const [i, de] of moi.entries()) {
    const r = un(attente('Toitures Durand : devis toiture'), { mails: [meme(de)] });
    assert.deepEqual([r.etat, r.fermer], ['ouvert', false], `adresse ${i}`);
  }
  const { presenter } = await import('../api/_coeur/api.js');
  const q = { texte: 'x', action: { type: 'fermer_relance', relance: 'r1' }, contexte: { qui: moi[0], document: { genre: 'mail', de: moi[0], quand: '2026-11-25' }, attendu: 'devis toiture' } };
  const rel = { relances: [{ id: 'r1', objet: 'devis toiture', contact: 'Paul Martin <paul@toitures-durand.fr>' }] };
  assert.equal(presenter(q, rel).inutile, true, 'question déjà posée sur un mail à soi : retirée');
  const profil = JSON.parse(readFileSync(new URL('../config/profil.json', import.meta.url), 'utf8'));
  for (const n of [profil.nomComplet, ...(profil.adresses.noms || [])]) {
    const qn = { ...q, contexte: { ...q.contexte, qui: ' ' + n.toUpperCase() + ' ', document: { genre: 'mail', de: n, quand: '2026-11-25' } } };
    assert.equal(presenter(qn, rel).inutile, true, 'nom affiché : ' + n);
  }
  const tiers = { ...q, contexte: { ...q.contexte, qui: 'Paul Martin', document: { genre: 'mail', de: 'Paul Martin', quand: '2026-11-25' } } };
  assert.notEqual(presenter(tiers, rel).inutile, true, 'un tiers garde sa question');
});
