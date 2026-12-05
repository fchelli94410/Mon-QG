// Audit 15 du 05/12/2026 (api/_lmnp_dates.js, api/_lmnp.js, api/_gestion.js).
//  M1. periodeBrute : la règle « arrêté reçu le jour même » passait avant la fenêtre d'émission. « 2025-12-28 - E-relevé des frais
//      bancaires du 27 12 2025 » (Chelsy, jour 28, moisSuivant) donnait décembre au lieu de novembre. Ordre : 1) émission (±7 j du
//      `jour`) → mois précédent ; 2) seulement ensuite, arrêté → son mois.
//  M2. fichierCouvreCase (recherche partout) recopiait les règles avec un document factice ({ freq: 'trimestre' } sans id ni mots) :
//      « 2025-12-15 - Citya - exigible au 01.01.2026 » couvrait T4 2025 ailleurs, T1 2026 dans les cases. Désormais le fichier passe
//      par le moteur des cases lui-même (cases / casesGestion) avec le vrai document. Test de propriété : couvre ⇔ periodeDuDocument.
import test from 'node:test';
import assert from 'node:assert/strict';
const { periodeDuDocument, dateDuNom, anneeDuNom, anneesDuNom } = await import('../api/_lmnp_dates.js');
const { BIENS, cases, fichierCouvreCase, trouverAilleurs } = await import('../api/_lmnp.js');
const { SOCIETES, casesGestion } = await import('../api/_gestion.js');

const lu = (nom) => { const n = dateDuNom(nom); return n ? [n, 'nom'] : [anneeDuNom(nom), 'cite']; };
const per = (nom, doc) => {
  const [d, s] = lu(nom);
  const p = periodeDuDocument(nom, d, doc, s);
  return p ? `${p.annee}${p.mois ? '-' + p.mois : ''}${p.trimestre ? '-T' + p.trimestre : ''}` : 'null';
};
const tous = [...BIENS.flatMap((b) => b.docs.map((d) => ({ doc: d, moteur: cases }))),
  ...Object.values(SOCIETES).flatMap((s) => s.groupes.flatMap((g) => g.docs.map((d) => ({ doc: d, moteur: casesGestion }))))];
const frais = tous.find((x) => x.doc.id === 'frais' && x.doc.freq === 'mois' && x.doc.moisSuivant).doc;
const poulet = BIENS[0].docs[0];
const copro = BIENS.flatMap((b) => b.docs).find((d) => d.freq === 'trimestre' && d.mots.test('Citya'));
const lcl = { freq: 'mois', jour: 5, moisSuivant: true, couvrePrecedent: true };

test('M1 : date dans la fenêtre d’émission → mois précédent, avant la règle d’arrêté', () => {
  assert.equal(frais.jour, 28);
  for (const [nom, att] of [
    ['2025-12-28 - E-relevé des frais bancaires du 27 12 2025.pdf', '2025-11'],
    ['2025-12-28 - E-relevé des frais bancaires émis le 28.12.2025.pdf', '2025-11'],
    ['2025-12-28 - E-relevé des frais bancaires 27.12.2025.pdf', '2025-11'],
    ['2025-12-29 - E-relevé des frais bancaires du 28.12.2025.pdf', '2025-11'],
    ['2026-02-28 - E-relevé des frais bancaires du 27 02 2026.pdf', '2026-1'],
    ['2026-02-28 - E-relevé des frais bancaires.pdf', '2026-1'],
  ]) assert.equal(per(nom, frais), att, nom);
});
test('M1 : arrêtés hors fenêtre d’émission inchangés (Poulet jour 10, LCL au 31.12)', () => {
  assert.equal(poulet.jour, 10);
  assert.equal(per('2025-11-30 - Relevé gérance Poulet 30.11.2025.pdf', poulet), '2025-11');
  assert.equal(per('2025-12-10 - Relevé gérance Poulet du 30 11 2025.pdf', poulet), '2025-11');
  assert.equal(per('2026-01-02 - Relevé gérance Poulet du 31.12.2025.pdf', poulet), '2025-12');
  assert.equal(per('2026-01-05 - LCL relevé arrêté au 31.12.2025.pdf', lcl), '2025-12');
  assert.equal(per('2026-01-05 - LCL relevé 31.12.2025.pdf', lcl), '2025-12');
});

test('M2 : appel de fonds Citya « exigible au 01.01.2026 » rangé ailleurs → T1 2026, jamais T4 2025', () => {
  const f = [{ nom: '2025-12-15 - Citya - exigible au 01.01.2026.pdf', dossier: 'LMNP25/Courbevoie/Divers', lien: 'x' }];
  assert.equal(per(f[0].nom, copro), '2026-T1');
  assert.equal(trouverAilleurs(copro, { periode: '2025-T4', libelle: 'T4', etat: 'manque' }, f, null), null);
  assert.ok(trouverAilleurs(copro, { periode: '2026-T1', libelle: 'T1', etat: 'manque' }, f, null));
});

// ---------- Propriété : fichierCouvreCase(doc, case, f) ⇔ periodeDuDocument(nom, …, doc) donne cette case ----------
let graine = 15;
const hasard = (n) => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine % n; };
const un = (l) => l[hasard(l.length)];
const p2 = (n) => String(n).padStart(2, '0');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const ANS = [2024, 2025, 2026, 2027];
function nomAuHasard(doc) {
  const a = un(ANS), m = 1 + hasard(12), j = un([1, 2, 5, 9, 10, 12, 15, 20, 24, 26, 27, 28, 29, 30, 31].filter((x) => x <= new Date(Date.UTC(a, m, 0)).getUTCDate()));
  const a2 = un(ANS), m2 = 1 + hasard(12), j2 = un([1, 5, 10, 15, 27, 28, 30].filter((x) => x <= new Date(Date.UTC(a2, m2, 0)).getUTCDate()));
  const tete = un([`${a}-${p2(m)}-${p2(j)} - `, `${a}-${p2(m)}-${p2(j)} - `, `${a}-${p2(m)} - `, `${a} - `, '']);
  const corps = un([doc.nom, 'Relevé', 'Appel de fonds Citya', 'Liasse', 'PV AGO', 'Attestation', 'Facture']);
  const milieu = un(['', '', ` du ${p2(j2)} ${p2(m2)} ${a2}`, ` ${p2(j2)}.${p2(m2)}.${a2}`, ` arrêté au ${p2(j2)}.${p2(m2)}.${a2}`,
    ` émis le ${p2(j2)}.${p2(m2)}.${a2}`, ` exigible au 01.${p2(m2)}.${a2}`, ` T${1 + hasard(4)} ${a2}`, ` ${MOIS[m2 - 1]} ${a2}`,
    ` exercice ${a2}`, ` revenus ${a2}`, ` ${a2}`, ` valeur au ${p2(j2)}.${p2(m2)}.${a2}`]);
  return `${tete}${corps}${milieu}.pdf`;
}
// document tel que le moteur le lit pour une case de l'année an (parAn, puis papier de clôture rangé sous son exercice)
function docDeLAnnee(doc, an) {
  const d = doc.parAn && doc.parAn[an] ? { ...doc, ...doc.parAn[an] } : doc;
  return d.freq === 'an-1' || d.cloture ? { ...d, cloture: false, exerciceVu: true, parAn: undefined } : d;
}
// case que periodeDuDocument donne au fichier, pour un document de l'année an (ou null)
function caseAttendue(doc, an, nom) {
  const d = docDeLAnnee(doc, an);
  if (d.absent) return null;
  const [date, source] = lu(nom);
  if (!date && anneesDuNom(nom).annee === null) return null;
  const p = periodeDuDocument(nom, date, d, source);
  if (!p) return null;
  if (d.freq === 'mois') return p.mois && (d.mois || []).includes(p.mois) ? `${p.annee}-${p2(p.mois)}` : null;
  if (d.freq === 'trimestre') return p.trimestre ? `${p.annee}-T${p.trimestre}` : null;
  return String(p.annee);
}

test('propriété : la recherche partout et les cases donnent la même période (centaines de noms, tous les documents)', () => {
  const docs = tous.filter((x) => ['mois', 'trimestre', 'an', 'an+1', 'an-1'].includes(x.doc.freq));
  let essais = 0, couvertes = 0;
  for (const { doc, moteur } of docs) {
    for (let k = 0; k < 30; k++) {
      const nom = nomAuHasard(doc);
      if (doc.apres && !dateDuNom(nom)) continue; // revenus : sans date, le moteur lit aussi le dossier « Revenus AAAA »
      const f = { nom, dossier: 'Ailleurs', lien: 'x' };
      for (const an of [2025, 2026]) {
        const att = caseAttendue(doc, an, nom);
        for (const c of moteur(doc, [], an, '2000-01-01')) {
          const couvre = fichierCouvreCase(doc, { ...c, etat: 'manque' }, f, moteur);
          assert.equal(couvre, att === c.periode, `${doc.id} (${doc.freq}) case ${c.periode} ← « ${nom} » : attendu ${att}`);
          essais++; if (couvre) couvertes++;
        }
      }
    }
  }
  assert.ok(essais > 1000, `essais ${essais}`);
  assert.ok(couvertes > 80, `couvertes ${couvertes}`);
  console.log(`propriété : ${essais} essais, ${couvertes} cases couvertes`);
});
