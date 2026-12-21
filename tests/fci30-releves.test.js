// Lot FCI-30 (21/12/2026, feuille de route action 30) : relevés d'une société (FCI) dans le même lecteur et la même base que
// ceux des appartements, sans rien changer pour LMNP. Tests écrits avant de cocher : un seul total imprimé (CA), numéro du
// relevé, OCR en colonnes d'un scan (TSV tesseract), numéros consécutifs jugés, jeu au nom de l'entité, comptes par entité,
// journal de banque des appartements limité à leurs comptes. Données INVENTÉES (dépôt public) : montants et libellés fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { lireReleve, jugerReleve } from '../compta/preuves/releves.js';
import { colonnesDepuisTsv, estScan, LARGEUR_CARACTERE } from '../compta/preuves/ocr-colonnes.js';
import { faitsReleve, jeuReleves } from '../compta/faits/releves.js';
import { comptesDe, ENTITES, listerReleves } from '../api/_compta_journal.js';
import { nomJeu, rangerReleves } from '../api/_compta_faits_releves.js';
import { lignesDuJournal } from '../api/_compta_intermediaires.js';
import { rangerFaitsReleves } from '../compta/preuves/charger.mjs';

const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const col = (/** @type {string} */ g, /** @type {string} */ m, /** @type {number} */ fin) => g.padEnd(fin - m.length) + m;
const D = 80, C = 100;
const ENTETE = 'Date'.padEnd(10) + 'Libellé'.padEnd(D - 5 - 10) + 'Débit' + ' '.repeat(C - 6 - D) + 'Crédit';

/** relevé CA fictif à un seul total imprimé (mois sans débit : le total est dans la colonne Crédit) */
function caUnTotal({ n = '004', du = '30.09.2025', au = '31.10.2025', ancien = '100,00', credit = '25,50', nouveau = '125,50', debit = false } = {}) {
  return [
    ''.padEnd(60) + `RELEVE DE COMPTES EN EUROS N° ${n}`,
    ENTETE,
    col(`        Ancien solde créditeur au ${du}`, ancien, C),
    debit ? col('  15.10  PRELEVEMENT FICTIF', credit, D) : col('  15.10  VIREMENT FICTIF RECU', credit, C),
    debit ? col('        Total des opérations', credit, D) : col('        Total des opérations', credit, C),
    col(`        Nouveau solde créditeur au ${au}`, nouveau, C),
    '\f' + ''.padEnd(60) + `RELEVE DE COMPTES EN EUROS N° ${n}`
  ].join('\n');
}

test('CA : un seul total imprimé (colonne Crédit) = total des crédits, débits à 0 ; juge juste', () => {
  const r = lireReleve(caUnTotal(), 'CA');
  assert.equal(r.totC, 2550); assert.equal(r.totD, 0); assert.equal(r.numero, 4);
  assert.equal(jugerReleve(r).ok, true);
});

test('CA : un seul total imprimé (colonne Débit) = total des débits ; crédits à 0', () => {
  const r = lireReleve(caUnTotal({ nouveau: '74,50', debit: true }), 'CA');
  assert.equal(r.totD, 2550); assert.equal(r.totC, 0);
  assert.equal(jugerReleve(r).ok, true);
});

test('faits : numéro du relevé rangé une fois (même numéro sur chaque page), totaux « seul », origine ocr gardée', () => {
  const t = caUnTotal();
  const f = faitsReleve({ texte: t, banque: 'CA', octetsSha: sha('pdf'), nom: 'r.pdf', id: 'i', origine: 'ocr' });
  const num = f.faits.filter(([, v]) => v.champs.etiquette === 'numero');
  assert.equal(num.length, 1); assert.equal(Number(num[0][1].reference), 4);
  assert.equal(f.doc[1].origine, 'ocr');
  assert.ok(f.faits.some(([, v]) => v.champs.etiquette === 'total_credit' && v.champs.seul === 1));
  assert.ok(!f.faits.some(([, v]) => v.champs.etiquette === 'total_debit'));
  // numéros différents sur deux pages : pas de fait, à prouver
  const g = faitsReleve({ texte: t.replace(/N° 004$/, 'N° 005'), banque: 'CA', octetsSha: sha('pdf'), nom: 'r.pdf', id: 'i' });
  assert.equal(g.faits.filter(([, v]) => v.champs.etiquette === 'numero').length, 0);
  assert.ok(g.aProuver.some((x) => x.cle === 'numero'));
});

test('OCR : TSV tesseract → mots à leur colonne, traits de tableau écartés, mots proches collés ; scan = aucun mot', () => {
  const px = LARGEUR_CARACTERE;
  const mot = (/** @type {number} */ ligne, /** @type {number} */ x, /** @type {string} */ t, top = 100 * ligne) => `5\t1\t1\t1\t${ligne}\t1\t${Math.round(x)}\t${top}\t${Math.round(t.length * px)}\t30\t90\t${t}`;
  const tsv = ['level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext',
    mot(1, 10 * px, 'Total'), mot(1, 16 * px, 'des'), mot(1, 20 * px, 'opérations'), mot(1, 60 * px, '|'), mot(1, 94 * px, '25,50'),
    mot(2, 2 * px, '15.10'), mot(2, 10 * px, 'VIREMENT')].join('\n');
  const t = colonnesDepuisTsv([tsv, tsv]);
  const [l1, l2] = t.split('\n');
  assert.equal(l1.trimStart(), 'Total des opérations' + ' '.repeat(l1.indexOf('25,50') - l1.indexOf('opérations') - 10) + '25,50');
  assert.equal(l1.indexOf('25,50'), 94); assert.ok(!l1.includes('|'));
  assert.equal(l2.indexOf('VIREMENT'), 10);
  assert.equal(t.split('\f').length, 2);
  assert.equal(estScan(' \n\f \n'), true); assert.equal(estScan('RELEVE DE COMPTES'), false);
});

/** jeu d'un compte numéroté à partir de relevés fictifs enchaînés */
function jeuNumerote(/** @type {string[]} */ numeros) {
  const docs = [], journal = new Map();
  let ancien = 10000;
  const mois = ['01', '02', '03', '04'];
  numeros.forEach((n, i) => {
    const du = i ? `${['31.01', '28.02', '31.03'][i - 1]}.2025` : '31.12.2024', au = `${['31.01', '28.02', '31.03', '30.04'][i]}.2025`;
    const nouveau = ancien + 100;
    const t = caUnTotal({ n, du, au, ancien: `${ancien / 100},00`, credit: '1,00', nouveau: `${nouveau / 100},00` }).replace('15.10', `15.${mois[i]}`);
    const s = sha(t);
    const f = faitsReleve({ texte: t, banque: 'CA', octetsSha: s, nom: `${i}.pdf`, id: String(i) });
    const l = lireReleve(t, 'CA');
    journal.set(s, { releve: { ancien: l.ancien, nouveau: l.nouveau, total_debit: l.totD, total_credit: l.totC, du: l.du, au: l.au, operations: l.ops.length }, lignes: l.ops.map((o) => ({ rang: o.rang, date_op: o.date, montant: o.montant, libelle: o.libelle })) });
    docs.push({ doc: f.doc[0], compte: 'x', id: String(i), nom: `${i}.pdf`, modifie: null, texte_sha: f.doc[1].texte_sha, faits: f.faits });
    ancien = nouveau;
  });
  return jeuReleves(2025, { comptes: [{ id: 'x', banque: 'CA', numeros: true }], docs, journal, manquants: [] }, new Date('2026-01-02T00:00:00Z'), 'releves-fci');
}

test('numéros consécutifs jugés (config numeros) ; trou = à prouver ; jeu au nom de l\'entité', () => {
  const ok = jeuNumerote(['001', '002', '003', '004']);
  assert.match(ok.jeu[0], /^jeu:releves-fci:2025:/);
  assert.ok(!ok.jeu[1].a_prouver.some((/** @type {any} */ x) => /numéro/.test(x.raison)));
  assert.deepEqual(ok.jeu[1].config.comptes[0], { id: 'x', banque: 'CA', debut: null, fin: null, numeros: true });
  const trou = jeuNumerote(['001', '002', '004', '005']);
  assert.ok(trou.jeu[1].a_prouver.some((/** @type {any} */ x) => /non consécutifs \(2 puis 4\)/.test(x.raison)));
});

test('comptes par entité : LMNP garde ses 5 comptes (jeu « releves » inchangé), FCI a les siens, entité inconnue refusée', async () => {
  const lmnp = comptesDe('LMNP'), fci = comptesDe('FCI');
  assert.equal(lmnp.length, 5); assert.ok(lmnp.every((c) => !c.racine && !c.numeros));
  assert.equal(fci.length, 3); assert.ok(fci.every((c) => c.racine && c.numeros && !c.entites.includes('LMNP')));
  assert.deepEqual(comptesDe(), lmnp); assert.ok(ENTITES.includes('FCI'));
  assert.equal(nomJeu(), 'releves'); assert.equal(nomJeu('FCI'), 'releves-fci');
  assert.deepEqual(await listerReleves('jeton', 2025, 'XYZ'), { ok: false, erreur: 'entité sans compte suivi' });
  assert.equal((await rangerReleves('jeton', 2025, { releves: [] }, {}, 'XYZ')).erreur, 'entité sans compte suivi');
  // relevé d'un compte FCI envoyé au jeu LMNP : refusé (comptes de l'entité seulement)
  const r = await rangerReleves('jeton', 2025, { releves: [{ compte: fci[0].id, id: 'i', nom: 'n', empreinte: sha('a') }] }, { faits: /** @type {any} */ ({}) });
  assert.match(String(r.erreur), /compte suivi/);
});

test('journal de banque des appartements (base-banque, classement) : seulement les comptes LMNP', async () => {
  /** @type {string[]} */ const urls = [];
  await lignesDuJournal(2025, async (/** @type {string} */ u) => { urls.push(u); return []; });
  assert.ok(urls[0].includes(`compte=in.(${comptesDe('LMNP').map((c) => c.id).join(',')})`));
  assert.ok(!urls[0].includes('fci-'));
});

test('robot : entité passée au serveur, origine ocr envoyée', async () => {
  /** @type {any[]} */ const appels = [];
  const n = await rangerFaitsReleves(2025, [{ compte: 'fci-ca-courant', id: 'i', nom: 'n', empreinte: sha('a'), origine: 'ocr' }], new Map(), async (q, c) => { appels.push([q, c]); return { ok: true, aLire: [] }; }, () => {}, '&entite=FCI');
  assert.equal(n, 0); assert.equal(appels[0][0], 'op=relevefaits&an=2025&entite=FCI'); assert.equal(appels[0][1].releves[0].origine, 'ocr');
});

test('workflow « Journal de banque » : OCR installé, entité en paramètre', () => {
  const y = readFileSync(new URL('../.github/workflows/compta-journal.yml', import.meta.url), 'utf8');
  assert.match(y, /tesseract-ocr-fra/); assert.match(y, /\$\{ENTITE:\+--entite="\$ENTITE"\}/);
});
