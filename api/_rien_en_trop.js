// « Rien en trop » (06/12/2026, exigence COL18, DC11 ; docs/CAHIER-DES-CHARGES-COMPTA.md, docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md).
// Le sens inverse du pointage : chaque FACTURE rangée chez une société (FCI, Chelsy) ou un bien LMNP, de l'année en cours,
// doit avoir son paiement : un débit (compte de la société ou du bien, ou compte perso pour le LMNP), une dépense PayPal, ou
// une ligne de note de frais. Sinon : une décision de Franck (« payée par l'ancienne société », « doublon », « pas encore
// payée »), sinon UNE question (guichet du cœur, clé unique, réponse gardée, quota du jour partagé avec la veille COL8).
// Réutilise : le résultat du robot de pointage (« Pointage bancaire.json » : lignes = tous les débits lus avec leur justificatif
// (robots/pointage.mjs), depenses.lignes = dépenses des sociétés et notes de frais (robots/depenses.mjs)), les fiches des
// pièces (qg_pieces, api/_pieces.js : montant, date, fournisseur), les factures en devise (debitsPourFacture,
// api/_facture_controle.js), les dépenses PayPal jugées (api/_paypal.js via paypalJugees de api/_gestion.js).
// Règles :
// - facture payée depuis un compte perso pour une société : elle doit être dans la note de frais de la société ; sinon
//   question « je l'ajoute ? » (Oui = décision « fci: … » du pointage, deciderPointage : le robot la met dans la note).
// - paiement cherché de JOURS_AVANT jours avant à JOURS_APRES jours après la date de la facture, même montant au centime
//   (devise : taux et tolérance de config/factures.json) ; un débit ne paie qu'une facture.
// - rien pour : une année close, une pièce qui n'est pas une facture (relevé, contrat, attestation…), une facture des
//   45 derniers jours (ou que le dernier relevé pointé ne couvre pas encore : paiement pas encore passé), une facture sans
//   montant lisible (comptée, jamais devinée), les papiers perso.
// Pur sauf rienEnTropNuit et repondreRienEnTrop (réseau passé en paramètre dans les tests : tests/rien-en-trop.test.js).

import { debitsPourFacture } from './_facture_controle.js';
import { MAX_QUESTIONS, resteQuota } from './_papiers_demandes.js';

export const JOURS_RECENT = 45, JOURS_AVANT = 7, JOURS_APRES = 45;
export const CLE_POSEES = 'rien-en-trop', CLE_DECISIONS = 'rien-en-trop:decisions', CLE_QUOTA = 'veille-quota';
const COMPTE_SOC = /^(FCI|Chelsy)\b/i;
const NON_FACTURE = /relev[eé]|contrat|attestation|\bbail\b|\bacte\b|statuts?\b|kbis|\bavis\b|tableau|convention|quittance|bilan|liasse|\bfec\b|\bpv\b|proc[eè]s|d[eé]claration|devis|\bavoir\b|rapport|export|mandat|offre de pr[eê]t|diagnostic|r[eè]glement de copro|[eé]ch[eé]ancier|\bifu\b|compte rendu/i;
const MOT_FACTURE = /factur|invoice|ticket|re[çc]u\b|receipt|honoraires|appel de fonds/i;
// cases LMNP qui sont des factures payées par débit (la commission Booking est retenue sur le versement : jamais débitée)
const TYPES_LMNP = new Set(['eau', 'elec', 'box', 'facture', 'copro']);
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const cents = (x) => Math.round(Number(x) * 100);
const jour = (iso) => Date.parse(String(iso).slice(0, 10) + 'T12:00:00Z') / 864e5;
const ajoute = (iso, n) => new Date(Date.parse(String(iso).slice(0, 10) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const fr = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');
const euros = (n) => Number(n).toFixed(2).replace('.', ',');
const court = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const finMois = (a, m) => `${a}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`;

/** Destination d'une fiche (champ bien de qg_pieces) : 'FCI', 'Chelsy', 'LMNP' ou null (perso, banques, fiscal). */
export function destinationDe(bien) {
  const b = String(bien || '').toLowerCase();
  if (/^fci(:|$)/.test(b)) return 'FCI';
  if (/^chelsy(:|$)/.test(b)) return 'Chelsy';
  if (!b || /^perso(:|$)/.test(b) || /:/.test(b) || ['fiscal', 'banques'].includes(b)) return null;
  return 'LMNP';
}

/** Une fiche est-elle une facture rangée (et pas un relevé, un contrat, une attestation…) ? */
export function estFactureRangee(f) {
  const dest = f && destinationDe(f.bien);
  if (!dest) return false;
  const nom = plat(`${f.nom || ''}`);
  if (NON_FACTURE.test(nom) || (f.facture && f.facture.avoir)) return false;
  if (f.facture) return true;
  if (dest === 'LMNP') return TYPES_LMNP.has(String(f.type_doc || '')) || MOT_FACTURE.test(nom);
  return /:frais$/i.test(String(f.bien)) || MOT_FACTURE.test(nom);
}

/** Période de la facture { du, au } : date de la facture électronique, sinon date du nom, sinon mois de la fiche ; null sinon. */
export function datesFacture(f) {
  const d = f.facture && /^20\d\d-\d\d-\d\d$/.test(String(f.facture.date || '')) ? f.facture.date : null;
  if (d) return { du: d, au: d };
  const j = /(?:^|[/\s_])(20\d\d)-(\d\d)-(\d\d)(?!\d)/.exec(String(f.nom || ''));
  if (j) { const x = `${j[1]}-${j[2]}-${j[3]}`; return { du: x, au: x }; }
  const m = /^(20\d\d)-(0[1-9]|1[0-2])$/.exec(String(f.periode || '')) || /(?:^|[/\s_])(20\d\d)-(0[1-9]|1[0-2])(?![\d-])/.exec(String(f.nom || ''));
  return m ? { du: `${m[1]}-${m[2]}-01`, au: finMois(Number(m[1]), Number(m[2])) } : null;
}

/** Montant à retrouver : euros (fiche), ou facture en devise ({ montant, devise, annee } pour debitsPourFacture). */
function montantDe(f) {
  const fa = f.facture;
  if (fa && fa.devise && fa.devise !== 'EUR' && Number(fa.ttc) > 0) return { devise: { montant: Math.abs(Number(fa.ttc)), devise: fa.devise, annee: String(fa.date || '').slice(0, 4) || null } };
  const c = Number(f.montant_centimes);
  return c > 0 ? { euros: c / 100 } : null;
}

const parts = (j) => String(j || '').split(' + ').map((x) => x.trim()).filter(Boolean);
/** Le justificatif d'une ligne (chemin « dossier/nom », plusieurs joints par « + ») est-il ce fichier ? */
export const sertDeJustif = (justif, nom) => !!nom && parts(justif).some((p) => p === nom || p.endsWith('/' + nom));

/**
 * Verdict de chaque facture rangée. Pur.
 * @param {{ fiches: any[], pointage: any, paypal?: any[], decisions?: Record<string, any>, an: number, aujourdhui: string, closes?: Record<string, string> }} o
 */
export function rienEnTrop({ fiches, pointage, paypal = [], decisions = {}, an, aujourdhui, closes = {} }) {
  if (closes[String(an)]) return { close: closes[String(an)], verdicts: [], compte: {} };
  const debits = ((pointage && pointage.lignes) || []).filter((l) => l && l.sens !== 'credit' && l.date && typeof l.montant === 'number');
  const dep = ((pointage && pointage.depenses && pointage.depenses.lignes) || []).filter(Boolean);
  const pp = (paypal || []).filter((x) => x && x.cle && x.date && typeof x.montant === 'number');
  // le dernier relevé pointé : une facture que lui ne couvre pas encore attend (comme une facture récente)
  const dernier = debits.reduce((m, l) => (l.date > m ? l.date : m), '');
  const repere = dernier && dernier < aujourdhui ? dernier : aujourdhui;
  const pris = new Set([...debits, ...dep, ...pp].filter((l) => l.justif && l.cle).map((l) => l.cle));
  const verdicts = [], attente = [];
  for (const f of fiches || []) {
    if (!f || !f.id || f.erreur || !estFactureRangee(f)) continue;
    const dates = datesFacture(f);
    if (!dates || dates.du.slice(0, 4) !== String(an)) continue;
    const dest = destinationDe(f.bien), m = montantDe(f);
    const v = { id: f.id, nom: f.nom, dossier: f.dossier || null, bien: f.bien, dest, fournisseur: f.fournisseur || null, du: dates.du, au: dates.au, montant: m && m.euros !== undefined ? m.euros : null, devise: m && m.devise ? m.devise : null };
    // 1. déjà le justificatif d'une ligne du pointage ou des dépenses des sociétés
    const ndf = dep.find((l) => l.paye === 'perso' && sertDeJustif(l.justif, f.nom) && l.societe === dest);
    const ligne = ndf || dep.find((l) => sertDeJustif(l.justif, f.nom)) || debits.find((l) => sertDeJustif(l.justif, f.nom)) || pp.find((l) => sertDeJustif(l.justif, f.nom));
    if (ligne) { verdicts.push({ ...v, statut: ndf ? 'note de frais' : ligne.compte === 'PayPal' ? 'PayPal' : 'débit', preuve: preuve(ligne) }); continue; }
    attente.push(v);
  }
  // 2. paiement du même montant dans la fenêtre (un débit ne paie qu'une facture ; la plus ancienne facture d'abord)
  for (const v of attente.sort((a, b) => a.du.localeCompare(b.du))) {
    const p = (v.montant !== null || v.devise) ? chercher(v, debits, pp, pris) : null;
    if (p) {
      pris.add(p.cle);
      const perso = p.compte === 'PayPal' || !COMPTE_SOC.test(String(p.compte || ''));
      if (v.dest === 'LMNP' || !perso) { verdicts.push({ ...v, statut: p.compte === 'PayPal' ? 'PayPal' : 'débit', preuve: preuve(p) }); continue; }
      // payée de ta poche pour une société : elle doit être dans la note de frais du mois
      const dansNdf = dep.find((l) => l.cle === p.cle && l.paye === 'perso' && l.societe === v.dest);
      const via = !dansNdf && p.via && debits.find((l) => l.cle === p.via && COMPTE_SOC.test(String(l.compte || '')));
      if (dansNdf || via) { verdicts.push({ ...v, statut: dansNdf ? 'note de frais' : 'débit', preuve: preuve(dansNdf || via) }); continue; }
      const d = decisions[cleQuestion('ndf', v.id)];
      verdicts.push({ ...v, preuve: preuve(p), ...(d ? { statut: 'décidé', decision: d.decision } : { statut: v.au > ajoute(repere, -JOURS_RECENT) ? 'récente' : 'hors note de frais' }) });
      continue;
    }
    const d = decisions[cleQuestion('paiement', v.id)];
    if (d) { verdicts.push({ ...v, statut: 'décidé', decision: d.decision }); continue; }
    if (v.montant === null && !v.devise) { verdicts.push({ ...v, statut: 'sans montant' }); continue; }
    verdicts.push({ ...v, statut: v.au > ajoute(repere, -JOURS_RECENT) ? 'récente' : 'sans paiement' });
  }
  const compte = {};
  for (const x of verdicts) compte[x.statut] = (compte[x.statut] || 0) + 1;
  return { verdicts, compte, repere };
}
const preuve = (l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: court(l.libelle || l.nom || '', 60), ...(l.justif ? { justif: l.justif } : {}) });

// Paiement d'une facture : son compte d'abord (société), puis perso (LMNP : tout compte hors sociétés), puis PayPal ; la date la plus proche.
function chercher(v, debits, pp, pris) {
  const du = jour(v.du) - JOURS_AVANT, au = jour(v.au) + JOURS_APRES;
  const dansFenetre = (l) => !pris.has(l.cle) && jour(l.date) >= du && jour(l.date) <= au;
  const compteOk = (l) => (v.dest === 'LMNP' ? !COMPTE_SOC.test(String(l.compte || '')) : !COMPTE_SOC.test(String(l.compte || '')) || String(l.compte).toLowerCase().startsWith(v.dest.toLowerCase()));
  const cands = [...debits.filter(compteOk), ...pp.map((x) => ({ ...x, compte: 'PayPal', libelle: x.nom }))].filter(dansFenetre);
  const bons = v.devise ? debitsPourFacture(v.devise, cands) : cands.filter((l) => cents(l.montant) === cents(v.montant));
  const rang = (l) => (COMPTE_SOC.test(String(l.compte || '')) ? 0 : l.compte === 'PayPal' ? 2 : 1);
  return bons.sort((a, b) => rang(a) - rang(b) || Math.abs(jour(a.date) - jour(v.du)) - Math.abs(jour(b.date) - jour(v.du)))[0] || null;
}

export const cleQuestion = (genre, id) => `rien-en-trop:${genre}:${id}`;
const quoi = (v) => `Facture${v.fournisseur ? ' ' + court(v.fournisseur, 25) : ''}${v.montant !== null ? ` de ${euros(v.montant)} €` : v.devise ? ` de ${v.devise.montant} ${v.devise.devise}` : ''} du ${fr(v.du)}`;
const chez = (v) => (v.dest === 'LMNP' ? 'LMNP' : v.dest);

/** Questions à poser (pur) : facture sans paiement, facture payée de ta poche absente de la note de frais. */
export function questionsRienEnTrop(verdicts, an) {
  const out = [];
  for (const v of verdicts || []) {
    if (v.statut === 'sans paiement') out.push({
      cle: cleQuestion('paiement', v.id),
      texte: `${quoi(v)} (${chez(v)}) : je ne trouve pas son paiement. Payée par l'ancienne société, doublon, ou pas encore payée ?`,
      action: { type: 'rien_en_trop', genre: 'paiement', piece: v.id, nom: v.nom, an, dest: v.dest },
      contexte: { titre: court(`${chez(v)} : facture sans paiement`, 70), sous: court(`${quoi(v)}, « ${court(v.nom, 50)} » : aucun débit, PayPal ou note de frais trouvé. Payée par l'ancienne société ?`, 200),
        source: 'rien-en-trop', quand: v.du, oui: 'payée par l’ancienne société : je ne la redemande plus', non: 'pas encore payée (si c’est un doublon, dis « doublon » à Claude)' }
    });
    if (v.statut === 'hors note de frais') out.push({
      cle: cleQuestion('ndf', v.id),
      texte: `${quoi(v)} (${v.dest}) payée de ta poche le ${fr(v.preuve.date)} (${court(v.preuve.compte, 20)}) : elle n'est pas dans la note de frais. Je l'ajoute ?`,
      action: { type: 'rien_en_trop', genre: 'ndf', piece: v.id, nom: v.nom, an, dest: v.dest, debit: v.preuve.cle, objet: court(`facture ${v.fournisseur || v.nom}`, 70).replace(/\|/g, ' ') },
      contexte: { titre: court(`${v.dest} : facture payée de ta poche`, 70), sous: court(`${quoi(v)} payée de ta poche le ${fr(v.preuve.date)} : elle n'est pas dans la note de frais ${v.dest}. Je l'ajoute ?`, 200),
        source: 'rien-en-trop', quand: v.preuve.date, oui: `je l’ajoute à la note de frais ${v.dest} du mois`, non: 'je la laisse hors de la note de frais' }
    });
  }
  return out;
}

/**
 * Pose les questions de la nuit : une seule fois chacune (clés gardées dans qg_etat « rien-en-trop » + clé unique du guichet),
 * au plus ce qui reste du quota du jour (« veille-quota », partagé avec la veille COL8).
 * @param {any[]} verdicts @param {{ an: number, auj: string, etatLire: (k: string) => Promise<any>, etatEcrire: (k: string, v: any) => Promise<any>, poser: ((q: any) => Promise<any>) | null, max?: number }} o
 */
export async function poserRienEnTrop(verdicts, { an, auj, etatLire, etatEcrire, poser, max = MAX_QUESTIONS }) {
  if (!poser) return { erreur: 'cœur de Mon QG éteint : questions « rien en trop » non posées', posees: 0 };
  const memo = (await etatLire(CLE_POSEES)) || {}, deja = new Set(Array.isArray(memo.cles) ? memo.cles : []);
  const qs = questionsRienEnTrop(verdicts, an).filter((q) => !deja.has(q.cle));
  if (!qs.length) return { posees: 0, enAttente: 0 };
  const quota = (await etatLire(CLE_QUOTA)) || {}, place = resteQuota(quota, auj, max);
  const faites = [], erreurs = [];
  for (const q of qs.slice(0, place)) {
    try { await poser(q); faites.push(q.cle); } catch (e) { erreurs.push(String((e && e.message) || e)); }
  }
  if (faites.length) {
    await etatEcrire(CLE_QUOTA, { jour: auj, n: (quota.jour === auj ? Number(quota.n) || 0 : 0) + faites.length });
    await etatEcrire(CLE_POSEES, { cles: [...deja, ...faites].slice(-5000) });
  }
  return { posees: faites.length, enAttente: qs.length - faites.length, ...(erreurs.length ? { erreurs } : {}) };
}

/** Réponse (texte de Franck ou bouton) → décision gardée ; null = illisible. */
export function decisionDe(genre, choix) {
  const c = plat(choix).toLowerCase().trim();
  if (genre === 'ndf') return /^oui\b|ajout/.test(c) ? 'note de frais' : /^non\b|hors|laisse/.test(c) ? 'hors note de frais' : null;
  if (/doublon/.test(c)) return 'doublon';
  if (/^non\b|pas (encore )?pay/.test(c)) return 'pas encore payée';
  if (/^oui\b|ancienne/.test(c)) return "payée par l'ancienne société";
  return null;
}

/**
 * Réponse de Franck (action « rien_en_trop », api/_coeur/index.js). Gardée dans qg_etat « rien-en-trop:decisions ».
 * ndf + Oui : décision « fci: … » (ou « chelsy: … ») du pointage sur le débit (deciderPointage) : le robot la met dans la note.
 * Réponse illisible ou écriture refusée = erreur : la question est rendue.
 * @param {any} action @param {string} choix @param {{ etatLire?: (k: string) => Promise<any>, etatEcrire?: (k: string, v: any) => Promise<any>, jeton?: () => Promise<any>, deciderPointage?: (at: any, an: number, cle: string, d: string) => Promise<any>, aujourdhui?: string }} [deps]
 */
export async function repondreRienEnTrop(action, choix, deps = {}) {
  const decision = decisionDe(action && action.genre, choix);
  if (!decision) throw new Error(action && action.genre === 'ndf' ? 'réponse attendue : Oui (je l’ajoute) ou Non' : 'réponse attendue : ancienne société, doublon ou pas encore payée');
  const S = deps.etatLire && deps.etatEcrire ? null : await import('./_souvenirs.js');
  const lire = deps.etatLire || /** @type {any} */ (S).etatLire, ecrire = deps.etatEcrire || /** @type {any} */ (S).etatEcrire;
  if (action.genre === 'ndf' && decision === 'note de frais') {
    const at = await (deps.jeton || (async () => (await import('./_tri.js')).jetonServeur('Files.ReadWrite offline_access')))();
    if (!at) throw new Error('OneDrive pas autorisé : la réponse sera reprise (Réglages > Reconnecter Outlook)');
    const decider = deps.deciderPointage || (async (a, y, c, d) => (await import('./_lmnp.js')).deciderPointage(a, y, c, d));
    const r = await decider(at, Number(action.an), action.debit, `${String(action.dest).toLowerCase()}: ${action.objet || 'facture'}`);
    if (r && r.erreur) throw new Error(r.erreur);
  }
  const { _maj, ...cur } = (await lire(CLE_DECISIONS)) || {};
  cur[cleQuestion(action.genre, action.piece)] = { decision, nom: action.nom || null, le: deps.aujourdhui || new Date().toISOString().slice(0, 10) };
  await ecrire(CLE_DECISIONS, cur);
  return { decision };
}

/**
 * Passage de la nuit (api/_garde.js, papiers, année en cours seulement). deps remplaçables (tests).
 * @param {number} an @param {{ at?: any, aujourdhui?: string, pointage?: () => Promise<any>, fiches?: () => Promise<any[]>, paypal?: () => Promise<{ lignes: any[], erreur?: string | null }>,
 *   etatLire?: (k: string) => Promise<any>, etatEcrire?: (k: string, v: any) => Promise<any>, poser?: ((q: any) => Promise<any>) | null, closes?: Record<string, string> }} [deps]
 */
export async function rienEnTropNuit(an, deps = {}) {
  const at = deps.at, erreurs = [];
  const auj = deps.aujourdhui || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const closes = deps.closes || (await import('./_config.js')).LMNP.anneesCloses || {};
  if (closes[String(an)]) return { close: closes[String(an)] };
  const L = deps.pointage ? null : await import('./_lmnp.js');
  const pointage = await (deps.pointage || (() => /** @type {any} */ (L).contenuJson(at, /** @type {any} */ (L).pointageChemin(an))))();
  if (!pointage || !Array.isArray(pointage.lignes)) return { erreur: `pointage ${an} pas encore déposé (robot lmnp-pointage) : factures non vérifiées` };
  const fiches = await (deps.fiches || (() => fichesDeLAnnee(an)))();
  const pp = await (deps.paypal || (async () => (await import('./_gestion.js')).paypalJugees(at, an)))().catch((e) => { if (e && e.reconnect) throw e; return { lignes: [], erreur: e.message }; });
  if (pp.erreur) erreurs.push(`PayPal : ${pp.erreur} (factures payées par PayPal cherchées dans la banque seulement)`);
  const S = deps.etatLire && deps.etatEcrire ? null : await import('./_souvenirs.js');
  const etatLire = deps.etatLire || /** @type {any} */ (S).etatLire, etatEcrire = deps.etatEcrire || /** @type {any} */ (S).etatEcrire;
  const { _maj, ...decisions } = (await etatLire(CLE_DECISIONS)) || {};
  const r = rienEnTrop({ fiches, pointage, paypal: pp.lignes || [], decisions, an, aujourdhui: auj, closes });
  let poser = deps.poser;
  if (poser === undefined) {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (coeurActif()) { const k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); poser = (q) => k.poserQuestion(q); } else poser = null;
  }
  const q = await poserRienEnTrop(r.verdicts, { an, auj, etatLire: async (k) => { const { _maj: _m, ...v } = (await etatLire(k)) || {}; return v; }, etatEcrire, poser });
  return { compte: r.compte, questions: q, ...(erreurs.length ? { erreurs } : {}) };
}

// Fiches de qg_pieces des sociétés et des biens dont le nom ou le dossier porte l'année (puis lues en entier)
async function fichesDeLAnnee(an) {
  const { depotSupabase } = await import('./_pieces.js');
  const depot = depotSupabase();
  const ids = (await depot.toutes()).filter((f) => destinationDe(f.bien) && `${f.nom || ''} ${f.dossier || ''}`.includes(String(an))).map((f) => f.id);
  return [...(await depot.lire(ids)).values()];
}
