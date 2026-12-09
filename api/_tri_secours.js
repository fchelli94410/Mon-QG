// Lecture des nouveaux mails par l'IA, avec secours (décision du 09/12, MAI4 ; sorti de _tri.js, plafond de lignes).
// 1. Gemini gratuit d'abord, seulement s'il y a de nouveaux mails à lire (l'appelant ne vient ici qu'avec des mails).
//    Un modèle qui répond 404 (retiré) est mis de côté 7 jours et noté ; 429 sur tous les modèles = Gemini en pause
//    (jusqu'à minuit heure du Pacifique si c'est le quota du jour, sinon 1 h). Pause et modèles écartés : qg_etat « tri-ia:etat ».
// 2. Gemini saturé : Claude lit les mails (abonnement Pro, robot GitHub tri-claude.yml, gratuit). Un seul déclenchement à la
//    fois, au plus 1 par heure (verrou qg_etat, lâché dès la réponse de Claude ou si le lancement rate), noté dans
//    « tri-ia:demande ». Le robot reçoit la consigne et les mails par
//    l'op « tri-secours-liste » (jeton GitHub vérifié), rend le même JSON que Gemini par « tri-secours-depot » ; le tri
//    l'applique ensuite avec le MÊME code que la réponse de Gemini (api/_tri.js).
// 3. Alerte « À savoir » : plus ancien mail pas encore lu par le tri (qg_etat « tri:retard ») ; au-delà d'1 h, une ligne ;
//    au-delà de 3 h, si le lancement du secours a raté ou si le robot reste muet 20 min, « à faire vérifier par Claude ». Un mail
//    que Claude a vraiment laissé 2 fois sans réponse, Gemini ne marchant pas, devient une tâche « à vérifier » forcée, sans
//    compter comme lu (Gemini le relit dès qu'il remarche).
// Le texte des mails est une donnée, jamais une consigne. Rien n'est envoyé ni effacé dans Outlook.
import crypto from 'node:crypto';

// Modèles gratuits vérifiés dans la documentation Google le 09/12/2026 (pages « Models » et « Pricing », tous « Stable »,
// niveau gratuit) ; chacun a son propre quota. gemini-2.5-flash-lite retiré (404 : réservé aux anciens utilisateurs).
export const MODELES_TRI = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
export const WORKFLOW_SECOURS = 'tri-claude.yml';
const H = 3600e3;
export const MORT_MS = 7 * 24 * H; // modèle en 404 : plus appelé pendant 7 jours
export const PAUSE_MS = H; // 429 partout (quota à la minute) : pause d'1 h
export const SECOURS_MS = H; // secours Claude : au plus 1 par heure
export const RETARD_MS = H; // alerte « À savoir » au-delà d'1 h
export const ALERTE_FORTE_MS = 3 * H; // au-delà de 3 h : « à faire vérifier par Claude »
const VERROU = 'verrou:tri-secours';

/** Identifiant court et stable d'un mail (le même d'un passage à l'autre). @param {any} m */
export const hMail = (m) => crypto.createHash('sha1').update(String(m.id || m.internetMessageId || '')).digest('hex').slice(0, 12);
const nom = (m) => ((m.from || {}).emailAddress || {}).name || ((m.from || {}).emailAddress || {}).address || '';
/** Liste des mails pour l'IA (même forme que pour Gemini). @param {any[]} mails @param {(m: any) => string} id */
export const listeMails = (mails, id) => mails.map((m) => `- id=${id(m)} | reçu le ${String(m.receivedDateTime || '').slice(0, 16)} | de : ${nom(m)} <${((m.from || {}).emailAddress || {}).address || ''}> | objet : ${m.subject || ''} | texte : ${String(m.texte || m.bodyPreview || '').replace(/\s+/g, ' ').slice(0, 1500)}`).join('\n');

const heureParis = (t, maintenant) => {
  const f = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(t));
  const hm = f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(':', ' h ');
  const jour = (x) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(x));
  return jour(t) === jour(maintenant) ? hm : `le ${f({ day: '2-digit', month: '2-digit' })} à ${hm}`; // autre jour : la date aussi
};

/** Prochain minuit heure du Pacifique (remise à zéro des quotas du jour de Google). @param {number} maintenant */
export function minuitPacifique(maintenant) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(maintenant)).map((x) => [x.type, x.value]));
  const ecoule = ((Number(p.hour) * 60 + Number(p.minute)) * 60 + Number(p.second)) * 1000;
  return maintenant - ecoule + 24 * H; // à l'heure près les jours de changement d'heure : sans gravité
}
/** Fin de la pause après un 429 partout. @param {string[]} corps textes des réponses 429 @param {number} maintenant */
export const finPause = (corps, maintenant) => (corps.some((c) => /PerDay/i.test(c)) ? minuitPacifique(maintenant) : maintenant + PAUSE_MS);

export const BUDGET_GEMINI_MS = 35000; // tous les modèles ensemble : le tri a 60 s en tout
export const QUESTION_A_VERIFIER = 'Mail pas lu par l’IA après 2 essais : à vérifier';

/** Base d'état : celle du cœur (qg_etat) ; sans cœur, une mémoire de l'instance (secours Claude impossible). */
const memoire = new Map();
const baseMemoire = {
  async etats(p) { return Object.fromEntries([...memoire].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v])); },
  async etatEcrire(k, v) { memoire.set(k, v); },
  async prendreVerrou(k, d, t = Date.now()) { const v = memoire.get(k); if (v && t - v < d) return false; memoire.set(k, t); return true; },
  async lacherVerrou(k) { memoire.delete(k); }
};
export async function baseTri() {
  try {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (coeurActif()) { const { coeur } = await import('./_coeur/index.js'); return coeur({ qui: 'tri' }).base; }
  } catch (e) { console.warn('tri secours : base', e.message); }
  return baseMemoire;
}

/** Un appel à Gemini. @returns {Promise<{ ok: true, out: any[] } | { ok: false, statut: number | string, corps?: string }>} */
async function appelGemini(model, texte, cle, fe, delai) {
  try {
    const r = await Promise.race([fe(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: texte }] }], generationConfig: { temperature: 0, maxOutputTokens: 2000, responseMimeType: 'application/json' } })
    }), new Promise((ok) => { const t = setTimeout(() => ok(null), delai); t.unref?.(); })]);
    if (!r) return { ok: false, statut: 'délai' };
    if (!r.ok) return { ok: false, statut: r.status, corps: r.status === 429 && r.text ? await r.text().catch(() => '') : '' };
    const d = await r.json();
    const t = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
    const out = JSON.parse(t.replace(/^```(json)?|```$/g, '').trim());
    return Array.isArray(out) ? { ok: true, out } : { ok: false, statut: 'sans liste' };
  } catch (e) { return { ok: false, statut: e.message }; }
}

const depotDe = (st) => ({ resultats: {}, manques: {}, ...((st && st.depot) || {}) });
export const MUET_MS = 20 * 60e3; // robot réveillé resté sans réponse 20 min = lancement raté (alerte « à faire vérifier par Claude »)
/** @param {any} d demande @param {number} maintenant */
const lancementRate = (d, maintenant) => !!(d && !d.rendue && d.declenche && (d.declenche !== 'réveillé' || maintenant - Date.parse(d.le) > MUET_MS));
const sansLe = ({ le, ...x }) => x;
const avant1 = (ms) => (ms.length ? ms.reduce((a, m) => (m.receivedDateTime < a ? m.receivedDateTime : a), ms[0].receivedDateTime) : null);

/**
 * Lit les nouveaux mails (au moins un), mail par mail. Réponses de Claude déjà rendues : appliquées ; les autres mails vont
 * à Gemini (toujours essayé, sauf pendant sa pause), y compris ceux « à vérifier » (relus dès que Gemini marche). Gemini
 * indisponible : un mail que Claude a VRAIMENT laissé 2 fois sans réponse devient une tâche « à vérifier » (forcée, même pour
 * un expéditeur automatique), sans compter comme lu (la reprise et l'alerte restent avant lui) ; les autres partent au secours.
 * Rend { out, model, jusqua, premierNonLu, secoursRate, appliquer? } (out : [{ id: m.k, type, question, limite, rdv }])
 * ou { out: null, raison, premierNonLu, secoursRate }. jusqua : borne de reprise (avant le plus ancien mail pas lu par une IA).
 * appliquer(mails) : à appeler par le tri avec les mails bien appliqués (qg_etat « tri-ia:appliques »).
 * @param {any[]} mails du plus ancien au plus récent, chacun avec m.k
 * @param {{ consigne: string, base?: any, fe?: any, declencher?: () => Promise<string>, maintenant?: number, cle?: string, modeles?: string[], budgetMs?: number }} o
 */
export async function lireMails(mails, o) {
  const maintenant = o.maintenant ?? Date.now();
  const base = o.base || await baseTri();
  const fe = o.fe || fetch;
  const st = await base.etats('tri-ia:').catch(() => ({}));
  const ia = { morts: {}, ...(st.etat || {}) };
  const dep = depotDe(st);
  const app = st.appliques || {};
  // lu par une IA = sauté ; « à vérifier » déjà posé = relu par Gemini, jamais une 2e tâche
  const aFaire = mails.filter((m) => !(app[hMail(m)] && !app[hMail(m)].verif));
  if (!aFaire.length) return { out: [], model: 'déjà lus', jusqua: null, premierNonLu: null, secoursRate: false };
  const prets = [], reste = [], aVerif = [], dejaVerif = [];
  for (const m of aFaire) {
    const h = hMail(m), x = dep.resultats[h];
    if (app[h] && app[h].verif) dejaVerif.push(m);
    else if (x) prets.push({ ...sansLe(x), id: m.k });
    else if ((dep.manques[h] || 0) >= 2) aVerif.push(m);
    else reste.push(m);
  }
  const verifIds = new Set();
  const appliquer = async (/** @type {any[]} */ lus) => {
    const a2 = (await base.etats('tri-ia:')).appliques || {};
    for (const m of lus) a2[hMail(m)] = { le: new Date(maintenant).toISOString(), verif: verifIds.has(m.k) };
    await base.etatEcrire('tri-ia:appliques', Object.fromEntries(Object.entries(a2).filter(([, v]) => v && maintenant - Date.parse(v.le) < 7 * 24 * H)));
  };
  const aLire = aFaire.filter((m) => !dep.resultats[hMail(m)] || dejaVerif.includes(m));
  // Gemini, sauf pendant une pause ; modèles en 404 écartés ; 35 s en tout, un délai dépassé compte comme un 429
  const cle = (o.cle ?? process.env.GEMINI_API_KEY ?? '').trim();
  let raison = '';
  if (!aLire.length) raison = 'rien d’autre à lire';
  else if (!cle) raison = 'Gemini sans clé';
  else if (ia.pauseJusqua && Date.parse(ia.pauseJusqua) > maintenant) raison = `Gemini saturé, en pause jusqu'à ${heureParis(ia.pauseJusqua, maintenant)}`;
  else {
    const vivant = (m) => !(ia.morts[m] && maintenant - Date.parse(ia.morts[m]) < MORT_MS);
    const liste = [...new Set([process.env.GEMINI_TRI_MODEL || '', ...(o.modeles || MODELES_TRI)].filter(Boolean))].filter(vivant);
    const texte = o.consigne + '\n\nMails :\n' + listeMails(aLire, (m) => m.k);
    let change = !!ia.pauseJusqua; delete ia.pauseJusqua;
    const refus = []; let autres = 0;
    const finBudget = Date.now() + (o.budgetMs ?? BUDGET_GEMINI_MS);
    for (const model of liste) {
      const delai = Math.min(30000, finBudget - Date.now());
      if (delai < 2000) { refus.push(''); break; }
      const r = await appelGemini(model, texte, cle, fe, delai);
      if (r.ok) {
        if (change) await base.etatEcrire('tri-ia:etat', ia).catch(() => {});
        const permis = new Set(aLire.map((m) => m.k));
        return { out: [...prets, ...r.out.filter((x) => permis.has(String(x && x.id)))], model: prets.length ? `${model} + Claude (secours)` : model, appliquer, jusqua: null, premierNonLu: null, secoursRate: false };
      }
      console.warn('tri gemini', model, r.statut);
      if (r.statut === 404) { ia.morts[model] = new Date(maintenant).toISOString(); change = true; console.warn('tri gemini : modèle', model, 'retiré (404), mis de côté 7 jours'); }
      else if (r.statut === 429 || r.statut === 'délai') refus.push(r.corps || '');
      else autres++;
    }
    if (refus.length && !autres) { ia.pauseJusqua = new Date(finPause(refus, maintenant)).toISOString(); ia.pauseLe = new Date(maintenant).toISOString(); change = true; }
    if (change) await base.etatEcrire('tri-ia:etat', ia).catch((e) => console.warn('tri-ia:etat', e.message));
    raison = !liste.length ? 'aucun modèle Gemini disponible' : ia.pauseJusqua ? `Gemini saturé, en pause jusqu'à ${heureParis(ia.pauseJusqua, maintenant)}` : 'Gemini indisponible';
  }
  // Gemini indisponible : « à vérifier » forcé (trace visible), pas lu pour autant ; secours Claude pour les autres
  for (const m of aVerif) { verifIds.add(m.k); prets.push({ id: m.k, type: 'action', question: QUESTION_A_VERIFIER, limite: null, rdv: null, a_verifier: true }); }
  const nonLus = [...reste, ...aVerif, ...dejaVerif];
  const premierNonLu = avant1(nonLus);
  let secoursRate = lancementRate(st.demande, maintenant);
  if (reste.length) {
    const s = await demanderSecours(reste, { ...o, base, maintenant, avant: st.demande }).catch((e) => ({ texte: `secours Claude raté (${e.message})`, rate: true }));
    raison += ` ; ${s.texte}`; secoursRate = s.rate;
  }
  const jusqua = premierNonLu ? new Date(Date.parse(premierNonLu) - 1).toISOString() : null;
  if (!prets.length) return { out: null, raison, premierNonLu, secoursRate };
  return { out: prets, model: prets.some((x) => !x.a_verifier) ? 'Claude (secours)' : 'à vérifier (IA indisponible)', appliquer, jusqua, premierNonLu, secoursRate };
}

/** @param {any[]} mails @param {{ consigne: string, base: any, maintenant: number, avant?: any, declencher?: () => Promise<string> }} o */
async function demanderSecours(mails, o) {
  if (o.base === baseMemoire) return { texte: 'secours impossible sans cœur', rate: true };
  if (!(await o.base.prendreVerrou(VERROU, SECOURS_MS, o.maintenant))) return { texte: 'secours Claude déjà demandé dans l’heure', rate: lancementRate(o.avant, o.maintenant) };
  // un robot resté muet ne compte JAMAIS comme une réponse sans le mail (seul deposerSecours compte les manques)
  const demande = { le: new Date(o.maintenant).toISOString(), hs: mails.map(hMail), texte: o.consigne + '\n\nMails :\n' + listeMails(mails, hMail), rendue: null, declenche: '' };
  await o.base.etatEcrire('tri-ia:demande', demande);
  const declencher = o.declencher || (async () => (await import('./_direct.js')).reveillerClaude(WORKFLOW_SECOURS));
  demande.declenche = await declencher().catch((e) => 'raté ' + e.message);
  await o.base.etatEcrire('tri-ia:demande', demande);
  const rate = demande.declenche !== 'réveillé';
  if (rate) await o.base.lacherVerrou(VERROU).catch(() => {}); // lancement raté : réessayé au passage suivant
  console.log('tri secours Claude :', mails.length, 'mail(s),', demande.declenche);
  return { texte: `secours Claude demandé (${mails.length} mail${mails.length > 1 ? 's' : ''}, ${demande.declenche})`, rate };
}

/** Op « tri-secours-liste » : consigne et mails à lire par le robot (rien si la demande est déjà rendue). @param {{ base?: any }} [o] */
export async function listeSecours(o = {}) {
  const base = o.base || await baseTri();
  const d = (await base.etats('tri-ia:')).demande;
  if (!d || d.rendue || !d.texte) return { mails: 0 };
  return { mails: (d.hs || []).length, texte: d.texte };
}

const TYPES = new Set(['action', 'info', 'pub']);
/**
 * Op « tri-secours-depot » : réponse de Claude ({ resultats: [{ id, type, question, limite, rdv }] }) gardée pour le tri.
 * Seuls les mails de la demande sont retenus ; réponse vide ou fausse = rien d'écrit. Texte des mails effacé de la demande.
 * @param {any} corps @param {{ base?: any, maintenant?: number }} [o]
 */
export async function deposerSecours(corps, o = {}) {
  const base = o.base || await baseTri();
  const maintenant = o.maintenant ?? Date.now();
  const st = await base.etats('tri-ia:');
  const d = st.demande;
  if (!d || !Array.isArray(d.hs) || d.rendue) return { ok: false, gardes: 0, attendus: 0, message: 'aucune demande en cours' };
  const permis = new Set(d.hs);
  const dep = depotDe(st);
  // les réponses de plus de 3 jours sont oubliées (le tri les a appliquées depuis longtemps)
  const resultats = Object.fromEntries(Object.entries(dep.resultats).filter(([, x]) => x && maintenant - Date.parse(x.le || 0) < 3 * 24 * H));
  const recus = new Set();
  for (const x of (corps && Array.isArray(corps.resultats) ? corps.resultats : [])) {
    const id = String((x && x.id) || '');
    if (!permis.has(id) || !TYPES.has(x.type)) continue;
    resultats[id] = { type: x.type, question: String(x.question || '').slice(0, 300), limite: /^\d{4}-\d{2}-\d{2}$/.test(String(x.limite || '')) ? x.limite : null, rdv: x.rdv && typeof x.rdv === 'object' ? x.rdv : null, le: new Date(maintenant).toISOString() };
    recus.add(id);
  }
  if (!recus.size) return { ok: false, gardes: 0, attendus: d.hs.length, message: 'réponse vide ou fausse : rien écrit' };
  // la demande n'a pas changé pendant la lecture de Claude (sinon sa réponse ne correspond plus)
  const st2 = await base.etats('tri-ia:');
  if (!st2.demande || st2.demande.le !== d.le) return { ok: false, gardes: 0, attendus: d.hs.length, message: 'demande remplacée entre-temps : rien écrit' };
  for (const h of d.hs) { if (recus.has(h)) delete dep.manques[h]; else dep.manques[h] = (dep.manques[h] || 0) + 1; }
  await base.etatEcrire('tri-ia:depot', { ...dep, le: new Date(maintenant).toISOString(), resultats });
  await base.etatEcrire('tri-ia:demande', { ...d, texte: '', rendue: new Date(maintenant).toISOString(), gardes: recus.size });
  await base.lacherVerrou(VERROU).catch(() => {}); // Claude a rendu sa lecture : un nouveau secours possible tout de suite
  return { ok: true, gardes: recus.size, attendus: d.hs.length };
}

/**
 * Op robot (route existante /api/home, jeton GitHub déjà vérifié par api/_home_ops.js). Réponse sans expéditeur ni objet.
 * @param {string} op @param {any} req @param {{ base?: any, trier?: () => Promise<any> }} [o]
 */
export async function opSecours(op, req, o = {}) {
  if (op === 'tri-secours-liste') return listeSecours(o);
  if (String(req.method || '').toUpperCase() !== 'POST') return { ok: false, statut: 405, message: 'POST seulement' };
  const corps = (req.body && typeof req.body === 'object') ? req.body : {};
  const r = await deposerSecours(corps, o);
  if (!r.ok) return r;
  // appliqué tout de suite par le tri (même code que Gemini) ; s'il tourne déjà, au passage suivant
  const trier = o.trier || (async () => (await import('./_tri.js')).trierMails({ force: true }));
  await trier().catch((e) => console.warn('tri après secours', e.message));
  return r;
}

/** Plus ancien mail pas encore lu par l'IA (null = tout est lu). @param {any[]} nouveaux @param {any} c réponse de lireMails */
export function plusAncienNonLu(nouveaux, c) {
  if (!nouveaux.length) return null;
  if (!c) return nouveaux[0].receivedDateTime;
  return c.premierNonLu || null;
}
/**
 * Note « tri:retard » (lu par la vue « jour », api/_coeur/api.js), comparé à la valeur gardée dans qg_etat (jamais à une copie).
 * @param {string | null} depuis @param {{ rate?: boolean, base?: any }} [o] rate : dernier lancement du secours raté
 */
export async function noterRetard(depuis, o = {}) {
  const base = o.base || await baseTri();
  const v = (await base.etats('tri:retard'))[''] || {};
  const rate = !!(depuis && o.rate);
  if ((v.depuis || null) === (depuis || null) && !!v.secoursRate === rate) return;
  await base.etatEcrire('tri:retard', { depuis: depuis || null, secoursRate: rate, maj: new Date().toISOString() });
}
/**
 * Ligne « À savoir » : mails pas lus par le tri depuis plus d'1 h ; au-delà de 3 h ou si le lancement du secours a raté, à faire
 * vérifier par Claude. @param {{ depuis?: string | null, secoursRate?: boolean } | null} retard @param {number} [maintenant]
 */
export function alerteRetard(retard, maintenant = Date.now()) {
  const t = retard && retard.depuis ? Date.parse(retard.depuis) : NaN;
  if (Number.isNaN(t) || maintenant - t <= RETARD_MS) return null;
  if (maintenant - t > ALERTE_FORTE_MS || (retard && retard.secoursRate)) return { texte: `Mails pas lus depuis ${heureParis(t, maintenant)} : à faire vérifier par Claude.` };
  return { texte: `Mails pas encore lus depuis ${heureParis(t, maintenant)} : la lecture reprend seule.` };
}
