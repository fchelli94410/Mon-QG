// 08/12/2026 (go de Franck) : partir de chaque paiement « à justifier » pour chercher SA facture dans Outlook (api/_compta_cibler.js),
// et un mail ne compte comme pièce que s'il porte vendeur, date, montant et numéro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parContrat, totalDe, centimesDans, numeroDans, dateDans, mentionsPiece, motDeRecherche, cibles, bienDuCompte, dossierPour, nomPiece, ciblerNuit, ESSAIS_MAX, totauxDans, datesDans, dateDeLaPiece, nomPasse } from '../api/_compta_cibler.js';
import { lireNomRange } from '../api/_nom_range.js';

test('montants lus au centime, jamais une date', () => {
  assert.deepEqual([...centimesDans('Total TTC 1 234,56 € (soit 1.234,56) et 12.99 USD')].sort(), [123456, 1299].sort());
  assert.equal(centimesDans('le 03.12.2026 à 10.30').has(312), false);
  assert.equal(centimesDans('rien ici').size, 0);
});

test('numéro, date et mentions d’une vraie pièce', () => {
  assert.equal(numeroDans('Facture n° HST-2026-1234'), 'HST-2026-1234');
  assert.equal(numeroDans('Order #112-3456789-1234567'), '112-3456789-1234567');
  assert.equal(numeroDans('Votre facture est disponible'), null);
  assert.equal(numeroDans('Paiement reçu 03/12/2026'), null); // relecture : jamais une date
  assert.equal(numeroDans('Merci pour votre commande 2026'), null); // ni une année
  assert.ok(dateDans('le 3 décembre 2026') && dateDans('Dec 3, 2026') && dateDans('03/12/2026') && dateDans('2026-12-03'));
  assert.equal(dateDans('sans date'), false);
  const notif = mentionsPiece('Votre facture Hostinger est disponible. Connectez-vous à votre espace.', { vendeur: 'Hostinger' });
  assert.equal(notif.ok, false);
  assert.deepEqual(notif.manque, ['date', 'montant', 'numéro']);
  assert.equal(mentionsPiece('Reçu n° 2026-0042 du 03/12/2026, total 12,99 €', { vendeur: 'Navigo' }).ok, true);
  // vendeur : nom connu ou n° d'identification écrit, sinon pas une pièce
  assert.deepEqual(mentionsPiece('Reçu n° 2026-0042 du 03/12/2026, total 12,99 €').manque, ['vendeur']);
  assert.equal(mentionsPiece('SIRET 123 456 789 00012 Facture F-2026-7 du 03/12/2026 total 12,99 €').ok, true);
});

test('mot cherché : le mot utile le plus long du marchand', () => {
  assert.equal(motDeRecherche('amazon payments europe'), 'amazon');
  assert.equal(motDeRecherche('Leroy Merlin France'), 'leroy');
  assert.equal(motDeRecherche('sas'), null);
  assert.equal(motDeRecherche('amzn mktp'), 'amazon'); // abrégé bancaire (config/pointage.json › rechercheMails)
});

test('total : seulement le montant écrit après un libellé de total (jamais HT, TVA, taux, ligne)', () => {
  const t = 'Article 2 x 50,00 €\nTotal HT 100,00 €\nTVA 20,00 % 20,00 €\nTotal TTC 120,00 €';
  assert.deepEqual([...totauxDans(t)], [12000]);
  assert.deepEqual([...totauxDans('Montant payé : 45,00 €')], [4500]);
  assert.deepEqual([...totauxDans('Amount paid €12.99')], [1299]);
  assert.equal(totauxDans('Prix 45,00 €').size, 0);
  // 2e relecture : avoir, remboursement, en-tête de colonne, sous-total, HT, TVA entre parenthèses
  assert.equal(totalDe('AVOIR n° A123 Total TTC -50,00 €'), null);
  assert.equal(totalDe('Total du remboursement : 50,00 €'), null);
  assert.equal(totalDe('Désignation Qté P.U. TTC Total\nVis 1 12,00 12,00\nTotal TTC 100,00'), 10000);
  assert.equal(totauxDans('Sous-total 100,00').size, 0);
  assert.equal(totauxDans('Total excl. VAT 100,00').size, 0);
  assert.equal(totauxDans('Total 100,00 € HT').size, 0);
  assert.deepEqual([...totauxDans('Total (TVA 20 %) 120,00')], [12000]);
  assert.deepEqual([...totauxDans('Total TTC (dont TVA 20,00) 120,00')], [12000]);
  assert.equal(totalDe('Montant total : 45,00 EUR'), 4500);
  assert.equal(totalDe('Total à payer 1 234,56 €'), 123456);
});

test('date de la pièce : lue, étiquetée d’abord, et seulement si le pointage l’accepte', () => {
  assert.deepEqual(datesDans('Facture du 12/03/2026, échéance 2026-04-11, 3 mars 2026').map((d) => d.date), ['2026-03-12', '2026-04-11', '2026-03-03']);
  const c = { marchand: 'boulanger', montant: 45, entite: 'LMNP', libelle: 'CB BOULANGER 10/03', date: '2026-03-10' };
  const passe = (d) => nomPasse(c, nomPiece(c, d, { entite: 'Saint-Maurice' }));
  assert.equal(passe('2026-03-05'), true);
  assert.equal(passe('2026-03-25'), false); // pièce datée après le débit au-delà de la fenêtre facture
  assert.equal(dateDeLaPiece('Date de facture : 05/03/2026. Période du 01/02/2026 au 28/02/2026', passe), '2026-03-05');
  assert.equal(dateDeLaPiece('Émise le 05/03/2026 ; facture du 06/03/2026', passe), null); // deux dates étiquetées : à vérifier
  assert.equal(dateDeLaPiece('Rien de daté', passe), null);
  assert.equal(dateDeLaPiece('Invoice date: 03/05/2026', passe), null); // 3 mai ou 5 mars : à vérifier
  assert.equal(dateDeLaPiece('Due date: 06/03/2026 Facture du 05/03/2026', passe), '2026-03-05'); // jamais l'échéance
});

const L = (o) => ({ compte: 'BRED', date: '2026-03-10', montant: 45, libelle: 'CB BOULANGER 10/03', statut: 'à justifier', ...o });
test('débits cherchés : seulement « à justifier », jamais perso par défaut ni décidé, réessai espacé et borné', () => {
  const pointage = {
    lignes: [L({ cle: 'a' }), L({ cle: 'b', statut: 'sans facture', parDefautMixte: true }), L({ cle: 'c', statut: 'décidé' }), L({ cle: 'd', libelle: '' }), L({ cle: 'e', date: '2026-04-01' })],
    depenses: { lignes: [{ cle: 'f', compte: 'FCI', date: '2026-05-02', montant: 12.99, libelle: 'PRLV HOSTINGER', statut: 'à justifier', paye: 'société', societe: 'FCI' },
      { cle: 'g', compte: 'N26', date: '2026-05-02', montant: 9, libelle: 'CB OVH', statut: 'à justifier', paye: 'perso', societe: 'FCI ?' }] }
  };
  const c = cibles(pointage, { 'e|CB BOULANGER 10/03': { n: 1, le: '2026-12-05' } }, { auj: '2026-12-08' });
  assert.deepEqual(c.map((x) => x.cle.split('|')[0]), ['f', 'a']); // e : essayé il y a 3 jours ; b, c, d, g : jamais
  assert.equal(c.find((x) => x.cle.startsWith('f|')).entite, 'FCI');
  const k = (x) => c.find((y) => y.cle.startsWith(x + '|')).cle;
  assert.equal(cibles(pointage, { [k('a')]: { n: ESSAIS_MAX, le: '2026-01-01' }, 'e|CB BOULANGER 10/03': { range: 'x' }, [k('f')]: { n: 1, le: '2026-11-01' } }, { auj: '2026-12-08' }).map((x) => x.cle.split('|')[0]).join(), 'f');
  // 2e relecture : même compte, jour et montant (clé du pointage identique), deux marchands : deux suivis distincts
  const deux = cibles({ lignes: [L({ cle: 'BRED|2026-03-10|9.99', libelle: 'CB NETFLIX' }), L({ cle: 'BRED|2026-03-10|9.99', libelle: 'CB SPOTIFY' })] }, {}, { auj: '2026-12-08' });
  assert.equal(new Set(deux.map((x) => x.cle)).size, 2);
});

test('dossier : le bien seulement si le compte n’en paie qu’un (réglage lu), sinon à classer ; sociétés : frais du mois', () => {
  assert.equal(bienDuCompte('BRED'), 'Saint-Maurice');
  assert.equal(bienDuCompte('Crédit Agricole'), null); // 3 biens
  assert.equal(bienDuCompte('N26'), null); // compte mixte
  const fraisDu = (soc, j) => `FRAIS/${soc}/${j.slice(0, 7)}`;
  assert.deepEqual(dossierPour({ entite: 'LMNP', compte: 'BRED', date: '2026-03-10', libelle: 'CB BOULANGER' }, fraisDu).entite, 'Saint-Maurice');
  assert.equal(dossierPour({ entite: 'LMNP', compte: 'BRED', date: '2026-03-10', libelle: 'CB CARREFOUR ARLES' }, fraisDu).sur, false); // règle des villes
  const ca = dossierPour({ entite: 'LMNP', compte: 'Crédit Agricole', date: '2026-03-10', libelle: 'CB BOULANGER' }, fraisDu);
  assert.ok(ca.dossier.endsWith('LMNP26/Justificatifs à classer') && ca.sur === false);
  assert.deepEqual(dossierPour({ entite: 'FCI', compte: 'FCI', date: '2026-05-02' }, fraisDu), { dossier: 'FRAIS/FCI/2026-05', entite: 'FCI', sur: true });
  assert.equal(dossierPour({ entite: 'Chelsy', compte: 'Chelsy', date: '2026-05-02' }, fraisDu).entite, 'Chelsy Invest'); // relecture : nom court du pointage
  const nom = nomPiece({ marchand: 'boulanger', montant: 45, entite: 'LMNP' }, '2026-03-12', { entite: 'Saint-Maurice' });
  const lu = lireNomRange(nom, ['Saint-Maurice']);
  assert.equal(lu.centimes, 4500);
  assert.match(nom, /^2026-03-12 - Boulanger - Facture - 45,00 EUR - Saint-Maurice\.pdf$/);
});

// Faux Outlook : messages, pièces jointes, corps ; OneDrive : envoyerOneDrive simulé
function faux({ messages, pieces = {}, corps = {}, drive = [] }) {
  const appels = [];
  globalThis.fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url)); appels.push(u);
    const json = (v, status = 200) => ({ ok: status < 400, status, json: async () => v, arrayBuffer: async () => new ArrayBuffer(8) });
    if (u.includes('/me/mailFolders/')) return json({ id: 'dossier-' + u.split('/me/mailFolders/')[1].split('?')[0] });
    if (u.includes('/me/drive/root:')) return json({ value: drive });
    if (u.includes('/me/messages?$search=')) return json({ value: messages });
    const m = /\/me\/messages\/([^/?]+)\/attachments\/([^/]+)\/\$value/.exec(u);
    if (m) return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(pieces[m[1]] || '') };
    const b = /\/me\/messages\/([^/?]+)\?\$select=body/.exec(u);
    if (b) { assert.match(String((o.headers || {}).Prefer), /text/); return json({ body: { content: corps[b[1]] || '' } }); }
    if (/\/me\/messages\/[^/?]+\/\$value/.test(u)) return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(20) };
    return json({}, 404);
  };
  return appels;
}
const deps = (pointage, etat = {}) => {
  const ecrit = {}, deposes = [];
  return {
    ecrit, deposes,
    o: {
      an: 2026, jeton: async () => 'jeton', fraisDu: (soc, j) => `FRAIS/${soc}/${j.slice(0, 7)}`,
      souvenirs: { etatLire: async () => ({ ...etat }), etatEcrire: async (k, v) => { ecrit[k] = v; } },
      lmnp: { pointageChemin: () => 'p.json', contenuJson: async () => pointage },
      pj: {
        textePDF: async (buf) => [buf.toString()],
        listerPJ: async (at, id) => (id.startsWith('pdf') ? [{ id: 'p1', nom: 'facture.pdf', taille_ko: 40, inline: false }] : []),
        envoyerOneDrive: async (at, dossier, nom, buf) => { deposes.push({ dossier, nom, taille: buf.length }); return { nom, webUrl: 'https://x/' + nom }; }
      }
    }
  };
};
const mail = (id, recu, sujet = 'Votre facture Boulanger', dossier = 'inbox') => ({ id, parentFolderId: dossier, internetMessageId: '<' + id + '>', subject: sujet, receivedDateTime: recu, hasAttachments: id.startsWith('pdf'), from: { emailAddress: { name: 'Boulanger', address: 'factures@boulanger.com' } }, webLink: 'https://outlook/' + id });

test('une seule facture au montant exact : rangée dans le dossier du bien, nom relié par le pointage', async () => {
  const pointage = { lignes: [L({ cle: 'a' })] };
  faux({ messages: [mail('pdf1', '2026-03-12T08:00:00Z'), mail('pdf2', '2026-03-13T08:00:00Z'), mail('pdf3', '2026-06-30T08:00:00Z')],
    pieces: { pdf1: 'BOULANGER Facture n° 1234 du 08/03/2026 Total TTC 45,00 €', pdf2: 'BOULANGER Facture n° 1299 du 09/03/2026 Total TTC 54,00 €', pdf3: 'BOULANGER Total 45,00 €' } });
  const d = deps(pointage);
  const r = await ciblerNuit(d.o);
  assert.equal(r.ok, true);
  assert.equal(r.ranges.length, 1);
  assert.equal(d.deposes.length, 1);
  assert.match(d.deposes[0].dossier, /LMNP26\/Saint-Maurice$/);
  assert.match(d.deposes[0].nom, /^2026-03-08 - Boulanger - Facture - 45,00 EUR - Saint-Maurice\.pdf$/);
  assert.match(d.ecrit['cibler:2026']['a|CB BOULANGER 10/03'].range, /Saint-Maurice/);
});

test('deux pièces possibles : rien rangé, pistes gardées pour la revue finale', async () => {
  faux({ messages: [mail('pdf1', '2026-03-12T08:00:00Z'), mail('pdf2', '2026-03-20T08:00:00Z')],
    pieces: { pdf1: 'BOULANGER Facture du 05/03/2026 Total 45,00 €', pdf2: 'BOULANGER Facture du 06/03/2026 Total 45,00 €' } });
  const d = deps({ lignes: [L({ cle: 'a' })] });
  const r = await ciblerNuit(d.o);
  assert.equal(r.ranges.length, 0);
  assert.equal(r.pistes.length, 1);
  assert.equal(r.pistes[0].mails.length, 2);
  assert.equal(d.deposes.length, 0);
  assert.equal(d.ecrit['cibler:2026']['a|CB BOULANGER 10/03'].pourquoi, 'plusieurs pièces possibles');
});

test('mail sans PDF : une notification n’est jamais une pièce ; un reçu complet l’est (.eml)', async () => {
  faux({ messages: [mail('m1', '2026-03-11T08:00:00Z', 'Votre facture Boulanger est disponible')], corps: { m1: 'Votre facture de 45,00 € est disponible dans votre espace.' } });
  let d = deps({ lignes: [L({ cle: 'a' })] });
  let r = await ciblerNuit(d.o);
  assert.equal(r.ranges.length, 0);
  assert.equal(r.rien, 1);
  assert.equal(d.ecrit['cibler:2026']['a|CB BOULANGER 10/03'].n, 1);
  faux({ messages: [mail('m1', '2026-03-11T08:00:00Z', 'Reçu Boulanger')], corps: { m1: 'Reçu n° R-2026-881 du 09/03/2026. Montant payé : 45,00 €' } });
  d = deps({ lignes: [L({ cle: 'a' })] });
  r = await ciblerNuit(d.o);
  assert.equal(r.ranges.length, 1);
  assert.match(d.deposes[0].nom, /Reçu \(mail\) - 45,00 EUR - Saint-Maurice\.eml$/);
});

test('compte qui paie plusieurs biens : rangé dans « Justificatifs à classer », dit', async () => {
  faux({ messages: [mail('pdf1', '2026-03-12T08:00:00Z')], pieces: { pdf1: 'BOULANGER Facture n° 1234 du 08/03/2026 Total TTC 45,00 €' } });
  const d = deps({ lignes: [L({ cle: 'a', compte: 'Crédit Agricole' })] });
  const r = await ciblerNuit(d.o);
  assert.equal(r.ranges[0].aClasser, true);
  assert.match(d.deposes[0].dossier, /Justificatifs à classer$/);
});

test('sans connexion : erreur dite, rien d’écrit ; sans pointage : message', async () => {
  const d = deps({ lignes: [] });
  assert.equal((await ciblerNuit({ ...d.o, jeton: async () => null })).ok, false);
  assert.match((await ciblerNuit({ ...d.o, lmnp: { pointageChemin: () => 'p', contenuJson: async () => null } })).message, /pas de pointage/);
  assert.deepEqual(d.ecrit, {});
});

test('copie dans « Éléments envoyés » ou même mail en double : une seule pièce ; date hors fenêtre : piste « à vérifier »', async () => {
  faux({ messages: [mail('pdf1', '2026-03-12T08:00:00Z'), mail('pdf2', '2026-03-12T09:00:00Z', 'TR: Votre facture Boulanger', 'dossier-sentitems')],
    pieces: { pdf1: 'BOULANGER Facture du 08/03/2026 Total 45,00 €', pdf2: 'BOULANGER Facture du 08/03/2026 Total 45,00 €' } });
  let d = deps({ lignes: [L({ cle: 'a' })] });
  let r = await ciblerNuit(d.o);
  assert.equal(r.ranges.length, 1);
  faux({ messages: [mail('pdf1', '2026-03-15T08:00:00Z')], pieces: { pdf1: 'BOULANGER Facture du 30/03/2026 Total 45,00 €' } });
  d = deps({ lignes: [L({ cle: 'a' })] });
  r = await ciblerNuit(d.o);
  assert.equal(r.ranges.length, 0);
  assert.match(r.pistes[0].pourquoi, /date de la pièce à vérifier/);
});

test('même pièce déjà dans le dossier (même taille) : pas de 2e copie', async () => {
  const texte = 'BOULANGER Facture du 08/03/2026 Total 45,00 €';
  faux({ messages: [mail('pdf1', '2026-03-12T08:00:00Z')], pieces: { pdf1: texte }, drive: [{ name: 'facture edf.pdf', size: Buffer.from(texte).length }] });
  const d = deps({ lignes: [L({ cle: 'a' })] });
  const r = await ciblerNuit(d.o);
  assert.equal(r.ranges[0].deja, true);
  assert.equal(d.deposes.length, 0);
});

test('une panne sur un débit n’arrête pas les autres ; l’état est écrit', async () => {
  faux({ messages: [mail('pdf1', '2026-03-12T08:00:00Z')], pieces: { pdf1: 'BOULANGER Facture du 08/03/2026 Total 45,00 €' } });
  const d = deps({ lignes: [L({ cle: 'a' }), L({ cle: 'b', date: '2026-03-11', montant: 46 })] });
  d.o.pj.envoyerOneDrive = async () => { throw new Error('OneDrive 503'); };
  const r = await ciblerNuit(d.o);
  assert.equal(r.erreurs.length, 1);
  assert.equal(d.ecrit['cibler:2026']['a|CB BOULANGER 10/03'].erreur, 'OneDrive 503');
  assert.ok(d.ecrit['cibler:2026']['b|CB BOULANGER 10/03']);
});

test('1er essai en production : un débit long reprend au passage suivant, sans relire les mails déjà lus', async () => {
  faux({ messages: [mail('pdf1', '2026-03-10T08:00:00Z'), mail('pdf2', '2026-03-15T08:00:00Z')],
    pieces: { pdf1: 'BOULANGER Facture du 08/03/2026 Total 45,00 €', pdf2: 'BOULANGER Bulletin sans total' } });
  const d = deps({ lignes: [L({ cle: 'a' })] });
  const lus = [];
  d.o.pj.textePDF = async (buf) => { lus.push(buf.toString()); await new Promise((r) => setTimeout(r, 700)); return [buf.toString()]; };
  let r = await ciblerNuit({ ...d.o, budget: 6600 }); // 0,6 s pour ce débit : un seul mail lu
  assert.equal(r.reportes, 1);
  const etat = d.ecrit['cibler:2026'];
  assert.equal(etat['a|CB BOULANGER 10/03'].encours.vus.length, 1);
  assert.equal(etat['a|CB BOULANGER 10/03'].n, undefined); // pas compté comme un essai
  const d2 = deps({ lignes: [L({ cle: 'a' })] }, etat);
  d2.o.pj.textePDF = d.o.pj.textePDF;
  r = await ciblerNuit(d2.o);
  assert.equal(r.ranges.length, 1);
  assert.equal(lus.length, 2); // le 1er mail n'est pas relu
  assert.equal(d2.ecrit['cibler:2026']['a|CB BOULANGER 10/03'].encours, undefined);
});

test('2e relecture : un mail toujours illisible ne bloque pas le débit sans fin (3 échecs : piste « à vérifier », rien rangé)', async () => {
  const appels = faux({ messages: [mail('pdfX', '2026-03-10T08:00:00Z')], pieces: {} });
  const etat0 = {};
  let etat = etat0;
  globalThis.fetch = ((f) => async (url, o) => (String(decodeURIComponent(url)).includes('/attachments/p1/$value') ? { ok: false, status: 500 } : f(url, o)))(globalThis.fetch);
  for (let i = 0; i < 3; i++) {
    const d = deps({ lignes: [L({ cle: 'a' })] }, etat);
    const r = await ciblerNuit(d.o);
    etat = d.ecrit['cibler:2026'];
    if (i < 2) assert.equal(r.reportes, 1);
    else { assert.equal(r.pistes.length, 1); assert.match(r.pistes[0].pourquoi, /illisible/); assert.equal(r.ranges.length, 0); }
  }
  assert.ok(appels.length > 0);
});

test('recherche coupée (50 mails) sans pièce : piste « à vérifier », jamais « rien »', async () => {
  const beaucoup = Array.from({ length: 50 }, (_, i) => mail('m' + i, '2026-03-10T08:00:00Z', 'Newsletter Boulanger ' + i));
  faux({ messages: beaucoup, corps: {} });
  const d = deps({ lignes: [L({ cle: 'a' })] });
  const r = await ciblerNuit(d.o);
  assert.equal(r.rien, 0);
  assert.match(r.pistes[0].pourquoi, /coupée/);
});

test('Franck 08/12 : un débit à contrat, échéancier ou avis n’est jamais cherché dans les mails', () => {
  assert.equal(parContrat('PRLV SEPA ASSURANCE LCL / DE: PACIFICA'), true); // fournisseur à contrat
  assert.equal(parContrat('PRLV EDF CLIENTS PARTICULIERS'), true);
  assert.equal(parContrat('PRLV DGFIP IMPOT TAXE FONCIERE'), true);
  assert.equal(parContrat('CB LEROY MERLIN'), false);
  assert.equal(parContrat('CHEQUE 1234567'), true); // chèque : le relevé ne dit pas à qui
  assert.equal(parContrat('RETRAIT DAB 12/03'), true);
  for (const lib of ['CHQ N° 123', 'REMISE CHEQUE', 'PAIEMENT CHEQUE 1234567', 'CHQ1234567', 'RETRAIT ESPECES']) assert.equal(parContrat(lib), true, lib);
  for (const lib of ['CB RETRAITE PLUS SHOP', 'CB TOMBOLA REMISE CHAUSSURES', 'CB ESPECES VERTES JARDIN', 'CB CHEQUEMATE', 'CB REDFOX STORE', 'CB SACCMAN', 'CB TAXI G7', 'CB TAXEO', 'CB COTISATION CLUB TENNIS']) assert.equal(parContrat(lib), false, lib); // mots entiers
  const c = cibles({ lignes: [L({ cle: 'a', libelle: 'PRLV SEPA ASSURANCE LCL' }), L({ cle: 'b', libelle: 'CB LEROY MERLIN' })] }, {}, { auj: '2026-12-08' });
  assert.deepEqual(c.map((x) => x.cle.split('|')[0]), ['b']);
});
