// Lot Chelsy-35 (21/12/2026, feuille de route action 35) : relevés de Chelsy Invest dans le même lecteur et la même base que
// ceux des appartements et de FCI. Tests écrits avant de cocher : relevé annuel de dépôt à terme (deux valorisations, aucun
// mouvement), mouvement imprimé entre les deux = refusé, faits « position » sans total, solde au 31/12 du dépôt, dossier sans
// sous-dossier d'année, copies jamais chargées et jugées doublons par une règle fixe. Données INVENTÉES (dépôt public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireReleve, jugerReleve } from '../compta/preuves/releves.js';
import { faitsReleve, jeuReleves } from '../compta/faits/releves.js';
import { comptesDe, ENTITES, listerReleves, telechargerReleve, SUIVIS } from '../api/_compta_journal.js';
import { copieDe } from '../compta/preuves/charger.mjs';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const droite = (/** @type {string} */ g, /** @type {string} */ m, /** @type {number} */ fin = 130) => g.padEnd(fin - m.length) + m;

/** relevé annuel fictif d'un dépôt à terme (format du Crédit Agricole), sur deux pages comme le vrai */
function dat({ avant = '31.12.2024', apres = '31.12.2025', capitalAvant = '1 000,00', capital = '1 000,00', mouvement = false } = {}) { // inventé
  const p1 = ['                    RELEVÉ ANNUEL DÉPÔT À TERME', `                    SITUATION AU ${apres}`, 'SYNTHÈSE DE VOTRE CONTRAT',
    droite('   DAT FICTIF        01.01.2020   01.01.2030', `${capital}     ${capital}`)].join('\n');
  const p2 = ['                    DÉTAIL DE VOS PRODUITS', droite('   Echéance au 01.01.2030', 'Mouvements              Solde'),
    droite(`   VALORISATION EN CAPITAL DE VOTRE DAT AU ${avant}`, capitalAvant),
    ...(mouvement ? [droite('   15.06 VERSEMENT COMPLEMENTAIRE', '500,00', 100)] : []),
    droite(`   VALORISATION EN CAPITAL DE VOTRE DAT AU ${apres}`, capital),
    droite('   Intérêts nets versés du 01.01.2025 au 31.12.2025', '12,34', 100),
    droite('   Intérêts courus non échus du 24.11.2025 au 31.12.2025 (1)', '1,23', 100)].join('\n');
  return `${p1}\n\f${p2}\n`;
}

test('DAT : relevé annuel lu comme un relevé sans opération (ancien = valorisation de l\'an passé, nouveau = de l\'année)', () => {
  const r = lireReleve(dat(), 'CA');
  assert.equal(r.ancien, 100000); assert.equal(r.nouveau, 100000);
  assert.equal(r.du, '2024-12-31'); assert.equal(r.au, '2025-12-31');
  assert.equal(r.totD, 0); assert.equal(r.totC, 0); assert.equal(r.ops.length, 0); assert.equal(r.position, true);
  assert.equal(jugerReleve(r).ok, true);
});

test('DAT : ligne chiffrée entre les deux valorisations = mouvement non lu → totaux illisibles, juge refuse', () => {
  const r = lireReleve(dat({ mouvement: true, capital: '1 500,00' }), 'CA'); // inventé
  assert.ok(Number.isNaN(r.totD)); assert.equal(r.position, undefined);
  assert.equal(jugerReleve(r).ok, false);
});

test('DAT : capital changé sans mouvement imprimé → juge refuse (ancien + 0 − 0 ≠ nouveau)', () => {
  const r = lireReleve(dat({ capital: '1 500,00' }), 'CA'); // inventé
  assert.equal(jugerReleve(r).ok, false);
  assert.ok(jugerReleve(r).ecarts.includes('soldes imprimés incohérents'));
});

test('DAT : une seule valorisation lisible → rien de sûr (soldes et fin illisibles)', () => {
  const r = lireReleve(dat().replace(/VALORISATION EN CAPITAL DE VOTRE DAT AU 31\.12\.2024/, 'VALORISATION ILLISIBLE'), 'CA');
  assert.equal(jugerReleve(r).ok, false);
});

test('relevé CA ordinaire inchangé : un texte sans valorisation de DAT ne passe jamais par le lecteur du DAT', () => {
  const t = ['Date      Libellé'.padEnd(75) + 'Débit' + ' '.repeat(14) + 'Crédit',
    droite('        Ancien solde créditeur au 31.12.2024', '100,00', 100), droite('  15.01  VIREMENT FICTIF', '1,00', 100),
    droite('        Total des opérations', '1,00', 100), droite('        Nouveau solde créditeur au 31.01.2025', '101,00', 100)].join('\n');
  const r = lireReleve(t, 'CA');
  assert.equal(r.position, undefined); assert.equal(r.ops.length, 1); assert.equal(jugerReleve(r).ok, true);
});

/** jeu d'un compte DAT fictif : relevés annuels enchaînés, journal de banque sans ligne */
function jeuDat(/** @type {string[][]} */ periodes) {
  const docs = [], journal = new Map();
  periodes.forEach(([avant, apres], i) => {
    const t = dat({ avant, apres }), s = sha(t + i);
    const f = faitsReleve({ texte: t, banque: 'CA', octetsSha: s, nom: `${i}.pdf`, id: String(i) });
    const l = lireReleve(t, 'CA');
    journal.set(s, { releve: { ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, du: l.du, au: l.au, operations: 0 }, lignes: [] });
    docs.push({ doc: f.doc[0], compte: 'd', id: String(i), nom: `${i}.pdf`, modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits, aProuver: f.aProuver });
  });
  return { docs, j: jeuReleves(2025, { comptes: [{ id: 'd', banque: 'CA' }], docs, journal, manquants: [] }, new Date('2026-01-20T00:00:00Z'), 'releves-chelsy') };
}

test('faits du DAT : soldes et période rangés (marqués position), aucun total à prouver ; solde au 31/12 calculé', () => {
  const { docs, j } = jeuDat([['31.12.2023', '31.12.2024'], ['31.12.2024', '31.12.2025']]);
  for (const d of docs) {
    assert.deepEqual(d.aProuver, []);
    const etiq = d.faits.map(([, v]) => v.champs.etiquette).sort();
    assert.deepEqual(etiq, ['ancien', 'debut', 'fin', 'nouveau']);
    assert.ok(d.faits.filter(([, v]) => ['ancien', 'nouveau'].includes(v.champs.etiquette)).every(([, v]) => v.champs.position === 1));
  }
  assert.deepEqual(j.jeu[1].a_prouver, []);
  assert.equal(j.jeu[1].comptes[0].solde_31_12, 100000);
  assert.match(j.jeu[0], /^jeu:releves-chelsy:2025:/);
});

test('faits du DAT : sans le relevé qui contient le 31/12 de l\'année, solde à prouver (jamais supposé)', () => {
  const { j } = jeuDat([['31.12.2023', '31.12.2024']]);
  assert.equal(j.jeu[1].comptes[0].solde_31_12, null);
  assert.ok(j.jeu[1].a_prouver.some((/** @type {any} */ x) => /fin d'année non couverte/.test(x.raison)));
});

test('config : 3 comptes CHELSY (courant, excédent, DAT), un seul dossier sans année, aucun numéro complet, copies à part', () => {
  const c = comptesDe('CHELSY');
  assert.equal(c.length, 3); assert.ok(ENTITES.includes('CHELSY'));
  for (const x of c) {
    assert.equal(x.annees, false); assert.ok(x.racine); assert.ok(x.copies); assert.deepEqual(x.entites, ['CHELSY']);
    assert.ok(!/\d{6,}/.test(x.motif + x.copies), 'aucun numéro de compte complet dans la config (dépôt public)');
  }
  assert.ok(!comptesDe('LMNP').some((x) => x.entites.includes('CHELSY')));
  // un nom de relevé numéroté n'est jamais une copie, et une copie n'est jamais un relevé
  const nom = '2025-03-31 - Relevé 003 compte courant 0005245 - Chelsy Invest.pdf', copie = '2025-03-31 - Relevé compte courant 0005245 - Chelsy Invest (2).pdf';
  const cc = /** @type {any} */ (c.find((x) => /courant/.test(x.id)));
  assert.ok(new RegExp(cc.motif).test(nom)); assert.ok(!new RegExp(cc.motif).test(copie)); assert.ok(new RegExp(cc.copies).test(copie));
});

/** fetch fictif de Graph : un seul dossier de compte, sans sous-dossier d'année */
function graph(/** @type {string[]} */ noms, /** @type {string} */ dossier) {
  /** @type {string[]} */ const vus = [];
  const f = async (/** @type {any} */ url) => {
    const u = String(url); vus.push(decodeURIComponent(u));
    if (/\/children/.test(u)) return new Response(JSON.stringify({ value: decodeURIComponent(u).includes(`${dossier}:`) ? noms.map((n, i) => ({ name: n, id: `id${i}`, file: {} })) : [] }), { status: 200 });
    const i = Number(/items\/id(\d+)/.exec(u)?.[1]);
    if (/\$select=name,parentReference/.test(u)) return new Response(JSON.stringify({ name: noms[i], parentReference: { path: `/drive/root:/${dossier}` } }), { status: 200 });
    return new Response(Buffer.from('pdf'), { status: 200 });
  };
  return { f, vus };
}

test('dossier sans année : année = date en tête du nom ; « AAAA - … » compte aussi ; copies listées à part', async () => {
  const cc = /** @type {any} */ (comptesDe('CHELSY').find((x) => /excedent/.test(x.id)));
  const dossier = `${cc.racine}/${cc.dossier}`;
  const noms = ['2024-12-31 - Relevé 012 compte excédent 0009288 - Chelsy Invest.pdf', '2025-01-31 - Relevé 001 compte excédent 0009288 - Chelsy Invest.pdf',
    '2025-01-31 - Relevé compte excédent 0009288 - Chelsy Invest.pdf', '2025 - Relevé 1 - Chelsy Invest.pdf', '2026-02-28 - Relevé 001 compte excédent 0009288 - Chelsy Invest.pdf',
    '2025-01 - E-relevé de factures (frais bancaires) - Chelsy Invest.pdf'];
  const { f, vus } = graph(noms, dossier);
  const avant = globalThis.fetch; globalThis.fetch = /** @type {any} */ (f);
  try {
    const l = await listerReleves('jeton', 2025, 'CHELSY');
    const x = /** @type {any} */ (l.comptes.find((/** @type {any} */ y) => y.id === cc.id));
    assert.deepEqual(x.annee.map((/** @type {any} */ y) => y.nom), [noms[1]]);
    assert.deepEqual(x.suivante.map((/** @type {any} */ y) => y.nom), [noms[4]]);
    assert.deepEqual(x.copies.map((/** @type {any} */ y) => y.nom), [noms[3], noms[2]]);
    assert.ok(!vus.some((u) => u.includes(`${dossier}/2025`)), 'aucun sous-dossier d\'année demandé');
    // relevé : téléchargé ; copie : refusée comme relevé, acceptée seulement en copie
    assert.equal((await telechargerReleve('jeton', cc.id, 'id1')).nom, noms[1]);
    await assert.rejects(telechargerReleve('jeton', cc.id, 'id2'), /hors des relevés/);
    assert.equal((await telechargerReleve('jeton', cc.id, 'id2', true)).nom, noms[2]);
    await assert.rejects(telechargerReleve('jeton', cc.id, 'id1', true), /hors des relevés/);
    // compte sans copies suivies : aucune copie téléchargeable
    await assert.rejects(telechargerReleve('jeton', SUIVIS.comptes[0].id, 'id2', true), /sans copies/);
  } finally { globalThis.fetch = avant; }
});

test('copie = doublon seulement si même période, mêmes soldes et totaux, mêmes opérations (libellé ignoré)', () => {
  const ops = [{ date: '2025-01-15', montant: 100, libelle: 'VIREMENT FICTIF', page: 1, rang: 1 }];
  const lu = { du: '2024-12-31', au: '2025-01-31', ancien: 1000, nouveau: 1100, totD: 0, totC: 100, ops, empreinte: sha('a') };
  const scan = { ...lu, ops: [{ ...ops[0], libelle: 'VIREMENT  FICTIF lu par OCR' }], empreinte: sha('b') };
  assert.equal(copieDe(scan, [lu]), lu);
  assert.equal(copieDe({ ...scan, ops: [{ ...ops[0], montant: 101 }], nouveau: 1101, totC: 101 }, [lu]), null);
  assert.equal(copieDe({ ...scan, au: '2025-02-01' }, [lu]), null);
  assert.equal(copieDe({ ...scan, nouveau: 1200 }, [lu]), null, 'copie qui ne passe pas le juge : jamais un doublon');
  assert.equal(copieDe({ erreur: 'illisible' }, [lu]), null);
  // DAT : relevé annuel relu = doublon
  const d = lireReleve(dat(), 'CA');
  assert.equal(copieDe(lireReleve(dat(), 'CA'), [{ ...d, empreinte: sha('c') }])?.au, '2025-12-31');
});
