#!/usr/bin/env node
// Lot forme-journaux-1 (action 77, 24/12/2026) : la fiche « forme » des journaux rangés, à relancer quand leur code change.
//   node scripts/forme-journaux.mjs                                   la fiche, et les codes du code absents de la liste (ou l'inverse)
//   node scripts/forme-journaux.mjs --requete 2025                    la requête à lancer en lecture seule : elle ne rend que des champs,
//                                                                     des types, des nombres et des valeurs de la liste fermée
//   node scripts/forme-journaux.mjs --formes <résultat.json>          la fiche avec ces formes réelles, champs inconnus en tête
//   node scripts/forme-journaux.mjs --valeur <fichier.json> --forme <lmnp|fec-lmnp|societe> --entite <LMNP|…> --an <année> [--calcul <identifiant>]
//                                                                     ce qui empêche de valider un journal rangé ; jamais « valide » ici : « à jour » ne se vérifie qu'avec la base
// Les codes comparés sont ceux du message du robot (LMNP et FEC) ; un code neuf de société bloque, mais il n'est dit que par --formes ou --valeur.
// Aucune base ni service appelés ; rien n'est écrit : la fiche sort à l'écran. Aucun montant, nom, compte ni texte libre.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { CLE, LISTE, attenduDe, controlerListe, dire, jugerForme } from '../compta/preuves/forme-journaux.js';
import { ARRETS, RAISONS } from '../compta/preuves/journal-message.js';

const CLES = /** @type {Record<string, string[]>} */ ({ lmnp: ['.erreur', '.raisons[].code', '.journal.raisons[].code'], 'fec-lmnp': ['.erreur', '.comparaison.raisons[].code'] });
const parTexte = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** codes que le code peut dire (journal-message.js) et que la liste ne juge pas ; codes jugés que le code ne dit plus @param {any} liste @param {{ ARRETS: readonly string[], RAISONS: readonly string[] }} code */
export function ecartsDeCodes(liste, code) {
  const juges = new Set(Object.entries(CLES).flatMap(([n, cs]) => cs.flatMap((c) => Object.keys(liste.journaux[n].exigences[c].valeurs)))), dits = new Set([...code.ARRETS, ...code.RAISONS]);
  return { absents: [...dits].filter((x) => !juges.has(x)).sort(parTexte), disparus: [...juges].filter((x) => !dits.has(x)).sort(parTexte) };
}

const sql = (/** @type {any} */ x) => `'${String(typeof x === 'string' ? x : JSON.stringify(x)).replace(/'/g, "''")}'`;
/** noms de champs connus qui n'ont pas la forme ordinaire (majuscule, parenthèse) : les seuls dits quand même */
const clesHors = (/** @type {any} */ f) => [...new Set([...f.donnees, ...Object.keys(f.exigences)].flatMap((c) => c.replace(/\[\]/g, '').split('.').slice(1)))].filter((k) => k !== '*' && !new RegExp(CLE).test(k)).sort(parTexte);
const SOCIETES = Object.keys(createRequire(import.meta.url)('../config/journal-entites.json').entites).map((k) => k.toLowerCase());
/** requête en lecture seule qui rend la forme des journaux rangés d'un exercice ; sociétés réglées seulement : le jeu « journal-banque » n'en est pas une
 * @param {any} liste @param {number} an @param {string[]} [societes] */
export function requete(liste, an, societes = SOCIETES) {
  if (!Number.isInteger(an) || an < 2000 || an > 2100) throw new Error('année illisible');
  if (!societes.length || !societes.every((x) => /^[a-z0-9]+$/.test(x))) throw new Error('société illisible');
  const reglages = Object.fromEntries(Object.entries(liste.journaux).map(([n, f]) => [n, { dico: /** @type {any} */ (f).dictionnaires, cles: clesHors(f), fermes: Object.fromEntries(Object.entries(/** @type {any} */ (f).exigences).filter(([, r]) => /** @type {any} */ (r).valeurs).map(([c, r]) => [c, Object.keys(/** @type {any} */ (r).valeurs)])) }]));
  return `with recursive r as (select ${sql(reglages)}::jsonb j),
s as (select 'lmnp' forme, valeur v from qg_etat where cle = 'base-journal-lmnp:${an}'
 union all select 'fec-lmnp', valeur from qg_etat where cle = 'base-fec-comptes:${an}'
 union all select 'societe', q.valeur from (select distinct on (split_part(cle, ':', 2)) valeur ->> 'jeu' jeu from qg_etat where cle >= 'fin:journal-' and cle < 'fin:journal.' and split_part(cle, ':', 2) in (${societes.map((x) => `'journal-${x}'`).join(', ')}) and split_part(cle, ':', 3) = '${an}' order by split_part(cle, ':', 2), cle desc) f join qg_etat q on q.cle = f.jeu),
w as (select forme, ''::text champ, v from s
 union all select w.forme, w.champ || x.k, x.v from w cross join r cross join lateral (
  select '.' || case when r.j -> w.forme -> 'dico' ? w.champ then '*' when e.key ~ ${sql(CLE)} or r.j -> w.forme -> 'cles' ? e.key then e.key else '?' end k, e.value v from jsonb_each(case when jsonb_typeof(w.v) = 'object' then w.v else '{}'::jsonb end) e
  union all select '[]', a from jsonb_array_elements(case when jsonb_typeof(w.v) = 'array' then w.v else '[]'::jsonb end) a) x),
u as (select forme, champ, jsonb_typeof(w.v) type, case when r.j -> forme -> 'fermes' ? champ then case when r.j -> forme -> 'fermes' -> champ ? coalesce(w.v #>> '{}', 'null') then coalesce(w.v #>> '{}', 'null') else 'hors liste' end end valeur from w cross join r where champ <> '')
select forme, champ, string_agg(distinct type, ',') type, sum(n)::int nombre, string_agg(distinct valeur || ':' || n, ',') valeurs from (select forme, champ, type, valeur, count(*) n from u group by 1, 2, 3, 4) g group by 1, 2 order by 1, 2`;
}

/** résultat de la requête → par forme, champs rangés @param {any} lignes @param {any} liste */
export function lireRequete(lignes, liste) {
  if (!Array.isArray(lignes) || !lignes.length || !lignes.every((x) => x && Object.hasOwn(liste.journaux, x.forme) && typeof x.champ === 'string')) throw new Error('résultat de la requête illisible');
  const /** @type {Record<string, any[]>} */ out = {};
  for (const x of lignes) {
    const f = liste.journaux[x.forme], hors = clesHors(f), dite = (/** @type {string} */ k) => { const n = k.replace(/(\[\])+$/, ''); return new RegExp(CLE).test(n) || hors.includes(n) ? k : `?${k.slice(n.length)}`; }, champ = x.champ.split('.').slice(1).reduce((/** @type {string} */ c, /** @type {string} */ k) => `${c}.${f.dictionnaires.includes(c) ? '*' : dite(k)}`, '');
    const valeurs = typeof x.valeurs === 'string' ? Object.fromEntries(x.valeurs.split(',').map((/** @type {string} */ v) => { const i = v.lastIndexOf(':'); return [v.slice(0, i), Number(v.slice(i + 1))]; })) : undefined;
    (out[x.forme] ||= []).push({ champ, connu: f.donnees.includes(champ) || Object.hasOwn(f.exigences, champ), types: String(x.type || '?').split(','), nombre: Number(x.nombre) || 0, ...(valeurs ? { valeurs } : {}) });
  }
  for (const l of Object.values(out)) l.sort((a, b) => parTexte(a.champ, b.champ));
  return out;
}

const NOMS = /** @type {Record<string, string>} */ ({ lmnp: 'Journal LMNP (base-journal-lmnp)', 'fec-lmnp': 'Comparaison LMNP au FEC du cabinet (base-fec-comptes)', societe: 'Journal d\'une société (journal-<entité>)' });
/** la fiche en texte @param {any} liste @param {Record<string, any[]> | null} reelles @param {{ ARRETS: readonly string[], RAISONS: readonly string[] }} code */
export function fiche(liste, reelles, code) {
  const e = ecartsDeCodes(liste, code), t = [`# Forme des journaux rangés : ce qu'il faut pour valider (${liste.version})`, '', 'Règle fermée : champ exigé absent, valeur hors de la liste ou champ inconnu = bloque. « * » = un compte, un tiers ou un texte.',
    `Codes dits par le code et pas jugés : ${e.absents.join(', ') || 'aucun'}. Codes jugés que le code ne dit plus : ${e.disparus.join(', ') || 'aucun'}.`];
  for (const [nom, f] of Object.entries(/** @type {Record<string, any>} */ (liste.journaux))) {
    const vus = reelles && reelles[nom], par = new Map((vus || []).map((x) => [x.champ, x])), inconnus = (vus || []).filter((x) => !x.connu);
    t.push('', `## ${NOMS[nom] || nom}`, '');
    if (vus) t.push(`Champs rangés inconnus de la liste (bloquent) : ${inconnus.length || 'aucun'}`, ...inconnus.map((x) => `- \`${x.champ}\` (${x.types.join(', ')})`), '');
    t.push('| Champ | Exigé pour valider | Valeurs qui bloquent | Rangé aujourd\'hui | Raison |', '|---|---|---|---|---|');
    for (const [c, r] of Object.entries(/** @type {Record<string, any>} */ (f.exigences))) {
      const x = par.get(c), v = x && x.valeurs ? Object.entries(x.valeurs).map(([k, n]) => `${k} (${n})`).join(', ') : x ? `${x.types.join(', ')} (${x.nombre})` : vus ? 'absent' : '';
      t.push(`| \`${c}\` | ${dire(r)} | ${r.valeurs ? Object.entries(r.valeurs).filter(([, b]) => b === 'B').map(([k]) => k).join(', ') : ''} | ${v} | ${[r.permanent ? `bloque aujourd'hui tout journal, faute d'un code qui reçoive la preuve${Array.isArray(r.permanent) ? ` : ${r.permanent.join(', ')}` : ''}` : '', r.pourquoi || ''].filter(Boolean).join(' ; ')} |`);
    }
    t.push('', `Données, sans effet seules (${f.donnees.length}) : ${f.donnees.map((/** @type {string} */ c) => `\`${c}\``).join(' ')}`);
  }
  return `${t.join('\n')}\n`;
}

function principal(/** @type {string[]} */ args) {
  const apres = (/** @type {string} */ o) => { const i = args.indexOf(o); return i < 0 ? null : args[i + 1] || ''; }, json = (/** @type {string} */ f) => JSON.parse(readFileSync(f, 'utf8'));
  const e = controlerListe(LISTE);
  if (e.length) throw new Error(e.join(' ; '));
  const r = apres('--requete'), formes = apres('--formes'), valeur = apres('--valeur');
  if (r !== null) return requete(LISTE, Number(r));
  if (valeur !== null) {
    const an = Number(apres('--an')), v = json(valeur), j = jugerForme(v, String(apres('--forme')), { ...attenduDe(String(apres('--entite')), an, json(new URL('../config/journal-entites.json', import.meta.url).pathname)), calcul: apres('--calcul') });
    return JSON.stringify(j, null, 1);
  }
  return fiche(LISTE, formes !== null ? lireRequete(json(formes), LISTE) : null, { ARRETS, RAISONS });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(principal(process.argv.slice(2))); } catch (x) { console.error(`forme-journaux : ${x instanceof Error ? x.message : x}`); process.exitCode = 1; }
}
