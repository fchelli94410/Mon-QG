// Contrôle du contrôle (V8 du cahier des charges, DC17 du 06/12/2026 ; 3e relecture du 06/12).
//  - Formats : api/_formats.js (SIRET, IBAN, e-mail, date, montant ; hors format = refusé), repris ici pour les valeurs tirées.
//  - Tirage mensuel : 10 informations « vérifiées » (identifiant et mode des sites au statut « vérifié ») tirées au hasard
//    (graine aléatoire, gardée dans la trace : le tirage se refait à l'identique pour le relire). UN tirage par mois, jamais
//    refait : chaque nuit, les informations pas encore confirmées de ce tirage sont revérifiées.
//  - Second moyen : une SECONDE LECTURE du robot faite au moins 20 h plus tard, c.-à-d. un relevé brut (qg_etat « sites:releves »)
//    d'un passage fait au moins 20 h après verifie_le (date de la première vérification de la valeur actuelle,
//    api/_sites.js noterPassage). Jamais la fiche, son historique, la liste de départ (les fiches en viennent) ni le passage
//    qui a posé « vérifié ». Sans relevé postérieur : « non revérifiable », jamais « ok ». Valeur vue gardée dans la trace.
//  - Règles de chaque site relues au moins tous les 12 mois : sites ouverts sans lecture concordante depuis 12 mois (ou jamais).
//  - Restauration : la sauvegarde de nuit est restaurée dans une base vide puis notée (qg_etat « sauvegarde », écrite
//    seulement après une restauration réussie, sauvegarde.yml) ; exigée de moins de 35 jours.
//  - Écarts : gardés OUVERTS d'un mois sur l'autre (journal › ecarts_ouverts) jusqu'à résolution : valeur en écart changée
//    sur la fiche, ou relevé postérieur qui confirme la valeur (et format bon). Modifier un autre champ ne résout rien.
//  - Mois « ok » : tirage complet (10), toutes confirmées (ou écart résolu), aucun écart ouvert (de n'importe quel mois),
//    restauration récente, aucune règle en retard. Des non revérifiables = « contrôle impossible (N) ».
//  - Trace : qg_etat « controle-du-controle ». Lecture en échec, population vide ou de moins de 10 (D186) : aucun tirage figé (essais › « AAAA-MM »).
//  - Alerte : UNE tâche « garde » par mois (source_id « controle-du-controle:AAAA-MM ») ; détail mis à jour ; fermée, elle
//    n'est rouverte que si l'ensemble des écarts ouverts change ; + une ligne du bilan de nuit (api/_bilan_nuit.js).
//  - Hors tirage (pas de second moyen indépendant lisible la nuit sans réseau) : chiffres relus deux fois (noter_chiffre),
//    cases « reçu » LMNP et des sociétés ; écrit dans le « reste » de la ligne V8 de la matrice.
// Fonctions pures testées par tests/controle-du-controle.test.js ; op garde quoi=controle-du-controle (robot « Contrôles de
// nuit », .github/workflows/controles-nuit.yml, sorti du robot de sauvegarde le 07/12).
import { webcrypto } from 'node:crypto';
import { refuserClesFaits } from './_faits.js';
import { statutSite, dateParis, derniereConfirmation, CLE_RELEVES } from './_sites.js';
import { valeurEtat } from './_etat.js';
import { identifiantHorsFormat, normaliser, memeValeur, comparerChamp } from './_formats.js';

export const CLE_TRACE = 'controle-du-controle';
export { CLE_RELEVES };
export const NB_TIRAGE = 10;
export const JOURS_RESTAURATION = 35;
const CHAMPS = ['identifiant', 'mode'];
const egal = memeValeur; // règle de comparaison unique (api/_formats.js), la même que noterPassage
/** Délai minimal entre la vérification et la seconde lecture : une durée, pas un changement de jour. */
export const DELAI_SECONDE_LECTURE_H = 20;
const jour = (iso) => (iso ? dateParis(String(iso)) : '');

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
    for (const champ of CHAMPS) l.push({ id: `site:${s.id}:${champ}`, site: s.id, nom: s.site, champ, valeur: String(s[champ] || '').normalize('NFC'), verifie_le: s.verifie_le });
  }
  return l.sort((a, b) => a.id.localeCompare(b.id));
}

/** Relevés d'un site (forme ancienne : un seul objet ; forme actuelle : liste datée). @param {any} r @returns {any[]} */
const relevesDe = (r) => (Array.isArray(r) ? r : r && typeof r === 'object' && r.le ? [r] : []);
/** Dernier relevé du site fait au moins 20 h après `apres`, avec une valeur pour `champ`. */
const releveApres = (releves, site, champ, apres) => relevesDe(releves && releves[site])
  .filter((r) => r && r.le && apres && Date.parse(String(r.le)) - Date.parse(String(apres)) >= DELAI_SECONDE_LECTURE_H * 3600e3 && String(r[champ] ?? '').trim())
  .sort((a, b) => String(b.le).localeCompare(String(a.le)))[0] || null;

/**
 * Second moyen : seconde lecture du robot faite au moins 20 h après la première vérification de la valeur actuelle.
 * @param {any} info @param {{ releves?: Record<string, any> }} sources
 * @returns {{ resultat: 'confirmé' | 'écart' | 'non revérifiable', source: string | null, valeur_source: string | null, le_source: string | null, raison: string }}
 */
export function secondMoyen(info, { releves = {} } = {}) {
  const f = info.champ === 'identifiant' ? identifiantHorsFormat(info.valeur) : null;
  if (f) return { resultat: 'écart', source: 'contrôle de format', valeur_source: null, le_source: null, raison: `valeur hors format : ${f}` };
  const r = releveApres(releves, info.site, info.champ, info.verifie_le);
  if (!r) return { resultat: 'non revérifiable', source: null, valeur_source: null, le_source: null, raison: 'aucune seconde lecture du robot au moins 20 h après la vérification' };
  const base = { source: 'seconde lecture du robot', valeur_source: String(r[info.champ]), le_source: String(r.le) };
  const c = comparerChamp(info.champ, r[info.champ], info.valeur); // V8 (07/12) : même règle que noterPassage (modes équivalents)
  if (c === 'non comparable') return { resultat: 'non revérifiable', ...base, raison: `${info.champ} relu « ${r[info.champ]} » le ${jour(r.le)} : pas comparable à « ${info.valeur} » (hors de la liste des modes équivalents)` };
  if (c === 'différent') return { resultat: 'écart', ...base, raison: `${info.champ} « ${info.valeur} » marqué vérifié, mais la seconde lecture du robot du ${jour(r.le)} dit « ${r[info.champ]} »` };
  return { resultat: 'confirmé', ...base, raison: `même valeur relue par le robot le ${jour(r.le)}` };
}

/** Sites ouverts sans lecture concordante depuis plus de 12 mois (ou jamais). @param {any[]} sites @param {string} auj */
export function reglesARelire(sites, auj) {
  return (sites || []).filter((s) => !s.clos && statutSite({ verifie_le: derniereConfirmation(s) }, auj) !== 'vérifié')
    .map((s) => ({ id: s.id, site: s.site, derniere_lecture: derniereConfirmation(s) ? dateParis(derniereConfirmation(s)) : null }));
}

// ---------- Écarts ----------
/** Clé d'un écart : information + valeur en écart (un doublon, avec ou sans suffixe, a la même clé). @param {any} e */
export const cleEcart = (e) => `${e.id}|${normaliser(e.valeur)}`;
const texteEcart = (e) => `${e.nom} · ${e.champ} : ${e.raison}`;

/**
 * Revérifie des écarts ouverts (tous mois confondus). Résolu seulement si la valeur en écart a changé sur la fiche (ou le
 * site est clos ou retiré), ou si un relevé postérieur à sa découverte confirme la valeur (format bon). Modifier un autre
 * champ ne résout rien. @param {any[]} ouverts @param {{ sites: any[], quand: string, releves?: any }} o
 */
export function reverifierEcarts(ouverts, { sites, quand, releves = {} }) {
  const restent = [], resolus = [];
  for (const e of ouverts || []) {
    const s = (sites || []).find((x) => x.id === e.site);
    if (!s || s.clos) { resolus.push({ ...e, resolu_le: quand, comment: 'site retiré ou compte clos' }); continue; }
    if (!egal(s[e.champ], e.valeur)) { resolus.push({ ...e, resolu_le: quand, comment: `valeur corrigée sur la fiche (« ${s[e.champ] || ''} »)` }); continue; }
    const f = e.champ === 'identifiant' ? identifiantHorsFormat(e.valeur) : null;
    const r = releveApres(releves, e.site, e.champ, e.trouve_le);
    if (!f && r && comparerChamp(e.champ, r[e.champ], e.valeur) === 'même') { resolus.push({ ...e, resolu_le: quand, comment: `valeur relue par le robot le ${jour(r.le)}` }); continue; }
    restent.push({ ...e, revu_le: quand });
  }
  return { restent, resolus };
}

/** Ajoute des écarts sans doublon (même clé). @param {any[]} liste @param {any[]} nouveaux */
const ajouterEcarts = (liste, nouveaux) => { const m = new Map(liste.map((e) => [cleEcart(e), e])); for (const e of nouveaux) if (!m.has(cleEcart(e))) m.set(cleEcart(e), e); return [...m.values()]; };

// ---------- Tirage du mois ----------
/**
 * Évalue (pur) le tirage du mois : informations tirées (déjà tirées, ou nouvelles si `tirees` est vide), écarts ouverts,
 * restauration, règles. @param {{ sites: any[], auj: string, quand: string, graine: number, restauration?: string | null, releves?: Record<string, any>, n?: number, tirees?: any[] | null, ecartsOuverts?: any[] }} o
 */
export function tirageMensuel({ sites, auj, quand, graine, restauration = null, releves = {}, n = NB_TIRAGE, tirees = null, ecartsOuverts = [] }) {
  const mois = String(auj).slice(0, 7);
  const population = informationsVerifiees(sites, auj), pop = new Map(population.map((i) => [i.id, i]));
  const ouvertes = new Set(ecartsOuverts.map(cleEcart));
  const evaluer = (t) => {
    if (t.resultat === 'confirmé') return t; // une confirmation reste acquise
    if (t.resultat === 'écart' || t.resultat === 'écart résolu') return { ...t, resultat: ouvertes.has(cleEcart(t)) ? 'écart' : 'écart résolu' };
    const i = pop.get(t.id);
    if (!i || !egal(i.valeur, t.valeur)) return { ...t, raison: 'n’est plus marquée « vérifiée » avec cette valeur : non revérifiable ce mois-ci' };
    return { ...t, ...secondMoyen(i, { releves }), revu_le: quand };
  };
  const liste = tirees && tirees.length ? tirees.map(evaluer)
    : tirer(population, n, graine).map((i) => ({ id: i.id, site: i.site, nom: i.nom, champ: i.champ, valeur: i.valeur, ...secondMoyen(i, { releves }), trouve_le: quand }));
  const nonRev = liste.filter((t) => t.resultat === 'non revérifiable');
  const nuit = etatDeNuit({ sites, auj, quand, restauration }), regles = nuit.regles_a_relire, restOk = nuit.restauration.ok;
  const ecartsNouveaux = liste.filter((t) => t.resultat === 'écart' && !ouvertes.has(cleEcart(t))).map((t) => ({ ...t, mois, trouve_le: t.trouve_le || quand }));
  const tousOuverts = ajouterEcarts(ecartsOuverts, ecartsNouveaux);
  const problemes = [...new Set([
    ...(population.length || (tirees && tirees.length) ? [] : ['aucune information « vérifiée » à tirer : contrôle impossible']),
    ...(liste.length < n ? [`seulement ${liste.length} information(s) « vérifiée(s) » tirée(s) (${n} attendues)`] : []),
    ...tousOuverts.map(texteEcart),
    ...(nonRev.length ? [`contrôle impossible (${nonRev.length}) : information(s) tirée(s) sans seconde lecture du robot au moins 20 h après la vérification`] : []),
    ...nuit.problemes
  ])];
  return {
    mois, graine, tire_le: quand, population: population.length, tirees: liste, ecarts_ouverts: tousOuverts,
    ecarts: tousOuverts.length, non_reverifiables: nonRev.length, regles_a_relire: regles, restauration: nuit.restauration, nuit,
    ok: liste.length === n && liste.every((t) => t.resultat === 'confirmé' || t.resultat === 'écart résolu') && !tousOuverts.length && restOk && !regles.length,
    problemes
  };
}

/**
 * Ce qui se réévalue CHAQUE nuit, même pour un mois « ok » : restauration de moins de 35 jours, règles des sites relues.
 * @param {{ sites: any[], auj: string, quand: string, restauration?: string | null }} o
 */
export function etatDeNuit({ sites, auj, quand, restauration = null }) {
  const regles = reglesARelire(sites, auj);
  const jours = restauration ? Math.floor((Date.parse(auj) - Date.parse(dateParis(restauration))) / 864e5) : null;
  const restOk = jours !== null && jours >= 0 && jours <= JOURS_RESTAURATION;
  const problemes = [
    ...(restOk ? [] : [restauration ? `dernière restauration de sauvegarde il y a ${jours} jours (plus de ${JOURS_RESTAURATION})` : 'aucune restauration de sauvegarde notée']),
    ...(regles.length ? [`${regles.length} site(s) aux règles non relues depuis 12 mois`] : [])
  ];
  return { le: quand, restauration: { le: restauration || null, jours, ok: restOk }, regles_a_relire: regles, ok: !problemes.length, problemes };
}

/**
 * Alerte (lisible par Franck), ou null : écart ouvert (de n'importe quel mois), tirage du mois pas « ok », impossible ou
 * absent (à partir du 3). @param {any} journal valeur de qg_etat « controle-du-controle » @param {string} auj
 */
export function alerteDuMois(journal, auj) {
  const mois = String(auj).slice(0, 7), t = journal && journal.tirages && journal.tirages[mois];
  const ouverts = ((journal && journal.ecarts_ouverts) || []).map(texteEcart);
  if (t) {
    const nuit = t.nuit && !t.nuit.ok ? t.nuit.problemes || [] : []; // réévalué chaque nuit, même pour un mois « ok »
    if (t.ok && !ouverts.length && !nuit.length) return null;
    return `contrôle du contrôle de ${mois} pas bon : ${[...new Set([...ouverts, ...nuit, ...(t.ok ? [] : t.problemes || [])])].slice(0, 4).join(' ; ') || 'raison non écrite'}`;
  }
  const essai = journal && journal.essais && journal.essais[mois];
  const absent = essai ? `contrôle du contrôle de ${mois} impossible : ${essai.probleme}` : Number(String(auj).slice(8, 10)) >= 3 ? `aucun tirage du contrôle du contrôle tracé pour ${mois}` : null;
  if (ouverts.length) return [`écart(s) ouvert(s) : ${ouverts.slice(0, 3).join(' ; ')}`, absent].filter(Boolean).join(' ; ');
  return absent;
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
/** Fond de l'alerte : l'ensemble des écarts ouverts (clés), sans compteur ni durée. @param {any} journal */
export const fondAlerte = (journal) => ((journal && journal.ecarts_ouverts) || []).map(cleEcart).sort().join(' ; ');

/**
 * Une seule tâche par mois : créée la première fois ; ensuite son détail est mis à jour (un nouvel essai si la tâche a été
 * modifiée entre-temps) ; fermée, elle n'est rouverte que si le fond (ensemble des écarts ouverts) a changé. Si une tâche
 * ouverte du même titre existe déjà, c'est elle qui est mise à jour. Cœur injectable (tests).
 * @param {{ titre: string, detail: string, source_id: string }} t @param {string} quand
 * @param {{ creerTache: (d: any) => Promise<any>, rouvrirTache: (id: string) => Promise<any>, base: { modifier: (table: string, id: string, patch: any, v?: number) => Promise<any>, lire: (table: string, f: any) => Promise<any[]> } }} k
 * @param {{ fond?: string, fondAvant?: string | null }} [o]
 */
export async function tacheDuMois(t, quand, k, { fond = '', fondAvant = null } = {}) {
  const creer = () => k.creerTache({ titre: t.titre, detail: t.detail, date: quand, source: 'garde', source_id: t.source_id, forcer: true });
  const r = await creer();
  if (!r || r.action === 'cree' || !r.tache) return { action: (r && r.action) || 'rien', tache: r && r.tache };
  const majDetail = async (x) => {
    if (x.detail === t.detail && x.titre === t.titre) return x;
    try { return await k.base.modifier('qg_taches', x.id, { detail: t.detail, titre: t.titre }, x.version); }
    catch (e) {
      if (!(e && e.concurrence)) throw e;
      const frais = await creer(); // relue
      return k.base.modifier('qg_taches', frais.tache.id, { detail: t.detail, titre: t.titre }, frais.tache.version);
    }
  };
  const x = r.tache;
  if (x.statut === 'ouverte') { const m = await majDetail(x); return { action: m === x ? 'inchangee' : 'mise_a_jour', tache: m }; }
  if (fondAvant !== null && fond === fondAvant) return { action: 'inchangee', tache: x }; // fermée, même fond : reste fermée
  try { await k.rouvrirTache(x.id); }
  catch (e) { // une tâche ouverte du même titre existe déjà : c'est elle qui est mise à jour
    const ouvertes = await k.base.lire('qg_taches', { titre: t.titre, statut: 'ouverte' }).catch(() => []);
    if (!ouvertes.length) throw e;
    return { action: 'mise_a_jour', tache: await majDetail(ouvertes[0]) };
  }
  const frais = await creer(); // relue après réouverture (nouvelle version)
  return { action: 'rouverte', tache: await majDetail(frais.tache) };
}

/** Journal lu sans la date « _maj » ajoutée par etatLire. @param {any} v */
const journalDe = (v) => Object.fromEntries(Object.entries(valeurEtat(v) || {}).filter(([k]) => !k.startsWith('_')));
const garder24 = (o) => Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => a.localeCompare(b)).slice(-24));

/**
 * Contrôle de la nuit. Mois « ok » : jamais réécrit (les écarts ouverts d'autres mois restent revérifiés). Sinon : écarts
 * ouverts revérifiés d'abord, puis le tirage du mois (tiré une seule fois) est réévalué. Lecture en échec ou population
 * vide sans tirage : rien de figé, l'essai est noté à part.
 * Écriture avec contrôle de version : deux lancements le même soir ne font jamais deux graines.
 * @param {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any, majAvant?: string | null) => Promise<any>, lireSites: () => Promise<any[]>, graine?: number, maintenant?: Date }} o
 */
export async function controleDuControle(o) {
  try { return await uneNuit(o); }
  catch (e) { if (!(e && e.conflitVersion)) throw e; return uneNuit(o); } // un autre lancement a écrit : on relit (même graine)
}
/** @param {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any, majAvant?: string | null) => Promise<any>, lireSites: () => Promise<any[]>, graine?: number, maintenant?: Date }} o */
async function uneNuit({ lire, ecrire, lireSites, graine, maintenant = new Date() }) {
  const quand = maintenant.toISOString(), auj = dateParis(quand), mois = auj.slice(0, 7);
  const brut = await lire(CLE_TRACE), majAvant = (brut && brut._maj) || null;
  const journal = journalDe(brut);
  const tirages = journal.tirages && typeof journal.tirages === 'object' ? journal.tirages : {};
  const essais = journal.essais && typeof journal.essais === 'object' ? journal.essais : {};
  const avant = tirages[mois];
  const ecrireJournal = (o) => ecrire(CLE_TRACE, { ...journal, tirages, essais, ...o }, majAvant); // refusé si écrit entre-temps
  // 07/12 (robot rouge, HTTP 500) : UNE seule écriture par nuit sur la version lue. Population vide : les écarts revus et
  // l'essai partaient en deux écritures sur la même version (la 2e refusée « journal écrit entre-temps », 2 fois = 500).
  const noterEssai = async (probleme, autres = {}) => {
    await ecrireJournal({ ...autres, essais: garder24({ ...essais, [mois]: { n: ((essais[mois] && essais[mois].n) || 0) + 1, dernier: quand, probleme } }) });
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
  const rev = reverifierEcarts(journal.ecarts_ouverts || [], { sites, quand, releves });
  const resolus = [...(journal.ecarts_resolus || []), ...rev.resolus].slice(-50);
  const corriges = resolus.filter((e) => jour(e.resolu_le).slice(0, 7) === mois || e.mois === mois).length;
  const bilanCorriges = corriges ? { ecarts_corriges: corriges, bilan: `${corriges} écart${corriges > 1 ? 's' : ''} trouvé${corriges > 1 ? 's' : ''} puis corrigé${corriges > 1 ? 's' : ''}` } : {};
  if (avant && avant.ok) { // tirage gardé ; restauration et règles réévaluées chaque nuit
    const garde = { ...avant, ...bilanCorriges, nuit: etatDeNuit({ sites, auj, quand, restauration }) };
    await ecrireJournal({ tirages: garder24({ ...tirages, [mois]: garde }), ecarts_ouverts: rev.restent, ecarts_resolus: resolus });
    return { deja: true, ...garde, ecarts_ouverts: rev.restent };
  }
  const t = tirageMensuel({ sites, auj, quand, graine: avant ? avant.graine : graine ?? graineAleatoire(), restauration, releves, tirees: avant ? avant.tirees : null, ecartsOuverts: rev.restent });
  if (!avant && !t.tirees.length) return noterEssai('aucune information « vérifiée » à tirer : contrôle impossible', { ecarts_ouverts: rev.restent, ecarts_resolus: resolus });
  // point 37 (14/12, D186) : moins de NB_TIRAGE informations vérifiées = aucun tirage figé (un tirage figé à 8 ne pourrait plus
  // être « ok » de tout le mois, un seul tirage par mois) ; nouvel essai chaque nuit, alerte du mois avec la raison
  if (!avant && t.tirees.length < NB_TIRAGE) return noterEssai(`seulement ${t.tirees.length} information(s) « vérifiée(s) » (${NB_TIRAGE} attendues) : tirage pas encore fait`, { ecarts_ouverts: t.ecarts_ouverts, ecarts_resolus: resolus }); // un écart vu cette nuit reste ouvert et signalé
  const trace = { ...t, ...bilanCorriges, tire_le: avant ? avant.tire_le : quand, revu_le: quand, revues: ((avant && avant.revues) || 0) + 1 };
  await ecrireJournal({ tirages: garder24({ ...tirages, [mois]: trace }), ecarts_ouverts: t.ecarts_ouverts, ecarts_resolus: resolus });
  return { deja: false, ...trace };
}

/**
 * Écriture conditionnelle dans qg_etat : seulement si la ligne n'a pas changé depuis la lecture (date « maj » identique),
 * ou création seulement si elle n'existe pas. Sinon : erreur conflitVersion.
 * @param {(path: string, o?: any) => Promise<any>} sb @param {string} k @param {any} valeur @param {string | null | undefined} majAvant
 */
export async function ecrireSiInchange(sb, k, valeur, majAvant) {
  refuserClesFaits([k]); // lot base 1
  const maj = new Date().toISOString(), conflit = () => Object.assign(new Error('journal écrit entre-temps'), { conflitVersion: true });
  if (majAvant) {
    const r = await sb(`qg_etat?cle=eq.${encodeURIComponent(k)}&maj=eq.${encodeURIComponent(majAvant)}`, { method: 'PATCH', body: { valeur, maj }, prefer: 'return=representation' });
    if (!Array.isArray(r) || !r.length) throw conflit();
    return;
  }
  try { await sb('qg_etat', { method: 'POST', body: [{ cle: k, valeur, maj }], prefer: 'return=minimal' }); }
  catch (e) { if (/ 409 /.test(String(e && e.message))) throw conflit(); throw e; }
}

/**
 * L'alerte du mois a disparu : la tâche encore ouverte est mise à jour (« Résolu le … »), jamais créée.
 * @param {{ titre: string, source_id: string }} t @param {string} auj @param {{ base: { lire: (table: string, f: any) => Promise<any[]>, modifier: (table: string, id: string, patch: any, v?: number) => Promise<any> } }} k
 */
export async function tacheResolue(t, auj, k) {
  const [x] = (await k.base.lire('qg_taches', { source_id: t.source_id })).filter((y) => y.statut === 'ouverte');
  if (!x) return { action: 'rien' };
  const detail = `Résolu le ${auj.split('-').reverse().join('/')} : plus rien à regarder pour ce mois.`;
  if (x.detail === detail) return { action: 'inchangee', tache: x };
  return { action: 'resolue', tache: await k.base.modifier('qg_taches', x.id, { detail }, x.version) };
}

/** Branchement serveur (op garde quoi=controle-du-controle) : contrôle, puis la tâche du mois (créée, mise à jour, rouverte,
 * ou « résolu le … » quand l'alerte disparaît) et alertes[mois].
 * @param {{ tache?: (t: any, quand: string, o: { fond: string, fondAvant: string | null, resolu?: boolean }) => Promise<any> }} [o] */
export async function controleDuControleServeur({ tache } = {}) {
  const { etatLire, lireMemoire } = await import('./_souvenirs.js');
  const { lireSites } = await import('./_sites.js');
  const ecrire = (k, v, majAvant) => ecrireSiInchange(lireMemoire, k, v, majAvant);
  const r = await controleDuControle({ lire: etatLire, ecrire, lireSites: async () => (await lireSites(etatLire)).liste });
  const auj = dateParis(new Date().toISOString()), mois = auj.slice(0, 7);
  const brut = await etatLire(CLE_TRACE), journal = journalDe(brut);
  const m = alerteDuMois(journal, auj), alertes = journal.alertes || {}, active = typeof alertes[mois] === 'string';
  if (!m && !active) return r;
  const t = texteAlerteMois(m || 'résolu', mois), fond = fondAlerte(journal), fondAvant = active ? alertes[mois] : null;
  if (tache) await tache(t, auj, { fond, fondAvant, resolu: !m });
  else {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (coeurActif()) {
      const k = /** @type {any} */ ((await import('./_coeur/index.js')).coeur({ qui: 'garde' }));
      if (!m) await tacheResolue(t, auj, k);
      else {
        const x = await tacheDuMois(t, auj, k, { fond, fondAvant });
        if (x.action === 'cree' && x.tache) await (await import('./_coeur/miroir.js')).copierTache(x.tache, 'creee').catch(() => {});
      }
    }
  }
  await ecrire(CLE_TRACE, { ...journal, alertes: garder24({ ...alertes, [mois]: m ? fond : null }) }, (brut && brut._maj) || null).catch((e) => { if (!e.conflitVersion) throw e; });
  return r;
}
