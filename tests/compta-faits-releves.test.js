// Lot base 4a (21/12/2026, plan de la base v4, lot 4, familles F2 et F3) : valeurs IMPRIMÉES des relevés de banque rangées en
// faits (compta/faits/releves.js, api/_compta_faits_releves.js, op POST relevefaits du robot « Journal de banque »).
// Tests écrits AVANT le code. Un fait = une valeur imprimée (position dans le texte « -layout » + empreinte du texte) ; le jeu
// « releves » porte ce que le robot CALCULE : équilibre de chaque relevé, chaîne des soldes, couverture de l'année, solde au 31/12
// (règle 7), somme des achats de carte = prélèvement ; valeur introuvable ou en double = « à prouver », jamais un chiffre déduit ;
// 2e passage = 0 écriture. Données INVENTÉES (dépôt public) : montants, libellés et numéros fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { faitsReleve, jeuReleves, VERSION_RELEVES } from '../compta/faits/releves.js';
import { rangerReleves, lignesSoldes } from '../api/_compta_faits_releves.js';
import { creerFaits, stockageMemoire, PREFIXES_FAITS, cleJeu, cleFin } from '../api/_faits.js';
import { lireReleve } from '../compta/preuves/releves.js';
import { rangerFaitsReleves } from '../compta/preuves/charger.mjs';

const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const col = (/** @type {string} */ gauche, /** @type {string} */ montant, /** @type {number} */ fin) => gauche.padEnd(fin - montant.length) + montant;
const D = 80, C = 100;
const ENTETE = 'Date'.padEnd(10) + 'Libellé'.padEnd(D - 5 - 10) + 'Débit' + ' '.repeat(C - 6 - D) + 'Crédit';
const deux = (/** @type {string} */ g, /** @type {string} */ d, /** @type {string} */ c) => col(g, d, D) + ' '.repeat(C - D - c.length) + c;

/** relevé fictif du Crédit Agricole (mise en page « -layout »), avec le détail d'une carte à débit différé */
function caFictif({ du = '01.01.2025', au = '30.06.2025', ancien = '1 000,00', nouveau = '1 440,00', credit = '500,00', jour = '10.01', prlv = '31.01', achatB = '20,00', total = true, nouveau2 = null } = {}) { // inventé
  return [
    'RELEVE DE COMPTE FICTIF',
    ENTETE,
    col(`        Ancien solde créditeur au ${du}`, ancien, C),
    col(`  ${jour}  VIREMENT FICTIF RECU`, credit, C),
    col(`  ${prlv}  Prlv Dépenses Carte X1234`, '60,00', D),
    ...(total ? [deux('        Total des opérations', '60,00', credit)] : []),
    col(`        Nouveau solde créditeur au ${au}`, nouveau, C),
    ...(nouveau2 ? [col(`        Nouveau solde créditeur au ${au}`, nouveau2, C)] : []),
    'Mr Fictif - Carte n° 123456xxxxxxxx42',
    ENTETE,
    col(' 12.01  Magasin fictif A', '40,00', D),
    col(' 20.01  Magasin fictif B', achatB, D),
    col(`        Montant prélevé au ${prlv}.2025`, '60,00', D)
  ].join('\n');
}
const R1 = caFictif();
const R2 = caFictif({ du: '01.07.2025', au: '31.12.2025', ancien: '1 440,00', nouveau: '1 880,00', jour: '10.07', prlv: '31.07' }); // inventé
// carte du 2e relevé : 31.07 → achats 12.01 et 20.01 imprimés sans année (rien à juger ici : seule la somme compte)

const COMPTES = [{ id: 'ca-fictif', banque: 'CA', debut: '2025-01-01', fin: null }];
const pdf = (/** @type {string} */ id) => sha('pdf:' + id);
const meta = (/** @type {string} */ id, /** @type {string} */ nom) => ({ compte: 'ca-fictif', id, nom, empreinte: pdf(id) });
const liste = (/** @type {{ id: string, nom: string }[]} */ annee, /** @type {{ id: string, nom: string }[]} */ suivante = []) => async () => ({ ok: true, comptes: [{ id: 'ca-fictif', banque: 'CA', annee: annee.map((x) => ({ ...x, modifie: '2026-01-05T00:00:00Z' })), suivante }] });
/** journal de banque simulé : ce que charger.mjs y aurait mis (même lecteur) */
const journalDe = (/** @type {Record<string, string>} */ textes) => async (/** @type {string[]} */ shas) => {
  let appels = 0;
  const m = new Map();
  for (const s of shas) {
    const id = Object.keys(textes).find((k) => pdf(k) === s);
    if (!id) continue;
    const l = lireReleve(textes[id], 'CA');
    m.set(s, { releve: { compte: 'ca-fictif', du: l.du, au: l.au, ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, operations: l.ops.length },
      lignes: l.ops.map((/** @type {any} */ o) => ({ rang: o.rang, date_op: o.date, montant: o.montant, libelle: o.libelle })) });
  }
  appels++;
  return m;
};

/** passage complet du robot : 1er appel sans texte, puis les textes demandés */
async function passage(/** @type {any} */ faits, /** @type {Record<string, string>} */ textes, /** @type {any} */ o = {}) {
  const ids = Object.keys(textes);
  const releves = ids.map((id) => meta(id, `${id}.pdf`));
  const d = { faits, comptes: COMPTES, lister: o.lister || liste(ids.map((id) => ({ id, nom: `${id}.pdf` }))), telecharger: async (/** @type {any} */ _a, /** @type {any} */ _c, /** @type {string} */ id) => ({ empreinte: pdf(id) }),
    journal: o.journal || journalDe(textes), banques: { 'ca-fictif': 'CA' }, maintenant: o.maintenant || new Date('2026-01-10T00:00:00Z') };
  const r1 = await rangerReleves('at', 2025, { releves }, d);
  if (!r1.ok || !r1.aLire.length) return { r1, r2: null };
  const r2 = await rangerReleves('at', 2025, { releves: releves.map((x) => (r1.aLire.includes(x.empreinte) ? { ...x, texte: textes[x.id], banque: 'CA' } : x)) }, d);
  return { r1, r2 };
}

test('lot base 4a : chaque solde, total et date imprimés = un fait à sa position ; achats de carte et prélèvement aussi ; aucun champ déduit', () => {
  const { doc, faits, aProuver } = faitsReleve({ texte: R1, banque: 'CA', octetsSha: pdf('R1'), nom: 'R1.pdf', id: 'R1', modifie: null });
  assert.equal(doc[0], `doc:${pdf('R1')}:${VERSION_RELEVES}`);
  assert.deepEqual(aProuver, []);
  const lu = lireReleve(R1, 'CA');
  const par = Object.fromEntries(faits.filter(([k]) => k.startsWith('fait:releve:')).map(([k, v]) => [v.champs.etiquette, { k, v }]));
  assert.deepEqual(Object.keys(par).sort(), ['ancien', 'debut', 'fin', 'nouveau', 'total_credit', 'total_debit']);
  assert.deepEqual([par.ancien.v.montant, par.nouveau.v.montant, par.total_debit.v.montant, par.total_credit.v.montant, par.debut.v.date, par.fin.v.date], [lu.ancien, lu.nouveau, lu.totD, lu.totC, lu.du, lu.au]);
  for (const { k, v } of Object.values(par)) {
    const pos = Number(/:o(\d+):/.exec(k)[1]);
    assert.equal(v.texte_sha, sha(R1));
    assert.ok(/^\d/.test(R1.slice(pos)), 'position = début de la valeur imprimée');
    if (v.montant !== undefined) assert.equal(R1.slice(pos).split(/\s{2,}|\n/)[0].replace(/[ .]/g, '').replace(',', ''), String(Math.abs(v.montant)));
  }
  const cartes = faits.filter(([k]) => k.startsWith('fait:carte:')).map(([k, v]) => ({ k, v }));
  assert.deepEqual(cartes.map(({ v }) => [v.champs.etiquette, v.montant]).sort(), [['achat', -2000], ['achat', -4000], ['preleve', -6000]]);
  const preleve = cartes.find(({ v }) => v.champs.etiquette === 'preleve');
  assert.equal(preleve.v.date, '2025-01-31');
  for (const { k, v } of cartes) assert.ok(/^\d/.test(R1.slice(Number(/:o(\d+):/.exec(k)[1]))), `${v.champs.etiquette} : position imprimée`);
  const tout = JSON.stringify(faits);
  assert.ok(!/123456|xxxxxxxx42|Mr Fictif/.test(tout), 'jamais le n° de carte ni le titulaire');
  for (const [, v] of faits) for (const c of Object.keys(v.champs)) assert.doesNotMatch(c, /entite|bien|exercice|annee|societe|nature|categorie|lot/i);
});

test('lot base 4a : valeur absente du texte, ou imprimée deux fois avec des valeurs différentes = « à prouver » avec sa raison, jamais déduite', async () => {
  const sans = faitsReleve({ texte: caFictif({ total: false }), banque: 'CA', octetsSha: pdf('X'), nom: 'X.pdf', id: 'X', modifie: null });
  assert.ok(!sans.faits.some(([, v]) => /total/.test(v.champs.etiquette)), 'aucun total inventé');
  assert.ok(sans.aProuver.some((x) => x.cle === 'total_debit' && /introuvable/.test(x.raison)));
  const double = faitsReleve({ texte: caFictif({ nouveau2: '9 999,00' }), banque: 'CA', octetsSha: pdf('Y'), nom: 'Y.pdf', id: 'Y', modifie: null });
  assert.ok(!double.faits.some(([, v]) => v.champs.etiquette === 'nouveau'));
  assert.ok(double.aProuver.some((x) => x.cle === 'nouveau' && /plusieurs fois/.test(x.raison)));
  // dans le jeu : le relevé est « à prouver », le jeu n'est pas complet, aucun solde au 31/12 inventé
  const faits = creerFaits(stockageMemoire());
  const { r2 } = await passage(faits, { R1: caFictif({ total: false }), R2 });
  const j = (await faits.jeuActif('releves', 2025)).valeur;
  assert.equal(j.complet, false);
  assert.ok(j.a_prouver.some((/** @type {any} */ x) => /total_debit/.test(x.raison)));
  assert.equal(r2.complet, false);
});

test('lot base 4a : relevé fictif équilibré, chaîne tenue, année couverte, carte = prélèvement → jeu complet ; solde au 31/12 = règle 7', async () => {
  const faits = creerFaits(stockageMemoire());
  const { r1, r2 } = await passage(faits, { R1, R2 });
  assert.deepEqual(r1.aLire.sort(), [pdf('R1'), pdf('R2')].sort(), '1er appel : relevés à lire, rien écrit');
  assert.equal(r1.ecrites, 0);
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(r2.complet, true, JSON.stringify(r2));
  const j = (await faits.jeuActif('releves', 2025)).valeur;
  assert.equal(j.complet, true);
  assert.deepEqual(j.compteurs, { releves: 2, faits: j.compteurs.faits, a_prouver: 0, docs_sans_fait: 0, doublons: 0, mois_couverts: 12, mois_attendus: 12 });
  const c = j.comptes.find((/** @type {any} */ x) => x.compte === 'ca-fictif');
  assert.equal(c.solde_31_12, 188000);
  assert.equal(c.solde_ouverture, 100000);
  assert.equal(c.cartes.length, 2);
  assert.ok(c.cartes.every((/** @type {any} */ x) => x.achats === 2 && x.somme_egale === true));
  // jeu = calcul seulement : ses entrées sont des clés de faits
  assert.ok(j.docs.every((/** @type {any} */ d) => d.doc.startsWith('doc:') && d.faits > 0));
  // réponse au robot : comptes seulement (journal public)
  assert.doesNotMatch(JSON.stringify(r2), /188000|1 880|100000/);
});

test('lot base 4a : relevé déséquilibré (ancien + crédits − débits ≠ nouveau imprimé) = « à prouver »', async () => {
  const faits = creerFaits(stockageMemoire());
  await passage(faits, { R1: caFictif({ nouveau: '1 441,00' }), R2: caFictif({ du: '01.07.2025', au: '31.12.2025', ancien: '1 441,00', nouveau: '1 881,00', jour: '10.07', prlv: '31.07' }) });
  const j = (await faits.jeuActif('releves', 2025)).valeur;
  assert.equal(j.complet, false);
  assert.ok(j.a_prouver.some((/** @type {any} */ x) => /incohérents/.test(x.raison)));
});

test('lot base 4a : chaîne rompue (ancien du suivant ≠ nouveau du précédent) ou trou = « à prouver » ; aucun solde au 31/12 sans lui', async () => {
  const faits = creerFaits(stockageMemoire());
  await passage(faits, { R1, R2: caFictif({ du: '01.07.2025', au: '31.12.2025', ancien: '1 450,00', nouveau: '1 890,00', jour: '10.07', prlv: '31.07' }) });
  const j = (await faits.jeuActif('releves', 2025)).valeur;
  assert.equal(j.complet, false);
  assert.ok(j.a_prouver.some((/** @type {any} */ x) => /enchaînés/.test(x.raison)));
  const f2 = creerFaits(stockageMemoire());
  await passage(f2, { R1 }); // seulement le 1er semestre : fin d'année non couverte
  const j2 = (await f2.jeuActif('releves', 2025)).valeur;
  assert.ok(j2.a_prouver.some((/** @type {any} */ x) => /fin d'année non couverte/.test(x.raison)));
  assert.equal(j2.comptes[0].solde_31_12, null);
});

test('lot base 4a : carte à débit différé, somme des achats ≠ montant prélevé = « à prouver »', async () => {
  const faits = creerFaits(stockageMemoire());
  await passage(faits, { R1: caFictif({ achatB: '21,00' }), R2 });
  const j = (await faits.jeuActif('releves', 2025)).valeur;
  assert.equal(j.complet, false);
  assert.ok(j.a_prouver.some((/** @type {any} */ x) => /somme des achats ≠ montant prélevé/.test(x.raison)));
});

test('lot base 4a : lu une fois = rangé ; 2e passage = 0 lecture, 0 écriture, journal non relu', async () => {
  const faits = creerFaits(stockageMemoire());
  await passage(faits, { R1, R2 });
  let journal = 0;
  const { r1, r2 } = await passage(faits, { R1, R2 }, { journal: async () => { journal++; return new Map(); } });
  assert.equal(r2, null, 'rien à relire');
  assert.equal(r1.deja, true);
  assert.equal(r1.ecrites, 0);
  assert.equal(journal, 0, 'jeu actif déjà complet sur les mêmes relevés : rien relu');
  // un relevé déjà rangé renvoyé avec un texte n'est ni relu ni réécrit
  const releves = ['R1', 'R2'].map((id) => ({ ...meta(id, `${id}.pdf`), texte: id === 'R1' ? R1 : R2, banque: 'CA' }));
  const r3 = await rangerReleves('at', 2025, { releves }, { faits, comptes: COMPTES, lister: liste([{ id: 'R1', nom: 'R1.pdf' }, { id: 'R2', nom: 'R2.pdf' }]), telecharger: async () => { throw new Error('jamais téléchargé'); }, journal: journalDe({ R1, R2 }), maintenant: new Date('2026-01-11T00:00:00Z') });
  assert.equal(r3.ecrites, 0);
  // lot 38 : le 1er passage complet a écrit l'historique du journal de banque (un jeu, une fin), sans montant
  const h = await faits.jeuActif('journal-banque', 2025);
  assert.ok(h && h.valeur.compteurs.releves === 2 && h.valeur.compteurs.releves_incomplets === 0);
  assert.equal((await faits.tranche('fin:journal-banque:2025:')).length, 1);
});

test('lot base 4a : relevé de l\'exercice non envoyé, relevé hors des dossiers, empreinte fausse : jamais un faux complet, rien écrit de faux', async () => {
  const faits = creerFaits(stockageMemoire());
  const { r2 } = await passage(faits, { R1, R2 }, { lister: liste([{ id: 'R1', nom: 'R1.pdf' }, { id: 'R2', nom: 'R2.pdf' }, { id: 'R3', nom: 'R3.pdf' }]) });
  const j = (await faits.jeuActif('releves', 2025)).valeur;
  assert.equal(j.complet, false);
  assert.ok(j.a_prouver.some((/** @type {any} */ x) => /non envoyé/.test(x.raison)));
  assert.equal(r2.complet, false);
  const hors = await rangerReleves('at', 2025, { releves: [meta('Z', 'Z.pdf')] }, { faits, comptes: COMPTES, lister: liste([{ id: 'R1', nom: 'R1.pdf' }]), journal: journalDe({}) });
  assert.equal(hors.ok, false);
  const f2 = creerFaits(stockageMemoire());
  const faux = await rangerReleves('at', 2025, { releves: [{ ...meta('R1', 'R1.pdf'), texte: R1, banque: 'CA' }] }, { faits: f2, comptes: COMPTES, lister: liste([{ id: 'R1', nom: 'R1.pdf' }]), telecharger: async () => ({ empreinte: sha('autre') }), journal: journalDe({ R1 }) });
  assert.equal(faux.ok, false);
  assert.equal((await f2.tranche('doc:')).length, 0, 'empreinte fausse : rien écrit');
});

test('lot base 4a : BRED fictive : dates « jj.mm » imprimées gardées telles quelles, année du relevé par la règle du lecteur dans le jeu ; un seul total imprimé', () => {
  const bred = [
    '                           Relevé de comptes',
    '                  2 janvier 2026',
    '',
    ENTETE,
    col('     01.12                 Solde précédent', '100,00', C),
    col('  15.12  CARTE FICTIVE', '10,00', D),
    col('                           Total des mouvements', '10,00', D),
    col('  31.12                    Nouveau solde', '90,00', C)
  ].join('\n');
  const { faits, aProuver } = faitsReleve({ texte: bred, banque: 'BRED', octetsSha: pdf('B'), nom: 'B.pdf', id: 'B', modifie: null });
  assert.deepEqual(aProuver, []);
  const par = Object.fromEntries(faits.map(([, v]) => [v.champs.etiquette, v]));
  assert.equal(par.fin.periode_imprimee, '31.12');
  assert.equal(par.fin.date, undefined, 'jamais une date complète déduite dans un fait');
  assert.equal(par.date_releve.date, '2026-01-02');
  assert.equal(par.total_debit.champs.seul, 1);
  assert.equal(par.total_credit, undefined);
  const jeu = jeuReleves(2025, { comptes: [{ id: 'bred-fictif', banque: 'BRED', debut: '2025-01-01', fin: null }], docs: [{ doc: `doc:${pdf('B')}:${VERSION_RELEVES}`, compte: 'bred-fictif', id: 'B', nom: 'B.pdf', modifie: null, texte_sha: sha(bred), faits }], journal: new Map(), manquants: [] }, new Date('2026-01-10T00:00:00Z'));
  const r = jeu.jeu[1].comptes[0].releves[0];
  assert.deepEqual([r.du, r.au, r.total_credit, r.equilibre], ['2025-12-01', '2025-12-31', 0, true]);
});

test('lot base 4a : seul api/_faits.js écrit ; op relevefaits réservée au robot ; robot : erreur de rangement = ÉCART, journal sans montant', async () => {
  const faits = creerFaits(stockageMemoire());
  /** @type {string[]} */ const cles = [];
  const espion = { ...faits, ajouter: async (/** @type {[string, any][]} */ p) => { cles.push(...p.map(([k]) => k)); return faits.ajouter(p); } };
  await passage(espion, { R1, R2 });
  assert.ok(cles.length > 0 && cles.every((k) => PREFIXES_FAITS.some((p) => k.startsWith(p))), 'clés de faits seulement');
  for (const f of ['compta/faits/releves.js', 'api/_compta_faits_releves.js']) assert.doesNotMatch(lire(f), /etatEcrire|qg_etat\?|method: 'POST'|DELETE/, `${f} : aucune écriture hors de api/_faits.js`);
  const route = lire('api/compta.js');
  assert.match(route, /'relevefaits'[^\n]*\]\.includes\(String\(op\)\) && !\/.*compta-\(intermediaires\|journal\|classement\)/);
  assert.match(route, /op === 'relevefaits' && req\.method === 'POST'/);
  assert.match(lire('compta/preuves/charger.mjs'), /rangerFaitsReleves\(/);
  // robot : un refus de l'appli = ÉCART, message sans chiffre ; un succès = comptes seulement
  /** @type {string[]} */ const log = [];
  const appliRefus = async () => ({ ok: false, erreur: 'refus fictif 1 234,56 et 12345678' });
  const e1 = await rangerFaitsReleves(2025, [{ compte: 'ca-fictif', id: 'R1', nom: 'R1.pdf', empreinte: pdf('R1'), banque: 'CA' }], new Map([[pdf('R1'), R1]]), appliRefus, (/** @type {string} */ m) => log.push(m));
  assert.equal(e1, 1);
  assert.ok(log.some((m) => /^ÉCART faits des relevés/.test(m)));
  assert.ok(log.every((m) => !/1 234,56|12345678/.test(m)));
  /** @type {any[]} */ const appels = [];
  const appliOk = async (/** @type {string} */ q, /** @type {any} */ c) => { appels.push(c); return appels.length === 1 ? { ok: true, aLire: [pdf('R1')], ecrites: 0 } : { ok: true, aLire: [], ecrites: 9, releves: 1, aProuver: 0, docsSansFait: 0, complet: true }; };
  const log2 = /** @type {string[]} */ ([]);
  const e2 = await rangerFaitsReleves(2025, [{ compte: 'ca-fictif', id: 'R1', nom: 'R1.pdf', empreinte: pdf('R1'), banque: 'CA' }], new Map([[pdf('R1'), R1]]), appliOk, (/** @type {string} */ m) => log2.push(m));
  assert.equal(e2, 0);
  assert.equal(appels[0].releves[0].texte, undefined, '1er appel : aucun texte envoyé');
  assert.equal(appels[1].releves[0].texte, R1, 'texte envoyé seulement pour les relevés à lire');
  assert.ok(log2.every((m) => !/\d+,\d\d/.test(m)));
  assert.equal(JSON.parse(lire('config/lecteurs.json')).releves, VERSION_RELEVES);
});

test('lot base 4a : chercher_base table « soldes » : solde au 31/12 par compte lu dans le jeu actif, « à prouver » dit', async () => {
  const faits = creerFaits(stockageMemoire());
  assert.equal((await lignesSoldes(2025, faits)).jeu, null);
  await passage(faits, { R1, R2 });
  const r = await lignesSoldes(2025, faits);
  assert.equal(r.complet, true);
  assert.deepEqual(r.lignes.map((/** @type {any} */ l) => [l.compte, l.montant, l.statut]), [['ca-fictif', 188000, 'prouve']]);
  const f2 = creerFaits(stockageMemoire());
  await passage(f2, { R1 });
  const r2 = await lignesSoldes(2025, f2);
  assert.equal(r2.complet, false);
  assert.deepEqual(r2.lignes.map((/** @type {any} */ l) => [l.montant, l.statut]), [[null, 'a-prouver']]);
  const { chercherBase } = await import('../api/_compta_base.js');
  const cb = await chercherBase({ table: 'soldes', an: 2025 }, { depot: { etat: new Map() }, faits });
  assert.equal(cb.nombre, 1);
  assert.equal(cb.somme_centimes, 188000);
  assert.equal(cb.complet, true);
  const cb2 = await chercherBase({ table: 'soldes', an: 2025 }, { depot: { etat: new Map() }, faits: f2 });
  assert.equal(cb2.somme_centimes, 0, 'solde à prouver jamais compté');
  assert.match(cb2.incomplet, /fin d'année non couverte/);
});

test('lot base 4a (relecture, MOYEN 1) : solde calculé mais point à prouver ouvert sur le compte = « à prouver », jamais « prouvé »', async () => {
  const valeur = { complet: false, compteurs: {}, a_prouver: [{ compte: 'ca-fictif', doc: 'doc:x', raison: 'faits ≠ journal de banque' }],
    comptes: [{ compte: 'ca-fictif', banque: 'CA', solde_31_12: 4200, solde_ouverture: 100, releves: [1] }, { compte: 'lcl-fictif', banque: 'LCL', solde_31_12: 900, solde_ouverture: 0, releves: [1] }] };
  const faux = /** @type {any} */ ({ jeuActif: async () => ({ cle: 'jeu:releves:2025:x', valeur }) });
  const r = await lignesSoldes(2025, faux);
  assert.deepEqual(r.lignes.map((/** @type {any} */ l) => [l.compte, l.statut, l.montant_verifie]), [['ca-fictif', 'a-prouver', false], ['lcl-fictif', 'prouve', true]]);
});

test('lot base 4a bis : N26, le bloc « Espaces vue d’ensemble » d\'un sous-compte n\'est jamais pris pour le compte (données inventées)', () => {
  const texte = ['Vue d’ensemble N° 01/2099', '01.01.2099 jusqu\'au 31.01.2099', 'Description',
    'Ancien solde                                           +1.234,50€', 'Transactions sortantes                                 -1.000,00€',
    'Transactions entrantes                                 +2.000,25€', 'Votre nouveau solde                                    +2.234,75€', '',
    'Espaces vue d’ensemble N° 01/2099', 'Espace: VACANCES', '01.01.2099 jusqu\'au 31.01.2099', 'Description',
    'Ancien solde                                               7,00€', 'Transactions sortantes                                     0,00€',
    'Transactions entrantes                                     0,00€', 'Votre nouveau solde                                        7,00€', ''].join('\n');
  const r = faitsReleve({ texte, banque: 'N26', octetsSha: 'a'.repeat(64), nom: 'n26.pdf', id: 'X' });
  assert.deepEqual(r.aProuver, []);
  const m = Object.fromEntries(r.faits.filter(([, v]) => v.montant !== undefined).map(([, v]) => [v.champs.etiquette, v.montant]));
  assert.deepEqual(m, { ancien: 123450, nouveau: 223475, total_debit: 100000, total_credit: 200025 });
  assert.ok(r.faits.every(([k]) => Number(/:o(\d+):/.exec(k)?.[1]) < texte.indexOf('Espaces vue')), 'aucune position dans le bloc de l\'Espace');
  assert.equal(VERSION_RELEVES, 'releves-faits-v2', 'lecteur changé : chaque relevé est relu une fois');
});

test('lot 38, relecture 1 (GRAVE) : jeu rangé avant les nouvelles règles = refait sans relire un relevé ; historique absent = écrit au passage suivant', async () => {
  const faits = creerFaits(stockageMemoire());
  await passage(faits, { R1, R2 });
  const actif = await faits.jeuActif('releves', 2025);
  const ancien = JSON.parse(JSON.stringify(actif.valeur)); delete ancien.regles_jeu;
  for (const c of ancien.comptes) { delete c.doublons; delete c.mois_couverts; delete c.mois_attendus; }
  const cj = cleJeu('releves', 2025, ancien);
  await faits.ajouter([[cj, ancien], [cleFin('releves', 2025, new Date('2026-01-10T01:00:00Z')), { jeu: cj }]]);
  const { r1, r2 } = await passage(faits, { R1, R2 }, { maintenant: new Date('2026-01-10T02:00:00Z') });
  assert.equal(r2, null, 'aucun relevé relu');
  assert.equal(r1.deja, false); assert.ok(r1.ecrites >= 1, 'fin écrite (le jeu aux nouvelles règles peut déjà exister : A→B→A)');
  const neuf = (await faits.jeuActif('releves', 2025)).valeur;
  assert.equal(neuf.regles_jeu, 'jeu-releves-2'); assert.equal(neuf.compteurs.doublons, 0);
  // historique absent (écriture échouée au 1er passage) : écrit dès le passage suivant, même avec un jeu complet
  const base = creerFaits(stockageMemoire());
  const casse = { ...base, ajouter: async (/** @type {[string, any][]} */ p) => { if (p.some(([k]) => k.includes('journal-banque'))) throw new Error('base 500'); return base.ajouter(p); } };
  const a = await passage(casse, { R1, R2 });
  assert.match(String(a.r2.erreur_historique), /base 500/);
  assert.equal(await base.jeuActif('journal-banque', 2025), null);
  const b = await passage(base, { R1, R2 }, { maintenant: new Date('2026-01-10T03:00:00Z') });
  assert.equal(b.r1.deja, true); assert.equal(b.r1.ecrites, 2);
  assert.ok(await base.jeuActif('journal-banque', 2025));
});
