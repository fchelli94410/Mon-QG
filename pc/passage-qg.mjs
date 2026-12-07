// 07/12 (V8) : envoi d'un passage de site du robot du PC (pc/factures.mjs --passage) à Mon QG, signé avec la clé du PC
// (pc/cle-pc.mjs, coffre de Windows « MonQG:clepc »). Seule action possible : « passage » (identifiant et mode vus) ;
// le serveur (api/_cle_pc.js) refuse tout le reste et ne renvoie aucune donnée. Sans clé ou clé refusée : rien de noté,
// « contrôle impossible » écrit dans le journal et le bilan. La clé n'est jamais écrite dans un journal, un fichier ni OneDrive.
import crypto from 'node:crypto';
import { signerPc } from '../api/_cle_pc.js';
import { lireCoffre } from './coffre.mjs';

export const URL_QG = 'https://mon-qg.vercel.app/api/home?op=sites';
export const CASE_CLE = 'clepc'; // case du coffre de Windows : « MonQG:clepc »
export const MODE_MDP_SEUL = 'Mot de passe seul'; // même mot que la colonne « Mode de connexion » du tableau des sites

/**
 * Ce que le robot a vraiment vu (jamais déduit de la fiche, qu'il ne lit pas) :
 * - identifiant : celui que le robot a TAPÉ dans un champ trouvé de la page de connexion, si le site l'a accepté
 *   (connexion seule réussie) ; ou celui du coffre s'il est écrit sur la page profil du site ; sinon vide (non lu) ;
 * - mode : « Mot de passe seul » seulement si le robot vient de se connecter avec le seul mot de passe (sans code) ; sinon vide.
 * Pas connecté : tout vide (Mon QG note « contrôle impossible », jamais vert).
 * @param {{ resultat?: string, mode?: string, identifiantTape?: string, identifiantCoffre?: string, texteProfil?: string }} o
 */
export function vuDuPassage({ resultat = '', mode = '', identifiantTape = '', identifiantCoffre = '', texteProfil = '' } = {}) {
  const connecte = resultat === 'seul' || resultat === 'deja';
  const tape = String(identifiantTape || '').trim(), coffre = String(identifiantCoffre || '').trim();
  const surProfil = connecte && coffre.length >= 3 && String(texteProfil || '').toLowerCase().includes(coffre.toLowerCase());
  const seulSansCode = resultat === 'seul' && !/code/i.test(mode);
  return { identifiant: resultat === 'seul' && tape ? tape : surProfil ? coffre : '', mode: seulSansCode ? MODE_MDP_SEUL : '' };
}

/**
 * Faut-il envoyer ? Site où le robot doit se connecter seul : toujours (vide si pas connecté = « contrôle impossible »).
 * Site « à faire par Franck » (connexionSeule false : banques, Binance, Trade Republic, codes ou appli) : seulement si
 * quelque chose a été vu (Franck connecté pendant la séance, identifiant lu sur le profil) ; sinon rien, Mon QG garde l'état.
 * @param {{ aFaireParFranck?: boolean, vu: { identifiant?: string, mode?: string } }} o
 */
export const doitEnvoyer = ({ aFaireParFranck = false, vu }) => !aFaireParFranck || !!(String(vu?.identifiant ?? '').trim() || String(vu?.mode ?? '').trim());

/** Clé privée du PC (base 64 PKCS8) lue du coffre ; absente, illisible ou PC sans Windows = null. */
export function lireClePc(lire = lireCoffre) {
  try { const c = lire(CASE_CLE); return c && c.motDePasse ? c.motDePasse : null; } catch { return null; }
}

/**
 * Envoie un passage. Ne lève jamais : renvoie { etat: 'noté' }, { etat: 'gardé' } (site « à faire par Franck », rien vu :
 * état gardé par Mon QG) ou { etat: 'contrôle impossible', raison }.
 * @param {{ cle: string | null, connexion: string, id?: string, vu: { identifiant?: string, mode?: string }, fetch?: any, url?: string, maintenant?: number }} o
 */
export async function envoyerPassage({ cle, connexion, id, vu, fetch = globalThis.fetch, url = URL_QG, maintenant = Date.now() }) {
  if (!cle) return { etat: 'contrôle impossible', raison: 'clé du PC absente : double-clic sur pc\\cle-pc.bat (pc/LISEZ-MOI.txt)' };
  let prive;
  try { prive = crypto.createPrivateKey({ key: Buffer.from(cle, 'base64'), format: 'der', type: 'pkcs8' }); } catch { return { etat: 'contrôle impossible', raison: 'clé du PC illisible : relancer pc\\cle-pc.bat' }; }
  const corps = signerPc({ action: 'passage', ...(id ? { id } : {}), connexion, vu: { identifiant: String(vu?.identifiant ?? ''), mode: String(vu?.mode ?? '') } }, prive, { maintenant });
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(30000) });
    if (r.ok) { const b = await r.json().catch(() => ({})); return b && b.garde ? { etat: 'gardé' } : { etat: 'noté' }; }
    const b = await r.json().catch(() => ({}));
    const raison = String(b.erreur || b.error || `réponse ${r.status}`).slice(0, 160);
    return { etat: 'contrôle impossible', raison: r.status === 401 && /QG_PC_CLE|clé inconnue/.test(raison) ? `${raison} (clé publique du PC pas encore sur Vercel ? pc/LISEZ-MOI.txt)` : raison };
  } catch (e) { return { etat: 'contrôle impossible', raison: `Mon QG injoignable (${String(e && e.name || 'erreur')})` }; }
}

/**
 * 07/12 (point 8, accord de Franck) : le robot lit dans Mon QG la liste des sites où il peut aller seul (id, nom, adresse de
 * connexion : rien d'autre n'est renvoyé, api/_sites.js › listePourPc). Envoi signé (action « liste »), même clé que le passage.
 * Ne lève jamais : { ok: true, sites } ou { ok: false, raison }.
 * @param {{ cle: string | null, fetch?: any, url?: string, maintenant?: number }} o
 */
export async function lireListeQg({ cle, fetch = globalThis.fetch, url = URL_QG, maintenant = Date.now() }) {
  if (!cle) return { ok: false, raison: 'clé du PC absente : double-clic sur pc\\cle-pc.bat (pc/LISEZ-MOI.txt)' };
  let prive;
  try { prive = crypto.createPrivateKey({ key: Buffer.from(cle, 'base64'), format: 'der', type: 'pkcs8' }); } catch { return { ok: false, raison: 'clé du PC illisible : relancer pc\\cle-pc.bat' }; }
  const corps = signerPc({ action: 'liste' }, prive, { maintenant });
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(30000) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, raison: String(b.erreur || b.error || `réponse ${r.status}`).slice(0, 160) };
    if (!b || !Array.isArray(b.sites)) return { ok: false, raison: 'réponse de Mon QG illisible' };
    const sites = b.sites.filter((x) => x && typeof x.id === 'string' && /^https:\/\//i.test(String(x.connexion || ''))).map((x) => ({ id: x.id, nom: String(x.nom || ''), connexion: String(x.connexion) }));
    return { ok: true, sites };
  } catch (e) { return { ok: false, raison: `Mon QG injoignable (${String(e && e.name || 'erreur')})` }; }
}
