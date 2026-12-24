// Lot mails-texte-1 (23/12/2026) : règle du texte des vieux mails copiés, porte et robot du retrait, attentes jamais fermées à tort.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { regleTexte, sansVieuxTexte } from '../api/_mails_texte.js';
import { mailsRetrait, robotDuRetrait } from '../api/_mails_retrait.js';
import { apresEnvoi, ecrire, ecrireRelie, ligneMail } from '../api/_souvenirs.js';
import { reecrireRefus } from '../api/_memoire_onedrive.js';
import { depuisMemoire, evaluerAttente } from '../api/_fermeture.js';
import { compter, retrait } from '../scripts/retrait-mails.mjs';

const ID = (/** @type {any} */ n) => 'AAkA' + 'x'.repeat(60) + String(n).padStart(6, '0');
const lire = (/** @type {string} */ f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AN = new Date().getFullYear(), VIEUX = new Date(Date.now() - 100 * 86400000).toISOString(), RECENT = new Date(Date.now() - 80 * 86400000).toISOString();
const l = (/** @type {string} */ source, /** @type {any} */ quand, plus = {}) => ({ id: 'mail:' + ID(1), source, titre: 'Devis', personnes: 'Paul Faux', texte: 'corps\nsuite', quand, meta: {}, ...plus });

test('règle : 90 jours pile gardés, envoyés gardés depuis la première année suivie, sans glisser au 1er janvier', () => {
  const r = regleTexte(Date.parse('2026-12-23T12:00:00Z'), 2025);
  assert.deepEqual(r, { limite: '2026-09-24T12:00:00.000Z', envoyesDepuis: '2024-12-31T23:00:00.000Z' });
  for (const j of ['2026-12-31T22:59:00Z', '2026-12-31T23:01:00Z', '2027-01-01T12:00:00Z', '2028-06-01T12:00:00Z']) {
    const x = regleTexte(Date.parse(j), 2025); assert.equal(x.envoyesDepuis, '2024-12-31T23:00:00.000Z', j);
    assert.equal(sansVieuxTexte(l('mail_envoye', '2025-01-01T00:00:00Z'), x).texte, 'corps\nsuite'); assert.equal(sansVieuxTexte(l('mail_envoye', '2024-12-31T22:00:00Z'), x).texte, '');
  }
  assert.equal(regleTexte(Date.parse('2026-06-01'), 2030).envoyesDepuis, '2024-12-31T23:00:00.000Z', 'jamais plus tard que l’année d’avant'); assert.equal(regleTexte(Date.parse('2026-06-01'), NaN).envoyesDepuis, '2024-12-31T23:00:00.000Z');
  assert.equal(sansVieuxTexte(l('mail_recu', r.limite), r).texte, 'corps\nsuite'); assert.equal(sansVieuxTexte(l('mail_recu', '2026-09-24T11:59:59Z'), r).texte, '');
});

test('ligne écrite : pièces jointes gardées et marque posée ; récents, sans date, publicités et documents intacts', () => {
  const pj = sansVieuxTexte(l('mail_recu', VIEUX, { texte: 'Pièces jointes : a.pdf\ncorps', meta: { pieces_jointes: ['a.pdf'], conv: 'c' } }));
  assert.equal(pj.texte, 'Pièces jointes : a.pdf'); assert.deepEqual(pj.meta, { pieces_jointes: ['a.pdf'], conv: 'c', texte_retire: true });
  assert.equal(sansVieuxTexte(l('mail_recu', VIEUX, { texte: 'Pièces jointes : dit par le mail' })).texte, ''); assert.equal(sansVieuxTexte(l('mail_recu', VIEUX, { meta: { pieces_jointes: ['a.pdf'] } })).texte, '');
  assert.match(lire('api/_outils_notes.js'), /texte_retire && !e\.avertissement \? \{ consigne: DIT \}/);
  for (const x of [l('mail_recu', RECENT), l('mail_recu', null), l('mail_pub', VIEUX), l('document', VIEUX), l('mail_recu', VIEUX, { meta: { garder_texte: true } }), l('mail_recu', VIEUX, { texte: '' }), { id: 'x', source: 'mail_recu', quand: VIEUX }]) assert.equal(sansVieuxTexte(x), x);
});

const DOSSIERS = { recu: 'inbox', 'nom:recu': 'Boîte', poub: 'deleteditems', 'nom:poub': 'Supprimés', 'nom:sp': 'Supprimés/Vieux', 'nom:ar': 'Archives', junk: 'junkemail', 'nom:junk': 'Indésirables', brou: 'drafts', 'nom:brou': 'Brouillons' };
const mail = (/** @type {string} */ dossier, plus = {}) => ({ id: ID(1), subject: 'Devis', from: { emailAddress: { address: 'paul@exemple.invalid' } }, receivedDateTime: VIEUX, sentDateTime: VIEUX, parentFolderId: dossier, body: { content: 'corps '.repeat(300) }, ...plus });
/** Base simulée : lignes écrites. @param {(ecrites: any[]) => Promise<any>} f @param {any[]} [refus] */
async function avecBase(f, refus = []) {
  const vrai = globalThis.fetch, env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY }, ecrites = /** @type {any[]} */ ([]);
  Object.assign(process.env, { SUPABASE_URL: 'https://base.invalid', SUPABASE_SERVICE_KEY: 'x' });
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u, /** @type {any} */ o = {}) => {
    const s = String(u); let r = /** @type {any} */ ([]);
    if (s.includes('graph.microsoft.com')) r = s.includes('translateExchangeIds') ? { value: [{ targetId: ID(1) }] } : mail('ar', { from: { emailAddress: { address: 'x@exemple.invalid' } } });
    else if (o.method === 'POST' && s.includes('qg_memoire?')) ecrites.push(...JSON.parse(o.body));
    else if (s.includes('qg_etat?') && s.includes('a_reecrire') && !o.method?.match(/POST|PATCH/)) r = [{ cle: 'a_reecrire', valeur: { l: refus } }];
    else if (s.includes('qg_etat?') && s.includes('mails') && !o.method?.match(/POST|PATCH/)) r = [{ cle: 'mails', valeur: { dossiers: DOSSIERS } }];
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => r, text: async () => JSON.stringify(r) };
  });
  try { await f(ecrites); } finally { globalThis.fetch = vrai; for (const [k, v] of [['SUPABASE_URL', env.u], ['SUPABASE_SERVICE_KEY', env.k]]) if (v === undefined) delete process.env[/** @type {string} */ (k)]; else process.env[/** @type {string} */ (k)] = v; }
}

test('« Mémoire totale » ne remet pas le texte : synchro, mail envoyé, reprise d’une ligne refusée', async () => {
  await avecBase(async (e) => { await ecrireRelie([{ ...ligneMail(mail('ar'), DOSSIERS), fiche_id: 'F1' }]); assert.equal(e.length, 1); assert.equal(e[0].texte, ''); assert.equal(e[0].meta.texte_retire, true); assert.equal(e[0].titre, 'Devis'); });
  await avecBase(async (e) => { await reecrireRefus(); assert.deepEqual(e.map((x) => x.texte), ['', 'corps\nsuite']); }, [{ l: l('mail_recu', VIEUX, { fiche_id: 'F1' }), n: 1 }, { l: l('mail_recu', VIEUX, { id: 'mail:' + ID(2), meta: { garder_texte: true } }), n: 1 }]);
  const v = `${AN - 5}-06-01T00:00:00Z`;
  await avecBase(async (e) => { await ecrire([l('mail_envoye', v, { fiche_id: 'F1' }), l('mail_envoye', VIEUX, { id: 'mail:' + ID(2) })]); assert.deepEqual(e.map((x) => x.texte), ['', 'corps\nsuite']); });
  assert.match(String(apresEnvoi), /await ecrire\(\[l\]\)/); // même porte
  // deux écritures seulement : la porte commune, et le lien d'une fiche (sans texte)
  assert.deepEqual([...lire('api/_souvenirs.js').matchAll(/qg_memoire\?on_conflict=id&columns=([\w,]*)/g)].map((x) => x[1]), ['', 'id,source,fiche_id,lien_score']);
});

test('vieux mail en corbeille, dans un de ses sous-dossiers ou dans un dossier inconnu : texte entier ; corbeille non lue aussi', () => {
  const garde = (/** @type {string} */ d, dossiers = DOSSIERS) => sansVieuxTexte(ligneMail(mail(d), dossiers)).texte.length > 0;
  assert.deepEqual(['poub', 'sp', 'inconnu', 'ar', 'recu'].map((d) => garde(d)), [true, true, true, false, false]);
  assert.equal(garde('ar', /** @type {any} */ ({ ...DOSSIERS, poub: undefined })), true);
  assert.equal(ligneMail(mail('inconnu', { receivedDateTime: RECENT }), DOSSIERS).meta.garder_texte, undefined, 'mail récent : pas de marque');
});

test('envoyé gardé : plus coupé à 500 caractères après 3 ans', () => {
  const vraie = Date.now; Date.now = () => Date.parse('2029-06-01T00:00:00Z');
  try {
    const m = mail('ar', { sentDateTime: '2025-03-01T08:00:00Z', receivedDateTime: '2025-03-01T08:00:00Z' });
    const env = ligneMail({ ...m }, { ...DOSSIERS, ar: 'sentitems' }); assert.equal(env.source, 'mail_envoye'); assert.ok(sansVieuxTexte(env).texte.length > 1000);
    assert.ok(ligneMail(m, DOSSIERS).texte.length <= 500);
  } finally { Date.now = vraie; }
});

test('attente : un vieux mail au texte retiré ne coche plus rien et n’autorise pas « à envoyer »', () => {
  const r = { dossier: 'Dupont : devis toiture', contact: 'paul@toitures-faux.example', envoye_le: '2026-05-01', cree_le: '2026-05-01', notes: 'mail resté en brouillon', canal: 'mail' };
  const x = (/** @type {any} */ plus, infos = {}) => depuisMemoire({ source: 'mail_recu', titre: 'RE: devis toiture', personnes: 'Paul <paul@toitures-faux.example>', quand: '2026-05-20', extrait: '', infos: { dossier: 'Dupont', ...infos }, ...plus });
  const sources = (/** @type {any} */ m) => ({ fichiers: [], mails: [m], envoyes: [], aujourdhui: '2026-12-23' });
  assert.equal(evaluerAttente(r, sources(x({ extrait: 'Voici.' }, { pieces_jointes: ['devis toiture.pdf'] }))).fermer, true, 'témoin : avec son texte, le mail ferme');
  for (const pj of [[], ['devis toiture.pdf']]) {
    const e = evaluerAttente(r, sources(x({}, { texte_retire: true, pieces_jointes: pj }))); assert.equal(e.fermer, false); assert.equal(e.elements[0].etat, 'probable'); assert.ok(e.question);
  }
  const signer = { ...r, contact: 'paul@toiturix.example', dossier: 'Mandat Toiturix', notes: '' }, demande = { titre: 'Merci de signer votre document', personnes: 'Paul <paul@toiturix.example>' };
  assert.equal(evaluerAttente(signer, sources(x(demande))).elements[0].etat, 'tache', 'témoin : avec son texte, une tâche'); assert.equal(evaluerAttente(signer, sources(x(demande, { texte_retire: true }))).fermer, false);
  const ailleurs = evaluerAttente({ ...signer, contact: 'x@ailleurs.example', notes: r.notes }, sources(x(demande, { texte_retire: true }))); assert.equal(ailleurs.fermer, false); assert.equal(ailleurs.elements[0].etat, 'ouvert');
  assert.equal(evaluerAttente(r, sources(x({ titre: 'Bonjour', quand: '2026-04-20' }, { texte_retire: true }))).elements[0].etat, 'a_envoyer', 'mail d’avant l’attente : sans effet');
  const vide = evaluerAttente(r, sources(x({ titre: 'Bonjour' }, { texte_retire: true }))); assert.equal(vide.fermer, false); assert.equal(vide.elements[0].etat, 'ouvert');
  assert.equal(evaluerAttente(r, sources(x({ titre: 'Bonjour' }))).elements[0].etat, 'a_envoyer', 'témoin : sans la marque, « à envoyer »');
});

const jeton = (/** @type {any} */ p) => ({ method: 'POST', headers: { authorization: 'Bearer x.' + Buffer.from(JSON.stringify(p)).toString('base64url') + '.y' } });
const BON = { repository: 'a/b', job_workflow_ref: 'a/b/.github/workflows/sauvegarde.yml@refs/heads/main', event_name: 'workflow_dispatch' };
test('porte : seulement le robot de sauvegarde, sur main, lancé à la main', () => {
  assert.equal(robotDuRetrait(jeton(BON)), true);
  for (const x of [{ ...BON, event_name: 'schedule' }, { ...BON, job_workflow_ref: 'a/b/.github/workflows/memoire.yml@refs/heads/main' }, { ...BON, job_workflow_ref: 'z/b/.github/workflows/sauvegarde.yml@refs/heads/main' }, { ...BON, job_workflow_ref: BON.job_workflow_ref.replace('main', 'autre') }, {}]) assert.equal(robotDuRetrait(jeton(x)), false);
  assert.equal(robotDuRetrait({ headers: {} }), false);
  assert.match(lire('api/home.js'), /if \(!\(await vientDeGithub\(req\)\)\) return send\(res, 401, \{ error: 'refusé' \}\);\n    const g = await import\('\.\/_garde\.js'\)[^\n]*mailsRetrait\(u, req\)/);
});

test('retrait : seuls les mails vus dans un dossier ordinaire partent à la base ; dates de la règle ; base lente, trop grosse ou illisible = arrêt', async () => {
  const vrai = globalThis.fetch, demandes = /** @type {string[]} */ ([]);
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => {
    const s = String(u); demandes.push(s); const k = /mailFolders\/(\w+)\?\$select=id$/.exec(s);
    const r = k ? { id: { deleteditems: 'poub', junkemail: 'junk', drafts: 'brou', outbox: 'envoi' }[k[1]] } : s.includes('/mailFolders') ? { value: ['poub', 'junk', 'brou', 'envoi', 'recu'].map((id) => ({ id })) }
      : { '@odata.count': 251, value: Array.from({ length: 250 }, (_, i) => ({ id: ID(i), parentFolderId: 'recu' })).concat([{ id: ID(900), parentFolderId: 'poub' }, { id: ID(901), parentFolderId: 'inconnu' }]) };
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => r };
  });
  try {
    const debut = new Date().toISOString(), recus = /** @type {any[]} */ ([]); let taille = 5e8, rate = 0;
    const base = /** @type {any} */ (async (/** @type {string} */ ch, /** @type {any} */ o) => { assert.equal(ch, 'rpc/qg_alleger_mails'); if (rate-- > 0) throw new Error('mémoire 500 Paul Faux'); recus.push(o.body); return { trouves: 1, gardes: 0, retires: 1, caracteres: 5, base: taille }; });
    const go = (/** @type {string} */ etape, /** @type {any} */ body, req = jeton(BON)) => mailsRetrait(new URLSearchParams({ etape }), { ...req, body }, { jeton: async () => 'j', base });
    const r = await go('retirer', { debut });
    assert.deepEqual(r, { ok: true, lus: 252, envoyes: 250, trouves: 3, gardes: 0, retires: 3, caracteres: 15, base: 5e8, suite: null });
    assert.deepEqual(recus.map((x) => x.ids.length), [100, 100, 50]); assert.ok(!recus.some((x) => x.ids.includes(ID(900)) || x.ids.includes(ID(901))));
    assert.deepEqual([recus[0].ecrire, recus[0].limite, recus[0].envoyes_depuis], [true, regleTexte(Date.parse(debut)).limite, regleTexte(Date.parse(debut)).envoyesDepuis]);
    assert.ok(demandes.some((x) => x.includes('$top=300')));
    recus.length = 0; assert.equal((await go('compter', { debut, ids: [ID(1)] })).retires, 1); assert.equal(recus[0].ecrire, false);
    rate = 1; await go('compter', { debut, ids: [ID(1)] }); // un raté : redemandé une fois
    rate = 2; await assert.rejects(go('compter', { debut, ids: [ID(1)] }), (e) => /base : 500/.test(String(e)) && !/Paul/.test(String(e)));
    taille = 8e8; await assert.rejects(go('retirer', { debut }), /trop grosse/); taille = /** @type {any} */ ('x'); await assert.rejects(go('retirer', { debut }), /illisible/);
    for (const d of [undefined, 'x', new Date(Date.now() + 60000).toISOString(), new Date(Date.now() - 2 * 86400000).toISOString()]) await assert.rejects(go('compter', { debut: d, ids: [ID(1)] }), /date du passage/);
    for (const ids of [[], ['x'], Array(1001).fill(ID(1))]) await assert.rejects(go('compter', { debut, ids }), /identifiants refusés/);
    await assert.rejects(go('autre', { debut }), /étape inconnue/); await assert.rejects(go('retirer', { debut }, jeton({ ...BON, event_name: 'schedule' })), /réservé/);
    await assert.rejects(go('retirer', { debut }, { ...jeton(BON), method: 'GET' }), /réservé/);
  } finally { globalThis.fetch = vrai; }
});

test('robot : à blanc d’abord, écart de plus de 1 % = rien retiré ; pages suivies ; reste de fin contrôlé ; identifiants comptés une fois', async () => {
  const essai = { presents: Array.from({ length: 2500 }, (_, i) => ID(i % 2400)), fait: { trouves: 2400, gardes: 100, retires: 2000, caracteres: 9 } };
  const lancer = async (/** @type {number} */ ecart, /** @type {number} */ reste) => {
    const vus = /** @type {string[]} */ ([]), dit = /** @type {string[]} */ ([]); let fait = false;
    const p = retrait(essai, 'd', { pause: 0, dire: (t) => dit.push(t), demander: async (e, c) => {
      vus.push(e + (c.suite || '')); const n = (c.ids || []).length, premier = n && c.ids[0] === ID(0) ? 1 : 0;
      if (e === 'compter') return { trouves: n, gardes: premier * 100, retires: premier * (fait ? reste : 2000 + ecart), caracteres: 1, base: 6e8 };
      fait = true; return { lus: 300, envoyes: 300, gardes: 0, retires: 1000, caracteres: 5, base: 6e8, suite: c.suite ? null : 's2' };
    } });
    return { r: await p.catch((e) => String(e)), vus, dit: dit.join('\n') };
  };
  const bon = await lancer(20, 3);
  assert.deepEqual(bon.vus, ['compter', 'compter', 'compter', 'retirer', 'retirers2', 'compter', 'compter', 'compter']);
  assert.match(bon.dit, /2400 vieux mails trouvés, 2020 textes à retirer \(essai : 2000\)/); assert.match(bon.dit, /retrait dans la vraie base : 2000 textes, 10 caractères ; 600 mails lus dans Outlook \(2 pages\)/); assert.match(bon.dit, /3 textes encore à retirer/); assert.doesNotMatch(bon.dit, /AAkA/);
  const ecart = await lancer(21, 0); assert.match(String(ecart.r), /plus de 1 %/); assert.ok(!ecart.vus.some((v) => v.startsWith('retirer')));
  assert.match(String((await lancer(0, 100)).r), /incomplet/);
  assert.match(bon.dit, /d’après les deux comptes : 2017/);
  for (const k of ['trouves', 'gardes']) await assert.rejects(retrait({ ...essai, fait: { ...essai.fait, [k]: essai.fait[k] + 200 } }, 'd', { pause: 0, dire: () => {}, demander: async (e, c) => { assert.equal(e, 'compter'); const p = c.ids[0] === ID(0) ? 1 : 0; return { trouves: c.ids.length, gardes: p * 100, retires: p * 2000, caracteres: 1, base: 6e8 }; } }), /plus de 1 %/, k);
  // tout déjà retiré : rien à faire, pas un échec
  const vus = /** @type {string[]} */ ([]); await retrait({ presents: [ID(1)], fait: { trouves: 1, gardes: 0, retires: 0 } }, 'd', { dire: () => {}, demander: async (e) => { vus.push(e); return { trouves: 1, gardes: 0, retires: 0, caracteres: 0, base: 6e8 }; } }); assert.deepEqual(vus, ['compter']);
  assert.match(lire('scripts/retrait-mails.mjs'), /process\.env\.ENVOI !== 'success'\) throw/);
  await assert.rejects(compter([ID(1)], 'd', async () => ({ ok: true })), /sans nombres/);
});

test('robot de sauvegarde : retrait seulement sur le choix, après l’envoi de l’archive avec les lignes d’origine', () => {
  const y = lire('.github/workflows/sauvegarde.yml');
  assert.match(y, /retrait:\n\s+description: .*\n\s+type: boolean\n\s+default: false/);
  assert.match(y, /if: \$\{\{ !cancelled\(\) && inputs\.allegement && inputs\.retrait && steps\.envoi\.outcome == 'success' && steps\.restauration\.outcome == 'success' && steps\.complete\.outcome == 'success' && steps\.gardee\.outcome == 'success' \}\}[\s\S]*?ENVOI: \$\{\{ steps\.envoi\.outcome \}\}\n\s+run: node scripts\/retrait-mails\.mjs export-brut/);
  assert.match(y, /id: envoi\n\s+if: always\(\) && steps\.export\.outcome == 'success'\n\s+with:\n\s+name: export-complet/);
  const copie = y.indexOf('cp export-brut/*.jsonl export/'); assert.ok(copie > y.indexOf('mv export-tmp export') && copie < y.indexOf('bash scripts/verrouiller.sh export'));
  assert.equal((y.match(/retrait-mails\.mjs export-brut/g) || []).length, 1); assert.match(y, /timeout-minutes: \$\{\{ inputs\.retrait && 150 \|\| inputs\.allegement && 80 \|\| 50 \}\}/);
  assert.match(y, /\n      RETRAIT: \$\{\{ inputs\.allegement && inputs\.retrait \}\}\n/); assert.match(y, /\[ "\$\{RETRAIT:-\}" != true \] \|\| cp export-brut/); assert.match(y, /RETRAIT_SEUL: \$\{\{ inputs\.retrait && !inputs\.allegement \}\}/); assert.match(y, /\[ "\$\{RETRAIT_SEUL:-\}" != true \] \|\| \{ echo '::error::[^\n]*exit 1; \}/);
});
