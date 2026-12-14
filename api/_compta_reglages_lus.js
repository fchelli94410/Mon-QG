// D136 (14/12/2026, lot R2, REG6-REG7) : ce que l'écran Réglages LIT sur les sources, au moment de l'ouverture (côté serveur).
// REG6 : IBAN et 4 derniers chiffres des cartes lus sur le dernier relevé PDF de chaque compte (ou de chaque sous-compte), dans le
// dossier des relevés déjà connu des réglages (api/_compta_reglages.js › registre). Méthode (la plus fiable, puis la plus rapide,
// puis la moins chère) : texte du PDF par le lecteur déjà utilisé partout (api/_compta.js › texteDe, unpdf, gratuit, mis en cache),
// 3 lectures à la fois, 15 s au plus ; aucun robot, aucun workflow, aucune API payante. Rien n'est écrit nulle part : les valeurs
// vont seulement dans la réponse de l'écran (connexion exigée). Le dépôt est public : jamais d'IBAN ni de numéro de carte ici, dans
// les tests (données fictives) ni dans les journaux (aucun console.log).
// Règles (rien deviné) : un IBAN n'est gardé que s'il suit le mot « IBAN », que sa clé est juste (api/_formats.js) et qu'il est seul
// de son espèce sur le relevé ; une carte seulement écrite masquée (« CARTE X1234 », « CB ****1234 », « •••• 1234 ») ; jamais une
// valeur prise sur le relevé d'un autre compte. REG7 : dernier passage d'un site du robot du PC (qg_etat « sites:releves »).
import { FORMATS } from './_formats.js';
import { PAS_COMPTE_DEPENSES } from './_lmnp.js';
import { siteParAdresse, derniereConfirmation } from './_sites.js';

const LONGUEURS = { FR: 27, MC: 27, DE: 22, BE: 16, ES: 24, IT: 27, LU: 20, NL: 18, PT: 25, CH: 21, GB: 22, IE: 22, AT: 20, LT: 20 };
const plat = (/** @type {any} */ t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** REG6 : IBAN écrit après le mot « IBAN » sur un relevé. @param {string} texte @returns {{ iban: string|null, raison?: string }} */
export function ibanDuReleve(texte) {
  const vus = new Set();
  let cleFausse = false;
  for (const m of String(texte || '').matchAll(/\bIBAN\b\s*:?\s*([A-Z]{2}\d{2}(?: ?[A-Z0-9]{1,4}){2,9})/gi)) {
    const c = m[1].replace(/\s/g, '').toUpperCase();
    const lg = /** @type {any} */ (LONGUEURS)[c.slice(0, 2)];
    // le texte du PDF colle parfois le mot suivant (« … 606 BIC ») : longueur du pays si connue, sinon la plus longue valeur juste
    const essais = lg ? [c.slice(0, lg)] : Array.from({ length: Math.max(0, c.length - 14) }, (_, i) => c.slice(0, c.length - i));
    const bon = essais.find((x) => FORMATS.iban(x) === null);
    if (bon) vus.add(bon); else cleFausse = true;
  }
  if (vus.size === 1) return { iban: [...vus][0] };
  if (vus.size > 1) return { iban: null, raison: `plusieurs IBAN sur le relevé (${vus.size}) : aucun choisi` };
  return { iban: null, raison: cleFausse ? 'IBAN du relevé illisible (clé fausse)' : 'aucun IBAN écrit après « IBAN » sur le relevé' };
}

/** REG6 : 4 derniers chiffres des cartes écrites masquées sur le relevé, dans l'ordre où elles paraissent. @param {string} texte */
export function cartesDuReleve(texte) {
  const t = String(texte || '');
  const trouve = [];
  const motifs = [/\bCARTE\s+X(\d{4})\b/gi, /\bCB\s*[*•X]{2,}\s?(\d{4})\b/gi, /(?:[•*]{4}|X{4})(?:[\s-]?(?:[•*]{4}|X{4})){0,3}[\s-]?(\d{4})\b/g];
  for (const re of motifs) for (const m of t.matchAll(re)) trouve.push({ i: m.index || 0, fin: m[1] });
  const vus = new Set();
  return trouve.sort((a, b) => a.i - b.i).map((x) => x.fin).filter((f) => !vus.has(f) && vus.add(f));
}

/** Dernier relevé PDF d'une liste OneDrive (nom qui commence par la date), épargne et titres écartés, filtre du sous-compte.
 * @param {any[]} items @param {string|null} [filtre] */
export function choisirReleve(items, filtre = null) {
  const f = filtre ? plat(filtre) : null;
  const ok = (items || []).filter((it) => it && it.file && /\.pdf$/i.test(it.name) && !PAS_COMPTE_DEPENSES.test(it.name) && (!f || plat(it.name).includes(f)));
  return ok.sort((a, b) => String(b.name).localeCompare(String(a.name)))[0] || null;
}

/** Relevés à lire : un par compte, ou un par sous-compte (filtre = son nom ; société : le motif de son relevé dans les réglages).
 * @param {any[]} comptes fiches de registre() @param {{ societes: any[] }} o */
export function cibles(comptes, { societes }) {
  const L = [];
  for (const c of comptes || []) {
    if (!c || !c.dossier) continue;
    const soc = c.societe ? (societes || []).find((s) => s.id === c.societe) : null;
    const motifs = new Map((((soc && soc.releves && soc.releves.comptes) || [])).map((/** @type {any} */ x) => [x.nom || x.compte, x.motif || null]));
    const sous = c.sousComptes || [];
    if (!sous.length) L.push({ compte: c.id, sous: null, filtre: null, dossier: c.dossier });
    for (const s of sous) L.push({ compte: c.id, sous: s.nom, filtre: soc ? (motifs.get(s.nom) || s.nom) : s.nom, dossier: c.dossier });
  }
  return L;
}
const cle = (/** @type {{ compte: string, sous: string|null }} */ x) => (x.sous ? `${x.compte}|${x.sous}` : x.compte);

/** REG6 : lecture des relevés (3 à la fois, budget en ms). lister(dossier) → items OneDrive ou null ; texte(item) → texte du PDF.
 * @param {any[]} comptes @param {{ an: number, lister: (d: string) => Promise<any[]|null>, texte: (it: any) => Promise<string>, societes: any[], ms?: number }} o */
export async function lireComptes(comptes, { an, lister, texte, societes, ms = 15000 }) {
  const fin = Date.now() + ms;
  /** @type {Record<string, any>} */
  const res = {};
  const file = cibles(comptes, { societes });
  const un = async (/** @type {any} */ t) => {
    const essais = [`${t.dossier}/${an}`, `${t.dossier}/${an - 1}`, t.dossier];
    let it = null;
    for (const d of essais) { if (Date.now() > fin) break; it = choisirReleve(await lister(d).catch(() => null) || [], t.filtre); if (it) break; }
    if (!it) { res[cle(t)] = { iban: null, cartes: [], releve: null, raison: Date.now() > fin ? 'lecture trop longue : rouvrir l’écran' : `aucun relevé PDF${t.filtre ? ` « ${t.filtre} »` : ''} dans ${t.dossier} (${an}, ${an - 1}) : déposer le dernier relevé` }; return; }
    if (Date.now() > fin) { res[cle(t)] = { iban: null, cartes: [], releve: it.name, raison: 'lecture trop longue : rouvrir l’écran' }; return; }
    let tx = '';
    try { tx = await texte(it); } catch (e) { res[cle(t)] = { iban: null, cartes: [], releve: it.name, raison: `relevé illisible (${/** @type {any} */ (e).message || 'texte absent'})` }; return; }
    const ib = ibanDuReleve(tx);
    res[cle(t)] = { iban: ib.iban, raison: ib.raison || null, cartes: cartesDuReleve(tx), releve: it.name };
  };
  for (let i = 0; i < file.length; i += 3) await Promise.all(file.slice(i, i + 3).map(un));
  return res;
}

/** REG6 : fiches du registre complétées par la lecture. Le registre garde sa valeur ; un écart avec le relevé = « à vérifier ».
 * Compte à sous-comptes : un IBAN par sous-compte, jamais choisi pour le compte. @param {any[]} comptes @param {Record<string, any>} lus */
export function fusionnerLus(comptes, lus) {
  return (comptes || []).map((c) => {
    const sous = c.sousComptes || [];
    if (sous.length) {
      const sc = sous.map((/** @type {any} */ s) => { const l = lus[`${c.id}|${s.nom}`] || {}; return { ...s, iban: l.iban || null, releve: l.releve || null, raison: l.raison || null, cartes: l.cartes || [] }; });
      const cartesLues = sc.flatMap((s) => s.cartes.map((/** @type {string} */ fin) => ({ fin, releve: s.releve })));
      return { ...c, sousComptes: sc, ibanLu: null, ibanRaison: sc.some((s) => s.iban) ? 'un IBAN par compte : voir la liste des comptes' : null, cartesLues };
    }
    const l = lus[c.id];
    if (!l) return { ...c, ibanLu: null, ibanRaison: null, cartesLues: [] };
    const ibanLu = l.iban ? { iban: l.iban, releve: l.releve } : null;
    const ibanAVerifier = c.iban && l.iban && c.iban !== l.iban ? `IBAN du registre différent de celui du relevé ${l.releve}` : null;
    return { ...c, ibanLu, ibanRaison: l.iban ? null : l.raison, ibanAVerifier, cartesLues: (l.cartes || []).map((/** @type {string} */ fin) => ({ fin, releve: l.releve })) };
  });
}

/** REG7 : dernier passage du robot du PC sur un site (date notée, sinon dernière vérification de sa fiche) ; null si le site n'est
 * pas retrouvé par le domaine de son adresse (aucun ou plusieurs sites ouverts sur ce domaine). @param {any} s @param {any[]} liste @param {Record<string, any>} releves */
export function passageSite(s, liste, releves) {
  const r = siteParAdresse(liste || [], s && s.connexion);
  if (!r || !r.id) return null;
  const notes = Array.isArray((releves || {})[r.id]) ? releves[r.id] : [];
  const d = notes.map((/** @type {any} */ x) => x && x.le).filter(Boolean).sort().pop();
  if (d) return d;
  const site = (liste || []).find((x) => x.id === r.id);
  return site ? derniereConfirmation(site) : null;
}
