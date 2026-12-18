// V6 (06/12/2026) : une période validée par Franck (feuille signée, qg_etat `signature:<decl>:<an>`) est verrouillée.
// Toute modification ensuite passe par la même porte d'écriture (api/_porte.js) : sans motif écrit = refusée AVANT d'écrire ;
// avec motif = nouvelle version (qg_etat `versions:<decl>:<an>`), « en attente » puis confirmée seulement si l'écriture réussit ;
// l'ancienne décision reste lisible. Les robots de nuit ne posent plus de question sur une année signée (alerte unique).
import test from 'node:test';
import assert from 'node:assert/strict';
import { porteEcriture, verrouPeriode, avecVersion, versionsDe, motifValide, MOTIF_MIN, MESSAGE_VERROU, alerteVerrou, alertesVerrou, reconcilierVersions } from '../api/_porte.js';
import { deciderGestion, verifierLotGestion } from '../api/_gestion.js';
import { deciderDoc, deciderPointage, ajouterChargeLMNP, majReportLMNP } from '../api/_lmnp.js';
import { anneesTouchees } from '../api/_porte.js';
import { deciderEntreeLMNP } from '../api/_lmnp_entrees.js';
import { poserQuestionsBoite, repondreBoite } from '../api/_boite_question.js';
import { poserRienEnTrop, repondreRienEnTrop } from '../api/_rien_en_trop.js';

const SIG = { declaration: 'fci', an: 2025, qui: 'Franck', quand: '2026-12-05T18:00:00Z', empreinte: 'abc123def4567890' };
const now = Date.parse('2026-12-06T10:00:00Z');
const MOTIF = 'relevé d’octobre jamais émis : compte fermé';

/** Faux qg_etat (mémoire) : même forme que etatLire (liste étalée en objet, clé absente = {}). */
function faussesCles(init = {}) {
  const m = new Map(Object.entries(init));
  const lire = async (k) => { const v = m.get(k); return v === undefined ? {} : { ...v, _maj: 'x' }; };
  const ecrire = async (k, v) => { m.set(k, v); };
  return { m, lire, ecrire };
}

test('motif : 10 caractères au moins ; message vrai (l’écran ne permet pas de saisir un motif)', () => {
  assert.equal(MOTIF_MIN, 10);
  assert.equal(motifValide('   oubli   '), false);
  assert.equal(motifValide('facture reçue après signature'), true);
  assert.equal(MESSAGE_VERROU, 'Année validée : demande la correction à Claude avec un motif');
});

test('période non validée : pas de verrou, écriture seule, aucune version', async () => {
  const e = faussesCles();
  const v = await verrouPeriode({ decl: 'fci', an: 2026, lireEtat: e.lire });
  assert.deepEqual(v, { verrouillee: false, decl: 'fci', an: 2026 }); // D472 : decl et an pour la trace
  let ecrit = 0;
  assert.deepEqual(await avecVersion({ verrou: v, cle: 'x', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => { ecrit++; return 'ok'; }), { resultat: 'ok', version: null });
  assert.equal(ecrit, 1);
  assert.deepEqual([...e.m.keys()], ['trace:fci:2026'], 'D472 : seule la trace est écrite, aucune version');
});

test('période validée sans motif : refusée (423) avec la phrase vraie ; base illisible : refusée', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  await assert.rejects(verrouPeriode({ decl: 'fci', an: 2025, lireEtat: e.lire }), (x) => x.status === 423 && x.verrou && x.message.startsWith(MESSAGE_VERROU) && /2026-12-05/.test(x.message));
  await assert.rejects(verrouPeriode({ decl: 'fci', an: 2025, motif: 'oubli', lireEtat: e.lire }), (x) => x.status === 423, 'motif trop court');
  await assert.rejects(verrouPeriode({ decl: 'fci', an: 2025, motif: MOTIF, lireEtat: async () => { throw new Error('mémoire 500'); } }), (x) => x.status === 423 && x.lecture);
  await assert.rejects(porteEcriture({ lire: async () => ({ quand: '2026-12-06T02:00:00Z' }), maintenant: now, periode: { decl: 'fci', an: 2025 }, lireEtat: e.lire }), (x) => x.status === 423 && x.verrou);
  const ok = await porteEcriture({ lire: async () => ({ quand: '2026-12-06T02:00:00Z' }), maintenant: now, periode: { decl: 'fci', an: 2025 }, motif: MOTIF, lireEtat: e.lire });
  assert.equal(ok.verrou.verrouillee, true);
  assert.equal(ok.verrou.signature.empreinte, SIG.empreinte);
  // année voisine signée : une écriture qui la touche est verrouillée aussi
  await assert.rejects(verrouPeriode({ decl: 'fci', an: 2026, ans: [2025, 2026, 2027], lireEtat: e.lire }), (x) => x.verrou && /fci 2025/.test(x.message));
});

test('avec motif : version « en attente » puis confirmée ; numéro par signature (repart à 1 à chaque nouvelle signature)', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  const deps = { lireEtat: e.lire, ecrireEtat: e.ecrire };
  const verrou = await verrouPeriode({ decl: 'fci', an: 2025, motif: MOTIF, lireEtat: e.lire });
  let pendant = null;
  const { version: v1 } = await avecVersion({ verrou, cle: 'k', avant: 'introuvable', apres: 'sansobjet', quand: '2026-12-06T10:00:00Z', ...deps }, async () => { pendant = e.m.get('versions:fci:2025').map((x) => x.etat); });
  assert.deepEqual(pendant, ['en attente'], 'gardée en attente pendant l’écriture');
  const { version: v2 } = await avecVersion({ verrou, cle: 'k', avant: 'sansobjet', apres: 'depose|2026-12-06', ...deps }, async () => {});
  assert.deepEqual([v1.version, v2.version], [1, 2]);
  // nouvelle signature (autre empreinte) : la numérotation repart à 1, l'empreinte est gardée dans chaque version
  e.m.set('signature:fci:2025', { ...SIG, empreinte: 'nouvelle0000000' });
  const verrou2 = await verrouPeriode({ decl: 'fci', an: 2025, motif: MOTIF, lireEtat: e.lire });
  const { version: v3 } = await avecVersion({ verrou: verrou2, cle: 'k', avant: 'depose|2026-12-06', apres: 'introuvable', ...deps }, async () => {});
  assert.equal(v3.version, 1);
  const h = await versionsDe('fci', 2025, 'k', e.lire);
  assert.deepEqual(h.map((x) => [x.version, x.signature, x.avant, x.apres]), [[1, SIG.empreinte, 'introuvable', 'sansobjet'], [2, SIG.empreinte, 'sansobjet', 'depose|2026-12-06'], [1, 'nouvelle0000000', 'depose|2026-12-06', 'introuvable']]);
  assert.equal(h[0].motif, MOTIF);
  assert.equal(h[0].quand, '2026-12-06T10:00:00Z');
});

test('écriture qui échoue (exception ou { erreur }) : aucune version enregistrée', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  const verrou = await verrouPeriode({ decl: 'fci', an: 2025, motif: MOTIF, lireEtat: e.lire });
  await assert.rejects(avecVersion({ verrou, cle: 'k', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => { throw new Error('OneDrive a refusé (500)'); }), /500/);
  const r = await avecVersion({ verrou, cle: 'k', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => ({ erreur: 'Ligne introuvable' }));
  assert.equal(r.version, null);
  assert.deepEqual(e.m.get('versions:fci:2025'), []);
  assert.deepEqual(await versionsDe('fci', 2025, null, e.lire), []);
});

// ---------- Bout en bout : les vrais points d'écriture avec une fausse base et un faux OneDrive ----------
async function avecFaux(etatInit, fichiersInit, fn, { putStatus = 200, postEchoue = () => false } = {}) {
  const avant = globalThis.fetch, env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://faux.supabase.local'; process.env.SUPABASE_SERVICE_KEY = 'x';
  const etat = new Map(Object.entries({ sauvegarde: { quand: new Date().toISOString() }, ...etatInit }));
  const ecrits = [], fichiers = new Map();
  let posts = 0;
  const majs = new Map();
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  globalThis.fetch = async (url, o = {}) => {
    url = decodeURIComponent(String(url));
    if (url.includes('faux.supabase.local')) {
      if (url.includes('qg_etat?select')) { const k = /cle=eq\.(.*)$/.exec(url)[1]; return json(etat.has(k) ? [{ valeur: etat.get(k), maj: majs.get(k) || 'x' }] : []); }
      // D472 : écriture conditionnelle de la trace (insertion seule, ou PATCH si maj inchangé)
      if (/qg_etat\?cle=eq\./.test(url) && o.method === 'PATCH') { const [, k, m] = /cle=eq\.(.*)&maj=eq\.(.*)$/.exec(url); if ((majs.get(k) || 'x') !== m) return json([]); const b = JSON.parse(o.body); etat.set(k, b.valeur); majs.set(k, b.maj + Math.random()); return json([{ cle: k }]); }
      if (/qg_etat$/.test(url) && o.method === 'POST') { const [l] = JSON.parse(o.body); if (etat.has(l.cle)) return new Response('existe', { status: 409 }); etat.set(l.cle, l.valeur); majs.set(l.cle, l.maj); return new Response('', { status: 201 }); }
      if (url.includes('qg_etat?on_conflict')) { const [l] = JSON.parse(o.body); if (postEchoue(++posts, l)) return new Response('panne', { status: 500 }); etat.set(l.cle, l.valeur); return new Response('', { status: 201 }); }
      return json([]);
    }
    if (url.includes('graph.microsoft.com')) {
      if (o.method === 'PUT' || o.method === 'PATCH') { ecrits.push({ url, body: o.body }); if (putStatus < 300 && o.method === 'PUT') fichiers.set(url, o.body); await new Promise((r) => setTimeout(r, 5)); return new Response('', { status: putStatus }); }
      if (fichiers.has(url)) return new Response(fichiers.get(url), { status: 200 });
      const f = Object.entries(fichiersInit).find(([k]) => url.includes(k));
      return f ? json(f[1]) : new Response('', { status: 404 });
    }
    return new Response('', { status: 404 });
  };
  try { return await fn({ etat, ecrits }); } finally {
    globalThis.fetch = avant;
    if (env.u === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = env.u;
    if (env.k === undefined) delete process.env.SUPABASE_SERVICE_KEY; else process.env.SUPABASE_SERVICE_KEY = env.k;
  }
}
const confirmees = (etat, k) => (etat.get(k) || []).filter((v) => v.etat === 'confirmée');

test('deciderGestion : sans motif refusé avant toute écriture ; avec motif = version, ancienne lisible ; année non signée inchangée', async () => {
  const cle = 'doc|banque|releve|2025-10';
  await avecFaux({ 'signature:fci:2025': SIG }, { 'décisions.json': { [cle]: 'introuvable' } }, async ({ etat, ecrits }) => {
    await assert.rejects(deciderGestion('t', 'fci', 2025, cle, 'sansobjet'), (x) => x.status === 423 && x.message.startsWith(MESSAGE_VERROU));
    assert.equal(ecrits.length, 0, 'rien n’est écrit sans motif');
    assert.equal(etat.has('versions:fci:2025'), false);
    const r = await deciderGestion('t', 'fci', 2025, cle, 'sansobjet', { motif: MOTIF });
    assert.equal(r.version.version, 1);
    assert.equal(JSON.parse(ecrits[0].body)[cle], 'sansobjet', 'la nouvelle décision gagne');
    const h = await versionsDe('fci', 2025, cle);
    assert.deepEqual(h.map((v) => [v.avant, v.apres]), [['introuvable', 'sansobjet']], 'l’ancienne décision reste lisible');
    assert.deepEqual(await deciderGestion('t', 'fci', 2026, 'doc|banque|releve|2026-10', 'sansobjet'), { ok: true });
    assert.equal(etat.has('versions:fci:2026'), false);
  });
});

test('constat 1 : OneDrive refuse l’écriture (500), deux fois : aucune version fantôme', async () => {
  await avecFaux({ 'signature:fci:2025': SIG }, { 'décisions.json': { 'doc|banque|releve|2025-10': 'introuvable' } }, async ({ etat }) => {
    for (let i = 0; i < 2; i++) await assert.rejects(deciderGestion('t', 'fci', 2025, 'doc|banque|releve|2025-10', 'sansobjet', { motif: MOTIF }), /500/);
    assert.deepEqual(await versionsDe('fci', 2025), []);
    assert.deepEqual(etat.get('versions:fci:2025'), []);
  }, { putStatus: 500 });
});

test('constat 4 : décision écrite dans l’année voisine qui vaut pour une année signée = verrou de cette année', async () => {
  assert.deepEqual(anneesTouchees('fic|ABCD1234', 'ignore', 2026), [2025, 2026, 2027]);
  assert.deepEqual(anneesTouchees('doc|arles|dpe|unique', 'introuvable', 2026), [2025, 2026, 2027]);
  assert.deepEqual(anneesTouchees('fic|ABCD1234', 'arles|dpe', 2026), [2026]);
  const sig = { ...SIG, declaration: 'lmnp' };
  await avecFaux({ 'signature:lmnp:2025': sig, 'signature:fci:2025': SIG }, {}, async ({ etat, ecrits }) => {
    await assert.rejects(deciderDoc('t', 2026, 'fic|ABCD1234', 'ignore'), (x) => x.verrou && /lmnp 2025/.test(x.message));
    await assert.rejects(deciderGestion('t', 'fci', 2026, 'doc|juridique|statuts|unique', 'introuvable'), (x) => x.verrou && /fci 2025/.test(x.message));
    assert.equal(ecrits.length, 0);
    // année 2026 non signée, décision qui ne vaut que pour 2026 : passe sans motif
    assert.deepEqual(await deciderDoc('t', 2026, 'fic|ABCD1234', 'doublon'), { ok: true });
    // avec motif : version gardée dans l'année signée touchée
    const r = await deciderDoc('t', 2026, 'fic|EFGH5678', 'ignore', { motif: 'pas un justificatif, publicité' });
    assert.equal(r.version.ecritDans, 2026);
    assert.equal(confirmees(etat, 'versions:lmnp:2025').length, 1);
  });
});

test('LMNP deciderPointage : même verrou ; ancienne décision gardée', async () => {
  await avecFaux({ 'signature:lmnp:2025': { ...SIG, declaration: 'lmnp' } }, { 'décisions.json': { 'BRED|2025-05-02|12,00': 'perso' } }, async ({ ecrits }) => {
    await assert.rejects(deciderPointage('t', 2025, 'BRED|2025-05-02|12,00', 'lmnp lehavre'), (x) => x.status === 423);
    assert.equal(ecrits.length, 0);
    const r = await deciderPointage('t', 2025, 'BRED|2025-05-02|12,00', 'lmnp lehavre', { motif: 'ampoules du Havre, facture retrouvée' });
    assert.deepEqual([r.version.avant, r.version.apres], ['perso', 'lmnp lehavre']);
  });
});

test('deciderEntreeLMNP : refus sans motif, version avec motif, aucune version si OneDrive refuse', async () => {
  const cle = 'banque|BRED|2025-03-02|120.00|c';
  const sig = { 'signature:lmnp:2025': { ...SIG, declaration: 'lmnp' } };
  await avecFaux(sig, { 'décisions.json': { [cle]: 'loyer' } }, async ({ ecrits }) => {
    await assert.rejects(deciderEntreeLMNP('t', 2025, cle, 'caution du locataire', 'VIR DUPONT'), (x) => x.verrou);
    assert.equal(ecrits.length, 0);
    const r = await deciderEntreeLMNP('t', 2025, cle, 'caution du locataire', 'VIR DUPONT', { motif: 'caution, pas un loyer' });
    assert.deepEqual([r.version.avant, r.version.apres], ['loyer', 'caution du locataire']);
    assert.equal(JSON.parse(ecrits[0].body)[cle], 'caution du locataire');
  });
  await avecFaux(sig, { 'décisions.json': { [cle]: 'loyer' } }, async ({ etat }) => {
    await assert.rejects(deciderEntreeLMNP('t', 2025, cle, 'caution du locataire', 'VIR DUPONT', { motif: 'caution, pas un loyer' }), /500/);
    assert.deepEqual(etat.get('versions:lmnp:2025'), []);
  }, { putStatus: 500 });
});

test('ajouterChargeLMNP et majReportLMNP : refus sans motif, version avec motif, aucune version si Excel refuse', async () => {
  const sig = { 'signature:lmnp:2025': { ...SIG, declaration: 'lmnp' } };
  const charges = { address: 'Charges!A1:J2', values: [['Date', 'Bien', 'Catégorie', 'Fournisseur', 'Objet'], ['2025-01-03', 'Arles', 'Énergie', 'EDF', 'élec']] };
  const reports = { address: 'Reports!A1:C2', values: [['Nature', 'Montant', 'Remarque'], ['Amortissements reportés', 1000, 'liasse 2024']] };
  const fichiers = { "worksheets('Charges')/usedRange": charges, "worksheets('Reports')/usedRange": reports };
  const ligne = { date: '2025-06-01', bien: 'Arles', fournisseur: 'Leroy', objet: 'ampoules', montant: 12 };
  await avecFaux(sig, fichiers, async ({ etat, ecrits }) => {
    await assert.rejects(ajouterChargeLMNP('t', null, ligne), (x) => x.verrou);
    await assert.rejects(majReportLMNP('t', 2025, 'Amortissements reportés', 1200, 'liasse corrigée'), (x) => x.verrou);
    assert.equal(ecrits.length, 0, 'refus AVANT toute écriture');
    const c = await ajouterChargeLMNP('t', null, { ...ligne, motif: 'facture retrouvée après signature' });
    assert.equal(c.ok, true); assert.equal(c.version.avant, null); assert.equal(c.ligne, 3);
    const rp = await majReportLMNP('t', 2025, 'Amortissements reportés', 1200, 'liasse corrigée', { motif: 'liasse corrigée par Fideliance' });
    assert.deepEqual(rp.version.avant, { montant: 1000, remarque: 'liasse 2024' });
    assert.equal(confirmees(etat, 'versions:lmnp:2025').length, 2);
  });
  await avecFaux(sig, fichiers, async ({ etat }) => {
    await assert.rejects(ajouterChargeLMNP('t', null, { ...ligne, motif: 'facture retrouvée après signature' }), /refusée \(500\)/);
    await assert.rejects(majReportLMNP('t', 2025, 'Amortissements reportés', 1200, 'liasse corrigée', { motif: 'liasse corrigée par Fideliance' }), /refusée \(500\)/);
    assert.deepEqual(etat.get('versions:lmnp:2025'), []);
  }, { putStatus: 500 });
});

// ---------- Constat 2 : questions de la nuit sur une année signée ----------
test('constat 4 : alerte par anomalie (empreinte + pièces), faite seulement après la tâche, sinon réessayée ; texte avec nombre et noms', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG }), taches = [];
  let panne = true;
  const deps = { lireEtat: e.lire, ecrireEtat: e.ecrire, tache: async (t) => { if (panne) throw new Error('cœur en panne'); taches.push(t); return { action: 'cree' }; } };
  const pieces = [{ id: 'V1', nom: 'scan 1.pdf' }, { id: 'V2', nom: 'scan 2.pdf' }];
  const a1 = await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite', pieces }, deps);
  assert.deepEqual([a1.nouvelle, a1.faite], [true, false], 'tâche pas créée : alerte pas faite');
  assert.match(a1.texte, /FCI 2025 : année validée : à corriger avec un motif via Claude \(2 fichiers : scan 1\.pdf, scan 2\.pdf\)/);
  assert.ok(a1.id.includes(SIG.empreinte.slice(0, 12)), 'empreinte dans l’identifiant');
  panne = false;
  const a2 = await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite', pieces }, deps);
  assert.deepEqual([a2.nouvelle, a2.faite], [false, true], 'réessayée puis faite');
  const a3 = await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite', pieces }, deps);
  assert.deepEqual([a3.nouvelle, a3.faite], [false, true]);
  assert.equal(taches.length, 1, 'une seule tâche pour la même anomalie');
  const a4 = await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite', pieces: [...pieces, { id: 'V3', nom: 'scan 3.pdf' }] }, deps);
  assert.equal(a4.nouvelle, true, 'nouvelle pièce = nouvelle alerte');
  assert.equal(taches.length, 2);
  // nouvelle signature : nouvelle alerte pour les mêmes pièces
  e.m.set('signature:fci:2025', { ...SIG, empreinte: 'autre000000000' });
  assert.equal((await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite', pieces }, deps)).nouvelle, true);
  assert.equal((await alertesVerrou(e.lire)).length, 3);
});

test('constat 1 : écriture réussie mais confirmation en échec = pas d’erreur, « à confirmer » visible, réconciliée la nuit', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  let ecritures = 0;
  const ecrire = async (k, v) => { if (k.startsWith('versions:') && ++ecritures === 2) throw new Error('mémoire 500'); return e.ecrire(k, v); };
  const verrou = await verrouPeriode({ decl: 'fci', an: 2025, motif: MOTIF, lireEtat: e.lire });
  let ecrit = 0;
  const r = await avecVersion({ verrou, cle: 'k', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: ecrire }, async () => { ecrit++; });
  assert.equal(ecrit, 1);
  assert.equal(r.version.etat, 'à confirmer');
  assert.deepEqual((await versionsDe('fci', 2025, 'k', e.lire)).map((v) => v.etat), ['à confirmer'], 'versionsDe la montre');
  const n = await reconcilierVersions({ decl: 'fci', an: 2025, valeur: async () => 'b', lireEtat: e.lire, ecrireEtat: e.ecrire });
  assert.equal(n.confirmees, 1);
  assert.deepEqual((await versionsDe('fci', 2025, 'k', e.lire)).map((v) => [v.etat, v.version]), [['confirmée', 1]]);
  // « en attente » restée (serveur arrêté) : fichier différent et plus d'une heure = retirée ; « à confirmer » différente = divergente
  e.m.set('versions:fci:2025', [{ id: 'x1', cle: 'k2', etat: 'en attente', apres: 'z', quand: '2026-12-06T08:00:00Z', signature: SIG.empreinte }, { id: 'x2', cle: 'k3', etat: 'à confirmer', apres: 'z', quand: '2026-12-06T08:00:00Z', signature: SIG.empreinte }]);
  const n2 = await reconcilierVersions({ decl: 'fci', an: 2025, valeur: async () => 'autre', maintenant: now, lireEtat: e.lire, ecrireEtat: e.ecrire });
  assert.deepEqual(n2, { confirmees: 0, retirees: 1, divergentes: 1, taches: 0 });
  assert.deepEqual((await versionsDe('fci', 2025, null, e.lire)).map((v) => [v.cle, v.etat]), [['k3', 'divergente']]);
});

test('constat 1 : deciderGestion, confirmation en échec : la décision est écrite, réponse ok, version « à confirmer »', async () => {
  const cle = 'doc|banque|releve|2025-10';
  await avecFaux({ 'signature:fci:2025': SIG }, { 'décisions.json': { [cle]: 'introuvable' } }, async ({ etat, ecrits }) => {
    const r = await deciderGestion('t', 'fci', 2025, cle, 'sansobjet', { motif: MOTIF });
    assert.equal(r.ok, true);
    assert.equal(r.version.etat, 'à confirmer');
    assert.equal(JSON.parse(ecrits[0].body)[cle], 'sansobjet');
    assert.deepEqual(etat.get('versions:fci:2025').map((v) => v.etat), ['en attente'], 'marque impossible aussi : reste en attente, réconciliée la nuit');
  }, { postEchoue: (n, l) => l.cle === 'versions:fci:2025' && n >= 2 });
});

test('constat 2 : deux deciderDoc en même temps = deux décisions dans le fichier (même file d’attente)', async () => {
  await avecFaux({}, {}, async ({ ecrits }) => {
    const [a, b] = await Promise.all([deciderDoc('t', 2026, 'fic|AAAA1111', 'doublon'), deciderDoc('t', 2026, 'fic|BBBB2222', 'doublon')]);
    assert.deepEqual([a, b], [{ ok: true }, { ok: true }]);
    const dernier = JSON.parse(ecrits.filter((x) => /cisions\.json/.test(x.url)).pop().body);
    assert.equal(dernier['fic|AAAA1111'], 'doublon');
    assert.equal(dernier['fic|BBBB2222'], 'doublon');
    // entrée LMNP et pointage sur le même fichier, en même temps
    await Promise.all([deciderPointage('t', 2026, 'BRED|2026-05-02|12,00', 'perso'), deciderEntreeLMNP('t', 2026, 'banque|BRED|2026-03-02|120.00|c', 'caution du locataire', 'VIR DUPONT')]);
    const fin = JSON.parse(ecrits.filter((x) => /cisions\.json/.test(x.url)).pop().body);
    assert.deepEqual(['fic|AAAA1111', 'fic|BBBB2222', 'BRED|2026-05-02|12,00', 'banque|BRED|2026-03-02|120.00|c'].map((k) => k in fin), [true, true, true, true]);
  });
});

test('constat 3 : retirer un « ignore » qui touchait une année voisine signée demande le motif', async () => {
  const sig = { ...SIG, declaration: 'lmnp' };
  await avecFaux({ 'signature:lmnp:2025': sig }, { 'décisions.json': { 'fic|ABCD1234': 'ignore' } }, async ({ etat, ecrits }) => {
    await assert.rejects(deciderDoc('t', 2026, 'fic|ABCD1234', 'arles|dpe'), (x) => x.verrou && /lmnp 2025/.test(x.message));
    assert.equal(ecrits.length, 0, 'refus avant toute écriture');
    const r = await deciderDoc('t', 2026, 'fic|ABCD1234', 'arles|dpe', { motif: 'c’est le DPE d’Arles, pas à ignorer' });
    assert.deepEqual([r.version.avant, r.version.apres], ['ignore', 'arles|dpe']);
    assert.equal(confirmees(etat, 'versions:lmnp:2025').length, 1);
  });
});

test('constat 7 : lot de l’écran vérifié en entier avant la 1re écriture ; liste de la 2e année en échec = 1re retirée', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG }), sauv = async () => ({ quand: new Date().toISOString() });
  // 2026 non signée, mais la clé « unique » touche 2025 signée : tout le lot est refusé
  await assert.rejects(verifierLotGestion('fci', 2026, ['doc|banque|releve|2026-10', 'doc|juridique|statuts|unique'], 'introuvable', { lire: sauv, lireEtat: e.lire }), (x) => x.verrou);
  assert.match((await verifierLotGestion('fci', 2026, ['doc|banque|releve|2026-10', 'pas une clé'], 'sansobjet', { lire: sauv, lireEtat: e.lire })).erreur, /illisible.*rien n'est écrit/);
  assert.deepEqual(await verifierLotGestion('fci', 2026, ['doc|banque|releve|2026-10', 'doc|banque|releve|2026-11'], 'sansobjet', { lire: sauv, lireEtat: e.lire }), { ok: true });
  const { readFileSync } = await import('node:fs');
  const home = readFileSync(new URL('../api/home.js', import.meta.url), 'utf8'), i = home.indexOf("op === 'gestion-decision') {");
  assert.ok(home.indexOf('verifierLotGestion(', i) < home.indexOf('deciderGestion(at', i), 'home.js vérifie le lot avant la boucle');
  // deux années signées : la liste de la 2e refuse → la 1re est retirée, rien n'est écrit
  e.m.set('signature:fci:2026', { ...SIG, empreinte: 'sig2026000000' });
  const verrou = await verrouPeriode({ decl: 'fci', an: 2025, ans: [2025, 2026], motif: MOTIF, lireEtat: e.lire });
  let ecrit = 0;
  const ecrire = async (k, v) => { if (k === 'versions:fci:2026') throw new Error('mémoire 500'); return e.ecrire(k, v); };
  await assert.rejects(avecVersion({ verrou, cle: 'k', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: ecrire }, async () => { ecrit++; }), (x) => x.status === 423);
  assert.equal(ecrit, 0);
  assert.deepEqual(e.m.get('versions:fci:2025'), []);
});

test('boîte : pas de question pour une société dont l’année est signée ; réponse refusée (verrou) = question close, alerte', async () => {
  const etatFci = { societe: 'fci', nom: 'FCI', groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: [{ id: 'V1', nom: 'scan.pdf', dossier: 'FCI', modifie: '2026-01-01T10:00:00Z' }] }] };
  const etatCh = { ...etatFci, societe: 'chelsy', nom: 'Chelsy' };
  const posees = [], alertes = [];
  const r = await poserQuestionsBoite([etatFci, etatCh], 2025, { poser: async (q) => { posees.push(q); return { nouvelle: true }; }, fiches: async () => ({ fiches: new Map([['V1', { id: 'V1', erreur: 'illisible : texte vide' }]]), erreur: null }), maintenant: now,
    signee: async (s) => s === 'fci', alerter: async (a) => { alertes.push(a); } });
  assert.deepEqual(posees.map((q) => q.action.societe), ['chelsy']);
  assert.deepEqual(r.anneeValidee, ['fci']);
  assert.deepEqual(alertes.map((a) => [a.decl, a.an]), [['fci', 2025]]);
  // question déjà ouverte avant la signature : la réponse ne lève plus (pas de réouverture en boucle), rien n'est écrit
  const rep = await repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2025, groupe: 'banque', doc: null, fichiers: ['V1'] }, 'Oui', {
    jeton: async () => 't', lireDecisions: async () => ({ decisions: {} }),
    decider: async () => { throw Object.assign(new Error(MESSAGE_VERROU), { status: 423, verrou: true }); },
    alerter: async (a) => { alertes.push(a); return { texte: 'FCI 2025 : année validée : à corriger avec un motif via Claude' }; } });
  assert.equal(rep.annee_validee, true);
  assert.equal(rep.ranges, 0);
  assert.equal(alertes.length, 2);
  assert.deepEqual(alertes[1].reponse.cles, ['fic|V1'], 'la réponse de Franck est gardée pour la correction');
  // avec la vraie alerte : après la question close, l'anomalie reste visible (verrou-alertes) et la tâche porte la réponse
  const e = faussesCles({ 'signature:fci:2025': SIG }), taches = [];
  await repondreBoite({ type: 'boite_quoi', societe: 'fci', an: 2025, groupe: 'banque', doc: 'releve', fichiers: ['V9'] }, 'Oui', {
    jeton: async () => 't', lireDecisions: async () => ({ decisions: {} }),
    decider: async () => { throw Object.assign(new Error(MESSAGE_VERROU), { status: 423, verrou: true }); },
    alerter: (a) => alerteVerrou(a, { lireEtat: e.lire, ecrireEtat: e.ecrire, tache: async (t) => { taches.push(t); return { action: 'cree' }; } }) });
  const vues = await alertesVerrou(e.lire);
  assert.equal(vues.length, 1);
  assert.match(vues[0].texte, /FCI 2025 : année validée/);
  assert.match(taches[0].detail, /decider_gestion.*banque\|releve.*fic\|V9/);
});

test('rien en trop : pas de question « note de frais » sur une année LMNP signée ; réponse refusée = close, alerte', async () => {
  const verdicts = [{ statut: 'hors note de frais', id: 'P1', nom: 'f.pdf', dest: 'FCI', fournisseur: 'OVH', preuve: { cle: 'BRED|2025-05-02|12,00', date: '2025-05-02', compte: 'BRED' } }];
  const etat = new Map(), posees = [], alertes = [];
  const o = { an: 2025, auj: '2026-12-06', etatLire: async (k) => etat.get(k) || {}, etatEcrire: async (k, v) => { etat.set(k, v); }, poser: async (q) => { posees.push(q); } };
  const r = await poserRienEnTrop(verdicts, { ...o, signee: true, alerter: async (a) => { alertes.push(a); } });
  assert.equal(posees.length, 0);
  assert.equal(r.anneeValidee, 1);
  assert.equal(alertes[0].decl, 'lmnp');
  const r2 = await poserRienEnTrop(verdicts, { ...o, signee: false });
  assert.equal(r2.posees, 1, 'année non signée : la question est posée');
  const rep = await repondreRienEnTrop({ type: 'rien_en_trop', genre: 'ndf', piece: 'P1', an: 2025, dest: 'FCI', debit: 'BRED|2025-05-02|12,00', objet: 'facture OVH' }, 'Oui', {
    etatLire: o.etatLire, etatEcrire: o.etatEcrire, jeton: async () => 't', decisionsPointage: async () => ({}), aujourdhui: '2026-12-06',
    deciderPointage: async () => { throw Object.assign(new Error(MESSAGE_VERROU), { status: 423, verrou: true }); },
    alerter: async (a) => { alertes.push(a); return { texte: 'LMNP 2025 : année validée : à corriger avec un motif via Claude' }; } });
  assert.match(rep.decision, /année validée/);
  assert.equal(alertes.length, 2);
});

// ---------- 3e relecture ----------
test('relecture 3, constat 1 : base en panne à la confirmation puis correction de la même clé = la 1re est confirmée, pas retirée', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  let panne = false;
  const ecrire = async (k, v) => { if (panne) throw new Error('mémoire 500'); return e.ecrire(k, v); };
  const verrou = await verrouPeriode({ decl: 'fci', an: 2025, motif: MOTIF, lireEtat: e.lire });
  const deps = { lireEtat: e.lire, ecrireEtat: ecrire };
  await avecVersion({ verrou, cle: 'k', avant: 'a', apres: 'b', quand: '2026-12-06T08:00:00Z', ...deps }, async () => { panne = true; });
  assert.deepEqual((await versionsDe('fci', 2025, 'k', e.lire)).map((v) => v.etat), ['en attente'], 'ni confirmée ni « à confirmer » : base en panne');
  panne = false;
  await avecVersion({ verrou, cle: 'k', avant: 'b', apres: 'c', quand: '2026-12-06T08:30:00Z', ...deps }, async () => {});
  const n = await reconcilierVersions({ decl: 'fci', an: 2025, valeur: async () => 'c', maintenant: now, lireEtat: e.lire, ecrireEtat: e.ecrire, tache: null });
  assert.equal(n.retirees, 0);
  assert.equal(n.confirmees, 1);
  assert.deepEqual((await versionsDe('fci', 2025, 'k', e.lire)).map((v) => [v.apres, v.etat]), [['b', 'confirmée'], ['c', 'confirmée']]);
  // écriture vraiment pas faite : la version suivante part de l'ancienne valeur → la version restée en attente est retirée
  e.m.set('versions:fci:2025', [
    { id: 'y1', cle: 'k', etat: 'en attente', avant: 'a', apres: 'b', quand: '2026-12-06T08:00:00Z', signature: SIG.empreinte },
    { id: 'y2', cle: 'k', etat: 'confirmée', version: 1, avant: 'a', apres: 'c', quand: '2026-12-06T08:30:00Z', signature: SIG.empreinte }
  ]);
  const n2 = await reconcilierVersions({ decl: 'fci', an: 2025, valeur: async () => 'c', maintenant: now, lireEtat: e.lire, ecrireEtat: e.ecrire, tache: null });
  assert.equal(n2.retirees, 1);
});

test('relecture 3, constat 2 : correction suivante légitime ≠ divergence ; vraie divergence = une tâche par clé, réessayée', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  const v = (id, cle, etat, avant, apres, quand) => ({ id, cle, etat, avant, apres, quand, motif: MOTIF, signature: SIG.empreinte });
  e.m.set('versions:fci:2025', [
    v('a1', 'k', 'à confirmer', 'a', 'b', '2026-12-06T08:00:00Z'),
    v('a2', 'k', 'confirmée', 'b', 'c', '2026-12-06T08:30:00Z'),
    v('d1', 'k3', 'à confirmer', 'p', 'y', '2026-12-06T08:00:00Z'),
    v('d2', 'k3', 'à confirmer', 'q', 'z', '2026-12-06T08:10:00Z')
  ]);
  const taches = [];
  let panne = true;
  const tache = async (t) => {
    if (panne) throw new Error('cœur en panne');
    taches.push(t);
    return { action: 'cree' };
  };
  const valeur = async (x) => (x.cle === 'k' ? 'c' : 'autre');
  const o = { decl: 'fci', an: 2025, valeur, maintenant: now, lireEtat: e.lire, ecrireEtat: e.ecrire, tache };
  const n1 = await reconcilierVersions(o);
  assert.deepEqual(n1, { confirmees: 1, retirees: 0, divergentes: 2, taches: 0 });
  assert.equal((await versionsDe('fci', 2025, 'k', e.lire))[0].etat, 'confirmée', 'la correction suivante confirme la 1re');
  const k3 = (await versionsDe('fci', 2025, 'k3', e.lire)).map((x) => [x.etat, x.tacheFaite, x.reel]);
  assert.deepEqual(k3, [['divergente', false, 'autre'], ['divergente', false, 'autre']]);
  panne = false;
  const n2 = await reconcilierVersions(o);
  assert.equal(n2.taches, 1, 'tâche réessayée la nuit suivante, une seule pour la clé');
  assert.match(taches[0].titre, /FCI : année validée, valeur changée hors Mon QG \(k3\)/);
  assert.equal(taches[0].source_id, 'versions-divergente:fci:k3', 'une tâche par clé, toutes années confondues');
  assert.match(taches[0].detail, /^2025 : /);
  await reconcilierVersions(o);
  assert.equal(taches.length, 1, 'jamais deux tâches pour la même clé');
});

test('relecture 3, constat 2 : versions du registre (charge, report) relues dans la cellule ; réconciliation au début de papiers()', async () => {
  const { valeurRegistre } = await import('../api/_lmnp_decisions.js');
  const charges = { address: 'Charges!A1:J2', values: [['Date', 'Bien', 'Catégorie', 'Fournisseur', 'Objet'], ['2025-06-01', 'Arles', 'Divers', 'Leroy', 'ampoules', 12, 12, 'Charge', '', '']] };
  const reports = { address: 'Reports!A1:C2', values: [['Nature', 'Montant', 'Remarque'], ['Amortissements reportés', 1200, 'liasse corrigée']] };
  const fichiers = { "worksheets('Charges')/usedRange": charges, "worksheets('Reports')/usedRange": reports };
  await avecFaux({}, fichiers, async () => {
    const apres = ['2025-06-01', 'Arles', 'Divers', 'Leroy', 'ampoules', 12, 12, 'Charge', '', ''];
    assert.deepEqual(await valeurRegistre('t', { cle: 'charge|2025-06-01|Arles|ampoules', ecritDans: 2025, apres }), apres);
    const absente = { cle: 'charge|2025-07-01|Arles|peinture', ecritDans: 2025, apres: ['2025-07-01', 'Arles', '', '', 'peinture'] };
    assert.equal(await valeurRegistre('t', absente), undefined);
    const report = await valeurRegistre('t', { cle: 'report|amortissements reportés', ecritDans: 2025, apres: null });
    assert.deepEqual(report, { montant: 1200, remarque: 'liasse corrigée' });
    const e = faussesCles();
    e.m.set('versions:lmnp:2025', [{
      id: 'r1', cle: 'report|amortissements reportés', etat: 'à confirmer', decl: 'lmnp', ecritDans: 2025, quand: '2026-12-06T08:00:00Z',
      avant: { montant: 1000, remarque: 'liasse 2024' }, apres: { montant: 1200, remarque: 'liasse corrigée' }
    }]);
    const n = await reconcilierVersions({ decl: 'lmnp', an: 2025, valeur: (x) => valeurRegistre('t', x), lireEtat: e.lire, ecrireEtat: e.ecrire, tache: null });
    assert.equal(n.confirmees, 1);
  });
  const { readFileSync } = await import('node:fs');
  const garde = readFileSync(new URL('../api/_garde.js', import.meta.url), 'utf8');
  const i = garde.indexOf('export async function papiers(');
  assert.ok(garde.indexOf('reconcilierNuit(', i) < garde.indexOf('etatGestion(at', i), 'réconciliation avant la lecture des papiers');
  // 18/12 : étape « papiers » coupée des contrôles de nuit (plan de reconstruction, étape 0)
  assert.doesNotMatch(readFileSync(new URL('../.github/workflows/controles-nuit.yml', import.meta.url), 'utf8'), /quoi=papiers/);
});

test('relecture 3, constat 3 : alerte déjà là : la nouvelle réponse de Franck est ajoutée à l’alerte et à la tâche (une 2e aussi)', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG }), taches = [];
  const tache = async (t) => {
    taches.push(t);
    return { action: taches.length > 1 ? 'maj' : 'cree' };
  };
  const deps = { lireEtat: e.lire, ecrireEtat: e.ecrire, tache };
  const a = { decl: 'fci', an: 2025, sujet: 'boite', pieces: [{ id: 'V1', nom: 'scan.pdf' }] };
  await alerteVerrou(a, deps); // question de la nuit : pas de réponse
  const r1 = { choix: 'Oui', outil: 'decider_gestion', decision: 'banque|releve', cles: ['fic|V1'] };
  const r2 = { ...r1, choix: 'Non', decision: 'ignore' };
  await alerteVerrou({ ...a, reponse: r1 }, deps);
  await alerteVerrou({ ...a, reponse: r1 }, deps);
  await alerteVerrou({ ...a, reponse: r2 }, deps);
  assert.equal(taches.length, 3, 'création, puis une mise à jour par réponse différente');
  assert.equal(new Set(taches.map((t) => t.source_id)).size, 1, 'toujours la même tâche');
  assert.match(taches[1].detail, /Réponse de Franck : .*banque\|releve/);
  assert.match(taches[2].detail, /Réponses de Franck : .*banque\|releve.*ignore/);
  const [vue] = await alertesVerrou(e.lire);
  assert.deepEqual(vue.reponses.map((x) => x.choix), ['Oui', 'Non']);
  assert.equal(vue.faite, true);
});

test('relecture 3, constat 4 : marquage « faite » ou alerte en échec = la réponse ne lève jamais ; la nuit réessaie', async () => {
  const { relancerAlertes } = await import('../api/_porte.js');
  const e = faussesCles({ 'signature:fci:2025': SIG }), taches = [];
  let ecrituresAlertes = 0;
  const ecrire = async (k, v) => {
    if (k === 'verrou-alertes' && ++ecrituresAlertes === 2) throw new Error('mémoire 500');
    return e.ecrire(k, v);
  };
  const tache = async (t) => {
    taches.push(t);
    return { action: 'cree' };
  };
  const a = await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite', pieces: [{ id: 'V1' }] }, { lireEtat: e.lire, ecrireEtat: ecrire, tache });
  assert.equal(a.faite, true, 'tâche créée, marquage perdu : pas d’erreur');
  assert.equal((await alertesVerrou(e.lire))[0].faite, false);
  const n = await relancerAlertes({ lireEtat: e.lire, ecrireEtat: e.ecrire, tache });
  assert.deepEqual(n, { faites: 1, restantes: 0 });
  assert.equal((await alertesVerrou(e.lire))[0].faite, true);
  assert.equal(new Set(taches.map((t) => t.source_id)).size, 1, 'même tâche (même source) : pas de doublon');
  // alerte qui lève : repondreBoite et repondreRienEnTrop répondent quand même (question close, rien écrit)
  const verrouille = async () => { throw Object.assign(new Error(MESSAGE_VERROU), { status: 423, verrou: true }); };
  const casse = async () => { throw new Error('base en panne'); };
  const boite = { type: 'boite_quoi', societe: 'fci', an: 2025, groupe: 'banque', doc: null, fichiers: ['V1'] };
  const rb = await repondreBoite(boite, 'Oui', { jeton: async () => 't', lireDecisions: async () => ({ decisions: {} }), decider: verrouille, alerter: casse });
  assert.equal(rb.annee_validee, true);
  const etat = new Map();
  const action = { type: 'rien_en_trop', genre: 'ndf', piece: 'P1', an: 2025, dest: 'FCI', debit: 'BRED|2025-05-02|12,00', objet: 'facture OVH' };
  const rr = await repondreRienEnTrop(action, 'Oui', {
    etatLire: async (k) => etat.get(k) || {},
    etatEcrire: async (k, v) => { etat.set(k, v); },
    jeton: async () => 't',
    decisionsPointage: async () => ({}),
    aujourdhui: '2026-12-06',
    deciderPointage: verrouille,
    alerter: casse
  });
  assert.match(rr.decision, /année validée/);
});

test('relecture 3, constat 5 : deux deciderPointage en même temps = les deux lignes « décidé » dans le pointage', async () => {
  const pointage = { lignes: [{ cle: 'BRED|2026-05-02|12,00', statut: 'à justifier' }, { cle: 'BRED|2026-05-03|15,00', statut: 'à justifier' }] };
  await avecFaux({}, { 'bancaire.json': pointage }, async ({ ecrits }) => {
    await Promise.all([
      deciderPointage('t', 2026, 'BRED|2026-05-02|12,00', 'perso'),
      deciderPointage('t', 2026, 'BRED|2026-05-03|15,00', 'perso')
    ]);
    const fin = JSON.parse(ecrits.filter((x) => /bancaire\.json/.test(x.url)).pop().body);
    assert.deepEqual(fin.lignes.map((l) => l.statut), ['décidé', 'décidé']);
    assert.deepEqual(fin.compte, { 'décidé': 2 });
  });
});

// ---------- 4e relecture ----------
test('relecture 4 : majReportLMNP refuse un montant hors format (V8), avant toute écriture', async () => {
  await avecFaux({}, {}, async ({ ecrits }) => {
    const r = await majReportLMNP('t', 2025, 'Amortissements reportés', '12,345', 'liasse corrigée');
    assert.ok(r.erreur, 'montant à 3 décimales refusé');
    assert.equal(ecrits.length, 0);
  });
});

test('relecture 4 : date du registre rendue en numéro par Excel (45809 = 2025-06-01) : doublon vu, version confirmée', async () => {
  const { valeurRegistre } = await import('../api/_lmnp_decisions.js');
  const charges = { address: 'Charges!A1:J2', values: [['Date', 'Bien', 'Catégorie', 'Fournisseur', 'Objet'], [45809, 'Arles', 'Divers', 'Leroy', 'ampoules', 12, 12, 'Charge', '', '']] };
  await avecFaux({}, { "worksheets('Charges')/usedRange": charges }, async ({ ecrits }) => {
    const apres = ['2025-06-01', 'Arles', 'Divers', 'Leroy', 'ampoules', 12, 12, 'Charge', '', ''];
    assert.deepEqual(await valeurRegistre('t', { cle: 'charge|2025-06-01|Arles|ampoules', ecritDans: 2025, apres }), apres);
    const r = await ajouterChargeLMNP('t', 2025, { date: '2025-06-01', bien: 'Arles', fournisseur: 'Leroy', objet: 'ampoules', montant: 12, motif: 'D88 : 2025 définitive, motif exigé' });
    assert.match(r.erreur, /existe déjà/);
    assert.equal(ecrits.length, 0);
  });
});

test('relecture 4 : une correction écrite dans une autre année ne confirme pas la version restée en attente (scénario A)', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  e.m.set('versions:fci:2025', [
    { id: 'z1', cle: 'doc|juridique|statuts|unique', etat: 'en attente', avant: 'a', apres: 'b', ecritDans: 2025, quand: '2026-12-06T08:00:00Z', signature: SIG.empreinte },
    { id: 'z2', cle: 'doc|juridique|statuts|unique', etat: 'confirmée', version: 1, avant: 'b', apres: 'c', ecritDans: 2026, quand: '2026-12-06T08:30:00Z', signature: SIG.empreinte }
  ]);
  const n = await reconcilierVersions({ decl: 'fci', an: 2025, valeur: async () => 'a', maintenant: now, lireEtat: e.lire, ecrireEtat: e.ecrire, tache: null });
  assert.equal(n.retirees, 1, '2026 avait déjà « b » : rien ne prouve l’écriture dans 2025');
  assert.equal(n.confirmees, 0);
});

test('relecture 4 : tâche « même source » close = rouverte et détail ajouté ; anciennes alertes sans genre = libellé lu dans le sujet', async () => {
  const { tacheGarde, relancerAlertes } = await import('../api/_porte.js');
  const appels = [];
  const tacheClose = { id: 'T1', statut: 'faite', detail: '2025 : ancien', version: 3 };
  const coeur = {
    creerTache: async () => ({ action: 'maj', tache: tacheClose, raison: 'meme_source' }),
    rouvrirTache: async (id) => { appels.push(['rouvrir', id]); return { tache: { ...tacheClose, statut: 'ouverte', version: 4 } }; },
    base: { modifier: async (table, id, champs, version) => { appels.push(['modifier', id, champs.detail, version]); } }
  };
  await tacheGarde({ titre: 'x', detail: '2026 : nouveau', source_id: 's' }, 'ajouter', coeur);
  assert.deepEqual(appels, [['rouvrir', 'T1'], ['modifier', 'T1', '2025 : ancien · 2026 : nouveau', 4]]);
  appels.length = 0;
  await tacheGarde({ titre: 'x', detail: '2025 : ancien', source_id: 's' }, 'ajouter', coeur);
  assert.deepEqual(appels, [], 'déjà dans le détail : rien à changer');
  // alerte gardée avant le 06/12 (sans genre ni sujet) : « débits » pour le rien en trop
  const e = faussesCles(), taches = [];
  e.m.set('verrou-alertes', [{ id: 'lmnp:2025:rien-en-trop-ndf:abc:xyz', texte: 'LMNP 2025 : année validée', faite: false, pieces: [{ id: 'D1', nom: 'débit 1' }] }]);
  await relancerAlertes({ lireEtat: e.lire, ecrireEtat: e.ecrire, tache: async (t) => { taches.push(t); return { action: 'cree' }; } });
  assert.match(taches[0].detail, /Débits : débit 1\./);
});

// ---------- 5e relecture ----------
test('relecture 5, scénario 1 : 2e divergence de la même clé (tâche déjà faite et close) = nouvel appel, une fois par nuit', async () => {
  const e = faussesCles({ 'signature:fci:2025': SIG });
  const v = (id, etat, apres, quand, plus = {}) => ({ id, cle: 'k', etat, avant: 'x' + id, apres, quand, motif: MOTIF, signature: SIG.empreinte, ...plus });
  e.m.set('versions:fci:2025', [
    v('d1', 'divergente', 'y', '2026-12-05T08:00:00Z', { tacheFaite: true, reel: 'autre' }),
    v('d2', 'à confirmer', 'z', '2026-12-06T08:00:00Z'),
    v('d3', 'à confirmer', 'w', '2026-12-06T08:10:00Z')
  ]);
  const taches = [];
  const tache = async (t) => {
    taches.push(t);
    return { action: 'maj' };
  };
  const n = await reconcilierVersions({ decl: 'fci', an: 2025, valeur: async () => 'autre', maintenant: now, lireEtat: e.lire, ecrireEtat: e.ecrire, tache });
  assert.equal(n.taches, 1, 'la nouvelle divergence est signalée malgré la tâche déjà faite');
  assert.equal(taches.length, 1, 'un seul appel pour la clé cette nuit');
  assert.match(taches[0].detail, /devait écrire "z"/);
  assert.deepEqual((await versionsDe('fci', 2025, 'k', e.lire)).map((x) => x.tacheFaite), [true, true, true]);
});

test('relecture 5, scénario 2 : charge de 12 € changée en 999 dans Excel = divergente, pas confirmée', async () => {
  const { valeurRegistre } = await import('../api/_lmnp_decisions.js');
  const apres = ['2025-06-01', 'Arles', 'Divers', 'Leroy', 'ampoules', 12, 12, 'Charge', '', ''];
  const ligne = (montant) => ({ address: 'Charges!A1:J2', values: [['Date'], [45809, 'Arles', 'Divers', 'Leroy', 'ampoules', montant, montant, 'Charge', '', '']] });
  await avecFaux({}, { "worksheets('Charges')/usedRange": ligne(12) }, async () => {
    assert.deepEqual(await valeurRegistre('t', { cle: 'charge|2025-06-01|Arles|ampoules', ecritDans: 2025, apres }), apres, 'même ligne : confirmée');
  });
  await avecFaux({}, { "worksheets('Charges')/usedRange": ligne(999) }, async () => {
    const e = faussesCles();
    e.m.set('versions:lmnp:2025', [{ id: 'c1', cle: 'charge|2025-06-01|Arles|ampoules', etat: 'à confirmer', avant: null, apres, ecritDans: 2025, decl: 'lmnp', quand: '2026-12-06T08:00:00Z', motif: MOTIF }]);
    const n = await reconcilierVersions({ decl: 'lmnp', an: 2025, valeur: (x) => valeurRegistre('t', x), lireEtat: e.lire, ecrireEtat: e.ecrire, tache: null });
    assert.deepEqual([n.confirmees, n.divergentes], [0, 1]);
    assert.equal((await versionsDe('lmnp', 2025, null, e.lire))[0].reel[5], 999);
  });
});

test('relecture 5, scénario 3 : mois seul contre date Excel = comparé au mois ; date sans jour refusée sur une année signée', async () => {
  const charges = { address: 'Charges!A1:J2', values: [['Date'], [45809, 'Arles', 'Divers', 'Leroy', 'ampoules', 12, 12, 'Charge', '', '']] };
  // D88 : 2025 est définitive (liasse corrigée déposée) ; le cas « année non signée » se teste sur 2024 (45444 = 2024-06-01)
  const c24 = { address: 'Charges!A1:J2', values: [['Date'], [45444, 'Arles', 'Divers', 'Leroy', 'ampoules', 12, 12, 'Charge', '', '']] };
  await avecFaux({}, { "worksheets('Charges')/usedRange": c24 }, async ({ ecrits }) => {
    const r = await ajouterChargeLMNP('t', 2024, { date: '2024-06', bien: 'Arles', fournisseur: 'Leroy', objet: 'ampoules', montant: 12 });
    assert.match(r.erreur, /existe déjà/, 'pas de 3e ligne en doublon');
    assert.equal(ecrits.length, 0);
  });
  await avecFaux({ 'signature:lmnp:2025': { ...SIG, declaration: 'lmnp' } }, { "worksheets('Charges')/usedRange": charges }, async ({ ecrits }) => {
    const r = await ajouterChargeLMNP('t', 2025, { date: '2025-07', bien: 'Arles', fournisseur: 'Leroy', objet: 'peinture', montant: 30, motif: 'facture retrouvée après signature' });
    assert.match(r.erreur, /jour/);
    assert.equal(ecrits.length, 0);
  });
});

test('relecture 5, scénario 4 : ajouterChargeLMNP vide aussi l’état ; deciderEntreeLMNP ne vide que l’état', async () => {
  const { readFileSync } = await import('node:fs');
  const dec = readFileSync(new URL('../api/_lmnp_decisions.js', import.meta.url), 'utf8');
  const i = dec.indexOf('export async function ajouterChargeLMNP('), fin = dec.indexOf('\nexport ', i + 10);
  assert.match(dec.slice(i, fin), /L\.oublierChiffres\(\);[\s\S]*L\.oublierEtat\(\);/);
  const ent = readFileSync(new URL('../api/_lmnp_entrees.js', import.meta.url), 'utf8');
  const j = ent.indexOf('export async function deciderEntreeLMNP(');
  assert.match(ent.slice(j), /L\.oublierEtat\(\)/);
  assert.doesNotMatch(ent.slice(j, ent.indexOf('\n}\n', j)), /oublierCaches/);
});

test('relecture 5, scénario 5 : détail au plafond = ligne de l’année remplacée, plus anciennes résumées, nouvelle ligne jamais perdue', async () => {
  const { ajouterLigne } = await import('../api/_porte.js');
  const long = (an, c) => `${an} : ${c.repeat(500)}`;
  const avant = [long(2022, 'a'), long(2023, 'b'), long(2024, 'c')].join(' · ');
  const r1 = ajouterLigne(avant, long(2023, 'n'));
  assert.ok(r1.length <= 1900);
  assert.ok(r1.endsWith(long(2023, 'n')), 'nouvelle ligne entière, à la fin');
  assert.ok(!r1.includes(long(2023, 'b')), 'ligne de la même année remplacée');
  const r2 = ajouterLigne(r1, long(2025, 'm'));
  assert.ok(r2.length <= 1900);
  assert.ok(r2.endsWith(long(2025, 'm')));
  assert.match(r2, /^\(\d+ lignes? plus anciennes? retirées? : historique complet dans les versions\)/);
  assert.equal(ajouterLigne(r2, long(2025, 'm')), r2, 'déjà là : rien ne change');
});

test('relecture 5, scénario 6 : deposerPointage réapplique les décisions du fichier au moment du dépôt', async () => {
  const { deposerPointage } = await import('../api/_lmnp.js');
  await avecFaux({}, { 'décisions.json': { 'BRED|2026-05-02|12,00': 'perso' } }, async ({ ecrits }) => {
    const data = { compte: { 'à justifier': 2 }, lignes: [{ cle: 'BRED|2026-05-02|12,00', statut: 'à justifier' }, { cle: 'BRED|2026-05-03|15,00', statut: 'à justifier' }] };
    assert.deepEqual(await deposerPointage('t', 2026, data), { ok: true });
    const fin = JSON.parse(ecrits.filter((x) => /bancaire\.json/.test(x.url)).pop().body);
    assert.deepEqual(fin.lignes.map((l) => [l.statut, l.raison || null]), [['décidé', 'perso'], ['à justifier', null]]);
  });
});

test('4e relecture du 07/12 : alerte ratée sans effet, mais « temps dépassé » n’est jamais avalé (boîte, rien en trop)', async () => {
  const etatFci = { societe: 'fci', nom: 'FCI', groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: [{ id: 'V1', nom: 'scan.pdf', dossier: 'FCI', modifie: '2026-01-01T10:00:00Z' }] }] };
  const base = { poser: async () => ({ nouvelle: true }), fiches: async () => ({ fiches: new Map(), erreur: null }), maintenant: now, signee: async () => true };
  const r = await poserQuestionsBoite([etatFci], 2025, { ...base, alerter: async () => { throw new Error('mémoire 500'); } });
  assert.deepEqual(r.anneeValidee, ['fci'], 'autre panne : sans effet, comme avant');
  await assert.rejects(poserQuestionsBoite([etatFci], 2025, { ...base, alerter: async () => { throw new Error('temps dépassé avant « alerte de la boîte »'); } }), /temps dépassé/);
  const verdicts = [{ statut: 'hors note de frais', id: 'P1', nom: 'f.pdf', dest: 'FCI', fournisseur: 'OVH', preuve: { cle: 'BRED|2025-05-02|12,00', date: '2025-05-02', compte: 'BRED' } }];
  const o = { an: 2025, auj: '2026-12-06', etatLire: async () => ({}), etatEcrire: async () => {}, poser: async () => {}, signee: true };
  assert.equal((await poserRienEnTrop(verdicts, { ...o, alerter: async () => { throw new Error('mémoire 500'); } })).anneeValidee, 1);
  await assert.rejects(poserRienEnTrop(verdicts, { ...o, alerter: async () => { throw new Error('temps dépassé avant « alerte rien en trop »'); } }), /temps dépassé/);
});

test('point 35 (07/12) : noter_chiffre sur une déclaration perso signée : sans motif refusé avant écriture ; avec motif = version', async () => {
  const { noterChiffre } = await import('../api/_gestion.js');
  const SIGP = { ...SIG, declaration: 'perso' };
  await avecFaux({ 'signature:perso:2025': SIGP }, {}, async ({ etat }) => {
    const a = { an: 2025, libelle: 'Revenus de gérant (case 1GB)', cle: 'revenus.1GB', montant: 27655, source: 'avis 2026.pdf' };
    await assert.rejects(noterChiffre(a), (x) => x.status === 423 && x.message.startsWith(MESSAGE_VERROU));
    assert.equal(etat.has('chiffres_connus'), false, 'rien n’est écrit sans motif');
    const r = await noterChiffre({ ...a, motif: MOTIF });
    assert.equal(r.ok, true, JSON.stringify(r));
    const h = await versionsDe('perso', 2025, 'chiffre|revenus.1GB');
    assert.deepEqual(h.map((v) => [v.avant, v.apres, v.motif]), [[null, 27655, MOTIF]]);
    // année non signée : aucun motif demandé, aucune version
    assert.equal((await noterChiffre({ ...a, an: 2026 })).ok, true);
    assert.equal(etat.has('versions:perso:2026'), false);
  });
});
