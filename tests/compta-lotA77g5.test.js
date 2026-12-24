// Lot A77g5 (24/12/2026) : confirmation, par la personne connectée, qu'aucune opération n'est passée par un compte non suivi. Base en
// mémoire, un essai au moins par cas et par panne de docs/lancements/LOT-A77g5.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac, randomBytes } from 'node:crypto';
import { cleDe, opAttestation } from '../api/_compta_attestation.js';
import home from '../api/home.js';
import { guard, isLoggedIn, send, setSessionCookie } from '../api/_lib.js';
import { cookieEcran } from '../api/_session_ecran.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_PAYPAL } from '../compta/faits/paypal.js';
import { CONFIG_ATTESTATION, empreinteListe, jugerAttestation, listeDe, paypalLu } from '../compta/preuves/attestation-hors-suivis.js';

const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../config/${f}`, import.meta.url), 'utf8'));
const AN = 2031, QUAND = '2032-02-01T08:00:00.000Z';
const compte = (/** @type {string} */ id, o = {}) => ({ id, banque: 'Zorg', nom: `Compte ${id}`, registre: null, preuve: { nature: 'releve', lu: 'relevé rangé' }, sans_mouvement: false, ...o });
const CFG = () => ({
  version: 'essai-1', hors_lot: { ZUT: 'des opérations hors comptes suivis sont connues' },
  entites: { ZORGLUB: { suivis: {}, exercices: { [AN]: {
    comptes: [compte('livret'), compte('portefeuille'), compte('vide', { sans_mouvement: true })],
    questions: [{ id: 'epargne', comptes: ['livret'], lecture: null, texte: 'En {an}, un de ces comptes ?' }, { id: 'paypal', comptes: ['portefeuille'], lecture: 'paypal', texte: 'En {an}, ce portefeuille ?' }, { id: 'generale', comptes: [], lecture: null, texte: 'En {an}, ailleurs ?' }]
  } } } }
});
const PAYPAL = (o = {}) => ({ cle: 'jeu:paypal', valeur: { version_code: VERSION_PAYPAL, periode: { du: `${AN}-01-01`, au: `${AN}-12-31` }, a_prouver: [], versements: [], complet: true, ...o } });

function monde(cfg = CFG(), /** @type {any} */ paypal = PAYPAL()) {
  const depot = depotMemoire([]), cle = cleDe('ZORGLUB', AN);
  const appel = async (/** @type {any} */ requete = {}, /** @type {any} */ x = {}) => {
    /** @type {any} */ let r; const dit = /** @type {string[]} */ ([]), garde = [console.log, console.warn]; console.log = console.warn = (...a) => { dit.push(a.join(' ')); };
    try { await opAttestation({ url: `/api/home?op=attestation-hors-suivis&e=ZORGLUB&an=${AN}`, method: 'GET', headers: {}, ...requete }, {}, { send: (/** @type {any} */ _r, /** @type {number} */ s, /** @type {any} */ c) => { r = { s, c: JSON.parse(JSON.stringify(c)) }; }, guard: () => true, isLoggedIn: () => true, porte: async () => {}, maintenant: () => QUAND, depot, cfg, faits: { jeuActif: async () => paypal }, ...x }); } finally { [console.log, console.warn] = garde; }
    r.dit = dit.join('\n'); return r;
  };
  const vue = async () => { const r = await appel(); assert.equal(r.s, 200, JSON.stringify(r.c)); return r.c; };
  const corps = (/** @type {string} */ question, choix = 'non', o = {}) => ({ entite: 'ZORGLUB', an: AN, question, choix, empreinte: empreinteListe(cfg, 'ZORGLUB', AN), ...o });
  const dire = (/** @type {string} */ q, choix = 'non', o = {}, x = {}) => appel({ method: 'POST', body: corps(q, choix, o) }, x);
  const toutDire = async (x = {}) => { for (const q of ['epargne', 'paypal', 'generale']) assert.equal((await dire(q, 'non', {}, x)).s, 200); };
  return { depot, cle, cfg, appel, vue, corps, dire, toutDire, range: () => depot.etatLire(cle) };
}
const codes = (/** @type {any} */ j) => j.raisons.map((/** @type {any} */ r) => [r.code, r.question]);
const refuse = async (/** @type {any} */ m, /** @type {any} */ body, /** @type {number} */ s, /** @type {string} */ code, x = {}) => { const avant = structuredClone(await m.range()), r = await m.appel({ method: 'POST', body }, x); assert.deepEqual([r.s, r.c.ok, r.c.code], [s, false, code], JSON.stringify(body)); assert.ok(r.c.message); assert.deepEqual(await m.range(), avant); return r; };

test('trois « non » après la fin de l\'exercice, relevé lu : levé, « déclaré par l\'exploitant », jamais prouvé', async () => {
  const m = monde(); await m.dire('epargne'); await m.dire('paypal', 'non', {}, { maintenant: () => '2032-03-05T08:00:00.000Z' }); await m.dire('generale');
  const v = await m.vue(); assert.deepEqual(v.jugement, { leve: true, statut: 'declare', dit: 'déclaré par l\'exploitant', raisons: [], declare_le: '2032-03-05T08:00:00.000Z', par: 'personne connectée' });
  assert.ok(!/prouv/i.test(JSON.stringify(v.jugement)));
});

test('aucune réponse : bloqué, une raison par question ; deux sur trois : la troisième seulement', async () => {
  const m = monde(); assert.deepEqual(codes((await m.vue()).jugement), [['sans-reponse', 'epargne'], ['sans-reponse', 'paypal'], ['sans-reponse', 'generale']]);
  await m.dire('epargne'); await m.dire('paypal'); const j = (await m.vue()).jugement;
  assert.deepEqual([j.leve, j.statut, codes(j), j.declare_le, j.par], [false, 'bloque', [['sans-reponse', 'generale']], null, null]);
});

test('« oui » avec son texte : bloque ; texte gardé en base, jamais au journal du serveur', async () => {
  const m = monde(); await m.toutDire(); const r = await m.dire('paypal', 'oui', { texte: '  une lampe pour le studio ' }); assert.equal(r.s, 200); assert.ok(!/lampe/.test(r.dit));
  assert.equal((await m.range()).reponses.paypal.texte, 'une lampe pour le studio'); assert.deepEqual(codes((await m.vue()).jugement), [['operation-signalee', 'paypal']]);
});

test('corps refusés : rien d\'écrit', async () => {
  const m = monde(), c = m.corps('paypal');
  for (const b of [null, 'x', [], {}, { ...c, choix: 'oui' }, { ...c, choix: 'oui', texte: '   ' }, { ...c, choix: 'oui', texte: 'a'.repeat(1001) }, { ...c, choix: 'peut-être' }, { ...c, texte: 'en trop' }, { ...c, par: 'moi' }, { ...c, le: QUAND }, { ...c, an: String(AN) }, { ...c, annuler: true }, { ...c, empreinte: '' }]) await refuse(m, b, 400, 'demande-illisible');
  await refuse(m, { ...c, question: 'autre' }, 400, 'question-inconnue'); await refuse(m, { ...c, question: 'toString' }, 400, 'question-inconnue');
});

test('seule la session connectée répond : vraie route, vraies sessions des robots, jeton', async () => {
  const avant = { APP_PASSWORD: process.env.APP_PASSWORD, NOTION_TOKEN: process.env.NOTION_TOKEN, ROBOT_LECTURE: process.env.ROBOT_LECTURE };
  const tires = Object.fromEntries(Object.keys(avant).map((k) => [k, randomBytes(20).toString('hex')])); // tirés au hasard à chaque essai : rien d'écrit dans le dépôt
  Object.assign(process.env, tires);
  try {
    const m = monde(), vrai = { guard, isLoggedIn, send };
    const route = async (/** @type {any} */ requete, f = (/** @type {any} */ q, /** @type {any} */ r) => opAttestation(q, r, { ...vrai, depot: m.depot, cfg: m.cfg, porte: async () => {}, maintenant: () => QUAND, faits: { jeuActif: async () => PAYPAL() } })) => { const res = /** @type {any} */ ({ statusCode: 0, h: {}, setHeader(/** @type {string} */ k, /** @type {any} */ v) { this.h[k] = v; }, end(/** @type {any} */ b) { this.b = b; } }); await f(requete, res); return res.statusCode; };
    const url = `/api/home?op=attestation-hors-suivis&e=ZORGLUB&an=${AN}`, lecture = `qg_lecture=${createHmac('sha256', /** @type {string} */ (process.env.ROBOT_LECTURE)).update('mon-qg-lecture-v1').digest('hex')}`, ecran = cookieEcran([tires.NOTION_TOKEN, tires.APP_PASSWORD]).split(';')[0];
    const robots = [{ cookie: lecture }, { cookie: ecran }], POST = { method: 'POST', url, body: m.corps('epargne') };
    for (const headers of robots) { assert.equal(await route({ method: 'GET', url, headers }), 403); assert.equal(await route({ method: 'GET', url, headers }, home), 403); }
    for (const headers of [{}, ...robots, { authorization: `Bearer ${process.env.ROBOT_LECTURE}` }]) { assert.equal(await route({ ...POST, headers }), 401); assert.equal(await route({ ...POST, headers }, home), 401); }
    assert.equal(await m.range(), null); assert.equal(await route({ method: 'GET', url, headers: {} }), 401);
    const pose = /** @type {any} */ ({ setHeader(/** @type {string} */ _k, /** @type {any} */ v) { this.c = v; } }); setSessionCookie(pose);
    const moi = { cookie: String(Array.isArray(pose.c) ? pose.c[0] : pose.c).split(';')[0] };
    assert.equal(await route({ ...POST, headers: moi }), 200); assert.equal((await m.range()).reponses.epargne.par, 'personne connectée'); assert.equal((await m.range()).reponses.epargne.le, QUAND);
    const sans = await m.appel({ ...POST }, { isLoggedIn: undefined }); assert.equal(sans.s, 401);
  } finally { for (const [k, v] of Object.entries(avant)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

test('vue : comptes nommés avec leur preuve, compte sans mouvement montré sans question, année écrite dans le texte', async () => {
  const v = await monde().vue(); assert.deepEqual(v.questions.map((/** @type {any} */ q) => [q.id, q.texte, q.comptes.map((/** @type {any} */ c) => c.nom), q.reponse]), [['epargne', 'En 2031, un de ces comptes ?', ['Compte livret'], null], ['paypal', 'En 2031, ce portefeuille ?', ['Compte portefeuille'], null], ['generale', 'En 2031, ailleurs ?', [], null]]);
  assert.equal(v.questions[0].comptes[0].lu, 'relevé rangé'); assert.deepEqual(v.sans_mouvement.map((/** @type {any} */ c) => c.nom), ['Compte vide']);
});

test('PayPal pas lu, autre version, année en partie, ligne illisible : lecture-absente même avec « non » ; versement pas retrouvé = pas un trou', async () => {
  for (const p of [null, { valeur: null }, PAYPAL({ version_code: 'paypal-v0' }), PAYPAL({ periode: { du: `${AN}-01-02`, au: `${AN}-12-31` } }), PAYPAL({ periode: { du: `${AN}-01-01`, au: `${AN}-12-30` } }), PAYPAL({ periode: null }), PAYPAL({ periode: { du: `01/01/${AN}`, au: `31/12/${AN}` } }), PAYPAL({ versements: null }), PAYPAL({ complet: false }), PAYPAL({ a_prouver: null }), PAYPAL({ a_prouver: [{ fait: null, raison: 'lignes illisibles', nombre: 1 }] }), PAYPAL({ a_prouver: [{ fait: null, raison: 'pas retrouvé sur PayPal : x' }, null] })]) {
    const m = monde(CFG(), p); await m.toutDire(); const j = (await m.vue()).jugement; assert.deepEqual([j.leve, codes(j)], [false, [['lecture-absente', 'paypal']]], JSON.stringify(p));
  }
  assert.equal(paypalLu(PAYPAL({ complet: false, a_prouver: [{ fait: 'f', raison: 'pas retrouvé sur PayPal, versement trop récent' }] }), AN), true);
  const cfg = CFG(); cfg.entites.ZORGLUB.exercices[AN].questions[1].lecture = 'autre-jeu'; const m = monde(cfg); await m.toutDire(); assert.deepEqual(codes((await m.vue()).jugement), [['lecture-absente', 'paypal']]);
});

test('date : avant la fin de l\'exercice à Paris = refus, juste après = accepté ; une vieille réponse trop tôt ne lève pas', async () => {
  const m = monde(), c = m.corps('epargne');
  for (const le of ['2031-06-01T08:00:00.000Z', '2031-12-31T22:30:00.000Z']) await refuse(m, c, 409, 'exercice-ouvert', { maintenant: () => le });
  assert.equal((await m.dire('epargne', 'non', {}, { maintenant: () => '2031-12-31T23:30:00.000Z' })).s, 200);
  await m.toutDire(); const v = structuredClone(await m.range()); v.reponses.generale.le = '2031-12-31T22:30:00.000Z'; v.historique.find((/** @type {any} */ h) => h.id === 'generale').apres.le = v.reponses.generale.le;
  assert.deepEqual(codes(jugerAttestation({ valeur: v, cfg: m.cfg, entite: 'ZORGLUB', an: AN, lectures: { paypal: true } })), [['reponse-avant-cloture', 'generale']]);
});

test('liste changée après la réponse : bloqué, à redemander ; écran d\'avant : 409', async () => {
  const changes = [(/** @type {any} */ x) => x.comptes.push(compte('neuf')) && x.questions[0].comptes.push('neuf'), (/** @type {any} */ x) => { x.questions[2].texte += ' ?'; }, (/** @type {any} */ x) => { x.comptes[0].preuve.lu = 'autre'; }, (/** @type {any} */ x) => { x.questions[1].lecture = null; }, (/** @type {any} */ x) => { x.comptes[0].nom = 'Autre'; }, (/** @type {any} */ x) => { x.comptes[2].preuve.nature = 'ligne-de-banque'; }];
  for (const f of changes) {
    const m = monde(); await m.toutDire(); const vieux = m.corps('epargne'); f(m.cfg.entites.ZORGLUB.exercices[AN]);
    assert.deepEqual(codes((await m.vue()).jugement), [['liste-changee', 'epargne'], ['liste-changee', 'paypal'], ['liste-changee', 'generale']]);
    await refuse(m, vieux, 409, 'liste-changee'); await m.toutDire(); assert.equal((await m.vue()).jugement.leve, true); assert.equal((await m.range()).historique.length, 6);
  }
});

test('« non », « oui », annulée : la dernière gagne, l\'historique garde tout ; même réponse deux fois = une entrée', async () => {
  const m = monde(); await m.dire('epargne'); assert.deepEqual((await m.dire('epargne')).c, { ok: true, code: null, deja: true }); assert.equal((await m.range()).historique.length, 1);
  await m.dire('epargne', 'oui', { texte: 'a' }); const { choix: _c, ...a } = m.corps('epargne'); assert.equal((await m.appel({ method: 'POST', body: { ...a, annuler: true } })).c.deja, false);
  const r = await m.range(); assert.deepEqual(r.reponses, {}); assert.deepEqual(r.historique.map((/** @type {any} */ h) => [h.avant && h.avant.choix, h.apres && h.apres.choix]), [[null, 'non'], ['non', 'oui'], ['oui', null]]);
  assert.equal((await m.appel({ method: 'POST', body: { ...a, annuler: true } })).c.deja, true); assert.equal((await m.vue()).jugement.raisons[0].code, 'sans-reponse');
});

test('valeur d\'une autre entité, d\'un autre exercice ou illisible : jamais utilisée, jamais écrasée', async () => {
  const m = monde(); await m.toutDire(); const bonne = structuredClone(await m.range());
  for (const o of [{ entite: 'AUTRE' }, { an: AN - 1 }, { version: 'vieille' }, { reponses: null }, { reponses: { epargne: { choix: 'non' } } }, { reponses: { epargne: { ...bonne.reponses.epargne, choix: 'oui' } } }, { reponses: { ...bonne.reponses, epargne: { ...bonne.reponses.epargne, par: 'robot' } }, historique: bonne.historique.map((/** @type {any} */ h) => h.id === 'epargne' ? { ...h, apres: { ...h.apres, par: 'robot' } } : h) }, { historique: [] }, { historique: bonne.historique.slice(1) }, { historique: [...bonne.historique, { id: 'epargne', le: QUAND, avant: bonne.reponses.epargne, apres: { ...bonne.reponses.epargne, choix: 'oui', texte: 'a' } }] }, { reponses: { epargne: { ...bonne.reponses.epargne, le: 'hier' } } }, { historique: null }]) {
    await m.depot.etatEcrire(m.cle, { ...bonne, ...o }); assert.deepEqual(codes((await m.vue()).jugement), [['attestation-illisible', null]], JSON.stringify(o)); await refuse(m, m.corps('epargne'), 500, 'attestation-illisible');
  }
  assert.notEqual(cleDe('ZORGLUB', AN), cleDe('ZORGLUB', AN + 1));
});

test('exercice sans liste, liste mal faite : bloqué, rien à répondre', async () => {
  const j = (/** @type {any} */ cfg, an = AN) => { const r = jugerAttestation({ valeur: null, cfg, entite: 'ZORGLUB', an, lectures: { paypal: true } }); return [r.leve, codes(r)]; }, ABSENTE = [false, [['liste-absente', null]]];
  assert.deepEqual(j(CFG(), AN + 1), ABSENTE); assert.deepEqual(j({}), ABSENTE); assert.deepEqual(j(null), ABSENTE);
  const mal = [(/** @type {any} */ x) => { x.questions = []; }, (/** @type {any} */ x) => { x.questions.pop(); }, (/** @type {any} */ x) => { x.questions[0].comptes = []; }, (/** @type {any} */ x) => { x.questions[1].comptes.push('livret'); }, (/** @type {any} */ x) => { x.questions[0].comptes.push('vide'); }, (/** @type {any} */ x) => { x.questions[0].comptes.push('inconnu'); }, (/** @type {any} */ x) => { x.questions[0].texte = ' '; }, (/** @type {any} */ x) => { x.questions[0].id = 'generale'; }, (/** @type {any} */ x) => { x.comptes.push(compte('livret')); }, (/** @type {any} */ x) => { delete x.comptes[0].preuve; }, (/** @type {any} */ x) => { delete x.comptes[0].sans_mouvement; }, (/** @type {any} */ x) => { delete x.questions[1].lecture; }, (/** @type {any} */ x) => { x.comptes = null; }];
  for (const f of mal) { const cfg = CFG(); f(cfg.entites.ZORGLUB.exercices[AN]); assert.deepEqual(j(cfg), ABSENTE, String(f)); const m = monde(cfg); assert.equal((await m.appel()).c.code, 'liste-absente'); await refuse(m, { ...monde().corps('epargne') }, 409, 'liste-absente'); }
});

test('entité hors du lot : raison dite, aucune réponse possible', async () => {
  const m = monde(), r = await m.appel({ url: `/api/home?op=attestation-hors-suivis&e=ZUT&an=${AN}` }); assert.deepEqual([r.c.code, r.c.raison, r.c.jugement.leve, codes(r.c.jugement)], ['entite-hors-lot', CFG().hors_lot.ZUT, false, [['entite-hors-lot', null]]]);
  await refuse(m, { ...m.corps('epargne'), entite: 'ZUT' }, 409, 'entite-hors-lot');
  for (const u of ['', '&e=ZORGLUB', `&an=${AN}`, '&e=ZORGLUB&an=31', `&e=ZORGLUB&e=ZUT&an=${AN}`, `&e=toString&an=${AN}`, `&e=RIEN&an=${AN}`]) assert.equal((await m.appel({ url: `/api/home?op=attestation-hors-suivis${u}` })).s, 400, u);
  assert.equal((await m.appel({ method: 'DELETE' })).s, 405);
});

test('pannes : base muette = 503, sauvegarde en retard = 423, réponse perdue relue', async () => {
  const m = monde(), casse = async () => { throw new Error('secret'); }, sous = (/** @type {any} */ o) => Object.assign(Object.create(m.depot), { etatLireMaj: m.depot.etatLireMaj, etatEcrireSi: m.depot.etatEcrireSi, ...o });
  for (const x of [{ depot: sous({ etatLireMaj: casse }) }, { faits: { jeuActif: casse } }]) { const r = await m.appel({}, x); assert.deepEqual([r.s, r.c.jugement], [503, undefined]); assert.ok(!/secret/.test(r.dit)); }
  await refuse(m, m.corps('epargne'), 503, 'lecture-ratee', { depot: sous({ etatLireMaj: casse }) }); await refuse(m, m.corps('epargne'), 503, 'ecriture-ratee', { depot: sous({ etatEcrireSi: casse }) }); await refuse(m, m.corps('epargne'), 423, 'sauvegarde', { porte: casse });
  const perdue = sous({ etatEcrireSi: async (/** @type {any[]} */ ...a) => { await m.depot.etatEcrireSi(...a); throw new Error('coupé'); } }); assert.equal((await m.dire('epargne', 'non', {}, { depot: perdue })).s, 200); assert.equal((await m.range()).historique.length, 1);
});

test('vraie liste : bien formée, comptes courants tous nommés, aucun compte connu oublié, aucun détail privé', () => {
  const c = CONFIG_ATTESTATION, l = c.entites.LMNP, reg = lire('comptes.json').comptes, suivis = lire('comptes-suivis.json').comptes;
  for (const [an, ex] of Object.entries(l.exercices)) {
    assert.ok(listeDe(c, 'LMNP', Number(an)), an); const reponduParRegistre = ex.comptes.map((/** @type {any} */ x) => x.registre).filter(Boolean), noms = [];
    for (const r of reg) { const s = suivis.find((/** @type {any} */ x) => x.id === l.suivis[r.id]); if (s) { noms.push(r.nom); assert.ok(s.entites.includes('LMNP') && s.debut <= `${an}-01-01` && (!s.fin || s.fin >= `${an}-12-31`), r.id); } assert.equal([!!s, reponduParRegistre.includes(r.id), !!c.autres_entites[r.id]].filter(Boolean).length, 1, r.id); }
    assert.deepEqual(new Set(Object.values(l.suivis)), new Set(suivis.filter((/** @type {any} */ s) => s.entites.includes('LMNP')).map((/** @type {any} */ s) => s.id)));
    for (const q of ex.questions) for (const mot of ['loyer', 'dépôt de garantie', 'remboursement', 'vente']) assert.ok(q.texte.includes(mot), `${q.id} : ${mot}`); // toute opération, pas seulement loyers et dépenses
    for (const q of ex.questions.filter((/** @type {any} */ x) => x.id !== 'epargne')) for (const n of noms) assert.ok(q.texte.includes(n), `${q.id} : ${n}`);
    for (const h of horsSuivi()) assert.ok(c.autres_entites[h] || ex.comptes.some((/** @type {any} */ x) => x.id === c.hors_suivi_connus[h]), h);
  }
  assert.ok(horsSuivi().length > 5); assert.deepEqual(Object.keys(c.hors_lot), ['FCI', 'CHELSY']); assert.ok(!/\d{4,}/.test(JSON.stringify({ e: Object.values(l.exercices), h: c.hors_lot })), 'aucun numéro ni montant');
});
/** identifiants des comptes hors suivi connus, où qu'ils soient dans le fichier @returns {string[]} */
function horsSuivi() { const vus = /** @type {string[]} */ ([]); JSON.stringify(lire('mesures-2026.json'), (k, v) => { if (k === 'horsSuivi' && Array.isArray(v)) vus.push(...v.map((x) => x.id)); return v; }); return vus; }
