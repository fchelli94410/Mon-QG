#!/usr/bin/env node
// Essai d'allègement de la base (lot mails-controle-1, 23/12/2026), dans la base JETABLE du robot de sauvegarde : jamais la vraie.
// 1. restaure mémoire et discussions de la copie complète et les compare ligne à ligne ; 2. liste les mails d'Outlook (lecture seule, par
// Mon QG) ; 3. classe les vieux mails : présent, à part (corbeille…), absent, non vérifié, forme inconnue ; 4. retire, ICI seulement, le
// texte des vieux mails présents, par la fonction même de la vraie base (lot mails-texte-1), et mesure la place. Journal public : des nombres, des tailles, le nom de l'étape ; jamais un texte reçu.
// Usage : node scripts/essai-allegement.mjs <dossier de la copie en clair>   (connexion par PGHOST, PGPORT, PGUSER, PGDATABASE)
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { regleTexte } from '../api/_mails_texte.js';
import { blocsFonctions } from '../api/_schema.js';

const ID_FIXE = /^AAkA[A-Za-z0-9_=-]{20,}$/;
const ICI = fileURLToPath(new URL('..', import.meta.url));
const INDEX = ['qg_memoire_pkey', 'qg_memoire_quand', 'qg_memoire_source', 'qg_memoire_fiche', 'qg_memoire_parent', 'qg_memoire_tsv', 'qg_memoire_trgm'];
const mo = (/** @type {any} */ n) => (Number(n) / 1e6).toFixed(1) + ' Mo';
const texteSql = (/** @type {string} */ s) => `'${s.replace(/'/g, "''")}'`;

/** Commandes SQL dans la base d'essai ; un échec ne dit que l'étape et le code Postgres. @param {string} etape @param {string} entree */
export function sql(etape, entree, env = process.env) {
  const e = { ...env };
  for (const k of ['PGHOSTADDR', 'PGSERVICE', 'PGSERVICEFILE', 'DATABASE_URL']) delete e[k];
  if (!/^(localhost|127\.0\.0\.1|\/[^,]+)$/.test(e.PGHOST || '')) throw new Error('refusé : la base d’essai doit être sur cette machine');
  try {
    // sans calcul en parallèle : la mémoire partagée du conteneur est petite
    return execFileSync('psql', ['-X', '-q', '-tA', '-F', ' ', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate', '-v', 'SHOW_CONTEXT=never'],
      { input: `set client_min_messages = error; set max_parallel_maintenance_workers = 0; set max_parallel_workers_per_gather = 0; set maintenance_work_mem = '512MB'; set timezone = 'UTC';\n${entree}`, env: e, encoding: 'utf8', maxBuffer: 2 ** 28, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch (x) {
    const code = /ERROR:\s+([0-9A-Z]{5})\b/.exec(String(/** @type {any} */ (x).stderr || ''));
    throw new Error(`base d’essai : étape « ${etape} » ratée${code ? ' (' + code[1] + ')' : ''}`);
  }
}

// Gardes : le moindre écart arrête l'essai avant toute annonce
/** @param {string} t @param {number} lues @param {number} base @param {number} inconnues @param {number} autres */
export function comparer(t, lues, base, inconnues, autres) {
  if (!(lues > 0) || lues !== base || inconnues || autres) throw new Error(`${t} : copie ${lues} lignes, base ${base}, colonnes inconnues ${inconnues}, lignes différentes ${autres} : ÉCHEC`);
}
export function verifierIndex() {
  const la = sql('index relus', "select indexname from pg_indexes where tablename = 'qg_memoire' order by 1").split('\n');
  if (la.length !== INDEX.length || !INDEX.every((i) => la.includes(i))) throw new Error('index différents de la vraie base');
}
/** @param {Record<string, number>} n @param {number} total */
export function sommeJuste(n, total) { if (Object.values(n).reduce((a, b) => a + b, 0) !== total) throw new Error('la somme des classes ne fait pas le nombre de vieux mails'); }
/** @param {string} avant @param {string} apres */
export function memeTemoin(avant, apres) { if (avant !== apres) throw new Error('une ligne qui devait être gardée a changé'); }

/** @param {string} dossier @param {(t: string) => void} dire */
export function restaurer(dossier, dire) {
  if (sql('contrôle', "select to_regclass('public.qg_memoire') is null") !== 't') throw new Error('refusé : la base d’essai contient déjà une mémoire');
  // journal du serveur d'essai (GitHub l'affiche en fin de passage) : plus aucune requête ni valeur dedans
  sql('journal coupé', "alter system set log_min_messages = 'panic';\nalter system set log_min_error_statement = 'panic';\nselect pg_reload_conf();\nselect pg_sleep(1);");
  sql('tables', `\\i ${join(ICI, 'docs/schema-memoire-vraie.sql')}`);
  for (const [t, cols] of [['qg_memoire', 'id,source,titre,texte,personnes,quand,lien,meta,maj,fiche_id,lien_score,refs'], ['qg_discussions', 'id,titre,resume,faits,echanges,sujets,debut,maj,origine']]) {
    const f = resolve(dossier, t + '.jsonl');
    if (!existsSync(f) || f.includes("'")) throw new Error(`${t} : absente de la copie`);
    const [lues, base, inconnues, autres] = sql(`${t} restaurée`, `create temp table s (j jsonb);
\\copy s (j) from '${f}' with (format csv, quote e'\\x01', delimiter e'\\x02')
insert into ${t} (${cols}) select ${cols.split(',').map((c) => 'r.' + c).join(', ')} from s, jsonb_populate_record(null::${t}, s.j) r;
analyze ${t}; create index on s ((j->>'id')); analyze s;
select (select count(*) from s), (select count(*) from ${t}),
  (select count(distinct k) from s, jsonb_object_keys(s.j) k where k <> all (string_to_array('${cols}', ','))),
  (select count(*) from s left join ${t} t on t.id = s.j->>'id' where t.id is null or to_jsonb(t) - 'tsv' is distinct from to_jsonb(jsonb_populate_record(null::${t}, s.j)) - 'tsv');`).split(' ').map(Number);
    comparer(t, lues, base, inconnues, autres);
    dire(`${t} : ${lues} lignes restaurées, identiques à la copie`);
  }
  sql('index', `\\i ${join(ICI, 'docs/index-memoire-vraie.sql')}`);
  verifierIndex();
}

/** Tailles après réécriture complète (table neuve, sans place perdue). @param {string} nom @param {(t: string) => void} dire */
export function mesurer(nom, dire) {
  const t0 = Date.now();
  sql('réécriture', 'drop index qg_memoire_tsv;\nvacuum full qg_memoire;\ncreate index qg_memoire_tsv on public.qg_memoire using gin (tsv);\nanalyze qg_memoire;');
  const [table, index, tsv, total] = sql('tailles', "select pg_table_size('qg_memoire'), pg_indexes_size('qg_memoire'), pg_relation_size('qg_memoire_tsv'), pg_total_relation_size('qg_memoire')").split(' ').map(Number);
  dire(`taille ${nom} : ${mo(total)} (lignes et textes ${mo(table)}, index ${mo(index)} dont recherche ${mo(tsv)}) ; réécriture ${Math.round((Date.now() - t0) / 1000)} s`);
  return { table, index, tsv, total };
}

/** Demande à Mon QG (scripts/lire-qg.sh, avec ses reprises). @param {Record<string, string>} q @returns {Promise<any>} */
let recus = 0; // octets reçus de Mon QG (Vercel), pas de Supabase
const monQg = (q) => new Promise((ok, rate) => {
  const a = ['scripts/lire-qg.sh', '--delai', '60', '--budget', '420', '--exiger-ok', '--data-urlencode', 'op=garde', '--data-urlencode', 'quoi=mails-controle'];
  for (const [k, v] of Object.entries(q)) a.push('--data-urlencode', `${k}=${v}`);
  execFile('bash', a, { cwd: ICI, encoding: 'utf8', maxBuffer: 2 ** 26 }, (e, sortie, err) => {
    if (err) console.error(err.trim()); // phrases fixes de lire-qg.sh, faites pour le journal public
    recus += Buffer.byteLength(sortie);
    if (e) return rate(new Error(`Mon QG : « ${q.etape} » sans réponse valable`));
    try { ok(JSON.parse(sortie)); } catch { rate(new Error(`Mon QG : « ${q.etape} » illisible`)); }
  });
});

/** Tous les mails d'Outlook : identifiant → vrai s'il est dans un dossier ordinaire. @param {(q: any) => Promise<any>} demander @param {(t: string) => void} dire */
export async function listerOutlook(demander, dire) {
  const lireSurs = async () => { const d = await demander({ etape: 'dossiers' }); if (!Array.isArray(d.surs) || !d.surs.length) throw new Error('dossiers illisibles'); return new Set(d.surs); };
  const surs = await lireSurs();
  /** @type {Map<string, string[]>} */ const vus = new Map();
  let suite = '', compte = 0, lus = 0, pages = 0;
  const noter = (/** @type {any} */ p) => {
    if (!Array.isArray(p.mails)) throw new Error('page illisible');
    for (const [id, d] of p.mails) {
      if (!ID_FIXE.test(id) || typeof d !== 'string') throw new Error('identifiant de mail illisible');
      lus++; vus.set(id, [...(vus.get(id) || []), d]);
    }
  };
  do {
    if (++pages > 500) throw new Error('Outlook : trop de pages');
    const p = await demander({ etape: 'page', ...(suite ? { suite } : {}) });
    noter(p);
    if (!suite) { if (!Number.isInteger(p.compte)) throw new Error('compte des mails illisible'); compte = p.compte; }
    suite = p.suite || '';
  } while (suite);
  const fin = await demander({ etape: 'page' }); // compte et mails les plus récents relus à la fin
  noter(fin);
  if (!Number.isInteger(fin.compte)) throw new Error('compte des mails illisible');
  const attendu = Math.max(compte, fin.compte);
  dire(`Outlook : ${vus.size} mails différents lus (${lus} lignes, ${pages} pages), ${compte} annoncés au début, ${fin.compte} à la fin`);
  if (!attendu || vus.size < attendu * 0.99) throw new Error('contrôle incomplet : moins de 99 % des mails d’Outlook lus');
  // dossiers relus à la fin : sûr = sûr les deux fois ; mail vu dans deux dossiers : la corbeille gagne
  const apres = await lireSurs(), sur = new Set([...surs].filter((d) => apres.has(d)));
  return { sur, mails: new Map([...vus].map(([id, l]) => [id, l.every((d) => sur.has(d))])) };
}

/** Classe les vieux mails de la base d'essai. @param {{ sur: Set<string>, mails: Map<string, boolean> }} o @param {string} limite @param {(q: any) => Promise<any>} demander @param {(t: string) => void} dire */
export async function classer(o, limite, demander, dire) {
  sql('mails d’Outlook rangés', `create table outlook (id text primary key, sur boolean not null);\ncopy outlook from stdin with (delimiter ' ');\n${[...o.mails].map(([id, s]) => `${id} ${s ? 't' : 'f'}`).join('\n')}\n\\.\n`);
  sql('classement', `create table vieux as select m.id, m.source, case when m.id !~ '^mail:AAkA[A-Za-z0-9_=-]{20,}$' then 'forme inconnue' when o.id is null then 'absent' when o.sur then 'present' else 'a part' end as etat
  from qg_memoire m left join outlook o on 'mail:' || o.id = m.id where m.source in ('mail_recu', 'mail_envoye') and m.quand < ${texteSql(limite)}::timestamptz; alter table vieux add primary key (id);`);
  const absents = sql('absents', "select substr(id, 6) from vieux where etat = 'absent' order by id").split('\n').filter(Boolean);
  dire(`vieux mails pas dans la liste d’Outlook : ${absents.length}, redemandés un par un`);
  /** @type {[string, string][]} */ const etats = [];
  const lots = Array.from({ length: Math.ceil(absents.length / 20) }, (_, i) => absents.slice(i * 20, i * 20 + 20));
  for (const l of lots) { // un seul lot à la fois : Outlook refuse trop de demandes ensemble
    const r = await demander({ etape: 'verifier', ids: l.join(',') });
    if (!Array.isArray(r.etats) || r.etats.length !== l.length) throw new Error('vérification illisible');
    l.forEach((id, i) => etats.push([id, r.etats[i] === 0 ? 'absent' : r.etats[i] === null ? 'non verifie' : o.sur.has(r.etats[i]) ? 'present' : 'a part']));
  }
  if (etats.length) sql('vérifiés', `create temp table v (id text, etat text);\ncopy v from stdin with (delimiter '|');\n${etats.map((x) => x.join('|')).join('\n')}\n\\.\nupdate vieux set etat = v.etat from v where vieux.id = 'mail:' || v.id;`);
  const total = Number(sql('total', `select count(*) from qg_memoire where source in ('mail_recu', 'mail_envoye') and quand < ${texteSql(limite)}::timestamptz`));
  const n = Object.fromEntries(sql('classes', "select replace(etat, ' ', '_'), count(*) from vieux group by 1").split('\n').filter(Boolean).map((l) => { const [k, v] = l.split(' '); return [k, Number(v)]; }));
  sommeJuste(n, total);
  dire(`vieux mails : ${total} ; présents dans Outlook ${n.present || 0} ; corbeille, indésirables ou à part ${n.a_part || 0} ; absents d’Outlook ${n.absent || 0} ; non vérifiés ${n.non_verifie || 0} ; forme inconnue ${n.forme_inconnue || 0}`);
  return { total, ...n };
}

/** Appelle la fonction de la vraie base (docs/fonctions-memoire.sql › qg_alleger_mails) sur la base d'essai, par paquets de 100. @param {string[]} ids @param {{ limite: string, envoyesDepuis: string }} r @param {boolean} ecrire */
export function alleger(ids, r, ecrire) {
  const n = /** @type {Record<string, number>} */ ({ trouves: 0, gardes: 0, retires: 0, caracteres: 0 });
  const l = sql('retrait', `create temp table donnes (n serial, id text); create temp table faits (r jsonb);
copy donnes (id) from stdin;
${ids.join('\n')}
\\.
do $$ declare p int; r jsonb; begin
for p in 0..(select max(n) / 100 from donnes) loop
  select public.qg_alleger_mails(array(select id from donnes where n / 100 = p), ${texteSql(r.limite)}, ${texteSql(r.envoyesDepuis)}, ${ecrire}) into r;
  insert into faits values (r); end loop; end $$;
select ${Object.keys(n).map((k) => `sum((r->>'${k}')::bigint)`).join(', ')} from faits;`).split(' ').map(Number);
  Object.keys(n).forEach((k, i) => { n[k] = l[i]; });
  return n;
}

/** Appelle qg_effacer_mails (docs/fonctions-memoire.sql) sur la base d'essai, par paquets de 100. @param {string[]} ids @param {{ cites: string[], titres: string[] }} c @param {{ limite: string, envoyesDepuis: string }} r @param {boolean} ecrire */
export function effacer(ids, c, r, ecrire) {
  const k = ['trouves', 'lies', 'envoyes', 'sans_marque', 'attente', 'cites', 'jumelles', 'effaces'], j = (/** @type {string[]} */ l) => `array(select jsonb_array_elements_text(${texteSql(JSON.stringify(l))}::jsonb))`;
  const l = sql('effacement', `create temp table donnes (n serial, id text); create temp table faits (r jsonb);
copy donnes (id) from stdin;
${ids.join('\n')}
\\.
create temp table citations as select ${j(c.cites)} as cites, ${j(c.titres)} as titres;
do $$ declare p int; r jsonb; begin
for p in 0..(select max(n) / 100 from donnes) loop
  select public.qg_effacer_mails(array(select id from donnes where n / 100 = p), (select cites from citations), (select titres from citations), ${texteSql(r.limite)}, ${texteSql(r.envoyesDepuis)}, ${ecrire}) into r;
  insert into faits values (r); end loop; end $$;
select ${k.map((x) => `sum((r->>'${x}')::bigint)`).join(', ')} from faits;`).split(' ').map(Number);
  return /** @type {Record<string, number>} */ (Object.fromEntries(k.map((x, i) => [x, l[i]])));
}
/** Remet dans la base d'essai les lignes effacées, depuis la copie : preuve du retour en arrière. @param {string} dossier */
export function remettre(dossier) {
  const cols = 'id,source,titre,texte,personnes,quand,lien,meta,maj,fiche_id,lien_score,refs';
  return sql('remise', `create temp table s (j jsonb);
\\copy s (j) from '${resolve(dossier, 'qg_memoire.jsonl')}' with (format csv, quote e'\\x01', delimiter e'\\x02')
insert into qg_memoire (${cols}) select ${cols.split(',').map((c) => 'r.' + c).join(', ')} from s, jsonb_populate_record(null::qg_memoire, s.j) r where not exists (select 1 from qg_memoire m where m.id = r.id);
select (select count(*) from s) - (select count(*) from qg_memoire), (select count(*) from s join efface e on e.id = s.j->>'id' left join qg_memoire m on m.id = e.id where m.id is null or to_jsonb(m) - 'tsv' is distinct from to_jsonb(jsonb_populate_record(null::qg_memoire, s.j)) - 'tsv');`);
}
/** Essai de l'effacement, après celui du retrait du texte. @param {string} dossier @param {string[]} presents @param {any} r @param {{ cites: string[], titres: string[] }} citations @param {(t: string) => void} dire @param {string} [fonction] */
export function essaiEffacement(dossier, presents, r, citations, dire, fonction = blocsFonctions(readFileSync(join(ICI, 'docs/fonctions-memoire.sql'), 'utf8')).qg_effacer_mails) {
  sql('fonction', fonction + ';');
  const compte = effacer(presents, citations, r, false), lignes = Number(sql('lignes', 'select count(*) from qg_memoire'));
  sql('avant effacement', "create table avant as select id, md5(m::text) as h, coalesce(meta->>'texte_retire', '') = 'true' as marque from qg_memoire m; alter table avant add primary key (id);");
  const fait = effacer(presents, citations, r, true), reste = effacer(presents, citations, r, false);
  const [encore, changees, fautives] = sql('contrôle', `create table efface as select a.id from avant a left join qg_memoire m using (id) where m.id is null; alter table efface add primary key (id);
select (select count(*) from qg_memoire), (select count(*) from qg_memoire m left join avant a using (id) where a.h is distinct from md5(m::text)), (select count(*) from efface left join vieux v using (id) where v.etat is distinct from 'present');`).split(' ').map(Number);
  if (fait.effaces !== compte.effaces || reste.effaces !== 0 || encore !== lignes - fait.effaces || changees || fautives) throw new Error('l’effacement n’a pas fait ce qui était compté');
  dire(`copies effacées : ${fait.effaces} ; gardées parmi les vieux mails présents : liées ${fait.lies}, envoyées ${fait.envoyes}, sans marque ${fait.sans_marque}, citées ${fait.cites}, jumelles d’une copie liée ${fait.jumelles}, attente ouverte ${fait.attente}`);
  dire(`lignes : ${lignes} avant, ${encore} après ; toutes les lignes gardées sont identiques`);
  const taille = mesurer('sans les vieilles copies', dire);
  if (remettre(dossier) !== '0 0') throw new Error('remise des lignes effacées ratée');
  // règle recontrôlée sans la fonction, sur les lignes d'origine : rien d'effacé qui devait rester
  const tort = sql('règle', `create temp table c as select jsonb_array_elements_text(${texteSql(JSON.stringify(citations.cites))}::jsonb) as x;
select count(*) from efface e join qg_memoire m using (id) join avant a using (id) where not a.marque or m.fiche_id is not null or m.source not in ('mail_recu', 'mail_envoye') or m.quand is null or m.quand >= ${texteSql(r.limite)}
  or (m.source = 'mail_envoye' and m.quand >= ${texteSql(r.envoyesDepuis)}) or substr(m.id, 6) in (select x from c) or m.meta->>'conv' in (select x from c);`);
  if (tort !== '0') throw new Error('l’effacement a pris des lignes à garder');
  dire(`retour en arrière essayé : lignes effacées remises depuis la copie, identiques, dont ${sql('masquées', "select count(*) from efface join qg_memoire m using (id) where m::text like '%••••%'")} avec un passage masqué (••••)`);
  return { fait, taille };
}

/** @param {string} dossier @param {{ demander?: (q: any) => Promise<any>, dire?: (t: string) => void, maintenant?: number, citations?: { cites: string[], titres: string[] } | null }} [o] citations : essai de l'effacement aussi */
export async function essai(dossier, { citations = null, demander = monQg, dire = (/** @type {string} */ t) => console.log(t), maintenant = Date.now() } = {}) {
  const r = regleTexte(maintenant), { limite } = r;
  restaurer(dossier, dire);
  sql('fonction', blocsFonctions(readFileSync(join(ICI, 'docs/fonctions-memoire.sql'), 'utf8')).qg_alleger_mails + ';');
  dire(`Postgres d’essai ${sql('version', 'show server_version').split(' ')[0]} ; vieux = avant le ${limite} ; mails envoyés gardés depuis le ${r.envoyesDepuis}`);
  const o = await listerOutlook(demander, dire), c = await classer(o, limite, demander, dire);
  const presents = sql('présents', "select substr(id, 6) from vieux where etat = 'present' order by id").split('\n').filter(Boolean);
  if (!presents.length) throw new Error('aucun vieux mail présent dans Outlook');
  dire(`vieux mails présents dont le texte est en partie masqué dans la copie (•••• : ne reviendrait pas tel quel) : ${sql('masqués', "select count(*) from qg_memoire m join vieux v using (id) where v.etat = 'present' and m.texte like '%••••%'")}`);
  // témoin : tout ce qui n'est pas un vieux mail présent, ou qui est un envoyé gardé, doit rester identique ; sujet, personnes, date et lien aussi pour les autres
  const temoin = () => sql('témoin', `select count(*), md5(string_agg(md5(case when v.id is null or (m.source = 'mail_envoye' and m.quand >= ${texteSql(r.envoyesDepuis)}) then m::text
    else (to_jsonb(m) - 'texte' - 'tsv' - 'meta')::text || (m.meta - 'texte_retire' - 'garder_texte')::text end), '' order by m.id)) from qg_memoire m left join vieux v on v.id = m.id and v.etat = 'present'`);
  const t0 = temoin(), avant = mesurer('avant retrait', dire);
  const compte = alleger(presents, r, false), fait = alleger(presents, r, true), reste = alleger(presents, r, false);
  if (compte.trouves !== presents.length || compte.retires !== fait.retires || reste.retires !== 0) throw new Error('le retrait n’a pas fait ce qui était compté');
  memeTemoin(t0, temoin());
  dire(`texte retiré : ${fait.retires} mails, ${fait.caracteres} caractères ; déjà sans texte : ${fait.trouves - fait.gardes - fait.retires} ; mails envoyés gardés entiers : ${fait.gardes}`);
  dire('lignes à garder (récents, absents, corbeille, envoyés gardés, documents…) : identiques après le retrait');
  dire(`taille juste après le retrait, avant réécriture de la table : ${mo(sql('taille gonflée', "select pg_total_relation_size('qg_memoire')"))}`);
  const rien = mesurer('sans le texte', dire);
  dire(`gain : ${mo(avant.total - rien.total)}. Dans la vraie base, place rendue seulement après réécriture de la table.`);
  if (recus) dire(`octets reçus de Mon QG pour le contrôle (par Vercel, aucun de Supabase) : ${mo(recus)}`);
  const efface = citations ? essaiEffacement(dossier, presents, r, citations, dire) : null;
  return { classes: c, avant, rien, fait, presents, regle: r, efface };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error('usage : essai-allegement.mjs <dossier de la copie>'); process.exit(2); }
  essai(process.argv[2]).catch((e) => { console.error('ESSAI RATÉ : ' + (e && e.message)); process.exit(1); });
}
