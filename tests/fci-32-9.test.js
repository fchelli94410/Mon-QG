// Lot FCI-32-9 (fiche docs/lancements/LOT-FCI-32-9.json, avis « pro » avant le code) : loyers du bureau (famille 6), avenant signé
// rangé en base, raison vraie, sans lien. Seul fait lu : la fiche de pièce « piece_lue:<empreinte de config> » (noms non vides) ;
// le scan n'est jamais relu, son texte OCR jamais lu. Aucun lien, aucune preuve, aucun statut, aucun montant ne change.
// Tests écrits avant le code. Données inventées : comptes, libellés, montants, dates, empreintes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jugerBanqueEntite, jeuBanqueEntite, reglesDe, RAISONS, VERSION_BANQUE_ENTITE, entreesAvenant, texteAvenant, partieAvenant, AVENANT_RANGE } from '../compta/faits/banque-entite.js';
import { calculerCa3, VERSION_CA3, TEXTES_HC, CASES } from '../compta/faits/ca3-entite.js';
import { avenantsRanges } from '../api/_compta_faits_releves.js';
import { creerFaits, stockageMemoire, cleJeu } from '../api/_faits.js';

const AN = 2029; // inventé
const SCAN = 'c'.repeat(64), AUTRE = 'd'.repeat(64); // inventé
const EFFET_VU = '2027-01-01'; // inventé
const ENTREE = { id: 'loyer', lecteur: 'attestation-loyer', compte: 'cpt', familles: [], avenant_scan: SCAN, avenant_effet_vu: EFFET_VU }; // inventé
const CFG = { regles: [{ id: 'loyer-x', sens: 'debit', libelle: 'loyer x', famille: 6, categorie: { type: 'societe' } }], documents: [ENTREE] }; // inventé
const LIGNES = Array.from({ length: 12 }, (_, m) => ({ id: `l${m + 1}`, compte: 'cpt', date: `${AN}-${String(m + 1).padStart(2, '0')}-05`, montant: -45600, libelle: 'loyer x bureau' })); // inventé
const ATT = (/** @type {any} */ lecture) => ({ id: 'loyer', lecteur: 'attestation-loyer', compte: 'cpt', familles: [], jeu: 'jeu-x', doc: 'doc:e:attestation-loyer-v1', lecture }); // inventé
const LU_AUTRE = { nature: 'attestation', effet: '2025-05-01', periode: String(AN), mensuel: 45600 }; // inventé
const LU_EGAL = { ...LU_AUTRE, effet: EFFET_VU }; // inventé
const PARTIE_AUTRE = `${AVENANT_RANGE}, attestation ${AN} en base avec une autre date d'effet : lien à confirmer`;
const PARTIE_EGAL = `${AVENANT_RANGE}, attestation ${AN} en base : lien à confirmer`;
const PARTIE_SEULE = `${AVENANT_RANGE} : lien à confirmer`;
const SUITE = ' ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)';
const av = (/** @type {boolean} */ range, cfg = CFG) => entreesAvenant(cfg).map((e) => ({ ...e, range }));
const juge = (/** @type {any} */ o = {}) => jugerBanqueEntite({ an: AN, lignes: LIGNES, cfg: CFG, annuels: [ATT(LU_AUTRE)], avenants: av(true), ...o });
const raisons = (/** @type {any} */ j) => j.lignes.map((/** @type {any} */ l) => l.raison);

test('32-9 versions : banque-entite-16 et ca3-entite-9', () => {
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19');
  assert.equal(VERSION_CA3, 'ca3-entite-10');
});

test('32-9 cas 1 : 12 loyers, scan rangé, attestation contrôlée d\'une autre date d\'effet : raison vraie, a-prouver, preuve null', () => {
  const j = juge();
  assert.equal(j.lignes.length, 12);
  for (const l of j.lignes) {
    assert.equal(l.raison, `loyer du bureau : ${PARTIE_AUTRE}${SUITE}`);
    assert.equal(l.statut, 'a-prouver');
    assert.equal(l.preuve, null);
  }
  assert.equal(j.parStatut.reliee.lignes, 0);
});

test('32-9 scan non rangé (ou rangement échoué) : RAISONS[6] partout, aucun « rangé en base »', () => {
  for (const o of [{ avenants: av(false) }, { avenants: [] }, {}]) {
    const j = jugerBanqueEntite({ an: AN, lignes: LIGNES, cfg: CFG, annuels: [ATT(LU_AUTRE)], ...o });
    for (const r of raisons(j)) { assert.equal(r, `${RAISONS[6]}${SUITE}`); assert.ok(!r.includes('rangé en base')); }
  }
});

test('32-9 scan rangé, attestation absente, non contrôlée ou effet non lu : forme sans attestation', () => {
  for (const annuels of [[], [{ ...ATT(null), doc: null }], [ATT({ ...LU_AUTRE, effet: null })], [ATT({ ...LU_AUTRE, periode: null })]]) {
    for (const r of raisons(juge({ annuels }))) assert.equal(r, `loyer du bureau : ${PARTIE_SEULE}${SUITE}`);
  }
});

test('32-9 attestation seule (scan non rangé) : raison actuelle, aucune preuve', () => {
  const j = juge({ avenants: av(false) });
  for (const l of j.lignes) { assert.equal(l.raison, `${RAISONS[6]}${SUITE}`); assert.equal(l.preuve, null); assert.equal(l.statut, 'a-prouver'); }
});

test('32-9 dates égales : « attestation <an> en base », jamais « autre date d\'effet »', () => {
  for (const r of raisons(juge({ annuels: [ATT(LU_EGAL)] }))) assert.equal(r, `loyer du bureau : ${PARTIE_EGAL}${SUITE}`);
});

test('32-9 date d\'effet de l\'avenant absente ou mal formée en config : forme sans attestation', () => {
  for (const effet of [undefined, '', '01/01/2027', '2027-1-1', 20270101]) {
    const e = { ...ENTREE }; if (effet === undefined) delete (/** @type {any} */ (e)).avenant_effet_vu; else (/** @type {any} */ (e)).avenant_effet_vu = effet;
    const cfg = { ...CFG, documents: [e] };
    const j = jugerBanqueEntite({ an: AN, lignes: LIGNES, cfg, annuels: [ATT(LU_AUTRE)], avenants: av(true, cfg) });
    for (const r of raisons(j)) assert.equal(r, `loyer du bureau : ${PARTIE_SEULE}${SUITE}`);
  }
});

test('32-9 empreinte de config : liste, majuscules, trop courte, absente = entrée ignorée ; une seule empreinte compte', () => {
  for (const s of [[SCAN, AUTRE], SCAN.toUpperCase(), 'c'.repeat(63), null, undefined]) {
    const e = { ...ENTREE, avenant_scan: s };
    assert.deepEqual(entreesAvenant({ documents: [e] }), []);
  }
  assert.deepEqual(entreesAvenant({ documents: [ENTREE] }), [{ id: 'loyer', compte: 'cpt', scan: SCAN, effetVu: EFFET_VU }]);
  assert.deepEqual(entreesAvenant({ documents: [ENTREE, { ...ENTREE, id: 'loyer2' }] }), []); // deux entrées sur le même compte : ignorées
  assert.deepEqual(entreesAvenant(null), []);
});

test('32-9 fait lu en base : une seule clé piece_lue:<empreinte de config> ; noms non vides ; autre copie sans effet ; texte OCR jamais lu', async () => {
  const st = stockageMemoire(), lues = /** @type {string[][]} */ ([]);
  const espion = { ...st, lire: async (/** @type {string[]} */ c) => { lues.push(c); return st.lire(c); } };
  const faits = creerFaits(espion);
  assert.deepEqual(await avenantsRanges(CFG, faits), [{ id: 'loyer', compte: 'cpt', scan: SCAN, effetVu: EFFET_VU, range: false }]);
  await st.inserer([[`piece_lue:${AUTRE}`, { noms: ['copie.pdf'] }], [`texte-piece:${SCAN}`, { texte: 'x' }]]); // inventé : autre copie, texte seul
  assert.equal((await avenantsRanges(CFG, faits))[0].range, false);
  await st.inserer([[`piece_lue:${SCAN}`, { noms: [], texte: false }]]); // inventé : fiche illisible (noms vide)
  assert.equal((await avenantsRanges(CFG, faits))[0].range, false);
  const st2 = stockageMemoire(); await st2.inserer([[`piece_lue:${SCAN}`, { noms: ['scan.pdf'], texte: false }]]); // inventé
  const lues2 = /** @type {string[][]} */ ([]);
  const f2 = creerFaits({ ...st2, lire: async (/** @type {string[]} */ c) => { lues2.push(c); return st2.lire(c); } });
  assert.equal((await avenantsRanges(CFG, f2))[0].range, true);
  assert.deepEqual(lues2, [[`piece_lue:${SCAN}`]]);
  for (const c of lues.flat()) assert.ok(!c.startsWith('texte-piece:'));
  const st3 = stockageMemoire(); await st3.inserer([[`piece_lue:${SCAN}`, 'pas un objet']]); // inventé
  assert.equal((await avenantsRanges(CFG, creerFaits(st3)))[0].range, false);
});

test('32-9 panne : base muette pendant la lecture = erreur rendue, jamais « non rangé »', async () => {
  const faits = creerFaits({ ...stockageMemoire(), lire: async () => { throw new Error('base 503 muette'); } });
  await assert.rejects(() => avenantsRanges(CFG, faits), /base 503/);
});

test('32-9 aucune entrée avec empreinte (CHELSY) : aucune lecture de base', async () => {
  let n = 0;
  const faits = creerFaits({ ...stockageMemoire(), lire: async () => { n++; return new Map(); } });
  assert.deepEqual(await avenantsRanges({ documents: [{ id: 'loyer', compte: 'c', familles: [6] }] }, faits), []);
  assert.deepEqual(await avenantsRanges(reglesDe('CHELSY'), faits), []);
  assert.equal(n, 0);
});

test('32-9 ordre des raisons : jugerLoyers, annulation ambiguë et lignes reliées gagnent ; autre compte et autre exercice inchangés', () => {
  // entrée de documents de famille 6 sur le compte (convention lue) : la raison de jugerLoyers gagne
  const conv = { id: 'conv', lecteur: 'convention-loyer', compte: 'cpt', familles: [6], doc: null, lecture: null };
  for (const r of raisons(juge({ annuels: [ATT(LU_AUTRE), conv] }))) assert.ok(r.startsWith('loyer du bureau : aucune convention de loyer lue et contrôlée'), r);
  // convention contrôlée qui relie : ligne reliée, raison PAR_CONVENTION, jamais le texte de l'avenant
  const conv2 = { ...conv, doc: 'doc:k:convention-loyer-v1', lecture: { mensuel: 45600, effet: `${AN}-01-01`, preteur: 'bureau' } }; // inventé
  const j2 = juge({ annuels: [ATT(LU_AUTRE), conv2] });
  for (const l of j2.lignes) { assert.equal(l.statut, 'reliee'); assert.ok(!String(l.raison).includes('rangé en base')); }
  // autre compte et autre exercice
  const lignes = [{ id: 'o1', compte: 'autre', date: `${AN}-03-05`, montant: -45600, libelle: 'loyer x bureau' }, { id: 'o2', compte: 'cpt', date: `${AN - 1}-12-05`, montant: -45600, libelle: 'loyer x bureau' }]; // inventé
  const j3 = juge({ lignes });
  assert.deepEqual(j3.lignes.map((/** @type {any} */ l) => [l.id, l.raison]), [['o1', `${RAISONS[6]}${SUITE}`]]);
  // jambe en face trouvée : même suite qu'avant (l.268)
  const autres = [{ id: 'a1', compte: 'z', date: `${AN}-01-05`, montant: 45600, libelle: 'loyer recu' }]; // inventé
  const j4 = juge({ autres });
  assert.ok(j4.lignes[0].raison.startsWith(`loyer du bureau : ${PARTIE_AUTRE} ; ligne de montant opposé trouvée (`), j4.lignes[0].raison);
});

test('32-9 motif ancré : les trois formes seulement, avec ou sans suite, jamais une égalité de toute la raison', () => {
  for (const p of [PARTIE_AUTRE, PARTIE_EGAL, PARTIE_SEULE]) {
    assert.equal(partieAvenant(`loyer du bureau : ${p}`), p);
    assert.equal(partieAvenant(`loyer du bureau : ${p}${SUITE}`), p);
    assert.equal(partieAvenant(`loyer du bureau : ${p} ; ligne de montant opposé trouvée (z|1), candidate non prouvée`), p);
  }
  for (const r of [null, undefined, '', RAISONS[6], `x loyer du bureau : ${PARTIE_SEULE}`, `loyer du bureau : ${PARTIE_SEULE} de trop`,
    `loyer du bureau : ${AVENANT_RANGE}, attestation 25 en base : lien à confirmer`, `loyer du bureau : ${AVENANT_RANGE}, attestation 20250 en base : lien à confirmer`,
    `loyer du bureau : ${AVENANT_RANGE}`]) assert.equal(partieAvenant(/** @type {any} */ (r)), null, String(r));
  assert.equal(texteAvenant({ range: false, effetVu: EFFET_VU, attestation: LU_AUTRE }), null);
});

// ---------- TVA (compta/faits/ca3-entite.js) ----------
const HC = [{ famille: 6, nature: 'loyer', texte: 'CGI art. inventé', libelle: 'hors champ ou exonéré', piece: 'bail' }]; // inventé
const TVA = { collectee: [12], deductible: [2], bloquentCollectee: ['sans-regle'], bloquentDeductible: [6, 'sans-regle'], motifPaiement: 'TVA1-(\\d\\d)(\\d{4})-3310CA3', arrondi: null, horsChamp: HC, source: 'inventé' };
const SOC = { fec: { premierExercice: AN + 1 }, ventes: { exigibilite: 'encaissements', exigibiliteSource: 'inventé' } };
const ca3 = (/** @type {any[]} */ lignes) => calculerCa3({ an: AN, lignes, ventes: [], factures: [], societe: SOC, tvaCfg: TVA, relevesComplet: true });
const versCa3 = (/** @type {any} */ j) => j.lignes.map((/** @type {any} */ l) => ({ ...l, libelle: l.libelle }));
const nombres = (/** @type {any} */ r) => ({ cases: r.trimestres.map((/** @type {any} */ q) => [q.statut, q.comparaison_ca3, CASES.map((c) => [q.cases[c].statut, q.cases[c].valeur])]),
  tot: [r.totaux.collectee.valeur, r.totaux.collectee.statut, r.totaux.deductible.valeur, r.totaux.deductible.statut],
  ctl: [r.controle_annuel.statut, r.controle_annuel.gauche, r.controle_annuel.droite, r.controle_annuel.ecart, r.controle_annuel.causes.lignes.length],
  hc: r.trimestres.flatMap((/** @type {any} */ q) => q.hors_champ || q.hc || []).map((/** @type {any} */ h) => [h.id, h.statut, h.preuve]) });
const BAIL = `${TEXTES_HC.prefixe} : loyer (CGI art. inventé), bail en attente`;

test('32-9 TVA : « bail en attente » remplacé à la même place par la partie avenant ; valeurs, statuts, hc et écart inchangés', () => {
  const avant = ca3(versCa3(juge({ avenants: av(false) }))), apres = ca3(versCa3(juge()));
  assert.deepEqual(nombres(apres), nombres(avant));
  const rd = (/** @type {any} */ r) => r.trimestres.flatMap((/** @type {any} */ q) => q.cases.deductible.raisons);
  const md = (/** @type {any} */ r) => r.trimestres.flatMap((/** @type {any} */ q) => q.cases.deductible.manque || []);
  assert.equal(rd(avant).filter((x) => x.startsWith(BAIL)).length, 12);
  const neuf = `${TEXTES_HC.prefixe} : loyer (CGI art. inventé), ${PARTIE_AUTRE}`;
  assert.deepEqual(rd(apres), rd(avant).map((x) => x.replace(BAIL, neuf)));
  assert.equal(rd(apres).filter((x) => x.startsWith(`${neuf} le ${AN}-`)).length, 12); // une par ligne : le Set ne fusionne pas deux dates
  assert.deepEqual(md(apres).map((m) => m.raison), md(avant).map((m) => (m.raison === BAIL ? neuf : m.raison)));
  assert.deepEqual(apres.controle_annuel.causes.lignes.filter((/** @type {any} */ x) => x.raison === neuf).length, 12);
});

test('32-9 TVA : formes égale et sans attestation reprises ; raison non reconnue = « bail en attente »', () => {
  const r1 = ca3(versCa3(juge({ annuels: [ATT(LU_EGAL)] })));
  assert.ok(r1.trimestres[0].cases.deductible.raisons.includes(`${TEXTES_HC.prefixe} : loyer (CGI art. inventé), ${PARTIE_EGAL} le ${AN}-01-05`));
  const r2 = ca3(versCa3(juge({ annuels: [] })));
  assert.ok(r2.trimestres[0].cases.deductible.raisons.includes(`${TEXTES_HC.prefixe} : loyer (CGI art. inventé), ${PARTIE_SEULE} le ${AN}-01-05`));
  const l = { id: 'z', compte: 'cpt', date: `${AN}-02-05`, montant: -100, famille: 6, statut: 'a-prouver', preuve: null, raison: `loyer du bureau : ${PARTIE_SEULE} en trop`, libelle: 'x' }; // inventé
  assert.ok(ca3([l]).trimestres[0].cases.deductible.raisons.includes(`${BAIL} le ${AN}-02-05`));
});

test('32-9 CHELSY : sortie égale à celle du code de la base (banque-entite-15), avenants forgés ignorés (aucune empreinte d\'avenant en config)', () => {
  const cfg = reglesDe('CHELSY');
  assert.deepEqual(entreesAvenant(cfg), []);
  const lignes = [{ id: 'l1', compte: 'c', date: `${AN}-02-01`, montant: -12000, libelle: 'prlv quelconque' }, { id: 'l2', compte: 'c', date: `${AN}-03-01`, montant: 50000, libelle: 'vir recu' },
    { id: 'l3', compte: 'chelsy-ca-courant', date: `${AN}-04-05`, montant: -45600, libelle: 'vir loyer ci avril' }, { id: 'l4', compte: 'chelsy-ca-courant', date: `${AN}-05-05`, montant: -45600, libelle: 'vir loyer ci mai' }]; // inventé
  const forges = [{ id: 'loyer', compte: 'chelsy-ca-courant', scan: 'e'.repeat(64), effetVu: EFFET_VU, range: true }]; // inventé : entrée et compte de CHELSY, empreinte absente de sa config
  // sortie figée, calculée par compta/faits/banque-entite.js de la base du lot (8de33548, banque-entite-15) sur ces mêmes lignes
  const SANS = 'aucune règle écrite ne couvre ce libellé (rien par défaut)';
  const L6 = 'nature non prouvée : loyer du bureau (pièce à fournir : convention et quittance de l\'exercice) ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)';
  const BASE = [['l1', null, 'a-prouver', SANS, null], ['l2', null, 'a-prouver', SANS, null], ['l3', 6, 'a-prouver', L6, null], ['l4', 6, 'a-prouver', L6, null]];
  for (const o of [{}, { avenants: [] }, { avenants: forges }]) {
    const j = jugerBanqueEntite({ an: AN, lignes, cfg, ...o });
    assert.deepEqual(j.lignes.map((/** @type {any} */ l) => [l.id, l.famille, l.statut, l.raison, l.preuve]), BASE);
  }
});

test('32-9 config réelle FCI : une seule entrée d\'avenant, empreinte et date bien formées, familles [] gardé, source écrite ; aucun montant', () => {
  const cfg = reglesDe('FCI');
  const es = entreesAvenant(cfg);
  assert.equal(es.length, 1);
  assert.match(es[0].scan, /^[0-9a-f]{64}$/);
  assert.match(String(es[0].effetVu), /^\d{4}-\d\d-\d\d$/);
  const e = cfg.documents.find((/** @type {any} */ d) => d.id === es[0].id);
  assert.deepEqual(e.familles, []);
  assert.ok(typeof e._avenant === 'string' && e._avenant.includes('lire_piece_jointe') && e._avenant.includes('FCI-32-9'));
  assert.ok(!/n'existe qu'en document Word non signé/.test(e._source));
  assert.ok(!/\d+\s*€/.test(e._avenant));
});

test('32-9 jeu du classement : la clé (jeu[0]) change avec la raison, scan rangé ou non ; seule la colonne raison diffère', () => {
  const fci = reglesDe('FCI'), [e] = entreesAvenant(fci); // entrée réelle de config (compte et empreinte lus, jamais recopiés ici)
  const lignes = Array.from({ length: 3 }, (_, m) => ({ id: `k${m + 1}`, compte: e.compte, date: `${AN}-0${m + 1}-05`, montant: -45600, libelle: 'vir loyer fci inventé' })); // inventé
  const jeu = (/** @type {boolean} */ range) => jeuBanqueEntite('FCI', AN, { lignes, releves: 'rel-x', avenants: [{ ...e, range }] }, new Date('2030-01-01T00:00:00Z')).jeu;
  const [ouiCle, oui] = jeu(true), [nonCle, non] = jeu(false);
  assert.equal(jeu(true)[0], ouiCle); // même entrée = même clé
  assert.notEqual(ouiCle, nonCle);
  const iR = oui.colonnes.indexOf('raison');
  for (const l of oui.lignes) assert.ok(String(l[iR]).startsWith(`loyer du bureau : ${PARTIE_SEULE}`));
  for (const l of non.lignes) assert.ok(!String(l[iR]).includes('rangé en base'));
  // traçabilité : la fiche de pièce lue est portée par le jeu (rangée ou non)
  assert.deepEqual(oui.pieces_avenant, [{ entree: e.id, piece: `piece_lue:${e.scan}`, rangee: true }]);
  assert.deepEqual(non.pieces_avenant, [{ entree: e.id, piece: `piece_lue:${e.scan}`, rangee: false }]);
  const sansRaison = (/** @type {any} */ c) => ({ ...c, pieces_avenant: null, lignes: c.lignes.map((/** @type {any[]} */ l) => l.filter((_, i) => i !== iR)) });
  assert.deepEqual(sansRaison(oui), sansRaison(non));
  // la raison seule change la clé : contenu « rangé » dont seule la colonne raison est remise à celle du « non rangé »
  const memeRaison = { ...oui, lignes: oui.lignes.map((/** @type {any[]} */ l, k) => l.map((x, i) => (i === iR ? non.lignes[k][iR] : x))) };
  assert.equal(cleJeu('classement-fci', AN, oui), ouiCle);
  assert.notEqual(cleJeu('classement-fci', AN, memeRaison), ouiCle);
});

test('32-9 ligne 312 de ca3-entite.js inchangée (statut du trimestre) ; avenants lus par l\'api pour le classement', () => {
  const t = readFileSync(new URL('../compta/faits/ca3-entite.js', import.meta.url), 'utf8');
  assert.ok(t.includes("statut: ap.length ? 'a-prouver' : 'a-comparer : CA3 introuvable'"));
  const s = readFileSync(new URL('../api/_compta_faits_releves.js', import.meta.url), 'utf8');
  assert.ok(/avenantsRanges\(reglesDe\(entite\), faits\)/.test(s));
});
