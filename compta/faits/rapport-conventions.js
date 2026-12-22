// Lot FCI-B2-3-3a-2 puis -4 et -6 (22/12/2026, plan /mnt/project-files/refaire-zero/fci/plan-B2-3-3.md v2, relu « pro ») : rapport spécial sur les
// conventions réglementées d'une société liée (rapport du président ou de la gérance, seul ou dans le document d'AG), lu une fois et
// rangé en FAITS (api/_faits.js). Valeurs IMPRIMÉES, rien de déduit :
//   « denomination » : EN-TÊTE seulement = 1re ligne non vide (hors « Docusign Envelope ID »), suivie d'une ligne de forme juridique
//   (liste fermée FORMES) puis d'une ligne « au capital de … » ; sinon non lue (jamais une ligne du corps du texte) ;
//   « solde » : chaque PHRASE ENTIÈRE (texte remis à plat, coupé aux « . » et « ; ») au format PHRASE ; titulaire, sens et montant
//   gardés tels quels, aucun nom en code ni en config.
// Contrôles (tout échec = document « à prouver ») : dénomination lue ; au moins une phrase ; chaque « est titulaire d'un compte
// courant d'associé » ou « présentant un solde » est lue entière au format PHRASE (relectures 1 et 2, GRAVE : solde d'un tiers) ;
// toutes les phrases datées de la même année.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';

const req = createRequire(import.meta.url);
export const VERSION_CONVENTIONS = req('../../config/lecteurs.json').rapportconventions;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
/** formes juridiques imprimées sous la dénomination (liste fermée, ligne entière) */
export const FORMES = /^(soci[ée]t[ée] civile immobili[èe]re|soci[ée]t[ée] civile|soci[ée]t[ée] par actions simplifi[ée]e(?: unipersonnelle)?|soci[ée]t[ée] [àa] responsabilit[ée] limit[ée]e(?: unipersonnelle)?|entreprise unipersonnelle [àa] responsabilit[ée] limit[ée]e|soci[ée]t[ée] anonyme)$/i;
const M = '\\d{1,3}(?:[\\u0020\\u00a0\\u202f]\\d{3})*,\\d\\d';
const F = '(?:soci[ée]t[ée]|SARLU|SARL|EURL|SASU|SAS|SCI|SC)';
/** phrase ENTIÈRE (de son début à son point) : « [- ][Avec <associé>, associé(e)|actionnaire ]<associé> est titulaire d'un compte courant
 * d'associé [non rémunéré | rémunéré au taux de X%], présentant un solde créditeur|débiteur [de] <M> euros[ au 31 décembre AAAA]. » ;
 * <associé> = « La <forme> <nom> » ou « Monsieur|Madame <nom> » (lot B2-3-3a-6 : associé personne physique ; phrase sans date = lue, sans
 * solde retenu). Relectures du lot B2-3-3a-2, GRAVE : jamais une recherche dans le texte, toujours la phrase complète. */
const NOM = '[^,;.\\n]{1,80}';
/** un nom d'associé ne contient jamais un autre associé (relecture 1 du lot B2-3-3a-6, GRAVE : « Monsieur X <saut> La SARLU Y » ou
 * « Madame X pour la SARLU Y ») : forme juridique, civilité, article « La/la » en minuscules ou liaison « et / pour » = hors format */
const MELANGE = /\b(?:soci[ée]t[ée]|SARLU|SARL|EURL|SASU|SAS|SCI|SC|Monsieur|Madame|La|la|et|pour)\b/;
const PHRASE = new RegExp(`^(?:- )?(?:Avec (?:la ${F} (?<s1>${NOM})|(?<p1>(?:Monsieur|Madame) ${NOM})), (?:associ[ée]e?|actionnaire) )?(?:La ${F} (?<s>${NOM}?)|(?<p>(?:Monsieur|Madame) ${NOM}?)) est titulaire d['’]un compte courant d['’]associ[ée](?: non r[ée]mun[ée]r[ée]| r[ée]mun[ée]r[ée] au taux de (?<taux>\\d{1,2}(?:,\\d{1,3})? ?%))?, pr[ée]sentant un solde (?<sens>cr[ée]diteur|d[ée]biteur) (?:de )?(?<m>MONTANT) euros(?: au 31 d[ée]cembre (?<an>\\d{4}))?\\.$`
  // blanc entre deux mots = espace OU saut de ligne (phrase coupée sur deux lignes) ; dans le montant : espace seulement (relecture 2 du
  // lot B2-3-3a-2, GRAVE : un numéro de page entre « de » et le montant ne devient jamais un groupe de milliers)
  .replace(/ /g, '\\s').replace('MONTANT', M));
/** lot B2-3-5a (plan plan-B2-3-5a.md v2.1, relu « pro ») : phrase d'intérêts ENTIÈRE, lue seulement juste après la phrase de solde datée
 * d'un associé rémunéré ; blanc entre deux mots = espace ou saut de ligne ; dans le montant : espace seulement */
const INTERETS = new RegExp(`^Le montant des int[ée]r[êe]ts g[ée]n[ée]r[ée]s s['’][ée]l[èe]ve [àa] (?<m>MONTANT) euros\\.$`.replace(/ /g, '\\s').replace('MONTANT', M));
const DEBUT_INTERETS = /^Le\s+montant\s+des\s+int[ée]r[êe]ts\b/;
/** une phrase qui parle d'intérêts (sans casse ni accents, « INTERETS » compris) */
const parleInterets = (/** @type {string} */ x) => /interet/.test(x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
const COUPE = 300;
/** une phrase qui parle d'un solde de compte courant : elle doit être lue entière, sinon le document est à prouver */
const SUJET = /comptes? courants? d['’]associ|compte[- ]courant\b|pr[ée]sentant un solde|solde (?:cr[ée]diteur|d[ée]biteur)|\ble solde d[eu]\b/i;
const cts = (/** @type {string} */ s) => { const m = /^([\d \u00a0\u202f]+),(\d\d)$/.exec(s.trim()); return m ? Number(m[1].replace(/[ \u00a0\u202f]/g, '')) * 100 + Number(m[2]) : NaN; };

/** @param {string} texte */
export function lireRapportConventions(texte) {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  const lignes = t.split(/\r?\n|\f/).map((l) => l.trim());
  /** @type {{ texte: string, pos: number } | null} */ let denomination = null;
  let pos = 0;
  const debuts = lignes.map((l) => { const p = pos; pos += l.length + 1; return p; });
  const tete = lignes.map((l, i) => i).filter((i) => lignes[i] && !/^docusign envelope id/i.test(lignes[i])).slice(0, 3);
  if (tete.length === 3 && FORMES.test(lignes[tete[1]]) && /^au capital de\b/i.test(lignes[tete[2]])) denomination = { texte: lignes[tete[0]].replace(/\s+/g, ' '), pos: debuts[tete[0]] };
  if (!denomination) aProuver.push('dénomination de la société émettrice non lue (en-tête : dénomination, forme juridique, capital)');
  // texte remis à plat SANS perdre les sauts de ligne : blancs d'une ligne = une espace, blancs contenant un saut de ligne ou de page = un
  // seul « \n » ; mentions de signature électronique retirées ; découpé en phrases (« . » ou « ; » suivi d'un blanc, « : » suivi d'une puce)
  const plat = t.replace(/Docusign Envelope ID: \S+/gi, ' ').replace(/[^\S\r\n\f\u00a0\u202f]*[\r\n\f]\s*/g, '\n').replace(/[^\S\n\u00a0\u202f]+/g, ' ');
  /** @type {{ titulaire: string, sens: string, montant: number, annee: string, pos: number, taux: string }[]} */ const soldes = [];
  /** @type {{ titulaire: string, taux: string, pos: number }[]} */ const soldesSansDate = [];
  /** @type {{ titulaire: string, montant: number, sens: string, pos: number, soldePos: number }[]} */ let interets = [];
  /** @type {{ titulaire: string | null, phrase: string, pos: number }[]} */ const interetsNonLus = [];
  /** @type {string[]} */ const titulaires = [];
  let horsFormat = 0, sansDate = 0, at = 0;
  // phrase précédente non vide : solde daté lu, solde lu sans date, intérêts rattachés (lus ou non), ou autre
  /** @type {{ kind: 'solde' | 'sansdate' | 'interets' | 'autre', titulaire?: string, taux?: string, sens?: string, pos?: number, avecInterets?: boolean }} */ let prev = { kind: 'autre' };
  for (const ph of plat.split(/(?<=[.;])\s|(?<=:)\s(?=-\s)/)) {
    const p = at; at += ph.length + 1;
    const n = ph.replace(/\s+/g, ' ').trim();
    if (!n) continue;
    if (SUJET.test(n)) {
      const m = PHRASE.exec(ph.trim()), g = m && /** @type {Record<string, string | undefined>} */ (m.groups);
      const nom = (/** @type {string | undefined} */ x) => String(x || '').replace(/\s+/g, ' ').trim();
      if (!m || !g) { horsFormat++; prev = { kind: 'autre' }; continue; }
      const tit = nom(g.s || g.p), avec = g.s1 !== undefined || g.p1 !== undefined ? nom(g.s1 || g.p1) : null;
      // seul le 1er mot peut être une civilité ou une forme juridique (« SC X » est un nom de société imprimé)
      if (MELANGE.test(tit.replace(/^(?:Monsieur|Madame|SARLU|SARL|EURL|SASU|SAS|SCI|SC) /, ''))) { horsFormat++; prev = { kind: 'autre' }; continue; }
      // « Avec X » doit nommer le même associé, de la même façon (société ↔ société, personne ↔ personne)
      if (avec !== null && (avec !== tit || (g.s1 === undefined) !== (g.s === undefined))) { horsFormat++; prev = { kind: 'autre' }; continue; }
      titulaires.push(tit.toUpperCase());
      const taux = g.taux ? g.taux.replace(/\s+/g, ' ') : '';
      const sens = /^cr/i.test(String(g.sens)) ? 'crediteur' : 'debiteur';
      if (!g.an) { sansDate++; soldesSansDate.push({ titulaire: tit, taux, pos: p }); prev = { kind: 'sansdate', titulaire: tit, taux, sens, pos: p }; continue; }
      soldes.push({ titulaire: tit, sens, montant: cts(String(g.m)), annee: g.an, pos: p, taux });
      prev = { kind: 'solde', titulaire: tit, taux, sens, pos: p };
      continue;
    }
    if (parleInterets(n)) {
      const m = INTERETS.exec(ph.trim()), montant = m && m.groups ? cts(String(m.groups.m)) : NaN;
      if (prev.kind === 'solde' && prev.taux && !prev.avecInterets && m && Number.isInteger(montant)) {
        interets.push({ titulaire: String(prev.titulaire), montant, sens: String(prev.sens), pos: p, soldePos: /** @type {number} */ (prev.pos) });
        prev = { ...prev, kind: 'interets', avecInterets: true };
      } else if (DEBUT_INTERETS.test(ph.trim()) && prev.kind !== 'autre') {
        // 2e phrase (et suivantes) : la phrase déjà lue pour ce titulaire devient non lue, aucun montant gardé pour lui
        const tit = String(prev.titulaire);
        if (prev.kind === 'interets') for (const x of interets.filter((y) => y.titulaire === tit && y.soldePos === prev.pos)) interetsNonLus.push({ titulaire: tit, phrase: '', pos: x.pos });
        interets = interets.filter((y) => !(y.titulaire === tit && y.soldePos === prev.pos));
        interetsNonLus.push({ titulaire: tit, phrase: n, pos: p });
        prev = { ...prev, kind: 'interets', avecInterets: true };
      } else { interetsNonLus.push({ titulaire: null, phrase: n, pos: p }); prev = { kind: 'autre' }; }
      continue;
    }
    prev = { kind: 'autre' };
  }
  if (new Set(titulaires).size !== titulaires.length) aProuver.push('plusieurs phrases de solde pour un même titulaire');
  if (!soldes.length) aProuver.push('format non lu (aucune phrase de solde de compte courant d\'associé)');
  if (horsFormat) aProuver.push('phrase de compte courant non lue en entier (hors format : solde, sens, date ou titulaire)');
  if (soldes.some((s) => !Number.isInteger(s.montant))) aProuver.push('montant de solde illisible');
  const annees = new Set(soldes.map((s) => s.annee));
  if (annees.size > 1) aProuver.push('soldes datés de plusieurs années');
  // phrase d'intérêts devenue non lue : texte de la phrase gardé (imprimé, coupé à COUPE caractères)
  const phraseA = (/** @type {number} */ pos) => { const r = plat.slice(pos).split(/(?<=[.;])\s|(?<=:)\s(?=-\s)/)[0].replace(/\s+/g, ' ').trim(); return r; };
  const nonLus = interetsNonLus.map((x) => { const t = x.phrase || phraseA(x.pos); return { ...x, phrase: t.length > COUPE ? `${t.slice(0, COUPE)}…` : t }; });
  return { aProuver: [...new Set(aProuver)], denomination, sansDate, soldes: soldes.filter((s) => Number.isInteger(s.montant)), annee: annees.size === 1 ? [...annees][0] : null,
    soldesSansDate, interets, interetsNonLus: nonLus };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsRapportConventions(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('rapport des conventions : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireRapportConventions(texte);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ p, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'rapport-conventions', sha: f.octetsSha, position: p, version: VERSION_CONVENTIONS }), { ...v, texte_sha: texteSha }]);
  // positions : dénomination = début de sa ligne dans le texte ; phrase = rang dans le texte remis à plat + longueur du texte (jamais la même)
  if (lu.denomination) fait(lu.denomination.pos, { libelle_imprime: lu.denomination.texte, champs: { etiquette: 'denomination' } });
  const P = (/** @type {number} */ x) => texte.length + 1 + x;
  for (const s of lu.soldes) fait(P(s.pos), { libelle_imprime: s.titulaire, montant: s.montant, periode_imprimee: `31/12/${s.annee}`, champs: { etiquette: 'solde', sens: s.sens, taux: s.taux, position: P(s.pos) } });
  // lot B2-3-5a : imprimé seulement (les verdicts « à prouver » sont recalculés par lectureConventions depuis ces faits)
  for (const s of lu.soldesSansDate) fait(P(s.pos), { libelle_imprime: s.titulaire, champs: { etiquette: 'solde-sans-date', taux: s.taux } });
  for (const x of lu.interets) fait(P(x.pos), { libelle_imprime: x.titulaire, montant: x.montant, champs: { etiquette: 'interets', solde_position: P(x.soldePos), sens: x.sens } });
  for (const x of lu.interetsNonLus) fait(P(x.pos), { libelle_imprime: x.phrase, champs: x.titulaire ? { etiquette: 'interets-non-lu', titulaire: x.titulaire } : { etiquette: 'interets-non-lu' } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_CONVENTIONS), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_CONVENTIONS, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits : dénomination, année, soldes (titulaire, sens, montant), intérêts lus et intérêts à prouver (lot B2-3-5a : au plus
 * une entrée par titulaire, priorité « phrase non lue » puis « rémunéré sans montant lu » ; une entrée sans titulaire par phrase non rattachée).
 * @param {[string, any][]} faits
 * @returns {{ du: string | null, au: string | null, denomination: string | null, annee: string | null, soldes: { cle: string, titulaire: string, sens: string, montant: number }[],
 *   interets: { cle: string, titulaire: string, montant: number, sens: string, cleSolde: string }[], interetsAProuver: { cle: string, titulaire: string | null, raison: string }[] }}
 */
export function lectureConventions(faits) {
  const d = faits.find(([, v]) => v.champs && v.champs.etiquette === 'denomination');
  const de = (/** @type {string} */ e) => faits.filter(([, v]) => v.champs && v.champs.etiquette === e);
  const s = de('solde');
  const annees = new Set(s.map(([, v]) => String(v.periode_imprimee).slice(6)));
  const annee = annees.size === 1 ? [...annees][0] : null;
  const T = (/** @type {any} */ x) => String(x || '').replace(/\s+/g, ' ').trim().toUpperCase();
  /** @type {{ cle: string, titulaire: string | null, raison: string }[]} */ const interetsAProuver = [];
  const vus = new Set();
  for (const [k, v] of de('interets-non-lu')) {
    const t = v.champs.titulaire ? T(v.champs.titulaire) : null;
    if (t === null) interetsAProuver.push({ cle: k, titulaire: null, raison: RAISONS_INTERETS.nonLue });
    else if (!vus.has(t)) { vus.add(t); interetsAProuver.push({ cle: k, titulaire: String(v.champs.titulaire), raison: RAISONS_INTERETS.nonLue }); }
  }
  /** @type {{ cle: string, titulaire: string, montant: number, sens: string, cleSolde: string }[]} */ const interets = [];
  for (const [k, v] of de('interets')) {
    const sol = s.find(([, w]) => w.champs.position === v.champs.solde_position && T(w.libelle_imprime) === T(v.libelle_imprime) && w.champs.taux);
    const t = T(v.libelle_imprime);
    if (!sol) { if (!vus.has(t)) { vus.add(t); interetsAProuver.push({ cle: k, titulaire: String(v.libelle_imprime), raison: RAISONS_INTERETS.nonLue }); } continue; }
    if (vus.has(t)) continue;
    interets.push({ cle: k, titulaire: String(v.libelle_imprime), montant: v.montant, sens: String(v.champs.sens), cleSolde: sol[0] });
  }
  const avecInterets = new Set(de('interets').map(([, v]) => T(v.libelle_imprime)));
  for (const [k, v] of [...s, ...de('solde-sans-date')]) {
    const t = T(v.libelle_imprime);
    if (v.champs.taux && !avecInterets.has(t) && !vus.has(t)) { vus.add(t); interetsAProuver.push({ cle: k, titulaire: String(v.libelle_imprime), raison: RAISONS_INTERETS.sansMontant }); }
  }
  // un titulaire à prouver n'a aucun montant retenu
  const bloques = new Set(interetsAProuver.filter((x) => x.titulaire !== null).map((x) => T(x.titulaire)));
  return { du: annee ? `${annee}-01-01` : null, au: annee ? `${annee}-12-31` : null, denomination: d ? String(d[1].libelle_imprime) : null, annee,
    soldes: s.map(([k, v]) => ({ cle: k, titulaire: String(v.libelle_imprime), sens: v.champs.sens, montant: v.montant })),
    interets: interets.filter((x) => !bloques.has(T(x.titulaire))), interetsAProuver };
}

/** raisons des intérêts à prouver (lot B2-3-5a) */
export const RAISONS_INTERETS = {
  nonLue: 'phrase d\'intérêts non lue en entier (format, place ou plusieurs phrases pour un même associé)',
  sansMontant: 'associé rémunéré sans montant d\'intérêts lu',
};
