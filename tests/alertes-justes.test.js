// Lot alertes-justes (23/12/2026) : le bandeau dit la vraie situation (panne, arrêté exprès, à régler) sans perdre une alerte ; la
// réussite d'un robot ferme l'alerte de la même société et de la même année, même écrite autrement ; une société mal saisie
// arrête le robot à son premier geste, sans alerte. Données inventées, base en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { alerte, retabli } from '../api/_garde.js';
import { REGLES, cibleAlerte } from '../api/_cible_alerte.js';
import { SUSPENDUS, arreteExpres } from '../api/_departs_robots.js';
import { CLE_JOURNAL_TECHNIQUE, pannesEcran } from '../api/_coeur/technique.js';
import { ENTITES } from '../api/_compta_journal.js';
import { SAISIE_REFUSEE } from '../compta/preuves/annees.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { bandeauPannes } from '../public/accueil.js';

const WF = new URL('../.github/workflows/', import.meta.url);
const wf = (/** @type {string} */ f) => readFileSync(new URL(f, WF), 'utf8');
const nomDe = (/** @type {string} */ f) => (/^name: (.*)$/m.exec(wf(f)) || [])[1];
const neuf = () => coeur({ qui: 'garde', base: baseMemoire(), aujourdhui: () => '2026-12-22' });
const deps = (/** @type {any} */ k, o = {}) => ({ k, quand: '2026-12-22', noterJournal: async () => {}, ...o });
const texte = (/** @type {string} */ h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const J = 'Journal de banque (compta)', R = { robots: [J], an: 2025, entites: ['LMNP', 'FCI', 'CHELSY', 'perso'] };

/** Alertes ouvertes, puis un passage réussi ; rend ce qui reste. @param {string[]} ratees @param {string} reussi @param {any} [regles] */
async function reste(ratees, reussi, regles = R) {
  const k = neuf();
  for (const robot of ratees) await alerte({ robot, lien: 'l' }, deps(k, { regles: R }));
  await retabli({ robot: reussi }, { k, regles });
  return (await pannesEcran(k.base)).map((p) => p.robot).sort();
}

test('fermeture : même société, même année, même mal écrite ; toute autre cible reste ouverte', async () => {
  const autres = [`${J} · FCI · 2026`, `${J} · FCI · 2026 · charge`, `${J} · FCI · charge`, `${J} · 2026`, J].sort();
  assert.deepEqual(await reste([`${J} · FCI`, ...autres], `${J} · FCI · 2025`), autres);
  assert.deepEqual(await reste([`${J} · chelsy`, `${J} · FCI`], `${J} · CHELSY · 2025`), [`${J} · FCI`]);
  assert.deepEqual(await reste([`${J} · FCI · 2025`], `${J} · FCI`), [], 'dans l’autre sens aussi');
  assert.deepEqual(await reste([J, `${J} · FCI`], `${J} · 2025`), [`${J} · FCI`], 'la nuit = 2025 des appartements');
  assert.deepEqual(await reste([`${J} · FCI · 2025 · essai`], `${J} · FCI · 2025`), [`${J} · FCI · 2025 · essai`]);
  assert.deepEqual(await reste([`${J} · FCII`], `${J} · FCI`), [`${J} · FCII`], 'société inconnue : jamais devinée');
});

test('fermeture : l’année jugée change, une vieille alerte n’est pas fermée par la nouvelle année', async () => {
  const an2026 = { ...R, an: 2026 };
  assert.deepEqual(await reste([`${J} · FCI`], `${J} · FCI · 2026`, an2026), [`${J} · FCI`]);
  assert.deepEqual(await reste([`${J} · FCI`], `${J} · FCI · 2025`, an2026), []);
});

test('fermeture : une alerte ouverte avant ce lot (sans cible gardée) se ferme aussi', async () => {
  const k = neuf();
  await alerte({ robot: `${J} · chelsy`, lien: 'l' }, deps(k, { regles: R }));
  const v = (await k.base.etats(CLE_JOURNAL_TECHNIQUE))[''];
  assert.equal(v.lignes[0].cible, `${J} · CHELSY · 2025`);
  await k.base.etatEcrire(CLE_JOURNAL_TECHNIQUE, { lignes: v.lignes.map((/** @type {any} */ l) => { const { cible: _c, ...x } = l; return x; }) });
  await retabli({ robot: `${J} · CHELSY · 2025` }, { k, regles: R });
  assert.deepEqual(await pannesEcran(k.base), []);
});

test('fermeture : un robot sans cible comparable ferme son seul nom ; réglages illisibles = nom exact', async () => {
  const tous = ['Robots des sites LMNP · orange', 'Tri des mails', `${J} · FCI`];
  assert.deepEqual(await reste(tous, 'Sauvegarde de la base'), [...tous].sort());
  assert.deepEqual(await reste(tous, 'Tri des mails'), [`${J} · FCI`, 'Robots des sites LMNP · orange']);
  assert.deepEqual(await reste(tous, 'Robots des sites LMNP'), [...tous].sort());
  const k = neuf(), vide = { robots: [], an: 0, entites: [] };
  await alerte({ robot: `${J} · FCI`, lien: 'l' }, deps(k, { regles: vide }));
  await retabli({ robot: `${J} · FCI · 2025` }, { k, regles: vide });
  assert.equal((await pannesEcran(k.base)).length, 1);
  assert.equal(cibleAlerte(null, R), null); assert.equal(cibleAlerte('Tri des mails', R), null);
});

test('réglages : les robots comparés sont exactement les workflows qui jugent l’année de la config', () => {
  const lanceurs = readdirSync(WF).filter((f) => f.endsWith('.yml') && /annees\.mjs --an=/.test(wf(f))).map(nomDe);
  assert.deepEqual([...REGLES.robots].sort(), lanceurs.sort());
  assert.deepEqual([...REGLES.entites].sort(), [...ENTITES].sort()); assert.match(String(REGLES.an), /^\d{4}$/);
});

test('lancement : société inconnue des comptes suivis, à la lettre près = arrêt avant toute lecture, mot tapé jamais recopié', () => {
  const lancer = (/** @type {string[]} */ ...a) => { const r = spawnSync('node', ['compta/preuves/annees.mjs', '--an=', '--date=', ...a], { cwd: new URL('../', import.meta.url).pathname, encoding: 'utf8' }); return { code: r.status, sortie: r.stdout, erreur: r.stderr }; };
  for (const e of ['', ...ENTITES]) { const r = lancer('--entite=' + e); assert.deepEqual([r.code, r.sortie], [0, `an=${REGLES.an}\n`], e); }
  for (const e of ['Xyz', ENTITES[0].toLowerCase(), ENTITES[0] + ' ', ENTITES[0] + '=x', '2025', 'charge']) {
    const r = lancer('--entite=' + e);
    assert.deepEqual([r.code, r.sortie], [1, ''], 'aucune année donnée : les étapes suivantes sont sautées'); assert.ok(r.erreur.includes(`::error::${SAISIE_REFUSEE}\n`)); assert.ok(!r.erreur.includes(e + '\n') && !/Xyz/.test(r.erreur));
  }
  assert.equal(lancer().code, 0, 'les deux autres robots n’envoient pas de société');
  const y = wf('compta-journal.yml'), etapes = y.slice(y.indexOf('    steps:')).split(/\n {6}- /).slice(1);
  const i = etapes.findIndex((e) => /annees\.mjs --an="\$AN" --date="\$DATE" --entite="\$ENTITE" >>/.test(e));
  assert.match(etapes[i], /\n {10}ENTITE: \$\{\{ inputs\.entite \}\}\n/, 'la saisie arrive au contrôle');
  assert.ok(i > 0 && etapes.slice(0, i).every((e) => /^uses: actions\/(checkout|setup-node)@/.test(e) || /\n {8}run: node scripts\/garde-fou\.mjs debut-compta$/.test(e.trimEnd())
    || /^name: Appli de secours prête, [^\n]*\n( {8}#[^\n]*\n)+ {8}if: inputs\.par_le_secours == 'oui' [^\n]*\n {8}run: node scripts\/secours\.mjs --pret$/.test(e.trimEnd())
    || /^name: FEC seul[^\n]*\n( {8}#[^\n]*\n)+ {8}if: inputs\.fec_seul != ''\n(?: {8,}[^\n]*\n)* {8}run: node compta\/preuves\/fec-seul\.mjs [^\n]*$/.test(e.trimEnd())), 'premier geste du robot, après le garde-fou des offres gratuites (il ne lit que GitHub)');
  for (const e of etapes.slice(i + 1)) if (/if: always\(\)/.test(e) && !/annees\.mjs --limite|actions\/compte-compta/.test(e)) assert.match(e, /if: always\(\) && steps\.annee\.outputs\.an != ''/, 'sautée (sauf l’année en retard, vraie alerte : 2e erreur) si la saisie est refusée : ' + e.slice(0, 60));
});

const LE = Date.parse('2026-12-22T21:34:00Z'), H = 3600e3;
const S = { le: '2026-12-22T21:34:00Z', jusqu_au: '2027-01-05T06:00:00Z', raison: 'essai inventé', robots: ['controles-nuit.yml', 'compta-journal.yml'], noms: { 'controles-nuit.yml': 'Contrôles de nuit', 'compta-journal.yml': J } };
/** @param {[string, number][]} alertes nom et heure du raté @param {any} [o] */
async function ecran(alertes, { suspendus = S, maintenant = LE + 8 * H, repris = undefined, casse = false } = {}) {
  const base = baseMemoire();
  await base.etatEcrire(CLE_JOURNAL_TECHNIQUE, { lignes: alertes.map(([nom, t], i) => ({ id: 'a' + i, cle: 'a' + i, statut: 'ouverte', titre: `Robot « ${nom} » en panne`, source_id: `alerte:${nom}:2026-12-22`, date: '2026-12-22', cree_le: new Date(t).toISOString(), maj_le: new Date(t).toISOString() })) });
  if (repris) await base.etatEcrire('robots:etat', { repris: { le: S.le, robots: repris } });
  if (casse) { const lire = base.etats.bind(base); base.etats = async (/** @type {string} */ k) => { if (k === 'robots:') throw new Error('illisible'); return lire(k); }; }
  return (await pannesEcran(base, { maintenant, suspendus })).map((p) => p.genre);
}
const C = 'Contrôles de nuit';
test('genre : raté avant l’arrêt = arrêté exprès ; raté après, repassé, arrêt fini, liste vide ou état illisible = panne', async () => {
  assert.deepEqual(await ecran([[C, LE - H]]), ['arrete']);
  assert.deepEqual(await ecran([[`${J} · FCI`, LE - H]]), ['arrete'], 'le nom fixe, sans la cible');
  assert.deepEqual(await ecran([[`${J} · FCI`, LE + H]]), ['panne'], 'encore dans la liste, mais rallumé et raté de nouveau');
  assert.deepEqual(await ecran([[C, LE - H], [C, LE + H]]), ['panne'], 'le plus grave gagne');
  assert.deepEqual(await ecran([[C, LE + H], [C, LE - H]]), ['panne'], 'dans les deux sens');
  assert.deepEqual(await ecran([[C, LE - H]], { repris: ['controles-nuit.yml'] }), ['panne']);
  assert.deepEqual(await ecran([[C, LE - H]], { repris: ['compta-journal.yml'] }), ['arrete']);
  assert.deepEqual(await ecran([[C, LE - H]], { casse: true }), ['panne']);
  assert.deepEqual(await ecran([[C, LE - H]], { maintenant: Date.parse(S.jusqu_au) }), ['panne']);
  for (const suspendus of [{}, { ...S, robots: [] }, { ...S, noms: undefined }]) assert.deepEqual(await ecran([[C, LE - H]], { suspendus }), ['panne']);
  assert.deepEqual(await ecran([['Contrôles de nuit bis', LE - H]]), ['panne'], 'nom exact');
  assert.equal(arreteExpres(C, NaN, LE + H, S), null, 'date illisible = panne');
  // même jour, même robot : la 2e panne réutilise la ligne de la 1re (cree_le ancien, maj_le neuf)
  const base = baseMemoire(), ligne = { id: 'a', cle: 'a', statut: 'ouverte', titre: `Robot « ${C} » en panne`, source_id: `alerte:${C}:2026-12-22`, date: '2026-12-22', cree_le: new Date(LE - H).toISOString(), maj_le: new Date(LE + H).toISOString() };
  await base.etatEcrire(CLE_JOURNAL_TECHNIQUE, { lignes: [ligne] });
  assert.deepEqual((await pannesEcran(base, { maintenant: LE + 8 * H, suspendus: S })).map((p) => p.genre), ['panne'], 'raté de nouveau après l’arrêt');
});

test('genre : la place de la base est « à régler », avec sa vraie alerte', async () => {
  const k = neuf();
  await alerte({ robot: 'Place de la base de données', lien: '', detail: '9 Mo', continu: true }, deps(k));
  assert.deepEqual((await pannesEcran(k.base)).map((p) => [p.robot, p.genre]), [['Place de la base de données', 'regler']]);
});

test('bandeau : dit la vraie situation, garde chaque ligne ; que des pannes = texte d’avant', () => {
  const p = (/** @type {string} */ robot, /** @type {any} */ genre, depuis = '2026-12-22') => ({ robot, genre, depuis });
  const b = (/** @type {any[]} */ ...pannes_robots) => texte(bandeauPannes({ pannes_robots }));
  assert.equal(b(p(C, 'arrete'), p('Place de la base', 'regler')), '1 robot arrêté exprès, 1 point à régler « Contrôles de nuit » : arrêté exprès, raté depuis le 22/12 « Place de la base » : à régler, depuis le 22/12');
  assert.equal(b(p('A', 'panne'), p('B', 'panne'), p('C', 'arrete')), '2 robots en panne, 1 robot arrêté exprès « A » depuis le 22/12 « B » depuis le 22/12 « C » : arrêté exprès, raté depuis le 22/12');
  assert.equal(b(p('A', 'arrete'), p('B', 'arrete')).split(' «')[0], '2 robots arrêtés exprès');
  assert.equal(b(p('A', 'regler', ''), p('B', 'regler', '')), '2 points à régler « A » : à régler « B » : à régler');
  assert.equal(b(p('A', 'arrete', '')), '1 robot arrêté exprès « A » : arrêté exprès');
  assert.equal(b(p('A', 'inconnu')), 'Robot en panne « A » depuis le 22/12', 'genre inconnu = panne');
  assert.equal(b(p('A', undefined), p('B', 'panne')), '2 robots en panne « A » depuis le 22/12 « B » depuis le 22/12');
});

test('vraie liste des robots arrêtés : chacun a son nom exact de workflow', () => {
  assert.deepEqual(SUSPENDUS.noms || {}, Object.fromEntries((SUSPENDUS.robots || []).map((f) => [f, nomDe(f)])));
});
