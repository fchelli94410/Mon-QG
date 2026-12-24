// Calcul de l'appli de secours dans un programme à part (lot calcul-a-part, 24/12/2026). Un calcul d'un bloc des robots compta arrêtait
// aussi les pages : l'hébergeur, sans réponse de « / » en 5 s, relançait l'appli et la réponse était perdue. La route api/compta.js tourne
// donc dans un second programme Node, ouvert à la première demande et gardé ; le serveur reste libre. Même fichier des deux côtés.
// Pas un fil (worker_threads) : essayé le 24/12, à court de mémoire pendant un ménage de Node, il arrête tout le serveur avec lui.
import { fork } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

/** Plafond des objets JavaScript du programme de calcul (pas de ses tampons) : dépassé, il s'arrête seul. Hébergeur : 512 Mo en tout. */
export const MEMOIRE_MO = 320;
const DUREE_MAX = 300e3, MUET_MAX = 60e3; // réponse 504 du serveur, puis temps laissé au calcul pour montrer qu'il vit
const ICI = fileURLToPath(import.meta.url);

/**
 * @param {string} [programme] fichier du programme de calcul (celui-ci ; les essais donnent le leur, qui appelle servir)
 * @param {{ memoireMo?: number, dureeMs?: number, muetMs?: number }} [o]
 * @returns {{ default: (req: any, res: any) => Promise<void> }} même forme que la route
 */
export function aPart(programme = ICI, { memoireMo = MEMOIRE_MO, dureeMs = DUREE_MAX, muetMs = MUET_MAX } = {}) {
  /** @type {{ p: import('node:child_process').ChildProcess, attentes: Map<number, { ok: (r: any) => void, non: (e: Error) => void }> } | null} */ let calcul = null;
  let numero = 0;

  function ouvrir() {
    // réglages du serveur recopiés à l'ouverture (process.env) ; sérialisation « advanced » : octets gardés tels quels
    const attentes = new Map(), p = fork(programme, [], { execArgv: [`--max-old-space-size=${memoireMo}`], serialization: 'advanced' });
    const c = { p, attentes }, tuer = () => void p.kill('SIGKILL');
    process.once('exit', tuer); // jamais un calcul orphelin
    // un programme fini ne reçoit plus rien ; ses demandes en route échouent, la suivante en ouvre un autre
    const fini = () => { process.off('exit', tuer); if (calcul === c) calcul = null; for (const a of attentes.values()) a.non(new Error('calcul arrêté')); attentes.clear(); };
    p.on('message', (/** @type {any} */ m) => { const a = attentes.get(m.n); attentes.delete(m.n); if (a) { if (m.erreur) a.non(Object.assign(new Error('calcul en erreur'), { name: m.erreur })); else a.ok(m); } });
    p.on('error', () => { tuer(); fini(); }); p.on('exit', fini); p.on('disconnect', () => { tuer(); fini(); });
    p.unref(); p.channel?.unref(); // ne retient pas l'arrêt du serveur
    return c;
  }
  const demander = (/** @type {any} */ quoi) => new Promise((ok, non) => {
    const c = calcul ||= ouvrir(), n = ++numero;
    c.attentes.set(n, { ok, non });
    c.p.send({ n, ...quoi }, (e) => { if (e && c.attentes.delete(n)) non(new Error('calcul injoignable')); });
  });
  /** Demande trop longue : programme encore vivant = laissé (d'autres demandes y sont) ; muet = arrêté. */
  function verifier() {
    const c = calcul; if (!c) return;
    const muet = setTimeout(() => void c.p.kill('SIGKILL'), muetMs); muet.unref();
    demander({ vivant: true }).catch(() => {}).then(() => clearTimeout(muet));
  }

  return { default: async (req, res) => {
    const trop = setTimeout(verifier, dureeMs); trop.unref();
    /** @type {any} */ let r;
    try { r = await demander({ demande: { method: req.method, url: req.url, headers: { ...req.headers }, query: { ...req.query }, body: req.body } }); } finally { clearTimeout(trop); }
    if (res.headersSent || res.writableEnded) return; // délai dépassé : le serveur a déjà répondu
    res.statusCode = r.etat;
    for (const [k, v] of r.entetes) res.setHeader(k, v);
    res.end(r.texte === undefined ? undefined : typeof r.texte === 'string' ? r.texte : Buffer.from(r.texte));
  } };
}

/** Côté calcul : répond aux demandes du serveur avec la route donnée. @param {() => Promise<{ default: (req: any, res: any) => any }>} route */
export function servir(route) {
  const rendre = (/** @type {any} */ m) => { if (process.connected) process.send?.(m); };
  try { os.setPriority(10); } catch { /* sans effet sur le résultat : les pages passent seulement moins vite devant */ }
  process.on('disconnect', () => process.exit(0)); // serveur parti
  // un travail lancé après la réponse qui échoue n'arrête pas le calcul (comme dans le serveur) ; jamais le message, il peut contenir un nom
  const nom = (/** @type {any} */ e) => String((e && e.name) || 'inconnue').replace(/\W/g, '').slice(0, 40);
  process.on('unhandledRejection', (e) => console.error(`travail en arrière-plan raté : ${nom(e)}`));
  process.on('uncaughtException', (e) => { console.error(`arrêt du calcul : ${nom(e)}`); process.exit(1); });
  process.on('message', async (/** @type {any} */ m) => {
    if (m.vivant) return void rendre({ n: m.n });
    try {
      const d = m.demande, corps = d.body instanceof Uint8Array ? Buffer.from(d.body) : d.body;
      /** @type {[string, any][]} */ const entetes = [];
      const r = await new Promise((ok, non) => {
        const res = { statusCode: 200, headersSent: false, setHeader(/** @type {string} */ k, /** @type {any} */ v) { entetes.push([k, v]); }, end(/** @type {any} */ texte) { res.headersSent = true; ok({ etat: res.statusCode, texte }); } };
        route().then((x) => x.default({ ...d, body: corps }, res)).then(() => { if (!res.headersSent) non(new Error('sans réponse')); }, non);
      });
      rendre({ n: m.n, ...r, entetes });
    } catch (e) { rendre({ n: m.n, erreur: nom(e) }); }
  });
}

// lot secours-lecture-2 : la connexion en lecture ne s'ouvre qu'ici, jamais dans le programme des pages
if (process.send && process.argv[1] === ICI) { servir(async () => { (await import('../api/_ms_lecture.js')).activerLecture(); return import('../api/compta.js'); }); }
