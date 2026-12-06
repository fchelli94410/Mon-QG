// Boîte d'arrivée (05/12/2026, lot 1 de l'étape 6, exigence COL4 ; docs/SPECIFICATIONS-COMPTA.md § 2.4).
// Un fichier qu'aucune case ne reconnaît est « à classer » ; Franck dit une fois ce que c'est (H1). Cette réponse est retenue
// pour le fournisseur lu dans la fiche du fichier (api/_pieces.js) : les fichiers suivants du même fournisseur, dans le même
// bien ou groupe, ne sont plus jamais demandés. Règle pure, sans réseau (tests/boite-arrivee.test.js).
//
// Décision retenue (fichier des décisions de l'année, même stockage que fic|…) :
//   four|<bien ou groupe>|<fournisseur normalisé> = '<document>' (ce fournisseur envoie ce document) ou 'ignore' (pas pour la compta)
// Prudence : un fichier n'est rangé par la règle que si sa fiche donne aussi la période (sinon il reste à classer, avec la
// proposition) ; il est marqué parRegle pour que l'écran dise « rangé d'après ta réponse », jamais en silence.

import { periodeFiche } from './_pieces.js';

const SUFFIXES = /\b(sas|sasu|sarl|eurl|sa|sci|snc|scp|selarl|et cie)\b/g;

// Nom de fournisseur comparable : minuscules, sans accents ni forme juridique ni ponctuation. Trop court ou vide → null.
export function normFournisseur(s) {
  const n = String(s || '').replace(/\./g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').replace(SUFFIXES, ' ').replace(/\s+/g, ' ').trim();
  return n.length >= 3 ? n : null;
}

export const cleFournisseur = (groupe, fournisseur) => {
  const n = normFournisseur(fournisseur);
  return n && /^[a-z0-9]+$/i.test(String(groupe || '')) ? `four|${groupe}|${n}` : null;
};

// Classement par une règle apprise. f : fichier (avec id), fiche : sa fiche ou undefined, groupe : id du bien ou du groupe,
// decisions : décisions de l'année, docs : documents attendus de ce bien ou groupe.
// → le fichier inchangé, ou { ...f, pour, parFiche, parRegle, pFiche } (document, période lue comme une fiche sûre),
//   ou { ...f, ignoreParRegle: true }.
export function classerParRegle(f, fiche, groupe, decisions, docs) {
  if (!f || f.pour || !fiche) return f;
  const cle = cleFournisseur(groupe, fiche.fournisseur);
  const v = cle && decisions ? decisions[cle] : null;
  if (!v) return f;
  if (v === 'ignore') return { ...f, ignoreParRegle: true };
  const pf = periodeFiche(fiche.periode);
  if (!(docs || []).some((d) => d.id === v) || !pf) return f;
  return { ...f, pour: v, parFiche: true, parRegle: true, pFiche: pf };
}

// Règle à retenir quand Franck classe un fichier (cle fic|<id>, decision '<groupe>|<doc>' ou 'ignore').
// fiche : fiche du fichier (fournisseur, bien) ; sans fournisseur lisible → null (rien à apprendre).
// 'ignore' n'est appris que si la fiche dit à quel bien ou groupe le fichier appartient. 06/12 (COL4) : fiche des sociétés
// (bien = « société:groupe », api/_pieces.js) → règle du groupe, celle que lit classerParRegle (_gestion.js).
export function regleDepuisDecision(cle, decision, fiche) {
  if (!/^fic\|/.test(String(cle || '')) || !fiche) return null;
  const d = String(decision || '');
  if (d === 'ignore') { const k = cleFournisseur(String(fiche.bien || '').split(':').pop(), fiche.fournisseur); return k ? { cle: k, valeur: 'ignore' } : null; }
  const m = /^([a-z0-9]+)\|([a-z0-9]+)$/i.exec(d);
  if (!m) return null;
  const k = cleFournisseur(m[1], fiche.fournisseur);
  return k ? { cle: k, valeur: m[2] } : null;
}

// Âge des fichiers à classer (date de modification OneDrive) : alerte mineure au-delà de 7 jours ; au-delà de 30 jours la
// Ligne d'arrivée de l'outil ne peut pas être à 100 % (spécifications § 2.4). Date illisible = compté à part, jamais « récent ».
export function ageBoite(items, maintenant = Date.now()) {
  let plus7 = 0, plus30 = 0, sansDate = 0, plusVieux = null;
  for (const f of items || []) {
    const t = Date.parse(f && f.modifie);
    if (Number.isNaN(t)) { sansDate++; continue; }
    const j = (maintenant - t) / 86400000;
    if (j > 7) plus7++;
    if (j > 30) plus30++;
    if (!plusVieux || t < Date.parse(plusVieux)) plusVieux = new Date(t).toISOString().slice(0, 10);
  }
  return { total: (items || []).length, plus7, plus30, sansDate, plusVieux };
}
