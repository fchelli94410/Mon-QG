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
import { refuserStatutSaisi, statutDeControle, alerteControleImpossible } from './_verite.js'; // V1, V2 : code de contrôle commun
import { contientSecret, secretDeSaisie, masquerTelephones } from './_secret.js';
import { IDS_SOCIETES, PRENOM } from './_config.js';
export { contientSecret };
import { identifiantHorsFormat, normaliser, comparerChamp } from './_formats.js';
import { agendaCollecte, prochainsPassagesParSite, premiersPassagesDeLAnnee } from './_agenda_collecte.js';
import { docCollecteEn } from './_doc_annee.js';
import { LMNP_BRUT } from './_brut.js';
import { verifierPc, CLE_DERNIER_PC } from './_cle_pc.js'; // V8 : robot du PC, action « passage » seulement (signature Ed25519)
import { listeDeDepart, sourcesDeDepart, completerDepuisDepart } from './_sites_depart.js'; // 07/12 : liste de départ et « completer »
export { listeDeDepart, sourcesDeDepart, completerDepuisDepart };
import { accesRobot } from './_fiche_passage.js'; // V7 : même règle d'accès du robot à la saisie et dans la fiche de passage
import { payeParReleve, motsDuSite, masquerLibelle, EXCLUS_RELEVE, controlerMail, NATURES_MAIL, expediteurDuSite, mailDeDepart, boiteLue, casesSures, compteurCases, CASES_COMPTEES } from './_sites_preuves.js'; // 07/12 : preuves (relevés, mails reçus, cases sûres)
export { payeParReleve, motsDuSite, masquerLibelle, EXCLUS_RELEVE, controlerMail, NATURES_MAIL, expediteurDuSite, mailDeDepart, boiteLue, casesSures, compteurCases, CASES_COMPTEES };

const req = createRequire(import.meta.url);
const CONFIG = () => ({ gestion: req('../config/gestion.json'), lmnp: LMNP_BRUT });

export const COLONNES = /** @type {const} */ ([
  ['site', 'Site'], ['connexion', 'Adresse de connexion'], ['identifiant', 'Identifiant'], ['mode', 'Mode de connexion'],
  ['module', 'Module concerné'], ['paiement', 'Source de paiement'], ['description', 'Description']
]);
// Écran /sites : les 7 colonnes du Word + « Mail qui reçoit » (07/12) avant la Description de Franck
export const COLONNES_ECRAN = /** @type {const} */ ([...COLONNES.slice(0, 6), ['mail', 'Mail qui reçoit'], COLONNES[6]]);
export const CHAMPS_OUTIL = ['site', 'connexion', 'identifiant', 'mode', 'module', 'paiement']; // tenus par l'outil
export const CINQ_CHAMPS = ['connexion', 'identifiant', 'mode', 'module', 'paiement']; // à remplir pour qu'un site soit complet
export const STATUTS = ['non vérifié', 'vérifié', 'à revérifier', 'contrôle impossible', 'compte clos'];
export const titreWord = (an = new Date().getFullYear()) => `Collecte compta ${an} - sites et sources`; // 07/12 (T13) : année du jour
export const TITRE_WORD = titreWord();
export const CLE_LISTE = 'sites:liste', CLE_DESCRIPTIONS = 'sites:descriptions', CLE_RELEVES = 'sites:releves';
const MODULES_FIXES = [...IDS_SOCIETES, 'perso', 'autre']; // 07/12 (T13) : config/gestion.json
const LONGUEUR = { site: 80, connexion: 300, identifiant: 120, mode: 80, module: 40, paiement: 120 };
// contientSecret : règle partagée avec les notes de mémoire (api/_secret.js, V3 du 06/12) ; ré-exportée ici pour l'écran des sites.
const PARAMS_SECRETS = new Set(['password', 'passwd', 'pwd', 'mdp', 'pin', 'otp', 'secret', 'pass', 'motdepasse', 'mot_de_passe']);
/**
 * Contrôle d'une adresse https : 'secret' si elle porte un utilisateur (https://nom@ ou nom:secret@) ou un paramètre au nom de
 * secret (password, passwd, pwd, mdp, pin, otp, secret…) ; 'illisible' si elle ne se lit pas (% cassé) ; null sinon.
 * Jamais « code », « response_type », « code_challenge » (connexions OAuth ordinaires). @param {string} u
 */
export function adresseAvecSecret(u) {
  if (!/^https?:/i.test(u)) return null;
  let x;
  try { x = new URL(u); decodeURIComponent(x.pathname + x.search + x.hash); } catch { return 'illisible'; }
  if (x.username || x.password) return 'secret';
  for (const k of x.searchParams.keys()) if (PARAMS_SECRETS.has(k.toLowerCase())) return 'secret';
  for (const k of new URLSearchParams(x.hash.replace(/^#/, '')).keys()) if (PARAMS_SECRETS.has(k.toLowerCase())) return 'secret';
  return null;
}
const SECRET_VALEUR = { test: secretDeSaisie }; // 5e relecture : après « mot de passe / mdp / code », seule une indication de la liste fermée passe (api/_secret.js)

const norm = (s) => normaliser(s); // règle de comparaison unique (api/_formats.js)
export const plat = (s) => norm(s).replace(/[^a-z0-9]+/g, '');
// date de Paris d'un instant ISO (12 mois comptés en jours de Paris, relecture du 06/12)
export const dateParis = (iso) => (/T/.test(String(iso)) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso)) : String(iso).slice(0, 10));
const ajouterMois = (iso, n) => { const [a, m, j] = dateParis(iso).split('-').map(Number); const t = new Date(Date.UTC(a, m - 1 + n, 1)); const fin = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(j, fin)).padStart(2, '0')}`; };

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
    if (k === 'description') return { erreur: `la colonne « Description » est à ${PRENOM} : elle s’écrit seule, par son action « description »` };
    const st = refuserStatutSaisi({ [k]: v }); // V2 : règle commune (api/_verite.js)
    if (st) return { erreur: st };
    if (!CHAMPS_OUTIL.includes(k)) return { erreur: saisieInterdite({ name: k }) ? `champ « ${k} » refusé : aucun mot de passe ni code n’est gardé (SEC3)` : `champ « ${k} » inconnu` };
    if (v != null && typeof v !== 'string') return { erreur: `champ « ${k} » illisible` };
    const t = String(v ?? '').normalize('NFC').trim(); // V8 : même écriture des accents partout (contrôle et comparaison)
    if (t.length > LONGUEUR[k]) return { erreur: `champ « ${k} » trop long (${LONGUEUR[k]} caractères au plus)` };
    if (k !== 'connexion' && SECRET_VALEUR.test(t)) return { erreur: `champ « ${k} » refusé : il contient un mot de passe ou un code (SEC3), à garder dans un gestionnaire de mots de passe` };
    valeurs[k] = k === 'mode' ? masquerTelephones(t) : k === 'paiement' ? masquerLibelle(t) : t; // 3e relecture du 07/12 : IBAN ou n° de carte d'un paiement masqué dès la saisie // 6e relecture : n° de téléphone d'un mode (« code envoyé par SMS au 06… ») masqué
  }
  if (!partiel && !valeurs.site) return { erreur: 'il manque le nom du site' };
  if ('site' in valeurs && !valeurs.site) return { erreur: 'le nom du site ne peut pas être vide' };
  if (!partiel && !valeurs.module) return { erreur: 'il manque le module concerné' };
  // V8 : un identifiant écrit comme une adresse e-mail (un seul mot avec @) doit en être une vraie ; hors format = refusé
  const fmt = valeurs.identifiant ? identifiantHorsFormat(valeurs.identifiant) : null;
  if (fmt) return { erreur: `identifiant refusé : ${fmt}` };
  if (valeurs.module && !modules.includes(valeurs.module)) return { erreur: `module « ${valeurs.module} » inconnu (${modules.join(', ')})` };
  if (valeurs.connexion && !/^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+)$/i.test(valeurs.connexion)) return { erreur: 'adresse de connexion illisible : l’adresse exacte de la page de connexion (https://…) ou mailto:' };
  const adr = valeurs.connexion ? adresseAvecSecret(valeurs.connexion) : null;
  if (adr === 'illisible') return { erreur: 'adresse de connexion illisible (caractère % mal écrit ?)' };
  if (adr === 'secret') return { erreur: 'adresse de connexion refusée : elle contient un nom d’utilisateur, un mot de passe ou un code (SEC3)' };
  return { valeurs };
}

export const historique = (s, le, quoi) => [...(s.historique || []), { le, quoi }].slice(-200);
const idDe = (nom) => 's-' + (plat(nom).slice(0, 40) || 'site');

/**
 * Ajoute un site : commence « non vérifié ». Un compte clos du même nom est rouvert (nouveau départ « non vérifié »,
 * historique et Description gardés). @param {any[]} liste @param {Record<string, any>} entree @param {string} le
 */
export function ajouterSite(liste, entree, le, o = {}) {
  const c = controlerSaisie(entree, o);
  if ('erreur' in c) return c;
  const champs = Object.fromEntries(CHAMPS_OUTIL.map((k) => [k, c.valeurs[k] || '']));
  const meme = liste.find((s) => plat(s.site) === plat(c.valeurs.site));
  if (meme && !meme.clos) return { erreur: `le site « ${c.valeurs.site} » existe déjà` };
  if (meme) {
    const site = { ...meme, ...champs, ajoute_le: le, modifie_le: null, verifie_le: null, ecart_le: null, impossible_le: null, impossible_depuis: null, clos: null, historique: historique(meme, le, `rouvert (non vérifié) ; clos le ${dateParis(meme.clos.le)} : ${meme.clos.raison}`) };
    return { liste: liste.map((x) => (x.id === meme.id ? site : x)), site };
  }
  let id = idDe(c.valeurs.site);
  for (let i = 2; liste.some((s) => s.id === id); i++) id = `${idDe(c.valeurs.site)}-${i}`; // id d'un site renommé déjà pris
  const site = { id, ...champs, cases: [], docs: [], ajoute_le: le, modifie_le: null, verifie_le: null, ecart_le: null, impossible_le: null, impossible_depuis: null, clos: null, historique: [{ le, quoi: 'ajouté (non vérifié)' }] };
  return { liste: [...liste, site], site };
}

/** Modifie les champs de l'outil (jamais la Description) : le site repasse « à revérifier ». */
export function modifierSite(liste, id, entree, le, o = {}) {
  const s = liste.find((x) => x.id === id);
  if (!s) return { erreur: 'site inconnu' };
  if (s.clos) return { erreur: 'compte clos : rien à modifier' };
  const c = controlerSaisie(entree, { ...o, partiel: true });
  if ('erreur' in c) return c;
  if (c.valeurs.site && liste.some((x) => x.id !== id && plat(x.site) === plat(c.valeurs.site))) return { erreur: `le nom « ${c.valeurs.site} » est déjà pris par un autre site` };
  const changes = Object.keys(c.valeurs).filter((k) => c.valeurs[k] !== s[k]);
  if (!changes.length) return { liste, site: s };
  // 07/12 (V1) : la source d'un champ changé à la main ne prouve plus la nouvelle valeur : elle est retirée
  const sources = s.sources ? Object.fromEntries(Object.entries(s.sources).filter(([k]) => !changes.includes(k))) : null;
  const site = { ...s, ...c.valeurs, ...(sources ? { sources } : {}), modifie_le: le, historique: historique(s, le, `modifié à la main : ${changes.map((k) => (k === 'paiement' ? `${k} « ${masquerLibelle(s[k])} » → « ${masquerLibelle(c.valeurs[k])} »` : `${k} « ${s[k]} » → « ${c.valeurs[k]} »`)).join(', ')} (à revérifier)`) };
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

/** Rattache une case de collecte (qui existe dans la config) à un site, et la retire des autres sites. */
export function rattacherCase(liste, id, cle, le, o = {}) {
  const s = liste.find((x) => x.id === id);
  if (!s || s.clos) return { erreur: s ? 'compte clos' : 'site inconnu' };
  const cles = o.cles || new Set(casesDeCollecte(Number(String(le).slice(0, 4)) || new Date().getFullYear()).map((c) => c.cle));
  if (!cles.has(String(cle || ''))) return { erreur: `case « ${String(cle || '').slice(0, 80)} » inconnue dans la configuration` };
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
 * Identiques et remplis → « vérifié » à cette date ; différents ou vides → écart noté, jamais vert.
 * V8 (3e relecture) : verifie_le = date de la PREMIÈRE vérification de la valeur actuelle ; un passage qui confirme une valeur
 * déjà vérifiée ne la change plus et note confirme_le (dernière confirmation). Une seconde lecture un autre jour (relevé
 * postérieur à verifie_le) sert ainsi de second moyen au contrôle du contrôle. @param {{ identifiant?: string, mode?: string }} vu
 */
export function noterPassage(liste, id, vu, le) {
  const s = liste.find((x) => x.id === id);
  if (!s || s.clos) return { erreur: s ? 'compte clos' : 'site inconnu' };
  // V2 (api/_verite.js) : chaque champ passe par le code de contrôle fixe. Relecture du 06/12 : jamais « vérifié » sur du vide
  // (identifiant ET mode remplis sur la fiche ET vus au passage). Un écart réel (vu ≠ fiche, règle unique memeValeur de
  // api/_formats.js) = « à revérifier » (rouge) ; sinon un champ non lu (vu absent, panne, champ vide ou absent) = « contrôle
  // impossible » (gris, alerte au-delà de 7 jours) ; un champ vide sur la fiche n'est pas un écart : rien à comparer, le site n'est
  // pas vérifié (fiche à compléter). V8 : un passage qui confirme une valeur déjà vérifiée note confirme_le, verifie_le inchangé.
  const lu = vu != null && typeof vu === 'object';
  const statuts = ['identifiant', 'mode'].map((k) => {
    const v = lu ? normaliser(vu[k]) : '', f = normaliser(s[k]);
    const st = statutDeControle(lu ? { valeur: v } : { ok: false }, { attendu: f });
    if (st !== 'à revérifier' && st !== 'vérifié') return [k, st];
    // V8 (07/12) : comparaison par champ (api/_formats.js comparerChamp) ; un mode hors de la liste fermée des modes
    // équivalents = « contrôle impossible », jamais vert ni rouge
    const c = comparerChamp(k, v, f);
    return [k, c === 'même' ? 'vérifié' : c === 'différent' ? 'à revérifier' : 'contrôle impossible'];
  });
  const ecarts = statuts.filter(([, st]) => st !== 'vérifié').map(([k]) => k); // champs non vérifiés (quelle qu'en soit la raison)
  const ecartsReels = statuts.filter(([, st]) => st === 'à revérifier').map(([k]) => k);
  const impossible = !ecartsReels.length && statuts.some(([, st]) => st === 'contrôle impossible');
  const ficheVide = statuts.filter(([, st]) => st === 'non vérifié').map(([k]) => k);
  const site = ecartsReels.length
    ? { ...s, ecart_le: le, impossible_depuis: null, historique: historique(s, le, `passage : écart sur ${ecartsReels.join(' et ')} (à revérifier)`) }
    : impossible
      ? { ...s, impossible_le: le, impossible_depuis: s.impossible_depuis || le, historique: historique(s, le, `passage : ${statuts.filter(([, st]) => st === 'contrôle impossible').map(([k]) => k).join(' et ')} non lu ou pas comparable (contrôle impossible)`) }
      : ficheVide.length
        ? { ...s, impossible_depuis: null, historique: historique(s, le, `passage : ${ficheVide.join(' et ')} vide sur la fiche, rien à comparer (non vérifié)`) }
        : dejaVerifie(s) ? { ...s, confirme_le: le, impossible_depuis: null, historique: historique(s, le, `passage : identifiant et mode de connexion confirmés (vérifiés depuis le ${dateParis(s.verifie_le)})`) }
          : { ...s, verifie_le: le, confirme_le: null, impossible_depuis: null, historique: historique(s, le, 'passage : identifiant et mode de connexion vérifiés') };
  return { liste: liste.map((x) => (x.id === id ? site : x)), site, ecarts, ecartsReels, ...(impossible ? { impossible: true } : {}) };
}

/** Domaine d'une adresse, sans « www. » (comparaison des adresses de connexion) ; illisible = ''. @param {any} u */
const domaine = (u) => { try { return new URL(String(u)).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
/** Domaine de base (deux derniers morceaux : credit-agricole.fr) ; vide reste vide. @param {string} h */
const baseDomaine = (h) => h.split('.').slice(-2).join('.');
/**
 * V8 : site de la liste visé par un passage du PC, d'après le domaine de son adresse de connexion : un seul site ouvert sur ce
 * domaine, sinon refus (aucun, ou plusieurs : le PC doit alors donner l'id). Jamais choisi d'après l'identifiant (sinon aucun
 * écart ne serait jamais vu). @param {any[]} liste @param {any} connexion @param {string | null} [id]
 */
export function siteParAdresse(liste, connexion, id = null) {
  const d = domaine(connexion);
  if (!d) return { erreur: 'adresse de connexion illisible' };
  if (id) { // id donné (champ qg du PC) : refusé si le domaine du site n'est pas celui de l'adresse signée
    const s = liste.find((x) => x.id === id);
    // D198 : même domaine de base accepté quand l'id est donné (fiche www.credit-agricole.fr, robot espace-client.credit-agricole.fr)
    return s && baseDomaine(domaine(s.connexion)) === baseDomaine(d) ? { id } : { erreur: s ? 'domaine du site différent de l’adresse signée' : 'site inconnu' };
  }
  const t = liste.filter((s) => !s.clos && domaine(s.connexion) === d);
  return t.length === 1 ? { id: t[0].id } : { erreur: t.length ? 'plusieurs sites sur ce domaine : id à donner' : 'aucun site ouvert sur ce domaine' };
}

/**
 * V8 : relevé brut d'un passage du robot, gardé À PART de la fiche (qg_etat « sites:releves ») : ce que le robot a vu, daté,
 * les 5 derniers par site. Le contrôle du contrôle ne s'en sert que pour un passage POSTÉRIEUR à celui qui a posé
 * « vérifié » (jamais le même passage) ; jamais lu pour poser un statut. Aucun mot de passe : seuls identifiant et mode.
 * @param {Record<string, any>} releves @param {string} id @param {{ identifiant?: string, mode?: string }} vu @param {string} le
 */
export function noterReleve(releves, id, vu, le) {
  const garde = Object.fromEntries(Object.entries(releves || {}).filter(([k]) => !k.startsWith('_'))); // « _maj » d'etatLire
  const avant = Array.isArray(garde[id]) ? garde[id] : garde[id] && garde[id].le ? [garde[id]] : [];
  return { ...garde, [id]: [...avant, { le, identifiant: String((vu || {}).identifiant ?? '').slice(0, 120), mode: String((vu || {}).mode ?? '').slice(0, 80), source: 'robot' }].slice(-5) };
}

/** Dernière lecture concordante du robot (première vérification ou confirmation suivante). @param {any} s */
export const derniereConfirmation = (s) => [s.verifie_le, s.confirme_le].filter(Boolean).sort().pop() || null;
/** La valeur actuelle est-elle déjà vérifiée (ni modifiée à la main, ni en écart depuis) ? @param {any} s */
const dejaVerifie = (s) => Boolean(s.verifie_le) && !(s.modifie_le && s.modifie_le > s.verifie_le) && !(s.ecart_le && s.ecart_le >= derniereConfirmation(s));

const ecartOuvert = (s) => { const d = derniereConfirmation(s); return !!s.ecart_le && (!d || s.ecart_le >= d); };
/** Statut calculé (V2, DC18) ; 12 mois comptés depuis la dernière lecture concordante. @param {any} s @param {string} auj AAAA-MM-JJ */
export function statutSite(s, auj) {
  if (s.clos) return 'compte clos';
  const dernier = derniereConfirmation(s);
  // 06/12 (V2, 2e relecture) : un écart non résolu reste rouge même pendant une panne (les deux sont affichés à l'écran)
  if (ecartOuvert(s)) return 'à revérifier';
  if (s.impossible_depuis) return 'contrôle impossible'; // dernière lecture vide ou en panne (V2)
  if (!s.verifie_le) return 'non vérifié';
  if (s.modifie_le && s.modifie_le > s.verifie_le) return 'à revérifier';
  if (auj > ajouterMois(dernier, 12)) return 'à revérifier';
  return 'vérifié';
}

const manquants = (s) => CINQ_CHAMPS.filter((k) => !String(s[k] || '').trim());

/** Tableau de l'écran : une ligne par site (ouverts d'abord), 6 champs de l'outil + statut ; la Description est jointe telle quelle pour l'affichage. */
export function tableauSites(liste, descriptions, auj, paiements = null) {
  return [...liste].sort((a, b) => Number(!!a.clos) - Number(!!b.clos) || a.site.localeCompare(b.site, 'fr')).map((s) => ({ s, paye: paiements ? payeParReleve(s, paiements) : null })).map(({ s, paye }) => ({
    sources: masquerSources(s.sources), payeParReleve: paye, surete: casesSures(s, paye),
    // « Mail qui reçoit » : prouvé par un mail reçu (avec la boîte lue ou non par l'outil), sinon vide avec la raison
    mail: s.mail && 'enregistrement' in controlerMail(s.mail, s) ? { ...s.mail, boite: boiteLue(s.mail.valeur) } : null, mailVide: s.mail && 'enregistrement' in controlerMail(s.mail, s) ? null : String(s.mail_vide || 'aucun mail trouvé'),
    id: s.id, ...Object.fromEntries(CHAMPS_OUTIL.map((k) => [k, k === 'paiement' ? masquerLibelle(s[k] || '') : s[k] || ''])), description: Object.prototype.hasOwnProperty.call(descriptions || {}, s.id) ? descriptions[s.id] : '',
    statut: statutSite(s, auj), alerte: !!s.impossible_depuis && alerteControleImpossible(s.impossible_depuis, auj), controleImpossibleDepuis: s.impossible_depuis || null, ecartEtPanne: ecartOuvert(s) && !!s.impossible_depuis, champsManquants: manquants(s), robot: (({ acces, libelle, validation, raisons }) => ({ acces, libelle, validation, raisons }))(accesRobot(s, (s.cases || []).map((cle) => ({ cle })))), verifie_le: s.verifie_le, confirme_le: s.confirme_le || null, clos: s.clos, cases: s.cases || [], docs: s.docs || [], historique: (s.historique || []).slice(-10).map((h) => ({ ...h, quoi: masquerLibelle(h.quoi) })) // 4e relecture : ancien paiement entier masqué à l'envoi
  }));
}

// ---------- Cases de collecte de la configuration ----------
const FREQ = { mois: 'mensuel', trimestre: 'trimestriel', an: 'annuel', 'an+1': 'annuel (année suivante)', 'an-1': 'annuel (année précédente)', unique: 'une fois', cumul: 'cumul' };
/** Nombre attendu sur l'année de calendrier `an` d'après la fréquence (parAn compris). unique et cumul : 0 (pas un papier de l'année).
 * 07/12 (relecture G1) : un papier de clôture ou des revenus passés (an-1, cloture, apres) suit la règle de l'exercice an - 1. */
export function attendusAn(doc, an) {
  const d = docCollecteEn(doc, an); // aPartirDe puis parAn, de l'exercice collecté en an
  if (d.absent) return 0;
  if (d.freq === 'mois') return (Array.isArray(d.mois) ? d.mois : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).length;
  if (d.freq === 'trimestre') return 4;
  if (d.freq === 'an' || d.freq === 'an+1' || d.freq === 'an-1') return 1;
  return 0;
}
export const besoinSite = (collecte) => collecte === 'toi' || collecte === 'mail' || /^(?:robot|pc):/.test(String(collecte || '')); // pc:<site> = robot du PC (D188)

/** Toutes les cases « toi », « mail » et « robot:… » de config/gestion.json et config/lmnp.json, avec leur clé unique. */
export function casesDeCollecte(an, config = CONFIG()) {
  const l = [];
  for (const [sid, soc] of Object.entries(config.gestion.societes)) {
    for (const gr of /** @type {any} */ (soc).groupes) for (const d0 of gr.docs) {
      const d = docCollecteEn(d0, an); // 07/12 (relecture G1) : règle de l'exercice collecté en an (bilan 2025 collecté en 2026 : Fideliance ; exercice 2026 : Mon QG)
      if (d.absent) continue; // 07/12 (relecture F4) : papier sans objet cette année-là (greffe de Chelsy, grand livre LMNP dès l'exercice 2026)
      l.push({ cle: `${sid}|${gr.id}|${d.id}`, module: MODULES_FIXES.includes(sid) ? sid : 'autre', moduleNom: `${/** @type {any} */ (soc).nom} › ${gr.nom}`, nom: d.nom, freq: d.freq, frequence: FREQ[d.freq] || d.freq, collecte: d.collecte || '', ou: d.ou || '', attendus: attendusAn(d0, an), activite: !!d.activite });
    }
  }
  for (const b of config.lmnp.biens) for (const d0 of b.docs) {
    const d = docCollecteEn(d0, an);
    if (d.absent) continue; // 07/12 (relecture F4)
    l.push({ cle: `lmnp|${b.id}|${d.id}`, module: `lmnp:${b.id}`, moduleNom: `LMNP › ${b.nom}`, nom: d.nom, freq: d.freq, frequence: FREQ[d.freq] || d.freq, collecte: d.collecte || '', ou: d.ou || '', attendus: attendusAn(d0, an), activite: !!d.activite });
  }
  return l.filter((c) => besoinSite(c.collecte));
}

// nom de la source dans « ou » : ce qui précède une parenthèse, une virgule ou un tiret (« Crédit Agricole Pro (code SMS) »)
const nomDeOu = (ou) => String(ou || '').split(/\s*[([,;·—–]\s*|\s+-\s+/)[0];
/** Site d'une case : rattachement choisi, sinon robot:<site>, sinon nom du site ÉGAL au nom lu dans « ou » (« Free » ne prend pas « Free Mobile »). Comptes clos exclus. */
export function siteDeCase(c, liste) {
  const ouverts = liste.filter((s) => !s.clos);
  const choisi = ouverts.find((s) => (s.cases || []).includes(c.cle));
  if (choisi) return { site: choisi, par: 'choisi' };
  const robot = /^robot:(.+)$/.exec(c.collecte);
  if (robot) { const r = ouverts.find((s) => plat(s.site) === plat(robot[1]) || s.id === idDe(robot[1])); if (r) return { site: r, par: 'robot' }; }
  const ou = plat(nomDeOu(c.ou));
  const lu = ou.length >= 3 ? ouverts.find((s) => plat(s.site) === ou) : null;
  return lu ? { site: lu, par: 'nom' } : null;
}

/**
 * Trouvés par case d'après les états déjà calculés par les outils (etatGestion par société, etatLMNP) :
 * cases « ok » = trouvé et rapproché ; « a_venir » = pas encore dû ; « manque » = manquant ; « introuvable » = décision de
 * Franck (le papier existe mais il ne l'a pas) : sa propre catégorie « introuvable (décidé) », comptée à part ; tout autre
 * état (« a_verifier » de COL15, « inconnu »…) = non vérifié, compté à part, jamais manque ni vert (relectures du 06/12).
 * Un module non lu n'a aucune entrée (contrôle impossible).
 * @param {{ gestion?: Record<string, any>, lmnp?: any }} etats
 */
export function trouvesDepuisEtats(etats = {}) {
  /** @type {Record<string, { trouves: number, aVenir: number, manque: number, nonVerifies: number, introuvables: number }>} */
  const t = {};
  const compter = (cle, cases) => {
    const n = (e) => cases.filter((c) => c.etat === e).length;
    t[cle] = { trouves: n('ok'), aVenir: n('a_venir'), manque: n('manque') + n('a_reverifier'), introuvables: n('introuvable'), nonVerifies: cases.filter((c) => !['ok', 'a_venir', 'manque', 'a_reverifier', 'introuvable'].includes(c.etat)).length };
  };
  for (const [sid, e] of Object.entries(etats.gestion || {})) for (const gr of (e && !e.erreur && e.groupes) || []) for (const d of gr.docs || []) compter(`${sid}|${gr.id}|${d.id}`, d.cases || []);
  for (const b of (etats.lmnp && !etats.lmnp.erreur && etats.lmnp.biens) || []) for (const d of b.docs || []) compter(`lmnp|${b.id}|${d.id}`, d.cases || []);
  return t;
}

// Ligne de l'onglet : seul un « manque » lu est rouge ; non vérifiées (grises) et introuvables décidées comptées à part.
const etatLigne = (attendus, t) => {
  if (!t) return { etat: 'contrôle impossible', manquants: null, nonVerifies: null, introuvables: null };
  if (!attendus) return { etat: 'aucun document attendu', manquants: 0, nonVerifies: 0, introuvables: 0 };
  const nonVerifies = Math.min(t.nonVerifies || 0, attendus), introuvables = Math.min(t.introuvables || 0, attendus - nonVerifies);
  const m = Math.max(0, attendus - t.trouves - (t.aVenir || 0) - nonVerifies - introuvables); // ni trouvé, ni à venir, ni non vérifié, ni introuvable décidé
  return { etat: m ? 'manque' : nonVerifies ? 'non vérifié' : introuvables ? 'introuvable (décidé)' : t.trouves >= attendus ? 'complet' : 'à venir', manquants: m, nonVerifies, introuvables };
};

/**
 * Onglet « Ce qu'on va chercher » : par site, chaque document attendu (type, fréquence, nombre sur l'année, module),
 * trouvé, manquant ; en haut le total de l'année. Une case sans site est un manque (bloc « Sans site »).
 * @param {any[]} liste @param {any[]} cases (casesDeCollecte) @param {Record<string, { trouves: number, aVenir: number, manque?: number, nonVerifies?: number, introuvables?: number }>} trouves
 */
export function ceQuOnVaChercher(liste, cases, trouves, an, prochains = {}) {
  const parSite = new Map(liste.filter((s) => !s.clos).map((s) => [s.id, { id: s.id, site: s.site, module: s.module, champsManquants: manquants(s), docs: /** @type {any[]} */ ([]) }]));
  const sansSite = [];
  for (const c of cases) {
    const t = trouves[c.cle];
    const ligne = { cle: c.cle, type: c.nom, frequence: c.frequence, attendus: c.attendus, module: c.module, moduleNom: c.moduleNom, collecte: c.collecte, ou: c.ou, activite: c.activite, trouves: t ? t.trouves : null, aVenir: t ? t.aVenir : null, ...etatLigne(c.attendus, t), prochainPassage: prochains[c.cle] || null }; // COL13 : date du prochain passage
    const lien = siteDeCase(c, liste);
    if (lien) /** @type {any} */ (parSite.get(lien.site.id)).docs.push({ ...ligne, rattachement: lien.par });
    else sansSite.push({ ...ligne, etat: 'sans site', manque: 'aucun site ne porte cette case' });
  }
  for (const s of liste.filter((x) => !x.clos)) for (const d of s.docs || []) {
    /** @type {any} */ (parSite.get(s.id)).docs.push({ cle: `${s.id}|${d.id}`, type: d.type, frequence: FREQ[d.freq] || d.freq, attendus: d.nombre, module: d.module, moduleNom: d.module, trouves: null, aVenir: null, etat: 'non vérifié', manquants: null, nonVerifies: null, introuvables: null, propre: true });
  }
  const sites = [...parSite.values()].sort((a, b) => a.site.localeCompare(b.site, 'fr'));
  const toutes = [...sites.flatMap((s) => s.docs), ...sansSite];
  const total = { an, attendus: 0, trouves: 0, manquants: 0, aVenir: 0, nonVerifies: 0, introuvables: 0, nonControles: 0, casesSansSite: sansSite.length, sitesIncomplets: sites.filter((s) => s.champsManquants.length).length };
  for (const d of toutes) {
    total.attendus += d.attendus;
    if (d.trouves == null) total.nonControles += d.attendus;
    else { total.trouves += Math.min(d.trouves, d.attendus); total.aVenir += Math.min(d.aVenir || 0, d.attendus); total.manquants += d.manquants || 0; total.nonVerifies += d.nonVerifies || 0; total.introuvables += d.introuvables || 0; }
  }
  return { an, total, sites, sansSite };
}

/**
 * V7 (07/12) : LA liste des documents attendus par site, source unique de l'onglet « Ce qu'on va chercher », du contrôle quotidien
 * (api/_controle_quotidien.js) et des fiches de passage (api/_fiche_passage.js) : un site ajouté, retiré ou modifié change les trois.
 * Chaque site porte son statut calculé (statutSite) : un site « non vérifié » n'est jamais vert.
 * @param {{ liste: any[], an: number, auj: string, etats?: any, prochains?: Record<string, any>, cases?: any[] }} o
 */
export function listeAttendue({ liste, an, auj, etats = {}, prochains = {}, cases = casesDeCollecte(an) }) {
  const o = ceQuOnVaChercher(liste, cases, trouvesDepuisEtats(etats), an, prochains);
  const parId = new Map(liste.map((s) => [s.id, s]));
  return { ...o, annees: [an], sites: o.sites.map((x) => ({ ...x, statut: statutSite(parId.get(x.id), auj), docs: x.docs.map((d) => ({ ...d, an })) })), sansSite: o.sansSite.map((d) => ({ ...d, an })), erreurs: (etats && etats.erreurs) || [] };
}

/**
 * V7 (relecture du 07/12) : LA liste sur plusieurs années (N-1 et N de janvier à fin mai, comme le contrôle quotidien) : chaque
 * année lue avec ses propres états ; le prochain passage d'un document n'est donné qu'à l'année de sa période ; totaux additionnés,
 * détail par année dans total.parAn. Jamais vert si une année a un manque. @param {{ liste: any[], annees: number[], auj: string, etatsParAn?: Record<number, any>, prochains?: Record<string, any>, casesParAn?: Record<number, any[]> }} o
 */
export function listeAttendueAnnees({ liste, annees, auj, etatsParAn = {}, prochains = {}, casesParAn = {} }) {
  const os = annees.map((an) => listeAttendue({ liste, an, auj, etats: etatsParAn[an] || {}, ...(casesParAn[an] ? { cases: casesParAn[an] } : {}),
    prochains: annees.length === 1 ? prochains : Object.fromEntries(Object.entries(prochains).filter(([, p]) => String((p && p.periode) || '').startsWith(String(an)))) }));
  if (os.length === 1) return os[0];
  const sites = os[0].sites.map((x) => ({ ...x, docs: os.flatMap((o) => (o.sites.find((y) => y.id === x.id) || { docs: [] }).docs) }));
  const total = { ...os[0].total, an: annees[annees.length - 1], parAn: Object.fromEntries(os.map((o) => [o.an, o.total])) };
  for (const k of Object.keys(os[0].total)) if (k !== 'an' && k !== 'sitesIncomplets') total[k] = os.reduce((n, o) => n + (o.total[k] || 0), 0);
  return { an: annees[annees.length - 1], annees, total, sites, sansSite: os.flatMap((o) => o.sansSite), erreurs: [...new Set(os.flatMap((o) => o.erreurs.map((e) => `${o.an} : ${e}`)))] };
}

// ---------- Extraction Word « Collecte compta 2026 - sites et sources » ----------
/** Contenu du Word : une ligne par site (comptes clos compris, pour l'historique), les 7 colonnes ; Description recopiée telle quelle. */
/** Sources de départ envoyées à l'écran : la valeur du paiement est masquée (IBAN, carte). @param {any} src */
function masquerSources(src) {
  const o = { ...(src || {}) };
  if (o.paiement && typeof o.paiement === 'object') o.paiement = { ...o.paiement, valeur: masquerLibelle(o.paiement.valeur) };
  return o;
}

export function extractionWord(liste, descriptions) {
  const d = descriptions || {};
  return {
    titre: titreWord(), colonnes: COLONNES.map(([, t]) => t),
    lignes: [...liste].sort((a, b) => a.site.localeCompare(b.site, 'fr')).map((s) => [...CHAMPS_OUTIL.map((k) => (k === 'site' && s.clos ? `${s.site} (compte clos le ${String(s.clos.le).slice(0, 10)})` : (k === 'paiement' ? masquerLibelle(s[k] || '') : String(s[k] || '')))), Object.prototype.hasOwnProperty.call(d, s.id) ? d[s.id] : ''])
  };
}

// XML 1.0 n'accepte pas ces caractères invisibles : seul le Word les omet (l'outil garde l'original intact) et le rapport
// d'extraction dit lesquels, pour quel site (relecture du 06/12 : ils ne bloquent plus tout le Word).
const INTERDIT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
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
  const omis = [];
  const propres = ex.lignes.map((l) => l.map((c, i) => {
    const trouves = c.match(INTERDIT_XML);
    if (!trouves) return c;
    omis.push({ site: l[0], colonne: ex.colonnes[i], caracteres: [...new Set(trouves.map((x) => `U+${Number(x.codePointAt(0)).toString(16).toUpperCase().padStart(4, '0')}`))] });
    return c.replace(INTERDIT_XML, '');
  }));
  const bord = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('');
  const lignes = [`<w:tr><w:trPr><w:tblHeader/></w:trPr>${ex.colonnes.map((t) => cellule(t, true)).join('')}</w:tr>`, ...propres.map((l) => `<w:tr>${l.map((t) => cellule(t, false)).join('')}</w:tr>`)];
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:jc w:val="left"/></w:pPr>${runs(ex.titre, true)}</w:p><w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${bord}</w:tblBorders></w:tblPr>${lignes.join('')}</w:tbl><w:p/><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const fichiers = [
    { nom: '[Content_Types].xml', donnees: Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>') },
    { nom: '_rels/.rels', donnees: Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>') },
    { nom: 'word/document.xml', donnees: Buffer.from(doc, 'utf8') }
  ];
  return { nom: `${ex.titre}.docx`, contenu: zipStocke(fichiers), omis };
}

const sansXml = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// texte déplacé (w:moveFrom, sa copie est dans w:moveTo) ou supprimé (w:del) en suivi des modifications : jamais compté
// texte masqué (w:vanish dans les propriétés du morceau) : jamais compté non plus
const sansAncien = (/** @type {string} */ x) => x.replace(/<w:moveFrom\b[^>]*\/>|<w:moveFrom\b[\s\S]*?<\/w:moveFrom>|<w:del\b[^>]*\/>|<w:del\b[\s\S]*?<\/w:del>/g, '')
  .replace(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g, (r) => (MASQUE.test(r) ? '' : r));
// morceau masqué : <w:vanish/> sauf w:val="0", "false" ou "off" (texte visible)
const MASQUE = /<w:vanish\b(?![^>]*w:val="(?:0|false|off)")/;
const AVEC_TEXTE = /<w:t(?: [^>]*)?>[^<]*[^\s<][^<]*<\/w:t>/;
/**
 * La cellule a-t-elle du texte masqué ? w:vanish, w:specVanish, ou style de caractère (rStyle) ou de paragraphe (pStyle) dont
 * la définition (styles.xml) est masquée (caches : noms de ces styles). Jamais traitée comme vide par le relevé du Word.
 * @param {string} tc @param {Set<string> | null} [caches]
 */
export const celluleTexteMasque = (tc, caches = null) => {
  const cache = (/** @type {string} */ x) => { const m = x.match(/<w:[rp]Style\b[^>]*w:val="([^"]+)"/); return !!m && !!caches && caches.has(m[1]); };
  for (const p of tc.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const pPr = (p[0].match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [''])[0].replace(/<w:rPr>[\s\S]*?<\/w:rPr>/g, '');
    if (cache(pPr) && AVEC_TEXTE.test(p[0])) return true;
  }
  return [...tc.matchAll(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g)].some((m) => (MASQUE.test(m[0]) || /<w:specVanish\b/.test(m[0]) || cache(m[0])) && AVEC_TEXTE.test(m[0]));
};
/**
 * Contenu spécial (COL14) : équation (m:oMath, m:t), CDATA, commentaire XML, ou style de caractère quand styles.xml est
 * illisible (caches = null). Toujours « à vérifier », jamais un titre, jamais validable comme note.
 * @param {string} x @param {Set<string> | null} caches
 */
export const contenuSpecial = (x, caches) => /<m:(?:oMath|oMathPara|t)\b|<!\[CDATA\[|<!--/.test(x) || (caches === null && /<w:rStyle\b/.test(x));
/** Texte d'une cellule Word (XML du contenu de <w:tc>) : paragraphes séparés par un retour à la ligne, <w:br/> = retour à la ligne. @param {string} tc */
export function texteCelluleDocx(tc) {
  return [...sansAncien(tc).matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)].map((p) => [...p[0].matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:br\/>|<w:tab\/>|<w:cr\/>/g)].map((m) => (m[0] === '<w:br/>' || m[0] === '<w:cr/>' ? '\n' : m[0] === '<w:tab/>' ? '\t' : sansXml(m[1]))).join('')).join('\n');
}
/** La cellule a-t-elle du texte visible ? (oui / non seulement : le texte n'est pas rendu) @param {string} tc */
export const celluleATexte = (tc) => AVEC_TEXTE.test(sansAncien(tc));
/** Relit le 1er tableau d'un .docx écrit par l'outil (enDocx) : lignes de cellules en texte. Le Word de Franck est relu par pc/releve-word.mjs (cellules fusionnées). */
export function lireTableauDocx(buf) {
  const f = lireZip(buf).find((x) => x.nom === 'word/document.xml');
  if (!f) throw new Error('pas un fichier Word');
  const tbl = (f.donnees.toString('utf8').match(/<w:tbl>[\s\S]*?<\/w:tbl>/) || [''])[0];
  return [...tbl.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((tr) => [...tr[0].matchAll(/<w:tc[ >][\s\S]*?<\/w:tc>/g)].map((tc) => texteCelluleDocx(tc[0])));
}

// ---------- Stockage et op `sites` ----------
async function etatParDefaut() { const S = await import('./_souvenirs.js'); return { lire: S.etatLire, ecrire: S.etatEcrire }; }
/** Liste et Descriptions avec leur numéro de version (V6 point 27 : une écriture faite sur une version dépassée est refusée). */
export async function lireSites(lire, { depart = true } = {}) {
  const [l, d] = await Promise.all([lire(CLE_LISTE), lire(CLE_DESCRIPTIONS)]);
  const v = valeurEtat(l), t = valeurEtat(d);
  const version = Number(v && v.version) || 0, versionDescriptions = Number(t && t.version) || 0;
  const vide = !(Array.isArray(v && v.sites) && v.sites.length) && version === 0;
  const dep = vide && depart ? listeDeDepart() : null; // tableau de Franck, chargé tant que rien n'a été écrit
  return {
    liste: dep ? dep.liste : Array.isArray(v && v.sites) ? v.sites : [], version,
    descriptions: t && t.textes && typeof t.textes === 'object' ? t.textes : versionDescriptions === 0 && dep ? dep.descriptions : {}, versionDescriptions
  };
}
const aujParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

/** États des outils pour les trouvés (lecture OneDrive, déjà en cache 5 min dans chaque outil) ; un module en panne = absent. */
export async function etatsParDefaut(an, jetonServeur) {
  const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) return { gestion: {}, lmnp: null, erreurs: ['OneDrive non joignable : trouvés non contrôlés'] };
  const [G, L] = await Promise.all([import('./_gestion.js'), import('./_lmnp.js')]);
  const ids = Object.keys(CONFIG().gestion.societes), erreurs = [];
  const r = await Promise.allSettled([...ids.map((s) => G.etatGestion(at, { societe: /** @type {any} */ (s), an })), L.etatLMNP(at, { an })]);
  const gestion = {};
  ids.forEach((s, i) => { const x = r[i]; if (x.status === 'fulfilled' && !x.value.erreur) gestion[s] = x.value; else erreurs.push(`${s} non lu`); });
  const x = r[ids.length];
  const lmnpLu = x.status === 'fulfilled' && x.value && !x.value.erreur; // relecture du 06/12 : une erreur rendue (pas levée) = non lu aussi
  if (!lmnpLu) erreurs.push('LMNP non lu');
  return { gestion, lmnp: lmnpLu ? /** @type {any} */ (x).value : null, erreurs };
}

/** Relevé du Word en cours (COL14) : { releve, at } ou { raison }. @param {any} d */
async function releveCourant(d) {
  if (d.releveWord) return { releve: await d.releveWord(), at: '' };
  if (!d.jetonServeur) return { raison: 'lecture OneDrive non branchée' };
  const at = await d.jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) return { raison: 'OneDrive non joignable' };
  return { releve: await (await import('./_comparaison_word.js')).lireReleveWord(at), at };
}

/**
 * Op `sites` de api/home.js. GET vue=tableau (défaut) | chercher (&an=) | passage (fiches de passage, V7 ; robot GitHub permis) | agenda (COL13) | word ; POST { action, … } :
 * ajouter, modifier, retirer, rattacher, document, description (Franck), noteWord (Franck, COL14), completer (Franck : champs
 * vides remplis depuis config/sites-depart.json, avec leur source), passage (robot GitHub, ou robot du PC signé : api/_cle_pc.js).
 * @param {any} req @param {any} res @param {{ guard: any, send: any, vientDeGithub?: any, jetonServeur?: any, env?: Record<string, any>, releveWord?: () => Promise<any>, dateWord?: (releve: any) => Promise<string | null>, lire?: any, ecrire?: any, etats?: any, aujourdhui?: () => string, maintenant?: () => string }} d
 */
export async function traiterSites(req, res, d) {
  const { send } = d;
  const corps = req.method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {};
  const vueGet = req.method !== 'POST' ? new URL(req.url, 'http://x').searchParams.get('vue') : null;
  // le robot de séance (GitHub) note un passage et lit les fiches de passage (V7) ; rien d'autre sans connexion de Franck
  const robot = (corps.action === 'passage' || vueGet === 'passage') && d.vientDeGithub ? await d.vientDeGithub(req) : false;
  // V8 : envoi signé du robot du PC (api/_cle_pc.js) : POST action « passage » seulement, aucune lecture ; tout autre cas refusé
  const pcSigne = !robot && req.method === 'POST' && corps.pc != null;
  if (!robot && !pcSigne && !d.guard(req, res)) return;
  try {
    const { lire, ecrire } = d.lire && d.ecrire ? d : await etatParDefaut();
    const lireS = (/** @type {any} */ l) => lireSites(l, { depart: !d.lire }); // liste de départ : vraie base seulement
    const auj = (d.aujourdhui || aujParis)(), le = d.maintenant ? d.maintenant() : new Date().toISOString(); // le : instant (modification et passage du même jour départagés)
    if (pcSigne) {
      // signature vérifiée d'abord (sans rien lire), puis l'heure comparée au dernier envoi accepté (rejeu)
      const s1 = verifierPc(corps, { env: d.env, maintenant: Date.parse(le) });
      const v = s1.ok ? verifierPc(corps, { env: d.env, maintenant: Date.parse(le), dernier: Number((valeurEtat(await lire(CLE_DERNIER_PC)) || {}).ts) }) : s1;
      if (!v.ok) { console.warn('passage du PC refusé :', v.raison); return send(res, v.raison.startsWith('action') ? 403 : 401, { erreur: v.raison }); }
      await ecrire(CLE_DERNIER_PC, { ts: v.ts }); // anti-rejeu : noté avant tout effet, un même envoi rejoué est refusé
    }
    const { liste, descriptions, version, versionDescriptions } = await lireS(lire);
    if (pcSigne) { // le PC ne lit pas la liste : site retrouvé par l'adresse de connexion signée (un seul site ouvert sur ce domaine)
      const t = siteParAdresse(liste, corps.connexion, corps.id);
      if ('erreur' in t) return send(res, 400, { erreur: t.erreur });
      corps.id = t.id;
      // site « à faire par Franck » (accesRobot) et rien vu : son statut vient de la séance de Franck ; rien n'est écrit,
      // l'état actuel est gardé (jamais vert à cause de ce silence : aucune date de vérification posée)
      const vu = corps.vu && typeof corps.vu === 'object' ? corps.vu : {}, cible = liste.find((x) => x.id === corps.id);
      if (cible && !String(vu.identifiant ?? '').trim() && !String(vu.mode ?? '').trim() && !['robot', 'validation'].includes(accesRobot(cible).acces)) return send(res, 200, { ok: true, garde: true });
    }
    if (req.method !== 'POST') {
      const q = new URL(req.url, 'http://x').searchParams, vue = q.get('vue') || 'tableau';
      if (vue === 'word') {
        const w = enDocx(extractionWord(liste, descriptions));
        return send(res, 200, { nom: w.nom, base64: w.contenu.toString('base64'), lignes: liste.length, omis: w.omis });
      }
      if (vue === 'agenda') return send(res, 200, agendaCollecte({ auj })); // COL13 : passages de collecte groupés par jour, alertes
      if (vue === 'chercher' || vue === 'passage') {
        const an = Number(q.get('an')) || Number(auj.slice(0, 4));
        if (an < 2020 || an > 2100) return send(res, 400, { erreur: 'année illisible' });
        const etats = await (d.etats ? d.etats(an) : etatsParDefaut(an, d.jetonServeur || (await import('./_tri.js')).jetonServeur));
        // colonne « Prochain passage » : année en cours = à partir d'aujourd'hui ; autre année = premier passage de ses papiers
        const enCours = an === Number(auj.slice(0, 4)), passages = enCours ? agendaCollecte({ auj }).prochains : premiersPassagesDeLAnnee(an);
        if (vue === 'passage') { // V7 : mêmes années que le contrôle quotidien (N-1 jusqu'à fin mai) sauf année demandée
          const annees = q.get('an') ? [an] : (await import('./_controle_quotidien.js')).anneesControlees(auj);
          const etatsParAn = Object.fromEntries(await Promise.all(annees.map(async (y) => [y, y === an ? etats : await (d.etats ? d.etats(y) : etatsParDefaut(y, d.jetonServeur || (await import('./_tri.js')).jetonServeur))])));
          return send(res, 200, (await import('./_fiche_passage.js')).fichesDePassage(listeAttendueAnnees({ liste, annees, auj, etatsParAn, prochains: enCours ? passages : agendaCollecte({ auj }).prochains }), liste));
        }
        const o = listeAttendue({ liste, an, auj, etats, prochains: passages }); // V7 : même liste que le contrôle quotidien et les fiches
        return send(res, 200, { an, total: o.total, parSite: o.sites, sansSite: o.sansSite, sitesOuverts: liste.filter((s) => !s.clos).map((s) => ({ id: s.id, site: s.site })), erreurs: o.erreurs, passages: enCours ? { depuis: auj, titre: 'Prochain passage (à partir d’aujourd’hui)' } : { depuis: `${an}-01-01`, titre: `Passage des papiers de ${an}` } });
      }
      // COL13 › COL14 : prochain passage de chaque site (agenda de collecte) et nombre de cases sans date de passage (alertes)
      const ag = agendaCollecte({ auj }), cs = casesDeCollecte(Number(auj.slice(0, 4)));
      // 07/12 : « payé par » lu dans les relevés (table gardée la nuit par api/_moyen_paiement.js) ; table absente = rien affiché
      const paiements = (valeurEtat(await Promise.resolve().then(() => lire('moyens-paiement')).catch(() => null)) || {}).table || null;
      const prochains = prochainsPassagesParSite(liste, ag.prochains, cs, (c) => { const l = siteDeCase(c, liste); return l ? l.site : null; });
      // COL14 : comparaison avec le Word de Franck relu par le robot du PC ; sans relevé lisible = « Word pas relu »
      const word = await (async () => {
        try {
          const { comparaisonWord, lireDateWord, CLE_NOTES_WORD } = await import('./_comparaison_word.js');
          const n = valeurEtat(await lire(CLE_NOTES_WORD)), notesValidees = n && Array.isArray(n.notes) ? n.notes : []; // validés par Franck
          const lu = await releveCourant(d);
          if ('raison' in lu) return { relu: false, texte: 'Word pas relu', raison: lu.raison };
          // date d'enregistrement actuelle du Word dans OneDrive : « Word modifié depuis la relecture » s'il est plus récent
          const r = lu.releve, modifieLe = d.releveWord ? (d.dateWord ? await d.dateWord(r) : null) : r && r.cheminOneDrive ? await lireDateWord(lu.at, r.cheminOneDrive).catch(() => null) : null;
          return comparaisonWord(r, liste, auj, { notesValidees, modifieLe });
        } catch (e) { return { relu: false, texte: 'Word pas relu', raison: String((e && e.message) || e) }; }
      })();
      const lignes = tableauSites(liste, descriptions, auj, paiements);
      return send(res, 200, { word, version, versionDescriptions, aujourdhui: auj, colonnes: COLONNES_ECRAN.map(([k, t]) => ({ cle: k, titre: t })), modules: modulesPermis(), sites: lignes.map((s) => ({ ...s, prochainPassage: prochains[s.id] ?? null })), cases: compteurCases(lignes), casesSansSite: cs.filter((c) => !siteDeCase(c, liste)).length, casesSansDate: ag.total.casesSansDate });
    }
    const a = corps.action;
    if (a === 'description') {
      // colonne de Franck : écrite telle quelle (aucun trim, aucune coupe), seulement pour un site connu. Jamais perdue : relue
      // juste avant l'écriture, seule celle de ce site change ; si elle a changé ailleurs depuis l'écran (avant ≠ actuelle), refus.
      if (!liste.some((s) => s.id === corps.id)) return send(res, 400, { erreur: 'site inconnu' });
      if (typeof corps.texte !== 'string') return send(res, 400, { erreur: 'texte illisible' });
      const frais = await lireS(lire), actuelle = Object.prototype.hasOwnProperty.call(frais.descriptions, corps.id) ? frais.descriptions[corps.id] : '';
      if (typeof corps.avant === 'string' && corps.avant !== actuelle) return send(res, 409, { erreur: 'ta description a changé ailleurs depuis l’ouverture de la page : recharge (copie d’abord ton texte, rien n’a été écrit)' });
      await ecrire(CLE_DESCRIPTIONS, { textes: { ...frais.descriptions, [corps.id]: corps.texte }, version: frais.versionDescriptions + 1 });
      return send(res, 200, { ok: true });
    }
    if (a === 'noteWord') {
      // COL14 : « c'est une note, pas un site » (Franck) : seule l'empreinte est gardée, avec la date ; jamais le texte
      const { validerNote, CLE_NOTES_WORD } = await import('./_comparaison_word.js');
      const lu = await releveCourant(d);
      if ('raison' in lu) return send(res, 400, { erreur: `relevé du Word illisible : ${lu.raison}` });
      const r = validerNote(valeurEtat(await lire(CLE_NOTES_WORD)), lu.releve, corps.ou, corps.releveLu, le);
      if ('erreur' in r) return send(res, 400, r);
      if (!r.deja) await ecrire(CLE_NOTES_WORD, { notes: r.notes });
      return send(res, 200, { ok: true });
    }
    if (a === 'passage' && !robot && !pcSigne) return send(res, 403, { erreur: 'le passage est noté par le robot seulement (statut posé par le code, V2)' });
    const r = a === 'completer' ? completerDepuisDepart(liste, listeDeDepart().liste, le)
      : a === 'ajouter' ? ajouterSite(liste, corps.fiche, le)
      : a === 'modifier' ? modifierSite(liste, corps.id, corps.fiche, le)
        : a === 'retirer' ? retirerSite(liste, corps.id, corps.raison, le)
          : a === 'rattacher' ? rattacherCase(liste, corps.id, corps.cle, le)
            : a === 'document' ? ajouterDocSite(liste, corps.id, corps.doc, le)
              : a === 'passage' ? noterPassage(liste, corps.id, corps.vu, le)
                : { erreur: 'action inconnue' };
    if ('erreur' in r) return send(res, 400, r);
    if ('completes' in r && !r.completes.length) return send(res, 200, { ok: true, completes: [] }); // rien à compléter : rien écrit
    // V6 point 27 : écriture refusée si la liste a changé depuis la page (version envoyée) ou pendant ce calcul (relue)
    const vFraiche = (await lireS(lire)).version;
    if (vFraiche !== version || (corps.version != null && Number(corps.version) !== vFraiche)) return send(res, 409, { erreur: 'la liste des sites a changé ailleurs : recharge la page, rien n’a été écrit' });
    await ecrire(CLE_LISTE, { sites: r.liste, version: vFraiche + 1 });
    // V8 : ce que le robot a vu est gardé à part (second moyen du contrôle du contrôle), même s'il y a un écart ; seulement
    // après le contrôle de version (un passage refusé en 409 ne laisse aucun relevé)
    if (a === 'passage') await ecrire(CLE_RELEVES, noterReleve(valeurEtat(await lire(CLE_RELEVES)) || {}, corps.id, corps.vu, le));
    // V7 : même règle d'accès du robot qu'à la fiche de passage ; un mode qui n'est pas une connexion propre est marqué « à faire par Franck »
    if (pcSigne) return send(res, 200, { ok: true }); // le PC n'apprend rien de la base (aucune lecture)
    const acces = 'site' in r && r.site ? accesRobot(r.site, (r.site.cases || []).map((/** @type {string} */ cle) => ({ cle }))) : null;
    return send(res, 200, { ok: true, ...('site' in r && r.site && acces ? { site: { id: r.site.id, statut: statutSite(r.site, auj), robot: { acces: acces.acces, libelle: acces.libelle, validation: acces.validation, raisons: acces.raisons } } } : {}), ...(acces && acces.acces === 'franck' && /^(ajouter|modifier)$/.test(a) ? { avertissement: `à faire par ${PRENOM} : ${acces.raisons.join(' ; ')}` } : {}), ...('ecarts' in r ? { ecarts: r.ecarts } : {}), ...('completes' in r ? { completes: r.completes } : {}) });
  } catch (e) { return send(res, 500, { error: 'serveur', message: e && e.message }); }
}
