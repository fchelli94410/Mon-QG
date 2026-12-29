// Lot secrets-justes-1 (29/12/2026) : l'alerte « secret trouvé » de la sauvegarde ne compte plus une ligne de texte relue, connue par
// son empreinte rangée en base, ni deux formes fermées (fichier compressé, repère de suivi des dossiers). Aucun vrai secret ne doit
// passer au travers : tous les secrets ci-dessous sont inventés et doivent être vus. Le masquage ne change pas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { casesSecretes, pageSauvegarde, signaler } from '../api/_garde.js';
import { coeur } from '../api/_coeur/index.js';
import { baseMemoire } from '../api/_coeur/base.js';
import { ouvertesTechniques } from '../api/_coeur/technique.js';
import { secretsProbables, masquerTexte, masquerObjet } from '../api/_secret.js';
import { aucune, motifsCase, preparerListe, lireRelus, listeDe, reglageRelus, LONGUEUR_MIN } from '../api/_secret_relu.js';
import { empreinteRegles } from '../scripts/copie-nouveau.mjs';
import { repondre } from '../scripts/lire-base.mjs';

const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
const RELUE = 'Reçu : question sur les mots de passe du site : facture de la box du mois de mai'; // inventé
const AUTRE = 'Carte professionnelle, code : 4821 5530, délivrée par la chambre de commerce'; // inventé
const liste = (/** @type {string[]} */ ...t) => preparerListe(t.map((x) => ({ sha: sha(x), longueur: x.length })));
const de = (/** @type {string[]} */ ...t) => { const l = liste(...t); return /** @type {any} */ (listeDe(l.texte, l.empreinte)); };
const comptees = (/** @type {any} */ v, /** @type {any} */ r) => casesSecretes(v, '', 0, r).filter((c) => !c.relue);
// SECRETS INVENTÉS : tous doivent être comptés, avec ou sans liste
const JWT = 'eyJ' + 'hbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJlLWludmVudGVl', CLE = 'sk-' + 'inventee0123456789abcdefgh';
const SECRETS = ['mot de passe : soleil94', 'mdp Hunter2xyz', 'Le mot de passe Free est Hunter2xyz', 'mot de passe\nsoleil94', 'mot de passe :\r\nsoleil94', 'digicode 4B7291', 'code PIN 4821', 'code : 482155', 'mdp=' + 'a1'.repeat(900),
  'https://x.fr/mdp/' + 'Soleil94'.repeat(200), 'carte 4111 1111 1111 1111', 'CB Visa, cvv 123', JWT, CLE, `Bearer ${'Ab3'.repeat(10)}`, '-----BEGIN ' + 'PRIVATE KEY-----\nMIIinvente\nAAAA\n-----END PRIVATE KEY-----',
  JSON.stringify({ ['api_' + 'key']: 'abc123' + 'def456' }), 'https://x.fr/?access_token=Hunter2xyz', 'mot de passe correct horse battery staple', 'code wifi maison tigre rouge'];

test('la ligne relue et les textes d’essai sont bien comptés sans la liste (sinon l’essai ne prouve rien)', () => {
  for (const t of [RELUE, AUTRE]) { assert.ok(t.length >= LONGUEUR_MIN); assert.ok(secretsProbables(t).length, t); assert.equal(comptees(t, aucune()).length, 1); }
});
test('ligne relue identique : marquée « relue », pas comptée, ailleurs aussi ; un signe changé ou un mot de passe au bout : comptée', () => {
  const R = de(RELUE);
  assert.deepEqual(casesSecretes({ titre: RELUE }, '', 0, R), [{ champ: 'titre', motif: 'valeur après un séparateur', relue: true }]);
  assert.equal(comptees({ meta: { a: ['x', `début\n${RELUE}\nfin`] } }, R).length, 0);
  for (const t of [RELUE + ' ', RELUE + ' soleil94', RELUE.replace('mai', 'mars'), RELUE + '\r', ' ' + RELUE, JSON.stringify({ t: RELUE })]) assert.equal(comptees(t, R).length, 1, t);
  assert.equal(comptees(AUTRE, R).length, 1, 'une autre ligne reste comptée');
});
test('secrets inventés : tous comptés, seuls, à côté d’une ligne relue, avant ou après elle', () => {
  const R = de(RELUE, AUTRE);
  for (const s of SECRETS) for (const t of [s, `${RELUE}\n${s}`, `${s}\n${RELUE}`, `${AUTRE}\n${s}\n${RELUE}`]) {
    assert.ok(secretsProbables(s).length, `essai utile : ${s.slice(0, 40)}`);
    const c = comptees({ t }, R); assert.equal(c.length, 1, t.slice(0, 160));
    for (const m of secretsProbables(s)) assert.ok(c[0].motif.includes(m), `${m} dit : ${s.slice(0, 40)}`);
  }
});
test('mot-clé sur la ligne d’avant, ligne relue ailleurs : comptée', () => {
  const nue = 'https://exemple.fr/page-tres-longue/avec-des-mots/et-encore', R = de(nue); // 40 signes et plus, rien de secret seule
  assert.ok(!secretsProbables(nue).length); const t = `mot de passe :\n${nue}`; assert.ok(secretsProbables(t).length); assert.equal(comptees(t, R).length, 1);
});
test('mot-clé sur la ligne d’avant, puis une ligne relue qui a déjà son propre passage : la ligne entière est une valeur, comptée', () => {
  const t = `mot de passe :\n${RELUE}`; assert.ok(secretsProbables(t).length); assert.equal(comptees(t, de(RELUE)).length, 1);
});
test('jeton ou clé dans une ligne relue : toujours compté ; faux numéro de carte : relu', () => {
  for (const s of [JWT, CLE, 'https://x.fr/?access_token=Hunter2xyz', JSON.stringify({ ['api_' + 'key']: 'abc123' + 'def456' })]) { const l = `Une ligne assez longue pour la liste, avec ${s}`; assert.equal(comptees(l, de(l)).length, 1, l); }
  const c = 'Référence du dossier cb 4111111111111111 imprimée au bas de la page'; assert.deepEqual(secretsProbables(c), ['numéro de carte']); assert.equal(comptees(c, de(c)).length, 0);
});
test('ligne trop courte : refusée à la préparation, sans effet même si elle est dans la liste', () => {
  const c = 'mot de passe : soleil94'; assert.throws(() => liste(c), /courte/);
  assert.equal(comptees(c, { alea: 'a', lignes: new Set([sha(`a\n${sha(c)}`)]) }).length, 1);
  assert.throws(() => preparerListe([{ sha: 'x', longueur: 60 }]), /empreinte/);
});
test('fichier compressé en un seul bloc : hasard pas compté ; jeton compté ; bloc faux, coupé, collé, ou coupé par un signe : comme avant', () => {
  const bloc = /** @type {string} */ ((() => { for (let i = 0; i < 4000; i++) { const b = gzipSync(Buffer.from(Array.from({ length: 700 }, (_, k) => sha(`${i}-${k}`)).join(''), 'hex')).toString('base64'); if (secretsProbables(b).length) return b; } })());
  assert.ok(bloc, 'un bloc où un mot-clé tombe par hasard');
  const R = aucune(); assert.deepEqual(motifsCase(bloc, R), { comptes: [], relus: [] });
  for (const reste of [Buffer.from('mdp/Soleil94/inv'), Buffer.alloc(9)]) { const t = Buffer.concat([Buffer.from(bloc, 'base64'), reste]).toString('base64'); assert.deepEqual(motifsCase(t, R).comptes, secretsProbables(t), 'octets de trop après le fichier'); }
  for (const t of [bloc.slice(0, -40), bloc.replace(/=*$/, '') + '/mdp/Soleil94', bloc.replace(/^H4sI/, 'H4sJ'), `${bloc} `, bloc.slice(0, 600) + ':' + bloc.slice(600), bloc.slice(0, 600) + '\n' + bloc.slice(600), `"${bloc}"`, `mdp ${bloc}`])
    assert.deepEqual(motifsCase(t, R).comptes, secretsProbables(t), t.slice(0, 12));
});
test('jeton ou clé dans un vrai fichier compressé : compté, seul le mot-clé tombé par hasard ne l’est pas', () => {
  const cle = '//' + 'AIza' + 'Inventee0123456789abcdefghijklmnopqr//', brut = Buffer.concat([Buffer.alloc(1200, 7), Buffer.from(cle + '+mdp/Soleil94+++', 'base64')]); let vus = 0;
  for (let k = 0; k < 3; k++) { // fin choisie pour un bloc sans « = » au bout
    const s = gzipSync(Buffer.concat([brut, Buffer.alloc(30 + k, 7)]), { level: 0 }).toString('base64'); if (s.endsWith('=')) continue;
    vus++; assert.ok(s.includes(cle)); assert.equal(secretsProbables(s).length, 2, 'le mot-clé et la clé'); assert.deepEqual(motifsCase(s, aucune()), { comptes: ['clé Google'], relus: [] });
  }
  assert.equal(vus, 1);
});
test('très gros textes : jugés vite, sans erreur, comptés', () => {
  const t = 'Zz' + 'a1B2_c3-'.repeat(8), R = de(RELUE), debut = Date.now();
  const longue = 'code : 482155, '.repeat(64_000);
  for (const g of [longue, `${'<a href="x"> '.repeat(80_000)}https://x.fr/?token=${t}`, Array.from({ length: 4000 }, (_, i) => `https://x.fr/${i}?token=${t}`).join(' '), 'mdp Hunter2xyz ; '.repeat(200)]) assert.ok(motifsCase(g, R).comptes.length);
  assert.ok(Date.now() - debut < 8000, `${Date.now() - debut} ms`);
  const enorme = `https://graph.microsoft.com/v1.0/root/delta?token=${'a1B2_c3-'.repeat(800_000)}`;
  assert.equal(motifsCase(enorme, R).comptes.length, 1, 'adresse énorme : comptée, sans erreur');
});
test('repère de suivi des dossiers : pas compté ; toute autre adresse : comptée', () => {
  const t = 'Zz' + 'a1B2_c3-'.repeat(8), bon = `https://graph.microsoft.com/v1.0/me/drive/root/delta?token=${t}`, R = aucune();
  assert.ok(secretsProbables(bon).length); assert.equal(comptees({ suite: bon }, R).length, 0);
  assert.equal(comptees({ suite: bon.replace('?', '?$select=id,name,parentReference&') }, R).length, 0, 'forme vue en base');
  for (const u of [`https://graph.microsoft.com.x.fr/v1.0/me/drive/root/delta?token=${t}`, `https://graph.microsoft.com@x.fr/v1.0/root/delta?token=${t}`, `https://qui@graph.microsoft.com/v1.0/root/delta?token=${t}`, `https://graph.microsoft.com:8443/v1.0/root/delta?token=${t}`,
    `http://graph.microsoft.com/v1.0/root/delta?token=${t}`, `https://graph.microsoft.com/v1.0/root/liste?token=${t}`, `https://graph.microsoft.com/v1.0/x?a=/delta&token=${t}`, `https://x.fr/?u=https://graph.microsoft.com/v1.0/root/delta?token=${t}`, `https://x.fr/?u=https://graph.microsoft.com/${'a'.repeat(200 - 'https://graph.microsoft.com//delta?token='.length)}/delta?token=${t}`, `${bon}&token=${t}`,
    `${bon}&access_token=${t}`, 'https://graph.microsoft.com/v1.0/root/delta?token=Hunter2xyz', `https://graph.microsoft.com\\v1.0/root/delta?token=${t}`, `${bon}&sig=abc`, `${bon}%26password%3DSoleil94`, `${bon}&%74oken=Soleil94`, `voir ${bon}`, `https://graph.microsoft.com/v1.0/x?password=Soleil94&u=/delta?token=${t}`, `${bon}/${CLE}`, `${bon}\nmdp Soleil94`, `https://graph.microsoft.com/v1.0/root/delta?token=${JWT}`]) assert.equal(comptees({ u }, R).length, 1, u);
});
test('noms de champs, réglages et tables copiées telles quelles : comme avant', async () => {
  const l = 'note PIN 4821, un nom de champ assez long pour entrer dans la liste', R = de(l, RELUE);
  assert.equal(comptees({ [l]: 'x' }, R).length, 1, 'nom de champ toujours compté');
  assert.deepEqual(casesSecretes({ t: RELUE }), [{ champ: 't', motif: 'valeur après un séparateur' }], 'sans liste donnée : règle d’avant');
  const p = await pageSauvegarde('compta_lignes', '', async () => Object.assign([{ id: 1, t: RELUE }], { total: 1 }), null, async () => R);
  assert.equal(p.secrets_copie_exacte, 1);
});
test('page de sauvegarde : relues marquées et hors du total, masquées pareil, jamais dans la note de la base ; liste lue seulement si besoin', async () => {
  const R = de(RELUE), kv = new Map(), base = { etats: async () => ({}), etatEcrire: async (/** @type {string} */ c, /** @type {any} */ v) => { kv.set(c, v); } };
  let lues = 0; const relus = async () => { lues++; return R; };
  const lignes = [{ id: 'a', titre: RELUE }, { id: 'b', titre: 'rien', detail: 'mdp Hunter2xyz' }], lire = async () => Object.assign(structuredClone(lignes), { total: 2 });
  const avant = await pageSauvegarde('qg_taches', '', lire, null), p = await pageSauvegarde('qg_taches', '', lire, base, relus);
  assert.deepEqual([avant.masquees, p.masquees, p.relues, lues], [2, 1, 1, 1]); assert.equal(p.masquees_toutes, avant.masquees_toutes);
  assert.deepEqual(p.lignes, avant.lignes); assert.deepEqual(p.lignes, lignes.map((x) => masquerObjet(x))); assert.ok(!JSON.stringify(p).includes('Hunter2xyz'));
  assert.deepEqual(p.cases.map((c) => [c.id, !!c.relue]), [['a', true], ['b', false]]); assert.deepEqual([...kv.values()][0].cases.map((/** @type {any} */ c) => c.id), ['b']);
  await pageSauvegarde('qg_taches', '', async () => Object.assign([{ id: 'c', titre: 'rien' }], { total: 1 }), null, relus); assert.equal(lues, 1, 'aucune case : liste pas lue');
});
test('liste : lue par sa clé exacte ; absente, fausse, illisible, base muette ou réglage absent : liste vide, dite, sans lever', async () => {
  const l = liste(RELUE), bonne = { cle: l.cle, valeur: { texte: l.texte } }, /** @type {string[]} */ dits = [], dire = (/** @type {string} */ t) => { dits.push(t); };
  const lire = (/** @type {any} */ lignes) => lireRelus(async (q) => { assert.deepEqual(q, { quoi: 'page', table: 'qg_etat', apres: 'zz:textes-relus' }); if (lignes instanceof Error) throw lignes; return lignes; }, { empreinte: l.empreinte, dire });
  const ok = await lire({ lignes: [{ cle: 'zz:textes-relus:' + 'a'.repeat(64), valeur: {} }, bonne, { cle: 'zz:zz', valeur: 1 }] }); assert.equal(ok.lignes.size, 1); assert.equal(comptees(RELUE, ok).length, 0); assert.equal(dits.length, 0);
  for (const x of [{ lignes: [] }, {}, null, new Error('PRIVE'), { lignes: [{ ...bonne, valeur: { texte: l.texte + ' ' } }] }, { lignes: [{ ...bonne, valeur: null }] }]) { dits.length = 0; assert.equal(comptees(RELUE, await lire(x)).length, 1); assert.equal(dits.length, 1); assert.ok(!dits[0].includes('PRIVE')); }
  for (const e of ['', null, 'x']) { let appels = 0; const v = await lireRelus(async () => { appels++; return {}; }, { empreinte: /** @type {any} */ (e), dire }); assert.equal(v.lignes.size, 0); assert.equal(appels, 0); }
  assert.equal(listeDe('{"alea":1}', sha('{"alea":1}')), null);
  assert.equal(reglageRelus(new URL('file:///absent.json')), null); assert.equal(reglageRelus(new URL('../CLAUDE.md', import.meta.url)), null);
  assert.match(String(reglageRelus()), /^[0-9a-f]{64}$/, 'config/secrets-relus.json porte l’empreinte de la liste, rien d’autre');
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(new URL('../config/secrets-relus.json', import.meta.url), 'utf8'))).sort(), ['_note', 'empreinte']);
});
test('la liste rangée passe dans la copie sans être masquée ni comptée', async () => {
  const l = liste(...Array.from({ length: 80 }, (_, i) => `ligne inventée numéro ${i}, assez longue pour entrer dans la liste`)), p = await pageSauvegarde('qg_etat', '', async () => Object.assign([{ cle: l.cle, valeur: { texte: l.texte }, maj: 'x' }], { total: 1 }), null);
  assert.deepEqual(p.lignes, [{ cle: l.cle, valeur: { texte: l.texte }, maj: 'x' }]); assert.equal(p.masquees_toutes, 0);
});
test('robot : une page par le relais, liste demandée une fois, un seul essai court ; liste muette : la page sort quand même', async () => {
  const /** @type {any[]} */ vus = [], dem = (/** @type {boolean} */ muette) => async (/** @type {any} */ q, /** @type {any} */ env) => {
    vus.push([q, env]); if (q.apres === 'zz:textes-relus') { if (muette) throw new Error('muette'); return { lignes: [] }; }
    return { lignes: [{ id: 'a', titre: RELUE }], total: 1 };
  };
  const dire = console.error; console.error = () => {};
  try { for (const m of [false, true]) { vus.length = 0; const r = await repondre({ quoi: 'sauvegarde', table: 'qg_taches' }, /** @type {any} */ (dem(m))); assert.equal(r.masquees, 1); assert.equal(vus.length, 2); assert.equal(vus[1][1].LIRE_ESSAIS, '1'); assert.ok(Number(vus[1][1].LIRE_DELAI) <= 20_000); } } finally { console.error = dire; }
});
test('règles de la copie : la liste et son module y sont ; un fichier absent ne fait pas échouer la sauvegarde', () => {
  const s = readFileSync(new URL('../scripts/copie-nouveau.mjs', import.meta.url), 'utf8'); for (const f of ['api/_secret_relu.js', 'config/secrets-relus.json']) assert.ok(s.includes(`'${f}'`), f);
  const un = empreinteRegles(), deux = empreinteRegles(['api/_garde.js', 'config/absent.json']); assert.match(un, /^[0-9a-f]{64}$/); assert.match(deux, /^[0-9a-f]{64}$/); assert.notEqual(deux, empreinteRegles(['api/_garde.js']));
});
test('le masquage ne change pas : relue ou non, tout reste masqué', () => {
  for (const t of [RELUE, AUTRE, ...SECRETS]) assert.notEqual(masquerTexte(t).texte, t, t.slice(0, 40));
});
test('le texte de l’alerte elle-même ne compte pas comme un secret (il est rangé en base, relu la nuit suivante)', async () => {
  const c = coeur({ base: baseMemoire(), aujourdhui: () => '2026-12-07', qui: 'garde' }), noter = async () => {};
  await signaler({ sujet: 'secret-sauvegarde', detail: 'qg_etat (3), qg_taches (1)' }, { k: c, quand: '2026-12-07', noterJournal: noter });
  const [l] = await ouvertesTechniques(c.base); assert.match(l.titre, /qg_etat/); assert.deepEqual(secretsProbables(`${l.titre}\n${l.detail || ''}`), []);
});
