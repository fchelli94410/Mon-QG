// La banque juge (05/12/2026, lot 1 de l'étape 6, exigence COL5 ; docs/SPECIFICATIONS-COMPTA.md).
// Chaque débit des relevés pointés (robot lmnp-pointage : comptes LMNP, perso et sociétés) doit avoir un statut :
// justifié (papier trouvé), décidé (Franck a dit ce que c'est), sans facture (règle connue) ou à justifier.
// Un « à justifier » de plus de 45 jours, un débit sans statut connu ou à date illisible bloque la feuille de contrôle.
// Règle pure, sans réseau (tests/banque-juge.test.js).

export const DELAI_JUSTIFIER = 45;
// 07/12 (COL21, relecture) : débit rapproché d'une facture en devise au taux ESTIMÉ (moyenne BCE de l'année pas encore publiée) :
// jamais « justifié » ; compté à part (aConfirmer), bloquant, jamais 100 % ; redevient « justifié » dès que la moyenne est connue.
export const A_CONFIRMER = 'à confirmer (taux estimé)';
// 07/12 (COL21, 2e relecture) : débit d'une société pris par le nom d'un papier sans contrôle lu (devise ou montant non lus, contrôles
// non lus) : jamais « justifié » ; compté à part (aVerifierControle), bloquant, jamais 100 %.
export const A_VERIFIER_CONTROLE = 'à vérifier (contrôle non lu)';
export const STATUTS_BANQUE = new Set(['justifié', 'décidé', 'sans facture', 'à justifier', A_CONFIRMER, A_VERIFIER_CONTROLE]);

const JOUR = 86400000;
// V5 fin (07/12) : un débit « à justifier » en question (ancien « approx ») garde sa question et son papier candidat
const resume = (l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, statut: l.statut, ...(l.question ? { question: l.question, ...(l.candidat ? { candidat: l.candidat } : {}) } : {}) });

// Papier ou décision (V3 du 06/12) : « justifié » n'est accepté qu'avec un papier (justif, justifs) ou une décision de Franck
// datée (decide_le + raison ou decision) ; sinon la ligne est comptée « à justifier » (statut posé à la main, sans source).
const aPapier = (l) => !!String(l.justif || '').trim() || (Array.isArray(l.justifs) && l.justifs.some((j) => String(j || '').trim()));
const aDecision = (l) => !!String(l.decide_le || '').trim() && !!String(l.raison || l.decision || '').trim();
/** Statut retenu pour une ligne : « justifié » sans papier ni décision datée = « à justifier ». Les compteurs (aJustifier,
 *  parMois) passent par ici pour dire la même chose que jugerBanque. @param {any} l */
export const statutJuge = (l) => (l && l.statut === 'justifié' && !aPapier(l) && !aDecision(l) ? 'à justifier' : l && l.statut);

// Relevés attendus (V2/V3, relecture du 06/12) : le relevé d'un mois sort au début du mois suivant ; un mois n'est attendu
// qu'à partir du DELAI_RELEVE (10) du mois suivant (même idée que PayPal, demandé après sa date de sortie). En janvier, rien
// de l'année en cours n'est attendu : jamais rouge pour un relevé qui n'existe pas encore.
export const DELAI_RELEVE = 10;
const moisIso = (a, m) => `${a}-${String(m).padStart(2, '0')}`;
const decale = (/** @type {string} */ d, /** @type {number} */ n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const lendemain = (/** @type {string} */ d) => decale(d, 1), veille = (/** @type {string} */ d) => decale(d, -1);
/** Mois AAAA-MM de l'année an dont le relevé devrait être sorti à la date maintenant. @param {number|string} an @param {number} maintenant */
export function moisAttendus(an, maintenant) {
  const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(maintenant));
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const [a2, m2] = m === 12 ? [Number(an) + 1, 1] : [Number(an), m + 1];
    if (auj >= `${moisIso(a2, m2)}-${String(DELAI_RELEVE).padStart(2, '0')}`) out.push(moisIso(an, m));
  }
  return out;
}
/** Mois touchés par des périodes de relevés lus ({ du, au } AAAA-MM-JJ). @param {{ du?: string, au?: string }[]} couverture */
export function moisCouverts(couverture) {
  const out = new Set();
  for (const c of couverture || []) {
    if (!c || !/^\d{4}-\d\d/.test(String(c.du || '')) || !/^\d{4}-\d\d/.test(String(c.au || ''))) continue;
    let [a, m] = String(c.du).slice(0, 7).split('-').map(Number);
    const fin = String(c.au).slice(0, 7);
    for (let i = 0; i < 400 && moisIso(a, m) <= fin; i++) { out.add(moisIso(a, m)); if (++m > 12) { m = 1; a++; } }
  }
  return out;
}
/** Couverture déduite des lignes lues sur les relevés (débits ET crédits, tout statut ; dans le pointage LMNP les crédits sont dans
 *  « entrees ») : chaque ligne datée couvre son mois, pour son compte. @param {any[]|null|undefined} lignes */
export const couvertureDesLignes = (lignes) => (lignes || []).filter((l) => l && /^\d{4}-\d\d-\d\d/.test(String(l.date || ''))).map((l) => ({ compte: l.compte, du: l.date, au: l.date }));

/** Mois d'une période écrite (« du 28/04 au 27/05 ») : ceux dont elle couvre au moins 15 jours (le relevé BRED du 28/04 au 27/05
 *  est celui de mai ; il ne couvre pas avril). Jamais « tous les mois entre la première et la dernière ligne ». @param {string} du @param {string} au */
export function moisDeLaPeriode(du, au) {
  const out = [], j = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000, a = j(du), b = j(au);
  if (!(b >= a)) return out;
  let [y, m] = du.slice(0, 7).split('-').map(Number);
  for (let i = 0; i < 400 && moisIso(y, m) <= au.slice(0, 7); i++) {
    const d0 = Date.UTC(y, m - 1, 1) / 86400000 + 0.5, d1 = Date.UTC(y, m, 0) / 86400000 + 0.5;
    if (Math.min(b, d1) - Math.max(a, d0) + 1 >= 15) out.push(moisIso(y, m));
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}
/** Couverture des relevés lus par le robot (pointage › releves : { compte, mois?, du?, au?, ok }) : la période écrite dans le relevé
 *  (du, au : relevé, ou période d'un export cumulé bunq, N26, Trade Republic) s'il y en a une, sinon le mois de son nom ; un relevé
 *  non lu n'en donne aucune (voir couvertureDesReleves plus bas). */
// 07/12 : export cumulé (bunq, N26, Trade Republic : une période de plusieurs mois, souvent commencée ou arrêtée en cours de mois) :
// un mois n'est couvert que s'il est entièrement dans la période (même sans opération) ; un mois en partie couvert (début au 06/07,
// fin au 26/10) se juge dans comptesManquants avec la période brute (« periode ») et la date d'ouverture du compte, jamais vert d'office.
export const exportCumule = (/** @type {any} */ compte) => /^bunq\b/i.test(String(compte || '')) || /^(?:N26|Trade Republic)$/i.test(String(compte || ''));
/** Mois entièrement compris dans une période. @param {string} du @param {string} au */
export function moisEntiers(du, au) {
  const out = []; let [y, m] = du.slice(0, 7).split('-').map(Number);
  for (let i = 0; i < 400 && moisIso(y, m) <= au.slice(0, 7); i++) {
    const deb = `${moisIso(y, m)}-01`, fin = `${moisIso(y, m)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
    if (du <= deb && au >= fin) out.push(moisIso(y, m));
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}
/** @param {any[]|null|undefined} releves @returns {{ compte?: string, du?: string, au?: string, periode?: { du: string, au: string } }[]} */
export const couvertureDesReleves = (releves) => (releves || []).filter((r) => r && r.ok !== false).flatMap((r) => {
  const p = r.du && r.au ? { du: String(r.du).slice(0, 10), au: String(r.au).slice(0, 10) } : null;
  const mois = p ? (r.enLigne ? [] : exportCumule(r.compte) ? moisEntiers(p.du, p.au) : moisDeLaPeriode(p.du, p.au)) : r.mois ? [r.mois] : []; // D385 : opérations lues en ligne (page peut-être tronquée) = jamais un mois couvert, période brute seule
  const out = mois.map((m) => ({ compte: r.compte, du: `${m}-01`, au: `${m}-28` }));
  // période brute gardée (sans du/au : ne couvre aucun mois d'elle-même) quand elle commence ou finit en cours de mois
  const bord = p && (r.enLigne || (exportCumule(r.compte) && (p.du.slice(8) !== '01' || moisEntiers(`${p.au.slice(0, 7)}-01`, p.au).length === 0)));
  return bord ? [...out, { compte: r.compte, periode: p }] : out;
});

/** Famille d'un compte pointé : « bunq » (export par sous-compte, lu par lireBunq) d'après son dossier OU son nom. @param {any} dossier @param {any} compte */
export const familleBunq = (dossier, compte) => /^bunq\b/i.test(String(dossier || '')) || /^bunq\b/i.test(String(compte || ''));
/** Compte d'un relevé de la famille bunq d'après son nom (« 2026-03 bunq Arles.pdf » → « bunq Arles ») ; sans sous-compte : « bunq »
 *  (fichier à renommer). @param {string} nom @param {string[]} sousComptes noms attendus (« bunq Arles »…) */
export function compteBunq(nom, sousComptes = []) {
  const serre = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); // « Le Havre » = « LeHavre »
  const n = serre(nom);
  const connu = sousComptes.find((c) => n.includes(serre(c.slice(5))));
  if (connu) return connu;
  const sous = (/bunq[ _-]+([a-z]{3,})/i.exec(String(nom || '')) || [])[1];
  return sous && !/^(?:releve|export|statement|compte|20\d\d)$/i.test(sous) ? `bunq ${sous}` : 'bunq';
}
/** Comptes attendus du pointage : config/lmnp.json › comptesPointes ([dossier, compte, { ouvert, ferme }]) où « bunq » se lit
 *  sous-compte par sous-compte (config/pointage.json › biensCompte : « ^bunq Arles »…) ; un sous-compte écrit lui-même en config
 *  ({ dossier: "bunq", compte: "bunq Montevrain", ouvert }) garde ses dates. @param {any[]} comptesPointes @param {any[]} biensCompte */
export function comptesAttendus(comptesPointes, biensCompte = []) {
  comptesPointes = (comptesPointes || []).map((x) => (Array.isArray(x) ? x : [x.dossier || x.compte, x.compte, x]));
  const sous = (biensCompte || []).map(([re]) => /^\^(bunq [A-Za-z]+)/.exec(String((re && re.source) || re || ''))).filter(Boolean).map((m) => /** @type {RegExpExecArray} */ (m)[1]);
  const ecrits = new Map((comptesPointes || []).map(([, compte, o]) => [String(compte), { ouvert: (o || {}).ouvert, ferme: (o || {}).ferme, compte: String(compte) }]));
  const out = new Map();
  for (const [dossier, compte, o] of comptesPointes || []) {
    const c = String(compte);
    if (familleBunq(dossier, c) && c.toLowerCase() === 'bunq') { for (const x of sous) if (!out.has(x)) out.set(x, ecrits.get(x) || { ouvert: (o || {}).ouvert, ferme: (o || {}).ferme, compte: x }); } else out.set(c, { ouvert: (o || {}).ouvert, ferme: (o || {}).ferme, compte: c });
  }
  return [...out.values()].map((c) => Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined)));
}

/** Couverture d'un pointage (« Pointage bancaire.json ») : relevés lus par le robot s'il les dit (releves), sinon ses lignes
 *  (débits) et ses entrées (crédits). @param {any} p */
export const couverturePointage = (p) => (p && Array.isArray(p.releves) ? couvertureDesReleves(p.releves) : couvertureDesLignes([...((p && p.lignes) || []), ...((p && p.entrees) || [])]));

const plages = (mois) => { // « 2026-01 à 2026-03, 2026-07 »
  const out = [];
  for (const m of [...mois].sort()) { const d = out[out.length - 1], [a, n] = m.split('-').map(Number), prec = n === 1 ? moisIso(a - 1, 12) : moisIso(a, n - 1); if (d && d[1] === prec) d[1] = m; else out.push([m, m]); }
  return out.map(([a, b]) => (a === b ? a : `${a} à ${b}`)).join(', ');
};

/**
 * Mois attendus sans relevé lu, COMPTE PAR COMPTE (jamais en union : un compte lu ne couvre pas un autre).
 * comptes : comptes configurés ({ compte, ouvert?, ferme?, mouvementsSeulement? } ou nom) ; absents = ceux vus dans la couverture.
 * Un compte est attendu dès janvier, sauf date d'ouverture déclarée (config : { compte, ouvert, ferme }) ; un compte fermé
 * ne l'est plus après sa date de fermeture. Compte EXACT : « bunq Arles » ne couvre pas « bunq Montevrain » ; un compte configuré
 * « bunq » dont les relevés sont nommés par sous-compte (« bunq Arles »…) est attendu sous-compte par sous-compte ; un relevé émis seulement s'il y a des mouvements
 * (mouvementsSeulement, ou « virements » dans la config des sociétés) n'est jamais attendu chaque mois ; jusqu'à sa fermeture.
 * @param {{ couverture: { compte?: string, du?: string, au?: string, periode?: { du: string, au: string } }[], comptes?: any[]|null, an: number, maintenant: number }} o
 * @returns {{ compte: string, mois: string[], partiels?: Record<string, { lu: string[][], manque: string[][] }> }[]}
 */
export function comptesManquants({ couverture, comptes = null, an, maintenant }) {
  const attendus = moisAttendus(an, maintenant);
  const vus = [...new Set((couverture || []).map((c) => String((c && c.compte) || '')))];
  // aucun compte configuré ni relevé lu : la banque entière est attendue (« banque : aucun relevé lu »), jamais verte
  const liste0 = (comptes && comptes.length ? comptes : vus.length ? vus : ['']).map((c) => (typeof c === 'string' ? { compte: c } : c));
  const declares = new Set(liste0.map((c) => String(c.compte || '')));
  const liste = liste0.flatMap((c) => {
    const sous = c.compte && !vus.includes(c.compte) ? vus.filter((v) => v.startsWith(c.compte + ' ') && !declares.has(v)) : [];
    return sous.length ? sous.map((v) => ({ ...c, compte: v })) : [c];
  });
  const deCompte = (nom, c) => !c.compte || nom === c.compte;
  const out = [];
  for (const c of liste) {
    if (c.mouvementsSeulement || c.virements) continue;
    const cov = moisCouverts((couverture || []).filter((x) => x && deCompte(String(x.compte || ''), c)));
    const debut = c.ouvert ? String(c.ouvert).slice(0, 7) : '';
    const fin = c.ferme ? String(c.ferme).slice(0, 7) : '9999-12';
    // 07/12 : mois en partie couvert par un export cumulé (période brute) : couvert seulement si les périodes lues couvrent chaque jour
    // attendu du mois (à partir de l'ouverture du compte, jusqu'à sa fermeture) ; sinon dit « lu jusqu'au … »
    const brutes = (couverture || []).filter((x) => x && x.periode && deCompte(String(x.compte || ''), c)).map((x) => /** @type {{ du: string, au: string }} */ (x.periode)).sort((a, b) => a.du.localeCompare(b.du));
    const ouvJour = c.ouvert && /^\d{4}-\d\d-\d\d$/.test(String(c.ouvert)) ? String(c.ouvert) : '', ferJour = c.ferme && /^\d{4}-\d\d-\d\d$/.test(String(c.ferme)) ? String(c.ferme) : '';
    /** @type {Record<string, { lu: string[][], manque: string[][] }>} */ const partiels = {};
    const couvertParBrutes = (/** @type {string} */ m) => {
      const [y, mm] = m.split('-').map(Number), finM = `${m}-${String(new Date(Date.UTC(y, mm, 0)).getUTCDate()).padStart(2, '0')}`;
      const depart = ouvJour > `${m}-01` ? ouvJour : `${m}-01`, borne = ferJour && ferJour < finM ? ferJour : finM;
      // F1 : morceaux lus et morceaux manquants du mois (« lu du 20 au 31/07, manque du 06 au 19/07 »)
      const lu = [], manque = [];
      let jour = depart; // premier jour attendu pas encore vu
      for (const p of brutes) {
        if (p.au < jour || p.du > borne) continue;
        const a = p.du > jour ? p.du : jour, b = p.au < borne ? p.au : borne;
        if (a > jour) manque.push([jour, veille(a)]);
        const d = lu[lu.length - 1];
        if (d && lendemain(d[1]) >= a) d[1] = b > d[1] ? b : d[1]; else lu.push([a, b]);
        jour = lendemain(b);
        if (jour > borne) break;
      }
      if (jour <= borne) manque.push([jour, borne]);
      if (!manque.length) return true;
      if (lu.length) partiels[m] = { lu, manque };
      return false;
    };
    const mois = attendus.filter((m) => m >= debut && m <= fin && !cov.has(m) && !couvertParBrutes(m));
    if (mois.length) out.push({ compte: String(c.compte || ''), mois, ...(Object.keys(partiels).length ? { partiels } : {}) });
  }
  return out;
}

/**
 * 07/12 (M5) : la date d'ouverture d'un compte (config : { compte, ouvert, preuveOuverture }) se prouve par sa première opération
 * (virement d'ouverture) ou par le mail d'ouverture de la banque, jamais par le début d'un export. Une opération lue AVANT la date
 * déclarée la contredit : alerte (des mois seraient sautés à tort). releves : relevés lus par le robot ({ compte, premiere }).
 * @param {any[]|null|undefined} releves @param {any[]|null|undefined} comptes
 * @returns {{ compte: string, ouvert: string, premiere: string, nom?: string, texte: string }[]}
 */
export function alertesOuverture(releves, comptes) {
  const out = [];
  for (const c of comptes || []) {
    const ouvert = c && typeof c === 'object' && /^\d{4}-\d\d-\d\d$/.test(String(c.ouvert || '')) ? String(c.ouvert) : '';
    if (!ouvert) continue;
    const avant = (releves || []).filter((r) => r && r.compte === c.compte && /^\d{4}-\d\d-\d\d$/.test(String(r.premiere || '')) && r.premiere < ouvert).sort((a, b) => a.premiere.localeCompare(b.premiere))[0];
    if (avant) out.push({ compte: c.compte, ouvert, premiere: avant.premiere, nom: avant.nom, texte: `${c.compte} : opération le ${avant.premiere.split('-').reverse().join('/')} avant l'ouverture déclarée (${ouvert.split('-').reverse().join('/')}) : date d'ouverture à corriger (preuve : première opération ou mail d'ouverture)` });
  }
  return out;
}

// lignes : lignes du pointage ; maintenant : instant de référence (ms). Les crédits (sens 'credit') ne sont pas jugés.
// attendue : la banque DOIT avoir des relevés : un mois attendu (moisAttendus) sans relevé lu pour un compte attendu
// (comptesManquants, compte par compte) = « contrôle impossible », jamais vert, avec le nom du compte ; un relevé que le robot
// n'a pas pu télécharger ou lire (nonLus) aussi. couverture : relevés lus ({ compte, du, au }) ; absente = déduite des lignes.
/** @param {any[]|null|undefined} lignes @param {number} [maintenant] @param {{ attendue?: boolean, an?: number|string|null, couverture?: { compte?: string, du?: string, au?: string }[]|null, comptes?: any[]|null, nonLus?: { compte?: string, nom?: string, raison?: string }[], releves?: any[]|null }} [o] */
export function jugerBanque(lignes, maintenant = Date.now(), { attendue = false, an = null, couverture = null, comptes = null, nonLus = [], releves = null } = {}) {
  const parStatut = { 'justifié': 0, 'décidé': 0, 'sans facture': 0, 'à justifier': 0 };
  const enRetard = [], sansStatut = [], sansPapier = [], aConfirmer = [], aVerifierControle = [], reglesAValider = [], attendus = [];
  let total = 0;
  for (const l of lignes || []) {
    if (!l || l.sens === 'credit') continue;
    total++;
    if (!STATUTS_BANQUE.has(l.statut)) { sansStatut.push(resume(l)); continue; }
    const statut = statutJuge(l);
    if (statut !== l.statut) sansPapier.push(resume(l));
    parStatut[statut] = (parStatut[statut] || 0) + 1;
    // point 3 (07/12) : « sans facture » par une règle des réglages pas encore validée par la personne = jamais vert
    if (l.regleAValider) reglesAValider.push({ ...resume(l), raison: l.raison, regle: l.regleAValider });
    if (statut === A_CONFIRMER) { aConfirmer.push(resume(l)); continue; }
    if (statut === A_VERIFIER_CONTROLE) { aVerifierControle.push(resume(l)); continue; }
    if (statut !== 'à justifier') continue;
    // point 3 (07/12) : papier annuel qui sort l'année suivante (attestation de cotisations) : attendu jusqu'à sa date, puis en retard
    if (/^\d{4}-\d\d-\d\d$/.test(String(l.attenduLe || '')) && maintenant <= Date.parse(l.attenduLe + 'T23:59:59Z')) { attendus.push({ ...resume(l), attenduLe: l.attenduLe }); continue; }
    const t = Date.parse(String(l.attenduLe || l.date || '') + 'T12:00:00Z');
    if (Number.isNaN(t) || (maintenant - t) / JOUR > (l.attenduLe ? 0.5 : DELAI_JUSTIFIER + 0.5)) enRetard.push(resume(l));
  }
  const base = { total, parStatut, enRetard, sansStatut, sansPapier, ...(aConfirmer.length ? { aConfirmer } : {}), ...(aVerifierControle.length ? { aVerifierControle } : {}), ...(reglesAValider.length ? { reglesAValider } : {}), ...(attendus.length ? { attendus } : {}) };
  if (attendue) {
    const annee = an != null ? Number(an) : Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric' }).format(new Date(maintenant)));
    const manquants = comptesManquants({ couverture: couverture || couvertureDesLignes(lignes), comptes, an: annee, maintenant });
    const moisManquants = [...new Set(manquants.flatMap((x) => x.mois))].sort();
    const nl = (nonLus || []).filter(Boolean), ouv = alertesOuverture(releves, comptes); // M5
    // 3e relecture (faible 4) : export cumulé gardé jusqu'à sa date d'export, mais sans opération ni solde de fin pour le prouver
    const fin = (releves || []).filter((r) => r && r.alerteFin).map((r) => ({ compte: r.compte, nom: r.nom, texte: `${r.compte} : ${r.alerteFin} (${r.nom})` }));
    if (manquants.length || nl.length || ouv.length || fin.length) {
      // dit une seule fois par compte (une année entière sans relevé = une phrase, jamais 12 rouges)
      // 07/12 (F1) : mois en partie couvert : « relevé lu du 20 au 31/07/2026, manque du 06 au 19/07/2026 »
      const fr = (/** @type {string} */ d) => d.split('-').reverse().join('/');
      const dire = (x) => {
        const p = x.partiels || {}, pleins = x.mois.filter((m) => !p[m]);
        const morceau = (/** @type {string[]} */ [a, b]) => (a === b ? `le ${fr(a)}` : `du ${a.slice(8)} au ${fr(b)}`);
        const morceaux = [...(pleins.length ? [pleins.length === 12 ? `aucun relevé lu pour ${annee}` : `aucun relevé lu pour ${plages(pleins)}`] : []), ...Object.values(p).map((/** @type {any} */ x) => `relevé lu ${x.lu.map(morceau).join(', ')}, manque ${x.manque.map(morceau).join(', ')}`)];
        return `${x.compte || 'banque'} : ${morceaux.join(' ; ')}`;
      };
      const raison = [...ouv.map((x) => x.texte), ...fin.map((x) => x.texte), ...manquants.map(dire), ...nl.map((r) => `relevé non lu : ${[r.compte, r.nom].filter(Boolean).join(' ')}${r.raison ? ` (${r.raison})` : ''}`)].join(' ; ');
      return { ...base, moisManquants, comptesManquants: manquants, nonLus: nl, ...(ouv.length ? { alertesOuverture: ouv } : {}), ...(fin.length ? { alertesFin: fin } : {}), etat: 'contrôle impossible', raison, bloquant: true };
    }
    return { ...base, moisManquants: [], comptesManquants: [], ...(enRetard.length || sansStatut.length || aConfirmer.length || aVerifierControle.length || reglesAValider.length ? { etat: 'bloquant', bloquant: true } : { etat: 'ok', bloquant: false }) };
  }
  const bloquant = enRetard.length > 0 || sansStatut.length > 0 || aConfirmer.length > 0 || aVerifierControle.length > 0 || reglesAValider.length > 0;
  return { ...base, etat: bloquant ? 'bloquant' : 'ok', bloquant };
}

/** Résumé pur d'un pointage (V3) : débits « à justifier » (un « justifié » sans papier y est, statutJuge) et compteurs par mois,
 *  égaux à parStatut de jugerBanque. bienDe : bien LMNP d'un libellé (api/_lmnp.js). @param {any[]} lignes @param {(t: string) => any} [bienDe] */
export function resumeDuPointage(lignes, bienDe = () => null) {
  const aJustifier = (lignes || []).filter((l) => l && l.sens !== 'credit' && statutJuge(l) === 'à justifier').map((l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, bien: bienDe(`${l.compte} ${l.libelle}`), ...(l.question ? { question: l.question, ...(l.candidat ? { candidat: l.candidat } : {}) } : {}) }));
  // 03/12 : preuve du pointage, mois par mois (chaque case « ok » des dépenses renvoie à ces comptes, jamais à rien)
  const parMois = {};
  for (const l of lignes || []) {
    const m = String((l && l.date) || '').slice(0, 7);
    if (!/^\d{4}-\d\d$/.test(m) || l.sens === 'credit') continue;
    const x = parMois[m] || (parMois[m] = { lignes: 0, justifiees: 0, decidees: 0, sans_facture: 0, a_justifier: 0 });
    x.lignes++;
    const st = statutJuge(l); // V3 : « justifié » sans papier compté à justifier, comme jugerBanque
    if (st === 'justifié') x.justifiees++; else if (st === 'décidé') x.decidees++; else if (st === 'sans facture') x.sans_facture++; else if (st === 'à justifier') x.a_justifier++;
  }
  return { aJustifier, parMois };
}
