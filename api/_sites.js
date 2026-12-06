// Tableau des sites et onglet « Ce qu'on va chercher » (COL14, V7 du cahier ; prompt du 06/12, section F, points 28 à 34).
// L'outil est la seule source : une ligne par site, 7 champs dans cet ordre : Site ; Adresse de connexion (page de login
// exacte) ; Identifiant ; Mode de connexion ; Module concerné ; Source de paiement ; « Description » (colonne de Franck).
//  - AUCUNE colonne mot de passe (SEC3, SEC4, DC18) : un champ qui ressemble à un mot de passe ou à un code est refusé à
//    l'écriture (saisieInterdite de pc/seance.mjs pour les noms de champs, motif « mot de passe : … » pour les valeurs).
//  - « Description » appartient à Franck : gardée à part (qg_etat « sites:descriptions »), écrite seulement par son action
//    « description » telle quelle, jamais modifiée, effacée, commentée ni lue pour une décision ; recopiée octet pour octet
//    dans chaque extraction (extractionWord, enDocx).
//  - Statuts posés par le code seulement (V2) : « non vérifié » à l'ajout, « vérifié » après un passage du robot qui a vu
//    le même identifiant et le même mode, « à revérifier » après une modification à la main, un écart vu au passage ou
//    12 mois sans passage (DC18), « compte clos » au retrait (date + raison, historique gardé). Aucun statut n'est accepté
//    en entrée.
//  - Chaque case de collecte « toi », « mail » ou « robot:… » de config/gestion.json et config/lmnp.json renvoie à un site
//    (rattachement choisi dans l'outil, sinon nom du site lu dans « ou » ou dans « robot:<site> ») ; une case sans site est
//    un manque visible, jamais une erreur muette.
// Données réelles dans qg_etat (« sites:liste », « sites:descriptions »), jamais dans git. Fonctions pures testées par
// tests/tableau-sites.test.js ; op `sites` de api/home.js (écran public/sites.html).
import { createRequire } from 'node:module';
import { saisieInterdite } from '../pc/seance.mjs';
import { lireZip } from './_zip.js';
import { valeurEtat } from './_etat.js';

const req = createRequire(import.meta.url);
const CONFIG = () => ({ gestion: req('../config/gestion.json'), lmnp: req('../config/lmnp.json') });

export const COLONNES = /** @type {const} */ ([
  ['site', 'Site'], ['connexion', 'Adresse de connexion'], ['identifiant', 'Identifiant'], ['mode', 'Mode de connexion'],
  ['module', 'Module concerné'], ['paiement', 'Source de paiement'], ['description', 'Description']
]);
export const CHAMPS_OUTIL = ['site', 'connexion', 'identifiant', 'mode', 'module', 'paiement']; // tenus par l'outil
export const CINQ_CHAMPS = ['connexion', 'identifiant', 'mode', 'module', 'paiement']; // à remplir pour qu'un site soit complet
export const STATUTS = ['non vérifié', 'vérifié', 'à revérifier', 'compte clos'];
export const TITRE_WORD = 'Collecte compta 2026 - sites et sources';
export const CLE_LISTE = 'sites:liste', CLE_DESCRIPTIONS = 'sites:descriptions';
const MODULES_FIXES = ['fci', 'chelsy', 'perso', 'autre'];
const LONGUEUR = { site: 80, connexion: 300, identifiant: 120, mode: 80, module: 40, paiement: 120 };
// valeur qui contient un secret écrit : « mot de passe : xx », « mdp=xx », « code : 1234 », « PIN 1234 »…
const SECRET_VALEUR = /(mot\s*de\s*passe|password|passwd|pass\b|mdp|pwd|code(\s*(secret|pin|confidentiel|sms|d.acc[eè]s))?|\bpin|otp)\s*[:=]|\bpin\s*\d{4}/i;

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plat = (s) => norm(s).replace(/[^a-z0-9]+/g, '');
const ajouterMois = (iso, n) => { const [a, m, j] = iso.slice(0, 10).split('-').map(Number); const t = new Date(Date.UTC(a, m - 1 + n, 1)); const fin = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(j, fin)).padStart(2, '0')}`; };

/** Modules permis pour un site : fci, chelsy, perso, autre, ou lmnp:<bien> d'un bien de config/lmnp.json. */
export function modulesPermis(config = CONFIG()) {
  return [...MODULES_FIXES, ...config.lmnp.biens.map((/** @type {any} */ b) => `lmnp:${b.id}`)];
}

/**
 * Contrôle d'une saisie de site (ajout ou modification). Refuse tout champ inconnu (un nom de champ qui ressemble à un
 * mot de passe, un code ou un statut reçoit un message clair) et toute valeur qui contient un secret écrit.
 * @param {Record<string, any>} entree @param {{ partiel?: boolean, modules?: string[] }} [o]
 * @returns {{ erreur: string } | { valeurs: Record<string, string> }}
 */
export function controlerSaisie(entree, { partiel = false, modules = modulesPermis() } = {}) {
  if (!entree || typeof entree !== 'object' || Array.isArray(entree)) return { erreur: 'fiche illisible' };
  /** @type {Record<string, string>} */
  const valeurs = {};
  for (const [k, v] of Object.entries(entree)) {
    if (k === 'description') return { erreur: 'la colonne « Description » est à Franck : elle s’écrit seule, par son action « description »' };
    if (/statut|verifi|clos/i.test(k)) return { erreur: 'le statut est posé par l’outil seulement (V2), jamais à la main' };
    if (!CHAMPS_OUTIL.includes(k)) return { erreur: saisieInterdite({ name: k }) ? `champ « ${k} » refusé : aucun mot de passe ni code n’est gardé (SEC3)` : `champ « ${k} » inconnu` };
    if (v != null && typeof v !== 'string') return { erreur: `champ « ${k} » illisible` };
    const t = String(v ?? '').trim();
    if (t.length > LONGUEUR[k]) return { erreur: `champ « ${k} » trop long (${LONGUEUR[k]} caractères au plus)` };
    if (SECRET_VALEUR.test(t)) return { erreur: `champ « ${k} » refusé : il contient un mot de passe ou un code (SEC3), à garder dans un gestionnaire de mots de passe` };
    valeurs[k] = t;
  }
  if (!partiel && !valeurs.site) return { erreur: 'il manque le nom du site' };
  if ('site' in valeurs && !valeurs.site) return { erreur: 'le nom du site ne peut pas être vide' };
  if (!partiel && !valeurs.module) return { erreur: 'il manque le module concerné' };
  if (valeurs.module && !modules.includes(valeurs.module)) return { erreur: `module « ${valeurs.module} » inconnu (${modules.join(', ')})` };
  if (valeurs.connexion && !/^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+)$/i.test(valeurs.connexion)) return { erreur: 'adresse de connexion illisible : l’adresse exacte de la page de connexion (https://…) ou mailto:' };
  return { valeurs };
}

const historique = (s, le, quoi) => [...(s.historique || []), { le, quoi }].slice(-200);
const idDe = (nom) => 's-' + (plat(nom).slice(0, 40) || 'site');

/** Ajoute un site : commence « non vérifié ». @param {any[]} liste @param {Record<string, any>} entree @param {string} le */
export function ajouterSite(liste, entree, le, o = {}) {
  const c = controlerSaisie(entree, o);
  if ('erreur' in c) return c;
  const id = idDe(c.valeurs.site);
  if (liste.some((s) => s.id === id)) return { erreur: `le site « ${c.valeurs.site} » existe déjà${liste.find((s) => s.id === id).clos ? ' (compte clos)' : ''}` };
  const site = { id, ...Object.fromEntries(CHAMPS_OUTIL.map((k) => [k, c.valeurs[k] || ''])), cases: [], docs: [], ajoute_le: le, modifie_le: null, verifie_le: null, ecart_le: null, clos: null, historique: [{ le, quoi: 'ajouté (non vérifié)' }] };
  return { liste: [...liste, site], site };
}

/** Modifie les champs de l'outil (jamais la Description) : le site repasse « à revérifier ». */
export function modifierSite(liste, id, entree, le, o = {}) {
  const s = liste.find((x) => x.id === id);
  if (!s) return { erreur: 'site inconnu' };
  if (s.clos) return { erreur: 'compte clos : rien à modifier' };
  const c = controlerSaisie(entree, { ...o, partiel: true });
  if ('erreur' in c) return c;
  const changes = Object.keys(c.valeurs).filter((k) => c.valeurs[k] !== s[k]);
  if (!changes.length) return { liste, site: s };
  const site = { ...s, ...c.valeurs, modifie_le: le, historique: historique(s, le, `modifié à la main : ${changes.map((k) => `${k} « ${s[k]} » → « ${c.valeurs[k]} »`).join(', ')} (à revérifier)`) };
  return { liste: liste.map((x) => (x.id === id ? site : x)), site };
}

/** Retire un site : « compte clos » daté avec sa raison ; la fiche et l'historique restent. */
export function retirerSite(liste, id, raison, le) {
  const s = liste.find((x) => x.id === id);
  if (!s) return { erreur: 'site inconnu' };
  if (s.clos) return { erreur: 'compte déjà clos' };
  const r = String(raison || '').trim();
  if (!r) return { erreur: 'il manque la raison du retrait' };
  if (SECRET_VALEUR.test(r)) return { erreur: 'raison refusée : elle contient un mot de passe ou un code (SEC3)' };
  const site = { ...s, clos: { le, raison: r.slice(0, 300) }, historique: historique(s, le, `compte clos : ${r.slice(0, 300)}`) };
  return { liste: liste.map((x) => (x.id === id ? site : x)), site };
}

/** Rattache une case de collecte à un site (et la retire des autres sites). */
export function rattacherCase(liste, id, cle, le) {
  const s = liste.find((x) => x.id === id);
  if (!s || s.clos) return { erreur: s ? 'compte clos' : 'site inconnu' };
  if (!/^[a-z0-9_-]+\|[a-z0-9_-]+\|[a-z0-9_-]+$/i.test(String(cle || ''))) return { erreur: 'case illisible' };
  return { liste: liste.map((x) => (x.id === id ? { ...x, cases: [...new Set([...(x.cases || []), cle])], historique: historique(x, le, `case ${cle} rattachée`) } : (x.cases || []).includes(cle) ? { ...x, cases: x.cases.filter((c) => c !== cle), historique: historique(x, le, `case ${cle} rattachée à ${s.site}`) } : x)) };
}

/** Document attendu propre au site (fiche « documents attendus par an »), quand aucune case de config ne le couvre. */
export function ajouterDocSite(liste, id, doc, le, o = {}) {
  const s = liste.find((x) => x.id === id);
  if (!s || s.clos) return { erreur: s ? 'compte clos' : 'site inconnu' };
  const type = String((doc && doc.type) || '').trim(), nombre = Number(doc && doc.nombre), module = String((doc && doc.module) || s.module);
  if (!type || type.length > 120 || SECRET_VALEUR.test(type)) return { erreur: 'type de document illisible' };
  if (!['mois', 'trimestre', 'an', 'unique'].includes(doc && doc.freq)) return { erreur: 'fréquence : mois, trimestre, an ou unique' };
  if (!Number.isInteger(nombre) || nombre < 0 || nombre > 366) return { erreur: 'nombre attendu sur l’année illisible' };
  if (!(o.modules || modulesPermis()).includes(module)) return { erreur: `module « ${module} » inconnu` };
  const d = { id: 'd' + (s.docs || []).length, type, freq: doc.freq, nombre, module };
  return { liste: liste.map((x) => (x.id === id ? { ...x, docs: [...(x.docs || []), d], historique: historique(x, le, `document attendu ajouté : ${type}`) } : x)) };
}

/**
 * Passage du robot (code seulement, jamais l'écran) : identifiant et mode vus sur le site comparés à la fiche.
 * Identiques → « vérifié » à cette date ; différents → écart noté, « à revérifier ». @param {{ identifiant?: string, mode?: string }} vu
 */
export function noterPassage(liste, id, vu, le) {
  const s = liste.find((x) => x.id === id);
  if (!s || s.clos) return { erreur: s ? 'compte clos' : 'site inconnu' };
  const ecarts = ['identifiant', 'mode'].filter((k) => norm(String((vu || {})[k] ?? '').trim()) !== norm(s[k]));
  const site = ecarts.length
    ? { ...s, ecart_le: le, historique: historique(s, le, `passage : écart sur ${ecarts.join(' et ')} (à revérifier)`) }
    : { ...s, verifie_le: le, historique: historique(s, le, 'passage : identifiant et mode de connexion vérifiés') };
  return { liste: liste.map((x) => (x.id === id ? site : x)), site, ecarts };
}

/** Statut calculé (V2, DC18). @param {any} s @param {string} auj AAAA-MM-JJ */
export function statutSite(s, auj) {
  if (s.clos) return 'compte clos';
  if (s.ecart_le && (!s.verifie_le || s.ecart_le >= s.verifie_le)) return 'à revérifier';
  if (!s.verifie_le) return 'non vérifié';
  if (s.modifie_le && s.modifie_le > s.verifie_le) return 'à revérifier';
  if (auj > ajouterMois(s.verifie_le, 12)) return 'à revérifier';
  return 'vérifié';
}

const manquants = (s) => CINQ_CHAMPS.filter((k) => !String(s[k] || '').trim());

/** Tableau de l'écran : une ligne par site (ouverts d'abord), 6 champs de l'outil + statut ; la Description est jointe telle quelle pour l'affichage. */
export function tableauSites(liste, descriptions, auj) {
  return [...liste].sort((a, b) => Number(!!a.clos) - Number(!!b.clos) || a.site.localeCompare(b.site, 'fr')).map((s) => ({
    id: s.id, ...Object.fromEntries(CHAMPS_OUTIL.map((k) => [k, s[k] || ''])), description: Object.prototype.hasOwnProperty.call(descriptions || {}, s.id) ? descriptions[s.id] : '',
    statut: statutSite(s, auj), champsManquants: manquants(s), verifie_le: s.verifie_le, clos: s.clos, cases: s.cases || [], docs: s.docs || [], historique: (s.historique || []).slice(-10)
  }));
}

// ---------- Cases de collecte de la configuration ----------
const FREQ = { mois: 'mensuel', trimestre: 'trimestriel', an: 'annuel', 'an+1': 'annuel (année suivante)', 'an-1': 'annuel (année précédente)', unique: 'une fois', cumul: 'cumul' };
/** Nombre attendu sur l'année `an` d'après la fréquence (parAn compris). unique et cumul : 0 (pas un papier de l'année). */
export function attendusAn(doc, an) {
  const d = doc.parAn && doc.parAn[an] ? { ...doc, ...doc.parAn[an] } : doc;
  if (d.absent) return 0;
  if (d.freq === 'mois') return (Array.isArray(d.mois) ? d.mois : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).length;
  if (d.freq === 'trimestre') return 4;
  if (d.freq === 'an' || d.freq === 'an+1' || d.freq === 'an-1') return 1;
  return 0;
}
export const besoinSite = (collecte) => collecte === 'toi' || collecte === 'mail' || /^robot:/.test(String(collecte || ''));

/** Toutes les cases « toi », « mail » et « robot:… » de config/gestion.json et config/lmnp.json, avec leur clé unique. */
export function casesDeCollecte(an, config = CONFIG()) {
  const l = [];
  for (const [sid, soc] of Object.entries(config.gestion.societes)) {
    for (const gr of /** @type {any} */ (soc).groupes) for (const d of gr.docs) {
      l.push({ cle: `${sid}|${gr.id}|${d.id}`, module: MODULES_FIXES.includes(sid) ? sid : 'autre', moduleNom: `${/** @type {any} */ (soc).nom} › ${gr.nom}`, nom: d.nom, freq: d.freq, frequence: FREQ[d.freq] || d.freq, collecte: d.collecte || '', ou: d.ou || '', attendus: attendusAn(d, an), activite: !!d.activite });
    }
  }
  for (const b of config.lmnp.biens) for (const d of b.docs) {
    l.push({ cle: `lmnp|${b.id}|${d.id}`, module: `lmnp:${b.id}`, moduleNom: `LMNP › ${b.nom}`, nom: d.nom, freq: d.freq, frequence: FREQ[d.freq] || d.freq, collecte: d.collecte || '', ou: d.ou || '', attendus: attendusAn(d, an), activite: !!d.activite });
  }
  return l.filter((c) => besoinSite(c.collecte));
}

/** Site d'une case : rattachement choisi, sinon robot:<site>, sinon nom du site lu dans « ou » (le plus long gagne). Comptes clos exclus. */
export function siteDeCase(c, liste) {
  const ouverts = liste.filter((s) => !s.clos);
  const choisi = ouverts.find((s) => (s.cases || []).includes(c.cle));
  if (choisi) return { site: choisi, par: 'choisi' };
  const robot = /^robot:(.+)$/.exec(c.collecte);
  if (robot) { const r = ouverts.find((s) => plat(s.site) === plat(robot[1]) || s.id === idDe(robot[1])); if (r) return { site: r, par: 'robot' }; }
  const ou = ` ${norm(c.ou).replace(/[^a-z0-9]+/g, ' ')} `;
  const lus = ouverts.filter((s) => plat(s.site).length >= 3 && ou.includes(` ${norm(s.site).replace(/[^a-z0-9]+/g, ' ').trim()} `)).sort((a, b) => b.site.length - a.site.length);
  return lus.length ? { site: lus[0], par: 'nom' } : null;
}

/**
 * Trouvés par case d'après les états déjà calculés par les outils (etatGestion par société, etatLMNP) :
 * cases « ok » = trouvé et rapproché ; « a_venir » = pas encore dû. Un module non lu n'a aucune entrée (contrôle impossible).
 * @param {{ gestion?: Record<string, any>, lmnp?: any }} etats
 */
export function trouvesDepuisEtats(etats = {}) {
  /** @type {Record<string, { trouves: number, aVenir: number }>} */
  const t = {};
  const compter = (cle, cases) => { t[cle] = { trouves: cases.filter((c) => c.etat === 'ok').length, aVenir: cases.filter((c) => c.etat === 'a_venir').length }; };
  for (const [sid, e] of Object.entries(etats.gestion || {})) for (const gr of (e && !e.erreur && e.groupes) || []) for (const d of gr.docs || []) compter(`${sid}|${gr.id}|${d.id}`, d.cases || []);
  for (const b of (etats.lmnp && !etats.lmnp.erreur && etats.lmnp.biens) || []) for (const d of b.docs || []) compter(`lmnp|${b.id}|${d.id}`, d.cases || []);
  return t;
}

const etatLigne = (attendus, trouves, aVenir) => {
  if (trouves == null) return { etat: 'contrôle impossible', manquants: null };
  if (!attendus) return { etat: 'aucun document attendu', manquants: 0 };
  const m = Math.max(0, attendus - trouves - (aVenir || 0));
  return { etat: m ? 'manque' : trouves >= attendus ? 'complet' : 'à venir', manquants: m };
};

/**
 * Onglet « Ce qu'on va chercher » : par site, chaque document attendu (type, fréquence, nombre sur l'année, module),
 * trouvé, manquant ; en haut le total de l'année. Une case sans site est un manque (bloc « Sans site »).
 * @param {any[]} liste @param {any[]} cases (casesDeCollecte) @param {Record<string, { trouves: number, aVenir: number }>} trouves
 */
export function ceQuOnVaChercher(liste, cases, trouves, an) {
  const parSite = new Map(liste.filter((s) => !s.clos).map((s) => [s.id, { id: s.id, site: s.site, module: s.module, champsManquants: manquants(s), docs: /** @type {any[]} */ ([]) }]));
  const sansSite = [];
  for (const c of cases) {
    const t = trouves[c.cle];
    const ligne = { cle: c.cle, type: c.nom, frequence: c.frequence, attendus: c.attendus, module: c.module, moduleNom: c.moduleNom, collecte: c.collecte, ou: c.ou, activite: c.activite, trouves: t ? t.trouves : null, aVenir: t ? t.aVenir : null, ...etatLigne(c.attendus, t ? t.trouves : null, t ? t.aVenir : 0) };
    const lien = siteDeCase(c, liste);
    if (lien) /** @type {any} */ (parSite.get(lien.site.id)).docs.push({ ...ligne, rattachement: lien.par });
    else sansSite.push({ ...ligne, etat: 'sans site', manque: 'aucun site ne porte cette case' });
  }
  for (const s of liste.filter((x) => !x.clos)) for (const d of s.docs || []) {
    /** @type {any} */ (parSite.get(s.id)).docs.push({ cle: `${s.id}|${d.id}`, type: d.type, frequence: FREQ[d.freq] || d.freq, attendus: d.nombre, module: d.module, moduleNom: d.module, trouves: null, aVenir: null, etat: 'non vérifié', manquants: null, propre: true });
  }
  const sites = [...parSite.values()].sort((a, b) => a.site.localeCompare(b.site, 'fr'));
  const toutes = [...sites.flatMap((s) => s.docs), ...sansSite];
  const total = { an, attendus: 0, trouves: 0, manquants: 0, aVenir: 0, nonControles: 0, casesSansSite: sansSite.length, sitesIncomplets: sites.filter((s) => s.champsManquants.length).length };
  for (const d of toutes) {
    total.attendus += d.attendus;
    if (d.trouves == null) total.nonControles += d.attendus;
    else { total.trouves += Math.min(d.trouves, d.attendus); total.aVenir += Math.min(d.aVenir || 0, d.attendus); total.manquants += Math.max(0, d.attendus - d.trouves - (d.aVenir || 0)); }
  }
  return { an, total, sites, sansSite };
}

// ---------- Extraction Word « Collecte compta 2026 - sites et sources » ----------
/** Contenu du Word : une ligne par site (comptes clos compris, pour l'historique), les 7 colonnes ; Description recopiée telle quelle. */
export function extractionWord(liste, descriptions) {
  const d = descriptions || {};
  return {
    titre: TITRE_WORD, colonnes: COLONNES.map(([, t]) => t),
    lignes: [...liste].sort((a, b) => a.site.localeCompare(b.site, 'fr')).map((s) => [...CHAMPS_OUTIL.map((k) => (k === 'site' && s.clos ? `${s.site} (compte clos le ${String(s.clos.le).slice(0, 10)})` : String(s[k] || ''))), Object.prototype.hasOwnProperty.call(d, s.id) ? d[s.id] : ''])
  };
}

// XML 1.0 n'accepte pas ces caractères : une Description qui en contient n'est pas extraite (jamais modifiée pour passer).
const INTERDIT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
// Texte d'une cellule : chaque retour à la ligne devient <w:br/>, chaque tabulation <w:tab/> ; rien d'autre ne change.
const runs = (texte, gras) => `<w:r>${gras ? '<w:rPr><w:b/></w:rPr>' : ''}${texte.split('\n').map((l) => l.split('\t').map((m) => `<w:t xml:space="preserve">${xml(m)}</w:t>`).join('<w:tab/>')).join('<w:br/>')}</w:r>`;
const cellule = (texte, gras) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr><w:p>${runs(texte, gras)}</w:p></w:tc>`;

let TABLE_CRC = null;
function crc32(buf) {
  if (!TABLE_CRC) { TABLE_CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABLE_CRC[n] = c >>> 0; } }
  let c = 0xFFFFFFFF;
  for (const b of buf) c = TABLE_CRC[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
/** Zip « stocké » (sans compression, sans dépendance) ; relu par lireZip. @param {{ nom: string, donnees: Buffer }[]} fichiers */
export function zipStocke(fichiers) {
  const locaux = [], centraux = [];
  let decalage = 0;
  for (const f of fichiers) {
    const nom = Buffer.from(f.nom, 'utf8'), crc = crc32(f.donnees), n = f.donnees.length;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x800, 6); l.writeUInt16LE(0, 8); l.writeUInt32LE(0, 10); l.writeUInt32LE(crc, 14); l.writeUInt32LE(n, 18); l.writeUInt32LE(n, 22); l.writeUInt16LE(nom.length, 26); l.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(0, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(n, 20); c.writeUInt32LE(n, 24); c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(decalage, 42);
    locaux.push(l, nom, f.donnees); centraux.push(c, nom);
    decalage += 30 + nom.length + n;
  }
  const central = Buffer.concat(centraux), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(fichiers.length, 8); fin.writeUInt16LE(fichiers.length, 10); fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(decalage, 16);
  return Buffer.concat([...locaux, central, fin]);
}

/** Fichier Word (.docx) de l'extraction, écrit à la main (aucune librairie) : titre, tableau 7 colonnes, page en paysage. */
export function enDocx(ex) {
  const mauvaise = ex.lignes.find((l) => l.some((c) => INTERDIT_XML.test(c)));
  if (mauvaise) return { erreur: `« ${mauvaise[0]} » : un caractère invisible ne peut pas aller dans Word ; rien n'est extrait (la cellule n'est jamais modifiée)` };
  const bord = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('');
  const lignes = [`<w:tr><w:trPr><w:tblHeader/></w:trPr>${ex.colonnes.map((t) => cellule(t, true)).join('')}</w:tr>`, ...ex.lignes.map((l) => `<w:tr>${l.map((t) => cellule(t, false)).join('')}</w:tr>`)];
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:jc w:val="left"/></w:pPr>${runs(ex.titre, true)}</w:p><w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${bord}</w:tblBorders></w:tblPr>${lignes.join('')}</w:tbl><w:p/><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const fichiers = [
    { nom: '[Content_Types].xml', donnees: Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>') },
    { nom: '_rels/.rels', donnees: Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>') },
    { nom: 'word/document.xml', donnees: Buffer.from(doc, 'utf8') }
  ];
  return { nom: `${ex.titre}.docx`, contenu: zipStocke(fichiers) };
}

const sansXml = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** Relit le 1er tableau d'un .docx (le nôtre ou celui enregistré par Word) : lignes de cellules en texte (<w:br/> = retour à la ligne). */
export function lireTableauDocx(buf) {
  const f = lireZip(buf).find((x) => x.nom === 'word/document.xml');
  if (!f) throw new Error('pas un fichier Word');
  const tbl = (f.donnees.toString('utf8').match(/<w:tbl>[\s\S]*?<\/w:tbl>/) || [''])[0];
  return [...tbl.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((tr) => [...tr[0].matchAll(/<w:tc[ >][\s\S]*?<\/w:tc>/g)].map((tc) => {
    const paras = [...tc[0].matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)].map((p) => [...p[0].matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:br\/>|<w:tab\/>|<w:cr\/>/g)].map((m) => (m[0] === '<w:br/>' || m[0] === '<w:cr/>' ? '\n' : m[0] === '<w:tab/>' ? '\t' : sansXml(m[1]))).join(''));
    return paras.join('\n');
  }));
}

/**
 * Compare un Word relu à l'outil (point 32) : l'outil fait foi. Une Description changée dans le Word est notée (à recopier par
 * Franck dans l'outil s'il le veut) ; toute autre cellule différente est un écart signalé.
 */
export function ecartsWord(lignesWord, ex) {
  const [entete = [], ...corps] = lignesWord;
  if (entete.join('|') !== ex.colonnes.join('|')) return [{ quoi: 'colonnes du Word différentes de l’outil', word: entete.join(' | ') }];
  const parSite = new Map(ex.lignes.map((l) => [l[0], l]));
  const ecarts = [];
  for (const l of corps) {
    const outil = parSite.get(l[0]);
    if (!outil) { ecarts.push({ site: l[0], quoi: 'ligne absente de l’outil' }); continue; }
    ex.colonnes.forEach((c, i) => { if ((l[i] ?? '') !== outil[i]) ecarts.push({ site: l[0], colonne: c, quoi: i === 6 ? 'Description changée dans le Word (jamais recopiée par l’outil)' : 'cellule différente de l’outil (l’outil fait foi)' }); });
  }
  for (const s of parSite.keys()) if (!corps.some((l) => l[0] === s)) ecarts.push({ site: s, quoi: 'ligne absente du Word' });
  return ecarts;
}

// ---------- Stockage et op `sites` ----------
async function etatParDefaut() { const S = await import('./_souvenirs.js'); return { lire: S.etatLire, ecrire: S.etatEcrire }; }
export async function lireSites(lire) {
  const [l, d] = await Promise.all([lire(CLE_LISTE), lire(CLE_DESCRIPTIONS)]);
  const v = valeurEtat(l), t = valeurEtat(d);
  return { liste: Array.isArray(v && v.sites) ? v.sites : [], descriptions: t && t.textes && typeof t.textes === 'object' ? t.textes : {} };
}
const aujParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

/** États des outils pour les trouvés (lecture OneDrive, déjà en cache 5 min dans chaque outil) ; un module en panne = absent. */
async function etatsParDefaut(an, jetonServeur) {
  const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) return { gestion: {}, lmnp: null, erreurs: ['OneDrive non joignable : trouvés non contrôlés'] };
  const [G, L] = await Promise.all([import('./_gestion.js'), import('./_lmnp.js')]);
  const ids = Object.keys(CONFIG().gestion.societes), erreurs = [];
  const r = await Promise.allSettled([...ids.map((s) => G.etatGestion(at, { societe: /** @type {any} */ (s), an })), L.etatLMNP(at, { an })]);
  const gestion = {};
  ids.forEach((s, i) => { const x = r[i]; if (x.status === 'fulfilled' && !x.value.erreur) gestion[s] = x.value; else erreurs.push(`${s} non lu`); });
  const x = r[ids.length];
  return { gestion, lmnp: x.status === 'fulfilled' ? x.value : (erreurs.push('LMNP non lu'), null), erreurs };
}

/**
 * Op `sites` de api/home.js. GET vue=tableau (défaut) | chercher (&an=) | word ; POST { action, … } :
 * ajouter, modifier, retirer, rattacher, document, description (Franck), passage (robot GitHub seulement).
 * @param {any} req @param {any} res @param {{ guard: any, send: any, vientDeGithub?: any, jetonServeur?: any, lire?: any, ecrire?: any, etats?: any, aujourdhui?: () => string, maintenant?: () => string }} d
 */
export async function traiterSites(req, res, d) {
  const { send } = d;
  const corps = req.method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {};
  const robot = corps.action === 'passage' && d.vientDeGithub ? await d.vientDeGithub(req) : false;
  if (!robot && !d.guard(req, res)) return;
  try {
    const { lire, ecrire } = d.lire && d.ecrire ? d : await etatParDefaut();
    const auj = (d.aujourdhui || aujParis)(), le = d.maintenant ? d.maintenant() : new Date().toISOString(); // le : instant (modification et passage du même jour départagés)
    const { liste, descriptions } = await lireSites(lire);
    if (req.method !== 'POST') {
      const q = new URL(req.url, 'http://x').searchParams, vue = q.get('vue') || 'tableau';
      if (vue === 'word') {
        const w = enDocx(extractionWord(liste, descriptions));
        return 'erreur' in w ? send(res, 400, w) : send(res, 200, { nom: w.nom, base64: w.contenu.toString('base64'), lignes: liste.length });
      }
      if (vue === 'chercher') {
        const an = Number(q.get('an')) || Number(auj.slice(0, 4));
        if (an < 2020 || an > 2100) return send(res, 400, { erreur: 'année illisible' });
        const etats = await (d.etats ? d.etats(an) : etatsParDefaut(an, d.jetonServeur || (await import('./_tri.js')).jetonServeur));
        const o = ceQuOnVaChercher(liste, casesDeCollecte(an), trouvesDepuisEtats(etats), an);
        return send(res, 200, { an, total: o.total, parSite: o.sites, sansSite: o.sansSite, sitesOuverts: liste.filter((s) => !s.clos).map((s) => ({ id: s.id, site: s.site })), erreurs: etats.erreurs || [] });
      }
      return send(res, 200, { aujourdhui: auj, colonnes: COLONNES.map(([k, t]) => ({ cle: k, titre: t })), modules: modulesPermis(), sites: tableauSites(liste, descriptions, auj), casesSansSite: casesDeCollecte(Number(auj.slice(0, 4))).filter((c) => !siteDeCase(c, liste)).length });
    }
    const a = corps.action;
    if (a === 'description') {
      // colonne de Franck : écrite telle quelle (aucun trim, aucune coupe), seulement pour un site connu
      if (!liste.some((s) => s.id === corps.id)) return send(res, 400, { erreur: 'site inconnu' });
      if (typeof corps.texte !== 'string') return send(res, 400, { erreur: 'texte illisible' });
      await ecrire(CLE_DESCRIPTIONS, { textes: { ...descriptions, [corps.id]: corps.texte } });
      return send(res, 200, { ok: true });
    }
    if (a === 'passage' && !robot) return send(res, 403, { erreur: 'le passage est noté par le robot seulement (statut posé par le code, V2)' });
    const r = a === 'ajouter' ? ajouterSite(liste, corps.fiche, le)
      : a === 'modifier' ? modifierSite(liste, corps.id, corps.fiche, le)
        : a === 'retirer' ? retirerSite(liste, corps.id, corps.raison, le)
          : a === 'rattacher' ? rattacherCase(liste, corps.id, corps.cle, le)
            : a === 'document' ? ajouterDocSite(liste, corps.id, corps.doc, le)
              : a === 'passage' ? noterPassage(liste, corps.id, corps.vu, le)
                : { erreur: 'action inconnue' };
    if ('erreur' in r) return send(res, 400, r);
    await ecrire(CLE_LISTE, { sites: r.liste });
    return send(res, 200, { ok: true, ...('site' in r && r.site ? { site: { id: r.site.id, statut: statutSite(r.site, auj) } } : {}), ...('ecarts' in r ? { ecarts: r.ecarts } : {}) });
  } catch (e) { return send(res, 500, { error: 'serveur', message: e && e.message }); }
}
