// Étape 3 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md, règles 6, 11) : pièces des intermédiaires (plateformes,
// gérants, conciergeries) et lignes du journal de banque, servies au robot « Comptes intermédiaires »
// (compta/preuves/intermediaires.mjs). Le serveur ne lit rien lui-même : il liste, télécharge (avec contrôle du chemin et du
// motif de config/intermediaires.json) et rend les lignes déjà chargées par le robot « Journal de banque ». Lecture seule.
// Erreurs sans montant ni nom de fichier (journal public des robots).

import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { enfants, introuvables, lireDossier, rest, SUIVIS, comptesDe } from './_compta_journal.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { lienFichier, urlFiche } from './_onedrive_lien.js';
import { estCopieArchive } from './_archive_nom.js'; // lot 74a-archive : une copie de sécurité n'est jamais un document
import { candidat, reglesPapier } from '../compta/preuves/papier.js';

const req = createRequire(import.meta.url);
/** @type {{ racine: string, fec: { dossier: string, motif: string, archives?: { dossier: string, motif: string, source: string }[] }, sources: { id: string, dossier?: string, motif?: string, export?: boolean }[] }} */
export const INTERMEDIAIRES = req('../config/intermediaires.json');
/** SIREN de l'activité LMNP (config/plan-comptable-lmnp.json › siren ; null = non écrit) : FEC des archives (lot A-5a-6, G1) */
export const SIREN_LMNP = req('../config/plan-comptable-lmnp.json').siren ?? null;
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';

/** dossier d'année d'une source : <racine>/LMNP<aa>/<dossier> */
export const dossierAnnee = (/** @type {string} */ dossier, /** @type {number} */ an) => `${INTERMEDIAIRES.racine}/LMNP${String(an).slice(-2)}/${dossier}`;

/**
 * Pièces de chaque source rangée dans OneDrive, dossiers de l'année et de l'année précédente (rapprochement d'un paiement de
 * janvier). Source « export » : un seul fichier, le plus récent des dossiers de l'année et de l'année suivante.
 * introuvables : dossiers que OneDrive ne trouve pas (lot C3-2-a0).
 * Lot papiers-gerants-2026-1 : source triée par ce qui est imprimé (config/papiers-annee.json) = tous les noms à ouvrir, dossier de
 * l'année suivante compris (absent permis) ; un dossier garde les motifs de son année. anRegle : exercice qui demande la liste.
 * @param {string} at jeton OneDrive @param {number} an @param {number} [anRegle]
 */
export async function listerPieces(at, an, anRegle = an) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const sources = [];
  for (const s of INTERMEDIAIRES.sources) {
    if (!s.dossier || !s.motif) continue;
    const re = new RegExp(s.motif);
    const garder = (/** @type {{nom:string,id:string}[]} */ l) => l.filter((x) => re.test(x.nom)).sort((x, y) => x.nom.localeCompare(y.nom));
    if (s.export) {
      // export cumulé (toutes dates) : le plus récent des dossiers de l'année et de l'année suivante, un seul fichier
      const [annee, suivante] = await Promise.all([lireDossier(at, dossierAnnee(s.dossier, an)), lireDossier(at, dossierAnnee(s.dossier, an + 1))]);
      const tous = garder([...annee.fichiers, ...suivante.fichiers]);
      sources.push({ id: s.id, annee: tous.slice(-1), precedente: [], introuvables: introuvables({ annee, suivante }) });
      continue;
    }
    const [annee, precedente] = await Promise.all([lireDossier(at, dossierAnnee(s.dossier, an)), lireDossier(at, dossierAnnee(s.dossier, an - 1))]);
    const trier = (/** @type {{nom:string,id:string}[]} */ l, /** @type {number} */ a) => { const p = reglesPapier(s.id, Math.min(a, anRegle)); return p ? l.filter((x) => candidat(p, x.nom) && !estCopieArchive(x.nom)).sort((x, y) => x.nom.localeCompare(y.nom)) : garder(l); };
    const suivante = reglesPapier(s.id, Math.min(an, anRegle)) ? (await lireDossier(at, dossierAnnee(s.dossier, an + 1))).fichiers : [];
    sources.push({ id: s.id, annee: trier([...annee.fichiers, ...suivante], an), precedente: trier(precedente.fichiers, an - 1), introuvables: introuvables({ annee, precedente }) });
  }
  return { ok: true, an, sources };
}

/** télécharge une pièce d'une source (refus si elle n'est pas dans un dossier LMNP<aa>/<dossier> ou ne suit pas le motif) */
export async function telechargerPiece(/** @type {string} */ at, /** @type {string} */ sourceId, /** @type {string} */ itemId, lien = false) {
  const s = INTERMEDIAIRES.sources.find((x) => x.id === sourceId);
  if (!s || !s.dossier || !s.motif) throw new Error('source inconnue');
  const m = await fetch(urlFiche(itemId, lien, 'name,parentReference'), { headers: { Authorization: `Bearer ${at}` } });
  if (!m.ok) throw new Error(`OneDrive ${m.status} (pièce)`);
  const meta = await m.json();
  const parent = decodeURIComponent(String(meta.parentReference && meta.parentReference.path || '')).replace(/^\/drive\/root:\/?/, '');
  const bon = parent.startsWith(`${INTERMEDIAIRES.racine}/LMNP`) && /^LMNP\d\d$/.test(parent.slice(INTERMEDIAIRES.racine.length + 1).split('/')[0])
    && parent.endsWith(`/${s.dossier}`) && parent.split('/').length === INTERMEDIAIRES.racine.split('/').length + 2;
  const p = bon ? reglesPapier(s.id, 2000 + Number(parent.slice(INTERMEDIAIRES.racine.length + 5).slice(0, 2))) : null; // lot papiers-gerants-2026-1
  if (!bon || !(new RegExp(s.motif).test(meta.name) || (p && candidat(p, meta.name)))) throw new Error('fichier hors des pièces de la source');
  if (lien) return { nom: meta.name, octets: Buffer.alloc(0), empreinte: '', ...(await lienFichier(at, itemId, meta)) }; // lot onedrive-direct
  const r = await fetch(`${GRAPH}/items/${encodeURIComponent(itemId)}/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) throw new Error(`OneDrive ${r.status} (contenu de la pièce)`);
  const octets = Buffer.from(await r.arrayBuffer());
  return { nom: meta.name, octets, empreinte: crypto.createHash('sha256').update(octets).digest('hex') };
}

/**
 * Étape 5 : pièces des biens (config/intermediaires.json › piecesBiens), dossiers LMNP<aa> et LMNP<aa+1> de chaque bien.
 * @param {string} at @param {number} an
 */
export async function listerPiecesBiens(at, an) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const pb = /** @type {any} */ (INTERMEDIAIRES).piecesBiens;
  if (!pb) return { ok: false, erreur: 'piecesBiens absent de la configuration' };
  const re = new RegExp(pb.motif);
  /** @type {{ dossier: string, nom: string, id: string, modifie?: string, chemin?: string }[]} */ const pieces = [];
  // règle 2 (le juge ne dit « sans pièce » que si tout est lu) : les fichiers hors du motif (nom sans date en tête, pas un PDF)
  // sont rendus à part (horsNom) pour que le robot les lise ou les compte ; sous-dossiers au-delà de la profondeur lue comptés
  /** @type {{ dossier: string, nom: string, id: string, lmnp?: number, modifie?: string, chemin?: string }[]} */ const horsNom = [];
  let dossiersEnErreur = 0, dossiersNonLus = 0;
  // lmnp : année du dossier LMNP<aa> où le fichier est rangé (absent pour les dossiers « autres »)
  // modifie : date de modification OneDrive (lot 14 : version lue par le robot, rangée par l'op piecesrobot)
  // lot recherche-immo-2 : chemin = chemin relatif depuis le dossier du bien (« autres » : sous-dossier compris ; LMNP<aa>/<bien> : '')
  const garder = (/** @type {string} */ bien, lmnp = 0, base = '') => (/** @type {{ nom: string, id: string, modifie?: string }} */ x, /** @type {string} */ dossier = '') => { const m = x.modifie ? { modifie: x.modifie } : {}; const chemin = base && dossier.startsWith(`${base}/`) ? dossier.slice(base.length + 1) : ''; if (re.test(x.nom)) pieces.push({ dossier: bien, nom: x.nom, id: x.id, ...m, chemin }); else horsNom.push({ dossier: bien, nom: x.nom, id: x.id, ...m, ...(lmnp ? { lmnp } : {}), chemin }); };
  // lot recherche-immo-2 : dossier incomplet compté pour ce seul bien et ce seul dossier (sous-dossier « autres » ou « LMNP<aa> »)
  /** @type {{ bien: string, sous: string, cause: string }[]} */ const sousIncomplets = [];
  const incomplet = (/** @type {string} */ bien, /** @type {string} */ sous, /** @type {string} */ cause) => { if (!sousIncomplets.some((x) => x.bien === bien && x.sous === sous && x.cause === cause)) sousIncomplets.push({ bien, sous, cause }); };
  for (const d of pb.dossiers) {
    for (const a of [an, an + 1]) {
      // dossier absent : permis seulement pour l'année suivante (pas encore créée) ; pour l'année jugée, c'est une erreur comptée
      const sous = `LMNP${String(a).slice(-2)}`;
      try { await parcourir(at, dossierAnnee(d, a), 2, garder(d, a), () => { dossiersNonLus++; incomplet(d, sous, 'non-parcouru'); }, a !== an); } catch { dossiersEnErreur++; incomplet(d, sous, 'erreur'); }
    }
  }
  for (const o of pb.autres || []) for (const sd of o.sous) {
    // un dossier en erreur (429…) est compté, il ne fait pas perdre les autres
    try { await parcourir(at, `${o.chemin}/${sd}`, 3, garder(o.bien, 0, o.chemin), () => { dossiersNonLus++; incomplet(o.bien, sd, 'non-parcouru'); }, false); } catch { dossiersEnErreur++; incomplet(o.bien, sd, 'erreur'); }
  }
  return { ok: true, an, pieces, horsNom, horsMotif: horsNom.length, dossiersEnErreur, dossiersNonLus, sousIncomplets };
}

/**
 * fichiers d'un dossier et de ses sous-dossiers (profondeur limitée) ; saute() pour chaque élément non parcouru (sous-dossier trop
 * profond, raccourci vers un dossier partagé, bloc-notes) ; dossier absent (404) : vide si absentPermis, sinon erreur
 */
async function parcourir(/** @type {string} */ at, /** @type {string} */ dossier, /** @type {number} */ prof, /** @type {(x: {nom:string,id:string,modifie?:string}, dossier: string) => void} */ f, /** @type {() => void} */ saute = () => {}, absentPermis = true) {
  let url = `${GRAPH}/root:/${dossier.split('/').map(encodeURIComponent).join('/')}:/children?$select=name,id,file,folder,lastModifiedDateTime&$top=200`;
  while (url) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${at}` } });
    if (r.status === 404 && absentPermis) return;
    if (!r.ok) throw new Error(`OneDrive ${r.status} (liste des pièces d'un bien)`);
    const j = await r.json();
    for (const x of j.value || []) {
      if (x.file && estCopieArchive(x.name)) continue; // lot 74a-archive
      if (x.file) f({ nom: x.name, id: x.id, ...(x.lastModifiedDateTime ? { modifie: String(x.lastModifiedDateTime) } : {}) }, dossier);
      else if (x.folder && prof > 1) await parcourir(at, `${dossier}/${x.name}`, prof - 1, f, saute, false);
      else saute();
    }
    url = j['@odata.nextLink'] || '';
  }
}

/**
 * dossier parent permis pour une pièce de bien : <racine>/LMNP<aa>/<dossier des biens> et un niveau de sous-dossier, ou un dossier
 * « autres » configuré et jusqu'à 2 niveaux de sous-dossiers (même profondeur que parcourir).
 * @param {string} parent @param {{ dossiers: string[], autres?: { chemin: string, sous: string[] }[] }} pb @param {string} racine
 */
export function cheminPieceBienPermis(parent, pb, racine) {
  const autre = (pb.autres || []).some((o) => o.sous.some((sd) => { const base = `${o.chemin}/${sd}`; return (parent === base || parent.startsWith(`${base}/`)) && parent.slice(base.length).split('/').length <= 3; }));
  const reste = parent.startsWith(`${racine}/`) ? parent.slice(racine.length + 1).split('/') : [];
  return autre || ((reste.length === 2 || reste.length === 3) && /^LMNP\d\d$/.test(reste[0]) && pb.dossiers.includes(reste[1]));
}

/** télécharge une pièce d'un bien, tout format (refus si elle n'est ni dans <racine>/LMNP<aa>/<dossier des biens> (et un sous-dossier), ni sous un dossier « autres » configuré (3 niveaux)) */
export async function telechargerPieceBien(/** @type {string} */ at, /** @type {string} */ itemId, lien = false) {
  const pb = /** @type {any} */ (INTERMEDIAIRES).piecesBiens;
  if (!pb) throw new Error('piecesBiens absent de la configuration');
  const m = await fetch(urlFiche(itemId, lien, 'name,parentReference,size'), { headers: { Authorization: `Bearer ${at}` } });
  if (!m.ok) throw new Error(`OneDrive ${m.status} (pièce)`);
  const meta = await m.json();
  const parent = decodeURIComponent(String(meta.parentReference && meta.parentReference.path || '')).replace(/^\/drive\/root:\/?/, '');
  const bon = cheminPieceBienPermis(parent, pb, INTERMEDIAIRES.racine);
  if (!bon) throw new Error('fichier hors des pièces des biens');
  if (!(Number(meta.size) <= 30 * 1024 * 1024)) throw new Error('pièce trop lourde (plus de 30 Mo)'); // taille lue avant le contenu ; tout format, lu par le robot (compta/preuves/pj.js) ou compté non lu
  if (lien) return { nom: meta.name, octets: Buffer.alloc(0), empreinte: '', ...(await lienFichier(at, itemId, meta)) }; // lot onedrive-direct
  const r = await fetch(`${GRAPH}/items/${encodeURIComponent(itemId)}/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) throw new Error(`OneDrive ${r.status} (contenu de la pièce)`);
  const octets = Buffer.from(await r.arrayBuffer());
  return { nom: meta.name, octets, empreinte: crypto.createHash('sha256').update(octets).digest('hex') };
}

/** FEC ambigu (lot A-5a-6, G1) : erreur bloquante rendue par rangerFec (ok: false, jamais « absent ») */
export class FecAmbigu extends Error {}
/**
 * FEC du cabinet de l'exercice an. Dossier des échanges (fec.dossier, fec.motif : nom préfixé de la date de rangement) : le plus récent par
 * nom. Sinon (lot A-5a-6) les dossiers d'archive déclarés (fec.archives), dans l'ordre ; correction de la 1re relecture (G1) : dans une
 * archive, aucun choix « par nom » : SIREN lu dans le nom normé (<SIREN>FEC<AAAAMMJJ>, LPF art. A47 A-1) ; plusieurs SIREN, ou SIREN
 * différent de celui de la config (config/plan-comptable-lmnp.json › siren, jamais écrit dans le code), ou plusieurs contenus différents
 * (empreinte sha256 des octets ; copies identiques = un seul candidat, le premier par nom) = erreur bloquante (FecAmbigu), rien choisi.
 * Limite : SIREN absent de la config (null) et un seul candidat = accepté (rien ne prouve alors l'entité ; rangerFec refuse toute ligne
 * hors de l'exercice). Jamais lu dans le dépôt public (règle 11). Rend { id, nom, modifie, octets? } ou null si aucun.
 * @param {string} at @param {number} an @param {{ lister?: typeof enfants, telecharger?: typeof telechargerItem, siren?: string | null }} [d]
 * @returns {Promise<{ nom: string, id: string, modifie?: string, octets?: Buffer } | null>}
 */
export async function choisirFec(at, an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const lister = d.lister || enfants;
  const ech = INTERMEDIAIRES.fec, re0 = new RegExp(ech.motif.replace('{an}', String(an)));
  const l0 = (await lister(at, `${INTERMEDIAIRES.racine}/${ech.dossier}`)).filter((f) => re0.test(f.nom)).sort((f, g) => f.nom.localeCompare(g.nom));
  if (l0.length) return l0[l0.length - 1];
  const attendu = d.siren !== undefined ? d.siren : SIREN_LMNP;
  for (const x of INTERMEDIAIRES.fec.archives || []) {
    const re = new RegExp(x.motif.replace('{an}', String(an)));
    const l = (await lister(at, `${INTERMEDIAIRES.racine}/${x.dossier}`)).filter((f) => re.test(f.nom)).sort((f, g) => (f.nom < g.nom ? -1 : f.nom > g.nom ? 1 : 0));
    if (!l.length) continue;
    const sirens = new Set(l.map((f) => (/(\d{9})FEC\d{8}/.exec(f.nom) || [])[1] || null));
    if (sirens.size !== 1 || sirens.has(null)) throw new FecAmbigu('FEC de plusieurs SIREN (ou SIREN illisible) pour l\'année dans l\'archive : rien rangé');
    if (attendu != null && !sirens.has(String(attendu))) throw new FecAmbigu('FEC de l\'archive d\'un autre SIREN que celui de la configuration : rien rangé');
    if (l.length === 1) return l[0];
    const telecharger = d.telecharger || telechargerItem;
    const lus = [];
    for (const f of l) { const octets = await telecharger(at, f.id); lus.push({ ...f, octets, sha: crypto.createHash('sha256').update(octets).digest('hex') }); }
    if (new Set(lus.map((f) => f.sha)).size !== 1) throw new FecAmbigu('plusieurs FEC de contenu différent pour l\'année dans l\'archive : rien rangé');
    const { sha: _s, ...premier } = lus[0];
    return premier;
  }
  return null;
}
/** contenu d'un fichier OneDrive par son id (octets) */
export async function telechargerItem(/** @type {string} */ at, /** @type {string} */ id) {
  const r = await fetch(`${GRAPH}/items/${encodeURIComponent(id)}/content`, { headers: { Authorization: `Bearer ${at}` } });
  if (!r.ok) throw new Error(`OneDrive ${r.status} (FEC)`);
  return Buffer.from(await r.arrayBuffer());
}
export async function telechargerFec(/** @type {string} */ at, /** @type {number} */ an, lien = false) {
  let f;
  try { f = await choisirFec(at, an); } catch (x) { if (x instanceof FecAmbigu) return { ok: false, erreur: x.message }; throw x; }
  if (!f) return { ok: false, erreur: 'FEC de l\'année absent du dossier des échanges comptables' };
  if (lien) return { ok: true, nom: f.nom, ...(await lienFichier(at, f.id)) }; // lot onedrive-direct
  const octets = f.octets || await telechargerItem(at, f.id);
  return { ok: true, nom: f.nom, empreinte: crypto.createHash('sha256').update(octets).digest('hex'), contenu: octets.toString('base64') };
}

/**
 * Lignes du journal de banque datées de l'année et du 1er trimestre suivant (paiements d'après le 31/12), version du lecteur
 * en vigueur, avec le code de la banque du compte suivi (règle de banque des sources).
 * @param {number} an @param {(c: string) => Promise<any>} [base]
 */
export async function lignesDuJournal(an, base = rest) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const v = encodeURIComponent(VERSION_LECTEUR);
  const out = [];
  for (let o = 0; ; o += 1000) {
    // lot FCI-30 : seulement les comptes de l'entité LMNP (les relevés d'une société, FCI…, vont au même journal de banque)
    const p = await base(`compta_lignes?version_lecteur=eq.${v}&compte=in.(${comptesDe('LMNP').map((c) => c.id).join(',')})&date_op=gte.${an}-01-01&date_op=lte.${an + 1}-03-31&select=compte,releve,rang,date_op,montant,libelle&order=id&limit=1000&offset=${o}`) || [];
    out.push(...p);
    if (p.length < 1000) break;
  }
  const banque = Object.fromEntries(SUIVIS.comptes.map((c) => [c.id, c.banque]));
  return { ok: true, an, lignes: out.map((l) => ({ compte: banque[l.compte] || l.compte, date: l.date_op, montant: Number(l.montant), libelle: l.libelle, releve: l.releve, rang: l.rang })) };
}

/**
 * Empreintes des écarts (registre compta/ecarts-acceptes.json) : HMAC-SHA256 avec une clé tirée d'un secret du serveur, pour
 * qu'on ne retrouve pas la valeur (montant, liste de mouvements) en essayant toutes les valeurs (règles 4 et 11). La clé ne
 * quitte jamais le serveur ; si le secret change, toutes les empreintes changent et les écarts redeviennent bloquants.
 * @param {{ source: string, cle: string, valeur: string|number }[]} valeurs
 * @param {string} [secret]
 */
export function empreintesEcarts(valeurs, secret = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim()) {
  if (!secret || secret.length < 16) throw new Error('clé des empreintes absente sur le serveur');
  const ok = (/** @type {any} */ v) => v && typeof v === 'object' && typeof v.source === 'string' && typeof v.cle === 'string' && v.cle.length <= 200
    && ((typeof v.valeur === 'number' && Number.isFinite(v.valeur)) || (typeof v.valeur === 'string' && v.valeur.length <= 20000));
  if (!Array.isArray(valeurs) || valeurs.length > 2000 || !valeurs.every(ok)) throw new Error('liste d\'écarts illisible');
  const cle = crypto.createHmac('sha256', secret).update('mon-qg|ecarts-compta|v1').digest();
  return valeurs.map((v) => crypto.createHmac('sha256', cle).update(`${String(v.source)}|${String(v.cle)}|${String(v.valeur)}`).digest('hex').slice(0, 16));
}
