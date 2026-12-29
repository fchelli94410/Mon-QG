// Lot liste-suivie-1 (29/12/2026) : étape du robot « Classement » qui fait refaire la liste des papiers suivis (api/_compta_liste_suivie.js).
// Journal public : nombres et codes d'une liste fermée, jamais un nom ni un message. Une panne ne change rien au reste du passage.
const DELAI_MS = 180000;
const CODES = new Set(['annee', 'lecture-ratee', 'forme', 'onedrive', 'liste-vide', 'sauvegarde', 'changee-entre-temps', 'ecriture-ratee', 'trop-long', 'appel-rate']);
// après ces codes, le serveur a pu ranger la liste quand même : le journal ne dit pas laquelle est en base
const DOUTE = new Set(['trop-long', 'appel-rate', 'ecriture-ratee', 'reponse-illisible']);

/** @param {{ an: number, appel: (q: string, corps?: any) => Promise<any>, log?: (l: string) => void }} o */
export async function etapeListeSuivie({ an, appel, log = (l) => console.log(l) }) {
  /** @type {any} */ let minuteur;
  const delai = new Promise((ok) => { minuteur = setTimeout(() => ok({ ok: false, code: 'trop-long' }), DELAI_MS); });
  const r = await Promise.race([(async () => appel(`op=listesuivie&an=${an}`, {}))().catch(() => ({ ok: false, code: 'appel-rate' })), delai]);
  clearTimeout(minuteur);
  const n = r && r.ok === true ? [r.ajoutes, r.mis_a_jour, r.gardes_non_vus, r.suivis] : null;
  if (n && n.every((x) => Number.isInteger(x) && x >= 0)) return log(`liste des papiers suivis ${an} : ${n[0]} ajoutés, ${n[1]} mis à jour, ${n[2]} gardés non vus, ${n[3]} suivis`);
  const code = r && r.ok !== true && CODES.has(r.code) ? r.code : 'reponse-illisible';
  return log(`liste des papiers suivis ${an} : ${DOUTE.has(code) ? `pas confirmée (${code}), à revoir au passage suivant` : `pas refaite (${code}), l'ancienne est gardée`}`);
}
