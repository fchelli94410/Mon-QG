// Lot agenda-calendrier-frais-1 (27/12/2026) : l'Agenda de /compta montre le calendrier de config/calendrier.json même quand la lecture des
// chiffres échoue. La vraie page (public/compta.js) est jouée avec un faux serveur ; sociétés, dates et textes inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { calendrierDe, opComptaEtat } from '../api/_compta_etat.js';
import { lecturePermise } from '../api/_session_ecran.js';
import { CALENDRIER, IDS_SOCIETES } from '../api/_config.js';
import { echeances } from '../api/_calendrier.js';

const SRC = ['compta-ui.js', 'compta-accueil.js', 'compta-agenda.js', 'compta.js'].map((f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8'));
const texte = (h) => h.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const AN = Number(new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 4));
const L = (quoi, date) => ({ quoi, date, etat: 'à venir', confirmee: true, source: 'source inventée' });
const VIEUX = [L('Liasse vieille copie', `${AN + 1}-05-04`)], FRAIS = [L('Liasse date fraîche', `${AN + 1}-05-19`)];
const CAL = { calendrier: FRAIS, quiFait: { libelles: {}, taches: {} } };
const ETAT = { annee: AN, manquants: [], a_verifier: [], a_classer: [{ fichier: 'a.pdf' }], banque: { etat: 'ok' }, copie: '2031-12-14T08:00:00Z' };
const PHOTO = (type, plus = {}) => ({ type, an: AN, agenda: 'ok', rdv: [], calendrier: VIEUX, copie: '2031-12-14T08:00:00Z', ...(type === 'location' ? { biens: [{ nom: 'Bien A' }] } : { tresorerie: { lignes: [{}] } }), ...plus });
const ENT = [{ id: 'socA', nom: 'Societe A', type: 'societeIS', annees: [{ an: AN, close: false }, { an: AN - 1, close: true }] }, { id: 'loc', nom: 'Location', type: 'location', annees: [{ an: AN }] }, { id: 'foy', nom: 'Foyer', type: 'foyer', annees: [{ an: AN }] }];
const panne = { __statut: 500, erreur: 'lecture refusée.' };
const promesse = () => { let ok; const p = new Promise((r) => { ok = r; }); return { p, ok }; };

/** Joue la page : r = réponses par « vue » (etat, copie, photo, photoCopie, calendrier) : objet, fonction ou promesse. */
async function jouer(adresse, r) {
  const urls = [], clics = {}; let form = null;
  const app = { _h: '', set innerHTML(h) { this._h = h; form = h.includes('type="password"') ? { querySelector: () => ({ value: 'x' }) } : null; }, get innerHTML() { return this._h; }, addEventListener: (t, f) => { clics[t] = f; }, querySelector: (s) => (s === 'form' ? form : null), querySelectorAll: () => [] };
  const fetch = async (u, o) => {
    urls.push(u);
    const q = new URL(u, 'http://x').searchParams;
    if (u === '/api/login') return { ok: true, status: 200, json: async () => ({}) };
    const cle = q.get('s') === 'liste' ? 'liste' : q.get('vue') === 'photo' ? (q.get('copie') ? 'photoCopie' : 'photo') : q.get('vue') || (q.get('copie') ? 'copie' : 'etat');
    let v = cle === 'liste' ? { entites: ENT } : r[cle];
    if (typeof v === 'function') v = v(q.get('s'), o);
    v = await v;
    if (v === undefined) v = cle === 'copie' || cle === 'photoCopie' ? { copieAbsente: true } : panne;
    if (v === 'coupé') throw new Error('réseau');
    return { ok: !v.__statut, status: v.__statut || 200, json: async () => { if (v.illisible) throw new Error('json'); return JSON.parse(JSON.stringify(v)); } };
  };
  const doc = { getElementById: (id) => (id === 'app' ? app : id === 'ag2-css' ? {} : null), addEventListener() {}, createElement: () => ({ style: {} }), head: { appendChild() {} }, body: {}, querySelector: () => null, querySelectorAll: () => [] };
  const attente = { veiller: (f) => { attente.relancer = f; return () => {}; }, suivre: (p, f) => { p.catch(() => {}); attente.relancer = f; attente.suivi = true; return Promise.resolve(); }, oublier() {} };
  const w = { document: doc, location: { search: adresse, href: '' }, history: { pushState() {}, replaceState() {} }, fetch, addEventListener() {}, scrollTo() {}, scrollY: 0, innerHeight: 800, QGAttente: attente, setTimeout, clearTimeout, setInterval: () => 0, console, URLSearchParams, URL };
  w.window = w; vm.createContext(w);
  for (const s of SRC) vm.runInContext(s, w);
  const fin = async () => { for (let i = 0; i < 40; i++) await new Promise((x) => setImmediate(x)); };
  await fin();
  return { w, app, urls, fin, attente, t: () => texte(app.innerHTML), form: () => form, clic: (attr, val) => clics.click({ target: { closest: (s) => (s === `[${attr}]` ? { getAttribute: (a) => (a === attr ? val : null) } : null) }, preventDefault() {} }) };
}

test('vieille copie, chiffres en panne : dates fraîches, tâches et chiffres de la copie gardés (sociétés et location)', async () => {
  for (const [id, type, photo] of [['socA', 'societeIS', { ...PHOTO('societeIS'), copie: undefined, photoErreur: 'accès refusé', tresorerie: null }], ['loc', 'location', { ...PHOTO('location'), copie: undefined, biens: undefined, biensErreur: 'accès refusé' }], ['socA', 'societeIS', 'coupé'], ['loc', 'location', panne]]) {
    const p = await jouer(`?e=${id}&o=3`, { copie: ETAT, photoCopie: PHOTO(type), photo, calendrier: CAL });
    assert.match(p.t(), /Liasse date fraîche/, id); assert.doesNotMatch(p.t(), /vieille copie/);
    assert.match(p.t(), /Ranger 1 papier reçu/); assert.match(p.t(), /mise à jour impossible : lecture refusée/);
    assert.match(p.t(), /Rendez-vous Outlook non relus/);
    assert.equal(p.urls.filter((u) => u.includes('vue=calendrier')).length, 1);
  }
});

test('calendrier reçu avant la copie et la photo : gardé ; photo manquante : « Réessayer » toujours suivi', async () => {
  const c = promesse(), ph = promesse(), e = promesse();
  const p = await jouer('?e=socA&o=3', { copie: c.p, photoCopie: ph.p, photo: panne, etat: e.p, calendrier: CAL });
  assert.match(p.t(), /Liasse date fraîche/); assert.match(p.t(), /Lecture des relevés et des papiers en cours/); // papiers en cours : échéances tout de suite
  assert.doesNotMatch(p.t(), /à faire maintenant|Aucun relevé manquant|Aucune tâche/);
  c.ok(ETAT); ph.ok(PHOTO('societeIS')); await p.fin();
  assert.match(p.t(), /Liasse date fraîche/); assert.match(p.t(), /Ranger 1 papier reçu/); assert.doesNotMatch(p.t(), /vieille copie|en cours :/);
});

test('aucune copie et papiers en panne : calendrier seul, manque dit, aucune tâche ; autres onglets : erreur inchangée ; panne toujours suivie', async () => {
  for (const adresse of ['?e=socA&o=3', `?e=socA&o=3&an=${AN}`]) {
    const p = await jouer(adresse, { calendrier: CAL });
    assert.match(p.t(), /Liasse date fraîche/); assert.match(p.t(), /Relevés et papiers non lus : lecture refusée\. Ce/); assert.match(p.t(), /Rendez-vous Outlook non relus/);
    assert.doesNotMatch(p.t(), /Écran indisponible|à faire maintenant|Aucun relevé manquant/i); assert.equal(p.attente.suivi, true);
  }
  const q = await jouer('?e=socA&o=2', { calendrier: CAL }); assert.match(q.t(), /Écran indisponible : lecture refusée/); assert.doesNotMatch(q.t(), /Liasse/);
});

test('état en erreur, photo lue : échéances et rendez-vous lus, papiers dits non lus, aucune tâche', async () => {
  const p = await jouer('?e=socA&o=3', { photo: { ...PHOTO('societeIS'), copie: undefined, rdv: [{ titre: 'Point inventé', debut: `${AN + 1}-01-20T15:00` }] }, calendrier: CAL });
  assert.match(p.t(), /Point inventé/); assert.match(p.t(), /Liasse date fraîche/); assert.match(p.t(), /papiers non lus/); assert.doesNotMatch(p.t(), /à faire maintenant|non relus/);
});

test('lecture en direct réussie : une seule fois chaque échéance, tâches présentes, aucun message', async () => {
  const p = await jouer('?e=socA&o=3', { etat: { ...ETAT, copie: undefined }, photo: { ...PHOTO('societeIS'), copie: undefined, calendrier: FRAIS }, calendrier: CAL });
  assert.equal(p.t().split('Liasse date fraîche').length - 1, 2); // la ligne, puis sa source
  assert.match(p.t(), /Ranger 1 papier reçu/); assert.doesNotMatch(p.t(), /non lu|non relus|impossible/);
});

test('calendrier en panne : copie gardée et dite ; état lu en direct : rien à redire ; ancienne erreur retirée par un bon calendrier', async () => {
  for (const c of [panne, 'coupé', { illisible: true }, { calendrier: [], calendrierErreur: 'réglage illisible' }, { autre: 1 }]) {
    const p = await jouer('?e=socA&o=3', { copie: ETAT, photoCopie: PHOTO('societeIS'), photo: panne, calendrier: c });
    assert.match(p.t(), /Liasse vieille copie/); assert.match(p.t(), /Calendrier des déclarations non lu/);
    const d = await jouer('?e=socA&o=3', { etat: ETAT, photo: { ...PHOTO('societeIS'), copie: undefined }, calendrier: c }); assert.doesNotMatch(d.t(), /Calendrier des déclarations non lu/);
  }
  const p = await jouer('?e=socA&o=3', { copie: ETAT, photoCopie: PHOTO('societeIS', { calendrierErreur: 'ancienne' }), photo: panne, calendrier: CAL });
  assert.match(p.t(), /date fraîche/); assert.doesNotMatch(p.t(), /Calendrier des déclarations non lu/);
  const v = await jouer('?e=socA&o=3', { calendrier: { calendrier: [] } }); assert.match(v.t(), /Écran indisponible/); assert.doesNotMatch(v.t(), /Aucun relevé manquant/);
});

test('copie d’une autre année, ou sans année, écartée quand l’adresse n’a pas d’année ; gardée quand elle en a une', async () => {
  for (const an of [AN - 1, undefined]) {
    const p = await jouer('?e=socA&o=3', { copie: { ...ETAT, annee: an }, photoCopie: PHOTO('societeIS', { an }), photo: panne, calendrier: CAL });
    assert.doesNotMatch(p.t(), /Ranger 1 papier|vieille/); assert.match(p.t(), /date fraîche/); assert.match(p.t(), /papiers non lus/);
    const r = await jouer('?e=socA&o=3', { photoCopie: PHOTO('societeIS', { an, rdv: [{ titre: 'Rendez-vous d’une autre année', debut: `${AN + 1}-01-20T15:00` }] }), photo: panne, calendrier: CAL }); assert.doesNotMatch(r.t(), /autre année/);
  }
  const p = await jouer(`?e=socA&o=3&an=${AN}`, { copie: { ...ETAT, annee: undefined }, photoCopie: PHOTO('societeIS', { an: undefined }), photo: panne, calendrier: CAL }); assert.match(p.t(), /Ranger 1 papier/);
});

test('année close : aucun calendrier lu ; état en erreur : message inchangé', async () => {
  const p = await jouer(`?e=socA&o=3&an=${AN - 1}`, { calendrier: CAL, photo: { ...PHOTO('societeIS'), copie: undefined, close: true } });
  assert.equal(p.urls.filter((u) => u.includes('vue=calendrier')).length, 0); assert.match(p.t(), /Écran indisponible : lecture refusée/); assert.doesNotMatch(p.t(), /Liasse/);
});

test('session finie : mot de passe demandé ; reconnexion : calendrier relu, réponse d’avant ignorée ; « Réessayer » relit un calendrier en échec', async () => {
  const ancienne = promesse(); let n = 0;
  const p = await jouer('?e=socA&o=3', { copie: () => (n ? ETAT : { __statut: 401 }), photoCopie: PHOTO('societeIS'), photo: panne, calendrier: () => (n ? CAL : ancienne.p) });
  assert.ok(p.form()); n = 1; await p.form().onsubmit({ preventDefault() {} }); await p.fin();
  assert.match(p.t(), /date fraîche/); ancienne.ok({ calendrier: [L('Réponse périmée', `${AN + 1}-03-03`)] }); await p.fin(); assert.doesNotMatch(p.t(), /périmée/);
  let tour = 0; const z = await jouer('?e=socA&o=3', { etat: () => (tour ? panne : { __statut: 401 }), calendrier: () => (tour ? { calendrier: [L('Après reconnexion', `${AN + 1}-04-04`)] } : CAL) });
  assert.ok(z.form()); tour = 1; await z.form().onsubmit({ preventDefault() {} }); await z.fin(); assert.match(z.t(), /Après reconnexion/); assert.doesNotMatch(z.t(), /date fraîche/);
  const s = await jouer('?e=socA&o=3', { calendrier: { __statut: 401 } }); assert.ok(s.form()); assert.doesNotMatch(s.t(), /Liasse/);
  let k = 0; const r = await jouer('?e=socA&o=3', { calendrier: () => (k++ ? CAL : panne) }); assert.doesNotMatch(r.t(), /date fraîche/); r.attente.relancer(); await r.fin(); assert.match(r.t(), /date fraîche/);
});

test('changement de société pendant la lecture : jamais le calendrier de l’une sous l’autre', async () => {
  const a = promesse();
  const p = await jouer('?e=socA&o=3', { copie: ETAT, calendrier: (s) => (s === 'socA' ? a.p : { calendrier: [L('Échéance de la location', `${AN + 1}-06-06`)] }) });
  await p.clic('data-ent', 'loc'); await p.fin(); await p.clic('data-onglet', '3'); await p.fin();
  a.ok(CAL); await p.fin(); assert.match(p.t(), /Échéance de la location/); assert.doesNotMatch(p.t(), /date fraîche/);
  const q = await jouer('?e=socA&o=3', { copie: ETAT, calendrier: (s) => (s === 'socA' ? CAL : { calendrier: [L('Échéance de la location', `${AN + 1}-06-06`)] }) });
  assert.match(q.t(), /date fraîche/); await q.clic('data-ent', 'loc'); await q.fin(); await q.clic('data-onglet', '3'); await q.fin();
  assert.match(q.t(), /Échéance de la location/); assert.doesNotMatch(q.t(), /date fraîche/);
});

test('Accueil : les prochaines échéances prennent le même calendrier frais ; perso sans état des lieux : tâches du foyer, jamais d’une société', async () => {
  const p = await jouer('?e=loc&o=0', { copie: ETAT, photoCopie: PHOTO('location'), photo: panne, calendrier: CAL }); assert.match(p.t(), /date fraîche/); assert.doesNotMatch(p.t(), /vieille copie/);
  const g = { window: undefined }; vm.createContext(g); g.window = g; for (const s of SRC.slice(0, 3)) vm.runInContext(s, g);
  let foyer = 0; g.ComptaVues.tachesFoyer = () => { foyer++; return []; };
  g.ComptaVues.agenda({ id: 'foy' }, { ...ETAT, _type: 'foyer', _photo: { _enCours: true, calendrier: FRAIS } }, g.ComptaUI); assert.equal(foyer, 1);
  const h = g.ComptaVues.agenda({ id: 'foy' }, { _type: 'foyer', _sansPapiers: true, _photo: { calendrier: FRAIS } }, g.ComptaUI); assert.equal(foyer, 1); assert.match(h, /date fraîche/);
  assert.match(texte(g.ComptaVues.agenda({ id: 'socA' }, { _sansPapiers: true, _photo: { agenda: 'erreur', calendrier: [] } }, g.ComptaUI)), /relevés et papiers non lus.*Rendez-vous Outlook non relus/);
});

test('messages : erreur échappée ; rien à faire et rendez-vous non lus : dit ; photo en attente et calendrier en panne : dit ; type de la liste passé à l’Agenda', async () => {
  const x = await jouer('?e=socA&o=3', { etat: { __statut: 500, erreur: '<img src=x>' }, calendrier: CAL }); assert.match(x.app.innerHTML, /non lus : &lt;img src=x&gt;/); assert.doesNotMatch(x.app.innerHTML, /<img src=x>/);
  const v = await jouer('?e=socA&o=3', { copie: { ...ETAT, a_classer: [] }, calendrier: panne }); assert.match(v.t(), /Aucune tâche trouvée/); assert.match(v.t(), /Calendrier des déclarations non lu/); assert.match(v.t(), /Rendez-vous Outlook non relus/);
  const a = promesse(), w = await jouer('?e=socA&o=3', { etat: ETAT, photo: a.p, calendrier: panne }); assert.match(w.t(), /Calendrier des déclarations non lu/); assert.match(w.t(), /Lecture des rendez-vous Outlook en cours/);
  const f = await jouer('?e=foy&o=0', { etat: ETAT, photo: a.p, calendrier: CAL }); let vu = null; f.w.ComptaVues.agenda = (_e, d) => { vu = d._type; return ''; }; await f.clic('data-onglet', '3'); assert.equal(vu, 'foyer');
});

test('serveur : vue=calendrier rend le calendrier des réglages, protégé, ouvert en lecture à la session d’écran ; aucun OneDrive', async () => {
  const lire = async (url, permis = true) => { let v = null; await opComptaEtat({ url, method: 'GET' }, {}, { send: (_r, code, j) => { v = { code, j }; }, guard: () => permis }); return v; };
  for (const s of ['lmnp', ...IDS_SOCIETES]) { const v = await lire(`/api/compta-etat?s=${s}&vue=calendrier`); assert.equal(v.code, 200); assert.deepEqual(v.j, await calendrierDe(s)); assert.ok(v.j.calendrier.length > 5 && !v.j.calendrierErreur, s); }
  assert.equal(await lire('/api/compta-etat?s=lmnp&vue=calendrier', false), null); assert.equal((await lire('/api/compta-etat?s=inconnue&vue=calendrier')).code, 400);
  assert.equal(lecturePermise({ method: 'GET', url: '/api/compta-etat?s=lmnp&vue=calendrier' }), true); assert.equal(lecturePermise({ method: 'POST', url: '/api/compta-etat?s=lmnp&vue=calendrier' }), false);
});

test('2777 : décembre 2026 et versements de 2027 ont des titres distincts, dans l’écran perso (« quoi ») et dans l’Agenda', () => {
  const E = CALENDRIER.echeances.filter((e) => e.obligation === '2777'); assert.equal(E.length, 4);
  for (const e of E) { const m = e.id.includes('-dec-') ? /versés en décembre 2026/ : /versés en 2027/; assert.match(e.quoi, m, e.id); assert.match(e.titreEcran, m, e.id); assert.ok(e.noteEcran, e.id); }
  assert.equal(new Set(E.map((e) => e.quoi)).size, 4);
  const r = echeances(CALENDRIER, '2026-12-27', {}); assert.equal(r.aConfirmer.filter((e) => /versés en 2027/.test(e.quoi)).length, 2);
});
