// Lot releves-2026-1 (23/12/2026) : trois défauts de lecture des relevés de 2026 (étape 42). Données FICTIVES (dépôt public) :
// intérêts débiteurs LCL datés d'avant le début du relevé, et relevé préliminaire N26 repris par le relevé définitif.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireReleve, jugerReleve, jugerChaine, VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { couvertureAnnee, soldeFinAnnee } from '../compta/preuves/comptes.js';
import { doublonsEntreReleves, memeDebut, finDuNom, aLireEnsuite } from '../compta/preuves/charger.mjs';
import { controlerLecture, chargerReleve, listerReleves, SUIVIS } from '../api/_compta_journal.js';

const col = (/** @type {string} */ gauche, /** @type {string} */ montant, /** @type {number} */ fin) => gauche.padEnd(fin - montant.length) + montant;
const D = 80, C = 100;
const ENTETE = 'Date'.padEnd(10) + 'Libellé'.padEnd(D - 5 - 10) + 'Débit' + ' '.repeat(C - 6 - D) + 'Crédit';

/** relevé LCL : ancien 100,00, intérêts 5,00 au débit, virement 50,00 au crédit */
function lcl({ du = '06.01.2026', au = '05.02.2026', jour = '31.12', libelle = 'INTERETS DEBITEURS AU 31 12 25  31.12.25', nouveau = '145,00', autres = /** @type {string[]} */ ([]), totD = '5,00' } = {}) {
  return [
    `RELEVE DE COMPTE du ${du} au ${au}`, ENTETE, col('        ANCIEN SOLDE', '100,00', C),
    col(`  ${jour}  ${libelle}`, '5,00', D), '      DEPASS        5,00€TEG 1,00%', ...autres,
    col('  10.01  VIREMENT FICTIF', '50,00', C),
    col('        TOTAUX', totD, D) + '150,00'.padStart(C - D), col('  05.02  SOLDE EN EUROS', nouveau, C)
  ].join('\n');
}
const luLcl = (/** @type {Parameters<typeof lcl>[0]} */ o = {}) => lireReleve(lcl(o), 'LCL');
const HORS = 'opération datée hors de la période du relevé';

test('LCL : intérêts au 31/12 imprimés dans le relevé de janvier = premier jour du relevé, date imprimée gardée dans le libellé', () => {
  const r = luLcl();
  assert.deepEqual(jugerReleve(r), { ok: true, ecarts: [], operations: 2 });
  assert.equal(r.ops[0].date, '2026-01-06');
  assert.match(r.ops[0].libelle, /^\[date imprimée : 31\/12\/2025\] \| INTERETS DEBITEURS AU 31 12 25/);
  assert.equal(r.ops[0].montant, -500);
  assert.equal(VERSION_LECTEUR, 'releves-3');
});

test('LCL : aucune ligne dans l\'exercice clos, soldes au 31/12 prouvés des deux côtés', () => {
  const dec = { du: '2025-12-06', au: '2026-01-05', ancien: 8000, nouveau: 10000, ops: [{ date: '2025-12-20', montant: 2000 }] };
  const jan25 = { du: '2024-12-06', au: '2025-12-05', ancien: 8000, nouveau: 8000, ops: [] };
  const fev = /** @type {any} */ (luLcl());
  assert.equal(fev.ops.filter((/** @type {any} */ o) => o.date < '2026-01-01').length, 0);
  assert.equal(soldeFinAnnee([jan25, dec, fev], 2025).solde, 10000);
  const reste = { du: '2026-02-06', au: '2026-12-31', ancien: 14500, nouveau: 14500, ops: [] };
  assert.deepEqual(soldeFinAnnee([dec, fev, reste], 2026), { ok: true, solde: 14500, debut: 10000 });
});

test('LCL : relevé qui commence du 1er au 5 janvier : même règle, jamais une ligne au 31/12 acceptée en silence', () => {
  const r = luLcl({ du: '03.01.2026' });
  assert.equal(jugerReleve(r).ok, true);
  assert.equal(r.ops[0].date, '2026-01-03');
  for (const libelle of ['INTERETS DEBITEURS AU 30 12 25', 'INTERETS DEBITEURS', 'INTERETS DEBITEURS AU 31 02 25']) {
    const x = luLcl({ du: '03.01.2026', libelle });
    assert.equal(jugerReleve(x).ok, false, libelle);
    assert.match(jugerReleve(x).ecarts.join(' ; '), /intérêts débiteurs datés d'avant le début/);
    assert.equal(x.ops[0].libelle.startsWith('['), false);
  }
});

test('LCL : ce qui reste comme avant (date dans la période, autre opération, intérêts trop vieux, totaux faux)', () => {
  const dedans = luLcl({ jour: '15.01', libelle: 'INTERETS DEBITEURS AU 15 01 26' });
  assert.deepEqual([dedans.ops[0].date, dedans.ops[0].libelle.startsWith('INTERETS'), jugerReleve(dedans).ok], ['2026-01-15', true, true]);
  assert.ok(jugerReleve(luLcl({ libelle: 'CARTE FICTIVE' })).ecarts.includes(HORS));
  const proche = luLcl({ du: '03.01.2026', libelle: 'CARTE FICTIVE' });
  assert.deepEqual([proche.ops[0].date, jugerReleve(proche).ok], ['2025-12-31', true]);
  assert.equal(jugerReleve(luLcl({ jour: '30.11', libelle: 'INTERETS DEBITEURS AU 30 11 25' })).ok, false, 'plus de 31 jours avant');
  assert.ok(jugerReleve(luLcl({ nouveau: '146,00' })).ecarts.includes('soldes imprimés incohérents'));
  const bred = lireReleve(['  Relevé de comptes', '                  5 février 2026', ENTETE, col('  06.01                 Solde précédent', '100,00', C),
    col('  31.12  INTERETS DEBITEURS AU 31 12 25', '5,00', D), col('                 Total des mouvements', '5,00', D), col('  05.02                 Nouveau solde', '95,00', C)].join('\n'), 'BRED');
  assert.deepEqual([bred.du, bred.ops[0].date, bred.ops[0].libelle.startsWith('INTERETS')], ['2026-01-06', '2025-12-31', true], 'règle LCL seulement');
  assert.ok(jugerReleve(bred).ecarts.includes(HORS));
});

test('LCL : deux lignes d\'intérêts, chacune jugée seule', () => {
  const r = luLcl({ autres: [col('  15.01  INTERETS DEBITEURS AU 15 01 26', '5,00', D)], totD: '10,00', nouveau: '140,00' });
  assert.equal(jugerReleve(r).ok, true);
  assert.deepEqual(r.ops.slice(0, 2).map((/** @type {any} */ o) => o.date), ['2026-01-06', '2026-01-15']);
});

/** relevé N26 fictif */
const n26 = (/** @type {{ titre?: string, au?: string, frais?: boolean }} */ { titre = 'Relevé de compte N° 10/2026', au = '31.10.2026', frais = true } = {}) => [
  'Titulaire Fictif', 'Description                Date de réservation   Montant', 'Achat fictif               04.10.2026    -10,00€',
  ...(frais ? ['Frais fictifs              27.10.2026     -5,00€'] : []), titre, `01.10.2026 jusqu'au ${au}`, '',
  'Ancien solde                 +100,00€', `Transactions sortantes        ${frais ? '-15,00€' : '-10,00€'}`, 'Transactions entrantes          0,00€', `Votre nouveau solde           ${frais ? '+85,00€' : '+90,00€'}`
].join('\n');
const lu = (/** @type {Parameters<typeof n26>[0]} */ o, empreinte = 'a'.repeat(64)) => ({ .../** @type {any} */ (lireReleve(n26(o), 'N26')), empreinte, version_lecteur: VERSION_LECTEUR });
const PRELIM = { titre: 'Relevé préliminaire', au: '26.10.2026', frais: false };

test('N26 : le titre « Relevé préliminaire » fait refuser le relevé, ailleurs le mot ne compte pas', () => {
  for (const titre of ['Relevé préliminaire', 'Relevé préliminaire'.normalize('NFD'), '   Relevé  préliminaire', 'Titulaire Fictif          Relevé préliminaire', 'Relevé préliminaire          Émis le']) {
    const p = lu({ ...PRELIM, titre });
    assert.equal(p.preliminaire, true, titre);
    assert.deepEqual(jugerReleve(p).ecarts, ['relevé préliminaire : relevé définitif attendu']);
    assert.ok(controlerLecture(p).includes('relevé préliminaire : relevé définitif attendu'), 'refusé aussi par le serveur');
  }
  const d = lu({ titre: 'Relevé de compte N° 10/2026\nCe document remplace tout relevé préliminaire.' });
  assert.deepEqual([d.preliminaire, jugerReleve(d).ok], [undefined, true]);
});

test('N26 : le défaut d\'avant (soldes non enchaînés, opérations en double) disparaît sans le préliminaire', () => {
  const p = lu(PRELIM, 'b'.repeat(64)), d = lu({});
  assert.equal(jugerChaine([p, d]).ok, false);
  assert.equal(doublonsEntreReleves([p, d]), 1);
  assert.equal(jugerChaine([d]).ok, true);
});

test('N26 : le motif suivi ne prend que les fichiers datés du dernier jour d\'un mois', async () => {
  const c = /** @type {any} */ (SUIVIS.comptes.find((/** @type {any} */ x) => x.id === 'n26-courant')), re = new RegExp(c.motif);
  const fin = /\d{4}\\\.pdf\$$/.exec(c.motif); assert.ok(fin, 'motif terminé par les 4 derniers chiffres du compte');
  const nom = (/** @type {string} */ j) => `${j} - Releve N26 compte ${fin[0].slice(0, 4)}.pdf`;
  for (const j of ['2026-01-31', '2026-02-28', '2028-02-29', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31']) assert.ok(re.test(nom(j)), j);
  for (const j of ['2026-10-26', '2026-10-30', '2026-04-31', '2026-02-30', '2026-02-27', '2026-13-31', '2026-01-30']) assert.equal(re.test(nom(j)), false, j);
  const vrai = globalThis.fetch;
  try {
    globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => new Response(JSON.stringify({ value: /N26\/2026|N26%2F2026/.test(String(u)) ? [nom('2026-10-26'), nom('2026-10-31')].map((name) => ({ id: name, name, file: {} })) : [] })));
    const l = /** @type {any} */ (await listerReleves('jeton', 2026));
    assert.deepEqual(l.comptes.find((/** @type {any} */ x) => x.id === 'n26-courant').annee.map((/** @type {any} */ f) => f.nom), [nom('2026-10-31')]);
  } finally { globalThis.fetch = vrai; }
});

test('robot : deux relevés N26 de même début = aucun des deux chargé ; fin lue ≠ date du nom = écart', () => {
  const a = lu({ titre: 'Titre inconnu', au: '26.10.2026', frais: false }, 'b'.repeat(64)), b = lu({});
  assert.deepEqual([memeDebut(a, [a, b]), memeDebut(b, [a, b]), memeDebut(b, [b])], [true, true, false]);
  assert.equal(memeDebut({ ...a, banque: 'CA' }, [{ ...a, banque: 'CA' }, { ...b, banque: 'CA' }]), false, 'N26 seulement');
  assert.equal(memeDebut(b, [b, { erreur: 'PDF injoignable' }]), false);
  assert.equal(memeDebut(b, [b, lu(PRELIM, 'c'.repeat(64))]), false, 'préliminaire reconnu : il est écarté seul, le définitif passe');
  assert.equal(finDuNom({ ...b, nom: '2026-10-31 - fictif.pdf' }), true);
  assert.equal(finDuNom({ ...a, nom: '2026-10-31 - fictif.pdf' }), false);
  assert.equal(finDuNom({ ...a, banque: 'SG', nom: '2026-10-31 - fictif.pdf' }), true, 'N26 seulement');
});

test('robot : un préliminaire de l\'année suivante est sauté, le relevé d\'après est lu', () => {
  assert.equal(aLireEnsuite({ preliminaire: true, au: '2026-01-31' }, 2025), true);
  assert.equal(aLireEnsuite({ au: '2026-01-31' }, 2025), false);
  assert.equal(aLireEnsuite({ au: '2025-12-31' }, 2025), false);
  assert.equal(aLireEnsuite({ au: '2025-12-30' }, 2025), true);
  assert.equal(aLireEnsuite({ erreur: 'x' }, 2025), false);
  assert.deepEqual(couvertureAnnee(['d'], ['j1', 'j2', 'j3'], 2025, (n) => (n === 'j1' ? '2026-01-31' : '2026-02-28'), (n) => n === 'j1'), ['d', 'j1', 'j2']);
  const src = readFileSync(new URL('../compta/preuves/charger.mjs', import.meta.url), 'utf8');
  assert.match(src, /!l\.erreur && !l\.preliminaire && !envoi/, 'jamais envoyé aux faits');
  // branchements dans la boucle du robot : chaque garde est posée AVANT le chargement
  const boucle = src.slice(src.indexOf('for (const l of lectures) {\n      total++'), src.indexOf("await appli('op=charger'"));
  for (const x of ['if (l.preliminaire) { ecarts++', 'if (memeDebut(l, lectures)) { j.ok = false', 'if (!finDuNom(l)) { j.ok = false', 'if (!j.ok) { ecarts++']) assert.ok(boucle.includes(x), x);
  assert.match(src, /if \(!aLireEnsuite\(x, AN\)\) break;/);
  assert.match(src, /\(n\) => !!\(lus\.get\(n\) \|\| \{\}\)\.preliminaire\)/);
  assert.match(src, /filter\(\(l\) => !l\.erreur && !l\.preliminaire\)/, 'hors chaîne et couverture');
});

test('serveur : relevé N26 de même début déjà en base sous une autre empreinte = refus, rien d\'ajouté', async () => {
  const vrai = globalThis.fetch, octets = Buffer.from('fictif');
  const { createHash } = await import('node:crypto');
  const sha = createHash('sha256').update(octets).digest('hex');
  const c = /** @type {any} */ (SUIVIS.comptes.find((/** @type {any} */ x) => x.id === 'n26-courant'));
  const nom = `2026-10-31 - Releve N26 compte ${/(\d{4})\\\.pdf\$$/.exec(c.motif)?.[1]}.pdf`;
  /** @type {any[]} */ const ecrits = [];
  const base = (/** @type {any[]} */ connus) => /** @type {any} */ (async (/** @type {string} */ u, /** @type {any} */ o) => {
    if (o && o.method === 'POST') { ecrits.push(u); return null; }
    if (/^compta_releves\?compte=/.test(u)) { assert.match(u, /du=eq\.2026-10-01/); assert.match(u, /version_lecteur=eq\.releves-3/); return connus; }
    return [];
  });
  try {
    globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => (/\/content/.test(String(u)) ? new Response(octets) : new Response(JSON.stringify({ name: nom, parentReference: { path: `/drive/root:/${SUIVIS.racine}/${c.dossier}/2026` } }))));
    const o = { at: 'jeton', compte: c.id, id: 'x', lecture: lu({}, sha), versionCode: 'essai' };
    const non = /** @type {any} */ (await chargerReleve({ ...o, base: base([{ empreinte: 'b'.repeat(64) }]) }));
    assert.equal(non.ok, false); assert.match(non.refus.join(), /même début déjà en base/); assert.deepEqual(ecrits, []);
    assert.equal((await chargerReleve({ ...o, base: base([{ empreinte: sha }]) })).ok, true, 'lui-même : reprise permise');
    ecrits.length = 0;
    assert.equal((await chargerReleve({ ...o, base: base([]) })).ok, true); assert.equal(ecrits.length, 2);
  } finally { globalThis.fetch = vrai; }
});
