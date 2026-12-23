// Étape 72 (23/12/2026) : lit en base les réglages privés listés dans config/prives.json et les écrit dans api/_prive_genere.json
// (ignoré par git), que api/_prive.js pose sur les réglages. Lancé par Vercel avant l'emballage des fonctions (vercel.json, buildCommand).
// Lot 72a : config/ est encore complet, donc un échec est dit et n'arrête jamais la construction des lots des autres.
// Le journal ne porte que le nom du fichier et 12 signes d'empreinte.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RACINE = new URL('..', import.meta.url);
const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');

/** Texte à ranger en base. L'aléa empêche de vérifier une valeur devinée avec l'empreinte publique.
 * @param {string} nom @param {any} config @param {string[]} chemins */
export function preparer(nom, config, chemins) {
  const valeurs = Object.fromEntries(chemins.map((c) => [c, c.split('.').reduce((v, k) => {
    if (!v || !Object.hasOwn(v, k)) throw new Error(`${nom} : ${c} absent de config/`);
    return v[k];
  }, config)]));
  const texte = JSON.stringify({ alea: randomBytes(32).toString('hex'), valeurs }), empreinte = sha(texte);
  return { texte, empreinte, cle: `reglages:${nom}:${empreinte}` };
}

/** Valeurs d'une réponse de la base, ou null si ce n'est pas exactement le jeu attendu.
 * @param {any} reponse @param {{ empreinte: string, chemins: string[] }} attendu @returns {Record<string, any> | null} */
export function relire(reponse, attendu) {
  const texte = Array.isArray(reponse) && reponse[0] && reponse[0].valeur && reponse[0].valeur.texte;
  if (typeof texte !== 'string' || sha(texte) !== attendu.empreinte) return null;
  const { valeurs } = JSON.parse(texte);
  return valeurs && attendu.chemins.every((c) => Object.hasOwn(valeurs, c)) ? valeurs : null;
}

/** @param {{ prives: import('../api/_prive.js').Prives, env: Record<string, string | undefined>, ouvrir: (url: string, o: any) => Promise<any>,
 *   sortie: string | URL, dire: (t: string) => void, dormir: (ms: number) => Promise<void> }} o @returns {Promise<boolean>} vrai = fichier écrit */
export async function construire({ prives, env, ouvrir, sortie, dire, dormir }) {
  const noms = Object.keys(prives);
  if (!noms.length) { writeFileSync(sortie, '{}'); dire('réglages privés : aucun fichier listé, fichier vide rangé'); return true; } // prouve que l'emballage le prend
  const url = (env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), cle = (env.SUPABASE_SERVICE_KEY || env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) { dire('réglages privés : base non branchée ici, config/ utilisé'); return false; }
  const headers = { apikey: cle, Authorization: `Bearer ${cle}` }; // comme api/_souvenirs.js
  /** @type {Record<string, { empreinte: string, valeurs: Record<string, any> }>} */
  const tout = {};
  for (const nom of noms) {
    const adresse = `${url}/rest/v1/qg_etat?select=valeur&cle=eq.${encodeURIComponent(`reglages:${nom}:${prives[nom].empreinte}`)}`;
    let valeurs = null;
    for (let essai = 1; essai <= 3 && !valeurs; essai++) {
      if (essai > 1) await dormir(2000);
      try {
        const r = await ouvrir(adresse, { headers, signal: AbortSignal.timeout(10e3) });
        if (r.ok) valeurs = relire(await r.json(), prives[nom]);
      } catch { /* base muette ou réponse coupée : essai suivant ; le message de l'erreur peut porter l'adresse, il n'est pas écrit */ }
    }
    if (!valeurs) { dire(`réglages privés : ${nom} non lu en 3 essais, config/ utilisé`); return false; }
    tout[nom] = { empreinte: prives[nom].empreinte, valeurs };
  }
  writeFileSync(sortie, JSON.stringify(tout));
  dire(`réglages privés : ${noms.map((n) => `${n} ${prives[n].empreinte.slice(0, 12)}`).join(', ')} rangés pour la mise en ligne`);
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await construire({ prives: JSON.parse(readFileSync(new URL('config/prives.json', RACINE), 'utf8')).fichiers, env: process.env, ouvrir: fetch,
    sortie: new URL('api/_prive_genere.json', RACINE), dire: console.log, dormir: (ms) => new Promise((r) => setTimeout(r, ms)) });
}
