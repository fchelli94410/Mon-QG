// Demandes de papiers préparées seules (06/12/2026, exigences COL6, COL8 et COL11 ; docs/MATRICE-EXIGENCES.md).
// - COL6 : un papier SANS paiement (acte, bail, IFU, attestation, bilan, PV…) dont la date limite est passée, jamais demandé
//   (ou demandé il y a plus de 30 jours sans réponse) → un brouillon de demande { a, objet, corps } prêt dans Outlook.
// - COL11 : la 2072 de chaque SCI (exercice N-1) : brouillon de relance du gérant à partir du 1er avril, alerte (tâche) à
//   partir du 30 avril si elle n'est toujours pas là.
// - COL8 : veille : un fournisseur jamais vu en banque, ou un nouvel expéditeur qui envoie une pièce jointe → une question
//   « nouveau papier à suivre ? » ; en janvier, une question pour l'année.
// Règles pures, sans réseau (tests/papiers-demandes.test.js). Seule creerBrouillons écrit dans Outlook, et seulement des
// BROUILLONS (POST /me/messages) : jamais d'envoi. Réglages : config/demandes.json.
// Réutilise : les cases du moteur « Ce qui manque » (limite, aDemander, demande), le style des relances
// (api/_coeur/relanceBrouillon.js), le nom de fournisseur comparable (api/_boite_arrivee.js), le guichet des questions (clé unique).

import { DEMANDES } from './_config.js';
import { texteParDefaut, enHtml } from './_coeur/relanceBrouillon.js';
import { normFournisseur } from './_boite_arrivee.js';

const G = 'https://graph.microsoft.com/v1.0';
const fr = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
const jours = (a, b) => Math.round((Date.parse(`${String(a).slice(0, 10)}T12:00:00Z`) - Date.parse(`${String(b).slice(0, 10)}T12:00:00Z`)) / 864e5);
const MAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
export const MAX_QUESTIONS = Number(DEMANDES.veille.maxQuestions) || 3; // questions de veille posées au plus par passage
const minuscule = (s) => String(s || '').charAt(0).toLowerCase() + String(s || '').slice(1);

// ---------- COL6 : papiers sans paiement en retard ----------

// Un papier « sans paiement » : aucun débit en banque ne le réclame (la banque ne le verra jamais manquer).
/** @param {any} doc @param {any} [cfg] */
export const estSansPaiement = (doc, cfg = DEMANDES) => !!doc && (doc.sansPaiement === true || (doc.sansPaiement !== false && cfg.sansPaiement.test(`${doc.nom || ''} ${doc.id || ''}`)));

// À qui demander : la personne de la dernière demande (relance au même endroit), sinon le comptable si c'est lui qui le fournit.
/** @param {any} doc @param {any} c @param {any} [cfg] */
export function destinataire(doc, c, cfg = DEMANDES) {
  const deja = c && c.demande && String(c.demande.a || '').split(',').map((x) => x.trim()).find((x) => MAIL.test(x));
  if (deja) return { a: deja.match(MAIL)[0], nom: deja.replace(/<[^>]*>/, '').trim() || null };
  if (doc.collecte === 'comptable') { const k = cfg.contacts.comptable || {}; return { a: k.mail || '', nom: k.nom || null }; }
  return null; // « à récupérer toi-même » (site, espace client) : personne à qui écrire
}

// Papiers sans paiement en retard, dans les états du moteur (etatGestion de chaque société).
// → [{ cle, type: 'demande' | 'relance', societe, groupe, doc, periode, libelle, limite, retard, a, contact, ou }]
/** @param {any[]} etats @param {string} auj AAAA-MM-JJ @param {any} [cfg] */
export function papiersEnRetard(etats, auj, cfg = DEMANDES) {
  const l = [], vus = new Set();
  const relanceAvant = new Date(Date.parse(auj) - (cfg.relanceApresJours || 30) * 864e5).toISOString().slice(0, 10);
  for (const d of etats || []) {
    if (!d || d.erreur) continue;
    for (const g of d.groupes || []) for (const doc of g.docs || []) {
      if (!estSansPaiement(doc, cfg)) continue;
      for (const c of doc.cases || []) {
        if (c.etat !== 'manque' || (c.limite && c.limite >= auj)) continue;
        const type = c.aDemander ? 'demande' : c.demande && !c.malAdresse && String(c.demande.date) < relanceAvant ? 'relance' : null;
        if (!type) continue;
        const qui = destinataire(doc, c, cfg);
        if (!qui) continue;
        // un papier suivi à deux endroits (SCI de Chelsy aussi dans « Sociétés (contrôle) ») : une seule demande
        const cle = `papier:${doc.memeQue || `${d.societe}|${g.id}|${doc.id}`}|${c.periode}|${type}${type === 'relance' ? '|' + c.demande.date : ''}`;
        if (vus.has(cle)) continue;
        vus.add(cle);
        l.push({ cle, type, societe: d.nom, groupe: d.societe === 'participations' ? g.nom : null, doc: doc.nom, periode: c.periode, libelle: c.libelle || c.periode,
          limite: c.limite || null, retard: c.limite ? jours(auj, c.limite) : null, a: qui.a, contact: qui.nom, ou: doc.ou || '', ...(c.demande ? { demandeLe: c.demande.date } : {}) });
      }
    }
  }
  return l;
}

// Brouillon de demande (pur) : { a, objet, corps }, dans le style de Franck (« Sincères Salutations. » puis « Franck »).
/** @param {any} p entrée de papiersEnRetard */
export function brouillonDemande(p) {
  const qui = p.groupe || p.societe;
  const quoi = `${minuscule(p.doc)} (${p.libelle})${qui ? ` de ${qui}` : ''}`;
  if (p.type === 'relance') {
    const corps = texteParDefaut({ contact: p.contact, objet: `${quoi}, demandé le ${fr(p.demandeLe)}`, nb_relances: 1 });
    return { a: p.a || '', objet: `Relance : ${p.doc} ${p.libelle}${qui ? ` – ${qui}` : ''}`.slice(0, 120), corps };
  }
  const corps = `Bonjour,\n\nPouvez-vous m'envoyer ${quoi} ?\nJe ne l'ai pas encore reçu${p.limite ? ` et je l'attendais au plus tard le ${fr(p.limite)}` : ''}.\n\nSincères Salutations.\nFranck`;
  return { a: p.a || '', objet: `Demande : ${p.doc} ${p.libelle}${qui ? ` – ${qui}` : ''}`.slice(0, 120), corps };
}

// ---------- COL11 : 2072 des SCI ----------

// État de la 2072 de l'exercice an (déposée par le gérant avant mai de l'année an+1). La 2072 arrive avec la liasse de la SCI :
// elle est reçue quand la case « Bilan et liasse » de l'exercice est remplie dans « Sociétés (contrôle) ».
// → { an, phase: 'tot' | 'relance' | 'alerte' | 'hors', manquantes: [{ groupe, nom, a, gerant }] }
/** @param {any[]} etats @param {string} auj @param {any} [cfg] */
export function etat2072(etats, auj, cfg = DEMANDES) {
  const y = Number(String(auj).slice(0, 4)), an = y - 1, md = String(auj).slice(5, 10);
  const phase = md < '04-01' ? 'tot' : md < '04-30' ? 'relance' : 'alerte';
  const part = (etats || []).find((d) => d && d.societe === 'participations');
  const manquantes = [];
  for (const s of cfg.sci2072 || []) {
    const g = part && (part.groupes || []).find((x) => x.id === s.groupe);
    const bilan = g && (g.docs || []).find((x) => x.id === 'bilan');
    const c = bilan && (bilan.cases || []).find((x) => String(x.periode) === String(an));
    if (c && c.etat === 'ok') continue;
    if (!part || !g) continue; // société non lue : jamais « absente » au hasard
    manquantes.push({ groupe: s.groupe, nom: s.nom, a: s.mail || '', gerant: s.gerant || null });
  }
  return { an, phase: part ? phase : 'hors', manquantes };
}

// Brouillon de relance du gérant (pur).
/** @param {{ nom: string, a?: string, gerant?: string | null }} s @param {number} an */
export function brouillon2072(s, an) {
  const prenom = String(s.gerant || '').trim().split(/\s+/)[0];
  return {
    a: s.a || '',
    objet: `Déclaration 2072 ${an} – ${s.nom}`,
    corps: `${prenom ? `Bonjour ${prenom},` : 'Bonjour,'}\n\nPouvez-vous m'envoyer la déclaration 2072 de ${s.nom} pour ${an}, avec l'annexe des associés (2072-A) ?\nJ'en ai besoin pour les déclarations de mai.\n\nSincères Salutations.\nFranck`
  };
}

// Brouillons à préparer pour la 2072 (du 1er avril à la fin de l'année) et alerte (à partir du 30 avril).
/** @param {any[]} etats @param {string} auj @param {any} [cfg] */
export function suivi2072(etats, auj, cfg = DEMANDES) {
  const e = etat2072(etats, auj, cfg);
  if (e.phase === 'tot' || e.phase === 'hors' || !e.manquantes.length) return { ...e, brouillons: [], alerte: null };
  const brouillons = e.manquantes.map((s) => ({ cle: `2072:${s.groupe}:${e.an}`, ...brouillon2072(s, e.an) }));
  const noms = e.manquantes.map((s) => s.nom).join(', ');
  const alerte = e.phase === 'alerte' ? {
    titre: `2072 ${e.an} pas reçue au 30 avril : ${noms}`.slice(0, 120),
    detail: `Relancer les gérants (brouillons prêts dans Outlook depuis le 1er avril). Sans la 2072, la part de résultat des SCI ne peut pas être déclarée en mai.`,
    source_id: `2072:${e.an}`
  } : null;
  return { ...e, brouillons, alerte };
}

// ---------- Outlook : brouillons seulement, jamais d'envoi ----------

// deja : clés déjà préparées (un brouillon par clé, jamais deux). f : fetch (remplacé dans les tests).
/** @param {string} at @param {{ cle: string, a: string, objet: string, corps: string }[]} brouillons @param {{ deja?: Record<string, any>, f?: typeof fetch }} [o] */
export async function creerBrouillons(at, brouillons, { deja = {}, f = fetch } = {}) {
  const crees = [], erreurs = [];
  for (const b of brouillons || []) {
    if (!b || !b.cle || deja[b.cle]) continue;
    const corps = { subject: b.objet, body: { contentType: 'HTML', content: enHtml(b.corps) }, toRecipients: MAIL.test(b.a || '') ? [{ emailAddress: { address: b.a } }] : [] };
    try {
      const r = await f(`${G}/me/messages`, { method: 'POST', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
      if (!r.ok) { erreurs.push(`${b.objet} : Outlook ${r.status}`); continue; }
      const m = await r.json();
      crees.push({ cle: b.cle, id: m.id, lien: m.webLink || null, objet: b.objet });
    } catch (e) { erreurs.push(`${b.objet} : ${e.message}`); }
  }
  return { crees, erreurs };
}

// ---------- COL8 : veille « nouveau papier à suivre ? » ----------

const BRUIT = /^(prlv|prelevement|prelvt|sepa|europeen|carte|cb|vir|virement|inst|instantane|recu|emis|de|du|des|le|la|les|from|pour|ech|web|paiement|achat|facture|fact|ref|mandat|x\d+|\d+.*)$/;
// Fournisseur lu dans un libellé de relevé (« PRLV SEPA OHM ENERGIE REF 123 » → « ohm energie »).
/** @param {string} libelle */
export function fournisseurDuLibelle(libelle) {
  const mots = String(libelle || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\d{1,2}[/.]\d{1,2}([/.]\d{2,4})?/g, ' ')
    .split(/[^a-z0-9]+/).filter((w) => w && !BRUIT.test(w));
  return normFournisseur(mots.slice(0, 3).join(' '));
}

// Débits dont le fournisseur n'est connu nulle part (catalogue, règles du relevé, question déjà posée).
// connus : expressions (mots des documents attendus, règles du relevé) ; deja : fournisseurs déjà vus ou déjà demandés.
/** @param {any[]} operations [{ date, libelle, montant, sens?, compteProbable? }] @param {{ connus?: any[], deja?: Set<string> | string[] }} [o] */
export function nouveauxFournisseurs(operations, { connus = [], deja = [] } = {}) {
  const vus = new Set(deja), l = [];
  for (const o of operations || []) {
    if (!o || o.sens === 'credit' || o.compteProbable) continue;
    if (connus.some((re) => re && typeof re.test === 'function' && String(re) !== '/./i' && String(re) !== '/./' && re.test(o.libelle))) continue;
    const n = fournisseurDuLibelle(o.libelle);
    if (!n || vus.has(n)) continue;
    vus.add(n);
    l.push({ cle: `veille:banque:${n}`, fournisseur: n, texte: `Nouveau fournisseur en banque : « ${n} » (${fr(o.date)}, ${String(o.libelle).slice(0, 60)}, ${o.montant} €). Nouveau papier à suivre ?` });
  }
  return l;
}

// Mails avec pièce jointe d'un expéditeur jamais vu (ni Franck lui-même).
/** @param {any[]} mails messages Graph (from, hasAttachments, subject, receivedDateTime) @param {{ connus?: Set<string> | string[], moi?: RegExp }} [o] */
export function nouveauxExpediteurs(mails, { connus = [], moi = DEMANDES.veille.moi } = {}) {
  const vus = new Set([...connus].map((x) => String(x).toLowerCase())), l = [];
  for (const m of mails || []) {
    const e = (m && m.from && m.from.emailAddress) || {};
    const adr = String(e.address || '').toLowerCase();
    if (!m || !m.hasAttachments || !MAIL.test(adr) || (moi && moi.test(adr)) || vus.has(adr)) continue;
    vus.add(adr);
    l.push({ cle: `veille:mail:${adr}`, adresse: adr, texte: `Nouvel expéditeur avec pièce jointe : ${e.name ? `${e.name} <${adr}>` : adr} (« ${String(m.subject || '').slice(0, 60)} »). Nouveau papier à suivre ?` });
  }
  return l;
}

// Adresses vues dans une liste de mails (pour la mémoire des expéditeurs connus).
/** @param {any[]} mails */
export const adressesDe = (mails) => [...new Set((mails || []).map((m) => String((((m || {}).from || {}).emailAddress || {}).address || '').toLowerCase()).filter((x) => MAIL.test(x)))];

// Question de janvier : une fois par an.
/** @param {string} auj */
export function questionJanvier(auj) {
  if (String(auj).slice(5, 7) !== '01') return null;
  const an = String(auj).slice(0, 4);
  return { cle: `veille:janvier:${an}`, texte: `Nouvelle année ${an} : un nouveau papier à suivre (nouveau contrat, bail, prêt, assurance, abonnement, compte) ?` };
}

// Question pour le guichet (clé unique : jamais posée deux fois).
/** @param {{ cle: string, texte: string }} v */
export const questionVeille = (v) => ({
  cle: v.cle, texte: v.texte, action: { type: 'info' },
  contexte: { titre: 'Nouveau papier à suivre ?', sous: v.texte, source: 'veille' }
});
