// Lot fait-lu-1 : outil noter_fait_lu (fait lu sur une pièce par deux agents séparés). Noms, montants et dates inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noterFaitLu } from '../api/_compta_fait_lu.js';
import { controlerLectureCitee, dateImprimee, montantImprime, phraseDansTexte } from '../compta/faits/fait-lu.js';
import { fusionnerLectures } from '../compta/faits/fait-enregistre.js';
import { clePiece } from '../api/_verite.js';
import { CLE_TEXTE } from '../api/_compta_base.js';
import { OUTILS } from '../api/_outils_notes.js';

const SHA = 'a'.repeat(64), ID = 'fichier-invente', MAINTENANT = new Date('2031-06-01T12:00:00Z');
const c = (/** @type {string} */ champ, /** @type {string} */ phrase, /** @type {string} */ imprime = '', page = 2) => ({ champ, page, phrase, ...(imprime ? { imprime } : {}) });
const MODELES = /** @type {Record<string, any>} */ ({
  plaquette: { exercice: 2030, valeurs: { denomination: 'SARL ENT Conseil', du: '2030-01-01', au: '2030-12-31', resultat_net: 1234500, total_actif_net: 5000000, total_passif: 5000000 },
    citations: [c('denomination', 'SARL ENT CONSEIL'), c('du', 'Exercice du 01/01/2030 au 31/12/2030', '01/01/2030'), c('au', 'Exercice du 01/01/2030 au 31/12/2030', '31/12/2030'),
      c('resultat_net', 'Résultat de l’exercice | 12 345 | 9 876', '12 345'), c('total_actif_net', 'TOTAL ACTIF 50 000', '50 000'), c('total_passif', 'TOTAL PASSIF 50 000', '50 000')] },
  'pv-approbation': { exercice: 2030, valeurs: { denomination: 'ENT Conseil', siren: '123 456 789', exercice_au: '2030-12-31', resultat_net: 1234500, date_decision: '2031-05-23', decision: 'approuve' },
    citations: [c('denomination', 'ENT CONSEIL, SARL'), c('siren', 'RCS Paris 123 456 789', '123 456 789'), c('exercice_au', 'comptes de l’exercice clos le 31 décembre 2030', '31 décembre 2030'), c('resultat_net', 'faisant ressortir un bénéfice de 12 345,00 €', '12 345,00'), // inventé
      c('date_decision', 'Décisions de l’associé unique du 23 mai 2031', '23 mai 2031'), c('decision', 'L’associé unique approuve les comptes')] },
  'recu-don': { exercice: 2030, valeurs: { organisme: 'Association Essai', donateur: 'ENT Conseil', montant: 100000, date_versement: '2030-12-03', mode: 'cheque', articles: ['200', '238 bis'], signe: true },
    citations: [c('organisme', 'Association Essai'), c('donateur', 'ENT CONSEIL'), c('montant', 'la somme de 1 000 euros', '1 000'), c('date_versement', 'Date du versement ou du don : 03/12/2030', '03/12/2030'), c('mode', 'Mode de versement : chèque'), c('articles', 'articles 200, 238 bis du code général des impôts'), c('signe', 'signature et cachet vus')] },
});
/** @param {string} sorte @param {string} agent @param {(l: any) => void} [change] */
function lec(sorte, agent, change) {
  const m = structuredClone(MODELES[sorte]);
  const l = { sorte, entite: 'ENT', fichier: { id: ID, nom: 'invente.pdf', empreinte: SHA }, page: 2, lu_par: { agent, date: '2031-05-30T10:00:00Z' }, ...m };
  if (change) change(l);
  return l;
}
const deux = (/** @type {string} */ s, /** @type {any} */ f = undefined) => ({ a: lec(s, 'un', f), b: lec(s, 'deux', f) });
/** change une valeur et sa phrase */
const autre = (/** @type {string} */ k, /** @type {any} */ v, /** @type {string} */ phrase, /** @type {string} */ imprime = '') => (/** @type {any} */ l) => { l.valeurs[k] = v; l.citations = [...l.citations.filter((/** @type {any} */ x) => x.champ !== k), c(k, phrase, imprime)]; };
function monde(/** @type {any} */ plus = {}) {
  const m = new Map(/** @type {[string, any][]} */ ([[clePiece(SHA), { fichiers: { [ID]: {} } }]]));
  if (plus.texte !== undefined) m.set(CLE_TEXTE + SHA, { origine: 'texte', complet: plus.complet !== false, texte: plus.texte, ...plus.enr });
  let portes = 0;
  const base = { inserer: async (/** @type {[string, any][]} */ p) => { const n = new Set(); for (const [k, v] of p) if (!m.has(k)) { m.set(k, structuredClone(v)); n.add(k); } return n; }, lire: async (/** @type {string[]} */ ks) => new Map(ks.filter((k) => m.has(k)).map((k) => [k, structuredClone(m.get(k))])), ...plus.base };
  return { m, portes: () => portes, noter: (/** @type {any} */ q) => /** @type {Promise<any>} */ (noterFaitLu(q, { base, porte: async () => { portes += 1; }, maintenant: MAINTENANT, entites: ['ENT'] })) };
}
const refuse = async (/** @type {any} */ q, /** @type {RegExp} */ r, /** @type {any} */ plus = {}) => { const w = monde(plus), avant = w.m.size, x = await w.noter(q); assert.match(String(x.erreur), r); assert.equal(w.m.size, avant, 'rien rangé'); assert.equal(w.portes(), 0); };
const controle = (/** @type {string} */ s, /** @type {any} */ f, /** @type {string | null} */ t = null) => controlerLectureCitee(lec(s, 'un', f), t).join(' ; ');

test('bilan, procès-verbal et reçu lus à deux : rangés, relus, clé complète ; scan = texte non vérifié ; reste et limite gardés', async () => {
  for (const s of ['plaquette', 'pv-approbation', 'recu-don']) {
    const w = monde(), r = await w.noter(deux(s, (/** @type {any} */ l) => { l.reste_a_prouver = `à prouver (${l.lu_par.agent})`; l.limite = 'limite'; }));
    assert.deepEqual(r, { ok: true, cle: `enregistre:ent:2030:${s}:${SHA}`, texte_verifie: false });
    const f = w.m.get(r.cle);
    assert.deepEqual([f.valeurs, f.lu_par.length, f.reste_a_prouver, f.limite], [MODELES[s].valeurs, 2, 'à prouver (un) | à prouver (deux)', 'limite']);
  }
});

test('même fait renvoyé : déjà rangé, rien réécrit ; valeurs différentes : refus, le premier reste', async () => {
  const w = monde(), { cle } = await w.noter(deux('recu-don')), avant = JSON.stringify([...w.m]);
  assert.deepEqual(await w.noter(deux('recu-don')), { ok: true, cle, deja: true, texte_verifie: false });
  assert.match((await w.noter(deux('recu-don', autre('montant', 110000, 'la somme de 1 100 euros', '1 100')))).erreur, /fait différent est déjà rangé/);
  assert.equal(JSON.stringify([...w.m]), avant);
});

test('deux envois en même temps : un seul écrit, l’autre comparé', async () => {
  const w = monde(), r = await Promise.all([w.noter(deux('recu-don')), w.noter(deux('recu-don', autre('montant', 110000, 'la somme de 1 100 euros', '1 100')))]);
  assert.equal(r.filter((x) => x.ok).length, 1); assert.equal(r.filter((x) => x.erreur).length, 1);
});

test('base muette, écriture non relue ou relue différente : jamais « rangé »', async () => {
  await assert.rejects(monde({ base: { lire: async () => { throw new Error('base saturée'); } } }).noter(deux('recu-don')), /saturée/);
  await assert.rejects(monde({ base: { inserer: async () => { throw new Error('base saturée'); } } }).noter(deux('recu-don')), /saturée/);
  assert.match((await monde({ base: { inserer: async () => new Set() } }).noter(deux('recu-don'))).erreur, /non relue/);
  const w = monde(); w.m.set = function (/** @type {any} */ k, /** @type {any} */ v) { return Map.prototype.set.call(this, k, k.startsWith('enregistre:') ? { ...v, page: 9 } : v); };
  assert.match((await w.noter(deux('recu-don'))).erreur, /relue différente/);
});

test('phrase contre le texte rangé : espaces, accents, retours à la ligne ignorés ; absente ou collée à un chiffre = refus ; texte incomplet = non vérifié', async () => {
  const texte = MODELES['recu-don'].citations.map((/** @type {any} */ x) => x.phrase.toUpperCase().replace(/ /g, x.champ === 'montant' ? ' ' : '\n  ')).join('\n').normalize('NFD');
  assert.equal((await monde({ texte }).noter(deux('recu-don'))).texte_verifie, true);
  await refuse(deux('recu-don'), /« montant » : phrase citée absente du texte/, { texte: texte.replace('1 000', '7 000') });
  assert.equal((await monde({ texte: 'autre', complet: false }).noter(deux('recu-don'))).texte_verifie, false);
  assert.deepEqual([phraseDansTexte('1 000 euros', 'la somme de 21 000 euros'), phraseDansTexte('perte 1 000', 'perte 1 000 000'), phraseDansTexte('total 1 000', 'total 1   000'), phraseDansTexte('1 000', 'perte -1 000', true), phraseDansTexte('1 000', '(1 000)', true), phraseDansTexte('Résultat | 12 | 9', 'RESULTAT   12      9')], [false, false, false, false, false, true]);
});

test('empreinte jamais lue, lue pour un autre fichier, entité inconnue, même agent, lectures différentes, sorte piégée : refus propre', async () => {
  const w = monde(); w.m.delete(clePiece(SHA));
  assert.match((await w.noter(deux('recu-don'))).erreur, /ne vient pas d'une lecture/);
  for (const id of ['autre', 'constructor']) await refuse(deux('recu-don', (/** @type {any} */ l) => { l.fichier.id = id; }), /ne vient pas d'une lecture/);
  await refuse(deux('recu-don', (/** @type {any} */ l) => { l.entite = 'AUTRE'; }), /entité inconnue/);
  await refuse({ a: lec('recu-don', 'Agent-un'), b: lec('recu-don', 'agent un') }, /deux agents distincts/);
  await refuse({ a: lec('recu-don', 'un'), b: lec('recu-don', 'deux', autre('montant', 110000, 'la somme de 1 100 euros', '1 100')) }, /lectures différentes : montant/);
  await refuse({ a: lec('recu-don', 'un'), b: lec('recu-don', 'deux', (l) => { l.fichier.id = 'x'; }) }, /identifiant du fichier/);
  for (const s of ['constructor', '__proto__', 'toString', null]) await refuse(deux('recu-don', (/** @type {any} */ l) => { l.sorte = s; }), /sorte inconnue/);
});

test('lecture illisible : refus nommant la lecture et le champ, jamais un plantage', async () => {
  for (const q of [undefined, null, {}, { a: 'x', b: 3 }, { a: [], b: [] }]) await refuse(q, /lecture A/);
  await refuse(deux('recu-don', (/** @type {any} */ l) => { delete l.valeurs.montant; }), /lecture A : .*« montant » absente/);
  await refuse({ a: lec('recu-don', 'un'), b: lec('recu-don', 'deux', (l) => { l.citations.push(null); }) }, /lecture B : citation illisible/);
  await refuse(deux('recu-don', (/** @type {any} */ l) => { l.citations.push(c('constructor', 'x')); }), /sans valeur déclarée/);
  await refuse(deux('recu-don', (/** @type {any} */ l) => { l.citations[2].page = 0; }), /« montant » : page/);
  await refuse(deux('recu-don', (/** @type {any} */ l) => { l.limite = { x: 1 }; }), /« limite »/);
});

test('montants imprimés : euros entiers, centimes, signe, parenthèses ; le reste est illisible', () => {
  /** @type {[any, number | null][]} */ const cas = [['12 345', 1234500], ['12\u202f345,67', 1234567], ['12345,6', null], ['12.345', null], ['12,5 k€', null], ['1 23', null], ['(1 234)', -123400], ['(1 234', null], ['\u22121 234,50', -123450], ['- 12', -1200], ['', null], [null, null], ['0', 0], ['-0', 0]]; // inventés
  for (const [t, v] of cas) assert.equal(montantImprime(t), v, String(t));
});

test('date du procès-verbal en toutes lettres (« premier juin ») : rangée', async () => {
  const w = monde(), r = await w.noter(deux('pv-approbation', autre('date_decision', '2031-06-01', 'Décisions du premier juin 2031', 'premier juin 2031')));
  assert.equal(w.m.get(r.cle).valeurs.date_decision, '2031-06-01');
});

test('dates imprimées : chiffres ou lettres ; jamais devinées', () => {
  /** @type {[any, string | null][]} */ const cas = [['31/12/2030', '2030-12-31'], ['1er janvier 2030', '2030-01-01'], ['23 JUIN 2030', '2030-06-23'], ['5 août 2030', '2030-08-05'], ['12/31/2030', null], ['31/12/30', null], ['30 février 2030', null], ['3 brumaire 2030', null], ['premier juin 2030', '2030-06-01'], ['premier brumaire 2030', null], [null, null]];
  for (const [t, v] of cas) assert.equal(dateImprimee(t), v, String(t));
});

test('résultat : perte, signe et parenthèses ; « bénéfice ou perte » sans signe refusé ; signe laissé dehors refusé', () => {
  const r = (/** @type {number} */ v, /** @type {string} */ p, /** @type {string} */ i) => controle('pv-approbation', autre('resultat_net', v, p, i));
  assert.equal(r(-50000, 'soit une perte de 500 €', '500'), '');
  assert.equal(r(-50000, 'Résultat de l’exercice (500)', '(500)'), '');
  assert.equal(r(-50000, 'Résultat (bénéfice ou perte) \u2212500', '\u2212500'), '');
  assert.match(r(50000, 'soit une perte de 500 €', '500'), /≠ valeur imprimée/);
  assert.match(r(50000, 'Résultat (bénéfice ou perte) 500', '500'), /signe ambigu/);
  for (const p of ['Résultat -500', 'Résultat \u2013 500', 'Résultat (500)', 'Résultat 500-']) assert.match(r(50000, p, '500'), /laissé hors/, p);
  assert.match(r(-50000, 'bénéfice de -500', '-500'), /contradictoire/);
});

test('valeur imprimée : nombre entier de la phrase, jamais un morceau ; milliers et pourcentages refusés', () => {
  const r = (/** @type {number} */ v, /** @type {string} */ p, /** @type {string} */ i) => controle('recu-don', autre('montant', v, p, i));
  for (const [p, i] of [['somme 21 000', '1 000'], ['somme 1 000 000', '1 000'], ['somme 1 000,50', '1 000'], ['somme 12 345 | 1 000 500', '1 000']]) assert.match(r(100000, p, i), /morceau/, p); // inventé
  assert.match(r(100000, 'somme versée', '1 000'), /absente de la phrase/);
  assert.match(r(100000, 'somme', ''), /absente de la phrase/);
  for (const p of ['somme 12 k€', 'somme 12 milliers', 'somme (en milliers) 12', 'somme 12 %']) assert.match(r(1200, p, '12'), /milliers/, p);
  assert.match(r(110000, 'somme 1 000', '1 000'), /≠ valeur imprimée/);
  assert.match(r(-100000, 'somme -1 000', '-1 000'), /négatif inattendu/);
});

test('phrase à deux colonnes : la valeur désignée est rangée et marquée « plusieurs montants »', async () => {
  const w = monde(), r = await w.noter(deux('plaquette')), f = w.m.get(r.cle);
  assert.deepEqual(f.citations.filter((/** @type {any} */ x) => x.plusieurs_montants).map((/** @type {any} */ x) => x.champ), ['resultat_net', 'resultat_net']);
});

test('décision : seule une phrase affirmative vaut approbation', () => {
  const r = (/** @type {string} */ p) => controle('pv-approbation', autre('decision', 'approuve', p));
  for (const p of ['L’assemblée approuve les comptes', 'Les associés approuvent les comptes']) assert.equal(r(p), '');
  for (const p of ['n’approuve pas les comptes', 'n\'a pas approuvé les comptes', 'rejette les comptes', 'Ordre du jour : approuve les comptes', 'Projet : approuve les comptes', 'Approbation des comptes', 'si l’assemblée approuve']) assert.match(r(p), /non affirmée/, p);
});

test('exercice, équilibre du bilan, nom de la société, champ non prévu, phrase d’une autre ligne : refus', () => {
  assert.match(controle('plaquette', (/** @type {any} */ l) => { l.exercice = 2029; }), /exercice demandé/);
  assert.match(controle('plaquette', autre('total_passif', 5000100, 'TOTAL PASSIF 50 001', '50 001')), /total actif net ≠ total passif/);
  assert.match(controle('plaquette', autre('denomination', 'Autre SARL', 'AUTRE SARL')), /≠ entité/);
  assert.match(controle('plaquette', autre('denomination', 'Presentation SARL', 'PRESENTATION SARL')), /≠ entité/);
  assert.match(controle('recu-don', autre('donateur', 'Autre SARL', 'AUTRE SARL')), /≠ entité/);
  assert.match(controle('recu-don', autre('constructor', 1, 'x')), /« constructor » non prévu/);
  assert.match(controle('plaquette', autre('resultat_net', 1234500, 'Chiffre d’affaires 12 345', '12 345')), /ne nomme pas/);
  assert.match(controle('plaquette', autre('resultat_net', 1234500, 'Résultat d’exploitation 12 345', '12 345')), /autre valeur/);
  assert.match(controle('pv-approbation', autre('date_decision', '2031-05-01', 'Décision : convocation du 01/05/2031', '01/05/2031')), /autre valeur/);
  assert.match(controle('recu-don', (/** @type {any} */ l) => { l.citations.push(c('montant', 'la somme de 9 000 euros', '9 000')); }), /« montant » : valeur déclarée ≠/, 'toutes les phrases d’un champ');
  assert.match(controle('recu-don', autre('mode', 'constructor', 'chèque')), /mode/);
  assert.match(controle('recu-don', autre('articles', ['238'], 'article 238 bis')), /article/);
});

test('SIREN : espaces ignorés, numéro différent refusé', async () => {
  assert.equal((await monde().noter({ a: lec('pv-approbation', 'un'), b: lec('pv-approbation', 'deux', (l) => { l.valeurs.siren = '123456789'; }) })).ok, true);
  const d = fusionnerLectures(lec('pv-approbation', 'un'), lec('pv-approbation', 'deux', (l) => { l.valeurs.siren = '987654321'; }), MAINTENANT);
  assert.equal(d.ok, false);
});

test('outil déclaré : deux lectures exigées, une lecture vide donne une erreur dite', async () => {
  const o = /** @type {any} */ (OUTILS.find((x) => x.name === 'noter_fait_lu'));
  assert.deepEqual([o.inputSchema.required, o.annotations.readOnlyHint], [['a', 'b'], false]);
  assert.match((await o.run({})).erreur, /rien rangé/);
});

test('relecture (GRAVE) : « | » ne coupe pas un nombre ; signe dit autrement ; approbation des comptes seulement ; case, numéro et reçu non signé', () => {
  const pv = (/** @type {any[]} */ ...x) => controle('pv-approbation', autre(x[0], x[1], x[2], x[3])), don = (/** @type {any[]} */ ...x) => controle('recu-don', autre(x[0], x[1], x[2], x[3]));
  assert.equal(phraseDansTexte('bénéfice de 2 | 12 345', 'bénéfice de 212 345', true), false);
  assert.equal(phraseDansTexte('note 2 | 12 345', 'note 2      12 345', true), true);
  for (const p of ['Résultat - | 12 345', 'Résultat -\n12 345', 'Résultat -  12 345', 'Résultat < 12 345 >', 'Résultat (  12 345)', 'résultat négatif de 12 345', 'résultat de moins 12 345']) assert.notEqual(pv('resultat_net', 1234500, p, '12 345'), '', p);
  assert.equal(pv('resultat_net', -1234500, 'résultat négatif de 12 345', '12 345'), '');
  for (const p of ['Résultat brut 12 345', 'Résultat de l’exercice précédent 12 345']) assert.match(pv('resultat_net', 1234500, p, '12 345'), /autre valeur/, p);
  for (const p of ['approuve les conventions', 'approuve les conventions mais rejette les comptes', 'approuve-t-elle les comptes ?', 'propose que l’assemblée approuve les comptes', 'Les comptes ne sont pas approuvés']) assert.match(pv('decision', 'approuve', p), /non affirmée/, p);
  for (const p of ['Les comptes sont approuvés', 'Les comptes de l’exercice clos le 31 décembre 2030 sont approuvés', 'approuve dans leur ensemble les comptes annuels', 'approuve l’inventaire et les comptes, résultat non distribué']) assert.equal(pv('decision', 'approuve', p), '', p);
  for (const p of ['reçu non signé', 'signature absente', 'Association']) assert.match(don('signe', true, p), /signature/, p);
  assert.match(don('mode', 'cheque', '☐ Chèque ☒ Virement'), /plusieurs modes/);
  assert.match(don('montant', 203000, 'Reçu n° 2030', '2030'), /ne nomme pas/);
  assert.match(don('montant', 203000, 'Reçu n° 2030, somme de 50 euros', '2030'), /numéro/);
  assert.equal(don('montant', 100000, 'Montant : 1 000,00 EUR', '1 000,00 EUR'), ''); // inventé
});

test('relecture : phrases courantes entre parenthèses ou suivies d’un tiret, retrouvées dans le texte', () => {
  for (const [p, t, m] of /** @type {[string, string, boolean][]} */ ([['clos le 31/12/2030', '(clos le 31/12/2030)', false], ['31/12/2030', '(31/12/2030) - x', false], ['bénéfice de 12 345', '(bénéfice de 12 345)', true], ['SIREN 123 456 789', '(SIREN 123 456 789)', false], ['bénéfice de 12 345', 'bénéfice de 12 345 - reporté', true]])) assert.equal(phraseDansTexte(p, t, m), true, t);
  assert.equal(phraseDansTexte('bénéfice de 12 345', 'bénéfice de 12 345-', true), false);
  assert.equal(controle('pv-approbation', autre('resultat_net', 1234500, '(bénéfice de 12 345)', '12 345')), '');
});

test('même fait renvoyé avec un nom ou un SIREN écrit autrement, lecteurs inversés : déjà rangé ; citation sans nom de champ : refus propre', async () => {
  const w = monde(), sans = (/** @type {any} */ l) => { l.valeurs.siren = '123456789'; l.valeurs.denomination = 'ent conseil'; };
  await w.noter({ a: lec('pv-approbation', 'un'), b: lec('pv-approbation', 'deux', sans) });
  assert.equal((await w.noter({ a: lec('pv-approbation', 'deux', sans), b: lec('pv-approbation', 'un') })).deja, true);
  await refuse(deux('recu-don', (/** @type {any} */ l) => { l.citations.push({ champ: { toString: 1 } }); }), /citation illisible/);
});

test('2e relecture (GRAVE) : texte de PDF à un seul espace : colonnes sûres retrouvées ; colonnes douteuses = rangé « texte non vérifié », jamais vérifié', async () => {
  const t = 'Total general 60 000 10 000 50 000'; // inventé
  assert.equal(phraseDansTexte('Total général 60 000 | 10 000 | 50 000', t, true), true);
  assert.equal(phraseDansTexte('Total 1 000,50 | 100,00', 'total 1 000,50 100,00', true), true); // inventé
  assert.deepEqual([false, true].map((large) => phraseDansTexte('Résultat 12 345 | 987', 'resultat 12 345 987', true, large)), [false, true]);
  assert.equal(phraseDansTexte('bénéfice de 2 | 12 345', 'bénéfice de 212 345', true, true), false);
  const phrases = (/** @type {string} */ r) => MODELES.plaquette.citations.map((/** @type {any} */ x) => (x.champ === 'resultat_net' ? r : x.phrase)).join(' ');
  const lire = async (/** @type {string} */ p, /** @type {string} */ r) => (await monde({ texte: phrases(r) }).noter(deux('plaquette', autre('resultat_net', 1234500, p, '12 345')))).texte_verifie;
  assert.equal(await lire('Résultat de l’exercice 12 345 | 9 876', 'Résultat de l’exercice 12 345 9 876'), true);
  assert.equal(await lire('Résultat de l’exercice 12 345 | 987', 'Résultat de l’exercice 12 345 987'), false);
});

test('2e relecture : tournures courantes d’approbation, résultat affecté, signature vide, moins après le nombre', () => {
  const pv = (/** @type {string} */ p) => controle('pv-approbation', autre('decision', 'approuve', p));
  for (const p of ['approuve, tels qu’ils ont été présentés, les comptes annuels', 'approuve les opérations et les comptes', 'L’assemblée, sur proposition du gérant, approuve les comptes', 'Sur proposition du gérant, l’associé approuve les comptes']) assert.equal(pv(p), '', p);
  for (const p of ['n’a pas, à la majorité requise, approuvé les comptes', 'approuve les comptes, résolution non adoptée', 'approuve, après avoir rejeté le rapport, les comptes']) assert.match(pv(p), /non affirmée/, p);
  const r = (/** @type {string} */ p) => controle('pv-approbation', autre('resultat_net', 1234500, p, '12 345'));
  assert.equal(r('le bénéfice de 12 345 euros, au compte report à nouveau'), '');
  assert.match(r('bénéfice porté en report à nouveau : 12 345'), /autre valeur/);
  assert.match(controle('recu-don', autre('signe', true, 'Date et signature')), /signature/);
  assert.equal(controle('recu-don', autre('signe', true, 'Signature manuscrite')), '');
  assert.equal(phraseDansTexte('Résultat 12 345', 'résultat 12 345   -', true), false);
});

test('lot fait-lu-2 : texte reconnu sur un scan, d’origine inconnue, mêlé ou coupé = comme absent : rangé, jamais vérifié ; vrai texte toujours comparé', async () => {
  const bon = MODELES['recu-don'].citations.map((/** @type {any} */ x) => x.phrase).join('\n');
  assert.equal((await monde({ texte: bon }).noter(deux('recu-don'))).texte_verifie, true);
  for (const [nom, plus] of /** @type {[string, any][]} */ ([
    ['scan, phrases absentes', { texte: 'texte mal reconnu', enr: { origine: 'ocr' } }], ['scan, phrases présentes par chance', { texte: bon, enr: { origine: 'ocr' } }],
    ['origine absente', { texte: bon, enr: { origine: undefined } }], ['origine inconnue', { texte: bon, enr: { origine: 'autre' } }],
    ['mêlé', { texte: `${bon}\n\n=== Lu par OCR ===\nreste` }], ['coupé', { texte: 'début', enr: { tronque: true } }]])) {
    const r = await monde(plus).noter(deux('recu-don'));
    assert.deepEqual([r.ok, r.texte_verifie], [true, false], nom);
  }
  await refuse(deux('recu-don'), /absente du texte/, { texte: 'autre' });
  await refuse(deux('recu-don', autre('montant', 200000, 'la somme de 1 000 euros', '1 000')), /valeur déclarée/, { texte: 'x', enr: { origine: 'ocr' } });
  await refuse({ a: lec('recu-don', 'un'), b: lec('recu-don', 'deux', autre('montant', 200000, 'la somme de 2 000 euros', '2 000')) }, /./, { texte: 'x', enr: { origine: 'ocr' } });
});
