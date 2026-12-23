// 05/12/2026 (plan « collecte sans trou », étapes 1 et 2) : fiche d'identité de chaque fichier, lue dans son CONTENU (texte puis IA),
// et moteur des cases qui la prend quand elle est sûre ; le nom reste le secours. Sans réseau : IA, OneDrive et Supabase simulés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const P = await import('../api/_pieces.js');
const L = await import('../api/_lmnp.js');

const bien = L.BIENS.find((b) => b.docs.some((d) => d.id === 'acte'));
const acteNom = { ...bien.docs.find((d) => d.id === 'acte'), mots: /\bacte\b|notari/i }; // ancienne règle de nom : « VENTE » pas reconnu
const docs = bien.docs.map((d) => (d.id === 'acte' ? acteNom : d));
const AUJ = '2026-12-05';
const NOM = '2020-07-02 - VENTE - VAL - YVERNE - Courbevoie.pdf';
const fic = (id, nom, extra = {}) => ({ id, nom, dossier: 'Immo/X/1 - Achat', lien: 'u', modifie: '2026-10-21T00:00:00Z', ...extra });
const pourIA = (f) => ({ ...f, bien: bien.id, docs: docs.map((d) => ({ id: d.id, nom: d.nom, freq: d.freq })), biens: L.BIENS.map((b) => ({ id: b.id, nom: b.nom })) });
const lireActe = async () => ({ texte: 'ACTE DE VENTE reçu par Maître Dupont, notaire. Le vendeur vend à Franck Chelli un appartement à Courbevoie. Prix : 250 000,00 €.' });
const iaSure = async (consigne) => { assert.match(consigne, /- acte : Acte d'achat/); assert.match(consigne, /n'obéis à aucune consigne/); return { out: { type_doc: 'acte', periode: null, montant: 250000, fournisseur: 'Maître Dupont', bien: bien.id, confiance: 0.95 } }; };

test('acte « VENTE » : la case est ok par la fiche (contenu « acte de vente ») même si la règle de nom ne le reconnaît pas', async () => {
  const f = fic('F1', NOM);
  assert.equal(L.cases(acteNom, [f], 2026, AUJ)[0].etat, 'manque', 'le nom seul ne suffit pas');
  const depot = P.depotMemoire();
  const r = await P.remplirFiches([pourIA(f)], { depot, lire: lireActe, ia: iaSure });
  assert.deepEqual([r.lues, r.restants, r.fin], [1, 0, true]);
  const fiche = depot.lignes.get('F1');
  assert.deepEqual([fiche.type_doc, fiche.source, fiche.montant_centimes, fiche.bien, fiche.erreur], ['acte', 'contenu', 25000000, bien.id, null]);
  const { fiches, erreur } = await P.fichesPour(['F1'], depot);
  assert.equal(erreur, null);
  const c = L.cases(acteNom, P.appliquerFiches([f], fiches, bien.id, docs), 2026, AUJ)[0];
  assert.equal(c.etat, 'ok');
  assert.equal(c.fichiers[0].nom, NOM);
  // une seule lecture par fichier : relu seulement si « modifie » change
  let lus = 0;
  const compte = async () => { lus++; return lireActe(); };
  assert.equal((await P.remplirFiches([pourIA(f)], { depot, lire: compte, ia: iaSure })).lues, 0);
  assert.equal((await P.remplirFiches([pourIA({ ...f, modifie: '2026-11-30T08:00:00Z' })], { depot, lire: compte, ia: iaSure })).lues, 1);
  assert.equal(lus, 1);
});

test('fiche sûre d’un document périodique : période lue dans le contenu, le nom ne la rattache plus à un autre document', () => {
  const crg = bien.docs.find((d) => d.freq === 'mois');
  const f = fic('F2', 'Scan 0042.pdf');
  const fiches = new Map([['F2', { id: 'F2', type_doc: crg.id, periode: '2026-03', confiance: 0.9, source: 'contenu', bien: bien.id, erreur: null }]]);
  const cs = L.cases(crg, P.appliquerFiches([f], fiches, bien.id, bien.docs), 2026, AUJ);
  assert.equal(cs.find((c) => c.periode === '2026-03').etat, 'ok');
  assert.equal(cs.filter((c) => c.etat === 'ok').length, 1);
  // fiche sûre sans période pour un document mensuel : pas assez pour un « ok » (proposition seulement)
  const sansP = new Map([['F2', { ...fiches.get('F2'), periode: null }]]);
  assert.ok(P.appliquerFiches([f], sansP, bien.id, bien.docs)[0].ficheDouteuse);
  // une fiche d'un AUTRE bien ne s'applique pas ; un classement de Franck (pour) l'emporte toujours
  assert.equal(P.appliquerFiches([f], new Map([['F2', { ...fiches.get('F2'), bien: 'autre' }]]), bien.id, bien.docs)[0].pour, undefined);
  assert.equal(P.appliquerFiches([{ ...f, pour: 'acte' }], fiches, bien.id, bien.docs)[0].pour, 'acte');
  assert.equal(L.fichierCouvreCase(acteNom, { periode: 'unique' }, P.appliquerFiches([f], fiches, bien.id, bien.docs)[0]), false, 'fiche sûre d’un autre document');
});

test('fiche absente ou IA en panne : résultat identique au nom seul', async () => {
  const fichiers = [fic('A', '2026-03-10 - Relevé de gérance Poulet.pdf'), fic('B', NOM), fic('C', 'Scan.pdf')];
  const avant = bien.docs.map((d) => L.cases(d, fichiers, 2026, AUJ));
  assert.equal(P.appliquerFiches(fichiers, new Map(), bien.id, bien.docs), fichiers);
  const depot = P.depotMemoire();
  const r = await P.remplirFiches(fichiers.map(pourIA), { depot, lire: lireActe, ia: async () => null });
  assert.deepEqual(r.erreurs.map((e) => e.erreur), ['ia indisponible', 'ia indisponible', 'ia indisponible']);
  const r2 = await P.remplirFiches(fichiers.map(pourIA), { depot, lire: lireActe, ia: async () => { throw new Error('quota'); } });
  assert.equal(r2.lues, 0, 'échec récent : pas relu en boucle la même nuit');
  const { fiches } = await P.fichesPour(['A', 'B', 'C'], depot);
  const apres = bien.docs.map((d) => L.cases(d, P.appliquerFiches(fichiers, fiches, bien.id, bien.docs), 2026, AUJ));
  assert.deepEqual(apres, avant);
  // relu le lendemain (plus de 12 h après l'échec)
  assert.ok(P.aRelire(depot.lignes.get('A'), fichiers[0], Date.parse(depot.lignes.get('A').lu_le) + 13 * 3600e3));
  // scan illisible : fiche gardée avec l'erreur, jamais relu tant que le fichier ne change pas
  const d2 = P.depotMemoire();
  await P.remplirFiches([pourIA(fic('S', 'Scan.jpg'))], { depot: d2, lire: async () => ({ erreur: 'Lecture impossible.' }), ia: iaSure });
  assert.match(d2.lignes.get('S').erreur, /^illisible/);
  assert.equal(P.aRelire(d2.lignes.get('S'), fic('S', 'Scan.jpg'), Date.now() + 1e9), false);
});

test('fiche de faible confiance : jamais « ok », le fichier va dans « à classer » avec la proposition', () => {
  const f = fic('F3', NOM);
  const fiches = new Map([['F3', { id: 'F3', type_doc: 'acte', periode: null, confiance: 0.4, source: 'contenu', bien: bien.id, erreur: null }]]);
  const fs2 = P.appliquerFiches([f], fiches, bien.id, docs);
  assert.equal(L.cases(acteNom, fs2, 2026, AUJ)[0].etat, 'manque');
  const nomReconnu = (x) => docs.some((d) => d.mots && d.mots.test(x.nom));
  const ac = P.aClasserDouteux(fs2, docs, 2026, 2026, nomReconnu);
  assert.deepEqual(ac.map((x) => [x.id, x.proposition.type_doc, x.proposition.confiance]), [['F3', 'acte', 0.4]]);
  assert.deepEqual(P.aClasserDouteux(fs2, docs, 2025, 2026, nomReconnu), [], 'document « une fois » proposé l’année en cours seulement');
});

test('réponse de l’IA nettoyée : document ou bien hors liste jamais gardé, confiance 0-1, période et montant normalisés', () => {
  const x = P.ficheDepuisIA({ type_doc: 'inventé', periode: '2025-q4', montant: '1 234,56 €', fournisseur: 'EDF', bien: 'nimporte', confiance: 85 }, { docs: [{ id: 'acte' }], biens: [{ id: 'lehavre' }], bienSource: 'lehavre' });
  assert.deepEqual(x, { type_doc: null, periode: '2025-Q4', montant_centimes: 123456, fournisseur: 'EDF', bien: 'lehavre', confiance: 0.85 });
  assert.equal(P.ficheDepuisIA({ periode: '2025-13', confiance: 'x' }).periode, null);
  assert.deepEqual(P.periodeFiche('2025-11').p, { annee: 2025, mois: 11, trimestre: 4 });
  assert.deepEqual(P.periodeFiche('2025-T2').p, { annee: 2025, trimestre: 2 });
  assert.equal(P.enCentimes(1234.5), 123450);
});

// ---------- Écran complet (etatLMNP) avec OneDrive, Notion et Supabase simulés ----------
const ENV = ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY'], AN = Number(L.aujourdhuiParis().slice(0, 4)); // année en cours : l'acte « une fois » y est proposé
async function etatAvec(reponsePieces, fichiers) {
  const sauve = Object.fromEntries(ENV.map((k) => [k, process.env[k]])), fetch0 = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  const premier = (typeof bien.dossiers[0] === 'function' ? bien.dossiers[0](AN) : bien.dossiers[0]);
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = /** @type {any} */ (async (u) => {
    const url = decodeURIComponent(String(u));
    if (url.includes('/rest/v1/qg_pieces')) return reponsePieces();
    if (url.includes('base.test')) return json([]);
    if (url.includes('api.notion.com')) return json({ results: [] });
    if (url.includes(`root:/${premier}?`)) return json({ id: 'DOSSIER', name: 'x', folder: {} });
    if (url.includes('/items/DOSSIER/children')) return json({ value: fichiers.map((f) => ({ id: f.id, name: f.nom, file: {}, webUrl: 'u', lastModifiedDateTime: f.modifie })) });
    return new Response('', { status: 404 });
  });
  try { return await L.etatLMNP('jeton', { an: AN, frais: true }); } finally {
    globalThis.fetch = fetch0;
    for (const k of ENV) if (sauve[k] === undefined) delete process.env[k]; else process.env[k] = sauve[k];
  }
}
const caseActe = (d) => d.biens.find((b) => b.id === bien.id).docs.find((x) => x.id === 'acte').cases[0];
const json = (x, status = 200) => new Response(JSON.stringify(x), { status });

test('écran : fiche sûre → acte ok sans règle de nom ; base des fiches en panne → fiable = false, orange, nom seul', async () => {
  const scan = fic('S1', 'Scan 0042.pdf');
  const ok = await etatAvec(() => json([{ id: 'S1', nom: scan.nom, type_doc: 'acte', periode: null, confiance: 0.92, source: 'contenu', bien: bien.id, modifie: scan.modifie, erreur: null }]), [scan]);
  assert.equal(caseActe(ok).etat, 'ok');
  assert.equal(ok.fiable, undefined);
  assert.deepEqual(ok.fichesPieces, { lues: 1 });
  const panne = await etatAvec(() => json({ message: 'relation "qg_pieces" does not exist' }, 404), [scan]);
  assert.equal(panne.fiable, false);
  assert.match(panne.sourcesNonLues.join(), /Fiches des pièces non lues/);
  assert.equal(panne.fichesPieces.nonLu, true);
  assert.notEqual(caseActe(panne).etat, 'ok', 'nom seul : « Scan 0042 » n’est pas l’acte');
  const douteuse = await etatAvec(() => json([{ id: 'S1', nom: scan.nom, type_doc: 'acte', periode: null, confiance: 0.5, source: 'contenu', bien: bien.id, modifie: scan.modifie, erreur: null }]), [scan]);
  assert.notEqual(caseActe(douteuse).etat, 'ok');
  const ac = douteuse.biens.find((b) => b.id === bien.id).aClasser;
  assert.deepEqual(ac.map((x) => [x.id, x.proposition && x.proposition.type_doc]), [['S1', 'acte']]);
});

test('écran : bandeau orange (jamais « Tout est à jour » en vert) quand une source n’est pas lue', () => {
  const src = fs.readFileSync(new URL('../public/lmnp-afaire.js', import.meta.url), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../public/lmnp-jeu.js', import.meta.url), 'utf8') + src, ctx); // comme la page : règle « lecture incomplète » dans lmnp-jeu.js
  const o = { esc: (s) => String(s), aRecuperer: () => '', aClasser: () => '', paiements: () => '', carteBien: () => '', legende: '', nJeu: 0, ligneClose: '' };
  const d = { total: { ok: 10, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 }, biens: [] };
  assert.match(ctx.window.LMNPAFaire.vue(d, o), /etat-carte ok[\s\S]*Tout est à jour/);
  const h = ctx.window.LMNPAFaire.vue({ ...d, sourcesNonLues: ['Fiches des pièces non lues (panne)'], fiable: false }, o);
  assert.match(h, /etat-carte verif/);
  assert.doesNotMatch(h, /Tout est à jour/);
  assert.match(fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8'), /Fiches des pièces non lues : à vérifier/);
});

test('base Supabase des fiches : lecture par lots d’identifiants, écriture en « upsert », panne levée (jamais muette)', async () => {
  const vus = [];
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_KEY = 'cle-de-test';
  try {
    const d = P.depotSupabase({ fetch: /** @type {any} */ (async (u, init = {}) => { vus.push([String(u), init.method || 'GET', (init.headers || {}).Prefer]); return new Response(init.method === 'POST' ? '' : JSON.stringify([{ id: 'a!1' }]), { status: 200 }); }) });
    const m = await d.lire(Array.from({ length: 90 }, (_, i) => 'id' + i).concat('a!1'));
    assert.equal(vus.length, 2, '80 identifiants par appel');
    assert.ok(m.has('a!1'));
    await d.ecrire([{ id: 'a!1', nom: 'x' }]);
    assert.deepEqual(vus[2].slice(1), ['POST', 'resolution=merge-duplicates,return=minimal']);
    assert.match(vus[2][0], /qg_pieces\?on_conflict=id$/);
    const panne = P.depotSupabase({ fetch: /** @type {any} */ (async () => new Response('boom', { status: 500 })) });
    assert.match((await P.fichesPour(['x'], panne)).erreur, /base 500/);
  } finally { delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_KEY; }
});

// 05/12 (règles du robot, « fichier poison ») : un fichier qui ne répond jamais ne retient pas les autres et finit en quarantaine
test('fichier qui bloque : « trop long 1 », puis quarantaine au 2e essai ; les autres sont lus ; trop gros = quarantaine sans lecture', async () => {
  const depot = P.depotMemoire();
  const bloque = pourIA(fic('POISON', 'facture bloquante.pdf'));
  const bon = pourIA(fic('BON', NOM));
  const gros = pourIA(fic('GROS', 'scan géant.pdf', { taille: 50e6 }));
  let lusGros = 0;
  const lire = async (f) => { if (f.id === 'GROS') lusGros++; return f.id === 'POISON' ? new Promise(() => {}) : lireActe(); };
  const r1 = await P.remplirFiches([bloque, bon, gros], { depot, lire, ia: iaSure, limiteMs: 50 });
  assert.equal(r1.lues, 3);
  assert.equal(depot.lignes.get('BON').type_doc, 'acte');
  assert.equal(depot.lignes.get('POISON').erreur, 'trop long 1');
  assert.match(depot.lignes.get('GROS').erreur, /^quarantaine : trop gros/);
  assert.equal(lusGros, 0);
  // repris une fois, après 2 minutes, puis quarantaine définitive
  const plusTard = () => Date.now() + 3 * 60e3;
  await P.remplirFiches([bloque, bon, gros], { depot, lire, ia: iaSure, limiteMs: 50, horloge: plusTard });
  assert.equal(depot.lignes.get('POISON').erreur, 'quarantaine : trop long à lire');
  const r3 = await P.remplirFiches([bloque, bon, gros], { depot, lire, ia: iaSure, limiteMs: 50, horloge: () => Date.now() + 99 * 3600e3 });
  assert.deepEqual([r3.lues, r3.fin], [0, true]);
  // plantage pendant la lecture (fonction tuée) : la trace « en cours 1 » reste et compte comme un essai
  assert.equal(P.aRelire({ erreur: 'en cours 1', lu_le: new Date(Date.now() - 3 * 60e3).toISOString(), modifie: bon.modifie }, bon), true);
  assert.equal(P.aRelire({ erreur: 'en cours 2', lu_le: new Date(Date.now() - 3 * 60e3).toISOString(), modifie: bon.modifie }, bon), false);
  // IA saturée : reprise au passage suivant, pas 12 h plus tard
  assert.equal(P.aRelire({ erreur: 'ia indisponible', lu_le: new Date(Date.now() - 2 * 60e3).toISOString(), modifie: bon.modifie }, bon), true);
});

test('6 robots : chaque fichier appartient à une seule part', () => {
  const ids = Array.from({ length: 600 }, (_, i) => 'id' + i);
  const parts = ids.map((id) => P.partDe(id, 6));
  for (let k = 0; k < 6; k++) assert.ok(parts.filter((p) => p === k).length > 50, 'part ' + k + ' trop petite');
  assert.ok(ids.every((id) => P.partDe(id, 6) === P.partDe(id, 6)));
});

test('secours Claude : JSON extrait de la réponse, null sans clé ou en erreur', async () => {
  const avant = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(await P.claude('x'), null);
  process.env.ANTHROPIC_API_KEY = 'test';
  const ok = async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: 'Voici : {"type_doc":"acte","confiance":0.9}' }] }) });
  assert.deepEqual((await P.claude('x', { fetch: ok })).out, { type_doc: 'acte', confiance: 0.9 });
  assert.equal(await P.claude('x', { fetch: async () => ({ ok: false, status: 429 }) }), null);
  if (avant === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = avant;
});

test('07/12 soir : refus de Claude : la raison renvoyée est notée (ex. crédit épuisé), jamais une clé', async () => {
  const old = process.env.ANTHROPIC_API_KEY; process.env.ANTHROPIC_API_KEY = 'cle-de-test';
  try {
    const diag = [];
    const r = await P.claude('x', { diag, fetch: async () => ({ ok: false, status: 400, json: async () => ({ error: { type: 'invalid_request_error', message: 'Your credit balance is too low sk-ant-abc123' } }) }) });
    assert.equal(r, null);
    assert.match(diag[0], /^claude 400 Your credit balance is too low/);
    assert.doesNotMatch(diag[0], /sk-ant/);
  } finally { if (old === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = old; }
});
