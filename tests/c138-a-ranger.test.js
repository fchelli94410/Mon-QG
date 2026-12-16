// C138 (2) : un mail de « À ranger » reste tant que sa tâche, sa relance ou son échéance est ouverte (docs/DECISIONS-AGENDA.md C138)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { affaireOuverte } from '../api/_coeur/regles.js';

const m = { id: 'AAMk1', conversationId: 'conv-1' };
test('C138 : affaire ouverte = le mail reste dans « À ranger »', () => {
  assert.equal(affaireOuverte(m, { mailsTache: new Set(), relances: [] }), false, 'rien d’ouvert : il se range');
  assert.equal(affaireOuverte(m, { mailsTache: new Set(['AAMk1']), relances: [] }), true, 'tâche ouverte du mail');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', conversation_id: 'conv-1' }] }), true, 'relance de la même conversation');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', genre: 'echeance', source_id: 'echeance:outlook:AAMk1' }] }), true, 'échéance née du mail');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'close', conversation_id: 'conv-1' }] }), false, 'relance close : le mail se range');
  assert.equal(affaireOuverte(m, { relances: [{ statut: 'ouverte', conversation_id: 'conv-2' }] }), false, 'autre conversation');
  assert.equal(affaireOuverte({ id: 'x', conversationId: null }, { relances: [{ statut: 'ouverte', conversation_id: null }] }), false, 'pas de conversation : pas de faux lien');
  assert.equal(affaireOuverte(m, { relances: null }), true, 'lecture ratée : rien n’est rangé à l’aveugle');
});
test('C138 : le tri de « À ranger » passe par affaireOuverte', () => {
  const s = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(s, /if \(m\.aRanger && \(resteDansBoite\([^)]*\) \|\| affaireOuverte\(m, \{ mailsTache: avecTache, relances: affaires \}\)\)\) continue;/);
  assert.match(s, /base\.lire\('qg_relances', \{ statut: 'ouverte' \}\)/);
  assert.ok(s.indexOf('if (m.aRanger && affaireOuverte(') > 0 && s.indexOf('if (m.aRanger && affaireOuverte(') < s.indexOf('if (!m.deArchive && estConnexion(m)'), 'vérifié avant la corbeille (pub, connexion)');
  assert.match(s, /startsWith\('mail:'\)\) avecTache\.add/, 'tâche « Répondre à » (mail:) comptée');
});

// C138 (1) : la nuit, un mail de « À ranger » sans affaire est relu ; date limite = échéance, attente = relance, jamais une tâche
test('C138 (1) : mail rangé relu la nuit : échéance, relance, garde si lecture ratée ; rien deux fois', async () => {
  const { lireARanger, lireAvis } = await import('../api/_tri_aranger.js');
  const mail = (id, extra = {}) => ({ id, conversationId: 'c-' + id, aRanger: true, subject: 'Objet ' + id, from: { emailAddress: { name: 'Expéditeur ' + id } }, ...extra });
  const mails = [mail('A', { bodyPreview: 'Taxe à payer avant le 15 janvier 2027.' }), mail('B', { bodyPreview: 'Bonjour, je vous envoie le devis demain.' }), mail('C'), mail('D', { deArchive: true }), { id: 'E', aRanger: false }];
  const affaires = [], creees = [];
  const r = await lireARanger(mails, { affaires, auj: '2026-12-15',
    demander: async (t) => { assert.match(t, /id=1 .*Objet A/); assert.doesNotMatch(t, /Objet [DE]/, 'Archive et boîte : hors sujet'); return [
      { id: '1', limite: '2027-01-15', attend: false, phrase: 'à payer avant le 15 janvier 2027', quoi: 'Payer la taxe foncière inventée' },
      { id: '2', limite: null, attend: true, phrase: 'je vous envoie le devis', quoi: 'Recevoir le devis inventé' }]; }, // C absent : lecture ratée pour lui
    creer: async (d) => { creees.push(d); return { relance: { id: 'r' + creees.length, statut: 'ouverte', ...d } }; } });
  assert.deepEqual(r, { lus: 3, crees: 2, gardes: 1 });
  assert.equal(creees[0].genre, 'echeance'); assert.equal(creees[0].prochaine, '2027-01-15'); assert.equal(creees[0].source_id, 'echeance:outlook:A'); assert.match(creees[0].objet, /avant le 15\/01/);
  assert.deepEqual(creees[1].destinataires, [], 'pas d’adresse inventée');
  assert.equal(creees[1].genre, 'attente'); assert.equal(creees[1].envoye_a_instant, null, 'mail sans heure : rien d’inventé'); assert.equal(creees[1].conversation_id, 'c-B'); assert.equal(creees[1].source_id, 'attente:outlook:B');
  for (const id of ['A', 'B', 'C']) assert.equal(affaireOuverte(mails.find((m) => m.id === id), { relances: affaires }), true, id + ' reste dans « À ranger »');
  // 2e passage : tout a son affaire, rien n'est relu
  const r2 = await lireARanger(mails, { affaires, auj: '2026-12-15', demander: async () => { throw new Error('ne doit pas relire'); }, creer: async () => { throw new Error('rien à créer'); } });
  assert.equal(r2.lus, 0);
  // IA en panne : tout est gardé, rien n'est créé
  const aff2 = [];
  const r3 = await lireARanger([mail('X')], { affaires: aff2, auj: '2026-12-15', demander: async () => null, creer: async () => { throw new Error('non'); } });
  assert.deepEqual(r3, { lus: 1, crees: 0, gardes: 1 });
  // dates : passée ou trop loin = pas de date
  const av = lireAvis([{ id: 'A', limite: '2026-12-01' }, { id: 'B', limite: '2029-01-01' }, { id: 'Z', limite: '2027-01-01' }, { id: 'C', limite: '2026-08-01' }], new Set(['A', 'B', 'C']), '2026-12-15');
  assert.equal(av.get('A').limite, '2026-12-01', 'en retard de 14 jours : échéance en retard'); assert.equal(av.get('C').limite, null, 'passée depuis plus de 3 mois'); assert.equal(av.get('B').limite, null); assert.equal(av.has('Z'), false);
});
test('C138 : dans le tri, la relecture de nuit est branchée et un mail rangé ne redevient jamais une tâche', () => {
  const s = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(s, /if \(nuit && affaires\) await \(await import\('\.\/_tri_aranger\.js'\)\)\.lireARanger\(inbox, \{ affaires, mailsTache: avecTache, corps: /);
  const i = s.indexOf("if (x.type === 'action' && m.aRanger && !m.deArchive) continue;"), j = s.indexOf("if (x.type === 'action' && TACHES_PAR_IA");
  assert.ok(i > 0 && i < j);
  assert.ok(s.indexOf('lireARanger(') < s.indexOf('for (const m of inbox) {', s.indexOf('const avecTache')), 'avant la boucle de rangement');
});
test('C138 (relecture) : au-delà de 20 mails, gardés pour la nuit suivante ; le secours « à vérifier » ne relit pas un mail rangé ; Archive inchangée', async () => {
  const { lireARanger, MAX_A_RANGER } = await import('../api/_tri_aranger.js');
  const l = Array.from({ length: MAX_A_RANGER + 5 }, (_, i) => ({ id: 'M' + i, aRanger: true, from: { emailAddress: { address: 'x@invente.fr' } }, receivedDateTime: '2026-12-10T08:00:00Z' }));
  const affaires = [];
  const r = await lireARanger(l, { affaires, auj: '2026-12-15', demander: async () => [], creer: async () => null });
  assert.equal(r.lus, MAX_A_RANGER);
  for (const m of l) assert.equal(affaireOuverte(m, { relances: affaires }), true, m.id + ' gardé');
  const sec = fs.readFileSync(new URL('../api/_tri_secours.js', import.meta.url), 'utf8');
  assert.match(sec, /m\.internetMessageId && !\(m\.aRanger && !m\.deArchive\)\) rel\[/);
  const tri = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(tri, /if \(x\.type === 'action' && m\.aRanger && !m\.deArchive\) continue;/);
});
test('C138 (relecture 3) : l’attente part de l’instant du mail (le mail d’origine n’est pas sa réponse) ; le plus ancien est lu d’abord', async () => {
  const { lireARanger, MAX_A_RANGER } = await import('../api/_tri_aranger.js');
  const vieux = { id: 'VIEUX', bodyPreview: 'Vous recevrez le document lundi.', aRanger: true, receivedDateTime: '2026-11-01T08:00:00Z', from: { emailAddress: { address: 'a@invente.fr' } } };
  const recents = Array.from({ length: MAX_A_RANGER }, (_, i) => ({ id: 'N' + i, aRanger: true, receivedDateTime: '2026-12-1' + (i % 5) + 'T08:00:00Z' }));
  const lus = [], creees = [];
  await lireARanger([...recents, vieux], { affaires: [], auj: '2026-12-15', demander: async (t) => { lus.push(t); return [{ id: '1', limite: null, attend: true, phrase: 'vous recevrez le document', quoi: 'Recevoir le contrat signé' }]; }, creer: async (d) => { creees.push(d); return { relance: { id: 'r', statut: 'ouverte', ...d } }; } });
  assert.match(lus[0], /id=1 .*vous recevrez le document/i, 'le plus ancien est lu');
  assert.equal(creees[0].envoye_a_instant, '2026-11-01T08:00:00Z'); assert.deepEqual(creees[0].destinataires, ['a@invente.fr']);
});

test('C160 : ni preuve, ni titre clair = aucune carte, et le mail se range ; mail lu en entier, sans le mail cité', async () => {
  const { lireARanger } = await import('../api/_tri_aranger.js');
  const essai = async (texte, avis) => {
    const m = { id: 'Z', aRanger: true, subject: 'RE: dossier', bodyPreview: 'Bonjour', from: { emailAddress: { name: 'CLINIQUE Gestion PATIENTS', address: 'x@invente.fr' } } };
    const affaires = [], creees = []; let vu = '';
    await lireARanger([m], { affaires, auj: '2026-12-16', corps: async () => ({ body: { contentType: 'text', content: texte + '\nLe 1 déc. 2026 à 10:00, Moi <m@exemple.fr> a écrit :\nje vous envoie le vieux papier avant le 20 décembre 2026' } }),
      demander: async (t) => { vu = t; return [{ id: '1', limite: null, attend: false, ...avis }]; }, creer: async (d) => { creees.push(d); return { relance: { statut: 'ouverte', ...d } }; } });
    assert.match(vu, /MESSAGE CITÉ : .*vieux papier/, 'le mail cité est séparé');
    if (!creees.length) assert.equal(affaireOuverte(m, { relances: affaires }), false, 'le mail se range');
    return creees.map((c) => c.genre);
  };
  // les 2 cas réels de la nuit du 15 au 16/12
  assert.deepEqual(await essai('C’est envisageable, mais il s’agit d’un avenant au contrat de prêt.', { attend: true, phrase: 'il s’agit d’un avenant au contrat de prêt', quoi: 'Décider sur l’avenant au prêt bancaire' }), []);
  assert.deepEqual(await essai('Nous transférons votre demande. Le service reviendra vers vous si nécessaire.', { attend: true, phrase: 'Le service reviendra vers vous si nécessaire', quoi: 'Recevoir la décision sur la facture' }), []);
  assert.deepEqual(await essai('Le service vous répondra lundi.', { attend: true, phrase: 'Le service vous répondra lundi', quoi: 'Recevoir la réponse du service Gestion Patients' }), []);
  // phrase inventée, ou prise dans le mail cité ; date absente de la phrase
  assert.deepEqual(await essai('Bonne journée.', { attend: true, phrase: 'je vous envoie le vieux papier', quoi: 'Recevoir le vieux papier de la clinique' }), []);
  assert.deepEqual(await essai('Merci de payer la facture rapidement.', { limite: '2026-12-20', phrase: 'Merci de payer la facture rapidement', quoi: 'Payer la facture de la clinique' }), []);
  assert.deepEqual(await essai('Merci de nous envoyer votre RIB.', { attend: true, phrase: 'Merci de nous envoyer votre RIB', quoi: 'Recevoir le RIB de la clinique' }), []);
  assert.deepEqual(await essai('Je vous envoie cela demain.', { attend: true, phrase: 'Je vous envoie cela demain', quoi: 'Recevoir quelque chose demain' }), []);
  assert.deepEqual(await essai('12 euros à payer avant le 5 janvier 2027.', { limite: '2027-01-12', phrase: '12 euros à payer avant le 5 janvier 2027', quoi: 'Payer la facture de la clinique' }), [], 'le jour ET le mois');
  // date sous un trait de facture ou dans un mail transféré ; lien au milieu de la phrase
  assert.deepEqual(await essai('Votre facture\n____________________\nÀ payer avant le 05/01/2027.', { limite: '2027-01-05', phrase: 'À payer avant le 05/01/2027', quoi: 'Payer la facture de la clinique' }), ['echeance']);
  assert.deepEqual(await essai('À payer <https://exemple.fr/x> avant le 1er janvier 2027.', { limite: '2027-01-01', phrase: 'À payer avant le 1er janvier 2027', quoi: 'Payer la facture de la clinique' }), ['echeance']);
  assert.deepEqual(await essai('Bonjour, voir ci-dessous.\n____________\nDe : X\nEnvoyé : hier\nÀ payer avant le 1 octobre 2026.', { limite: '2026-10-01', phrase: 'À payer avant le 1 octobre 2026', quoi: 'Payer la facture de la clinique' }), [], 'vieille date du message cité');
  // vraies promesses et vraies dates : carte créée
  assert.deepEqual(await essai('Je vous envoie la facture corrigée lundi.', { attend: true, phrase: 'Je vous envoie la facture corrigée lundi', quoi: 'Recevoir la facture corrigée de la clinique' }), ['attente']);
  assert.deepEqual(await essai('À payer avant le 5 janvier 2027.', { limite: '2027-01-05', phrase: 'À payer avant le 5 janvier 2027', quoi: 'Payer la facture de la clinique' }), ['echeance']);
});

test('C160 : mail illisible (panne ou lenteur d’Outlook) = gardé, jamais rangé ; 4 lectures à la fois au plus', async () => {
  const { lireARanger } = await import('../api/_tri_aranger.js');
  const l = Array.from({ length: 9 }, (_, i) => ({ id: 'P' + i, aRanger: true, subject: 'S' + i, bodyPreview: 'Bonjour' })), affaires = [];
  let ouvertes = 0, max = 0;
  const r = await lireARanger(l, { affaires, auj: '2026-12-16', corps: async (m) => { max = Math.max(max, ++ouvertes); await new Promise((ok) => setTimeout(ok, 2)); ouvertes--; if (m.id === 'P0') throw new Error('503'); return { bodyPreview: 'Simple information.' }; },
    demander: async (t) => { assert.doesNotMatch(t, /S0/); return Array.from({ length: 8 }, (_, i) => ({ id: i + 1, limite: null, attend: false })); }, creer: async () => { throw new Error('non'); } });
  assert.deepEqual(r, { lus: 9, crees: 0, gardes: 1 }); assert.ok(max <= 4);
  assert.equal(affaireOuverte(l[0], { relances: affaires }), true); assert.equal(affaireOuverte(l[1], { relances: affaires }), false);
});
test('C160 : promesse de l’expéditeur, au présent ou au futur', async () => {
  const { promesse } = await import('../api/_texte_envoi.js');
  for (const p of ['Je vous envoie le devis que vous avez demandé', 'Je vous envoie le devis demain, merci de votre patience', 'Vous aurez le devis vendredi', 'Nous vous enverrons la facture', 'Le service vous transmettra le contrat', 'Le remboursement vous sera adressé lundi', 'Je vais vous transmettre le bail', 'Nous allons procéder : vous recevrez le chèque', 'Notre comptable préparera l’attestation'])
    assert.equal(promesse(p), true, p);
  for (const p of ['Je vous ai envoyé le devis hier', 'Il faut nous retourner le devis signé', 'Vous devez fournir le devis', 'Je vous confirme que le devis est annulé', 'Merci de nous envoyer votre RIB', 'Nous accusons réception de votre mail', 'Celui-ci reviendra vers vous si nécessaire', 'N’oubliez pas de nous donner le devis', 'il s’agit d’un avenant au contrat de prêt'])
    assert.equal(promesse(p), false, p);
});
test('C160 : jour et mois écrits dans la phrase', async () => {
  const { dateEcrite } = await import('../api/_texte_envoi.js');
  for (const p of ['avant le 5 janvier 2027', 'le 05/01/2027', 'au 5.1.2027', 'before January 5, 2027', '2027-01-05', 'le 5 janv. 2027']) assert.equal(dateEcrite(p, '2027-01-05'), true, p);
  for (const p of ['le 15 janvier 2027', 'le 5 juin 2027', '05/12/2026', 'le 5 courant']) assert.equal(dateEcrite(p, '2027-01-05'), false, p);
  assert.equal(dateEcrite('avant le 10 août 2027', '2027-08-10'), true);
});

test('C130 : la consigne du connecteur dit à Claude de répondre lui-même aux questions après lecture du mail', () => {
  const s = fs.readFileSync(new URL('../api/_outils_journee.js', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /Jamais de réponse à sa place/);
  assert.match(s, /lis toi-même le mail/);
});
