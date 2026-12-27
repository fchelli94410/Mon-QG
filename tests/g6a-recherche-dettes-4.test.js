// Lot A77g6a-4 (étape 77) : recherche des dettes au 31/12, entrées mal formées = jamais « close » (cas 39 à 67 de
// docs/lancements/LOT-A77g6a-4.json). Fichiers, vendeurs, comptes, dates et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rechercheDettes, rechercheDettesSur, dateDuNom, piecesSuivantesUtiles, TYPES_PIECE, DOMAINES, VERSION_RECHERCHE_DETTES } from '../compta/preuves/recherche-dettes.js';
import { dettesCloture } from '../compta/preuves/dettes-cloture.js';
import { TYPES_PIECE as TYPES_BASE } from '../api/_compta_base.js';
import { DOMAINES as DOMAINES_BASE } from '../api/_pieces_taux.js';
import { lireSuite } from '../api/_compta_pieces_suivantes.js';

const AN = 2031, ANN = 'Racine/Compta/LMNP31/Bien', ANN2 = 'Racine/Compta/LMNP32/Bien', FIXE = 'Racine/Bien/Factures'; // inventé
const COMPTES = [{ id: 'cpt-a', debut: '2030-01-01', fin: null }]; // inventé
const BANQUE = (/** @type {string} */ c = 'cpt-a') => ['01', '02', '03', '04', '05'].map((m) => ({ compte: c, date: `2032-${m}-10` })).concat([{ compte: c, date: '2032-05-20' }]);
const F = (/** @type {string} */ id, /** @type {any} */ x = {}) => ({ id, nom: `2031-06-01 - facture ${id}.pdf`, dossier: ANN, modifie: '2032-05-01T10:00:00Z', ...x });
const Q = (/** @type {any} */ x = {}) => ({ rang: 1, type: 'contrat', date: '2031-06-01', ...x });
const G = (/** @type {string} */ id, /** @type {any} */ x = {}) => ({ fichier: id, lu_le: '2032-05-10T10:00:00Z', empreinte: `e${id}`, pieces: [Q()], ...x });
const LISTE = (/** @type {any[]} */ fs, maj = '2032-12-25T00:00:00Z') => ({ valeur: { fichiers: fs }, maj });
const RELEVES = (/** @type {string} */ c = 'cpt-a', /** @type {any} */ x = {}) => ({ complet: false, comptes: [{ compte: c, chaine: true, debut_couvert: true, fin_couverte: false, releves: [{ au: '2032-01-31' }, { au: '2032-05-31' }], ...x }] });
/** pièces passées au calcul tirées des fichiers rangés (même lecture) */
const tirees = (/** @type {any} */ r) => (Array.isArray(r) ? r : []).flatMap((g) => (Array.isArray(g.pieces) ? g.pieces : []).filter((/** @type {any} */ p) => p && typeof p === 'object').map((/** @type {any} */ p) => ({ cle: `${g.fichier}#${p.rang}`, fichier: String(g.fichier), domaine: p.domaine || 'lmnp', ...p })));
const base = (/** @type {any} */ x = {}) => {
  const ranges = x.ranges || { 2031: [G('f1')], 2032: [G('f2')] };
  return { an: AN, maintenant: '2032-12-27T10:00:00Z', comptes: COMPTES, suivantes: BANQUE(), releves: RELEVES(),
    listes: { 2031: LISTE([F('f1')]), 2032: LISTE([F('f2', { dossier: ANN2, nom: '2032-01-03 - x.pdf' })]) }, ranges,
    pieces: tirees(ranges[2031]), piecesSuivantes: tirees(ranges[2032]), textes: new Map(), dossiers: { 2031: [ANN], 2032: [ANN2] }, lisible: (/** @type {string} */ n) => /\.(pdf|jpe?g|png)$/i.test(n),
    locataire: (/** @type {any} */ f) => /bail|identite/i.test(f.nom), ...x };
};
const R = (/** @type {any} */ x = {}) => /** @type {any} */ (rechercheDettes(base(x)));
const codes = (/** @type {any} */ r) => r.causes.map((/** @type {any} */ c) => c.code);
const avec = (/** @type {any} */ r, /** @type {string} */ c) => r.causes.find((/** @type {any} */ x) => x.code === c);
const P = (/** @type {string} */ k, /** @type {any} */ x = {}) => ({ cle: `${k}#1`, fichier: k, rang: 1, empreinte_fichier: `e${k}`, domaine: 'lmnp', type: 'facture', vendeur: 'Menages Dupin', date: '2032-01-15', montant: 4000, bien: 'bx', page: 1, montant_verifie: true, ...x }); // inventé
const rangesAvec = (/** @type {any} */ p2031, /** @type {any} */ p2032) => ({ 2031: [G('f1', p2031 ? { pieces: p2031 } : {})], 2032: [G('f2', p2032 ? { pieces: p2032 } : {})] });

test('A77g6a-4 : données propres (rangées, relevés enchaînés) : close ; version montée ; listes de types et domaines égales à celles de l\'appli', () => {
  const r = R();
  assert.deepEqual([r.close, r.causes, VERSION_RECHERCHE_DETTES], [true, [], 'recherche-dettes-2']);
  assert.deepEqual(TYPES_PIECE, TYPES_BASE); assert.deepEqual(DOMAINES, DOMAINES_BASE);
});

test('cas 39 : liste dont un fichier n\'a pas de nom, un nom vide, ou pas de dossier en texte : liste-illisible, non close', () => {
  for (const x of [{ nom: undefined }, { nom: '' }, { nom: '  ' }, { dossier: 3 }]) {
    const r = R({ listes: { 2031: LISTE([F('f1'), F('f9', x)]), 2032: base().listes[2032] } });
    assert.deepEqual([r.close, avec(r, 'liste-illisible') && avec(r, 'liste-illisible').detail], [false, '2031'], JSON.stringify(x));
  }
});

test('cas 40 : fichier rangé dont les pièces ne sont pas un tableau, une pièce pas un objet, type absent ou hors liste, domaine pas un texte : cles-rangees-illisibles', () => {
  for (const ps of ['x', [null], ['texte'], [Q({ type: undefined })], [Q({ type: 'facturette' })], [Q({ domaine: 4 })]]) {
    const r = R({ ranges: rangesAvec(ps, null) });
    assert.equal(r.close, false); assert.equal(avec(r, 'cles-rangees-illisibles').detail, '2031', JSON.stringify(ps));
  }
});

test('cas 41 : pièce d\'un fichier LMNP rangée avec un autre domaine : hors de la recherche, nombre dit dans les limites ; ne bloque pas', () => {
  const autre = DOMAINES.find((d) => d !== 'lmnp');
  const r = R({ ranges: rangesAvec(null, [Q(), Q({ rang: 2, type: 'facture', domaine: autre, date: '2032-02-01' })]) });
  assert.equal(r.close, true); assert.equal(r.pieces.regardees, 0); assert.ok(r.limites.some((/** @type {string} */ l) => /autre domaine.*: 1$/.test(l)));
});

test('cas 42 : pièces de N+1 de la période de types non cherchés : nombre par type dans les limites ; liste tirée de la config', () => {
  const r = R({ ranges: rangesAvec(null, [Q({ type: 'assurance', date: '2032-02-01' }), Q({ rang: 2, type: 'assurance', date: '2032-03-01' }), Q({ rang: 3, type: 'avoir', date: '2032-01-20' })]) });
  assert.equal(r.close, true);
  assert.ok(r.limites.some((/** @type {string} */ l) => /types non cherchés : assurance 2$/.test(l))); assert.ok(r.limites.some((/** @type {string} */ l) => /types non cherchés : avoir 1$/.test(l)));
  assert.ok(!r.limites.some((/** @type {string} */ l) => /assurance, avis d'impôt, contrat, avoir/.test(l)));
});

test('cas 43 : date du calcul illisible ou absente : non close, cause « date du calcul illisible »', () => {
  for (const m of [undefined, null, '', '27/12/2032', '2032-12-27', '1/5/2033', 'x']) {
    const r = R({ maintenant: m });
    assert.deepEqual([r.close, codes(r)], [false, ['date-calcul-illisible']], String(m));
  }
});

test('cas 44 : comptes suivis absents, sans identifiant texte, ou date mal écrite : non close, « comptes suivis illisibles »', () => {
  for (const cs of [[], null, [{ id: 3 }], [{ id: '' }], [{ id: 'cpt-a', debut: '2030-13-01' }], [{ id: 'cpt-a', fin: 'bientôt' }], [null]]) {
    const r = R({ comptes: cs });
    assert.equal(r.close, false); assert.ok(codes(r).includes('comptes-illisibles'), JSON.stringify(cs));
  }
});

test('cas 45 : copie d\'une facture de l\'exercice rangée deux fois sous l\'exercice : dettes identiques à celles sans la copie', () => {
  const M = 40000, a = P('a', { date: '2031-12-30', montant: M }), copie = { ...a, cle: 'b#1', fichier: 'b' }; // inventé
  const d = (/** @type {any[]} */ ps) => dettesCloture({ an: AN, fec: [], soldes: { 401: 0, 408: 0 }, journauxOuverture: ['AN'], pieces: ps, liens: ps.map((p) => ({ piece: p.cle, ligne: null })), lignes: [],
    suivantes: [{ id: 'L1', compte: 'banque-a', date: '2032-01-19', montant: -M, libelle: 'VIR EMIS POUR: Menages Dupin dec' }], biens: [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }], quotePart: [], immobilisations: [], textes: new Map(), banqueComplete: true, parts: {} });
  const seul = d([a]), deux = d([a, copie]);
  assert.ok(deux.dettes.length <= seul.dettes.length); assert.ok(deux.dettes.every((/** @type {any} */ x) => seul.dettes.some((/** @type {any} */ y) => y.cle === x.cle && y.montant >= x.montant)));
});

test('cas 46 : domaine absent = celui du préfixe ; pas texte, hors liste fermée (« Lmnp », espace, inconnu) : cles-rangees-illisibles', () => {
  assert.equal(R({ ranges: rangesAvec([Q()], null) }).close, true);
  for (const dom of ['Lmnp', 'lmnp ', 'inconnu', null]) {
    const r = R({ ranges: rangesAvec(null, [Q({ domaine: dom })]) });
    assert.equal(avec(r, 'cles-rangees-illisibles').detail, '2032', String(dom)); assert.equal(r.close, false);
  }
});

test('cas 47 : maj, lu_le ou date de modification hors ISO daté ou postérieure au calcul : liste-illisible ou à relire', () => {
  for (const maj of ['1/5/2032', '2032-12-25', '2032-12-28T00:00:00Z', '2032-02-30T00:00:00Z']) assert.equal(avec(R({ listes: { 2031: LISTE([F('f1')], maj), 2032: base().listes[2032] } }), 'liste-illisible').detail, '2031', maj);
  for (const lu of ['1/5/2032', '2032-12-29T00:00:00Z']) assert.deepEqual(avec(R({ ranges: { 2031: [G('f1', { lu_le: lu })], 2032: [G('f2')] } }), 'fichiers-a-relire').cles, ['f1'], lu);
  for (const m of ['5/1/2032', '2033-01-01T00:00:00Z']) assert.deepEqual(avec(R({ listes: { 2031: LISTE([F('f1', { modifie: m })]), 2032: base().listes[2032] } }), 'fichiers-a-relire').cles, ['f1'], m);
});

test('cas 48 : rang absent, non entier ou en double dans un même fichier rangé : cles-rangees-illisibles', () => {
  for (const ps of [[Q({ rang: undefined })], [Q({ rang: 1.5 })], [Q({ rang: '1' })], [Q(), Q()]]) assert.equal(avec(R({ ranges: rangesAvec(ps, null) }), 'cles-rangees-illisibles').detail, '2031', JSON.stringify(ps));
});

test('cas 49 : dossier annuel vide, pas un texte, ou aucun pour l\'année : non close, « dossiers annuels illisibles »', () => {
  for (const ds of [[''], [5], [], null, ['/']]) {
    const r = R({ dossiers: { 2031: ds, 2032: [ANN2] } });
    assert.equal(avec(r, 'dossiers-annuels-illisibles').detail, '2031', JSON.stringify(ds)); assert.equal(r.close, false);
  }
});

test('cas 50 : pièces de l\'exercice ou de l\'année suivante absentes ou pas en tableau : non close, « pièces de l\'année suivante non lues »', () => {
  for (const x of [{ pieces: null }, { pieces: 'x' }, { piecesSuivantes: undefined }, { piecesSuivantes: {} }]) {
    const r = R(x); assert.equal(r.close, false); assert.ok(codes(r).includes('pieces-suivantes-non-lues'), JSON.stringify(x));
  }
});

test('cas 51 : identifiant vide, ou même identifiant pour deux noms dans une liste : liste-illisible', () => {
  assert.equal(avec(R({ listes: { 2031: LISTE([F('f1'), F('')]), 2032: base().listes[2032] } }), 'liste-illisible').detail, '2031');
  assert.equal(avec(R({ listes: { 2031: LISTE([F('f1'), F('f1', { nom: 'autre.pdf' })]), 2032: base().listes[2032] } }), 'liste-illisible').detail, '2031');
});

test('cas 52 : garde-fou du 401 : une dette n\'est gardée avec N+1 que de même clé, même compte et montant égal ou plus petit que sans N+1', () => {
  const M = 40000, a = P('a', { date: '2031-12-30', montant: M }); // inventé
  const e = { an: AN, fec: [], soldes: { 401: 0, 408: 0 }, journauxOuverture: ['AN'], pieces: [a], liens: [{ piece: 'a#1', ligne: null }], lignes: [],
    suivantes: [{ id: 'L1', compte: 'banque-a', date: '2032-01-19', montant: -M, libelle: 'VIR EMIS POUR: Menages Dupin dec' }], biens: [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }], quotePart: [], immobilisations: [], textes: new Map(), banqueComplete: true, parts: {} };
  const sans = /** @type {any} */ (dettesCloture(e));
  for (const s of [[P('n', { date: '2032-02-10', vendeur: 'Autreco', montant: 7 })], [P('m', { date: '2031-12-29', vendeur: 'Autreco', montant: M })]]) { // inventé
    const r = /** @type {any} */ (dettesCloture({ ...e, piecesSuivantes: s }));
    for (const d of r.dettes) { const x = sans.dettes.find((/** @type {any} */ y) => y.cle === d.cle); assert.ok(x && x.compte === d.compte && d.montant <= x.montant); }
  }
});

test('cas 53 et 59 : réglages mal écrits (fenêtre, types, délais, an_min) ; exercice non entier : non close, cause dite', () => {
  for (const rg of [{ fenetre_banque: '5-31' }, { fenetre_banque: '02-30' }, { types_suivants: [] }, { types_suivants: ['facturette'] }, { liste_jours: '7' }, { liste_jours: 0 }, { cles_max: 1.5 }, { delai_facture: -1 }, { recul: null }, { an_min: 'x' }]) {
    const r = R({ reglages: rg }); assert.deepEqual([r.close, codes(r)], [false, ['reglages-illisibles']], JSON.stringify(rg));
  }
  for (const an of ['2031', 2031.5, NaN, null]) assert.deepEqual(codes(R({ an })), ['date-calcul-illisible'], String(an));
});

test('cas 54 : ligne de banque après la fenêtre ou à date illisible : ignorée pour le « lu jusqu\'au » ; mois sans autre ligne : bloque', () => {
  const ls = [...BANQUE().filter((l) => l.date < '2032-05-01'), { compte: 'cpt-a', date: '2032-06-02' }, { compte: 'cpt-a', date: '2032-05-40' }];
  const r = R({ suivantes: ls });
  assert.equal(r.banque['cpt-a'].lu_jusquau, '2032-04-10'); assert.ok(codes(r).includes('banque-lue-trop-tot')); assert.ok(codes(r).includes('banque-mois-sans-ligne'));
});

test('cas 55 : même fichier rangé sous N (lu avant sa modification, ou 0 pièce sans texte) et sous N+1 (à jour) : chaque rangement jugé à part', () => {
  const listes = { 2031: LISTE([F('f1', { modifie: '2032-05-08T00:00:00Z' })]), 2032: LISTE([F('f2', { dossier: ANN2 })]) };
  const vieux = R({ listes, ranges: { 2031: [G('f1', { lu_le: '2032-05-01T00:00:00Z' })], 2032: [G('f2'), G('f1', { lu_le: '2032-05-10T00:00:00Z' })] } });
  assert.deepEqual(avec(vieux, 'fichiers-a-relire').cles, ['f1']);
  const vide = R({ ranges: { 2031: [G('f1', { pieces: [] })], 2032: [G('f2'), G('f1')] } });
  assert.deepEqual(avec(vide, 'fichiers-illisibles').cles, ['f1']); assert.equal(vide.close, false);
});

test('cas 56 : même identifiant dans les deux listes avec un nom ou un dossier différent : bloque si une version bloque ; locataire si toutes', () => {
  const n1 = F('x', { nom: '2029-01 - vieux.pdf', dossier: FIXE }), n2 = F('x', { nom: '2031-11 - facture.pdf', dossier: FIXE });
  assert.deepEqual(avec(R({ listes: { 2031: LISTE([F('f1'), n1]), 2032: LISTE([F('f2', { dossier: ANN2 }), n2]) } }), 'fichiers-a-ranger').cles, ['x']);
  const d2 = F('x', { nom: '2029-01 - vieux.pdf', dossier: ANN });
  assert.deepEqual(avec(R({ listes: { 2031: LISTE([F('f1'), n1]), 2032: LISTE([F('f2', { dossier: ANN2 }), d2]) } }), 'fichiers-a-ranger').cles, ['x']);
  const loc = R({ listes: { 2031: LISTE([F('f1'), F('x', { nom: 'bail.pdf', dossier: FIXE })]), 2032: LISTE([F('f2', { dossier: ANN2 }), F('x', { nom: '2031-11 - facture.pdf', dossier: FIXE })]) } });
  assert.deepEqual(avec(loc, 'fichiers-a-ranger').cles, ['x']); assert.equal(loc.inventaire.locataires, 0);
  const csv = R({ listes: { 2031: LISTE([F('f1'), F('x', { nom: 'export.csv', dossier: FIXE })]), 2032: LISTE([F('f2', { dossier: ANN2 }), F('x', { nom: 'export.pdf', dossier: FIXE })]) } });
  assert.deepEqual(avec(csv, 'fichiers-a-ranger').cles, ['x']);
});

test('cas 57 : pièce rangée qui porte elle-même un champ cle, fichier, nom ou dossier : cles-rangees-illisibles', () => {
  for (const k of ['cle', 'fichier', 'nom', 'dossier']) assert.equal(avec(R({ ranges: rangesAvec([Q({ [k]: 'z' })], null) }), 'cles-rangees-illisibles').detail, '2031', k);
});

test('cas 58 : un dossier annuel (un par bien) sans aucun fichier dans la liste de son année : non close, dossier dit par son numéro', () => {
  const r = R({ dossiers: { 2031: [ANN, 'Racine/Compta/LMNP31/Autre'], 2032: [ANN2] } });
  assert.equal(avec(r, 'dossier-annuel-sans-fichier').detail, '2031 : dossier annuel n° 2'); assert.equal(r.close, false); assert.doesNotMatch(JSON.stringify(r.causes), /Autre/);
});

test('cas 60 : dossier annuel avec barre finale ou autre casse que la liste : vu dans son dossier annuel', () => {
  const r = R({ dossiers: { 2031: [`${ANN.toUpperCase()}/`], 2032: [`${ANN2}//`] } });
  assert.equal(r.close, true);
  const n = R({ dossiers: { 2031: [`${ANN.toLowerCase()}/`], 2032: [ANN2] }, listes: { 2031: LISTE([F('f1'), F('z', { nom: '2029-01 - x.pdf' })]), 2032: base().listes[2032] } });
  assert.deepEqual(avec(n, 'fichiers-a-ranger').cles, ['z']);
});

test('cas 61 : fichier rangé dont les pièces manquent au calcul ou n\'y sont pas en même nombre : « rangement changé pendant le calcul »', () => {
  const b = base();
  for (const x of [{ pieces: [] }, { piecesSuivantes: [] }, { pieces: [...b.pieces, { ...b.pieces[0], cle: 'f1#2', rang: 2 }] }]) {
    const r = R(x); assert.equal(r.close, false); assert.ok(codes(r).includes('rangement-change-pendant-calcul'), JSON.stringify(Object.keys(x)));
  }
  const ranges = { 2031: [G('f1'), G('g', { pieces: [Q({ type: 'facture', date: '2031-12-02' })] })], 2032: [G('f2')] };
  const r = R({ ranges, pieces: tirees([G('f1')]), listes: { 2031: LISTE([F('f1'), F('g', { nom: '2031-12 - g.pdf' })]), 2032: base().listes[2032] } });
  assert.deepEqual(avec(r, 'rangement-change-pendant-calcul').cles, ['g']);
});

test('cas 62 : même fichier (empreinte, rang) sous un autre identifiant avec une pièce différente : cles-rangees-illisibles, jamais retiré sans le dire', () => {
  const n = P('a', { date: '2031-12-20' }), q = { ...n, cle: 'b#1', fichier: 'b', date: '2032-02-10' };
  const u = piecesSuivantesUtiles([n], [q]); assert.deepEqual([u.gardees, u.doubles, u.copies.map((p) => p.cle)], [[], [], ['b#1']]);
  assert.deepEqual(piecesSuivantesUtiles([n], [{ ...n, cle: 'b#1', fichier: 'b' }]).copies, []); // copie identique : retirée sans bruit
  const r = R({ pieces: [...base().pieces, n], piecesSuivantes: [...base().piecesSuivantes, q] });
  assert.ok(r.causes.some((/** @type {any} */ c) => c.code === 'cles-rangees-illisibles' && (c.cles || []).includes('b#1'))); assert.equal(r.close, false);
});

test('cas 63 : fichier mixte : nombre de pièces compté sur toutes ses pièces rangées, tous domaines ; jamais le texte entier', () => {
  const autre = DOMAINES.find((d) => d !== 'lmnp');
  const ranges = { 2031: [G('f1')], 2032: [G('f2'), G('m', { empreinte: 'em', pieces: [Q({ type: 'facture', date: '2032-02-01', page: null }), Q({ rang: 2, domaine: autre })] })] };
  const ps = tirees(ranges[2032]).map((p) => (p.fichier === 'm' ? { ...p, empreinte_fichier: 'em' } : p));
  const r = R({ ranges, piecesSuivantes: ps, textes: new Map([['em', { texte: 'une page', complet: true }]]), listes: { 2031: base().listes[2031], 2032: LISTE([F('f2', { dossier: ANN2 }), F('m', { dossier: ANN2 })]) } });
  assert.equal(r.pieces.regardees, 1); assert.ok(avec(r, 'pieces-illisibles')); assert.match(avec(r, 'pieces-illisibles').detail, /période absente|page/);
});

test('cas 64 : facture de l\'exercice ou appel de fonds de décembre rangé sous N+1 : mis à part, la recherche reste close', () => {
  const ranges = { 2031: [G('f1')], 2032: [G('f2'), G('d', { pieces: [Q({ type: 'facture', date: '2031-12-20' }), Q({ rang: 2, type: 'appel-fonds', date: '2031-12-05' })] })] };
  const r = R({ ranges, listes: { 2031: base().listes[2031], 2032: LISTE([F('f2', { dossier: ANN2 }), F('d', { dossier: ANN2 })]) } });
  assert.equal(r.close, true);
});

test('cas 65 : pièce de N datée après le seuil : ni regardée ni comptée ; nombre dans les limites', () => {
  const ranges = { 2031: [G('f1', { pieces: [Q({ type: 'facture', date: '2032-07-01' })] })], 2032: [G('f2')] };
  const r = R({ ranges });
  assert.deepEqual([r.close, r.pieces.regardees], [true, 0]); assert.ok(r.limites.some((/** @type {string} */ l) => /après le seuil, ni regardées.*: 1$/.test(l)));
});

test('cas 66 : nom commençant par un numéro à 4 chiffres hors des années plausibles : sans date, bloque (dossier fixe et dossier annuel de N+1)', () => {
  assert.equal(dateDuNom('0045.pdf', { min: 1990, max: 2032 }), null); assert.equal(dateDuNom('1234 - Facture plombier.pdf', { min: 1990, max: 2032 }), null);
  assert.deepEqual(dateDuNom('2019-0045 Facture.pdf', { min: 1990, max: 2032 }), { du: '2019-01-01', au: '2019-12-31' });
  for (const dossier of [FIXE, ANN2]) for (const nom of ['0045.pdf', '1234 - Facture plombier.pdf', '2099-01 - x.pdf']) {
    const r = R({ listes: { 2031: base().listes[2031], 2032: LISTE([F('f2', { dossier: ANN2 }), F('z', { nom, dossier })]) } });
    assert.deepEqual(avec(r, 'fichiers-a-ranger').cles, ['z'], `${dossier} ${nom}`);
  }
  // borne du réglage an_min (1990), écrite en clair : 1990 est une année, 1989 n'en est pas une
  const borne = (/** @type {string} */ nom) => R({ listes: { 2031: base().listes[2031], 2032: LISTE([F('f2', { dossier: ANN2 }), F('z', { nom, dossier: FIXE })]) } });
  assert.deepEqual([borne('1990-06 - x.pdf').close, borne('1989-06 - x.pdf').close], [true, false]);
});

test('cas 67 : relevés décalés, celui à cheval sur deux mois manque : non close, « banque-releve-manquant » avec le compte ; jeu absent : idem ; jamais complet exigé', () => {
  assert.equal(R({ releves: RELEVES('cpt-a', { chaine: false }) }).causes[0].code, 'banque-releve-manquant');
  assert.equal(avec(R({ releves: RELEVES('cpt-a', { releves: [{ au: '2032-03-14' }] }) }), 'banque-releve-manquant').detail, 'cpt-a');
  assert.equal(avec(R({ releves: RELEVES('cpt-a', { debut_couvert: false }) }), 'banque-releve-manquant').detail, 'cpt-a');
  assert.ok(codes(R({ releves: null })).includes('banque-releve-manquant'));
  assert.ok(codes(R({ releves: RELEVES('cpt-z') })).includes('banque-releve-manquant'));
  assert.equal(R({ releves: { ...RELEVES(), complet: false } }).close, true);
  assert.equal(rechercheDettesSur({ ...base(), releves: undefined }).causes.some((/** @type {any} */ c) => c.code === 'banque-releve-manquant'), true); // vrai chemin : jamais sauté
});

test('cas 67 : lecteur : jeu des relevés de l\'année suivante lu par les faits ; base sans faits : null', async () => {
  /** @type {Record<string, any>} */ const etat = { 'pieces-liste:lmnp:2031': { fichiers: [] } };
  const vus = /** @type {any[]} */ ([]);
  const depot = { etatLire: async (/** @type {string} */ c) => etat[c] ?? null, etatPrefixe: async () => [], etatLireMaj: async (/** @type {string} */ c) => (etat[c] ? { valeur: etat[c], maj: '2032-12-26T00:00:00Z' } : null),
    faits: { jeuActif: async (/** @type {string} */ r, /** @type {number} */ a) => { vus.push([r, a]); return r === 'releves' ? { cle: 'k', valeur: RELEVES() } : null; } } };
  const s = await lireSuite(depot, AN);
  assert.deepEqual(s.releves, RELEVES()); assert.ok(vus.some(([r, a]) => r === 'releves' && a === AN + 1));
  const sans = await lireSuite({ ...depot, faits: undefined }, AN); assert.equal(sans.releves, null);
});
