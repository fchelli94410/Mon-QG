// Fichier préfixé « _compta » (rangé avec la compta, tests/independance.test.js).
// D228 (coordinateur pour Franck, 15/12/2026 : règle D216 « un utilisateur ordinaire le fait dans l'appli, sans Claude ») :
// op=registre-ligne (POST, session connectée seulement) : les deux écritures D226 du registre LMNP, sans le connecteur Claude.
//  - { action:'recette', date, bien, source, objet, montant, compte:'Oui'|'Non', remarque, motif } → ajouterRecetteLMNP
//  - { action:'corriger', onglet:'Charges'|'Recettes', date, bien, objet, montant?, deductible?, nouvel_objet?, raison, motif }
//    → corrigerLigneLMNP (ancienne valeur + raison gardées dans la Remarque de la ligne, version si année validée)
// Motif obligatoire (10 caractères au moins) pour toute écriture ; il est ajouté à la trace (remarque ou raison) avec « écran ».
// Mêmes contrôles que les outils Claude (api/_lmnp_registre_lignes.js) : rien n'est effacé, jamais deux fois la même ligne.
const CHAMPS = {
  recette: ['date', 'bien', 'source', 'objet', 'montant', 'compte', 'remarque'],
  corriger: ['onglet', 'date', 'bien', 'objet', 'montant', 'deductible', 'nouvel_objet', 'raison']
};

/** Contrôle du corps (pur, testé). @returns {{ erreur: string } | { action: 'recette'|'corriger', an: number|null, args: Record<string, any> }} */
export function registreLigneValide(b) {
  b = b && typeof b === 'object' ? b : {};
  const action = String(b.action || '');
  if (!Object.hasOwn(CHAMPS, action)) return { erreur: 'action : recette ou corriger' };
  const motif = String(b.motif || '').trim();
  if (motif.length < 10) return { erreur: 'Motif obligatoire (10 caractères au moins) : pourquoi on écrit, avec la pièce.' };
  if (motif.length > 300) return { erreur: 'Motif trop long (300 caractères au plus).' };
  const an = b.an == null || b.an === '' ? null : Number(b.an);
  if (an != null && (!Number.isInteger(an) || an < 2015 || an > 2100)) return { erreur: 'année illisible' };
  if (an != null && !String(b.date || '').startsWith(String(an))) return { erreur: 'La date doit être dans l’année choisie.' };
  const args = /** @type {Record<string, any>} */ ({ motif });
  for (const k of CHAMPS[action]) if (b[k] != null && b[k] !== '') args[k] = typeof b[k] === 'number' ? b[k] : String(b[k]).slice(0, 400);
  const piece = String(action === 'recette' ? b.remarque || '' : b.raison || '').trim(); // relecture D228 : la pièce lue est contrôlée AVANT d'y ajouter le motif
  if (piece.length < 10) return { erreur: action === 'recette' ? 'Remarque obligatoire : la pièce lue (relevé du gérant, virement…).' : 'Raison obligatoire : la pièce qui prouve la correction.' };
  const trace = `écran Compta, motif : ${motif}`;
  if (action === 'recette') args.remarque = [String(args.remarque || '').trim(), trace].filter(Boolean).join(' ; ');
  else if (String(args.raison || '').trim()) args.raison = `${String(args.raison).trim()} ; ${trace}`;
  return { action: /** @type {'recette'|'corriger'} */ (action), an, args };
}

/** @param {any} req @param {any} res @param {any} o */
export async function opRegistreLigne(req, res, { send, guard, jetonServeur }) {
  if (!guard(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'POST attendu' });
  const v = registreLigneValide(req.body && typeof req.body === 'object' ? req.body : {});
  if ('erreur' in v) return send(res, 400, { erreur: v.erreur });
  try {
    const at = await jetonServeur('Files.ReadWrite offline_access');
    if (!at) return send(res, 503, { error: 'onedrive', message: 'Connexion OneDrive indisponible.' });
    const R = await import('./_lmnp_registre_lignes.js');
    const r = v.action === 'recette' ? await R.ajouterRecetteLMNP(at, v.an, v.args) : await R.corrigerLigneLMNP(at, v.an, v.args);
    return send(res, r && r.erreur ? 400 : 200, r);
  } catch (e) {
    const st = /** @type {any} */ (e).status;
    if (st === 423) return send(res, 423, { erreur: /** @type {Error} */ (e).message }); // relecture D228 : porte d'écriture fermée, rien n'est écrit
    console.warn('registre-ligne', /** @type {Error} */ (e).message);
    return send(res, 500, { error: 'serveur', message: 'Écriture interrompue : ouvre le registre pour voir si la ligne est écrite avant de recommencer.' });
  }
}
