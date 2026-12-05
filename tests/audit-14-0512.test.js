// Audit 14 du 05/12/2026 (api/_compta.js, api/_lmnp_dates.js).
//  M1. fecAnnee : recherche OneDrive en panne (503) + candidat de l'index mémoire illisible (ancien chemin, 404) rendait null = « pas
//      de FEC » → provisions codées en dur, écran vert. Règle : « absent » (null) seulement si TOUTES les recherches ont répondu.
//      lireFECs (LMNP) et declarationSociete (FCI, Chelsy) le reçoivent en { nonLu } → alerte / bandeau orange.
//  M2. verifierCompta : une recherche en panne n'était dite que si AUCUN document n'était lu (« pas trouvé dans Plaquette 2025 » alors
//      que la recherche FEC avait répondu 503). Désormais toujours dite (recherches_en_panne, avertissement, consigne).
//  m1. Exigibilité = date propre seulement pour un appel de fonds, et jamais à plus de 4 mois de la tête de réception.
//  m2. Contrôle de cohérence avec la tête de réception aussi pour une date introduite (« valeur au », « du »…) d'un mensuel.
//  m3. Mot de référence : exclusion seulement s'il est suivi d'un NUMÉRO puis de la date ; « appt 10 décembre 2025 » ambigu →
//      la lecture qui ne passe pas une case au vert en silence.
import test from 'node:test';
import assert from 'node:assert/strict';
const { periodeDuDocument, dateDuNom, anneeDuNom } = await import('../api/_lmnp_dates.js');
const L = await import('../api/_lmnp.js');
const CPT = await import('../api/_compta.js');
const LI = await import('../api/_liasse_is.js');
const { FCI } = await import('../api/_config.js');

const per = (nom, doc) => {
  const n = dateDuNom(nom), c = n ? null : anneeDuNom(nom);
  const p = periodeDuDocument(nom, n || c, doc, n ? 'nom' : 'cite');
  return p ? `${p.annee}${p.mois ? '-' + p.mois : ''}${p.trimestre ? '-T' + p.trimestre : ''}` : 'null';
};
const DOCS = {
  trim: { freq: 'trimestre' }, crg: { freq: 'mois', jour: 10, moisSuivant: true }, mois: { freq: 'mois' },
  frais: { freq: 'mois', mois: [1, 4, 7, 10], jour: 28, moisSuivant: true }, cc: { freq: 'mois', jour: 28 },
  lcl: { freq: 'mois', jour: 5, moisSuivant: true, couvrePrecedent: true },
};

// ---------- Faux OneDrive ----------
let tour = 0;
async function avec(fetch, f) {
  const f0 = globalThis.fetch, w = console.warn; console.warn = () => {};
  globalThis.fetch = fetch;
  try { return await f(); } finally { globalThis.fetch = f0; console.warn = w; }
}
const item = (name, quand) => ({ name, file: {}, parentReference: { path: '/drive/root:/LMNP' }, webUrl: 'https://x/' + name, lastModifiedDateTime: quand });

// ---------- M1 ----------
// Index mémoire branché (faux Supabase) : il rend un FEC à un ancien chemin
async function avecIndex(lignes, f) {
  const e0 = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'k';
  try { return await f(lignes); } finally {
    if (e0.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = e0.u;
    if (e0.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = e0.k;
  }
}
test('M1 — fecAnnee : recherche OneDrive en 503 + candidat de l\'index en 404 → { nonLu }, jamais null (= « pas de FEC »)', () => avecIndex(
  [{ source: 'document', titre: 'FEC 2025.txt', meta: { dossier: 'Ancien/LMNP' }, lien: '', quand: '2026-04-01' }],
  (lignes) => avec(async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.startsWith('https://sb.test/rest/v1/rpc/qg_chercher')) return Response.json(lignes);
    if (u.includes('/search(')) return new Response('', { status: 503 });
    if (u.includes('content')) return new Response('', { status: 404 });
    throw new Error('URL inattendue ' + u);
  }, async () => {
    const f = await CPT.fecAnnee('t', 2025);
    assert.equal(f && f.nonLu, true);
    assert.match(f.erreur, /recherche OneDrive en panne \(« FEC 2025 » : Microsoft a répondu 503\)/);
  })));

test('M1 — fecAnnee : index mémoire en panne (pas OneDrive) → nonLu aussi ; mémoire pas branchée = pas une panne', () => avecIndex([], () => avec(async (url) => {
  const u = decodeURIComponent(String(url));
  if (u.startsWith('https://sb.test/')) return new Response('', { status: 500 });
  if (u.includes('/search(')) return Response.json({ value: [] });
  throw new Error('URL inattendue ' + u);
}, async () => {
  const f = await CPT.fecAnnee('t', 2025);
  assert.equal(f && f.nonLu, true);
  assert.match(f.erreur, /index mémoire/);
})).then(() => avec(async (url) => {
  if (decodeURIComponent(String(url)).includes('/search(')) return Response.json({ value: [] });
  throw new Error('URL inattendue');
}, async () => assert.equal(await CPT.fecAnnee('t', 2025), null))));

test('M1 — fecAnnee : toutes les recherches ont répondu, candidat en 404 → null (absent, inchangé)', () => {
  const quand = new Date(Date.UTC(2026, 3, 1) + ++tour * 1000).toISOString();
  return avec(async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/search(')) return Response.json({ value: [item('FEC 2025 LMNP.txt', quand)] });
    return new Response('', { status: 404 });
  }, async () => assert.equal(await CPT.fecAnnee('t', 2025, { entite: 'LMNP' }), null));
});

test('M1 — lireFECs et declarationSociete : recherche en panne → alerte / nonLu, jamais « pas de FEC »', () => avec(async (url) => {
  if (decodeURIComponent(String(url)).includes('/search(')) return new Response('', { status: 503 });
  return new Response('', { status: 404 });
}, async () => {
  const { lireFECs } = await import('../api/_lmnp_sources.js');
  const r = await lireFECs('t', 2025);
  assert.equal(r.fecPrec, null); assert.equal(r.fecAn, null);
  assert.equal(r.alertes.length, 2);
  assert.match(r.alertes[0], /FEC 2024 non lu/);
  const d = await LI.declarationSociete('fci', '2025', async () => 't');
  assert.equal(d.nonLu, true);
  assert.doesNotMatch(d.raison || '', /Pas de FEC/);
  // même résultat que la liasse d'un FEC non lu
  assert.equal(LI.liasseSociete(FCI, 2025, { nonLu: true, erreur: 'x' }).nonLu, true);
}));

// ---------- M2 ----------
function oneDriveFECenPanne(quand, contenu = '=== Page 1 ===\nBilan 2025\nTotal produits 12 000') {
  return async (url) => {
    const u = decodeURIComponent(String(url));
    if (!u.startsWith('https://graph.microsoft.com')) throw new Error('réseau coupé (simulé)');
    if (u.includes("search(q='FEC 2025")) return new Response('', { status: 503 });
    if (u.includes("search(q='plaquette 2025")) return Response.json({ value: [item('Plaquette 2025.txt', quand)] });
    if (u.includes('/search(')) return Response.json({ value: [] });
    return new Response(contenu);
  };
}
test('M2 — verifierCompta : recherche FEC en panne, plaquette lue sans la ligne → jamais « pas trouvé » tout court', () => {
  const quand = new Date(Date.UTC(2026, 3, 1) + ++tour * 1000).toISOString();
  return avec(oneDriveFECenPanne(quand), async () => {
    const r = await CPT.verifierCompta({ mots: 'booking', annee: 2025 }, async () => 't');
    assert.equal(r.documents_lus.length, 1);
    assert.deepEqual(r.recherches_en_panne, ['« FEC 2025 » : Microsoft a répondu 503']);
    assert.match(r.avertissement, /ne pas conclure « pas trouvé »/);
    assert.match(r.consigne, /la recherche « FEC 2025 » n'a pas répondu/);
    assert.doesNotMatch(r.consigne, /dis « pas trouvé/);
  });
});

test('M2 — verifierCompta : lignes trouvées malgré la panne → la panne est dite aussi', () => {
  const quand = new Date(Date.UTC(2026, 3, 1) + ++tour * 1000).toISOString();
  return avec(oneDriveFECenPanne(quand, '=== Page 1 ===\n622600 Frais Booking 1 200,00'), async () => {
    const r = await CPT.verifierCompta({ mots: 'booking', annee: 2025 }, async () => 't');
    assert.equal(r.lignes.length, 1);
    assert.match(r.avertissement, /FEC 2025/);
    assert.match(r.consigne, /il peut manquer des lignes/);
  });
});

test('M2 — verifierCompta : toutes les recherches ont répondu → consigne d\'avant, sans avertissement', () => {
  const quand = new Date(Date.UTC(2026, 3, 1) + ++tour * 1000).toISOString();
  return avec(async (url) => {
    const u = decodeURIComponent(String(url));
    if (!u.startsWith('https://graph.microsoft.com')) throw new Error('réseau coupé (simulé)');
    if (u.includes("search(q='plaquette 2025")) return Response.json({ value: [item('Plaquette 2025.txt', quand)] });
    if (u.includes('/search(')) return Response.json({ value: [] });
    return new Response('Bilan 2025');
  }, async () => {
    const r = await CPT.verifierCompta({ mots: 'booking', annee: 2025 }, async () => 't');
    assert.equal(r.recherches_en_panne, undefined);
    assert.equal(r.avertissement, undefined);
    assert.match(r.consigne, /^Aucune ligne : dis « pas trouvé dans Plaquette 2025\.txt »/);
  });
});

// ---------- m1 ----------
test('m1 — exigibilité : appels de fonds seulement, et pas à plus de 4 mois de la réception', () => {
  // appel de fonds travaux, échéance 5 mois après la réception → se lit comme sans l'échéance (tête de réception)
  assert.equal(per('2025-11-05 - Appel de fonds travaux Citya - échéance 01.04.2026.pdf', DOCS.trim), per('2025-11-05 - Appel de fonds travaux Citya.pdf', DOCS.trim));
  assert.equal(per('2025-11-05 - Appel de fonds travaux Citya - échéance 01.04.2026.pdf', DOCS.trim), '2025-T4');
  const copro = { id: 'copro', freq: 'trimestre', mots: /matera|citya|syndic|appel de fonds|appels? (de )?provisions?|copro/i };
  const f = [{ id: 'a', nom: '2025-11-05 - Appel de fonds travaux Citya - échéance 01.04.2026.pdf', lien: 'x' }];
  assert.equal(L.cases(copro, f, 2026, '2026-12-05').find((c) => c.libelle === 'T2').etat, 'manque');
  // dans la fenêtre (≤ 4 mois) : l'exigibilité fixe toujours le trimestre (audit 13)
  assert.equal(per('2025-10-02 - Appel de fonds Citya - exigible au 01.01.2026.pdf', DOCS.trim), '2026-T1');
  assert.equal(per('2025-12-15 - Appel de fonds Citya - exigible au 01.01.2026.pdf', DOCS.trim), '2026-T1');
  assert.equal(per('2025-12-15 - Citya - échéance 15.01.2026.pdf', copro), '2026-T1'); // document « copro » : sans « appel » dans le nom
  // autre trimestriel (relevé du compte excédent) : l'échéance est la date d'une autre chose
  assert.equal(per('2026-04-03 - Relevé excédent - échéance 31.03.2026.pdf', { id: 'excedent', freq: 'trimestre' }), '2026-T2');
  // sans tête : rien à comparer, l'exigibilité reste lue
  assert.equal(per('Appel de fonds Citya - exigible au 01.01.2026.pdf', DOCS.trim), '2026-T1');
});

// ---------- m2 ----------
test('m2 — date introduite d\'un mensuel postérieure à ce que la réception permet → tête de réception', () => {
  assert.equal(per('2026-02-28 - E-relevé frais bancaires - valeur au 02.03.2026.pdf', DOCS.frais), '2026-1');
  assert.equal(per('2026-02-28 - E-relevé frais bancaires - valeur le 02.03.2026.pdf', DOCS.frais), '2026-1');
  assert.equal(per('2026-01-28 - Relevé compte courant - valeur au 02.02.2026.pdf', DOCS.cc), '2026-1');
  assert.equal(per('2026-02-05 - LCL relevé - valeur au 15.02.2026.pdf', DOCS.lcl), '2026-1');
  // inchangés : dates cohérentes, arrêtés reçus le jour même, LCL
  assert.equal(per('2025-12-10 - Relevé de gérance Poulet du 30 11 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('Relevé de gérance Poulet du 30 11 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2025-11-30 - Relevé gérance Poulet arrêté au 30.11.2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2026-01-05 - Relevé BRED arrêté au 31.12.2025.pdf', DOCS.mois), '2025-12');
  assert.equal(per('2026-02-05 - LCL relevé 31.12.2025.pdf', DOCS.lcl), '2025-12');
  assert.equal(per('2026-01-05 - LCL relevé 15.01.2026.pdf', DOCS.lcl), '2025-12');
  assert.equal(per('2025-12-10 - Relevé de gérance Poulet - valeur au 15.12.2025.pdf', DOCS.crg), '2025-11');
});

// ---------- m3 ----------
test('m3 — date à points après « appartement », « pièces », « n° » : la date reste lue', () => {
  assert.equal(per('Relevé de gérance appartement 30.11.2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('Quittance appartement 01.12.2025.pdf', DOCS.mois), '2025-12');
  assert.equal(per('Loyer 2 pièces 15.03.2026.pdf', DOCS.mois), '2026-3');
  const crg = { id: 'crg', freq: 'mois', mois: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], jour: 10, moisSuivant: true, mots: /poulet|g[ée]rance/i };
  const g = [{ id: 'b', nom: 'Relevé de gérance Poulet appartement 30.11.2025.pdf', lien: 'y' }];
  assert.equal(L.cases(crg, g, 2025, '2026-12-05').find((c) => c.periode === '2025-11').etat, 'ok');
  assert.deepEqual(L.nonReconnus([crg], g, 2025, {}, { anneesCloses: {} }), []);
  // numéro PUIS date : « Lot 3 novembre 2025 », « appartement 03 11 2025 » restent des numéros (audit 13) ; « lot 12 15.03.2026 » : date
  assert.equal(per('Relevé de gérance Lot 3 novembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2026-01-06 - Relevé gérance appartement 03 11 2025 novembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('Relevé lot 12 15.03.2026.pdf', DOCS.mois), '2026-3');
});

test('m3 — « appt 10 décembre 2025 » ambigu : jamais un mois que la réception ne peut pas couvrir', () => {
  // reçu le 10/12 (gérance émise le 10) : « décembre » (10 = numéro) passerait décembre au vert → lecture « jour » = novembre
  assert.equal(per('2025-12-10 - Relevé gérance appt 10 décembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2025-12-10 - Relevé gérance appt 10 12 2025.pdf', DOCS.crg), '2025-11');
  // lecture « numéro » cohérente avec la réception : gardée (audit 13)
  assert.equal(per('2026-01-06 - Relevé de gérance appt 12 novembre 2025.pdf', DOCS.crg), '2025-11');
  assert.equal(per('2026-01-12 - Relevé de gérance appt 10 décembre 2025.pdf', DOCS.crg), '2025-12');
  assert.equal(per('2026-04-20 - Facture Free n°12 mars 2026.pdf', DOCS.mois), '2026-3');
});
