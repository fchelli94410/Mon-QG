// Module à part de compta/faits/liasse-cases.js (dont l'empreinte fait la version du juge de la plaquette, VERSION_JUGE_IS) : le compteur
// « N sur N » de liasse-cases.js est inchangé ; ce module ajoute à côté le champ etape38. Fonctions pures, aucune valeur propre à une société.
import { createRequire } from 'node:module';
import { LIASSE_CASES, idCase } from './liasse-cases.js';
import { lirePreuvePv } from './od-fin.js';
import { lireSegmentReleveCc } from './cc-sci.js';
const req = createRequire(import.meta.url);

// Lot chelsy-c2-compteur (28/12/2026, fiche docs/lancements/LOT-chelsy-c2-compteur.json, avis avant code M1 à M6) : étape 38 =
// justes / en attente d'un papier NOMMÉ / bloquantes. Règle 2 des 8 règles (28/12) : un papier manquant ne bloque la fin d'aucune
// étape, il est mis en attente. Papier nommé = liste FERMÉE config/liasse-attente.json, COMMUNE à toutes les sociétés.
const CLES_ATTENTE = ['version', 'papiers', 'contextes'];
/** lot chelsy-qp-preuve-pv-1 (avis M1) : reconnaisseurs NOMMÉS, connus du code, d'un segment variable rendu par une fonction du code ; la
 * config cite un nom (inconnu = erreur), jamais une regex. Chaque reconnaisseur reconstruit le texte par la fonction qui le fabrique. */
export const RECONNAISSEURS = Object.freeze({ 'preuve-pv-sci': (/** @type {string} */ s) => lirePreuvePv(s) !== null,
  // lot chelsy-cc-sci-3 : segment « relevé lu » de la raison d'une quote-part (cc-sci.js › segmentReleveCc, reconnu en le reconstruisant)
  'releve-cc-sci': (/** @type {string} */ s) => lireSegmentReleveCc(s) !== null });
const CLES_RECONNU = ['id', 'reconnaisseur', 'papiers', 'source'];
/**
 * Contrôle la liste des papiers (erreur claire au chargement : le robot échoue sans écrire de jeu, jamais une liste fausse en silence).
 * @param {any} d @returns {{ version: string, papiers: { id: string, papier: string, source: string, motifs: string[], cas_piece_manque?: string[], re: RegExp[] }[], contextes: any[] }}
 */
export function verifierAttente(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('liasse-attente : fichier illisible');
  for (const k of Object.keys(d)) if (!k.startsWith('_') && !CLES_ATTENTE.includes(k)) throw new Error(`liasse-attente : clé inconnue (${k}) : une seule liste pour toutes les sociétés`);
  if (typeof d.version !== 'string' || !d.version.trim()) throw new Error('liasse-attente : version absente');
  if (!Array.isArray(d.papiers) || !d.papiers.length) throw new Error('liasse-attente : papiers absents');
  if (!Array.isArray(d.contextes)) throw new Error('liasse-attente : contextes absents');
  const vus = new Set();
  const papiers = d.papiers.map((/** @type {any} */ p) => {
    if (!p || typeof p.id !== 'string' || !/^P-[A-Z0-9-]+$/.test(p.id)) throw new Error(`liasse-attente : id illisible (${p && p.id})`);
    if (vus.has(p.id)) throw new Error(`liasse-attente : papier en double (${p.id})`);
    vus.add(p.id);
    if (typeof p.papier !== 'string' || !p.papier.trim()) throw new Error(`liasse-attente : papier vide (${p.id})`);
    if (typeof p.source !== 'string' || !p.source.trim()) throw new Error(`liasse-attente : source vide (${p.id})`);
    if (!Array.isArray(p.motifs) || !p.motifs.length) throw new Error(`liasse-attente : motif absent (${p.id})`);
    const re = p.motifs.map((/** @type {any} */ m) => {
      if (typeof m !== 'string' || !m.startsWith('^') || !m.endsWith('$')) throw new Error(`liasse-attente : motif non ancré (${p.id})`);
      try { return new RegExp(m, 'u'); } catch { throw new Error(`liasse-attente : motif invalide (${p.id})`); }
    });
    if (p.cas_piece_manque !== undefined && !(Array.isArray(p.cas_piece_manque) && p.cas_piece_manque.every((/** @type {any} */ c) => typeof c === 'string' && c.trim()))) throw new Error(`liasse-attente : cas_piece_manque illisible (${p.id})`);
    return { ...p, re };
  });
  // lot liasse-attente-cases-2 : contexte lié = textes exacts + papiers permis ; il ne compte jamais comme papier et ne vaut que si un de
  // ses papiers est sur la même case ; textes vides, papier permis inconnu, texte en double ou texte qui serait un papier = erreur
  const vusTextes = new Set(), idsCtx = new Set(), vusReco = new Set();
  const contextes = d.contextes.map((/** @type {any} */ c) => {
    if (!c || typeof c.id !== 'string' || !/^C-[A-Z0-9-]+$/.test(c.id)) throw new Error(`liasse-attente : contexte illisible (${c && c.id})`);
    if (idsCtx.has(c.id)) throw new Error(`liasse-attente : contexte en double (${c.id})`);
    idsCtx.add(c.id);
    // lot chelsy-qp-preuve-pv-1 : contexte lié reconnu par un reconnaisseur nommé : clés fermées, nom connu, papiers permis connus, une fois
    if (c.reconnaisseur !== undefined) {
      for (const k of Object.keys(c)) if (!CLES_RECONNU.includes(k)) throw new Error(`liasse-attente : clé inconnue dans un contexte reconnu (${c.id} : ${k})`);
      if (typeof c.reconnaisseur !== 'string' || !Object.hasOwn(RECONNAISSEURS, c.reconnaisseur)) throw new Error(`liasse-attente : reconnaisseur inconnu du code (${c.id})`);
      if (vusReco.has(c.reconnaisseur)) throw new Error(`liasse-attente : reconnaisseur en double (${c.id})`);
      vusReco.add(c.reconnaisseur);
      if (typeof c.source !== 'string' || !c.source.trim()) throw new Error(`liasse-attente : source vide (${c.id})`);
      if (!Array.isArray(c.papiers) || !c.papiers.length) throw new Error(`liasse-attente : contexte lié sans papier permis (${c.id})`);
      for (const x of c.papiers) if (!vus.has(x)) throw new Error(`liasse-attente : papier permis inconnu (${c.id} : ${x})`);
      return { ...c, reconnait: RECONNAISSEURS[/** @type {keyof typeof RECONNAISSEURS} */ (c.reconnaisseur)] };
    }
    if (c.textes === undefined && c.papiers === undefined) {
      if (typeof c.forme !== 'string' || !c.forme.trim()) throw new Error(`liasse-attente : contexte sans forme ni textes (${c.id})`);
      return c;
    }
    if (!Array.isArray(c.textes) || !c.textes.length || !c.textes.every((/** @type {any} */ t) => typeof t === 'string' && t.trim())) throw new Error(`liasse-attente : contexte lié sans texte lisible (${c.id})`);
    if (!Array.isArray(c.papiers) || !c.papiers.length) throw new Error(`liasse-attente : contexte lié sans papier permis (${c.id})`);
    for (const x of c.papiers) if (!vus.has(x)) throw new Error(`liasse-attente : papier permis inconnu (${c.id} : ${x})`);
    for (const t of c.textes) {
      if (vusTextes.has(t)) throw new Error(`liasse-attente : texte de contexte en double (${c.id})`);
      vusTextes.add(t);
      if (papiers.some((p) => p.re.some((r) => r.test(t)))) throw new Error(`liasse-attente : texte de contexte qui est aussi un papier (${c.id})`);
    }
    return c;
  });
  return { version: d.version, papiers, contextes };
}

export const LIASSE_ATTENTE = verifierAttente(req('../../config/liasse-attente.json'));

/**
 * Segments d'une raison : coupée sur « ; » hors parenthèses et guillemets (profondeur 0). Raison non texte, vide, ou segment vide = null
 * (illisible, donc bloquante). @param {unknown} raison @returns {string[] | null}
 */
export function decouperRaison(raison) {
  if (typeof raison !== 'string' || !raison.trim()) return null;
  /** @type {string[]} */ const out = [];
  let prof = 0, cour = '';
  for (const ch of raison) {
    if (ch === '(' || ch === '«') prof++;
    else if ((ch === ')' || ch === '»') && prof > 0) prof--;
    if (ch === ';' && prof === 0) { out.push(cour.trim()); cour = ''; continue; }
    cour += ch;
  }
  out.push(cour.trim());
  return out.some((s) => !s) ? null : out;
}

const REF_COMPTE = /^(?:dépend de )?compte (\d+) à prouver$/u;
const REF_CASE = /^dépend de (\S+\|\S+) à prouver$/u;
/** gabarit d'un segment hors liste : nombres et identifiants de SCI retirés */
const gabarit = (/** @type {string} */ s) => s.replace(/\b(SCI|sci-n1?) [^:;]+? :/gu, '$1 <id> :').replace(/\d+/gu, '<n>');

/**
 * Jugement d'un papier manquant, commun au compteur de l'étape 38 et au journal d'une société (lot valider-societe-2) :
 * juger = une raison ; jambe = une ligne à prouver { num, compte, source, raison } (parCas : pièce nommée par son
 * cas) ; point = un élément de statuts ; compte = un compte de la balance. Bloque, ou en attente de papiers de la liste.
 * @param {{ journal?: any, comptes_a_prouver?: Record<string, string>, attente?: ReturnType<typeof verifierAttente>, horsListe?: Set<string> }} [contexte]
 */
export function jugerPapiers({ journal = null, comptes_a_prouver = {}, attente = LIASSE_ATTENTE, horsListe = new Set() } = {}) {
  const papierDe = (/** @type {string} */ s) => attente.papiers.find((p) => p.re.some((r) => r.test(s))) || null;
  const liesDe = (/** @type {string} */ s) => attente.contextes.find((c) => (Array.isArray(c.textes) && c.textes.includes(s)) || (typeof c.reconnait === 'function' && c.reconnait(s))) || null;
  // contexte C-ALTERNATIVE : parties du réglage comptes_a_prouver qui ne sont pas un papier, sous la forme « compte <n> : <partie> »
  const ctx = new Set();
  for (const [n, r] of Object.entries(comptes_a_prouver || {})) {
    const parts = decouperRaison(r);
    if (parts && /^\d+$/.test(n)) for (const p of parts) if (!papierDe(p)) ctx.add(`compte ${n} : ${p}`);
  }
  /**
   * un texte (segments de raison) : { bloque, papiers } ; refs = résolution des références (null : aucune référence permise) ;
   * n = compte dont le texte est la raison (balance ou jambe) : une partie de SON réglage sans « compte <n> : » vaut contexte (M-a)
   */
  const juger = (/** @type {unknown} */ raison, /** @type {((s: string) => { bloque: boolean, papiers: Set<string> } | null) | null} */ refs, /** @type {string | null} */ n = null) => {
    const segs = decouperRaison(raison);
    if (!segs) return { bloque: true, papiers: new Set(), lu: false };
    let bloque = false; const papiers = new Set(), directs = new Set(); /** @type {any[]} */ const lies = [];
    for (const s of segs) {
      const p = papierDe(s);
      if (p) { papiers.add(p.id); directs.add(p.id); continue; }
      const lie = liesDe(s);
      // lot chelsy-qp-preuve-pv-1 : un contexte reconnu vaut au plus une fois par raison ; le second segment n'est jamais classé
      if (lie && !(lie.reconnait && lies.includes(lie))) { lies.push(lie); continue; }
      if (ctx.has(s) || (n !== null && ctx.has(`compte ${n} : ${s}`))) continue;
      const r = refs ? refs(s) : null;
      if (r) { if (r.bloque) bloque = true; for (const x of r.papiers) papiers.add(x); continue; }
      bloque = true; horsListe.add(gabarit(s));
    }
    // lot liasse-attente-cases-2 : contexte lié sans un de ses papiers permis porté par un autre segment de la même raison = bloquant
    if (lies.some((c) => !c.papiers.some((/** @type {string} */ x) => directs.has(x)))) bloque = true;
    return { bloque: bloque || !papiers.size, papiers, lu: true };
  };
  // M2 / M3 : compte cité « à prouver » : causes = lignes à prouver du compte et statuts du journal qui le citent ; aucune cause = bloquant
  const parSource = new Map(((journal && journal.ecritures) || []).filter((/** @type {any} */ e) => e && e.pieceManque).map((/** @type {any} */ e) => [String(e.source), e.pieceManque]));
  // FAIBLE (relecture du 28/12) : statut de chaque jambe à prouver, lu dans les écritures (numéro + compte) ; seule « a-prouver » peut attendre
  /** @type {Map<string, string[]>} */ const statutsJambe = new Map();
  for (const e of (journal && journal.ecritures) || []) for (const y of (e && e.lignes) || []) if (y && !['prouve', 'reliee'].includes(y.statut)) {
    const k = `${e.num}|${y.compte}`; statutsJambe.set(k, [...(statutsJambe.get(k) || []), String(y.statut)]);
  }
  const parCas = (/** @type {any} */ m) => (m && typeof m.cas === 'string' ? attente.papiers.find((p) => (p.cas_piece_manque || []).includes(m.cas)) || null : null);
  const jambe = (/** @type {any} */ y) => {
    const sj = statutsJambe.get(`${y.num}|${y.compte}`) || [];
    if (!sj.length || sj.some((x) => x !== 'a-prouver')) return { bloque: true, papiers: new Set() }; // jambe introuvable, ou en écart, illisible, reprise… : bloquante
    // relecture 1 (G1) : pièce qui nomme son compte (compte d'attente, journal-entite.js poserPiecesAttente) = vaut pour la jambe de ce compte
    // seulement ; pièce sans compte (autres traitements) : lue pour l'écriture, comme avant
    const m = parSource.get(String(y.source)), pour = !m || m.compte === undefined || String(m.compte) === String(y.compte);
    const p = pour ? parCas(m) : null; return p ? { bloque: false, papiers: new Set([p.id]), parCas: true } : juger(y.raison, null, String(y.compte));
  };
  const point = (/** @type {any} */ s) => juger(`${s.quoi} : ${s.raison || 'à prouver'}`, null);
  /** @type {Map<string, { bloque: boolean, papiers: Set<string> }>} */ const memoCompte = new Map();
  const compte = (/** @type {string} */ n) => {
    if (memoCompte.has(n)) return /** @type {{ bloque: boolean, papiers: Set<string> }} */ (memoCompte.get(n));
    const non = { bloque: true, papiers: new Set() };
    const b = journal && journal.balance ? journal.balance[n] : null;
    if (!b || !['a-prouver', 'prouve'].includes(b.statut)) { memoCompte.set(n, non); return non; }
    const lignes = ((journal.controles && journal.controles.a_prouver) || []).filter((/** @type {any} */ y) => y && String(y.compte) === n);
    const sts = (journal.statuts || []).filter((/** @type {any} */ s) => s && s.statut !== 'prouve' && Array.isArray(s.comptes) && s.comptes.map(String).includes(n));
    const causes = [...lignes.map(jambe), ...sts.map(point),
    // M-a (relecture du 28/12) : raison posée sur la balance par le réglage comptes_a_prouver (journal-entite.js) = une cause du compte
    ...(typeof b.raison === 'string' && b.raison.trim() ? [juger(b.raison, null, n)] : [])];
    const r = causes.length ? { bloque: causes.some((c) => c.bloque), papiers: new Set(causes.flatMap((c) => [...c.papiers])) } : non;
    memoCompte.set(n, r); return r;
  };
  return { juger, jambe, point, compte };
}

/**
 * Étape 38 : chaque case de la liste = juste, en attente d'un papier nommé, ou bloquante ; justes + en_attente + bloquantes = total.
 * @param {Record<string, { statut: string, raison?: string | null }>} statuts @param {{ cases: { formulaire: string, case: string }[] }} [liste]
 * @param {{ journal?: any, comptes_a_prouver?: Record<string, string>, attente?: ReturnType<typeof verifierAttente> }} [contexte]
 */
export function compterEtape38(statuts, liste = LIASSE_CASES, { journal = null, comptes_a_prouver = {}, attente = LIASSE_ATTENTE } = {}) {
  statuts = statuts || {};
  /** @type {Set<string>} */ const horsListe = new Set(), { juger, compte } = jugerPapiers({ journal, comptes_a_prouver, attente, horsListe });
  const ids = liste.cases.map((c) => idCase(c.formulaire, c.case)), idsListe = new Set(ids);
  /** @type {Map<string, { bloque: boolean, papiers: Set<string> }>} */ const memo = new Map();
  const ENCOURS = { bloque: true, papiers: new Set() };
  const kase = (/** @type {string} */ id) => {
    const m = memo.get(id);
    if (m) return m; // une boucle rend ENCOURS : bloquant
    memo.set(id, ENCOURS);
    const st = statuts[id];
    let r;
    if (!st || st.statut !== 'a-prouver') r = { bloque: true, papiers: new Set() };
    else r = juger(st.raison, (s) => { const c = REF_COMPTE.exec(s); if (c) return compte(c[1]); const k = REF_CASE.exec(s); if (!k) return null; return idsListe.has(k[1]) ? kase(k[1]) : { bloque: true, papiers: new Set() }; }); // FAIBLE : case citée hors liste = bloquante
    memo.set(id, r); return r;
  };
  let nJ = 0, nA = 0; /** @type {string[]} */ const bloquantes = [];
  /** @type {Map<string, { cases: string[], cases_en_attente: string[] }>} */ const parPapier = new Map();
  for (const id of ids) {
    const st = statuts[id];
    if (st && st.statut === 'juste') { nJ++; continue; }
    const r = kase(id);
    for (const p of r.papiers) { const x = parPapier.get(p) || { cases: [], cases_en_attente: [] }; x.cases.push(id); if (!r.bloque) x.cases_en_attente.push(id); parPapier.set(p, x); }
    if (r.bloque) bloquantes.push(id); else nA++;
  }
  const papiers = attente.papiers.filter((p) => parPapier.has(p.id)).map((p) => ({ id: p.id, papier: p.papier, .../** @type {{ cases: string[], cases_en_attente: string[] }} */ (parPapier.get(p.id)) }));
  const nB = bloquantes.length;
  return { justes: nJ, en_attente: nA, bloquantes: nB, total: ids.length, affichage: `${nJ + nA} sur ${ids.length} (${nJ} justes, ${nA} en attente d'un papier, ${nB} bloquantes)`,
    papiers, bloquantes_ids: [...bloquantes].sort(), segments_hors_liste: [...horsListe].sort(), liste: attente.version };
}
