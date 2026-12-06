// V6 (06/12/2026) : une période validée par Franck (feuille signée, qg_etat `signature:<decl>:<an>`) est verrouillée.
// Toute modification ensuite passe par la même porte d'écriture (api/_porte.js) : sans motif écrit = refusée AVANT d'écrire ;
// avec motif = nouvelle version (qg_etat `versions:<decl>:<an>`), « en attente » puis confirmée seulement si l'écriture réussit ;
// l'ancienne décision reste lisible. Les robots de nuit ne posent plus de question sur une année signée (alerte unique).
import test from 'node:test';
import assert from 'node:assert/strict';
import { porteEcriture, verrouPeriode, avecVersion, versionsDe, motifValide, MOTIF_MIN, MESSAGE_VERROU, alerteVerrou } from '../api/_porte.js';
import { deciderGestion } from '../api/_gestion.js';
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
  assert.deepEqual(v, { verrouillee: false });
  let ecrit = 0;
  assert.deepEqual(await avecVersion({ verrou: v, cle: 'x', avant: 'a', apres: 'b', lireEtat: e.lire, ecrireEtat: e.ecrire }, async () => { ecrit++; return 'ok'; }), { resultat: 'ok', version: null });
  assert.equal(ecrit, 1);
  assert.equal(e.m.size, 0);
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
async function avecFaux(etatInit, fichiersInit, fn, { putStatus = 200 } = {}) {
  const avant = globalThis.fetch, env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://faux.supabase.local'; process.env.SUPABASE_SERVICE_KEY = 'x';
  const etat = new Map(Object.entries({ sauvegarde: { quand: new Date().toISOString() }, ...etatInit }));
  const ecrits = [];
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  globalThis.fetch = async (url, o = {}) => {
    url = decodeURIComponent(String(url));
    if (url.includes('faux.supabase.local')) {
      if (url.includes('qg_etat?select')) { const k = /cle=eq\.(.*)$/.exec(url)[1]; return json(etat.has(k) ? [{ valeur: etat.get(k), maj: 'x' }] : []); }
      if (url.includes('qg_etat?on_conflict')) { const [l] = JSON.parse(o.body); etat.set(l.cle, l.valeur); return new Response('', { status: 201 }); }
      return json([]);
    }
    if (url.includes('graph.microsoft.com')) {
      if (o.method === 'PUT' || o.method === 'PATCH') { ecrits.push({ url, body: o.body }); return new Response('', { status: putStatus }); }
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
test('alerte unique (une seule fois par année et sujet), texte lisible', async () => {
  const e = faussesCles(), taches = [];
  const deps = { lireEtat: e.lire, ecrireEtat: e.ecrire, tache: async (t) => { taches.push(t); } };
  const a1 = await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite' }, deps);
  const a2 = await alerteVerrou({ decl: 'fci', an: 2025, sujet: 'boite' }, deps);
  assert.equal(a1.nouvelle, true); assert.equal(a2.nouvelle, false);
  assert.match(a1.texte, /FCI 2025 : année validée : à corriger avec un motif via Claude/);
  assert.equal(taches.length, 1);
  assert.equal(taches[0].source_id, 'verrou:fci:2025:boite');
});

test('boîte : pas de question pour une société dont l’année est signée ; réponse refusée (verrou) = question close, alerte', async () => {
  const etatFci = { societe: 'fci', nom: 'FCI', groupes: [{ id: 'banque', nom: 'Banque', docs: [], aClasser: [{ id: 'V1', nom: 'scan.pdf', dossier: 'FCI', modifie: '2026-01-01T10:00:00Z' }] }] };
  const etatCh = { ...etatFci, societe: 'chelsy', nom: 'Chelsy' };
  const posees = [], alertes = [];
  const r = await poserQuestionsBoite([etatFci, etatCh], 2025, { poser: async (q) => { posees.push(q); return { nouvelle: true }; }, fiches: async () => ({ fiches: new Map(), erreur: null }), maintenant: now,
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
