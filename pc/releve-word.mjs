// Relevé du Word de Franck « Collecte compta 2026 - sites et sources » (COL14, 07/12/2026) pour la comparaison Word / outil
// de l'écran /sites (l'outil fait foi). Lu sur ce PC (OneDrive synchronisé), écrit dans OneDrive
// « 00 - Claude/Passages sites/releve-word.json » où le serveur le lit (api/_sites.js › comparaisonWord).
// Fichier lu : le même Word que pc/coffre.mjs, celui qui a une colonne MDP, version la plus récente (aucun plafond) ; s'il
// n'a pas de colonne MDP, c'est signalé (aucune version plus ancienne lue à sa place) ; l'extraction de l'outil (nom sans
// numéro de version) est écartée ; .xlsx non lus.
// Règles (SEC3, SEC4 ; trois relectures du 07/12) :
//  - tous les tableaux du Word ; titres normalisés comme pc/coffre.mjs (espaces, casse) ; lignes de titres répétées sautées ;
//    chaque tableau doit avoir « Site » ET « Identifiant » (sinon pas relevé) ; une autre colonne de l'outil absente = « non
//    comparée » (ni erreur ni écart) ;
//  - cellules fusionnées (gridSpan, hMerge) remises à leur vraie colonne ; fusion vers le bas (vMerge) = valeur du dessus ;
//    une ligne est REFUSÉE (pas relevée, erreur avec n° de tableau et de ligne, jamais le texte) si : autre nombre de colonnes
//    ou autre gridBefore / gridAfter que ses titres, cellule fusionnée sur une colonne comparée, vMerge sans ligne au-dessus,
//    tableau dans une cellule, suivi des modifications (*PrChange, ins, del, cellIns, cellDel, cellMerge), mc:AlternateContent,
//    du texte sans Site, ou du texte dans une autre colonne avec Site et Identifiant vides ; un en-tête dans un de ces cas, ou
//    du mc:AlternateContent entre les lignes : tout le tableau n'est pas relevé. Toute erreur → « Word pas relu » à l'écran ;
//  - seules les cellules des 6 colonnes de l'outil sont décodées en texte : mot de passe, « Description », « Description 2 »
//    ne sont jamais décodées ni envoyées (une ligne vide ailleurs est seulement testée « a du texte ou non ») ;
//  - les 6 valeurs ne sortent qu'en empreinte (scrypt, sel tiré au hasard à chaque relevé) ; seul « compte clos oui/non »
//    (« compte clos » ou « clos le » dans le nom du site) sort en clair ;
//  - aucun Word trouvé ou illisible : le relevé le dit (« erreur ») et l'écran affiche « Word pas relu ».
// Lancé à la fin de pc/passage-sites.bat (node pc/factures.mjs --passage), ou seul : node pc/releve-word.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lireZip } from '../api/_zip.js';
import { texteCelluleDocx, celluleATexte, celluleTexteMasque as masqueAvec, contenuSpecial } from '../api/_sites.js';
import { COLONNES_COMPAREES, TITRE_COMPARE, normeTitre, empreinteIdentifiant, empreinteSite, marqueClos, VERSION_RELEVE } from '../api/_comparaison_word.js';
import { dossierOneDrive, heureParis } from './sites.mjs';
import { racinesTableau, rechercheTableaux } from './coffre.mjs';

// titres connus (une ligne de titres en a au moins deux) ; colonnes « mot de passe » de Franck, comme pc/coffre.mjs
const TITRES_MDP = ['mdp', 'homonyme', 'note perso franck', 'description 2'];
const TITRES_NUMERO = ['n°', 'no'];
const TITRES_CONNUS = new Set([...TITRE_COMPARE.keys(), ...TITRES_NUMERO, 'description', ...TITRES_MDP]);
const SUIVI_LIGNE = /<w:\w*PrChange\b|<w:(ins|del)\b/, SUIVI_CELLULE = /<w:\w*PrChange\b|<w:cell(Ins|Del|Merge)\b/;
const ALTERNATIF = /<mc:AlternateContent\b/;
// titres de section connus (liste fermée) : seule une ligne d'une cellule pleine largeur qui en est un est sautée sans rien dire
const sansAccent = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').replace(/[\s:.;–—-]+$/, '').trim();
export const TITRES_SECTION = new Set(['banques', 'banque', 'assurances', 'assurance', 'energie', 'electricite', 'gaz', 'eau', 'impots', 'impot', 'immobilier',
  'telephonie', 'telephone', 'internet', 'abonnements', 'abonnement', 'fournisseurs', 'sante', 'mutuelles', 'mutuelle', 'transports', 'transport', 'credits', 'credit',
  'divers', 'autres', 'perso', 'personnel', 'fci', 'chelsy', 'chelsy invest', 'lmnp', 'societes', 'administratif', 'sites', 'comptes', 'logiciels', 'paiements']);
/** Une ligne pleine largeur est-elle un titre de section connu ? @param {string} texte */
export const titreDeSection = (texte) => TITRES_SECTION.has(sansAccent(texte));
// styles masqués du Word en cours (styles.xml) ; null = styles.xml illisible (tout style de caractère est alors « spécial »)
/** @type {Set<string> | null} */
let caches = new Set();
const celluleTexteMasque = (/** @type {string} */ x) => masqueAvec(x, caches);
const special = (/** @type {string} */ x) => contenuSpecial(x, caches);
/** Du contenu, quel qu'il soit (texte visible, masqué ou spécial) ? oui / non seulement. @param {string} x */
const aContenu = (x) => celluleATexte(x) || celluleTexteMasque(x) || special(x) || AVEC_CONTENU.test(x);
/**
 * Noms des styles masqués d'un styles.xml (w:vanish ou w:specVanish dans leur définition, ou hérités par w:basedOn) ; null si
 * styles.xml manque ou est illisible. @param {string | null} xml
 */
export function stylesMasques(xml) {
  if (typeof xml !== 'string' || !/<w:styles\b/.test(xml)) return null;
  const defs = [...xml.matchAll(/<w:style\b[^>]*?w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)].map((m) => ({ id: m[1], base: (m[2].match(/<w:basedOn\b[^>]*w:val="([^"]+)"/) || [])[1], cache: /<w:vanish\b(?![^>]*w:val="(?:0|false|off)")|<w:specVanish\b/.test(m[2]) }));
  const s = new Set(defs.filter((d) => d.cache).map((d) => d.id));
  for (let n = 0; n < 20; n++) for (const d of defs) if (d.base && s.has(d.base)) s.add(d.id);
  return s;
}
// contenu d'un morceau de texte (w:t, ou m:t des équations), même s'il n'est pas lisible tel quel (CDATA, commentaire)
const AVEC_CONTENU = /<[wm]:t(?: [^>]*)?>\s*(?:[^\s<]|<(?!\/[wm]:t>))/;
/** Titre du Word laissé sans rien dire : exactement « Collecte compta AAAA - sites et sources (vN) », sans rien d'autre. */
const TITRE_DOCUMENT = /^collecte compta \d{4}\s*[-–—:]\s*sites et sources(?:\s+\(?v\d+(?:,\s*\d{1,2}\/\d{1,2}\/\d{4})?\)?)?$/;
/**
 * Titre laissé sans rien dire (liste fermée, quel que soit son style) : titre de section connu, ou le titre exact du document ;
 * texte court d'une seule ligne seulement. @param {string} texte
 */
export const titreConnu = (texte) => !/\n/.test(texte.trim()) && texte.length <= 80 && (titreDeSection(texte) || TITRE_DOCUMENT.test(sansAccent(texte)));
/** Texte brut d'un morceau (texte masqué et équations compris, morceaux collés), seulement pour son empreinte. @param {string} x */
export const texteBrut = (x) => [...String(x).matchAll(/<[wm]:t(?: [^>]*)?>([^<]*)<\/[wm]:t>/g)].map((m) => m[1]).join('');
/** Élément à vérifier : texte (pour l'empreinte), masque (texte masqué), vide (texte présent mais illisible pour l'empreinte). @param {string} quoi @param {string} ou @param {string} xml */
const element = (quoi, ou, xml) => { const texte = texteBrut(xml); return { quoi, ou, texte, masque: celluleTexteMasque(xml), special: special(xml), vide: !texte.trim() }; };
const rang = (k) => (k === 1 ? '1er' : `${k}e`);
/**
 * Paragraphes non vides hors des tableaux, à vérifier : [{ quoi, ou, texte, masque, vide }] (texte gardé sur le PC, seule son
 * empreinte sort) ; ou = repère que Franck retrouve dans Word : « après le tableau N, Ke paragraphe non vide » (ou « avant le
 * tableau 1 »). Laissé : vide, ou titre connu sans aucun texte masqué. Tout le corps est lu, sauts de section compris.
 * @param {string} xml @param {any[]} tableaux
 */
export function paragraphesHorsTableaux(xml, tableaux) {
  const debut = xml.search(/<w:body\b/), fin = xml.lastIndexOf('</w:body>');
  const bornes = [debut < 0 ? 0 : debut, ...tableaux.flatMap((t) => [t.ouvreXml, t.fermeXml]), fin < 0 ? xml.length : fin];
  const sortie = [];
  for (let s = 0; s * 2 + 1 < bornes.length; s++) {
    const morceau = xml.slice(bornes[s * 2], bornes[s * 2 + 1]);
    let k = 0;
    for (const bout of morceau.split(/<\/w:p>/)) {
      const p = `${bout}</w:p>`; // paragraphe refermé (styles de paragraphe lus)
      if (!AVEC_CONTENU.test(p) && !special(p) && !celluleTexteMasque(p)) continue;
      k++;
      if (!celluleTexteMasque(p) && !special(p) && titreConnu(texteCelluleDocx(p))) continue;
      const ou = !tableaux.length ? `${rang(k)} paragraphe non vide` : s === 0 ? `avant le tableau 1, ${rang(k)} paragraphe non vide` : `après le tableau ${s}, ${rang(k)} paragraphe non vide`;
      sortie.push(element('paragraphe', ou, p));
    }
  }
  return sortie;
}
// une case n'est décodée pour lire un titre que si elle est courte et contient les lettres d'un titre connu
const LETTRES_TITRE = /(?:^|[^\p{L}\d])(?:sites?|identifiants?|adresse|connexion|mode|module|source|paiement|n°|no|description|mdp|homonyme|note)(?![\p{L}\d])/iu;
/** Titre normalisé d'une case, ou « ? » (case avec texte, non décodée), ou ''. @param {string} xml */
export const titreCase = (xml) => {
  const brut = xml.replace(/<[^>]+>/g, '');
  if (!special(xml) && !celluleTexteMasque(xml) && xml.length <= 4000 && brut.length <= 60 && LETTRES_TITRE.test(brut)) return normeTitre(texteCelluleDocx(xml));
  return aContenu(xml) ? '?' : '';
};
const val = (xml, balise) => { const m = xml.match(new RegExp(`<w:${balise}\\b[^>]*?w:val="(\\d+)"`)); return m ? Number(m[1]) : 0; };

/**
 * Tableaux d'un document.xml, imbrication comprise : [{ alt, rangs: [{ avant, apres, total, suivi, alt, cellules: [{ xml, debut,
 * largeur, fusion, suite, suivi, imbrique }] }] }]. debut et largeur en colonnes de la grille ; aucun texte n'est décodé ici.
 * @param {string} xml
 */
export function tableauxDocx(xml) {
  const tableaux = [];
  let prof = 0, tab = null, rang = null, cel = null, alt = 0, zone = 0;
  for (const m of xml.matchAll(/<(\/?)(?:w:(tbl|tr|tc|txbxContent)|mc:(AlternateContent))(?=[\s>/])[^>]*?(\/?)>/g)) {
    const ferme = m[1] === '/', vide = m[4] === '/', fin = Number(m.index) + m[0].length;
    if (m[3]) { if (!vide) alt += ferme ? -1 : 1; continue; } // profondeur des mc:AlternateContent (Choice et Fallback)
    if (m[2] === 'txbxContent') { if (!vide) zone += ferme ? -1 : 1; continue; } // profondeur des zones de texte (w:pict, w:drawing)
    if (m[2] === 'tbl') {
      if (vide) continue;
      // tableau de premier niveau ouvert dans un mc:AlternateContent (zone de texte) : relu deux fois sinon (Choice et Fallback)
      if (!ferme) { prof++; if (prof === 1) tableaux.push(tab = { ouvreXml: Number(m.index), debutXml: fin, finXml: fin, fermeXml: fin, rangs: [], dansAlt: alt > 0, dansZone: zone > 0 }); else if (prof === 2 && cel) cel.imbrique = true; } else { if (prof === 1 && tab) { tab.finXml = Number(m.index); tab.fermeXml = fin; } prof--; }
      continue;
    }
    if (prof !== 1) continue;
    if (m[2] === 'tr') {
      if (!ferme) { rang = { ouvreXml: Number(m.index), debutXml: fin, finXml: fin, cellules: [] }; if (vide) rang = null; else tab.rangs.push(rang); } else if (rang) { rang.finXml = Number(m.index); rang.fermeXml = fin; rang = null; }
      continue;
    }
    if (!rang) continue;
    if (!ferme) { cel = { debutXml: fin, finXml: fin, imbrique: false }; rang.cellules.push(cel); if (vide) cel = null; } else if (cel) { cel.finXml = Number(m.index); cel = null; }
  }
  for (const t of tableaux) {
    // mc:AlternateContent entre les lignes (Choice et Fallback comptés deux fois) : tableau refusé
    let horsLignes = xml.slice(t.debutXml, t.finXml);
    for (const r of [...t.rangs].reverse()) horsLignes = horsLignes.slice(0, r.ouvreXml - t.debutXml) + horsLignes.slice((r.fermeXml ?? r.finXml) - t.debutXml);
    t.alt = ALTERNATIF.test(horsLignes);
    for (const r of t.rangs) {
      // propriétés de la ligne : tout ce qui précède la 1re cellule ; suivi des modifications = ligne refusée (jamais d'ancienne grille)
      const tete = xml.slice(r.debutXml, r.cellules.length ? r.cellules[0].debutXml : r.finXml);
      r.suivi = SUIVI_LIGNE.test(tete);
      r.alt = ALTERNATIF.test(xml.slice(r.debutXml, r.finXml));
      const trPr = r.suivi ? '' : (tete.match(/<w:trPr>[\s\S]*?<\/w:trPr>/) || [''])[0];
      r.avant = val(trPr, 'gridBefore'); r.apres = val(trPr, 'gridAfter');
      let pos = r.avant;
      for (const c of r.cellules) {
        c.xml = xml.slice(c.debutXml, c.finXml);
        if (/<w:txbxContent\b/.test(c.xml)) c.imbrique = true; // zone de texte dans la cellule : comme un tableau dedans
        const tcPr = c.xml.slice(0, (c.xml.search(/<w:(p|tbl|sdt|customXml)[\s>/]/) + 1 || c.xml.length + 1) - 1);
        c.suivi = SUIVI_CELLULE.test(tcPr);
        c.largeur = Math.max(1, val(tcPr, 'gridSpan') || 1); c.fusion = c.largeur > 1 || /<w:hMerge\b/.test(tcPr); c.debut = pos;
        c.suite = /<w:vMerge\b/.test(tcPr) && !/<w:vMerge\b[^>]*w:val="restart"/.test(tcPr); // fusion vers le bas : suite du dessus
        pos += c.largeur;
      }
      r.total = pos + r.apres;
    }
  }
  return tableaux;
}

/**
 * Lit tous les tableaux du Word et rend les lignes des 6 colonnes de l'outil (en texte, null = colonne absente de ce tableau),
 * sans jamais décoder une autre cellule.
 * @param {string} xml document.xml
 * @returns {{ lignes: (string | null)[][], refs: string[], laissees: Set<string>, nonComparees: Set<string>, erreurs: string[], aColonneMdp: boolean, unesCellules: number, horsTableaux: number, aVerifier: { quoi: string, ou: string, texte: string, masque: boolean, vide: boolean }[] }}
 */
export function lignesDuWord(xml, stylesXml = null) {
  caches = stylesMasques(stylesXml);
  const lignes = [], refs = [], laissees = new Set(), nonComparees = new Set(), erreurs = [];
  const tous = tableauxDocx(xml);
  let unesCellules = 0; // lignes d'une cellule pleine largeur avec des données, sautées mais comptées (jamais cachées)
  /** @type {{ quoi: string, ou: string, texte: string, masque: boolean, vide: boolean }[]} */
  const unes = []; // ces lignes, pour leur empreinte (« c'est une note, pas un site » validé par Franck)
  let aColonneMdp = false;
  tous.forEach((t, it) => {
    const nt = it + 1;
    // avant la 1re ligne de titres : erreurs et lignes comptées mises en attente ; versées si le tableau a des titres ; sinon,
    // s'il a du texte (testé oui / non, rien n'est décodé) : « pas de ligne de titres reconnue » ; vide : laissé sans rien dire
    const attente = { erreurs: /** @type {string[]} */ ([]), unes: /** @type {{ quoi: string, ou: string, texte: string, masque: boolean, vide: boolean }[]} */ ([]) };
    const noter = (/** @type {string} */ m) => (tete ? erreurs : attente.erreurs).push(m);
    const compter = (/** @type {string} */ ou, /** @type {string} */ xml) => (tete ? unes : attente.unes).push(element('ligne', ou, xml));
    if (t.dansAlt) { erreurs.push(`tableau ${nt} : contenu alternatif, tableau pas relevé`); return; }
    if (t.dansZone) { erreurs.push(`tableau ${nt} : dans une zone de texte, tableau pas relevé`); return; }
    if (t.alt) { erreurs.push(`tableau ${nt} : contenu alternatif (mc:AlternateContent) entre les lignes, tableau pas relevé`); return; }
    /** @type {any} */
    let tete = null;
    let cleTete = '', teteOk = false, signale = false, dessus = null;
    t.rangs.forEach((r, ir) => {
      const nr = ir + 1, premiere = r.cellules[0], ici = `tableau ${nt}, ligne ${nr}`;
      const refus = (raison) => { noter(`${ici} : ${raison}`); dessus = null; };
      const propre = !r.suivi && !r.alt && r.cellules.every((c) => !c.imbrique && !c.suivi);
      // ligne de titres possible : 1re ligne du tableau, ou une case « Site » / « Identifiant » n'importe où dans la ligne
      // (une case n'est lue que si elle contient ces lettres)
      const estTitre = (c) => /site|identifiant/i.test(c.xml) && ['site', 'identifiant'].includes(titreCase(c.xml));
      const candidate = r.cellules.length > 1 && (ir === 0 || r.cellules.some((c) => !c.imbrique && estTitre(c)));
      if (candidate && r.cellules.every((c) => !c.imbrique)) {
        const titres = r.cellules.map((c) => titreCase(c.xml));
        // ligne de titres : « Site » ou « Identifiant », ou deux titres connus (sinon le tableau sera dit « sans titres »)
        if (titres.includes('site') || titres.includes('identifiant') || titres.filter((x) => TITRES_CONNUS.has(x)).length >= 2) {
          if (titres.some((x) => TITRES_MDP.includes(x))) aColonneMdp = true;
          const cle = `${r.avant}|${r.apres}|${r.total}|${titres.join('|')}`;
          if (cle === cleTete && propre) { dessus = null; return; } // ligne de titres répétée (nouvelle page, nouvelle section)
          if (!tete) { erreurs.push(...attente.erreurs); unes.push(...attente.unes); } // le tableau a des titres : l'attente compte
          cleTete = cle; tete = { total: r.total, avant: r.avant, apres: r.apres, colonnes: new Map(), autres: new Map(), numeros: new Set() }; teteOk = false; dessus = null;
          if (!propre) { erreurs.push(`${ici} : titres en suivi des modifications ou en contenu alternatif, tableau pas relevé (accepter ou refuser les modifications dans Word)`); return; }
          for (const [i, c] of r.cellules.entries()) {
            const canon = TITRE_COMPARE.get(titres[i]);
            if (!canon) { if (titres[i]) laissees.add(titres[i]); if (!TITRES_NUMERO.includes(titres[i])) for (let p = c.debut; p < c.debut + c.largeur; p++) tete.autres.set(p, titres[i]); else { tete.numeros.add(c.debut); for (let p = c.debut + 1; p < c.debut + c.largeur; p++) tete.autres.set(p, titres[i]); } continue; }
            if (c.fusion || c.suite) { erreurs.push(`${ici} : titre « ${canon} » sur une cellule fusionnée, tableau pas relevé`); return; }
            if ([...tete.colonnes.values()].includes(canon)) { erreurs.push(`${ici} : deux colonnes « ${canon} », tableau pas relevé`); return; }
            tete.colonnes.set(c.debut, canon);
          }
          const presentes = [...tete.colonnes.values()];
          // Site et Identifiant obligatoires (un « Identifiant » renommé donnerait sinon un faux « aucun écart »)
          const manque = ['Site', 'Identifiant'].filter((c) => !presentes.includes(c));
          if (manque.length) { erreurs.push(`${ici} : pas de colonne ${manque.map((c) => `« ${c} »`).join(' ni ')}, tableau pas relevé`); return; }
          for (const c of COLONNES_COMPAREES) if (!presentes.includes(c)) nonComparees.add(c);
          teteOk = true;
          return;
        }
      }
      if (!r.cellules.length) return;
      // ligne d'une seule cellule : titre de section (« Banques »…) avant les titres, ou sur toute la largeur après : sautée,
      // seulement si elle est propre (ni tableau dedans, ni suivi, ni contenu alternatif)
      // pleine largeur = même gridBefore / gridAfter que les titres et une seule cellule sur toutes les colonnes du milieu ;
      // sinon la ligne passe aux refus (décalage, fusion) plus bas
      const pleine = r.cellules.length === 1 && (!tete || (r.avant === tete.avant && r.apres === tete.apres && premiere.debut === tete.avant && premiere.largeur === tete.total - tete.avant - tete.apres));
      if (pleine) {
        if (!propre) return refus('ligne d’une cellule avec un tableau, un suivi des modifications ou un contenu alternatif, pas relevée');
        dessus = null;
        // sautée sans rien dire : vide, ou titre de section de la liste fermée ; sinon (texte masqué compris) comptée →
        // « N ligne(s) d'une cellule à vérifier dans le Word », jamais « aucun écart » (le texte reste sur le PC)
        const texte = texteCelluleDocx(premiere.xml).trim();
        if (celluleTexteMasque(premiere.xml) || special(premiere.xml) || (AVEC_CONTENU.test(premiere.xml) && !(texte && titreDeSection(texte)))) compter(ici, premiere.xml);
        return;
      }
      if (!tete) { if (!signale) { signale = true; noter(`${ici} : pas de ligne de titres avant cette ligne, lignes pas relevées`); } return; }
      if (!teteOk) return;
      if (r.alt) return refus('contenu alternatif (mc:AlternateContent), ligne pas relevée');
      if (r.suivi || r.cellules.some((c) => c.suivi)) return refus('ligne en suivi des modifications (insérée, supprimée ou modifiée), ligne pas relevée');
      if (r.cellules.some((c) => c.imbrique)) return refus('une cellule contient un tableau, ligne pas relevée');
      if (r.avant !== tete.avant || r.apres !== tete.apres) return refus('cellules décalées (cellule supprimée ou ajoutée en début ou fin de ligne), ligne pas relevée');
      if (r.total !== tete.total) return refus(`${r.total} colonnes au lieu de ${tete.total} (cellule fusionnée ?), ligne pas relevée`);
      const dans = (c) => [...tete.colonnes.keys()].find((p) => p >= c.debut && p < c.debut + c.largeur);
      const sur = r.cellules.find((c) => c.fusion && dans(c) != null);
      if (sur) return refus(`cellule fusionnée sur la colonne « ${tete.colonnes.get(dans(sur))} », ligne pas relevée`);
      // suite d'une fusion vers le bas qui a son propre texte (caché par Word sous la cellule du dessus) : refusée
      if (r.cellules.some((c) => c.suite && aContenu(c.xml))) return refus('cellule fusionnée vers le bas avec son propre texte, ligne pas relevée');
      // colonne N° : seulement des chiffres (lue, ce n'est pas un secret) ; tout autre texte = ligne refusée
      for (const p of tete.numeros) {
        const c = r.cellules.find((x) => x.debut === p);
        if (!c || c.suite) continue;
        if (special(c.xml) || (celluleTexteMasque(c.xml) && !celluleATexte(c.xml)) || !/^\d{0,3}[.)]?$/.test(texteCelluleDocx(c.xml).replace(/\s+/g, ''))) return refus('la colonne « N° » n’accepte que des chiffres, ligne pas relevée');
      }
      const ligne = COLONNES_COMPAREES.map(() => /** @type {string | null} */ (null)), vue = new Map();
      for (const [p, canon] of tete.colonnes) {
        const c = r.cellules.find((x) => x.debut === p);
        let v = '';
        if (c && c.suite) {
          if (!dessus || !dessus.has(p)) return refus(`cellule fusionnée vers le bas sur la colonne « ${canon} » sans ligne lue au-dessus, ligne pas relevée`);
          v = dessus.get(p);
        } else if (c) {
          if (special(c.xml)) return refus(`contenu spécial (équation, CDATA, commentaire ou style inconnu) dans la colonne « ${canon} », ligne pas relevée`);
          if (celluleTexteMasque(c.xml) && !celluleATexte(c.xml)) return refus(`texte seulement masqué dans la colonne « ${canon} », ligne pas relevée`);
          v = texteCelluleDocx(c.xml);
        }
        vue.set(p, v);
        ligne[COLONNES_COMPAREES.indexOf(canon)] = v;
      }
      if (!ligne.some((v) => String(v ?? '').trim())) {
        // Site et Identifiant vides : une autre colonne (MDP, Description…) avec du texte = erreur, sans lire ce texte
        if (r.cellules.some((c) => !tete.colonnes.has(c.debut) && [...Array(c.largeur).keys()].some((k) => tete.autres.has(c.debut + k)) && aContenu(c.xml))) return refus('du texte dans une autre colonne mais ni « Site » ni « Identifiant », ligne pas relevée');
        dessus = vue; return;
      }
      if (!String(ligne[0] ?? '').trim()) return refus('du texte mais pas de « Site », ligne pas relevée');
      dessus = vue;
      lignes.push(ligne); refs.push(ici);
    });
    if (!tete && t.rangs.some((r) => r.cellules.some((c) => aContenu(c.xml)))) erreurs.push(`tableau ${nt} : pas de ligne de titres reconnue, tableau pas relevé`);
  });
  const hors = paragraphesHorsTableaux(xml, tous);
  unesCellules = unes.length;
  return { lignes, refs, laissees, nonComparees, erreurs, aColonneMdp, unesCellules, horsTableaux: hors.length, aVerifier: [...unes, ...hors] };
}

/**
 * Relevé sans secret d'un Word (contenu .docx) : les 6 valeurs en empreinte, « compte clos » oui/non, place de chaque ligne.
 * modifieLe : date de modification du Word lue ; cheminOneDrive : son chemin dans le même OneDrive que « 00 - Claude » (le
 * serveur affiche « Word modifié depuis la relecture » s'il a été enregistré après).
 * aVerifier : lignes d'une cellule et paragraphes à vérifier, chacun avec son empreinte sous selNotes (sel stable gardé sur le
 * PC) pour que Franck puisse dire « c'est une note, pas un site » une fois pour toutes ; texte changé = nouvelle empreinte.
 * @param {Buffer} buf @param {{ fichier?: string, dateFichier?: Date | null, quand?: Date, sel?: string, selNotes?: string, cheminOneDrive?: string }} [o]
 */
export function releveDuWord(buf, { fichier = '', dateFichier = null, quand = new Date(), sel = crypto.randomBytes(16).toString('hex'), selNotes = crypto.randomBytes(16).toString('hex'), cheminOneDrive = '' } = {}) {
  const f = lireZip(buf).find((x) => x.nom === 'word/document.xml');
  if (!f) throw new Error('pas un fichier Word');
  const zip = lireZip(buf), st = zip.find((x) => x.nom === 'word/styles.xml');
  const { lignes, refs, laissees, nonComparees, erreurs, unesCellules, horsTableaux, aVerifier } = lignesDuWord(f.donnees.toString('utf8'), st ? st.donnees.toString('utf8') : null);
  const iSite = COLONNES_COMPAREES.indexOf('Site');
  const h = heureParis(quand);
  return {
    version: VERSION_RELEVE, lu: quand.toISOString(), jour: h.jour, luParis: h.texte,
    fichier: path.win32.basename(path.posix.basename(fichier)), dateFichier: dateFichier ? heureParis(dateFichier).texte : '', modifieLe: dateFichier ? dateFichier.toISOString() : '', cheminOneDrive,
    sel, colonnes: COLONNES_COMPAREES,
    lignes: lignes.map((l) => l.map((v, i) => (v == null ? null : i === iSite ? empreinteSite(v, sel) : empreinteIdentifiant(v, sel)))),
    // clôture : false (ouvert), true (clos sans date lisible) ou la date AAAA-MM-JJ écrite dans la marque de clôture
    // date de clôture illisible (« clos le 31/02/2026 », deux dates…) : 'illisible', compté en écart par le serveur
    clos: lignes.map((l) => { const m = marqueClos(l[iSite]); return m.clos ? m.le || (m.illisible ? 'illisible' : true) : false; }), positions: refs,
    nonComparees: COLONNES_COMPAREES.filter((c) => nonComparees.has(c)), colonnesLaissees: laissees.size, unesCellules, horsTableaux,
    selNotes, aVerifier: aVerifier.map((x) => ({ quoi: x.quoi, ou: x.ou, masque: x.masque, special: x.special, vide: x.vide, empreinte: empreinteIdentifiant(`${x.quoi}|${x.texte}`, selNotes) || empreinteIdentifiant(`${x.quoi}|vide`, selNotes) })), erreurs
  };
}

/** Le Word a-t-il une colonne MDP (titre « MDP », « Homonyme », « Note perso Franck » ou « Description 2 ») ? @param {Buffer} buf */
export function aColonneMdp(buf) {
  const f = lireZip(buf).find((x) => x.nom === 'word/document.xml');
  const st = lireZip(buf).find((x) => x.nom === 'word/styles.xml');
  return !!f && lignesDuWord(f.donnees.toString('utf8'), st ? st.donnees.toString('utf8') : null).aColonneMdp;
}

/**
 * Choix du Word : .docx avec un numéro de version (l'extraction de l'outil, sans numéro, est écartée), le plus récent
 * (version, puis date), qui doit avoir une colonne MDP ; s'il n'en a pas, il est signalé (sansMdp) et aucune version plus
 * ancienne n'est lue en silence. @param {{ chemin: string, version: number, date: number }[]} fichiers
 * @param {(chemin: string) => boolean} aMdp @returns {{ choisi: { chemin: string, version: number, date: number } | null, sansMdp: string | null }}
 */
export function choisirWord(fichiers, aMdp) {
  const f = [...fichiers].filter((x) => /\.docx$/i.test(x.chemin) && x.version > 0).sort((a, b) => b.version - a.version || b.date - a.date)[0];
  if (!f) return { choisi: null, sansMdp: null };
  return aMdp(f.chemin) ? { choisi: f, sansMdp: null } : { choisi: null, sansMdp: f.chemin };
}

/** Chemin du Word dans le OneDrive qui porte « 00 - Claude » (séparateurs « / »), ou '' s'il est ailleurs. @param {string} chemin @param {string} racine */
export function cheminDansOneDrive(chemin, racine) {
  const c = String(chemin).replace(/\\/g, '/'), r = String(racine).replace(/\\/g, '/').replace(/\/+$/, '');
  return r && c.toLowerCase().startsWith(`${r.toLowerCase()}/`) ? c.slice(r.length + 1) : '';
}

/** Sel stable des empreintes de notes (« 00 - Claude/Passages sites/sel-notes.txt », tiré au hasard la 1re fois ; pas un secret). @param {string} d */
export function selDesNotes(d) {
  const f = path.join(d, 'Passages sites', 'sel-notes.txt');
  // recréé seulement s'il n'existe pas (ENOENT) ; illisible ou abîmé : erreur (sinon toutes les notes validées seraient perdues)
  try {
    const s = fs.readFileSync(f, 'utf8').trim();
    if (/^[0-9a-f]{32}$/.test(s)) return s;
    throw new Error('sel-notes.txt abîmé (32 caractères hexadécimaux attendus) : le remettre ou le supprimer pour repartir de zéro');
  } catch (e) { if (!e || /** @type {any} */ (e).code !== 'ENOENT') throw e; }
  const s = crypto.randomBytes(16).toString('hex');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, s);
  return s;
}

/** Écrit le relevé dans OneDrive ; rend une phrase pour le journal. */
export function ecrireReleveWord({ env = process.env } = {}) {
  const d = dossierOneDrive(env, fs.existsSync);
  if (!d) return 'relevé du Word : dossier OneDrive « 00 - Claude » introuvable sur ce PC';
  const quand = new Date(), h = heureParis(quand);
  const fichiers = rechercheTableaux([...racinesTableau(env), ...['Downloads', 'Documents', 'Desktop'].map((x) => path.join(os.homedir(), x))]);
  let releve;
  try {
    const { choisi: f, sansMdp } = choisirWord(fichiers, (c) => { try { return aColonneMdp(fs.readFileSync(c)); } catch { return false; } });
    const nom = (c) => path.win32.basename(path.posix.basename(c));
    releve = f ? releveDuWord(fs.readFileSync(f.chemin), { fichier: f.chemin, dateFichier: new Date(f.date), quand, selNotes: selDesNotes(d), cheminOneDrive: cheminDansOneDrive(f.chemin, path.dirname(d)) })
      : { version: VERSION_RELEVE, lu: quand.toISOString(), jour: h.jour, luParis: h.texte, erreur: sansMdp ? `le Word le plus récent « ${nom(sansMdp)} » n’a pas de colonne MDP (ou est illisible) : pas relu, aucune version plus ancienne lue à sa place` : 'aucun Word « Collecte compta 2026 - sites et sources vN » trouvé sur le PC' };
  } catch (e) { releve = { version: VERSION_RELEVE, lu: quand.toISOString(), jour: h.jour, luParis: h.texte, erreur: `Word illisible : ${String(e && e.message).split('\n')[0].slice(0, 200)}` }; }
  fs.mkdirSync(path.join(d, 'Passages sites'), { recursive: true });
  fs.writeFileSync(path.join(d, 'Passages sites', 'releve-word.json'), JSON.stringify(releve, null, 1));
  return releve.erreur ? `relevé du Word : ${releve.erreur}` : `relevé du Word ${releve.fichier} (${releve.lignes.length} ligne(s), ${releve.colonnesLaissees} colonne(s) laissée(s) sur le PC${releve.unesCellules ? `, ${releve.unesCellules} ligne(s) d’une cellule sautée(s)` : ''}${releve.erreurs.length ? `, ${releve.erreurs.length} erreur(s) : relevé partiel` : ''}) copié dans OneDrive : 00 - Claude/Passages sites/releve-word.json`;
}

const lanceIci = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (lanceIci) console.log(ecrireReleveWord());
