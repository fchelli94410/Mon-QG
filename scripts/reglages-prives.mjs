// Étape 72 (23/12/2026) : lit en base les réglages privés listés dans config/prives.json et les écrit dans api/_prive_genere.json
// (ignoré par git), que api/_prive.js pose sur les réglages. Lancé par Vercel avant l'emballage des fonctions (vercel.json, buildCommand).
// Lot 72c : si un repère listé est vide dans config/ et que son jeu n'est pas lu, la construction s'arrête (code 1) : l'ancienne version
// reste en ligne. `--essais` (tests/syntaxe.sh, scripts/tests-ecran.mjs) : même fichier écrit pour les essais, sans la base.
// Changer ou ajouter une valeur privée (nouvelle année, correction) : 1) preparer() sur le réglage complet (config/ posé avec le jeu actuel) et
// TOUS ses chemins ; 2) ranger le texte en base sous sa clé, par ajout, avant l'envoi en recette ; 3) nouvelle empreinte dans config/prives.json ;
// (et « phrases » si preparer() en rend : une phrase qui parle d'un mot de passe sans le donner, relue, son chemin donné dans « relues » ;
// ATTENTION : le contrôle ne voit pas tous les mots de passe dans une phrase, cette relecture est la vraie protection) ;
// 4) refaire tests/donnees/reglages-<fichier>.enc et l'exemple. Sans la ligne en base, la construction est refusée. Jamais une valeur dans config/.
// Le journal ne porte que le nom du fichier et 12 signes d'empreinte.
import { createHash, randomBytes } from 'node:crypto';
import { empreintePhrase, reglageExact } from '../api/_reglages_copie.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { acces } from '../api/_prive.js';

/** @typedef {import('../api/_prive.js').Prives} Prives */
const RACINE = new URL('..', import.meta.url);
const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');

/** Texte à ranger en base. L'aléa empêche de vérifier une valeur devinée avec l'empreinte publique.
 * @param {string} nom @param {any} config @param {string[]} chemins
 * @param {{ relues?: string[], tirer?: () => string }} [o] relues : chemins dont la phrase parle d'un mot de passe sans le donner, relue ;
 *   leurs empreintes (phrases) vont dans config/prives.json ; tirer : aléa (essais) */
export function preparer(nom, config, chemins, { relues = [], tirer = () => randomBytes(32).toString('hex') } = {}) {
  const valeurs = Object.fromEntries(chemins.map((c) => {
    const a = acces(config, c);
    if (!a) throw new Error(`${nom} : ${c} absent de config/`);
    return [c, a.parent[a.cle]];
  }));
  for (const c of relues) if (typeof valeurs[c] !== 'string') throw new Error(`${nom} : ${c} n'est pas une phrase à relire`);
  const jeu = (/** @type {string} */ alea, vals = valeurs) => {
    const texte = JSON.stringify({ alea, valeurs: vals }), empreinte = sha(texte), cle = `reglages:${nom}:${empreinte}`;
    const phrases = relues.map((c) => empreintePhrase(alea, valeurs[c]));
    return { texte, empreinte, cle, ...(phrases.length ? { phrases } : {}), copiable: reglageExact({ cle, valeur: { texte } }, { [nom]: { empreinte, phrases } }) === nom };
  };
  // Lot 72j : même juge que la sauvegarde de nuit, qui refuserait ce réglage. D'abord les valeurs (aléa neutre), puis l'aléa : il
  // ressemble parfois à un numéro de carte (environ un tirage sur dix mille)
  if (!jeu('0').copiable) {
    const douteux = chemins.filter((c) => !jeu('0', { [c]: valeurs[c] }).copiable); // le chemin est public, jamais la valeur
    throw new Error(`${nom} : une valeur ressemble à un secret (${douteux.join(', ') || 'chemin non isolé'}), la sauvegarde de nuit la refuserait : à relire, rien à ranger`);
  }
  for (let i = 0; i < 10; i++) {
    const { copiable, ...j } = jeu(tirer());
    if (copiable) return j;
  }
  throw new Error(`${nom} : dix aléas refusés de suite`);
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
  if (!url || !cle) { dire('réglages privés : base non branchée ici, rien rangé'); return false; }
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
    if (!valeurs) { dire(`réglages privés : ${nom} non lu en 3 essais`); return false; }
    tout[nom] = { empreinte: prives[nom].empreinte, valeurs };
  }
  writeFileSync(sortie, JSON.stringify(tout));
  dire(`réglages privés : ${noms.map((n) => `${n} ${prives[n].empreinte.slice(0, 12)}`).join(', ')} rangés pour la mise en ligne`);
  return true;
}

/** Chemins listés qui ne mènent nulle part (identifiant renommé, en double) : leur valeur ne serait ni posée ni gardée.
 * @param {Prives} prives @param {(nom: string) => any} config */
export const introuvables = (prives, config) => Object.entries(prives).flatMap(([nom, p]) => p.chemins.filter((c) => !acces(config(nom), c)).map((c) => `${nom} › ${c}`));

/** Fichiers listés dont un repère est vide ou introuvable dans config/ : sans leur jeu, l'appli ne doit pas être mise en ligne.
 * @param {Prives} prives @param {(nom: string) => any} config */
export const aRemplir = (prives, config) => Object.keys(prives).filter((nom) => prives[nom].chemins.some((c) => { const a = acces(config(nom), c); return !a || a.parent[a.cle] === null; }));

/** Fichier des essais : vrai jeu (texte de la base, vérifié par l'empreinte) s'il est lisible, sinon jeu inventé marqué « exemple ».
 * @param {{ prives: Prives, vrai: (nom: string) => string | null, exemple: (nom: string) => Record<string, any>, sortie: string | URL, dire: (t: string) => void, env: Record<string, string | undefined> }} o */
export function pourEssais({ prives, vrai, exemple, sortie, dire, env }) {
  if (env.VERCEL || env.RENDER) throw new Error('réglages privés : --essais refusé pendant une mise en ligne');
  /** @type {Record<string, { empreinte: string, valeurs: Record<string, any>, exemple?: boolean }>} */
  const tout = {};
  for (const [nom, p] of Object.entries(prives)) {
    const texte = vrai(nom), lues = texte === null ? null : relire([{ valeur: { texte } }], p);
    if (texte !== null && !lues) throw new Error(`réglages privés : ${nom} : le jeu de test chiffré n'est pas celui de config/prives.json (à refaire avec la copie en base)`);
    const valeurs = lues || exemple(nom), manque = p.chemins.filter((c) => !Object.hasOwn(valeurs, c));
    if (manque.length) throw new Error(`réglages privés : ${nom} : ${manque.join(', ')} absent de l'exemple`);
    tout[nom] = { empreinte: p.empreinte, valeurs, ...(lues ? {} : { exemple: true }) };
  }
  writeFileSync(sortie, JSON.stringify(tout));
  dire(`réglages privés pour les essais : ${Object.entries(tout).map(([n, j]) => `${n} ${j.exemple ? 'inventé' : 'vrai jeu'}`).join(', ') || 'aucun'}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lireJson = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(f, RACINE), 'utf8'));
  const prives = lireJson('config/prives.json').fichiers, sortie = new URL('api/_prive_genere.json', RACINE);
  if (process.argv.includes('--essais')) {
    const { octetsDonnee } = await import('../tests/donnees-lues.js');
    pourEssais({ prives, sortie, env: process.env, dire: console.log, exemple: (nom) => lireJson(`tests/donnees-inventees/reglages/${nom}`),
      vrai: (nom) => { const o = process.argv.includes('--exemple') ? null : octetsDonnee(`reglages-${nom}`); return o && o.toString('utf8'); } });
  } else {
    const perdus = introuvables(prives, (nom) => lireJson('config/' + nom)); // même si la base répond
    if (perdus.length) { console.error(`réglages privés : ${perdus.join(', ')} introuvable dans config/ : mise en ligne arrêtée, l'ancienne version reste`); process.exit(1); }
    const fait = await construire({ prives, env: process.env, ouvrir: fetch, sortie, dire: console.log, dormir: (ms) => new Promise((r) => setTimeout(r, ms)) });
    const vides = fait ? [] : aRemplir(prives, (nom) => lireJson('config/' + nom));
    if (vides.length) { console.error(`réglages privés : ${vides.join(', ')} vide sans son jeu : mise en ligne arrêtée, l'ancienne version reste`); process.exitCode = 1; }
  }
}
