// Lot 29 (étape 6 « fin d'année » du plan docs/PLAN-RECONSTRUCTION.md ; consigne du coordinateur du 21/12/2026 : « l'étape 8 n'est
// finie qu'avec la liasse entière »). Méthode relue (2e relecture « pro ») : /mnt/project-files/cause-profonde/etape-6/methode-liasse-lot29.md.
// Fonctions pures, sans IA ni réseau : lecture des pages de la liasse déposée (texte « pdftotext -layout » envoyé par le robot, empreinte
// contrôlée par le serveur) et de l'accusé de dépôt EDI-TDFC. Aucune valeur n'est déduite : une case non lue est « illisible ».
//  - lireLignesCodes : formulaire en lignes de codes (2033-A actif, 2033-C, 2033-D) : sur une ligne, chaque code est suivi de sa
//    valeur ; « 312 130 432 » = valeur 312 130 puis le code 432 quand 432 est le code attendu suivant ; chaque code de la rangée
//    imprimé une seule fois sur toute la page (sinon deux lectures possibles : rangée « illisible ») ; code suivi du code suivant = 0 ;
//    champ qui n'est ni un nombre ni un code = « illisible » ;
//  - lireColonnes : passif 2033-A (colonnes N et N-1 par le bord droit lu sur la page, comme le lot 28) ;
//  - lireRenvois : renvois du bas de la 2033-A (une seule colonne : premier nombre après le code) ;
//  - lire39C : état de suivi 39 C, lignes A à H, nombre de la colonne « Total » (dernier nombre de la ligne) ;
//  - lireAnnexe : annexes « Divers à réintégrer / à déduire » (lignes et « Totalisation ») ;
//  - lireAccuse : accusé de dépôt (texte exigé, voir la fonction).

export const MONTANT = /^\(?-?\d{1,3}(?: \d{3})*(?:,\d+)?\)?$/;
export const valeur = (/** @type {string} */ t) => { const n = Number(t.replace(/[() ]/g, '').replace(',', '.')); return /^\(.*\)$/.test(t) ? -n : n; };
/** champs d'une ligne séparés par deux espaces au moins, avec début et fin */
const champsDe = (/** @type {string} */ l) => [...l.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ t: m[0], d: /** @type {number} */ (m.index), f: /** @type {number} */ (m.index) + m[0].length }));
/** le champ est le code (seul, ou précédé d'un libellé qui ne finit pas par un chiffre) */
const estCode = (/** @type {string} */ t, /** @type {string} */ code) => t === code || (t.endsWith(` ${code}`) && /[^\d\s]\s*$/.test(t.slice(0, -4)));

// Lignes de codes des formulaires 2033-SD 2026 (n° 15948*08) lus par lireLignesCodes
export const RANGEES_ACTIF = [['010', '012'], ['014', '016'], ['028', '030'], ['040', '042'], ['044', '048'], ['050', '052'], ['060', '062'], ['064', '066'], ['068', '070'],
  ['072', '074'], ['092', '094'], ['080', '082'], ['084', '086'], ['096', '098'], ['110', '112']];
const q4 = (/** @type {number} */ a) => [a, a + 2, a + 4, a + 6].map(String);
export const RANGEES_2033C = [q4(400), q4(410), q4(420), q4(430), q4(440), q4(450), q4(460), q4(470), q4(480), q4(490),
  ['495', '497', '498', '499'], q4(500), q4(510), q4(520), q4(530), q4(540), q4(550), q4(560), q4(570)];
export const RANGEES_2033D = [q4(600), q4(610), q4(620), q4(630), q4(640), q4(650), q4(660), q4(680)];
export const CODES_PASSIF = ['120', '124', '126', '130', '132', '134', '136', '137', '140', '142', '154', '156', '164', '166', '169', '172', '173', '175', '174', '176', '180'];
export const CODES_RENVOIS = ['193', '195', '197', '182', '199', '184'];

/**
 * @param {string} texte @param {string[][]} rangees
 * @returns {{ cases: Record<string, number>, vides: string[], illisibles: string[], suites: Record<string, number[]> }}
 */
export function lireLignesCodes(texte, rangees) {
  const lignes = String(texte || '').split('\n').map(champsDe);
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Set<string>} */ const illisibles = new Set();
  /** @type {Record<string, number[]>} */ const suites = {};
  // relecture lot 29 : chaque code attendu une seule fois sur toute la page ; une valeur collée n'est découpée que si le code
  // suivant n'est imprimé nulle part ailleurs sur la page
  // (collé : compté seulement sur la ligne de la rangée, un montant d'une autre ligne peut finir par les mêmes chiffres)
  const fois = (/** @type {string} */ code, /** @type {number} */ n) => lignes.reduce((t, ch) => t + ch.filter((c) => estCode(c.t, code)).length, 0)
    + lignes[n].filter((c) => !estCode(c.t, code) && c.t.endsWith(` ${code}`) && MONTANT.test(c.t.slice(0, -4))).length;
  const seulSurLigne = (/** @type {string} */ code) => lignes.some((ch) => { const i = ch.findIndex((c) => estCode(c.t, code)); return i >= 0 && !ch.slice(i + 1).some((c) => /\d/.test(c.t)); });
  for (const r of rangees) {
    const ou = lignes.flatMap((ch, n) => ch.map((c, i) => (estCode(c.t, r[0]) ? { n, i } : null)).filter((x) => x));
    if (ou.length !== 1 || r.some((x) => fois(x, /** @type {any} */ (ou[0]).n) > 1)) { r.forEach((k) => illisibles.add(k)); continue; }
    const { n, i: i0 } = /** @type {{ n: number, i: number }} */ (ou[0]);
    const reste = lignes[n].slice(i0 + 1);
    /** @type {Record<string, number|null>} */ const lus = {};
    let k = 0, v = /** @type {number|null} */ (null), faux = false;
    /** @type {number[]} */ const suite = [];
    const fermer = () => { lus[r[k]] = v === null ? 0 : v; v = null; k++; };
    for (let j = 0; j < reste.length && !faux; j++) {
      const t = reste[j].t, suivant = r[k + 1], plusLoin = reste.slice(j + 1).some((c) => suivant && estCode(c.t, suivant));
      if (k >= r.length) { if (MONTANT.test(t)) suite.push(valeur(t)); else if (/\d/.test(t)) faux = true; continue; }
      if (suivant && estCode(t, suivant)) {
        // « 422 » seul puis « 422 » plus loin : valeur 422 ou code 422, deux lectures possibles
        if (plusLoin || (v === null && t === suivant && reste.slice(j + 1).some((c) => c.t === suivant))) { faux = true; break; }
        fermer(); continue;
      }
      if (MONTANT.test(t)) {
        if (v !== null) { if (k === r.length - 1) { fermer(); suite.push(valeur(t)); continue; } faux = true; break; }
        // valeur collée au code suivant : découpée seulement si ce code n'est imprimé nulle part ailleurs sur la ligne
        if (suivant && t.endsWith(` ${suivant}`) && !plusLoin && MONTANT.test(t.slice(0, -4))) { v = valeur(t.slice(0, -4)); fermer(); continue; }
        v = valeur(t); continue;
      }
      if (/\d/.test(t)) faux = true;
    }
    if (faux) { r.forEach((x) => illisibles.add(x)); continue; }
    if (k < r.length) fermer();
    // codes imprimés sur une autre ligne (mise en page en colonne) : vides seulement si le code y est seul, sans nombre
    for (const x of r) {
      if (lus[x] === undefined) { if (seulSurLigne(x)) cases[x] = 0; else illisibles.add(x); } else cases[x] = /** @type {number} */ (lus[x]);
    }
    if (suite.length) suites[r[0]] = suite;
  }
  for (const x of illisibles) delete cases[x];
  return { cases, vides: Object.keys(cases).filter((x) => cases[x] === 0).sort(), illisibles: [...illisibles].sort(), suites };
}

/**
 * Colonnes N et N-1 du passif : en-tête « Exercice N » / « Exercice N-1 » (le dernier de la page), bords droits des deux colonnes
 * lus sur la page (fin la plus fréquente des nombres de chaque colonne ; parenthèses d'un négatif : 2 caractères de jeu).
 * @param {string} texte @param {string[]} codes
 * @returns {{ cases: Record<string, number>, n1: Record<string, number>, vides: string[], illisibles: string[], erreur?: string }}
 */
export function lireColonnes(texte, codes) {
  const brut = String(texte || '').split('\n');
  const h = brut.map((l, n) => ({ n, a: l.search(/Exercice N(?!-)/), b: l.indexOf('Exercice N-1') })).filter((x) => x.a >= 0 && x.b > x.a && !/clos/.test(brut[x.n])).pop();
  if (!h) return { cases: {}, n1: {}, vides: [], illisibles: [...codes], erreur: 'en-tête « Exercice N / Exercice N-1 » du passif introuvable' };
  const lignes = brut.slice(h.n + 1).map(champsDe);
  const bord = (/** @type {(f: number) => boolean} */ dans) => {
    /** @type {Map<number, number>} */ const fins = new Map();
    for (const ch of lignes) for (const c of ch) if (MONTANT.test(c.t) && dans(c.f)) fins.set(c.f, (fins.get(c.f) || 0) + 1);
    return [...fins].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0] ?? null;
  };
  const E = bord((f) => f > h.a && f <= h.b), E1 = bord((f) => f > h.b);
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Record<string, number>} */ const n1 = {};
  /** @type {Set<string>} */ const illisibles = new Set(), vus = new Set();
  for (const ch of lignes) {
    let code = /** @type {string|null} */ (null);
    for (const c of ch) {
      const k = codes.find((x) => estCode(c.t, x));
      if (k) { code = k; if (vus.has(k)) illisibles.add(k); vus.add(k); continue; }
      if (!code || !/\d/.test(c.t)) continue;
      if (MONTANT.test(c.t) && E !== null && Math.abs(c.f - E) <= 2 && !(code in cases)) cases[code] = valeur(c.t);
      else if (MONTANT.test(c.t) && E1 !== null && Math.abs(c.f - E1) <= 2 && !(code in n1)) n1[code] = valeur(c.t);
      else illisibles.add(code);
    }
  }
  for (const k of codes) { if (!vus.has(k)) illisibles.add(k); else if (!(k in cases) && !illisibles.has(k)) cases[k] = 0; }
  for (const k of illisibles) delete cases[k];
  return { cases, n1, vides: Object.keys(cases).filter((x) => cases[x] === 0).sort(), illisibles: [...illisibles].sort() };
}

/** renvois (une colonne) : premier nombre après le code sur sa ligne ; code absent ou imprimé deux fois : illisible @param {string} texte @param {string[]} codes */
export function lireRenvois(texte, codes) {
  const lignes = String(texte || '').split('\n').map(champsDe);
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {string[]} */ const illisibles = [];
  for (const k of codes) {
    const ou = lignes.flatMap((ch) => ch.map((c, i) => (estCode(c.t, k) ? ch.slice(i + 1) : null)).filter((x) => x));
    if (ou.length !== 1) { illisibles.push(k); continue; }
    const apres = /** @type {any[]} */ (ou[0]), j = apres.findIndex((c) => /\d/.test(c.t));
    if (j < 0 || CODES_RENVOIS.some((x) => estCode(apres[j].t, x)) || /^\(\d\)$/.test(apres[j].t)) cases[k] = 0;
    else if (MONTANT.test(apres[j].t)) cases[k] = valeur(apres[j].t);
    else illisibles.push(k);
  }
  return { cases, illisibles };
}

export const LIGNES_39C = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
/**
 * État de suivi 39 C : ligne repérée par sa lettre seule dans un champ ; valeur = colonne « Total » (dernier nombre) ; contrôles
 * D = B + C et H = D − G (à 1 € près) : échec = D et H illisibles.
 * @param {string} texte
 */
export function lire39C(texte) {
  const t = String(texte || '');
  if (!/39 C/.test(t) || !/suivi/i.test(t)) return { cases: {}, vides: [], illisibles: [...LIGNES_39C], erreur: 'page de l’état de suivi 39 C introuvable' };
  const lignes = t.split('\n').map(champsDe);
  /** @type {Record<string, number>} */ const cases = {};
  /** @type {Set<string>} */ const illisibles = new Set();
  for (const L of LIGNES_39C) {
    const ou = lignes.flatMap((ch) => ch.map((c, i) => (c.t === L ? ch.slice(i + 1) : null)).filter((x) => x));
    if (ou.length !== 1) { illisibles.add(L); continue; }
    const nb = /** @type {any[]} */ (ou[0]);
    if (nb.some((c) => !MONTANT.test(c.t))) { illisibles.add(L); continue; }
    cases[L] = nb.length ? valeur(nb[nb.length - 1].t) : 0;
  }
  const v = (/** @type {string} */ k) => cases[k] || 0;
  if (['B', 'C', 'D'].every((k) => k in cases) && Math.abs(v('D') - v('B') - v('C')) > 1) { illisibles.add('D'); illisibles.add('H'); }
  if (['D', 'G', 'H'].every((k) => k in cases) && Math.abs(v('H') - v('D') + v('G')) > 1) illisibles.add('H');
  for (const k of illisibles) delete cases[k];
  return { cases, vides: Object.keys(cases).filter((x) => cases[x] === 0), illisibles: [...illisibles].sort() };
}

/**
 * Annexe « Divers à réintégrer » ou « Divers à déduire » : lignes entre l'en-tête « Libellé  Montant » et « Totalisation » ;
 * total lu sur la ligne « Totalisation » (vide = 0) ; somme des lignes ≠ total : illisible.
 * @param {string} texte @param {RegExp} titre
 */
export function lireAnnexe(texte, titre) {
  const t = String(texte || '');
  if (!titre.test(t)) return { total: null, lignes: [], erreur: 'annexe introuvable' };
  const ls = t.split('\n'), d = ls.findIndex((l) => /Libellé\s+Montant/.test(l)), f = ls.findIndex((l) => /^\s*Totalisation\b/.test(l));
  if (d < 0 || f < d) return { total: null, lignes: [], erreur: 'en-tête ou totalisation de l’annexe introuvable' };
  const lignes = [];
  for (const l of ls.slice(d + 1, f)) {
    const ch = champsDe(l);
    if (!ch.length) continue;
    const der = ch[ch.length - 1];
    if (!MONTANT.test(der.t) || ch.length < 2) return { total: null, lignes: [], erreur: 'ligne de l’annexe illisible' };
    lignes.push({ libelle: ch.slice(0, -1).map((c) => c.t).join(' ').slice(0, 120), montant: valeur(der.t) });
  }
  const tc = champsDe(ls[f]).slice(1);
  if (tc.length > 1 || (tc.length && !MONTANT.test(tc[0].t))) return { total: null, lignes: [], erreur: 'totalisation illisible' };
  const total = tc.length ? valeur(tc[0].t) : 0;
  if (Math.abs(lignes.reduce((s, x) => s + x.montant, 0) - total) > 1) return { total: null, lignes, erreur: 'somme des lignes différente de la totalisation' };
  return { total, lignes };
}

export const FORMULAIRES_EXIGES = ['2033A', '2033B', '2033C', '2033D', 'SUIV39C'];
/**
 * Accusé de dépôt EDI-TDFC (« Synthèse de la déclaration ») : exige « Compte-rendu du destinataire positif », la période
 * « du 01/01/<an> au 31/12/<an> », la date de dépôt (étape « Dépôt de l'interchange ») égale à dateAttendue (JJ/MM/AAAA : date
 * du nom de la plaquette jugée) et les formulaires FORMULAIRES_EXIGES. Régime d'imposition lu (IR / IS), sinon null. L'identité du
 * déclarant n'est pas contrôlée (fichier rangé dans le dossier de l'exploitant, empreinte contrôlée par le serveur). L'accusé ne
 * porte aucun montant : il ne retire que « juge-a-verifier ».
 * @param {string} texte @param {number} an @param {string|null} dateAttendue
 */
export function lireAccuse(texte, an, dateAttendue) {
  const t = String(texte || ''), causes = [];
  if (!/Synth[eè]se de la d[eé]claration/i.test(t)) causes.push('ce n’est pas une synthèse de déclaration EDI-TDFC');
  if (!/Compte-rendu du destinataire positif/i.test(t)) causes.push('compte-rendu positif du destinataire absent');
  if (!new RegExp(`du\\s+01/01/${an}\\s+au\\s+31/12/${an}`).test(t)) causes.push(`période du 01/01/${an} au 31/12/${an} absente`);
  const dep = t.match(/(\d\d\/\d\d\/\d{4})\s+\d\d:\d\d:\d\d\s+D[eé]p[oô]t de l'interchange/);
  const depot = dep ? dep[1] : null;
  if (!depot) causes.push('date de dépôt illisible');
  else if (dateAttendue && depot !== dateAttendue) causes.push(`dépôt du ${depot}, plaquette jugée du ${dateAttendue}`);
  if (!dateAttendue) causes.push('date de la plaquette jugée inconnue');
  const formulaires = FORMULAIRES_EXIGES.filter((f) => new RegExp(`^\\s*${f}\\s`, 'm').test(t));
  const manquants = FORMULAIRES_EXIGES.filter((f) => !formulaires.includes(f));
  if (manquants.length) causes.push(`formulaire(s) absent(s) : ${manquants.join(', ')}`);
  const reg = t.match(/R[eé]gime d'imposition\s+(IR|IS)\b/);
  const anomalies = [...t.matchAll(/^.*(Anomalie non bloquante|avec anomalie non bloquante).*$/gim)].map((m) => m[0].replace(/\s+/g, ' ').trim().slice(0, 160));
  return { ok: causes.length === 0, depot, regime: reg ? reg[1] : null, formulaires, anomalies, causes };
}
