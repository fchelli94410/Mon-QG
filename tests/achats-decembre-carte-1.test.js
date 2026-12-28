// Lot achats-decembre-carte-1 (étape 77, lot A) : achats de carte datés de décembre et débités en janvier, branchés dans le journal LMNP.
// Écrit AVANT le code, un essai par cas réel et par panne de docs/lancements/LOT-achats-decembre-carte-1.json, et un essai bloquant par
// limite (jamais prouvée, nombre montré, bloque, un seul mécanisme, pas d'écran). Données INVENTÉES (dépôt public) : exercice 2030 et 2031,
// banques, comptes, vendeurs, montants (centimes) et empreintes inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { veilleCloture, codesAchatsDecembre, VERSION_VEILLE, MOTIFS_ACHATS } from '../compta/preuves/veille-cloture.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { VERSION_RELEVES, REGLES_JEU_RELEVES } from '../compta/faits/releves.js';
import { REGLAGES, jugerJournal } from '../compta/preuves/journal-validable.js';
import { attenduDe } from '../compta/preuves/forme-journaux.js';
import { JEUX_PLATEFORMES, restesIntermediaires } from '../compta/preuves/journal-plateformes.js';
import { RAISONS } from '../compta/preuves/journal-message.js';
import { copie, juste } from './monde-journaux-justes.js';

const req = createRequire(import.meta.url), FORME = req('../config/forme-journaux.json');
const AN = 2030; // inventé
const REGLES = {
  version: 'veille-cloture-2',
  interets: '^\\[date imprimée : \\d{2}/\\d{2}/\\d{4}\\] \\| INTERETS DEBITEURS\\b',
  banques: {
    BQA: { carte: 'jour-imprime', forme_carte: '^CARTE (?<j>\\d{2})/(?<m>\\d{2})(?:/(?<a>\\d{2}|\\d{4}))? ', dates: '(?<!\\d)\\d{2}/\\d{2}(?:/\\d{2}(?:\\d{2})?)?(?!\\d)', pas_carte: ['^VIR '], frais_change: ['^FRAIS DEVISE '] }
  }
};
const releve = (e, du = '2031-01-01', au = '2031-01-31', operations = 0) => ({ doc: `x:${e}`, du, au, equilibre: true, operations });
const jeu = (comptes) => ({ version_code: VERSION_RELEVES, regles_jeu: REGLES_JEU_RELEVES, comptes, docs: [], a_prouver: [] });
const cpt = (compte, releves) => ({ compte, banque: 'BQA', chaine: true, debut_couvert: true, fin_couverte: true, releves, cartes: [] });
const E1 = 'e'.repeat(64); // inventé
let rang = 0;
const ligne = (libelle, montant, date_op = '2031-01-05', releveE = E1, compte = 'cpt-a') => ({ releve: releveE, rang: ++rang, version_lecteur: VERSION_LECTEUR, compte, date_op, montant, libelle }); // inventé
const facture = (cle, vendeur, montant, date) => ({ cle, type: 'facture', vendeur, montant, montant_verifie: true, devise: 'EUR', date }); // inventé
/** situation couverte : ids des lignes « banque|empreinte|rang », relevé de janvier au bon nombre d'opérations */
function sit(lignes, plus = {}) {
  rang = 0; lignes.forEach((l, i) => { l.rang = i + 1; l.id = `BQA|${l.releve}|${l.rang}`; });
  return {
    aujourdhui: '2031-03-01', regles: REGLES, entite: 'LMNP',
    comptes: [{ id: 'cpt-a', banque: 'BQA', entites: ['LMNP'], debut: '2030-01-01', fin: null }],
    clos: jeu([cpt('cpt-a', [releve('d'.repeat(64), '2030-12-01', '2030-12-31', 0)])]),
    suivant: jeu([cpt('cpt-a', [releve(E1, '2031-01-01', '2031-01-31', lignes.filter((l) => l.releve === E1).length)])]),
    lignes, pieces: { clos: [], suivant: [] }, liens: [], detteCarte: { an: AN, etat: 'sans-carte', comptes: [] }, dettesEcrites: [], ...plus
  };
}
const V = (lignes, plus) => veilleCloture(AN, sit(lignes, plus));

// ---------- module (changements du lot) ----------
test('version du module montée', () => { assert.equal(VERSION_VEILLE, 'veille-cloture-3'); }); // lot raisons-veille-1

test('cas 1 : achat daté de décembre sans facture : à prouver, motif nommé, id « banque|empreinte|rang », ni montant ni libellé', () => {
  const r = V([ligne('CARTE 30/12 LOCATOUT', -4200)]); // inventé
  assert.equal(r.etat, 'lu'); assert.equal(r.operations.length, 1);
  const o = r.operations[0];
  assert.equal(o.id, `BQA|${E1}|1`); assert.equal(o.statut, 'aucune-facture-trouvee'); assert.ok(!('montant' in o) && !('libelle' in o));
  assert.deepEqual(codesAchatsDecembre(r), [{ code: 'achats-de-decembre-a-prouver', nombre: 1 }]);
});

test('cas 2 : facture de l\'exercice unique au centime : à écrire, bloquant, facture citée', () => {
  const r = V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: { clos: [facture('f1#1', 'Locatout', 4200, '2030-12-31')], suivant: [] } }); // inventé
  assert.equal(r.operations[0].statut, 'facture-de-l-exercice'); assert.deepEqual(r.operations[0].pieces, ['f1#1']);
  assert.deepEqual(codesAchatsDecembre(r), [{ code: 'achats-de-decembre-a-ecrire', nombre: 1 }]);
});

test('cas 3 : frais de change, forme inconnue, date illisible, intérêts : jamais perdus, comptés par motif dans « à prouver »', () => {
  const r = V([ligne('FRAIS DEVISE X', -100), ligne('PAIEMENT INCONNU', -200), ligne('CARTE 31/12/2030 31/12 Y', -300), ligne('[date imprimée : 31/12/2030] | INTERETS DEBITEURS AU 31 12', -50, '2031-01-02')]); // inventé
  const m = Object.fromEntries(MOTIFS_ACHATS.map((k) => [k, r.operations.filter((o) => o.motif === k).length]));
  assert.equal(m['frais-de-change'], 1); assert.equal(m['forme-non-reconnue'], 1); assert.equal(m['date-illisible'], 1); assert.equal(m.interets, 1);
  assert.deepEqual(codesAchatsDecembre(r), [{ code: 'achats-de-decembre-a-prouver', nombre: 4 }]);
});

test('cas lignes « pas carte » : hors de A, comptées sans montant', () => {
  const r = V([ligne('VIR LOYER', 5000), ligne('VIR X', -10)]); // inventé
  assert.equal(r.operations.length, 0); assert.equal(r.pas_carte, 2);
  assert.deepEqual(codesAchatsDecembre(r), [{ code: 'achats-de-decembre-carte-lus' }]);
});

test('cas 4 : janvier pas lu (relevé manquant, non équilibré, dates illisibles, ligne de janvier hors relevé retenu) : non-lus', () => {
  const s = sit([ligne('CARTE 30/12 A', -10)]); // inventé
  s.suivant.comptes[0].releves[0].equilibre = false;
  assert.deepEqual(codesAchatsDecembre(veilleCloture(AN, s)), [{ code: 'achats-de-decembre-non-lus' }]);
  const d = sit([ligne('CARTE 30/12 A', -10)]); d.suivant.comptes[0].releves.push({ doc: 'x:' + 'f'.repeat(64), du: '2031-01', au: null, equilibre: true, operations: 0 }); // inventé
  const rd = veilleCloture(AN, d); assert.equal(rd.etat, 'inconnu'); assert.ok(rd.raisons.some((x) => /dates illisibles/.test(x)), rd.raisons.join(' ; '));
  const h = sit([ligne('CARTE 30/12 A', -10)]); h.lignes.push({ ...ligne('CARTE 29/12 B', -20, '2031-01-07', 'c'.repeat(64)), id: 'BQA|c|1' }); // inventé
  const rh = veilleCloture(AN, h); assert.equal(rh.etat, 'inconnu');
  assert.deepEqual(codesAchatsDecembre({ etat: 'inconnu' }), [{ code: 'achats-de-decembre-non-lus' }]);
});

test('cas 6 : liens non lus ou illisibles = inconnu ; lien groupé relie chacune de ses lignes ; part « #n » de la même ligne = même paiement', () => {
  const p = { clos: [facture('f1#1', 'Locatout', 4200, '2030-12-31')], suivant: [] }; // inventé
  for (const liens of [null, [42], [{ piece: 'f1#1' }], [{ piece: 'f1#1', ligne: 'x', lignes: 'y' }]]) assert.equal(V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: p, liens }).etat, 'inconnu', JSON.stringify(liens)); // inventé
  const id = `BQA|${E1}|1`;
  const meme = V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: p, liens: [{ piece: 'f1#1', ligne: `${id}#2` }] }); // inventé
  assert.equal(meme.operations[0].statut, 'facture-de-l-exercice');
  const groupe = V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: p, liens: [{ piece: 'f1#1', ligne: 'BQA|autre|9', lignes: ['BQA|autre|9', id] }] }); // inventé
  assert.equal(groupe.operations[0].statut, 'facture-de-l-exercice', 'le groupe contient cette ligne');
  const autre = V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: p, liens: [{ piece: 'f1#1', ligne: 'BQA|autre|9' }] }); // inventé
  assert.equal(autre.operations[0].statut, 'a-prouver'); assert.match(autre.operations[0].raison, /autre paiement/);
  // relecture 1, MOYEN 1 : facture déjà payée par un gérant (ligne null, champ gerant) = reliée à un autre paiement, jamais « à écrire »
  const gerant = V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: p, liens: [{ piece: 'f1#1', ligne: null, gerant: { source: 'g1', faits: ['x'] } }] }); // inventé
  assert.equal(gerant.operations[0].statut, 'a-prouver'); assert.match(gerant.operations[0].raison, /autre paiement/);
  assert.deepEqual(liensVeille({ liens: [{ piece: 'f1#1', ligne: null, gerant: { source: 'g1' } }] }, { liens: [] }), [{ piece: 'f1#1', ligne: null, gerant: true }]);
});

test('cas 7 : entrée illisible de la dette de carte : « dette de carte illisible », inconnu ; avoir de dette sans sens en dur', () => {
  for (const comptes of [[42], [{ achats: [] }], [{ compte: 'cpt-a', achats: 'x' }]]) {
    const r = V([], { detteCarte: { an: AN, etat: 'a-ecrire', comptes } });
    assert.equal(r.etat, 'inconnu', JSON.stringify(comptes)); assert.ok(r.raisons.some((x) => /dette de carte illisible/.test(x)));
  }
  const r = V([], { detteCarte: { an: AN, etat: 'a-ecrire', comptes: [{ compte: 'cpt-a', achats: [{ fait: 'k1', date: '2030-12-20', page: 1 }] }] } }); // inventé
  assert.notEqual(r.operations[0].sens, 'debit'); assert.deepEqual(codesAchatsDecembre(r), [{ code: 'achats-de-decembre-a-ecrire', nombre: 1 }]);
});

test('cas dette déjà écrite : seulement l\'unique pièce égale au centime en dette de clôture ; sinon à prouver, toujours comptée', () => {
  const p = { clos: [facture('f1#1', 'Locatout', 4200, '2030-12-31')], suivant: [] }; // inventé
  const r = V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: p, dettesEcrites: ['f1#1'] }); // inventé
  assert.equal(r.operations[0].statut, 'dette-deja-ecrite'); assert.deepEqual(codesAchatsDecembre(r), [{ code: 'achats-de-decembre-carte-lus' }]);
  const deux = { clos: [facture('f1#1', 'Locatout', 4200, '2030-12-31'), facture('f2#1', 'Locatout', 4200, '2030-12-30')], suivant: [] }; // inventé
  const r2 = V([ligne('CARTE 31/12 LOCATOUT', -4200)], { pieces: deux, dettesEcrites: ['f1#1'] }); // inventé
  assert.equal(r2.operations[0].statut, 'a-prouver'); assert.deepEqual(codesAchatsDecembre(r2), [{ code: 'achats-de-decembre-a-prouver', nombre: 1 }]);
});

test('cas remboursement : avoir daté de décembre crédité en janvier : sens crédit, à prouver, jamais charge', () => {
  const r = V([ligne('CARTE 30/12 LOCATOUT', 4200)]); // inventé
  assert.equal(r.operations[0].sens, 'credit'); assert.deepEqual(codesAchatsDecembre(r), [{ code: 'achats-de-decembre-a-prouver', nombre: 1 }]);
});

test('cas 8 : année en cours ou janvier pas fini (heure de Paris) : non-lus, rien lu', () => {
  assert.equal(veilleCloture(AN, { ...sit([]), aujourdhui: '2031-01-31' }).etat, 'inconnu');
  assert.deepEqual(codesAchatsDecembre(null), [{ code: 'achats-de-decembre-non-lus' }]);
  assert.deepEqual(codesAchatsDecembre({ etat: 'lu', operations: 'x' }), [{ code: 'achats-de-decembre-non-lus' }], 'réponse illisible');
});

// ---------- jugement du journal ----------
const PF = copie(REGLAGES); PF.journaux.lmnp.intermediaires = Object.fromEntries(Object.entries(PF.journaux.lmnp.intermediaires).filter(([f]) => JEUX_PLATEFORMES.includes(f)));
const RUB = ['dotations', 'interets-courus', 'sejours-a-recevoir', 'charges-d-avance', 'dettes-fournisseurs', 'sorties', 'produits-constates-avance', 'versements-en-transit', 'part-privee'];
const CALCUL = 'c'.repeat(64), FIN = '2031-12-31'; // inventé
const vide = () => ({ debit: 0, credit: 0, solde: 0, statut: 'prouve', a_prouver: 0 });
function meuble(raisons, achats) {
  const v = juste('lmnp', { ...attenduDe('LMNP', 2031, PF.journaux), calcul: CALCUL }), cfg = PF.journaux.lmnp;
  v.calcul = CALCUL;
  v.journal.ecritures = [{ source: 'A|r|0', date: '2031-05-04', origine: 'banque', lignes: [{ compte: '512010', aux: null, debit: 700, credit: 0, statut: 'reliee', raison: null }, { compte: '706000', aux: null, debit: 0, credit: 700, statut: 'reliee', raison: null }] }]; // inventé
  v.journal.prets = PF.prets.filter((p) => p.comptes.length).map((p) => ({ pret: p.id, compte: p.comptes[0], etat: 'partage', complet: true, ecart_restant_du: 0 }));
  v.journal.balance = Object.fromEntries(['512010', '706000', ...PF.prets.flatMap((p) => [...p.comptes, ...(p.compte_differes ? [p.compte_differes] : [])]), '164800', '168840'].map((c) => [c, vide()])); // inventé
  v.journal.controles_banque.soldes = Object.entries(cfg.comptes).map(([compte, num]) => ({ compte, num, date: FIN, attendu: 5, journal: 5, egal: true })); // inventé
  v.journal.controles_banque.releves = Object.keys(cfg.comptes).map((compte, i) => ({ compte, releve: 'r', etat: i ? 'juste' : 'à cheval', fin: FIN }));
  v.fin_annee.familles = RUB.map((famille) => ({ famille, etat: 'complete' }));
  const fam = Object.keys(cfg.intermediaires).map((famille) => ({ famille, etat: 'complete', biens: ['x'] }));
  v.plateformes.familles = fam.filter((f) => JEUX_PLATEFORMES.includes(f.famille)); v.gerants.familles = fam.filter((f) => !JEUX_PLATEFORMES.includes(f.famille)); v.conciergerie.familles = [];
  v.plateformes.restes = restesIntermediaires(cfg.intermediaires, {}, v.plateformes.familles).map((r) => ({ ...r, ...(JEUX_PLATEFORMES.includes(r.famille) ? { du: 0, ecart: 0, du_statut: 'lue', du_raisons: [], du_attente: [], du_dit: 'x' } : { attendu: 0, egal: true }) }));
  v.journal.raisons = raisons;
  if (achats !== undefined) v.journal.listes.achats_decembre = achats;
  return v;
}
const comparaison = () => { const f = juste('fec-lmnp', { an: 2031, calcul: CALCUL }); f.calcul = CALCUL; return f; };
const M = (j) => jugerJournal({ entite: 'LMNP', an: 2031, jour: '2032-01-01', a_jour: true, journal: j, comparaison: comparaison() }, PF);
const HS = { code: 'operations-hors-comptes-suivis-a-prouver' }, FNP = { code: 'factures-de-decembre-non-payees-non-lues' };
const liste = (motifs) => ({ etat: 'lu', pas_carte: 0, motifs, operations: [] });
const TXT = 'achats de carte de décembre débités en janvier, à prouver';

test('limite « jamais prouvée » et « nombre montré » : à prouver en attente par motif, sans montant ; validable faux ; un seul mécanisme', () => {
  const r = M(meuble([HS, { code: 'achats-de-decembre-a-prouver', nombre: 3 }], liste({ 'aucune-facture-trouvee': 2, 'frais-de-change': 1 })));
  const ach = r.en_attente.par_raison.filter((x) => x.vu.startsWith(TXT));
  assert.deepEqual(ach.map((x) => [x.vu, x.nombre, x.montant, x.mesure]), [[`${TXT} : aucune facture trouvée`, 2, 0, false], [`${TXT} : frais de change`, 1, 0, false]]);
  assert.equal(r.validable, false);
  assert.ok(r.raisons.some((x) => x.champ === '.journal.raisons[].code' && x.vu === 'factures-de-decembre-non-payees-non-lues' || x.vu === 'factures de décembre non payées non dites'), 'partie B non faite : bloque');
});

test('limite « bloque » : à écrire, non lus, factures non payées : bloquants ; ancien code bloquant et permanent', () => {
  for (const c of ['achats-de-decembre-a-ecrire', 'achats-de-decembre-non-lus', 'factures-de-decembre-non-payees-non-lues']) assert.equal(FORME.journaux.lmnp.exigences['.journal.raisons[].code'].valeurs[c], 'B', c);
  for (const c of ['achats-de-decembre-a-prouver', 'achats-de-decembre-carte-lus']) assert.equal(FORME.journaux.lmnp.exigences['.journal.raisons[].code'].valeurs[c], 'N', c);
  const perm = FORME.journaux.lmnp.exigences['.journal.raisons[].code'].permanent;
  assert.ok(perm.includes('achats-de-decembre-non-lus') && perm.includes('factures-de-decembre-non-payees-non-lues'));
  const r = M(meuble([HS, FNP, { code: 'achats-de-decembre-a-ecrire', nombre: 1 }], liste({})));
  assert.ok(r.raisons.some((x) => x.vu === 'achats-de-decembre-a-ecrire')); assert.equal(r.pret, false);
});

test('signal absent = bloque : ni code d\'achats de carte ; ni factures non payées ni ancien code', () => {
  const r = M(meuble([HS, FNP], liste({})));
  assert.ok(r.raisons.some((x) => x.vu === 'achats de décembre non dits'));
  const r2 = M(meuble([HS, { code: 'achats-de-decembre-carte-lus' }], liste({})));
  assert.ok(r2.raisons.some((x) => x.vu === 'factures de décembre non payées non dites'));
  const r3 = M(meuble([HS, { code: 'achats-de-decembre-non-lus' }]));
  assert.ok(!r3.raisons.some((x) => /non dites|non dits/.test(x.vu)), 'ancien code = journal d\'avant, déjà bloquant');
});

test('codes contradictoires ou nombre illisible : bloque, rien en attente', () => {
  for (const rs of [[{ code: 'achats-de-decembre-a-prouver' }], [{ code: 'achats-de-decembre-a-prouver', nombre: 0 }], [{ code: 'achats-de-decembre-a-prouver', nombre: 1.5 }],
    [{ code: 'achats-de-decembre-carte-lus' }, { code: 'achats-de-decembre-a-prouver', nombre: 1 }], [{ code: 'achats-de-decembre-carte-lus' }, { code: 'achats-de-decembre-non-lus' }]]) {
    const r = M(meuble([HS, FNP, ...rs], liste({ 'aucune-facture-trouvee': 1 })));
    assert.ok(r.raisons.some((x) => x.vu === 'achats de décembre contradictoires'), JSON.stringify(rs));
    assert.ok(!r.en_attente.par_raison.some((x) => x.vu.startsWith(TXT)));
  }
  // motifs inconnus ou somme différente du nombre dit
  for (const motifs of [{ zorglub: 1 }, { 'aucune-facture-trouvee': 2 }]) {
    const r = M(meuble([HS, FNP, { code: 'achats-de-decembre-a-prouver', nombre: 1 }], liste(motifs)));
    assert.ok(r.raisons.some((x) => x.vu === 'achats de décembre contradictoires'), JSON.stringify(motifs));
  }
});

test('journal de société : aucun code d\'achats exigé', () => {
  const v = juste('societe', { ...attenduDe('FCI', 2031, REGLAGES.journaux) });
  const r = jugerJournal({ entite: 'FCI', an: 2031, jour: '2032-01-01', a_jour: true, journal: v }, REGLAGES);
  assert.ok(!r.raisons.some((x) => /achats de décembre|factures de décembre/.test(x.vu)));
});

test('codes connus des messages ; limite « pas d\'écran » : aucune page public/*.html ajoutée ou changée par le lot', (t) => {
  for (const c of ['achats-de-decembre-a-prouver', 'achats-de-decembre-a-ecrire', 'achats-de-decembre-carte-lus', 'factures-de-decembre-non-payees-non-lues', 'achats-de-decembre-non-lus']) assert.ok(RAISONS.includes(c), c);
  // relecture 1, MOYEN 2 : bornes figées du lot (base et dernier code), jamais le dossier de travail ; git absent = échec, jamais sauté
  // relecture 2, MOYEN : copie courte (robot de nuit, fetch-depth 50) = bornes absentes, essai sauté et dit ; copie complète (recette) = jugé
  if (execSync('git rev-parse --is-shallow-repository', { encoding: 'utf8' }).trim() === 'true') { t.skip('copie git courte : bornes du lot absentes, limite jugée par la recette (copie complète)'); return; }
  assert.deepEqual(execSync("git diff --name-only d5b98a89a977c8ea06d7ed89c6d0b8c40b30edcf afd501dfe3ee7e036d21994f16cfb72ccac02c14 -- 'public/*.html'", { encoding: 'utf8' }).trim(), '');
});

// ---- appelant (api/_compta_veille.js) : données déjà rangées, rien relu
import { liensVeille, lignesVeille, veilleDuJournal, jourParis } from '../api/_compta_veille.js';
const EA = 'e'.repeat(64), EB = 'f'.repeat(64); // inventé
test('appelant : liens au format du module ; liste absente = non lus ; forme « banque|empreinte|rang(#n) » sinon illisible ; lien groupé gardé', () => {
  assert.equal(liensVeille({ liens: [] }, null), null);
  assert.equal(liensVeille({ maj: 'x' }, { liens: [] }), null);
  const l = liensVeille({ liens: [{ piece: 'p1', ligne: `ZB|${EA}|3#0`, regle: 'r' }, { piece: 'p2', ligne: null, gerant: {} }] }, { liens: [{ piece: 'p3', ligne: `ZB|${EA}|4`, lignes: [`ZB|${EA}|4`, `ZB|${EB}|1#2`] }] });
  assert.deepEqual(l, [{ piece: 'p1', ligne: `ZB|${EA}|3#0` }, { piece: 'p2', ligne: null, gerant: true }, { piece: 'p3', ligne: `ZB|${EA}|4`, lignes: [`ZB|${EA}|4`, `ZB|${EB}|1#2`] }]);
  for (const x of [{ piece: 'p', ligne: 'ZB|court|3' }, { piece: 'p', ligne: 12 }, { ligne: null }, { piece: 'p', ligne: null, lignes: ['n importe'] }, null])
    assert.deepEqual(liensVeille({ liens: [x] }, { liens: [] }), [{ illisible: true }]);
});

test('appelant : lignes du journal de banque en copie, id « banque|relevé|rang », compte suivi lu dans le jeu des relevés, à partir de décembre', () => {
  const jeux = [{ comptes: [{ compte: 'zb-courant', releves: [{ doc: `doc:${EA}:releves-faits-v9` }] }] }, null];
  const ls = lignesVeille([{ compte: 'ZB', date: `${AN}-11-30`, montant: -1, libelle: 'x', releve: EA, rang: 1 }, { compte: 'ZB', date: `${AN + 1}-01-05`, montant: -250, libelle: 'CB ZORG 30/12', releve: EA, rang: 2 },
    { compte: 'ZB', date: `${AN + 1}-01-06`, montant: -3, libelle: 'y', releve: EB, rang: 1 }], jeux, AN);
  assert.deepEqual(ls.map((l) => [l.id, l.compte, l.date_op, l.version_lecteur]), [[`ZB|${EA}|2`, 'zb-courant', `${AN + 1}-01-05`, VERSION_LECTEUR], [`ZB|${EB}|1`, 'inconnu:ZB', `${AN + 1}-01-06`, VERSION_LECTEUR]]);
});

test('appelant : janvier pas fini à l\'heure de Paris = rien lu ; le 1er février 0 h 30 Paris = tout lu une fois, pièces du seul domaine LMNP', async () => {
  const lu = []; const lire = (q, v) => async (...a) => { lu.push([q, ...a]); return v; };
  const e = (t) => ({ an: AN, maintenant: new Date(t), lignes: [], clos: null, dettesEcrites: [], faits: { jeuActif: lire('jeu', null) },
    lirePieces: lire('pieces', [{ cle: 'p1', domaine: 'lmnp', type: 'facture', vendeur: 'ZORG', montant: 250, montant_verifie: true, devise: 'EUR', date: `${AN}-12-30`, nom: 'secret' }, { cle: 'f1', domaine: 'fci' }]),
    lireLiens: lire('liens', null), detteCarte: lire('dette', null) });
  assert.equal(jourParis(new Date(`${AN + 1}-01-31T22:30:00Z`)), `${AN + 1}-01-31`);
  let r = await veilleDuJournal(e(`${AN + 1}-01-31T22:30:00Z`)); // inventé : 23 h 30 à Paris
  assert.equal(r.veille, null); assert.deepEqual(r.sig, { releves_suivant: null, liens_suivant: null, pieces_suivant_sha: null, veille_sha: null }); assert.equal(lu.length, 0);
  r = await veilleDuJournal(e(`${AN + 1}-01-31T23:30:00Z`)); // 0 h 30 le 1er février à Paris
  assert.deepEqual(lu.map((x) => x[0]).sort(), ['dette', 'jeu', 'liens', 'liens', 'pieces', 'pieces']);
  assert.equal(r.veille.etat, 'inconnu'); assert.equal(typeof r.sig.veille_sha, 'string'); assert.equal(r.sig.liens_suivant.length, 2);
  // lignes absentes (banque illisible) : rien lu
  lu.length = 0; r = await veilleDuJournal({ ...e(`${AN + 1}-03-01T00:00:00Z`), lignes: null }); assert.equal(r.veille, null); assert.equal(lu.length, 0);
});

test('appelant : une lecture ratée lève (rien d\'écrit par l\'appelant), jamais une veille partielle', async () => {
  const e = { an: AN, maintenant: new Date(`${AN + 1}-03-01T00:00:00Z`), lignes: [], clos: null, dettesEcrites: [], faits: { jeuActif: async () => null },
    lirePieces: async () => [], lireLiens: async () => { throw new Error('base saturée'); }, detteCarte: async () => null };
  await assert.rejects(veilleDuJournal(e), /saturée/);
});
