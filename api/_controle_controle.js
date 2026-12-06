// Contrôle du contrôle (V8 du cahier des charges, DC17 du 06/12/2026).
//  - Formats : api/_formats.js (SIRET, IBAN, e-mail, date, montant ; hors format = refusé), repris ici pour les valeurs tirées.
//  - Tirage mensuel : 10 informations « vérifiées » (identifiant et mode des sites au statut « vérifié ») tirées au hasard
//    (graine aléatoire, gardée dans la trace : le tirage se refait à l'identique pour le relire) et revérifiées par un SECOND
//    MOYEN qui ne vient pas de la fiche ni de son historique :
//      1. le dernier relevé brut du robot (qg_etat « sites:releves », écrit à part à chaque passage, avec sa date) ;
//      2. sinon la liste de départ de Franck (config/sites-depart.json, son tableau du 06/12) ;
//      3. sinon l'information est « non revérifiable » (jamais « confirmée »).
//    La valeur vue par la source est gardée dans la trace.
//  - Règles de chaque site relues au moins tous les 12 mois : sites ouverts sans passage depuis plus de 12 mois (ou jamais).
//  - Restauration : la sauvegarde de nuit est restaurée dans une base vide puis notée (qg_etat « sauvegarde », écrite
//    seulement après une restauration réussie, sauvegarde.yml) ; exigée de moins de 35 jours.
//  - Trace : qg_etat « controle-du-controle » › tirages › « AAAA-MM ». Un tirage « ok » n'est jamais réécrit ; un tirage pas
//    « ok » est refait la nuit suivante (essais comptés). Lecture en échec ou population vide : aucun tirage figé, l'essai est
//    noté à part (essais › « AAAA-MM »).
//  - Alerte : tirage pas « ok » ou absent = UNE tâche « garde » par mois pour Franck (source_id « controle-du-controle:AAAA-MM »)
//    et une ligne du bilan de nuit (api/_bilan_nuit.js).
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

/**
 * Second moyen, indépendant de la fiche et de son historique.
 * @param {any} info @param {{ releves?: Record<string, any>, depart?: Map<string, any> }} sources
 * @returns {{ resultat: 'confirmé' | 'écart' | 'non revérifiable', source: string | null, valeur_source: string | null, le_source: string | null, raison: string }}
 */
export function secondMoyen(info, { releves = {}, depart = new Map() } = {}) {
  const f = info.champ === 'identifiant' ? identifiantHorsFormat(info.valeur) : null;
  const r = releves && releves[info.site];
  const d = depart.get(plat(info.nom));
  const src = r && String(r[info.champ] ?? '').trim() ? { source: 'relevé du robot', valeur: String(r[info.champ]), le: r.le || null }
    : d && String(d[info.champ] ?? '').trim() ? { source: 'liste de départ de Franck', valeur: String(d[info.champ]), le: '2026-12-06' } : null;
  if (!src) return { resultat: 'non revérifiable', source: null, valeur_source: null, le_source: null, raison: 'aucun second moyen (ni relevé du robot, ni liste de départ)' };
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
 * Tirage du mois (pur). « ok » seulement si 10 informations sont tirées et toutes confirmées par un second moyen, la
 * restauration est récente et aucun site n'a ses règles en retard.
 * @param {{ sites: any[], auj: string, quand: string, graine: number, restauration?: string | null, releves?: Record<string, any>, depart?: Map<string, any>, n?: number }} o
 */
export function tirageMensuel({ sites, auj, quand, graine, restauration = null, releves = {}, depart = new Map(), n = NB_TIRAGE }) {
  const mois = String(auj).slice(0, 7);
  const population = informationsVerifiees(sites, auj);
  const tirees = tirer(population, n, graine).map((i) => ({ id: i.id, nom: i.nom, champ: i.champ, valeur: i.valeur, ...secondMoyen(i, { releves, depart }) }));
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
 * Alerte du mois (lisible par Franck), ou null : tirage absent (à partir du 3), ou tirage pas « ok ».
 * @param {any} journal valeur de qg_etat « controle-du-controle » @param {string} auj
 */
export function alerteDuMois(journal, auj) {
  const mois = String(auj).slice(0, 7), t = journal && journal.tirages && journal.tirages[mois];
  if (t) return t.ok ? null : `contrôle du contrôle de ${mois} pas bon : ${(t.problemes || []).slice(0, 4).join(' ; ') || 'raison non écrite'}`;
  const essai = journal && journal.essais && journal.essais[mois];
  if (essai) return `contrôle du contrôle de ${mois} impossible : ${essai.probleme}`;
  return Number(String(auj).slice(8, 10)) >= 3 ? `aucun tirage du contrôle du contrôle tracé pour ${mois}` : null;
}
/** Compatibilité : tirage absent seulement. @param {any} journal @param {string} auj */
export const tirageManquant = (journal, auj) => (journal && journal.tirages && journal.tirages[String(auj).slice(0, 7)] ? null : alerteDuMois({}, auj));

/** Tâche du mois (une seule : source_id du mois). @param {string} message @param {string} mois */
export function texteAlerteMois(message, mois) {
  return {
    titre: `Contrôle du contrôle ${mois} : à regarder`,
    detail: `${message}`.slice(0, 180) + '. Dire à Claude : « regarde le contrôle du contrôle ».',
    source_id: `controle-du-controle:${mois}`
  };
}

const garder24 = (o) => Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => a.localeCompare(b)).slice(-24));

/**
 * Tirage du mois. Un tirage « ok » n'est jamais réécrit ; sinon il est refait (nouvelle graine, essai suivant).
 * Lecture en échec ou population vide : rien de figé, l'essai est noté à part.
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
  const trace = { ...tirageMensuel({ sites, auj, quand, graine: graine ?? graineAleatoire(), restauration, releves, depart: depart || departParNom() }), essai: ((avant && avant.essai) || 0) + 1 };
  if (!trace.population) return noterEssai('aucune information « vérifiée » à tirer : contrôle impossible');
  await ecrire(CLE_TRACE, { tirages: garder24({ ...tirages, [mois]: trace }), essais });
  return { deja: false, ...trace };
}

/** Branchement serveur (op garde quoi=controle-du-controle) : tirage, puis une tâche du mois s'il n'est pas « ok ».
 * @param {{ tache?: (t: any, quand: string) => Promise<any> }} [o] */
export async function controleDuControleServeur({ tache } = {}) {
  const { etatLire, etatEcrire } = await import('./_souvenirs.js');
  const { lireSites } = await import('./_sites.js');
  const r = await controleDuControle({ lire: etatLire, ecrire: etatEcrire, lireSites: async () => (await lireSites(etatLire)).liste });
  const mois = dateParis(new Date().toISOString()).slice(0, 7);
  if (!r.ok) {
    const t = texteAlerteMois(r.problemes && r.problemes.length ? r.problemes.slice(0, 3).join(' ; ') : 'tirage pas bon', mois);
    await (tache || (await import('./_garde.js')).tacheGarde)(t, dateParis(new Date().toISOString()));
  }
  return r;
}
