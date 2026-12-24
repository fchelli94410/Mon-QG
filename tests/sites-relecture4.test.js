// 4e relecture du 07/12 (fiches des sites) : un test par point (M-C, M-D, M-E, M-G, F-1 à F-5). L'Excel (M-A, M-B, M-F,
// M-H, F-6, F-7) est testé dans tests/tableau-sites-excel.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ajouterSite, modifierSite, tableauSites, controlerMail, masquerLibelle, expediteurDuSite } from '../api/_sites.js';
import { controlerEnregistrement } from '../api/_verite.js';
import { accesRobot } from '../api/_fiche_passage.js';
import { MOI } from './aide-adresses.js';

const LE = '2026-12-07T08:00:00.000Z';
const err = (r) => /** @type {any} */ (r).erreur || '';
const src = { type: 'mail', id: 'AAFAUX123', de: 'facture@banque-fausse.invalid', a: MOI, recu_le: '2026-11-23', objet: 'Votre facture de novembre', nature: 'facture' };
const bon = { valeur: MOI, source: src, date: '2026-12-07', methode: 'destinataire du mail reçu' };

test('M-C et F-5 : IBAN repéré par blocs de 4, ce qui suit n’est pas pris ; 4 derniers caractères justes', () => {
  assert.equal(masquerLibelle('virement FR14 2004 1010 0505 0001 3M02 606 du 05 12 2026'), 'virement FR•• •••• 2606 du 05 12 2026');
  assert.equal(masquerLibelle('FR14 2004 1010 0505 0001 3M02 606 et carte 4970 1234 5678 9012'), 'FR•• •••• 2606 et carte •••• 9012');
  assert.equal(masquerLibelle('PRLV SEPA FR76 3000 6000 0112 3456 7890 189 REF 2026 11'), 'PRLV SEPA FR•• •••• 0189 REF 2026 11');
  assert.equal(masquerLibelle('FR1420041010050500013M02606 REF 99'), 'FR•• •••• 2606 REF 99');
  assert.equal(masquerLibelle('IBAN FR14 2004 1010 0505 0001 3M02 606, BIC PSSTFRPPPAR'), 'IBAN FR•• •••• 2606, BIC PSSTFRPPPAR');
  assert.equal(masquerLibelle('GB29 NWBK 6016 1331 9268 19 ref 4512'), 'GB•• •••• 6819 ref 4512');
  // F-5 : IBAN abrégé : les 4 derniers caractères de ce qui suit le masque, pas le premier bloc
  assert.equal(masquerLibelle('FR76 3000 ….. 7890 189'), '…0189');
  assert.equal(masquerLibelle('IBAN FR76 2763 …4242 (lu le 06/12)'), 'IBAN …4242 (lu le 06/12)');
  assert.equal(masquerLibelle('CB 4970 12XX XXXX 9012'), 'CB •••• 9012');
  for (const t of ['virement FR14 2004 1010 0505 0001 3M02 606 du 05 12 2026', 'FR76 3000 ….. 7890 189']) assert.equal(masquerLibelle(masquerLibelle(t)), masquerLibelle(t));
});

test('M-D et F-4 : source limitée aux champs de son type, doute lu dans tous ses textes, date future refusée', () => {
  assert.ok('enregistrement' in controlerEnregistrement(bon));
  for (const [k, v] of [['commentaire', 'x'], ['note', 'lu par Claude'], ['lu_le', '2026-12-07']]) {
    assert.match(err(controlerEnregistrement({ ...bon, source: { ...src, [k]: v } })), /champ inconnu dans la source « mail »/, k);
  }
  const site = { type: 'site', site: 'https://banque-fausse.invalid/aide', lu_le: '2026-12-07' };
  const e = { valeur: 'https://banque-fausse.invalid/connexion', source: site, date: '2026-12-07', methode: 'lu sur la page' };
  assert.ok('enregistrement' in controlerEnregistrement(e));
  assert.match(err(controlerEnregistrement({ ...e, source: { ...site, recu_le: '2026-12-07' } })), /champ inconnu dans la source « site »/);
  assert.match(err(controlerEnregistrement({ ...e, source: { type: 'releve', releve: 'Relevé CA', ligne: 3, objet: 'x' } })), /champ inconnu dans la source « releve »/);
  // doute dans l'objet, la ligne ou l'adresse lue
  assert.match(err(controlerEnregistrement({ ...bon, source: { ...src, objet: 'Votre facture (adresse supposée)' } })), /source qui doute \(objet\)/);
  assert.match(err(controlerEnregistrement({ ...e, source: { ...site, adresse_lue: 'https://banque-fausse.invalid/connexion à vérifier' } })), /source qui doute/);
  assert.match(err(controlerEnregistrement({ ...e, valeur: 'x', source: { type: 'releve', releve: 'Relevé CA (converti)', ligne: 3 } })), /source qui doute \(releve\)/);
  // F-4 : dates dans le futur
  assert.match(err(controlerEnregistrement({ ...bon, date: '2027-06-01' })), /futur/);
  assert.match(err(controlerEnregistrement({ ...bon, source: { ...src, recu_le: '2027-06-01' } })), /futur/);
  assert.match(err(controlerEnregistrement({ ...e, source: { ...site, lu_le: '2099-01-01' } })), /futur/);
});

test('M-E : paiement masqué dans l’historique, à l’écriture et à l’envoi', () => {
  const IBAN = 'IBAN FR7630006000011234567890189';
  const r = /** @type {any} */ (ajouterSite([], { site: 'Faux Site', module: 'fci', paiement: 'Bunq perso' }, LE));
  // ancienne valeur entière (fiche écrite avant la règle) → nouvelle valeur entière : les deux masquées dans l'historique
  const brut = { ...r.site, paiement: IBAN };
  const m = /** @type {any} */ (modifierSite([brut], brut.id, { paiement: 'Carte 4970 1012 3456 7890' }, LE));
  assert.ok(!('erreur' in m), JSON.stringify(m));
  const h = m.site.historique.at(-1).quoi;
  assert.match(h, /paiement « IBAN FR•• •••• 0189 » → « Carte •••• 7890 »/);
  assert.doesNotMatch(JSON.stringify(m.site.historique), /30006000011234567890189|4970 1012 3456 7890/);
  // historique ancien déjà écrit avec la valeur entière : masqué à l'envoi
  const vieux = { ...r.site, historique: [{ le: LE, quoi: `modifié à la main : paiement « ${IBAN} » → « Bunq 4970101234567893 »` }] };
  const l = tableauSites([vieux], {}, '2026-12-07')[0];
  assert.doesNotMatch(JSON.stringify(l), /30006000011234567890189|4970101234567893/);
  assert.match(l.historique[0].quoi, /IBAN FR•• •••• 0189.*Bunq •••• 7893/);
});

test('M-G : banque = liste blanche des modes ; tout mode non reconnu = à faire par Franck (PayPal compris)', () => {
  const a = (site, mode) => accesRobot({ site, connexion: 'https://compte.invalid/connexion', mode, module: 'perso' });
  for (const mode of ['Reçu par mail', 'Espace client', 'voir avec Franck', 'compte de Sophie', 'Lien magique']) {
    for (const site of ['PayPal', 'LCL', 'Binance']) {
      const x = a(site, mode);
      assert.equal(x.acces, 'franck', `${site} (${mode})`); assert.equal(x.banque, true);
      assert.ok(x.raisons.some((r) => /hors de la liste des modes permis/.test(r)), `${site} (${mode})`);
    }
  }
  for (const mode of ['Mot de passe', 'Validation tel', 'Code SMS', 'Clé digitale', 'Securipass', 'Clavier virtuel', 'Validation dans l’appli', 'Mot de passe + 2FA']) {
    assert.equal(a('PayPal', mode).acces, 'validation', mode);
    assert.equal(a('LCL', mode).acces, 'validation', mode);
  }
});

test('F-1 à F-3 : mots communs, publicité par le début de l’adresse, domaines partagés', () => {
  const ca = { site: 'Crédit Agricole Perso', connexion: 'https://espace-client.credit-agricole.fr/ca-paris/particulier' };
  for (const de of ['promo@credit.cofidis.fr', 'x@agricole-promo.com', 'x@mobile.sfr.fr']) assert.equal(expediteurDuSite(de, ca), false, de);
  assert.equal(expediteurDuSite('x@bank.com', { site: 'Boursobank', connexion: '' }), false);
  assert.equal(expediteurDuSite('x@info.fr', { site: 'Informatique Pro' }), false);
  assert.equal(expediteurDuSite('noreply@credit-agricole.fr', ca), true, 'le vrai domaine reste reconnu');
  // F-2
  for (const de of ['offres@banque-fausse.invalid', 'promo.client@banque-fausse.invalid', 'news@banque-fausse.invalid', 'newsletter-fr@banque-fausse.invalid']) {
    assert.match(err(controlerMail({ ...bon, source: { ...src, de } })), /publicité ou envoi en masse/, de);
  }
  assert.ok('enregistrement' in controlerMail({ ...bon, source: { ...src, de: 'newton@banque-fausse.invalid' } }), 'un nom qui commence par « new » n’est pas une publicité');
  // F-3
  for (const de of ['facture@banque-fausse.vercel.app', 'noreply@banque-fausse.github.io', 'banque.fausse@gmail.com']) {
    assert.match(err(controlerMail({ ...bon, source: { ...src, de } }, { site: 'Banque Fausse', connexion: 'https://banque-fausse.invalid/' })), /domaine partagé/, de);
  }
});

test('5e relecture : IBAN et carte avec espaces doubles ou insécables masqués ; mot collé à l’IBAN hors des 4 derniers ; date future du relevé ou de la pièce refusée', () => {
  for (const [t, attendu] of [['FR76  3000  6000  0112  3456  7890  189', 'FR•• •••• 0189'], ['FR76 3000 6000 0112 3456 7890 189', 'FR•• •••• 0189'],
    ['FR76 3000 6000 0112 3456 7890 189', 'FR•• •••• 0189'], ['Carte 4970 1234 5678 9012', 'Carte •••• 9012'],
    ['Carte 4970 1234 5678 9012', 'Carte •••• 9012'], ['Carte 4970  1234  5678  9012', 'Carte •••• 9012'],
    ['FR76 3000 ….. 7890 189LOYER', '…0189LOYER'], ['FR76 3000 6000 0112 3456 7890 189LOYER', 'FR•• •••• 0189LOYER']]) {
    assert.equal(masquerLibelle(t), attendu, JSON.stringify(t));
    assert.equal(masquerLibelle(attendu), attendu, `deux passages : ${JSON.stringify(t)}`);
  }
  assert.equal(masquerLibelle('Montant 1 234,56 € le 12/11/2026'), 'Montant 1 234,56 € le 12/11/2026');
  const e = { valeur: 'Bunq', date: '2026-12-07', methode: 'ligne du relevé' };
  assert.ok('enregistrement' in controlerEnregistrement({ ...e, source: { type: 'releve', releve: 'Relevé Bunq', ligne: 4, date: '2026-11-30' } }));
  assert.match(err(controlerEnregistrement({ ...e, source: { type: 'releve', releve: 'Relevé Bunq', ligne: 4, date: '2027-03-01' } })), /futur/);
  const SHA = 'a'.repeat(64);
  assert.ok('enregistrement' in controlerEnregistrement({ ...e, source: { type: 'piece', nom: 'f.pdf', empreinte: SHA, lu_le: '2026-12-06T10:00:00.000Z' } }));
  assert.match(err(controlerEnregistrement({ ...e, source: { type: 'piece', nom: 'f.pdf', empreinte: SHA, lu_le: '2030-01-01' } })), /futur/);
});

test('5e relecture (F-7) : payeur vide = « À relever » à l’écran, jamais en vert', () => {
  const src = readFileSync(new URL('../public/sites.js', import.meta.url), 'utf8');
  assert.match(src, /esc\(s\.paiement \|\| \(s\.surete && s\.surete\.paiement && s\.surete\.paiement\.sure \? '' : 'À relever'\)\)/);
  const r = /** @type {any} */ (ajouterSite([], { site: 'Faux Site', module: 'fci' }, LE));
  const l = tableauSites(r.liste, {}, '2026-12-07')[0];
  assert.equal(l.paiement, '', 'la valeur envoyée reste vide (le formulaire ne recopie jamais « À relever »)');
  assert.equal(l.surete.paiement.sure, false);
});
