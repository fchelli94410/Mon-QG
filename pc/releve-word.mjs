// Relevé du Word de Franck « Collecte compta 2026 - sites et sources » (COL14, 07/12/2026) pour la comparaison Word / outil
// de l'écran /sites (l'outil fait foi). Lu sur ce PC (OneDrive synchronisé), écrit dans OneDrive
// « 00 - Claude/Passages sites/releve-word.json » où le serveur le lit (api/_sites.js › comparaisonWord).
// Fichier lu (M2 de la relecture du 07/12) : le même Word que pc/coffre.mjs, celui qui a une colonne MDP, version la plus
// récente (aucun plafond) ; l'extraction de l'outil (nom sans numéro de version) est écartée ; .xlsx non lus.
// Règles (SEC3, SEC4) :
//  - tous les tableaux du Word ; titres normalisés comme pc/coffre.mjs (espaces, casse) ; lignes de titres répétées sautées ;
//  - cellules fusionnées (w:gridSpan, w:gridBefore, w:gridAfter, w:hMerge) remises à leur vraie colonne (G1) ; une ligne qui
//    n'a pas autant de colonnes que ses titres, une cellule fusionnée sur une colonne comparée, ou une cellule qui contient un
//    tableau : la ligne n'est PAS relevée et le relevé dit l'erreur (n° de tableau et de ligne, jamais le texte) → l'écran dit
//    « Word pas relu » ; un en-tête fusionné sur une colonne comparée : tout le tableau n'est pas relevé ;
//  - seules les cellules des 6 colonnes de l'outil sont décodées en texte : la colonne mot de passe, « Description » et
//    « Description 2 » ne sont jamais décodées, écrites ni envoyées ; on écrit seulement combien de colonnes sont laissées ;
//  - Identifiant (M1) : seule son empreinte (scrypt, sel tiré au hasard à chaque relevé) sort du PC, jamais la valeur ;
//  - autre cellule gardée qui ressemble à un secret (même règle que la saisie, api/_secret.js) : « [masqué : secret] » ;
//  - aucun Word trouvé ou illisible : le relevé le dit (« erreur ») et l'écran affiche « Word pas relu », jamais « aucun écart ».
// Lancé à la fin de pc/passage-sites.bat (node pc/factures.mjs --passage), ou seul : node pc/releve-word.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lireZip } from '../api/_zip.js';
import { texteCelluleDocx, COLONNES_COMPAREES, TITRE_COMPARE, normeTitre, empreinteIdentifiant, empreinteSite, VERSION_RELEVE } from '../api/_sites.js';
import { secretDeSaisie } from '../api/_secret.js';
import { dossierOneDrive, heureParis } from './sites.mjs';
import { racinesTableau, rechercheTableaux } from './coffre.mjs';

// titres connus (une ligne de titres en a au moins deux) ; colonnes « mot de passe » de Franck, comme pc/coffre.mjs
const TITRES_MDP = ['mdp', 'homonyme', 'note perso franck', 'description 2'];
const TITRES_CONNUS = new Set([...TITRE_COMPARE.keys(), 'n°', 'no', 'description', ...TITRES_MDP]);
const SUIVI_LIGNE = /<w:\w*PrChange\b|<w:(ins|del)\b/, SUIVI_CELLULE = /<w:\w*PrChange\b|<w:cell(Ins|Del|Merge)\b/;
const val = (xml, balise) => { const m = xml.match(new RegExp(`<w:${balise}\\b[^>]*?w:val="(\\d+)"`)); return m ? Number(m[1]) : 0; };

/**
 * Tableaux d'un document.xml, imbrication comprise : [{ rangs: [{ avant, apres, cellules: [{ xml, debut, largeur, fusion, imbrique }] }] }].
 * debut et largeur en colonnes de la grille (w:gridBefore, w:gridSpan) ; seul le XML est gardé, aucun texte n'est décodé ici.
 * @param {string} xml
 */
export function tableauxDocx(xml) {
  const tableaux = [];
  let prof = 0, tab = null, rang = null, cel = null;
  for (const m of xml.matchAll(/<(\/?)w:(tbl|tr|tc)(?=[\s>/])[^>]*?(\/?)>/g)) {
    const ferme = m[1] === '/', vide = m[3] === '/', fin = Number(m.index) + m[0].length;
    if (m[2] === 'tbl') {
      if (vide) continue;
      if (!ferme) { prof++; if (prof === 1) tableaux.push(tab = { rangs: [] }); else if (prof === 2 && cel) cel.imbrique = true; } else prof--;
      continue;
    }
    if (prof !== 1) continue;
    if (m[2] === 'tr') {
      if (!ferme) { rang = { debutXml: fin, cellules: [] }; if (vide) rang = null; else tab.rangs.push(rang); } else if (rang) { rang.finXml = Number(m.index); rang = null; }
      continue;
    }
    if (!rang) continue;
    if (!ferme) { cel = { debutXml: fin, finXml: fin, imbrique: false }; rang.cellules.push(cel); if (vide) cel = null; } else if (cel) { cel.finXml = Number(m.index); cel = null; }
  }
  for (const t of tableaux) for (const r of t.rangs) {
    // propriétés de la ligne : tout ce qui précède la 1re cellule ; suivi des modifications (ancienne valeur dans *PrChange,
    // ligne insérée ou supprimée) = ligne refusée, jamais lue avec une ancienne grille (relecture du 07/12, grave 1)
    const tete = xml.slice(r.debutXml, r.cellules.length ? r.cellules[0].debutXml : r.finXml ?? r.debutXml);
    r.suivi = SUIVI_LIGNE.test(tete);
    const trPr = r.suivi ? '' : (tete.match(/<w:trPr>[\s\S]*?<\/w:trPr>/) || [''])[0];
    let pos = val(trPr, 'gridBefore');
    for (const c of r.cellules) {
      c.xml = xml.slice(c.debutXml, c.finXml);
      const tcPr = c.xml.slice(0, (c.xml.search(/<w:(p|tbl|sdt|customXml)[\s>/]/) + 1 || c.xml.length + 1) - 1);
      c.suivi = SUIVI_CELLULE.test(tcPr);
      c.largeur = Math.max(1, val(tcPr, 'gridSpan') || 1); c.fusion = c.largeur > 1 || /<w:hMerge\b/.test(tcPr); c.debut = pos;
      // fusion verticale : <w:vMerge/> sans val="restart" = suite de la cellule du dessus (grave 2)
      c.suite = /<w:vMerge\b/.test(tcPr) && !/<w:vMerge\b[^>]*w:val="restart"/.test(tcPr);
      pos += c.largeur;
    }
    r.total = pos + val(trPr, 'gridAfter');
  }
  return tableaux;
}

/**
 * Lit tous les tableaux du Word et rend les lignes des 6 colonnes de l'outil (en texte), sans jamais décoder une autre cellule.
 * @param {string} xml document.xml
 * @returns {{ lignes: (string | null)[][], refs: string[], laissees: Set<string>, erreurs: string[], aColonneMdp: boolean }}
 */
export function lignesDuWord(xml) {
  const lignes = [], refs = [], laissees = new Set(), erreurs = [];
  let aColonneMdp = false;
  tableauxDocx(xml).forEach((t, it) => {
    const nt = it + 1;
    let tete = null, cleTete = '', teteOk = false, signale = false, dessus = null;
    t.rangs.forEach((r, ir) => {
      const nr = ir + 1, premiere = r.cellules[0], ici = `tableau ${nt}, ligne ${nr}`;
      const refus = (raison) => { erreurs.push(`${ici} : ${raison}`); dessus = null; };
      // ligne de titres possible : 1re ligne du tableau, ou 1re cellule « N° » / « Site » (seule la 1re cellule est lue pour le savoir)
      const candidate = r.cellules.length > 1 && (ir === 0 || (premiere && !premiere.imbrique && ['n°', 'no', 'site'].includes(normeTitre(texteCelluleDocx(premiere.xml)))));
      if (candidate && r.cellules.every((c) => !c.imbrique)) {
        const titres = r.cellules.map((c) => normeTitre(texteCelluleDocx(c.xml)));
        if (titres.filter((x) => TITRES_CONNUS.has(x)).length >= 2) {
          if (titres.some((x) => TITRES_MDP.includes(x))) aColonneMdp = true;
          const cle = `${r.total}|${titres.join('|')}`;
          if (cle === cleTete && !r.suivi && r.cellules.every((c) => !c.suivi)) return; // ligne de titres répétée (nouvelle page, nouvelle section)
          cleTete = cle; tete = { total: r.total, colonnes: new Map() }; teteOk = true; dessus = null;
          if (r.suivi || r.cellules.some((c) => c.suivi)) { teteOk = false; erreurs.push(`${ici} : titres en suivi des modifications, tableau pas relevé (accepter ou refuser les modifications dans Word)`); return; }
          for (const [i, c] of r.cellules.entries()) {
            const canon = TITRE_COMPARE.get(titres[i]);
            if (!canon) { if (titres[i]) laissees.add(titres[i]); continue; }
            if (c.fusion || c.suite) { teteOk = false; erreurs.push(`${ici} : titre « ${canon} » sur une cellule fusionnée, tableau pas relevé`); return; }
            if ([...tete.colonnes.values()].includes(canon)) { teteOk = false; erreurs.push(`${ici} : deux colonnes « ${canon} », tableau pas relevé`); return; }
            tete.colonnes.set(c.debut, canon);
          }
          const presentes = [...tete.colonnes.values()];
          if (!presentes.includes('Site')) { teteOk = false; erreurs.push(`${ici} : pas de colonne « Site », tableau pas relevé`); return; }
          const absentes = COLONNES_COMPAREES.filter((c) => !presentes.includes(c));
          if (absentes.length) erreurs.push(`tableau ${nt} : colonne(s) absente(s) du Word : ${absentes.join(', ')}`); // lignes relevées, relevé partiel
          return;
        }
      }
      // ligne d'une seule cellule : titre de section (« Banques »…) avant les titres, ou sur toute la largeur après : sautée
      if (r.cellules.length === 1 && !premiere.suivi && (!tete || (premiere.debut === 0 && r.total === tete.total))) { dessus = null; return; }
      if (!r.cellules.length) return;
      if (!tete) { if (!signale) { signale = true; erreurs.push(`${ici} : pas de ligne de titres avant cette ligne, lignes pas relevées`); } return; }
      if (!teteOk) return;
      if (r.suivi || r.cellules.some((c) => c.suivi)) return refus('ligne en suivi des modifications (insérée, supprimée ou modifiée), ligne pas relevée');
      if (r.cellules.some((c) => c.imbrique)) return refus('une cellule contient un tableau, ligne pas relevée');
      if (r.total !== tete.total) return refus(`${r.total} colonnes au lieu de ${tete.total} (cellule fusionnée ?), ligne pas relevée`);
      const dans = (c) => [...tete.colonnes.keys()].find((p) => p >= c.debut && p < c.debut + c.largeur);
      const sur = r.cellules.find((c) => c.fusion && dans(c) != null);
      if (sur) return refus(`cellule fusionnée sur la colonne « ${tete.colonnes.get(dans(sur))} », ligne pas relevée`);
      const ligne = COLONNES_COMPAREES.map(() => /** @type {string | null} */ (null)), vue = new Map();
      for (const [p, canon] of tete.colonnes) {
        const c = r.cellules.find((x) => x.debut === p);
        let v = '';
        if (c && c.suite) {
          if (!dessus || !dessus.has(p)) return refus(`cellule fusionnée vers le bas sur la colonne « ${canon} » sans ligne lue au-dessus, ligne pas relevée`);
          v = dessus.get(p);
        } else if (c) v = texteCelluleDocx(c.xml);
        vue.set(p, v);
        ligne[COLONNES_COMPAREES.indexOf(canon)] = v;
      }
      const aTexte = ligne.some((v) => String(v ?? '').trim());
      if (!aTexte) { dessus = vue; return; }
      if (!String(ligne[0] ?? '').trim()) return refus('du texte mais pas de « Site », ligne pas relevée');
      dessus = vue;
      lignes.push(ligne); refs.push(ici);
    });
  });
  return { lignes, refs, laissees, erreurs, aColonneMdp };
}

/**
 * Relevé sans secret d'un Word (contenu .docx). @param {Buffer} buf
 * @param {{ fichier?: string, dateFichier?: Date | null, quand?: Date, sel?: string }} [o]
 */
export function releveDuWord(buf, { fichier = '', dateFichier = null, quand = new Date(), sel = crypto.randomBytes(16).toString('hex') } = {}) {
  const f = lireZip(buf).find((x) => x.nom === 'word/document.xml');
  if (!f) throw new Error('pas un fichier Word');
  const { lignes, refs, laissees, erreurs } = lignesDuWord(f.donnees.toString('utf8'));
  const iId = COLONNES_COMPAREES.indexOf('Identifiant'), iSite = COLONNES_COMPAREES.indexOf('Site');
  const h = heureParis(quand);
  return {
    version: VERSION_RELEVE, lu: quand.toISOString(), jour: h.jour, luParis: h.texte,
    fichier: path.win32.basename(path.posix.basename(fichier)), dateFichier: dateFichier ? heureParis(dateFichier).texte : '',
    sel, colonnes: COLONNES_COMPAREES,
    // Site et Identifiant : empreinte seulement (moyen 3, M1) ; positions : « tableau X, ligne Y » de chaque ligne relevée
    lignes: lignes.map((l) => l.map((v, i) => (v == null ? null : i === iSite ? empreinteSite(v, sel) : i === iId ? empreinteIdentifiant(v, sel) : secretDeSaisie(v) ? '[masqué : secret]' : v))), positions: refs,
    colonnesLaissees: laissees.size, erreurs
  };
}

/** Le Word a-t-il une colonne MDP (titre « MDP », « Homonyme », « Note perso Franck » ou « Description 2 ») ? @param {Buffer} buf */
export function aColonneMdp(buf) {
  const f = lireZip(buf).find((x) => x.nom === 'word/document.xml');
  return !!f && lignesDuWord(f.donnees.toString('utf8')).aColonneMdp;
}

/**
 * Choix du Word (M2) : .docx avec un numéro de version (l'extraction de l'outil, sans numéro, est écartée), le plus récent
 * (version, puis date), qui doit avoir une colonne MDP ; s'il n'en a pas, il est signalé (sansMdp) et aucune version plus
 * ancienne n'est lue en silence. @param {{ chemin: string, version: number, date: number }[]} fichiers
 * @param {(chemin: string) => boolean} aMdp @returns {{ choisi: { chemin: string, version: number, date: number } | null, sansMdp: string | null }}
 */
export function choisirWord(fichiers, aMdp) {
  const f = [...fichiers].filter((x) => /\.docx$/i.test(x.chemin) && x.version > 0).sort((a, b) => b.version - a.version || b.date - a.date)[0];
  if (!f) return { choisi: null, sansMdp: null };
  return aMdp(f.chemin) ? { choisi: f, sansMdp: null } : { choisi: null, sansMdp: f.chemin };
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
    releve = f ? releveDuWord(fs.readFileSync(f.chemin), { fichier: f.chemin, dateFichier: new Date(f.date), quand })
      : { version: VERSION_RELEVE, lu: quand.toISOString(), jour: h.jour, luParis: h.texte, erreur: sansMdp ? `le Word le plus récent « ${nom(sansMdp)} » n’a pas de colonne MDP (ou est illisible) : pas relu, aucune version plus ancienne lue à sa place` : 'aucun Word « Collecte compta 2026 - sites et sources vN » trouvé sur le PC' };
  } catch (e) { releve = { version: VERSION_RELEVE, lu: quand.toISOString(), jour: h.jour, luParis: h.texte, erreur: `Word illisible : ${String(e && e.message).split('\n')[0].slice(0, 200)}` }; }
  fs.mkdirSync(path.join(d, 'Passages sites'), { recursive: true });
  fs.writeFileSync(path.join(d, 'Passages sites', 'releve-word.json'), JSON.stringify(releve, null, 1));
  return releve.erreur ? `relevé du Word : ${releve.erreur}` : `relevé du Word ${releve.fichier} (${releve.lignes.length} ligne(s), ${releve.colonnesLaissees} colonne(s) laissée(s) sur le PC${releve.erreurs.length ? `, ${releve.erreurs.length} erreur(s) : relevé partiel` : ''}) copié dans OneDrive : 00 - Claude/Passages sites/releve-word.json`;
}

const lanceIci = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (lanceIci) console.log(ecrireReleveWord());
