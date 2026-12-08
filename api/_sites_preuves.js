// Preuves du tableau des sites (07/12/2026, sorti de api/_sites.js, plafond de 700 lignes) : « payé par » lu dans les relevés,
// masque des libellés de relevé, « Mail qui reçoit » prouvé par un mail reçu, cases sûres (vert) et compteur. Fonctions pures,
// ré-exportées par api/_sites.js (tests/tableau-sites.test.js).
import { createRequire } from 'node:module';
import { LMNP, GESTION, PROFIL, SOCIETES_TENUES, SOCIETE_ABONNEMENTS, PRENOM } from './_config.js';
import { controlerEnregistrement } from './_verite.js';
import { normaliser } from './_formats.js';

const req = createRequire(import.meta.url);
// 07/12 (T13) : villes des biens et noms des sociétés lus dans les réglages (jamais un service) : mots du nom court de chaque bien, id et nom des sociétés
const motsReglage = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
const MOTS_REGLAGES = [...new Set([
  ...(LMNP.biens || []).filter((b) => b.type === 'bien').flatMap((b) => [...motsReglage(b.nomCourt), String(b.id || '')]),
  ...Object.values(GESTION.societes || {}).filter((x) => x && x.comptable).flatMap((x) => [String(x.id), ...motsReglage(x.nom)])
])].filter(Boolean);
const norm = (s) => normaliser(s); // même règle de comparaison que api/_sites.js

// ---------- « Payé par » lu dans les relevés (07/12, COL14 › COL17) ----------
// Source : la table des paiements récurrents gardée la nuit (qg_etat « moyens-paiement », api/_moyen_paiement.js : débits du
// pointage bancaire de tous les comptes et dépenses PayPal jugées ; dernier moyen, date, libellé de la ligne). Jamais écrite
// dans la fiche : affichée à côté de la colonne « Source de paiement » de Franck, avec sa ligne de relevé (V1).
// Rapprochement (relecture du 07/12) : le PREMIER mot du marchand (clé du catalogue des abonnements de FCI, sinon premier mot
// du marchand lu par marchandDe) doit être un mot du nom du site (avant la parenthèse ou le tiret) ; un mot trouvé ailleurs dans
// le libellé ne suffit plus (« JUS ORANGE » n'est pas Orange). Exclusions connues (EXCLUS_RELEVE) ; mots trop communs ignorés.
// Rapprochement hors catalogue ou plusieurs marchands = toujours « à vérifier » (jamais un choix au hasard).
const MOTS_COMMUNS = new Set(['the', 'les', 'des', 'and', 'credit', 'agricole', 'societe', 'generale', 'banque', 'energie', 'gestion', 'impots', 'pro', 'perso', 'particulier', 'france', 'mobile', 'invest', ...MOTS_REGLAGES, 'saint', 'idf', 'mobilites', 'travail', 'par', 'compte', 'carte', 'prlv', 'sepa',
  'lcl', 'bred', 'bunq', 'n26', 'binance', 'paypal', 'trade', 'republic']); // banques : un prélèvement « Assurance LCL » ne dit pas qui paie la banque
const motsDe = (t) => norm(t).split(/[^a-z0-9+]+/).filter((w) => w.length >= 3 && !MOTS_COMMUNS.has(w));
/** Mots qui désignent le site : nom avant « ( » ou « - », 3 lettres et plus, mots communs ôtés. @param {string} nom */
export const motsDuSite = (nom) => [...new Set(motsDe(String(nom || '').split(/\s[-–]\s|\(/)[0]))];
// Clé du catalogue (api/_moyen_paiement.js, cle « fci-<id> ») → mot du site quand ils diffèrent
const ALIAS_CATALOGUE = /** @type {Record<string, string>} */ ({ claude: 'anthropic' });
/**
 * Exclusions : [mot du site, motif lu dans « marchand libellé moyen »] ; la ligne n'est jamais rapprochée de ce site.
 * FREE NOW (VTC) n'est pas Free ; jus d'orange ou Orange Bank ne sont pas l'opérateur ; MAKE UP FOR EVER n'est pas Make ;
 * Xbox n'est pas Microsoft 365 ; Uber Eats n'est pas une course Uber ; Prime Video n'est pas un achat Amazon ; un hôtel payé sur
 * Booking.com (par carte, ou « hôtel » dans le libellé) n'est pas l'extranet Booking des locations ; AWS (Amazon Web Services)
 * n'est pas un achat Amazon ; Bolt Food n'est pas une course Bolt ; EDF n'est pas Saur. Reprises pour l'expéditeur d'un mail (controlerMail).
 */
export const EXCLUS_RELEVE = Object.freeze([
  ['free', /\bfree ?now\b/], ['orange', /\bjus\b|orange ?bank/], ['make', /make ?up|\bfor ?ever\b/], ['microsoft', /xbox|game ?pass|minecraft|\bstore\b/],
  ['uber', /\beats\b|uber ?eats/], ['amazon', /prime ?video|\baws\b|web ?services/], ['booking', /hotel|\bcarte\b|\bcb\b/], ['bolt', /bolt ?food|\bfood\b/],
  ['saur', /\bedf\b/]
]);
/** Premier mot du marchand d'une ligne de la table (clé du catalogue d'abord). @param {any} r */
function premierMotMarchand(r) {
  const cle = String(r.cle || '');
  const pre = SOCIETE_ABONNEMENTS ? `${norm(SOCIETE_ABONNEMENTS.id)}-` : null; // clé du catalogue des abonnements (api/_moyen_paiement.js)
  if (pre && cle.startsWith(pre)) { const id = cle.slice(pre.length); return { mot: ALIAS_CATALOGUE[id] || id, catalogue: true }; }
  return { mot: norm(cle || r.marchand).split(/[^a-z0-9+]+/).filter(Boolean)[0] || '', catalogue: false };
}
// IBAN (règle générale, 3e et 4e relectures du 07/12) : 2 lettres, 2 chiffres, puis des blocs de 4 caractères (lettres et
// chiffres, collés ou séparés par des espaces (insécables comprises), points ou tirets), le dernier bloc de 1 à 4 ; 11 à 30 caractères après la clé.
// Ce qui suit l'IBAN (« du 05 12 2026 », « LOYER », « et carte … ») n'est jamais pris dans l'IBAN.
const IBAN = /\b([a-z]{2})(\d{2})[\s.-]*([a-z0-9]{4}(?:[\s.-]*[a-z0-9]{4}){1,6}(?:[\s.-]*[a-z0-9]{1,3})?)\b/gi;
function masquerIban(m, pays, _cle, corps) {
  const brut = corps.replace(/[^a-z0-9]/gi, ''), colle = (brut.match(/\d([a-z]{3,})$/i) || ['', ''])[1]; // « 189LOYER » : mot collé gardé à part
  const car = colle ? brut.slice(0, -colle.length) : brut;
  if (car.length < 11 || car.length > 30 || (car.match(/\d/g) || []).length < 4) return m;
  return `${pays.toUpperCase()}•• •••• ${car.slice(-4).toUpperCase()}${colle}`;
}
// IBAN déjà abrégé (« FR76 2763 …4242 », « FR76 3000 ….. 7890 189 ») : « … » + les 4 DERNIERS caractères de tout ce qui suit le masque
const IBAN_ABREGE = /\b[a-z]{2}\d{2}(?:[\s.-]*[a-z0-9]{1,4})*[\s.-]*[…•*]+[\s.…•*-]*([a-z0-9]{1,4}(?:[\s.-]*[a-z0-9]{4})*(?:[\s.-]*\d[a-z0-9]{0,2})?)\b/gi;
/**
 * Masque d'un libellé de relevé ou d'un payeur avant l'envoi à l'écran (relecture du 07/12) : tout IBAN, entier (« FR•• •••• »
 * + 4 derniers caractères) ou abrégé (« …4242 ») ; toute suite de 12 chiffres ou plus (carte, compte, RIB, référence), avec
 * espaces, points, tirets ou * entre les chiffres (carte déjà en partie masquée comprise), réduite à « •••• » + ses 4 derniers
 * chiffres. L'Excel (scripts/tableau-sites-excel.py) passe par cette fonction (scripts/preuves-sites.mjs). @param {string} t
 */
export function masquerLibelle(t) {
  return String(t ?? '')
    .replace(IBAN, masquerIban)
    // IBAN abrégé plus court (« FR76 2763 …4242 ») : seulement « …4242 »
    .replace(IBAN_ABREGE, (m, fin) => {
      const brut = fin.replace(/[^a-z0-9]/gi, ''), colle = (brut.match(/\d([a-z]{3,})$/i) || ['', ''])[1], c = colle ? brut.slice(0, -colle.length) : brut;
      return c.length >= 4 ? `…${c.slice(-4).toUpperCase()}${colle}` : m;
    })
    // carte en partie masquée par des X (« 4970 12XX XXXX 9012 »)
    .replace(/\b\d{4}[\s.-]*[\dx*]{4}[\s.-]*[\dx*]{4}[\s.-]*(\d{4})\b/gi, (_m, fin) => `•••• ${fin}`)
    // séparateurs : espaces (doubles, insécables U+00A0 et U+202F comprises), points, tirets
    .replace(/[\d*](?:[\s.\-]*[\d*]){10,}[\s.\-]*\d/g, (m) => `•••• ${m.replace(/\D/g, '').slice(-4)}`);
}
// Qui doit payer d'après le module du site (même vocabulaire que doit_payer de api/_moyen_paiement.js)
const payeurDuModule = (m) => { const x = norm(m), s = SOCIETES_TENUES.find((y) => norm(y.id) === x); return s ? s.court : x === 'perso' ? 'perso' : /^lmnp/.test(x) ? 'LMNP' : null; }; // 07/12 (T13)
/**
 * Moyen de paiement lu dans les relevés pour un site, ou null (aucun marchand reconnu).
 * @param {any} s site @param {any[]} table lignes de moyensDePaiement (cle, marchand, moyen, dernier { date, montant, libelle }, frequence)
 */
export function payeParReleve(s, table) {
  const mots = motsDuSite(s.site);
  if (!mots.length || !Array.isArray(table)) return null;
  const lignes = table.filter((r) => {
    if (!r || !r.dernier) return false;
    const { mot } = premierMotMarchand(r);
    if (!mots.includes(mot)) return false;
    const texte = norm(`${r.marchand} ${r.dernier.libelle} ${r.moyen || ''}`);
    return !EXCLUS_RELEVE.some(([m, re]) => m === mot && /** @type {RegExp} */ (re).test(texte));
  });
  if (!lignes.length) return null;
  const r = [...lignes].sort((a, b) => String(b.dernier.date).localeCompare(String(a.dernier.date)))[0];
  const p = premierMotMarchand(r), marchands = [...new Set(lignes.map((x) => x.marchand))], attendu = payeurDuModule(s.module);
  const aVerifier = [marchands.length > 1 ? `plusieurs marchands du relevé correspondent : ${marchands.join(', ')}` : '',
    marchands.length === 1 && lignes.length > 1 ? `plusieurs paiements du relevé (contrats) visent ce site : ${lignes.length} lignes « ${marchands[0]} »` : '',
    p.catalogue ? '' : 'marchand hors du catalogue des abonnements : rapproché par son nom seulement',
    attendu && r.doit_payer === attendu ? '' : `doit payer « ${r.doit_payer || 'inconnu'} » ≠ module du site « ${s.module || '?'} »${attendu ? ` (attendu « ${attendu} »)` : ''}`].filter(Boolean).join(' ; ');
  return { moyen: r.moyen, date: r.dernier.date, marchand: r.marchand, frequence: r.frequence || null, doit_payer: r.doit_payer || null,
    // libellé masqué ici, avant l'envoi (numéros de carte, de compte, IBAN : 4 derniers caractères seulement)
    source: { type: 'releve', releve: 'Pointage bancaire (table des paiements récurrents)', ligne: `${r.dernier.date} ${masquerLibelle(r.dernier.libelle)} ${r.dernier.montant}` },
    methode: `premier mot du marchand du relevé « ${p.mot} »${p.catalogue ? ' (catalogue des abonnements)' : ''} = mot du nom du site`,
    ...(aVerifier ? { aVerifier } : {}) };
}

// ---------- « Mail qui reçoit » (07/12, demande de Franck) ----------
// L'adresse qui reçoit vraiment les factures et les messages d'un site : jamais recopiée de l'identifiant ; seulement le
// destinataire d'un mail réellement reçu (source de type « mail » : id du mail, expéditeur, destinataire, date ; règle V1).
// Sans mail sûr : vide, avec la raison (« aucun mail trouvé »), jamais devinée. Une adresse qu'aucun robot ne lit
// (config/boites.json, COL15 : boîte non connectée, jamais lue, ou inconnue) est signalée « boîte non lue par l'outil ».
// Relecture du 07/12 : un mail ne prouve l'adresse que s'il vient du compte lui-même (NATURES_MAIL : facture, reçu, relevé, avis,
// alerte de connexion, document disponible), si `de` est l'expéditeur réel du mail qui porte l'id (jamais un transfert ni un
// en-tête recopié) et, quand le site est connu, si l'expéditeur est du même service (domaine qui porte un mot du nom du site ou
// de son adresse de connexion). Publicités (mk., marketing., news.…) et mails d'un autre service : refusés.
export const NATURES_MAIL = Object.freeze(['facture', 'reçu', 'relevé', 'avis d’échéance', 'avis de versement', 'alerte de connexion', 'document disponible']);
// 3e relecture du 07/12 : l'objet du mail doit dire la nature déclarée (texte sans accents)
const OBJET_NATURE = /** @type {Record<string, RegExp>} */ ({
  facture: /factur|invoice|\bbill/, reçu: /\brecu\b|receipt|accuse de reception|justificatif|commande|paiement|payment/, relevé: /releve|statement|extrait de compte/,
  'avis d’échéance': /echeanc/, 'avis de versement': /versement|payout|virement/, 'alerte de connexion': /connexion|sign-?in|log ?in|new device|nouvel appareil|securite|security/,
  'document disponible': /document|nouveau message|disponible/
});
const TRANSFERT = /(^|[^a-z])(re|tr|fw|fwd)\s*:|transf[eé]r|en-t[eê]te .*recopi|mail d.origine/i;
// expéditeurs d'envoi en masse ou publicitaires (sous-domaines infos., e., email., mk.… ; mk-abritel.fr)
const PUB = /(^|\.)(mk|marketing|news|newsletter|promo|promotions?|offres?|mailing|campaigns?|infos?|e|email|emails)\.|(^|\.)mk-[a-z0-9-]+\./i;
// domaines de Franck : un mail venu de chez lui ne prouve rien sur le service
// début d'adresse publicitaire (offres@, promo@, news@…)
const PUB_ADRESSE = /^(mk|marketing|news|newsletters?|promo|promos|promotions?|offres?|offers?|deals?|mailing|campaigns?|bonsplans|bons-plans)([._+-]|$)/i;
// domaines partagés par des milliers de comptes : un mot du site dans le sous-domaine ne prouve rien
const DOMAINES_PARTAGES = /(^|\.)(vercel\.app|github\.io|netlify\.app|herokuapp\.com|pages\.dev|web\.app|firebaseapp\.com|azurewebsites\.net|blogspot\.com|wordpress\.com|wixsite\.com|gmail\.com|googlemail\.com|outlook\.com|hotmail\.[a-z.]+|yahoo\.[a-z.]+|icloud\.com|sendgrid\.net|mailchimp\.com|mcsv\.net|amazonses\.com)$/i;
const DOMAINES_FRANCK = new RegExp(`(^|\\.)(${(PROFIL.domainesPerso || []).map((d) => String(d).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '(?!)'})$`, 'i'); // 07/12 (T13) : config/profil.json
// alerte de connexion reçue depuis les essais du robot (06 et 07/12) : peut venir de nos propres connexions, jamais une preuve
const ESSAIS_ROBOT_DEPUIS = req('../config/sites-depart.json').essaisRobotDepuis || '9999'; // 07/12 (T13) : config/sites-depart.json
// mots qui ne désignent pas un service : villes, « saint », mots vides
const MOTS_VIDES = new Set(['the', 'les', 'des', 'and', 'par', 'pro', 'perso', 'mail', 'site', 'www', 'compte', 'energie', 'gestion', 'login', 'auth', 'app', 'espace', 'client',
  'saint', 'sainte', ...MOTS_REGLAGES, 'paris', 'lyon', 'france', 'idf',
  'credit', 'agricole', 'mobile', 'invest', 'bank', 'banque', 'info', 'infos', 'societe', 'generale', 'particulier', 'professionnel']); // 4e relecture : mots communs à plusieurs services
const sansAcc = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** L'expéditeur est-il du service du site ? (jamais par une ville ni « saint » ; exclusions EXCLUS_RELEVE) @param {string} de @param {any} site fiche (site, connexion) */
export function expediteurDuSite(de, site) {
  const dom = norm(String(de || '').split('@')[1] || ''), parts = dom.split('.').slice(0, -1), labels = [...parts.map((l) => l.replace(/-/g, '')), ...parts.flatMap((l) => l.split('-'))].filter((l) => l && !MOTS_VIDES.has(l));
  let hote = ''; try { hote = new URL(String(site.connexion || '')).hostname; } catch { hote = ''; }
  const racines = [...norm(site.site).split(/[^a-z0-9]+/), ...(norm(hote).split('.').slice(-2)[0] || '').split('-'), (norm(hote).split('.').slice(-2)[0] || '').replace(/-/g, '')].filter((w) => w.length >= 3 && !MOTS_VIDES.has(w));
  const texte = sansAcc(de).replace(/[@._-]/g, ' ');
  if (EXCLUS_RELEVE.some(([m, re]) => racines.some((r) => r === m || r.startsWith(String(m))) && /** @type {RegExp} */ (re).test(texte))) return false;
  return labels.some((l) => racines.some((r) => l.includes(r) || (l.length >= 4 && r.includes(l))));
}
/**
 * Contrôle d'un « mail qui reçoit » (V1) : enregistrement complet, source = mail reçu du compte (nature dite par l'objet), jamais
 * une réponse ni un transfert, jamais une publicité ni un envoi en masse, jamais un domaine de Franck, jamais une alerte de
 * connexion des jours d'essais du robot, expéditeur du service du site (si le site est donné), valeur = son destinataire.
 * @param {any} e @param {any} [site] fiche du site (site, connexion)
 * @returns {{ erreur: string } | { enregistrement: { valeur: any, source: any, date: string, methode: string } }}
 */
export function controlerMail(e, site = null) {
  const c = controlerEnregistrement(e);
  if ('erreur' in c) return c;
  const src = e.source || {}, objet = sansAcc(src.objet), dom = String(src.de).split('@')[1] || '';
  if (src.type !== 'mail') return { erreur: 'le mail qui reçoit vient d’un mail réellement reçu (source « mail »), jamais de l’identifiant ni d’une autre source' };
  if (src.transfert || TRANSFERT.test(String(src.objet || '')) || TRANSFERT.test(String(e.methode || ''))) return { erreur: 'réponse, mail transféré ou en-tête recopié : `de` doit être l’expéditeur réel du mail qui porte l’id' };
  if (!NATURES_MAIL.includes(String(src.nature || ''))) return { erreur: `mail non lié au compte (nature « ${String(src.nature || 'inconnue').slice(0, 40)} ») : il faut une facture, un reçu, un relevé, un avis, une alerte de connexion ou un document disponible` };
  if (!OBJET_NATURE[src.nature].test(objet)) return { erreur: `l’objet du mail (« ${String(src.objet || '').slice(0, 60)} ») ne dit pas « ${src.nature} »` };
  if (PUB.test(dom) || PUB_ADRESSE.test(String(src.de || '').split('@')[0])) return { erreur: 'publicité ou envoi en masse (adresse d’envoi marketing) : pas un mail du compte' };
  if (DOMAINES_FRANCK.test(dom)) return { erreur: `mail venu d’un domaine de ${PRENOM} : ne prouve rien sur le service` };
  if (DOMAINES_PARTAGES.test(dom)) return { erreur: `domaine partagé (${dom}) : ne prouve pas que le mail vient du service` };
  if (src.nature === 'alerte de connexion' && String(src.recu_le) >= ESSAIS_ROBOT_DEPUIS) return { erreur: `alerte de connexion des jours d’essais du robot (depuis le ${ESSAIS_ROBOT_DEPUIS.split('-').reverse().join('/')}) : peut venir de nos propres connexions` };
  if (site && !expediteurDuSite(src.de, site)) return { erreur: `expéditeur ${src.de} d’un autre service que le site « ${String(site.site || '').slice(0, 40)} »` };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e.valeur)) || norm(e.valeur) !== norm(src.a)) return { erreur: 'la valeur doit être l’adresse destinataire du mail reçu' };
  return c;
}
/** Mail qui reçoit d'une entrée de config/sites-depart.json : { mail } (preuve) ou { mailVide } (raison). @param {any} x */
export function mailDeDepart(x) {
  if (!x || !x.mail) return { mailVide: String((x && x.mail_vide) || 'aucun mail trouvé') };
  const c = controlerMail(x.mail, x.fiche || null);
  return 'enregistrement' in c ? { mail: c.enregistrement } : { mailVide: `aucun mail sûr (${c.erreur})` };
}
/** Boîte lue par l'outil ? (config/boites.json, COL15) @param {string} adresse @returns {{ lue: boolean, note: string | null }} */
export function boiteLue(adresse) {
  const b = (req('../config/boites.json').boites || []).find((/** @type {any} */ x) => norm(x.adresse) === norm(adresse));
  return b && b.lecture === 'tri' ? { lue: true, note: null } : { lue: false, note: 'boîte non lue par l’outil' };
}

// ---------- Cases sûres (07/12, demande de Franck : case sûre = vert très léger) ----------
// Une case est sûre seulement si sa valeur a une source vérifiée (V1 : ligne de relevé, pièce avec empreinte, mail reçu avec son
// id, lecture de site datée) et une date. Sans source, « à vérifier », ambiguë ou hors catalogue : blanche. La colonne
// « Description » de Franck n'est ni lue, ni colorée, ni comptée.
export const CASES_COMPTEES = ['site', 'connexion', 'identifiant', 'mode', 'module', 'paiement', 'mail'];
const texteSource = (/** @type {any} */ src) => (!src ? '' : src.type === 'site' ? `page ${src.site}` : src.type === 'mail' ? `mail de ${src.de} à ${src.a} reçu le ${src.recu_le}` : src.type === 'releve' ? `${src.releve} : ${src.ligne}` : src.type === 'piece' ? `pièce ${String(src.empreinte).slice(0, 12)}…` : '');
/**
 * Sûreté de chaque case comptée d'un site. @param {any} s site @param {any} [paye] résultat de payeParReleve
 * @returns {Record<string, { sure: boolean, source?: string, date?: string }>}
 */
export function casesSures(s, paye = null) {
  /** @type {Record<string, { sure: boolean, source?: string, date?: string }>} */
  const out = {};
  for (const k of CASES_COMPTEES) {
    let e = null;
    if (k === 'mail') e = s.mail && 'enregistrement' in controlerMail(s.mail, s) ? s.mail : null;
    else {
      const x = s.sources && s.sources[k], c = x ? controlerEnregistrement(x) : null;
      e = c && 'enregistrement' in c && String(x.valeur) === String(s[k] || '') && String(s[k] || '').trim() ? x : null;
      // « payé par » : case vide de Franck remplie par une ligne de relevé du catalogue, sans rien « à vérifier »
      if (!e && k === 'paiement' && !String(s.paiement || '').trim() && paye && !paye.aVerifier && 'enregistrement' in controlerEnregistrement({ valeur: paye.moyen, source: paye.source, date: paye.date, methode: paye.methode })) e = { source: paye.source, date: paye.date };
    }
    out[k] = e ? { sure: true, source: texteSource(e.source), date: String(e.date) } : { sure: false };
  }
  return out;
}
/** Compteur « X cases sûres sur Y » des sites ouverts (Description jamais comptée). @param {any[]} lignes lignes de tableauSites */
export const compteurCases = (lignes) => {
  const ouverts = lignes.filter((l) => !l.clos);
  return { sures: ouverts.reduce((n, l) => n + CASES_COMPTEES.filter((k) => l.surete[k].sure).length, 0), total: ouverts.length * CASES_COMPTEES.length };
};
