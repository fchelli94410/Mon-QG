// Lot reprise-n1-1 (règle 7 bis de Franck, 24/12/2026 ; choix « a-nouveau-repris-bilan-approuve » de config/decisions-compta.json) : une ligne
// d'à-nouveau d'une société est « repris-n-1 » (reprise des comptes N-1 approuvés, jamais « prouve ») si A) le PV lu approuve ces comptes, B) elle
// égale le FEC N-1, C) sa case 2033-A de la plaquette est égale à l'euro, D) sa ligne imprimée du « Détail de l'Actif » ou « du Passif » est égale
// (ou aucune ligne à son libellé, et elle est seule dans sa case), E) elle n'est pas un tiers parmi plusieurs, F) aucune pièce ne la contredit.
// Un doute = « a-prouver » avec sa raison. Fonction pure, jamais d'exception. Appelée par compta/faits/journal-entite.js (lot reprise-n1-2). Cas : docs/lancements/LOT-reprise-n1-1.json.
import { aNouveauxDuFec } from '../faits/journal.js';
import { liasseN1Entite } from '../faits/inventaire-entite.js';
import { arrondiEuro } from './liasse.js';

export const REPRIS = 'repris-n-1';
/** la décision porte sur une seule ouverture */
export const EXERCICES_REPRIS = Object.freeze([2025]);
const objet = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** objet simple dont chaque valeur est un texte non vide (vide permis : rien à dire) @param {any} x */
const textes = (x) => objet(x) && Object.getPrototypeOf(x) === Object.prototype && Object.values(x).every((v) => typeof v === 'string' && v.trim() !== '');
/** lettres et chiffres seuls, sans accent ni casse : le texte du PDF coupe des mots et perd des accents @param {any} t */
const serre = (t) => String(t || '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const milliers = (/** @type {number} */ n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
/** montant tel qu'imprimé : négatif entre parenthèses @param {number} n euros */
const imprime = (n) => (n < 0 ? `(${milliers(-n)})` : milliers(n));
/** 2033-A : cases de l'actif avant 120, du passif à partir de 120 @param {string} k */
const cote = (k) => (Number(k) < 120 ? 'actif' : 'passif');

/** « 700 -100,00(700)… » : compte soldé dans l'année, le montant imprimé est celui de l'an d'avant @param {string} reste */
const soldee = (reste) => { const m = /^(\d[\d ]*?) -100,00 ?\((\d[\d ]*)\)/.exec(reste); return !!m && m[1] === m[2]; };

/** suite d'une ligne après un libellé (espaces, accents et ponctuation ignorés dans le libellé seulement), ou null @param {string} ligne @param {string} lib libellé serré */
function apresLibelle(ligne, lib) {
  let i = 0, n = 0;
  for (; i < ligne.length && n < lib.length; i++) { const c = serre(ligne[i]); if (!c) continue; if (!lib.startsWith(c, n)) return null; n += c.length; }
  return n === lib.length ? ligne.slice(i).replace(/^(?:\s*\))+|^[^\sA-Za-z0-9(]+/, '') : null;
}

/**
 * Lignes imprimées d'un compte dans une section du détail. trouvees : rangs des lignes au montant attendu ; autres : rangs des lignes au même
 * libellé suivi d'un autre montant ; soldees : rangs des lignes d'un compte soldé dans l'année (seul l'an d'avant est imprimé) ; doute : nombre plus grand que la ligne pourrait imprimer (« 583583 » imprimé en deux groupes), null sans doute.
 * @param {{ lib: string, montant: number, collectif: boolean }} k montant en euros, signé comme imprimé @param {string[]} lignes
 * @returns {{ trouvees: number[], autres: number[], soldees: number[], doute: number | null }}
 */
export function chercherAuDetail(k, lignes) {
  const lib = serre(k.lib), attendu = imprime(k.montant), r = { trouvees: /** @type {number[]} */ ([]), autres: /** @type {number[]} */ ([]), soldees: /** @type {number[]} */ ([]), doute: /** @type {number | null} */ (null) };
  if (!lib) return r;
  lignes.forEach((l, rang) => {
    let suite = apresLibelle(l.normalize('NFC').replace(/\s+/g, ' '), lib);
    if (suite === null) return;
    // seul écart permis au libellé d'un compte collectif : pluriel, puis sens et monnaie
    if (k.collectif) suite = suite.replace(/^S/i, '').replace(/^\s+(?:CREDIT|DEBIT)(?:\s+EURS?)?(?=\s)/i, '');
    if (/^[^\d]*[A-Za-z]/.test(suite)) return; // autre libellé, plus long
    if (!/^ \(?\d/.test(suite)) { r.autres.push(rang); return; } // nombre collé, précédé d'un tiret ou absent
    const reste = suite.trimStart();
    // variation de cent pour cent, ou montant suivi de son opposé : il peut être celui de l'année d'avant, colonne de l'année vide
    const apres = reste.slice(attendu.length), oppose = imprime(-k.montant);
    const videe = /100,00/.test(reste) || apres.startsWith(` ${oppose}`);
    if (!reste.startsWith(attendu) || !/^(?: |$)/.test(apres) || videe) { (soldee(reste) ? r.soldees : r.autres).push(rang); return; }
    r.trouvees.push(rang);
    const colle = k.montant < 0 ? null : /^ (\d{3})(?![\d,])|^ (\d{3})(?=\d)/.exec(apres);
    if (colle) r.doute = Number(`${k.montant}${colle[1] || colle[2]}`);
  });
  return r;
}

/** lignes des deux sections de détail d'une plaquette (texte brut du PDF), ou la raison du refus @param {any} texte @param {number} an */
export function sectionsDuDetail(texte, an) {
  /** @type {Record<string, string[]>} */ const out = {};
  const lignes = String(texte || '').split(/\r?\n/).map((x) => x.trim());
  for (const [nom, titre, fin] of [['actif', "DETAILDELACTIF", 'TOTAL DU BILAN ACTIF'], ['passif', 'DETAILDUPASSIF', 'TOTAL DU BILAN PASSIF']]) {
    const debuts = lignes.flatMap((x, i) => (serre(x) === titre ? [i] : [])), fins = lignes.flatMap((x, i) => (x.startsWith(fin) ? [i] : []));
    if (!debuts.length || fins.length !== 1 || debuts.some((i) => i > fins[0])) return { raison: `détail du bilan N-1 (${nom}) absent, double ou sans son total` };
    const bloc = lignes.slice(debuts[0], fins[0]), dates = bloc.flatMap((x) => { const m = /exprimé en euros\s+(\d\d\/\d\d\/\d{4})/.exec(x); return m ? [m[1]] : []; });
    if (dates.length !== debuts.length || dates.some((x) => x !== `31/12/${an - 1}`)) return { raison: `détail du bilan N-1 (${nom}) d'un autre exercice ou sans date` };
    out[nom] = bloc;
  }
  return { raison: null, actif: out.actif, passif: out.passif };
}

/**
 * @param {{ an: number, lignes: any[], fec: any[], libelles: Record<string, string>, reprise: Record<string, string>, banques: string[], affectation: any, liasse: any,
 *   plaquette: any, regles: any, resultat: { benefice: string, perte: string }, contredits: Record<string, string> }} e
 *   lignes : à-nouveaux du journal (compte déjà renommé, aux, debit, credit) ; fec : faits du FEC N-1 ; libelles : compte du FEC → libellé ; reprise : comptes
 *   renommés ; banques : comptes de l'appli suivis par relevé ; affectation : statut de affectationN1 ; liasse : jeu de la plaquette N-1 ;
 *   plaquette : { sha, texte, complet, tronque } ; contredits : compte de l'appli → raison lue sur une pièce
 * @returns {{ lignes: { compte: string, aux: string | null, statut: string, raison: string | null }[], manques: string[], ecarts: string[], raison: string | null,
 *   compteurs: { reprises: number, a_prouver: number, non_jugees: number } }} manques et ecarts bloquent aussi
 */
export function jugerRepriseN1(e) {
  const x = objet(e) ? e : /** @type {any} */ ({});
  const lignes = (Array.isArray(x.lignes) ? x.lignes : []).map((l) => (objet(l) ? l : {}));
  const banques = new Set((Array.isArray(x.banques) ? x.banques : []).map(String));
  /** @param {(l: any, i: number) => string | null} raisonDe @param {{ manques: string[], ecarts: string[], raison: string | null }} plus */
  const finir = (raisonDe, plus) => {
    const out = lignes.map((l, i) => {
      const t = { compte: String(l.compte || ''), aux: l.aux ? String(l.aux) : null };
      if (banques.has(t.compte)) return { ...t, statut: 'non-jugee', raison: null };
      const raison = raisonDe(l, i);
      return { ...t, statut: raison ? 'a-prouver' : REPRIS, raison };
    });
    const n = (/** @type {string} */ s) => out.filter((y) => y.statut === s).length;
    return { lignes: out, ...plus, compteurs: { reprises: n(REPRIS), a_prouver: n('a-prouver'), non_jugees: n('non-jugee') } };
  };
  const refus = (/** @type {string} */ raison) => finir(() => raison, { manques: [], ecarts: [], raison });
  try { return juger(x, lignes, banques, finir, refus); } catch { return refus('comptes N-1 illisibles : à-nouveaux non comparés'); }
}

/** @param {any} x @param {any[]} lignes @param {Set<string>} banques @param {any} finir @param {(raison: string) => any} refus */
function juger(x, lignes, banques, finir, refus) {
  const { an, fec, plaquette, liasse } = x;
  if (!EXERCICES_REPRIS.includes(an)) return refus('reprise des comptes N-1 décidée pour l\'ouverture 2025 seulement');
  if (!Array.isArray(x.banques) || !objet(x.libelles) || !objet(x.regles) || !objet(x.resultat) || !textes(x.reprise)) return refus('réglages de la reprise N-1 illisibles');
  if (!textes(x.contredits)) return refus('liste des pièces qui contredisent un solde illisible : aucun solde repris');
  // A : comptes N-1 approuvés (PV lu, résultat égal à celui de l'ouverture)
  if (!objet(x.affectation) || x.affectation.statut !== 'prouve') return refus(`comptes N-1 non reconnus approuvés : ${(objet(x.affectation) && x.affectation.raison) || 'PV non lu'}`);
  if (!Array.isArray(fec) || !fec.length) return refus('FEC de l\'exercice précédent absent');
  if (!objet(liasse) || !Array.isArray(liasse.a_prouver) || !objet(liasse.cases)) return refus('plaquette de l\'exercice précédent non rangée ou illisible');
  if (!objet(plaquette) || typeof plaquette.texte !== 'string' || plaquette.complet !== true || plaquette.tronque !== false) return refus('texte de la plaquette N-1 absent ou incomplet');
  if (!plaquette.sha || !Array.isArray(liasse.docs) || liasse.docs.length !== 1 || !/^doc:[^:]+:./.test(String(liasse.docs[0])) || String(liasse.docs[0]).split(':')[1] !== plaquette.sha) return refus('texte de la plaquette N-1 d\'un autre document que ses cases lues');
  const detail = sectionsDuDetail(plaquette.texte, an);
  if (detail.raison) return refus(detail.raison);
  const nouveau = x.reprise, contredits = x.contredits;
  const nom = (/** @type {string} */ c) => String(nouveau[c] || c);
  const cloture = aNouveauxDuFec(fec);
  const bilan = liasseN1Entite([...cloture.map((o) => ({ general: o.compte, solde: o.debit - o.credit }))], liasse, x.regles, { resultat: x.resultat });
  if (!bilan.lue) return refus(`plaquette de l'exercice précédent non lue : ${bilan.raison}`);
  // total du passif (180) : différent ou non lu, ce ne sont peut-être pas les comptes de cette société, même si son capital est égal
  if (!bilan.cases.some((/** @type {any} */ y) => y.case === '180' && y.etat === 'egale')) return refus('total du bilan N-1 (case 180) différent du FEC, ou non lu : peut-être les comptes d\'une autre société');

  // comptes généraux de la clôture : solde, tiers, case, ligne imprimée
  /** @type {Map<string, any>} */ const comptes = new Map();
  for (const o of cloture) {
    const c = comptes.get(o.compte) || { compte: o.compte, solde: 0, tiers: 0, collectif: !!o.aux };
    c.solde += o.debit - o.credit; c.tiers += 1; comptes.set(o.compte, c);
  }
  /** @type {Map<string, any[]>} */ const parCase = new Map();
  for (const c of comptes.values()) {
    c.case = (/** @type {Record<string, string>} */ (bilan.parGeneral))[c.compte] || null;
    if (!c.case) continue;
    c.cote = cote(c.case); c.montant = arrondiEuro(c.cote === 'actif' ? c.solde : -c.solde);
    c.lib = x.libelles[c.compte]; c.lu = chercherAuDetail({ lib: c.lib, montant: c.montant, collectif: c.collectif }, /** @type {any} */ (detail)[c.cote]);
    parCase.set(c.case, [...(parCase.get(c.case) || []), c]);
  }
  // une ligne imprimée ne sert qu'à un libellé ; au même libellé et au même montant, autant de lignes que de comptes
  const cle = (/** @type {any} */ c) => `${c.cote}|${serre(c.lib)}|${c.montant}`;
  /** @type {Map<string, Set<string>>} */ const prises = new Map();
  /** @type {Map<string, number>} */ const semblables = new Map();
  for (const c of comptes.values()) if (c.case) {
    semblables.set(cle(c), (semblables.get(cle(c)) || 0) + 1);
    for (const r of c.lu.trouvees) prises.set(`${c.cote}|${r}`, (prises.get(`${c.cote}|${r}`) || new Set()).add(cle(c)));
  }
  for (const c of comptes.values()) if (c.case) c.trouve = c.montant !== 0 && c.lu.trouvees.length >= /** @type {number} */ (semblables.get(cle(c))) && c.lu.trouvees.every((/** @type {number} */ r) => /** @type {Set<string>} */ (prises.get(`${c.cote}|${r}`)).size === 1);
  /** montant entre parenthèses, premier de sa ligne, qu'aucun compte n'explique : des lignes de la section peuvent se compenser @param {string} s */
  const negatifInconnu = (s) => /** @type {any} */ (detail)[s].some((/** @type {string} */ l, /** @type {number} */ r) => /[^\d\s(]\s*\(\d/.test(l) && !prises.has(`${s}|${r}`));
  /** ligne du même libellé, à un autre montant, qu'aucun compte n'explique (celle d'un autre compte soldé dans l'année ne gêne pas un compte trouvé) @param {any} c */
  const autreMontant = (c) => [...c.lu.autres, ...(c.trouve ? [] : c.lu.soldees)].some((/** @type {number} */ r) => !prises.has(`${c.cote}|${r}`));

  const comptesResultat = new Set([x.resultat.benefice, x.resultat.perte].map(String));

  const ATTENTE = 'compte 47 : jamais repris, chaque ligne se juge à part';
  /** raison qui empêche la reprise d'un compte de la clôture, null = égal partout @param {any} c */
  const raisonCompte = (c) => {
    if (/^47/.test(c.compte)) return ATTENTE;
    if (!/^[1-5]/.test(c.compte)) return 'compte hors des classes du bilan';
    if (!c.case) return 'compte sans case unique au bilan N-1';
    const k = bilan.cases.find((/** @type {any} */ y) => y.case === c.case);
    if (!k || k.etat !== 'egale') return k && k.etat === 'ecart' ? `case ${c.case} différente au bilan N-1 approuvé` : `case ${c.case} du bilan N-1 absente, nulle, non lue ou non comparée`;
    if (c.tiers > 1) return 'détail par tiers non imprimé au bilan N-1 (somme seulement)';
    if (c.montant === 0) return 'solde de moins d’un demi-euro : rien à comparer au bilan N-1';
    const voisins = /** @type {any[]} */ (parCase.get(c.case));
    // résultat calculé des classes 6 et 7 : pas de libellé au FEC, sa case suffit s'il y est seul
    if (!serre(c.lib)) return comptesResultat.has(c.compte) && voisins.length === 1 ? null : 'libellé du compte absent du FEC N-1';
    if (autreMontant(c)) return `ligne « ${c.lib} » imprimée au détail du bilan N-1 avec un autre montant, ou sans montant lisible`;
    if (!c.trouve) {
      return voisins.length === 1 && !c.lu.trouvees.length ? null : `ligne « ${c.lib} » absente du détail du bilan N-1, ou pas à ce compte seul`;
    }
    // « 583583 » imprimé en deux groupes : nombre plus grand possible ; exclu s'il dépasse la case (comptes de même signe), sinon permis pour un seul compte de la case
    if (c.lu.doute === null) return null;
    const possible = (/** @type {any} */ y) => y.lu.doute !== null && !(voisins.every((z) => z.montant >= 0) && !negatifInconnu(c.cote) && y.lu.doute > Math.abs(k.liasse));
    if (!possible(c) || (voisins.filter(possible).length === 1 && voisins.every((y) => y.trouve))) return null;
    return `ligne « ${c.lib} » du détail du bilan N-1 lisible de deux façons`;
  };
  /** @type {Map<string, string | null>} */ const raisons = new Map();
  for (const c of comptes.values()) { const n = nom(c.compte), r = raisonCompte(c); if (r || !raisons.has(n)) raisons.set(n, raisons.get(n) || r); }

  // B : chaque ligne du journal est une ligne de la clôture N-1, une seule fois, au centime
  const empreinte = (/** @type {any} */ l) => `${l.compte}|${l.aux || ''}|${l.debit}|${l.credit}`;
  /** @type {Map<string, number>} */ const attendues = new Map();
  for (const o of cloture) { const k = empreinte({ ...o, compte: nom(o.compte) }); attendues.set(k, (attendues.get(k) || 0) + 1); }
  const egales = lignes.map((l) => { const k = empreinte(l), n = attendues.get(k) || 0; if (n) attendues.set(k, n - 1); return n > 0 && Number.isSafeInteger(l.debit) && Number.isSafeInteger(l.credit); });
  const faux = new Set(lignes.filter((l, i) => !egales[i]).map((l) => String(l.compte)));
  const presents = new Set(lignes.map((l) => String(l.compte)));
  for (const [k, n] of attendues) if (n) faux.add(k.split('|')[0]);
  const manques = [...new Set(cloture.map((o) => nom(o.compte)))].filter((c) => !presents.has(c)).sort();
  const ecarts = bilan.cases.filter((/** @type {any} */ c) => c.etat === 'ecart').map((/** @type {any} */ c) => c.case).sort();
  return finir((/** @type {any} */ l) => {
    const c = String(l.compte);
    if (/^47/.test(c)) return ATTENTE;
    if (!/^[1-5]/.test(c)) return 'compte hors des classes du bilan (classe 6 à 9 ou illisible)';
    if (faux.has(c)) return 'à-nouveau différent du FEC de l\'exercice précédent';
    if (contredits[c]) return `contredit par une pièce lue : ${contredits[c]}`;
    return raisons.has(c) ? raisons.get(c) : 'compte absent du FEC de l\'exercice précédent';
  }, { manques, ecarts, raison: null });
}
