// Doublon reconnu par sa fiche (06/12/2026, exigence COL19, DC12 de docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md).
// La même facture reçue par mail ET téléchargée à la main ne compte qu'une fois, quel que soit son nom ou son dossier.
// Règle : deux pièces de la même entité (bien LMNP, ou société FCI / Chelsy / perso : début de fiche.bien avant « : »),
// même fournisseur (normFournisseur de _boite_arrivee.js), même montant au centime, et même date à un jour près
// (date « AAAA-MM-JJ » lue dans le nom) ; sans jour lisible des deux côtés : même période de fiche (« AAAA-MM »…).
// La plus récente (date de modification, puis id) est « doublon » de la plus ancienne.
// Prudence : fiche illisible, en erreur, sans montant (ou 0), sans fournisseur ou sans entité = jamais de doublon décidé ;
// un fichier déjà tranché par Franck (fic|<id> dans les décisions) n'est jamais déclaré doublon (sa réponse prime).
// Rien n'est supprimé ni déplacé : le doublon est retiré du calcul des cases et des débits, et SIGNALÉ (liste « doublons »
// de etat_lmnp et etat_gestion, avec la clé fic|<id> pour que Franck confirme). Règle pure, sans réseau (tests/doublons.test.js).
import { normFournisseur } from './_boite_arrivee.js';

const JOUR_MS = 86400000;
// Jour écrit dans le nom : « 2026-11-14 - … », « …_20261114.pdf », « … 14-11-2026 … » ; sinon null
export function jourDuNom(nom) {
  const s = String(nom || '');
  const ok = (a, m, j) => (m >= 1 && m <= 12 && j >= 1 && j <= 31 ? Date.UTC(a, m - 1, j) : null);
  let m = /(?<!\d)(20\d\d)[-_.]?(\d\d)[-_.]?(\d\d)(?!\d)/.exec(s);
  if (m) { const t = ok(+m[1], +m[2], +m[3]); if (t != null) return t; }
  m = /(?<!\d)(\d\d)[-_./](\d\d)[-_./](20\d\d)(?!\d)/.exec(s);
  return m ? ok(+m[3], +m[2], +m[1]) : null;
}
const entiteDe = (fiche) => String((fiche && fiche.bien) || '').split(':')[0] || null;
const utilisable = (fiche) => !!fiche && !fiche.erreur && Number.isInteger(fiche.montant_centimes) && fiche.montant_centimes !== 0 && !!normFournisseur(fiche.fournisseur) && !!entiteDe(fiche);

// Les deux fiches désignent-elles la même pièce ? → 'jour' | 'periode' | null
export function memePiece(a, b) {
  if (!utilisable(a) || !utilisable(b) || a.id === b.id) return null;
  if (entiteDe(a) !== entiteDe(b) || a.montant_centimes !== b.montant_centimes || normFournisseur(a.fournisseur) !== normFournisseur(b.fournisseur)) return null;
  const ja = jourDuNom(a.nom), jb = jourDuNom(b.nom);
  if (ja != null && jb != null) return Math.abs(ja - jb) <= JOUR_MS ? 'jour' : null;
  if (!a.periode || a.periode !== b.periode) return null;
  // un seul jour lisible : il doit tomber dans la période commune
  const j = ja != null ? ja : jb;
  return j == null || new Date(j).toISOString().startsWith(String(a.periode).slice(0, 7)) || /-Q|^\d{4}$/.test(a.periode) ? 'periode' : null;
}

// fiches : Map id → fiche ; decisions : décisions de l'année. → Map id du doublon → { de: id de l'original, par }
export function doublonsParFiche(fiches, decisions = {}) {
  const out = new Map();
  if (!fiches || !fiches.size) return out;
  const t = (f) => { const x = Date.parse(String(f.modifie || '')); return isFinite(x) ? x : Infinity; };
  const liste = [...fiches.values()].filter(utilisable).sort((a, b) => t(a) - t(b) || String(a.id).localeCompare(String(b.id)));
  const originaux = [];
  for (const f of liste) {
    const o = decisions[`fic|${f.id}`] ? null : originaux.find((x) => memePiece(x, f));
    if (o) out.set(f.id, { de: o.id, par: memePiece(o, f) }); else originaux.push(f);
  }
  return out;
}

// Retire les doublons des fichiers lus (lus : Map chemin → { fichiers }), SUR PLACE, et rend la liste à signaler.
// Un fichier jamais lu par sa fiche n'est pas touché. → [{ id, cle, fichier, dossier, doublon_de: { nom, dossier }, fournisseur, montant, par }]
export function retirerDoublons(lus, fiches, decisions = {}) {
  const dbl = doublonsParFiche(fiches, decisions);
  if (!dbl.size || !lus) return [];
  const parId = new Map();
  for (const v of lus.values()) for (const f of (v && v.fichiers) || []) if (f && f.id && !parId.has(f.id)) parId.set(f.id, f);
  for (const [k, v] of lus) if (v && Array.isArray(v.fichiers) && v.fichiers.some((f) => f && dbl.has(f.id))) lus.set(k, { ...v, fichiers: v.fichiers.filter((f) => !(f && dbl.has(f.id))) });
  return [...dbl].filter(([id]) => parId.has(id)).map(([id, d]) => {
    const f = parId.get(id), o = parId.get(d.de) || fiches.get(d.de) || {}, fi = fiches.get(id);
    return { id, cle: `fic|${id}`, fichier: f.nom, dossier: f.dossier || null, doublon_de: { nom: o.nom, dossier: o.dossier || null }, fournisseur: fi.fournisseur, montant: (fi.montant_centimes / 100).toFixed(2).replace('.', ',') + ' €', par: d.par };
  });
}
