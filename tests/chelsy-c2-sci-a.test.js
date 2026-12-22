// Lot C2-SCI-A : comptes annuels d'une SCI dont l'entité est associée, lus par programme (compta/faits/comptes-sci.js), sorte
// « sci » du serveur (un dossier par SCI, chemin complet) et jeu « sci-<e> ». Textes inventés reprenant la mise en page
// pdftotext -layout des plaquettes réelles ; SIREN, noms et montants inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { lireComptesSci, arrondiEuro } from '../compta/faits/comptes-sci.js';
import { faitsPiece, jeuPieces } from '../compta/faits/pieces-entite.js';
import { rangerPiecesEntite, reglagesPiece } from '../api/_compta_faits_entite.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const CFG = JSON.parse(readFileSync(new URL('../config/journal-entites.json', import.meta.url), 'utf8'));
const E = '111111111', S = '222222222', AN = 2029;
const O = { an: AN, siren_entite: E, siren_sci: S };

/** plaquette inventée ; o modifie une partie */
function texte(o = {}) {
  const v = { n: '9 999,49', n1: '(1 000,51)', eN: '9 999', eN1: '(1 001)', tiN: '10 999', tiN1: '(1)', cap: '1 000', parts: '20', tot: '100', ...o }; // inventé
  const assoc = (/** @type {string} */ siren, /** @type {number} */ k, extra = '') => `                                                                                                    ASSOCIE n° ${k}
                3      N° SIREN                                          ${siren}
               13      Date d'entrée${extra === '13' ? '                         01/02/2029' : ''}
               14      Date de sortie
                       Nombre de parts détenues en pleine
               15      propriété dans la société immobilière au titre    ${v.parts}
                       de l'exercice clos
               16      Montant nominal des parts au
                       au titre de l'exercice clos             10,00
               17      Acquisition de parts de la société${extra === '17' ? '        5' : ''}
                       immobilière au titre de l'exercice clos
                       Cession de parts de la société
               18      immobilière au titre de l'exercice clos
               19      Immeuble(s) dont l'associé
                       à la jouissance gratuite
               20      Nbr de parts détenus en nue-propriété
               21      Nbr de parts détenus en usufruit${extra === '21' ? '        3' : ''}`;
  return [
    `SCI EXEMPLE                   Exercice clos le : ${o.clos || '31/12/2029'}`,
    `                                                                                     Etat exprimé en   euros        ${o.col || '31/12/2029          31/12/2028'}`,
    '                      Report à nouveau',
    `                      Résultat de l'exercice exprimé en centimes                                                          ${v.n}            ${v.n1}`,
    `SCI EXEMPLE                   Exercice clos le : ${o.clos2 || o.clos || '31/12/2029'}`,
    '                                                  Détail du Passif',
    `                                                          01/01/2029       12       01/01/2028       ${o.mois || '12'}`,
    '                          Etat exprimé en euros           31/12/2029       mois     31/12/2028       mois     Variations       %',
    `TOTAL I - Capitaux propres                                        ${v.tiN}     7,77         ${v.tiN1}    -3,33        11 111,11`, // inventé
    ` Capital S ocial ou individuel                                     ${v.cap}     0,13            ${o.capN1 || v.cap}     0,13`,
    `     CAPIT AL                                                      ${v.cap}     0,13            ${v.cap}     0,13`,
    ...(o.report ? ['     Report à nouveau                                              500     0,13              500     0,13'] : []),
    ...(o.autre ? ['     Subventions                                                   500     0,13              500     0,13'] : []),
    ` Résultat de l'exercice                                            ${v.eN}     6,66         ${v.eN1}    -2,22        10 101,01`, // inventé
    'TOTAL II - Autres fonds propres',
    ...(o.is ? [] : [' Fraternité                                                        DECLARATION DES SOCIETES IMMOBILIERES NON SOUMISES A                                               2029']),
    `                                                             N° SIRET                 ${o.siret || S}                        00016`,
    `               SOC19       Nombre total de parts de la société à l’ouverture de l’exercice clos déclaré                      ${o.t19 || v.tot}`,
    `               SOC20           Augmentation du nombre de parts au cours de l'exercice clos déclaré                           Nombre de parts en plus :${o.soc20 || ''}`,
    "               SOC21            Diminution du nombre de parts au cours de l'exercice clos déclaré                            Nombre de parts en moins :",
    `               SOC22       Nombre total de parts dans la société à la clôture de l'exercice clos déclaré                     ${v.tot}`,
    assoc('333333333', 1),
    ...(o.absent ? [] : [assoc(E, 2, o.mouv || '')]),
    ...(o.double ? [assoc(E, 3)] : []),
    ...(o.cite ? [`               22      Détenteur de l'usufruit                 N° SIREN ${E}`] : [])
  ].join('\n');
}

test('C2-SCI-A-1 : comptes lus : résultats N et N-1 (perte entre parenthèses), IR, parts, affectation lue', () => {
  const r = lireComptesSci(texte(), O);
  assert.deepEqual(r.refus, []);
  assert.equal(r.exercice, '2029-12-31');
  assert.equal(r.resultat_n, 999949); assert.equal(r.resultat_n1, -100051); // inventé
  assert.equal(r.ir, true); assert.equal(r.parts, 20); assert.equal(r.parts_total, 100);
  assert.equal(r.affectation_lue, true); assert.equal(r.raison_affectation, null);
  // bénéfice N-1
  const b = lireComptesSci(texte({ n1: '4 321,49', eN1: '4 321', tiN1: '5 321' }), O); // inventé
  assert.equal(b.resultat_n1, 432149); assert.equal(b.affectation_lue, true); // inventé
});

test('C2-SCI-A-2 : refus : clôture absente, autre exercice, deux clôtures différentes, colonnes non datées N/N-1, 12 mois absents', () => {
  assert.match(lireComptesSci(texte({ clos: '31/12/2028' }), O).refus.join(), /autre exercice/);
  assert.match(lireComptesSci(texte({ clos2: '30/06/2029' }), O).refus.join(), /différentes/);
  assert.match(lireComptesSci(texte({ col: '31/12/2028          31/12/2029' }), O).refus.join(), /colonnes/);
  assert.match(lireComptesSci(texte({ mois: '6' }), O).refus.join(), /12 mois/);
  assert.match(lireComptesSci(texte().replace(/Exercice clos le[^\n]*/g, ''), O).refus.join(), /clôture non imprimée/);
  const r = lireComptesSci(texte({ n1: '' }), O);
  assert.match(r.refus.join(), /deux montants/); assert.equal(r.resultat_n, null); assert.equal(r.resultat_n1, null);
});

test('C2-SCI-A-3 : résultat en centimes imprimé deux fois : identique accepté, différent refusé', () => {
  const t = texte();
  const ligne = t.split('\n').find((l) => /exprimé en centimes/.test(l));
  assert.deepEqual(lireComptesSci(`${t}\n${ligne}`, O).refus, []);
  assert.match(lireComptesSci(`${t}\n${ligne.replace('9 999,49', '9 999,48')}`, O).refus.join(), /deux fois différemment/); // inventé
});

test('C2-SCI-A-4 : régime : 2072 absente = ir faux (aucun refus) ; SIRET d\'une autre SCI refusé', () => {
  const r = lireComptesSci(texte({ is: true }), O);
  assert.equal(r.ir, false);
  assert.match(lireComptesSci(texte({ siret: '444444444' }), O).refus.join(), /SIRET/);
  assert.match(lireComptesSci(texte().replace(/N° SIRET[^\n]*/, ''), O).refus.join(), /SIRET de la SCI non imprimé/);
});

test('C2-SCI-A-5 : parts : entité absente, deux blocs, mouvement (13, 17, 21), SOC19 ≠ SOC22, SOC20 rempli, parts > total', () => {
  assert.match(lireComptesSci(texte({ absent: true }), O).refus.join(), /absente des associés/);
  assert.match(lireComptesSci(texte({ double: true }), O).refus.join(), /plusieurs blocs/);
  for (const m of ['13', '17', '21']) { const r = lireComptesSci(texte({ mouv: m }), O); assert.match(r.refus.join(), /entrée, sortie, acquisition/, m); assert.equal(r.parts, null); }
  assert.match(lireComptesSci(texte({ t19: '90' }), O).refus.join(), /mouvement du nombre total/);
  assert.match(lireComptesSci(texte({ soc20: ' 10' }), O).refus.join(), /mouvement du nombre total/);
  const r = lireComptesSci(texte({ parts: '200' }), O);
  assert.match(r.refus.join(), /supérieures au total/); assert.equal(r.parts, null);
});

test('C2-SCI-A-6 : affectation non lue : report à nouveau, capitaux ≠ capital + résultat, résultat du détail ≠ centimes', () => {
  const a = lireComptesSci(texte({ report: true }), O);
  assert.equal(a.affectation_lue, false); assert.match(String(a.raison_affectation), /report/);
  const b = lireComptesSci(texte({ tiN: '11 999' }), O);
  assert.equal(b.affectation_lue, false); assert.match(String(b.raison_affectation), /capital \+ résultat/);
  const c = lireComptesSci(texte({ eN1: '(1 002)', tiN1: '(2)' }), O);
  assert.equal(c.affectation_lue, false); assert.match(String(c.raison_affectation), /différent du résultat en centimes/);
  const d = lireComptesSci(texte().replace(/TOTAL II[^\n]*/, ''), O);
  assert.equal(d.affectation_lue, false); assert.match(String(d.raison_affectation), /non lus/);
  // aucun refus pour autant : les valeurs lues restent, la preuve de l'affectation manque
  assert.deepEqual(a.refus, []);
});

test('C2-SCI-A-7 : arrondi à l\'euro symétrique (demi-euro éloigné de zéro)', () => {
  assert.equal(arrondiEuro(150), 2); assert.equal(arrondiEuro(-150), -2); assert.equal(arrondiEuro(149), 1); assert.equal(arrondiEuro(-149), -1); assert.equal(arrondiEuro(0), 0);
});

test('C2-SCI-A-8 : réglage CHELSY sci : 3 SCI, chemins hors racine de l\'entité, ids = od.sci.liste, SIREN de l\'entité = config/chelsy.json', () => {
  const r = reglagesPiece('CHELSY', AN, 'sci', CFG);
  assert.ok(r && r.liste);
  assert.equal(r.liste.length, 3);
  assert.deepEqual(r.liste.map((x) => x.sci), CFG.entites.CHELSY.od.sci.liste.map((/** @type {any} */ x) => x.id));
  for (const x of r.liste) { assert.ok(!x.dossier.startsWith(CFG.pieces.CHELSY.racine)); assert.match(x.siren_sci, /^\d{9}$/); assert.ok(x.motif.test(`${AN} - ${x.motif.source.includes('Plaquette') ? 'Plaquette Fideliance' : 'Bilan'} - ${x.motif.source.match(/- (\w+)\\\.pdf/)[1]}.pdf`), x.motif.source); assert.ok(!x.motif.test(`${AN - 1} - Bilan - X.pdf`)); }
  const chelsy = JSON.parse(readFileSync(new URL('../config/chelsy.json', import.meta.url), 'utf8'));
  assert.equal(r.siren_entite, chelsy.identite.siren);
  // autres sortes inchangées
  const g = reglagesPiece('CHELSY', AN, 'gl', CFG);
  assert.ok(g && g.dossier && g.dossier.startsWith(CFG.pieces.CHELSY.racine) && !('liste' in g));
});

const REG = { dossier: null, motif: null, siren_entite: E, liste: [{ sci: 'sci-a', siren_sci: S, dossier: 'D/A', motif: /^2029 - Bilan - A\.pdf$/ }, { sci: 'sci-b', siren_sci: '555555555', dossier: 'D/B', motif: /^2029 - Bilan - B\.pdf$/ }] };
const pdfA = Buffer.from('%PDF A inventé'), pdfB = Buffer.from('%PDF B inventé'), pdfB2 = Buffer.from('%PDF B2 inventé');
const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex');

test('C2-SCI-A-9 : serveur : un dossier par SCI, id de la SCI sur chaque fait ; SCI sans comptes = à prouver ; puis déjà rangé', async () => {
  const faits = creerFaits(stockageMemoire());
  /** @type {string[]} */ const listes = [];
  const fichiers = { 'D/A': [{ nom: '2029 - Bilan - A.pdf', id: 'A1' }, { nom: '2028 - Bilan - A.pdf', id: 'A0' }], 'D/B': [{ nom: 'autre.pdf', id: 'B9' }] };
  const d = { faits, reglages: REG, lister: async (/** @type {string} */ _at, /** @type {'D/A' | 'D/B'} */ dos) => { listes.push(dos); return fichiers[dos]; }, telecharger: async (/** @type {string} */ _at, /** @type {string} */ id) => (id === 'A1' ? pdfA : pdfB), maintenant: new Date('2026-01-02T00:00:00Z') };
  const r1 = await rangerPiecesEntite('j', AN, 'CHELSY', 'sci', {}, d);
  assert.equal(r1.ok, true); assert.equal(r1.pieces, 1); assert.deepEqual(listes.sort(), ['D/A', 'D/B']);
  const r2 = await rangerPiecesEntite('j', AN, 'CHELSY', 'sci', { pieces: [{ id: 'A1', empreinte: sha(pdfA), texte: texte().replace(`SIRET                 ${S}`, `SIRET                 ${S}`) }] }, d);
  assert.equal(r2.ok, true); assert.equal(r2.aLire, undefined);
  const jeu = await faits.jeuActif('sci-chelsy', AN);
  assert.ok(jeu);
  assert.equal(jeu.valeur.sci.length, 1);
  assert.equal(jeu.valeur.sci[0].id, 'sci-a'); assert.equal(jeu.valeur.sci[0].affectation_lue, true); assert.equal(jeu.valeur.sci[0].parts, 20);
  assert.deepEqual(jeu.valeur.a_prouver, ['SCI sci-b : comptes annuels de l\'exercice non rangés']);
  const r3 = await rangerPiecesEntite('j', AN, 'CHELSY', 'sci', {}, d);
  assert.equal(r3.deja, true); assert.equal(r3.lus, 0);
});

test('C2-SCI-A-10 : jeu : deux comptes pour une SCI = à prouver ; pièce refusée = à prouver avec sa raison ; SCI non réglée signalée', () => {
  const p = (/** @type {string} */ id, /** @type {string} */ t, /** @type {string} */ e, sci = 'sci-a') => faitsPiece('sci', { texte: t, nom: `${id}.pdf`, id, empreinte: e, sci: { id: sci, an: AN, siren_entite: E, siren_sci: S } });
  const a1 = p('A1', texte(), sha(pdfA)), a2 = p('A2', texte(), sha(pdfB)), b = p('B1', texte({ siret: '444444444' }), sha(pdfB2), 'sci-b');
  const m = new Date('2026-01-02T00:00:00Z');
  const j1 = jeuPieces('sci', 'CHELSY', AN, [a1, a2], m, ['sci-a']).jeu[1];
  assert.deepEqual(j1.sci, []); assert.match(j1.a_prouver.join(), /plusieurs comptes annuels/);
  const j2 = jeuPieces('sci', 'CHELSY', AN, [b], m, ['sci-b']).jeu[1];
  assert.deepEqual(j2.sci, []); assert.match(j2.a_prouver.join(), /sci-b : .*SIRET/);
  const j3 = jeuPieces('sci', 'CHELSY', AN, [a1], m, ['sci-z']).jeu[1];
  assert.match(j3.a_prouver.join(), /SCI non réglée/); assert.match(j3.a_prouver.join(), /sci-z : comptes annuels de l'exercice non rangés/);
  assert.throws(() => faitsPiece('sci', { texte: texte(), nom: 'x.pdf', id: 'x', empreinte: sha(pdfA) }), /SCI de la pièce non réglée/);
});

test('C2-SCI-A-11 (relecture 1) : SIREN de l\'entité lu seulement dans l\'en-tête du bloc ; cité plus bas = absente', () => {
  const r = lireComptesSci(texte({ absent: true, cite: true }), O);
  assert.match(r.refus.join(), /absente des associés/); assert.equal(r.parts, null);
  assert.deepEqual(lireComptesSci(texte({ cite: true }), O).refus.filter((x) => /associé/.test(x)), []);
});

test('C2-SCI-A-12 (relecture 1) : affectation non lue : autre ligne, capital changé, TOTAL I N-1 incohérent, résultat N du détail ≠ centimes', () => {
  const raison = (/** @type {any} */ o) => { const r = lireComptesSci(texte(o), O); assert.equal(r.affectation_lue, false, JSON.stringify(o)); return String(r.raison_affectation); };
  assert.match(raison({ autre: true }), /autre ligne/);
  assert.match(raison({ capN1: '900', tiN1: '(101)' }), /capital \+ résultat/);
  assert.match(raison({ tiN1: '(2)' }), /capital \+ résultat/);
  assert.match(raison({ eN: '9 998', tiN: '10 998' }), /différent du résultat en centimes/);
  // valeurs imprimées gardées
  const ok = lireComptesSci(texte(), O);
  assert.deepEqual(ok.capitaux, { capitaux_n: 10999, capitaux_n1: -1, capital_n: 1000, capital_n1: 1000, resultat_detail_n: 9999, resultat_detail_n1: -1001 });
});

test('C2-SCI-A-13 (relecture 1) : parts illisibles ou collées à une colonne voisine = refus', () => {
  assert.match(lireComptesSci(texte({ parts: '' }), O).refus.join(), /illisibles|entrée, sortie/);
  assert.match(lireComptesSci(texte({ parts: '5    2' }), O).refus.join(), /illisibles|entrée, sortie/);
  assert.match(lireComptesSci(texte({ parts: '0' }), O).refus.join(), /illisibles/);
});

test('C2-SCI-A-14 (relecture 1) : serveur sci : id envoyé hors des dossiers des SCI = rien écrit', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = { faits, reglages: REG, lister: async (/** @type {string} */ _at, /** @type {string} */ dos) => (dos === 'D/A' ? [{ nom: '2029 - Bilan - A.pdf', id: 'A1' }] : []), telecharger: async () => pdfA, maintenant: new Date('2026-01-02T00:00:00Z') };
  const r = await rangerPiecesEntite('j', AN, 'CHELSY', 'sci', { pieces: [{ id: 'ZZ', empreinte: sha(pdfA), texte: texte() }] }, d);
  assert.equal(r.ok, false); assert.match(String(r.erreur), /hors du dossier/);
  assert.equal(await faits.jeuActif('sci-chelsy', AN), null);
});
