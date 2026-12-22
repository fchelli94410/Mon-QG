// Place prise par la base (22/12/2026, état des lieux, D1) : la base gratuite de Supabase passe en lecture seule au-delà de sa limite
// (supabase.com/docs/guides/platform/database-size) et personne ne surveillait sa taille. Chaque soir, avec
// les compteurs de la nuit (memoire.yml, op=garde quoi=mesures, api/_mesures.js › mesuresServeur) : taille lue par la Metrics API de Supabase (supabase.com/docs/guides/observability/metrics, lecture
// seule, rien à créer dans la base), alerte rouge ouverte à partir du seuil, fermée toute seule en dessous.
// 22/12 (lot alertes-2) : rend aussi la place libre des disques et le réglage « lecture seule », s'ils y sont (null sinon).
// Taille illisible = même alerte, avec la raison : jamais un faux « tout va bien ». Limite et seuil : config/organisation.json › base.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const REGLAGES = req('../config/organisation.json').base;
export const NOM_ALERTE = 'Place de la base de données';

/** Taille totale des bases, en octets, dans le texte des métriques ; null si elle n'y est pas. @param {string} texte */
export function octetsBase(texte) {
  for (const [nom, unite] of /** @type {[string, number][]} */ ([['pg_database_size_bytes', 1], ['pg_database_size_mb', 1024 * 1024]])) {
    const v = [...String(texte).matchAll(new RegExp(`^${nom}(?:\\{[^}]*\\})?\\s+(\\S+)`, 'gm'))].map((m) => Number(m[1]));
    if (v.length && v.every((x) => Number.isFinite(x) && x >= 0) && v.some((x) => x > 0)) return v.reduce((s, x) => s + x, 0) * unite;
  }
  return null;
}

/**
 * Place libre des disques, dans le même texte : un par point de montage, sans les disques en mémoire vive ; libre 0 = plein (dit tel
 * quel) ; métrique absente ou total à zéro = écarté ; rien de lisible = null. @param {string} texte
 * @returns {{ point: string, libre_mo: number, total_mo: number }[] | null}
 */
export function disquesBase(texte) {
  const lire = (/** @type {string} */ nom) => new Map([...String(texte).matchAll(new RegExp(`^${nom}\\{([^}]*)\\}\\s+(\\S+)`, 'gm'))]
    .filter((m) => !/fstype="(tmpfs|ramfs|overlay|squashfs)"/.test(m[1])).map((m) => [(/mountpoint="([^"]*)"/.exec(m[1]) || [])[1], Number(m[2])]));
  const libre = lire('node_filesystem_avail_bytes'), total = lire('node_filesystem_size_bytes');
  const mo = (/** @type {number} */ x) => Math.round(x / 1024 / 1024);
  const l = [...total].flatMap(([point, t]) => { const a = libre.get(point); return point && t > 0 && a !== undefined && Number.isFinite(a) && a >= 0 ? [{ point, libre_mo: mo(a), total_mo: mo(t) }] : []; });
  return l.length ? l : null;
}
/** Réglage « lecture seule » de la base, s'il est dans les métriques ; null sinon. @param {string} texte */
export function lectureSeule(texte) {
  const m = /^pg_settings_default_transaction_read_only(?:\{[^}]*\})?\s+(\S+)/m.exec(String(texte));
  return m && Number.isFinite(Number(m[1])) ? Number(m[1]) === 1 : null;
}

/** @param {number} [essai] */
async function lireMetriques(essai = 0) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée');
  const r = await fetch(`${url}/customer/v1/privileged/metrics`, { headers: { Authorization: 'Basic ' + Buffer.from('service_role:' + cle).toString('base64') }, signal: AbortSignal.timeout(essai ? 10000 : 20000) });
  if (!r.ok) throw new Error(`métriques ${r.status}`);
  return r.text();
}

/**
 * @param {{ lire?: (essai?: number) => Promise<string>, reglages?: { limite_mo: number, alerte_pct: number }, alerter?: (o: { robot: string, lien: string, detail: string, continu: boolean }) => Promise<any>, retablir?: (o: { robot: string }) => Promise<any>, pause?: number }} [o]
 */
export async function tailleBase({ lire = lireMetriques, reglages = REGLAGES, alerter, retablir, pause = 2000 } = {}) {
  const g = alerter && retablir ? null : await import('./_garde.js');
  // alerte ou fermeture ratée (base fermée) : dite, mais la place et le disque sont rendus quand même
  let ratee = false;
  const sur = (/** @type {(o: any) => Promise<any>} */ f) => (/** @type {any} */ o) => Promise.resolve().then(() => f(o)).then((r) => { if (r && r.ok === false) ratee = true; }, () => { ratee = true; });
  const ouvrir = sur(alerter || /** @type {any} */ (g).alerte), fermer = sur(retablir || /** @type {any} */ (g).retabli);
  const limite = reglages.limite_mo, lien = 'https://supabase.com/docs/guides/platform/database-size';
  let octets = null, raison = 'métrique absente', texte = '';
  for (let i = 0; i < 3 && octets === null; i++) { // un raté passager n'ouvre pas une alerte pour 24 h
    if (i) await new Promise((r) => { setTimeout(r, pause); });
    try { texte = await lire(i); octets = octetsBase(texte); raison = 'métrique absente'; } catch (e) { raison = String(/** @type {any} */ (e).message || e).slice(0, 40); }
  }
  const machine = { disque: disquesBase(texte), lecture_seule: lectureSeule(texte) };
  if (octets === null) {
    await ouvrir({ robot: NOM_ALERTE, lien, detail: `taille illisible (${raison})`, continu: true });
    return { ok: false, mo: null, limite_mo: limite, alerte: true, erreur: raison, ...machine };
  }
  const mo = Math.round(octets / 1024 / 1024), haut = mo >= limite * reglages.alerte_pct / 100;
  if (haut) await ouvrir({ robot: NOM_ALERTE, lien, detail: `${mo} Mo pris sur ${limite} permis`, continu: true });
  else await fermer({ robot: NOM_ALERTE });
  return { ok: !ratee, ...(ratee ? { erreur: 'alerte pas écrite' } : {}), mo, limite_mo: limite, alerte: haut, ...machine };
}
