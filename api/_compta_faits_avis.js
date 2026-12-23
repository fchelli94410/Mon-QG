// Action 39 (21/12/2026, feuille de route refaire-zero, section D) : avis d'impôt sur le revenu de l'exercice rangé en faits
// (compta/faits/avis.js) par api/_faits.js, sur demande du robot « Journal de banque » (POST /api/compta?op=avisfaits&an=AAAA,
// compta/preuves/avis.mjs). Le serveur n'a pas pdftotext : même échange en deux temps que les relevés.
// Action 41a : même échange pour la déclaration déposée de l'exercice (&sorte=declaration, compta/faits/declaration.js) :
// chaque « sorte » de papier fiscal a ses réglages (config/perso.json papiersFiscaux.<sorte>), son lecteur et son jeu.
//   corps {} : le serveur cherche l'avis de l'exercice (config/perso.json › papiersFiscaux.avis : dossier + motif du nom) ;
//     déjà rangé et jeu actif identique → rien lu, rien écrit ; sinon réponse { aLire: [{ id, nom, empreinte, pdf }] } (base64) ;
//   corps { avis: [{ id, empreinte, texte }] } : le serveur re-télécharge chaque PDF, refait son empreinte (différente = rien
//     écrit), range doc + faits, puis refait le jeu « avis » (et sa fin si le jeu a changé).
// Lu une fois : un avis déjà rangé n'est ni relu ni réécrit. Avis introuvable = « à prouver » dans le jeu.
// Réponses en comptes seulement (journal public du robot) : aucun montant, aucun nom de fichier.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { poser, garder } from './_prive.js';
import { LIASSES_BRUT } from './_brut.js';
import { creerFaits, stockageQgEtat, cleDoc } from './_faits.js';
import { faitsAvis, jeuAvis, VERSION_AVIS } from '../compta/faits/avis.js';
import { faitsDeclaration, jeuDeclaration, VERSION_DECLARATION } from '../compta/faits/declaration.js';
import { faitsIfu, jeuIfu, VERSION_IFU } from '../compta/faits/ifu.js';
import { faits2044, jeu2044, VERSION_2044 } from '../compta/faits/f2044.js';
import { faits2031, jeu2031, VERSION_2031, MODELES_2031 } from '../compta/faits/f2031.js';
import { dossierExiste, enfants } from './_compta_journal.js';

const req = createRequire(import.meta.url);
export const MAX_TEXTE = 200000; // avis : quelques dizaines de Ko ; au-delà, refusé (jamais coupé)
const SHA = /^[0-9a-f]{64}$/;
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';

/** sortes de papiers fiscaux : lecteur (faits), jeu, version, ancienne saisie de config/perso.json annee<AAAA> (comparaison) */
const SORTES = /** @type {Record<string, { faits: (f: any) => { doc: [string, any], faits: [string, any][] }, jeu: (an: number, e: any, m: Date) => { jeu: [string, any], fin: [string, any] }, version: string, ancienne: (a: any) => any }>} */ ({
  avis: { faits: faitsAvis, jeu: jeuAvis, version: VERSION_AVIS, ancienne: (a) => a.avis || null },
  declaration: { faits: faitsDeclaration, jeu: jeuDeclaration, version: VERSION_DECLARATION, ancienne: (a) => (a.cases2042 && a.cases2042.cases) || null },
  // action 41b : IFU de chaque banque, jugés contre la déclaration déposée (jeu « declaration » : informations de l'administration)
  ifu: { faits: faitsIfu, jeu: jeuIfu, version: VERSION_IFU, ancienne: () => null },
  // action 41c2 : 2044 déposée (revenus fonciers), report de la ligne 420 en 4BA jugé dans le jeu « cases41 »
  f2044: { faits: faits2044, jeu: jeu2044, version: VERSION_2044, ancienne: () => null },
  // lot A-5c (action 62) : 2031 déposée, trois pages de la plaquette jugée (config/liasses-deposees.json, une seule source du fichier)
  f2031: { faits: faits2031, jeu: jeu2031, version: VERSION_2031, ancienne: () => null }
});

/** réglages : dossier et motif du papier de l'exercice, ancienne saisie (comparaison seulement), champs exigés, cases connues */
export function reglagesAvis(an, perso = garder('perso.json', poser('perso.json', req('../config/perso.json'))), sorte = 'avis', liasses = LIASSES_BRUT) {
  const p = perso.papiersFiscaux && perso.papiersFiscaux[sorte];
  if (!p || !perso.papiersFiscaux.racine || !Object.hasOwn(SORTES, sorte)) return null;
  if (p.liasse_deposee) {
    const f = (liasses[String(p.liasse_deposee)] || {})[String(an)], i = f && f.fichier ? String(f.fichier).lastIndexOf('/') : -1;
    if (i < 1) return null;
    return { dossier: f.fichier.slice(0, i), motif: new RegExp(`^${f.fichier.slice(i + 1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), ancienne: null, attendus: [], connues: [], lecteur: () => null };
  }
  const motif = new RegExp(String(p.motif).replaceAll('{an1}', String(an + 1)).replaceAll('{an}', String(an)));
  const a = perso[`annee${an}`];
  const connues = p.actions ? Object.entries(p.actions).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => v) : [];
  // action 41b : lecteur de chaque fichier par motif de nom (liste fermée de l'exercice) ; fichier sans lecteur = à prouver
  const lecteurs = ((p.lecteurs && p.lecteurs[String(an)]) || []).map((/** @type {{ motif: string, lecteur: string }} */ x) => ({ motif: new RegExp(x.motif), lecteur: x.lecteur }));
  const lecteur = (/** @type {string} */ nom) => { const l = lecteurs.find((/** @type {{ motif: RegExp }} */ x) => x.motif.test(nom)); return l ? l.lecteur : null; };
  const dossier = String(p.dossier).replaceAll('{an1}', String(an + 1)).replaceAll('{an}', String(an));
  return { dossier: `${perso.papiersFiscaux.racine}/${dossier}`, motif, ancienne: (a && SORTES[sorte].ancienne(a)) || null, attendus: (p.attendus && p.attendus[String(an)]) || [], connues, lecteur };
}

/** télécharge un fichier par son id OneDrive, seulement s'il est dans le dossier de l'avis et suit son motif */
export async function telechargerAvis(/** @type {string} */ at, /** @type {string} */ id, /** @type {{ dossier: string, motif: RegExp }} */ r) {
  const m = await fetch(`${GRAPH}/items/${encodeURIComponent(id)}?$select=name,parentReference`, { headers: { Authorization: `Bearer ${at}` } });
  if (!m.ok) throw new Error(`OneDrive ${m.status} (avis)`);
  const meta = await m.json();
  const parent = decodeURIComponent(String((meta.parentReference && meta.parentReference.path) || '')).replace(/^\/drive\/root:\/?/, '');
  if (parent !== r.dossier || !r.motif.test(meta.name)) throw new Error('fichier hors du dossier des papiers fiscaux');
  const c = await fetch(`${GRAPH}/items/${encodeURIComponent(id)}/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (!c.ok) throw new Error(`OneDrive ${c.status} (contenu de l'avis)`);
  const octets = Buffer.from(await c.arrayBuffer());
  return { nom: meta.name, octets, empreinte: crypto.createHash('sha256').update(octets).digest('hex') };
}

/** octets de PDF au plus par réponse (le base64 ajoute un tiers : reste sous 4 Mo) */
const MAX_ENVOI = 2_500_000;

/**
 * @param {string} at @param {number} an @param {{ avis?: { id: string, empreinte: string, texte: string, origine?: string }[] }} corps
 * @param {{ faits?: ReturnType<typeof creerFaits>, reglages?: { dossier: string, motif: RegExp, ancienne: any, attendus?: string[], connues?: string[], lecteur?: (nom: string) => string | null } | null, lister?: (at: string, dossier: string) => Promise<{ nom: string, id: string, modifie?: string }[]>,
 *   telecharger?: typeof telechargerAvis, maintenant?: Date, sorte?: string, banque?: (an: number) => Promise<any[]>, existe?: typeof dossierExiste }} [d]
 */
export async function rangerAvis(at, an, corps = {}, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  // action 41c : statut des cases de l'action 41 (aucun document : jeux rangés + journal de banque)
  if (d.sorte === 'cases41') return (await import('./_compta_faits_cases41.js')).jugerCases41(an, /** @type {any} */ (d));
  // lot A-5c (actions 60 et 61) : déficits et statut du loueur (aucun document : jeux rangés + case 218 de la liasse)
  if (d.sorte === 'statutbic') return (await import('./_compta_faits_statut.js')).jugerStatut(an, /** @type {any} */ (d));
  // action 40 (lot e40-1) : statut des cases de l'action 40 (jeux « declaration » et « statutbic » ; lot e40-2 : + relevés DAC7, jeton OneDrive)
  if (d.sorte === 'cases40') return (await import('./_compta_faits_cases40.js')).jugerCases40(an, /** @type {any} */ ({ ...d, at }));
  const sorte = d.sorte || 'avis', S = Object.hasOwn(SORTES, sorte) ? SORTES[sorte] : null;
  if (!S) return { ok: false, erreur: 'sorte de papier fiscal inconnue' };
  // 2031 : liasse pas encore déclarée ou imprimé de l'exercice pas encore réglé = rien rangé (une page rangée illisible ne serait plus relue)
  if (sorte === 'f2031' && !MODELES_2031[String(an)]) return { ok: true, absent: true, raison: 'imprimé 2031 de cet exercice pas encore réglé (config/liasse-2031.json)' };
  const r = d.reglages === undefined ? reglagesAvis(an, undefined, sorte) : d.reglages;
  if (!r) return { ok: false, erreur: `réglages papiersFiscaux.${sorte} absents (config/perso.json)` };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const tele = d.telecharger || telechargerAvis;
  // le serveur dit quel fichier est l'avis de l'exercice, jamais le robot
  const trouves = (await (d.lister || enfants)(at, r.dossier)).filter((x) => r.motif.test(x.nom)).sort((a, b) => a.nom.localeCompare(b.nom));
  // lot annee-en-cours-1 : zéro avis (ou déclaration) se dit « absent » seulement si le dossier existe et si rien n'a jamais été rangé ;
  // le jeu qui a un document n'est pas remplacé par un jeu vide (sinon le 2e passage ne verrait plus la perte)
  if (!trouves.length && (sorte === 'avis' || sorte === 'declaration')) {
    if (!(await (d.existe || (d.lister ? async () => true : dossierExiste))(at, r.dossier))) return { ok: false, erreur: 'dossier des papiers fiscaux introuvable' };
    const rang = await faits.jeuActif(sorte, an);
    if (rang && rang.valeur && Array.isArray(rang.valeur.docs) && rang.valeur.docs.length) return { ok: false, erreur: 'papier déjà rangé, introuvable dans son dossier' };
  }
  const envoyes = Array.isArray(corps.avis) ? corps.avis : [];
  for (const e of envoyes) if (!e || !trouves.some((x) => x.id === e.id) || !SHA.test(String(e.empreinte)) || typeof e.texte !== 'string') return { ok: false, erreur: 'avis illisible dans l\'envoi (id hors du dossier, empreinte ou texte) : rien écrit' };
  for (const e of envoyes) if (e.texte.length > MAX_TEXTE) return { ok: false, erreur: 'texte de l\'avis trop long : rien écrit' };
  // empreinte de chaque avis trouvé (téléchargé ici : un seul fichier par exercice d'ordinaire)
  const pdfs = await Promise.all(trouves.map((x) => tele(at, x.id, r)));
  const cle = (/** @type {string} */ s) => cleDoc(s, S.version);
  const [existants, actif] = await Promise.all([faits.lire(pdfs.map((p) => cle(p.empreinte))), faits.jeuActif(sorte, an)]);
  const aLire = trouves.map((x, i) => ({ ...x, empreinte: pdfs[i].empreinte, octets: pdfs[i].octets })).filter((x) => !existants.has(cle(x.empreinte)));
  /** @type {Map<string, { doc: [string, any], faits: [string, any][] }>} */ const nouveaux = new Map();
  for (const x of aLire) {
    const e = envoyes.find((y) => y.id === x.id);
    if (!e) continue;
    if (e.empreinte !== x.empreinte) return { ok: false, erreur: 'empreinte envoyée différente du PDF re-téléchargé : rien écrit' };
    const f = S.faits({ texte: e.texte, octetsSha: x.empreinte, nom: x.nom, id: x.id, modifie: x.modifie || null, lecteur: r.lecteur ? r.lecteur(x.nom) : null, an, origine: e.origine === 'ocr' ? 'ocr' : 'texte' });
    nouveaux.set(x.empreinte, { doc: f.doc, faits: f.faits });
  }
  const reste = aLire.filter((x) => !nouveaux.has(x.empreinte));
  if (reste.length) {
    let ecrites = 0;
    if (nouveaux.size) ecrites = (await faits.ajouter([...nouveaux.values()].flatMap((x) => [x.doc, ...x.faits]))).ecrites;
    // relecture 41b (MOYEN) : réponse bornée (limite de taille des réponses de l'hébergeur) ; le robot redemande le reste
    let taille = 0;
    const lot = reste.filter((x, i) => (taille += x.octets.length) <= MAX_ENVOI || i === 0);
    return { ok: true, deja: false, avis: trouves.length, lus: nouveaux.size, ecrites, aLire: lot.map((x) => ({ id: x.id, nom: x.nom, empreinte: x.empreinte, pdf: x.octets.toString('base64') })), ms: Date.now() - t0 };
  }
  const docs = [];
  for (const [i, x] of trouves.entries()) {
    const s = pdfs[i].empreinte, n = nouveaux.get(s);
    const dv = n ? n.doc[1] : existants.get(cle(s));
    const l = n ? n.faits : (await faits.faitsDuDoc(sorte, cle(s))).filter(([, y]) => y.texte_sha === dv.texte_sha);
    docs.push({ doc: cle(s), id: x.id, nom: x.nom, modifie: x.modifie || null, texte_sha: dv.texte_sha || null, faits: l });
  }
  const manquant = trouves.length ? null : `${sorte} de l'exercice introuvable dans son dossier (documents rangés)`;
  // action 41b : le juge des IFU est la déclaration déposée déjà rangée (lecture de son jeu actif)
  const decl = sorte === 'ifu' ? await faits.jeuActif('declaration', an) : null;
  const juge = decl && decl.valeur && decl.valeur.lecture ? decl.valeur.lecture : null;
  const { jeu, fin } = S.jeu(an, { docs, ancienne: r.ancienne, manquant, attendus: r.attendus || [], connues: r.connues || [], juge }, d.maintenant || new Date());
  const v = actif && actif.valeur;
  if (!nouveaux.size && v && actif.cle === jeu[0]) return { ok: true, deja: true, avis: trouves.length, champsLus: v.compteurs.champs_lus, attendus: v.compteurs.attendus, attendusLus: v.compteurs.attendus_lus, controlesJustes: v.compteurs.controles_justes, controlesFaux: v.compteurs.controles_faux, ecartsAncienne: v.compteurs.ecarts_ancienne, aProuver: v.a_prouver.length, complet: v.complet, ecrites: 0, ms: Date.now() - t0 };
  const paires = [...[...nouveaux.values()].flatMap((x) => [x.doc, ...x.faits]), ...(actif && actif.cle === jeu[0] ? [jeu] : [jeu, fin])];
  const ecrites = (await faits.ajouter(paires)).ecrites;
  const c = jeu[1].compteurs;
  return { ok: true, deja: false, avis: trouves.length, lus: nouveaux.size, champsLus: c.champs_lus, attendus: c.attendus, attendusLus: c.attendus_lus, controlesJustes: c.controles_justes, controlesFaux: c.controles_faux, ecartsAncienne: c.ecarts_ancienne, aProuver: c.a_prouver, complet: jeu[1].complet, ecrites, ms: Date.now() - t0 };
}
