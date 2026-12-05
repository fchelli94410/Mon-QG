// Audit 9 du 04/12/2026 : une date complète = UNE date du document, quel que soit l'endroit où elle est écrite (api/_lmnp_dates.js).
// Cause racine (4e tour sur ce fichier) : la période dépendait de l'ENDROIT de la date (en tête, au milieu après « du », derrière
// l'année seule « AAAA - »), chaque endroit ayant sa règle :
//  M1. « 2025 - Relevé de gérance Poulet du 30 11 2025 » → octobre (au lieu de novembre, comme sans « 2025 - »).
//  M2. « LCL attestation intérêts du 15 01 2026 » → 2026 (au lieu de 2025, comme « 2026-01-15 - … ») ; « Liasse fiscale LMNP
//      du 02 05 2026 » → exercice 2026 (au lieu de 2025).
//  m1. « E-relevé des frais bancaires du 27 02 2026 » → février (règle ad hoc « jour ≤ 12 » de l'audit 8) au lieu de janvier.
// Désormais dateDuDocument lit la date complète où qu'elle soit, et periodeDeDate (une seule fonction) dit la période couverte
// selon le type de document de la config. RÈGLE moisSuivant (remplace « jour ≤ 12 / > 12 ») : 1) une date à 7 jours au plus du jour
// d’émission attendu (champ `jour` de config, 5 par défaut) est la date d’ÉMISSION → le mois précédent ;
// 2) sinon une date des 7 derniers jours du mois est une date d’ARRÊTÉ (« du 30 11 2025 », relevé émis le 10) → son mois ;
// 3) sinon (reçu en retard ou en avance, milieu de mois) → mois précédent, comme toute date de réception.
// Test d'invariance : pour chaque type de document de config/gestion.json et config/lmnp.json, une même date placée en tête,
// au milieu (5 séparateurs) ou derrière « AAAA - » donne exactement la même période. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const D = await import('../api/_lmnp_dates.js');
const { periodeDuDocument, dateDuNom, anneeDuNom, dateArrete, dateDuDocument } = D;

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  return periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
};
const SEPS = [' ', '-', '_', '.', '/'];
const crg = { freq: 'mois', moisSuivant: true, jour: 10 }, frais = { freq: 'mois', moisSuivant: true, jour: 28 };
const lcl = { freq: 'mois', moisSuivant: true, couvrePrecedent: true, jour: 5 };

test('M1 — relevé de gérance arrêté au 30/11 : novembre, avec ou sans « 2025 - », quel que soit le séparateur', () => {
  for (const s of SEPS) for (const pre of ['', '2025 - ']) {
    const nom = `${pre}Relevé de gérance Poulet du 30${s}11${s}2025.pdf`;
    assert.deepEqual(per(nom, crg), { annee: 2025, mois: 11 }, nom);
  }
  // 05/12 (audit 10) : la tête « AAAA-MM-JJ - » est une date de RÉCEPTION (robots), jamais une date d'arrêté → mois précédent
  assert.deepEqual(per('2025-11-30 - Relevé de gérance Poulet.pdf', crg), { annee: 2025, mois: 10 });
  // émis début décembre (jour 10 de la config, ± 7) : novembre
  for (const nom of ['Relevé de gérance Poulet du 04 12 2025.pdf', '2025 - Relevé de gérance Poulet du 04 12 2025.pdf', '2025-12-04 - Relevé de gérance Poulet.pdf'])
    assert.deepEqual(per(nom, crg), { annee: 2025, mois: 11 }, nom);
});

test('M2 — reçu en N+1 et exercice : la date au milieu du nom compte comme la date en tête', () => {
  const pret = { freq: 'an+1' }, liasse = { freq: 'an-1' };
  for (const s of SEPS) {
    assert.deepEqual(per(`LCL attestation intérêts du 15${s}01${s}2026.pdf`, pret), { annee: 2025 }, s);
    assert.deepEqual(per(`2026 - LCL attestation intérêts du 15${s}01${s}2026.pdf`, pret), { annee: 2025 }, s);
    assert.deepEqual(per(`Liasse fiscale LMNP du 02${s}05${s}2026.pdf`, liasse), { annee: 2025 }, s);
  }
  assert.deepEqual(per('2026-01-15 - LCL attestation intérêts.pdf', pret), { annee: 2025 });
  assert.deepEqual(per('2026-05-02 - Liasse fiscale LMNP.pdf', liasse), { annee: 2025 });
  assert.equal(D.recuPour('LCL attestation intérêts du 15 01 2026.pdf', null, 'cite'), 2025);
  assert.equal(D.exerciceDe('Liasse fiscale LMNP du 02 05 2026.pdf', null, 'cite'), 2025);
});

test('m1 — frais bancaires (jour 28) : émis le 27/02 = janvier ; règle du jour d’émission documentée', () => {
  for (const nom of ['E-relevé des frais bancaires du 27 02 2026.pdf', '2026-02-27 - E-relevé des frais bancaires.pdf', '2026 - E-relevé des frais bancaires du 27_02_2026.pdf'])
    assert.deepEqual(per(nom, frais), { annee: 2026, mois: 1 }, nom);
  // fin de mois proche du jour 28 : c'est l'émission (le jour correspond) → mois précédent
  assert.deepEqual(per('E-relevé des frais bancaires du 30 01 2026.pdf', frais), { annee: 2025, mois: 12 });
  // milieu de mois, loin du 28 et pas en fin de mois : reçu en retard / en avance → mois précédent (règle de réception)
  assert.deepEqual(per('E-relevé des frais bancaires du 15 02 2026.pdf', frais), { annee: 2026, mois: 1 });
  assert.deepEqual(per('E-relevé des frais bancaires du 03 02 2026.pdf', frais), { annee: 2026, mois: 1 });
  // relevé de gérance (jour 10) : 30/11 et 25/11 = arrêtés (7 derniers jours du mois, loin du 10) → novembre ; 17/12 (10 + 7) → novembre
  assert.equal(dateArrete(crg, { an: 2025, mois: 11, jour: 30 }), true);
  assert.equal(dateArrete(crg, { an: 2025, mois: 11, jour: 24 }), true);
  assert.equal(dateArrete(crg, { an: 2025, mois: 11, jour: 23 }), false);
  assert.equal(dateArrete(frais, { an: 2026, mois: 1, jour: 30 }), false);
  assert.deepEqual(per('Relevé de gérance Poulet du 17 12 2025.pdf', crg), { annee: 2025, mois: 11 });
  // sans `jour` dans la config : 5 par défaut (comme l'échéance des cases)
  assert.deepEqual(per('E-relevé des frais bancaires du 30 11 2025.pdf', { freq: 'mois', moisSuivant: true }), { annee: 2025, mois: 11 });
  assert.deepEqual(per('E-relevé des frais bancaires du 03 02 2026.pdf', { freq: 'mois', moisSuivant: true }), { annee: 2026, mois: 1 });
});

test('Gardés : LCL couvrePrecedent, Poulet jour 4-5, Crédit Agricole arrêté, trimestres, contre-audit', () => {
  for (const s of SEPS) {
    assert.deepEqual(per(`LCL Relevé du 05${s}02${s}2026.pdf`, lcl), { annee: 2026, mois: 1 }, s);
    assert.deepEqual(per(`2026-02-05 - LCL Relevé du 05${s}02${s}2026.pdf`, lcl), { annee: 2026, mois: 1 }, s);
    assert.deepEqual(per(`Relevé de gérance Poulet du 05${s}12${s}2025.pdf`, crg), { annee: 2025, mois: 11 }, s);
    assert.deepEqual(per(`Relev  n 004 du 30${s}04${s}2025.pdf`, { freq: 'mois' }), { annee: 2025, mois: 4 }, s);
    assert.deepEqual(per(`Appel de fonds du 15${s}12${s}2025 Q1 2026.pdf`, { freq: 'trimestre' }), { annee: 2026, trimestre: 1 }, s);
    assert.deepEqual(per(`Appel de fonds du 15${s}11${s}2025.pdf`, { freq: 'trimestre' }), { annee: 2025, trimestre: 4 }, s);
  }
  assert.deepEqual(dateDuNom('2025 - Relevé n°12 du 02_01_2026.pdf'), { an: 2025, mois: 12, jour: null });
  assert.equal(dateDuDocument('2025 - Relevé n°12 du 02_01_2026.pdf'), null);
  assert.deepEqual(per('2025 - Relevé n°12 du 02_01_2026.pdf', { freq: 'mois' }), { annee: 2025, mois: 12 });
  assert.deepEqual(per('2025-11 - Relevé de gérance Poulet du 04 12 2025.pdf', crg), { annee: 2025, mois: 11 });
  assert.deepEqual(per('Relevé de gérance novembre 2025 du 30 12 2025.pdf', crg), { annee: 2025, mois: 11 });
});

// ---------- Invariance : chaque type de document de la config, des centaines de dates, 7 écritures ----------
const types = [];
const parcourir = (o) => {
  if (Array.isArray(o)) o.forEach(parcourir);
  else if (o && typeof o === 'object') { if (typeof o.freq === 'string') types.push(o); else Object.values(o).forEach(parcourir); }
};
for (const f of ['config/gestion.json', 'config/lmnp.json']) parcourir(JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')));
const SORTES = ['mois', 'trimestre', 'an', 'an-1', 'an+1'];
const CHAMPS = ['freq', 'jour', 'moisSuivant', 'couvrePrecedent', 'anneeEvenement', 'cloture', 'apres'];
const uniques = [...new Map(types.filter((t) => SORTES.includes(t.freq)).map((t) => {
  const doc = Object.fromEntries(CHAMPS.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
  return [JSON.stringify(doc), { id: t.id, doc }];
})).values()];
// cases() appelle les papiers de clôture avec exerciceVu (an = exercice + 1) : même règle de date
const variantes = uniques.flatMap(({ id, doc }) => (doc.cloture || doc.freq === 'an-1' ? [{ id, doc }, { id: `${id}/vu`, doc: { ...doc, freq: 'an', exerciceVu: true } }] : [{ id, doc }]));

function* datesTest(n) {
  let x = 20261205;
  const r = (k) => { x = (x * 1103515245 + 12345) % 2147483648; return x % k; };
  for (let i = 0; i < n; i++) yield { an: 2024 + r(3), mois: 1 + r(12), jour: 1 + r(28) };
  for (const [mois, jour] of [[12, 31], [1, 1], [1, 15], [6, 30], [7, 31], [8, 1], [11, 30], [2, 28], [3, 3], [10, 31]]) yield { an: 2025, mois, jour };
}
const corps = ['Papier', 'Relevé de gérance Poulet', 'Attestation intérêts', 'Liasse fiscale', 'PV AGO', 'Facture'];

// 05/12 (audit 10) : l'invariance porte sur le SÉPARATEUR et sur la présence du préfixe « AAAA - », plus sur tête vs milieu.
// Pourquoi : la tête « AAAA-MM-JJ - » est posée par les robots avec le jour de RÉCEPTION (api/_boite.js dateDoc) et la date de
// modification est le jour de rangement : ce sont des dates de réception, jamais des dates d'arrêté ; « du JJ MM AAAA » au milieu
// est la date PROPRE du document (arrêté, émission). Deux sortes de date, deux règles (moisSuivant : réception → toujours le mois
// précédent ; propre du 24 au 31 → son mois). Le préfixe « AAAA - » ne change rien quand la date propre est cohérente avec lui ;
// sinon (exercice, reçu en N+1, revenus : date qui tombe sur une autre année) l'année seule gagne (audit 6, A).
test('Invariance — même date propre (« du » / « au », 5 séparateurs) avec ou sans « AAAA - » : même période ; tête = réception', () => {
  assert.ok(uniques.length >= 10, `${uniques.length} types`);
  let cas = 0;
  const S = (doc) => D.sorteDe(doc);
  for (const { an, mois, jour } of datesTest(80)) {
    const [j, m] = [String(jour).padStart(2, '0'), String(mois).padStart(2, '0')];
    for (const c of corps) {
      const milieu = [...SEPS.map((s) => `${c} du ${j}${s}${m}${s}${an}.pdf`), `${c} au ${j} ${m} ${an}.pdf`];
      const prefixe = SEPS.map((s) => `${an} - ${c} du ${j}${s}${m}${s}${an}.pdf`);
      for (const { id, doc } of variantes) {
        const ref = JSON.stringify(per(milieu[0], doc));
        for (const nom of milieu.slice(1)) { assert.equal(JSON.stringify(per(nom, doc)), ref, `${id} : « ${nom} » ≠ « ${milieu[0]} »`); cas++; }
        const seule = per(`${an} - ${c}.pdf`, doc), p = per(milieu[0], doc);
        const coherente = ['mois', 'trimestre', 'an'].includes(S(doc)) || (p && seule && p.annee === seule.annee) || (p && !seule);
        const attendu = JSON.stringify(coherente ? p : seule);
        for (const nom of prefixe) { assert.equal(JSON.stringify(per(nom, doc)), attendu, `${id} : « ${nom} »`); cas++; }
        // tête AAAA-MM-JJ = date de réception : même période que la date de modification (documents mensuels)
        if (S(doc) === 'mois') {
          const tete = per(`${an}-${m}-${j} - ${c}.pdf`, doc);
          assert.deepEqual(tete, periodeDuDocument(`${c}.pdf`, { an, mois, jour }, doc, 'modif'), `${id} tête/modif ${an}-${m}-${j}`);
          if (doc.moisSuivant && !doc.couvrePrecedent) assert.deepEqual(tete, mois === 1 ? { annee: an - 1, mois: 12 } : { annee: an, mois: mois - 1 }, `${id} tête ${an}-${m}-${j}`);
          cas++;
        }
      }
    }
  }
  assert.ok(cas > 10000, `${cas} cas`);
});
