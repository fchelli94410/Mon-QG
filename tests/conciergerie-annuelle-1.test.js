// Lot conciergerie-annuelle-1 (28/12/2026) : facture annuelle d'une conciergerie qui encaisse les loyers et retient ses honoraires.
// Règle : config/decisions-compta.json › lmnp-facture-conciergerie-annuelle. Cas : docs/lancements/LOT-conciergerie-annuelle-1.json.
// Tous les montants, noms et dates sont inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresConciergerie, piecesConciergerie, JEUX_CONCIERGERIE, VERSION_CONCIERGERIE } from '../compta/preuves/journal-conciergerie.js';
import { restesIntermediaires, NON_CALCULEES, VERSION_PLATEFORMES } from '../compta/preuves/journal-plateformes.js';

const req = createRequire(import.meta.url), CFG = req('../config/journal-entites.json').lmnp, CP = CFG.comptes_pieces, SRC = req('../config/intermediaires.json').sources;
const ID = 'conciergerie-arles', CL = 'cleerz-courbevoie', AN = 2031, C467 = CFG.intermediaires[ID], CL467 = CFG.intermediaires[CL];
const sha = (n) => String(n).repeat(64).slice(0, 64), doc = (n) => `doc:${sha(n)}:conciergerie-v2`, docCl = (n) => `doc:${sha(n)}:cleerz-v1`;
const facture = (n, x = {}) => ({ doc: doc(n), faits: [], bien: 'arles', periode: String(AN), date: `${AN}-12-31`, montants: { ttc: 4400, percu: 77777 }, montant: 77777, ...x }); // inventé
const fCl = (n, mois, ttc) => ({ doc: docCl(n), faits: [], bien: 'courbevoie', periode: `${AN}-${mois}`, date: `${AN}-${mois}-28`, montants: { ttc, commission: 10, encaisse: 99999 }, montant: 99999 }); // inventé
const ligne = (rang, libelle, date, montant, x = {}) => [{ compte: 'BA', releve: 'r', rang, libelle, date, montant }, { id: `BA|r|${rang}`, date, montant, type: 'intermediaire', statut: 'a-classer', regle: null, pcg: null, bien: null, ...x }];
const BIENS = [{ id: 'arles', nom: 'Arles', type: 'bien' }, { id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }];
function base(o = {}) {
  const lignes = o.lignes || [facture(1)], b = o.banque || [];
  const valeur = { version_code: 'conciergerie-v2', lignes, docs: lignes.map((l, i) => ({ id: `a${i + 1}`, doc: l.doc })), a_prouver: [], ...o.jeu };
  const jeux = { [ID]: o.sansJeu ? null : { cle: 'k', valeur }, [CL]: o.cleerz ? { cle: 'c', valeur: { version_code: 'cleerz-v1', lignes: o.cleerz, docs: o.cleerz.map((l, i) => ({ id: `c${i + 1}`, doc: l.doc })), a_prouver: [] } } : null };
  return { an: AN, comptes: { [ID]: C467, [CL]: CL467 }, comptesPieces: CP, biensConnus: BIENS, biensQuotePart: [], jeux, od: [], classement: b.map((x) => x[1]), banque: b.map((x) => x[0]), pieces: o.pieces || [], piecesReliees: o.reliees || [], ouvertures: o.ouvertures || [], ...o.e };
}
const faire = (o) => { const r = ecrituresConciergerie(base(o)); assert.equal(r.erreur, undefined); const f = r.familles.find((x) => x.famille === ID); return { r, f, od: r.od.filter((x) => x.source.includes(sha(1).slice(0, 8)) || x.source.includes(':conciergerie-v2')), raison: (n) => (r.ecartees.find((x) => x.source === doc(n)) || {}).raison }; };

test('réglage : la conciergerie annuelle a son propre compte 467, différent de ceux des autres intermédiaires', () => {
  assert.match(String(C467), /^467\d{3}$/); assert.equal(Object.values(CFG.intermediaires).filter((c) => c === C467).length, 1);
  assert.ok(JEUX_CONCIERGERIE.includes(ID) && JEUX_CONCIERGERIE.includes(CL));
  assert.ok(SRC.find((s) => s.id === ID).faits.frequence === 'annuelle');
});

test('facture annuelle de l\'exercice : 622 au TTC contre le 467 de la conciergerie au 31/12, à prouver ; perçu jamais écrit', () => {
  const { r, f, od } = faire(); assert.equal(od.length, 1);
  const [a] = od; assert.deepEqual([a.date, a.source, a.statut], [`${AN}-12-31`, `conciergerie|${AN}|${doc(1)}`, 'a-prouver']);
  assert.deepEqual(a.lignes.map((x) => [x.compte, x.debit, x.credit, x.statut]), [['622620', 4400, 0, 'a-prouver'], [C467, 0, 4400, 'a-prouver']]); // inventé
  const raison = a.lignes[0].raison;
  for (const re of [/compensation non prouvée/, /net reversé à l'exploitant : à prouver/, /commissions des plateformes peut-être comprises/, /année imprimée/, /contenu de la facture non lu/]) assert.match(raison, re);
  assert.doesNotMatch(raison, /401\) à établir|mois lu dans le nom du fichier/);
  assert.doesNotMatch(JSON.stringify(r.od), /77777|"70|"108/); // inventé
  assert.equal(f.etat, 'incomplete'); assert.ok(f.raisons.some((x) => /compensation non prouvée/.test(x)));
  assert.deepEqual(f.factures_sans_paiement, []); assert.equal(f.ecrites, 1);
});

test('reste du 467 de la conciergerie annuelle : attendu null avec la cause des flux non prouvés, jamais égal', () => {
  const { f } = faire(); assert.equal(f.attendu, null); assert.ok(f.causes.some((x) => /flux|net reversé non prouvés/.test(x)));
  const [x] = restesIntermediaires({ [ID]: C467 }, { [C467]: { solde: -4400 } }, [f]); assert.deepEqual([x.attendu, x.egal], [null, null]); assert.ok(x.causes.length > 0); // inventé
});

test('dates : émission après la clôture = 408 listée ; année imprimée autre ; émission avant le 1er janvier ; deux factures de l\'année ; total nul', () => {
  for (const [l, re] of [[facture(1, { date: `${AN + 1}-01-15` }), /408/], [facture(1, { periode: String(AN - 1) }), /année facturée illisible ou hors de l'exercice/], [facture(1, { date: `${AN - 1}-12-31` }), /date de la facture illisible ou avant/], [facture(1, { montants: { ttc: 0, percu: 5 } }), /total absent/], [facture(1, { montants: { ttc: null, percu: 5 } }), /total absent/]]) {
    const { f, od, raison } = faire({ lignes: [l] }); assert.equal(od.length, 0); assert.match(raison(1), re); assert.equal(f.etat, 'incomplete');
  }
  const deux = faire({ lignes: [facture(1), facture(2)] }); assert.equal(deux.od.length, 0); assert.match(deux.raison(1), /plusieurs factures pour l'année : à trancher/); assert.match(deux.raison(2), /plusieurs factures pour l'année/);
});

test('jeu absent : famille absente, rien écrit ; jeu illisible ou autre version : refusée ; compte absent du réglage : refusée', () => {
  const a = faire({ sansJeu: true }); assert.equal(a.f.etat, 'absente'); assert.equal(a.od.length, 0);
  assert.equal(faire({ jeu: { version_code: 'autre' } }).f.etat, 'refusee'); assert.equal(faire({ jeu: { lignes: null } }).f.etat, 'refusee');
  const sans = faire({ e: { comptes: { [CL]: CL467 } } }); assert.equal(sans.f.etat, 'refusee'); assert.match(sans.f.raisons[0], /compte intermédiaire absent/);
});

test('double compte de la charge : facture au 401 ou pièce reliée, listée et non écrite', () => {
  const p = { cle: 'a1#1', empreinte_fichier: sha(1), domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'arles', vendeur: 'Conciergerie arlésienne', nom: 'x.pdf', montant: 4400 }; // inventé
  assert.match(faire({ pieces: [p], e: { od: [{ source: `dette-${AN}-a1#1` }] } }).raison(1), /déjà au 401/);
  assert.match(faire({ pieces: [p], reliees: ['a1#1'] }).raison(1), /pièce reliée/);
});

test('banque : débit au nom de la conciergerie d\'Arles sans accent et tronqué = reconnu (ailleurs, refus s\'il est en charge) ; crédit = reversement possible', () => {
  const deb = ligne(1, 'PRLV CONCIERGERIE ARLESIEN', `${AN}-06-02`, -300); // inventé
  const vu = faire({ banque: [deb] }); assert.ok(vu.f.raisons.some((x) => /débits de la conciergerie hors de son compte : 1/.test(x)));
  const charge = faire({ banque: [ligne(1, 'PRLV CONCIERGERIE ARLESIEN', `${AN}-06-02`, -300, { pcg: '622620', statut: 'classee' })] }); assert.equal(charge.f.etat, 'refusee'); assert.equal(charge.od.length, 0); // inventé
  const cred = faire({ banque: [ligne(1, 'VIR CONCIERGERIE ARLESIENNE', `${AN}-03-02`, 500)] }); assert.ok(cred.f.raisons.some((x) => /somme reçue de la conciergerie : loyers reversés/.test(x))); assert.equal(cred.od.length, 1); // inventé
  assert.deepEqual(vu.f.reglees, []); assert.equal(vu.f.paiements, 0);
});

test('Cleerz : une ligne et une pièce « conciergerie » de Cleerz n\'entrent pas dans la famille d\'Arles ; Cleerz identique avec ou sans facture annuelle', () => {
  const cl = ligne(1, 'VIR CLEERZ CONCIERGERIE', `${AN}-02-05`, -1100, { pcg: '622620', statut: 'classee' }); // inventé
  const { f } = faire({ banque: [cl] }); assert.notEqual(f.etat, 'refusee'); assert.ok(!f.raisons.some((x) => /hors de son compte/.test(x)));
  const pCl = { cle: 'c9#1', empreinte_fichier: sha(9), vendeur: 'CLEERZ conciergerie', nom: 'y.pdf', montant: 4400 }; // inventé
  assert.equal(faire({ pieces: [pCl], reliees: ['c9#1'] }).od.length, 1);
  const pArles = { cle: 'z#1', empreinte_fichier: sha(8), vendeur: 'Conciergerie arlesienne', nom: 'z.pdf', montant: 1 };
  const choisies = piecesConciergerie([pCl, pArles, { cle: 'q#1', vendeur: 'Conciergerie du Lac' }], [base().jeux[ID], null]).map((p) => p.cle);
  assert.ok(choisies.includes('z#1')); assert.ok(choisies.includes('c9#1')); assert.ok(!choisies.includes('q#1')); // c9 : vendeur Cleerz, par le motif de Cleerz
  const cleerz = [fCl(5, '01', 1100), fCl(6, '02', 2200)]; // inventé
  const avec = ecrituresConciergerie(base({ cleerz })), sans = ecrituresConciergerie(base({ cleerz, sansJeu: true }));
  assert.equal(avec.erreur, undefined); const de = (r) => JSON.stringify([r.od.filter((x) => x.source.includes('cleerz-v1')), r.familles.find((x) => x.famille === CL)]);
  assert.equal(de(avec), de(sans)); assert.ok(avec.od.some((x) => x.source.includes('cleerz-v1')));
});

test('à-nouveau ouvert sur le 467 de la conciergerie : famille incomplète, reste attendu non calculé', () => {
  const { f } = faire({ ouvertures: [{ compte: C467, debit: 0, credit: 4400 }] }); assert.equal(f.etat, 'incomplete'); assert.ok(f.raisons.some((x) => /à-nouveaux/.test(x))); assert.equal(f.attendu, null); // inventé
});

test('autre personne sans conciergerie annuelle : rien écrit ; liste des plateformes sans l\'entrée ; versions changées', () => {
  const r = ecrituresConciergerie({ ...base({ sansJeu: true }), comptes: { [CL]: CL467 } }); assert.equal(r.erreur, undefined); assert.deepEqual(r.od, []);
  assert.deepEqual(NON_CALCULEES, ['partage par nuits : ni pour une facture Booking du mois (séjour commencé avant la clôture et compris dans la facture du mois suivant)']);
  assert.equal(VERSION_CONCIERGERIE, 'journal-conciergerie-10'); assert.equal(VERSION_PLATEFORMES, 'journal-plateformes-14');
});

test('motif au nom : un mot entier ou son début tronqué, jamais une ville suivie d\'un autre mot ; nom trop court : famille refusée ; libellé de la pièce', async () => {
  const { motifSource, refus } = await import('../compta/preuves/journal-conciergerie.js');
  const m = motifSource(SRC.find((s) => s.id === ID));
  for (const t of ['PRLV CONCIERGERIE ARLESIEN', 'VIR Conciergerie arlésienne', 'ARLESIENNE']) assert.ok(m.test(t), t);
  for (const t of ['VIR M CHARLES ISNARD', 'PRLV DGFIP ARLES IMPOTS', 'ARLES - Internet.pdf', 'CONCIERGERIE ARLE', 'VIR CLEERZ CONCIERGERIE']) assert.ok(!m.test(t), t);
  const impot = faire({ banque: [ligne(1, 'PRLV DGFIP ARLES IMPOTS', `${AN}-10-15`, -900, { pcg: '635120', statut: 'classee' })] }); assert.notEqual(impot.f.etat, 'refusee'); assert.equal(impot.od.length, 1); // inventé
  assert.ok(!piecesConciergerie([{ cle: 'w#1', vendeur: null, nom: 'ARLES - Internet.pdf' }], [null, null]).length);
  const court = motifSource({ id: 'x', intermediaire: 'La Conciergerie du Lac', faits: { frequence: 'annuelle' } }); assert.equal(court.vide, true); assert.equal(court.test('LA CONCIERGERIE DU LAC'), false);
  assert.equal(refus(ID, base(), court), 'nom de la conciergerie trop court pour reconnaître ses lignes'); assert.equal(refus(ID, base(), m), null);
  assert.equal(faire().od[0].piece, `Facture annuelle de la conciergerie, année ${AN}, Arles`);
});
