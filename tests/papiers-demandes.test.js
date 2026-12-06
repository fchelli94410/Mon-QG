// Demandes de papiers préparées seules (06/12/2026) : COL6 (papier sans paiement en retard = brouillon prêt), COL11 (2072 des
// SCI : brouillon le 1er avril, alerte le 30 avril), COL8 (fournisseur ou expéditeur jamais vu → « nouveau papier à suivre ? »).
// Aucun réseau : Outlook est remplacé par une fausse fonction ; jamais d'envoi.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estSansPaiement, papiersEnRetard, brouillonDemande, etat2072, suivi2072, brouillon2072, creerBrouillons,
  fournisseurDuLibelle, nouveauxFournisseurs, nouveauxExpediteurs, questionJanvier, questionVeille, adressesDe
} from '../api/_papiers_demandes.js';
import { DEMANDES } from '../api/_config.js';

const AUJ = '2026-12-06';
const etat = (groupes, societe = 'fci', nom = 'FCI') => ({ societe, nom, groupes });
const doc = (o, cases) => ({ id: 'x', nom: 'Papier', collecte: 'comptable', ou: 'Fideliance', ...o, cases });

test('papier sans paiement : acte, bail, IFU, attestations oui ; facture, abonnement non', () => {
  for (const nom of ['Acte de vente', 'Bail commercial', 'IFU des banques', 'Attestation annuelle des cotisations Urssaf', 'Bilan et liasse'])
    assert.ok(estSansPaiement({ nom }), nom);
  for (const nom of ['Facture d’honoraires Fideliance', 'Abonnement Claude (Anthropic)', 'Avis de CFE', 'Navigo'])
    assert.ok(!estSansPaiement({ nom }), nom);
  assert.ok(estSansPaiement({ nom: 'Navigo', sansPaiement: true }), 'forcé par le catalogue');
  assert.ok(!estSansPaiement({ nom: 'Bail', sansPaiement: false }), 'exclu par le catalogue');
});

test('COL6 : papier en retard jamais demandé → brouillon de demande prêt {a, objet, corps}', () => {
  const etats = [etat([{ id: 'comptes', nom: 'Comptes', docs: [
    doc({ id: 'bilan', nom: 'Bilan et liasse' }, [{ periode: '2025', libelle: 'exercice 2025', etat: 'manque', limite: '2026-05-31', aDemander: true }]),
    doc({ id: 'cfe', nom: 'Avis de CFE', collecte: 'toi' }, [{ periode: '2025', etat: 'manque', limite: '2025-12-31', aDemander: true }]),
    doc({ id: 'fec', nom: 'Fichier des écritures (FEC)' }, [{ periode: '2025', etat: 'manque', limite: '2026-06-30', aDemander: true }]),
    doc({ id: 'appro', nom: 'Décisions de l’associé unique' }, [{ periode: '2026', etat: 'a_venir', limite: '2027-06-30' }])
  ] }])];
  const l = papiersEnRetard(etats, AUJ);
  assert.deepEqual(l.map((p) => p.doc), ['Bilan et liasse'], 'CFE = paiement ; FEC pas « sans paiement » ; à venir = pas en retard');
  const p = l[0];
  assert.equal(p.type, 'demande');
  assert.equal(p.retard, 189);
  const b = brouillonDemande(p);
  assert.deepEqual(Object.keys(b), ['a', 'objet', 'corps']);
  assert.equal(b.a, DEMANDES.contacts.comptable.mail || '', 'comptable (adresse de config/demandes.json, vide = Franck la complète)');
  assert.match(b.objet, /^Demande : Bilan et liasse exercice 2025 – FCI$/);
  assert.match(b.corps, /^Bonjour,\n\nPouvez-vous m'envoyer bilan et liasse \(exercice 2025\) de FCI \?/);
  assert.match(b.corps, /au plus tard le 31\/05\/2026/);
  assert.match(b.corps, /Sincères Salutations\.\nFranck$/);
});

test('COL6 : demandé il y a plus de 30 jours, pas reçu → relance à la même personne ; demandé récemment → rien', () => {
  const vieux = { date: '2026-10-27', a: 'Vanessa Martin <vanessa@exemple.fr>', objet: 'compte courant' };
  const etats = [etat([{ id: 'freeriders', nom: 'Freeriders (SCI)', docs: [
    doc({ id: 'cc', nom: 'Solde du compte courant' }, [{ periode: '2025', libelle: 'exercice 2025', etat: 'manque', limite: '2026-07-31', demande: vieux }]),
    doc({ id: 'appro', nom: 'PV d’AG (approbation des comptes)' }, [{ periode: '2025', etat: 'manque', limite: '2026-07-31', demande: { date: '2026-11-30', a: 'x@exemple.fr' } }])
  ] }], 'participations', 'Sociétés (contrôle)')];
  const l = papiersEnRetard(etats, AUJ);
  assert.equal(l.length, 1);
  assert.equal(l[0].type, 'relance');
  assert.equal(l[0].a, 'vanessa@exemple.fr');
  const b = brouillonDemande(l[0]);
  assert.equal(b.a, 'vanessa@exemple.fr');
  assert.match(b.objet, /^Relance : Solde du compte courant exercice 2025 – Freeriders \(SCI\)$/);
  assert.match(b.corps, /^Bonjour Vanessa,\n\nJe reviens à nouveau vers vous/);
  assert.match(b.corps, /demandé le 27\/10\/2026/);
});

test('COL6 : à récupérer soi-même sans contact = pas de brouillon ; même papier suivi deux fois = une demande ; état illisible ignoré', () => {
  const c = [{ periode: '2025', etat: 'manque', limite: '2026-03-31', aDemander: true }];
  const etats = [
    etat([{ id: 'banque', nom: 'Banque', docs: [doc({ id: 'ifu', nom: 'IFU', collecte: 'toi' }, c)] }]),
    etat([{ id: 'sci', nom: 'SCI', docs: [doc({ id: 'les3m', nom: 'Les 3M : bilan', memeQue: 'les3m|bilan' }, c)] }], 'chelsy', 'Chelsy'),
    etat([{ id: 'les3m', nom: 'Les 3M', docs: [doc({ id: 'bilan', nom: 'Bilan et liasse', memeQue: 'les3m|bilan' }, c)] }], 'participations', 'Sociétés'),
    { erreur: 'illisible' }, null
  ];
  const l = papiersEnRetard(etats, AUJ);
  assert.equal(l.length, 1, 'IFU « toi » sans contact : rien ; les3m une seule fois');
  assert.match(l[0].cle, /^papier:les3m\|bilan\|2025\|demande$/);
});

test('COL11 : 2072 : rien avant avril, brouillons dès le 1er avril, alerte à partir du 30 avril, rien si reçue', () => {
  const part = (etatTrident) => [etat([
    { id: 'letrident', nom: 'Le Trident (SCI)', docs: [{ id: 'bilan', nom: 'Bilan et liasse', cases: [{ periode: '2026', etat: etatTrident }] }] },
    { id: 'freeriders', nom: 'Freeriders (SCI)', docs: [{ id: 'bilan', nom: 'Bilan et liasse', cases: [{ periode: '2026', etat: 'ok' }] }] }
  ], 'participations', 'Sociétés (contrôle)')];
  const cfg = { ...DEMANDES, sci2072: [{ groupe: 'letrident', nom: 'Le Trident', gerant: 'Vanessa Soubrier', mail: 'gerant@exemple.fr' }, { groupe: 'freeriders', nom: 'Les Freeriders' }, { groupe: 'absente', nom: 'Pas lue' }] };
  assert.equal(etat2072(part('manque'), '2027-03-31', cfg).phase, 'tot');
  assert.deepEqual(suivi2072(part('manque'), '2027-03-31', cfg).brouillons, []);
  const avril = suivi2072(part('manque'), '2027-04-01', cfg);
  assert.equal(avril.an, 2026);
  assert.equal(avril.alerte, null);
  assert.deepEqual(avril.brouillons.map((b) => b.cle), ['2072:letrident:2026'], 'Freeriders reçue ; société non lue jamais « absente »');
  assert.equal(avril.brouillons[0].a, 'gerant@exemple.fr');
  assert.match(avril.brouillons[0].objet, /^Déclaration 2072 2026 – Le Trident$/);
  assert.match(avril.brouillons[0].corps, /^Bonjour Vanessa,\n\nPouvez-vous m'envoyer la déclaration 2072 de Le Trident pour 2026/);
  assert.equal(suivi2072(part('manque'), '2027-04-29', cfg).alerte, null);
  const fin = suivi2072(part('manque'), '2027-04-30', cfg);
  assert.match(fin.alerte.titre, /^2072 2026 pas reçue au 30 avril : Le Trident$/);
  assert.equal(fin.alerte.source_id, '2072:2026');
  assert.equal(suivi2072(part('ok'), '2027-04-30', cfg).alerte, null, 'reçue : pas d’alerte');
  assert.equal(etat2072([], '2027-04-30', cfg).phase, 'hors', 'participations non lues : rien');
  assert.deepEqual(brouillon2072({ nom: 'Boost Invest' }, 2026).a, '');
});

test('brouillons créés dans Outlook : POST /me/messages seulement, jamais d’envoi, un seul par clé', async () => {
  const appels = [];
  const f = /** @type {any} */ (async (url, o) => { appels.push({ url, o }); return { ok: true, json: async () => ({ id: 'B' + appels.length, webLink: 'https://outlook/x' }) }; });
  const r = await creerBrouillons('jeton', [
    { cle: 'k1', a: 'gerant@exemple.fr', objet: 'Déclaration 2072', corps: 'Bonjour,\n\nTexte.\n\nSincères Salutations.\nFranck' },
    { cle: 'k2', a: '', objet: 'Sans adresse', corps: 'Bonjour' },
    { cle: 'k3', a: 'x@exemple.fr', objet: 'Déjà fait', corps: 'x' }
  ], { deja: { k3: { le: '2026-12-01' } }, f });
  assert.deepEqual(r.crees.map((c) => c.cle), ['k1', 'k2']);
  assert.ok(appels.every((x) => x.url === 'https://graph.microsoft.com/v1.0/me/messages' && x.o.method === 'POST'));
  assert.ok(!appels.some((x) => /send/i.test(x.url)), 'jamais /send');
  const b1 = JSON.parse(appels[0].o.body), b2 = JSON.parse(appels[1].o.body);
  assert.deepEqual(b1.toRecipients, [{ emailAddress: { address: 'gerant@exemple.fr' } }]);
  assert.deepEqual(b2.toRecipients, [], 'sans adresse : brouillon prêt, Franck ajoute le destinataire');
  assert.match(b1.body.content, /Century Gothic/);
  const ko = await creerBrouillons('jeton', [{ cle: 'k', a: '', objet: 'o', corps: 'c' }], { f: /** @type {any} */ (async () => ({ ok: false, status: 500 })) });
  assert.deepEqual(ko, { crees: [], erreurs: ['o : Outlook 500'] });
});

test('COL8 : fournisseur fictif jamais vu en banque → « nouveau papier à suivre ? » ; connu ou déjà vu → rien', () => {
  assert.equal(fournisseurDuLibelle('PRLV SEPA OHM ENERGIE REF 12345'), 'ohm energie');
  assert.equal(fournisseurDuLibelle('CARTE X1234 12/03 ZORGLUB SARL'), 'zorglub');
  const ops = [
    { date: '2026-11-04', libelle: 'PRLV SEPA ZORGLUB SARL', montant: 42 },
    { date: '2026-11-05', libelle: 'PRLV SEPA ZORGLUB SARL', montant: 42 },
    { date: '2026-11-06', libelle: 'CARTE X1234 OVH SAS', montant: 9.99 },
    { date: '2026-11-07', libelle: 'VIR LOYER', montant: 500, compteProbable: '706' },
    { date: '2026-11-08', libelle: 'PRLV SEPA ANCIEN FOURNISSEUR', montant: 10 },
    { date: '2026-11-09', libelle: 'VIR RECU CLIENT', montant: 10, sens: 'credit' }
  ];
  const l = nouveauxFournisseurs(ops, { connus: [/\bovh\b/i, /./], deja: ['ancien fournisseur'] });
  assert.deepEqual(l.map((x) => x.cle), ['veille:banque:zorglub']);
  assert.match(l[0].texte, /Nouveau fournisseur en banque : « zorglub » .* Nouveau papier à suivre \?$/);
  const q = questionVeille(l[0]);
  assert.equal(q.cle, 'veille:banque:zorglub', 'clé unique : le guichet ne la repose jamais');
  assert.equal(q.action.type, 'info');
});

test('COL8 : nouvel expéditeur avec pièce jointe → question ; sans pièce jointe, connu ou Franck → rien', () => {
  const mail = (address, hasAttachments, subject = 'Facture') => ({ from: { emailAddress: { name: 'X', address } }, hasAttachments, subject });
  const inbox = [mail('factures@nouveau.fr', true), mail('factures@nouveau.fr', true), mail('info@sanspj.fr', false), mail('Connu@Ancien.fr', true), mail('fchelli@altedis.com', true)];
  const l = nouveauxExpediteurs(inbox, { connus: ['connu@ancien.fr'] });
  assert.deepEqual(l.map((x) => x.cle), ['veille:mail:factures@nouveau.fr']);
  assert.match(l[0].texte, /Nouveau papier à suivre \?$/);
  assert.deepEqual(adressesDe(inbox), ['factures@nouveau.fr', 'info@sanspj.fr', 'connu@ancien.fr', 'fchelli@altedis.com']);
});

test('COL8 : question de janvier, une fois par an', () => {
  assert.equal(questionJanvier('2026-12-06'), null);
  const q = questionJanvier('2027-01-03');
  assert.equal(q.cle, 'veille:janvier:2027');
  assert.match(q.texte, /nouveau papier à suivre/);
});
