// Configuration de Mon QG (04/12/2026, décision de Franck : « l'outil doit marcher avec n'importe quels biens et
// n'importe quels chiffres, sans toucher au code »). Les biens, sociétés, gestionnaires, dossiers OneDrive, listes de
// documents attendus et chiffres de référence sont dans config/*.json ; ce module les lit, les vérifie et les compile.
// Format (docs/CONFIGURATION.md) :
//   - { "re": "source", "f": "i" }   → expression régulière (f vaut « i » par défaut)
//   - "@NOM"                         → motif partagé, défini une fois dans « motifs » du même fichier
//   - { "unDe": [ re, re ] }         → vrai si l'une des expressions reconnaît le texte
//   - "{LMNP}/…", "{COMPTA}/…"       → chemin OneDrive (bloc « chemins » du même fichier)
//   - "{an}", "{an+1}", "{an-1}", "{aa}" dans une chaîne → chemin qui dépend de l'année (fonction de l'année)
// Toute erreur de configuration arrête le chargement avec un message clair (jamais un écran faux en silence).
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs'; // lot imprimes-81-8 : statuts des imprimés, lecture protégée
import { poser, garder, PRIVES, siLu } from './_prive.js'; // étape 72 : valeurs privées, hors du dépôt
export { siLu } from './_prive.js';
const req = createRequire(import.meta.url);
// Chemins écrits en entier (pas de gabarit) : l'outil de mise en ligne Vercel voit ainsi chaque fichier et l'embarque.
const FICHIERS = {
  'lmnp.json': () => req('../config/lmnp.json'), 'gestion.json': () => req('../config/gestion.json'), 'commun.json': () => req('../config/commun.json'),
  'fci.json': () => req('../config/fci.json'), 'chelsy.json': () => req('../config/chelsy.json'), 'perso.json': () => req('../config/perso.json'),
  'fiscalite.json': () => req('../config/fiscalite.json'), 'pointage.json': () => req('../config/pointage.json'),
  'fermeture.json': () => req('../config/fermeture.json'), 'liasse_is.json': () => req('../config/liasse_is.json'),
  'calendrier.json': () => req('../config/calendrier.json'), 'efi.json': () => req('../config/efi.json'),
  'planb.json': () => req('../config/planb.json'), 'demandes.json': () => req('../config/demandes.json'),
  'boites.json': () => req('../config/boites.json'), 'profil.json': () => req('../config/profil.json'),
  'tri.json': () => req('../config/tri.json')
};
const lire = (f) => poser(f, FICHIERS[f]());

// Lot imprimes-81-8 : statuts des imprimés officiels, un fichier par millésime : config/imprimes-<millésime>.json (millesime, statuts_81,
// millesime<millésime + 1>, correspondance_feuilles.noms) et liste du foyer config/mesures-<millésime>.json (declarations perso :
// formulaires + listes_etape_81). Le millésime n'est jamais écrit dans le code (T13, IND1) : chemin à gabarit sur un seul nom de
// fichier (l'outil de mise en ligne Vercel l'embarque par motif : vérifié avec @vercel/nft), liste lue dans le dossier config/.
// Lecture protégée : un fichier absent ou illisible ne stoppe jamais l'appli (point rouge et feuilles bloquées).
const TEXTE_IMPRIMES = { illisible: 'liste des imprimés illisible : statuts non lus', absente: 'statuts des imprimés absents de la config' };
/** Lecteurs réels (remplacés par les essais) : millésimes listés dans config/, puis les deux fichiers d'un millésime. */
export const LECTEURS_IMPRIMES = {
  liste: () => readdirSync(new URL('../config/', import.meta.url)),
  imprimes: (/** @type {number} */ m) => JSON.parse(readFileSync(new URL(`../config/imprimes-${m}.json`, import.meta.url), 'utf8')),
  mesures: (/** @type {number} */ m) => JSON.parse(readFileSync(new URL(`../config/mesures-${m}.json`, import.meta.url), 'utf8'))
};
/** { v } si lu, { erreur: 'absente' | 'illisible' } sinon. @param {() => any} lecteur */
export function lireProtege(lecteur) {
  try { const v = lecteur(); return v && typeof v === 'object' ? { v } : { erreur: 'absente' }; } catch (e) { return { erreur: /** @type {any} */ (e) && /** @type {any} */ (e).code === 'ENOENT' ? 'absente' : 'illisible' }; }
}
/** État d'un millésime m, ou { erreur, texte } (illisible passe avant absente). @param {number} m @param {{ v?: any, erreur?: string }} i @param {{ v?: any, erreur?: string }} me */
export function etatImprimes(m, i, me) {
  const ko = (/** @type {'illisible'|'absente'} */ e, /** @type {string} */ ou) => ({ erreur: e, texte: `${TEXTE_IMPRIMES[e]} (${ou})` });
  const fi = `config/imprimes-${m}.json`, fm = `config/mesures-${m}.json`, cle = `millesime${m + 1}`;
  if (i.erreur === 'illisible') return ko('illisible', fi);
  if (me.erreur === 'illisible') return ko('illisible', fm);
  const s = i.v, ob = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!s || s.millesime !== m || !ob(s.statuts_81) || !ob(s[cle])) return ko('absente', `${fi} › millesime, statuts_81, ${cle}`);
  const decl = me.v && Array.isArray(me.v.declarations) ? me.v.declarations.filter((/** @type {any} */ d) => d && d.entite === 'perso') : [];
  const foyer = [...new Set(decl.flatMap((/** @type {any} */ d) => [...((d.cases && d.cases.formulaires) || []), ...((d.cases && d.cases.listes_etape_81) || [])]))];
  if (!foyer.length) return ko('absente', `${fm} › declarations perso`);
  const t = s.correspondance_feuilles && s.correspondance_feuilles.noms;
  return { millesime: m, statuts_81: s.statuts_81, parution: s[cle], correspondance: ob(t) ? t : {}, foyer };
}
/** État des imprimés pour les revenus de l'année an (déclarés sur le millésime an + 1, listés dans config/imprimes-<an>.json) :
 * { avant: true, premier } (année avant le premier millésime listé : rien à contrôler), { hors: true, texte } (millésime non listé : bloque),
 * { erreur, texte } (absente ou illisible : bloque), ou l'état lu. @param {number} an @param {Partial<typeof LECTEURS_IMPRIMES>} [lecteurs] */
export function imprimesLus(an, lecteurs = {}) {
  const L = { ...LECTEURS_IMPRIMES, ...lecteurs };
  const noms = lireProtege(() => ({ l: L.liste() }));
  const listes = noms.v ? noms.v.l.map((/** @type {string} */ f) => /^imprimes-(\d{4})\.json$/.exec(f)).filter(Boolean).map((/** @type {any} */ x) => Number(x[1])).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b) : [];
  if (!listes.length) return { erreur: 'absente', texte: `${TEXTE_IMPRIMES.absente} (config/imprimes-<millésime>.json)` };
  if (an < listes[0]) return { avant: true, premier: listes[0] };
  if (!listes.includes(an)) return { hors: true, texte: `imprimés du millésime ${an + 1} non listés : la config porte le millésime ${listes[listes.length - 1] + 1}` };
  return etatImprimes(an, lireProtege(() => L.imprimes(an)), lireProtege(() => L.mesures(an)));
}

const ANNEE = /\{(an|an\+1|an-1|aa)\}/;
/** @returns {any} sortie de forme libre ; les fichiers de chiffres reçoivent leur type JSON plus bas (contrôle des types, 3.8) */
export function compiler(brut, nomFichier) {
  const chemins = {};
  const remplacer = (s) => { let x = s; for (let i = 0; i < 5 && /\{(?!an|aa)[A-Z_]+\}/.test(x); i++) x = x.replace(/\{([A-Z_]+)\}/g, (m, k) => { if (!(k in chemins)) throw new Error(`${nomFichier} : chemin {${k}} inconnu`); return chemins[k]; }); return x; };
  for (const [k, v] of Object.entries(brut.chemins || {})) chemins[k] = v;
  for (const k of Object.keys(chemins)) chemins[k] = remplacer(chemins[k]);
  const motifs = {};
  const versRe = (v, ou) => {
    if (typeof v === 'string') return new RegExp(v, 'i');
    if (v && typeof v.re === 'string') { try { return new RegExp(v.re, v.f === undefined ? 'i' : v.f); } catch (e) { throw new Error(`${nomFichier} : expression illisible (${ou}) : ${e.message}`); } }
    throw new Error(`${nomFichier} : motif illisible (${ou})`);
  };
  for (const [k, v] of Object.entries(brut.motifs || {})) motifs[k] = versRe(v, 'motif ' + k);
  const chaine = (s, ou) => {
    if (s.startsWith('@')) { const m = motifs[s.slice(1)]; if (!m) throw new Error(`${nomFichier} : motif ${s} inconnu (${ou})`); return m; }
    const x = remplacer(s);
    if (!ANNEE.test(x)) return x;
    return (an) => x.replace(/\{an\+1\}/g, an + 1).replace(/\{an-1\}/g, an - 1).replace(/\{an\}/g, an).replace(/\{aa\}/g, String(an).slice(2));
  };
  const val = (v, ou) => {
    if (typeof v === 'string') return chaine(v, ou);
    if (Array.isArray(v)) return v.map((x, i) => val(x, `${ou}[${i}]`));
    if (v && typeof v === 'object') {
      if (typeof v.re === 'string' && Object.keys(v).every((k) => k === 're' || k === 'f')) return versRe(v, ou);
      if (Array.isArray(v.unDe) && Object.keys(v).length === 1) { const res = v.unDe.map((x, i) => val(x, `${ou}.unDe[${i}]`)); return { test: (t) => res.some((r) => r.test(t)) }; }
      const o = {};
      for (const [k, x] of Object.entries(v)) o[k] = val(x, `${ou}.${k}`);
      return o;
    }
    return v;
  };
  const sortie = {};
  for (const [k, v] of Object.entries(brut)) if (k !== 'chemins' && k !== 'motifs') sortie[k] = val(v, k);
  return { ...sortie, chemins, motifs };
}

// Vérifications d'un catalogue de documents (LMNP ou sociétés) : ce que le moteur exige de chaque document.
const FREQS = new Set(['mois', 'trimestre', 'an', 'an-1', 'an+1', 'unique', 'cumul']);
const COLLECTES = /^(?:mail|toi|comptable|outil|robot:[a-z0-9-]+|pc:[a-z0-9-]+)$/; // pc:<site> = robot du PC (pc/sites-factures.json), D188
/** @param {any[]} docs @param {string} ou @param {Set<string>|null} [boites] ids des boîtes connues (COL15) */
export function verifierDocs(docs, ou, boites = null) {
  const erreurs = [];
  const ids = new Set();
  for (const d of docs || []) {
    const ici = `${ou} › ${d.id || '?'}`;
    if (!d.id || !d.nom) erreurs.push(`${ici} : id et nom obligatoires`);
    if (ids.has(d.id)) erreurs.push(`${ici} : id en double`);
    ids.add(d.id);
    if (!FREQS.has(d.freq)) erreurs.push(`${ici} : fréquence « ${d.freq} » inconnue`);
    if (!(d.mots instanceof RegExp)) erreurs.push(`${ici} : mots doit être une expression`);
    if (d.boite !== undefined && boites && !boites.has(d.boite)) erreurs.push(`${ici} : boîte « ${d.boite} » absente de config/boites.json`); // COL15
    // 07/12 : aPartirDe = { « AAAA » (premier exercice ou première année concernés) : champs remplacés } (docDeLAnnee de api/_lmnp.js)
    if (d.aPartirDe !== undefined && (typeof d.aPartirDe !== 'object' || !Object.entries(d.aPartirDe).every(([k, v]) => /^\d{4}$/.test(k) && v && typeof v === 'object'))) erreurs.push(`${ici} : aPartirDe illisible (clés AAAA, valeurs objets)`);
    // 07/12 (relecture F6) : méthode de collecte connue, partout (document, aPartirDe, parAn) : mail, toi, comptable (dernier
    // recours, brouillon au comptable), outil (produit par Mon QG pour l'exercice) ou robot:<site>
    for (const [o, v] of [['', d], ...Object.entries(d.aPartirDe || {}).map(([k, x]) => [` aPartirDe ${k}`, x]), ...Object.entries(d.parAn || {}).map(([k, x]) => [` parAn ${k}`, x])]) {
      if (v && v.collecte !== undefined && !COLLECTES.test(String(v.collecte))) erreurs.push(`${ici}${o} : collecte « ${v.collecte} » inconnue (mail, toi, comptable, outil, robot:<site> ou pc:<site>)`);
    }
    // 07/12 : un papier unique (acte, RBE…) n'est jamais « produit pour l'exercice » : pas de collecte « outil » sur lui
    if (d.freq === 'unique' && (d.collecte === 'outil' || Object.values(d.aPartirDe || {}).some((v) => v && v.collecte === 'outil'))) erreurs.push(`${ici} : papier unique en collecte « outil » (un papier existant manquant est à retrouver, pas à produire)`);
    if (d.freq === 'mois' && !(Array.isArray(d.mois) && d.mois.length && d.mois.every((m) => Number.isInteger(m) && m >= 1 && m <= 12))) erreurs.push(`${ici} : liste des mois invalide`);
  }
  return erreurs;
}

// COL15 (06/12) : boîtes mail lues par la collecte ; chaque boîte a un id unique, une adresse (null = repère privé, lot 72h) et une lecture connue
const LECTURES = new Set(['tri', 'imap', 'non_connectee', 'jamais']); // imap : point 9 (07/12), lecture seule
export function verifierBoites(c) {
  const erreurs = [], ids = new Set();
  for (const b of c.boites || []) {
    if (!b.id || (!b.adresse && b.adresse !== null)) erreurs.push('boites.json : boîte sans id ou adresse');
    if (ids.has(b.id)) erreurs.push(`boites.json : boîte ${b.id} en double`);
    ids.add(b.id);
    if (!LECTURES.has(b.lecture)) erreurs.push(`boites.json › ${b.id} : lecture « ${b.lecture} » inconnue`);
    if ((b.lecture === 'tri' || b.lecture === 'imap') && !(Array.isArray(b.dossiers) && b.dossiers.length)) erreurs.push(`boites.json › ${b.id} : dossiers lus obligatoires`);
    if (b.lecture === 'imap') { const i = b.imap || {}; if (!i.serveur || !(Number(i.port) > 0) || !/^[A-Za-z][A-Za-z0-9_]+$/.test(String(i.variableMdp || '')) || !/^20\d\d-\d\d-\d\d$/.test(String(i.depuis || ''))) erreurs.push(`boites.json › ${b.id} : bloc imap incomplet (serveur, port, variableMdp, depuis)`); if (i.motDePasse || i.mdp || i.password) erreurs.push(`boites.json › ${b.id} : mot de passe interdit dans la config`); }
  }
  if (!ids.has(c.principale)) erreurs.push('boites.json : boîte principale inconnue');
  if (!(Number(c.delaiHeures) > 0)) erreurs.push('boites.json : delaiHeures invalide');
  if (!(Number(c.margeJours) >= 0)) erreurs.push('boites.json : margeJours invalide');
  if (!(Array.isArray(c.domainesPaypal) && c.domainesPaypal.length && c.domainesPaypal.every((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)))) erreurs.push('boites.json : domainesPaypal invalide');
  return erreurs;
}
const idsBoites = () => new Set((BOITES.boites || []).map((b) => b.id));
export function verifierLmnp(c, boites = idsBoites()) {
  const erreurs = [];
  const ids = new Set();
  if (!Array.isArray(c.biens) || !c.biens.length) erreurs.push('lmnp.json : aucun bien');
  for (const b of c.biens || []) {
    if (!b.id || !b.nom) erreurs.push(`lmnp.json : bien sans id ou nom`);
    if (ids.has(b.id)) erreurs.push(`lmnp.json : bien ${b.id} en double`);
    ids.add(b.id);
    if (!Array.isArray(b.dossiers)) erreurs.push(`lmnp.json › ${b.id} : dossiers obligatoires (liste, même vide)`);
    erreurs.push(...verifierDocs(b.docs, `lmnp.json › ${b.id}`, boites));
  }
  for (const b of c.biens || []) if (b.reconnaitre && !(b.reconnaitre instanceof RegExp)) erreurs.push(`lmnp.json › ${b.id} : reconnaitre doit être une expression`);
  return erreurs;
}
export function verifierGestion(c, boites = idsBoites()) {
  const erreurs = [];
  if (!c.societes || !Object.keys(c.societes).length) erreurs.push('gestion.json : aucune société');
  for (const [id, s] of Object.entries(c.societes || {})) {
    if (s.id !== id) erreurs.push(`gestion.json › ${id} : id différent de la clé`);
    for (const gr of s.groupes || []) erreurs.push(...verifierDocs(gr.docs, `gestion.json › ${id} › ${gr.id}`, boites));
  }
  return erreurs;
}

function charger(fichier, verifier) {
  const c = compiler(lire(fichier), fichier);
  const e = verifier ? verifier(c) : [];
  if (e.length) throw new Error('Configuration invalide : ' + e.join(' ; '));
  return garder(fichier, c);
}
/** T13 (07/12/2026) : qui est l'utilisateur (prénom, présentation, cabinet) : config/profil.json, jamais écrit dans le code. */
export function verifierProfil(c) {
  const e = [];
  if (!c.prenom || !String(c.prenom).trim()) e.push('profil.json : prénom de l’utilisateur à remplir');
  if (!c.presentation || !String(c.presentation).trim()) e.push('profil.json : présentation de l’utilisateur (pour l’IA) à remplir');
  if (c.cabinet && c.cabinet.motif && !(c.cabinet.motif instanceof RegExp)) e.push('profil.json › cabinet.motif : expression attendue');
  return e;
}
export const PROFIL = charger('profil.json', verifierProfil);
/** Prénom et nom de l'utilisateur (config/profil.json), pour les textes affichés et les consignes de l'IA (T13, point 5). */
export const PRENOM = String(PROFIL.prenom || '').trim();
export const NOM_COMPLET = String(PROFIL.nomComplet || [PROFIL.prenom, PROFIL.nom].filter(Boolean).join(' ')).trim();
const ADR = PROFIL.adresses || {};
const echRe = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Lot 72h : les adresses et la signature sont privées. siLu : sans jeu (robots, PC), le module se charge et l'arrêt vient au premier usage.
/** Boîte mail lue par le tri (config/profil.json › adresses.boite). */
export const BOITE = siLu(() => String(ADR.boite || '').toLowerCase());
const AJAMAIS = '(?!)';
const locales = siLu(() => (ADR.moi || []).map((/** @type {string} */ a) => { const [l, dmn] = String(a).toLowerCase().split('@'); return `${echRe(l)}(\\+[^@]*)?@${echRe(dmn)}`; }));
const domaines = (ADR.domaines || []).map((x) => echRe(String(x).toLowerCase()));
/** Adresse exacte de l'utilisateur (alias +mot compris, ou tout son domaine). */
export const RE_MES_ADRESSES = siLu(() => new RegExp(`^(${[...locales, ...domaines.map((x) => `[^@\\s]*@${x}`)].join('|') || AJAMAIS})$`, 'i'));
const normNom = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const MES_NOMS = new Set([PROFIL.nomComplet, ...(ADR.noms || [])].map(normNom).filter(Boolean));
/** Nom affiché exactement égal à l'un de ceux de l'utilisateur (config/profil.json › nomComplet, adresses.noms). */
export const estMonNom = (s) => MES_NOMS.has(normNom(s));
/** Texte qui contient la boîte lue par le tri. */
export const RE_BOITE = siLu(() => new RegExp(BOITE ? echRe(BOITE) : AJAMAIS, 'i'));
/** Texte qui contient la boîte lue par le tri ou un domaine de l'utilisateur. */
export const RE_BOITE_DANS = siLu(() => new RegExp([BOITE && echRe(BOITE), ...domaines.map((x) => '@' + x)].filter(Boolean).join('|') || AJAMAIS, 'i'));
/** Nom de famille de l'utilisateur (config/profil.json › nom). */
export const NOM = String(PROFIL.nom || '').trim();
export const RE_NOM = new RegExp(NOM ? echRe(NOM) : AJAMAIS, 'i');
/** Dépôt GitHub de l'appli (config/profil.json › depot), pour lancer ses robots. */
export const DEPOT = String(PROFIL.depot || '');
/** Signature des mails écrits pour l'utilisateur (config/profil.json › signature, une ligne par élément). */
export const SIGNATURE = siLu(() => (Array.isArray(PROFIL.signature) ? PROFIL.signature : [NOM_COMPLET]).filter(Boolean).join('\n'));
/** Adresse ou nom qui désigne l'utilisateur lui-même : son nom ou un de ses domaines (config/profil.json › nom, domainesPerso). */
export const RE_SOI = new RegExp([NOM && echRe(NOM), ...(PROFIL.domainesPerso || []).map((x) => echRe(String(x).toLowerCase()))].filter(Boolean).join('|') || AJAMAIS, 'i');
/** Prénom et nom en minuscules sans accents (pour comparer à un texte plié). */
export const MOTS_UTILISATEUR_PLIES = [PRENOM, NOM].filter(Boolean).map((x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
/** Adresse qui contient un repère de l'utilisateur (morceau d'adresse, ex. son nom). */
export const RE_REPERES_MOI = siLu(() => new RegExp((ADR.reperes || []).map(echRe).join('|') || AJAMAIS, 'i'));
/** Dossier OneDrive de l'utilisateur (config/profil.json › dossiers), gabarit <an> rempli.
 * @param {string} cle @param {string|number} [an] */
export const dossierProfil = (cle, an = '') => String(((PROFIL.dossiers || {})[cle]) || '').replace(/<an>/g, String(an));
/** Le cabinet comptable de l'utilisateur, ou « le cabinet » s'il n'en a pas. */
export function verifierTri(c) {
  const e = [];
  if (!Array.isArray(c.regles) && !(c.regles === null && PRIVES['tri.json'].chemins.includes('regles'))) e.push('tri.json › regles : liste attendue');
  for (const r of c.regles || []) if (!['IMMO', 'SOC', 'PRO', 'PERSO'].includes(r.dossier)) e.push(`tri.json : dossier inconnu « ${r.dossier} »`);
  for (const [k, v] of Object.entries(c.anciensDossiers || {})) if (!(v instanceof RegExp)) e.push(`tri.json › anciensDossiers.${k} : expression attendue`);
  return e;
}
/** Rangement des mails (règles de secours, sans intérêt, anciens dossiers) : config/tri.json (T13, 07/12). */
export const TRI = charger('tri.json', verifierTri);
export const CABINET = { nom: (PROFIL.cabinet && PROFIL.cabinet.nom) || 'le cabinet', motif: (PROFIL.cabinet && PROFIL.cabinet.motif) || /(?!)/ };
export const BOITES = charger('boites.json', verifierBoites); // COL15 : avant LMNP et GESTION (leurs documents citent une boîte)
export const LMNP = charger('lmnp.json', verifierLmnp);
export const GESTION = charger('gestion.json', verifierGestion);
const echapper = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Sociétés tenues (celles qui ont un comptable) : config/gestion.json › societes (T13, 07/12). court = début du nom de leurs comptes et
 * de leurs destinations du pointage (« FCI », « Chelsy ») ; payeAbonnements = la société qui doit payer les abonnements connus.
 * D110 : typeCompta = type d'entité de la page /compta (« societeIS »), null si absent.
 * @type {Array<{ id: string, nom: string, court: string, payeAbonnements: boolean, remunereGerant: boolean, typeCompta: string | null, groupes: any[] }>} */
export const SOCIETES_TENUES = Object.values(GESTION.societes || {}).filter((x) => x && x.comptable)
  .map((x) => ({ id: String(x.id), nom: String(x.nom), court: String(x.court || x.nom), payeAbonnements: !!x.payeAbonnements, remunereGerant: !!x.remunereGerant, typeCompta: x.typeCompta ? String(x.typeCompta) : null, groupes: x.groupes || [] }));
/** Identifiants des sociétés tenues (« fci », « chelsy ») : outils, signatures, pièces (T13). */
export const IDS_SOCIETES = SOCIETES_TENUES.map((x) => x.id);
/** Texte qui commence par l'identifiant d'une société tenue (« fci: … », « Chelsy … »), casse ignorée. */
export const RE_ID_SOCIETE = new RegExp(`^(${IDS_SOCIETES.map(echapper).join('|') || '(?!)'})\\b`, 'i');
/** Société tenue par identifiant, nom court ou nom (casse ignorée), ou null. @param {string} t */
export const societeTenue = (t) => { const x = String(t || '').trim().toLowerCase(); return SOCIETES_TENUES.find((s) => [s.id, s.court, s.nom].some((m) => m.toLowerCase() === x)) || null; };
/** Mots qui désignent l'utilisateur ou ses sociétés (identifiant, nom court, nom ; prénom et nom du profil), sans accents ni
 * casse, 3 lettres et plus : jamais le nom d'un fournisseur ni d'un tiers (libellés bancaires « VIR FCI CHELLI »). */
export const MOTS_UTILISATEUR = new Set([...SOCIETES_TENUES.flatMap((x) => [x.id, x.court, x.nom]), String(PROFIL.nomComplet || '')]
  .flatMap((t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)).filter((w) => w.length >= 3));
/** Mots trop courants dans les mails de l'utilisateur pour relier une question à un mail (config/profil.json › motsCourants). */
export const MOTS_COURANTS = (PROFIL.motsCourants || []).map((/** @type {string} */ w) => String(w).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
/** La société qui verse la rémunération du gérant (config remunereGerant), ou null. */
export const SOCIETE_GERANT = SOCIETES_TENUES.find((x) => x.remunereGerant) || null;
/** Les noms des sociétés tenues, lisibles (« FCI et Chelsy Invest »). @param {'court'|'nom'} [champ] @param {string} [et] */
export const nomsSocietes = (champ = 'nom', et = 'et') => { const n = SOCIETES_TENUES.map((x) => x[champ]); return n.length > 1 ? `${n.slice(0, -1).join(', ')} ${et} ${n[n.length - 1]}` : n[0] || 'aucune société'; };
/** La société qui paie les abonnements (config), ou null. */
export const SOCIETE_ABONNEMENTS = SOCIETES_TENUES.find((x) => x.payeAbonnements) || null;
/** Compte ou destination qui commence par le nom court d'une société tenue (« FCI Pro », « Chelsy … »). */
export const RE_DEBUT_SOCIETE = new RegExp(`^(${SOCIETES_TENUES.map((x) => echapper(x.court)).join('|') || '(?!)'})\\b`);
/** La société tenue dont le compte ou la destination commence par son nom court, ou null. @param {string} t */
export const societeDuCompte = (t) => SOCIETES_TENUES.find((x) => new RegExp(`^${echapper(x.court)}\\b`).test(String(t || ''))) || null;
// Chiffres de référence (bilans, déclarations, base commune) et règles fiscales : données pures, vérifiées par tests/config.test.js
const chiffres = (fichier) => garder(fichier, compiler(lire(fichier), fichier));
/** @typedef {'annee2025' | 'estimation' | 'liasse' | 'societe'} BlocsPrives */
/** @type {Omit<typeof import('../config/commun.json'), 'base' | 'ecartsExpliques'> & { base: any, ecartsExpliques: any[] }} base et écarts : jeu privé (étape 72) */
export const COMMUN = chiffres('commun.json');
/** @type {Omit<typeof import('../config/fci.json'), BlocsPrives> & Record<BlocsPrives, any>} blocs null dans config/ : jeu privé (étape 72) */
export const FCI = chiffres('fci.json');
/** @type {Omit<typeof import('../config/chelsy.json'), BlocsPrives> & Record<BlocsPrives, any>} */
export const CHELSY = chiffres('chelsy.json');
/** @type {Omit<typeof import('../config/perso.json'), `annee${number}`> & Record<`annee${number}`, any>} années : jeu privé (étape 72) */
export const PERSO = chiffres('perso.json');
/** Chiffres d'une société tenue : config/<id>.json (fichier listé plus haut pour la mise en ligne), ou null. @param {string} id */
export const chiffresSociete = (id) => (SOCIETES_TENUES.some((x) => x.id === id) && Object.hasOwn(FICHIERS, `${id}.json`) ? chiffres(`${id}.json`) : null);
/** @type {typeof import('../config/fiscalite.json')} */
const fisc = chiffres('fiscalite.json');
// JSON n'a pas « Infinity » : la dernière tranche du barème est écrite « null » (sans plafond)
fisc.baremeIR = { ...fisc.baremeIR, tranches: fisc.baremeIR.tranches.map(([haut, taux]) => [haut === null ? Infinity : haut, taux]) };
export const FISCALITE = fisc;
export const FISCALITE_BRUT = lire('fiscalite.json'); // 05/12 (R2) : texte brut, pour l'empreinte des règles gelées (api/_regles_gel.js)
export const POINTAGE = chiffres('pointage.json');
/** 06/12 (décision de Franck) : course Bolt ou Uber = FCI par défaut (config/pointage.json › parDefaut). null : pas une course,
 * ou compte de FCI ou de Chelsy (dépense de la société elle-même) ; { avant } : mois de notes de frais faites à la main
 * (avant parDefautDepuis), ancien classement gardé ; sinon { destination: « fci: … », raison lisible qui dit que c'est un défaut }. */
export const destinationParDefaut = (libelle, compte = '', date = '') => {
  const lib = String(libelle || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const r = RE_DEBUT_SOCIETE.test(String(compte || '')) ? null : (POINTAGE.parDefaut || []).find(([re]) => re.test(lib));
  if (!r) return null;
  if (date && String(date).slice(0, 7) < (POINTAGE.parDefautDepuis || '')) return { avant: 'personnel' };
  return { destination: r[1], raison: `${String(r[1]).replace(/^(\w+):\s*/, '$1 par défaut : ')} — dis-le si perso` };
};
export const FERMETURE = chiffres('fermeture.json'); // fermeture automatique des attentes (04/12)
// C88 (IND1) : messageries grand public (une seule liste, config/fermeture.json › generiques), lues par le tri des envois,
// la fermeture des attentes, les relances du cœur et le contexte des rendez-vous (jamais réécrites dans le code).
export const MESSAGERIES_PUBLIQUES = Object.freeze((FERMETURE.generiques || []).map((/** @type {string} */ d) => String(d).toLowerCase()));
/** Domaine d'une messagerie grand public, quel que soit son suffixe (premier mot du domaine). */
export const RE_MESSAGERIE_PUBLIQUE = new RegExp(`^(${[...new Set(MESSAGERIES_PUBLIQUES.map((d) => d.split('.')[0]))].map(echapper).join('|') || '(?!)'})\\.`, 'i');
/** @type {typeof import('../config/liasse_is.json')} */
export const LIASSE_IS = chiffres('liasse_is.json'); // 05/12 : passage des comptes aux cases 2033 (sociétés à l'IS)
export const EFI = chiffres('efi.json'); // 05/12 (FC2) : ordre de saisie des cases sur impots.gouv, par déclaration
export const CALENDRIER = chiffres('calendrier.json'); // 05/12 (faille A12) : dates limites des déclarations
/** @type {typeof import('../config/planb.json')} */
export const PLAN_B = chiffres('planb.json'); // 06/12 (FC4) : mode d'emploi manuel de chaque déclaration (plan B)
export const DEMANDES = chiffres('demandes.json'); // 06/12 (COL6, COL8, COL11) : demandes de papiers préparées seules (api/_papiers_demandes.js)
