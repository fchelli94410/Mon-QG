// Lot C2-SCI-A (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-sci-A.md) : comptes annuels d'une SCI dont
// l'entité est associée (plaquette du cabinet de la SCI, texte pdftotext -layout), lus par programme, sans aucune écriture :
//   exercice clos imprimé (toutes les occurrences identiques) ;
//   résultat N et N-1 « exprimé en centimes » (exactement deux montants, N-1 négatif entre parenthèses), colonnes datées
//   31/12/N et 31/12/N-1 sur 12 mois chacune ;
//   régime : déclaration 2072 (« sociétés immobilières non soumises à l'impôt sur les sociétés ») imprimée = SCI à l'IR ;
//   n° SIRET imprimé de la SCI = SIREN attendu (réglage) ;
//   parts : SOC19 = SOC22, SOC20 / SOC21 vides ; un seul bloc 2072-AN2 au SIREN de l'entité, ligne 15 = parts détenues,
//   lignes 13, 14, 17, 18, 20, 21 vides (aucune entrée, sortie, acquisition, cession, nue-propriété ni usufruit) ;
//   affectation du résultat N-1 pendant N (« affectation_lue ») : détail du passif, bloc « TOTAL I - Capitaux propres » sans
//   report à nouveau ni réserve, et TOTAL I − résultat = capital, en N comme en N-1 (euros imprimés, gardés dans le fait), résultat N-1 imprimé en
//   euros = arrondi du résultat N-1 en centimes. Sinon affectation_lue = false avec la raison (jamais un « prouvé »).
// Une valeur absente, illisible ou imprimée deux fois différemment = refus avec la raison, jamais devinée. Fonction pure,
// aucune donnée réelle ici (SIREN et noms en config/journal-entites.json › pieces.<E>.sci).

const MONTANT_C = /\(?-?\d{1,3}(?:[ \u00a0]\d{3})*,\d{2}\)?/g;
/** « (1 234,56) » ou « -1 234,56 » → centimes entiers signés */ // inventé
const centimes = (/** @type {string} */ s) => { const neg = /^\(|^-/.test(s); const n = Number(s.replace(/[^\d]/g, '')); return neg ? -n : n; };
/** « (1 234) » → euros entiers signés ; null si illisible */
const euros = (/** @type {string | undefined} */ s) => { if (!s || !/^\(?-?\d{1,3}(?:[ \u00a0]\d{3})*\)?$/.test(s.trim())) return null; const t = s.trim(); const n = Number(t.replace(/[^\d]/g, '')); return /^\(|^-/.test(t) ? -n : n; };
/** arrondi à l'euro, demi-euro éloigné de zéro des deux côtés */
export const arrondiEuro = (/** @type {number} */ c) => Math.sign(c) * Math.round(Math.abs(c) / 100);
/** colonnes d'une ligne de détail séparées par deux espaces ou plus */
const colonnes = (/** @type {string} */ l) => l.trim().split(/\s{2,}/);
const entier = (/** @type {string} */ s) => { const t = String(s).replace(/[\s\u00a0]/g, ''); return /^\d+$/.test(t) ? Number(t) : null; };

/** lignes permises dans la zone 13 → 21 du bloc d'un associé (valeur permise seulement en 15 et pour le nominal) */
const ZONE = [
  /^13\s+Date d'entrée$/, /^14\s+Date de sortie$/, /^Nombre de parts détenues en pleine$/,
  /^15\s+propriété dans la société immobilière au titre\s+(\d{1,3}(?: \d{3})*)$/, /^de l'exercice clos$/, /^16\s+Montant nominal des parts au$/,
  /^au titre de l'exercice clos\s+\d{1,3}(?: \d{3})*,\d{2}$/, /^17\s+Acquisition de parts de la société$/, /^immobilière au titre de l'exercice clos$/,
  /^Cession de parts de la société$/, /^18\s+immobilière au titre de l'exercice clos$/, /^19\s+Immeuble\(s\) dont l'associé$/,
  /^à la jouissance gratuite$/, /^20\s+Nbr de parts détenus en nue-propriété$/, /^21\s+Nbr de parts détenus en usufruit$/
];

/**
 * Lot chelsyC2-isb (22/12/2026) : résultat fiscal de l'associé imprimé dans son bloc 2072-AN2 (ligne 28 « Résultat fiscal de
 * l'associé », euros entiers signés), seulement si la ligne 4 « Catégorie fiscale du résultat » vaut exactement « Impôt sur les
 * sociétés » (part déterminée selon les règles de l'IS, CGI art. 238 bis K-I). Une seule ligne 28 et une seule ligne 4 ; sinon null + raison.
 * @param {string[]} bloc @returns {{ euros: number | null, raison: string | null }}
 */
export function rfAssocie(bloc) {
  const b = bloc.map((l) => l.trim());
  const cat = b.filter((l) => /^4\s+Catégorie fiscale du résultat\b/.test(l));
  const l28 = b.filter((l) => /^28\s+Résultat fiscal de l'associé /.test(l));
  if (cat.length !== 1) return { euros: null, raison: cat.length ? 'catégorie fiscale imprimée plusieurs fois' : 'catégorie fiscale du résultat non imprimée' };
  if (!/^4\s+Catégorie fiscale du résultat\s+Impôt sur les sociétés$/.test(cat[0])) return { euros: null, raison: 'catégorie fiscale du résultat autre que l\'impôt sur les sociétés' };
  if (l28.length !== 1) return { euros: null, raison: l28.length ? 'ligne 28 imprimée plusieurs fois' : 'ligne 28 (résultat fiscal de l\'associé) non imprimée' };
  const m = /\)\s+(\(?-?\d{1,3}(?: \d{3})*\)?)$/.exec(l28[0]);
  const v = m ? euros(m[1]) : null;
  if (v === null) return { euros: null, raison: 'ligne 28 : montant illisible' };
  return { euros: v, raison: null };
}

/**
 * @param {string} texte @param {{ an: number, siren_entite: string, siren_sci: string }} o
 * @returns {{ exercice: string | null, resultat_n: number | null, resultat_n1: number | null, ir: boolean, parts: number | null, parts_total: number | null,
 *   affectation_lue: boolean, raison_affectation: string | null, capitaux: { capitaux_n: number, capitaux_n1: number, capital_n: number, capital_n1: number, resultat_detail_n: number, resultat_detail_n1: number } | null,
 *   rf_associe: number | null, raison_rf: string | null, refus: string[] }}
 */
export function lireComptesSci(texte, o) {
  const refus = [], L = String(texte).split(/\r?\n/), an = o.an;
  const out = { exercice: /** @type {string | null} */ (null), resultat_n: /** @type {number | null} */ (null), resultat_n1: /** @type {number | null} */ (null), ir: false,
    parts: /** @type {number | null} */ (null), parts_total: /** @type {number | null} */ (null), affectation_lue: false, raison_affectation: /** @type {string | null} */ (null),
    capitaux: /** @type {{ capitaux_n: number, capitaux_n1: number, capital_n: number, capital_n1: number, resultat_detail_n: number, resultat_detail_n1: number } | null} */ (null),
    rf_associe: /** @type {number | null} */ (null), raison_rf: /** @type {string | null} */ ('bloc de l\'associé non lu'), refus };
  // exercice clos : toutes les occurrences identiques, = 31/12 de l'exercice
  const ex = [...String(texte).matchAll(/Exercice clos le\s*:\s*(\d\d)\/(\d\d)\/(\d{4})/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}`);
  if (!ex.length) refus.push('date de clôture non imprimée');
  else if (new Set(ex).size > 1) refus.push('dates de clôture différentes');
  else if (ex[0] !== `${an}-12-31`) refus.push('comptes d\'un autre exercice');
  else out.exercice = ex[0];
  // résultat N et N-1 en centimes
  const rl = L.map((l, i) => ({ l, i })).filter((x) => /Résultat de l'exercice exprimé en centimes/.test(x.l));
  const vals = rl.map((x) => (x.l.split('centimes')[1].match(MONTANT_C) || []));
  if (!rl.length) refus.push('résultat en centimes non imprimé');
  else if (vals.some((v) => v.length !== 2)) refus.push('résultat en centimes : deux montants attendus (N et N-1)');
  else if (new Set(vals.map((v) => v.join('|'))).size > 1) refus.push('résultat en centimes imprimé deux fois différemment');
  else {
    // colonnes datées N et N-1 : dernière ligne « Etat exprimé en euros » avant la 1re occurrence
    const avant = L.slice(0, rl[0].i).reverse().find((l) => /Etat exprimé en/.test(l) && /\d\d\/\d\d\/\d{4}/.test(l));
    const d = avant ? [...avant.matchAll(/(\d\d)\/(\d\d)\/(\d{4})/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}`) : [];
    if (d.length !== 2 || d[0] !== `${an}-12-31` || d[1] !== `${an - 1}-12-31`) refus.push('colonnes du résultat non datées 31/12/N et 31/12/N-1');
    else { out.resultat_n = centimes(vals[0][0]); out.resultat_n1 = centimes(vals[0][1]); }
  }
  // durée des exercices : en-tête du détail « 01/01/N 12 01/01/N-1 12 »
  if (!L.some((l) => new RegExp(`01/01/${an}\\s+12\\s+01/01/${an - 1}\\s+12\\b`).test(l))) refus.push('exercices N et N-1 de 12 mois non imprimés');
  // régime et identité de la SCI
  out.ir = /DECLARATION DES SOCIETES IMMOBILIERES NON SOUMISES A\b/.test(String(texte));
  const sirets = [...String(texte).matchAll(/N° SIRET\s+(\d{9})\b/g)].map((m) => m[1]);
  if (!sirets.length) refus.push('n° SIRET de la SCI non imprimé');
  else if (sirets.some((s) => s !== o.siren_sci)) refus.push('n° SIRET imprimé différent de la SCI attendue');
  // parts totales
  const soc = (/** @type {string} */ k) => L.filter((l) => new RegExp(`^\\s*${k}\\b`).test(l));
  const tot = (/** @type {string} */ k) => { const v = soc(k).map((l) => { const m = /déclaré\s+(\d{1,3}(?: \d{3})*)\s*$/.exec(l); return m ? entier(m[1]) : null; }); return v.length === 1 ? v[0] : null; };
  const t19 = tot('SOC19'), t22 = tot('SOC22');
  const mouvTotal = ['SOC20', 'SOC21'].some((k) => { const v = soc(k); return v.length !== 1 || !/Nombre de parts en (plus|moins)\s*:\s*$/.test(v[0]); });
  if (t19 === null || t22 === null) refus.push('nombre total de parts (SOC19 / SOC22) illisible');
  else if (t19 !== t22 || mouvTotal) refus.push('mouvement du nombre total de parts dans l\'exercice');
  else out.parts_total = t22;
  // bloc 2072-AN2 de l'entité
  const debuts = L.map((l, i) => (/ASSOCIE n°\s*\d+/.test(l) ? i : -1)).filter((i) => i >= 0);
  const blocs = debuts.map((d, k) => L.slice(d, k + 1 < debuts.length ? debuts[k + 1] : L.length));
  // SIREN lu seulement dans l'en-tête du bloc (ligne 3, avant la ligne 13) : un SIREN cité plus bas (usufruitier…) ne compte pas
  const entete = (/** @type {string[]} */ b) => { const f13 = b.findIndex((l) => /^\s*13\s+Date d'entrée/.test(l)); return f13 < 0 ? b : b.slice(0, f13); };
  const siens = blocs.filter((b) => entete(b).some((l) => new RegExp(`^3\\s+N° SIREN\\s+${o.siren_entite}$`).test(l.trim())));
  if (siens.length !== 1) refus.push(siens.length ? 'plusieurs blocs d\'associé pour l\'entité' : 'entité absente des associés (2072-AN2)');
  else {
    const rf = rfAssocie(siens[0]); out.rf_associe = rf.euros; out.raison_rf = rf.raison;
    const b = siens[0].map((l) => l.trim()), d = b.findIndex((l) => /^13\s+Date d'entrée/.test(l)), f = b.findIndex((l) => /^21\s+Nbr de parts détenus en usufruit/.test(l));
    if (d < 0 || f < d) refus.push('lignes 13 à 21 du bloc de l\'associé illisibles');
    else {
      let parts = null, ok = true;
      for (const l of b.slice(d, f + 1)) {
        if (!l) continue;
        const z = ZONE.find((r) => r.test(l));
        if (!z) { ok = false; break; }
        const m = /^15\s+.*?\s(\d{1,3}(?: \d{3})*)$/.exec(l);
        if (z === ZONE[3] && m) parts = entier(m[1]);
      }
      if (!ok) refus.push('entrée, sortie, acquisition, cession ou démembrement de parts imprimé pour l\'entité');
      else if (!parts) refus.push('parts détenues par l\'entité illisibles');
      else out.parts = parts;
    }
  }
  if (out.parts !== null && out.parts_total !== null && out.parts > out.parts_total) { refus.push('parts de l\'entité supérieures au total'); out.parts = null; }
  // affectation du résultat N-1 pendant N : capitaux propres du détail du passif
  const t1 = L.findIndex((l) => /^TOTAL I - Capitaux propres\b/.test(l.trim()));
  const t2 = t1 < 0 ? -1 : L.findIndex((l, i) => i > t1 && /^TOTAL II\b/.test(l.trim()));
  const raison = (/** @type {string} */ r) => { out.raison_affectation = r; };
  if (t1 < 0 || t2 < 0) raison('capitaux propres du détail du passif non lus');
  else {
    const bloc = L.slice(t1 + 1, t2).filter((l) => l.trim());
    const c = (/** @type {string} */ l) => colonnes(l), ti = c(L[t1]);
    const cap = bloc.find((l) => /^Capital\b/.test(l.trim().replace(/\s+/g, ' ').replace(/^Capital S ocial/, 'Capital Social')));
    const res = bloc.find((l) => /^Résultat de l'exercice\b/.test(l.trim()));
    if (bloc.some((l) => /report|r[ée]serve/i.test(l))) raison('report à nouveau ou réserve dans les capitaux propres');
    else if (!cap || !res) raison('capital ou résultat du détail du passif non lu');
    else {
      const [tN, tN1] = [euros(ti[1]), euros(ti[3])], [kN, kN1] = [euros(c(cap)[1]), euros(c(cap)[3])], [rN, rN1] = [euros(c(res)[1]), euros(c(res)[3])];
      const autres = bloc.filter((l) => l !== cap && l !== res && !/^CAPIT\s*AL$/i.test(colonnes(l)[0])); // ligne de détail du capital (même montant que le capital)
      if ([tN, tN1, kN, kN1, rN, rN1].some((x) => x === null)) raison('capitaux propres illisibles');
      else if (autres.length) raison('autre ligne dans les capitaux propres');
      else if (out.resultat_n === null || out.resultat_n1 === null || rN !== arrondiEuro(out.resultat_n) || rN1 !== arrondiEuro(out.resultat_n1)) raison('résultat du détail différent du résultat en centimes');
      else if (/** @type {number} */ (tN) - /** @type {number} */ (rN) !== kN || /** @type {number} */ (tN1) - /** @type {number} */ (rN1) !== kN1 || kN !== kN1) raison('capitaux propres ≠ capital + résultat');
      else out.affectation_lue = true;
      if (![tN, tN1, kN, kN1, rN, rN1].some((x) => x === null)) out.capitaux = { capitaux_n: /** @type {number} */ (tN), capitaux_n1: /** @type {number} */ (tN1), capital_n: /** @type {number} */ (kN), capital_n1: /** @type {number} */ (kN1), resultat_detail_n: /** @type {number} */ (rN), resultat_detail_n1: /** @type {number} */ (rN1) };
    }
  }
  return out;
}
