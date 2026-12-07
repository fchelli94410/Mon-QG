// Comparaison du Word de Franck « Collecte compta 2026 - sites et sources » avec le tableau des sites (COL14, point 32 ;
// branchée le 07/12, trois relectures le 07/12). L'outil fait foi. Le Word est relu sur le PC par pc/releve-word.mjs, qui
// n'envoie que des empreintes ; ce fichier compare (ecartsWord), valide le relevé (comparaisonWord) et le lit dans OneDrive.
// Sorti de api/_sites.js (plafond de 700 lignes) ; importé à la demande par l'op `sites` (pas d'import circulaire).
import { scryptSync, createHash } from 'node:crypto';
import { COLONNES, extractionWord } from './_sites.js';
import { secretDeSaisie } from './_secret.js';

const aujParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
// Colonnes du Word comparées à l'outil : les 6 tenues par l'outil. « Description », « Description 2 » (colonnes de Franck)
// et toute autre colonne (mot de passe compris) ne sont jamais lues, comparées, recopiées ni renvoyées.
export const COLONNES_COMPAREES = COLONNES.filter(([k]) => k !== 'description').map(([, t]) => String(t));
/** Titre de colonne normalisé comme pc/coffre.mjs : espaces réduits, bords coupés, minuscules. @param {any} t */
export const normeTitre = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Titre normalisé → titre de l'outil (seulement les 6 colonnes comparées). */
export const TITRE_COMPARE = new Map(COLONNES_COMPAREES.map((t) => [normeTitre(t), t]));
const normeCase = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
// nom apparié sans la marque de clôture : « (compte clos le …) » de l'outil, « (compte clos …) », « (clos le …) » ou « - compte clos … » écrits par Franck
const MARQUE_CLOS = /\s*\([^()]*\b(?:compte clos|clos le)\b[^()]*\)\s*$|\s*[-–—,:]\s*(?:compte clos|clos le)\b.*$/i;
const nomSansClos = (v) => normeCase(String(v ?? '').replace(MARQUE_CLOS, ''));
/**
 * Clôture lue dans un nom de site, de la même façon pour l'outil (« (compte clos le AAAA-MM-JJ) ») et pour le Word de Franck
 * (« compte clos », « clos le … ») : { clos, le } ; le = date AAAA-MM-JJ si la marque en contient une (AAAA-MM-JJ ou JJ/MM/AAAA).
 * @param {any} v @returns {{ clos: boolean, le: string | null }}
 */
export function marqueClos(v) {
  const s = String(v ?? '');
  if (!/compte clos|\bclos le\b/i.test(s)) return { clos: false, le: null };
  const m = (s.match(MARQUE_CLOS) || [s])[0];
  const iso = m.match(/(\d{4})-(\d{2})-(\d{2})/), fr = m.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  const le = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : fr ? `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}` : null;
  return { clos: true, le: le && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(le) ? le : null };
}
/** Compte clos d'après le nom du site (même lecture des deux côtés). @param {any} v */
export const closDansNom = (v) => marqueClos(v).clos;
const sansSecret = (v) => (secretDeSaisie(String(v ?? '')) ? '[masqué : secret]' : String(v ?? ''));
const MEMO = new Map(); // empreintes déjà calculées, clé sha256(sel|valeur) (la valeur n'est pas gardée en clair) ; vidé au-delà de 20 000
/**
 * Empreinte d'une valeur du Word : la valeur ne quitte jamais le PC, seule son empreinte (scrypt, sel tiré au hasard à chaque
 * relevé) est écrite ; le serveur calcule celle de l'outil avec le même sel et compare. Casse et espaces ignorés. Vide reste vide.
 * @param {any} v @param {string} sel
 */
export function empreinteIdentifiant(v, sel) {
  const n = normeCase(v);
  if (!n) return '';
  const cle = createHash('sha256').update(`${sel}|${n}`).digest('hex');
  let e = MEMO.get(cle);
  if (!e) {
    e = `scrypt:${scryptSync(n, Buffer.from(String(sel), 'hex'), 16, { N: 4096, r: 8, p: 1 }).toString('hex')}`;
    if (MEMO.size > 20000) MEMO.clear();
    MEMO.set(cle, e);
  }
  return e;
}
/** Empreinte d'un nom de site : « (compte clos le …) » retiré (le « clos » part à part, oui / non). @param {any} v @param {string} sel */
export const empreinteSite = (v, sel) => empreinteIdentifiant(nomSansClos(v), sel);
const EMPREINTE = /^scrypt:[0-9a-f]{32}$/;

/**
 * Compare un Word relu à l'outil (point 32) : l'outil fait foi, toute cellule différente est un écart signalé. Colonnes lues
 * par leur titre normalisé (casse, espaces) : seules les 6 colonnes de l'outil sont comparées, valeurs sans la casse ni les
 * espaces ; « Description » n'est JAMAIS comparée ni signalée, une autre colonne (mot de passe…) est ignorée ; une colonne de
 * l'outil absente du Word n'est ni une erreur ni un écart (« non comparée », case null). Valeur du Word en empreinte (relevé du
 * PC) : comparée par empreinte, écart « différent » sans valeur ; ligne absente de l'outil dite par sa place (« tableau X,
 * ligne Y »). Identifiant : jamais de valeur renvoyée. Compte clos : apparié par le nom sans « (compte clos le …) », écart si
 * clos d'un côté et ouvert de l'autre. Noms en double : appariés un à un, aucun perdu.
 * @param {(string | null)[][]} lignesWord en-tête puis lignes @param {{ colonnes: string[], lignes: string[][] }} ex extraction de l'outil
 * Clôture : clos[i] = false, true (clos sans date) ou AAAA-MM-JJ ; deux côtés clos = dates comparées, date absente du Word
 * notée dans infos (« date de clôture non comparée »). Doublons : appariés d'abord avec une ligne de même statut clos / ouvert.
 * @param {{ sel?: string, sansAbsentsDuWord?: boolean, refs?: string[], clos?: (boolean | string)[], infos?: string[] }} [o]
 */
export function ecartsWord(lignesWord, ex, { sel = '', sansAbsentsDuWord = false, refs = [], clos = [], infos = [] } = {}) {
  const [entete = [], ...corps] = lignesWord;
  const titres = entete.map((t) => TITRE_COMPARE.get(normeTitre(t)) || null);
  const iSite = titres.indexOf('Site');
  if (iSite < 0) return [{ quoi: 'colonne « Site » absente du Word : rien ne peut être comparé' }];
  /** @type {any[]} */
  const ecarts = [];
  const comparees = ex.colonnes.map((c, io) => ({ c, io, iw: titres.indexOf(c) })).filter((x) => COLONNES_COMPAREES.includes(x.c) && x.c !== 'Site' && x.iw >= 0);
  /** @type {Map<string, string[][]>} */
  const parSite = new Map();
  const cleOutil = (n) => (sel ? empreinteSite(n, sel) : nomSansClos(n));
  for (const l of ex.lignes) { const k = cleOutil(l[0]); parSite.set(k, [...(parSite.get(k) || []), l]); }
  for (const [il, l] of corps.entries()) {
    const nomWord = String(l[iSite] ?? '').trim();
    if (!nomWord) continue;
    const enEmpreinte = nomWord.startsWith('scrypt:');
    const cw = enEmpreinte ? clos[il] : (marqueClos(nomWord).le || closDansNom(nomWord));
    const closWord = cw === true || (typeof cw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cw)), leWord = typeof cw === 'string' && closWord ? cw : null;
    const file = parSite.get(enEmpreinte ? nomWord : cleOutil(nomWord));
    const i = file ? Math.max(0, file.findIndex((x) => closDansNom(x[0]) === closWord)) : -1; // même statut d'abord
    const outil = file && i >= 0 ? file.splice(i, 1)[0] : undefined;
    if (!outil) { ecarts.push(enEmpreinte ? { quoi: `${refs[il] || 'une ligne du Word'} absente de l’outil` } : { site: sansSecret(nomWord), quoi: 'ligne absente de l’outil' }); continue; }
    const site = String(outil[0]), mo = marqueClos(site);
    if (mo.clos !== closWord) ecarts.push({ site, colonne: 'Site', quoi: mo.clos ? 'compte clos dans l’outil, ouvert dans le Word (l’outil fait foi)' : 'compte ouvert dans l’outil, clos dans le Word (l’outil fait foi)' });
    else if (mo.clos && !leWord) infos.push(site);
    else if (mo.clos && leWord !== mo.le) ecarts.push({ site, colonne: 'Site', word: leWord, outil: mo.le || '', quoi: 'date de clôture différente de l’outil (l’outil fait foi)' });
    for (const x of comparees) {
      const w = l[x.iw];
      if (w == null) continue;
      if (String(w).startsWith('scrypt:')) {
        if (!sel || w !== empreinteIdentifiant(outil[x.io], sel)) ecarts.push({ site, colonne: x.c, quoi: 'différent de l’outil (l’outil fait foi)' });
        continue;
      }
      if (normeCase(w) === normeCase(outil[x.io])) continue;
      ecarts.push(x.c === 'Identifiant' ? { site, colonne: x.c, quoi: 'différent de l’outil (l’outil fait foi)' } : { site, colonne: x.c, word: sansSecret(w), outil: sansSecret(outil[x.io]), quoi: 'cellule différente de l’outil (l’outil fait foi)' });
    }
  }
  if (!sansAbsentsDuWord) for (const file of parSite.values()) for (const l of file) ecarts.push({ site: String(l[0]), quoi: 'ligne absente du Word' });
  return ecarts;
}

// Relevé du Word de Franck écrit par le robot du PC (pc/releve-word.mjs) dans OneDrive : les 6 colonnes de l'outil en empreinte,
// jamais le mot de passe ni la Description.
export const RELEVE_WORD = '00 - Claude/Passages sites/releve-word.json';
export const VERSION_RELEVE = 4, JOURS_RELEVE = 8;
const jjmm = (j) => `${j.slice(8, 10)}/${j.slice(5, 7)}`;
/**
 * Comparaison Word / outil pour l'écran /sites (COL14). Jamais « aucun écart » sans relevé lisible, complet, récent et non vide :
 * « Word pas relu » (avec la raison) ; relevé de plus de 8 jours : « Word pas relu (relevé du JJ/MM) » ; relevé partiel (un
 * tableau ou une ligne du Word illisible) : « Word pas relu » + les écarts de la partie lue (sans « ligne absente du Word »).
 * Colonnes de l'outil absentes du Word : « nonComparees » (ni erreur ni écart).
 * @param {any} releve contenu de releve-word.json (ou null) @param {any[]} liste sites de l'outil @param {string} [auj] AAAA-MM-JJ (Paris)
 */
export function comparaisonWord(releve, liste, auj = aujParis()) {
  const pasRelu = (/** @type {string} */ raison, texte = 'Word pas relu') => ({ relu: false, texte, raison });
  if (!releve || typeof releve !== 'object') return pasRelu('aucun relevé du Word par le robot du PC (pc/passage-sites.bat)');
  if (releve.erreur) return pasRelu(String(releve.erreur));
  if (releve.version !== VERSION_RELEVE || !Array.isArray(releve.colonnes) || !Array.isArray(releve.lignes) || !Array.isArray(releve.erreurs) || !/^[0-9a-f]{32}$/.test(String(releve.sel)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(releve.jour))) return pasRelu('relevé du Word illisible (format inconnu : relancer pc/passage-sites.bat)');
  if (String(releve.jour) > auj) return pasRelu('relevé du Word daté dans le futur : non valide (relancer pc/passage-sites.bat)');
  const fiche = { fichier: String(releve.fichier || ''), dateFichier: String(releve.dateFichier || ''), luParis: String(releve.luParis || '') };
  const age = (Date.parse(`${auj}T00:00:00Z`) - Date.parse(`${releve.jour}T00:00:00Z`)) / 86400000;
  if (!(age <= JOURS_RELEVE)) return { ...pasRelu(`relevé de plus de ${JOURS_RELEVE} jours : relancer pc/passage-sites.bat`, `Word pas relu (relevé du ${jjmm(releve.jour)})`), ...fiche };
  const idx = releve.colonnes.map((c, i) => (TITRE_COMPARE.has(normeTitre(c)) ? i : -1)).filter((i) => i >= 0);
  const titres = idx.map((i) => TITRE_COMPARE.get(normeTitre(releve.colonnes[i])) || '');
  if (!titres.includes('Site') || !titres.includes('Identifiant')) return pasRelu('relevé du Word sans colonne « Site » ou « Identifiant »');
  if (Array.isArray(releve.nonComparees) && releve.nonComparees.some((c) => c === 'Site' || c === 'Identifiant')) return pasRelu('relevé du Word où « Site » ou « Identifiant » n’est pas comparé : non valide');
  // seulement des empreintes : toute autre valeur (relevé ancien ou trafiqué) ne correspond à rien et n'est jamais renvoyée
  const propre = (v) => (v == null ? null : v === '' || EMPREINTE.test(String(v)) ? String(v) : 'scrypt:invalide');
  const garde = releve.lignes.map((l, i) => [l, i]).filter(([l]) => Array.isArray(l));
  const lignes = [titres, ...garde.map(([l]) => idx.map((i) => propre(l[i])))];
  const refs = garde.map(([, i]) => { const r = Array.isArray(releve.positions) ? String(releve.positions[i] ?? '') : ''; return /^tableau \d+, ligne \d+$/.test(r) ? r : 'une ligne du Word'; });
  const clos = garde.map(([, i]) => { const c = Array.isArray(releve.clos) ? releve.clos[i] : false; return c === true || (typeof c === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c)) ? c : false; });
  const unesCellules = Math.max(0, Math.floor(Number(releve.unesCellules) || 0)), infos = [];
  // colonnes de l'outil absentes d'au moins un tableau du Word : dites, jamais comptées en erreur ni en écart
  const nonComparees = COLONNES_COMPAREES.filter((c) => !titres.includes(c) || lignes.slice(1).some((l) => l[titres.indexOf(c)] == null) || (Array.isArray(releve.nonComparees) && releve.nonComparees.includes(c)));
  const erreurs = releve.erreurs.map(String);
  const ex = extractionWord(liste, {});
  const o = { sel: releve.sel, refs, clos, infos };
  if (erreurs.length) { const ecarts = ecartsWord(lignes, ex, { ...o, sansAbsentsDuWord: true }); return { ...pasRelu(`relevé partiel : ${erreurs.slice(0, 10).join(' ; ')}${erreurs.length > 10 ? ` ; et ${erreurs.length - 10} autre(s)` : ''}`), ...fiche, nonComparees, unesCellules, datesNonComparees: infos, partiel: true, ecarts }; }
  if (lignes.length === 1) return { ...pasRelu('aucune ligne de site relevée dans le Word'), ...fiche };
  const ecarts = ecartsWord(lignes, ex, o);
  return { relu: true, texte: 'Word relu', ...fiche, nonComparees, unesCellules, datesNonComparees: infos, lignes: lignes.length - 1, ecarts };
}
/** Lit le relevé dans OneDrive : null s'il n'existe pas (404) ; une autre erreur est levée. @param {string} at */
export async function lireReleveWord(at) {
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${RELEVE_WORD.split('/').map(encodeURIComponent).join('/')}:/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`relevé du Word illisible (${r.status})`);
  return JSON.parse(await r.text());
}

