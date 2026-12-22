// Lot C2-FG1a-1 (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-fg1a1.md relu « pro ») : attestation de détention
// du capital de l'exercice (écrit du gérant : capital, parts, associés, pleine propriété, aucun mouvement pendant l'exercice), lue par
// programme et rangée en FAITS (sorte « jur » de compta/faits/pieces-entite.js). Texte « pdftotext -layout » envoyé par le robot.
// Le lecteur garde des valeurs BRUTES imprimées ; tout ce qui dépend de la config ou de l'exercice (SIREN de l'entité, exercice,
// signature vue à l'image, nombre de pièces) est contrôlé dans le jeu (jeuJur), à chaque passage, jamais figé dans un fait.
// Sources : CGI art. 219, I-b (taux réduit des PME : capital entièrement libéré, détenu de manière continue pour 75 % au moins par des
// personnes physiques) ; BOI-IS-LIQ-20-10 § 140, 150, 200, 230 (preuve de la détention continue à la charge de la société).
// Les conditions du taux réduit ne sont PAS jugées ici (lot FG1b). Montants en centimes. Fonctions pures.
// Lot C2-FG1a-3 (22/12/2026, plan refaire-zero/chelsy/plan-c2-fg1a3.md relu « pro ») : statuts de l'entité (lireStatuts) ; chaque
// pièce « jur » est passée à TOUS les lecteurs (un fait par lecteur) et le jeu la classe par son nom ACTUEL : un renommage ne demande
// aucune relecture ; attestation et statuts sont jugés séparément (un refus de l'un n'annule pas l'autre).

/** espaces insécables → espace ; ’ ‘ → ' ; – — → - ; espaces et sauts de ligne → une espace */
export const norm = (/** @type {string} */ s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/[’‘]/g, '\'').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
/** comparaison de phrases : minuscules sans accents */
export const net = (/** @type {string} */ s) => norm(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const FORMES_MORALES = 'SARL|SAS|SASU|SA|EURL|SCI|SNC|Soci[ée]t[ée]';
/** « 12 000 » ou « 12000 » euros entiers → centimes */
const euros = (/** @type {string} */ s) => Number(String(s).replace(/[ \u00a0.]/g, '')) * 100;
const N_EUROS = String.raw`(\d{1,3}(?:[ .]\d{3})*|\d+)`;

/** phrases exigées (texte net : minuscules sans accents), ENTIÈRES, ancrées sur leur numéro et sur ce qui les suit dans le modèle :
 * une réserve ajoutée avant ou après (« , sauf … », « ; toutefois … ») les fait échouer (relecture 1 du code, GRAVE 1 et MOYEN 3) */
export const PHRASES_ATTESTATION = {
  libere: /(?:^| )1\. le capital social, d'un montant de [\d .]+ euros divise en \d+ parts sociales de [\d .]+ euros chacune, etait entierement libere ; 2\. /,
  inchange: /(?:^| )2\. les parts sociales etaient reparties comme suit, sans aucun changement pendant tout l'exercice : - /,
  pleine: /(?:^| )3\. ces parts etaient detenues en pleine propriete ; 4\. /,
  sans_mouvement: /(?:^| )4\. aucune cession, transmission, augmentation ni reduction de capital n'est intervenue au cours de l'exercice\. /
};

/**
 * @param {string} texte
 * @returns {{ refus: string[], siren: string | null, capital: number | null, parts: number | null, valeur: number | null, clos: number | null, periode: number | null,
 *   associes: { forme: 'physique' | 'morale', nom: string, parts: number, pct: number }[], phrases: Record<string, boolean> }}
 */
export function lireAttestation(texte) {
  /** @type {string[]} */ const refus = [];
  const brut = String(texte || ''), t = norm(brut);
  if (!/\bATTESTATION\b/.test(t)) refus.push('format non lu (« ATTESTATION » absent)');
  // toutes les occurrences égales et au moins une, sinon refus
  const toutes = (/** @type {RegExp} */ re, /** @type {string} */ quoi, /** @type {(m: RegExpMatchArray) => string} */ val) => {
    const v = [...t.matchAll(re)].map(val);
    if (!v.length) { refus.push(`${quoi} non imprimé`); return null; }
    if (new Set(v).size !== 1) { refus.push(`${quoi} imprimé de façon différente`); return null; }
    return v[0];
  };
  const siren = toutes(/(?<!\d)(\d{3} ?\d{3} ?\d{3}) RCS\b/g, 'SIREN', (m) => m[1].replace(/ /g, ''));
  const cap = toutes(new RegExp(String.raw`au capital de ${N_EUROS} euros`, 'gi'), 'capital', (m) => String(euros(m[1])));
  const clos = toutes(/exercice clos le 31 d[ée]cembre (\d{4})/gi, 'exercice clos', (m) => m[1]);
  const per = [...t.matchAll(/du 1er janvier (\d{4}) au 31 d[ée]cembre (\d{4}) inclus/gi)];
  if (per.length !== 1) refus.push('période « du 1er janvier … au 31 décembre … inclus » non lue une seule fois');
  else if (per[0][1] !== per[0][2]) refus.push('période sur deux années différentes');
  const mt = [...t.matchAll(new RegExp(String.raw`d'un montant de ${N_EUROS} euros divis[ée] en (\d+) parts sociales de ${N_EUROS} euros chacune`, 'gi'))];
  if (mt.length !== 1) refus.push('montant et parts du capital non lus une seule fois');
  const capital = cap === null ? null : Number(cap);
  const montant = mt.length === 1 ? euros(mt[0][1]) : null, parts = mt.length === 1 ? Number(mt[0][2]) : null, valeur = mt.length === 1 ? euros(mt[0][3]) : null;
  if (capital !== null && montant !== null && montant !== capital) refus.push('montant du capital différent de l\'en-tête');
  if (parts !== null && valeur !== null && capital !== null && parts * valeur !== capital) refus.push('parts × valeur différent du capital');
  // associés : bloc découpé AVANT normalisation, entre « réparties comme suit » et la ligne « 3. » ; une entrée par tiret en début de ligne
  const lignes = brut.split(/\r?\n/), i0 = lignes.findIndex((l) => /r[ée]parties comme suit/i.test(l)), i1 = lignes.findIndex((l, i) => i > i0 && /^\s*3\.\s/.test(l));
  /** @type {string[]} */ const entrees = [];
  // la phrase d'introduction (« réparties comme suit, … : ») peut finir sur les lignes suivantes : elle doit finir par « : »
  let intro = i0 < 0 ? '' : lignes[i0];
  if (i0 < 0 || i1 < 0) refus.push('bloc des associés non trouvé');
  else for (const l of lignes.slice(i0 + 1, i1)) {
    if (/^\s*[-–—]\s/.test(l)) entrees.push(l.replace(/^\s*[-–—]\s*/, ''));
    else if (entrees.length) entrees[entrees.length - 1] += ` ${l}`;
    else intro += ` ${l}`;
  }
  if (i0 >= 0 && i1 >= 0 && !/:$/.test(norm(intro))) refus.push('phrase d\'introduction du bloc des associés non terminée par « : »');
  /** @type {{ forme: 'physique' | 'morale', nom: string, parts: number, pct: number }[]} */ const associes = [];
  for (const e of entrees.map(norm)) {
    const ph = /^(?:Monsieur|Madame|Mademoiselle) ([^,:;]+?), personne physique : (\d+) parts?, soit (\d{1,3}(?:,\d)?) % du capital, des droits de vote et des droits aux b[ée]n[ée]fices ?[;.]?$/i.exec(e);
    const mo = new RegExp(String.raw`^la ((?:${FORMES_MORALES})\b[^:;]*?) : (\d+) parts?, soit (\d{1,3}(?:,\d)?) % du capital, des droits de vote et des droits aux b[ée]n[ée]fices ?[;.]?$`, 'i').exec(e);
    const m = ph || mo;
    if (!m) { refus.push('entrée du bloc des associés non lue (civilité, forme, parts ou pourcentage)'); continue; }
    // une seule personne par entrée : « Monsieur et Madame X » ou une seconde civilité dans le nom = refus (relecture 1 du code, FAIBLE 4)
    if (ph && /(?:^|\s)(?:et|Monsieur|Madame|Mademoiselle|M\.|Mme)(?:\s|$)/i.test(m[1])) { refus.push('entrée du bloc des associés : plusieurs personnes dans une entrée'); continue; }
    const pct = Number(m[3].replace(',', '')) * (m[3].includes(',') ? 1 : 10);
    associes.push({ forme: ph ? 'physique' : 'morale', nom: m[1].trim(), parts: Number(m[2]), pct });
  }
  if (!associes.length && !refus.length) refus.push('aucun associé lu');
  if (parts !== null && associes.length && associes.reduce((s, a) => s + a.parts, 0) !== parts) refus.push('somme des parts des associés différente du nombre de parts');
  if (parts) for (const a of associes) if (Math.abs(a.pct - (a.parts * 1000) / parts) >= 1) refus.push('pourcentage d\'un associé différent de ses parts');
  const n = net(brut);
  /** @type {Record<string, boolean>} */ const phrases = {};
  for (const [k, re] of Object.entries(PHRASES_ATTESTATION)) {
    phrases[k] = re.test(`${n} `);
    if (!phrases[k]) refus.push(`phrase exigée absente, modifiée ou suivie d'une réserve (${k})`);
  }
  return { refus: [...new Set(refus)], siren, capital, parts, valeur, clos: clos === null ? null : Number(clos), periode: per.length === 1 && per[0][1] === per[0][2] ? Number(per[0][1]) : null, associes, phrases };
}

/**
 * Champs PLATS du fait (textes ou entiers ; aucun nom de api/_faits.js › MOTS_DEDUITS).
 * @param {ReturnType<typeof lireAttestation>} r
 */
export function champsAttestation(r) {
  /** @type {Record<string, string | number | null>} */ const c = { piece: 'attestation', siren: r.siren, capital: r.capital, parts: r.parts, valeur: r.valeur, clos: r.clos, periode: r.periode, nb: r.associes.length };
  r.associes.forEach((a, i) => Object.assign(c, { [`a${i + 1}_forme`]: a.forme, [`a${i + 1}_nom`]: a.nom, [`a${i + 1}_parts`]: a.parts, [`a${i + 1}_pct`]: a.pct }));
  for (const [k, v] of Object.entries(r.phrases)) c[k] = v ? 'oui' : 'non';
  if (r.refus.length) c.refus = r.refus.join(' ; ');
  return c;
}

const dateVraie = (/** @type {any} */ d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;


/**
 * Statuts de l'entité : valeurs BRUTES imprimées (SIREN, capital, parts, date de mise à jour, associés du bloc d'attribution, droits).
 * La libération des apports n'est PAS lue ici (l'attestation fait foi).
 * @param {string} texte
 * @returns {{ refus: string[], siren: string | null, capital: number | null, parts: number | null, valeur: number | null, maj: string | null,
 *   associes: { forme: 'physique' | 'morale', nom: string, parts: number }[], droits_egaux: boolean, periode_civile: boolean, certifies: boolean }}
 */
export function lireStatuts(texte) {
  /** @type {string[]} */ const refus = [];
  const brut = String(texte || ''), t = norm(brut), n = net(brut);
  if (!/\bSTATUTS\b/.test(t)) refus.push('format non lu (« STATUTS » absent)');
  const toutes = (/** @type {RegExp} */ re, /** @type {string} */ quoi, /** @type {(m: RegExpMatchArray) => string} */ val) => {
    const v = [...t.matchAll(re)].map(val);
    if (!v.length) { refus.push(`${quoi} non imprimé`); return null; }
    if (new Set(v).size !== 1) { refus.push(`${quoi} imprimé de façon différente`); return null; }
    return v[0];
  };
  const siren = toutes(/(?<!\d)(\d{3} ?\d{3} ?\d{3}) RCS\b/g, 'SIREN', (m) => m[1].replace(/ /g, ''));
  const cap = toutes(new RegExp(String.raw`au capital de ${N_EUROS} euros`, 'gi'), 'capital', (m) => String(euros(m[1])));
  const pv = toutes(new RegExp(String.raw`divis[ée] en (\d+) parts (?:sociales )?de ${N_EUROS} euros`, 'gi'), 'parts et valeur', (m) => `${m[1]}|${euros(m[2])}`);
  const capital = cap === null ? null : Number(cap);
  const parts = pv === null ? null : Number(pv.split('|')[0]), valeur = pv === null ? null : Number(pv.split('|')[1]);
  if (parts !== null && valeur !== null && capital !== null && parts * valeur !== capital) refus.push('parts × valeur différent du capital');
  const mj = [...t.matchAll(/Mis à jour le (\d\d)\.(\d\d)\.(\d{4})/gi)];
  let maj = null;
  if (mj.length !== 1) refus.push('date « Mis à jour le » non lue une seule fois');
  else { const d = `${mj[0][3]}-${mj[0][2]}-${mj[0][1]}`; if (dateVraie(d)) maj = d; else refus.push('date « Mis à jour le » impossible'); }
  // bloc d'attribution découpé AVANT normalisation : de la ligne « attribuées comme suit » à la première ligne « Total égal »
  const lignes = brut.split(/\r?\n|\f/), deb = lignes.map((l, i) => (/attribu[ée]es comme suit/i.test(l) ? i : -1)).filter((i) => i >= 0);
  /** @type {{ forme: 'physique' | 'morale', nom: string, parts: number }[]} */ const associes = [];
  let total = null;
  if (deb.length !== 1) refus.push(deb.length ? 'bloc d\'attribution des parts imprimé deux fois' : 'bloc d\'attribution des parts non trouvé');
  else {
    const fin = lignes.findIndex((l, i) => i > deb[0] && /^\s*Total égal\b/i.test(l));
    if (fin < 0) refus.push('ligne « Total égal » non trouvée');
    else {
      const tot = /: (\d+) parts? sociales?\.?$/i.exec(norm(lignes[fin]));
      if (!tot) refus.push('total des parts non lu'); else total = Number(tot[1]);
      const bloc = lignes.slice(deb[0] + 1, fin).filter((l) => !/Docusign Envelope ID/i.test(l) && !/^\s*Page \d+ sur \d+\s*$/i.test(l));
      if (/usufruit|nu(?:e|s|es)?propri|demembr/.test(net(bloc.join('')).replace(/[-\s]/g, '')) || /(?:^|[^a-z])indivis(?:ion|e|es)?(?:[^a-z]|$)/.test(net(bloc.join(' ')))) refus.push('démembrement ou indivision (usufruit, nue-propriété, indivision) dans le bloc d\'attribution');
      /** @type {string[]} */ const entrees = [];
      for (const l of bloc) {
        if (/^\s*à\s/i.test(l)) entrees.push(l.trim());
        else if (entrees.length) entrees[entrees.length - 1] += ` ${l.trim()}`;
        else if (l.trim()) refus.push('texte imprimé avant la première entrée du bloc d\'attribution');
      }
      for (const e of entrees.map(norm)) {
        const ph = /^à (?:Monsieur|Madame|Mademoiselle) ([^,]+),/i.exec(e);
        const mo = new RegExp(String.raw`^à la ((?:${FORMES_MORALES})\b[^,]*),`, 'i').exec(e);
        if (!ph && !mo) { refus.push('entrée du bloc d\'attribution non lue (civilité ou forme)'); continue; }
        // une seule personne par entrée : une seconde civilité n'importe où dans l'entrée, ou « et » dans le nom = refus (relecture du code,
        // MOYEN 2) ; « vingt et une parts » reste lisible
        const reste = e.replace(/^à (?:la )?\S+/i, '');
        if (/(?:^|\s)(?:Monsieur|Madame|Mademoiselle|M\.|Mme|Mlle)(?:\s|,|$)/i.test(reste) || (ph && /(?:^|\s)et\s/i.test(ph[1]))) { refus.push('entrée du bloc d\'attribution : plusieurs personnes'); continue; }
        const ci = [...e.matchAll(/\bci (\d+) parts? sociales?\b/gi)];
        if (ci.length !== 1) { refus.push('entrée du bloc d\'attribution : nombre de parts « ci N part » non lu une seule fois'); continue; }
        associes.push({ forme: ph ? 'physique' : 'morale', nom: (ph || /** @type {RegExpExecArray} */ (mo))[1].trim(), parts: Number(ci[0][1]) });
      }
      if (!associes.length) refus.push('aucun associé lu');
      const somme = associes.reduce((s, a) => s + a.parts, 0);
      if (total !== null && associes.length && somme !== total) refus.push('somme des parts des associés différente du total imprimé');
      if (total !== null && parts !== null && total !== parts) refus.push('total imprimé différent du nombre de parts du capital');
    }
  }
  return { refus: [...new Set(refus)], siren, capital, parts, valeur, maj, associes,
    droits_egaux: /(?:^|[^a-z])(?:un|a) droit egal dans les benefices/.test(n) && !/(?:aucun|pas d'|sans) droit egal/.test(n),
    periode_civile: /commence le 1er janvier et finit le 31 decembre/.test(n), certifies: /(?:^| )certifies conformes/.test(n) && !/non certifies conformes/.test(n) };
}

/** Champs PLATS du fait des statuts. @param {ReturnType<typeof lireStatuts>} r */
export function champsStatuts(r) {
  /** @type {Record<string, string | number | null>} */ const c = { piece: 'statuts', siren: r.siren, capital: r.capital, parts: r.parts, valeur: r.valeur, maj: r.maj, nb: r.associes.length,
    droits_egaux: r.droits_egaux ? 'oui' : 'non', periode_civile: r.periode_civile ? 'oui' : 'non', certifies: r.certifies ? 'oui' : 'non' };
  r.associes.forEach((a, i) => Object.assign(c, { [`a${i + 1}_forme`]: a.forme, [`a${i + 1}_nom`]: a.nom, [`a${i + 1}_parts`]: a.parts }));
  if (r.refus.length) c.refus = r.refus.join(' ; ');
  return c;
}

/**
 * Jeu « jur-<e> » : chaque pièce classée par son nom ACTUEL (motifs de la config) ; attestation et statuts jugés séparément ;
 * contrôles qui dépendent de la config et de l'exercice refaits à chaque passage.
 * @param {{ doc: [string, any], faits: [string, any][], nom?: string }[]} lus @param {number} an
 * @param {{ siren_entite?: string, signes?: { sha256: string, date_vue: string, source: string }[], motifs?: { attestation?: RegExp, statuts?: RegExp } } | null | undefined} cfg
 * @param {string} version @param {Date} maintenant
 */
export function jeuJur(lus, an, cfg, version, maintenant) {
  /** @type {string[]} */ const aProuver = [], limites = [];
  const base = { regle: 'attestation de détention du capital de l\'exercice et statuts lus par programme ; pièce classée par son nom actuel ; signature de l\'attestation vue à l\'image ; conditions du taux réduit non jugées ici (CGI art. 219, I-b ; BOI-IS-LIQ-20-10)', version_code: version, docs: lus.map((x) => x.doc[0]) };
  const motifs = (cfg && cfg.motifs) || {};
  const nomDe = (/** @type {{ doc: [string, any], nom?: string }} */ x) => String(x.nom ?? (x.doc[1] && x.doc[1].nom) ?? '');
  /** @type {Record<string, { doc: [string, any], faits: [string, any][], nom: string }[]>} */ const par = { attestation: [], statuts: [] };
  for (const x of lus) {
    const nom = nomDe(x), est = Object.keys(par).filter((k) => motifs[k] instanceof RegExp && /** @type {RegExp} */ (motifs[k]).test(nom));
    if (est.length > 1) { aProuver.push('pièce dont le nom passe deux motifs (attestation et statuts) : ignorée'); continue; }
    if (est.length === 1) par[est[0]].push({ ...x, nom });
  }
  const sirenOk = (/** @type {any} */ c, /** @type {string} */ quoi, /** @type {string[]} */ ap) => {
    if (!cfg || !cfg.siren_entite) ap.push('SIREN de l\'entité non réglé en config');
    else if (c.siren !== String(cfg.siren_entite)) ap.push(`${quoi} : SIREN imprimé différent de celui de l'entité`);
  };
  // attestation
  /** @type {any} */ let attestation = null;
  {
    /** @type {string[]} */ const ap = [];
    const ls = par.attestation;
    if (ls.length !== 1) ap.push(ls.length ? 'deux attestations ou plus de l\'exercice : laquelle fait foi n\'est pas sourcé' : 'attestation de détention du capital de l\'exercice non rangée');
    else {
      const [{ doc, faits }] = ls, f = faits.find(([, v]) => v.champs && v.champs.piece === 'attestation');
      if (!f) ap.push('attestation : aucun fait lu');
      else {
        const c = f[1].champs, sha = String(doc[0]).split(':')[1];
        if (c.refus) ap.push(`attestation : ${c.refus}`);
        sirenOk(c, 'attestation', ap);
        if (c.clos !== an || c.periode !== an) ap.push('attestation d\'un autre exercice');
        const limite = new Date(maintenant).toISOString().slice(0, 10);
        const s = (cfg && Array.isArray(cfg.signes) ? cfg.signes : []).filter((x) => x && x.sha256 === sha);
        const vu = s.length === 1 && dateVraie(s[0].date_vue) && s[0].date_vue >= `${an + 1}-01-01` && s[0].date_vue <= limite && typeof s[0].source === 'string' && s[0].source.trim().length > 0;
        if (!vu) ap.push('attestation : signature non vue (empreinte absente de config › signes, date vue avant la clôture ou future, ou source vide)');
        if (!ap.length) {
          /** @type {{ forme: string, nom: string, parts: number, pct: number }[]} */ const associes = [];
          for (let i = 1; i <= c.nb; i++) associes.push({ forme: c[`a${i}_forme`], nom: c[`a${i}_nom`], parts: c[`a${i}_parts`], pct: c[`a${i}_pct`] });
          attestation = { capital: c.capital, parts: c.parts, valeur: c.valeur, associes, signature_vue_le: s[0].date_vue, doc: doc[0], fait: f[0] };
        }
      }
    }
    aProuver.push(...ap);
  }
  // statuts : date du nom la plus récente ≤ 1er janvier de l'exercice ; seuls les refus des statuts choisis comptent
  /** @type {any} */ let statuts = null;
  {
    /** @type {string[]} */ const ap = [];
    const dates = par.statuts.map((x) => ({ ...x, d: (/^(\d{4}-\d\d-\d\d) /.exec(x.nom) || [])[1] || '' }));
    if (dates.some((x) => x.d > `${an}-01-01` && x.d <= `${an}-12-31`)) ap.push('statuts : statuts modifiés pendant l\'exercice');
    if (dates.some((x) => x.d && !dateVraie(x.d))) ap.push('statuts : date du nom de fichier impossible');
    const avant = dates.filter((x) => dateVraie(x.d) && x.d <= `${an}-01-01`).sort((a, b) => b.d.localeCompare(a.d));
    if (!avant.length) ap.push('statuts en vigueur au 1er janvier de l\'exercice non rangés');
    else if (avant.length > 1 && avant[1].d === avant[0].d) ap.push('statuts : deux fichiers à la même date : lequel fait foi n\'est pas sourcé');
    else {
      const { doc, faits, d } = avant[0], f = faits.find(([, v]) => v.champs && v.champs.piece === 'statuts');
      if (!f) ap.push('statuts : aucun fait lu');
      else {
        const c = f[1].champs;
        if (c.refus) ap.push(`statuts : ${c.refus}`);
        sirenOk(c, 'statuts', ap);
        if (c.maj !== d) ap.push('statuts : date « Mis à jour le » différente de la date du nom');
        if (!ap.length) {
          /** @type {{ forme: string, nom: string, parts: number }[]} */ const associes = [];
          for (let i = 1; i <= c.nb; i++) associes.push({ forme: c[`a${i}_forme`], nom: c[`a${i}_nom`], parts: c[`a${i}_parts`] });
          statuts = { maj: c.maj, capital: c.capital, parts: c.parts, valeur: c.valeur, associes, droits_egaux: c.droits_egaux, periode_civile: c.periode_civile, doc: doc[0], fait: f[0] };
          limites.push(c.certifies === 'oui' ? 'statuts « certifiés conformes » : signature non contrôlée' : 'statuts : signature non contrôlée');
        }
      }
    }
    aProuver.push(...ap);
  }
  return { ...base, attestation, statuts, limites, a_prouver: aProuver };
}
