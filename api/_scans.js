// Texte des scans du portable dans la mémoire de Mon QG (04/12/2026, demande de Franck : « oui fais-le »).
// Avant : l'index des documents (OCR Windows, chaque nuit, C:\Users\fchelli\IndexDocs\index.db) n'était cherchable
// que sur le portable. Maintenant : le portable dépose chaque nuit le texte des scans dans OneDrive
// (« 00 - Claude/Index documents/vers-qg/lot-….json », écrit par pc/scans-vers-qg.py), et la synchro de la mémoire
// le recopie dans la ligne du fichier (qg_memoire, id « fichier:… »). Résultat : un mot écrit DANS un scan
// (n° de contrat, nom, montant) est trouvé par memoire / chercher_document depuis le fixe, l'iPhone ou Claude.
// Rien n'est jamais supprimé : un lot lu est seulement renommé « fait - … ».
import { dossierProfil } from './_config.js';
import { estCopieArchive } from './_archive_nom.js'; // lot 74a-archive : une copie de sécurité n'est jamais un document
import { masquerAcces } from './_secret.js';

export const DOSSIER_LOTS = `${dossierProfil('claude')}/Index documents/vers-qg`; // 07/12 (T13) : config/profil.json
export const PREFIXE_FAIT = 'fait - ';
export const TEXTE_MAX = 20000; // assez pour un contrat de 10 pages ; la recherche ne lit que les 4 000 premiers caractères pour l'extrait
const G = 'https://graph.microsoft.com/v1.0';
const FIN_FICHIER = 'fichies'; // même borne que api/_souvenirs.js (tranche des ids « fichier:… »)

const plat = (s) => String(s || '').replace(/\u0000/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
// Audit 4 (F1) : couper au milieu d'un emoji laissait un demi-caractère : la base refusait la ligne (« Unicode low surrogate »,
// comme le 18/11 pour les mails). Les demi-caractères isolés sont retirés, comme coupe() de api/_souvenirs.js.
export const sansDemi = (s) => String(s || '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
const couper = (s, n) => sansDemi(s.length > n ? s.slice(0, n - 1) + '…' : s);

/**
 * Lot déposé par le portable → éléments propres (chemin OneDrive coupé en dossier + nom, texte nettoyé).
 * Un élément sans chemin, hors OneDrive (« C:\… ») ou presque sans texte est ignoré.
 * @param {any} lot @returns {{ dossier: string, nom: string, texte: string, echecs?: number }[]}
 */
export function elementsDuLot(lot) {
  const l = Array.isArray(lot) ? lot : (lot && Array.isArray(lot.elements) ? lot.elements : []);
  const out = [];
  for (const x of l) {
    const chemin = String((x && x.chemin) || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!chemin || /^[A-Za-z]:/.test(chemin) || chemin.split('/').includes('..')) continue; // audit 2 (F3) : « Note...pdf » gardé, seul « .. » refusé
    const texte = plat(x.texte);
    if (texte.replace(/\s/g, '').length < 20) continue;
    const i = chemin.lastIndexOf('/');
    const el = /** @type {any} */ ({ dossier: i < 0 ? '' : chemin.slice(0, i), nom: i < 0 ? chemin : chemin.slice(i + 1), texte });
    if (Number(x.echecs) > 0) el.echecs = Number(x.echecs); // C116 (F6) : recherches ratées sur ce texte, gardées dans le lot
    out.push(el);
  }
  return out;
}

/**
 * Ligne mise à jour pour la mémoire : on garde le chemin en tête du texte (comme ligneFichier) et on ajoute le texte lu.
 * Seules les colonnes id, source, texte et meta sont écrites : titre, lien, date restent ceux de la synchro OneDrive.
 * Audit 04/12 (H2) : sans « source », la base (source NOT NULL) refusait TOUTES les lignes et le lot était quand même
 * marqué « fait » : le texte des scans était perdu sans bruit. source = 'document', comme ligneFichier.
 * @param {{ id: string, meta?: any }} ligne @param {{ dossier: string, nom: string, texte: string }} el @param {string} jour
 */
export function ligneScan(ligne, el, jour) {
  const chemin = (el.dossier ? el.dossier + '/' : '') + el.nom;
  const texte = masquerAcces(el.texte); // C17 : un relevé de gérant porte le code et le mot de passe de son portail
  return { id: ligne.id, source: 'document', texte: couper(chemin + '\n' + texte, TEXTE_MAX), meta: { ...(ligne.meta || {}), ocr: jour, ocr_texte: couper(texte, TEXTE_MAX) } };
}

/**
 * Audit 2 (M1) : la synchro OneDrive réécrit la ligne du fichier (texte = chemin, meta = dossier) et effaçait le texte lu
 * dans le scan (le portable ne le renvoie jamais). Le texte est gardé dans meta.ocr_texte et remis à chaque réécriture.
 * Lecture impossible = erreur (la synchro ne doit pas avancer en perdant le texte).
 * @param {any[]} lignes @param {(path: string) => Promise<any>} lire
 */
export async function garderOcr(lignes, lire) {
  const parId = new Map();
  for (let i = 0; i < lignes.length; i += 100) {
    const ids = lignes.slice(i, i + 100).map((l) => l.id);
    for (const x of (await lire(`qg_memoire?select=id,texte,meta&id=in.${dansListe(ids)}&meta->>ocr=not.is.null`)) || []) parId.set(x.id, x);
  }
  return lignes.map((l) => {
    const x = parId.get(l.id); if (!x) return l;
    const m = x.meta || {}; const ocr = m.ocr_texte || String(x.texte || '').split('\n').slice(1).join('\n'); // anciennes lignes : texte après le chemin
    return ocr ? { ...l, texte: couper(String(l.texte || '') + '\n' + ocr, TEXTE_MAX), meta: { ...(l.meta || {}), ocr: m.ocr, ocr_texte: ocr } } : l;
  });
}

/**
 * Audit 4 (F1) : une ligne de scan refusée attend dans la file (REFUS.lignes, « a_reecrire ») ; la synchro OneDrive réécrivait la
 * ligne du même fichier sans texte lu, ce qui l'effaçait de la file : le texte du scan était perdu. Le texte en attente est
 * maintenant fusionné dans la ligne écrite (qui garde meta.ocr_texte, et lève donc l'attente sans rien perdre).
 * @param {any[]} lignes @param {Map<string, any> | undefined} attente
 */
export function fusionnerOcr(lignes, attente) {
  return lignes.map((l) => {
    const q = attente && attente.get(l.id); const m = (q && q.meta) || {};
    if (!m.ocr_texte || (l.meta || {}).ocr_texte) return l;
    const ocr = couper(String(m.ocr_texte), TEXTE_MAX);
    return { ...l, texte: couper(String(l.texte || '') + '\n' + ocr, TEXTE_MAX), meta: { ...(l.meta || {}), ocr: m.ocr, ocr_texte: ocr } };
  });
}

// Audit 04/12 (B2) : le nom venu du portable et celui gardé en base peuvent différer d'un espace double ou de la forme
// des accents (NFD du Finder / NFC de Windows) : on cherche toutes les variantes d'un coup.
export function variantes(s) {
  const v = new Set();
  for (const f of ['NFC', 'NFD']) { const n = String(s || '').normalize(/** @type {any} */ (f)); v.add(n); v.add(n.replace(/[ \t\u00a0]+/g, ' ').trim()); }
  return [...v];
}
const entreGuillemets = (x) => '"' + x.replace(/["\\]/g, (c) => '\\' + c) + '"';
const dansListe = (l) => encodeURIComponent('(' + l.map(entreGuillemets).join(',') + ')');

// Lot scans-recherche-1 (23/12/2026) : chercher par titre seul lisait les 73 000 lignes de documents une à une (6,5 à 15 s, coupé
// à 8 s). L'index des mots de la base (colonne tsv : titre, personnes, texte) sert maintenant de filtre large ; le titre exact et
// le dossier jugent toujours. Mots ignorés par la base en français, 4 lettres et plus (les plus courts ne comptent jamais seuls).
const PETITS_MOTS = new Set(('avec dans elle leur mais notre nous pour votre vous suis sommes sont sera serai seraient serais serait seras serez seriez serions '
  + 'serons seront soient sois soit soyez soyons furent fusse fussent fusses fussiez fussions aient aies aura aurai auraient aurais aurait auras aurez auriez '
  + 'aurions aurons auront eues avaient avais avait avez aviez avions avons ayant ayante ayantes ayants ayez ayons eurent eusse eussent eusses eussiez eussions').split(' '));
/**
 * Condition de mots (PostgREST) d'un nom de fichier, ou null si le nom n'a aucun mot que la base sait chercher.
 * Accents retirés comme le fait la base ; un nom qui garde un caractère hors ASCII (« – », « œ », « € ») est cherché par ses seuls
 * mots ASCII, car la base et le programme peuvent ramener ce caractère à des lettres différentes.
 * Demi-caractère isolé : null aussi, car aucune adresse ne peut le porter (tout l'import s'arrêtait).
 * @param {string} nom @returns {string | null}
 */
export function conditionMots(nom) {
  if (sansDemi(nom) !== String(nom || '')) return null;
  const mots = String(nom || '').normalize('NFD').replace(/[\u0300-\u0362]/g, '').split(/[ \t\u00a0]+/).filter(Boolean);
  const special = mots.some((m) => !/^[!-~]+$/.test(m));
  const t = (special ? mots.filter((m) => /^[!-}][!-~]*$/.test(m)) : mots).join(' '); // « ~mot » : découpé autrement par la base selon ce qui précède
  const nu = t.replace(/&[^;\s]*;/g, ' '); // « &#39; » est ignoré par la base
  const cherchable = /\d|[a-z]\.[a-z]/i.test(nu) || (nu.match(/[a-z]{4,}/gi) || []).some((m) => !PETITS_MOTS.has(m.toLowerCase()));
  return cherchable ? `tsv.${special ? 'plfts' : 'phfts'}(french).${entreGuillemets(t)}` : null;
}

// ---------- Fichiers techniques (déplacé de api/_souvenirs.js le 04/12, qui le ré-exporte) ----------
// 18/11 (audit, accord de Franck) : fichiers techniques (code, caches, copies de pages web) jamais mis en mémoire :
// ~34 000 lignes qui encombraient les recherches. Les fichiers restent dans OneDrive.
// 25/11 : + caches de navigateur (25 000 fichiers « browser_profile/…/Code Cache » de My Trading IA, ~45 Mo de base).
// Audit 04/12 (B4) : « dist », « build », « Cache » et « …_files » seuls attrapaient aussi des dossiers de Franck
// (« Build maison », « Cache » d'un client, « Photos_files ») : ils ne comptent plus que sous un dossier technique
// connu (browser_profile, User Data, node_modules, projet Python/JS) ; les noms sans ambiguïté restent partout.
const DOSSIER_TECH = /(^|\/)(browser_profile|User Data|Code Cache|Cache_Data|GPUCache|ShaderCache|GrShaderCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|Service Worker|IndexedDB|Local Storage|Session Storage|blob_storage|Crashpad|node_modules|\.git|\.?venv|__pycache__|site-packages|_internal|\.next|\.cache|tzdata|_tcl_data|tcl[0-9.]+|tk[0-9.]+|vers-qg)(\/|$)/i;
const DOSSIER_TECH_SOUS = /(^|\/)(browser_profile|User Data|node_modules|\.?venv|site-packages|src|app|frontend|backend)\/(.*\/)?(dist|build|Cache)(\/|$)/i;
// Audit 04/12 (H3) : un dossier « TVA 20% » faisait planter decodeURIComponent et bloquait la synchro OneDrive
// à chaque passage : chemin gardé tel quel s'il n'est pas décodable.
const PAGE_WEB = /_(fichiers|files)(\/|$)/i; // copie de page web (« Page_files ») : seulement ses morceaux techniques, jamais un PDF rangé là
const FICHIER_WEB = /\.(js|css|gif|png|svg|ico|htm|html|woff2?|ttf|json|xml)$/i;
export const decoder = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const FICHIER_TECH = /\.(map|pyc|pyd|pyo|dll|so|o|class|exe|whl)$/i;
export function fichierTechnique(f) {
  const dossier = ((f.parentReference && f.parentReference.path) || '').replace(/^\/drive\/root:\/?/, '');
  const d = decoder(dossier);
  return estCopieArchive(f.name) || DOSSIER_TECH.test(d) || DOSSIER_TECH_SOUS.test(d) || FICHIER_TECH.test(f.name || '') || (PAGE_WEB.test(d) && FICHIER_WEB.test(f.name || ''));
}

const chem = (p) => p.split('/').map(encodeURIComponent).join('/');

// Audit 2 (G3) : la liste suit @odata.nextLink (les lots « fait - … » restent : au-delà de 200 fichiers, les nouveaux n'étaient plus vus).
async function listerLots(h) {
  const out = []; let url = `${G}/me/drive/root:/${chem(DOSSIER_LOTS)}:/children?$select=id,name,file&$top=200`;
  for (let p = 0; url; p++) {
    if (p >= 100) throw new Error('lots des scans : liste trop longue (plus de 100 pages)');
    const r = await fetch(url, { headers: h });
    if (r.status === 404 && !p) return null; // le portable n'a encore rien déposé
    if (!r.ok) throw new Error('lots des scans illisibles (' + r.status + ')');
    const d = await r.json(); out.push(...(d.value || [])); url = d['@odata.nextLink'] || null;
  }
  return out;
}
export const RESTE = /-reste\.json$/i;
// C116 (relecture) : recherche par paquets (une requête pour PAQUET textes au plus) ; un texte dont la recherche rate ECHECS_MAX
// fois (texte « poison », nom qui fait planter la requête) passe dans les « restes » au lieu de bloquer le lot.
// Lot scans-garder-1 (22/12/2026) : base trop lente = échecs sans faute du texte ; dans un « reste », chaque texte est recherché
// de nouveau à chaque relecture (une par jour), et un échec le garde pour le lendemain.
export const PAQUET = 50, ECHECS_MAX = 3;
const LIMITE_URL = 6000, LIMITE_LIGNES = 1000;
const brut = (/** @type {any} */ e) => ({ chemin: (e.dossier ? e.dossier + '/' : '') + e.nom, texte: e.texte, ...(e.echecs ? { echecs: e.echecs } : {}) });
// Audit 2 (G2) : textes dont le fichier n'est pas (encore) en base → lot « …-reste.json » relu aux passages suivants
// (avant : comptés « sans_fichier » et perdus au renommage « fait »). Gardé sans limite de durée (22/12 : plus d'abandon à 30 jours) ;
// limite connue : ces lots s'accumulent, et « en_attente » ne compte que ceux lus à ce passage.
// C116 : le lot « reste » note le jour de sa lecture (« vu ») : il n'est relu qu'une fois par jour.
// Renvoie true si le lot lu peut être marqué « fait ».
async function garderReste(h, f, lot, restes, st, jour) {
  const depuis = (RESTE.test(f.name) && lot && lot.depuis) || jour;
  const url = RESTE.test(f.name) ? `${G}/me/drive/items/${f.id}/content` : `${G}/me/drive/root:/${chem(DOSSIER_LOTS + '/' + f.name.replace(/\.json$/i, '-reste.json'))}:/content`;
  const corps = JSON.stringify({ version: 1, depuis, vu: jour, elements: restes.map(brut) }); // échecs gardés (F6)
  const r = await fetch(url, { method: 'PUT', headers: { ...h, 'Content-Type': 'application/json' }, body: corps });
  if (!r.ok) { st.erreur = f.name + ' : textes sans fichier pas mis de côté (' + r.status + '), lot gardé'; return false; }
  st.en_attente = (st.en_attente || 0) + restes.length;
  return !RESTE.test(f.name); // un lot « reste » réécrit garde son nom : relu le lendemain
}

/** C116 : prochain paquet à chercher (PAQUET textes au plus, adresse de la requête bornée), à partir de i. */
function paquetDe(els, i, max) {
  const p = []; let n = 0;
  for (let k = i; k < els.length && p.length < max; k++) {
    const l = dansListe(variantes(els[k].nom)).length + encodeURIComponent(conditionMots(els[k].nom) + ',').length;
    if (p.length && n + l > LIMITE_URL) break;
    p.push(els[k]); n += l;
  }
  return p;
}
/** C116 : une requête pour tout le paquet (mots puis titre exact), le dossier est rapproché ici ; renvoie la ligne trouvée de chaque texte ou null. */
async function lirePaquet(paquet, lire) {
  const noms = [...new Set(paquet.flatMap((el) => variantes(el.nom)))];
  const mots = [...new Set(paquet.map((el) => conditionMots(el.nom)))];
  const t = (await lire(`qg_memoire?select=id,titre,meta&source=eq.document&id=gte.fichier:&id=lt.${FIN_FICHIER}&titre=in.${dansListe(noms)}&or=${encodeURIComponent('(' + mots.join(',') + ')')}&limit=${LIMITE_LIGNES}`)) || [];
  if (t.length >= LIMITE_LIGNES) throw new Error('réponse au plafond de ' + LIMITE_LIGNES + ' lignes, peut-être incomplète'); // jamais lue comme complète : refaite nom par nom
  return paquet.map((el) => {
    const n = new Set(variantes(el.nom)), d = new Set(variantes(el.dossier));
    return t.find((x) => n.has(x.titre) && x.meta && typeof x.meta.dossier === 'string' && d.has(x.meta.dossier)) || null;
  });
}

/**
 * Lit les lots déposés, recopie chaque texte dans la ligne du fichier, renomme le lot « fait - … ».
 * Audit 2 : un lot n'est marqué « fait » qu'après lecture complète (JSON valide, base lisible, chaque texte écrit ou mis de côté).
 * Audit 3 (G-1) : refus = lignes refusées mises de côté par ecrire (REFUS.lignes de _souvenirs.js, réécrites par la file
 * « a_reecrire », abandon compté après 20 essais). Une ligne refusée ET mise de côté ne bloque plus le lot (avant : relu sans fin).
 * C116 (13/12) : un lot pas fini dans le temps donné était relu EN ENTIER au passage suivant : un gros lot n'était jamais fini,
 * « suite » restait vrai et memoire.yml rappelait 25 fois (17,5 min toutes les 3 h). Maintenant ce qui est lu est écrit, le lot
 * est réécrit avec le reste seulement et reprend là où il s'était arrêté. Au moins un paquet est lu par appel : un appel peut
 * dépasser son temps de la durée d'une requête. Les lots nouveaux passent avant les « reste », relus une fois par jour au plus,
 * et un « reste » ne met jamais « suite » à vrai (il ne fait pas rappeler la mémoire).
 * @param {{ at: string, fin: number, lire: (path: string, opts?: any) => Promise<any>, ecrire: (l: any[]) => Promise<number>, jour?: string, refus?: Map<string, any> }} o
 */
export async function importerScans({ at, fin, lire, ecrire, jour = new Date().toISOString().slice(0, 10), refus }) {
  const h = { Authorization: 'Bearer ' + at };
  const tous = await listerLots(h);
  if (!tous) return { lots: 0 };
  const rang = (/** @type {any} */ f) => (RESTE.test(f.name) ? 1 : 0);
  const lots = tous.filter((f) => f.file && /^lot-.*\.json$/i.test(f.name)).sort((a, b) => rang(a) - rang(b) || a.name.localeCompare(b.name));
  const st = /** @type {any} */ ({ lots: 0, textes: 0, sans_fichier: 0 });
  for (const f of lots) {
    const reste = RESTE.test(f.name);
    if (Date.now() > fin - 3000) { if (!reste) st.suite = true; break; }
    const c = await fetch(`${G}/me/drive/items/${f.id}/content`, { headers: h });
    if (!c.ok) { st.erreur = f.name + ' illisible (' + c.status + ')'; continue; }
    let lot;
    try { lot = JSON.parse(await c.text()); } catch { st.erreur = f.name + ' : pas du JSON, lot gardé'; continue; } // audit 2 (F4)
    if (reste && lot && lot.vu === jour) continue; // C116 : déjà relu aujourd'hui
    const lignes = [], restes = [], aChercher = []; let ko = null, faits = 0, unParUn = 0;
    // scans-recherche-1 : un nom sans mot cherchable est gardé sans requête (jamais dit absent) ; compté à part, d'après son nom.
    for (const el of elementsDuLot(lot)) (!conditionMots(el.nom) || (!reste && (el.echecs || 0) >= ECHECS_MAX) ? restes : aChercher).push(el); // F6 : texte poison mis de côté ; cherché de nouveau dans un « reste »
    while (faits < aChercher.length) {
      if (faits && Date.now() > fin - 2000) break;
      const paquet = paquetDe(aChercher, faits, faits < unParUn ? 1 : PAQUET);
      let trouves;
      try { trouves = await lirePaquet(paquet, lire); } catch (e) { // audit 2 (G2) : base illisible ≠ fichier absent
        if (paquet.length > 1) { unParUn = faits + paquet.length; continue; } // F6 : paquet refusé → un par un pour trouver le texte en cause
        const el = paquet[0]; el.echecs = (el.echecs || 0) + 1;
        if (reste) st.erreur = f.name + ' : recherche ratée (' + String((e && e.message) || e).slice(0, 120) + '), texte gardé pour demain';
        if (reste || el.echecs >= ECHECS_MAX) { restes.push(el); faits++; continue; } // F6 : 3e échec sur ce texte : mis de côté, le lot avance
        ko = e; break;
      }
      paquet.forEach((el, k) => { if (trouves[k]) lignes.push(ligneScan(trouves[k], el, jour)); else restes.push(el); });
      faits += paquet.length;
    }
    if (ko || faits < aChercher.length) {
      await reprendreLot(h, f, lot, lignes, restes, aChercher.slice(faits), ecrire, refus, st);
      if (ko) st.erreur = f.name + ' : base illisible (' + String((ko && ko.message) || ko).slice(0, 120) + '), reste du lot gardé';
      if (!reste) st.suite = true;
      break;
    }
    const voulues = new Set(lignes.map((x) => x.id)).size; // un même fichier deux fois dans le lot = une seule ligne écrite
    if (lignes.length) {
      // Audit 04/12 (H2) : le lot n'est marqué « fait » que si la base a VRAIMENT pris toutes ses lignes ;
      // sinon il reste en place et sera relu au prochain passage (écriture sans doublon).
      let ecrites = 0;
      try { ecrites = await ecrire(lignes); } catch (e) { st.erreur = f.name + ' : écriture refusée (' + String((e && e.message) || e).slice(0, 120) + ')'; continue; }
      st.textes += ecrites;
      const deCote = refus ? [...new Set(lignes.map((x) => x.id))].filter((id) => refus.has(id)).length : 0;
      if (ecrites + deCote < voulues) { st.erreur = f.name + ' : ' + (voulues - ecrites) + ' ligne(s) refusée(s) par la base, lot gardé pour le prochain passage'; continue; }
      if (deCote) st.mis_de_cote = (st.mis_de_cote || 0) + deCote;
    }
    const tousRestes = [...elementsDuLot(lot && lot.restes), ...restes]; // C116 : fichiers inconnus vus aux morceaux précédents
    const pasCherches = tousRestes.filter((el) => !conditionMots(el.nom)).length;
    st.sans_fichier += tousRestes.length - pasCherches;
    if (pasCherches) st.pas_cherches = (st.pas_cherches || 0) + pasCherches;
    if (tousRestes.length && !(await garderReste(h, f, lot, tousRestes, st, jour))) continue;
    const p = await fetch(`${G}/me/drive/items/${f.id}`, { method: 'PATCH', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: PREFIXE_FAIT + f.name }) });
    if (!p.ok) { st.erreur = f.name + ' : pas renommé (' + p.status + '), relu au prochain passage'; continue; }
    st.lots++;
  }
  return st;
}

/**
 * C116 : lot coupé par le temps (ou par une recherche ratée). Les lignes déjà lues sont écrites (si la base ne les prend pas
 * toutes, le lot reste entier) ; le lot est réécrit sous le même nom avec les éléments pas encore lus (« elements », avec leurs
 * échecs) et les fichiers inconnus déjà vus (« restes »). Sans « vu » : un « reste » coupé reprend au passage suivant.
 */
async function reprendreLot(h, f, lot, lignes, restes, aLire, ecrire, refus, st) {
  if (lignes.length) {
    let ecrites = 0;
    try { ecrites = await ecrire(lignes); } catch (e) { st.erreur = f.name + ' : écriture refusée (' + String((e && e.message) || e).slice(0, 120) + ')'; return false; }
    st.textes += ecrites;
    const deCote = refus ? [...new Set(lignes.map((x) => x.id))].filter((id) => refus.has(id)).length : 0;
    if (ecrites + deCote < new Set(lignes.map((x) => x.id)).size) { st.erreur = f.name + ' : ligne(s) refusée(s), lot gardé entier'; return false; }
  }
  const corps = { version: 1, ...(lot && lot.depuis ? { depuis: lot.depuis } : {}), elements: aLire.map(brut), restes: [...elementsDuLot(lot && lot.restes), ...restes].map(brut) };
  const r = await fetch(`${G}/me/drive/items/${f.id}/content`, { method: 'PUT', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  if (!r.ok) { st.erreur = f.name + ' : reste du lot pas réécrit (' + r.status + '), relu au prochain passage'; return false; }
  st.morceaux = (st.morceaux || 0) + 1;
  return true;
}

/** Étape de la synchro OneDrive (api/_souvenirs.js) : ne la fait jamais échouer. Renvoie true s'il reste des lots. */
export async function etapeScans({ stats, ...o }) {
  try { stats.scans = await importerScans(/** @type {any} */ (o)); return !!stats.scans.suite; }
  catch (e) { stats.scans_erreur = String((e && e.message) || e).slice(0, 200); return false; }
}

/**
 * D174 (15/12/2026) : texte lu (OCR) des fichiers OneDrive donnés, par id OneDrive, gardé dans la mémoire (qg_memoire, id « fichier:… »,
 * meta.ocr_texte). Sert au pointage LMNP pour lire chaque ticket d'un PDF de tickets groupés. Mémoire absente ou illisible : aucun texte
 * (le pointage garde ses questions), jamais un montant deviné. @param {string[]} ids @returns {Promise<{ textes: Map<string, string>, erreur: string|null }>}
 */
export async function textesLus(ids, { delai = 10000 } = {}) {
  const textes = new Map();
  const tous = [...new Set((ids || []).filter(Boolean))], liste = tous.slice(0, 200);
  if (!liste.length) return { textes, erreur: null };
  const signal = AbortSignal.timeout(delai); // relecture D174 (M3) : jamais plus que le budget des 60 s du serveur
  try {
    const { lireMemoire, memoireActive } = await import('./_souvenirs.js');
    if (!memoireActive()) return { textes, erreur: 'mémoire non branchée' };
    for (let i = 0; i < liste.length; i += 40) {
      const tranche = liste.slice(i, i + 40).map((id) => `"fichier:${String(id).replace(/["\\]/g, '')}"`).join(',');
      const r = await lireMemoire(`qg_memoire?select=id,ocr:meta->>ocr_texte&id=in.(${encodeURIComponent(tranche)})`, { signal });
      for (const x of r || []) if (x && x.ocr) textes.set(String(x.id).slice('fichier:'.length), String(x.ocr));
    }
    return { textes, erreur: tous.length > liste.length ? `${tous.length - liste.length} PDF de tickets au-delà de 200 non lus` : null }; // relecture D174 (M4)
  } catch (e) { return { textes: new Map(), erreur: String((e && e.message) || e).slice(0, 200) }; }
}
