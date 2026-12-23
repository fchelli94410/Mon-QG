// « Rien en trop » (06/12/2026, exigence COL18, DC11 ; docs/CAHIER-DES-CHARGES-COMPTA.md, docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md).
// Le sens inverse du pointage : chaque FACTURE rangée chez une société (FCI, Chelsy) ou un bien LMNP, de l'année en cours,
// doit avoir son paiement : un débit (compte de la société ou du bien, ou compte perso pour le LMNP), une dépense PayPal, ou
// une ligne de note de frais. Sinon : une décision de Franck (« payée par l'ancienne société », « doublon », « pas encore
// payée »), sinon UNE question (guichet du cœur, clé unique, réponse gardée, quota du jour partagé avec la veille COL8).
// Réutilise : le résultat du robot de pointage (« Pointage bancaire.json » : lignes = tous les débits lus avec leur justificatif
// (robots/pointage.mjs), depenses.lignes = dépenses des sociétés et notes de frais (robots/depenses.mjs)), les fiches des
// pièces (qg_pieces, api/_pieces.js : montant, date, fournisseur), les factures en devise (montantRapproche de
// api/_rapprochement.js), les dépenses PayPal jugées (api/_paypal.js via paypalJugees de api/_gestion.js).
// Règles :
// - facture payée depuis un compte perso pour une société : elle doit être dans la note de frais de la société ; sinon
//   question « je l'ajoute ? » (Oui = décision « fci: … » du pointage, deciderPointage : le robot la met dans la note).
// - paiement cherché de JOURS_AVANT jours avant à JOURS_APRES jours après la date de la facture, même montant au centime
//   (devise : taux et tolérance de config/factures.json) ET tiers concordant (fournisseur de la facture retrouvé dans le libellé
//   du débit ou le nom PayPal, V5) ; un débit ne paie qu'une facture ; un débit déjà décidé (COL16) n'est jamais réécrit ; il
//   paie (lecture seule) une facture de la même destination que sa décision (fci, chelsy, lmnp ; Bolt/Uber par défaut compris).
//   Même tiers, autre montant : rien d'affirmé, rien demandé (« tiers sans montant »).
// - rien pour : une année close, une pièce qui n'est pas une facture (relevé, contrat, attestation…), une facture des
//   45 derniers jours (ou que le dernier relevé pointé ne couvre pas encore : paiement pas encore passé), une facture sans
//   montant lisible (comptée, jamais devinée), les papiers perso.
// Pur sauf rienEnTropNuit et repondreRienEnTrop (réseau passé en paramètre dans les tests : tests/rien-en-trop.test.js).

import { tiersConcorde, dansFenetre, montantRapproche, FENETRES } from './_rapprochement.js'; // V5 : règles uniques du rapprochement
import { MAX_QUESTIONS, resteQuota, relancerTemps } from './_papiers_demandes.js';
import { POINTAGE, SOCIETES_TENUES } from './_config.js';

export const JOURS_RECENT = 45, JOURS_AVANT = FENETRES.facture.avant, JOURS_APRES = FENETRES.facture.apres; // V5 : fenêtre « facture »
export const CLE_POSEES = 'rien-en-trop', CLE_DECISIONS = 'rien-en-trop:decisions', CLE_QUOTA = 'veille-quota';
const ECH = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMPTE_SOC = new RegExp(`^(${SOCIETES_TENUES.map((x) => ECH(x.court)).join('|') || '(?!)'})\\b`, 'i'); // 07/12 (T13) : sociétés de config/gestion.json
/** Société tenue dont l'id ou le nom court commence le texte (fin : « : », espace ou fin), ou null. @param {string} t @param {RegExp|string} fin */
const socDebut = (t, fin) => SOCIETES_TENUES.find((x) => [x.id, x.court].some((m) => new RegExp(`^${ECH(m)}${typeof fin === 'string' ? fin : fin.source}`, 'i').test(String(t || '')))) || null;
const NON_FACTURE = /relev[eé]|contrat|attestation|\bbail\b|\bacte\b|statuts?\b|kbis|\bavis\b|tableau|convention|quittance|bilan|liasse|\bfec\b|\bpv\b|proc[eè]s|d[eé]claration|devis|\bavoir\b|rapport|export|mandat|offre de pr[eê]t|diagnostic|r[eè]glement de copro|[eé]ch[eé]ancier|\bifu\b|compte rendu/i;
const MOT_FACTURE = /factur|invoice|ticket|re[çc]u\b|receipt|honoraires|appel de fonds/i;
const DOSSIER_FACTURES = /21[34] - Factures|224 - Factures/i; // FCI « 214 - Factures fournisseurs et frais », Chelsy « 224 - Factures et frais »
// cases LMNP qui sont des factures payées par débit (la commission Booking est retenue sur le versement : jamais débitée)
const TYPES_LMNP = new Set(['eau', 'elec', 'box', 'facture', 'copro']);
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const jour = (iso) => Date.parse(String(iso).slice(0, 10) + 'T12:00:00Z') / 864e5;
const ajoute = (iso, n) => new Date(Date.parse(String(iso).slice(0, 10) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const fr = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('/');
const euros = (n) => Number(n).toFixed(2).replace('.', ',');
const court = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const finMois = (a, m) => `${a}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`;

/** Destination d'une fiche (champ bien de qg_pieces) : nom court d'une société tenue (« FCI », « Chelsy »), 'LMNP' ou null (perso, banques, fiscal). */
export function destinationDe(bien) {
  const b = String(bien || '').toLowerCase();
  const soc = socDebut(b, '(:|$)'); // 07/12 (T13)
  if (soc) return soc.court;
  if (!b || /^perso(:|$)/.test(b) || /:/.test(b) || ['fiscal', 'banques'].includes(b)) return null;
  return 'LMNP';
}

/** Une fiche est-elle une facture rangée (et pas un relevé, un contrat, une attestation…) ? facture = détail XML (qg_etat facture:<id>). */
export function estFactureRangee(f) {
  const dest = f && destinationDe(f.bien);
  if (!dest) return false;
  const nom = plat(`${f.nom || ''}`);
  if (NON_FACTURE.test(nom) || (f.facture && f.facture.avoir)) return false;
  if (f.facture) return true;
  if (dest === 'LMNP') return TYPES_LMNP.has(String(f.type_doc || '')) || MOT_FACTURE.test(nom);
  return /:frais$/i.test(String(f.bien)) || DOSSIER_FACTURES.test(String(f.dossier || '')) || MOT_FACTURE.test(nom);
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

/** Montant à retrouver : euros (fiche), ou facture en devise ({ montant, devise, annee } pour montantRapproche). */
function montantDe(f) {
  const fa = f.facture;
  if (fa && fa.devise && fa.devise !== 'EUR' && Number(fa.ttc) > 0) return { devise: { montant: Math.abs(Number(fa.ttc)), devise: fa.devise, annee: String(fa.date || '').slice(0, 4) || null } };
  const c = Number(f.montant_centimes);
  return c > 0 ? { euros: c / 100 } : null;
}

const parts = (j) => String(j || '').split(' + ').map((x) => x.trim()).filter(Boolean);
/** Le justificatif d'une ligne (chemin « …/dossier/nom », plusieurs joints par « + ») est-il cette pièce ? Le pointage ne garde
 *  que des chemins (pas l'id OneDrive) : le nom ET son dossier doivent concorder (deux fichiers du même nom ailleurs ≠ cette pièce). */
export function sertDeJustif(justif, f) {
  if (!f || !f.nom) return false;
  const dossier = String(f.dossier || '').split('/').filter(Boolean).pop();
  return parts(justif).some((p) => (dossier ? p.endsWith(`${dossier}/${f.nom}`) : p.endsWith('/' + f.nom)) || (p === f.nom && !/\//.test(p)));
}

// tiers concordant (V5) : règle commune à tout rapprochement relevé ↔ pièce (api/_rapprochement.js), gardée ici en export
export { tiersConcorde };

/**
 * Verdict de chaque facture rangée. Pur.
 * decisionsPointage : « Pointage décisions.json » (un débit déjà décidé n'est jamais réécrit : COL16 ; il ne paie qu'une facture
 *   de la même destination).
 * factures : Map id → détail de la facture électronique (qg_etat facture:<id>, api/_pieces.js) : le XML n'est pas dans la fiche.
 * @param {{ fiches: any[], factures?: Map<string, any>, pointage: any, paypal?: any[], decisions?: Record<string, any>, decisionsPointage?: Record<string, any>, an: number, aujourdhui: string, closes?: Record<string, string> }} o
 */
export function rienEnTrop({ fiches, factures = new Map(), pointage, paypal = [], decisions = {}, decisionsPointage = {}, an, aujourdhui, closes = {} }) {
  if (closes[String(an)]) return { close: closes[String(an)], verdicts: [], compte: {} };
  const debits = ((pointage && pointage.lignes) || []).filter((l) => l && l.sens !== 'credit' && l.date && typeof l.montant === 'number');
  const dep = ((pointage && pointage.depenses && pointage.depenses.lignes) || []).filter(Boolean);
  const pp = (paypal || []).filter((x) => x && x.cle && x.date && typeof x.montant === 'number');
  // dernier débit pointé PAR COMPTE : une facture que les relevés de ses comptes ne couvrent pas encore attend
  const dernierPar = new Map();
  for (const l of debits) if (l.date > (dernierPar.get(l.compte) || '')) dernierPar.set(l.compte, l.date);
  const repereDe = (v) => {
    let comptes = [...dernierPar.keys()].filter((c) => (v.dest === 'LMNP' ? !COMPTE_SOC.test(c) : c.toLowerCase().startsWith(v.dest.toLowerCase())));
    if (v.dest === 'LMNP') { const lies = comptes.filter((c) => { const bc = (POINTAGE.biensCompte || []).find(([re]) => re.test(c)); return bc && bc[1].test(`${v.dossier || ''}/${v.nom} ${v.bien}`); }); if (lies.length) comptes = lies; }
    const d = comptes.reduce((m, c) => (dernierPar.get(c) > m ? dernierPar.get(c) : m), '');
    return d ? (d < aujourdhui ? d : aujourdhui) : null; // aucun débit pointé sur ses comptes : rien à juger
  };
  // aucun débit pointé sur les comptes de la facture : comptée à part « non vérifiée », jamais « récente » en silence
  const attente2 = (v, sinon) => { const r = repereDe(v); return !r ? 'non vérifiée' : v.au > ajoute(r, -JOURS_RECENT) ? 'récente' : sinon; };
  // débit déjà décidé (fichier des décisions, statut « décidé », destination par défaut Bolt/Uber) : jamais réécrit (COL16) ;
  // il sert de paiement EN LECTURE SEULE quand sa décision va vers la destination de la facture (FCI, Chelsy, LMNP)
  const destDecision = (l) => {
    const d = String(decisionsPointage[l.cle] || l.destination || (l.statut === 'décidé' ? l.raison || '' : '')).trim();
    if (!d && l.statut !== 'décidé') return null;
    const soc = socDebut(d, '\\b'); // 07/12 (T13)
    return soc ? soc.court : /^lmnp\b/i.test(d) ? 'LMNP' : 'autre';
  };
  const pris = new Set([...debits, ...dep, ...pp].filter((l) => l.cle && l.justif).map((l) => l.cle));
  const verdicts = [], attente = [];
  for (const f0 of fiches || []) {
    const f = f0 && factures.has(f0.id) ? { ...f0, facture: factures.get(f0.id) } : f0;
    if (!f || !f.id || f.erreur || !estFactureRangee(f)) continue;
    const dates = datesFacture(f);
    if (!dates || dates.du.slice(0, 4) !== String(an)) continue;
    const dest = destinationDe(f.bien), m = montantDe(f);
    const v = { id: f.id, nom: f.nom, modifie: f.modifie || null, dossier: f.dossier || null, bien: f.bien, dest, fournisseur: f.fournisseur || (f.facture && f.facture.fournisseur) || null, du: dates.du, au: dates.au, montant: m && m.euros !== undefined ? m.euros : null, devise: m && m.devise ? m.devise : null };
    // 1. déjà le justificatif d'une ligne du pointage ou des dépenses des sociétés
    const ndf = dep.find((l) => l.paye === 'perso' && sertDeJustif(l.justif, f) && l.societe === dest);
    const ligne = ndf || dep.find((l) => sertDeJustif(l.justif, f)) || debits.find((l) => sertDeJustif(l.justif, f)) || pp.find((l) => sertDeJustif(l.justif, f));
    if (ligne) { verdicts.push({ ...v, statut: ndf ? 'note de frais' : ligne.compte === 'PayPal' ? 'PayPal' : 'débit', preuve: preuve(ligne) }); continue; }
    attente.push(v);
  }
  // 2. paiement du même montant ET du même tiers dans la fenêtre (un débit ne paie qu'une facture ; la plus ancienne facture d'abord)
  for (const v of attente.sort((a, b) => a.du.localeCompare(b.du))) {
    const c = (v.montant !== null || v.devise) ? chercher(v, debits, pp, pris, destDecision) : { p: null, tiers: false };
    const p = c.p;
    if (p) {
      pris.add(p.cle);
      const perso = p.compte === 'PayPal' || !COMPTE_SOC.test(String(p.compte || ''));
      // débit décidé vers cette société depuis un compte perso : il est dans la note de frais (ventiler, ajouterPaypal)
      if (destDecision(p) && v.dest !== 'LMNP' && perso) { verdicts.push({ ...v, statut: 'note de frais', preuve: { ...preuve(p), decide: true } }); continue; }
      if (v.dest === 'LMNP' || !perso) { verdicts.push({ ...v, statut: p.compte === 'PayPal' ? 'PayPal' : 'débit', preuve: preuve(p) }); continue; }
      // payée de ta poche pour une société : elle doit être dans la note de frais du mois
      const dansNdf = dep.find((l) => l.cle === p.cle && l.paye === 'perso' && l.societe === v.dest);
      const via = !dansNdf && p.via && debits.find((l) => l.cle === p.via && COMPTE_SOC.test(String(l.compte || '')));
      if (dansNdf || via) { verdicts.push({ ...v, statut: dansNdf ? 'note de frais' : 'débit', preuve: preuve(dansNdf || via) }); continue; }
      const d = decisions[cleQuestion('ndf', v.id)];
      verdicts.push({ ...v, preuve: preuve(p), ...(d ? { statut: 'décidé', decision: d.decision } : { statut: attente2(v, 'hors note de frais') }) });
      continue;
    }
    const d = decisions[cleQuestion('paiement', v.id)];
    if (d) { verdicts.push({ ...v, statut: 'décidé', decision: d.decision }); continue; }
    if (v.montant === null && !v.devise) { verdicts.push({ ...v, statut: 'sans montant' }); continue; }
    // un débit du même tiers existe (autre montant : acompte, frais de change…) : rien d'affirmé, rien demandé
    if (c.tiers) { verdicts.push({ ...v, statut: 'tiers sans montant', preuve: preuve(c.tiers) }); continue; }
    verdicts.push({ ...v, statut: attente2(v, 'sans paiement') });
  }
  return { verdicts, compte: compter(verdicts) };
}
const compter = (verdicts) => { const c = {}; for (const x of verdicts) c[x.statut] = (c[x.statut] || 0) + 1; return c; };
const preuve = (l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: court(l.libelle || l.nom || '', 60), ...(l.justif ? { justif: l.justif } : {}) });

// Paiement d'une facture : même montant ET tiers concordant ; son compte d'abord (société), puis perso (LMNP : tout compte
// hors sociétés), puis PayPal ; la date la plus proche. Débits déjà justifiés : jamais candidats (pris) ; débits décidés :
// candidats seulement si leur décision va vers la destination de la facture.
// → { p: le paiement ou null, tiers: un débit du même tiers à un autre montant (ou null) }
function chercher(v, debits, pp, pris, destDecision) {
  const libre = (l) => !pris.has(l.cle) && dansFenetre('facture', { du: v.du, au: v.au }, l.date) && [null, v.dest].includes(destDecision(l));
  const compteOk = (l) => (v.dest === 'LMNP' ? !COMPTE_SOC.test(String(l.compte || '')) : !COMPTE_SOC.test(String(l.compte || '')) || String(l.compte).toLowerCase().startsWith(v.dest.toLowerCase()));
  const cands = [...debits.filter(compteOk), ...pp.map((x) => ({ ...x, compte: 'PayPal', libelle: x.nom }))].filter(libre);
  const concord = cands.filter((l) => tiersConcorde(v.fournisseur, l.libelle));
  // V5 : euros au centime ; devise à ±3 % au taux de l'année (COL21) : à compte égal, le débit le plus proche du montant
  // converti d'abord (92,10 € avant 94,50 € pour une facture de 100 $), puis la date la plus proche
  const ecartDevise = new Map();
  const bons = concord.filter((l) => {
    const m = montantRapproche(v.devise ? { devise: v.devise } : { euros: v.montant }, l.montant);
    if (m.ok) ecartDevise.set(l, Math.abs(Number(m.ecart) || 0));
    return m.ok;
  });
  const rang = (l) => (COMPTE_SOC.test(String(l.compte || '')) ? 0 : l.compte === 'PayPal' ? 2 : 1);
  const date = (a, b) => Math.abs(jour(a.date) - jour(v.du)) - Math.abs(jour(b.date) - jour(v.du));
  const proche = (a, b) => rang(a) - rang(b) || date(a, b);
  const meilleur = (a, b) => rang(a) - rang(b) || (ecartDevise.get(a) || 0) - (ecartDevise.get(b) || 0) || date(a, b);
  return { p: bons.sort(meilleur)[0] || null, tiers: concord.sort(proche)[0] || null };
}

export const cleQuestion = (genre, id) => `rien-en-trop:${genre}:${id}`;
const quoi = (v) => `Facture${v.fournisseur ? ' ' + court(v.fournisseur, 25) : ''}${v.montant !== null ? ` de ${euros(v.montant)} €` : v.devise ? ` de ${v.devise.montant} ${v.devise.devise}` : ''} du ${fr(v.du)}`;
const chez = (v) => (v.dest === 'LMNP' ? 'LMNP' : v.dest);

/** Questions à poser (pur) : facture sans paiement, facture payée de ta poche absente de la note de frais. */
export function questionsRienEnTrop(verdicts, an) {
  const out = [];
  for (const v of verdicts || []) {
    if (v.statut === 'sans paiement' && !v.reporter) out.push({ // D485 : reporter = lecture en panne, question la nuit suivante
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
 * 06/12 (V6) : année LMNP signée (signee) = pas de question « je l'ajoute à la note de frais ? » (elle écrirait une décision de
 * l'année signée et tournerait en boucle) : une alerte unique à la place (alerter).
 * @param {any[]} verdicts @param {{ an: number, auj: string, etatLire: (k: string) => Promise<any>, etatEcrire: (k: string, v: any) => Promise<any>, poser: ((q: any) => Promise<any>) | null, max?: number, signee?: boolean, alerter?: ((a: any) => Promise<any>) | null }} o
 */
export async function poserRienEnTrop(verdicts, { an, auj, etatLire, etatEcrire, poser, max = MAX_QUESTIONS, signee = false, alerter = null }) {
  if (!poser) return { erreur: 'cœur de Mon QG éteint : questions « rien en trop » non posées', posees: 0 };
  const memo = (await etatLire(CLE_POSEES)) || {}, deja = new Set(Array.isArray(memo.cles) ? memo.cles : []);
  const toutes = questionsRienEnTrop(verdicts, an).filter((q) => !deja.has(q.cle));
  const bloquees = signee ? toutes.filter((q) => q.action.genre === 'ndf') : [];
  if (bloquees.length && alerter) await alerter({ decl: 'lmnp', an, sujet: 'rien-en-trop-ndf', genre: 'débit', pieces: bloquees.map((q) => ({ id: q.action.debit, nom: `${q.action.nom} (${q.action.debit})` })) }).catch(relancerTemps); // une alerte par lot de débits ; « temps dépassé » remonte (4e relecture)
  const qs = toutes.filter((q) => !bloquees.includes(q));
  if (!qs.length) return { posees: 0, enAttente: 0, ...(bloquees.length ? { anneeValidee: bloquees.length } : {}) };
  const quota = (await etatLire(CLE_QUOTA)) || {}, place = resteQuota(quota, auj, max);
  const faites = [], erreurs = [];
  for (const q of qs.slice(0, place)) {
    try { await poser(q); faites.push(q.cle); } catch (e) { erreurs.push(String((e && e.message) || e)); }
  }
  // 07/12 (4e relecture) : quota et mémoire écrits APRÈS la dernière question, même si l'heure est passée entre-temps :
  // ils comptent des questions déjà posées ; sans eux, la nuit suivante les reposerait (doublons). Pas de contrôle avant ici.
  if (faites.length) {
    await etatEcrire(CLE_QUOTA, { jour: auj, n: (quota.jour === auj ? Number(quota.n) || 0 : 0) + faites.length });
    await etatEcrire(CLE_POSEES, { cles: [...deja, ...faites].slice(-5000) });
  }
  return { posees: faites.length, enAttente: qs.length - faites.length, ...(bloquees.length ? { anneeValidee: bloquees.length } : {}), ...(erreurs.length ? { erreurs } : {}) };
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
 * Un débit qui a déjà une décision dans « Pointage décisions.json » n'est JAMAIS réécrit (COL16) : rien n'est écrit, c'est dit.
 * Réponse illisible ou écriture refusée = erreur : la question est rendue.
 * @param {any} action @param {string} choix @param {{ etatLire?: (k: string) => Promise<any>, etatEcrire?: (k: string, v: any) => Promise<any>, jeton?: () => Promise<any>,
 *   decisionsPointage?: (at: any, an: number) => Promise<any>, deciderPointage?: (at: any, an: number, cle: string, d: string) => Promise<any>, aujourdhui?: string, alerter?: (a: any) => Promise<any> }} [deps]
 * 06/12 (V6) : année signée (refus 423 « verrou ») = rien écrit, alerte unique, la question est close (jamais rouverte en boucle).
 */
export async function repondreRienEnTrop(action, choix, deps = {}) {
  let decision = decisionDe(action && action.genre, choix);
  if (!decision) throw new Error(action && action.genre === 'ndf' ? 'réponse attendue : Oui (je l’ajoute) ou Non' : 'réponse attendue : ancienne société, doublon ou pas encore payée');
  const S = deps.etatLire && deps.etatEcrire ? null : await import('./_souvenirs.js');
  const lire = deps.etatLire || /** @type {any} */ (S).etatLire, ecrire = deps.etatEcrire || /** @type {any} */ (S).etatEcrire;
  let deja = null;
  if (action.genre === 'ndf' && decision === 'note de frais') {
    const at = await (deps.jeton || (async () => (await import('./_tri.js')).jetonServeur('Files.ReadWrite offline_access')))();
    if (!at) throw new Error('OneDrive pas autorisé : la réponse sera reprise (Réglages > Reconnecter Outlook)');
    const lireDec = deps.decisionsPointage || (async (a, y) => { const L = await import('./_lmnp.js'); return L.lireJsonStrict(a, L.decisionsChemin(y)); });
    const dp = (await lireDec(at, Number(action.an))) || {};
    if (dp[action.debit]) { deja = String(dp[action.debit]); decision = `débit déjà décidé (${court(deja, 40)}) : rien réécrit`; }
    else {
      const decider = deps.deciderPointage || (async (a, y, c, d) => (await import('./_lmnp.js')).deciderPointage(a, y, c, d));
      let r;
      try { r = await decider(at, Number(action.an), action.debit, `${String(action.dest).toLowerCase()}: ${action.objet || 'facture'}`); }
      catch (e) {
        if (!(e && e.verrou)) throw e;
        const alerter = deps.alerter || (async (a) => (await import('./_porte.js')).alerteVerrou(a));
        const reponse = { choix, outil: 'decider_lmnp', an: Number(action.an), cle: action.debit, decision: `${String(action.dest).toLowerCase()}: ${action.objet || 'facture'}`, fichier: action.nom || action.piece }; // V6 : gardée dans la tâche
        const pieces = [{ id: action.debit, nom: `${action.nom || action.piece} (${action.debit})` }];
        const al = await alerter({ decl: 'lmnp', an: Number(action.an), sujet: 'rien-en-trop-ndf', genre: 'débit', pieces, reponse })
          .catch((err) => { // V6 : une alerte en échec ne fait jamais échouer la réponse
            console.warn('alerte verrou (rien en trop)', (err && err.message) || err);
            return null;
          });
        decision = 'année validée : à corriger avec un motif via Claude';
        deja = al && al.texte ? al.texte : decision;
      }
      if (r && r.erreur) throw new Error(r.erreur);
    }
  }
  const { _maj, ...cur } = (await lire(CLE_DECISIONS)) || {};
  cur[cleQuestion(action.genre, action.piece)] = { decision, nom: action.nom || null, le: deps.aujourdhui || new Date().toISOString().slice(0, 10) };
  await ecrire(CLE_DECISIONS, cur);
  return { decision, ...(deja ? { deja } : {}) };
}

// D168 (14/12, point 10) : résultat de la nuit gardé pour l'écran /compta (onglet Papiers), par destination (LMNP, sociétés) :
// nombre de factures par statut et, pour celles sans paiement trouvé, la liste (nom, date, montant lus sur la fiche). Pur.
export const CLE_BILAN = (/** @type {number|string} */ an) => `rien-en-trop:bilan:${an}`;
export const STATUTS_A_VOIR = ['sans paiement', 'hors note de frais', 'tiers sans montant', 'sans montant', 'non vérifiée'];
/** @param {any[]} verdicts @param {string} le date ISO du contrôle @param {string[]} [reserves] sources non lues (PayPal…) : écran « à vérifier » */
export function bilanRienEnTrop(verdicts, le, reserves = []) {
  const par = /** @type {Record<string, { compte: Record<string, number>, a_voir: any[] }>} */ ({});
  for (const v of verdicts || []) {
    const p = par[v.dest] || (par[v.dest] = { compte: {}, a_voir: [] });
    p.compte[v.statut] = (p.compte[v.statut] || 0) + 1;
    if (STATUTS_A_VOIR.includes(v.statut)) p.a_voir.push({ id: v.id, nom: v.nom, au: v.au || null, montant: v.montant, statut: v.statut });
  }
  for (const p of Object.values(par)) { /** @type {any} */ (p).n_a_voir = p.a_voir.length; p.a_voir = p.a_voir.sort((a, b) => String(b.au || '').localeCompare(String(a.au || ''))).slice(0, 60); } // nombre vrai, liste bornée
  return { le, par, ...(reserves.length ? { reserves } : {}) };
}

/**
 * Passage de la nuit (api/_garde.js, papiers, année en cours seulement). Lectures en parallèle ; le pointage lu UNE fois sert
 * aussi au jugement PayPal. deps remplaçables (tests). Renvoie la durée de chaque étape (ms).
 * @param {number} an @param {{ at?: any, aujourdhui?: string, pointage?: () => Promise<any>, decisionsPointage?: () => Promise<any>, fiches?: () => Promise<{ fiches: any[], factures?: Map<string, any> }>,
 *   paypal?: (pointage: any, decisionsPointage: any, o: { at: any, an: number, auj: string }) => Promise<{ lignes: any[], erreur?: string | null, erreurRecus?: string | null }>,
 *   releves?: () => Promise<any>, texteFacture?: (v: any) => Promise<any>,
 *   etatLire?: (k: string) => Promise<any>, etatEcrire?: (k: string, v: any) => Promise<any>, poser?: ((q: any) => Promise<any>) | null, closes?: Record<string, string>, signee?: boolean, alerter?: (a: any) => Promise<any>, avant?: (etape: string) => void }} [deps]
 */
export async function rienEnTropNuit(an, deps = {}) {
  const t0 = Date.now(), at = deps.at, erreurs = [], ms = /** @type {Record<string, number>} */ ({});
  const auj = deps.aujourdhui || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const closes = deps.closes || (await import('./_config.js')).LMNP.anneesCloses || {};
  if (closes[String(an)]) return { close: closes[String(an)] };
  const L = deps.pointage && deps.decisionsPointage ? null : await import('./_lmnp.js');
  const S = deps.etatLire && deps.etatEcrire ? null : await import('./_souvenirs.js');
  const etatLire = deps.etatLire || /** @type {any} */ (S).etatLire, etatEcrire = deps.etatEcrire || /** @type {any} */ (S).etatEcrire;
  const chrono = (k, p) => p.finally(() => { ms[k] = Date.now() - t0; });
  const [pointage, dp, lus, dec] = await Promise.all([
    chrono('pointage', Promise.resolve().then(deps.pointage || (() => /** @type {any} */ (L).contenuJson(at, /** @type {any} */ (L).pointageChemin(an))))),
    chrono('decisions_pointage', Promise.resolve().then(deps.decisionsPointage || (() => /** @type {any} */ (L).lireJsonStrict(at, /** @type {any} */ (L).decisionsChemin(an))))),
    chrono('fiches', Promise.resolve().then(deps.fiches || (() => fichesDeLAnnee(an)))), // { fiches, factures }
    chrono('decisions', Promise.resolve().then(() => etatLire(CLE_DECISIONS)))
  ]);
  // 07/12 (2e relecture) : pointage pas encore déposé (fichier absent, null) = un manque (à venir), pas une panne ;
  // 3e relecture : un fichier présent mais abîmé (sans liste de lignes) reste une erreur (robot rouge)
  if (pointage === null || pointage === undefined) { await etatEcrire(CLE_BILAN(an), { le: new Date().toISOString(), manque: `relevés ${an} pas encore pointés` }).catch(() => {}); return { manque: `pointage ${an} pas encore déposé (robot lmnp-pointage) : factures non vérifiées` }; }
  if (!Array.isArray(pointage.lignes)) return { erreur: `pointage ${an} abîmé (pas de liste de lignes) : factures non vérifiées` };
  const decisionsPointage = dp && typeof dp === 'object' && !Array.isArray(dp) ? dp : {};
  const pp = await chrono('paypal', Promise.resolve().then(() => (deps.paypal || paypalJuge)(pointage, decisionsPointage, { at, an, auj }))).catch((e) => { if (e && e.reconnect) throw e; return { lignes: [], erreur: e.message }; });
  if (pp.erreur) erreurs.push(`PayPal : ${pp.erreur} (factures payées par PayPal cherchées dans la banque seulement)`);
  if (pp.erreurRecus) erreurs.push(`PayPal : reçus fiscaux des dons non lus (${pp.erreurRecus}) : dons laissés « à justifier »`);
  const { _maj, ...decisions } = dec || {};
  const r = rienEnTrop({ fiches: lus.fiches, factures: lus.factures || new Map(), pointage, paypal: pp.lignes || [], decisions, decisionsPointage, an, aujourdhui: auj, closes });
  // D485 (23/12) : commission de plateforme retenue sur un versement (facture ET export d'accord au centime) = pas de question
  const RP = await import('./_retenue_plateforme.js');
  const { _maj: _r, ...memoire } = (await Promise.resolve(etatLire(RP.CLE_LUES)).catch(() => null)) || {};
  const ret = await chrono('retenues', RP.reglerRetenues(r.verdicts, { memoire, versements: (await import('./_config.js')).LMNP.nuits.versements,
    releves: deps.releves || (async () => (await import('./_compta_releves.js')).relevesMemo(at, an)),
    texte: deps.texteFacture || (async (v) => (await import('./_pj.js')).textePDFBrut((await (await import('./_pieces.js')).telechargerParId(at, v)).contenu)) }));
  erreurs.push(...ret.erreurs);
  if (ret.change) { if (deps.avant) deps.avant('mémoire des factures de plateforme'); await etatEcrire(RP.CLE_LUES, ret.memoire).catch(() => {}); }
  r.compte = compter(r.verdicts);
  let poser = deps.poser;
  if (poser === undefined) {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (coeurActif()) { const k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); poser = (q) => k.poserQuestion(q); } else poser = null;
  }
  // 07/12 (3e relecture) : heure de fin de papiers() contrôlée juste avant chaque question et chaque alerte (deps.avant)
  const avant = deps.avant || (() => {});
  const poserBrut = poser;
  if (poserBrut) poser = async (q) => { avant('question rien en trop'); return poserBrut(q); };
  // 06/12 (V6) : année LMNP signée = pas de question qui écrirait dedans (alerte unique) ; base illisible = questions posées
  const P = await import('./_porte.js');
  const signee = deps.signee !== undefined ? deps.signee : await P.anneesSignees('lmnp', [an]).then((x) => x.length > 0, () => false);
  avant('questions rien en trop'); // 07/12 (3e relecture) : juste avant d'écrire (questions, mémoire des questions posées)
  const q = await poserRienEnTrop(r.verdicts, { an, auj, etatLire: async (k) => { const { _maj: _m, ...v } = (await etatLire(k)) || {}; return v; }, etatEcrire, poser, signee, alerter: async (a) => { avant('alerte rien en trop'); return (deps.alerter || ((x) => P.alerteVerrou(x)))(a); } });
  await etatEcrire(CLE_BILAN(an), bilanRienEnTrop(r.verdicts, new Date().toISOString(), [...erreurs])).catch((e) => erreurs.push(`bilan pour l'écran non gardé : ${e.message}`)); // D168
  ms.total = Date.now() - t0;
  return { compte: r.compte, questions: q, ms, ...(erreurs.length ? { erreurs } : {}) };
}

// Dépenses PayPal perso jugées avec le pointage DÉJÀ lu (comme debitsSociete de api/_gestion.js, sans relire le pointage)
async function paypalJuge(pointage, decisions, { at, an, auj }) {
  const bp = await import('./_banque_perso.js');
  const p0 = await bp.paypalPartage(an, () => bp.etatPaypal(an, { ...bp.paypalOneDrive(at, an), aujourdhui: auj }));
  if (!Array.isArray(p0 && p0.depenses)) return { lignes: [], erreur: (p0 && p0.erreur) || `PayPal non jugé (${(p0 && p0.etat) || 'relevé absent'})` };
  const { jugerPaypal } = await import('./_paypal.js');
  // 06/12 : reçus fiscaux des dons (même jugement que l'outil perso) ; dossier non lu = dons « sans facture », jamais plus
  // dossier non lu : dons « à justifier » et la panne dite (relecture du 06/12 : plus jamais avalée)
  let erreurRecus = null;
  const recus = p0.depenses.some((d) => d.don) ? await bp.recusDonsOneDrive(at, Number(an)).catch((e) => { if (e.reconnect) throw e; erreurRecus = e.message; return null; }) : null;
  return { lignes: jugerPaypal(p0.depenses, { pointage, decisions, annulees: p0.annulees || [], recus, erreurRecus, maintenant: Date.parse(auj + 'T12:00:00Z') }).lignes, ...(erreurRecus ? { erreurRecus } : {}) };
}

// Fiches de qg_pieces des sociétés et des biens LMNP de l'année (date de la fiche : période, date du nom, sinon nom ou dossier),
// avec le détail des factures électroniques (qg_etat facture:<id> : le XML n'est pas dans la fiche).
async function fichesDeLAnnee(an) {
  const { depotSupabase, CLE_FACTURE } = await import('./_pieces.js');
  const depot = depotSupabase(), y = String(an);
  const ids = (await depot.toutes()).filter((f) => destinationDe(f.bien)).map((f) => f.id);
  const fiches = [...(await depot.lire(ids)).values()].filter((f) => {
    const d = datesFacture(f);
    return d ? d.du.startsWith(y) : `${f.nom || ''} ${f.dossier || ''} ${f.periode || ''}`.includes(y);
  });
  return { fiches, factures: await facturesXml(fiches.map((f) => f.id), CLE_FACTURE) };
}
async function facturesXml(ids, prefixe) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée (SUPABASE_URL / SUPABASE_SERVICE_KEY)');
  const lots = [], out = new Map();
  for (let i = 0; i < ids.length; i += 60) lots.push(ids.slice(i, i + 60).map((x) => `"${prefixe}${String(x).replace(/["\\]/g, '')}"`).join(','));
  for (let i = 0; i < lots.length; i += 6) {
    const res = await Promise.all(lots.slice(i, i + 6).map(async (lot) => {
      const r = await fetch(`${url}/rest/v1/qg_etat?select=cle,valeur&cle=in.(${encodeURIComponent(lot)})`, { headers: { apikey: cle, Authorization: 'Bearer ' + cle } });
      if (!r.ok) throw new Error(`base ${r.status} (factures électroniques)`);
      return r.json();
    }));
    for (const l of res) for (const x of l || []) out.set(String(x.cle).slice(prefixe.length), x.valeur);
  }
  return out;
}
