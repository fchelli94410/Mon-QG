// Garde de l'appli (04/12, bonnes pratiques 6.5 et 6.3) : sauvegarde de la base et alerte quand un robot échoue.
// Appelé seulement par les robots GitHub (jeton signé, vérifié dans home.js par vientDeGithub), op=garde.
//  - quoi=sauvegarde : une page (1 000 lignes, par clé croissante) d'une table du cœur ; le robot `sauvegarde` les met bout à
//    bout et garde le fichier 90 jours dans GitHub (gratuit). Aucun secret n'en sort (jetons retirés, textes masqués).
//  - quoi=compte : total recompté ; quoi=signaler : tâche unique mise à jour (secret trouvé, longues chaînes à vérifier).
//  - quoi=alerte : un robot a échoué (ou l'appli ne répond plus après une mise en ligne) → une tâche du jour pour
//    l’utilisateur, une seule par robot et par jour, avec le lien du passage raté, + une ligne de journal ; et une ligne du journal
//    technique (TAC2). Relecture G3 (08/12/2026) : la panne reste une tâche visible tant que l'écran MES4 n'existe pas.
import { DEMANDES, SOCIETES_TENUES } from './_config.js';
import { dernierRecoursDe } from './_papiers_demandes.js'; // 07/12 (2e relecture F-e)
// 21/12/2026 (action 73 du plan) : + journal de banque compta (relevés AVANT lignes : clé étrangère), en ajout seul, copié tel quel
export const TABLES_SAUVEGARDE = ['qg_taches', 'qg_relances', 'qg_questions', 'qg_dossiers', 'qg_historique', 'qg_mails_suivis', 'qg_etat', 'qg_pieces', 'compta_releves', 'compta_lignes']; // 05/12 : + fiches des pièces (choix de Franck dedans)
// Journal de banque : copie EXACTE (un libellé masqué = une ligne de banque fausse à la restauration) ; un secret probable y est
// seulement compté et décrit (« cases », sans valeur), comme ailleurs ; l'artefact de la sauvegarde est chiffré (verrouiller.sh).
export const COPIE_EXACTE = new Set(['compta_releves', 'compta_lignes']);
export const PAGE = 1000;
// 07/12 (CON2) : règles des secrets dans api/_secret.js (partagées avec l'export complet, scripts/export-compta.mjs)
import { nomSecret, sansSecrets, masquerObjet, masquerTexte, secretsProbables, MASQUE } from './_secret.js'; // sansSecrets : gardé pour les appelants
import { motifsCase, aucune } from './_secret_relu.js';
import { copierEtat, reglageExact } from './_reglages_copie.js';
export { sansSecrets, reglageExact };
// qg_etat : une ligne dont la clé parle d'un jeton est retirée entière.
export const ligneGardee = (table, l) => !(table === 'qg_etat' && nomSecret(String(l.cle || '')));

// 07/12 (2e relecture CON2) : la sauvegarde lit par CLÉ croissante (cle pour qg_etat, id sinon ; « > dernier lu »), comme
// l'export : une ligne ajoutée ou retirée pendant la lecture ne décale rien. Chaque page dit combien de lignes la base a
// rendues (lues, avant le retrait des lignes de jeton) et, à la 1re page, le total compté par la base (Prefer: count=exact).
// Décision de Franck (2e relecture) : masquerObjet aussi ici (un mot de passe n'a pas sa place dans la base ; le texte masqué
// est perdu à la restauration, c'est accepté) ; « masquees » = cases de texte masquées dans la page (le robot les compte par
// table, les écrit dans restauration.txt et fait une tâche « secret trouvé dans <table>, à retirer »).
export const cleDe = (/** @type {string} */ table) => (table === 'qg_etat' ? 'cle' : table === 'compta_releves' ? 'empreinte' : 'id');
/** Nombre de textes changés par le masquage (avant → après), noms de champs secrets non comptés. @param {any} a @param {any} b @returns {number} */
export function casesMasquees(a, b, profondeur = 0) {
  if (typeof a === 'string') return a !== b ? 1 : 0;
  if (!a || typeof a !== 'object' || !b || typeof b !== 'object' || profondeur > 12) return 0;
  if (Array.isArray(a)) return a.reduce((s, x, i) => s + casesMasquees(x, b[i], profondeur + 1), 0);
  return Object.entries(a).reduce((s, [k, x]) => s + (nomSecret(k) ? 0 : k in b ? casesMasquees(x, b[k], profondeur + 1) : 1), 0);
}
/**
 * C120 (14/12) : cases d'une ligne qui contiennent un secret PROBABLE (api/_secret.js › secretsProbables : valeur après un
 * séparateur ou le mot-clé, forme de jeton, code chiffré, n° de carte) → [{ champ, motif }], JAMAIS la valeur. Relecture : champ =
 * la COLONNE (1er niveau, nom fixé par la base) + chemin générique (« meta.*[1] ») : un nom de clé venu des données (ex. une
 * adresse) n'en sort jamais ; « [masqué] » à la place de « •••• ». Noms de champs secrets (retirés entiers) non comptés.
 * Une phrase qui PARLE de mots de passe reste masquée mais n'est plus comptée.
 * Lot secrets-justes-1 : avec `relus`, une case dont tout est déjà relu sort marquée « relue » (hors du compte) ; sans, règle d'avant.
 * @param {any} v @param {string} [chemin] @param {number} [profondeur] @param {any} [relus] liste de api/_secret_relu.js
 * @returns {{ champ: string, motif: string, relue?: true }[]}
 */
export function casesSecretes(v, chemin = '', profondeur = 0, relus = null) {
  if (typeof v === 'string' && relus) {
    const m = motifsCase(v, relus), vue = !m.comptes.length;
    return vue && !m.relus.length ? [] : [{ champ: chemin || '(texte)', motif: (vue ? m.relus : m.comptes).join(', '), ...(vue ? { relue: /** @type {true} */ (true) } : {}) }];
  }
  if (typeof v === 'string') { const m = secretsProbables(v); return m.length ? [{ champ: chemin || '(texte)', motif: m.join(', ') }] : []; }
  if (!v || typeof v !== 'object' || profondeur > 12) return [];
  const sous = (/** @type {string} */ k) => (chemin ? chemin + '.*' : sansMasque(k));
  if (Array.isArray(v)) return v.flatMap((x, i) => casesSecretes(x, `${chemin || '(liste)'}[${i}]`, profondeur + 1, relus));
  return Object.entries(v).flatMap(([k, x]) => nomSecret(k) ? [] : [
    ...secretsProbables(k).length ? [{ champ: sous(k) + ' (nom)', motif: secretsProbables(k).join(', ') }] : [],
    ...casesSecretes(x, sous(k), profondeur + 1, relus)
  ]);
}
// C120 : sauvegarde.yml (partagé avec la compta) ne lit que « masquees » ; le détail des cases est donc gardé par le serveur dans
// qg_etat (clé ci-dessous, une par nuit, date de Paris, 300 cases au plus, jamais de valeur) et relu par signaler pour le Journal
export const CLE_CASES = 'garde:secrets-sauvegarde';
/** texte masqué, « •••• » écrit « [masqué] » (relecture F4) @param {any} x */
const sansMasque = (x) => masquerTexte(String(x ?? '')).texte.split(MASQUE).join('[masqué]');
const jourParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
/** raz : début d'un passage (1re page de qg_taches) → la liste repart de zéro (relecture F3).
 * @param {{ table: string, id: string, champ: string, motif: string }[]} cases @param {any} base @param {string} [quand] @param {boolean} [raz] */
export async function noterCases(cases, base, quand = jourParis(), raz = false) {
  if (!base || (!cases.length && !raz)) return;
  const v = raz ? null : (await base.etats(CLE_CASES).catch(() => ({})))[''];
  const avant = v && v.date === quand && Array.isArray(v.cases) ? v.cases : [];
  await base.etatEcrire(CLE_CASES, { date: quand, cases: [...avant, ...cases].slice(0, 300) });
}
async function baseProd() {
  const { coeurActif } = await import('./_coeur/robots.js');
  return coeurActif() ? (await import('./_coeur/index.js')).coeur({ qui: 'garde' }).base : null;
}
/** @param {string} table @param {string} [apres] @param {Function} [lire] @param {any} [base] base où garder les cases (production : le cœur ; tests : fournie)
 * @param {() => Promise<any>} [relus] liste des textes relus, demandée seulement si une case compte */
export async function pageSauvegarde(table, apres = '', lire = lireSupabase, base = undefined, relus = async () => aucune()) {
  if (!TABLES_SAUVEGARDE.includes(table)) throw new Error('table inconnue : ' + table);
  let lignes = await lire(table, 0, PAGE, '*', String(apres || ''));
  const pleine = lignes.length >= PAGE, total = /** @type {any} */ (lignes).total ?? null;
  // compta_releves : clé (empreinte, version_lecteur), lue par empreinte > dernier : une page pleine ne finit jamais au milieu d'une
  // empreinte (le groupe de la fin est relu en entier à la page suivante), sinon des versions seraient sautées
  if (table === 'compta_releves' && pleine) {
    const der = lignes[lignes.length - 1].empreinte;
    lignes = lignes.filter((/** @type {any} */ l) => l.empreinte !== der);
    if (!lignes.length) throw new Error('compta_releves : page entière de la même empreinte, sauvegarde impossible sans perte');
  }
  // C120 : tout reste masqué comme avant (masquees_toutes) ; seules les cases au secret probable comptent pour l'alerte (masquees)
  // et sont décrites dans « cases » : { table, id, champ, motif }, sans la valeur, pour savoir quoi retirer de la base
  let toutes = 0, exacts = 0;
  /** @type {{ table: string, id: string, champ: string, motif: string, relue?: true }[]} */
  let cases = [];
  /** @type {{ id: string, l: any }[]} */
  const douteuses = [];
  const juger = (/** @type {any} */ r) => douteuses.flatMap(({ id, l }) => casesSecretes(l, '', 0, r).map((c) => ({ table, id, ...c })));
  const gardees = lignes.filter((/** @type {any} */ l) => ligneGardee(table, l)).map((/** @type {any} */ l) => {
    // copie exacte (journal de banque, ajout seul) : rien n'est masqué ni « à retirer » (relecture A-0 M-A), seulement compté à part
    if (COPIE_EXACTE.has(table)) { exacts += casesSecretes(l).length; return l; }
    const m = table === 'qg_etat' ? copierEtat(l) : masquerObjet(l); // réglage privé relu : valeur gardée telle quelle
    const n = casesMasquees(l, m);
    toutes += n;
    if (!n) return m; // rien de masqué : rien à compter (relecture évitée)
    const id = sansMasque(l[cleDe(table)]);
    douteuses.push({ id, l });
    return m;
  });
  cases = juger(aucune());
  if (cases.length) { const r = await relus(); if (r.lignes.size) cases = juger(r); }
  const comptees = cases.filter((c) => !c.relue);
  const raz = table === TABLES_SAUVEGARDE[0] && !apres;
  if (comptees.length || raz) { // une panne ici ne casse jamais la sauvegarde
    const b = base !== undefined ? base : lire === lireSupabase ? await baseProd().catch(() => null) : null;
    await noterCases(comptees, b, undefined, raz).catch((e) => console.warn('sauvegarde cases', e && e.message));
  }
  return { table, apres: apres || null, lignes: gardees, lues: lignes.length, dernier: lignes.length ? lignes[lignes.length - 1][cleDe(table)] : null, total: apres ? null : total, masquees: comptees.length, relues: cases.length - comptees.length, masquees_toutes: toutes, cases, ...(COPIE_EXACTE.has(table) ? { secrets_copie_exacte: exacts } : {}), fin: !pleine };
}
/** Total recompté (fin de lecture : lignes lues < total du début mais ≥ total de la fin = accepté, raison écrite). @param {string} table */
export async function compteTable(table, lire = lireSupabase) {
  if (!TABLES_SAUVEGARDE.includes(table) && !TABLES_EXPORT[table]) throw new Error('table inconnue : ' + table);
  const l = await lire(table, 0, 1, cleDe(table), '');
  return { table, total: /** @type {any} */ (l).total ?? null };
}

// C120 : signaler met en tête du détail « table:champ (motif) ; » (cases gardées par pageSauvegarde), puis le « table (N) ; » du robot ; le titre cite les cases
// (une fois chacune) et ne garde « table (N) » que pour une table sans case décrite (case non gardée)
const RE_CASE = /^([a-z_]+):\S.*\(.+\)$/;
/** @param {string} d @returns {string[]} */
export function lieuxSecrets(d) {
  const items = [...new Set(String(d).replace(/[\s;]+$/, '').split(/\s*;\s*/).filter(Boolean))];
  const decrites = new Set(items.map((x) => RE_CASE.exec(x)?.[1]).filter(Boolean));
  return items.filter((x) => RE_CASE.test(x) || !decrites.has((/^([a-z_]+) \(\d+\)$/.exec(x) || [])[1]));
}
// 07/12 (2e relecture CON2) : tâche unique, mise à jour à chaque nuit (titre, détail, date ; rouverte si elle était faite)
const SIGNAUX = /** @type {Record<string, (d: string) => { titre: string, detail: string }>} */ ({
  'secret-sauvegarde': (d) => ({ titre: `Texte sensible trouvé dans ${lieuxSecrets(d).join(', ') || 'la base'}, à retirer`.slice(0, 120), detail: `Sauvegarde de nuit : ${d}. Le texte a été masqué dans la sauvegarde ; retire-le de la base (un mot de passe va dans un gestionnaire de mots de passe).` }),
  'longues-chaines': (d) => ({ titre: 'Export complet : longues chaînes à vérifier (secret possible)', detail: `Export de nuit : ${d}. Rien n'est bloqué ; regarde si ce sont des secrets (LISEZ-MOI de l'export).` })
});
/** @param {{ sujet?: string | null, detail?: string | null }} o @param {{ k?: any, quand?: string, noterJournal?: Function }} [deps] */
export async function signaler({ sujet, detail }, deps = {}) {
  const f = SIGNAUX[String(sujet)];
  if (!f) throw new Error('sujet inconnu : ' + sujet);
  const quand = deps.quand || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  let k = deps.k;
  if (!k) { const { coeurActif } = await import('./_coeur/robots.js'); if (!coeurActif()) return { ok: false, erreur: 'cœur inactif' }; k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); }
  const t = f(masquerObjet(String(detail || '').slice(0, 1000)));
  // C120 : cases gardées cette nuit par pageSauvegarde → titre « table:champ (motif) » et détail (une case par ligne, lignes
  // concernées) pour le Journal Notion et le journal technique SEULEMENT ; la réponse au robot (journal GitHub public) garde le
  // titre sans champs (relecture M1)
  let prive = t;
  if (sujet === 'secret-sauvegarde') {
    const v = (await Promise.resolve(k.base.etats ? k.base.etats(CLE_CASES) : {}).catch(() => ({})))?.[''];
    const cs = v && v.date === quand && Array.isArray(v.cases) ? v.cases : [];
    if (cs.length) {
      const lieux = [...new Set(cs.map((c) => `${c.table}:${c.champ} (${c.motif})`))], lignes = [...new Set(cs.map((c) => `${c.table} ${c.id}`))];
      const tt = f(masquerObjet([...lieux, String(detail || '')].join(' ; ').slice(0, 1000)));
      prive = { titre: tt.titre, detail: masquerObjet(`Cases à retirer de la base :\n${lieux.join('\n')}\nLignes concernées :\n${lignes.join('\n')}\n${t.detail}`.slice(0, 4000)) };
    }
  }
  // C110 (13/12, ligne directrice « Franck fait le moins possible ») : plus de tâche dans la liste de l'utilisateur ; le signal va
  // au journal technique ET au Journal Mon QG (« ⚠ … »), que Claude lit à chaque réveil (mon_journal) et traite lui-même.
  // relecture C110 : le Journal d'abord, chaque écriture à part ; si les deux échouent, ok: false (le robot le voit)
  const noterJournal = deps.noterJournal || (await import('./_coeur/guichetProd.js')).noterJournal;
  const journal = await noterJournal({ type: 'Activité', titre: `⚠ Pour Claude : ${prive.titre}`.slice(0, 140), resume: prive.detail }).then((x) => x !== null && x !== false, (e) => { console.warn('signaler journal', e && e.message); return false; });
  const technique = await (await import('./_coeur/technique.js')).noterTechnique(k.base, { titre: prive.titre, detail: prive.detail, date: quand, source_id: `signal:${sujet}`, par: 'garde' }).then(() => true, (e) => { console.warn('signaler technique', e && e.message); return false; });
  return { ok: journal || technique, action: 'journal', journal, technique, ...t };
}

// 07/12 (CON2) : tables lues seulement pour l'export complet (pas restaurées par scripts/restaurer-sauvegarde.sh) ;
// petites pages (textes longs : réponse sous la limite de Vercel), colonne de recherche tsv laissée de côté,
// et tout ce qui ressemble à un secret masqué jusque dans les textes (masquerObjet). Lu par CLÉ croissante (id > dernier lu),
// pas par position : une ligne ajoutée ou retirée pendant la lecture ne décale rien ; total compté à la 1re page.
export const TABLES_EXPORT = /** @type {Record<string, { select: string, page: number }>} */ ({
  // 08/12 (n° 14) : à 50 lignes par page, 133 048 lignes (lu dans le journal) = environ 2 661 appels (calculé) ; l'essai 48039853355
  // a été coupé par des « connexion réinitialisée » en série (cause non lue). 200 lignes par page, réponse coupée à OCTETS (limite
  // des réponses Vercel 4,5 Mo, vercel.com/docs/functions/limitations) :
  // les lignes en trop sont relues à la page suivante (dernier = dernière ligne rendue).
  qg_memoire: { select: 'id,source,titre,personnes,texte,quand,lien,meta,refs,fiche_id,lien_score,maj', page: 200 },
  qg_discussions: { select: '*', page: 25 }
});
export const OCTETS_EXPORT = 3_000_000;
export async function pageExport(table, apres = '', lire = lireSupabase) {
  const t = TABLES_EXPORT[table];
  if (!t) throw new Error('table inconnue : ' + table);
  const lignes = await lire(table, 0, t.page, t.select, String(apres || ''));
  const gardees = [];
  let taille = 0;
  for (const l of lignes) {
    const m = masquerObjet(l), n = Buffer.byteLength(JSON.stringify(m));
    if (gardees.length && taille + n > OCTETS_EXPORT) break; // toujours au moins une ligne
    gardees.push(m); taille += n;
  }
  return { table, apres: apres || null, lignes: gardees, lues: gardees.length, dernier: gardees.length ? lignes[gardees.length - 1].id : null /* id brut, jamais masqué */, total: apres ? null : /** @type {any} */ (lignes).total ?? null, fin: lignes.length < t.page && gardees.length === lignes.length };
}

// apres (texte, '' = depuis le début) : lecture par clé (id > apres, ordre des id) ; absent : par position (Range).
// total : compté par la base (count=exact), seulement à la 1re page (apres vide) ou sans clé.
/** @param {string} table @param {number} debut @param {number} nombre @param {string} [select] @param {string} [apres] */
async function lireSupabase(table, debut, nombre, select = '*', apres = undefined) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée');
  const ordre = cleDe(table);
  const parCle = apres !== undefined;
  const r = await fetch(`${url}/rest/v1/${table}?select=${select}&order=${ordre}.asc${parCle ? `${apres ? `&${ordre}=gt.${encodeURIComponent(String(apres))}` : ''}&limit=${nombre}` : ''}`, {
    // 08/12 (n° 14, export de nuit : 500 deux fois de suite sur la page 1207 de qg_memoire, essai 48016481084) : le total n'est
    // demandé qu'à la 1re page (apres vide) ; avant, chaque page comptait aussi les lignes restantes (count filtré). Cause du 500 non lue.
    headers: { apikey: cle, Authorization: 'Bearer ' + cle, ...(parCle && apres ? {} : { Prefer: 'count=exact' }), ...(parCle ? {} : { Range: `${debut}-${debut + nombre - 1}`, 'Range-Unit': 'items' }) }
  });
  if (!r.ok && r.status !== 206 && r.status !== 416) throw new Error(`base ${r.status}`);
  const m = /\/(\d+)\s*$/.exec(r.headers.get('content-range') || '');
  const lignes = r.status === 416 ? [] : await r.json();
  return Object.assign(Array.isArray(lignes) ? lignes : [], { total: m ? Number(m[1]) : null });
}

// Vrai schéma de la base (tables qg_*, colonnes, fonctions rpc et paramètres), lu dans la description OpenAPI publiée par la base.
export async function schemaEnLigne(lire = lireOpenapi) {
  const { schemaDepuisOpenapi } = await import('./_schema.js');
  return schemaDepuisOpenapi(await lire());
}
async function lireOpenapi() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée');
  const r = await fetch(`${url}/rest/v1/`, { headers: { apikey: cle, Authorization: 'Bearer ' + cle, Accept: 'application/openapi+json' } });
  if (!r.ok) throw new Error(`schéma ${r.status}`);
  return r.json();
}

// Texte complet des fonctions qg_* de la vraie base (fonction qg_definitions, créée le 04/12) : comparé chaque nuit
// à docs/fonctions-memoire.sql par le robot de sauvegarde (scripts/comparer-fonctions.mjs).
export async function definitionsEnLigne() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée');
  const r = await fetch(`${url}/rest/v1/rpc/qg_definitions`, { method: 'POST', headers: { apikey: cle, Authorization: 'Bearer ' + cle, 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error(`définitions ${r.status}`);
  return r.json();
}

// Texte de la tâche d'alerte (pur, testé). C119 : `detail` (rangement de nuit) = « pas passé depuis le … (raison) » à la place
// de « Passage raté le <date de l'alerte> », qui trompait (alerte du 14/12 pour une nuit ratée le 13/12).
// 22/12 : `continu` = un état qui dure (place de la base), pas la panne d'un robot : une seule ligne tant qu'il dure, et rien à « réparer ».
const nomCourt = (/** @type {any} */ robot) => String(robot || 'robot').slice(0, 60);
/** @param {{ robot?: string | null, lien?: string | null, quand?: string, detail?: string, continu?: boolean }} o */
export function texteAlerte({ robot, lien, quand, detail = '', continu = false }) {
  const nom = nomCourt(robot);
  if (continu) return { titre: `Alerte « ${nom} » : à régler`, detail: `${detail}${lien ? ' · ' + lien : ''}`.slice(0, 200), source_id: `alerte:${nom}:en cours` };
  return {
    titre: `Robot « ${nom} » en panne : le faire réparer par Claude`,
    detail: `${detail ? (String(detail).charAt(0).toUpperCase() + String(detail).slice(1)).slice(0, 80) : 'Passage raté le ' + String(quand || '?').replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1')}${lien ? ' · ' + lien : ''}. Dire à Claude : « répare le robot ${nom} ».`.slice(0, 200),
    source_id: `alerte:${nom}:${String(quand || '').slice(0, 10)}`
  };
}

// 04/12 : l'alerte se ferme toute seule quand le robot remarche (avant : la tâche « en panne » restait après un passage réussi)
export function alertesAFermer(taches, robot) {
  const titre = texteAlerte({ robot, lien: '', quand: '' }).titre;
  return (taches || []).filter((t) => t.statut === 'ouverte' && ['garde', 'robot'].includes(t.source) && t.titre === titre); // « garde » : avant le 08/12
}
/** @param {{ robot?: any }} o @param {{ k?: any, regles?: import('./_cible_alerte.js').ReglesCible }} [deps] */
export async function retabli({ robot }, deps = {}) {
  const { coeurActif } = await import('./_coeur/robots.js');
  if (!deps.k && !coeurActif()) return { ok: true, fermees: 0 };
  const k = deps.k || (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
  const { copierTache } = await import('./_coeur/miroir.js');
  const a = alertesAFermer(await k.base.lire('qg_taches', { statut: 'ouverte' }), robot);
  for (const t of a) { const r = await k.terminerTache(t.id, { dominos: false }); await copierTache(r && r.tache, 'faite', { dominos: false }).catch(() => {}); } // C121 : robot = aucun domino
  const { fermerTechnique } = await import('./_coeur/technique.js'); // TAC2 : alertes du journal technique
  const titre = texteAlerte({ robot }).titre, duree = texteAlerte({ robot, continu: true }).source_id;
  // 23/12 : même cible écrite autrement (« · X » et « · X · 2025 ») ; null = robot sans cible comparable, titre seul
  const { cibleAlerte } = await import('./_cible_alerte.js');
  const cible = cibleAlerte(nomCourt(robot), deps.regles), source = /^alerte:(.*):\d{4}-\d\d-\d\d$/;
  const meme = (/** @type {any} */ l) => { const s = cible && source.exec(String(l.source_id || '')); return !!s && (l.cible || cibleAlerte(s[1], deps.regles)) === cible; };
  const n = await fermerTechnique(k.base, (l) => l.titre === titre || l.source_id === duree || meme(l));
  return { ok: true, fermees: a.length + n };
}

/** @param {{ robot?: string | null, lien?: string | null, detail?: string, continu?: boolean }} o @param {{ k?: any, quand?: string, noterJournal?: Function, regles?: import('./_cible_alerte.js').ReglesCible }} [deps] */
export async function alerte({ robot, lien, detail, continu = false }, deps = {}) {
  const quand = deps.quand || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const t = texteAlerte({ robot, lien, quand, detail, continu });
  let k = deps.k;
  if (!k) { const { coeurActif } = await import('./_coeur/robots.js'); if (coeurActif()) k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); }
  // 22/12 (reprise des robots) : appel rejouable. `journal` = le passage (lien) déjà écrit au Journal, noté APRÈS l'écriture : redemandée,
  // l'alerte du même passage n'écrit pas une 2e ligne, et un premier essai mort en route est complété.
  const passage = lien || 'sans lien';
  let ligne = null, J = null;
  if (k) {
    // C146 (utilisateur, 15/12 : « ça pollue de les voir, c'est tes tâches ») : plus de tâche, une ligne du journal technique (même clé = même ligne), lue par Claude
    J = await import('./_coeur/technique.js');
    const deja = continu ? (await J.ouvertesTechniques(k.base)).find((l) => l.source_id === t.source_id) : null;
    // déjà ouverte : le chiffre du jour, sans nouvelle ligne ; sinon une ligne
    const ecrire = deja ? J.modifierTechnique(k.base, deja.id, { detail: t.detail }) : J.noterTechnique(k.base, { titre: t.titre, detail: t.detail, date: quand, source_id: t.source_id, par: 'garde', cible: continu ? null : (await import('./_cible_alerte.js')).cibleAlerte(nomCourt(robot), deps.regles) }).then((r) => r.tache);
    ligne = await ecrire.catch((e) => { console.warn('journal technique', e.message); return null; });
    if (ligne && ligne.journal && (deja || ligne.journal === passage)) return { ok: true, ...t };
  }
  const noterJournal = deps.noterJournal || (await import('./_coeur/guichetProd.js')).noterJournal;
  const note = await noterJournal({ type: 'Activité', titre: `⚠ ${t.titre}`, resume: t.detail }).then(() => true, () => false);
  if (note && ligne && J) await J.modifierTechnique(k.base, ligne.id, { journal: passage }).catch(() => null);
  // écrite nulle part = pas « ok » : le robot redemande, puis devient rouge
  return ligne || note ? { ok: true, ...t } : { ok: false, message: 'alerte indisponible : écrite nulle part' };
}

// 07/12 (COL19) : colonnes « plus tard » (api/_schema.js › PLUS_TARD) : une tâche par colonne absente, avec la ligne SQL ;
// tâche déjà ouverte : texte mis à jour (jamais une 2e) ; colonne créée : tâche fermée. k : { taches, creer, modifier, terminer }.
/** @param {Array<{ table: string, colonne: string, sql: string }>} manques @param {any} [k] */
export async function suivreColonnes(manques, k = null) {
  const { PLUS_TARD, tacheColonne } = await import('./_schema.js');
  if (!k) {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (!coeurActif()) return { creees: 0, maj: 0, fermees: 0 };
    const c = (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
    const J = await import('./_coeur/technique.js'); // TAC2 : les colonnes à ajouter vont au journal technique
    k = { taches: () => J.ouvertesTechniques(c.base), creer: (t) => c.creerTache({ ...t, date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()), source: 'robot', forcer: true }), modifier: (id, x) => J.modifierTechnique(c.base, id, x), terminer: (id) => J.fermerTechnique(c.base, (l) => l.id === id) };
  }
  const ouvertes = ((await k.taches()) || []).filter((t) => t.statut === 'ouverte' && ['garde', 'robot'].includes(t.source) && /^colonne:/.test(String(t.source_id || '')));
  const n = { creees: 0, maj: 0, fermees: 0 };
  const voulues = manques.map(tacheColonne);
  for (const t of voulues) {
    const deja = ouvertes.filter((o) => o.source_id === t.source_id);
    if (!deja.length) { await k.creer(t); n.creees++; continue; }
    if (deja[0].detail !== t.detail || deja[0].titre !== t.titre) { await k.modifier(deja[0].id, { titre: t.titre, detail: t.detail }); n.maj++; }
    for (const x of deja.slice(1)) { await k.terminer(x.id); n.fermees++; } // une 2e venue d'ailleurs : fermée
  }
  const suivies = new Set(Object.entries(PLUS_TARD).flatMap(([t, cols]) => Object.keys(cols).map((c) => `colonne:${t}.${c}`)));
  for (const o of ouvertes) if (suivies.has(o.source_id) && !voulues.some((t) => t.source_id === o.source_id)) { await k.terminer(o.id); n.fermees++; }
  return n;
}

// 04/12 (récépissé du greffe jamais demandé pendant 1 mois) : chaque nuit, les papiers attendus qu'on n'a jamais
// demandés (aucun mail envoyé qui en parle) deviennent UNE tâche du jour pour Franck, avec la liste.
/** @param {any[]} etats états etatGestion @returns {string[]} */
// 04/12 : aussi les papiers demandés il y a plus de 30 jours et toujours pas reçus (compte courant Freeriders demandé le 27/10)
// 04/12 (audit) : les états ont « societe » (pas « id ») ; une ligne par document (les mois regroupés) ;
// un papier des SCI de Chelsy aussi suivi dans « Sociétés (contrôle) » (doc.memeQue) n'est listé qu'une fois
export function papiersJamaisDemandes(etats, auj = new Date().toISOString().slice(0, 10)) {
  const NON_SUIVIS = new Set((DEMANDES.sci2072 || []).filter((s) => s.suivi === false).map((s) => s.groupe));
  const entrees = [], limite = new Date(Date.parse(auj) - 30 * 864e5).toISOString().slice(0, 10);
  const jj = (x) => String(x).split('-').reverse().join('/');
  for (const d of etats || []) {
    const sid = d && (d.societe || d.id);
    for (const g of (d && d.groupes) || []) for (const doc of g.docs || []) {
      if (sid === 'participations' && NON_SUIVIS.has(g.id)) continue; // 06/12 : société plus suivie (Boost Invest, config/demandes.json)
      const base = `${d.nom} · ${sid === 'participations' ? g.nom + ' · ' : ''}${doc.nom}`;
      const parSuite = new Map(); // même suite (« à récupérer toi-même… ») → périodes regroupées
      for (const c of doc.cases || []) {
        let suite = null;
        if (c.aDemander) suite = doc.collecte === 'toi' ? ` : à récupérer toi-même (${doc.ou || '?'})` : '';
        else if (c.aRetrouver) {
          // 07/12 (2e relecture F-e) : toujours introuvable 30 jours après la date attendue : demande au comptable en dernier recours
          // (brouillon préparé par Claude, jamais envoyé), seulement si « ou » le nomme pour une société qu'il tient
          const recours = c.limite && String(c.limite) < limite ? dernierRecoursDe(doc, DEMANDES, sid) : null;
          suite = ` : à retrouver (${c.aRetrouver})${recours ? ` ; toujours introuvable 30 jours après le ${jj(c.limite)} : à demander à ${recours.nom} (dernier recours, brouillon seulement)` : ''}`;
        }
        else if (c.malAdresse) suite = ` : demandé à ${c.demande.a || '?'} le ${jj(c.demande.date)}, mais ${c.malAdresse}`;
        else if ((c.etat === 'manque' || c.etat === 'introuvable') && c.demande && String(c.demande.date) < limite) suite = ` : demandé le ${jj(c.demande.date)}, pas reçu → relancer`;
        if (suite === null) continue;
        if (!parSuite.has(suite)) parSuite.set(suite, []);
        if (c.periode && !/^\d{4}$/.test(c.periode)) parSuite.get(suite).push(c.periode);
      }
      for (const [suite, periodes] of parSuite) entrees.push({ texte: `${base}${periodes.length ? ' (' + periodes.join(', ') + ')' : ''}${suite}`, sid, cle: `${g.id}|${doc.id}`, memeQue: doc.memeQue });
    }
  }
  const dansControle = new Set(entrees.filter((e) => e.sid === 'participations').map((e) => e.cle));
  return entrees.filter((e) => !(e.sid !== 'participations' && e.memeQue && dansControle.has(e.memeQue))).map((e) => e.texte);
}
/** @param {string[]} toute @param {string} quand @param {string | number} [an] */
export function textePapiers(toute, quand, an = '') {
  // C153 : les papiers que l'utilisateur est seul à pouvoir télécharger d'abord (seuls montrés sur sa carte ; le reste est le travail de Claude)
  const aToi = (l) => / : à récupérer toi-même \(/.test(l), liste = [...toute.filter(aToi), ...toute.filter((l) => !aToi(l))];
  // 04/12 (audit) : plus de coupure au milieu d'une ligne : on s'arrête à une ligne entière et on dit « … et N autres »
  // 07/12 (relecture G4) : un papier « à retrouver » se cherche d'abord (chercher_document : mails, OneDrive) ; jamais poussé à la demande
  const aRetrouver = liste.some((l) => / : à retrouver \(/.test(l));
  const fin = aRetrouver ? '. Dire à Claude : « cherche les papiers à retrouver (mails, OneDrive), puis prépare les demandes des autres papiers manquants » ; le cabinet seulement en dernier recours.' : '. Dire à Claude : « prépare les demandes des papiers manquants ».', MAX = 1000, pris = [];
  for (let i = 0; i < liste.length; i++) {
    const reste = liste.length - i - 1;
    if (([...pris, liste[i]].join(' ; ') + (reste ? ` ; … et ${reste} autres` : '') + fin).length > MAX) break;
    pris.push(liste[i]);
  }
  const n = liste.length - pris.length;
  return {
    titre: `${an ? an + ' : ' : ''}${liste.length} papier${liste.length > 1 ? 's' : ''} à ${aRetrouver ? 'retrouver, ' : ''}demander, relancer ou récupérer (brouillons par Claude)`,
    detail: pris.join(' ; ') + (n ? `${pris.length ? ' ; ' : ''}… et ${n} autre${n > 1 ? 's' : ''}` : '') + fin,
    source_id: `papiers:${an ? an + ':' : ''}${String(quand || '').slice(0, 10)}`
  };
}
// 04/12 (audit) : lecture incomplète (OneDrive, décisions, mails envoyés, recherche partout) → pas de tâche (sinon tout « à demander » à tort)
export function lecturesIncompletes(etats) {
  const l = [];
  for (const d of etats || []) {
    const nom = (d && (d.nom || d.societe)) || '?';
    if (!d || d.erreur) { l.push(`${nom} : ${(d && d.erreur) || 'illisible'}`); continue; }
    for (const e of d.erreursLecture || []) l.push(`${nom} : ${e}`);
    if (d.verifDemandes && d.verifDemandes.erreur) l.push(`${nom} : mails envoyés illisibles (${d.verifDemandes.erreur})`);
    if (d.verifPartout && d.verifPartout.erreur) l.push(`${nom} : recherche dans tout OneDrive en échec (${d.verifPartout.erreur})`);
  }
  return l;
}
/** C148 : fiches des papiers et notes lues partout (sinon une liste vide ne prouve rien). @param {any[]} etats */
export const listesSures = (etats) => (etats || []).length > 0 && etats.every((d) => d && !d.erreur && d.fiable !== false && !(d.fichesPieces && d.fichesPieces.erreur) && !(d.sourcesNonLues || []).length && !(d.verifNotes && d.verifNotes.erreur));
// 05/12 (COL4, faille : 11 fichiers perso non classés depuis mai, jamais signalés ; cases « à vérifier » FCI laissées
//   à deviner) : chaque nuit, les fichiers « à classer » et les cases « à vérifier » des 4 deviennent UNE tâche
//   « à trancher » pour Claude (preuve sur le relevé ou le fichier, puis decider_gestion). Une ligne par document.
/** @param {any[]} etats états etatGestion @returns {string[]} */
export function aTrancherGestion(etats) {
  const l = [];
  for (const d of etats || []) {
    // 05/12 (COL5) : débits de la banque sans papier ni décision (FCI, Chelsy)
    const aj = (d && d.banque && d.banque.aJustifier) || [];
    if (aj.length) l.push(`${d.nom} · banque : ${aj.length} débit${aj.length > 1 ? 's' : ''} à justifier (${aj.slice(0, 3).map((x) => `${x.date.split('-').reverse().join('/')} ${x.libelle.slice(0, 30)} ${x.montant} €`).join(', ')}${aj.length > 3 ? ', …' : ''})`);
    // 06/12 (COL12) : entrées d'argent inconnues = question obligatoire
    const eq = (d && d.banque && d.banque.entrees && d.banque.entrees.questions) || [];
    if (eq.length) l.push(`${d.nom} · banque : ${eq.length} entrée${eq.length > 1 ? 's' : ''} d'argent inconnue${eq.length > 1 ? 's' : ''}, question obligatoire (${eq.slice(0, 3).map((x) => `${x.date.split('-').reverse().join('/')} ${x.libelle.slice(0, 30)} ${x.montant} €`).join(', ')}${eq.length > 3 ? ', …' : ''})`);
  }
  for (const d of etats || []) for (const g of (d && d.groupes) || []) {
    const n = (g.aClasser || []).length;
    if (n) l.push(`${d.nom} · ${g.nom} : ${n} fichier${n > 1 ? 's' : ''} à classer (${g.aClasser.slice(0, 3).map((f) => f.nom).join(', ')}${n > 3 ? ', …' : ''})`);
    for (const doc of g.docs || []) {
      const p = (doc.cases || []).filter((c) => c.etat === 'a_verifier').map((c) => c.libelle || c.periode);
      if (p.length) l.push(`${d.nom} · ${doc.nom} : à vérifier (${p.join(', ')})`);
    }
  }
  return l;
}
/** @param {string[]} liste @param {string} quand @param {string | number} [an] */
export function texteATrancher(liste, quand, an = '') {
  const t = textePapiers(liste, quand, an), n = liste.length;
  return {
    titre: `${an ? an + ' : ' : ''}${n} point${n > 1 ? 's' : ''} à trancher (fichiers à classer, cases à vérifier, débits à justifier)`,
    detail: t.detail.replace(/\. Dire à Claude : .*$/, '. Dire à Claude : « tranche les points de la collecte » (preuve sur le relevé ou le fichier, puis decider_gestion).'),
    source_id: `trancher:${an ? an + ':' : ''}${String(quand || '').slice(0, 10)}`
  };
}
// 07/12 (3e relecture) : échec ou cœur inactif rendus ({ erreur }), plus seulement écrits dans le journal (faux vert de nuit)
/** @param {{ titre: string, detail?: string, source_id?: string }} t @param {string} quand
 * @param {{ actif?: () => boolean, coeur?: any, copier?: (t: any) => Promise<any> }} [o] @returns {Promise<{ action?: string, erreur?: string }>} */
export async function tacheGarde(t, quand, o = {}) {
  const actif = o.actif || (await import('./_coeur/robots.js')).coeurActif;
  if (!actif()) return { erreur: `cœur de Mon QG éteint : tâche « ${String(t.titre).slice(0, 60)} » non créée` };
  try {
    const k = o.coeur || (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
    // C148 : liste refaite chaque nuit (papiers, points à trancher) = la tâche déjà ouverte est mise à jour, jamais une de plus
    const suivie = await (await import('./_coeur/series.js')).suivreSerie(k, t, o.copier);
    if (suivie) return { action: suivie.action };
    const r = await k.creerTache({ titre: t.titre, detail: t.detail, date: quand, source: 'garde', source_id: t.source_id, forcer: true });
    if (r && r.action === 'cree' && r.tache) {
      const copier = o.copier || (async (x) => (await import('./_coeur/miroir.js')).copierTache(x, 'creee'));
      const n = await copier(r.tache).catch(() => null);
      if (n && n.id) await k.base.modifier('qg_taches', r.tache.id, { notion_id: n.id }).catch(() => {});
    }
    return { action: (r && r.action) || 'rien' };
  } catch (e) { console.warn('tâche garde', e.message); return { erreur: `tâche « ${String(t.titre).slice(0, 60)} » non créée : ${String((e && e.message) || e).slice(0, 120)}` }; }
}
/** C148 : liste vide cette nuit = sa tâche encore ouverte est faite. @param {string} serie @param {{ actif?: () => boolean, coeur?: any, copier?: any }} [o] @returns {Promise<{ action?: string, erreur?: string }>} */
export async function finirTacheGarde(serie, o = {}) {
  const actif = o.actif || (await import('./_coeur/robots.js')).coeurActif;
  if (!actif()) return { action: 'rien' };
  try {
    const k = o.coeur || (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
    return { action: (await (await import('./_coeur/series.js')).finirSerie(k, serie, o.copier)) ? 'faite' : 'rien' };
  } catch (e) { return { erreur: `tâche « ${serie} » non refermée : ${String((e && /** @type {any} */ (e).message) || e).slice(0, 120)}` }; }
}
/** Écritures gardées : l'heure de fin est contrôlée juste avant chaque appel. @template {Function} F @param {(e: string) => void} avant @param {string} etape @param {F | null | undefined} fn @returns {F | null} */
export const gardee = (avant, etape, fn) => (fn ? /** @type {any} */ (async (...a) => { avant(etape); return fn(...a); }) : null);
// 07/12 (relecture) : papiers() a sa propre limite de temps, sous les 55 s du filet de api/_lib.js et les 60 s de Vercel :
// trop long = réponse « ok: false » lisible (avant : réponse « lent » de Vercel, prise pour un succès par le robot)
export const LIMITE_PAPIERS_MS = 50000;
/**
 * Erreurs des suites de la nuit (demandes, boîte, rien en trop, versions) : une seule = ok: false.
 * 07/12 (2e relecture) : les pannes ne sont pas toutes dans « erreur » : listes « erreurs » (demandes, boîte, rien en trop,
 * questions de rien en trop) et un niveau plus bas (versions['lmnp:2026'].erreur, versions.alertes.erreur) : tout est lu,
 * jusqu'à 3 niveaux. @param {Record<string, any>} suites @returns {string[]}
 */
export function erreursSuites(suites) {
  const out = [];
  const voir = (chemin, v, n) => {
    if (!v || typeof v !== 'object' || n > 3) return;
    if (v.erreur) out.push(`${chemin} : ${String(v.erreur).slice(0, 160)}`);
    if (Array.isArray(v.erreurs)) for (const e of v.erreurs) out.push(`${chemin} : ${String(e && typeof e === 'object' ? e.message || JSON.stringify(e) : e).slice(0, 160)}`);
    for (const [k, x] of Object.entries(v)) if (k !== 'erreur' && k !== 'erreurs' && x && typeof x === 'object' && !Array.isArray(x)) voir(`${chemin} › ${k}`, x, n + 1);
  };
  for (const [k, v] of Object.entries(suites)) voir(k, v, 1);
  return out;
}
// 07/12 (2e relecture) : la limite répond à 50 s, mais le travail continuait d'écrire derrière (tâches, brouillons,
// questions) : avant chaque étape qui écrit, l'heure de fin est contrôlée ; trop tard = arrêt, rien de plus n'est écrit.
export const MARGE_ECRITURE_MS = 3000;
/** @param {number} finA @returns {(etape: string) => void} */
export const avantEcriture = (finA) => (etape) => { if (Date.now() > finA - MARGE_ECRITURE_MS) throw new Error(`temps dépassé avant « ${etape} » : arrêté, rien écrit de plus`); };
/** @param {{ annee?: string | number | null, limite?: number, faire?: (o: { annee?: any, finA: number }) => Promise<any> }} [o] */
export async function papiers({ annee, limite = LIMITE_PAPIERS_MS, faire = papiersSansLimite } = {}) {
  const finA = Date.now() + limite;
  return borne(faire({ annee, finA }), limite).catch((e) => ({ ok: false, erreur: `papiers ${annee || ''} : ${String(e && e.message).slice(0, 160)}`.replace(/ {2}/, ' ') }));
}
/** @param {{ annee?: string | number | null, finA?: number }} [o] */
async function papiersSansLimite({ annee, finA = Date.now() + LIMITE_PAPIERS_MS } = {}) {
  const avant = avantEcriture(finA);
  const quand = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const { jetonServeur } = await import('./_tri.js');
  const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) return { ok: false, erreur: 'connexion OneDrive indisponible' };
  const { etatGestion, SOCIETES } = await import('./_gestion.js');
  // 04/12 : le robot appelle l'année passée puis l'année en cours (les papiers pas encore dus restent « à venir », hors liste)
  const y = Number(quand.slice(0, 4)), an = Number(annee) === y ? y : y - 1, etats = [];
  // 06/12 (V6) : AVANT tout le reste (une lecture incomplète plus bas ne l'empêche plus) : versions « en attente », « à confirmer »
  // ou « divergentes » comparées aux fichiers de décisions et au registre réels, alertes « année validée » réessayées
  const versions = an === y ? await (await import('./_porte.js')).reconcilierNuit(at, y).catch((e) => ({ erreur: e.message })) : null;
  // 07/12 (papiers de l'année en cours coupés à 55 s deux nuits de suite, réponse « lent » prise pour un succès) : les
  // sociétés lues 2 par 2 (avant : l'une après l'autre ; 4 à la fois chargeait trop OneDrive) ; même ordre, même résultat
  const ids = Object.keys(SOCIETES);
  for (let i = 0; i < ids.length; i += 2) etats.push(...await Promise.all(ids.slice(i, i + 2).map((s) => etatGestion(at, { societe: s, an }))));
  const incomplet = lecturesIncompletes(etats);
  if (incomplet.length) return { ok: false, erreur: 'lecture incomplète : tâche non créée', incomplet, versions };
  // D321 (points 3 et 6) : sociétés aux relevés jugés = même demande mensuelle « À toi de faire » que la location meublée (année ouverte seulement)
  const aToi = an === y ? await (await import('./_papiers_a_toi.js')).apresEtatsSocietes(an, etats, ids, { avant }).catch((e) => ({ erreur: `À toi (papiers, sociétés) : ${e.message}` })) : null;
  const liste = papiersJamaisDemandes(etats, quand).map((x) => `${an} · ${x}`);
  const trancher = aTrancherGestion(etats).map((x) => `${an} · ${x}`);
  const taches = { erreurs: /** @type {string[]} */ ([]) }, noter = (r) => { if (r && r.erreur) taches.erreurs.push(r.erreur); };
  const toutLu = listesSures(etats); // C148 : une liste vide ne ferme sa tâche que si tout a été lu
  if (liste.length) { avant('tâche des papiers'); noter(await tacheGarde(textePapiers(liste, quand, an), quand)); } else if (toutLu) { avant('tâche des papiers finie'); noter(await finirTacheGarde(`papiers:${an}:`)); }
  if (trancher.length) { avant('tâche à trancher'); noter(await tacheGarde(texteATrancher(trancher, quand, an), quand)); } else if (toutLu) { avant('tâche à trancher finie'); noter(await finirTacheGarde(`trancher:${an}:`)); }
  // 06/12 (S1, S7) : tâches manuelles (Test Compta Demat du FEC de l'exercice clos l'an dernier, créée seulement après la
  // clôture et à partir du premier FEC produit par Mon QG ; SIE pour Chelsy) : une seule fois chacune (source_id unique),
  // jamais cochées par l'outil
  for (const t of (await import('./_societes_annuel.js')).tachesAnnuelles(y - 1, { aujourdhui: quand })) { avant('tâches annuelles'); noter(await tacheGarde(t, t.date || quand)); }
  avant('brouillons de demande');
  const seules = await demandesSeules(etats, quand, an === y - 1, avant).catch((e) => ({ erreur: e.message }));
  // 06/12 (COL4) : la question « c'est quoi ? » de la boîte n'est plus posée ici (07/12, point 2 : jamais posée, cette étape
  // lourde était coupée à 60 s ou arrêtée par une lecture incomplète des relevés) : étape légère à part, quoi=boite (boiteNuit)
  const boite = null;
  // 06/12 (COL18) : rien en trop : facture rangée de l'année en cours sans paiement (ou payée de ta poche hors note de frais) = question
  if (an === y) avant('rien en trop');
  const rien = an === y ? await (await import('./_rien_en_trop.js')).rienEnTropNuit(an, { at, avant }).catch((e) => ({ erreur: e.message })) : null;
  // 07/12 (relecture) : une suite en échec n'est plus un « ok » (robot rouge, erreurs affichées par controles-nuit.yml)
  const erreurs = erreursSuites({ taches, demandes: seules, boite, rien_en_trop: rien, versions, a_toi: aToi });
  return { ok: !erreurs.length, ...(erreurs.length ? { erreur: erreurs.join(' ; '), erreurs } : {}), papiers: liste.length, liste, a_trancher: trancher.length, trancher, taches, demandes: seules, boite, rien_en_trop: rien, versions, a_toi: aToi };
}
// 07/12 (point 2, COL4) : étape de nuit LÉGÈRE de la question « c'est quoi ? » : une société et une année par appel (robot
// controles-nuit.yml), seulement dossiers, décisions et fiches (etatClassement, ni banque ni mails), bornée à LIMITE_PAPIERS_MS.
// Rend le suivi de chaque fichier à classer (question, déjà en question, récent, fiche attendue, au prochain passage).
/** @param {{ societe?: any, annee?: any, limite?: number }} [o] */
export async function boiteNuit({ societe, annee, limite = LIMITE_PAPIERS_MS } = {}) {
  const finA = Date.now() + limite, t0 = Date.now();
  const faire = async () => {
    const { SOCIETES_BOITE } = await import('./_boite_question.js');
    if (!societe) return { ok: true, societes: SOCIETES_BOITE }; // liste lue dans config/gestion.json : le robot boucle dessus
    if (!SOCIETES_BOITE.includes(String(societe))) return { ok: false, erreur: `société hors boîte : ${societe}` };
    const { jetonServeur } = await import('./_tri.js');
    const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
    if (!at) return { ok: false, erreur: 'connexion OneDrive indisponible' };
    const an = Number(annee) || Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()).slice(0, 4));
    const etat = /** @type {any} */ (await (await import('./_gestion.js')).etatClassement(at, { societe: String(societe), an }));
    if (etat.erreur) return { ok: false, societe, an, erreur: etat.erreur, ms: Date.now() - t0 };
    const r = /** @type {any} */ (await questionsBoiteNuit([etat], an, avantEcriture(finA), etat.fiches));
    const erreurs = [...(r.erreur ? [r.erreur] : []), ...(r.erreurs || [])];
    return { ok: !erreurs.length, societe, an, posees: r.posees || 0, completees: r.completees || 0, suivi: (r.suivi || {})[String(societe)] || null, ...(r.anneeValidee ? { annee_validee: true } : {}), ...(erreurs.length ? { erreur: erreurs.join(' ; ') } : {}), ms: Date.now() - t0 };
  };
  return borne(faire(), limite).catch((e) => ({ ok: false, societe, erreur: `boîte ${societe} ${annee || ''} : ${String(e && e.message).slice(0, 160)}` }));
}
/** @param {any[]} etats @param {number} an @param {(e: string) => void} [avant] @param {Map<string, any> | null} [fichesLues] */
async function questionsBoiteNuit(etats, an, avant = () => {}, fichesLues = null) {
  const { coeurActif } = await import('./_coeur/robots.js');
  const k = coeurActif() ? (await import('./_coeur/index.js')).coeur({ qui: 'garde' }) : null;
  // réponses déjà données (« Non » retenus) et questions de la boîte encore ouvertes : jamais un fichier dans deux questions
  let ouvertes = null;
  const historique = k ? async (/** @type {string} */ soc) => {
    const l = await k.base.etats(`boite-non:${soc}:`);
    ouvertes = ouvertes || await k.base.lire('qg_questions', { statut: 'ouverte' });
    return { refus: new Map(Object.entries(l).map(([id, v]) => [id, Array.isArray(v && v.refuses) ? v.refuses : []])), ouvertes };
  } : null;
  // question encore ouverte du même fournisseur et du même type : ses pièces en attente remplacent la liste (5 au plus, toutes nommées)
  const ajouter = (anc, q) => /** @type {any} */ (k).base.modifier('qg_questions', anc.id, { texte: q.texte, action: { ...anc.action, fichiers: q.action.fichiers }, contexte: { ...anc.contexte, titre: q.contexte.titre, sous: q.contexte.sous, oui: q.contexte.oui, non: q.contexte.non } }, anc.version);
  // 07/12 (3e relecture) : chaque question posée ou complétée et chaque alerte contrôlent l'heure de fin juste avant
  const alerter = gardee(avant, 'alerte de la boîte', async (x) => (await import('./_porte.js')).alerteVerrou(x));
  const fiches = fichesLues ? async () => ({ fiches: fichesLues, erreur: null }) : undefined; // déjà lues avec l'état : pas relues
  return (await import('./_boite_question.js')).poserQuestionsBoite(etats, an, { poser: gardee(avant, 'question de la boîte', k ? (q) => k.poserQuestion(q) : null), repondre: k ? gardee(avant, 'rangement seul de la boîte', (id, ch) => k.repondre(id, ch)) : null, ajouter: gardee(avant, 'question de la boîte', ajouter), alerter: /** @type {any} */ (alerter), historique, ...(fiches ? { fiches } : {}) });
}

// 06/12 (COL6, COL8, COL11) : brouillons de demande prêts dans Outlook (jamais envoyés), un seul par papier (clés gardées
// dans qg_etat « brouillons-papiers », écrites à chaque brouillon) ; alerte 2072 au 30 avril ; questions « nouveau papier à suivre ? »
// et « IR ou IS ? » (guichet, clé unique). Logique et tests : api/_papiers_demandes.js.
/** @param {any[]} etats @param {string} quand @param {boolean} anneePassee @param {(e: string) => void} [avant] */
async function demandesSeules(etats, quand, anneePassee, avant = () => {}) {
  const P = await import('./_papiers_demandes.js');
  const { etatLire, etatEcrire } = await import('./_souvenirs.js');
  const { jetonServeur } = await import('./_tri.js');
  const { coeurActif } = await import('./_coeur/robots.js');
  let poser = null;
  if (coeurActif()) { const k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); poser = (q) => k.poserQuestion(q); }
  const { GESTION } = await import('./_config.js');
  const connusBanque = Object.values(GESTION.societes).flatMap((s) => s.groupes.flatMap((g) => g.docs.map((d) => d.mots)));
  return P.demandesSeules(etats, quand, anneePassee, {
    etatLire, etatEcrire, poser, connusBanque, avant,
    jeton: () => jetonServeur('Mail.ReadWrite offline_access'),
    tache: async (t) => { const r = await tacheGarde(t, quand); if (r.erreur) throw new Error(r.erreur); return r; } // 07/12 : échec dit
  });
}

// Contrôle de bout en bout sur les vraies données (après chaque mise en ligne et chaque nuit) : chaque écran du cœur,
// les calculs des 4 outils et « ce qui manque » (LMNP 2025 et 2026, sociétés) répondent sans erreur et en temps réel.
// 07/12 (robot de sauvegarde rouge chaque nuit : « ce qui manque LMNP 2025 » et « participations » coupés à 20 s, partie 3
// coupée à 60 s le 06/12) : une étape est coupée (ratée) seulement quand elle ne tiendrait plus dans les 60 s de Vercel
// (maxDuration de api/home.js, LIMITE_ETAPE_MS = 45 s, 15 s de marge) ; au-delà de 20 s (TEMPS_REEL_MS) elle reste
// signalée « lente » (champ lents, avertissement GitHub dans .github/workflows/controles-nuit.yml), jamais muette.
// Chaque étape lourde a sa propre partie (son propre appel), donc vraiment ses 45 s : 1 = schéma, écrans, base commune,
// calculs ; 2 et 3 = LMNP année passée et année en cours ; 4 et suivantes = une société chacune (PARTIES_CONTROLE en tout).
export const TEMPS_REEL_MS = 20000;
export const LIMITE_ETAPE_MS = 45000;
// 07/12 (relecture) : contrôle après mise en ligne (sans partie, surveillance.yml) : 20 s par étape, comme avant (limite = TEMPS_REEL_MS)
/** @param {any[]} controles @param {{ limite?: number }} [o] */
export function bilanControle(controles, { limite = LIMITE_ETAPE_MS } = {}) {
  const rates = controles.filter((c) => !c.ok || c.ms > limite);
  const lents = controles.filter((c) => c.ok && c.ms > TEMPS_REEL_MS && c.ms <= limite);
  return {
    ok: !rates.length,
    rates: rates.map((c) => `${c.nom} : ${c.ok ? `trop lent (${Math.round(c.ms / 1000)} s)` : c.erreur}`),
    lents: lents.map((c) => `${c.nom} : lent (${Math.round(c.ms / 1000)} s, plus de ${TEMPS_REEL_MS / 1000} s)`),
    controles
  };
}
// 04/12 : une étape lente (OneDrive) démarrée à 49 s faisait couper la fonction à 60 s (réponse illisible, robot rouge) :
// chaque étape est bornée au temps qui reste avant finA, la réponse part toujours avant la coupure de Vercel.
export const borne = (p, ms) => Promise.race([p, new Promise((_, ko) => { const t = setTimeout(() => ko(new Error(`trop lent (coupé à ${Math.round(ms / 1000)} s)`)), ms); t.unref?.(); })]);
/** Nombre de parties du contrôle de nuit (1 + 2 années LMNP + une par société). */
export const partiesControle = (nbSocietes) => 3 + nbSocietes;
// sans partie (0, robot de surveillance après mise en ligne) = tout, dans 45 s, 20 s par étape ; avec partie = une partie, dans 47 s
export async function controle({ partie = 0, finA = Date.now() + (partie ? LIMITE_ETAPE_MS + 2000 : 45000) } = {}) {
  const controles = [], limite = partie ? LIMITE_ETAPE_MS : TEMPS_REEL_MS;
  const essai = async (nom, fn) => {
    if (Date.now() > finA - 1000) return controles.push({ nom, ok: false, ms: 0, erreur: 'pas eu le temps (sauté)' });
    const a = Date.now();
    try { const r = await borne(Promise.resolve().then(fn), Math.min(limite, finA - a)); controles.push({ nom, ok: !(r && (r.erreur || r.error)), ms: Date.now() - a, ...(r && (r.erreur || r.error) ? { erreur: String(r.erreur || r.message || r.error).slice(0, 120) } : {}) }); }
    catch (e) { controles.push({ nom, ok: false, ms: Date.now() - a, erreur: String(e.message).slice(0, 120) }); }
  };
  const { etatGestion, SOCIETES, CHRONO } = await import('./_gestion.js');
  const socs = Object.keys(SOCIETES);
  if (partie < 0 || partie > partiesControle(socs.length)) return bilanControle([{ nom: `partie ${partie}`, ok: false, ms: 0, erreur: `partie inconnue (1 à ${partiesControle(socs.length)})` }]);
  const veut = (p) => partie === 0 || partie === p;
  const an = new Date().getFullYear();
  // 04/12 : la liste des fichiers OneDrive (recherche partout) se charge pendant les autres contrôles (sinon 60 s dépassées)
  if (partie === 0 || partie >= 2) import('./_souvenirs.js').then((m) => { for (const a of [an - 1, an, an + 1]) m.fichiersDesAnnees([a]).catch(() => {}); }).catch(() => {});
  if (veut(1)) await essai('schéma de la base', async () => {
    const { ecartsSchema, colonnesPlusTard } = await import('./_schema.js');
    const vu = await schemaEnLigne();
    await suivreColonnes(colonnesPlusTard(vu)).catch((x) => console.warn('colonnes plus tard', x.message)); // 07/12 (COL19) : tâche, pas un rouge
    const e = ecartsSchema(vu); return e.length ? { erreur: e.join(' ; ') } : {};
  });
  if (veut(1)) { const { lireVue } = await import('./_coeur/api.js'); for (const vue of ['jour', 'programme', 'projets', 'idees', 'metriques']) await essai(`écran ${vue}`, () => lireVue(vue, {})); }
  const { jetonServeur } = await import('./_tri.js');
  const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) controles.push({ nom: 'OneDrive', ok: false, ms: 0, erreur: 'connexion OneDrive indisponible' });
  if (veut(1)) {
    const { BASE, lireCommun } = await import('./_commun.js');
    let base = BASE;
    if (at) await essai('base commune', async () => { const r = await lireCommun(at); base = r.base; return r.incomplet ? { erreur: 'corrections non lues' } : r; });
    await essai('calculs perso', async () => (await import('./_perso.js')).etatPerso(base));
    for (const s of SOCIETES_TENUES) await essai(`calculs ${s.court}`, async () => (await import('./_societes_modules.js')).etatSociete(s.id, base)); // 07/12 (T13) : sociétés de config/gestion.json
  }
  if (at) {
    const { etatLMNP, resumeEtatLMNP, registreLMNP } = await import('./_lmnp.js');
    const { correspond } = await import('./_reglees.js');
    // 04/12 (Cleerz redemandé pendant 1 mois) : sur les vraies données, un point réglé ne doit jamais ressortir dans ce que Claude lit
    for (const [p, a] of [[2, an - 1], [3, an]]) if (veut(p)) await essai(`ce qui manque LMNP ${a}`, async () => {
      const r = resumeEtatLMNP(await etatLMNP(at, { an: a }));
      const ressort = r.manquants.filter((m) => registreLMNP().some((e) => correspond(m, e)));
      if (ressort.length) return { erreur: 'point réglé redemandé : ' + ressort.map((m) => m.document).join(', ') };
      // 04/12 : la vérification « partout dans OneDrive » lisait 0 fichier sans le dire (cases rouges pour des documents rangés ailleurs)
      return r.verification_partout && !r.verification_partout.fichiers ? { erreur: 'vérification partout : 0 fichier lu ' + (r.verification_partout.erreur || '') } : r;
    });
    for (const [i, s] of socs.entries()) {
      if (!veut(4 + i)) continue;
      await essai(`ce qui manque ${s}`, () => etatGestion(at, { societe: s, an: an - 1 }));
      const c = controles[controles.length - 1]; // 05/12 soir : chronomètre de l'écran (où passe le temps), même s'il a été coupé
      if (c && CHRONO[s]) c.erreur = `${c.erreur || ''} [chrono ${Object.entries(CHRONO[s]).map(([k, v]) => `${k} ${v} ms`).join(', ')}]`.trim();
    }
  }
  return bilanControle(controles, { limite });
}

// 05/12 (SEC1, ST2) : la sauvegarde de nuit, restauration vérifiée, note sa date : la porte d'écriture compta (api/_porte.js)
// refuse toute écriture si cette date a plus de 26 h.
/** @param {{ ecrire?: (k: string, v: any) => Promise<any> }} [o] */
export async function sauvegardeFaite({ ecrire } = {}) {
  const quand = new Date().toISOString();
  await (ecrire || (async (k, v) => (await import('./_souvenirs.js')).etatEcrire(k, v)))('sauvegarde', { quand });
  return { ok: true, quand };
}
