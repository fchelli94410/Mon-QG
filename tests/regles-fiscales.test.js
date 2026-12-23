// Action 53 (23/12/2026) : chaque taux ou seuil fiscal est dans config/fiscalite.json, avec son texte officiel, son article et sa date.
// Bloquant : une règle sans source précise, ou un taux ou seuil écrit dans le code, fait échouer npm test. Écrit avant le code du lot.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FISCALITE_BRUT } from '../api/_config.js';
import { ansEnMots, centimesFiscaux, eurosFiscaux, millionsFiscaux, nombreFiscal, pourcentFiscal, tauxFiscal, valeurFiscale } from '../api/_fiscalite.js';
import { controlesSeuils, disparus3916 } from '../api/_controles_compta.js';
import { applicabiliteRecalculee } from '../api/_agenda_societes.js';
import { acomptesDus } from '../api/_ecritures.js';
import { plafondImputation } from '../api/_societes_suivi.js';
import { fiscalite } from '../api/_lmnp_calculs.js';
import { calculerChiffres, projeter } from '../api/_lmnp.js';
import { verifierDeficitsPreremplis } from '../api/_declaration_controles.js';
import { comparerCases } from '../api/_comparer_cases.js';
import { liasseSociete } from '../api/_liasse_is.js';
import { caseDRI } from '../api/_dri3916.js';
import { blocStatut } from '../api/_compta_bilan.js';
import { NOMS_REGLES, reglesAVerifier } from '../api/_veille.js';
import { defautsConfig, reglesDe, seuilsDansCode, valeursDe } from './aide-regles-fiscales.js';

const BRUT = /** @type {any} */ (FISCALITE_BRUT);
const JOUR = new Date().toISOString().slice(0, 10);
const copie = () => JSON.parse(JSON.stringify(BRUT));

test('config réelle : chaque règle a un texte officiel et son article, une date, des années et un nom lisible', () => {
  assert.deepEqual(defautsConfig(BRUT, NOMS_REGLES, JOUR), []);
  assert.ok(reglesDe(BRUT).length >= 26 && !reglesDe(BRUT).some(([k]) => ['version', 'note', 'gels', 'loiFinances'].includes(k)));
});

test('une règle sans source précise, sans date, future ou sans années est refusée, chaque raison dite', () => {
  const defauts = (/** @type {any} */ x) => defautsConfig({ r: { source: 'CGI art. 219', verifieLe: '2026-12-01', annees: [2026], ...x } }, { r: 'règle' }, '2026-12-23');
  assert.deepEqual(defauts({}), []);
  assert.deepEqual(defauts({ source: 'BOI-IS-LIQ-20' }), [], 'un BOI complet suffit');
  for (const source of [undefined, '', 'Notice 2044', 'service-public.fr, fiche F1419', 'Loi de finances 2026']) assert.match(defauts({ source }).join(), /source sans texte officiel/, String(source));
  for (const verifieLe of [undefined, null, '2026-02-30', '23/12/2026']) assert.match(defauts({ verifieLe }).join(), /absente ou impossible/, String(verifieLe));
  assert.match(defauts({ verifieLe: '2026-12-24' }).join(), /futur/);
  for (const annees of [undefined, [], ['2026']]) assert.match(defauts({ annees }).join(), /annees/);
  assert.equal(defauts({ source: '', verifieLe: '', annees: [] }).length, 3, 'chaque raison est dite');
  assert.match(defautsConfig({ neuve: { source: 'CGI art. 219', verifieLe: '2026-12-01', annees: [2026] } }, {}, '2026-12-23').join(), /NOMS_REGLES/);
  assert.deepEqual(defautsConfig({ version: 1, note: 'x', gels: {}, loiFinances: { source: 'PLF' } }, {}, '2026-12-23'), [], 'loi en discussion et clés techniques ignorées');
});

// ---------- Code : aucun taux ni seuil écrit hors de la config ----------
const TECHNIQUE = 'réglage technique, pas une règle fiscale', PAPIER = 'libellé imprimé sur le papier officiel, recherché ou recopié tel quel', SOCIETES = 'droit des sociétés (code de commerce art. L232-10), pas une règle fiscale';
/** Exceptions : [fichier, morceau exact du code qui contient le nombre, raison]. Une exception qui ne sert plus est refusée. @type {[string, string, string][]} */
const EXCEPTIONS = [
  ['api/_bilan_nuit.js', 'delaiArchivesMs = 20000', TECHNIQUE],
  ['api/_compta_garde.js', 'PLAFOND_MESURE = 200000', TECHNIQUE],
  ['api/_controle_quotidien.js', '2000-03-02 Leroy Merlin 12,50 €', 'ticket témoin inventé du contrôle quotidien'], // inventé
  ['api/_ecritures.js', '5 % du bénéfice tant que la réserve légale', SOCIETES],
  ['api/_ecritures.js', 'la réserve légale est sous 10 % du capital', SOCIETES],
  ['api/_faits.js', 'PLAFOND = 50000', TECHNIQUE],
  ['api/_liens.js', 'SEUIL_AUTO = 0.8', TECHNIQUE],
  ['api/_liens.js', 'SEUIL_COACH = 0.5', TECHNIQUE],
  ['api/_pieces.js', 'SEUIL_CONFIANCE = 0.8', TECHNIQUE],
  ['api/_souvenirs.js', 'SEUIL_COCHER = 0.9', TECHNIQUE],
  ['api/_suivi_deduits.js', 'PLAFOND_EUROS = 1e13', TECHNIQUE],
  ['api/_tri.js', 'Date.now() - debut < 50000', TECHNIQUE],
  ['api/_coeur/inventaireDocs.js', 'SEUIL_HEURES = 48', TECHNIQUE],
  ['api/_coeur/texte.js', 'SEUIL_MEME = 0.9', TECHNIQUE],
  ['api/_coeur/texte.js', 'SEUIL_DOUTE = 0.5', TECHNIQUE],
  ['public/huit-glisser.js', 'SEUIL = 6', TECHNIQUE],
  ['compta/faits/declaration.js', 'Avance de 60 % de réductions', PAPIER],
  ['compta/faits/ifu.js', 'abattement de 40%', PAPIER],
  ['compta/preuves/liasse-is-pages.js', 'Bénéfice imposable à 15%', PAPIER],
  ['compta/preuves/liasse-is-pages.js', 'imposable au taux de 10%', PAPIER],
  ['compta/preuves/liasse-is-pages.js', 'relevant du taux de 15%', PAPIER],
  ['public/liasse-is.js', 'Bénéfice imposable à 15 %', PAPIER],
];
/** Le nombre trouvé est-il dans le morceau excepté ? (un second taux ajouté sur la même ligne reste refusé) @param {string} code @param {number} ou @param {string} morceau */
const couvre = (code, ou, morceau) => { for (let i = code.indexOf(morceau); i >= 0; i = code.indexOf(morceau, i + 1)) if (ou >= i - 25 && ou < i + morceau.length) return true; return false; };
const FICHIERS = ['api', 'compta', 'robots', 'public'].flatMap((d) => fs.readdirSync(new URL(`../${d}/`, import.meta.url), { recursive: true }).map((f) => `${d}/${String(f).replace(/\\/g, '/')}`))
  .filter((f) => /\.(?:m?js|html)$/.test(f) && !/vendor|\.min\./.test(f));
const lire = (/** @type {string} */ f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('code réel : aucun taux ni seuil fiscal écrit hors de config/fiscalite.json', () => {
  assert.ok(FICHIERS.length > 200, 'dossiers lus');
  const servies = new Set(), refuses = [];
  for (const f of FICHIERS) {
    const t = lire(f);
    for (const x of seuilsDansCode(f, t, valeursDe(BRUT))) {
      const e = EXCEPTIONS.findIndex(([ff, morceau]) => ff === f && couvre(x.code, x.ou, morceau));
      if (e < 0) refuses.push(`${f}:${x.ligne} (${x.motif}) : ${x.extrait}`); else servies.add(e);
    }
  }
  assert.deepEqual(refuses, [], 'taux ou seuil à mettre dans config/fiscalite.json (source, article, verifieLe, annees), puis à lire par api/_fiscalite.js');
  assert.deepEqual(EXCEPTIONS.filter((_, i) => !servies.has(i)), [], 'exception qui ne sert plus : à retirer');
});

test('recherche : ce qui est vu et ce qui ne l’est pas', () => {
  const v = valeursDe(BRUT), vu = (/** @type {string} */ l) => seuilsDansCode('x.js', l, v).map((x) => x.motif);
  assert.deepEqual(vu('const SEUIL_X = 12345;'), ['constante']);
  assert.deepEqual(vu("'la commune a-t-elle abaissé la limite à 90 nuits ?'"), ['texte']);
  assert.deepEqual(vu("'plus de 30 nuits = moyenne durée, recettes à part'"), [], 'durée de séjour');
  assert.deepEqual(vu('if (recettes > 2300000) lmp();'), ['valeur de la config'], '23 000 € en centimes');
  assert.deepEqual(vu('const max = impot > 42500 ? 1 : 0;'), ['valeur de la config']);
  assert.ok(vu("'acompte de juillet (55 % de la TVA)'").includes('texte'));
  assert.ok(vu("'déficit perdu (règle des 10 ans)'").includes('durée') && vu("'Déficit : plus de dix ans'").includes('durée'));
  for (const l of ['// seuil de 23 000 € de recettes', 'const a = 1; /* TAUX = 5 */', 'await attendre(3000); // seuil', 'setTimeout(f, 15000)', 'const largeur = "40 %";', 'const SEUIL_X = seuilFiscal("a", "b");']) assert.deepEqual(vu(l), [], l);
});

// ---------- Valeurs lues dans la config : mêmes limites, au centime, et mêmes textes qu'avant le déplacement ----------
test('lecture d’une valeur : absente, nulle ou illisible = erreur qui nomme la règle, jamais une limite vide', () => {
  assert.equal(valeurFiscale('statutLoueurMeuble', 'seuilRecettes'), 23000);
  for (const c of [{}, { r: {} }, { r: { s: null } }, { r: { s: 0 } }, { r: { s: '23 000' } }, { r: { s: NaN } }]) assert.throws(() => valeurFiscale('r', 's', c), /config\/fiscalite\.json › r\.s absent ou illisible/);
  assert.deepEqual([pourcentFiscal('plusValueImmo', 'forfaitFraisAchat'), pourcentFiscal('acomptesTVA', 'juillet'), centimesFiscaux('das2', 'seuil')], [7.5, 55, 240000]);
  assert.deepEqual([tauxFiscal('plusValueImmo', 'forfaitFraisAchat'), nombreFiscal('impotSocietes', 'plafondTauxReduit'), eurosFiscaux('formulairesRSI', 'seuil2033E'), millionsFiscaux('impotSocietes', 'chiffreAffairesMax')], ['7,5 %', '42 500', '152 500 €', '10 M€']);
  assert.deepEqual([ansEnMots(10), ansEnMots(5)], ['dix ans', '5 ans']);
  for (const v of ['source', 'verifieLe', 'annees']) assert.ok(['cfeMinimum', 'cfeAcompte', 'das2', 'acomptesTVA', 'nuitsResidencePrincipale', 'mecenat'].every((r) => BRUT[r][v]), v);
});

test('chaque limite garde son sens : égal au seuil, puis un centime au-dessus', () => {
  const s = (/** @type {any} */ x, /** @type {RegExp} */ c) => controlesSeuils({ recettesMeublees: 0, ...x }).filter((l) => c.test(l.code));
  assert.deepEqual([2300000, 2300001].map((r) => s({ recettesMeublees: r, autresRevenusActivite: 0 }, /^lm/)[0].code), ['lmnp', 'lmp']);
  assert.deepEqual([500000, 500001].map((r) => s({ recettesMeublees: r }, /^cfe/)[0].code), ['cfe_exoneree', 'cfe_due']);
  assert.deepEqual([100, 101, 120, 121].map((n) => s({ nuitsResidencePrincipale: n }, /^nuits/)[0].code), ['nuits_ok', 'nuits_alerte', 'nuits_alerte', 'nuits_depassees']);
  assert.equal(s({ nuitsResidencePrincipale: 91, nuitsMax: 90 }, /^nuits/)[0].code, 'nuits_depassees', 'le réglage du bien gagne');
  // même montant, deux règles, deux sens : acompte de CFE dû dès 3 000 €, acompte d'IS seulement au-dessus
  const cfe = (/** @type {number} */ m) => applicabiliteRecalculee({ id: 'acompte-cfe-x-2027', obligation: 'acompteCFE', qui: ['Chelsy'], societe: 'Chelsy', annee: 2027, exercice: 2026, applicabilite: 'sans objet', raison: 'x', condition: 'x' }, { Chelsy: { 2026: { cfeAvis: { montant: m, source: 'avis inventé' } } } });
  assert.deepEqual([299999, 300000].map((m) => cfe(m).applicabilite), ['sans objet', "s'applique"]);
  assert.match(cfe(300000).raison, /\(3 000 € ou plus\) : acompte de 50 % au 15\/06$/);
  assert.match(cfe(299999).raison, /\(sous 3 000 €\) d'après l'avis$/);
  assert.deepEqual([3000, 3001].map((x) => acomptesDus(x)), [false, true]);
  assert.deepEqual([999999, 1000000, 1000001, 1000003].map(plafondImputation), [999999, 1000000, 1000000, 1000001], 'moitié au-delà, arrondie en dessous');
});

test('déficits de location meublée : dix ans, chaque calcul garde son sens (N-9, N-10, N-11)', () => {
  // fin d'année : N-10 perdu, N-9 gardé
  const f = fiscalite(0, 0, [{ an: 2016, montant: 100 }, { an: 2017, montant: 200 }], 0, 2026);
  assert.deepEqual([f.deficitsPerdus, f.deficitsParAn.fin], [100, [{ an: 2017, montant: 200 }]]);
  // début d'année : N-10 sert encore, N-11 perdu
  const ch = calculerChiffres({ charges: [], recettes: [], amortissements: [], an: 2026, reports: [{ Nature: 'Déficits antérieurs (2015)', Montant: 5 }, { Nature: 'Déficits antérieurs (2016)', Montant: 6 }] });
  assert.deepEqual(ch.fiscal.deficitsParAn.debut.map((/** @type {any} */ x) => x.an), [2016]);
  assert.ok(ch.infos.some((/** @type {string} */ x) => x.endsWith('perdu : plus imputable en 2026 (règle des 10 ans).')));
  const p = verifierDeficitsPreremplis({ revenus: 2025, registre: [{ an: 2015, montant: 50 }, { an: 2014, montant: 50 }], declare: { '5GA': 50 } });
  assert.deepEqual(p.points.filter((/** @type {string} */ x) => x.includes('dix ans')).map((/** @type {string} */ x) => x.slice(0, 15)), ['Déficit de 2014']);
  // cases d'une année à l'autre : N-10 comparé, N-11 sort
  assert.deepEqual(comparerCases({ cases: { '5GB': 70 } }, { cases: {} }, { an: 2025 }).aVoir.map((x) => x.case), ['5GA']);
  assert.equal(comparerCases({ cases: { '5GA': 70 } }, { cases: {} }, { an: 2025 }).ok, true);
});

test('textes : écrits depuis la config, mot pour mot comme avant', () => {
  assert.match(caseDRI(undefined, {}).points.map((/** @type {any} */ x) => x.detail).join(), /DSAA = dividendes au-delà de 10 % du capital \(/);
  const noms = controlesSeuils({ recettesMeublees: 2300001 }).map((x) => x.nom).join('\n');
  assert.match(noms, /> 23 000 € : LMP impossible à exclure/); assert.match(noms, /abaissé la limite à 90 nuits \(loi du 19\/11\/2024\)/); assert.match(noms, /au-dessus du seuil de 5 000 € ;/);
  assert.deepEqual([NOMS_REGLES.deduction10, NOMS_REGLES.seuilRecouvrementIR, NOMS_REGLES.seuilRecouvrementPS], ['déduction de 10 %', 'seuil de 61 € (impôt)', 'seuil de 61 € (prélèvements sociaux)']);
  assert.equal(disparus3916(['A', 'B'], [{ nom: 'A', crypto: true }, { nom: 'B' }], 2025).map((x) => /amende (.*) si oublié/.exec(x.nom)?.[1]).join(), '750 €,1 500 €');
  assert.equal(blocStatut({ controles: { seuils: [{ code: 'lmnp', nom: 'x', ok: true }] } }).regle, 'LMP si les loyers meublés du foyer dépassent 23 000 € ET dépassent les autres revenus d’activité (salaires, gérance, BIC, BNC) : CGI art. 155, IV');
});

test('veille : une règle nouvelle confirmée pour 2025 et 2026 n’alerte pas ; une autre année est signalée', () => {
  const neuves = ['cfeMinimum', 'cfeAcompte', 'das2', 'acomptesTVA', 'nuitsResidencePrincipale', 'mecenat'];
  for (const an of [2025, 2026]) assert.deepEqual(reglesAVerifier(BRUT, an, '2026-12-23').filter((r) => neuves.includes(r.regle)), [], String(an));
  assert.deepEqual(reglesAVerifier(BRUT, 2023, '2026-12-23').filter((r) => neuves.includes(r.regle)).map((r) => r.regle), neuves);
  assert.ok(!reglesAVerifier(copie(), 2030, JOUR).some((r) => r.nom === r.regle), 'jamais une clé technique à l’écran');
});

test('écrans : valeur envoyée par l’appli ; ancienne réponse sans elle = phrase sans chiffre, jamais « undefined »', () => {
  /** morceau « ${…} » d'un écran, évalué seul @param {string} f @param {RegExp} re @param {Record<string, any>} v */
  const morceau = (f, re, v) => { const m = re.exec(lire(f)); assert.ok(m, `${f} : ${re}`); return new Function(...Object.keys(v), `return \`${m[0]}\`;`)(...Object.values(v)); };
  const CAS = /** @type {[string, RegExp, (x: any) => any, any, string, string][]} */ ([
    ['public/lmnp.js', /dépassent \$\{Number\.isFinite\(c\.seuilLMP\).*?\}\. Tu/, (c) => ({ c }), { seuilLMP: 23000 }, 'dépassent 23 000 €. Tu', 'dépassent le seuil de la location meublée professionnelle. Tu'],
    ['public/lmnp.js', /Déficits perdus \(\$\{.*?\}non reportables\)/, (d) => ({ L: { d } }), { ansReport: 10 }, 'Déficits perdus (plus de 10 ans, non reportables)', 'Déficits perdus (non reportables)'],
    ['public/liasse-is.js', /exigée sous \$\{.*?\} de chiffre d’affaires/, (x) => ({ x }), { seuil2033E: 152500 }, 'exigée sous 152 500 € de chiffre d’affaires', 'exigée sous un seuil de chiffre d’affaires'],
    ['public/perso.js', / \(\$\{Number\.isFinite\(d\.seuilRecouvrementPS\).*?\} sur les revenus fonciers et plus-values : pas réclamés\)/, (d) => ({ d }), { seuilRecouvrementPS: 61 }, ' (moins de 61 € sur les revenus fonciers et plus-values : pas réclamés)', ' (sous le seuil de recouvrement sur les revenus fonciers et plus-values : pas réclamés)'],
    ['public/compta-comptable.js', /Recettes au-dessus \$\{.*?\} : le statut dépend/, (S) => ({ S }), { seuil: 23000 }, 'Recettes au-dessus de 23 000 € : le statut dépend', 'Recettes au-dessus du seuil : le statut dépend'],
  ]);
  for (const [f, re, v, plein, avec, sans] of CAS) { assert.equal(morceau(f, re, v(plein)), avec); assert.equal(morceau(f, re, v({})), sans); }
  assert.equal(blocStatut({ controles: { seuils: [{ code: 'lmnp', nom: 'x', ok: true }] } }).seuil, 23000);
  // l'appli envoie bien chaque valeur lue par l'écran
  const vide = calculerChiffres({ charges: [], recettes: [], amortissements: [], reports: [], an: 2026 });
  assert.equal(projeter(vide).seuilLMP, 23000);
  const annees = { 2024: { balance: [{ num: '101000', lib: 'Capital', ouverture: 0, solde: 0 }] } };
  assert.equal(liasseSociete({ liasse: { annees } }, 2024, null).seuil2033E, 152500);
  assert.ok(!('seuil2033E' in liasseSociete({ liasse: { annees: {} } }, 2024, null)), 'rien à déclarer : aucun seuil');
  assert.match(lire('api/home.js'), /\.\.\.etatPerso\(base\), \.\.\.etat, seuilRecouvrementPS: SEUIL_RECOUVREMENT_PS \}/);
});
