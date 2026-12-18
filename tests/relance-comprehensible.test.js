// 18/12/2026 (Franck) : « Tu ne fais pas un brouillon sans l'historique ; sans historique, je dois comprendre exactement de
// quoi ça parle avant de l'envoyer. » Faute d'origine : brouillon du 18/12 4 h 16 au support France Identité, en réponse
// mais au texte vague (« Je reviens vers vous concernant l'erreur rencontrée… où en est la résolution ? »).
// Données inventées, faux Outlook : aucun mail créé ni envoyé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { preparerRelance, ecrireRelance, texteParDefaut, dateCitee, choisirFil, historiqueLisible, relanceComprehensible } from '../api/_coeur/relanceBrouillon.js';
import { PRENOM } from '../api/_config.js';
import { echangesAvec } from '../api/_echanges.js';

const MOI = 'fchelli@altedis.com';
const ORIGINE = `Bonjour,\nL'application Exemple Identité sur mon iPhone affiche « erreur inconnue » à l'étape de lecture de la carte, depuis le 11/12.\nPouvez-vous me dire comment débloquer mon compte ?\nSincères Salutations.\n${PRENOM}`;
const filExemple = () => [{ id: 'M1', conversationId: 'C1', subject: 'Erreur application Exemple Identité', from: { emailAddress: { address: MOI } }, toRecipients: [{ emailAddress: { address: 'support@exemple-identite.test' } }],
  sentDateTime: '2026-12-11T09:00:00Z', receivedDateTime: '2026-12-11T09:00:00Z', bodyPreview: 'Bonjour, L’application…', uniqueBody: { content: `<html><body><p>${ORIGINE.replace(/\n/g, '<br>')}</p></body></html>` } }];

function fauxOutlook({ fil = filExemple(), recherche = [] } = {}) {
  const appels = [];
  const f = async (u, o = {}) => {
    appels.push({ u, m: o.method || 'GET', b: o.body ? JSON.parse(o.body) : null });
    const ok = (j) => ({ ok: true, json: async () => j });
    if (/\/me\/messages\?\$filter=/.test(u)) return ok({ value: fil });
    if (/\/me\/messages\?\$search=/.test(u)) return ok({ value: recherche });
    if (/createReply(All)?$/.test(u)) return ok({ id: 'B1', body: { content: '<html><body><p>historique du fil</p></body></html>' } });
    if (o.method === 'PATCH') return ok({ id: 'B1', webLink: 'https://outlook.example/?ItemID=B1' });
    if (o.method === 'POST') return ok({ id: 'B2', webLink: 'https://outlook.example/?ItemID=B2' });
    return { ok: false, status: 404 };
  };
  return { f, appels };
}
const ATTENTE = { id: 'r1', objet: 'Résolution de l’erreur de l’application Exemple Identité', contact: 'support@exemple-identite.test <support@exemple-identite.test>', envoye_le: '2026-12-11', conversation_id: 'C1', destinataires: ['support@exemple-identite.test'], nb_relances: 0 };

test('relance vague (cas du 18/12) refusée : le brouillon reste une réponse et cite la date et le fait d’origine', async () => {
  const { f, appels } = fauxOutlook();
  const vague = `Bonjour,\n\nJe reviens vers vous concernant l'erreur rencontrée avec l'application. Où en est la résolution ?\n\nSincères Salutations.\n${PRENOM}`;
  const b = await preparerRelance('AT', ATTENTE, { f, ia: async () => ({ texte: vague }) });
  assert.ok(b.ok);
  assert.ok(appels.some((x) => /\/messages\/M1\/createReplyAll$/.test(x.u)), 'réponse dans le fil existant');
  assert.equal(appels.filter((x) => x.m === 'POST' && /\/me\/messages$/.test(x.u)).length, 0, 'aucun nouveau mail');
  assert.doesNotMatch(b.texte, /erreur rencontrée/);
  assert.match(b.texte, /11\/12\/2026/);
  assert.match(b.texte, /erreur inconnue/);
  assert.match(b.texte, /iPhone/);
  const corps = appels.find((x) => x.m === 'PATCH').b.body.content;
  assert.match(corps, /erreur inconnue[\s\S]*historique du fil/, 'texte en tête, historique gardé dessous');
});

test('l’IA reçoit le texte complet de l’échange (pas l’aperçu) ; un texte précis et daté est gardé', async () => {
  const { f } = fauxOutlook();
  let consigne = '';
  const precis = `Bonjour,\n\nJe vous ai écrit le 11/12/2026 : l'application Exemple Identité sur mon iPhone affiche « erreur inconnue » à la lecture de la carte.\nJ'attends la marche à suivre pour débloquer mon compte. Où en est ma demande ?\n\nSincères Salutations.\n${PRENOM}`;
  const b = await preparerRelance('AT', ATTENTE, { f, ia: async (c) => { consigne = c; return { texte: precis }; } });
  assert.equal(b.texte, precis);
  assert.match(consigne, /erreur inconnue/);
  assert.match(consigne, /se comprendre SEUL/);
  assert.match(consigne, /11\/12\/2026/);
});

test('attente sans conversation notée : le mail déjà échangé sur ce sujet est retrouvé et la relance y répond', async () => {
  const autre = { id: 'X1', conversationId: 'C9', subject: 'Facture de novembre', receivedDateTime: '2026-12-15T10:00:00Z' };
  const bon = { id: 'M1', conversationId: 'C1', subject: 'Erreur application Exemple Identité', receivedDateTime: '2026-12-11T09:00:00Z' };
  const { f, appels } = fauxOutlook({ recherche: [autre, bon] });
  const b = await preparerRelance('AT', { ...ATTENTE, conversation_id: null }, { f, ia: async () => null });
  assert.ok(b.ok);
  assert.ok(appels.some((x) => /\$search=/.test(x.u)), 'recherche des échanges avec le destinataire');
  assert.ok(appels.some((x) => /conversationId%20eq%20'C1'/.test(x.u)), 'fil du bon sujet lu');
  assert.ok(appels.some((x) => /\/messages\/M1\/createReplyAll$/.test(x.u)), 'réponse dans ce fil');
  assert.match(b.texte, /erreur inconnue/);
});

test('aucun mail sur ce sujet : nouveau mail autonome (date, objet, attendus) ; jamais un fil sans rapport', async () => {
  const { f, appels } = fauxOutlook({ recherche: [{ id: 'X1', conversationId: 'C9', subject: 'Facture de novembre', receivedDateTime: '2026-12-15T10:00:00Z' }] });
  const r = { ...ATTENTE, conversation_id: null, elements: [{ libelle: 'la marche à suivre pour débloquer le compte', etat: 'attendu' }, { libelle: 'accusé', etat: 'coche' }] };
  const b = await preparerRelance('AT', r, { f, ia: async () => null });
  assert.ok(b.ok);
  assert.equal(appels.filter((x) => /createReply/.test(x.u)).length, 0);
  const post = appels.find((x) => x.m === 'POST').b;
  assert.match(post.body.content, /Exemple Identité[\s\S]*11\/12\/2026[\s\S]*marche à suivre pour débloquer le compte/);
  assert.doesNotMatch(post.body.content, /accusé/, 'un élément déjà reçu n’est pas redemandé');
  assert.equal(choisirFil({ objet: 'Devis toiture' }, [{ conversationId: 'A', subject: 'Facture', receivedDateTime: '2026-12-01' }]), null);
});

test('outils purs : date citée, texte de secours, historique dans l’ordre', () => {
  assert.equal(dateCitee('mon mail du 11/12/2026', '2026-12-11'), true);
  assert.equal(dateCitee('mon mail du 11 décembre', '2026-12-11'), true);
  assert.equal(dateCitee('mon mail du 12/11', '2026-12-11'), false);
  assert.equal(dateCitee('rien', null), true);
  assert.equal(relanceComprehensible(`Bonjour,\nOù en est ma demande ?\n${PRENOM}`, { envoye_le: '2026-12-11' }), false);
  const t = texteParDefaut({ objet: 'Devis cuisine', contact: 'Paul Girard', envoye_le: '2026-12-01' }, { origine: ORIGINE });
  assert.match(t, /^Bonjour Paul,\n\n.*Devis cuisine \(mon mail du 01\/12\/2026\)/);
  assert.match(t, /Pour rappel, je vous écrivais : « L'application/);
  assert.ok(t.endsWith(PRENOM));
  const h = historiqueLisible([{ ...filExemple()[0], sentDateTime: '2026-12-12T09:00:00Z', uniqueBody: { content: 'deuxième' } }, filExemple()[0]]);
  assert.ok(h.indexOf('erreur inconnue') < h.indexOf('deuxième'));
});

test('ecrireRelance sans IA : texte de secours qui cite le message d’origine', async () => {
  const t = await ecrireRelance(ATTENTE, { ia: async () => { throw new Error('panne'); }, origine: ORIGINE });
  assert.match(t, /erreur inconnue/);
});

test('brouillon_mail : nouveau mail refusé si un échange existe avec l’adresse (id renvoyé pour répondre dans le fil)', () => {
  const src = fs.readFileSync('api/_outils_notes.js', 'utf8');
  assert.match(src, /if \(!id && !a\.nouveau\) \{\s*const avant = await chercherEchanges\(at, dest\);\s*if \(avant\.length\) return \{ brouillon_cree: false/);
  assert.match(src, /TOUJOURS une réponse dans le fil d'un mail qui existe/);
  const l = echangesAvec([{ id: 'M7', from: { emailAddress: { address: 'a@b.fr' } }, toRecipients: [], receivedDateTime: '2026-12-01T00:00:00Z', subject: 's', bodyPreview: 'x' }], 'a@b.fr');
  assert.equal(l[0].id, 'M7');
});
