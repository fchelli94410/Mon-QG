#!/usr/bin/env node
// La nuit, la sauvegarde ne relit dans qg_etat que les lignes nouvelles ou changées (lot sauvegarde-nouveau-1, 24/12/2026) : cette
// table faisait 29,9 des 30,8 Mo lus chaque nuit chez Supabase, pour un dixième de lignes changées. La copie reste entière.
//   ETAT=<dossier> node scripts/copie-nouveau.mjs <fichier .jsonl à écrire>   rend { lues, total, masquees } ; écrit ETAT/etat.bin
//   1. état de la nuit d'avant : pièce jointe GitHub « etat-nuit » de main, chiffrée (dépôt public ; clé rendue par le relais)
//   2. liste de toutes les clés de la base, avec leur date « maj » et leur numéro d'écriture (xmin, changé par toute écriture)
//   3. lignes changées depuis le début du passage d'avant, moins une heure ; masquées par api/_garde.js, comme toujours
//   4. une ligne reprise de l'état doit avoir la même date ET le même numéro que dans la liste
// Au moindre doute, et le dimanche (COMPLET=true) : lecture entière, comparée à l'état. L'état ne garde que des lignes masquées.
// Journal public : des nombres et des phrases fixes, jamais une clé, un texte de la base ni un message d'erreur de lecture.
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { gunzipSync, gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageSauvegarde, PAGE } from '../api/_garde.js';
import { lireRelus, reglageRelus } from '../api/_secret_relu.js';
import { demander, UN_ESSAI } from './lire-base.mjs';

const TABLE = 'qg_etat', JOUR = 86_400_000, HEURE = 3_600_000, AGE_MAX = 8 * JOUR;
const FAMILLES = ['cache-robot', 'jeu', 'fait', 'listefichiers', 'piece_lue', 'texte-piece', 'texte-ocr', 'ecran', 'reglages'];
// un de ces fichiers change : les lignes gardées ont été masquées avec d'autres règles, tout est relu
const REGLES = ['api/_garde.js', 'api/_secret.js', 'api/_secret_relu.js', 'config/secrets-relus.json', 'api/_reglages_copie.js', 'config/prives.json', 'scripts/copie-nouveau.mjs', 'scripts/lire-base.mjs', 'supabase/functions/sauvegarde/relais.js'];

/** @typedef {{ maj: string, xmin: string | null, ligne: any, cases: any[] }} Fiche ligne masquée ; null = ligne écartée (clé de jeton) */
/** @typedef {{ empreinte: string, complet: number, debut: number, lignes: Map<string, Fiche> }} Etat */
class Doute extends Error {}
const dire = (/** @type {string} */ t) => console.error(t);

const contenu = (/** @type {string} */ f) => { try { return readFileSync(new URL('../' + f, import.meta.url)); } catch { return 'absent'; } }; // un fichier absent ne fait pas échouer la copie
export const empreinteRegles = (regles = REGLES) => { const h = createHash('sha256'); for (const f of regles) h.update(contenu(f)).update('\0'); return h.digest('hex'); };

/** @param {Etat} e @param {string} cle 64 signes hexadécimaux */
export function chiffrer(e, cle) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', Buffer.from(cle, 'hex'), iv);
  const texte = [JSON.stringify({ v: 1, empreinte: e.empreinte, complet: e.complet, debut: e.debut, n: e.lignes.size }), ...[...e.lignes].map(([k, f]) => JSON.stringify([k, f.maj, f.xmin, f.ligne, f.cases]))].join('\n');
  const corps = Buffer.concat([c.update(gzipSync(texte)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corps]);
}
/** Lève si la pièce est fabriquée, abîmée ou d'une autre clé. @param {Buffer} b @param {string} cle @returns {Etat} */
export function dechiffrer(b, cle) {
  const d = createDecipheriv('aes-256-gcm', Buffer.from(cle, 'hex'), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  const [tete, ...l] = gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()])).toString('utf8').split('\n');
  const t = JSON.parse(tete), lignes = new Map(l.map((x) => { const [k, maj, xmin, ligne, cases] = JSON.parse(x); return [k, { maj, xmin, ligne, cases }]; }));
  if (t.v !== 1 || lignes.size !== t.n || !Number.isFinite(t.complet) || !Number.isFinite(t.debut)) throw new Error('état incomplet');
  return { empreinte: t.empreinte, complet: t.complet, debut: t.debut, lignes };
}

/** Dernière pièce jointe « etat-nuit » faite par main de ce dépôt ; null = aucune ou GitHub muet après 3 essais. @param {any} env @returns {Promise<Buffer | null>} */
export async function telecharger(env) {
  const entetes = { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json' };
  for (let essai = 1; essai <= 3; essai++) {
    try {
      const r = await fetch(`${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/actions/artifacts?name=etat-nuit&per_page=100`, { headers: entetes, signal: AbortSignal.timeout(20_000) });
      const j = await r.json();
      if (!r.ok || !Array.isArray(j.artifacts)) throw new Error('liste illisible');
      const a = j.artifacts.filter((/** @type {any} */ x) => x.name === 'etat-nuit' && !x.expired && x.workflow_run?.head_branch === 'main' && x.workflow_run.repository_id && x.workflow_run.head_repository_id === x.workflow_run.repository_id)
        .sort((/** @type {any} */ x, /** @type {any} */ y) => Date.parse(y.created_at) - Date.parse(x.created_at))[0];
      if (!a) return null;
      const z = await fetch(a.archive_download_url, { headers: entetes, signal: AbortSignal.timeout(120_000) });
      if (!z.ok) throw new Error('pièce illisible');
      const d = mkdtempSync(join(tmpdir(), 'etat-'));
      try {
        writeFileSync(join(d, 'z.zip'), Buffer.from(await z.arrayBuffer()));
        const u = spawnSync('unzip', ['-p', join(d, 'z.zip'), 'etat.bin'], { maxBuffer: 1 << 29 });
        if (u.status !== 0 || !u.stdout.length) throw new Error('pièce illisible');
        return u.stdout;
      } finally { rmSync(d, { recursive: true, force: true }); }
    } catch { if (essai < 3) await new Promise((ok) => setTimeout(ok, 1000 * Number(env.LIRE_PAUSE ?? 10))); }
  }
  return null;
}

/** Une ligne de la base, masquée par la règle de la sauvegarde. @param {any} brute @param {string | null} xmin @param {() => Promise<any>} relus @returns {Promise<Fiche>} */
async function fiche(brute, xmin, relus) {
  const p = await pageSauvegarde(TABLE, '', async () => [brute], null, relus);
  return { maj: brute.maj, xmin, ligne: p.lignes[0] ?? null, cases: p.cases };
}

/** Toutes les pages d'une demande. @param {typeof demander} dem @param {Record<string, string>} q */
async function pages(dem, q) {
  const l = [];
  let total = 0;
  for (let apres = '', p = 0; ; p++) {
    if (p > 500) throw new Error('plus de 500 pages');
    const j = await dem({ ...q, table: TABLE, ...(apres ? { apres } : {}) });
    if (!Array.isArray(j.lignes) || (!apres && !Number.isInteger(j.total))) throw new Error('page sans lignes ou sans total');
    if (!apres) total = j.total;
    l.push(...j.lignes);
    if (j.lignes.length < PAGE) return { lignes: l, total };
    apres = j.lignes[j.lignes.length - 1].cle;
  }
}

/** Toutes les clés ; plus courte que le total de la base : lignes effacées pendant la lecture, ou liste tronquée ; le total recompté tranche.
 * @param {typeof demander} dem */
async function lister(dem) {
  const v = await pages(dem, { quoi: 'cles' });
  if (!v.total || !v.lignes.length) throw new Doute('liste des clés vide');
  if (v.lignes.length < v.total && v.lignes.length < (await dem({ quoi: 'compte', table: TABLE })).total) throw new Doute('liste des clés incomplète');
  return v;
}

/** Copie refaite avec l'état et les seules lignes changées ; lève un Doute si une seule ligne n'est pas sûre.
 * @param {typeof demander} dem @param {Etat} etat @param {Map<string, { maj: string, xmin: string | null }>} liste @param {() => Promise<any>} relus */
async function parDifferences(dem, etat, liste, relus) {
  /** @type {Map<string, Fiche>} */ const relues = new Map(), lignes = new Map();
  for (const b of (await pages(dem, { quoi: 'page', depuis: new Date(etat.debut - HEURE).toISOString() })).lignes) relues.set(b.cle, await fiche(b, liste.get(b.cle)?.xmin ?? null, relus));
  const absentes = [];
  for (const [k, l] of liste) {
    const r = relues.get(k), e = etat.lignes.get(k);
    if (r && Date.parse(r.maj) >= Date.parse(l.maj)) lignes.set(k, r);
    else if (r) throw new Doute('date qui recule');
    else if (e && e.maj === l.maj && e.xmin === l.xmin) lignes.set(k, e);
    else absentes.push(k);
  }
  // écrites pendant la lecture, après la liste
  for (const [k, r] of relues) if (!lignes.has(k)) lignes.set(k, r);
  if (absentes.length) {
    const encore = new Set((await lister(dem)).lignes.map((x) => x.cle));
    if (absentes.some((k) => encore.has(k))) throw new Doute('ligne changée sans date récente');
  }
  return { lignes, relues: relues.size };
}

/** @param {any} env @param {{ dem?: typeof demander, prendre?: typeof telecharger, maintenant?: number, liste?: string | null }} [o] liste : empreinte des textes relus (essais) */
export async function copier(env, { dem = (q, plus = {}) => demander(q, { ...env, ...plus }), prendre = telecharger, maintenant = Date.now(), liste: relue = reglageRelus() } = {}) {
  const complet = env.COMPLET === 'true', empreinte = empreinteRegles();
  /** @type {string | null} */ let cle = null;
  /** @type {Etat | null} */ let etat = null;
  /** @type {{ lignes: any[], total: number } | null} */ let vue = null;
  let raison = '';
  /** @type {Promise<any> | null} */ let liste1 = null;
  const relus = () => (liste1 ??= lireRelus((q) => dem(/** @type {any} */ (q), UN_ESSAI), { empreinte: relue })); // une fois, seulement si une ligne lue a une case
  try { cle = (await dem({ quoi: 'cle-etat' })).cle; if (!/^[0-9a-f]{64}$/.test(String(cle))) cle = null; } catch { /* ancien relais : lecture entière */ }
  if (!cle) raison = 'relais sans clé d’état';
  else {
    const b = await prendre(env);
    try { etat = b && dechiffrer(b, cle); } catch { raison = 'état illisible'; }
    if (etat && etat.empreinte !== empreinte) { etat = null; raison = 'règles de copie changées'; }
    else if (etat && !(maintenant - etat.complet < AGE_MAX && etat.debut <= maintenant)) { etat = null; raison = 'dernière lecture entière trop ancienne'; }
    else if (!etat) raison ||= 'aucun état gardé';
    try { vue = await lister(dem); } catch (e) { raison = e instanceof Doute ? e.message : 'liste des clés refusée'; }
  }
  const liste = new Map((vue?.lignes || []).map((x) => [String(x.cle), { maj: String(x.maj), xmin: x.xmin === undefined ? null : String(x.xmin) }]));
  if (vue?.lignes.length && vue.lignes[0].xmin === undefined) dire('::warning::qg_etat : numéro d’écriture refusé par la base ; une correction à la main sans date ne sera vue que le dimanche');

  /** @type {Map<string, Fiche> | null} */ let lignes = null;
  let total = 0, lues = 0;
  if (!complet && etat && vue) {
    try {
      const d = await parDifferences(dem, etat, liste, relus);
      ({ lignes } = d); total = vue.total; lues = lignes.size;
      dire(`qg_etat : ${d.relues} lignes nouvelles ou changées relues, ${lues - d.relues} reprises de la nuit d’avant`);
    } catch (e) { raison = e instanceof Doute ? e.message : 'différences illisibles'; }
  }
  const entiere = !lignes;
  if (!lignes) {
    if (!complet) dire(`::warning::qg_etat : lecture entière (${raison})`);
    const p = await pages(dem, { quoi: 'page' });
    if (!p.total) throw new Error('0 ligne dans la base');
    lignes = new Map(); total = p.total; lues = p.lignes.length;
    for (const b of p.lignes) lignes.set(b.cle, await fiche(b, liste.get(b.cle)?.xmin ?? null, relus));
    if (etat) comparer(etat, lignes);
  }
  const cases = [...lignes.values()].flatMap((f) => f.cases), relues = cases.filter((c) => c.relue).length;
  return { lignes, lues, total, cases, relues, masquees: cases.length - relues, cle: vue ? cle : null, etat: { empreinte, complet: entiere ? maintenant : /** @type {Etat} */ (etat).complet, debut: maintenant, lignes } };
}

/** Lecture entière contre état : une ligne autre à date égale a été changée sans le dire. @param {Etat} etat @param {Map<string, Fiche>} lignes */
function comparer(etat, lignes) {
  /** @type {Record<string, number>} */ const n = {};
  let vues = 0;
  for (const [k, f] of lignes) {
    const e = etat.lignes.get(k);
    if (!e || e.maj !== f.maj) continue;
    vues++;
    if (JSON.stringify(e.ligne) === JSON.stringify(f.ligne)) continue;
    const fam = FAMILLES.find((x) => k.startsWith(x + ':')) || 'autre';
    n[fam] = (n[fam] || 0) + 1;
  }
  const l = Object.entries(n);
  dire(`${l.length ? '::warning::' : ''}qg_etat : ${vues} lignes de même date comparées à l’état gardé, ${l.length ? 'changées sans date : ' + l.map(([f, x]) => `${f} ${x}`).join(', ') : 'toutes égales'}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const r = await copier(process.env), fiches = [...r.lignes.values()], { cases, relues } = r;
    writeFileSync(process.argv[2], fiches.filter((f) => f.ligne).map((f) => JSON.stringify(f.ligne) + '\n').join(''));
    if (process.env.CASES && cases.length) appendFileSync(process.env.CASES, cases.map((c) => JSON.stringify(c) + '\n').join(''));
    if (r.cle && process.env.ETAT) {
      try { mkdirSync(process.env.ETAT, { recursive: true }); writeFileSync(join(process.env.ETAT, 'etat.bin'), chiffrer(r.etat, r.cle)); } catch { dire('::warning::qg_etat : état pas gardé, lecture entière la nuit prochaine'); }
    }
    if (relues) dire(`${TABLE} : ${relues} case(s) déjà relue(s), sans secret : pas comptées`);
    process.stdout.write(JSON.stringify({ lues: r.lues, total: r.total, masquees: r.masquees }) + '\n');
  } catch { dire('qg_etat : copie en échec (détail non montré : journal public)'); process.exitCode = 1; }
}
