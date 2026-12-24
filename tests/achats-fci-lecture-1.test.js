// Lot achats-fci-lecture-1 : factures reçues (achats) lues en faits. Textes, sociétés, n° et montants tous inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireFactureRecue, faitsFactureRecue, lectureFactureRecue, nomFactureRecue, controlesEnsembleRecues, RAISONS_RECUES as R, SIGNAUX_RECUES as S } from '../compta/faits/facture-recue.js';
import { entreeDe, entreesDe, rangerDocuments, LECTEURS } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { chiffresSociete } from '../api/_config.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const tvaDe = (siren) => `FR${String((12 + 3 * (Number(siren) % 97)) % 97).padStart(2, '0')}${siren}`;
const groupe = (n) => n.replace(/^(FR)(\d\d)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4 $5');
const E = entreeDe('FCI', 'achats');
const SOC = '100000009', NOUS = tvaDe(SOC), F1 = tvaDe('200000008'), F2 = tvaDe('300000007'), AUTRE = tvaDe('400000006');
const IBAN = 'FR76' + '3' + '0'.repeat(22); // forme seulement
const O = { siren: SOC, taux: E.taux };

/** modèle « tableau » @param {any} p */
const tableau = (p = {}) => [
  '                                                              FACTURE',
  '                              N° facture             Date facture              N° client',
  `                              ${p.n ?? 'AB250001'}               ${p.date ?? '30/06/2025'}               CLI1`,
  `N° SIRET        ${p.siret ?? '20000000800011'}`,
  ...(p.fourn === null ? [] : [`Code TVA        ${p.fourn ?? F1}`]),
  `IBAN                 ${IBAN}            ${p.client === null ? '' : `N° TVA Intracom        ${p.client ?? NOUS}`}`,
  '                                                             Date d\'échéance        15/07/2025',
  p.mention ?? 'TVA acquittée après encaissement',
  ...(p.plus ?? []),
  'Article          Désignation                                 Qté          Unité         Prix unitaire           TVA           Montant',
  ...(p.lignes ?? ['                 Mission de conseil jour', `Prestation       Période : Juin 2025                         ${p.qte ?? '2,00'}         Jours             100,00               20               200,00`]), // inventé
  `                                                             Total EUR HT         ${p.ht ?? '200,00'}`, // inventé
  ...(p.lignesTva ?? [`                                                             TVA ${p.taux ?? '20'} %           ${p.tva ?? '40,00'}`]), // inventé
  `                                                             Total EUR TTC         ${p.ttc ?? '240,00'}`, // inventé
  'Détail montant TVA',
  'Id TVA             % TVA            Montant           Base TVA          Montant TVA',
  ...(p.detail ?? ['TVA2                  20            200,00           200,00                  40,00', 'Total                               200,00          200,00                  40,00']), // inventé
  ...(p.fin ?? [])
].join('\n');

/** modèle « honoraires » @param {any} p */
const honoraires = (p = {}) => [
  `Facture N° ${p.n ?? '00100001'}                                           SOCIETE CLIENTE`,
  `Date : ${p.date ?? '05/09/2025'}                                          1 RUE EXEMPLE`,
  ...(p.fourn === null ? [] : [`Notre N° TVA Intracommunautaire : ${p.fourn ?? groupe(F2)}`]),
  ...(p.client === null ? [] : [`                                           N° TVA client : ${p.client ?? NOUS}`]),
  `                                   ${p.titre ?? 'Note d\'honoraires'}`,
  '   Libellé                                                    Quantité         Prix     Montant H.T.',
  ...(p.lignes ?? ['   Honoraires du trimestre                                                               100,00']), // inventé
  '',
  '        Base H.T.                  Taux                    Montant T.V.A.              Total H.T.                 ' + (p.ht ?? '100,00') + ' €', // inventé
  `        ${p.base ?? p.ht ?? '100,00'}                  ${p.taux ?? '20,00'} %                       ${p.tva ?? '20,00'}`, // inventé
  ...(p.apresBase ?? []),
  `                                                              Total T.V.A.                   ${p.tva ?? '20,00'} €`, // inventé
  `                                                              Total T.T.C.                   ${p.ttc ?? '120,00'} €`, // inventé
  ` 05/09/2025 : 120,00                                          Acompte                        ${p.acompte ?? ''}`, // inventé
  `Prélèvement au 20/09/2025 - ICS : FR99ZZZ000000               ${p.net ?? `A payer                        ${p.ttc ?? '120,00'} €`}`, // inventé
  `                                                              ${p.mention ?? 'Tva sur les encaissements'}`,
  '      Pas d\'escompte. Indemnité forfaitaire de 40€',
  ...(p.fin ?? [])
].join('\n');
const avoir = (p = {}) => honoraires({ titre: 'Avoir sur Facture d\'honoraires', n: '00100009', lignes: ['   Honoraires du trimestre                                                              -100,00'], ht: '-100,00', tva: '-20,00', ttc: '-120,00', net: 'Avoir                        -120,00 €', mention: '', ...p }); // inventé
const lire = (t, o = {}) => lireFactureRecue(t, { ...O, ...o });
const ok = (t, o) => { const l = lire(t, o); assert.deepEqual(l.aProuver, []); return l; };
const refus = (t, ...raisons) => { const l = lire(t); for (const r of raisons) assert.ok(l.aProuver.includes(r), `${r} attendu, vu : ${l.aProuver.join(' ; ') || 'aucune raison'}`); return l; };
const seul = (t, r, o) => { const l = lire(t, o); assert.deepEqual(l.aProuver, [r]); return l; };

test('achats-1 : modèle tableau lu en entier', () => {
  const l = ok(tableau());
  assert.deepEqual([l.modele, l.etiquette, l.numero, l.date, l.ht, l.tva, l.ttc, l.taux, l.fournisseurTva, l.clientTva, l.mention], ['tableau', 'facture', 'AB250001', '2025-06-30', 20000, 4000, 24000, 2000, F1, NOUS, 'encaissements']);
  assert.deepEqual(l.lignes, [{ libelle: 'Mission de conseil jour Période : Juin 2025', ht: 20000, au: null }]);
  assert.equal(l.mentionImprimee, 'TVA acquittée après encaissement');
});

test('achats-2 : modèle honoraires, une et plusieurs lignes, date « clôturant au », n° de TVA avec ou sans espaces, saut de page final', () => {
  const l = ok(honoraires());
  assert.deepEqual([l.modele, l.numero, l.date, l.ht, l.tva, l.ttc, l.taux, l.fournisseurTva], ['honoraires', '00100001', '2025-09-05', 10000, 2000, 12000, 2000, F2]);
  assert.equal(ok(honoraires({ fourn: F2, titre: 'Facture d\'honoraires' }) + '\n\f').fournisseurTva, F2);
  const trois = ok(honoraires({ lignes: ['   Honoraires : comptes', '                                                                                     60,00', '   de l\'exercice clôturant au 31/12/2024'.replace('de', 'pour'), '   Frais de greffe                                                                    30,00', '   Registre                                                                           10,00'] })); // inventé
  assert.deepEqual(trois.lignes.map((x) => [x.ht, x.au]), [[6000, '2024-12-31'], [3000, null], [1000, null]]);
});

test('achats-3 : avoirs : signe gardé, jamais une facture ; signe et titre qui se contredisent', () => {
  const l = seul(avoir(), R.avoir);
  assert.deepEqual([l.etiquette, l.ht, l.tva, l.ttc, l.mention], ['avoir', -10000, -2000, -12000, 'aucune']);
  assert.equal(refus(honoraires({ titre: 'Avoir sur Facture d\'honoraires' }), R.avoir).etiquette, 'avoir');
  assert.equal(refus(avoir({ titre: 'Facture d\'honoraires', net: 'A payer                        -120,00 €' }), R.avoir).etiquette, 'facture'); // inventé
  ok(honoraires({ fin: ['Vous devez avoir payé à la date dite.'] }));
});

test('achats-4 : fournisseur et destinataire : jamais choisis ni déduits', () => {
  assert.equal(seul(honoraires({ client: AUTRE }), R.destinataire).clientTva, null);
  seul(tableau({ client: AUTRE }), R.destinataire); refus(honoraires({ client: null }), R.destinataire); refus(tableau({ client: null }), R.destinataire);
  assert.equal(refus(tableau({ fourn: NOUS, client: F1, siret: `${SOC}00011` }), R.fournisseur, R.destinataire).fournisseurTva, null);
  refus(honoraires({ fourn: NOUS, client: NOUS }), R.fournisseur);
  assert.equal(seul(tableau({ fourn: null }), R.fournisseur).fournisseurTva, null);
  seul(honoraires({ fourn: `FR00${F2.slice(4)}` === F2 ? `FR01${F2.slice(4)}` : `FR00${F2.slice(4)}` }), R.fournisseur); // clé fausse
  seul(honoraires({ fourn: 'IE1234567X' }), R.fournisseur);
  seul(honoraires({ fin: [`Partenaire ${groupe(AUTRE)}`] }), R.fournisseur);
  seul(tableau({ siret: '40000000600011' }), R.fournisseur);
  ok(honoraires({ fin: [`Rappel ${F2}`, `IBAN : ${IBAN.replace(/(.{4})/g, '$1 ')}`, `IBAN ${IBAN}`] })); // même n° sans espaces ; IBAN jamais pris, tout est inventé
});

test('achats-5 : n° et dates', () => {
  for (const d of ['31/02/2025', '5/9/2025', '2025']) assert.equal(seul(honoraires({ date: d }), R.date).date, null);
  assert.equal(seul(tableau({ date: '31/06/2025' }), R.date).date, null);
  refus(honoraires({ n: '' }), R.numero);
  assert.equal(refus(honoraires() + '\n' + honoraires({ n: '00100002' }), R.numero, R.date).numero, null); // deux factures à la suite
  refus(tableau() + '\f' + tableau({ n: 'AB250002' }), R.numero, R.pages);
  refus(honoraires({ fin: ['Date : 06/09/2025'] }), R.date);
  refus(honoraires() + '\f suite', R.pages);
  assert.equal(ok(tableau()).date, '2025-06-30'); // ni échéance, ni prélèvement
});

test('achats-6 : montants : une seule forme, jamais tronqués ni réparés', () => {
  for (const e of [' ', '\u00a0', '\u202f']) {
    const m = `1${e}200,00`, t = `1${e}440,00`; // inventé
    assert.equal(ok(honoraires({ lignes: [`   Honoraires                                         ${m}`], ht: m, tva: '240,00', ttc: t })).ttc, 144000); // inventé
  }
  for (const [m, t] of [['1.200,00', '1.440,00'], ['1,200.00', '1,440.00'], ['1200,0', '1440,0']]) { // inventé
    const l = refus(honoraires({ lignes: [`   Honoraires                                         ${m}`], ht: m, tva: '240,00', ttc: t }), R.montants); // inventé
    assert.deepEqual([l.ht, l.ttc], [null, null]);
  }
  refus(honoraires({ ttc: '0,00', ht: '0,00', tva: '0,00' }), R.montants);
  refus(tableau({ ttc: '' }), R.montants);
  assert.equal(refus(honoraires({ fin: ['                   Total H.T.                 99,00 €'] }), R.montants).ht, null); // inventé
  refus(tableau({ fin: ['                   Total EUR TTC                 241,00'] }), R.montants); // inventé
});

test('achats-7 : HT + TVA = TTC, taux', () => {
  refus(honoraires({ ttc: '121,00' }), R.somme); // inventé
  refus(tableau({ ttc: '241,00' }), R.somme); // inventé
  assert.equal(seul(honoraires({ tva: '19,00', ttc: '119,00' }), R.taux).tva, 1900); // inventé : la TVA imprimée reste
  seul(honoraires({ taux: '19,60', tva: '19,60', ttc: '119,60' }), R.taux); // inventé
  ok(honoraires({ taux: '5,50', tva: '5,50', ttc: '105,50' })); // inventé
  refus(honoraires({ apresBase: ['           10,00                  10,00 %                       1,00'] }), R.taux); // inventé
  refus(tableau({ lignesTva: ['       TVA 20 %           40,00', '       TVA 10 %           0,00'] }), R.taux); // inventé
  seul(tableau({ detail: ['TVA2                  20            200,00           190,00                  40,00'] }), R.taux); // inventé
  seul(tableau({ detail: ['TVA2                  20            200,00           200,00                  40,00', 'TVA3                  10            10,00           10,00                  1,00'] }), R.taux); // inventé
  for (const x of ['Autoliquidation', 'Reverse charge']) seul(honoraires({ fin: [x] }), R.taux);
  refus(honoraires({ fin: ['TVA non applicable, article 293 B du CGI'] }), R.taux, R.mention); // contredit aussi la mention d'encaissement
});

test('achats-8 : lignes : somme, quantité × prix, une seule ligne chiffrée au modèle tableau, colonnes remplies', () => {
  refus(honoraires({ lignes: ['   Honoraires                                         90,00'] }), R.lignes); // inventé
  assert.deepEqual(seul(tableau({ qte: '3,00' }), R.lignes).lignes, []);
  const deux = seul(tableau({ lignes: ['                 Mission A', 'Prestation       Juin                         1,00         Jours             100,00               20               100,00', '                 Mission B', 'Prestation       Juin                         1,00         Jours             100,00               20               100,00'] }), R.lignes); // inventé
  assert.deepEqual([deux.lignes, deux.ht], [[], 20000]);
  assert.deepEqual(seul(honoraires({ lignes: ['   Honoraires                           2,00         50,00         100,00'] }), R.lignes).lignes, []); // inventé
});

test('achats-9 : net à payer, acompte, autres papiers, devise, scan, modèles inconnus', () => {
  seul(honoraires({ net: 'A payer                        100,00 €' }), R.net); // inventé
  seul(honoraires({ acompte: '20,00 €' }), R.net); // inventé
  seul(honoraires({ fin: ['Facture d\'acompte'] }), R.net);
  seul(tableau({ fin: ['                   Net à payer                 100,00'] }), R.net); // inventé
  for (const x of ['Facture rectificative', 'Annule et remplace la facture 1', 'DUPLICATA', 'Pro forma', 'Devis accepté', 'Bon de commande 12']) assert.equal(seul(honoraires({ fin: [x] }), R.autre).ttc, 12000);
  for (const x of ['Montants en USD', '100 $', '£ 100', 'CHF']) seul(honoraires({ fin: [x] }), R.devise);
  assert.equal(seul(honoraires(), R.scan, { ocr: true }).ttc, 12000);
  for (const t of ['', 'Relance : Facture N° 00100001 du 05/09/2025, Facture N° 00100002, Net à payer 240,00 €', 'Invoice AB-1 Total $20.00', 'FACTURE N°12 Total TTC 10,00 €']) { // inventé
    const f = faitsFactureRecue({ texte: t, octetsSha: sha(t), nom: 'x', id: 'x', cfg: O });
    assert.deepEqual([f.aProuver, f.faits], [[R.modele], []]);
  }
  assert.throws(() => lireFactureRecue(honoraires(), { taux: E.taux }), /SIREN/);
});

test('achats-10 : mention sur la TVA gardée telle quelle', () => {
  const m = (x) => { const l = ok(honoraires({ mention: x })); return [l.mention, l.mentionImprimee]; };
  assert.deepEqual(m('Tva sur les encaissements / Prestation de services'), ['encaissements', 'Tva sur les encaissements / Prestation de services']);
  assert.deepEqual(m('TVA d\'après les débits'), ['debits', 'TVA d\'après les débits']);
  assert.deepEqual(m('Option pour le paiement de la taxe d’après les débits'), ['debits', 'Option pour le paiement de la taxe d’après les débits']);
  assert.deepEqual(m(''), ['aucune', null]);
  assert.equal(seul(honoraires({ fin: ['TVA sur les débits'] }), R.mention).mention, 'contradictoire');
  for (const x of ['Taxe exigible selon les débits', 'Régime des encaissements']) assert.equal(seul(honoraires({ mention: x }), R.mention).mention, 'inconnue');
});

test('achats-11 : faits acceptés par la base, relus à l\'identique, sans valeur déduite', async () => {
  const f = creerFaits(stockageMemoire());
  for (const [i, t] of [tableau(), honoraires({ lignes: ['   Honoraires : comptes clôturant au 31/12/2024                                      100,00'] }), avoir(), honoraires({ date: '31/02/2025', fourn: null })].entries()) { // inventé
    const r = faitsFactureRecue({ texte: t, octetsSha: sha(t), nom: `n${i}`, id: `i${i}`, cfg: O });
    await f.ajouter([r.doc, ...r.faits]);
    const l = lectureFactureRecue((await f.faitsDuDoc('facture-recue', r.doc[0])).reverse()), { aProuver, dateImprimee, ...lu } = lire(t);
    for (const k of Object.keys(lu)) assert.deepEqual(l[k], lu[k], k);
    assert.equal(r.doc[1].pages, 1);
  }
});

test('achats-12 : nom du fichier : contrôle seulement', () => {
  const lu = { numero: 'AB250001' };
  for (const n of ['2025-06-30 - Facture AB250001 - FCI.pdf', 'x Facture N° AB250001 y.pdf', '2025 - Facture Exemple AB250001.pdf', 'Avoir AB250001.pdf']) assert.deepEqual(nomFactureRecue(n, lu), []);
  for (const n of ['2025-06-30 - Facture AB250002 - FCI.pdf', 'papier.pdf']) assert.deepEqual(nomFactureRecue(n, lu), [R.nom]);
  assert.deepEqual(nomFactureRecue('papier.pdf', { numero: null }), []);
});

const doc = (t, nom = '2025-09-05 - x.pdf', raisons = []) => { const { aProuver, ...lu } = lire(t); return { x: { doc: sha(t + nom), nom, a_prouver: [...raisons, ...aProuver] }, lu }; };
test('achats-13 : ensemble : copie, n° en double, doublon possible, signaux', () => {
  const e = (...l) => ({ ...controlesEnsembleRecues(l, 2025), r: l.map((y) => y.x.a_prouver), s: l.map((y) => (y.x.signaux || []).map((z) => z.signal)), c: l.map((y) => !!y.x.copie) });
  let r = e(doc(honoraires(), 'a', ['douteuse']), doc(`${honoraires()}\n `, 'b')); // copie : la moins douteuse est gardée
  assert.deepEqual([r.c, r.copies.length, r.r[1]], [[true, false], 1, []]);
  r = e(doc(honoraires()), doc(honoraires({ date: '06/09/2025' }))); assert.deepEqual(r.r, [[R.double], [R.double]]);
  r = e(doc(honoraires()), doc(honoraires({ fourn: F1 }))); assert.deepEqual(r.r, [[], []]); // même n°, deux fournisseurs
  r = e(doc(honoraires()), doc(honoraires({ n: '00100002', date: '05/12/2025' }))); assert.deepEqual(r.r, [[], []]); // honoraires de chaque trimestre
  r = e(doc(honoraires()), doc(honoraires({ n: '00100002' }))); assert.deepEqual(r.r, [[R.doublon], [R.doublon]]);
  r = e(doc(honoraires({ date: '05/01/2026' }), '2026-01-06 - x.pdf')); assert.deepEqual([r.r, r.s], [[[]], [[S.nom, S.exercice]]]);
  const a = doc(avoir()), f1 = doc(honoraires()), f2 = doc(honoraires({ n: '00100002', date: '05/12/2025' }), '2025-12-05 - x.pdf');
  r = e(f1, f2, a); assert.deepEqual([r.r, r.s], [[[], [], [R.avoir]], [[S.avoir], [S.avoir], [S.nom].filter(() => false)]]);
  assert.equal(f1.x.signaux[0].doc, a.x.doc);
  assert.deepEqual(e(doc(tableau(), 'x')).s, [[]]);
});

// ---------- rangement commun ----------
const NOW = new Date('2026-12-24T00:00:00Z');
const banc = (faits = creerFaits(stockageMemoire())) => ({
  faits, async passer(l, { an = 2025, hors = [], entree = 'achats', textes = true, societe = () => ({ siren: SOC }), le = NOW } = {}) {
    return rangerDocuments('at', an, { documents: l.map(([id, , t]) => ({ id, empreinte: sha(t), ...(textes ? { texte: t } : {}) })) },
      { faits, societe, sansClassement: true, maintenant: le, lister: async () => ({ ok: true, fichiers: l.map(([id, nom]) => ({ id, nom })), horsMotif: hors.map((nom, i) => ({ id: `h${i}`, nom })) }), telecharger: async (_, id) => ({ empreinte: sha(/** @type {any} */ (l.find((x) => x[0] === id))[2]) }) }, 'FCI', entree);
  },
  jeu: async (an = 2025) => (await faits.jeuActif('documents-fci-achats', an)).valeur
});
const DEUX = [['a', '2025-06-30 - Facture AB250001 - FCI.pdf', tableau()], ['b', '2025-06-30 - Facture 00100001 - FCI.pdf', honoraires({ date: '30/06/2025' })]];

test('achats-14 : jeu complet, 2e passage sans lecture ni écriture, deux factures du même jour', async () => {
  const b = banc(), r = await b.passer(DEUX);
  assert.deepEqual([r.ok, r.documents, r.aProuver, r.complet], [true, 2, 0, true]);
  const j = await b.jeu();
  assert.deepEqual(j.docs.map((x) => [x.numero, x.a_prouver]).sort(), [['00100001', []], ['AB250001', []]]);
  assert.equal('incomplet' in j, false);
  const r2 = await b.passer(DEUX, { textes: false });
  assert.deepEqual([r2.deja, r2.lus, r2.ecrites, r2.aLire], [true, 0, 0, []]);
  const r3 = await b.passer(DEUX.slice(0, 1), { textes: false, le: new Date('2026-12-24T01:00:00Z') });
  assert.deepEqual([r3.documents, (await b.jeu()).docs.length], [1, 1]); // fichier retiré : ses faits ne comptent plus
  const r4 = await b.passer([DEUX[0], ['c', '2025-06-30 - Facture AB250001 - copie 2 - FCI.pdf', DEUX[0][2]]], { textes: false, le: new Date('2026-12-24T02:00:00Z') });
  assert.deepEqual([r4.documents, r4.doublons], [1, 1]); // même PDF rangé deux fois
});

test('achats-15 : dossier vide ou absent, facture au nom hors motif : jamais « complet » ; autre papier : listé seulement', async () => {
  let b = banc(), r = await b.passer([], { an: 2026 });
  assert.deepEqual([r.ok, r.documents, r.complet], [true, 0, false]);
  assert.match((await b.jeu(2026)).incomplet[0], /dossier vide ou absent/);
  b = banc(); r = await b.passer(DEUX, { hors: ['FACTURÉ sans numéro.pdf', 'Àvoir.pdf', 'relance.pdf'] });
  assert.deepEqual([r.complet, r.horsMotif], [false, 3]);
  assert.match((await b.jeu()).incomplet[0], /^2 fichier/);
  b = banc(); r = await b.passer(DEUX, { hors: ['relance.pdf'] });
  assert.deepEqual([r.complet, (await b.jeu()).hors_motif[0].raison], [true, E.raisonHorsMotif]);
  // les autres entrées ne changent pas : dossier vide sans réglage = comme avant
  assert.equal((await banc().passer([], { entree: 'ventes' })).complet, true);
});

test('achats-16 : fichier retiré puis remis sous un autre nom et un autre id : rangé, fiche d\'origine gardée', async () => {
  const b = banc(); await b.passer(DEUX);
  await b.passer([DEUX[1]], { textes: false, le: new Date('2026-12-24T01:00:00Z') });
  const remis = [DEUX[1], ['z', '2025-07-01 - Facture AB250001 - FCI.pdf', DEUX[0][2]]], le = new Date('2026-12-24T02:00:00Z');
  const q = await b.passer(remis, { textes: false, le });
  assert.deepEqual(q.aLire, [sha(DEUX[0][2])]);
  const r = await b.passer([['z', remis[1][1], remis[1][2]]], { le });
  assert.deepEqual([r.ok, r.aProuver], [true, 0]);
  const x = (await b.jeu()).docs[0];
  assert.deepEqual([x.nom, x.id, x.signaux.map((s) => s.signal)], [remis[1][1], 'z', [S.nom]]);
  assert.equal((await b.faits.lire([x.doc])).get(x.doc).nom, DEUX[0][1]);
});

test('achats-17 : SIREN absent de la fiche de la société : rien lu, rien écrit ; entrée et réglages', async () => {
  for (const societe of [() => null, () => ({})]) {
    const b = banc(), r = await b.passer(DEUX, { societe });
    assert.deepEqual([r.ok, r.erreur], [false, 'SIREN absent de la fiche de la société : rien écrit']);
    assert.equal(await b.faits.jeuActif('documents-fci-achats', 2025), null);
  }
  assert.match(String(chiffresSociete('fci').siren).replace(/\s/g, ''), /^\d{9}$/);
  const ids = entreesDe('FCI').map((x) => x.id);
  assert.ok(ids.indexOf('achats') === ids.indexOf('ventes') + 1 && ids.at(-1) !== 'achats'); // la dernière entrée range le classement
  assert.deepEqual([E.familles, E.couverture, E.dossier, E.siren], [[], 'aucune', '214 - Factures fournisseurs et frais/ACHATS {an}', 'societe']);
  const re = new RegExp(E.motif);
  for (const n of ['2025-06-30 - Facture AB250001 - FCI.pdf', '2025-09-05 - Facture 00100001 - copie 2 - FCI.pdf', 'X Facture N° 00100001 05_09_2025.pdf', '2026-09-05 - Facture Exemple 00100001.pdf', 'Avoir 00100009.pdf']) assert.ok(re.test(n), n);
  for (const n of ['Facture.pdf', 'Relance 00100001.pdf', 'Facture 00100001.docx', 'Facture 12.pdf']) assert.ok(!re.test(n), n);
  assert.equal(LECTEURS['facture-recue'].version, 'facture-recue-v2');
});

test('achats-18 : contrôles que seul un cas étroit montre', () => {
  assert.equal(refus(honoraires({ fourn: AUTRE, client: AUTRE }), R.fournisseur, R.destinataire).fournisseurTva, null); // même n° des deux côtés
  const faux = `FR${NOUS.slice(2, 4) === '01' ? '02' : '01'}${SOC}`;
  assert.equal(seul(honoraires({ client: faux }), R.destinataire).clientTva, null); // bon SIREN, clé fausse
  const ligne = (t, x = '20') => `Prestation       Juin                         1,00         Jours             ${t}               ${x}               ${t}`;
  seul(tableau({ lignes: [ligne('200,00'), ligne('0,00')] }), R.lignes); // inventé
  seul(tableau({ lignes: [ligne('200,00', '10')] }), R.lignes); // inventé
  const grand = { ht: '1 200,00', tva: '240,00', ttc: '1 440,00' }; // inventé
  assert.deepEqual(refus(honoraires({ ...grand, lignes: ['   Honoraires                                         1.200,00'] }), R.montants).lignes, []); // inventé
  seul(tableau({ detail: ['TVA2                  20            200,00           200,00                  40,00', 'Total                               200,00          200,00                  41,00'] }), R.taux); // inventé
  seul(honoraires({ lignes: ['   Honoraires : comptes clôturant au 31/02/2024                                      100,00'] }), R.lignes); // inventé
});

test('achats-19 : remarques de la relecture : chaque passage sans raison devient un refus', () => {
  for (const x of ['Note d\'avoir', 'Note de crédit', 'Avoir partiel']) { assert.equal(refus(honoraires({ titre: x }), R.avoir).etiquette, 'avoir'); refus(tableau({ plus: [x] }), R.avoir); }
  for (const q of ['2             50         100,00', '1                        100,00']) assert.deepEqual(seul(honoraires({ lignes: [`   Honoraires                           ${q}`] }), R.lignes).lignes, []); // inventé
  seul(honoraires({ date: '05/09/2025     Date : 06/09/2025' }), R.date); seul(honoraires({ fin: ['Date de facture : 06/09/2025'] }), R.date);
  seul(honoraires({ n: '00100001      Facture N° 00100002' }), R.numero);
  const l = ['                 Mission de conseil jour', 'Prestation       Période : Juin 2025                         2,00         Jours             100,00               20               200,00']; // inventé
  seul(tableau({ lignes: [l[0].slice(3), l[1]] }), R.lignes); // libellé à cheval sur la colonne
  seul(tableau({ lignes: [...l, 'Prestation       Autre mission                                5            Jours             100                  20               500'] }), R.lignes); // inventé
  for (const x of ['Pas d\'option pour le paiement de la taxe d\'après les débits', 'TVA sur les débits : non', 'Sans TVA sur les encaissements', 'TVA exigible au débit']) assert.equal(seul(honoraires({ mention: x }), R.mention).mention, 'inconnue', x);
  for (const x of ['Total à payer', 'Montant dû :', 'Net à régler', 'Reste à payer']) { seul(honoraires({ fin: [`      ${x}        100,00 €`] }), R.net); ok(honoraires({ fin: [`      ${x}        120,00 €`] })); } // inventé
  seul(honoraires({ fin: ['      Déjà réglé        20.00 €'] }), R.net); // inventé
  seul(honoraires({ fin: ['TVA intracommunautaire : BE0000000000'] }), R.fournisseur);
  ok(tableau({ plus: [`SIRET client : ${SOC}00011`] })); refus(tableau({ plus: ['SIRET client : 40000000600011'] }), R.destinataire);
  for (const x of ['Montants en CAD', '¥ 100']) seul(honoraires({ fin: [x] }), R.devise);
});

// ---------- lot achats-fci-lecture-2 ----------
test('achats-20 : mention sur la TVA niée, devant ou derrière, même coupée par un retour à la ligne ou une colonne ; absence d\'escompte sans effet', () => {
  const D = 'option pour le paiement de la taxe d\'après les débits', V = 'TVA sur les débits';
  for (const x of [`Nous n'avons pas exercé l'${D}`, `Nous n'avons pas exercé\n      l'${D}`, `Absence d'${D}`, `Renonciation à l'${D}`, `La société a renoncé à l'${D}`,
    `Nous n'avons pas opté pour la\n${V}`, `Nous n'avons pas opté pour la        ${V}`, `Pas d'option pour la ${V}`, `Sans option pour la ${V}`, `Aucune option pour la ${V}`, `Non soumis à la ${V}`, `Prestataire non assujetti à la ${V}`,
    `Nous n'accordons pas d'escompte et n'avons pas opté pour la ${V}`,
    ...[' (non)', ' : option non exercée', ' - non', ' :      Non', '\nNon applicable', ' :      NON', ' : pas d\'option', ' : aucune', ' : sans objet', ' : option refusée', ' : oui / non', ' (option non levée)', '. Pas d\'escompte. Non applicable'].map((y) => V + y)]) assert.equal(seul(honoraires({ mention: x }), R.mention).mention, 'inconnue', x);
  for (const x of ['Pas d\'escompte. TVA sur les encaissements', 'Le matériel n\'est pas repris. TVA sur les encaissements', 'Nous ne pratiquons pas d\'escompte\nTVA sur les encaissements', 'Nous n\'accordons pas d\'escompte, TVA sur les encaissements', 'Escompte : néant        TVA sur les encaissements', 'TVA sur les encaissements\nAucun escompte pour paiement anticipé'])
    for (const t of [honoraires({ mention: x }), tableau({ mention: x })]) assert.equal(ok(t).mention, 'encaissements', x);
});

test('achats-21 : libellé à cheval sur sa colonne, coupe sur une lettre ou sur une espace ; colonne Article remplie', () => {
  const chiffres = 'Prestation       Période : Juin 2025                         2,00         Jours             100,00               20               200,00'; // inventé
  for (const n of [1, 2, 4, 8, 9, 11, 12]) seul(tableau({ lignes: ['                 Mission de conseil jour'.slice(n), chiffres] }), R.lignes);
  seul(tableau({ lignes: ['Prestation longue Mission de conseil', chiffres] }), R.lignes);
  assert.equal(ok(tableau({ lignes: ['Prestation       Mission de conseil', chiffres] })).lignes[0].libelle, 'Mission de conseil Période : Juin 2025');
});

test('achats-22 : net à payer : autres étiquettes, valeur absente, règlement sans décimales ; phrases sans effet', () => {
  for (const x of ['Reste dû', 'Solde dû', 'SOLDE DÛ', 'Montant à payer', 'Montant à régler :', 'Solde restant dû', 'Montant restant dû', 'Net dû', 'Total dû', 'Reste à devoir', '- Reste dû TTC']) { seul(honoraires({ fin: [`      ${x}        100,00 €`] }), R.net); ok(honoraires({ fin: [`      ${x}        120,00 €`] })); } // inventé
  for (const x of ['Reste dû', 'Net à payer', 'Montant dû', 'Montant à payer', 'Déjà réglé', 'Avance versée']) seul(honoraires({ fin: [`      ${x}`, '                     120,00 €'] }), R.net); // inventé
  for (const x of ['Avance versée        20 €', 'Déjà réglé        120 €', 'Déjà réglé le 05/09/2025', 'Acompte      20 €', 'Avance du 01/09 : 20,00 €', 'dont avance déjà faite : 20,00 €', 'dont arrhes : 20,00 €', '- Avance versée 20 €', 'Règlement reçu        20,00 €', 'Arrhes        20 €']) seul(honoraires({ fin: [`      ${x}`] }), R.net); // inventé
  for (const x of ['Acompte de 30 % à la commande', 'Tout solde dû porte intérêt au taux légal', 'solde dû porte intérêt', 'Tout acompte versé reste acquis après 8 jours', 'Avoir un compte à jour facilite le règlement']) ok(honoraires({ fin: [x] }));
  for (const x of ['Montant à payer à réception de facture', 'Solde dû à réception', 'Avances et acomptes : art. L441-10', '      Avance']) ok(honoraires({ fin: [x] }));
});

test('achats-23 : avoirs au pluriel, n° étranger à points, couronnes, longues suites d\'espaces', () => {
  assert.equal(refus(honoraires({ titre: 'Avoirs' }), R.avoir).etiquette, 'avoir');
  seul(honoraires({ fin: ['TVA : BE 0000.000.000'] }), R.fournisseur);
  for (const x of ['Montants en SEK', '100 DKK', 'Couronnes danoises']) seul(honoraires({ fin: [x] }), R.devise);
  ok(honoraires({ fin: ['12 rue des Couronnes', 'TVA DE 05.09.2025'] }));
  const t0 = Date.now(), blanc = ' '.repeat(60000);
  ok(honoraires({ fin: [`${blanc}x`, ...Array(20000).fill(''), 'x', `x${blanc}x`] })); lire(tableau({ plus: [`${blanc}x`] }));
  assert.ok(Date.now() - t0 < 1000, `${Date.now() - t0} ms`);
});
