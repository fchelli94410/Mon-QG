// Lot A77g6a-1 (étape 77) : preuve de la recherche des dettes au 31/12 et pièces de l'année suivante dans les dettes (dettes-cloture-4).
// Cas de docs/lancements/LOT-A77g6a-1.json. Fichiers, vendeurs, comptes, dates et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rechercheDettes, rechercheDettesSur, dateDuNom, empreintesDeLaRecherche } from '../compta/preuves/recherche-dettes.js';
import { dettesCloture, VERSION_DETTES_CLOTURE } from '../compta/preuves/dettes-cloture.js';
import { lireSuite } from '../api/_compta_pieces_suivantes.js';

const AN = 2031, SEUIL = '2032-05-04', ANN = 'Racine/Compta/LMNP31/Bien', ANN2 = 'Racine/Compta/LMNP32/Bien', FIXE = 'Racine/Bien/Factures'; // inventé
const COMPTES = [{ id: 'cpt-a', debut: '2030-01-01', fin: null }]; // inventé
/** une ligne par mois de janvier à mai N+1 */
const BANQUE = (/** @type {string} */ c = 'cpt-a', jusqua = '2032-05-20') => ['01', '02', '03', '04', '05'].map((m) => ({ compte: c, date: `2032-${m}-10` })).concat([{ compte: c, date: jusqua }]);
const F = (/** @type {string} */ id, /** @type {any} */ x = {}) => ({ id, nom: `2031-06-01 - facture ${id}.pdf`, dossier: ANN, modifie: '2032-05-01T10:00:00Z', ...x });
const G = (/** @type {string} */ id, /** @type {any} */ x = {}) => ({ fichier: id, lu_le: '2032-05-10T10:00:00Z', empreinte: `e${id}`, pieces: [{ rang: 1, type: 'contrat', date: '2031-06-01' }], ...x });
/** lot A77g6a-4 : pièces passées au calcul tirées des fichiers rangés (même lecture), sauf celles que le test donne lui-même */
const tirees = (/** @type {any} */ r, /** @type {any[]} */ donnees) => (Array.isArray(r) ? r : []).flatMap((g) => (g && Array.isArray(g.pieces) ? g.pieces.filter((p) => p && typeof p === 'object' && !('cle' in p)).map((p) => ({ cle: `${g.fichier}#${p.rang}`, fichier: String(g.fichier), domaine: 'lmnp', ...p })) : []))
  .filter((p) => !(donnees || []).some((q) => q && q.cle === p.cle));
const LISTE = (/** @type {any[]} */ fs, maj = '2032-12-25T00:00:00Z') => ({ valeur: { fichiers: fs }, maj });
/** tout rangé, lisible, listes récentes : recherche close */
const base = (/** @type {any} */ x = {}) => ({ an: AN, maintenant: '2032-12-27T10:00:00Z', comptes: COMPTES, suivantes: BANQUE(),
  listes: { 2031: LISTE([F('f1')]), 2032: LISTE([F('f2', { dossier: ANN2, nom: '2032-01-03 - x.pdf' })]) }, ranges: { 2031: [G('f1')], 2032: [G('f2')] },
  pieces: [], piecesSuivantes: [], textes: new Map(), dossiers: { 2031: [ANN], 2032: [ANN2] }, lisible: (/** @type {string} */ n) => /\.(pdf|jpe?g|png)$/i.test(n),
  locataire: (/** @type {any} */ f) => /bail|identite/i.test(f.nom), ...x });
const R = (/** @type {any} */ x = {}) => { const b = base(x);
  return /** @type {any} */ (rechercheDettes({ ...b, ...(Array.isArray(b.pieces) && b.ranges ? { pieces: [...b.pieces, ...tirees(b.ranges[2031], b.pieces)] } : {}), ...(Array.isArray(b.piecesSuivantes) && b.ranges ? { piecesSuivantes: [...b.piecesSuivantes, ...tirees(b.ranges[2032], b.piecesSuivantes)] } : {}) })); };
const codes = (/** @type {any} */ r) => r.causes.map((/** @type {any} */ c) => c.code);
const avec = (/** @type {any} */ r, /** @type {string} */ c) => r.causes.find((/** @type {any} */ x) => x.code === c);
const P = (/** @type {string} */ k, /** @type {any} */ x = {}) => ({ cle: `${k}#1`, fichier: k, rang: 1, empreinte_fichier: `e${k}`, domaine: 'lmnp', type: 'facture', vendeur: 'Menages Dupin', date: '2032-01-15', montant: 4000, bien: 'bx', page: 1, montant_verifie: true, ...x }); // inventé
const TXT = (/** @type {string[]} */ es) => new Map(es.map((e) => [e, { texte: 'facture de janvier', complet: true }]));

test('A77g6a-1 : tout rangé et lisible, banque lue chaque mois, listes faites après le seuil et récentes : close', () => {
  const r = R();
  assert.deepEqual([r.close, r.causes, r.seuil, r.inventaire.a_ranger, r.banque['cpt-a'].lu_jusquau], [true, [], SEUIL, 0, '2032-05-20']);
  assert.ok(r.limites.length >= 8);
});

test('A77g6a-1 : papier non rangé du dossier de l\'exercice, quelle que soit sa date ; « Facture 2019-0045 » sans date en tête : à ranger', () => {
  for (const nom of ['2033-01-02 - scan.pdf', '2029-04 - vieux.pdf', 'Facture 2019-0045.pdf']) {
    const r = R({ listes: { 2031: LISTE([F('f1'), F('n', { nom })]), 2032: base().listes[2032] } });
    assert.equal(avec(r, 'fichiers-a-ranger').nombre, 1, nom); assert.deepEqual(avec(r, 'fichiers-a-ranger').cles, ['n']); assert.equal(r.close, false);
  }
  const r = R({ listes: { 2031: LISTE([F('f1'), F('n', { nom: 'Facture 2019-0045.pdf', dossier: FIXE })]), 2032: base().listes[2032] } });
  assert.equal(avec(r, 'fichiers-a-ranger').nombre, 1); assert.equal(dateDuNom('Facture 2019-0045.pdf'), null); assert.deepEqual(dateDuNom('2032-05 - x.pdf'), { du: '2032-05-01', au: '2032-05-31' });
});

test('A77g6a-1 : « AAAA-05 », « AAAA », « AAAA-12 » dans le dossier de l\'année suivante : à ranger ; daté après le seuil : limite, ne bloque pas ; avant l\'exercice : limite', () => {
  const fs = [F('a', { nom: '2032-05 - x.pdf', dossier: FIXE }), F('b', { nom: '2032 - x.pdf', dossier: FIXE }), F('c', { nom: '2031-12 - x.pdf', dossier: ANN2 })];
  assert.equal(avec(R({ listes: { 2031: LISTE([F('f1'), ...fs]), 2032: base().listes[2032] } }), 'fichiers-a-ranger').nombre, 3);
  const r = R({ listes: { 2031: base().listes[2031], 2032: LISTE([F('f2', { dossier: ANN2 }), F('d', { nom: '2032-06-01 - scan.pdf', dossier: ANN2 }), F('e', { nom: '2029-01 - x.pdf', dossier: FIXE })]) } });
  assert.equal(r.close, true); assert.equal(r.inventaire.apres_seuil, 1); assert.equal(r.inventaire.avant_exercice, 1); assert.ok(r.limites.some((/** @type {string} */ l) => /après le seuil.*: 1$/.test(l)));
});

test('A77g6a-1 : fichier présent dans la liste mais jamais rangé, tout le reste rangé : non close, 1 fichier ; même fichier dans les deux listes : compté une fois', () => {
  const n = F('n', { nom: '2031-03-01 - facture.pdf', dossier: FIXE });
  const r = R({ listes: { 2031: LISTE([F('f1'), n]), 2032: LISTE([F('f2', { dossier: ANN2 }), n]) } });
  assert.deepEqual([r.close, avec(r, 'fichiers-a-ranger').nombre, r.inventaire.fichiers], [false, 1, 3]);
});

test('A77g6a-1 : liste vieille de plus de 7 jours, absente, illisible, vide, sans dossier annuel, faite avant le seuil : non close, cause par liste', () => {
  assert.deepEqual(avec(R({ listes: { 2031: LISTE([F('f1')], '2032-12-10T00:00:00Z'), 2032: base().listes[2032] } }), 'liste-trop-vieille').detail, '2031 : 2032-12-10');
  assert.equal(R({ listes: { 2031: LISTE([F('f1')], '2032-12-20T12:00:00Z'), 2032: base().listes[2032] } }).close, true); // 7 jours : passe
  assert.ok(codes(R({ listes: { 2031: LISTE([F('f1')], '2032-12-19T12:00:00Z'), 2032: base().listes[2032] } })).includes('liste-trop-vieille')); // 8 jours : bloque
  const r = R({ listes: { 2031: null, 2032: { valeur: { fichiers: 'x' }, maj: 'x' } } });
  assert.deepEqual(codes(r).filter((c) => c.startsWith('liste')), ['liste-absente', 'liste-illisible']);
  assert.ok(codes(R({ listes: { 2031: LISTE([]), 2032: base().listes[2032] } })).includes('liste-vide'));
  assert.ok(codes(R({ listes: { 2031: LISTE([F('f1', { dossier: FIXE })]), 2032: base().listes[2032] } })).includes('liste-sans-dossier-annuel'));
  assert.equal(avec(R({ listes: { 2031: LISTE([F('f1')], '2032-04-30T00:00:00Z'), 2032: base().listes[2032] } }), 'liste-avant-seuil').detail, '2031 : 2032-04-30T00:00:00Z');
  assert.ok(codes(R({ listes: { 2031: base().listes[2031], 2032: LISTE([F('f2', { dossier: ANN2 })], 'pas une date') } })).includes('liste-illisible')); // lot A77g6a-4 (cas 47) : date de liste illisible
});

test('A77g6a-1 : rangé sans pièce au texte absent ou incomplet : illisible ; date de modification absente ou après le rangement : à relire ; sans pièce lisible : compté seulement', () => {
  for (const t of [null, { texte: 'x', complet: false }]) {
    const r = R({ ranges: { 2031: [G('f1', { pieces: [] })], 2032: base().ranges[2032] }, textes: new Map(t ? [['ef1', t]] : []) });
    assert.deepEqual([avec(r, 'fichiers-illisibles').nombre, r.inventaire.sans_piece], [1, 1]);
  }
  const ok = R({ ranges: { 2031: [G('f1', { pieces: [] })], 2032: base().ranges[2032] }, textes: new Map([['ef1', { texte: 'relevé de gérance', complet: true }]]) });
  assert.deepEqual([ok.close, ok.inventaire.sans_piece], [true, 1]);
  for (const f of [F('f1', { modifie: null }), F('f1', { modifie: '2032-06-01T00:00:00Z' })]) assert.deepEqual(avec(R({ listes: { 2031: LISTE([f]), 2032: base().listes[2032] } }), 'fichiers-a-relire').cles, ['f1']);
  assert.ok(codes(R({ ranges: { 2031: [G('f1', { lu_le: null })], 2032: base().ranges[2032] } })).includes('fichiers-a-relire'));
  // deux dates différentes dans les deux listes : la plus récente
  assert.ok(codes(R({ listes: { 2031: LISTE([F('f1')]), 2032: LISTE([F('f2', { dossier: ANN2 }), F('f1', { modifie: '2032-07-01T00:00:00Z' })]) } })).includes('fichiers-a-relire'));
});

test('A77g6a-1 : papier de locataire compté sans être nommé ; .csv et format non lu ignorés, comptés', () => {
  const r = R({ listes: { 2031: LISTE([F('f1'), F('l', { nom: 'bail signé.pdf' }), F('c', { nom: 'export.csv' })]), 2032: base().listes[2032] } });
  assert.deepEqual([r.close, r.inventaire.locataires, r.inventaire.formats_non_lus], [true, 1, 1]); assert.doesNotMatch(JSON.stringify(r), /bail/);
});

test('A77g6a-1 : banque : mois sans ligne, lue jusqu\'à la veille du seuil, jamais lue ; compte fermé avant le 31/12 ou ouvert après le seuil : non attendu ; fermé en mars : jusqu\'à mars', () => {
  const trou = BANQUE().filter((l) => !l.date.startsWith('2032-03'));
  assert.equal(avec(R({ suivantes: trou }), 'banque-mois-sans-ligne').detail, 'cpt-a : 2032-03');
  const r = R({ comptes: [...COMPTES, { id: 'cpt-b', debut: null, fin: null }, { id: 'cpt-c', debut: null, fin: '2031-11-30' }, { id: 'cpt-d', debut: '2032-06-01', fin: null }], suivantes: BANQUE('cpt-a', '2032-05-03').filter((l) => l.date < '2032-05-04') });
  assert.deepEqual(r.causes.filter((/** @type {any} */ c) => c.code === 'banque-lue-trop-tot').map((/** @type {any} */ c) => c.detail), ['cpt-a : 2032-05-03', 'cpt-b : aucune ligne']); assert.deepEqual(Object.keys(r.banque), ['cpt-a', 'cpt-b']);
  const ferme = R({ comptes: [{ id: 'cpt-e', debut: null, fin: '2032-03-15' }], suivantes: BANQUE('cpt-e').filter((l) => l.date <= '2032-03-15') });
  assert.equal(ferme.close, true); assert.equal(R({ suivantes: null }).causes[0].code, 'banque-non-lue');
});

test('A77g6a-1 : seuil après la fenêtre de lecture, ou pas encore passé (exercice en cours) : jamais close', () => {
  assert.ok(codes(R({ maintenant: '2032-03-01T00:00:00Z' })).includes('seuil-pas-passe'));
  assert.equal(avec(R({ fenetre: '04-30' }), 'seuil-apres-fenetre').detail, '2032-04-30'); assert.equal(R({ fenetre: '04-30' }).close, false); // réglage raccourci
  assert.equal(R({ fenetre: '05-04', suivantes: BANQUE('cpt-a', '2032-05-04') }).close, true); // fenêtre au jour du seuil : passe (lignes au-delà de la fenêtre ignorées, cas 54)
  assert.equal(rechercheDettesSur(null).causes[0].code, 'preuve-absente'); assert.equal(rechercheDettesSur(null).close, false);
});

test('A77g6a-1 : pièce de N+1 sans date, sans texte, texte incomplet, page inconnue : illisible avec sa cause et sa clé ; après le seuil ou type non suivi : hors', () => {
  const ps = [P('s1', { date: null }), P('s2'), P('s3'), P('s4', { fichier: 'm' }), P('s5', { fichier: 'm', cle: 'm#2', rang: 2, page: null, empreinte_fichier: 'es4' })];
  const textes = new Map([['es3', { texte: 'x', complet: false }], ['es4', { texte: 'a\fb', complet: true }]]);
  const r = R({ piecesSuivantes: ps, textes });
  const ill = r.causes.filter((/** @type {any} */ c) => c.code === 'pieces-illisibles').map((/** @type {any} */ c) => [c.detail, c.cles]);
  assert.deepEqual(ill.map((/** @type {any} */ x) => x[0]).sort(), ['date de la pièce non lue', 'période absente (page de la pièce inconnue dans un fichier à plusieurs pièces)', 'texte absent', 'texte incomplet'].sort());
  assert.equal(r.pieces.regardees, 4);
  const hors = R({ piecesSuivantes: [P('s6', { date: '2032-06-01' }), P('s7', { type: 'contrat' }), P('s8', { type: 'avoir', date: null })] });
  assert.equal(hors.close, true);
});

test('A77g6a-1 : même pièce sous N et N+1 comptée une fois ; même clé avec une autre pièce : clé en double entre années, non close', () => {
  const n = P('k', { date: '2032-01-02' });
  assert.equal(R({ pieces: [n], piecesSuivantes: [{ ...n }], textes: TXT(['ek']) }).pieces.regardees, 1);
  const r = R({ pieces: [n], piecesSuivantes: [{ ...n, montant: 9 }], textes: TXT(['ek']) });
  assert.deepEqual(avec(r, 'cle-en-double-entre-annees').cles, ['k#1']);
});

test('A77g6a-1 : vie privée : aucun nom de fichier ni de vendeur ; clés plafonnées à 50 avec le nombre en plus', () => {
  const fs = Array.from({ length: 60 }, (_, i) => F(`x${i}`, { nom: `Fournisseur Secret ${i}.pdf`, dossier: FIXE }));
  const r = R({ listes: { 2031: LISTE([F('f1'), ...fs]), 2032: base().listes[2032] }, piecesSuivantes: [P('s', { date: null })] });
  const a = avec(r, 'fichiers-a-ranger'); assert.deepEqual([a.nombre, a.cles.length, a.cles_en_plus], [60, 50, 10]);
  assert.doesNotMatch(JSON.stringify(r), /Secret|Dupin|Menages/);
});

test('A77g6a-1 : empreintes à lire : N+1 des types suivis jusqu\'au 31/12/N+1 et sans date, N après la clôture, fichiers rangés sans pièce', () => {
  const suite = { pieces: [P('a'), P('b', { date: '2033-01-02' }), P('c', { date: null }), P('d', { type: 'contrat' })], ranges: { 2031: [G('z', { pieces: [], empreinte: 'EZ' })] } };
  assert.deepEqual(empreintesDeLaRecherche(AN, [P('n', { date: '2032-02-01' }), P('o', { date: '2031-05-01' })], suite), ['ea', 'ec', 'en', 'ez']);
});

// ----- dettes-cloture-4 -----
const M = 40000, BIENS = [{ id: 'bx', nomCourt: 'Bx', type: 'bien' }];
const PD = (/** @type {string} */ k, /** @type {any} */ x = {}) => P(k, { date: '2031-12-30', montant: M, ...x });
const D = (/** @type {string} */ id, /** @type {string} */ date, /** @type {any} */ x = {}) => ({ id, compte: 'banque-a', date, montant: -M, libelle: 'VIR EMIS POUR: Menages Dupin dec', ...x });
const LOIN = D('z', '2032-03-20', { montant: -5, libelle: 'PAIN' });
const dettes = (/** @type {any[]} */ pieces, /** @type {any[] | null} */ suivantes, /** @type {any[]} */ apres = [D('L1', '2032-01-19')], /** @type {any} */ e = {}) => /** @type {any} */ (dettesCloture({ an: AN, fec: [], soldes: { 401: 0, 408: 0 }, journauxOuverture: ['AN'], pieces,
  liens: pieces.map((p) => ({ piece: p.cle, ligne: null })), lignes: [], suivantes: [...apres, LOIN], biens: BIENS, quotePart: [], immobilisations: [], textes: new Map(), banqueComplete: true, parts: {}, ...(suivantes ? { piecesSuivantes: suivantes } : {}), ...e }));

test('A77g6a-1 : dettes-cloture-4 sans pièces de N+1 : même dette qu\'avant ; version montée', () => {
  const r = dettes([PD('a')], null);
  assert.deepEqual([VERSION_DETTES_CLOTURE, r.dettes.map((/** @type {any} */ d) => d.cle), r.annee_suivante_non_lues], ['dettes-cloture-4', ['a#1'], 0]);
});

test('A77g6a-1 : facture de décembre ou appel de fonds de décembre rangé sous N+1 : à part « rangée sous l\'année suivante », jamais une dette ; sans date : jamais à part', () => {
  for (const q of [PD('s'), PD('s', { type: 'appel-fonds', date: '2031-12-05' })]) {
    const r = dettes([], [q]);
    assert.deepEqual([r.dettes, r.a_part.map((/** @type {any} */ x) => x.raisons)], [[], [["rangée sous l'année suivante, lien de paiement non vérifié"]]]);
  }
  assert.deepEqual(dettes([], [PD('s', { type: 'appel-fonds', date: '2031-06-05' })]).a_part, []);
  assert.deepEqual(dettes([], [PD('s', { date: null })]).a_part, []);
});

test('A77g6a-1 : abonnement : facture de janvier au même prix rangée sous N+1 : dette retirée, raison « récurrent » ; copie sans empreinte : récurrent aussi', () => {
  for (const q of [PD('j', { date: '2032-01-05' }), PD('j', { empreinte_fichier: undefined, date: '2031-12-30' })]) {
    const r = dettes([PD('a')], [q]);
    assert.equal(r.dettes.length, 0); assert.ok(r.a_part.find((/** @type {any} */ x) => x.cle === 'a#1').raisons.some((/** @type {string} */ y) => /récurrent/.test(y)));
  }
});

test('A77g6a-1 : même pièce sous N et N+1, ou même fichier copié sous un autre identifiant : une fois, la dette prouvée reste ; même clé autre pièce : jamais retirée en silence', () => {
  const a = PD('a');
  assert.equal(dettes([a], [{ ...a }]).dettes.length, 1);
  assert.equal(dettes([a], [{ ...a, cle: 'copie#1', fichier: 'copie' }]).dettes.length, 1);
  const r = dettes([a], [{ ...a, date: '2032-01-05', vendeur: 'Autre Nom' }]); assert.equal(r.dettes.length, 1);
});

test('A77g6a-1 : une pièce de N+1 ne crée jamais de dette : débit partagé par deux factures, l\'une dite « récurrent » par N+1 : l\'autre reste à part', () => {
  const deux = D('L1', '2032-01-19', { libelle: 'VIR EMIS POUR: Alphaco Gammaco dec' }), A = PD('a', { vendeur: 'Alphaco' }), B = PD('b', { vendeur: 'Gammaco' }); // inventé
  const r0 = dettes([A, B], null, [deux]), r1 = dettes([A, B], [PD('q', { vendeur: 'Alphaco', date: '2032-01-05' })], [deux]);
  assert.deepEqual([r0.dettes, r1.dettes], [[], []]);
  assert.ok(r1.a_part.find((/** @type {any} */ x) => x.cle === 'b#1').raisons.length > 0); assert.equal(r1.comptes[0].calcul, 0);
});

test('A77g6a-1 : pièce de N+1 qui imprime l\'exercice : citée dans annee_suivante ; sans texte : comptée dans annee_suivante_non_lues', () => {
  const q = P('t', { date: '2032-02-01', montant: 77 });
  assert.equal(dettes([], [q], [], { textes: new Map([['et', { texte: 'consommation 2031', complet: true }]]) }).annee_suivante.length, 1);
  const r = dettes([], [q], []); assert.deepEqual([r.annee_suivante, r.annee_suivante_non_lues], [[], 1]);
  const tard = P('u', { date: '2032-09-01', montant: 78 }); assert.equal(dettes([], [tard], []).annee_suivante_non_lues, 1); // datée après le seuil, sans texte : jamais oubliée
  // fichier de N+1 à deux pièces dont une double de N : la seconde, sans page, n'hérite jamais du texte entier du fichier
  const n1 = P('d', { cle: 'd#1', date: '2031-06-01', montant: 79 }), n2 = P('d', { cle: 'd#2', rang: 2, page: null, date: '2032-02-01', montant: 80 });
  const m = dettes([n1], [{ ...n1 }, n2], [], { textes: new Map([['ed', { texte: 'consommation 2031', complet: true }]]) });
  assert.deepEqual([m.annee_suivante.length, m.annee_suivante_non_lues], [0, 1]);
});

test('A77g6a-1 : lecteur : domaine lmnp seulement, fichiers rangés par préfixe, listes avec leur date ; base sans lecture par préfixe : fichiers rangés non lus', async () => {
  /** @type {Record<string, any>} */ const etat = { 'base-pieces-index:lmnp:2032': { ids: ['s'], nb: { s: 1 } }, 'base-pieces:lmnp:2032:s': G('s', { pieces: [{ rang: 1, type: 'facture', date: '2032-01-03' }] }), 'base-pieces:lmnp:2031:f': G('f'),
    'base-pieces:fci:2032:x': G('x', { pieces: [{ rang: 1 }] }), 'pieces-liste:lmnp:2031': { fichiers: [F('f')] } };
  const lus = /** @type {string[]} */ ([]);
  const depot = { etatLire: async (/** @type {string} */ c) => etat[c] ?? null, etatPrefixe: async (/** @type {string} */ p) => { lus.push(p); return Object.entries(etat).filter(([k]) => k.startsWith(p)).map(([, v]) => v); },
    etatLireMaj: async (/** @type {string} */ c) => (etat[c] ? { valeur: etat[c], maj: '2032-12-26T00:00:00Z' } : null) };
  const s = await lireSuite(depot, AN, { maintenant: () => new Date('2032-12-27T00:00:00Z') });
  assert.deepEqual(s.pieces.map((p) => [p.cle, p.domaine]), [['s#1', 'lmnp']]); assert.ok(!lus.some((p) => p.includes('fci')));
  assert.deepEqual([s.ranges['2031'].length, s.ranges['2032'].length, s.listes['2031'] && s.listes['2031'].maj, s.listes['2032'], s.maintenant], [1, 1, '2032-12-26T00:00:00Z', null, '2032-12-27T00:00:00.000Z']); // inventé
  assert.ok(s.dossiers['2031'].length > 0 && s.dossiers['2031'].every((d) => typeof d === 'string'));
  const sans = await lireSuite({ ...depot, etatPrefixe: undefined }, AN); assert.deepEqual([sans.ranges['2031'], sans.ranges['2032']], [null, null]);
  await assert.rejects(lireSuite({ ...depot, etatLireMaj: undefined }, AN));
});

test('A77g6a-1 : fin d\'année : recherche rangée à part ; lecteur absent = preuve absente ; lecteur ou textes de N+1 en panne : non close, dettes comme avant ; version dans les sources', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const e = { fx: null, an: AN, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: [PD('a')], liens: [{ piece: 'a#1', ligne: null }], lireTextes: async () => new Map(), lireSuivantes: async () => [D('L1', '2032-01-19'), LOIN] };
  const avant = await finLmnpBase(e);
  assert.equal(avant.recherche_dettes.causes[0].code, 'preuve-absente'); assert.ok(avant.sources.versions.includes('recherche-dettes-2'));
  const lu = { pieces: [PD('j', { date: '2032-01-05' })], ranges: base().ranges, listes: base().listes, dossiers: base().dossiers, lisible: base().lisible, locataire: base().locataire, maintenant: '2032-12-27T10:00:00Z', comptes: COMPTES };
  const ok = await finLmnpBase({ ...e, lireSuite: async () => lu });
  const rec = (/** @type {any} */ r) => r.dettes_cloture.a_part.find((/** @type {any} */ x) => x.cle === 'a#1').raisons.some((/** @type {string} */ y) => /récurrent/.test(y));
  assert.equal(ok.recherche_dettes.version, 'recherche-dettes-2'); assert.deepEqual([rec(avant), rec(ok)], [false, true]); // la facture de janvier rangée sous N+1 dit « récurrent »
  const panne = await finLmnpBase({ ...e, lireSuite: async () => { throw new Error('saturée'); } });
  assert.deepEqual([panne.recherche_dettes.close, panne.recherche_dettes.causes[0].code], [false, 'pieces-suivantes-non-lues']); assert.deepEqual(panne.dettes_cloture, avant.dettes_cloture);
  let n = 0; const textesN1 = await finLmnpBase({ ...e, lireSuite: async () => lu, lireTextes: async () => { n += 1; if (n > 1) throw new Error('saturée'); return new Map(); } });
  assert.equal(ok.recherche_dettes.pieces.regardees, 1); // la pièce de N+1 passe dans la recherche par le vrai chemin
  const ill = await finLmnpBase({ ...e, lireSuite: async () => ({ ...lu, pieces: [...lu.pieces, PD('k', { date: null })] }) });
  assert.equal(ill.recherche_dettes.close, false); assert.ok(avec(ill.recherche_dettes, 'pieces-illisibles').cles.includes('k#1'));
  const dbl = await finLmnpBase({ ...e, lireSuite: async () => ({ ...lu, pieces: [PD('a', { date: '2032-01-05', vendeur: 'Autre Nom' })] }) });
  assert.ok(codes(dbl.recherche_dettes).includes('cle-en-double-entre-annees')); assert.equal(dbl.recherche_dettes.close, false);
  const trop = await finLmnpBase({ ...e, lireSuite: async () => { throw new Error('etatPrefixe base-pieces:lmnp:2032: : plus de 50 000 lignes, lecture incomplète refusée'); } }); // inventé
  assert.deepEqual([trop.recherche_dettes.close, trop.recherche_dettes.causes[0].code], [false, 'pieces-suivantes-non-lues']); assert.deepEqual(trop.dettes_cloture, avant.dettes_cloture);
  // un texte de N déjà lu n'est jamais écrasé par une lecture vide de N+1 : la facture de N+1 qui imprime l'exercice reste citée
  const t1 = { ...lu, pieces: [PD('t', { date: '2032-02-01', montant: 77, empreinte_fichier: 'ea', rang: 2, cle: 't#2' })] };
  let k = 0; const vide = await finLmnpBase({ ...e, lireSuite: async () => t1, lireTextes: async (/** @type {string[]} */ es) => { k += 1; return new Map(es.map((x) => [x, k === 1 ? { texte: 'consommation 2031', complet: true } : undefined])); } });
  assert.equal(vide.dettes_cloture.annee_suivante.length, 1);
  assert.deepEqual(textesN1.dettes_cloture, avant.dettes_cloture); assert.equal(textesN1.recherche_dettes.close, false); assert.ok(textesN1.recherche_dettes.causes.some((/** @type {any} */ c) => c.code === 'pieces-suivantes-non-lues'));
});

// ----- lot A77g6a-3 (reprise de A77g6a-1 sur main, avis avant code aaaa0b37a0ccc70f9) -----
test('A77g6a-3 : sources de la liasse : version de la recherche, et jeux taxe et Abritel toujours dits (conflit avec d7-abritel résolu)', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const r = await finLmnpBase({ fx: null, an: AN, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: [], liens: [] });
  assert.ok(r.sources.versions.includes('recherche-dettes-2')); assert.ok('rapports_abritel' in r.sources && 'abritel_jeu' in r.sources);
});

test('A77g6a-3 : ticket de décembre rangé sous N+1 : à part, jamais écrit', () => {
  const r = dettes([], [PD('tk', { type: 'ticket' })]);
  assert.deepEqual([r.dettes, r.a_part.map((/** @type {any} */ x) => x.cle)], [[], ['tk#1']]);
});

test('A77g6a-3 : texte d\'une pièce de N venu seulement de la lecture de N+1 : jamais donné aux dettes', async () => {
  const { finLmnpBase } = await import('../compta/preuves/fin-lmnp.js');
  const lu = { pieces: [PD('j', { date: '2032-01-05', vendeur: 'Autre Nom', empreinte_fichier: 'ej' })], ranges: base().ranges, listes: base().listes, dossiers: base().dossiers, lisible: base().lisible, locataire: base().locataire, maintenant: '2032-12-27T10:00:00Z', comptes: COMPTES };
  const e = { fx: null, an: AN, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], pieces: [PD('a', { date: '2032-02-01', montant: 77 })], liens: [{ piece: 'a#1', ligne: null }], lireSuivantes: async () => [D('L1', '2032-01-19'), LOIN] };
  let k = 0; const lire = async (/** @type {string[]} */ es) => { k += 1; return new Map(es.map((x) => [x, k === 1 ? undefined : { texte: 'consommation 2031', complet: true }])); };
  const sans = await finLmnpBase({ ...e, lireTextes: async (/** @type {string[]} */ es) => new Map(es.map((x) => [x, undefined])) });
  const avec = await finLmnpBase({ ...e, lireTextes: lire, lireSuite: async () => lu });
  const de = (/** @type {any} */ r) => JSON.stringify([r.dettes_cloture.dettes, r.dettes_cloture.a_part.filter((/** @type {any} */ x) => x.cle === 'a#1'), r.dettes_cloture.annee_suivante.filter((/** @type {any} */ x) => x.cle === 'a#1')]);
  assert.equal(de(avec), de(sans));
});

test('A77g6a-3 : 401 jamais en plus : 600 tirages inventés, avec et sans les pièces de N+1, chaque dette gardée existait sans elles, même montant', () => {
  let graine = 7; const h = (/** @type {number} */ n) => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine % n; };
  const VEND = ['Alphaco', 'Gammaco', 'Deltaco'], MT = [M, M, 5000]; // inventé
  for (let t = 0; t < 600; t++) {
    const n = Array.from({ length: 1 + h(3) }, (_, i) => PD(`n${i}`, { vendeur: VEND[h(3)], montant: MT[h(3)], type: h(4) ? 'facture' : 'appel-fonds', date: ['2031-12-30', '2031-12-05', '2031-11-20'][h(3)] }));
    const s = Array.from({ length: h(4) }, (_, i) => { const c = n[h(n.length)];
      return [{ ...c }, { ...c, cle: `c${i}#1`, fichier: `c${i}` }, { ...c, date: '2032-01-05', vendeur: VEND[h(3)] }, PD(`s${i}`, { vendeur: VEND[h(3)], montant: MT[h(3)], date: ['2032-01-05', '2031-12-20', null][h(3)], empreinte_fichier: h(2) ? `es${i}` : undefined }), { ...c, rang: 1, empreinte_fichier: undefined }][h(5)]; });
    const deb = [D('L1', '2032-01-19', { libelle: `VIR EMIS POUR: ${VEND.slice(0, 1 + h(3)).join(' ')} dec`, montant: -MT[h(3)] })];
    const r0 = dettes(n, null, deb), r1 = dettes(n, s, deb), avant = new Map(r0.dettes.map((/** @type {any} */ d) => [d.cle, d]));
    for (const d of r1.dettes) { const a = avant.get(d.cle); assert.ok(a && a.montant >= d.montant && a.compte === d.compte, `tirage ${t} : ${d.cle} en plus`); }
    for (const c of r1.comptes) { const c0 = r0.comptes.find((/** @type {any} */ x) => x.compte === c.compte); assert.ok(c.calcul === null ? c0.calcul === null : c0.calcul !== null && c.calcul <= c0.calcul, `tirage ${t} : calcul ${c.compte}`); }
  }
});

test('A77g6a-3 : liste dont un fichier n\'a pas de nom ou de dossier en texte, fichier rangé sans tableau de pièces : illisible, jamais close (1re relecture de A77g6a-3)', () => {
  for (const x of [{ nom: null }, { nom: 12 }, { dossier: null }]) {
    const r = R({ listes: { 2031: LISTE([F('f1'), F('f9', x)]), 2032: base().listes[2032] } });
    assert.equal(r.close, false); assert.equal(avec(r, 'liste-illisible').detail, '2031');
  }
  const g = R({ ranges: { 2031: [G('f1', { pieces: 'x' })], 2032: [G('f2')] } });
  assert.equal(g.close, false); assert.equal(avec(g, 'cles-rangees-illisibles').detail, '2031');
});
