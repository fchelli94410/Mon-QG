// Lot valider-lecture-2 (28/12/2026, fiche docs/lancements/LOT-valider-lecture-2.json) : lecture de l'écran « Valider l'année », états « des
// points bloquent » et « validée ». Un essai au moins par cas et par panne de la fiche. Données et montants (en centimes) tous inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GROUPES, lectureValider, papiersDe, VERSION_VALIDER } from '../compta/preuves/valider-annee.js';
import { opValider } from '../api/_compta_valider.js';
import { grandLivre, grandLivreEntite } from '../compta/faits/grand-livre.js';
import { jugerJournal } from '../compta/preuves/journal-validable.js';
import { validerJournalLmnp } from '../compta/preuves/journal-fige-lmnp.js';
import { cleValidation, empreinteEcritures, VERSION_GEL } from '../compta/preuves/journal-fige.js';
import { CLES, CLE_DECISIONS, sourcesComparees } from '../api/_compta_journal_lmnp.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';
import { verdictsDuJeu } from '../compta/faits/classement-verdicts.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { BIENS_LMNP } from '../compta/preuves/config-lmnp.js';
import { rangerRecherche } from '../api/_compta_recherche.js';
import { depotMemoire } from '../api/_pieces.js';
import { guard, setLectureCookie } from '../api/_lib.js';
import { AN, MAJ, journalLmnp, jeuSociete } from './aide-calcul/grand-livre-journaux.mjs';

const lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const copie = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const CALCUL = 'c'.repeat(64), APRES = new Date('2032-02-05T09:00:00Z');
const PAP = 'papier attendu', HORS = 'opérations sur des comptes non suivis : non vues, à prouver';
const R = (/** @type {string} */ vu, nombre = 1, o = {}) => ({ ou: 'journal', champ: '.x', exige: 'exigé inventé', vu, nombre, ...o });
const JUG = (/** @type {any[]} */ raisons, /** @type {any[]} */ par_raison = []) => ({ validable: false, pret: false, raisons, en_attente: { nombre: par_raison.reduce((s, x) => s + x.nombre, 0), montant: 0, par_raison } });
const FRAICHE = R('attendu non fourni', 1, { ou: 'général', champ: 'à jour', exige: 'mêmes jeux et mêmes versions du code' });
const GL = grandLivre(journalLmnp(), AN);
const lecture = (/** @type {any} */ o = {}) => lectureValider({ entite: 'LMNP', an: AN, gl: GL, jugement: JUG([FRAICHE]), rechercheLue: true, ...o });
const groupe = (/** @type {any} */ r, /** @type {string} */ id) => r.groupes.find((/** @type {any} */ g) => g.id === id);
const vus = (/** @type {any} */ r) => r.groupes.flatMap((/** @type {any} */ g) => g.raisons);

// ── module ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
test('groupes : chaque raison du jugement dans un groupe et un seul, avec son nombre ; seule la liste fermée attend une réponse', () => {
  const raisons = [FRAICHE, R('compte d\'attente, choix comptable à faire', 7), R('decisions-refusees', 1, { champ: '.journal.raisons[].code' }), R('compte d\'attente, recherche du papier à faire', 4), R('compte d\'attente, référence de la ligne en face non rangée', 3, { permanent: true }), R('liasse-perimee')];
  const r = lecture({ jugement: JUG(raisons) });
  assert.deepEqual([r.etat, r.version, r.entite, r.an], ['bloque', VERSION_VALIDER, 'LMNP', AN]);
  assert.deepEqual(r.groupes.map((/** @type {any} */ g) => [g.id, g.titre, g.points]), [['reponse', 'Réponse attendue', 2], ['appli', 'L’appli s’en occupe', 4]]);
  assert.deepEqual(groupe(r, 'reponse').raisons.map((/** @type {any} */ x) => [x.texte, x.nombre]), [['À trancher au compte d’attente', 7], ['Un choix enregistré est refusé', null]], 'le code vaut un : jamais dit comme un nombre de choix');
  assert.deepEqual(vus(r).map((/** @type {any} */ x) => x.vu).sort(), raisons.map((x) => x.vu).sort());
  assert.deepEqual(GROUPES.map((g) => g.id), ['reponse', 'appli']);
});

test('raison sans phrase connue : montrée telle quelle, où, champ, exigé, vu', () => {
  const x = R('code-tout-neuf', 5, { champ: '.journal.neuf' }), r = lecture({ jugement: JUG([FRAICHE, x]) }), y = groupe(r, 'appli').raisons.find((/** @type {any} */ z) => z.vu === 'code-tout-neuf');
  assert.deepEqual([y.texte, y.ou, y.champ, y.exige, y.vu, y.nombre], ['exigé inventé : code-tout-neuf', 'journal', '.journal.neuf', 'exigé inventé', 'code-tout-neuf', 5]);
});

test('nombre propre : rendu même quand il vaut un ; tu seulement pour un code', () => {
  const r = lecture({ jugement: JUG([FRAICHE, R('a-prouver', 1, { champ: '.ecritures[].lignes[].statut' }), R('liasse-perimee', 1, { champ: '.journal.raisons[].code' })]) });
  assert.deepEqual(groupe(r, 'appli').raisons.slice(1).map((/** @type {any} */ x) => x.nombre), [1, null]);
});

test('points d\'un groupe = nombre de raisons, jamais une somme de lignes ; le mot « lignes » absent des phrases', () => {
  const r = lecture({ jugement: JUG([FRAICHE, R('compte d\'attente, choix comptable à faire', 12), R('lignes-a-prouver', 40)]) });
  assert.deepEqual(r.groupes.map((/** @type {any} */ g) => g.points), [1, 2]);
  assert.doesNotMatch(r.groupes.map((/** @type {any} */ g) => g.titre + g.sous + g.raisons.map((/** @type {any} */ x) => x.texte).join()).join(), /\blignes\b/);
});

test('papiers attendus : mesurés recopiés avec leur total ; non mesurés à part, sans montant ; jamais en_attente.nombre', () => {
  const j = JUG([FRAICHE], [{ vu: PAP, nombre: 3, montant: 4500 }, { vu: 'papier attendu, montant non vérifié sur la pièce (lu par OCR ou non lu), à confirmer', nombre: 2, montant: 500 }, { vu: HORS, nombre: 1, montant: 0, mesure: false }]); // inventé
  const p = papiersDe(j, true);
  assert.deepEqual([p.mesure, p.nombre, p.montant, p.motifs.length], ['mesure', 5, 5000, 2]);
  assert.deepEqual(p.non_mesures, [{ vu: HORS, nombre: 1, dit: 'montant non mesuré' }]);
  assert.equal(j.en_attente.nombre, 6);
  assert.equal(p.phrase, 'Somme des montants, sans signe, hors motifs non mesurés. Ne bloque pas.');
  assert.deepEqual(papiersDe(JUG([FRAICHE]), true), { mesure: 'mesure', nombre: 0, montant: 0, motifs: [], non_mesures: [], phrase: 'Somme des montants, sans signe. Ne bloque pas.' });
  assert.ok(!JSON.stringify(papiersDe({ ...j, en_attente: { ...j.en_attente, lignes: [{ empreintes: ['a'.repeat(64)] }] } }, true)).includes('aaaa'), 'lignes nommées par empreinte : pas rendues');
});

test('papiers attendus incomplets : recherche non lue = « non mesuré », jamais 0 ; « lignes-a-prouver » encore là = « au moins »', () => {
  const j = JUG([FRAICHE, R('lignes-a-prouver')], [{ vu: PAP, nombre: 3, montant: 4500 }]); // inventé
  const a = papiersDe(j, true);
  assert.deepEqual([a.mesure, a.nombre, a.montant], ['au-moins', 3, 4500]); assert.match(a.phrase, /^Au moins : d’autres lignes restent à prouver\./);
  const n = papiersDe(JUG([FRAICHE], [{ vu: HORS, nombre: 1, montant: 0, mesure: false }]), false);
  assert.deepEqual([n.mesure, n.nombre, n.montant, n.phrase, n.non_mesures.length], ['non-mesure', null, null, 'Pas mesuré.', 1]);
});

test('périmé : une seule raison, ni autre raison, ni ligne, ni papier, ni montant', () => {
  const r = lecture({ perime: true, jugement: JUG([R('lignes-a-prouver', 9)], [{ vu: PAP, nombre: 3, montant: 4500 }]) }); // inventé
  assert.deepEqual([r.etat, r.lignes, r.papiers, r.groupes.map((/** @type {any} */ g) => g.points)], ['bloque', null, null, [0, 1]]);
  assert.equal(vus(r)[0].texte, 'Le journal est à recalculer');
  assert.doesNotMatch(JSON.stringify(r), /4500|"montant":\d/);
});

test('jugement sans aucune raison : le module ajoute la fraîcheur, jamais « prêt »', () => {
  for (const j of [{ ...JUG([]), validable: true }, { ...JUG([], [{ vu: PAP, nombre: 1, montant: 100 }]), pret: true }]) { // inventé
    const r = lecture({ jugement: j });
    assert.deepEqual([r.etat, vus(r).map((/** @type {any} */ x) => x.texte)], ['bloque', ['Fraîcheur du journal pas entièrement contrôlée']]);
  }
});

test('barre : à prouver, reprises, prouvées selon le journal ; somme = lignes ; statut inconnu ou somme fausse = rien', () => {
  const r = lecture(), l = r.lignes, toutes = GL.comptes.flatMap((/** @type {any} */ c) => c.lignes);
  assert.deepEqual([l.total, l.a_prouver, l.reprises + l.prouvees + l.a_prouver], [GL.lignes, GL.a_prouver, GL.lignes]);
  assert.equal(l.reprises, toutes.filter((/** @type {any} */ x) => x.origine === 'à-nouveau' && x.statut === 'prouvé').length); assert.ok(l.reprises > 0);
  assert.equal(l.phrase, 'Lignes que le journal compte prouvées'); assert.doesNotMatch(JSON.stringify(l), /papier|paiement|pièce|relevé/);
  const faux = copie(GL); faux.comptes[0].lignes[0].statut = 'autre'; assert.equal(lecture({ gl: faux }).lignes, null);
  assert.equal(lecture({ gl: { ...GL, a_prouver: GL.a_prouver + 1 } }).lignes, null);
});

const CFGS = { comptes: { ZED: '512010' }, journaux: { ZED: { code: 'BQ1', lib: 'Banque inventée' } } };
test('société : lignes reprises de N-1 comptées à part, jamais prouvées ; aucun papier attendu : zéro mesuré (lot valider-societe-2)', () => {
  const v = jeuSociete(), g = grandLivreEntite({ cle: cleJeu('journal-zeta', AN, v), valeur: v, le: MAJ }, AN, 'ZETA', { cfg: CFGS, gel: { etat: 'absente' } });
  assert.equal(g.code, null);
  const r = lecture({ entite: 'ZETA', gl: g, rechercheLue: false });
  assert.deepEqual([r.lignes.reprises, r.papiers.mesure, r.papiers.nombre], [3, 'mesure', 0]);
  assert.equal(r.lignes.prouvees, g.lignes - g.a_prouver - 3);
});

// ── adresse op=valider-annee, location meublée ──────────────────────────────────────────────────────────────────────────────────
/** base en mémoire : journal à jour de ses sources comparées */
async function monde(/** @type {(x: any) => void} */ change = () => {}) {
  const depot = depotMemoire([]), cfgClassement = lireJson('config/classement.json'), cfg = lireJson('config/journal-entites.json').lmnp;
  const x = /** @type {any} */ ({ banque: { maj: MAJ, lignes: [{ id: 'r|1', libelle: 'LOYER' }] }, liens: { maj: MAJ }, bruts: { version: VERSION_VERDICTS, maj: MAJ, banque_maj: MAJ, verdicts: [] }, liasse: { maj: MAJ }, choix: null, cl: { cle: 'k1', valeur: { lignes: [] } }, releves: { cle: 'k2', valeur: {} },
    cases: { an: AN, calcul: CALCUL, liasse_maj: MAJ }, comp: { an: AN, calcul: CALCUL, erreur: 'fec-absent' }, recherche: null, fiche: null, controle: null });
  const verdicts = verdictsDuJeu(x.bruts, MAJ, MAJ);
  x.v = { ...journalLmnp(), calcul: CALCUL }; x.v.sources = copie({ ...sourcesComparees({ cl: x.cl, verdicts, choix: null, libelles: { 'r|1': 'LOYER' }, cfgClassement, cfg, biensConnus: BIENS_LMNP }), releves: 'k2' });
  const st = stockageMemoire(), base = creerFaits(st);
  await change(Object.assign(x, { st }));
  for (const [c, y] of [[CLES(AN)[0], x.v], [CLES(AN)[1], x.comp], [CLES(AN)[2], x.cases], [CLE_DECISIONS(AN), x.choix], [`recherche-papier:${AN}`, x.recherche], [`base-journal-controle:${AN}`, x.controle], [`base-liasse:${AN}`, x.liasse], [`base-banque:${AN}`, x.banque], [`base-liens:${AN}`, x.liens], [`base-verdicts:${AN}`, x.bruts]]) if (y) await depot.etatEcrire(c, y);
  const faits = { ...base, jeuActif: async (/** @type {string} */ id) => (id === 'classement' ? x.cl : id === 'releves' ? x.releves : null) };
  return { depot, faits, x, appel: (q = `&e=lmnp&an=${AN}`, o = {}) => appel(q, { depot, faits, ...o }) };
}
async function appel(/** @type {string} */ q, /** @type {any} */ { method = 'GET', maintenant = APRES, ...o } = {}) {
  /** @type {any} */ const r = { dit: [] }, avant = [console.log, console.warn];
  console.log = console.warn = (...a) => { r.dit.push(a.join(' ')); };
  try { await opValider({ url: `/api/home?op=valider-annee${q}`, method, headers: {} }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r.s = s; r.c = copie(c); }, guard: () => true, maintenant, ...o }); } finally { [console.log, console.warn] = avant; }
  return r;
}
const SANS_MONTANT = /"(?:debit|credit|solde|montant)":-?[1-9]/;

test('adresse : journal réglé par ses raisons ; mêmes raisons que jugerJournal, mêmes lignes que le grand livre ; fraîcheur dite ; rien d\'écrit, rien de privé', async () => {
  const m = await monde(), ecrits = /** @type {string[]} */ ([]);
  for (const k of ['etatEcrire', 'etatEcrireSi', 'etatEcrirePlusieurs']) if (/** @type {any} */ (m.depot)[k]) /** @type {any} */ (m.depot)[k] = async () => { ecrits.push(k); };
  m.faits.ajouter = async () => { ecrits.push('ajouter'); return { ecrites: 0, deja: 0 }; };
  const r = await m.appel(), j = jugerJournal({ entite: 'LMNP', an: AN, jour: '2032-02-05', a_jour: /** @type {any} */ (undefined), journal: m.x.v, comparaison: m.x.comp, recherche: null });
  assert.equal(r.s, 200); assert.equal(r.c.etat, 'bloque'); assert.equal(r.c.maj, MAJ);
  const cle = (/** @type {any} */ x) => JSON.stringify([x.ou, x.champ, x.exige, x.vu]), nombre = (/** @type {any} */ x) => (x.nombre === 1 && x.champ.endsWith('raisons[].code') ? null : x.nombre);
  assert.deepEqual(vus(r.c).map((/** @type {any} */ x) => cle(x) + x.nombre).sort(), j.raisons.map((/** @type {any} */ x) => cle(x) + nombre(x)).sort());
  assert.ok(vus(r.c).some((/** @type {any} */ x) => x.texte === 'Fraîcheur du journal pas entièrement contrôlée'));
  assert.deepEqual([r.c.lignes.total, r.c.lignes.a_prouver, r.c.papiers.mesure], [GL.lignes, GL.a_prouver, 'non-mesure']);
  assert.deepEqual(ecrits, []);
  assert.doesNotMatch(JSON.stringify(r.c), /LOYER|SOMME|Prêt un|512010|r\|1/);
  assert.deepEqual(r.dit, [`valider-annee LMNP ${AN} bloque ${vus(r.c).length} ${GL.lignes}`]);
});

test('adresse : source changée = 200, une seule raison « à recalculer », aucun nombre', async () => {
  for (const [nom, f] of Object.entries({ liasse: (/** @type {any} */ x) => { x.liasse.maj = '2032-01-09T00:00:00Z'; }, relevés: (/** @type {any} */ x) => { x.releves.cle = 'k9'; }, code: (/** @type {any} */ x) => { x.v.sources.versions = ['x']; } })) {
    const r = await (await monde(f)).appel();
    assert.deepEqual([r.s, r.c.etat, r.c.lignes, r.c.papiers, vus(r.c).map((/** @type {any} */ x) => x.texte)], [200, 'bloque', null, null, ['Le journal est à recalculer']], nom);
  }
});

test('adresse : calculs différents, réécriture en cours, cases absentes = 409 ; comparaison absente = une raison, pas un refus', async () => {
  for (const [nom, f] of Object.entries({ 'cases d\'un autre calcul': (/** @type {any} */ x) => { x.cases.calcul = 'd'; }, 'en cours': (/** @type {any} */ x) => { x.cases.calcul = null; }, 'cases absentes': (/** @type {any} */ x) => { x.cases = null; }, 'comparaison d\'un autre calcul': (/** @type {any} */ x) => { x.comp.calcul = 'd'; }, 'comparaison sans calcul': (/** @type {any} */ x) => { delete x.comp.calcul; }, 'sans calcul': (/** @type {any} */ x) => { delete x.v.calcul; } })) {
    const r = await (await monde(f)).appel();
    assert.deepEqual([r.s, r.c.code], [409, 'a-recalculer'], nom); assert.ok(r.c.message); assert.doesNotMatch(JSON.stringify(r.c), SANS_MONTANT);
  }
  const r = await (await monde((x) => { x.comp = null; })).appel();
  assert.equal(r.s, 200); assert.ok(vus(r.c).some((/** @type {any} */ x) => x.ou === 'comparaison'));
});

test('adresse : journal absent, en erreur, illisible, différent de la balance : 409 et la phrase du grand livre', async () => {
  for (const [code, f] of Object.entries({ 'pas-calcule': (/** @type {any} */ x) => { x.v = null; }, 'journal-en-erreur': (/** @type {any} */ x) => { x.v.erreur = 'lecture-ratee'; }, 'journal-illisible': (/** @type {any} */ x) => { x.v.journal.ecritures[0].lignes = null; }, 'grand-livre-different': (/** @type {any} */ x) => { x.v.journal.balance['108000'].solde += 1; } })) {
    const r = await (await monde(f)).appel();
    assert.deepEqual([r.s, r.c.code, Object.keys(r.c)], [409, code, ['code', 'message']], code); assert.ok(r.c.message, code);
  }
});

/** ligne de banque au compte d'attente, papier pas trouvé ; recherche rangée par la vraie fonction, avec sa date @param {boolean} finie @param {boolean} encore une autre ligne reste sans preuve, raison « lignes-a-prouver » au journal */
async function attente(finie, encore) {
  const S = `banque|${'a'.repeat(64)}|1`, d = depotMemoire([]), att = lireJson('config/journal-entites.json').lmnp.attente;
  const resultat = { v: 1, requetes: 'x', dossiers: finie, pages_blanches: false, lignes: [{ id: `${S}#0`, ligne: 'b'.repeat(64), etat: finie ? 'aucune-piece' : 'mails-non-finis', complet: finie, close: finie, avec: 0 }] };
  assert.equal((await rangerRecherche({ an: AN, resultat }, { depot: d, porte: async () => {} })).ok, true);
  const rangee = await d.etatLire(`recherche-papier:${AN}`); assert.ok(rangee.le);
  let montant = 0;
  const m = await monde((x) => {
    const es = x.v.journal.ecritures, e = es.find((/** @type {any} */ y) => y.lignes.some((/** @type {any} */ l) => l.statut === 'a-prouver')), l = e.lignes.find((/** @type {any} */ y) => y.compte === att);
    montant = l.debit; l.causes = [{ code: 'nature-non-lue', ref: S }]; e.source = S; x.recherche = rangee;
    if (encore) { es[2].lignes[1].statut = 'a-prouver'; Object.assign(x.v.journal.balance['706100'], { statut: 'a-prouver', a_prouver: 1 }); } // une vente sans preuve, hors du compte d'attente
    x.v.journal.raisons = [...x.v.journal.raisons.filter((/** @type {any} */ y) => y.code !== 'lignes-a-prouver'), ...(encore ? [{ code: 'lignes-a-prouver', nombre: 2 }] : [])];
  });
  return { r: await m.appel(), montant };
}
const aFinir = (/** @type {any} */ r) => vus(r.c).some((/** @type {any} */ x) => x.texte === 'Compte d’attente : recherche du papier à finir');
test('adresse : recherche des papiers rangée avec sa date = lue ; papier attendu compté, montant de la ligne ; recherche pas finie = une raison ; recherche mal formée = « non mesuré »', async () => {
  const { r, montant } = await attente(true, false);
  assert.equal(r.s, 200, JSON.stringify(r.c)); assert.deepEqual([r.c.papiers.mesure, r.c.papiers.nombre, r.c.papiers.montant, aFinir(r)], ['mesure', 1, montant, false]);
  const p = (await attente(false, false)).r; assert.deepEqual([p.c.papiers.mesure, p.c.papiers.nombre, aFinir(p)], ['mesure', 0, true]);
  const f = await (await monde((x) => { x.recherche = { le: MAJ, v: 1, lignes: [null] }; })).appel(); assert.deepEqual([f.s, f.c.papiers.mesure, f.c.papiers.nombre], [200, 'non-mesure', null]);
});
test('adresse : raison « lignes-a-prouver » encore au journal = « au moins »', async () => {
  const { r, montant } = await attente(true, true);
  assert.equal(vus(r.c).some((/** @type {any} */ x) => x.vu === 'lignes-a-prouver'), true);
  assert.deepEqual([r.s, r.c.papiers.mesure, r.c.papiers.nombre, r.c.papiers.montant, r.c.lignes.a_prouver], [200, 'au-moins', 1, montant, 2]);
});

/** valide pour de faux le journal inventé, par la fonction du gel @param {any} x */
async function valider(x, le = '2032-02-01T23:30:00.000Z') {
  x.v.journal.an = AN;
  const f = /** @type {any} */ (validerJournalLmnp({ an: AN, trio: [x.v, x.comp, x.cases], calculVerifie: CALCUL, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: new Date(le), ficheLue: { presente: false } }));
  assert.equal(f.ok, true, JSON.stringify(f)); await x.st.inserer([f.copie, [f.cle, f.fiche]]); return f;
}
test('année validée : date en heure de Paris, lignes du journal validé, aucune raison, jamais « périmé »', async () => {
  const r = await (await monde(async (x) => { await valider(x); x.liasse.maj = '2032-01-09T00:00:00Z'; })).appel();
  assert.deepEqual([r.s, r.c.etat, r.c.valide_le, r.c.groupes, r.c.papiers, r.c.lignes.total], [200, 'valide', '2032-02-02', [], null, GL.lignes]);
});
test('année validée abîmée : écritures vivantes différentes, fiche illisible, copie modifiée : 409 et phrase', async () => {
  for (const [nom, code, f] of /** @type {[string, string, (x: any) => Promise<void>][]} */ ([
    ['écritures vivantes', 'journal-valide-different', async (x) => { await valider(x); x.v = copie(x.v); x.v.journal.ecritures[0].lib = 'autre'; }],
    ['fiche illisible', 'journal-valide-illisible', async (x) => { await x.st.inserer([[cleValidation('LMNP', AN), { version: 'x' }]]); }],
    ['copie modifiée', 'journal-valide-illisible', async (x) => { const g = await monde(), f = await valider(g.x), y = copie(f.copie[1]); assert.ok(y.journal.includes('LOYER')); y.journal = y.journal.replace('LOYER', 'LOYEX'); await x.st.inserer([[f.copie[0], y], [f.cle, f.fiche]]); }],
    ['copie absente', 'journal-valide-illisible', async (x) => { const g = await monde(); const y = await valider(g.x); await x.st.inserer([[y.cle, y.fiche]]); }]])) {
    const r = await (await monde(f)).appel();
    assert.deepEqual([r.s, r.c.code], [409, code], nom); assert.match(r.c.message, /journal validé/);
  }
});

test('exercice en cours : « L’année n’est pas finie », jour de Paris', async () => {
  const m = await monde(), a = await m.appel(undefined, { maintenant: new Date('2031-12-31T22:59:00Z') }), b = await m.appel(undefined, { maintenant: new Date('2031-12-31T23:01:00Z') });
  const dit = (/** @type {any} */ r) => groupe(r.c, 'appli').raisons.some((/** @type {any} */ x) => x.texte === 'L’année n’est pas finie');
  assert.deepEqual([dit(a), dit(b)], [true, false]);
});

test('demandes fausses et pannes : 400, 405, 503 ; aucune lecture avant ; rien de l\'erreur dans la réponse', async () => {
  const m = await monde(); let lectures = 0;
  const muet = { depot: new Proxy({}, { get: () => async () => { lectures++; throw new Error('secret'); } }), faits: new Proxy({}, { get: () => async () => { lectures++; throw new Error('secret'); } }) };
  for (const q of ['', '&e=', '&e=inconnue', '&e=lmnp&e=lmnp', '&e=__proto__']) assert.deepEqual([(await appel(`${q}&an=${AN}`, muet)).s, (await appel(`${q}&an=${AN}`, muet)).c.error], [400, 'entite'], q);
  for (const q of ['', '&an=', '&an=31', `&an=${AN}&an=${AN}`, '&an=1999']) assert.equal((await appel(`&e=lmnp${q}`, muet)).c.error, 'annee', q);
  assert.equal((await appel(`&e=lmnp&an=${AN}`, { ...muet, method: 'PUT' })).s, 405);
  assert.equal((await appel(`&e=lmnp&an=${AN}`, { ...muet, method: 'POST' })).s, 401, 'sans session : refusé (lot valider-clic-1)');
  assert.equal((await appel(`&e=lmnp&an=${AN}`, { ...muet, guard: () => false })).s, undefined);
  assert.equal(lectures, 0);
  for (const e of ['lmnp', 'chelsy']) { const r = await appel(`&e=${e}&an=${AN}`, muet); assert.deepEqual([r.s, r.c.error], [503, 'base'], e); assert.doesNotMatch(JSON.stringify([r.c, r.dit]), /secret/); }
  const k = await m.appel(undefined, { maintenant: new Date(NaN) }); assert.deepEqual([k.s, k.c.error, k.dit], [500, 'calcul', [`valider-annee LMNP ${AN} calcul-rate`]], 'faute de calcul : jamais dite « la base »');
  assert.equal((await m.appel(`&e=lmnp&an=${AN + 1}`)).c.code, 'pas-calcule', 'jamais une autre année');
});

// ── adresse, société ────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function societe(/** @type {any} */ o = {}) {
  const st = stockageMemoire(), faits = creerFaits(st), v = /** @type {any} */ (jeuSociete('CHELSY')); v.sources = { classement: null, releves: null }; // lot valider-societe-1 : sources dites
  const k = cleJeu('journal-chelsy', AN, v); // nom d'une entité réglée, montants inventés
  await faits.ajouter([[k, v], [cleFin('journal-chelsy', AN, new Date('2026-01-05T10:00:00Z')), { jeu: k, version_code: 'x', ecritures: v.ecritures.length }]]);
  if (o.gel) await st.inserer([[cleValidation('CHELSY', AN), { version: VERSION_GEL, entite: 'CHELSY', an: AN, jour: '2032-01-07', le: '2032-01-07T10:00:00.123Z', auteur: 'utilisateur', cle: k, empreinte: empreinteEcritures(AN, v.ecritures), ecritures: v.ecritures.length }]]);
  if (o.autre) { const w = copie(v); w.version_code = 'plus-recent'; const kw = cleJeu('journal-chelsy', AN, w); await faits.ajouter([[kw, w], [cleFin('journal-chelsy', AN, new Date('2026-01-06T10:00:00Z')), { jeu: kw, version_code: 'x', ecritures: w.ecritures.length }]]); }
  return { v, r: await appel(`&e=${o.e || 'chelsy'}&an=${AN}`, { faits }) };
}
test('adresse, société : mêmes champs ; fraîcheur jamais contrôlée ; papiers « au moins » (lot valider-societe-2) ; validée ; autre jeu actif que le validé = 409', async () => {
  const { r, v } = await societe();
  assert.deepEqual([r.s, r.c.etat, r.c.entite, r.c.lignes.total, r.c.papiers.mesure], [200, 'bloque', 'CHELSY', v.ecritures.reduce((/** @type {number} */ s, /** @type {any} */ e) => s + e.lignes.length, 0), 'au-moins']);
  assert.ok(vus(r.c).some((/** @type {any} */ x) => x.texte === 'Fraîcheur du journal pas entièrement contrôlée'));
  const g = (await societe({ gel: true })).r; assert.deepEqual([g.s, g.c.etat, g.c.valide_le, g.c.groupes], [200, 'valide', '2032-01-07', []]);
  const a = (await societe({ gel: true, autre: true })).r; assert.deepEqual([a.s, a.c.code], [409, 'journal-valide-different']);
});

test('garde : sans connexion 401, robot de lecture 403 ; une ligne dans home.js ; aucune société nommée dans le code ; aucune écriture', () => {
  const garde = { ...process.env };
  for (const n of ['APP_PASSWORD', 'NOTION_TOKEN', 'ROBOT_LECTURE']) process.env[n] = n.repeat(4); // réglages inventés
  try {
    /** @type {any} */ const res = { setHeader() {}, end() {} }, url = '/api/home?op=valider-annee';
    assert.deepEqual([guard({ url, method: 'GET', headers: {} }, res), res.statusCode], [false, 401]);
    let cookie = ''; setLectureCookie({ setHeader: (/** @type {string} */ _k, /** @type {string} */ v) => { cookie = v.split(';')[0]; } });
    /** @type {any} */ const r2 = { setHeader() {}, end() {} };
    assert.deepEqual([guard({ url, method: 'GET', headers: { cookie } }, r2), r2.statusCode], [false, 403]);
  } finally { process.env = garde; }
  assert.equal(readFileSync(new URL('../api/home.js', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('valider-annee')).length, 1);
  const src = ['compta/preuves/valider-annee.js', 'api/_compta_valider.js'].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('');
  assert.doesNotMatch(src, /chelsy|fci|etatEcrire|ajouter\(|inserer/i);
});

// ── lot valider-fraicheur-1 : trace du contrôle complet (docs/lancements/LOT-valider-fraicheur-1.json) ───────────────────────────
const LE = '2032-02-05T05:40:00.000Z', T = (/** @type {any} */ o = {}) => ({ an: AN, calcul: CALCUL, le: LE, ...o }), FRAIS = 'Fraîcheur du journal pas entièrement contrôlée';
test('VFR-6 : trace du même calcul, d\'aujourd\'hui ou d\'hier (jour de Paris) : la seule raison en moins est la fraîcheur, mêmes nombres, heure rendue, aucune lecture de plus', async () => {
  const sans = await (await monde()).appel(), dits = (/** @type {any} */ r) => vus(r.c).map((/** @type {any} */ x) => `${x.vu}|${x.ou}|${x.champ}|${x.nombre}`).sort();
  for (const le of [LE, '2032-02-03T23:00:00.000Z']) {
    const m = await monde((x) => { x.controle = T({ le }); }), r = await m.appel(); assert.deepEqual([r.s, r.c.etat, r.c.controle_le], [200, 'bloque', le]);
    assert.deepEqual(dits(r), dits(sans).filter((/** @type {string} */ x) => !x.startsWith('attendu non fourni|général|à jour'))); assert.equal(dits(r).length, dits(sans).length - 1); assert.deepEqual([r.c.lignes, r.c.papiers], [sans.c.lignes, sans.c.papiers]);
  }
  assert.equal(sans.c.controle_le, null);
});
test('VFR-7 : trace absente, annulée, d\'un autre calcul, d\'une autre année, d\'avant-hier, du futur ou de forme inconnue : fraîcheur non contrôlée, heure tue', async () => {
  for (const controle of [null, T({ calcul: null }), T({ calcul: 'd'.repeat(64) }), T({ an: AN - 1 }), T({ le: '2032-02-03T22:59:59.000Z' }), T({ le: '2032-02-05T09:00:00.001Z' }), T({ le: '2032-02-05' }), T({ le: 'x' }), T({ le: 5 }), [], 'x', {}]) {
    const r = await (await monde((x) => { x.controle = controle; })).appel(); assert.deepEqual([r.s, r.c.etat, r.c.controle_le], [200, 'bloque', null], JSON.stringify(controle)); assert.ok(vus(r.c).some((/** @type {any} */ x) => x.texte === FRAIS));
  }
});
test('VFR-8 : trace bonne mais source comparée changée depuis : « à recalculer » ; année validée : la trace n\'y change rien', async () => {
  for (const f of [(/** @type {any} */ x) => { x.liasse.maj = '2032-02-05T08:00:00Z'; }, (/** @type {any} */ x) => { x.releves.cle = 'k9'; }, (/** @type {any} */ x) => { x.cl.cle = 'k8'; }, (/** @type {any} */ x) => { x.v.sources.versions = ['x']; }]) {
    const r = await (await monde((x) => { x.controle = T(); f(x); })).appel(); assert.deepEqual([r.c.etat, r.c.controle_le, r.c.lignes, vus(r.c).map((/** @type {any} */ x) => x.texte)], ['bloque', null, null, ['Le journal est à recalculer']]);
  }
  const v = await (await monde(async (x) => { x.controle = T(); await valider(x); })).appel(); assert.deepEqual([v.c.etat, v.c.controle_le], ['valide', null]);
});
const CONTROLES = [['banque', true], ['equilibre', true], ['emprunts', true], ['expert', true]].map(([id, juste]) => ({ id, juste, texte: `texte ${id}` })); // inventé
test('VFR-9 : « pret » seulement avec l\'heure du contrôle, aucune raison et des lignes comptées ; papiers attendus ou non', () => {
  const vide = { ...JUG([]), validable: true }, attendus = { ...JUG([], [{ vu: PAP, nombre: 1, montant: 100 }]), pret: true }; // inventé
  for (const [jugement, n] of /** @type {[any, number][]} */ ([[vide, 0], [attendus, 1]])) { const r = lecture({ jugement, controle_le: LE, controles: CONTROLES, choix: 0 }); assert.deepEqual([r.etat, r.controle_le, r.groupes.map((/** @type {any} */ g) => g.points), r.papiers?.nombre, r.lignes?.total], ['pret', LE, [0, 0], n, GL.lignes]); }
  assert.equal(lecture({ jugement: vide }).etat, 'bloque');
  const d = lecture({ jugement: JUG([FRAICHE]), controle_le: LE }); assert.deepEqual([d.etat, d.controle_le, vus(d).length], ['bloque', null, 1], 'jugement qui dit la fraîcheur : il gagne');
  const l = lecture({ jugement: vide, controle_le: LE, controles: CONTROLES, choix: 0, gl: { ...GL, a_prouver: GL.a_prouver + 1 } }); assert.deepEqual([l.etat, l.lignes, vus(l).map((/** @type {any} */ x) => [x.texte, x.nombre])], ['bloque', null, [['Lignes du grand livre non comptées', null]]]);
  assert.equal(lecture({ jugement: JUG([R('zz')]), controle_le: LE }).etat, 'bloque');
});
