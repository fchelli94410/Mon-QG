// Lot d6-ouverture-havre-1 (étape 77, d6, 27/12/2026) : ouverture au 1er janvier du 467 d'un gérant sans récapitulatif contre le compte de
// l'exploitant, montant = « Solde précédent » imprimé sur le compte rendu de janvier, quand son versement est relié à la banque et que les
// à-nouveaux ne le portent pas. Un test au moins par cas et par panne de docs/lancements/LOT-d6-ouverture-havre-1.json.
// Libellés de forme réelle ; montants (centimes), dates et noms inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { AN, BIENS, GERANT, K, X, annee, mois } from './aide-gerant-solde.js';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { ouvertureGerant, RESERVE_OUVERTURE } from '../compta/preuves/journal-gerants-ouverture.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { partsReliees, virementsGerants } from '../compta/preuves/virements-gerants.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';
import { placeDuFait } from '../compta/preuves/piece-ecriture.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, CLASSEMENT = req('../config/classement.json'), G = req('../config/journal-gerants.json').gerants;
const M = Object.keys(G).find((id) => G[id].recapitulatif), S = 'c'.repeat(64), DEBUT = 12300; // inventé
const SOURCE = `gerant-ouverture|${AN}|${GERANT}`, REPRENDRE = 'ouverture à reprendre des à-nouveaux', NON = 'ouverture du compte du gérant non passée : ';
const NON_RELIE = `${NON}versement du solde précédent non relié à la banque`;
const sha = (x) => createHash('sha256').update(x).digest('hex');
const ecrit = (m) => `${Math.floor(m / 100)},${String(m % 100).padStart(2, '0')}`;

/** texte gardé du compte rendu : chaque montant lisible écrit à la position de son fait ; page et ligne connues pour chaque ligne */
function documenter(b) {
  let texte = '';
  for (const l of b.jeu.lignes) {
    if (!Number.isSafeInteger(l.montant)) { texte += `${l.libelle}\n`; continue; }
    texte += `${l.libelle}   `; const pos = texte.length; texte += `${ecrit(l.montant)}\n`;
    l.fait = `fait:gerant:${S}:o${pos}:${VERSION_GERANT}`;
  }
  b.jeu.docs = [{ id: 'CR', doc: `doc:${S}:${VERSION_GERANT}`, texte_sha: sha(texte) }]; b.textes = { [S]: { texte } };
  return b;
}
/** année du gérant documentée ; changer agit avant le texte gardé, apres après */
const monde = (o = {}, apres = null) => { const b = documenter(annee({ debut: DEBUT, ...o })); if (apres) apres(b); return b; };
const gerants = (b, x = {}) => ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, exploitant: X, biensConnus: BIENS, biensQuotePart: [], jeux: { [GERANT]: { cle: 'jH', valeur: b.jeu } }, od: [], classement: b.classement, banque: b.banque, lignesAvecPiece: [], ouvertures: [], textes: b.textes || {}, ...x });
const journal = (b, od, lettres = []) => journalLmnp({ an: AN, banque: b.banque, classement: b.classement, cfgClassement: CLASSEMENT, cfg: LMNP, od: [], ouvertures: [], biensConnus: BIENS, biensQuotePart: [], pieces: [], odPlateformes: od, lettres });
/** calcul entier : gérant, premier journal, virements retenus, second journal ; sans : écritures retirées avant le journal */
function calcul(b, x = {}, sans = () => false) {
  const g = gerants(b, x); assert.equal(g.erreur, undefined); const od = g.od.filter((o) => !sans(o)), j0 = journal(b, od); assert.equal(j0.erreur, undefined);
  const v = virementsGerants(g.familles, j0), j = journal(b, partsReliees(od, v), v.map((y) => y.source)); assert.equal(j.erreur, undefined); return { g, j };
}
const famille = (g) => g.familles.find((f) => f.famille === GERANT), ouverture = (g) => g.od.filter((o) => String(o.source).startsWith('gerant-ouverture|'));
const resultat = (j) => Object.entries(j.balance).filter(([c]) => /^[67]/.test(c)).map(([c, y]) => [c, y.solde]);
const precedent = (b) => b.jeu.lignes.find((l) => l.periode === mois(1) && l.classe === 'report');
const reglement = (b) => b.jeu.lignes.find((l) => l.periode === mois(1) && /Virement/.test(l.libelle));
/** pas d'écriture ; la cause d'aujourd'hui reste, avec la raison dite (ou sans raison) */
function rien(g, raison) {
  const f = famille(g); assert.deepEqual(ouverture(g), []); assert.ok(f.causes.includes(REPRENDRE), JSON.stringify(f.causes));
  if (raison) assert.ok(f.causes.includes(`${NON}${raison}`), JSON.stringify(f.causes)); else assert.ok(!f.causes.some((c) => c.startsWith(NON)), JSON.stringify(f.causes));
  assert.ok(!f.causes.includes(RESERVE_OUVERTURE)); return f;
}
/** même calcul, texte gardé retiré : aucune ouverture possible, chiffres d'avant le lot */
const avant = (b, x = {}) => famille(gerants(b, { ...x, exploitant: '' })); // lot d6-ouverture-havre-2 : calcul sans l'écriture d'ouverture (exploitant illisible : refusée), le texte gardé ne l'empêche plus

test('cas réel : solde précédent dû par le gérant, versé début janvier, à-nouveaux sans lui : 467 débité, 108 crédité au 1er janvier, prouvée, pièce du compte rendu', () => {
  const b = monde(), { g, j } = calcul(b), f = famille(g), [o] = ouverture(g);
  assert.ok(o); assert.deepEqual([o.journal, o.date, o.source, o.statut, o.ouverture_gerant], ['PG', `${AN}-01-01`, SOURCE, 'prouve', GERANT]);
  assert.deepEqual(o.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut, l.raison]), [[K, DEBUT, 0, 'prouve', null], [X, 0, DEBUT, 'prouve', null]]);
  const p = precedent(b), ref = placeDuFait(p.fait, p.montant, b.jeu.docs, b.textes); assert.ok(ref.page && ref.ligne); assert.deepEqual(o.piece_ref, ref); assert.match(o.piece, /^Compte rendu du gérant 01\//);
  assert.ok(!f.causes.includes(REPRENDRE)); assert.ok(!f.causes.some((c) => c.startsWith(NON))); assert.ok(f.causes.includes(RESERVE_OUVERTURE), 'réserve de l\'expert dite');
  assert.deepEqual(j.listes.refusees, []); assert.ok(j.ecritures.some((e) => e.source === SOURCE)); assert.equal(j.controles.equilibre, true);
  assert.equal(j.balance[K].solde, f.attendu, 'balance du 467 = solde attendu');
  assert.equal(f.attendu, avant(b).attendu + DEBUT, 'le solde de début n\'est plus retiré');
  const j0 = calcul(b, {}, (x) => x.source === SOURCE).j; assert.deepEqual(resultat(j), resultat(j0), 'résultat et charges inchangés');
  assert.equal(j.balance[X].solde, (j0.balance[X] ? j0.balance[X].solde : 0) - DEBUT);
});

test('solde précédent de janvier nul : aucune écriture, aucune cause d\'ouverture', () => {
  const g = gerants(monde({ debut: 0 })), f = famille(g); assert.deepEqual(ouverture(g), []);
  assert.ok(!f.causes.includes(REPRENDRE)); assert.ok(!f.causes.some((c) => c.startsWith(NON) || c === RESERVE_OUVERTURE));
});

test('compte rendu de janvier absent, sans solde précédent, ou avec deux : aucune écriture, soldes non suivis comme avant', () => {
  const formes = [(b) => { b.jeu.lignes = b.jeu.lignes.filter((l) => l.periode !== mois(1)); }, (b) => { b.jeu.lignes.splice(b.jeu.lignes.indexOf(precedent(b)), 1); },
    (b) => { const p = precedent(b); b.jeu.lignes.push({ ...p, fait: `${p.fait}x` }); }];
  for (const changer of formes) {
    const g = gerants(monde({}, changer)), f = famille(g); assert.deepEqual(ouverture(g), []); assert.equal(f.attendu, null);
    assert.ok(f.causes.includes('soldes imprimés non suivis sur les 12 mois : solde attendu non calculé')); assert.ok(!f.causes.some((c) => c.startsWith(NON)));
  }
});

test('solde précédent illisible (non contrôlé, montant non entier, sens non lu, en double) : aucune écriture, cause gardée avec la raison', () => {
  for (const x of [{ controlee: false }, { montant: 1.5 }, { sens: 'x' }]) {
    const b = monde({}, (y) => { const p = precedent(y); y.jeu.lignes.push({ ...p, ...x, fait: `${p.fait}x` }); }), g = gerants(b);
    rien(g, 'solde précédent de janvier illisible ou en double'); assert.equal(famille(g).attendu, avant(b).attendu);
  }
});

test('versement du solde précédent absent de la banque, d\'un autre montant, hors délai, non vérifié au classement : aucune écriture, raison dite, solde attendu inchangé', () => {
  const formes = [(b) => { b.banque.splice(0, 1); b.classement.splice(0, 1); }, (b) => { b.banque[0].montant += 1; b.classement[0].montant += 1; },
    (b) => { b.banque[0].date = `${mois(1)}-25`; b.classement[0].date = `${mois(1)}-25`; }, (b) => { b.classement[0].journal_ok = false; }];
  for (const changer of formes) { const b = monde({}, changer), g = gerants(b); rien(g, 'versement du solde précédent non relié à la banque'); assert.equal(famille(g).attendu, avant(b).attendu); }
});

test('versement relié à deux lignes de banque du même montant, ou deux virements imprimés pour une ligne : aucune écriture (virementsRelies refuse), raison dite', () => {
  const b = monde({}, (y) => { y.banque.push({ ...y.banque[0], rang: 90 }); y.classement.push({ ...y.classement[0], id: 'LCL|r|90#0' }); }); rien(gerants(b), 'versement du solde précédent non relié à la banque');
  // deux virements imprimés de janvier reliés chacun au solde : refus (un seul admis)
  const p = { classe: 'report', sens: 'credit', montant: DEBUT, controlee: true, fait: 'p', periode: mois(1) }, ref = { type: 'compte-rendu', doc: 'CR', page: 1, ligne: 2 };
  const v = (n) => ({ imprime: { periode: mois(1), date: `${mois(1)}-0${n}` }, ligne: { montant: DEBUT, date: `${mois(1)}-0${n + 1}` } });
  const x = { an: AN, id: GERANT, compte: K, exploitant: X, janvier: [p], debuts: new Map([[mois(1), DEBUT]]), ouvertures: [], estOuverture: (l) => l.classe === 'report', place: () => ref, piece: () => 'CR', journal: 'PG', journalLib: 'lib' };
  assert.ok(ouvertureGerant({ ...x, relies: [v(1)] }).od); assert.deepEqual(ouvertureGerant({ ...x, relies: [v(1), v(3)] }), { od: null, raison: 'versement du solde précédent non relié à la banque' });
  assert.deepEqual(ouvertureGerant({ ...x, relies: [{ ...v(1), imprime: { periode: mois(2) } }] }).od, null, 'virement d\'un autre mois');
  assert.deepEqual(ouvertureGerant({ ...x, relies: [{ ...v(1), ligne: { montant: -DEBUT } }] }).od, null, 'sens contraire');
  assert.deepEqual(ouvertureGerant({ ...x, debuts: new Map([[mois(2), DEBUT]]), relies: [v(1)] }), { od: null, raison: 'compte rendu de janvier non lu, ou sa période ne commence pas le 1er janvier' });
});

test('à-nouveaux portant déjà le compte du gérant : aucune écriture, comportement d\'avant (début non retiré, aucune cause d\'ouverture)', () => {
  const b = monde(), x = { ouvertures: [{ compte: K, debit: DEBUT, credit: 0 }] }, g = gerants(b, x), f = famille(g);
  assert.deepEqual(ouverture(g), []); assert.ok(!f.causes.includes(REPRENDRE)); assert.ok(!f.causes.some((c) => c.startsWith(NON))); assert.equal(f.attendu, avant(b, x).attendu);
});

test('à-nouveaux portant ce montant en 411, 467 ou 512 sur un autre compte : aucune écriture, raison dite', () => {
  for (const o of [{ compte: '411000', debit: DEBUT, credit: 0 }, { compte: LMNP.intermediaires.airbnb, debit: 0, credit: DEBUT }, { compte: '512100', debit: DEBUT + 500, credit: 500 }]) { // inventé
    rien(gerants(monde(), { ouvertures: [o] }), 'à-nouveaux portant peut-être déjà ce solde');
  }
  assert.ok(ouverture(gerants(monde(), { ouvertures: [{ compte: '411000', debit: DEBUT + 1, credit: 0 }] })).length, 'autre montant : écrite'); // inventé
});

test('à-nouveaux absents (non lus) : aucune écriture, raison dite, famille incomplète comme avant', () => {
  const g = gerants(monde(), { ouvertures: null }), f = rien(g, 'à-nouveaux absents');
  assert.equal(f.etat, 'incomplete'); assert.ok(f.raisons.some((r) => /^à-nouveaux absents/.test(r)));
});

test('sens inverse : solde dû par le propriétaire, payé par lui en janvier : 467 crédité, 108 débité, prouvée, résultat identique', () => {
  const b = monde({ debut: -DEBUT }), { g, j } = calcul(b), [o] = ouverture(g);
  assert.ok(o); assert.deepEqual(o.lignes.map((l) => [l.compte, l.debit, l.credit]), [[K, 0, DEBUT], [X, DEBUT, 0]]); assert.equal(o.statut, 'prouve');
  assert.deepEqual(j.listes.refusees, []); assert.equal(j.balance[K].solde, famille(g).attendu);
  assert.deepEqual(resultat(j), resultat(calcul(b, {}, (x) => x.source === SOURCE).j));
});

test('« deja » : l\'ouverture de forme fermée n\'arrête aucune dépense de banque ; marquée d\'une autre forme, ou sans marque, elle l\'arrête comme avant', () => {
  const CFG = { ...LMNP, comptes: { A: '512910' }, journaux: { A: { code: 'BA', lib: 'Banque A' } } }; // inventé
  const li = { compte: 'A', releve: 'r1', rang: 1, date: `${AN}-03-10`, montant: -3490, libelle: 'ZORGLUB 1' }, u = { id: 'A|r1|1#0', compte: 'A', date: li.date, date_achat: null, montant: -3490, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [] }; // inventé
  const CFGC = { prets: [], quotesParts: {}, regles: [{ id: 'piece', sens: 'debit', categorie: { type: 'piece' } }] };
  const verdicts = { ok: true, sha: 'x', parLigne: new Map([[u.id, [{ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [] }]]]) };
  const examen = (od) => journalLmnp({ an: AN, banque: [li], classement: [u], cfgClassement: CFGC, cfg: CFG, ouvertures: [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }], od: [], odPlateformes: od, biensQuotePart: [], biensConnus: BIENS, pieces: [], verdicts, decisions: null, libelles: { [u.id]: 'lib' } }).sans_justificatif.examinees.find((y) => y.ligne === u.id).refus_compter; // inventé
  const o = { journal: 'PG', date: `${AN}-01-01`, source: SOURCE, lib: 'Ouverture', statut: 'prouve', ouverture_gerant: GERANT, piece: 'CR', piece_ref: null, lignes: [{ compte: K, debit: 0, credit: 3490, statut: 'prouve', raison: null }, { compte: X, debit: 3490, credit: 0, statut: 'prouve', raison: null }] }; // inventé
  assert.equal(examen([]), null); assert.equal(examen([o]), null, 'forme fermée : hors deja');
  const l = o.lignes, formes = [{ ...o, ouverture_gerant: undefined }, { ...o, journal: 'OD' }, { ...o, date: `${AN}-01-02` }, { ...o, source: `gerant-ouverture|${AN}|airbnb` }, { ...o, ouverture_gerant: 'zorglub' },
    { ...o, lignes: [{ ...l[0], compte: '467050' }, l[1]] }, { ...o, lignes: [l[0], { ...l[1], compte: '101000' }] }, { ...o, lignes: [l[0], l[1], { ...l[1], debit: 0 }] }, { ...o, lignes: [l[0], { ...l[1], debit: 3000 }] }]; // inventé
  for (const x of formes) assert.equal(examen([x]), 'deja-en-charge-possible', JSON.stringify(x).slice(0, 160));
});

test('deux passages : calcul relancé = une seule écriture par gérant et par an ; même source reçue deux fois : refusée par le journal', () => {
  const b = monde(), g1 = gerants(b), g2 = gerants(b); assert.deepEqual(ouverture(g1), ouverture(g2)); assert.equal(ouverture(g1).length, 1);
  const j = journal(b, [...g1.od, ouverture(g1)[0]]); assert.equal(j.erreur, undefined);
  assert.ok(j.listes.refusees.some((r) => r.source === SOURCE && r.raison === 'source absente ou en double')); assert.ok(!j.ecritures.some((e) => e.source === SOURCE));
});

test('lot d6-ouverture-havre-2 : texte gardé qui ne place pas la ligne = pièce au niveau du document ; document inconnu ou exploitant illisible : aucune écriture, jamais sans pièce', () => {
  { const g = gerants(monde({}, (b) => { b.textes = { [S]: { texte: 'autre' } }; })), o = ouverture(g); assert.equal(o.length, 1); assert.equal(o[0].piece_ref.page, null); assert.equal(o[0].piece_ref.ligne, null); assert.ok(o[0].piece_ref.doc); } // texte gardé faux : document connu, page et ligne non lues
  const p = { classe: 'report', sens: 'credit', montant: DEBUT, controlee: true, fait: 'p', periode: mois(1) }, v = { imprime: { periode: mois(1) }, ligne: { montant: DEBUT } };
  const x = { an: AN, id: GERANT, compte: K, exploitant: X, janvier: [p], debuts: new Map([[mois(1), DEBUT]]), ouvertures: [], relies: [v], estOuverture: (l) => l.classe === 'report', piece: () => 'CR', journal: 'PG', journalLib: 'lib' };
  for (const ref of [null, { type: 'compte-rendu', doc: '', page: 1, ligne: 2 }, { type: 'compte-rendu', page: 1, ligne: 2 }]) assert.deepEqual(ouvertureGerant({ ...x, place: () => ref }), { od: null, raison: 'document du solde précédent inconnu' });
  for (const ref of [{ type: 'compte-rendu', doc: 'CR', page: null, ligne: null }, { type: 'compte-rendu', doc: 'CR', page: 1, ligne: null }]) { const r = ouvertureGerant({ ...x, place: () => ref }); assert.equal(r.raison, null); assert.deepEqual(r.od.piece_ref, ref); assert.equal(r.od.statut, 'prouve'); }
  const ref = { type: 'compte-rendu', doc: 'CR', page: 1, ligne: 2 };
  for (const exploitant of [undefined, '', 'abc', K]) assert.deepEqual(ouvertureGerant({ ...x, exploitant, place: () => ref }), { od: null, raison: 'compte de l\'exploitant absent ou illisible' });
  rien(gerants(monde(), { exploitant: '' }), 'compte de l\'exploitant absent ou illisible');
});

test('comptes rendus de l\'année d\'avant absents : écriture faite, réserve dite dans les causes, aucune correction de l\'année d\'avant', () => {
  const g = gerants(monde()), f = famille(g); assert.equal(ouverture(g).length, 1); assert.ok(f.causes.includes(RESERVE_OUVERTURE));
  assert.match(RESERVE_OUVERTURE, /année d'avant/); assert.match(RESERVE_OUVERTURE, /contrôle non fait/);
  assert.ok(!g.od.some((o) => /^(67|77|11)/.test(o.lignes.map((l) => l.compte).join(' '))), 'aucune correction écrite');
});

test('pannes : jeu illisible ou d\'une autre version : famille refusée comme avant, aucune écriture d\'ouverture', () => {
  for (const changer of [(b) => { b.jeu.lignes = 'x'; }, (b) => { b.jeu.version_code = 'autre'; }]) {
    const g = gerants(monde({}, changer)); assert.deepEqual(ouverture(g), []); assert.equal(famille(g).etat, 'refusee');
  }
});

test('lot dates-papiers-2 : l\'ouverture prend la date imprimée du compte rendu de janvier ; papier sans date sûre : rien', () => {
  const dater = (tete) => monde({}, (b) => { const t = `${tete}${b.textes[S].texte}`; b.textes[S] = { texte: t, complet: true, tronque: false, origine: 'texte' }; b.jeu.docs[0].texte_sha = sha(t); });
  const [o] = ouverture(gerants(dater(`${' '.repeat(40)}Le 03/02/${AN}\nLibellé   ZORGLUB\nPériode du 01/01/${AN} au 31/01/${AN}\n`))); assert.ok(o); assert.deepEqual([o.date, o.pieceDate], [`${AN}-01-01`, `${AN}-02-03`]);
  const [x] = ouverture(gerants(dater('  Période du mois\n'))); assert.ok(x); assert.ok(!('pieceDate' in x));
});
