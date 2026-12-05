// Audit 12 du 05/12/2026 (api/_lmnp_dates.js).
//  M1. Les dates écrites en MOTS (« 10 décembre 2025 », « 1er janvier 2026 », « 10 déc. 2025 ») n'étaient pas lues comme des dates :
//      « Bilan LMNP du 15 avril 2026 » citait l'année 2026 (exercice 2026), « Relevé Poulet émis le 10 décembre 2025 » était lu comme
//      la période « décembre 2025 », « Plaquette 2025 envoyée le 2 mai 2026 » citait deux années (période inconnue).
//      Racine : la date en mots est réécrite en chiffres (« 10.12.2025 ») au tout début (lu), puis UNE seule lecture.
//  m1. Dates de paiement (« à régler », « à payer », « prélevé le », « prélèvement », « virement », « date limite », « valeur »,
//      « exigible », « avant le ») = date d'une AUTRE chose. Date propre NUE au milieu + tête de réception (document mensuel) :
//      elle ne l'emporte que si elle est COHÉRENTE (son mois n'est pas après celui que la règle donne pour le jour de réception).
// Test d'invariance : la même date en chiffres (5 séparateurs) ou en mots (long, abrégé, avec/sans point, avec/sans accent, « 1er »)
// donne toujours la même période, les mêmes années citées, la même date propre. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../api/_lmnp_dates.js');
const { periodeDuDocument, dateDuNom, anneeDuNom, anneesCitees, datePropre, datesCitees } = D;
const L = await import('../api/_lmnp.js');

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  const p = periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
  return p ? `${p.annee}${p.mois ? '-' + p.mois : ''}${p.trimestre ? '-T' + p.trimestre : ''}` : 'null';
};
const DOCS = {
  exercice: { freq: 'an-1' }, an: { freq: 'an' }, recu: { freq: 'an+1' }, crg: { freq: 'mois', jour: 10, moisSuivant: true },
  lcl: { freq: 'mois', jour: 5, moisSuivant: true, couvrePrecedent: true }, mois: { freq: 'mois', jour: 5 }, trim: { freq: 'trimestre' },
  revenus: { freq: 'an', apres: 6 },
};

test('M1 — cas du brief : date en mots = même lecture que la date en chiffres', () => {
  assert.equal(per('Relevé de gérance Poulet émis le 10 décembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('Relevé de gérance Poulet émis le 10.12.2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('Bilan LMNP du 15 avril 2026.pdf', DOCS.exercice), '2025');
  assert.deepEqual(anneesCitees('Bilan LMNP du 15 avril 2026.pdf'), []);
  // date d'une autre chose : ignorée, jamais 2026
  assert.equal(per('Attestation intérêts prêt envoyée le 15 janvier 2026.pdf', DOCS.recu), 'null');
  assert.deepEqual(anneesCitees('Attestation intérêts prêt envoyée le 15 janvier 2026.pdf'), []);
  assert.equal(per('Plaquette 2025 envoyée le 2 mai 2026.pdf', DOCS.exercice), '2025');
  assert.deepEqual(anneesCitees('Plaquette 2025 envoyée le 2 mai 2026.pdf'), [2025]);
  assert.deepEqual(datePropre('Relevé du 1er janvier 2026.pdf'), { an: 2026, mois: 1, jour: 1 });
  assert.deepEqual(datesCitees('Relevé 10 déc. 2025 et 10 dec 2025.pdf'), [{ an: 2025, mois: 12, jour: 10 }, { an: 2025, mois: 12, jour: 10 }]);
  // un mois sans jour reste une période citée
  assert.equal(per('Relevé de gérance Poulet décembre 2025.pdf', DOCS.crg), '2025-12');
  // plage en mots = plage en chiffres
  assert.equal(per('2026-01-08 - Appel de fonds du 1er octobre 2025 au 31 décembre 2025.pdf', DOCS.trim), '2025-T4');
  // dans le catalogue réel : la case de novembre est cochée, pas décembre
  const doc = L.BIENS.find((x) => x.id === 'lehavre').docs.find((x) => x.id === 'crg');
  const cs = L.cases(doc, [{ id: 'f', nom: 'Relevé de gérance Poulet émis le 10 décembre 2025.pdf', lien: 'l', dossier: 'x' }], 2025, '2026-12-05');
  assert.equal(cs.find((c) => c.periode === '2025-11').etat, 'ok');
  assert.notEqual(cs.find((c) => c.periode === '2025-12').etat, 'ok');
});

test('m1 — dates de paiement = autre chose ; date nue LCL incohérente avec la réception → la tête gagne', () => {
  assert.equal(per('2025-12-10 - Relevé de gérance Poulet - à régler 31.12.2025.pdf', DOCS.crg), '2025-11');
  for (const intro of ['à régler', 'à payer', 'à payer avant le', 'prélevé le', 'prélevée le', 'prélèvement', 'prélèvement du', 'virement', 'virement le',
    'date limite', 'limite', 'exigible', 'exigible au', 'avant le']) {
    assert.equal(datePropre(`Relevé ${intro} 31.12.2025.pdf`), null, intro);
    assert.equal(per(`2025-12-10 - Relevé de gérance Poulet - ${intro} 31.12.2025.pdf`, DOCS.crg), '2025-11', intro);
  }
  // 05/12 (audit 13, M2) : « valeur au » = date d'arrêté (date propre), plus une date de paiement
  assert.deepEqual(datePropre('Relevé valeur au 31.12.2025.pdf'), { an: 2025, mois: 12, jour: 31 });
  // cohérence : « 2026-01-05 - LCL relevé 15.01.2026 » = comme sans la date
  assert.equal(per('2026-01-05 - LCL relevé 15.01.2026.pdf', DOCS.lcl), per('2026-01-05 - LCL relevé.pdf', DOCS.lcl));
  assert.equal(per('2026-01-05 - LCL relevé 15.01.2026.pdf', DOCS.lcl), '2025-12');
  // date nue cohérente : elle l'emporte toujours
  assert.equal(per('2026-02-05 - LCL relevé 31.12.2025.pdf', DOCS.lcl), '2025-12');
  assert.equal(per('2026-01-05 - Relevé BRED 31.12.2025.pdf', DOCS.mois), '2025-12');
  assert.equal(per('2025-12-10 - Relevé de gérance Poulet 30.11.2025.pdf', DOCS.crg), '2025-11');
  // 05/12 (audit 14, m2) : date introduite aussi contrôlée (avant : '2026-1') — un relevé reçu le 05/01 ne peut pas couvrir janvier
  // 2026 (jour 5 + couvrePrecedent) ; « du 15.01.2026 » postérieur à la réception passait janvier au vert en silence
  assert.equal(per('2026-01-05 - LCL relevé du 15.01.2026.pdf', DOCS.lcl), '2025-12');
});

// ---------- Invariance chiffres / mots ----------
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const ABR = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const sansAcc = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const dd = (n) => String(n).padStart(2, '0');
function ecritures({ an, mois, jour }) {
  const chiffres = ['-', '_', '.', '/', ' '].map((s) => `${dd(jour)}${s}${dd(mois)}${s}${an}`);
  chiffres.push(`${jour}.${mois}.${an}`);
  const j = [String(jour), ...(jour === 1 ? ['1er'] : []), ...(jour < 10 ? [dd(jour)] : [])];
  const m = [MOIS[mois - 1], sansAcc(MOIS[mois - 1]), MOIS[mois - 1].toUpperCase(), ABR[mois - 1], `${ABR[mois - 1]}.`, sansAcc(ABR[mois - 1]), `${sansAcc(ABR[mois - 1])}.`];
  const mots = [];
  for (const x of j) for (const y of m) mots.push(`${x} ${y} ${an}`);
  return [...chiffres, ...mots];
}
let graine = 12;
const hasard = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
const un = (l) => l[Math.floor(hasard() * l.length)];
const PROPRES = ['', 'du ', 'le ', 'au ', 'émis le ', 'daté du ', 'arrêté au ', 'clos le ', 'valeur au ']; // audit 13 (M2) : « valeur au » propre
const AUTRES = ['envoyée le ', 'payé le ', 'né le ', 'reçu le ', 'signé le ', 'échéance ', 'bail du ', 'à régler ', 'à payer le ', 'prélevé le ',
  'prélèvement du ', 'virement ', 'date limite ', 'exigible le ', 'avant le '];
const TETES = ['', '2026-01-08 - ', '2025-12-10 - ', '2025 - ', '2026 - '];
const CORPS = ['Relevé de gérance Poulet ', 'Bilan LMNP ', 'Plaquette 2025 ', 'Appel de fonds Citya ', 'LCL relevé ', 'Attestation intérêts '];

test('Invariance — même date en chiffres ou en mots : même période, mêmes années citées, même date propre (centaines de dates)', () => {
  const dates = [];
  for (let i = 0; i < 240; i++) {
    const an = 2024 + Math.floor(hasard() * 4), mois = 1 + Math.floor(hasard() * 12);
    const jour = i % 6 === 0 ? 1 : 1 + Math.floor(hasard() * new Date(Date.UTC(an, mois, 0)).getUTCDate());
    dates.push({ an, mois, jour });
  }
  let vus = 0;
  for (const d of dates) for (const intro of [...PROPRES, ...AUTRES]) {
    const tete = un(TETES), corps = un(CORPS);
    const ref = `${tete}${corps}${intro}${dd(d.jour)}.${dd(d.mois)}.${d.an}.pdf`;
    const attendu = { cites: anneesCitees(ref), propre: datePropre(ref), nom: dateDuNom(ref), annee: anneeDuNom(ref),
      per: Object.fromEntries(Object.entries(DOCS).map(([k, doc]) => [k, per(ref, doc)])) };
    // la date de référence est bien lue (propre ou ignorée selon l'introduction)
    assert.deepEqual(datesCitees(ref).at(-1), d, ref);
    assert.equal(!!attendu.propre, PROPRES.includes(intro), ref);
    for (const e of ecritures(d)) {
      // « Plaquette 2025 01 11 2024 » : en chiffres séparés par des espaces juste après une année, « 2025 01 11 » se lit aussi
      // aaaa mm jj (ambiguïté des chiffres eux-mêmes, pas des mots) : écriture écartée ici
      if (/20\d\d $/.test(corps + intro) && /^\d\d \d\d /.test(e)) continue;
      const nom = `${tete}${corps}${intro}${e}.pdf`;
      assert.deepEqual(anneesCitees(nom), attendu.cites, nom);
      assert.deepEqual(datePropre(nom), attendu.propre, nom);
      assert.deepEqual(dateDuNom(nom), attendu.nom, nom);
      assert.deepEqual(anneeDuNom(nom), attendu.annee, nom);
      for (const [k, doc] of Object.entries(DOCS)) assert.equal(per(nom, doc), attendu.per[k], `${k} ${nom}`);
      vus++;
    }
  }
  assert.ok(vus > 50000, `noms vus : ${vus}`);
});
