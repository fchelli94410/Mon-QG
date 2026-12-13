// Lot D66 (Franck, 09/12/2026) : onglet Résultats (public/compta-bilan.js) : C1 mois après mois en lignes courtes, raison
// « incomplet » dite une seule fois au-dessus en puces, loyers pas saisis dits ; C2 détail replié ; A3 année close sans doute.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-bilan.js');
const ui = globalThis.ComptaUI;
const bilan = globalThis.ComptaVues.bilan;
// sections repliables de Résultats (cf-sec, remarque 4 de Franck) : leur contenu compte ; les autres détails repliés sont retirés
const txt = (h) => h.replace(/<details(?! class="card cf-sec")[\s\S]*?<\/details>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const M = (mois, o = {}) => ({ mois, loyers: 100000, depenses: 10000, pret: 50000, impots: 0, reste: 40000, complet: true, loyersSaisis: true, manques: [], ...o });

const ALERTES = [{ texte: 'Saint-Maurice : échéances BRED de février à novembre non lues', detail: 'prêt BRED n° 999 (tableau.pdf)' }, { texte: 'Loyers de novembre à saisir au registre', detail: 'onglet Recettes' }];
const CF = {
  an: 2026, dernierMoisClos: 11,
  total: { loyers: 1000000, depenses: 100000, pret: 500000, impots: 0, reste: 400000, complet: false },
  biens: [{ nom: 'Saint-Maurice', loyers: 1000000, depenses: 100000, pret: 500000, impots: 0, reste: 400000, complet: false, prets: [], alertes: [ALERTES[0]], manques: [ALERTES[0].texte] }],
  mois: [M('2026-01'), ...Array.from({ length: 9 }, (_, i) => M(`2026-${String(i + 2).padStart(2, '0')}`, { complet: false, manques: ['Saint-Maurice : échéance BRED non lue'] })),
    M('2026-11', { loyers: 0, loyersSaisis: false, reste: -60000, complet: false, manques: ['loyers pas encore saisis'] })],
  alertes: ALERTES, doutes: [{ texte: 'Montévrain : lien du prêt LCL à confirmer', detail: 'prêt LCL n° 123' }], manques: ALERTES.map((a) => a.texte), sources: []
};
const PH = { an: 2026, biens: [{ nom: 'Saint-Maurice' }], cashflow: CF };

test('C1 : novembre sans loyer saisi = « loyers pas encore saisis », jamais « loyers +0,00 € » ; montant partiel visible en gris', () => {
  const h = bilan({ id: 'lmnp' }, { _photo: PH }, ui), t = txt(h);
  assert.match(t, /Novembre loyers pas encore saisis · dépenses −100,00 € · prêts −500,00 € · impôts —? ?0?/);
  assert.doesNotMatch(t, /Novembre loyers \+0,00 €/);
  assert.match(h, /color:#6B7280">−600,00 €<div class="s" style="text-align:right">incomplet/, 'montant visible, dit « incomplet » (D79, mot de D106 R5)');
  assert.match(h, /color:#2E9E62">\+400,00 €/, 'janvier complet en vert');
});

test('C1/C2 : la raison « incomplet » dite UNE fois, en puces, au-dessus de la liste ; ni les mois ni les cartes ne la répètent', () => {
  const h = bilan({ id: 'lmnp' }, { _photo: PH }, ui), t = txt(h);
  assert.equal(h.split('échéances BRED de février à novembre non lues').length - 1, 1); // D79 : replié dans « points à compléter »
  assert.doesNotMatch(t, /échéance BRED non lue/, 'pas de raison par mois');
  // D79 : jamais un gros « incomplet » à la place d'un chiffre ; D106 (R5) : « incomplet » seulement pour compter et marquer les mois
  assert.ok(h.indexOf('à compléter') > 0 && h.indexOf('à compléter') < h.indexOf('Mois après mois')); assert.doesNotMatch(h.replace(/dont \d+ incomplets?|text-align:right">incomplet|Mois en gris : incomplets/g, ''), /incomplet/i);
  assert.match(h, /<li>Saint-Maurice : échéances BRED de février à novembre non lues<details class="cf-det">/);
  assert.doesNotMatch(t, /999|tableau\.pdf/, 'numéro et fichier repliés');
  for (const li of h.match(/<li>[^<]*/g)) assert.ok(ui.mots(li.slice(4)) <= 10, li);
});

test('B3 : doute sans effet sur le chiffre : replié « à vérifier », pas dans « Il manque » ; année close : non montré', () => {
  const h = bilan({ id: 'lmnp' }, { _photo: PH }, ui);
  assert.match(h, /<details class="cf-av"[^>]*><summary[^>]*>1 point à vérifier, sans effet sur le chiffre<\/summary><ul class="puces gris"><li>Montévrain : lien du prêt LCL à confirmer/);
  const complet = { ...CF, total: { ...CF.total, complet: true }, biens: [{ ...CF.biens[0], complet: true, alertes: [], manques: [] }], alertes: [], manques: [], mois: [M('2026-01')] };
  // DC42 : année close complète, résultat comptable de chaque appartement lu (registre) : rien « à vérifier »
  const c = bilan({ id: 'lmnp' }, { _photo: { ...PH, an: 2025, close: true, biens: complet.biens.map((b) => ({ nom: b.nom, resultatComptable: 100 })), total: { recettes: 1000, charges: 500, amort: 400, resultatComptable: 100 }, cashflow: { ...complet, an: 2025 } } }, ui);
  assert.doesNotMatch(c, /incomplet|à vérifier|Il manque/); assert.match(c, /te fait gagner de l’argent/);
});

test('C2 : année d’avant incomplète et panne de comparaison en puces, raison repliée', () => {
  const n1 = { an: 2025, dernierMoisClos: 11, total: { loyers: 1, depenses: 0, pret: 0, impots: 0, reste: 1, complet: false }, alertes: [{ texte: 'Relevés 2025 à pointer : prêts inconnus', detail: 'Pointage bancaire.json' }] };
  const t = txt(bilan({ id: 'lmnp' }, { _photo: { ...PH, n1 } }, ui));
  assert.match(t, /2025 provisoire/); const hn = bilan({ id: 'lmnp' }, { _photo: { ...PH, n1 } }, ui);
  assert.match(hn, /1 point à compléter<\/summary><ul class="puces"><li>Relevés 2025 à pointer : prêts inconnus<details/); assert.doesNotMatch(t, /\.json/);
  const p = bilan({ id: 'lmnp' }, { _photo: { ...PH, n1Erreur: 'comparaison avec 2025 : lecture impossible (OneDrive 503)' } }, ui);
  assert.match(txt(p), /Comparaison impossible : réessayer plus tard/); assert.doesNotMatch(txt(p), /503/); assert.match(p, /503/);
});
