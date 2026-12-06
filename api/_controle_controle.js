// Contrôle du contrôle (V8 du cahier des charges, DC17 du 06/12/2026).
//  - Formats : api/_formats.js (SIRET, IBAN, e-mail, date, montant ; hors format = refusé), repris ici pour les valeurs tirées.
//  - Tirage mensuel : 10 informations « vérifiées » (identifiant et mode des sites au statut « vérifié ») tirées au hasard
//    (graine aléatoire, gardée dans la trace : le tirage se refait à l'identique pour le relire) et revérifiées par un SECOND
//    MOYEN qui ne vient ni de la fiche, ni de son historique, ni du passage qui a posé « vérifié » :
//      1. la liste de départ de Franck (config/sites-depart.json, son tableau du 06/12), si elle a la valeur ;
//      2. sinon un relevé brut (qg_etat « sites:releves ») d'un passage du robot POSTÉRIEUR à la vérification ;
//      3. sinon l'information est « non revérifiable » (jamais « confirmée »).
//    La valeur vue par la source est gardée dans la trace.
//  - Règles de chaque site relues au moins tous les 12 mois : sites ouverts sans passage depuis plus de 12 mois (ou jamais).
//  - Restauration : la sauvegarde de nuit est restaurée dans une base vide puis notée (qg_etat « sauvegarde », écrite
//    seulement après une restauration réussie, sauvegarde.yml) ; exigée de moins de 35 jours.
//  - Trace : qg_etat « controle-du-controle » › tirages › « AAAA-MM ». Un mois « ok » n'est jamais réécrit ; sinon chaque nuit
//    les écarts du mois sont revérifiés d'abord, puis un nouveau tirage est fait ; tentatives ratées et écarts (ouverts,
//    résolus) gardés. Lecture en échec ou population vide : aucun tirage figé, l'essai est noté à part (essais › « AAAA-MM »).
//  - Alerte : mois pas « ok », écart ouvert ou tirage absent = UNE tâche « garde » par mois pour Franck (source_id
//    « controle-du-controle:AAAA-MM », détail mis à jour, rouverte sur un nouveau problème) et une ligne du bilan de nuit.
//  - Hors tirage (pas de second moyen indépendant lisible sans réseau) : chiffres relus deux fois (noter_chiffre), cases
//    « reçu » LMNP et des sociétés ; écrit dans le « reste » de la ligne V8 de la matrice.
// Fonctions pures testées par tests/controle-du-controle.test.js ; op garde quoi=controle-du-controle (robot de sauvegarde).
import { createRequire } from 'node:module';
import { webcrypto } from 'node:crypto';
import { statutSite, dateParis, CLE_RELEVES } from './_sites.js';
import { valeurEtat } from './_etat.js';
import { identifiantHorsFormat } from './_formats.js';

const req = createRequire(import.meta.url);
export const CLE_TRACE = 'controle-du-controle';
export { CLE_RELEVES };
export const NB_TIRAGE = 10;
export const JOURS_RESTAURATION = 35;
const CHAMPS = ['identifiant', 'mode'];
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const plat = (s) => norm(s).replace(/[^a-z0-9]+/g, '');

// ---------- Hasard ----------
/** Graine vraiment aléatoire (32 bits), gardée dans la trace. */
export const graineAleatoire = () => webcrypto.getRandomValues(new Uint32Array(1))[0];
function hasard(graine) { let a = graine >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/**
 * n éléments tirés sans remise (Fisher-Yates partiel) ; même graine = même tirage (relecture).
 * @template T
 * @param {T[]} liste @param {number} n @param {number} graine @returns {T[]}
 */
export function tirer(liste, n, graine) {
  const l = [...liste], r = hasard(graine), k = Math.min(n, l.length);
  for (let i = 0; i < k; i++) { const j = i + Math.floor(r() * (l.length - i)); [l[i], l[j]] = [l[j], l[i]]; }
  return l.slice(0, k);
}

// ---------- Population et second moyen ----------
/** Faits « vérifiés » des sites (identifiant, mode) : la population du tirage. @param {any[]} sites @param {string} auj */
export function informationsVerifiees(sites, auj) {
  const l = [];
  for (const s of sites || []) {
    if (statutSite(s, auj) !== 'vérifié') continue;
    for (const champ of CHAMPS) l.push({ id: `site:${s.id}:${champ}`, site: s.id, nom: s.site, champ, valeur: String(s[champ] || ''), verifie_le: s.verifie_le });
  }
  return l.sort((a, b) => a.id.localeCompare(b.id));
}

/** Liste de départ de Franck indexée par nom de site (aplati). @returns {Map<string, any>} */
export function departParNom(depart = req('../config/sites-depart.json')) {
  return new Map((depart.sites || []).map((x) => [plat(x.fiche && x.fiche.site), x.fiche || {}]));
}

/** Relevés d'un site (forme ancienne : un seul objet ; forme actuelle : liste datée). @param {any} r @returns {any[]} */
const relevesDe = (r) => (Array.isArray(r) ? r : r && typeof r === 'object' && r.le ? [r] : []);

/**
 * Second moyen, indépendant de la fiche, de son historique et du passage qui a posé « vérifié » :
 *  1. la liste de départ de Franck (config/sites-depart.json), si elle a la valeur ;
 *  2. sinon un relevé brut d'un passage du robot POSTÉRIEUR à celui qui a posé « vérifié » (jamais le même passage) ;
 *  3. sinon « non revérifiable ».
 * @param {any} info @param {{ releves?: Record<string, any>, depart?: Map<string, any> }} sources
 * @returns {{ resultat: 'confirmé' | 'écart' | 'non revérifiable', source: string | null, valeur_source: string | null, le_source: string | null, raison: string }}
 */
export function secondMoyen(info, { releves = {}, depart = new Map() } = {}) {
  const f = info.champ === 'identifiant' ? identifiantHorsFormat(info.valeur) : null;
  const d = depart.get(plat(info.nom));
  const apres = relevesDe(releves && releves[info.site]).filter((r) => r && r.le && info.verifie_le && String(r.le) > String(info.verifie_le) && String(r[info.champ] ?? '').trim())
    .sort((a, b) => String(b.le).localeCompare(String(a.le)))[0];
  const src = d && String(d[info.champ] ?? '').trim() ? { source: 'liste de départ de Franck', valeur: String(d[info.champ]), le: '2026-12-06' }
    : apres ? { source: 'relevé d’un passage du robot postérieur', valeur: String(apres[info.champ]), le: String(apres.le) } : null;
  if (!src) return { resultat: 'non revérifiable', source: null, valeur_source: null, le_source: null, raison: 'aucun second moyen (ni liste de départ, ni passage du robot postérieur à la vérification)' };
  const base = { source: src.source, valeur_source: src.valeur, le_source: src.le };
  if (f) return { resultat: 'écart', ...base, raison: `valeur hors format : ${f}` };
  if (norm(src.valeur) !== norm(info.valeur)) return { resultat: 'écart', ...base, raison: `${info.champ} « ${info.valeur} » marqué vérifié, mais ${src.source} dit « ${src.valeur} »` };
  return { resultat: 'confirmé', ...base, raison: `même valeur que ${src.source}` };
}

/** Sites ouverts dont les règles n'ont pas été relues depuis plus de 12 mois (ou jamais). @param {any[]} sites @param {string} auj */
export function reglesARelire(sites, auj) {
  return (sites || []).filter((s) => !s.clos && statutSite({ verifie_le: s.verifie_le }, auj) !== 'vérifié')
    .map((s) => ({ id: s.id, site: s.site, derniere_lecture: s.verifie_le ? dateParis(s.verifie_le) : null }));
}

/**
 * Revérifie les écarts déjà trouvés ce mois-ci : résolu si l'information n'est plus marquée « vérifiée » ou si le second
 * moyen la confirme maintenant ; sinon il reste ouvert (raison du jour).
 * @param {any[]} ouverts @param {{ sites: any[], auj: string, quand: string, releves?: any, depart?: Map<string, any> }} o
 */
export function reverifierEcarts(ouverts, { sites, auj, quand, releves = {}, depart = new Map() }) {
  const pop = new Map(informationsVerifiees(sites, auj).map((i) => [i.id, i]));
  const restent = [], resolus = [];
  for (const e of ouverts || []) {
    const i = pop.get(e.id);
    if (!i) { resolus.push({ ...e, resolu_le: quand, comment: 'n’est plus marquée « vérifiée »' }); continue; }
    const r = secondMoyen(i, { releves, depart });
    if (r.resultat === 'confirmé') resolus.push({ ...e, resolu_le: quand, comment: r.raison });
    else restent.push({ ...e, valeur: i.valeur, ...r, revu_le: quand });
  }
  return { restent, resolus };
}

/**
 * Tirage (pur). « ok » seulement si 10 informations sont tirées et toutes confirmées par un second moyen, la restauration
 * est récente et aucun site n'a ses règles en retard. `exclure` : identifiants déjà tirés ce mois-ci (repris seulement
 * s'il n'en reste pas assez).
 * @param {{ sites: any[], auj: string, quand: string, graine: number, restauration?: string | null, releves?: Record<string, any>, depart?: Map<string, any>, n?: number, exclure?: Set<string> }} o
 */
export function tirageMensuel({ sites, auj, quand, graine, restauration = null, releves = {}, depart = new Map(), n = NB_TIRAGE, exclure = new Set() }) {
  const mois = String(auj).slice(0, 7);
  const population = informationsVerifiees(sites, auj);
  const neufs = population.filter((i) => !exclure.has(i.id));
  const urne = neufs.length >= n ? neufs : population;
  const tirees = tirer(urne, n, graine).map((i) => ({ id: i.id, nom: i.nom, champ: i.champ, valeur: i.valeur, ...secondMoyen(i, { releves, depart }) }));
  const ecarts = tirees.filter((t) => t.resultat === 'écart'), nonRev = tirees.filter((t) => t.resultat === 'non revérifiable');
  const regles = reglesARelire(sites, auj);
  const joursRest = restauration ? Math.floor((Date.parse(auj) - Date.parse(dateParis(restauration))) / 864e5) : null;
  const restOk = joursRest !== null && joursRest >= 0 && joursRest <= JOURS_RESTAURATION;
  const problemes = [
    ...(population.length ? [] : ['aucune information « vérifiée » à tirer : contrôle impossible']),
    ...(population.length && population.length < n ? [`seulement ${population.length} information(s) « vérifiée(s) » (${n} attendues)`] : []),
    ...ecarts.map((e) => `${e.nom} · ${e.champ} : ${e.raison}`),
    ...(nonRev.length ? [`${nonRev.length} information(s) non revérifiable(s) (aucun second moyen)`] : []),
    ...(restOk ? [] : [restauration ? `dernière restauration de sauvegarde il y a ${joursRest} jours (plus de ${JOURS_RESTAURATION})` : 'aucune restauration de sauvegarde notée']),
    ...(regles.length ? [`${regles.length} site(s) aux règles non relues depuis 12 mois`] : [])
  ];
  return {
    mois, graine, tire_le: quand, population: population.length, tirees, ecarts: ecarts.length, non_reverifiables: nonRev.length,
    regles_a_relire: regles, restauration: { le: restauration || null, ok: restOk },
    ok: tirees.length === n && !ecarts.length && !nonRev.length && restOk && !regles.length, problemes
  };
}

/**
 * Alerte du mois (lisible par Franck), ou null : tirage absent (à partir du 3), tirage pas « ok », ou écart du mois pas résolu.
 * @param {any} journal valeur de qg_etat « controle-du-controle » @param {string} auj
 */
export function alerteDuMois(journal, auj) {
  const mois = String(auj).slice(0, 7), t = journal && journal.tirages && journal.tirages[mois];
  if (t) {
    const ouverts = (t.ecarts_ouverts || []).map((e) => `${e.nom} · ${e.champ} : ${e.raison}`);
    if (t.ok && !ouverts.length) return null;
    return `contrôle du contrôle de ${mois} pas bon : ${[...new Set([...ouverts, ...(t.problemes || [])])].slice(0, 4).join(' ; ') || 'raison non écrite'}`;
  }
  const essai = journal && journal.essais && journal.essais[mois];
  if (essai) return `contrôle du contrôle de ${mois} impossible : ${essai.probleme}`;
  return Number(String(auj).slice(8, 10)) >= 3 ? `aucun tirage du contrôle du contrôle tracé pour ${mois}` : null;
}
/** Tirage absent seulement. @param {any} journal @param {string} auj */
export const tirageManquant = (journal, auj) => (journal && journal.tirages && journal.tirages[String(auj).slice(0, 7)] ? null : alerteDuMois({}, auj));

/** Tâche du mois (une seule : source_id du mois). @param {string} message @param {string} mois */
export function texteAlerteMois(message, mois) {
  return {
    titre: `Contrôle du contrôle ${mois} : à regarder`,
    detail: `${message}`.slice(0, 180) + '. Dire à Claude : « regarde le contrôle du contrôle ».',
    source_id: `controle-du-controle:${mois}`
  };
}

/**
 * Une seule tâche par mois : créée la première fois ; ensuite son détail est mis à jour ; fermée, elle est rouverte
 * seulement si le problème a changé (nouveau problème du même mois). Cœur injectable (tests).
 * @param {{ titre: string, detail: string, source_id: string }} t @param {string} quand
 * @param {{ creerTache: (d: any) => Promise<any>, rouvrirTache: (id: string) => Promise<any>, base: { modifier: (table: string, id: string, patch: any, v?: number) => Promise<any> } }} k
 */
export async function tacheDuMois(t, quand, k) {
  const r = await k.creerTache({ titre: t.titre, detail: t.detail, date: quand, source: 'garde', source_id: t.source_id, forcer: true });
  if (!r || r.action === 'cree' || !r.tache) return { action: (r && r.action) || 'rien', tache: r && r.tache };
  const x = r.tache;
  if (x.detail === t.detail) return { action: 'inchangee', tache: x };
  const maj = await k.base.modifier('qg_taches', x.id, { detail: t.detail, titre: t.titre }, x.version);
  if (x.statut !== 'ouverte') { await k.rouvrirTache(x.id); return { action: 'rouverte', tache: maj }; }
  return { action: 'mise_a_jour', tache: maj };
}

const garder24 = (o) => Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => a.localeCompare(b)).slice(-24));
const resume = (t) => ({ tire_le: t.tire_le, graine: t.graine, essai: t.essai, ok: t.ok, tirees: t.tirees, problemes: t.problemes });

/**
 * Tirage du mois. Un mois « ok » n'est jamais réécrit. Sinon, chaque nuit : 1) les écarts déjà trouvés ce mois-ci sont
 * revérifiés ; 2) un nouveau tirage est fait (graine nouvelle, informations pas encore tirées d'abord) ; les tentatives
 * ratées restent dans l'historique du mois ; le mois n'est « ok » que si le dernier tirage l'est ET qu'aucun écart du mois
 * ne reste ouvert. Lecture en échec ou population vide : rien de figé, l'essai est noté à part.
 * @param {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any>, lireSites: () => Promise<any[]>, depart?: Map<string, any>, graine?: number, maintenant?: Date }} o
 */
export async function controleDuControle({ lire, ecrire, lireSites, depart, graine, maintenant = new Date() }) {
  const quand = maintenant.toISOString(), auj = dateParis(quand), mois = auj.slice(0, 7);
  const journal = valeurEtat(await lire(CLE_TRACE)) || {};
  const tirages = journal.tirages && typeof journal.tirages === 'object' ? journal.tirages : {};
  const essais = journal.essais && typeof journal.essais === 'object' ? journal.essais : {};
  const avant = tirages[mois];
  if (avant && avant.ok) return { deja: true, ...avant };
  const noterEssai = async (probleme) => {
    const e = { n: ((essais[mois] && essais[mois].n) || 0) + 1, dernier: quand, probleme };
    await ecrire(CLE_TRACE, { tirages, essais: garder24({ ...essais, [mois]: e }) });
    return { deja: false, ok: false, mois, trace: false, problemes: [probleme] };
  };
  let sites, releves, restauration;
  try {
    sites = await lireSites();
    if (!Array.isArray(sites)) throw new Error('liste des sites illisible');
    releves = valeurEtat(await lire(CLE_RELEVES)) || {};
    const s = valeurEtat(await lire('sauvegarde'));
    restauration = (s && s.quand) || null;
  } catch (e) { return noterEssai(`lecture en échec : ${String(e && e.message).slice(0, 120)}`); }
  const dep = depart || departParNom();
  const rev = reverifierEcarts((avant && avant.ecarts_ouverts) || [], { sites, auj, quand, releves, depart: dep });
  const anciennes = [...((avant && avant.tentatives) || []), ...(avant ? [avant] : [])];
  const deja = new Set(anciennes.flatMap((t) => (t.tirees || []).map((x) => x.id)));
  const t = { ...tirageMensuel({ sites, auj, quand, graine: graine ?? graineAleatoire(), restauration, releves, depart: dep, exclure: deja }), essai: ((avant && avant.essai) || 0) + 1 };
  if (!t.population && !rev.restent.length) return noterEssai('aucune information « vérifiée » à tirer : contrôle impossible');
  const nouveaux = t.tirees.filter((x) => x.resultat === 'écart' && !rev.restent.some((e) => e.id === x.id)).map((x) => ({ ...x, trouve_le: quand }));
  const ecartsOuverts = [...rev.restent, ...nouveaux];
  const trace = {
    ...t, ok: t.ok && !ecartsOuverts.length,
    problemes: [...rev.restent.map((e) => `${e.nom} · ${e.champ} : ${e.raison} (écart du mois toujours ouvert)`), ...t.problemes],
    ecarts_ouverts: ecartsOuverts, ecarts_resolus: [...((avant && avant.ecarts_resolus) || []), ...rev.resolus],
    tentatives: [...((avant && avant.tentatives) || []), ...(avant ? [resume(avant)] : [])].slice(-31)
  };
  await ecrire(CLE_TRACE, { tirages: garder24({ ...tirages, [mois]: trace }), essais });
  return { deja: false, ...trace };
}

/** Branchement serveur (op garde quoi=controle-du-controle) : tirage, puis la tâche du mois (créée, mise à jour ou rouverte).
 * @param {{ tache?: (t: any, quand: string) => Promise<any> }} [o] */
export async function controleDuControleServeur({ tache } = {}) {
  const { etatLire, etatEcrire } = await import('./_souvenirs.js');
  const { lireSites } = await import('./_sites.js');
  const r = await controleDuControle({ lire: etatLire, ecrire: etatEcrire, lireSites: async () => (await lireSites(etatLire)).liste });
  const auj = dateParis(new Date().toISOString()), m = alerteDuMois(valeurEtat(await etatLire(CLE_TRACE)), auj);
  if (m) {
    const t = texteAlerteMois(m, auj.slice(0, 7));
    if (tache) await tache(t, auj);
    else {
      const { coeurActif } = await import('./_coeur/robots.js');
      if (coeurActif()) {
        const k = /** @type {any} */ ((await import('./_coeur/index.js')).coeur({ qui: 'garde' }));
        const x = await tacheDuMois(t, auj, k);
        if (x.action === 'cree' && x.tache) await (await import('./_coeur/miroir.js')).copierTache(x.tache, 'creee').catch(() => {});
      }
    }
  }
  return r;
}
