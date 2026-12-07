// La banque juge (05/12/2026, lot 1 de l'étape 6, exigence COL5 ; docs/SPECIFICATIONS-COMPTA.md).
// Chaque débit des relevés pointés (robot lmnp-pointage : comptes LMNP, perso et sociétés) doit avoir un statut :
// justifié (papier trouvé), décidé (Franck a dit ce que c'est), sans facture (règle connue) ou à justifier.
// Un « à justifier » de plus de 45 jours, un débit sans statut connu ou à date illisible bloque la feuille de contrôle.
// Règle pure, sans réseau (tests/banque-juge.test.js).

export const DELAI_JUSTIFIER = 45;
export const STATUTS_BANQUE = new Set(['justifié', 'décidé', 'sans facture', 'à justifier']);

const JOUR = 86400000;
const resume = (l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, statut: l.statut });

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

/** Couverture des relevés lus par le robot (pointage › releves : { compte, mois?, du?, au?, ok }) ; un relevé non lu n'en donne aucune. @param {any[]|null|undefined} releves */
// le mois du nom ET les mois de ses lignes (un relevé « 2026-06 » qui reprend avril à juin couvre les 3 mois)
export const couvertureDesReleves = (releves) => (releves || []).filter((r) => r && r.ok !== false).flatMap((r) => [...(r.mois ? [{ compte: r.compte, du: `${r.mois}-01`, au: `${r.mois}-28` }] : []), ...(r.du && r.au ? [{ compte: r.compte, du: r.du, au: r.au }] : [])]);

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
 * @param {{ couverture: { compte?: string, du?: string, au?: string }[], comptes?: any[]|null, an: number, maintenant: number }} o
 * @returns {{ compte: string, mois: string[] }[]}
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
    const mois = attendus.filter((m) => m >= debut && m <= fin && !cov.has(m));
    if (mois.length) out.push({ compte: String(c.compte || ''), mois });
  }
  return out;
}

// lignes : lignes du pointage ; maintenant : instant de référence (ms). Les crédits (sens 'credit') ne sont pas jugés.
// attendue : la banque DOIT avoir des relevés : un mois attendu (moisAttendus) sans relevé lu pour un compte attendu
// (comptesManquants, compte par compte) = « contrôle impossible », jamais vert, avec le nom du compte ; un relevé que le robot
// n'a pas pu télécharger ou lire (nonLus) aussi. couverture : relevés lus ({ compte, du, au }) ; absente = déduite des lignes.
/** @param {any[]|null|undefined} lignes @param {number} [maintenant] @param {{ attendue?: boolean, an?: number|string|null, couverture?: { compte?: string, du?: string, au?: string }[]|null, comptes?: any[]|null, nonLus?: { compte?: string, nom?: string, raison?: string }[] }} [o] */
export function jugerBanque(lignes, maintenant = Date.now(), { attendue = false, an = null, couverture = null, comptes = null, nonLus = [] } = {}) {
  const parStatut = { 'justifié': 0, 'décidé': 0, 'sans facture': 0, 'à justifier': 0 };
  const enRetard = [], sansStatut = [], sansPapier = [];
  let total = 0;
  for (const l of lignes || []) {
    if (!l || l.sens === 'credit') continue;
    total++;
    if (!STATUTS_BANQUE.has(l.statut)) { sansStatut.push(resume(l)); continue; }
    const statut = statutJuge(l);
    if (statut !== l.statut) sansPapier.push(resume(l));
    parStatut[statut]++;
    if (statut !== 'à justifier') continue;
    const t = Date.parse(String(l.date || '') + 'T12:00:00Z');
    if (Number.isNaN(t) || (maintenant - t) / JOUR > DELAI_JUSTIFIER + 0.5) enRetard.push(resume(l));
  }
  const base = { total, parStatut, enRetard, sansStatut, sansPapier };
  if (attendue) {
    const annee = an != null ? Number(an) : Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric' }).format(new Date(maintenant)));
    const manquants = comptesManquants({ couverture: couverture || couvertureDesLignes(lignes), comptes, an: annee, maintenant });
    const moisManquants = [...new Set(manquants.flatMap((x) => x.mois))].sort();
    const nl = (nonLus || []).filter(Boolean);
    if (manquants.length || nl.length) {
      // dit une seule fois par compte (une année entière sans relevé = une phrase, jamais 12 rouges)
      const dire = (x) => `${x.compte || 'banque'} : ${x.mois.length === 12 ? `aucun relevé lu pour ${annee}` : `aucun relevé lu pour ${plages(x.mois)}`}`;
      const raison = [...manquants.map(dire), ...nl.map((r) => `relevé non lu : ${[r.compte, r.nom].filter(Boolean).join(' ')}${r.raison ? ` (${r.raison})` : ''}`)].join(' ; ');
      return { ...base, moisManquants, comptesManquants: manquants, nonLus: nl, etat: 'contrôle impossible', raison, bloquant: true };
    }
    return { ...base, moisManquants: [], comptesManquants: [], ...(enRetard.length || sansStatut.length ? { etat: 'bloquant', bloquant: true } : { etat: 'ok', bloquant: false }) };
  }
  const bloquant = enRetard.length > 0 || sansStatut.length > 0;
  return { ...base, etat: bloquant ? 'bloquant' : 'ok', bloquant };
}
