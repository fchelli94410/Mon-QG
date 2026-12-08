// Refonte agenda — REL10 : les « documents attendus » d'un dossier (liste ☐ / ☑ de la fiche, outil maj_dossier) deviennent UNE
// attente par dossier, avec un élément par document (G47 : un seul mécanisme de « reçu », les éléments de l'attente).
// Sources : cahier des charges REL10 ; spec technique § 2.1 (« même script, une attente par dossier avec un élément par
// document ») ; plan de tests § 4 REL10 (« 0 document attendu hors attente »). Test : tests/migration-elements.test.js.
//
// Règles : seulement des ajouts (fusionner, ecrire2.js) : un document coché sur la fiche coche son élément ; un élément réglé ne
// redevient jamais ouvert ; rien n'est retiré ni supprimé. Relancer sans dégât : l'attente est retrouvée par sa source
// (« docs:<id du dossier> ») ; une attente fermée n'est jamais rouverte : un document encore attendu qu'elle ne couvre pas
// ouvre une nouvelle attente (« docs:<id>:<jour> »). Un dossier dont tous les documents sont déjà reçus n'en crée aucune.
// NON COUVERT : un document retiré de la fiche (retirer_documents) reste un élément de l'attente (jamais rien retiré seul).
import { fusionner } from './ecrire2.js';
import { jourParis, joursOuvres } from './dates.js';

export const SOURCE = 'docs:';
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const motsDe = (s) => [...new Set(sansAcc(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3))];
const court = (s, n = 60) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };

/** Documents de la fiche → éléments d'attente (pure). Reçu = coché, avec le nom du fichier en preuve. */
export function elementsDesDocuments(documents) {
  return (documents || []).filter((d) => d && String(d.libelle || '').trim()).map((d) => ({
    libelle: court(d.libelle, 90),
    mots: (d.mots && d.mots.length ? d.mots : motsDe(d.libelle)).map(String),
    type: 'document',
    etat: d.recu ? 'coche' : 'ouvert',
    preuve: d.recu ? `Reçu${d.quand ? ' le ' + d.quand : ''}${d.fichier ? ' : ' + court(d.fichier, 90) : ''}` : null,
    le: d.recu ? (d.quand || null) : null
  }));
}

/** Documents encore attendus qu'aucune attente ouverte ne couvre (pure) : 0 après le passage. */
export function documentsHorsAttente(documents, attentes) {
  const couverts = new Set((attentes || []).filter((r) => r.statut === 'ouverte').flatMap((r) => (r.elements || []).map((e) => sansAcc(e.libelle))));
  return (documents || []).filter((d) => !d.recu && String(d.libelle || '').trim() && !couverts.has(sansAcc(court(d.libelle, 90))));
}

/**
 * Une attente par dossier : créée, ou complétée. dossier = { id, titre, contact, fiche: { documents } } (versDossier, _dossiers.js).
 * decale : jours ouvrés ajoutés aux 5 de REL5, pour étaler les relances d'une même nuit (relecture du 08/12).
 * @param {{ base: any, creerRelance: Function }} k @param {any} dossier @param {{ aujourdhui?: string, decale?: number }} [o]
 */
export async function attenteDuDossier(k, dossier, { aujourdhui = jourParis(), decale = 0 } = {}) {
  const { base } = k;
  const docs = ((dossier && dossier.fiche) || {}).documents || [];
  const voulus = elementsDesDocuments(docs);
  if (!dossier || !dossier.id || !voulus.length) return { action: 'rien' };
  const siennes = (await base.lire('qg_relances', { dossier_id: dossier.id })).filter((r) => String(r.source_id || '').startsWith(SOURCE + dossier.id));
  const ouverte = siennes.find((r) => r.statut === 'ouverte');
  if (ouverte) {
    const elements = fusionner(ouverte.elements, voulus);
    if (JSON.stringify(elements) === JSON.stringify(ouverte.elements || [])) return { action: 'rien', relance: ouverte };
    const apres = await base.modifier('qg_relances', ouverte.id, { elements }, ouverte.version);
    return { action: 'completee', relance: apres };
  }
  const reste = documentsHorsAttente(docs, []);
  const dejaFermes = new Set(siennes.flatMap((r) => (r.elements || []).map((e) => sansAcc(e.libelle))));
  const neufs = reste.filter((d) => !dejaFermes.has(sansAcc(court(d.libelle, 90))));
  if (!neufs.length) return { action: 'rien' };
  const source_id = siennes.length ? `${SOURCE}${dossier.id}:${aujourdhui}` : SOURCE + dossier.id;
  const r = await k.creerRelance({ objet: `Documents pour « ${court(dossier.titre, 70)} »`, contact: dossier.contact || null, dossier_id: dossier.id,
    source_id, source: 'dossier', forcer: true, prochaine: joursOuvres(aujourdhui, 5 + decale) || undefined });
  if (!r.relance) return { action: 'rien' };
  const frais = await base.un('qg_relances', 'id', r.relance.id);
  const elements = siennes.length ? elementsDesDocuments(neufs) : voulus;
  const apres = await base.modifier('qg_relances', frais.id, { elements }, frais.version);
  return { action: r.action === 'cree' ? 'creee' : 'rien', relance: apres };
}

/**
 * Passage de nuit (et migration, même fonction) : chaque dossier ouvert qui a des documents attendus.
 * @param {{ base: any, creerRelance: Function }} k @param {{ lister?: () => Promise<any[]>, max?: number }} [o]
 */
export async function attentesDesDossiers(k, { lister, max = 40 } = {}) {
  const lire = lister || (async () => (await import('../_dossiers.js')).dossiersOuverts());
  const avec = (await lire()).filter((d) => ((d.fiche || {}).documents || []).length);
  const bilan = { dossiers: avec.length, creees: 0, completees: 0, restants: Math.max(0, avec.length - max) };
  for (const d of avec.slice(0, max)) {
    const r = await attenteDuDossier(k, d, { decale: bilan.creees % 5 }).catch((e) => { console.warn('documents du dossier', e.message); return { action: 'erreur' }; });
    if (r.action === 'creee') bilan.creees++;
    if (r.action === 'completee') bilan.completees++;
  }
  return bilan;
}
