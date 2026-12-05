// Audit 11 du 05/12/2026.
//  M2. IA en panne → lecture « inconnu » → l'attente se FERMAIT (même sur un simple accusé de réception automatique),
//      contre la règle de _tri_envois (« lecture en panne → on réessaie au passage suivant »). Désormais : l'attente reste
//      ouverte, le mail est relu au passage suivant ; au 10e échec, tâche « Réponse à lire à la main » (jamais de fermeture).
//  M3. Un FEC TROUVÉ mais illisible (séparateur, colonnes, OneDrive 423/4xx, rangé en .zip) était traité comme ABSENT :
//      liasse sur la balance de la config avec « ✅ », ou « Pas de FEC… demande-le au cabinet » alors qu'il y est.
//      Désormais { nonLu, illisible, erreur: 'FEC trouvé mais illisible : <nom> (<raison>)' } (bandeau orange). Le « ; »
//      (export CSV, non réglementaire selon l'art. A47 A-1 du LPF) est lu, avec une remarque et un contrôle en échec.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const { coeur } = await import('../api/_coeur/index.js');
const { baseMemoire } = await import('../api/_coeur/base.js');
const { lireReponse, LECTURE_ESSAIS_MAX } = await import('../api/_coeur/lecteur.js');
const robots = await import('../api/_coeur/robots.js');
const LI = await import('../api/_liasse_is.js');
const CPT = await import('../api/_compta.js');
const { parseFEC, SEP_NON_REGLEMENTAIRE } = await import('../api/_fec.js');
const { FCI, CHELSY } = await import('../api/_config.js');

const JOUR = '2026-12-05';
const ACCUSE = { id: 'M1', de: 'compta@cabinet.fr', de_nom: 'Cabinet', objet: 'RE: Bilan 2025 de FCI', texte: 'Accusé de réception automatique : nous avons bien reçu votre message.', conversation_id: 'CID1', recu: '2026-12-02T09:00:00Z', lien: 'https://x/M1' };

async function monter(ia) {
  const base = baseMemoire();
  let appels = 0;
  const k = coeur({ base, aujourdhui: () => JOUR, qui: 'tri', lire: (r, m) => lireReponse(r, m, { ia: async (t) => { appels++; return ia(t); } }) });
  await k.creerRelance({ objet: 'Bilan 2025 de FCI', contact: 'Cabinet <compta@cabinet.fr>', destinataires: ['compta@cabinet.fr'], envoye_le: '2026-12-01', conversation_id: 'CID1', source: 'tri' });
  return { k, base, r: base.tables.qg_relances[0], appels: () => appels };
}
const panne = async () => { throw new Error('API Anthropic 529 overloaded (simulé)'); };
async function silence(f) { const w = console.warn; console.warn = () => {}; try { return await f(); } finally { console.warn = w; } }

// ---------- M2 ----------
test('M2 : IA en panne → un accusé de réception NE ferme PAS l’attente (relue au passage suivant)', () => silence(async () => {
  const { k, base, r } = await monter(panne);
  const l = await k.reponseLue(r, ACCUSE);
  assert.equal(l.fait, 'garder');
  assert.equal(base.tables.qg_relances[0].statut, 'ouverte');
  assert.equal(base.tables.qg_taches.length, 0);
  const res = await k.mailRecu(ACCUSE);
  assert.deepEqual(res.fermees, [], 'mailRecu : rien de fermé non plus');
  assert.equal(base.tables.qg_relances[0].statut, 'ouverte');
}));

test('M2 : 10 lectures ratées → tâche « Réponse à lire à la main », attente toujours ouverte, plus d’appel IA ensuite', () => silence(async () => {
  assert.equal(LECTURE_ESSAIS_MAX, 10);
  const { k, base, r, appels } = await monter(async () => null); // IA sans réponse exploitable
  for (let i = 1; i < LECTURE_ESSAIS_MAX; i++) assert.equal((await k.reponseLue(r, ACCUSE)).fait, 'garder', `essai ${i}`);
  assert.equal(base.tables.qg_taches.length, 0);
  const l = await k.reponseLue(r, ACCUSE);
  assert.equal(l.fait, 'a-lire');
  assert.equal(base.tables.qg_taches.length, 1);
  assert.match(base.tables.qg_taches[0].titre, /^Réponse à lire à la main : Cabinet/);
  assert.equal(base.tables.qg_taches[0].mail_lien, 'https://x/M1');
  assert.equal(base.tables.qg_relances[0].statut, 'ouverte', 'jamais fermée à l’aveugle');
  const n = appels();
  assert.equal((await k.reponseLue(r, ACCUSE)).fait, 'a-lire');
  assert.equal(appels(), n, 'le mail n’est plus relu');
  assert.equal(base.tables.qg_taches.length, 1, 'une seule tâche');
  // un autre mail du même fil est lu normalement
  const k2 = coeur({ base, aujourdhui: () => JOUR, lire: async () => ({ genre: 'reponse' }) });
  assert.equal((await k2.reponseLue(r, { ...ACCUSE, id: 'M2' })).fait, 'fermee');
}));

test('M2 : IA revenue au passage suivant → la vraie lecture s’applique (accusé gardé, réponse fermée)', () => silence(async () => {
  let enPanne = true;
  const { k, base, r } = await monter(async () => { if (enPanne) throw new Error('529'); return { genre: 'accuse', certitude: 95 }; });
  assert.equal((await k.reponseLue(r, ACCUSE)).fait, 'garder');
  enPanne = false;
  assert.equal((await k.reponseLue(r, ACCUSE)).fait, 'accuse');
  assert.equal(base.tables.qg_relances[0].statut, 'ouverte');
}));

test('M2 : compteur des lectures illisible (base en panne) → rien de fermé, IA pas appelée', () => silence(async () => {
  const { k, base, r, appels } = await monter(async () => ({ genre: 'reponse', certitude: 99 }));
  base.etats = async () => { throw new Error('Supabase 503'); };
  assert.equal((await k.reponseLue(r, ACCUSE)).fait, 'garder');
  assert.equal(appels(), 0);
  assert.equal(base.tables.qg_relances[0].statut, 'ouverte');
}));

test('M2 : relance Notion (lireAvantFermer) avec IA en panne → « garder »', () => silence(async () => {
  const base = baseMemoire();
  robots.brancherBase(base);
  try {
    const k = coeur({ base, aujourdhui: () => JOUR });
    await k.creerRelance({ objet: 'Devis toiture', contact: 'Martin', destinataires: ['martin@couverture.fr'], envoye_le: '2026-12-01', notion_id: 'N1' });
    // le cœur de robots.js lit avec la vraie IA : sans clé → inconnu
    const cle = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
    try {
      const v = await robots.lireAvantFermer({ id: 'N1' }, { id: 'R1', subject: 'RE: Devis', bodyPreview: 'Bien reçu', from: { emailAddress: { address: 'martin@couverture.fr', name: 'Martin' } } });
      assert.equal(v, 'garder');
    } finally { if (cle !== undefined) process.env.ANTHROPIC_API_KEY = cle; }
    assert.equal(base.tables.qg_relances[0].statut, 'ouverte');
  } finally { robots.brancherBase(null); }
}));

test('M2 : la doc du lecteur ne dit plus « inconnu → fermeture »', () => {
  const src = fs.readFileSync(new URL('../api/_coeur/lecteur.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /on garde l'ancienne règle \(fermeture\)/);
});

// ---------- M3 ----------
const EN_TETE = 'JournalCode;JournalLib;EcritureNum;EcritureDate;CompteNum;CompteLib;CompAuxNum;CompAuxLib;PieceRef;PieceDate;EcritureLib;Debit;Credit;EcritureLet;DateLet;ValidDate;Montantdevise;Idevise';
const fecPV = (an) => [EN_TETE, `VE;Ventes;1;${an}1231;411000;Clients;;;F1;${an}1231;Vente;1000,00;0,00;;;;;`, `VE;Ventes;1;${an}1231;706000;Prestations;;;F1;${an}1231;Vente;0,00;1000,00;;;;;`].join('\n');

test('M3 : parseFEC lit un FEC en « ; » complet, avec la remarque « non réglementaire » ; « ; » sans les colonnes → refusé', () => {
  const r = parseFEC(fecPV(2025));
  assert.equal(r.lignes, 2);
  assert.equal(r.equilibre.ok, true);
  assert.deepEqual(r.remarques, [SEP_NON_REGLEMENTAIRE]);
  assert.match(SEP_NON_REGLEMENTAIRE, /A47 A-1/);
  const tab = parseFEC(fecPV(2025).replace(/;/g, '\t'));
  assert.deepEqual(tab.remarques, []);
  assert.match(parseFEC('a;b;c\n1;2;3').erreurs[0], /séparateur introuvable/);
  // un « ; » dans un libellé : colonne de trop → ligne refusée (jamais de montants décalés)
  const decale = parseFEC(fecPV(2025).replace('Vente;1000', 'Vente; acompte;1000'));
  assert.ok(decale.erreurs.some((e) => /colonnes/.test(e)));
});

// Faux OneDrive : la recherche rend les fichiers donnés ; contenu = texte donné, ou un statut
let tour = 0;
function fauxOneDrive(fichiers, contenu) {
  const quand = new Date(Date.UTC(2026, 3, 1) + ++tour * 1000).toISOString(); // date unique : le cache de texteDe ne sert pas
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (!u.startsWith('https://graph.microsoft.com')) throw new Error('réseau coupé (simulé)');
    if (u.includes('/search(q=')) return new Response(JSON.stringify({ value: fichiers.map((n) => ({ name: n, file: {}, parentReference: { path: '/drive/root:/02 - FCI/Bilans et impôts 2025' }, webUrl: 'https://x/' + n, lastModifiedDateTime: quand })) }), { status: 200 });
    return typeof contenu === 'number' ? new Response('x', { status: contenu }) : new Response(contenu, { status: 200 });
  };
}
async function vite(f) {
  const f0 = globalThis.fetch, w = console.warn; console.warn = () => {};
  try { return await f(); } finally { globalThis.fetch = f0; console.warn = w; }
}

test('M3 : FEC officiel en « ; » (.csv) → lu, contrôle « format réglementaire » en échec, jamais « ✅ » muet', () => vite(async () => {
  fauxOneDrive(['812345678FEC20251231.csv'], fecPV(2025));
  const f = await CPT.fecAnnee('t', 2025, { entite: 'FCI' });
  assert.equal(f.nom, '812345678FEC20251231.csv');
  assert.deepEqual(f.remarques, [SEP_NON_REGLEMENTAIRE]);
  const r = LI.liasseSociete(FCI, 2025, f);
  assert.equal(r.source.type, 'fec');
  assert.ok(r.controles.some((c) => !c.ok && /réglementaire/.test(c.nom)));
  assert.equal(r.points[0].titre, 'FEC au format non réglementaire');
}));

test('M3 : FEC trouvé mais OneDrive répond 423 → « FEC trouvé mais illisible », pas absent ; 404 reste absent', () => vite(async () => {
  fauxOneDrive(['812345678FEC20251231.txt'], 423);
  const f = await CPT.fecAnnee('t', 2025, { entite: 'FCI' });
  assert.equal(f.nonLu, true); assert.equal(f.illisible, true);
  assert.match(f.erreur, /^FEC trouvé mais illisible : 812345678FEC20251231\.txt \(OneDrive a répondu 423\)/);
  fauxOneDrive(['812345678FEC20251231.txt'], 404);
  assert.equal(await CPT.fecAnnee('t', 2025, { entite: 'FCI' }), null);
}));

test('M3 : FEC trouvé au format refusé (virgules) → illisible avec la raison ; jamais « Pas de FEC… demande au cabinet »', () => vite(async () => {
  fauxOneDrive(['FEC 2026 FCI.txt'], fecPV(2026).replace(/;/g, ','));
  const f = await CPT.fecAnnee('t', 2026, { entite: 'FCI' });
  assert.equal(f.nonLu, true);
  assert.match(f.erreur, /FEC trouvé mais illisible : FEC 2026 FCI\.txt \(séparateur introuvable/);
  const r = LI.liasseSociete(FCI, 2026, f);
  assert.equal(r.nonLu, true);
  assert.doesNotMatch(r.raison, /Pas de FEC/);
  assert.match(r.raison, /FEC 2026 FCI\.txt/);
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../public/liasse-is.js', import.meta.url), 'utf8'), ctx);
  const h = ctx.window.LiasseIS.html(r, 'Test');
  assert.match(h, /FEC trouvé mais illisible — rien n’est sûr/);
  assert.doesNotMatch(h, /OneDrive en panne|Pas de FEC/);
}));

test('M3 : FCI 2025, FEC illisible → balance prise mais signalée, contrôle « FEC lu » en échec, pas « ✅ »', () => {
  const r = LI.liasseSociete(FCI, 2025, { nonLu: true, illisible: true, erreur: 'FEC trouvé mais illisible : X.txt (colonnes manquantes : Debit)' });
  assert.equal(r.source.type, 'balance');
  assert.equal(r.points[0].titre, LI.FEC_ILLISIBLE);
  const c = r.controles.find((x) => /FEC 2025 lu/.test(x.nom));
  assert.equal(c.ok, false); assert.match(c.detail, /X\.txt/);
  assert.match(r.alerte, /Demande au cabinet le FEC 2025 au format réglementaire/);
});

test('M3 : FEC rangé en .zip / .xml / .xlsx → « FEC trouvé dans un format non lu » ; « Envoi du FEC ….xlsx » et PDF restent ignorés', () => vite(async () => {
  for (const nom of ['812345678FEC20251231.zip', 'FEC 2025 FCI.xml', 'FEC 2025 FCI.xlsx']) {
    fauxOneDrive([nom], 'PK');
    const f = await CPT.fecAnnee('t', 2025, { entite: 'FCI' });
    assert.equal(f && f.nonLu, true, nom);
    assert.match(f.erreur, new RegExp('^FEC trouvé dans un format non lu \\(' + nom.replace(/\./g, '\\.') + '\\)'));
  }
  fauxOneDrive(['Envoi du FEC 2025 FCI.xlsx', 'FEC 2025 FCI.pdf'], 'x');
  assert.equal(await CPT.fecAnnee('t', 2025, { entite: 'FCI' }), null);
  // un vrai .txt lisible l'emporte sur un .zip voisin
  fauxOneDrive(['FEC 2025 FCI.txt', 'FEC 2025 FCI.zip'], fecPV(2025).replace(/;/g, '\t'));
  assert.equal((await CPT.fecAnnee('t', 2025, { entite: 'FCI' })).nom, 'FEC 2025 FCI.txt');
}));

test('M3 : Chelsy sans balance, FEC illisible → nonLu (pas « Pas de FEC »)', () => {
  const r = LI.liasseSociete(CHELSY, 2024, { nonLu: true, illisible: true, erreur: 'FEC trouvé dans un format non lu (FEC 2024.zip) : il faut le fichier texte (.txt), dézippé ou réexporté' });
  assert.equal(r.absent, true); assert.equal(r.nonLu, true);
  assert.match(r.raison, /format non lu/); assert.doesNotMatch(r.raison, /Pas de FEC/);
});
