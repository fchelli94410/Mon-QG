// Texte des vieux mails copiés (lot mails-texte-1, 23/12/2026, Franck : « virer un maximum de mails ») : une seule règle, pour la copie des
// mails (api/_souvenirs.js › ecrire) et pour le retrait dans la base (api/_mails_retrait.js, fonction qg_alleger_mails).
// Plus de 90 jours = texte retiré, il reste dans Outlook ; sujet, personnes, date, pièces jointes et lien restent dans la base.
// Mails envoyés depuis la première année suivie : texte gardé, l'écran de gestion y lit ce qui a déjà été demandé (api/_mails_envoyes.js).
import { createRequire } from 'node:module';
import { GESTION } from './_config.js';
const req = createRequire(import.meta.url);
export const REGLAGE = req('../config/memoire-mails.json');

const anneeParis = (/** @type {number} */ t) => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric' }).format(t));
/** Dates de la règle. @param {number} [maintenant] @param {number} [premiere] première année suivie par la gestion @returns {{ limite: string, envoyesDepuis: string }} */
export function regleTexte(maintenant = Date.now(), premiere = Number(GESTION.premiereAnnee)) {
  const avant = anneeParis(maintenant) - 1;
  return {
    limite: new Date(maintenant - REGLAGE.jours_texte * 86400000).toISOString(),
    envoyesDepuis: new Date(`${premiere > 2000 ? Math.min(premiere, avant) : avant}-01-01T00:00:00+01:00`).toISOString()
  };
}
/** Mail envoyé dont le texte sert encore à l'écran de gestion. @param {string} source @param {any} quand */
export const envoyeGarde = (source, quand, r = regleTexte()) => source === 'mail_envoye' && +new Date(quand) >= +new Date(r.envoyesDepuis);
/** Ligne prête à écrire dans la mémoire : texte retiré si c'est un vieux mail (même règle et même marque que qg_alleger_mails). @param {any} l */
export function sansVieuxTexte(l, r = regleTexte()) {
  if (!l || !['mail_recu', 'mail_envoye'].includes(l.source) || typeof l.texte !== 'string' || !l.quand || !(+new Date(l.quand) < +new Date(r.limite))) return l;
  const meta = l.meta || {};
  if (meta.garder_texte || envoyeGarde(l.source, l.quand, r)) return l;
  const texte = 'pieces_jointes' in meta && l.texte.startsWith('Pièces jointes : ') ? l.texte.split('\n')[0] : '';
  return texte === l.texte ? l : { ...l, texte, meta: { ...meta, texte_retire: true } };
}
/** Vieux mail sans dossier (lot mails-vieux-1, 23/12/2026) : plus copié, il reste dans Outlook ; même règle que qg_effacer_mails. Gardés : lié à un
 * dossier, envoyé gardé, vu ailleurs que dans un dossier ordinaire (meta.garder_texte). @param {any} l */
export const copieInutile = (l, r = regleTexte()) => !!l && ['mail_recu', 'mail_envoye'].includes(l.source) && !!l.quand && +new Date(l.quand) < +new Date(r.limite)
  && !l.fiche_id && !(l.meta || {}).garder_texte && !envoyeGarde(l.source, l.quand, r);
/** Dossier d'où un mail ne disparaît pas seul. Corbeille, indésirables, brouillons et leurs sous-dossiers : non ; dossier inconnu, ou un des
 * trois pas lu : non plus (la copie garde alors tout le texte). @param {string} id @param {Record<string, string>} dossiers liste gardée par la synchro @param {string[]} connus noms fixes d'Outlook */
export function dossierOrdinaire(id, dossiers, connus) {
  const part = connus.filter((k) => !['sentitems', 'inbox', 'archive'].includes(k)).map((k) => Object.keys(dossiers).find((d) => dossiers[d] === k));
  const nom = dossiers['nom:' + id];
  return !!nom && part.every((d) => d && d !== id && dossiers['nom:' + d] && !nom.startsWith(dossiers['nom:' + d] + '/'));
}
/** Phrase dite quand un résultat a perdu son texte. */
export const DIT = 'Les mails de plus de 90 jours sans dossier ne sont plus gardés ici, et les autres y sont sans leur texte (infos.texte_retire) : ils sont dans Outlook. Rien trouvé ici ne veut donc pas dire que le mail n’existe pas : cherche dans Outlook.';
