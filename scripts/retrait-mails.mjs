#!/usr/bin/env node
// Retrait du texte des vieux mails dans la VRAIE base (lot mails-texte-1, 23/12/2026), par Mon QG (api/_mails_retrait.js).
// Ordre, dans le même passage du robot de sauvegarde lancé à la main : copie complète envoyée chiffrée → essai sur la base jetable
// (scripts/essai-allegement.mjs) → compte à blanc dans la vraie base, égal à l'essai à 1 % près → retrait, page par page, chaque mail relu
// dans Outlook → nouveau compte à blanc. Le moindre doute arrête ; un arrêt en route ne casse rien, le passage se relance.
// EFFACER=true (lot mails-vieux-1) : ensuite, effacement des vieilles copies sans dossier (scripts/effacer-mails.mjs).
// Usage : ENVOI=success node scripts/retrait-mails.mjs <dossier de la copie en clair> ; --citations : essaie seulement de lire les mails cités. Journal public : des nombres seulement.
import { execFile } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { essai } from './essai-allegement.mjs';
import { effacement, lireCitations, raisonArret } from './effacer-mails.mjs';

const ICI = fileURLToPath(new URL('..', import.meta.url));
const mo = (/** @type {number} */ n) => (n / 1e6).toFixed(1) + ' Mo';

/** @param {string} etape @param {any} corps @returns {Promise<any>} */
const monQg = (etape, corps) => new Promise((ok, rate) => {
  const d = mkdtempSync(join(tmpdir(), 'qg-retrait-')), f = join(d, 'corps.json');
  writeFileSync(f, JSON.stringify(corps));
  execFile('bash', ['scripts/lire-qg.sh', '--delai', '120', '--budget', '600', '--exiger-ok', '--poste', f, '--chemin', `/api/home?op=garde&quoi=mails-retrait&etape=${etape}`], { cwd: ICI, encoding: 'utf8', maxBuffer: 2 ** 24 }, (e, sortie, err) => {
    rmSync(d, { recursive: true, force: true });
    if (err) console.error(err.trim()); // phrases fixes de lire-qg.sh, faites pour le journal public
    const arret = e ? raisonArret(sortie) : null; // phrase d'une liste fermée, jamais le reste de la réponse
    if (e) return rate(Object.assign(new Error(`Mon QG : « ${etape} » ${arret ? 'arrêtée, ' + arret : 'sans réponse valable'}`), { arret }));
    try { ok(JSON.parse(sortie)); } catch { rate(new Error(`Mon QG : « ${etape} » illisible`)); }
  });
});
const nombres = (/** @type {any} */ r, /** @type {string[]} */ champs) => { if (!r || !champs.every((k) => Number.isInteger(r[k]))) throw new Error('réponse sans nombres'); return r; };

/** Compte à blanc dans la vraie base, chaque identifiant une seule fois. @param {string[]} ids @param {string} debut @param {typeof monQg} demander */
export async function compter(ids, debut, demander) {
  const n = { trouves: 0, gardes: 0, retires: 0, caracteres: 0, base: 0 }, l = [...new Set(ids)];
  for (let i = 0; i < l.length; i += 1000) {
    const r = nombres(await demander('compter', { debut, ids: l.slice(i, i + 1000) }), Object.keys(n));
    n.trouves += r.trouves; n.gardes += r.gardes; n.retires += r.retires; n.caracteres += r.caracteres; n.base = r.base;
  }
  return n;
}
/** @param {{ presents: string[], fait: Record<string, number> }} e ce que l'essai a fait @param {string} debut */
export async function retrait(e, debut, { demander = monQg, dire = (/** @type {string} */ t) => console.log(t), pause = 1000 } = {}) {
  const avant = await compter(e.presents, debut, demander);
  dire(`vraie base, compte à blanc : ${avant.trouves} vieux mails trouvés, ${avant.retires} textes à retirer (essai : ${e.fait.retires}), ${avant.gardes} envoyés gardés (essai : ${e.fait.gardes}), base ${mo(avant.base)}`);
  if (!(e.fait.trouves > 0) || ['trouves', 'retires', 'gardes'].some((k) => Math.abs(/** @type {any} */ (avant)[k] - e.fait[k]) > (k === 'retires' ? Math.max(20, e.fait.retires * 0.01) : e.fait.trouves * 0.01))) throw new Error('la vraie base diffère de l’essai de plus de 1 % : rien n’est retiré');
  const n = { pages: 0, lus: 0, envoyes: 0, gardes: 0, retires: 0, caracteres: 0 };
  if (!avant.retires) { dire('vraie base : plus aucun texte à retirer, rien à faire'); return { avant, n, apres: avant }; }
  let suite = '';
  try {
    do {
      if (n.pages >= 2000) throw new Error('Outlook : trop de pages');
      const r = nombres(await demander('retirer', { debut, suite }), ['lus', 'envoyes', 'gardes', 'retires', 'caracteres', 'base']);
      n.pages++; n.lus += r.lus; n.envoyes += r.envoyes; n.gardes += r.gardes; n.retires += r.retires; n.caracteres += r.caracteres;
      if (n.pages % 20 === 0) dire(`page ${n.pages} : ${n.retires} textes retirés, base ${mo(r.base)}`);
      suite = r.suite || '';
      if (suite && pause) await new Promise((ok) => setTimeout(ok, pause));
    } while (suite);
  } finally { dire(`retrait dans la vraie base : ${n.retires} textes, ${n.caracteres} caractères ; ${n.lus} mails lus dans Outlook (${n.pages} pages), ${n.envoyes} dans un dossier ordinaire`); }
  const apres = await compter(e.presents, debut, demander);
  dire(`vraie base, nouveau compte à blanc : ${apres.trouves} vieux mails, ${apres.retires} textes encore à retirer, ${apres.gardes} envoyés gardés, base ${mo(apres.base)} (place rendue seulement après réécriture de la table)`);
  dire(`textes retirés de la vraie base, d’après les deux comptes : ${avant.retires - apres.retires}`);
  if (apres.trouves !== avant.trouves) dire(`attention : ${avant.trouves - apres.trouves} vieux mails de différence pendant le passage`);
  if (apres.retires > Math.max(20, avant.retires * 0.01)) throw new Error('retrait incomplet : relancer le passage');
  return { avant, n, apres };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error('usage : retrait-mails.mjs <dossier de la copie>'); process.exit(2); }
  const debut = Date.now();
  (async () => {
    if (process.argv[2] === '--citations') return void await lireCitations(new Date(debut).toISOString(), monQg, (x) => console.log('avant la copie, ' + x), Number(process.env.LIRE_PAUSE || 60) * 1000); // essai de lecture : rien n'est gardé
    if (process.env.ENVOI !== 'success') throw new Error('copie complète pas envoyée : rien n’est retiré');
    const t = new Date(debut).toISOString(), dire = (/** @type {string} */ x) => console.log(x);
    const citations = process.env.EFFACER === 'true' ? await lireCitations(t, monQg, dire) : null;
    const e = await essai(process.argv[2], { maintenant: debut, citations });
    await retrait(e, t);
    if (citations) await effacement(e, t, citations, { demander: monQg, dire });
  })().catch((e) => { console.error('RETRAIT ARRÊTÉ : ' + (e && e.message)); process.exit(1); });
}
