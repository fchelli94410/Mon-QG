// 07/12 (COL12, 7e relecture) : relecture de l'historique annuel des versements d'une plateforme. Un test par cas relevé.
// 1. CSV : colonne Description TOUJOURS lue (Type présent ou non), en liste blanche : payée seulement si vide ou faite de mots de
//    versement effectué et de mots neutres (référence, n° de réservation, logement connu, dates) ; tout autre mot (refusé, échec,
//    non effectué, not sent, bounced, manuel…) = ligne ignorée avec mention ; « refus* » et « echec* » dans la liste des échecs ;
// 2. PDF : montant ≥ 1 000 sans milliers par point (« 1450,00 », « 2100€ », « €1,300.00 ») = non lu ;
// 3. consigne : « export CSV (ou tableur) de la plateforme », le PDF seulement s'il a de petits montants ;
// 4. mentions des lignes ignorées affichées à l'écran (échappées).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireHistoriqueVersements as L } from '../api/_historique_versements.js';
import { jugerEntreesLMNP, CONSIGNE_HISTORIQUES_LMNP } from '../api/_lmnp_entrees.js';

const H = 'Historique des versements, édité le 31/12/2026\n';
const V = (r) => ('erreur' in r ? r.erreur : r.versements.map((v) => [v.date, v.centimes]));
const PAYE = 'Date;Description;Versé\n14/03/2026;Versement;100,00\n';
const ignoree = (desc, re = /pas versé, ligne ignorée/) => {
  const r = L(`${PAYE}15/03/2026;${desc};300,00\n`);
  assert.deepEqual(V(r), [['2026-03-14', 10000]], `${desc} : jamais compté`);
  assert.match(r.mentions.join('|'), re);
};

// ---------- 1. Description en liste blanche ----------
test('relecture 7 : description « Versement non effectué » = ignorée avec mention', () => ignoree('Versement non effectué', /ligne 3 : description « Versement non effectué »/));
test('relecture 7 : description « Versement manuel » = ignorée avec mention', () => ignoree('Versement manuel'));
test('relecture 7 : description « Versement non abouti » = ignorée avec mention', () => ignoree('Versement non abouti'));
test('relecture 7 : description « Virement refusé par la banque » = ignorée avec mention', () => ignoree('Virement refusé par la banque'));
test('relecture 7 : description « Payout not sent » = ignorée avec mention', () => ignoree('Payout not sent'));
test('relecture 7 : description « Payout bounced » = ignorée avec mention', () => ignoree('Payout bounced'));
test('relecture 7 : Type « Versement » mais description « Échec du virement, renvoyé » = ignorée avec mention', () => {
  const r = L('Date;Type;Description;Versé\n14/03/2026;Versement;;100,00\n15/03/2026;Versement;Échec du virement, renvoyé;300,00\n');
  assert.deepEqual(V(r), [['2026-03-14', 10000]]);
  assert.match(r.mentions[0], /description « Échec du virement, renvoyé »/);
});
test('relecture 7 : Type « Versement » mais description « Virement refusé par la banque » = ignorée avec mention', () => {
  const r = L('Date;Type;Description;Versé\n14/03/2026;Versement;;100,00\n15/03/2026;Versement;Virement refusé par la banque;300,00\n');
  assert.deepEqual(V(r), [['2026-03-14', 10000]]);
  assert.match(r.mentions[0], /refusé/);
});
test('relecture 7 : Type « Virement refusé » (refus*) = échec, ignoré avec mention', () => {
  const r = L('Date;Type;Versé\n15/03/2026;Versement;100,00\n16/03/2026;Virement refusé;300,00');
  assert.deepEqual(V(r), [['2026-03-15', 10000]]);
  assert.match(r.mentions[0], /« Virement refusé » \(versement non effectué\)/);
});
test('relecture 7 : Type « Échec de versement » (echec*) = échec, ignoré avec mention', () => {
  const r = L('Date;Type;Versé\n15/03/2026;Versement;100,00\n16/03/2026;Échec de versement;300,00');
  assert.deepEqual(V(r), [['2026-03-15', 10000]]);
  assert.match(r.mentions[0], /« Échec de versement » \(versement non effectué\)/);
});
test('relecture 7 : description vide = payée', () => {
  assert.deepEqual(V(L('Date;Type;Description;Versé\n15/03/2026;Versement;;300,00\n')), [['2026-03-15', 30000]]);
});
test('relecture 7 : description « Virement vers votre compte » (mots neutres) = payée', () => {
  assert.deepEqual(V(L('Date;Description;Versé\n15/03/2026;Virement vers votre compte;300,00\n')), [['2026-03-15', 30000]]);
});
test('relecture 7 : description « Transfer to <titulaire>, IBAN ****1234 (EUR) » = payée', () => {
  assert.deepEqual(V(L('Date,Type,Details,Paid out\n03/15/2026,Payout,"Transfer to Jean Martin, IBAN ****1234 (EUR)",300.00\n')), [['2026-03-15', 30000]]);
});
test('relecture 7 : description avec référence, n° de réservation et date = payée', () => {
  assert.deepEqual(V(L('Date;Description;Versé\n15/03/2026;Versement réf. HM4501XYZ n° 4012345678 du 14/03/2026;300,00\n')), [['2026-03-15', 30000]]);
});
test('relecture 7 : description avec le nom du logement connu = payée (et seulement lui)', () => {
  const t = 'Date;Description;Versé\n15/03/2026;Versement Saint-Maurice;300,00\n';
  assert.deepEqual(V(L(t, { neutres: ['Saint-Maurice'] })), [['2026-03-15', 30000]]);
  assert.match(L(t).erreur, /aucun versement lu.*description « Versement Saint-Maurice »/);
});
test('relecture 7 : de bout en bout, « Payout not sent » ignoré, le vrai versement classe l’entrée, mention dans etat_lmnp', () => {
  const C = 'LMNP26/Saint-Maurice/2026 - Booking - Historique des versements - Saint-Maurice.csv';
  const r = jugerEntreesLMNP({ entrees: [{ compte: 'BRED', date: '2026-04-03', montant: 300, libelle: 'VIR BOOKING.COM BV', sens: 'credit' }], recettes: [], versements: [C], auj: '2026-12-01',
    historiques: { [C]: 'Date;Description;Versé\n15/03/2026;Payout not sent;300,00\n02/04/2026;Versement;300,00\n' } });
  assert.equal(r.lignes[0].statut, 'classée');
  assert.match(r.mentions[0], /Saint-Maurice\.csv : ligne 2 : description « Payout not sent »/);
});

// ---------- 2. PDF : ≥ 1 000 sans point des milliers ----------
const MILLE = /montant de 1 000 ou plus sans point des milliers.*range le CSV de la plateforme/;
test('relecture 7 : PDF « 1450,00 € » collé = non lu', () => assert.match(L(H + 'Versement du 15/03/2026 1450,00 €\nTotal : 1.450,00 €').erreur, MILLE));
test('relecture 7 : PDF « 2100,00 » (nuits collées au montant) = non lu', () => assert.match(L(H + '01/03/2026 Versement 2100,00\nTotal 2.100,00').erreur, MILLE));
test('relecture 7 : PDF « 2100€ » entier collé = non lu', () => assert.match(L(H + '01/03/2026 Versement 2100€\nTotal 2.100,00 €').erreur, MILLE));
test('relecture 7 : PDF total « €1,300.00 » (milliers par virgule) = non lu', () => {
  assert.match(L('Payout history 2026\nMar 15, 2026 Payout €600.00\nMar 20, 2026 Payout €700.00\nTotal €1,300.00').erreur, MILLE);
});
test('relecture 7 : PDF total « 1300,00 » sans point = non lu', () => {
  assert.match(L(H + '01/03/2026 Versement 600,00\n15/03/2026 Versement 700,00\nTotal 1300,00').erreur, MILLE);
});
test('relecture 7 : PDF « 1.100,00 » + « 2.200,00 », « Total 3.300,00 » = lu', () => {
  assert.deepEqual(V(L(H + '01/03/2026 Versement 1.100,00\n15/03/2026 Versement 2.200,00\nTotal 3.300,00')), [['2026-03-01', 110000], ['2026-03-15', 220000]]);
});
test('relecture 7 : PDF « 999,99 € » sous 1 000 = lu', () => {
  assert.deepEqual(V(L(H + 'Versement du 15/03/2026 999,99 €\nTotal : 999,99 €')), [['2026-03-15', 99999]]);
});

// ---------- 3. consigne ----------
test('relecture 7 : la consigne demande l’export CSV (ou tableur) de la plateforme, plus « CSV ou PDF »', () => {
  assert.doesNotMatch(CONSIGNE_HISTORIQUES_LMNP, /CSV ou PDF/);
  assert.match(CONSIGNE_HISTORIQUES_LMNP, /export CSV \(ou tableur\) de la plateforme/);
  assert.match(CONSIGNE_HISTORIQUES_LMNP, /PDF ne se lit que si ses montants restent sous 1 000 €/);
});

// ---------- 4. mentions à l'écran ----------
test('relecture 7 : écran LMNP : lignes d’historique ignorées affichées, texte échappé', () => {
  const window = /** @type {any} */ ({});
  new Function('window', fs.readFileSync(new URL('../public/lmnp-pieces-attendues.js', import.meta.url), 'utf8'))(window);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = window.LMNPPiecesAttendues({ piecesAttendues: [], ecarts: [], historiquesNonLus: [], mentions: ['x.csv : ligne 3 : « <img src=x onerror=alert(1)> pending » (versement non effectué) : pas versé, ligne ignorée'] }, { esc });
  assert.match(html, /Lignes d'historique ignorées \(1\)/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; pending/);
  assert.doesNotMatch(html, /<img/);
});
