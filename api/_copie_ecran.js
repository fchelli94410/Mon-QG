// Copie de la dernière lecture réussie d'un écran (09/12/2026, D43 ; SUI6).
// Pourquoi : la relecture de OneDrive de /lmnp et de « Ce qui manque » (/perso, /gestion) dépassait 60 s (journal Vercel du
// 09/12 2 h 24 : « Task timed out after 60 seconds ») ; sur téléphone la page restait sur « Lecture de OneDrive… ».
// Maintenant : chaque lecture réussie est gardée dans qg_etat (« ecran:<écran>:<…> ») ; à l'ouverture, l'écran montre cette
// copie tout de suite, AVEC sa date (« lecture du … »), puis la relecture en direct la remplace (décision du 03/12 gardée :
// chaque ouverture relit OneDrive). Rien n'est calculé ni deviné ici : la copie est la réponse exacte d'une lecture passée.

/** Clé qg_etat de la copie d'un écran. @param {string} ecran @param {...any} parts */
export function cleCopie(ecran, ...parts) {
  return ['ecran', ecran, ...parts.map((p) => String(p == null ? '' : p).replace(/[^\w-]/g, '').slice(0, 20))].join(':');
}

/**
 * Copie gardée, prête à envoyer : la réponse d'origine + `copie` (date de la lecture gardée). Absente ou illisible → { copieAbsente }.
 * @param {string} cle @param {(k: string) => Promise<any>} [lire] lecteur injectable (tests) ; par défaut etatLire
 */
export async function copieLue(cle, lire) {
  const lit = lire || (await import('./_souvenirs.js')).etatLire;
  const v = await lit(cle).catch(() => null);
  if (!v || !v.d || typeof v.d !== 'object') return { copieAbsente: true };
  return { ...v.d, copie: v._maj || null };
}

/**
 * Garde la réponse d'une lecture réussie (jamais une erreur, une absence ou une copie). Jamais bloquant : un échec est
 * noté dans le journal et la réponse part quand même.
 * @param {string} cle @param {any} d @param {(k: string, v: any) => Promise<any>} [ecrire] par défaut etatEcrire
 * @returns {Promise<boolean>} vrai si gardée
 */
export async function copieGardee(cle, d, ecrire) {
  if (!d || typeof d !== 'object' || d.erreur || d.absent || d.copie || d.copieAbsente) return false;
  try {
    const ec = ecrire || (await import('./_souvenirs.js')).etatEcrire;
    await ec(cle, { d });
    return true;
  } catch (e) { console.warn('copie écran', cle, (e && e.message) || e); return false; }
}
