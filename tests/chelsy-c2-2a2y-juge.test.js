// Lot C2-2a2-y : juge de la 2033-D cadres II (déficits, trois « 982 »), III (divers) et IV (travailleurs indépendants),
// sur des pages inventées qui reprennent la mise en page réelle (ancres en champ entier, « bis » et « … ter » alignés).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANGEES_2033D } from '../compta/preuves/liasse-pages.js';
import { juge2033D, lireCadresII_IV, CODES_2033D_II, CODES_2033D_III, CODES_2033D_IV, VERSION_JUGE_IS } from '../compta/preuves/liasse-is-pages.js';
import { CADRES_II_IV_VIDES, CADRE_IB_VIDE } from './chelsy-c2-2a2y-page.js';

const ENTETE = 'DGFiP N° 2033-D 2026\n                RELEVÉ DES PROVISIONS - DÉFICITS REPORTAB LES - DIVERS';
const IA = [...RANGEES_2033D, ['601', '603', '605', '607']].map((r) => `   Ligne de provision   ${r.join('          ')}`).join('\n');
/** remplace la ligne qui finit par le code (colonne fixe) en ajoutant un champ à droite */
const apres = (/** @type {string} */ t, /** @type {string} */ code, /** @type {string} */ ajout) => t.replace(new RegExp(`^(.*\\b${code})$`, 'm'), `$1       ${ajout}`);
const page = (/** @type {string} */ cadres = CADRES_II_IV_VIDES) => `${ENTETE}\n${IA}\n${CADRE_IB_VIDE}\n${cadres}`;
const et = (/** @type {any} */ j, /** @type {string} */ k) => j.cases[`2033-D|${k}`];
const TOUS = [...CODES_2033D_II, ...CODES_2033D_III, ...CODES_2033D_IV];

test('C2-2a2-y-1 : vides ancrées (19 cases) ; en-tête de page « … DIVERS » et « Déficits reportables » non pris pour des ancres ; version', () => {
  assert.match(VERSION_JUGE_IS, /^juge-is-a[23]/);
  const r = lireCadresII_IV(page());
  assert.equal(r.raison, null);
  assert.deepEqual(lireCadresII_IV(page(CADRES_II_IV_VIDES.replace(' Déficits imputés', ' Report des déficits DIVERS\n Déficits imputés'))).illisibles, []);
  assert.deepEqual(r.illisibles, []);
  const j = juge2033D(page());
  for (const k of TOUS) assert.equal(et(j, k).etat, 'vide-ancre', k);
});

test('C2-2a2-y-2 : 982, 982 bis (sans contrôle), 982 ter nombre, 860 et 870 imprimés ; 870 = 984 + 860', () => {
  let t = apres(CADRES_II_IV_VIDES, '982', '5 000'); // inventé (1re ligne : seul 982)
  t = t.replace(/^\s{64}982\s+982$/m, `${' '.repeat(64)}982     700`.padEnd(128) + '982     3'); // inventé (sans décaler le 3e 982)
  t = apres(apres(t, '860', '226'), '870', '226'); // inventé
  const j = juge2033D(page(t));
  assert.equal(et(j, '982').valeur, 5000); // inventé
  assert.equal(et(j, '982 bis').valeur, 700); // inventé
  assert.equal(et(j, '982 ter').valeur, 3); // inventé
  assert.equal(et(j, '870').valeur, 226); // inventé
  assert.ok(j.controles.some((c) => c.nom === '870 = 984 + 860' && c.ok));
  const faux = juge2033D(page(apres(apres(CADRES_II_IV_VIDES, '860', '226'), '870', '300'))); // inventé
  assert.ok(faux.controles.some((c) => c.nom === '870 = 984 + 860' && !c.ok));
  assert.equal(et(faux, '983').etat, 'illisible');
});

test('C2-2a2-y-3 : 982 ter « 1 234 » (pas un nombre) = illisible ; 982 en 2 ou 4 occurrences, « bis » décalé, « ter » absent = les trois illisibles', () => {
  const nonNombre = CADRES_II_IV_VIDES.replace(/^(\s{64}982\s+982)$/m, '$1     1 234'); // inventé
  assert.ok(lireCadresII_IV(page(nonNombre)).illisibles.includes('982 ter'));
  const trois = (/** @type {string} */ t) => ['982', '982 bis', '982 ter'].every((k) => lireCadresII_IV(page(t)).illisibles.includes(k));
  assert.ok(trois(CADRES_II_IV_VIDES.replace(/^(\s{64}982)\s+982$/m, '$1')));
  assert.ok(trois(CADRES_II_IV_VIDES.replace(' Déficits imputés', ' Déficits imputés   982')));
  assert.ok(trois(CADRES_II_IV_VIDES.replace(/^ {65}bis {18}/m, `${' '.repeat(75)}bis${' '.repeat(8)}`)));
  assert.ok(trois(CADRES_II_IV_VIDES.replace('bis                  Nombre', 'bis  Nombre')));
  assert.ok(trois(CADRES_II_IV_VIDES.replace('sur l’exercice ter', 'sur l’exercice')));
});

test('C2-2a2-y-4 : montant orphelin (ligne « bis », cadre III, cadre IV) = vides du cadre illisibles ; renvoi « (1) » et « 154 bis » ne sont pas des montants', () => {
  const r2 = lireCadresII_IV(page(CADRES_II_IV_VIDES.replace(' Déficits transférés de plein droit', ' Déficits transférés de plein droit          4 500'))); // inventé
  assert.ok(r2.illisibles.includes('983'));
  assert.match(String(r2.raison), /orphelin dans le cadre II/);
  const r3 = lireCadresII_IV(page(CADRES_II_IV_VIDES.replace('  III         DIVERS', '  III         DIVERS\n          1 500'))); // inventé
  assert.ok(r3.illisibles.includes('374') && !r3.illisibles.includes('983'));
  const r4 = lireCadresII_IV(page(CADRES_II_IV_VIDES.replace(' Sommes à déduire', '  1 500   Sommes à déduire'))); // inventé
  assert.ok(r4.illisibles.includes('693') && !r4.illisibles.includes('374'));
  assert.deepEqual(lireCadresII_IV(page(CADRES_II_IV_VIDES.replace(' Déficits transférés de plein droit', ' Déficits transférés          (1)'))).illisibles, []);
});

test('C2-2a2-y-5 : ancre « DIVERS » absente ou en double, « DÉFICITS REPORTABLES » absente = cadres bornés illisibles', () => {
  const sans = lireCadresII_IV(page(CADRES_II_IV_VIDES.replace('  III         DIVERS', '  III         AUTRES')));
  for (const k of [...CODES_2033D_II, ...CODES_2033D_III, ...CODES_2033D_IV]) assert.ok(sans.illisibles.includes(k), k);
  const double = lireCadresII_IV(page(CADRES_II_IV_VIDES.replace(' Déficits imputés', '  DIVERS\n Déficits imputés')));
  assert.ok(double.illisibles.includes('983') && double.illisibles.includes('381'));
  const sansII = lireCadresII_IV(page(CADRES_II_IV_VIDES.replace('DÉFICITS REPORTABLES', 'Déficits reportables')));
  assert.ok(sansII.illisibles.includes('982') && sansII.illisibles.includes('381') && sansII.illisibles.includes('690'));
});

test('C2-2a2-y-6 : contrôles « dont » et revenu brut social : 325 > 381, 692 et 693 non nuls = faux ; case manquante = faux', () => {
  const dont = juge2033D(page(apres(apres(CADRES_II_IV_VIDES, '381', '100'), '325', '150'))); // inventé
  assert.ok(dont.controles.some((c) => c.nom === '325 ≤ 381 (dont)' && !c.ok));
  assert.ok(dont.controles.some((c) => c.nom === '327 ≤ 381 (dont)' && c.ok));
  const d327 = juge2033D(page(apres(apres(CADRES_II_IV_VIDES, '381', '100'), '327', '150'))); // inventé
  assert.ok(d327.controles.some((c) => c.nom === '327 ≤ 381 (dont)' && !c.ok));
  const rbs = juge2033D(page(apres(apres(CADRES_II_IV_VIDES, '692', '20'), '693', '30'))); // inventé
  assert.ok(rbs.controles.some((c) => c.nom === '692 et 693 pas tous deux non nuls' && !c.ok));
  const un = juge2033D(page(apres(CADRES_II_IV_VIDES, '693', '30'))); // inventé
  assert.ok(un.controles.some((c) => c.nom === '692 et 693 pas tous deux non nuls' && c.ok));
  const manque = juge2033D(page(CADRES_II_IV_VIDES.replace(/^.*\b692$/m, ' ligne effacée')));
  assert.ok(manque.controles.some((c) => c.nom === '692 et 693 pas tous deux non nuls' && !c.ok));
});
