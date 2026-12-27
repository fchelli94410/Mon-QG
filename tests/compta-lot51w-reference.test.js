// Lot 51w (étape 51, 23/12/2026) : les règles numérotées de docs/REFERENCE.md (A à E), phrase par phrase, dans tests/regles-reference.json.
// Le programme lit lui-même les numéros et les phrases : phrase ajoutée, retirée ou changée = échec, avec l'empreinte à écrire. Chaque phrase
// a un ou plusieurs essais (chacun avec SA panne, vue), ou « sans_code » (raison, étape), ou « hors_regle » ; les deux dernières sont en liste fermée.
// Le tableau ne recopie pas le texte des règles (il nomme des biens). Lignes, dates, montants (centimes) des essais : inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { voitLaPanne, parPaquets, refusPanne } from './aide-pannes.js';
import { controlerConfig } from '../compta/preuves/classement.js';
import { jeuClassement } from '../compta/faits/classement.js';
import { nuitsDirectes } from '../compta/faits/preuve-nuits.js';
import { liasse2033B } from '../compta/preuves/liasse.js';
import { calculerCa3 } from '../compta/faits/ca3-entite.js';
import { cleFait } from '../api/_faits.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const TEXTE = lire('docs/REFERENCE.md'), TABLEAU = JSON.parse(lire('tests/regles-reference.json')), LIGNES = TABLEAU.phrases;
const plein = (/** @type {any} */ t) => typeof t === 'string' && t.trim().length > 0;
const empreinte = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex').slice(0, 16);

/** phrases d'une règle : coupées au point suivi d'une majuscule et au point-virgule, hors parenthèses et guillemets @param {string} t */
function phrasesDe(t) {
  const out = /** @type {string[]} */ ([]); let dedans = 0, debut = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if ('(«'.includes(c)) dedans++; else if (')»'.includes(c)) dedans = Math.max(0, dedans - 1);
    if (!dedans && ((c === '.' && /^\s+[\p{Lu}«]/u.test(t.slice(i + 1))) || (c === ';' && t[i + 1] === ' '))) { out.push(t.slice(debut, i + 1).trim()); debut = i + 1; }
  }
  return [...out, t.slice(debut).trim()].filter(Boolean);
}
/** { « 9.3 » : phrase } des règles des parties A à E ; ligne en trop entre deux règles ou numéro sauté = erreur @param {string} texte */
function phrasesReference(texte) {
  const a = texte.indexOf('\n## A.'), f = texte.indexOf('\n## F.');
  assert.ok(a >= 0 && f > a, 'docs/REFERENCE.md : parties A à F introuvables');
  /** @type {Record<string, string>} */ const p = {}; let n = 0;
  assert.deepEqual([...texte.slice(a, f).matchAll(/^## (.*)$/gm)].map((m) => m[1].slice(0, 2)), ['A.', 'B.', 'C.', 'D.', 'E.'], 'docs/REFERENCE.md : parties A à E changées');
  for (const l of texte.slice(a, f).split('\n').filter((x) => x.trim() && !x.startsWith('## '))) {
    const m = /^(\d+)( bis)?\. (.*)$/.exec(l);
    assert.ok(m, `docs/REFERENCE.md : ligne sans numéro de règle : ${l.slice(0, 60)}`);
    assert.equal(Number(m[1]), m[2] ? n : ++n, 'docs/REFERENCE.md : numéro de règle sauté ou en double'); // « 7 bis » suit la règle 7 (lot reprise-n1-2)
    phrasesDe(m[3]).forEach((x, i) => { const cle = `${n}${m[2] || ''}.${i + 1}`; assert.ok(!p[cle], 'docs/REFERENCE.md : numéro de règle en double'); p[cle] = x; });
  }
  return p;
}

/** empreinte de tout ce qui n'est pas une règle numérotée : en-tête, titres, parties F à H (les nouveaux ordres y sont notés) @param {string} t */
const empreinteAilleurs = (t) => empreinte(t.slice(0, t.indexOf('\n## A.')) + (t.match(/^## .*$/gm) || []).join('\n') + t.slice(t.indexOf('\n## F.')));

// Seules phrases admises sans essai, ou avec une partie sans essai. En ajouter ou en retirer une se voit ici, à la relecture.
const SANS_CODE = ['4.1', '5.2', '5.3', '5.4', '5.5', '5.6', '6.1', '6.2', '7.1', '7 bis.1', '8.1', '8.2', '8.3', '9.2', '9.3', '9.4', '10.1', '11.1', '11.2', '12.1', '12.2', '12.3', '12.5', '12.6', '13.1', '14.1', '14.3', '14.4', '15.1', '15.2', '15.3', '16.2', '17.1', '17.2', '18.1', '18.2'];
const HORS_REGLE = ['1.1', '1.2', '2.1', '2.2', '3.1', '4.2', '16.1', '19.1', '19.2', '20.1', '21.1', '21.2', '21.3', '22.1', '22.2', '23.1', '23.2', '24.1', '24.2', '25.1', '26.1', '26.2', '27.1', '27.2'];

/** écarts entre la référence et le tableau, sans rien lancer @param {Record<string, string>} ref @param {Record<string, any>} lignes */
function ecarts(ref, lignes, sansCode = SANS_CODE, hors = HORS_REGLE) {
  const e = /** @type {string[]} */ ([]), pannes = new Map();
  for (const [n, t] of Object.entries(ref)) if (!lignes[n]) e.push(`${n} : règle sans ligne, à écrire avec "empreinte": "${empreinte(t)}"`);
  for (const [n, l] of Object.entries(lignes)) {
    if (!ref[n]) { e.push(`${n} : ligne sans règle`); continue; }
    if (l.empreinte !== empreinte(ref[n])) e.push(`${n} : règle changée, ligne à relire puis "empreinte": "${empreinte(ref[n])}"`);
    const essais = Array.isArray(l.essais) ? l.essais : [];
    if (l.hors_regle !== undefined ? !plein(l.hors_regle) || essais.length || l.sans_code : !essais.length && !l.sans_code) e.push(`${n} : essais et « sans_code », ou « hors_regle » seul`);
    if (l.sans_code && !(plein(l.sans_code.raison) && plein(l.sans_code.etape))) e.push(`${n} : « sans_code » : raison et étape`);
    if (!!l.sans_code !== sansCode.includes(n)) e.push(`${n} : « sans_code » différent de la liste fermée`);
    if ((l.hors_regle !== undefined) !== hors.includes(n)) e.push(`${n} : « hors_regle » différent de la liste fermée`);
    for (const x of essais) {
      if (!plein(x.prouve) || !plein(x.test) || !plein(x.titre)) e.push(`${n} : essai mal écrit (prouve, test, titre, panne)`);
      const r = refusPanne(x.panne); if (r) { e.push(`${n} : ${r}`); continue; }
      const k = JSON.stringify([x.panne.fichier, x.panne.de, x.panne.par]);
      if (pannes.has(k)) e.push(`${n} : même panne que ${pannes.get(k)}`); else pannes.set(k, n);
    }
  }
  for (const n of [...sansCode, ...hors]) if (!ref[n]) e.push(`${n} : liste fermée, règle disparue`);
  return e;
}

test('référence : chaque phrase de chaque règle a sa ligne, à jour, et rien de plus', () => {
  const ref = phrasesReference(TEXTE);
  assert.ok(Object.keys(ref).length >= 60, 'règles non lues');
  assert.deepEqual(ecarts(ref, LIGNES), []);
  assert.equal(TABLEAU.ailleurs, empreinteAilleurs(TEXTE), 'docs/REFERENCE.md changé hors des règles numérotées (ordre noté en partie H ?) : relire les règles, puis écrire cette empreinte dans « ailleurs »');
});

test('référence : règle ajoutée, retirée, changée, coupée ou renumérotée ; ligne vide ou déclassée : échec', () => {
  const ref = phrasesReference(TEXTE), vu = (/** @type {string} */ de, /** @type {string} */ par) => { assert.equal(TEXTE.split(de).length, 2, de); return ecarts(phrasesReference(TEXTE.replace(de, par)), LIGNES).length; };
  assert.ok(vu('jamais sur un montant ou une date.', 'jamais sur un montant.') > 0);
  assert.ok(vu('terrain jamais amorti ; ', '') > 0);
  assert.ok(vu('jamais recalculé :', 'parfois recalculé :') > 0);
  assert.throws(() => phrasesReference(TEXTE.replace('\n14. ', '\n')), /sans numéro|sauté/);
  assert.throws(() => phrasesReference(TEXTE.replace('\n14. ', '\n15. ')), /sauté/);
  assert.throws(() => phrasesReference(TEXTE.replace('\n7 bis. ', '\n9 bis. ')), /sauté/); assert.throws(() => phrasesReference(TEXTE.replace('\n8. ', '\n7 bis. Encore.\n8. ')), /en double/);
  assert.throws(() => phrasesReference(TEXTE.replace('\n## F.', '\n28. Règle neuve.\n\nPhrase sans numéro.\n## F.')), /sans numéro/);
  assert.match(ecarts({ ...ref, '28.1': 'Règle neuve.' }, LIGNES).join(), /28\.1 : règle sans ligne/);
  assert.throws(() => phrasesReference(TEXTE.replace('\n14. ', '\n## Règle cachée.\n14. ')), /parties A à E/);
  assert.notEqual(empreinteAilleurs(`${TEXTE}\n- Ordre neuf.`), empreinteAilleurs(TEXTE));
  assert.notEqual(empreinteAilleurs(TEXTE.replace('\n## B. ', '\n## B. Jamais : ')), empreinteAilleurs(TEXTE));
  assert.notEqual(empreinteAilleurs(`Ligne neuve.\n${TEXTE}`), empreinteAilleurs(TEXTE));
  const essai = Object.keys(LIGNES).find((n) => LIGNES[n].essais && !LIGNES[n].sans_code) || '';
  assert.match(ecarts(ref, { ...LIGNES, [essai]: { empreinte: LIGNES[essai].empreinte, sans_code: { raison: 'x', etape: 'x' } } }).join(), /liste fermée/);
  assert.match(ecarts(ref, { ...LIGNES, [essai]: { empreinte: LIGNES[essai].empreinte, hors_regle: 'x' } }).join(), /liste fermée/);
  assert.match(ecarts(ref, { ...LIGNES, [essai]: { empreinte: LIGNES[essai].empreinte } }).join(), /essais/);
  assert.match(ecarts(ref, { ...LIGNES, [essai]: { ...LIGNES[essai], essais: [LIGNES[essai].essais[0], LIGNES[essai].essais[0]] } }).join(), /même panne/);
});

test('référence : chaque essai nommé réussit sans la panne et échoue avec elle', { timeout: 600000 }, async () => {
  const tous = Object.entries(LIGNES).flatMap(([n, l]) => (l.essais || []).map((/** @type {any} */ x) => ({ n, ...x }))), sains = new Map();
  assert.equal(tous.length, 57, 'essais ajoutés ou retirés');
  const dits = await parPaquets(tous, 4, async (x) => { const r = await voitLaPanne(x, sains); return r && `${x.n} « ${x.prouve} » : ${r}`; });
  assert.deepEqual(dits.filter(Boolean), []);
});

// ---------- essais propres : règles que rien n'affirmait encore ----------
const CFG = { version: 'essai', regles: [{ id: 'r-eau', sens: 'debit', libelle: '^PRLV EAU', categorie: { type: 'lmnp', compte: '606100', bien: 'biena' }, source: 'essai' }] };
const DEBIT = { compte: 'BQ1', releve: 'e1', rang: 1, date: '2031-02-10', montant: -10000, libelle: 'PRLV EAU FICTIVE' };
const parts = (/** @type {[number, number][]} */ ...l) => l.map(([rang, montant]) => ({ id: `BQ1|e1|1#${rang}`, compte: 'BQ1', date: DEBIT.date, montant, libelle: DEBIT.libelle, regle: 'r-eau', type: 'lmnp', pcg: '606100', bien: 'biena' }));
const statuts = (/** @type {any[]} */ lignes) => jeuClassement(2031, { lignes, journal: [DEBIT], cfg: CFG, sources: [] }, new Date('2031-12-20T10:00:00Z')).jeu[1].lignes.map((/** @type {any} */ l) => l.statut);

test('règle 8 : la même part envoyée deux fois : aucune n\'est classée, même si le total tombe juste', () => {
  assert.deepEqual(statuts(parts([1, -5000], [2, -5000])), ['classee', 'classee']);
  assert.deepEqual(statuts(parts([1, -5000], [1, -5000])), ['a-prouver', 'a-prouver']);
});

test('règle 8 : parts dont la somme manque d\'un centime : aucune n\'est classée', () => {
  assert.deepEqual(statuts(parts([1, -6000], [2, -4000])), ['classee', 'classee']);
  assert.deepEqual(statuts(parts([1, -6000], [2, -3999])), ['a-prouver', 'a-prouver']);
});

const refus = (/** @type {string} */ libelle) => controlerConfig(/** @type {any} */ ({ regles: [{ ...CFG.regles[0], libelle }] })).length;
test('règle 9 : un montant dans le motif d\'une règle est refusé', () => { assert.equal(refus('^PRLV EAU'), 0); assert.equal(refus('^PRLV EAU 12,50'), 1); }); // inventé
test('règle 9 : une date dans le motif d\'une règle est refusée', () => { assert.equal(refus('^PRLV EAU 12/03/31'), 1); });

test('règle 6 : une valeur sans page ni rang ni position dans un document n\'est jamais rangée', () => {
  const f = { type: 'essai', sha: 'a'.repeat(64), version: 'essai-v1' };
  assert.ok(cleFait({ ...f, page: 1, rang: 2 }));
  assert.throws(() => cleFait(f));
});

test('règle 13 : nuits déclarées en direct, à prouver : comptées, sauf une nuit déjà prise par une plateforme', () => {
  const direct = { 2031: [{ arrivee: '2031-05-01', depart: '2031-05-05', raison: 'essai' }] };
  assert.equal(nuitsDirectes(direct, 2031, []), 4);
  assert.equal(nuitsDirectes(direct, 2031, [{ arrivee: '2031-05-03', depart: '2031-05-07', etat: 'ok' }]), 2);
});

/** liasse d'une seule charge de 600, payée par la ligne de banque b1 (inventé) @param {any} [o] */
const liasse = (o) => /** @type {any} */ (liasse2033B(/** @type {any} */ ({ an: 2031, regles: JSON.parse(lire('config/liasse_is.json')).resultat, lignes: [{ id: 'b1', bien: 'b' }], pieces: [], acceptes: [],
  fec: [{ cle: 'a', compte: '606000', journal: 'OD', date: '2031-06-30', debit: 60000, credit: 0 }], ecarts: { comptes: [{ compte: '606000', egal: 60000, rapprochees: [{ ligne: 'b1', montant: 60000 }], pieces: [] }], ecarts: [] },
  verdicts: [{ ligne: 'b1', verdict: 'reliee', montant_ocr: false }], juge: { texte: '', fichier: 'plaquette.pdf', sha256: 'f'.repeat(64) }, ...o })));
const charge = (/** @type {any} */ o) => liasse(o).cases.find((/** @type {any} */ x) => x.case === '242');
const SANS_PIECE = { verdicts: [{ ligne: 'b1', verdict: 'a-trouver', montant_ocr: false }] };

test('règle 4 : banque et pièce reliées : prouvé ; la même ligne de banque sans pièce reliée : rien de prouvé', () => {
  assert.equal(charge({}).prouve_centimes, 60000);
  assert.equal(charge(SANS_PIECE).prouve_centimes, 0);
});

test('règle 6 : ligne sans pièce : raison et montant dits, hors du total prouvé', () => {
  const c = charge(SANS_PIECE);
  assert.deepEqual(c.causes.map((/** @type {any} */ x) => [x.statut, x.montant]), [['a-prouver', 60000]]);
  assert.match(c.causes[0].cause, /sans pièce reliée/);
  assert.equal(c.prouve_centimes, 0);
});

test('règle 7 : la liasse comparée dit contre quel fichier, et si l\'accusé de dépôt a été lu', () => {
  const juge = { texte: '', fichier: 'plaquette.pdf', sha256: 'f'.repeat(64) };
  assert.equal(liasse({}).juge.fichier, 'plaquette.pdf');
  assert.match(liasse({}).juge.depot, /à vérifier/);
  assert.match(liasse({ juge: { ...juge, accuse: 'accusé fictif' } }).juge.depot, /accusé de dépôt lu/);
});

test('règle 10 : la TVA déductible est celle lue sur la facture, même quand elle n\'est pas le cinquième du hors taxe', () => {
  const r = calculerCa3(/** @type {any} */ ({ an: 2031, lignes: [{ id: 'l1', compte: 'c', date: '2031-02-03', montant: -10000, famille: 2, statut: 'reliee', preuve: 'k1', regle: 'r2' }], ventes: [], factures: [{ cle: 'k1', tva: 1234, ht: 8766, avoir: false }],
    societe: { ventes: { exigibilite: 'encaissements', exigibiliteSource: 'essai' }, tva: { periodiciteLue: {} }, fec: { premierExercice: 2032 } }, tvaCfg: { collectee: [12], deductible: [2], bloquentCollectee: [10], bloquentDeductible: [6], source: 'essai' }, horsSuivi: [], relevesComplet: true }));
  assert.equal(r.trimestres[0].cases.deductible.valeur, 1234);
});
