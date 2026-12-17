// D472 (17/12/2026, lot 4 de l'audit « outil pro », écart B4) : trace inaltérable des écritures compta.
// Chaque écriture passée par la porte (api/_porte.js › avecVersion), année signée ou non, ajoute à qg_etat `trace:<decl>:<an>` :
// une ligne « demandée » AVANT d'écrire (qui, quand, clé, avant, après, motif), puis une ligne « écrite » ou « échouée » APRÈS.
// Ajout seulement : rien n'est jamais retiré ni changé. Chaque ligne porte son numéro, l'empreinte (SHA-256) de la ligne d'avant
// et la sienne : une ligne changée, retirée ou intercalée casse la chaîne. La nuit (api/_bilan_nuit.js) vérifie chaque chaîne et
// la compare à l'ancre de la nuit d'avant (`trace-ancre:<decl>:<an>` : nombre de lignes et dernière empreinte) : chaîne cassée,
// raccourcie ou illisible = alerte bloquante. Limites écrites : l'ancre vit dans la même base (une réécriture de la chaîne ET de
// l'ancre n'est pas vue : l'alerte se lève en remettant la chaîne d'origine depuis la sauvegarde de nuit). Deux serveurs en même
// temps : chaque ajout est conditionnel (api/_souvenirs.js › etatEcrireSi : la clé n'a pas changé depuis la lecture), sinon relu et
// recommencé, jamais une ligne perdue en silence. avant/après de plus de 2 000 caractères : gardés par leur empreinte et leur
// taille (la chaîne reste petite). Écritures pas encore passées par la porte : 1re saisie de déclaration (api/_ops_compta.js),
// 2e essai d'un chiffre connu (api/_gestion.js).
import { createHash } from 'node:crypto';

/** @param {string} decl @param {number|string} an */
export const CLE_TRACE = (decl, an) => `trace:${decl}:${an}`;
export const DEBUT = 'debut';

/** JSON aux clés triées : la base (jsonb) change l'ordre des clés, l'empreinte ne doit pas en dépendre. @param {any} v @returns {string} */
export function canonique(v) {
  if (Array.isArray(v)) return `[${v.map(canonique).join(',')}]`;
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) throw new Error('valeur non simple dans la trace');
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonique(v[k])}`).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}
const empreinte = (/** @type {any} */ x) => createHash('sha256').update(canonique(x)).digest('hex');

/** Ligne suivante de la chaîne `liste` pour `entree`. @param {any[]} liste @param {Record<string, any>} entree */
export function chainer(liste, entree) {
  const prec = liste.length ? liste[liste.length - 1].h : DEBUT;
  const sans = { ...entree, n: liste.length + 1, prec };
  return { ...sans, h: empreinte(sans) };
}

/** Vérifie la chaîne : { ok: true, n, h } ou { ok: false, n (1re ligne fausse), raison }. @param {any[]} liste */
export function verifierTrace(liste) {
  let prec = DEBUT;
  for (let i = 0; i < liste.length; i++) {
    const x = liste[i];
    if (!x || typeof x !== 'object') return { ok: false, n: i + 1, raison: 'ligne vide' };
    const { h, ...sans } = x;
    if (x.n !== i + 1) return { ok: false, n: i + 1, raison: `numéro ${x.n} au lieu de ${i + 1} (ligne retirée ou ajoutée)` };
    if (x.prec !== prec) return { ok: false, n: i + 1, raison: 'lien avec la ligne d’avant rompu' };
    if (empreinte(sans) !== h) return { ok: false, n: i + 1, raison: 'contenu changé après coup' };
    prec = h;
  }
  return { ok: true, n: liste.length, h: prec };
}

/** Valeur gardée dans la trace : telle quelle, ou { empreinte, taille } au-delà de 2 000 caractères. @param {any} v */
export function valeurTrace(v) {
  const t = canonique(v === undefined ? null : v);
  return t.length > 2000 ? { empreinte: createHash('sha256').update(t).digest('hex'), taille: t.length } : (v === undefined ? null : JSON.parse(t));
}

/** Ajoute `entree` à la chaîne `cle`. Avec `ecritSi` (vraie base) : ajout conditionnel, relu et recommencé 5 fois au plus.
 * @param {string} cle @param {Record<string, any>} entree @param {(k: string) => Promise<any>} lit @param {(k: string, v: any) => Promise<any>} ecrit
 * @param {((k: string, v: any, maj: string | null) => Promise<boolean>) | null} [ecritSi] @returns {Promise<any>} */
export async function ajouterTrace(cle, entree, lit, ecrit, ecritSi = null) {
  const { listeDe } = await import('./_etat.js');
  for (let essai = 0; essai < 5; essai++) {
    const brut = await lit(cle);
    const liste = listeDe(brut);
    const ligne = chainer(liste, entree);
    if (!ecritSi) { await ecrit(cle, [...liste, ligne]); return ligne; }
    if (await ecritSi(cle, [...liste, ligne], (brut && brut._maj) || null)) return ligne;
  }
  throw new Error('trace occupée par un autre serveur (5 essais)');
}

/** Contrôle de nuit : chaque chaîne `trace:<decl>:<an>` vérifiée et comparée à son ancre ; saine = ancre mise à jour.
 * @param {{ lit: (k: string) => Promise<any>, ecrit: (k: string, v: any) => Promise<any>, decls: string[], ans: number[], maintenant?: number }} o
 * @returns {Promise<{ decl: string, message: string, bloquant: boolean }[]>} */
export async function controlesTrace({ lit, ecrit, decls, ans, maintenant = Date.now() }) {
  const { listeDe, valeurEtat } = await import('./_etat.js');
  const out = [];
  for (const d of decls) for (const a of ans) {
    const decl = `trace ${d} ${a}`;
    try {
      const liste = listeDe(await lit(CLE_TRACE(d, a)));
      const v = verifierTrace(liste);
      if (!v.ok) { out.push({ decl, message: `trace des changements cassée à la ligne ${v.n} : ${v.raison}`, bloquant: true }); continue; }
      const ancre = valeurEtat(await lit(`trace-ancre:${d}:${a}`));
      if (ancre && Number(ancre.n) > 0) {
        const la = liste[Number(ancre.n) - 1];
        if (!la || la.h !== ancre.h) { out.push({ decl, message: `trace des changements réécrite ou raccourcie depuis la nuit du ${String(ancre.quand || '?').slice(0, 10)} (${ancre.n} lignes alors, ${liste.length} maintenant)`, bloquant: true }); continue; }
      }
      const issues = new Set(liste.filter((x) => x.ref).map((x) => x.ref));
      const seules = liste.filter((x) => x.etat === 'demandée' && !issues.has(x.id) && Date.parse(x.quand) < maintenant - 3600e3);
      if (seules.length) out.push({ decl, message: `${seules.length} changement(s) demandé(s) sans issue connue (écrit ou non ?) : à comparer au fichier (1er : ${seules[0].cle}, ${String(seules[0].quand).slice(0, 16)})`, bloquant: false });
      if (liste.length && (!ancre || Number(ancre.n) !== v.n)) {
        try { await ecrit(`trace-ancre:${d}:${a}`, { n: v.n, h: v.h, quand: new Date(maintenant).toISOString() }); }
        catch (e) { out.push({ decl, message: `ancre de la trace non gardée : ${String((e && e.message) || e).slice(0, 80)}`, bloquant: false }); }
      }
    } catch (e) {
      out.push({ decl, message: `trace des changements illisible : ${String((e && e.message) || e).slice(0, 80)}`, bloquant: true });
    }
  }
  return out;
}
