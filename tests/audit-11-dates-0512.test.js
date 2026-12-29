// Audit 11 du 05/12/2026 : la règle du tour 10 « date nue ou après « le » = ignorée » était trop forte (api/_lmnp_dates.js).
//  G1. « Bilan LMNP 15.04.2026 », « Liasse fiscale 30-04-2026 » : la date nue ignorée, son année 2026 était relue comme année citée
//      (anneesCitees ne retirait pas les dates) → exercice 2026, faux vert ; idem attestations d'intérêts et IFU → 2026 au lieu de 2025.
//  M1. « Relevé 01-11-2025 », « Releve BRED 30.11.2025 », « Free FCI 15-11-2026 » : plus aucune période, ET le fichier disparaissait
//      (banques/fiscal LMNP : « à classer » forcé à [] ; sociétés : groupes « sansClasser » et factures du mois sans « à classer »).
//  m1. « 2026-01-05 - Relevé BRED 31.12.2025 » : la date de réception en tête l'emportait sur la date propre du relevé.
// RÈGLE : date PROPRE = « du », « au », « arrêté au », « daté du », « émis le », « clos le », « le » seul, ou date NUE ; date d'une
// AUTRE chose = après « né le », « envoyée le », « payée le », « reçue le », « signé le », « versée le », « échéance », « bail/prêt/
// contrat/acte/… du » : ignorée, et son année ne ressort jamais. Tests de propriété sur des centaines de noms générés. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../api/_lmnp_dates.js');
const { periodeDuDocument, dateDuNom, anneeDuNom, anneesCitees, anneesDuNom, datePropre } = D;
const L = await import('../api/_lmnp.js');
const { aujourdhuiParis } = L;
const G = await import('../api/_gestion.js');

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  return periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
};
const DOCS = {
  crg: { freq: 'mois', moisSuivant: true, jour: 10 }, lcl: { freq: 'mois', moisSuivant: true, couvrePrecedent: true, jour: 5 },
  frais: { freq: 'mois', moisSuivant: true, jour: 28 }, bred: { freq: 'mois', jour: 5 }, tri: { freq: 'trimestre' }, an: { freq: 'an' },
  ex: { freq: 'an-1' }, exE: { freq: 'an-1', anneeEvenement: true }, recu: { freq: 'an+1' }, rev: { freq: 'an', apres: 6 },
};
const SEPS = [' ', '-', '_', '.', '/'];

test('G1 — date nue = date propre : exercice, reçu en N+1, revenus « apres » → 2025, jamais 2026 lu comme année citée', () => {
  for (const nom of ['Bilan LMNP 15.04.2026.pdf', 'Liasse fiscale 30-04-2026.pdf']) {
    assert.deepEqual(per(nom, DOCS.ex), { annee: 2025 }, nom);
    assert.deepEqual(anneesCitees(nom), [], nom);
  }
  for (const nom of ['LCL attestation intérêts 15 01 2026.pdf', 'Attestation prêt BRED 10-02-2026.pdf']) assert.deepEqual(per(nom, DOCS.recu), { annee: 2025 }, nom);
  assert.deepEqual(per('IFU Boursorama 10-03-2026.pdf', DOCS.rev), { annee: 2025 });
  // « envoyée le » : date d'une autre chose, ignorée : plus d'année du tout (jamais 2026)
  const env = 'Plaquette envoyée le 02 05 2026.pdf';
  assert.equal(per(env, DOCS.ex), null);
  assert.deepEqual(anneesCitees(env), []);
  assert.equal(anneeDuNom(env), null);
  assert.deepEqual(anneesDuNom(env).cites, []);
  // écran LMNP : exercice 2025 vert, rien de compté pour 2026
  const liasse = { id: 'liasse', freq: 'an-1', limite: 7, mots: /(liasse|plaquette|bilan)/i };
  const f = (nom) => ({ id: nom, nom, lien: 'l', dossier: 'd' });
  assert.equal(L.cases(liasse, [f('Bilan LMNP 15.04.2026.pdf')], 2025, '2026-12-05')[0].etat, 'ok');
  assert.equal(L.cases(liasse, [f('Bilan LMNP 15.04.2026.pdf')], 2026, '2026-12-05')[0].etat, 'a_venir');
  // la plaquette sans période n'est pas avalée : « à classer » (dossier fiscal compris) ; audit 12 (m2) : une seule fois, l'année
  // du dossier (« LMNP25 ») ou, dossier sans année, celle de sa date de modification
  assert.equal(L.nonReconnus([liasse], [{ ...f(env), dossier: 'x/LMNP25' }], 2025, {}, { reconnusSeulement: true }).length, 1);
  const modifiee = { ...f(env), modifie: '2026-05-02T10:00:00Z' };
  assert.equal(L.nonReconnus([liasse], [modifiee], 2026, {}, { reconnusSeulement: true }).length, 1);
  assert.equal(L.nonReconnus([liasse], [modifiee], 2025, {}, { reconnusSeulement: true }).length, 0);
});

test('M1 — date nue dans un relevé : une période selon moisSuivant / couvrePrecedent du type', () => {
  assert.deepEqual(per('Relevé 01-11-2025.pdf', DOCS.bred), { annee: 2025, mois: 11 });
  assert.deepEqual(per('Releve BRED 30.11.2025.pdf', DOCS.bred), { annee: 2025, mois: 11 });
  assert.deepEqual(per('LCL relevé 05 12 2025.pdf', DOCS.lcl), { annee: 2025, mois: 11 });
  assert.deepEqual(per('Free FCI 15-11-2026.pdf', { freq: 'mois', jour: 20 }), { annee: 2026, mois: 11 });
  assert.deepEqual(per('Appel de fonds Citya 01-10-2025.pdf', DOCS.tri), { annee: 2025, trimestre: 4 });
  assert.deepEqual(per('Relevé de gérance Poulet 30 11 2025.pdf', DOCS.crg), { annee: 2025, mois: 11 });
  assert.deepEqual(per('Relevé de compte arrêté le 30 11 2025.pdf', DOCS.bred), { annee: 2025, mois: 11 });
});

test('m1 — une date propre au milieu l’emporte sur la date de réception en tête', () => {
  assert.deepEqual(per('2026-01-05 - Relevé BRED 31.12.2025.pdf', DOCS.bred), { annee: 2025, mois: 12 });
  assert.deepEqual(per('2026-01-08 - Appel de fonds Citya 01.10.2025.pdf', DOCS.tri), { annee: 2025, trimestre: 4 });
  // sans date propre au milieu, la tête reste une date de réception (relevé Poulet reçu le 26/11 = octobre)
  assert.deepEqual(per('2026-11-26 - Poulet - Relevé de gérance - Le Havre.pdf', DOCS.crg), { annee: 2026, mois: 10 });
  // attestation arrêtée au 31/12 reçue en janvier : l'année même
  assert.deepEqual(per('2026-01-15 - Relevé annuel portefeuille titres au 31_12_2025.pdf', DOCS.recu), { annee: 2025 });
});

test('Gardés — « né le », « envoyée le », année seule en tête + date propre incohérente', () => {
  assert.deepEqual(per('2026 - Attestation - né le 12-03-2001.pdf', DOCS.an), { annee: 2026 });
  assert.deepEqual(per('2024 - Liasse FCI - envoyée le 25-11-2026.pdf', DOCS.ex), { annee: 2024 });
  assert.deepEqual(per('2024 - Liasse FCI 02.05.2026.pdf', DOCS.ex), { annee: 2024 });
  assert.deepEqual(datePropre('Bilan LMNP 15.04.2026.pdf'), { an: 2026, mois: 4, jour: 15 });
  assert.deepEqual(datePropre('Relevé le 30.11.2025.pdf'), { an: 2025, mois: 11, jour: 30 });
  for (const n of ['Attestation - née le 12-03-2001.pdf', 'Facture payée le 03-01-2026.pdf', 'Attestation reçue le 15 01 2026.pdf', 'Contrat signé le 09.02.2021.pdf',
    'Allocation versée le 23-03-2026.pdf', 'Prêt - échéance du 07/12/2026.pdf', 'Quittance - bail du 01-07-2019.pdf', 'Jugement du 10 10 2020.pdf']) assert.equal(datePropre(n), null, n);
  // modification : relevé Poulet rangé le 26/11 sans date dans le nom → octobre
  assert.deepEqual(periodeDuDocument('Scan Poulet Le Havre.pdf', D.dateModif('2026-11-26T10:00:00Z'), DOCS.crg, 'modif'), { annee: 2026, mois: 10 });
});

// ---------- Propriétés : générateur déterministe ----------
let graine = 20261205;
const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
const un = (l) => l[Math.floor(hasard() * l.length)];
const p2 = (n) => String(n).padStart(2, '0');
const date = (sep, an = un([2024, 2025, 2026, 2027])) => `${p2(1 + Math.floor(hasard() * 28))}${sep}${p2(1 + Math.floor(hasard() * 12))}${sep}${an}`;
const MODELES = ['Relevé BRED {D}.pdf', 'Releve {D}.pdf', 'Relevé de gérance Poulet du {D}.pdf', 'Bilan LMNP {D}.pdf', 'Liasse fiscale {D}.pdf',
  'LCL attestation intérêts {D}.pdf', 'IFU Boursorama {D}.pdf', 'Appel de fonds Citya {D}.pdf', 'Facture SFR {D}.pdf', '2026-01-05 - Relevé BRED {D}.pdf',
  '2025 - Relevé du {D} - FCI.pdf', 'Relevé arrêté au {D}.pdf', 'Appel émis le {D}.pdf', 'Bilan clos le {D}.pdf', 'Relevé le {D}.pdf', '2024 - Liasse FCI {D}.pdf',
  'Relevé de gérance novembre 2025.pdf', '2025-11-30 - Poulet - Relevé de gérance.pdf', 'Appel de fonds T4 2025.pdf', 'Comptes annuels 2025.pdf',
  '2025 - Liasse FCI.pdf', 'Scan sans date.pdf', 'PV AGO Othenys {D}.pdf', 'Attestation intérêts prêt 2025.pdf', '2026-06 - PV AGO.pdf'];
const AUTRES = ['né le', 'née le', 'envoyée le', 'envoyé le', 'payée le', 'payé le', 'reçu le', 'reçue le', 'signé le', 'versée le', 'échéance le',
  'échéance du', 'échéance au', 'bail du', 'prêt du', 'emprunt du', 'contrat du', 'acte du', 'avenant du', 'promesse du', 'compromis du', 'naissance du', 'jugement du'];
const avecAutre = (nom, frag) => {
  const i = nom.lastIndexOf('.');
  return un([0, 1]) && nom.includes(' - ') ? nom.replace(' - ', ` - ${frag} - `) : `${nom.slice(0, i)} - ${frag}${nom.slice(i)}`;
};
const genere = (n) => Array.from({ length: n }, () => {
  const sep = un(SEPS.slice(0, 4));
  return un(MODELES).replace('{D}', date(sep));
});

test('Propriété 1 — une date d’une autre chose ajoutée au nom ne change JAMAIS sa période (ni ses années citées)', () => {
  let n = 0;
  for (const nom of genere(400)) {
    const frag = `${un(AUTRES)} ${date(un(SEPS.slice(0, 4)), un([2001, 2019, 2024, 2025, 2026, 2027, 2028]))}`;
    const autre = avecAutre(nom, frag);
    // 05/12 (audit 13, M1) : pour un appel de fonds (trimestriel), l'échéance est la date propre (1er jour du trimestre appelé) :
    // la propriété vaut pour un trimestriel réglé à l'ancienne (exigibilitePropre: false)
    for (const [k, d] of Object.entries(DOCS)) { const doc = d.freq === 'trimestre' ? { ...d, exigibilitePropre: false } : d; assert.deepEqual(per(autre, doc), per(nom, doc), `${k} : ${nom} / ${autre}`); n++; }
    assert.deepEqual(anneesCitees(autre), anneesCitees(nom), autre);
    assert.deepEqual(datePropre(autre), datePropre(nom), autre);
  }
  assert.ok(n >= 4000);
});

test('Propriété 2 — le séparateur de la date ne change rien', () => {
  for (let i = 0; i < 300; i++) {
    const modele = un(MODELES.filter((m) => m.includes('{D}')));
    const [j, m, a] = [1 + Math.floor(hasard() * 28), 1 + Math.floor(hasard() * 12), un([2024, 2025, 2026, 2027])];
    const frag = hasard() < 0.5 ? ` - ${un(AUTRES)} ${p2(j)}-${p2(m)}-2019` : '';
    const noms = SEPS.map((s) => modele.replace('{D}', `${p2(j)}${s}${p2(m)}${s}${a}`).replace('.pdf', `${frag}.pdf`));
    for (const [k, doc] of Object.entries(DOCS)) {
      const attendu = per(noms[0], doc);
      for (const nom of noms.slice(1)) assert.deepEqual(per(nom, doc), attendu, `${k} : ${nom}`);
    }
  }
});

test('Propriété 3 — aucun fichier reconnu n’est à la fois sans période et absent de « à classer »', () => {
  const docs = [
    { id: 'bred', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 5, mots: /relev[ée]|bred/i },
    { id: 'crg', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 10, moisSuivant: true, mots: /g[ée]rance|poulet/i },
    { id: 'liasse', freq: 'an-1', limite: 6, mots: /liasse|bilan|plaquette/i },
    { id: 'pret', freq: 'an+1', mots: /attestation|int[ée]r[êe]ts/i },
    { id: 'af', freq: 'trimestre', mots: /appel de fonds/i },
  ];
  let sans = 0;
  for (const base of genere(300)) {
    const nom = hasard() < 0.4 ? avecAutre(base, `${un(AUTRES)} ${date('-')}`) : base;
    const f = { id: nom + Math.floor(hasard() * 1e6), nom, lien: 'l', dossier: 'd' };
    const lus = docs.filter((d) => d.mots.test(nom));
    if (!lus.length) continue;
    const d = dateDuNom(nom) || anneeDuNom(nom);
    const sansPeriode = lus.every((doc) => !periodeDuDocument(nom, d, doc, dateDuNom(nom) ? 'nom' : 'cite'));
    if (!sansPeriode) continue;
    sans++;
    const an = d ? d.an : 2025;
    for (const opts of [{}, { reconnusSeulement: true }]) assert.equal(L.nonReconnus(docs, [f], an, {}, opts).length, 1, `${nom} ${JSON.stringify(opts)}`);
    // et dans aucune case de cette année ni de la suivante
    for (const a of [an, an + 1]) for (const doc of lus) assert.ok(L.cases(doc, [f], a, '2026-12-05').every((c) => c.etat !== 'ok'), `${doc.id} ${a} ${nom}`);
  }
  assert.ok(sans >= 20, `assez de cas sans période (${sans})`);
});

test('M1 racine — sociétés : facture reconnue sans période dans les factures du mois ou un groupe « sansClasser » → « à classer »', () => {
  let vus = 0;
  for (const soc of Object.values(G.SOCIETES)) for (const gr of soc.groupes) {
    const tout = gr.sansClasser || gr.docs.some((x) => String(x.mots) === '/./');
    if (!tout) continue;
    for (const d of gr.docs.filter((x) => x.freq === 'mois' && String(x.mots) !== '/./' && !x.siDossier && !x.apres)) {
      const mot = { free: 'Free', navigo: 'Navigo', claude: 'Anthropic', openai: 'OpenAI' }[d.id];
      if (!mot) continue;
      const chemins = G.cheminsGroupe(gr, 2026, true);
      for (const [nom, attendu] of [[`${mot} ${soc.id.toUpperCase()} 15-11-2026.pdf`, 0], [`${mot} ${soc.id.toUpperCase()} - envoyée le 15-11-2026.pdf`, 1]]) {
        if (!d.mots.test(nom)) continue;
        const f = { id: 'f1', nom, lien: 'l', dossier: chemins[0], modifie: '2026-11-16T09:00:00Z' }; // date de modification, comme un vrai fichier
        const e = G.etatDepuisFichiers(soc, new Map(chemins.map((c, i) => [c, { fichiers: i === 0 ? [f] : [] }])), 2026, '2026-12-05');
        const g2 = e.groupes.find((x) => x.id === gr.id);
        assert.equal(g2.aClasser.length, attendu, `${soc.id} ${gr.id} ${nom}`);
        if (!attendu) assert.equal(g2.docs.find((x) => x.id === d.id).cases.find((c) => c.periode === '2026-11').etat, 'ok', nom);
        vus++;
      }
      // sans date de modification ni période : dans l'année en cours, pas dans celle d'avant ; rangée dans le dossier d'une année (lot papier-sans-date-1) : dans cette année-là
      const auj = aujourdhuiParis(), an = Number(auj.slice(0, 4)), nu = `${mot} ${soc.id.toUpperCase()} - envoyée.pdf`;
      if (!d.mots.test(nu)) continue;
      const compte = (/** @type {number} */ a) => {
        const ch = G.cheminsGroupe(gr, a, true), f = { id: 'f2', nom: nu, lien: 'l', dossier: ch[0] };
        return G.etatDepuisFichiers(soc, new Map(ch.map((c, i) => [c, { fichiers: i === 0 ? [f] : [] }])), a, auj).groupes.find((x) => x.id === gr.id).aClasser.length;
      };
      const parAn = typeof gr.dossiers[0] === 'function' && L.anneeDuDossier(gr.dossiers[0](an)) === null;
      assert.deepEqual([compte(an), compte(an - 1)], [1, parAn ? 1 : 0], `${soc.id} ${gr.id} ${nu}`);
    }
  }
  assert.ok(vus >= 4, `cas vus : ${vus}`);
});
