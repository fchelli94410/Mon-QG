// 08/12/2026 (go de Franck, étude « collecter toutes les factures ») : partir de chaque paiement pour chercher SA facture.
// Pour chaque débit « à justifier » du pointage (LMNP et sociétés), une recherche ciblée dans Outlook : le marchand du
// libellé, des mails reçus de 15 jours avant à 40 jours après le paiement, et le montant EXACT au centime lu dans le mail
// ou dans son PDF (texte du PDF gratuit, jamais d'IA). Rien n'est deviné :
// - une seule pièce trouvée : rangée dans le dossier sûr (dossier du bien quand le compte n'en paie qu'un, frais du mois de
//   la société), nommée « date - marchand - Facture - montant - entité » pour que le prochain pointage la relie ;
// - le compte paie plusieurs biens : « Justificatifs à classer » (revue finale) ;
// - plusieurs pièces possibles : rien rangé, les pistes sont gardées pour la revue finale ;
// - un mail sans PDF ne compte que s'il porte vendeur, date, montant et numéro (mentionsPiece).
// Étape de nuit op=garde&quoi=cibler (controles-nuit.yml), bornée à 35 s, quelques débits par passage, état dans qg_etat.
import { cleMarchand } from './_marchands.js';
import { nomRange } from './_nom_range.js';
import { LMNP as CONFIG_LMNP, POINTAGE } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
const COMPTA = (an) => CONFIG_LMNP.chemins.COMPTA.replace('{aa}', String(an).slice(2));
export const AVANT = 15, APRES = 40; // jours autour du paiement (une facture arrive avant ou après le débit)
export const PAR_PASSAGE = 8, ESSAIS_MAX = 4, ATTENTE_JOURS = 7;
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const jourDe = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));
const plus = (jour, n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

// ---------- Lecture d'un texte (fonctions pures) ----------
// montant : 2 décimales ; tout séparateur avant elles est un séparateur de milliers (« 1 234,56 », « 1.234,56 », « 1,234.56 »)
const NOMBRE = /(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+[,.]\d{2}|\d{1,6}[,.]\d{2})(?!\d|[.,/-]\d)/g; // pas une date « 03.12.2026 »
/** Tous les montants écrits dans un texte, en centimes. @param {string} texte */
export function centimesDans(texte) {
  const s = new Set();
  for (const m of String(texte || '').matchAll(NOMBRE)) s.add(Number(m[1].replace(/\D/g, '')));
  return s;
}
/** Numéro de facture, de reçu, de commande ou de transaction écrit dans le texte (avec au moins un chiffre), ou null. */
export function numeroDans(texte) {
  const re = /(?:facture|invoice|re[çc]u|receipt|commande|order|transaction|r[ée]f[ée]rence|\bref\b\.?)\s*(?:n[°o]\.?|no\.?|num[ée]ro|number|#|id)?\s*[:.]?\s*#?\s*([A-Z0-9][A-Z0-9\-/_.]{3,40})/gi;
  for (const m of String(texte || '').matchAll(re)) { const n = m[1].replace(/[.\-/_]+$/, ''); if (/\d/.test(n) && n.length >= 4) return n; }
  return null;
}
const MOIS = 'janv|f[ée]vr?|mars|avr|mai|juin|juil|ao[uû]t|sept?|oct|nov|d[ée]c|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
/** Une date écrite dans le texte (31/12/2026, 2026-12-31, 31 déc. 2026, Dec 31, 2026). */
export function dateDans(texte) {
  const t = String(texte || '');
  return /\b\d{1,2}[/.-]\d{1,2}[/.-](?:20)?\d\d\b/.test(t) || /\b20\d\d-\d\d-\d\d\b/.test(t)
    || new RegExp(`\\b\\d{1,2}(?:er)?\\s+(?:${MOIS})[a-zéû]*\\.?\\s+20\\d\\d\\b`, 'i').test(t) || new RegExp(`\\b(?:${MOIS})[a-z]*\\.?\\s+\\d{1,2},?\\s+20\\d\\d\\b`, 'i').test(t);
}
const SIREN_TVA = /\b(?:siren|siret|rcs|tva intracom|vat (?:no|number|id)|n[°o] tva|FR\s?\d{2}\s?\d{9})\b/i;
/**
 * Un mail (ou un texte) n'est une pièce comptable que s'il porte vendeur, date, montant et numéro (étude du 08/12).
 * vendeur : nom connu (liste fermée des fournisseurs, expéditeur reconnu) ; sinon un SIREN, SIRET ou n° de TVA écrit.
 * @param {string} texte @param {{ vendeur?: string }} [o] Retour : { ok, manque, numero, centimes }
 */
export function mentionsPiece(texte, { vendeur = '' } = {}) {
  const t = String(texte || '').slice(0, 20000);
  const centimes = centimesDans(t), numero = numeroDans(t);
  const manque = [];
  if (!String(vendeur).trim() && !SIREN_TVA.test(t)) manque.push('vendeur');
  if (!dateDans(t)) manque.push('date');
  if (!centimes.size) manque.push('montant');
  if (!numero) manque.push('numéro');
  return { ok: !manque.length, manque, numero, centimes };
}

// ---------- Quels débits chercher ----------
const MOTS_VIDES = /^(sas|sarl|sa|eurl|sasu|ltd|limited|inc|gmbh|bv|srl|spa|the|les|des|and|com|www|fr|eu|europe|france|paris|payments?|pay|services?|sepa|prlv|carte|cb|vir|virement|prelevement|facture|abonnement|online|store|shop|mkt|marketplace|sarl\.?)$/;
/** Mot cherché dans Outlook pour un marchand (premier mot utile, 3 lettres au moins), ou null. @param {string} marchand */
export function motDeRecherche(marchand) {
  const mots = sansAcc(marchand).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && /[a-z]/.test(w) && !MOTS_VIDES.test(w));
  return mots[0] || null; // le premier mot utile (« leroy merlin » → leroy, « amazon payments » → amazon)
}
const cleLigne = (l) => l.cle || `${l.compte}|${l.date}|${l.montant}|${String(l.libelle || '').slice(0, 40)}`;
/**
 * Débits à chercher : « à justifier » du pointage LMNP (lignes) et des sociétés payés par la société (depenses.lignes),
 * avec un marchand lisible ; jamais un débit « perso par défaut », décidé ou déjà justifié. Les moins essayés d'abord,
 * pas réessayés avant ATTENTE_JOURS, au plus ESSAIS_MAX fois.
 * @param {any} pointage @param {Record<string, any>} etat @param {{ auj?: string, max?: number }} [o]
 */
export function cibles(pointage, etat = {}, { auj = jourDe(Date.now()), max = PAR_PASSAGE } = {}) {
  const out = [];
  const voir = (l, entite) => {
    if (!l || l.statut !== 'à justifier' || !(Number(l.montant) > 0) || !/^\d{4}-\d\d-\d\d$/.test(String(l.date || ''))) return;
    const marchand = l.marchand || cleMarchand(l.libelle);
    const mot = marchand && motDeRecherche(marchand);
    if (!mot) return;
    const cle = cleLigne(l), e = etat[cle] || {};
    if (e.range || (e.n || 0) >= ESSAIS_MAX || (e.le && e.le > plus(auj, -ATTENTE_JOURS))) return;
    out.push({ cle, date: l.date, montant: Number(l.montant), compte: l.compte || '', libelle: String(l.libelle || ''), marchand, mot, entite, n: e.n || 0 });
  };
  for (const l of (pointage && pointage.lignes) || []) voir(l, 'LMNP');
  for (const l of ((pointage && pointage.depenses) || {}).lignes || []) if (l.paye === 'société' && l.societe && !/\?$/.test(l.societe)) voir(l, l.societe);
  return out.sort((a, b) => a.n - b.n || b.date.localeCompare(a.date)).slice(0, max);
}

// ---------- Où ranger ----------
const biensLmnp = () => CONFIG_LMNP.biens.filter((b) => b.type === 'bien' && b.nomCourt);
/**
 * Bien payé par un compte d'après config/pointage.json › biensCompte (règle lue, jamais devinée) : le bien seulement si le
 * compte n'en paie qu'un ; null si le compte en paie plusieurs, est mixte ou inconnu. @param {string} compte
 */
export function bienDuCompte(compte, { biensCompte = POINTAGE.biensCompte, mixtes = POINTAGE.comptesMixtes } = {}) {
  if (!compte || (mixtes && mixtes.test(compte))) return null;
  const regle = (biensCompte || []).find(([re]) => re.test(compte));
  if (!regle) return null;
  const biens = biensLmnp().filter((b) => regle[1].test(sansAcc(b.nomCourt)) || regle[1].test(b.nomCourt));
  return biens.length === 1 ? biens[0].nomCourt : null;
}
/** Dossier et entité où ranger la pièce trouvée pour un débit. @param {any} c @param {(soc: string, jour: string) => string|null} fraisDu */
export function dossierPour(c, fraisDu) {
  if (c.entite !== 'LMNP') { const d = fraisDu(c.entite, c.date); return d ? { dossier: d, entite: c.entite, sur: true } : null; }
  const an = Number(c.date.slice(0, 4)), bien = bienDuCompte(c.compte);
  return bien ? { dossier: `${COMPTA(an)}/${bien}`, entite: bien, sur: true } : { dossier: `${COMPTA(an)}/Justificatifs à classer`, entite: 'LMNP', sur: false };
}
/** Nom de la pièce rangée (nom unique de l'appli, montant lu dans la pièce = montant du débit au centime).
 * @param {any} c @param {string} recu @param {{ corps?: boolean, ext?: string, entite?: string }} [o] */
export function nomPiece(c, recu, { corps = false, ext = '.pdf', entite = '' } = {}) {
  const emetteur = String(c.marchand).replace(/\b\w/g, (x) => x.toUpperCase());
  return nomRange({ date: jourDe(recu), emetteur, type: corps ? 'Reçu (mail)' : 'Facture', centimes: Math.round(c.montant * 100), devise: 'EUR', entite: entite || c.entite, ext });
}

// ---------- Recherche dans Outlook ----------
async function g(at, url, opts = {}) {
  const r = await fetch(url.startsWith('http') ? url : G + url, { ...opts, headers: { Authorization: 'Bearer ' + at, ...(opts.headers || {}) } });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('droit refusé'), { reconnect: true });
  return r;
}
/** Mails du marchand dans la fenêtre (recherche Outlook sur le mot, dates relues ici). */
async function mailsDe(at, c) {
  const du = plus(c.date, -AVANT), au = plus(c.date, APRES);
  const sel = '$select=id,subject,from,receivedDateTime,hasAttachments,webLink&$top=25';
  let r = await g(at, `/me/messages?$search=${encodeURIComponent(`"${c.mot} AND received>=${du} AND received<=${au}"`)}&${sel}`);
  if (r.status === 400) r = await g(at, `/me/messages?$search=${encodeURIComponent(`"${c.mot}"`)}&${sel}`); // date non comprise : mot seul, dates relues
  if (!r.ok) throw new Error('Outlook ' + r.status);
  return ((await r.json()).value || []).filter((m) => { const j = jourDe(m.receivedDateTime); return j >= du && j <= au; });
}
const deDe = (m) => `${((m.from || {}).emailAddress || {}).name || ''} ${((m.from || {}).emailAddress || {}).address || ''}`;

/**
 * Pièces d'un débit trouvées dans ses mails : PDF dont le texte porte le montant au centime, ou mail (corps) qui est une
 * vraie pièce (mentionsPiece) avec ce montant. Le marchand doit être dans l'expéditeur, le sujet ou le texte.
 */
export async function chercher(at, c, { fin, textePDF, listerPJ }) {
  const cts = Math.round(c.montant * 100), trouve = [];
  for (const m of await mailsDe(at, c)) {
    if (Date.now() > fin) break;
    const entete = sansAcc(`${deDe(m)} ${m.subject || ''}`);
    if (m.hasAttachments) {
      for (const pj of (await listerPJ(at, m.id)).filter((x) => !x.inline && /\.pdf$/i.test(x.nom || '') && x.taille_ko < 5000).slice(0, 3)) {
        if (Date.now() > fin) break;
        const rb = await g(at, `/me/messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(pj.id)}/$value`);
        if (!rb.ok) continue;
        const buf = Buffer.from(await rb.arrayBuffer());
        const pages = await textePDF(buf); const texte = (pages || []).join('\n');
        if (texte && centimesDans(texte).has(cts) && (entete.includes(c.mot) || sansAcc(texte).includes(c.mot))) trouve.push({ mail: m, pj, buf, corps: false });
      }
    }
    if (trouve.some((x) => x.mail === m)) continue;
    const rc = await g(at, `/me/messages/${encodeURIComponent(m.id)}?$select=body`, { headers: { Prefer: 'outlook.body-content-type="text"' } });
    if (!rc.ok) continue;
    const corps = String(((await rc.json()).body || {}).content || '');
    const p = mentionsPiece(`${m.subject || ''}\n${corps}`, { vendeur: entete.includes(c.mot) ? c.marchand : '' });
    if (p.ok && p.centimes.has(cts)) trouve.push({ mail: m, corps: true });
  }
  return trouve;
}

/**
 * Étape de nuit : quelques débits par passage, recherche ciblée, rangement de la pièce quand elle est seule et sûre.
 * Dépendances injectables (tests). Retour : { ok, an, cherches, ranges[], pistes[], rien, reste }.
 */
export async function ciblerNuit(o = {}) {
  const finA = Date.now() + (o.budget || 35000);
  const an = o.an || Number(jourDe(Date.now()).slice(0, 4));
  const souv = o.souvenirs || await import('./_souvenirs.js');
  const jeton = o.jeton || (async () => (await import('./_tri.js')).jetonServeur('Mail.ReadWrite Files.ReadWrite offline_access'));
  const at = await jeton();
  if (!at) return { ok: false, erreur: 'connexion Outlook/OneDrive absente (reconnecter le tri)' };
  const L = o.lmnp || await import('./_lmnp.js');
  const pj = o.pj || await import('./_pj.js');
  const fraisDu = o.fraisDu || (await import('./_boite.js')).dossierFraisDu;
  const pointage = await L.contenuJson(at, L.pointageChemin(an));
  if (!pointage) return { ok: true, an, message: `pas de pointage ${an}` };
  const cleEtat = `cibler:${an}`;
  const etat = { ...(await souv.etatLire(cleEtat)) }; delete etat._maj;
  const liste = cibles(pointage, etat, { max: o.max || PAR_PASSAGE });
  const ranges = [], pistes = []; let rien = 0, cherches = 0;
  for (const c of liste) {
    if (Date.now() > finA - 5000) break;
    cherches++;
    const e = { n: ((etat[c.cle] || {}).n || 0) + 1, le: jourDe(Date.now()) };
    const t = await chercher(at, c, { fin: finA - 5000, textePDF: pj.textePDF, listerPJ: pj.listerPJ }).catch((err) => { if (err.reconnect) throw err; return { erreur: err.message }; });
    if (!Array.isArray(t)) { etat[c.cle] = { ...e, erreur: String(t.erreur).slice(0, 120) }; continue; }
    if (!t.length) { rien++; etat[c.cle] = e; continue; }
    const dest = dossierPour(c, fraisDu);
    if (t.length > 1 || !dest) {
      const p = { debit: `${c.date} ${c.montant.toFixed(2)} € ${c.marchand}`, compte: c.compte, mails: t.map((x) => ({ sujet: String(x.mail.subject || '').slice(0, 80), recu: x.mail.receivedDateTime, lien: x.mail.webLink })) };
      pistes.push(p); etat[c.cle] = { ...e, pistes: p.mails, pourquoi: t.length > 1 ? 'plusieurs pièces possibles' : 'dossier inconnu' };
      continue;
    }
    const x = t[0];
    const buf = x.corps ? Buffer.from(await (await g(at, `/me/messages/${encodeURIComponent(x.mail.id)}/$value`)).arrayBuffer()) : x.buf;
    const nom = nomPiece(c, x.mail.receivedDateTime, { corps: x.corps, ext: x.corps ? '.eml' : '.pdf', entite: dest.entite });
    const envoye = await pj.envoyerOneDrive(at, dest.dossier, nom, buf);
    ranges.push({ debit: `${c.date} ${c.montant.toFixed(2)} € ${c.marchand}`, nom: envoye.nom, dossier: dest.dossier, lien: envoye.webUrl, deja: !!envoye.deja_range, aClasser: !dest.sur });
    etat[c.cle] = { ...e, range: `${dest.dossier}/${envoye.nom}` };
  }
  await souv.etatEcrire(cleEtat, etat);
  return { ok: true, an, cherches, ranges, pistes, rien, reste: Math.max(0, cibles(pointage, etat, { max: 9999 }).length) };
}
