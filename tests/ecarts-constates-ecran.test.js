// Lots EC-2 et EC-4 : écran « Écarts constatés » : règles pures, puis l'écran dans Chromium sur trois tailles, branché sur la vraie route
// (api/_compta_ecarts.js) et une liste inventée, base en mémoire. Sans Chromium, sauté ici, refusé en recette.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import '../public/sans-justificatif-regles.js';
import '../public/ecarts-constates-regles.js';
import '../public/compta-mal-lus.js';
import { CLE_CHOIX, CLE_LISTE, opEcarts } from '../api/_compta_ecarts.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_LISTE, vueEcarts } from '../compta/preuves/ecarts-constates.js';

const require = createRequire(import.meta.url), R = /** @type {any} */ (globalThis).EcartsConstates;
let chromium = /** @type {any} */ (null);
try { chromium = require('playwright').chromium; } catch { /* pas de navigateur ici */ }
const saut = { skip: chromium ? false : 'Chromium absent' };

const MAJ = '2032-01-02T08:00:00.000Z', LE = '2032-01-05T10:00:00.000Z';
/** écart inventé, sûr et sans réserve */
const L = (/** @type {string} */ id, o = {}) => ({ id, type: 'ecart', entite: 'ZORG', annee: 2031, bien: 'Bien Un', nature: 'oubli', libelle: `Écart ${id}`, montant: 12345, declare: null, sans_erreur: null, effet_resultat: -12345, effet_impot: '0', risque: 'report', etat: 'sure', groupe: 'g', reserve: null, manque: null, consequence: null, reste: null, delai: 'fin 2034', ...o });
const DOUTE = { etat: 'soupconnee' }, G = [{ id: 'g', nom: 'Comptés deux fois', somme: true }, { id: 'h', nom: 'Mauvaise année', somme: false }, { id: 'i', nom: 'Oublis', somme: true }];
const liste = (/** @type {any[]} */ lignes, /** @type {any} */ groupes = G) => ({ version: VERSION_LISTE, maj: MAJ, groupes, lignes });
const vueDe = (/** @type {any[]} */ lignes, choix = null) => JSON.parse(JSON.stringify(vueEcarts(liste(lignes), choix)));

// ——— règles pures
test('valeurs absentes : « Non chiffré » et « non calculé », jamais 0 € ; année « 2020-2023 » telle quelle', () => {
  const l = L('A', { montant: null, effet_resultat: null, effet_impot: null, bien: null, annee: '2020-2023', delai: null });
  assert.equal(R.montant(l), 'Non chiffré'); assert.equal(R.sous(l), 'ZORG, comptes 2020-2023'); assert.deepEqual(R.rangs(l).map((/** @type {any} */ x) => x[1]), ['non calculé', 'non calculé']); assert.deepEqual(R.savoir(l), []);
  const d = R.rangs(L('B', { declare: 100, sans_erreur: 0, effet_resultat: 5000 })); assert.deepEqual(d.map((/** @type {any} */ x) => x[0].slice(0, 8)), ['Déclaré', 'Après co', 'Effet su', 'Effet su']); assert.equal(d[1][1], '0,00\u00a0€'); assert.equal(d[2][1], '+50,00\u00a0€'); assert.equal(d[3][1], '0');
});

test('chaque risque a sa phrase ; un risque inconnu se dit « à vérifier » ; titres et boutons selon le type', () => {
  const p = (/** @type {string} */ risque, o = {}) => R.phrase(L('A', { risque, ...o }), { bonne_foi: '10 %', deliberee: '40 %' });
  assert.equal(p('aucun'), 'La déclaration n’est pas modifiée.'); assert.match(p('rappel'), /10 % pour l’impôt sur le revenu, ou 40 % et plus/); for (const m of [null, {}]) assert.match(R.phrase(L('A', { risque: 'rappel' }), m), /parfois une majoration, plus forte si elle la juge volontaire\.$/); assert.match(p('amende'), /une amende est possible/); assert.match(p('cotisations'), /cotisations sociales/); assert.match(p('report'), /peut être réduit/);
  for (const r of ['nouveau', 'toString', undefined]) assert.match(p(/** @type {any} */ (r)), /Le risque est à vérifier\.$/);
  for (const [o, titre, mot] of /** @type {[any, string, string][]} */ ([[{}, 'Un écart a été constaté', 'Valider malgré l’écart'], [DOUTE, 'Un écart est possible', 'Valider malgré l’écart'], [{ type: 'choix' }, 'Un choix à connaître', 'Valider'], [{ type: 'corrige' }, 'Déjà corrigé', 'Valider']])) assert.deepEqual([R.titre(L('A', o)), R.mot(L('A', o))], [titre, mot]);
  assert.equal(p('rappel', { type: 'corrige' }), 'Une déclaration corrigée a déjà été envoyée.'); const retire = L('A', { retire: 'Vérifié : juste.' }); assert.deepEqual([R.titre(retire), R.phrase(retire, null)], ['Retiré de la liste', 'Vérifié : juste.']);
  assert.deepEqual([R.savoir(L('A'))[0][0], R.savoir(L('A', { type: 'choix' }))[0][0]], ['Délai de contrôle ou de réclamation', 'Délai']);
});

test('réponse du serveur : une autre forme est refusée, jamais prise pour « aucun écart »', () => {
  const v = vueDe([L('A')]); assert.equal(R.lire(v), v);
  for (const x of [null, [], {}, { ...v, lignes: null }, { ...v, partis: null }, { ...v, illisibles: null }, { ...v, code: 'x' }, { ...v, groupes: undefined }, { ...v, groupes: [{ id: 'g' }] }, { ...v, lignes: [{ ...v.lignes[0], classe: 'autre' }] }, { ...v, lignes: [{ ...v.lignes[0], titre: '' }] }, { ...v, lignes: [{ ...v.lignes[0], permis: null }] }, { ...v, lignes: [{ ...v.lignes[0], ligne: { ...L('A'), montant: '1' } }] }, { ...v, lignes: [{ ...v.lignes[0], choix: { choix: 'autre', le: LE, empreinte: 'x', a_revoir: false } }] }]) assert.equal(R.lire(x), null, JSON.stringify(x));
  for (const c of [null, { version: 'x' }]) { const w = JSON.parse(JSON.stringify(vueEcarts(c, null))); assert.equal(R.lire(w), w); assert.match(R.etat(w.code), c ? /illisible/ : /pas encore chargée/); }
  assert.match(R.etat('nouveau'), /à vérifier/);
});

test('entité de l’adresse : « zorg » trouve « ZORG » ; inconnue = aucun écart pour elle, jamais tout', () => {
  const v = vueDe([L('A'), L('B', { entite: 'Fizz' })]);
  assert.equal(R.entite(v, 'zorg'), 'ZORG'); assert.deepEqual(['zorg', '', 'autre'].map((e) => R.accueil(v, e).reste), [1, 2, 0]);
  assert.equal(R.accueil(v, 'autre').titre, 'Aucun écart pour cette entité'); assert.equal(R.accueil(v, 'autre').ailleurs, 2);
  assert.equal(R.retour('ZORG', '2031'), '/compta?e=zorg&o=2&an=2031'); assert.equal(R.retour('zorg', 'x'), '/compta?e=zorg&o=2'); for (const e of ['', '"><b>', 'a b']) assert.equal(R.retour(e, '2031'), '/compta');
});

/** choix rangé comme la route le range */
const range = (/** @type {any} */ l, choix = 'valide', le = LE) => ({ version: 'ecarts-choix-1', historique: [], choix: { [l.id]: { choix, le, empreinte: vueDe([l]).lignes[0].empreinte, ligne_vue: l } } });

test('après un envoi : « enregistré » seulement si la liste relue porte ce choix et cette empreinte ; annulation dans l’autre sens', () => {
  const a = L('A'), a2 = L('A', { montant: 1 }), corps = R.corpsChoix(vueDe([a]).lignes[0], 'valide'), ok = { statut: 200, code: '' }, perdu = null;
  assert.deepEqual(corps.vu, null);
  assert.equal(R.bilan(vueDe([a], range(a)), corps, null).fait, true);
  assert.deepEqual(R.bilan(vueDe([a]), corps, null), { fait: false, titre: 'Enregistrement non confirmé', texte: 'Il peut encore aboutir. Voici l’état actuel.' });
  assert.equal(R.bilan(vueDe([a]), corps, { statut: 503, code: 'ecriture-ratee' }).texte, 'Voici l’état actuel.');
  // validé, changé, validé de nouveau, réponse perdue : l'ancien choix ne compte pas
  const re = R.corpsChoix(vueDe([a2], range(a)).lignes[0], 'valide'); assert.equal(re.vu.choix, 'valide'); assert.equal(R.bilan(vueDe([a2], range(a)), re, perdu).titre, 'Enregistrement non confirmé');
  assert.equal(R.bilan(vueDe([a], range(a, 'pas-un-ecart')), corps, ok).titre, 'Le choix a changé depuis');
  assert.equal(R.bilan(vueDe([a]), corps, { statut: 409, code: 'ligne-changee' }).titre, 'Cet écart a changé');
  for (const code of ['erreur', 'lecture-ratee', 'ecriture-ratee', 'nouveau', '']) assert.equal(R.bilan(vueDe([a]), corps, { statut: 503, code }).titre, 'Enregistrement non confirmé', code);
  const an = R.corpsAnnuler('A', R.choixDe(vueDe([a], range(a)), 'A'));
  assert.equal(R.bilan(vueDe([a]), an, null).titre, 'Annulation enregistrée'); assert.equal(R.bilan(vueDe([a], range(a)), an, null).titre, 'Annulation non confirmée');
  assert.equal(R.bilan(vueDe([], range(a)), an, perdu).titre, 'Annulation non confirmée', 'choix d’un écart parti');
  const illisible = JSON.parse(JSON.stringify(vueEcarts(liste([a]), { version: 'x' }))); for (const recu of [null, perdu, ok]) { const b = R.bilan(illisible, an, recu); assert.equal(b.fait, false); assert.match(b.texte, /illisibles/); }
});

test('groupe envoyé : « enregistré » seulement si toutes les fiches sont dans la liste relue, sans choix à revoir ; refus = rien pour le groupe', () => {
  const a = L('A'), b = L('B'), v = vueDe([a, b]), corps = R.corpsGroupe(v.lignes.map((/** @type {any} */ x) => R.corpsChoix(x, 'valide'))), deux = { ...range(a), choix: { ...range(a).choix, ...range(b).choix } };
  assert.equal(corps.lot.length, 2); assert.equal(R.corpsGroupe([corps.lot[0]]), corps.lot[0]); assert.equal(R.porte(vueDe([a, b], deux), corps), true); assert.equal(R.porte(vueDe([a, b], range(a)), corps), false); assert.equal(R.porte(vueDe([a, L('B', { montant: 3 })], deux), corps), false);
  const d = L('D', DOUTE); assert.equal(R.porte(vueDe([d], range(d)), { id: 'D', choix: 'valide', empreinte: vueDe([d]).lignes[0].empreinte }), false, 'fiche à prouver : jamais dite enregistrée');
  assert.match(R.bilan(vueDe([a, b], range(a)), corps, null).titre, /non confirmé$/); assert.match(R.bilan(v, corps, { statut: 409, code: 'ligne-changee' }).texte, /Rien n’est enregistré pour ce groupe\.$/); const perdue = R.bilan(JSON.parse(JSON.stringify(vueEcarts({}, deux))), corps, { statut: 200, code: '', ecrits: ['A', 'B'] }); assert.equal(perdue.titre, 'Enregistrement non confirmé', 'liste devenue illisible : jamais « modifié ailleurs »'); assert.match(perdue.texte, /illisible/);
  assert.deepEqual([R.ecrites(corps, null), R.ecrites(corps, { statut: 200, ecrits: ['B'] }), R.ecrites(corps.lot[0], { statut: 200, deja: false }), R.ecrites(corps.lot[0], { statut: 200, deja: true }), R.ecrites(corps, { statut: 503, ecrits: [] })], [[], ['B'], ['A'], [], []]);
});

test('accueil : nombres de l’entité, groupes où il reste à choisir ; « Tout est validé » seulement si rien ne reste, nulle part', () => {
  const a = L('A'), b = L('B', { entite: 'Fizz' }), t = (/** @type {any} */ v, e = '') => R.accueil(v, e).titre;
  assert.equal(t(vueDe([])), 'Aucun écart dans la liste'); assert.equal(t(vueDe([{ id: 'X' }])), 'Rien à valider pour le moment'); assert.match(R.accueil(vueDe([{ id: 'X' }]), '').textes.join(' '), /1 ligne illisible ne peut pas être montrée/);
  assert.equal(t(vueDe([a])), ''); assert.equal(t(vueDe([a], range(a))), 'Tout est validé'); assert.equal(t(vueDe([a, b], range(a)), 'ZORG'), 'Terminé pour ZORG'); assert.match(R.accueil(vueDe([a, b], range(a)), 'ZORG').textes.join(' '), /Reste 1 écart à valider pour les autres/);
  const r = L('A', { reserve: 'r' }); assert.equal(t(vueDe([r], range(r, 'pas-un-ecart'))), 'Tout est choisi'); assert.equal(t(vueDe([a, { id: 'X' }], range(a))), 'Rien d’autre à valider'); assert.equal(t(vueDe([L('A', { montant: 1 })], range(a))), '', 'à revoir : encore à choisir');
  const p = R.accueil(vueDe([a, L('B', DOUTE), L('C', { ...DOUTE, groupe: 'h' }), L('D', { type: 'corrige' }), L('E', { retire: 'x' })], range(a)), ''); assert.deepEqual([p.prouves, p.aProuver, p.manquants, p.infos, p.reste, p.titre], [1, 2, 2, 2, 0, 'Tout est validé']);
  assert.match(R.accueil(vueDe([b], range(a)), '').textes.join(' '), /1 choix à revoir/); const doute = L('D', DOUTE); assert.match(R.accueil(vueDe([doute], range(doute)), '').textes.join(' '), /1 choix à revoir/); assert.equal(t(vueDe([a, doute], { ...range(a), choix: { ...range(a).choix, ...range(doute).choix } })), 'Rien d’autre à valider');
});

test('groupes : ordre de la liste, « Autres écarts » à la fin, jamais de fiche perdue ; prouvés et à prouver séparés ; groupe suivant', () => {
  const v = vueDe([L('A', { groupe: 'h' }), L('B'), L('C', { groupe: 'inconnu' }), L('D', DOUTE), L('E', { groupe: undefined })]), noms = (/** @type {string} */ c) => R.groupesDe(v, '', c).map((/** @type {any} */ g) => [g.nom, g.fiches.map((/** @type {any} */ x) => x.ligne.id).join('')]);
  assert.deepEqual(noms('prouve'), [['Comptés deux fois', 'B'], ['Mauvaise année', 'A'], ['Autres écarts', 'CE']]); assert.deepEqual(noms('a-prouver'), [['Comptés deux fois', 'D']]);
  assert.equal(R.groupeOuSuivant(v, '', 'g', false).id, 'g'); assert.equal(R.groupeOuSuivant(v, '', 'g', true).id, 'h'); assert.equal(R.groupeOuSuivant(v, '', '', true), null); assert.equal(R.groupeOuSuivant(v, '', 'parti', false), null);
  const b = L('B'), w = vueDe([b, L('A', { groupe: 'h' })], range(b)); assert.equal(R.groupeOuSuivant(w, '', 'g', false).id, 'h', 'déjà choisi : le suivant');
});

test('total : seulement si le groupe s’additionne et si toutes les fiches ont un montant ; impôt dit seulement s’il est le même partout', () => {
  const x = (/** @type {any} */ o) => vueDe([L('A', o)]).lignes[0], a = x({}), b = x({ montant: 5 }), n = x({ montant: null });
  assert.equal(R.total(G[0], [a, b]), 12350); assert.equal(R.total(G[1], [a, b]), null); assert.equal(R.total(G[0], [a, n]), null); assert.equal(R.total(G[0], []), null);
  assert.equal(R.impot([a, b]), 'impôt : 0\u00a0€'); for (const o of [{ effet_impot: '120 à payer' }, { effet_impot: null }, { effet_impot: '0 en 2031' }]) assert.equal(R.impot([a, x(o)]), 'impôt : voir chaque écart'); assert.equal(R.impot([]), 'impôt : voir chaque écart');
  assert.equal(R.manque(L('A', { manque: 'la facture' })), 'Il manque : la facture'); assert.equal(R.manque(L('A')), 'Il manque : à préciser');
  assert.equal(R.phrases([L('A'), L('B'), L('C', { risque: 'amende' })], null).match(/En cas de contrôle/g).length, 2);
});

test('bouton du groupe : dit ce qui sera validé ; bloqué sans coche ou au-delà de 60', () => {
  const x = (/** @type {number} */ k, o = {}) => Array.from({ length: k }, () => ({ ligne: L('A', o) })), t = (/** @type {any[]} */ l, /** @type {number} */ n) => { const b = R.boutonGroupe(l, n); return (b.bloque ? '- ' : '') + b.texte; };
  assert.deepEqual([t(x(5), 5), t(x(4), 5), t(x(1), 5), t(x(1), 1), t(x(0), 5), t(x(61), 61), t(x(60), 60)], ['Valider les 5 malgré l’écart', 'Valider 4 écarts sur 5', 'Valider 1 écart sur 5', 'Valider malgré l’écart', '- Aucun écart coché', '- 60 écarts au plus à la fois', 'Valider les 60 malgré l’écart']);
  assert.deepEqual([t(x(2, { type: 'choix' }), 2), t(x(1, { type: 'choix' }), 1), t([...x(1), ...x(1, { type: 'choix' })], 2)], ['Valider les 2', 'Valider', 'Valider les 2 malgré l’écart']);
});

test('coches : d’avance dans un groupe nommé seulement ; ensuite gardées ; arrivée, changée ou à revoir = décochée', () => {
  const a = L('A'), oui = (/** @type {any} */ c) => Object.keys(c).filter((k) => c[k].oui).join(''), v = vueDe([a, L('B'), L('C', { groupe: null }), L('D', DOUTE)]), c = R.coches(null, v); assert.equal(oui(c), 'AB'); assert.equal(c.D, undefined);
  assert.equal(oui(R.coches(null, JSON.parse(JSON.stringify(vueEcarts(liste([a], null), null))))), '', 'liste sans groupes'); assert.equal(oui(R.coches(null, vueDe([L('A', { montant: 1 })], range(a)))), '', 'ancien choix à revoir');
  c.B.oui = false; assert.equal(oui(R.coches(c, v)), 'A'); const w = vueDe([L('A', { montant: 7 }), L('B'), L('Z')]); assert.equal(oui(R.coches(c, w)), ''); assert.equal(oui(R.coches(c, vueDe([L('A', { titre: 'Neuf', groupe: 'h' })]))), 'A', 'renommée ou reclassée : la coche tient');
});

test('choix enregistrés : trois groupes ; changé, retiré, illisible, liste absente : à revoir avec la raison ; reste à faire rappelé', () => {
  const a = L('A', { reste: 'Écrire au service' }), g = (/** @type {any} */ v) => R.groupes(v, '2032-01-06').map((/** @type {any} */ x) => [x.titre, x.lignes.map((/** @type {any} */ l) => l.note)]);
  const v = vueDe([a], range(a)); assert.deepEqual(g(v), [['Validés', ['']]]); const l = R.groupes(v, '2032-01-06')[0].lignes[0]; assert.equal(l.reste, 'Reste à faire : Écrire au service'); assert.equal(l.sous, '123,45\u00a0€, ZORG, Bien Un, comptes 2031, validé le 5 janv.');
  const avec = L('A', { reserve: 'r' }); assert.deepEqual(g(vueDe([avec], range(avec, 'pas-un-ecart'))), [['Pas un écart', ['']]]);
  assert.match(g(vueDe([L('A')], range(a)))[0][1][0], /a changé depuis votre choix/); const d = L('A', DOUTE), i = L('A', { retire: 'x' }); assert.match(g(vueDe([d], range(d)))[0][1][0], /reste à prouver/); assert.match(g(vueDe([i], range(i)))[0][1][0], /corrigé ou retiré/); assert.match(g(vueDe([], range(a)))[0][1][0], /n’est plus dans la liste/); assert.match(g(vueDe([{ id: 'A' }], range(a)))[0][1][0], /illisible/);
  assert.match(g(vueEcarts(null, range(a)))[0][1][0], /pas encore chargée/); assert.match(g(vueEcarts({}, range(a)))[0][1][0], /la liste est illisible/);
});

test('onglet Papiers : ligne « Écarts constatés » pour chaque entité, sans nombre ; mots de l’écran professionnels', async () => {
  const V = /** @type {any} */ (globalThis).ComptaVues, ui = { COUL: { gris: ['a', 'b'] }, row: (/** @type {any[]} */ ...a) => a.join('|') };
  assert.match(V.ecartsConstates('soc', 2031, ui), /href="\/ecarts-constates\?e=soc&amp;an=2031"/); assert.match(V.ecartsConstates('lmnp', null, ui), /\?e=lmnp"/); assert.equal(V.ecartsConstates('', 2031, ui), '');
  for (const f of ['ecarts-constates.js', 'ecarts-constates-regles.js', 'ecarts-constates.html']) assert.doesNotMatch(await readFile(new URL('../public/' + f, import.meta.url), 'utf8'), /assume|(?<!\p{L})(ton|tes|tu)(?!\p{L})/iu, f);
});

// ——— l'écran
const TYPES = /** @type {Record<string, string>} */ ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' });
/** panne : { avant: [statut, corps] | 'coupe' } au lieu de la route ; { tenir } avant la route ; { perdre } après ; une : une seule fois */
async function scene(/** @type {any[]} */ lignes, /** @type {string} */ suite) {
  const depot = depotMemoire([]), posts = /** @type {any[]} */ ([]), etat = /** @type {any} */ ({ get: null, post: null, lectures: 0 });
  let n = 0;
  const charger = (/** @type {any[]} */ l, /** @type {any} */ g = G) => depot.etatEcrire(CLE_LISTE, liste(l, g));
  const appel = async (/** @type {string} */ method, /** @type {any} */ body) => {
    /** @type {any} */ let r; const garde = [console.log, console.warn]; console.log = console.warn = () => {};
    try { await opEcarts({ url: '/', method, headers: {}, body }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c }; }, guard: () => true, isLoggedIn: () => true, porte: async () => {}, depot, maintenant: () => new Date(Date.parse(LE) + 1000 * n++).toISOString() }); } finally { [console.log, console.warn] = garde; }
    return r;
  };
  if (lignes) await charger(lignes);
  const s = http.createServer(async (req, res) => {
    const u = new URL(String(req.url), 'http://x'), rendre = (/** @type {number} */ c, /** @type {any} */ x, t = 'application/json') => { res.writeHead(c, { 'Content-Type': t }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    try {
      if (u.pathname === '/api/home') {
        const poste = req.method === 'POST', cle = poste ? 'post' : 'get', p = etat[cle]; let b = '';
        if (poste) { for await (const x of req) b += x; posts.push(JSON.parse(b)); } else etat.lectures++;
        if (p && p.une) etat[cle] = null;
        if (p && p.avant) return p.avant === 'coupe' ? req.socket.destroy() : rendre(p.avant[0], p.avant[1]);
        if (p && p.tenir) await new Promise((ok) => { p.tenir.push(() => ok(null)); });
        if (p && p.couper) return req.socket.destroy();
        if (p && p.refuser) return rendre(p.refuser[0], p.refuser[1]);
        const r = await appel(String(req.method), poste ? JSON.parse(b) : undefined);
        if (p && p.retenir) await new Promise((ok) => { p.retenir.push(() => ok(null)); });
        return p && p.perdre ? rendre(502, 'passerelle', 'text/plain') : rendre(r.s, r.c);
      }
      const f = u.pathname === '/ecarts-constates' ? '/ecarts-constates.html' : u.pathname;
      if (f === '/' || f === '/compta') return rendre(200, '<p>ailleurs</p>', 'text/html');
      return rendre(200, await readFile(new URL('../public' + f, import.meta.url), 'utf8'), TYPES[f.slice(f.lastIndexOf('.'))]);
    } catch (e) { return rendre(404, String(e), 'text/plain'); }
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(null)));
  return { depot, charger, posts, etat, s, appel, url: `http://127.0.0.1:${/** @type {any} */ (s.address()).port}/ecarts-constates${suite}` };
}
/** @type {any} */ let nav;
before(async () => { if (chromium) nav = await chromium.launch(); });
after(async () => { if (nav) await nav.close(); });

/** ouvre l'écran ; horloge : temps commandé par l'essai */
async function ouvrir(/** @type {any} */ lignes, { taille: [l, h] = [390, 844], horloge = false, suite = '', avant = /** @type {any} */ (null) } = {}) {
  const sc = await scene(lignes, suite), ctx = await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: process.env.CAPTURES ? 2 : 1, isMobile: l < 700, hasTouch: l < 700, locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await ctx.newPage(), erreurs = /** @type {string[]} */ ([]);
  p.setDefaultTimeout(8000); p.on('pageerror', (/** @type {Error} */ e) => erreurs.push(e.message));
  if (horloge) await p.clock.install();
  if (avant) await avant(sc);
  await p.goto(sc.url, { waitUntil: 'domcontentloaded' });
  const attendreVerrou = () => (horloge ? p.clock.fastForward(700) : p.waitForTimeout(650));
  const appuyer = async (/** @type {string | RegExp} */ nom) => { await attendreVerrou(); await p.getByRole('button', { name: nom, exact: true }).click(); };
  const cocher = async (/** @type {string} */ nom) => { await attendreVerrou(); await p.getByRole('checkbox', { name: nom, exact: true }).click(); };
  const texte = () => p.locator('#app').innerText(), choix = async () => Object.fromEntries(Object.entries(((await sc.depot.etatLire(CLE_CHOIX)) || { choix: {} }).choix).map(([k, v]) => [k, /** @type {any} */ (v).choix]));
  return { ...sc, p, appuyer, cocher, ouvre: async (/** @type {string} */ nom) => { await attendreVerrou(); await p.locator('button[data-a]', { hasText: nom }).first().click(); }, texte, choix, attendreVerrou, voir: (/** @type {string | RegExp} */ t) => p.getByText(t).first().waitFor(), muet: async () => { await p.waitForTimeout(200); await p.clock.fastForward(21500); },
    fin: async () => { await ctx.close(); sc.s.closeAllConnections(); sc.s.close(); assert.deepEqual(erreurs, []); } };
}
/** rien ne déborde, ne se recouvre ni n'est coupé */
const verifier = async (/** @type {any} */ p, /** @type {string} */ nom) => {
  const pbs = await p.evaluate(() => {
    const l = [], r = (/** @type {Element} */ e) => e.getBoundingClientRect(), bas = document.querySelector('.bas:not(:empty)'), q = document.querySelector('.q,.fin');
    if (document.documentElement.scrollWidth > innerWidth) l.push('déborde en largeur');
    if (bas && (r(bas).bottom > innerHeight + 1 || r(bas).top < 0)) l.push('boutons hors de l’écran');
    if (bas && q && r(q).bottom > r(bas).top + 1) l.push('le bas recouvre le milieu');
    if (q && r(q).height < 120) l.push(`milieu trop petit (${Math.round(r(q).height)})`);
    for (const b of document.querySelectorAll('button')) { if (r(b).height < 44) l.push(`bouton trop petit : ${b.textContent}`); if (b.scrollWidth > b.clientWidth + 1) l.push(`texte coupé : ${b.textContent}`); }
    for (const e of document.querySelectorAll('.o,.deux')) if (e.scrollWidth > e.clientWidth + 1) l.push(`déborde : ${e.textContent}`);
    for (const e of document.querySelectorAll('.coche')) if (r(e).width < 44 || r(e).height < 44) l.push('coche trop petite');
    for (const e of document.querySelectorAll('.carte .n,.o b,.lignes span,.carte .v,.deux b,.x small')) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 4) l.push(`texte coupé : ${e.textContent}`);
    return l;
  });
  assert.deepEqual(pbs, [], nom);
  if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${nom}.png` });
};
const MOTS = 'ZORGLUB <b>GRAS</b> & "CIE" <img src=x onerror=window.pirate=1> ', LONG = (MOTS + 'une charge payée en janvier a été comptée dans la mauvaise année et le logement écrit n’est pas le bon '.repeat(3)).slice(0, 250);

const TOUT = 'Valider malgré l’écart', deux = 'Valider les 2 malgré l’écart';
for (const [l, h] of [[390, 844], [360, 640], [1440, 900]]) test(`écran ${l} × ${h} : accueil, groupe, coche, détail, à prouver, information, liste, annuler`, saut, async () => {
  const x = await ouvrir([L('A', { titre: 'Plomberie', libelle: LONG, montant: 123456789, reserve: LONG, reste: 'Écrire au service', risque: 'rappel' }), L('B', { titre: MOTS }), L('C', { titre: 'Serrure', montant: 28600 }), L('D', { groupe: 'h', montant: null, effet_resultat: null, bien: null, effet_impot: LONG }), L('E', { groupe: 'i' }), L('F', { groupe: 'x', type: 'choix' }), L('P', { ...DOUTE, titre: 'Tickets', manque: LONG }), L('Q', { ...DOUTE, groupe: 'h', annee: '2020-2023' }), L('R', { ...DOUTE, groupe: 'h' }), L('S', { type: 'corrige' }), L('T', { retire: 'Vérifié : le montant était juste.' })], { taille: [l, h] }), { p, appuyer, voir, ouvre, cocher } = x, t = `${l}x${h}`;
  try {
    await voir('Prouvés, 4 groupes à valider'); await verifier(p, `${t}-1-accueil`); let s = await x.texte(); assert.match(s, /Prouvés\s+6\s+À prouver\s+3/); assert.match(s, /Comptés deux fois\s+3 écarts, impôt : 0\u00a0€\s+1\u202f234\u202f977,34/); assert.match(s, /Mauvaise année\s+1 écart, impôt : voir chaque écart\s+détail/); assert.match(s, /Autres écarts/); assert.match(s, /3 écarts, 2 groupes/); assert.match(s, /Déjà corrigés ou retirés\s+2 écarts/); assert.equal(await p.locator('select').count(), 0);
    await x.attendreVerrou(); await p.locator('button[data-a=groupe]').first().dblclick(); await voir('Valider les 3 malgré l’écart'); await x.attendreVerrou(); await verifier(p, `${t}-2-groupe`); s = await x.texte(); assert.match(s, /1 \/ 4/); assert.match(s, /<b>GRAS<\/b>/); assert.equal(await p.evaluate(() => /** @type {any} */ (window).pirate), undefined); assert.match(s, /Réserve : ZORGLUB/); assert.match(s, /40 % et plus/); assert.equal(await p.locator('input:checked').count(), 3, 'second appui d’un écran à l’autre : aucune coche ne bouge');
    await cocher('Serrure'); await voir('Valider 2 écarts sur 3'); await voir(/1\u202f234\u202f691,34/); await verifier(p, `${t}-3-decochee`); await ouvre('Serrure'); await voir('Un écart a été constaté'); await verifier(p, `${t}-4-detail`); assert.equal(await p.getByRole('button', { name: 'Pas un écart' }).count(), 0, 'sans réserve'); await appuyer('Retour au groupe'); await voir('Valider 2 écarts sur 3');
    await x.attendreVerrou(); await p.getByRole('button', { name: 'Valider 2 écarts sur 3' }).dblclick(); await voir('2 écarts validés'); await voir('Mauvaise année'); assert.equal(x.posts.length, 1); assert.deepEqual(await x.choix(), { A: 'valide', B: 'valide' }); s = await x.texte(); assert.match(s, /2 \/ 4/); assert.match(s, /1 écart\n/); assert.doesNotMatch(s, /0,00|null|undefined/); await verifier(p, `${t}-5-suivant`);
    await appuyer('Plus tard'); await voir('Oublis'); assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.textContent), 'Oublis'); await appuyer(TOUT); await voir('Autres écarts'); await voir('Rien n’est coché'); assert.equal(await p.getByRole('button', { name: 'Aucun écart coché' }).isDisabled(), true); await cocher('Écart F'); await appuyer('Valider'); await voir('Prouvés, 2 groupes à valider (reste 2 écarts)'); await voir('Validé');
    await ouvre('Ce qui manque'); await voir('Rien à valider ici.'); await verifier(p, `${t}-6-manque`); await voir(/Il manque : ZORGLUB/); assert.match(await x.texte(), /1 \/ 2/); assert.equal(await p.locator('input,[data-a=valide],[data-a=valider-groupe]').count(), 0); await ouvre('Tickets'); await voir('Un écart est possible'); assert.equal(await p.locator('[data-a=valide],[data-a=pas-un-ecart]').count(), 0); await appuyer('Retour au groupe'); await appuyer('Groupe suivant'); await voir('Il manque : à préciser'); await voir(/2020-2023/); await appuyer('Retour aux écarts');
    await ouvre('Déjà corrigés ou retirés'); await voir('Vérifié : le montant était juste.'); await verifier(p, `${t}-7-info`); await ouvre('Écart T'); await voir('Retiré de la liste'); s = await x.texte(); assert.doesNotMatch(s, /En cas de contrôle|constaté\n|possible/); assert.equal(await p.locator('[data-a=valide]').count(), 0); await appuyer('Retour à la liste'); await appuyer('Retour aux écarts');
    await appuyer('Choix enregistrés (4)'); await voir('Validés (4)'); await voir('Reste à faire : Écrire au service'); await voir(/pas de total en euros/); await verifier(p, `${t}-8-liste`);
    await appuyer('Annuler : Écart E'); await p.getByRole('button', { name: 'Confirmer l’annulation : Écart E' }).waitFor(); await p.locator('h1').click(); await p.getByRole('button', { name: 'Annuler : Écart E' }).waitFor(); assert.equal(x.posts.length, 3, 'appui ailleurs : désarmé');
    await appuyer('Annuler : Écart E'); await appuyer('Confirmer l’annulation : Écart E'); await voir('Annulation enregistrée'); assert.deepEqual(Object.keys(await x.choix()), ['A', 'B', 'F']); await appuyer('Retour aux écarts'); await ouvre('Oublis'); await voir('Rien n’est coché');
  } finally { await x.fin(); }
});

test('annuler le groupe par le bandeau : tout est retiré en un envoi et le groupe revient', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C', { groupe: 'h' })]);
  try { await x.ouvre('Comptés deux fois'); await x.appuyer(deux); await x.voir('2 écarts validés'); await x.p.evaluate(() => { const b = document.querySelector('[data-a=valider-groupe]'); if (b instanceof HTMLElement) b.click(); }); await x.p.waitForTimeout(200); assert.equal(x.posts.length, 1, 'appui trop rapide sur le groupe suivant : ignoré'); await x.appuyer('Annuler'); await x.voir('Annulation enregistrée'); await x.voir(deux); assert.equal(x.posts.length, 2); assert.deepEqual(await x.choix(), {}); } finally { await x.fin(); }
});

test('« Pas un écart » depuis le détail d’une fiche avec réserve ; tout choisi dit, avec ce qui manque encore', saut, async () => {
  const x = await ouvrir([L('A', { reserve: 'r' }), L('B'), L('P', DOUTE)]);
  try { await x.ouvre('Comptés deux fois'); await x.voir('Réserve : r'); await x.ouvre('Écart A'); await x.appuyer('Pas un écart'); await x.voir('Pas un écart'); await x.voir('Valider malgré l’écart'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart' }); await x.appuyer(TOUT); await x.voir('Tout est choisi'); await x.voir('2 choix enregistrés.'); await x.voir('Ce qui manque'); await verifier(x.p, 'tout-choisi'); } finally { await x.fin(); }
});

test('liste sans groupes : rien coché d’avance ; plus de quatre groupes : quatre, puis tous ; douze fiches défilent', saut, async () => {
  const x = await ouvrir([L('A'), L('B')], { avant: (/** @type {any} */ sc) => sc.charger([L('A'), L('B')], null) });
  try {
    await x.ouvre('Autres écarts'); await x.voir('Rien n’est coché'); const g = [1, 2, 3, 4, 5, 6].map((i) => ({ id: `k${i}`, nom: `Groupe ${i}`, somme: true })); await x.charger([...g.map((y) => L(y.id, { groupe: y.id })), ...Array.from({ length: 11 }, (_y, i) => L(`Z${i}`, { groupe: 'k6' }))], g); await x.p.reload();
    await x.voir('Groupe 4'); assert.doesNotMatch(await x.texte(), /Groupe 5/); await verifier(x.p, 'quatre-groupes'); await x.appuyer('Voir les 2 autres groupes'); await x.ouvre('Groupe 6'); await x.voir('Valider les 12 malgré l’écart'); await verifier(x.p, 'douze'); assert.ok(await x.p.evaluate(() => { const q = /** @type {any} */ (document.querySelector('.q')); return q.scrollHeight > q.clientHeight; }));
  } finally { await x.fin(); }
});

test('clavier : coche à la barre d’espace, foyer gardé ; touche Entrée tenue : un seul envoi, jamais confirmé tout seul', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C', { groupe: 'h' })], { taille: [1440, 900] });
  try { await x.ouvre('Comptés deux fois'); await x.attendreVerrou(); await x.p.getByRole('checkbox', { name: 'Écart A' }).focus(); await x.p.keyboard.press('Space'); await x.voir('Valider 1 écart sur 2'); assert.equal(await x.p.evaluate(() => /** @type {any} */ (document.activeElement).dataset.id), 'A'); await x.p.keyboard.press('Space');
    await x.p.getByRole('button', { name: deux }).focus(); for (let i = 0; i < 6; i++) await x.p.keyboard.down('Enter'); await x.p.keyboard.up('Enter'); await x.voir('Mauvaise année'); await x.p.waitForTimeout(700); assert.equal(x.posts.length, 1);
    await x.appuyer('Retour'); await x.appuyer('Choix enregistrés (2)'); await x.attendreVerrou(); await x.p.getByRole('button', { name: 'Annuler : Écart A' }).focus(); for (let i = 0; i < 12; i++) { await x.p.keyboard.down('Enter'); await x.p.waitForTimeout(80); } await x.p.keyboard.up('Enter'); await x.p.getByRole('button', { name: 'Confirmer l’annulation : Écart A' }).waitFor(); assert.equal(x.posts.length, 1); } finally { await x.fin(); }
});

test('fiche changée, choisie autrement ailleurs ou retirée pendant la visite : rien pour le groupe, la fiche est nommée, les coches gardées', saut, async () => {
  const x = await ouvrir([L('A', { reserve: 'r' }), L('B'), L('C'), L('D')]), trois = 'Valider 3 écarts sur 4';
  try {
    await x.ouvre('Comptés deux fois'); await x.cocher('Écart D'); await x.charger([L('A', { reserve: 'r' }), L('B', { montant: 500 }), L('C'), L('D')]); await x.appuyer(trois); await x.voir('Cet écart a changé'); assert.equal(await x.p.locator('.visee').innerText(), 'Écart B'); await x.voir(/Rien n’est enregistré pour ce groupe/); await x.voir('Valider 2 écarts sur 4'); assert.deepEqual(await x.choix(), {}); await verifier(x.p, 'fiche-changee');
    await x.cocher('Écart B'); const v = (await x.appel('GET', undefined)).c; await x.appel('POST', R.corpsChoix(v.lignes[0], 'pas-un-ecart')); await x.appuyer(trois); await x.voir('Le choix a changé depuis'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart' }); await x.voir('Valider 2 écarts sur 3');
    await x.charger([L('A', { reserve: 'r' }), L('B', { montant: 500 }), L('D')]); await x.appuyer('Valider 2 écarts sur 3'); await x.voir('Écart retiré'); assert.equal(await x.p.locator('.visee').innerText(), 'Écart C'); await x.voir('Valider 1 écart sur 2'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart' });
  } finally { await x.fin(); }
});

test('une fiche déjà rangée à l’identique ailleurs : le bandeau ne compte et n’annule que les autres', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C')]);
  try { await x.ouvre('Comptés deux fois'); await x.voir('Valider les 3'); const v = (await x.appel('GET', undefined)).c; await x.appel('POST', R.corpsChoix(v.lignes[0], 'valide')); await x.appuyer('Valider les 3 malgré l’écart'); await x.voir('2 écarts validés'); await x.appuyer('Annuler'); await x.voir('Annulation enregistrée'); assert.deepEqual(await x.choix(), { A: 'valide' }); } finally { await x.fin(); }
});

test('ancien « pas un écart » à revoir : décoché dans le groupe, avec la mention ; se valide par un geste', saut, async () => {
  const a = L('A', { reserve: 'r' }), x = await ouvrir([L('A', { reserve: 'r', montant: 700 }), L('B')], { avant: (/** @type {any} */ sc) => sc.depot.etatEcrire(CLE_CHOIX, range(a, 'pas-un-ecart')) });
  try {
    await x.ouvre('Comptés deux fois'); await x.voir(/À revoir\. Votre choix d’avant : noté « pas un écart »/); await x.voir('Valider 1 écart sur 2'); await verifier(x.p, 'a-revoir'); await x.appuyer('Valider 1 écart sur 2'); await x.voir('Prouvés, 1 groupe à valider'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart', B: 'valide' });
    await x.ouvre('Comptés deux fois'); await x.cocher('Écart A'); x.etat.post = { avant: [502, 'x'], une: true }; await x.appuyer(TOUT); await x.voir('Enregistrement non confirmé'); await x.appuyer(TOUT); await x.voir('Tout est validé'); assert.equal((await x.choix()).A, 'valide');
  } finally { await x.fin(); }
});

test('choix sur une fiche à prouver, retirée ou illisible : sous « À revoir », annulable, jamais proposé à valider', saut, async () => {
  const a = L('A', DOUTE), b = L('B'), x = await ouvrir([a, L('B', { retire: 'juste' }), { id: 'C' }, { id: 'Z' }], { avant: (/** @type {any} */ sc) => sc.depot.etatEcrire(CLE_CHOIX, { ...range(a), choix: { ...range(a).choix, ...range(b).choix, ...range(L('C')).choix } }) });
  try {
    await x.voir('Rien à valider pour le moment'); await x.voir('3 choix à revoir dans « Choix enregistrés ».'); await x.voir(/2 lignes illisibles ne peuvent pas être montrées/); await verifier(x.p, 'a-revoir-accueil'); await x.appuyer('Choix enregistrés (3)'); await x.voir('À revoir (3)'); for (const m of [/reste à prouver/, /corrigé ou retiré/, /la ligne de cet écart est illisible/]) await x.voir(m);
    for (const id of ['A', 'B', 'C']) { await x.appuyer(`Annuler : Écart ${id}`); await x.appuyer(`Confirmer l’annulation : Écart ${id}`); await x.voir('Annulation enregistrée'); } await x.voir('Aucun choix enregistré.'); await x.charger([]); await x.p.reload(); await x.voir('Aucun écart dans la liste');
  } finally { await x.fin(); }
});

test('réponse perdue : la liste relue tranche, jamais envoyé deux fois ; enregistré = dit, sans « Annuler » ; coches gardées', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C', { groupe: 'h' }), L('D', { groupe: 'h' })]);
  try {
    await x.ouvre('Comptés deux fois'); x.etat.post = { perdre: true, une: true }; await x.appuyer(deux); await x.voir('Mauvaise année'); await x.voir('Choix enregistré'); assert.equal(await x.p.locator('.ann').count(), 0); assert.equal(x.posts.length, 1); assert.deepEqual(await x.choix(), { A: 'valide', B: 'valide' });
    await x.cocher('Écart D'); for (const p of [[502, 'x'], 'coupe']) { x.etat.post = { avant: p }; await x.appuyer('Valider 1 écart sur 2'); await x.voir('Enregistrement non confirmé'); await x.voir(/Il peut encore aboutir/); assert.doesNotMatch(await x.texte(), /pas enregistré/i); await x.voir('Valider 1 écart sur 2'); } x.etat.post = null; await verifier(x.p, 'non-confirme'); assert.deepEqual(await x.choix(), { A: 'valide', B: 'valide' });
    await x.appuyer('Retour'); await x.appuyer('Choix enregistrés (2)'); x.etat.post = { perdre: true, une: true }; await x.appuyer('Annuler : Écart A'); await x.appuyer('Confirmer l’annulation : Écart A'); await x.voir('Annulation enregistrée'); assert.deepEqual(await x.choix(), { B: 'valide' });
  } finally { await x.fin(); }
});

test('annulation perdue : choix encore là = « non confirmée » ; choix devenus illisibles = jamais « annulation enregistrée »', saut, async () => {
  const a = L('A'), x = await ouvrir([a, L('B')], { avant: (/** @type {any} */ sc) => sc.depot.etatEcrire(CLE_CHOIX, range(a)) });
  try {
    await x.voir('Comptés deux fois'); await x.appuyer('Choix enregistrés (1)'); x.etat.post = { avant: [502, 'x'], une: true }; await x.appuyer('Annuler : Écart A'); await x.appuyer('Confirmer l’annulation : Écart A'); await x.voir('Annulation non confirmée');
    await x.attendreVerrou(); await x.p.getByRole('button', { name: 'Annuler : Écart A' }).click(); await x.depot.etatEcrire(CLE_CHOIX, { version: 'x' }); await x.appuyer('Confirmer l’annulation : Écart A'); await x.voir('Pas enregistré'); await x.voir(/choix enregistrés sont illisibles/); assert.doesNotMatch(await x.texte(), /Annulation enregistrée/);
    await x.appuyer('Retour aux écarts'); await x.voir('Liste indisponible'); await x.p.getByRole('button', { name: 'Retour aux papiers' }).waitFor(); await x.depot.etatEcrire(CLE_CHOIX, range(a)); await x.appuyer('Réessayer'); await x.voir('Comptés deux fois');
  } finally { await x.fin(); }
});

test('groupe enregistré, puis une fiche changée ailleurs avant la relecture : « Le choix a changé depuis »', saut, async () => {
  const x = await ouvrir([L('A', { reserve: 'r' }), L('B')]), g = /** @type {(() => void)[]} */ ([]);
  try {
    await x.ouvre('Comptés deux fois'); x.etat.post = { retenir: g, une: true }; await x.appuyer(deux); while (!g.length) await x.p.waitForTimeout(50);
    const v = (await x.appel('GET', undefined)).c; await x.appel('POST', R.corpsChoix(v.lignes[0], 'pas-un-ecart')); g[0](); await x.voir('Le choix a changé depuis'); assert.deepEqual(await x.choix(), { A: 'pas-un-ecart', B: 'valide' });
  } finally { await x.fin(); }
});

test('envoi muet 21 s : « il peut encore aboutir » ; arrivé après coup : liste relue, message ancien retiré, écran du moment gardé', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C', { groupe: 'h' }), L('D', { groupe: 'i' })], { horloge: true }), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.ouvre('Comptés deux fois'); x.etat.post = { tenir: t, une: true }; await x.appuyer(deux); await x.muet(); await x.voir('Enregistrement non confirmé'); await x.voir(/peut encore aboutir/); await x.voir(deux);
    await x.appuyer('Plus tard'); await x.voir('Mauvaise année'); const n = x.etat.lectures; t[0](); while (x.etat.lectures === n) await x.p.waitForTimeout(50); await x.p.waitForTimeout(300); await x.voir('Mauvaise année'); assert.doesNotMatch(await x.texte(), /a changé/); assert.deepEqual(await x.choix(), { A: 'valide', B: 'valide' }); assert.equal(x.posts.length, 1);
    // la réponse tardive porte sur le groupe affiché : dit, puis le suivant
    x.etat.post = { tenir: t, une: true }; await x.appuyer(TOUT); await x.muet(); await x.voir('Enregistrement non confirmé'); t[1](); await x.voir('L’envoi d’avant est enregistré.'); await x.voir('Oublis'); assert.doesNotMatch(await x.texte(), /non confirmé/);
  } finally { await x.fin(); }
});

test('réponse arrivée pendant la relecture : la liste est lue de nouveau avant de conclure ; refus tardif : l’ancien message part', saut, async () => {
  const x = await ouvrir([L('A'), L('B', { groupe: 'h' })], { horloge: true }), t = /** @type {(() => void)[]} */ ([]), g = /** @type {(() => void)[]} */ ([]);
  try {
    // la relecture (d'avant l'écriture) est tenue ; l'écriture et sa réponse arrivent ; puis la relecture
    await x.ouvre('Comptés deux fois'); x.etat.post = { tenir: t, une: true }; await x.appuyer(TOUT); x.etat.get = { retenir: g, une: true }; await x.muet(); while (!g.length) await x.p.waitForTimeout(50); t[0](); await x.p.waitForTimeout(400); g[0](); await x.voir('Mauvaise année'); await x.voir('Validé'); assert.doesNotMatch(await x.texte(), /non confirmé/);
    x.etat.post = { tenir: t, refuser: [423, { ok: false, code: 'sauvegarde' }], une: true }; await x.appuyer(TOUT); await x.muet(); await x.voir('Enregistrement non confirmé'); t[1](); await x.p.getByText('Enregistrement non confirmé').waitFor({ state: 'detached' }); await x.voir('Mauvaise année'); assert.doesNotMatch(await x.texte(), /a changé/); assert.deepEqual(await x.choix(), { A: 'valide' });
  } finally { await x.fin(); }
});

test('envoi muet, puis connexion coupée : le doute reste dit après la relecture ; un choix annulé ailleurs n’est plus proposé à « Annuler »', saut, async () => {
  const x = await ouvrir([L('A'), L('B', { groupe: 'h' })], { horloge: true }), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.ouvre('Comptés deux fois'); x.etat.post = { tenir: t, couper: true }; await x.appuyer(TOUT); await x.muet(); await x.voir('Enregistrement non confirmé'); const n = x.etat.lectures; while (x.etat.lectures === n) { for (const f of t.splice(0)) f(); await x.p.waitForTimeout(50); } await x.p.waitForTimeout(300); await x.voir(/peut encore aboutir/); x.etat.post = null;
    x.etat.post = { tenir: t, une: true }; await x.appuyer(TOUT); await x.muet(); await x.voir('Enregistrement non confirmé'); await x.appuyer('Plus tard'); await x.voir('Mauvaise année'); await x.appuyer(TOUT); await x.p.locator('.ann').waitFor(); const v = (await x.appel('GET', undefined)).c; await x.appel('POST', R.corpsAnnuler('B', v.lignes[1].choix)); for (const f of t.splice(0)) f(); await x.p.locator('.ann').waitFor({ state: 'detached' });
  } finally { await x.fin(); }
});

test('annulation tardive depuis l’accueil : l’écart revient, « Tout est validé » ne reste pas', saut, async () => {
  const x = await ouvrir([L('A')], { horloge: true }), t = /** @type {(() => void)[]} */ ([]);
  try {
    await x.ouvre('Comptés deux fois'); await x.appuyer(TOUT); await x.voir('Tout est validé'); await x.appuyer('Choix enregistrés (1)'); await x.voir('Validés (1)'); x.etat.post = { tenir: t, une: true }; await x.appuyer('Annuler : Écart A'); await x.appuyer('Confirmer l’annulation : Écart A'); await x.muet(); await x.voir('Annulation non confirmée'); await x.voir(/Elle peut encore aboutir/);
    await x.appuyer('Retour aux écarts'); await x.voir('Tout est validé'); t[0](); await x.voir('Prouvés, 1 groupe à valider'); assert.doesNotMatch(await x.texte(), /Tout est validé/); assert.deepEqual(await x.choix(), {});
  } finally { await x.fin(); }
});

test('filtre par entité : adresse en minuscules, nombres et groupes de l’entité, fin qui dit ce qui reste ailleurs ; entité inconnue dite', saut, async () => {
  const x = await ouvrir([L('A'), L('B', { entite: 'Fizz' }), L('C', { entite: 'Fizz', groupe: 'h' })], { suite: '?e=fizz&an=2031' });
  try {
    await x.voir('Prouvés, 2 groupes à valider'); assert.equal(await x.p.locator('select').inputValue(), 'Fizz'); await verifier(x.p, 'filtre'); await x.ouvre('Comptés deux fois'); assert.doesNotMatch(await x.texte(), /Écart A/); await x.appuyer(TOUT); await x.voir('Mauvaise année'); await x.appuyer(TOUT);
    await x.voir('Terminé pour Fizz'); await x.voir('Reste 1 écart à valider pour les autres entités.'); await x.appuyer('Voir les autres entités'); await x.ouvre('Comptés deux fois'); await x.voir(/ZORG, Bien Un, 2031/); await x.appuyer('Retour'); await x.p.locator('select').selectOption('Fizz'); await x.voir('Terminé pour Fizz');
    await x.p.goto(x.url.replace('fizz', 'autre')); await x.voir('Aucun écart pour cette entité'); await verifier(x.p, 'entite-inconnue'); await x.p.locator('select').selectOption('ZORG'); await x.voir('Prouvés, 1 groupe à valider');
    await x.p.goto(x.url); await x.voir('Terminé pour Fizz'); await x.appuyer('Retour'); await x.voir('ailleurs'); assert.match(x.p.url(), /\/compta\?e=fizz&o=2&an=2031$/);
  } finally { await x.fin(); }
});

test('lecture en panne, coupée, illisible ou muette : dit, « Réessayer » reprend, jamais « aucun écart » ; liste pas chargée dite', saut, async () => {
  const x = await ouvrir(null, { horloge: true, suite: '?e=zorg' });
  try {
    await x.voir('La liste des écarts n’est pas encore chargée.'); assert.equal(await x.p.locator('select').count(), 0); await verifier(x.p, 'pas-chargee'); await x.charger([L('A')]);
    for (const p of [[503, { message: 'La base ne répond pas.' }], [200, ''], [200, { code: null }], 'coupe']) { x.etat.get = { avant: p }; await x.p.reload(); await x.voir(/La liste n’a pas pu être lue/); await x.p.getByRole('link', { name: 'Retour aux papiers' }).waitFor(); assert.doesNotMatch(await x.texte(), /Aucun écart/); }
    x.etat.get = { tenir: [] }; await x.p.reload(); await x.muet(); await x.voir(/trop de temps/); x.etat.get = null; await x.p.getByRole('button', { name: 'Réessayer' }).click(); await x.voir('Comptés deux fois');
  } finally { await x.fin(); }
});

test('relecture en panne après un envoi : contrôlé dès que la liste est lue ; sauvegarde en retard : « Pas enregistré », rien pour le groupe', saut, async () => {
  const x = await ouvrir([L('A'), L('B'), L('C', { groupe: 'h' }), L('D', { groupe: 'h' })]);
  try {
    await x.ouvre('Comptés deux fois'); x.etat.get = { avant: [503, {}] }; await x.appuyer(deux); await x.voir(/sera contrôlé dès que la liste sera lue/); x.etat.get = null; await x.p.getByRole('button', { name: 'Réessayer' }).click(); await x.voir('Mauvaise année'); await x.voir('2 écarts validés'); assert.equal(x.posts.length, 1);
    for (const [n, code, mot] of /** @type {[number, string, string][]} */ ([[423, 'sauvegarde', 'Pas enregistré'], [503, 'occupe', 'Pas enregistré'], [503, 'ecriture-ratee', 'Enregistrement non confirmé']])) { x.etat.post = { avant: [n, { ok: false, code }], une: true }; await x.appuyer(deux); await x.voir(mot); await x.voir(deux); }
  } finally { await x.fin(); }
});

test('session finie pendant la visite : « Reconnectez-vous », rien de dit enregistré', saut, async () => {
  const x = await ouvrir([L('A')]);
  try { await x.ouvre('Comptés deux fois'); x.etat.post = x.etat.get = { avant: [401, { code: 'login' }] }; await x.appuyer(TOUT); await x.voir(/Reconnectez-vous/); assert.doesNotMatch(await x.texte(), /enregistré/i); assert.deepEqual(await x.choix(), {}); } finally { await x.fin(); }
});
