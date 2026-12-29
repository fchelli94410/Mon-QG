// Lot journal-fige-lmnp-1 (étape 77, e2, location meublée) : journal validé figé. Un essai par cas de docs/lancements/LOT-journal-fige-lmnp-1.json,
// sur le vrai rangerJournalLmnp, base en mémoire ; tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CLES, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';
import { comparerJournaux } from '../compta/faits/validation.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { cleValidation, etatGel } from '../compta/preuves/journal-fige.js';
import { etatGelLmnp, validerJournalLmnp } from '../compta/preuves/journal-fige-lmnp.js';
import { ARRETS, RANGE_AVEC_ECRITURES, journalRange, messageJournalLmnp } from '../compta/preuves/journal-message.js';
import { proposerCorrections } from '../compta/preuves/journal-corrections.js';
import { jugerCloture } from '../compta/preuves/cloture-exercice.js';

const AN = 2031, MAJ = '2031-12-31T01:00:00.000Z', LE = new Date('2032-02-01T10:00:00.000Z'), S1 = 'a'.repeat(64), FICHE = cleValidation('LMNP', AN);
const JOURNAL = createRequire(import.meta.url)('../config/journal-entites.json').lmnp;
const CFG = { ...JOURNAL, comptes: { BA: '512910' }, journaux: { BA: { code: 'BA', lib: 'Banque A' } }, intermediaires: {} }; // inventé
const CFGC = { regles: [{ id: 'perso', sens: 'debit', categorie: { type: 'perso' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000' } }], prets: [], quotesParts: {} }; // inventé
const L = (rang, date, montant) => ({ id: `BA|${S1}|${rang}#0`, compte: 'BA', releve: S1, rang, date, montant, libelle: `ZORGLUB ${rang}` });
const BANQUE = [L(1, '2031-02-03', -500), L(2, '2031-03-04', -700)]; // inventé
const C = (l, regle) => ({ id: l.id, compte: 'BA', date: l.date, date_achat: null, montant: l.montant, regle, type: regle === 'perso' ? 'perso' : 'lmnp', pcg: regle === 'perso' ? null : '614000', bien: null, statut: 'classee', pieces: [] }); // inventé

async function base() {
  const depot = depotMemoire([]), s = stockageMemoire(), faits = creerFaits(s); depot.faits = faits;
  const jeu = async (mot, v, le = '2026-01-02T01:00:00.000Z') => { const cle = cleJeu(mot, AN, v); await faits.ajouter([[cle, v], [cleFin(mot, AN, new Date(le)), { jeu: cle, version_code: 'x' }]]); };
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: BANQUE }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] });
  await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: [] });
  await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts([]), lignes: [C(BANQUE[0], 'perso'), C(BANQUE[1], 'charge')] });
  await jeu('releves', { complet: true, comptes: [{ compte: 'ba', banque: 'BA', solde_ouverture: 2000, solde_31_12: 800, releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: '2031-01-01', au: '2031-12-31', ancien: 2000, nouveau: 800 }] }] }); // inventé
  const ecrites = []; const vrai = depot.etatEcrire.bind(depot); depot.etatEcrire = async (c, v) => { ecrites.push(c); return vrai(c, v); };
  const lancer = (o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: BANQUE }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, ...o });
  const trio = () => Promise.all(CLES(AN).map((c) => depot.etatLire(c)));
  const demande = async (x = {}) => { const t = await trio(); return { an: AN, trio: t, calculVerifie: t[0].calcul, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: LE, ficheLue: { presente: false }, ...x }; };
  const poser = async (v) => { await s.inserer([v.copie, [v.cle, v.fiche]]); };
  const valider = async () => { const v = validerJournalLmnp(await demande()); assert.equal(v.ok, true, v.erreur); await poser(v); ecrites.length = 0; return v; };
  return { depot, s, faits, lancer, trio, demande, poser, valider, ecrites };
}
/** base rangée puis validée */
const validee = async () => { const b = await base(); assert.equal((await b.lancer()).ok, true); const v = await b.valider(), t = structuredClone(await b.trio()); return { ...b, v, t }; };
/** vrai moteur, résultat retouché */
const moteur = (f) => ({ modules: { journalLmnp: (x) => { const r = structuredClone(journalLmnp(x)); f(r); return r; } } });
const AUTRE = moteur((r) => { const y = r.ecritures.flatMap((x) => x.lignes).find((l) => !l.compte.startsWith('512')); y.compte = '615200'; }); // inventé
const intact = async (b, quoi) => { assert.deepEqual(await b.trio(), b.t, quoi); };
const rien = async (b, quoi) => { assert.deepEqual(b.ecrites, [], quoi); await intact(b, quoi); };

test('sans fiche : rangement et réponse inchangés, erreurs comprises ; aucun mot du gel', async () => {
  const b = await base(), r = await b.lancer(), r2 = await b.lancer();
  assert.equal(r.ok, true); assert.equal(r.deja, false); assert.equal(r2.deja, true); assert.ok(!('fige' in r) && !('fige' in r2));
  assert.equal((await b.lancer(AUTRE)).ok, true); assert.ok((await b.trio())[0].journal.ecritures.some((e) => e.lignes.some((l) => l.compte === '615200'))); // inventé
  const ko = await b.lancer({ banque: async () => ({ ok: true, lignes: [] }) }); assert.deepEqual(ko, { ok: false, code: 'banque-absente', deja: false }); assert.equal((await b.trio())[0].erreur, 'banque-absente');
});

test('validation : copie des trois valeurs entières et fiche ; rien écrit par le module ; chaque refus nommé', async () => {
  const b = await base(); await b.lancer(); b.ecrites.length = 0;
  const v = validerJournalLmnp(await b.demande()), t = await b.trio(), n = t[0].journal.ecritures.length;
  assert.equal(v.ok, true); assert.deepEqual(b.ecrites, []); assert.equal(v.cle, FICHE); assert.match(v.copie[0], /^jeu:journal-lmnp:2031:[0-9a-f]{64}$/); assert.equal(v.fiche.cle, v.copie[0]);
  assert.deepEqual([v.fiche.entite, v.fiche.an, v.fiche.jour, v.fiche.auteur, v.fiche.ecritures], ['LMNP', AN, '2032-02-01', 'utilisateur', n]);
  await b.faits.ajouter([v.copie]); await b.s.inserer([[v.cle, v.fiche]]); // la base des faits accepte la copie
  const g = await etatGelLmnp(b.faits, AN); assert.equal(g.etat, 'ok'); assert.deepEqual(g.trio, t); assert.deepEqual(g.valide, t[0]);
  const casse = (f) => { const c = structuredClone(t); f(c); return { trio: c }; };
  for (const [nom, x, erreur] of [
    ['journal en erreur', casse((c) => { c[0] = { an: AN, calcul: c[0].calcul, erreur: 'banque-absente' }; }), 'journal en erreur ou incomplet'], ['clé absente', casse((c) => { c[1] = null; }), 'journal en erreur ou incomplet'],
    ['à recalculer', casse((c) => { c[2].calcul = null; }), 'journal en erreur ou incomplet'], ['calculs différents', casse((c) => { c[1].calcul = 'f'.repeat(64); }), 'journal en erreur ou incomplet'], ['autre année', casse((c) => { c[0].an = 2030; }), 'journal en erreur ou incomplet'],
    ['jugement absent', { jugement: null }, 'jugement absent'], ['auteur', { auteur: 'robot' }, 'auteur absent ou non permis'], ['date', { maintenant: new Date('x') }, 'date absente'], ['fiche pas lue', { ficheLue: undefined }, 'fiche de validation non lue'],
    ['déjà validé', { ficheLue: { presente: true, valeur: v.fiche } }, 'déjà validé'], ['fiche illisible', { ficheLue: { presente: true, valeur: null } }, 'fiche de validation illisible'], ['autre calcul montré', { calculVerifie: 'e'.repeat(64) }, 'journal vérifié différent du journal lu']])
    assert.deepEqual([nom, validerJournalLmnp(await b.demande(x))], [nom, { ok: false, erreur }]);
  assert.deepEqual(validerJournalLmnp(await b.demande({ jugement: { validable: false, raisons: [{ code: 'zz' }] } })), { ok: false, raisons: [{ code: 'zz' }] });
});

test('validé, mêmes écritures : accepté ; même calcul = rien d\'écrit ; comparaison, cases ou version changées = rangé, copie intacte', async () => {
  const b = await validee(), r = await b.lancer();
  assert.equal(r.ok, true); assert.equal(r.deja, true); assert.equal(r.fige, true); await rien(b);
  const r2 = await b.lancer(moteur((x) => { x.raisons.push({ code: 'attente-non-soldee', nombre: 1 }); })), t = await b.trio();
  assert.equal(r2.ok, true); assert.equal(r2.deja, false); assert.equal(r2.fige, true); assert.notEqual(t[0].calcul, b.t[0].calcul); assert.deepEqual(t[0].journal.ecritures, b.t[0].journal.ecritures);
  const g = await etatGelLmnp(b.faits, AN); assert.equal(g.etat, 'ok'); assert.deepEqual(g.trio, b.t);
});

test('validé, écriture différente (compte, preuve, numéro, lettrage, nouvelle, disparue) : refusé, rien d\'écrit, nombres seuls', async () => {
  const b = await validee(), r = await b.lancer(AUTRE);
  assert.deepEqual(r, { ok: false, code: 'journal-fige-refuse', fige: true, reecriture: { nouvelles: 0, disparues: 0, changees: 1, preuve: 0 } }); await rien(b);
  for (const [nom, f, n] of /** @type {[string, (e: any[]) => void, any][]} */ ([
    ['preuve', (e) => { e[0].lignes[0].raison = 'zorglub'; }, { nouvelles: 0, disparues: 0, changees: 1, preuve: 1 }], ['lettrage', (e) => { e[0].lignes[0].lettrage = 'ZZ'; }, { nouvelles: 0, disparues: 0, changees: 1, preuve: 1 }],
    ['nouvelle', (e) => { e.push({ ...structuredClone(e[0]), source: 'neuve', num: 'BA-000099' }); }, { nouvelles: 1, disparues: 0, changees: 0, preuve: 0 }], ['disparue', (e) => { e.pop(); }, { nouvelles: 0, disparues: 1, changees: 0, preuve: 0 }],
    ['numéro seul : aucune différence comptée', (e) => { e[0].num = 'BA-000098'; }, null], ['pas comparables', (e) => { e[0].champInconnu = 1; e[0].lib = 'x'; }, null]])) {
    const x = await b.lancer(moteur((j) => f(j.ecritures))); assert.deepEqual([nom, x.code, x.reecriture], [nom, 'journal-fige-refuse', n]); await rien(b, nom);
  }
  // le refus passe avant « moteur-faux »
  assert.equal((await b.lancer(moteur((j) => { j.ecritures.pop(); j.raisons.push({ code: 'moteur-faux' }); }))).code, 'journal-fige-refuse'); await rien(b);
  assert.doesNotMatch(JSON.stringify(r), /ZORGLUB|614000|615200|512910/); // inventé
});

test('validé, entrée absente ou moteur en erreur : dit par son code, aucune clé écrasée', async () => {
  const b = await validee();
  for (const [code, o] of [['banque-absente', { banque: async () => ({ ok: true, lignes: [] }) }], ['banque-illisible', { banque: async () => null }], ['journal-en-erreur', { modules: { journalLmnp: () => ({ erreur: 'x' }) } }]]) {
    const r = await b.lancer(o); assert.deepEqual([r.ok, r.code, r.fige], [false, code, true]); await rien(b, code);
  }
});

test('journal vivant changé, effacé, en erreur ou coupé : remis avant tout calcul, passage suivant normal ; comparaison « fec-absent » : normale', async () => {
  const b = await validee(); assert.equal(b.t[1].erreur, 'fec-absent');
  const [K0, , K2] = CLES(AN);
  for (const [nom, f] of /** @type {[string, () => Promise<any>][]} */ ([
    ['changé', async () => { const v = structuredClone(b.t[0]); v.journal.ecritures[0].lignes[0].compte = '615200'; await b.depot.etatEcrire(K0, v); }], // inventé
    ['effacé', async () => { b.depot.etat.delete(K0); }], ['en erreur', async () => { for (const c of CLES(AN)) await b.depot.etatEcrire(c, { an: AN, calcul: 'a'.repeat(64), erreur: 'banque-absente' }); }],
    ['coupé', async () => { await b.depot.etatEcrire(K2, { an: AN, maj: MAJ, calcul: null }); }]])) {
    await f(); let calcule = 0;
    const r = await b.lancer({ banque: async () => { calcule++; return { ok: true, lignes: BANQUE }; } });
    assert.deepEqual([nom, r], [nom, { ok: false, code: 'journal-valide-remis', fige: true }]); assert.equal(calcule, 0); await intact(b, nom);
    b.ecrites.length = 0; assert.equal((await b.lancer()).ok, true); await rien(b, nom);
  }
});

test('validation arrivée pendant le calcul : refus, rien d\'écrit ; arrivée juste avant l\'écriture : remis après elle ; mêmes écritures : gardé', async () => {
  const b = await base(); await b.lancer(); const v = validerJournalLmnp(await b.demande()); b.t = structuredClone(await b.trio()); b.ecrites.length = 0;
  const o = moteur(() => {}), vrai = AUTRE.modules.journalLmnp; o.modules.journalLmnp = (x) => { b.s.inserer([v.copie, [v.cle, v.fiche]]); return vrai(x); };
  assert.equal((await b.lancer(o)).code, 'journal-fige-refuse'); await rien(b);
  for (const [opt, code] of [[AUTRE, 'journal-valide-remis'], [{ banque: async () => ({ ok: true, lignes: [] }) }, 'journal-valide-remis'], [moteur((x) => { x.raisons.push({ code: 'attente-non-soldee', nombre: 1 }); }), undefined]]) {
    const c = await base(); await c.lancer(); const w = validerJournalLmnp(await c.demande()), t = structuredClone(await c.trio()); let posee = false;
    const r = await c.lancer({ ...opt, porte: async () => { if (!posee) { posee = true; await c.poser(w); } } });
    assert.equal(r.code, code); assert.equal(r.fige, true);
    if (code) assert.deepEqual(await c.trio(), t); else { assert.equal(r.ok, true); assert.deepEqual((await c.trio())[0].journal.ecritures, t[0].journal.ecritures); }
  }
});

test('raccourci des cases seules : fiche relue après aussi ; validé, les cases se refont, le journal ne bouge pas', async () => {
  const c = await base(); await c.lancer(); const w = validerJournalLmnp(await c.demande()), t = structuredClone(await c.trio()), vieillir = async () => { await c.depot.etatEcrire(CLES(AN)[2], { ...t[2], liasse_maj: 'x' }); c.ecrites.length = 0; };
  await vieillir(); let posee = false;
  const r = await c.lancer({ porte: async () => { if (!posee) { posee = true; await c.poser(w); await c.depot.etatEcrire(CLES(AN)[0], { ...t[0], erreur: 'banque-absente' }); } } });
  assert.deepEqual(r, { ok: false, code: 'journal-valide-remis', fige: true }); assert.deepEqual(await c.trio(), t);
  await vieillir(); const r2 = await c.lancer(); assert.equal(r2.ok, true); assert.equal(r2.deja, true); assert.equal(r2.fige, true); assert.deepEqual(c.ecrites, [CLES(AN)[2]]); assert.deepEqual(await c.trio(), t);
});

test('fiche ou copie illisible : erreur avant tout calcul, rien d\'écrit, rien remis', async () => {
  for (const [nom, f] of /** @type {[string, (v: any) => [string, any][]][]} */ ([
    ['null', () => [[FICHE, null]]], ['version', (v) => [v.copie, [FICHE, { ...v.fiche, version: 'x' }]]], ['entité', (v) => [v.copie, [FICHE, { ...v.fiche, entite: 'SOCA' }]]], ['année', (v) => [v.copie, [FICHE, { ...v.fiche, an: 2030 }]]],
    ['clé', (v) => [v.copie, [FICHE, { ...v.fiche, cle: v.fiche.cle.replace('journal-lmnp', 'journal-soca') }]]], ['copie absente', (v) => [[FICHE, v.fiche]]], ['copie changée', (v) => [[v.copie[0], { ...v.copie[1], journal: '{}' }], [FICHE, v.fiche]]],
    ['copie aux cases changées', (v) => [[v.copie[0], { ...v.copie[1], cases: JSON.stringify({ ...JSON.parse(v.copie[1].cases), zorglub: 1 }) }], [FICHE, v.fiche]]],
    ['copie pas du texte JSON', (v) => { const c = { ...v.copie[1], journal: '{' }, k = cleJeu('journal-lmnp', AN, c); return [[k, c], [FICHE, { ...v.fiche, cle: k }]]; }],
    ['empreinte', (v) => [v.copie, [FICHE, { ...v.fiche, empreinte: 'b'.repeat(64) }]]], ['nombre', (v) => [v.copie, [FICHE, { ...v.fiche, ecritures: 99 }]]]])) {
    const b = await base(); await b.lancer(); const v = validerJournalLmnp(await b.demande()); b.t = structuredClone(await b.trio()); b.ecrites.length = 0;
    await b.s.inserer(f(v)); assert.deepEqual([nom, await b.lancer(AUTRE)], [nom, { ok: false, code: 'journal-valide-illisible', fige: true }]); await rien(b, nom);
  }
});

test('panne : lecture de la fiche ratée avant ou après l\'écriture, porte fermée, écriture ratée : jamais « pas validé » ni « remis »', async () => {
  const b = await validee(), lire = b.s.lire; b.s.lire = async (c) => { if (c.includes(FICHE)) throw new Error('coupée'); return lire(c); };
  assert.deepEqual(await b.lancer(AUTRE), { ok: false, code: 'lecture-ratee' }); await rien(b); b.s.lire = lire;
  b.depot.etat.delete(CLES(AN)[0]);
  assert.deepEqual(await b.lancer({ porte: async () => { throw new Error('x'); } }), { ok: false, code: 'ecriture-refusee', fige: true }); assert.deepEqual(b.ecrites, []);
  const ecrire = b.depot.etatEcrire; b.depot.etatEcrire = async () => { throw new Error('x'); }; assert.deepEqual(await b.lancer(), { ok: false, code: 'ecriture-ratee', fige: true });
  b.depot.etatEcrire = async () => {}; assert.deepEqual(await b.lancer(), { ok: false, code: 'ecriture-ratee', fige: true }, 'écriture perdue'); b.depot.etatEcrire = ecrire;
  assert.equal((await b.lancer()).code, 'journal-valide-remis'); await intact(b);
  // remise coupée avant les trois clés : les cases disent « à recalculer », jamais un montant qui semble juste ; le passage suivant remet
  b.depot.etat.delete(CLES(AN)[0]); let k = 0; b.depot.etatEcrire = async (c, v) => { if (++k > 1) throw new Error('coupée'); return ecrire(c, v); };
  assert.deepEqual(await b.lancer(), { ok: false, code: 'ecriture-ratee', fige: true }); assert.deepEqual(await b.depot.etatLire(CLES(AN)[2]), { an: AN, maj: MAJ, calcul: null });
  b.depot.etatEcrire = ecrire; assert.equal((await b.lancer()).code, 'journal-valide-remis'); await intact(b);
  const c = await base(); let n = 0; const l2 = c.s.lire; c.s.lire = async (k) => { if (k.includes(FICHE) && ++n === 3) throw new Error('coupée'); return l2(k); };
  assert.deepEqual(await c.lancer(), { ok: false, code: 'lecture-ratee' }); assert.equal(n, 3); assert.ok(c.ecrites.length > 0);
});

test('fiche d\'une autre année ou d\'une société : sans effet ; etatGel des sociétés ne dit jamais « non validé »', async () => {
  const b = await base(); await b.lancer(); const v = validerJournalLmnp(await b.demande());
  await b.s.inserer([v.copie, [cleValidation('LMNP', 2030), v.fiche], [cleValidation('SOCA', AN), v.fiche]]);
  const r = await b.lancer(AUTRE); assert.equal(r.ok, true); assert.ok(!('fige' in r));
  const c = await validee(); assert.deepEqual(await etatGel(c.faits, 'LMNP', AN), { etat: 'erreur', erreur: 'journal validé modifié' });
});

test('robot : codes de la liste fermée, nombres dits, forme du FEC après un refus seulement ; liste figée inchangée', () => {
  for (const c of ['journal-fige-refuse', 'journal-valide-remis', 'journal-valide-illisible']) assert.ok(ARRETS.includes(c), c);
  const r = { ok: false, code: 'journal-fige-refuse', fige: true, reecriture: { nouvelles: 2, disparues: 1, changees: 3, preuve: 1 } }, m = messageJournalLmnp(r);
  assert.equal(m.ecart, true); assert.deepEqual(m.textes, ['journal LMNP figé : réécriture refusée, 2 nouvelles, 1 disparues, 3 changées ; journal validé gardé', 'ÉCART journal LMNP : journal-fige-refuse']);
  assert.match(messageJournalLmnp({ ...r, reecriture: null }).textes[0], /écarts non comptés/); assert.match(messageJournalLmnp({ ...r, reecriture: { nouvelles: 'ZORGLUB', disparues: 0, changees: 0 } }).textes[0], /refusée, \? nouvelles/);
  assert.equal(journalRange(r), true); for (const code of ['journal-valide-remis', 'journal-valide-illisible']) assert.equal(journalRange({ ok: false, code, fige: true }), false);
  assert.ok(!RANGE_AVEC_ECRITURES.includes('journal-fige-refuse'));
});

test('ordre des clés de la base et champ « biens » d\'une ligne : même empreinte, comparable', async () => {
  const biens = (j) => { for (const e of j.ecritures) for (const l of e.lignes) l.biens = ['b1']; };
  const b = await base(); await b.lancer(moteur(biens)); await b.valider(); b.t = structuredClone(await b.trio());
  const envers = (x) => (Array.isArray(x) ? x.map(envers) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).reverse().map((k) => [k, envers(x[k])])) : x);
  for (const c of CLES(AN)) b.depot.etat.set(c, envers(b.depot.etat.get(c)));
  assert.equal((await b.lancer(moteur(biens))).ok, true); assert.deepEqual(b.ecrites, []);
  const r = await b.lancer(moteur((j) => { biens(j); j.ecritures[0].lignes[0].biens = ['b2']; })); assert.deepEqual(r.reecriture, { nouvelles: 0, disparues: 0, changees: 1, preuve: 1 });
  const es = b.t[0].journal.ecritures; assert.equal(comparerJournaux({ ecritures: es }, { ecritures: es }).erreur, undefined);
});

test('correction (e3) et clôture (e5) lisent le journal validé rendu', async () => {
  const b = await validee(), g = await etatGelLmnp(b.faits, AN), j = { entite: 'LMNP', an: AN, valeur: g.valide };
  const p = proposerCorrections({ entite: 'LMNP', an: AN, valide: j, corrections: [], recalcul: j, jour: '2032-02-10', a_jour: true, cloture: 'ouvert', suivantOuvert: false, versions: { valide: 'v1', recalcul: 'v1' } }, { juger: () => ({ validable: true, raisons: [] }) });
  assert.equal(p.etat, 'rien', JSON.stringify([p.erreur, p.blocages]));
  const abs = { lu: true, presente: false }, c = jugerCloture({ lecture: { entite: 'LMNP', an: AN, cloture: abs, gel: g, corrections: abs }, precedente: null, auteur: 'utilisateur', maintenant: new Date('2032-03-01T10:00:00.000Z'),
    entrees: { recalcul: j, a_jour: true, suivantOuvert: false, versions: { valide: 'v1', recalcul: 'v1' } } }, { premiereAnnee: AN, societes: [] }, { juger: () => ({ validable: true, raisons: [] }) });
  assert.deepEqual(c.raisons, []); assert.equal(c.closable, true); assert.equal(c.fiche.valide.cle, b.v.fiche.cle);
});

test('lot valider-fraicheur-1 : année validée, passage complet accepté ou refusé : aucune trace du contrôle écrite ni annulée, réponse sans « verifie »', async () => {
  const b = await validee(), factures = async () => ({ reponse: { ok: false, code: 'trop-long' }, valeur: null });
  for (const o of [{}, AUTRE]) { const r = await b.lancer({ ...o, factures }); assert.equal(r.fige, true); assert.equal('verifie' in r, false); }
  assert.equal(await b.depot.etatLire(`base-journal-controle:${AN}`), null); assert.ok(!b.ecrites.includes(`base-journal-controle:${AN}`));
});
