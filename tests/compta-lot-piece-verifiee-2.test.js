// Lot piece-verifiee-2 (24/12/2026) : la règle « montant de la pièce vérifié » est écrite à un seul endroit (compta/preuves/piece-verifiee.js)
// et chaque endroit branché répond comme avant. Cas : docs/lancements/LOT-piece-verifiee-2.json. Aucune donnée réelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pieceLueOcr, pieceVerifiee, verdictVerifie } from '../compta/preuves/piece-verifiee.js';
import * as joindre from '../compta/preuves/joindre.js';

const RACINE = new URL('../', import.meta.url), lire = (f) => readFileSync(new URL(f, RACINE), 'utf8');
const ABSENT = Symbol('absent'), VALEURS = [true, false, ABSENT, null, 'true', 1, 0];
/** les 49 objets : chaque valeur des deux champs */
const OBJETS = VALEURS.flatMap((v) => VALEURS.map((o) => ({ ...(v === ABSENT ? {} : { montant_verifie: v }), ...(o === ABSENT ? {} : { montant_ocr: o }) })));
const P = 'compta/preuves/';
/** [fichier, condition d'aujourd'hui (présente une fois, mot pour mot), condition d'avant le lot, nom de l'objet, condition voisine] */
const ENDROITS = [
  [`${P}joindre.js`, '(pieceLueOcr(p) ? `${r}+ocr` : r)', '(p.montant_verifie !== true && p.montant_ocr === true ? `${r}+ocr` : r)', 'p', 'r'],
  [`${P}joindre.js`, '!pieceVerifiee(p) && !pieceLueOcr(p)', 'p.montant_verifie !== true && !(p.montant_verifie !== true && p.montant_ocr === true)', 'p'],
  [`${P}regularisation.js`, 'if (!pieceVerifiee(p)) commun', 'if (p.montant_verifie !== true) commun', 'p'],
  [`${P}regularisation.js`, '!pieceVerifiee(p) && !el[ici]', 'p.montant_verifie !== true && !el[ici]', 'p', 'voisin'],
  [`${P}dettes-cloture.js`, '!pieceVerifiee(p) || !Number.isSafeInteger(p.montant)', 'p.montant_verifie !== true || !Number.isSafeInteger(p.montant)', 'p', 'montant'],
  [`${P}gerants.js`, '(pieceVerifiee(p) || pieceLueOcr(p))', '(p.montant_verifie === true || p.montant_ocr === true)', 'p'],
  [`${P}gerants.js`, 'pieceVerifiee(p) ? regle : `${regle}+ocr`', 'p.montant_verifie === true ? regle : `${regle}+ocr`', 'p', 'regle'],
  [`${P}a-valider.js`, '!pieceVerifiee(p) && !pieceLueOcr(p) && !!p.empreinte_fichier', 'p.montant_verifie !== true && p.montant_ocr !== true && !!p.empreinte_fichier', 'p', 'empreinte'],
  [`${P}verdicts.js`, 'ps.some((p) => !pieceVerifiee(p))', 'ps.some((p) => p.montant_verifie !== true)', 'p', 'ps'],
  [`${P}abonnements.js`, 'p.montant !== ttc || !pieceVerifiee(p)', 'p.montant !== ttc || p.montant_verifie !== true', 'p', 'montant'],
  [`${P}compte-piece.js`, 'p.montant <= 0 || !(pieceVerifiee(p) || (ocrConfirme && pieceLueOcr(p)))', 'p.montant <= 0 || !(p.montant_verifie === true || (ocrConfirme && p.montant_ocr === true))', 'p', 'confirme'],
  [`${P}compte-piece.js`, "!v || v.verdict !== 'reliee' || !verdictVerifie(v)", "!v || v.verdict !== 'reliee' || v.montant_ocr !== false", 'v', 'verdict'],
  [`${P}impots-payes.js`, 'p.montant !== x.avis || !pieceVerifiee(p)', 'p.montant !== x.avis || p.montant_verifie !== true', 'p', 'montant'],
  [`${P}impots-taxes.js`, 'if (!pieceVerifiee(p) && !pieceLueOcr(p)) {', 'if (p.montant_verifie !== true && p.montant_ocr !== true) {', 'p'],
  [`${P}impots-taxes.js`, "pieceVerifiee(p) ? 'texte' : 'ocr'", "p.montant_verifie === true ? 'texte' : 'ocr'", 'p'],
  [`${P}acquisitions.js`, '(pieceVerifiee(p) || (pieceLueOcr(p) && groupe.size === 1))', '(p.montant_verifie === true || (p.montant_ocr === true && groupe.size === 1))', 'p', 'groupe'],
  [`${P}acquisitions.js`, '!pieceVerifiee(retenue) && !(pieceLueOcr(retenue) && paye)', 'retenue.montant_verifie !== true && !(retenue.montant_ocr === true && paye)', 'retenue', 'paye'],
  ['api/_compta_scans.js', '!pieceVerifiee(p) && !pieceLueOcr(p) && p.empreinte_fichier', 'p.montant_verifie !== true && p.montant_ocr !== true && p.empreinte_fichier', 'p', 'empreinte'],
  ['api/_compta_scans.js', 'rangs.includes(p.rang) && !pieceVerifiee(p)', 'rangs.includes(p.rang) && p.montant_verifie !== true', 'p', 'rang']
];
/** les situations voisines : [variables, objet complété] */
const VOISINS = {
  rien: () => [[{}, {}]], r: () => [[{ r: 'unique' }, {}]], regle: () => [[{ regle: 'gerant' }, {}]],
  voisin: () => [true, false].map((x) => [{ el: { ici: [x] }, ici: 'ici' }, {}]),
  montant: () => [100, 0, 1.5, undefined].map((m) => [{ ttc: 100, x: { avis: 100 } }, { montant: m }]),
  confirme: () => [false, true].flatMap((c) => [100, 0].map((m) => [{ ocrConfirme: c }, { montant: m }])), // lot attente-ocr-1 : false = comme avant
  empreinte: () => ['e', '', undefined].map((e) => [{}, { empreinte_fichier: e }]),
  ps: () => [true, false].map((x) => [{ autre: x }, {}]), verdict: () => ['reliee', 'attendue'].map((v) => [{}, { verdict: v }]),
  groupe: () => [1, 2].map((n) => [{ groupe: { size: n } }, {}]),
  paye: () => [true, false].map((x) => [{ paye: x }, {}]), rang: () => [[1], []].map((r) => [{ rangs: r }, { rang: 1 }])
};
const FONCTIONS = { pieceVerifiee, pieceLueOcr, verdictVerifie };
/** valeur d'un bout de condition : « if (…) » et « && !el[ici] » complétés pour être lisibles seuls */
const valeur = (texte, nom, objet, vars) => {
  const code = texte.replace(/^if (\(.*\)) (commun|\{)$/, '$1').replace(/!el\[ici\]$/, '!el[ici][0]');
  const tout = { ...FONCTIONS, ...vars, [nom]: objet, ...(texte.includes('ps.some') ? { ps: [objet, { montant_verifie: vars.autre }] } : {}) };
  return Function(...Object.keys(tout), `return (${code});`)(...Object.values(tout));
};

test('chaque endroit branché : même réponse qu\'avant sur toutes les combinaisons des deux champs et de la condition voisine', () => {
  for (const [f, apres, avant, nom, voisin] of ENDROITS) {
    assert.equal(lire(f).split(apres).length - 1, 1, `${f} : « ${apres} » présent une fois`);
    const vues = new Set();
    for (const o of OBJETS) for (const [vars, plus] of VOISINS[voisin || 'rien']()) {
      const objet = { ...o, ...plus }, a = valeur(avant, nom, objet, vars), b = valeur(apres, nom, objet, vars);
      assert.deepEqual(b, a, `${f} : « ${apres} » pour ${JSON.stringify({ objet, vars })}`); vues.add(JSON.stringify(b) ?? 'absent');
    }
    assert.ok(vues.size > 1, `${f} : les deux réponses sont vues`);
  }
});

test('deux raisons distinctes d\'un verdict : sans contrôle du montant, puis lu par OCR seulement', () => {
  const s = lire('compta/faits/classement-verdicts.js'), a = s.indexOf("typeof v.montant_ocr !== 'boolean'"), b = s.indexOf('if (!verdictVerifie(v)) {');
  assert.ok(a > 0 && b > a); for (const v of [true, false]) assert.equal(!verdictVerifie({ montant_ocr: v }), v);
});

test('les trois règles : seul le vrai strict compte ; vérifiée et OCR ne vont jamais ensemble ; objet absent = erreur, comme avant', () => {
  for (const o of OBJETS) {
    assert.equal(pieceVerifiee(o), o.montant_verifie === true); assert.equal(pieceLueOcr(o), o.montant_verifie !== true && o.montant_ocr === true);
    assert.equal(verdictVerifie(o), o.montant_ocr === false); // lot attente-ocr-1 : la banque confirme, vrai strict seulement
    for (const x of VALEURS) if (x !== ABSENT) assert.equal(verdictVerifie({ ...o, ocr_confirme_banque: x }), o.montant_ocr === false || x === true);
    assert.ok(!(pieceVerifiee(o) && pieceLueOcr(o)));
  }
  for (const f of Object.values(FONCTIONS)) for (const x of [null, undefined]) assert.throws(() => f(x), TypeError);
  assert.equal(joindre.pieceVerifiee, pieceVerifiee); assert.equal(joindre.pieceLueOcr, pieceLueOcr);
});

/** lectures et écritures gardées : fichier → [bout de code, nombre, raison] */
const EXCEPTIONS = {
  'compta/preuves/piece-verifiee.js': [['p.montant_verifie === true', 1, 'la règle'], ['p.montant_ocr === true', 1, 'la règle'], ['v.montant_ocr === false', 1, 'la règle']],
  'compta/preuves/a-valider.js': [["montant_ocr: true, ocr_par: 'utilisateur'", 1, 'écriture : réponse de l\'utilisateur']],
  'compta/preuves/contrat-loyer.js': [["montant_ocr: !(l.origine === 'texte' || vu)", 1, 'écriture : le contrat calcule le sien'], ['montant_ocr: k.montant_ocr', 1, 'verdict tiré du contrat, pas d\'une pièce notée']],
  'compta/preuves/verdicts.js': [['montant_ocr: ps.some((p) => !pieceVerifiee(p))', 1, 'écriture du champ du verdict']],
  'compta/preuves/journal-lmnp.js': [["else if (v.montant_ocr !== false) ajoute('pièce au montant lu par OCR seulement', 'controle-non-fait')", 1, 'À BRANCHER : fichier tenu par d\'autres lots le 24/12, sur verdictVerifie(v)']],
  'compta/preuves/liasse.js': [['else if (!vo || vo.montant_ocr !== false) ajout(', 1, 'À BRANCHER au prochain changement de la liasse, sur verdictVerifie(vo) : toucher ce fichier change la version du juge et fait relire les liasses pour rien']],
  'compta/preuves/journal-conciergerie.js': [["'montant_verifie'", 1, 'nom de champ : empreinte des pièces lues']],
  'compta/faits/classement-verdicts.js': [["typeof v.montant_ocr !== 'boolean'", 1, 'verdict sans contrôle : raison à part'], ["v.montant_ocr ? ', montant lu par OCR et confirmé par la banque' : ''", 1, 'texte de la raison (lot attente-ocr-1)']],
  'api/_compta_journal_lmnp.js': [["'montant_verifie', 'montant_ocr'", 1, 'noms de champs recopiés vers le journal']],
  'api/_compta_veille.js': [["'montant_verifie', 'montant_ocr'", 1, 'noms de champs recopiés vers la veille de clôture (lot achats-decembre-carte-1)']],
  'api/_compta_scans.js': [['montant_ocr: true, ocr_par: `lecteur-', 1, 'écriture : montant retrouvé par un lecteur']],
  'api/_compta_fin_table.js': [["montant_verifie: x.statut === 'prouvee'", 1, 'écriture sur une case de liasse']],
  'api/_compta_faits_releves.js': [['montant_verifie: prouve', 1, 'écriture sur un solde de relevé']],
  'api/_compta_faits_classement.js': [['montant_verifie: v', 1, 'écriture sur une ligne de banque'], ['(montant_verifie)', 1, 'texte d\'explication de l\'outil']],
  'api/_compta_base.js': [['montant_verifie: verifie, montant_ocr: ocr', 1, 'écriture : notation de la pièce'], ['p.montant_verifie).length', 2, 'compteur de la réponse de l\'outil de notation'], ['montant_verifie: true', 2, 'écriture sur un revenu ou une écriture'], ['montant_verifie: ok', 1, 'écriture sur une case'], ['montant_verifie: p.montant_verifie, montant_ocr: p.montant_ocr === true', 1, 'copie brute vers la ligne de l\'écran'], ["table !== 'banque' && x.montant_verifie !== true", 1, 'toutes les tables, pas que des pièces']]
};
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const fichiers = (d) => readdirSync(new URL(d, RACINE), { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? fichiers(`${d}${e.name}/`) : /\.m?js$/.test(e.name) ? [`${d}${e.name}`] : []));
const restes = (source, exceptions = []) => {
  let s = sansCommentaires(source); const mal = [];
  for (const [bout, n] of exceptions) { const vu = s.split(bout).length - 1; if (vu !== n) mal.push(`« ${bout} » vu ${vu} fois, attendu ${n}`); s = s.split(bout).join(' '); }
  return [...mal, ...(s.match(/[^\n]{0,60}montant_(?:verifie|ocr)\b[^\n]{0,40}/g) || [])];
};

test('aucune autre lecture des deux champs dans compta, api, pc et scripts : règle unique ou exception écrite', () => {
  const mal = ['compta/', 'api/', 'pc/', 'scripts/'].flatMap(fichiers).flatMap((f) => restes(lire(f), EXCEPTIONS[f]).map((x) => `${f} : ${x}`));
  assert.deepEqual(mal, []); for (const f of Object.keys(EXCEPTIONS)) assert.ok(EXCEPTIONS[f].every((x) => x[2]));
});

test('l\'essai anti-copie voit une lecture par point, crochets, chaînage ou déstructuration, et une exception disparue', () => {
  for (const x of ['if (p.montant_verifie === true) a();', "p['montant_ocr']", 'p?.montant_verifie', 'const { montant_verifie: m } = p;', 'const { montant_ocr } = v;', 'a(); // p.montant_verifie']) assert.equal(restes(x).length, 1, x);
  for (const x of ['// montant_verifie', '/** montant_ocr */ a();']) assert.equal(restes(x).length, 0, x);
  assert.equal(restes('a();', [['p.montant_ocr', 1]]).length, 1);
});
