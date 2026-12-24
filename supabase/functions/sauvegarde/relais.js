// Relais de la sauvegarde de nuit (22/12/2026, lot sauvegarde-directe) : le robot GitHub lit la base ici, sans passer par Vercel
// (offre gratuite : 4 h de calcul et 10 Go par mois). Lecture seule : aucune écriture possible par ce chemin.
//  - Entrée : jeton GitHub signé (OIDC), contrôlé en entier (jetonValable) ; refusé = 401, sans dire pourquoi.
//  - Demande : seulement quoi, table et apres ; colonnes, ordre et limite sont fixés ici, jamais par l'appelant. Autre = 400.
//  - Réponse : { total, lignes } recopiées sans être lues ni masquées (le masquage est fait par api/_garde.js dans le robot, avant
//    toute écriture) ; total compté par la base, à la première page seulement.
//  - Lot sauvegarde-nouveau-1 (24/12/2026), pour qg_etat : cles = clé, date et numéro d'écriture (xmin) de chaque ligne ; page avec
//    depuis = seulement les lignes changées depuis cette date ; cle-etat = clé qui chiffre l'état gardé d'une nuit à l'autre.
//  - Rien n'est écrit au journal, aucun texte de la base ne passe dans une erreur.
// Ce fichier tourne dans Supabase (Deno) et dans les tests (Node) : aucune dépendance.
export const EMETTEUR = 'https://token.actions.githubusercontent.com';

/** Tables lisibles : clé de lecture, colonnes et taille de page (mêmes valeurs que api/_garde.js, vérifiées par un test).
 * @type {Record<string, { cle: string, select: string, page: number }>} */
export const TABLES = {
  ...Object.fromEntries(['qg_taches', 'qg_relances', 'qg_questions', 'qg_dossiers', 'qg_historique', 'qg_mails_suivis', 'qg_pieces', 'compta_lignes'].map((t) => [t, { cle: 'id', select: '*', page: 1000 }])),
  qg_etat: { cle: 'cle', select: '*', page: 1000 },
  compta_releves: { cle: 'empreinte', select: '*', page: 1000 },
  qg_memoire: { cle: 'id', select: 'id,source,titre,personnes,texte,quand,lien,meta,refs,fiche_id,lien_score,maj', page: 200 },
  qg_discussions: { cle: 'id', select: '*', page: 25 }
};
/** Paramètres permis pour chaque demande. @type {Record<string, string[]>} */
const DEMANDES = { page: ['table', 'apres', 'depuis'], cles: ['table', 'apres'], compte: ['table'], schema: [], definitions: [], 'cle-etat': [] };
const APRES_MAX = 2000, DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const octets = (/** @type {string} */ s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const objet = (/** @type {string} */ s) => JSON.parse(new TextDecoder().decode(octets(s)));

/** Demande lue dans l'adresse ; null = refusée (inconnue, répétée, en trop, manquante). @param {URLSearchParams} q */
export function demande(q) {
  const noms = [...q.keys()];
  if (new Set(noms).size !== noms.length) return null;
  const quoi = q.get('quoi') || '';
  if (!Object.hasOwn(DEMANDES, quoi) || noms.some((n) => n !== 'quoi' && !DEMANDES[quoi].includes(n))) return null;
  const table = q.get('table') || '', apres = q.get('apres') || '', depuis = q.get('depuis');
  if (DEMANDES[quoi].includes('table') && !Object.hasOwn(TABLES, table)) return null;
  if (apres.length > APRES_MAX) return null;
  if ((quoi === 'cles' || depuis !== null) && table !== 'qg_etat') return null;
  if (depuis !== null && !(DATE.test(depuis) && Number.isFinite(Date.parse(depuis)))) return null;
  return { quoi, table, apres, ...(depuis === null ? {} : { depuis }) };
}

/** Clés publiques de GitHub, gardées en mémoire ; relues si la clé est inconnue, au plus une fois par minute.
 * @param {{ fetch: typeof fetch, maintenant: () => number }} o */
export function clesGithub({ fetch, maintenant }) {
  /** @type {any[]} */ let cles = [];
  let lu = -Infinity;
  return async (/** @type {string} */ kid) => {
    if (!cles.some((k) => k.kid === kid) && maintenant() - lu > 60_000) {
      const r = await fetch(`${EMETTEUR}/.well-known/jwks`, { signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error('clés de GitHub muettes');
      const j = await r.json();
      if (!Array.isArray(j.keys) || !j.keys.length) throw new Error('clés de GitHub illisibles');
      cles = j.keys; lu = maintenant();
    }
    return cles.find((k) => k.kid === kid) || null;
  };
}

/** Jeton de CE robot, sur la branche principale de CE dépôt, signé par GitHub et valable maintenant ? Le dépôt est reconnu par son
 * numéro, que GitHub ne redonne jamais (un nom peut être repris). Lève seulement si les clés de
 * GitHub sont illisibles (l'appel est alors refusé en 503, jamais accepté sans contrôle).
 * @param {string} entete @param {any} r réglages @param {(kid: string) => Promise<any>} cle @param {number} maintenant ms */
export async function jetonValable(entete, r, cle, maintenant) {
  const m = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/i.exec(entete);
  if (!m) return false;
  let tete, c, signature;
  try { tete = objet(m[1]); c = objet(m[2]); signature = octets(m[3]); } catch { return false; }
  if (!tete || !c || tete.alg !== 'RS256' || typeof tete.kid !== 'string') return false;
  const s = Math.floor(maintenant / 1000);
  const bon = c.iss === EMETTEUR && c.aud === r.destinataire
    && Number.isFinite(c.exp) && c.exp > s && Number.isFinite(c.nbf) && c.nbf <= s + 60
    && String(c.repository_id) === r.depot_id && c.ref === r.branche
    && typeof c.repository === 'string' && c.job_workflow_ref === `${c.repository}/${r.robot}@${r.branche}` && r.declencheurs.includes(c.event_name);
  if (!bon) return false;
  const jwk = await cle(tete.kid);
  if (!jwk || jwk.kty !== 'RSA') return false;
  try {
    const k = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, signature, new TextEncoder().encode(`${m[1]}.${m[2]}`));
  } catch { return false; }
}

/** Adresse et clé de la base, données par Supabase à la fonction ; null si l'une manque. @param {(nom: string) => string | undefined} env */
export function acces(env) {
  const url = (env('SUPABASE_URL') || '').replace(/\/+$/, '');
  let cle = '';
  try { cle = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { /* ancienne clé dessous */ }
  const ancienne = env('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !(cle || ancienne)) return null;
  // la nouvelle clé n'est pas un jeton : seulement dans « apikey » (doc Supabase « Migrating to publishable and secret API keys »)
  return { url, entetes: /** @type {Record<string, string>} */ (cle ? { apikey: cle } : { apikey: ancienne, Authorization: `Bearer ${ancienne}` }) };
}

const ENTETES = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const refus = (/** @type {number} */ code, /** @type {string} */ erreur, plus = {}) => new Response(JSON.stringify({ erreur }), { status: code, headers: { ...ENTETES, ...plus } });

/** Lignes de la base entourées du total, sans les lire. @param {ReadableStream<Uint8Array>} corps @param {number | null} total */
function avecTotal(corps, total) {
  const t = new TextEncoder();
  return corps.pipeThrough(new TransformStream({
    start(c) { c.enqueue(t.encode(`{"total":${total === null ? 'null' : total},"lignes":`)); },
    flush(c) { c.enqueue(t.encode('}')); }
  }));
}

/** Clé de chiffrement de l'état gardé par le robot : tirée de la clé de la base (qui l'a lit déjà tout), jamais écrite nulle part. @param {string} cle */
async function cleEtat(cle) {
  const t = new TextEncoder(), k = await crypto.subtle.importKey('raw', t.encode(cle), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, t.encode('mon-qg-etat-sauvegarde-v1')))].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** @param {{ reglages: any, env: (nom: string) => string | undefined, fetch?: typeof fetch, maintenant?: () => number }} o */
export function relais({ reglages, env, fetch = globalThis.fetch, maintenant = Date.now }) {
  const cle = clesGithub({ fetch, maintenant });
  return async (/** @type {Request} */ req) => {
    if (req.method !== 'GET') return refus(405, 'lecture seulement', { Allow: 'GET' });
    let bon;
    try { bon = await jetonValable(req.headers.get('authorization') || '', reglages, cle, maintenant()); } catch { return refus(503, 'contrôle du jeton impossible'); }
    if (!bon) return refus(401, 'refusé');
    const d = demande(new URL(req.url).searchParams);
    if (!d) return refus(400, 'demande inconnue');
    const a = acces(env);
    if (!a) return refus(500, 'base pas branchée');
    try {
      if (d.quoi === 'cle-etat') return new Response(JSON.stringify({ cle: await cleEtat(a.entetes.apikey) }), { headers: ENTETES });
      if (d.quoi === 'schema' || d.quoi === 'definitions') {
        const r = d.quoi === 'schema'
          ? await fetch(`${a.url}/rest/v1/`, { headers: { ...a.entetes, Accept: 'application/openapi+json' } })
          : await fetch(`${a.url}/rest/v1/rpc/qg_definitions`, { method: 'POST', headers: { ...a.entetes, 'Content-Type': 'application/json' }, body: '{}' });
        return r.ok ? new Response(r.body, { headers: ENTETES }) : refus(502, `base ${r.status}`);
      }
      const t = TABLES[d.table], compter = d.quoi === 'compte' || !d.apres;
      const suite = `&order=${t.cle}.asc${d.apres ? `&${t.cle}=gt.${encodeURIComponent(d.apres)}` : ''}${d.depuis ? `&maj=gte.${encodeURIComponent(d.depuis)}` : ''}&limit=${t.page}`;
      const lire = (/** @type {string} */ u) => fetch(`${a.url}/rest/v1/${d.table}?${u}`, { headers: { ...a.entetes, ...(compter ? { Prefer: 'count=exact' } : {}) } });
      let r = await lire(d.quoi === 'compte' ? `select=${t.cle}&limit=1` : `select=${d.quoi === 'cles' ? 'cle,maj,xmin' : t.select}${suite}`);
      // xmin n'est pas une colonne déclarée : si l'interface de la base la refuse, la liste vient sans elle et le robot le dit
      if (d.quoi === 'cles' && r.status === 400) { await r.body?.cancel(); r = await lire(`select=cle,maj${suite}`); }
      if (!r.ok || !r.body) return refus(502, `base ${r.status}`);
      const m = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
      if (compter && !m) return refus(502, 'total non compté par la base');
      const total = compter && m ? Number(m[1]) : null;
      if (d.quoi === 'compte') { await r.body.cancel(); return new Response(JSON.stringify({ total }), { headers: ENTETES }); }
      return new Response(avecTotal(r.body, total), { headers: ENTETES });
    } catch { return refus(502, 'base muette'); }
  };
}
