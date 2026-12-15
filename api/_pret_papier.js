/**
 * D78 (09/12/2026) : papiers de prêt de la banque lus par l'appli, pour tout utilisateur et toute année.
 * Une lettre de pause (« Date d'échéance / Nombre d'échéances / Montant »), un tableau d'amortissement après report
 * (une ligne par échéance) ou un tableau rectificatif après modification (« modifiées le JJ/MM/AAAA », 1re échéance plus tard)
 * disent, mois par mois, ce que la banque prélève. Mois à 0 € = suspendu (rien n'est attendu sur le relevé).
 * Rien n'est deviné : un papier sans numéro de prêt lisible ou sans échéance lisible = null (non utilisé).
 * Calcul pur, centimes entiers ; la lecture des PDF (texte seulement, sans OCR) est faite par papiersPretLus.
 */
const MONTANT = String.raw`\d{1,3}(?:[   ]\d{3})*[.,]\d{2}`;
const centimes = (/** @type {string} */ s) => Math.round(Number(String(s).replace(/[   ]/g, '').replace(',', '.')) * 100);
const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
const moisPlus = (/** @type {string} */ m, /** @type {number} */ k) => { const [a, b] = m.split('-').map(Number); const t = a * 12 + (b - 1) + k; return `${Math.floor(t / 12)}-${p2((t % 12) + 1)}`; };

/** Numéro de prêt comparable : sans espaces, sans zéros de tête, en majuscules. @param {any} n */
export const numeroPret = (n) => String(n == null ? '' : n).replace(/\s+/g, '').toUpperCase().replace(/^0+/, '');
/** @param {any} a @param {any} b */
export const memePret = (a, b) => !!numeroPret(a) && numeroPret(a) === numeroPret(b);

/**
 * @param {string} texte texte du papier (PDF à texte)
 * D270 : capital = capital restant dû après l'échéance (colonne du tableau), differe = intérêts différés ou franchise restant dus, quand le tableau les porte.
 * @returns {null | {numero: string, modifie: string|null, echeances: {mois: string, jour?: number, centimes: number, interets: number|null, assurance: number|null, capital?: number, differe?: number, horsAssurance?: boolean}[], suspendus: string[]}}
 */
export function lirePapierPret(texte) {
  const t = String(texte || '');
  const num = /N°\s*(?:DU\s+)?PR[EÊ]T\s*:\s*([A-Z0-9]+)/i.exec(t) || /(?:Num[ée]ro de dossier|Dossier)\s*:\s*([A-Z0-9]+)/i.exec(t);
  if (!num) return null;
  const lignes = t.split(/\r?\n/).map((l) => l.trim());
  /** @type {Map<string, {mois: string, jour?: number, centimes: number, interets: number|null, assurance: number|null, capital?: number, differe?: number, horsAssurance?: boolean}>} */
  const ech = new Map();
  const ajoute = (/** @type {any} */ e) => { if (!ech.has(e.mois)) ech.set(e.mois, e); };
  const colonnesInterets = /Int[ée]r[êe]ts de\s+l['’][ée]ch[ée]ance/i.test(t);
  const colonnesMontant = /AMORT\.\s+INTERETS\s+ASSURANCE\s+FRAIS\s+MONTANT/i.test(t);
  const ligneTableau = new RegExp(String.raw`^(\d{1,3})\s+(\d{2})\/(\d{2})\/(\d{4})\s+((?:${MONTANT}\s+){5,}${MONTANT})`);
  const lettre = new RegExp(String.raw`^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{1,3})\s+(${MONTANT})$`);
  for (const l of lignes) {
    let m;
    if ((colonnesInterets || colonnesMontant) && (m = ligneTableau.exec(l))) {
      const v = (m[5].match(new RegExp(MONTANT, 'g')) || []).map(centimes);
      const mois = `${m[4]}-${m[3]}`;
      // tableau « AMORT. INTERETS ASSURANCE FRAIS MONTANT » : amortissement, intérêts, assurance, frais, montant de l'échéance
      // D270 : puis « CAPITAL RESTANT DU », « TOTAL DES INTERETS » (différés), « TOTAL RESTANT » (LCL) ; D260 : jour de l'échéance (intérêts courus au 31/12)
      if (colonnesMontant && !colonnesInterets) ajoute({ mois, jour: Number(m[2]), centimes: v[4], interets: v[1], assurance: v[2], ...(v.length >= 8 ? { capital: v[5], differe: v[6] } : {}) });
      // tableau « Intérêts de l'échéance » : capital amorti, franchise amortie, intérêts à percevoir, intérêts de l'échéance, assurance, commission
      // D270 : puis « Restant à amortir » : capital restant dû, franchise restant due (BRED)
      else if (colonnesInterets && v.length >= 6) ajoute({ mois, jour: Number(m[2]), centimes: v[0] + v[1] + v[3] + v[4] + v[5], interets: v[3], assurance: v[4], ...(v.length >= 8 && /Capital\s+restant\s+d[ûu]/i.test(t) ? { capital: v[6], differe: v[7] } : {}) });
    } else if ((m = lettre.exec(l))) {
      // lettre de pause : N échéances mensuelles à partir de la date, montant « en capital et intérêts » (hors assurance)
      const n = Number(m[4]), c = centimes(m[5]), debut = `${m[3]}-${m[2]}`;
      if (!(n >= 1)) continue;
      for (let k = 0; k < Math.min(n, 24); k++) ajoute({ mois: moisPlus(debut, k), ...(k === 0 ? { jour: Number(m[1]) } : {}), centimes: c, interets: null, assurance: null, horsAssurance: /hors assurance/i.test(t) || undefined });
    }
  }
  if (!ech.size) return null;
  const echeances = [...ech.values()].sort((a, b) => a.mois.localeCompare(b.mois));
  const suspendus = new Set(echeances.filter((e) => e.centimes === 0).map((e) => e.mois));
  const md = /modifi[ée]e?s?\s+le\s+(\d{2})\/(\d{2})\/(\d{4})/i.exec(t);
  const modifie = md ? `${md[3]}-${md[2]}` : null;
  // tableau rectificatif : aucun prélèvement entre le mois qui suit la modification et la 1re échéance du nouveau tableau.
  // D82 : si le tableau porte sa propre date (« Tableau d'amortissement : JJ/MM/AAAA ») avant la modification, le nouveau tableau
  // part de cette date (dernière échéance avant la pause, franchise reprise ensuite) : la pause commence le mois suivant.
  const td = /Tableau d['’]amortissement\s*:\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(t);
  const depart = td && modifie && `${td[3]}-${td[2]}` < modifie ? `${td[3]}-${td[2]}` : modifie;
  if (depart) for (let m = moisPlus(depart, 1); m < echeances[0].mois; m = moisPlus(m, 1)) suspendus.add(m);
  return { numero: num[1].toUpperCase(), modifie, echeances, suspendus: [...suspendus].sort() };
}

/**
 * Mois suspendus d'un prêt, d'après tous ses papiers lus (même numéro), avec le papier en source.
 * @param {any[]|null|undefined} papiers [{fichier, numero, suspendus}] @param {any} numero
 * @returns {{mois: string, source: string}[]}
 */
export function suspendusDe(papiers, numero) {
  const vus = new Map();
  for (const p of Array.isArray(papiers) ? papiers : []) {
    if (!p || !memePret(p.numero, numero) || !Array.isArray(p.suspendus)) continue;
    for (const m of p.suspendus) if (/^\d{4}-\d{2}$/.test(String(m)) && !vus.has(m)) vus.set(m, String(p.fichier || 'papier de la banque'));
  }
  return [...vus].sort((a, b) => a[0].localeCompare(b[0])).map(([mois, source]) => ({ mois, source }));
}

/** Date d'un papier tirée du début de son nom (« AAAA-MM-JJ - … » ou « AAAA-MM - … »), sinon '' (le plus ancien). @param {string} chemin */
const datePapier = (chemin) => { const m = /(?:^|\/)(\d{4}-\d{2}(?:-\d{2})?)[ _-][^/]*$/.exec(String(chemin || '')); return m ? m[1] : ''; };
/** Date d'un papier lu : la plus tardive entre le nom du fichier et la date de modification lue dans le papier. @param {any} p */
const dateDe = (p) => { const a = datePapier(p.fichier), b = p.modifie ? String(p.modifie) : ''; return a > b ? a : b; };

/**
 * D84 (règle d'expert-comptable, Franck 09/12 11 h) : intérêts d'emprunt d'une année = somme de la colonne « intérêts » du tableau
 * d'amortissement de la banque à jour, report et pause compris. Pour chaque mois, l'échéance vient du papier le plus récent (date
 * en tête du nom du fichier) qui contient ce mois ; un mois suspendu (papier) compte 0 ; un mois sans échéance lue = manquant.
 * Rien n'est supposé : s'il manque un mois, complet = false et la liste des mois manquants est rendue.
 * @param {any[]|null|undefined} papiers [{fichier, numero, suspendus, echeances[{mois, interets}]}] @param {any} numero @param {number} an
 * @param {{debut?: string|null, fin?: string|null, jusqua?: string|null}} [o] mois de début et de fin du prêt (config), hors desquels rien n'est attendu
 * jusqua : dernier mois connu d'une année ouverte (les mois à venir ne sont pas comptés)
 * @returns {{centimes: number, complet: boolean, manquants: string[], sources: string[], lus: number}}
 */
export function interetsAnnee(papiers, numero, an, { debut = null, fin = null, jusqua = null } = {}) {
  const P = (Array.isArray(papiers) ? papiers : []).filter((p) => p && memePret(p.numero, numero))
    .sort((a, b) => dateDe(b).localeCompare(dateDe(a)));
  let centimes = 0; const manquants = [], sources = new Set();
  for (let m = 1; m <= 12; m++) {
    const k = `${an}-${String(m).padStart(2, '0')}`;
    if ((debut && k < debut) || (fin && k > fin) || (jusqua && k > jusqua)) continue;
    let pris = false;
    // du papier le plus récent au plus ancien : le 1er qui parle du mois décide (échéance, ou pause qui passe avant l'ancien tableau)
    for (const p of P) {
      const e = (p.echeances || []).find((x) => x && x.mois === k);
      if (e) {
        if (Number.isInteger(e.interets)) { centimes += e.interets; sources.add(String(p.fichier || 'papier de la banque')); pris = true; }
        break; // échéance lue sans colonne intérêts : manquant, jamais un 0 supposé
      }
      if (Array.isArray(p.suspendus) && p.suspendus.includes(k)) { sources.add(String(p.fichier || 'papier de la banque')); pris = true; break; }
    }
    if (!pris) manquants.push(k);
  }
  return { centimes, complet: !manquants.length, manquants, sources: [...sources], lus: P.length };
}

/** Nom d'un papier de prêt de la banque (tableau, avenant, pause, report, échéancier de prêt). @param {string} nom */
export const estPapierPret = (nom) => /\.pdf$/i.test(String(nom || '')) && /pr[eê]t|emprunt/i.test(String(nom)) && /tableau|amortissement|avenant|pause|report|modif|rectif|[ée]ch[ée]ancier/i.test(String(nom));

/**
 * Lit les papiers de prêt d'une liste de fichiers (texte des PDF, 3 à la fois, budget de temps) ; papier daté hors de an-1..an+1
 * ignoré. Un papier illisible ou sans échéance n'est pas gardé (son nom va dans nonLus).
 * @param {any[]} fichiers @param {(f: any) => string} chemin @param {(f: any) => Promise<any>} lire
 * @param {{an: number, annee: (f: any) => number, budget: number, max?: number}} o
 */
export async function papiersPretLus(fichiers, chemin, lire, { an, annee, budget, max = 20 }) {
  const cibles = (fichiers || []).filter((f) => f && estPapierPret(f.nom) && annee(f) <= an + 1) // D84 : un tableau plus ancien couvre encore l'année
    .sort((a, b) => annee(b) - annee(a)).slice(0, max);
  const lus = [], nonLus = [];
  let fini = false, suivant = 0;
  const ouvrier = async () => {
    while (!fini && suivant < cibles.length) {
      const f = cibles[suivant++];
      try {
        const x = await lire(f);
        if (fini) return;
        const p = lirePapierPret(String((x && (x.texte_complet || x.texte)) || ''));
        if (p) lus.push({ fichier: chemin(f), numero: p.numero, modifie: p.modifie, suspendus: p.suspendus, echeances: p.echeances.filter((e) => e.mois >= `${an - 1}-01` && e.mois <= `${an + 1}-12`) });
        else nonLus.push(chemin(f));
      } catch { nonLus.push(chemin(f)); }
    }
  };
  let minuterie;
  await Promise.race([Promise.all(Array.from({ length: Math.min(3, cibles.length) }, ouvrier)), new Promise((r) => { minuterie = setTimeout(r, budget); })]);
  clearTimeout(minuterie);
  fini = true;
  const faits = new Set([...lus.map((p) => p.fichier), ...nonLus]);
  return { papiers: lus, nonLus: [...nonLus, ...cibles.map(chemin).filter((c) => !faits.has(c))] };
}

/** Papiers de prêt reçus du robot : seuls les champs connus, mois au format AAAA-MM (30 papiers, 60 échéances chacun au plus). @param {any[]} l */
export function papiersPretValides(l) {
  const M = /^\d{4}-\d{2}$/;
  return (Array.isArray(l) ? l : []).slice(0, 30).filter((p) => p && typeof p.numero === 'string' && p.numero && Array.isArray(p.suspendus)).map((p) => ({
    fichier: String(p.fichier || '').slice(0, 400), numero: p.numero.slice(0, 40), modifie: M.test(String(p.modifie)) ? String(p.modifie) : null,
    suspendus: p.suspendus.map(String).filter((m) => M.test(m)).slice(0, 60),
    echeances: (Array.isArray(p.echeances) ? p.echeances : []).filter((e) => e && M.test(String(e.mois)) && Number.isInteger(e.centimes)).slice(0, 60)
      .map((e) => ({ mois: String(e.mois), ...(Number.isInteger(e.jour) && e.jour >= 1 && e.jour <= 31 ? { jour: e.jour } : {}), centimes: e.centimes, interets: Number.isInteger(e.interets) ? e.interets : null, assurance: Number.isInteger(e.assurance) ? e.assurance : null, ...(Number.isInteger(e.capital) ? { capital: e.capital } : {}), ...(Number.isInteger(e.differe) ? { differe: e.differe } : {}), ...(e.horsAssurance ? { horsAssurance: true } : {}) }))
  }));
}
