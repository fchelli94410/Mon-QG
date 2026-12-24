// Audit 8 du 05/12/2026 : échec silencieux d'une source → écran vert. Famille corrigée :
//  G1. chiffresLMNP ne gardait que (await lireCommun(at)).base : « incomplet » (fichier Données communes en 503) et
//      « ignorees » (correction « 6.392 » écartée) étaient jetés, une exception de controleCommun donnait coherence = []
//      en silence → « Chiffres communs ✅ », fiable true, alors que la vraie valeur diffère.
//      Désormais : sourceCommune + sourcesNonLues dans la réponse, fiable = false, bandeau orange sur Impôt, Déclaration,
//      Chiffres, Tout et sur la carte LMNP de « Mes comptes » ; jamais « Chiffres communs ✅ ».
//  G2. Fichier « Provisions N-1 » : `.catch(() => null)` prenait une panne OneDrive pour « pas de provisions » → contrôle
//      « provision redéduite » sauté, autocontrôle vert. Panne = source non lue (404 = pas de fichier, sans alerte).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { testVraisLmnp } from './aide-reglages-prives.js';
import { registreEssai, essaiVraiRegistre } from './aide-registre.js';

const L = await import('../api/_lmnp.js');
const C = await import('../api/_commun.js');
const S = await import('../api/_lmnp_sources.js');
const REG0 = registreEssai();
const nomCommun = C.FICHIER.split('/').pop();
const PLOMBIER = ['2026-01-20', 'Montévrain', 'Entretien', 'Plombier Zed', 'Réparation fuite', 480, 480, 'Charge', 'Rangé', ''];

// Faux OneDrive : registre 2026 (prêt LCL au montant de la base déjà dans la copie), fichier commun et provisions réglables
function fauxFetch({ commun = { status: 404 }, provisions = { status: 404 }, plus = [] } = {}) {
  const REG = JSON.parse(JSON.stringify(REG0));
  REG.Charges.push(...plus); // 05/12 (faille A13) : la copie à jour contient déjà les lignes LCL du studio
  const appels = { n: 0 };
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    const rep = (status, body) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } });
    const m = /worksheets\('([^']+)'\)\/usedRange/.exec(u);
    if (m) appels.n++;
    if (m && REG[m[1]]) return rep(200, { values: REG[m[1]] });
    if (u.includes(nomCommun)) return rep(commun.status, commun.body || {});
    if (u.includes('Provisions N-1.json')) return rep(provisions.status, provisions.body || {});
    return rep(404, {});
  };
  return appels;
}
const lire = async (o) => { const avant = globalThis.fetch; try { fauxFetch(o); const d = await L.chiffresLMNP('t', { an: 2026, frais: true }); return { d, p: L.projeter(d, { tmi: 30 }) }; } finally { globalThis.fetch = avant; } };
const sansBruit = async (f) => { const w = console.warn; console.warn = () => {}; try { return await f(); } finally { console.warn = w; } };

essaiVraiRegistre(testVraisLmnp)('G1 : fichier commun absent (404) = pas de correction, aucune alerte, fiable', async () => {
  const { d, p } = await sansBruit(() => lire({}));
  assert.equal(d.sourceCommune, undefined);
  assert.equal(d.sourcesNonLues, undefined);
  assert.ok(d.coherence.length && d.coherence.every((x) => x.ok));
  assert.equal(p.fiable, true);
  assert.deepEqual(p.sourcesNonLues, []);
});

test('G1 : fichier commun en 503 → incomplet relayé, fiable false, jamais vert', async () => {
  const { d, p } = await sansBruit(() => lire({ commun: { status: 503 } }));
  assert.equal(d.incomplet, true);
  assert.equal(d.sourceCommune.incomplet, true);
  assert.match(d.sourcesNonLues[0], /Base commune non lue/);
  assert.equal(p.fiable, false, 'contrôle sur les chiffres de départ : pas fiable');
  assert.equal(p.sourceCommune.incomplet, true);
  assert.deepEqual(p.sourcesNonLues, d.sourcesNonLues);
});

essaiVraiRegistre(testVraisLmnp)('G1 : correction ambiguë « 6.392 » écartée → ignorees relayé, fiable false', async () => {
  const { d, p } = await sansBruit(() => lire({ commun: { status: 200, body: { 'flux.loyer_bureau_sm_fci.annees.2026': { valeur: '6.392' } } } }));
  assert.equal(d.ignorees.length, 1);
  assert.equal(d.ignorees[0].valeur, '6.392');
  assert.match(d.sourcesNonLues[0], /Correction de la base commune ignorée .*« 6\.392 »/);
  assert.ok(d.coherence.every((x) => x.ok), 'la cohérence sur le chiffre de départ paraît juste…');
  assert.equal(p.fiable, false, '… mais le résultat n\'est pas fiable');
  // correction lisible « 6 392 » : prise en compte, l'écart sort (comportement attendu, sans alerte de source)
  const ok = await sansBruit(() => lire({ commun: { status: 200, body: { 'flux.loyer_bureau_sm_fci.annees.2026': { valeur: '6 392' } } } }));
  assert.equal(ok.d.sourceCommune, undefined);
  assert.ok(ok.d.coherence.some((x) => !x.ok && x.attendu === 639200));
  assert.equal(ok.p.fiable, false);
});

test('G1 : contrôle commun en échec (exception) → echec relayé, plus de coherence = [] silencieuse', async () => {
  const avant = globalThis.fetch;
  try {
    fauxFetch({});
    const r = await sansBruit(() => S.coherenceCommune('t', { biens: 5 }, 2026));
    assert.deepEqual(r.coherence, []);
    assert.ok(r.sourceCommune.echec);
    assert.match(r.sourceCommune.message, /Contrôle avec la base commune en échec/);
  } finally { globalThis.fetch = avant; }
  // reconnexion OneDrive : remonte telle quelle (pas avalée en alerte)
  try {
    globalThis.fetch = async () => ({ status: 401, ok: false, json: async () => ({}) });
    await assert.rejects(() => S.coherenceCommune('t', { biens: [] }, 2026), (e) => e.reconnect === true);
  } finally { globalThis.fetch = avant; }
});

test('G1 : rien n\'est gardé en cache quand une source n\'a pas été lue', async () => {
  const avant = globalThis.fetch;
  try {
    const appels = fauxFetch({ commun: { status: 503 } });
    await sansBruit(() => L.chiffresLMNP('t', { an: 2026, frais: true }));
    const n = appels.n;
    await sansBruit(() => L.chiffresLMNP('t', { an: 2026 }));
    assert.ok(appels.n > n, 'relu au lieu du cache');
  } finally { globalThis.fetch = avant; }
});

test('G2 : Provisions N-1 en panne → source non lue (avant : contrôle sauté, vert)', async () => {
  const prov = [{ fournisseur: 'Plombier Zed', montant: 480, compte: '408' }];
  const lu = await sansBruit(() => lire({ provisions: { status: 200, body: prov }, plus: [PLOMBIER] }));
  // D260 (15/12/2026) : année ouverte : la provision lue est extournée au 01/01 contre la facture payée (la charge est de N-1)
  const ext = lu.d.cloture.ecritures.find((e) => e.type === 'extourne');
  assert.ok(ext && ext.montant === -48000 && ext.bien === 'Montévrain', 'fichier lu : la provision est reprise au 01/01');
  assert.ok(!lu.d.autocontrole.anomalies.some((a) => a.code === 'provision_rededuite'), 'reprise passée : plus de constat');
  const panne = await sansBruit(() => lire({ provisions: { status: 503 }, plus: [PLOMBIER] }));
  assert.ok(!panne.d.cloture.ecritures.some((e) => e.type === 'extourne'), 'le fichier n\'a pas pu être lu : rien repris…');
  assert.ok(panne.d.sourcesNonLues.some((x) => /Provisions N-1/.test(x)));
  assert.equal(panne.p.fiable, false, '… donc pas fiable');
  assert.equal(panne.d.sourceCommune, undefined);
  // fichier absent (404) : pas de provisions, pas d'alerte
  const absent = await sansBruit(() => lire({ plus: [PLOMBIER] }));
  assert.equal(absent.d.sourcesNonLues, undefined);
});

// ---------- Écrans ----------
const front = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
const bloc = front.slice(front.indexOf('  const nonFiable'), front.indexOf("  // Avertissement : reports de l'année passée"));
const { nonFiable, alerteSources, bandeauNePasDeclarer } = new Function('esc', bloc + 'return { nonFiable, alerteSources, bandeauNePasDeclarer };')((x) => String(x));
const corps = (nom) => front.slice(front.indexOf(`function ${nom}(`), front.indexOf('\n  }\n', front.indexOf(`function ${nom}(`)));

test('G1 : écran LMNP — bandeau orange « Base commune non lue / correction ignorée » sur les 4 écrans, jamais ✅', () => {
  const c = { erreurs: [], autocontrole: { ok: true }, coherence: [{ ok: true }], sourceCommune: { incomplet: true }, sourcesNonLues: ['Base commune non lue (OneDrive ne répond pas)'] };
  assert.equal(nonFiable(c), true);
  assert.equal(bandeauNePasDeclarer(c), '', 'orange, pas rouge');
  assert.match(alerteSources(c), /bloc alerte.*⚠ Base commune non lue \/ correction ignorée — vérifier avant de déclarer/s);
  assert.match(alerteSources({ sourcesNonLues: ['Fichier « Provisions N-1 » non lu'] }), /Source non lue — vérifier avant de déclarer/);
  assert.equal(alerteSources({ sourcesNonLues: [] }), '');
  for (const v of ['vueImpot', 'vueDeclaration', 'vueChiffres', 'vueTout']) assert.match(corps(v), /\$\{alerteSources\(c\)\}/, v);
  // « Chiffres communs ✅ » impossible quand la base n'a pas été lue
  const bc = corps('blocCoherence');
  assert.match(bc, /nl = !!c\.sourceCommune/);
  assert.match(bc, /\$\{nl \? '⚠ base commune non lue \/ correction ignorée' : ko \?/);
  assert.match(bc, /x\.ok && !nl \? '✅'/);
  const eur = (n) => String(n), esc = (x) => String(x);
  const blocCoherence = new Function('eur', 'esc', bc + '\n  }\nreturn blocCoherence;')(eur, esc);
  const h = blocCoherence({ coherence: [{ ok: true, bien: 'Saint-Maurice', libelle: 'Loyer FCI', attendu: 1, registre: 1, ecart: 0 }], sourceCommune: { ignorees: [{}] } });
  assert.doesNotMatch(h, /✅/);
  assert.match(blocCoherence({ coherence: [{ ok: true, bien: 'x', libelle: 'y', attendu: 1, registre: 1, ecart: 0 }] }), /outils ✅/);
});

test('G1 : carte LMNP de « Mes comptes » — base non lue = vérifier avant de déclarer', () => {
  const src = fs.readFileSync(new URL('../public/comptes.js', import.meta.url), 'utf8');
  const debut = src.indexOf('  const doutesLMNP');
  const doutesLMNP = new Function(src.slice(debut, src.indexOf('\n  function resumeDe', debut)) + '\nreturn doutesLMNP;')();
  assert.deepEqual(doutesLMNP({ erreurs: [], autocontrole: { ok: true }, coherence: [{ ok: true }], sourceCommune: { incomplet: true }, sourcesNonLues: ['x'] }),
    [['⚠ Base commune non lue / correction ignorée', 'vérifier avant de déclarer']]);
  assert.deepEqual(doutesLMNP({ erreurs: [], coherence: [], sourcesNonLues: ['Provisions'] }), [['⚠ Source non lue', 'vérifier avant de déclarer']]);
  assert.deepEqual(doutesLMNP({ erreurs: [], coherence: [{ ok: true }] }), []);
});
