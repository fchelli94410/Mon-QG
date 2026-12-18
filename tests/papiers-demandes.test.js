// Demandes de papiers préparées seules (06/12/2026) : COL6 (papier sans paiement en retard = brouillon prêt), COL11 (2072 des
// SCI : brouillon le 1er avril, alerte le 30 avril), COL8 (fournisseur ou expéditeur jamais vu → « nouveau papier à suivre ? »).
// Aucun réseau : Outlook est remplacé par une fausse fonction ; jamais d'envoi.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estSansPaiement, papiersEnRetard, brouillonDemande, etat2072, suivi2072, brouillon2072, creerBrouillons,
  fournisseurDuLibelle, nouveauxFournisseurs, nouveauxExpediteurs, questionJanvier, questionVeille, adressesDe,
  brouillonsDuPassage, demandesSeules, veilleMails, veilleBanque, questionRegime, alerte2072, historiqueAdresses, memoriserVeille
} from '../api/_papiers_demandes.js';
import { DEMANDES, GESTION } from '../api/_config.js';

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
  const cfg = { ...DEMANDES, contacts: { comptable: { ...DEMANDES.contacts.comptable, mail: 'compta@fideliance.fr' } } };
  assert.equal(brouillonDemande(papiersEnRetard(etats, AUJ, cfg)[0]).a, 'compta@fideliance.fr', 'FCI : le comptable déclaré (Fideliance)');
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
  assert.match(b.objet, /^Relance : Solde du compte courant exercice 2025 – Freeriders \(SCI\) \(demande du 27\/10\/2026\)$/, 'date de la demande dans l’objet : deux relances jamais confondues');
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
  const cfg = { ...DEMANDES, sci2072: [{ groupe: 'letrident', nom: 'Le Trident', gerant: 'Vanessa Soubrier', mail: 'gerant@exemple.fr', regime: 'IR' }, { groupe: 'freeriders', nom: 'Les Freeriders', regime: 'IR' }, { groupe: 'absente', nom: 'Pas lue', regime: 'IR' }] };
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
  assert.match(fin.alerte.detail, /brouillon à préparer pour Le Trident/, 'aucun brouillon enregistré : jamais « prêts dans Outlook »');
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
  assert.equal(r.reste, 0);
  assert.ok(appels.every((x) => x.url === 'https://graph.microsoft.com/v1.0/me/messages' && x.o.method === 'POST'));
  assert.ok(!appels.some((x) => /send/i.test(x.url)), 'jamais /send');
  const b1 = JSON.parse(appels[0].o.body), b2 = JSON.parse(appels[1].o.body);
  assert.deepEqual(b1.toRecipients, [{ emailAddress: { address: 'gerant@exemple.fr' } }]);
  assert.deepEqual(b2.toRecipients, [], 'sans adresse : brouillon prêt, Franck ajoute le destinataire');
  assert.match(b1.body.content, /Century Gothic/);
  const ko = await creerBrouillons('jeton', [{ cle: 'k', a: '', objet: 'o', corps: 'c' }], { f: /** @type {any} */ (async () => ({ ok: false, status: 500 })) });
  assert.deepEqual(ko.crees, []);
  assert.deepEqual(ko.erreurs, ['o : Outlook 500']);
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

test('D171 : CV, candidature ou mail sans mot de compta → pas de question « nouvel expéditeur »', () => {
  const mail = (address, subject, bodyPreview = '') => ({ from: { emailAddress: { name: 'X', address } }, hasAttachments: true, subject, bodyPreview });
  const inbox = [mail('rh@cabinet.fr', 'Excellente candidature : 3 ans d\'expertise', 'Ci-joint mon CV'), mail('a@b.fr', 'Bonjour', 'photos du week-end'),
    mail('invoice+statements@editeur.com', 'Your receipt from Editeur #1'), mail('c@d.fr', 'Votre facture de novembre')];
  assert.deepEqual(nouveauxExpediteurs(inbox).map((x) => x.adresse), ['invoice+statements@editeur.com', 'c@d.fr']);
});

test('D171 (relecture) : un expéditeur écarté (mail sans mot de compta) n\'est pas noté connu ; sa facture suivante pose la question', async () => {
  const kv = new Map([['veille-expediteurs', { adresses: ['vieux@connu.fr'], historiqueLu: true }]]);
  const o = { etatLire: async (k) => kv.get(k), etatEcrire: async (k, v) => { kv.set(k, v); }, auj: '2026-12-15' };
  const mail = (subject) => ({ id: subject, from: { emailAddress: { name: 'X', address: 'fourn@nouveau.fr' } }, hasAttachments: true, subject, bodyPreview: '' });
  const poses = [];
  await veilleMails([mail('Bonjour')], { ...o, poser: async (q) => { poses.push(q); } });
  assert.equal(poses.length, 0);
  assert.ok(!kv.get('veille-expediteurs').adresses.includes('fourn@nouveau.fr'), 'pas noté connu');
  await veilleMails([mail('Votre facture')], { ...o, poser: async (q) => { poses.push(q); } });
  assert.equal(poses.length, 1);
});

test('COL8 : question de janvier, une fois par an', () => {
  assert.equal(questionJanvier('2026-12-06'), null);
  const q = questionJanvier('2027-01-03');
  assert.equal(q.cle, 'veille:janvier:2027');
  assert.match(q.texte, /nouveau papier à suivre/);
});

// ---------- 06/12 : corrections de la relecture indépendante ----------

// États « tout manque » bâtis sur la VRAIE config (config/gestion.json), comme etatGestion les rend (memeQue repris tel quel).
const etatsVrais = (periode = '2025', limite = '2026-07-31', sauf = () => false) => Object.values(GESTION.societes).map((soc) => ({
  societe: soc.id, nom: soc.nom,
  groupes: soc.groupes.map((g) => ({ id: g.id, nom: g.nom, docs: g.docs.map((d) => ({
    id: d.id, nom: d.nom, collecte: d.collecte, ou: d.ou || '', ...(d.memeQue ? { memeQue: d.memeQue } : {}),
    cases: [{ periode, libelle: `exercice ${periode}`, etat: sauf(soc.id, g.id, d.id) ? 'ok' : 'manque', limite, aDemander: true }]
  })) }))
}));

test('relecture 1 : même papier suivi deux fois (VRAIE config) → un seul brouillon, même avec la 2072 en août', () => {
  const etats = etatsVrais();
  const l = papiersEnRetard(etats, '2026-08-15');
  const communs = l.map((p) => p.commun);
  assert.equal(new Set(communs).size, communs.length, 'jamais deux entrées pour le même papier');
  for (const sci of ['les3m', 'freeriders', 'letrident']) for (const quoi of ['bilan', 'cc'])
    assert.equal(l.filter((p) => p.commun === `${sci}|${quoi}|2025`).length, 1, `${sci} ${quoi} : une seule demande`);
  assert.ok(!l.some((p) => /^papier:participations\|(les3m|freeriders|letrident)\|(bilan|cc)\|/.test(p.cle)), 'plus de clé participations|… pour un papier suivi aussi côté Chelsy');
  const b3m = l.find((p) => p.commun === 'les3m|bilan|2025');
  // 07/12 (audit des données d'entrée) : plaquette d'une SCI de Chelsy cherchée d'abord dans les mails et OneDrive ; en dernier
  // recours, le gérant ou l'expert-comptable de la SCI (brouillon à Franck, à transférer), jamais Fideliance
  assert.equal(b3m.vers, 'moi', 'expert-comptable de la société, pas Fideliance');
  const { brouillons } = brouillonsDuPassage(etats, '2026-08-15', true);
  const sur3m = brouillons.filter((b) => /Les 3M/.test(b.objet) && /bilan|2072/i.test(b.objet));
  assert.equal(sur3m.length, 1, 'bilan Les 3M + 2072 Les 3M : un seul brouillon (avant : 3)');
  assert.match(sur3m[0].corps, /avec la déclaration 2072 2025 et son annexe \(2072-A\)/);
  assert.ok(!brouillons.some((b) => b.cle === '2072:les3m:2025'), 'la 2072 est dans le brouillon du bilan');
  assert.equal(new Set(brouillons.map((b) => b.cle)).size, brouillons.length);
});

test('relecture 1 : memeQue comparé dans les deux sens (seul un côté le porte)', () => {
  const c = [{ periode: '2025', etat: 'manque', limite: '2026-03-31', aDemander: true }];
  const etats = [
    etat([{ id: 'sci', nom: 'SCI', docs: [doc({ id: 'les3m', nom: 'Les 3M : bilan', memeQue: 'les3m|bilan' }, c)] }], 'chelsy', 'Chelsy'),
    etat([{ id: 'les3m', nom: 'Les 3M', docs: [doc({ id: 'bilan', nom: 'Bilan et liasse', ou: 'expert-comptable de la société' }, c)] }], 'participations', 'Sociétés (contrôle)')
  ];
  const l = papiersEnRetard(etats, AUJ);
  assert.equal(l.length, 1);
  assert.equal(l[0].cle, 'papier:les3m|bilan|2025|demande');
});

test('relecture 3 : papier « comptable » d’une société sans comptable déclaré → brouillon à Franck lui-même, pas à Fideliance', () => {
  const cfg = { ...DEMANDES, contacts: { comptable: { ...DEMANDES.contacts.comptable, mail: 'compta@fideliance.fr' } } };
  const l = papiersEnRetard(etatsVrais('2025', '2026-07-31'), '2026-08-15', cfg);
  const othenys = l.find((p) => p.commun === 'participations|othenys|bilan|2025');
  const b = brouillonDemande(othenys);
  assert.equal(b.a, 'fchelli@altedis.com');
  assert.match(b.objet, /^Demande : Bilan et liasse de l’exercice exercice 2025 – Othenys \(SAS\) \(à envoyer à l’expert-comptable de la société\)$/);
  assert.match(b.corps, /^À envoyer à l’expert-comptable de la société \(Othenys \(SAS\)\)/);
  // 07/12 (S5) : bilans 2025 de FCI et Chelsy : déjà envoyés par mail (27/04/2026) et sur impots.gouv : aucun brouillon à Fideliance
  assert.equal(l.find((p) => p.commun === 'fci|comptes|bilan|2025'), undefined);
  assert.equal(l.find((p) => p.commun === 'chelsy|comptes|bilan|2025'), undefined);
  // 07/12 (G4) : FEC 2025 de FCI et Chelsy = papier « mail » (à retrouver dans les mails puis OneDrive) : aucun brouillon à Fideliance
  assert.equal(l.find((p) => p.commun === 'fci|comptes|fec|2025'), undefined, 'FEC 2025 FCI : à retrouver, pas à demander');
  assert.equal(l.find((p) => p.commun === 'chelsy|comptes|fec|2025'), undefined, 'FEC 2025 Chelsy : à retrouver, pas à demander');
  assert.ok(!l.filter((p) => /fci|chelsy/.test(p.commun)).some((p) => brouillonDemande(p).a === 'compta@fideliance.fr'), 'FCI et Chelsy : aucun brouillon à Fideliance');
  assert.ok(!l.filter((p) => p.societe === 'Sociétés (contrôle)').some((p) => p.a === 'compta@fideliance.fr'), 'jamais Fideliance pour une société de « Sociétés (contrôle) »');
});

test('relecture 5 et 7 : bilan « à vérifier » = 2072 reçue ; SCI au régime inconnu = une question, pas de brouillon', () => {
  const part = [etat(['les3m', 'freeriders', 'letrident', 'boostinvest', 'inconnue'].map((id) => ({ id, nom: id, docs: [{ id: 'bilan', nom: 'Bilan et liasse', cases: [{ periode: '2026', etat: id === 'les3m' ? 'a_verifier' : 'manque' }] }] })), 'participations', 'Sociétés (contrôle)')];
  const cfg = { ...DEMANDES, sci2072: [...DEMANDES.sci2072, { groupe: 'inconnue', nom: 'SCI Inconnue', regime: null }] };
  const e = etat2072(part, '2027-04-10', cfg);
  assert.deepEqual(e.aVerifier.map((x) => x.groupe), ['les3m'], 'Les 3M : bilan trouvé, à vérifier');
  assert.deepEqual(e.manquantes.map((x) => x.groupe), ['freeriders', 'letrident'], 'Les 3M reçue (à vérifier) ; Boost Invest plus suivie ; régime inconnu à part');
  assert.deepEqual(e.regimeInconnu, [{ groupe: 'inconnue', nom: 'SCI Inconnue' }]);
  assert.ok(!suivi2072(part, '2027-04-10', cfg).brouillons.some((b) => /Inconnue|Les 3M|Boost/.test(b.objet)));
  const q = questionRegime(e.regimeInconnu[0]);
  assert.equal(q.cle, 'regime-sci:inconnue');
  assert.equal(q.texte, "SCI Inconnue est-elle à l'IR (2072) ou à l'IS ?");
  assert.ok(DEMANDES.sci2072.some((s) => s.groupe === 'les3m' && s.regime === 'IR'), 'Les 3M reste dans la liste 2072');
  assert.ok(suivi2072(part, '2027-04-10', cfg, { regimes: { inconnue: 'IR' } }).brouillons.some((b) => b.cle === '2072:inconnue:2026'), 'réponse « IR » de Franck : brouillon au gérant');
  assert.ok(!suivi2072(part, '2027-04-10', cfg, { regimes: { inconnue: 'IS' } }).brouillons.some((b) => /Inconnue/.test(b.objet)), 'IS : pas de 2072');
});

test('Boost Invest plus suivie (journal du 04/12/2026) : aucune relance 2072, aucun brouillon, aucune question', async () => {
  const boost = DEMANDES.sci2072.find((s) => s.groupe === 'boostinvest');
  assert.equal(boost.suivi, false);
  assert.match(boost.raison, /ne suit plus/);
  const etats = etatsVrais('2025', '2026-03-31');
  const e = etat2072(etats, '2026-08-15');
  assert.ok(![...e.manquantes, ...e.aVerifier, ...e.regimeInconnu].some((x) => x.groupe === 'boostinvest'));
  assert.ok(!papiersEnRetard(etats, '2026-08-15').some((p) => /boostinvest/.test(p.cle)), 'ni bilan, ni PV, ni compte courant');
  const o = fauxOutlook(), poses = [], taches = [];
  const deps = { ...fauxEtat(), jeton: async () => 'j', f: o.f, poser: async (q) => { poses.push(q); }, tache: async (t) => { taches.push(t); }, max: 1000 };
  await demandesSeules(etats, '2026-08-15', true, deps);
  assert.ok(o.posts.length > 0);
  assert.ok(!o.posts.some((x) => /Boost/i.test(x)), 'aucun brouillon Boost Invest');
  assert.ok(!poses.some((q) => /boost/i.test(`${q.cle} ${q.texte}`)), 'aucune question Boost Invest');
  assert.ok(!taches.some((t) => /Boost/i.test(`${t.titre} ${t.detail}`)), 'aucune alerte Boost Invest');
  const { papiersJamaisDemandes } = await import('../api/_garde.js');
  assert.ok(!papiersJamaisDemandes(etats, '2026-08-15').some((x) => /Boost/i.test(x)), 'pas non plus dans la tâche « papiers jamais demandés »');
});

test('relecture 7 : réponse de Franck à « IR ou IS ? » gardée (qg_etat regime-sci:…)', async () => {
  const { coeur } = await import('../api/_coeur/index.js');
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const c = coeur({ base: baseMemoire() });
  const r = await c.poserQuestion(questionRegime({ groupe: 'boostinvest', nom: 'Boost Invest' }));
  await c.repondre(r.question.id, 'Non');
  assert.equal((await c.base.etats('regime-sci:boostinvest'))[''].regime, 'IS');
});

test('relecture 6 : « brouillons prêts dans Outlook » seulement si la clé est enregistrée avec l’id du brouillon', () => {
  const e = { an: 2026, manquantes: [{ groupe: 'letrident', nom: 'Le Trident' }, { groupe: 'freeriders', nom: 'Les Freeriders' }] };
  assert.match(alerte2072(e, {}).detail, /\(brouillon à préparer pour Le Trident, Les Freeriders\)/);
  assert.doesNotMatch(alerte2072(e, {}).detail, /prêt/);
  const a = alerte2072(e, { '2072:letrident:2026': { le: '2027-04-01', id: 'B1' }, '2072:freeriders:2026': { etat: 'en_cours', depuis: '2027-04-01T01:00:00Z' } });
  assert.match(a.detail, /brouillon prêt dans Outlook pour Le Trident ; brouillon à préparer pour Les Freeriders/);
});

// Faux Outlook : POST /me/messages crée un brouillon ; GET ?$filter=subject retrouve un brouillon par son objet.
const fauxOutlook = (boite = []) => {
  const posts = [];
  const f = /** @type {any} */ (async (url, o = {}) => {
    if (o.method === 'POST') { const b = JSON.parse(o.body); posts.push(b.subject); boite.push({ id: 'B' + boite.length, subject: b.subject }); return { ok: true, json: async () => ({ id: boite[boite.length - 1].id }) }; }
    const sujet = decodeURIComponent(url).match(/subject eq '(.*)'&/)[1].replace(/''/g, "'");
    return { ok: true, json: async () => ({ value: boite.filter((m) => m.subject === sujet) }) };
  });
  return { f, posts, boite };
};
const lot = (n) => Array.from({ length: n }, (_, i) => ({ cle: `k${i + 1}`, a: '', objet: `Objet ${i + 1}`, corps: 'x' }));

test('relecture 2 : coupure au milieu (Vercel 60 s) → pas de doublon au passage suivant ; plafond 5 par passage', async () => {
  const T0 = Date.parse('2026-12-06T02:00:00Z');
  const o = fauxOutlook();
  let memo = {};
  const ecrire = (coupeSur) => async (cle, v) => { if (coupeSur && coupeSur(cle, v)) throw new Error('coupé'); memo = JSON.parse(JSON.stringify(deja1)); };
  const deja1 = {};
  // 1er passage : coupé juste après la création du brouillon k2 (avant d'écrire son id)
  const r1 = await creerBrouillons('j', lot(3), { deja: deja1, f: o.f, maintenant: T0, noter: ecrire((cle, v) => cle === 'k2' && v && v.id) });
  assert.deepEqual(r1.crees.map((c) => c.cle), ['k1', 'k2']);
  assert.equal(memo.k1.id, 'B0');
  assert.equal(memo.k2.etat, 'en_cours', 'k2 noté « en cours » AVANT le brouillon');
  assert.equal(memo.k3, undefined);
  // passage suivant (15 min plus tard), avec ce que la mémoire a vraiment gardé
  const r2 = await creerBrouillons('j', lot(3), { deja: memo, f: o.f, maintenant: T0 + 15 * 60e3, noter: async () => {} });
  assert.deepEqual(r2.retrouves, ['k2'], 'k2 retrouvé dans Outlook par son objet');
  assert.deepEqual(r2.crees.map((c) => c.cle), ['k3']);
  assert.deepEqual(o.posts, ['Objet 1', 'Objet 2', 'Objet 3'], 'chaque brouillon créé une seule fois');
  // « en cours » récent (passage peut-être encore en cours) : on n'y touche pas
  const r3 = await creerBrouillons('j', [{ cle: 'kx', a: '', objet: 'X', corps: '' }], { deja: { kx: { etat: 'en_cours', depuis: new Date(T0).toISOString() } }, f: o.f, maintenant: T0 + 60e3 });
  assert.equal(r3.crees.length + o.posts.filter((x) => x === 'X').length, 0);
  // coupé AVANT le brouillon (« en cours » écrit, rien dans Outlook) : refait une fois
  const r4 = await creerBrouillons('j', [{ cle: 'ky', a: '', objet: 'Y', corps: '' }], { deja: { ky: { etat: 'en_cours', depuis: new Date(T0).toISOString() } }, f: o.f, maintenant: T0 + 15 * 60e3 });
  assert.deepEqual(r4.crees.map((c) => c.cle), ['ky']);
  // mémoire (Supabase) en panne : aucun brouillon sans trace
  const o2 = fauxOutlook();
  const r5 = await creerBrouillons('j', lot(3), { f: o2.f, noter: async () => { throw new Error('Supabase 503'); } });
  assert.deepEqual(o2.posts, []);
  assert.match(r5.erreurs[0], /mémoire des brouillons : Supabase 503/);
  // plafond
  const o3 = fauxOutlook();
  const r6 = await creerBrouillons('j', lot(7), { f: o3.f, noter: async () => {} });
  assert.equal(o3.posts.length, 5);
  assert.equal(r6.reste, 2);
});

// Mémoire qg_etat en faux (Map), comme etatLire / etatEcrire de api/_souvenirs.js
const fauxEtat = (panneApres = Infinity) => {
  const kv = new Map(); let n = 0;
  return {
    kv,
    etatLire: async (k) => (kv.has(k) ? JSON.parse(JSON.stringify(kv.get(k))) : {}),
    etatEcrire: async (k, v) => { if (++n > panneApres) throw new Error('Supabase 503'); kv.set(k, JSON.parse(JSON.stringify(v))); }
  };
};

test('relecture 8 : demandesSeules : mémoire des clés (2e passage = 0 brouillon), coupure Supabase sans doublon, alerte vraie', async () => {
  const etats = etatsVrais('2025', '2026-03-31');
  const o = fauxOutlook();
  const st = fauxEtat();
  const poses = [];
  const deps = { ...st, jeton: async () => 'jeton', f: o.f, poser: async (q) => { poses.push(q.cle); }, tache: async () => {} };
  const r1 = await demandesSeules(etats, '2026-12-06', true, deps);
  assert.equal(r1.brouillons, 5, 'plafond de 5 brouillons par passage');
  assert.ok(r1.reste > 0);
  assert.ok(!poses.some((k) => /boostinvest/.test(k)), 'Boost Invest plus suivie : aucune question');
  const faits = Object.keys(st.kv.get('brouillons-papiers'));
  assert.equal(faits.length, 5);
  // passages suivants : les 5 déjà faits ne sont jamais refaits, les autres viennent 5 par 5
  let tours = 0;
  while ((await demandesSeules(etats, '2026-12-06', true, deps)).brouillons && tours < 20) tours++;
  assert.equal(new Set(o.posts).size, o.posts.length, 'aucun objet créé deux fois');
  assert.equal((await demandesSeules(etats, '2026-12-07', true, deps)).brouillons, 0, 'tout est fait : plus rien');
  // coupure : Supabase tombe au milieu du passage, puis revient
  const o2 = fauxOutlook(), st2 = fauxEtat(3);
  const deps2 = { ...st2, jeton: async () => 'jeton', f: o2.f, tache: async () => {} };
  const ra = await demandesSeules(etats, '2026-12-06', true, deps2);
  assert.ok(ra.erreurs.some((e) => /Supabase 503/.test(e)));
  const rb = await demandesSeules(etats, '2026-12-06', true, { ...deps2, etatEcrire: async (k, v) => { st2.kv.set(k, JSON.parse(JSON.stringify(v))); } });
  assert.ok(rb.brouillons >= 0);
  assert.equal(new Set(o2.posts).size, o2.posts.length, 'pas de doublon après la coupure');
  // alerte du 30 avril : « prêts dans Outlook » seulement si créés ; sans connexion Outlook → « à préparer »
  const part = [etat([{ id: 'letrident', nom: 'Le Trident (SCI)', docs: [{ id: 'bilan', nom: 'Bilan et liasse', collecte: 'toi', cases: [{ periode: '2026', etat: 'manque' }] }] }], 'participations', 'Sociétés (contrôle)')];
  const taches = [];
  await demandesSeules(part, '2027-05-02', true, { ...fauxEtat(), jeton: async () => null, tache: async (t) => { taches.push(t); } });
  assert.match(taches[0].detail, /brouillon à préparer pour Le Trident/);
  const o3 = fauxOutlook();
  await demandesSeules(part, '2027-05-02', true, { ...fauxEtat(), jeton: async () => 'j', f: o3.f, tache: async (t) => { taches.push(t); } });
  assert.deepEqual(o3.posts, ['Déclaration 2072 2026 – Le Trident']);
  assert.match(taches[1].detail, /brouillon prêt dans Outlook pour Le Trident/);
});

test('relecture 4 : noms de fournisseur banque normalisés (cb, carte, paiement, par, villes, dates)', () => {
  assert.equal(fournisseurDuLibelle('CB SNCF CONNECT 06/11 PARIS'), 'sncf connect');
  assert.equal(fournisseurDuLibelle('CARTE X1234 SNCF CONNECT'), 'sncf connect');
  assert.equal(fournisseurDuLibelle('PAIEMENT PAR CARTE SNCF CONNECT PARIS'), 'sncf connect');
  assert.equal(fournisseurDuLibelle('CARTE X1234 12/03 ZORGLUB SARL'), 'zorglub');
  assert.equal(fournisseurDuLibelle('PRLV SEPA OHM ENERGIE REF 12345'), 'ohm energie');
});

test('relecture 4 : veille banque une fois par nuit, déjà demandés retirés avant le plafond, plafond 3 par jour', async () => {
  const st = fauxEtat(), poses = [];
  const deps = { ...st, poser: async (q) => { poses.push(q.cle); } };
  const op = (l) => ({ date: '2026-12-01', libelle: l, montant: 10 });
  const etats = (ops) => [{ societe: 'fci', banque: { aJustifier: ops } }];
  const v0 = await veilleBanque(etats([op('PRLV SEPA ANCIEN UN'), op('PRLV SEPA ANCIEN DEUX')]), '2026-12-05', deps);
  assert.deepEqual(v0, { premier: true, questions: 0 }, '1er passage : mémoire remplie, aucune question');
  const ops = etats([op('PRLV SEPA ANCIEN UN'), op('PRLV SEPA ANCIEN DEUX'), op('CB SNCF CONNECT 06/11 PARIS'), op('CARTE X1 SNCF CONNECT'), op('PRLV ZORGLUB'), op('PRLV GLOUBI'), op('PRLV BOULGA')]);
  const v1 = await veilleBanque(ops, '2026-12-06', deps);
  assert.equal(v1.questions, 3);
  assert.deepEqual(poses, ['veille:banque:sncf connect', 'veille:banque:zorglub', 'veille:banque:gloubi'], 'les anciens ne prennent pas la place des nouveaux ; SNCF une seule fois');
  assert.deepEqual(await veilleBanque(ops, '2026-12-06', deps), { deja: true, questions: 0 }, 'une seule fois par nuit');
  // le lendemain : le reste (boulga) ; le plafond du jour est partagé avec les mails
  const v2 = await veilleBanque(ops, '2026-12-07', deps);
  assert.equal(v2.questions, 1);
  assert.equal(poses.at(-1), 'veille:banque:boulga');
  assert.deepEqual(st.kv.get('veille-quota'), { jour: '2026-12-07', n: 1 });
});

test('relecture 4 et 8 : étape veille du tri : 1er passage, pubs ignorées, config et historique connus, 3 questions par jour', async () => {
  const { ignorerVeille } = await import('../api/_tri.js');
  const mail = (address, o = {}) => ({ id: address, from: { emailAddress: { name: 'X', address } }, hasAttachments: true, subject: 'Facture', ...o });
  const st = fauxEtat(), poses = [];
  const deps = (auj) => ({ ...st, auj, poser: async (q) => { poses.push(q.cle); }, ignorer: (m) => ignorerVeille(m, { newsletters: new Set(['lettre@info.fr']) }),
    historique: async () => ['ancien@client.fr'], config: { contacts: { gerant: { mail: 'Gerant@SCI.fr' } } } });
  const r0 = await veilleMails([mail('deja@boite.fr')], deps('2026-12-06'));
  assert.deepEqual(r0, { premier: true, questions: 0, enAttente: 0 });
  assert.ok(st.kv.get('veille-expediteurs').adresses.includes('ancien@client.fr'), 'historique gardé en mémoire');
  const inbox = [mail('deja@boite.fr'), mail('ancien@client.fr'), mail('gerant@sci.fr'), mail('promo@temu.com'), mail('lettre@info.fr'),
    mail('n1@a.fr'), mail('n2@a.fr'), mail('n3@a.fr'), mail('n4@a.fr'), mail('n5@a.fr')];
  const r1 = await veilleMails(inbox, deps('2026-12-06'));
  assert.equal(r1.questions, 3);
  assert.deepEqual(poses, ['veille:mail:n1@a.fr', 'veille:mail:n2@a.fr', 'veille:mail:n3@a.fr'], 'pub (temu), newsletter, config et historique : jamais demandés');
  assert.equal((await veilleMails(inbox, deps('2026-12-06'))).questions, 0, 'plafond de 3 PAR JOUR, pas par passage');
  const r3 = await veilleMails(inbox, deps('2026-12-07'));
  assert.equal(r3.questions, 2);
  assert.deepEqual(poses.slice(3), ['veille:mail:n4@a.fr', 'veille:mail:n5@a.fr']);
  assert.ok(ignorerVeille(mail('promo@temu.com')), 'pub connue (estPub)');
  assert.ok(!ignorerVeille(mail('factures@nouveau.fr')));
});

test('veille : historique = expéditeurs reçus + destinataires des envois', async () => {
  const lire = async (ch) => (/sentitems/.test(ch) ? { value: [{ toRecipients: [{ emailAddress: { address: 'Notaire@Etude.fr' } }], ccRecipients: [{ emailAddress: { address: 'x' } }] }] }
    : { value: [{ from: { emailAddress: { address: 'ancien@client.fr' } } }, { from: {} }] });
  assert.deepEqual(await historiqueAdresses(lire), ['ancien@client.fr', 'notaire@etude.fr']);
});

// ---------- 06/12 : 2e relecture (points mineurs) ----------

test('2e relecture 1 : création qui plante (réseau, délai, 5xx) → clé gardée « en cours » ; refus clair (4xx) → clé rendue', async () => {
  const T0 = Date.parse('2026-12-06T02:00:00Z');
  const essai = async (rep) => {
    const deja = {};
    const r = await creerBrouillons('j', [{ cle: 'k', a: '', objet: 'O', corps: '' }], { deja, maintenant: T0, noter: async () => {}, f: /** @type {any} */ (async () => rep()) });
    return { deja, r };
  };
  const reseau = await essai(() => { throw new Error('fetch failed'); });
  assert.equal(reseau.deja.k.etat, 'en_cours', 'erreur réseau : le brouillon a peut-être été créé');
  assert.equal((await essai(() => { throw new Error('The operation was aborted due to timeout'); })).deja.k.etat, 'en_cours', 'délai dépassé');
  assert.equal((await essai(() => ({ ok: false, status: 503 }))).deja.k.etat, 'en_cours', '5xx');
  const refus = await essai(() => ({ ok: false, status: 400 }));
  assert.equal(refus.deja.k, undefined, '4xx : rien créé, la clé est rendue');
  assert.deepEqual(refus.r.erreurs, ['O : Outlook 400']);
  // passage suivant : la recherche par objet tranche (créé malgré l'erreur → retrouvé ; pas créé → refait une fois)
  const o = fauxOutlook([{ id: 'X1', subject: 'O' }]);
  const r1 = await creerBrouillons('j', [{ cle: 'k', a: '', objet: 'O', corps: '' }], { deja: reseau.deja, f: o.f, maintenant: T0 + 11 * 60e3 });
  assert.deepEqual(r1.retrouves, ['k']);
  assert.deepEqual(o.posts, []);
  assert.equal(reseau.deja.k.id, 'X1');
});

test('2e relecture 7 : coupure Supabase, clé « en cours » de plus de 10 min → recherche par objet, jamais de doublon ; écriture par fusion', async () => {
  const part = [etat([{ id: 'letrident', nom: 'Le Trident (SCI)', docs: [{ id: 'bilan', nom: 'Bilan et liasse', collecte: 'toi', cases: [{ periode: '2026', etat: 'manque' }] }] }], 'participations', 'Sociétés (contrôle)')];
  const st = fauxEtat();
  // passage coupé : « en cours » écrit, brouillon créé dans Outlook, puis Supabase en panne avant l'id
  st.kv.set('brouillons-papiers', { '2072:letrident:2026': { etat: 'en_cours', depuis: new Date(Date.now() - 11 * 60e3).toISOString() }, 'papier:autre|x|2025|demande': { le: '2027-04-01', id: 'Z' } });
  const o = fauxOutlook([{ id: 'B-avant', subject: 'Déclaration 2072 2026 – Le Trident' }]);
  const taches = [];
  const r = await demandesSeules(part, '2027-05-02', true, { ...st, jeton: async () => 'j', f: o.f, tache: async (t) => { taches.push(t); } });
  assert.deepEqual(o.posts, [], 'brouillon retrouvé par son objet : pas refait');
  assert.equal(r.brouillons, 0);
  const m = st.kv.get('brouillons-papiers');
  assert.equal(m['2072:letrident:2026'].id, 'B-avant');
  assert.equal(m['papier:autre|x|2025|demande'].id, 'Z', 'les autres clés sont gardées (fusion)');
  assert.match(taches[0].detail, /brouillon prêt dans Outlook pour Le Trident/);
  // une clé écrite par un autre passage pendant celui-ci n'est pas effacée
  const st2 = fauxEtat(), o2 = fauxOutlook();
  const ecrire = st2.etatEcrire;
  let une = true;
  st2.etatEcrire = async (k, v) => { await ecrire(k, v); if (une && k === 'brouillons-papiers') { une = false; st2.kv.set(k, { ...st2.kv.get(k), 'autre:passage': { le: 'x', id: 'Y' } }); } }; // un autre passage écrit entre nos deux écritures
  await demandesSeules(part, '2027-05-02', true, { ...st2, etatEcrire: st2.etatEcrire, jeton: async () => 'j', f: o2.f });
  assert.equal(st2.kv.get('brouillons-papiers')['autre:passage'].id, 'Y');
  assert.equal(st2.kv.get('brouillons-papiers')['2072:letrident:2026'].id, 'B0');
});

test('2e relecture 2 : la sauvegarde (qui demande les papiers) ne tourne jamais deux fois en même temps', async () => {
  const fs = await import('node:fs');
  // 07/12 : la demande des papiers est dans les contrôles de nuit (sortis de la sauvegarde) : jamais deux passages à la fois
  const y = fs.readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8');
  assert.match(y, /\nconcurrency:\n {2}group: controles-nuit\n {2}cancel-in-progress: false\n/);
  assert.doesNotMatch(y, /quoi=papiers/); // 18/12 : étape coupée (plan de reconstruction, étape 0)
  assert.match(fs.readFileSync(new URL('../.github/workflows/sauvegarde.yml', import.meta.url), 'utf8'), /\nconcurrency:\n {2}group: sauvegarde\n {2}cancel-in-progress: false\n/);
});

test('2e relecture 6 : 2072 déjà demandée en avril → pas remise dans le brouillon du bilan', () => {
  const etats = etatsVrais('2025', '2026-07-31');
  const avant = brouillonsDuPassage(etats, '2026-08-15', true).brouillons.find((b) => /Bilan.*Les 3M/.test(b.objet));
  assert.match(avant.corps, /2072/);
  const { brouillons } = brouillonsDuPassage(etats, '2026-08-15', true, DEMANDES, {}, { '2072:les3m:2025': { le: '2026-04-01', id: 'A' } });
  const apres = brouillons.find((b) => /Bilan.*Les 3M/.test(b.objet));
  assert.doesNotMatch(apres.corps, /2072/, 'la 2072 a déjà son brouillon d’avril');
});

test('2e relecture 6 : IR / IS : seule une réponse explicite est gardée ; réponse illisible → question reposée', async () => {
  const { coeur } = await import('../api/_coeur/index.js');
  const { baseMemoire } = await import('../api/_coeur/base.js');
  const c = coeur({ base: baseMemoire() });
  const r = await c.poserQuestion(questionRegime({ groupe: 'inconnue', nom: 'SCI Inconnue' }));
  await assert.rejects(c.repondre(r.question.id, 'Traité'));
  assert.equal((await c.base.etats('regime-sci:inconnue'))[''], undefined, 'rien enregistré');
  assert.equal(c.base.tables.qg_questions[0].statut, 'ouverte', 'question rendue : Franck répond à nouveau');
  await c.repondre(r.question.id, 'Oui');
  assert.equal((await c.base.etats('regime-sci:inconnue'))[''].regime, 'IR');
  // valeur illisible déjà en mémoire : nouvelle clé, la question revient
  const cfg = { ...DEMANDES, sci2072: [{ groupe: 'inconnue', nom: 'SCI Inconnue', regime: null }] };
  const st = fauxEtat(); st.kv.set('regime-sci:inconnue', { regime: 'peut-être', le: '2026-12-01' });
  const poses = [];
  await demandesSeules([], '2026-12-06', true, { ...st, cfg, jeton: async () => null, poser: async (q) => { poses.push(q.cle); } });
  assert.ok(poses.includes('regime-sci:inconnue:2026-12-01'));
  st.kv.set('regime-sci:inconnue', { regime: 'IS', le: '2026-12-07' });
  const poses2 = [];
  await demandesSeules([], '2026-12-08', true, { ...st, cfg, jeton: async () => null, poser: async (q) => { poses2.push(q.cle); } });
  assert.ok(!poses2.some((k) => /regime-sci/.test(k)), 'réponse IS lue : plus de question');
});

test('2e relecture 4 et 5 : pub jamais « connue », en-têtes lus pour un mail frais, étape sautée reprise, historique raté réessayé', async () => {
  const { ignorerVeille } = await import('../api/_tri.js');
  const mail = (address, o = {}) => ({ id: 'id-' + address, from: { emailAddress: { name: 'X', address } }, hasAttachments: true, subject: 'Facture', receivedDateTime: '2026-12-06T08:00:00Z', ...o });
  const st = fauxEtat(), poses = [];
  let histOk = false, entetesLus = 0;
  const deps = (auj) => ({ ...st, auj, poser: async (q) => { poses.push(q.cle); }, ignorer: (m) => ignorerVeille(m),
    historique: async () => { if (!histOk) throw new Error('Graph 503'); return ['ancien@client.fr']; },
    entetes: async (m) => { entetesLus++; return /masse/.test(m.from.emailAddress.address) ? [{ name: 'List-Unsubscribe', value: '<mailto:x>' }] : []; } });
  await veilleMails([mail('deja@boite.fr'), mail('promo@temu.com')], deps('2026-12-06'));
  let memo = st.kv.get('veille-expediteurs');
  assert.equal(memo.historiqueLu, false, 'historique raté : pas « lu »');
  assert.ok(!memo.adresses.includes('promo@temu.com'), 'pub (estPub) : jamais ajoutée aux connus');
  histOk = true;
  await veilleMails([mail('ancien@client.fr'), mail('masse@lettre.fr'), mail('vrai@fournisseur.fr')], deps('2026-12-06'));
  memo = st.kv.get('veille-expediteurs');
  assert.equal(memo.historiqueLu, true, 'réessayé et lu');
  assert.deepEqual(poses, ['veille:mail:vrai@fournisseur.fr'], 'historique connu ; envoi en masse (en-têtes lus) ignoré');
  assert.equal(entetesLus, 2);
  assert.ok(!memo.adresses.includes('masse@lettre.fr'), 'envoi en masse : jamais ajouté aux connus');
  // étape sautée faute de temps : le mail est gardé, demandé au passage suivant (même s'il n'est plus dans les 100 derniers)
  assert.equal(await memoriserVeille([mail('tard@nouveau.fr'), mail('sanspj@x.fr', { hasAttachments: false })], st), 1);
  await veilleMails([], deps('2026-12-06'));
  assert.equal(poses.at(-1), 'veille:mail:tard@nouveau.fr');
  assert.deepEqual(st.kv.get('veille-expediteurs').attente, [], 'mis de côté : repris une fois');
});

test('3e relecture du 07/12 : brouillons lents commencés avant la marge : rien écrit après l’heure de fin de papiers()', async () => {
  const { avantEcriture, MARGE_ECRITURE_MS } = await import('../api/_garde.js');
  const etats = etatsVrais('2025', '2026-03-31');
  const o = fauxOutlook(), st = fauxEtat(), ecritures = [], poses = [];
  const finA = Date.now() + MARGE_ECRITURE_MS + 60;
  // chaque appel Outlook prend 40 ms : le 1er brouillon démarre avant la marge, les suivants arriveraient trop tard
  const f = /** @type {any} */ (async (url, x = {}) => { await new Promise((ok) => setTimeout(ok, 40)); const r = await o.f(url, x); if (x.method === 'POST') ecritures.push(Date.now()); return r; });
  const etatEcrire = async (k, v) => { ecritures.push(Date.now()); return st.etatEcrire(k, v); };
  const r = await demandesSeules(etats, '2026-12-06', true, { ...st, etatEcrire, jeton: async () => 'jeton', f, poser: async (q) => { poses.push(Date.now()); return q; }, tache: async () => { ecritures.push(Date.now()); }, avant: avantEcriture(finA) }).catch((e) => ({ erreurs: [e.message] })); // arrêt levé = { erreur } dans papiers()
  assert.ok(o.posts.length >= 1 && o.posts.length < 5, `brouillons commencés avant la marge seulement (${o.posts.length})`);
  assert.ok([...ecritures, ...poses].every((t) => t < finA), 'aucune écriture après l’heure de fin');
  assert.ok(r.erreurs.some((e) => /temps dépassé avant « (brouillon de demande|tâche des papiers|question des papiers) »/.test(e)), 'arrêt dit (robot rouge)');
  // les clés « en cours » des brouillons créés sont bien finies (aucun brouillon créé sans sa clé)
  assert.ok(Object.values(st.kv.get('brouillons-papiers')).every((v) => v.id), 'clé finie pour chaque brouillon créé');
});

test('4e relecture du 07/12 : veille banque : avant() juste avant chaque écriture, « temps dépassé » remonte (jamais avalé)', async () => {
  const op = (l) => ({ date: '2026-12-01', libelle: l, montant: 10 });
  const etats = (ops) => [{ societe: 'fci', banque: { aJustifier: ops } }];
  const trop = (e) => { throw new Error(`temps dépassé avant « ${e} » : arrêté, rien écrit de plus`); };
  // 1er passage : l'heure est passée → rien écrit, erreur levée
  const st0 = fauxEtat();
  await assert.rejects(veilleBanque(etats([op('PRLV ZORGLUB')]), '2026-12-05', { ...st0, poser: async () => {}, avant: trop }), /temps dépassé avant « veille de la banque »/);
  assert.equal(st0.kv.get('veille-banque'), undefined, 'rien écrit');
  // passage normal : la question lève « temps dépassé » (poser gardé) → remonte, mémoire et quota non écrits
  const st = fauxEtat(); st.kv.set('veille-banque', { le: '2026-12-05', fournisseurs: [] });
  const ecrits = [];
  const deps = { ...st, etatEcrire: async (k, v) => { ecrits.push(k); return st.etatEcrire(k, v); }, poser: async () => trop('question des papiers') };
  await assert.rejects(veilleBanque(etats([op('PRLV ZORGLUB'), op('PRLV GLOUBI')]), '2026-12-06', deps), /temps dépassé/);
  assert.deepEqual(ecrits, [], 'aucune écriture après l’heure');
  // avant() refuse juste avant l'écriture de fin (questions posées à temps) : pas d'écriture, erreur levée
  let n = 0;
  await assert.rejects(veilleBanque(etats([op('PRLV ZORGLUB')]), '2026-12-06', { ...deps, poser: async () => {}, avant: (e) => { if (++n >= 1) trop(e); } }), /veille de la banque/);
  assert.deepEqual(ecrits, []);
  // dans demandesSeules : l'erreur va dans bilan.erreurs (robot rouge), pas dans un simple avertissement
  const r = await demandesSeules([], '2026-12-06', false, { ...st, jeton: async () => null, poser: async () => ({}), avant: (e) => { if (e === 'veille de la banque') trop(e); } });
  assert.ok(r.erreurs.some((e) => /^veille banque : temps dépassé avant « veille de la banque »/.test(e)), JSON.stringify(r.erreurs));
});

test('4e relecture du 07/12 : tâche 2072 ratée = dite dans bilan.erreurs ; « temps dépassé » remonte', async () => {
  const part = [etat([{ id: 'letrident', nom: 'Le Trident (SCI)', docs: [{ id: 'bilan', nom: 'Bilan et liasse', collecte: 'toi', cases: [{ periode: '2026', etat: 'manque' }] }] }], 'participations', 'Sociétés (contrôle)')];
  const r = await demandesSeules(part, '2027-05-02', true, { ...fauxEtat(), jeton: async () => null, tache: async () => { throw new Error('cœur de Mon QG éteint : tâche « 2072 » non créée'); } });
  assert.ok(r.erreurs.some((e) => /^tâche 2072 : cœur de Mon QG éteint/.test(e)), JSON.stringify(r.erreurs));
  await assert.rejects(demandesSeules(part, '2027-05-02', true, { ...fauxEtat(), jeton: async () => null, tache: async () => {}, avant: (e) => { if (e === 'tâche des papiers') throw new Error(`temps dépassé avant « ${e} »`); } }), /temps dépassé avant « tâche des papiers »/);
});
