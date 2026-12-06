// Audit 12 du 05/12/2026.
//  M2. Relance Notion fusionnée (alias:<notion_id> du transfert) ou sans copie dans le cœur (relanceCreee ratée, erreur avalée) :
//      lireAvantFermer rendait 'fermer' SANS lire le mail → un accusé « Bien reçu » fermait l'attente « Répondu ».
//      Désormais l'alias est suivi ; sans copie le mail est lu quand même (même lecteur, mêmes règles d'échec) ; seule une relance
//      déjà fermée dans le cœur ferme Notion sans lecture. relanceModifiee suit l'alias (Notion et cœur fermés ensemble) ;
//      relanceCreee réessaie 3 fois puis trace « copie-ratee:<id> » et rend { action: 'echec' }.
//  m2. Fichier reconnu sans date du dossier PERMANENT d'un bien : « à classer » chaque année → une seule fois (année de sa date
//      de modification) ; « ignorer » (fic|<id>) vaut pour toutes les années.
//  m3. Remarque d'un FEC LMNP (séparateur « ; ») jamais affichée → notesFEC, note orange ; fiable inchangé.
//  m4. Fichier NON reconnu sans date dans le dossier de l'année (« LMNP25/Le Havre ») ignoré en silence → « à classer » de l'année.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { coeur } = await import('../api/_coeur/index.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { LECTURE_ESSAIS_MAX } = await import('../api/_coeur/lecteur.js');
const robots = await import('../api/_coeur/robots.js');
const pont = await import('../api/_coeur/pont.js');
const L = await import('../api/_lmnp.js');
const SRC = await import('../api/_lmnp_sources.js');

const JOUR = '2026-12-05';
const ACCUSE = { id: 'M1', subject: 'RE: Devis toiture', bodyPreview: 'Réponse automatique : bien reçu, nous revenons vers vous.', from: { emailAddress: { address: 'martin@couverture.fr', name: 'Martin' } } };

async function silence(f) {
  const w = console.warn, e = console.error, f0 = globalThis.fetch, cle = process.env.GEMINI_API_KEY;
  console.warn = () => {}; console.error = () => {}; delete process.env.GEMINI_API_KEY;
  try { return await f(); } finally { console.warn = w; console.error = e; globalThis.fetch = f0; if (cle !== undefined) process.env.GEMINI_API_KEY = cle; else delete process.env.GEMINI_API_KEY; }
}
// IA simulée (Gemini) : rend le JSON donné
function iaRend(json) {
  process.env.GEMINI_API_KEY = 'faux';
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), { status: 200 });
}
async function monter() {
  const base = baseMemoire();
  robots.brancherBase(base); pont.brancherBase(base);
  const k = coeur({ base, aujourdhui: () => JOUR });
  await k.creerRelance({ objet: 'Devis toiture', contact: 'Martin', destinataires: ['martin@couverture.fr'], envoye_le: '2026-12-01', notion_id: 'N1' });
  await base.etatEcrire('alias:N2', { table: 'qg_relances', id: base.tables.qg_relances[0].id });
  return { base, k };
}
const finir = () => { robots.brancherBase(null); pont.brancherBase(null); };

// ---------- M2 ----------
test('M2 : relance fusionnée (alias) → le mail est lu ; accusé ou IA en panne → « garder », attente ouverte', () => silence(async () => {
  const { base } = await monter();
  try {
    assert.equal(await robots.lireAvantFermer({ id: 'N2' }, ACCUSE), 'garder');
    assert.equal(base.tables.qg_relances[0].statut, 'ouverte');
    iaRend({ genre: 'accuse', certitude: 99 });
    assert.equal(await robots.lireAvantFermer({ id: 'N2' }, { ...ACCUSE, id: 'M2' }), 'garder');
    assert.equal(base.tables.qg_relances[0].statut, 'ouverte');
  } finally { finir(); }
}));

test('M2 : relance fusionnée, vraie réponse → « fermer », cœur fermé ; relanceModifiee suit l\'alias', () => silence(async () => {
  const { base } = await monter();
  try {
    iaRend({ genre: 'reponse', certitude: 99 });
    assert.equal(await robots.lireAvantFermer({ id: 'N2' }, ACCUSE), 'fermer');
    assert.equal(base.tables.qg_relances[0].statut, 'fermee');
    // déjà fermée dans le cœur : Notion s'aligne (seul « fermer » sans lecture)
    assert.equal(await robots.lireAvantFermer({ id: 'N2' }, { ...ACCUSE, id: 'M9' }), 'fermer');
  } finally { finir(); }
  const b2 = await monter();
  try {
    await pont.relanceModifiee('N2', 'repondu');
    assert.equal(b2.base.tables.qg_relances[0].statut, 'fermee');
  } finally { finir(); }
}));

test('M2 : relance Notion SANS copie dans le cœur → lue quand même : panne comptée, accusé gardé, réponse fermée', () => silence(async () => {
  const { base } = await monter();
  try {
    assert.equal(await robots.lireAvantFermer({ id: 'N3', dossier: 'Devis toiture', contact: 'Martin' }, ACCUSE), 'garder');
    assert.equal((await base.etats('lecture:N3:m1'))[''].n, 1);
    iaRend({ genre: 'accuse', certitude: 99 });
    assert.equal(await robots.lireAvantFermer({ id: 'N3', dossier: 'Devis toiture' }, { ...ACCUSE, id: 'M2' }), 'garder');
    assert.ok((await base.etats('accuse:M2'))['']);
    iaRend({ genre: 'doute', certitude: 50 });
    assert.equal(await robots.lireAvantFermer({ id: 'N3', dossier: 'Devis toiture' }, { ...ACCUSE, id: 'M3' }), 'garder');
    iaRend({ genre: 'reponse', certitude: 99 });
    assert.equal(await robots.lireAvantFermer({ id: 'N3', dossier: 'Devis toiture' }, { ...ACCUSE, id: 'M4' }), 'fermer');
    iaRend({ genre: 'question', certitude: 99, demande: 'envoyer les photos du toit' });
    assert.equal(await robots.lireAvantFermer({ id: 'N3', dossier: 'Devis toiture' }, { ...ACCUSE, id: 'M5' }), 'fermer');
    assert.ok((base.tables.qg_taches || []).some((t) => /envoyer les photos du toit/.test(t.titre)));
    assert.equal(base.tables.qg_relances[0].statut, 'ouverte'); // l'autre relance (N1) n'est pas touchée
  } finally { finir(); }
}));

test(`M2 : sans copie, IA en panne ${LECTURE_ESSAIS_MAX} fois → tâche « Réponse à lire à la main », jamais « fermer »`, () => silence(async () => {
  const { base } = await monter();
  try {
    for (let i = 0; i < LECTURE_ESSAIS_MAX + 2; i++) assert.equal(await robots.lireAvantFermer({ id: 'N3', dossier: 'Devis toiture', contact: 'Martin' }, ACCUSE), 'garder');
    assert.equal((base.tables.qg_taches || []).filter((t) => /^Réponse à lire à la main/.test(t.titre)).length, 1);
  } finally { finir(); }
}));

test('M2 : relanceCreee en échec → 3 essais, trace « copie-ratee », { action: echec } (plus jamais avalé)', () => silence(async () => {
  const base = baseMemoire();
  let essais = 0;
  const inserer = base.inserer.bind(base);
  base.inserer = async (table, l) => { if (table === 'qg_relances') { essais++; throw new Error('Supabase 503'); } return inserer(table, l); };
  pont.brancherBase(base);
  try {
    const r = await pont.relanceCreee({ id: 'N7', dossier: 'Devis fenêtres', contact: 'Paul', envoye_le: JOUR });
    assert.equal(r.action, 'echec'); assert.match(r.erreur, /503/);
    assert.equal(essais, 3);
    assert.equal((await base.etats('copie-ratee:N7'))[''].notion_id, 'N7');
  } finally { finir(); }
}));

// ---------- m2 / m4 ----------
const havre = L.BIENS.find((x) => x.id === 'lehavre');
const [PERMANENT, DE_L_ANNEE] = havre.dossiers.map((d) => (typeof d === 'function' ? d(2025) : d));
const noms = (l) => l.map((f) => f.nom);

test('m2 : reconnu sans date dans le dossier permanent → « à classer » une seule fois (année de modification)', () => {
  const fs1 = ['Taxe foncière.pdf', 'Attestation assurance PNO.pdf'].map((nom, i) => ({ id: 'P' + i, nom, lien: 'l', dossier: PERMANENT, modifie: '2025-03-10T10:00:00Z' }));
  // 05/12 (audit 13, m1) : 2025 est close dans config/lmnp.json → ressort en 2026 ; ici années toutes ouvertes (anneesCloses: {})
  const ouv = { anneesCloses: {} };
  assert.deepEqual(noms(L.nonReconnus(havre.docs, fs1, 2025, {}, ouv)), ['Taxe foncière.pdf', 'Attestation assurance PNO.pdf']);
  assert.deepEqual(L.nonReconnus(havre.docs, fs1, 2024, {}, ouv), []);
  assert.deepEqual(L.nonReconnus(havre.docs, fs1, 2026, {}, ouv), []);
  assert.deepEqual(noms(L.nonReconnus(havre.docs, fs1, 2026)), ['Taxe foncière.pdf', 'Attestation assurance PNO.pdf']);
  assert.deepEqual(L.nonReconnus(havre.docs, fs1, 2025), []);
  // modifié le 31/12 à 23 h 30 à Paris (UTC : 22 h 30) : année de Paris
  assert.equal(L.nonReconnus(havre.docs, [{ ...fs1[0], modifie: '2025-12-31T22:30:00Z' }], 2025, {}, ouv).length, 1);
  assert.equal(L.anneeDuDossier(PERMANENT), null);
  assert.equal(L.anneeDuDossier(DE_L_ANNEE), 2025);
  assert.equal(L.anneeDuDossier('{BANQUES}/BRED/2026'), 2026);
});

test('m2 : « ignorer » un fichier (fic|<id>) vaut pour les autres années ; un classement par document reste à son année', () => {
  const d = L.decisionsCorrigees({}, [{ 'fic|P0': 'ignore', 'fic|P1': 'lehavre|taxe' }]);
  assert.equal(d['fic|P0'], 'ignore');
  assert.equal(d['fic|P1'], undefined);
  assert.equal(L.decisionsCorrigees({ 'fic|P0': 'lehavre|taxe' }, [{ 'fic|P0': 'ignore' }])['fic|P0'], 'lehavre|taxe'); // l'année elle-même décide
  const f = [{ id: 'P0', nom: 'Taxe foncière.pdf', lien: 'l', dossier: PERMANENT, modifie: '2026-01-10T10:00:00Z' }];
  assert.deepEqual(L.nonReconnus(havre.docs, f, 2026, d), []);
});

test('m4 : non reconnu sans date dans le dossier de l\'année → « à classer » de cette année seulement', () => {
  const f = [{ id: 'C', nom: 'Courrier syndic.pdf', lien: 'l', dossier: DE_L_ANNEE }, { id: 'D', nom: 'Scan quittance.jpg', lien: 'l', dossier: DE_L_ANNEE }];
  assert.deepEqual(noms(L.nonReconnus(havre.docs, f, 2025)), ['Courrier syndic.pdf', 'Scan quittance.jpg']);
  assert.deepEqual(L.nonReconnus(havre.docs, f, 2026), []);
  // dossier permanent : un inconnu sans date n'est toujours pas demandé (il n'a pas d'année)
  assert.deepEqual(L.nonReconnus(havre.docs, [{ ...f[0], dossier: PERMANENT }], 2025), []);
});

// ---------- m3 ----------
const EN_TETE = 'JournalCode;JournalLib;EcritureNum;EcritureDate;CompteNum;CompteLib;CompAuxNum;CompAuxLib;PieceRef;PieceDate;EcritureLib;Debit;Credit;EcritureLet;DateLet;ValidDate;Montantdevise;Idevise';
const FEC_PV = [EN_TETE, 'VE;Ventes;1;20251231;706000;Loyers;;;F1;20251231;Loyers;0,00;1200,00;;;20251231;;', 'VE;Ventes;1;20251231;411000;Client;;;F1;20251231;Loyers;1200,00;0,00;;;20251231;;'].join('\n');

test('m3 : FEC LMNP en « ; » → note « FEC non conforme… à redemander au cabinet » (notesFEC), FEC quand même utilisé', () => silence(async () => {
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (!u.startsWith('https://graph.microsoft.com')) throw new Error('réseau coupé (simulé)');
    if (u.includes('/search(q=')) return new Response(JSON.stringify({ value: ['FEC LMNP 2025.txt'].map((n) => ({ name: n, file: {}, parentReference: { path: '/drive/root:/01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP/LMNP25' }, webUrl: 'https://x/' + n, lastModifiedDateTime: '2026-04-01T00:00:00Z' })) }), { status: 200 });
    return new Response(FEC_PV, { status: 200 });
  };
  const r = await SRC.lireFECs('t', 2025);
  assert.ok(r.fecAn, 'FEC 2025 utilisé');
  assert.deepEqual(r.notesFEC, ['FEC non conforme : séparateur ; — à redemander au cabinet (FEC LMNP 2025.txt)']);
  assert.deepEqual(r.alertes, []);
}));

test('m3 : l\'écran LMNP affiche notesFEC (note orange) ; fiable ne dépend pas de la note', () => {
  const ecran = fs.readFileSync(new URL('../public/lmnp.js', import.meta.url), 'utf8');
  assert.match(ecran, /notesFEC/);
  assert.match(ecran, /if \(!l\.length\) return noteFEC\(c\)/);
  const moteur = fs.readFileSync(new URL('../api/_lmnp.js', import.meta.url), 'utf8');
  assert.match(moteur, /data\.notesFEC = notesFEC|\.\.\.\(notesFEC\.length \? \{ notesFEC \} : \{\}\)/); // 06/12 : FEC lus avant la liasse, notesFEC posé dans data
  assert.doesNotMatch(moteur, /fiable:[^,]*notesFEC/);
});
