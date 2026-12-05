// Audit 5 du 04/12/2026 : période lue dans le nom d'un fichier, corrigée par famille (scripts de preuve transformés en tests).
//  G1. trimestre : « 2025-Q4 », « 2025 Q4 », « Q4 2025 », « 4T2025 », « 4e trim. 2025 », « 4ème trimestre 2025 » = 2025-T4 ;
//  G2. mois : abrégés FR/EN avec ou sans point ou accent, plage « du 01-12-2025 au 31-12-2025 », « Facture-11-2025 » ;
//      jamais un montant pris pour une année (« 2026,00 € », « 2 040 € ») ;
//  M1. « année de l'événement » (PV d'AGO, greffe) : même exercice quelle que soit la source de la date ; certificat reçu après
//      juillet = exercice d'avant ; un fichier reconnu mais sans période est signalé (nonReconnus), jamais avalé.
// Cause racine : chaque lecteur avait ses motifs. Désormais normaliserPeriodes (api/_lmnp_dates.js) ramène toutes les écritures
// à une forme unique avant toute lecture. Fonctions pures, aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const L = await import('../api/_lmnp.js');
const G = await import('../api/_gestion.js');
const D = await import('../api/_lmnp_dates.js');
const { BIENS, cases, nonReconnus, periodeDuDocument, dateDuNom } = L;
const { SOCIETES, casesGestion } = G;

const dl = (b, d) => BIENS.find((x) => x.id === b).docs.find((x) => x.id === d);
const dg = (s, g, d) => SOCIETES[s].groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
const f1 = (nom, extra = {}) => [{ id: 'abcd' + nom.length, nom, lien: 'l', dossier: 'x', ...extra }];
const ok = (cs) => cs.filter((c) => c.etat === 'ok').map((c) => c.periode);
const p2 = (n) => String(n).padStart(2, '0');

test('G1 : appel de fonds « 2025-Q4 » reçu en janvier = 2025-T4 (toutes les écritures du trimestre)', () => {
  const copro = dl('lehavre', 'copro');
  for (const t of ['2025-Q4', '2025 Q4', '2025-T4', 'Q4 2025', 'T4 2025', '4T2025', '4e trim. 2025', '4ème trimestre 2025', 'quatrième trimestre 2025', 'du 01-10-2025 au 31-12-2025']) {
    const nom = `2026-01-08 - YS Immobilier - Appel de fonds ${t} - Le Havre.pdf`;
    assert.deepEqual([2025, 2026].flatMap((an) => ok(cases(copro, f1(nom), an, '2027-03-01'))), ['2025-T4'], nom);
  }
  const ex = dg('chelsy', 'banque', 'excedent');
  assert.deepEqual([2025, 2026].flatMap((an) => ok(casesGestion(ex, f1('2026-01-08 - Banque - Excédent 2025-Q4 - Chelsy.pdf'), an, '2027-03-01'))), ['2025-T4']);
});

test('G2 : mois abrégés, plage de dates, « Facture-11-2025 » ; un montant n’est jamais une année', () => {
  const bred = dl('banques', 'bred');
  for (const [t, p] of [['déc 2025', '2025-12'], ['Déc. 2025', '2025-12'], ['Dec 2025', '2025-12'], ['nov. 2025', '2025-11'], ['sept. 2025', '2025-09'], ['janv 2025', '2025-01'], ['du 01-12-2025 au 31-12-2025', '2025-12']]) {
    const nom = `2026-01-05 - BRED - Relevé de compte ${t} - Saint-Maurice.pdf`;
    assert.deepEqual([2025, 2026].flatMap((an) => ok(cases(bred, f1(nom), an, '2027-03-01'))), [p], nom);
  }
  for (const t of ['Facture-11-2025', 'Facture_11_2025', 'Facture 11-2025'])
    assert.deepEqual(ok(cases(dl('arles', 'box'), f1(`2025-12-02 - SFR - Facture RED by SFR (${t}) - Arles.pdf`), 2025, '2027-03-01')), ['2025-11'], t);
  // une date complète n'est pas un mois cité ; « daté du 5 déc. 2025 » est une date
  // (audit 8 : la date complète est lue comme date puis RETIRÉE avant les lecteurs de période, quel que soit le séparateur)
  for (const sep of ['-', '_', '.', '/', ' ']) assert.equal(D.normaliserPeriodes(`Relevé 01${sep}11${sep}2025`).trim(), 'Relevé', sep);
  assert.deepEqual(D.datesCitees('Relevé 01-11-2025.pdf'), [{ an: 2025, mois: 11, jour: 1 }]);
  assert.deepEqual(dateDuNom('2025 - Relevé daté du 5 déc. 2025.pdf'), { an: 2025, mois: 12, jour: 5 });
  // montants : toujours ignorés
  for (const mt of ['2026,00 €', '2 040 €', '2025 €'])
    assert.deepEqual(periodeDuDocument(`2026-01-05 - Relevé déc 2025 - ${mt}.pdf`, { an: 2026, mois: 1, jour: 5 }, { freq: 'mois', mois: [12] }), { annee: 2025, mois: 12 }, mt);
});

test('M1 : PV d’AGO et greffe : même exercice quelle que soit la source de la date ; certificat reçu après juillet compté', () => {
  const appro = dg('fci', 'comptes', 'appro'), greffe = dg('fci', 'comptes', 'greffe');
  const exercices = (doc, fs) => [2024, 2025, 2026].filter((an) => casesGestion(doc, fs, an, '2027-12-31').some((c) => c.etat === 'ok'));
  for (const [doc, nom, extra] of [
    [appro, '2026-06-20 - PV AGO 2026 - FCI.pdf', {}], [appro, '2026-09-15 - PV AGO 2026 - FCI.pdf', {}], [appro, 'PV AGO 2026 - FCI.pdf', {}],
    [appro, '2026 - PV AGO 2026 - FCI.pdf', {}], [appro, 'PV AGO 2026 - FCI.pdf', { pour: 'appro', modifie: '2026-06-21T10:00:00Z' }],
    [greffe, '2026-07-10 - Greffe - Dépôt 2026 - FCI.pdf', {}], [greffe, 'Greffe - Dépôt 2026 - FCI.pdf', {}],
    [greffe, '2026-08-20 - Greffe - Certificat de dépôt des comptes - FCI.pdf', {}], [greffe, '2026-11-02 - Greffe - Certificat de dépôt des comptes - FCI.pdf', {}]
  ]) assert.deepEqual(exercices(doc, f1(nom, extra)), [2025], `${nom} ${JSON.stringify(extra)}`);
  // « exercice / comptes AAAA » cité, ou année citée autre que celle de la date (vrai nom vu dans OneDrive) : cet exercice-là
  assert.deepEqual(exercices(dg('chelsy', 'comptes', 'appro'), f1('2026-06-28 - Procès-verbal de l’Assemblée 2025 - Chelsy Invest.pdf')), [2025]);
  assert.deepEqual(exercices(appro, f1('2026-06-25 - PV AGO approbation des comptes 2025 - FCI.pdf')), [2025]);
});

test('M1 : un fichier reconnu dont la période est introuvable apparaît dans nonReconnus', () => {
  const doc = { id: 't', freq: 'an+1', mots: /attestation papier/i };
  const f = { id: 'z1abcd', nom: '2025-09-10 - Attestation papier - FCI.pdf', lien: 'l', dossier: 'x' };
  assert.equal(periodeDuDocument(f.nom, dateDuNom(f.nom), doc), null);
  assert.deepEqual(nonReconnus([doc], [f], 2025).map((x) => x.id), ['z1abcd']);
  // avec une période : pas signalé
  assert.deepEqual(nonReconnus([doc], [{ ...f, id: 'z2abcd', nom: '2025-03-10 - Attestation papier - FCI.pdf' }], 2025), []);
});

// ---------- Propriété : toutes les écritures × préfixes datés ou non × montants parasites ----------
test('propriété : la période citée gagne toujours, quelle que soit son écriture, le préfixe ou les montants', () => {
  let graine = 5041226;
  const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
  const pioche = (t) => t[Math.floor(hasard() * t.length)];
  const montants = ['', '2026,00 €', '2 040 €', '2025 €', '1 250,50 €', '2024,99 EUR', '2 027,00 €'];
  const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const ABR = [['janv', 'janv.', 'Jan', 'jan.'], ['févr.', 'fév', 'fevr', 'Feb'], ['mars', 'Mar', 'mar.'], ['avr.', 'avr', 'Apr'], ['mai', 'May'], ['juin', 'Jun', 'jun.'],
    ['juil.', 'juil', 'Jul'], ['août', 'aout', 'Aug', 'aoû.'], ['sept.', 'sept', 'Sep', 'sep.'], ['oct.', 'Oct'], ['nov.', 'nov', 'Nov'], ['déc.', 'déc', 'Déc.', 'Dec', 'dec.']];
  const ORD = ['premier', 'deuxième', 'troisième', 'quatrième'];
  const finMois = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
  const ecrituresT = (a, q) => [`${a}-Q${q}`, `${a} Q${q}`, `${a}-T${q}`, `${a}_T${q}`, `Q${q} ${a}`, `T${q} ${a}`, `T${q}-${a}`, `${q}T${a}`, `${q}T ${a}`,
    `${q}e trim. ${a}`, `${q}ème trimestre ${a}`, `${q}${q === 1 ? 'er' : 'e'} trimestre ${a}`, `${ORD[q - 1]} trimestre ${a}`,
    `du 01-${p2(q * 3 - 2)}-${a} au ${finMois(a, q * 3)}-${p2(q * 3)}-${a}`];
  const ecrituresM = (a, m) => [`${MOIS_FR[m - 1]} ${a}`, ...ABR[m - 1].map((x) => `${x} ${a}`), `${a}-${p2(m)}`, `${a}_${p2(m)}`, `${p2(m)}-${a}`,
    `Facture-${p2(m)}-${a}`, `Releve_${p2(m)}_${a}`, `${p2(m)}/${a}`, `du 01-${p2(m)}-${a} au ${finMois(a, m)}-${p2(m)}-${a}`];
  const prefixes = (a, m) => ['', `${a}-${p2(m)}-28 - `, `${m === 12 ? a + 1 : a}-${p2(m === 12 ? 1 : m + 1)}-06 - `, `${a + 1}-02-10 - `, `${a + 1}-03 - `, `${a - 1}-12-20 - `];
  const docM = { id: 't', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], mots: /papier/i };
  const docT = { id: 't', freq: 'trimestre', mots: /papier/i };
  let essais = 0;
  const essai = (doc, nom, attendu) => {
    const n = dateDuNom(nom), c = n ? null : D.anneeDuNom(nom), d = n || c;
    assert.deepEqual(periodeDuDocument(nom, d, doc, n ? 'nom' : 'cite'), attendu, nom);
    const an = attendu.annee, per = attendu.mois ? `${an}-${p2(attendu.mois)}` : `${an}-T${attendu.trimestre}`;
    assert.deepEqual([an - 1, an, an + 1].flatMap((x) => ok(cases(doc, f1(nom), x, '2030-01-01'))), [per], nom);
    essais++;
  };
  for (const a of [2024, 2025, 2026]) {
    for (let q = 1; q <= 4; q++) for (const t of ecrituresT(a, q)) for (const pre of prefixes(a, q * 3)) {
      const mt = pioche(montants), avant = hasard() < 0.5;
      essai(docT, `${pre}Syndic - Papier ${avant && mt ? mt + ' - ' : ''}${t}${!avant && mt ? ' - ' + mt : ''} - Le Havre.pdf`, { annee: a, trimestre: q });
    }
    for (let m = 1; m <= 12; m++) for (const t of ecrituresM(a, m)) for (const pre of prefixes(a, m)) {
      const mt = pioche(montants), avant = hasard() < 0.5;
      essai(docM, `${pre}Banque - Papier ${avant && mt ? mt + ' - ' : ''}${t}${!avant && mt ? ' - ' + mt : ''} - FCI.pdf`, { annee: a, mois: m });
    }
  }
  assert.ok(essais > 1500, `seulement ${essais} essais`);
  // l'année de l'événement : PV d'AGO quelle que soit la source de sa date, avec ou sans montant
  const appro = { id: 'a', freq: 'an', cloture: true, anneeEvenement: true, mots: /PV AGO/ };
  for (const y of [2024, 2025, 2026]) for (const pre of ['', `${y} - `, `${y}-03 - `, `${y}-06-20 - `, `${y}-09-15 - `, `${y}-12-01 - `]) for (const mt of montants) {
    const nom = `${pre}PV AGO ${y}${mt ? ' - ' + mt : ''} - FCI.pdf`;
    assert.deepEqual([y - 2, y - 1, y].filter((an) => casesGestion(appro, f1(nom), an, '2030-01-01').some((c) => c.etat === 'ok')), [y - 1], nom);
    assert.deepEqual([y - 2, y - 1, y].filter((an) => casesGestion(appro, f1(`PV AGO ${y}.pdf`, { pour: 'a', modifie: `${pre.slice(0, 4) || y}-07-01T10:00:00Z` }), an, '2030-01-01').some((c) => c.etat === 'ok')), [y - 1], `${nom} (date de modification)`);
  }
});
