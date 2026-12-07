// Preuves du tableau des sites (07/12/2026, sorti de api/_sites.js, plafond de 700 lignes) : « payé par » lu dans les relevés,
// masque des libellés de relevé, « Mail qui reçoit » prouvé par un mail reçu, cases sûres (vert) et compteur. Fonctions pures,
// ré-exportées par api/_sites.js (tests/tableau-sites.test.js).
import { createRequire } from 'node:module';
import { controlerEnregistrement } from './_verite.js';
import { normaliser } from './_formats.js';

const req = createRequire(import.meta.url);
const norm = (s) => normaliser(s); // même règle de comparaison que api/_sites.js

// ---------- « Payé par » lu dans les relevés (07/12, COL14 › COL17) ----------
// Source : la table des paiements récurrents gardée la nuit (qg_etat « moyens-paiement », api/_moyen_paiement.js : débits du
// pointage bancaire de tous les comptes et dépenses PayPal jugées ; dernier moyen, date, libellé de la ligne). Jamais écrite
// dans la fiche : affichée à côté de la colonne « Source de paiement » de Franck, avec sa ligne de relevé (V1).
// Rapprochement (relecture du 07/12) : le PREMIER mot du marchand (clé du catalogue des abonnements de FCI, sinon premier mot
// du marchand lu par marchandDe) doit être un mot du nom du site (avant la parenthèse ou le tiret) ; un mot trouvé ailleurs dans
// le libellé ne suffit plus (« JUS ORANGE » n'est pas Orange). Exclusions connues (EXCLUS_RELEVE) ; mots trop communs ignorés.
// Rapprochement hors catalogue ou plusieurs marchands = toujours « à vérifier » (jamais un choix au hasard).
const MOTS_COMMUNS = new Set(['the', 'les', 'des', 'and', 'credit', 'agricole', 'societe', 'generale', 'banque', 'energie', 'gestion', 'impots', 'pro', 'perso', 'particulier', 'france', 'mobile', 'invest', 'chelsy', 'fci', 'arles', 'courbevoie', 'saint', 'maurice', 'idf', 'mobilites', 'travail', 'par', 'compte', 'carte', 'prlv', 'sepa',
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
 * Booking.com (par carte, ou « hôtel » dans le libellé) n'est pas l'extranet Booking des locations.
 */
export const EXCLUS_RELEVE = Object.freeze([
  ['free', /\bfree ?now\b/], ['orange', /\bjus\b|orange ?bank/], ['make', /make ?up|\bfor ?ever\b/], ['microsoft', /xbox|game ?pass|minecraft|\bstore\b/],
  ['uber', /\beats\b/], ['amazon', /prime ?video/], ['booking', /hotel|\bcarte\b|\bcb\b/]
]);
/** Premier mot du marchand d'une ligne de la table (clé du catalogue d'abord). @param {any} r */
function premierMotMarchand(r) {
  const cle = String(r.cle || '');
  if (/^fci-/.test(cle)) { const id = cle.slice(4); return { mot: ALIAS_CATALOGUE[id] || id, catalogue: true }; }
  return { mot: norm(cle || r.marchand).split(/[^a-z0-9+]+/).filter(Boolean)[0] || '', catalogue: false };
}
/**
 * Masque d'un libellé de relevé avant l'envoi à l'écran (relecture du 07/12) : IBAN et suites de 12 à 19 chiffres (carte,
 * compte, référence) réduits à leurs 4 derniers caractères. @param {string} t
 */
export function masquerLibelle(t) {
  return String(t ?? '')
    .replace(/\b([a-z]{2})\d{2}(?:[ .-]?(?=[a-z]{0,3}\d)[a-z0-9]{1,4}){3,8}\b/gi, (m, pays) => { const c = m.replace(/[\s.-]/g, ''); return c.length >= 14 && c.length <= 34 && /\d{6}/.test(c) ? `${pays.toUpperCase()}•• •••• ${c.slice(-4).toUpperCase()}` : m; })
    .replace(/\b\d{4}(?:[ -]\d{4}){2}[ -]\d{1,7}\b|\d{12,19}/g, (m) => { const n = m.replace(/\D/g, ''); return n.length >= 12 && n.length <= 19 ? `•••• ${n.slice(-4)}` : m; });
}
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
  const p = premierMotMarchand(r), marchands = [...new Set(lignes.map((x) => x.marchand))];
  const aVerifier = [marchands.length > 1 ? `plusieurs marchands du relevé correspondent : ${marchands.join(', ')}` : '', p.catalogue ? '' : 'marchand hors du catalogue des abonnements : rapproché par son nom seulement'].filter(Boolean).join(' ; ');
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
/**
 * Contrôle d'un « mail qui reçoit » (V1) : enregistrement complet, source = mail reçu, valeur = son destinataire.
 * @param {any} e @returns {{ erreur: string } | { enregistrement: { valeur: any, source: any, date: string, methode: string } }}
 */
export function controlerMail(e) {
  const c = controlerEnregistrement(e);
  if ('erreur' in c) return c;
  if (!e.source || e.source.type !== 'mail') return { erreur: 'le mail qui reçoit vient d’un mail réellement reçu (source « mail »), jamais de l’identifiant ni d’une autre source' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e.valeur)) || norm(e.valeur) !== norm(e.source.a)) return { erreur: 'la valeur doit être l’adresse destinataire du mail reçu' };
  return c;
}
/** Mail qui reçoit d'une entrée de config/sites-depart.json : { mail } (preuve) ou { mailVide } (raison). @param {any} x */
export function mailDeDepart(x) {
  if (!x || !x.mail) return { mailVide: String((x && x.mail_vide) || 'aucun mail trouvé') };
  const c = controlerMail(x.mail);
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
    if (k === 'mail') e = s.mail && 'enregistrement' in controlerMail(s.mail) ? s.mail : null;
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
