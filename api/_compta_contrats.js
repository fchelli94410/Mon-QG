// Lot A26d (22/12/2026) : contrats de loyer des règles de classement liées à un contrat (config/classement.json › regles[].contrat
// = { entite, entree } de config/classement-entites.json). Lit le jeu actif « documents-<entité>-<entrée> » et les faits déjà
// rangés du document (jamais une 2e lecture du PDF). Lien absent, entrée inconnue, base absente : contrat non prouvé, avec la raison.
import { createRequire } from 'node:module';
import { nomJeuDocuments } from './_compta_faits_documents.js';
import { lectureConventionLoyer, VERSION_CONVENTION_LOYER } from '../compta/faits/convention-loyer.js';
import { lectureAttestationLoyer, VERSION_ATTESTATION_LOYER } from '../compta/faits/attestation-loyer.js';
import { contratDuJeu } from '../compta/preuves/contrat-loyer.js';

const req = createRequire(import.meta.url);
// lot A26h : attestation annuelle de loyer (nature « attestation », dates des débits attestés)
const LECTEURS = { 'convention-loyer': { version: VERSION_CONVENTION_LOYER, lecture: lectureConventionLoyer },
  'attestation-loyer': { version: VERSION_ATTESTATION_LOYER, lecture: lectureAttestationLoyer } };

/**
 * @param {number} an @param {any} faits base des faits (api/_faits.js) ou null
 * @param {any[]} [regles] @param {Record<string, any>} [entites]
 * @returns {Promise<Record<string, any>>} règle → { ok, contrat } | { ok: false, raison }
 */
export async function contratsDesRegles(an, faits, regles = req('../config/classement.json').regles, entites = req('../config/classement-entites.json').entites) {
  /** @type {Record<string, any>} */ const out = {};
  for (const r of regles || []) {
    if (!r || !r.contrat) continue;
    const { entite, entree } = r.contrat;
    const cfg = entite && entree && entites && entites[entite] ? (entites[entite].documents || []).find((/** @type {any} */ d) => d.id === entree) : null;
    const L = cfg ? /** @type {any} */ (LECTEURS)[cfg.lecteur] : null;
    if (!cfg || !L) { out[r.id] = { ok: false, raison: 'entrée de contrat inconnue dans la config' }; continue; }
    if (!faits) { out[r.id] = { ok: false, raison: 'base des faits absente' }; continue; }
    try {
      const actif = await faits.jeuActif(nomJeuDocuments(entite, entree), an), jeu = actif ? actif.valeur : null;
      /** @type {Map<string, any>} */ const lus = new Map();
      for (const x of (jeu && Array.isArray(jeu.docs) ? jeu.docs : []).filter((/** @type {any} */ y) => Array.isArray(y.a_prouver) && !y.a_prouver.length && y.couvre === true)) {
        const doc = (await faits.lire([x.doc])).get(x.doc);
        const fs = (await faits.faitsDuDoc(cfg.lecteur, x.doc)).filter(([, v]) => v.texte_sha === x.texte_sha);
        lus.set(x.doc, { lecture: fs.length ? L.lecture(fs) : null, origine: doc ? doc.origine || null : null });
      }
      out[r.id] = contratDuJeu(jeu, L.version, cfg, lus);
    } catch (e) { out[r.id] = { ok: false, raison: `base des faits illisible (${String(/** @type {any} */ (e).message || e).slice(0, 80)})` }; }
  }
  return out;
}
