#!/usr/bin/env node
// Lot secours-lecture-2 (24/12/2026) : branche l'appli de secours sur OneDrive et Outlook, en lecture seule (api/_ms_lecture.js).
//   node compta/garde/acces.mjs --mode=connecter   demande un code (rangé en base, jamais ici), attend qu'il soit tapé, puis essaie
//   node compta/garde/acces.mjs --mode=essayer     une lecture OneDrive et une lecture Outlook, oui ou non
// Lancé par .github/workflows/compta-acces.yml. Journal PUBLIC : seulement les mots ci-dessous, jamais un code, une adresse ni un message.
import { pathToFileURL } from 'node:url';
import { adresse } from '../../api/_adresse.js';

/** Mots que le serveur peut rendre ; tout autre texte est remplacé par « reponse-inconnue ». */
export const MOTS = Object.freeze(['pas-branche', 'reglage-illisible', 'reglage-refuse', 'cle-absente', 'compte-inconnu', 'demande-inconnue', 'microsoft-muet', 'base-muette', 'base-refuse', 'code-pret', 'attente', 'acces-accepte',
  'refuse', 'expire', 'accord-administrateur', 'autre-compte', 'droits-en-trop', 'droits-manquants', 'sans-jeton-durable', 'remplace', 'code-a-refaire', 'jamais-connecte', 'a-refaire', 'essai-reussi', 'lecture-refusee']);
const ecrire = (/** @type {string} */ l) => console.log(l);
const QUINZE_MIN = 15 * 60e3;

/** Un appel, avec un laissez-passer GitHub neuf ; 90 s, plus que la fin de connexion du serveur (75 s). @param {any} corps @returns {Promise<{ statut: number, corps: any }>} */
export async function appelReel(corps) {
  const j = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=mon-qg`, { headers: { Authorization: `bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` }, signal: AbortSignal.timeout(30e3) });
  const laissez = (await j.json()).value;
  if (typeof laissez !== 'string') throw new Error('laissez-passer absent'); // panne de GitHub : redemandé
  const r = await fetch(`${adresse()}/api/compta?op=lecturecode`, { method: 'POST', headers: { Authorization: `Bearer ${laissez}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(90e3) });
  return { statut: r.status, corps: await r.json().catch(() => null) };
}

/** @param {string} mode @param {{ appel?: (c: any) => Promise<{ statut: number, corps: any }>, log?: (l: string) => void, pause?: (ms: number) => Promise<any>, heure?: () => number }} [o] @returns {Promise<number>} code de sortie */
export async function passage(mode, { appel = appelReel, log = ecrire, pause = (ms) => new Promise((ok) => setTimeout(ok, ms)), heure = Date.now } = {}) {
  const refus = (/** @type {string} */ mot) => { log(`refus : ${mot}`); return 1; };
  if (!['connecter', 'essayer'].includes(mode)) return refus('demande-inconnue');
  const fin = heure() + QUINZE_MIN;
  /** réponse lisible du secours ; endormi, relancé ou muet = redemandé jusqu'à la fin @param {any} c @returns {Promise<any>} */
  const demander = async (c) => {
    for (let refuses = 0; ;) {
      let r; try { r = await appel(c); } catch { r = { statut: 0, corps: null }; }
      if (r.statut === 400) return { ok: false, etat: null, mot: 'secours-pas-a-jour' }; // op inconnue de l'ancienne version
      // 401 : aussi quand le secours, à peine relancé, n'a pas pu relire les clés publiques de GitHub ; redemandé cinq fois
      if (r.statut === 403 || (r.statut === 401 && ++refuses > 5)) return { ok: false, etat: null, mot: 'robot-refuse' };
      const e = r.statut === 200 && r.corps ? r.corps.etat : undefined;
      if (e !== undefined && e !== 'base-muette') return MOTS.includes(e) ? { ...r.corps, mot: e } : { ok: false, etat: null, mot: 'reponse-inconnue' };
      if (heure() + 10e3 >= fin) return { ok: false, etat: null, mot: e || 'secours-muet' };
      await pause(10e3);
    }
  };
  if (mode === 'connecter') {
    const d = await demander({ mode: 'demander' });
    if (d.etat !== 'code-pret') return refus(d.mot);
    log('code pret, a lire dans la base');
    let attente = Math.min(30, Math.max(5, Number(d.attendre) || 5)) * 1000;
    for (;;) {
      if (heure() + attente >= fin) return refus('temps-depasse');
      await pause(attente);
      const r = await demander({ mode: 'finir', id: d.id });
      if (r.etat === 'acces-accepte') break;
      if (r.etat !== 'attente') return refus(r.mot);
      if (r.ralentir) attente += 5000;
    }
    log('acces accepte');
  }
  const e = await demander({ mode: 'essayer' });
  if (typeof e.fichiers === 'boolean') log(`fichiers ${e.fichiers ? 'oui' : 'non'}, mails ${e.mails ? 'oui' : 'non'}`);
  return e.etat === 'essai-reussi' ? 0 : refus(e.mot);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = (process.argv.find((a) => a.startsWith('--mode=')) || '').slice(7);
  process.exitCode = await passage(mode).catch(() => { ecrire('refus : reponse-inconnue'); return 1; });
}
