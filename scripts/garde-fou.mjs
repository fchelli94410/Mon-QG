#!/usr/bin/env node
// Garde-fou avant les limites gratuites (lot arret-sauvegarde-1, 24/12/2026) : le 21/12, rien n'arrêtait un robot et l'appli a été coupée.
//   node scripts/garde-fou.mjs debut   décide UNE fois si la sauvegarde part : refusée si elle doit dépasser son plafond du jour ou du
//                                      cycle (config/transfert.json) ; un passage à la main laisse la place des nuits qui restent
//   node scripts/garde-fou.mjs fin     écrit les octets du passage dans le NOM d'une pièce jointe GitHub (gardée 35 jours) : le total
//                                      se lit sans l'appli ni la base, et ne coûte rien
// Sans accord écrit dans GARDE_FOU, scripts/lire-base.mjs refuse tout appel. Journal public : des nombres d'octets et des phrases fixes.
import { appendFileSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const JOUR = 86_400_000, MO = 1e6;
const minuit = (/** @type {number} */ t) => Math.floor(t / JOUR) * JOUR;
const mo = (/** @type {number} */ o) => (o / MO).toFixed(1);

/** Cycle de l'offre gratuite qui contient t (jours UTC). @param {number} t @param {number} premier */
export function cycle(t, premier) {
  const d = new Date(t), m = d.getUTCMonth() - (d.getUTCDate() < premier ? 1 : 0);
  return { debut: Date.UTC(d.getUTCFullYear(), m, premier), fin: Date.UTC(d.getUTCFullYear(), m + 1, premier) };
}

/** Réglages complets, ou erreur : un plafond absent n'est jamais « pas de plafond ». @param {any} config */
export function reglages(config) {
  const s = config && config.supabase, r = s && { premier: s.premier_jour_du_cycle, ...s.sauvegarde };
  for (const k of ['premier', 'nuit_mo', 'complete_mo', 'jour_mo', 'cycle_mo']) if (!r || !(Number.isFinite(r[k]) && r[k] > 0)) throw new Error('config/transfert.json : plafond absent ou illisible');
  if (!Number.isInteger(r.premier) || r.premier > 28) throw new Error('config/transfert.json : premier jour du cycle illisible');
  return /** @type {{ premier: number, nuit_mo: number, complete_mo: number, jour_mo: number, cycle_mo: number }} */ (r);
}

/**
 * La décision, prise avant la première lecture. passages : ce que les passages déjà faits ont pris ; null = liste illisible.
 * nuit : le départ prévu, pas sa relance à la main (« Re-run », essai 2 et suivants), jugée comme un passage à la main ; comparer :
 * toutes les tables relues aussi par l'appli, donc une nuit de plus.
 * @param {{ maintenant: number, nuit: boolean, relance?: boolean, complete: boolean, comparer?: boolean, passages: { octets: number, nuit: boolean, le: number }[] | null, r: ReturnType<typeof reglages> }} o
 */
export function decider({ maintenant, nuit, relance = false, complete, comparer = false, passages, r }) {
  const prevu = ((complete ? r.complete_mo : r.nuit_mo) + (comparer ? r.nuit_mo : 0)) * MO;
  // une copie manquée est pire qu'un compte manqué : seule la nuit part sans total
  if (!passages) return { ok: nuit, prevu, raison: 'total déjà pris illisible' };
  const c = cycle(maintenant, r.premier), jour = minuit(maintenant);
  const somme = (/** @type {number} */ depuis) => passages.filter((p) => p.le >= depuis).reduce((s, p) => s + p.octets, 0);
  const place = (/** @type {number} */ j) => (new Date(j).getUTCDay() === 0 ? r.complete_mo : r.nuit_mo) * MO;
  // la nuit part vers 1 h 41 UTC, parfois avec des heures de retard ; à midi, celle qui n'est pas venue ne viendra plus
  const nuitDue = !nuit && !relance && maintenant - jour < JOUR / 2 && !passages.some((p) => p.nuit && p.le >= jour) ? place(jour) : 0;
  let nuits = 0;
  if (!nuit) for (let j = jour + JOUR; j < c.fin; j += JOUR) nuits += place(j);
  const duJour = somme(jour), duCycle = somme(c.debut), bilan = { prevu, duJour, duCycle };
  if (duCycle + prevu + nuitDue + nuits > r.cycle_mo * MO) return { ok: false, ...bilan, raison: 'plafond du cycle' };
  if (!nuit && duJour + prevu + nuitDue > r.jour_mo * MO) return { ok: false, ...bilan, raison: 'plafond du jour' };
  return { ok: true, ...bilan, raison: '' };
}

/** Passages comptés, lus dans les noms ; seuls ceux de main de ce dépôt valent (une copie du dépôt peut choisir ses noms). @param {any[]} liste */
export function passagesDe(liste) {
  const vus = new Map();
  for (const a of liste) {
    const m = /^transfert-supabase-(\d{1,12})-(nuit|main)-\d+$/.exec(String(a.name)), w = a.workflow_run, le = Date.parse(a.created_at);
    if (m && w && w.head_branch === 'main' && w.repository_id && w.head_repository_id === w.repository_id && Number.isFinite(le)) vus.set(a.id, { octets: Number(m[1]), nuit: m[2] === 'nuit', le });
  }
  return [...vus.values()];
}

/** Toutes les pièces jointes (GitHub ne promet pas leur ordre) ; null après 3 essais. @param {any} env */
export async function lirePassages(env) {
  for (let essai = 1; essai <= 3; essai++) {
    try {
      const l = [];
      for (let page = 1; ; page++) {
        const r = await fetch(`${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/actions/artifacts?per_page=100&page=${page}`, { headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) });
        const j = await r.json();
        if (!r.ok || !Array.isArray(j.artifacts) || !Number.isInteger(j.total_count)) throw new Error('liste illisible');
        l.push(...j.artifacts);
        if (page * 100 >= j.total_count) return passagesDe(l);
        if (!j.artifacts.length || page >= 200) throw new Error('liste incomplète');
      }
    } catch { if (essai < 3) await new Promise((ok) => setTimeout(ok, 1000 * Number(env.LIRE_PAUSE ?? 10))); }
  }
  return null;
}

/** Octets écrits par scripts/lire-base.mjs, une ligne par réponse ; null si vide ou si une ligne est abîmée : jamais 0 en silence. @param {string} texte */
export function totalOctets(texte) {
  if (!texte.trim()) return null;
  let t = 0;
  for (const l of texte.split('\n').filter(Boolean)) { const n = / (\d+)$/.exec(l); if (!n) return null; t += Number(n[1]); }
  return t;
}

const erreur = (/** @type {string} */ m) => { console.log(`::error::${m}`); return 1; };

/** @param {any} env @param {number} [maintenant] */
async function debut(env, maintenant = Date.now()) {
  let r; try { r = reglages(JSON.parse(readFileSync(new URL('../config/transfert.json', import.meta.url), 'utf8'))); } catch { return erreur('garde-fou : config/transfert.json absent ou sans plafond, sauvegarde refusée'); }
  const prevue = env.GITHUB_EVENT_NAME === 'schedule', relance = prevue && Number(env.GITHUB_RUN_ATTEMPT) > 1, nuit = prevue && !relance, comparer = env.COMPARER === 'true';
  const d = decider({ maintenant, nuit, relance, complete: env.COMPLETE === 'true', comparer, passages: await lirePassages(env), r });
  if ('duJour' in d) console.log(`transfert Supabase : ${mo(d.duJour || 0)} Mo pris ce jour sur ${r.jour_mo}, ${mo(d.duCycle || 0)} Mo ce cycle sur ${r.cycle_mo} ; ce passage : ${mo(d.prevu)} Mo prévus`);
  if (!d.ok) return erreur(`garde-fou : sauvegarde refusée avant de lire quoi que ce soit (${d.raison}, config/transfert.json)`);
  if (d.raison) console.log(`::warning::garde-fou : ${d.raison} ; la sauvegarde de nuit part quand même`);
  writeFileSync(env.GARDE_FOU, JSON.stringify({ ok: true, prevu: d.prevu, nuit: prevue, parAppli: comparer ? r.nuit_mo * MO : 0 }));
  return 0;
}

/** @param {any} env */
function fin(env) {
  if (!existsSync(env.GARDE_FOU)) { console.log('garde-fou : pas d’accord au début, rien de lu, rien à compter'); return 0; }
  const { prevu, nuit, parAppli } = JSON.parse(readFileSync(env.GARDE_FOU, 'utf8')), texte = existsSync(env.OCTETS) ? readFileSync(env.OCTETS, 'utf8') : '';
  if (env.COPIE === 'skipped' && !texte.trim()) { console.log('garde-fou : arrêté avant la copie, rien de lu, rien à compter'); return 0; }
  // ce que l'appli lit à la place du robot (voie « mon-qg », « comparer ») ne se mesure pas d'ici ; un compte abîmé non plus : taille prévue
  const compte = totalOctets(texte), lu = env.VOIE === 'mon-qg' ? prevu : compte === null ? null : compte + parAppli, octets = lu ?? prevu;
  appendFileSync(env.GITHUB_OUTPUT, `nom=transfert-supabase-${octets}-${nuit ? 'nuit' : 'main'}-${env.GITHUB_RUN_ATTEMPT || 1}\n`);
  console.log(`transfert Supabase de ce passage : ${mo(octets)} Mo${env.VOIE === 'mon-qg' ? ' (taille prévue : non mesurée par cette voie)' : ''} pour ${mo(prevu)} prévus`);
  if (lu === null) return erreur('garde-fou : compte des octets illisible, taille prévue retenue');
  return octets > prevu ? erreur('garde-fou : la sauvegarde a pris plus que sa taille prévue (config/transfert.json) ; la copie est gardée') : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const quoi = process.argv[2];
  process.exitCode = quoi === 'debut' ? await debut(process.env, process.env.MAINTENANT ? Number(process.env.MAINTENANT) * 1000 : undefined) : quoi === 'fin' ? fin(process.env) : erreur('garde-fou : ordre inconnu');
}
