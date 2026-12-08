// Comparaison du Word de Franck « Collecte compta 2026 - sites et sources » avec le tableau des sites (COL14, point 32 ;
// branchée le 07/12, trois relectures le 07/12). L'outil fait foi. Le Word est relu sur le PC par pc/releve-word.mjs, qui
// n'envoie que des empreintes ; ce fichier compare (ecartsWord), valide le relevé (comparaisonWord) et le lit dans OneDrive.
// Sorti de api/_sites.js (plafond de 700 lignes) ; importé à la demande par l'op `sites` (pas d'import circulaire).
import { scryptSync, createHash } from 'node:crypto';
import { COLONNES, extractionWord } from './_sites.js';
import { secretDeSaisie } from './_secret.js';
import { dossierProfil, PRENOM } from './_config.js';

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
// marque = « compte clos » ou « clos le » suivi d'une date (chiffre ou mois écrit), en fin de nom : « Le Clos Le Pin »,
// « Banque, clos le jardin » ne sont pas clos
const DEBUT_DATE = String.raw`(?:\d|(?:janv|f[eé]v|mar|avr|mai|juin|juil|ao[uû]t|sept|oct|nov|d[eé]c)[a-zéû]*\.?\s+\d)`;
const MARQUE_CLOS = new RegExp(String.raw`\s*(?:\([^()]*?\b(?:compte clos\b|clos le\s+${DEBUT_DATE})[^()]*\)|[-–—,:]\s*(?:compte clos\b|clos le\s+${DEBUT_DATE}).*)\s*$`, 'i');
const nomSansClos = (v) => normeCase(String(v ?? '').replace(MARQUE_CLOS, ''));
/**
 * Clôture lue dans un nom de site, de la même façon pour l'outil (« (compte clos le AAAA-MM-JJ) ») et pour le Word de Franck
 * (« compte clos », « clos le … ») : { clos, le } ; le = date AAAA-MM-JJ si la marque en contient une (AAAA-MM-JJ ou JJ/MM/AAAA).
 * illisible = la marque contient une date qu'on ne sait pas lire (compte en écart, jamais « aucun écart »).
 * @param {any} v @returns {{ clos: boolean, le: string | null, illisible?: boolean }}
 */
export function marqueClos(v) {
  const m = String(v ?? '').match(MARQUE_CLOS);
  if (!m) return { clos: false, le: null };
  const le = dateDe(m[0]);
  return le ? { clos: true, le } : /\d/.test(m[0]) ? { clos: true, le: null, illisible: true } : { clos: true, le: null };
}
/** @type {[string, number][]} */
const MOIS = [['jan', 1], ['fev', 2], ['mar', 3], ['avr', 4], ['mai', 5], ['juin', 6], ['juil', 7], ['aou', 8], ['sep', 9], ['oct', 10], ['nov', 11], ['dec', 12]];
/**
 * Date AAAA-MM-JJ lue dans un texte : 2026-12-06, 2026/12/06, 06/12/2026, 06.12.2026, 06-12-2026, 06/12/26, 6 décembre 2026,
 * 6 déc. 2026 ; null si aucune, si elle n'existe pas (31/02) ou si le texte en donne deux différentes. @param {string} t
 */
export function dateDe(t) {
  const s = String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  /** @type {number[][]} */
  const vues = [];
  for (const m of s.matchAll(/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g)) vues.push([Number(m[1]), Number(m[2]), Number(m[3])]);
  for (const m of s.matchAll(/(?<![\d/.-])(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?![\d/.-])/g)) vues.push([m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1])]);
  for (const m of s.matchAll(/(?<!\d)(\d{1,2})(?:er)?\s+(janv(?:ier)?|fevr?(?:ier)?|mars?|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept?(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?)\.?\s+(\d{4})(?!\d)/g)) {
    const mo = (MOIS.find(([p]) => m[2].startsWith(p)) || ['', 0])[1];
    vues.push([Number(m[3]), mo || 0, Number(m[1])]);
  }
  const dates = new Set(vues.map(([a, mo, j]) => { const d = new Date(Date.UTC(a, mo - 1, j)); return d.getUTCFullYear() === a && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? d.toISOString().slice(0, 10) : 'x'; }));
  return dates.size === 1 && !dates.has('x') ? [...dates][0] : null;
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
    const mw = marqueClos(enEmpreinte ? '' : nomWord);
    const cw = enEmpreinte ? clos[il] : (mw.le || (mw.illisible ? 'illisible' : mw.clos));
    const illisible = cw === 'illisible';
    const closWord = cw === true || illisible || (typeof cw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cw)), leWord = typeof cw === 'string' && closWord && !illisible ? cw : null;
    const file = parSite.get(enEmpreinte ? nomWord : cleOutil(nomWord));
    const i = file ? Math.max(0, file.findIndex((x) => closDansNom(x[0]) === closWord)) : -1; // même statut d'abord
    const outil = file && i >= 0 ? file.splice(i, 1)[0] : undefined;
    if (!outil) { ecarts.push(enEmpreinte ? { quoi: `${refs[il] || 'une ligne du Word'} absente de l’outil` } : { site: sansSecret(nomWord), quoi: 'ligne absente de l’outil' }); continue; }
    const site = String(outil[0]), mo = marqueClos(site);
    if (mo.clos !== closWord) ecarts.push({ site, colonne: 'Site', quoi: mo.clos ? 'compte clos dans l’outil, ouvert dans le Word (l’outil fait foi)' : 'compte ouvert dans l’outil, clos dans le Word (l’outil fait foi)' });
    else if (mo.clos && illisible) ecarts.push({ site, colonne: 'Site', quoi: 'date de clôture illisible dans le Word (l’outil fait foi)' });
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
export const RELEVE_WORD = `${dossierProfil('claude')}/Passages sites/releve-word.json`; // 07/12 (T13) : config/profil.json
export const VERSION_RELEVE = 6, JOURS_RELEVE = 8;
/** Clé (état) des éléments connus validés par Franck : [{ empreinte, sel, le, par }], jamais de texte en clair. */
export const CLE_NOTES_WORD = 'sites:notes-word';
const AVERIF_OU = /^(?:tableau \d+, ligne \d+|(?:(?:avant|après) le tableau \d+, )?\d+(?:er|e) paragraphe non vide)$/;
/**
 * Ajoute un élément « c'est une note, pas un site » validé par Franck. Le navigateur n'envoie que sa place (ou) ; l'empreinte
 * est relue dans le relevé. Refusé : élément inconnu, avec du texte masqué (Franck ne le voit pas) ou au texte illisible.
 * releveLu : instant du relevé affiché à l'écran ; un autre relevé depuis : « le Word a changé, recharge la page ».
 * @param {any} etat @param {any} releve relevé du Word en cours @param {any} ou @param {any} releveLu @param {string} le
 */
export function validerNote(etat, releve, ou, releveLu, le) {
  if (!releve || typeof releveLu !== 'string' || releve.lu !== releveLu) return { erreur: 'le Word a changé, recharge la page' };
  const x = releve && Array.isArray(releve.aVerifier) ? releve.aVerifier.find((e) => e && e.ou === ou) : null;
  const sel = releve && releve.selNotes, empreinte = x && x.empreinte;
  if (!x || !EMPREINTE.test(String(empreinte)) || !/^[0-9a-f]{32}$/.test(String(sel))) return { erreur: 'élément inconnu dans le dernier relevé du Word : recharge la page' };
  if (x.masque !== false) return { erreur: 'contient du texte masqué : affiche-le dans Word' };
  if (x.special !== false) return { erreur: 'contenu spécial (équation, CDATA, commentaire ou style inconnu) : vérifie-le dans Word' };
  if (x.vide !== false) return { erreur: 'texte illisible pour le robot : vérifie cet élément dans Word' };
  const notes = Array.isArray(etat && etat.notes) ? etat.notes : [];
  if (notes.some((n) => n.empreinte === empreinte && n.sel === sel)) return { notes, deja: true };
  return { notes: [...notes, { empreinte: String(empreinte), sel: String(sel), le, par: `validé par ${PRENOM}` }].slice(-1000) };
}
const jjmm = (j) => `${j.slice(8, 10)}/${j.slice(5, 7)}`;
/**
 * Comparaison Word / outil pour l'écran /sites (COL14). Jamais « aucun écart » sans relevé lisible, complet, récent et non vide :
 * « Word pas relu » (avec la raison) ; relevé de plus de 8 jours : « Word pas relu (relevé du JJ/MM) » ; relevé partiel (un
 * tableau ou une ligne du Word illisible) : « Word pas relu » + les écarts de la partie lue (sans « ligne absente du Word »).
 * Colonnes de l'outil absentes du Word : « nonComparees » (ni erreur ni écart).
 * Ligne d'une cellule à vérifier (unesCellules) : « Word pas relu ». Word enregistré après la relecture (modifieLe, lu dans
 * OneDrive) : « Word modifié depuis la relecture ».
 * @param {any} releve contenu de releve-word.json (ou null) @param {any[]} liste sites de l'outil @param {string} [auj] AAAA-MM-JJ (Paris)
 * Date de modification non vérifiable (non donnée, Word introuvable ou renommé dans OneDrive) : « Word pas relu (modification
 * non vérifiable) ». Paragraphes non vides hors tableau (horsTableaux) : « Word pas relu », à vérifier dans le Word.
 * Éléments à vérifier (aVerifier) dont l'empreinte a été validée par Franck (notesValidees, même selNotes) : ignorés, comptés
 * à part (« N élément(s) ignoré(s), validés par Franck ») ; texte changé = nouvelle empreinte = de nouveau à vérifier.
 * @param {{ modifieLe?: string | null, notesValidees?: any[] }} [o] date d'enregistrement actuelle du Word dans OneDrive
 */
export function comparaisonWord(releve, liste, auj = aujParis(), { modifieLe = null, notesValidees = [] } = {}) {
  const pasRelu = (/** @type {string} */ raison, texte = 'Word pas relu') => ({ relu: false, texte, raison });
  if (!releve || typeof releve !== 'object') return pasRelu('aucun relevé du Word par le robot du PC (pc/passage-sites.bat)');
  if (releve.erreur) return pasRelu(String(releve.erreur));
  if (typeof releve.version === 'number' && releve.version < VERSION_RELEVE) return pasRelu('relevé du Word d’une ancienne version : relance le relevé (pc/passage-sites.bat)');
  if (releve.version !== VERSION_RELEVE || !Array.isArray(releve.colonnes) || !Array.isArray(releve.lignes) || !Array.isArray(releve.erreurs) || !/^[0-9a-f]{32}$/.test(String(releve.sel)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(releve.jour))) return pasRelu('relevé du Word illisible (format inconnu : relancer pc/passage-sites.bat)');
  if (String(releve.jour) > auj) return pasRelu('relevé du Word daté dans le futur : non valide (relancer pc/passage-sites.bat)');
  const fiche = { fichier: String(releve.fichier || ''), dateFichier: String(releve.dateFichier || ''), luParis: String(releve.luParis || '') };
  const age = (Date.parse(`${auj}T00:00:00Z`) - Date.parse(`${releve.jour}T00:00:00Z`)) / 86400000;
  if (!(age <= JOURS_RELEVE)) return { ...pasRelu(`relevé de plus de ${JOURS_RELEVE} jours : relancer pc/passage-sites.bat`, `Word pas relu (relevé du ${jjmm(releve.jour)})`), ...fiche };
  const idx = releve.colonnes.map((c, i) => (TITRE_COMPARE.has(normeTitre(c)) ? i : -1)).filter((i) => i >= 0);
  const titres = idx.map((i) => TITRE_COMPARE.get(normeTitre(releve.colonnes[i])) || '');
  if (!titres.includes('Site') || !titres.includes('Identifiant')) return pasRelu('relevé du Word sans colonne « Site » ou « Identifiant »');
  if (Array.isArray(releve.nonComparees) && releve.nonComparees.some((c) => c === 'Site' || c === 'Identifiant')) return pasRelu('relevé du Word où « Site » ou « Identifiant » n’est pas comparé : non valide');
  const iS = releve.colonnes.findIndex((c) => TITRE_COMPARE.get(normeTitre(c)) === 'Site'), iI = releve.colonnes.findIndex((c) => TITRE_COMPARE.get(normeTitre(c)) === 'Identifiant');
  if (releve.lignes.some((l) => !Array.isArray(l) || l.length !== releve.colonnes.length || !EMPREINTE.test(String(l[iS])) || l[iI] == null)) return pasRelu('relevé du Word illisible (ligne de mauvaise longueur, ou Site / Identifiant absent)');
  const mod = Date.parse(String(modifieLe || '')), lu = Date.parse(String(releve.modifieLe || ''));
  if (Number.isFinite(mod) && (!Number.isFinite(lu) || mod > lu + 120000)) return { relu: false, texte: 'Word modifié depuis la relecture', raison: `Word enregistré le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }).format(new Date(mod))}, après la relecture : relancer pc/passage-sites.bat`, ...fiche };
  if (!Number.isFinite(mod)) return { ...pasRelu('date d’enregistrement du Word dans OneDrive non lue (Word introuvable, renommé ou déplacé, ou OneDrive muet) : relancer pc/passage-sites.bat', 'Word pas relu (modification non vérifiable)'), ...fiche };
  // seulement des empreintes : toute autre valeur (relevé ancien ou trafiqué) ne correspond à rien et n'est jamais renvoyée
  const propre = (v) => (v == null ? null : v === '' || EMPREINTE.test(String(v)) ? String(v) : 'scrypt:invalide');
  const garde = releve.lignes.map((l, i) => [l, i]).filter(([l]) => Array.isArray(l));
  const lignes = [titres, ...garde.map(([l]) => idx.map((i) => propre(l[i])))];
  const refs = garde.map(([, i]) => { const r = Array.isArray(releve.positions) ? String(releve.positions[i] ?? '') : ''; return /^tableau \d+, ligne \d+$/.test(r) ? r : 'une ligne du Word'; });
  const clos = garde.map(([, i]) => { const c = Array.isArray(releve.clos) ? releve.clos[i] : false; return c === true || c === 'illisible' || (typeof c === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c)) ? c : false; });
  const av = releve.aVerifier;
  if (!Array.isArray(av) || !/^[0-9a-f]{32}$/.test(String(releve.selNotes)) || av.some((x) => !x || !['ligne', 'paragraphe'].includes(x.quoi) || !AVERIF_OU.test(String(x.ou)) || !EMPREINTE.test(String(x.empreinte)) || typeof x.masque !== 'boolean' || typeof x.special !== 'boolean' || typeof x.vide !== 'boolean')
    || av.filter((x) => x.quoi === 'ligne').length !== releve.unesCellules || av.filter((x) => x.quoi === 'paragraphe').length !== releve.horsTableaux) return { ...pasRelu('relevé du Word illisible (éléments à vérifier mal formés) : relancer pc/passage-sites.bat'), ...fiche };
  const connues = new Set((Array.isArray(notesValidees) ? notesValidees : []).filter((n) => n && n.sel === releve.selNotes).map((n) => n.empreinte));
  // texte masqué ou illisible : jamais ignoré, même si son empreinte a été validée
  const aVerifier = av.filter((x) => x.masque || x.special || x.vide || !connues.has(x.empreinte)).map((x) => ({ quoi: x.quoi, ou: String(x.ou), masque: x.masque, special: x.special, vide: x.vide }));
  const ignores = av.length - aVerifier.length, releveLu = String(releve.lu || '');
  const unesCellules = aVerifier.filter((x) => x.quoi === 'ligne').length, horsTableaux = aVerifier.filter((x) => x.quoi === 'paragraphe').length, infos = [];
  // colonnes de l'outil absentes d'au moins un tableau du Word : dites, jamais comptées en erreur ni en écart
  const nonComparees = COLONNES_COMPAREES.filter((c) => !titres.includes(c) || lignes.slice(1).some((l) => l[titres.indexOf(c)] == null) || (Array.isArray(releve.nonComparees) && releve.nonComparees.includes(c)));
  const erreurs = releve.erreurs.map(String);
  const ex = extractionWord(liste, {});
  const o = { sel: releve.sel, refs, clos, infos };
  // lignes d'une cellule à vérifier dans le Word : jamais « aucun écart »
  if (unesCellules) erreurs.push(`${unesCellules} ligne(s) d’une cellule à vérifier dans le Word`);
  if (horsTableaux) erreurs.push(`${horsTableaux} paragraphe(s) hors tableau à vérifier dans le Word`);
  if (erreurs.length) { const ecarts = ecartsWord(lignes, ex, { ...o, sansAbsentsDuWord: true }); return { ...pasRelu(`relevé partiel : ${erreurs.slice(0, 10).join(' ; ')}${erreurs.length > 10 ? ` ; et ${erreurs.length - 10} autre(s)` : ''}`), ...fiche, nonComparees, unesCellules, horsTableaux, aVerifier, ignores, releveLu, datesNonComparees: infos, partiel: true, ecarts }; }
  if (lignes.length === 1) return { ...pasRelu('aucune ligne de site relevée dans le Word'), ...fiche };
  const ecarts = ecartsWord(lignes, ex, o);
  return { relu: true, texte: 'Word relu', ...fiche, nonComparees, unesCellules, ignores, datesNonComparees: infos, lignes: lignes.length - 1, ecarts };
}
/** Date d'enregistrement du Word dans OneDrive (chemin relatif écrit par le PC), ou null. @param {string} at @param {string} chemin */
export async function lireDateWord(at, chemin) {
  const c = String(chemin);
  if (!/\.docx$/i.test(c) || c.split('/').some((x) => !x || x === '.' || x === '..') || /[\\:*?"<>|]/.test(c)) return null;
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${c.split('/').map(encodeURIComponent).join('/')}?$select=lastModifiedDateTime`, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) return null;
  const j = await r.json();
  return typeof j.lastModifiedDateTime === 'string' ? j.lastModifiedDateTime : null;
}
/** Lit le relevé dans OneDrive : null s'il n'existe pas (404) ; une autre erreur est levée. @param {string} at */
export async function lireReleveWord(at) {
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${RELEVE_WORD.split('/').map(encodeURIComponent).join('/')}:/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`relevé du Word illisible (${r.status})`);
  return JSON.parse(await r.text());
}

