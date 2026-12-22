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

const dateVraie = (/** @type {any} */ d) => { if (typeof d !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d)) return false; const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };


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
      if (/usufruit|demembr|(?:^|[^a-z])nu(?:e|s|es)? ?propri|indivi(?!du|sibl)/.test(net(bloc.join('\n')).replace(/- ?/g, ''))) refus.push('démembrement ou indivision (usufruit, nue-propriété, indivision) dans le bloc d\'attribution');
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

// Lot C2-AFF (22/12/2026, plan refaire-zero/chelsy/plan-c2-aff-v3.md relu « pro ») : PV de l'assemblée qui approuve les comptes de
// N-1 et décide l'affectation du résultat. Seules les RÉSOLUTIONS comptent (le rapport de gestion qui précède et la feuille de
// présence qui suit sont coupés). Tout montant des résolutions autre que le résultat, les lignes et le total = refus (une
// distribution ou un prélèvement non lu ne passe jamais). Limites voulues : « affecter la totalité au report à nouveau » sans
// lignes = refus ; un montant légitime d'une autre résolution (conventions) = refus. Lot C2-AFF2 (plan refaire-zero/chelsy/
// plan-c2-aff2.md v2 « pro ») : 2e modèle « décisions de l'associé unique » (titres « … DÉCISION » numérotés sans trou, sans formule
// d'adoption, euros entiers possibles, « en totalité ») réglé par entité (pieces.<E>.jur.modele_pv). Limites : extrait annexé après
// la fin ignoré même divergent ; un versement écrit sans les mots listés dans une autre décision n'est pas vu.
const MOIS = { JANVIER: 1, FEVRIER: 2, MARS: 3, AVRIL: 4, MAI: 5, JUIN: 6, JUILLET: 7, AOUT: 8, SEPTEMBRE: 9, OCTOBRE: 10, NOVEMBRE: 11, DECEMBRE: 12 };
const sansAccents = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** montant imprimé « milliers séparés par des espaces, virgule, deux décimales » → centimes */
const centimes = (/** @type {string} */ s) => { const [e, c] = s.replace(/[ .]/g, '').split(','); return Number(e) * 100 + Number(c); };
const MT = String.raw`(\d{1,3}(?: \d{3})*,\d\d)`;
const MT_E = String.raw`(\d{1,3}(?: \d{3})*(?:,\d\d)?)`;
const ORDINAUX = ['premiere', 'deuxieme', 'troisieme', 'quatrieme', 'cinquieme', 'sixieme', 'septieme', 'huitieme', 'neuvieme', 'dixieme'];
const NEGATION = /aucun dividende n'a ete distribue au titre (?:des trois exercices precedents|de l'exercice precedent)/g;
// mots de distribution ou de prélèvement : liste 1 (toute résolution du modèle 1 ; décision d'affectation du modèle 2)
const MOTS_1 = /dividende|distribu|prelev|\bvers(?:er|e|ee|es|ees|ement|ements)\b|\brepart\w*|\bacomptes?\b|mise en paiement|\battribu\w*|\bpartag\w*|\brembours\w*/;
// liste 2 (autres décisions du modèle 2, où « versé » et « prélevé » sont légitimes : conventions, rémunération)
const MOTS_2 = /dividende|distribu|en paiement|\bacomptes?\b|\breserves?\b|report a nouveau|benefice|\bboni\b|\brepart\w*|\bpartag\w*|\battribu\w*|\brembours\w*|\bprelev\w*[^.]{0,160}\bsur (?:la |les |le |l')?(?:prime|reserve|report|benefice|capital|compte|resultat)|\bprelev\w*(?: [^ .]+){0,6} sur\b|\bdecid\w*[^.]{0,200}\b(?:verser|payer|virer|allouer|accorder|restituer)\b|\bversements?\b|\b(?:sera|seront|serait|seraient) (?:verse|paye|vire|alloue|restitue)e?s?\b|prime d'emission|\brestitu\w*|\b(?:amorti\w*|redui\w*|reduction)\b (?:de |du |le )?capital/;
// décision ou résolution non adoptée, reportée, annulée, différée… (« report à nouveau » n'est pas visé ; « reporté » sans accent
// = « reporte » : « le solde est reporté » est refusé aussi, refus prudent voulu)
const REJET = /rejet|refuse|\bnon (?:adoptee?|approuvee?)s?\b|pas (?:ete )?(?:adoptee?|approuvee?|prise)s?\b|ajourn|\breporte(?:e|es|s)?\b|\breport de (?:cette|la|ladite) decision|sursoi|surseoir|\bannulee?s?\b|\bretiree?s?\b|\bdifferee?s?\b|\brenvoyee?s?\b|\bcaduque?s?\b|decision\w*[^.]{0,60}\babandonnee?s?\b|\bsuspendue?s?\b|condition suspensive/;
/** réglages des deux modèles de PV (lot C2-AFF2) */
const MODELES = {
  resolutions: { mot: 'resolution', fin: /^l'ordre du jour etant epuise\b/, finLib: '« L\'ordre du jour étant épuisé »', adoption: true, numeros: false, preambule: null,
    resultat: String.raw`\bune? (benefice|perte) de ${MT} euros`, montant: MT },
  decisions: { mot: 'decision', fin: /^de tout ce que dessus, il a ete etabli\b/, finLib: '« De tout ce que dessus »', adoption: false, numeros: true, preambule: ['associe unique', 'a pris les decisions suivantes'],
    resultat: String.raw`\b(?:le|la) (benefice|perte) de l'exercice clos le 31 decembre \d{4} s'elevant a ${MT_E} euros`, montant: MT_E }
};

/**
 * PV d'AG ou de décisions de l'associé unique (lot C2-AFF, C2-AFF2) ; modele = « resolutions » ou « decisions ».
 * @param {string} texte @param {'resolutions' | 'decisions'} modele
 * @returns {{ refus: string[], modele: string, siren: string | null, date_ag: string | null, clos: number | null, sens: 'benefice' | 'perte' | null,
 *   resultat: number | null, arrondi: 'euro' | 'centime' | null, affectations: { libelle: string, montant: number, integrale: boolean }[], docusign: boolean }}
 */
function lirePv(texte, modele) {
  const M = MODELES[modele], titre = M.mot === 'resolution' ? 'résolution' : 'décision';
  /** @type {string[]} */ const refus = [];
  const brut = String(texte || '');
  const out = { refus, modele, siren: /** @type {string | null} */ (null), date_ag: /** @type {string | null} */ (null), clos: /** @type {number | null} */ (null),
    sens: /** @type {'benefice' | 'perte' | null} */ (null), resultat: /** @type {number | null} */ (null), arrondi: /** @type {'euro' | 'centime' | null} */ (null),
    affectations: /** @type {{ libelle: string, montant: number, integrale: boolean }[]} */ ([]), docusign: false };
  const sirens = [...norm(brut).matchAll(/(?<!\d)(\d{3} ?\d{3} ?\d{3}) RCS\b/g)].map((m) => m[1].replace(/ /g, ''));
  if (!sirens.length) refus.push('SIREN non imprimé'); else if (new Set(sirens).size !== 1) refus.push('SIREN imprimé de façon différente'); else out.siren = sirens[0];
  // date de l'AG : titres EN MAJUSCULES du texte brut (« du 3 juillet 1978 » en minuscules n'est jamais lu)
  const ds = [...sansAccents(brut).matchAll(/\bDU (\d{1,2})(?:ER)? (JANVIER|FEVRIER|MARS|AVRIL|MAI|JUIN|JUILLET|AOUT|SEPTEMBRE|OCTOBRE|NOVEMBRE|DECEMBRE) (\d{4})\b/g)]
    .map((m) => `${m[3]}-${String(MOIS[/** @type {keyof typeof MOIS} */ (m[2])]).padStart(2, '0')}-${m[1].padStart(2, '0')}`);
  if (!ds.length) refus.push('date de l\'assemblée non imprimée');
  else if (new Set(ds).size !== 1) refus.push('date de l\'assemblée imprimée de façon différente');
  else if (!dateVraie(ds[0])) refus.push('date de l\'assemblée impossible');
  else out.date_ag = ds[0];
  // lignes : Docusign et « Page N sur M » retirées ; fin coupée (ce qui suit : feuille de présence, extrait annexé, bilan, ignorés)
  const lignes = [];
  for (const l of brut.split(/\r?\n|\f/)) {
    if (/^\s*Docusign Envelope ID\b/i.test(l)) { out.docusign = true; continue; }
    if (/^\s*Page \d+ sur \d+\s*$/i.test(l)) continue;
    lignes.push(l);
  }
  // fin = une ligne qui COMMENCE par la formule de clôture, une seule fois dans tout le texte (« compte tenu de tout ce que
  // dessus » au milieu d'une décision ne coupe rien)
  const fins = lignes.map((l, i) => (M.fin.test(net(l).trim()) ? i : -1)).filter((i) => i >= 0);
  if (fins.length !== 1) { refus.push(`fin des ${titre}s non trouvée une seule fois (${M.finLib})`); return out; }
  const fin = fins[0];
  const TITRE = new RegExp(String.raw`^(${ORDINAUX.join('|')}|seconde|[a-z]+ieme) ${M.mot}$`);
  const TITRE_DEBUT = new RegExp(String.raw`^(${ORDINAUX.join('|')}|seconde|[a-z]+ieme) ${M.mot}\b`);
  /** @type {string[][]} */ const blocs = [];
  /** @type {number[]} */ const numeros = [];
  /** @type {string[]} */ const avant = [];
  for (const l of lignes.slice(0, fin)) {
    const t = l.trim(), n = net(t), maj = t === t.toUpperCase() && /[A-Z]/.test(sansAccents(t));
    const m = maj ? TITRE.exec(n) : null;
    if (m) { blocs.push([]); numeros.push(m[1] === 'seconde' ? 2 : ORDINAUX.indexOf(m[1]) + 1); continue; }
    if (maj && (new RegExp(`${M.mot}$`).test(n) || (blocs.length && new RegExp(String.raw`\b${M.mot}s?\b`).test(n)))) { refus.push(`titre de ${titre} non reconnu (« ${t} »)`); continue; }
    // titre écrit en minuscules (« Quatrième décision ») : jamais absorbé par le bloc précédent
    if (!maj && TITRE_DEBUT.test(n)) { refus.push(`titre de ${titre} non reconnu (« ${t} » en minuscules)`); continue; }
    if (blocs.length) blocs[blocs.length - 1].push(l); else avant.push(l);
  }
  const na = net(avant.join('\n'));
  // une résolution votée avant le premier titre reconnu (« résolution préalable … ») = refus
  if (/\badoptee?s?\b/.test(na)) refus.push(`${titre} adoptée avant le premier titre reconnu`);
  // modèle « décisions » (sans formule d'adoption) : le préambule ne porte ni distribution ni rejet
  if (M.numeros && (MOTS_2.test(na.replace(NEGATION, '')) || REJET.test(na))) refus.push('préambule : distribution, prélèvement ou rejet imprimé avant la première décision');
  if (M.preambule && !M.preambule.every((x) => na.includes(x))) refus.push('modèle décisions de l\'associé unique non reconnu (préambule « Associé Unique … a pris les décisions suivantes » absent)');
  if (!blocs.length) { refus.push(`aucune ${titre} lue`); return out; }
  if (M.numeros && !(numeros.every((x) => x > 0) && new Set(numeros).size === numeros.length && Math.max(...numeros) === numeros.length)) refus.push(`numéros des ${titre}s en double, inconnus ou avec un trou`);
  const ns = blocs.map((b) => net(b.join('\n')));
  const ia = ns.map((n, i) => (n.includes('decide d\'affecter') ? i : -1)).filter((i) => i >= 0);
  ns.forEach((n, i) => {
    if (M.adoption) { const k = (n.match(/resolution est adoptee/g) || []).length; if (k !== 1) refus.push(`résolution ${i + 1} : ${k} formule(s) d'adoption`); }
    if (REJET.test(n)) refus.push(`${titre} ${i + 1} : rejet ou non-adoption imprimé`);
    const mots = !M.numeros || ia.includes(i) ? MOTS_1 : MOTS_2;
    if (mots.test(n.replace(NEGATION, ''))) refus.push(`${titre} ${i + 1} : distribution ou prélèvement imprimé`);
  });
  // approbation : une seule résolution « approuve les comptes » + « exercice clos le 31 décembre AAAA »
  const ap = ns.filter((n) => n.includes('approuve les comptes') && /exercice clos le 31 decembre \d{4}/.test(n));
  if (ap.length !== 1) refus.push(`approbation des comptes non lue (aucune ou plusieurs ${titre}s)`);
  else {
    const an = [...ap[0].matchAll(/exercice clos le 31 decembre (\d{4})/g)].map((m) => m[1]);
    if (new Set(an).size !== 1) refus.push('approbation des comptes : exercices clos différents'); else out.clos = Number(an[0]);
  }
  // affectation
  /** @type {Set<number>[]} */ const permis = ns.map(() => new Set());
  if (ia.length !== 1) refus.push(`affectation du résultat non lue (aucune ou plusieurs ${titre}s « décide d'affecter »)`);
  else {
    const n = ns[ia[0]], P = permis[ia[0]];
    const cl = [...n.matchAll(/exercice clos le 31 decembre (\d{4})/g)].map((m) => Number(m[1]));
    if (!cl.length || cl.some((x) => x !== out.clos)) refus.push('affectation : exercice clos absent ou différent de l\'approbation');
    const rs = [...n.matchAll(new RegExp(M.resultat, 'g'))];
    const ls = [...n.matchAll(new RegExp(String.raw`(en totalite )?au compte ["«“] ?([^"«»“”]+?) ?["»”] ${M.montant} euros`, 'g'))];
    const ts = [...n.matchAll(new RegExp(String.raw`\b(benefice|perte) de l'exercice ${M.montant} euros`, 'g'))];
    if (rs.length !== 1) refus.push('affectation : résultat (bénéfice ou perte) non lu une seule fois');
    if (!ls.length) refus.push('affectation : aucune ligne « Au compte « … » … euros »');
    if (ts.length !== 1) refus.push('affectation : total (« Bénéfice / Perte de l\'exercice … euros ») non lu une seule fois');
    if (rs.length === 1 && ls.length && ts.length === 1) {
      const vals = [rs[0][2], ts[0][2], ...ls.map((m) => m[3])];
      const avecC = vals.filter((v) => v.includes(',')).length;
      if (avecC && avecC !== vals.length) refus.push('affectation : montants imprimés dans des formats différents (centimes et euros entiers)');
      const c = (/** @type {string} */ v) => (v.includes(',') ? centimes(v) : Number(v.replace(/ /g, '')) * 100);
      const x = c(rs[0][2]), t = c(ts[0][2]), s = ls.reduce((a, m) => a + c(m[3]), 0);
      if (rs[0][1] !== ts[0][1]) refus.push('affectation : sens du total différent du résultat');
      if (s !== t || t !== x) refus.push('affectation : somme des lignes, total et résultat différents');
      out.sens = /** @type {'benefice' | 'perte'} */ (rs[0][1]); out.resultat = x; out.arrondi = avecC ? 'centime' : 'euro';
      out.affectations = ls.map((m) => ({ libelle: m[2].trim(), montant: c(m[3]), integrale: !!m[1] }));
      if (ls.some((m) => m[1]) && ls.length > 1) refus.push('affectation : « en totalité » avec plusieurs lignes');
      // positions permises = la devise (« euros ») des montants lus : résultat, lignes, total
      const dev = (/** @type {RegExpMatchArray} */ m) => /** @type {number} */ (m.index) + m[0].length - 'euros'.length;
      P.add(dev(rs[0])); P.add(dev(ts[0])); for (const m of ls) P.add(dev(m));
      if (new Set(out.affectations.map((a) => a.libelle)).size !== out.affectations.length) refus.push('affectation : libellé de compte en double');
      if (!x) refus.push('affectation : résultat nul');
    }
  }
  // toute autre mention d'une devise (quelle que soit l'écriture du montant : chiffres, lettres, « € 3 000 », « 3 KEUR ») = refus :
  // liste blanche des seules positions lues ; modèle « décisions » : dans la décision d'affectation seulement (montants légitimes
  // ailleurs : conventions, rémunération, abandons de compte courant)
  ns.forEach((n, i) => {
    if (M.numeros && !ia.includes(i)) return;
    for (const m of n.matchAll(/(?<![a-z])(?:[km] ?)?(?:€|eur)\w*/g))
      if (!permis[i].has(/** @type {number} */ (m.index))) refus.push(`${titre} ${i + 1} : montant non lu (« ${n.slice(Math.max(0, /** @type {number} */ (m.index) - 20), /** @type {number} */ (m.index) + m[0].length).trim()} » : distribution ou prélèvement possible)`);
  });
  return out;
}

/** PV d'AG à résolutions (lot C2-AFF) @param {string} texte */
export const lirePvAffectation = (texte) => lirePv(texte, 'resolutions');
/** PV des décisions de l'associé unique (lot C2-AFF2) @param {string} texte */
export const lirePvDecisions = (texte) => lirePv(texte, 'decisions');

/** Champs PLATS du fait du PV. @param {ReturnType<typeof lirePv>} r */
export function champsPv(r) {
  /** @type {Record<string, string | number | null>} */ const c = { piece: 'pv', modele: r.modele, siren: r.siren, date_ag: r.date_ag, clos: r.clos, sens: r.sens, resultat: r.resultat, arrondi: r.arrondi, nb: r.affectations.length, docusign: r.docusign ? 'oui' : 'non' };
  r.affectations.forEach((a, i) => Object.assign(c, { [`l${i + 1}_libelle`]: a.libelle, [`l${i + 1}_montant`]: a.montant, [`l${i + 1}_integrale`]: a.integrale ? 'oui' : 'non' }));
  if (r.refus.length) c.refus = r.refus.join(' ; ');
  return c;
}

/** Lot FCI-B3-34-2a1 (relecture 3) : listes BLANCHES. Voie d'une adresse ; aucun mot d'un autre intervenant ni forme de société. */
const VOIE = '(?:rue|av|avenue|bd|boulevard|place|pl|chemin|allee|route|rte|quai|impasse|cours|square|parvis|voie|zi|za|zac|lieu-dit)';
const AUTRUI = /\b(sa|sas|sasu|sarl|eurl|sci|snc|selarl|scp|selas|gie|represente|representee|presidee?|demandeur|defendeur|requerant|creancier|intervenant|contre|entre|par|chez|banque|bailleur|mutuelle|caisse|societe|urssaf|tresor)\b|:/;
/** Reste de la ligne d'identification après la dénomination : vide, ou « [,] <n°> [bis|ter] <voie> <mots> [<code postal> <ville>] ». @param {string} r texte net */
const ADRESSE_ID = (r) => r === '' || (new RegExp(`^,? +\\d+(?: ?(?:bis|ter))?,? ${VOIE}\\b[a-z0-9 '.-]*$`).test(r) && !AUTRUI.test(r));
/** Ligne de suite de l'adresse : « <n°> <voie> … », « <code postal> <ville> », ou fin de ville coupée (si la ligne d'avant finit par
 * un code postal et un mot de 1 à 3 lettres). @param {string} l ligne brute @param {string} avant ligne brute précédente */
const SUITE_ADRESSE = (l, avant) => {
  const n = net(l);
  if (AUTRUI.test(n) || l.length > 40) return false;
  if (new RegExp(`^\\d+(?: ?(?:bis|ter))?,? ${VOIE}\\b[a-z0-9 '.-]*$`).test(n)) return true;
  if (/^\d{5} [A-ZÀ-Ý' -]+$/.test(l)) return true;
  return /\d{5} [A-Z]{1,3}$/.test(avant) && /^[A-ZÀ-Ý' -]{2,30}$/.test(l);
};

/** Clé de Luhn d'un SIREN (9 chiffres). @param {string} s */
const luhn = (s) => /^\d{9}$/.test(s) && [...s].reverse().reduce((t, c, i) => { let d = Number(c) * (i % 2 ? 2 : 1); if (d > 9) d -= 9; return t + d; }, 0) % 10 === 0;

/**
 * Lot FCI-B3-34-2a1 : jugement d'une procédure collective (liquidation ou redressement judiciaire) d'une société tierce.
 * Procédure lue dans le SEUL dispositif (après « PAR CES MOTIFS ») ; date = titre « JUGEMENT DU <j> <mois> <aaaa> » en majuscules,
 * unique ; SIREN lu seulement dans le bloc « DEBITEUR » qui porte le nom de la société nommée dans le dispositif (clé de Luhn).
 * Aucun montant retenu. Tout doute = refus avec raison (rien deviné).
 * @param {string} texte @param {Date} [maintenant]
 * @returns {{ refus: string[], procedure: 'liquidation' | 'redressement' | null, date_jugement: string | null, siren_debiteur: string | null }}
 */
export function lireJugement(texte, maintenant = new Date()) {
  /** @type {string[]} */ const refus = [];
  const vide = (/** @type {string} */ r) => ({ refus: [r], procedure: null, date_jugement: null, siren_debiteur: null });
  if (norm(texte).length < 200) return vide('jugement illisible (texte vide ou trop court)');
  const lignes = String(texte).split(/\r?\n/).map(norm).filter((x) => x.length);
  // date : LIGNE entière « JUGEMENT DU <j> <mois> <aaaa> » en majuscules (lettre du greffe, jugement cité dans une phrase : ignorés)
  const dates = [...new Set(lignes.map((l) => /^JUGEMENT DU (\d{1,2})(?:er)? ([A-Za-zÀ-ÿ]+) (\d{4})$/.exec(l)).filter((m) => m).map((m) => {
    const x = /** @type {RegExpExecArray} */ (m), mo = MOIS[/** @type {keyof typeof MOIS} */ (net(x[2]).toUpperCase())];
    return mo ? `${x[3]}-${String(mo).padStart(2, '0')}-${x[1].padStart(2, '0')}` : `mois:${x[2]}`;
  }))];
  /** @type {string | null} */ let date = null;
  if (dates.length !== 1 || !dateVraie(dates[0])) refus.push('date du jugement non lue (ligne de titre « JUGEMENT DU … » absente, double ou impossible)');
  else if (dates[0] > new Date(maintenant).toISOString().slice(0, 10)) refus.push('date du jugement future');
  else date = dates[0];
  // procédure : dispositif seulement, clause affirmative ; tout doute (rejet, renvoi, rappel, infirmation) = refus
  /** @type {'liquidation' | 'redressement' | null} */ let procedure = null;
  /** @type {string | null} */ let nom = null;
  const k = lignes.findIndex((l) => /^PAR CES MOTIFS\b/.test(l));
  if (k < 0) refus.push('dispositif « PAR CES MOTIFS » absent : procédure non lue');
  else {
    // clauses du dispositif : lignes recollées puis coupées aux virgules et points-virgules de fin de décision
    // relecture 2 : une ligne sans ponctuation finale continue sur la suivante, sauf si celle-ci ouvre une décision (verbe du dispositif)
    /** @type {string[]} */ const brut = [];
    for (const l of lignes.slice(k + 1)) {
      const nouvelle = !brut.length || /[.,;:]$/.test(brut[brut.length - 1]) || /^(Nomme|Maintient|Fixe|Dit|Ordonne|Met|Constate|D[ée]signe|Prononce|Ouvre|Convertit|Rejette|Refuse|Infirme|Rappelle|D[ée]boute|Renvoie|Sursoit|Annule|Le tribunal,?$)/.test(l);
      if (nouvelle) brut.push(l); else brut[brut.length - 1] += ` ${l}`;
    }
    // relecture 3 : tout le dispositif est refusé au moindre conditionnel, rejet, renvoi ou infirmation (faux refus admis, jamais une
    // liquidation déduite) ; la décision doit être une ligne ENTIÈRE de la liste blanche, ouverte par un verbe en majuscule
    const tout = net(brut.join(' ')).replace(/\s+/g, ' ');
    /** @type {{ p: 'liquidation' | 'redressement', nom: string }[]} */ const trouves = [];
    if (/\b(a defaut|faute de|sous reserve|infirme|rejette|deboute|refuse|sursoit|renvoie|rappelle|annule|tendant|visant|statuera|mal fonde|demande)\b|n'y a pas lieu (?:de|a) (?:prononcer|ouvrir|convertir)|n'y avoir lieu (?:de|a) (?:prononcer|ouvrir|convertir)/.test(tout)) refus.push('dispositif : décision sur la procédure non affirmative ou conditionnelle (rejet, renvoi, rappel, infirmation, « à défaut »)');
    else if (/procedure de sauvegarde/.test(tout)) refus.push('procédure de sauvegarde : non lue par ce lecteur');
    else if (/insuffisance d'actif/.test(tout)) refus.push('clôture pour insuffisance d\'actif : non lue par ce lecteur');
    else {
      const de = '(?:de la |de l\'|du |de )', egard = '(?:a l\' ?egard |a l\'encontre )?';
      for (const l of brut) {
        if (!/^(Met fin|Prononce|Ouvre|Convertit|Le tribunal)\b/.test(l)) continue;
        const c = net(l).replace(/\s+/g, ' ').trim();
        const pre = '^(?:met fin a la periode d\'observation et |le tribunal,? )?';
        const m = new RegExp(`${pre}(?:prononce|ouvre)(?: une procedure de| la)? liquidation judiciaire (?:simplifiee )?${egard}${de}([^,;:]+?)[,.]?$`).exec(c)
          || new RegExp(`${pre}convertit la procedure de redressement judiciaire ${de}([^,;:]+?) en liquidation judiciaire[,.]?$`).exec(c);
        const r = new RegExp(`${pre}(?:prononce|ouvre)(?: une procedure de| le)? redressement judiciaire ${egard}${de}([^,;:]+?)[,.]?$`).exec(c);
        if (m) trouves.push({ p: 'liquidation', nom: m[1].trim() });
        else if (r && !/liquidation judiciaire/.test(tout)) trouves.push({ p: 'redressement', nom: r[1].trim() });
      }
    }
    const ps = [...new Set(trouves.map((x) => `${x.p}|${x.nom}`))];
    if (!refus.length) {
      if (ps.length === 1) { procedure = trouves[0].p; nom = trouves[0].nom.replace(/[.\s]+$/, ''); }
      else refus.push(ps.length ? 'deux décisions de procédure dans le dispositif : laquelle fait foi n\'est pas sourcé' : 'procédure non prononcée dans le dispositif');
    }
  }
  // SIREN : ligne « DEBITEUR » seule, puis ligne d'identification = dénomination ENTIÈRE du dispositif suivie de l'adresse (chiffre)
  // ou de rien ; RCS sur une ligne qui commence par « RCS », dans les 3 lignes suivantes ; le RCS d'un autre (banque, liquidateur) est ignoré
  /** @type {string | null} */ let siren = null;
  if (procedure && nom) {
    if (nom.length < 4) refus.push('débiteur non nommé dans le dispositif (dénomination tronquée)');
    else {
      const d = lignes.findIndex((l) => /^DEBITEURS?$/.test(l.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
      const id = d >= 0 ? net(lignes[d + 1] || '') : '';
      const reste = id.startsWith(nom) ? id.slice(nom.length) : null;
      if (d < 0) refus.push('SIREN du débiteur non lu (ligne « DEBITEUR » absente)');
      else if (reste === null || !ADRESSE_ID(reste)) refus.push('SIREN du débiteur non lu (identification du débiteur différente de la dénomination du dispositif, ou suivie d\'autre chose qu\'une adresse)');
      else {
        // relecture 2 : RCS pris sur la PREMIÈRE ligne « RCS … » après l'identification, les lignes entre les deux devant être une
        // suite d'adresse (majuscules, chiffres, sans forme de société ni rôle) ; tout autre intervenant arrête la lecture
        /** @type {string[]} */ let ss = [];
        for (let i = d + 2; i < Math.min(lignes.length, d + 6); i++) {
          if (/^RCS\b/.test(lignes[i])) { ss = [...new Set([...lignes[i].matchAll(/:\s*(\d{9}|\d{3} \d{3} \d{3})(?!\d)/g)].map((m) => m[1].replace(/ /g, '')))]; if (/^RCS\b/.test(lignes[i + 1] || '')) ss = ['deux lignes RCS']; break; }
          if (!SUITE_ADRESSE(lignes[i], lignes[i - 1])) break;
        }
        if (ss.length !== 1 || !luhn(ss[0])) refus.push('SIREN du débiteur non lu (absent, double ou clé fausse)');
        else siren = ss[0];
      }
    }
  }
  return { refus, procedure: refus.length ? null : procedure, date_jugement: refus.length ? null : date, siren_debiteur: refus.length ? null : siren };
}

/** Champs PLATS du fait du jugement (mots permis : procedure, date_jugement, siren_debiteur). @param {ReturnType<typeof lireJugement>} r */
export function champsJugement(r) {
  /** @type {Record<string, string | null>} */ const c = { piece: 'jugement', procedure: r.procedure, date_jugement: r.date_jugement, siren_debiteur: r.siren_debiteur };
  if (r.refus.length) c.refus = r.refus.join(' ; ');
  return c;
}

/**
 * Jeu « jur-<e> » : chaque pièce classée par son nom ACTUEL (motifs de la config) ; attestation et statuts jugés séparément ;
 * contrôles qui dépendent de la config et de l'exercice refaits à chaque passage.
 * @param {{ doc: [string, any], faits: [string, any][], nom?: string }[]} lus @param {number} an
 * @param {{ siren_entite?: string, signes?: { sha256: string, date_vue: string, source: string }[], signes_pv?: { sha256: string, date_vue: string, source: string }[], modele_pv?: string, motifs?: { attestation?: RegExp, statuts?: RegExp, pv?: RegExp, jugement?: RegExp } } | null | undefined} cfg
 * @param {string} version @param {Date} maintenant
 */
export function jeuJur(lus, an, cfg, version, maintenant) {
  /** @type {string[]} */ const aProuver = [], limites = [];
  const base = { regle: 'attestation de détention du capital de l\'exercice et statuts lus par programme ; pièce classée par son nom actuel ; signature de l\'attestation vue à l\'image ; conditions du taux réduit non jugées ici (CGI art. 219, I-b ; BOI-IS-LIQ-20-10)', version_code: version, docs: lus.map((x) => x.doc[0]) };
  const motifs = (cfg && cfg.motifs) || {};
  const nomDe = (/** @type {{ doc: [string, any], nom?: string }} */ x) => String(x.nom ?? (x.doc[1] && x.doc[1].nom) ?? '');
  /** @type {Record<string, { doc: [string, any], faits: [string, any][], nom: string }[]>} */ const par = { attestation: [], statuts: [], pv: [], jugement: [] };
  for (const x of lus) {
    const nom = nomDe(x), est = Object.keys(par).filter((k) => motifs[k] instanceof RegExp && /** @type {RegExp} */ (motifs[k]).test(nom));
    if (est.length > 1) { aProuver.push(`pièce dont le nom passe deux motifs (${est.join(' et ')}) : ignorée`); continue; }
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
  // lot C2-AFF : PV d'AG approuvant les comptes de N-1 (affectation) ; jugé seulement si le motif pv est réglé
  /** @type {any} */ let pvAffectation = null;
  if (motifs.pv instanceof RegExp) {
    /** @type {string[]} */ const ap = [];
    const limite = new Date(maintenant).toISOString().slice(0, 10);
    /** @type {any[]} */ const bons = [];
    // lot C2-AFF2 : modèle du PV réglé par entité ; inconnu = à prouver (aucun repli)
    const modele = cfg && cfg.modele_pv !== undefined ? cfg.modele_pv : 'resolutions';
    if (!['resolutions', 'decisions'].includes(modele)) ap.push(`PV : modèle de PV inconnu en config (« ${modele} »)`);
    for (const x of par.pv) {
      const d = (/^(\d{4}-\d\d-\d\d) /.exec(x.nom) || [])[1] || '';
      const f = x.faits.find(([, v]) => v.champs && v.champs.piece === 'pv' && v.champs.modele === modele), c = f ? f[1].champs : null;
      // un PV daté (nom) dans l'exercice, refusé ou sans exercice clos lu, bloque toujours (rectificatif possible)
      if (!(d >= `${an}-01-01` && d <= `${an}-12-31`) && !(c && c.clos === an - 1)) continue;
      /** @type {string[]} */ const r = [];
      if (!c) r.push('aucun fait lu');
      else {
        if (c.refus) r.push(c.refus);
        if (!Number.isInteger(c.clos)) r.push('exercice clos non lu');
        sirenOk(c, 'SIREN', r);
        if (c.date_ag !== d) r.push('date du nom différente de la date de l\'assemblée imprimée');
        if (!(String(c.date_ag) >= `${an}-01-01` && String(c.date_ag) <= `${an}-12-31`)) r.push('assemblée tenue hors de l\'exercice');
        const sha = String(x.doc[0]).split(':')[1];
        const s = (cfg && Array.isArray(cfg.signes_pv) ? cfg.signes_pv : []).filter((y) => y && y.sha256 === sha);
        const vu = s.length === 1 && dateVraie(s[0].date_vue) && s[0].date_vue >= String(c.date_ag) && s[0].date_vue <= limite && typeof s[0].source === 'string' && s[0].source.trim().length > 0;
        if (!vu) r.push('signature non vue (empreinte absente de config › signes_pv, date vue avant l\'assemblée ou future, ou source vide)');
      }
      if (r.length) ap.push(...r.map((y) => `PV : ${x.nom} : ${y}`));
      else if (c.clos === an - 1) bons.push({ x, f, c });
    }
    if (!ap.length && bons.length > 1) ap.push('PV : deux PV ou plus approuvant les comptes de N-1 : lequel fait foi n\'est pas sourcé');
    if (!ap.length && !bons.length) ap.push('PV : PV approuvant les comptes de N-1 non rangé');
    if (!ap.length) {
      const [{ x, f, c }] = bons;
      /** @type {{ libelle: string, montant: number, integrale: boolean }[]} */ const affectations = [];
      for (let i = 1; i <= c.nb; i++) affectations.push({ libelle: c[`l${i}_libelle`], montant: c[`l${i}_montant`], integrale: c[`l${i}_integrale`] === 'oui' });
      pvAffectation = { modele: c.modele, date_ag: c.date_ag, clos: c.clos, sens: c.sens, resultat: c.resultat, arrondi: c.arrondi, affectations, doc: x.doc[0], fait: f[0] };
      limites.push('PV : date de signature électronique non imprimée, non contrôlée');
    }
    aProuver.push(...ap);
  }
  // lot FCI-B3-34-2a1 : jugements (procédures collectives de sociétés tierces) : listés sans choix, raisons à part (pme.js lit a_prouver)
  /** @type {any} */ let procedures = null;
  if (motifs.jugement instanceof RegExp) {
    /** @type {string[]} */ const ap = []; /** @type {any[]} */ const ls = []; const vus = new Set();
    for (const x of par.jugement) {
      const sha = String(x.doc[0]).split(':')[1];
      if (vus.has(sha)) continue; // même empreinte sous deux noms = une seule pièce (chaque nom jugé ci-dessous)
      vus.add(sha);
      const noms = par.jugement.filter((y) => String(y.doc[0]).split(':')[1] === sha).map((y) => y.nom);
      const f = x.faits.find(([, v]) => v.champs && v.champs.piece === 'jugement'), c = f ? f[1].champs : null;
      if (!c) { ap.push(`jugement : ${x.nom} : aucun fait lu`); continue; }
      if (c.refus) { ap.push(`jugement : ${x.nom} : ${c.refus}`); continue; }
      const faux = noms.filter((n) => ((/^(\d{4}-\d\d-\d\d) /.exec(n) || [])[1] || '') !== c.date_jugement);
      if (faux.length) { ap.push(...faux.map((n) => `jugement : ${n} : date du nom différente de la date du jugement lue`)); continue; }
      ls.push({ procedure: c.procedure, date_jugement: c.date_jugement, siren_debiteur: c.siren_debiteur, origine: (x.doc[1] && x.doc[1].origine) || null, doc: x.doc[0], fait: f ? f[0] : null });
    }
    if (!par.jugement.length) ap.push('jugement non rangé');
    procedures = { lus: ls, a_prouver: ap };
    if (ls.length) limites.push('jugement : appel éventuel non vu (délai d\'appel de dix jours, exécution provisoire)');
  }
  return { ...base, attestation, statuts, pv_affectation: pvAffectation, procedures, limites, a_prouver: aProuver };
}
