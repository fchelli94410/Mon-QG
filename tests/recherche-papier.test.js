// Lot SJ-2b (23/12/2026) : résultat final de la recherche d'un papier, rangé par le robot « Classement » (recherche-papier:<an>).
// Module pur, op du serveur, étape « pièces » de bout en bout sur un monde inventé. Aucun nom ni montant réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { construireRecherche, controlerRecherche, envoyerRecherche, LIBELLE_MAX } from '../compta/preuves/recherche-papier.js';
import { etapePieces, JUGE_PIECES } from '../compta/preuves/pieces-classement.mjs';
import { cleFouille, creerCache, sha256 } from '../compta/preuves/cache-robot.js';
import { requetesMails } from '../api/_compta_mails.js';
import { lirePieceJointe } from '../compta/preuves/pj.js';
import { repondreCacheRobot } from '../api/_compta_cache_robot.js';
import { rangerRecherche } from '../api/_compta_recherche.js';
import { depotMemoire } from '../api/_pieces.js';
import { porteEcriture } from '../api/_porte.js';

const AN = 2031, R = 'a'.repeat(64);
const id = (/** @type {number} */ n, part = 0) => `banque-x|${R}|${n}#${part}`;
const L = (/** @type {number} */ n, /** @type {number} */ montant, /** @type {string} */ libelle, date = '2031-03-10', part = 0) => ({ id: id(n, part), date, montant, libelle, regle: 'r' });
const base = (/** @type {any} */ o = {}) => construireRecherche({ attendues: [L(1, -1000, 'CB ALPHA')], verdicts: [{ ligne: id(1), verdict: 'aProuver', raison: 'aucune-piece' }], mails: new Map([[id(1), { complet: true, avecMontant: 0 }]]), dossiersComplets: true, pagesBlanches: 0, requetes: 'req-1', closes: new Set([id(1)]), ...o });
const porte = async () => ({ ok: true });

test('résultat fini : toutes les listes lues, aucun mail au montant', () => {
  const v = base();
  assert.deepEqual(v, { v: 1, requetes: 'req-1', dossiers: true, pages_blanches: false, lignes: [{ id: id(1), ligne: cleFouille(L(1, -1000, 'CB ALPHA')), etat: 'aucune-piece', complet: true, close: true, avec: 0 }] });
  assert.equal(controlerRecherche(v, JUGE_PIECES), true);
});

test('page blanche ou dossier non lu : dossiers faux, la fouille finie de la ligne reste dite', () => {
  const v = (/** @type {string} */ raison) => [{ ligne: id(1), verdict: 'aProuver', raison }];
  const a = base({ pagesBlanches: 1, verdicts: v('pages-blanches') }), b = base({ dossiersComplets: false, verdicts: v('pieces-non-toutes-lues') });
  assert.deepEqual([a.dossiers, a.pages_blanches, a.lignes[0].complet, b.dossiers, b.pages_blanches, b.lignes[0].complet], [false, true, true, false, false, true]);
  assert.ok(controlerRecherche(a, JUGE_PIECES) && controlerRecherche(b, JUGE_PIECES));
});

test('ligne reliée, ligne jamais fouillée, part de carte : toutes présentes, jamais « finies »', () => {
  const att = [L(1, -1000, 'A'), L(2, -2000, 'B'), L(3, -3000, 'C', '2031-03-10', 1), L(3, -4000, 'D', '2031-03-10', 2)];
  const v = base({ attendues: att, mails: new Map(), closes: new Set([id(1)]), verdicts: [{ ligne: id(1), verdict: 'reliee', regle: 'facture-datee-mot' }, { ligne: id(2), verdict: 'aProuver', raison: 'montant-seul' }, { ligne: id(3, 1), verdict: 'aProuver', raison: 'plusieurs-biens' }, { ligne: id(3, 2), verdict: 'aProuver', raison: 'mails-non-fouilles' }] });
  assert.deepEqual(v.lignes.map((x) => [x.id, x.etat, x.complet, x.close, x.avec]), [[id(1), 'facture-datee-mot', false, false, 0], [id(2), 'montant-seul', false, false, 0], [id(3, 1), 'plusieurs-biens', false, false, 0], [id(3, 2), 'mails-non-fouilles', false, false, 0]]);
  assert.equal(controlerRecherche(v, JUGE_PIECES), true);
});

test('libellé très long : empreinte sur les 500 premiers caractères ; liste vide acceptée', () => {
  const long = 'X'.repeat(700), v = base({ attendues: [L(1, -1000, long)] });
  assert.equal(LIBELLE_MAX, 500); assert.equal(v.lignes[0].ligne, cleFouille(L(1, -1000, long.slice(0, 500))));
  assert.equal(controlerRecherche(base({ attendues: [], verdicts: [] }), JUGE_PIECES), true);
});

test('schéma fermé : tout écart de forme est refusé', () => {
  const x = base(), l = x.lignes[0], non = (/** @type {any} */ v, /** @type {string} */ quoi) => assert.equal(controlerRecherche(v, JUGE_PIECES), false, quoi);
  non(null, 'vide'); non([], 'tableau'); non({ ...x, plus: 1 }, 'champ inconnu'); non({ ...x, v: 2 }, 'version'); non({ ...x, requetes: '' }, 'requêtes absentes'); non({ ...x, requetes: undefined }, 'requêtes indéfinies');
  non({ ...x, dossiers: 1 }, 'dossiers'); non({ ...x, lignes: {} }, 'lignes'); non({ ...x, lignes: [l, l] }, 'doublon'); non({ ...x, dossiers: true, pages_blanches: true }, 'pages blanches et dossiers complets');
  for (const [k, v] of /** @type {[string, any][]} */ ([['id', `banque-x|releve.pdf|1#0`], ['id', `${id(1)}x`], ['id', `${'b'.repeat(200)}|${R}|1#0`], ['ligne', 'zz'], ['etat', 'fini'], ['complet', 1], ['close', null], ['avec', -1], ['avec', 1.5], ['libelle', 'x']])) non({ ...x, lignes: [{ ...l, [k]: v }] }, `${k} ${v}`);
  non({ ...x, lignes: [{ ...l, complet: false }] }, 'aucune-piece sans fouille finie'); non({ ...x, lignes: [{ ...l, avec: 1 }] }, 'aucune-piece avec un mail'); non({ ...x, dossiers: false }, 'aucune-piece sans tous les dossiers');
  for (const y of [{ etat: 'mails-non-finis' }, { etat: 'mails-non-fouilles' }, { etat: 'mails-non-finis', complet: false, avec: 1 }, { etat: 'montant-dans-un-mail' }]) non({ ...x, lignes: [{ ...l, ...y }] }, `contradiction ${JSON.stringify(y)}`);
  const n = (/** @type {number} */ k) => ({ ...x, lignes: Array.from({ length: k }, (_, i) => ({ ...l, id: id(i) })) });
  assert.equal(controlerRecherche(n(5000), JUGE_PIECES), true); non(n(5001), 'trop de lignes');
  non(x.lignes, 'lignes seules'); assert.equal(controlerRecherche(x, null), false, 'sans liste fermée : refus');
});

// ---------- op du serveur ----------
const NOW = () => '2031-04-01T02:00:00.000Z';
test('op : rangé sous une clé par an, daté par le serveur, remplacé en entier, réponse sans identifiant', async () => {
  const depot = depotMemoire(), o = { depot, porte, maintenant: NOW };
  const r = await rangerRecherche({ an: AN, resultat: base() }, o);
  assert.deepEqual(r, { ok: true, lignes: 1 }); assert.deepEqual(await depot.etatLire('recherche-papier:2031'), { ...base(), le: NOW() });
  await rangerRecherche({ an: AN, resultat: base() }, o); assert.equal((await depot.etatLire('recherche-papier:2031')).lignes.length, 1);
  await rangerRecherche({ an: AN + 1, resultat: base({ attendues: [], verdicts: [] }) }, o);
  assert.deepEqual([(await depot.etatLire('recherche-papier:2031')).lignes.length, (await depot.etatLire('recherche-papier:2032')).lignes.length], [1, 0]);
  await rangerRecherche({ an: AN, resultat: base({ attendues: [], verdicts: [] }) }, o); assert.equal((await depot.etatLire('recherche-papier:2031')).lignes.length, 0, 'remplacé en entier');
});

test('op : schéma, année, sauvegarde, base en panne, relecture différente : code seul, rien de faux', async () => {
  const depot = depotMemoire();
  const f = (/** @type {any} */ b, /** @type {any} */ o = {}) => rangerRecherche(b, { depot, porte, maintenant: NOW, ...o }), bon = { an: AN, resultat: base() };
  for (const b of [null, {}, { ...bon, an: '2031' }, { ...bon, an: 1999 }, { ...bon, plus: 1 }, { an: AN, resultat: { ...base(), le: 'x' } }]) assert.deepEqual(await f(b), { ok: false, code: 'schema' });
  assert.deepEqual(await f(bon, { porte: () => porteEcriture({ lire: async () => ({ quand: '2031-01-01T00:00:00Z' }), maintenant: Date.parse('2031-01-03T00:00:00Z') }) }), { ok: false, code: 'sauvegarde' });
  assert.deepEqual(await f(bon, { porte: () => porteEcriture({ lire: async () => { throw new Error('délai'); } }) }), { ok: false, code: 'ecriture' });
  assert.equal(await depot.etatLire('recherche-papier:2031'), null, 'rien écrit');
  assert.deepEqual(await f(bon, { depot: { ...depot, etatLire: depot.etatLire, etatEcrire: async () => { throw new Error('base 500 secret'); } } }), { ok: false, code: 'ecriture' });
  assert.deepEqual(await f(bon, { depot: { etatLire: async () => null, etatEcrire: async () => {} } }), { ok: false, code: 'ecriture' }, 'relecture vide');
});

test('op : la base rend les clés dans un autre ordre, même contenu = rangé', async () => {
  /** @type {any} */ let garde = null;
  const envers = (/** @type {any} */ v) => (Array.isArray(v) ? v.map(envers) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, envers(x)])) : v);
  const depot = { etatLire: async () => envers(garde), etatEcrire: async (/** @type {string} */ _c, /** @type {any} */ v) => { garde = v; } };
  assert.deepEqual(await rangerRecherche({ an: AN, resultat: base() }, { depot, porte, maintenant: NOW }), { ok: true, lignes: 1 });
});

test('op réservée au robot « Classement », avant le jeton OneDrive', () => {
  assert.match(readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), /if \(!opAutorisee\([^\n]*send\(res, 403, \{[^}]*code: 'refuse' \}\)/, 'refus d\'accès : code dit, pas trois essais');
  const s = readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8'), i = s.indexOf("op === 'recherchepapier'");
  assert.ok(i > 0 && i < s.indexOf("import('./_tri.js')"), 'avant jetonServeur');
  assert.match(s.slice(i, i + 700), /compta-classement\\\.yml@refs/);
});

// ---------- envoi du robot ----------
const DEL = { essai: 50, pauses: [1, 1] };
test('envoi : 3 essais au plus ; schéma, sauvegarde et refus ne sont pas réessayés ; muet dit', async () => {
  const f = async (/** @type {any[]} */ rep, r = base()) => { let n = 0; const x = await envoyerRecherche({ an: AN, resultat: r, juge: JUGE_PIECES, appel: async () => { const y = rep[Math.min(n++, rep.length - 1)]; if (y instanceof Error) throw y; return y; }, delais: DEL }); return [x, n]; };
  const ok = { ok: true, lignes: 1 };
  assert.deepEqual(await f([ok]), [{ ok: true, code: null }, 1]);
  assert.deepEqual(await f([{ ok: false, erreur: 'réponse illisible (504)' }, new Error('fetch failed'), ok]), [{ ok: true, code: null }, 3]);
  assert.deepEqual(await f([{ ok: false, erreur: 'x 12345' }]), [{ ok: false, code: 'muet' }, 3]);
  assert.deepEqual(await f([{ ok: false, code: 'ecriture' }]), [{ ok: false, code: 'ecriture' }, 3]);
  for (const code of ['schema', 'sauvegarde', 'refuse']) assert.deepEqual(await f([{ ok: false, code }]), [{ ok: false, code }, 1]);
  assert.deepEqual(await f([{ ok: true, lignes: 0 }]), [{ ok: false, code: 'muet' }, 3], 'compte différent : pas rangé');
  assert.deepEqual(await f([{ ok: false, code: 'mot du serveur' }]), [{ ok: false, code: 'muet' }, 3], 'code hors liste');
  assert.deepEqual(await f([null]), [{ ok: false, code: 'muet' }, 3]);
  assert.deepEqual(await f([ok], /** @type {any} */ ({ ...base(), requetes: '' })), [{ ok: false, code: 'schema' }, 0], 'hors schéma : jamais envoyé');
  const minuteries = () => process.getActiveResourcesInfo().filter((x) => x === 'Timeout').length, avant = minuteries();
  await envoyerRecherche({ an: AN, resultat: base(), juge: JUGE_PIECES, appel: async () => ok, delais: { essai: 300, pauses: [1] } }); assert.equal(minuteries(), avant, 'aucun délai ne retient le robot');
  let n = 0; assert.deepEqual(await envoyerRecherche({ an: AN, resultat: base(), juge: JUGE_PIECES, appel: () => { n++; return new Promise(() => {}); }, delais: { essai: 5, pauses: [1, 1] } }), { ok: false, code: 'muet' }); assert.equal(n, 3);
});

// ---------- étape « pièces » de bout en bout ----------
const attendues = [L(1, -4595, 'PRLV FOURNISSEUR ALPHA'), L(2, -12000, 'CB BETA'), L(3, -3330, 'CB DELTA'), L(4, -999, 'CB GAMMA'), L(5, -777, 'CB OMEGA', '2031-03-20')]; // inventé
async function etape(/** @type {any} */ o = {}) {
  const depot = depotMemoire(), journal = /** @type {string[]} */ ([]), /** @type {any[]} */ ordre = [];
  const fichiers = new Map([['B1', { dossier: 'BienA', nom: '2031-03 - Fournisseur Alpha - Facture.pdf', t: 'Fournisseur Alpha SA facture total 45,95 EUR' }], ...(o.plus || [])]);
  const appel = async (/** @type {string} */ q, /** @type {any} */ corps) => {
    const u = new URLSearchParams(q), op = String(u.get('op')); ordre.push(op);
    if (op === 'recherchepapier') return o.recherche ? o.recherche() : JSON.parse(JSON.stringify(await rangerRecherche(JSON.parse(JSON.stringify(corps)), { depot, porte, maintenant: NOW })));
    if (op === 'cacherobot') return repondreCacheRobot(corps, { depot, porte });
    if (op === 'piecesbiens') { const t = [...fichiers].map(([i, f]) => ({ id: i, dossier: f.dossier, nom: f.nom, modifie: '2031-03-05T10:00:00Z' })); return o.listeEnPanne ? { ok: false, erreur: 'panne' } : { ok: true, pieces: t.filter((x) => /^\d{4}/.test(x.nom)), horsNom: t.filter((x) => !/^\d{4}/.test(x.nom)), dossiersEnErreur: o.dossiersEnErreur || 0, dossiersNonLus: 0 }; }
    if (op === 'piecebien') { const b = Buffer.from(fichiers.get(String(u.get('id')))?.t ?? ''); return { ok: true, empreinte: sha256(b), parties: 1, contenu: b.toString('base64') }; }
    if (op === 'piecesrobot') return { ok: true, rangees: corps.fichiers.length, refusees: 0, non_relues: 0, textes_gardes: corps.fichiers.length };
    if (op === 'mailspieces') {
      if (corps.lignes[0].id === id(4)) return { ok: false, erreur: 'panne' };
      return { ok: true, coupes: 'taille', resultats: corps.lignes.map((/** @type {any} */ l) => (l.id === id(3) || l.id === id(5) ? { id: l.id, mails: 1, avecMontant: 0, complet: false, completSiLues: true, aLire: [{ m: 'M', pj: l.id === id(3) ? 'P3' : 'P5', ext: 'pdf', ko: 10, genre: 'fichier' }] } : { id: l.id, mails: 0, avecMontant: 0, complet: true })) };
    }
    if (op === 'mailpj') { if (u.get('pj') === 'P5') return { ok: false, erreur: 'Outlook 404' }; const b = Buffer.from('Delta facture total 33,30 EUR'); return { ok: true, empreinte: sha256(b), parties: 1, contenu: b.toString('base64') }; }
    return { ok: false, erreur: `op inattendue ${op}` };
  };
  const plein = 'x'.repeat(50);
  const r = /** @type {any} */ (await etapePieces({ an: AN, attendues: o.attendues || attendues, inter: { piecesBiens: {} }, appel, cache: creerCache({ appel }), versions: { lecture: 'lec-1', fouille: o.fouille ?? 'req-1' }, log: (l) => journal.push(l), horloge: () => Date.parse(o.jour || '2031-12-01T08:00:00Z'), delais: { recherche: DEL },
    lecteurs: { pdf: (b) => ({ texte: `${plein} ${b}`, relues: 0, nonLues: 0, ...(o.vierges ? { vierges: 1 } : {}) }), pj: (b, ext) => lirePieceJointe(b, ext, { pdf: (x) => ({ texte: `${plein} ${x}`, complet: true }), image: (x) => x.toString('utf8') }) } }));
  return { r, journal, ordre, rangee: await depot.etatLire(`recherche-papier:${AN}`) };
}

test('étape : résultat FINAL rangé (pièce jointe comprise), après le jugement, toutes les lignes', async () => {
  const { r, journal, ordre, rangee } = await etape();
  assert.deepEqual(r.recherche, { ok: true, code: null }); assert.equal(ordre.at(-1), 'recherchepapier');
  assert.deepEqual(rangee.lignes.map((/** @type {any} */ x) => [x.id, x.etat, x.complet, x.close, x.avec > 0]), [[id(1), 'piece-nom-mot', false, false, false], [id(2), 'aucune-piece', true, true, false], [id(3), 'montant-dans-un-mail', false, true, true], [id(4), 'mails-non-fouilles', false, false, false], [id(5), 'mails-non-finis', false, true, false]]);
  assert.deepEqual([rangee.requetes, rangee.dossiers, rangee.pages_blanches], ['req-1', true, false]);
  assert.deepEqual(rangee.lignes.map((/** @type {any} */ x) => x.etat), r.jp.verdicts.map((/** @type {any} */ x) => x.raison || x.regle), 'le mot du juge, jamais recalculé');
  assert.ok(journal.some((l) => /^recherche des papiers rangée en base : 5 ligne/.test(l)), journal.join('\n'));
  assert.ok(!journal.some((l) => l.includes(R) || /ALPHA|OMEGA/.test(l)), 'aucun identifiant ni libellé au journal');
  assert.ok(!/ALPHA|BETA|4595|45,95|Facture/i.test(JSON.stringify(rangee)), 'aucun libellé, montant ni nom de document en base');
});

test('étape : fenêtre des mails encore ouverte, document au nom sans date, page blanche, dossier en erreur', async () => {
  const etat = (/** @type {any} */ x, n = 2) => { const l = x.rangee.lignes.find((/** @type {any} */ y) => y.id === id(n)); return [l.etat, l.complet, l.close]; };
  const au = requetesMails(attendues[1]).au, lendemain = new Date(Date.parse(au) + 86400000).toISOString().slice(0, 10);
  assert.deepEqual(etat(await etape({ jour: `${au}T08:00:00Z` })), ['aucune-piece', true, false], 'dernier jour de la fenêtre : un mail peut encore arriver');
  assert.deepEqual(etat(await etape({ jour: `${lendemain}T08:00:00Z` })), ['aucune-piece', true, true]);
  assert.deepEqual(etat(await etape({ plus: [['B2', { dossier: 'BienA', nom: 'scan.pdf', t: 'total 120,00 EUR' }]] }))[0], 'nom-non-date');
  const v = await etape({ vierges: true }); assert.deepEqual([v.rangee.dossiers, v.rangee.pages_blanches, ...etat(v)], [false, true, 'pages-blanches', true, true]);
  const d = await etape({ dossiersEnErreur: 1 }); assert.deepEqual([d.rangee.dossiers, ...etat(d)], [false, 'pieces-non-toutes-lues', true, true]);
});

test('étape : rangement en échec = un code, jugement inchangé ; liste indisponible = rien d\'envoyé ; version absente = schéma', async () => {
  const bon = await etape(), ko = await etape({ recherche: () => ({ ok: false, erreur: 'réponse illisible (500)' }) });
  assert.deepEqual(ko.r.recherche, { ok: false, code: 'muet' }); assert.deepEqual(ko.r.jp, bon.r.jp); assert.equal(ko.rangee, null);
  const l = await etape({ listeEnPanne: true }); assert.equal(l.r.recherche, undefined); assert.ok(!l.ordre.includes('recherchepapier'));
  const s = await etape({ fouille: '' }); assert.deepEqual(s.r.recherche, { ok: false, code: 'schema' }); assert.ok(!s.ordre.includes('recherchepapier'));
  const m = await etape({ attendues: [{ ...attendues[1], id: 'banque-x|releve.pdf|2#0' }] }); assert.deepEqual(m.r.recherche, { ok: false, code: 'schema' });
});

test('classement.mjs compte un seul écart bloquant quand le rangement a échoué', () => {
  const s = readFileSync(new URL('../compta/preuves/classement.mjs', import.meta.url), 'utf8');
  assert.equal(s.split('ep.recherche').length - 1 >= 1, true);
  assert.match(s, /if \(ep\.recherche && !ep\.recherche\.ok\) \{ bloquants\+\+; console\.log\(`ÉCART recherche des papiers non rangée en base/);
});

test('réglages embarqués en ligne : aucun module du serveur ne lit un fichier par createRequire(...)(\'...\'), que Vercel n\'embarque pas', () => {
  const lire = (/** @type {string} */ d) => readdirSync(new URL(d, import.meta.url), { recursive: true }).map(String).filter((f) => /\.js$/.test(f) || (!d.includes('compta') && f.endsWith('.mjs') && !f.includes('node_modules'))).map((f) => [d + f, readFileSync(new URL(d + f, import.meta.url), 'utf8')]);
  const vus = [...lire('../api/'), ...lire('../compta/'), ...lire('../robots/'), ...lire('../pc/')]; // compta/*.mjs : robots seulement, jamais servis en ligne
  assert.ok(vus.length > 100);
  assert.deepEqual(vus.filter(([, s]) => /createRequire\(import\.meta\.url\)\(/.test(s)).map(([f]) => f), []);
});
