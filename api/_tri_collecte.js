// Garde du rangement et résumé de la collecte des pièces jointes (sortis de api/_tri.js le 04/12, audit 4 de la chaîne
// des documents : _tri.js est au plafond de 700 lignes). _tri.js ré-exporte cleCollecte et retenirSansCollecte.
import crypto from 'node:crypto';
import { aCollecter } from './_lmnp_mails.js';

// Audit 04/12 (H9) : même clé que api/_lmnp_mails.js (cleMail) pour savoir si la collecte a déjà pris le mail.
export const cleCollecte = (m) => crypto.createHash('sha1').update(String(m.internetMessageId || m.id)).digest('base64').slice(0, 10);
// Pure : déplacements gardés tant que la collecte n'a pas pris le mail : un mail avec pièce jointe, pas encore collecté (ni abandonné
// par la collecte, compté et dit), ne bouge pas. Audit 4 (M1) : plus de limite de 14 jours : un mail en échec répété ou pas encore
// atteint (20 par passage) n'est plus relâché par l'âge. Seuls les mails d'avant le début de la collecte partent sans elle.
// maintenant : gardé pour la signature (les appels existants le passent), plus utilisé.
export function retenirSansCollecte(moves, mails, faits, maintenant = Date.now()) {
  const pris = new Set(faits || []);
  const parId = new Map((mails || []).map((m) => [String(m.id), m]));
  const garde = (mv) => {
    const m = parId.get(String(mv.id));
    return !!(m && aCollecter(m) && !pris.has(cleCollecte(m)));
  };
  const reste = (moves || []).filter((mv) => !garde(mv));
  return { moves: reste, retenus: (moves || []).length - reste.length };
}

// Audit 4 : morceaux du résumé du tri pour la collecte ; une collecte partielle (mails restants, pièces reportées, abandons,
// pièces écartées) est toujours dite, jamais affichée comme un simple « OK ».
export function resumeCollecte(lmnp) {
  const l = lmnp || {}, n = (x) => (Array.isArray(x) ? x.length : 0);
  return [
    n(l.ranges) ? `LMNP : ${l.ranges.length} document(s) rangé(s)` : '', n(l.aClasser) ? `LMNP : ${l.aClasser.length} à classer` : '',
    n(l.autres) ? `Pièces jointes rangées : ${l.autres.length}` : '', n(l.echecs) ? `LMNP raté : ${l.echecs[0]}` : '',
    l.restants ? `pièces jointes : ${l.restants} mail(s) restant(s) pour le prochain passage` : '',
    l.reportes ? `pièces jointes : ${l.reportes} pièce(s) reportée(s)` : '',
    n(l.abandonnes) ? `pièces jointes ABANDONNÉES (${l.abandonnes.length}) : ${l.abandonnes.slice(0, 3).join(' ; ')}` : '',
    n(l.ignores) ? `pièces écartées (logo, fichier technique) : ${l.ignores.length}` : '',
    n(l.indesirablesAVerifier) ? `Indésirables : ${l.indesirablesAVerifier.length} mail(s) d'une source connue sans SPF/DKIM valides, rien rangé, à vérifier dans Outlook (${l.indesirablesAVerifier.slice(0, 3).map((x) => x.de).join(', ')})` : ''
  ].filter(Boolean);
}
