// Lot A25 (22/12/2026, action 25) : nuits louées prouvées par les relevés fiscaux annuels des plateformes, clé d'un bien loué une partie
// de l'année. Données inventées : aucun montant, nom ni numéro réel (dépôt public). Tests écrits avant le calcul.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faitsBookingSejours, faitsReleveAnnuel } from '../compta/faits/releves-nuits.js';
import { jeuNuits } from '../compta/faits/nuits.js';
import { rangerNuits, configNuits, chercherNuits } from '../api/_compta_faits_nuits.js';
import { listerPiecesNuits } from '../api/_compta_pieces_nuits.js';
import { creerFaits, cleJeu, cleFin, valeurFait, valeurDoc } from '../api/_faits.js';
import { partPriveeLmnp } from '../compta/preuves/part-privee.js';
import { finLmnpBase, signatureFinLmnp } from '../compta/preuves/fin-lmnp.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const AN = 2031;
const T0 = new Date('2026-12-01T00:00:00Z');
const f = (/** @type {string} */ texte, id = 'X1', nom = 'piece.csv') => ({ octets: Buffer.from(texte), nom, id, modifie: '2026-11-01T00:00:00Z' });

// ---------- pièces inventées ----------
const TETE_R = 'Hotel id,Property name,Booking number,Booker name,Guest name,Check-in,Check-out,Room nights,Commission %,Original amount,Final amount,Commission amount,Status,Currency';
const resa = (/** @type {string} */ n, /** @type {string} */ a, /** @type {string} */ d, /** @type {number} */ nuits, statut = 'OK', hotel = '700001') => `${hotel},Bien inventé,${n},"Voyageur, Fictif",Hôte Fictif,${a},${d},${nuits},15,100,100,15,${statut},EUR`; // inventé
const resas = (/** @type {string[]} */ ...l) => [TETE_R, ...l].join('\n');
const TETE_B = `Property ID,Total booked nights per year,${[1, 2, 3, 4].map((t) => `Number of paid bookings with check-out date in Q${t}`).join(',')},Property address`;
const annuelB = (/** @type {[string, any, any[]][]} */ ...l) => [TETE_B, ...l.map(([id, n, q]) => `${id},${n},${q.join(',')},"1 rue Fictive, 99999 Ville"`)].join('\n');
const annuelA = (/** @type {[string, any, any[]][]} */ ...l) => ['listingId,rentedDays,Q1Checkins,Q2Checkins,Q3Checkins,Q4Checkins', ...l.map(([id, n, q]) => `${id},${n},${q.join(',')}`)].join('\n');
const blocAb = (/** @type {number} */ i, /** @type {string} */ cp, /** @type {any} */ jours, /** @type {number[]} */ q) => `Adresse du bien ${i}: 1 rue Fictive, ${cp} Ville, France\nLand Registration Number ${i}: \n${q.slice(0, 2).map((n, t) => `Consideration ${t + 1}er trimestre: EUR 12.00\nNombre d'activités ${t + 1}er trimestre: ${n}`).join('\n')}\nRelevant Activity ${i} / Activité ${i}\n@@${q.slice(2).map((n, t) => `Nombre d'activités ${t + 3}e trimestre: ${n}`).join('\n')}\nRented days ${i} / Jours loués ${i}: ${jours}\n`;
const pagesAb = (/** @type {string[]} */ blocs, periode = `01/01/${AN} - 31/12/${AN}`) => blocs.join('').replaceAll('@@', '\f').split('\f').map((p) => `Hôte Fictif, 9 rue de l'Hôte, 11111 Ailleurs\nReporting period - ${periode}\n${p}`);
/** pièce lue, comme rendue par lirePiecesNuits @param {string} sorte @param {string} plateforme @param {any} lu */
const piece = (sorte, plateforme, lu, id = 'X1') => ({ source: `${plateforme}-${sorte}`, sorte, plateforme, id, modifie: null, version: 'v', ...(typeof lu === 'string' ? { doc: null, illisible: lu, faits: [] } : { doc: lu.doc[0], illisible: null, faits: lu.faits }) });
const pSej = (/** @type {string} */ csv, id = 'S1') => piece('sejours', 'booking', faitsBookingSejours(f(csv, id)), id);
const pAn = (/** @type {string} */ p, /** @type {string} */ csv, id = `A-${p}`) => piece('annuel', p, faitsReleveAnnuel(p, f(csv, id)), id);
const pAb = (/** @type {string[]} */ pages, id = 'A-abritel') => piece('annuel', 'abritel', faitsReleveAnnuel('abritel', f(pages.join('|'), id), pages), id);

const BIEN = { id: 'biena', nom: 'Bien A', nuits: { booking: ['700001'], directs: { [AN]: [] } } };
const PIECES = { statuts: { OK: 'ok', CANCELLED: 'annulee', NO_SHOW: 'annulee' }, annonces: { 555: 'bien-a', 666: 'bien-b' }, codes_postaux: { 99999: 'bien-a', 88888: 'bien-b' } };
const SRC_AB = { proprietes: { 900001: 'bien-a' }, nuits: { statuts: { 'Réservée': 'ok' } } };
const SRC_AI = { annonces: { 'bien-a': 'Studio Fictif' }, date_export: null, types: { R: {} }, nuits: { statuts: { ok: 'ok' }, sejour: ['R'] } };
const cfg = (/** @type {any[]} */ biens = [BIEN]) => ({ biens, abritel: SRC_AB, airbnb: SRC_AI, autres: ['contrats : aucune pièce'], pieces: PIECES });
const calcul = (/** @type {any[]} */ pieces, biens = [BIEN], /** @type {any} */ plus = {}) => jeuNuits(AN, { abritel: null, airbnb: null, pieces, ...plus }, cfg(biens), T0).jeu[1];
const b0 = (/** @type {any} */ c, id = 'biena') => c.biens.find((/** @type {any} */ b) => b.bien === id);
const TROIS = resas(resa('1', `${AN}-03-01`, `${AN}-03-04`, 3), resa('2', `${AN}-07-10`, `${AN}-07-12`, 2), resa('3', `${AN}-08-01`, `${AN}-08-05`, 0, 'CANCELLED'), resa('4', `${AN}-09-01`, `${AN}-09-03`, 0, 'NO_SHOW'));
const JUSTE = annuelB(['700001', 5, [1, 0, 1, 0]]);

// ---------- lecteurs ----------
test('A25 lecteurs : réservations Booking et relevés annuels rangés en faits valides, sans voyageur, hôte ni adresse', () => {
  const lus = [faitsBookingSejours(f(TROIS)), faitsReleveAnnuel('booking', f(JUSTE)), faitsReleveAnnuel('airbnb', f(annuelA(['555', 6, [0, 1, 1, 0]], ['666', 9, [1, 1, 1, 1]]))),
    faitsReleveAnnuel('abritel', f('pdf'), pagesAb([blocAb(1, '88888', 4, [1, 0, 0, 0]), blocAb(2, '99999', 10, [0, 1, 2, 1])]))];
  for (const { doc, faits } of lus) { valeurDoc(doc[1]); for (const [, v] of faits) valeurFait(v); }
  assert.ok(!/Fictif|Fictive|Hôte|rue|11111/.test(JSON.stringify(lus)), 'aucun voyageur, hôte ni adresse');
  assert.equal(lus[0].faits.length, 4);
  assert.deepEqual(lus[0].faits[1][1].champs, { etablissement: '700001', statut: 'OK', arrivee: `${AN}-07-10`, depart: `${AN}-07-12`, nuits: 2 });
  assert.deepEqual(lus[1].faits.map(([, v]) => [v.reference, v.champs.nuits, v.champs.sejours]), [['700001', 5, 2]]);
  assert.deepEqual(lus[2].faits.map(([, v]) => [v.reference, v.champs.nuits, v.champs.sejours]), [['555', 6, 2], ['666', 9, 4]]);
  // bloc coupé par un changement de page : code postal du bien, jamais celui de l'hôte en tête de page
  assert.deepEqual(lus[3].faits.map(([, v]) => [v.reference, v.champs.nuits, v.champs.sejours]), [['88888', 4, 1], ['99999', 10, 4]]);
  assert.equal(lus[3].faits[0][1].periode_imprimee, `01/01/${AN} - 31/12/${AN}`);
});

test('A25 lecteurs : colonne absente, ligne coupée, date ou nombre illisible, bloc manquant = pièce entière refusée, jamais 0', () => {
  assert.throws(() => faitsBookingSejours(f(TROIS.replace('Room nights', 'Autre'))), /colonnes absentes/);
  assert.throws(() => faitsBookingSejours(f(`${TROIS}\n700001,Bien`)), /coupée/);
  assert.throws(() => faitsBookingSejours(f(resas(resa('1', '01/03/2031', `${AN}-03-04`, 3)))), /dates/);
  assert.throws(() => faitsBookingSejours(f(resas(resa('1', `${AN}-03-04`, `${AN}-03-04`, 0)))), /dates/);
  assert.throws(() => faitsBookingSejours(f(TETE_R)), /aucune ligne/);
  assert.throws(() => faitsReleveAnnuel('booking', f(annuelB(['700001', '', [1, 0, 1, 0]]))), /illisible/);
  assert.throws(() => faitsReleveAnnuel('airbnb', f(annuelA(['555', '6.5', [1, 0, 1, 0]]))), /illisible/);
  assert.throws(() => faitsReleveAnnuel('abritel', f('x'), []), /période illisible/);
  const p = pagesAb([blocAb(1, '88888', 4, [1, 0, 0, 0]), blocAb(2, '99999', 10, [0, 1, 2, 1])]);
  assert.throws(() => faitsReleveAnnuel('abritel', f('x'), p.map((x) => x.replace('Adresse du bien 2', 'Adresse'))), /introuvable/);
  assert.throws(() => faitsReleveAnnuel('abritel', f('x'), p.map((x) => x.replace('Jours loués 2: 10', 'Jours loués 2:'))), /illisible/);
  assert.throws(() => faitsReleveAnnuel('inconnue', f('x')), /sans lecteur/);
});

// ---------- preuve annuelle ----------
test('A25 : nuits et séjours égaux au relevé annuel = douze mois complets ; annulée et voyageur absent = 0', () => {
  const b = b0(calcul([pSej(TROIS), pAn('booking', JUSTE)]));
  assert.equal(b.complet, true); assert.equal(b.total, 5); assert.equal(b.nuits_louees, 5); assert.equal(b.nuits_a_prouver, 0);
  assert.deepEqual(b.aFournir, []); assert.deepEqual(b.aVerifier, []);
  assert.deepEqual(b.preuves_annuelles, [{ plateforme: 'booking', prouvee: true, nuits_lues: 5, sejours_lus: 2, nuits_relevees: 5, sejours_releves: 2 }]);
});

test('A25 : nuits différentes, ou même nuits mais séjours différents = non prouvée, les deux nombres dits', () => {
  for (const [n, q] of /** @type {[number, number[]][]} */ ([[6, [1, 0, 1, 0]], [5, [1, 1, 1, 0]]])) {
    const b = b0(calcul([pSej(TROIS), pAn('booking', annuelB(['700001', n, q]))]));
    assert.equal(b.complet, false); assert.equal(b.preuves_annuelles[0].prouvee, false);
    const s = q.reduce((a, x) => a + x, 0);
    assert.ok(b.aVerifier.some((/** @type {string} */ r) => r.includes('5 nuit(s) et 2 séjour(s) lus') && r.includes(`${n} et ${s}`)), b.aVerifier.join());
  }
});

test('A25 : séjour à cheval sur deux années = nuits de l\'année seules, non prouvée, pièce de l\'autre année nommée', () => {
  const fin = b0(calcul([pSej(resas(resa('1', `${AN}-12-30`, `${AN + 1}-01-02`, 3))), pAn('booking', annuelB(['700001', 2, [1, 0, 0, 0]]))]));
  assert.equal(fin.total, 2); assert.equal(fin.complet, false); assert.ok(fin.aFournir.some((/** @type {string} */ x) => x.includes(String(AN + 1))), fin.aFournir.join());
  const deb = b0(calcul([pSej(resas(resa('1', `${AN - 1}-12-31`, `${AN}-01-02`, 2))), pAn('booking', annuelB(['700001', 1, [1, 0, 0, 0]]))]));
  assert.equal(deb.total, 1); assert.equal(deb.complet, false); assert.ok(deb.aFournir.some((/** @type {string} */ x) => x.includes(String(AN - 1))));
  // départ le 1er janvier suivant : compté par la plateforme dans l'autre année
  const pile = b0(calcul([pSej(resas(resa('1', `${AN}-12-30`, `${AN + 1}-01-01`, 2))), pAn('booking', annuelB(['700001', 2, [0, 0, 0, 1]]))]));
  assert.equal(pile.complet, false);
});

test('A25 : statut jamais vu = à vérifier, jamais compté ; même réservation dans deux fichiers = une fois ; versions différentes = à vérifier', () => {
  const inconnu = b0(calcul([pSej(resas(resa('1', `${AN}-03-01`, `${AN}-03-04`, 3, 'NOUVEAU'))), pAn('booking', annuelB(['700001', 3, [1, 0, 0, 0]]))]));
  assert.equal(inconnu.total, 0); assert.equal(inconnu.complet, false); assert.equal(inconnu.mois[2].aVerifier, 3);
  const deux = b0(calcul([pSej(TROIS), pSej(`${TROIS}\n${resa('9', `${AN}-10-01`, `${AN}-10-02`, 1)}`, 'S2'), pAn('booking', annuelB(['700001', 6, [1, 0, 1, 1]]))]));
  assert.equal(deux.total, 6); assert.equal(deux.complet, true);
  const diff = b0(calcul([pSej(TROIS), pSej(resas(resa('1', `${AN}-03-01`, `${AN}-03-05`, 4)), 'S2'), pAn('booking', JUSTE)]));
  assert.equal(diff.complet, false); assert.equal(diff.total, 2); assert.equal(diff.mois[2].aVerifier, 4);
});

test('A25 : relevé annuel absent, en double, d\'une autre période, illisible, ou bien absent du relevé = jamais prouvé ni 0', () => {
  const sej = pSej(TROIS);
  for (const [quoi, pieces] of /** @type {[string, any[]][]} */ ([['absent', [sej]], ['bien absent', [sej, pAn('booking', annuelB(['700002', 5, [1, 0, 1, 0]]))]],
    ['deux lignes', [sej, pAn('booking', annuelB(['700001', 5, [1, 0, 1, 0]], ['700001', 5, [1, 0, 1, 0]]))]],
    ['deux relevés', [sej, pAn('booking', JUSTE), pAn('booking', annuelB(['700001', 6, [1, 0, 1, 0]]), 'A2')]],
    ['relevé illisible', [sej, piece('annuel', 'booking', 'coupé')]], ['réservations illisibles', [sej, piece('sejours', 'booking', 'coupé', 'S9'), pAn('booking', JUSTE)]],
    ['aucune réservation', [pAn('booking', annuelB(['700001', 0, [0, 0, 0, 0]]))]]])) {
    const b = b0(calcul(pieces));
    assert.equal(b.complet, false, quoi); assert.equal(b.aFournir.length > 0, true, `${quoi} : pièce nommée`);
  }
  // même fichier déposé deux fois : un seul relevé
  assert.equal(b0(calcul([sej, pAn('booking', JUSTE), pAn('booking', JUSTE, 'A2')])).complet, true);
  // établissement inconnu de la configuration, avec un séjour dans l'année : à prouver pour tous les biens Booking
  const inc = calcul([pSej(`${TROIS}\n${resa('8', `${AN}-05-01`, `${AN}-05-02`, 1, 'OK', '799999')}`), pAn('booking', JUSTE)]);
  assert.equal(b0(inc).complet, false); assert.ok(inc.a_prouver.some((/** @type {any} */ x) => /établissement inconnu/.test(x.raison)));
});

test('A25 : un seul relevé Booking pour deux établissements, chaque ligne rattachée par son numéro ; séjour de plus de 30 nuits compté dans la clé', () => {
  const B = { id: 'bienb', nom: 'Bien B', nuits: { booking: ['700002'], directs: { [AN]: [] } } };
  const c = calcul([pSej(`${TROIS}\n${resa('5', `${AN}-05-01`, `${AN}-06-05`, 35, 'OK', '700002')}`), pAn('booking', annuelB(['700002', 35, [0, 1, 0, 0]], ['700001', 5, [1, 0, 1, 0]]))], [BIEN, B]);
  assert.equal(b0(c).nuits_louees, 5); assert.equal(b0(c, 'bienb').complet, true);
  assert.equal(b0(c, 'bienb').total, 0); assert.equal(b0(c, 'bienb').nuits_louees, 35);
});

test('A25 : Abritel par code postal et Airbnb par n° d\'annonce ; période du relevé Abritel d\'une autre année = non prouvée', () => {
  const lA = (/** @type {string} */ ref, /** @type {string} */ a, /** @type {string} */ d, /** @type {string} */ n) => [`fait:abritel:x:o${ref}:v`, { reference: ref, date: a, champs: { propriete: '900001', statut: 'Réservée', arrivee: dire(a), depart: dire(d), nuitees: n, paiement: 100 } }]; // inventé
  const bien = { id: 'biena', nom: 'Bien A', nuits: { abritel: true, airbnb: ['Studio'], directs: { [AN]: [] } } };
  const abritel = { jeux: ['j'], comparaison: null, exports: [{ doc: 'd', modifie: null, faits: [lA('1', `${AN}-06-20`, `${AN}-06-24`, '4')] }] };
  const airbnb = { jeu: 'k', export: { doc: 'e', nom: 'sans date', faits: [['fait:airbnb:y:o1:v', { reference: 'H1', date: `${AN}-07-02`, libelle_imprime: 'Studio Fictif', champs: { type: 'R', statut: 'ok', debut: `${AN}-07-01`, fin: `${AN}-07-03`, nuits: 2 } }]] } };
  const annuels = (/** @type {string | undefined} */ per) => [pAb(pagesAb([blocAb(1, '88888', 9, [1, 1, 0, 0]), blocAb(2, '99999', 4, [0, 1, 0, 0])], per)), pAn('airbnb', annuelA(['666', 3, [1, 0, 0, 0]], ['555', 2, [0, 0, 1, 0]]))];
  const ok = b0(calcul(annuels(undefined), [bien], { abritel, airbnb }));
  assert.equal(ok.complet, true, ok.aFournir.join()); assert.equal(ok.nuits_louees, 6);
  const autre = b0(calcul(annuels(`01/01/${AN - 1} - 31/12/${AN - 1}`), [bien], { abritel, airbnb }));
  assert.equal(autre.complet, false); assert.equal(autre.preuves_annuelles.find((/** @type {any} */ p) => p.plateforme === 'airbnb').prouvee, true);
  // deux biens au même code postal dans le relevé : non prouvée
  const double = b0(calcul([pAb(pagesAb([blocAb(1, '99999', 9, [1, 1, 0, 0]), blocAb(2, '99999', 4, [0, 1, 0, 0])])), annuels(undefined)[1]], [bien], { abritel, airbnb }));
  assert.equal(double.complet, false);
});

test('A25 (relecture) : Airbnb couvert par son export mais non prouvé par le relevé annuel = aucune clé, jamais « 0 nuit » prouvé', () => {
  const src = { ...SRC_AI, date_export: '\\((\\d{4}-\\d\\d-\\d\\d)\\)' };
  const bien = { id: 'biena', nom: 'Bien A', nuits: { airbnb: ['Studio'], directs: { [AN]: [] } } };
  const ligne = (/** @type {string} */ a, /** @type {string} */ d, i = 1) => [`fait:airbnb:y:o${i}:v`, { reference: `H${i}`, date: a, libelle_imprime: 'Studio Fictif', champs: { type: 'R', statut: 'ok', debut: a, fin: d, nuits: 0 } }];
  const jeu = (/** @type {any[]} */ faits, /** @type {any[]} */ pieces) => b0(jeuNuits(AN, { abritel: null, airbnb: { jeu: 'k', export: { doc: 'e', nom: `x (${AN + 1}-06-01)`, faits: /** @type {any} */ (faits) } }, pieces }, { ...cfg([bien]), airbnb: src }, T0).jeu[1]);
  const ok = [ligne(`${AN}-07-01`, `${AN}-07-03`)], juste = pAn('airbnb', annuelA(['555', 2, [0, 0, 1, 0]]));
  assert.equal(part(jeu(ok, [juste])).cle.nuits, 2);
  for (const [quoi, faits, pieces] of /** @type {[string, any[], any[]][]} */ ([['absent', ok, []], ['illisible', ok, [piece('annuel', 'airbnb', 'coupé')]], ['deux relevés', ok, [juste, pAn('airbnb', annuelA(['555', 3, [0, 0, 1, 0]]), 'A2')]],
    ['à cheval', [ligne(`${AN}-12-30`, `${AN + 1}-01-02`)], [pAn('airbnb', annuelA(['555', 2, [0, 0, 0, 1]]))]], ['aucun séjour', [ligne(`${AN - 1}-07-01`, `${AN - 1}-07-03`)], []]])) {
    const b = jeu(faits, pieces);
    assert.equal(b.complet, true, `${quoi} : l'export couvre les mois`);
    const r = part(b);
    assert.equal(r.cle, null, quoi); assert.ok(r.raisons.includes('nuits-incompletes'), quoi); assert.ok(r.nuits.a_fournir.length, `${quoi} : pièce nommée`);
  }
  // relevé annuel lu pour une plateforme que le bien ne liste pas : à vérifier
  const seul = b0(calcul([pSej(TROIS), pAn('booking', JUSTE), juste]));
  assert.ok(seul.aVerifier.some((/** @type {string} */ x) => /plateforme absente/.test(x)));
});

test('A25 (relecture) : même nuit sur deux plateformes = rouge, aucune clé, même si chacune égale son relevé annuel', () => {
  const bien = { id: 'biena', nom: 'Bien A', nuits: { booking: ['700001'], airbnb: ['Studio'], directs: { [AN]: [] } } };
  const airbnb = { jeu: 'k', export: { doc: 'e', nom: 'x', faits: [['fait:airbnb:y:o1:v', { reference: 'H1', date: `${AN}-07-11`, libelle_imprime: 'Studio Fictif', champs: { type: 'R', statut: 'ok', debut: `${AN}-07-11`, fin: `${AN}-07-13`, nuits: 2 } }]] } };
  const b = b0(calcul([pSej(TROIS), pAn('booking', JUSTE), pAn('airbnb', annuelA(['555', 2, [0, 0, 1, 0]]))], [bien], { airbnb }));
  assert.ok(b.preuves_annuelles.every((/** @type {any} */ p) => p.prouvee)); assert.equal(b.rouge, true); assert.equal(part(b).cle, null);
});
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function dire(/** @type {string} */ iso) { const [a, m, j] = iso.split('-'); return `${Number(j)} ${MOIS[Number(m) - 1]} ${a}`; }

test('A25 : séjours directs déclarés — nuits à prouver, jamais dans le total ; nuit déjà louée non recomptée ; année non déclarée = à compléter', () => {
  const avec = (/** @type {any} */ directs) => b0(calcul([pSej(TROIS), pAn('booking', JUSTE)], [{ ...BIEN, nuits: { ...BIEN.nuits, directs } }]));
  const d = avec({ [AN]: [{ arrivee: `${AN}-08-19`, depart: `${AN}-08-21`, raison: 'reçu en banque sans pièce' }] });
  assert.equal(d.nuits_louees, 5); assert.equal(d.nuits_a_prouver, 2); assert.equal(d.complet, true);
  assert.equal(avec({ [AN]: [{ arrivee: `${AN}-07-11`, depart: `${AN}-07-14`, raison: 'r' }] }).nuits_a_prouver, 2, 'nuit du 11 déjà louée');
  assert.equal(avec({ [AN]: [{ arrivee: `${AN}-12-31`, depart: `${AN + 1}-01-03`, raison: 'r' }] }).nuits_a_prouver, 1, 'nuits de l\'année seulement');
  const non = avec({ [AN + 1]: [] });
  assert.equal(non.complet, false); assert.ok(non.aFournir.some((/** @type {string} */ x) => /contrats/.test(x)));
  assert.throws(() => avec({ [AN]: [{ arrivee: '19/08', depart: `${AN}-08-21`, raison: 'r' }] }), /séjour direct/);
});

test('A25 : même nuit louée sur deux réservations = rouge, aucune clé', () => {
  const b = b0(calcul([pSej(resas(resa('1', `${AN}-03-01`, `${AN}-03-04`, 3), resa('2', `${AN}-03-03`, `${AN}-03-05`, 2))), pAn('booking', annuelB(['700001', 5, [2, 0, 0, 0]]))]));
  assert.equal(b.rouge, true);
  assert.equal(part(b).cle, null); assert.ok(part(b).raisons.includes('nuits-a-verifier'));
});

// ---------- clé ----------
const CLE = { bien_nuits: 'biena', motif_fec: 'BIEN A', surface: { prouvee: true, source: 'réponse' }, regle_cle: 'nuits_sur_jours' };
const PRO = { statut: { statut: 'LMP', preuves: { liasse_218: { statut: 'prouvee' } } } }, NON_PRO = { statut: { statut: 'LMNP', preuves: { liasse_218: { statut: 'prouvee' } } } };
const part = (/** @type {any} */ b, /** @type {any} */ statut = PRO, /** @type {any} */ plus = {}, an = AN) => partPriveeLmnp({ an, bien: 'bien-a', nuits: { biens: [b] }, fec: null, statut, cfg: { ...CLE, ...plus } });
const nuits = (/** @type {any} */ o = {}) => ({ bien: 'biena', complet: true, rouge: false, total: 73, nuits_louees: 73, nuits_a_prouver: 0, preuves_annuelles: [{ plateforme: 'a', prouvee: true }], aVerifier: [], aFournir: [], ...o });

test('A25 clé : nuits louées sur jours de l\'année en fraction ; année bissextile = 366 ; tout prouvé = « prouvee »', () => {
  const r = part(nuits());
  assert.deepEqual(r.cle, { num: 1, den: 5, nuits: 73, jours: 365 }); assert.equal(r.statut, 'prouvee'); assert.deepEqual(r.raisons, []); assert.deepEqual(r.cle_max, r.cle);
  assert.deepEqual(part(nuits(), PRO, {}, 2032).cle, { num: 73, den: 366, nuits: 73, jours: 366 });
  assert.match(r.methode.charges, /communes × clé/); assert.match(r.methode.frais_voyageurs, /entier/); assert.match(r.methode.amortissement, /pas réduit/);
});

test('A25 clé : nuits à prouver = clé basse et clé haute, « à prouver » ; pièces louées à l\'année = raison', () => {
  const r = part(nuits({ nuits_a_prouver: 2 }), PRO, { pieces_annee: 'bureaux' });
  assert.equal(r.cle.nuits, 73); assert.deepEqual(r.cle_max, { num: 15, den: 73, nuits: 75, jours: 365 });
  assert.equal(r.statut, 'a-prouver'); assert.deepEqual(r.raisons, ['nuits-a-prouver', 'pieces-louees-a-l-annee']);
  assert.equal(part(nuits(), PRO, { pieces_annee: 'bureaux' }).statut, 'a-prouver', 'pièces louées à l\'année seules');
});

test('A25 clé : la méthode suit le statut lu ; absent ou à prouver = raison ; non professionnel = valeur locative jamais supposée', () => {
  const sans = part(nuits(), null); assert.equal(sans.methode, null); assert.equal(sans.statut, 'a-prouver'); assert.deepEqual(sans.raisons, ['statut-loueur-a-prouver']); assert.equal(sans.cle.nuits, 73);
  assert.equal(part(nuits(), { statut: { statut: 'à prouver' } }).methode, null);
  const reserve = part(nuits(), { statut: { statut: 'LMP', preuves: { liasse_218: { statut: 'a-prouver' } } } });
  assert.equal(reserve.statut, 'a-prouver'); assert.deepEqual(reserve.raisons, ['statut-loueur-a-prouver']); assert.ok(reserve.methode);
  const n = part(nuits(), NON_PRO); assert.equal(n.statut, 'a-prouver'); assert.deepEqual(n.raisons, ['valeur-locative-a-prouver']); assert.match(n.methode.charges, /entières/); assert.equal(n.methode.valeur_locative, null);
});

test('A25 clé : aucune clé si nuits incomplètes, à vérifier, surface sans source ou règle inconnue', () => {
  for (const r of [part(nuits({ complet: false })), part(nuits({ preuves_annuelles: [] })), part(nuits({ preuves_annuelles: undefined })), part(nuits({ preuves_annuelles: [{ prouvee: true }, { prouvee: false, a_fournir: 'relevé' }] })), part(nuits({ aVerifier: ['x'] })), part(nuits(), PRO, { surface: { prouvee: false } }), part(nuits(), PRO, { surface: { prouvee: true } }), part(nuits(), PRO, { regle_cle: 'autre' }), part(nuits({ nuits_louees: undefined })), part(nuits({ nuits_louees: 400 }))]) {
    assert.equal(r.cle, null); assert.equal(r.cle_max, null); assert.equal(r.statut, 'a-prouver'); assert.ok(r.raisons.length);
  }
});

test('A25 : la fin d\'année lit le jeu du statut et le suit dans son empreinte', async () => {
  const biens = { 'bien-a': CLE };
  const fx = (/** @type {string | null} */ cleStatut) => ({ jeuActif: async (/** @type {string} */ r) => (r === 'nuits' ? { cle: 'jn', valeur: { biens: [nuits()] } } : r === 'statutbic' && cleStatut ? { cle: cleStatut, valeur: PRO } : null), faitsDuDoc: async () => [] });
  const e = { an: AN, fec: [], lignes: [], precA: null, pages: null, journauxOuverture: ['AN'], reglesBilan: [], biens };
  const a = await finLmnpBase({ ...e, fx: fx('s1') }), sans = await finLmnpBase({ ...e, fx: fx(null) });
  assert.equal(a.part_privee['bien-a'].statut, 'prouvee'); assert.equal(sans.part_privee['bien-a'].statut, 'a-prouver');
  assert.equal(a.sources.statut_jeu, 's1'); assert.notEqual(a.sources_sha, sans.sources_sha);
  assert.equal(await signatureFinLmnp({ fx: fx('s1'), an: AN, precA: null }), a.sources_sha);
});

// ---------- rangement ----------
const memoire = () => { /** @type {Map<string, any>} */ const m = new Map(); return {
  inserer: async (/** @type {[string, any][]} */ l) => { const s = new Set(); for (const [k, v] of l) if (!m.has(k)) { m.set(k, JSON.parse(JSON.stringify(v))); s.add(k); } return s; },
  lire: async (/** @type {string[]} */ c) => new Map(c.filter((k) => m.has(k)).map((k) => [k, m.get(k)])),
  tranche: async (/** @type {string} */ p, /** @type {number} */ n) => [...m].filter(([k]) => k.startsWith(p)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, n).map(([cle, valeur]) => ({ cle, valeur })) }; };

test('A25 rangement : pièces lues une fois ; fichier changé relu ; panne d\'OneDrive = rien d\'écrit ; pièce illisible comptée ; recherche', async () => {
  const faits = creerFaits(memoire()), annee = 2025; // fin jamais datée dans le futur
  const csv = TROIS.replaceAll(String(AN), String(annee));
  const contenus = /** @type {Record<string, string>} */ ({ S1: csv, A1: JUSTE }); let modifie = '2026-11-01T00:00:00Z', telecharges = 0;
  const piecesNuits = { sources: [{ id: 's', sorte: 'sejours', plateforme: 'booking', dossier: 'D{aa}', motif: '^{an} - resas' }, { id: 'a', sorte: 'annuel', plateforme: 'booking', dossier: 'D{aa}', motif: '^{an} - annuel é' }] };
  const lister = async (/** @type {string} */ _at, /** @type {string} */ d) => { assert.match(d, /\/D25$/); return [{ nom: '2025 - resas.csv', id: 'S1', modifie }, { nom: '2025 - annuel é.csv'.normalize('NFD'), id: 'A1', modifie }, { nom: 'autre.csv', id: 'Z', modifie }]; };
  const d = { faits, config: cfg([{ ...BIEN, nuits: { ...BIEN.nuits, directs: { [annee]: [] } } }]), at: 'jeton', piecesNuits, lister, telecharger: async (/** @type {string} */ _a, /** @type {string} */ id) => { telecharges++; return Buffer.from(contenus[id]); } };
  const r1 = await rangerNuits(annee, { ...d, maintenant: new Date('2026-12-01T00:00:00Z') });
  assert.equal(r1.deja, false); assert.equal(r1.pieces, 2); assert.equal(r1.piecesIllisibles, 0); assert.equal(r1.moisComplets, 12); assert.equal(telecharges, 2);
  const r2 = await rangerNuits(annee, { ...d, maintenant: new Date('2026-12-02T00:00:00Z') });
  assert.equal(r2.deja, true); assert.equal(r2.ecrites, 0); assert.equal(telecharges, 2, 'rien relu');
  const v = await chercherNuits(annee, {}, faits);
  assert.equal(v.enPlus.biens[0].nuits_louees, 5); assert.equal(v.enPlus.biens[0].preuves_annuelles[0].prouvee, true);
  const avant = (await faits.jeuActif('nuits', annee))?.cle;
  await assert.rejects(rangerNuits(annee, { ...d, lister: async () => { throw new Error('OneDrive 503'); } }), /503/);
  modifie = '2026-11-02T00:00:00Z'; contenus.S1 = `${csv}\ncoupée`;
  await assert.rejects(rangerNuits(annee, { ...d, telecharger: async () => { throw new Error('téléchargement 503'); } }), /503/);
  assert.equal((await faits.jeuActif('nuits', annee))?.cle, avant, 'panne : ancien jeu gardé');
  const r3 = await rangerNuits(annee, { ...d, maintenant: new Date('2026-12-03T00:00:00Z') });
  const nb = telecharges, r4 = await rangerNuits(annee, { ...d, maintenant: new Date('2026-12-04T00:00:00Z') });
  assert.equal(telecharges, nb + 1, 'pièce illisible réessayée, l\'autre non'); assert.equal(r4.ecrites, 0);
  assert.equal(r3.piecesIllisibles, 1); assert.equal(r3.moisComplets, 0); assert.ok(!/Fictif/.test(JSON.stringify(r3)));
});

test('A25 config : sources, statuts et rattachements des vraies règles ; aucun « autres » pour une année déclarée ; route avec jeton', async () => {
  const c = configNuits(), inter = JSON.parse(lire('config/intermediaires.json')).piecesNuits;
  assert.ok(c.pieces && Object.values(c.pieces.statuts).every((v) => ['ok', 'annulee'].includes(String(v))));
  assert.ok(c.biens.some((/** @type {any} */ b) => b.nuits.directs)); assert.ok(inter.sources.length >= 4);
  const noms = ['2025 - Booking - Relevé des réservations juin.csv', '2025 - Booking - Relevé de réservations - X.csv', '2025 - Booking - Relevé fiscal DAC7 (X).csv', '2025 - Airbnb - Export annuel des revenus - X.csv', '2025 - Abritel - Rapport annuel transmis aux impots - Tous biens.pdf'];
  const l = await listerPiecesNuits('j', 2025, { lister: async () => noms.map((nom, i) => ({ nom, id: `i${i}` })) });
  assert.deepEqual([...new Set(l.map((x) => x.nom))].sort(), [...noms].sort());
  assert.deepEqual(await listerPiecesNuits('j', 2026, { lister: async () => noms.map((nom, i) => ({ nom, id: `i${i}` })) }), []);
  assert.match(lire('api/compta.js'), /rangerNuits\(Number\(u\.get\('an'\)\), \{ at \}\)/);
  assert.ok(cleJeu('nuits', AN, {}) && cleFin('nuits', AN, T0));
});
