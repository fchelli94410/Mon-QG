// Contrôle quotidien sans connexion aux sites (06/12/2026, exigence V4 ; docs/MATRICE-EXIGENCES.md).
// Chaque nuit (robot « bilan-nuit », api/_bilan_nuit.js), l'outil est comparé à ce qui est déjà rangé, sans ouvrir aucun site
// de banque ni d'impôts :
//  - outil : lignes « Charge » et « À amortir » de l'onglet Charges du registre LMNP (année N, et N-1 jusqu'au 31 mai) ;
//  - banque : débits des pointages bancaires déposés par le robot du pointage (« Pointage bancaire.json » de chaque année lue :
//    un débit de début janvier N+1 paie une ligne de fin décembre N) ;
//  - pièces rangées : fiches des pièces (qg_pieces, api/_pieces.js) et, si la liste a pu être lue, fichiers du dossier LMNP.
// Règles (relecture du 06/12) :
//  - un débit ne sert qu'à une ligne du bien : compte LMNP de ce bien (config/pointage.json › biensCompte), ou compte mixte
//    si le tiers concorde ; jamais un compte perso ;
//  - tiers exigé : le fournisseur de la ligne se retrouve dans le libellé du débit ou dans la pièce citée, ou la pièce citée est
//    le fichier de la ligne (règle unique `tiersConcorde`, api/_rien_en_trop.js) ;
//  - « décidé » / « sans facture » ne couvrent une ligne que si la décision dit LMNP et le même bien ; « justifié » seulement si
//    la pièce citée est celle de la ligne (même fournisseur ou même fichier) ;
//  - appariement global : d'abord les paires sûres (montant + tiers + pièce de la ligne), puis montant + tiers par écart de date
//    minimal, puis les paiements en 2 ou 3 débits du même tiers dont la somme est exacte ;
//  - écart « grave » seulement avec le même tiers (montant différent) ou une pièce citée qui manque vraiment (absente de la liste
//    du dossier lue cette nuit) ; pièce pas encore lue ou rangée ailleurs (autre année) = non vérifiable ;
//  - sources absentes ou vides = « contrôle impossible », dit, jamais « 0 / 0 » ; le témoin du jour échoue alors aussi.
// Un seul résumé par jour (`controle-quotidien:<date>`, remplacé si relancé le même jour) avec sa durée. Le jour sans rapport est
// vu par le passage SUIVANT (`rapportVeille`, appelé par le bilan avant le contrôle), jamais par celui qui écrit le rapport.
// Règles pures + orchestrateur à dépendances injectables (tests/controle-quotidien.test.js).
import { centimes, dateRegistre, traitementDe } from './_lmnp_calculs.js';
import { valeurEtat } from './_etat.js';
import { sertDeJustif } from './_rien_en_trop.js';
// V5 (relecture du 06/12) : UNE règle de rapprochement, la même que le pointage (tiers sans les noms des biens, fenêtres par type
// de pièce, date écrite dans le nom, sommes exactes, une pièce = une ligne)
import { tiersConcorde, tiersDuNom, typePiece, dansFenetre, dateDuNom, FENETRES, sommeExacteCentimes, registrePieces, papierCouvrant, aUnTiers } from './_rapprochement.js';
import { montantsDuNom } from './_banque_societe.js';
import { POINTAGE, LMNP as CONFIG_LMNP } from './_config.js';

export const FIN_ANNEE_PRECEDENTE = '05-31'; // l'année N-1 est contrôlée jusqu'à la date limite de déclaration (mai)
/** Années contrôlées un jour donné : N-1 jusqu'à la date limite de déclaration (fin mai), puis N seule. @param {string} date AAAA-MM-JJ */
export const anneesControlees = (date) => { const an = Number(String(date).slice(0, 4)); return String(date).slice(5) <= FIN_ANNEE_PRECEDENTE ? [an - 1, an] : [an]; };
export const DELAI_CONTROLE_MS = 25000; // le bilan entier reste sous 60 s (contrôle en parallèle des archives, 20 s)
export const GRAVITES = ['grave', 'moyenne'];
// « sans facture » posé par une règle automatique du pointage (config/pointage.json › sansFacture) : le relevé (ou le tableau
// d'amortissement) suffit pour ces raisons ; les autres raisons « sans facture » disent que la dépense n'est pas du LMNP
const RELEVE_SUFFIT = /relev[ée]|tableau/i;
const PAS_LMNP = /perso|personnel|hors lmnp|soci[ée]t[ée]|entre tes comptes|compte mixte/i;
const JOUR = 86400000;
const p2 = (n) => String(n).padStart(2, '0');
const jourDe = (iso) => Date.parse(String(iso) + 'T12:00:00Z') / JOUR;
const base = (chemin) => (String(chemin || '').split('/').pop() || '').normalize('NFC').toLowerCase().trim();
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const parts = (j) => [...new Set(String(j || '').split(' + ').map((x) => x.trim()).filter(Boolean))];
const eur = (c) => (c / 100).toFixed(2);
export const dateParis = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(ms));
const veilleDe = (date) => new Date(Date.parse(date + 'T12:00:00Z') - JOUR).toISOString().slice(0, 10);
const finDuMois = (an, m) => `${an}-${p2(m)}-${p2(new Date(Date.UTC(an, m, 0)).getUTCDate())}`;
const fiche = (p) => (typeof p === 'string' ? { nom: p.split('/').pop(), dossier: p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '' } : p || {});
const BIENS = (CONFIG_LMNP.biens || []).filter((b) => b.type === 'bien');

/**
 * Bien d'une décision du pointage, lue dans sa forme structurée (« LMNP <bien> », api/_lmnp.js › deciderPointage) : null si la
 * décision n'est pas LMNP (« perso, pas LMNP Arles » compris) ; '' si elle est LMNP sans bien reconnu (ou plusieurs biens).
 * @param {any} d ligne du pointage (statut « décidé ») @returns {string | null}
 */
export function bienDecision(d) {
  const txt = String((d && (d.destination && /^lmnp\b/i.test(String(d.destination)) ? d.destination : d.raison)) || '').trim();
  const m = /^lmnp\b\s*:?\s*(.*)$/i.exec(txt);
  if (!m) return null;
  const reste = m[1], biens = BIENS.filter((b) => plat(reste).includes(plat(b.nomCourt)) || (b.reconnaitre && b.reconnaitre.test(reste)));
  return biens.length === 1 ? biens[0].nomCourt : '';
}

/**
 * Ligne de l'onglet Charges → ligne contrôlée, ou null (hors contrôle : Perso, Exclu, À venir…). Date au jour ou au mois
 * (« AAAA-MM », accepté par ajouter_charge_lmnp : rapprochée sur le mois entier) ; à l'année seule : non vérifiable.
 * @param {any} c @param {number} i
 * @returns {null | { illisible: true, annee: boolean, libelle: string, ou: string, raison: string } | { illisible?: false, du: string, au: string, montant: number, libelle: string, ou: string, fournisseur: string, objet: string, bien: string, justificatif: string }}
 */
function ligneOutil(c, i) {
  const t = traitementDe(c && c.Traitement);
  if (t !== 'Charge' && t !== 'À amortir') return null;
  const d = dateRegistre(c.Date), m = centimes(c['Montant TTC']);
  const libelle = `${c.Fournisseur || ''} ${c.Objet || ''}`.trim() || `Charges ligne ${i + 2}`, ou = c._ou || `Charges ligne ${i + 2}`;
  if (d && !d.vide && !d.mois && m !== null && m > 0) return { illisible: true, annee: true, libelle, ou, raison: 'date à l’année seulement : rien à rapprocher' };
  if (!d || d.vide || !d.mois || m === null || m <= 0) return { illisible: true, annee: false, libelle, ou, raison: 'date ou montant illisible dans l’outil' };
  const du = d.jour ? `${d.an}-${p2(d.mois)}-${p2(d.jour)}` : `${d.an}-${p2(d.mois)}-01`, au = d.jour ? du : finDuMois(d.an, d.mois);
  return { du, au, montant: m, libelle, ou, fournisseur: String(c.Fournisseur || ''), objet: String(c.Objet || ''), bien: String(c.Bien || ''), justificatif: String(c.Justificatif || c['Pièce'] || '') };
}

/** Le compte du débit peut-il payer ce bien ? 'lmnp' (compte du bien), 'mixte' (si tiers), null (jamais). */
function compteDuBien(compte, bien, regles = POINTAGE.biensCompte) {
  const bc = (regles || []).find(([re]) => re.test(String(compte || '')));
  if (bc) return !bien || bc[1].test(bien) ? 'lmnp' : null;
  return POINTAGE.comptesMixtes && POINTAGE.comptesMixtes.test(String(compte || '')) ? 'mixte' : null;
}

/**
 * Compare l'outil à la banque et aux pièces rangées. Pur, sans réseau. Appelé UNE fois pour toutes les années contrôlées :
 * un débit ne sert qu'une fois, chaque écart n'est dit qu'une fois.
 * fichiers : liste du dossier LMNP lue cette nuit ({ nom, dossier } en chemins complets) ; racine : chemin du dossier LMNP (les
 * pièces citées par le pointage lui sont relatives). Quand le dossier exact d'une pièce a été lu, cette liste décide seule.
 * dossiersLus : dossiers lus cette nuit, même vides (chemins complets).
 * @param {{ outil?: any[], banque?: any[], pieces?: any[], fichiers?: any[] | null, dossiersLus?: string[] | null, racine?: string, biensCompte?: string[][] | null }} s
 * @returns {{ lignes: number, verifiees: number, nonVerifiables: { ou: string, libelle: string, raison: string }[], ecarts: { gravite: string, ou: string, libelle: string, raison: string }[] }}
 */
export function comparer({ outil = [], banque = [], pieces = [], fichiers = null, dossiersLus = null, racine = '', biensCompte = null } = {}) {
  // 07/12 (T13) : le témoin apporte ses propres règles compte → bien (fictives) ; sinon celles des réglages (config/pointage.json)
  const regles = Array.isArray(biensCompte) ? biensCompte.map(([c, b]) => [new RegExp(c, 'i'), new RegExp(b, 'i')]) : POINTAGE.biensCompte;
  const debits = (banque || []).filter((l) => l && l.sens !== 'credit' && /^\d{4}-\d\d-\d\d$/.test(String(l.date || '')))
    .map((l, k) => ({ ...l, k, c: Math.round(Math.abs(Number(l.montant)) * 100) }));
  const fs = (pieces || []).map(fiche), liste = Array.isArray(fichiers) ? fichiers.map(fiche) : null;
  // chemins comparés normalisés des deux côtés (NFC, minuscules) : OneDrive rend parfois « é » décomposé (NFD)
  const sansFin = (x) => String(x || '').normalize('NFC').toLowerCase().replace(/\/+$/, '');
  const chemin = (f) => `${sansFin(f.dossier)}/${f.nom}`;
  // état d'une pièce citée par la banque : présente, ailleurs (même nom, autre dossier ou année), non lue, absente (vraiment).
  // Dossier exact (chemin complet du bien) lu cette nuit : la liste lue décide seule (une fiche Supabase restée ne vérifie rien).
  // Une fiche Supabase seule (liste OneDrive pas lue, trop lente, dossier pas listé) ne rend jamais « présente » : « non lue ».
  const etatPiece = (p) => {
    const complet = racine ? sansFin(`${sansFin(racine)}/${p}`) : '';
    const dossier = complet && complet.slice(0, complet.lastIndexOf('/'));
    if (dossier && ((liste && liste.some((f) => sansFin(f.dossier) === dossier)) || (dossiersLus || []).some((x) => sansFin(x) === dossier))) {
      if ((liste || []).some((f) => sansFin(chemin(f)) === complet)) return 'présente';
      return (liste || []).some((f) => base(f.nom) === base(p)) ? 'ailleurs' : 'absente';
    }
    const ici = (f) => (complet ? sansFin(chemin(f)) === complet : sertDeJustif(p, f));
    if ((liste || []).some(ici)) return 'présente';
    if ([...(liste || []), ...fs].some((f) => base(f.nom) === base(p))) return 'ailleurs';
    return 'non lue';
  };
  const lignes = [], ecarts = [], nonVerifiables = [];
  (outil || []).forEach((c, i) => {
    const l = ligneOutil(c, i);
    if (!l) return;
    if (l.illisible) (l.annee ? nonVerifiables : ecarts).push({ ...(l.annee ? {} : { gravite: 'moyenne' }), ou: l.ou, libelle: l.libelle, raison: l.raison });
    else lignes.push({ ...l, i: lignes.length });
  });
  const periode = (l) => (l.du === l.au ? l.du : { du: l.du, au: l.au });
  // type de la ligne sans pièce : celui de sa pièce (colonne Justificatif) si elle est écrite, sinon de son texte
  const typeDe = (l, d) => typePiece(l.justificatif || `${l.fournisseur} ${l.objet}`, d ? d.libelle || '' : '');
  // V5, exception écrite (config/pointage.json › 5e élément) : échéancier, contrat ou mensualisation qui couvre plusieurs
  // prélèvements (EDF, Ohm, eau ACCM, AXA, Pacifica) : fenêtre du fournisseur (70 à 365 jours), comme le pointage
  const couvrantDe = (d) => (POINTAGE.fournisseurs || []).find((f) => f[4] === true && f[0].test(plat(d.libelle || '')));
  const ecartJ = (l, iso) => (jourDe(iso) < jourDe(l.du) ? jourDe(l.du) - jourDe(iso) : Math.max(0, jourDe(iso) - jourDe(l.au)));
  const ligneCouvrante = (l, d) => d.statut === 'justifié' && parts(d.justif).some((p) => papierCouvrant(base(p))); // vraie pièce d'échéancier seulement
  const fenetre = (l, d) => { const f = couvrantDe(d); return f && ligneCouvrante(l, d) ? ecartJ(l, d.date) <= f[2] : dansFenetre(typeDe(l, d), periode(l), d.date); };
  const memeFichier = (l, p) => Boolean(l.justificatif) && base(l.justificatif) === base(p);
  // date de la pièce (écrite dans son nom) comparée à la ligne, dans la fenêtre de son type (« PAYEE » : date de la facture)
  // une pièce sans date lisible ne passe jamais (au mieux « non vérifiable », voir lien)
  const dateOk = (l, p, d) => {
    const dd = dateDuNom(base(p));
    if (!dd.date) return false;
    const f = d && papierCouvrant(base(p)) && couvrantDe(d);
    if (f) return ecartJ(l, dd.jourConnu ? dd.date : `${dd.date.slice(0, 7)}-15`) <= f[2] + (dd.jourConnu ? 0 : 15);
    const per = dd.jourConnu ? dd.date : { du: `${dd.date.slice(0, 7)}-01`, au: finDuMois(Number(dd.date.slice(0, 4)), Number(dd.date.slice(5, 7))) };
    const t = typePiece(base(p)), type = t === 'paye' ? 'facture' : t;
    return dansFenetre(type, per, l.du) || dansFenetre(type, per, l.au);
  };
  // lien entre la ligne et la pièce d'un débit « justifié » : 'ligne' (c'est sa pièce), 'incertaine' (pièce commune à plusieurs
  // lignes, somme de plusieurs pièces, pièce nommée par sa nature) ou 'autre' (la pièce d'une autre dépense)
  const lien = (l, d) => {
    const ps = parts(d.justif);
    if (d.statut !== 'justifié' || !ps.length) return 'autre';
    if (ps.every((p) => memeFichier(l, p))) return 'ligne';
    const sansDate = ps.some((p) => !dateDuNom(base(p)).date);
    if (!sansDate && !ps.every((p) => dateOk(l, p, d))) return 'autre';
    const parNom = ps.every((p) => tiersConcorde(l.fournisseur, tiersDuNom(p))), parLibelle = tiersConcorde(l.fournisseur, d.libelle || '');
    if (!parNom && !parLibelle) return 'autre';
    if (sansDate) return 'incertaine'; // pièce sans date lisible : jamais « c'est sa pièce »
    if (ps.length > 1) return 'incertaine';
    const m = montantsDuNom(base(ps[0]))[0];
    if (m == null) return parNom ? 'ligne' : 'incertaine';
    if (m === d.c && d.c === l.montant) return parNom ? 'ligne' : 'incertaine';
    if (m === d.c) return m > l.montant ? 'incertaine' : 'autre'; // facture de CE débit : répartie sur plusieurs lignes (plus grosse), sinon celle d'une autre dépense
    if (m === l.montant) return parNom ? 'ligne' : 'incertaine'; // une pièce payée en plusieurs débits
    return 'incertaine'; // une pièce pour plusieurs lignes (170 € = 100 + 70)
  };
  const sansFacture = (d) => (d.statut !== 'sans facture' || PAS_LMNP.test(String(d.raison || '')) ? null : RELEVE_SUFFIT.test(String(d.raison || '')) ? 'relevé' : 'règle');
  const tiers = (l, d) => tiersConcorde(l.fournisseur, d.libelle || '') || lien(l, d) !== 'autre';
  const eligible = (l, d) => { const k = compteDuBien(d.compte, l.bien, regles); return k === 'lmnp' || (k === 'mixte' && tiers(l, d)); };
  // un débit est libre pour la ligne s'il n'est pas déjà couvert par la pièce ou la décision d'une AUTRE dépense
  const libre = (l, d) => d.statut === 'à justifier' || (d.statut === 'justifié' && lien(l, d) !== 'autre') || Boolean(sansFacture(d))
    || (d.statut === 'décidé' && bienDecision(d) !== null && (bienDecision(d) === '' || plat(bienDecision(d)) === plat(l.bien)));
  // couverture d'un débit pour la ligne : ok, incertain (non vérifiable), absente (grave), non
  const couverture = (l, d) => {
    if (d.statut === 'justifié') {
      const li = lien(l, d);
      if (li === 'autre') return 'non';
      const e = parts(d.justif).map(etatPiece);
      if (e.includes('absente')) return 'absente';
      // rapprochement « approx » d'un ancien pointage (avant le 07/12) : au plus non vérifiable. V5 fin : un papier commun à plusieurs
      // débits (somme exacte, échéances d'un échéancier lu) reste une pièce commune à plusieurs lignes : au plus non vérifiable
      if (li === 'incertaine' || d.approx || d.plusieursDebits || d.echeance) return 'incertain';
      return e.every((x) => x === 'présente') ? 'ok' : 'incertain';
    }
    // V5 fin : débit en question au pointage avec un papier candidat (ancien « approx ») : au plus non vérifiable, jamais vérifié
    // relecture du 07/12 : le papier candidat absent de son dossier = grave, comme une pièce citée absente
    if (d.statut === 'à justifier' && d.candidat) return lien(l, { ...d, statut: 'justifié', justif: d.candidat }) === 'autre' ? 'non' : parts(d.candidat).map(etatPiece).includes('absente') ? 'absente' : 'incertain';
    if (d.statut === 'décidé') { const b = bienDecision(d); return b === null ? 'non' : b === '' ? 'incertain' : plat(b) === plat(l.bien) ? 'ok' : 'non'; }
    const sf = sansFacture(d);
    if (sf) return sf === 'relevé' && tiersConcorde(l.fournisseur, d.libelle || '') ? 'ok' : 'incertain';
    return 'non';
  };
  const cov = (l, ds) => { const e = ds.map((d) => couverture(l, d)); return e.includes('absente') ? 'absente' : e.every((x) => x === 'ok') ? 'ok' : e.includes('non') ? 'non' : 'incertain'; };
  // fenêtre d'un débit pour la ligne : débit justifié par une pièce liée à la ligne = la pièce a déjà été rapprochée du débit par le
  // pointage (V5) et sa date de la ligne (dateOk) ; sinon fenêtre du type de la ligne
  // débit « décidé » sans pièce : seulement une ligne à 35 jours au plus
  const decideProche = (l, d) => d.statut !== 'décidé' || ecartJ(l, d.date) <= 35;
  const dansSaFenetre = (l, d) => (d.statut === 'justifié' && lien(l, d) !== 'autre') || (decideProche(l, d) && fenetre(l, d));
  const ecartDate = (l, d) => (jourDe(d.date) < jourDe(l.du) ? jourDe(l.du) - jourDe(d.date) : Math.max(0, jourDe(d.date) - jourDe(l.au)));
  // 1. paires d'un débit, appariées globalement : le fichier même de la ligne, puis montant + tiers + pièce, puis le plus petit écart
  const paires = [];
  for (const l of lignes) for (const d of debits) if (d.c === l.montant && eligible(l, d) && tiers(l, d) && libre(l, d) && dansSaFenetre(l, d)) paires.push({ l, ds: [d], fichier: parts(d.justif).some((p) => memeFichier(l, p)), sure: cov(l, [d]) === 'ok', ecart: ecartDate(l, d) });
  paires.sort((a, b) => Number(b.fichier) - Number(a.fichier) || Number(b.sure) - Number(a.sure) || a.ecart - b.ecart);
  const debitsPris = registrePieces(), lie = new Map();
  for (const p of paires) if (!lie.has(p.l.i) && !debitsPris.pris(`d${p.ds[0].k}`)) { lie.set(p.l.i, p.ds); debitsPris.prendre(`d${p.ds[0].k}`); }
  // 2. paiement en plusieurs fois, prélèvement groupé : 2 ou 3 débits LIBRES du même tiers, somme exacte, à 100 jours au plus
  //    (fenêtre « travaux », comme robots/pointage_plusieurs.mjs)
  for (const l of lignes) {
    if (lie.has(l.i)) continue;
    const c = debits.filter((d) => !debitsPris.pris(`d${d.k}`) && d.c > 0 && d.c < l.montant && eligible(l, d) && tiers(l, d) && libre(l, d)
      && ((d.statut === 'justifié' && lien(l, d) !== 'autre') || (decideProche(l, d) && dansFenetre('travaux', periode(l), d.date)))).slice(0, 12);
    let trouve = null;
    for (let a = 0; a < c.length && !trouve; a++) for (let b = a + 1; b < c.length && !trouve; b++) {
      if (sommeExacteCentimes([c[a].c, c[b].c], l.montant)) trouve = [c[a], c[b]];
      for (let e = b + 1; e < c.length && !trouve; e++) if (sommeExacteCentimes([c[a].c, c[b].c, c[e].c], l.montant)) trouve = [c[a], c[b], c[e]];
    }
    if (trouve) { lie.set(l.i, trouve); trouve.forEach((d) => debitsPris.prendre(`d${d.k}`)); }
  }
  // 3. verdicts ; une pièce ne justifie jamais deux lignes (registre V5), sauf lien « incertaine » (déjà non vérifiable)
  const piecesPrises = registrePieces();
  let verifiees = 0;
  for (const l of lignes) {
    const ds = lie.get(l.i), nv = (raison) => nonVerifiables.push({ ou: l.ou, libelle: l.libelle, raison }), ec = (gravite, raison) => ecarts.push({ gravite, ou: l.ou, libelle: l.libelle, raison });
    if (ds) {
      const v = cov(l, ds), quand = ds.map((d) => d.date).join(' + ');
      const sesPieces = [...new Set(ds.flatMap((d) => (d.statut === 'justifié' ? parts(d.justif) : [])))];
      if (v === 'ok' && sesPieces.some((p) => piecesPrises.pris(p))) ec('moyenne', `payé le ${quand} ; sa pièce sert déjà à une autre ligne`);
      else if (v === 'ok') { sesPieces.forEach((p) => piecesPrises.prendre(p)); verifiees++; }
      else if (v === 'incertain') nv(`payé le ${quand} ; pièce commune, nommée par sa nature, pas encore lue ou rangée ailleurs, ou décision et règle « sans facture » sans preuve du tiers`);
      else if (v === 'absente') ec('grave', `payé le ${quand} ; pièce citée absente de son dossier : ${ds.flatMap((d) => parts(d.justif || d.candidat)).filter((p) => etatPiece(p) === 'absente').join(', ')}`);
      else ec('moyenne', `payé le ${quand} mais aucune pièce ni décision LMNP de ce bien ne le couvre`);
      continue;
    }
    const duBien = debits.filter((d) => compteDuBien(d.compte, l.bien, regles) === 'lmnp').map((d) => d.date).sort();
    if (!duBien.length) { nv('aucun relevé pointé pour le compte de ce bien'); continue; }
    const f = FENETRES[typeDe(l, null)];
    if (jourDe(duBien[0]) > jourDe(l.du) - f.avant || jourDe(duBien[duBien.length - 1]) < jourDe(l.au) + f.apres) { nv('banque pas encore pointée sur toute la fenêtre de paiement'); continue; }
    const memeTiers = debits.filter((d) => !debitsPris.pris(`d${d.k}`) && fenetre(l, d) && decideProche(l, d) && eligible(l, d) && tiersConcorde(l.fournisseur, d.libelle || '') && libre(l, d) && Math.abs(d.c - l.montant) <= Math.max(100, l.montant * 0.02))
      .sort((a, b) => Math.abs(a.c - l.montant) - Math.abs(b.c - l.montant))[0];
    if (memeTiers) { ec('grave', `montant différent de la banque : ${eur(l.montant)} € dans l’outil, ${eur(memeTiers.c)} € au relevé du ${memeTiers.date} (même tiers)`); continue; }
    if (debits.some((d) => !debitsPris.pris(`d${d.k}`) && d.c === l.montant && fenetre(l, d) && compteDuBien(d.compte, l.bien, regles) === 'lmnp' && libre(l, d))) { nv('débit du même montant, tiers non reconnu dans le libellé'); continue; }
    // une pièce commune ou une somme de pièces du même tiers, plus grosse que la ligne, couvre peut-être ce débit : au plus non vérifiable
    if (debits.some((d) => !debitsPris.pris(`d${d.k}`) && d.statut === 'justifié' && lien(l, d) === 'incertaine' && compteDuBien(d.compte, l.bien, regles) === 'lmnp')) { nv('pièce commune à plusieurs lignes ou à plusieurs débits : rapprochement à confirmer'); continue; }
    if (!aUnTiers(l.fournisseur)) { nv('tiers non reconnu : le fournisseur de la ligne n’a que des mots de catégorie ou de bien'); continue; }
    ec('moyenne', `aucun débit libre de ${eur(l.montant)} € du même tiers dans la fenêtre de paiement, sur les comptes du bien`);
  }
  // 4. la banque (comptes LMNP) cite une pièce qui manque vraiment
  for (const d of debits) if (d.statut === 'justifié' && !debitsPris.pris(`d${d.k}`) && compteDuBien(d.compte, '', regles) === 'lmnp') {
    const manquants = parts(d.justif).filter((p) => etatPiece(p) === 'absente');
    if (manquants.length) ecarts.push({ gravite: 'grave', ou: `${d.compte} ${d.date}`, libelle: String(d.libelle || '').slice(0, 80), raison: `pièce citée par la banque absente de son dossier : ${manquants.join(', ')}` });
  }
  ecarts.sort((a, b) => GRAVITES.indexOf(a.gravite) - GRAVITES.indexOf(b.gravite));
  return { lignes: lignes.length, verifiees, nonVerifiables, ecarts };
}

/** Texte du résumé : jamais « 100 % » tant qu'il reste une ligne non vérifiable, un écart ou un document attendu pas vert. @param {{ verifiees: number, nonVerifiables: any[], ecarts: any[], impossible?: string, sansLecture?: boolean, attendus?: { texte: string, vert: boolean } | null }} r */
export function texteResume(r) {
  if (r.impossible) return `contrôle impossible : ${r.impossible}`;
  const lecture = (r.sansLecture ? ' ; OneDrive non lu cette nuit' : '') + (r.attendus ? ` ; ${r.attendus.texte}` : '');
  const nv = r.nonVerifiables.length, graves = r.ecarts.filter((e) => e.gravite === 'grave').length;
  // V7 : LA liste des documents attendus par site (si lue) doit être verte elle aussi pour « 100 % »
  const tout = !nv && !r.ecarts.length && r.verifiees > 0 && !r.sansLecture && (!r.attendus || r.attendus.vert);
  return `${r.verifiees} vérifiée${r.verifiees > 1 ? 's' : ''} / ${nv} non vérifiable${nv > 1 ? 's' : ''}${r.ecarts.length ? ` ; ${r.ecarts.length} écart${r.ecarts.length > 1 ? 's' : ''} (dont ${graves} grave${graves > 1 ? 's' : ''})` : ''}${lecture}${tout ? ' : 100 % vérifié' : ''}`;
}

// ---------- Témoin : jeu fixe dont le résultat est connu d'avance ----------
const A = 'Temoin'; // 07/12 (T13) : jeu fictif, sans bien ni année de l'utilisateur
export const TEMOIN = Object.freeze({
  outil: [
    { Date: '2000-03-02', 'Montant TTC': '12,50', Fournisseur: 'Leroy Merlin', Objet: 'payé et rangé', Traitement: 'Charge', Bien: A },
    { Date: '2000-03-10', 'Montant TTC': '40,01', Fournisseur: 'Bricorama', Objet: 'un centime de trop', Traitement: 'Charge', Bien: A },
    { Date: '2000-09-01', 'Montant TTC': '8,00', Fournisseur: 'Darty', Objet: 'après le dernier relevé', Traitement: 'Charge', Bien: A }
  ],
  banque: [
    { compte: 'bunq Temoin', date: '2000-03-03', montant: 12.5, libelle: 'CARTE LEROY MERLIN TEMOIN', sens: 'debit', statut: 'justifié', justif: 'Temoin/2000/2000-03-02 Leroy Merlin 12,50 €.pdf' },
    { compte: 'bunq Temoin', date: '2000-03-10', montant: 40, libelle: 'CARTE BRICORAMA TEMOIN', sens: 'debit', statut: 'à justifier' },
    { compte: 'bunq Temoin', date: '2000-04-05', montant: 9.99, libelle: 'CARTE GIFI TEMOIN', sens: 'debit', statut: 'justifié', justif: 'Temoin/2000/2000-04-05 Gifi 9,99 €.pdf' },
    { compte: 'bunq Temoin', date: '2000-05-31', montant: 1, libelle: 'FRAIS', sens: 'debit', statut: 'sans facture', raison: 'frais bancaires' }
  ],
  pieces: [{ nom: '2000-03-02 Leroy Merlin 12,50 €.pdf', dossier: 'LMNP/Temoin/2000' }],
  fichiers: [{ nom: '2000-03-02 Leroy Merlin 12,50 €.pdf', dossier: 'LMNP/Temoin/2000' }],
  racine: 'LMNP',
  biensCompte: [['^bunq Temoin$', '^Temoin$']]
});
export const TEMOIN_ATTENDU = Object.freeze({ verifiees: 1, nonVerifiables: 1, graves: 2, ecarts: 2 });

/** Lance le témoin. ok = le contrôle trouve exactement ce qu'il doit trouver. @param {typeof comparer} [f] @returns {{ ok: boolean, raison: string }} */
export function lancerTemoin(f = comparer) {
  let r;
  try { r = f(JSON.parse(JSON.stringify(TEMOIN))); } catch (e) { return { ok: false, raison: `le contrôle a planté : ${e.message}` }; }
  const obtenu = { verifiees: r?.verifiees ?? 0, nonVerifiables: r?.nonVerifiables?.length ?? 0, graves: (r?.ecarts || []).filter((e) => e.gravite === 'grave').length, ecarts: r?.ecarts?.length ?? 0 };
  const ok = Object.entries(TEMOIN_ATTENDU).every(([k, v]) => obtenu[k] === v);
  return ok ? { ok: true, raison: '' } : { ok: false, raison: `témoin attendu ${JSON.stringify(TEMOIN_ATTENDU)}, obtenu ${JSON.stringify(obtenu)}` };
}

/** Lecture de l'état avec nouvel essai (une panne d'un instant n'est pas une absence). @returns {Promise<{ lu: boolean, v: any }>} */
async function lireSur(lire, k, essais = 3) {
  for (let n = 0; n < essais; n++) {
    try { return { lu: true, v: valeurEtat(await lire(k)) }; } catch { /* nouvel essai */ }
  }
  return { lu: false, v: null };
}

/**
 * Le témoin du jour (après le contrôle) : échoue si le rapport du jour manque (contrôle pas lancé), si son témoin a raté, ou si
 * les sources n'ont rien rendu. lecture = faux : l'état n'a pas pu être lu (pas une preuve d'échec : nouvel essai au passage suivant).
 * @param {{ lire: (k: string) => Promise<any>, date: string }} o @returns {Promise<{ ok: boolean, raison: string, lecture: boolean, sources?: boolean }>} sources = vrai : seules les sources manquent
 */
export async function verifierTemoin({ lire, date }) {
  const { lu, v: r } = await lireSur(lire, `controle-quotidien:${date}`);
  if (!lu) return { ok: false, lecture: false, raison: `rapport du ${date} illisible pour l’instant (nouvel essai au prochain passage)` };
  if (!r || r.date !== date) return { ok: false, lecture: true, raison: `aucun rapport du contrôle quotidien le ${date} : le contrôle n’a pas tourné` };
  if (!r.temoin || !r.temoin.ok) return { ok: false, lecture: true, raison: `témoin raté le ${date} : ${(r.temoin && r.temoin.raison) || 'résultat inconnu'}` };
  if (r.impossible) return { ok: false, lecture: true, sources: true, raison: `témoin : les sources n’ont rien rendu le ${date} (${r.impossible})` };
  return { ok: true, lecture: true, raison: '' };
}

/**
 * Jour sans rapport, vu par le passage SUIVANT : le rapport de la veille manque alors qu'un contrôle a déjà tourné.
 * Premier passage (aucun rapport connu) : rien. Lecture en panne : signal mineur (nouvel essai), jamais bloquant.
 * @param {{ lire: (k: string) => Promise<any>, date: string }} o @returns {Promise<{ decl: string, message: string, bloquant: boolean }[]>}
 */
export async function rapportVeille({ lire, date }) {
  const veille = veilleDe(date);
  const [r, dernier] = [await lireSur(lire, `controle-quotidien:${veille}`), await lireSur(lire, 'controle-quotidien:dernier')];
  if (!r.lu || !dernier.lu) return [{ decl: 'contrôle quotidien', message: `rapport de la veille illisible pour l’instant (nouvel essai au prochain passage)`, bloquant: false }];
  if (r.v && r.v.date === veille) return [];
  if (!dernier.v || !dernier.v.date || dernier.v.date >= date) return []; // premier passage, ou déjà relancé aujourd'hui
  const jours = Math.round(jourDe(date) - jourDe(dernier.v.date)) - 1;
  return [{ decl: 'contrôle quotidien', message: `aucun rapport le ${veille.split('-').reverse().join('/')} (dernier le ${dernier.v.date.split('-').reverse().join('/')}, ${jours} jour${jours > 1 ? 's' : ''} sans rapport)`, bloquant: true }];
}

// Sources réelles : registre et pointage dans OneDrive, fiches des pièces dans Supabase. Aucun site de banque ni d'impôts.
// null = absent (onglet, fichier) : le contrôle le dit (« contrôle impossible »).
async function sourcesParDefaut({ an }) {
  if (!(await import('./_souvenirs.js')).memoireActive()) throw new Error('base pas branchée');
  const at = await (await import('./_tri.js')).jetonServeur('Files.Read.All offline_access');
  if (!at) throw new Error('OneDrive indisponible');
  const L = await import('./_lmnp.js');
  // liste du dossier LMNP : bornée à part (trop lente = pièces non trouvées « non vérifiables », jamais tout le contrôle perdu)
  let mt; const borne = new Promise((ok) => { mt = setTimeout(() => ok(null), 12000); mt.unref?.(); });
  const [pointage, charges, pieces, liste] = await Promise.all([L.contenuJson(at, L.pointageChemin(an)), L.lireOnglet(at, L.registreChemin(an), 'Charges'),
    (await import('./_pieces.js')).depotSupabase().toutes(), Promise.race([L.fichiersDe(at, CONFIG_LMNP.chemins.LMNP).catch(() => null), borne]).finally(() => clearTimeout(mt))]);
  return { outil: charges, banque: pointage && Array.isArray(pointage.lignes) ? pointage.lignes : null, pieces: pieces || [], fichiers: liste && !liste.absent ? liste.fichiers : null, dossiersLus: liste && !liste.absent ? liste.dossiers || null : null, racine: CONFIG_LMNP.chemins.LMNP };
}

/**
 * Débits des pointages de N-1 et N mis ensemble : un débit présent dans les deux fichiers (janvier N+1 relu) ne compte qu'une
 * fois, mais deux achats identiques le même jour restent deux débits (on garde, par clé, le plus grand nombre d'occurrences d'un
 * même fichier) ; la version gardée est celle du pointage N (fichiers donnés de N-1 à N).
 * @param {any[][]} fichiers @returns {any[]}
 */
export function fusionnerPointages(fichiers) {
  const cle = (l) => `${l.compte}|${l.date}|${l.montant}|${l.libelle}`;
  const max = new Map();
  for (const f of fichiers) { const n = new Map(); for (const l of f) n.set(cle(l), (n.get(cle(l)) || 0) + 1); for (const [k, v] of n) max.set(k, Math.max(max.get(k) || 0, v)); }
  // version gardée : celle du fichier le plus récent (pointage N, donné en dernier)
  const vus = new Map(), out = [];
  for (const f of [...fichiers].reverse()) for (const l of f) { const k = cle(l), n = vus.get(k) || 0; if (n < (max.get(k) || 0)) { vus.set(k, n + 1); out.push(l); } }
  return out;
}

/**
 * Contrôle du jour : compare (N, et N-1 jusqu'au 31 mai), écrit LE résumé du jour, rend les signaux pour le bilan de nuit.
 * @param {{ lire: (k: string) => Promise<any>, ecrire: (k: string, v: any) => Promise<any>, attendus?: ((o: { date: string, annees: number[], signal: AbortSignal }) => Promise<any>) | null, sources?: (o: { an: number }) => Promise<{ outil: any[] | null, banque: any[] | null, pieces?: any[], fichiers?: any[] | null, dossiersLus?: string[] | null, racine?: string }>, comparerFn?: typeof comparer, delaiMs?: number, maintenant?: number }} o
 * @returns {Promise<{ rapport: any, signaux: { decl: string, message: string, bloquant: boolean }[] }>}
 */
export async function controleQuotidien({ lire, ecrire, sources, attendus, comparerFn = comparer, delaiMs = DELAI_CONTROLE_MS, maintenant = Date.now() }) {
  const debut = Date.now(), date = dateParis(maintenant), an = Number(date.slice(0, 4));
  const annees = anneesControlees(date);
  const signaux = [];
  const temoin = lancerTemoin(comparerFn);
  if (!temoin.ok) signaux.push({ decl: 'contrôle quotidien', message: temoin.raison, bloquant: true });
  const lireAn = (y) => Promise.resolve({ an: y }).then(sources || sourcesParDefaut);
  // V7 : LA liste des documents attendus par site (même source que l'onglet « Ce qu'on va chercher » et les fiches de passage),
  // mêmes années que ce contrôle. Lue APRÈS les sources (jamais deux grosses lectures OneDrive en même temps), dans ce qui reste
  // de la même limite de temps ; au délai, la lecture est arrêtée (AbortController) entre deux années. Essais sans liste : rien.
  const lireListe = attendus || (sources ? null : (o) => import('./_fiche_passage.js').then((F) => F.attendusDuJour({ lire, auj: o.date, annees: o.annees, signal: o.signal })));
  let minuterie;
  const delai = new Promise((_, non) => { minuterie = setTimeout(() => non(new Error(`délai de ${Math.round(delaiMs / 1000)} s dépassé`)), delaiMs); });
  // une source en panne d'un instant : un nouvel essai, dans la même limite de temps
  const lus = await Promise.race([Promise.all(annees.map((y) => lireAn(y).catch(() => lireAn(y)).then((s) => ({ y, s, erreur: '' }), (e) => ({ y, s: null, erreur: e.message || 'erreur inconnue' })))), delai])
    .catch((e) => annees.map((y) => ({ y, s: null, erreur: e.message }))).finally(() => clearTimeout(minuterie));
  const manques = [];
  for (const { y, s, erreur } of lus) {
    if (erreur) manques.push(`${y} : ${erreur}`);
    else if (!s || !Array.isArray(s.outil) || !s.outil.length) manques.push(`${y} : registre (onglet Charges) absent ou vide`);
    else if (!Array.isArray(s.banque) || !s.banque.length) manques.push(`${y} : pointage bancaire absent ou vide`);
  }
  const banque = fusionnerPointages(lus.map((x) => (x.s && Array.isArray(x.s.banque) ? x.s.banque : [])));
  const pieces = (lus.find((x) => x.s && Array.isArray(x.s.pieces)) || { s: { pieces: [] } }).s?.pieces || [];
  const fichiers = (lus.find((x) => x.s && Array.isArray(x.s.fichiers)) || { s: null }).s?.fichiers || null;
  const racine = (lus.find((x) => x.s && x.s.racine) || { s: null }).s?.racine || '';
  const dossiersLus = (lus.find((x) => x.s && Array.isArray(x.s.dossiersLus)) || { s: null }).s?.dossiersLus || null;
  const biensCompte = (lus.find((x) => x.s && Array.isArray(x.s.biensCompte)) || { s: null }).s?.biensCompte || null; // jeu témoin seulement (T13)
  if (!fichiers && lus.some((x) => x.s)) manques.push('OneDrive non lu cette nuit (liste du dossier LMNP en panne, trop lente ou absente)');
  const sansLecture = !fichiers;
  // UNE comparaison pour toutes les années : un débit (janvier N+1 compris) ne paie qu'une ligne, chaque écart dit une fois
  const outil = lus.flatMap(({ y, s }) => (s && Array.isArray(s.outil) ? s.outil.map((c, i) => ({ ...c, _ou: `${y} Charges ligne ${i + 2}` })) : []));
  const total = outil.length && banque.length ? comparerFn({ outil, banque, pieces, fichiers, dossiersLus, racine, biensCompte }) : { lignes: 0, verifiees: 0, nonVerifiables: [], ecarts: [] };
  const impossible = total.lignes || total.ecarts.length ? '' : (manques.join(' ; ') || 'aucune ligne de l’outil à contrôler');
  let mListe;
  const arret = new AbortController(), reste = Math.max(0, debut + delaiMs - Date.now());
  const liste = lireListe ? await Promise.race([Promise.resolve({ date, annees, signal: arret.signal }).then(lireListe), new Promise((_, non) => { mListe = setTimeout(() => { arret.abort(); non(new Error(`délai de ${Math.round(delaiMs / 1000)} s dépassé`)); }, reste); })])
    .then((o) => ({ o, erreur: '' }), (e) => ({ o: null, erreur: (e && e.message) || 'erreur inconnue' })).finally(() => clearTimeout(mListe)) : null;
  const docs = liste && liste.o ? (await import('./_fiche_passage.js')).resumeAttendus(liste.o) : liste ? { vert: false, impossible: liste.erreur, texte: `documents attendus par site : contrôle impossible (${liste.erreur})` } : null;
  const rapport = { date, quand: new Date(maintenant).toISOString(), annees, dureeMs: Date.now() - debut, verifiees: total.verifiees, nonVerifiables: total.nonVerifiables.length,
    ecarts: total.ecarts.slice(0, 200), detailNonVerifiables: total.nonVerifiables.slice(0, 200), texte: texteResume({ ...total, impossible, sansLecture, attendus: docs }), temoin, ...(impossible ? { impossible } : {}), ...(manques.length ? { manques } : {}), ...(docs ? { attendus: docs } : {}) };
  await ecrire(`controle-quotidien:${date}`, rapport); // un seul résumé par jour : relancé le même jour, il est remplacé
  await ecrire('controle-quotidien:dernier', { date, quand: rapport.quand });
  if (impossible) signaux.push({ decl: 'contrôle quotidien', message: `contrôle impossible : ${impossible}`, bloquant: false });
  else if (manques.length) signaux.push({ decl: 'contrôle quotidien', message: `en partie seulement : ${manques.join(' ; ')}`, bloquant: false });
  if (docs && !docs.vert) signaux.push({ decl: 'documents attendus', message: docs.texte, bloquant: false }); // V7 : jamais vert en silence
  for (const g of GRAVITES) {
    const ls = total.ecarts.filter((e) => e.gravite === g);
    if (ls.length) signaux.push({ decl: 'contrôle quotidien', message: `${ls.length} écart${ls.length > 1 ? 's' : ''} ${g}${ls.length > 1 ? 's' : ''} (${ls.slice(0, 3).map((e) => `${e.ou} : ${e.raison}`).join(' ; ')}${ls.length > 3 ? ' ; …' : ''})`, bloquant: false });
  }
  return { rapport, signaux };
}
