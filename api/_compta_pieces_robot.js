// Lot 14 (plan de reconstruction, étape 5 ; ordre de Franck : ce qui est lu une fois est rangé et jamais relu). Le robot
// « Classement » (compta/preuves/classement.mjs) lit déjà chaque pièce rangée des biens (texte du PDF, OCR des pages scannées) :
// op POST piecesrobot de api/compta.js (réservée à ce robot) range ces lectures au format de lire_piece_jointe, sans rouvrir
// chaque fichier :
//   piece_lue:<sha>        fusionPiece (api/_verite.js) : noms, fichiers { id: modifie }, texte (true seulement pour un texte de
//                          PDF, false pour l'OCR), montants (montantsDuTexte du texte de PDF ; [] pour l'OCR, comme lire_piece_jointe),
//                          + robot { id: modifie } : version du fichier lue par le robot (noter_pieces sans empreinte, lot 14)
//   texte-piece:<sha>      texte masqué (api/_secret.js), écrit seulement s'il n'y est pas déjà
//   piece-robot:<id>       { sha, modifie, le } : dernière lecture du fichier par le robot (noter_pieces la retrouve par l'id)
// Réponse : des comptes seulement (journal public, règle 11).
import { depotSupabase } from './_pieces.js';
import { clePiece, fusionPiece, montantsDuTexte, sansNul } from './_verite.js';
import { porteEcriture } from './_porte.js';
import { masquerTexte } from './_secret.js';
import { CLE_TEXTE, MAX_TEXTE, CLE_ROBOT, lireGroupe, ecrireGroupe } from './_compta_base.js';

export { CLE_ROBOT };
export const MAX_FICHIERS_ROBOT = 500; // corps d'un envoi < 4 Mo (le robot coupe ses lots par taille)
const SHA = /^[0-9a-f]{64}$/;

/** une lecture envoyée par le robot, contrôlée @param {any} x */
const lectureOk = (x) => x && typeof x === 'object' && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 200
  && typeof x.nom === 'string' && x.nom.trim().length > 0 && x.nom.length <= 300 && typeof x.modifie === 'string' && Number.isFinite(Date.parse(x.modifie))
  && SHA.test(String(x.sha256 || '')) && typeof x.texte === 'string' && typeof x.ocr === 'boolean';


/**
 * Op piecesrobot : { fichiers: [{ id, nom, modifie, sha256, texte, ocr, complet? }] } → pièces lues rangées ; comptes seulement.
 * @param {any} b @param {{ depot?: any, porte?: () => Promise<any>, maintenant?: () => string }} [o]
 */
export async function rangerPiecesRobot(b, { depot = depotSupabase(), porte = porteEcriture, maintenant = () => new Date().toISOString() } = {}) {
  const t0 = Date.now();
  const fs = Array.isArray(b && b.fichiers) ? b.fichiers : null;
  if (!fs) return { ok: false, erreur: 'fichiers : tableau attendu' };
  if (fs.length > MAX_FICHIERS_ROBOT) return { ok: false, erreur: `trop de fichiers : ${MAX_FICHIERS_ROBOT} au plus par envoi ; rien n'est rangé` };
  const bons = fs.filter(lectureOk).map((/** @type {any} */ x) => ({ ...x, sha256: String(x.sha256).toLowerCase() }));
  const shas = [...new Set(bons.map((x) => x.sha256))];
  const avant = await lireGroupe(depot, [...shas.map(clePiece), ...shas.map((s) => CLE_TEXTE + s)]);
  const le = maintenant();
  /** @type {Map<string, any>} */ const fiches = new Map();
  /** @type {Map<string, any>} */ const textes = new Map();
  let deja = 0;
  for (const x of bons) {
    const cle = clePiece(x.sha256), a = fiches.get(cle) || avant.get(cle) || null;
    const brut = String(x.texte).replace(/\u0000/g, '');
    const lue = { nom: x.nom, onedrive_id: x.id, modifie: x.modifie, texte: !x.ocr, montants: x.ocr ? [] : montantsDuTexte(brut) };
    /** @type {any} */ const f = fusionPiece(a, lue, le);
    // une lecture de lire_piece_jointe n'est jamais perdue : contextes gardés, texte de PDF jamais rétrogradé par un OCR
    for (const k of ['contextes', 'formulaires', 'periodes']) if (!(k in f) && a && a[k]) f[k] = a[k];
    if (x.ocr && a && a.texte === true) { f.texte = true; f.montants = a.montants; }
    f.robot = Object.fromEntries(Object.entries({ ...(a && a.robot && typeof a.robot === 'object' ? a.robot : {}), [x.id]: x.modifie }).slice(-20));
    fiches.set(cle, f);
    const ct = CLE_TEXTE + x.sha256;
    if (avant.get(ct) || textes.has(ct)) { deja++; continue; }
    const texte = masquerTexte(brut).texte;
    textes.set(ct, { nom: masquerTexte(x.nom).texte.slice(0, 200), le, origine: x.ocr ? 'ocr' : 'texte', complet: x.ocr ? x.complet === true : x.complet !== false,
      texte: texte.slice(0, MAX_TEXTE), tronque: texte.length > MAX_TEXTE, longueur: texte.length, par: 'robot Classement' });
  }
  const parId = new Map(bons.map((x) => [CLE_ROBOT + x.id, { sha: x.sha256, modifie: x.modifie, le }]));
  if (bons.length) {
    await porte();
    await ecrireGroupe(depot, [...[...fiches].map(([c, v]) => /** @type {[string, any]} */ ([c, sansNul(v)])), ...textes, ...parId]);
  }
  // relecture : la version lue par le robot est bien rangée pour chaque fichier
  const relues = await lireGroupe(depot, [...fiches.keys()]);
  const rangees = bons.filter((x) => { const r = relues.get(clePiece(x.sha256)); return r && r.robot && r.robot[x.id] === x.modifie; }).length;
  return { ok: rangees === bons.length, recus: fs.length, rangees, refusees: fs.length - bons.length, non_relues: bons.length - rangees,
    textes_gardes: textes.size, textes_deja: deja, ms: Date.now() - t0 };
}
