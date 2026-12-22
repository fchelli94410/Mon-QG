#!/usr/bin/env node
// Garde compta (étape 9, lot 9.1 : mesure seulement ; méthode v3 § 7.1, relecture 3 M-B). Sans IA, LECTURE SEULE.
//   node compta/garde/garde.mjs --an=2025
// Lancé par .github/workflows/compta-garde.yml (workflow_dispatch seul) avec un jeton OIDC de ce workflow sur main ; appelle
// /api/compta?op=gardecompta (api/_compta_garde.js) : version déployée, puis UN appel par préfixe (fins → robots de l'an,
// faits → types, doc, fait/<type>, jeu/<robot>, fin/<robot>, jeuactif/<robot>, fin/gel, faitsjeu/<robot> pour un robot qui est
// aussi un type de fait lu).
// Journal PUBLIC (dépôt public) : seulement des noms de la liste fermée, des entiers et des codes. Jamais une valeur, une clé,
// une empreinte, un corps de réponse ni un message d'erreur : chaque réponse repasse par le schéma fermé du serveur
// (controlerReponse) avant d'être lue ; une exception n'imprime que sa classe et son code. Pas de node:assert.
// Code de sortie 1 au moindre appel en erreur ou hors schéma.
import { pathToFileURL } from 'node:url';
import { adresse } from '../../api/_adresse.js';
import { controlerReponse, NOM_MESURE } from '../../api/_compta_garde.js';

const BASE = adresse();
const ecrire = (/** @type {string} */ l) => console.log(l);
const ent = (/** @type {any} */ x) => (Number.isInteger(x) && x >= 0 ? x : -1);
const classe = (/** @type {any} */ e) => { const n = e && e.constructor && e.constructor.name; return /^[A-Za-z]{1,40}$/.test(String(n)) ? n : 'inconnue'; };
const codeErreur = (/** @type {any} */ e) => (e && /^[A-Z][A-Z0-9_]{0,29}$/.test(String(e.code)) ? e.code : '-');

async function jeton() {
  const r = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: `bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  return (await r.json()).value;
}
/** un appel GET de l'op gardecompta : statut, taille et durée de la réponse vues du robot, corps (jamais imprimé) */
export async function appelReel(/** @type {string} */ q) {
  const autorisation = `Bearer ${await jeton()}`;
  const t0 = performance.now();
  const r = await fetch(`${BASE}/api/compta?${q}`, { headers: { Authorization: autorisation } });
  const texte = await r.text();
  const ms = Math.round(performance.now() - t0);
  let corps = null;
  try { corps = JSON.parse(texte); } catch { corps = null; }
  return { statut: r.status, octets: Buffer.byteLength(texte), ms, corps };
}

/**
 * Un passage de mesure. @param {string} an
 * @param {{ appel?: (q: string) => Promise<{ statut: number, octets: number, ms: number, corps: any }>, log?: (l: string) => void }} [o]
 * @returns {Promise<number>} code de sortie
 */
export async function passage(an, { appel = appelReel, log = ecrire } = {}) {
  if (!/^\d{4}$/.test(String(an))) { log('erreur an classe=entree code=annee'); return 1; }
  let erreurs = 0, nombre = 0;
  const suffixe = (/** @type {any} */ r) => ` http=${ent(r.statut)} octets=${ent(r.octets)} ms=${ent(r.ms)}`;
  // etiquette : « version », ou une demande de la liste fermée (noms déjà contrôlés par NOM_MESURE)
  const demander = async (/** @type {string} */ etiquette, /** @type {string} */ q) => {
    let r;
    try { r = await appel(q); } catch (e) { erreurs++; log(`erreur ${etiquette} classe=${classe(e)} code=${codeErreur(e)}`); return null; }
    if (!r || r.statut !== 200) { erreurs++; log(`erreur ${etiquette} classe=reponse code=http-${ent(r && r.statut)}`); return null; }
    try { controlerReponse(r.corps); } catch { erreurs++; log(`erreur ${etiquette} classe=reponse code=hors-schema`); return null; }
    if (r.corps.ok !== true) { erreurs++; log(`erreur ${etiquette} classe=reponse code=${r.corps.code}`); return null; }
    return r;
  };
  const mesurer = async (/** @type {string} */ quoi) => {
    const r = await demander(quoi, `op=gardecompta&mode=mesure&an=${an}&quoi=${encodeURIComponent(quoi)}`);
    if (!r) return [];
    for (const m of r.corps.mesures) {
      nombre++;
      log(`mesure ${m.nom} cles=${ent(m.cles)} octets=${ent(m.octets)} ms=${ent(m.ms)}${m.code ? ` code=${m.code}` : ''}${m.plafond ? ` plafond=${ent(m.plafond)}` : ''}`);
    }
    log(`reponse ${quoi}${suffixe(r)}`);
    return /** @type {{ nom: string }[]} */ (r.corps.mesures);
  };
  const v = await demander('version', `op=gardecompta&mode=version&an=${an}`);
  if (v) log(`version commit=${v.corps.commit ? 'present' : 'absent'}${suffixe(v)}`);
  const noms = (/** @type {{ nom: string }[]} */ l, /** @type {string} */ p) => l.map((m) => m.nom).filter((n) => NOM_MESURE.test(n) && n.startsWith(p)).map((n) => n.slice(p.length));
  const robots = noms(await mesurer('fins'), 'fin/');
  const types = noms(await mesurer('faits'), 'fait/');
  await mesurer('doc');
  for (const t of types) await mesurer(`fait/${t}`);
  for (const r of robots) { await mesurer(`jeu/${r}`); await mesurer(`fin/${r}`); await mesurer(`jeuactif/${r}`); }
  if (!robots.includes('gel')) await mesurer('fin/gel');
  for (const r of robots.filter((x) => types.includes(x))) await mesurer(`faitsjeu/${r}`);
  log(`fin mesures=${nombre} erreurs=${erreurs}`);
  return erreurs ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const an = (process.argv.slice(2).find((a) => a.startsWith('--an=')) || '').slice(5);
  passage(an).then((c) => { process.exitCode = c; }, (e) => { ecrire(`erreur garde classe=${classe(e)} code=${codeErreur(e)}`); process.exitCode = 1; });
}
