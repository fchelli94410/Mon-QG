// C157 (REL8, REL10) : une attente n'est créée que si la demande est écrite par l'utilisateur lui-même ; « Documents pour… » est le
// travail de Claude. Formes de mails vues en vrai (iPhone, Outlook), contenu inventé. Aucun réseau réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { texteEcrit, texteDemande, texteReponse, demandeEcrite, quoiClair, aSoiMeme } from '../api/_texte_envoi.js';
import { attentesVisibles, attenteDeClaude, travailPourClaude } from '../api/_coeur/technique.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';

const m = (content) => ({ body: { contentType: 'text', content } });
const SIG = '\r\n\r\nSincères salutations\r\n\r\nPaul EXEMPLE\r\n\r\nEnvoyé de mon iPhone\r\n\r\n';

test('texteEcrit : coupe au mail cité ou transféré (iPhone, Outlook, anglais, sur plusieurs lignes)', () => {
  const coupes = [
    'Le 14 déc. 2026 à 20:02, Agence <a@exemple.fr> a écrit :\r\n\r\nPouvez-vous payer ?',
    'Le 14 déc. 2026 à 20:02, Agence Très Longue\r\n<agence@exemple.fr> a écrit :\r\n\r\nPouvez-vous payer ?',
    'De : Agence <a@exemple.fr>\r\nEnvoyé : mardi 8 décembre 2026 14:55\r\nÀ : Paul\r\nObjet : test\r\n\r\nPouvez-vous payer ?',
    'Début du message transféré :\r\n\r\nDe: Agence\r\nDate: 10 décembre\r\n\r\nPouvez-vous payer ?',
    '________________________________\r\nFrom: Agence\r\nSent: Monday\r\n\r\nPouvez-vous payer ?',
    'Mar 14 déc. 2026, Agence <a@exemple.fr> a écrit :\r\nPouvez-vous payer ?',
    'Agence <a@exemple.fr> a écrit le 14/12 :\r\nPouvez-vous payer ?',
    'Le lundi 14 décembre\r\n2026 à 20:02,\r\nAgence Exemple\r\n<a@exemple.fr> a écrit :\r\nPouvez-vous payer ?',
    'Expéditeur : Agence\r\nDate : lundi\r\nPouvez-vous payer ?',
    'On Mon, Dec 14, 2026 at 8:02 PM Agence <a@exemple.fr> wrote:\r\n> Pouvez-vous payer ?'
  ];
  for (const c of coupes) {
    const t = texteEcrit(m('Bonjour,\r\n\r\nvoici la facture.' + SIG + c));
    assert.match(t, /voici la facture/, c); assert.doesNotMatch(t, /payer|Agence/, c);
  }
  assert.equal(texteEcrit(m('De : Agence\r\nEnvoyé : mardi\r\n\r\nTexte')), '', 'transfert sans un mot');
  assert.match(texteEcrit(m('Le devis 12 est trop cher.\r\nPouvez-vous le revoir ?\r\nLe 14 déc. 2026, Agence a écrit :\r\nnon')), /Le devis 12[\s\S]*le revoir \?$/, 'ses phrases en « Le » restent');
  assert.match(texteEcrit(m('De : lundi à mardi je suis absent.\r\nMerci de me rappeler.')), /me rappeler/);
  assert.equal(texteEcrit({ body: { contentType: 'html', content: '<style>a{}</style><p>Merci de m&rsquo;envoyer le devis</p><p>De : Agence</p><p>Envoyé : lundi</p>' } }), 'Merci de m’envoyer le devis');
  assert.equal(texteEcrit({ bodyPreview: 'Avez-vous reçu le chèque ?' }), 'Avez-vous reçu le chèque ?', 'corps absent : l’aperçu');
  assert.match(texteEcrit(m('Le syndic m’a écrit : il refuse.\r\nPouvez-vous revoir sa position ?')), /revoir sa position/);
  assert.equal(texteEcrit(m('> Votre question\r\nPouvez-vous rappeler ?')), 'Pouvez-vous rappeler ?');
  const t0 = Date.now(); texteEcrit(m(' '.repeat(100000) + 'le '.repeat(30000))); assert.ok(Date.now() - t0 < 1500, 'jamais lent');
  assert.equal(texteEcrit(null), '');
});

test('texteReponse : « mes réponses ci-dessous » garde le mail entier (C158)', () => {
  const suite = '\r\nLe 1 déc. 2026, Paul a écrit :\r\nQuel prix ? 100';
  assert.match(texteReponse(m('Voir mes réponses ci-dessous' + suite)), /Quel prix/);
  assert.doesNotMatch(texteReponse(m('Bonjour, oui' + suite)), /Quel prix/);
});

test('demandeEcrite : la phrase doit être dans son texte à lui', () => {
  const mail = m('Bonjour,\r\nPouvez vous me redonner l’adresse\r\npour la réclamation.' + SIG + 'De : Agence\r\nEnvoyé : lundi\r\n\r\nMerci de nous envoyer le chèque');
  assert.equal(demandeEcrite({ demande: 'Pouvez vous me redonner l\'adresse pour la réclamation.' }, mail), true, 'apostrophe et retour à la ligne');
  assert.equal(demandeEcrite({ demande: 'Merci de nous envoyer le chèque' }, mail), false, 'phrase de l’autre personne');
  assert.equal(demandeEcrite({ demande: 'Pouvez-vous confirmer la résiliation ?' }, mail), false, 'phrase inventée');
  for (const d of [undefined, null, '', 'Bonjour']) assert.equal(demandeEcrite({ demande: d }, mail), false);
  assert.equal(demandeEcrite(null, mail), false);
});

test('C175 : un échange recopié dans le mail n’est pas une demande au destinataire', () => {
  const colle = m('Leur réponse :\r\n\r\nSERVICE EXEMPLE\r\nLe 16 décembre 2026\r\nBonjour, votre demande est terminée.\r\n\r\nMoi :\r\n\r\nBonjour Madame, pouvez-vous m’indiquer ce que vous appelez un contrat exclusif ?' + SIG);
  assert.equal(texteDemande(colle), '');
  assert.equal(demandeEcrite({ demande: 'pouvez-vous m’indiquer ce que vous appelez un contrat exclusif ?' }, colle), false);
  assert.match(texteEcrit(colle), /contrat exclusif/, 'le texte entier reste lu ailleurs');
  const avant = m('Peux-tu me renvoyer le contrat signé ?\r\n\r\nVoici leur réponse :\r\nMerci de nous adresser le chèque');
  assert.equal(demandeEcrite({ demande: 'Peux-tu me renvoyer le contrat signé ?' }, avant), true, 'sa demande au-dessus reste');
  assert.equal(demandeEcrite({ demande: 'Merci de nous adresser le chèque' }, avant), false);
  for (const t of ['Ma question :\r\nPouvez-vous rappeler demain ?', 'Ma demande :\r\nPouvez-vous rappeler demain ?', 'Leur réponse : elle ne suffit pas.\r\nPouvez-vous rappeler demain ?', 'Dites-moi :\r\nPouvez-vous rappeler demain ?'])
    assert.equal(demandeEcrite({ demande: 'Pouvez-vous rappeler demain ?' }, m(t)), true, t);
});

test('quoiClair : un titre de 3 mots au moins, sinon sa phrase', () => {
  assert.equal(quoiClair({ quoi: 'Devis du radiateur', demande: 'x' }), 'Devis du radiateur');
  assert.equal(quoiClair({ quoi: 'CFP', demande: 'Pouvez-vous m’envoyer l’attestation ?' }), 'Pouvez-vous m’envoyer l’attestation ?');
  assert.equal(quoiClair({ quoi: 'TR: facture 123', demande: 'Pouvez-vous la payer ?' }), 'Pouvez-vous la payer ?');
  assert.ok(quoiClair({ demande: 'mot '.repeat(60) }).length <= 90);
});

test('aSoiMeme : tous les destinataires sont l’utilisateur', () => {
  const a = (...l) => l.map((address) => ({ emailAddress: { address } })), moi = /paul@exemple\.fr/i;
  assert.equal(aSoiMeme({ toRecipients: a('Paul@exemple.fr') }, moi), true);
  assert.equal(aSoiMeme({ toRecipients: a('paul@exemple.fr', 'b@autre.fr') }, moi), false);
  assert.equal(aSoiMeme({ toRecipients: a('paul@exemple.fr'), ccRecipients: a('b@autre.fr') }, moi), false);
  assert.equal(aSoiMeme({ toRecipients: [] }, moi), false);
});

test('suivreEnvois : 4 mails envoyés → une seule attente, celle qui a une demande écrite ; le mail à soi-même n’est pas lu par l’IA', async () => {
  const { brancherBase } = await import('../api/_coeur/robots.js');
  const { suivreEnvois } = await import('../api/_tri_envois.js');
  const { RE_MES_ADRESSES, BOITE } = await import('../api/_config.js');
  const moi = RE_MES_ADRESSES.test(BOITE) ? BOITE : null;
  const t0 = Date.now() - 3600e3, envoi = (i, sujet, texte, adr = `c${i}@societe${i}.fr`) => ({ id: 'e' + i, subject: sujet, sentDateTime: new Date(t0 + i * 1000).toISOString(), internetMessageId: `<e${i}@x>`, conversationId: 'cv' + i,
    toRecipients: [{ emailAddress: { name: 'Contact ' + i, address: adr } }], body: { contentType: 'text', content: texte }, bodyPreview: texte.slice(0, 255) });
  const liste = [envoi(1, 'TR: facture', 'De : Agence\r\nEnvoyé : lundi\r\n\r\nMerci de nous payer la facture'), envoi(2, 'Radiateur', 'Bonjour, pouvez-vous m’envoyer le devis du radiateur ?'), envoi(3, 'Info', 'Voici le document.'),
    ...(moi ? [envoi(4, 'SECRET', 'code', moi)] : [])];
  const avant = globalThis.fetch, cle = process.env.GEMINI_API_KEY; let vu = '';
  process.env.GEMINI_API_KEY = 'x';
  const base = baseMemoire(); brancherBase(base);
  globalThis.fetch = /** @type {any} */ (async (url, o = {}) => {
    const u = decodeURIComponent(String(url)), json = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (u.includes('generativelanguage')) { vu = JSON.parse(o.body).contents[0].parts[0].text;
      return json({ candidates: [{ content: { parts: [{ text: JSON.stringify([{ id: '1', attente: true, sur: true, demande: 'Merci de nous payer la facture', quoi: 'Paiement de la facture', contact: 'Agence' }, { id: '2', attente: true, sur: true, demande: 'pouvez-vous m’envoyer le devis du radiateur ?', quoi: 'Devis', contact: 'Plombier' }, { id: '3', attente: true, sur: true, quoi: 'Retour sur le document', contact: 'X' }]) }] } }] }); }
    if (u.includes('sentDateTime ge')) return json({ value: liste });
    if (u.includes('api.notion.com')) return json(o.method === 'POST' && u.endsWith('/pages') ? { object: 'page', id: 'p1', properties: {} } : { results: [], has_more: false });
    return json({ value: [] });
  });
  try { await suivreEnvois('T', {}, [], Date.now()); } finally { globalThis.fetch = avant; brancherBase(null); if (cle === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = cle; }
  assert.match(vu, /\(rien : simple transfert\)/); assert.doesNotMatch(vu, /nous payer|SECRET/);
  const r = base.tables.qg_relances || [];
  assert.deepEqual(r.map((x) => x.objet), ['pouvez-vous m’envoyer le devis du radiateur ?']);
});

test('REL10 : « Documents pour… » n’est pas une carte de l’utilisateur ; Claude la lit avec ce qui manque', async () => {
  const { attenteDuDossier } = await import('../api/_coeur/documentsAttente.js');
  const { lireDonnees } = await import('../api/_coeur/api.js');
  const base = baseMemoire(), k = coeur({ base, aujourdhui: () => '2026-12-15' });
  await attenteDuDossier(k, { id: 'D1', titre: 'Vente', contact: null, fiche: { documents: [{ libelle: 'Diagnostic amiante' }, { libelle: 'Plan', recu: true }] } });
  await k.creerRelance({ objet: 'Devis du plombier', contact: 'Plombier', forcer: true });
  const l = base.tables.qg_relances;
  assert.equal(l.filter(attenteDeClaude).length, 1); assert.equal(attentesVisibles(null), null);
  assert.deepEqual((await lireDonnees({ base })).relances.map((r) => r.objet), ['Devis du plombier']);
  const { relancesADecider } = await import('../api/_coeur/regles.js'), { relancesSansAdresse } = await import('../api/_coeur/relancesDues.js');
  const due = l.map((r) => ({ ...r, contact: null, destinataires: [], conversation_id: null, prochaine: '2026-12-01' })), ids = new Set(l.map((r) => String(r.id)));
  assert.deepEqual(relancesSansAdresse({ relances: due, aujourdhui: '2026-12-15', verifiees: ids }).map((r) => r.objet), ['Devis du plombier'], 'jamais de question d’adresse');
  assert.deepEqual(relancesADecider(due.map((r) => ({ ...r, nb_relances: 3 })), '2026-12-15').map((r) => r.objet), ['Devis du plombier']);
  const panne = { lire: async (t) => { if (t === 'qg_relances') throw new Error('panne'); return [{ id: 't1', source: 'garde', titre: 'x', statut: 'ouverte' }]; } };
  assert.equal((await travailPourClaude(panne)).length, 2, 'attentes illisibles : les tâches restent, et c’est dit');
  assert.deepEqual((await travailPourClaude(base)).map((x) => x.detail), ['Encore attendu : Diagnostic amiante']);
});
